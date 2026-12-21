# WarmaneInspector (3.3.5a)

[![App](https://img.shields.io/badge/App-1.2.0-D49B35.svg?style=for-the-badge)](CHANGELOG.md)
[![Addon](https://img.shields.io/badge/WoW_Addon-3.3.2-2D8A4E.svg?style=for-the-badge)](addon/WarmaneInspector/WarmaneInspector.toc)
[![WoW](https://img.shields.io/badge/WoW-3.3.5a_%2812340%29-1E6FA8.svg?style=for-the-badge)](https://www.warmane.com/)
[![Stack](https://img.shields.io/badge/Tauri_v2-Rust_%2B_Lua_5.1-6F42C1.svg?style=for-the-badge)](ARCHITECTURE.md)
[![License](https://img.shields.io/badge/License-MIT-555555.svg?style=for-the-badge)](LICENSE)

> [Українська версія (README.md)](README.md) · [Changelog (CHANGELOG.md)](CHANGELOG.md) · [Architecture & How It Works (ARCHITECTURE.md)](ARCHITECTURE.md) · [Current Status (docs/STATUS.md)](docs/STATUS.md)

Windows desktop overlay (**Tauri v2 + Rust**) and standalone in-game addon (**Interface 30300**, Lua 5.1) for raid leaders on **Warmane WotLK 3.3.5a** (`Lordaeron`, `Icecrown`, `Onyxia`, `Blackrock`).

The overlay fetches characters, talents, achievements, and guild data from **Warmane Armory** (`armory.warmane.com`) and item tooltips from **Cavern of Time** (`wotlk.cavernoftime.com`), audits raid readiness, manages raid compositions and boss tactics, and syncs bidirectionally with the in-game addon without reading client memory or injecting DLLs.

---

## Screenshots

| Character Inspect & Raid Audit (19 slots, enchants, sockets, PvP) | Talents & Glyphs (both specializations) |
| :---: | :---: |
| ![Inspect and Audit](screenshots/inspect-audit.jpg) | ![Talents and Glyphs](screenshots/talents.jpg) |

| WotLK Raids: achievements & boss kill counter | Raid Builder: groups 1–5 & 14-synergy buff matrix |
| :---: | :---: |
| ![WotLK Raids](screenshots/raids.jpg) | ![Raid Builder Groups](screenshots/raid-builder-groups.jpg) |

| Raid Builder: full roster audit comparison | Boss Tactics: Blood-Queen Lana'thel room map & phase saves |
| :---: | :---: |
| ![Roster Audit](screenshots/raid-builder-audit.jpg) | ![Lana'thel Map](screenshots/tactics-lanathel-map.jpg) |

| Lana'thel Bite Planner (`Bite 1 → Bite 5`) | Guild Browser: faceted filters & batch Armory scan |
| :---: | :---: |
| ![Bite Planner](screenshots/tactics-bites.jpg) | ![Guild Roster](screenshots/guild-roster.jpg) |

| Guild Boss Fights from Warmane PvE Ladder (composition, roles, GS) | Inspect history with quick re-inspect & raid queue |
| :---: | :---: |
| ![Guild Boss Fights](screenshots/guild-boss-fights.jpg) | ![Inspect History](screenshots/history.jpg) |

<p align="center">
  <strong>In-game WoW 3.3.5a context menu (works with ElvUI & stock UI without blocking MT/MA/Focus)</strong><br/><br/>
  <img src="screenshots/addon-context-menu.jpg" alt="In-game context menu" width="460" />
</p>

---

## Where to Get the `.exe`, Installation & Updates

### 1. Prebuilt Portable Overlay + Addon (Windows 10 / 11)

- Download `WarmaneInspector-v1.2.0-windows-portable.zip` from **[Releases](https://github.com/modcraft-lab/WarmaneInspector-335a/releases)** (compiled binaries are not committed to git history).
- Extract anywhere and run `WarmaneInspector.exe`. It runs **portably**: Armory cache, settings, raid plans, Loot Council state, and the WebView2 profile are created in a `data/` directory next to the `.exe`.
- Requires **Microsoft Edge WebView2 Runtime** (preinstalled on Windows 11 and current Windows 10).

### 2. In-Game WoW Addon (`Interface 30300`)

The addon lives in [`addon/WarmaneInspector/`](addon/WarmaneInspector/) in this repository and is **embedded inside `WarmaneInspector.exe`**. Three ways to install:

- **Automatic via the overlay (recommended):** open **Settings** → select your WoW 3.3.5a directory → click **Install Addon to WoW**. On future launches, `.toc`, `Locales.lua`, and `WarmaneInspector.lua` stay updated automatically.
- **Addon only, without the desktop overlay (for raiders / RLs):** download `WarmaneInspector-addon-v3.3.2.zip` from **[Releases](https://github.com/modcraft-lab/WarmaneInspector-335a/releases)** and extract `WarmaneInspector/` into `<WoW 3.3.5a>\Interface\AddOns\`.
- **Manual from source:** copy [`addon/WarmaneInspector/`](addon/WarmaneInspector/) into:
  ```text
  <WoW 3.3.5a>\Interface\AddOns\WarmaneInspector
  ```
  _(Make sure `WarmaneInspector.toc` sits directly inside `Interface\AddOns\WarmaneInspector\`.)_

### 3. Updating to a New Version

- Replace `WarmaneInspector.exe` with the new binary from **Releases** — keep your existing `data/` folder (Armory cache, raid plans, tactics, Loot Council queues, and settings are preserved).
- On first launch of the new `.exe`, the addon in your configured WoW folder updates automatically; type `/reload` if the game is already open.

---

## How the Overlay and Addon Communicate

Both parts work independently, and together form a two-way bridge without touching `WoW.exe` process memory:

1. **In-game → Overlay (Pixel Beacon + clipboard fallback):**
   - Right-click any player (Horde or Alliance, works with default UI and ElvUI) → **Warmane Inspect (Overlay)**, right-click the minimap icon (inspects current target), or type `/wi <Name>`.
   - The addon briefly flashes a small RGB barcode strip in the top-left corner of the WoW window (`MCYG` preamble + `Name:Realm` payload + checksum).
   - A background Rust thread (`src-tauri/src/win32_bridge.rs`) samples only the top `1200×24 px` strip of the WoW window via Win32 GDI `BitBlt`, decodes the character name, opens their audit in the overlay, and brings the window forward. Zero memory reading, zero DLL injection.
   - Fallback: clipboard watcher (`WI:Name`, `armory.warmane.com/character/...` links, `WIRAID;...` raid codes) or direct search in the overlay header.
2. **Overlay → In-game (`SyncDB.lua` & `WIPLAN2;`):**
   - **Sync to WoW Addon** writes `Interface\AddOns\WarmaneInspector\SyncDB.lua` from the overlay's local database (GS, audit grade, missing enchants/sockets, PvP items, specs, professions, key raid achievements, and current 10/25-man Raid Builder plan).
   - After `/reload`, this data is immediately available in unit tooltips, the `/wi sync` browser, and `/wi builder` (one-click invites and group sorting) with zero extra server traffic.
3. **In-game → Overlay (`SavedVariables`):**
   - The addon captures guild public and officer notes (`GUILD_ROSTER_UPDATE`) into `WTF\Account\<Account>\SavedVariables\WarmaneInspector.lua`. The overlay watches this file and merges notes into the **Guilds** tab.
4. **Zero-taint Raid Context Menu (v3.3.2):**
   - In WotLK 3.3.5a, adding an entry to `UnitPopupMenus` can trigger `ADDON_ACTION_BLOCKED` on protected Blizzard raid actions. To ensure Raid Leaders can assign **Main Tank**, **Main Assist**, and **Focus** even on stock Blizzard UI, the addon places transparent `SecureActionButtonTemplate` overlays (with a combat `SecureHandlerStateTemplate`) over `RAID_MAINTANK`, `RAID_MAINASSIST`, `SET_FOCUS`, and `CLEAR_FOCUS`.

---

## Features

### Desktop Overlay (Tauri v2 + Rust)

- **Inspect & Raid Audit:** 19 equipment slots, GearScore and average iLvl calculation, checks for missing enchants, empty sockets, `Eternal Belt Buckle`, Blacksmithing sockets, gem tiers (Meta / JC / Epic / Rare / Low), and genuine PvP items (ignoring PvP enchants/gems on PvE pieces). Assigns an `S / A / B / C / D` grade and formats a chat-ready summary.
- **Talents & Glyphs:** displays both specs (including single-spec characters without Dual Talent Specialization), classifies all 30 WotLK specs accurately (distinguishing Bear vs Cat and Blood/Frost/Unholy Tank vs DPS from actual talent nodes), and detects raid cooldowns (`AM`, `DSac/DG`, `Mana Tide`, `PS`, `GS`, `AMZ`).
- **WotLK Raids:** achievement and clear summary across ICC, RS, ToC/ToGC, Ulduar, Naxxramas, Onyxia, and VoA.
- **Raid Builder (10 / 25-man):**
  - Drag-and-drop groups 1–5 + bench, auto-grouping, full roster audit table, bidirectional WoW import/export (`WIRAID;` / `WIPLAN2;`).
  - **14-Synergy WotLK Raid Buffs Matrix:** Bloodlust/Heroism, Battle Res, Paladins, MotW, Fortitude, Intellect, Horn/Shout, Replenishment, Spell Power buff, +5% Spell Crit, +5% Phys Crit, +20% Melee Haste, +13% Spell Damage, Misdirection/Tricks.
- **Boss Tactics Studio (Blood-Queen Lana'thel & Sindragosa):**
  - Interactive Lana'thel room map (`1000×680`) with uniform corner-badge player cards (class icon, spec icon, 4 selectable `B1–B5` bite badge styles, 6-yard spread ring toggle, role-aware auto-placement, drag-swap).
  - **Bite Planner (`Bite 1 → Bite 5`):** candidate pool alongside the 5-wave bite tree, vampire lineage spotlight on hover, auto-assignment following Warmane ICC 25 priority (spec scaling, GS, PvP gear penalty, room proximity).
  - **Phase Saves** for Lana'thel and Sindragosa (`25 NM / 10 NM / 10 HC`) enforcing WotLK 3.3.5a cooldowns (2m AM/DSac, 3m Fear Ward, 5m Mana Tide, 6m Hymn of Hope, 8m Divine Hymn/Tranquility) and real talent checks.
  - Export to **HD PNG (copy to clipboard for Discord or save to file)** and **formatted text**.
- **Guild Browser & Boss Fights:** trigram search across indexed realm guilds, faceted sidebar filters (class/spec/role/rank/online), batch scanning, and Warmane PvE Ladder boss kill logs.
- **Loot Council:** ICC/RS item queues, cached player slot comparison, dry-streak counter, kill log, and event schedule.
- **System Tray & Global Hotkey:** toggle with `Alt+I`, always-on-top pin, window opacity slider, optional Windows autostart.

### In-Game Addon (`WarmaneInspector`)

- **Live Inspect Side Panel** attached to Blizzard's `InspectFrame` with live gear audit, overlay handoff, and chat report buttons.
- **Player Tooltips:** GS, iLvl, audit grade, spec, enchants/sockets/PvP summary from `SyncDB.lua` or live inspection.
- **Main Window (`/wi`):** **Target**, **Raid** (group/raid audit & batch inspect), **Raid Builder** (invite missing members from the overlay plan, auto-convert to raid, auto-sort subgroups via `SetRaidSubgroup`/`SwapRaidSubgroup`, export live roster `WIRAID;` back to overlay), **PUGs** (incoming whisper log), and **Sync DB** browser.
- **Bilingual UI:** English and Ukrainian, switchable live without `/reload` (`/wi lang en` / `ua` / `auto`).

| In-Game Command           | Action                                         |
| :------------------------ | :--------------------------------------------- |
| `/wi` (`/warmane`)        | Toggle main addon window                       |
| `/wi <Name>`              | Open player in the desktop overlay via beacon  |
| `/wi target` (`/wi t`)    | Open current target in the overlay             |
| `/wi raid`                | Open live raid audit tab                       |
| `/wi builder` (`/wi inv`) | Open raid invite & group-sorting tab           |
| `/wi pugs`                | Open incoming whisper log                      |
| `/wi sync`                | Open `SyncDB.lua` player database              |
| `/wi lang en\|ua\|auto`   | Switch addon language live without `/reload`   |
| `/wi tooltip`             | Toggle unit tooltip augmentation               |
| `/wi minimap`             | Show or hide minimap button                    |

---

## Repository Layout

```text
WarmaneInspector-335a/
├── README.md / README.en.md          # Ukrainian and English documentation
├── CHANGELOG.md                      # Version history
├── ARCHITECTURE.md                   # Rust backend, UI, and WoW bridge architecture
├── AGENTS.md / CLAUDE.md / GEMINI.md # Project workflow & contributor rules
├── LICENSE                           # MIT License
├── docs/                             # STATUS, ROADMAP, FEATURES, DATA, UI, DECISIONS, IDEAS, HANDOFF, sessions/
├── screenshots/                      # Overlay & addon screenshots for README
├── package.json                      # Tauri CLI scripts (dev / build)
├── Start-WarmaneInspector.bat        # Portable EXE launcher
├── addon/
│   └── WarmaneInspector/             # WoW 3.3.5a addon (Interface 30300, copy to AddOns)
│       ├── WarmaneInspector.toc      # Manifest (v3.3.2)
│       ├── WarmaneInspector.lua      # Live audit, Pixel Beacon, /wi UI, secure popup overlays
│       ├── Locales.lua               # EN / UA localization
│       └── SyncDB.lua                # Empty stub (populated by overlay sync)
├── ui/                               # Overlay frontend (vanilla HTML/CSS/JS, zero bundler)
│   ├── index.html
│   ├── styles.css
│   ├── app.js                        # Inspect, Guilds, Raid Builder, Loot Council
│   ├── tactics.js                    # Boss Tactics (Lana'thel, Sindragosa), PNG/text export
│   ├── tauriBridge.js                # Tauri v2 IPC wrapper
│   └── assets/                       # Icons and UI graphics
└── src-tauri/                        # Tauri v2 backend (pure Rust)
    ├── Cargo.toml / tauri.conf.json
    ├── icons/
    └── src/
        ├── main.rs                   # Tauri commands, tray, hotkeys, background workers
        ├── armory.rs                 # Warmane Armory & CavernOfTime client, roles, utilities
        ├── audit.rs                  # Enchant, socket, gem tier, and PvP audit rules
        ├── gearscore.rs              # 3.3.5a GearScore calculation
        ├── addon_sync.rs             # Addon installer, SyncDB.lua writer, SavedVariables reader
        ├── win32_bridge.rs           # Win32 GDI Pixel Beacon, window focus, opacity, autostart
        ├── store.rs                  # Local JSON persistence (data/cache.json, raid-plan.json, config.json)
        ├── paths.rs                  # Portable data/ resolver & WoW path lookup
        ├── trigram.rs                # Trigram search index for guilds & characters
        ├── loot_council.rs           # Loot Council item catalog and state helpers
        ├── wotlk_raids.rs            # WotLK raid achievement & kill tracking
        └── tests.rs                  # Unit tests for roles, audits, parsers, and sync
```

---

## Building from Source & Maintenance

Windows requirements: **Rust (MSVC toolchain)**, **Visual Studio C++ Build Tools** (Developer PowerShell for VS), **Node.js 20+**, **Edge WebView2 Runtime**.

### Clone & Build

```powershell
git clone https://github.com/modcraft-lab/WarmaneInspector-335a.git
cd WarmaneInspector-335a

# Install Tauri CLI
npm install

# Run in dev mode (uses <repoRoot>\data\)
npm run dev

# Build portable release EXE (embeds addon/WarmaneInspector automatically)
npm run build
```

Output binary:

```text
src-tauri\target\release\WarmaneInspector.exe
```

Copy it to any standalone folder (e.g. `dist-portable\WarmaneInspector.exe`); its portable `data/` directory is created automatically next to the executable on first launch. For multi-client setups, additional WoW folders can be passed via the `WARMANE_EXTRA_WOW_PATHS` environment variable (semicolon-separated).

### Verification & Maintenance Workflow

1. Before making changes, read [AGENTS.md](AGENTS.md), [docs/STATUS.md](docs/STATUS.md), and [docs/DECISIONS.md](docs/DECISIONS.md).
2. Keep all WoW addon edits in [`addon/WarmaneInspector/`](addon/WarmaneInspector/) (bump `Version` in `WarmaneInspector.toc` and rebuild the EXE so the embedded copy stays in sync).
3. Run JS syntax checks and offline Rust unit tests:
   ```powershell
   node --check ui/app.js
   node --check ui/tactics.js
   cargo test --manifest-path src-tauri\Cargo.toml test_all_30_wotlk_specs_roles_and_hybrids
   cargo test --manifest-path src-tauri\Cargo.toml test_parse_single_spec_talents_html
   ```
4. Log user-facing changes in [CHANGELOG.md](CHANGELOG.md), update [docs/STATUS.md](docs/STATUS.md), and add a short session note under `docs/sessions/`.
5. For a GitHub Release, package `WarmaneInspector.exe` + `addon/WarmaneInspector/` + `README*`/`CHANGELOG.md`/`LICENSE` (excluding `data/`) alongside a standalone `addon/WarmaneInspector/` ZIP and `SHA256SUMS.txt`.

---

## License

Released under the [MIT License](LICENSE).
