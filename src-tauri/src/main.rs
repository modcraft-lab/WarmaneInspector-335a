#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod addon_sync;
mod armory;
mod audit;
mod gearscore;
mod loot_council;
mod paths;
mod store;
mod trigram;
mod win32_bridge;
mod wotlk_raids;
#[cfg(test)]
mod tests;

use addon_sync::{
    install_bundled_addon, is_valid_wow_dir, list_saved_variables_files,
    read_wow_guild_saved_roster, sync_bundled_addon_files_if_installed, write_addon_sync_db,
    SyncDbResult,
};
use armory::{
    build_roster_enrichment, enrich_character_raids, fetch_item_tooltip_by_id, fetch_spell_tooltip,
    summarize_cached_player_gear, BossFightDetailsResponse, CharacterRaidsEnrichment,
    GuildBossFightsResponse, GuildResponse, ItemTooltipResponse, PlayerSearchHit,
};
use loot_council::LOOT_COUNCIL_ITEMS;
use paths::{get_all_wow_paths, get_data_dir, get_webview_profile_dir, is_packaged_runtime, rlog};
use regex::Regex;
use serde::Serialize;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, SystemTime};
use store::{
    AppConfig, ArmoryDbStats, CharacterData, GuildIndexEntry, LootCouncilState, RaidPlanState,
    SpellCacheEntry, Store,
};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::webview::Color;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

struct AppState {
    store: Arc<Store>,
    is_quitting: Arc<AtomicBool>,
    temp_topmost_active: Arc<AtomicBool>,
    batch_scanning: Arc<AtomicBool>,
    last_clipboard_text: Arc<Mutex<String>>,
    chat_log_reset: Arc<AtomicBool>,
}

fn get_window_hwnd(win: &WebviewWindow) -> isize {
    win.hwnd().map(|h| h.0 as isize).unwrap_or(0)
}

fn bring_to_front_over_game(app: &AppHandle) {
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    let state = app.state::<AppState>();
    let keep_topmost = state.store.get_config().always_on_top;
    let _ = win.unminimize();
    state.temp_topmost_active.store(!keep_topmost, Ordering::SeqCst);
    let _ = win.set_always_on_top(true);
    let _ = win.set_visible_on_all_workspaces(true);
    let _ = win.show();

    let hwnd = get_window_hwnd(&win);
    if hwnd != 0 {
        win32_bridge::force_foreground(hwnd, keep_topmost);
    }
    let _ = win.set_focus();
    if !keep_topmost {
        let _ = win.set_always_on_top(false);
        if hwnd != 0 {
            win32_bridge::set_window_topmost(hwnd, false);
        }
        state.temp_topmost_active.store(false, Ordering::SeqCst);
    }

    let app_clone = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(85)).await;
        if let Some(w2) = app_clone.get_webview_window("main") {
            if w2.is_visible().unwrap_or(false) {
                let keep_aot = app_clone.state::<AppState>().store.get_config().always_on_top;
                let h2 = get_window_hwnd(&w2);
                if h2 != 0 && !win32_bridge::is_our_process_foreground() {
                    win32_bridge::force_foreground(h2, keep_aot);
                }
                if !keep_aot {
                    let _ = w2.set_always_on_top(false);
                    if h2 != 0 {
                        win32_bridge::set_window_topmost(h2, false);
                    }
                    app_clone
                        .state::<AppState>()
                        .temp_topmost_active
                        .store(false, Ordering::SeqCst);
                }
            }
        }
    });
}

fn sync_all_wow_clients(
    store: &Arc<Store>,
    guild_data: Option<&serde_json::Value>,
    realm: &str,
) -> Option<SyncDbResult> {
    let cfg = store.get_config();
    let mut last_res = None;
    for wp in get_all_wow_paths(&cfg.wow_path) {
        if let Ok(res) = write_addon_sync_db(store, &wp, guild_data, realm) {
            last_res = Some(res);
        }
    }
    last_res
}

fn register_hotkey(app: &AppHandle, accelerator: &str) {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let trimmed = accelerator.trim();
    if trimmed.is_empty() {
        return;
    }
    let app_c = app.clone();
    let _ = gs.on_shortcut(trimmed, move |_app, _shortcut, event| {
        if event.state != ShortcutState::Pressed {
            return;
        }
        if let Some(win) = app_c.get_webview_window("main") {
            let vis = win.is_visible().unwrap_or(false);
            let foc = win.is_focused().unwrap_or(false);
            if vis && foc {
                let _ = win.hide();
            } else {
                bring_to_front_over_game(&app_c);
            }
        }
    });
}

// =============================================================================
// Background Watchers (Pixel Beacon, WoWChatLog, Clipboard, SavedVariables)
// =============================================================================

static WI_CLIP_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^WI:([^:\s]+)(?::([^:\s]+))?$").unwrap());
static ARMORY_CHAR_URL_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)armory\.warmane\.com/character/([^/?#]+)/([^/?#]+)").unwrap()
});
static SINGLE_WORD_NAME_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^[A-Za-zÀ-ÖØ-öø-ÿ]{2,12}$").unwrap());
static CHAT_WI_RE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)!WI:([^:\s|]+)(?::([^:\s|]+))?").unwrap());
static CHAT_WHISPER_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)^\d+/\d+\s+(\d+:\d+:\d+)\.\d+\s+([^\s:]+)\s+(?:whispers|шепчет):\s*(.+)$")
        .unwrap()
});

#[derive(Clone, Serialize)]
struct InspectTriggerPayload {
    name: String,
    realm: String,
    source: String,
}

#[derive(Clone, Serialize)]
struct WhisperPayload {
    time: String,
    name: String,
    message: String,
    realm: String,
}

pub(crate) fn is_wow_raid_export_clipboard(text: &str) -> bool {
    let trimmed = text.trim();
    trimmed.starts_with("WIRAID;") && trimmed.len() <= 8192 && trimmed.matches(';').count() >= 4
}

