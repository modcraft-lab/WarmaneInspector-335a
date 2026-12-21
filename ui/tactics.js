/* Warmane Raid Inspector — Boss Tactics Studio (BQL & Sindragosa)
 * Unified dark WotLK raid-frame styling (zero black/white text clash, zero truncated nicknames),
 * Interactive Side-by-Side Bite Planner (Live Candidate Pool + 3-column Full-Name Bite Tree + Lineage Spotlight),
 * 25-Player Grid Modal for Phase Saves, and crisp HD PNG/Text Export.
 */
(function () {
  const DEFAULT_ICON = 'https://cdn.warmane.com/wotlk/icons/medium/inv_misc_questionmark.jpg';

  // Vivid solid WoW class fills tuned for >= 4.5:1 contrast with UNIFORM crisp white (#ffffff) text!
  const CLASS_THEME = {
    warrior:        { solid: '#8b633c', border: '#c79c6e', stripe: '#c79c6e', text: '#e2be96', labelUa: 'Воїн' },
    paladin:        { solid: '#b8427c', border: '#f58cba', stripe: '#f58cba', text: '#f9a8d4', labelUa: 'Паладин' },
    hunter:         { solid: '#4f7d1f', border: '#abd473', stripe: '#abd473', text: '#bef264', labelUa: 'Хант' },
    rogue:          { solid: '#917a04', border: '#fde047', stripe: '#fff569', text: '#fef08a', labelUa: 'Рога' },
    priest:         { solid: '#62738a', border: '#e2e8f0', stripe: '#e2e8f0', text: '#f8fafc', labelUa: 'Пріст' },
    'death knight': { solid: '#ad1b36', border: '#fb7185', stripe: '#e11d48', text: '#fb7185', labelUa: 'ДК' },
    shaman:         { solid: '#0c5db3', border: '#60a5fa', stripe: '#2563eb', text: '#60a5fa', labelUa: 'Шаман' },
    mage:           { solid: '#157cb3', border: '#69ccf0', stripe: '#38bdf8', text: '#7dd3fc', labelUa: 'Маг' },
    warlock:        { solid: '#674fb0', border: '#b49ef0', stripe: '#8b5cf6', text: '#c4b5fd', labelUa: 'Варлок' },
    druid:          { solid: '#be5405', border: '#fb923c', stripe: '#f97316', text: '#fdba74', labelUa: 'Друїд' },
  };

  function getClassTheme(info) {
    const clsKey = String(info?.class || '').trim().toLowerCase();
    if (CLASS_THEME[clsKey]) return CLASS_THEME[clsKey];
    const hex = String(info?.classColor || '').toUpperCase();
    if (hex === '#0070DE') return CLASS_THEME.shaman;
    if (hex === '#C41F3B') return CLASS_THEME['death knight'];
    if (hex === '#F58CBA') return CLASS_THEME.paladin;
    if (hex === '#FFFFFF') return CLASS_THEME.priest;
    if (hex === '#FFF569') return CLASS_THEME.rogue;
    if (hex === '#ABD473') return CLASS_THEME.hunter;
    if (hex === '#69CCF0') return CLASS_THEME.mage;
    if (hex === '#9482C9') return CLASS_THEME.warlock;
    if (hex === '#FF7D0A') return CLASS_THEME.druid;
    if (hex === '#C79C6E') return CLASS_THEME.warrior;
    return { solid: '#475569', border: '#94a3b8', stripe: '#64748b', text: '#e2e8f0', labelUa: '' };
  }

  function getEffectiveMemberRole(m) {
    if (!m) return 'melee';
    if (typeof window.resolveWotlkMemberRole === 'function') {
      const info = m.name ? lookupPlayerInfo(m.name) : m;
      const merged = {
        ...info,
        ...m,
        class: m.class || info?.class || '',
        spec: m.spec || info?.spec || '',
      };
      return window.resolveWotlkMemberRole(merged);
    }
    if (m.roleLocked && ['tank', 'healer', 'melee', 'ranged'].includes(m.role)) {
      return m.role;
    }
    const info = lookupPlayerInfo(m.name);
    const cls = String(m.class || info?.class || '').toLowerCase();
    const spec = String(m.spec || info?.spec || '').toLowerCase();
    if (['mage', 'warlock', 'hunter'].includes(cls)) return 'ranged';
    if (cls === 'rogue') return 'melee';
    if (spec.includes('protection') || spec.includes('blood')) return 'tank';
    if (spec.includes('restoration') || spec.includes('holy') || spec.includes('discipline')) return 'healer';
    if (spec.includes('elemental') || spec.includes('balance') || spec.includes('shadow')) return 'ranged';
    if (spec.includes('enhancement') || spec.includes('feral') || spec.includes('retribution') || spec.includes('fury') || spec.includes('arms') || spec.includes('frost') || spec.includes('unholy')) {
      return 'melee';
    }
    if (['tank', 'healer', 'melee', 'ranged'].includes(m.role)) return m.role;
    return cls === 'priest' ? 'healer' : 'melee';
  }

  function getMemberUtilities(m) {
    const cls = String(m?.class || '').trim().toLowerCase();
    const spec = String(m?.spec || '').trim().toLowerCase();
    const low = String(m?.name || '').trim().toLowerCase();
    const cached = low ? state.cachedPlayersMap?.[low] : null;
    const cachedSpec = String(cached?.spec || '').trim().toLowerCase();
    const sameSpec = Boolean(cached?.utilities && (!spec || !cachedSpec || spec === cachedSpec));
    if (sameSpec) {
      return {
        am: Boolean(cached.utilities.am),
        dsac: Boolean(cached.utilities.dsac),
        dg: Boolean(cached.utilities.dg),
        manaTide: Boolean(cached.utilities.manaTide),
        ps: Boolean(cached.utilities.ps),
        gs: Boolean(cached.utilities.gs),
        amz: Boolean(cached.utilities.amz),
        tranq: Boolean(cached.utilities.tranq || cls === 'druid'),
        impTranq: Boolean(cached.utilities.impTranq),
        fearWard: Boolean(cached.utilities.fearWard || cls === 'priest'),
        hasTalents: Boolean(cached.utilities.hasTalents),
      };
    }
    return {
      am: cls === 'paladin' && spec.includes('holy'),
      dsac: cls === 'paladin' && (spec.includes('protection') || spec.includes('holy')),
      dg: cls === 'paladin' && (spec.includes('protection') || spec.includes('holy')),
      manaTide: cls === 'shaman' && spec.includes('restoration'),
      ps: cls === 'priest' && spec.includes('discipline'),
      gs: cls === 'priest' && spec.includes('holy'),
      amz: false,
      tranq: cls === 'druid',
      impTranq: false,
      fearWard: cls === 'priest',
      hasTalents: false,
    };
  }

  // Mathematically spaced for 1000x680 arena: every pair satisfies dX >= 15.7% (same row) and dY >= 9.0% (same column).
  // Card size is derived from these distances in computeMapCardGeometry() (now ~13.1% x 5.9%, was 11.4% x 5.3%).
  const BOSS_META = {
    bql: {
      key: 'bql',
      title: "Кривава Королева Лана'тель",
      shortTitle: "Лана'тель 25 HC",
      slots: [
        // Altar / Tanks (North, Lana at y=24.2%)
        { id: 'mt', label: 'MT', zone: 'Танк', role: 'tank', x: 50, y: 6.2 },
        { id: 'ot', label: 'OT', zone: 'Танк', role: 'tank', x: 50, y: 15.2 },
        // Melee directly behind boss (Feral Cat / Rogues priority)
        { id: 'mc1', label: 'Мілі Ц', zone: 'Мілі Ц', role: 'melee', x: 50, y: 33.4 },
        { id: 'mc2', label: 'Мілі Ц', zone: 'Мілі Ц', role: 'melee', x: 50, y: 42.4 },
        // Symmetrical Melee Flanks + Outer/Trapper Wings (Left <-> Right alternating)
        { id: 'ml2', label: 'Мілі Л', zone: 'Мілі Л', role: 'melee', x: 29, y: 19.8 },
        { id: 'mr2', label: 'Мілі П', zone: 'Мілі П', role: 'melee', x: 71, y: 19.8 },
        { id: 'ml3', label: 'Мілі Л', zone: 'Мілі Л', role: 'melee', x: 29, y: 29.1 },
        { id: 'mr3', label: 'Мілі П', zone: 'Мілі П', role: 'melee', x: 71, y: 29.1 },
        { id: 'ml1', label: 'Мілі Л', zone: 'Мілі Л', role: 'melee', x: 29, y: 10.5 },
        { id: 'mr1', label: 'Мілі П', zone: 'Мілі П', role: 'melee', x: 71, y: 10.5 },
        { id: 'ml4', label: 'Крило Л', zone: 'Мілі Л', role: 'melee', x: 11.5, y: 19.8 },
        { id: 'mr4', label: 'Крило П', zone: 'Мілі П', role: 'melee', x: 88.5, y: 19.8 },
        // Center Island (Healers + overflow Aura/Totem Casters when <5 healers)
        { id: 'h1', label: 'Хіл 1', zone: 'Центр', role: 'healer', x: 40.5, y: 57.5 },
        { id: 'h2', label: 'Хіл 2', zone: 'Центр', role: 'healer', x: 59.5, y: 57.5 },
        { id: 'h3', label: 'Хіл 3', zone: 'Центр', role: 'healer', x: 50, y: 68.5 },
        { id: 'h4', label: 'Центр 4', zone: 'Центр', role: 'healer', x: 40.5, y: 79.5 },
        { id: 'h5', label: 'Центр 5', zone: 'Центр', role: 'healer', x: 59.5, y: 79.5 },
        // Symmetrical Left & Right Ranged Zones (РДД ЛІВО / РДД ПРАВО)
        { id: 'rm2', label: 'РДД Л', zone: 'РДД Л', role: 'ranged', x: 24.5, y: 52.5 },
        { id: 'rm3', label: 'РДД П', zone: 'РДД П', role: 'ranged', x: 75.5, y: 52.5 },
        { id: 'rm1', label: 'РДД Л', zone: 'РДД Л', role: 'ranged', x: 8.8, y: 52.5 },
        { id: 'rm4', label: 'РДД П', zone: 'РДД П', role: 'ranged', x: 91.2, y: 52.5 },
        { id: 'rl2', label: 'РДД Л', zone: 'РДД Л', role: 'ranged', x: 24.5, y: 67.5 },
        { id: 'rl3', label: 'РДД П', zone: 'РДД П', role: 'ranged', x: 75.5, y: 67.5 },
        { id: 'rl1', label: 'РДД Л', zone: 'РДД Л', role: 'ranged', x: 8.8, y: 67.5 },
        { id: 'rl4', label: 'РДД П', zone: 'РДД П', role: 'ranged', x: 91.2, y: 67.5 },
        { id: 'ru1', label: 'РДД Л', zone: 'РДД Л', role: 'ranged', x: 24.5, y: 82.5 },
        { id: 'ru2', label: 'РДД П', zone: 'РДД П', role: 'ranged', x: 75.5, y: 82.5 },
      ],
    },
    sindra: {
      key: 'sindra',
      title: 'Сіндрагоса',
      shortTitle: 'Сіндрагоса',
    },
  };

  const SPELL_ICONS = {
    am: 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_auramastery.jpg',
    dsac: 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_powerwordbarrier.jpg',
    mana: 'https://cdn.warmane.com/wotlk/icons/medium/spell_frost_summonwaterelemental.jpg',
    hymn: 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_divinehymn.jpg',
    fear: 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_excorcism.jpg',
  };

  const BQL_SAVE_SECTIONS = [
    {
      id: 'bql_am',
      title: 'Мастер аур / Aura Mastery',
      cdBadge: 'КД 2 хв',
      icon: SPELL_ICONS.am,
      rows: [
        { path: ['am', 0], label: 'MA 1', prefer: ['paladin'], saveKind: 'am', count: 1, groupKey: 'am' },
        { path: ['am', 1], label: 'MA 2', prefer: ['paladin'], saveKind: 'am', count: 1, groupKey: 'am' },
        { path: ['am', 2], label: 'MA 3', prefer: ['paladin'], saveKind: 'am', count: 1, groupKey: 'am' },
        { path: ['am', 3], label: 'MA 4', prefer: ['paladin'], saveKind: 'am', count: 1, groupKey: 'am' },
      ],
    },
    {
      id: 'bql_fly1',
      title: 'Перша взльотка / First Fly (~2:00)',
      cdBadge: '1-ша фаза',
      icon: SPELL_ICONS.dsac,
      rows: [
        { path: ['fly1', 'dsac'], label: 'Дісак (КД 2хв)', prefer: ['paladin'], saveKind: 'dsac', count: 1 },
        { path: ['fly1', 'mana'], label: 'Мана (5хв/6хв)', prefer: ['shaman', 'priest'], saveKind: 'mana', count: 2 },
        { path: ['fly1', 'hymn'], label: 'ХП Гімн (КД 8хв)', prefer: ['priest'], saveKind: 'hymn', count: 1 },
      ],
    },
    {
      id: 'bql_fly2',
      title: 'Друга взльотка / Second Fly (~4:00)',
      cdBadge: '2-га фаза',
      icon: SPELL_ICONS.hymn,
      rows: [
        { path: ['fly2', 'dsac'], label: 'Дісак (КД 2хв)', prefer: ['paladin'], saveKind: 'dsac', count: 1 },
        { path: ['fly2', 'mana'], label: 'Мана (5хв/6хв)', prefer: ['priest', 'shaman'], saveKind: 'mana', count: 2 },
        { path: ['fly2', 'hymn'], label: 'ХП Гімн (КД 8хв)', prefer: ['priest'], saveKind: 'hymn', count: 1 },
      ],
    },
    {
      id: 'bql_fear',
      title: 'Фірвард / Fear Ward',
      cdBadge: 'КД 3 хв',
      icon: SPELL_ICONS.fear,
      rows: [
        { path: ['fear', 'self1'], label: '1-й на себе / MD', prefer: ['priest'], saveKind: 'fear_self', count: 2 },
        { path: ['fear', 'shadow1'], label: '1-й на тіні', prefer: ['priest'], saveKind: 'fear_shadow', count: 1 },
        { path: ['fear', 'self2'], label: '2-й на себе / MD', prefer: ['priest'], saveKind: 'fear_self', count: 1 },
        { path: ['fear', 'shadow2'], label: '2-й на тіні', prefer: ['priest'], saveKind: 'fear_shadow', count: 1 },
      ],
    },
  ];

  const SINDRA_SAVE_SECTIONS = [
    {
      id: 'sindra_am',
      title: 'Мастер аур / Frost Aura Mastery',
      cdBadge: 'КД 2 хв',
      icon: SPELL_ICONS.am,
      rows: [
        { path: ['am', 0], label: 'MA 1', prefer: ['paladin'], saveKind: 'am', count: 1, groupKey: 'am' },
        { path: ['am', 1], label: 'MA 2', prefer: ['paladin'], saveKind: 'am', count: 1, groupKey: 'am' },
        { path: ['am', 2], label: 'MA 3', prefer: ['paladin'], saveKind: 'am', count: 1, groupKey: 'am' },
        { path: ['am', 3], label: 'MA 4', prefer: ['paladin'], saveKind: 'am', count: 1, groupKey: 'am' },
      ],
    },
    {
      id: 'sindra_p1',
      title: 'Фаза 1 (Взльотки / Блістерінг)',
      cdBadge: 'До 35%',
      icon: SPELL_ICONS.dsac,
      rows: [
        { path: ['p1', 'dsac1'], label: 'Дісак 1 (2хв)', prefer: ['paladin'], saveKind: 'dsac', count: 1, groupKey: 'p1_dsac' },
        { path: ['p1', 'dsac2'], label: 'Дісак 2 (2хв)', prefer: ['paladin'], saveKind: 'dsac', count: 1, groupKey: 'p1_dsac' },
        { path: ['p1', 'mana'], label: 'Мана (5хв/6хв)', prefer: ['shaman', 'priest'], saveKind: 'mana', count: 2 },
        { path: ['p1', 'hymn'], label: 'ХП Гімн (8хв)', prefer: ['priest'], saveKind: 'hymn', count: 1 },
      ],
    },
    {
      id: 'sindra_p2',
      title: 'Фаза 2 (<35% • Без взльоток)',
      cdBadge: '< 35% HP',
      icon: SPELL_ICONS.hymn,
      rows: [
        { path: ['p2', 'dsac1'], label: 'Дісак 1 (2хв)', prefer: ['paladin'], saveKind: 'dsac', count: 1, groupKey: 'p2_dsac' },
        { path: ['p2', 'dsac2'], label: 'Дісак 2 (2хв)', prefer: ['paladin'], saveKind: 'dsac', count: 1, groupKey: 'p2_dsac' },
        { path: ['p2', 'mana'], label: 'Мана (5хв/6хв)', prefer: ['shaman', 'priest'], saveKind: 'mana', count: 2 },
        { path: ['p2', 'hymn1'], label: 'Гімн / Tranq 1 (8хв)', prefer: ['priest', 'druid'], saveKind: 'hymn_tranq', count: 1, groupKey: 'p2_hymn' },
        { path: ['p2', 'hymn2'], label: 'Гімн / Tranq 2 (8хв)', prefer: ['priest', 'druid'], saveKind: 'hymn_tranq', count: 1, groupKey: 'p2_hymn' },
        { path: ['p2', 'tank'], label: 'Танк-сейв (PS/GS/HoS)', prefer: ['priest', 'paladin'], saveKind: 'tank_save', count: 1 },
      ],
    },
  ];

  const WAVE_META = {
    1: { color: '#ef4444', time: '0:15', sub: '1 вампір' },
    2: { color: '#f97316', time: '1:15', sub: '2 вампіри' },
    3: { color: '#eab308', time: '2:15', sub: '4 вампіри' },
    4: { color: '#ec4899', time: '3:15', sub: '8 вампірів' },
    5: { color: '#a855f7', time: '4:15', sub: '16 вампірів' },
  };

  // Runtime transient UI state (never holds detached references to state.raidPlan!)
  const ui = {
    modalTarget: null,         // descriptor for #rtPlayerModal (Saves & manual Bite-Source override)
    activeBiteSlot: { wave: 1, pairIdx: 0 }, // focused target slot in the Side-by-Side Bite Planner
    biteSlotManuallyPicked: false,
    bitePoolFilter: 'dps',     // 'dps' | 'all'
    spotlightLow: '',          // hovered player lowercase name -> highlights full vampire lineage + map token
    hoveredPair: null,         // { srcs: Set<low>, dsts: Set<low> }
    drag: null,
    resetArmedTimer: null,
    wired: false,
    arenaResizeObserver: null,
    arenaFitRaf: 0,
  };

  // ===========================================================================
  // MAP CARD GEOMETRY & NICKNAME AUTO-FIT
  // WoW 3.3.5a: нік = 2..12 літер (перша велика). Розмір картки на карті рахується
  // з координат слотів (мінімальна відстань між сусідами мінус безпечний зазор),
  // шрифт ніка — максимальний, що влазить у картку; довші/ширші ніки плавно
  // зменшуються, а в крайньому разі стискаються по ширині — верстка не ламається.
  // ===========================================================================
  const WOW_NAME_MAX_LEN = 12;
  const MAP_CARD_LIMITS = {
    minGapXPct: 2.6,     // мін. чистий зазор між сусідніми картками по горизонталі (% ширини карти)
    minGapYPct: 3.0,     // по вертикалі (знизу висить бейдж B1..B5)
    edgeMarginPct: 2.2,  // відступ від бічних стін зали (+ виступ круглих іконок)
    minWPct: 11.4,       // старий розмір — нижня межа
    minHPct: 5.3,
    maxWPct: 13.2,       // верхня межа «розтягування»
    maxHPct: 5.9,
    fontByW: 0.12,       // макс. шрифт ніка = min(ширинаКартки*0.12, висотаКартки*0.44)
    fontByH: 0.44,
    minFontPx: 9,        // нижче не зменшуємо — далі лише стискання по ширині
    iconReservePx: 12,   // ліві круглі іконки класу/спеку заходять у картку — резерв симетрично з обох боків
  };
  const NICK_FONT_WEIGHT = 700; // Segoe UI Bold: 800 у Windows підміняється на Black, який «запливає» на дрібних розмірах

  // Варіанти бейджа укусу на карті: corner | tab | tag | dot
  const BITE_BADGE_STYLES = ['corner', 'tab', 'tag', 'dot'];
  const DEFAULT_BITE_BADGE_STYLE = 'tag';
  function getBiteBadgeStyle() {
    const forced = window.__rtBadgeStyle;
    if (BITE_BADGE_STYLES.includes(forced)) return forced;
    const saved = state.raidPlan?.tactics?.badgeStyle;
    return BITE_BADGE_STYLES.includes(saved) ? saved : DEFAULT_BITE_BADGE_STYLE;
  }
  const BITE_TAB_W = 26; // ширина правого «язичка» у стилі tab (px карти)

  function mixHex(hex, other, k) {
    const a = String(hex).replace('#', '');
    const b = String(other).replace('#', '');
    const ch = (h, i) => parseInt(h.slice(i, i + 2), 16);
    const out = [0, 2, 4].map((i) => Math.round(ch(a, i) * (1 - k) + ch(b, i) * k).toString(16).padStart(2, '0'));
    return `#${out.join('')}`;
  }
  const NICK_FONT_FAMILY = '"Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif';
  let mapCardGeomCache = null;

  function computeMapCardGeometry() {
    if (mapCardGeomCache) return mapCardGeomCache;
    const L = MAP_CARD_LIMITS;
    const slots = BOSS_META.bql.slots;
    let w = L.maxWPct;
    // Ширина: сусіди, що перекриваються по вертикалі (той самий «ряд»)
    for (let i = 0; i < slots.length; i++) {
      const a = slots[i];
      w = Math.min(w, 2 * (Math.min(a.x, 100 - a.x) - L.edgeMarginPct));
      for (let j = i + 1; j < slots.length; j++) {
        const b = slots[j];
        if (Math.abs(a.y - b.y) < L.maxHPct) w = Math.min(w, Math.abs(a.x - b.x) - L.minGapXPct);
      }
    }
    w = Math.max(L.minWPct, w);
    let h = L.maxHPct;
    // Висота: сусіди, що перекриваються по горизонталі (та сама «колонка») з уже відомою шириною
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i];
        const b = slots[j];
        if (Math.abs(a.x - b.x) < w) h = Math.min(h, Math.abs(a.y - b.y) - L.minGapYPct);
      }
    }
    h = Math.max(L.minHPct, h);
    mapCardGeomCache = { wPct: Number(w.toFixed(2)), hPct: Number(h.toFixed(2)) };
    return mapCardGeomCache;
  }

  function getMapNickMaxFontPx(cardWpx, cardHpx) {
    const L = MAP_CARD_LIMITS;
    return Math.max(L.minFontPx, Math.min(cardWpx * L.fontByW, cardHpx * L.fontByH));
  }

  const nickMeasureCtx = document.createElement('canvas').getContext('2d');

  // Повертає { fontPx, scaleX }: найбільший шрифт <= maxFontPx, з яким нік влазить у maxTextW.
  // Якщо навіть на minFontPx не влазить — scaleX < 1 (горизонтальне стискання).
  function fitNickFont(name, maxTextW, maxFontPx, minFontPx = MAP_CARD_LIMITS.minFontPx, family = NICK_FONT_FAMILY, ctx = nickMeasureCtx) {
    const text = String(name || '');
    if (!text || maxTextW <= 0) return { fontPx: maxFontPx, scaleX: 1 };
    ctx.save();
    ctx.font = `${NICK_FONT_WEIGHT} ${maxFontPx}px ${family}`;
    const wAtMax = ctx.measureText(text).width * 1.03; // 3% запас на хінтинг/тінь
    ctx.restore();
    if (wAtMax <= maxTextW) return { fontPx: maxFontPx, scaleX: 1 };
    const fitted = Math.floor((maxFontPx * maxTextW / wAtMax) * 10) / 10;
    if (fitted >= minFontPx) return { fontPx: fitted, scaleX: 1 };
    const wAtMin = wAtMax * (minFontPx / maxFontPx);
    return { fontPx: minFontPx, scaleX: Math.max(0.6, maxTextW / wAtMin) };
  }

  // Довідка для РЛа/розробника: скільки «середніх» і «найширших» символів влазить на повному шрифті.
  function describeNickCapacity(textW, fontPx, family = NICK_FONT_FAMILY) {
    nickMeasureCtx.save();
    nickMeasureCtx.font = `${NICK_FONT_WEIGHT} ${fontPx}px ${family}`;
    const avg = nickMeasureCtx.measureText('Jujjamajujja').width / 12;
    const widest = nickMeasureCtx.measureText('Mmmmmmmmmmmm').width / 12;
    nickMeasureCtx.restore();
    return {
      fontPx: Number(fontPx.toFixed(1)),
      textW: Math.round(textW),
      typicalCharsAtFull: Math.floor(textW / (avg * 1.03)),
      widestCharsAtFull: Math.floor(textW / (widest * 1.03)),
      wowMaxLen: WOW_NAME_MAX_LEN,
    };
  }

  function applyArenaCardGeometryVars() {
    const stage = $('rtArenaStage');
    if (!stage) return;
    const g = computeMapCardGeometry();
    stage.style.setProperty('--rt-card-w', `${g.wPct}%`);
    stage.style.setProperty('--rt-card-h', `${g.hPct}%`);
  }

  function fitArenaTokenNames() {
    ui.arenaFitRaf = 0;
    const layer = $('rtArenaTokensLayer');
    if (!layer) return;
    const reserve = MAP_CARD_LIMITS.iconReservePx;
    let family = null;
    layer.querySelectorAll('.rt-token').forEach((tok) => {
      const nameEl = tok.querySelector('.rt-token-name');
      if (!nameEl) return;
      const tw = tok.clientWidth;
      const th = tok.clientHeight;
      if (!tw || !th) return;
      if (!family) family = getComputedStyle(nameEl).fontFamily || NICK_FONT_FAMILY;
      const maxFont = getMapNickMaxFontPx(tok.offsetWidth, tok.offsetHeight);
      const cs = getComputedStyle(tok);
      const pad = (parseFloat(cs.paddingLeft) || reserve) + (parseFloat(cs.paddingRight) || reserve);
      const textW = tw - pad;
      const fit = fitNickFont(nameEl.textContent, textW, maxFont, MAP_CARD_LIMITS.minFontPx, family);
      nameEl.style.fontSize = `${fit.fontPx}px`;
      nameEl.style.transform = fit.scaleX < 1 ? `scaleX(${fit.scaleX.toFixed(3)})` : '';
    });
  }

  function scheduleArenaNameFit() {
    if (ui.arenaFitRaf) return;
    ui.arenaFitRaf = requestAnimationFrame(fitArenaTokenNames);
  }

  function ensureArenaResizeObserver() {
    const stage = $('rtArenaStage');
    if (!stage || ui.arenaResizeObserver || typeof ResizeObserver !== 'function') return;
    ui.arenaResizeObserver = new ResizeObserver(() => scheduleArenaNameFit());
    ui.arenaResizeObserver.observe(stage);
  }

  // ===========================================================================
  // STATE NORMALIZATION & SAFE ACCESSORS
  // ===========================================================================
  function defaultBqlState() {
    return {
      positions: {},
      saves: {
        am: ['', '', '', ''],
        fly1: { dsac: [''], mana: ['', ''], hymn: [''] },
        fly2: { dsac: [''], mana: ['', ''], hymn: [''] },
        fear: { self1: ['', ''], shadow1: [''], self2: [''], shadow2: [''] },
      },
      bites: {
        w1: [''],
        w2: [''],
        w3: ['', ''],
        w4: ['', '', '', ''],
        w5: ['', '', '', '', '', '', '', ''],
        srcOverrides: {},
      },
    };
  }

  function defaultSindraState() {
    return {
      difficulty: '25nm',
      phase: 'p1',
      positionsP1: {},
      positionsP2: {},
      saves: {
        am: ['', '', '', ''],
        p1: { dsac1: [''], dsac2: [''], mana: ['', ''], hymn: [''] },
        p2: { dsac1: [''], dsac2: [''], mana: ['', ''], hymn1: [''], hymn2: [''], tank: [''] },
      },
      notes: "Ф2 (<35%): перші 6 брил у центр (1 б'ємо, 2 тримаємо, 3-5 б'ємо, 6 тримаємо), 7+ — ліво/право не під хвіст.",
    };
  }

  function padArr(arr, len) {
    const out = Array.isArray(arr) ? arr.slice(0, len).map(v => String(v || '').trim()) : [];
    while (out.length < len) out.push('');
    return out;
  }

  function ensureTacticsState() {
    if (!state.raidPlan) return null;
    if (!state.raidPlan.tactics || typeof state.raidPlan.tactics !== 'object') {
      state.raidPlan.tactics = {};
    }
    const t = state.raidPlan.tactics;
    if (t.activeBoss !== 'sindra') t.activeBoss = 'bql';
    if (typeof t.snapEnabled !== 'boolean') t.snapEnabled = true;
    if (typeof t.showRadius !== 'boolean') t.showRadius = false;

    const db = defaultBqlState();
    t.bql = (t.bql && typeof t.bql === 'object') ? t.bql : db;
    if (!t.bql.positions || typeof t.bql.positions !== 'object') t.bql.positions = {};
    // Keep snapped slot coordinates synchronized with the 1000x680 non-overlapping socket geometry!
    const slotMap = new Map(BOSS_META.bql.slots.map(s => [s.id, s]));
    for (const pos of Object.values(t.bql.positions)) {
      if (pos && pos.slotId && slotMap.has(pos.slotId)) {
        const sl = slotMap.get(pos.slotId);
        pos.x = sl.x;
        pos.y = sl.y;
      }
    }
    t.bql.saves = (t.bql.saves && typeof t.bql.saves === 'object') ? t.bql.saves : db.saves;
    t.bql.saves.am = padArr(t.bql.saves.am, 4);
    t.bql.saves.fly1 = t.bql.saves.fly1 || {};
    t.bql.saves.fly1.dsac = padArr(t.bql.saves.fly1.dsac, 1);
    t.bql.saves.fly1.mana = padArr(t.bql.saves.fly1.mana, 2);
    t.bql.saves.fly1.hymn = padArr(t.bql.saves.fly1.hymn, 1);
    t.bql.saves.fly2 = t.bql.saves.fly2 || {};
    t.bql.saves.fly2.dsac = padArr(t.bql.saves.fly2.dsac, 1);
    t.bql.saves.fly2.mana = padArr(t.bql.saves.fly2.mana, 2);
    t.bql.saves.fly2.hymn = padArr(t.bql.saves.fly2.hymn, 1);
    t.bql.saves.fear = t.bql.saves.fear || {};
    t.bql.saves.fear.self1 = padArr(t.bql.saves.fear.self1, 2);
    t.bql.saves.fear.shadow1 = padArr(t.bql.saves.fear.shadow1, 1);
    t.bql.saves.fear.self2 = padArr(t.bql.saves.fear.self2, 1);
    t.bql.saves.fear.shadow2 = padArr(t.bql.saves.fear.shadow2, 1);

    t.bql.bites = (t.bql.bites && typeof t.bql.bites === 'object') ? t.bql.bites : db.bites;
    t.bql.bites.w1 = padArr(t.bql.bites.w1, 1);
    t.bql.bites.w2 = padArr(t.bql.bites.w2, 1);
    t.bql.bites.w3 = padArr(t.bql.bites.w3, 2);
    t.bql.bites.w4 = padArr(t.bql.bites.w4, 4);
    t.bql.bites.w5 = padArr(t.bql.bites.w5, 8);
    if (!t.bql.bites.srcOverrides || typeof t.bql.bites.srcOverrides !== 'object') {
      t.bql.bites.srcOverrides = {};
    }

    const ds = defaultSindraState();
    t.sindra = (t.sindra && typeof t.sindra === 'object') ? t.sindra : ds;
    if (!['25nm', '10nm', '10hc'].includes(t.sindra.difficulty)) t.sindra.difficulty = '25nm';
    if (!['p1', 'p2'].includes(t.sindra.phase)) t.sindra.phase = 'p1';
    if (!t.sindra.positionsP1 || typeof t.sindra.positionsP1 !== 'object') t.sindra.positionsP1 = {};
    if (!t.sindra.positionsP2 || typeof t.sindra.positionsP2 !== 'object') t.sindra.positionsP2 = {};
    t.sindra.saves = (t.sindra.saves && typeof t.sindra.saves === 'object') ? t.sindra.saves : ds.saves;
    t.sindra.saves.am = padArr(t.sindra.saves.am, 4);
    t.sindra.saves.p1 = t.sindra.saves.p1 || {};
    t.sindra.saves.p1.dsac1 = padArr(t.sindra.saves.p1.dsac1, 1);
    t.sindra.saves.p1.dsac2 = padArr(t.sindra.saves.p1.dsac2, 1);
    t.sindra.saves.p1.mana = padArr(t.sindra.saves.p1.mana, 2);
    t.sindra.saves.p1.hymn = padArr(t.sindra.saves.p1.hymn, 1);
    t.sindra.saves.p2 = t.sindra.saves.p2 || {};
    t.sindra.saves.p2.dsac1 = padArr(t.sindra.saves.p2.dsac1, 1);
    t.sindra.saves.p2.dsac2 = padArr(t.sindra.saves.p2.dsac2, 1);
    t.sindra.saves.p2.mana = padArr(t.sindra.saves.p2.mana, 2);
    t.sindra.saves.p2.hymn1 = padArr(t.sindra.saves.p2.hymn1, 1);
    t.sindra.saves.p2.hymn2 = padArr(t.sindra.saves.p2.hymn2, 1);
    t.sindra.saves.p2.tank = padArr(t.sindra.saves.p2.tank, 1);
    if (typeof t.sindra.notes !== 'string') t.sindra.notes = ds.notes;

    return t;
  }

  function getSindraDiffLabel(diff) {
    if (diff === '10hc') return '10 HC';
    if (diff === '10nm') return '10 NM';
    return '25 NM';
  }

  function getRosterMembers() {
    const list = [...(state.raidPlan?.members || [])];
    const maxG = state.raidPlan?.size === 10 ? 2 : 5;
    return list.sort((a, b) => {
      const aAct = a.group >= 1 && a.group <= maxG ? 0 : 1;
      const bAct = b.group >= 1 && b.group <= maxG ? 0 : 1;
      if (aAct !== bAct) return aAct - bAct;
      return (a.group || 99) - (b.group || 99) || (b.gs || 0) - (a.gs || 0) || a.name.localeCompare(b.name);
    });
  }

  function resolveMemberSpecIcon(info, effRole) {
    const r = effRole || getEffectiveMemberRole(info);
    if (typeof window.resolveWotlkSpecIcon === 'function') {
      return window.resolveWotlkSpecIcon(info?.class, info?.spec, info?.specIcon, r);
    }
    return info?.specIcon || ROLE_META[r]?.icon || ROLE_META.melee.icon;
  }

  function lookupPlayerInfo(name) {
    if (!name) return null;
    const trimmed = String(name).trim();
    const low = trimmed.toLowerCase();
    const cached = state.cachedPlayersMap?.[low];
    const inGuild = (state.guildData?.roster || []).find(m => m.name.toLowerCase() === low);
    const inPlan = (state.raidPlan?.members || []).find(m => m.name.toLowerCase() === low);

    if (inPlan) {
      const spec = inPlan.spec || cached?.spec || inGuild?.cachedSpec || '';
      const cls = inPlan.class || cached?.class || inGuild?.class || '';
      const effRole = typeof window.resolveWotlkMemberRole === 'function'
        ? window.resolveWotlkMemberRole({ ...inPlan, class: cls, spec }, cached)
        : (inPlan.role || 'melee');
      const specIcon = resolveMemberSpecIcon(
        { class: cls, spec, specIcon: inPlan.specIcon || cached?.specIcon || inGuild?.cachedSpecIcon || '' },
        effRole
      );
      return {
        ...inPlan,
        class: cls,
        spec,
        role: effRole,
        specIcon,
        gs: inPlan.gs || cached?.gs || inGuild?.cachedGS || 0,
      };
    }

    if (inGuild) {
      const spec = inGuild.cachedSpec || cached?.spec || '';
      const effRole = typeof window.resolveWotlkMemberRole === 'function'
        ? window.resolveWotlkMemberRole({ name: inGuild.name, class: inGuild.class, spec, role: inGuild.cachedRole }, cached)
        : (inGuild.cachedRole || 'melee');
      return {
        name: inGuild.name,
        class: inGuild.class,
        classColor: inGuild.classColor,
        classIcon: inGuild.classIcon || DEFAULT_ICON,
        spec,
        specIcon: resolveMemberSpecIcon({ class: inGuild.class, spec, specIcon: inGuild.cachedSpecIcon || cached?.specIcon || '' }, effRole),
        role: effRole,
        gs: inGuild.cachedGS || cached?.gs || 0,
      };
    }

    if (cached) {
      const effRole = typeof window.resolveWotlkMemberRole === 'function'
        ? window.resolveWotlkMemberRole(cached, cached)
        : (cached.role || 'melee');
      return {
        name: cached.name || trimmed,
        class: cached.class || '',
        classColor: cached.classColor || '#cbd5e1',
        classIcon: cached.classIcon || DEFAULT_ICON,
        spec: cached.spec || '',
        specIcon: resolveMemberSpecIcon(cached, effRole),
        role: effRole,
        gs: cached.gs || 0,
      };
    }

    return {
      name: trimmed,
      class: '',
      classColor: '#94a3b8',
      classIcon: DEFAULT_ICON,
      spec: '',
      specIcon: ROLE_META.melee.icon,
      role: 'melee',
      gs: 0,
    };
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '#94a3b8').replace('#', '');
    if (clean.length !== 6) return `rgba(148,163,184,${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function getPlayerRoomZoneLabel(name, positions) {
    if (!name || !positions) return '';
    const pos = positions[String(name).toLowerCase()];
    if (!pos) return '';
    if (pos.slotId) {
      const sl = BOSS_META.bql.slots.find(s => s.id === pos.slotId);
      if (sl?.zone) return sl.zone;
    }
    if (pos.y < 30) {
      if (pos.x < 38) return 'Мілі Л';
      if (pos.x > 62) return 'Мілі П';
      return 'Мілі Ц';
    }
    if (pos.x >= 35 && pos.x <= 65 && pos.y >= 44) return 'Центр';
    return pos.x < 50 ? 'РДД Л' : 'РДД П';
  }

  function arePlayersNearbyOnMap(nameA, nameB, positions) {
    if (!nameA || nameA === '__BOSS__' || !nameB || !positions) return false;
    const pA = positions[String(nameA).toLowerCase()];
    const pB = positions[String(nameB).toLowerCase()];
    if (!pA || !pB) return false;
    const dist = Math.hypot(pA.x - pB.x, (pA.y - pB.y) * 0.78);
    return dist <= 27;
  }

  // ===========================================================================
  // NESTED SAVE HELPERS & BQL BITE CHAIN ENGINE (1 -> 2 -> 4 -> 8 -> 16)
  // ===========================================================================
  function getNestedSaveValue(savesObj, path, slotIdx) {
    if (path.length === 2 && typeof path[1] === 'number') {
      return String(savesObj?.[path[0]]?.[path[1]] || '').trim();
    }
    return String(savesObj?.[path[0]]?.[path[1]]?.[slotIdx] || '').trim();
  }

  function setNestedSaveValue(savesObj, path, slotIdx, val) {
    const clean = String(val || '').trim();
    if (path.length === 2 && typeof path[1] === 'number') {
      savesObj[path[0]][path[1]] = clean;
    } else {
      savesObj[path[0]][path[1]][slotIdx] = clean;
    }
  }

  function getSourceOriginWave(waveNum, pairIdx) {
    if (waveNum === 2) return 1;
    if (waveNum === 3) return pairIdx === 0 ? 1 : 2;
    if (waveNum === 4) return pairIdx === 0 ? 1 : (pairIdx === 1 ? 2 : 3);
    if (waveNum === 5) {
      if (pairIdx === 0) return 1;
      if (pairIdx === 1) return 2;
      if (pairIdx <= 3) return 3;
      return 4;
    }
    return 1;
  }

  function computeBiteWaves(bql) {
    const b = bql.bites;
    const w1v = b.w1[0] || '';
    const w2v = b.w2[0] || '';
    const w3v = [b.w3[0] || '', b.w3[1] || ''];
    const w4v = [b.w4[0] || '', b.w4[1] || '', b.w4[2] || '', b.w4[3] || ''];
    const w5v = b.w5.slice(0, 8).map(v => v || '');

    const w2Srcs = [w1v];
    const w3Srcs = [w1v, w2v];
    const w4Srcs = [w1v, w2v, ...w3v];
    const w5Srcs = [w1v, w2v, ...w3v, ...w4v];
    const ov = b.srcOverrides || {};

    const resolveSrc = (waveNum, i, autoSrc) => {
      const k = `w${waveNum}_${i}`;
      return ov[k] ? String(ov[k]).trim() : autoSrc;
    };

    const waves = [
      {
        wave: 1,
        title: 'Bite 1',
        pairs: [{ idx: 0, src: '__BOSS__', autoSrc: '__BOSS__', hasOverride: false, dst: w1v }],
      },
      {
        wave: 2,
        title: 'Bite 2',
        pairs: [{
          idx: 0,
          src: resolveSrc(2, 0, w2Srcs[0]),
          autoSrc: w2Srcs[0],
          hasOverride: Boolean(ov.w2_0),
          dst: w2v,
        }],
      },
      {
        wave: 3,
        title: 'Bite 3',
        pairs: [0, 1].map(i => ({
          idx: i,
          src: resolveSrc(3, i, w3Srcs[i]),
          autoSrc: w3Srcs[i],
          hasOverride: Boolean(ov[`w3_${i}`]),
          dst: w3v[i],
        })),
      },
      {
        wave: 4,
        title: 'Bite 4',
        pairs: [0, 1, 2, 3].map(i => ({
          idx: i,
          src: resolveSrc(4, i, w4Srcs[i]),
          autoSrc: w4Srcs[i],
          hasOverride: Boolean(ov[`w4_${i}`]),
          dst: w4v[i],
        })),
      },
      {
        wave: 5,
        title: 'Bite 5',
        pairs: [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({
          idx: i,
          src: resolveSrc(5, i, w5Srcs[i]),
          autoSrc: w5Srcs[i],
          hasOverride: Boolean(ov[`w5_${i}`]),
          dst: w5v[i],
        })),
      },
    ];

    const waveByLower = new Map();
    const slotByLower = new Map();
    let assignedCount = 0;
    for (const w of waves) {
      for (const p of w.pairs) {
        if (p.dst) {
          assignedCount++;
          const low = p.dst.toLowerCase();
          if (!waveByLower.has(low)) {
            waveByLower.set(low, w.wave);
            slotByLower.set(low, { wave: w.wave, idx: p.idx });
          }
        }
      }
    }
    return { waves, waveByLower, slotByLower, assignedCount };
  }

  function buildFlatBiteDstSlots() {
    const counts = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8 };
    const flat = [];
    for (let w = 1; w <= 5; w++) {
      for (let i = 0; i < counts[w]; i++) {
        flat.push({ wave: w, pairIdx: i });
      }
    }
    return flat;
  }

  function ensureActiveBiteSlot(bql) {
    const flat = buildFlatBiteDstSlots();
    if (ui.biteSlotManuallyPicked && ui.activeBiteSlot) {
      const exists = flat.some(s => s.wave === ui.activeBiteSlot.wave && s.pairIdx === ui.activeBiteSlot.pairIdx);
      if (exists) return ui.activeBiteSlot;
    }
    // Default to earliest empty slot so RL can immediately start clicking candidates
    for (const s of flat) {
      if (!bql.bites[`w${s.wave}`][s.pairIdx]) {
        ui.activeBiteSlot = { wave: s.wave, pairIdx: s.pairIdx };
        return ui.activeBiteSlot;
      }
    }
    if (!ui.activeBiteSlot) ui.activeBiteSlot = { wave: 1, pairIdx: 0 };
    return ui.activeBiteSlot;
  }

  function assignPlayerToBiteSlot(waveNum, pairIdx, chosenName, advanceCursor = true) {
    const t = ensureTacticsState();
    if (!t) return;
    const bites = t.bql.bites;
    const wk = `w${waveNum}`;
    const prevVal = String(bites[wk][pairIdx] || '').trim();
    const nextTrim = String(chosenName || '').trim();

    // Prevent self-bite in this pair
    const { waves } = computeBiteWaves(t.bql);
    const curPair = waves.find(w => w.wave === waveNum)?.pairs[pairIdx];
    if (nextTrim && curPair?.src && curPair.src !== '__BOSS__' && curPair.src.toLowerCase() === nextTrim.toLowerCase()) {
      showToast(`${nextTrim} кусає у цій парі — оберіть іншу ціль`, 'info', 2000);
      return;
    }

    // Smart swap if chosen player is already in another bite wave/slot
    if (nextTrim) {
      const nextLow = nextTrim.toLowerCase();
      for (let w = 1; w <= 5; w++) {
        const arr = bites[`w${w}`];
        for (let i = 0; i < arr.length; i++) {
          if (w === waveNum && i === pairIdx) continue;
          if (arr[i] && arr[i].toLowerCase() === nextLow) {
            arr[i] = prevVal;
          }
        }
      }
    }

    bites[wk][pairIdx] = nextTrim;

    if (advanceCursor && nextTrim) {
      const flat = buildFlatBiteDstSlots();
      const curFlatIdx = flat.findIndex(s => s.wave === waveNum && s.pairIdx === pairIdx);
      // Prefer next empty slot after curFlatIdx, else any empty slot, else next sequential slot
      let nextSlot = null;
      for (let k = curFlatIdx + 1; k < flat.length; k++) {
        const s = flat[k];
        if (!bites[`w${s.wave}`][s.pairIdx]) {
          nextSlot = s;
          break;
        }
      }
      if (!nextSlot) {
        nextSlot = flat.find(s => !bites[`w${s.wave}`][s.pairIdx]) || flat[(curFlatIdx + 1) % flat.length];
      }
      ui.activeBiteSlot = { wave: nextSlot.wave, pairIdx: nextSlot.pairIdx };
      ui.biteSlotManuallyPicked = true;
    }

    schedulePersistRaidPlan();
    renderBitesPanel();
    renderArenaTokensAndTray();
  }

  // ===========================================================================
  // UNIFIED DARK RAID-FRAME SLOT BUTTON (USED IN SAVES PANEL)
  // ===========================================================================
  function createSlotPickerButton({ value, placeholder, title, onPickClick, onClearClick }) {
    const val = String(value || '').trim();
    const wrap = document.createElement('div');
    wrap.className = `rt-slot-box ${val ? 'filled' : 'empty'}`;

    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'rt-slot-btn';
    if (title) mainBtn.title = title;

    if (val) {
      const info = lookupPlayerInfo(val);
      const theme = getClassTheme(info);
      wrap.style.background = theme.solid;
      wrap.style.borderColor = theme.border;
      mainBtn.style.color = '#ffffff';
      const tipExtra = [info.spec || info.class, info.gs ? `${info.gs} GS` : ''].filter(Boolean).join(' • ');
      mainBtn.title = title || `${info.name}${tipExtra ? ' (' + tipExtra + ')' : ''} — клік для зміни`;
      mainBtn.innerHTML = `
        <img class="rt-slot-ico" src="${esc(info.classIcon || DEFAULT_ICON)}" alt="" />
        <span class="rt-slot-name">${esc(info.name)}</span>
      `;

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'rt-slot-clear';
      clearBtn.title = 'Очистити слот';
      clearBtn.textContent = '×';
      clearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        onClearClick();
      });

      mainBtn.addEventListener('click', () => onPickClick());
      wrap.appendChild(mainBtn);
      wrap.appendChild(clearBtn);
    } else {
      mainBtn.innerHTML = `<span class="rt-slot-placeholder">${esc(placeholder || '+ Обрати')}</span>`;
      mainBtn.addEventListener('click', () => onPickClick());
      wrap.appendChild(mainBtn);
    }

    return wrap;
  }

  // ===========================================================================
  // 25-PLAYER GRID MODAL PICKER (SAVES & MANUAL BITE-BITER OVERRIDE)
  // ===========================================================================
  function buildFlatSaveSlots(bossKey) {
    const sections = bossKey === 'bql' ? BQL_SAVE_SECTIONS : SINDRA_SAVE_SECTIONS;
    const flat = [];
    for (const sec of sections) {
      for (const row of sec.rows) {
        for (let i = 0; i < row.count; i++) {
          flat.push({
            kind: 'save',
            bossKey,
            secId: sec.id,
            secTitle: sec.title,
            path: row.path,
            slotIdx: i,
            count: row.count,
            label: row.count > 1 ? `${row.label} #${i + 1}` : row.label,
            prefer: row.prefer || [],
            saveKind: row.saveKind || '',
            groupKey: row.groupKey || `${sec.id}:${row.path.join('.')}`,
          });
        }
      }
    }
    return flat;
  }

  // Evaluates whether a raid member fits a specific WotLK raid-save slot (spec + real talents aware!)
  // Returns { score: number (higher = better; 0 = not recommended), badge: string }
  function evaluateSaveCandidate(m, saveKind, preferClasses) {
    const cls = String(m?.class || '').trim().toLowerCase();
    const spec = String(m?.spec || '').trim().toLowerCase();
    const role = getEffectiveMemberRole(m);
    const u = getMemberUtilities(m);

    if (saveKind === 'am') {
      if (cls !== 'paladin') return { score: 0, badge: '' };
      if (u.am) return { score: role === 'healer' ? 100 : 88, badge: 'AM' };
      if (spec.includes('holy')) return { score: 95, badge: 'AM' };
      if (!u.hasTalents && !spec.includes('protection')) return { score: 65, badge: '' };
      return { score: 0, badge: '' };
    }

    if (saveKind === 'dsac') {
      if (cls !== 'paladin') return { score: 0, badge: '' };
      if (u.dg) return { score: role === 'tank' ? 105 : (role === 'healer' ? 98 : 92), badge: 'DG 20%' };
      if (u.dsac) return { score: role === 'tank' ? 96 : (role === 'healer' ? 90 : 84), badge: 'DSac' };
      if (spec.includes('protection')) return { score: 100, badge: 'DG 20%' };
      if (spec.includes('holy') && !u.hasTalents) return { score: 85, badge: 'DSac' };
      if (!u.hasTalents && !spec) return { score: 60, badge: '' };
      return { score: 0, badge: '' };
    }

    if (saveKind === 'mana') {
      if (cls === 'shaman') {
        // ONLY Restoration Shaman has Mana Tide Totem (Enh/Ele do NOT!)
        if (u.manaTide || spec.includes('restoration') || role === 'healer') {
          return { score: 100, badge: 'Mana Tide' };
        }
        return { score: 0, badge: '' };
      }
      if (cls === 'priest') {
        const sc = role === 'healer' ? 92 : 84;
        return { score: sc, badge: 'Hymn' };
      }
      return { score: 0, badge: '' };
    }

    if (saveKind === 'hymn') {
      if (cls !== 'priest') return { score: 0, badge: '' };
      // Holy Priest (best Divine Hymn) > Shadow Priest (free to channel during fly) > Disc Priest
      if (spec.includes('holy')) return { score: 100, badge: 'Hymn' };
      if (spec.includes('shadow')) return { score: 92, badge: 'Hymn' };
      return { score: 84, badge: 'Hymn' };
    }

    if (saveKind === 'hymn_tranq') {
      if (cls === 'priest') {
        if (spec.includes('holy')) return { score: 100, badge: 'Hymn' };
        if (spec.includes('shadow')) return { score: 88, badge: 'Hymn' };
        return { score: 84, badge: 'Hymn' };
      }
      if (cls === 'druid') {
        if (spec.includes('restoration') || role === 'healer') return { score: 96, badge: 'Tranq' };
        return { score: 74, badge: 'Tranq' };
      }
      return { score: 0, badge: '' };
    }

    if (saveKind === 'fear_self') {
      if (cls !== 'priest') return { score: 0, badge: '' };
      // Healer Priests (Disc/Holy) get priority on Fear Ward + Mass Dispel
      return { score: role === 'healer' ? 100 : 80, badge: 'FW+MD' };
    }

    if (saveKind === 'fear_shadow') {
      if (cls !== 'priest') return { score: 0, badge: '' };
      return { score: spec.includes('shadow') ? 100 : 82, badge: 'FW' };
    }

    if (saveKind === 'tank_save') {
      if (cls === 'priest') {
        if (u.ps || spec.includes('discipline')) return { score: 100, badge: 'Pain Supp' };
        if (u.gs || spec.includes('holy')) return { score: 95, badge: 'Guardian' };
        return { score: 0, badge: '' }; // Shadow Priest has NO external tank save!
      }
      if (cls === 'paladin') {
        if (role === 'healer') return { score: 92, badge: 'HoS' };
        if (role === 'melee') return { score: 84, badge: 'HoS' };
        return { score: 72, badge: 'HoS' }; // OT Prot Paladin
      }
      return { score: 0, badge: '' };
    }

    const prefSet = new Set((preferClasses || []).map(c => c.toLowerCase()));
    return { score: prefSet.has(cls) ? 70 : 0, badge: '' };
  }

  function closePlayerModal() {
    ui.modalTarget = null;
    $('rtPlayerModal')?.classList.add('hidden');
  }

  function openPlayerModal(target) {
    ui.modalTarget = target;
    const modal = $('rtPlayerModal');
    const searchInput = $('rtModalSearch');
    const autoWrap = $('rtModalAutoNextLabel');
    if (!modal) return;

    if (searchInput) searchInput.value = '';
    if (autoWrap) {
      autoWrap.classList.toggle('hidden', target.kind === 'biteSrc');
    }

    modal.classList.remove('hidden');
    renderPlayerModalContent();

    if (searchInput) {
      requestAnimationFrame(() => {
        try { searchInput.focus({ preventScroll: true }); } catch {}
      });
    }
  }

  function applyModalSelection(chosenName) {
    const target = ui.modalTarget;
    if (!target) return;
    const t = ensureTacticsState();
    if (!t) return;

    if (target.kind === 'save') {
      const savesObj = t[target.bossKey].saves;
      const prevVal = getNestedSaveValue(savesObj, target.path, target.slotIdx);
      const nextTrim = String(chosenName || '').trim();

      if (nextTrim) {
        const nextLow = nextTrim.toLowerCase();
        const allSlots = buildFlatSaveSlots(target.bossKey).filter(s => s.groupKey === target.groupKey);
        for (const sib of allSlots) {
          if (sib.path[0] === target.path[0] && sib.path[1] === target.path[1] && sib.slotIdx === target.slotIdx) {
            continue;
          }
          const sibVal = getNestedSaveValue(savesObj, sib.path, sib.slotIdx);
          if (sibVal && sibVal.toLowerCase() === nextLow) {
            setNestedSaveValue(savesObj, sib.path, sib.slotIdx, prevVal);
          }
        }
      }

      setNestedSaveValue(savesObj, target.path, target.slotIdx, nextTrim);
      schedulePersistRaidPlan();
      renderSavesPanel();

      const autoNext = Boolean($('rtModalAutoNextCheck')?.checked);
      if (autoNext && nextTrim) {
        const flat = buildFlatSaveSlots(target.bossKey);
        const curIdx = flat.findIndex(
          s => s.path[0] === target.path[0] && s.path[1] === target.path[1] && s.slotIdx === target.slotIdx
        );
        if (curIdx >= 0 && curIdx + 1 < flat.length) {
          openPlayerModal(flat[curIdx + 1]);
          return;
        }
      }
      closePlayerModal();
      return;
    }

    if (target.kind === 'biteSrc') {
      const ovKey = `w${target.wave}_${target.pairIdx}`;
      if (!chosenName || chosenName === '__AUTO__') {
        delete t.bql.bites.srcOverrides[ovKey];
      } else {
        t.bql.bites.srcOverrides[ovKey] = String(chosenName).trim();
      }
      schedulePersistRaidPlan();
      renderBitesPanel();
      closePlayerModal();
    }
  }

  function renderPlayerModalContent() {
    const target = ui.modalTarget;
    const body = $('rtModalBody');
    const badgeEl = $('rtModalSlotBadge');
    const titleEl = $('rtModalTitle');
    if (!target || !body) return;

    const t = ensureTacticsState();
    const roster = getRosterMembers();
    const query = ($('rtModalSearch')?.value || '').trim().toLowerCase();

    body.innerHTML = '';

    if (roster.length === 0) {
      if (badgeEl) badgeEl.textContent = 'Склад порожній';
      if (titleEl) titleEl.textContent = 'Немає гравців у рейді';
      body.innerHTML = `
        <div class="rt-modal-empty">
          У поточному плані рейду ще немає гравців.<br/>
          Додайте гравців із вкладки <strong>«Гільдії»</strong>, швидкого пошуку зверху або кнопкою <strong>«📝 Списком»</strong>.
        </div>
      `;
      return;
    }

    let curVal = '';
    let resetAutoLabel = '';
    const sectionsToRender = [];
    const tagByLower = new Map();
    const utilBadgeByLower = new Map();

    if (target.kind === 'save') {
      const savesObj = t[target.bossKey].saves;
      curVal = getNestedSaveValue(savesObj, target.path, target.slotIdx);
      const prefClasses = (target.prefer || []).map(c => c.toLowerCase());
      const saveKind = target.saveKind || '';
      const saveKindLabelMap = {
        am: 'Паладини з AM',
        dsac: 'Паладини з DSac',
        mana: 'РШам (Mana Tide) / Пріст (Hymn)',
        hymn: 'Прісти (Divine Hymn)',
        hymn_tranq: 'Пріст (Hymn) / Друїд (Tranq)',
        fear_self: 'Хіл-прісти / Прісти (FW + MD)',
        fear_shadow: 'ШП / Прісти (Fear Ward)',
        tank_save: 'ДЦ (PS) / ХП (GS) / Паладин (HoS)',
      };
      const prefNamesUa = saveKindLabelMap[saveKind] || prefClasses.map(c => CLASS_THEME[c]?.labelUa || c).join(' / ');

      if (badgeEl) {
        badgeEl.textContent = target.bossKey === 'bql' ? "Сейв • Лана'тель" : 'Сейв • Сіндрагоса';
        badgeEl.style.background = 'rgba(226, 183, 107, 0.2)';
        badgeEl.style.borderColor = 'rgba(226, 183, 107, 0.55)';
        badgeEl.style.color = '#fde68a';
      }
      if (titleEl) {
        titleEl.textContent = `${target.label} — ${target.secTitle}`;
      }

      for (const s of buildFlatSaveSlots(target.bossKey)) {
        const v = getNestedSaveValue(savesObj, s.path, s.slotIdx);
        if (!v) continue;
        const low = v.toLowerCase();
        if (low === curVal.toLowerCase()) continue;
        if (!tagByLower.has(low)) tagByLower.set(low, s.label);
      }

      const preferredScored = [];
      const others = [];
      for (const m of roster) {
        const ev = evaluateSaveCandidate(m, saveKind, prefClasses);
        if (ev.badge) utilBadgeByLower.set(m.name.toLowerCase(), ev.badge);
        if (ev.score > 0) preferredScored.push({ m, score: ev.score });
        else others.push(m);
      }
      preferredScored.sort((a, b) => b.score - a.score || (b.m.gs || 0) - (a.m.gs || 0) || a.m.name.localeCompare(b.m.name));
      const preferred = preferredScored.map(x => x.m);

      if (preferred.length > 0) {
        sectionsToRender.push({ title: `★ Рекомендовані (${prefNamesUa})`, highlight: true, items: preferred });
      }
      if (others.length > 0) {
        sectionsToRender.push({ title: preferred.length > 0 ? 'Інші гравці рейду' : 'Склад рейду', highlight: false, items: others });
      }
    } else if (target.kind === 'biteSrc') {
      const { waves } = computeBiteWaves(t.bql);
      const wObj = waves.find(w => w.wave === target.wave);
      const pair = wObj?.pairs[target.pairIdx];
      curVal = pair?.src || '';
      const originWave = getSourceOriginWave(target.wave, target.pairIdx);
      if (pair?.hasOverride) {
        resetAutoLabel = `Повернути авто-вампіра з Bite ${originWave}${pair.autoSrc ? ' (' + pair.autoSrc + ')' : ''}`;
      }

      if (badgeEl) {
        badgeEl.textContent = `Хто кусає • Bite ${target.wave}`;
        badgeEl.style.background = 'rgba(239, 68, 68, 0.24)';
        badgeEl.style.borderColor = 'rgba(248, 113, 113, 0.7)';
        badgeEl.style.color = '#fecaca';
      }
      if (titleEl) {
        titleEl.textContent = `Оберіть, хто кусає у Bite ${target.wave} (#${target.pairIdx + 1})`;
      }

      const prevVamps = new Set();
      for (const prevW of waves) {
        if (prevW.wave < target.wave) {
          for (const pp of prevW.pairs) {
            if (pp.dst) prevVamps.add(pp.dst.toLowerCase());
          }
        }
      }
      const vamps = roster.filter(m => prevVamps.has(m.name.toLowerCase()));
      const rest = roster.filter(m => !prevVamps.has(m.name.toLowerCase()));
      if (vamps.length > 0) sectionsToRender.push({ title: '★ Вампіри з попередніх хвиль', highlight: true, items: vamps });
      if (rest.length > 0) sectionsToRender.push({ title: 'Інші гравці рейду', highlight: false, items: rest });
    }

    if ((curVal || resetAutoLabel) && !query) {
      const topActions = document.createElement('div');
      topActions.className = 'rt-modal-top-actions';
      if (resetAutoLabel) {
        const autoBtn = document.createElement('button');
        autoBtn.type = 'button';
        autoBtn.className = 'btn btn-frost btn-sm';
        autoBtn.textContent = `↺ ${resetAutoLabel}`;
        autoBtn.addEventListener('click', () => applyModalSelection('__AUTO__'));
        topActions.appendChild(autoBtn);
      } else if (curVal && target.kind === 'save') {
        const clrBtn = document.createElement('button');
        clrBtn.type = 'button';
        clrBtn.className = 'btn btn-danger-outline btn-sm';
        clrBtn.textContent = `✕ Очистити слот (зараз: ${curVal})`;
        clrBtn.addEventListener('click', () => applyModalSelection(''));
        topActions.appendChild(clrBtn);
      }
      if (topActions.children.length > 0) body.appendChild(topActions);
    }

    const curLow = curVal.toLowerCase();
    let totalRendered = 0;

    for (const sec of sectionsToRender) {
      const filtered = sec.items.filter(m => {
        if (!query) return true;
        const theme = getClassTheme(m);
        const hay = `${m.name} ${m.class || ''} ${m.spec || ''} ${theme.labelUa}`.toLowerCase();
        return hay.includes(query);
      });
      if (filtered.length === 0) continue;
      totalRendered += filtered.length;

      const secWrap = document.createElement('div');
      secWrap.className = 'rt-modal-section';

      const hdr = document.createElement('div');
      hdr.className = `rt-modal-sec-hdr ${sec.highlight ? 'recommended' : ''}`;
      hdr.textContent = `${sec.title} (${filtered.length})`;
      secWrap.appendChild(hdr);

      const grid = document.createElement('div');
      grid.className = 'rt-modal-grid';

      for (const m of filtered) {
        const mLow = m.name.toLowerCase();
        const isCurrent = mLow === curLow;
        const theme = getClassTheme(m);
        const effRole = getEffectiveMemberRole(m);
        const roleIcon = ROLE_META[effRole]?.icon || ROLE_META.melee.icon;
        const subMeta = [m.spec || m.class || '', m.gs ? `${m.gs}` : ''].filter(Boolean).join(' • ');
        const tag = tagByLower.get(mLow);
        const utilBadge = utilBadgeByLower.get(mLow);

        const card = document.createElement('button');
        card.type = 'button';
        card.className = `rt-modal-pcard ${isCurrent ? 'active' : ''}`;
        card.dataset.playerName = m.name;
        card.style.borderLeftColor = theme.stripe;
        if (isCurrent) {
          card.style.background = `linear-gradient(90deg, ${hexToRgba(theme.stripe, 0.24)} 0%, rgba(15, 23, 42, 0.94) 80%)`;
        }

        const badgeText = isCurrent ? '✓ Обрано' : (tag || utilBadge || '');
        const badgeCls = isCurrent ? 'current' : (tag ? '' : 'util');

        card.innerHTML = `
          <img class="rt-modal-pico" src="${esc(m.classIcon || DEFAULT_ICON)}" alt="" />
          <div class="rt-modal-pinfo">
            <div class="rt-modal-pname-row">
              <span class="rt-modal-pname" style="color:${theme.text}">${esc(m.name)}</span>
              ${badgeText ? `<span class="rt-modal-ptag ${badgeCls}">${esc(badgeText)}</span>` : ''}
            </div>
            <div class="rt-modal-pmeta">
              <img class="rt-modal-role-ico" src="${esc(roleIcon)}" alt="" />
              <span>${esc(subMeta || '—')}</span>
            </div>
          </div>
        `;
        card.addEventListener('click', () => applyModalSelection(m.name));
        grid.appendChild(card);
      }

      secWrap.appendChild(grid);
      body.appendChild(secWrap);
    }

    if (totalRendered === 0) {
      const empty = document.createElement('div');
      empty.className = 'rt-modal-empty';
      empty.textContent = 'За цим запитом гравців у складі рейду не знайдено.';
      body.appendChild(empty);
    }
  }

  // ===========================================================================
  // BQL ROOM ARENA SVG, SPREAD OVERLAY & UNIFORM DARK PLAYER TOKENS
  // ===========================================================================
  function renderArenaBackgroundSvg() {
    const svg = $('rtArenaSvg');
    if (!svg) return;
    svg.innerHTML = `
      <defs>
        <radialGradient id="bqlRoomGlow" cx="50%" cy="24%" r="68%">
          <stop offset="0%" stop-color="#3b1625" />
          <stop offset="55%" stop-color="#19162e" />
          <stop offset="100%" stop-color="#0b0f1e" />
        </radialGradient>
        <linearGradient id="bqlAltarGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#d99a6c" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#b45309" stop-opacity="0.16" />
        </linearGradient>
        <radialGradient id="bqlHealerGrad" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stop-color="#7dd3fc" stop-opacity="0.30" />
          <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0.10" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="1000" height="680" fill="url(#bqlRoomGlow)" />
      <polygon points="150,12 850,12 965,126 986,258 986,596 915,664 85,664 14,596 14,258 35,126"
        fill="#262042" fill-opacity="0.74" stroke="#3b82f6" stroke-opacity="0.40" stroke-width="3" />
      <polygon points="14,578 96,578 96,664 14,664" fill="#be6b74" fill-opacity="0.28" stroke="#f43f5e" stroke-opacity="0.32" stroke-width="1.5" />
      <polygon points="904,578 986,578 986,664 904,664" fill="#be6b74" fill-opacity="0.28" stroke="#f43f5e" stroke-opacity="0.32" stroke-width="1.5" />
      <polygon points="195,14 805,14 805,228 705,228 655,274 615,316 385,316 345,274 295,228 195,228"
        fill="url(#bqlAltarGrad)" stroke="#e2b76b" stroke-opacity="0.46" stroke-width="1.8" />
      <polygon points="435,330 565,330 605,368 666,368 666,568 595,568 560,602 440,602 405,568 334,568 334,368 395,368"
        fill="url(#bqlHealerGrad)" stroke="#38bdf8" stroke-opacity="0.46" stroke-width="1.6" />
      <text x="500" y="356" text-anchor="middle" fill="#7dd3fc" fill-opacity="0.54" font-size="11.5" font-weight="800" letter-spacing="1.4">ЦЕНТР • ХІЛИ / КАСТЕРИ</text>
      <text x="166" y="302" text-anchor="middle" fill="#c4b5fd" fill-opacity="0.50" font-size="11" font-weight="800" letter-spacing="1.1">РДД ЛІВО</text>
      <text x="834" y="302" text-anchor="middle" fill="#c4b5fd" fill-opacity="0.50" font-size="11" font-weight="800" letter-spacing="1.1">РДД ПРАВО</text>
      <text x="500" y="650" text-anchor="middle" fill="#94a3b8" fill-opacity="0.58" font-size="11.5" font-weight="700" letter-spacing="2">▲ ВХІД У ЗАЛ ▲</text>
      <g transform="translate(500, 165)">
        <rect x="-58" y="-17" width="116" height="34" rx="8" fill="#7f1d1d" stroke="#f87171" stroke-width="2" />
        <text x="0" y="4" text-anchor="middle" fill="#fef2f2" font-size="13" font-weight="900" letter-spacing="0.8">&lt;&lt; ЛАНА &gt;&gt;</text>
      </g>
    `;
  }

  function renderArenaOverlaySvg() {
    const svg = $('rtArenaOverlaySvg');
    if (!svg) return;
    const t = ensureTacticsState();
    if (!t || t.activeBoss !== 'bql' || !t.showRadius) {
      svg.innerHTML = '';
      return;
    }

    const positions = t.bql.positions || {};
    const placedList = Object.entries(positions).map(([low, pos]) => {
      const info = lookupPlayerInfo(pos.name);
      return { low, x: pos.x * 10, y: pos.y * 6.8, role: getEffectiveMemberRole(info) };
    });

    const RADIUS = 58;
    const parts = [];
    for (let i = 0; i < placedList.length; i++) {
      const a = placedList[i];
      let clash = false;
      for (let j = 0; j < placedList.length; j++) {
        if (i === j) continue;
        const b = placedList[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const minSafe = (a.role === 'ranged' || a.role === 'healer') ? 74 : 34;
        if (d < minSafe) {
          clash = true;
          break;
        }
      }
      parts.push(
        `<circle cx="${a.x.toFixed(1)}" cy="${a.y.toFixed(1)}" r="${RADIUS}" fill="${clash ? 'rgba(245,158,11,0.10)' : 'rgba(56,189,248,0.05)'}" stroke="${clash ? '#fbbf24' : '#38bdf8'}" stroke-opacity="${clash ? '0.68' : '0.30'}" stroke-width="${clash ? '1.6' : '1.1'}" stroke-dasharray="4 4" />`
      );
    }
    svg.innerHTML = parts.join('');
  }

  // Unified lineage & hover spotlight across Bite Tree, Candidate Pool, and Room Map
  function applyLineageAndMapHighlights() {
    const t = ensureTacticsState();
    const spot = ui.spotlightLow || '';
    const srcs = new Set(ui.hoveredPair?.srcs || []);
    const dsts = new Set(ui.hoveredPair?.dsts || []);

    if (spot && t?.activeBoss === 'bql') {
      const { waves } = computeBiteWaves(t.bql);
      srcs.add(spot);
      for (const w of waves) {
        for (const p of w.pairs) {
          const pSrcLow = (p.src && p.src !== '__BOSS__') ? p.src.toLowerCase() : '';
          const pDstLow = (p.dst || '').toLowerCase();
          if (pSrcLow === spot && pDstLow) dsts.add(pDstLow);
          if (pDstLow === spot && pSrcLow) srcs.add(pSrcLow);
        }
      }
    }

    document.querySelectorAll('#rtArenaTokensLayer .rt-token').forEach(el => {
      const k = el.dataset.playerLow || '';
      const isPrimary = spot ? k === spot : srcs.has(k);
      const isSecondary = spot ? (k !== spot && (srcs.has(k) || dsts.has(k))) : dsts.has(k);
      el.classList.toggle('bite-highlight-src', Boolean(isPrimary));
      el.classList.toggle('bite-highlight-dst', Boolean(isSecondary));
    });

    document.querySelectorAll('#rtBitesGrid .rt-bite-pair').forEach(row => {
      const rSrc = row.dataset.srcLow || '';
      const rDst = row.dataset.dstLow || '';
      const related = Boolean(spot && (rSrc === spot || rDst === spot));
      row.classList.toggle('lineage-hit', related);
    });
  }

  function findNearestSlot(slotsList, xPct, yPct, occupiedSlotIds, maxDist = 7.2) {
    let best = null;
    let bestDist = maxDist;
    for (const sl of slotsList) {
      if (occupiedSlotIds && occupiedSlotIds.has(sl.id)) continue;
      const d = Math.hypot(sl.x - xPct, (sl.y - yPct) * 0.72);
      if (d < bestDist) {
        bestDist = d;
        best = sl;
      }
    }
    return best;
  }

  function pickBestFreeSlotForRole(slotsList, role, positions) {
    const occupied = new Set(Object.values(positions).map(p => p.slotId).filter(Boolean));
    const roleOrder = role === 'tank'
      ? ['tank', 'melee', 'healer', 'ranged']
      : role === 'healer'
        ? ['healer', 'ranged', 'melee', 'tank']
        : role === 'melee'
          ? ['melee', 'ranged', 'tank', 'healer']
          : ['ranged', 'healer', 'melee', 'tank'];
    for (const r of roleOrder) {
      const free = slotsList.find(sl => sl.role === r && !occupied.has(sl.id));
      if (free) return free;
    }
    return null;
  }

  function placePlayerOnArena(name, opts = {}) {
    const t = ensureTacticsState();
    if (!t) return;
    const slotsList = BOSS_META.bql.slots;
    const positions = t.bql.positions;
    const info = lookupPlayerInfo(name);
    const low = info.name.toLowerCase();

    if (typeof opts.x === 'number' && typeof opts.y === 'number') {
      const cx = Math.max(5.5, Math.min(94.5, opts.x));
      const cy = Math.max(5, Math.min(93, opts.y));
      const occupied = new Set(Object.entries(positions).filter(([k]) => k !== low).map(([, v]) => v.slotId).filter(Boolean));
      const snapSlot = !opts.free ? findNearestSlot(slotsList, cx, cy, occupied, 7.0) : null;
      if (snapSlot) {
        positions[low] = { name: info.name, slotId: snapSlot.id, x: snapSlot.x, y: snapSlot.y };
      } else {
        positions[low] = { name: info.name, slotId: null, x: Number(cx.toFixed(1)), y: Number(cy.toFixed(1)) };
      }
    } else {
      const free = pickBestFreeSlotForRole(slotsList, getEffectiveMemberRole(info), positions);
      if (free) {
        positions[low] = { name: info.name, slotId: free.id, x: free.x, y: free.y };
      } else {
        positions[low] = { name: info.name, slotId: null, x: 50, y: 86 };
      }
    }

    schedulePersistRaidPlan();
    renderArenaTokensAndTray();
    renderBitesPanel();
  }

  function removePlayerFromArena(name) {
    const t = ensureTacticsState();
    if (!t) return;
    delete t.bql.positions[String(name || '').toLowerCase()];
    schedulePersistRaidPlan();
    renderArenaTokensAndTray();
    renderBitesPanel();
  }

  // Tactical WotLK 3.3.5a Lana'thel spec placement ranks
  function getTankPlaceRank(m) {
    // MT priority: highest GS first; slight class tiebreaker (Prot Pala / Blood DK / Prot Warr / Bear)
    const cls = String(m.class || '').toLowerCase();
    const spec = String(m.spec || '').toLowerCase();
    const tie = (cls === 'paladin' && spec.includes('protection')) ? 30
      : (cls === 'death knight' && spec.includes('blood')) ? 25
      : (cls === 'warrior' && spec.includes('protection')) ? 20 : 10;
    return (Number(m.gs || 0) * 100) + tie;
  }

  function getHealerPlaceTier(m) {
    // 0 = Front near tanks/melee (Holy Paladin: Beacon/MT heal, short judgment range)
    // 1 = Front/Center (Resto Shaman: Chain Heal reach to melee + Mana Tide range)
    // 2 = Dead Center (Disc Priest: 360° raid shields + Pain Suppression on tanks)
    // 3 = Back Center (Resto Druid: 40yd HoTs + Wild Growth covering deep ranged)
    // 4 = Back Center (Holy Priest: 40yd CoH / PoM / Renew across ranged)
    const cls = String(m.class || '').toLowerCase();
    const spec = String(m.spec || '').toLowerCase();
    if (cls === 'paladin') return 0;
    if (cls === 'shaman') return 1;
    if (cls === 'priest' && spec.includes('discipline')) return 2;
    if (cls === 'druid') return 3;
    if (cls === 'priest' && spec.includes('holy')) return 4;
    return 2;
  }

  function getMeleeBehindRank(m) {
    // Specs that MUST or strongly prefer standing directly behind Lana'thel (mc1, mc2):
    // 0 = Feral Cat (Shred requires behind!), 1 = Rogue (Backstab/Mutilate/no parry), 2 = other melee
    const cls = String(m.class || '').toLowerCase();
    const spec = String(m.spec || '').toLowerCase();
    if (cls === 'druid' && spec.includes('feral')) return 0;
    if (cls === 'rogue') return 1;
    return 2;
  }

  function getRangedRingTier(m) {
    // 0 = Inner-Mid (rm2/rm3): 30-36yd range & raid aura/totem coverage (Shadow Priest 30-36yd Mind Flay,
    //     Elemental Shaman Totem of Wrath/Wrath of Air, Balance Druid Moonkin/Innervate, Demo Lock Demonic Pact)
    // 1 = Outer-Mid (rm1/rm4): 36yd standard casters (Mages, Affliction/Destro Warlocks)
    // 2 = Deep Back (rl2/rl3/rl1/rl4/ru1/ru2): 35-41yd long range + Hunters (5yd deadzone -> far from melee!)
    const cls = String(m.class || '').toLowerCase();
    const spec = String(m.spec || '').toLowerCase();
    if (cls === 'priest' && spec.includes('shadow')) return 0;
    if (cls === 'shaman' && spec.includes('elemental')) return 0;
    if (cls === 'druid' && spec.includes('balance')) return 0;
    if (cls === 'warlock' && spec.includes('demonology')) return 0;
    if (cls === 'hunter') return 2;
    return 1;
  }

  // Spreads players of the same class/spec across alternating Left / Right slots so flanks stay balanced
  function interleaveByClassForSymmetry(list) {
    const groups = new Map();
    for (const item of list) {
      const k = `${(item.m.class || '').toLowerCase()}:${(item.m.spec || '').toLowerCase()}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(item);
    }
    // Sort within each class/spec group by GS desc, and order groups largest-first so duplicates pair L/R cleanly
    const buckets = [...groups.values()]
      .map(arr => arr.sort((a, b) => (b.m.gs || 0) - (a.m.gs || 0) || a.m.name.localeCompare(b.m.name)))
      .sort((a, b) => b.length - a.length || (b[0].m.gs || 0) - (a[0].m.gs || 0));
    const out = [];
    for (const b of buckets) {
      for (const item of b) out.push(item);
    }
    return out;
  }

  // Selects the 2 genuine Tanks (MT + OT) with class diversity (e.g. Prot Paladin + Blood DK ALWAYS beat 2 DKs!)
  function pickTwoMainTanks(tankCandidates) {
    if (tankCandidates.length <= 2) {
      return {
        chosen: [...tankCandidates].sort((a, b) => (b.m.gs || 0) - (a.m.gs || 0) || a.m.name.localeCompare(b.m.name)),
        overflow: [],
      };
    }
    const pureScore = (m) => {
      const cls = String(m.class || '').toLowerCase();
      const spec = String(m.spec || '').toLowerCase();
      if (cls === 'paladin' && spec.includes('protection')) return 300000 + (m.gs || 0);
      if (cls === 'warrior' && spec.includes('protection')) return 295000 + (m.gs || 0);
      if (cls === 'druid' && spec.includes('feral')) return 260000 + (m.gs || 0);
      if (cls === 'death knight' && spec.includes('blood')) return 250000 + (m.gs || 0);
      return 100000 + (m.gs || 0);
    };
    const sorted = [...tankCandidates].sort((a, b) => pureScore(b.m) - pureScore(a.m) || a.m.name.localeCompare(b.m.name));
    const first = sorted[0];
    // Prefer a different tank class for OT when available (e.g. Prot Paladin + Blood DK instead of 2 DKs)
    const diffClassIdx = sorted.findIndex((x, idx) => idx > 0 && (x.m.class || '').toLowerCase() !== (first.m.class || '').toLowerCase());
    const secondIdx = diffClassIdx >= 1 ? diffClassIdx : 1;
    const second = sorted[secondIdx];
    const chosen = [first, second].sort((a, b) => (b.m.gs || 0) - (a.m.gs || 0));
    const overflow = sorted.filter((_, idx) => idx !== 0 && idx !== secondIdx);
    return { chosen, overflow };
  }

  function isTrapperHunter(m) {
    const cls = String(m?.class || '').toLowerCase();
    if (cls !== 'hunter') return false;
    const note = String(m?.note || '').toLowerCase();
    return Boolean((m.roleLocked && m.role === 'melee') || note.includes('трап') || note.includes('trap'));
  }

  function autoPlaceRosterOnArena(silent = false) {
    const t = ensureTacticsState();
    if (!t) return;
    const slotsList = BOSS_META.bql.slots;
    const slotById = new Map(slotsList.map(s => [s.id, s]));
    const members = getRosterMembers();
    const maxG = state.raidPlan?.size === 10 ? 2 : 5;
    const active = members.filter(m => m.group >= 1 && m.group <= maxG);
    const pool = active.length > 0 ? active : members.slice(0, 25);

    if (pool.length === 0) {
      if (!silent) showToast('Склад рейду порожній — спочатку додайте гравців у рейд', 'info', 2600);
      return;
    }

    const nextPos = {};
    const usedSlots = new Set();
    const assignToSlot = (m, slotId) => {
      const sl = slotById.get(slotId);
      if (!sl || usedSlots.has(sl.id)) return false;
      usedSlots.add(sl.id);
      nextPos[m.name.toLowerCase()] = { name: m.name, slotId: sl.id, x: sl.x, y: sl.y };
      return true;
    };

    const withRoles = pool.map(m => {
      const info = lookupPlayerInfo(m.name) || m;
      if (!m.spec && info.spec) m.spec = info.spec;
      if (!m.specIcon && info.specIcon) m.specIcon = info.specIcon;
      if ((!m.gs || m.gs === 0) && info.gs > 0) m.gs = info.gs;
      const effRole = isTrapperHunter(m) ? 'melee' : getEffectiveMemberRole(m);
      if (!m.roleLocked && effRole && m.role !== effRole) {
        m.role = effRole;
      }
      return { m, effRole };
    });

    // 1. TANKS (MT + OT) — pure shield tanks + class diversity (Prot Pala + Blood DK), never 2 DKs over a Prot Pala!
    const { chosen: mainTanks, overflow: tankOverflow } = pickTwoMainTanks(
      withRoles.filter(x => x.effRole === 'tank')
    );
    const tankSlots = ['mt', 'ot'];
    mainTanks.forEach((item, i) => assignToSlot(item.m, tankSlots[i]));

    // 2. HEALERS (h1, h2 front near tanks/melee -> h3 dead center -> h4, h5 back center)
    const healers = withRoles
      .filter(x => x.effRole === 'healer')
      .sort((a, b) => getHealerPlaceTier(a.m) - getHealerPlaceTier(b.m) || (b.m.gs || 0) - (a.m.gs || 0) || a.m.name.localeCompare(b.m.name));
    const healerSlots = ['h1', 'h2', 'h3', 'h4', 'h5'];
    const healerOverflow = [];
    healers.forEach((item, i) => {
      if (i < healerSlots.length) assignToSlot(item.m, healerSlots[i]);
      else healerOverflow.push(item);
    });

    // 3. MELEE — Trapper Hunters on Left/Right wings (ml4/mr4); Feral Cat & Rogues behind boss (mc1, mc2); rest symmetrical L/R!
    const meleeRaw = [...withRoles.filter(x => x.effRole === 'melee'), ...tankOverflow];
    const trappers = meleeRaw.filter(x => isTrapperHunter(x.m));
    const regularMelee = meleeRaw.filter(x => !isTrapperHunter(x.m));

    const wingSlots = ['ml4', 'mr4'];
    const trapperOverflow = [];
    trappers.forEach((item, i) => {
      if (i < wingSlots.length) assignToSlot(item.m, wingSlots[i]);
      else trapperOverflow.push(item);
    });

    const behindSorted = [...regularMelee].sort(
      (a, b) => getMeleeBehindRank(a.m) - getMeleeBehindRank(b.m) || (b.m.gs || 0) - (a.m.gs || 0) || a.m.name.localeCompare(b.m.name)
    );
    const behindPicked = behindSorted.slice(0, 2);
    const behindSet = new Set(behindPicked.map(x => x.m.name.toLowerCase()));
    const behindSlots = ['mc1', 'mc2'];
    behindPicked.forEach((item, i) => assignToSlot(item.m, behindSlots[i]));

    const flankMelee = interleaveByClassForSymmetry([
      ...regularMelee.filter(x => !behindSet.has(x.m.name.toLowerCase())),
      ...trapperOverflow,
    ]);
    const flankSlots = ['ml2', 'mr2', 'ml3', 'mr3', 'ml1', 'mr1', 'ml4', 'mr4'].filter(id => !usedSlots.has(id));
    const meleeOverflow = [];
    flankMelee.forEach((item, i) => {
      if (i < flankSlots.length) assignToSlot(item.m, flankSlots[i]);
      else meleeOverflow.push(item);
    });

    // 4. RANGED + FREE CENTER SLOTS — Use free Center Island slots (h4, h5) alongside Left & Right Ranged
    //    so Elemental Shaman / Casters / Ranged NEVER overflow into Melee and fill Center + Left + Right evenly!
    const rangedAll = [...healerOverflow, ...withRoles.filter(x => x.effRole === 'ranged')];
    const rangedTier0 = interleaveByClassForSymmetry(rangedAll.filter(x => getRangedRingTier(x.m) === 0)); // SP, Ele, Balance, Demo
    const rangedTier1 = interleaveByClassForSymmetry(rangedAll.filter(x => getRangedRingTier(x.m) === 1)); // Mages, Affli/Destro
    const rangedTier2 = interleaveByClassForSymmetry(rangedAll.filter(x => getRangedRingTier(x.m) === 2)); // Hunters (back row)
    const rangedOrdered = [...rangedTier0, ...rangedTier1, ...rangedTier2];

    const freeCenterSlots = ['h4', 'h5', 'h3', 'h2', 'h1'].filter(id => !usedSlots.has(id));
    // Interleave Left + Right + Free Center cleanly so if Center has open spots and Ranged >= 7 (or has Aura/Totem casters),
    // Center gets populated harmoniously instead of sitting empty while wings crowd!
    const useCenterEarly = rangedOrdered.length > 8 || (freeCenterSlots.length >= 2 && rangedTier0.length > 0 && rangedOrdered.length >= 7);
    const rangedSlotQueue = useCenterEarly
      ? ['rm2', 'rm3', ...freeCenterSlots.slice(0, 2), 'rm1', 'rm4', 'rl2', 'rl3', 'rl1', 'rl4', 'ru1', 'ru2', ...freeCenterSlots.slice(2)]
      : ['rm2', 'rm3', 'rm1', 'rm4', 'rl2', 'rl3', 'rl1', 'rl4', ...freeCenterSlots, 'ru1', 'ru2'];
    const dedupRangedQueue = [...new Set(rangedSlotQueue)].filter(id => !usedSlots.has(id));

    const rangedOverflow = [];
    rangedOrdered.forEach((item, i) => {
      if (i < dedupRangedQueue.length) assignToSlot(item.m, dedupRangedQueue[i]);
      else rangedOverflow.push(item);
    });

    // 5. Final overflow (melee overflow prefers ranged flanks; ranged NEVER touches mt/ot unless literally zero other slots)
    for (const { m, effRole } of [...meleeOverflow, ...rangedOverflow]) {
      const slot = pickBestFreeSlotForRole(slotsList, effRole, nextPos);
      if (slot) {
        usedSlots.add(slot.id);
        nextPos[m.name.toLowerCase()] = { name: m.name, slotId: slot.id, x: slot.x, y: slot.y };
      }
    }

    t.bql.positions = nextPos;
    schedulePersistRaidPlan();
    renderArenaTokensAndTray();
    renderBitesPanel();
    if (!silent) showToast(`Розставлено ${Object.keys(nextPos).length} гравців на карті за спеками та зонами`, 'success', 2300);
  }

  function renderArenaTokensAndTray() {
    const t = ensureTacticsState();
    if (!t || t.activeBoss !== 'bql') return;

    const slotsLayer = $('rtArenaSlotsLayer');
    const tokensLayer = $('rtArenaTokensLayer');
    const unplacedEl = $('rtUnplacedList');
    if (!slotsLayer || !tokensLayer || !unplacedEl) return;

    const slotsList = BOSS_META.bql.slots;
    const positions = t.bql.positions || {};
    const occupiedSlots = new Set(Object.values(positions).map(p => p.slotId).filter(Boolean));
    const biteInfo = computeBiteWaves(t.bql);

    // 1. Snap slots
    slotsLayer.innerHTML = '';
    for (const sl of slotsList) {
      const div = document.createElement('div');
      div.className = `rt-snap-slot zone-${sl.role} ${occupiedSlots.has(sl.id) ? 'occupied' : ''}`;
      div.dataset.slotId = sl.id;
      div.style.left = `${sl.x}%`;
      div.style.top = `${sl.y}%`;
      div.textContent = sl.label;
      slotsLayer.appendChild(div);
    }

    // 2. Placed draggable player tokens (Solid vivid WoW class fills + uniform pure white text + high-contrast Bite badges!)
    tokensLayer.innerHTML = '';
    const placedEntries = Object.entries(positions);

    for (const [low, pos] of placedEntries) {
      const info = lookupPlayerInfo(pos.name);
      const theme = getClassTheme(info);
      const effRole = getEffectiveMemberRole(info);
      const specIco = resolveMemberSpecIcon(info, effRole);
      const biteWave = biteInfo.waveByLower.get(low);
      const waveCol = biteWave ? WAVE_META[biteWave].color : '';

      const tok = document.createElement('div');
      tok.className = `rt-token role-${effRole} bite-style-${getBiteBadgeStyle()} ${biteWave ? 'has-bite' : ''}`;
      tok.dataset.playerLow = low;
      tok.dataset.playerName = info.name;
      tok.style.left = `${pos.x}%`;
      tok.style.top = `${pos.y}%`;
      tok.style.background = theme.solid;
      tok.style.borderColor = theme.border;
      tok.style.setProperty('--cls-border', theme.border);
      tok.title = `${info.name} (${info.spec || info.class || '—'}${info.gs ? ' • ' + info.gs + ' GS' : ''})\nПеретягніть у слот або на іншого гравця для обміну • ПКМ — прибрати з карти`;

      tok.innerHTML = `
        <span class="rt-token-corner cls" title="${esc(info.class || 'Клас')}">
          <img src="${esc(info.classIcon || DEFAULT_ICON)}" alt="" draggable="false" />
        </span>
        <span class="rt-token-corner spec role-${effRole}" title="${esc(info.spec || ROLE_META[effRole]?.label || 'Спек')}">
          <img src="${esc(specIco)}" alt="" draggable="false" />
        </span>
        <span class="rt-token-name">${esc(info.name)}</span>
        ${biteWave ? `<span class="rt-token-bite wave-${biteWave}" style="--wave:${waveCol};--wave-light:${mixHex(waveCol, '#ffffff', 0.35)}" title="Укус у Хвилі ${biteWave}"><span class="b-pre">B</span>${biteWave}</span>` : ''}
        <button type="button" class="rt-token-rm" title="Прибрати з карти">×</button>
      `;

      tok.addEventListener('mouseenter', () => {
        if (biteWave) {
          ui.spotlightLow = low;
          applyLineageAndMapHighlights();
        }
      });
      tok.addEventListener('mouseleave', () => {
        if (ui.spotlightLow === low) {
          ui.spotlightLow = '';
          applyLineageAndMapHighlights();
        }
      });

      tok.querySelector('.rt-token-rm').addEventListener('pointerdown', (e) => e.stopPropagation());
      tok.querySelector('.rt-token-rm').addEventListener('click', (e) => {
        e.stopPropagation();
        removePlayerFromArena(info.name);
      });

      tok.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        removePlayerFromArena(info.name);
      });

      tok.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const realm = state.raidPlan?.realm || $('realmSelect')?.value || state.config.defaultRealm || 'Lordaeron';
        doInspect(info.name, realm, false);
      });

      tok.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('.rt-token-rm')) return;
        e.preventDefault();
        const curT = ensureTacticsState();
        const curPos = curT?.bql?.positions?.[low];
        if (!curPos) return;
        const stage = $('rtArenaStage');
        const rect = stage.getBoundingClientRect();
        tok.setPointerCapture(e.pointerId);
        tok.classList.add('is-dragging');
        ui.drag = {
          low,
          name: info.name,
          rect,
          startX: e.clientX,
          startY: e.clientY,
          origPos: { ...curPos },
          moved: false,
          curX: curPos.x,
          curY: curPos.y,
        };
      });

      tok.addEventListener('pointermove', (e) => {
        if (!ui.drag || ui.drag.low !== low) return;
        const dx = e.clientX - ui.drag.startX;
        const dy = e.clientY - ui.drag.startY;
        if (!ui.drag.moved && Math.hypot(dx, dy) < 4) return;
        ui.drag.moved = true;

        const rect = ui.drag.rect;
        const xPct = Math.max(5.5, Math.min(94.5, ((e.clientX - rect.left) / rect.width) * 100));
        const yPct = Math.max(5, Math.min(93, ((e.clientY - rect.top) / rect.height) * 100));
        ui.drag.curX = xPct;
        ui.drag.curY = yPct;

        tok.style.left = `${xPct}%`;
        tok.style.top = `${yPct}%`;

        const nearest = !e.altKey ? findNearestSlot(slotsList, xPct, yPct, null, 7.0) : null;
        document.querySelectorAll('#rtArenaSlotsLayer .rt-snap-slot').forEach(s => {
          s.classList.toggle('snap-hot', Boolean(nearest && s.dataset.slotId === nearest.id));
        });

        const curT = ensureTacticsState();
        if (curT?.bql?.positions?.[low]) {
          curT.bql.positions[low] = { ...curT.bql.positions[low], x: xPct, y: yPct };
          renderArenaOverlaySvg();
        }
      });

      tok.addEventListener('pointerup', (e) => {
        if (!ui.drag || ui.drag.low !== low) return;
        const d = ui.drag;
        ui.drag = null;
        tok.classList.remove('is-dragging');
        document.querySelectorAll('#rtArenaSlotsLayer .rt-snap-slot.snap-hot').forEach(s => s.classList.remove('snap-hot'));
        if (!d.moved) return;

        const curT = ensureTacticsState();
        const livePos = curT.bql.positions;

        const swapHit = Object.entries(livePos).find(([otherLow, oPos]) => {
          if (otherLow === low) return false;
          return Math.abs(oPos.x - d.curX) < 5.2 && Math.abs(oPos.y - d.curY) < 4.8;
        });

        if (swapHit) {
          const [oLow, oPos] = swapHit;
          livePos[low] = { name: info.name, slotId: oPos.slotId, x: oPos.x, y: oPos.y };
          livePos[oLow] = { name: oPos.name, slotId: d.origPos.slotId, x: d.origPos.x, y: d.origPos.y };
          schedulePersistRaidPlan();
          renderArenaTokensAndTray();
          renderBitesPanel();
          return;
        }

        const otherOccupied = new Set(Object.entries(livePos).filter(([k]) => k !== low).map(([, v]) => v.slotId).filter(Boolean));
        const nearest = !e.altKey ? findNearestSlot(slotsList, d.curX, d.curY, otherOccupied, 7.0) : null;
        if (nearest) {
          livePos[low] = { name: info.name, slotId: nearest.id, x: nearest.x, y: nearest.y };
        } else {
          livePos[low] = { name: info.name, slotId: null, x: Number(d.curX.toFixed(1)), y: Number(d.curY.toFixed(1)) };
        }
        schedulePersistRaidPlan();
        renderArenaTokensAndTray();
        renderBitesPanel();
      });

      tok.addEventListener('pointercancel', () => {
        if (!ui.drag || ui.drag.low !== low) return;
        const orig = ui.drag.origPos;
        ui.drag = null;
        tok.classList.remove('is-dragging');
        const curT = ensureTacticsState();
        if (curT?.bql?.positions) curT.bql.positions[low] = orig;
        renderArenaTokensAndTray();
      });

      tokensLayer.appendChild(tok);
    }

    // 3. Counters & Unplaced Tray
    const roster = getRosterMembers();
    if ($('rtArenaCountPill')) {
      $('rtArenaCountPill').textContent = `${placedEntries.length} / ${state.raidPlan?.size || 25} на карті`;
    }

    const unplaced = roster.filter(m => !positions[m.name.toLowerCase()]);
    if ($('rtUnplacedCount')) $('rtUnplacedCount').textContent = `(${unplaced.length})`;

    unplacedEl.innerHTML = '';
    if (roster.length === 0) {
      unplacedEl.innerHTML = '<div class="muted" style="font-size:11.5px;margin:0">Спочатку додайте гравців у склад рейду.</div>';
    } else if (unplaced.length === 0) {
      unplacedEl.innerHTML = '<div class="rt-unplaced-empty">✓ Усі гравці складу розміщені на карті</div>';
    } else {
      for (const m of unplaced) {
        const theme = getClassTheme(m);
        const chip = document.createElement('div');
        chip.className = 'rt-unplaced-chip';
        chip.draggable = true;
        chip.style.borderLeft = `3px solid ${theme.stripe}`;
        chip.title = `Клік — поставити у вільний слот (${ROLE_META[m.role]?.label || m.role})\nПеретягніть — у потрібну точку карти`;
        chip.innerHTML = `
          <img src="${esc(m.classIcon || DEFAULT_ICON)}" alt="" />
          <span style="color:${theme.text}">${esc(m.name)}</span>
          <img class="rb-role-ico" src="${esc(ROLE_META[m.role]?.icon || ROLE_META.melee.icon)}" alt="" style="width:13px;height:13px" />
        `;
        chip.addEventListener('click', () => placePlayerOnArena(m.name));
        chip.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/rt-player', m.name);
          e.dataTransfer.effectAllowed = 'copyMove';
        });
        unplacedEl.appendChild(chip);
      }
    }

    renderArenaOverlaySvg();
    applyLineageAndMapHighlights();

    // Розмір карток (CSS-змінні) + автопідбір шрифту ніків під фактичну ширину картки
    applyArenaCardGeometryVars();
    ensureArenaResizeObserver();
    fitArenaTokenNames();
  }

  // ===========================================================================
  // SIDE-BY-SIDE INTERACTIVE BITE PLANNER (CANDIDATE POOL + 3-COL FULL-NAME TREE)
  // ===========================================================================
  function renderBitesPanel() {
    const card = $('rtBitesCard');
    const poolList = $('rtBitePoolList');
    const poolSub = $('rtBitePoolSub');
    const activeBanner = $('rtBiteActiveBanner');
    const grid = $('rtBitesGrid');
    if (!card || !grid || !poolList) return;

    const t = ensureTacticsState();
    if (!t || t.activeBoss !== 'bql') {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');

    const { waves, waveByLower, assignedCount } = computeBiteWaves(t.bql);
    if ($('rtBitesCountPill')) {
      $('rtBitesCountPill').textContent = `${assignedCount} / 16 укусів`;
    }

    document.querySelectorAll('[data-bite-filter]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.biteFilter === ui.bitePoolFilter);
    });

    const activeSlot = ensureActiveBiteSlot(t.bql);
    const activeWaveObj = waves.find(w => w.wave === activeSlot.wave);
    const activePair = activeWaveObj?.pairs[activeSlot.pairIdx];
    const activeSrc = activePair?.src || '';
    const activeSrcLow = (activeSrc && activeSrc !== '__BOSS__') ? activeSrc.toLowerCase() : '';
    const activeDst = activePair?.dst || '';
    const positions = t.bql.positions || {};

    // 1. Active Target Slot Prompt Banner
    if (activeBanner) {
      const wMeta = WAVE_META[activeSlot.wave];
      const biterLabel = activeSrc === '__BOSS__'
        ? '🩸 Лана'
        : (activeSrc || `Очікує B${getSourceOriginWave(activeSlot.wave, activeSlot.pairIdx)}`);
      const biterZone = (activeSrc && activeSrc !== '__BOSS__') ? getPlayerRoomZoneLabel(activeSrc, positions) : '';
      const pairNumTag = activeWaveObj.pairs.length > 1 ? ` #${activeSlot.pairIdx + 1}` : '';
      activeBanner.innerHTML = `
        <span class="rt-active-wave-tag" style="background:${hexToRgba(wMeta.color, 0.25)};border-color:${wMeta.color};color:#fff">Bite ${activeSlot.wave}${pairNumTag}</span>
        <span class="rt-active-prompt-txt">
          <strong>${esc(biterLabel)}</strong>${biterZone ? ` <small>(${esc(biterZone)})</small>` : ''}
          <span class="rt-active-arrow">→</span>
          ${activeDst
            ? `<span class="rt-active-cur">${esc(activeDst)}</span> <small>(клікніть іншого кандидата ліворуч для заміни)</small>`
            : `<span class="rt-active-empty">клікніть кандидата ліворуч, щоб призначити ціль</span>`
          }
        </span>
      `;
    }

    // 2. Left Pane: Live Candidate Pool (sorted by Warmane Bite Meta priority, Resto/Tanks excluded from ДД!)
    const roster = getRosterMembers();
    const sortByBiteMeta = (arr) => [...arr].sort((a, b) => scoreWarmaneBiteDps(b) - scoreWarmaneBiteDps(a) || a.name.localeCompare(b.name));
    const sortByGs = (arr) => [...arr].sort((a, b) => (b.gs || 0) - (a.gs || 0) || a.name.localeCompare(b.name));
    const dpsMembers = sortByBiteMeta(roster.filter(m => {
      const r = getEffectiveMemberRole(m);
      return r === 'melee' || r === 'ranged';
    }));
    const supportMembers = sortByGs(roster.filter(m => {
      const r = getEffectiveMemberRole(m);
      return r !== 'melee' && r !== 'ranged';
    }));
    const candidates = ui.bitePoolFilter === 'all' ? [...dpsMembers, ...supportMembers] : dpsMembers;

    const freeDpsCnt = dpsMembers.filter(m => !waveByLower.has(m.name.toLowerCase())).length;
    if (poolSub) {
      poolSub.textContent = `• вільно ДД: ${freeDpsCnt}`;
    }

    poolList.innerHTML = '';
    if (roster.length === 0) {
      poolList.innerHTML = '<div class="muted" style="grid-column:1/-1;padding:12px;text-align:center">Додайте гравців у Конструктор рейду</div>';
    } else {
      // Show Free candidates first so RL never hunts for remaining unbitten DPS, then Already-in-chain below!
      const freeList = candidates.filter(m => !waveByLower.has(m.name.toLowerCase()));
      const takenList = candidates.filter(m => waveByLower.has(m.name.toLowerCase()));
      const orderedPool = [...freeList, ...takenList];

      for (const m of orderedPool) {
        const low = m.name.toLowerCase();
        const theme = getClassTheme(m);
        const assignedWave = waveByLower.get(low);
        const isSelfBiter = Boolean(activeSrcLow && low === activeSrcLow);
        const isCurrentTarget = Boolean(activeDst && low === activeDst.toLowerCase());
        const zoneLbl = getPlayerRoomZoneLabel(m.name, positions);
        const isNearby = !assignedWave && !isSelfBiter && arePlayersNearbyOnMap(activeSrc, m.name, positions);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = [
          'rt-cand-card',
          assignedWave ? 'is-taken' : 'is-free',
          isCurrentTarget ? 'is-current-dst' : '',
          isSelfBiter ? 'is-self-biter' : '',
        ].filter(Boolean).join(' ');
        btn.draggable = !isSelfBiter;
        btn.style.borderLeftColor = theme.stripe;

        let rightBadgeHtml = '';
        if (isSelfBiter) {
          rightBadgeHtml = `<span class="rt-cand-badge self" title="Цей вампір зараз кусає в обраній парі">кусає</span>`;
        } else if (assignedWave) {
          const wCol = WAVE_META[assignedWave].color;
          rightBadgeHtml = `<span class="rt-cand-badge wave" style="background:${hexToRgba(wCol, 0.28)};border-color:${wCol};color:#fff" title="Вже в Bite ${assignedWave} (клік поміняє місцями)">B${assignedWave}</span>`;
        } else if (isNearby) {
          rightBadgeHtml = `<span class="rt-cand-badge near" title="Стоїть поруч із вампіром на карті кімнати">поруч</span>`;
        }

        const subParts = [];
        if (m.gs) subParts.push(`${m.gs}`);
        else if (m.spec) subParts.push(m.spec);
        if (zoneLbl) subParts.push(zoneLbl);

        btn.innerHTML = `
          <img class="rt-cand-ico" src="${esc(m.classIcon || DEFAULT_ICON)}" alt="" draggable="false" />
          <div class="rt-cand-main">
            <div class="rt-cand-top">
              <span class="rt-cand-name" style="color:${theme.text}">${esc(m.name)}</span>
              ${rightBadgeHtml}
            </div>
            <div class="rt-cand-sub">${esc(subParts.join(' • ') || m.class || '—')}</div>
          </div>
        `;

        btn.addEventListener('mouseenter', () => {
          ui.spotlightLow = low;
          applyLineageAndMapHighlights();
        });
        btn.addEventListener('mouseleave', () => {
          if (ui.spotlightLow === low) {
            ui.spotlightLow = '';
            applyLineageAndMapHighlights();
          }
        });
        btn.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/rt-bite-cand', m.name);
          e.dataTransfer.effectAllowed = 'copyMove';
        });
        btn.addEventListener('click', () => {
          const curSlot = ensureActiveBiteSlot(ensureTacticsState().bql);
          assignPlayerToBiteSlot(curSlot.wave, curSlot.pairIdx, m.name, true);
        });

        poolList.appendChild(btn);
      }
    }

    // 3. Right Pane: Progressive 3-Tier Growth Layout:
    //    Tier 1: [Bite 1] -> [Bite 2] -> [Bite 3] side-by-side left-to-right
    //    Tier 2: [Bite 4 (4 pairs in 2x2)]
    //    Tier 3: [Bite 5 (8 pairs in 2x4)]
    grid.innerHTML = '';

    const buildWaveCardEl = (w) => {
      const wMeta = WAVE_META[w.wave];
      const waveEl = document.createElement('div');
      waveEl.className = `rt-bite-wave wave-${w.wave}`;
      waveEl.style.setProperty('--wave-color', wMeta.color);

      const filledCnt = w.pairs.filter(p => p.dst).length;
      const hdr = document.createElement('div');
      hdr.className = 'rt-bite-wave-hdr';
      hdr.innerHTML = `
        <div class="rt-bite-wave-title">
          <span class="rt-bite-wave-dot"></span>
          <strong>${esc(w.title)}</strong>
          <span class="rt-bite-wave-time">${esc(wMeta.time)} • ${esc(wMeta.sub)}</span>
        </div>
        <span class="rt-bite-wave-cnt ${filledCnt === w.pairs.length ? 'done' : ''}">${filledCnt}/${w.pairs.length}</span>
      `;
      hdr.addEventListener('mouseenter', () => {
        const srcs = new Set();
        const dsts = new Set();
        for (const p of w.pairs) {
          if (p.src && p.src !== '__BOSS__') srcs.add(p.src.toLowerCase());
          if (p.dst) dsts.add(p.dst.toLowerCase());
        }
        ui.hoveredPair = { srcs, dsts };
        applyLineageAndMapHighlights();
      });
      hdr.addEventListener('mouseleave', () => {
        ui.hoveredPair = null;
        applyLineageAndMapHighlights();
      });
      waveEl.appendChild(hdr);

      const pairsEl = document.createElement('div');
      pairsEl.className = 'rt-bite-pairs';

      for (const p of w.pairs) {
        const waveNum = w.wave;
        const pairIdx = p.idx;
        const isFocusedSlot = activeSlot.wave === waveNum && activeSlot.pairIdx === pairIdx;

        const pairEl = document.createElement('div');
        pairEl.className = `rt-bite-pair ${isFocusedSlot ? 'is-active-slot' : ''}`;
        pairEl.dataset.srcLow = (p.src && p.src !== '__BOSS__') ? p.src.toLowerCase() : '';
        pairEl.dataset.dstLow = (p.dst || '').toLowerCase();

        // Left: Who bites
        let srcEl;
        if (p.src === '__BOSS__') {
          srcEl = document.createElement('div');
          srcEl.className = 'rt-bite-src boss';
          srcEl.textContent = '🩸 Лана';
        } else {
          const originWave = getSourceOriginWave(waveNum, pairIdx);
          srcEl = document.createElement('button');
          srcEl.type = 'button';
          if (p.src) {
            const sInfo = lookupPlayerInfo(p.src);
            const sTheme = getClassTheme(sInfo);
            srcEl.className = 'rt-bite-src filled';
            srcEl.style.background = sTheme.solid;
            srcEl.style.borderColor = sTheme.border;
            srcEl.style.color = '#ffffff';
            srcEl.title = `Хто кусає: ${sInfo.name}${p.hasOverride ? ' (обрано вручну)' : ` (авто з Bite ${originWave})`} • Клік — змінити вампіра`;
            srcEl.innerHTML = `
              <img class="rt-slot-ico" src="${esc(sInfo.classIcon || DEFAULT_ICON)}" alt="" />
              <span class="rt-bite-src-txt">${esc(sInfo.name)}</span>
              ${p.hasOverride ? '<span class="rt-bite-ov-mark">✎</span>' : ''}
            `;
            srcEl.addEventListener('mouseenter', () => {
              ui.spotlightLow = sInfo.name.toLowerCase();
              applyLineageAndMapHighlights();
            });
            srcEl.addEventListener('mouseleave', () => {
              ui.spotlightLow = '';
              applyLineageAndMapHighlights();
            });
          } else {
            srcEl.className = 'rt-bite-src empty';
            srcEl.title = `Підставиться автоматично з Bite ${originWave} (або клікніть, щоб задати вручну)`;
            srcEl.innerHTML = `<span class="rt-bite-src-txt">Очікує B${originWave}</span>`;
          }
          srcEl.addEventListener('click', (e) => {
            e.stopPropagation();
            openPlayerModal({ kind: 'biteSrc', wave: waveNum, pairIdx });
          });
        }

        const arrEl = document.createElement('div');
        arrEl.className = `rt-bite-arrow ${p.dst ? 'is-linked' : ''}`;
        arrEl.title = 'Кусає →';
        arrEl.innerHTML = `<svg viewBox="0 0 26 14" width="24" height="13" aria-hidden="true"><path d="M1.5 7H20M14.5 2L22 7L14.5 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

        // Right: Target slot (solid class color + crisp white text)
        const dstWrap = document.createElement('div');
        dstWrap.className = `rt-slot-box rt-bite-dst-box ${p.dst ? 'filled' : 'empty'} ${isFocusedSlot ? 'active-target' : ''}`;

        const dstBtn = document.createElement('button');
        dstBtn.type = 'button';
        dstBtn.className = 'rt-slot-btn';

        if (p.dst) {
          const dInfo = lookupPlayerInfo(p.dst);
          const dTheme = getClassTheme(dInfo);
          dstWrap.style.background = dTheme.solid;
          dstWrap.style.borderColor = isFocusedSlot ? '#38bdf8' : dTheme.border;
          dstBtn.style.color = '#ffffff';
          const dZone = getPlayerRoomZoneLabel(dInfo.name, positions);
          dstBtn.title = `${dInfo.name}${dInfo.gs ? ' • ' + dInfo.gs + ' GS' : ''}${dZone ? ' • ' + dZone : ''} — клік, щоб обрати іншого з кандидатів`;
          dstBtn.innerHTML = `
            <img class="rt-slot-ico" src="${esc(dInfo.classIcon || DEFAULT_ICON)}" alt="" />
            <span class="rt-slot-name">${esc(dInfo.name)}</span>
          `;

          const clrBtn = document.createElement('button');
          clrBtn.type = 'button';
          clrBtn.className = 'rt-slot-clear';
          clrBtn.title = 'Очистити цей укус';
          clrBtn.textContent = '×';
          clrBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            ui.activeBiteSlot = { wave: waveNum, pairIdx };
            ui.biteSlotManuallyPicked = true;
            assignPlayerToBiteSlot(waveNum, pairIdx, '', false);
          });

          dstBtn.addEventListener('mouseenter', () => {
            ui.spotlightLow = dInfo.name.toLowerCase();
            applyLineageAndMapHighlights();
          });
          dstBtn.addEventListener('mouseleave', () => {
            ui.spotlightLow = '';
            applyLineageAndMapHighlights();
          });

          dstWrap.appendChild(dstBtn);
          dstWrap.appendChild(clrBtn);
        } else {
          dstBtn.innerHTML = `<span class="rt-slot-placeholder">${isFocusedSlot ? '◀ Оберіть ліворуч' : '+ Ціль укусу'}</span>`;
          dstWrap.appendChild(dstBtn);
        }

        dstBtn.addEventListener('click', () => {
          ui.activeBiteSlot = { wave: waveNum, pairIdx };
          ui.biteSlotManuallyPicked = true;
          renderBitesPanel();
        });

        dstWrap.addEventListener('dragover', (e) => {
          if (!e.dataTransfer.types.includes('text/rt-bite-cand')) return;
          e.preventDefault();
          dstWrap.classList.add('drop-hot');
        });
        dstWrap.addEventListener('dragleave', () => dstWrap.classList.remove('drop-hot'));
        dstWrap.addEventListener('drop', (e) => {
          const candName = e.dataTransfer.getData('text/rt-bite-cand');
          dstWrap.classList.remove('drop-hot');
          if (!candName) return;
          e.preventDefault();
          ui.activeBiteSlot = { wave: waveNum, pairIdx };
          ui.biteSlotManuallyPicked = true;
          assignPlayerToBiteSlot(waveNum, pairIdx, candName, false);
        });

        pairEl.appendChild(srcEl);
        pairEl.appendChild(arrEl);
        pairEl.appendChild(dstWrap);
        pairsEl.appendChild(pairEl);
      }

      waveEl.appendChild(pairsEl);
      return waveEl;
    };

    const tierTop = document.createElement('div');
    tierTop.className = 'rt-bite-tier-top';
    tierTop.appendChild(buildWaveCardEl(waves[0]));
    tierTop.appendChild(buildWaveCardEl(waves[1]));
    tierTop.appendChild(buildWaveCardEl(waves[2]));
    grid.appendChild(tierTop);

    grid.appendChild(buildWaveCardEl(waves[3]));
    grid.appendChild(buildWaveCardEl(waves[4]));

    applyLineageAndMapHighlights();
  }

  // Warmane WotLK 3.3.5a ICC 25 Blood-Queen Lana'thel Bite Meta Priority:
  // 1) Pull-burst & zero-air-downtime scaling casters: geared Fire Mage / Affliction Warlock / Balance Druid
  //    (Hunters MD+FD and Rogues Tricks on pull, so burst casters naturally take #3 threat at 0:15 Bite 1!)
  // 2) Shadow Priest (Essence +100% dmg DOUBLES Vampiric Embrace passive raid healing!) + top pumpers (Fury / Rogue / MM / Feral Cat / Ret / Frost DK)
  // 3) Remaining DPS (incl. pet specs whose pets don't get Essence, PvP-penalized DPS, and unscanned 0-GS DPS)
  // 4) Fallback ONLY when < 16 DPS exist in the raid: Off-Tank (OT) -> Healers -> Main Tank (MT) last!
  function getWarmaneBiteSpecBonus(m) {
    const cached = state.cachedPlayersMap?.[String(m?.name || '').toLowerCase()];
    const cls = String(m?.class || cached?.class || '').toLowerCase();
    const spec = String(m?.spec || cached?.spec || '').toLowerCase();
    const gs = Number(m?.gs || cached?.gs || 0);
    // Geared Fire Mages on Warmane burst harder than anyone with Ignite + zero threat from Essence
    if (cls === 'mage' && spec.includes('fire')) return gs >= 5600 ? 760 : 520;
    if (cls === 'warlock' && spec.includes('affliction')) return gs >= 5600 ? 650 : 480;
    if (cls === 'druid' && spec.includes('balance')) return gs >= 5600 ? 630 : 450;
    if (cls === 'priest' && spec.includes('shadow')) return 500; // Vampiric Embrace raid sustain!
    if (cls === 'warrior' && spec.includes('fury')) return 470;
    if (cls === 'rogue') return 430;
    if (cls === 'hunter' && (spec.includes('marksman') || spec.includes('marksmanship'))) return 420;
    if (cls === 'druid' && spec.includes('feral')) return 420;
    if (cls === 'paladin' && spec.includes('retribution')) return 380;
    if (cls === 'death knight' && spec.includes('frost')) return 360;
    if (cls === 'mage' && spec.includes('arcane')) return 340;
    if (cls === 'warlock' && spec.includes('destruction')) return 310;
    if (cls === 'shaman' && spec.includes('elemental')) return 280;
    if (cls === 'death knight') return 260; // Unholy ghoul/gargoyle don't scale with Essence
    if (cls === 'shaman' && spec.includes('enhancement')) return 250; // Spirit wolves don't scale
    if (cls === 'hunter') return 230;
    if (cls === 'warlock' && spec.includes('demonology')) return 210; // Felguard doesn't get Essence
    if (cls === 'mage') return 300;
    if (cls === 'warrior') return 250;
    return 180;
  }

  function scoreWarmaneBiteDps(m) {
    const cached = state.cachedPlayersMap?.[String(m?.name || '').toLowerCase()];
    const rawGs = Number(m?.gs || cached?.gs || 0);
    // Unscanned 0-GS DPS still stay in the DPS queue (with 5150 base) so Tanks/Healers NEVER jump ahead of DPS!
    const effGs = rawGs > 0 ? rawGs : 5150;
    const pvpCnt = Number(m?.pvpCount ?? cached?.pvpCount ?? 0);
    const grade = String(m?.auditGrade || cached?.auditGrade || '').toUpperCase();
    let pvpPenalty = 0;
    if (pvpCnt > 0) {
      pvpPenalty = Math.min(720, pvpCnt * 65);
    } else if (grade === 'D') {
      pvpPenalty = 500;
    }
    return effGs + getWarmaneBiteSpecBonus(m) - pvpPenalty;
  }

  // Within a single bite wave (2, 4, or 8 pairs), permute targets to minimize run distance between biters & targets on the room map!
  function pairWaveTargetsByProximity(biters, targets, positions) {
    const n = biters.length;
    if (n <= 1 || !positions) return targets.slice(0, n);
    const dist = (aName, bName) => {
      if (!aName || !bName) return 500;
      const pA = positions[String(aName).toLowerCase()];
      const pB = positions[String(bName).toLowerCase()];
      if (!pA || !pB) return 500;
      return Math.hypot(pA.x - pB.x, (pA.y - pB.y) * 0.78);
    };

    if (n <= 4) {
      let bestCost = Infinity;
      let bestOrder = targets.slice(0, n);
      const cur = targets.slice(0, n);
      const permute = (idx, accCost) => {
        if (accCost >= bestCost) return;
        if (idx === n) {
          bestCost = accCost;
          bestOrder = cur.slice();
          return;
        }
        for (let i = idx; i < n; i++) {
          [cur[idx], cur[i]] = [cur[i], cur[idx]];
          permute(idx + 1, accCost + dist(biters[idx], cur[idx]));
          [cur[idx], cur[i]] = [cur[i], cur[idx]];
        }
      };
      permute(0, 0);
      return bestOrder;
    }

    const result = new Array(n).fill('');
    const usedBiters = new Set();
    const usedTargets = new Set();
    const edges = [];
    for (let bi = 0; bi < n; bi++) {
      for (let ti = 0; ti < targets.length; ti++) {
        edges.push({ bi, ti, d: dist(biters[bi], targets[ti]) });
      }
    }
    edges.sort((a, b) => a.d - b.d);
    for (const e of edges) {
      if (usedBiters.has(e.bi) || usedTargets.has(e.ti)) continue;
      usedBiters.add(e.bi);
      usedTargets.add(e.ti);
      result[e.bi] = targets[e.ti] || '';
    }
    for (let bi = 0; bi < n; bi++) {
      if (result[bi]) continue;
      const remIdx = targets.findIndex((_, ti) => !usedTargets.has(ti));
      if (remIdx >= 0) {
        usedTargets.add(remIdx);
        result[bi] = targets[remIdx] || '';
      }
    }
    return result;
  }

  function autoFillBqlBites(silent = false) {
    const t = ensureTacticsState();
    if (!t) return;
    const roster = getRosterMembers();
    const maxG = state.raidPlan?.size === 10 ? 2 : 5;
    const active = roster.filter(m => m.group >= 1 && m.group <= maxG);
    const pool = active.length > 0 ? active : roster;
    const pos = t.bql.positions || {};

    const dpsList = pool
      .filter(m => {
        const r = getEffectiveMemberRole(m);
        return r === 'melee' || r === 'ranged';
      })
      .sort((a, b) => scoreWarmaneBiteDps(b) - scoreWarmaneBiteDps(a) || a.name.localeCompare(b.name));

    // Ensure by Wave 3 (first 4 bites) at least 1 Melee DPS enters if >=3 Melee DPS exist,
    // so Melee zone has a local vampire root for Waves 4 & 5 without Ranged running into Melee!
    const totalMeleeDps = dpsList.filter(m => getEffectiveMemberRole(m) === 'melee').length;
    if (dpsList.length >= 4 && totalMeleeDps >= 3) {
      const top4HasMelee = dpsList.slice(0, 4).some(m => getEffectiveMemberRole(m) === 'melee');
      if (!top4HasMelee) {
        const firstMeleeIdx = dpsList.findIndex((m, idx) => idx >= 4 && getEffectiveMemberRole(m) === 'melee');
        if (firstMeleeIdx >= 4) {
          const [meleePick] = dpsList.splice(firstMeleeIdx, 1);
          dpsList.splice(3, 0, meleePick);
        }
      }
    }

    // Fallback ONLY when < 16 DPS exist: OT first -> Healers -> MT very last!
    const nonDpsFallback = pool
      .filter(m => {
        const r = getEffectiveMemberRole(m);
        return r !== 'melee' && r !== 'ranged';
      })
      .sort((a, b) => {
        const rankSupport = (m) => {
          const r = getEffectiveMemberRole(m);
          const slotId = pos[m.name.toLowerCase()]?.slotId || '';
          if (slotId === 'mt') return 0; // Main Tank absolute last
          if (r === 'tank') return 3;    // Off-Tank before healers
          return 2;                      // Healers
        };
        return rankSupport(b) - rankSupport(a) || (b.gs || 0) - (a.gs || 0) || a.name.localeCompare(b.name);
      });

    const ordered = [...dpsList, ...nonDpsFallback].map(m => m.name);

    if (ordered.length === 0) {
      if (!silent) showToast('Немає гравців у складі для розрахунку укусів', 'info', 2400);
      return;
    }

    const b = t.bql.bites;
    let cursor = 0;
    const takeN = (cnt) => {
      const arr = [];
      for (let i = 0; i < cnt; i++) arr.push(cursor < ordered.length ? ordered[cursor++] : '');
      return arr;
    };

    b.srcOverrides = {};
    b.w1 = takeN(1);
    b.w2 = takeN(1);
    const w3Raw = takeN(2);
    b.w3 = pairWaveTargetsByProximity([b.w1[0], b.w2[0]], w3Raw, pos);
    const w4Raw = takeN(4);
    b.w4 = pairWaveTargetsByProximity([b.w1[0], b.w2[0], ...b.w3], w4Raw, pos);
    const w5Raw = takeN(8);
    b.w5 = pairWaveTargetsByProximity([b.w1[0], b.w2[0], ...b.w3, ...b.w4], w5Raw, pos);

    ui.biteSlotManuallyPicked = false;
    schedulePersistRaidPlan();
    renderBitesPanel();
    renderArenaTokensAndTray();
    if (!silent) showToast(`Укуси розраховано за Warmane метою та зонами (${Math.min(cursor, 16)} / 16)`, 'success', 2600);
  }

  // ===========================================================================
  // PHASE SAVES PANEL (BQL & SINDRAGOSA)
  // ===========================================================================
  function renderSavesPanel() {
    const body = $('rtSavesBody');
    if (!body) return;
    const t = ensureTacticsState();
    if (!t) return;

    const bossKey = t.activeBoss;
    const sections = bossKey === 'bql' ? BQL_SAVE_SECTIONS : SINDRA_SAVE_SECTIONS;
    const savesObj = t[bossKey].saves;

    if ($('rtSavesTitle')) {
      $('rtSavesTitle').textContent = bossKey === 'bql'
        ? 'Сейви по фазах'
        : `Сейви та утіліті — Сіндрагоса (${getSindraDiffLabel(t.sindra.difficulty)})`;
    }

    body.innerHTML = '';
    for (const sec of sections) {
      const secEl = document.createElement('div');
      secEl.className = 'rt-save-section';
      secEl.innerHTML = `
        <div class="rt-save-sec-hdr">
          <img src="${esc(sec.icon)}" alt="" />
          <span>${esc(sec.title)}</span>
          ${sec.cdBadge ? `<span class="rt-save-cd-tag">${esc(sec.cdBadge)}</span>` : ''}
        </div>
      `;

      for (const row of sec.rows) {
        const rowEl = document.createElement('div');
        rowEl.className = 'rt-save-row';
        const pickersWrap = document.createElement('div');
        pickersWrap.className = `rt-save-pickers ${row.count > 1 ? 'dual' : ''}`;

        for (let i = 0; i < row.count; i++) {
          const slotIdx = i;
          const curVal = getNestedSaveValue(savesObj, row.path, slotIdx);
          const groupKey = row.groupKey || `${sec.id}:${row.path.join('.')}`;
          const slotLabel = row.count > 1 ? `${row.label} #${slotIdx + 1}` : row.label;

          const slotBox = createSlotPickerButton({
            value: curVal,
            placeholder: '+ Обрати',
            onPickClick: () => {
              openPlayerModal({
                kind: 'save',
                bossKey,
                secId: sec.id,
                secTitle: sec.title,
                path: row.path,
                slotIdx,
                count: row.count,
                label: slotLabel,
                prefer: row.prefer || [],
                saveKind: row.saveKind || '',
                groupKey,
              });
            },
            onClearClick: () => {
              const liveT = ensureTacticsState();
              setNestedSaveValue(liveT[bossKey].saves, row.path, slotIdx, '');
              schedulePersistRaidPlan();
              renderSavesPanel();
            },
          });
          pickersWrap.appendChild(slotBox);
        }

        const lbl = document.createElement('div');
        lbl.className = 'rt-save-lbl';
        lbl.textContent = row.label;

        rowEl.appendChild(lbl);
        rowEl.appendChild(pickersWrap);
        secEl.appendChild(rowEl);
      }

      body.appendChild(secEl);
    }

    if (bossKey === 'sindra') {
      const noteSec = document.createElement('div');
      noteSec.className = 'rt-save-section';
      noteSec.innerHTML = `
        <div class="rt-save-sec-hdr"><span>Нотатка РЛа (потрапляє у PNG та текст)</span></div>
        <div style="padding:8px">
          <textarea id="rtSindraNotes" class="rt-notes-box" placeholder="Напр. P2: 1-ша брила в центр, танки міняються після скидання стаків...">${esc(t.sindra.notes || '')}</textarea>
        </div>
      `;
      noteSec.querySelector('#rtSindraNotes').addEventListener('input', (e) => {
        const liveT = ensureTacticsState();
        if (liveT) {
          liveT.sindra.notes = e.target.value;
          schedulePersistRaidPlan();
        }
      });
      body.appendChild(noteSec);
    }
  }

  // WotLK 3.3.5a Cooldown- & Talent-Aware Raid Saves Planner:
  // - Aura Mastery (31821): 2m CD, Holy T3 talent ONLY (never Prot/non-AM Ret)
  // - Divine Sacrifice / Guardian (64205/53530): 2m CD (recovers between BQL Air 1 @2:00 & Air 2 @4:00!; distinct within same phase)
  // - Mana Tide Totem (16190): 5m CD, Resto Shaman ONLY (STRICTLY 1x per fight on BQL!)
  // - Hymn of Hope (64901): 6m CD, Priest (STRICTLY 1x per Priest per fight!)
  // - Divine Hymn (64843): 8m CD, Priest (STRICTLY 1x per Priest per fight; cannot channel simultaneously with Hymn of Hope in same Air!)
  // - Tranquility (48447): 8m CD, Druid (STRICTLY 1x per Druid per fight!)
  // - Fear Ward (6346): 3m CD (pre-cast @-0:15 -> ready @2:45 for Air 2 @4:00; STRICTLY distinct Priests within the SAME Air Phase!)
  function autoFillBossSaves(silent = false) {
    const t = ensureTacticsState();
    if (!t) return;
    const bossKey = t.activeBoss;
    const roster = getRosterMembers();
    if (roster.length === 0) {
      if (!silent) showToast('Склад рейду порожній', 'info', 2200);
      return;
    }

    const rankFor = (saveKind) => roster
      .map(m => ({ m, ev: evaluateSaveCandidate(m, saveKind, []) }))
      .filter(x => x.ev.score > 0)
      .sort((a, b) => b.ev.score - a.ev.score || (b.m.gs || 0) - (a.m.gs || 0) || a.m.name.localeCompare(b.m.name))
      .map(x => x.m);

    const amPool = rankFor('am');
    const dsacPool = rankFor('dsac');
    const restoShams = rankFor('mana').filter(m => (m.class || '').toLowerCase() === 'shaman');
    const manaPriests = rankFor('mana').filter(m => (m.class || '').toLowerCase() === 'priest');
    const hymnPriests = rankFor('hymn');
    const hymnTranqPool = rankFor('hymn_tranq');
    const fearSelfPool = rankFor('fear_self');
    const fearShadowPool = rankFor('fear_shadow');
    const tankSavePool = rankFor('tank_save');

    const pickUnused = (pool, ...lockSets) => {
      for (const m of pool) {
        const low = m.name.toLowerCase();
        if (lockSets.every(set => !set.has(low))) {
          return m.name;
        }
      }
      return '';
    };
    const mark = (name, ...lockSets) => {
      if (name) {
        const low = name.toLowerCase();
        lockSets.forEach(s => s.add(low));
      }
      return name;
    };

    if (bossKey === 'bql') {
      const s = t.bql.saves;
      // 1. Aura Mastery (2m CD, distinct AM Paladins in MA 1..4)
      for (let i = 0; i < 4; i++) s.am[i] = amPool[i]?.name || '';

      // 2. Divine Sacrifice / Guardian (2m CD -> ready for BOTH Air 1 @2:00 & Air 2 @4:00 if only 1 DSac Paladin exists!)
      s.fly1.dsac[0] = dsacPool[0]?.name || '';
      s.fly2.dsac[0] = dsacPool[1]?.name || dsacPool[0]?.name || '';

      // 3. Long-CD fight-wide locks (5m Mana Tide, 6m Hymn of Hope, 8m Divine Hymn)
      const usedManaTide = new Set();
      const usedHymnOfHope = new Set();
      const usedDivineHymn = new Set();

      // Air 1 (~2:00): reserve 1 Priest for Divine Hymn FIRST if possible, or avoid same-air double channel!
      const fly1ChannelLock = new Set();
      const fly1Tide = mark(pickUnused(restoShams, usedManaTide), usedManaTide);
      const fly1Hope1 = fly1Tide ? '' : mark(pickUnused(manaPriests, usedHymnOfHope, fly1ChannelLock), usedHymnOfHope, fly1ChannelLock);
      s.fly1.mana[0] = fly1Tide || fly1Hope1;

      // Pick Air 1 Divine Hymn (8m CD) BEFORE taking 2nd mana slot if priests are scarce, else distinct Priest
      s.fly1.hymn[0] = mark(pickUnused(hymnPriests, usedDivineHymn, fly1ChannelLock), usedDivineHymn, fly1ChannelLock);
      s.fly1.mana[1] = mark(pickUnused(manaPriests, usedHymnOfHope, fly1ChannelLock), usedHymnOfHope, fly1ChannelLock);

      // Air 2 (~4:00): strictly distinct 5m/6m/8m cooldowns (never re-assigns a spent Mana Tide or Hymn!)
      const fly2ChannelLock = new Set();
      const fly2Tide = mark(pickUnused(restoShams, usedManaTide), usedManaTide);
      s.fly2.hymn[0] = mark(pickUnused(hymnPriests, usedDivineHymn, fly2ChannelLock), usedDivineHymn, fly2ChannelLock);
      s.fly2.mana[0] = fly2Tide || mark(pickUnused(manaPriests, usedHymnOfHope, fly2ChannelLock), usedHymnOfHope, fly2ChannelLock);
      s.fly2.mana[1] = mark(pickUnused(manaPriests, usedHymnOfHope, fly2ChannelLock), usedHymnOfHope, fly2ChannelLock);

      // 4. Fear Ward (3m CD): strictly 1 target per Priest in Air 1, and 1 target per Priest in Air 2!
      const air1FwUsed = new Set();
      s.fear.self1[0] = mark(pickUnused(fearSelfPool, air1FwUsed), air1FwUsed);
      s.fear.self1[1] = mark(pickUnused(fearSelfPool, air1FwUsed), air1FwUsed);
      s.fear.shadow1[0] = mark(pickUnused(fearShadowPool, air1FwUsed), air1FwUsed);

      const air2FwUsed = new Set();
      s.fear.self2[0] = mark(pickUnused(fearSelfPool, air2FwUsed), air2FwUsed);
      s.fear.shadow2[0] = mark(pickUnused(fearShadowPool, air2FwUsed), air2FwUsed);
    } else {
      const s = t.sindra.saves;
      for (let i = 0; i < 4; i++) s.am[i] = amPool[i]?.name || '';

      // P1 DSac 1 & 2 must be distinct Paladins (2m CD); P2 DSac 1 & 2 recover for <35% phase!
      s.p1.dsac1[0] = dsacPool[0]?.name || '';
      s.p1.dsac2[0] = dsacPool[1]?.name || '';
      s.p2.dsac1[0] = dsacPool[0]?.name || '';
      s.p2.dsac2[0] = dsacPool[1]?.name || '';

      const usedManaTide = new Set();
      const usedHymnOfHope = new Set();
      const usedBigHealCd = new Set(); // 8m Divine Hymn & 8m Tranquility (once per fight!)

      const p1ChannelLock = new Set();
      const p1Tide = mark(pickUnused(restoShams, usedManaTide), usedManaTide);
      s.p1.hymn[0] = mark(pickUnused(hymnPriests, usedBigHealCd, p1ChannelLock), usedBigHealCd, p1ChannelLock);
      s.p1.mana[0] = p1Tide || mark(pickUnused(manaPriests, usedHymnOfHope, p1ChannelLock), usedHymnOfHope, p1ChannelLock);
      s.p1.mana[1] = mark(pickUnused(manaPriests, usedHymnOfHope, p1ChannelLock), usedHymnOfHope, p1ChannelLock);

      const p2ChannelLock = new Set();
      s.p2.hymn1[0] = mark(pickUnused(hymnTranqPool, usedBigHealCd, p2ChannelLock), usedBigHealCd, p2ChannelLock);
      s.p2.hymn2[0] = mark(pickUnused(hymnTranqPool, usedBigHealCd, p2ChannelLock), usedBigHealCd, p2ChannelLock);
      const p2Tide = mark(pickUnused(restoShams, usedManaTide), usedManaTide);
      s.p2.mana[0] = p2Tide || mark(pickUnused(manaPriests, usedHymnOfHope, p2ChannelLock), usedHymnOfHope, p2ChannelLock);
      s.p2.mana[1] = mark(pickUnused(manaPriests, usedHymnOfHope, p2ChannelLock), usedHymnOfHope, p2ChannelLock);

      s.p2.tank[0] = tankSavePool[0]?.name || '';
    }

    schedulePersistRaidPlan();
    renderSavesPanel();
    if (!silent) showToast('Сейви розподілено з урахуванням реальних КД (2–8 хв) і талантів', 'success', 2500);
  }

  // ===========================================================================
  // DISCORD TEXT & UNIFORM DARK RAID-FRAME CANVAS PNG EXPORTER (ZERO TRUNCATION!)
  // ===========================================================================
  function buildBossTacticsText() {
    const t = ensureTacticsState();
    const bossKey = t.activeBoss;
    const bossMeta = BOSS_META[bossKey];
    const title = state.raidPlan?.title || 'ICC 25 HC';
    const lines = [`**=== ${bossMeta.title} (${title}) ===**`, ''];

    const sections = bossKey === 'bql' ? BQL_SAVE_SECTIONS : SINDRA_SAVE_SECTIONS;
    const savesObj = t[bossKey].saves;
    for (const sec of sections) {
      lines.push(`**${sec.title}:**`);
      for (const row of sec.rows) {
        const vals = [];
        for (let i = 0; i < row.count; i++) {
          const v = getNestedSaveValue(savesObj, row.path, i);
          if (v) vals.push(v);
        }
        lines.push(`• ${row.label}: ${vals.length > 0 ? vals.join(' + ') : '—'}`);
      }
      lines.push('');
    }

    if (bossKey === 'bql') {
      const { waves } = computeBiteWaves(t.bql);
      lines.push('**Схема укусів (Bite 1 → Bite 5):**');
      for (const w of waves) {
        const activePairs = w.pairs.filter(p => p.src && p.dst);
        if (activePairs.length === 0) continue;
        const formatted = activePairs.map(p => `${p.src === '__BOSS__' ? 'Лана' : p.src} → ${p.dst}`).join(' | ');
        lines.push(`• **${w.title} (${WAVE_META[w.wave].time}):** ${formatted}`);
      }
    } else {
      const diffLbl = getSindraDiffLabel(t.sindra.difficulty);
      lines.push(`**Тактика брил (${diffLbl}):**`);
      if (t.sindra.difficulty === '25nm') {
        lines.push('• Фаза 1: рейд у макс-мілі ренжі; взльотка — 2 брили ліворуч (одна в одну), 1 у центр, 2 праворуч (одна в одну).');
      } else {
        lines.push('• Фаза 1: рейд у макс-мілі ренжі; взльотка — 1 брила ліворуч, 1 брила праворуч.');
      }
      lines.push("• Фаза 2 (<35%): перші 6 брил під боса в центр (1 б'ємо, 2 ТРИМАЄМО, 3–5 б'ємо, 6 ТРИМАЄМО), 7+ — ліворуч/праворуч (не під хвіст).");
      if (t.sindra.difficulty === '10hc') {
        lines.push('• Звільнена магія (10 HC): РДД → ліворуч, Хіл → праворуч (на рівні хвоста, дивлячись на сходи).');
      }
      if (t.sindra.notes && t.sindra.notes.trim()) {
        lines.push(`• Нотатка: ${t.sindra.notes.trim()}`);
      }
    }

    return lines.join('\n').trim();
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawCanvasPolygon(ctx, pts, ox, oy, sx, sy) {
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      const cx = ox + px * sx;
      const cy = oy + py * sy;
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.closePath();
  }

  // CORS-safe icon cache for Canvas PNG export (never taints canvas if CDN omits CORS headers!)
  const canvasImgCache = new Map();
  function loadCorsImage(url) {
    if (!url || !url.startsWith('http')) return Promise.resolve(null);
    if (canvasImgCache.has(url)) return Promise.resolve(canvasImgCache.get(url));
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      let done = false;
      const finish = (val) => {
        if (done) return;
        done = true;
        if (val) canvasImgCache.set(url, val);
        resolve(val);
      };
      const timer = setTimeout(() => finish(null), 900);
      img.onload = () => { clearTimeout(timer); finish(img); };
      img.onerror = () => { clearTimeout(timer); finish(null); };
      img.src = url;
    });
  }

  function drawCircleBadgeOnCanvas(ctx, cx, cy, r, img, borderCol, fallbackGlyph, fallbackFill) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = fallbackFill || '#0b1120';
    ctx.fill();
    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1.2, 0, Math.PI * 2);
      ctx.clip();
      try {
        ctx.drawImage(img, cx - r + 1, cy - r + 1, (r - 1) * 2, (r - 1) * 2);
      } catch {}
      ctx.restore();
    } else if (fallbackGlyph) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(r * 1.05)}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fallbackGlyph, cx, cy + 0.5);
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = borderCol || '#e2e8f0';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // Посилена стрілка укусу: товста лінія + великий трикутний наконечник, з темною обводкою під кольором
  function drawCrispBiteArrowOnCanvas(ctx, x1, x2, cy, color, opts = {}) {
    const lineW = opts.lineWidth || 3.6;
    const headL = opts.headLength || 11;
    const headH = opts.headHalf || 7.5;
    const dim = Boolean(opts.dim);
    const headPath = () => {
      ctx.beginPath();
      ctx.moveTo(x2, cy);
      ctx.lineTo(x2 - headL, cy - headH);
      ctx.lineTo(x2 - headL, cy + headH);
      ctx.closePath();
    };
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = dim ? 0.45 : 1;
    // темна підкладка — стрілку видно на будь-якому фоні
    ctx.strokeStyle = '#05070d';
    ctx.lineWidth = lineW + 3;
    ctx.beginPath();
    ctx.moveTo(x1, cy);
    ctx.lineTo(x2 - headL + 1, cy);
    ctx.stroke();
    headPath();
    ctx.lineWidth = 3;
    ctx.stroke();
    // кольорова стрілка
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.moveTo(x1, cy);
    ctx.lineTo(x2 - headL + 1, cy);
    ctx.stroke();
    headPath();
    ctx.fill();
    ctx.restore();
  }

  // Draws a solid vivid WoW class pill with UNIFORM crisp white text (for Saves & Bite Tree on PNG)
  function drawDarkPlayerPillOnCanvas(ctx, playerName, x, y, w, h, opts = {}) {
    const name = String(playerName || '').trim();
    const radius = opts.radius ?? 6;
    if (!name) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
      ctx.lineWidth = 1;
      roundRectPath(ctx, x, y, w, h, radius);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.font = '600 12px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('—', x + w / 2, y + h / 2 + 0.5);
      return;
    }

    if (name === '__BOSS__') {
      ctx.fillStyle = '#991b1b';
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 1.6;
      roundRectPath(ctx, x, y, w, h, radius);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${opts.fontSize || 12.5}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Лана', x + w / 2, y + h / 2 + 0.5);
      return;
    }

    const info = lookupPlayerInfo(name);
    const theme = getClassTheme(info);
    const effRole = getEffectiveMemberRole(info);

    ctx.fillStyle = theme.solid;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.fill();
    ctx.stroke();

    const badgeStyle = opts.isMapCard && opts.biteWave ? (opts.badgeStyle || getBiteBadgeStyle()) : '';
    // Ліві круглі іконки (класу/спеку) заходять у картку на ~12px — резерв симетрично, щоб центрований нік не ховався під ними
    const reserve = MAP_CARD_LIMITS.iconReservePx;
    let textLeft = x + (opts.isMapCard ? reserve + 1 : 6);
    let textRight = x + w - (opts.isMapCard ? reserve + 1 : 6);
    if (badgeStyle === 'tab') textRight = x + w - BITE_TAB_W - 5;
    const textMaxW = textRight - textLeft;
    const fit = fitNickFont(info.name, textMaxW, opts.fontSize || 12.4, opts.minFontSize || MAP_CARD_LIMITS.minFontPx, '"Segoe UI", sans-serif', ctx);
    ctx.font = `700 ${fit.fontPx}px "Segoe UI", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    ctx.save();
    // Чітка тінь без розмиття (blur робив текст «розмазаним»)
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;
    ctx.fillStyle = '#ffffff';
    const nameLift = badgeStyle === 'tag' || badgeStyle === 'dot' ? 2.5 : 0; // бейдж знизу — нік трохи вище
    // maxWidth — гарантія: текст ніколи не вийде за межі картки (Canvas стисне по ширині)
    ctx.fillText(info.name, (textLeft + textRight) / 2, y + h / 2 + 0.5 - nameLift, textMaxW);
    ctx.restore();

    // Map card corner icons (top-left Class, bottom-left Spec) + bottom-center straddling Bite badge!
    if (opts.isMapCard) {
      const clsImg = opts.imgMap?.get(info.classIcon) || null;
      const specUrl = resolveMemberSpecIcon(info, effRole);
      const specImg = opts.imgMap?.get(specUrl) || null;
      const roleCol = effRole === 'tank' ? '#60a5fa' : effRole === 'healer' ? '#4ade80' : effRole === 'ranged' ? '#c084fc' : '#fbbf24';
      const roleGlyph = effRole === 'tank' ? 'T' : effRole === 'healer' ? 'H' : effRole === 'ranged' ? 'R' : 'M';
      const clsGlyph = (info.class || '?').charAt(0).toUpperCase();
      drawCircleBadgeOnCanvas(ctx, x + 2, y + 2, 9.5, clsImg, theme.border, clsGlyph, theme.solid);
      drawCircleBadgeOnCanvas(ctx, x + 2, y + h - 2, 9.5, specImg, roleCol, roleGlyph, '#0f172a');
    }

    const badgeWave = opts.biteWave;
    if (badgeWave && badgeStyle) {
      drawBiteBadgeOnCanvas(ctx, badgeStyle, badgeWave, x, y, w, h, radius, theme);
    }
  }

  // 4 варіанти бейджа укусу (PNG). Ті самі стилі в CSS: .rt-token.bite-style-*
  function drawBiteBadgeOnCanvas(ctx, style, wave, x, y, w, h, radius, theme) {
    const wCol = WAVE_META[wave]?.color || '#ef4444';
    const darkText = wave === 3; // жовта хвиля — темний текст
    const txtCol = darkText ? '#1c1400' : '#ffffff';
    const label = `B${wave}`;
    const crispText = (text, cx, cy, font, color, shadow = !darkText) => {
      ctx.save();
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (shadow) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 1;
      }
      ctx.fillStyle = color;
      ctx.fillText(text, cx, cy);
      ctx.restore();
    };

    if (style === 'corner') {
      // 1. «Кутова мітка» — бульбашка у правому верхньому куті, як лічильник сповіщень
      const bw = 32;
      const bh = 19;
      const bx = x + w - bw + 9;
      const by = y - 11;
      ctx.fillStyle = wCol;
      roundRectPath(ctx, bx, by, bw, bh, bh / 2);
      ctx.fill();
      ctx.strokeStyle = '#05070d';
      ctx.lineWidth = 2;
      ctx.stroke();
      crispText(label, bx + bw / 2, by + bh / 2 + 0.5, '700 12px "Segoe UI", sans-serif', txtCol);
      return;
    }

    if (style === 'tab') {
      // 2. «Язичок» — права частина картки залита кольором хвилі
      ctx.save();
      roundRectPath(ctx, x, y, w, h, radius);
      ctx.clip();
      ctx.fillStyle = wCol;
      ctx.fillRect(x + w - BITE_TAB_W, y, BITE_TAB_W, h);
      ctx.fillStyle = 'rgba(5, 7, 13, 0.85)';
      ctx.fillRect(x + w - BITE_TAB_W - 1.5, y, 2, h);
      ctx.restore();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.5;
      roundRectPath(ctx, x, y, w, h, radius);
      ctx.stroke();
      crispText(label, x + w - BITE_TAB_W / 2, y + h / 2 + 0.5, '700 12px "Segoe UI", sans-serif', txtCol);
      return;
    }

    if (style === 'tag') {
      // 3. «Табличка» — темна плашка знизу з кольоровою рамкою і кольоровим текстом
      const bw = 40;
      const bh = 19;
      const bx = x + (w - bw) / 2;
      const by = y + h - bh / 2 + 2;
      ctx.fillStyle = '#0b1222';
      roundRectPath(ctx, bx, by, bw, bh, 5);
      ctx.fill();
      ctx.strokeStyle = wCol;
      ctx.lineWidth = 2;
      ctx.stroke();
      crispText(label, bx + bw / 2, by + bh / 2 + 0.5, '700 12.5px "Segoe UI", sans-serif', mixHex(wCol, '#ffffff', 0.35), false);
      return;
    }

    // 4. «Кружок» — лише номер хвилі в кольоровому колі знизу по центру
    const r = 11;
    const cx = x + w / 2;
    const cy = y + h + 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = wCol;
    ctx.fill();
    ctx.strokeStyle = '#05070d';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r + 1.6, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    crispText(String(wave), cx, cy + 0.5, '700 13.5px "Segoe UI", sans-serif', txtCol);
  }

  function drawSaveSectionCardOnCanvas(ctx, sec, savesObj, bx, by, bw, borderStroke, rowH = 30, lblW = 190, style = {}) {
    // style: { hdrH, titleFont, labelFont, nickFont } — за замовчуванням старі розміри (Сіндрагоса)
    const hdrH = style.hdrH || 30;
    const titleFont = style.titleFont || 13;
    const labelFont = style.labelFont || 12.2;
    const nickFont = style.nickFont || 12.5;
    const secH = hdrH + sec.rows.length * rowH;
    ctx.fillStyle = 'rgba(13, 20, 35, 0.95)';
    ctx.strokeStyle = borderStroke;
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, bx, by, bw, secH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    roundRectPath(ctx, bx + 1, by + 1, bw - 2, hdrH - 2, 7);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.font = `700 ${titleFont}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(sec.title, bx + 12, by + hdrH / 2, bw - 24);

    let rY = by + hdrH;
    for (const row of sec.rows) {
      ctx.fillStyle = 'rgba(22, 32, 52, 0.65)';
      ctx.fillRect(bx + 2, rY, lblW, rowH - 2);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `700 ${labelFont}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(row.label, bx + 10, rY + (rowH - 2) / 2, lblW - 14);

      const vals = [];
      for (let i = 0; i < row.count; i++) {
        const v = getNestedSaveValue(savesObj, row.path, i);
        if (v) vals.push(v);
      }
      const valX = bx + lblW + 5;
      const valW = bw - lblW - 8;
      if (vals.length === 2) {
        const halfW = (valW - 4) / 2;
        drawDarkPlayerPillOnCanvas(ctx, vals[0], valX, rY + 1, halfW, rowH - 4, { radius: 4, fontSize: nickFont });
        drawDarkPlayerPillOnCanvas(ctx, vals[1], valX + halfW + 4, rY + 1, halfW, rowH - 4, { radius: 4, fontSize: nickFont });
      } else if (vals.length === 1) {
        drawDarkPlayerPillOnCanvas(ctx, vals[0], valX, rY + 1, valW, rowH - 4, { radius: 4, fontSize: nickFont });
      } else {
        drawDarkPlayerPillOnCanvas(ctx, '', valX, rY + 1, valW, rowH - 4, { radius: 4 });
      }
      rY += rowH;
    }
    return secH;
  }

  window.__rtDebug = Object.freeze({
    cardGeometry: () => computeMapCardGeometry(),
    nickCapacity: (wPx, hPx) => {
      const f = getMapNickMaxFontPx(wPx, hPx);
      return describeNickCapacity(wPx - MAP_CARD_LIMITS.iconReservePx * 2 - 2, f);
    },
    renderPng: () => renderBossTacticsPngBytes(),
  });

  async function renderBossTacticsPngBytes() {
    const t = ensureTacticsState();
    const bossKey = t.activeBoss;
    const bossMeta = BOSS_META[bossKey];
    const isBql = bossKey === 'bql';

    // Preload CORS-safe icons for map corner badges (fast timeout fallback if offline)
    const imgMap = new Map();
    if (isBql) {
      const urls = new Set();
      for (const pos of Object.values(t.bql.positions || {})) {
        const info = lookupPlayerInfo(pos.name);
        if (info?.classIcon) urls.add(info.classIcon);
        const spUrl = resolveMemberSpecIcon(info, getEffectiveMemberRole(info));
        if (spUrl) urls.add(spUrl);
      }
      await Promise.all([...urls].map(async (u) => {
        const loaded = await loadCorsImage(u);
        if (loaded) imgMap.set(u, loaded);
      }));
    }

    return new Promise((resolve, reject) => {
      const W = isBql ? 1680 : 1120;
      const H = isBql ? 1110 : 540;
      // Експорт у 2× роздільності: у Discord / на екранах із масштабуванням текст не розмивається
      const EXPORT_SCALE = 2;
      const canvas = document.createElement('canvas');
      canvas.width = W * EXPORT_SCALE;
      canvas.height = H * EXPORT_SCALE;
      const ctx = canvas.getContext('2d');
      ctx.scale(EXPORT_SCALE, EXPORT_SCALE);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // 1. Frame & Top Header
      ctx.fillStyle = '#080d18';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(226, 183, 107, 0.55)';
      ctx.lineWidth = 3;
      roundRectPath(ctx, 8, 8, W - 16, H - 16, 14);
      ctx.stroke();

      const hdrGrad = ctx.createLinearGradient(0, 10, W, 10);
      hdrGrad.addColorStop(0, isBql ? '#2b101d' : '#0b2540');
      hdrGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = hdrGrad;
      roundRectPath(ctx, 18, 18, W - 36, 54, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 183, 107, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#e2b76b';
      ctx.font = '700 22px "Segoe UI", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const hdrSub = isBql
        ? (state.raidPlan?.title || 'ICC 25 HC')
        : `${getSindraDiffLabel(t.sindra.difficulty)} • Сейви та утіліті`;
      ctx.fillText(`${bossMeta.title}  •  ${hdrSub}`, 34, 45);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 14px "Segoe UI", sans-serif';
      ctx.textAlign = 'right';
      const nowStr = new Date().toLocaleDateString('uk-UA');
      ctx.fillText(`Warmane Inspector — ΜΟΛΩΝ ΛΑΒΕ  •  ${nowStr}`, W - 34, 45);

      // 2A. Sindragosa Saves-Only 2-Column Export
      if (!isBql) {
        const savesObj = t.sindra.saves;
        const colW = 528;
        const leftX = 24;
        const rightX = 568;
        const h1 = drawSaveSectionCardOnCanvas(ctx, SINDRA_SAVE_SECTIONS[0], savesObj, leftX, 88, colW, 'rgba(56, 189, 248, 0.42)', 30, 196);
        drawSaveSectionCardOnCanvas(ctx, SINDRA_SAVE_SECTIONS[1], savesObj, leftX, 88 + h1 + 14, colW, 'rgba(56, 189, 248, 0.42)', 30, 196);
        const h3 = drawSaveSectionCardOnCanvas(ctx, SINDRA_SAVE_SECTIONS[2], savesObj, rightX, 88, colW, 'rgba(56, 189, 248, 0.42)', 30, 196);

        const noteY = 88 + h3 + 14;
        const noteH = Math.max(110, 404 - h3);
        ctx.fillStyle = 'rgba(13, 21, 38, 0.94)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
        ctx.lineWidth = 1.5;
        roundRectPath(ctx, rightX, noteY, colW, noteH, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7dd3fc';
        ctx.font = '700 13px "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('Нотатка РЛа:', rightX + 14, noteY + 22);

        const noteTxt = (t.sindra.notes || '').trim() || '—';
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 13px "Segoe UI", sans-serif';
        const words = noteTxt.split(/\s+/);
        let line = '';
        let ly = noteY + 46;
        for (const w of words) {
          const test = line ? `${line} ${w}` : w;
          if (ctx.measureText(test).width > colW - 28 && line) {
            ctx.fillText(line, rightX + 14, ly);
            line = w;
            ly += 20;
            if (ly > noteY + noteH - 14) break;
          } else {
            line = test;
          }
        }
        if (line && ly <= noteY + noteH - 14) ctx.fillText(line, rightX + 14, ly);

        canvas.toBlob(async (blob) => {
          if (!blob) return reject(new Error('Не вдалося сформувати PNG'));
          try {
            resolve(new Uint8Array(await blob.arrayBuffer()));
          } catch (err) {
            reject(err);
          }
        }, 'image/png');
        return;
      }

      // 2B. BQL Left Panel: Taller Clean Room Map (1110 x 668, matching 1000x680 SVG!)
      const mapX = 22;
      const mapY = 86;
      const mapW = 1110;
      const mapH = 668;
      const sx = mapW / 1000;
      const sy = mapH / 680;

      ctx.save();
      roundRectPath(ctx, mapX, mapY, mapW, mapH, 12);
      ctx.clip();

      const bgGrad = ctx.createRadialGradient(
        mapX + mapW * 0.5, mapY + mapH * 0.24, 30,
        mapX + mapW * 0.5, mapY + mapH * 0.5, mapW * 0.65
      );
      bgGrad.addColorStop(0, '#3b1625');
      bgGrad.addColorStop(0.55, '#19162e');
      bgGrad.addColorStop(1, '#0b0f1e');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(mapX, mapY, mapW, mapH);

      drawCanvasPolygon(ctx, [[150,12],[850,12],[965,126],[986,258],[986,596],[915,664],[85,664],[14,596],[14,258],[35,126]], mapX, mapY, sx, sy);
      ctx.fillStyle = 'rgba(38, 32, 66, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = 'rgba(190, 107, 116, 0.30)';
      ctx.fillRect(mapX + 14 * sx, mapY + 578 * sy, 82 * sx, 86 * sy);
      ctx.fillRect(mapX + 904 * sx, mapY + 578 * sy, 82 * sx, 86 * sy);

      drawCanvasPolygon(ctx, [[195,14],[805,14],[805,228],[705,228],[655,274],[615,316],[385,316],[345,274],[295,228],[195,228]], mapX, mapY, sx, sy);
      ctx.fillStyle = 'rgba(217, 154, 108, 0.28)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 183, 107, 0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();

      drawCanvasPolygon(ctx, [[435,330],[565,330],[605,368],[666,368],[666,568],[595,568],[560,602],[440,602],[405,568],[334,568],[334,368],[395,368]], mapX, mapY, sx, sy);
      ctx.fillStyle = 'rgba(125, 211, 252, 0.22)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(125, 211, 252, 0.62)';
      ctx.font = '700 12px "Segoe UI", sans-serif';
      ctx.fillText('ЦЕНТР • ХІЛИ / КАСТЕРИ', mapX + 500 * sx, mapY + 356 * sy);
      ctx.fillStyle = 'rgba(196, 181, 253, 0.55)';
      ctx.font = '700 11.5px "Segoe UI", sans-serif';
      ctx.fillText('РДД ЛІВО', mapX + 166 * sx, mapY + 302 * sy);
      ctx.fillText('РДД ПРАВО', mapX + 834 * sx, mapY + 302 * sy);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.font = '700 12px "Segoe UI", sans-serif';
      ctx.fillText('▲ ВХІД У ЗАЛ ▲', mapX + 500 * sx, mapY + 650 * sy);

      const bx = mapX + 500 * sx;
      const by = mapY + 165 * sy;
      ctx.fillStyle = '#7f1d1d';
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, bx - 62, by - 18, 124, 36, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef2f2';
      ctx.font = '700 14px "Segoe UI", sans-serif';
      ctx.fillText('<< ЛАНА >>', bx, by + 1);

      // Uniform Cards on Map: той самий % розмір, що й у живій карті (computeMapCardGeometry),
      // шрифт ніка — максимальний для картки, довгі ніки автоматично підганяються (fitNickFont)
      const positions = t.bql.positions || {};
      const biteInfo = computeBiteWaves(t.bql);
      const cardGeom = computeMapCardGeometry();
      const pillW = Math.round((cardGeom.wPct / 100) * mapW);
      const pillH = Math.round((cardGeom.hPct / 100) * mapH);
      const mapNickFont = getMapNickMaxFontPx(pillW, pillH);
      for (const [low, pos] of Object.entries(positions)) {
        const info = lookupPlayerInfo(pos.name);
        const px = mapX + (pos.x / 100) * mapW;
        const py = mapY + (pos.y / 100) * mapH;
        const biteW = biteInfo.waveByLower.get(low);
        drawDarkPlayerPillOnCanvas(ctx, info.name, px - pillW / 2, py - pillH / 2, pillW, pillH, {
          radius: 7,
          biteWave: biteW,
          fontSize: mapNickFont,
          isMapCard: true,
          imgMap,
        });
      }

      ctx.restore();
      ctx.strokeStyle = 'rgba(226, 183, 107, 0.45)';
      ctx.lineWidth = 2;
      roundRectPath(ctx, mapX, mapY, mapW, mapH, 12);
      ctx.stroke();

      // 3. BQL Right Panel: Phase Saves Table (x=1148, w=510)
      // Висоту рядків рахуємо так, щоб таблиця сейвів заповнила всю висоту поруч із картою (mapY..mapY+mapH)
      const saveGap = 12;
      const saveHdrH = 34;
      const saveRowsTotal = BQL_SAVE_SECTIONS.reduce((n, sec) => n + sec.rows.length, 0);
      const saveFreeH = mapH - BQL_SAVE_SECTIONS.length * saveHdrH - (BQL_SAVE_SECTIONS.length - 1) * saveGap;
      const saveRowH = Math.max(30, Math.min(42, Math.floor(saveFreeH / Math.max(1, saveRowsTotal))));
      const saveStyle = {
        hdrH: saveHdrH,
        titleFont: 15,
        labelFont: 14,
        nickFont: Math.min(16, (saveRowH - 4) * 0.46),
      };
      let curY = mapY;
      for (const sec of BQL_SAVE_SECTIONS) {
        const secH = drawSaveSectionCardOnCanvas(ctx, sec, t.bql.saves, 1148, curY, 510, 'rgba(226, 183, 107, 0.42)', saveRowH, 178, saveStyle);
        curY += secH + saveGap;
      }

      // 4. BQL Bottom Strip: кожна хвиля — окрема панель з власним заголовком і відступами,
      //    пари «хто кусає → кого» з посиленими стрілками
      const bY = 772;
      const bH = H - bY - 22;
      ctx.fillStyle = 'rgba(10, 15, 27, 0.96)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1.5;
      roundRectPath(ctx, 22, bY, W - 44, bH, 10);
      ctx.fill();
      ctx.stroke();

      // Геометрія: 5 панелей; Bite 1..4 — по 1 підколонці пар, Bite 5 — 2 підколонки => 6 однакових підколонок
      const panelGap = 14;
      const panelPad = 8;
      const innerSubGap = 18;       // між двома підколонками Bite 5 (з пунктирним роздільником)
      const stripX = 34;
      const stripW = W - 68;
      const subColW = (stripW - panelGap * 4 - panelPad * 2 * 5 - innerSubGap) / 6;
      const arrowGap = 30;
      const pairH = 42;
      const rowStep = 58;
      const hdrH = 30;
      const panelTop = bY + 12;
      const panelH = bH - 24;
      const halfW = (subColW - arrowGap) / 2;
      const biteFont = Math.min(pairH * 0.4, 16); // далі fitNickFont зменшить лише ті ніки, що не влазять

      let cx = stripX;
      biteInfo.waves.forEach((wave) => {
        const cols = wave.pairs.length > 4 ? 2 : 1;
        const innerW = cols === 2 ? subColW * 2 + innerSubGap : subColW;
        const panelW = innerW + panelPad * 2;
        const wMeta = WAVE_META[wave.wave];

        // панель хвилі
        ctx.fillStyle = hexToRgba(wMeta.color, 0.07);
        ctx.strokeStyle = hexToRgba(wMeta.color, 0.55);
        ctx.lineWidth = 1.5;
        roundRectPath(ctx, cx, panelTop, panelW, panelH, 9);
        ctx.fill();
        ctx.stroke();

        // заголовок хвилі
        const hx = cx + panelPad;
        const hy = panelTop + panelPad;
        ctx.fillStyle = hexToRgba(wMeta.color, 0.3);
        ctx.strokeStyle = wMeta.color;
        ctx.lineWidth = 1.5;
        roundRectPath(ctx, hx, hy, innerW, hdrH, 6);
        ctx.fill();
        ctx.stroke();
        ctx.save();
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 15px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 1;
        ctx.fillText(`${wave.title}  •  ${wMeta.time}`, hx + innerW / 2, hy + hdrH / 2 + 0.5, innerW - 12);
        ctx.restore();

        // пунктирний роздільник між підколонками Bite 5
        if (cols === 2) {
          const dx = hx + subColW + innerSubGap / 2;
          ctx.save();
          ctx.strokeStyle = hexToRgba(wMeta.color, 0.4);
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(dx, hy + hdrH + 12);
          ctx.lineTo(dx, panelTop + panelH - panelPad - 2);
          ctx.stroke();
          ctx.restore();
        }

        wave.pairs.forEach((pair, pi) => {
          const colIdx = cols === 2 ? Math.floor(pi / 4) : 0;
          const rowIdx = cols === 2 ? (pi % 4) : pi;
          const px = hx + colIdx * (subColW + innerSubGap);
          const py = hy + hdrH + 12 + rowIdx * rowStep;
          const pillOpts = { radius: 6, fontSize: biteFont };

          drawDarkPlayerPillOnCanvas(ctx, pair.src, px, py, halfW, pairH, pillOpts);
          drawCrispBiteArrowOnCanvas(
            ctx,
            px + halfW + 5,
            px + halfW + arrowGap - 4,
            py + pairH / 2,
            pair.dst ? wMeta.color : '#64748b',
            { dim: !pair.dst || !pair.src },
          );
          drawDarkPlayerPillOnCanvas(ctx, pair.dst, px + halfW + arrowGap, py, halfW, pairH, pillOpts);
        });

        cx += panelW + panelGap;
      });

      canvas.toBlob(async (blob) => {
        if (!blob) return reject(new Error('Не вдалося сформувати PNG'));
        try {
          resolve(new Uint8Array(await blob.arrayBuffer()));
        } catch (err) {
          reject(err);
        }
      }, 'image/png');
    });
  }

  // ===========================================================================
  // MAIN RENDER & EVENT WIRING
  // ===========================================================================
  function render() {
    const t = ensureTacticsState();
    if (!t) return;
    const bossKey = t.activeBoss;
    const isBql = bossKey === 'bql';

    document.querySelectorAll('.rt-boss-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.rtBoss === bossKey);
    });
    $('rtRadiusToggleBtn')?.classList.toggle('rt-toggle-active', Boolean(t.showRadius));
    $('rtSindraControlsWrap')?.classList.toggle('hidden', isBql);
    const badgeSel = $('rtBadgeStyleSelect');
    if (badgeSel) {
      badgeSel.classList.toggle('hidden', !isBql);
      if (badgeSel.value !== getBiteBadgeStyle()) badgeSel.value = getBiteBadgeStyle();
    }
    $('rtLeftCol')?.classList.toggle('hidden', !isBql);
    $('rtBitesCard')?.classList.toggle('hidden', !isBql);
    $('rtMainGrid')?.classList.toggle('saves-only', !isBql);

    document.querySelectorAll('[data-rt-sdiff]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.rtSdiff === t.sindra.difficulty);
    });

    if (isBql) {
      renderArenaBackgroundSvg();
      renderArenaTokensAndTray();
      renderBitesPanel();
    }
    renderSavesPanel();

    if (ui.modalTarget) {
      renderPlayerModalContent();
    }
  }

  function wireEvents() {
    if (ui.wired) return;
    ui.wired = true;

    // Boss switcher
    document.querySelectorAll('.rt-boss-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = ensureTacticsState();
        if (!t) return;
        t.activeBoss = btn.dataset.rtBoss === 'sindra' ? 'sindra' : 'bql';
        ui.hoveredPair = null;
        ui.spotlightLow = '';
        closePlayerModal();
        schedulePersistRaidPlan();
        render();
      });
    });

    // Candidate Pool filter (DPS vs All)
    document.querySelectorAll('[data-bite-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        ui.bitePoolFilter = btn.dataset.biteFilter === 'all' ? 'all' : 'dps';
        renderBitesPanel();
      });
    });

    // Sindragosa difficulty switcher
    document.querySelectorAll('[data-rt-sdiff]').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = ensureTacticsState();
        if (!t) return;
        t.sindra.difficulty = btn.dataset.rtSdiff || '25nm';
        schedulePersistRaidPlan();
        render();
      });
    });

    // 6-yard spread circle toggle
    $('rtRadiusToggleBtn')?.addEventListener('click', () => {
      const t = ensureTacticsState();
      if (!t) return;
      t.showRadius = !t.showRadius;
      schedulePersistRaidPlan();
      render();
    });

    // Modal controls
    $('rtModalCloseBtn')?.addEventListener('click', closePlayerModal);
    $('rtPlayerModal')?.addEventListener('click', (e) => {
      if (e.target === $('rtPlayerModal')) closePlayerModal();
    });
    $('rtModalSearch')?.addEventListener('input', () => renderPlayerModalContent());
    $('rtModalSearch')?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closePlayerModal();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const firstCard = $('rtModalBody')?.querySelector('.rt-modal-pcard');
        if (firstCard?.dataset.playerName) {
          applyModalSelection(firstCard.dataset.playerName);
        }
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && ui.modalTarget) {
        e.stopPropagation();
        closePlayerModal();
      }
    });

    // HTML5 Drag & Drop onto Arena Stage
    const stage = $('rtArenaStage');
    if (stage) {
      stage.addEventListener('dragover', (e) => {
        if (!e.dataTransfer.types.includes('text/rt-player')) return;
        e.preventDefault();
        stage.classList.add('drag-over-arena');
        const rect = stage.getBoundingClientRect();
        const xPct = ((e.clientX - rect.left) / rect.width) * 100;
        const yPct = ((e.clientY - rect.top) / rect.height) * 100;
        const nearest = !e.altKey ? findNearestSlot(BOSS_META.bql.slots, xPct, yPct, null, 7.2) : null;
        document.querySelectorAll('#rtArenaSlotsLayer .rt-snap-slot').forEach(s => {
          s.classList.toggle('snap-hot', Boolean(nearest && s.dataset.slotId === nearest.id));
        });
      });
      stage.addEventListener('dragleave', (e) => {
        if (!stage.contains(e.relatedTarget)) {
          stage.classList.remove('drag-over-arena');
          document.querySelectorAll('#rtArenaSlotsLayer .rt-snap-slot.snap-hot').forEach(s => s.classList.remove('snap-hot'));
        }
      });
      stage.addEventListener('drop', (e) => {
        const name = e.dataTransfer.getData('text/rt-player');
        stage.classList.remove('drag-over-arena');
        document.querySelectorAll('#rtArenaSlotsLayer .rt-snap-slot.snap-hot').forEach(s => s.classList.remove('snap-hot'));
        if (!name) return;
        e.preventDefault();
        const rect = stage.getBoundingClientRect();
        const xPct = ((e.clientX - rect.left) / rect.width) * 100;
        const yPct = ((e.clientY - rect.top) / rect.height) * 100;
        placePlayerOnArena(name, { x: xPct, y: yPct, free: e.altKey });
      });
    }

    // Auto-fill & Clear buttons
    $('rtAutoPlaceBtn')?.addEventListener('click', () => autoPlaceRosterOnArena(false));
    $('rtClearMapBtn')?.addEventListener('click', () => {
      const t = ensureTacticsState();
      if (!t) return;
      t.bql.positions = {};
      schedulePersistRaidPlan();
      renderArenaTokensAndTray();
      renderBitesPanel();
      showToast('Карту кімнати очищено', 'info', 1700);
    });

    $('rtAutoSavesBtn')?.addEventListener('click', () => autoFillBossSaves(false));
    $('rtClearSavesBtn')?.addEventListener('click', () => {
      const t = ensureTacticsState();
      if (!t) return;
      if (t.activeBoss === 'bql') t.bql.saves = defaultBqlState().saves;
      else t.sindra.saves = defaultSindraState().saves;
      schedulePersistRaidPlan();
      renderSavesPanel();
      showToast('Сейви очищено', 'info', 1700);
    });

    $('rtAutoBitesBtn')?.addEventListener('click', () => autoFillBqlBites(false));
    $('rtClearBitesBtn')?.addEventListener('click', () => {
      const t = ensureTacticsState();
      if (!t) return;
      t.bql.bites = defaultBqlState().bites;
      ui.activeBiteSlot = { wave: 1, pairIdx: 0 };
      ui.biteSlotManuallyPicked = false;
      schedulePersistRaidPlan();
      renderBitesPanel();
      renderArenaTokensAndTray();
      showToast('Планувальник укусів очищено', 'info', 1700);
    });

    $('rtAutoAllBtn')?.addEventListener('click', () => {
      const t = ensureTacticsState();
      if (!t) return;
      if (t.activeBoss === 'bql') {
        autoPlaceRosterOnArena(true);
        autoFillBossSaves(true);
        autoFillBqlBites(true);
        showToast(`Автоматично заповнено карту, сейви та укуси для «${BOSS_META.bql.shortTitle}»`, 'success', 2600);
      } else {
        autoFillBossSaves(true);
        showToast('Автоматично заповнено сейви та утіліті для Сіндрагоси', 'success', 2600);
      }
    });

    // 2-click safe Reset for current boss
    $('rtResetBossBtn')?.addEventListener('click', () => {
      const btn = $('rtResetBossBtn');
      if (!btn) return;
      if (btn.dataset.armed !== '1') {
        btn.dataset.armed = '1';
        btn.classList.add('btn-danger-armed');
        btn.textContent = 'Скинути?';
        if (ui.resetArmedTimer) clearTimeout(ui.resetArmedTimer);
        ui.resetArmedTimer = setTimeout(() => {
          btn.dataset.armed = '0';
          btn.classList.remove('btn-danger-armed');
          btn.textContent = '↺';
        }, 4000);
        return;
      }
      if (ui.resetArmedTimer) clearTimeout(ui.resetArmedTimer);
      btn.dataset.armed = '0';
      btn.classList.remove('btn-danger-armed');
      btn.textContent = '↺';

      const t = ensureTacticsState();
      if (!t) return;
      if (t.activeBoss === 'bql') t.bql = defaultBqlState();
      else t.sindra = defaultSindraState();
      ui.biteSlotManuallyPicked = false;
      persistRaidPlanNow();
      render();
      showToast(`Схему «${BOSS_META[t.activeBoss].shortTitle}» скинуто`, 'info', 2100);
    });

    // Exports
    $('rtCopyPngBtn')?.addEventListener('click', async () => {
      try {
        const bytes = await renderBossTacticsPngBytes();
        await window.warmaneAPI.copyPngToClipboard(bytes);
        showToast('Картинку PNG скопійовано у буфер! Вставте в Discord через Ctrl+V.', 'success', 4200);
      } catch (err) {
        showToast(`Помилка копіювання PNG: ${err.message}`, 'error', 4200);
      }
    });

    $('rtBadgeStyleSelect')?.addEventListener('change', (e) => {
      const t = ensureTacticsState();
      if (!t) return;
      const val = e.target.value;
      if (!BITE_BADGE_STYLES.includes(val)) return;
      t.badgeStyle = val; // зберігається в raid-plan.json разом з рештою тактики
      schedulePersistRaidPlan();
      renderArenaTokensAndTray();
    });

    $('rtSavePngBtn')?.addEventListener('click', async () => {
      try {
        const t = ensureTacticsState();
        const bossKey = t.activeBoss;
        const bytes = await renderBossTacticsPngBytes();
        const fileName = bossKey === 'bql'
          ? 'BQL-Lanathel-25HC.png'
          : `Sindragosa-${t.sindra.difficulty.toUpperCase()}-Saves.png`;
        const res = await window.warmaneAPI.savePngFile(bytes, fileName);
        if (!res?.canceled) {
          showToast(`PNG збережено: ${res.path}`, 'success', 3800);
        }
      } catch (err) {
        showToast(`Помилка збереження PNG: ${err.message}`, 'error', 4200);
      }
    });

    $('rtCopyTextBtn')?.addEventListener('click', () => {
      const txt = buildBossTacticsText();
      window.warmaneAPI.copyText(txt);
      showToast('Текст тактики скопійовано в буфер обміну!', 'success', 3200);
    });
  }

  wireEvents();

  window.RaidTactics = {
    render,
    ensureState: ensureTacticsState,
  };
})();
