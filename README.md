# WarmaneInspector (3.3.5a)

[![App](https://img.shields.io/badge/App-1.2.0-D49B35.svg?style=for-the-badge)](CHANGELOG.md)
[![Addon](https://img.shields.io/badge/WoW_Addon-3.3.2-2D8A4E.svg?style=for-the-badge)](addon/WarmaneInspector/WarmaneInspector.toc)
[![WoW](https://img.shields.io/badge/WoW-3.3.5a_%2812340%29-1E6FA8.svg?style=for-the-badge)](https://www.warmane.com/)
[![Stack](https://img.shields.io/badge/Tauri_v2-Rust_%2B_Lua_5.1-6F42C1.svg?style=for-the-badge)](ARCHITECTURE.md)
[![License](https://img.shields.io/badge/License-MIT-555555.svg?style=for-the-badge)](LICENSE)

> [English version (README.en.md)](README.en.md) · [Історія змін (CHANGELOG.md)](CHANGELOG.md) · [Архітектура та принцип роботи (ARCHITECTURE.md)](ARCHITECTURE.md) · [Поточний стан (docs/STATUS.md)](docs/STATUS.md)

Настільний оверлей (Windows, **Tauri v2 + Rust**) та автономний ігровий аддон (**Interface 30300**, Lua 5.1) для рейд-лідерів на серверах **Warmane WotLK 3.3.5a** (`Lordaeron`, `Icecrown`, `Onyxia`, `Blackrock`).

Оверлей забирає дані персонажів, талантів, досягнень і гільдій із **Warmane Armory** (`armory.warmane.com`) та тултіпи предметів із **Cavern of Time** (`wotlk.cavernoftime.com`), проводить аудит готовності до рейду, будує склад рейду й тактики босів, а також обмінюється даними з аддоном у грі без читання пам'яті клієнта й без DLL-ін'єкцій.

---

## Скріншоти

| Інспект персонажа та аудит готовності (19 слотів, чарки, гнізда, PvP) | Таланти та символи (обидві спеціалізації) |
| :---: | :---: |
| ![Інспект і аудит](screenshots/inspect-audit.jpg) | ![Таланти та символи](screenshots/talents.jpg) |

| Рейди WotLK: досягнення та лічильник вбивств | Конструктор рейду: групи 1–5 і матриця 14 синергій |
| :---: | :---: |
| ![Рейди WotLK](screenshots/raids.jpg) | ![Конструктор рейду — Групи](screenshots/raid-builder-groups.jpg) |

| Конструктор рейду: зведена таблиця аудиту складу | Тактики босів: схема кімнати Лана'тель і сейви по фазах |
| :---: | :---: |
| ![Аудит складу](screenshots/raid-builder-audit.jpg) | ![Схема Лана'тель](screenshots/tactics-lanathel-map.jpg) |

| Планувальник укусів Лана'тель (`Bite 1 → Bite 5`) | Гільдії: склад, фільтри за класом/званням/роллю та пакетний скан |
| :---: | :---: |
| ![Планувальник укусів](screenshots/tactics-bites.jpg) | ![Склад гільдії](screenshots/guild-roster.jpg) |

| Бої гільдії з Warmane PvE Ladder (склад рейду, ролі, GS) | Історія перевірених гравців із швидким додаванням у рейд |
| :---: | :---: |
| ![Бої гільдії](screenshots/guild-boss-fights.jpg) | ![Історія інспектів](screenshots/history.jpg) |

<p align="center">
  <strong>Контекстне меню в грі WoW 3.3.5a (працює з ElvUI та стандартним UI, не блокує MT/MA/Фокус)</strong><br/><br/>
  <img src="screenshots/addon-context-menu.jpg" alt="Контекстне меню в WoW" width="460" />
</p>

---

## Де взяти `.exe`, як встановити й оновлювати

### 1. Готовий портативний оверлей + аддон (Windows 10 / 11)

- Перейдіть на сторінку **[Releases](https://github.com/modcraft-lab/WarmaneInspector-335a/releases)** і завантажте `WarmaneInspector-v1.2.0-windows-portable.zip` (бінарники не комітяться в історію git).
- Розпакуйте архів у будь-яку папку й запустіть `WarmaneInspector.exe`. Програма працює **портативно**: кеш Armory, налаштування, план рейду, Консул Лут і профіль WebView2 створюються поруч у папці `data/`.
- Потрібен системний **Microsoft Edge WebView2 Runtime** (у Windows 11 і сучасній Windows 10 вже встановлений).

### 2. Ігровий аддон WoW (`Interface 30300`)

Аддон лежить у цьому самому репозиторії в папці [`addon/WarmaneInspector/`](addon/WarmaneInspector/) і **вшитий усередину `WarmaneInspector.exe`**. Є три способи встановити його:

- **Автоматично з оверлею (рекомендовано):** відкрийте вкладку **Налаштування** → вкажіть папку клієнта WoW 3.3.5a → натисніть **«Встановити аддон у WoW»**. Надалі при кожному запуску оверлею файли аддона (`.toc`, `Locales.lua`, `WarmaneInspector.lua`) оновлюються автоматично.
- **Тільки аддон без оверлею (для учасників рейду / РЛа):** завантажте `WarmaneInspector-addon-v3.3.2.zip` зі сторінки **[Releases](https://github.com/modcraft-lab/WarmaneInspector-335a/releases)** і розпакуйте папку `WarmaneInspector/` у `<WoW 3.3.5a>\Interface\AddOns\`.
- **Із репозиторію вручну:** скопіюйте [`addon/WarmaneInspector/`](addon/WarmaneInspector/) у:
  ```text
  <WoW 3.3.5a>\Interface\AddOns\WarmaneInspector
  ```
  _(Файл `WarmaneInspector.toc` має лежати безпосередньо всередині `Interface\AddOns\WarmaneInspector\`.)_

### 3. Оновлення на нову версію

- Замініть `WarmaneInspector.exe` новим файлом із **Releases** — папку `data/` не чіпайте (у ній лишаються кеш Armory, поточний план рейду, тактики, Консул Лут і налаштування).
- При першому запуску оновленого `.exe` аддон у вказаній папці WoW оновиться автоматично; у запущеній грі достатньо ввести `/reload`.

---

## Як працює зв'язка оверлею та аддона

Обидва компоненти працюють автономно, але разом утворюють двосторонній обмін без втручання в процес `WoW.exe`:

1. **З гри в оверлей (Pixel Beacon + буфер обміну):**
   - У грі клік ПКМ по гравцю (Орда чи Альянс, включно з ElvUI) → **«Warmane Inspect (Оверлей)»**, або ПКМ по кнопці на мінікарті (перевірити поточну ціль), або `/wi <Нік>`.
   - Аддон на короткий момент виводить у верхньому лівому куті вікна WoW компактну RGB-смужку з преамбулою `MCYG`, закодованим `Нік:Реалм` і контрольною сумою.
   - Фоновий потік Rust (`src-tauri/src/win32_bridge.rs`) читає через Win32 GDI (`BitBlt`) лише верхню смугу вікна гри (`1200×24 px`), декодує нік, відкриває картку гравця в оверлеї й піднімає вікно. Жодного читання пам'яті процесу, жодних хуків у `WoW.exe`.
   - Запасний канал: перехоплення буфера обміну (`WI:Нік`, посилань `armory.warmane.com/character/...`, а також кодів складу `WIRAID;...`) або звичайний пошук за ніком у шапці оверлею.
2. **З оверлею в гру (`SyncDB.lua` та `WIPLAN2;`):**
   - Кнопка **«Синхр. в WoW Addon»** записує `Interface\AddOns\WarmaneInspector\SyncDB.lua` із локальної бази оверлею (GS, оцінка аудиту, пропущені чарки/гнізда, PvP-речі, спек, професії, ключові вбивства рейдів і поточний план рейду з групами 1–5).
   - Після `/reload` ці дані доступні в тултіпах наведення на гравців, у вкладці бази `/wi sync` і в конструкторі інвайтів/сортування груп `/wi builder` без додаткових запитів до сервера.
3. **З гри в оверлей (`SavedVariables`):**
   - Аддон зберігає примітки гільдії та офіцерські нотатки (`GUILD_ROSTER_UPDATE`) у `WTF\Account\<Акаунт>\SavedVariables\WarmaneInspector.lua`. Оверлей стежить за змінами цього файлу й підтягує нотатки у вкладку **Гільдії**.
4. **Безпечне контекстне меню в рейді (v3.3.2):**
   - У WotLK 3.3.5a додавання пункту в `UnitPopupMenus` може блокувати захищені рейдові дії Blizzard (`ADDON_ACTION_BLOCKED`). Щоб РЛ міг вільно призначати **Головного танка (MT)**, **Головного помічника (MA)** та **Фокус** навіть на стандартному інтерфейсі, аддон накриває `RAID_MAINTANK`, `RAID_MAINASSIST`, `SET_FOCUS` і `CLEAR_FOCUS` прозорими `SecureActionButtonTemplate`-кнопками з `SecureHandlerStateTemplate` для бою.

---

## Можливості

### Оверлей (Tauri v2 + Rust)

- **Інспект і аудит готовності:** 19 слотів екіпірування, розрахунок GearScore та середнього iLvl, перевірка чарок, порожніх гнізд, пряжки пояса (`Eternal Belt Buckle`), ковальських гнізд, якості камінців (Meta / JC / Epic / Rare / Low) та PvP-речей (PvP-чарки та PvP-камені на PvE-речах не дають хибних спрацювань). Підсумковий рейтинг `S / A / B / C / D` і готовий звіт у чат.
- **Таланти й символи:** перегляд обох спеціалізацій (включно з персонажами без подвійної спеціалізації), точна класифікація всіх 30 спеків WotLK (зокрема розрізнення Bear/Cat та Blood/Frost/Unholy Tank vs DPS за реальними вузлами талантів) і виявлення рейдових сейвів (`AM`, `DSac/DG`, `Mana Tide`, `PS`, `GS`, `AMZ`).
- **Рейди WotLK:** зведення прогресу й досягнень (ICC, RS, ToC/ToGC, Ulduar, Naxxramas, Onyxia, VoA).
- **Конструктор рейду (10 / 25 чол.):**
  - Перетягування гравців між групами 1–5 і резервом, авто-групи, таблиця аудиту всього складу, імпорт/експорт складу з WoW (`WIRAID;` / `WIPLAN2;`).
  - **Матриця 14 синергій WotLK 3.3.5a:** БЛ/Героїзм, БР, Паладини, Лапа, Стійкість, Інтелект, Горн/Крик, Репленішмент, СПД баф, Спел Кріт +5%, Фіз Кріт +5%, Мілі Хаст +20%, Спел ДМГ +13%, Напул/Трікси.
- **Тактики босів (Кривава Королева Лана'тель і Сіндрагоса):**
  - Інтерактивна схема кімнати Лана'тель (`1000×680`) з фіксованими картками гравців (іконка класу, іконка спеку, 4 стилі бейджа укусу `B1–B5`, перемикач радіуса 6 ярдів, авто-розстановка по ролях і зонах, drag-swap).
  - **Планувальник укусів (`Bite 1 → Bite 5`):** пул кандидатів поруч із деревом хвиль, підсвічування ланцюжка вампіра, авто-розрахунок за Warmane ICC 25 метою (з урахуванням спеку, GS, штрафу за PvP-шмот і близькості на карті).
  - **Сейви по фазах** для Лана'тель і Сіндрагоси (`25 NM / 10 NM / 10 HC`) з урахуванням реальних КД WotLK (2 хв AM/DSac, 3 хв Fear Ward, 5 хв Mana Tide, 6 хв Hymn of Hope, 8 хв Divine Hymn/Tranquility) і наявності талантів.
  - Експорт готової схеми в **PNG (у буфер обміну для Discord або у файл)** та **текстом**.
- **Гільдії та бої гільдії:** триграмний пошук по всіх гільдіях реалму, фільтри за класом/спеком/роллю/званням/онлайном, пакетне сканування гравців, історія босів із Warmane PvE Ladder.
- **Консул Лут:** черги на ключові предмети ICC/RS, підказка актуального слота гравця з кешу, лічильник «сухих» рейдів, лог вбивств і планувальник подій.
- **Системний трей і гаряча клавіша:** показ/приховування по `Alt+I`, закріплення поверх вікон, регулювання прозорості, автозапуск Windows (опційно).

### Ігровий аддон (`WarmaneInspector`)

- **Бічна панель аудиту** поруч зі стандартним `InspectFrame` (жива перевірка екіпірування в грі + кнопка відкриття в оверлеї та звіту в чат).
- **Тултіпи гравців:** GS, iLvl, оцінка аудиту, спек, чарки/гнізда/PvP із `SyncDB.lua` або живого огляду.
- **Вікно аддона (`/wi`):**
  - Вкладки: **Ціль**, **Рейд** (поточна група/рейд + пакетний огляд), **Збір рейду** (інвайт відсутніх за планом з оверлею, автоконверт у рейд, автоматичне розкладання груп `SetRaidSubgroup` / `SwapRaidSubgroup`, експорт поточного складу `WIRAID;` назад в оверлей), **Пуги** (журнал вхідних шепотів для швидкої перевірки), **База** (пошук по `SyncDB.lua`).
- **Локалізація аддона:** українська та англійська, перемикання наживо (`/wi lang ua` / `en` / `auto`).

| Команда у WoW             | Дія                                              |
| :------------------------ | :----------------------------------------------- |
| `/wi` (`/warmane`)        | Відкрити або закрити головне вікно аддона        |
| `/wi <Нік>`               | Надіслати гравця в оверлей через Pixel Beacon    |
| `/wi target` (`/wi t`)    | Надіслати поточну ціль в оверлей                 |
| `/wi raid`                | Відкрити вкладку аудиту поточного рейду          |
| `/wi builder` (`/wi inv`) | Відкрити вкладку збору рейду (інвайти та групи)  |
| `/wi pugs`                | Відкрити журнал вхідних шепотів                  |
| `/wi sync`                | Відкрити базу гравців із `SyncDB.lua`            |
| `/wi lang ua\|en\|auto`   | Змінити мову аддона без `/reload`                |
| `/wi tooltip`             | Увімкнути або вимкнути доповнення тултіпів       |
| `/wi minimap`             | Показати або сховати кнопку біля мінікарти       |

---

## Структура репозиторію

```text
WarmaneInspector-335a/
├── README.md / README.en.md          # Документація українською та англійською
├── CHANGELOG.md                      # Історія змін
├── ARCHITECTURE.md                   # Архітектура Rust-бекенду, UI та мосту з WoW
├── AGENTS.md / CLAUDE.md / GEMINI.md # Правила роботи над проєктом
├── LICENSE                           # Ліцензія MIT
├── docs/                             # STATUS, ROADMAP, FEATURES, DATA, UI, DECISIONS, IDEAS, HANDOFF, sessions/
├── screenshots/                      # Скріншоти оверлею й аддона для README
├── package.json                      # Скрипти Tauri CLI (dev / build)
├── Start-WarmaneInspector.bat        # Швидкий запуск портативного EXE
├── addon/
│   └── WarmaneInspector/             # Аддон WoW 3.3.5a (Interface 30300, копіюється в AddOns)
│       ├── WarmaneInspector.toc      # Маніфест (v3.3.2)
│       ├── WarmaneInspector.lua      # Аудит, Pixel Beacon, вікно /wi, zero-taint меню
│       ├── Locales.lua               # Локалізація UA / EN
│       └── SyncDB.lua                # Порожній шаблон (оновлюється оверлеєм)
├── ui/                               # Фронтенд оверлею (vanilla HTML/CSS/JS без бандлерів)
│   ├── index.html
│   ├── styles.css
│   ├── app.js                        # Інспект, Гільдії, Конструктор рейду, Консул Лут
│   ├── tactics.js                    # Тактики босів (Лана'тель, Сіндрагоса), PNG/текст-експорт
│   ├── tauriBridge.js                # Міст IPC Tauri v2
│   └── assets/                       # Іконки й графіка інтерфейсу
└── src-tauri/                        # Бекенд Tauri v2 (pure Rust)
    ├── Cargo.toml / tauri.conf.json
    ├── icons/
    └── src/
        ├── main.rs                   # Tauri-команди, трей, гарячі клавіші, фонові воркери
        ├── armory.rs                 # Парсер Warmane Armory, CavernOfTime, ролі й утіліті
        ├── audit.rs                  # Правила аудиту чарок, гнізд, камінців і PvP
        ├── gearscore.rs              # Формули GearScore 3.3.5a
        ├── addon_sync.rs             # Встановлення аддона, генерація SyncDB.lua, парсер SavedVariables
        ├── win32_bridge.rs           # Win32 GDI Pixel Beacon, фокус вікна, прозорість, автозапуск
        ├── store.rs                  # Локальне сховище (data/cache.json, raid-plan.json, config.json)
        ├── paths.rs                  # Портативний каталог data/ та пошук клієнтів WoW
        ├── trigram.rs                # Триграмний пошук по гільдіях і персонажах
        ├── loot_council.rs           # Каталог предметів і логіка Консул Луту
        ├── wotlk_raids.rs            # Досягнення й прогрес рейдів WotLK
        └── tests.rs                  # Юніт-тести ролей, аудиту, парсингу й синхронізації
```

---

## Збірка з вихідників і підтримка проєкту

Вимоги для Windows: **Rust (MSVC toolchain)**, **Visual Studio C++ Build Tools** (Developer PowerShell for VS), **Node.js 20+**, **Edge WebView2 Runtime**.

### Клонування та збірка

```powershell
git clone https://github.com/modcraft-lab/WarmaneInspector-335a.git
cd WarmaneInspector-335a

# Встановити Tauri CLI
npm install

# Запуск у режимі розробки (використовує <repoRoot>\data\)
npm run dev

# Релізна портативна збірка (аддон із addon/WarmaneInspector вшивається автоматично)
npm run build
```

Готовий бінарник створюється за шляхом:

```text
src-tauri\target\release\WarmaneInspector.exe
```

Для запуску в портативному режимі скопіюйте його в окрему папку (наприклад, `dist-portable\WarmaneInspector.exe` — поруч створиться `data/`). Якщо використовуєте кілька клієнтів WoW одночасно, додаткові шляхи можна передати через змінну середовища `WARMANE_EXTRA_WOW_PATHS` (через `;`).

### Перевірка та порядок внесення змін

1. Перед початком роботи прочитайте [AGENTS.md](AGENTS.md), [docs/STATUS.md](docs/STATUS.md) і [docs/DECISIONS.md](docs/DECISIONS.md).
2. Правки аддона вносьте лише в [`addon/WarmaneInspector/`](addon/WarmaneInspector/) (після змін підніміть `Version` у `WarmaneInspector.toc` і перезберіть EXE).
3. Перевірте синтаксис фронтенду та офлайн-тести Rust:
   ```powershell
   node --check ui/app.js
   node --check ui/tactics.js
   cargo test --manifest-path src-tauri\Cargo.toml test_all_30_wotlk_specs_roles_and_hybrids
   cargo test --manifest-path src-tauri\Cargo.toml test_parse_single_spec_talents_html
   ```
4. Зафіксуйте зміни в [CHANGELOG.md](CHANGELOG.md), оновіть [docs/STATUS.md](docs/STATUS.md) та додайте запис у `docs/sessions/`.
5. Для публікації нової версії в GitHub Releases запакуйте `WarmaneInspector.exe` + `addon/WarmaneInspector/` + `README*`/`CHANGELOG.md`/`LICENSE` (без `data/`) та окремий ZIP із `addon/WarmaneInspector/` із файлом контрольних сум `SHA256SUMS.txt`.

---

## Ліцензія

Поширюється за ліцензією [MIT](LICENSE).
