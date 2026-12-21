# 2026-12-21, сесія 01: git-репозиторій, документація, правки Консул Луту й релізний архів v1.2.0

Хто працював: агент Antigravity + власник.

## Мета

Підготувати `WarmaneInspector-335a` до публікації на GitHub (`modcraft-lab`), винести аддон у корінь репозиторію, оформити документацію за стандартом `ProfessionForge`, виправити дві дрібні проблеми UI (Консул Лут і прогрес-бар гільдії), прибрати локальні шляхи/атрибути автора й зібрати чисті релізні архіви.

## Зроблено

- Перенесено `src-tauri/addon/WarmaneInspector/` у корінь `addon/WarmaneInspector/` і оновлено шляхи `include_bytes!` у `src-tauri/src/addon_sync.rs`.
- Додано `.gitignore`, `.gitattributes`, `LICENSE` (MIT), `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `README.md`, `README.en.md`, `ARCHITECTURE.md`, `CHANGELOG.md` та повну папку `docs/` (`STATUS`, `ROADMAP`, `FEATURES`, `DATA`, `UI`, `DECISIONS`, `IDEAS`, `HANDOFF`, `sessions/`).
- Упорядковано 11 скріншотів у `screenshots/` і додано галереї в `README.md` та `README.en.md`.
- Виправлено `ui/app.js` (Консул Лут: розблоковано `✓`, `💎 #1` та `+ У чергу` для постфактум-фіксації предметів, уже вдягнених на персонажі) і `ui/styles.css` (`flex-shrink: 0; min-height: 24px` на `.progress-bar-wrap` і скрол `.gfights-workspace`, щоб прогрес-бар сканування гільдії не стискався).
- Проведено аудит приватності: уніфіковано автора на `modcraft-lab` (`src-tauri/Cargo.toml`, `addon/WarmaneInspector/WarmaneInspector.toc`), прибрано захардкоджені локальні шляхи WoW із `src-tauri/src/paths.rs` (замінено на `WARMANE_EXTRA_WOW_PATHS`), очищено локальні шляхи з `AGENTS.md` та `docs/HANDOFF.md`.
- Доповнено `README.md` та `README.en.md` інструкціями завантаження (portable ZIP, окремий ZIP аддона, `git clone`), оновлення без втрати `data/` та підтримки/збірки проєкту.
- Перезібрано нативний MSVC реліз `WarmaneInspector.exe` (`v1.2.0` із вшитим аддоном `v3.3.2`) та оновлено `dist-portable\WarmaneInspector.exe`.
- Зібрано чисті релізні архіви в `release/` (`WarmaneInspector-v1.2.0-windows-portable.zip`, `WarmaneInspector-addon-v3.3.2.zip`, `SHA256SUMS.txt`).

## Перевірено

- `cargo test` (`test_all_30_wotlk_specs_roles_and_hybrids`, `test_parse_single_spec_talents_html`) — успішно.
- `node --check ui/app.js` — 0 помилок.
- `npx tauri build --no-bundle` — успішно, SHA-256 `src-tauri\target\release\WarmaneInspector.exe` збігається з `dist-portable\WarmaneInspector.exe`.
- `git status` і аудит приватності всіх відстежуваних файлів та git-історії — 0 особистих шляхів і 0 файлів із `data/`, `dist-portable/`, `release/`, `target/` чи `node_modules/`.
- Вміст релізних ZIP-архівів перевірено розпакуванням списку файлів (без особистих даних).

## Відкриті питання

- Репозиторій `modcraft-lab/WarmaneInspector-335a` залишається Private до перемикання власником у Public і публікації GitHub Release `v1.2.0`.

## Наступний крок

Перемкнути `modcraft-lab/WarmaneInspector-335a` у Public і прикріпити архіви з `release/` до GitHub Release `v1.2.0`.
