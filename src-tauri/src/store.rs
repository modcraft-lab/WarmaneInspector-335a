use crate::loot_council::DEFAULT_LOOT_RULES_UA;
use crate::paths::get_data_dir;
use crate::wotlk_raids::{CharacterBossKills, RaidProgression};
use serde::{Deserialize, Deserializer, Serialize};
use std::collections::HashMap;
use std::fs;
use std::io::BufWriter;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, RwLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn de_u64_lenient<'de, D>(deserializer: D) -> Result<u64, D::Error>
where
    D: Deserializer<'de>,
{
    let v = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(match v {
        Some(serde_json::Value::Number(n)) => n
            .as_u64()
            .or_else(|| n.as_f64().map(|f| f.max(0.0) as u64))
            .unwrap_or(0),
        Some(serde_json::Value::String(s)) => s.trim().parse::<u64>().unwrap_or(0),
        _ => 0,
    })
}

fn de_u32_lenient<'de, D>(deserializer: D) -> Result<u32, D::Error>
where
    D: Deserializer<'de>,
{
    let v = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(match v {
        Some(serde_json::Value::Number(n)) => n
            .as_u64()
            .map(|x| x as u32)
            .or_else(|| n.as_f64().map(|f| f.max(0.0) as u32))
            .unwrap_or(0),
        Some(serde_json::Value::String(s)) => s.trim().parse::<u32>().unwrap_or(0),
        _ => 0,
    })
}

