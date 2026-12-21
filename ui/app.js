/* Warmane Raid Inspector — Frontend Controller (ΜΟΛΩΝ ΛΑΒΕ Edition) */

const state = {
  config: {},
  character: null,
  activeSpecIdx: 0,
  activeRaidId: 'icc',
  raidFilterMode: 'milestones',
  guildData: null,
  guildSubView: 'roster',
  guildFightsData: null,
  guildFightsMode: 'ALL',
  selectedFightId: null,
  selectedFightDetails: null,
  guildFilters: {
    classes: new Set(),
    ranks: new Set(),
    roles: new Set(),
    profs: new Set(),
    activities: new Set(),
    spec: '',
    sort: 'default',
  },
  lcCatalog: [],
  lcState: {
    queues: {},
    killLog: [],
    plannedEvents: [],
    dryStreaks: {},
    todos: [],
    customItems: [],
    rulesNote: '',
  },
  lcRaidFilter: 'ALL',
  lcDifficulty: 'all',
  lcSelectedItemKey: 'ALL',
  lcAddItemKey: 'sts',
  lcAddDiff: 'hc',
  lcMasterSearch: '',
  lcMasterStatus: '',
  lcDragIdx: null,
  lcDragQueueKey: null,
  lcSelectedDate: '',
  lcCalYear: new Date().getFullYear(),
  lcCalMonth: new Date().getMonth(),
  lcCalFilterMode: 'day',
  lcQueueSubTab: 'queue',
  lcSideTab: 'calendar',
  lcExpandedCandId: null,
  cachedPlayersMap: {},
  queue: [],
  raidPlan: {
    title: 'ICC 25 HC',
    size: 25,
    realm: 'Lordaeron',
    updatedAt: 0,
    members: [],
  },
  rbViewMode: 'groups',
  rbDragName: null,
  rbScanning: false,
  whispers: [],
  spellCache: new Map(),
  itemTooltipCache: new Map(),
};

const SLOT_LABELS_UA = {
  head: 'Голова', neck: 'Шия', shoulder: 'Плечі', back: 'Спина',
  chest: 'Груди', shirt: 'Сорочка', tabard: 'Накидка', wrist: "Зап'ястя",
  hands: 'Руки', waist: 'Пояс', legs: 'Ноги', feet: 'Ступні',
  finger1: 'Перстень 1', finger2: 'Перстень 2', trinket1: 'Аксесуар 1', trinket2: 'Аксесуар 2',
  mainhand: 'Права рука', offhand: 'Ліва рука', ranged: 'Дальній / Реліквія',
};

const WOW_CLASSES_META = [
  { name: 'Warrior', ua: 'Воїн', color: '#C79C6E', icon: 'https://cdn.warmane.com/wotlk/icons/medium/classicon_warrior.jpg' },
  { name: 'Paladin', ua: 'Паладин', color: '#F58CBA', icon: 'https://cdn.warmane.com/wotlk/icons/medium/classicon_paladin.jpg' },
  { name: 'Death Knight', ua: 'ДК', color: '#C41F3B', icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_deathknight_classicon.jpg' },
  { name: 'Hunter', ua: 'Хант', color: '#ABD473', icon: 'https://cdn.warmane.com/wotlk/icons/medium/classicon_hunter.jpg' },
  { name: 'Rogue', ua: 'Рога', color: '#FFF569', icon: 'https://cdn.warmane.com/wotlk/icons/medium/classicon_rogue.jpg' },
  { name: 'Priest', ua: 'Пріст', color: '#FFFFFF', icon: 'https://cdn.warmane.com/wotlk/icons/medium/classicon_priest.jpg' },
  { name: 'Shaman', ua: 'Шаман', color: '#0070DE', icon: 'https://cdn.warmane.com/wotlk/icons/medium/classicon_shaman.jpg' },
  { name: 'Mage', ua: 'Маг', color: '#69CCF0', icon: 'https://cdn.warmane.com/wotlk/icons/medium/classicon_mage.jpg' },
  { name: 'Warlock', ua: 'Варлок', color: '#9482C9', icon: 'https://cdn.warmane.com/wotlk/icons/medium/classicon_warlock.jpg' },
  { name: 'Druid', ua: 'Друїд', color: '#FF7D0A', icon: 'https://cdn.warmane.com/wotlk/icons/medium/classicon_druid.jpg' },
];

const ROLE_META = {
  tank: { label: 'Танк', icon: 'https://cdn.warmane.com/wotlk/icons/medium/ability_warrior_defensivestance.jpg' },
  healer: { label: 'Хіл', icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_flashheal.jpg' },
  melee: { label: 'МДД', icon: 'https://cdn.warmane.com/wotlk/icons/medium/ability_dualwield.jpg' },
  ranged: { label: 'РДД', icon: 'https://cdn.warmane.com/wotlk/icons/medium/ability_marksmanship.jpg' },
};

const WOW_PROFESSIONS = [
  'Engineering', 'Jewelcrafting', 'Tailoring', 'Enchanting',
  'Blacksmithing', 'Alchemy', 'Leatherworking', 'Inscription',
  'Mining', 'Herbalism', 'Skinning',
];

const LC_CANDIDATE_STATUSES = [
  { value: 'waiting', label: '🎯 Основа (MS)' },
  { value: 'thinking', label: '🤔 На розгляді' },
  { value: 'offspec', label: '🔄 Офспек / Твін' },
  { value: 'sub', label: '🪑 Заміна' },
];

const UA_MONTH_NAMES = [
  'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
  'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень',
];

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pluralUa(n, one, few, many) {
  const abs = Math.abs(Number(n) || 0);
  const n100 = abs % 100;
  const n10 = abs % 10;
  if (n100 >= 11 && n100 <= 14) return many;
  if (n10 === 1) return one;
  if (n10 >= 2 && n10 <= 4) return few;
  return many;
}

function debounce(fn, ms = 200) {
  let t = null;
  return (...args) => {
    if (t) clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

let toastTimer = null;
function showToast(msg, type = 'info', duration = 3500) {
  const el = $('statusToast');
  el.textContent = msg;
  el.className = `status-toast ${type}`;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
}

function setLoading(visible, text = 'Завантаження даних з Warmane Armory...') {
  $('loadingText').textContent = text;
  $('loadingOverlay').classList.toggle('hidden', !visible);
}

// --- Defense-in-depth Tooltip Sanitizer ---
const ALLOWED_ASSET_HOSTS = new Set([
  'cdn.warmane.com',
  'armory.warmane.com',
  'cdn.cavernoftime.com',
  'wotlk.cavernoftime.com',
]);

function safeAssetUrl(u) {
  if (!u || typeof u !== 'string') return '';
  let s = u.trim();
  if (s.startsWith('//')) s = 'https:' + s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== 'https:' || !ALLOWED_ASSET_HOSTS.has(parsed.hostname.toLowerCase())) return '';
    return parsed.href;
  } catch {
    return '';
  }
}

const ALLOWED_TT_TAGS = new Set([
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH',
  'DIV', 'SPAN', 'B', 'STRONG', 'I', 'EM', 'BR', 'A',
  'SMALL', 'UL', 'LI', 'P', 'IMG', 'HR',
]);

const ALLOWED_TT_STYLE_PROPS = new Set([
  'background-image', 'background', 'background-repeat', 'background-position',
  'padding', 'padding-left', 'padding-right', 'padding-top', 'padding-bottom',
  'margin', 'margin-left', 'margin-right', 'margin-top', 'margin-bottom',
  'color', 'float', 'text-align', 'white-space', 'display',
  'font-size', 'font-weight', 'font-style', 'width', 'height',
  'vertical-align', 'line-height',
]);

function sanitizeStyleText(styleStr) {
  const safe = [];
  for (const decl of String(styleStr || '').split(';')) {
    const i = decl.indexOf(':');
    if (i === -1) continue;
    const prop = decl.slice(0, i).trim().toLowerCase();
    let val = decl.slice(i + 1).trim();
    if (!ALLOWED_TT_STYLE_PROPS.has(prop) || !val) continue;
    if (/(?:expression|javascript:|vbscript:|data:|behavior|@import)/i.test(val)) continue;
    if (/url\s*\(/i.test(val)) {
      let ok = true;
      val = val.replace(/url\s*\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, (_, _q, raw) => {
        const clean = safeAssetUrl(raw);
        if (!clean) { ok = false; return ''; }
        return `url("${clean}")`;
      });
      if (!ok) continue;
    }
    safe.push(`${prop}: ${val}`);
  }
  return safe.join('; ');
}

function sanitizeTooltipFragment(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html || '');

  function cleanNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;

    const tag = node.tagName.toUpperCase();
    if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'FORM', 'INPUT', 'META', 'LINK'].includes(tag)) {
      return null;
    }
    if (!ALLOWED_TT_TAGS.has(tag)) {
      const frag = document.createDocumentFragment();
      for (const ch of node.childNodes) {
        const c = cleanNode(ch);
        if (c) frag.appendChild(c);
      }
      return frag;
    }

    const out = document.createElement(tag === 'A' ? 'span' : tag.toLowerCase());
    for (const attr of node.attributes) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) continue;
      if (name === 'class') {
        const cls = attr.value.replace(/[^a-zA-Z0-9_\-\s]/g, '').trim();
        if (cls) out.setAttribute('class', cls);
      } else if (name === 'colspan' || name === 'rowspan') {
        const n = Number(attr.value);
        if (Number.isInteger(n) && n > 0 && n <= 20) out.setAttribute(name, String(n));
      } else if (name === 'width' && /^\d{1,4}(?:%|px)?$/.test(attr.value.trim())) {
        out.setAttribute('width', attr.value.trim());
      } else if (name === 'src' && tag === 'IMG') {
        const cleanSrc = safeAssetUrl(attr.value);
        if (cleanSrc) out.setAttribute('src', cleanSrc);
      } else if (name === 'style') {
        const cleanSt = sanitizeStyleText(attr.value);
        if (cleanSt) out.setAttribute('style', cleanSt);
      }
    }

    for (const ch of node.childNodes) {
      const c = cleanNode(ch);
      if (c) out.appendChild(c);
    }
    return out;
  }

  const outFrag = document.createDocumentFragment();
  for (const ch of tpl.content.childNodes) {
    const c = cleanNode(ch);
    if (c) outFrag.appendChild(c);
  }
  return outFrag;
}

// --- Floating WoW Tooltip ---
const ttEl = $('wowTooltip');

function showTooltip(html, evt) {
  if (!html) return;
  ttEl.replaceChildren(sanitizeTooltipFragment(html));
  ttEl.classList.remove('hidden');
  moveTooltip(evt);
}

function moveTooltip(evt) {
  if (ttEl.classList.contains('hidden')) return;
  const pad = 14;
  const w = ttEl.offsetWidth || 300;
  const h = ttEl.offsetHeight || 150;
  let x = evt.clientX + pad;
  let y = evt.clientY + pad;
  if (x + w > window.innerWidth - 10) x = evt.clientX - w - pad;
  if (y + h > window.innerHeight - 10) y = window.innerHeight - h - 10;
  if (y < 10) y = 10;
  if (x < 10) x = 10;
  ttEl.style.left = `${x}px`;
  ttEl.style.top = `${y}px`;
}

function hideTooltip() {
  ttEl.classList.add('hidden');
}

function attachTooltip(el, getHtmlOrPromise) {
  el.addEventListener('mouseenter', async (e) => {
    const res = getHtmlOrPromise();
    if (typeof res === 'string') {
      showTooltip(res, e);
    } else if (res && typeof res.then === 'function') {
      showTooltip('<div class="q0">Завантаження опису...</div>', e);
      const html = await res;
      if (html && el.matches(':hover')) {
        showTooltip(html, e);
      }
    }
  });
  el.addEventListener('mousemove', moveTooltip);
  el.addEventListener('mouseleave', hideTooltip);
}

async function getItemTooltipHtml(itemId) {
  if (!itemId) return '';
  if (state.itemTooltipCache.has(itemId)) return state.itemTooltipCache.get(itemId);
  const res = await window.warmaneAPI.fetchItemTooltip(itemId);
  const html = res?.tooltipHtml || '';
  if (html) state.itemTooltipCache.set(itemId, html);
  return html;
}

async function getSpellTooltipHtml(spellId) {
  if (state.spellCache.has(spellId)) return state.spellCache.get(spellId);
  const sp = await window.warmaneAPI.fetchSpell(spellId);
  const html = sp?.tooltipHtml || `<div class="q1">Spell #${spellId}</div>`;
  state.spellCache.set(spellId, html);
  return html;
}

// --- Tabs & Home Dashboard ---
function switchTab(tabName) {
  document.querySelectorAll('.nav-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${tabName}`));
  if (typeof closeGuildSpecMenu === 'function') closeGuildSpecMenu();
}

function showHomeDashboard() {
  switchTab('character');
  $('charView').classList.add('hidden');
  $('charEmptyState').classList.remove('hidden');
  updateDashboardStats();
}

function updateDashboardStats() {
  if ($('dashHistoryCount')) $('dashHistoryCount').textContent = String((state.config.history || []).length);

  let activeQueues = 0;
  for (const list of Object.values(state.lcState.queues || {})) {
    if (Array.isArray(list) && list.some(c => c.status !== 'received')) activeQueues++;
  }
  if ($('dashCouncilCount')) $('dashCouncilCount').textContent = String(activeQueues);
  if ($('dashGuildIndexCount') && state.guildIndexCount) {
    $('dashGuildIndexCount').textContent = String(state.guildIndexCount);
  }
}

function syncCharacterIntoGuildRoster(char) {
  if (!char?.name || !state.guildData?.roster) return;
  if ((state.guildData.realm || '').toLowerCase() !== (char.realm || '').toLowerCase()) return;
  const member = state.guildData.roster.find(m => m.name.toLowerCase() === char.name.toLowerCase());
  if (!member) return;

  const activeSpecObj = char.talentSpecs?.find(s => s.active) || char.talentSpecs?.[0];
  const offSpecObj = char.talentSpecs?.find(s => s !== activeSpecObj);
  const activeSpecName = activeSpecObj?.name || char.talentsSummary?.[0]?.tree || null;
  const activeSplit = activeSpecObj?.trees
    ? activeSpecObj.trees.map(t => t.points || 0).join('/')
    : (char.talentsSummary?.[0]?.points ? char.talentsSummary[0].points.join('/') : null);
  const offSpecSplit = offSpecObj?.trees
    ? `${offSpecObj.name} (${offSpecObj.trees.map(t => t.points || 0).join('/')})`
    : null;

  const inferred = inferCharacterRoleFromFullData(char);
  const role = inferred || (activeSpecName ? inferRaidRole(char.class, activeSpecName) : 'unknown');

  member.cachedGS = char.gearScore || null;
  member.cachedGsColor = char.gsColor || null;
  member.cachedGrade = char.audit?.grade || null;
  member.cachedSpec = activeSpecName;
  member.cachedSpecIcon = activeSpecObj?.icon || null;
  member.cachedTalentSplit = activeSplit;
  member.cachedOffSpec = offSpecSplit;
  member.cachedRole = role;
  member.cachedBadges = (char.raidProgression?.badges || []).slice(0, 6).map(b => b.tag);
  buildGuildSidebarFacets();
  renderGuildTable();
}

function upsertPlayerIntoCachedMap(char) {
  if (!char?.name) return;
  const activeRealm = ($('realmSelect')?.value || state.config.defaultRealm || 'Lordaeron').toLowerCase();
  if ((char.realm || '').toLowerCase() !== activeRealm) return;
  const activeSpec = char.talentSpecs?.find(s => s.active) || char.talentSpecs?.[0];
  const spec = activeSpec?.name || char.talentsSummary?.[0]?.tree || '';
  const talentSplit = activeSpec?.trees?.length
    ? activeSpec.trees.map(t => t.points || 0).join('/')
    : (char.talentsSummary?.[0]?.points ? char.talentsSummary[0].points.join('/') : '');
  const role = inferCharacterRoleFromFullData(char) || (spec ? inferRaidRole(char.class, spec) : '');
  const utilities = extractWotlkUtilitiesFromFullData(char);
  const equip = (char.equipment || [])
    .filter(eq => eq.itemId && ['trinket1', 'trinket2', 'mainhand', 'offhand', 'ranged'].includes(eq.slotKey))
    .map(eq => ({
      slotKey: eq.slotKey,
      itemId: eq.itemId,
      name: eq.name || `Item #${eq.itemId}`,
      ilvl: eq.ilvl || 0,
      icon: eq.icon || '',
    }));
  state.cachedPlayersMap[char.name.toLowerCase()] = {
    name: char.name,
    class: char.class,
    classColor: char.classColor,
    classIcon: char.classIcon,
    gs: char.gearScore || 0,
    spec,
    specIcon: activeSpec?.icon || '',
    talentSplit,
    role,
    pvpCount: Number(char.audit?.summary?.pvpItems || 0),
    auditGrade: char.audit?.grade || '',
    utilities,
    equip,
  };
}

function renderHeroBadges(c) {
  const badgesEl = $('heroBadges');
  if (!badgesEl || !c) return;
  badgesEl.innerHTML = '';
  const badges = c.raidProgression?.badges || [];
  const keyKills = c.bossKills?.keyKills || {};
  if (badges.length === 0) {
    badgesEl.innerHTML = '<span style="font-size:11px;color:var(--text-muted)">Немає ключових досягнень ICC / RS / ToGC</span>';
    return;
  }
  for (const b of badges.slice(0, 8)) {
    const kCnt = Number(keyKills[b.tag] || 0);
    const span = document.createElement('span');
    span.className = 'raid-badge';
    span.style.color = b.color;
    span.innerHTML = kCnt > 0
      ? `${esc(b.tag)} <span class="badge-kills">×${kCnt}</span>`
      : esc(b.tag);
    span.title = `${b.title}${b.date ? ' (' + b.date + ')' : ''}${kCnt > 0 ? ' • Убито разів: ' + kCnt : ''}`;
    span.addEventListener('click', () => {
      if (kCnt > 0) state.raidFilterMode = 'kills';
      if (state.character) {
        renderRaids(state.character);
        ensureCharacterRaidsEnriched(state.character);
      }
      switchTab('raids');
    });
    badgesEl.appendChild(span);
  }
}
let inspectReqSeq = 0;
let inFlightInspectKey = '';
let raidsEnrichTimer = null;
let raidsEnrichInFlightKey = '';

async function ensureCharacterRaidsEnriched(char) {
  if (!char?.name || (char.level && char.level < 80)) return;
  const hasUlduar = char.raidProgression?.raids?.some(r => r.id === 'ulduar' && r.totalCount > 0);
  if (char.bossKills && hasUlduar) return;
  if (!window.warmaneAPI.enrichCharacterRaids) return;

  const key = `${(char.realm || '').toLowerCase()}::${char.name.toLowerCase()}`;
  if (raidsEnrichInFlightKey === key) return;
  raidsEnrichInFlightKey = key;
  try {
    const res = await window.warmaneAPI.enrichCharacterRaids(char.name, char.realm);
    if (
      state.character &&
      state.character.name.toLowerCase() === String(res.name || char.name).toLowerCase() &&
      state.character.realm.toLowerCase() === String(res.realm || char.realm).toLowerCase()
    ) {
      if (res.raidProgression) state.character.raidProgression = res.raidProgression;
      if (res.bossKills) state.character.bossKills = res.bossKills;
      renderHeroBadges(state.character);
      renderRaids(state.character);
    }
  } catch {} finally {
    if (raidsEnrichInFlightKey === key) raidsEnrichInFlightKey = '';
  }
}

function scheduleIdleRaidsEnrichment(char) {
  if (raidsEnrichTimer) {
    clearTimeout(raidsEnrichTimer);
    raidsEnrichTimer = null;
  }
  if (!char?.name || (char.level && char.level < 80)) return;
  const activeTabBtn = document.querySelector('.nav-tab.active');
  if (activeTabBtn?.dataset.tab === 'raids') {
    ensureCharacterRaidsEnriched(char);
    return;
  }
  // Wait 1.6s of idle viewing so rapid multi-player PUG inspects waste zero secondary POST requests!
  raidsEnrichTimer = setTimeout(() => {
    raidsEnrichTimer = null;
    if (state.character === char) {
      ensureCharacterRaidsEnriched(char);
    }
  }, 1600);
}

async function doInspect(name, realm, force = false) {
  const targetName = (name || $('charInput').value || '').trim();
  const targetRealm = (realm || $('realmSelect').value || state.config.defaultRealm || 'Lordaeron').trim();
  if (!targetName) {
    showToast('Введіть нік персонажа', 'error');
    return;
  }

  const key = `${targetRealm.toLowerCase()}::${targetName.toLowerCase()}`;
  if (!force && inFlightInspectKey === key) {
    return;
  }

  const reqId = ++inspectReqSeq;
  inFlightInspectKey = key;

  $('headerCharSuggest')?.classList.add('hidden');
  $('charInput').value = targetName;
  $('realmSelect').value = targetRealm;
  setLoading(true, `Інспект ${targetName} (${targetRealm})...`);

  try {
    const char = await window.warmaneAPI.inspectCharacter(targetName, targetRealm, force, false);
    if (reqId !== inspectReqSeq) return;
    state.character = char;
    state.activeSpecIdx = 0;
    renderCharacter(char);
    renderTalents(char);
    renderRaids(char);
    upsertPlayerIntoCachedMap(char);
    syncCharacterIntoGuildRoster(char);
    if (isPlayerInRaidPlan(char.name)) {
      addMemberToRaidPlan(char, { realm: char.realm });
    }
    switchTab('character');
    setLoading(false);
    scheduleIdleRaidsEnrichment(char);
    showToast(
      `${char.name}: ${char.gearScore} GS | Аудит ${char.audit.grade} (${char.audit.score}%)${char.fromCache ? ' [кеш]' : ''}`,
      'success'
    );
    refreshConfigHistory().catch(() => {});
  } catch (err) {
    if (reqId === inspectReqSeq) {
      showToast(err.message || 'Помилка завантаження Armory', 'error', 5000);
    }
  } finally {
    if (reqId === inspectReqSeq) {
      inFlightInspectKey = '';
      setLoading(false);
    }
  }
}

// --- Render Tab 1: Character Paperdoll & RL Audit ---
function renderCharacter(c) {
  $('charEmptyState').classList.add('hidden');
  $('charView').classList.remove('hidden');

  $('heroClassIcon').src = c.classIcon;
  $('heroLevel').textContent = c.level;
  const dot = $('heroOnlineDot');
  dot.classList.toggle('online', c.online);
  dot.title = c.online ? 'Онлайн у грі' : 'Офлайн';

  $('heroName').textContent = c.name;
  $('heroName').style.color = c.classColor;
  $('heroGuild').textContent = c.guild ? `<${c.guild}>` : '';
  $('heroRealm').textContent = c.realm;

  const activeSpec = c.talentSpecs?.find(s => s.active) || c.talentSpecs?.[0];
  const mainSpec = activeSpec?.name || c.talentsSummary?.[0]?.tree || '';
  $('heroSubtitle').textContent = `${c.level} ${c.race} ${c.class}${mainSpec ? ' • ' + mainSpec : ''} • ${c.achievementPoints} очок досягнень`;

  // Key Raid Badges (with exact Boss Kill multipliers when available)
  renderHeroBadges(c);

  $('heroGS').textContent = c.gearScore;
  $('heroGS').style.color = c.gsColor;
  $('heroIlvl').textContent = `Avg iLvl: ${c.avgIlvl}`;
  updateHeroRaidBtn();

  const auditBox = $('heroAuditBox');
  auditBox.className = `metric-box audit-box ${c.audit.verdictClass}`;
  $('heroGrade').textContent = c.audit.grade;
  $('heroScore').textContent = `${c.audit.score}%`;
  $('heroVerdict').textContent = c.audit.verdict;

  const s = c.audit.summary;
  const sockTileCls = s.emptySockets > 0 ? 'bad' : (s.missingBeltBuckle ? 'warn' : 'ok');
  const sockTileTip = s.emptySockets === 0 && !s.missingBeltBuckle
    ? 'Усі гнізда заповнені, пряжка на поясі є'
    : [
        s.emptySockets > 0 ? `Порожніх гнізд без камінця: ${s.emptySockets}` : 'Рідні гнізда заповнені',
        s.missingBeltBuckle ? 'На поясі немає пряжки Eternal Belt Buckle (+1 додаткове гніздо)' : '',
      ].filter(Boolean).join('. ');

  $('auditCounters').innerHTML = `
    <div class="counter-tile ${s.missingEnchants === 0 ? 'ok' : 'bad'}">
      <div class="ct-val">${s.missingEnchants}</div>
      <div class="ct-lbl">Без чарок</div>
    </div>
    <div class="counter-tile ${sockTileCls}" title="${esc(sockTileTip)}">
      <div class="ct-val">${s.emptySockets}</div>
      <div class="ct-lbl">Порожні гнізда</div>
      ${s.missingBeltBuckle ? '<div class="ct-sub-note">без пряжки пояса</div>' : ''}
    </div>
    <div class="counter-tile ${s.lowGems > 0 ? 'bad' : s.rareGems > 0 ? 'warn' : 'ok'}">
      <div class="ct-val">${s.lowGems > 0 ? s.lowGems + ' зел.' : s.rareGems > 0 ? s.rareGems + ' син.' : 'Епічні'}</div>
      <div class="ct-lbl">Камінці</div>
    </div>
    <div class="counter-tile ${s.pvpItems === 0 ? 'ok' : s.pvpItems >= 3 ? 'bad' : 'warn'}">
      <div class="ct-val">${s.pvpItems}</div>
      <div class="ct-lbl">PvP-речі</div>
    </div>
  `;

  const totalAlerts = c.audit.issues.length + c.audit.warnings.length;
  $('auditHeaderBadge').textContent = totalAlerts === 0
    ? 'Ідеально'
    : `${totalAlerts} ${pluralUa(totalAlerts, 'зауваження', 'зауваження', 'зауважень')}`;
  const auditListEl = $('auditList');
  auditListEl.innerHTML = '';

  for (const issue of c.audit.issues) {
    auditListEl.innerHTML += `<div class="audit-item critical"><span>✖</span><span>${esc(issue.text)}</span></div>`;
  }
  for (const warn of c.audit.warnings) {
    auditListEl.innerHTML += `<div class="audit-item ${warn.severity === 'info' ? 'info' : 'warning'}"><span>⚠</span><span>${esc(warn.text)}</span></div>`;
  }
  for (const good of c.audit.goodPoints) {
    auditListEl.innerHTML += `<div class="audit-item good"><span>✔</span><span>${esc(good)}</span></div>`;
  }

  // Spec summary (falls back cleanly to talentsSummary for single-spec characters cached before v1.2)
  const specListEl = $('specSummaryList');
  specListEl.innerHTML = '';
  const specs = c.talentSpecs || [];
  if (specs.length === 0) {
    const summarySpecs = c.talentsSummary || [];
    const fallbackSpecs = summarySpecs.length > 0
      ? summarySpecs
      : (c.spec ? [{ tree: c.spec, points: [] }] : []);
    if (fallbackSpecs.length > 0) {
      fallbackSpecs.forEach((ts, i) => {
        const split = Array.isArray(ts.points) && ts.points.length > 0 ? ts.points.join(' / ') : '';
        const sIco = resolveWotlkSpecIcon(c.class, ts.tree, '', c.role);
        const row = document.createElement('div');
        row.className = 'mini-row';
        row.innerHTML = `
          <img src="${esc(sIco || c.classIcon)}" alt="" />
          <div>
            <div class="mini-row-title">${esc(ts.tree || 'Основний')} ${i === 0 ? '<span style="color:var(--gold);font-size:10px">(Активний)</span>' : '<span style="color:var(--text-muted);font-size:10px">(Запасний)</span>'}</div>
            <div class="mini-row-sub">${split ? split + ' • ' : ''}Оновіть (↻) для дерева талантів</div>
          </div>
        `;
        specListEl.appendChild(row);
      });
    } else {
      specListEl.innerHTML = '<div class="muted">Немає даних про спеки</div>';
    }
  } else {
    specs.forEach((sp, i) => {
      const split = (sp.trees || []).map(t => t.points).join(' / ');
      const sIco = resolveWotlkSpecIcon(c.class, sp.name, sp.icon, c.role);
      const row = document.createElement('div');
      row.className = 'mini-row';
      row.style.cursor = 'pointer';
      row.innerHTML = `
        <img src="${esc(sIco)}" alt="" />
        <div>
          <div class="mini-row-title">${esc(sp.name)} ${sp.active ? '<span style="color:var(--gold);font-size:10px">(Активний)</span>' : '<span style="color:var(--text-muted);font-size:10px">(Запасний)</span>'}</div>
          <div class="mini-row-sub">${split} • Символи: ${(sp.glyphs?.major || []).length}M / ${(sp.glyphs?.minor || []).length}m</div>
        </div>
      `;
      row.addEventListener('click', () => {
        state.activeSpecIdx = i;
        renderTalents(c);
        switchTab('talents');
      });
      specListEl.appendChild(row);
    });
  }

  // Professions
  const profEl = $('profList');
  profEl.innerHTML = '';
  if (!c.professions || c.professions.length === 0) {
    profEl.innerHTML = '<div class="muted">Професії відсутні</div>';
  } else {
    for (const p of c.professions) {
      const pct = Math.min(100, Math.round((p.skill / 450) * 100));
      const barCls = p.skill >= 400 ? 'max' : 'low';
      profEl.innerHTML += `
        <div class="mini-row">
          <img src="${esc(p.icon)}" alt="" />
          <div style="flex:1">
            <div style="display:flex;justify-content:space-between">
              <span class="mini-row-title">${esc(p.name)}</span>
              <span class="mini-row-sub">${p.skill} / 450</span>
            </div>
            <div class="prof-bar-bg"><div class="prof-bar-fill ${barCls}" style="width:${pct}%"></div></div>
          </div>
        </div>
      `;
    }
  }

  $('statHighlights').innerHTML = (c.audit.statHighlights || []).map(st => `
    <div class="stat-pill" title="${esc(st.tip || '')}">
      <span class="stat-pill-lbl">${esc(st.label)}</span>
      <span class="stat-pill-val ${st.note || ''}">${esc(st.value)}</span>
    </div>
  `).join('');

  const st = c.stats || {};
  $('fullStatsGrid').innerHTML = `
    <div class="stat-group">
      <h5>Атрибути</h5>
      <div class="stat-line"><span>Strength</span><span>${esc(st.attributes?.strength)}</span></div>
      <div class="stat-line"><span>Agility</span><span>${esc(st.attributes?.agility)}</span></div>
      <div class="stat-line"><span>Intellect</span><span>${esc(st.attributes?.intellect)}</span></div>
      <div class="stat-line"><span>Stamina</span><span>${esc(st.attributes?.stamina)}</span></div>
      <div class="stat-line"><span>Spirit</span><span>${esc(st.attributes?.spirit)}</span></div>
      <div class="stat-line"><span>Expertise</span><span>${esc(st.attributes?.expertise)}</span></div>
    </div>
    <div class="stat-group">
      <h5>Spell / Melee</h5>
      <div class="stat-line"><span>Spell Power</span><span>${esc(st.spell?.power)}</span></div>
      <div class="stat-line"><span>Spell Haste</span><span>${esc(st.spell?.haste)}</span></div>
      <div class="stat-line"><span>Spell Hit</span><span>${esc(st.spell?.hit)}</span></div>
      <div class="stat-line"><span>Melee AP</span><span>${esc(st.melee?.power)}</span></div>
      <div class="stat-line"><span>Melee Hit</span><span>${esc(st.melee?.hit)}</span></div>
      <div class="stat-line"><span>Melee Crit</span><span>${esc(st.melee?.crit)}</span></div>
    </div>
    <div class="stat-group">
      <h5>Захист &amp; PvP</h5>
      <div class="stat-line"><span>Armor</span><span>${esc(st.defense?.armor)}</span></div>
      <div class="stat-line"><span>Dodge</span><span>${esc(st.defense?.dodge)}</span></div>
      <div class="stat-line"><span>Parry</span><span>${esc(st.defense?.parry)}</span></div>
      <div class="stat-line"><span>Block</span><span>${esc(st.defense?.block)}</span></div>
      <div class="stat-line"><span>Resilience</span><span style="color:${Number(st.defense?.resilience) > 0 ? '#d8b4fe' : 'inherit'}">${esc(st.defense?.resilience)}</span></div>
    </div>
  `;

  const eq = c.equipment || [];
  renderEquipGroup($('equipLeft'), eq.slice(0, 8), false);
  renderEquipGroup($('equipRight'), eq.slice(8, 16), true);
  renderEquipGroup($('equipBottom'), eq.slice(16, 19), false);
}

function renderEquipGroup(container, items, rightAlign) {
  container.innerHTML = '';
  const GEM_TIER_LABELS = {
    meta: '[Meta]',
    'jc-epic': '[Ювелірка / JC]',
    epic: '[Epic]',
    rare: '[Синій — не епік!]',
    low: '[Слабкий / Зелений!]',
  };

  for (const item of items) {
    const card = document.createElement('div');
    const flags = item.auditFlags || [];
    const hasCritical = flags.some(f => f.type === 'critical');
    const hasPvp = flags.some(f => f.type === 'pvp');

    card.className = `slot-card${rightAlign ? ' right-align' : ''}${hasCritical ? ' has-issue' : ''}${hasPvp ? ' has-pvp' : ''}${!item.itemId ? ' empty-slot' : ''}`;

    if (!item.itemId) {
      card.innerHTML = `
        <div class="slot-icon-box"></div>
        <div class="slot-info">
          <div class="slot-item-name muted">${esc(SLOT_LABELS_UA[item.slotKey] || item.slotKey)}</div>
          <div class="slot-sub-line ${hasCritical ? 'missing' : 'muted'}">${hasCritical ? '⚠ Порожній слот' : 'Порожньо'}</div>
        </div>
      `;
      container.appendChild(card);
      continue;
    }

    const noEnchFlag = flags.find(f => f.code === 'NO_ENCH');
    let enchLine = '';
    if (item.enchantText) {
      enchLine = `<div class="slot-sub-line" title="${esc(item.enchantText)}">✦ ${esc(item.enchantText)}</div>`;
    } else if (noEnchFlag) {
      enchLine = `<div class="slot-sub-line missing">⚠ ${esc(noEnchFlag.text)}</div>`;
    } else if (item.slotKey !== 'shirt' && item.slotKey !== 'tabard') {
      enchLine = `<div class="slot-sub-line muted">${esc(SLOT_LABELS_UA[item.slotKey] || '')}${item.armorType ? ' • ' + esc(item.armorType) : ''}</div>`;
    }

    let gemsHtml = '';
    for (const g of item.gems || []) {
      const gIcon = g.icon ? `https://cdn.cavernoftime.com/wotlk/icons/tiny/${g.icon}.gif` : 'https://cdn.warmane.com/wotlk/icons/small/inv_misc_gem_01.jpg';
      const tierTag = GEM_TIER_LABELS[g.tier] ? `${GEM_TIER_LABELS[g.tier]} ` : '';
      gemsHtml += `<img class="gem-pip ${g.tier || ''}" src="${esc(gIcon)}" title="${esc(tierTag + (g.text || ''))}" alt="" />`;
    }
    for (let e = 0; e < (item.emptySockets || 0); e++) {
      gemsHtml += `<span class="gem-empty-pip" title="Порожнє гніздо без камінця"></span>`;
    }
    if (item.isPvP) gemsHtml += `<span class="flag-tag pvp">PvP</span>`;
    const lowGemFlag = flags.find(f => f.code === 'LOW_GEM');
    if (lowGemFlag) gemsHtml += `<span class="flag-tag critical">${esc(lowGemFlag.text)}</span>`;
    const rareGemFlag = flags.find(f => f.code === 'RARE_GEM');
    if (rareGemFlag) gemsHtml += `<span class="flag-tag rare">${esc(rareGemFlag.text)}</span>`;
    const buckleFlag = flags.find(f => f.code === 'NO_BUCKLE' || f.code === 'NO_BS_SOCK');
    if (buckleFlag) gemsHtml += `<span class="flag-tag warn">${esc(buckleFlag.text)}</span>`;
    if (item.itemGS > 0) gemsHtml += `<span class="flag-tag gs">${item.itemGS} GS</span>`;

    card.innerHTML = `
      <div class="slot-icon-box q${item.quality ?? 4}">
        <img src="${esc(item.icon)}" alt="" />
        ${item.ilvl ? `<span class="slot-ilvl">${item.ilvl}</span>` : ''}
      </div>
      <div class="slot-info">
        <div class="slot-top-line">
          <span class="slot-item-name q-text-${item.quality ?? 4}">${esc(item.name || 'Item #' + item.itemId)}</span>
        </div>
        ${enchLine}
        <div class="slot-gems-row">${gemsHtml}</div>
      </div>
    `;

    if (item.tooltipHtml) {
      const extra = item.itemGS > 0
        ? `<div class="tt-extra"><span>GearScore: ${item.itemGS}</span><span>iLvl ${item.ilvl || '?'}</span></div>`
        : '';
      attachTooltip(card, () => item.tooltipHtml + extra);
    }

    card.addEventListener('click', () => {
      const idNum = Number(item.itemId);
      if (Number.isInteger(idNum) && idNum > 0) {
        window.warmaneAPI.openExternal(`https://wotlk.cavernoftime.com/item=${idNum}`);
      }
    });

    container.appendChild(card);
  }
}

// --- Render Tab 2: Talents & Glyphs ---
function renderTalents(c) {
  const specs = c.talentSpecs || [];
  if (specs.length === 0) {
    $('talentsEmpty').classList.remove('hidden');
    $('talentsView').classList.add('hidden');
    return;
  }

  $('talentsEmpty').classList.add('hidden');
  $('talentsView').classList.remove('hidden');

  if (state.activeSpecIdx >= specs.length) state.activeSpecIdx = 0;
  const spec = specs[state.activeSpecIdx];

  const sw = $('specSwitcher');
  sw.innerHTML = '';
  specs.forEach((sp, i) => {
    const btn = document.createElement('button');
    btn.className = `spec-btn ${i === state.activeSpecIdx ? 'active' : ''}`;
    const split = (sp.trees || []).map(t => t.points).join('/');
    btn.innerHTML = `<img src="${esc(sp.icon)}" alt="" /><span>${esc(sp.name)} (${split})</span>`;
    btn.addEventListener('click', () => {
      state.activeSpecIdx = i;
      renderTalents(c);
    });
    sw.appendChild(btn);
  });

  const totalSpent = (spec.trees || []).reduce((acc, t) => acc + (t.points || 0), 0);
  $('talentPointsSummary').textContent = `Вкладено очок: ${totalSpent} / 71`;

  const treesEl = $('talentTreesContainer');
  treesEl.innerHTML = '';

  for (const tree of spec.trees || []) {
    const card = document.createElement('div');
    card.className = 'talent-tree-card';
    card.innerHTML = `
      <div class="talent-tree-header">
        <div class="talent-tree-title">
          <img src="${esc(tree.icon)}" alt="" />
          <span>${esc(tree.name)}</span>
        </div>
        <span class="talent-tree-pts">${tree.points}</span>
      </div>
    `;

    const grid = document.createElement('div');
    grid.className = 'talent-grid';

    for (const tierNodes of tree.tiers || []) {
      const rowCols = [null, null, null, null];
      for (const n of tierNodes) {
        if (n.col >= 0 && n.col < 4) rowCols[n.col] = n;
      }
      for (let col = 0; col < 4; col++) {
        const cell = document.createElement('div');
        cell.className = 'talent-cell';
        const node = rowCols[col];
        if (node) {
          const div = document.createElement('div');
          const statusCls = node.isDisabled ? 'disabled' : (node.isMax ? 'maxed' : 'learned');
          div.className = `talent-node ${statusCls}`;
          const safeIcon = safeAssetUrl(node.icon);
          if (safeIcon) div.style.backgroundImage = `url("${safeIcon}")`;
          div.innerHTML = `<span class="talent-rank">${node.current}/${node.max}</span>`;

          if (node.spellId) {
            attachTooltip(div, () => getSpellTooltipHtml(node.spellId));
          }
          cell.appendChild(div);
        }
        grid.appendChild(cell);
      }
    }

    card.appendChild(grid);
    treesEl.appendChild(card);
  }

  renderGlyphList($('majorGlyphList'), spec.glyphs?.major || [], 3, 'major');
  renderGlyphList($('minorGlyphList'), spec.glyphs?.minor || [], 3, 'minor');
  $('majorGlyphCount').textContent = `${(spec.glyphs?.major || []).length}/3`;
  $('minorGlyphCount').textContent = `${(spec.glyphs?.minor || []).length}/3`;
}

function renderGlyphList(container, glyphs, maxSlots, type) {
  container.innerHTML = '';
  for (let i = 0; i < maxSlots; i++) {
    const g = glyphs[i];
    const row = document.createElement('div');
    if (g) {
      row.className = `glyph-row ${type}`;
      row.innerHTML = `
        <img src="${esc(g.icon || 'https://cdn.warmane.com/wotlk/icons/medium/inv_inscription_majorglyph01.jpg')}" alt="" />
        <span class="glyph-name">${esc(g.name)}</span>
      `;
      if (g.tooltipHtml) {
        attachTooltip(row, () => g.tooltipHtml);
      } else if (g.spellId) {
        attachTooltip(row, () => getSpellTooltipHtml(g.spellId));
      }
    } else {
      row.className = 'glyph-row empty';
      row.innerHTML = `<span>⚠ Порожній слот символу</span>`;
    }
    container.appendChild(row);
  }
}

// 1:1 mapping from end-boss kill rows to exact WotLK achievement IDs
// (used when Warmane Statistics returns "--" / 0 despite the achievement being earned,
// e.g. Halion RS bug on Warmane core or after faction change / character transfer)
const BOSS_ACH_FALLBACK_MAP = {
  rs: {
    'Halion': { n10: 4817, h10: 4818, n25: 4815, h25: 4816 },
  },
  icc: {
    'The Lich King': { n10: 4530, h10: 4583, n25: 4597, h25: 4584 },
  },
  toc: {
    "Anub'arak (Повний рейд)": { n10: 3917, h10: 3918, n25: 3916, h25: 3812 },
  },
  ulduar: {
    'Algalon the Observer': { n10: 3036, n25: 3037 },
    'Yogg-Saron': { n10: 2894, n25: 2895 },
  },
  t7: {
    "Kel'Thuzad (Naxxramas)": { n10: 576, n25: 577 },
    'Sartharion (OS)': { n10: 2051, n25: 2054 },
    'Malygos (EoE)': { n10: 622, n25: 623 },
    'Toravon (VoA)': { n10: 4585, n25: 4586 },
  },
};

// --- Render Tab 3: WotLK Raid Achievements ---
function renderRaids(c) {
  const prog = c.raidProgression;
  if (!prog || !prog.raids) {
    $('raidsEmpty').classList.remove('hidden');
    $('raidsView').classList.add('hidden');
    return;
  }

  $('raidsEmpty').classList.add('hidden');
  $('raidsView').classList.remove('hidden');

  // Index all earned achievements/milestones by ID for Statistics=0 fallback
  const earnedAchMap = new Map();
  for (const r of prog.raids) {
    for (const m of (r.milestones || [])) {
      if (m.earned && m.id) earnedAchMap.set(Number(m.id), { title: m.title || m.label, date: m.date || '' });
    }
    for (const a of (r.achievements || [])) {
      if (a.earned && a.id && !earnedAchMap.has(Number(a.id))) {
        earnedAchMap.set(Number(a.id), { title: a.title || '', date: a.date || '' });
      }
    }
  }

  const strip = $('raidCardsStrip');
  strip.innerHTML = '';
  const bossKillsByRaid = c.bossKills?.raids || {};
  for (const r of prog.raids) {
    const kGrp = bossKillsByRaid[r.id];
    const kTotal = kGrp ? kGrp.totalKills : null;
    const killsSummary = kTotal !== null
      ? (kTotal > 0 ? ` • Кілів: ${kTotal}` : (r.keyEarned > 0 ? ' • Кілів: 1+ (ачів)' : ' • Кілів: 0'))
      : ` • Усі: ${r.earnedCount}/${r.totalCount}`;
    const card = document.createElement('div');
    card.className = `raid-selector-card ${r.id === state.activeRaidId ? 'active' : ''}`;
    card.innerHTML = `
      <img src="${esc(r.icon)}" alt="" />
      <div class="raid-sel-info">
        <div class="raid-sel-name">${esc(r.shortName)}</div>
        <div class="raid-sel-tier">${esc(r.tier)}</div>
        <div class="raid-sel-prog">Ключові: ${r.keyEarned}/${r.keyTotal}${killsSummary}</div>
      </div>
    `;
    card.addEventListener('click', () => {
      state.activeRaidId = r.id;
      renderRaids(c);
    });
    strip.appendChild(card);
  }

  const activeRaid = prog.raids.find(r => r.id === state.activeRaidId) || prog.raids[0];
  const activeKillGrp = bossKillsByRaid[activeRaid.id] || null;
  $('raidDetailIcon').src = activeRaid.icon;
  $('raidDetailName').textContent = activeRaid.name;
  const detailKillsSuffix = activeKillGrp
    ? (activeKillGrp.totalKills > 0
        ? ` • Усього вбивств босів: ${activeKillGrp.totalKills}`
        : (activeRaid.keyEarned > 0 ? ' • Вбивств: 1+ (за досягненнями)' : ' • Усього вбивств босів: 0'))
    : '';
  $('raidDetailSub').textContent = `${activeRaid.tier} • Досягнень: ${activeRaid.earnedCount}/${activeRaid.totalCount} (Ключових: ${activeRaid.keyEarned}/${activeRaid.keyTotal})${detailKillsSuffix}`;

  document.querySelectorAll('.filter-pill').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.raidMode === state.raidFilterMode);
  });

  const body = $('raidAchievementsBody');
  body.innerHTML = '';

  if (state.raidFilterMode === 'kills') {
    if (!c.bossKills) {
      body.innerHTML = '<div class="table-empty">Підвантаження лічильника вбивств босів з Warmane Armory...</div>';
      return;
    }
    if (!activeKillGrp || !activeKillGrp.bosses?.length) {
      body.innerHTML = '<div class="table-empty">Для цього рейду немає зафіксованих вбивств босів у статистиці персонажа.</div>';
      return;
    }

    const raidAchMap = BOSS_ACH_FALLBACK_MAP[activeRaid.id] || {};
    const isRs = activeRaid.id === 'rs';
    let anyFallbackUsed = false;

    const fmtKillCell = (n, achId) => {
      const v = Number(n || 0);
      if (v > 0) {
        const cls = v >= 15 ? 'vet' : (v >= 5 ? 'mid' : 'low');
        return { html: `<span class="kill-pill ${cls}">${v}</span>`, fb: 0 };
      }
      if (achId && earnedAchMap.has(achId)) {
        anyFallbackUsed = true;
        const ach = earnedAchMap.get(achId);
        const datePart = ach.date ? ` (${ach.date})` : '';
        const reason = isRs
          ? 'Сервер Warmane не оновлює лічильники вбивств Халіона в розділі Statistics (API завжди повертає «--»).'
          : 'Лічильник Statistics на Warmane дорівнює 0 — це трапляється після зміни фракції, трансферу або ренейму персонажа.';
        const tip = `Досягнення «${ach.title}» отримано${datePart}. ${reason}`;
        return { html: `<span class="kill-pill ach-fallback" title="${esc(tip)}">1+ (ачів)</span>`, fb: 1 };
      }
      return { html: '<span class="kill-pill zero">—</span>', fb: 0 };
    };

    const hasHc = Boolean(activeKillGrp.hasHeroic);
    let sumN10 = 0; let sumH10 = 0; let sumN25 = 0; let sumH25 = 0; let sumAll = 0;
    let fbN10 = 0; let fbH10 = 0; let fbN25 = 0; let fbH25 = 0; let fbAll = 0;

    const rowsHtml = activeKillGrp.bosses.map((b) => {
      const achIds = raidAchMap[b.boss] || {};
      const cN10 = fmtKillCell(b.n10, achIds.n10);
      const cH10 = hasHc ? fmtKillCell(b.h10, achIds.h10) : { html: '', fb: 0 };
      const cN25 = fmtKillCell(b.n25, achIds.n25);
      const cH25 = hasHc ? fmtKillCell(b.h25, achIds.h25) : { html: '', fb: 0 };

      const rowFb = cN10.fb + cH10.fb + cN25.fb + cH25.fb;
      sumN10 += b.n10 || 0; fbN10 += cN10.fb;
      sumH10 += b.h10 || 0; fbH10 += cH10.fb;
      sumN25 += b.n25 || 0; fbN25 += cN25.fb;
      sumH25 += b.h25 || 0; fbH25 += cH25.fb;
      sumAll += b.total || 0; fbAll += rowFb;

      const totalHtml = b.total > 0
        ? `<strong>${b.total}${rowFb > 0 ? '+' : ''}</strong>`
        : (rowFb > 0 ? `<span class="kill-pill ach-fallback">${rowFb}+</span>` : '<strong>—</strong>');

      return `
        <tr class="${b.total === 0 && rowFb === 0 ? 'boss-zero-row' : ''}">
          <td class="boss-name-cell">${esc(b.boss)}</td>
          ${hasHc
            ? `<td class="dt-c">${cN10.html}</td>
               <td class="dt-c">${cH10.html}</td>
               <td class="dt-c">${cN25.html}</td>
               <td class="dt-c">${cH25.html}</td>`
            : `<td class="dt-c">${cN10.html}</td>
               <td class="dt-c">${cN25.html}</td>`}
          <td class="dt-c">${totalHtml}</td>
        </tr>
      `;
    }).join('');

    const fmtTotal = (sum, fb) => (fb > 0 ? `${sum + fb}+` : String(sum));

    let noteHtml = '';
    if (isRs) {
      noteHtml = `
        <div class="kills-info-note">
          <span class="kills-note-ico">ℹ</span>
          <span><strong>Особливість Warmane:</strong> сервер не записує кількість вбивств Халіона в розділ <code>Statistics</code> (API завжди повертає <code>--</code>), тому для пройдених складностей відображається <strong>1+ (ачів)</strong> за отриманим досягненням.</span>
        </div>
      `;
    } else if (anyFallbackUsed) {
      noteHtml = `
        <div class="kills-info-note">
          <span class="kills-note-ico">ℹ</span>
          <span>Для позначених босів досягнення отримано, але статистика вбивств Warmane дорівнює 0 — це трапляється після <strong>зміни фракції, ренейму, трансферу</strong> або скидання лічильників на сервері.</span>
        </div>
      `;
    }

    body.innerHTML = `
      <table class="data-table kills-matrix-table">
        <thead>
          <tr>
            <th>Бос</th>
            ${hasHc
              ? '<th class="dt-c">10 NM</th><th class="dt-c hc-col">10 HC</th><th class="dt-c">25 NM</th><th class="dt-c hc-col">25 HC</th>'
              : '<th class="dt-c">10 гравців</th><th class="dt-c">25 гравців</th>'}
            <th class="dt-c">Усього</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot>
          <tr class="kills-total-row">
            <td><strong>Усього в рейді</strong></td>
            ${hasHc
              ? `<td class="dt-c">${fmtTotal(sumN10, fbN10)}</td><td class="dt-c hc-col">${fmtTotal(sumH10, fbH10)}</td><td class="dt-c">${fmtTotal(sumN25, fbN25)}</td><td class="dt-c hc-col">${fmtTotal(sumH25, fbH25)}</td>`
              : `<td class="dt-c">${fmtTotal(sumN10, fbN10)}</td><td class="dt-c">${fmtTotal(sumN25, fbN25)}</td>`}
            <td class="dt-c"><strong style="color:var(--gold)">${fmtTotal(sumAll, fbAll)}</strong></td>
          </tr>
        </tfoot>
      </table>
      ${noteHtml}
    `;
    return;
  }

  if (state.raidFilterMode === 'milestones') {
    const groups = [
      { key: '25HC', title: '25 гравців — Героїчний (25 HC)' },
      { key: '25NM', title: '25 гравців — Звичайний (25 NM)' },
      { key: '10HC', title: '10 гравців — Героїчний (10 HC)' },
      { key: '10NM', title: '10 гравців — Звичайний (10 NM)' },
      { key: 'META', title: 'Мета-досягнення (Glory)' },
    ];
    for (const grp of groups) {
      const items = activeRaid.milestones.filter(m => m.mode === grp.key);
      if (items.length === 0) continue;
      const sec = document.createElement('div');
      sec.className = 'milestone-group';
      sec.innerHTML = `<div class="milestone-group-title">${grp.title}</div><div class="ach-grid">${items.map(renderAchCardHtml).join('')}</div>`;
      body.appendChild(sec);
    }
  } else {
    let list = activeRaid.achievements || [];
    if (state.raidFilterMode === 'earned') list = list.filter(a => a.earned);
    if (list.length === 0) {
      body.innerHTML = '<div class="table-empty">У цьому підземеллі ще немає отриманих досягнень.</div>';
    } else {
      body.innerHTML = `<div class="ach-grid">${list.map(renderAchCardHtml).join('')}</div>`;
    }
  }
}

