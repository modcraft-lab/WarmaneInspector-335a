/* Warmane Raid Inspector — Tauri v2 IPC Bridge (1:1 window.warmaneAPI contract) */
(function () {
  const tauri = window.__TAURI__;
  if (!tauri || !tauri.core || !tauri.event) {
    console.error('[tauriBridge] window.__TAURI__ is unavailable. Check withGlobalTauri in tauri.conf.json.');
    return;
  }

  const { invoke } = tauri.core;
  const { listen } = tauri.event;

  async function call(cmd, args) {
    try {
      return args !== undefined ? await invoke(cmd, args) : await invoke(cmd);
    } catch (err) {
      if (err instanceof Error) throw err;
      const msg = typeof err === 'string' ? err : (err?.message || String(err));
      throw new Error(msg);
    }
  }

  function subscribe(eventName, mapPayload) {
    let unlistenFn = null;
    let disposed = false;
    listen(eventName, (event) => {
      if (!disposed) {
        mapPayload(event.payload);
      }
    })
      .then((fn) => {
        if (disposed) fn();
        else unlistenFn = fn;
      })
      .catch((err) => {
        console.error(`[tauriBridge] listen(${eventName}) error:`, err);
      });

    return () => {
      disposed = true;
      if (unlistenFn) {
        unlistenFn();
        unlistenFn = null;
      }
    };
  }

  window.warmaneAPI = Object.freeze({
    getConfig: () => call('get_config'),
    saveConfig: (patch) => call('save_config', { patch: patch || {} }),
    clearHistory: () => call('clear_history'),
    removeHistoryItem: (name, realm) =>
      call('remove_history_item', { name: String(name ?? ''), realm: String(realm ?? '') }),
    inspectCharacter: (name, realm, force = false, skipHistory = false) =>
      call('inspect_character', {
        name: String(name ?? ''),
        realm: realm ? String(realm) : null,
        force: Boolean(force),
        skipHistory: Boolean(skipHistory),
      }),
    enrichCharacterRaids: (name, realm) =>
      call('enrich_character_raids_cmd', {
        name: String(name ?? ''),
        realm: realm ? String(realm) : null,
      }),
    fetchGuild: (guildName, realm) =>
      call('fetch_guild', {
        guildName: guildName ? String(guildName) : null,
        realm: realm ? String(realm) : null,
      }),
    fetchGuildBossFights: (guildName, realm, force = false) =>
      call('fetch_guild_boss_fights', {
        guildName: guildName ? String(guildName) : null,
        realm: realm ? String(realm) : null,
        force: Boolean(force),
      }),
    fetchBossFightDetails: (fightId, realm) =>
      call('fetch_boss_fight_details', {
        fightId: String(fightId ?? ''),
        realm: realm ? String(realm) : null,
      }),
    saveGuildNote: (realm, guildName, playerName, note) =>
      call('save_guild_note', {
        realm: realm ? String(realm) : null,
        guildName: guildName ? String(guildName) : null,
        playerName: String(playerName ?? ''),
        note: String(note ?? ''),
      }),
    getWowGuildNotes: (guildName, realm) =>
      call('get_wow_guild_notes', {
        guildName: guildName ? String(guildName) : null,
        realm: realm ? String(realm) : null,
      }),
    searchGuilds: (query, realm, live = false) =>
      call('search_guilds', {
        query: String(query ?? ''),
        realm: realm ? String(realm) : null,
        live: Boolean(live),
      }),
    indexRealmGuilds: (realm, force = false) =>
      call('index_realm_guilds', {
        realm: realm ? String(realm) : null,
        force: Boolean(force),
      }),
    searchPlayers: (query, realm, roster = [], live = false) =>
      call('search_players', {
        query: String(query ?? ''),
        realm: realm ? String(realm) : null,
        roster: Array.isArray(roster) ? roster : [],
        live: Boolean(live),
      }),
    fetchSpell: (spellId) => call('fetch_spell', { spellId: Number(spellId) || 0 }),
    fetchItemTooltip: (itemId) => call('fetch_item_tooltip', { itemId: Number(itemId) || 0 }),
    getLootCouncil: () => call('get_loot_council'),
    saveLootCouncil: (patch) => call('save_loot_council', { patch: patch || {} }),
    getRaidPlan: () => call('get_raid_plan'),
    saveRaidPlan: (plan) => call('save_raid_plan', { plan: plan || {} }),
    getArmoryDbStats: (realm, guildName) =>
      call('get_armory_db_stats', {
        realm: realm ? String(realm) : null,
        guildName: guildName ? String(guildName) : null,
      }),
    cleanupArmoryDb: (mode, realm, guildName) =>
      call('cleanup_armory_db', {
        mode: String(mode ?? 'old_pugs'),
        realm: realm ? String(realm) : null,
        guildName: guildName ? String(guildName) : null,
      }),
    getCachedPlayersSummary: (realm) =>
      call('get_cached_players_summary', { realm: realm ? String(realm) : null }),
    syncAddonDb: (guildData, realm) =>
      call('sync_addon_db', {
        guildData: guildData || null,
        realm: realm ? String(realm) : null,
      }),
    selectWowFolder: () => call('select_wow_folder'),
    installWowAddon: (wowPath, guildData, realm) =>
      call('install_wow_addon', {
        wowPath: wowPath ? String(wowPath) : '',
        guildData: guildData || null,
        realm: realm ? String(realm) : null,
      }),
    getRuntimeInfo: () => call('get_runtime_info'),
    batchScanPlayers: (names, realm, guildData, force = false) =>
      call('batch_scan_players', {
        names: Array.isArray(names) ? names : [],
        realm: realm ? String(realm) : null,
        guildData: guildData || null,
        force: Boolean(force),
      }),
    cancelBatchScan: () => call('cancel_batch_scan'),
    windowControl: (action) => call('window_control', { action: String(action ?? '') }),
    copyText: (text) => call('copy_text', { text: String(text ?? '') }),
    readClipboard: () => call('read_clipboard'),
    copyPngToClipboard: (pngBytes) =>
      call('copy_png_to_clipboard', { pngBytes: Array.from(pngBytes || []) }),
    savePngFile: (pngBytes, defaultName) =>
      call('save_png_file', {
        pngBytes: Array.from(pngBytes || []),
        defaultName: String(defaultName ?? 'raid-tactics.png'),
      }),
    openExternal: (url) => call('open_external', { url: String(url ?? '') }),

    onClipboardInspect: (cb) => subscribe('clipboard-inspect', (payload) => cb(payload)),
    onClipboardRaidImport: (cb) => subscribe('clipboard-raid-import', (payload) => cb(payload)),
    onWowWhisper: (cb) => subscribe('wow-whisper', (payload) => cb(payload)),
    onBatchProgress: (cb) => subscribe('batch-progress', (payload) => cb(payload)),
    onRequestClosePrompt: (cb) => subscribe('request-close-prompt', () => cb()),
    onWowGuildNotesUpdated: (cb) => subscribe('wow-guild-notes-updated', () => cb()),
    onCharacterBossKills: (cb) => subscribe('character-boss-kills', (payload) => cb(payload)),
  });
})();
