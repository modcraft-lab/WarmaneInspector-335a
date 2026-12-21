use crate::gearscore::resolve_inv_type;
use crate::store::{
    AuditFlag, AuditIssue, AuditResult, AuditSummaryCounts, CharacterData, EquipmentSlot, GemInfo,
    StatHighlight,
};
use regex::Regex;
use std::collections::HashMap;
use std::sync::LazyLock;

pub fn prof_icon_name(prof_name: &str) -> Option<&'static str> {
    match prof_name {
        "Alchemy" => Some("trade_alchemy"),
        "Blacksmithing" => Some("trade_blacksmithing"),
        "Enchanting" => Some("trade_engraving"),
        "Engineering" => Some("trade_engineering"),
        "Herbalism" => Some("spell_nature_naturetouchgrow"),
        "Inscription" => Some("inv_inscription_tradeskill01"),
        "Jewelcrafting" => Some("inv_misc_gem_01"),
        "Leatherworking" => Some("inv_misc_armorkit_17"),
        "Mining" => Some("trade_mining"),
        "Skinning" => Some("inv_misc_pelt_wolf_01"),
        "Tailoring" => Some("trade_tailoring"),
        _ => None,
    }
}

pub fn class_meta(class_name: &str) -> (&'static str, &'static str) {
    match class_name {
        "Warrior" => ("#C79C6E", "classicon_warrior"),
        "Paladin" => ("#F58CBA", "classicon_paladin"),
        "Hunter" => ("#ABD473", "classicon_hunter"),
        "Rogue" => ("#FFF569", "classicon_rogue"),
        "Priest" => ("#FFFFFF", "classicon_priest"),
        "Death Knight" => ("#C41F3B", "spell_deathknight_classicon"),
        "Shaman" => ("#0070DE", "classicon_shaman"),
        "Mage" => ("#69CCF0", "classicon_mage"),
        "Warlock" => ("#9482C9", "classicon_warlock"),
        "Druid" => ("#FF7D0A", "classicon_druid"),
        _ => ("#e2e8f0", "inv_misc_questionmark"),
    }
}

pub fn plural_ua<'a>(n: u32, one: &'a str, few: &'a str, many: &'a str) -> &'a str {
    let n100 = n % 100;
    let n10 = n % 10;
    if (11..=14).contains(&n100) {
        many
    } else if n10 == 1 {
        one
    } else if (2..=4).contains(&n10) {
        few
    } else {
        many
    }
}

pub fn slot_ua_name(slot_key: &str) -> &str {
    match slot_key {
        "head" => "Голова",
        "neck" => "Шия",
        "shoulder" => "Плечі",
        "back" => "Спина",
        "chest" => "Груди",
        "shirt" => "Сорочка",
        "tabard" => "Гербова накидка",
        "wrist" => "Зап'ястя",
        "hands" => "Руки",
        "waist" => "Пояс",
        "legs" => "Ноги",
        "feet" => "Ступні",
        "finger1" => "Перстень 1",
        "finger2" => "Перстень 2",
        "trinket1" => "Аксесуар 1",
        "trinket2" => "Аксесуар 2",
        "mainhand" => "Права рука",
        "offhand" => "Ліва рука",
        "ranged" => "Дальній бій / Реліквія",
        other => other,
    }
}

fn is_always_enchantable(slot_key: &str) -> bool {
    matches!(
        slot_key,
        "head" | "shoulder" | "back" | "chest" | "wrist" | "hands" | "legs" | "feet" | "mainhand"
    )
}

fn is_raid_crafting_prof(name: &str) -> bool {
    matches!(
        name,
        "Jewelcrafting"
            | "Blacksmithing"
            | "Enchanting"
            | "Engineering"
            | "Tailoring"
            | "Leatherworking"
            | "Alchemy"
            | "Inscription"
    )
}

fn is_gathering_prof(name: &str) -> bool {
    matches!(name, "Mining" | "Herbalism" | "Skinning")
}