function renderAchCardHtml(a) {
  return `
    <div class="ach-card ${a.earned ? 'earned' : 'locked'}">
      <img src="${esc(a.icon)}" alt="" />
      <div class="ach-body">
        <div class="ach-title">
          <span>${a.earned ? '✔' : '🔒'}</span>
          <span>${esc(a.title || a.label)}</span>
        </div>
        ${a.description ? `<div class="ach-desc">${esc(a.description)}</div>` : ''}
      </div>
      <div class="ach-meta">
        ${a.earned
          ? `<div class="ach-date">${esc(a.date || 'Отримано')}</div>`
          : `<div class="ach-locked-lbl">Немає</div>`}
        <div class="ach-pts">${a.points || 10} pts</div>
      </div>
    </div>
  `;
}

// =============================================================================
// TAB 4: RAID BUILDER (CONSTRUCTOR 10/25) + WOW ADDON INVITE BRIDGE
// =============================================================================
const RB_ROLE_ORDER = ['tank', 'healer', 'melee', 'ranged'];
const RB_ROLE_BADGE = {
  tank: { icon: ROLE_META.tank.icon, label: ROLE_META.tank.label, short: 'T' },
  healer: { icon: ROLE_META.healer.icon, label: ROLE_META.healer.label, short: 'H' },
  melee: { icon: ROLE_META.melee.icon, label: ROLE_META.melee.label, short: 'M' },
  ranged: { icon: ROLE_META.ranged.icon, label: ROLE_META.ranged.label, short: 'R' },
};

function findWowClassMeta(className) {
  const low = String(className || '').toLowerCase();
  return WOW_CLASSES_META.find(c => c.name.toLowerCase() === low) || null;
}

function parseWotlkStatNum(raw) {
  const m = String(raw || '').replace(/,/g, '').match(/[\d.]+/);
  return m ? (Number(m[0]) || 0) : 0;
}

// Strictly class-aware WotLK 3.3.5a unambiguous spec -> role map (returns '' for dual-role Feral/DK or empty hybrid spec)
function inferWotlkSpecRoleStrict(className, specName) {
  const c = String(className || '').trim().toLowerCase();
  const s = String(specName || '').trim().toLowerCase();

  // Pure ranged / pure melee classes (never confused by shared spec names like "Frost" Mage vs DK)
  if (c === 'mage' || c === 'warlock' || c === 'hunter') return 'ranged';
  if (c === 'rogue') return 'melee';
  if (!s) return '';

  if (c === 'warrior') {
    if (s.includes('protection')) return 'tank';
    if (s.includes('fury') || s.includes('arms')) return 'melee';
  } else if (c === 'paladin') {
    if (s.includes('protection')) return 'tank';
    if (s.includes('holy')) return 'healer';
    if (s.includes('retribution')) return 'melee';
  } else if (c === 'priest') {
    if (s.includes('shadow')) return 'ranged';
    if (s.includes('discipline') || s.includes('holy')) return 'healer';
  } else if (c === 'shaman') {
    if (s.includes('restoration')) return 'healer';
    if (s.includes('elemental')) return 'ranged';
    if (s.includes('enhancement')) return 'melee';
  } else if (c === 'druid') {
    if (s.includes('restoration')) return 'healer';
    if (s.includes('balance')) return 'ranged';
    // Feral Combat is dual-role (Bear tank vs Cat melee) -> handled by stats/talents below
    return '';
  } else if (c === 'death knight') {
    // Blood / Frost / Unholy can be Tank or DPS -> handled by stats/talents below
    return '';
  } else {
    if (s.includes('protection')) return 'tank';
    if (s.includes('holy') || s.includes('discipline') || s.includes('restoration')) return 'healer';
    if (s.includes('balance') || s.includes('elemental') || s.includes('shadow')) return 'ranged';
    if (s.includes('enhancement') || s.includes('retribution') || s.includes('fury') || s.includes('arms') || s.includes('combat') || s.includes('assassination') || s.includes('subtlety')) {
      return 'melee';
    }
  }
  return '';
}

// Mirrors Rust armory::infer_character_role for freshly inspected CharacterData (Bear vs Cat, Blood/Frost DK Tank vs DPS)
function inferCharacterRoleFromFullData(char) {
  if (!char) return '';
  const c = String(char.class || '').trim().toLowerCase();
  const activeSpec = char.talentSpecs?.find(sp => sp.active) || char.talentSpecs?.[0];
  const specName = activeSpec?.name || char.talentsSummary?.[0]?.tree || char.spec || '';
  const strict = inferWotlkSpecRoleStrict(c, specName);
  if (strict) return strict;

  const s = String(specName || '').trim().toLowerCase();
  const armor = parseWotlkStatNum(char.stats?.defense?.armor);
  const dodge = parseWotlkStatNum(char.stats?.defense?.dodge);
  const parry = parseWotlkStatNum(char.stats?.defense?.parry);
  const stamina = parseWotlkStatNum(char.stats?.attributes?.stamina);
  const spellPower = parseWotlkStatNum(char.stats?.spell?.power);
  const avoidance = dodge + parry;

  if (c === 'druid') {
    if (s.includes('feral')) {
      const feralTree = activeSpec?.trees?.find(t => /feral/i.test(t.name || ''));
      if (feralTree?.tiers?.length) {
        let protPts = 0, natReactPts = 0, thickHidePts = 0;
        for (const tier of feralTree.tiers) {
          for (const n of tier) {
            if (!n || !n.current) continue;
            const ico = String(n.icon || '').toLowerCase();
            const sid = Number(n.spellId || 0);
            if ((n.tier === 6 && n.col === 0) || ico.includes('challangingroar') || (sid >= 57873 && sid <= 57877)) {
              protPts = Math.max(protPts, n.current);
            } else if ((n.tier === 5 && n.col === 0) || ico.includes('bullrush') || (sid >= 57878 && sid <= 57881)) {
              natReactPts = Math.max(natReactPts, n.current);
            } else if ((n.tier === 1 && n.col === 2) || ico.includes('pelt_bear_03') || (sid >= 16929 && sid <= 16931)) {
              thickHidePts = Math.max(thickHidePts, n.current);
            }
          }
        }
        return (protPts >= 2 || (natReactPts >= 2 && thickHidePts >= 2)) ? 'tank' : 'melee';
      }
      return armor >= 24000 ? 'tank' : 'melee';
    }
    if (armor >= 24000 && spellPower < 1000) return 'tank';
    return '';
  }

  if (c === 'death knight') {
    const getPts = (idx) => Number(activeSpec?.trees?.[idx]?.points ?? char.talentsSummary?.[0]?.points?.[idx] ?? 0);
    const bloodPts = getPts(0);
    const frostPts = getPts(1);
    const unholyPts = getPts(2);
    const totalPts = bloodPts + frostPts + unholyPts;

    let hasNodes = false;
    let bladeBarrierPts = 0, anticipationPts = 0, toughnessPts = 0, frigidPts = 0;
    if (activeSpec?.trees?.length) {
      activeSpec.trees.forEach((tr, tIdx) => {
        for (const tier of (tr.tiers || [])) {
          if (tier?.length) hasNodes = true;
          for (const n of (tier || [])) {
            if (!n || !n.current) continue;
            const sid = Number(n.spellId || 0);
            const ico = String(n.icon || '').toLowerCase();
            // Exact WotLK 3.3.5a DK tank talent nodes (strict spell IDs, never broad ranges!)
            if ((tIdx === 0 && n.tier === 0 && n.col === 2) || [49182, 49500, 49501, 55225, 55226].includes(sid) || ico.includes('upgrademoonglaive')) {
              bladeBarrierPts = Math.max(bladeBarrierPts, n.current);
            } else if ((tIdx === 1 && n.tier === 0 && n.col === 2) || [49042, 49786, 49787, 49788, 49789].includes(sid) || ico.includes('spell_holy_devotion')) {
              toughnessPts = Math.max(toughnessPts, n.current);
            } else if ((tIdx === 2 && n.tier === 0 && n.col === 2) || (sid >= 55129 && sid <= 55133) || ico.includes('mirrorimage')) {
              anticipationPts = Math.max(anticipationPts, n.current);
            } else if ((tIdx === 1 && n.tier === 5 && n.col === 2) || [49186, 51108, 51109].includes(sid)) {
              frigidPts = Math.max(frigidPts, n.current);
            }
          }
        }
      });
    }

    const hasTankStats = (armor >= 24000 && avoidance >= 35) || (avoidance >= 38 && stamina >= 3000);
    const hasClearDpsStats = armor > 0 && armor < 21000 && avoidance < 28;
    if (s.includes('blood')) {
      if (hasNodes) {
        return (bladeBarrierPts === 0 && anticipationPts === 0 && toughnessPts === 0 && frostPts < 8) ? 'melee' : 'tank';
      }
      if (frostPts < 8 && (hasClearDpsStats || unholyPts >= 15)) return 'melee';
      return 'tank';
    }
    if (s.includes('frost') || s.includes('unholy')) {
      if (hasNodes) {
        return (bladeBarrierPts >= 3 && (toughnessPts >= 3 || anticipationPts >= 3 || frigidPts >= 2)) ? 'tank' : 'melee';
      }
      if (totalPts > 0) {
        return (bloodPts >= 5 && frostPts >= 15 && hasTankStats) ? 'tank' : 'melee';
      }
      return hasTankStats ? 'tank' : 'melee';
    }
    return hasTankStats ? 'tank' : '';
  }

  if (c === 'paladin') {
    if (armor >= 22000 && avoidance >= 28) return 'tank';
    if (spellPower >= 1800) return 'healer';
  } else if (c === 'warrior' && armor >= 22000 && avoidance >= 28) {
    return 'tank';
  }
  return '';
}

function extractWotlkUtilitiesFromFullData(char) {
  const cls = String(char?.class || '').trim().toLowerCase();
  const activeSpec = char?.talentSpecs?.find(sp => sp.active) || char?.talentSpecs?.[0];
  const specName = activeSpec?.name || char?.talentsSummary?.[0]?.tree || char?.spec || '';
  const s = String(specName).trim().toLowerCase();
  const u = {
    am: false,
    dsac: false,
    dg: false,
    manaTide: false,
    ps: false,
    gs: false,
    amz: false,
    tranq: cls === 'druid',
    impTranq: false,
    fearWard: cls === 'priest',
    hasTalents: false,
  };
  const hasNodes = Boolean(activeSpec?.trees?.some(t => t.tiers?.some(r => r.length > 0)));
  u.hasTalents = hasNodes;

  if (hasNodes && activeSpec?.trees) {
    for (const tree of activeSpec.trees) {
      for (const tier of (tree.tiers || [])) {
        for (const n of tier) {
          if (!n || !n.current) continue;
          const sid = Number(n.spellId || 0);
          const ico = String(n.icon || '').toLowerCase();
          if (cls === 'paladin') {
            if (sid === 31821 || ico.includes('auramastery')) u.am = true;
            if (sid === 64205 || sid === 53530 || ico.includes('powerwordbarrier')) u.dsac = true;
            if (sid === 53530 || sid === 53527) u.dg = true;
          } else if (cls === 'shaman') {
            if (sid === 16190 || ico.includes('summonwaterelemental')) u.manaTide = true;
          } else if (cls === 'priest') {
            if (sid === 33206 || ico.includes('painsupression')) u.ps = true;
            if (sid === 47788 || ico.includes('guardianspirit')) u.gs = true;
          } else if (cls === 'druid') {
            if (sid === 17123 || sid === 17124) u.impTranq = true;
          } else if (cls === 'death knight') {
            if (sid === 51052 || ico.includes('antimagiczone')) u.amz = true;
          }
        }
      }
    }
    return u;
  }

  const pts = activeSpec?.trees?.length
    ? activeSpec.trees.map(t => Number(t.points || 0))
    : (char?.talentsSummary?.[0]?.points || []);

  if (cls === 'paladin') {
    if (s.includes('holy')) {
      u.am = true;
      u.dsac = (pts[1] ?? 20) >= 11;
      u.dg = (pts[1] ?? 20) >= 17;
    } else if (s.includes('protection')) {
      u.dsac = true;
      u.dg = true;
    } else if (s.includes('retribution')) {
      if ((pts[0] || 0) >= 11) u.am = true;
      if ((pts[1] || 0) >= 11) u.dsac = true;
      if ((pts[1] || 0) >= 17) u.dg = true;
    }
  } else if (cls === 'shaman' && s.includes('restoration')) {
    u.manaTide = true;
  } else if (cls === 'priest') {
    if (s.includes('discipline')) u.ps = true;
    else if (s.includes('holy')) u.gs = true;
  }
  return u;
}

function inferRaidRole(className, specName, explicitRole) {
  // 1. Unambiguous class+spec ALWAYS wins over stale explicitRole!
  const strict = inferWotlkSpecRoleStrict(className, specName);
  if (strict) return strict;

  const c = String(className || '').trim().toLowerCase();
  const s = String(specName || '').trim().toLowerCase();

  // 2. Dual-role specs (Feral Druid, Blood/Frost/Unholy DK): allow tank/melee disambiguation only
  if (c === 'druid' && s.includes('feral')) {
    return (explicitRole === 'tank' || explicitRole === 'melee') ? explicitRole : 'melee';
  }
  if (c === 'death knight' && (s.includes('blood') || s.includes('frost') || s.includes('unholy'))) {
    if (explicitRole === 'tank' || explicitRole === 'melee') return explicitRole;
    return s.includes('blood') ? 'tank' : 'melee';
  }

  // 3. Unknown / empty spec: trust explicitRole if valid, else sensible WotLK class prior
  if (['tank', 'healer', 'melee', 'ranged'].includes(explicitRole)) return explicitRole;
  if (c === 'priest') return 'healer';
  return 'melee';
}

function resolveWotlkMemberRole(memberOrChar, cachedSummary) {
  if (!memberOrChar) return 'melee';
  if (memberOrChar.roleLocked && ['tank', 'healer', 'melee', 'ranged'].includes(memberOrChar.role)) {
    return memberOrChar.role;
  }
  if (memberOrChar.talentSpecs?.length || memberOrChar.stats?.defense) {
    const full = inferCharacterRoleFromFullData(memberOrChar);
    if (full) return full;
  }
  const cached = cachedSummary || (memberOrChar.name ? getPlayerCachedSummary(memberOrChar.name) : null);
  const cls = memberOrChar.class || cached?.class || '';
  const memberSpec = sanitizeWotlkSpecName(memberOrChar.spec || memberOrChar.cachedSpec);
  const cachedSpec = sanitizeWotlkSpecName(cached?.spec);
  const effSpec = memberSpec || cachedSpec;

  const strict = inferWotlkSpecRoleStrict(cls, effSpec);
  if (strict) return strict;

  // Dual-role spec (Feral / DK): consult cached stats-based role ONLY if cached spec matches effective spec
  const sameSpecAsCache = Boolean(
    cached?.role
    && (!memberSpec || !cachedSpec || memberSpec.toLowerCase() === cachedSpec.toLowerCase())
  );
  if (sameSpecAsCache && (cached.role === 'tank' || cached.role === 'melee')) {
    return cached.role;
  }
  return inferRaidRole(cls, effSpec, memberOrChar.role || memberOrChar.cachedRole || (sameSpecAsCache ? cached?.role : ''));
}

const WOTLK_SPEC_ICONS = {
  'warrior:protection': 'https://cdn.warmane.com/wotlk/icons/medium/ability_warrior_defensivestance.jpg',
  'warrior:fury': 'https://cdn.warmane.com/wotlk/icons/medium/ability_warrior_innerrage.jpg',
  'warrior:arms': 'https://cdn.warmane.com/wotlk/icons/medium/ability_rogue_eviscerate.jpg',
  'paladin:holy': 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_holybolt.jpg',
  'paladin:protection': 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_devotionaura.jpg',
  'paladin:retribution': 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_auraoflight.jpg',
  'death knight:blood': 'https://cdn.warmane.com/wotlk/icons/medium/spell_deathknight_bloodpresence.jpg',
  'death knight:frost': 'https://cdn.warmane.com/wotlk/icons/medium/spell_deathknight_frostpresence.jpg',
  'death knight:unholy': 'https://cdn.warmane.com/wotlk/icons/medium/spell_deathknight_unholypresence.jpg',
  'druid:balance': 'https://cdn.warmane.com/wotlk/icons/medium/spell_nature_starfall.jpg',
  'druid:feral_bear': 'https://cdn.warmane.com/wotlk/icons/medium/ability_racial_bearform.jpg',
  'druid:feral_cat': 'https://cdn.warmane.com/wotlk/icons/medium/ability_druid_catform.jpg',
  'druid:restoration': 'https://cdn.warmane.com/wotlk/icons/medium/spell_nature_healingtouch.jpg',
  'shaman:elemental': 'https://cdn.warmane.com/wotlk/icons/medium/spell_nature_lightning.jpg',
  'shaman:enhancement': 'https://cdn.warmane.com/wotlk/icons/medium/spell_nature_lightningshield.jpg',
  'shaman:restoration': 'https://cdn.warmane.com/wotlk/icons/medium/spell_nature_magicimmunity.jpg',
  'priest:discipline': 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_wordfortitude.jpg',
  'priest:holy': 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_guardianspirit.jpg',
  'priest:shadow': 'https://cdn.warmane.com/wotlk/icons/medium/spell_shadow_shadowwordpain.jpg',
  'rogue:assassination': 'https://cdn.warmane.com/wotlk/icons/medium/ability_rogue_eviscerate.jpg',
  'rogue:combat': 'https://cdn.warmane.com/wotlk/icons/medium/ability_backstab.jpg',
  'rogue:subtlety': 'https://cdn.warmane.com/wotlk/icons/medium/ability_stealth.jpg',
  'hunter:beast mastery': 'https://cdn.warmane.com/wotlk/icons/medium/ability_hunter_beasttaming.jpg',
  'hunter:marksmanship': 'https://cdn.warmane.com/wotlk/icons/medium/ability_marksmanship.jpg',
  'hunter:marksman': 'https://cdn.warmane.com/wotlk/icons/medium/ability_marksmanship.jpg',
  'hunter:survival': 'https://cdn.warmane.com/wotlk/icons/medium/ability_hunter_swiftstrike.jpg',
  'mage:arcane': 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_magicalsentry.jpg',
  'mage:fire': 'https://cdn.warmane.com/wotlk/icons/medium/spell_fire_firebolt02.jpg',
  'mage:frost': 'https://cdn.warmane.com/wotlk/icons/medium/spell_frost_frostbolt02.jpg',
  'warlock:affliction': 'https://cdn.warmane.com/wotlk/icons/medium/spell_shadow_deathcoil.jpg',
  'warlock:demonology': 'https://cdn.warmane.com/wotlk/icons/medium/spell_shadow_metamorphosis.jpg',
  'warlock:destruction': 'https://cdn.warmane.com/wotlk/icons/medium/spell_shadow_rainoffire.jpg',
};

const CLASS_ROLE_SPEC_FALLBACK = {
  'warrior:tank': 'warrior:protection',
  'warrior:melee': 'warrior:fury',
  'paladin:tank': 'paladin:protection',
  'paladin:healer': 'paladin:holy',
  'paladin:melee': 'paladin:retribution',
  'death knight:tank': 'death knight:blood',
  'death knight:melee': 'death knight:frost',
  'druid:tank': 'druid:feral_bear',
  'druid:melee': 'druid:feral_cat',
  'druid:ranged': 'druid:balance',
  'druid:healer': 'druid:restoration',
  'shaman:melee': 'shaman:enhancement',
  'shaman:ranged': 'shaman:elemental',
  'shaman:healer': 'shaman:restoration',
  'priest:healer': 'priest:discipline',
  'priest:ranged': 'priest:shadow',
  'rogue:melee': 'rogue:combat',
  'hunter:ranged': 'hunter:marksmanship',
  'hunter:melee': 'hunter:survival',
  'mage:ranged': 'mage:fire',
  'warlock:ranged': 'warlock:affliction',
};