fn de_f64_lenient<'de, D>(deserializer: D) -> Result<f64, D::Error>
where
    D: Deserializer<'de>,
{
    let v = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(match v {
        Some(serde_json::Value::Number(n)) => n.as_f64().unwrap_or(0.0),
        Some(serde_json::Value::String(s)) => s.trim().parse::<f64>().unwrap_or(0.0),
        _ => 0.0,
    })
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SavedGuildEntry {
    pub name: String,
    pub realm: String,
    pub faction: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub member_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct HistoryEntry {
    pub name: String,
    pub realm: String,
    #[serde(rename = "class")]
    pub class_name: String,
    pub class_color: String,
    pub guild: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub gear_score: u32,
    pub gs_color: String,
    pub grade: String,
    pub spec: String,
    #[serde(deserialize_with = "de_u64_lenient")]
    pub inspected_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppConfig {
    pub default_realm: String,
    pub default_guild: String,
    pub saved_guilds: Vec<SavedGuildEntry>,
    pub wow_path: String,
    pub always_on_top: bool,
    #[serde(deserialize_with = "de_f64_lenient")]
    pub opacity: f64,
    pub watch_clipboard: bool,
    pub watch_any_name: bool,
    pub start_with_windows: bool,
    pub close_action: String,
    pub hotkey: String,
    pub sync_guild_only: bool,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub sync_max_age_days: u32,
    pub history: Vec<HistoryEntry>,
    pub raid_queue: Vec<serde_json::Value>,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            default_realm: "Lordaeron".to_string(),
            default_guild: "MoIon Labe".to_string(),
            saved_guilds: vec![SavedGuildEntry {
                name: "MoIon Labe".to_string(),
                realm: "Lordaeron".to_string(),
                faction: "Horde".to_string(),
                member_count: 0,
            }],
            wow_path: String::new(),
            always_on_top: true,
            opacity: 0.97,
            watch_clipboard: true,
            watch_any_name: false,
            start_with_windows: false,
            close_action: "ask".to_string(),
            hotkey: "Alt+I".to_string(),
            sync_guild_only: false,
            sync_max_age_days: 30,
            history: Vec::new(),
            raid_queue: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ArmoryDbStats {
    pub total_players: usize,
    pub guild_players: usize,
    pub pug_players: usize,
    pub stale_pugs_14d: usize,
    pub items_count: usize,
    pub spells_count: usize,
    pub cache_size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct GemInfo {
    pub text: String,
    pub icon: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tier: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AuditFlag {
    #[serde(rename = "type")]
    pub flag_type: String,
    pub code: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct EquipmentSlot {
    pub slot_key: String,
    pub item_id: Option<u32>,
    pub name: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub quality: u32,
    pub icon: String,
    pub enchant_id: Option<u32>,
    pub gem_ids: Vec<u32>,
    pub transmog_id: Option<u32>,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub ilvl: u32,
    pub slot_label: String,
    pub armor_type: String,
    pub enchant_text: String,
    pub gems: Vec<GemInfo>,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub empty_sockets: u32,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub base_sockets: u32,
    #[serde(rename = "isPvP")]
    pub is_pvp: bool,
    pub tooltip_html: String,
    #[serde(rename = "itemGS", deserialize_with = "de_u32_lenient")]
    pub item_gs: u32,
    pub audit_flags: Vec<AuditFlag>,
}

impl Default for EquipmentSlot {
    fn default() -> Self {
        Self {
            slot_key: String::new(),
            item_id: None,
            name: String::new(),
            quality: 4,
            icon: String::new(),
            enchant_id: None,
            gem_ids: Vec::new(),
            transmog_id: None,
            ilvl: 0,
            slot_label: String::new(),
            armor_type: String::new(),
            enchant_text: String::new(),
            gems: Vec::new(),
            empty_sockets: 0,
            base_sockets: 0,
            is_pvp: false,
            tooltip_html: String::new(),
            item_gs: 0,
            audit_flags: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct MeleeRangedStats {
    pub damage: String,
    pub power: String,
    pub speed: String,
    pub hit: String,
    pub crit: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SpellStats {
    pub power: String,
    pub healing: String,
    pub haste: String,
    pub hit: String,
    pub crit: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AttributeStats {
    pub strength: String,
    pub agility: String,
    pub intellect: String,
    pub stamina: String,
    pub spirit: String,
    pub expertise: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct DefenseStats {
    pub armor: String,
    pub dodge: String,
    pub parry: String,
    pub block: String,
    pub resilience: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CharacterStats {
    pub melee: MeleeRangedStats,
    pub ranged: MeleeRangedStats,
    pub spell: SpellStats,
    pub attributes: AttributeStats,
    pub defense: DefenseStats,
    pub resistances: HashMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct TalentSummaryEntry {
    pub tree: String,
    pub points: Vec<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct GlyphEntry {
    pub spell_id: Option<u32>,
    pub name: String,
    #[serde(default)]
    pub icon: String,
    #[serde(default)]
    pub tooltip_html: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct GlyphSet {
    pub major: Vec<GlyphEntry>,
    pub minor: Vec<GlyphEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct TalentNode {
    pub tier: usize,
    pub col: usize,
    pub spell_id: Option<u32>,
    pub icon: String,
    pub current: u32,
    pub max: u32,
    pub is_max: bool,
    pub is_disabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct TalentTree {
    pub name: String,
    pub points: u32,
    pub icon: String,
    pub tiers: Vec<Vec<TalentNode>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct TalentSpec {
    pub index: usize,
    pub slot_number: usize,
    pub active: bool,
    pub name: String,
    pub icon: String,
    pub glyphs: GlyphSet,
    pub trees: Vec<TalentTree>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ProfessionEntry {
    pub name: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub skill: u32,
    pub icon: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AuditIssue {
    pub severity: String,
    pub category: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub slot_key: Option<String>,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct StatHighlight {
    pub label: String,
    pub value: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tip: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AuditSummaryCounts {
    pub missing_enchants: u32,
    pub empty_sockets: u32,
    pub rare_gems: u32,
    pub low_gems: u32,
    pub pvp_items: u32,
    pub resilience: u32,
    pub empty_slots: u32,
    pub missing_belt_buckle: bool,
    pub missing_bs_sockets: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AuditResult {
    pub score: u32,
    pub grade: String,
    pub verdict: String,
    pub verdict_class: String,
    pub summary: AuditSummaryCounts,
    pub issues: Vec<AuditIssue>,
    pub warnings: Vec<AuditIssue>,
    pub good_points: Vec<String>,
    pub stat_highlights: Vec<StatHighlight>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CharacterData {
    pub name: String,
    pub realm: String,
    pub online: bool,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub level: u32,
    pub faction: String,
    pub race: String,
    pub gender: String,
    #[serde(rename = "class")]
    pub class_name: String,
    pub class_color: String,
    pub class_icon: String,
    pub guild: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub achievement_points: u32,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub honorable_kills: u32,
    pub armory_url: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub gear_score: u32,
    pub gs_color: String,
    pub gs_quality: String,
    #[serde(deserialize_with = "de_f64_lenient")]
    pub avg_ilvl: f64,
    pub equipment: Vec<EquipmentSlot>,
    pub stats: CharacterStats,
    pub talents_summary: Vec<TalentSummaryEntry>,
    pub talent_specs: Vec<TalentSpec>,
    pub professions: Vec<ProfessionEntry>,
    pub pvp_teams: Vec<serde_json::Value>,
    pub raid_progression: Option<RaidProgression>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub boss_kills: Option<CharacterBossKills>,
    pub audit: AuditResult,
    #[serde(deserialize_with = "de_u64_lenient")]
    pub fetched_at: u64,
    #[serde(default)]
    pub from_cache: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ItemBaseCache {
    pub name: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub quality: u32,
    pub icon: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub ilvl: u32,
    pub slot_label: String,
    pub armor_type: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub base_sockets: u32,
    #[serde(rename = "isPvP")]
    pub is_pvp: bool,
    pub clean_html: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ItemTooltipCache {
    pub name: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub quality: u32,
    pub icon: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub ilvl: u32,
    pub slot_label: String,
    pub armor_type: String,
    pub enchant_text: String,
    pub gems: Vec<GemInfo>,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub empty_sockets: u32,
    #[serde(rename = "isPvP")]
    pub is_pvp: bool,
    pub tooltip_html: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SpellCacheEntry {
    #[serde(deserialize_with = "de_u32_lenient")]
    pub id: u32,
    pub name: String,
    pub icon: String,
    pub tooltip_html: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct CacheData {
    pub items: HashMap<String, ItemBaseCache>,
    pub tooltips: HashMap<String, ItemTooltipCache>,
    pub spells: HashMap<String, SpellCacheEntry>,
    pub players: HashMap<String, CharacterData>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct LootCouncilState {
    pub queues: HashMap<String, Vec<serde_json::Value>>,
    pub kill_log: Vec<serde_json::Value>,
    pub planned_events: Vec<serde_json::Value>,
    pub dry_streaks: HashMap<String, u32>,
    pub todos: Vec<serde_json::Value>,
    pub custom_items: Vec<serde_json::Value>,
    pub rules_note: String,
}

impl Default for LootCouncilState {
    fn default() -> Self {
        Self {
            queues: HashMap::new(),
            kill_log: Vec::new(),
            planned_events: Vec::new(),
            dry_streaks: HashMap::new(),
            todos: vec![serde_json::json!({
                "id": "seed-1",
                "text": "Перевірити готовність складу та чарки перед 25ppl РТ",
                "done": false
            })],
            custom_items: Vec::new(),
            rules_note: DEFAULT_LOOT_RULES_UA.to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct GuildIndexEntry {
    pub name: String,
    pub realm: String,
    #[serde(default)]
    pub faction: String,
    #[serde(default)]
    pub leader: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub member_count: u32,
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub saved: bool,
    #[serde(rename = "_matchScore", skip_serializing_if = "Option::is_none")]
    pub match_score: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RaidPlanMember {
    pub name: String,
    pub realm: String,
    #[serde(rename = "class")]
    pub class_name: String,
    pub class_color: String,
    pub class_icon: String,
    pub spec: String,
    pub spec_icon: String,
    pub role: String, // tank | healer | melee | ranged
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub role_locked: bool,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub group: u32,   // 1..=5 active groups, 0 = bench
    #[serde(deserialize_with = "de_u32_lenient")]
    pub gs: u32,
    pub gs_color: String,
    #[serde(deserialize_with = "de_f64_lenient")]
    pub avg_ilvl: f64,
    pub grade: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub score: u32,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub miss_ench: u32,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub empty_sock: u32,
    pub miss_buckle: bool,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub pvp_items: u32,
    pub badges: Vec<String>,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct RaidPlanState {
    pub title: String,
    #[serde(deserialize_with = "de_u32_lenient")]
    pub size: u32,
    pub realm: String,
    #[serde(deserialize_with = "de_u64_lenient")]
    pub updated_at: u64,
    pub members: Vec<RaidPlanMember>,
    #[serde(default)]
    pub tactics: serde_json::Value,
}

impl Default for RaidPlanState {
    fn default() -> Self {
        Self {
            title: "ICC 25 HC".to_string(),
            size: 25,
            realm: "Lordaeron".to_string(),
            updated_at: 0,
            members: Vec::new(),
            tactics: serde_json::Value::Null,
        }
    }
}

pub struct Store {
    data_dir: PathBuf,
    config: RwLock<AppConfig>,
    cache: RwLock<Option<CacheData>>,
    loot_council: RwLock<Option<LootCouncilState>>,
    raid_plan: RwLock<Option<RaidPlanState>>,
    guild_index: RwLock<Option<HashMap<String, Vec<GuildIndexEntry>>>>,
    guild_notes: RwLock<Option<HashMap<String, HashMap<String, String>>>>,
    cache_dirty: AtomicBool,
    last_cache_mutation_ms: AtomicU64,
    saver_running: AtomicBool,
}

impl Store {
    pub fn new() -> Arc<Self> {
        let data_dir = get_data_dir();
        let _ = fs::create_dir_all(&data_dir);
        let config_path = data_dir.join("config.json");
        let cfg: AppConfig = Self::load_json(&config_path).unwrap_or_default();

        Arc::new(Self {
            data_dir,
            config: RwLock::new(cfg),
            cache: RwLock::new(None),
            loot_council: RwLock::new(None),
            raid_plan: RwLock::new(None),
            guild_index: RwLock::new(None),
            guild_notes: RwLock::new(None),
            cache_dirty: AtomicBool::new(false),
            last_cache_mutation_ms: AtomicU64::new(0),
            saver_running: AtomicBool::new(false),
        })
    }

    pub fn ensure_warm(&self) -> bool {
        self.ensure_cache_loaded()
    }

    fn load_json<T: for<'de> Deserialize<'de>>(path: &PathBuf) -> Option<T> {
        let raw = fs::read_to_string(path).ok()?;
        let trimmed = raw.trim_start_matches('\u{feff}');
        serde_json::from_str(trimmed).ok()
    }

    fn ensure_cache_loaded(&self) -> bool {
        if self.cache.read().unwrap().is_some() {
            return false;
        }
        let path = self.data_dir.join("cache.json");
        let mut loaded = if let Ok(raw) = fs::read_to_string(&path) {
            let trimmed = raw.trim_start_matches('\u{feff}');
            if let Ok(full) = serde_json::from_str::<CacheData>(trimmed) {
                full
            } else if let Ok(val) = serde_json::from_str::<serde_json::Value>(trimmed) {
                // Resilient per-entry fallback if any single legacy cached entry is malformed
                let mut c = CacheData::default();
                if let Some(obj) = val.get("items").and_then(|v| v.as_object()) {
                    for (k, v) in obj {
                        if let Ok(it) = serde_json::from_value(v.clone()) {
                            c.items.insert(k.clone(), it);
                        }
                    }
                }
                if let Some(obj) = val.get("tooltips").and_then(|v| v.as_object()) {
                    for (k, v) in obj {
                        if let Ok(tt) = serde_json::from_value(v.clone()) {
                            c.tooltips.insert(k.clone(), tt);
                        }
                    }
                }
                if let Some(obj) = val.get("spells").and_then(|v| v.as_object()) {
                    for (k, v) in obj {
                        if let Ok(sp) = serde_json::from_value(v.clone()) {
                            c.spells.insert(k.clone(), sp);
                        }
                    }
                }
                if let Some(obj) = val.get("players").and_then(|v| v.as_object()) {
                    for (k, v) in obj {
                        if let Ok(pl) = serde_json::from_value(v.clone()) {
                            c.players.insert(k.clone(), pl);
                        }
                    }
                }
                c
            } else {
                CacheData::default()
            }
        } else {
            CacheData::default()
        };

        // Self-heal any stale isPvP flags cached before PvP-enchant filtering (runs on both fast & fallback load paths)
        let mut healed_any = false;
        for it in loaded.items.values_mut() {
            if !it.clean_html.is_empty() {
                let real_pvp = crate::armory::detect_pvp_item(&it.clean_html, &it.name);
                if it.is_pvp != real_pvp {
                    it.is_pvp = real_pvp;
                    healed_any = true;
                }
            }
        }
        for tt in loaded.tooltips.values_mut() {
            if !tt.tooltip_html.is_empty() {
                let real_pvp = crate::armory::detect_pvp_item(&tt.tooltip_html, &tt.name);
                if tt.is_pvp != real_pvp {
                    tt.is_pvp = real_pvp;
                    healed_any = true;
                }
            }
        }
        for pl in loaded.players.values_mut() {
            let mut changed = false;
            for eq in &mut pl.equipment {
                if !eq.tooltip_html.is_empty() {
                    let real_pvp = crate::armory::detect_pvp_item(&eq.tooltip_html, &eq.name);
                    if eq.is_pvp != real_pvp {
                        eq.is_pvp = real_pvp;
                        changed = true;
                    }
                }
            }
            if changed {
                pl.audit = crate::audit::run_raid_audit(pl);
                healed_any = true;
            }
        }
        if healed_any {
            self.cache_dirty.store(true, Ordering::SeqCst);
        }

        let mut guard = self.cache.write().unwrap();
        if guard.is_none() {
            *guard = Some(loaded);
        }
        healed_any
    }

    fn schedule_cache_save(self: &Arc<Self>) {
        self.last_cache_mutation_ms.store(now_ms(), Ordering::SeqCst);
        self.cache_dirty.store(true, Ordering::SeqCst);
        if self
            .saver_running
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            return;
        }
        let store = Arc::clone(self);
        // Dedicated OS thread (never blocks Tokio async worker threads!) with resetting 8s quiet debounce
        // so consecutive inspects never contend with 35 MB OneDrive disk writes!
        std::thread::spawn(move || {
            loop {
                std::thread::sleep(Duration::from_millis(1200));
                if !store.cache_dirty.load(Ordering::SeqCst) {
                    break;
                }
                let idle_ms = now_ms().saturating_sub(store.last_cache_mutation_ms.load(Ordering::SeqCst));
                if idle_ms >= 8_000 {
                    store.flush_cache_now();
                    if !store.cache_dirty.load(Ordering::SeqCst) {
                        break;
                    }
                }
            }
            store.saver_running.store(false, Ordering::SeqCst);
        });
    }

    pub fn flush_cache_now(&self) {
        if !self.cache_dirty.swap(false, Ordering::SeqCst) {
            return;
        }
        self.ensure_cache_loaded();
        // Only acquire write lock briefly if eviction is needed
        let needs_evict = self
            .cache
            .read()
            .unwrap()
            .as_ref()
            .map(|c| c.players.len() > 1500)
            .unwrap_or(false);
        if needs_evict {
            if let Some(c) = self.cache.write().unwrap().as_mut() {
                if c.players.len() > 1500 {
                    let mut keys_ts: Vec<(String, u64)> = c
                        .players
                        .iter()
                        .map(|(k, v)| (k.clone(), v.fetched_at))
                        .collect();
                    keys_ts.sort_by_key(|(_, ts)| *ts);
                    let remove_count = keys_ts.len() - 1500;
                    for (k, _) in keys_ts.into_iter().take(remove_count) {
                        c.players.remove(&k);
                    }
                }
            }
        }

        // Serialize under a shared READ lock so item/player lookups never stall!
        let bytes = {
            let guard = self.cache.read().unwrap();
            let Some(c) = guard.as_ref() else { return };
            serde_json::to_vec(c).ok()
        };
        if let Some(buf) = bytes {
            let _ = fs::create_dir_all(&self.data_dir);
            let final_path = self.data_dir.join("cache.json");
            let tmp_path = self.data_dir.join("cache.json.tmp");
            let wrote_tmp = fs::File::create(&tmp_path)
                .and_then(|f| {
                    use std::io::Write;
                    let mut bw = BufWriter::with_capacity(256 * 1024, f);
                    bw.write_all(&buf)?;
                    bw.flush()
                })
                .is_ok();
            if wrote_tmp {
                if fs::rename(&tmp_path, &final_path).is_err() {
                    let _ = fs::write(&final_path, &buf);
                    let _ = fs::remove_file(&tmp_path);
                }
            } else {
                let _ = fs::write(&final_path, &buf);
            }
        }
    }

    pub fn get_config(&self) -> AppConfig {
        self.config.read().unwrap().clone()
    }

    pub fn update_config<F>(&self, mutate: F) -> AppConfig
    where
        F: FnOnce(&mut AppConfig),
    {
        let mut cfg = self.config.write().unwrap();
        mutate(&mut cfg);
        if let Ok(json) = serde_json::to_string_pretty(&*cfg) {
            let _ = fs::create_dir_all(&self.data_dir);
            let _ = fs::write(self.data_dir.join("config.json"), json);
        }
        cfg.clone()
    }

    pub fn add_history(&self, mut entry: HistoryEntry) {
        entry.inspected_at = now_ms();
        self.update_config(|cfg| {
            cfg.history.retain(|h| {
                !(h.name.eq_ignore_ascii_case(&entry.name)
                    && h.realm.eq_ignore_ascii_case(&entry.realm))
            });
            cfg.history.insert(0, entry);
            cfg.history.truncate(50);
        });
    }

    pub fn add_saved_guild(&self, entry: SavedGuildEntry) {
        if entry.name.trim().is_empty() {
            return;
        }
        self.update_config(|cfg| {
            cfg.saved_guilds.retain(|g| {
                !(g.name.eq_ignore_ascii_case(&entry.name)
                    && g.realm.eq_ignore_ascii_case(&entry.realm))
            });
            cfg.saved_guilds.insert(0, entry);
            cfg.saved_guilds.truncate(20);
        });
    }

    pub fn get_loot_council(&self) -> LootCouncilState {
        {
            let guard = self.loot_council.read().unwrap();
            if let Some(lc) = guard.as_ref() {
                return lc.clone();
            }
        }
        let path = self.data_dir.join("loot-council.json");
        let loaded: LootCouncilState = Self::load_json(&path).unwrap_or_default();
        let mut guard = self.loot_council.write().unwrap();
        *guard = Some(loaded.clone());
        loaded
    }

    pub fn save_loot_council(&self, patch: &serde_json::Value) -> LootCouncilState {
        let mut current = self.get_loot_council();
        if let Some(obj) = patch.as_object() {
            if let Some(q) = obj.get("queues").and_then(|v| v.as_object()) {
                let mut next_q = HashMap::new();
                for (k, v) in q {
                    if let Some(arr) = v.as_array() {
                        next_q.insert(k.clone(), arr.clone());
                    }
                }
                current.queues = next_q;
            }
            if let Some(kl) = obj.get("killLog").and_then(|v| v.as_array()) {
                current.kill_log = kl.iter().take(300).cloned().collect();
            }
            if let Some(pe) = obj.get("plannedEvents").and_then(|v| v.as_array()) {
                current.planned_events = pe.iter().take(200).cloned().collect();
            }
            if let Some(ds) = obj.get("dryStreaks").and_then(|v| v.as_object()) {
                let mut next_ds = HashMap::new();
                for (k, v) in ds {
                    if let Some(n) = v.as_u64() {
                        next_ds.insert(k.clone(), n as u32);
                    }
                }
                current.dry_streaks = next_ds;
            }
            if let Some(td) = obj.get("todos").and_then(|v| v.as_array()) {
                current.todos = td.iter().take(150).cloned().collect();
            }
            if let Some(ci) = obj.get("customItems").and_then(|v| v.as_array()) {
                current.custom_items = ci.iter().take(80).cloned().collect();
            }
            if let Some(rn) = obj.get("rulesNote").and_then(|v| v.as_str()) {
                current.rules_note = rn.chars().take(4000).collect();
            }
        }

        if let Ok(json) = serde_json::to_string_pretty(&current) {
            let _ = fs::create_dir_all(&self.data_dir);
            let _ = fs::write(self.data_dir.join("loot-council.json"), json);
        }
        *self.loot_council.write().unwrap() = Some(current.clone());
        current
    }

    pub fn get_raid_plan(&self) -> RaidPlanState {
        {
            let guard = self.raid_plan.read().unwrap();
            if let Some(rp) = guard.as_ref() {
                return rp.clone();
            }
        }
        let path = self.data_dir.join("raid-plan.json");
        let loaded: RaidPlanState = Self::load_json(&path).unwrap_or_default();
        let mut guard = self.raid_plan.write().unwrap();
        *guard = Some(loaded.clone());
        loaded
    }

    pub fn save_raid_plan(&self, next: RaidPlanState) -> RaidPlanState {
        let mut clean = next;
        clean.title = clean.title.trim().chars().take(60).collect();
        if clean.title.is_empty() {
            clean.title = "ICC 25 HC".to_string();
        }
        clean.size = if clean.size == 10 { 10 } else { 25 };
        if clean.realm.trim().is_empty() {
            clean.realm = self.get_config().default_realm;
        }
        clean.updated_at = now_ms() / 1000;
        let max_grp = if clean.size == 10 { 2 } else { 5 };
        clean.members.truncate(60);
        for m in &mut clean.members {
            m.name = m.name.trim().chars().take(24).collect();
            if m.group > max_grp {
                m.group = 0;
            }
            if !matches!(m.role.as_str(), "tank" | "healer" | "melee" | "ranged") {
                m.role = "melee".to_string();
            }
            m.note = m.note.trim().chars().take(120).collect();
        }
        clean.members.retain(|m| !m.name.is_empty());

        if let Ok(json) = serde_json::to_string_pretty(&clean) {
            let _ = fs::create_dir_all(&self.data_dir);
            let _ = fs::write(self.data_dir.join("raid-plan.json"), json);
        }
        *self.raid_plan.write().unwrap() = Some(clean.clone());
        clean
    }

    pub fn get_guild_index_for_realm(&self, realm: &str) -> Vec<GuildIndexEntry> {
        {
            let guard = self.guild_index.read().unwrap();
            if let Some(idx) = guard.as_ref() {
                return idx.get(realm.trim()).cloned().unwrap_or_default();
            }
        }
        let path = self.data_dir.join("guild-index.json");
        let loaded: HashMap<String, Vec<GuildIndexEntry>> =
            Self::load_json(&path).unwrap_or_default();
        let res = loaded.get(realm.trim()).cloned().unwrap_or_default();
        *self.guild_index.write().unwrap() = Some(loaded);
        res
    }

    pub fn upsert_guild_index(&self, realm: &str, guilds_list: Vec<GuildIndexEntry>) -> Vec<GuildIndexEntry> {
        let _ = self.get_guild_index_for_realm(realm);
        let r_key = if realm.trim().is_empty() {
            "Lordaeron".to_string()
        } else {
            realm.trim().to_string()
        };

        let mut guard = self.guild_index.write().unwrap();
        let idx = guard.get_or_insert_with(HashMap::new);
        let existing = idx.remove(&r_key).unwrap_or_default();
        let mut map: HashMap<String, GuildIndexEntry> = HashMap::new();
        let mut order: Vec<String> = Vec::new();

        for g in existing {
            if !g.name.is_empty() {
                let k = g.name.to_lowercase();
                if !map.contains_key(&k) {
                    order.push(k.clone());
                }
                map.insert(k, g);
            }
        }

        for g in guilds_list {
            if g.name.is_empty() {
                continue;
            }
            let k = g.name.to_lowercase();
            if let Some(prev) = map.get_mut(&k) {
                prev.name = g.name;
                prev.realm = if g.realm.is_empty() { r_key.clone() } else { g.realm };
                if !g.faction.is_empty() {
                    prev.faction = g.faction;
                }
                if !g.leader.is_empty() {
                    prev.leader = g.leader;
                }
                if g.member_count > 0 {
                    prev.member_count = g.member_count;
                }
                if !g.source.is_empty() {
                    prev.source = g.source;
                }
            } else {
                order.push(k.clone());
                map.insert(
                    k,
                    GuildIndexEntry {
                        realm: if g.realm.is_empty() { r_key.clone() } else { g.realm },
                        ..g
                    },
                );
            }
        }

        let merged: Vec<GuildIndexEntry> = order.into_iter().filter_map(|k| map.remove(&k)).collect();
        idx.insert(r_key.clone(), merged.clone());
        if let Ok(json) = serde_json::to_string(&*idx) {
            let _ = fs::create_dir_all(&self.data_dir);
            let _ = fs::write(self.data_dir.join("guild-index.json"), json);
        }
        merged
    }

    fn ensure_guild_notes_loaded(&self) {
        if self.guild_notes.read().unwrap().is_some() {
            return;
        }
        let path = self.data_dir.join("guild-notes.json");
        let loaded: HashMap<String, HashMap<String, String>> =
            Self::load_json(&path).unwrap_or_default();
        *self.guild_notes.write().unwrap() = Some(loaded);
    }

    pub fn get_guild_member_notes_map(&self, realm: &str, guild_name: &str) -> HashMap<String, String> {
        self.ensure_guild_notes_loaded();
        let key = format!(
            "{}:{}",
            if realm.trim().is_empty() { "lordaeron" } else { realm.trim() }.to_lowercase(),
            guild_name.trim().to_lowercase()
        );
        self.guild_notes
            .read()
            .unwrap()
            .as_ref()
            .and_then(|m| m.get(&key).cloned())
            .unwrap_or_default()
    }

    pub fn set_guild_member_note(
        &self,
        realm: &str,
        guild_name: &str,
        player_name: &str,
        note_text: &str,
    ) -> String {
        self.ensure_guild_notes_loaded();
        let g_key = format!(
            "{}:{}",
            if realm.trim().is_empty() { "lordaeron" } else { realm.trim() }.to_lowercase(),
            guild_name.trim().to_lowercase()
        );
        let p_key = player_name.trim().to_lowercase();
        if p_key.is_empty() {
            return String::new();
        }
        let trimmed: String = note_text.trim().chars().take(300).collect();

        let mut guard = self.guild_notes.write().unwrap();
        let all = guard.get_or_insert_with(HashMap::new);
        let entry = all.entry(g_key).or_default();
        if trimmed.is_empty() {
            entry.remove(&p_key);
        } else {
            entry.insert(p_key, trimmed.clone());
        }
        if let Ok(json) = serde_json::to_string_pretty(&*all) {
            let _ = fs::create_dir_all(&self.data_dir);
            let _ = fs::write(self.data_dir.join("guild-notes.json"), json);
        }
        trimmed
    }

    pub fn get_item_base(&self, item_id: u32) -> Option<ItemBaseCache> {
        self.ensure_cache_loaded();
        self.cache
            .read()
            .unwrap()
            .as_ref()?
            .items
            .get(&item_id.to_string())
            .cloned()
    }

    pub fn set_item_base(self: &Arc<Self>, item_id: u32, data: ItemBaseCache) {
        self.ensure_cache_loaded();
        if let Some(c) = self.cache.write().unwrap().as_mut() {
            c.items.insert(item_id.to_string(), data);
        }
        self.schedule_cache_save();
    }

    pub fn get_item_tooltip(&self, key: &str) -> Option<ItemTooltipCache> {
        self.ensure_cache_loaded();
        self.cache
            .read()
            .unwrap()
            .as_ref()?
            .tooltips
            .get(key)
            .cloned()
    }

    pub fn set_item_tooltip(self: &Arc<Self>, key: String, data: ItemTooltipCache) {
        self.ensure_cache_loaded();
        if let Some(c) = self.cache.write().unwrap().as_mut() {
            c.tooltips.insert(key, data);
        }
        self.schedule_cache_save();
    }

    pub fn get_spell(&self, spell_id: u32) -> Option<SpellCacheEntry> {
        self.ensure_cache_loaded();
        self.cache
            .read()
            .unwrap()
            .as_ref()?
            .spells
            .get(&spell_id.to_string())
            .cloned()
    }

    pub fn set_spell(self: &Arc<Self>, spell_id: u32, data: SpellCacheEntry) {
        self.ensure_cache_loaded();
        if let Some(c) = self.cache.write().unwrap().as_mut() {
            c.spells.insert(spell_id.to_string(), data);
        }
        self.schedule_cache_save();
    }

    pub fn get_player(&self, name: &str, realm: &str, max_age_ms: u64) -> Option<CharacterData> {
        self.ensure_cache_loaded();
        let key = format!("{}:{}", realm.trim().to_lowercase(), name.trim().to_lowercase());
        let entry = self
            .cache
            .read()
            .unwrap()
            .as_ref()?
            .players
            .get(&key)
            .cloned()?;
        if max_age_ms > 0 && now_ms().saturating_sub(entry.fetched_at) > max_age_ms {
            return None;
        }
        Some(entry)
    }

    pub fn set_player(self: &Arc<Self>, name: &str, realm: &str, mut data: CharacterData) {
        self.ensure_cache_loaded();
        data.fetched_at = now_ms();
        let key = format!("{}:{}", realm.trim().to_lowercase(), name.trim().to_lowercase());
        if let Some(c) = self.cache.write().unwrap().as_mut() {
            c.players.insert(key, data);
        }
        self.schedule_cache_save();
    }

    pub fn update_player_boss_kills(
        self: &Arc<Self>,
        name: &str,
        realm: &str,
        boss_kills: CharacterBossKills,
    ) -> bool {
        self.ensure_cache_loaded();
        let key = format!("{}:{}", realm.trim().to_lowercase(), name.trim().to_lowercase());
        let mut updated = false;
        if let Some(c) = self.cache.write().unwrap().as_mut() {
            if let Some(p) = c.players.get_mut(&key) {
                p.boss_kills = Some(boss_kills);
                updated = true;
            }
        }
        if updated {
            self.schedule_cache_save();
        }
        updated
    }

    pub fn with_cached_players<F, R>(&self, realm: &str, f: F) -> R
    where
        F: FnOnce(&mut dyn Iterator<Item = &CharacterData>) -> R,
    {
        self.ensure_cache_loaded();
        let prefix = if realm.trim().is_empty() {
            String::new()
        } else {
            format!("{}:", realm.trim().to_lowercase())
        };
        let guard = self.cache.read().unwrap();
        if let Some(c) = guard.as_ref() {
            let mut iter = c
                .players
                .iter()
                .filter(|(k, _)| prefix.is_empty() || k.starts_with(&prefix))
                .map(|(_, v)| v);
            f(&mut iter)
        } else {
            let mut empty = std::iter::empty::<&CharacterData>();
            f(&mut empty)
        }
    }

    pub fn get_all_cached_players(&self, realm: &str) -> Vec<CharacterData> {
        self.with_cached_players(realm, |iter| iter.cloned().collect())
    }

    pub fn get_armory_db_stats(&self, realm: &str, guild_name: &str) -> ArmoryDbStats {
        self.ensure_cache_loaded();
        let target_guild = guild_name.trim().to_lowercase();
        let prefix = if realm.trim().is_empty() {
            String::new()
        } else {
            format!("{}:", realm.trim().to_lowercase())
        };
        let now = now_ms();
        let cutoff_14d = now.saturating_sub(14 * 24 * 60 * 60 * 1000);
        let cache_size_bytes = fs::metadata(self.data_dir.join("cache.json"))
            .map(|m| m.len())
            .unwrap_or(0);

        let guard = self.cache.read().unwrap();
        let Some(c) = guard.as_ref() else {
            return ArmoryDbStats {
                cache_size_bytes,
                ..Default::default()
            };
        };

        let mut total_players = 0usize;
        let mut guild_players = 0usize;
        let mut pug_players = 0usize;
        let mut stale_pugs_14d = 0usize;

        for (k, p) in &c.players {
            if !prefix.is_empty() && !k.starts_with(&prefix) {
                continue;
            }
            total_players += 1;
            let in_guild = !target_guild.is_empty()
                && p.guild.trim().to_lowercase() == target_guild;
            if in_guild {
                guild_players += 1;
            } else {
                pug_players += 1;
                if p.fetched_at == 0 || p.fetched_at < cutoff_14d {
                    stale_pugs_14d += 1;
                }
            }
        }

        ArmoryDbStats {
            total_players,
            guild_players,
            pug_players,
            stale_pugs_14d,
            items_count: c.items.len(),
            spells_count: c.spells.len(),
            cache_size_bytes,
        }
    }

    pub fn cleanup_armory_db(
        self: &Arc<Self>,
        mode: &str,
        realm: &str,
        guild_name: &str,
    ) -> (usize, ArmoryDbStats) {
        self.ensure_cache_loaded();
        let target_guild = guild_name.trim().to_lowercase();
        let prefix = if realm.trim().is_empty() {
            String::new()
        } else {
            format!("{}:", realm.trim().to_lowercase())
        };
        let plan_names: std::collections::HashSet<String> = self
            .get_raid_plan()
            .members
            .into_iter()
            .map(|m| m.name.to_lowercase())
            .collect();

        let now = now_ms();
        let cutoff_14d = now.saturating_sub(14 * 24 * 60 * 60 * 1000);
        let cutoff_30d = now.saturating_sub(30 * 24 * 60 * 60 * 1000);

        let removed = {
            let mut guard = self.cache.write().unwrap();
            let Some(c) = guard.as_mut() else {
                return (0, self.get_armory_db_stats(realm, guild_name));
            };
            let before = c.players.len();
            c.players.retain(|k, p| {
                if !prefix.is_empty() && !k.starts_with(&prefix) {
                    return true;
                }
                if plan_names.contains(&p.name.to_lowercase()) {
                    return true;
                }
                let in_guild = !target_guild.is_empty()
                    && p.guild.trim().to_lowercase() == target_guild;
                match mode {
                    "old_pugs" => in_guild || (p.fetched_at > 0 && p.fetched_at >= cutoff_14d),
                    "pugs_only" => in_guild,
                    "stale_30d" => p.fetched_at > 0 && p.fetched_at >= cutoff_30d,
                    "all_players" => false,
                    _ => true,
                }
            });
            before.saturating_sub(c.players.len())
        };

        if removed > 0 {
            self.cache_dirty.store(true, Ordering::SeqCst);
            self.flush_cache_now();
        }
        (removed, self.get_armory_db_stats(realm, guild_name))
    }
}