static META_TEXT_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(increased critical damage|chance to restore mana|increased armor value|stun duration reduced|minor run speed|critical healing effect|\+2% intellect|spell reflect|block value|silence duration|snare/root|fear duration|reduced threat|chance to increase melee|chance to increase spell)").unwrap()
});
static JC_STAT_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\+(34|39|43|51|68)\b").unwrap());
static JC_MP5_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\+17\s*mana\s*(every|per)\s*5").unwrap());
static TEAR_10_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\+10\s+(?:to\s+)?all\s+stats").unwrap());
static EPIC_ICON_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"inv_jewelcrafting_gem_(37|38|39|40|41|42)\b").unwrap());
static EPIC_TEXT_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(\+(20|23|25|30|40)\s|\+10\s*mana\s*(every|per)\s*5|\+12\s*spell\s*power|\+20\s*attack\s*power|\+10\s.*?\+(10|15)\s|\+10\s.*?\+5\s*mana|\+15\s*stamina\s+and\s+\+)").unwrap()
});
static RARE_ICON_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"inv_jewelcrafting_gem_(25|26|27|28|29|30|31|32|33|34|35|36)\b").unwrap()
});
static RARE_TEXT_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(\+6\s+(?:to\s+)?all\s+stats|\+(16|19|24|32)\s|\+8\s*mana\s*(every|per)\s*5|\+9\s*spell\s*power|\+16\s*attack\s*power|\+8\s.*?\+(8|12)\s|\+8\s.*?\+4\s*mana)").unwrap()
});

pub fn classify_gem_quality(gem: &GemInfo) -> &'static str {
    let icon = gem.icon.to_lowercase();
    let text = gem.text.to_lowercase();

    if icon.contains("diamond")
        || icon.contains("shadowspirit")
        || icon.contains("icediamond")
        || META_TEXT_RE.is_match(&text)
    {
        return "meta";
    }
    if icon.contains("dragonseye") || JC_STAT_RE.is_match(&text) || JC_MP5_RE.is_match(&text) {
        return "jc-epic";
    }
    if icon == "inv_misc_gem_pearl_12" || TEAR_10_RE.is_match(&text) {
        return "epic";
    }
    if EPIC_ICON_RE.is_match(&icon) || EPIC_TEXT_RE.is_match(&text) {
        return "epic";
    }
    if RARE_ICON_RE.is_match(&icon) || RARE_TEXT_RE.is_match(&text) {
        return "rare";
    }
    "low"
}

fn is_enchantable_slot(item: &EquipmentSlot, class_name: &str, has_enchanting_400: bool) -> bool {
    if item.item_id.is_none() {
        return false;
    }
    let sk = item.slot_key.as_str();
    if sk == "shirt" || sk == "tabard" {
        return false;
    }
    if is_always_enchantable(sk) {
        return true;
    }

    let inv_type = resolve_inv_type(&item.slot_label, &item.armor_type, sk);
    if sk == "offhand" {
        return matches!(
            inv_type,
            Some("INVTYPE_SHIELD" | "INVTYPE_WEAPON" | "INVTYPE_WEAPONOFFHAND" | "INVTYPE_2HWEAPON")
        );
    }
    if sk == "ranged" {
        return class_name.eq_ignore_ascii_case("hunter")
            && matches!(inv_type, Some("INVTYPE_RANGED" | "INVTYPE_RANGEDRIGHT"))
            && !item.armor_type.eq_ignore_ascii_case("wand");
    }
    if (sk == "finger1" || sk == "finger2") && has_enchanting_400 {
        return true;
    }
    false
}

static SET_SPLIT_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"(?i)itemset=|class="q0">\s*\(\d+\)\s*Set:"#).unwrap());
static INACTIVE_SOCK_BONUS_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"(?i)<span[^>]*class=['"][^'"]*q0[^'"]*['"][^>]*>[^<]*Socket Bonus:[^<]*</span>"#)
        .unwrap()
});
static TAG_STRIP_RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"<[^>]+>").unwrap());
static RESIL_BY_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)resilience rating by (\d+)").unwrap());
static RESIL_PLUS_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)\+(\d+)\s+resilience(?:\s+rating)?").unwrap());
static ITEMSET_ID_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)itemset=(-?\d+)").unwrap());
static SET_2PC_RESIL_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)\(2\)\s*Set:\s*[^.]*?\+(\d+)\s+Resilience").unwrap());