function resolveWotlkSpecIcon(className, specName, explicitSpecIcon, role) {
  const c = String(className || '').trim().toLowerCase();
  const s = String(specName || '').trim().toLowerCase();
  const r = String(role || '').trim().toLowerCase();
  // Distinguish Bear vs Cat icon for Feral Druid when role is known!
  if ((c === 'druid' || !c) && s.includes('feral')) {
    return r === 'tank' ? WOTLK_SPEC_ICONS['druid:feral_bear'] : (r === 'melee' ? WOTLK_SPEC_ICONS['druid:feral_cat'] : WOTLK_SPEC_ICONS['druid:feral_bear']);
  }
  if (c && s) {
    if (WOTLK_SPEC_ICONS[`${c}:${s}`]) return WOTLK_SPEC_ICONS[`${c}:${s}`];
    for (const [k, url] of Object.entries(WOTLK_SPEC_ICONS)) {
      const [kc, ks] = k.split(':');
      if (kc === c && s.includes(ks)) return url;
    }
  }
  const cleanExp = String(explicitSpecIcon || '').trim();
  if (cleanExp.startsWith('http') && !cleanExp.endsWith('/.jpg') && !cleanExp.toLowerCase().includes('questionmark')) {
    return cleanExp.replace('/icons/small/', '/icons/medium/');
  }
  if (s) {
    for (const [k, url] of Object.entries(WOTLK_SPEC_ICONS)) {
      const ks = k.split(':')[1];
      if (ks === s || s.includes(ks)) return url;
    }
  }
  const effRole = r || 'melee';
  const fbKey = CLASS_ROLE_SPEC_FALLBACK[`${c}:${effRole}`];
  if (fbKey && WOTLK_SPEC_ICONS[fbKey]) return WOTLK_SPEC_ICONS[fbKey];
  return ROLE_META[effRole]?.icon || ROLE_META.melee.icon;
}

window.inferWotlkSpecRoleStrict = inferWotlkSpecRoleStrict;
window.resolveWotlkMemberRole = resolveWotlkMemberRole;
window.extractWotlkUtilitiesFromFullData = extractWotlkUtilitiesFromFullData;
window.resolveWotlkSpecIcon = resolveWotlkSpecIcon;

function isPlayerInRaidPlan(name) {
  if (!name) return null;
  const low = String(name).trim().toLowerCase();
  return (state.raidPlan.members || []).find(m => m.name.toLowerCase() === low) || null;
}

function updateHeroRaidBtn() {
  const btn = $('addToQueueBtn');
  if (!btn || !state.character?.name) return;
  const inPlan = Boolean(isPlayerInRaidPlan(state.character.name));
  btn.textContent = inPlan ? '✓ У рейді' : '➕ У рейд';
  btn.classList.toggle('btn-in-raid', inPlan);
}

function pickAutoGroupForRole(role, members, maxGroups) {
  const counts = {};
  for (let g = 1; g <= maxGroups; g++) counts[g] = 0;
  for (const m of members) {
    if (m.group >= 1 && m.group <= maxGroups) counts[m.group]++;
  }
  let prefs;
  if (maxGroups === 2) {
    prefs = role === 'tank' || role === 'melee' ? [1, 2] : [2, 1];
  } else if (role === 'tank') {
    prefs = [1, 2, 3, 4, 5];
  } else if (role === 'melee') {
    prefs = [1, 2, 3, 4, 5];
  } else if (role === 'ranged') {
    prefs = [3, 4, 2, 5, 1];
  } else {
    prefs = [5, 4, 3, 2, 1];
  }
  for (const g of prefs) {
    if (counts[g] < 5) return g;
  }
  return 0; // All active groups full -> Bench
}

let raidPlanSaveTimer = null;
let raidPlanMutationSeq = 0;

function persistRaidPlanNow() {
  if (raidPlanSaveTimer) {
    clearTimeout(raidPlanSaveTimer);
    raidPlanSaveTimer = null;
  }
  const seq = ++raidPlanMutationSeq;
  if (!window.warmaneAPI.saveRaidPlan) return Promise.resolve(state.raidPlan);
  return window.warmaneAPI.saveRaidPlan(state.raidPlan).then((saved) => {
    if (saved && seq === raidPlanMutationSeq && state.raidPlan) {
      state.raidPlan.updatedAt = saved.updatedAt || state.raidPlan.updatedAt;
    }
    return state.raidPlan;
  }).catch(() => state.raidPlan);
}

function schedulePersistRaidPlan() {
  raidPlanMutationSeq++;
  if (raidPlanSaveTimer) clearTimeout(raidPlanSaveTimer);
  raidPlanSaveTimer = setTimeout(() => {
    raidPlanSaveTimer = null;
    persistRaidPlanNow();
  }, 180);
}

function sanitizeWotlkSpecName(rawSpec) {
  if (!rawSpec) return '';
  // Strip any talent split like "20/51/0" or stray trailing digits, and reject non-ASCII CP1251 mojibake
  const primary = String(rawSpec).split('/')[0].replace(/\b\d+\b/g, '').replace(/\s+/g, ' ').trim();
  if (!primary) return '';
  return /^[A-Za-z][A-Za-z\s-]{1,24}$/.test(primary) ? primary : '';
}

function normalizeRaidPlanMemberFromAny(src, realmOverride) {
  const name = String(src?.name || '').trim();
  if (!name) return null;
  const realm = String(src?.realm || realmOverride || $('realmSelect')?.value || state.config.defaultRealm || 'Lordaeron').trim();
  const cached = getPlayerCachedSummary(name);
  const guildMatch = state.guildData?.roster?.find(m => m.name.toLowerCase() === name.toLowerCase());

  const className = src.class || cached?.class || guildMatch?.class || '';
  const clsMeta = findWowClassMeta(className);
  const classColor = src.classColor || cached?.classColor || guildMatch?.classColor || clsMeta?.color || '#e2e8f0';
  const classIcon = src.classIcon || cached?.classIcon || guildMatch?.classIcon || clsMeta?.icon || 'https://cdn.warmane.com/wotlk/icons/medium/inv_misc_questionmark.jpg';

  const activeSpecObj = src.talentSpecs?.find(s => s.active) || src.talentSpecs?.[0];
  const spec = sanitizeWotlkSpecName(activeSpecObj?.name)
    || sanitizeWotlkSpecName(src.talentsSummary?.[0]?.tree)
    || sanitizeWotlkSpecName(src.spec)
    || sanitizeWotlkSpecName(src.cachedSpec)
    || sanitizeWotlkSpecName(cached?.spec)
    || sanitizeWotlkSpecName(guildMatch?.cachedSpec)
    || '';
  const rawSpecIcon = activeSpecObj?.icon || src.specIcon || src.cachedSpecIcon || cached?.specIcon || guildMatch?.cachedSpecIcon || '';
  const fullRole = (src.talentSpecs?.length || src.stats?.defense) ? inferCharacterRoleFromFullData(src) : '';
  const cachedRoleMatchesSpec = Boolean(
    cached?.role
    && (!spec || !cached?.spec || spec.toLowerCase() === String(cached.spec).toLowerCase())
  );
  const roleHint = fullRole
    || (src.roleLocked ? src.role : '')
    || (cachedRoleMatchesSpec ? cached.role : '')
    || src.role
    || src.cachedRole
    || guildMatch?.cachedRole;
  const role = inferRaidRole(className, spec, roleHint);
  const specIcon = resolveWotlkSpecIcon(className, spec, rawSpecIcon, role);

  const gs = Number(src.gearScore ?? src.gs ?? src.cachedGS ?? src.cachedGs ?? cached?.gs ?? guildMatch?.cachedGS ?? 0) || 0;
  const gsColor = src.gsColor || src.cachedGsColor || guildMatch?.cachedGsColor || (gs >= 6000 ? '#ff4d4d' : gs >= 5500 ? '#fb923c' : gs >= 5000 ? '#c084fc' : '#e2e8f0');
  const avgIlvl = Number(src.avgIlvl ?? 0) || 0;
  const auditSum = src.audit?.summary || {};
  const grade = src.audit?.grade || src.grade || src.cachedGrade || guildMatch?.cachedGrade || '';
  const score = Number(src.audit?.score ?? src.score ?? 0) || 0;
  const badges = Array.isArray(src.raidProgression?.badges)
    ? src.raidProgression.badges.slice(0, 5).map(b => b.tag)
    : (Array.isArray(src.badges) ? src.badges.slice(0, 5) : (Array.isArray(src.cachedBadges) ? src.cachedBadges.slice(0, 5) : (guildMatch?.cachedBadges || []).slice(0, 5)));

  return {
    name,
    realm,
    class: className,
    classColor,
    classIcon,
    spec,
    specIcon,
    role,
    group: Number.isInteger(src.group) ? src.group : -1,
    gs,
    gsColor,
    avgIlvl,
    grade,
    score,
    missEnch: Number(auditSum.missingEnchants ?? src.missEnch ?? 0) || 0,
    emptySock: Number(auditSum.emptySockets ?? src.emptySock ?? 0) || 0,
    missBuckle: Boolean(auditSum.missingBeltBuckle ?? src.missBuckle ?? false),
    pvpItems: Number(auditSum.pvpItems ?? src.pvpItems ?? 0) || 0,
    badges,
    note: String(src.note || ''),
  };
}

function addMemberToRaidPlan(src, opts = {}) {
  const norm = normalizeRaidPlanMemberFromAny(src, opts.realm);
  if (!norm) return null;
  state.raidPlan.members = state.raidPlan.members || [];
  const maxGroups = state.raidPlan.size === 10 ? 2 : 5;
  const idx = state.raidPlan.members.findIndex(m => m.name.toLowerCase() === norm.name.toLowerCase());

  if (idx >= 0) {
    const prev = state.raidPlan.members[idx];
    // Preserve manually chosen group & locked role, but auto-update role when spec/talents determine it!
    const nextGroup = opts.group !== undefined ? opts.group : prev.group;
    const prevSpecLow = String(prev.spec || '').trim().toLowerCase();
    const nextSpecLow = String(norm.spec || '').trim().toLowerCase();
    const specDiscoveredOrChanged = Boolean(nextSpecLow && nextSpecLow !== prevSpecLow);
    const hasFreshInspect = Boolean(src?.talentSpecs?.length || src?.stats?.defense);
    const roleContradictsSpec = Boolean(nextSpecLow && norm.role !== prev.role);
    const shouldUpdateRole = opts.preserveRole === false
      || (!prev.roleLocked && (hasFreshInspect || specDiscoveredOrChanged || roleContradictsSpec));
    const nextRole = shouldUpdateRole ? norm.role : (prev.role || norm.role);
    state.raidPlan.members[idx] = {
      ...prev,
      ...norm,
      group: nextGroup,
      role: nextRole,
      roleLocked: opts.preserveRole === false ? false : Boolean(prev.roleLocked),
      note: prev.note || norm.note,
    };
  } else {
    const assignedGrp = opts.group !== undefined
      ? opts.group
      : (norm.group >= 0 ? norm.group : pickAutoGroupForRole(norm.role, state.raidPlan.members, maxGroups));
    norm.group = assignedGrp;
    state.raidPlan.members.push(norm);
  }

  state.raidPlan.realm = norm.realm || state.raidPlan.realm || 'Lordaeron';
  if (!opts.silent) {
    schedulePersistRaidPlan();
    renderRaidBuilder();
    updateHeroRaidBtn();
    if (state.guildData) renderGuildTable();
  }
  return state.raidPlan.members.find(m => m.name.toLowerCase() === norm.name.toLowerCase());
}

function removeMemberFromRaidPlan(name, opts = {}) {
  const low = String(name || '').toLowerCase();
  state.raidPlan.members = (state.raidPlan.members || []).filter(m => m.name.toLowerCase() !== low);
  if (!opts.silent) {
    schedulePersistRaidPlan();
    renderRaidBuilder();
    updateHeroRaidBtn();
    if (state.guildData) renderGuildTable();
  }
}

function togglePlayerInRaidPlan(src, realm) {
  const existing = isPlayerInRaidPlan(src?.name);
  if (existing) {
    removeMemberFromRaidPlan(existing.name);
    showToast(`${existing.name} прибрано зі складу рейду`, 'info', 2200);
    return false;
  }
  const added = addMemberToRaidPlan(src, { realm });
  if (added) {
    const activeCnt = state.raidPlan.members.filter(m => m.group >= 1).length;
    const loc = added.group >= 1 ? `Гр.${added.group}` : 'Заміна';
    showToast(`${added.name} → Конструктор рейду (${loc} • ${activeCnt}/${state.raidPlan.size})`, 'success', 2600);
  }
  return true;
}

// Keep legacy helper name working for whisper & history buttons
function addCharacterToQueue(char) {
  return addMemberToRaidPlan(char, { realm: char?.realm });
}

function cycleRaidMemberRole(name) {
  const m = isPlayerInRaidPlan(name);
  if (!m) return;
  const curIdx = RB_ROLE_ORDER.indexOf(m.role);
  m.role = RB_ROLE_ORDER[(curIdx + 1) % RB_ROLE_ORDER.length];
  m.roleLocked = true;
  schedulePersistRaidPlan();
  renderRaidBuilder();
}

function moveRaidMemberToGroup(name, targetGroup) {
  const m = isPlayerInRaidPlan(name);
  if (!m) return;
  const maxGroups = state.raidPlan.size === 10 ? 2 : 5;
  const tgt = Math.max(0, Math.min(maxGroups, Number(targetGroup) || 0));
  if (m.group === tgt) return;
  if (tgt >= 1) {
    const inTarget = state.raidPlan.members.filter(x => x.group === tgt).length;
    if (inTarget >= 5) {
      showToast(`Група ${tgt} заповнена (5/5). Перетягніть прямо на гравця для обміну!`, 'info', 2800);
      return;
    }
  }
  m.group = tgt;
  schedulePersistRaidPlan();
  renderRaidBuilder();
}

function swapOrMoveRaidMembers(dragName, targetName) {
  if (!dragName || !targetName || dragName.toLowerCase() === targetName.toLowerCase()) return;
  const a = isPlayerInRaidPlan(dragName);
  const b = isPlayerInRaidPlan(targetName);
  if (!a || !b) return;
  const tmpGrp = a.group;
  a.group = b.group;
  b.group = tmpGrp;
  const ia = state.raidPlan.members.indexOf(a);
  const ib = state.raidPlan.members.indexOf(b);
  if (ia >= 0 && ib >= 0) {
    state.raidPlan.members[ia] = b;
    state.raidPlan.members[ib] = a;
  }
  schedulePersistRaidPlan();
  renderRaidBuilder();
}

function autoArrangeRaidGroups() {
  const members = state.raidPlan.members || [];
  const active = members.filter(m => m.group >= 1);
  if (active.length === 0) {
    showToast('Немає активних гравців для розстановки по групах', 'info', 2400);
    return;
  }
  const maxGroups = state.raidPlan.size === 10 ? 2 : 5;
  const buckets = {};
  for (let g = 1; g <= maxGroups; g++) buckets[g] = [];

  const placeInto = (list, prefOrder) => {
    for (const m of list) {
      let placed = false;
      for (const g of prefOrder) {
        if (buckets[g].length < 5) {
          m.group = g;
          buckets[g].push(m);
          placed = true;
          break;
        }
      }
      if (!placed) m.group = 0;
    }
  };

  // Sync non-locked roles from specs/cache first so every spec lands in the right WotLK group
  for (const m of active) {
    if (!m.roleLocked) {
      const resolved = resolveWotlkMemberRole(m);
      if (resolved && m.role !== resolved) m.role = resolved;
    }
  }

  const sortByGs = (arr) => [...arr].sort((a, b) => (b.gs || 0) - (a.gs || 0) || a.name.localeCompare(b.name));
  const tanks = sortByGs(active.filter(m => m.role === 'tank'));
  const melee = sortByGs(active.filter(m => m.role === 'melee'));
  const ranged = sortByGs(active.filter(m => m.role === 'ranged'));
  const healers = sortByGs(active.filter(m => m.role === 'healer'));

  if (maxGroups === 2) {
    placeInto(tanks, [1, 2]);
    placeInto(melee, [1, 2]);
    placeInto(ranged, [2, 1]);
    placeInto(healers, [2, 1]);
  } else {
    placeInto(tanks, [1, 2, 3, 4, 5]);
    placeInto(melee, [1, 2, 3, 4, 5]);
    placeInto(ranged, [3, 4, 2, 5, 1]);
    placeInto(healers, [5, 4, 3, 2, 1]);
  }

  schedulePersistRaidPlan();
  renderRaidBuilder();
  showToast(`Групи 1–${maxGroups} автоматично збалансовано за ролями!`, 'success', 2600);
}

function setRaidPlanSize(nextSize) {
  const sz = Number(nextSize) === 10 ? 10 : 25;
  if (state.raidPlan.size === sz) return;
  state.raidPlan.size = sz;
  const maxGroups = sz === 10 ? 2 : 5;
  for (const m of (state.raidPlan.members || [])) {
    if (m.group > maxGroups) m.group = 0;
  }
  schedulePersistRaidPlan();
  renderRaidBuilder();
}

function computeWotlkRaidBuffs(activeMembers) {
  const byMatch = (fn) => activeMembers.filter(fn).map(m => m.name);
  const cls = (m) => (m.class || '').toLowerCase();
  const sp = (m) => (m.spec || '').toLowerCase();

  return [
    {
      label: 'БЛ / Героїзм',
      desc: '+30% швидкості бою (Шаман)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_nature_bloodlust.jpg',
      providers: byMatch(m => cls(m) === 'shaman'),
    },
    {
      label: 'БР (Battle Res)',
      desc: 'Воскресіння в бою Rebirth (Друїд)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_nature_reincarnation.jpg',
      providers: byMatch(m => cls(m) === 'druid'),
      showCount: true,
    },
    {
      label: 'Паладини',
      desc: 'Каска / Кулак / Крест / Аури (Паладин)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_magic_greaterblessingofkings.jpg',
      providers: byMatch(m => cls(m) === 'paladin'),
      showCount: true,
    },
    {
      label: 'Лапа (MotW)',
      desc: 'Знак дикої природи: стати + резисти (Друїд)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_nature_regeneration.jpg',
      providers: byMatch(m => cls(m) === 'druid'),
    },
    {
      label: 'Стійкість',
      desc: '+165 витривалості + резист темряви (Пріст)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_wordfortitude.jpg',
      providers: byMatch(m => cls(m) === 'priest'),
    },
    {
      label: 'Інтелект',
      desc: '+60 інтелекту + МК (Маг)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_holy_magicalsentry.jpg',
      providers: byMatch(m => cls(m) === 'mage'),
    },
    {
      label: 'Горн / Крик',
      desc: 'Горн Зими / Бойовий крик (ДК / Воїн)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/inv_misc_horn_02.jpg',
      providers: byMatch(m => cls(m) === 'death knight' || cls(m) === 'warrior'),
    },
    {
      label: 'Репленішмент',
      desc: '+1% мани кожні 5 сек (Ретрік / ШП / Сурв / Дестро / Фрост Маг)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_shadow_siphonmana.jpg',
      providers: byMatch(m =>
        (cls(m) === 'paladin' && sp(m).includes('retribution')) ||
        (cls(m) === 'priest' && sp(m).includes('shadow')) ||
        (cls(m) === 'hunter' && sp(m).includes('survival')) ||
        (cls(m) === 'warlock' && sp(m).includes('destruction')) ||
        (cls(m) === 'mage' && sp(m).includes('frost'))
      ),
    },
    {
      label: 'СПД Баф',
      desc: 'Demonic Pact (+10% СПД) або Тотем гніву (+280 СПД)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_fire_totemofwrath.jpg',
      providers: byMatch(m =>
        (cls(m) === 'warlock' && sp(m).includes('demonology')) ||
        (cls(m) === 'shaman' && sp(m).includes('elemental'))
      ),
    },
    {
      label: 'Спел Кріт +5%',
      desc: 'Аура Сови або Клятва стихій (Сова / Елем)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_nature_forceofnature.jpg',
      providers: byMatch(m =>
        (cls(m) === 'druid' && sp(m).includes('balance')) ||
        (cls(m) === 'shaman' && sp(m).includes('elemental'))
      ),
    },
    {
      label: 'Фіз Кріт +5%',
      desc: 'Ватажок зграї або Буйство (Ферал / Фурі Воїн)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_nature_unyeildingstamina.jpg',
      providers: byMatch(m =>
        (cls(m) === 'druid' && sp(m).includes('feral')) ||
        (cls(m) === 'warrior' && sp(m).includes('fury'))
      ),
    },
    {
      label: 'Мілі Хаст +20%',
      desc: 'Крижані кігті або Тотем неистовства вітру (Фрост ДК / Енх)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_deathknight_icytalons.jpg',
      providers: byMatch(m =>
        (cls(m) === 'death knight' && sp(m).includes('frost')) ||
        (cls(m) === 'shaman' && sp(m).includes('enhancement'))
      ),
    },
    {
      label: 'Спел ДМГ +13%',
      desc: ' +13% маг. шкоди по цілі (Анхолі ДК / Сова / Варлок)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_shadow_chilltouch.jpg',
      providers: byMatch(m =>
        (cls(m) === 'death knight' && sp(m).includes('unholy')) ||
        (cls(m) === 'druid' && sp(m).includes('balance')) ||
        cls(m) === 'warlock'
      ),
    },
    {
      label: 'Напул / Трікси',
      desc: 'Перенаправлення загрози MD / TotT (Хант / Рога)',
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/ability_hunter_misdirection.jpg',
      providers: byMatch(m => cls(m) === 'hunter' || cls(m) === 'rogue'),
    },
  ];
}

function buildWowRaidPlanCode(plan) {
  // Use ';' instead of '|' because WoW 3.3.5a EditBox automatically escapes '|' to '||' on paste!
  const cleanField = (s) => String(s || '').replace(/[|,:;\r\n]/g, ' ').trim();
  const title = cleanField(plan.title || 'ICC 25 HC') || 'Raid';
  const size = plan.size === 10 ? 10 : 25;
  const members = (plan.members || []).map(m => {
    const rCode = RB_ROLE_BADGE[m.role]?.short || 'M';
    return [
      cleanField(m.name),
      cleanField(m.class),
      rCode,
      String(Number(m.group) || 0),
      String(Number(m.gs) || 0),
      cleanField(m.spec),
    ].join(':');
  });
  return `WIPLAN2;${title};${size};${members.join(',')}`;
}

async function copyWowRaidPlanCode() {
  const members = state.raidPlan.members || [];
  if (members.length === 0) {
    showToast('Склад рейду порожній — додайте гравців із вкладки «Гільдії» або пошуку', 'error', 3000);
    return;
  }
  await persistRaidPlanNow();
  const code = buildWowRaidPlanCode(state.raidPlan);
  window.warmaneAPI.copyText(code);
  showToast(`Код складу (${members.length} чол.) скопійовано! У WoW відкрийте /wi → «Збір» → «Імпорт коду» → Ctrl+V (без /reload).`, 'success', 6000);
}

async function exportRaidPlanToWowAddon() {
  const members = state.raidPlan.members || [];
  if (members.length === 0) {
    showToast('Склад рейду порожній — спочатку додайте гравців у рейд', 'error', 3000);
    return;
  }
  try {
    await persistRaidPlanNow();
    const realm = state.raidPlan.realm || $('realmSelect')?.value || state.config.defaultRealm || 'Lordaeron';
    const res = await window.warmaneAPI.syncAddonDb(state.guildData, realm);
    const activeCnt = members.filter(m => m.group >= 1).length;
    showToast(
      `План «${state.raidPlan.title}» (${activeCnt}/${state.raidPlan.size}) записано у SyncDB.lua (${res.totalPlayers} гравців)! У WoW зробіть /reload → /wi → «Збір» (або скопіюйте «Код у WoW» без /reload).`,
      'success',
      6500
    );
  } catch (err) {
    showToast(`Помилка передачі в аддон: ${err.message}`, 'error', 5000);
  }
}

function updateRaidBuilderNavBadge() {
  const badge = $('queueCountBadge');
  const activeCnt = (state.raidPlan.members || []).filter(m => m.group >= 1).length;
  const totalCnt = (state.raidPlan.members || []).length;
  if (badge) {
    badge.textContent = activeCnt > 0 ? `${activeCnt}/${state.raidPlan.size}` : String(state.whispers.length);
    badge.classList.toggle('hidden', totalCnt === 0 && state.whispers.length === 0);
  }
  const whCnt = $('rbWhispersCnt');
  if (whCnt) {
    whCnt.textContent = String(state.whispers.length);
    whCnt.classList.toggle('hidden', state.whispers.length === 0);
  }
}

function createRaidSlotCardEl(m) {
  const card = document.createElement('div');
  card.className = `rb-slot-card role-${m.role || 'melee'}`;
  card.draggable = true;
  card.dataset.memberName = m.name;

  const rInfo = RB_ROLE_BADGE[m.role] || RB_ROLE_BADGE.melee;
  const gradeCls = m.grade === 'S' || m.grade === 'A' ? 'gs' : (m.grade === 'B' ? 'warn' : 'critical');
  const isBench = m.group === 0;

  card.innerHTML = `
    <span class="rb-drag-grip" title="Перетягніть в іншу групу або на іншого гравця для обміну">⋮⋮</span>
    <img class="rb-cls-ico" src="${esc(m.classIcon)}" alt="" />
    <div class="rb-slot-main">
      <div class="rb-slot-top">
        <span class="rb-slot-name" style="color:${m.classColor || '#fff'}" title="Клік — відкрити повний інспект">${esc(m.name)}</span>
        ${m.grade ? `<span class="flag-tag ${gradeCls} rb-mini-grade">${esc(m.grade)}</span>` : ''}
      </div>
      <div class="rb-slot-sub">
        <span class="rb-slot-spec">${esc(m.spec || m.class || '—')}</span>
        <span class="rb-slot-gs" style="color:${m.gsColor || 'var(--text-muted)'}">${m.gs > 0 ? m.gs + ' GS' : '—'}</span>
      </div>
    </div>
    <div class="rb-slot-actions">
      <button type="button" class="rb-role-btn role-${m.role}" title="Роль: ${rInfo.label} (клік — змінити роль)"><img class="rb-role-btn-ico" src="${esc(rInfo.icon)}" alt="${esc(rInfo.label)}" /></button>
      <button type="button" class="rb-mini-btn rb-bench-toggle" title="${isBench ? 'Повернути в активну групу рейду' : 'Перевести в заміну / резерв'}">${isBench ? '↑' : '🪑'}</button>
      <button type="button" class="rb-mini-btn rb-del-btn" title="Прибрати зі складу">✕</button>
    </div>
  `;

  card.addEventListener('dragstart', (e) => {
    state.rbDragName = m.name;
    card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', m.name); } catch {}
  });
  card.addEventListener('dragend', () => {
    state.rbDragName = null;
    card.classList.remove('dragging');
    document.querySelectorAll('.rb-drop-over').forEach(el => el.classList.remove('rb-drop-over'));
  });
  card.addEventListener('dragover', (e) => {
    if (!state.rbDragName || state.rbDragName.toLowerCase() === m.name.toLowerCase()) return;
    e.preventDefault();
    card.classList.add('rb-drop-over');
  });
  card.addEventListener('dragleave', () => card.classList.remove('rb-drop-over'));
  card.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    card.classList.remove('rb-drop-over');
    const dragged = state.rbDragName || e.dataTransfer.getData('text/plain');
    if (dragged) swapOrMoveRaidMembers(dragged, m.name);
  });

  card.querySelector('.rb-slot-name').addEventListener('click', (e) => {
    e.stopPropagation();
    doInspect(m.name, m.realm, false);
  });
  card.querySelector('.rb-role-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    cycleRaidMemberRole(m.name);
  });
  card.querySelector('.rb-bench-toggle').addEventListener('click', (e) => {
    e.stopPropagation();
    if (isBench) {
      const maxG = state.raidPlan.size === 10 ? 2 : 5;
      const g = pickAutoGroupForRole(m.role, state.raidPlan.members, maxG);
      if (g === 0) {
        showToast(`Усі ${maxG} груп заповнені (${state.raidPlan.size}/${state.raidPlan.size}). Перетягніть на гравця для заміни!`, 'info', 3000);
        return;
      }
      moveRaidMemberToGroup(m.name, g);
    } else {
      moveRaidMemberToGroup(m.name, 0);
    }
  });
  card.querySelector('.rb-del-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    removeMemberFromRaidPlan(m.name);
  });

  return card;
}

function renderRaidBuilder() {
  const plan = state.raidPlan;
  const members = plan.members || [];
  const maxGroups = plan.size === 10 ? 2 : 5;

  if ($('rbTitleInput') && document.activeElement !== $('rbTitleInput')) {
    $('rbTitleInput').value = plan.title || 'ICC 25 HC';
  }
  document.querySelectorAll('[data-rb-size]').forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.rbSize) === plan.size);
  });
  document.querySelectorAll('[data-rb-view]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.rbView === state.rbViewMode);
  });

  $('rbGroupsWorkspace')?.classList.toggle('hidden', state.rbViewMode !== 'groups');
  $('rbAuditWorkspace')?.classList.toggle('hidden', state.rbViewMode !== 'audit');
  $('rbTacticsWorkspace')?.classList.toggle('hidden', state.rbViewMode !== 'tactics');

  updateRaidBuilderNavBadge();

  // Role & GS stats across active groups 1..maxGroups
  const activeMembers = members.filter(m => m.group >= 1 && m.group <= maxGroups);
  const benchMembers = members.filter(m => m.group === 0 || m.group > maxGroups);

  const tanks = activeMembers.filter(m => m.role === 'tank').length;
  const healers = activeMembers.filter(m => m.role === 'healer').length;
  const melee = activeMembers.filter(m => m.role === 'melee').length;
  const ranged = activeMembers.filter(m => m.role === 'ranged').length;
  const gsList = activeMembers.filter(m => m.gs > 0).map(m => m.gs);
  const avgGs = gsList.length > 0 ? Math.round(gsList.reduce((a, b) => a + b, 0) / gsList.length) : 0;

  const countersEl = $('rbRoleCounters');
  if (countersEl) {
    countersEl.innerHTML = `
      <span class="rb-count-total ${activeMembers.length >= plan.size ? 'full' : ''}">Склад: <strong>${activeMembers.length} / ${plan.size}</strong></span>
      <span class="rb-avg-gs">Avg GS: <strong style="color:var(--gold)">${avgGs > 0 ? avgGs : '—'}</strong></span>
      <span class="rb-role-pill tank" title="Танки"><img class="rb-role-ico" src="${esc(ROLE_META.tank.icon)}" alt="" />Танк <strong>${tanks}</strong></span>
      <span class="rb-role-pill healer" title="Хіли"><img class="rb-role-ico" src="${esc(ROLE_META.healer.icon)}" alt="" />Хіл <strong>${healers}</strong></span>
      <span class="rb-role-pill melee" title="Мілі ДД"><img class="rb-role-ico" src="${esc(ROLE_META.melee.icon)}" alt="" />МДД <strong>${melee}</strong></span>
      <span class="rb-role-pill ranged" title="Рейндж ДД"><img class="rb-role-ico" src="${esc(ROLE_META.ranged.icon)}" alt="" />РДД <strong>${ranged}</strong></span>
    `;
  }

  // WotLK Raid Buffs & Synergies Coverage Matrix
  const buffsEl = $('rbBuffsStrip');
  if (buffsEl) {
    const buffs = computeWotlkRaidBuffs(activeMembers);
    const coveredCnt = buffs.filter(b => b.providers.length > 0).length;
    const hdrHtml = `
      <div class="rb-synergy-hdr">
        <span class="rb-synergy-title">Синергії та бафи рейду</span>
        <span class="rb-synergy-score ${coveredCnt >= 12 ? 'good' : coveredCnt >= 8 ? 'mid' : 'low'}">${coveredCnt} / ${buffs.length} активні</span>
      </div>
    `;
    const chipsHtml = buffs.map(b => {
      const ok = b.providers.length > 0;
      const tip = ok
        ? `${b.label} — ${b.desc}\nЗабезпечують: ${b.providers.join(', ')}`
        : `${b.label} — ВІДСУТНІЙ у складі!\nПотрібно: ${b.desc}`;
      const cntTag = b.showCount && ok ? `<em class="rb-buff-cnt">×${b.providers.length}</em>` : '';
      const statusMark = ok ? '<i class="rb-buff-state ok">✓</i>' : '<i class="rb-buff-state miss">✕</i>';
      return `
        <span class="rb-buff-chip ${ok ? 'ok' : 'miss'}" title="${esc(tip)}">
          <span class="rb-buff-ico-wrap"><img class="rb-buff-ico" src="${esc(b.icon)}" alt="" /></span>
          <span class="rb-buff-lbl">${esc(b.label)}</span>
          ${cntTag}
          ${statusMark}
        </span>
      `;
    }).join('');
    buffsEl.innerHTML = `${hdrHtml}<div class="rb-buffs-grid">${chipsHtml}</div>`;
  }

  // 1. Groups 1-5 (or 1-2) Drag & Drop Grid
  const grid = $('rbGroupsGrid');
  if (grid) {
    grid.className = `rb-groups-grid size-${plan.size}`;
    grid.innerHTML = '';
    for (let g = 1; g <= maxGroups; g++) {
      const grpMembers = activeMembers.filter(m => m.group === g);
      const col = document.createElement('div');
      col.className = 'rb-group-col';
      col.dataset.groupNum = String(g);
      col.innerHTML = `
        <div class="rb-group-hdr">
          <span class="rb-group-title">Група ${g}</span>
          <span class="rb-group-cnt ${grpMembers.length >= 5 ? 'full' : ''}">${grpMembers.length}/5</span>
        </div>
        <div class="rb-group-slots"></div>
      `;
      const slotsWrap = col.querySelector('.rb-group-slots');
      for (const m of grpMembers) {
        slotsWrap.appendChild(createRaidSlotCardEl(m));
      }
      for (let emptyIdx = grpMembers.length; emptyIdx < 5; emptyIdx++) {
        const empty = document.createElement('div');
        empty.className = 'rb-slot-empty';
        empty.textContent = '+ Вільний слот';
        slotsWrap.appendChild(empty);
      }

      col.addEventListener('dragover', (e) => {
        if (!state.rbDragName) return;
        e.preventDefault();
        col.classList.add('rb-drop-over');
      });
      col.addEventListener('dragleave', (e) => {
        if (!col.contains(e.relatedTarget)) col.classList.remove('rb-drop-over');
      });
      col.addEventListener('drop', (e) => {
        e.preventDefault();
        col.classList.remove('rb-drop-over');
        const dragged = state.rbDragName || e.dataTransfer.getData('text/plain');
        if (dragged) moveRaidMemberToGroup(dragged, g);
      });
      grid.appendChild(col);
    }
  }

  // 2. Bench / Reserve Drop Zone
  if ($('rbBenchCount')) $('rbBenchCount').textContent = `(${benchMembers.length})`;
  const benchList = $('rbBenchList');
  const benchPanel = $('rbBenchPanel');
  if (benchList) {
    benchList.innerHTML = '';
    if (benchMembers.length === 0) {
      benchList.innerHTML = '<div class="rb-bench-empty">Заміна порожня — перетягніть сюди гравця або додайте понад ліміт рейду.</div>';
    } else {
      for (const m of benchMembers) {
        benchList.appendChild(createRaidSlotCardEl(m));
      }
    }
  }
  if (benchPanel && !benchPanel.dataset.wiredDnd) {
    benchPanel.dataset.wiredDnd = '1';
    benchPanel.addEventListener('dragover', (e) => {
      if (!state.rbDragName) return;
      e.preventDefault();
      benchPanel.classList.add('rb-drop-over');
    });
    benchPanel.addEventListener('dragleave', (e) => {
      if (!benchPanel.contains(e.relatedTarget)) benchPanel.classList.remove('rb-drop-over');
    });
    benchPanel.addEventListener('drop', (e) => {
      e.preventDefault();
      benchPanel.classList.remove('rb-drop-over');
      const dragged = state.rbDragName || e.dataTransfer.getData('text/plain');
      if (dragged) moveRaidMemberToGroup(dragged, 0);
    });
  }

  // 3. Audit Comparison Table View
  renderQueueTable();

  // 4. Interactive Boss Tactics Studio (BQL / Sindragosa)
  if (window.RaidTactics && state.rbViewMode === 'tactics') {
    window.RaidTactics.render();
  }
}

