use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GsColor {
    pub hex: String,
    pub description: String,
}

#[derive(Debug, Clone)]
pub struct GsSummary {
    pub gear_score: u32,
    pub avg_ilvl: f64,
    pub color: GsColor,
}

pub fn slot_mod_for_inv_type(inv_type: &str) -> Option<f64> {
    match inv_type {
        "INVTYPE_RELIC" => Some(0.3164),
        "INVTYPE_TRINKET" => Some(0.5625),
        "INVTYPE_2HWEAPON" => Some(2.0000),
        "INVTYPE_WEAPONMAINHAND" => Some(1.0000),
        "INVTYPE_WEAPONOFFHAND" => Some(1.0000),
        "INVTYPE_RANGED" => Some(0.3164),
        "INVTYPE_THROWN" => Some(0.3164),
        "INVTYPE_RANGEDRIGHT" => Some(0.3164),
        "INVTYPE_SHIELD" => Some(1.0000),
        "INVTYPE_WEAPON" => Some(1.0000),
        "INVTYPE_HOLDABLE" => Some(1.0000),
        "INVTYPE_HEAD" => Some(1.0000),
        "INVTYPE_NECK" => Some(0.5625),
        "INVTYPE_SHOULDER" => Some(0.7500),
        "INVTYPE_CHEST" => Some(1.0000),
        "INVTYPE_ROBE" => Some(1.0000),
        "INVTYPE_WAIST" => Some(0.7500),
        "INVTYPE_LEGS" => Some(1.0000),
        "INVTYPE_FEET" => Some(0.7500),
        "INVTYPE_WRIST" => Some(0.5625),
        "INVTYPE_HAND" => Some(0.7500),
        "INVTYPE_FINGER" => Some(0.5625),
        "INVTYPE_CLOAK" => Some(0.5625),
        "INVTYPE_BODY" => Some(0.0000),
        "INVTYPE_TABARD" => Some(0.0000),
        _ => None,
    }
}

pub fn resolve_inv_type(slot_label: &str, armor_type: &str, slot_key: &str) -> Option<&'static str> {
    let norm = slot_label.trim().to_lowercase();
    let sub = armor_type.trim().to_lowercase();

    if norm == "ranged" && (sub == "wand" || sub == "gun" || sub == "crossbow") {
        return Some(if sub == "wand" {
            "INVTYPE_RANGEDRIGHT"
        } else {
            "INVTYPE_RANGED"
        });
    }
    if norm == "off hand" && sub == "shield" {
        return Some("INVTYPE_SHIELD");
    }

    match norm.as_str() {
        "head" => return Some("INVTYPE_HEAD"),
        "neck" => return Some("INVTYPE_NECK"),
        "shoulder" => return Some("INVTYPE_SHOULDER"),
        "back" => return Some("INVTYPE_CLOAK"),
        "chest" => return Some("INVTYPE_CHEST"),
        "shirt" => return Some("INVTYPE_BODY"),
        "tabard" => return Some("INVTYPE_TABARD"),
        "wrist" => return Some("INVTYPE_WRIST"),
        "hands" => return Some("INVTYPE_HAND"),
        "waist" => return Some("INVTYPE_WAIST"),
        "legs" => return Some("INVTYPE_LEGS"),
        "feet" => return Some("INVTYPE_FEET"),
        "finger" => return Some("INVTYPE_FINGER"),
        "trinket" => return Some("INVTYPE_TRINKET"),
        "two-hand" => return Some("INVTYPE_2HWEAPON"),
        "main hand" => return Some("INVTYPE_WEAPONMAINHAND"),
        "one-hand" => return Some("INVTYPE_WEAPON"),
        "off hand" => return Some("INVTYPE_WEAPONOFFHAND"),
        "held in off-hand" => return Some("INVTYPE_HOLDABLE"),
        "shield" => return Some("INVTYPE_SHIELD"),
        "ranged" => return Some("INVTYPE_RANGED"),
        "thrown" => return Some("INVTYPE_THROWN"),
        "relic" => return Some("INVTYPE_RELIC"),
        "wand" => return Some("INVTYPE_RANGEDRIGHT"),
        _ => {}
    }

    match slot_key {
        "head" => Some("INVTYPE_HEAD"),
        "neck" => Some("INVTYPE_NECK"),
        "shoulder" => Some("INVTYPE_SHOULDER"),
        "back" => Some("INVTYPE_CLOAK"),
        "chest" => Some("INVTYPE_CHEST"),
        "shirt" => Some("INVTYPE_BODY"),
        "tabard" => Some("INVTYPE_TABARD"),
        "wrist" => Some("INVTYPE_WRIST"),
        "hands" => Some("INVTYPE_HAND"),
        "waist" => Some("INVTYPE_WAIST"),
        "legs" => Some("INVTYPE_LEGS"),
        "feet" => Some("INVTYPE_FEET"),
        "finger1" | "finger2" => Some("INVTYPE_FINGER"),
        "trinket1" | "trinket2" => Some("INVTYPE_TRINKET"),
        "mainhand" => Some("INVTYPE_WEAPONMAINHAND"),
        "offhand" => Some("INVTYPE_WEAPONOFFHAND"),
        "ranged" => Some("INVTYPE_RANGEDRIGHT"),
        _ => None,
    }
}

