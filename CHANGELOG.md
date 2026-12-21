# Changelog

Notable changes to **WarmaneInspector (3.3.5a)** (Desktop Overlay & WoW Addon). Follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## [1.2.0] / Addon [3.3.2] - 2026-12-21

### Added
- **Boss tactics (Lana'thel & Sindragosa):** room layout map, `Bite 1–5` planner, raid cooldown assignments with talent/CD checks, and PNG/text export for Discord.
- **Raid Builder buffs:** coverage tracking for 14 WotLK 3.3.5a raid buffs and debuffs.
- **Standalone addon layout:** moved WoW addon source to top-level `addon/WarmaneInspector/` (embedded into `WarmaneInspector.exe`) with public documentation and release packaging.

### Fixed
- **Addon raid context menu (v3.3.2):** restored right-click **Warmane Inspect** for both Horde and Alliance (including ElvUI and arena targets, hidden on NPCs) without blocking Main Tank, Main Assist, or Focus (`ADDON_ACTION_BLOCKED`).
- **Role & spec detection:** accurate DK tank vs DPS detection, single-spec character support (without Dual Spec), and fixed missing/broken spec icons.
- **PvP gear audit:** PvP enchants and gems on PvE items no longer count as PvP gear.
- **Loot Council & Guilds:** allowed logging already-equipped items as received post-factum; fixed guild scan progress bar height.

---

## [1.0.0] - 2026-11-27

### Added
- Portable Windows overlay in **Tauri v2 + Rust** (`src-tauri/`, `ui/`), replacing the legacy Electron build.
- Warmane Armory & Cavern of Time inspect/audit, GearScore calculator, Guild browser & PvE Ladder fights, WotLK raid progress, Raid Builder, Loot Council, and portable `data/` storage.
- Win32 GDI Pixel Beacon listener, clipboard watcher, `Alt+I` hotkey, system tray, and automatic addon sync.
- Standalone WoW 3.3.5a addon (`WarmaneInspector`) with `InspectFrame` side panel, unit tooltips, `/wi` tools, and EN/UA localization.
