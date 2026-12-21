use crate::store::Store;
use chrono::{Local, Utc};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, LazyLock};

const BUNDLED_TOC: &[u8] = include_bytes!("../../addon/WarmaneInspector/WarmaneInspector.toc");
const BUNDLED_LOCALES: &[u8] = include_bytes!("../../addon/WarmaneInspector/Locales.lua");
const BUNDLED_MAIN_LUA: &[u8] = include_bytes!("../../addon/WarmaneInspector/WarmaneInspector.lua");

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncDbResult {
    pub file_path: String,
    pub total_players: usize,
    pub detailed_players: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WowSavedMember {
    pub name: String,
    pub rank_index: Option<i32>,
    pub rank: String,
    pub public_note: String,
    pub officer_note: String,
}

pub struct WowSavedRoster {
    pub updated_at: u64,
    pub members: HashMap<String, WowSavedMember>,
}

fn lua_str(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    for ch in s.chars() {
        match ch {
            '\0' => {}
            '\\' => out.push_str("\\\\"),
            '"' => out.push_str("\\\""),
            '\r' | '\n' => out.push(' '),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

pub fn is_valid_wow_dir(wow_path: &str) -> bool {
    let trimmed = wow_path.trim();
    if trimmed.is_empty() {
        return false;
    }
    let p = Path::new(trimmed);
    if !p.is_dir() {
        return false;
    }
    p.join("Wow.exe").exists() || p.join("Interface").exists() || p.join("Data").exists()
}

struct SyncPlayerEntry {
    name: String,
    cls: String,
    lvl: u32,
    guild: String,
    ach: u32,
    profs: String,
    gs: u32,
    ilvl: u32,
    spec: String,
    grade: String,
    score: u32,
    miss_ench: u32,
    miss_gem: u32,
    pvp: u32,
    badges: String,
    updated: u64,
}

pub fn write_addon_sync_db(
    store: &Arc<Store>,
    wow_path: &Path,
    guild_data: Option<&serde_json::Value>,
    realm: &str,
) -> Result<SyncDbResult, String> {
    let wow_str = wow_path.to_string_lossy();
    if !is_valid_wow_dir(&wow_str) {
        return Err(
            "Вказана папка не схожа на World of Warcraft (не знайдено Wow.exe або Interface)"
                .to_string(),
        );
    }

    let addon_dir = wow_path
        .join("Interface")
        .join("AddOns")
        .join("WarmaneInspector");
    fs::create_dir_all(&addon_dir).map_err(|e| format!("Помилка створення папки аддона: {}", e))?;

    let sync_file = addon_dir.join("SyncDB.lua");
    let target_realm = if realm.trim().is_empty() {
        "Lordaeron"
    } else {
        realm.trim()
    };
    let mut player_map: HashMap<String, SyncPlayerEntry> = HashMap::new();

    let guild_name_from_arg = guild_data
        .and_then(|g| g.get("name"))
        .and_then(|v| v.as_str())
        .unwrap_or("");

    // 1. Seed with guild roster basic info
    if let Some(roster) = guild_data
        .and_then(|g| g.get("roster"))
        .and_then(|v| v.as_array())
    {
        for m in roster {
            let Some(name) = m.get("name").and_then(|v| v.as_str()) else {
                continue;
            };
            if name.is_empty() {
                continue;
            }
            let cls = m
                .get("class")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let lvl = m.get("level").and_then(|v| v.as_u64()).unwrap_or(80) as u32;
            let ach = m
                .get("achievementPoints")
                .and_then(|v| v.as_u64())
                .unwrap_or(0) as u32;
            let profs = m
                .get("professions")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|p| {
                            let pn = p.get("name")?.as_str()?;
                            let ps = p.get("skill").and_then(|s| s.as_u64()).unwrap_or(0);
                            Some(format!("{} {}", pn, ps))
                        })
                        .collect::<Vec<_>>()
                        .join(", ")
                })
                .unwrap_or_default();

            player_map.insert(
                name.to_lowercase(),
                SyncPlayerEntry {
                    name: name.to_string(),
                    cls,
                    lvl,
                    guild: guild_name_from_arg.to_string(),
                    ach,
                    profs,
                    gs: 0,
                    ilvl: 0,
                    spec: String::new(),
                    grade: String::new(),
                    score: 0,
                    miss_ench: 0,
                    miss_gem: 0,
                    pvp: 0,
                    badges: String::new(),
                    updated: 0,
                },
            );
        }
    }

    // 2. Overlay detailed cached Armory inspections directly under read lock (respecting SyncDB retention settings!)
    let cfg = store.get_config();
    let raid_plan = store.get_raid_plan();
    let default_guild_low = cfg.default_guild.trim().to_lowercase();
    let arg_guild_low = guild_name_from_arg.trim().to_lowercase();
    let plan_names: std::collections::HashSet<String> = raid_plan
        .members
        .iter()
        .map(|m| m.name.trim().to_lowercase())
        .collect();
    let cutoff_ms = if cfg.sync_max_age_days > 0 {
        crate::store::now_ms()
            .saturating_sub((cfg.sync_max_age_days as u64) * 24 * 60 * 60 * 1000)
    } else {
        0
    };

    store.with_cached_players(target_realm, |cached_iter| {
        for p in cached_iter {
            if p.name.is_empty() {
                continue;
            }
            let key = p.name.to_lowercase();
            let p_guild_low = p.guild.trim().to_lowercase();
            let is_guild_member = player_map.contains_key(&key)
                || (!arg_guild_low.is_empty() && p_guild_low == arg_guild_low)
                || (!default_guild_low.is_empty() && p_guild_low == default_guild_low);
            let is_in_plan = plan_names.contains(&key);

            if !is_guild_member && !is_in_plan {
                if cfg.sync_guild_only {
                    continue;
                }
                if cutoff_ms > 0 && p.fetched_at > 0 && p.fetched_at < cutoff_ms {
                    continue;
                }
            }

            let prev = player_map.remove(&key);

            let active_idx = p
                .talent_specs
                .iter()
                .position(|s| s.active)
                .unwrap_or(0);
            let active_spec = p
                .talent_specs
                .get(active_idx)
                .map(|s| s.name.clone())
                .or_else(|| p.talents_summary.first().map(|t| t.tree.clone()))
                .unwrap_or_default();
            let off_spec = p
                .talent_specs
                .iter()
                .enumerate()
                .find(|(idx, _)| *idx != active_idx)
                .map(|(_, s)| s.name.clone())
                .or_else(|| p.talents_summary.get(1).map(|t| t.tree.clone()))
                .unwrap_or_default();

            let spec_str = if !off_spec.is_empty() && !active_spec.is_empty() {
                format!("{} / {}", active_spec, off_spec)
            } else {
                active_spec
            };

            let badges_str = p
                .raid_progression
                .as_ref()
                .map(|rp| {
                    rp.badges
                        .iter()
                        .take(5)
                        .map(|b| b.tag.as_str())
                        .collect::<Vec<_>>()
                        .join(", ")
                })
                .unwrap_or_default();

            let profs_str = p
                .professions
                .iter()
                .map(|pr| format!("{} {}", pr.name, pr.skill))
                .collect::<Vec<_>>()
                .join(", ");

            player_map.insert(
                key,
                SyncPlayerEntry {
                    name: p.name.clone(),
                    cls: if !p.class_name.is_empty() {
                        p.class_name.clone()
                    } else {
                        prev.as_ref().map(|x| x.cls.clone()).unwrap_or_default()
                    },
                    lvl: if p.level > 0 {
                        p.level
                    } else {
                        prev.as_ref().map(|x| x.lvl).unwrap_or(80)
                    },
                    guild: if !p.guild.is_empty() {
                        p.guild.clone()
                    } else {
                        prev.as_ref().map(|x| x.guild.clone()).unwrap_or_default()
                    },
                    ach: if p.achievement_points > 0 {
                        p.achievement_points
                    } else {
                        prev.as_ref().map(|x| x.ach).unwrap_or(0)
                    },
                    profs: if !profs_str.is_empty() {
                        profs_str
                    } else {
                        prev.as_ref().map(|x| x.profs.clone()).unwrap_or_default()
                    },
                    gs: p.gear_score,
                    ilvl: p.avg_ilvl.round() as u32,
                    spec: spec_str,
                    grade: p.audit.grade.clone(),
                    score: p.audit.score,
                    miss_ench: p.audit.summary.missing_enchants,
                    miss_gem: p.audit.summary.empty_sockets,
                    pvp: p.audit.summary.pvp_items,
                    badges: badges_str,
                    updated: if p.fetched_at > 0 {
                        p.fetched_at / 1000
                    } else {
                        Utc::now().timestamp().max(0) as u64
                    },
                },
            );
        }
    });

    let default_guild = cfg.default_guild;
    let header_guild = if !guild_name_from_arg.is_empty() {
        guild_name_from_arg
    } else {
        default_guild.as_str()
    };

    let mut sorted: Vec<SyncPlayerEntry> = player_map.into_values().collect();
    sorted.sort_by(|a, b| b.gs.cmp(&a.gs).then_with(|| a.name.cmp(&b.name)));

    let detailed_players = sorted.iter().filter(|p| p.gs > 0).count();
    let total_players = sorted.len();

    let mut lines = Vec::with_capacity(sorted.len() + raid_plan.members.len() + 24);
    lines.push("-- Auto-generated by WarmaneInspector Companion App".to_string());
    lines.push(format!("-- Updated: {}", Utc::now().to_rfc3339()));
    lines.push("WarmaneInspector_SyncDB = {".to_string());
    lines.push(format!("  realm = {},", lua_str(target_realm)));
    lines.push(format!("  guild = {},", lua_str(header_guild)));
    lines.push(format!(
        "  syncedAt = {},",
        lua_str(&Local::now().format("%d.%m.%Y, %H:%M:%S").to_string())
    ));

    // Export Raid Builder composition so WoW addon can invite & auto-sort groups 1-5 in 1 click!
    // Store updatedAt in Unix seconds (matching WoW Lua `time()`) so in-game imports compare accurately.
    let plan_updated_sec = if raid_plan.updated_at > 100_000_000_000 {
        raid_plan.updated_at / 1000
    } else {
        raid_plan.updated_at
    };
    lines.push("  raidPlan = {".to_string());
    lines.push(format!("    title = {},", lua_str(&raid_plan.title)));
    lines.push(format!("    size = {},", raid_plan.size));
    lines.push(format!("    updatedAt = {},", plan_updated_sec));
    lines.push("    members = {".to_string());
    for rm in &raid_plan.members {
        let r_code = match rm.role.as_str() {
            "tank" => "T",
            "healer" => "H",
            "ranged" => "R",
            _ => "M",
        };
        lines.push(format!(
            "      {{ name={}, cls={}, spec={}, role={}, group={}, gs={}, note={} }},",
            lua_str(&rm.name),
            lua_str(&rm.class_name),
            lua_str(&rm.spec),
            lua_str(r_code),
            rm.group,
            rm.gs,
            lua_str(&rm.note),
        ));
    }
    lines.push("    },".to_string());
    lines.push("  },".to_string());

    lines.push("  players = {".to_string());

    for p in &sorted {
        lines.push(format!(
            "    [{}] = {{ name={}, cls={}, lvl={}, guild={}, gs={}, ilvl={}, spec={}, profs={}, ach={}, grade={}, score={}, missEnch={}, missGem={}, pvp={}, badges={}, updated={} }},",
            lua_str(&p.name.to_lowercase()),
            lua_str(&p.name),
            lua_str(&p.cls),
            p.lvl,
            lua_str(&p.guild),
            p.gs,
            p.ilvl,
            lua_str(&p.spec),
            lua_str(&p.profs),
            p.ach,
            lua_str(&p.grade),
            p.score,
            p.miss_ench,
            p.miss_gem,
            p.pvp,
            lua_str(&p.badges),
            p.updated
        ));
    }

    lines.push("  },".to_string());
    lines.push("}".to_string());
    lines.push(String::new());

    fs::write(&sync_file, lines.join("\n"))
        .map_err(|e| format!("Помилка запису SyncDB.lua: {}", e))?;

    Ok(SyncDbResult {
        file_path: sync_file.to_string_lossy().to_string(),
        total_players,
        detailed_players,
    })
}

pub fn install_bundled_addon(
    store: &Arc<Store>,
    wow_path: &Path,
    guild_data: Option<&serde_json::Value>,
    realm: &str,
) -> Result<(String, SyncDbResult), String> {
    let wow_str = wow_path.to_string_lossy();
    if !is_valid_wow_dir(&wow_str) {
        return Err(
            "Вказана папка не схожа на World of Warcraft (не знайдено Wow.exe або Interface)"
                .to_string(),
        );
    }

    let addon_dir = wow_path
        .join("Interface")
        .join("AddOns")
        .join("WarmaneInspector");
    fs::create_dir_all(&addon_dir)
        .map_err(|e| format!("Не вдалося створити папку аддона: {}", e))?;

    for (fname, bytes) in [
        ("WarmaneInspector.toc", BUNDLED_TOC),
        ("Locales.lua", BUNDLED_LOCALES),
        ("WarmaneInspector.lua", BUNDLED_MAIN_LUA),
    ] {
        fs::write(addon_dir.join(fname), bytes)
            .map_err(|e| format!("Помилка копіювання {}: {}", fname, e))?;
    }

    let sync_res = write_addon_sync_db(store, wow_path, guild_data, realm)?;
    Ok((addon_dir.to_string_lossy().to_string(), sync_res))
}

/// Keeps bundled addon files (.toc, Locales.lua, WarmaneInspector.lua) automatically updated
/// in WoW clients where the addon is already installed (only writes files whose bytes changed).
pub fn sync_bundled_addon_files_if_installed(wow_path: &Path) -> bool {
    let addon_dir = wow_path
        .join("Interface")
        .join("AddOns")
        .join("WarmaneInspector");
    if !addon_dir.is_dir() {
        return false;
    }
    let mut updated_any = false;
    for (fname, bytes) in [
        ("WarmaneInspector.toc", BUNDLED_TOC),
        ("Locales.lua", BUNDLED_LOCALES),
        ("WarmaneInspector.lua", BUNDLED_MAIN_LUA),
    ] {
        let dest = addon_dir.join(fname);
        let matches = fs::read(&dest).map(|cur| cur == bytes).unwrap_or(false);
        if !matches && fs::write(&dest, bytes).is_ok() {
            updated_any = true;
        }
    }
    updated_any
}

pub fn list_saved_variables_files(wow_paths: &[PathBuf]) -> Vec<PathBuf> {
    let mut out = Vec::new();
    for wp in wow_paths {
        let wtf_acc = wp.join("WTF").join("Account");
        let Ok(entries) = fs::read_dir(&wtf_acc) else {
            continue;
        };
        for entry in entries.flatten() {
            let sv = entry
                .path()
                .join("SavedVariables")
                .join("WarmaneInspector.lua");
            if sv.is_file() {
                out.push(sv);
            }
        }
    }
    out
}

fn unescape_lua_str(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut chars = raw.chars();
    while let Some(c) = chars.next() {
        if c == '\\' {
            match chars.next() {
                Some('n') => out.push('\n'),
                Some('t') => out.push('\t'),
                Some('r') => out.push('\r'),
                Some(other) => out.push(other),
                None => out.push('\\'),
            }
        } else {
            out.push(c);
        }
    }
    out
}

fn is_placeholder_wow_note(txt: &str) -> bool {
    let low = txt.trim().to_lowercase();
    low.is_empty()
        || low == "напишите здесь заметку для офицеров."
        || low == "напишите здесь заметку."
        || low == "click to edit officer note"
        || low == "click to edit public note"
}

static UPDATED_AT_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"\["?updatedAt"?\]\s*=\s*(\d+)"#).unwrap());
static LUA_QUOTED_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#""((?:[^"\\]|\\.)*)""#).unwrap());

pub fn read_wow_guild_saved_roster(
    wow_paths: &[PathBuf],
    guild_name: &str,
    realm: &str,
) -> Option<WowSavedRoster> {
    if guild_name.trim().is_empty() {
        return None;
    }
    let target_needle = format!(
        "[\"{}:{}\"]",
        if realm.trim().is_empty() { "lordaeron" } else { realm.trim() }.to_lowercase(),
        guild_name.trim().to_lowercase()
    );

    let mut best_updated_at: Option<u64> = None;
    let mut best_members: Option<HashMap<String, WowSavedMember>> = None;

    for sv_file in list_saved_variables_files(wow_paths) {
        let Ok(content) = fs::read_to_string(&sv_file) else {
            continue;
        };
        let low_content = content.to_lowercase();
        let Some(idx) = low_content.find(&target_needle) else {
            continue;
        };

        // Ensure valid UTF-8 slice starting at byte offset matching ASCII `["`
        let Some(tail) = content.get(idx..) else {
            continue;
        };
        let mut depth = 0i32;
        let mut started = false;
        let mut end_pos = tail.len().min(400_000);
        for (byte_i, ch) in tail.char_indices() {
            if byte_i > 400_000 {
                end_pos = byte_i;
                break;
            }
            if ch == '{' {
                depth += 1;
                started = true;
            } else if ch == '}' {
                depth -= 1;
                if started && depth == 0 {
                    end_pos = byte_i + ch.len_utf8();
                    break;
                }
            }
        }

        let block = &tail[..end_pos];
        let updated_at = UPDATED_AT_RE
            .captures(block)
            .and_then(|c| c[1].parse::<u64>().ok())
            .unwrap_or(0);

        if let Some(best) = best_updated_at {
            if updated_at < best {
                continue;
            }
        }

        let Some(rows_idx) = block.find("rows") else {
            continue;
        };
        let rows_slice = &block[rows_idx..];
        let mut member_map = HashMap::new();

        for cap in LUA_QUOTED_RE.captures_iter(rows_slice) {
            let decoded = unescape_lua_str(&cap[1]);
            if !decoded.contains('\t') {
                continue;
            }
            let parts: Vec<&str> = decoded.split('\t').collect();
            if parts.len() < 3 || parts[0].is_empty() {
                continue;
            }
            let p_name = parts[0].to_string();
            let rank_index = parts[1].parse::<i32>().ok();
            let rank = parts[2].trim().to_string();
            let pub_raw = parts.get(3).copied().unwrap_or("");
            let off_raw = parts.get(4).copied().unwrap_or("");
            let public_note = if is_placeholder_wow_note(pub_raw) {
                String::new()
            } else {
                pub_raw.trim().to_string()
            };
            let officer_note = if is_placeholder_wow_note(off_raw) {
                String::new()
            } else {
                off_raw.trim().to_string()
            };

            member_map.insert(
                p_name.to_lowercase(),
                WowSavedMember {
                    name: p_name,
                    rank_index,
                    rank,
                    public_note,
                    officer_note,
                },
            );
        }

        if !member_map.is_empty() {
            best_updated_at = Some(updated_at);
            best_members = Some(member_map);
        }
    }

    Some(WowSavedRoster {
        updated_at: best_updated_at?,
        members: best_members?,
    })
}