function renderQueueTable() {
  const tbody = $('queueTableBody');
  if (!tbody) return;
  const members = [...(state.raidPlan.members || [])].sort((a, b) => {
    const ga = a.group >= 1 ? a.group : 99;
    const gb = b.group >= 1 ? b.group : 99;
    return ga - gb || (b.gs || 0) - (a.gs || 0) || a.name.localeCompare(b.name);
  });

  if (members.length === 0) {
    tbody.innerHTML = '<tr><td colspan="11" class="table-empty">Склад порожній. Додайте гравців із вкладки «Гільдії», швидкого пошуку або кнопкою «📝 Списком».</td></tr>';
    return;
  }

  tbody.innerHTML = '';
  for (const m of members) {
    const tr = document.createElement('tr');
    const rInfo = RB_ROLE_BADGE[m.role] || RB_ROLE_BADGE.melee;
    const badges = (m.badges || []).slice(0, 4)
      .map(tag => `<span class="raid-badge" style="color:var(--gold);font-size:10px;padding:1px 4px">${esc(tag)}</span>`).join(' ');
    const gradeCls = m.grade === 'S' || m.grade === 'A' ? 'gs' : (m.grade === 'B' ? 'warn' : 'critical');
    const hasAudit = Boolean(m.grade);

    tr.innerHTML = `
      <td><span class="rb-tbl-grp ${m.group === 0 ? 'bench' : ''}">${m.group >= 1 ? 'Гр.' + m.group : 'Зам.'}</span></td>
      <td>
        <div class="player-cell">
          <img src="${esc(m.classIcon)}" alt="" />
          <span style="color:${m.classColor}">${esc(m.name)}</span>
        </div>
      </td>
      <td><span class="rb-tbl-role"><img class="rb-role-ico" src="${esc(rInfo.icon)}" alt="${esc(rInfo.label)}" /></span> ${esc(m.spec || '—')}</td>
      <td style="font-weight:800;color:${m.gsColor || 'var(--text-muted)'}">${m.gs || '—'}</td>
      <td>${m.avgIlvl ? Math.round(m.avgIlvl) : '—'}</td>
      <td>${hasAudit ? `<span class="flag-tag ${gradeCls}">${esc(m.grade)} (${m.score}%)</span>` : '<span class="muted">—</span>'}</td>
      <td style="color:${!hasAudit ? 'var(--text-muted)' : (m.missEnch ? '#f87171' : '#4ade80')};font-weight:700">${!hasAudit ? '—' : (m.missEnch === 0 ? 'OK' : '-' + m.missEnch)}</td>
      <td style="color:${!hasAudit ? 'var(--text-muted)' : (m.emptySock ? '#f87171' : (m.missBuckle ? '#fbbf24' : '#4ade80'))};font-weight:700">${
        !hasAudit ? '—' : (
          m.emptySock === 0 && !m.missBuckle
            ? 'OK'
            : [m.emptySock > 0 ? `-${m.emptySock}` : '', m.missBuckle ? 'без пряжки' : ''].filter(Boolean).join(', ')
        )
      }</td>
      <td style="color:${!hasAudit ? 'var(--text-muted)' : (m.pvpItems ? '#d8b4fe' : '#4ade80')};font-weight:700">${!hasAudit ? '—' : m.pvpItems}</td>
      <td>${badges || '<span class="muted">—</span>'}</td>
      <td><button class="btn btn-ghost btn-sm remove-q" title="Прибрати зі складу">✕</button></td>
    `;

    tr.addEventListener('click', (e) => {
      if (e.target.closest('.remove-q')) {
        removeMemberFromRaidPlan(m.name);
        return;
      }
      doInspect(m.name, m.realm, false);
    });
    tbody.appendChild(tr);
  }
}

async function scanNamesIntoRaidPlan(names, realm, forceRefresh = false) {
  if (!names.length || state.rbScanning) return;
  state.rbScanning = true;
  state.rbScanCancel = false;

  if ($('scanQueueBtn')) $('scanQueueBtn').disabled = true;
  if ($('rbScanRosterBtn')) $('rbScanRosterBtn').textContent = '⏹ Стоп';
  $('cancelQueueBtn')?.classList.remove('hidden');
  $('queueProgressBar')?.classList.remove('hidden');

  let okCnt = 0;
  for (let i = 0; i < names.length; i++) {
    if (state.rbScanCancel) break;
    const pct = Math.round(((i + 1) / names.length) * 100);
    if ($('queueProgressFill')) $('queueProgressFill').style.width = `${pct}%`;
    if ($('queueProgressText')) $('queueProgressText').textContent = `Сканування ${i + 1}/${names.length}: ${names[i]}...`;
    try {
      const char = await window.warmaneAPI.inspectCharacter(names[i], realm, forceRefresh, true);
      addMemberToRaidPlan(char, { realm: char.realm, silent: true });
      upsertPlayerIntoCachedMap(char);
      syncCharacterIntoGuildRoster(char);
      okCnt++;
      renderRaidBuilder();
    } catch (e) {
      showToast(`Пропущено ${names[i]}: ${e.message}`, 'error', 2200);
    }
    if (i < names.length - 1 && !state.rbScanCancel) {
      await new Promise(r => setTimeout(r, 320));
    }
  }

  state.rbScanning = false;
  if ($('scanQueueBtn')) $('scanQueueBtn').disabled = false;
  if ($('rbScanRosterBtn')) $('rbScanRosterBtn').textContent = '⚡ Скан складу';
  $('cancelQueueBtn')?.classList.add('hidden');
  $('queueProgressBar')?.classList.add('hidden');

  await persistRaidPlanNow();
  renderRaidBuilder();
  if (state.guildData) renderGuildTable();
  showToast(`Готово! Оновлено ${okCnt} з ${names.length} гравців у складі рейду`, 'success', 3500);
}

let pendingWowRaidImport = null;

function parseWowRaidExportCode(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return null;

  let realm = '';
  let size = 25;
  let title = '';
  let membersChunk = '';

  if (/^WIRAID;/i.test(trimmed)) {
    const parts = trimmed.split(';');
    if (parts.length < 5) return null;
    realm = (parts[1] || '').trim();
    size = Number(parts[2]) === 10 ? 10 : 25;
    title = (parts[3] || '').trim();
    membersChunk = parts.slice(4).join(';').trim();
  } else if (/^WIPLAN2;/i.test(trimmed)) {
    const parts = trimmed.split(';');
    if (parts.length < 4) return null;
    title = (parts[1] || '').trim();
    size = Number(parts[2]) === 10 ? 10 : 25;
    membersChunk = parts.slice(3).join(';').trim();
  } else {
    return null;
  }

  const roleMap = { T: 'tank', H: 'healer', M: 'melee', R: 'ranged' };
  const parsedMembers = [];
  const seen = new Set();

  for (const token of membersChunk.split(',')) {
    const t = token.trim();
    if (!t) continue;
    const f = t.split(':');
    const name = (f[0] || '').trim();
    if (!name) continue;
    const low = name.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);

    const cls = (f[1] || '').trim();
    const rCode = (f[2] || '').trim().toUpperCase();
    const grpRaw = parseInt(f[3], 10);
    const gsRaw = parseInt(f[4], 10);
    const spec = sanitizeWotlkSpecName(f.slice(5).join(':').trim());

    parsedMembers.push({
      name,
      class: cls || undefined,
      role: roleMap[rCode] || undefined,
      group: Number.isFinite(grpRaw) ? grpRaw : 1,
      gs: Number.isFinite(gsRaw) && gsRaw > 0 ? gsRaw : undefined,
      spec: spec || undefined,
    });
  }

  if (parsedMembers.length === 0) return null;

  // Ensure size accommodates highest active group (groups 3-5 require 25-man mode)
  const maxActiveGrp = parsedMembers.reduce((mx, m) => (m.group >= 1 && m.group <= 5 ? Math.max(mx, m.group) : mx), 1);
  if (maxActiveGrp > 2 || parsedMembers.filter(m => m.group >= 1).length > 10) {
    size = 25;
  }

  return { realm, size, title, members: parsedMembers };
}

function hideWowRaidImportBanner() {
  pendingWowRaidImport = null;
  $('rbWowImportBanner')?.classList.add('hidden');
}

function applyParsedWowRaidImport(parsed, mode = 'replace') {
  if (!parsed || !parsed.members?.length) return;
  hideWowRaidImportBanner();

  const realm = parsed.realm || $('realmSelect')?.value || state.config.defaultRealm || 'Lordaeron';
  if (parsed.realm && $('realmSelect')) {
    const opt = [...$('realmSelect').options].find(o => o.value.toLowerCase() === parsed.realm.toLowerCase());
    if (opt) $('realmSelect').value = opt.value;
  }

  const nextSize = parsed.size === 10 ? 10 : 25;
  const maxGroups = nextSize === 10 ? 2 : 5;
  state.raidPlan.size = nextSize;
  state.raidPlan.realm = realm;
  if (parsed.title) {
    state.raidPlan.title = parsed.title;
  }

  const prevByLow = new Map((state.raidPlan.members || []).map(m => [m.name.toLowerCase(), m]));

  if (mode === 'replace') {
    const nextList = [];
    for (const raw of parsed.members) {
      const clampedGrp = raw.group >= 1 && raw.group <= maxGroups ? raw.group : 0;
      const norm = normalizeRaidPlanMemberFromAny({ ...raw, realm, group: clampedGrp }, realm);
      if (!norm) continue;
      const prev = prevByLow.get(norm.name.toLowerCase());
      norm.group = clampedGrp;
      if (prev) {
        if (!raw.role && prev.role) norm.role = prev.role;
        if (!norm.note && prev.note) norm.note = prev.note;
        if (!norm.gs && prev.gs) {
          norm.gs = prev.gs;
          norm.gsColor = prev.gsColor || norm.gsColor;
        }
        if (!norm.spec && prev.spec) {
          norm.spec = prev.spec;
          norm.specIcon = prev.specIcon || norm.specIcon;
        }
      }
      nextList.push(norm);
    }
    state.raidPlan.members = nextList;
  } else {
    // Merge mode: update groups & stats for everyone in WoW, add missing players, preserve existing bench
    for (const raw of parsed.members) {
      const clampedGrp = raw.group >= 1 && raw.group <= maxGroups ? raw.group : 0;
      addMemberToRaidPlan(
        { ...raw, realm, group: clampedGrp },
        { realm, group: clampedGrp, preserveRole: !raw.role, silent: true }
      );
    }
  }

  persistRaidPlanNow();
  renderRaidBuilder();
  updateHeroRaidBtn();
  if (state.guildData) renderGuildTable();

  const total = parsed.members.length;
  const uncached = state.raidPlan.members.filter(m => !m.gs || m.gs === 0).length;
  const modeLbl = mode === 'replace' ? 'Імпортовано' : 'Оновлено';
  if (uncached > 0) {
    showToast(
      `${modeLbl} склад із WoW (${total} чол., групи 1–${maxGroups})! Для ${uncached} гравців без кешу Armory натисніть «⚡ Скан складу».`,
      'success',
      5500
    );
  } else {
    showToast(
      `${modeLbl} склад із WoW (${total} чол., групи 1–${maxGroups}) — готово до тактик босів!`,
      'success',
      4200
    );
  }
}

function handleWowRaidExportCode(rawText, opts = {}) {
  const parsed = parseWowRaidExportCode(rawText);
  if (!parsed) return false;

  switchTab('queue');

  const existing = state.raidPlan.members || [];
  if (existing.length === 0) {
    applyParsedWowRaidImport(parsed, 'replace');
    return true;
  }

  // If the current plan already has players, show an inline non-blocking choice banner
  pendingWowRaidImport = parsed;
  const activeCnt = parsed.members.filter(m => m.group >= 1).length;
  const benchCnt = parsed.members.length - activeCnt;
  const grpSet = [...new Set(parsed.members.filter(m => m.group >= 1).map(m => m.group))].sort((a, b) => a - b);
  const grpSummary = grpSet.length > 0 ? `Групи ${grpSet.join(', ')}` : 'Група 1';
  const benchPart = benchCnt > 0 ? ` + ${benchCnt} резерв` : '';
  const srcTag = opts.source === 'clipboard' ? ' (автоперехоплення з WoW)' : '';

  if ($('rbWowImportTitle')) {
    $('rbWowImportTitle').textContent = `📥 Отримано склад із WoW: ${parsed.members.length} чол.${srcTag}`;
  }
  if ($('rbWowImportSub')) {
    $('rbWowImportSub').textContent = `${grpSummary}${benchPart} • Режим ${parsed.size} чол. Зараз у Конструкторі вже є ${existing.length} чол. (тактики Лани/Сіндри збережуться).`;
  }
  if ($('rbWowImportReplaceBtn')) {
    $('rbWowImportReplaceBtn').textContent = `Замінити склад (${parsed.members.length} чол.)`;
  }
  $('rbWowImportBanner')?.classList.remove('hidden');
  showToast(`Отримано склад із WoW (${parsed.members.length} чол.) — оберіть «Замінити» або «Оновити групи»`, 'info', 4000);
  return true;
}

async function scanQueueList() {
  const raw = $('queueTextarea')?.value || '';
  if (/^(?:WIRAID|WIPLAN2);/i.test(raw.trim())) {
    if (handleWowRaidExportCode(raw, { source: 'manual' })) {
      if ($('queueTextarea')) $('queueTextarea').value = '';
      $('rbPasteDrawer')?.classList.add('hidden');
      return;
    }
  }
  const names = [...new Set(raw.split(/[\s,;|\n]+/).map(s => s.trim()).filter(Boolean))];
  if (names.length === 0) {
    showToast('Введіть код WIRAID;... або хоча б один нік у поле списку', 'error');
    return;
  }
  const realm = $('realmSelect').value || state.config.defaultRealm || 'Lordaeron';
  await scanNamesIntoRaidPlan(names, realm, false);
}

async function scanRaidPlanRoster() {
  if (state.rbScanning) {
    state.rbScanCancel = true;
    showToast('Зупиняю сканування складу...', 'info', 2000);
    return;
  }
  const names = (state.raidPlan.members || []).map(m => m.name).filter(Boolean);
  if (names.length === 0) {
    showToast('Склад рейду порожній', 'info', 2200);
    return;
  }
  const realm = state.raidPlan.realm || $('realmSelect').value || state.config.defaultRealm || 'Lordaeron';
  await scanNamesIntoRaidPlan(names, realm, false);
}

// =============================================================================
// TAB 5: UNIVERSAL GUILD BROWSER + TRIGRAM SEARCH + FACETED SIDEBAR FILTERS
// =============================================================================

async function loadGuild(explicitName, explicitRealm) {
  const gName = (explicitName || $('guildNameInput').value || state.config.defaultGuild || 'MoIon Labe').trim();
  const realm = (explicitRealm || $('realmSelect').value || state.config.defaultRealm || 'Lordaeron').trim();
  $('guildSearchDropdown')?.classList.add('hidden');
  $('guildNameInput').value = gName;

  setLoading(true, `Завантаження гільдії <${gName}> (${realm})...`);
  try {
    const data = await window.warmaneAPI.fetchGuild(gName, realm);
    state.guildData = data;
    state.guildRefreshedAt = Date.now();
    state.guildFightsData = null;
    state.selectedFightId = null;
    state.selectedFightDetails = null;
    $('guildFightsCountBadge')?.classList.add('hidden');
    $('guildNameInput').value = data.name;
    buildGuildSidebarFacets();
    renderGuildTable();
    if (state.guildSubView === 'fights') {
      loadGuildBossFights(false);
    }
    showToast(`Гільдія <${data.name}> (${data.realm}): ${data.roster.length} учасників`, 'success');
  } catch (err) {
    showToast(err.message || 'Помилка завантаження гільдії', 'error', 4500);
  } finally {
    setLoading(false);
  }
}

// =============================================================================
// GUILD BOSS FIGHTS & FIGHT DETAILS (Warmane PvE Ladder)
// =============================================================================

function switchGuildSubView(viewName) {
  const next = viewName === 'fights' ? 'fights' : 'roster';
  state.guildSubView = next;
  $('guildSubTabRoster')?.classList.toggle('active', next === 'roster');
  $('guildSubTabFights')?.classList.toggle('active', next === 'fights');
  $('guildRosterWorkspace')?.classList.toggle('hidden', next !== 'roster');
  $('guildFightsWorkspace')?.classList.toggle('hidden', next !== 'fights');

  if (next === 'fights') {
    const gName = state.guildData?.name || $('guildNameInput')?.value?.trim() || state.config.defaultGuild || 'MoIon Labe';
    const realm = state.guildData?.realm || $('realmSelect')?.value || state.config.defaultRealm || 'Lordaeron';
    const loadedMatches = state.guildFightsData
      && state.guildFightsData.guildName.toLowerCase() === gName.toLowerCase()
      && state.guildFightsData.realm.toLowerCase() === realm.toLowerCase();
    if (!loadedMatches) {
      loadGuildBossFights(false);
    } else {
      renderGuildFightsTable();
    }
  }
}

async function loadGuildBossFights(force = false) {
  const gName = (state.guildData?.name || $('guildNameInput')?.value || state.config.defaultGuild || 'MoIon Labe').trim();
  const realm = (state.guildData?.realm || $('realmSelect')?.value || state.config.defaultRealm || 'Lordaeron').trim();
  const tbody = $('gfightsTableBody');
  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="7" class="table-empty">Завантаження боїв гільдії &lt;${esc(gName)}&gt; (${esc(realm)})...</td></tr>`;
  }

  try {
    const res = await window.warmaneAPI.fetchGuildBossFights(gName, realm, force);
    state.guildFightsData = res;

    const cntBadge = $('guildFightsCountBadge');
    if (cntBadge) {
      cntBadge.textContent = String(res.fights.length);
      cntBadge.classList.toggle('hidden', res.fights.length === 0);
    }

    // Populate instance filter options
    const instSel = $('gfightsInstanceSelect');
    if (instSel) {
      const prev = instSel.value || 'ALL';
      const instances = [...new Set(res.fights.map(f => f.instance).filter(Boolean))].sort();
      instSel.innerHTML = '<option value="ALL">Усі рейди</option>'
        + instances.map(ins => `<option value="${esc(ins)}" ${ins === prev ? 'selected' : ''}>${esc(ins)}</option>`).join('');
    }

    renderGuildFightsTable();

    // Auto-open the newest fight if none is currently selected
    if (res.fights.length > 0 && !res.fights.some(f => f.fightId === state.selectedFightId)) {
      openGuildFightDetails(res.fights[0]);
    } else if (res.fights.length === 0 && $('gfightsDetailPane')) {
      $('gfightsDetailPane').innerHTML = `<div class="table-empty" style="padding:36px 16px">У гільдії &lt;${esc(gName)}&gt; поки немає зафіксованих боїв у Warmane PvE Ladder.</div>`;
    }
  } catch (err) {
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="7" class="table-empty">Помилка завантаження боїв: ${esc(err.message)}</td></tr>`;
    }
    showToast(`Помилка завантаження боїв гільдії: ${err.message}`, 'error', 4500);
  }
}

function formatArmoryDateShort(rawDate) {
  const m = String(rawDate || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}))?/);
  if (!m) return rawDate || '—';
  return `${m[3]}.${m[2]}.${m[1]}${m[4] ? ' ' + m[4] : ''}`;
}

