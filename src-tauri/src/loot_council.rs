use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

pub const DEFAULT_LOOT_RULES_UA: &str = "• 10ppl: Рол MS > OS.\n\
• 25ppl: Рол MS > OS; Консул лут на аксесуари (245+), зброю (271+) та марки Т10 (277).\n\
• BoE з ToC / ToGC 25 не розігруються та продаються на користь банку гільдії.\n\
• Основний спек (MS) вказаний у нотатці гравця; токени (T9, T10) йдуть у пріоритеті на MS.\n\
• За присутності пугів (без анролу): предмет розігрується за MS; якщо виграє гільдія — розподіляється через Консул.";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LootCouncilCatalogItem {
    pub key: &'static str,
    pub name: &'static str,
    pub meta_sub: &'static str,
    pub raid: &'static str,
    pub boss: &'static str,
    pub category: &'static str,
    pub slot_type: &'static str,
    pub normal_ilvl: u32,
    pub heroic_ilvl: u32,
    pub normal_item_id: u32,
    pub heroic_item_id: u32,
    pub related_ids: Vec<u32>,
    pub icon: &'static str,
}

macro_rules! lc_item {
    ($key:expr, $name:expr, $sub:expr, $raid:expr, $boss:expr, $cat:expr, $slot:expr, $nilvl:expr, $hilvl:expr, $nid:expr, $hid:expr, [$($rel:expr),*], $ico:expr) => {
        LootCouncilCatalogItem {
            key: $key,
            name: $name,
            meta_sub: $sub,
            raid: $raid,
            boss: $boss,
            category: $cat,
            slot_type: $slot,
            normal_ilvl: $nilvl,
            heroic_ilvl: $hilvl,
            normal_item_id: $nid,
            heroic_item_id: $hid,
            related_ids: vec![$($rel),*],
            icon: concat!("https://cdn.warmane.com/wotlk/icons/medium/", $ico),
        }
    };
}