fn parse_clipboard_trigger(text: &str, cfg: &AppConfig) -> Option<InspectTriggerPayload> {
    let trimmed = text.trim();
    if trimmed.is_empty() || trimmed.len() > 180 {
        return None;
    }
    let def_realm = if cfg.default_realm.is_empty() {
        "Lordaeron".to_string()
    } else {
        cfg.default_realm.clone()
    };

    if let Some(cap) = WI_CLIP_RE.captures(trimmed) {
        return Some(InspectTriggerPayload {
            name: cap[1].to_string(),
            realm: cap
                .get(2)
                .map(|m| m.as_str().to_string())
                .unwrap_or(def_realm),
            source: "addon".into(),
        });
    }

    if let Some(cap) = ARMORY_CHAR_URL_RE.captures(trimmed) {
        let name = urlencoding::decode(&cap[1])
            .map(|s| s.into_owned())
            .unwrap_or_else(|_| cap[1].to_string());
        let realm = urlencoding::decode(&cap[2])
            .map(|s| s.into_owned())
            .unwrap_or_else(|_| cap[2].to_string());
        return Some(InspectTriggerPayload {
            name,
            realm,
            source: "url".into(),
        });
    }

    if cfg.watch_any_name && SINGLE_WORD_NAME_RE.is_match(trimmed) {
        return Some(InspectTriggerPayload {
            name: trimmed.to_string(),
            realm: def_realm,
            source: "clipboard".into(),
        });
    }
    None
}

fn start_background_watchers(app: AppHandle) {
    // 1. RGB Pixel Beacon Scanner (140ms, edge-triggered so frozen unfocused WoW frames never re-fire!)
    {
        let app_beacon = app.clone();
        std::thread::spawn(move || {
            let mut pixel_buf = vec![0u8; 1200 * 24 * 4];
            let mut active_key: Option<String> = None;
            let mut miss_streak: u32 = 0;
            let mut last_emit_key = String::new();
            let mut last_emit_at = 0u64;

            let get_origins = |a: &AppHandle| -> Vec<(i32, i32)> {
                if let Ok(mons) = a.available_monitors() {
                    let v: Vec<(i32, i32)> = mons
                        .into_iter()
                        .map(|m| {
                            let pos = m.position();
                            (pos.x, pos.y)
                        })
                        .collect();
                    if !v.is_empty() {
                        return v;
                    }
                }
                vec![(0, 0)]
            };

            rlog(&format!(
                "Pixel Beacon active. WoW hwnds={}, displays={:?}",
                win32_bridge::find_wow_windows().len(),
                get_origins(&app_beacon)
            ));

            loop {
                std::thread::sleep(Duration::from_millis(100));
                if app_beacon.state::<AppState>().is_quitting.load(Ordering::Relaxed) {
                    break;
                }
                let origins = get_origins(&app_beacon);
                let Some(hit) = win32_bridge::scan_wow_windows(&origins, &mut pixel_buf) else {
                    miss_streak = miss_streak.saturating_add(1);
                    if miss_streak >= 1 {
                        active_key = None;
                    }
                    continue;
                };
                miss_streak = 0;

                let key = format!("{}:{}", hit.name.to_lowercase(), hit.realm.to_lowercase());
                // Ignore the same beacon strip continuously sitting on a frozen unfocused WoW frame!
                if active_key.as_deref() == Some(key.as_str()) {
                    continue;
                }
                let now = store::now_ms();
                if key == last_emit_key && now.saturating_sub(last_emit_at) < 1200 {
                    active_key = Some(key);
                    continue;
                }
                active_key = Some(key.clone());
                last_emit_key = key;
                last_emit_at = now;

                rlog(&format!(
                    "Pixel Beacon HIT at ({},{}): {} ({})",
                    hit.origin_x, hit.origin_y, hit.name, hit.realm
                ));
                bring_to_front_over_game(&app_beacon);
                let _ = app_beacon.emit(
                    "clipboard-inspect",
                    InspectTriggerPayload {
                        name: hit.name,
                        realm: hit.realm,
                        source: "wow-live".into(),
                    },
                );
            }
        });
    }

    // 2. WoWChatLog.txt Watcher (220ms)
    {
        let app_chat = app.clone();
        std::thread::spawn(move || {
            let mut offsets: HashMap<PathBuf, u64> = HashMap::new();
            let seed_offsets = |wow_path: &str, map: &mut HashMap<PathBuf, u64>| {
                map.clear();
                for wp in get_all_wow_paths(wow_path) {
                    let lp = wp.join("Logs").join("WoWChatLog.txt");
                    if let Ok(meta) = fs::metadata(&lp) {
                        map.insert(lp, meta.len());
                    }
                }
            };

            let st = app_chat.state::<AppState>();
            seed_offsets(&st.store.get_config().wow_path, &mut offsets);

            let mut last_trigger_key = String::new();
            let mut last_trigger_at = 0u64;
            let mut buf = vec![0u8; 65536];

            loop {
                std::thread::sleep(Duration::from_millis(220));
                let st = app_chat.state::<AppState>();
                if st.is_quitting.load(Ordering::Relaxed) {
                    break;
                }
                let cfg = st.store.get_config();
                if st.chat_log_reset.swap(false, Ordering::SeqCst) {
                    seed_offsets(&cfg.wow_path, &mut offsets);
                }

                for wp in get_all_wow_paths(&cfg.wow_path) {
                    let lp = wp.join("Logs").join("WoWChatLog.txt");
                    let Ok(mut file) = File::open(&lp) else {
                        continue;
                    };
                    let Ok(meta) = file.metadata() else {
                        continue;
                    };
                    let file_len = meta.len();
                    let mut offset = offsets.get(&lp).copied().unwrap_or(0);
                    if file_len < offset {
                        offset = 0;
                    }
                    if file_len == offset {
                        continue;
                    }

                    if file.seek(SeekFrom::Start(offset)).is_err() {
                        continue;
                    }
                    let to_read = ((file_len - offset) as usize).min(buf.len());
                    let Ok(read_n) = file.read(&mut buf[..to_read]) else {
                        continue;
                    };
                    if read_n == 0 {
                        continue;
                    }
                    offsets.insert(lp.clone(), offset + (read_n as u64));

                    let chunk = String::from_utf8_lossy(&buf[..read_n]);
                    let def_realm = if cfg.default_realm.is_empty() {
                        "Lordaeron".to_string()
                    } else {
                        cfg.default_realm.clone()
                    };

                    for line in chunk.lines().map(str::trim).filter(|l| !l.is_empty()) {
                        if let Some(cap) = CHAT_WI_RE.captures(line) {
                            let char_name = cap[1].trim().to_string();
                            let realm = cap
                                .get(2)
                                .map(|m| m.as_str().trim().to_string())
                                .filter(|s| !s.is_empty())
                                .unwrap_or_else(|| def_realm.clone());
                            let dedup =
                                format!("{}:{}", char_name.to_lowercase(), realm.to_lowercase());
                            let now = store::now_ms();
                            if dedup != last_trigger_key || now.saturating_sub(last_trigger_at) > 1200
                            {
                                last_trigger_key = dedup;
                                last_trigger_at = now;
                                rlog(&format!(
                                    "Triggered !WI inspect from {}: {} ({})",
                                    lp.display(),
                                    char_name,
                                    realm
                                ));
                                bring_to_front_over_game(&app_chat);
                                let _ = app_chat.emit(
                                    "clipboard-inspect",
                                    InspectTriggerPayload {
                                        name: char_name,
                                        realm,
                                        source: "wow-live".into(),
                                    },
                                );
                            }
                            continue;
                        }

                        if let Some(wcap) = CHAT_WHISPER_RE.captures(line) {
                            let sender = wcap[2].trim().to_string();
                            let message = wcap[3].trim().to_string();
                            if !sender.is_empty() && !message.starts_with("!WI:") {
                                let _ = app_chat.emit(
                                    "wow-whisper",
                                    WhisperPayload {
                                        time: wcap[1].to_string(),
                                        name: sender,
                                        message,
                                        realm: def_realm.clone(),
                                    },
                                );
                            }
                        }
                    }
                }
            }
        });
    }

    // 3. Clipboard Watcher (400ms)
    {
        let app_clip = app.clone();
        std::thread::spawn(move || {
            let mut cb = arboard::Clipboard::new().ok();
            if let Some(c) = cb.as_mut() {
                if let Ok(initial) = c.get_text() {
                    if let Ok(mut guard) = app_clip.state::<AppState>().last_clipboard_text.lock() {
                        *guard = initial;
                    }
                }
            }

            loop {
                std::thread::sleep(Duration::from_millis(400));
                let st = app_clip.state::<AppState>();
                if st.is_quitting.load(Ordering::Relaxed) {
                    break;
                }
                let cfg = st.store.get_config();
                if !cfg.watch_clipboard {
                    continue;
                }
                if cb.is_none() {
                    cb = arboard::Clipboard::new().ok();
                }
                let Some(c) = cb.as_mut() else {
                    continue;
                };
                let Ok(current) = c.get_text() else {
                    continue;
                };

                let changed = {
                    let Ok(mut last) = st.last_clipboard_text.lock() else {
                        continue;
                    };
                    if *last == current {
                        false
                    } else {
                        *last = current.clone();
                        true
                    }
                };

                if changed {
                    let trimmed = current.trim();
                    if is_wow_raid_export_clipboard(trimmed) {
                        rlog(&format!(
                            "Clipboard WIRAID roster export detected ({} bytes)",
                            trimmed.len()
                        ));
                        bring_to_front_over_game(&app_clip);
                        let _ = app_clip.emit("clipboard-raid-import", trimmed.to_string());
                    } else if let Some(trigger) = parse_clipboard_trigger(&current, &cfg) {
                        rlog(&format!(
                            "Clipboard trigger ({}): {} ({})",
                            trigger.source, trigger.name, trigger.realm
                        ));
                        bring_to_front_over_game(&app_clip);
                        let _ = app_clip.emit("clipboard-inspect", trigger);
                    }
                }
            }
        });
    }

    // 4. SavedVariables Watcher (2000ms)
    {
        let app_sv = app.clone();
        std::thread::spawn(move || {
            let mut mtimes: HashMap<PathBuf, SystemTime> = HashMap::new();
            let init_wp = app_sv.state::<AppState>().store.get_config().wow_path;
            for f in list_saved_variables_files(&get_all_wow_paths(&init_wp)) {
                if let Ok(mt) = fs::metadata(&f).and_then(|m| m.modified()) {
                    mtimes.insert(f, mt);
                }
            }

            loop {
                std::thread::sleep(Duration::from_millis(2000));
                let st = app_sv.state::<AppState>();
                if st.is_quitting.load(Ordering::Relaxed) {
                    break;
                }
                let cfg = st.store.get_config();
                let mut changed = false;
                for f in list_saved_variables_files(&get_all_wow_paths(&cfg.wow_path)) {
                    let Ok(mt) = fs::metadata(&f).and_then(|m| m.modified()) else {
                        continue;
                    };
                    match mtimes.get(&f) {
                        None => {
                            mtimes.insert(f, mt);
                            changed = true;
                        }
                        Some(&prev) if mt > prev => {
                            mtimes.insert(f, mt);
                            changed = true;
                        }
                        _ => {}
                    }
                }
                if changed {
                    rlog("Detected updated WarmaneInspector SavedVariables from WoW client");
                    let _ = app_sv.emit("wow-guild-notes-updated", ());
                }
            }
        });
    }
}

