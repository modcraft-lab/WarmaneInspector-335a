# Changelog

Notable changes to **WarmaneInspector (3.3.5a)** (Desktop Overlay & WoW Addon). Follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## [1.2.0] / Addon [3.3.2] - 2026-12-21

### Added
- **Repository & standalone addon layout** (`addon/WarmaneInspector/`, `src-tauri/src/addon_sync.rs`): moved the WoW 3.3.5a addon source to top-level `addon/WarmaneInspector/` as the single source of truth (embedded into `WarmaneInspector.exe` via `include_bytes!`), added `.gitignore`, MIT `LICENSE`, bilingual `README.md` / `README.en.md`, `ARCHITECTURE.md`, and `CHANGELOG.md`.
- **Boss Tactics Studio — Blood-Queen Lana'thel & Sindragosa** (`ui/tactics.js`, `ui/index.html`, `ui/styles.css`):
  - Rebuilt player selection using a reliable 25-player grid modal (replacing the fragile floating menu in WebView2) and a side-by-side Bite Planner (`Bite 1 → Bite 5`) with candidate pool, vampire lineage highlighting, and zero truncated nicknames.
  - Redesigned the Lana'thel room map (`1000×680`) with non-overlapping socket geometry, uniform fixed cards with circular class & spec corner badges, dynamic nickname font fitting, and 4 selectable bite badge styles (`tag`, `corner`, `tab`, `dot`).
  - Added cooldown- and talent-aware auto-saves for Lana'thel and Sindragosa (`25 NM / 10 NM / 10 HC`), Warmane ICC 25 bite priority (scaling burst casters, Shadow Priest *Vampiric Embrace*, melee root by Wave 3, PvP gear penalty via `pvpCount` / `auditGrade`), HD PNG clipboard/file export, and formatted text export.
- **Raid Builder 14-synergy WotLK matrix & unified UI** (`ui/app.js`, `ui/index.html`, `ui/styles.css`): expanded raid buff coverage checks to 14 WotLK 3.3.5a raid buffs/debuffs with active counter and unified navigation tabs/toolbars.

### Fixed
- **Raid Leader unable to assign Main Tank / Main Assist in WoW 3.3.5a** (`addon/WarmaneInspector/WarmaneInspector.lua`, v3.3.2): wrapped protected Blizzard `UnitPopup` actions (`RAID_MAINTANK`, `RAID_MAINASSIST`, `SET_FOCUS`, `CLEAR_FOCUS`) with transparent `SecureActionButtonTemplate` overlays (with `SecureHandlerStateTemplate` combat cleanup), restoring native in-menu **Warmane Inspect** for both Horde and Alliance (including ElvUI solo enemy targets and arena enemies) while hiding it on NPCs and preventing `ADDON_ACTION_BLOCKED`.
- **Death Knight & hybrid role detection** (`src-tauri/src/armory.rs`, `src-tauri/src/main.rs`, `src-tauri/src/tests.rs`, `ui/app.js`): replaced overly broad DK talent spell ID ranges (which misclassified `Subversion` / `Killing Machine` Frost DPS specs as tanks) with exact WotLK 3.3.5a tank node IDs and coordinates (`Blade Barrier`, `Toughness`, `Anticipation`, `Frigid Dreadplate`), added single-spec fallback parsing for characters without Dual Talent Specialization, and exported `specIcon`, `pvpCount`, and `auditGrade` in `get_cached_players_summary`.
- **Missing or wrong spec icons on map tokens** (`ui/app.js`): removed a duplicate `resolveWotlkSpecIcon` definition that overrode Feral Bear vs Cat resolution and returned `inv_misc_questionmark.jpg` for unscanned characters, fixed 3 broken Warmane CDN icon URLs (`ability_warrior_innerrage`, `inv_inscription_majorglyph01`, `spell_deathknight_icytalons`), and added automatic stale `specIcon` healing on startup.
- **PvP enchants on PvE items** (`src-tauri/src/armory.rs`, `src-tauri/src/audit.rs`): `detect_pvp_item` checks item name patterns and `Equip:` / `Set:` / `Socket Bonus:` resilience lines so PvP head/shoulder enchants or gems on PvE pieces no longer trigger false PvP item penalties.
- **Loot Council post-factum item receipt & Guild scan progress bar** (`ui/app.js`, `ui/styles.css`): kept the `✓` award button and `+ У чергу` unblocked when a player has already equipped the item (showing an informational badge/toast instead of blocking post-factum logging into **Отримали**), and added `flex-shrink: 0` + scrollable `.gfights-workspace` so `#guildProgressBar` never collapses vertically while scanning on the Guild / Boss Fights tabs.

---

## [1.0.0] - 2026-11-27

### Added
- Native **Tauri v2 + pure Rust** Windows desktop overlay (`src-tauri/`, `ui/`), replacing the legacy Electron runtime with a single portable ~10 MB executable.
- Full Warmane Armory & Cavern of Time async parser (`armory.rs`), GearScore calculator (`gearscore.rs`), raid readiness auditor (`audit.rs`), guild trigram search (`trigram.rs`), WotLK raid progression (`wotlk_raids.rs`), Loot Council (`loot_council.rs`), and portable JSON storage (`store.rs`, `paths.rs`).
- Win32 GDI Pixel Beacon listener (`win32_bridge.rs`), clipboard watcher, global `Alt+I` hotkey, system tray, and automatic WoW addon bundler/sync (`addon_sync.rs`).
- Standalone WoW 3.3.5a addon (`WarmaneInspector.lua`, `Locales.lua`, `SyncDB.lua`) with live `InspectFrame` side panel, unit tooltips, raid/builder/whisper/sync tabs, and EN/UA localization.
