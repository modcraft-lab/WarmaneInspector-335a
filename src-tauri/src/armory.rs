use crate::addon_sync::read_wow_guild_saved_roster;
use crate::audit::{class_meta, prof_icon_name, run_raid_audit};
use crate::gearscore::calculate_character_gear_score;
use crate::paths::get_all_wow_paths;
use crate::store::{
    CharacterData, CharacterStats, EquipmentSlot, GemInfo, GlyphEntry, GlyphSet, GuildIndexEntry,
    HistoryEntry, ItemBaseCache, ItemTooltipCache, ProfessionEntry, SavedGuildEntry,
    SpellCacheEntry, Store, TalentNode, TalentSpec, TalentSummaryEntry, TalentTree,
};
use crate::trigram::search_by_trigrams;
use crate::wotlk_raids::{
    build_boss_kills, build_raid_progression, CharacterBossKills, ParsedAchievement,
    RaidProgression, WOTLK_CORE_ACHIEVEMENT_CATEGORIES, WOTLK_EXTRA_ACHIEVEMENT_CATEGORIES,
    WOTLK_STAT_CATEGORIES,
};
use regex::Regex;
use reqwest::header::{HeaderMap, HeaderValue, ACCEPT_LANGUAGE, USER_AGENT};
use scraper::{ElementRef, Html, Node, Selector};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::Duration;
use tokio::sync::Semaphore;
use url::Url;

fn build_http_client() -> reqwest::Client {
    let mut headers = HeaderMap::new();
    headers.insert(
        USER_AGENT,
        HeaderValue::from_static(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        ),
    );
    headers.insert(ACCEPT_LANGUAGE, HeaderValue::from_static("en-US,en;q=0.9"));

    reqwest::Client::builder()
        .default_headers(headers)
        .connect_timeout(Duration::from_millis(3_500))
        .pool_idle_timeout(Duration::from_secs(20))
        .pool_max_idle_per_host(4)
        .tcp_keepalive(Duration::from_secs(15))
        .http2_keep_alive_interval(Duration::from_secs(15))
        .http2_keep_alive_timeout(Duration::from_secs(5))
        .http2_keep_alive_while_idle(false)
        .timeout(Duration::from_secs(10))
        .build()
        .expect("Failed to initialize HTTP client")
}

static ARMORY_CLIENT: LazyLock<reqwest::Client> = LazyLock::new(build_http_client);
static COT_CLIENT: LazyLock<reqwest::Client> = LazyLock::new(build_http_client);

#[inline]
fn client_for_url(url: &str) -> &'static reqwest::Client {
    if url.contains("cavernoftime.com") {
        &COT_CLIENT
    } else {
        &ARMORY_CLIENT
    }
}

static GUILD_MEM_CACHE: LazyLock<Mutex<HashMap<String, serde_json::Value>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

const LEFT_SLOTS: &[&str] = &[
    "head", "neck", "shoulder", "back", "chest", "shirt", "tabard", "wrist",
];
const RIGHT_SLOTS: &[&str] = &[
    "hands", "waist", "legs", "feet", "finger1", "finger2", "trinket1", "trinket2",
];
const BOTTOM_SLOTS: &[&str] = &["mainhand", "offhand", "ranged"];

const KNOWN_CLASSES: &[&str] = &[
    "Death Knight",
    "Warrior",
    "Paladin",
    "Hunter",
    "Rogue",
    "Priest",
    "Shaman",
    "Mage",
    "Warlock",
    "Druid",
];

fn is_allowed_asset_host(host: &str) -> bool {
    matches!(
        host.to_ascii_lowercase().as_str(),
        "cdn.warmane.com"
            | "armory.warmane.com"
            | "cdn.cavernoftime.com"
            | "wotlk.cavernoftime.com"
    )
}

pub fn fix_url(u: &str) -> String {
    let trimmed = u.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let normalized = if trimmed.starts_with("//") {
        format!("https:{}", trimmed)
    } else if let Some(rest) = trimmed.strip_prefix("http://") {
        format!("https://{}", rest)
    } else {
        trimmed.to_string()
    };

    let Ok(parsed) = Url::parse(&normalized) else {
        return String::new();
    };
    if parsed.scheme() != "https" {
        return String::new();
    }
    let Some(host) = parsed.host_str() else {
        return String::new();
    };
    if !is_allowed_asset_host(host) {
        return String::new();
    }
    parsed.to_string()
}

fn is_allowed_tooltip_tag(tag: &str) -> bool {
    matches!(
        tag,
        "table"
            | "thead"
            | "tbody"
            | "tfoot"
            | "tr"
            | "td"
            | "th"
            | "div"
            | "span"
            | "b"
            | "strong"
            | "i"
            | "em"
            | "br"
            | "a"
            | "small"
            | "ul"
            | "li"
            | "p"
            | "img"
            | "hr"
    )
}

fn is_forbidden_tooltip_tag(tag: &str) -> bool {
    matches!(
        tag,
        "script"
            | "style"
            | "iframe"
            | "object"
            | "embed"
            | "svg"
            | "math"
            | "form"
            | "input"
            | "button"
            | "textarea"
            | "select"
            | "meta"
            | "link"
            | "base"
            | "audio"
            | "video"
            | "source"
            | "template"
            | "noscript"
    )
}

fn is_allowed_css_prop(prop: &str) -> bool {
    matches!(
        prop,
        "background-image"
            | "background"
            | "background-repeat"
            | "background-position"
            | "padding"
            | "padding-left"
            | "padding-right"
            | "padding-top"
            | "padding-bottom"
            | "margin"
            | "margin-left"
            | "margin-right"
            | "margin-top"
            | "margin-bottom"
            | "color"
            | "float"
            | "text-align"
            | "white-space"
            | "display"
            | "font-size"
            | "font-weight"
            | "font-style"
            | "width"
            | "height"
            | "vertical-align"
            | "line-height"
    )
}

static BAD_CSS_VAL_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)(?:expression|javascript:|vbscript:|data:|behavior|@import|mocha:|livescript:)")
        .unwrap()
});
static CSS_URL_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"(?i)url\s*\(\s*['"]?([^)'"]+)['"]?\s*\)"#).unwrap());
static WIDTH_ATTR_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^\d{1,4}(?:%|px)?$").unwrap());

fn sanitize_style_attr(style_str: &str) -> String {
    let mut safe_parts = Vec::new();
    for decl in style_str.split(';') {
        let Some((raw_prop, raw_val)) = decl.split_once(':') else {
            continue;
        };
        let prop = raw_prop.trim().to_ascii_lowercase();
        let mut val = raw_val.trim().to_string();
        if !is_allowed_css_prop(&prop) || val.is_empty() {
            continue;
        }
        if BAD_CSS_VAL_RE.is_match(&val) {
            continue;
        }
        if val.to_ascii_lowercase().contains("url(") {
            let mut valid = true;
            let replaced = CSS_URL_RE.replace_all(&val, |caps: &regex::Captures| {
                let clean = fix_url(&caps[1]);
                if clean.is_empty() {
                    valid = false;
                    String::new()
                } else {
                    format!("url(\"{}\")", clean)
                }
            });
            if !valid {
                continue;
            }
            val = replaced.into_owned();
        }
        safe_parts.push(format!("{}: {}", prop, val));
    }
    safe_parts.join("; ")
}

fn escape_html_text(s: &str, out: &mut String) {
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            other => out.push(other),
        }
    }
}

fn escape_html_attr(s: &str, out: &mut String) {
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            other => out.push(other),
        }
    }
}

fn sanitize_children_of(parent: ElementRef<'_>, out: &mut String) {
    for child in parent.children() {
        match child.value() {
            Node::Text(t) => escape_html_text(t, out),
            Node::Element(el) => {
                let Some(child_el) = ElementRef::wrap(child) else {
                    continue;
                };
                let tag = el.name().to_ascii_lowercase();
                if is_forbidden_tooltip_tag(&tag) {
                    continue;
                }
                if !is_allowed_tooltip_tag(&tag) {
                    sanitize_children_of(child_el, out);
                    continue;
                }

                out.push('<');
                out.push_str(&tag);

                for (raw_k, raw_v) in el.attrs() {
                    let k = raw_k.to_ascii_lowercase();
                    if k.starts_with("on") {
                        continue;
                    }
                    if k == "class" {
                        let clean_cls: String = raw_v
                            .chars()
                            .filter(|c| {
                                c.is_ascii_alphanumeric()
                                    || *c == '_'
                                    || *c == '-'
                                    || c.is_ascii_whitespace()
                            })
                            .collect();
                        let trimmed = clean_cls.trim();
                        if !trimmed.is_empty() {
                            out.push_str(" class=\"");
                            escape_html_attr(trimmed, out);
                            out.push('"');
                        }
                    } else if k == "colspan" || k == "rowspan" {
                        if let Ok(n) = raw_v.trim().parse::<u32>() {
                            if (1..=20).contains(&n) {
                                out.push(' ');
                                out.push_str(&k);
                                out.push_str("=\"");
                                out.push_str(&n.to_string());
                                out.push('"');
                            }
                        }
                    } else if k == "width" {
                        let w = raw_v.trim();
                        if WIDTH_ATTR_RE.is_match(w) {
                            out.push_str(" width=\"");
                            escape_html_attr(w, out);
                            out.push('"');
                        }
                    } else if k == "src" && tag == "img" {
                        let clean_src = fix_url(raw_v);
                        if !clean_src.is_empty() {
                            out.push_str(" src=\"");
                            escape_html_attr(&clean_src, out);
                            out.push('"');
                        }
                    } else if k == "style" {
                        let clean_st = sanitize_style_attr(raw_v);
                        if !clean_st.is_empty() {
                            out.push_str(" style=\"");
                            escape_html_attr(&clean_st, out);
                            out.push('"');
                        }
                    }
                }

                if matches!(tag.as_str(), "br" | "hr" | "img") {
                    out.push_str(" />");
                    continue;
                }
                out.push('>');
                sanitize_children_of(child_el, out);
                out.push_str("</");
                out.push_str(&tag);
                out.push('>');
            }
            _ => {}
        }
    }
}

pub fn sanitize_tooltip_html(raw_html: &str) -> String {
    if raw_html.trim().is_empty() {
        return String::new();
    }
    let frag = Html::parse_fragment(raw_html);
    let mut out = String::with_capacity(raw_html.len());
    sanitize_children_of(frag.root_element(), &mut out);
    out
}

async fn fetch_text(url: &str, timeout_ms: u64, retries: usize) -> Result<String, String> {
    let max_attempts = retries.max(1);
    let client = client_for_url(url);
    let mut attempt = 0usize;
    let mut rate_limit_retries = 0usize;
    loop {
        let per_attempt_ms = if attempt == 0 {
            timeout_ms.min(4_500)
        } else {
            timeout_ms.min(6_500)
        };
        let resp = client
            .get(url)
            .timeout(Duration::from_millis(per_attempt_ms))
            .send()
            .await;

        match resp {
            Ok(r) => {
                let status = r.status().as_u16();
                if (status == 429 || status == 503) && rate_limit_retries < 2 {
                    rate_limit_retries += 1;
                    tokio::time::sleep(Duration::from_millis(1400 * (rate_limit_retries as u64))).await;
                    continue;
                }
                if !r.status().is_success() {
                    return Err(format!("HTTP {} for {}", status, url));
                }
                return r.text().await.map_err(|e| e.to_string());
            }
            Err(e) => {
                attempt += 1;
                if attempt < max_attempts {
                    tokio::time::sleep(Duration::from_millis(250)).await;
                    continue;
                }
                return Err(format!("Помилка мережі: {}", e));
            }
        }
    }
}

async fn post_form_text_sem(
    url: &str,
    body: String,
    timeout_ms: u64,
    sem: &Semaphore,
) -> Result<String, String> {
    let client = client_for_url(url);
    for attempt in 0..2 {
        let per_attempt_ms = if attempt == 0 {
            timeout_ms.min(3_500)
        } else {
            timeout_ms.min(4_500)
        };
        let resp = {
            let _permit = sem.acquire().await.ok();
            client
                .post(url)
                .header("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8")
                .header("X-Requested-With", "XMLHttpRequest")
                .timeout(Duration::from_millis(per_attempt_ms))
                .body(body.clone())
                .send()
                .await
        };

        match resp {
            Ok(r) => {
                let status = r.status().as_u16();
                if (status == 429 || status == 503) && attempt == 0 {
                    tokio::time::sleep(Duration::from_millis(650)).await;
                    continue;
                }
                if !r.status().is_success() {
                    return Err(format!("HTTP {}", status));
                }
                return r.text().await.map_err(|e| e.to_string());
            }
            Err(e) => {
                if attempt == 0 {
                    tokio::time::sleep(Duration::from_millis(220)).await;
                    continue;
                }
                return Err(e.to_string());
            }
        }
    }
    Err("POST failed".into())
}

struct CotParsed {
    name: String,
    quality: u32,
    icon: String,
    tooltip_html: String,
}

static COT_NAME_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"name_enus:\s*'((?:\\'|[^'])*)'").unwrap());
static COT_QUAL_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"quality:\s*(\d+)").unwrap());
static COT_ICON_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"icon:\s*'((?:\\'|[^'])*)'").unwrap());
static COT_TT_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"tooltip_enus:\s*'((?:\\'|[^'])*)'").unwrap());

fn unescape_cot(s: &str) -> String {
    s.replace("\\'", "'")
        .replace("\\/", "/")
        .replace("\\n", "\n")
        .replace("\\r", "\r")
        .replace("\\t", "\t")
        .replace("\\\"", "\"")
        .replace("\\\\", "\\")
}

fn parse_cot_response(text: &str) -> Option<CotParsed> {
    let start = text.find('{')?;
    let end = text.rfind('}')?;
    if end <= start {
        return None;
    }
    let body = &text[start..=end];
    let name = COT_NAME_RE
        .captures(body)
        .map(|c| unescape_cot(&c[1]))
        .unwrap_or_default();
    let quality = COT_QUAL_RE
        .captures(body)
        .and_then(|c| c[1].parse::<u32>().ok())
        .unwrap_or(4);
    let icon = COT_ICON_RE
        .captures(body)
        .map(|c| unescape_cot(&c[1]).to_lowercase())
        .unwrap_or_default();
    let tooltip_html = COT_TT_RE
        .captures(body)
        .map(|c| unescape_cot(&c[1]))
        .unwrap_or_default();

    Some(CotParsed {
        name,
        quality,
        icon,
        tooltip_html,
    })
}

static ILVL_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)Item Level\s+(\d+)").unwrap());
static TINY_ICON_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"(?i)icons/tiny/([^.)'"]+)"#).unwrap());
static SKIP_Q2_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)^(Equip:|Use:|Socket Bonus:|Chance on hit:|Set:|\(\d+\) Set:)").unwrap()
});
static PVP_ITEM_NAME_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"(?i)^(?:(?:Wrathful|Relentless|Furious|Deadly|Hateful|Savage|Brutal|Vengeful|Merciless)\s+Gladiator|Gladiator's\b|Medallion of the (?:Horde|Alliance)\b|Insignia of the (?:Horde|Alliance)\b|Titan-Forged\b|Battlemaster's\b)",
    )
    .unwrap()
});
static HTML_COMMENT_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"<!--[\s\S]*?-->").unwrap());
static HTML_BREAK_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)<(?:br\s*/?|/tr|/td|/div|/p|/li)>").unwrap());
static HTML_TAG_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"<[^>]+>").unwrap());
static EQUIP_RESIL_LINE_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^Equip:.*\bresilience\b").unwrap());
static SOCKET_BONUS_RESIL_LINE_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^Socket Bonus:.*\bresilience\b").unwrap());
static SET_BONUS_RESIL_LINE_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^\(\d+\)\s*Set:.*\bresilience\b").unwrap());

