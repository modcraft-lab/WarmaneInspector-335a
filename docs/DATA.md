# Дані та формати

Усі файли локальних даних користувача зберігаються в `<exeDir>/data/` (у портативному режимі) або `<repoRoot>/data/` (у dev-режимі) і виключені з git через `.gitignore`.

## 1. Файли у `data/` (`src-tauri/src/store.rs`)

| Файл | Призначення |
| :--- | :--- |
| `config.json` | Налаштування: реалм/гільдія за замовчуванням, шлях до WoW, гаряча клавіша (`Alt+I`), прозорість, `alwaysOnTop`, автозапуск, історія останніх перевірок |
| `cache.json` | Локальний кеш: `players` (профілі Armory + аудит + таланти), `items` (базові метадані предметів), `tooltips` (тултіпи з чарками/гніздами), `spells` (тултіпи спелів) |
| `raid-plan.json` | Поточний склад Конструктора рейду (`title`, `size`, `realm`, `members[]`) і стан тактик (`tactics.bql`, `tactics.sindra`, `tactics.badgeStyle`) |
| `guild-index.json` | Індекс актуальних гільдій реалму з Warmane PvE Ladder для триграмного пошуку |
| `guild-notes.json` | Гільдійні та офіцерські нотатки, імпортовані з `SavedVariables\WarmaneInspector.lua` |
| `loot-council.json` | Черги Консул Луту (`queues`), лог вбивств (`killLog`), сухі КД (`dryStreaks`), події календаря, To-Do, правила |
| `runtime.log` | Журнал подій і таймінгів запитів (авторотація при перевищенні 256 КБ) |
| `webview-profile/` | Окремий профіль Edge WebView2 |

## 2. Формат `tactics` у `raid-plan.json`

Зворотна сумісність обов'язкова (`ui/tactics.js` — `ensureTacticsState()`):
- `tactics.activeBoss`: `"bql"` або `"sindra"`.
- `tactics.badgeStyle`: `"tag"` | `"corner"` | `"tab"` | `"dot"`.
- `tactics.bql.positions[playerLower]`: `{ name, slotId, x, y }` (відсоткові координати в арені `1000×680`).
- `tactics.bql.saves`: `am[4]`, `fly1.{dsac[1], mana[2], hymn[1]}`, `fly2.{dsac[1], mana[2], hymn[1]}`, `fear.{self1[2], shadow1[1], self2[1], shadow2[1]}`.
- `tactics.bql.bites`: `w1[1]`, `w2[1]`, `w3[2]`, `w4[4]`, `w5[8]`, `srcOverrides`.
- `tactics.sindra`: `difficulty` (`"25nm"` | `"10nm"` | `"10hc"`), `saves` (`am[4]`, `p1`, `p2`), `notes`.

## 3. Обмін між оверлеєм і WoW (`addon_sync.rs`, `WarmaneInspector.lua`)

### `SyncDB.lua` (оверлей → гра)

Записується в `<WoW>\Interface\AddOns\WarmaneInspector\SyncDB.lua`. Містить глобальну таблицю `WarmaneInspector_SyncDB`:
- `realm`, `guild`, `syncedAt`, `players[lowerName]` (`gs`, `ilvl`, `grade`, `score`, `missEnch`, `missGem`, `pvp`, `spec`, `profs`, `badges`, `ach`), `raidPlan` (`title`, `size`, `updatedAt` у Unix-секундах, `members[]`).
- У репозиторії `addon/WarmaneInspector/SyncDB.lua` — чиста порожня заглушка на 2 рядки.

### Текстові коди складу (`WIRAID;` та `WIPLAN2;`)

Роздільник полів `;` (а не `|`, оскільки поле вводу WoW 3.3.5a екранує `|` у `||`):
- З WoW в оверлей: `WIRAID;<Realm>;<10|25>;<Title>;<Name:Class:RoleCode:Group:GS:Spec,...>`
- З оверлею в WoW: `WIPLAN2;<Title>;<10|25>;<Name:Class:RoleCode:Group:GS:Spec,...>`

### Pixel Beacon (`win32_bridge.rs` ↔ `WarmaneInspector.lua`)

- Верхня ліва смуга вікна WoW (`1200×24 px`), кодування 3 біти на клітинку (канали R/G/B ≥ 128).
- 4 клітинки преамбули: Magenta `(1,0,1)`, Cyan `(0,1,1)`, Yellow `(1,1,0)`, Green `(0,1,0)`.
- Кожен байт кодується 3 клітинками (8 біт + 1 інвертований контрольний біт парності `1 - bit7`).
- Payload: `[len][UTF-8 "Name:RealmCode"][checksum]`, де `checksum = ((len*31 + sum_i) + 165) % 256`; коди реалмів: `L` = Lordaeron, `I` = Icecrown, `O` = Onyxia, `B` = Blackrock.

### `SavedVariables\WarmaneInspector.lua` (гра → оверлей)

Аддон пише таблицю `WarmaneInspectorDB.guildExport[realm:guild]` із TSV-рядками (`name\trankIndex\trank\tpublicNote\tofficerNote`). Оверлей відстежує зміну файлу та імпортує нотатки в `guild-notes.json`.

## 4. Зовнішні джерела й кешування (`armory.rs`)

- Дозволені хости: `armory.warmane.com`, `wotlk.cavernoftime.com`, `cdn.warmane.com`, `cdn.cavernoftime.com`.
- Предмети без даних у `cavernoftime` (порожній `$utilGrp.regItem(id, 0, {}, 2)`) позначаються `Item #<id>` зі збереженням іконки Armory.
- Кеш `get_cached_players_summary` передає у фронтенд `name`, `class`, `classColor`, `classIcon`, `gs`, `spec`, `specIcon`, `talentSplit`, `role`, `pvpCount`, `auditGrade`, `utilities`, `equip`.