function renderGuildFightsTable() {
  const data = state.guildFightsData;
  const tbody = $('gfightsTableBody');
  const strip = $('gfightsSummaryStrip');
  if (!data || !tbody) return;

  const instFilter = $('gfightsInstanceSelect')?.value || 'ALL';
  const modeFilter = state.guildFightsMode || 'ALL';
  const searchQ = ($('gfightsSearchInput')?.value || '').trim().toLowerCase();
  const sortBy = $('gfightsSortSelect')?.value || 'date';

  const bestRankNum = data.fights.reduce((acc, f) => Math.min(acc, f.rankNum || 999), 999);
  const newestDate = data.fights[0]?.date ? formatArmoryDateShort(data.fights[0].date) : '—';

  const filtered = data.fights.filter((f) => {
    if (instFilter !== 'ALL' && f.instance !== instFilter) return false;
    if (modeFilter !== 'ALL' && f.modeShort !== modeFilter) return false;
    if (searchQ) {
      const hay = `${f.encounter} ${f.instance} ${f.modeShort} ${f.date}`.toLowerCase();
      if (!hay.includes(searchQ)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sortBy === 'rank') return (a.rankNum - b.rankNum) || (a.durationSec - b.durationSec);
    if (sortBy === 'duration') return (a.durationSec - b.durationSec) || (a.rankNum - b.rankNum);
    return (b.timestamp || 0) - (a.timestamp || 0);
  });

  if (strip) {
    strip.innerHTML = `
      <span><strong>&lt;${esc(data.guildName)}&gt;</strong> (${esc(data.realm)})</span>
      <span>🏆 PvE-балів: <strong style="color:var(--gold)">${data.pvePoints}</strong></span>
      <span>Боїв: <strong>${filtered.length}</strong>${filtered.length !== data.fights.length ? ` з ${data.fights.length}` : ''}</span>
      ${bestRankNum < 999 ? `<span>Найкращий ранг: <strong style="color:#4ade80">#${bestRankNum}</strong></span>` : ''}
      <span>Останній бій: <strong>${esc(newestDate)}</strong></span>
    `;
  }

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">За обраними фільтрами боїв не знайдено.</td></tr>';
    return;
  }

  tbody.innerHTML = '';
  for (const f of filtered) {
    const tr = document.createElement('tr');
    tr.className = `gfight-row ${f.fightId === state.selectedFightId ? 'selected' : ''}`;
    const rankCls = f.rankNum <= 10 ? 'top10' : (f.rankNum <= 25 ? 'top25' : '');
    const modeCls = f.isHeroic ? 'hc' : 'nm';

    tr.innerHTML = `
      <td><span class="gfights-rank-pill ${rankCls}">${f.rankNum < 999 ? '#' + esc(f.rank) : esc(f.rank)}</span></td>
      <td>
        <div class="gfight-boss-name">${esc(f.encounter)}</div>
        <div class="gfight-inst-sub">${esc(f.instance)}</div>
      </td>
      <td><span class="lc-diff-pill ${modeCls}">${esc(f.modeShort)}</span></td>
      <td style="font-weight:700;font-variant-numeric:tabular-nums">${esc(f.duration)}</td>
      <td class="gfight-comp-cell" title="Танки / Хіли / ДПС">
        <span class="comp-t">${f.tanks}T</span>/<span class="comp-h">${f.healers}H</span>/<span class="comp-d">${f.dps}D</span>
      </td>
      <td style="color:var(--gold);font-weight:700">${esc(f.points)}</td>
      <td class="muted" style="font-size:11px;white-space:nowrap">${esc(formatArmoryDateShort(f.date))}</td>
    `;
    tr.addEventListener('click', () => openGuildFightDetails(f));
    tbody.appendChild(tr);
  }
}

async function openGuildFightDetails(fight) {
  if (!fight?.fightId) return;
  state.selectedFightId = fight.fightId;
  renderGuildFightsTable();

  const pane = $('gfightsDetailPane');
  if (!pane) return;
  pane.innerHTML = `<div class="table-empty" style="padding:36px 16px">Завантаження складу бою «${esc(fight.encounter)}»...</div>`;

  try {
    const realm = state.guildFightsData?.realm || $('realmSelect')?.value || state.config.defaultRealm || 'Lordaeron';
    const d = await window.warmaneAPI.fetchBossFightDetails(fight.fightId, realm);
    if (state.selectedFightId !== fight.fightId) return;
    state.selectedFightDetails = d;
    renderGuildFightDetailPane(fight, d);
  } catch (err) {
    pane.innerHTML = `<div class="table-empty" style="padding:28px 16px">Не вдалося завантажити деталі бою: ${esc(err.message)}</div>`;
  }
}

function renderGuildFightDetailPane(fight, d) {
  const pane = $('gfightsDetailPane');
  if (!pane) return;

  const guildNameLow = (state.guildFightsData?.guildName || '').toLowerCase();
  const parts = d.participants || [];
  const groups = [
    { key: 'tank', title: 'Танки', items: parts.filter(p => p.role === 'tank') },
    { key: 'healer', title: 'Хіли', items: parts.filter(p => p.role === 'healer') },
    { key: 'dps', title: 'ДПС', items: parts.filter(p => p.role === 'dps') },
  ].filter(g => g.items.length > 0);

  const achHtml = (d.achievements || []).length > 0
    ? `<div class="gfight-ach-strip">
         ${d.achievements.map(a => `
           <span class="gfight-ach-chip" title="${esc(a.title)}">
             ${a.icon ? `<img src="${esc(a.icon)}" alt="" />` : ''}
             <span>${esc(a.title)}</span>
           </span>
         `).join('')}
       </div>`
    : '';

  const groupsHtml = groups.map(grp => `
    <div class="gfights-part-group">
      <div class="gfights-part-hdr">${grp.title} (${grp.items.length})</div>
      <div class="gfights-part-list">
        ${grp.items.map(p => {
          const isExternal = p.guild && guildNameLow && p.guild.toLowerCase() !== guildNameLow;
          return `
            <div class="gfights-part-row" data-inspect-name="${esc(p.name)}">
              <div class="gfights-part-left">
                <img class="gf-cls-ico" src="${esc(p.classIcon)}" alt="" />
                ${p.specIcon ? `<img class="gf-spec-ico" src="${esc(p.specIcon)}" alt="" title="${esc(p.spec)}" />` : ''}
                <span class="gfights-part-name" style="color:${p.classColor || '#fff'}">${esc(p.name)}</span>
                ${p.spec ? `<span class="gfights-part-spec">${esc(p.spec)}</span>` : ''}
              </div>
              <div class="gfights-part-right">
                ${isExternal ? `<span class="gfights-pug-tag" title="Гільдія: ${esc(p.guild)}">&lt;${esc(p.guild)}&gt;</span>` : ''}
                ${p.cachedGs ? `<span class="flag-tag gs">${p.cachedGs} GS</span>` : ''}
                <span class="gfights-part-ach" title="Очки досягнень">${Number(p.achievementPoints || 0).toLocaleString('uk-UA')}</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `).join('');

  pane.innerHTML = `
    <div class="gfight-detail-head">
      <div>
        <div class="gfight-detail-title-row">
          <h3>${esc(d.encounter || fight.encounter)}</h3>
          <span class="lc-diff-pill ${fight.isHeroic ? 'hc' : 'nm'}">${esc(fight.modeShort)}</span>
        </div>
        <div class="gfight-detail-meta">
          <span>${esc(d.rank || ('Rank ' + fight.rank))}</span> •
          <span>⏱ ${esc(d.duration || fight.duration)}</span> •
          <span style="color:var(--gold)">${esc(d.points || fight.points)}</span> •
          <span>${esc(formatArmoryDateShort(fight.date))}</span>
        </div>
      </div>
      <div style="display:flex;gap:5px;flex-shrink:0">
        <button id="gfightQueueRosterBtn" type="button" class="btn btn-secondary btn-sm" title="Передати весь склад цього рейду в «Конструктор рейду» (групи 1–5 + інвайт у WoW)">➕ У рейд</button>
        <button id="gfightOpenLadderBtn" type="button" class="btn btn-ghost btn-sm" title="Відкрити бій на armory.warmane.com">🌐</button>
      </div>
    </div>
    ${achHtml}
    <div class="gfight-api-note">Склад рейду (${parts.length} чол.) • Warmane PvE Ladder фіксує швидкість кілу, ранг, ролі та спеки (числові DPS/HPS API не віддає).</div>
    <div class="gfights-part-scroll">
      ${groupsHtml || '<div class="table-empty">Немає даних про учасників.</div>'}
    </div>
  `;

  pane.querySelectorAll('.gfights-part-row[data-inspect-name]').forEach(row => {
    row.addEventListener('click', () => {
      doInspect(row.dataset.inspectName, d.realm, false);
    });
  });

  $('gfightOpenLadderBtn')?.addEventListener('click', () => {
    if (d.url) window.warmaneAPI.openExternal(d.url);
  });

  $('gfightQueueRosterBtn')?.addEventListener('click', () => {
    if (parts.length === 0) return;
    const is10 = String(fight.modeShort || '').includes('10') || parts.length <= 10;
    state.raidPlan.title = `${fight.encounter || d.encounter} (${fight.modeShort || (is10 ? '10' : '25')})`;
    state.raidPlan.size = is10 ? 10 : 25;
    state.raidPlan.realm = d.realm || state.raidPlan.realm;
    state.raidPlan.members = [];
    for (const p of parts) {
      addMemberToRaidPlan(
        {
          name: p.name,
          realm: d.realm,
          class: p.class,
          classColor: p.classColor,
          classIcon: p.classIcon,
          spec: p.spec,
          specIcon: p.specIcon,
          role: p.role === 'dps' ? undefined : p.role,
          gs: p.cachedGs || 0,
        },
        { realm: d.realm, silent: true }
      );
    }
    autoArrangeRaidGroups();
    switchTab('queue');
    showToast(`Завантажено ${parts.length} учасників бою в «Конструктор рейду»!`, 'success', 4000);
  });
}

function toggleSetFilter(setObj, val) {
  if (setObj.has(val)) setObj.delete(val);
  else setObj.add(val);
  buildGuildSidebarFacets();
  renderGuildTable();
}

let guildAutoRefreshTimer = null;
let guildSilentRefreshBusy = false;

async function refreshGuildSilently() {
  if (guildSilentRefreshBusy || isGuildBatchRunning) return;
  if (!$('guildAutoRefreshToggle')?.checked) return;
  const activeTabName = document.querySelector('.nav-tab.active')?.dataset.tab;
  if (document.hidden || activeTabName !== 'guild' || state.guildSubView !== 'roster') return;
  const g = state.guildData;
  if (!g?.name || !g?.realm) return;

  guildSilentRefreshBusy = true;
  try {
    const data = await window.warmaneAPI.fetchGuild(g.name, g.realm);
    // Preserve active guild only if user hasn't switched to a different guild during the request
    if (state.guildData && state.guildData.name.toLowerCase() === data.name.toLowerCase()) {
      state.guildData = data;
      state.guildRefreshedAt = Date.now();
      buildGuildSidebarFacets();
      renderGuildTable();
    }
  } catch {
    // Silent retry on next interval
  } finally {
    guildSilentRefreshBusy = false;
  }
}

function updateGuildAutoRefreshSchedule() {
  if (guildAutoRefreshTimer) {
    clearInterval(guildAutoRefreshTimer);
    guildAutoRefreshTimer = null;
  }
  const enabled = Boolean($('guildAutoRefreshToggle')?.checked);
  try { localStorage.setItem('wi_guild_auto_refresh', enabled ? '1' : '0'); } catch {}
  if (enabled) {
    guildAutoRefreshTimer = setInterval(refreshGuildSilently, 150_000);
  }
  if (state.guildData) renderGuildTable();
}

const ALL_SPECS_ICON = 'https://cdn.warmane.com/wotlk/icons/medium/inv_misc_book_09.jpg';

function parseGuildSpecFilter(val) {
  const s = String(val || '');
  if (!s) return { cls: '', spec: '' };
  const sep = s.indexOf('::');
  if (sep > 0) return { cls: s.slice(0, sep), spec: s.slice(sep + 2) };
  return { cls: '', spec: s };
}

function closeGuildSpecMenu() {
  const dd = $('gfSpecDropdown');
  const menu = $('gfSpecMenu');
  const trig = $('gfSpecTrigger');
  if (dd) dd.classList.remove('open');
  if (menu) menu.classList.add('hidden');
  if (trig) trig.setAttribute('aria-expanded', 'false');
}

function openGuildSpecMenu() {
  const dd = $('gfSpecDropdown');
  const menu = $('gfSpecMenu');
  const trig = $('gfSpecTrigger');
  if (!dd || !menu || !trig) return;
  const rect = trig.getBoundingClientRect();
  menu.style.width = `${Math.max(rect.width, 200)}px`;
  menu.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 200) - 8))}px`;
  menu.classList.remove('hidden');
  const menuH = Math.min(menu.scrollHeight || 260, 310);
  const spaceBelow = window.innerHeight - rect.bottom - 10;
  if (spaceBelow < menuH && rect.top > spaceBelow) {
    menu.style.top = `${Math.max(8, rect.top - menuH - 4)}px`;
  } else {
    menu.style.top = `${rect.bottom + 4}px`;
  }
  dd.classList.add('open');
  trig.setAttribute('aria-expanded', 'true');
}

function clearAllGuildFilters() {
  state.guildFilters.classes.clear();
  state.guildFilters.ranks.clear();
  state.guildFilters.roles.clear();
  state.guildFilters.profs.clear();
  state.guildFilters.activities.clear();
  state.guildFilters.spec = '';
  $('guildSearchInput').value = '';
  closeGuildSpecMenu();
  $('guildOnlineOnly').checked = false;
  $('guildScannedOnly').checked = false;
  buildGuildSidebarFacets();
  renderGuildTable();
}

function buildGuildSidebarFacets() {
  const roster = state.guildData?.roster || [];
  const f = state.guildFilters;

  // 1. Classes & Ranks counts
  const classCounts = {};
  const rankCounts = new Map();
  const rankOrders = new Map();
  const roleCounts = { tank: 0, healer: 0, melee: 0, ranged: 0 };
  const profCounts = {};
  const specEntries = new Map(); // key: `${cls}::${spec}` -> { cls, spec, count, icon }
  const specClassesMap = new Map(); // spec -> Set of classes (to detect shared names like Holy / Frost / Protection / Restoration)
  const actCounts = { LoD: 0, RS25H: 0, Bane: 0, LK25: 0, ach5k: 0, ach3k: 0 };

  for (const m of roster) {
    if ($('guildLvl80Only')?.checked && m.level < 80) continue;
    classCounts[m.class] = (classCounts[m.class] || 0) + 1;
    if (m.rank) {
      rankCounts.set(m.rank, (rankCounts.get(m.rank) || 0) + 1);
      if (!rankOrders.has(m.rank) || (m.rankOrder ?? 99) < rankOrders.get(m.rank)) {
        rankOrders.set(m.rank, m.rankOrder ?? 99);
      }
    }
    if (m.cachedRole && roleCounts[m.cachedRole] !== undefined) {
      roleCounts[m.cachedRole]++;
    }
    if (m.cachedSpec) {
      const spName = m.cachedSpec;
      const clsName = m.class || '';
      if (!specClassesMap.has(spName)) specClassesMap.set(spName, new Set());
      if (clsName) specClassesMap.get(spName).add(clsName);
      const sk = `${clsName}::${spName}`;
      const prev = specEntries.get(sk);
      const resolvedIco = resolveWotlkSpecIcon(clsName, spName, m.cachedSpecIcon);
      if (prev) {
        prev.count++;
        if (m.cachedSpecIcon && !prev.hasLiveIcon) {
          prev.icon = resolvedIco;
          prev.hasLiveIcon = true;
        }
      } else {
        specEntries.set(sk, {
          cls: clsName,
          spec: spName,
          count: 1,
          icon: resolvedIco,
          hasLiveIcon: Boolean(m.cachedSpecIcon),
        });
      }
    }
    for (const p of m.professions || []) {
      profCounts[p.name] = (profCounts[p.name] || 0) + 1;
    }
    const bSet = new Set(m.cachedBadges || []);
    if (bSet.has('LoD')) actCounts.LoD++;
    if (bSet.has('RS25H')) actCounts.RS25H++;
    if (bSet.has('Bane')) actCounts.Bane++;
    if (bSet.has('LK25') || bSet.has('LoD')) actCounts.LK25++;
    if (m.achievementPoints >= 5000) actCounts.ach5k++;
    if (m.achievementPoints >= 3000) actCounts.ach3k++;
  }

  // Render Classes
  const clsEl = $('gfClassesList');
  clsEl.innerHTML = '';
  for (const cm of WOW_CLASSES_META) {
    const cnt = classCounts[cm.name] || 0;
    if (cnt === 0 && !f.classes.has(cm.name)) continue;
    const row = document.createElement('div');
    const active = f.classes.has(cm.name);
    row.className = `gf-opt-row ${active ? 'active' : ''}`;
    row.innerHTML = `
      <div class="gf-opt-left">
        <img src="${esc(cm.icon)}" alt="" />
        <span style="color:${cm.color}">${esc(cm.ua)}</span>
      </div>
      <div class="gf-opt-right">
        <span class="gf-opt-count">(${cnt})</span>
        <span class="gf-check-box">✓</span>
      </div>
    `;
    row.addEventListener('click', () => toggleSetFilter(f.classes, cm.name));
    clsEl.appendChild(row);
  }

  // Render Guild Ranks in Hierarchy Order
  const ranksEl = $('gfRanksList');
  const ranksSec = $('gfRanksSection');
  if (ranksEl) {
    ranksEl.innerHTML = '';
    const allRanks = new Set([...rankCounts.keys(), ...f.ranks]);
    const sortedRanks = [...allRanks].sort((a, b) => (rankOrders.get(a) ?? 99) - (rankOrders.get(b) ?? 99));
    if (ranksSec) ranksSec.classList.toggle('hidden', sortedRanks.length === 0);
    for (const rName of sortedRanks) {
      const cnt = rankCounts.get(rName) || 0;
      const tier = Math.min(rankOrders.get(rName) ?? 4, 4);
      const active = f.ranks.has(rName);
      const row = document.createElement('div');
      row.className = `gf-opt-row ${active ? 'active' : ''}`;
      row.innerHTML = `
        <div class="gf-opt-left">
          <span class="rank-dot rank-tier-${tier}"></span>
          <span>${esc(rName)}</span>
        </div>
        <div class="gf-opt-right">
          <span class="gf-opt-count">(${cnt})</span>
          <span class="gf-check-box">✓</span>
        </div>
      `;
      row.addEventListener('click', () => toggleSetFilter(f.ranks, rName));
      ranksEl.appendChild(row);
    }
  }

  // Render Roles + Spec dropdown (authentic WoW icons)
  const rolesEl = $('gfRolesGrid');
  rolesEl.innerHTML = '';
  for (const [rKey, rInfo] of Object.entries(ROLE_META)) {
    const active = f.roles.has(rKey);
    const btn = document.createElement('div');
    btn.className = `gf-mini-chip ${active ? 'active' : ''}`;
    btn.innerHTML = `
      <span class="gf-chip-left">
        <img src="${esc(rInfo.icon)}" alt="" />
        <span>${esc(rInfo.label)}</span>
      </span>
      <span class="gf-opt-count">${roleCounts[rKey] || 0}</span>
    `;
    btn.addEventListener('click', () => toggleSetFilter(f.roles, rKey));
    rolesEl.appendChild(btn);
  }

  // Render Custom WotLK Spec Dropdown with authentic spec icons & counts
  const specMenu = $('gfSpecMenu');
  const specTrig = $('gfSpecTrigger');
  const specTrigIcon = $('gfSpecTriggerIcon');
  const specTrigLabel = $('gfSpecTriggerLabel');

  const specItems = [...specEntries.values()].map(item => {
    const shared = (specClassesMap.get(item.spec)?.size || 0) > 1;
    const value = shared && item.cls ? `${item.cls}::${item.spec}` : item.spec;
    const clsMeta = WOW_CLASSES_META.find(c => c.name === item.cls);
    return {
      ...item,
      shared,
      value,
      clsColor: clsMeta?.color || '#94a3b8',
      clsLabel: clsMeta?.ua || item.cls,
    };
  }).sort((a, b) => a.spec.localeCompare(b.spec) || a.cls.localeCompare(b.cls));

  state.guildSpecOptions = specItems;

  const selectedSpecItem = specItems.find(it => it.value === f.spec)
    || (f.spec ? specItems.find(it => it.spec === parseGuildSpecFilter(f.spec).spec && (!parseGuildSpecFilter(f.spec).cls || it.cls === parseGuildSpecFilter(f.spec).cls)) : null);

  if (specTrig && specTrigIcon && specTrigLabel) {
    if (f.spec) {
      const parsedSp = parseGuildSpecFilter(f.spec);
      specTrig.classList.add('has-value');
      specTrigIcon.src = selectedSpecItem?.icon || resolveWotlkSpecIcon(parsedSp.cls, parsedSp.spec);
      specTrigLabel.textContent = selectedSpecItem?.shared
        ? `${selectedSpecItem.spec} (${selectedSpecItem.clsLabel})`
        : (parsedSp.cls ? `${parsedSp.spec} (${parsedSp.cls})` : parsedSp.spec);
    } else {
      specTrig.classList.remove('has-value');
      specTrigIcon.src = ALL_SPECS_ICON;
      specTrigLabel.textContent = 'Усі спеціалізації';
    }
  }

  if (specMenu) {
    specMenu.innerHTML = '';

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = `gf-spec-item ${!f.spec ? 'active' : ''}`;
    allBtn.innerHTML = `
      <span class="gf-spec-item-left">
        <img class="gf-spec-ico" src="${ALL_SPECS_ICON}" alt="" />
        <span class="gf-spec-item-name">Усі спеціалізації</span>
      </span>
      <span class="gf-spec-item-right">${!f.spec ? '<span class="gf-spec-check">✓</span>' : ''}</span>
    `;
    allBtn.addEventListener('click', () => {
      state.guildFilters.spec = '';
      closeGuildSpecMenu();
      buildGuildSidebarFacets();
      renderGuildTable();
    });
    specMenu.appendChild(allBtn);

    for (const item of specItems) {
      const isAct = f.spec === item.value;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `gf-spec-item ${isAct ? 'active' : ''}`;
      btn.innerHTML = `
        <span class="gf-spec-item-left">
          <img class="gf-spec-ico" src="${esc(item.icon)}" alt="" />
          <span class="gf-spec-item-name">${esc(item.spec)}</span>
          ${item.shared ? `<span class="gf-spec-item-cls" style="color:${item.clsColor}">${esc(item.clsLabel)}</span>` : ''}
        </span>
        <span class="gf-spec-item-right">
          <span>(${item.count})</span>
          ${isAct ? '<span class="gf-spec-check">✓</span>' : ''}
        </span>
      `;
      btn.addEventListener('click', () => {
        state.guildFilters.spec = item.value;
        closeGuildSpecMenu();
        buildGuildSidebarFacets();
        renderGuildTable();
      });
      specMenu.appendChild(btn);
    }
  }

  // Render Professions with Icons (original WoW names)
  const profsEl = $('gfProfsList');
  profsEl.innerHTML = '';
  for (const pName of WOW_PROFESSIONS) {
    const cnt = profCounts[pName] || 0;
    if (cnt === 0 && !f.profs.has(pName)) continue;
    const sampleIcon = roster.flatMap(m => m.professions || []).find(p => p.name === pName)?.icon
      || 'https://cdn.warmane.com/wotlk/icons/medium/inv_misc_questionmark.jpg';
    const active = f.profs.has(pName);
    const row = document.createElement('div');
    row.className = `gf-opt-row ${active ? 'active' : ''}`;
    row.innerHTML = `
      <div class="gf-opt-left">
        <img src="${esc(sampleIcon)}" alt="" />
        <span>${esc(pName)}</span>
      </div>
      <div class="gf-opt-right">
        <span class="gf-opt-count">(${cnt})</span>
        <span class="gf-check-box">✓</span>
      </div>
    `;
    row.addEventListener('click', () => toggleSetFilter(f.profs, pName));
    profsEl.appendChild(row);
  }

  // Render Activity / Raid Achievement filters (authentic WoW icons)
  const actDefs = [
    { key: 'LoD', label: 'LoD', icon: 'https://cdn.warmane.com/wotlk/icons/medium/achievement_boss_lichking.jpg' },
    { key: 'RS25H', label: 'RS25H', icon: 'https://cdn.warmane.com/wotlk/icons/medium/spell_fire_twilightfire.jpg' },
    { key: 'Bane', label: 'Bane', icon: 'https://cdn.warmane.com/wotlk/icons/medium/achievement_dungeon_frozenthrone.jpg' },
    { key: 'LK25', label: 'LK25', icon: 'https://cdn.warmane.com/wotlk/icons/medium/inv_helmet_152.jpg' },
    { key: 'ach5k', label: '5000+', icon: 'https://cdn.warmane.com/wotlk/icons/medium/inv_misc_trophy_argent.jpg' },
    { key: 'ach3k', label: '3000+', icon: 'https://cdn.warmane.com/wotlk/icons/medium/achievement_quests_completed_08.jpg' },
  ];
  const actEl = $('gfActivityList');
  actEl.innerHTML = '';
  for (const ad of actDefs) {
    const active = f.activities.has(ad.key);
    const chip = document.createElement('div');
    chip.className = `gf-mini-chip ${active ? 'active' : ''}`;
    chip.innerHTML = `
      <span class="gf-chip-left">
        <img src="${esc(ad.icon)}" alt="" />
        <span>${esc(ad.label)}</span>
      </span>
      <span class="gf-opt-count">${actCounts[ad.key] || 0}</span>
    `;
    chip.addEventListener('click', () => toggleSetFilter(f.activities, ad.key));
    actEl.appendChild(chip);
  }
}

function renderActiveGuildFilterChips() {
  const bar = $('guildActiveFiltersBar');
  const f = state.guildFilters;
  const chips = [];

  for (const cls of f.classes) {
    const ua = WOW_CLASSES_META.find(x => x.name === cls)?.ua || cls;
    chips.push({ label: `Клас: ${ua}`, remove: () => toggleSetFilter(f.classes, cls) });
  }
  for (const rnk of f.ranks) {
    chips.push({ label: `Звання: ${rnk}`, remove: () => toggleSetFilter(f.ranks, rnk) });
  }
  for (const rl of f.roles) {
    chips.push({ label: `Роль: ${ROLE_META[rl]?.label || rl}`, remove: () => toggleSetFilter(f.roles, rl) });
  }
  if (f.spec) {
    const parsedSp = parseGuildSpecFilter(f.spec);
    const matchedOpt = (state.guildSpecOptions || []).find(it => it.value === f.spec);
    const spLabel = matchedOpt?.shared
      ? `${matchedOpt.spec} (${matchedOpt.clsLabel})`
      : (parsedSp.cls ? `${parsedSp.spec} (${parsedSp.cls})` : parsedSp.spec);
    const spIco = matchedOpt?.icon || resolveWotlkSpecIcon(parsedSp.cls, parsedSp.spec);
    chips.push({
      icon: spIco,
      label: `Спек: ${spLabel}`,
      remove: () => {
        f.spec = '';
        buildGuildSidebarFacets();
        renderGuildTable();
      },
    });
  }
  for (const pr of f.profs) {
    chips.push({ label: pr, remove: () => toggleSetFilter(f.profs, pr) });
  }
  for (const ac of f.activities) {
    chips.push({ label: `Активність: ${ac}`, remove: () => toggleSetFilter(f.activities, ac) });
  }
  if ($('guildOnlineOnly')?.checked) {
    chips.push({ label: 'Лише онлайн', remove: () => { $('guildOnlineOnly').checked = false; renderGuildTable(); } });
  }
  if ($('guildScannedOnly')?.checked) {
    chips.push({ label: 'Зі сканом GS/Спека', remove: () => { $('guildScannedOnly').checked = false; renderGuildTable(); } });
  }

  if (chips.length === 0) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }

  bar.classList.remove('hidden');
  bar.innerHTML = '';
  for (const ch of chips) {
    const el = document.createElement('span');
    el.className = 'af-chip';
    el.innerHTML = `${ch.icon ? `<img class="af-chip-ico" src="${esc(ch.icon)}" alt="" />` : ''}<span>${esc(ch.label)}</span><span>✕</span>`;
    el.addEventListener('click', ch.remove);
    bar.appendChild(el);
  }

  const clearBtn = document.createElement('button');
  clearBtn.className = 'af-clear-btn';
  clearBtn.textContent = 'Очистити все';
  clearBtn.addEventListener('click', clearAllGuildFilters);
  bar.appendChild(clearBtn);
}

function renderGuildTable() {
  const g = state.guildData;
  if (!g) return;

  renderActiveGuildFilterChips();

  const f = state.guildFilters;
  const q = ($('guildSearchInput').value || '').trim().toLowerCase();
  const onlineOnly = $('guildOnlineOnly').checked;
  const lvl80Only = $('guildLvl80Only').checked;
  const scannedOnly = $('guildScannedOnly')?.checked;
  const sortMode = $('guildSortSelect')?.value || 'default';

  const onlineCount = g.roster.filter(m => m.online).length;
  const online80Count = g.roster.filter(m => m.online && m.level >= 80).length;
  const cachedCount = g.roster.filter(m => m.cachedGS).length;
  const parsedSpecFilter = parseGuildSpecFilter(f.spec);

  const filtered = g.roster.filter(m => {
    if (onlineOnly && !m.online) return false;
    if (lvl80Only && m.level < 80) return false;
    if (scannedOnly && !m.cachedGS && !m.cachedSpec) return false;
    if (f.classes.size > 0 && !f.classes.has(m.class)) return false;
    if (f.ranks.size > 0 && !f.ranks.has(m.rank)) return false;
    if (f.roles.size > 0 && !f.roles.has(m.cachedRole)) return false;
    if (parsedSpecFilter.spec) {
      if (m.cachedSpec !== parsedSpecFilter.spec) return false;
      if (parsedSpecFilter.cls && m.class !== parsedSpecFilter.cls) return false;
    }
    if (f.profs.size > 0) {
      const mProfs = new Set((m.professions || []).map(p => p.name));
      for (const reqP of f.profs) {
        if (!mProfs.has(reqP)) return false;
      }
    }
    if (f.activities.size > 0) {
      const bSet = new Set(m.cachedBadges || []);
      for (const act of f.activities) {
        if (act === 'ach5k' && m.achievementPoints < 5000) return false;
        if (act === 'ach3k' && m.achievementPoints < 3000) return false;
        if (act === 'LK25' && !bSet.has('LK25') && !bSet.has('LoD')) return false;
        if (['LoD', 'RS25H', 'Bane'].includes(act) && !bSet.has(act)) return false;
      }
    }
    if (q) {
      const hay = `${m.name} ${m.class} ${m.race} ${m.rank || ''} ${(m.professions || []).map(p => p.name).join(' ')} ${m.cachedSpec || ''} ${m.cachedOffSpec || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sortMode === 'rank') return (a.rankOrder ?? 99) - (b.rankOrder ?? 99) || (b.cachedGS || 0) - (a.cachedGS || 0) || b.achievementPoints - a.achievementPoints;
    if (sortMode === 'gs') return (b.cachedGS || 0) - (a.cachedGS || 0) || b.achievementPoints - a.achievementPoints;
    if (sortMode === 'ach') return b.achievementPoints - a.achievementPoints || (b.cachedGS || 0) - (a.cachedGS || 0);
    if (sortMode === 'name') return a.name.localeCompare(b.name);
    if (sortMode === 'level') return b.level - a.level || (b.cachedGS || 0) - (a.cachedGS || 0);
    return Number(b.online) - Number(a.online) || (b.cachedGS || 0) - (a.cachedGS || 0) || b.achievementPoints - a.achievementPoints;
  });

  state.lastFilteredGuildRoster = filtered;
  updateGuildScanButtonLabel();

  const strip = $('guildSummaryStrip');
  strip.classList.remove('hidden');
  const onlineTip = 'Статус онлайн береться з Warmane Armory API (має серверну затримку ~5–15 хв відносно гри). У дужках — скільки з них 80-го рівня.';
  const stampTxt = state.guildRefreshedAt
    ? new Date(state.guildRefreshedAt).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })
    : '';
  const autoTag = $('guildAutoRefreshToggle')?.checked ? ' • авто 2.5 хв' : '';
  strip.innerHTML = `
    <span><strong>&lt;${esc(g.name)}&gt;</strong> (${esc(g.realm)}${g.faction ? ' • ' + esc(g.faction) : ''})</span>
    <span>Показано: <strong>${filtered.length}</strong> з ${g.roster.length}</span>
    <span class="guild-online-pill" title="${esc(onlineTip)}">Онлайн: <strong style="color:#4ade80">${onlineCount}</strong> <span class="guild-online-sub">(80 lvl: <strong style="color:#86efac">${online80Count}</strong>)</span><span class="guild-info-dot">ⓘ</span></span>
    <span>Зі сканом GS/Спека: <strong style="color:var(--frost)">${cachedCount}</strong></span>
    ${g.leader ? `<span>ГМ: <strong style="color:var(--gold)">${esc(g.leader.name)}</strong></span>` : ''}
    ${stampTxt ? `<span class="guild-refresh-stamp" title="Час останнього оновлення складу з Warmane API">↻ ${esc(stampTxt)}${esc(autoTag)}</span>` : ''}
  `;

  const tbody = $('guildTableBody');
  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="table-empty">Нікого не знайдено за вибраними фільтрами. Натисніть «Очистити все» або проскануйте гравців кнопкою «⚡ Скан спеків / онлайн».</td></tr>';
    return;
  }

  tbody.innerHTML = '';
  for (const m of filtered) {
    const tr = document.createElement('tr');

    // Spec with Icon + Name + Right-Aligned Talent Formula (e.g. 18/53/0)
    let specHtml = '<span class="muted" style="font-size:11px">— не скан.</span>';
    if (m.cachedSpec) {
      const spIcon = m.cachedSpecIcon || m.classIcon;
      const tip = m.cachedOffSpec ? `Другий спек: ${m.cachedOffSpec}` : 'Активний спек';
      specHtml = `
        <div class="spec-formula-cell" title="${esc(tip)}">
          <img src="${esc(spIcon)}" alt="" />
          <span>${esc(m.cachedSpec)}</span>
          ${m.cachedTalentSplit ? `<span class="spec-formula-tag">${esc(m.cachedTalentSplit)}</span>` : ''}
        </div>
      `;
    }

    // Original WoW Professions stacked cleanly in 2 neat rows with right-aligned levels
    const profHtml = (m.professions || []).length === 0
      ? '<span class="muted">—</span>'
      : `<div class="prof-stack">${m.professions.map(p => `
          <div class="prof-line" title="${esc(p.name)} (${p.skill}/450)">
            <img src="${esc(p.icon)}" alt="" />
            <span>${esc(p.name)}</span>
            <span class="prof-skill ${p.skill < 400 ? 'low-skill' : ''}">${p.skill}</span>
          </div>
        `).join('')}</div>`;

    // Achievements + Raid Badges structured cleanly in 2 lines
    const ptsFormatted = Number(m.achievementPoints || 0).toLocaleString('uk-UA');
    const badgesSlice = (m.cachedBadges || []).slice(0, 5);
    const achHtml = `
      <div class="ach-stack">
        <div class="ach-pts-row">${ptsFormatted}</div>
        ${badgesSlice.length > 0
          ? `<div class="ach-badges-line">${badgesSlice.map(b => `<span class="flag-tag gs">${esc(b)}</span>`).join('')}</div>`
          : ''}
      </div>
    `;

    const rankTier = Math.min(m.rankOrder ?? 4, 4);
    const rankBadgeHtml = m.rank
      ? `<span class="guild-rank-badge rank-tier-${rankTier}" title="Звання у гільдії">${esc(m.rank)}</span>`
      : '';

    const inRaidPlan = Boolean(isPlayerInRaidPlan(m.name));
    tr.innerHTML = `
      <td>
        <div class="player-cell">
          <span class="status-dot-sm ${m.online ? 'on' : ''}" title="${m.online ? 'Онлайн' : 'Офлайн'}"></span>
          <img src="${esc(m.classIcon)}" alt="" />
          <div>
            <div style="color:${m.classColor}">${esc(m.name)}</div>
            <div class="player-sub-line">
              ${rankBadgeHtml}
              <span class="player-race-lbl">${esc(m.race)}</span>
            </div>
          </div>
        </div>
      </td>
      <td>${m.level}</td>
      <td>${specHtml}</td>
      <td>${profHtml}</td>
      <td>${achHtml}</td>
      <td style="font-weight:800;color:${m.cachedGsColor || 'var(--text-muted)'}">${m.cachedGS || '—'}</td>
      <td>${m.cachedGrade ? `<span class="flag-tag ${m.cachedGrade === 'S' || m.cachedGrade === 'A' ? 'gs' : m.cachedGrade === 'B' ? 'warn' : 'critical'}">${esc(m.cachedGrade)}</span>` : '—'}</td>
      <td style="text-align:right;white-space:nowrap">
        <div class="guild-row-actions">
          <button class="btn btn-secondary btn-sm g-act-inspect">Інспект</button>
          <button class="btn btn-sm g-act-raid ${inRaidPlan ? 'btn-in-raid' : 'btn-secondary'}" title="${inRaidPlan ? 'У Конструкторі рейду (клік — прибрати)' : 'Додати гравця у Конструктор рейду (для груп 1–5 та інвайту в WoW)'}">${inRaidPlan ? '✓ Рейд' : '+Рейд'}</button>
          <button class="btn btn-ghost btn-sm g-act-council" title="Додати гравця у поточну чергу Консул Луту">👑</button>
        </div>
      </td>
    `;

    tr.querySelector('.g-act-inspect').addEventListener('click', (e) => {
      e.stopPropagation();
      doInspect(m.name, g.realm, false);
    });
    tr.querySelector('.g-act-raid').addEventListener('click', (e) => {
      e.stopPropagation();
      togglePlayerInRaidPlan(m, g.realm);
    });
    tr.querySelector('.g-act-council').addEventListener('click', (e) => {
      e.stopPropagation();
      quickAddPlayerToCouncil(m, g.realm);
    });
    tr.addEventListener('click', () => doInspect(m.name, g.realm, false));
    tbody.appendChild(tr);
  }
}

async function syncToWowAddon() {
  try {
    const realm = $('realmSelect').value || state.config.defaultRealm || 'Lordaeron';
    const res = await window.warmaneAPI.syncAddonDb(state.guildData, realm);
    showToast(`Синхронізовано ${res.totalPlayers} гравців (${res.detailedPlayers} з GS) у SyncDB.lua! Зробіть /reload у WoW.`, 'success', 5500);
  } catch (err) {
    showToast(`Помилка синхронізації: ${err.message}`, 'error', 5000);
  }
}

let isGuildBatchRunning = false;

function updateGuildScanButtonLabel() {
  const btn = $('scanGuildOnlineBtn');
  if (!btn || isGuildBatchRunning) return;
  const pool = state.lastFilteredGuildRoster || state.guildData?.roster || [];
  const unscannedCount = pool.filter(m => !m.cachedGS && !m.cachedSpec).length;
  if (pool.length === 0) {
    btn.textContent = '⚡ Скан спеків';
  } else if (unscannedCount > 0) {
    btn.textContent = `⚡ Скан решти (${unscannedCount})`;
    btn.title = `Просканувати всіх ${unscannedCount} неперевірених гравців із поточного списку (можна зупинити в будь-який момент)`;
  } else {
    btn.textContent = `↻ Оновити всіх (${pool.length})`;
    btn.title = `Усі ${pool.length} гравців у списку вже проскановані. Натисніть, щоб оновити їхній GS і спеки заново`;
  }
}

async function scanGuildOnline() {
  if (isGuildBatchRunning) {
    await window.warmaneAPI.cancelBatchScan();
    showToast('Сканування зупинено — усі вже проскановані гравці збережені!', 'info', 3000);
    return;
  }

  if (!state.guildData) await loadGuild();
  if (!state.guildData) return;

  const pool = (state.lastFilteredGuildRoster && state.lastFilteredGuildRoster.length > 0)
    ? state.lastFilteredGuildRoster
    : state.guildData.roster.filter(m => m.level === 80);

  const unscanned = pool.filter(m => !m.cachedGS && !m.cachedSpec);
  const isForceRefresh = unscanned.length === 0;
  const targets = (isForceRefresh ? pool : unscanned)
    .sort((a, b) => Number(b.online) - Number(a.online) || (a.rankOrder ?? 99) - (b.rankOrder ?? 99) || b.achievementPoints - a.achievementPoints)
    .map(m => m.name);

  if (targets.length === 0) {
    showToast('Немає гравців для сканування за поточними фільтрами', 'info', 3000);
    return;
  }

  isGuildBatchRunning = true;
  const btn = $('scanGuildOnlineBtn');
  btn.textContent = `⏹ Зупинити (0/${targets.length})`;
  btn.classList.remove('btn-secondary');
  btn.classList.add('btn-danger');
  $('guildProgressBar').classList.remove('hidden');

  try {
    const res = await window.warmaneAPI.batchScanPlayers(targets, state.guildData.realm, state.guildData, isForceRefresh);
    await refreshCachedPlayersMap();
    buildGuildSidebarFacets();
    renderGuildTable();
    const okCount = (res.results || []).filter(r => r.ok).length;
    const failCount = (res.results || []).length - okCount;
    showToast(
      `Проскановано ${okCount} з ${res.results.length} гравців${failCount > 0 ? ` (${failCount} пропущено через ліміт Armory)` : ''} і збережено в аддон!`,
      okCount > 0 ? 'success' : 'error',
      5000
    );
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    isGuildBatchRunning = false;
    $('guildProgressBar').classList.add('hidden');
    btn.classList.remove('btn-danger');
    btn.classList.add('btn-secondary');
    updateGuildScanButtonLabel();
  }
}

// =============================================================================
// TAB 6: LOOT COUNCIL 3-COLUMN RAID LEADER COMMAND CENTER
// =============================================================================

function getAllCouncilItems() {
  return [...state.lcCatalog, ...(state.lcState.customItems || [])];
}

function migrateLegacyCouncilQueue(itemKey) {
  if (!itemKey) return;
  if (state.lcState.queues[itemKey] && !state.lcState.queues[`${itemKey}_hc`]) {
    state.lcState.queues[`${itemKey}_hc`] = state.lcState.queues[itemKey];
    delete state.lcState.queues[itemKey];
  }
  if (state.lcState.dryStreaks && state.lcState.dryStreaks[itemKey] !== undefined) {
    if (state.lcState.dryStreaks[`${itemKey}_hc`] === undefined) {
      state.lcState.dryStreaks[`${itemKey}_hc`] = state.lcState.dryStreaks[itemKey];
    }
    delete state.lcState.dryStreaks[itemKey];
  }
}

async function setCouncilDryStreak(item, diff, nextVal) {
  const qKey = getCouncilQueueKey(item, diff);
  state.lcState.dryStreaks = state.lcState.dryStreaks || {};
  delete state.lcState.dryStreaks[item.key];
  const val = Math.max(0, Math.floor(Number(nextVal) || 0));
  if (val === 0) delete state.lcState.dryStreaks[qKey];
  else state.lcState.dryStreaks[qKey] = val;
  await persistLootCouncil();
  renderLootCouncilAll();
}

function getSelectedCouncilItem() {
  if (state.lcSelectedItemKey === 'ALL') return null;
  const all = getAllCouncilItems();
  return all.find(i => i.key === state.lcSelectedItemKey) || null;
}

function getEffectiveItemDiff() {
  return state.lcDifficulty === 'nm' ? 'nm' : 'hc';
}

function getCouncilQueueKey(item, explicitDiff) {
  if (!item) return '';
  migrateLegacyCouncilQueue(item.key);
  const diff = explicitDiff || getEffectiveItemDiff();
  return `${item.key}_${diff}`;
}

function getCouncilItemMeta(item, explicitDiff) {
  const diff = explicitDiff || getEffectiveItemDiff();
  const isNm = diff === 'nm';
  const itemId = isNm
    ? (item.normalItemId || item.itemId || item.heroicItemId || null)
    : (item.heroicItemId || item.itemId || item.normalItemId || null);
  const ilvl = isNm
    ? (item.normalIlvl || item.ilvl || '264')
    : (item.heroicIlvl || item.ilvl || '277');
  return {
    diff,
    itemId,
    ilvl,
    diffTag: isNm ? '25 Normal' : '25 Heroic',
    shortDiff: isNm ? 'NM' : 'HC',
    diffCls: isNm ? 'nm' : 'hc',
  };
}

function getItemQueueStats(item) {
  migrateLegacyCouncilQueue(item.key);
  const hcEntries = state.lcState.queues[`${item.key}_hc`] || [];
  const nmEntries = state.lcState.queues[`${item.key}_nm`] || [];
  const hcWait = hcEntries.filter(e => e.status !== 'received').length;
  const nmWait = nmEntries.filter(e => e.status !== 'received').length;
  const hcRec = hcEntries.filter(e => e.status === 'received').length;
  const nmRec = nmEntries.filter(e => e.status === 'received').length;
  const hcDry = state.lcState.dryStreaks?.[`${item.key}_hc`] || 0;
  const nmDry = state.lcState.dryStreaks?.[`${item.key}_nm`] || 0;
  return { hcWait, nmWait, hcRec, nmRec, hcDry, nmDry, totalWait: hcWait + nmWait, totalRec: hcRec + nmRec };
}

function populateLcTargetItemSelect() {
  const selEl = $('lcAddTargetItemSelect');
  if (!selEl) return;
  const all = getAllCouncilItems();
  const groups = [
    { key: 'RS25', label: 'RS 25 (Луски Халіона)' },
    { key: 'ICC25', label: 'ICC 25 (Трінкети)' },
    { key: 'MARKS', label: 'ICC 25 (Марки T10)' },
    { key: 'WEAPONS', label: 'ICC 25 (Зброя Ліча)' },
    { key: 'TOGC25', label: 'ToC / ToGC 25' },
  ];
  const knownRaids = new Set(groups.map(g => g.key));
  if (!state.lcAddItemKey || !all.some(i => i.key === state.lcAddItemKey)) {
    state.lcAddItemKey = all[0]?.key || 'sts';
  }
  const activeDiff = state.lcAddDiff || 'hc';
  selEl.innerHTML = '';

  const appendGroup = (label, list) => {
    if (!list.length) return;
    const og = document.createElement('optgroup');
    og.label = label;
    for (const it of list) {
      const m = getCouncilItemMeta(it, activeDiff);
      const opt = document.createElement('option');
      opt.value = it.key;
      opt.textContent = `${it.name} (${m.ilvl} ${m.shortDiff})`;
      if (it.key === state.lcAddItemKey) opt.selected = true;
      og.appendChild(opt);
    }
    selEl.appendChild(og);
  };

  for (const grp of groups) {
    appendGroup(grp.label, all.filter(it => it.raid === grp.key));
  }
  appendGroup('Кастомні предмети', all.filter(it => !knownRaids.has(it.raid)));
}

function syncAddTargetBarVisibility() {
  const row = $('lcAddTargetRow');
  if (!row) return;
  const isUnified = state.lcSelectedItemKey === 'ALL';
  row.classList.toggle('hidden', !isUnified);
  if (isUnified) {
    populateLcTargetItemSelect();
    document.querySelectorAll('.lc-mini-diff-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.addDiff === (state.lcAddDiff || 'hc'));
    });
  }
}

let councilGuildLoading = false;
async function ensureGuildLoadedForCouncil() {
  if (state.guildData?.roster?.length) {
    updateCouncilGuildBtnLabel();
    return state.guildData;
  }
  if (councilGuildLoading) return null;
  councilGuildLoading = true;
  try {
    const gName = state.config.defaultGuild || 'MoIon Labe';
    const realm = $('realmSelect')?.value || state.config.defaultRealm || 'Lordaeron';
    const data = await window.warmaneAPI.fetchGuild(gName, realm);
    state.guildData = data;
    $('guildNameInput').value = data.name;
    buildGuildSidebarFacets();
    renderGuildTable();
    updateCouncilGuildBtnLabel();
    renderLcCenterQueue();
    return data;
  } catch {
    return null;
  } finally {
    councilGuildLoading = false;
  }
}

function updateCouncilGuildBtnLabel() {
  const btn = $('lcPickGuildRosterBtn');
  if (!btn) return;
  const gName = state.guildData?.name || state.config.defaultGuild || 'Гільдія';
  btn.textContent = `👥 ${gName}`;
  btn.title = `Обрати гравця зі списку гільдії <${gName}>`;
}

async function refreshCachedPlayersMap() {
  try {
    const realm = $('realmSelect')?.value || state.config.defaultRealm || 'Lordaeron';
    state.cachedPlayersMap = await window.warmaneAPI.getCachedPlayersSummary(realm);
  } catch {
    state.cachedPlayersMap = {};
  }
}

async function persistLootCouncil() {
  await window.warmaneAPI.saveLootCouncil(state.lcState);
  updateDashboardStats();
  updateCouncilTodoBadge();
}

function updateCouncilTodoBadge() {
  const openTodos = (state.lcState.todos || []).filter(t => !t.done).length;
  const badge = $('councilTodoBadge');
  if (badge) {
    badge.textContent = String(openTodos);
    badge.classList.toggle('hidden', openTodos === 0);
  }
  if ($('lcTodoCountLbl')) $('lcTodoCountLbl').textContent = String(openTodos);
}

function renderLootCouncilAll() {
  renderLcItemsList();
  renderLcCenterQueue();
  renderLcCalendar();
  renderLcKillLog();
  renderLcTodos();
  const rulesEl = $('lcRulesTextarea');
  if (rulesEl && document.activeElement !== rulesEl) {
    rulesEl.value = state.lcState.rulesNote || '';
  }
  updateCouncilTodoBadge();
}

function renderLcItemsList() {
  const listEl = $('lcItemsList');
  if (!listEl) return;
  listEl.innerHTML = '';

  const allItems = getAllCouncilItems().filter(
    it => state.lcRaidFilter === 'ALL' || it.raid === state.lcRaidFilter
  );

  // Compute totals across filtered raid items for the Master Overview row
  let sumHc = 0;
  let sumNm = 0;
  let sumRec = 0;
  for (const it of allItems) {
    const st = getItemQueueStats(it);
    sumHc += st.hcWait;
    sumNm += st.nmWait;
    sumRec += st.totalRec;
  }

  const raidFilterLabels = {
    ALL: 'Загальний огляд',
    RS25: 'Ruby Sanctum 25',
    ICC25: 'ICC 25 • Трінкети',
    MARKS: 'ICC 25 • Марки T10',
    WEAPONS: 'The Lich King • Зброя',
    TOGC25: 'Trial of the Crusader 25',
  };

  // Pinned Master Overview Card ("Усі черги")
  const allRow = document.createElement('div');
  allRow.className = `lc-item-row lc-master-overview-row ${state.lcSelectedItemKey === 'ALL' ? 'active' : ''}`;
  allRow.innerHTML = `
    <div class="lc-master-ico">📋</div>
    <div class="lc-item-info">
      <div class="lc-item-title">Усі черги</div>
      <div class="lc-item-foot">
        <span class="lc-item-sub">${esc(raidFilterLabels[state.lcRaidFilter] || state.lcRaidFilter)}</span>
        <span class="lc-badges-inline">
          ${sumHc > 0 ? `<span class="lc-q-pill hc" title="У черзі 25 Heroic: ${sumHc}">H:${sumHc}</span>` : ''}
          ${sumNm > 0 ? `<span class="lc-q-pill nm" title="У черзі 25 Normal: ${sumNm}">N:${sumNm}</span>` : ''}
          ${sumHc === 0 && sumNm === 0 ? `<span class="lc-q-pill muted-zero">0</span>` : ''}
          ${sumRec > 0 ? `<span class="lc-rec-mini-pill" title="Всього видано: ${sumRec}">✓${sumRec}</span>` : ''}
        </span>
      </div>
    </div>
  `;
  allRow.addEventListener('click', () => {
    state.lcSelectedItemKey = 'ALL';
    renderLcItemsList();
    renderLcCenterQueue();
  });
  listEl.appendChild(allRow);

  for (const item of allItems) {
    const st = getItemQueueStats(item);
    const previewDiff = state.lcDifficulty === 'nm' ? 'nm' : 'hc';
    const meta = getCouncilItemMeta(item, previewDiff);
    const shortSub = item.raid === 'MARKS'
      ? (item.metaSub || item.boss || '')
      : (item.boss || item.metaSub || '');
    const dryMax = state.lcDifficulty === 'nm'
      ? st.nmDry
      : (state.lcDifficulty === 'hc' ? st.hcDry : Math.max(st.hcDry, st.nmDry));

    const row = document.createElement('div');
    row.className = `lc-item-row ${item.key === state.lcSelectedItemKey ? 'active' : ''}`;
    row.innerHTML = `
      <img src="${esc(item.icon || 'https://cdn.warmane.com/wotlk/icons/medium/inv_misc_questionmark.jpg')}" alt="" />
      <div class="lc-item-info">
        <div class="lc-item-title" title="${esc(item.name)}">${esc(item.name)}</div>
        <div class="lc-item-foot">
          <span class="lc-item-sub">${esc(shortSub)}</span>
          <span class="lc-badges-inline">
            ${st.hcWait > 0 ? `<span class="lc-q-pill hc" data-jump-diff="hc" title="У черзі 25 Heroic: ${st.hcWait}">H:${st.hcWait}</span>` : ''}
            ${st.nmWait > 0 ? `<span class="lc-q-pill nm" data-jump-diff="nm" title="У черзі 25 Normal: ${st.nmWait}">N:${st.nmWait}</span>` : ''}
            ${st.totalRec > 0 ? `<span class="lc-rec-mini-pill" title="Видано (HC+NM): ${st.totalRec}">✓${st.totalRec}</span>` : ''}
            ${dryMax > 0 ? `<span class="lc-dry-pill" title="Сухих КД підряд без дропу: ${dryMax}">💀${dryMax}</span>` : ''}
          </span>
        </div>
      </div>
    `;

    if (meta.itemId) {
      attachTooltip(row, () => getItemTooltipHtml(meta.itemId));
    }

    row.querySelectorAll('[data-jump-diff]').forEach(pill => {
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetDiff = pill.dataset.jumpDiff;
        state.lcSelectedItemKey = item.key;
        state.lcAddItemKey = item.key;
        state.lcDifficulty = targetDiff;
        state.lcAddDiff = targetDiff;
        document.querySelectorAll('.lc-diff-btn').forEach(b => b.classList.toggle('active', b.dataset.lcDiff === targetDiff));
        renderLcItemsList();
        renderLcCenterQueue();
      });
    });

    row.addEventListener('click', () => {
      if (state.lcSelectedItemKey === item.key) {
        state.lcSelectedItemKey = 'ALL';
      } else {
        state.lcSelectedItemKey = item.key;
        state.lcAddItemKey = item.key;
        if (state.lcDifficulty === 'all') {
          if (st.nmWait > 0 && st.hcWait === 0) state.lcAddDiff = 'nm';
          else state.lcAddDiff = 'hc';
        } else {
          state.lcAddDiff = state.lcDifficulty;
        }
      }
      renderLcItemsList();
      renderLcCenterQueue();
    });
    listEl.appendChild(row);
  }
}

function getPlayerCachedSummary(name) {
  const k = String(name || '').toLowerCase();
  if (state.cachedPlayersMap[k]) return state.cachedPlayersMap[k];
  const fromGuild = state.guildData?.roster?.find(m => m.name.toLowerCase() === k);
  if (fromGuild) {
    return {
      name: fromGuild.name,
      class: fromGuild.class,
      classColor: fromGuild.classColor,
      classIcon: fromGuild.classIcon,
      gs: fromGuild.cachedGS || 0,
      spec: fromGuild.cachedSpec || '',
      equip: fromGuild.cachedEquip || [],
    };
  }
  return null;
}

