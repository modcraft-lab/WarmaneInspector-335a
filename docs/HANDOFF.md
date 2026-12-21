# Промт для наступного агента

Скопіюйте все нижче лінії в нову сесію агента (Claude, Codex, Gemini чи інший). Оновлюйте разом із `docs/STATUS.md`.

---

Ти продовжуєш роботу над **WarmaneInspector (3.3.5a)** — настільним оверлеєм для Windows (**Tauri v2 + pure Rust + vanilla HTML/CSS/JS**) та автономним ігровим аддоном (**Lua 5.1, Interface 30300**) для рейд-лідерів на серверах **Warmane WotLK 3.3.5a** (`Lordaeron`, `Icecrown`, `Onyxia`, `Blackrock`). Спілкуйся з власником українською, лаконічно й технічно.

## Головне правило

Джерело правди — файли репозиторію, а не пам'ять чи цей промт. Почни з [AGENTS.md](../AGENTS.md) і [docs/STATUS.md](STATUS.md). Якщо цей промт розходиться зі `STATUS.md`, правильний `STATUS.md`.

## Шляхи

| Що | Де |
| :--- | :--- |
| Робочий репозиторій (git, гілка `main`) | `<repoRoot>` (`modcraft-lab/WarmaneInspector-335a`) |
| Бекенд (pure Rust, Tauri v2) | `src-tauri\src\` (`main.rs`, `armory.rs`, `audit.rs`, `gearscore.rs`, `addon_sync.rs`, `win32_bridge.rs`, `store.rs`, `paths.rs`, `trigram.rs`, `loot_council.rs`, `wotlk_raids.rs`, `tests.rs`) |
| Фронтенд оверлею (vanilla JS/CSS) | `ui\` (`index.html`, `styles.css`, `app.js`, `tactics.js`, `tauriBridge.js`, `assets\`) |
| Аддон WoW 3.3.5a (єдине джерело, вшивається в EXE) | `addon\WarmaneInspector\` (`WarmaneInspector.toc`, `WarmaneInspector.lua`, `Locales.lua`, `SyncDB.lua`) |
| Портативна збірка (локальна робоча папка) | `dist-portable\WarmaneInspector.exe` + `dist-portable\data\*` (**READ-ONLY! Ніколи не змінювати `dist-portable\data\*`!**) |
| Релізні архіви для GitHub Releases | `release\` (ігнорується git) |
| Локальний клієнт WoW (шлях у `Налаштування → Шлях до WoW`) | `<WoW 3.3.5a>\Interface\AddOns\WarmaneInspector` |

## Збірка та перевірка

```powershell
# Синтаксис JS
node --check ui/app.js
node --check ui/tactics.js

# Юніт-тести Rust (офлайн, без навантаження на Warmane Armory)
# (Запускати в Developer PowerShell for VS або після активації MSVC toolchain)
cargo test --manifest-path src-tauri\Cargo.toml test_all_30_wotlk_specs_roles_and_hybrids
cargo test --manifest-path src-tauri\Cargo.toml test_parse_single_spec_talents_html

# Релізна збірка й деплой у dist-portable
npx tauri build --no-bundle
Stop-Process -Name "WarmaneInspector" -Force -ErrorAction SilentlyContinue
Copy-Item "src-tauri\target\release\WarmaneInspector.exe" "dist-portable\WarmaneInspector.exe" -Force
```

## Поточний стан (2026-12-21)

- Оверлей `v1.2.0` і аддон `v3.3.2` повністю робочі, перевірені E2E та в грі (включно з ElvUI, контекстним меню для Орди й Альянсу та призначенням MT/MA/Focus без `ADDON_ACTION_BLOCKED`).
- Повна документація (`README.md`, `README.en.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `AGENTS.md`, `docs/*`, 11 скріншотів) опублікована на `modcraft-lab/WarmaneInspector-335a` (`main`).
- Релізні ZIP-архіви (`WarmaneInspector-v1.2.0-windows-portable.zip`, `WarmaneInspector-addon-v3.3.2.zip`, `SHA256SUMS.txt`) підготовлено в `release/`.