/// Accurately detects genuine PvP items while ignoring PvP enchants (e.g. Arcanum/Inscription of
/// Dominance/Triumph: "+29 Spell Power and +20 Resilience Rating") and PvP gems on PvE items.
pub fn detect_pvp_item(tooltip_html: &str, name: &str) -> bool {
    if PVP_ITEM_NAME_RE.is_match(name.trim()) {
        return true;
    }
    if tooltip_html.is_empty() {
        return false;
    }
    if !tooltip_html.to_ascii_lowercase().contains("resilience") {
        return false;
    }
    let no_comments = HTML_COMMENT_RE.replace_all(tooltip_html, "");
    let with_breaks = HTML_BREAK_RE.replace_all(&no_comments, "\n");
    let plain = HTML_TAG_RE.replace_all(&with_breaks, " ");
    for raw_line in plain.lines() {
        let line = raw_line.split_whitespace().collect::<Vec<_>>().join(" ");
        if line.is_empty() {
            continue;
        }
        if EQUIP_RESIL_LINE_RE.is_match(&line)
            || SOCKET_BONUS_RESIL_LINE_RE.is_match(&line)
            || SET_BONUS_RESIL_LINE_RE.is_match(&line)
        {
            return true;
        }
    }
    false
}

struct TooltipMeta {
    ilvl: u32,
    slot_label: String,
    armor_type: String,
    enchant_text: String,
    gems: Vec<GemInfo>,
    empty_sockets: u32,
    base_sockets: u32,
    is_pvp: bool,
    clean_html: String,
}

fn sel(css: &str) -> Selector {
    Selector::parse(css).unwrap()
}

fn parse_tooltip_metadata(tooltip_html: &str, name: &str) -> TooltipMeta {
    if tooltip_html.trim().is_empty() {
        return TooltipMeta {
            ilvl: 0,
            slot_label: String::new(),
            armor_type: String::new(),
            enchant_text: String::new(),
            gems: Vec::new(),
            empty_sockets: 0,
            base_sockets: 0,
            is_pvp: false,
            clean_html: String::new(),
        };
    }

    let wrapped = format!("<div id=\"root\">{}</div>", tooltip_html);
    let doc = Html::parse_fragment(&wrapped);
    let root_sel = sel("#root");
    let text_all = doc
        .select(&root_sel)
        .next()
        .map(|el| el.text().collect::<Vec<_>>().join(" "))
        .unwrap_or_default();

    let ilvl = ILVL_RE
        .captures(&text_all)
        .and_then(|c| c[1].parse::<u32>().ok())
        .unwrap_or(0);

    let mut slot_label = String::new();
    let mut armor_type = String::new();
    let nested_tr_sel = sel("#root table table tr");
    let td_sel = sel("td");
    if let Some(tr) = doc.select(&nested_tr_sel).next() {
        let tds: Vec<ElementRef> = tr.select(&td_sel).collect();
        if let Some(td0) = tds.first() {
            slot_label = td0.text().collect::<String>().trim().to_string();
        }
        if let Some(td1) = tds.get(1) {
            armor_type = td1.text().collect::<String>().trim().to_string();
        }
    }

    let mut gems = Vec::new();
    let sock_sel = sel("#root span.socket");
    for el in doc.select(&sock_sel) {
        let style = el.value().attr("style").unwrap_or("");
        let icon = TINY_ICON_RE
            .captures(style)
            .map(|c| c[1].to_lowercase())
            .unwrap_or_default();
        let text = el.text().collect::<String>().trim().to_string();
        gems.push(GemInfo {
            text,
            icon,
            tier: None,
        });
    }

    let empty_sock_sel = sel(r#"#root span[class*="socket-"]"#);
    let empty_sockets = doc.select(&empty_sock_sel).count() as u32;
    let base_sockets = (gems.len() as u32) + empty_sockets;

    let mut enchant_text = String::new();
    let first_table_sel = sel("#root > table");
    let q2_sel = sel("span.q2");
    if let Some(tbl) = doc.select(&first_table_sel).next() {
        for sp in tbl.select(&q2_sel) {
            let txt = sp.text().collect::<String>().trim().to_string();
            if txt.is_empty() || SKIP_Q2_RE.is_match(&txt) {
                continue;
            }
            enchant_text = txt;
            break;
        }
    }

    let is_pvp = detect_pvp_item(tooltip_html, name);
    let clean_html = sanitize_tooltip_html(tooltip_html);

    TooltipMeta {
        ilvl,
        slot_label,
        armor_type,
        enchant_text,
        gems,
        empty_sockets,
        base_sockets,
        is_pvp,
        clean_html,
    }
}

struct ResolvedItemDetails {
    name: String,
    quality: u32,
    icon: String,
    ilvl: u32,
    slot_label: String,
    armor_type: String,
    enchant_text: String,
    gems: Vec<GemInfo>,
    empty_sockets: u32,
    base_sockets: u32,
    is_pvp: bool,
    tooltip_html: String,
}

async fn fetch_cot_base(store: &Arc<Store>, item_id: u32) -> Option<ItemBaseCache> {
    if let Some(cached) = store.get_item_base(item_id) {
        return Some(cached);
    }
    let url = format!("https://wotlk.cavernoftime.com/item={}&power=true", item_id);
    let raw = fetch_text(&url, 6_000, 2).await.ok()?;
    let parsed = parse_cot_response(&raw)?;
    let meta = parse_tooltip_metadata(&parsed.tooltip_html, &parsed.name);
    let b = ItemBaseCache {
        name: parsed.name,
        quality: parsed.quality,
        icon: parsed.icon,
        ilvl: meta.ilvl,
        slot_label: meta.slot_label,
        armor_type: meta.armor_type,
        base_sockets: meta.base_sockets,
        is_pvp: meta.is_pvp,
        clean_html: meta.clean_html,
    };
    store.set_item_base(item_id, b.clone());
    Some(b)
}

async fn fetch_cot_tooltip(
    store: &Arc<Store>,
    item_id: u32,
    ench_num: u32,
    has_nonzero_gems: bool,
    gems_joined: &str,
    tt_key: &str,
) -> Option<ItemTooltipCache> {
    if let Some(cached) = store.get_item_tooltip(tt_key) {
        return Some(cached);
    }
    let mut url = format!("https://wotlk.cavernoftime.com/item={}&power=true", item_id);
    if ench_num > 0 {
        url.push_str(&format!("&ench={}", ench_num));
    }
    if has_nonzero_gems {
        url.push_str(&format!("&gems={}", gems_joined));
    }
    let raw = fetch_text(&url, 6_000, 2).await.ok()?;
    let parsed = parse_cot_response(&raw)?;
    let meta = parse_tooltip_metadata(&parsed.tooltip_html, &parsed.name);
    let entry = ItemTooltipCache {
        name: parsed.name,
        quality: parsed.quality,
        icon: parsed.icon,
        ilvl: meta.ilvl,
        slot_label: meta.slot_label,
        armor_type: meta.armor_type,
        enchant_text: meta.enchant_text,
        gems: meta.gems,
        empty_sockets: meta.empty_sockets,
        is_pvp: meta.is_pvp,
        tooltip_html: meta.clean_html,
    };
    store.set_item_tooltip(tt_key.to_string(), entry.clone());
    Some(entry)
}

async fn fetch_item_details(
    store: &Arc<Store>,
    item_id: u32,
    enchant_id: Option<u32>,
    gem_ids: &[u32],
    need_base_sockets: bool,
) -> Option<ResolvedItemDetails> {
    let ench_num = enchant_id.unwrap_or(0);
    let has_nonzero_gems = gem_ids.iter().any(|&g| g > 0);

    // Unenchanted & ungemmed item: single base fetch
    if ench_num == 0 && !has_nonzero_gems {
        let b = fetch_cot_base(store, item_id).await?;
        return Some(ResolvedItemDetails {
            name: b.name,
            quality: b.quality,
            icon: b.icon,
            ilvl: b.ilvl,
            slot_label: b.slot_label,
            armor_type: b.armor_type,
            enchant_text: String::new(),
            gems: Vec::new(),
            empty_sockets: b.base_sockets,
            base_sockets: b.base_sockets,
            is_pvp: b.is_pvp,
            tooltip_html: b.clean_html,
        });
    }

    let gems_joined = gem_ids
        .iter()
        .map(|g| g.to_string())
        .collect::<Vec<_>>()
        .join(":");
    let tt_key = format!("{}|{}|{}", item_id, ench_num, gems_joined);

    // Fast path for 16/17 slots: skip redundant base request unless already in memory cache!
    let (base, tt) = if need_base_sockets {
        tokio::join!(
            fetch_cot_base(store, item_id),
            fetch_cot_tooltip(store, item_id, ench_num, has_nonzero_gems, &gems_joined, &tt_key)
        )
    } else {
        let cached_base = store.get_item_base(item_id);
        let t = fetch_cot_tooltip(store, item_id, ench_num, has_nonzero_gems, &gems_joined, &tt_key).await;
        (cached_base, t)
    };

    match (base, tt) {
        (Some(b), Some(t)) => Some(ResolvedItemDetails {
            name: if !t.name.is_empty() { t.name } else { b.name },
            quality: t.quality,
            icon: if !t.icon.is_empty() { t.icon } else { b.icon },
            ilvl: if t.ilvl > 0 { t.ilvl } else { b.ilvl },
            slot_label: if !t.slot_label.is_empty() { t.slot_label } else { b.slot_label },
            armor_type: if !t.armor_type.is_empty() { t.armor_type } else { b.armor_type },
            enchant_text: t.enchant_text,
            base_sockets: b.base_sockets,
            gems: t.gems,
            empty_sockets: t.empty_sockets,
            is_pvp: t.is_pvp || b.is_pvp,
            tooltip_html: if !t.tooltip_html.is_empty() { t.tooltip_html } else { b.clean_html },
        }),
        (None, Some(t)) => {
            let bs = t.gems.len() as u32 + t.empty_sockets;
            Some(ResolvedItemDetails {
                name: t.name,
                quality: t.quality,
                icon: t.icon,
                ilvl: t.ilvl,
                slot_label: t.slot_label,
                armor_type: t.armor_type,
                enchant_text: t.enchant_text,
                gems: t.gems,
                empty_sockets: t.empty_sockets,
                base_sockets: bs,
                is_pvp: t.is_pvp,
                tooltip_html: t.tooltip_html,
            })
        }
        (Some(b), None) => Some(ResolvedItemDetails {
            name: b.name,
            quality: b.quality,
            icon: b.icon,
            ilvl: b.ilvl,
            slot_label: b.slot_label,
            armor_type: b.armor_type,
            enchant_text: String::new(),
            gems: Vec::new(),
            empty_sockets: b.base_sockets,
            base_sockets: b.base_sockets,
            is_pvp: b.is_pvp,
            tooltip_html: b.clean_html,
        }),
        (None, None) => None,
    }
}

pub async fn fetch_spell_tooltip(store: &Arc<Store>, spell_id: u32) -> Option<SpellCacheEntry> {
    if spell_id == 0 {
        return None;
    }
    if let Some(cached) = store.get_spell(spell_id) {
        return Some(cached);
    }
    let url = format!("https://wotlk.cavernoftime.com/spell={}&power=true", spell_id);
    let raw = fetch_text(&url, 6_000, 2).await.ok()?;
    let parsed = parse_cot_response(&raw)?;
    let icon = if parsed.icon.is_empty() {
        String::new()
    } else {
        fix_url(&format!(
            "https://cdn.warmane.com/wotlk/icons/medium/{}.jpg",
            parsed.icon
        ))
    };
    let entry = SpellCacheEntry {
        id: spell_id,
        name: parsed.name,
        icon,
        tooltip_html: sanitize_tooltip_html(&parsed.tooltip_html),
    };
    store.set_spell(spell_id, entry.clone());
    Some(entry)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemTooltipResponse {
    pub item_id: u32,
    pub name: String,
    pub tooltip_html: String,
}

pub async fn fetch_item_tooltip_by_id(
    store: &Arc<Store>,
    item_id: u32,
) -> Option<ItemTooltipResponse> {
    if item_id == 0 {
        return None;
    }
    let details = fetch_item_details(store, item_id, None, &[], false).await?;
    Some(ItemTooltipResponse {
        item_id,
        name: details.name,
        tooltip_html: details.tooltip_html,
    })
}

fn text_without_descendant_class(parent: ElementRef<'_>, skip_class: &str, out: &mut String) {
    for ch in parent.children() {
        match ch.value() {
            Node::Text(t) => out.push_str(t),
            Node::Element(el) => {
                if el
                    .attr("class")
                    .map(|cls| cls.split_whitespace().any(|c| c == skip_class))
                    .unwrap_or(false)
                {
                    continue;
                }
                if let Some(child_el) = ElementRef::wrap(ch) {
                    text_without_descendant_class(child_el, skip_class, out);
                }
            }
            _ => {}
        }
    }
}

static LRC_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)Level\s+(\d+)\s+(.+?)(?:,\s*([^,]+))?$").unwrap());
static ITEM_ID_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"item=(\d+)").unwrap());
static ENCH_ID_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"ench=(\d+)").unwrap());
static GEMS_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"gems=([\d:]+)").unwrap());
static TMOG_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"transmog=(\d+)").unwrap());
static QUAL_CLS_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"icon-quality(\d)").unwrap());
static SPELL_ID_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"spell=(\d+)").unwrap());
static COL_CLS_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"col(\d)").unwrap());
static STYLE_URL_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"url\(([^)]+)\)").unwrap());
static ACH_ID_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"ach(\d+)").unwrap());
static EARNED_PREFIX_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)^Earned\s+").unwrap());
static HTML_TAGS_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"<[^>]+>").unwrap());

fn parse_level_race_class(text: &str) -> (u32, String, String, String) {
    let clean = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let Some(cap) = LRC_RE.captures(&clean) else {
        return (80, String::new(), String::new(), String::new());
    };
    let level = cap[1].parse::<u32>().unwrap_or(80);
    let race_class = cap[2].trim();
    let realm = cap.get(3).map(|m| m.as_str().trim().to_string()).unwrap_or_default();

    let rc_low = race_class.to_lowercase();
    for &cls in KNOWN_CLASSES {
        if rc_low.ends_with(&cls.to_lowercase()) {
            let race = race_class[..race_class.len() - cls.len()].trim().to_string();
            return (level, race, cls.to_string(), realm);
        }
    }
    (level, race_class.to_string(), String::new(), realm)
}

struct ParsedSummary {
    name: String,
    guild: String,
    level: u32,
    race: String,
    class_name: String,
    realm: String,
    achievement_points: u32,
    professions: Vec<(String, u32)>,
    talents_summary: Vec<TalentSummaryEntry>,
    equipment: Vec<EquipmentSlot>,
    stats: CharacterStats,
}