pub fn compute_gear_resilience(slots: &[EquipmentSlot]) -> u32 {
    let mut total = 0u32;
    let mut set_counts: HashMap<String, (u32, u32)> = HashMap::new();

    for s in slots {
        if s.item_id.is_none() || s.tooltip_html.is_empty() {
            continue;
        }
        let html = &s.tooltip_html;
        let (main_html, set_html) = if let Some(m) = SET_SPLIT_RE.find(html) {
            (&html[..m.start()], &html[m.start()..])
        } else {
            (html.as_str(), "")
        };

        let active_html = INACTIVE_SOCK_BONUS_RE.replace_all(main_html, "");
        let text = TAG_STRIP_RE.replace_all(&active_html, " ");

        for cap in RESIL_BY_RE.captures_iter(&text) {
            total += cap[1].parse::<u32>().unwrap_or(0);
        }
        for cap in RESIL_PLUS_RE.captures_iter(&text) {
            total += cap[1].parse::<u32>().unwrap_or(0);
        }

        if let Some(id_cap) = ITEMSET_ID_RE.captures(set_html) {
            let set_id = id_cap[1].to_string();
            let set_text = TAG_STRIP_RE.replace_all(set_html, " ");
            let bonus2 = SET_2PC_RESIL_RE
                .captures(&set_text)
                .and_then(|c| c[1].parse::<u32>().ok())
                .unwrap_or(0);
            let entry = set_counts.entry(set_id).or_insert((0, 0));
            entry.0 += 1;
            if bonus2 > 0 {
                entry.1 = bonus2;
            }
        }
    }

    for (count, bonus2) in set_counts.values() {
        if *count >= 2 && *bonus2 > 0 {
            total += *bonus2;
        }
    }
    total
}

fn parse_leading_f64(s: &str) -> f64 {
    let trimmed = s.trim();
    let end = trimmed
        .find(|c: char| !(c.is_ascii_digit() || c == '.' || c == '-'))
        .unwrap_or(trimmed.len());
    trimmed[..end].parse::<f64>().unwrap_or(0.0)
}