// =============================================================================
// IPC Commands (100% parity with Electron preload.js / main.js)
// =============================================================================

#[tauri::command]
fn get_config(state: State<'_, AppState>) -> AppConfig {
    state.store.get_config()
}

#[tauri::command]
fn save_config(
    app: AppHandle,
    state: State<'_, AppState>,
    patch: serde_json::Value,
) -> AppConfig {
    let Some(obj) = patch.as_object() else {
        return state.store.get_config();
    };

    let mut apply_aot: Option<bool> = None;
    let mut apply_opacity: Option<f64> = None;
    let mut apply_hotkey: Option<String> = None;
    let mut apply_wow_path = false;
    let mut apply_autostart: Option<bool> = None;

    let updated = state.store.update_config(|cfg| {
        if let Some(v) = obj.get("defaultRealm").and_then(|v| v.as_str()) {
            let t = v.trim();
            if t.len() <= 32 {
                cfg.default_realm = t.to_string();
            }
        }
        if let Some(v) = obj.get("defaultGuild").and_then(|v| v.as_str()) {
            let t = v.trim();
            if t.len() <= 64 {
                cfg.default_guild = t.to_string();
            }
        }
        if let Some(v) = obj.get("wowPath").and_then(|v| v.as_str()) {
            let t = v.trim();
            if t.len() <= 260 {
                cfg.wow_path = t.to_string();
                apply_wow_path = true;
            }
        }
        if let Some(v) = obj.get("hotkey").and_then(|v| v.as_str()) {
            let t = v.trim();
            if t.len() <= 40 {
                cfg.hotkey = t.to_string();
                apply_hotkey = Some(cfg.hotkey.clone());
            }
        }
        if let Some(v) = obj.get("watchClipboard").and_then(|v| v.as_bool()) {
            cfg.watch_clipboard = v;
        }
        if let Some(v) = obj.get("watchAnyName").and_then(|v| v.as_bool()) {
            cfg.watch_any_name = v;
        }
        if let Some(v) = obj.get("alwaysOnTop").and_then(|v| v.as_bool()) {
            cfg.always_on_top = v;
            apply_aot = Some(v);
        }
        if let Some(v) = obj.get("startWithWindows").and_then(|v| v.as_bool()) {
            cfg.start_with_windows = v;
            apply_autostart = Some(v);
        }
        if let Some(v) = obj.get("syncGuildOnly").and_then(|v| v.as_bool()) {
            cfg.sync_guild_only = v;
        }
        if let Some(v) = obj.get("syncMaxAgeDays").and_then(|v| v.as_u64()) {
            cfg.sync_max_age_days = (v as u32).min(365);
        }
        if let Some(v) = obj.get("closeAction").and_then(|v| v.as_str()) {
            if matches!(v, "ask" | "tray" | "quit") {
                cfg.close_action = v.to_string();
            }
        }
        if let Some(v) = obj.get("opacity").and_then(|v| v.as_f64()) {
            if v.is_finite() {
                let clamped = v.clamp(0.45, 1.0);
                cfg.opacity = clamped;
                apply_opacity = Some(clamped);
            }
        }
    });

    if let Some(win) = app.get_webview_window("main") {
        let hwnd = get_window_hwnd(&win);
        if let Some(aot) = apply_aot {
            state.temp_topmost_active.store(false, Ordering::SeqCst);
            let _ = win.set_always_on_top(aot);
            win32_bridge::set_window_topmost(hwnd, aot);
        }
        if let Some(op) = apply_opacity {
            win32_bridge::set_window_opacity(hwnd, op);
        }
    }
    if let Some(hk) = apply_hotkey {
        register_hotkey(&app, &hk);
    }
    if apply_wow_path {
        state.chat_log_reset.store(true, Ordering::SeqCst);
    }
    if let Some(auto) = apply_autostart {
        if is_packaged_runtime() {
            win32_bridge::apply_auto_start_setting(auto);
        }
    }

    updated
}