fn parse_summary_html(html: &str) -> Result<ParsedSummary, String> {
    let doc = Html::parse_document(html);
    let sheet_sel = sel("#character-sheet");
    let Some(sheet) = doc.select(&sheet_sel).next() else {
        return Err(
            "Персонажа не знайдено на Warmane Armory (перевірте нік і реалм)".to_string(),
        );
    };

    let name_box_sel = sel(".information .information-left .name");
    let guild_sel = sel(".guild-name");
    let mut guild = String::new();
    let mut parsed_name = String::new();
    if let Some(nb) = sheet.select(&name_box_sel).next() {
        if let Some(g) = nb.select(&guild_sel).next() {
            guild = g.text().collect::<String>().trim().to_string();
        }
        let mut raw_name = String::new();
        text_without_descendant_class(nb, "guild-name", &mut raw_name);
        parsed_name = raw_name.trim().to_string();
    }

    let lrc_sel = sel(".information .level-race-class");
    let lrc_txt = sheet
        .select(&lrc_sel)
        .next()
        .map(|e| e.text().collect::<String>())
        .unwrap_or_default();
    let (level, race, class_name, realm) = parse_level_race_class(&lrc_txt);

    let ach_sel = sel(".information .achievement-points");
    let ach_digits: String = sheet
        .select(&ach_sel)
        .next()
        .map(|e| e.text().collect::<String>())
        .unwrap_or_default()
        .chars()
        .filter(|c| c.is_ascii_digit())
        .collect();
    let achievement_points = ach_digits.parse::<u32>().unwrap_or(0);

    // Primary professions
    let prof_stub_sel = sel(".profskills .stub");
    let text_sel = sel(".text");
    let val_sel = sel(".value");
    let mut professions = Vec::new();
    for stub in doc.select(&prof_stub_sel) {
        if let Some(txt_el) = stub.select(&text_sel).next() {
            let val_str = txt_el
                .select(&val_sel)
                .next()
                .map(|v| v.text().collect::<String>())
                .unwrap_or_default();
            let mut p_name_raw = String::new();
            text_without_descendant_class(txt_el, "value", &mut p_name_raw);
            let p_name = p_name_raw.trim().to_string();
            if !p_name.is_empty()
                && !matches!(p_name.as_str(), "First Aid" | "Cooking" | "Fishing" | "Riding")
            {
                let skill_digits: String = val_str
                    .split('/')
                    .next()
                    .unwrap_or("")
                    .chars()
                    .filter(|c| c.is_ascii_digit())
                    .collect();
                let skill = skill_digits.parse::<u32>().unwrap_or(0);
                professions.push((p_name, skill));
            }
        }
    }

    // Specialization summary
    let spec_stub_sel = sel(".specialization .stub");
    let mut talents_summary = Vec::new();
    for stub in doc.select(&spec_stub_sel) {
        if let Some(txt_el) = stub.select(&text_sel).next() {
            let val_str = txt_el
                .select(&val_sel)
                .next()
                .map(|v| v.text().collect::<String>())
                .unwrap_or_default();
            let mut tree_raw = String::new();
            text_without_descendant_class(txt_el, "value", &mut tree_raw);
            let tree = tree_raw.trim().to_string();
            if !tree.is_empty() {
                let points: Vec<u32> = val_str
                    .split('/')
                    .map(|n| n.trim().parse::<u32>().unwrap_or(0))
                    .collect();
                talents_summary.push(TalentSummaryEntry { tree, points });
            }
        }
    }

    // Equipment slots
    let parse_group = |group_css: &str, slot_names: &[&str]| -> Vec<EquipmentSlot> {
        let mut list = Vec::new();
        let grp_sel = sel(&format!("{} .item-slot", group_css));
        let a_sel = sel("a");
        let img_sel = sel("img");
        let qual_sel = sel(".icon-quality");

        for (idx, el) in doc.select(&grp_sel).enumerate() {
            let slot_key = slot_names
                .get(idx)
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("slot_{}", idx));
            let rel = el
                .select(&a_sel)
                .next()
                .and_then(|a| a.value().attr("rel"))
                .unwrap_or("");
            let icon = el
                .select(&img_sel)
                .next()
                .and_then(|img| img.value().attr("src"))
                .map(fix_url)
                .unwrap_or_default();
            let qual_cls = el
                .select(&qual_sel)
                .next()
                .and_then(|q| q.value().attr("class"))
                .unwrap_or("");
            let quality = QUAL_CLS_RE
                .captures(qual_cls)
                .and_then(|c| c[1].parse::<u32>().ok())
                .unwrap_or(4);

            let item_id = ITEM_ID_RE
                .captures(rel)
                .and_then(|c| c[1].parse::<u32>().ok());
            let enchant_id = ENCH_ID_RE
                .captures(rel)
                .and_then(|c| c[1].parse::<u32>().ok());
            let gem_ids = GEMS_RE
                .captures(rel)
                .map(|c| {
                    c[1].split(':')
                        .map(|n| n.parse::<u32>().unwrap_or(0))
                        .collect::<Vec<_>>()
                })
                .unwrap_or_default();
            let transmog_id = TMOG_RE
                .captures(rel)
                .and_then(|c| c[1].parse::<u32>().ok());

            list.push(EquipmentSlot {
                slot_key,
                item_id,
                quality,
                icon,
                enchant_id,
                gem_ids,
                transmog_id,
                ..Default::default()
            });
        }
        list
    };

    let mut equipment = Vec::with_capacity(19);
    equipment.extend(parse_group(".item-left", LEFT_SLOTS));
    equipment.extend(parse_group(".item-right", RIGHT_SLOTS));
    equipment.extend(parse_group(".item-bottom", BOTTOM_SLOTS));

    // Character Stats
    let stats_sel = sel(".character-stats");
    let stats_html = doc
        .select(&stats_sel)
        .next()
        .map(|s| s.inner_html())
        .unwrap_or_default();

    let parse_block = |title: &str| -> HashMap<String, String> {
        let pattern = format!(
            r#"(?is){}\s*<br\s*/?>\s*<span class="value">(.*?)</span>"#,
            regex::escape(title)
        );
        let Ok(rx) = Regex::new(&pattern) else {
            return HashMap::new();
        };
        let Some(cap) = rx.captures(&stats_html) else {
            return HashMap::new();
        };
        let stripped = HTML_TAGS_RE.replace_all(&cap[1], "\n");
        let mut out = HashMap::new();
        for line in stripped.lines() {
            let trimmed = line.trim();
            if let Some((k, v)) = trimmed.split_once(':') {
                let norm_k = k
                    .trim()
                    .to_lowercase()
                    .split_whitespace()
                    .collect::<Vec<_>>()
                    .join("_");
                out.insert(norm_k, v.trim().to_string());
            }
        }
        out
    };

    let melee_raw = parse_block("Melee");
    let ranged_raw = parse_block("Ranged");
    let spell_raw = parse_block("Spell");
    let attr_raw = parse_block("Attributes");
    let def_raw = parse_block("Defense");
    let res_raw = parse_block("Resistances");

    let get_or = |m: &HashMap<String, String>, k: &str, d: &str| -> String {
        m.get(k)
            .filter(|v| !v.is_empty())
            .cloned()
            .unwrap_or_else(|| d.to_string())
    };

    let mut stats = CharacterStats::default();
    stats.melee.damage = get_or(&melee_raw, "damage", "0");
    stats.melee.power = get_or(&melee_raw, "power", "0");
    stats.melee.speed = get_or(&melee_raw, "speed", "0");
    stats.melee.hit = get_or(&melee_raw, "hit_rating", "0%");
    stats.melee.crit = get_or(&melee_raw, "critical", "0%");

    stats.ranged.damage = get_or(&ranged_raw, "damage", "0");
    stats.ranged.power = get_or(&ranged_raw, "power", "0");
    stats.ranged.speed = get_or(&ranged_raw, "speed", "0");
    stats.ranged.hit = get_or(&ranged_raw, "hit_rating", "0%");
    stats.ranged.crit = get_or(&ranged_raw, "critical", "0%");

    stats.spell.power = get_or(&spell_raw, "power", "0");
    stats.spell.healing = get_or(&spell_raw, "healing", "0");
    stats.spell.haste = get_or(&spell_raw, "haste", "0%");
    stats.spell.hit = get_or(&spell_raw, "hit_rating", "0%");
    stats.spell.crit = get_or(&spell_raw, "critical", "0%");

    stats.attributes.strength = get_or(&attr_raw, "strength", "0");
    stats.attributes.agility = get_or(&attr_raw, "agility", "0");
    stats.attributes.intellect = get_or(&attr_raw, "intellect", "0");
    stats.attributes.stamina = get_or(&attr_raw, "stamina", "0");
    stats.attributes.spirit = get_or(&attr_raw, "spirit", "0");
    stats.attributes.expertise = get_or(&attr_raw, "expertise", "0");

    stats.defense.armor = get_or(&def_raw, "armor", "0");
    stats.defense.dodge = get_or(&def_raw, "dodge", "0%");
    stats.defense.parry = get_or(&def_raw, "parry", "0%");
    stats.defense.block = get_or(&def_raw, "block", "0%");
    stats.defense.resilience = get_or(&def_raw, "resilience", "0");
    stats.resistances = res_raw;

    Ok(ParsedSummary {
        name: parsed_name,
        guild,
        level,
        race,
        class_name,
        realm,
        achievement_points,
        professions,
        talents_summary,
        equipment,
        stats,
    })
}

fn parse_glyph_box(gbox: ElementRef<'_>) -> GlyphSet {
    let major_a_sel = sel(".glyph.major a");
    let minor_a_sel = sel(".glyph.minor a");
    let mut glyphs = GlyphSet::default();
    for a in gbox.select(&major_a_sel) {
        let href = a.value().attr("href").unwrap_or("");
        let spell_id = SPELL_ID_RE
            .captures(href)
            .and_then(|c| c[1].parse::<u32>().ok());
        glyphs.major.push(GlyphEntry {
            spell_id,
            name: a.text().collect::<String>().trim().to_string(),
            icon: String::new(),
            tooltip_html: String::new(),
        });
    }
    for a in gbox.select(&minor_a_sel) {
        let href = a.value().attr("href").unwrap_or("");
        let spell_id = SPELL_ID_RE
            .captures(href)
            .and_then(|c| c[1].parse::<u32>().ok());
        glyphs.minor.push(GlyphEntry {
            spell_id,
            name: a.text().collect::<String>().trim().to_string(),
            icon: String::new(),
            tooltip_html: String::new(),
        });
    }
    glyphs
}

fn parse_talent_frames<'a, I>(frames: I) -> Vec<TalentTree>
where
    I: IntoIterator<Item = ElementRef<'a>>,
{
    let info_sel = sel(".talent-tree-info");
    let span_sel = sel("span");
    let tier_sel = sel(".tier");
    let a_talent_sel = sel("a.talent");
    let pts_sel = sel(".talent-points");

    let mut trees = Vec::new();
    for frame in frames {
        let mut tree_name = String::new();
        let mut tree_points = 0u32;
        let mut tree_icon = String::new();
        if let Some(info) = frame.select(&info_sel).next() {
            let info_style = info.value().attr("style").unwrap_or("");
            if let Some(cap) = STYLE_URL_RE.captures(info_style) {
                tree_icon = fix_url(cap[1].trim_matches(|c| c == '\'' || c == '"'));
            }
            let spans: Vec<ElementRef> = info.select(&span_sel).collect();
            if let Some(sp0) = spans.first() {
                tree_name = sp0.text().collect::<String>().trim().to_string();
            }
            if let Some(sp1) = spans.get(1) {
                tree_points = sp1
                    .text()
                    .collect::<String>()
                    .trim()
                    .parse::<u32>()
                    .unwrap_or(0);
            }
        }

        let mut tiers = Vec::new();
        for (tier_idx, tier_el) in frame.select(&tier_sel).enumerate() {
            let mut nodes = Vec::new();
            for a_el in tier_el.select(&a_talent_sel) {
                let href = a_el.value().attr("href").unwrap_or("");
                let spell_id = SPELL_ID_RE
                    .captures(href)
                    .and_then(|c| c[1].parse::<u32>().ok());
                let cls = a_el.value().attr("class").unwrap_or("");
                let col = COL_CLS_RE
                    .captures(cls)
                    .and_then(|c| c[1].parse::<usize>().ok())
                    .unwrap_or(0);
                let style = a_el.value().attr("style").unwrap_or("");
                let n_icon = STYLE_URL_RE
                    .captures(style)
                    .map(|c| fix_url(c[1].trim_matches(|ch| ch == '\'' || ch == '"')))
                    .unwrap_or_default();

                let mut current = 0u32;
                let mut max = 1u32;
                let mut is_max = false;
                let mut is_disabled = true;

                if let Some(pts_el) = a_el.select(&pts_sel).next() {
                    let pts_txt = pts_el.text().collect::<String>().trim().to_string();
                    let mut sp = pts_txt.split('/');
                    current = sp.next().and_then(|v| v.parse::<u32>().ok()).unwrap_or(0);
                    max = sp.next().and_then(|v| v.parse::<u32>().ok()).unwrap_or(1);
                    let p_cls = pts_el.value().attr("class").unwrap_or("");
                    is_max = p_cls.split_whitespace().any(|w| w == "max");
                    is_disabled =
                        p_cls.split_whitespace().any(|w| w == "disabled") || current == 0;
                }

                nodes.push(TalentNode {
                    tier: tier_idx,
                    col,
                    spell_id,
                    icon: n_icon,
                    current,
                    max,
                    is_max,
                    is_disabled,
                });
            }
            tiers.push(nodes);
        }

        trees.push(TalentTree {
            name: tree_name,
            points: tree_points,
            icon: tree_icon,
            tiers,
        });
    }
    trees
}