pub fn get_item_gear_score(
    item_id: Option<u32>,
    ilvl_num: u32,
    quality: u32,
    slot_label: &str,
    armor_type: &str,
    slot_key: &str,
) -> f64 {
    if item_id.is_none() || ilvl_num == 0 || slot_key == "shirt" || slot_key == "tabard" {
        return 0.0;
    }

    let mut rarity = quality;
    let mut ilvl = ilvl_num as f64;
    let mut quality_scale = 1.0;
    let scale = 1.8618;

    if rarity == 5 {
        quality_scale = 1.3;
        rarity = 4;
    } else if rarity == 1 || rarity == 0 {
        quality_scale = 0.005;
        rarity = 2;
    } else if rarity == 7 {
        rarity = 3;
        ilvl = 187.05;
    }

    let Some(inv_type) = resolve_inv_type(slot_label, armor_type, slot_key) else {
        return 0.0;
    };
    let Some(slot_mod) = slot_mod_for_inv_type(inv_type) else {
        return 0.0;
    };
    if !(2..=4).contains(&rarity) {
        return 0.0;
    }

    let coeff = if ilvl > 120.0 {
        match rarity {
            4 => Some((91.4500, 0.6500)),
            3 => Some((81.3750, 0.8125)),
            2 => Some((73.0000, 1.0000)),
            _ => None,
        }
    } else {
        match rarity {
            4 => Some((26.0000, 1.2000)),
            3 => Some((0.7500, 1.8000)),
            2 => Some((8.0000, 2.0000)),
            _ => None,
        }
    };

    let Some((a, b)) = coeff else {
        return 0.0;
    };

    let score = (((ilvl - a) / b) * slot_mod * scale * quality_scale).floor();
    score.max(0.0)
}