#[tauri::command]
fn clear_history(state: State<'_, AppState>) -> AppConfig {
    state.store.update_config(|cfg| cfg.history.clear())
}

#[tauri::command]
fn remove_history_item(
    state: State<'_, AppState>,
    name: String,
    realm: String,
) -> AppConfig {
    state.store.update_config(|cfg| {
        cfg.history.retain(|h| {
            !(h.name.eq_ignore_ascii_case(&name) && h.realm.eq_ignore_ascii_case(&realm))
        });
    })
}

#[tauri::command]
async fn inspect_character(
    state: State<'_, AppState>,
    name: String,
    realm: Option<String>,
    force: bool,
    skip_history: bool,
) -> Result<CharacterData, String> {
    let target_realm = realm
        .filter(|r| !r.trim().is_empty())
        .unwrap_or_else(|| state.store.get_config().default_realm);

    let t0 = std::time::Instant::now();
    let res = armory::inspect_character(
        &state.store,
        &name,
        &target_realm,
        force,
        skip_history,
        false,
    )
    .await;

    match res {
        Ok(data) => {
            rlog(&format!(
                "Inspect OK: {} ({}) -> {} GS in {}ms [cache={}]",
                data.name,
                data.realm,
                data.gear_score,
                t0.elapsed().as_millis(),
                data.from_cache
            ));

            // SyncDB.lua update runs in background so inspect UI appears immediately
            let store_c = Arc::clone(&state.store);
            let r_c = data.realm.clone();
            tokio::task::spawn_blocking(move || {
                let _ = sync_all_wow_clients(&store_c, None, &r_c);
            });

            Ok(data)
        }
        Err(err) => {
            rlog(&format!(
                "Inspect ERR: {} ({}) in {}ms -> {}",
                name,
                target_realm,
                t0.elapsed().as_millis(),
                err
            ));
            Err(err)
        }
    }
}

#[tauri::command]
async fn enrich_character_raids_cmd(
    state: State<'_, AppState>,
    name: String,
    realm: Option<String>,
) -> Result<CharacterRaidsEnrichment, String> {
    let target_realm = realm
        .filter(|r| !r.trim().is_empty())
        .unwrap_or_else(|| state.store.get_config().default_realm);
    enrich_character_raids(&state.store, &name, &target_realm).await
}

#[tauri::command]
async fn fetch_guild(
    state: State<'_, AppState>,
    guild_name: Option<String>,
    realm: Option<String>,
) -> Result<GuildResponse, String> {
    let cfg = state.store.get_config();
    let g_name = guild_name
        .filter(|g| !g.trim().is_empty())
        .unwrap_or(cfg.default_guild);
    let r_name = realm
        .filter(|r| !r.trim().is_empty())
        .unwrap_or(cfg.default_realm);
    armory::fetch_guild(&state.store, &g_name, &r_name).await
}

#[tauri::command]
async fn fetch_guild_boss_fights(
    state: State<'_, AppState>,
    guild_name: Option<String>,
    realm: Option<String>,
    force: bool,
) -> Result<GuildBossFightsResponse, String> {
    let cfg = state.store.get_config();
    let g_name = guild_name
        .filter(|g| !g.trim().is_empty())
        .unwrap_or(cfg.default_guild);
    let r_name = realm
        .filter(|r| !r.trim().is_empty())
        .unwrap_or(cfg.default_realm);
    armory::fetch_guild_boss_fights(&g_name, &r_name, force).await
}

#[tauri::command]
async fn fetch_boss_fight_details(
    state: State<'_, AppState>,
    fight_id: String,
    realm: Option<String>,
) -> Result<BossFightDetailsResponse, String> {
    let cfg = state.store.get_config();
    let r_name = realm
        .filter(|r| !r.trim().is_empty())
        .unwrap_or(cfg.default_realm);
    armory::fetch_boss_fight_details(&state.store, &fight_id, &r_name).await
}

#[tauri::command]
fn save_guild_note(
    state: State<'_, AppState>,
    realm: Option<String>,
    guild_name: Option<String>,
    player_name: String,
    note: String,
) -> serde_json::Value {
    let cfg = state.store.get_config();
    let r = realm.filter(|s| !s.is_empty()).unwrap_or(cfg.default_realm);
    let g = guild_name
        .filter(|s| !s.is_empty())
        .unwrap_or(cfg.default_guild);
    let saved = state.store.set_guild_member_note(&r, &g, &player_name, &note);
    serde_json::json!({ "ok": true, "note": saved })
}

