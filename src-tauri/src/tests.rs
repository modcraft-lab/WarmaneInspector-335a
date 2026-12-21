use crate::addon_sync::{read_wow_guild_saved_roster, write_addon_sync_db};
use crate::armory::{build_roster_enrichment, detect_pvp_item, fetch_guild, inspect_character, sanitize_tooltip_html};
use crate::audit::{classify_gem_quality, run_raid_audit};
use crate::gearscore::calculate_character_gear_score;
use crate::loot_council::LOOT_COUNCIL_ITEMS;
use crate::paths::get_all_wow_paths;
use crate::store::{EquipmentSlot, GemInfo, Store};
use crate::win32_bridge::decode_beacon_row;

#[test]
fn test_loot_council_catalog_and_gems_and_beacon() {
    // 1. Loot Council catalog: exact 27 curated items with Normal & Heroic IDs
    assert_eq!(LOOT_COUNCIL_ITEMS.len(), 27);
    assert_eq!(LOOT_COUNCIL_ITEMS[0].key, "sts");
    assert_eq!(LOOT_COUNCIL_ITEMS[0].normal_item_id, 54569);
    assert_eq!(LOOT_COUNCIL_ITEMS[0].heroic_item_id, 54590);

    // 2. WotLK 3.3.5a gem classification smart exceptions
    assert_eq!(
        classify_gem_quality(&GemInfo {
            text: "+21 Critical Strike Rating and 3% Increased Critical Damage".into(),
            icon: "inv_jewelcrafting_icediamond_02".into(),
            tier: None
        }),
        "meta"
    );
    assert_eq!(
        classify_gem_quality(&GemInfo {
            text: "+34 Armor Penetration Rating".into(),
            icon: "inv_jewelcrafting_dragonseye05".into(),
            tier: None
        }),
        "jc-epic"
    );
    assert_eq!(
        classify_gem_quality(&GemInfo {
            text: "+10 All Stats".into(),
            icon: "inv_misc_gem_pearl_12".into(),
            tier: None
        }),
        "epic"
    );
    assert_eq!(
        classify_gem_quality(&GemInfo {
            text: "+16 Strength".into(),
            icon: "inv_jewelcrafting_gem_28".into(),
            tier: None
        }),
        "rare"
    );

    // 3. Tooltip sanitizer strips XSS while keeping WoW formatting
    let dirty = r#"<script>alert(1)</script><table onclick="evil()"><tr><td><b class="q5">Shadowmourne</b></td></tr></table>"#;
    let clean = sanitize_tooltip_html(dirty);
    assert!(!clean.contains("script"));
    assert!(!clean.contains("onclick"));
    assert!(clean.contains(r#"<b class="q5">Shadowmourne</b>"#));

    // 4. GearScoreLite Titan's Grip & 2H calculation
    let mut slots = vec![EquipmentSlot {
        slot_key: "mainhand".into(),
        item_id: Some(50730),
        quality: 4,
        ilvl: 284,
        slot_label: "Two-Hand".into(),
        armor_type: "Sword".into(),
        ..Default::default()
    }];
    let gs = calculate_character_gear_score(&mut slots, "Warrior");
    assert!(gs.gear_score > 1000, "284 2H GS should be >1000, got {}", gs.gear_score);

    // 5. RGB Pixel Beacon roundtrip (simulating WoW 3.3.5a WarmaneInspector.lua v3.3 strip)
    let width = 1200usize;
    let mut buf = vec![0u8; width * 8 * 4];
    let cell_w = 8usize;
    let set_cell = |buf: &mut [u8], cell_idx: usize, r: u8, g: u8, b: u8| {
        for y in 0..8 {
            for dx in 0..cell_w {
                let x = cell_idx * cell_w + dx;
                let off = (y * width + x) * 4;
                buf[off] = b;
                buf[off + 1] = g;
                buf[off + 2] = r;
                buf[off + 3] = 255;
            }
        }
    };
    let write_byte = |buf: &mut [u8], start_cell: usize, val: u8| {
        let bits: [u8; 8] = [
            (val >> 7) & 1,
            (val >> 6) & 1,
            (val >> 5) & 1,
            (val >> 4) & 1,
            (val >> 3) & 1,
            (val >> 2) & 1,
            (val >> 1) & 1,
            val & 1,
        ];
        let chk = 1 - bits[7];
        set_cell(buf, start_cell, bits[0] * 255, bits[1] * 255, bits[2] * 255);
        set_cell(buf, start_cell + 1, bits[3] * 255, bits[4] * 255, bits[5] * 255);
        set_cell(buf, start_cell + 2, bits[6] * 255, bits[7] * 255, chk * 255);
    };

    // Preamble: M, C, Y, G
    set_cell(&mut buf, 0, 255, 0, 255);
    set_cell(&mut buf, 1, 0, 255, 255);
    set_cell(&mut buf, 2, 255, 255, 0);
    set_cell(&mut buf, 3, 0, 255, 0);

    let payload = b"Arthas:L";
    write_byte(&mut buf, 4, payload.len() as u8);
    let mut csum: u32 = ((payload.len() as u32) * 31) % 256;
    for (i, &b) in payload.iter().enumerate() {
        write_byte(&mut buf, 4 + (i + 1) * 3, b);
        csum = (csum * 31 + (b as u32) + ((i + 1) as u32)) % 256;
    }
    csum = (csum + 165) % 256;
    write_byte(&mut buf, 4 + (payload.len() + 1) * 3, csum as u8);
    let end_idx = 4 + (payload.len() + 2) * 3;
    set_cell(&mut buf, end_idx, 255, 0, 255);
    set_cell(&mut buf, end_idx + 1, 0, 255, 255);

    let decoded = decode_beacon_row(&buf, 3, width).expect("Beacon should decode cleanly");
    assert_eq!(decoded.0, "Arthas");
    assert_eq!(decoded.1, "Lordaeron");
    println!("Beacon roundtrip OK: {:?}", decoded);

    // 6. Verify Raid Plan SyncDB Lua serialization
    let store = Store::new();
    let prev_plan = store.get_raid_plan();
    let sample_plan = crate::store::RaidPlanState {
        title: "ICC 25 HC Test".into(),
        size: 25,
        realm: "Lordaeron".into(),
        updated_at: 123456,
        members: vec![crate::store::RaidPlanMember {
            name: "Galava".into(),
            realm: "Lordaeron".into(),
            class_name: "Warrior".into(),
            spec: "Protection".into(),
            role: "tank".into(),
            group: 1,
            gs: 6081,
            ..Default::default()
        }],
        tactics: serde_json::json!({ "activeBoss": "bql" }),
    };
    let saved = store.save_raid_plan(sample_plan);
    assert_eq!(saved.members.len(), 1);
    assert_eq!(saved.tactics["activeBoss"], "bql");
    let temp_wow = std::env::temp_dir().join("wi_tauri_raidplan_test");
    let _ = std::fs::create_dir_all(temp_wow.join("Interface"));
    let sync_res = write_addon_sync_db(&store, &temp_wow, None, "Lordaeron")
        .expect("write_addon_sync_db with raidPlan failed");
    let lua_text = std::fs::read_to_string(&sync_res.file_path).expect("read SyncDB.lua");
    assert!(lua_text.contains("raidPlan = {"));
    assert!(lua_text.contains("name=\"Galava\""));
    assert!(lua_text.contains("role=\"T\", group=1, gs=6081"));
    // 7. PvP item detection: ignore PvP enchants/gems on PvE items, detect real PvP items
    let t10_helm_with_pvp_enchant = r#"<table><tr><td><b class="q4">Sanctified Frost Witch's Headpiece</b><br />Binds when picked up<br /><table width="100%"><tr><td>Head</td><th>Mail</th></tr></table>1200 Armor<br />+123 Stamina<br />+123 Intellect<br /><span class="q2">+29 Spell Power and +20 Resilience Rating</span><br /><span class="socket">+21 Intellect and Chance to restore mana on spellcast</span><br /><span class="socket">+10 Haste Rating and +5 Mana every 5 seconds</span><br /><span class="q2">Socket Bonus: +9 Spell Power</span><br />Item Level 264<br /></td></tr></table><table><tr><td><span class="q2">Equip: <a href="?spell=1" class="q2">Improves spell power by 161.</a></span><br /><span class="q2">Equip: <a href="?spell=2" class="q2">Increases your critical strike rating by <!--rtg32-->100<!--/rtg32-->.</a></span></td></tr></table>"#;
    assert!(
        !detect_pvp_item(t10_helm_with_pvp_enchant, "Sanctified Frost Witch's Headpiece"),
        "T10 PvE helm with PvP head enchant must NOT be detected as a PvP item"
    );

    let pve_chest_with_pvp_gem = r#"<table><tr><td><b class="q4">Sanctified Frost Witch's Tunic</b><br /><span class="socket">+20 Resilience Rating</span><br />Item Level 264</td></tr></table><table><tr><td><span class="q2">Equip: Improves spell power by 161.</span></td></tr></table>"#;
    assert!(
        !detect_pvp_item(pve_chest_with_pvp_gem, "Sanctified Frost Witch's Tunic"),
        "PvE item with PvP gem must NOT be detected as a PvP item"
    );

    let wg_pvp_trinket = r#"<table><tr><td><b class="q4">Anvil of Titans</b><br />Item Level 200</td></tr></table><table><tr><td><span class="q2">Equip: <a href="?spell=1" class="q2">Improves resilience rating by <!--rtg35-->84<!--/rtg35-->.</a></span></td></tr></table>"#;
    assert!(
        detect_pvp_item(wg_pvp_trinket, "Anvil of Titans"),
        "Wintergrasp PvP trinket with Equip resilience must be detected as PvP"
    );

    let wrathful_helm = r#"<table><tr><td><b class="q4">Wrathful Gladiator's Ringmail Helm</b><br />Item Level 270</td></tr></table><table><tr><td><span class="q2">Equip: Increases your resilience rating by 112.</span></td></tr></table>"#;
    assert!(
        detect_pvp_item(wrathful_helm, "Wrathful Gladiator's Ringmail Helm"),
        "Wrathful Gladiator helm must be detected as PvP"
    );

    // End-to-end raid audit check: T10 helm with stale is_pvp=true self-heals to 0 PvP items + info note
    let mut sham = crate::store::CharacterData {
        name: "Haribo".into(),
        realm: "Lordaeron".into(),
        class_name: "Shaman".into(),
        level: 80,
        equipment: vec![EquipmentSlot {
            slot_key: "head".into(),
            item_id: Some(51247),
            name: "Sanctified Frost Witch's Headpiece".into(),
            quality: 4,
            ilvl: 264,
            slot_label: "Head".into(),
            armor_type: "Mail".into(),
            enchant_id: Some(3797),
            enchant_text: "+29 Spell Power and +20 Resilience Rating".into(),
            gems: vec![
                GemInfo {
                    text: "+21 Intellect and Chance to restore mana on spellcast".into(),
                    icon: "inv_jewelcrafting_icediamond_02".into(),
                    tier: None,
                },
                GemInfo {
                    text: "+10 Haste Rating and +5 Mana every 5 seconds".into(),
                    icon: "inv_jewelcrafting_gem_40".into(),
                    tier: None,
                },
            ],
            empty_sockets: 0,
            base_sockets: 2,
            is_pvp: true, // simulate stale cache flag
            tooltip_html: t10_helm_with_pvp_enchant.into(),
            ..Default::default()
        }],
        ..Default::default()
    };
    let sham_audit = run_raid_audit(&mut sham);
    assert_eq!(sham_audit.summary.pvp_items, 0, "T10 helm with PvP enchant must count as 0 PvP items");
    assert!(!sham.equipment[0].is_pvp, "Stale is_pvp flag on T10 helm must self-heal to false");
    assert!(
        !sham.equipment[0].audit_flags.iter().any(|f| f.code == "PVP"),
        "T10 helm must not receive PVP badge"
    );
    assert!(
        sham_audit.warnings.iter().any(|w| w.severity == "info" && w.text.contains("PvP-чарка")),
        "Audit should include a non-penalizing info note about the PvP enchant"
    );

    // 8. WIRAID clipboard detector: accepts valid addon matrix export, rejects WIPLAN2 loop-back
    assert!(crate::is_wow_raid_export_clipboard(
        "WIRAID;Lordaeron;25;Icecrown Citadel 25 HC;Drimot:Paladin:T:1:6150:Protection,Noctaire:Shaman:H:5:5360:Restoration"
    ));
    assert!(!crate::is_wow_raid_export_clipboard(
        "WIPLAN2;ICC 25 HC;25;Drimot:Paladin:T:1:6150:Protection"
    ));
    assert!(!crate::is_wow_raid_export_clipboard("WIRAID;broken"));

    // Restore user's previous raid plan so test never leaves test data in dist-portable/data
    store.save_raid_plan(prev_plan);
    let _ = std::fs::remove_dir_all(&temp_wow);
}

#[tokio::test]
async fn test_live_store_guild_inspect_and_syncdb() {
    let store = Store::new();
    let cfg = store.get_config();
    println!("Loaded config defaultGuild='{}', defaultRealm='{}'", cfg.default_guild, cfg.default_realm);

    // 1. Verify existing 34 MB cache.json loads cleanly
    let cached_players = store.get_all_cached_players("Lordaeron");
    println!("Loaded {} cached Lordaeron players from existing cache.json!", cached_players.len());
    assert!(!cached_players.is_empty(), "Expected existing cached players in data/cache.json");

    // 2. Verify audit runs cleanly on cached player
    let mut sample = cached_players[0].clone();
    let audit_res = run_raid_audit(&mut sample);
    println!(
        "Sample cached player: {} ({}) -> {} GS, Audit {} ({}%)",
        sample.name, sample.class_name, sample.gear_score, audit_res.grade, audit_res.score
    );

    // 3. Live Guild fetch with ranks & faction
    let guild = fetch_guild(&store, "MoIon Labe", "Lordaeron")
        .await
        .expect("Live fetch_guild('MoIon Labe', 'Lordaeron') failed");
    println!(
        "Fetched guild <{}> ({}) faction='{}', members={}, ranks={:?}",
        guild.name, guild.realm, guild.faction, guild.roster.len(), guild.ranks
    );
    assert!(!guild.roster.is_empty());
    assert!(!guild.ranks.is_empty(), "Guild ranks from HTML must not be empty");

    // 4. Live Character inspect (force=true to test real Armory + CoT HTTP pipeline, skip_history=true so we don't pollute user's history!)
    let target_member = guild
        .roster
        .iter()
        .find(|m| m.level == 80)
        .expect("Expected lvl 80 guild member");
    let ch = inspect_character(&store, &target_member.name, "Lordaeron", true, true, false)
        .await
        .expect("Live inspect_character failed");
    println!(
        "Live inspected {} ({} {}): {} GS, iLvl {}, Grade {} ({}%), Badges={:?}",
        ch.name,
        ch.race,
        ch.class_name,
        ch.gear_score,
        ch.avg_ilvl,
        ch.audit.grade,
        ch.audit.score,
        ch.raid_progression
            .as_ref()
            .map(|r| r.badges.iter().map(|b| b.tag.clone()).collect::<Vec<_>>())
    );
    assert!(ch.gear_score > 0);
    let enrich = build_roster_enrichment(Some(&ch), &ch.class_name);
    assert_eq!(enrich.cached_gs, Some(ch.gear_score));

    // 5. Verify SavedVariables reader & SyncDB.lua writer in temp dir (and check real WoW paths)
    let wow_paths = get_all_wow_paths(&cfg.wow_path);
    println!("Detected WoW client paths: {:?}", wow_paths);
    let _ = read_wow_guild_saved_roster(&wow_paths, &guild.name, "Lordaeron");

    let temp_wow = std::env::temp_dir().join("wi_tauri_test_wow");
    let _ = std::fs::create_dir_all(temp_wow.join("Interface"));
    let guild_val = serde_json::to_value(&guild).ok();
    let sync_res = write_addon_sync_db(&store, &temp_wow, guild_val.as_ref(), "Lordaeron")
        .expect("write_addon_sync_db failed");
    println!(
        "Generated SyncDB.lua: totalPlayers={}, detailedPlayers={}",
        sync_res.total_players,
        sync_res.detailed_players
    );
    assert!(sync_res.total_players >= guild.roster.len());
    let _ = std::fs::remove_dir_all(&temp_wow);
}

#[tokio::test]
async fn test_boss_kills_and_guild_fights() {
    let store = Store::new();

    // 1. Live Boss Kill Counters via inspect_character + on-demand enrich_character_raids
    let mut ch = inspect_character(&store, "Holyhope", "Lordaeron", false, true, false)
        .await
        .expect("inspect_character Holyhope failed");
    if ch.boss_kills.is_none() {
        let enriched = crate::armory::enrich_character_raids(&store, &ch.name, &ch.realm)
            .await
            .expect("enrich_character_raids failed");
        ch.raid_progression = Some(enriched.raid_progression);
        ch.boss_kills = Some(enriched.boss_kills);
    }
    let bk = ch.boss_kills.as_ref().expect("boss_kills should be populated");
    let icc = bk.raids.get("icc").expect("icc kills group missing");
    println!(
        "Holyhope Boss Kills: ICC total={}, ToC total={}, key_kills={:?}",
        icc.total_kills,
        bk.raids.get("toc").map(|r| r.total_kills).unwrap_or(0),
        bk.key_kills
    );
    assert!(icc.total_kills > 0, "Expected Holyhope to have >0 ICC kills");

    // 2. Live Guild Boss Fights (<MoIon Labe>)
    let gf = crate::armory::fetch_guild_boss_fights("MoIon Labe", "Lordaeron", true)
        .await
        .expect("fetch_guild_boss_fights failed");
    println!(
        "Guild <{}> boss fights: count={}, pve_points={}, newest={:?}",
        gf.guild_name,
        gf.fights.len(),
        gf.pve_points,
        gf.fights.first().map(|f| (&f.encounter, &f.mode_short, &f.duration, &f.date))
    );
    assert!(!gf.fights.is_empty(), "Expected MoIon Labe to have boss fights");
    assert!(gf.pve_points > 0, "Expected pve_points > 0");

    // 3. Live Fight Details (participants + achievements)
    let first_id = &gf.fights[0].fight_id;
    let details = crate::armory::fetch_boss_fight_details(&store, first_id, "Lordaeron")
        .await
        .expect("fetch_boss_fight_details failed");
    println!(
        "Fight #{} ({}, {}, {}): participants={}, achievements={}",
        details.fight_id,
        details.encounter,
        details.rank,
        details.duration,
        details.participants.len(),
        details.achievements.len()
    );
    assert!(
        details.participants.len() >= 8,
        "Expected >= 8 participants in fight"
    );
}

#[tokio::test]
async fn test_consecutive_uncached_inspects_timing() {
    let store = Store::new();
    store.ensure_warm();

    // Test 5 consecutive forced live inspects (including pause between #2 and #3 to test HTTP/2 idle keep-alive!)
    let targets = ["Yauj", "Gottisttot", "Cheaptrick", "Kakosmpelas", "Cuinnt"];
    for (idx, name) in targets.iter().enumerate() {
        if idx == 2 {
            tokio::time::sleep(std::time::Duration::from_secs(3)).await;
        }
        let t0 = std::time::Instant::now();
        let ch = inspect_character(&store, name, "Lordaeron", true, true, false)
            .await
            .unwrap_or_else(|e| panic!("Consecutive inspect #{} ({}) failed: {}", idx + 1, name, e));
        let ms = t0.elapsed().as_millis();
        println!(
            "Consecutive LIVE inspect #{} ({}): {}ms -> {} GS, Audit {} ({}%), Badges={}",
            idx + 1,
            ch.name,
            ms,
            ch.gear_score,
            ch.audit.grade,
            ch.audit.score,
            ch.raid_progression.as_ref().map(|r| r.badges.len()).unwrap_or(0)
        );
        assert!(ch.gear_score > 0);
        assert!(
            ms < 3500,
            "Expected consecutive inspect #{} ({}) to finish in <3500ms, took {}ms",
            idx + 1,
            name,
            ms
        );
    }
}

#[test]
fn test_parse_single_spec_talents_html() {
    // Warmane Armory omits .talent-spec-switch for characters without Dual Talent Specialization
    let html = r#"
    <div id="spec-0">
      <div class="talent-frame">
        <div class="talent-tree-info" style="background-image:url('//cdn.warmane.com/wotlk/icons/small/spell_nature_lightning.jpg')">
          <span>Elemental</span><span>19</span>
        </div>
        <div class="tier">
          <a class="talent col-1" href="//wotlk.cavernoftime.com/spell=16039" style="background-image:url('//cdn.warmane.com/wotlk/icons/medium/spell_fire_fireball.jpg')">
            <div class="talent-points max">5/5</div>
          </a>
        </div>
      </div>
      <div class="talent-frame">
        <div class="talent-tree-info" style="background-image:url('//cdn.warmane.com/wotlk/icons/small/spell_nature_lightningshield.jpg')">
          <span>Enhancement</span><span>52</span>
        </div>
      </div>
      <div class="talent-frame">
        <div class="talent-tree-info" style="background-image:url('//cdn.warmane.com/wotlk/icons/small/spell_nature_magicimmunity.jpg')">
          <span>Restoration</span><span>0</span>
        </div>
      </div>
    </div>
    <div class="character-glyphs">
      <div data-glyphs="0">
        <div class="glyph major"><a href="//wotlk.cavernoftime.com/spell=55453">Glyph of Stormstrike</a></div>
        <div class="glyph minor"><a href="//wotlk.cavernoftime.com/spell=58058">Glyph of Water Walking</a></div>
      </div>
    </div>
    "#;
    let specs = crate::armory::parse_talents_html(html);
    assert_eq!(specs.len(), 1);
    assert!(specs[0].active);
    assert_eq!(specs[0].name, "Enhancement");
    assert_eq!(specs[0].trees.len(), 3);
    assert_eq!(specs[0].trees[0].points, 19);
    assert_eq!(specs[0].trees[1].points, 52);
    assert_eq!(specs[0].trees[2].points, 0);
    assert_eq!(specs[0].glyphs.major.len(), 1);
    assert_eq!(specs[0].glyphs.minor.len(), 1);
}

#[test]
fn test_all_30_wotlk_specs_roles_and_hybrids() {
    use crate::armory::{extract_character_utilities, infer_character_role, infer_spec_role};
    use crate::store::{CharacterData, TalentNode, TalentSpec, TalentTree};

    // Verify all 10 classes x 3 specs = 30 specs
    let cases = [
        // Warrior
        ("Warrior", "Protection", "tank"),
        ("Warrior", "Fury", "melee"),
        ("Warrior", "Arms", "melee"),
        // Paladin
        ("Paladin", "Protection", "tank"),
        ("Paladin", "Holy", "healer"),
        ("Paladin", "Retribution", "melee"),
        // Death Knight
        ("Death Knight", "Blood", "tank"),
        ("Death Knight", "Frost", "melee"),
        ("Death Knight", "Unholy", "melee"),
        // Druid
        ("Druid", "Balance", "ranged"),
        ("Druid", "Feral Combat", "melee"),
        ("Druid", "Restoration", "healer"),
        // Shaman
        ("Shaman", "Elemental", "ranged"),
        ("Shaman", "Enhancement", "melee"),
        ("Shaman", "Restoration", "healer"),
        // Priest
        ("Priest", "Discipline", "healer"),
        ("Priest", "Holy", "healer"),
        ("Priest", "Shadow", "ranged"),
        // Rogue
        ("Rogue", "Assassination", "melee"),
        ("Rogue", "Combat", "melee"),
        ("Rogue", "Subtlety", "melee"),
        // Hunter
        ("Hunter", "Beast Mastery", "ranged"),
        ("Hunter", "Marksmanship", "ranged"),
        ("Hunter", "Survival", "ranged"),
        // Mage (Frost Mage MUST be ranged, never confused with Frost DK!)
        ("Mage", "Arcane", "ranged"),
        ("Mage", "Fire", "ranged"),
        ("Mage", "Frost", "ranged"),
        // Warlock
        ("Warlock", "Affliction", "ranged"),
        ("Warlock", "Demonology", "ranged"),
        ("Warlock", "Destruction", "ranged"),
    ];
    for (cls, sp, expected) in cases {
        assert_eq!(
            infer_spec_role(cls, sp),
            expected,
            "Mismatch for {} / {}",
            cls,
            sp
        );
    }

    // Balance Druid in Moonkin Form (18.6k armor) MUST remain ranged, NEVER tank
    let mut moonkin = CharacterData::default();
    moonkin.class_name = "Druid".into();
    moonkin.stats.defense.armor = "18684".into();
    moonkin.talent_specs.push(TalentSpec {
        active: true,
        name: "Balance".into(),
        ..Default::default()
    });
    assert_eq!(infer_character_role(&moonkin), "ranged");

    // Feral Druid Bear Tank (Protector of the Pack 3/3) -> tank
    let mut bear = CharacterData::default();
    bear.class_name = "Druid".into();
    bear.talent_specs.push(TalentSpec {
        active: true,
        name: "Feral Combat".into(),
        trees: vec![TalentTree {
            name: "Feral Combat".into(),
            points: 55,
            icon: String::new(),
            tiers: vec![vec![TalentNode {
                tier: 6,
                col: 0,
                spell_id: Some(57877),
                icon: "ability_druid_challangingroar.jpg".into(),
                current: 3,
                max: 3,
                is_max: true,
                is_disabled: false,
            }]],
        }],
        ..Default::default()
    });
    assert_eq!(infer_character_role(&bear), "tank");

    // Feral Druid Cat DPS (no Bear talents) -> melee
    let mut cat = CharacterData::default();
    cat.class_name = "Druid".into();
    cat.stats.defense.armor = "8786".into();
    cat.talent_specs.push(TalentSpec {
        active: true,
        name: "Feral Combat".into(),
        trees: vec![TalentTree {
            name: "Feral Combat".into(),
            points: 53,
            icon: String::new(),
            tiers: vec![vec![TalentNode {
                tier: 9,
                col: 2,
                spell_id: Some(63503),
                icon: "ability_druid_rake.jpg".into(),
                current: 1,
                max: 1,
                is_max: true,
                is_disabled: false,
            }]],
        }],
        ..Default::default()
    });
    assert_eq!(infer_character_role(&cat), "melee");

    // Blood DPS DK (51/0/20, low armor/avoidance) -> melee; Blood Tank DK -> tank
    let mut blood_dps = CharacterData::default();
    blood_dps.class_name = "Death Knight".into();
    blood_dps.stats.defense.armor = "16200".into();
    blood_dps.stats.defense.dodge = "8.5%".into();
    blood_dps.stats.defense.parry = "14.2%".into();
    blood_dps.talent_specs.push(TalentSpec {
        active: true,
        name: "Blood".into(),
        trees: vec![
            TalentTree { name: "Blood".into(), points: 51, ..Default::default() },
            TalentTree { name: "Frost".into(), points: 0, ..Default::default() },
            TalentTree { name: "Unholy".into(), points: 20, ..Default::default() },
        ],
        ..Default::default()
    });
    assert_eq!(infer_character_role(&blood_dps), "melee");

    let mut frost_tank = CharacterData::default();
    frost_tank.class_name = "Death Knight".into();
    frost_tank.stats.defense.armor = "31500".into();
    frost_tank.stats.defense.dodge = "22.0%".into();
    frost_tank.stats.defense.parry = "20.5%".into();
    frost_tank.stats.attributes.stamina = "3600".into();
    frost_tank.talent_specs.push(TalentSpec {
        active: true,
        name: "Frost".into(),
        ..Default::default()
    });
    assert_eq!(infer_character_role(&frost_tank), "tank");

    // DW Frost DPS (3/53/15 like Firaell) with real scraped DPS nodes (Subversion 49491 + Killing Machine 51130)
    // AND stale Blood-tank Armory stats MUST still be melee, NEVER tank!
    let mut frost_dps_stale_stats = CharacterData::default();
    frost_dps_stale_stats.class_name = "Death Knight".into();
    frost_dps_stale_stats.stats.defense.armor = "35207".into();
    frost_dps_stale_stats.stats.defense.dodge = "22.52%".into();
    frost_dps_stale_stats.stats.defense.parry = "21.42%".into();
    frost_dps_stale_stats.stats.attributes.stamina = "4043".into();
    frost_dps_stale_stats.talent_specs.push(TalentSpec {
        active: true,
        name: "Frost".into(),
        trees: vec![
            TalentTree {
                name: "Blood".into(),
                points: 3,
                tiers: vec![vec![TalentNode {
                    tier: 0,
                    col: 1,
                    spell_id: Some(49491), // Subversion (Blood DPS, NOT Blade Barrier!)
                    icon: "spell_deathknight_subversion.jpg".into(),
                    current: 3,
                    max: 3,
                    is_max: true,
                    is_disabled: false,
                }]],
                ..Default::default()
            },
            TalentTree {
                name: "Frost".into(),
                points: 53,
                tiers: vec![vec![TalentNode {
                    tier: 3,
                    col: 1,
                    spell_id: Some(51130), // Killing Machine (Frost DPS, NOT Frigid Dreadplate!)
                    icon: "inv_sword_122.jpg".into(),
                    current: 5,
                    max: 5,
                    is_max: true,
                    is_disabled: false,
                }]],
                ..Default::default()
            },
            TalentTree { name: "Unholy".into(), points: 15, ..Default::default() },
        ],
        ..Default::default()
    });
    assert_eq!(infer_character_role(&frost_dps_stale_stats), "melee");

    // Paladin utilities: Holy 51/20/0 has AM + DSac; Prot 0/55/16 has DSac only; Ret 11/5/55 has AM only
    let mut hpal = CharacterData::default();
    hpal.class_name = "Paladin".into();
    hpal.talent_specs.push(TalentSpec {
        active: true,
        name: "Holy".into(),
        trees: vec![TalentTree {
            name: "Holy".into(),
            points: 51,
            icon: String::new(),
            tiers: vec![vec![
                TalentNode {
                    tier: 2,
                    col: 0,
                    spell_id: Some(31821),
                    icon: "spell_holy_auramastery.jpg".into(),
                    current: 1,
                    max: 1,
                    is_max: true,
                    is_disabled: false,
                },
                TalentNode {
                    tier: 2,
                    col: 0,
                    spell_id: Some(64205),
                    icon: "spell_holy_powerwordbarrier.jpg".into(),
                    current: 1,
                    max: 1,
                    is_max: true,
                    is_disabled: false,
                },
            ]],
        }],
        ..Default::default()
    });
    let hpal_u = extract_character_utilities(&hpal);
    assert!(hpal_u.am && hpal_u.dsac && hpal_u.has_talents);

    let mut enh = CharacterData::default();
    enh.class_name = "Shaman".into();
    enh.talent_specs.push(TalentSpec {
        active: true,
        name: "Enhancement".into(),
        ..Default::default()
    });
    assert!(!extract_character_utilities(&enh).mana_tide);
}