/**
 * Checks whether a candidate already wears the exact item (cannot equip 2 in WotLK 3.3.5a),
 * already wears a superior Heroic version while queued for Normal, or wears Normal and is upgrading to Heroic.
 */
function getCandidateOwnershipStatus(item, diff, cached) {
  if (!item || !cached?.equip?.length) return { status: 'none', ownedIlvl: 0, ownedItemId: 0 };
  if (item.slotType === 'token' || item.raid === 'MARKS') {
    return { status: 'none', ownedIlvl: 0, ownedItemId: 0 };
  }

  const meta = getCouncilItemMeta(item, diff);
  const targetId = Number(meta.itemId || 0);
  const targetIlvl = Number(meta.ilvl || 0);
  const relatedSet = new Set((item.relatedIds || []).map(Number));
  if (targetId) relatedSet.add(targetId);

  const relevantSlots = item.slotType === 'weapon'
    ? ['mainhand', 'offhand', 'ranged']
    : ['trinket1', 'trinket2'];
  const matches = cached.equip.filter(
    eq => relevantSlots.includes(eq.slotKey) && relatedSet.has(Number(eq.itemId))
  );
  if (matches.length === 0) return { status: 'none', ownedIlvl: 0, ownedItemId: 0 };

  // Only Havoc's Call (1H non-unique axe) can be dual-wielded as 2 identical copies in WotLK 3.3.5a
  const canDualWieldExact = item.key === 'lk_havoc';
  const exactMatches = matches.filter(
    eq => (targetId && Number(eq.itemId) === targetId) || (targetIlvl && Number(eq.ilvl) === targetIlvl)
  );
  if ((!canDualWieldExact && exactMatches.length >= 1) || (canDualWieldExact && exactMatches.length >= 2)) {
    return {
      status: 'duplicate',
      ownedIlvl: Number(exactMatches[0].ilvl || targetIlvl),
      ownedItemId: Number(exactMatches[0].itemId || targetId),
    };
  }

  // Already has Heroic version while queued for Normal
  const higherMatch = matches.find(eq => targetIlvl && Number(eq.ilvl) > targetIlvl);
  if (diff === 'nm' && higherMatch) {
    return {
      status: 'has-better',
      ownedIlvl: Number(higherMatch.ilvl),
      ownedItemId: Number(higherMatch.itemId),
    };
  }

  // Has Normal version while queued for Heroic (valid upgrade)
  const lowerMatch = matches.find(eq => targetIlvl && Number(eq.ilvl) < targetIlvl);
  if (diff === 'hc' && lowerMatch) {
    return {
      status: 'upgrade',
      ownedIlvl: Number(lowerMatch.ilvl),
      ownedItemId: Number(lowerMatch.itemId),
    };
  }

  return { status: 'none', ownedIlvl: 0, ownedItemId: 0 };
}

async function moveCandidateToHeroicQueue(item, fromQKey, cand) {
  const hcKey = getCouncilQueueKey(item, 'hc');
  state.lcState.queues[hcKey] = state.lcState.queues[hcKey] || [];
  const existsInHc = state.lcState.queues[hcKey].some(
    x => x.name.toLowerCase() === cand.name.toLowerCase() && x.status !== 'received'
  );
  state.lcState.queues[fromQKey] = (state.lcState.queues[fromQKey] || []).filter(x => x.id !== cand.id);
  if (!existsInHc) {
    state.lcState.queues[hcKey].push({ ...cand, addedAt: Date.now() });
  }
  await persistLootCouncil();
  renderLootCouncilAll();
  showToast(
    existsInHc
      ? `${cand.name} прибрано з 25 NM (вже є в черзі 25 HC)`
      : `${cand.name} перенесено з 25 NM у чергу апгрейду 25 HC (${item.name})`,
    'success'
  );
}

function buildCandidateRowElement({ item, diff, qKey, cand, idx, queueLen }) {
  const meta = getCouncilItemMeta(item, diff);
  const cached = getPlayerCachedSummary(cand.name);
  const clsColor = cached?.classColor || cand.classColor || '#f1f5f9';
  const clsIcon = cached?.classIcon || cand.classIcon || 'https://cdn.warmane.com/wotlk/icons/medium/inv_misc_questionmark.jpg';
  const specTxt = cached?.spec || cand.spec || '';
  const gsTxt = cached?.gs ? `${cached.gs} GS` : '';
  const subBits = [specTxt, gsTxt].filter(Boolean).join(' • ');

  const ownership = getCandidateOwnershipStatus(item, diff, cached);
  const isDupBlocked = ownership.status === 'duplicate' || ownership.status === 'has-better';
  const relatedSet = new Set((item.relatedIds || []).map(Number));
  if (meta.itemId) relatedSet.add(Number(meta.itemId));

  const isToken = item.slotType === 'token' || item.raid === 'MARKS';
  const relevantSlots = isToken
    ? []
    : (item.slotType === 'weapon' ? ['mainhand', 'offhand', 'ranged'] : ['trinket1', 'trinket2']);
  const equippedRelevant = (cached?.equip || []).filter(eq => relevantSlots.includes(eq.slotKey));

  const isExpanded = state.lcExpandedCandId === cand.id;
  const hasMeta = Boolean((cand.note && cand.note.trim()) || cand.plannedDate);

  const row = document.createElement('div');
  row.className = `lc-cand-row ${idx === 0 && !isDupBlocked ? 'rank-1' : ''} ${isDupBlocked ? 'has-dup-warning' : ''}`;
  row.draggable = !isExpanded;

  const gearIconsHtml = equippedRelevant.length > 0
    ? `<div class="lc-gear-icons">${equippedRelevant.map((eq, ei) => {
        const eqId = Number(eq.itemId);
        const eqIlvl = Number(eq.ilvl || 0);
        const isRelated = relatedSet.has(eqId);
        let cls = '';
        let prefix = '';
        if (isRelated && isDupBlocked && (eqId === Number(meta.itemId) || eqIlvl >= Number(meta.ilvl || 0))) {
          cls = 'already-dup';
          prefix = '⚠';
        } else if (isRelated && ownership.status === 'upgrade') {
          cls = 'has-nm-upgrade';
          prefix = '↑';
        }
        return `
          <span class="lc-gear-ico-badge ${cls}" data-eq-idx="${ei}">
            ${eq.icon ? `<img src="${esc(eq.icon)}" alt="" />` : ''}
            <span>${prefix}${eq.ilvl || ''}</span>
          </span>
        `;
      }).join('')}</div>`
    : (!cached ? `<button type="button" class="lc-gear-scan-hint" title="Відкрити інспект, щоб підтягнути поточний шмот">🔍 Armory</button>` : '');

  const dupActionHtml = isDupBlocked
    ? `<span class="lc-dup-pill" title="У грі не можна носити 2 однакові предмети (${esc(item.name)})">${
        ownership.status === 'has-better' ? `Вже є ${ownership.ownedIlvl} HC` : `Вже є ${ownership.ownedIlvl}`
      }</span>${
        diff === 'nm' && ownership.status === 'duplicate'
          ? `<button type="button" class="btn btn-secondary btn-sm lc-move-hc-btn" title="Перенести в чергу апгрейду на 25 Heroic">→ 25 HC</button>`
          : ''
      }`
    : '';

  const previewHtml = (!isExpanded && hasMeta)
    ? `<div class="lc-row-meta-strip" title="Клікніть, щоб редагувати нотатку або дату">
         ${cand.plannedDate ? `<span class="lc-meta-date-pill">📅 ${esc(isoToUaDate(cand.plannedDate))}</span>` : ''}
         ${cand.note ? `<span class="lc-meta-note-preview">📝 ${esc(cand.note)}</span>` : ''}
       </div>`
    : '';

  const drawerHtml = isExpanded
    ? `<div class="lc-row-drawer">
         <div class="lc-row-drawer-top">
           <label class="lc-cand-date-wrap" title="Запланована дата рейду / видачі">
             <span>📅 План:</span>
             <input type="date" class="lc-cand-date" value="${esc(cand.plannedDate || '')}" />
           </label>
           <button type="button" class="btn btn-secondary btn-sm lc-drawer-done">Готово</button>
         </div>
         <textarea class="lc-note-textarea" rows="2" placeholder="Нотатка...">${esc(cand.note || '')}</textarea>
       </div>`
    : '';

  row.innerHTML = `
    <div class="lc-row-main">
      <span class="lc-drag-handle" title="Перетягнути у черзі">⋮⋮</span>
      <span class="lc-rank-badge">#${idx + 1}</span>
      <div class="lc-row-player-box" title="Відкрити інспект Armory">
        <img src="${esc(clsIcon)}" alt="" />
        <div class="lc-row-player-text">
          <span class="lc-row-player-name" style="color:${clsColor}">${esc(cand.name)}</span>
          ${subBits ? `<span class="lc-row-player-sub">${esc(subBits)}</span>` : ''}
        </div>
      </div>
      ${gearIconsHtml}
      ${dupActionHtml}
      <select class="lc-row-status">
        ${LC_CANDIDATE_STATUSES.map(st => `<option value="${st.value}" ${cand.status === st.value ? 'selected' : ''}>${st.label}</option>`).join('')}
      </select>
      <div class="lc-row-actions">
        <button type="button" class="btn btn-ghost btn-sm lc-act-ico lc-toggle-drawer ${hasMeta ? 'has-meta' : ''}" title="Нотатка та дата плану">✎</button>
        <button type="button" class="btn btn-ghost btn-sm lc-act-ico lc-up" ${idx === 0 ? 'disabled' : ''} title="Вище у черзі">↑</button>
        <button type="button" class="btn btn-ghost btn-sm lc-act-ico lc-down" ${idx === queueLen - 1 ? 'disabled' : ''} title="Нижче у черзі">↓</button>
        <button type="button" class="btn btn-ghost btn-sm lc-act-ico award-btn lc-award" title="${isDupBlocked ? 'Позначити отриманим і перенести в «Отримали» (предмет уже вдягнений на персонажі)' : 'Видати предмет гравцю'}">✓</button>
        <button type="button" class="btn btn-ghost btn-sm lc-act-ico lc-del" title="Прибрати з черги">✕</button>
      </div>
    </div>
    ${previewHtml}
    ${drawerHtml}
  `;

  row.querySelectorAll('.lc-gear-ico-badge').forEach((badgeEl) => {
    const eq = equippedRelevant[Number(badgeEl.dataset.eqIdx)];
    if (eq?.itemId) {
      attachTooltip(badgeEl, () => getItemTooltipHtml(eq.itemId));
    }
  });

  row.querySelector('.lc-move-hc-btn')?.addEventListener('click', () => {
    moveCandidateToHeroicQueue(item, qKey, cand);
  });

  const inspectFn = () => doInspect(cand.name, cand.realm || state.config.defaultRealm, false);
  row.querySelector('.lc-row-player-box').addEventListener('click', inspectFn);
  row.querySelector('.lc-gear-scan-hint')?.addEventListener('click', inspectFn);

  const toggleDrawer = () => {
    state.lcExpandedCandId = isExpanded ? null : cand.id;
    renderLcCenterQueue();
  };
  row.querySelector('.lc-toggle-drawer').addEventListener('click', toggleDrawer);
  row.querySelector('.lc-row-meta-strip')?.addEventListener('click', toggleDrawer);
  row.querySelector('.lc-drawer-done')?.addEventListener('click', () => {
    state.lcExpandedCandId = null;
    renderLcCenterQueue();
  });

  if (isExpanded) {
    const noteEl = row.querySelector('.lc-note-textarea');
    const autoResize = () => {
      noteEl.style.height = 'auto';
      noteEl.style.height = Math.max(46, noteEl.scrollHeight + 2) + 'px';
    };
    setTimeout(autoResize, 0);
    noteEl.addEventListener('input', autoResize);
    noteEl.addEventListener('change', async (e) => {
      cand.note = e.target.value.trim();
      await persistLootCouncil();
    });
    row.querySelector('.lc-cand-date')?.addEventListener('change', async (e) => {
      cand.plannedDate = e.target.value || '';
      await persistLootCouncil();
      renderLcCalendar();
      renderLcKillLog();
    });
  }

  row.addEventListener('dragstart', (e) => {
    if (e.target.closest('select, button, input, textarea')) {
      e.preventDefault();
      return;
    }
    state.lcDragIdx = idx;
    state.lcDragQueueKey = qKey;
    row.classList.add('dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', `${qKey}|${idx}`);
    }
  });
  row.addEventListener('dragend', () => {
    row.classList.remove('dragging');
    state.lcDragIdx = null;
    state.lcDragQueueKey = null;
    $('lcQueueList')?.querySelectorAll('.lc-cand-row.drag-over').forEach(el => el.classList.remove('drag-over'));
  });
  row.addEventListener('dragover', (e) => {
    if (state.lcDragQueueKey && state.lcDragQueueKey !== qKey) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    if (state.lcDragIdx !== null && state.lcDragIdx !== idx) {
      row.classList.add('drag-over');
    }
  });
  row.addEventListener('dragleave', (e) => {
    if (!row.contains(e.relatedTarget)) {
      row.classList.remove('drag-over');
    }
  });
  row.addEventListener('drop', async (e) => {
    e.preventDefault();
    row.classList.remove('drag-over');
    let fromIdx = state.lcDragIdx;
    let fromKey = state.lcDragQueueKey;
    if (fromIdx === null) {
      const raw = e.dataTransfer?.getData('text/plain') ?? '';
      const [kPart, iPart] = raw.split('|');
      fromKey = kPart;
      fromIdx = Number.parseInt(iPart, 10);
    }
    state.lcDragIdx = null;
    state.lcDragQueueKey = null;
    if (fromKey !== qKey || !Number.isInteger(fromIdx) || fromIdx < 0 || fromIdx === idx) return;
    moveCandidateInQueue(qKey, fromIdx, idx);
  });

  row.querySelector('.lc-row-status').addEventListener('change', async (e) => {
    cand.status = e.target.value;
    await persistLootCouncil();
  });
  row.querySelector('.lc-up').addEventListener('click', () => moveCandidateInQueue(qKey, idx, idx - 1));
  row.querySelector('.lc-down').addEventListener('click', () => moveCandidateInQueue(qKey, idx, idx + 1));
  row.querySelector('.lc-award').addEventListener('click', () => awardCandidateItem(item, cand, diff));
  row.querySelector('.lc-del').addEventListener('click', async () => {
    if (state.lcExpandedCandId === cand.id) state.lcExpandedCandId = null;
    state.lcState.queues[qKey] = (state.lcState.queues[qKey] || []).filter(x => x.id !== cand.id);
    await persistLootCouncil();
    renderLootCouncilAll();
  });

  return row;
}

function buildReceivedRowElement({ item, diff, recEntry }) {
  const cached = getPlayerCachedSummary(recEntry.name);
  const clsIcon = cached?.classIcon || recEntry.classIcon || 'https://cdn.warmane.com/wotlk/icons/medium/inv_misc_questionmark.jpg';
  const clsColor = cached?.classColor || recEntry.classColor || '#86efac';
  const subBits = [cached?.spec || recEntry.spec || '', cached?.gs ? `${cached.gs} GS` : ''].filter(Boolean).join(' • ');

  const recRow = document.createElement('div');
  recRow.className = 'lc-received-row';
  recRow.innerHTML = `
    <div class="lc-row-player-box" title="Відкрити інспект Armory">
      <img src="${esc(clsIcon)}" alt="" />
      <div class="lc-row-player-text">
        <span class="lc-row-player-name" style="color:${clsColor}">${esc(recEntry.name)}</span>
        ${subBits ? `<span class="lc-row-player-sub">${esc(subBits)}</span>` : ''}
      </div>
    </div>
    <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
      <span style="font-size:11.5px;color:#86efac;font-weight:700">✅ ${esc(recEntry.receivedAt || '')}</span>
      <button type="button" class="btn btn-secondary btn-sm" title="Повернути гравця назад у чергу">↩ У чергу</button>
    </div>
  `;
  recRow.querySelector('.lc-row-player-box').addEventListener('click', () => {
    doInspect(recEntry.name, recEntry.realm || state.config.defaultRealm, false);
  });
  recRow.querySelector('button').addEventListener('click', async () => {
    recEntry.status = 'waiting';
    delete recEntry.receivedAt;
    await persistLootCouncil();
    renderLootCouncilAll();
  });
  return recRow;
}

function buildItemGroupHeader(item, diff, count, dryStreak, hasAwardable, isReceivedTab) {
  const meta = getCouncilItemMeta(item, diff);
  const hdr = document.createElement('div');
  hdr.className = 'lc-group-header';
  hdr.innerHTML = `
    <div class="lc-group-id" title="Відкрити окрему чергу цього предмета">
      <img src="${esc(item.icon || 'https://cdn.warmane.com/wotlk/icons/medium/inv_misc_questionmark.jpg')}" alt="" />
      <span class="lc-group-name">${esc(item.name)}</span>
      <span class="lc-diff-pill ${meta.diffCls}">${esc(meta.ilvl)} ${esc(meta.shortDiff)}</span>
      ${item.boss ? `<span class="lc-group-boss">• ${esc(item.boss)}</span>` : ''}
      ${dryStreak > 0 ? `<span class="lc-dry-pill lc-dry-editable" title="Сухих КД підряд без дропу (клік −1)">💀${dryStreak}</span>` : ''}
    </div>
    <div class="lc-group-actions">
      ${!isReceivedTab ? `
        <button type="button" class="btn btn-ghost btn-sm lc-grp-btn lc-grp-add" title="Додати гравця саме в цю чергу">+ Гравець</button>
        <button type="button" class="btn btn-ghost btn-sm lc-grp-btn lc-grp-award" ${!hasAwardable ? 'disabled' : ''} title="Видати першому доступному кандидату">💎 #1</button>
        <button type="button" class="btn btn-ghost btn-sm lc-grp-btn lc-grp-dry" title="Позначити сухе КД (не впало)">💀</button>
      ` : `<span class="lc-group-cnt">${count}</span>`}
    </div>
  `;

  const idEl = hdr.querySelector('.lc-group-id');
  if (meta.itemId) {
    attachTooltip(idEl, () => getItemTooltipHtml(meta.itemId));
  }
  hdr.querySelector('.lc-dry-editable')?.addEventListener('click', (e) => {
    e.stopPropagation();
    setCouncilDryStreak(item, diff, dryStreak - 1);
  });
  idEl.addEventListener('click', () => {
    state.lcSelectedItemKey = item.key;
    state.lcAddItemKey = item.key;
    state.lcAddDiff = diff;
    if (state.lcDifficulty !== 'all') state.lcDifficulty = diff;
    document.querySelectorAll('.lc-diff-btn').forEach(b => b.classList.toggle('active', b.dataset.lcDiff === state.lcDifficulty));
    renderLcItemsList();
    renderLcCenterQueue();
  });

  hdr.querySelector('.lc-grp-add')?.addEventListener('click', () => {
    state.lcAddItemKey = item.key;
    state.lcAddDiff = diff;
    syncAddTargetBarVisibility();
    $('lcPlayerInput')?.focus();
  });
  hdr.querySelector('.lc-grp-award')?.addEventListener('click', () => recordBossOutcome(item, 'dropped', diff));
  hdr.querySelector('.lc-grp-dry')?.addEventListener('click', () => recordBossOutcome(item, 'dry', diff));

  return hdr;
}

function renderLcCenterQueue() {
  updateCouncilGuildBtnLabel();
  syncAddTargetBarVisibility();

  const qEl = $('lcQueueList');
  const recEl = $('lcReceivedList');
  const hero = $('lcItemHero');
  const showRec = state.lcQueueSubTab === 'received';
  qEl.classList.toggle('hidden', showRec);
  recEl.classList.toggle('hidden', !showRec);
  $('lcSubTabQueue')?.classList.toggle('active', !showRec);
  $('lcSubTabReceived')?.classList.toggle('active', showRec);

  // =========================================================================
  // MODE 1: UNIFIED MASTER BOARD — GROUPED BY ITEM (zero truncation, zero dupes!)
  // =========================================================================
  if (state.lcSelectedItemKey === 'ALL') {
    const items = getAllCouncilItems().filter(
      it => state.lcRaidFilter === 'ALL' || it.raid === state.lcRaidFilter
    );
    const diffsToInclude = state.lcDifficulty === 'hc'
      ? ['hc']
      : (state.lcDifficulty === 'nm' ? ['nm'] : ['hc', 'nm']);

    const searchQ = (state.lcMasterSearch || '').trim().toLowerCase();
    const statusF = state.lcMasterStatus || '';

    const activeGroups = [];
    const receivedGroups = [];
    let totalActiveCount = 0;
    let totalReceivedCount = 0;

    for (const it of items) {
      migrateLegacyCouncilQueue(it.key);
      for (const diff of diffsToInclude) {
        const qKey = `${it.key}_${diff}`;
        const allEntries = state.lcState.queues[qKey] || [];
        const actList = allEntries.filter(e => e.status !== 'received');
        const recList = allEntries.filter(e => e.status === 'received');
        const dryStreak = state.lcState.dryStreaks?.[qKey] || 0;

        const filteredAct = [];
        actList.forEach((cand, idx) => {
          if (statusF && cand.status !== statusF) return;
          if (searchQ) {
            const cached = getPlayerCachedSummary(cand.name);
            const hay = `${cand.name} ${cached?.class || cand.class || ''} ${cached?.spec || cand.spec || ''} ${it.name} ${it.boss || ''} ${it.raid || ''} ${cand.note || ''}`.toLowerCase();
            if (!hay.includes(searchQ)) return;
          }
          filteredAct.push({ cand, idx });
        });
        if (filteredAct.length > 0) {
          totalActiveCount += filteredAct.length;
          activeGroups.push({ item: it, diff, qKey, dryStreak, queueLen: actList.length, rows: filteredAct });
        }

        const filteredRec = recList.filter(recEntry => {
          if (!searchQ) return true;
          const hay = `${recEntry.name} ${it.name} ${it.boss || ''} ${recEntry.receivedAt || ''}`.toLowerCase();
          return hay.includes(searchQ);
        });
        if (filteredRec.length > 0) {
          totalReceivedCount += filteredRec.length;
          receivedGroups.push({ item: it, diff, qKey, dryStreak, rows: filteredRec });
        }
      }
    }

    const wasSearchFocused = document.activeElement?.id === 'lcMasterSearchInput';
    const selStart = document.activeElement?.selectionStart ?? null;

    hero.classList.add('lc-hero-compact');
    hero.innerHTML = `
      <div class="lc-master-filter-row">
        <input id="lcMasterSearchInput" type="text" placeholder="🔍 Пошук за ніком, спеком, предметом або босом..." value="${esc(state.lcMasterSearch)}" autocomplete="off" />
        <select id="lcMasterStatusFilter" class="lc-master-status-sel">
          <option value="" ${!state.lcMasterStatus ? 'selected' : ''}>Усі статуси</option>
          ${LC_CANDIDATE_STATUSES.map(s => `<option value="${s.value}" ${state.lcMasterStatus === s.value ? 'selected' : ''}>${s.label}</option>`).join('')}
        </select>
        ${(state.lcMasterSearch || state.lcMasterStatus) ? `<button id="lcMasterClearFilterBtn" type="button" class="btn btn-ghost btn-sm">Скинути</button>` : ''}
      </div>
    `;

    const sInput = $('lcMasterSearchInput');
    if (sInput) {
      if (wasSearchFocused) {
        sInput.focus();
        if (selStart !== null) sInput.setSelectionRange(selStart, selStart);
      }
      sInput.addEventListener('input', (e) => {
        state.lcMasterSearch = e.target.value;
        renderLcCenterQueue();
      });
    }
    $('lcMasterStatusFilter')?.addEventListener('change', (e) => {
      state.lcMasterStatus = e.target.value;
      renderLcCenterQueue();
    });
    $('lcMasterClearFilterBtn')?.addEventListener('click', () => {
      state.lcMasterSearch = '';
      state.lcMasterStatus = '';
      renderLcCenterQueue();
    });

    if ($('lcSubTabQueueCnt')) $('lcSubTabQueueCnt').textContent = String(totalActiveCount);
    if ($('lcSubTabReceivedCnt')) $('lcSubTabReceivedCnt').textContent = String(totalReceivedCount);
    if ($('lcQueueCountBadge')) {
      const grpCnt = showRec ? receivedGroups.length : activeGroups.length;
      $('lcQueueCountBadge').textContent = grpCnt > 0 ? `Предметів: ${grpCnt}` : '';
    }

    qEl.innerHTML = '';
    if (activeGroups.length === 0) {
      qEl.innerHTML = `<div class="table-empty" style="padding:24px 14px">${
        (state.lcMasterSearch || state.lcMasterStatus)
          ? 'Нічого не знайдено за поточним фільтром.'
          : 'Активних призначень ще немає. Оберіть предмет і гравця вище та натисніть «+ У чергу».'
      }</div>`;
    } else {
      for (const grp of activeGroups) {
        const box = document.createElement('div');
        box.className = 'lc-item-group';
        const hasAwardable = grp.rows.some(r => {
          const ow = getCandidateOwnershipStatus(grp.item, grp.diff, getPlayerCachedSummary(r.cand.name));
          return ow.status !== 'duplicate' && ow.status !== 'has-better';
        });
        box.appendChild(buildItemGroupHeader(grp.item, grp.diff, grp.rows.length, grp.dryStreak, hasAwardable, false));
        const body = document.createElement('div');
        body.className = 'lc-group-rows';
        for (const r of grp.rows) {
          body.appendChild(buildCandidateRowElement({
            item: grp.item,
            diff: grp.diff,
            qKey: grp.qKey,
            cand: r.cand,
            idx: r.idx,
            queueLen: grp.queueLen,
          }));
        }
        box.appendChild(body);
        qEl.appendChild(box);
      }
    }

    recEl.innerHTML = '';
    if (receivedGroups.length === 0) {
      recEl.innerHTML = `<div class="table-empty" style="padding:24px 14px">Виданих предметів за цим фільтром ще немає.</div>`;
    } else {
      for (const grp of receivedGroups) {
        const box = document.createElement('div');
        box.className = 'lc-item-group';
        box.appendChild(buildItemGroupHeader(grp.item, grp.diff, grp.rows.length, 0, false, true));
        const body = document.createElement('div');
        body.className = 'lc-group-rows';
        for (const recEntry of grp.rows) {
          body.appendChild(buildReceivedRowElement({
            item: grp.item,
            diff: grp.diff,
            qKey: grp.qKey,
            recEntry,
          }));
        }
        box.appendChild(body);
        recEl.appendChild(box);
      }
    }
    return;
  }

  // =========================================================================
  // MODE 2: SINGLE FOCUSED ITEM VIEW (with side-by-side HC & NM counts!)
  // =========================================================================
  hero.classList.remove('lc-hero-compact');
  const item = getSelectedCouncilItem();
  if (!item) {
    state.lcSelectedItemKey = 'ALL';
    renderLcCenterQueue();
    return;
  }

  const itemDiff = state.lcDifficulty === 'nm' ? 'nm' : (state.lcDifficulty === 'hc' ? 'hc' : (state.lcAddDiff || 'hc'));
  const qKey = getCouncilQueueKey(item, itemDiff);
  const meta = getCouncilItemMeta(item, itemDiff);
  const st = getItemQueueStats(item);
  const hcMeta = getCouncilItemMeta(item, 'hc');
  const nmMeta = getCouncilItemMeta(item, 'nm');

  const allEntries = state.lcState.queues[qKey] || [];
  const activeQueue = allEntries.filter(e => e.status !== 'received');
  const receivedList = allEntries.filter(e => e.status === 'received');
  const dryStreak = state.lcState.dryStreaks?.[qKey] || 0;
  const lastDropLog = (state.lcState.killLog || []).find(l => l.itemKey === qKey && l.outcome === 'dropped');
  const lastRec = !lastDropLog && receivedList.length > 0 ? receivedList[receivedList.length - 1] : null;
  const lastDropText = lastDropLog
    ? `${lastDropLog.date} (${lastDropLog.winner})`
    : (lastRec ? `${lastRec.receivedAt || '—'} (${lastRec.name})` : 'ще не падав');

  const firstEligible = activeQueue.find(c => {
    const ow = getCandidateOwnershipStatus(item, itemDiff, getPlayerCachedSummary(c.name));
    return ow.status !== 'duplicate' && ow.status !== 'has-better';
  });

  hero.innerHTML = `
    <div class="lc-hero-top">
      <div class="lc-hero-id">
        <img id="lcHeroItemIcon" src="${esc(item.icon || 'https://cdn.warmane.com/wotlk/icons/medium/inv_misc_questionmark.jpg')}" alt="" />
        <div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <h2>${esc(item.name)}</h2>
            <div class="lc-hero-diff-pills">
              <button type="button" class="lc-hero-diff-btn hc ${itemDiff === 'hc' ? 'active' : ''}" data-item-diff="hc" title="Черга 25 Heroic">
                25 HC • ${esc(hcMeta.ilvl)} <span class="lc-hd-cnt">${st.hcWait}</span>
              </button>
              <button type="button" class="lc-hero-diff-btn nm ${itemDiff === 'nm' ? 'active' : ''}" data-item-diff="nm" title="Черга 25 Normal">
                25 NM • ${esc(nmMeta.ilvl)} <span class="lc-hd-cnt">${st.nmWait}</span>
              </button>
            </div>
          </div>
          <div class="lc-hero-meta">${esc(item.metaSub || item.boss || '')}</div>
        </div>
      </div>
      <div class="lc-hero-actions">
        <button id="lcBackToAllBtn" class="btn btn-ghost btn-sm" type="button" title="До загального списку">← Усі</button>
        <button id="lcDropAwardBtn" class="btn btn-gold btn-sm" ${!firstEligible ? 'disabled' : ''} title="Зафіксувати випадіння предмета і видати першому кандидату">💎 Видати #1</button>
        <button id="lcDryKillBtn" class="btn btn-secondary btn-sm" title="Позначити сухе КД (не впало)">💀 Не впало</button>
      </div>
    </div>
    <div class="lc-hero-facts">
      <span class="lc-fact-item">У черзі: <strong>${activeQueue.length}</strong></span>
      <span class="lc-fact-item">Видано: <strong style="color:#4ade80">${receivedList.length}</strong></span>
      <span class="lc-fact-item">Останній дроп: <strong>${esc(lastDropText)}</strong></span>
      <span class="lc-fact-item dry-ctrl" title="Лічильник сухих КД підряд (коли бос убитий, але предмет не випав)">
        💀 Сухих КД:
        <button id="lcDryDecBtn" type="button" class="lc-tiny-step-btn" ${dryStreak <= 0 ? 'disabled' : ''} title="Зменшити на 1">−</button>
        <strong class="${dryStreak > 0 ? 'has-dry' : ''}">${dryStreak}</strong>
        <button id="lcDryIncBtn" type="button" class="lc-tiny-step-btn" title="Додати 1 сухе КД">+</button>
        ${dryStreak > 0 ? `<button id="lcDryResetBtn" type="button" class="lc-tiny-step-btn reset" title="Скинути лічильник на 0">✕</button>` : ''}
      </span>
    </div>
  `;

  if (meta.itemId && $('lcHeroItemIcon')) {
    attachTooltip($('lcHeroItemIcon'), () => getItemTooltipHtml(meta.itemId));
  }

  $('lcDryDecBtn')?.addEventListener('click', () => setCouncilDryStreak(item, itemDiff, dryStreak - 1));
  $('lcDryIncBtn')?.addEventListener('click', () => setCouncilDryStreak(item, itemDiff, dryStreak + 1));
  $('lcDryResetBtn')?.addEventListener('click', () => setCouncilDryStreak(item, itemDiff, 0));

  hero.querySelectorAll('[data-item-diff]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextDiff = btn.dataset.itemDiff;
      state.lcAddDiff = nextDiff;
      if (state.lcDifficulty !== 'all') {
        state.lcDifficulty = nextDiff;
        document.querySelectorAll('.lc-diff-btn').forEach(b => b.classList.toggle('active', b.dataset.lcDiff === nextDiff));
      }
      renderLcItemsList();
      renderLcCenterQueue();
    });
  });

  $('lcBackToAllBtn')?.addEventListener('click', () => {
    state.lcSelectedItemKey = 'ALL';
    renderLcItemsList();
    renderLcCenterQueue();
  });
  $('lcDropAwardBtn')?.addEventListener('click', () => recordBossOutcome(item, 'dropped', itemDiff));
  $('lcDryKillBtn')?.addEventListener('click', () => recordBossOutcome(item, 'dry', itemDiff));

  if ($('lcSubTabQueueCnt')) $('lcSubTabQueueCnt').textContent = String(activeQueue.length);
  if ($('lcSubTabReceivedCnt')) $('lcSubTabReceivedCnt').textContent = String(receivedList.length);
  if ($('lcQueueCountBadge')) $('lcQueueCountBadge').textContent = `${meta.diffTag} • iLvl ${meta.ilvl}`;

  qEl.innerHTML = '';
  if (activeQueue.length === 0) {
    const otherDiff = itemDiff === 'hc' ? 'nm' : 'hc';
    const otherCnt = itemDiff === 'hc' ? st.nmWait : st.hcWait;
    const otherHint = otherCnt > 0
      ? ` <span style="color:var(--gold)">(У черзі ${otherDiff === 'hc' ? '25 Heroic' : '25 Normal'} є ${otherCnt} чол.)</span>`
      : '';
    qEl.innerHTML = `<div class="table-empty" style="padding:24px 14px">Черга (${esc(meta.diffTag)}) порожня.${otherHint}</div>`;
  } else {
    activeQueue.forEach((cand, idx) => {
      qEl.appendChild(buildCandidateRowElement({
        item,
        diff: itemDiff,
        qKey,
        cand,
        idx,
        queueLen: activeQueue.length,
      }));
    });
  }

  recEl.innerHTML = '';
  if (receivedList.length === 0) {
    recEl.innerHTML = `<div class="table-empty" style="padding:24px 14px">Цей предмет (${esc(meta.diffTag)}) ще нікому не видавався.</div>`;
  } else {
    for (const r of receivedList) {
      recEl.appendChild(buildReceivedRowElement({
        item,
        diff: itemDiff,
        qKey,
        recEntry: r,
      }));
    }
  }
}

async function moveCandidateInQueue(itemKey, fromActiveIdx, toActiveIdx) {
  const all = state.lcState.queues[itemKey] || [];
  const active = all.filter(e => e.status !== 'received');
  const received = all.filter(e => e.status === 'received');
  if (toActiveIdx < 0 || toActiveIdx >= active.length) return;
  const [moved] = active.splice(fromActiveIdx, 1);
  active.splice(toActiveIdx, 0, moved);
  state.lcState.queues[itemKey] = [...active, ...received];
  await persistLootCouncil();
  renderLcCenterQueue();
}

function toIsoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isoToUaDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

function uaDateToIso(ua) {
  if (!ua) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(ua)) return ua;
  const m = String(ua).match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
}

function getSelectedDateIso() {
  if (state.lcSelectedDate && /^\d{4}-\d{2}-\d{2}$/.test(state.lcSelectedDate)) {
    return state.lcSelectedDate;
  }
  const iso = toIsoDate(new Date());
  state.lcSelectedDate = iso;
  return iso;
}

function getSelectedDateStr() {
  return isoToUaDate(getSelectedDateIso());
}

function collectCalendarDateStats() {
  const map = new Map();
  const ensure = (iso) => {
    if (!iso) return null;
    if (!map.has(iso)) map.set(iso, { plans: 0, drops: 0, drys: 0 });
    return map.get(iso);
  };

  for (const ev of state.lcState.plannedEvents || []) {
    const slot = ensure(ev.date);
    if (slot) slot.plans++;
  }
  for (const list of Object.values(state.lcState.queues || {})) {
    if (!Array.isArray(list)) continue;
    for (const c of list) {
      if (c.status !== 'received' && c.plannedDate) {
        const slot = ensure(c.plannedDate);
        if (slot) slot.plans++;
      }
    }
  }
  for (const log of state.lcState.killLog || []) {
    const iso = log.isoDate || uaDateToIso(log.date);
    const slot = ensure(iso);
    if (!slot) continue;
    if (log.outcome === 'dropped') slot.drops++;
    else slot.drys++;
  }
  return map;
}