#[tauri::command]
fn get_wow_guild_notes(
    state: State<'_, AppState>,
    guild_name: Option<String>,
    realm: Option<String>,
) -> serde_json::Value {
    let cfg = state.store.get_config();
    let g = guild_name
        .filter(|s| !s.is_empty())
        .unwrap_or(cfg.default_guild);
    let r = realm.filter(|s| !s.is_empty()).unwrap_or(cfg.default_realm);
    let wow_paths = get_all_wow_paths(&cfg.wow_path);
    let wow_roster = read_wow_guild_saved_roster(&wow_paths, &g, &r);
    let local_notes = state.store.get_guild_member_notes_map(&r, &g);

    serde_json::json!({
        "updatedAt": wow_roster.as_ref().map(|w| w.updated_at).unwrap_or(0),
        "wowMembers": wow_roster.map(|w| w.members).unwrap_or_default(),
        "localNotes": local_notes,
    })
}

#[tauri::command]
async fn search_guilds(
    state: State<'_, AppState>,
    query: String,
    realm: Option<String>,
    live: bool,
) -> Result<Vec<GuildIndexEntry>, String> {
    let r = realm
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| state.store.get_config().default_realm);
    Ok(armory::search_guilds(&state.store, &query, &r, live).await)
}

#[tauri::command]
async fn index_realm_guilds(
    state: State<'_, AppState>,
    realm: Option<String>,
    force: bool,
) -> Result<serde_json::Value, String> {
    let r = realm
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| state.store.get_config().default_realm);
    let list = armory::index_realm_guilds(&state.store, &r, force).await;
    Ok(serde_json::json!({ "count": list.len(), "realm": r }))
}

#[tauri::command]
async fn search_players(
    state: State<'_, AppState>,
    query: String,
    realm: Option<String>,
    roster: Vec<serde_json::Value>,
    live: bool,
) -> Result<Vec<PlayerSearchHit>, String> {
    let r = realm
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| state.store.get_config().default_realm);
    Ok(armory::search_players(&state.store, &query, &r, &roster, live).await)
}

#[tauri::command]
async fn fetch_spell(
    state: State<'_, AppState>,
    spell_id: u32,
) -> Result<Option<SpellCacheEntry>, String> {
    Ok(fetch_spell_tooltip(&state.store, spell_id).await)
}

#[tauri::command]
async fn fetch_item_tooltip(
    state: State<'_, AppState>,
    item_id: u32,
) -> Result<Option<ItemTooltipResponse>, String> {
    Ok(fetch_item_tooltip_by_id(&state.store, item_id).await)
}

#[tauri::command]
fn get_loot_council(state: State<'_, AppState>) -> serde_json::Value {
    serde_json::json!({
        "state": state.store.get_loot_council(),
        "catalog": &*LOOT_COUNCIL_ITEMS,
    })
}

#[tauri::command]
fn save_loot_council(
    state: State<'_, AppState>,
    patch: serde_json::Value,
) -> LootCouncilState {
    state.store.save_loot_council(&patch)
}

#[tauri::command]
fn get_raid_plan(state: State<'_, AppState>) -> RaidPlanState {
    state.store.get_raid_plan()
}

#[tauri::command]
fn save_raid_plan(state: State<'_, AppState>, plan: RaidPlanState) -> RaidPlanState {
    state.store.save_raid_plan(plan)
}

#[tauri::command]
fn get_armory_db_stats(
    state: State<'_, AppState>,
    realm: Option<String>,
    guild_name: Option<String>,
) -> ArmoryDbStats {
    let cfg = state.store.get_config();
    let r = realm
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(cfg.default_realm);
    let g = guild_name
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(cfg.default_guild);
    state.store.get_armory_db_stats(&r, &g)
}

#[tauri::command]
async fn cleanup_armory_db(
    state: State<'_, AppState>,
    mode: String,
    realm: Option<String>,
    guild_name: Option<String>,
) -> Result<serde_json::Value, String> {
    let cfg = state.store.get_config();
    let r = realm
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(cfg.default_realm);
    let g = guild_name
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(cfg.default_guild);
    let store_c = Arc::clone(&state.store);
    let r_c = r.clone();
    let (removed, stats) = tokio::task::spawn_blocking(move || {
        let res = store_c.cleanup_armory_db(&mode, &r_c, &g);
        let _ = sync_all_wow_clients(&store_c, None, &r_c);
        res
    })
    .await
    .map_err(|e| e.to_string())?;

    Ok(serde_json::json!({
        "removed": removed,
        "stats": stats,
    }))
}

#[tauri::command]
fn get_cached_players_summary(
    state: State<'_, AppState>,
    realm: Option<String>,
) -> serde_json::Value {
    let target_realm = realm
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| state.store.get_config().default_realm);

    let mut out = serde_json::Map::new();
    state.store.with_cached_players(&target_realm, |cached_iter| {
        for p in cached_iter {
            if p.name.is_empty() {
                continue;
            }
            let active_spec = p
                .talent_specs
                .iter()
                .find(|s| s.active)
                .or_else(|| p.talent_specs.first());
            let spec = active_spec
                .map(|s| s.name.clone())
                .filter(|s| !s.is_empty())
                .or_else(|| p.talents_summary.first().map(|t| t.tree.clone()))
                .unwrap_or_default();
            let talent_split = active_spec
                .filter(|s| !s.trees.is_empty())
                .map(|s| {
                    s.trees
                        .iter()
                        .map(|t| t.points.to_string())
                        .collect::<Vec<_>>()
                        .join("/")
                })
                .or_else(|| {
                    p.talents_summary.first().map(|t| {
                        t.points
                            .iter()
                            .map(|pt| pt.to_string())
                            .collect::<Vec<_>>()
                            .join("/")
                    })
                })
                .unwrap_or_default();
            let spec_icon = active_spec
                .map(|s| s.icon.clone())
                .unwrap_or_default();
            let role = crate::armory::infer_character_role(p);
            let utilities = crate::armory::extract_character_utilities(p);

            out.insert(
                p.name.to_lowercase(),
                serde_json::json!({
                    "name": p.name,
                    "class": p.class_name,
                    "classColor": p.class_color,
                    "classIcon": p.class_icon,
                    "gs": p.gear_score,
                    "spec": spec,
                    "specIcon": spec_icon,
                    "talentSplit": talent_split,
                    "role": if role == "unknown" { "" } else { role },
                    "pvpCount": p.audit.summary.pvp_items,
                    "auditGrade": p.audit.grade,
                    "utilities": utilities,
                    "equip": summarize_cached_player_gear(p),
                }),
            );
        }
    });
    serde_json::Value::Object(out)
}