fn build_stat_highlights(
    character: &CharacterData,
    class_name: &str,
    spec_name: &str,
) -> Vec<StatHighlight> {
    let mut out = Vec::new();
    let stats = &character.stats;
    let c = class_name.to_lowercase();
    let inferred_role = {
        let r = crate::armory::infer_character_role(character);
        if r != "unknown" {
            r
        } else {
            crate::armory::infer_spec_role(class_name, spec_name)
        }
    };

    let is_tank = inferred_role == "tank";
    let is_healer = inferred_role == "healer";
    let is_hunter = c == "hunter";
    let is_caster = inferred_role == "ranged" && !is_hunter;

    let nz = |v: &str, def: &str| -> String {
        if v.is_empty() {
            def.to_string()
        } else {
            v.to_string()
        }
    };

    if is_tank {
        out.push(StatHighlight { label: "Armor".into(), value: nz(&stats.defense.armor, "0"), note: None, tip: None });
        out.push(StatHighlight { label: "Stamina".into(), value: nz(&stats.attributes.stamina, "0"), note: None, tip: None });
        out.push(StatHighlight {
            label: "Dodge / Parry".into(),
            value: format!("{} / {}", nz(&stats.defense.dodge, "0%"), nz(&stats.defense.parry, "0%")),
            note: None,
            tip: None,
        });
        out.push(StatHighlight {
            label: "Hit / Exp".into(),
            value: format!("{} / {}", nz(&stats.melee.hit, "0%"), nz(&stats.attributes.expertise, "0")),
            note: None,
            tip: None,
        });
    } else if is_healer {
        out.push(StatHighlight { label: "Spell Power".into(), value: nz(&stats.spell.power, "0"), note: None, tip: None });
        out.push(StatHighlight { label: "Haste".into(), value: nz(&stats.spell.haste, "0%"), note: None, tip: None });
        out.push(StatHighlight { label: "Intellect".into(), value: nz(&stats.attributes.intellect, "0"), note: None, tip: None });
        out.push(StatHighlight { label: "Spirit".into(), value: nz(&stats.attributes.spirit, "0"), note: None, tip: None });
    } else if is_caster {
        let hit_num = parse_leading_f64(&stats.spell.hit);
        let note = if hit_num >= 14.0 { "ok" } else if hit_num >= 11.0 { "warn" } else { "low" };
        let crit_val = if !stats.spell.crit.is_empty() && stats.spell.crit != "0%" {
            stats.spell.crit.clone()
        } else {
            nz(&stats.melee.crit, "0%")
        };
        out.push(StatHighlight { label: "Spell Power".into(), value: nz(&stats.spell.power, "0"), note: None, tip: None });
        out.push(StatHighlight {
            label: "Spell Hit".into(),
            value: nz(&stats.spell.hit, "0%"),
            note: Some(note.into()),
            tip: Some("Кап: 17% (14% з Spriest/Boomkin)".into()),
        });
        out.push(StatHighlight { label: "Haste".into(), value: nz(&stats.spell.haste, "0%"), note: None, tip: None });
        out.push(StatHighlight { label: "Crit".into(), value: crit_val, note: None, tip: None });
    } else if is_hunter {
        let hit_num = parse_leading_f64(&stats.ranged.hit);
        let note = if hit_num >= 8.0 { "ok" } else if hit_num >= 7.0 { "warn" } else { "low" };
        out.push(StatHighlight { label: "Ranged AP".into(), value: nz(&stats.ranged.power, "0"), note: None, tip: None });
        out.push(StatHighlight {
            label: "Ranged Hit".into(),
            value: nz(&stats.ranged.hit, "0%"),
            note: Some(note.into()),
            tip: Some("Кап: 8%".into()),
        });
        out.push(StatHighlight { label: "Ranged Crit".into(), value: nz(&stats.ranged.crit, "0%"), note: None, tip: None });
        out.push(StatHighlight { label: "Agility".into(), value: nz(&stats.attributes.agility, "0"), note: None, tip: None });
    } else {
        let hit_num = parse_leading_f64(&stats.melee.hit);
        let exp_num = parse_leading_f64(&stats.attributes.expertise);
        let hit_note = if hit_num >= 8.0 { "ok" } else if hit_num >= 5.0 { "warn" } else { "low" };
        let exp_note = if exp_num >= 26.0 { "ok" } else if exp_num >= 20.0 { "warn" } else { "low" };
        out.push(StatHighlight { label: "Attack Power".into(), value: nz(&stats.melee.power, "0"), note: None, tip: None });
        out.push(StatHighlight {
            label: "Melee Hit".into(),
            value: nz(&stats.melee.hit, "0%"),
            note: Some(hit_note.into()),
            tip: Some("Кап: 8% (спец. атаки)".into()),
        });
        out.push(StatHighlight {
            label: "Expertise".into(),
            value: nz(&stats.attributes.expertise, "0"),
            note: Some(exp_note.into()),
            tip: Some("Софт-кап: 26".into()),
        });
        out.push(StatHighlight { label: "Crit".into(), value: nz(&stats.melee.crit, "0%"), note: None, tip: None });
    }

    out
}

