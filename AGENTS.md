# Правила роботи над WarmaneInspector

Цей файл читає кожен, хто працює з проєктом: людина, Claude, Codex, Gemini, Cursor чи інший агент. Файли `CLAUDE.md` і `GEMINI.md` лише посилаються сюди.

**Джерело правди: файли в цьому репозиторії.** Пам'ять агента, історія чату й здогадки ним не є. Якщо щось важливе вирішено в чаті, запишіть це у відповідний файл `docs/` до кінця сесії.

## Початок сесії

1. Прочитайте [docs/STATUS.md](docs/STATUS.md): версії, що готово, що далі, відкриті питання.
2. Прочитайте останній запис у `docs/sessions/` (посилання є в `STATUS.md`).
3. Прочитайте [ARCHITECTURE.md](ARCHITECTURE.md), а для своєї задачі ще й потрібний документ із `docs/` (`DATA.md`, `UI.md`, `DECISIONS.md`).
4. Перевірте `git status`. Якщо є незбережені зміни, спершу з'ясуйте, чиї вони.

## Кінець сесії

1. Для змін у JS: `node --check ui/app.js` та `node --check ui/tactics.js`.
2. Для змін у Rust: `cargo test --manifest-path src-tauri\Cargo.toml test_all_30_wotlk_specs_roles_and_hybrids` і `test_parse_single_spec_talents_html`.
3. Для змін в аддоні `addon/WarmaneInspector/`: оновіть версію в `.toc`, скопіюйте файли в тестовий клієнт WoW і перезберіть EXE (файли аддона вшиваються через `include_bytes!`).
4. Для релізної збірки Windows: активувати MSVC toolchain (Developer PowerShell for VS або локальний скрипт активації) → `npx tauri build --no-bundle` → зупинити `WarmaneInspector` → скопіювати `src-tauri\target\release\WarmaneInspector.exe` у `dist-portable\WarmaneInspector.exe`.
5. Створіть запис `docs/sessions/РРРР-ММ-ДД-NN-тема.md` за [шаблоном](docs/sessions/TEMPLATE.md). Тема латиницею.
6. Оновіть [docs/STATUS.md](docs/STATUS.md) і посилання на останню сесію.
7. Видимі користувачу зміни запишіть у [CHANGELOG.md](CHANGELOG.md), нові архітектурні рішення — у [docs/DECISIONS.md](docs/DECISIONS.md), нові ідеї — у [docs/IDEAS.md](docs/IDEAS.md).

## Правила коду

- **Бекенд:** pure Rust + Tauri v2 (`src-tauri/src/`). Усі зовнішні запити проходять через allowlist хостів у `armory.rs` і CSP у `tauri.conf.json`.
- **Фронтенд:** vanilla HTML / CSS / JS (`ui/`) без бандлерів і зовнішніх фреймворків. Зберігайте зворотну сумісність формату `data/raid-plan.json` та інших файлів `data/*.json`.
- **Аддон WoW:** лише Lua 5.1 та API клієнта 3.3.5a (build 12340, `Interface 30300`), без зовнішніх бібліотек (`Ace` тощо). Єдине джерело аддона — `addon/WarmaneInspector/`.
- **Безпека в WoW:** жодного читання пам'яті `WoW.exe`, жодних DLL-ін'єкцій; захищені дії контекстного меню (`RAID_MAINTANK`, `RAID_MAINASSIST`, `SET_FOCUS`, `CLEAR_FOCUS`) обов'язково перекриваються `SecureActionButtonTemplate` (Р-5).
- **Мова:** код, коментарі та `CHANGELOG.md` пишемо англійською; документацію в `docs/` і спілкування з власником — українською, коротко й по суті.

## Чого не робити

- **НІКОЛИ не редагувати і не перезаписувати** файли в `dist-portable/data/*` (локальні робочі дані рейду/гільдії — тільки читання!).
- Не змінювати архівні копії старої Electron-версії (якщо є поруч із проєктом).
- Не змінювати інші аддони та файли клієнта WoW (окрім встановлення самого `WarmaneInspector`).
- Не робити `git push`, тегів і релізів без прямого дозволу власника.
- Не додавати в коміти рядки про авторство ШІ (`Co-Authored-By` тощо).