function renderLcCalendar() {
  const grid = $('lcCalGrid');
  const monthLbl = $('lcCalMonthLabel');
  if (!grid || !monthLbl) return;

  const year = state.lcCalYear;
  const month = state.lcCalMonth;
  monthLbl.textContent = `${UA_MONTH_NAMES[month]} ${year}`;

  const selectedIso = getSelectedDateIso();
  const todayIso = toIsoDate(new Date());
  if ($('lcCalSelectedDateLbl')) {
    $('lcCalSelectedDateLbl').textContent = isoToUaDate(selectedIso);
  }
  $('lcCalModeDay')?.classList.toggle('active', state.lcCalFilterMode === 'day');
  $('lcCalModeAll')?.classList.toggle('active', state.lcCalFilterMode === 'all');

  const statsMap = collectCalendarDateStats();
  const firstDay = new Date(year, month, 1);
  const startDow = (firstDay.getDay() + 6) % 7; // Monday = 0 ... Sunday = 6
  const startDate = new Date(year, month, 1 - startDow);

  grid.innerHTML = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    const iso = toIsoDate(d);
    const inMonth = d.getMonth() === month;
    const st = statsMap.get(iso);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `lc-cal-day${inMonth ? '' : ' other-month'}${iso === todayIso ? ' is-today' : ''}${iso === selectedIso ? ' selected' : ''}`;
    const dots = [];
    if (st?.plans) dots.push('<span class="lc-cal-dot plan" title="Заплановано рейд/кандидата"></span>');
    if (st?.drops) dots.push('<span class="lc-cal-dot drop" title="Був дроп і видача"></span>');
    if (st?.drys) dots.push('<span class="lc-cal-dot dry" title="Сухе КД (не впало)"></span>');

    btn.innerHTML = `<span>${d.getDate()}</span><span class="lc-cal-dots">${dots.join('')}</span>`;
    btn.addEventListener('click', () => {
      state.lcSelectedDate = iso;
      state.lcCalYear = d.getFullYear();
      state.lcCalMonth = d.getMonth();
      renderLcCalendar();
      renderLcKillLog();
    });
    grid.appendChild(btn);
  }
}

async function awardCandidateItem(item, cand, explicitDiff) {
  const qKey = getCouncilQueueKey(item, explicitDiff);
  const meta = getCouncilItemMeta(item, explicitDiff);
  const isoDate = getSelectedDateIso();
  const dateStr = isoToUaDate(isoDate);
  cand.status = 'received';
  cand.receivedAt = dateStr;
  state.lcState.dryStreaks = state.lcState.dryStreaks || {};
  state.lcState.dryStreaks[qKey] = 0;
  state.lcState.killLog = state.lcState.killLog || [];
  state.lcState.killLog.unshift({
    id: `kl-${Date.now()}`,
    date: dateStr,
    isoDate,
    raid: item.raid,
    itemKey: qKey,
    itemName: `${item.name} (${meta.diffTag})`,
    outcome: 'dropped',
    winner: cand.name,
  });
  await persistLootCouncil();
  renderLootCouncilAll();
  showToast(`💎 Видано «${item.name} (${meta.diffTag})» гравцю ${cand.name}!`, 'success');
}

async function recordBossOutcome(item, outcome, explicitDiff) {
  const qKey = getCouncilQueueKey(item, explicitDiff);
  const meta = getCouncilItemMeta(item, explicitDiff);
  const diff = meta.diff;
  const all = state.lcState.queues[qKey] || [];
  const active = all.filter(e => e.status !== 'received');
  if (outcome === 'dropped') {
    if (active.length === 0) {
      showToast(`У черзі на «${item.name} (${meta.diffTag})» немає активних кандидатів`, 'error', 3600);
      return;
    }
    const eligible = active.find(c => {
      const ow = getCandidateOwnershipStatus(item, diff, getPlayerCachedSummary(c.name));
      return ow.status !== 'duplicate' && ow.status !== 'has-better';
    }) || active[0];
    await awardCandidateItem(item, eligible, diff);
    return;
  }

  const isoDate = getSelectedDateIso();
  const dateStr = isoToUaDate(isoDate);
  state.lcState.dryStreaks = state.lcState.dryStreaks || {};
  state.lcState.dryStreaks[qKey] = (state.lcState.dryStreaks[qKey] || 0) + 1;
  state.lcState.killLog = state.lcState.killLog || [];
  state.lcState.killLog.unshift({
    id: `kl-${Date.now()}`,
    date: dateStr,
    isoDate,
    raid: item.raid,
    itemKey: qKey,
    itemName: `${item.name} (${meta.diffTag})`,
    outcome: 'dry',
    winner: '',
  });
  await persistLootCouncil();
  renderLootCouncilAll();
  showToast(`💀 Записано сухе КД для «${item.name} (${meta.diffTag})» (серія: ${state.lcState.dryStreaks[qKey]})`, 'info');
}

async function addCandidateToSelectedCouncil(playerObj, status = 'waiting', note = '') {
  const all = getAllCouncilItems();
  const isUnified = state.lcSelectedItemKey === 'ALL';
  const targetKey = isUnified ? (state.lcAddItemKey || all[0]?.key) : state.lcSelectedItemKey;
  const item = all.find(i => i.key === targetKey) || all[0];
  if (!item || !playerObj?.name) return;

  const targetDiff = isUnified
    ? (state.lcAddDiff || 'hc')
    : (state.lcDifficulty === 'nm' ? 'nm' : (state.lcDifficulty === 'hc' ? 'hc' : (state.lcAddDiff || 'hc')));

  const qKey = getCouncilQueueKey(item, targetDiff);
  const meta = getCouncilItemMeta(item, targetDiff);
  const cached = getPlayerCachedSummary(playerObj.name);

  // Warn if player already wears this item, but allow adding so RL can log post-factum drops (click ✓ -> «Отримали»)
  const ownership = getCandidateOwnershipStatus(item, targetDiff, cached);
  let dupWarnMsg = '';
  if (ownership.status === 'duplicate') {
    dupWarnMsg = `ℹ ${playerObj.name} вже носить «${item.name}» (${ownership.ownedIlvl} ${meta.shortDiff}) — додано в чергу (можна одразу натиснути ✓ для запису в «Отримали»).`;
  } else if (ownership.status === 'has-better') {
    dupWarnMsg = `ℹ ${playerObj.name} вже носить «${item.name}» (${ownership.ownedIlvl} HC) — додано в чергу (можна одразу натиснути ✓ для запису в «Отримали»).`;
  }

  state.lcState.queues[qKey] = state.lcState.queues[qKey] || [];
  const exists = state.lcState.queues[qKey].find(
    x => x.name.toLowerCase() === playerObj.name.toLowerCase() && x.status !== 'received'
  );
  if (exists) {
    showToast(`${playerObj.name} вже є в активній черзі на ${item.name} (${meta.diffTag})`, 'info');
    return;
  }

  state.lcState.queues[qKey].push({
    id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: playerObj.name,
    realm: playerObj.realm || $('realmSelect').value || state.config.defaultRealm || 'Lordaeron',
    class: playerObj.class || cached?.class || '',
    classColor: playerObj.classColor || cached?.classColor || '#f1f5f9',
    classIcon: playerObj.classIcon || cached?.classIcon || '',
    spec: playerObj.spec || cached?.spec || '',
    status,
    note,
    addedAt: Date.now(),
  });

  await persistLootCouncil();
  renderLootCouncilAll();
  if (dupWarnMsg) {
    showToast(dupWarnMsg, 'info', 4800);
  } else {
    showToast(`${playerObj.name} додано в чергу на «${item.name} (${meta.diffTag})»`, 'success');
  }
}

function quickAddPlayerToCouncil(rosterMember, realm) {
  switchTab('council');
  const pObj = {
    name: rosterMember.name,
    realm,
    class: rosterMember.class,
    classColor: rosterMember.classColor,
    classIcon: rosterMember.classIcon,
    spec: rosterMember.cachedSpec || '',
  };
  if (state.lcSelectedItemKey === 'ALL') {
    renderLootCouncilAll();
    $('lcPlayerInput').value = pObj.name;
    $('lcPlayerInput').dataset.selectedPlayer = JSON.stringify(pObj);
    $('lcAddTargetItemSelect')?.focus();
    showToast(`Обрано ${pObj.name} — виберіть предмет призначення та натисніть «+ У чергу»`, 'info', 3500);
    return;
  }
  addCandidateToSelectedCouncil(pObj);
}

function renderLcKillLog() {
  const el = $('lcKillLogList');
  if (!el) return;

  const selectedIso = getSelectedDateIso();
  const isDayMode = state.lcCalFilterMode === 'day';

  const plannedRaids = (state.lcState.plannedEvents || []).filter(
    ev => !isDayMode || ev.date === selectedIso
  );

  // Collect candidates with plannedDate across all queues
  const allItems = getAllCouncilItems();
  const plannedCands = [];
  for (const [qKey, entries] of Object.entries(state.lcState.queues || {})) {
    if (!Array.isArray(entries)) continue;
    const isNm = qKey.endsWith('_nm');
    const baseKey = qKey.replace(/_(hc|nm)$/, '');
    const item = allItems.find(it => it.key === baseKey);
    const diffTag = isNm ? '25 Normal' : '25 Heroic';
    for (const c of entries) {
      if (c.status === 'received' || !c.plannedDate) continue;
      if (isDayMode && c.plannedDate !== selectedIso) continue;
      plannedCands.push({
        cand: c,
        itemKey: baseKey,
        diff: isNm ? 'nm' : 'hc',
        itemName: item ? `${item.name} (${diffTag})` : qKey,
      });
    }
  }

  const logs = (state.lcState.killLog || []).filter(log => {
    if (!isDayMode) return true;
    const iso = log.isoDate || uaDateToIso(log.date);
    return iso === selectedIso;
  });

  if (plannedRaids.length === 0 && plannedCands.length === 0 && logs.length === 0) {
    el.innerHTML = `<div class="muted" style="margin:0;font-size:11.5px">${isDayMode
      ? `На ${esc(isoToUaDate(selectedIso))} подій ще немає. Натисніть «+ Рейд», щоб запланувати рейд, або позначте дроп чи сухе КД.`
      : 'Тут відображаються заплановані рейди, гравці та історія КД за датами.'}</div>`;
    return;
  }

  el.innerHTML = '';

  // 1. Planned Raids
  for (const ev of plannedRaids) {
    const row = document.createElement('div');
    row.className = 'lc-log-row planned';
    row.innerHTML = `
      <div style="min-width:0">
        <span style="color:var(--frost);font-size:10.5px;font-weight:700">🗓 ${esc(isoToUaDate(ev.date))}${ev.time ? ' • ' + esc(ev.time) : ''}</span>
        <div><strong>${esc(ev.raid)}</strong>${ev.note ? ` <span class="muted" style="margin:0">— ${esc(ev.note)}</span>` : ''}</div>
      </div>
      <button class="btn btn-ghost btn-sm" title="Видалити подію">✕</button>
    `;
    row.querySelector('button').addEventListener('click', async () => {
      state.lcState.plannedEvents = (state.lcState.plannedEvents || []).filter(x => x.id !== ev.id);
      await persistLootCouncil();
      renderLcCalendar();
      renderLcKillLog();
    });
    el.appendChild(row);
  }

  // 2. Planned Candidates on this date
  for (const pc of plannedCands) {
    const row = document.createElement('div');
    row.className = 'lc-log-row cand-plan';
    row.style.cursor = 'pointer';
    row.innerHTML = `
      <div style="min-width:0">
        <span style="color:var(--gold);font-size:10.5px;font-weight:700">🎯 ${esc(isoToUaDate(pc.cand.plannedDate))} • План черги</span>
        <div><strong style="color:${pc.cand.classColor || '#fff'}">${esc(pc.cand.name)}</strong> → ${esc(pc.itemName)}</div>
      </div>
    `;
    row.addEventListener('click', () => {
      state.lcSelectedItemKey = pc.itemKey;
      state.lcAddItemKey = pc.itemKey;
      state.lcDifficulty = pc.diff;
      state.lcAddDiff = pc.diff;
      document.querySelectorAll('.lc-diff-btn').forEach(b => b.classList.toggle('active', b.dataset.lcDiff === pc.diff));
      renderLcItemsList();
      renderLcCenterQueue();
    });
    el.appendChild(row);
  }

  // 3. Kill Log (Dropped / Dry)
  for (const log of logs.slice(0, 40)) {
    const row = document.createElement('div');
    row.className = `lc-log-row ${log.outcome}`;
    row.innerHTML = `
      <div style="min-width:0">
        <span style="color:var(--text-muted);font-size:10.5px">${esc(log.date)}</span> •
        <strong>${esc(log.itemName)}</strong>
        <div>${log.outcome === 'dropped'
          ? `<span style="color:#4ade80">💎 Видано → <strong>${esc(log.winner)}</strong></span>`
          : `<span style="color:#94a3b8">💀 Вбили — не впало</span>`}
        </div>
      </div>
      <button class="btn btn-ghost btn-sm" title="Видалити запис">✕</button>
    `;
    row.querySelector('button').addEventListener('click', async () => {
      state.lcState.killLog = state.lcState.killLog.filter(x => x.id !== log.id);
      if (log.outcome === 'dry' && log.itemKey && state.lcState.dryStreaks?.[log.itemKey] > 0) {
        const nextVal = state.lcState.dryStreaks[log.itemKey] - 1;
        if (nextVal <= 0) delete state.lcState.dryStreaks[log.itemKey];
        else state.lcState.dryStreaks[log.itemKey] = nextVal;
      }
      await persistLootCouncil();
      renderLootCouncilAll();
    });
    el.appendChild(row);
  }
}

function renderLcTodos() {
  const el = $('lcTodoList');
  if (!el) return;
  const list = state.lcState.todos || [];
  if (list.length === 0) {
    el.innerHTML = '<div class="muted" style="margin:0;font-size:11.5px">Немає активних нотаток офіцерів.</div>';
    return;
  }

  el.innerHTML = '';
  list.forEach((td, idx) => {
    const row = document.createElement('div');
    row.className = `lc-todo-row ${td.done ? 'done' : ''}`;
    row.innerHTML = `
      <label style="display:flex;align-items:center;gap:7px;cursor:pointer;flex:1;min-width:0">
        <input type="checkbox" ${td.done ? 'checked' : ''} />
        <span style="word-break:break-word">${esc(td.text)}</span>
      </label>
      <div style="display:flex;gap:3px;flex-shrink:0">
        ${idx > 0 ? '<button class="btn btn-ghost btn-sm td-up" title="Підняти">↑</button>' : ''}
        <button class="btn btn-ghost btn-sm td-del" title="Видалити">✕</button>
      </div>
    `;
    row.querySelector('input').addEventListener('change', async (e) => {
      td.done = e.target.checked;
      await persistLootCouncil();
      renderLcTodos();
    });
    row.querySelector('.td-up')?.addEventListener('click', async () => {
      const [m] = state.lcState.todos.splice(idx, 1);
      state.lcState.todos.splice(idx - 1, 0, m);
      await persistLootCouncil();
      renderLcTodos();
    });
    row.querySelector('.td-del').addEventListener('click', async () => {
      state.lcState.todos = state.lcState.todos.filter(x => x.id !== td.id);
      await persistLootCouncil();
      renderLcTodos();
    });
    el.appendChild(row);
  });
}

// =============================================================================
// TRIGRAM AUTOCOMPLETE BINDINGS (Header Character, Guild Switcher, Loot Council)
// =============================================================================

function wireTrigramDropdown(inputEl, dropdownEl, fetchSuggestionsFn, onSelectFn, { allowEmpty = false } = {}) {
  if (!inputEl || !dropdownEl) return;

  const runUpdate = async () => {
    const q = inputEl.value.trim();
    if (!q && !allowEmpty) {
      dropdownEl.classList.add('hidden');
      return;
    }
    const items = await fetchSuggestionsFn(q);
    if (!items || items.length === 0) {
      dropdownEl.classList.add('hidden');
      return;
    }
    dropdownEl.innerHTML = '';
    for (const item of items) {
      const div = document.createElement('div');
      div.className = 'trigram-item';
      div.innerHTML = item.html;
      div.addEventListener('mousedown', (e) => {
        e.preventDefault();
        dropdownEl.classList.add('hidden');
        onSelectFn(item.raw);
      });
      dropdownEl.appendChild(div);
    }
    dropdownEl.classList.remove('hidden');
  };

  const update = debounce(runUpdate, 160);

  inputEl.addEventListener('input', update);
  inputEl.addEventListener('focus', () => {
    if (allowEmpty || inputEl.value.trim().length >= 1) runUpdate();
  });
  inputEl.addEventListener('blur', () => {
    setTimeout(() => dropdownEl.classList.add('hidden'), 170);
  });

  return runUpdate;
}

// --- History Tab & Live Whispers ---
function formatHistoryTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  const pad = n => String(n).padStart(2, '0');
  const today = new Date();
  const isToday = d.getDate() === today.getDate() && d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
  return isToday
    ? `Сьогодні, ${pad(d.getHours())}:${pad(d.getMinutes())}`
    : `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function refreshConfigHistory() {
  state.config = await window.warmaneAPI.getConfig();
  const list = state.config.history || [];

  const badge = $('historyCountBadge');
  badge.textContent = list.length;
  badge.classList.toggle('hidden', list.length === 0);

  renderHistoryTable();
  updateDashboardStats();

  const wrap = $('recentHistoryWrap');
  const box = $('recentHistoryList');
  if (list.length === 0) {
    wrap.classList.add('hidden');
    return;
  }
  wrap.classList.remove('hidden');
  box.innerHTML = '';
  for (const h of list.slice(0, 10)) {
    const chip = document.createElement('button');
    chip.className = 'recent-chip';
    chip.innerHTML = `
      <span style="color:${h.classColor || '#fff'};font-weight:700">${esc(h.name)}</span>
      <span style="color:${h.gsColor || 'var(--gold)'};font-weight:800">${h.gearScore || ''}</span>
      <span style="color:var(--text-muted);font-size:10.5px">${esc(h.grade || '')}</span>
    `;
    chip.addEventListener('click', () => doInspect(h.name, h.realm, false));
    box.appendChild(chip);
  }
}

function renderHistoryTable() {
  const list = state.config.history || [];
  const q = ($('historySearchInput')?.value || '').trim().toLowerCase();
  const tbody = $('historyTableBody');
  if (!tbody) return;

  const filtered = list.filter(h => {
    if (!q) return true;
    const hay = `${h.name} ${h.class || ''} ${h.guild || ''} ${h.spec || ''} ${h.realm || ''}`.toLowerCase();
    return hay.includes(q);
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="table-empty">${list.length === 0 ? 'Історія порожня.' : 'Нікого не знайдено за пошуком.'}</td></tr>`;
    return;
  }

  tbody.innerHTML = '';
  for (const h of filtered) {
    const tr = document.createElement('tr');
    const gradeCls = (h.grade === 'S' || h.grade === 'A') ? 'gs' : (h.grade === 'B' ? 'warn' : 'critical');
    tr.innerHTML = `
      <td>
        <div class="player-cell">
          <span style="color:${h.classColor || '#fff'}">${esc(h.name)}</span>
          <span style="color:var(--text-muted);font-size:11px;font-weight:400">${esc(h.class || '')}</span>
        </div>
      </td>
      <td>${h.guild ? `<span style="color:var(--gold)">&lt;${esc(h.guild)}&gt;</span>` : '<span class="muted">—</span>'} <span class="muted">(${esc(h.realm || 'Lordaeron')})</span></td>
      <td>${esc(h.spec || '—')}</td>
      <td style="font-weight:800;color:${h.gsColor || 'var(--gold)'}">${h.gearScore || '—'}</td>
      <td>${h.grade ? `<span class="flag-tag ${gradeCls}">${esc(h.grade)}</span>` : '—'}</td>
      <td class="muted">${formatHistoryTime(h.inspectedAt)}</td>
      <td style="text-align:right;white-space:nowrap">
        <button class="btn btn-primary btn-sm hist-open">Інспект</button>
        <button class="btn btn-secondary btn-sm hist-queue" title="Додати у рейд-чергу">+Черга</button>
        <button class="btn btn-danger btn-sm hist-del" title="Видалити цей запис з історії">✕</button>
      </td>
    `;

    tr.querySelector('.hist-open').addEventListener('click', (e) => {
      e.stopPropagation();
      doInspect(h.name, h.realm, false);
    });
    tr.querySelector('.hist-queue').addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        const c = await window.warmaneAPI.inspectCharacter(h.name, h.realm, false, true);
        addCharacterToQueue(c);
        showToast(`${c.name} додано у рейд-чергу`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
    tr.querySelector('.hist-del').addEventListener('click', async (e) => {
      e.stopPropagation();
      await window.warmaneAPI.removeHistoryItem(h.name, h.realm);
      await refreshConfigHistory();
      showToast(`Видалено з історії: ${h.name}`, 'info', 1800);
    });
    tr.addEventListener('click', () => doInspect(h.name, h.realm, false));
    tbody.appendChild(tr);
  }
}

