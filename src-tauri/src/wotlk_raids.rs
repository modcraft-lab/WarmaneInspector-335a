use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::LazyLock;

const CDN: &str = "https://cdn.warmane.com/wotlk/icons/large";

pub const WOTLK_ACHIEVEMENT_CATEGORIES: [(&str, &str); 8] = [
    ("15041", "Fall of the Lich King (10)"),
    ("15042", "Fall of the Lich King (25)"),
    ("15001", "Call of the Crusade (10)"),
    ("15002", "Call of the Crusade (25)"),
    ("14961", "Secrets of Ulduar (10)"),
    ("14962", "Secrets of Ulduar (25)"),
    ("14922", "Lich King 10-Player Raid"),
    ("14923", "Lich King 25-Player Raid"),
];

/// Fast primary raid categories fetched during initial sub-second inspect (covers ICC 10/25, RS 25, ToGC 25, T7 25)
pub const WOTLK_CORE_ACHIEVEMENT_CATEGORIES: [&str; 4] = ["15041", "15042", "14923", "15002"];

/// Secondary categories fetched lazily/on-idle alongside `/statistics` boss kill counters
pub const WOTLK_EXTRA_ACHIEVEMENT_CATEGORIES: [&str; 4] = ["14922", "15001", "14962", "14961"];

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ParsedAchievement {
    pub id: u32,
    pub earned: bool,
    pub points: u32,
    pub icon: String,
    pub title: String,
    pub description: String,
    pub date: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub category_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RaidMilestone {
    pub id: u32,
    pub tag: String,
    pub label: String,
    pub mode: String,
    pub priority: u32,
    pub icon: String,
    pub earned: bool,
    pub date: Option<String>,
    pub title: String,
    pub description: String,
    pub points: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RaidEntry {
    pub id: String,
    pub name: String,
    pub short_name: String,
    pub tier: String,
    pub icon: String,
    pub earned_count: usize,
    pub total_count: usize,
    pub key_earned: usize,
    pub key_total: usize,
    pub milestones: Vec<RaidMilestone>,
    pub achievements: Vec<ParsedAchievement>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RaidBadge {
    pub id: u32,
    pub tag: String,
    pub color: String,
    pub title: String,
    pub date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RaidProgression {
    pub raids: Vec<RaidEntry>,
    pub badges: Vec<RaidBadge>,
}

struct MilestoneDef {
    id: u32,
    tag: &'static str,
    label: &'static str,
    mode: &'static str,
    priority: u32,
    icon_file: &'static str,
}

struct RaidDef {
    id: &'static str,
    name: &'static str,
    short_name: &'static str,
    tier: &'static str,
    icon_file: &'static str,
    categories: &'static [&'static str],
    filter_rs: Option<bool>, // Some(true) = RS only, Some(false) = exclude RS, None = all
    milestones: &'static [MilestoneDef],
}

static RS_REGEX: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)twilight destroyer|halion|ruby sanctum").unwrap());

const ICC_MILESTONES: &[MilestoneDef] = &[
    MilestoneDef { id: 4584, tag: "LoD", label: "The Light of Dawn (LK 25 HC)", mode: "25HC", priority: 1, icon_file: "achievement_boss_lichking.jpg" },
    MilestoneDef { id: 4635, tag: "FW25H", label: "Heroic: Frostwing Halls (25)", mode: "25HC", priority: 2, icon_file: "achievement_dungeon_frostwinghalls.jpg" },
    MilestoneDef { id: 4634, tag: "CH25H", label: "Heroic: Crimson Hall (25)", mode: "25HC", priority: 2, icon_file: "achievement_dungeon_crimsonhall.jpg" },
    MilestoneDef { id: 4633, tag: "PW25H", label: "Heroic: Plagueworks (25)", mode: "25HC", priority: 2, icon_file: "achievement_dungeon_plaguewing.jpg" },
    MilestoneDef { id: 4632, tag: "SC25H", label: "Heroic: Storming the Citadel (25)", mode: "25HC", priority: 2, icon_file: "achievement_dungeon_icecrown_icecrownentrance.jpg" },
    MilestoneDef { id: 4597, tag: "LK25", label: "The Frozen Throne (LK 25 NM)", mode: "25NM", priority: 1, icon_file: "achievement_dungeon_frozenthrone.jpg" },
    MilestoneDef { id: 4607, tag: "FW25", label: "The Frostwing Halls (25)", mode: "25NM", priority: 3, icon_file: "achievement_dungeon_frostwinghalls.jpg" },
    MilestoneDef { id: 4606, tag: "CH25", label: "The Crimson Hall (25)", mode: "25NM", priority: 3, icon_file: "achievement_dungeon_crimsonhall.jpg" },
    MilestoneDef { id: 4605, tag: "PW25", label: "The Plagueworks (25)", mode: "25NM", priority: 3, icon_file: "achievement_dungeon_plaguewing.jpg" },
    MilestoneDef { id: 4604, tag: "SC25", label: "Storming the Citadel (25)", mode: "25NM", priority: 3, icon_file: "achievement_dungeon_icecrown_icecrownentrance.jpg" },
    MilestoneDef { id: 4583, tag: "Bane", label: "Bane of the Fallen King (LK 10 HC)", mode: "10HC", priority: 1, icon_file: "achievement_boss_lichking.jpg" },
    MilestoneDef { id: 4631, tag: "FW10H", label: "Heroic: Frostwing Halls (10)", mode: "10HC", priority: 2, icon_file: "achievement_dungeon_frostwinghalls.jpg" },
    MilestoneDef { id: 4630, tag: "CH10H", label: "Heroic: Crimson Hall (10)", mode: "10HC", priority: 2, icon_file: "achievement_dungeon_crimsonhall.jpg" },
    MilestoneDef { id: 4629, tag: "PW10H", label: "Heroic: Plagueworks (10)", mode: "10HC", priority: 2, icon_file: "achievement_dungeon_plaguewing.jpg" },
    MilestoneDef { id: 4628, tag: "SC10H", label: "Heroic: Storming the Citadel (10)", mode: "10HC", priority: 2, icon_file: "achievement_dungeon_icecrown_icecrownentrance.jpg" },
    MilestoneDef { id: 4530, tag: "LK10", label: "The Frozen Throne (LK 10 NM)", mode: "10NM", priority: 1, icon_file: "achievement_dungeon_frozenthrone.jpg" },
    MilestoneDef { id: 4527, tag: "FW10", label: "The Frostwing Halls (10)", mode: "10NM", priority: 3, icon_file: "achievement_dungeon_frostwinghalls.jpg" },
    MilestoneDef { id: 4529, tag: "CH10", label: "The Crimson Hall (10)", mode: "10NM", priority: 3, icon_file: "achievement_dungeon_crimsonhall.jpg" },
    MilestoneDef { id: 4528, tag: "PW10", label: "The Plagueworks (10)", mode: "10NM", priority: 3, icon_file: "achievement_dungeon_plaguewing.jpg" },
    MilestoneDef { id: 4531, tag: "SC10", label: "Storming the Citadel (10)", mode: "10NM", priority: 3, icon_file: "achievement_dungeon_icecrown_icecrownentrance.jpg" },
    MilestoneDef { id: 4603, tag: "Glory25", label: "Glory of the Icecrown Raider (25)", mode: "META", priority: 2, icon_file: "ability_mount_drake_proto.jpg" },
    MilestoneDef { id: 4602, tag: "Glory10", label: "Glory of the Icecrown Raider (10)", mode: "META", priority: 2, icon_file: "ability_mount_drake_proto.jpg" },
];

const RS_MILESTONES: &[MilestoneDef] = &[
    MilestoneDef { id: 4816, tag: "RS25H", label: "Heroic: The Twilight Destroyer (25)", mode: "25HC", priority: 1, icon_file: "spell_fire_twilightnova.jpg" },
    MilestoneDef { id: 4815, tag: "RS25", label: "The Twilight Destroyer (25)", mode: "25NM", priority: 1, icon_file: "spell_fire_twilightflamebreath.jpg" },
    MilestoneDef { id: 4818, tag: "RS10H", label: "Heroic: The Twilight Destroyer (10)", mode: "10HC", priority: 1, icon_file: "spell_fire_twilightnova.jpg" },
    MilestoneDef { id: 4817, tag: "RS10", label: "The Twilight Destroyer (10)", mode: "10NM", priority: 1, icon_file: "spell_fire_twilightflamebreath.jpg" },
];

const TOC_MILESTONES: &[MilestoneDef] = &[
    MilestoneDef { id: 3812, tag: "ToGC25", label: "Call of the Grand Crusade (25 HC)", mode: "25HC", priority: 1, icon_file: "achievement_reputation_argentchampion.jpg" },
    MilestoneDef { id: 3819, tag: "Ins25", label: "A Tribute to Insanity (25)", mode: "25HC", priority: 1, icon_file: "achievement_reputation_argentchampion.jpg" },
    MilestoneDef { id: 3916, tag: "ToC25", label: "Call of the Crusade (25 NM)", mode: "25NM", priority: 1, icon_file: "achievement_reputation_argentcrusader.jpg" },
    MilestoneDef { id: 3918, tag: "ToGC10", label: "Call of the Grand Crusade (10 HC)", mode: "10HC", priority: 1, icon_file: "achievement_reputation_argentchampion.jpg" },
    MilestoneDef { id: 3810, tag: "Ins10", label: "A Tribute to Insanity (10)", mode: "10HC", priority: 1, icon_file: "achievement_reputation_argentchampion.jpg" },
    MilestoneDef { id: 3917, tag: "ToC10", label: "Call of the Crusade (10 NM)", mode: "10NM", priority: 1, icon_file: "achievement_reputation_argentcrusader.jpg" },
];

const ULDUAR_MILESTONES: &[MilestoneDef] = &[
    MilestoneDef { id: 3037, tag: "Alg25", label: "Observed (Algalon 25)", mode: "25HC", priority: 1, icon_file: "achievement_boss_algalon_01.jpg" },
    MilestoneDef { id: 3164, tag: "Yogg0-25", label: "Alone in the Darkness (25)", mode: "25HC", priority: 1, icon_file: "achievement_boss_yoggsaron_01.jpg" },
    MilestoneDef { id: 2895, tag: "Uld25", label: "The Secrets of Ulduar (25)", mode: "25NM", priority: 1, icon_file: "achievement_dungeon_ulduarraid_misc_01.jpg" },
    MilestoneDef { id: 2958, tag: "Glory25", label: "Glory of the Ulduar Raider (25)", mode: "META", priority: 2, icon_file: "ability_mount_razorscale.jpg" },
    MilestoneDef { id: 3036, tag: "Alg10", label: "Observed (Algalon 10)", mode: "10HC", priority: 1, icon_file: "achievement_boss_algalon_01.jpg" },
    MilestoneDef { id: 3159, tag: "Yogg0-10", label: "Alone in the Darkness (10)", mode: "10HC", priority: 1, icon_file: "achievement_boss_yoggsaron_01.jpg" },
    MilestoneDef { id: 2894, tag: "Uld10", label: "The Secrets of Ulduar (10)", mode: "10NM", priority: 1, icon_file: "achievement_dungeon_ulduarraid_misc_01.jpg" },
    MilestoneDef { id: 2957, tag: "Glory10", label: "Glory of the Ulduar Raider (10)", mode: "META", priority: 2, icon_file: "ability_mount_razorscale.jpg" },
];

const T7_MILESTONES: &[MilestoneDef] = &[
    MilestoneDef { id: 577, tag: "Naxx25", label: "The Fall of Naxxramas (25)", mode: "25NM", priority: 1, icon_file: "achievement_dungeon_naxxramas_25man.jpg" },
    MilestoneDef { id: 576, tag: "Naxx10", label: "The Fall of Naxxramas (10)", mode: "10NM", priority: 1, icon_file: "achievement_dungeon_naxxramas_10man.jpg" },
    MilestoneDef { id: 2054, tag: "OS3D-25", label: "The Twilight Zone (Sartharion 3D 25)", mode: "25HC", priority: 1, icon_file: "achievement_dungeon_coablackdragonflight_heroic.jpg" },
    MilestoneDef { id: 2051, tag: "OS3D-10", label: "The Twilight Zone (Sartharion 3D 10)", mode: "10HC", priority: 1, icon_file: "achievement_dungeon_coablackdragonflight_normal.jpg" },
    MilestoneDef { id: 623, tag: "EoE25", label: "The Spellweaver's Downfall (Malygos 25)", mode: "25NM", priority: 2, icon_file: "achievement_dungeon_nexusraid_25man.jpg" },
    MilestoneDef { id: 622, tag: "EoE10", label: "The Spellweaver's Downfall (Malygos 10)", mode: "10NM", priority: 2, icon_file: "achievement_dungeon_nexusraid_10man.jpg" },
    MilestoneDef { id: 4397, tag: "Ony25", label: "Onyxia's Lair (25)", mode: "25NM", priority: 2, icon_file: "achievement_boss_onyxia.jpg" },
    MilestoneDef { id: 4396, tag: "Ony10", label: "Onyxia's Lair (10)", mode: "10NM", priority: 2, icon_file: "achievement_boss_onyxia.jpg" },
    MilestoneDef { id: 4586, tag: "VoA25", label: "Earth, Wind & Fire / Toravon (25)", mode: "25NM", priority: 2, icon_file: "spell_frost_arcticwinds.jpg" },
    MilestoneDef { id: 4585, tag: "VoA10", label: "Toravon the Ice Watcher (10)", mode: "10NM", priority: 2, icon_file: "spell_frost_arcticwinds.jpg" },
];

const WOTLK_RAIDS: &[RaidDef] = &[
    RaidDef {
        id: "icc",
        name: "Icecrown Citadel",
        short_name: "ICC",
        tier: "T10 (Endgame)",
        icon_file: "achievement_dungeon_frozenthrone.jpg",
        categories: &["15041", "15042"],
        filter_rs: None,
        milestones: ICC_MILESTONES,
    },
    RaidDef {
        id: "rs",
        name: "The Ruby Sanctum",
        short_name: "RS",
        tier: "T10.5 (Halion)",
        icon_file: "inv_misc_rubysanctum2.jpg",
        categories: &["14922", "14923"],
        filter_rs: Some(true),
        milestones: RS_MILESTONES,
    },
    RaidDef {
        id: "toc",
        name: "Trial of the Crusader",
        short_name: "ToC / ToGC",
        tier: "T9",
        icon_file: "achievement_reputation_argentchampion.jpg",
        categories: &["15001", "15002"],
        filter_rs: None,
        milestones: TOC_MILESTONES,
    },
    RaidDef {
        id: "ulduar",
        name: "Ulduar",
        short_name: "Ulduar",
        tier: "T8",
        icon_file: "achievement_boss_yoggsaron_01.jpg",
        categories: &["14961", "14962"],
        filter_rs: None,
        milestones: ULDUAR_MILESTONES,
    },
    RaidDef {
        id: "t7",
        name: "Naxx / OS / EoE / Onyxia / VoA",
        short_name: "T7 & VoA",
        tier: "T7 + World",
        icon_file: "achievement_dungeon_naxxramas_25man.jpg",
        categories: &["14922", "14923"],
        filter_rs: Some(false),
        milestones: T7_MILESTONES,
    },
];

const RL_BADGE_DEFS: &[(u32, &str, &str, &str)] = &[
    (4584, "LoD", "#ff8000", "The Light of Dawn (LK 25 HC)"),
    (4816, "RS25H", "#ff4d4d", "Heroic: The Twilight Destroyer (25)"),
    (4583, "Bane", "#c87aff", "Bane of the Fallen King (LK 10 HC)"),
    (4818, "RS10H", "#ff6b6b", "Heroic: The Twilight Destroyer (10)"),
    (4597, "LK25", "#a335ee", "The Frozen Throne (LK 25 NM)"),
    (4530, "LK10", "#5fa8ff", "The Frozen Throne (LK 10 NM)"),
    (4815, "RS25", "#ff944d", "The Twilight Destroyer (25 NM)"),
    (4817, "RS10", "#ffb84d", "The Twilight Destroyer (10 NM)"),
    (3812, "ToGC25", "#00d2a8", "Call of the Grand Crusade (25 HC)"),
    (3918, "ToGC10", "#34d399", "Call of the Grand Crusade (10 HC)"),
    (3037, "Alg25", "#38bdf8", "Observed (Algalon 25)"),
    (3164, "Yogg0", "#818cf8", "Alone in the Darkness (25)"),
];

pub fn build_raid_progression(by_cat: &HashMap<String, Vec<ParsedAchievement>>) -> RaidProgression {
    let mut all_by_id: HashMap<u32, ParsedAchievement> = HashMap::new();
    for (cat_id, list) in by_cat {
        for ach in list {
            let mut copy = ach.clone();
            copy.category_id = Some(cat_id.clone());
            all_by_id.insert(ach.id, copy);
        }
    }

    let raids = WOTLK_RAIDS
        .iter()
        .map(|raid| {
            let mut raw_list: Vec<ParsedAchievement> = Vec::new();
            for &cat_id in raid.categories {
                if let Some(cat_list) = by_cat.get(cat_id) {
                    for a in cat_list {
                        let mut copy = a.clone();
                        copy.category_id = Some(cat_id.to_string());
                        raw_list.push(copy);
                    }
                }
            }

            if let Some(want_rs) = raid.filter_rs {
                raw_list.retain(|a| {
                    let hay = format!("{} {}", a.title, a.description);
                    RS_REGEX.is_match(&hay) == want_rs
                });
            }

            let milestones: Vec<RaidMilestone> = raid
                .milestones
                .iter()
                .map(|m| {
                    let found = all_by_id.get(&m.id);
                    let default_icon = format!("{}/{}", CDN, m.icon_file);
                    RaidMilestone {
                        id: m.id,
                        tag: m.tag.to_string(),
                        label: m.label.to_string(),
                        mode: m.mode.to_string(),
                        priority: m.priority,
                        earned: found.map(|f| f.earned).unwrap_or(false),
                        date: found.and_then(|f| f.date.clone()),
                        title: found
                            .filter(|f| !f.title.is_empty())
                            .map(|f| f.title.clone())
                            .unwrap_or_else(|| m.label.to_string()),
                        description: found.map(|f| f.description.clone()).unwrap_or_default(),
                        icon: found
                            .filter(|f| !f.icon.is_empty())
                            .map(|f| f.icon.clone())
                            .unwrap_or(default_icon),
                        points: found.map(|f| f.points).unwrap_or(10),
                    }
                })
                .collect();

            let earned_count = raw_list.iter().filter(|a| a.earned).count();
            let total_count = raw_list.len();
            let key_earned = milestones.iter().filter(|m| m.earned).count();
            let key_total = milestones.len();

            raw_list.sort_by(|a, b| b.earned.cmp(&a.earned).then_with(|| a.id.cmp(&b.id)));

            RaidEntry {
                id: raid.id.to_string(),
                name: raid.name.to_string(),
                short_name: raid.short_name.to_string(),
                tier: raid.tier.to_string(),
                icon: format!("{}/{}", CDN, raid.icon_file),
                earned_count,
                total_count,
                key_earned,
                key_total,
                milestones,
                achievements: raw_list,
            }
        })
        .collect();

    let badges = RL_BADGE_DEFS
        .iter()
        .filter_map(|&(id, tag, color, title)| {
            let found = all_by_id.get(&id)?;
            if !found.earned {
                return None;
            }
            Some(RaidBadge {
                id,
                tag: tag.to_string(),
                color: color.to_string(),
                title: title.to_string(),
                date: found.date.clone(),
            })
        })
        .collect();

    RaidProgression { raids, badges }
}

// =============================================================================
// WOTLK BOSS KILL COUNTERS (from /character/<Name>/<Realm>/statistics)
// =============================================================================

pub const WOTLK_STAT_CATEGORIES: [&str; 4] = ["15062", "15021", "14963", "14823"];

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct BossKillRow {
    pub boss: String,
    pub n10: u32,
    pub h10: u32,
    pub n25: u32,
    pub h25: u32,
    pub total: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RaidKillGroup {
    pub raid_id: String,
    pub has_heroic: bool,
    pub total_kills: u32,
    pub bosses: Vec<BossKillRow>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CharacterBossKills {
    pub raids: HashMap<String, RaidKillGroup>,
    pub key_kills: HashMap<String, u32>,
}

struct BossMatchDef {
    raid_id: &'static str,
    boss_name: &'static str,
    prefix: &'static str,
    ctx_filter: &'static str, // substring that must appear in description (lowercased)
}

const BOSS_MATCH_DEFS: &[BossMatchDef] = &[
    // Icecrown Citadel (12 bosses)
    BossMatchDef { raid_id: "icc", boss_name: "Lord Marrowgar", prefix: "lord marrowgar", ctx_filter: "icecrown" },
    BossMatchDef { raid_id: "icc", boss_name: "Lady Deathwhisper", prefix: "lady deathwhisper", ctx_filter: "icecrown" },
    BossMatchDef { raid_id: "icc", boss_name: "Gunship Battle", prefix: "gunship battle", ctx_filter: "icecrown" },
    BossMatchDef { raid_id: "icc", boss_name: "Deathbringer Saurfang", prefix: "deathbringer", ctx_filter: "icecrown" },
    BossMatchDef { raid_id: "icc", boss_name: "Festergut", prefix: "festergut", ctx_filter: "icecrown" },
    BossMatchDef { raid_id: "icc", boss_name: "Rotface", prefix: "rotface", ctx_filter: "icecrown" },
    BossMatchDef { raid_id: "icc", boss_name: "Professor Putricide", prefix: "professor putricide", ctx_filter: "icecrown" },
    BossMatchDef { raid_id: "icc", boss_name: "Blood Prince Council", prefix: "blood prince council", ctx_filter: "icecrown" },
    BossMatchDef { raid_id: "icc", boss_name: "Blood-Queen Lana'thel", prefix: "blood queen lana'thel", ctx_filter: "icecrown" },
    BossMatchDef { raid_id: "icc", boss_name: "Valithria Dreamwalker", prefix: "valithria dreamwalker", ctx_filter: "icecrown" },
    BossMatchDef { raid_id: "icc", boss_name: "Sindragosa", prefix: "sindragosa", ctx_filter: "icecrown" },
    BossMatchDef { raid_id: "icc", boss_name: "The Lich King", prefix: "victories over the lich king", ctx_filter: "icecrown" },
    // Ruby Sanctum
    BossMatchDef { raid_id: "rs", boss_name: "Halion", prefix: "halion", ctx_filter: "ruby sanctum" },
    // Trial of the Crusader / Grand Crusader (5 encounters)
    BossMatchDef { raid_id: "toc", boss_name: "Beasts of Northrend", prefix: "victories over the beasts of northrend", ctx_filter: "trial of the" },
    BossMatchDef { raid_id: "toc", boss_name: "Lord Jaraxxus", prefix: "lord jaraxxus", ctx_filter: "trial of the" },
    BossMatchDef { raid_id: "toc", boss_name: "Faction Champions", prefix: "victories over the faction champions", ctx_filter: "trial of the" },
    BossMatchDef { raid_id: "toc", boss_name: "Val'kyr Twins", prefix: "val'kyr twins", ctx_filter: "trial of the" },
    BossMatchDef { raid_id: "toc", boss_name: "Anub'arak (Повний рейд)", prefix: "times completed the trial of the", ctx_filter: "trial of the" },
    // Ulduar (14 bosses)
    BossMatchDef { raid_id: "ulduar", boss_name: "Flame Leviathan", prefix: "flame leviathan", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "Razorscale", prefix: "razorscale", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "Ignis the Furnace Master", prefix: "ignis the furnace master", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "XT-002 Deconstructor", prefix: "xt-002 deconstructor", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "Assembly of Iron", prefix: "assembly of iron", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "Kologarn", prefix: "kologarn", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "Auriaya", prefix: "auriaya", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "Hodir", prefix: "hodir", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "Thorim", prefix: "thorim", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "Freya", prefix: "freya", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "Mimiron", prefix: "mimiron", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "General Vezax", prefix: "general vezax", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "Yogg-Saron", prefix: "yogg-saron", ctx_filter: "ulduar" },
    BossMatchDef { raid_id: "ulduar", boss_name: "Algalon the Observer", prefix: "algalon the observer", ctx_filter: "ulduar" },
    // T7 & Vault of Archavon
    BossMatchDef { raid_id: "t7", boss_name: "Kel'Thuzad (Naxxramas)", prefix: "kel'thuzad", ctx_filter: "naxxramas" },
    BossMatchDef { raid_id: "t7", boss_name: "Sapphiron (Naxxramas)", prefix: "sapphiron", ctx_filter: "naxxramas" },
    BossMatchDef { raid_id: "t7", boss_name: "Four Horsemen (Naxxramas)", prefix: "four horsemen", ctx_filter: "naxxramas" },
    BossMatchDef { raid_id: "t7", boss_name: "Patchwerk (Naxxramas)", prefix: "patchwerk", ctx_filter: "naxxramas" },
    BossMatchDef { raid_id: "t7", boss_name: "Sartharion (OS)", prefix: "sartharion", ctx_filter: "chamber of the aspects" },
    BossMatchDef { raid_id: "t7", boss_name: "Malygos (EoE)", prefix: "malygos", ctx_filter: "player" },
    BossMatchDef { raid_id: "t7", boss_name: "Toravon (VoA)", prefix: "toravon", ctx_filter: "wintergrasp" },
    BossMatchDef { raid_id: "t7", boss_name: "Koralon (VoA)", prefix: "koralon", ctx_filter: "wintergrasp" },
    BossMatchDef { raid_id: "t7", boss_name: "Emalon (VoA)", prefix: "emalon", ctx_filter: "wintergrasp" },
    BossMatchDef { raid_id: "t7", boss_name: "Archavon (VoA)", prefix: "archavon", ctx_filter: "wintergrasp" },
];

pub fn build_boss_kills(raw_rows: &[(String, u32)]) -> CharacterBossKills {
    let mut raids: HashMap<String, RaidKillGroup> = HashMap::new();
    let raid_configs = [
        ("icc", true),
        ("rs", true),
        ("toc", true),
        ("ulduar", false),
        ("t7", false),
    ];

    for (rid, has_heroic) in raid_configs {
        let bosses: Vec<BossKillRow> = BOSS_MATCH_DEFS
            .iter()
            .filter(|d| d.raid_id == rid)
            .map(|d| BossKillRow {
                boss: d.boss_name.to_string(),
                ..Default::default()
            })
            .collect();
        raids.insert(
            rid.to_string(),
            RaidKillGroup {
                raid_id: rid.to_string(),
                has_heroic,
                total_kills: 0,
                bosses,
            },
        );
    }

    for (desc, count) in raw_rows {
        let low = desc.trim().to_ascii_lowercase();
        let is_25 = low.contains("25 player");
        let is_10 = low.contains("10 player");
        if !is_10 && !is_25 {
            continue;
        }
        let is_hc = low.contains("heroic ") || low.contains("grand crusader");

        for def in BOSS_MATCH_DEFS {
            if low.starts_with(def.prefix) && low.contains(def.ctx_filter) {
                if let Some(grp) = raids.get_mut(def.raid_id) {
                    if let Some(row) = grp.bosses.iter_mut().find(|b| b.boss == def.boss_name) {
                        if is_25 {
                            if is_hc && grp.has_heroic {
                                row.h25 = row.h25.max(*count);
                            } else {
                                row.n25 = row.n25.max(*count);
                            }
                        } else if is_hc && grp.has_heroic {
                            row.h10 = row.h10.max(*count);
                        } else {
                            row.n10 = row.n10.max(*count);
                        }
                    }
                }
                break;
            }
        }
    }

    let mut key_kills: HashMap<String, u32> = HashMap::new();
    for grp in raids.values_mut() {
        let mut grp_sum = 0u32;
        for b in grp.bosses.iter_mut() {
            b.total = b.n10 + b.h10 + b.n25 + b.h25;
            grp_sum += b.total;
        }
        grp.total_kills = grp_sum;
    }

    let mut put_key = |tag: &str, v: u32| {
        if v > 0 {
            key_kills.insert(tag.to_string(), v);
        }
    };

    if let Some(icc) = raids.get("icc") {
        if let Some(lk) = icc.bosses.iter().find(|b| b.boss == "The Lich King") {
            put_key("LoD", lk.h25);
            put_key("LK25", lk.n25);
            put_key("Bane", lk.h10);
            put_key("LK10", lk.n10);
        }
    }
    if let Some(rs) = raids.get("rs") {
        if let Some(hal) = rs.bosses.first() {
            put_key("RS25H", hal.h25);
            put_key("RS25", hal.n25);
            put_key("RS10H", hal.h10);
            put_key("RS10", hal.n10);
        }
    }
    if let Some(toc) = raids.get("toc") {
        if let Some(anub) = toc.bosses.last() {
            put_key("ToGC25", anub.h25);
            put_key("ToC25", anub.n25);
            put_key("ToGC10", anub.h10);
            put_key("ToC10", anub.n10);
        }
    }
    if let Some(uld) = raids.get("ulduar") {
        if let Some(alg) = uld.bosses.iter().find(|b| b.boss.starts_with("Algalon")) {
            put_key("Alg25", alg.n25);
            put_key("Alg10", alg.n10);
        }
        if let Some(yogg) = uld.bosses.iter().find(|b| b.boss.starts_with("Yogg-Saron")) {
            put_key("Yogg0", yogg.n25);
        }
    }

    CharacterBossKills { raids, key_kills }
}