#[tauri::command]
async fn sync_addon_db(
    state: State<'_, AppState>,
    guild_data: Option<serde_json::Value>,
    realm: Option<String>,
) -> Result<SyncDbResult, String> {
    let target_realm = realm
        .filter(|r| !r.trim().is_empty())
        .unwrap_or_else(|| state.store.get_config().default_realm);
    let store_c = Arc::clone(&state.store);
    tokio::task::spawn_blocking(move || {
        sync_all_wow_clients(&store_c, guild_data.as_ref(), &target_realm)
            .ok_or_else(|| "Не вказано коректний шлях до теки World of Warcraft".to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn select_wow_folder(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<serde_json::Value, String> {
    let cur_path = state.store.get_config().wow_path;
    let picked = tokio::task::spawn_blocking(move || {
        let mut builder = app
            .dialog()
            .file()
            .set_title("Оберіть папку World of Warcraft 3.3.5a");
        if !cur_path.is_empty() && PathBuf::from(&cur_path).exists() {
            builder = builder.set_directory(PathBuf::from(&cur_path));
        }
        builder.blocking_pick_folder()
    })
    .await
    .map_err(|e| e.to_string())?;

    let Some(folder) = picked.and_then(|f| f.into_path().ok()) else {
        return Ok(serde_json::json!({ "canceled": true }));
    };

    let chosen = folder.to_string_lossy().to_string();
    let valid = is_valid_wow_dir(&chosen);
    if valid {
        state.store.update_config(|cfg| cfg.wow_path = chosen.clone());
        state.chat_log_reset.store(true, Ordering::SeqCst);
    }
    Ok(serde_json::json!({
        "canceled": false,
        "wowPath": chosen,
        "valid": valid,
    }))
}

#[tauri::command]
async fn install_wow_addon(
    app: AppHandle,
    state: State<'_, AppState>,
    wow_path: String,
    guild_data: Option<serde_json::Value>,
    realm: Option<String>,
) -> Result<serde_json::Value, String> {
    let mut targets: Vec<PathBuf> = Vec::new();
    let mut selected_new_path: Option<String> = None;

    if !wow_path.trim().is_empty() && is_valid_wow_dir(wow_path.trim()) {
        targets.push(PathBuf::from(wow_path.trim()));
    } else {
        for p in get_all_wow_paths(&state.store.get_config().wow_path) {
            if is_valid_wow_dir(&p.to_string_lossy()) {
                targets.push(p);
            }
        }
    }

    if targets.is_empty() {
        let app_c = app.clone();
        let picked = tokio::task::spawn_blocking(move || {
            app_c
                .dialog()
                .file()
                .set_title("Оберіть папку World of Warcraft 3.3.5a для встановлення аддона")
                .blocking_pick_folder()
        })
        .await
        .map_err(|e| e.to_string())?;

        let Some(folder) = picked.and_then(|f| f.into_path().ok()) else {
            return Ok(serde_json::json!({ "canceled": true }));
        };
        let chosen = folder.to_string_lossy().to_string();
        if !is_valid_wow_dir(&chosen) {
            return Err("У вибраній папці не знайдено Wow.exe або папки Interface".to_string());
        }
        state.store.update_config(|cfg| cfg.wow_path = chosen.clone());
        state.chat_log_reset.store(true, Ordering::SeqCst);
        selected_new_path = Some(chosen.clone());
        targets.push(folder);
    }

    let target_realm = realm
        .filter(|r| !r.trim().is_empty())
        .unwrap_or_else(|| state.store.get_config().default_realm);
    let store_c = Arc::clone(&state.store);

    let (paths_installed, total_players) = tokio::task::spawn_blocking(move || {
        let mut paths = Vec::new();
        let mut last_total = 0usize;
        for wp in &targets {
            let (addon_dir, sync_info) =
                install_bundled_addon(&store_c, wp, guild_data.as_ref(), &target_realm)?;
            paths.push(addon_dir);
            last_total = sync_info.total_players;
        }
        Ok::<(Vec<String>, usize), String>((paths, last_total))
    })
    .await
    .map_err(|e| e.to_string())??;

    let final_wow_path = selected_new_path.unwrap_or_else(|| state.store.get_config().wow_path);
    Ok(serde_json::json!({
        "canceled": false,
        "wowPath": final_wow_path,
        "installedCount": paths_installed.len(),
        "paths": paths_installed,
        "totalPlayers": total_players,
    }))
}

#[tauri::command]
fn get_runtime_info() -> serde_json::Value {
    static LOGGED_IPC_READY: AtomicBool = AtomicBool::new(false);
    if !LOGGED_IPC_READY.swap(true, Ordering::Relaxed) {
        rlog("Frontend UI & IPC bridge connected OK (get_config + get_loot_council + get_runtime_info)");
    }
    let packaged = is_packaged_runtime();
    let exe_path = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    serde_json::json!({
        "isPackaged": packaged,
        "isPortable": packaged,
        "dataDir": get_data_dir().to_string_lossy(),
        "exePath": exe_path,
    })
}

#[tauri::command]
async fn batch_scan_players(
    app: AppHandle,
    state: State<'_, AppState>,
    names: Vec<String>,
    realm: Option<String>,
    guild_data: Option<serde_json::Value>,
    force: bool,
) -> Result<serde_json::Value, String> {
    if state
        .batch_scanning
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Err("Сканування вже триває".to_string());
    }

    struct ScanResetGuard(Arc<AtomicBool>, AppHandle);
    impl Drop for ScanResetGuard {
        fn drop(&mut self) {
            self.0.store(false, Ordering::SeqCst);
            let _ = self.1.emit("batch-progress", serde_json::json!({ "done": true }));
        }
    }
    let _guard = ScanResetGuard(Arc::clone(&state.batch_scanning), app.clone());

    let safe_names: Vec<String> = names
        .into_iter()
        .map(|n| n.trim().to_string())
        .filter(|n| !n.is_empty())
        .take(400)
        .collect();
    let total = safe_names.len();
    let target_realm = realm
        .filter(|r| !r.trim().is_empty())
        .unwrap_or_else(|| state.store.get_config().default_realm);

    let mut results = Vec::with_capacity(total);

    for (i, char_name) in safe_names.iter().enumerate() {
        if armory::check_batch_cancelled(&state.batch_scanning) {
            break;
        }
        let _ = app.emit(
            "batch-progress",
            serde_json::json!({
                "current": i + 1,
                "total": total,
                "name": char_name,
            }),
        );

        let mut was_cached = false;
        match armory::inspect_character(&state.store, char_name, &target_realm, force, true, true).await {
            Ok(ch) => {
                was_cached = ch.from_cache;
                let enriched = build_roster_enrichment(Some(&ch), &ch.class_name);
                let mut player_done = serde_json::to_value(&enriched).unwrap_or_default();
                if let Some(obj) = player_done.as_object_mut() {
                    obj.insert("name".into(), serde_json::Value::String(ch.name.clone()));
                }
                results.push(serde_json::json!({
                    "ok": true,
                    "name": ch.name,
                    "gearScore": ch.gear_score,
                    "grade": ch.audit.grade,
                }));
                let _ = app.emit(
                    "batch-progress",
                    serde_json::json!({
                        "current": i + 1,
                        "total": total,
                        "name": ch.name,
                        "playerDone": player_done,
                    }),
                );
            }
            Err(err) => {
                results.push(serde_json::json!({
                    "ok": false,
                    "name": char_name,
                    "error": err,
                }));
            }
        }

        if i + 1 < total && !was_cached {
            for _ in 0..9 {
                if armory::check_batch_cancelled(&state.batch_scanning) {
                    break;
                }
                tokio::time::sleep(Duration::from_millis(50)).await;
            }
        }
    }

    let store_c = Arc::clone(&state.store);
    let r_c = target_realm.clone();
    let sync_info = tokio::task::spawn_blocking(move || {
        sync_all_wow_clients(&store_c, guild_data.as_ref(), &r_c)
    })
    .await
    .ok()
    .flatten();

    Ok(serde_json::json!({
        "results": results,
        "syncInfo": sync_info,
    }))
}

#[tauri::command]
fn cancel_batch_scan(state: State<'_, AppState>) -> bool {
    state.batch_scanning.store(false, Ordering::SeqCst);
    true
}

#[tauri::command]
fn window_control(app: AppHandle, state: State<'_, AppState>, action: String) {
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    match action.as_str() {
        "minimize" => {
            let _ = win.minimize();
        }
        "maximize" => {
            if win.is_maximized().unwrap_or(false) {
                let _ = win.unmaximize();
            } else {
                let _ = win.maximize();
            }
        }
        "close" => {
            let mode = state.store.get_config().close_action;
            if mode == "quit" {
                state.is_quitting.store(true, Ordering::SeqCst);
                state.store.flush_cache_now();
                app.exit(0);
            } else if mode == "tray" {
                let _ = win.hide();
            } else {
                let _ = app.emit("request-close-prompt", ());
            }
        }
        "quit" => {
            state.is_quitting.store(true, Ordering::SeqCst);
            state.store.flush_cache_now();
            app.exit(0);
        }
        "hide" => {
            let _ = win.hide();
        }
        _ => {}
    }
}

#[tauri::command]
fn copy_text(state: State<'_, AppState>, text: String) -> bool {
    if let Ok(mut guard) = state.last_clipboard_text.lock() {
        *guard = text.clone();
    }
    if let Ok(mut cb) = arboard::Clipboard::new() {
        let _ = cb.set_text(text);
        return true;
    }
    false
}

#[tauri::command]
fn read_clipboard() -> String {
    arboard::Clipboard::new()
        .ok()
        .and_then(|mut cb| cb.get_text().ok())
        .unwrap_or_default()
}

#[tauri::command]
fn copy_png_to_clipboard(png_bytes: Vec<u8>) -> Result<bool, String> {
    if png_bytes.is_empty() {
        return Err("Порожні дані зображення".to_string());
    }
    let img = tauri::image::Image::from_bytes(&png_bytes)
        .map_err(|e| format!("Не вдалося декодувати PNG: {}", e))?;
    let mut cb =
        arboard::Clipboard::new().map_err(|e| format!("Помилка буфера обміну: {}", e))?;
    cb.set_image(arboard::ImageData {
        width: img.width() as usize,
        height: img.height() as usize,
        bytes: std::borrow::Cow::Borrowed(img.rgba()),
    })
    .map_err(|e| format!("Не вдалося скопіювати зображення у буфер: {}", e))?;
    Ok(true)
}

#[tauri::command]
async fn save_png_file(
    app: AppHandle,
    png_bytes: Vec<u8>,
    default_name: String,
) -> Result<serde_json::Value, String> {
    if png_bytes.is_empty() {
        return Err("Порожні дані зображення".to_string());
    }
    let safe_name = if default_name.trim().is_empty() {
        "raid-tactics.png".to_string()
    } else {
        default_name.trim().to_string()
    };
    let picked = tokio::task::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_title("Зберегти схему тактики (PNG)")
            .set_file_name(&safe_name)
            .add_filter("PNG Image", &["png"])
            .blocking_save_file()
    })
    .await
    .map_err(|e| e.to_string())?;

    let Some(path) = picked.and_then(|f| f.into_path().ok()) else {
        return Ok(serde_json::json!({ "canceled": true }));
    };
    fs::write(&path, &png_bytes).map_err(|e| format!("Помилка збереження файлу: {}", e))?;
    Ok(serde_json::json!({
        "canceled": false,
        "path": path.to_string_lossy(),
    }))
}

#[tauri::command]
fn open_external(url: String) {
    win32_bridge::open_external_whitelisted(&url);
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let start_minimized = args.iter().any(|a| a == "--minimized");
    let force_restart = args.iter().any(|a| a == "--restart");

    let webview_profile = get_webview_profile_dir();
    std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", &webview_profile);

    if force_restart {
        win32_bridge::handle_restart_flag_if_needed();
    }

    let store = Store::new();
    let is_quitting = Arc::new(AtomicBool::new(false));
    let temp_topmost_active = Arc::new(AtomicBool::new(false));

    let app_state = AppState {
        store: Arc::clone(&store),
        is_quitting: Arc::clone(&is_quitting),
        temp_topmost_active: Arc::clone(&temp_topmost_active),
        batch_scanning: Arc::new(AtomicBool::new(false)),
        last_clipboard_text: Arc::new(Mutex::new(String::new())),
        chat_log_reset: Arc::new(AtomicBool::new(false)),
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if argv.iter().any(|a| a == "--restart") {
                let _ = app.global_shortcut().unregister_all();
                app.state::<AppState>().store.flush_cache_now();
                std::process::exit(0);
            }
            bring_to_front_over_game(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            get_config,
            save_config,
            clear_history,
            remove_history_item,
            inspect_character,
            enrich_character_raids_cmd,
            fetch_guild,
            fetch_guild_boss_fights,
            fetch_boss_fight_details,
            save_guild_note,
            get_wow_guild_notes,
            search_guilds,
            index_realm_guilds,
            search_players,
            fetch_spell,
            fetch_item_tooltip,
            get_loot_council,
            save_loot_council,
            get_raid_plan,
            save_raid_plan,
            get_armory_db_stats,
            cleanup_armory_db,
            get_cached_players_summary,
            sync_addon_db,
            select_wow_folder,
            install_wow_addon,
            get_runtime_info,
            batch_scan_players,
            cancel_batch_scan,
            window_control,
            copy_text,
            read_clipboard,
            copy_png_to_clipboard,
            save_png_file,
            open_external,
        ])
        .setup(move |app| {
            let handle = app.handle().clone();
            let cfg = store.get_config();

            // Register named Win32 shutdown listener for `--restart`
            let shutdown_handle = handle.clone();
            win32_bridge::spawn_shutdown_event_listener(move || {
                let _ = shutdown_handle.global_shortcut().unregister_all();
                shutdown_handle.state::<AppState>().store.flush_cache_now();
                std::process::exit(0);
            });

            // Compute initial window size (1480x1020 clamped to monitor workArea so Guild table & all 19 inspect slots fit cleanly without X-scroll)
            let (mut init_w, mut init_h) = (1480.0f64, 1020.0f64);
            if let Ok(Some(mon)) = app.primary_monitor() {
                let sf = mon.scale_factor();
                let wa = mon.work_area();
                let logical_w = (wa.size.width as f64) / sf;
                let logical_h = (wa.size.height as f64) / sf;
                init_w = init_w.min((logical_w - 20.0).max(960.0));
                init_h = init_h.min((logical_h - 20.0).max(680.0));
            }

            // IMPORTANT: disable_drag_drop_handler() disables Tauri's native OS file-drop IDropTarget
            // which otherwise intercepts and blocks HTML5 DOM Drag & Drop inside WebView2 on Windows!
            let win = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Warmane Raid Inspector — ΜΟΛΩΝ ΛΑΒΕ Edition")
                .inner_size(init_w, init_h)
                .min_inner_size(960.0, 680.0)
                .decorations(false)
                .background_color(Color(8, 12, 20, 255))
                .always_on_top(cfg.always_on_top)
                .visible_on_all_workspaces(true)
                .disable_drag_drop_handler()
                .data_directory(webview_profile)
                .center()
                .visible(!start_minimized)
                .build()?;

            let hwnd = get_window_hwnd(&win);
            win32_bridge::set_window_opacity(hwnd, cfg.opacity);
            win32_bridge::set_window_topmost(hwnd, cfg.always_on_top);

            // Window events: blur releases temporary topmost; CloseRequested respects closeAction
            let win_handle = handle.clone();
            win.on_window_event(move |event| match event {
                WindowEvent::Focused(false) => {
                    let st = win_handle.state::<AppState>();
                    if !st.store.get_config().always_on_top
                        && st.temp_topmost_active.swap(false, Ordering::SeqCst)
                    {
                        if let Some(w) = win_handle.get_webview_window("main") {
                            let _ = w.set_always_on_top(false);
                            win32_bridge::set_window_topmost(get_window_hwnd(&w), false);
                        }
                    }
                }
                WindowEvent::CloseRequested { api, .. } => {
                    let st = win_handle.state::<AppState>();
                    if st.is_quitting.load(Ordering::SeqCst) {
                        return;
                    }
                    let mode = st.store.get_config().close_action;
                    if mode == "quit" {
                        st.is_quitting.store(true, Ordering::SeqCst);
                        st.store.flush_cache_now();
                        return;
                    }
                    api.prevent_close();
                    if mode == "tray" {
                        if let Some(w) = win_handle.get_webview_window("main") {
                            let _ = w.hide();
                        }
                    } else {
                        bring_to_front_over_game(&win_handle);
                        let _ = win_handle.emit("request-close-prompt", ());
                    }
                }
                _ => {}
            });

            // System Tray Icon & Menu
            let show_item = MenuItem::with_id(
                app,
                "show",
                "Показати Warmane Inspector (Alt+I)",
                true,
                None::<&str>,
            )?;
            let hide_item = MenuItem::with_id(app, "hide", "Сховати вікно", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit_item =
                MenuItem::with_id(app, "quit", "Вийти повністю", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &hide_item, &sep, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .tooltip("Warmane Inspector (Alt+I)")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => bring_to_front_over_game(app),
                    "hide" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.hide();
                        }
                    }
                    "quit" => {
                        let st = app.state::<AppState>();
                        st.is_quitting.store(true, Ordering::SeqCst);
                        st.store.flush_cache_now();
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        bring_to_front_over_game(tray.app_handle());
                    }
                });

            if let Some(ico) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(ico);
            }
            let _tray = tray_builder.build(app)?;

            // Global Hotkey & Background Watchers
            let hk = if cfg.hotkey.trim().is_empty() {
                "Alt+I".to_string()
            } else {
                cfg.hotkey.clone()
            };
            register_hotkey(&handle, &hk);
            start_background_watchers(handle.clone());

            // Warm up 34 MB cache.json asynchronously right after window creation (zero cloning),
            // and auto-sync bundled WoW addon files (+ SyncDB.lua if cache healed stale PvP flags).
            let warm_store = Arc::clone(&store);
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(80));
                let healed_cache = warm_store.ensure_warm();
                let cfg_now = warm_store.get_config();
                let realm_now = if cfg_now.default_realm.trim().is_empty() {
                    "Lordaeron".to_string()
                } else {
                    cfg_now.default_realm.clone()
                };
                for wp in get_all_wow_paths(&cfg_now.wow_path) {
                    if sync_bundled_addon_files_if_installed(&wp) {
                        rlog(&format!("Auto-updated bundled addon files in {:?}", wp));
                    }
                }
                if healed_cache {
                    warm_store.flush_cache_now();
                    let _ = sync_all_wow_clients(&warm_store, None, &realm_now);
                    rlog("Healed stale PvP flags in cache.json and refreshed SyncDB.lua");
                }
            });

            rlog(&format!(
                "Tauri v2 Window created ({}x{}), alwaysOnTop={}, watching WoW paths: {:?}",
                init_w as u32,
                init_h as u32,
                cfg.always_on_top,
                get_all_wow_paths(&cfg.wow_path)
            ));

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Error while running Warmane Raid Inspector");
}