function renderWhispersList() {
  const el = $('liveWhispersList');
  updateRaidBuilderNavBadge();

  if (state.whispers.length === 0) {
    el.innerHTML = '<div class="muted" style="margin:0">Коли хтось напише вам у приват у WoW — гравець автоматично з\'явиться тут із кнопками «Інспект» та «+У рейд».</div>';
    return;
  }

  el.innerHTML = '';
  for (const w of state.whispers) {
    const row = document.createElement('div');
    row.className = 'whisper-row';
    row.innerHTML = `
      <div class="whisper-main">
        <span class="whisper-time">${esc(w.time)}</span>
        <span class="whisper-sender">${esc(w.name)}</span>
        <span class="whisper-msg" title="${esc(w.message)}">${esc(w.message)}</span>
      </div>
      <div style="display:flex;gap:5px;flex-shrink:0">
        <button class="btn btn-primary btn-sm wh-inspect">Інспект</button>
        <button class="btn btn-secondary btn-sm wh-queue">+У рейд</button>
      </div>
    `;
    row.querySelector('.wh-inspect').addEventListener('click', () => doInspect(w.name, w.realm, false));
    row.querySelector('.wh-queue').addEventListener('click', async () => {
      try {
        const c = await window.warmaneAPI.inspectCharacter(w.name, w.realm, false, true);
        addCharacterToQueue(c);
        showToast(`${c.name} (${c.gearScore} GS) додано у Конструктор рейду`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
    el.appendChild(row);
  }
}

function copyRaidReport() {
  const c = state.character;
  if (!c) return;
  const spec = c.talentSpecs?.[0]?.name || c.talentsSummary?.[0]?.tree || '';
  const s = c.audit.summary;
  const badges = (c.raidProgression?.badges || []).slice(0, 5).map(b => b.tag).join(', ') || 'No key ach';
  const profs = (c.professions || []).map(p => `${p.name} ${p.skill}`).join('/') || 'No profs';
  const report = `[WI] ${c.name} (${c.class} ${spec}) - ${c.gearScore} GS (iLvl ${c.avgIlvl}) - Audit: ${c.audit.grade} ${c.audit.score}% (Ench:-${s.missingEnchants}, Gem:-${s.emptySockets}, PvP:${s.pvpItems}) - ${profs} - ${badges}`;
  window.warmaneAPI.copyText(report);
  showToast('Звіт для рейд-чату скопійовано в буфер обміну!', 'success');
}

function formatBytesMb(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} КБ`;
  return `${(n / (1024 * 1024)).toFixed(2)} МБ`;
}

function renderArmoryDbStats(stats) {
  if (!stats) return;
  if ($('dbStatTotal')) $('dbStatTotal').textContent = String(stats.totalPlayers ?? 0);
  if ($('dbStatGuild')) $('dbStatGuild').textContent = String(stats.guildPlayers ?? 0);
  if ($('dbStatPugs')) {
    const pugs = stats.pugPlayers ?? 0;
    const stale = stats.stalePugs14d ?? 0;
    $('dbStatPugs').textContent = stale > 0 ? `${pugs} (старих: ${stale})` : String(pugs);
  }
  if ($('dbStatAssets')) {
    $('dbStatAssets').textContent = `${stats.itemsCount ?? 0} / ${stats.spellsCount ?? 0}`;
  }
  if ($('dbStatSize')) {
    $('dbStatSize').textContent = formatBytesMb(stats.cacheSizeBytes);
  }
}

async function refreshArmoryDbStats() {
  if (!window.warmaneAPI.getArmoryDbStats) return;
  try {
    const realm = $('cfgRealm')?.value || $('realmSelect')?.value || state.config.defaultRealm || 'Lordaeron';
    const guild = $('cfgGuild')?.value?.trim() || state.guildData?.name || state.config.defaultGuild || '';
    const stats = await window.warmaneAPI.getArmoryDbStats(realm, guild);
    renderArmoryDbStats(stats);
  } catch {}
}

// =============================================================================
// BOOTSTRAP & EVENT WIRING
// =============================================================================
async function init() {
  const [cfg, lcBundle, savedRaidPlan] = await Promise.all([
    window.warmaneAPI.getConfig(),
    window.warmaneAPI.getLootCouncil(),
    window.warmaneAPI.getRaidPlan ? window.warmaneAPI.getRaidPlan().catch(() => null) : Promise.resolve(null),
  ]);

  state.config = cfg;
  state.lcCatalog = lcBundle.catalog || [];
  state.lcState = { ...state.lcState, ...(lcBundle.state || {}) };
  if (savedRaidPlan && typeof savedRaidPlan === 'object') {
    state.raidPlan = {
      title: savedRaidPlan.title || 'ICC 25 HC',
      size: savedRaidPlan.size === 10 ? 10 : 25,
      realm: savedRaidPlan.realm || cfg.defaultRealm || 'Lordaeron',
      updatedAt: savedRaidPlan.updatedAt || 0,
      members: Array.isArray(savedRaidPlan.members) ? savedRaidPlan.members : [],
      tactics: (savedRaidPlan.tactics && typeof savedRaidPlan.tactics === 'object') ? savedRaidPlan.tactics : null,
    };
  }

  $('realmSelect').value = cfg.defaultRealm || 'Lordaeron';
  $('guildNameInput').value = cfg.defaultGuild || 'MoIon Labe';
  $('opacityRange').value = Math.round((cfg.opacity || 0.97) * 100);
  $('pinBtn').classList.toggle('pinned', Boolean(cfg.alwaysOnTop));
  $('clipIndicator').classList.toggle('active', Boolean(cfg.watchClipboard));

  // Initialize Loot Council interactive calendar to today
  const today = new Date();
  state.lcSelectedDate = toIsoDate(today);
  state.lcCalYear = today.getFullYear();
  state.lcCalMonth = today.getMonth();

  // Settings form
  $('cfgRealm').value = cfg.defaultRealm || 'Lordaeron';
  $('cfgGuild').value = cfg.defaultGuild || 'MoIon Labe';
  $('cfgWowPath').value = cfg.wowPath || '';
  $('cfgHotkey').value = cfg.hotkey || 'Alt+I';
  if ($('cfgCloseAction')) $('cfgCloseAction').value = cfg.closeAction || 'ask';
  $('cfgWatchClipboard').checked = Boolean(cfg.watchClipboard);
  $('cfgWatchAnyName').checked = Boolean(cfg.watchAnyName);
  $('cfgAlwaysOnTop').checked = Boolean(cfg.alwaysOnTop);
  if ($('cfgStartWithWindows')) $('cfgStartWithWindows').checked = Boolean(cfg.startWithWindows);
  if ($('cfgSyncGuildOnly')) $('cfgSyncGuildOnly').checked = Boolean(cfg.syncGuildOnly);
  if ($('cfgSyncMaxAgeDays')) $('cfgSyncMaxAgeDays').value = String(cfg.syncMaxAgeDays ?? 30);

  if (window.warmaneAPI.getRuntimeInfo) {
    window.warmaneAPI.getRuntimeInfo().then((info) => {
      const el = $('portableDataPathInfo');
      if (el && info?.dataDir) {
        const mode = info.isPortable ? 'Portable EXE' : (info.isPackaged ? 'Portable папка' : 'Dev-режим');
        el.textContent = `Режим: ${mode} • Папка даних: ${info.dataDir}`;
      }
    }).catch(() => {});
  }

  await refreshConfigHistory();
  await refreshCachedPlayersMap();
  if (Array.isArray(state.raidPlan.members) && state.raidPlan.members.length > 0) {
    let healedPlan = false;
    state.raidPlan.members = state.raidPlan.members.map((m) => {
      const cached = getPlayerCachedSummary(m.name);
      const cleanSp = sanitizeWotlkSpecName(m.spec) || sanitizeWotlkSpecName(cached?.spec);
      const resolvedRole = !m.roleLocked
        ? resolveWotlkMemberRole({ ...m, spec: cleanSp }, cached)
        : m.role;
      const nextSpecIcon = resolveWotlkSpecIcon(m.class || cached?.class, cleanSp, cached?.specIcon || m.specIcon, resolvedRole);
      const needsSpecHeal = cleanSp !== (m.spec || '');
      const needsGsHeal = (!m.gs || m.gs === 0) && Number(cached?.gs || 0) > 0;
      const needsRoleHeal = Boolean(!m.roleLocked && resolvedRole && m.role !== resolvedRole);
      const needsIconHeal = Boolean(nextSpecIcon && nextSpecIcon !== (m.specIcon || ''));
      if (needsSpecHeal || needsGsHeal || needsRoleHeal || needsIconHeal) {
        healedPlan = true;
        const reNorm = normalizeRaidPlanMemberFromAny(
          { ...m, spec: cleanSp, specIcon: nextSpecIcon, role: needsRoleHeal ? resolvedRole : m.role, gs: needsGsHeal ? cached.gs : m.gs },
          m.realm || state.raidPlan.realm
        );
        return reNorm
          ? { ...reNorm, specIcon: nextSpecIcon, group: m.group, role: needsRoleHeal ? resolvedRole : (m.role || reNorm.role), roleLocked: Boolean(m.roleLocked), note: m.note }
          : { ...m, spec: cleanSp, specIcon: nextSpecIcon, role: needsRoleHeal ? resolvedRole : m.role };
      }
      return m;
    });
    if (healedPlan) persistRaidPlanNow();
  }
  renderLootCouncilAll();
  renderRaidBuilder();

  // Warm up realm guild trigram index quietly in background and show count on dashboard
  window.warmaneAPI.indexRealmGuilds(cfg.defaultRealm || 'Lordaeron', false).then((res) => {
    if (res?.count) {
      state.guildIndexCount = res.count;
      updateDashboardStats();
    }
  }).catch(() => {});

  // Navigation Tabs & Dashboard triggers
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab);
      if (btn.dataset.tab === 'raids' && state.character) {
        ensureCharacterRaidsEnriched(state.character);
      }
      if (btn.dataset.tab === 'guild' && !state.guildData) loadGuild();
      if (btn.dataset.tab === 'council') {
        renderLootCouncilAll();
        ensureGuildLoadedForCouncil();
      }
      if (btn.dataset.tab === 'settings') {
        refreshArmoryDbStats();
      }
    });
  });

  $('brandHomeTrigger')?.addEventListener('click', showHomeDashboard);
  $('homeDashBtn')?.addEventListener('click', showHomeDashboard);
  $('dashCardInspect')?.addEventListener('click', () => $('charInput').focus());
  $('dashCardGuild')?.addEventListener('click', () => {
    switchTab('guild');
    if (!state.guildData) loadGuild(state.config.defaultGuild, state.config.defaultRealm);
  });
  $('dashCardCouncil')?.addEventListener('click', () => {
    switchTab('council');
    renderLootCouncilAll();
    ensureGuildLoadedForCouncil();
  });
  $('dashCardQueue')?.addEventListener('click', () => switchTab('queue'));
  $('dashOpenHistoryBtn')?.addEventListener('click', () => switchTab('history'));

  $('heroGuild')?.addEventListener('click', () => {
    if (state.character?.guild) {
      switchTab('guild');
      loadGuild(state.character.guild, state.character.realm);
    }
  });

  // Close Action Dialog (Battle.net / CurseForge style)
  let selectedCloseChoice = 'tray';

  const setCloseChoiceUI = (choice) => {
    selectedCloseChoice = choice === 'quit' ? 'quit' : 'tray';
    document.querySelectorAll('.close-opt-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.closeChoice === selectedCloseChoice);
    });
  };

  const openCloseConfirmModal = () => {
    setCloseChoiceUI('tray');
    if ($('closeRememberCheck')) $('closeRememberCheck').checked = false;
    $('closeAppModal')?.classList.remove('hidden');
  };

  const closeCloseConfirmModal = () => {
    $('closeAppModal')?.classList.add('hidden');
  };

  const confirmCloseModalAction = async () => {
    const remember = Boolean($('closeRememberCheck')?.checked);
    const action = selectedCloseChoice === 'quit' ? 'quit' : 'tray';
    closeCloseConfirmModal();
    if (remember) {
      state.config = await window.warmaneAPI.saveConfig({ closeAction: action });
      if ($('cfgCloseAction')) $('cfgCloseAction').value = action;
    }
    await window.warmaneAPI.windowControl(action === 'quit' ? 'quit' : 'hide');
  };

  document.querySelectorAll('.close-opt-card').forEach((card) => {
    card.addEventListener('click', () => setCloseChoiceUI(card.dataset.closeChoice));
    card.addEventListener('dblclick', () => {
      setCloseChoiceUI(card.dataset.closeChoice);
      confirmCloseModalAction();
    });
  });
  $('closeModalDismissX')?.addEventListener('click', closeCloseConfirmModal);
  $('closeModalCancelBtn')?.addEventListener('click', closeCloseConfirmModal);
  $('closeModalConfirmBtn')?.addEventListener('click', confirmCloseModalAction);
  $('closeAppModal')?.addEventListener('mousedown', (e) => {
    if (e.target === $('closeAppModal')) closeCloseConfirmModal();
  });

  document.querySelectorAll('.win-btn[data-win]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.win === 'close') {
        const mode = state.config?.closeAction || 'ask';
        if (mode === 'ask') {
          openCloseConfirmModal();
          return;
        }
        window.warmaneAPI.windowControl(mode === 'quit' ? 'quit' : 'hide');
        return;
      }
      window.warmaneAPI.windowControl(btn.dataset.win);
    });
  });

  // Trigram Autocomplete 1: Header Character Search
  wireTrigramDropdown(
    $('charInput'),
    $('headerCharSuggest'),
    async (q) => {
      if (q.length < 2) return [];
      const hits = await window.warmaneAPI.searchPlayers(q, $('realmSelect').value, state.guildData?.roster || [], false);
      return hits.slice(0, 12).map(p => ({
        raw: p,
        html: `
          <div class="trigram-item-left">
            ${p.classIcon ? `<img src="${esc(p.classIcon)}" alt="" />` : ''}
            <span style="color:${p.classColor || '#fff'}">${esc(p.name)}</span>
          </div>
          <span class="trigram-item-meta">${esc(p.spec || p.class || '')}${p.gs ? ' • ' + p.gs + ' GS' : ''}</span>
        `,
      }));
    },
    (p) => doInspect(p.name, p.realm || $('realmSelect').value, false)
  );

  // Guild Selector Combobox: Full Realm Guild Dropdown + Live Trigram Search
  const renderGuildComboMenu = async (q, showAll = false) => {
    const dropdown = $('guildSearchDropdown');
    const realm = $('realmSelect').value || state.config.defaultRealm || 'Lordaeron';
    const searchTerm = showAll ? '' : (q || '').trim();
    const hits = await window.warmaneAPI.searchGuilds(searchTerm, realm, searchTerm.length >= 3);
    if (hits.length > 0 && !searchTerm) {
      state.guildIndexCount = Math.max(state.guildIndexCount || 0, hits.length);
      updateDashboardStats();
    }

    dropdown.innerHTML = '';
    const hdr = document.createElement('div');
    hdr.className = 'trigram-section-hdr';
    hdr.textContent = searchTerm
      ? `Результати пошуку на ${realm} (${hits.length})`
      : `Актуальні гільдії ${realm} (${hits.length})`;
    dropdown.appendChild(hdr);

    for (const g of hits) {
      const fac = (g.faction || '').toLowerCase();
      const facCls = fac.includes('horde') ? 'horde' : (fac.includes('alliance') ? 'alliance' : '');
      const div = document.createElement('div');
      div.className = 'trigram-item';
      div.innerHTML = `
        <div class="trigram-item-left">
          <span class="faction-dot ${facCls}"></span>
          <span style="color:var(--gold)">&lt;${esc(g.name)}&gt;</span>
        </div>
        <span class="trigram-item-meta">${esc(g.faction || '')}${g.memberCount ? ' • ' + g.memberCount + ' уч.' : ''}</span>
      `;
      div.addEventListener('mousedown', (e) => {
        e.preventDefault();
        dropdown.classList.add('hidden');
        loadGuild(g.name, g.realm || realm);
      });
      dropdown.appendChild(div);
    }

    // If user typed a guild name not matched exactly, offer direct load from Warmane Armory
    if (searchTerm.length >= 2 && !hits.some(g => g.name.toLowerCase() === searchTerm.toLowerCase())) {
      const custom = document.createElement('div');
      custom.className = 'trigram-item';
      custom.innerHTML = `
        <div class="trigram-item-left">
          <span>🔍</span>
          <span style="color:var(--frost)">Завантажити «${esc(searchTerm)}» з Warmane Armory</span>
        </div>
        <span class="trigram-item-meta">${esc(realm)}</span>
      `;
      custom.addEventListener('mousedown', (e) => {
        e.preventDefault();
        dropdown.classList.add('hidden');
        loadGuild(searchTerm, realm);
      });
      dropdown.appendChild(custom);
    }

    dropdown.classList.remove('hidden');
  };

  const debouncedGuildCombo = debounce(() => renderGuildComboMenu($('guildNameInput').value, false), 170);
  $('guildNameInput').addEventListener('input', debouncedGuildCombo);
  $('guildNameInput').addEventListener('focus', () => {
    $('guildNameInput').select();
    renderGuildComboMenu('', true);
  });
  $('guildNameInput').addEventListener('blur', () => {
    setTimeout(() => {
      $('guildSearchDropdown')?.classList.add('hidden');
      if (state.guildData?.name && !$('guildNameInput').value.trim()) {
        $('guildNameInput').value = state.guildData.name;
      }
    }, 170);
  });
  $('guildDropdownToggleBtn')?.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const dd = $('guildSearchDropdown');
    if (dd && !dd.classList.contains('hidden')) {
      dd.classList.add('hidden');
    } else if (document.activeElement !== $('guildNameInput')) {
      $('guildNameInput').focus();
    } else {
      renderGuildComboMenu('', true);
    }
  });

  // Trigram Autocomplete 3: Loot Council Candidate Picker (opens FULL active guild roster even when empty!)
  const openLcGuildPicker = wireTrigramDropdown(
    $('lcPlayerInput'),
    $('lcPlayerSuggest'),
    async (q) => {
      if (!state.guildData?.roster?.length) {
        await ensureGuildLoadedForCouncil();
      }
      const roster = state.guildData?.roster || [];
      const realm = $('realmSelect').value || state.config.defaultRealm || 'Lordaeron';

      if (!q) {
        const guildPool = [...roster]
          .filter(m => m.level >= 80)
          .sort((a, b) => Number(b.online) - Number(a.online) || (b.cachedGS || 0) - (a.cachedGS || 0) || a.name.localeCompare(b.name));
        return guildPool.map(m => ({
          raw: {
            name: m.name,
            realm: state.guildData?.realm || realm,
            class: m.class,
            classColor: m.classColor,
            classIcon: m.classIcon,
            spec: m.cachedSpec || '',
            gs: m.cachedGS || null,
          },
          html: `
            <div class="trigram-item-left">
              <span class="status-dot-sm ${m.online ? 'on' : ''}"></span>
              <img src="${esc(m.classIcon)}" alt="" />
              <span style="color:${m.classColor}">${esc(m.name)}</span>
            </div>
            <span class="trigram-item-meta">${esc(m.cachedSpec || m.class || '')}${m.cachedGS ? ' • ' + m.cachedGS + ' GS' : ''}</span>
          `,
        }));
      }

      const hits = await window.warmaneAPI.searchPlayers(q, realm, roster, q.length >= 3);
      return hits.slice(0, 20).map(p => ({
        raw: p,
        html: `
          <div class="trigram-item-left">
            ${p.classIcon ? `<img src="${esc(p.classIcon)}" alt="" />` : ''}
            <span style="color:${p.classColor || '#fff'}">${esc(p.name)}</span>
          </div>
          <span class="trigram-item-meta">${esc(p.spec || p.class || '')}${p.gs ? ' • ' + p.gs + ' GS' : (p.inGuild ? ' • Гільдія' : '')}</span>
        `,
      }));
    },
    (p) => {
      $('lcPlayerInput').value = p.name;
      $('lcPlayerInput').dataset.selectedPlayer = JSON.stringify(p);
    },
    { allowEmpty: true }
  );

  $('lcPickGuildRosterBtn')?.addEventListener('click', async () => {
    if (!state.guildData?.roster?.length) {
      showToast('Завантажую склад гільдії...', 'info', 2000);
      await ensureGuildLoadedForCouncil();
    }
    $('lcPlayerInput').value = '';
    $('lcPlayerInput').focus();
    if (openLcGuildPicker) openLcGuildPicker();
  });

  $('realmSelect').addEventListener('change', () => {
    const newRealm = $('realmSelect').value;
    refreshCachedPlayersMap();
    window.warmaneAPI.indexRealmGuilds(newRealm, false).then((res) => {
      if (res?.count) {
        state.guildIndexCount = res.count;
        updateDashboardStats();
      }
    }).catch(() => {});
  });

  $('inspectBtn').addEventListener('click', () => doInspect($('charInput').value, $('realmSelect').value, false));
  $('refreshBtn').addEventListener('click', () => {
    const name = state.character?.name || $('charInput').value;
    const realm = state.character?.realm || $('realmSelect').value;
    doInspect(name, realm, true);
  });

  document.addEventListener('keydown', (e) => {
    const modalOpen = !$('closeAppModal')?.classList.contains('hidden');
    if (modalOpen) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCloseConfirmModal();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        confirmCloseModalAction();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        setCloseChoiceUI(selectedCloseChoice === 'tray' ? 'quit' : 'tray');
      }
      return;
    }

    if (e.key === 'Escape') {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') {
        document.activeElement.blur();
      } else {
        hideTooltip();
        window.warmaneAPI.windowControl('hide');
      }
    }
  });

  $('charInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doInspect($('charInput').value, $('realmSelect').value, false);
  });

  $('copyReportBtn').addEventListener('click', copyRaidReport);
  $('addToQueueBtn').addEventListener('click', () => {
    if (!state.character) return;
    togglePlayerInRaidPlan(state.character, state.character.realm);
  });
  $('openArmoryBtn').addEventListener('click', () => {
    if (state.character?.armoryUrl) window.warmaneAPI.openExternal(state.character.armoryUrl);
  });

  $('toggleFullStatsBtn').addEventListener('click', () => {
    const el = $('fullStatsGrid');
    el.classList.toggle('hidden');
    $('toggleFullStatsBtn').textContent = el.classList.contains('hidden') ? 'Усі характеристики ▾' : 'Сховати ▴';
  });

  document.querySelectorAll('.filter-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.raidFilterMode = btn.dataset.raidMode;
      if (state.character) renderRaids(state.character);
    });
  });

  // Titlebar overlay toggles
  $('pinBtn').addEventListener('click', async () => {
    const next = !$('pinBtn').classList.contains('pinned');
    $('pinBtn').classList.toggle('pinned', next);
    $('cfgAlwaysOnTop').checked = next;
    await window.warmaneAPI.saveConfig({ alwaysOnTop: next });
    showToast(next ? 'Закріплено поверх гри (Overlay ON)' : 'Режим оверлею вимкнено', 'info', 2000);
  });

  $('clipIndicator').addEventListener('click', async () => {
    const next = !$('clipIndicator').classList.contains('active');
    $('clipIndicator').classList.toggle('active', next);
    $('cfgWatchClipboard').checked = next;
    await window.warmaneAPI.saveConfig({ watchClipboard: next });
    showToast(next ? 'Автоперехоплення з WoW адону увімкнено' : 'Автоперехоплення вимкнено', 'info', 2200);
  });

  $('opacityRange').addEventListener('input', (e) => {
    const val = Number(e.target.value) / 100;
    window.warmaneAPI.saveConfig({ opacity: val });
  });

  // Raid Builder controls & WoW Addon Bridge
  $('rbTitleInput')?.addEventListener('input', (e) => {
    state.raidPlan.title = e.target.value;
    schedulePersistRaidPlan();
  });
  document.querySelectorAll('[data-rb-size]').forEach(btn => {
    btn.addEventListener('click', () => setRaidPlanSize(Number(btn.dataset.rbSize)));
  });
  document.querySelectorAll('[data-rb-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.rbViewMode = btn.dataset.rbView || 'groups';
      renderRaidBuilder();
    });
  });
  $('rbAutoGroupsBtn')?.addEventListener('click', autoArrangeRaidGroups);
  $('rbScanRosterBtn')?.addEventListener('click', scanRaidPlanRoster);
  $('rbCopyWowCodeBtn')?.addEventListener('click', copyWowRaidPlanCode);
  $('rbExportAddonBtn')?.addEventListener('click', exportRaidPlanToWowAddon);
  $('rbToggleWhispersBtn')?.addEventListener('click', () => {
    $('rbWhispersDrawer')?.classList.toggle('hidden');
  });
  $('rbTogglePasteBtn')?.addEventListener('click', () => {
    const el = $('rbPasteDrawer');
    if (!el) return;
    const willOpen = el.classList.contains('hidden');
    el.classList.toggle('hidden');
    if (willOpen) $('queueTextarea')?.focus();
  });

  wireTrigramDropdown(
    $('rbQuickAddInput'),
    $('rbQuickAddSuggest'),
    async (q) => {
      if (!state.guildData?.roster?.length) {
        await ensureGuildLoadedForCouncil();
      }
      const roster = state.guildData?.roster || [];
      const realm = $('realmSelect').value || state.config.defaultRealm || 'Lordaeron';
      if (!q) {
        return [...roster]
          .filter(m => m.level >= 80 && !isPlayerInRaidPlan(m.name))
          .sort((a, b) => Number(b.online) - Number(a.online) || (b.cachedGS || 0) - (a.cachedGS || 0) || a.name.localeCompare(b.name))
          .slice(0, 30)
          .map(m => ({
            raw: m,
            html: `
              <div class="trigram-item-left">
                <span class="status-dot-sm ${m.online ? 'on' : ''}"></span>
                <img src="${esc(m.classIcon)}" alt="" />
                <span style="color:${m.classColor}">${esc(m.name)}</span>
              </div>
              <span class="trigram-item-meta">${esc(m.cachedSpec || m.class || '')}${m.cachedGS ? ' • ' + m.cachedGS + ' GS' : ''}</span>
            `,
          }));
      }
      const hits = await window.warmaneAPI.searchPlayers(q, realm, roster, q.length >= 3);
      return hits.slice(0, 18).map(p => ({
        raw: p,
        html: `
          <div class="trigram-item-left">
            ${p.classIcon ? `<img src="${esc(p.classIcon)}" alt="" />` : ''}
            <span style="color:${p.classColor || '#fff'}">${esc(p.name)}</span>
          </div>
          <span class="trigram-item-meta">${esc(p.spec || p.class || '')}${p.gs ? ' • ' + p.gs + ' GS' : (p.inGuild ? ' • Гільдія' : '')}</span>
        `,
      }));
    },
    (p) => {
      const realm = p.realm || $('realmSelect').value || state.config.defaultRealm || 'Lordaeron';
      addMemberToRaidPlan(p, { realm });
      $('rbQuickAddInput').value = '';
      showToast(`${p.name} додано у Конструктор рейду`, 'success', 2200);
    },
    { allowEmpty: true }
  );

  $('rbQuickAddInput')?.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return;
    const raw = ($('rbQuickAddInput').value || '').trim();
    if (!raw) return;
    $('rbQuickAddSuggest')?.classList.add('hidden');
    $('rbQuickAddInput').value = '';
    const realm = $('realmSelect').value || state.config.defaultRealm || 'Lordaeron';
    const guildHit = state.guildData?.roster?.find(m => m.name.toLowerCase() === raw.toLowerCase());
    if (guildHit) {
      addMemberToRaidPlan(guildHit, { realm });
      showToast(`${guildHit.name} додано у Конструктор рейду`, 'success', 2200);
      return;
    }
    try {
      const c = await window.warmaneAPI.inspectCharacter(raw, realm, false, true);
      addMemberToRaidPlan(c, { realm: c.realm });
      showToast(`${c.name} (${c.gearScore} GS) додано у Конструктор рейду`, 'success', 2600);
    } catch (err) {
      showToast(err.message, 'error', 3000);
    }
  });

  const syncQueueTextareaHeight = () => {
    const ta = $('queueTextarea');
    if (!ta) return;
    if (!ta.value.includes('\n')) {
      ta.style.height = '32px';
      return;
    }
    ta.style.height = '32px';
    ta.style.height = `${Math.min(Math.max(ta.scrollHeight, 32), 88)}px`;
  };
  $('queueTextarea')?.addEventListener('input', syncQueueTextareaHeight);
  $('queueTextarea')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      scanQueueList();
    }
  });

  $('scanQueueBtn')?.addEventListener('click', async () => {
    await scanQueueList();
    syncQueueTextareaHeight();
  });
  $('rbWowImportReplaceBtn')?.addEventListener('click', () => {
    if (pendingWowRaidImport) applyParsedWowRaidImport(pendingWowRaidImport, 'replace');
  });
  $('rbWowImportMergeBtn')?.addEventListener('click', () => {
    if (pendingWowRaidImport) applyParsedWowRaidImport(pendingWowRaidImport, 'merge');
  });
  $('rbWowImportCancelBtn')?.addEventListener('click', hideWowRaidImportBanner);
  $('cancelQueueBtn')?.addEventListener('click', () => {
    state.rbScanCancel = true;
    window.warmaneAPI.cancelBatchScan();
  });
  $('clearQueueBtn')?.addEventListener('click', () => {
    state.raidPlan.members = [];
    persistRaidPlanNow();
    renderRaidBuilder();
    updateHeroRaidBtn();
    if (state.guildData) renderGuildTable();
    showToast('Склад рейду очищено', 'info', 2000);
  });

  // Guild Browser controls
  $('guildNameInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      $('guildSearchDropdown')?.classList.add('hidden');
      loadGuild();
    }
  });
  $('reindexGuildsBtn')?.addEventListener('click', async () => {
    const realm = $('realmSelect').value || state.config.defaultRealm || 'Lordaeron';
    setLoading(true, `Оновлення списку гільдій ${realm} з Warmane PVE Ladder...`);
    try {
      const res = await window.warmaneAPI.indexRealmGuilds(realm, true);
      state.guildIndexCount = res.count;
      updateDashboardStats();
      showToast(`Оновлено базу: ${res.count} активних гільдій на ${res.realm}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  });

  $('guildSearchInput').addEventListener('input', renderGuildTable);
  $('guildSortSelect')?.addEventListener('change', renderGuildTable);
  $('gfSpecTrigger')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = $('gfSpecDropdown')?.classList.contains('open');
    if (isOpen) closeGuildSpecMenu();
    else openGuildSpecMenu();
  });
  document.addEventListener('click', (e) => {
    if (!$('gfSpecDropdown')?.contains(e.target) && !$('gfSpecMenu')?.contains(e.target)) {
      closeGuildSpecMenu();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeGuildSpecMenu();
  });
  document.querySelector('.guild-filters-sidebar')?.addEventListener('scroll', closeGuildSpecMenu);
  window.addEventListener('resize', closeGuildSpecMenu);

  const autoRefEl = $('guildAutoRefreshToggle');
  if (autoRefEl) {
    try {
      if (localStorage.getItem('wi_guild_auto_refresh') === '1') {
        autoRefEl.checked = true;
      }
    } catch {}
    autoRefEl.addEventListener('change', updateGuildAutoRefreshSchedule);
    if (autoRefEl.checked) updateGuildAutoRefreshSchedule();
  }
  $('guildOnlineOnly').addEventListener('change', renderGuildTable);
  $('guildLvl80Only').addEventListener('change', () => {
    buildGuildSidebarFacets();
    renderGuildTable();
  });
  $('guildScannedOnly')?.addEventListener('change', renderGuildTable);
  $('syncAddonBtn').addEventListener('click', syncToWowAddon);
  $('scanGuildOnlineBtn').addEventListener('click', scanGuildOnline);

  // Guild Sub-view switcher (Roster | Boss Fights) & Boss Fights filters
  document.querySelectorAll('.guild-subview-btn').forEach(btn => {
    btn.addEventListener('click', () => switchGuildSubView(btn.dataset.guildView));
  });
  $('gfightsInstanceSelect')?.addEventListener('change', renderGuildFightsTable);
  $('gfightsSearchInput')?.addEventListener('input', renderGuildFightsTable);
  $('gfightsSortSelect')?.addEventListener('change', renderGuildFightsTable);
  $('gfightsRefreshBtn')?.addEventListener('click', () => loadGuildBossFights(true));
  document.querySelectorAll('.gfights-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.guildFightsMode = btn.dataset.gfMode || 'ALL';
      document.querySelectorAll('.gfights-mode-btn').forEach(b => b.classList.toggle('active', b === btn));
      renderGuildFightsTable();
    });
  });

  // Loot Council controls: All / Heroic / Normal switcher + Raid filter tabs + Unified Target Picker
  document.querySelectorAll('.lc-diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.lcDifficulty = btn.dataset.lcDiff;
      if (state.lcDifficulty === 'hc' || state.lcDifficulty === 'nm') {
        state.lcAddDiff = state.lcDifficulty;
      }
      document.querySelectorAll('.lc-diff-btn').forEach(b => b.classList.toggle('active', b === btn));
      renderLcItemsList();
      renderLcCenterQueue();
    });
  });

  document.querySelectorAll('.lc-raid-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      state.lcRaidFilter = btn.dataset.lcRaid;
      document.querySelectorAll('.lc-raid-pill').forEach(b => b.classList.toggle('active', b === btn));
      renderLcItemsList();
      renderLcCenterQueue();
    });
  });

  $('lcAddTargetItemSelect')?.addEventListener('change', (e) => {
    state.lcAddItemKey = e.target.value;
  });

  document.querySelectorAll('.lc-mini-diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.lcAddDiff = btn.dataset.addDiff;
      document.querySelectorAll('.lc-mini-diff-btn').forEach(b => b.classList.toggle('active', b === btn));
      populateLcTargetItemSelect();
    });
  });

  $('lcAddCustomItemBtn')?.addEventListener('click', () => {
    $('lcCustomItemForm').classList.toggle('hidden');
  });
  $('lcCustomCancelBtn')?.addEventListener('click', () => {
    $('lcCustomItemForm').classList.add('hidden');
  });
  $('lcCustomSaveBtn')?.addEventListener('click', async () => {
    const name = ($('lcCustomName').value || '').trim();
    if (!name) return;
    const boss = ($('lcCustomBoss').value || '').trim() || 'Кастомний бос';
    const itemId = Number($('lcCustomItemId').value) || 0;
    const newKey = `custom_${Date.now()}`;
    state.lcState.customItems = state.lcState.customItems || [];
    state.lcState.customItems.push({
      key: newKey,
      name,
      metaSub: boss,
      raid: state.lcRaidFilter === 'ALL' ? 'ICC25' : state.lcRaidFilter,
      boss,
      category: 'custom',
      slotType: 'trinket',
      ilvl: '277',
      itemId: itemId || null,
      relatedIds: itemId ? [itemId] : [],
      icon: 'https://cdn.warmane.com/wotlk/icons/medium/inv_misc_gem_variety_01.jpg',
    });
    $('lcCustomName').value = '';
    $('lcCustomBoss').value = '';
    $('lcCustomItemId').value = '';
    $('lcCustomItemForm').classList.add('hidden');
    state.lcSelectedItemKey = newKey;
    await persistLootCouncil();
    renderLootCouncilAll();
  });

  const handleAddLcCandidate = async () => {
    const rawName = ($('lcPlayerInput').value || '').trim();
    if (!rawName) {
      showToast('Введіть нік кандидата', 'error');
      return;
    }
    let playerObj = { name: rawName };
    try {
      const parsed = JSON.parse($('lcPlayerInput').dataset.selectedPlayer || 'null');
      if (parsed && parsed.name.toLowerCase() === rawName.toLowerCase()) {
        playerObj = parsed;
      }
    } catch {}
    const status = $('lcCandidateStatus').value || 'waiting';
    const note = ($('lcCandidateNote').value || '').trim();
    state.lcQueueSubTab = 'queue';
    await addCandidateToSelectedCouncil(playerObj, status, note);
    $('lcPlayerInput').value = '';
    $('lcPlayerInput').dataset.selectedPlayer = '';
    $('lcCandidateNote').value = '';
    $('lcCandidateNote').classList.add('hidden');
    $('lcToggleAddNoteBtn')?.classList.remove('has-meta');
  };

  $('lcAddCandidateBtn')?.addEventListener('click', handleAddLcCandidate);
  $('lcPlayerInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleAddLcCandidate();
  });

  // Compact Add-Note Toggle
  $('lcToggleAddNoteBtn')?.addEventListener('click', () => {
    const box = $('lcCandidateNote');
    if (!box) return;
    const willShow = box.classList.contains('hidden');
    box.classList.toggle('hidden');
    $('lcToggleAddNoteBtn').classList.toggle('has-meta', willShow);
    if (willShow) box.focus();
  });

  // Queue vs Received Segmented Sub-Tabs
  document.querySelectorAll('.lc-subtab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.lcQueueSubTab = btn.dataset.lcQtab || 'queue';
      renderLcCenterQueue();
    });
  });

  // Right Officer Sidebar Segmented Tabs (Calendar | To-Do | Rules)
  document.querySelectorAll('.lc-side-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.lcSide || 'calendar';
      state.lcSideTab = target;
      document.querySelectorAll('.lc-side-tab').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.lc-side-pane').forEach(p => {
        p.classList.toggle('active', p.id === `lcSidePanel-${target}`);
      });
    });
  });

  // Interactive Raid Planning Calendar controls
  $('lcCalPrevBtn')?.addEventListener('click', () => {
    state.lcCalMonth--;
    if (state.lcCalMonth < 0) { state.lcCalMonth = 11; state.lcCalYear--; }
    renderLcCalendar();
  });
  $('lcCalNextBtn')?.addEventListener('click', () => {
    state.lcCalMonth++;
    if (state.lcCalMonth > 11) { state.lcCalMonth = 0; state.lcCalYear++; }
    renderLcCalendar();
  });
  $('lcCalTodayBtn')?.addEventListener('click', () => {
    const now = new Date();
    state.lcSelectedDate = toIsoDate(now);
    state.lcCalYear = now.getFullYear();
    state.lcCalMonth = now.getMonth();
    renderLcCalendar();
    renderLcKillLog();
  });
  $('lcCalModeDay')?.addEventListener('click', () => {
    state.lcCalFilterMode = 'day';
    renderLcCalendar();
    renderLcKillLog();
  });
  $('lcCalModeAll')?.addEventListener('click', () => {
    state.lcCalFilterMode = 'all';
    renderLcCalendar();
    renderLcKillLog();
  });
  $('lcOpenPlanEventBtn')?.addEventListener('click', () => {
    const form = $('lcPlanEventForm');
    if (!form) return;
    const willOpen = form.classList.contains('hidden');
    form.classList.toggle('hidden');
    if (willOpen) $('lcPlanNoteInput')?.focus();
  });
  $('lcCancelPlanEventBtn')?.addEventListener('click', () => {
    $('lcPlanNoteInput').value = '';
    $('lcPlanEventForm')?.classList.add('hidden');
  });
  const savePlanEvent = async () => {
    const raid = $('lcPlanRaidSelect')?.value || 'ICC 25 Heroic';
    const time = $('lcPlanTimeInput')?.value || '';
    const note = ($('lcPlanNoteInput')?.value || '').trim();
    const date = getSelectedDateIso();
    state.lcState.plannedEvents = state.lcState.plannedEvents || [];
    state.lcState.plannedEvents.unshift({
      id: `ev-${Date.now()}`,
      date,
      time,
      raid,
      note,
    });
    $('lcPlanNoteInput').value = '';
    $('lcPlanEventForm')?.classList.add('hidden');
    await persistLootCouncil();
    renderLcCalendar();
    renderLcKillLog();
    showToast(`Заплановано ${raid} на ${isoToUaDate(date)}${time ? ' о ' + time : ''}`, 'success', 3000);
  };
  $('lcSavePlanEventBtn')?.addEventListener('click', savePlanEvent);
  $('lcPlanNoteInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') savePlanEvent();
    if (e.key === 'Escape') $('lcPlanEventForm')?.classList.add('hidden');
  });

  const closeTodoForm = () => {
    $('lcTodoInput').value = '';
    $('lcTodoForm')?.classList.add('hidden');
  };

  $('lcOpenTodoFormBtn')?.addEventListener('click', () => {
    const form = $('lcTodoForm');
    if (!form) return;
    const willOpen = form.classList.contains('hidden');
    form.classList.toggle('hidden');
    if (willOpen) $('lcTodoInput')?.focus();
  });

  $('lcCancelTodoBtn')?.addEventListener('click', closeTodoForm);

  const handleAddTodo = async () => {
    const txt = ($('lcTodoInput').value || '').trim();
    if (!txt) {
      $('lcTodoInput')?.focus();
      return;
    }
    state.lcState.todos = state.lcState.todos || [];
    state.lcState.todos.unshift({ id: `td-${Date.now()}`, text: txt, done: false });
    closeTodoForm();
    await persistLootCouncil();
    renderLcTodos();
  };
  $('lcAddTodoBtn')?.addEventListener('click', handleAddTodo);
  $('lcTodoInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleAddTodo();
    if (e.key === 'Escape') closeTodoForm();
  });

  $('lcRulesTextarea')?.addEventListener('change', async (e) => {
    state.lcState.rulesNote = e.target.value;
    await persistLootCouncil();
    showToast('Правила збережено', 'info', 1600);
  });

  $('lcExportBtn')?.addEventListener('click', () => {
    const json = JSON.stringify(state.lcState, null, 2);
    window.warmaneAPI.copyText(json);
    showToast('План Консул Луту скопійовано в буфер обміну (JSON)! Можна скинути іншому офіцеру.', 'success', 4500);
  });

  $('lcImportBtn')?.addEventListener('click', async () => {
    try {
      const raw = (await window.warmaneAPI.readClipboard()).trim();
      if (!raw) {
        showToast('Спочатку скопіюйте JSON плану Консул Луту в буфер обміну', 'error', 3500);
        return;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.queues) {
        throw new Error('У буфері обміну не знайдено коректного JSON Консул Луту');
      }
      state.lcState = await window.warmaneAPI.saveLootCouncil(parsed);
      renderLootCouncilAll();
      showToast('План Консул Луту успішно імпортовано з буфера обміну!', 'success');
    } catch (err) {
      showToast(`Помилка імпорту з буфера: ${err.message}`, 'error', 4500);
    }
  });

  // Settings save, folder picker & repaired 1-click WoW addon installer
  $('browseWowPathBtn')?.addEventListener('click', async () => {
    const res = await window.warmaneAPI.selectWowFolder();
    if (!res || res.canceled) return;
    $('cfgWowPath').value = res.wowPath;
    if (res.valid) {
      state.config.wowPath = res.wowPath;
      showToast(`Папку WoW збережено: ${res.wowPath}`, 'success', 3500);
    } else {
      showToast('Увага: у вибраній папці не знайдено Wow.exe або Interface', 'error', 4500);
    }
  });

  $('installAddonBtn')?.addEventListener('click', async () => {
    try {
      const wp = ($('cfgWowPath').value || '').trim();
      const realm = $('cfgRealm').value || state.config.defaultRealm || 'Lordaeron';
      const res = await window.warmaneAPI.installWowAddon(wp, state.guildData, realm);
      if (res?.canceled) return;
      if (res?.wowPath) {
        $('cfgWowPath').value = res.wowPath;
        state.config.wowPath = res.wowPath;
      }
      showToast(
        `Аддон WarmaneInspector v3.2 встановлено (${res.installedCount} клієнт., ${res.totalPlayers} гравців у SyncDB)!`,
        'success',
        6000
      );
    } catch (err) {
      showToast(`Помилка встановлення аддона: ${err.message}`, 'error', 5000);
    }
  });

  $('cfgCloseAction')?.addEventListener('change', async (e) => {
    const nextAction = e.target.value || 'ask';
    state.config = await window.warmaneAPI.saveConfig({ closeAction: nextAction });
    showToast('Поведінку при закритті оновлено', 'info', 1800);
  });

  // Armory DB & SyncDB Policy + Cleanup controls
  const saveSyncPolicyAndResync = async () => {
    const syncGuildOnly = Boolean($('cfgSyncGuildOnly')?.checked);
    const syncMaxAgeDays = Number($('cfgSyncMaxAgeDays')?.value ?? 30) || 0;
    state.config = await window.warmaneAPI.saveConfig({ syncGuildOnly, syncMaxAgeDays });
    const realm = $('cfgRealm')?.value || state.config.defaultRealm || 'Lordaeron';
    try {
      const res = await window.warmaneAPI.syncAddonDb(state.guildData, realm);
      showToast(`Політику SyncDB оновлено (${res.totalPlayers} гравців у файлі WoW)`, 'success', 3200);
    } catch {
      showToast('Політику SyncDB збережено', 'info', 2200);
    }
  };

  $('cfgSyncGuildOnly')?.addEventListener('change', saveSyncPolicyAndResync);
  $('cfgSyncMaxAgeDays')?.addEventListener('change', saveSyncPolicyAndResync);
  $('refreshDbStatsBtn')?.addEventListener('click', () => {
    refreshArmoryDbStats();
    showToast('Статистику бази Armory оновлено', 'info', 1600);
  });
  $('resyncDbNowBtn')?.addEventListener('click', async () => {
    const realm = $('cfgRealm')?.value || state.config.defaultRealm || 'Lordaeron';
    try {
      const res = await window.warmaneAPI.syncAddonDb(state.guildData, realm);
      showToast(`SyncDB.lua оновлено (${res.totalPlayers} гравців, детально: ${res.detailedPlayers}). У WoW виконайте /reload.`, 'success', 4200);
    } catch (err) {
      showToast(err.message, 'error', 4000);
    }
  });

  const runArmoryDbCleanup = async (mode, label) => {
    const realm = $('cfgRealm')?.value || $('realmSelect')?.value || state.config.defaultRealm || 'Lordaeron';
    const guild = $('cfgGuild')?.value?.trim() || state.guildData?.name || state.config.defaultGuild || '';
    try {
      const res = await window.warmaneAPI.cleanupArmoryDb(mode, realm, guild);
      if (res?.stats) renderArmoryDbStats(res.stats);
      await refreshCachedPlayersMap();
      const n = res?.removed ?? 0;
      if (n > 0) {
        showToast(`${label}: видалено ${n} ${pluralUa(n, 'запис', 'записи', 'записів')} і оновлено SyncDB.lua`, 'success', 4200);
      } else {
        showToast(`${label}: немає записів для видалення`, 'info', 2600);
      }
    } catch (err) {
      showToast(`Помилка очищення: ${err.message}`, 'error', 4000);
    }
  };

  $('cleanDbOldPugsBtn')?.addEventListener('click', () => runArmoryDbCleanup('old_pugs', 'Старі пуги (>14д)'));
  $('cleanDbPugsOnlyBtn')?.addEventListener('click', () => runArmoryDbCleanup('pugs_only', 'Лише гільдія'));
  $('cleanDbStale30Btn')?.addEventListener('click', () => runArmoryDbCleanup('stale_30d', 'Неактивні (>30д)'));

  let cleanAllArmTimer = null;
  $('cleanDbAllPlayersBtn')?.addEventListener('click', async () => {
    const btn = $('cleanDbAllPlayersBtn');
    if (!btn) return;
    if (btn.dataset.armed !== '1') {
      btn.dataset.armed = '1';
      btn.classList.add('btn-danger-armed');
      btn.textContent = '⚠ Натисніть ще раз для підтвердження';
      if (cleanAllArmTimer) clearTimeout(cleanAllArmTimer);
      cleanAllArmTimer = setTimeout(() => {
        btn.dataset.armed = '0';
        btn.classList.remove('btn-danger-armed');
        btn.textContent = '🗑 Очистити кеш гравців';
      }, 4500);
      return;
    }
    if (cleanAllArmTimer) clearTimeout(cleanAllArmTimer);
    btn.dataset.armed = '0';
    btn.classList.remove('btn-danger-armed');
    btn.textContent = '🗑 Очистити кеш гравців';
    await runArmoryDbCleanup('all_players', 'Кеш гравців очищено');
  });

  refreshArmoryDbStats();

  $('saveSettingsBtn').addEventListener('click', async () => {
    const patch = {
      defaultRealm: $('cfgRealm').value,
      defaultGuild: $('cfgGuild').value.trim() || 'MoIon Labe',
      wowPath: $('cfgWowPath').value.trim(),
      hotkey: $('cfgHotkey').value.trim() || 'Alt+I',
      closeAction: $('cfgCloseAction')?.value || 'ask',
      watchClipboard: $('cfgWatchClipboard').checked,
      watchAnyName: $('cfgWatchAnyName').checked,
      alwaysOnTop: $('cfgAlwaysOnTop').checked,
      startWithWindows: Boolean($('cfgStartWithWindows')?.checked),
      syncGuildOnly: Boolean($('cfgSyncGuildOnly')?.checked),
      syncMaxAgeDays: Number($('cfgSyncMaxAgeDays')?.value ?? 30) || 0,
    };
    state.config = await window.warmaneAPI.saveConfig(patch);
    $('realmSelect').value = patch.defaultRealm;
    $('guildNameInput').value = patch.defaultGuild;
    $('pinBtn').classList.toggle('pinned', patch.alwaysOnTop);
    $('clipIndicator').classList.toggle('active', patch.watchClipboard);
    updateDashboardStats();
    refreshArmoryDbStats();
    showToast('Налаштування збережено!', 'success');
  });

  $('historySearchInput').addEventListener('input', renderHistoryTable);
  $('clearHistoryBtn').addEventListener('click', async () => {
    await window.warmaneAPI.clearHistory();
    await refreshConfigHistory();
    showToast('Історію очищено', 'info', 2000);
  });
  $('clearWhispersBtn').addEventListener('click', () => {
    state.whispers = [];
    renderWhispersList();
  });

  // IPC Events from Main
  window.warmaneAPI.onRequestClosePrompt?.(() => {
    openCloseConfirmModal();
  });

  window.warmaneAPI.onWowGuildNotesUpdated?.(async () => {
    if (!state.guildData?.name) return;
    try {
      const res = await window.warmaneAPI.getWowGuildNotes(state.guildData.name, state.guildData.realm);
      if (!res?.wowMembers) return;
      let applied = 0;
      for (const m of state.guildData.roster || []) {
        const wm = res.wowMembers[m.name.toLowerCase()];
        if (wm) {
          if (wm.rank) m.rank = wm.rank;
          if (wm.rankIndex !== null && wm.rankIndex !== undefined) m.rankOrder = wm.rankIndex;
          m.publicNote = wm.publicNote || '';
          m.officerNote = wm.officerNote || '';
          if (m.publicNote || m.officerNote) applied++;
        }
      }
      buildGuildSidebarFacets();
      renderGuildTable();
      if (applied > 0) {
        showToast(`Підтягнуто нотатки гільдії з WoW (${applied} записів)`, 'success', 3500);
      }
    } catch {}
  });

  window.warmaneAPI.onClipboardInspect((payload) => {
    const srcLabel = payload.source === 'wow-live' ? 'WoW Live' : (payload.source === 'addon' ? 'WoW Addon' : 'буфера');
    showToast(`Запит з ${srcLabel}: ${payload.name}`, 'info', 2500);
    doInspect(payload.name, payload.realm, false);
  });

  window.warmaneAPI.onClipboardRaidImport?.((code) => {
    handleWowRaidExportCode(code, { source: 'clipboard' });
  });

  window.warmaneAPI.onCharacterBossKills?.((payload) => {
    if (!payload?.name || !payload?.bossKills || !state.character) return;
    if (
      state.character.name.toLowerCase() === String(payload.name).toLowerCase() &&
      state.character.realm.toLowerCase() === String(payload.realm || '').toLowerCase()
    ) {
      state.character.bossKills = payload.bossKills;
      renderHeroBadges(state.character);
      renderRaids(state.character);
    }
  });

  window.warmaneAPI.onWowWhisper((w) => {
    state.whispers = state.whispers.filter(x => x.name.toLowerCase() !== w.name.toLowerCase());
    state.whispers.unshift(w);
    state.whispers = state.whispers.slice(0, 25);
    renderWhispersList();
    showToast(`Приват від ${w.name}: ${w.message.slice(0, 40)}`, 'info', 3500);
  });

  window.warmaneAPI.onBatchProgress((p) => {
    if (p.done) {
      $('guildProgressBar').classList.add('hidden');
      return;
    }
    const pct = Math.round((p.current / p.total) * 100);
    $('guildProgressFill').style.width = `${pct}%`;
    $('guildProgressText').textContent = `Сканування ${p.current}/${p.total}: ${p.name}...`;
    if (isGuildBatchRunning && $('scanGuildOnlineBtn')) {
      $('scanGuildOnlineBtn').textContent = `⏹ Зупинити (${p.current}/${p.total})`;
    }

    // Live-update roster row & sidebar filter counts the exact moment each player finishes!
    if (p.playerDone && state.guildData?.roster) {
      const targetKey = String(p.playerDone.name || '').toLowerCase();
      const member = state.guildData.roster.find(m => m.name.toLowerCase() === targetKey);
      if (member) {
        Object.assign(member, p.playerDone);
        buildGuildSidebarFacets();
        renderGuildTable();
      }
    }
  });
}

init();