pub fn get_gear_score_color(score: u32) -> GsColor {
    let clamped = (score.clamp(1, 5999)) as f64;
    struct Bracket {
        hi: u32,
        r: (f64, f64, f64, f64),
        g: (f64, f64, f64, f64),
        b: (f64, f64, f64, f64),
        desc: &'static str,
    }
    const BRACKETS: [Bracket; 6] = [
        Bracket {
            hi: 1000,
            r: (0.55, 0.0, 0.00045, 1.0),
            g: (0.55, 0.0, 0.00045, 1.0),
            b: (0.55, 0.0, 0.00045, 1.0),
            desc: "Trash",
        },
        Bracket {
            hi: 2000,
            r: (1.0, 1000.0, 0.00088, -1.0),
            g: (1.0, 0.0, 0.0, 0.0),
            b: (1.0, 1000.0, 0.001, -1.0),
            desc: "Common",
        },
        Bracket {
            hi: 3000,
            r: (0.12, 2000.0, 0.00012, -1.0),
            g: (1.0, 2000.0, 0.00050, -1.0),
            b: (0.0, 2000.0, 0.001, 1.0),
            desc: "Uncommon",
        },
        Bracket {
            hi: 4000,
            r: (0.0, 3000.0, 0.00069, 1.0),
            g: (0.5, 3000.0, 0.00022, -1.0),
            b: (1.0, 3000.0, 0.00003, -1.0),
            desc: "Superior",
        },
        Bracket {
            hi: 5000,
            r: (0.69, 4000.0, 0.00025, 1.0),
            g: (0.28, 4000.0, 0.00019, 1.0),
            b: (0.97, 4000.0, 0.00096, -1.0),
            desc: "Epic",
        },
        Bracket {
            hi: 6000,
            r: (0.94, 5000.0, 0.00006, 1.0),
            g: (0.47, 5000.0, 0.00047, -1.0),
            b: (0.0, 0.0, 0.0, 0.0),
            desc: "Legendary",
        },
    ];

    for (i, q) in BRACKETS.iter().enumerate() {
        let lo = (i as f64) * 1000.0;
        let hi = q.hi as f64;
        if clamped > lo && clamped <= hi {
            let calc = |(a, b, c, d): (f64, f64, f64, f64)| -> u8 {
                let v = a + ((clamped - b) * c) * d;
                (v * 255.0).round().clamp(0.0, 255.0) as u8
            };
            return GsColor {
                hex: format!("#{:02x}{:02x}{:02x}", calc(q.r), calc(q.g), calc(q.b)),
                description: q.desc.to_string(),
            };
        }
    }

    GsColor {
        hex: "#9d9d9d".to_string(),
        description: "Trash".to_string(),
    }
}

pub fn calculate_character_gear_score(
    slots: &mut [crate::store::EquipmentSlot],
    class_name: &str,
) -> GsSummary {
    let is_hunter = class_name.eq_ignore_ascii_case("hunter");

    let mh_inv = slots
        .iter()
        .find(|s| s.slot_key == "mainhand" && s.item_id.is_some())
        .and_then(|s| resolve_inv_type(&s.slot_label, &s.armor_type, &s.slot_key));
    let oh_inv = slots
        .iter()
        .find(|s| s.slot_key == "offhand" && s.item_id.is_some())
        .and_then(|s| resolve_inv_type(&s.slot_label, &s.armor_type, &s.slot_key));

    let titan_grip = if mh_inv.is_some()
        && oh_inv.is_some()
        && (mh_inv == Some("INVTYPE_2HWEAPON") || oh_inv == Some("INVTYPE_2HWEAPON"))
    {
        0.5
    } else {
        1.0
    };

    let mut total_gs = 0.0;
    let mut total_ilvl = 0u32;
    let mut item_count = 0u32;

    for item in slots.iter_mut() {
        if item.item_id.is_none() || item.slot_key == "shirt" || item.slot_key == "tabard" {
            continue;
        }
        let mut item_score = get_item_gear_score(
            item.item_id,
            item.ilvl,
            item.quality,
            &item.slot_label,
            &item.armor_type,
            &item.slot_key,
        );

        if item.slot_key == "mainhand" || item.slot_key == "offhand" {
            if is_hunter {
                item_score *= 0.3164;
            }
            item_score *= titan_grip;
        } else if item.slot_key == "ranged" && is_hunter {
            item_score *= 5.3224;
        }

        item.item_gs = item_score.floor() as u32;
        total_gs += item_score;
        if item.ilvl > 0 {
            total_ilvl += item.ilvl;
            item_count += 1;
        }
    }

    let gear_score = total_gs.floor() as u32;
    let avg_ilvl = if item_count > 0 {
        (((total_ilvl as f64) / (item_count as f64)) * 10.0).round() / 10.0
    } else {
        0.0
    };
    let color = get_gear_score_color(gear_score);

    GsSummary {
        gear_score,
        avg_ilvl,
        color,
    }
}