pub static LOOT_COUNCIL_ITEMS: LazyLock<Vec<LootCouncilCatalogItem>> = LazyLock::new(|| {
    vec![
        // === RS 25 (Halion Twilight Scales) ===
        lc_item!("sts", "Sharpened Twilight Scale", "Halion • RS 25", "RS25", "Halion", "trinket", "trinket", 271, 284, 54569, 54590, [54590, 54569], "inv_misc_rubysanctum4.jpg"),
        lc_item!("cts", "Charred Twilight Scale", "Halion • RS 25", "RS25", "Halion", "trinket", "trinket", 271, 284, 54572, 54588, [54588, 54572], "inv_misc_rubysanctum2.jpg"),
        lc_item!("gts", "Glowing Twilight Scale", "Halion • RS 25", "RS25", "Halion", "trinket", "trinket", 271, 284, 54573, 54589, [54589, 54573], "inv_misc_rubysanctum1.jpg"),
        lc_item!("pts", "Petrified Twilight Scale", "Halion • RS 25", "RS25", "Halion", "trinket", "trinket", 271, 284, 54571, 54591, [54591, 54571], "inv_misc_rubysanctum3.jpg"),
        // === ICC 25 Trinkets ===
        lc_item!("dbw", "Deathbringer's Will", "Deathbringer Saurfang", "ICC25", "Deathbringer Saurfang", "trinket", "trinket", 264, 277, 50362, 50363, [50363, 50362], "inv_jewelry_trinket_04.jpg"),
        lc_item!("dfo", "Dislodged Foreign Object", "Rotface", "ICC25", "Rotface", "trinket", "trinket", 264, 277, 50353, 50348, [50348, 50353], "inv_jewelry_trinket_01.jpg"),
        lc_item!("phylactery", "Phylactery of the Nameless Lich", "Sindragosa", "ICC25", "Sindragosa", "trinket", "trinket", 264, 277, 50360, 50365, [50365, 50360], "inv_jewelry_trinket_03.jpg"),
        lc_item!("taiaj", "Tiny Abomination in a Jar", "Professor Putricide", "ICC25", "Professor Putricide", "trinket", "trinket", 264, 277, 50351, 50706, [50706, 50351], "inv_alchemy_enchantedvial.jpg"),
        lc_item!("bauble", "Bauble of True Blood", "Blood-Queen Lana'thel", "ICC25", "Blood-Queen Lana'thel", "trinket", "trinket", 264, 277, 50354, 50726, [50726, 50354], "inv_jewelcrafting_gem_28.jpg"),
        lc_item!("abacus", "Althor's Abacus", "Icecrown Gunship Battle", "ICC25", "Icecrown Gunship Battle", "trinket", "trinket", 264, 277, 50359, 50366, [50366, 50359], "inv_jewelry_trinket_02.jpg"),
        lc_item!("fang", "Sindragosa's Flawless Fang", "Sindragosa", "ICC25", "Sindragosa", "trinket", "trinket", 264, 277, 50361, 50364, [50364, 50361], "inv_jewelry_trinket_06.jpg"),
        // === ICC 25 Tier 10 Marks (264 NM / 277 HC) ===
        lc_item!("mark_conq", "Conqueror's Mark of Sanctification", "Paladin / Priest / Warlock", "MARKS", "ICC Wing Bosses / The Lich King", "token", "token", 264, 277, 52025, 52030, [52030, 52025], "ability_paladin_judgementsofthejust.jpg"),
        lc_item!("mark_prot", "Protector's Mark of Sanctification", "Warrior / Hunter / Shaman", "MARKS", "ICC Wing Bosses / The Lich King", "token", "token", 264, 277, 52026, 52029, [52029, 52026], "ability_paladin_judgementsofthejust.jpg"),
        lc_item!("mark_vanq", "Vanquisher's Mark of Sanctification", "DK / Druid / Mage / Rogue", "MARKS", "ICC Wing Bosses / The Lich King", "token", "token", 264, 277, 52027, 52028, [52028, 52027], "ability_paladin_judgementsofthejust.jpg"),
        // === ICC 25 Lich King Weapons (271 NM / 284 HC) ===
        lc_item!("lk_gloren", "Glorenzelg, High-Blade of the Silver Hand", "The Lich King • 2H Sword", "WEAPONS", "The Lich King", "weapon", "weapon", 271, 284, 50070, 50730, [50730, 50070], "inv_sword_153.jpg"),
        lc_item!("lk_terenas", "Royal Scepter of Terenas II", "The Lich King • 1H Mace", "WEAPONS", "The Lich King", "weapon", "weapon", 271, 284, 50428, 50734, [50734, 50428], "inv_mace_115.jpg"),
        lc_item!("lk_bloodsurge", "Bloodsurge, Kel'Thuzad's Blade of Agony", "The Lich King • 1H Sword", "WEAPONS", "The Lich King", "weapon", "weapon", 271, 284, 50427, 50732, [50732, 50427], "inv_sword_150.jpg"),
        lc_item!("lk_falinrush", "Fal'inrush, Defender of Quel'thalas", "The Lich King • Crossbow", "WEAPONS", "The Lich King", "weapon", "weapon", 271, 284, 49981, 50733, [50733, 49981], "inv_weapon_crossbow_38.jpg"),
        lc_item!("lk_oathbinder", "Oathbinder, Charge of the Ranger-General", "The Lich King • Polearm", "WEAPONS", "The Lich King", "weapon", "weapon", 271, 284, 50425, 50735, [50735, 50425], "inv_weapon_staff_109.jpg"),
        lc_item!("lk_havoc", "Havoc's Call, Blade of Lordaeron Kings", "The Lich King • 1H Axe", "WEAPONS", "The Lich King", "weapon", "weapon", 271, 284, 50012, 50737, [50737, 50012], "inv_axe_113.jpg"),
        lc_item!("lk_archus", "Archus, Greatstaff of Antonidas", "The Lich King • Staff", "WEAPONS", "The Lich King", "weapon", "weapon", 271, 284, 50429, 50731, [50731, 50429], "inv_staff_108.jpg"),
        lc_item!("lk_mithrios", "Mithrios, Bronzebeard's Legacy", "The Lich King • 1H Mace", "WEAPONS", "The Lich King", "weapon", "weapon", 271, 284, 49997, 50738, [50738, 49997], "inv_mace_117.jpg"),
        lc_item!("lk_heavens", "Heaven's Fall, Kryss of a Thousand Lies", "The Lich King • Dagger", "WEAPONS", "The Lich King", "weapon", "weapon", 271, 284, 50426, 50736, [50736, 50426], "inv_weapon_shortblade_104.jpg"),
        // === ToC / ToGC 25 Trinkets (245 NM / 258 HC) ===
        lc_item!("toc_choice", "Death's Choice / Verdict", "Twin Val'kyr • ToC 25", "TOGC25", "Twin Val'kyr", "trinket", "trinket", 245, 258, 47303, 47464, [47464, 47303, 47131, 47115], "inv_misc_bone_skull_02.jpg"),
        lc_item!("toc_solace", "Solace of the Fallen / Defeated", "Lord Jaraxxus • ToC 25", "TOGC25", "Lord Jaraxxus", "trinket", "trinket", 245, 258, 47271, 47432, [47432, 47271, 47059, 47041], "achievement_dungeon_ulduar77_25man.jpg"),
        lc_item!("toc_reign", "Reign of the Dead / Unliving", "Anub'arak • ToC 25", "TOGC25", "Anub'arak", "trinket", "trinket", 245, 258, 47316, 47477, [47477, 47316, 47188, 47182], "inv_crown_13.jpg"),
        lc_item!("toc_scarab", "Satrina's Scarab / Juggernaut's Vitality", "Northrend Beasts • ToC 25", "TOGC25", "Northrend Beasts", "trinket", "trinket", 245, 258, 47290, 47451, [47451, 47290, 47088, 47080], "inv_scarab_crystal.jpg"),
    ]
});
