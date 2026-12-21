# Architecture

Technical overview of **WarmaneInspector (3.3.5a)** — desktop overlay (`src-tauri/`, `ui/`) and WoW 3.3.5a addon (`addon/WarmaneInspector/`).

---

## 1. Runtime & Data Flow

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                       WarmaneInspector.exe (Tauri v2)                   │
│                                                                         │
│  ui/ (WebView2, vanilla HTML/CSS/JS)                                    │
│   ├── app.js       Inspect, Talents, Raids, Guilds, Raid Builder, LC    │
│   ├── tactics.js   Boss Tactics Studio (Lana'thel, Sindragosa), PNG     │
│   └── tauriBridge.js  window.warmaneAPI -> __TAURI__.core.invoke        │
│                               │ Tauri IPC                               │
│  src-tauri/src/ (Rust, Tokio async runtime)                             │
│   ├── armory.rs       Warmane Armory HTML + CavernOfTime tooltips       │
│   ├── audit.rs        Enchant / socket / gem tier / PvP audit rules     │
│   ├── gearscore.rs    3.3.5a GearScore formulas                         │
│   ├── store.rs        Portable JSON cache & state (data/*.json)         │
│   ├── win32_bridge.rs Win32 GDI Pixel Beacon, focus, tray, autostart    │
│   └── addon_sync.rs   Bundled addon deploy, SyncDB.lua, SavedVariables  │
└──────────────────┬─────────────────────────────┬────────────────────────┘
                   │ HTTPS (rustls)              │ Local files & GDI
                   ▼                             ▼
  armory.warmane.com                  World of Warcraft 3.3.5a
  wotlk.cavernoftime.com              ├── AddOns\WarmaneInspector\ (Lua 5.1)
  cdn.warmane.com                     │    ├── SyncDB.lua  ◄── Overlay writes
                                      │    └── Pixel Beacon ──► GDI reads top 1200×24px
                                      └── SavedVariables\WarmaneInspector.lua ──► Overlay watches
```

---

## 2. Portable Storage (`src-tauri/src/paths.rs`, `store.rs`)

- **Portable EXE mode:** all user data is stored in `<exeDir>\data\` (`config.json`, `cache.json`, `raid-plan.json`, `guild-index.json`, `guild-notes.json`, `loot-council.json`, `runtime.log`, `webview-profile/`).
- **Dev mode (`tauri dev` / `cargo run`):** uses `<repoRoot>\data\`.
- Neither directory is committed to git (`.gitignore` excludes `/data/` and `/dist-portable/`).

---

## 3. In-Game ↔ Overlay Bridge

### Pixel Beacon (`win32_bridge.rs` + `WarmaneInspector.lua`)

- Triggered explicitly by the user inside WoW (context menu **Warmane Inspect**, minimap right-click, or `/wi <Name>`).
- The addon draws a short-lived row of 3-bit RGB cells at the top-left of `UIParent`:
  - 4-cell preamble: Magenta, Cyan, Yellow, Green (`MCYG`).
  - Length byte, UTF-8 payload (`Name:RealmCode`, e.g. `Player:L`), and 8-bit checksum (`((len*31 + ...) + 165) % 256`), with parity bit verification on every third cell.
- `win32_bridge.rs` finds visible WoW windows (`GxWindowClassD3d` / `GxWindowClass` / `GxWindowClassOpenGl`), captures only the top `1200×24` client pixels via `BitBlt`, scans for `MCYG`, validates the checksum, and emits an IPC event to the frontend.
- No process memory access (`ReadProcessMemory`) or DLL injection is used.

### Addon Bundling & Auto-Sync (`addon_sync.rs`)

- `addon/WarmaneInspector/{WarmaneInspector.toc, Locales.lua, WarmaneInspector.lua}` are compiled directly into `WarmaneInspector.exe` via `include_bytes!`.
- Installing the addon writes those files plus a freshly generated `SyncDB.lua`.
- On startup, `sync_bundled_addon_files_if_installed()` compares file bytes in configured WoW paths and updates any outdated addon files automatically.

---

## 4. WoW 3.3.5a Addon Constraints (`addon/WarmaneInspector/`)

- **Lua 5.1 / Interface 30300** with zero external library dependencies.
- **Protected `UnitPopup` safety (`v3.3.2`):**
  - Inserting `"WARMANE_INSPECT"` into `UnitPopupMenus` enables the native right-click item for all player targets (Horde & Alliance, stock UI & ElvUI, hidden on NPCs via `UnitPopup_HideButtons`).
  - Because modifying `UnitPopupMenus` in 3.3.5a taints `UIDropDownMenu` execution paths for protected raid actions, `UnitPopup_ShowMenu` attaches transparent `SecureActionButtonTemplate` overlays over `RAID_MAINTANK`, `RAID_MAINASSIST`, `SET_FOCUS`, and `CLEAR_FOCUS` (with a `SecureHandlerStateTemplate` state driver `[combat] hide; show`). Clicking those entries runs Blizzard's protected action securely without `ADDON_ACTION_BLOCKED`.
- **In-game group sorting:** `SetRaidSubgroup` / `SwapRaidSubgroup` run step-by-step out of combat (`InCombatLockdown()` checked on every step) and only when the player is Raid Leader or Officer.

---

## 5. External Data Sources & Security

- **Allowed outbound hosts (`armory.rs`):** `armory.warmane.com`, `wotlk.cavernoftime.com`, `cdn.warmane.com`, `cdn.cavernoftime.com` (strict host allowlist + Tauri CSP in `src-tauri/tauri.conf.json`).
- **Cavern of Time tooltips:** Warmane Armory links item tooltips to `wotlk.cavernoftime.com/item=<id>&power=true`. Some low-level/classic item IDs return an empty `{}` payload from Cavern of Time; those fall back cleanly to `Item #<id>` with Armory's icon.
- **Rate limits:** Armory requests are throttled and cached locally in `data/cache.json` to avoid HTTP 429 from Warmane.