pub(crate) fn parse_talents_html(html: &str) -> Vec<TalentSpec> {
    if html.trim().is_empty() {
        return Vec::new();
    }
    let doc = Html::parse_document(html);
    let tab_sel = sel(".talent-spec-switch td[data-spec]");
    let img_sel = sel("img");

    let mut specs = Vec::new();

    for td in doc.select(&tab_sel) {
        let idx = td
            .value()
            .attr("data-spec")
            .and_then(|s| s.parse::<usize>().ok())
            .unwrap_or(0);
        let active = td
            .value()
            .attr("class")
            .map(|c| c.split_whitespace().any(|w| w == "selected"))
            .unwrap_or(false);
        let icon = td
            .select(&img_sel)
            .next()
            .and_then(|i| i.value().attr("src"))
            .map(fix_url)
            .unwrap_or_default();
        let name = td.text().collect::<String>().trim().to_string();

        let gbox_sel = sel(&format!(r#".character-glyphs div[data-glyphs="{}"]"#, idx));
        let glyphs = doc
            .select(&gbox_sel)
            .next()
            .map(parse_glyph_box)
            .unwrap_or_default();

        let frame_sel = sel(&format!("#spec-{} .talent-frame", idx));
        let trees = parse_talent_frames(doc.select(&frame_sel));

        specs.push(TalentSpec {
            index: idx,
            slot_number: idx + 1,
            active,
            name,
            icon,
            glyphs,
            trees,
        });
    }

    // Fallback for single-spec characters (no Dual Talent Specialization -> Warmane omits .talent-spec-switch!)
    if specs.is_empty() {
        let spec0_sel = sel("#spec-0 .talent-frame");
        let mut trees = parse_talent_frames(doc.select(&spec0_sel));
        if trees.is_empty() {
            let any_frame_sel = sel(".talent-frame");
            trees = parse_talent_frames(doc.select(&any_frame_sel).take(3));
        }

        let gbox0_sel = sel(r#".character-glyphs div[data-glyphs="0"]"#);
        let gbox_any_sel = sel(".character-glyphs");
        let glyphs = doc
            .select(&gbox0_sel)
            .next()
            .or_else(|| doc.select(&gbox_any_sel).next())
            .map(parse_glyph_box)
            .unwrap_or_default();

        if !trees.is_empty() || !glyphs.major.is_empty() || !glyphs.minor.is_empty() {
            let primary_tree = trees
                .iter()
                .max_by_key(|t| t.points)
                .or_else(|| trees.first());
            let name = primary_tree
                .map(|t| t.name.clone())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "Основний".to_string());
            let icon = primary_tree.map(|t| t.icon.clone()).unwrap_or_default();
            specs.push(TalentSpec {
                index: 0,
                slot_number: 1,
                active: true,
                name,
                icon,
                glyphs,
                trees,
            });
        }
    }

    specs.sort_by(|a, b| b.active.cmp(&a.active).then_with(|| a.index.cmp(&b.index)));
    specs
}

fn parse_achievements_fragment(html_content: &str) -> Vec<ParsedAchievement> {
    if html_content.trim().is_empty() {
        return Vec::new();
    }
    let frag = Html::parse_fragment(html_content);
    let ach_sel = sel(".achievement");
    let pts_sel = sel(".points");
    let icon_sel = sel(".icon img");
    let title_sel = sel(".title");
    let desc_sel = sel(".description");
    let date_sel = sel(".date");

    let mut list = Vec::new();
    for el in frag.select(&ach_sel) {
        let id_attr = el.value().attr("id").unwrap_or("");
        let Some(id) = ACH_ID_RE
            .captures(id_attr)
            .and_then(|c| c[1].parse::<u32>().ok())
        else {
            continue;
        };
        let cls = el.value().attr("class").unwrap_or("");
        let earned = !cls.split_whitespace().any(|w| w == "locked");
        let points = el
            .select(&pts_sel)
            .next()
            .and_then(|p| p.text().collect::<String>().trim().parse::<u32>().ok())
            .unwrap_or(0);
        let icon = el
            .select(&icon_sel)
            .next()
            .and_then(|i| i.value().attr("src"))
            .map(fix_url)
            .unwrap_or_default();
        let title = el
            .select(&title_sel)
            .next()
            .map(|t| t.text().collect::<String>().trim().to_string())
            .unwrap_or_default();
        let description = el
            .select(&desc_sel)
            .next()
            .map(|d| d.text().collect::<String>().trim().to_string())
            .unwrap_or_default();
        let date_raw = el
            .select(&date_sel)
            .next()
            .map(|d| d.text().collect::<String>().trim().to_string())
            .unwrap_or_default();
        let date = if date_raw.is_empty() {
            None
        } else {
            Some(EARNED_PREFIX_RE.replace(&date_raw, "").trim().to_string())
        };

        list.push(ParsedAchievement {
            id,
            earned,
            points,
            icon,
            title,
            description,
            date,
            category_id: None,
        });
    }
    list
}

async fn fetch_achievement_categories(
    name: &str,
    realm: &str,
    categories: &[&str],
    warmane_sem: Arc<Semaphore>,
) -> HashMap<String, Vec<ParsedAchievement>> {
    let url = format!(
        "https://armory.warmane.com/character/{}/{}/achievements",
        urlencoding::encode(name),
        urlencoding::encode(realm)
    );
    let mut handles = Vec::with_capacity(categories.len());

    for &cat_id in categories {
        let sem_c = Arc::clone(&warmane_sem);
        let url_c = url.clone();
        let cid = cat_id.to_string();
        handles.push(tokio::spawn(async move {
            let list = match post_form_text_sem(&url_c, format!("category={}", cid), 4_500, &sem_c).await {
                Ok(raw) => serde_json::from_str::<serde_json::Value>(&raw)
                    .ok()
                    .and_then(|j| j.get("content")?.as_str().map(parse_achievements_fragment))
                    .unwrap_or_default(),
                Err(_) => Vec::new(),
            };
            (cid, list)
        }));
    }

    let mut by_cat = HashMap::new();
    for h in handles {
        if let Ok((cid, list)) = h.await {
            by_cat.insert(cid, list);
        }
    }
    by_cat
}

async fn fetch_wotlk_achievements(
    name: &str,
    realm: &str,
    warmane_sem: Arc<Semaphore>,
) -> RaidProgression {
    let by_cat = fetch_achievement_categories(
        name,
        realm,
        &WOTLK_CORE_ACHIEVEMENT_CATEGORIES,
        warmane_sem,
    )
    .await;
    build_raid_progression(&by_cat)
}

fn parse_statistics_fragment(html_content: &str) -> Vec<(String, u32)> {
    if html_content.trim().is_empty() {
        return Vec::new();
    }
    let frag = Html::parse_fragment(html_content);
    let tr_sel = sel("tr");
    let td_sel = sel("td");
    let mut rows = Vec::new();
    for tr in frag.select(&tr_sel) {
        let tds: Vec<ElementRef> = tr.select(&td_sel).collect();
        if tds.len() < 2 {
            continue;
        }
        let desc = tds[0].text().collect::<String>().trim().to_string();
        if desc.is_empty() {
            continue;
        }
        let raw_val = tds[1].text().collect::<String>();
        let digits: String = raw_val.chars().filter(|c| c.is_ascii_digit()).collect();
        let val = digits.parse::<u32>().unwrap_or(0);
        rows.push((desc, val));
    }
    rows
}

async fn fetch_wotlk_boss_kills(
    name: &str,
    realm: &str,
    warmane_sem: Arc<Semaphore>,
) -> CharacterBossKills {
    let url = format!(
        "https://armory.warmane.com/character/{}/{}/statistics",
        urlencoding::encode(name),
        urlencoding::encode(realm)
    );
    let mut handles = Vec::with_capacity(WOTLK_STAT_CATEGORIES.len());
    for cid in WOTLK_STAT_CATEGORIES {
        let sem_c = Arc::clone(&warmane_sem);
        let url_c = url.clone();
        let cat = cid.to_string();
        handles.push(tokio::spawn(async move {
            match post_form_text_sem(&url_c, format!("category={}", cat), 4_500, &sem_c).await {
                Ok(raw) => serde_json::from_str::<serde_json::Value>(&raw)
                    .ok()
                    .and_then(|j| j.get("content")?.as_str().map(parse_statistics_fragment))
                    .unwrap_or_default(),
                Err(_) => Vec::new(),
            }
        }));
    }

    let mut all_rows = Vec::new();
    for h in handles {
        if let Ok(mut list) = h.await {
            all_rows.append(&mut list);
        }
    }
    build_boss_kills(&all_rows)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CharacterRaidsEnrichment {
    pub name: String,
    pub realm: String,
    pub raid_progression: RaidProgression,
    pub boss_kills: CharacterBossKills,
}

pub async fn enrich_character_raids(
    store: &Arc<Store>,
    raw_name: &str,
    raw_realm: &str,
) -> Result<CharacterRaidsEnrichment, String> {
    let name = raw_name.trim();
    let realm = if raw_realm.trim().is_empty() {
        "Lordaeron"
    } else {
        raw_realm.trim()
    };
    if name.is_empty() {
        return Err("Введіть ім'я персонажа".to_string());
    }

    let existing = store.get_player(name, realm, 0);
    if let Some(ref ch) = existing {
        if ch.level > 0 && ch.level < 80 {
            return Ok(CharacterRaidsEnrichment {
                name: ch.name.clone(),
                realm: ch.realm.clone(),
                raid_progression: ch.raid_progression.clone().unwrap_or_else(|| build_raid_progression(&HashMap::new())),
                boss_kills: CharacterBossKills::default(),
            });
        }
        // Already fully enriched (both extra categories & boss_kills present)
        let has_extra = ch
            .raid_progression
            .as_ref()
            .and_then(|rp| rp.raids.iter().find(|r| r.id == "ulduar"))
            .map(|u| u.total_count > 0)
            .unwrap_or(false);
        if has_extra && ch.boss_kills.is_some() {
            return Ok(CharacterRaidsEnrichment {
                name: ch.name.clone(),
                realm: ch.realm.clone(),
                raid_progression: ch.raid_progression.clone().unwrap(),
                boss_kills: ch.boss_kills.clone().unwrap(),
            });
        }
    }

    // Reconstruct already-fetched core categories from cache so we never re-fetch ICC25/ICC10/RS25/ToGC25!
    let mut by_cat: HashMap<String, Vec<ParsedAchievement>> = HashMap::new();
    if let Some(ref ch) = existing {
        if let Some(ref rp) = ch.raid_progression {
            for r in &rp.raids {
                for a in &r.achievements {
                    if let Some(ref cid) = a.category_id {
                        let list = by_cat.entry(cid.clone()).or_default();
                        if !list.iter().any(|x| x.id == a.id) {
                            list.push(a.clone());
                        }
                    }
                }
            }
        }
    }

    let mut missing_cats: Vec<&str> = WOTLK_EXTRA_ACHIEVEMENT_CATEGORIES
        .iter()
        .copied()
        .filter(|cid| !by_cat.get(*cid).map(|v| !v.is_empty()).unwrap_or(false))
        .collect();
    for &core_cid in &WOTLK_CORE_ACHIEVEMENT_CATEGORIES {
        if !by_cat.get(core_cid).map(|v| !v.is_empty()).unwrap_or(false) {
            missing_cats.push(core_cid);
        }
    }

    let sem = Arc::new(Semaphore::new(4));
    let (extra_map, bk) = tokio::join!(
        async {
            if missing_cats.is_empty() {
                HashMap::new()
            } else {
                fetch_achievement_categories(name, realm, &missing_cats, Arc::clone(&sem)).await
            }
        },
        fetch_wotlk_boss_kills(name, realm, Arc::clone(&sem))
    );

    for (cid, list) in extra_map {
        if !list.is_empty() {
            by_cat.insert(cid, list);
        }
    }
    let full_prog = build_raid_progression(&by_cat);

    if let Some(mut ch) = existing {
        ch.raid_progression = Some(full_prog.clone());
        ch.boss_kills = Some(bk.clone());
        store.set_player(&ch.name, &ch.realm, ch.clone());
        return Ok(CharacterRaidsEnrichment {
            name: ch.name,
            realm: ch.realm,
            raid_progression: full_prog,
            boss_kills: bk,
        });
    }

    Ok(CharacterRaidsEnrichment {
        name: name.to_string(),
        realm: realm.to_string(),
        raid_progression: full_prog,
        boss_kills: bk,
    })
}

fn record_character_history(store: &Arc<Store>, c: &CharacterData) {
    if c.name.is_empty() {
        return;
    }
    let active_spec = c
        .talent_specs
        .iter()
        .find(|s| s.active)
        .or_else(|| c.talent_specs.first())
        .map(|s| s.name.clone())
        .or_else(|| c.talents_summary.first().map(|t| t.tree.clone()))
        .unwrap_or_default();

    store.add_history(HistoryEntry {
        name: c.name.clone(),
        realm: c.realm.clone(),
        class_name: c.class_name.clone(),
        class_color: c.class_color.clone(),
        guild: c.guild.clone(),
        gear_score: c.gear_score,
        gs_color: c.gs_color.clone(),
        grade: c.audit.grade.clone(),
        spec: active_spec,
        inspected_at: 0,
    });
}

pub async fn inspect_character(
    store: &Arc<Store>,
    raw_name: &str,
    raw_realm: &str,
    force: bool,
    skip_history: bool,
    batch_mode: bool,
) -> Result<CharacterData, String> {
    let name = raw_name.trim();
    let realm = if raw_realm.trim().is_empty() {
        "Lordaeron"
    } else {
        raw_realm.trim()
    };
    if name.is_empty() {
        return Err("Введіть ім'я персонажа".to_string());
    }

    let prev_cached = store.get_player(name, realm, 0);
    if !force {
        if let Some(mut cached) = prev_cached.clone() {
            let age_ms = crate::store::now_ms().saturating_sub(cached.fetched_at);
            if age_ms <= 5 * 60 * 1000 && cached.raid_progression.is_some() {
                cached.audit = run_raid_audit(&mut cached);
                if !skip_history {
                    record_character_history(store, &cached);
                }
                cached.from_cache = true;
                return Ok(cached);
            }
        }
    }

    let base_char_url = format!(
        "https://armory.warmane.com/character/{}/{}",
        urlencoding::encode(name),
        urlencoding::encode(realm)
    );
    let summary_url = format!("{}/summary", base_char_url);
    let talents_url = format!("{}/talents", base_char_url);
    let warmane_sem = Arc::new(Semaphore::new(if batch_mode { 2 } else { 4 }));

    // Stage 1A: Fetch /summary first (in parallel with /talents + glyphs), THEN run CoT items + lvl-80 achievements concurrently!
    // This gives /summary & /talents 100% uncontested priority, avoids 12 wasted POSTs on <80 characters or typos,
    // and offloads /statistics boss kills to non-blocking background enrichment!
    let summary_and_raids_pipeline = {
        let store_c = Arc::clone(store);
        let url_c = summary_url.clone();
        let sem_c = Arc::clone(&warmane_sem);
        let name_c = name.to_string();
        let realm_c = realm.to_string();
        async move {
            let summary_html = fetch_text(&url_c, 8_000, 2).await?;
            let mut parsed = parse_summary_html(&summary_html)?;
            let has_bs_400 = parsed
                .professions
                .iter()
                .any(|(pn, sk)| pn == "Blacksmithing" && *sk >= 400);

            let items_fut = async {
                let item_sem = Arc::new(Semaphore::new(16));
                let mut item_tasks = Vec::new();
                for (idx, slot) in parsed.equipment.iter().enumerate() {
                    if let Some(item_id) = slot.item_id {
                        let sem_i = Arc::clone(&item_sem);
                        let st_i = Arc::clone(&store_c);
                        let ench = slot.enchant_id;
                        let gems = slot.gem_ids.clone();
                        let need_base = slot.slot_key == "waist"
                            || (has_bs_400 && matches!(slot.slot_key.as_str(), "wrist" | "hands"));
                        item_tasks.push(tokio::spawn(async move {
                            let _p = sem_i.acquire().await.ok();
                            let details =
                                fetch_item_details(&st_i, item_id, ench, &gems, need_base).await;
                            (idx, details)
                        }));
                    }
                }
                let mut resolved = Vec::with_capacity(item_tasks.len());
                for task in item_tasks {
                    if let Ok(pair) = task.await {
                        resolved.push(pair);
                    }
                }
                resolved
            };

            let ach_fut = async {
                if parsed.level < 80 {
                    build_raid_progression(&HashMap::new())
                } else {
                    fetch_wotlk_achievements(&name_c, &realm_c, sem_c).await
                }
            };

            let (resolved_items, raid_prog) = tokio::join!(items_fut, ach_fut);
            for (idx, maybe_details) in resolved_items {
                if let (Some(slot), Some(details)) = (parsed.equipment.get_mut(idx), maybe_details) {
                    if slot.name.is_empty() && !details.name.is_empty() {
                        slot.name = details.name;
                    }
                    if slot.icon.is_empty() && !details.icon.is_empty() {
                        slot.icon = format!(
                            "https://cdn.warmane.com/wotlk/icons/large/{}.jpg",
                            details.icon
                        );
                    }
                    slot.quality = details.quality;
                    slot.ilvl = details.ilvl;
                    slot.slot_label = details.slot_label;
                    slot.armor_type = details.armor_type;
                    slot.enchant_text = details.enchant_text;
                    slot.gems = details.gems;
                    slot.empty_sockets = details.empty_sockets;
                    slot.base_sockets = details.base_sockets;
                    slot.is_pvp = details.is_pvp;
                    slot.tooltip_html = details.tooltip_html;
                }
            }

            Ok::<(ParsedSummary, RaidProgression), String>((parsed, raid_prog))
        }
    };

    let talents_pipeline = {
        let store_c = Arc::clone(store);
        let url_c = talents_url.clone();
        async move {
            let mut talent_specs = fetch_text(&url_c, 7_000, 2)
                .await
                .ok()
                .map(|h| parse_talents_html(&h))
                .unwrap_or_default();

            let mut unique_glyph_ids = HashSet::new();
            for sp in &talent_specs {
                for g in sp.glyphs.major.iter().chain(sp.glyphs.minor.iter()) {
                    if let Some(sid) = g.spell_id {
                        unique_glyph_ids.insert(sid);
                    }
                }
            }
            let glyph_sem = Arc::new(Semaphore::new(8));
            let mut glyph_tasks = Vec::new();
            for sid in unique_glyph_ids {
                let sem_g = Arc::clone(&glyph_sem);
                let st_g = Arc::clone(&store_c);
                glyph_tasks.push(tokio::spawn(async move {
                    let _p = sem_g.acquire().await.ok();
                    (sid, fetch_spell_tooltip(&st_g, sid).await)
                }));
            }
            let mut glyph_map = HashMap::new();
            for t in glyph_tasks {
                if let Ok((sid, Some(sp))) = t.await {
                    glyph_map.insert(sid, sp);
                }
            }
            for sp in &mut talent_specs {
                for g in sp.glyphs.major.iter_mut().chain(sp.glyphs.minor.iter_mut()) {
                    if let Some(sid) = g.spell_id {
                        if let Some(resolved) = glyph_map.get(&sid) {
                            g.icon = resolved.icon.clone();
                            g.tooltip_html = resolved.tooltip_html.clone();
                        }
                    }
                }
            }
            talent_specs
        }
    };

    let (summary_and_raids_res, talent_specs) =
        tokio::join!(summary_and_raids_pipeline, talents_pipeline);

    let (mut parsed_summary, mut raid_prog) = summary_and_raids_res?;
    // If Warmane rate-limited achievement POSTs (0 total achievements returned) and we had prior cached progression, keep it
    if raid_prog.raids.iter().all(|r| r.total_count == 0) {
        if let Some(prev_rp) = prev_cached.as_ref().and_then(|p| p.raid_progression.clone()) {
            if prev_rp.raids.iter().any(|r| r.total_count > 0) {
                raid_prog = prev_rp;
            }
        }
    }
    let boss_kills_opt = if force {
        None
    } else {
        prev_cached.and_then(|p| p.boss_kills)
    };

    // GearScoreLite calculation
    let class_name = parsed_summary.class_name.clone();
    let gs_info = calculate_character_gear_score(&mut parsed_summary.equipment, &class_name);

    let professions: Vec<ProfessionEntry> = parsed_summary
        .professions
        .into_iter()
        .map(|(p_name, skill)| {
            let ico = prof_icon_name(&p_name).unwrap_or("inv_misc_questionmark");
            ProfessionEntry {
                name: p_name,
                skill,
                icon: format!("https://cdn.warmane.com/wotlk/icons/medium/{}.jpg", ico),
            }
        })
        .collect();

    let (cls_color, cls_ico) = class_meta(&class_name);

    let mut character = CharacterData {
        name: if parsed_summary.name.is_empty() {
            name.to_string()
        } else {
            parsed_summary.name
        },
        realm: if parsed_summary.realm.is_empty() {
            realm.to_string()
        } else {
            parsed_summary.realm
        },
        online: false,
        level: if parsed_summary.level > 0 { parsed_summary.level } else { 80 },
        faction: String::new(),
        race: parsed_summary.race,
        gender: String::new(),
        class_name,
        class_color: cls_color.to_string(),
        class_icon: format!("https://cdn.warmane.com/wotlk/icons/medium/{}.jpg", cls_ico),
        guild: parsed_summary.guild,
        achievement_points: parsed_summary.achievement_points,
        honorable_kills: 0,
        armory_url: summary_url,
        gear_score: gs_info.gear_score,
        gs_color: gs_info.color.hex,
        gs_quality: gs_info.color.description,
        avg_ilvl: gs_info.avg_ilvl,
        equipment: parsed_summary.equipment,
        stats: parsed_summary.stats,
        talents_summary: parsed_summary.talents_summary,
        talent_specs,
        professions,
        pvp_teams: Vec::new(),
        raid_progression: Some(raid_prog),
        boss_kills: boss_kills_opt,
        audit: Default::default(),
        fetched_at: 0,
        from_cache: false,
    };

    character.audit = run_raid_audit(&mut character);
    store.set_player(&character.name, &character.realm, character.clone());
    if !skip_history {
        record_character_history(store, &character);
    }

    Ok(character)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SummarizedEquipItem {
    pub slot_key: String,
    pub item_id: u32,
    pub name: String,
    pub ilvl: u32,
    pub icon: String,
}

pub fn summarize_cached_player_gear(c: &CharacterData) -> Vec<SummarizedEquipItem> {
    c.equipment
        .iter()
        .filter_map(|eq| {
            let id = eq.item_id?;
            if !matches!(
                eq.slot_key.as_str(),
                "trinket1" | "trinket2" | "mainhand" | "offhand" | "ranged"
            ) {
                return None;
            }
            Some(SummarizedEquipItem {
                slot_key: eq.slot_key.clone(),
                item_id: id,
                name: if eq.name.is_empty() {
                    format!("Item #{}", id)
                } else {
                    eq.name.clone()
                },
                ilvl: eq.ilvl,
                icon: eq.icon.clone(),
            })
        })
        .collect()
}

fn parse_stat_num_f64(raw: &str) -> f64 {
    let cleaned: String = raw
        .chars()
        .take_while(|c| c.is_ascii_digit() || *c == '.' || *c == ',' || *c == ' ')
        .filter(|c| c.is_ascii_digit() || *c == '.')
        .collect();
    cleaned.parse::<f64>().unwrap_or(0.0)
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CharacterUtilities {
    pub am: bool,
    pub dsac: bool,
    pub dg: bool,
    pub mana_tide: bool,
    pub ps: bool,
    pub gs: bool,
    pub amz: bool,
    pub tranq: bool,
    pub imp_tranq: bool,
    pub fear_ward: bool,
    pub has_talents: bool,
}

/// Strictly class-aware WotLK 3.3.5a spec-to-role classifier covering all 10 classes / 30 specs.
/// Note: dual-role specs (Feral Combat, Blood/Frost/Unholy DK) use their standard default here;
/// call `infer_character_role(&CharacterData)` when talents/stats are available to disambiguate Bear vs Cat and Tank vs DPS DK.
pub(crate) fn infer_spec_role(class_name: &str, spec_name: &str) -> &'static str {
    let c = class_name.trim().to_ascii_lowercase();
    let s = spec_name.trim().to_ascii_lowercase();

    // Pure ranged / pure melee classes (unambiguous regardless of spec, even when spec is empty or shared like "Frost")
    match c.as_str() {
        "mage" | "warlock" | "hunter" => return "ranged",
        "rogue" => return "melee",
        _ => {}
    }

    if s.is_empty() {
        return "unknown";
    }

    match c.as_str() {
        "warrior" => {
            if s.contains("protection") {
                "tank"
            } else {
                "melee" // Fury, Arms
            }
        }
        "paladin" => {
            if s.contains("protection") {
                "tank"
            } else if s.contains("holy") {
                "healer"
            } else {
                "melee" // Retribution
            }
        }
        "priest" => {
            if s.contains("shadow") {
                "ranged"
            } else if s.contains("discipline") || s.contains("holy") {
                "healer"
            } else {
                "healer"
            }
        }
        "shaman" => {
            if s.contains("restoration") {
                "healer"
            } else if s.contains("elemental") {
                "ranged"
            } else {
                "melee" // Enhancement
            }
        }
        "druid" => {
            if s.contains("restoration") {
                "healer"
            } else if s.contains("balance") {
                "ranged"
            } else {
                "melee" // Feral Combat (Bear disambiguated by infer_character_role)
            }
        }
        "death knight" => {
            if s.contains("blood") {
                "tank" // Blood Tank default; Blood DPS disambiguated by infer_character_role
            } else {
                "melee" // Frost, Unholy (Tank variants disambiguated by infer_character_role)
            }
        }
        _ => {
            if s.contains("protection") || s.contains("blood") {
                "tank"
            } else if s.contains("holy") || s.contains("discipline") || s.contains("restoration") {
                "healer"
            } else if s.contains("balance") || s.contains("elemental") || s.contains("shadow") {
                "ranged"
            } else {
                "melee"
            }
        }
    }
}

/// Full character role inference using class + active spec + talent tree nodes + gear stats.
/// Accurately resolves all 30 WotLK specs including Feral Bear vs Cat, Blood/Frost/Unholy DK Tank vs DPS,
/// and never misclassifies high-armor Balance Moonkins as tanks.
pub(crate) fn infer_character_role(c: &CharacterData) -> &'static str {
    let cls = c.class_name.trim().to_ascii_lowercase();
    match cls.as_str() {
        "mage" | "warlock" | "hunter" => return "ranged",
        "rogue" => return "melee",
        _ => {}
    }

    let active_spec = c
        .talent_specs
        .iter()
        .find(|s| s.active)
        .or_else(|| c.talent_specs.first());
    let spec_name = active_spec
        .map(|s| s.name.as_str())
        .filter(|s| !s.is_empty())
        .or_else(|| c.talents_summary.first().map(|t| t.tree.as_str()))
        .unwrap_or("");
    let s = spec_name.trim().to_ascii_lowercase();

    let armor = parse_stat_num_f64(&c.stats.defense.armor);
    let dodge = parse_stat_num_f64(&c.stats.defense.dodge);
    let parry = parse_stat_num_f64(&c.stats.defense.parry);
    let stamina = parse_stat_num_f64(&c.stats.attributes.stamina);
    let spell_power = parse_stat_num_f64(&c.stats.spell.power);
    let avoidance = dodge + parry;

    // 1. Druid: Bear Tank vs Cat DPS vs Balance vs Restoration
    if cls == "druid" {
        if s.contains("balance") {
            return "ranged";
        }
        if s.contains("restoration") {
            return "healer";
        }
        if s.contains("feral") {
            if let Some(sp) = active_spec {
                if let Some(feral_tree) = sp
                    .trees
                    .iter()
                    .find(|t| t.name.to_ascii_lowercase().contains("feral"))
                {
                    let mut protector_pts = 0u32;
                    let mut natural_reaction_pts = 0u32;
                    let mut thick_hide_pts = 0u32;
                    for tier in &feral_tree.tiers {
                        for n in tier {
                            if n.current == 0 {
                                continue;
                            }
                            let ico = n.icon.to_ascii_lowercase();
                            let sid = n.spell_id.unwrap_or(0);
                            if (n.tier == 6 && n.col == 0)
                                || ico.contains("challangingroar")
                                || (57873..=57877).contains(&sid)
                            {
                                protector_pts = protector_pts.max(n.current);
                            } else if (n.tier == 5 && n.col == 0)
                                || ico.contains("bullrush")
                                || (57878..=57881).contains(&sid)
                            {
                                natural_reaction_pts = natural_reaction_pts.max(n.current);
                            } else if (n.tier == 1 && n.col == 2)
                                || ico.contains("pelt_bear_03")
                                || (16929..=16931).contains(&sid)
                            {
                                thick_hide_pts = thick_hide_pts.max(n.current);
                            }
                        }
                    }
                    if protector_pts >= 2 || (natural_reaction_pts >= 2 && thick_hide_pts >= 2) {
                        return "tank";
                    }
                    if !feral_tree.tiers.is_empty() {
                        // Talent nodes inspected & zero Bear tank talents -> Cat DPS
                        return "melee";
                    }
                }
            }
            // Fallback when talent grid wasn't scraped (e.g. summary-only cache): Dire Bear tank has >24k armor
            return if armor >= 24_000.0 { "tank" } else { "melee" };
        }
        // Empty spec druid fallback from stats
        if armor >= 24_000.0 && spell_power < 1000.0 {
            return "tank";
        }
        return "unknown";
    }

    // 2. Death Knight: Blood Tank vs Blood DPS, Frost Tank vs Frost DPS, Unholy Tank vs DPS
    //    (Immune to Warmane Armory stale dual-spec armor/dodge cache when active talent tree is DPS like 3/53/15!)
    if cls == "death knight" {
        let get_pts = |idx: usize| -> u32 {
            active_spec
                .and_then(|sp| sp.trees.get(idx).map(|t| t.points))
                .or_else(|| {
                    c.talents_summary
                        .first()
                        .and_then(|ts| ts.points.get(idx).copied())
                })
                .unwrap_or(0)
        };
        let blood_pts = get_pts(0);
        let frost_pts = get_pts(1);
        let unholy_pts = get_pts(2);
        let total_pts = blood_pts + frost_pts + unholy_pts;

        let mut has_nodes = false;
        let mut blade_barrier_pts = 0u32;
        let mut anticipation_pts = 0u32;
        let mut toughness_pts = 0u32;
        let mut frigid_pts = 0u32;
        if let Some(sp) = active_spec {
            for (t_idx, tr) in sp.trees.iter().enumerate() {
                for tier in &tr.tiers {
                    if !tier.is_empty() {
                        has_nodes = true;
                    }
                    for n in tier {
                        if n.current == 0 {
                            continue;
                        }
                        let sid = n.spell_id.unwrap_or(0);
                        let ico = n.icon.to_ascii_lowercase();
                        // Exact WotLK 3.3.5a DK tank talent nodes (strict spell IDs, never broad ranges that hit Subversion/Killing Machine!)
                        if (t_idx == 0 && n.tier == 0 && n.col == 2)
                            || matches!(sid, 49182 | 49500 | 49501 | 55225 | 55226)
                            || ico.contains("upgrademoonglaive")
                        {
                            blade_barrier_pts = blade_barrier_pts.max(n.current);
                        } else if (t_idx == 1 && n.tier == 0 && n.col == 2)
                            || matches!(sid, 49042 | 49786 | 49787 | 49788 | 49789)
                            || ico.contains("spell_holy_devotion")
                        {
                            toughness_pts = toughness_pts.max(n.current);
                        } else if (t_idx == 2 && n.tier == 0 && n.col == 2)
                            || (55129..=55133).contains(&sid)
                            || ico.contains("mirrorimage")
                        {
                            anticipation_pts = anticipation_pts.max(n.current);
                        } else if (t_idx == 1 && n.tier == 5 && n.col == 2)
                            || matches!(sid, 49186 | 51108 | 51109)
                        {
                            frigid_pts = frigid_pts.max(n.current);
                        }
                    }
                }
            }
        }

        let has_tank_stats = (armor >= 24_000.0 && avoidance >= 35.0)
            || (avoidance >= 38.0 && stamina >= 3000.0);
        let has_clear_dps_stats = armor > 0.0 && armor < 21_000.0 && avoidance < 28.0;

        if s.contains("blood") {
            if has_nodes {
                // Blood DPS (51/0/20 etc.) skips Blade Barrier / Anticipation / Toughness
                if blade_barrier_pts == 0 && anticipation_pts == 0 && toughness_pts == 0 && frost_pts < 8 {
                    return "melee";
                }
                return "tank";
            }
            if frost_pts < 8 && (has_clear_dps_stats || unholy_pts >= 15) {
                return "melee"; // Blood DPS (e.g. 51/0/20 ArP)
            }
            return "tank";
        }

        if s.contains("frost") || s.contains("unholy") {
            if has_nodes {
                return if blade_barrier_pts >= 3 && (toughness_pts >= 3 || anticipation_pts >= 3 || frigid_pts >= 2) {
                    "tank"
                } else {
                    "melee"
                };
            }
            // If point split is known, a Frost/Unholy Tank MUST have >=5 pts in Blood for Blade Barrier!
            // (Prevents 3/53/15 or 0/53/18 DW Frost DPS with stale Armory tank stats from becoming a tank!)
            if total_pts > 0 {
                return if blood_pts >= 5 && frost_pts >= 15 && has_tank_stats {
                    "tank"
                } else {
                    "melee"
                };
            }
            return if has_tank_stats { "tank" } else { "melee" };
        }

        if has_tank_stats {
            return "tank";
        }
        return "unknown";
    }

    // 3. Unambiguous spec lookup for Warrior, Paladin, Priest, Shaman
    let by_spec = infer_spec_role(&cls, spec_name);
    if by_spec != "unknown" {
        return by_spec;
    }

    // 4. Empty-spec stats fallback for Warrior / Paladin
    if cls == "paladin" {
        if armor >= 22_000.0 && avoidance >= 28.0 {
            return "tank";
        }
        if spell_power >= 1800.0 {
            return "healer";
        }
    } else if cls == "warrior" && armor >= 22_000.0 && avoidance >= 28.0 {
        return "tank";
    }

    "unknown"
}

/// Extracts real raid-defensive utility flags from active WotLK 3.3.5a talent nodes (with safe spec fallbacks).
pub(crate) fn extract_character_utilities(c: &CharacterData) -> CharacterUtilities {
    let cls = c.class_name.trim().to_ascii_lowercase();
    let active_spec = c
        .talent_specs
        .iter()
        .find(|s| s.active)
        .or_else(|| c.talent_specs.first());
    let spec_name = active_spec
        .map(|s| s.name.as_str())
        .filter(|s| !s.is_empty())
        .or_else(|| c.talents_summary.first().map(|t| t.tree.as_str()))
        .unwrap_or("");
    let s = spec_name.trim().to_ascii_lowercase();

    let mut u = CharacterUtilities {
        tranq: cls == "druid",
        fear_ward: cls == "priest",
        ..Default::default()
    };

    let has_nodes = active_spec
        .map(|sp| sp.trees.iter().any(|t| t.tiers.iter().any(|r| !r.is_empty())))
        .unwrap_or(false);
    u.has_talents = has_nodes;

    if let Some(sp) = active_spec {
        if has_nodes {
            for tree in &sp.trees {
                for tier in &tree.tiers {
                    for n in tier {
                        if n.current == 0 {
                            continue;
                        }
                        let sid = n.spell_id.unwrap_or(0);
                        let ico = n.icon.to_ascii_lowercase();
                        if cls == "paladin" {
                            if sid == 31821 || ico.contains("auramastery") {
                                u.am = true;
                            }
                            if sid == 64205 || sid == 53530 || ico.contains("powerwordbarrier") {
                                u.dsac = true;
                            }
                            if sid == 53530 || sid == 53527 {
                                u.dg = true;
                            }
                        } else if cls == "shaman" {
                            if sid == 16190 || ico.contains("summonwaterelemental") {
                                u.mana_tide = true;
                            }
                        } else if cls == "priest" {
                            if sid == 33206 || ico.contains("painsupression") {
                                u.ps = true;
                            }
                            if sid == 47788 || ico.contains("guardianspirit") {
                                u.gs = true;
                            }
                        } else if cls == "druid" {
                            if sid == 17123 || sid == 17124 {
                                u.imp_tranq = true;
                            }
                        } else if cls == "death knight"
                            && (sid == 51052 || ico.contains("antimagiczone"))
                        {
                            u.amz = true;
                        }
                    }
                }
            }
            return u;
        }
    }

    // Fallback when full talent grid isn't present in cache (use spec + point split when available)
    let pts: Vec<u32> = active_spec
        .filter(|sp| !sp.trees.is_empty())
        .map(|sp| sp.trees.iter().map(|t| t.points).collect())
        .or_else(|| c.talents_summary.first().map(|t| t.points.clone()))
        .unwrap_or_default();

    if cls == "paladin" {
        if s.contains("holy") {
            u.am = true;
            u.dsac = pts.get(1).copied().unwrap_or(20) >= 11;
            u.dg = pts.get(1).copied().unwrap_or(20) >= 17;
        } else if s.contains("protection") {
            u.dsac = true;
            u.dg = true;
        } else if s.contains("retribution") {
            if pts.first().copied().unwrap_or(0) >= 11 {
                u.am = true;
            }
            if pts.get(1).copied().unwrap_or(0) >= 11 {
                u.dsac = true;
            }
            if pts.get(1).copied().unwrap_or(0) >= 17 {
                u.dg = true;
            }
        }
    } else if cls == "shaman" && s.contains("restoration") {
        u.mana_tide = true;
    } else if cls == "priest" {
        if s.contains("discipline") {
            u.ps = true;
        } else if s.contains("holy") {
            u.gs = true;
        }
    }

    u
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct RosterEnrichment {
    #[serde(rename = "cachedGS")]
    pub cached_gs: Option<u32>,
    pub cached_gs_color: Option<String>,
    pub cached_grade: Option<String>,
    pub cached_spec: Option<String>,
    pub cached_spec_icon: Option<String>,
    pub cached_talent_split: Option<String>,
    pub cached_off_spec: Option<String>,
    pub cached_role: String,
    pub cached_badges: Vec<String>,
    pub cached_equip: Vec<SummarizedEquipItem>,
}

pub fn build_roster_enrichment(cached: Option<&CharacterData>, class_name: &str) -> RosterEnrichment {
    let Some(c) = cached else {
        return RosterEnrichment {
            cached_role: "unknown".to_string(),
            ..Default::default()
        };
    };

    let active_idx = c.talent_specs.iter().position(|s| s.active).unwrap_or(0);
    let active_obj = c.talent_specs.get(active_idx);
    let off_obj = c
        .talent_specs
        .iter()
        .enumerate()
        .find(|(i, _)| *i != active_idx)
        .map(|(_, s)| s);

    let active_spec_name = active_obj
        .map(|s| s.name.clone())
        .or_else(|| c.talents_summary.first().map(|t| t.tree.clone()))
        .filter(|s| !s.is_empty());

    let active_split = active_obj
        .filter(|s| !s.trees.is_empty())
        .map(|s| {
            s.trees
                .iter()
                .map(|t| t.points.to_string())
                .collect::<Vec<_>>()
                .join("/")
        })
        .or_else(|| {
            c.talents_summary.first().map(|t| {
                t.points
                    .iter()
                    .map(|p| p.to_string())
                    .collect::<Vec<_>>()
                    .join("/")
            })
        });

    let off_spec = off_obj
        .filter(|s| !s.trees.is_empty())
        .map(|s| {
            format!(
                "{} ({})",
                s.name,
                s.trees
                    .iter()
                    .map(|t| t.points.to_string())
                    .collect::<Vec<_>>()
                    .join("/")
            )
        })
        .or_else(|| {
            c.talents_summary.get(1).map(|t| {
                format!(
                    "{} ({})",
                    t.tree,
                    t.points
                        .iter()
                        .map(|p| p.to_string())
                        .collect::<Vec<_>>()
                        .join("/")
                )
            })
        });

    let cls_eff = if class_name.is_empty() {
        c.class_name.as_str()
    } else {
        class_name
    };
    let role = {
        let inferred = infer_character_role(c);
        if inferred != "unknown" {
            inferred
        } else {
            infer_spec_role(cls_eff, active_spec_name.as_deref().unwrap_or(""))
        }
    };

    RosterEnrichment {
        cached_gs: if c.gear_score > 0 { Some(c.gear_score) } else { None },
        cached_gs_color: if c.gs_color.is_empty() { None } else { Some(c.gs_color.clone()) },
        cached_grade: if c.audit.grade.is_empty() { None } else { Some(c.audit.grade.clone()) },
        cached_spec: active_spec_name,
        cached_spec_icon: active_obj.map(|s| s.icon.clone()).filter(|i| !i.is_empty()),
        cached_talent_split: active_split,
        cached_off_spec: off_spec,
        cached_role: role.to_string(),
        cached_badges: c
            .raid_progression
            .as_ref()
            .map(|rp| rp.badges.iter().take(6).map(|b| b.tag.clone()).collect())
            .unwrap_or_default(),
        cached_equip: summarize_cached_player_gear(c),
    }
}

struct HtmlGuildMember {
    name: String,
    is_captain: bool,
    race: String,
    class_name: String,
    level: u32,
    rank: String,
    rank_order: i32,
    achievement_points: u32,
    professions: Vec<(String, u32)>,
}

fn parse_guild_summary_html(
    html: &str,
) -> (HashMap<String, HtmlGuildMember>, Vec<String>, String) {
    let mut members_map = HashMap::new();
    let mut rank_order_map: HashMap<String, i32> = HashMap::new();
    let mut rank_list: Vec<String> = Vec::new();
    let mut horde_cnt = 0usize;
    let mut alliance_cnt = 0usize;

    if html.trim().is_empty() {
        return (members_map, rank_list, String::new());
    }

    let doc = Html::parse_document(html);
    let tr_sel = sel("#data-table tr, table tr");
    let td_sel = sel("td");
    let a_sel = sel("a");
    let cap_sel = sel(r#"img[alt="Captain"]"#);
    let img_sel = sel("img");
    let img_alt_sel = sel("img[alt]");

    for tr in doc.select(&tr_sel) {
        let tds: Vec<ElementRef> = tr.select(&td_sel).collect();
        if tds.len() < 6 {
            continue;
        }
        let name = tds[0]
            .select(&a_sel)
            .next()
            .map(|a| a.text().collect::<String>().trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| tds[0].text().collect::<String>().trim().to_string());
        if name.is_empty() {
            continue;
        }

        let is_captain = tds[0].select(&cap_sel).next().is_some();
        let race = tds[1]
            .select(&img_sel)
            .next()
            .and_then(|i| i.value().attr("alt"))
            .unwrap_or("")
            .trim()
            .to_string();
        let class_name = tds[2]
            .select(&img_sel)
            .next()
            .and_then(|i| i.value().attr("alt"))
            .unwrap_or("")
            .trim()
            .to_string();
        let faction = tds[3]
            .select(&img_sel)
            .next()
            .and_then(|i| i.value().attr("alt"))
            .unwrap_or("")
            .trim();
        let level = tds[4]
            .text()
            .collect::<String>()
            .trim()
            .parse::<u32>()
            .unwrap_or(0);
        let rank = tds[5].text().collect::<String>().trim().to_string();
        let achievement_points = tds
            .get(6)
            .and_then(|td| td.text().collect::<String>().trim().parse::<u32>().ok())
            .unwrap_or(0);

        let mut profs = Vec::new();
        if let Some(td7) = tds.get(7) {
            for img in td7.select(&img_alt_sel) {
                if let Some(p_name) = img.value().attr("alt").map(str::trim) {
                    if !p_name.is_empty() {
                        profs.push((p_name.to_string(), 450));
                    }
                }
            }
        }

        if faction == "Horde" {
            horde_cnt += 1;
        } else if faction == "Alliance" {
            alliance_cnt += 1;
        }

        let rank_order = if !rank.is_empty() {
            if let Some(&ord) = rank_order_map.get(&rank) {
                ord
            } else {
                let next_ord = rank_list.len() as i32;
                rank_order_map.insert(rank.clone(), next_ord);
                rank_list.push(rank.clone());
                next_ord
            }
        } else {
            99
        };

        members_map.insert(
            name.to_lowercase(),
            HtmlGuildMember {
                name,
                is_captain,
                race,
                class_name,
                level,
                rank,
                rank_order,
                achievement_points,
                professions: profs,
            },
        );
    }

    let dominant_faction = if horde_cnt > 0 && alliance_cnt == 0 {
        "Horde"
    } else if alliance_cnt > 0 && horde_cnt == 0 {
        "Alliance"
    } else if horde_cnt >= alliance_cnt && horde_cnt > 0 {
        "Horde"
    } else {
        ""
    };

    (members_map, rank_list, dominant_faction.to_string())
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GuildRosterMember {
    pub name: String,
    pub online: bool,
    pub level: u32,
    pub race: String,
    #[serde(rename = "class")]
    pub class_name: String,
    pub class_color: String,
    pub class_icon: String,
    pub rank: String,
    pub rank_order: i32,
    pub public_note: String,
    pub officer_note: String,
    pub local_note: String,
    pub achievement_points: u32,
    pub professions: Vec<ProfessionEntry>,
    #[serde(flatten)]
    pub enrichment: RosterEnrichment,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GuildResponse {
    pub name: String,
    pub realm: String,
    pub faction: String,
    pub member_count: usize,
    pub pve_points: u32,
    pub ranks: Vec<String>,
    pub leader: Option<serde_json::Value>,
    pub roster: Vec<GuildRosterMember>,
    pub wow_notes_synced_at: u64,
    pub wow_notes_count: usize,
}

pub async fn fetch_guild(
    store: &Arc<Store>,
    guild_name: &str,
    realm: &str,
) -> Result<GuildResponse, String> {
    let clean_guild = guild_name.trim();
    let clean_realm = if realm.trim().is_empty() {
        "Lordaeron"
    } else {
        realm.trim()
    };
    if clean_guild.is_empty() {
        return Err("Введіть назву гільдії".to_string());
    }

    let mem_key = format!("{}:{}", clean_realm.to_lowercase(), clean_guild.to_lowercase());
    let encoded_guild = urlencoding::encode(clean_guild).replace("%20", "+");
    let encoded_realm = urlencoding::encode(clean_realm);
    let api_url = format!(
        "https://armory.warmane.com/api/guild/{}/{}/summary",
        encoded_guild, encoded_realm
    );
    let html_url = format!(
        "https://armory.warmane.com/guild/{}/{}/summary",
        encoded_guild, encoded_realm
    );

    let html_fut = async { fetch_text(&html_url, 15_000, 2).await.unwrap_or_default() };
    let api_fut = async {
        let mut last_err = String::new();
        for attempt in 0..2 {
            match fetch_text(&api_url, 14_000, 1).await {
                Ok(raw) => {
                    if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&raw) {
                        if let Some(err_str) = parsed.get("error").and_then(|e| e.as_str()) {
                            last_err = format!("Warmane Guild API: {}", err_str);
                            if err_str.to_ascii_lowercase().contains("too many requests")
                                && attempt == 0
                            {
                                tokio::time::sleep(Duration::from_millis(1800)).await;
                                continue;
                            }
                        } else {
                            return Ok(parsed);
                        }
                    }
                }
                Err(e) => last_err = e,
            }
            break;
        }
        Err(if last_err.is_empty() {
            "Помилка завантаження гільдії".to_string()
        } else {
            last_err
        })
    };

    let (html_raw, api_res) = tokio::join!(html_fut, api_fut);
    let (html_members, ranks, dominant_faction) = parse_guild_summary_html(&html_raw);

    let data: serde_json::Value = match api_res {
        Ok(json) => {
            if let Ok(mut guard) = GUILD_MEM_CACHE.lock() {
                guard.insert(mem_key.clone(), json.clone());
            }
            json
        }
        Err(err_msg) => {
            let mem_cached = GUILD_MEM_CACHE
                .lock()
                .ok()
                .and_then(|g| g.get(&mem_key).cloned());
            if let Some(cached) = mem_cached {
                cached
            } else if !html_members.is_empty() {
                let captain_name = html_members
                    .values()
                    .find(|m| m.is_captain)
                    .map(|m| m.name.clone());
                let roster_json: Vec<serde_json::Value> = html_members
                    .values()
                    .map(|hm| {
                        serde_json::json!({
                            "name": hm.name,
                            "online": false,
                            "level": hm.level,
                            "race": hm.race,
                            "class": hm.class_name,
                            "achievementpoints": hm.achievement_points,
                            "professions": hm.professions.iter().map(|(pn, sk)| serde_json::json!({ "name": pn, "skill": sk })).collect::<Vec<_>>(),
                        })
                    })
                    .collect();
                serde_json::json!({
                    "name": clean_guild,
                    "realm": clean_realm,
                    "faction": dominant_faction,
                    "membercount": html_members.len(),
                    "pvepoints": 0,
                    "leader": captain_name.map(|n| serde_json::json!({ "name": n })),
                    "roster": roster_json,
                })
            } else {
                return Err(err_msg);
            }
        }
    };

    let resolved_name = data
        .get("name")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or(clean_guild)
        .to_string();
    let resolved_realm = data
        .get("realm")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or(clean_realm)
        .to_string();
    let leader = data.get("leader").filter(|v| !v.is_null()).cloned();
    let leader_name_low = leader
        .as_ref()
        .and_then(|l| l.get("name")?.as_str())
        .unwrap_or("")
        .to_lowercase();

    let local_notes = store.get_guild_member_notes_map(&resolved_realm, &resolved_name);
    let wow_paths = get_all_wow_paths(&store.get_config().wow_path);
    let wow_roster = read_wow_guild_saved_roster(&wow_paths, &resolved_name, &resolved_realm);
    let mut wow_notes_count = 0usize;

    let raw_roster = data
        .get("roster")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let mut roster = Vec::with_capacity(raw_roster.len());
    for m in raw_roster {
        let Some(m_name) = m.get("name").and_then(|v| v.as_str()) else {
            continue;
        };
        let key_low = m_name.to_lowercase();
        let hm = html_members.get(&key_low);

        let cls_name = m
            .get("class")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .or_else(|| hm.map(|h| h.class_name.as_str()))
            .unwrap_or("")
            .to_string();
        let (cls_color, cls_ico) = class_meta(&cls_name);

        let prof_arr = m
            .get("professions")
            .and_then(|p| {
                p.as_array()
                    .cloned()
                    .or_else(|| p.get("professions")?.as_array().cloned())
            })
            .unwrap_or_default();

        let professions: Vec<ProfessionEntry> = prof_arr
            .iter()
            .filter_map(|p| {
                let p_name = p.get("name")?.as_str()?.to_string();
                let skill = p
                    .get("skill")
                    .and_then(|s| {
                        s.as_u64()
                            .map(|n| n as u32)
                            .or_else(|| s.as_str()?.parse::<u32>().ok())
                    })
                    .unwrap_or(0);
                let ico = prof_icon_name(&p_name).unwrap_or("inv_misc_questionmark");
                Some(ProfessionEntry {
                    name: p_name,
                    skill,
                    icon: format!("https://cdn.warmane.com/wotlk/icons/medium/{}.jpg", ico),
                })
            })
            .collect();

        let cached_player = store.get_player(m_name, &resolved_realm, 0);
        let enrichment = build_roster_enrichment(cached_player.as_ref(), &cls_name);

        let mut rank = hm
            .map(|h| h.rank.clone())
            .filter(|r| !r.is_empty())
            .unwrap_or_else(|| {
                if !leader_name_low.is_empty() && key_low == leader_name_low {
                    "Guild Master".to_string()
                } else {
                    String::new()
                }
            });
        let mut rank_order = hm.map(|h| h.rank_order).unwrap_or_else(|| {
            if !leader_name_low.is_empty() && key_low == leader_name_low {
                0
            } else {
                99
            }
        });
        let mut public_note = String::new();
        let mut officer_note = String::new();

        if let Some(wm) = wow_roster.as_ref().and_then(|wr| wr.members.get(&key_low)) {
            if !wm.rank.is_empty() {
                rank = wm.rank.clone();
            }
            if let Some(ri) = wm.rank_index {
                rank_order = ri;
            }
            public_note = wm.public_note.clone();
            officer_note = wm.officer_note.clone();
            if !public_note.is_empty() || !officer_note.is_empty() {
                wow_notes_count += 1;
            }
        }

        let level = m
            .get("level")
            .and_then(|v| v.as_u64().map(|n| n as u32).or_else(|| v.as_str()?.parse().ok()))
            .or_else(|| hm.map(|h| h.level))
            .unwrap_or(0);
        let ach_pts = m
            .get("achievementpoints")
            .and_then(|v| v.as_u64().map(|n| n as u32).or_else(|| v.as_str()?.parse().ok()))
            .or_else(|| hm.map(|h| h.achievement_points))
            .unwrap_or(0);

        roster.push(GuildRosterMember {
            name: m_name.to_string(),
            online: m.get("online").and_then(|v| v.as_bool()).unwrap_or(false),
            level,
            race: m
                .get("race")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .or_else(|| hm.map(|h| h.race.as_str()))
                .unwrap_or("")
                .to_string(),
            class_name: cls_name,
            class_color: cls_color.to_string(),
            class_icon: format!("https://cdn.warmane.com/wotlk/icons/medium/{}.jpg", cls_ico),
            rank,
            rank_order,
            public_note,
            officer_note,
            local_note: local_notes.get(&key_low).cloned().unwrap_or_default(),
            achievement_points: ach_pts,
            professions,
            enrichment,
        });
    }

    let raw_fac = data.get("faction").and_then(|v| v.as_str()).unwrap_or("");
    let faction = if raw_fac.is_empty() || raw_fac == "Neutral" {
        if !dominant_faction.is_empty() {
            dominant_faction
        } else {
            raw_fac.to_string()
        }
    } else {
        raw_fac.to_string()
    };

    let member_count = data
        .get("membercount")
        .and_then(|v| v.as_u64())
        .map(|n| n as usize)
        .unwrap_or(roster.len());
    let pve_points = data
        .get("pvepoints")
        .and_then(|v| v.as_u64())
        .unwrap_or(0) as u32;

    store.add_saved_guild(SavedGuildEntry {
        name: resolved_name.clone(),
        realm: resolved_realm.clone(),
        faction: faction.clone(),
        member_count: member_count as u32,
    });
    store.upsert_guild_index(
        &resolved_realm,
        vec![GuildIndexEntry {
            name: resolved_name.clone(),
            realm: resolved_realm.clone(),
            faction: faction.clone(),
            member_count: member_count as u32,
            leader: leader
                .as_ref()
                .and_then(|l| l.get("name")?.as_str().map(String::from))
                .unwrap_or_default(),
            source: "visited".to_string(),
            saved: true,
            match_score: None,
        }],
    );

    Ok(GuildResponse {
        name: resolved_name,
        realm: resolved_realm,
        faction,
        member_count,
        pve_points,
        ranks,
        leader,
        roster,
        wow_notes_synced_at: wow_roster.map(|w| w.updated_at).unwrap_or(0),
        wow_notes_count,
    })
}

static GUILD_HREF_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)/guild/([^/]+)/([^/]+)/summary").unwrap());

pub async fn index_realm_guilds(
    store: &Arc<Store>,
    realm: &str,
    force: bool,
) -> Vec<GuildIndexEntry> {
    let clean_realm = if realm.trim().is_empty() {
        "Lordaeron"
    } else {
        realm.trim()
    };
    let existing = store.get_guild_index_for_realm(clean_realm);
    if !force && existing.len() >= 25 {
        return existing;
    }

    let enc_r = urlencoding::encode(clean_realm);
    let urls = [
        format!("https://armory.warmane.com/pveladder/{}", enc_r),
        format!("https://armory.warmane.com/pveladder/{}/Icecrown%20Citadel", enc_r),
        format!("https://armory.warmane.com/pveladder/{}/The%20Ruby%20Sanctum", enc_r),
        format!("https://armory.warmane.com/pveladder/{}/Trial%20of%20the%20Crusader", enc_r),
    ];

    let mut tasks = Vec::with_capacity(urls.len());
    for u in urls {
        let r_target = clean_realm.to_string();
        tasks.push(tokio::spawn(async move {
            let Ok(html) = fetch_text(&u, 12_000, 1).await else {
                return Vec::new();
            };
            let doc = Html::parse_document(&html);
            let tr_sel = sel("table tbody tr");
            let glink_sel = sel(r#"a[href*="/guild/"]"#);
            let fac_sel = sel(r#"img[src*="faction-"]"#);

            let mut found = Vec::new();
            for tr in doc.select(&tr_sel) {
                let Some(g_link) = tr.select(&glink_sel).next() else {
                    continue;
                };
                let href = g_link.value().attr("href").unwrap_or("");
                let cap = GUILD_HREF_RE.captures(href);
                let mut name = g_link.text().collect::<String>().trim().to_string();
                if name.is_empty() {
                    if let Some(c) = &cap {
                        name = urlencoding::decode(&c[1].replace('+', " "))
                            .map(|s| s.into_owned())
                            .unwrap_or_default();
                    }
                }
                let g_realm = cap
                    .and_then(|c| urlencoding::decode(&c[2]).ok().map(|s| s.into_owned()))
                    .unwrap_or_else(|| r_target.clone());

                if name.is_empty() || !g_realm.eq_ignore_ascii_case(&r_target) {
                    continue;
                }
                let fac = tr
                    .select(&fac_sel)
                    .next()
                    .and_then(|i| i.value().attr("alt"))
                    .unwrap_or("")
                    .to_string();

                found.push(GuildIndexEntry {
                    name,
                    realm: g_realm,
                    faction: fac,
                    source: "pveladder".to_string(),
                    ..Default::default()
                });
            }
            found
        }));
    }

    let mut discovered = Vec::new();
    for t in tasks {
        if let Ok(part) = t.await {
            discovered.extend(part);
        }
    }
    store.upsert_guild_index(clean_realm, discovered)
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct PlayerSearchHit {
    pub name: String,
    pub realm: String,
    #[serde(rename = "class")]
    pub class_name: String,
    pub class_color: String,
    pub class_icon: String,
    pub level: u32,
    #[serde(default)]
    pub guild: String,
    pub spec: String,
    pub gs: Option<u32>,
    #[serde(default)]
    pub in_guild: bool,
    #[serde(default)]
    pub from_armory_search: bool,
    #[serde(rename = "_matchScore", skip_serializing_if = "Option::is_none")]
    pub match_score: Option<f64>,
}

async fn search_armory_portal(term: &str) -> (Vec<PlayerSearchHit>, Vec<GuildIndexEntry>) {
    let clean = term.trim();
    if clean.chars().count() < 2 {
        return (Vec::new(), Vec::new());
    }
    let url = format!("https://armory.warmane.com/search/{}", urlencoding::encode(clean));
    let Ok(html) = fetch_text(&url, 10_000, 1).await else {
        return (Vec::new(), Vec::new());
    };

    let doc = Html::parse_document(&html);
    let tbl_sel = sel("table.dataTable");
    let tr_sel = sel("tbody tr");
    let td_sel = sel("td");
    let a_sel = sel("a");
    let img_sel = sel("img");

    let tables: Vec<ElementRef> = doc.select(&tbl_sel).collect();
    let mut characters = Vec::new();
    let mut guilds = Vec::new();

    if let Some(t0) = tables.first() {
        for tr in t0.select(&tr_sel) {
            let tds: Vec<ElementRef> = tr.select(&td_sel).collect();
            if tds.len() < 7 {
                continue;
            }
            let name = tds[0]
                .select(&a_sel)
                .next()
                .map(|a| a.text().collect::<String>().trim().to_string())
                .unwrap_or_default();
            if name.is_empty() {
                continue;
            }
            let guild = tds[1].text().collect::<String>().trim().to_string();
            let level = tds[2]
                .text()
                .collect::<String>()
                .trim()
                .parse::<u32>()
                .unwrap_or(0);
            let cls_img = tds[4]
                .select(&img_sel)
                .next()
                .and_then(|i| i.value().attr("alt"))
                .unwrap_or("")
                .to_string();
            let realm = tds[6].text().collect::<String>().trim().to_string();
            let (cls_color, cls_ico) = class_meta(&cls_img);

            characters.push(PlayerSearchHit {
                name,
                realm,
                class_name: cls_img,
                class_color: cls_color.to_string(),
                class_icon: format!("https://cdn.warmane.com/wotlk/icons/medium/{}.jpg", cls_ico),
                level,
                guild,
                spec: String::new(),
                gs: None,
                in_guild: false,
                from_armory_search: true,
                match_score: None,
            });
        }
    }

    if let Some(t1) = tables.get(1) {
        for tr in t1.select(&tr_sel) {
            let tds: Vec<ElementRef> = tr.select(&td_sel).collect();
            if tds.len() < 6 {
                continue;
            }
            let name = tds[0]
                .select(&a_sel)
                .next()
                .map(|a| a.text().collect::<String>().trim().to_string())
                .unwrap_or_default();
            if name.is_empty() {
                continue;
            }
            let leader = tds[1].text().collect::<String>().trim().to_string();
            let member_count = tds[3]
                .text()
                .collect::<String>()
                .trim()
                .parse::<u32>()
                .unwrap_or(0);
            let faction = tds[4]
                .select(&img_sel)
                .next()
                .and_then(|i| i.value().attr("alt"))
                .unwrap_or("")
                .to_string();
            let realm = tds[5].text().collect::<String>().trim().to_string();

            guilds.push(GuildIndexEntry {
                name,
                leader,
                member_count,
                faction,
                realm,
                source: "armory-search".to_string(),
                saved: false,
                match_score: None,
            });
        }
    }

    (characters, guilds)
}

pub async fn search_guilds(
    store: &Arc<Store>,
    query: &str,
    realm: &str,
    live: bool,
) -> Vec<GuildIndexEntry> {
    let clean_realm = if realm.trim().is_empty() {
        "Lordaeron"
    } else {
        realm.trim()
    };
    let q = query.trim();

    let mut indexed = store.get_guild_index_for_realm(clean_realm);
    if indexed.len() < 15 {
        indexed = index_realm_guilds(store, clean_realm, false).await;
    }

    if q.chars().count() >= 2 {
        let local_hits = search_by_trigrams(&indexed, q, |g| vec![g.name.clone()], 10, 0.22);
        if live || local_hits.len() < 3 {
            let (_, portal_guilds) = search_armory_portal(q).await;
            let realm_guilds: Vec<GuildIndexEntry> = portal_guilds
                .into_iter()
                .filter(|g| g.realm.is_empty() || g.realm.eq_ignore_ascii_case(clean_realm))
                .collect();
            if !realm_guilds.is_empty() {
                indexed = store.upsert_guild_index(clean_realm, realm_guilds);
            }
        }
    }

    let cfg = store.get_config();
    let saved_set: HashSet<String> = cfg
        .saved_guilds
        .iter()
        .filter(|g| g.realm.eq_ignore_ascii_case(clean_realm))
        .map(|g| g.name.to_lowercase())
        .collect();

    let mut pool_map: HashMap<String, GuildIndexEntry> = HashMap::new();
    for sg in &cfg.saved_guilds {
        if sg.realm.eq_ignore_ascii_case(clean_realm) {
            pool_map.insert(
                sg.name.to_lowercase(),
                GuildIndexEntry {
                    name: sg.name.clone(),
                    realm: sg.realm.clone(),
                    faction: sg.faction.clone(),
                    member_count: sg.member_count,
                    saved: true,
                    ..Default::default()
                },
            );
        }
    }
    for ig in indexed {
        let k = ig.name.to_lowercase();
        let is_saved = saved_set.contains(&k);
        if let Some(prev) = pool_map.get_mut(&k) {
            prev.name = ig.name;
            if !ig.faction.is_empty() {
                prev.faction = ig.faction;
            }
            if ig.member_count > 0 {
                prev.member_count = ig.member_count;
            }
            if !ig.leader.is_empty() {
                prev.leader = ig.leader;
            }
            prev.saved = is_saved;
        } else {
            pool_map.insert(
                k,
                GuildIndexEntry {
                    saved: is_saved,
                    ..ig
                },
            );
        }
    }

    let mut pool: Vec<GuildIndexEntry> = pool_map.into_values().collect();
    if q.is_empty() {
        pool.sort_by(|a, b| {
            b.saved
                .cmp(&a.saved)
                .then_with(|| b.member_count.cmp(&a.member_count))
                .then_with(|| a.name.cmp(&b.name))
        });
        pool.truncate(160);
        return pool;
    }

    search_by_trigrams(
        &pool,
        q,
        |g| vec![g.name.clone(), g.leader.clone()],
        40,
        0.2,
    )
    .into_iter()
    .map(|(mut g, sc)| {
        g.match_score = Some(sc);
        g
    })
    .collect()
}

pub async fn search_players(
    store: &Arc<Store>,
    query: &str,
    realm: &str,
    roster: &[serde_json::Value],
    live: bool,
) -> Vec<PlayerSearchHit> {
    let clean_realm = if realm.trim().is_empty() {
        "Lordaeron"
    } else {
        realm.trim()
    };
    let q = query.trim();
    let mut map: HashMap<String, PlayerSearchHit> = HashMap::new();

    for m in roster {
        let Some(name) = m.get("name").and_then(|v| v.as_str()) else {
            continue;
        };
        if name.is_empty() {
            continue;
        }
        map.insert(
            name.to_lowercase(),
            PlayerSearchHit {
                name: name.to_string(),
                realm: clean_realm.to_string(),
                class_name: m
                    .get("class")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
                class_color: m
                    .get("classColor")
                    .and_then(|v| v.as_str())
                    .unwrap_or("#e2e8f0")
                    .to_string(),
                class_icon: m
                    .get("classIcon")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
                level: m.get("level").and_then(|v| v.as_u64()).unwrap_or(80) as u32,
                guild: String::new(),
                spec: m
                    .get("cachedSpec")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
                gs: m
                    .get("cachedGS")
                    .and_then(|v| v.as_u64())
                    .map(|n| n as u32),
                in_guild: true,
                from_armory_search: false,
                match_score: None,
            },
        );
    }

    store.with_cached_players(clean_realm, |cached_iter| {
        for c in cached_iter {
            if c.name.is_empty() {
                continue;
            }
            let k = c.name.to_lowercase();
            let spec = c
                .talent_specs
                .first()
                .map(|s| s.name.clone())
                .or_else(|| c.talents_summary.first().map(|t| t.tree.clone()))
                .unwrap_or_default();

            if let Some(prev) = map.get_mut(&k) {
                if prev.class_name.is_empty() {
                    prev.class_name = c.class_name.clone();
                }
                if !c.class_color.is_empty() {
                    prev.class_color = c.class_color.clone();
                }
                if !c.class_icon.is_empty() {
                    prev.class_icon = c.class_icon.clone();
                }
                if !spec.is_empty() {
                    prev.spec = spec;
                }
                if c.gear_score > 0 {
                    prev.gs = Some(c.gear_score);
                }
            } else {
                map.insert(
                    k,
                    PlayerSearchHit {
                        name: c.name.clone(),
                        realm: if c.realm.is_empty() {
                            clean_realm.to_string()
                        } else {
                            c.realm.clone()
                        },
                        class_name: c.class_name.clone(),
                        class_color: c.class_color.clone(),
                        class_icon: c.class_icon.clone(),
                        level: if c.level > 0 { c.level } else { 80 },
                        guild: c.guild.clone(),
                        spec,
                        gs: if c.gear_score > 0 { Some(c.gear_score) } else { None },
                        in_guild: false,
                        from_armory_search: false,
                        match_score: None,
                    },
                );
            }
        }
    });

    if q.chars().count() >= 2 {
        let cur_vals: Vec<PlayerSearchHit> = map.values().cloned().collect();
        let local_hits = search_by_trigrams(&cur_vals, q, |p| vec![p.name.clone()], 5, 0.22);
        if live || local_hits.len() < 3 {
            let (portal_chars, _) = search_armory_portal(q).await;
            for pc in portal_chars {
                if !pc.realm.is_empty() && !pc.realm.eq_ignore_ascii_case(clean_realm) {
                    continue;
                }
                let k = pc.name.to_lowercase();
                map.entry(k).or_insert(pc);
            }
        }
    }

    let pool: Vec<PlayerSearchHit> = map.into_values().collect();
    if q.is_empty() {
        return pool.into_iter().take(25).collect();
    }
    search_by_trigrams(
        &pool,
        q,
        |p| vec![p.name.clone(), p.class_name.clone(), p.spec.clone()],
        20,
        0.22,
    )
    .into_iter()
    .map(|(mut p, sc)| {
        p.match_score = Some(sc);
        p
    })
    .collect()
}

pub fn check_batch_cancelled(flag: &AtomicBool) -> bool {
    !flag.load(Ordering::SeqCst)
}

// =============================================================================
// GUILD BOSS FIGHTS & PVE LADDER FIGHT DETAILS
// =============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GuildBossFight {
    pub fight_id: String,
    pub rank: String,
    pub rank_num: u32,
    pub instance: String,
    pub encounter: String,
    pub mode: String,
    pub mode_short: String,
    pub is_heroic: bool,
    pub duration: String,
    pub duration_sec: u32,
    pub points: String,
    pub tanks: u32,
    pub healers: u32,
    pub dps: u32,
    pub date: String,
    pub timestamp: u64,
    pub details_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GuildBossFightsResponse {
    pub guild_name: String,
    pub realm: String,
    pub pve_points: u32,
    pub fights: Vec<GuildBossFight>,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FightParticipant {
    pub name: String,
    pub guild: String,
    pub faction: String,
    pub level: u32,
    pub race: String,
    #[serde(rename = "class")]
    pub class_name: String,
    pub class_color: String,
    pub class_icon: String,
    pub spec: String,
    pub spec_icon: String,
    pub role: String,
    pub achievement_points: u32,
    pub cached_gs: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FightAchievement {
    pub title: String,
    pub icon: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BossFightDetailsResponse {
    pub fight_id: String,
    pub realm: String,
    pub encounter: String,
    pub mode: String,
    pub points: String,
    pub rank: String,
    pub duration: String,
    pub url: String,
    pub achievements: Vec<FightAchievement>,
    pub participants: Vec<FightParticipant>,
}

static GUILD_FIGHTS_CACHE: LazyLock<Mutex<HashMap<String, (u64, GuildBossFightsResponse)>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));
static FIGHT_DETAILS_CACHE: LazyLock<Mutex<HashMap<String, BossFightDetailsResponse>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

static PVE_PTS_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)(\d[\d,]*)\s+PVE\s+Points").unwrap());
static FIGHT_ID_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"/details/(\d+)").unwrap());

fn parse_duration_sec(dur: &str) -> u32 {
    let parts: Vec<u32> = dur
        .trim()
        .split(':')
        .filter_map(|p| p.trim().parse::<u32>().ok())
        .collect();
    match parts.as_slice() {
        [m, s] => m * 60 + s,
        [h, m, s] => h * 3600 + m * 60 + s,
        [s] => *s,
        _ => 0,
    }
}

fn normalize_fight_mode(raw: &str) -> (String, bool) {
    let low = raw.trim().to_ascii_lowercase();
    let is_hc = low.contains("heroic");
    let size = if low.contains("25") {
        "25"
    } else if low.contains("10") {
        "10"
    } else {
        ""
    };
    let short = if !size.is_empty() {
        format!("{} {}", size, if is_hc { "HC" } else { "NM" })
    } else {
        raw.trim().to_string()
    };
    (short, is_hc)
}

fn infer_fight_role(class_name: &str, spec: &str) -> &'static str {
    match infer_spec_role(class_name, spec) {
        "tank" => "tank",
        "healer" => "healer",
        _ => "dps",
    }
}

pub async fn fetch_guild_boss_fights(
    guild_name: &str,
    realm: &str,
    force: bool,
) -> Result<GuildBossFightsResponse, String> {
    let clean_guild = guild_name.trim();
    let clean_realm = if realm.trim().is_empty() {
        "Lordaeron"
    } else {
        realm.trim()
    };
    if clean_guild.is_empty() {
        return Err("Введіть назву гільдії".to_string());
    }

    let cache_key = format!(
        "{}::{}",
        clean_realm.to_ascii_lowercase(),
        clean_guild.to_ascii_lowercase()
    );
    let now = crate::store::now_ms();
    if !force {
        if let Ok(guard) = GUILD_FIGHTS_CACHE.lock() {
            if let Some((ts, cached)) = guard.get(&cache_key) {
                if now.saturating_sub(*ts) < 5 * 60 * 1000 {
                    return Ok(cached.clone());
                }
            }
        }
    }

    let plus_guild = clean_guild.replace(' ', "+");
    let url = format!(
        "https://armory.warmane.com/guild/{}/{}/boss-fights",
        plus_guild,
        urlencoding::encode(clean_realm)
    );
    let html = fetch_text(&url, 15_000, 2).await?;
    let doc = Html::parse_document(&html);

    let info_sel = sel("#guild-sheet .information");
    let info_txt = doc
        .select(&info_sel)
        .next()
        .map(|el| el.text().collect::<Vec<_>>().join(" "))
        .unwrap_or_default();
    let pve_points = PVE_PTS_RE
        .captures(&info_txt)
        .and_then(|c| c[1].replace(',', "").parse::<u32>().ok())
        .unwrap_or(0);

    let row_sel = sel("#data-table-list tr");
    let td_sel = sel("td");
    let a_sel = sel("a");

    let mut fights = Vec::new();
    for tr in doc.select(&row_sel) {
        let tds: Vec<ElementRef> = tr.select(&td_sel).collect();
        if tds.len() < 11 {
            continue;
        }
        let cell_text = |i: usize| -> String {
            tds.get(i)
                .map(|t| t.text().collect::<String>().trim().to_string())
                .unwrap_or_default()
        };

        let rank = cell_text(0);
        let rank_num = if rank.contains('+') {
            999
        } else {
            rank.chars()
                .filter(|c| c.is_ascii_digit())
                .collect::<String>()
                .parse::<u32>()
                .unwrap_or(999)
        };
        let instance = cell_text(1);
        let encounter = cell_text(2);
        let mode = cell_text(3);
        let (mode_short, is_heroic) = normalize_fight_mode(&mode);
        let duration = cell_text(4);
        let duration_sec = parse_duration_sec(&duration);
        let points = cell_text(5);
        let tanks = cell_text(6).parse::<u32>().unwrap_or(0);
        let healers = cell_text(7).parse::<u32>().unwrap_or(0);
        let dps = cell_text(8).parse::<u32>().unwrap_or(0);
        let date = cell_text(9);
        let timestamp = tds
            .get(9)
            .and_then(|t| t.value().attr("data-sort"))
            .and_then(|s| s.parse::<u64>().ok())
            .unwrap_or(0);

        let href = tds
            .get(10)
            .and_then(|t| t.select(&a_sel).next())
            .and_then(|a| a.value().attr("href"))
            .unwrap_or("");
        let fight_id = FIGHT_ID_RE
            .captures(href)
            .map(|c| c[1].to_string())
            .unwrap_or_default();
        if fight_id.is_empty() {
            continue;
        }
        let details_url = if href.starts_with("http") {
            href.to_string()
        } else {
            format!("https://armory.warmane.com{}", href)
        };

        fights.push(GuildBossFight {
            fight_id,
            rank,
            rank_num,
            instance,
            encounter,
            mode,
            mode_short,
            is_heroic,
            duration,
            duration_sec,
            points,
            tanks,
            healers,
            dps,
            date,
            timestamp,
            details_url,
        });
    }

    fights.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));

    let resp = GuildBossFightsResponse {
        guild_name: clean_guild.to_string(),
        realm: clean_realm.to_string(),
        pve_points,
        fights,
        url,
    };

    if let Ok(mut guard) = GUILD_FIGHTS_CACHE.lock() {
        guard.insert(cache_key, (now, resp.clone()));
    }
    Ok(resp)
}

pub async fn fetch_boss_fight_details(
    store: &Arc<Store>,
    fight_id: &str,
    realm: &str,
) -> Result<BossFightDetailsResponse, String> {
    let clean_id: String = fight_id.chars().filter(|c| c.is_ascii_digit()).collect();
    if clean_id.is_empty() {
        return Err("Некоректний ID бою".to_string());
    }
    let clean_realm = if realm.trim().is_empty() {
        "Lordaeron"
    } else {
        realm.trim()
    };
    let cache_key = format!("{}::{}", clean_realm.to_ascii_lowercase(), clean_id);

    if let Ok(guard) = FIGHT_DETAILS_CACHE.lock() {
        if let Some(cached) = guard.get(&cache_key) {
            // Refresh cached_gs from local store before returning
            let mut copy = cached.clone();
            for p in &mut copy.participants {
                if let Some(cp) = store.get_player(&p.name, clean_realm, u64::MAX) {
                    if cp.gear_score > 0 {
                        p.cached_gs = Some(cp.gear_score);
                    }
                }
            }
            return Ok(copy);
        }
    }

    let url = format!(
        "https://armory.warmane.com/pveladder/{}/details/{}",
        urlencoding::encode(clean_realm),
        clean_id
    );
    let html = fetch_text(&url, 15_000, 2).await?;
    let doc = Html::parse_document(&html);

    let name_sel = sel("#ladder-sheet .information-left .name");
    let spec_sel = sel("#ladder-sheet .information-left .specifications");
    let rank_sel = sel("#ladder-sheet .rank-duration .rank");
    let dur_sel = sel("#ladder-sheet .rank-duration .duration");

    let encounter = doc
        .select(&name_sel)
        .next()
        .map(|e| e.text().collect::<String>().trim().to_string())
        .unwrap_or_default();
    let specs_lines: Vec<String> = doc
        .select(&spec_sel)
        .next()
        .map(|e| {
            e.text()
                .map(|t| t.trim().to_string())
                .filter(|t| !t.is_empty())
                .collect()
        })
        .unwrap_or_default();
    let mode = specs_lines.first().cloned().unwrap_or_default();
    let points = specs_lines.get(1).cloned().unwrap_or_default();
    let rank = doc
        .select(&rank_sel)
        .next()
        .map(|e| e.text().collect::<String>().trim().to_string())
        .unwrap_or_default();
    let duration = doc
        .select(&dur_sel)
        .next()
        .map(|e| e.text().collect::<String>().trim().to_string())
        .unwrap_or_default();

    // Achievements completed during this fight
    let mut achievements = Vec::new();
    let ach_tr_sel = sel("#ladder-sheet .information-right tr");
    let img_sel = sel("img");
    let a_sel = sel("a");
    for tr in doc.select(&ach_tr_sel) {
        let icon = tr
            .select(&img_sel)
            .next()
            .and_then(|i| i.value().attr("src"))
            .map(fix_url)
            .unwrap_or_default();
        if let Some(a_el) = tr.select(&a_sel).next() {
            let title = a_el.text().collect::<String>().trim().to_string();
            let a_href = a_el.value().attr("href").unwrap_or("").to_string();
            if !title.is_empty() {
                achievements.push(FightAchievement {
                    title,
                    icon,
                    url: a_href,
                });
            }
        }
    }

    // Participants table
    let mut participants = Vec::new();
    let row_sel = sel("#data-table-list tr");
    let td_sel = sel("td");
    for tr in doc.select(&row_sel) {
        let tds: Vec<ElementRef> = tr.select(&td_sel).collect();
        if tds.len() < 8 {
            continue;
        }
        let p_name = tds[0].text().collect::<String>().trim().to_string();
        if p_name.is_empty() {
            continue;
        }
        let p_guild = tds[1].text().collect::<String>().trim().to_string();
        let faction = tds[2]
            .select(&img_sel)
            .next()
            .and_then(|i| i.value().attr("alt"))
            .unwrap_or("")
            .trim()
            .to_string();
        let level = tds[3]
            .text()
            .collect::<String>()
            .trim()
            .parse::<u32>()
            .unwrap_or(80);
        let race = tds[4]
            .select(&img_sel)
            .next()
            .and_then(|i| i.value().attr("alt"))
            .unwrap_or("")
            .trim()
            .to_string();
        let class_name = tds[5]
            .select(&img_sel)
            .next()
            .and_then(|i| i.value().attr("alt"))
            .unwrap_or("")
            .trim()
            .to_string();
        let spec_img = tds[6].select(&img_sel).next();
        let spec = spec_img
            .and_then(|i| i.value().attr("alt"))
            .unwrap_or("")
            .trim()
            .to_string();
        let raw_spec_src = spec_img.and_then(|i| i.value().attr("src")).unwrap_or("");
        let spec_icon = if raw_spec_src.ends_with("/.jpg") || spec.is_empty() {
            String::new()
        } else {
            fix_url(raw_spec_src)
        };
        let ach_pts = tds[7]
            .text()
            .collect::<String>()
            .chars()
            .filter(|c| c.is_ascii_digit())
            .collect::<String>()
            .parse::<u32>()
            .unwrap_or(0);

        let (cls_color, cls_ico) = class_meta(&class_name);
        let role = infer_fight_role(&class_name, &spec).to_string();
        let cached_gs = store
            .get_player(&p_name, clean_realm, u64::MAX)
            .filter(|c| c.gear_score > 0)
            .map(|c| c.gear_score);

        participants.push(FightParticipant {
            name: p_name,
            guild: p_guild,
            faction,
            level,
            race,
            class_name,
            class_color: cls_color.to_string(),
            class_icon: format!("https://cdn.warmane.com/wotlk/icons/medium/{}.jpg", cls_ico),
            spec,
            spec_icon,
            role,
            achievement_points: ach_pts,
            cached_gs,
        });
    }

    let role_ord = |r: &str| match r {
        "tank" => 0,
        "healer" => 1,
        _ => 2,
    };
    participants.sort_by(|a, b| {
        role_ord(&a.role)
            .cmp(&role_ord(&b.role))
            .then_with(|| b.cached_gs.unwrap_or(0).cmp(&a.cached_gs.unwrap_or(0)))
            .then_with(|| a.name.cmp(&b.name))
    });

    let resp = BossFightDetailsResponse {
        fight_id: clean_id,
        realm: clean_realm.to_string(),
        encounter,
        mode,
        points,
        rank,
        duration,
        url,
        achievements,
        participants,
    };

    if let Ok(mut guard) = FIGHT_DETAILS_CACHE.lock() {
        guard.insert(cache_key, resp.clone());
    }
    Ok(resp)
}