pub fn run_raid_audit(character: &mut CharacterData) -> AuditResult {
    let mut issues: Vec<AuditIssue> = Vec::new();
    let mut warnings: Vec<AuditIssue> = Vec::new();
    let mut good_points: Vec<String> = Vec::new();

    let class_name = character.class_name.clone();
    let level = character.level;

    let mut prof_map: HashMap<String, u32> = HashMap::new();
    for p in &character.professions {
        prof_map.insert(p.name.clone(), p.skill);
    }
    let has_enchanting_400 = prof_map.get("Enchanting").copied().unwrap_or(0) >= 400;
    let has_blacksmithing_400 = prof_map.get("Blacksmithing").copied().unwrap_or(0) >= 400;

    let mut missing_enchants = 0u32;
    let mut empty_sockets = 0u32;
    let mut rare_gems = 0u32;
    let mut low_gems = 0u32;
    let mut rare_gem_details: Vec<String> = Vec::new();
    let mut low_gem_details: Vec<String> = Vec::new();
    let mut pvp_items = 0u32;
    let mut empty_slots = 0u32;
    let mut missing_belt_buckle = false;
    let mut missing_bs_sockets = 0u32;

    let is_2h = character
        .equipment
        .iter()
        .find(|s| s.slot_key == "mainhand" && s.item_id.is_some())
        .and_then(|s| resolve_inv_type(&s.slot_label, &s.armor_type, "mainhand"))
        == Some("INVTYPE_2HWEAPON");

    let active_spec_name = character
        .talent_specs
        .iter()
        .find(|s| s.active)
        .or_else(|| character.talent_specs.first())
        .map(|s| s.name.clone())
        .or_else(|| character.talents_summary.first().map(|t| t.tree.clone()))
        .unwrap_or_default();

    let is_fury_warrior = class_name == "Warrior" && active_spec_name == "Fury";

    for item in character.equipment.iter_mut() {
        item.audit_flags.clear();
        if item.slot_key == "shirt" || item.slot_key == "tabard" {
            continue;
        }

        // 1. Empty equipment slot
        if item.item_id.is_none() {
            if item.slot_key == "offhand" && is_2h && !is_fury_warrior {
                continue;
            }
            empty_slots += 1;
            item.audit_flags.push(AuditFlag {
                flag_type: "critical".into(),
                code: "EMPTY_SLOT".into(),
                text: "Порожній слот".into(),
            });
            issues.push(AuditIssue {
                severity: "critical".into(),
                category: "slot".into(),
                slot_key: Some(item.slot_key.clone()),
                text: format!("Порожній слот: {}", slot_ua_name(&item.slot_key)),
            });
            continue;
        }

        // 2. Missing Enchant
        if is_enchantable_slot(item, &class_name, has_enchanting_400)
            && item.enchant_id.unwrap_or(0) == 0
            && item.enchant_text.is_empty()
        {
            missing_enchants += 1;
            let is_ring = item.slot_key == "finger1" || item.slot_key == "finger2";
            item.audit_flags.push(AuditFlag {
                flag_type: "critical".into(),
                code: "NO_ENCH".into(),
                text: if is_ring {
                    "Немає чарки персня (Ench)".into()
                } else {
                    "Без чарки".into()
                },
            });
            issues.push(AuditIssue {
                severity: if is_ring { "warning".into() } else { "critical".into() },
                category: "enchant".into(),
                slot_key: Some(item.slot_key.clone()),
                text: format!(
                    "Немає чарки: {} ({}){}",
                    slot_ua_name(&item.slot_key),
                    item.name,
                    if is_ring { " [Enchanting 400+]" } else { "" }
                ),
            });
        }

        // 3. Empty Sockets
        if item.empty_sockets > 0 {
            empty_sockets += item.empty_sockets;
            item.audit_flags.push(AuditFlag {
                flag_type: "critical".into(),
                code: "EMPTY_GEM".into(),
                text: format!("Порожніх гнізд: {}", item.empty_sockets),
            });
            issues.push(AuditIssue {
                severity: "critical".into(),
                category: "gem".into(),
                slot_key: Some(item.slot_key.clone()),
                text: format!(
                    "Порожнє гніздо без камінця ({}): {} ({})",
                    item.empty_sockets,
                    slot_ua_name(&item.slot_key),
                    item.name
                ),
            });
        }

        // 4. Eternal Belt Buckle check (Waist at ilvl >= 200)
        if item.slot_key == "waist" && item.ilvl >= 200 {
            let non_zero_gems = item.gem_ids.iter().filter(|&&g| g > 0).count() as u32;
            if non_zero_gems <= item.base_sockets {
                missing_belt_buckle = true;
                item.audit_flags.push(AuditFlag {
                    flag_type: "warning".into(),
                    code: "NO_BUCKLE".into(),
                    text: "Без пряжки пояса".into(),
                });
                warnings.push(AuditIssue {
                    severity: "warning".into(),
                    category: "gem".into(),
                    slot_key: Some("waist".into()),
                    text: format!(
                        "Немає пряжки Eternal Belt Buckle (+1 гніздо) на поясі ({})",
                        item.name
                    ),
                });
            }
        }

        // 5. Blacksmithing extra sockets on Wrist / Hands
        if has_blacksmithing_400
            && (item.slot_key == "wrist" || item.slot_key == "hands")
            && item.ilvl >= 200
        {
            let non_zero_gems = item.gem_ids.iter().filter(|&&g| g > 0).count() as u32;
            if non_zero_gems <= item.base_sockets {
                missing_bs_sockets += 1;
                item.audit_flags.push(AuditFlag {
                    flag_type: "warning".into(),
                    code: "NO_BS_SOCK".into(),
                    text: "Немає гнізда Ковальства".into(),
                });
                warnings.push(AuditIssue {
                    severity: "warning".into(),
                    category: "gem".into(),
                    slot_key: Some(item.slot_key.clone()),
                    text: format!(
                        "Не додано бонусне гніздо Ковальства: {}",
                        slot_ua_name(&item.slot_key)
                    ),
                });
            }
        }

        // 6. Gem quality audit
        let slot_lbl = slot_ua_name(&item.slot_key).to_string();
        for g in item.gems.iter_mut() {
            let tier = classify_gem_quality(g);
            g.tier = Some(tier.to_string());
            let gem_desc = if g.text.is_empty() {
                slot_lbl.clone()
            } else {
                format!("{} ({})", slot_lbl, g.text)
            };
            if tier == "low" {
                low_gems += 1;
                low_gem_details.push(gem_desc);
                if !item.audit_flags.iter().any(|f| f.code == "LOW_GEM") {
                    item.audit_flags.push(AuditFlag {
                        flag_type: "critical".into(),
                        code: "LOW_GEM".into(),
                        text: "Слабкий камінець".into(),
                    });
                }
            } else if tier == "rare" {
                rare_gems += 1;
                rare_gem_details.push(gem_desc);
                if !item.audit_flags.iter().any(|f| f.code == "RARE_GEM") {
                    item.audit_flags.push(AuditFlag {
                        flag_type: "info".into(),
                        code: "RARE_GEM".into(),
                        text: "Синій камінець".into(),
                    });
                }
            }
        }

        // 7. PvP Gear check (re-validate from tooltip/name so PvP enchants/gems on PvE items never flag as PvP)
        if !item.tooltip_html.is_empty() {
            item.is_pvp = crate::armory::detect_pvp_item(&item.tooltip_html, &item.name);
        }
        if item.is_pvp {
            pvp_items += 1;
            item.audit_flags.push(AuditFlag {
                flag_type: "pvp".into(),
                code: "PVP".into(),
                text: "PvP-річ".into(),
            });
        }
    }

    if low_gems > 0 {
        issues.push(AuditIssue {
            severity: "critical".into(),
            category: "gem".into(),
            slot_key: None,
            text: format!("Слабкі/зелені камінці ({}): {}", low_gems, low_gem_details.join(", ")),
        });
    }
    if rare_gems > 0 {
        warnings.push(AuditIssue {
            severity: "info".into(),
            category: "gem".into(),
            slot_key: None,
            text: format!(
                "Сині (не епічні) камінці ({}): {}",
                rare_gems,
                rare_gem_details.join(", ")
            ),
        });
    }

    let armory_resil = character
        .stats
        .defense
        .resilience
        .replace(|c: char| !c.is_ascii_digit(), "")
        .parse::<u32>()
        .unwrap_or(0);
    let gear_resil = compute_gear_resilience(&character.equipment);
    let resilience = if gear_resil > 0 { gear_resil } else { armory_resil };

    if gear_resil > 0 {
        character.stats.defense.resilience = gear_resil.to_string();
    }

    if pvp_items > 0 {
        let is_crit = pvp_items >= 3 || resilience >= 250;
        let issue = AuditIssue {
            severity: if is_crit { "critical".into() } else { "warning".into() },
            category: "pvp".into(),
            slot_key: None,
            text: format!(
                "PvP-спорядження у PvE: {} {} (стійкість: {})",
                pvp_items,
                plural_ua(pvp_items, "річ", "речі", "речей"),
                resilience
            ),
        };
        if is_crit {
            issues.push(issue);
        } else {
            warnings.push(issue);
        }
    } else if gear_resil > 0 {
        // Only PvE gear equipped; resilience comes from a PvP enchant (e.g. Arcanum of Dominance) or PvP gem
        let mut sources: Vec<String> = Vec::new();
        for s in &character.equipment {
            if s.item_id.is_none() || s.is_pvp {
                continue;
            }
            let ench_resil = s.enchant_text.to_ascii_lowercase().contains("resilience");
            let gem_resil = s
                .gems
                .iter()
                .any(|g| g.text.to_ascii_lowercase().contains("resilience"));
            if ench_resil || gem_resil {
                let kind = match (ench_resil, gem_resil) {
                    (true, true) => "PvP-чарка і камінець",
                    (true, false) => "PvP-чарка",
                    (false, true) => "PvP-камінець",
                    (false, false) => unreachable!(),
                };
                sources.push(format!(
                    "{}: {} ({})",
                    kind,
                    slot_ua_name(&s.slot_key),
                    s.name
                ));
            }
        }
        let detail = if sources.is_empty() {
            format!(
                "Стійкість (Resilience: {}) від PvP-чарки або камінця на PvE-спорядженні",
                gear_resil
            )
        } else {
            format!(
                "Стійкість (Resilience: {}) на PvE-спорядженні — {}",
                gear_resil,
                sources.join(", ")
            )
        };
        warnings.push(AuditIssue {
            severity: "info".into(),
            category: "pvp".into(),
            slot_key: None,
            text: detail,
        });
    } else if armory_resil > 0 {
        warnings.push(AuditIssue {
            severity: "info".into(),
            category: "pvp".into(),
            slot_key: None,
            text: format!(
                "У характеристиках Armory вказано стійкість (Resilience): {} (можливо кеш після PvP-комплекту)",
                armory_resil
            ),
        });
    }

    // 8. Talents & Glyphs audit
    let active_spec = character
        .talent_specs
        .iter()
        .find(|s| s.active)
        .or_else(|| character.talent_specs.first());

    let mut has_all_3_major = false;
    if let Some(spec) = active_spec {
        let spent: u32 = spec.trees.iter().map(|t| t.points).sum();
        if level == 80 && spent > 0 && spent < 71 {
            warnings.push(AuditIssue {
                severity: "warning".into(),
                category: "talents".into(),
                slot_key: None,
                text: format!(
                    "Не всі очки талантів вкладено: {}/71 в активному спеку ({})",
                    spent, spec.name
                ),
            });
        }
        let major_count = spec.glyphs.major.len();
        let minor_count = spec.glyphs.minor.len();
        if major_count == 3 {
            has_all_3_major = true;
        }
        if level == 80 && major_count < 3 {
            issues.push(AuditIssue {
                severity: "critical".into(),
                category: "glyphs".into(),
                slot_key: None,
                text: format!("Не вистачає Великих символів (Major Glyphs): {}/3", major_count),
            });
        } else if level == 80 && minor_count < 3 {
            warnings.push(AuditIssue {
                severity: "info".into(),
                category: "glyphs".into(),
                slot_key: None,
                text: format!("Заповнено Малих символів (Minor Glyphs): {}/3", minor_count),
            });
        }
    }

    // 9. Professions audit
    if level == 80 {
        if character.professions.len() < 2 {
            warnings.push(AuditIssue {
                severity: "warning".into(),
                category: "professions".into(),
                slot_key: None,
                text: format!("Лише {}/2 основних професій", character.professions.len()),
            });
        }
        for p in &character.professions {
            if is_raid_crafting_prof(&p.name) && p.skill < 400 {
                warnings.push(AuditIssue {
                    severity: "warning".into(),
                    category: "professions".into(),
                    slot_key: None,
                    text: format!(
                        "{} ({}/450) — не досягнуто 400 для рейдового бонусу",
                        p.name, p.skill
                    ),
                });
            } else if is_gathering_prof(&p.name) {
                warnings.push(AuditIssue {
                    severity: "info".into(),
                    category: "professions".into(),
                    slot_key: None,
                    text: format!(
                        "Збиральна професія ({} {}) — менший рейдовий бонус",
                        p.name, p.skill
                    ),
                });
            }
        }
    }

    if missing_enchants == 0 && empty_slots == 0 {
        good_points.push("Усі слоти зачаровані".into());
    }
    if empty_sockets == 0 && !missing_belt_buckle && low_gems == 0 {
        good_points.push("Усі гнізда заповнені (разом із пряжкою)".into());
    }
    if pvp_items == 0 && resilience == 0 {
        good_points.push("Чисте PvE-спорядження (0 PvP)".into());
    }
    if has_all_3_major {
        good_points.push("Усі 3 великі символи встановлені".into());
    }

    let glyph_issues = issues.iter().filter(|i| i.category == "glyphs").count() as f64;
    let prof_warns = warnings
        .iter()
        .filter(|w| w.category == "professions" && w.severity == "warning")
        .count() as f64;

    let mut score_f = 100.0;
    score_f -= (empty_slots as f64) * 18.0;
    score_f -= (missing_enchants as f64) * 9.0;
    score_f -= (empty_sockets as f64) * 10.0;
    score_f -= (low_gems as f64) * 6.0;
    score_f -= ((rare_gems as f64) * 1.5).min(10.0);
    score_f -= if missing_belt_buckle { 6.0 } else { 0.0 };
    score_f -= (missing_bs_sockets as f64) * 4.0;
    score_f -= (pvp_items as f64) * 7.0;
    score_f -= glyph_issues * 10.0;
    score_f -= prof_warns * 5.0;

    let score = score_f.round().clamp(0.0, 100.0) as u32;

    let (grade, verdict, verdict_class) = if score < 60
        || empty_slots > 0
        || missing_enchants >= 3
        || empty_sockets >= 3
        || pvp_items >= 4
    {
        (
            if score < 40 { "D" } else { "C" },
            "Не готовий (є критичні зауваження)",
            "fail",
        )
    } else if score < 85 || missing_enchants > 0 || empty_sockets > 0 || pvp_items > 0 {
        (
            if score >= 75 { "B" } else { "C" },
            "Потребує дрібних правок",
            "warn",
        )
    } else if score < 95 {
        ("A", "Готовий до рейду", "ready")
    } else {
        ("S", "Готовий до рейду", "ready")
    };

    let stat_highlights = build_stat_highlights(character, &class_name, &active_spec_name);

    AuditResult {
        score,
        grade: grade.into(),
        verdict: verdict.into(),
        verdict_class: verdict_class.into(),
        summary: AuditSummaryCounts {
            missing_enchants,
            empty_sockets,
            rare_gems,
            low_gems,
            pvp_items,
            resilience,
            empty_slots,
            missing_belt_buckle,
            missing_bs_sockets,
        },
        issues,
        warnings,
        good_points,
        stat_highlights,
    }
}
