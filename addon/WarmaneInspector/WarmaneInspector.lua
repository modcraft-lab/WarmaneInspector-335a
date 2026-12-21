-------------------------------------------------------------------------------
-- WarmaneInspector v2.0 (WoW 3.3.5a WotLK)
-- 1) Live In-Game Inspect Audit Panel attached to Blizzard InspectFrame
-- 2) 1-Click Bridge to Desktop Overlay (RGB Pixel Beacon)
-- 3) Live In-Game Raid Scanner, PUG Whisper Manager (+Inv / Armory), & SyncDB
-- 4) GameTooltip Armory Integration + Draggable Minimap Button
-------------------------------------------------------------------------------

local WI = CreateFrame("Frame", "WarmaneInspectorCore")

local CLASS_HEX = {
  ["Warrior"]      = "ffc79c6e", WARRIOR     = "ffc79c6e",
  ["Paladin"]      = "fff58cba", PALADIN     = "fff58cba",
  ["Hunter"]       = "ffabd473", HUNTER      = "ffabd473",
  ["Rogue"]        = "fffff569", ROGUE       = "fffff569",
  ["Priest"]       = "ffffffff", PRIEST      = "ffffffff",
  ["Death Knight"] = "ffc41f3b", DEATHKNIGHT = "ffc41f3b",
  ["Shaman"]       = "ff0070de", SHAMAN      = "ff0070de",
  ["Mage"]         = "ff69ccf0", MAGE        = "ff69ccf0",
  ["Warlock"]      = "ff9482c9", WARLOCK     = "ff9482c9",
  ["Druid"]        = "ffff7d0a", DRUID       = "ffff7d0a",
}

local CLASS_TOKEN_BY_NAME = {
  ["Warrior"] = "WARRIOR", ["Paladin"] = "PALADIN", ["Hunter"] = "HUNTER",
  ["Rogue"] = "ROGUE", ["Priest"] = "PRIEST", ["Death Knight"] = "DEATHKNIGHT",
  ["Shaman"] = "SHAMAN", ["Mage"] = "MAGE", ["Warlock"] = "WARLOCK", ["Druid"] = "DRUID",
}

local CLASS_NAME_BY_TOKEN = {
  WARRIOR = "Warrior", PALADIN = "Paladin", HUNTER = "Hunter", ROGUE = "Rogue",
  PRIEST = "Priest", DEATHKNIGHT = "Death Knight", SHAMAN = "Shaman",
  MAGE = "Mage", WARLOCK = "Warlock", DRUID = "Druid",
}

local L = WarmaneInspector_GetL()

local function SlotLabel(slot)
  return (L.SLOTS and L.SLOTS[slot]) or ("Slot " .. tostring(slot))
end

local function FormatSlotList(slotIds)
  local out = {}
  for _, s in ipairs(slotIds or {}) do
    tinsert(out, SlotLabel(s))
  end
  return table.concat(out, ", ")
end

local function FormatEmptySocketList(entries)
  local out = {}
  for _, item in ipairs(entries or {}) do
    tinsert(out, SlotLabel(item.slot) .. "(" .. item.count .. ")")
  end
  return table.concat(out, ", ")
end

local ALWAYS_ENCHANT_SLOTS = {
  [1] = true, [3] = true, [5] = true, [7] = true, [8] = true,
  [9] = true, [10] = true, [15] = true, [16] = true,
}

local EMPTY_SOCKET_STRINGS = {}
if EMPTY_SOCKET_RED then EMPTY_SOCKET_STRINGS[EMPTY_SOCKET_RED] = true end
if EMPTY_SOCKET_BLUE then EMPTY_SOCKET_STRINGS[EMPTY_SOCKET_BLUE] = true end
if EMPTY_SOCKET_YELLOW then EMPTY_SOCKET_STRINGS[EMPTY_SOCKET_YELLOW] = true end
if EMPTY_SOCKET_META then EMPTY_SOCKET_STRINGS[EMPTY_SOCKET_META] = true end
if EMPTY_SOCKET_PRISMATIC then EMPTY_SOCKET_STRINGS[EMPTY_SOCKET_PRISMATIC] = true end
-- English fallbacks
EMPTY_SOCKET_STRINGS["Red Socket"] = true
EMPTY_SOCKET_STRINGS["Blue Socket"] = true
EMPTY_SOCKET_STRINGS["Yellow Socket"] = true
EMPTY_SOCKET_STRINGS["Meta Socket"] = true
EMPTY_SOCKET_STRINGS["Prismatic Socket"] = true

-- In-memory caches for current session
local liveAuditCache = {}
local pugWhispers = {}
local raidScanQueue = {}
local raidScanActive = false
local raidScanTimer = 0
local pendingInspectUnit = nil
local builderInviteQueue = {}
local builderInviteTimer = 0
local builderInvitedAt = {}
local builderAutoConvert = false
local builderSortActive = false
local builderSortTimer = 0
local builderSortMoves = 0
local builderSortSteps = 0
local mainFrame, RebuildUI, UpdateInspectSidePanel, ApplyLocale

local function PrintMsg(msg)
  DEFAULT_CHAT_FRAME:AddMessage("|cff38bdf8[WarmaneInspector]|r " .. tostring(msg))
end

local function StripRealm(name)
  if not name then return "" end
  return (name:gsub("%-.*$", ""))
end

local function GetRealmShort()
  local r = GetRealmName() or "Lordaeron"
  if r:find("Lordaeron") then return "Lordaeron" end
  if r:find("Icecrown") then return "Icecrown" end
  if r:find("Onyxia") then return "Onyxia" end
  if r:find("Blackrock") then return "Blackrock" end
  return r
end

local function GetSyncPlayer(name)
  if not name or not WarmaneInspector_SyncDB or not WarmaneInspector_SyncDB.players then
    return nil
  end
  return WarmaneInspector_SyncDB.players[strlower(StripRealm(name))]
end

local function GradeColorHex(grade)
  if grade == "S" or grade == "A" then return "ff4ade80" end
  if grade == "B" then return "fffbbf24" end
  if grade == "C" or grade == "D" then return "fff87171" end
  return "ff94a3b8"
end

local function SetClassIcon(tex, classTokenOrName)
  local token = CLASS_TOKEN_BY_NAME[classTokenOrName] or classTokenOrName
  local coords = token and CLASS_ICON_TCOORDS and CLASS_ICON_TCOORDS[token]
  if coords then
    tex:SetTexture("Interface\\GLUES\\CHARACTERCREATE\\UI-CHARACTERCREATE-CLASSES")
    tex:SetTexCoord(coords[1], coords[2], coords[3], coords[4])
    tex:Show()
  else
    tex:SetTexture("Interface\\Icons\\INV_Misc_QuestionMark")
    tex:SetTexCoord(0.08, 0.92, 0.08, 0.92)
    tex:Show()
  end
end

-- Safe 3.3.5a single-line text clamping (never overflows box or calls non-3.3.5a methods)
local function ClampSingleLine(fs, justify)
  if not fs then return end
  fs:SetJustifyH(justify or "LEFT")
  if fs.SetWordWrap then fs:SetWordWrap(false) end
  if fs.SetNonSpaceWrap then fs:SetNonSpaceWrap(false) end
end

local function ClampButtonLabel(btn, padX)
  if not btn then return end
  local fs = btn.GetFontString and btn:GetFontString()
  if fs then
    local pad = padX or 6
    fs:ClearAllPoints()
    fs:SetPoint("LEFT", btn, "LEFT", pad, 0)
    fs:SetPoint("RIGHT", btn, "RIGHT", -pad, 0)
    fs:SetHeight(16)
    ClampSingleLine(fs, "CENTER")
  end
end

-------------------------------------------------------------------------------
-- 1. Built-in GearScoreLite 3x04 Formula + Hidden Tooltip Scanner + Live Audit
-------------------------------------------------------------------------------
local GS_SLOT_MOD = {
  INVTYPE_RELIC = 0.3164, INVTYPE_TRINKET = 0.5625, INVTYPE_2HWEAPON = 2.0000,
  INVTYPE_WEAPONMAINHAND = 1.0000, INVTYPE_WEAPONOFFHAND = 1.0000,
  INVTYPE_RANGED = 0.3164, INVTYPE_THROWN = 0.3164, INVTYPE_RANGEDRIGHT = 0.3164,
  INVTYPE_SHIELD = 1.0000, INVTYPE_WEAPON = 1.0000, INVTYPE_HOLDABLE = 1.0000,
  INVTYPE_HEAD = 1.0000, INVTYPE_NECK = 0.5625, INVTYPE_SHOULDER = 0.7500,
  INVTYPE_CHEST = 1.0000, INVTYPE_ROBE = 1.0000, INVTYPE_WAIST = 0.7500,
  INVTYPE_LEGS = 1.0000, INVTYPE_FEET = 0.7500, INVTYPE_WRIST = 0.5625,
  INVTYPE_HAND = 0.7500, INVTYPE_FINGER = 0.5625, INVTYPE_CLOAK = 0.5625,
}

local GS_FORMULA_A = {
  [4] = { A = 91.4500, B = 0.6500 },
  [3] = { A = 81.3750, B = 0.8125 },
  [2] = { A = 73.0000, B = 1.0000 },
}
local GS_FORMULA_B = {
  [4] = { A = 26.0000, B = 1.2000 },
  [3] = { A = 0.7500,  B = 1.8000 },
  [2] = { A = 8.0000,  B = 2.0000 },
  [1] = { A = 0.0000,  B = 2.2500 },
}

local function CalcItemGS(rarity, ilvl, equipLoc)
  if not rarity or not ilvl or not equipLoc then return 0 end
  local slotMod = GS_SLOT_MOD[equipLoc]
  if not slotMod then return 0 end
  local qScale = 1
  if rarity == 5 then qScale = 1.3; rarity = 4
  elseif rarity == 1 or rarity == 0 then qScale = 0.005; rarity = 2
  elseif rarity == 7 then rarity = 3; ilvl = 187.05 end
  if rarity < 2 or rarity > 4 then return 0 end
  local tbl = (ilvl > 120) and GS_FORMULA_A or GS_FORMULA_B
  local c = tbl[rarity]
  if not c then return 0 end
  local s = math.floor(((ilvl - c.A) / c.B) * slotMod * 1.8618 * qScale)
  return (s > 0) and s or 0
end

local scanTip = CreateFrame("GameTooltip", "WarmaneInspectorScanTip", nil, "GameTooltipTemplate")
scanTip:SetOwner(WorldFrame, "ANCHOR_NONE")

-- IMPORTANT: Use SetInventoryItem(unit, slot) instead of SetHyperlink(link) because
-- in WoW 3.3.5a, GetInventoryItemLink strips gem IDs on inspected players, while SetInventoryItem reads real sockets!
local function ScanUnitSlotAudit(unit, slot, itemLink)
  local emptySockets = 0
  local isPvP = false
  if not itemLink then return 0, false end

  scanTip:ClearLines()
  local hasItem = scanTip:SetInventoryItem(unit, slot)
  if not hasItem then
    scanTip:SetHyperlink(itemLink)
  end

  local titleFS = _G["WarmaneInspectorScanTipTextLeft1"]
  local titleTxt = titleFS and titleFS:GetText() or ""
  local titleLow = strlower(titleTxt)
  if titleLow:find("gladiator", 1, true)
     or titleLow:find("medallion of the horde", 1, true)
     or titleLow:find("medallion of the alliance", 1, true)
     or titleLow:find("insignia of the horde", 1, true)
     or titleLow:find("insignia of the alliance", 1, true)
     or titleLow:find("titan-forged", 1, true)
     or titleLow:find("battlemaster", 1, true)
     or titleTxt:find("гладиатор", 1, true)
     or titleTxt:find("Гладиатор", 1, true)
     or titleTxt:find("Медальон Орды", 1, true)
     or titleTxt:find("Медальон Альянса", 1, true)
     or titleTxt:find("Титановой ковки", 1, true)
     or titleTxt:find("титановой ковки", 1, true)
  then
    isPvP = true
  end

  local resilWord = ITEM_MOD_RESILIENCE_RATING_SHORT and strlower(ITEM_MOD_RESILIENCE_RATING_SHORT) or "resilience"
  local equipTrig = ITEM_SPELL_TRIGGER_ONEQUIP or "Equip:"
  local equipTrigLow = strlower(equipTrig)
  for i = 2, scanTip:NumLines() do
    local left = _G["WarmaneInspectorScanTipTextLeft" .. i]
    if left then
      local txt = left:GetText()
      if txt and txt ~= "" then
        if EMPTY_SOCKET_STRINGS[txt] then
          emptySockets = emptySockets + 1
        end
        if not isPvP then
          local low = strlower(txt)
          local hasResil = low:find("resilience", 1, true)
            or low:find(resilWord, 1, true)
            or txt:find("устойчив", 1, true)
            or txt:find("Устойчив", 1, true)
          if hasResil then
            -- Ignore PvP enchants (+29 SP and +20 Resilience) & PvP gems on PvE items:
            -- genuine PvP items carry resilience in an Equip: / Socket Bonus: line.
            local isBasePvpLine =
              (equipTrig ~= "" and txt:find(equipTrig, 1, true))
              or (equipTrigLow ~= "" and low:find(equipTrigLow, 1, true))
              or low:find("equip:", 1, true)
              or low:find("socket bonus:", 1, true)
              or txt:find("Если на персонаже", 1, true)
              or txt:find("Увеличивает рейтинг устойчивости", 1, true)
              or txt:find("Повышает рейтинг устойчивости", 1, true)
              or txt:find("При соответствии цвета", 1, true)
              or txt:find("Бонус при соответствии цвета", 1, true)
              or txt:find("Комплект (", 1, true)
            if isBasePvpLine then
              isPvP = true
            end
          end
        end
      end
    end
  end

  -- Double-check actual gems via GetItemGem: if SetInventoryItem wasn't populated with gem data yet,
  -- check if link has 0 gem IDs AND tooltip still shows empty sockets on every single slot
  return emptySockets, isPvP
end

local function ParseEnchantFromLink(itemLink)
  if not itemLink then return 0 end
  local ench = itemLink:match("item:%d+:(%d+):")
  return tonumber(ench) or 0
end

local function CountLinkGems(itemLink)
  if not itemLink then return 0 end
  local g1, g2, g3, g4 = itemLink:match("item:%d+:%d+:(%d+):(%d+):(%d+):(%d+)")
  local n = 0
  if tonumber(g1 or 0) > 0 then n = n + 1 end
  if tonumber(g2 or 0) > 0 then n = n + 1 end
  if tonumber(g3 or 0) > 0 then n = n + 1 end
  if tonumber(g4 or 0) > 0 then n = n + 1 end
  return n
end

local function AuditUnitInGame(unit, isRetry)
  if not unit or not UnitExists(unit) or not UnitIsPlayer(unit) then return nil end
  local name = StripRealm(UnitName(unit))
  if name == "" then return nil end
  local _, engClass = UnitClass(unit)
  local isSelf = UnitIsUnit(unit, "player")

  local missingEnchSlots = {}
  local emptySocketSlots = {}
  local pvpSlots = {}
  local totalEmptySockets = 0
  local totalFilledGems = 0
  local totalPvP = 0
  local totalIlvl = 0
  local totalGS = 0
  local itemCount = 0
  local uncachedSlots = 0
  local lowIlvlSlots = 0
  local highIlvlSlots = 0

  -- Helper: get best link (prefers real item from SetInventoryItem tooltip if Warmane transmog replaced link!)
  local function GetRealSlotLink(slot)
    local link = GetInventoryItemLink(unit, slot)
    scanTip:ClearLines()
    local hasTip = scanTip:SetInventoryItem(unit, slot)
    local tipLink = hasTip and select(2, scanTip:GetItem()) or nil
    if link and tipLink then
      local _, _, _, ilvl1 = GetItemInfo(link)
      local _, _, _, ilvl2 = GetItemInfo(tipLink)
      if (ilvl2 or 0) > (ilvl1 or 0) then
        return tipLink
      end
    end
    return link or tipLink
  end

  -- Check Titan's Grip (dual 2H weapons)
  local titanGrip = 1
  local mhLink = GetRealSlotLink(16)
  local ohLink = GetRealSlotLink(17)
  if mhLink and ohLink then
    local _, _, _, _, _, _, _, _, mhLoc = GetItemInfo(mhLink)
    local _, _, _, _, _, _, _, _, ohLoc = GetItemInfo(ohLink)
    if mhLoc == "INVTYPE_2HWEAPON" or ohLoc == "INVTYPE_2HWEAPON" then
      titanGrip = 0.5
    end
  end

  for slot = 1, 18 do
    if slot ~= 4 then
      local tex = GetInventoryItemTexture(unit, slot)
      local link = GetRealSlotLink(slot)
      if link then
        local _, _, rarity, ilvl, _, _, _, _, equipLoc = GetItemInfo(link)
        if ilvl and ilvl > 0 then
          totalIlvl = totalIlvl + ilvl
          itemCount = itemCount + 1
          if ilvl >= 232 then highIlvlSlots = highIlvlSlots + 1
          elseif ilvl < 180 then lowIlvlSlots = lowIlvlSlots + 1 end

          -- Built-in exact GearScoreLite 3x04 calculation (works even without GearScoreLite addon!)
          local itemGS = CalcItemGS(rarity, ilvl, equipLoc)
          if slot == 16 then
            if engClass == "HUNTER" then itemGS = itemGS * 0.3164 end
            itemGS = itemGS * titanGrip
          elseif slot == 17 then
            if engClass == "HUNTER" then itemGS = itemGS * 0.3164 end
            itemGS = itemGS * titanGrip
          elseif slot == 18 and engClass == "HUNTER" then
            itemGS = itemGS * 5.3224
          end
          totalGS = totalGS + itemGS
        else
          uncachedSlots = uncachedSlots + 1
        end

        totalFilledGems = totalFilledGems + CountLinkGems(link)

        -- Check enchant
        local needsEnch = ALWAYS_ENCHANT_SLOTS[slot]
        if slot == 17 then
          needsEnch = (equipLoc == "INVTYPE_SHIELD" or equipLoc == "INVTYPE_WEAPON" or equipLoc == "INVTYPE_WEAPONOFFHAND" or equipLoc == "INVTYPE_2HWEAPON")
        elseif slot == 18 and engClass == "HUNTER" then
          needsEnch = (equipLoc == "INVTYPE_RANGED" or equipLoc == "INVTYPE_RANGEDRIGHT")
        end

        if needsEnch then
          local enchId = ParseEnchantFromLink(link)
          if enchId == 0 then
            tinsert(missingEnchSlots, slot)
          end
        end

        -- Check sockets & PvP via SetInventoryItem
        local emp, pvp = ScanUnitSlotAudit(unit, slot, link)
        if emp > 0 then
          totalEmptySockets = totalEmptySockets + emp
          tinsert(emptySocketSlots, { slot = slot, count = emp })
        end
        if pvp then
          totalPvP = totalPvP + 1
          tinsert(pvpSlots, slot)
        end
      elseif tex then
        uncachedSlots = uncachedSlots + 1
      end
    end
  end

  -- If any equipped slots weren't in local itemcache.wdb yet, retry once after 0.45s!
  if uncachedSlots > 0 and not isRetry then
    local retryUnit = unit
    local f = CreateFrame("Frame")
    local t = 0
    f:SetScript("OnUpdate", function(self, dt)
      t = t + dt
      if t >= 0.45 then
        self:SetScript("OnUpdate", nil)
        if UnitExists(retryUnit) and UnitIsPlayer(retryUnit) then
          AuditUnitInGame(retryUnit, true)
          if mainFrame and mainFrame:IsShown() then RebuildUI() end
          if InspectFrame and InspectFrame:IsShown() then UpdateInspectSidePanel() end
        end
      end
    end)
  end

  if itemCount == 0 then return nil end

  -- WotLK 3.3.5a safeguard: if initial inspect packet returned 0 gem IDs across ALL items
  -- while reporting 8+ empty sockets, server hadn't sent gem data yet -> don't report fake "-17 empty gems"!
  local gemsUnknown = false
  if (not isSelf) and totalFilledGems == 0 and totalEmptySockets >= 8 then
    gemsUnknown = true
    totalEmptySockets = 0
    emptySocketSlots = {}
  end

  local gs = math.floor(totalGS)
  local avgIlvl = math.floor((totalIlvl / itemCount) + 0.5)
  if gs == 0 and type(GearScore_GetScore) == "function" then
    local gVal, avgVal = GearScore_GetScore(name, unit)
    if gVal and gVal > 0 then
      gs = gVal
      if avgVal and avgVal > 0 then avgIlvl = avgVal end
    end
  end

  -- Warmane transmog / partial cache flag (used to prefer accurate Armory SyncDB GS when available!)
  local gsMayBePartial = (uncachedSlots > 0) or (highIlvlSlots >= 4 and lowIlvlSlots >= 1) or (itemCount < 14)

  -- Active Talents (both localized display + pure-ASCII canonical English for clipboard export)
  local SPEC_EN_BY_CLASS_TAB = {
    WARRIOR     = { "Arms", "Fury", "Protection" },
    PALADIN     = { "Holy", "Protection", "Retribution" },
    HUNTER      = { "Beast Mastery", "Marksmanship", "Survival" },
    ROGUE       = { "Assassination", "Combat", "Subtlety" },
    PRIEST      = { "Discipline", "Holy", "Shadow" },
    DEATHKNIGHT = { "Blood", "Frost", "Unholy" },
    SHAMAN      = { "Elemental", "Enhancement", "Restoration" },
    MAGE        = { "Arcane", "Fire", "Frost" },
    WARLOCK     = { "Affliction", "Demonology", "Destruction" },
    DRUID       = { "Balance", "Feral Combat", "Restoration" },
  }
  local specName = ""
  local specEn = ""
  local specSplit = ""
  local bestPts = 0
  local bestTab = 0
  local pts = {}
  for tab = 1, 3 do
    local tName, _, tPts = GetTalentTabInfo(tab, not isSelf)
    tPts = tonumber(tPts) or 0
    pts[tab] = tPts
    if tName and tPts > bestPts then
      bestPts = tPts
      bestTab = tab
      specName = tName
    end
  end
  if bestTab > 0 and engClass and SPEC_EN_BY_CLASS_TAB[engClass] then
    specEn = SPEC_EN_BY_CLASS_TAB[engClass][bestTab] or ""
  end
  if (pts[1] or 0) + (pts[2] or 0) + (pts[3] or 0) > 0 then
    specSplit = string.format("%d/%d/%d", pts[1] or 0, pts[2] or 0, pts[3] or 0)
  end

  -- Score & Grade
  local score = 100 - (#missingEnchSlots * 9) - (totalEmptySockets * 10) - (totalPvP * 7)
  if score < 0 then score = 0 end
  local grade = "S"
  if score < 60 or #missingEnchSlots >= 3 or totalEmptySockets >= 3 or totalPvP >= 4 then
    grade = (score < 40) and "D" or "C"
  elseif score < 85 or #missingEnchSlots > 0 or totalEmptySockets > 0 or totalPvP > 0 then
    grade = (score >= 75) and "B" or "C"
  elseif score < 95 then
    grade = "A"
  end

  local result = {
    name = name,
    cls = CLASS_NAME_BY_TOKEN[engClass] or "",
    classToken = engClass,
    gs = gs,
    ilvl = avgIlvl,
    gsMayBePartial = gsMayBePartial,
    itemCount = itemCount,
    spec = specName ~= "" and (specName .. " " .. specSplit) or "",
    specEn = specEn,
    grade = grade,
    score = score,
    missEnch = #missingEnchSlots,
    missEnchSlots = missingEnchSlots,
    missGem = totalEmptySockets,
    gemsUnknown = gemsUnknown,
    emptySocketSlots = emptySocketSlots,
    pvp = totalPvP,
    pvpSlots = pvpSlots,
    updatedAt = time(),
  }

  liveAuditCache[strlower(name)] = result
  return result
end

local function BuildChatReport(name)
  local key = strlower(StripRealm(name or ""))
  local live = liveAuditCache[key]
  local sync = GetSyncPlayer(name)
  local gs = (live and live.gs and live.gs > 0) and live.gs or (sync and sync.gs) or 0
  local ilvl = (live and live.ilvl and live.ilvl > 0) and live.ilvl or (sync and sync.ilvl) or 0
  local spec = (live and live.spec ~= "" and live.spec) or (sync and sync.spec) or ""
  local grade = (live and live.grade) or (sync and sync.grade) or "?"
  local score = (live and live.score) or (sync and sync.score) or 0
  local missEnch = (live and live.missEnch) or (sync and sync.missEnch) or 0
  local missGem = (live and live.missGem) or (sync and sync.missGem) or 0
  local pvp = (live and live.pvp) or (sync and sync.pvp) or 0
  local badges = (sync and sync.badges and sync.badges ~= "") and (" - Ach: " .. sync.badges) or ""

  local enchDetail = ""
  if live and live.missEnchSlots and #live.missEnchSlots > 0 then
    enchDetail = " (" .. FormatSlotList(live.missEnchSlots) .. ")"
  end

  -- IMPORTANT: Never use pipe character '|' in SendChatMessage — WoW 3.3.5a silently drops messages with raw '|'!
  local msg = string.format("[WI] %s%s - %d GS (iLvl %d) - Audit: %s %d%% - Ench:-%d%s, Gem:-%d, PvP:%d%s",
    StripRealm(name),
    spec ~= "" and (" [" .. spec .. "]") or "",
    gs, ilvl, grade, score, missEnch, enchDetail, missGem, pvp, badges
  )
  msg = msg:gsub("|", "/")
  if #msg > 240 then msg = msg:sub(1, 237) .. "..." end
  return msg
end

local function SendReportToGroupOrSelf(name)
  local msg = BuildChatReport(name)
  if IsShiftKeyDown() and ChatFrame1EditBox then
    ChatFrame_OpenChat(msg)
    return
  end
  if GetNumRaidMembers() > 0 then
    SendChatMessage(msg, "RAID")
  elseif GetNumPartyMembers() > 0 then
    SendChatMessage(msg, "PARTY")
  else
    PrintMsg(msg)
  end
end

-------------------------------------------------------------------------------
-- 2. Instant RGB Pixel Beacon Bridge (Zero-Delay, Zero-File, Multi-Client!)
-- Renders a tiny 8px-tall encoded RGB strip at (0,0) top-left for 0.85s.
-- Companion App reads it directly from screen memory in <150ms and pops to front!
-------------------------------------------------------------------------------
local MAX_BEACON_CELLS = 76 -- 4 preamble + 24 bytes * 3 cells
local beaconFrame = CreateFrame("Frame", "WarmaneInspectorBeacon", UIParent)
beaconFrame:SetFrameStrata("TOOLTIP")
beaconFrame:SetFrameLevel(9999)
beaconFrame:SetPoint("TOPLEFT", UIParent, "TOPLEFT", 0, 0)
beaconFrame:Hide()

local beaconBg = beaconFrame:CreateTexture(nil, "BACKGROUND")
beaconBg:SetAllPoints()
beaconBg:SetTexture(0, 0, 0, 1)

local beaconCells = {}
for i = 1, MAX_BEACON_CELLS do
  local tex = beaconFrame:CreateTexture(nil, "OVERLAY")
  tex:SetTexture(1, 1, 1, 1)
  tex:Hide()
  beaconCells[i] = tex
end

local beaconHideAt = 0
beaconFrame:SetScript("OnUpdate", function(self)
  if GetTime() >= beaconHideAt then
    self:Hide()
  end
end)

local function GetRealmCode(realm)
  if realm == "Lordaeron" then return "L" end
  if realm == "Icecrown" then return "I" end
  if realm == "Onyxia" then return "O" end
  if realm == "Blackrock" then return "B" end
  return realm
end

local function SetCellRGB(idx, r, g, b, cellW, cellH)
  local tex = beaconCells[idx]
  if not tex then return end
  tex:ClearAllPoints()
  tex:SetPoint("TOPLEFT", beaconFrame, "TOPLEFT", (idx - 1) * cellW, 0)
  tex:SetSize(cellW, cellH)
  tex:SetTexture(r, g, b, 1)
  tex:Show()
end

local function WriteByteCells(startCellIdx, val, cellW, cellH)
  local b7 = math.floor(val / 128) % 2
  local b6 = math.floor(val / 64) % 2
  local b5 = math.floor(val / 32) % 2
  local b4 = math.floor(val / 16) % 2
  local b3 = math.floor(val / 8) % 2
  local b2 = math.floor(val / 4) % 2
  local b1 = math.floor(val / 2) % 2
  local b0 = val % 2
  local chk = 1 - b0

  SetCellRGB(startCellIdx,     b7, b6, b5, cellW, cellH)
  SetCellRGB(startCellIdx + 1, b4, b3, b2, cellW, cellH)
  SetCellRGB(startCellIdx + 2, b1, b0, chk, cellW, cellH)
end

function WI:SendToOverlay(charName)
  local clean = StripRealm(charName)
  if clean == "" then return end
  local realm = GetRealmShort()
  local payload = clean .. ":" .. GetRealmCode(realm)
  local len = #payload
  if len > 22 then
    payload = payload:sub(1, 22)
    len = 22
  end

  -- Compute exact UI units corresponding to discreet 8x6 physical screen pixels
  local res = GetCVar("gxResolution") or "1920x1080"
  local screenH = tonumber(res:match("%d+x(%d+)")) or 1080
  local uiScale = UIParent:GetEffectiveScale() or 1
  local onePx = (768 / screenH) / uiScale
  local cellW = 8 * onePx
  local cellH = 6 * onePx

  for i = 1, MAX_BEACON_CELLS do beaconCells[i]:Hide() end

  -- 4-cell auto-calibrating preamble: Magenta, Cyan, Yellow, Green
  SetCellRGB(1, 1, 0, 1, cellW, cellH)
  SetCellRGB(2, 0, 1, 1, cellW, cellH)
  SetCellRGB(3, 1, 1, 0, cellW, cellH)
  SetCellRGB(4, 0, 1, 0, cellW, cellH)

  -- Byte 0: payload length
  WriteByteCells(5, len, cellW, cellH)

  -- Bytes 1..len + modulo-256 checksum
  local checksum = (len * 31) % 256
  for i = 1, len do
    local b = string.byte(payload, i)
    WriteByteCells(5 + i * 3, b, cellW, cellH)
    checksum = (checksum * 31 + b + i) % 256
  end
  checksum = (checksum + 165) % 256

  -- Final byte: checksum
  WriteByteCells(5 + (len + 1) * 3, checksum, cellW, cellH)

  -- 2-cell End Anchor (Magenta, Cyan) for exact sub-pixel pitch lock across all resolutions/scales!
  local endIdx = 5 + (len + 2) * 3
  SetCellRGB(endIdx,     1, 0, 1, cellW, cellH)
  SetCellRGB(endIdx + 1, 0, 1, 1, cellW, cellH)

  local totalCells = 4 + (len + 2) * 3 + 2
  beaconFrame:SetSize(totalCells * cellW + (2 * onePx), cellH + onePx)
  beaconHideAt = GetTime() + 0.80
  beaconFrame:Show()

  PrintMsg(string.format(L.MSG_OPENING, clean, realm))
end

-- Fallback manual copy popup (used for "Copy Whole Raid" or manual fallback)
local copyFrame = CreateFrame("Frame", "WarmaneInspectorCopyFrame", UIParent)
copyFrame:SetSize(390, 112)
copyFrame:SetPoint("CENTER", UIParent, "CENTER", 0, 110)
copyFrame:SetFrameStrata("DIALOG")
copyFrame:SetMovable(true)
copyFrame:EnableMouse(true)
copyFrame:RegisterForDrag("LeftButton")
copyFrame:SetScript("OnDragStart", copyFrame.StartMoving)
copyFrame:SetScript("OnDragStop", copyFrame.StopMovingOrSizing)
copyFrame:SetBackdrop({
  bgFile = "Interface\\DialogFrame\\UI-DialogBox-Background-Dark",
  edgeFile = "Interface\\Tooltips\\UI-Tooltip-Border",
  tile = true, tileSize = 16, edgeSize = 14,
  insets = { left = 4, right = 4, top = 4, bottom = 4 },
})
copyFrame:SetBackdropColor(0.04, 0.07, 0.12, 0.96)
copyFrame:SetBackdropBorderColor(0.22, 0.74, 0.97, 0.85)
copyFrame:Hide()
tinsert(UISpecialFrames, "WarmaneInspectorCopyFrame")

local copyClose = CreateFrame("Button", nil, copyFrame, "UIPanelCloseButton")
copyClose:SetPoint("TOPRIGHT", -2, -2)

local copyTitle = copyFrame:CreateFontString(nil, "OVERLAY", "GameFontNormal")
copyTitle:SetPoint("TOPLEFT", 14, -12)
copyTitle:SetPoint("RIGHT", copyClose, "LEFT", -6, 0)
copyTitle:SetHeight(16)
ClampSingleLine(copyTitle, "LEFT")
copyTitle:SetText(L.COPY_TITLE)

local copyEdit = CreateFrame("EditBox", "WarmaneInspectorCopyEdit", copyFrame, "InputBoxTemplate")
copyEdit:SetHeight(26)
copyEdit:SetPoint("TOPLEFT", 18, -36)
copyEdit:SetPoint("TOPRIGHT", -18, -36)
copyEdit:SetAutoFocus(true)
copyEdit:SetMaxLetters(0)
copyEdit:SetScript("OnEscapePressed", function() copyFrame:Hide() end)
copyEdit:SetScript("OnKeyDown", function(_, key)
  if key == "C" and IsControlKeyDown() then
    local f = CreateFrame("Frame")
    local t = 0
    f:SetScript("OnUpdate", function(self, dt)
      t = t + dt
      if t >= 0.08 then self:SetScript("OnUpdate", nil); copyFrame:Hide() end
    end)
  end
end)

local copyHint = copyFrame:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
copyHint:SetPoint("TOPLEFT", copyEdit, "BOTTOMLEFT", -4, -6)
copyHint:SetPoint("BOTTOMRIGHT", -14, 10)
copyHint:SetJustifyH("LEFT")
copyHint:SetJustifyV("TOP")

function WI:ShowCopyBridge(text, hint)
  copyTitle:SetText(L.COPY_TITLE)
  copyEdit:SetText(text)
  copyHint:SetText(hint or L.COPY_DEFAULT_HINT)
  copyFrame:Show()
  copyEdit:SetFocus()
  copyEdit:HighlightText()
end

-------------------------------------------------------------------------------
-- 2B. Raid Builder Plan Loader (SyncDB + Zero-/reload Import) & Auto-Invite
-------------------------------------------------------------------------------
local function NormEpochSec(ts)
  local n = tonumber(ts) or 0
  if n > 100000000000 then n = math.floor(n / 1000) end
  return n
end

local function GetActiveRaidPlan()
  local syncPlan = WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.raidPlan
  local dbPlan = WarmaneInspectorDB and WarmaneInspectorDB.raidPlan
  local syncOk = syncPlan and syncPlan.members and #syncPlan.members > 0
  local syncTs = syncOk and NormEpochSec(syncPlan.updatedAt) or 0
  local dbTs = dbPlan and NormEpochSec(dbPlan.updatedAt) or 0

  -- If user explicitly cleared or edited the plan in-game AFTER SyncDB export, respect it!
  if dbPlan and (not syncOk or dbTs >= syncTs) then
    if dbPlan.cleared or not dbPlan.members or #dbPlan.members == 0 then
      return nil, "cleared"
    end
    return dbPlan, "import"
  end
  if syncOk then return syncPlan, "sync" end
  return nil, nil
end

local function EnsureMutableRaidPlan()
  local active, src = GetActiveRaidPlan()
  if not active or not active.members then return nil end
  local syncPlan = WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.raidPlan
  local syncTs = syncPlan and NormEpochSec(syncPlan.updatedAt) or 0
  local nextTs = math.max(time(), syncTs + 1)

  WarmaneInspectorDB = WarmaneInspectorDB or {}
  if src ~= "import" or not WarmaneInspectorDB.raidPlan then
    local copyMembers = {}
    for _, m in ipairs(active.members) do
      tinsert(copyMembers, {
        name = m.name,
        cls = m.cls,
        role = m.role,
        group = m.group,
        gs = m.gs,
        spec = m.spec,
        note = m.note or "",
      })
    end
    WarmaneInspectorDB.raidPlan = {
      title = active.title or "Raid Plan",
      size = tonumber(active.size) or 25,
      updatedAt = nextTs,
      cleared = false,
      members = copyMembers,
    }
  else
    WarmaneInspectorDB.raidPlan.updatedAt = nextTs
    WarmaneInspectorDB.raidPlan.cleared = false
  end
  return WarmaneInspectorDB.raidPlan
end

local function RemovePlayerFromActivePlan(charName)
  if not charName or charName == "" then return end
  local plan = EnsureMutableRaidPlan()
  if not plan or not plan.members then return end
  local targetLow = strlower(StripRealm(charName))
  for idx = #plan.members, 1, -1 do
    if strlower(StripRealm(plan.members[idx].name)) == targetLow then
      table.remove(plan.members, idx)
    end
  end
  for idx = #builderInviteQueue, 1, -1 do
    if strlower(StripRealm(builderInviteQueue[idx])) == targetLow then
      table.remove(builderInviteQueue, idx)
    end
  end
  builderInvitedAt[targetLow] = nil
  if #plan.members == 0 then
    plan.cleared = true
  end
  PrintMsg(string.format(L.MSG_PLAN_REMOVED_ONE, charName))
  if mainFrame and mainFrame:IsShown() then RebuildUI() end
end

local function ClearActiveRaidPlan()
  local syncPlan = WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.raidPlan
  local syncTs = syncPlan and NormEpochSec(syncPlan.updatedAt) or 0
  WarmaneInspectorDB = WarmaneInspectorDB or {}
  WarmaneInspectorDB.raidPlan = {
    title = "",
    size = 25,
    updatedAt = math.max(time(), syncTs + 1),
    cleared = true,
    members = {},
  }
  builderInviteQueue = {}
  builderInvitedAt = {}
  builderAutoConvert = false
  builderSortActive = false
  PrintMsg(L.MSG_PLAN_CLEARED)
  if mainFrame and mainFrame:IsShown() then RebuildUI() end
end

local function GetCurrentGroupLookup()
  local map = {}
  local myName = StripRealm(UnitName("player") or "")
  local numRaid = GetNumRaidMembers() or 0
  if numRaid > 0 then
    for i = 1, numRaid do
      local rName, _, subgroup = GetRaidRosterInfo(i)
      local clean = StripRealm(rName)
      if clean ~= "" then
        map[strlower(clean)] = { inRaid = true, subgroup = subgroup or 1, raidIndex = i }
      end
    end
  else
    if myName ~= "" then
      map[strlower(myName)] = { inParty = true, subgroup = 1, isSelf = true }
    end
    local numParty = GetNumPartyMembers() or 0
    for i = 1, numParty do
      local pName = StripRealm(UnitName("party" .. i))
      if pName ~= "" then
        map[strlower(pName)] = { inParty = true, subgroup = 1 }
      end
    end
  end
  return map, numRaid
end

local function ParseImportRaidPlan(raw)
  local text = strtrim(tostring(raw or ""):gsub("[\r\n]+", ""))
  if text == "" then return nil end

  -- Unescape WoW EditBox double-pipe escaping ('||' -> '|') for backward-compatibility with WIPLAN:v1
  local delim, rest = nil, nil
  if text:find("^WIPLAN2;") then
    delim = ";"
    rest = text:sub(9)
  else
    local unesc = text:gsub("||", "|")
    if unesc:find("^WIPLAN:v1|") then
      delim = "|"
      rest = unesc:sub(11)
    end
  end
  if not delim or not rest then return nil end

  local p1 = rest:find(delim, 1, true)
  if not p1 then return nil end
  local title = strtrim(rest:sub(1, p1 - 1))
  local after1 = rest:sub(p1 + 1)
  local p2 = after1:find(delim, 1, true)
  if not p2 then return nil end
  local size = tonumber(after1:sub(1, p2 - 1)) or 25
  if size ~= 10 then size = 25 end
  local membersBlob = after1:sub(p2 + 1)

  local members = {}
  local seen = {}
  for token in membersBlob:gmatch("[^,]+") do
    local parts = {}
    local idx = 1
    for part in (token .. ":"):gmatch("([^:]*):") do
      parts[idx] = part
      idx = idx + 1
    end
    local pName = strtrim((parts[1] or ""):gsub("|", ""))
    local low = strlower(pName)
    if pName ~= "" and not seen[low] then
      seen[low] = true
      tinsert(members, {
        name = pName,
        cls = strtrim((parts[2] or ""):gsub("|", "")),
        role = strtrim((parts[3] or "M"):gsub("|", "")),
        group = tonumber(parts[4] or 1) or 1,
        gs = tonumber(parts[5] or 0) or 0,
        spec = strtrim((parts[6] or ""):gsub("|", "")),
        note = "",
      })
    end
  end
  if #members == 0 then return nil end

  local syncPlan = WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.raidPlan
  local syncTs = syncPlan and NormEpochSec(syncPlan.updatedAt) or 0
  return {
    title = title ~= "" and title or "Raid Plan",
    size = size,
    updatedAt = math.max(time(), syncTs + 1),
    cleared = false,
    members = members,
  }
end

local importFrame = CreateFrame("Frame", "WarmaneInspectorImportFrame", UIParent)
importFrame:SetSize(430, 128)
importFrame:SetPoint("CENTER", UIParent, "CENTER", 0, 110)
importFrame:SetFrameStrata("DIALOG")
importFrame:SetMovable(true)
importFrame:EnableMouse(true)
importFrame:RegisterForDrag("LeftButton")
importFrame:SetScript("OnDragStart", importFrame.StartMoving)
importFrame:SetScript("OnDragStop", importFrame.StopMovingOrSizing)
importFrame:SetBackdrop({
  bgFile = "Interface\\DialogFrame\\UI-DialogBox-Background-Dark",
  edgeFile = "Interface\\Tooltips\\UI-Tooltip-Border",
  tile = true, tileSize = 16, edgeSize = 14,
  insets = { left = 4, right = 4, top = 4, bottom = 4 },
})
importFrame:SetBackdropColor(0.04, 0.07, 0.12, 0.97)
importFrame:SetBackdropBorderColor(0.88, 0.72, 0.42, 0.9)
importFrame:Hide()
tinsert(UISpecialFrames, "WarmaneInspectorImportFrame")

local importClose = CreateFrame("Button", nil, importFrame, "UIPanelCloseButton")
importClose:SetPoint("TOPRIGHT", -2, -2)

local importTitle = importFrame:CreateFontString(nil, "OVERLAY", "GameFontNormal")
importTitle:SetPoint("TOPLEFT", 14, -12)
importTitle:SetPoint("RIGHT", importClose, "LEFT", -6, 0)
importTitle:SetHeight(16)
ClampSingleLine(importTitle, "LEFT")
importTitle:SetText(L.IMPORT_TITLE)

local importLoadBtn = CreateFrame("Button", nil, importFrame, "UIPanelButtonTemplate")
importLoadBtn:SetSize(104, 24)
importLoadBtn:SetPoint("TOPRIGHT", -14, -38)
importLoadBtn:SetText(L.IMPORT_BTN_LOAD)
ClampButtonLabel(importLoadBtn, 5)

local importEdit = CreateFrame("EditBox", "WarmaneInspectorImportEdit", importFrame, "InputBoxTemplate")
importEdit:SetHeight(24)
importEdit:SetPoint("TOPLEFT", 18, -38)
importEdit:SetPoint("RIGHT", importLoadBtn, "LEFT", -8, 0)
importEdit:SetAutoFocus(true)
importEdit:SetMaxLetters(0)
importEdit:SetScript("OnEscapePressed", function() importFrame:Hide() end)

local importHint = importFrame:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
importHint:SetPoint("TOPLEFT", importEdit, "BOTTOMLEFT", -4, -8)
importHint:SetPoint("BOTTOMRIGHT", -14, 10)
importHint:SetJustifyH("LEFT")
importHint:SetJustifyV("TOP")
importHint:SetText(L.IMPORT_HINT)

local function SubmitImportRaidPlan()
  local parsed = ParseImportRaidPlan(importEdit:GetText())
  if not parsed then
    PrintMsg(L.MSG_PLAN_BAD)
    return
  end
  WarmaneInspectorDB = WarmaneInspectorDB or {}
  WarmaneInspectorDB.raidPlan = parsed
  builderInvitedAt = {}
  importFrame:Hide()
  PrintMsg(string.format(L.MSG_PLAN_LOADED, parsed.title, #parsed.members))
  if mainFrame and mainFrame:IsShown() then RebuildUI() end
end

importLoadBtn:SetScript("OnClick", SubmitImportRaidPlan)
importEdit:SetScript("OnEnterPressed", SubmitImportRaidPlan)

function WI:ShowImportPlanPopup()
  importTitle:SetText(L.IMPORT_TITLE)
  importLoadBtn:SetText(L.IMPORT_BTN_LOAD)
  importHint:SetText(L.IMPORT_HINT)
  importEdit:SetText("")
  importFrame:Show()
  importEdit:SetFocus()
end

local function RoleCodeLabel(role)
  if role == "T" or role == "tank" then return L.BUILDER_ROLE_T end
  if role == "H" or role == "healer" then return L.BUILDER_ROLE_H end
  if role == "R" or role == "ranged" then return L.BUILDER_ROLE_R end
  return L.BUILDER_ROLE_M
end

local function StartInviteAllMissing()
  local plan = GetActiveRaidPlan()
  if not plan or not plan.members or #plan.members == 0 then
    PrintMsg(L.MSG_PLAN_BAD)
    return
  end
  local forceAll = IsShiftKeyDown()
  local nowT = GetTime()
  local inGrp, numRaid = GetCurrentGroupLookup()
  local myLow = strlower(StripRealm(UnitName("player") or ""))
  builderInviteQueue = {}
  local skippedRecent = 0
  for _, m in ipairs(plan.members) do
    local grp = tonumber(m.group) or 0
    local clean = StripRealm(m.name)
    local low = strlower(clean)
    if grp >= 1 and clean ~= "" and low ~= myLow and not inGrp[low] then
      if not forceAll and builderInvitedAt[low] and (nowT - builderInvitedAt[low]) < 20 then
        skippedRecent = skippedRecent + 1
      else
        tinsert(builderInviteQueue, clean)
      end
    end
  end
  if #builderInviteQueue == 0 then
    if skippedRecent > 0 then
      PrintMsg(L.MSG_INVITE_RECENT_SKIP)
    else
      PrintMsg(L.MSG_INVITE_ALL_NONE)
    end
    return
  end
  if (tonumber(plan.size) or 25) > 5 and numRaid == 0 then
    builderAutoConvert = true
    if (GetNumPartyMembers() or 0) >= 1 then
      ConvertToRaid()
    end
  end
  builderInviteTimer = 0.05
  PrintMsg(string.format(L.MSG_INVITE_ALL_START, #builderInviteQueue))
end

local function StepSortRaidGroups()
  local plan = GetActiveRaidPlan()
  if not plan or not plan.members then return false end
  if InCombatLockdown() then
    builderSortActive = false
    PrintMsg(L.MSG_SORT_COMBAT)
    return false
  end
  local numRaid = GetNumRaidMembers() or 0
  if numRaid == 0 then
    builderSortActive = false
    return false
  end
  local maxGrp = (tonumber(plan.size) == 10) and 2 or 5
  local targetByLow = {}
  for _, m in ipairs(plan.members) do
    local g = tonumber(m.group) or 0
    if g >= 1 and g <= maxGrp then
      targetByLow[strlower(StripRealm(m.name))] = g
    end
  end

  local grpCounts = { [1]=0, [2]=0, [3]=0, [4]=0, [5]=0, [6]=0, [7]=0, [8]=0 }
  local roster = {}
  for i = 1, numRaid do
    local rName, _, sg = GetRaidRosterInfo(i)
    if rName and sg then
      grpCounts[sg] = (grpCounts[sg] or 0) + 1
      tinsert(roster, { index = i, low = strlower(StripRealm(rName)), sg = sg })
    end
  end

  -- Pass 1: direct move into non-full target subgroup
  for _, r in ipairs(roster) do
    local want = targetByLow[r.low]
    if want and r.sg ~= want and (grpCounts[want] or 0) < 5 then
      SetRaidSubgroup(r.index, want)
      builderSortMoves = builderSortMoves + 1
      return true
    end
  end

  -- Pass 2: swap with someone currently sitting in `want` who doesn't belong there
  for _, r in ipairs(roster) do
    local want = targetByLow[r.low]
    if want and r.sg ~= want then
      for _, other in ipairs(roster) do
        if other.sg == want and targetByLow[other.low] ~= want then
          SwapRaidSubgroup(r.index, other.index)
          builderSortMoves = builderSortMoves + 1
          return true
        end
      end
    end
  end

  return false
end

local function StartSortRaidGroups()
  if InCombatLockdown() then
    PrintMsg(L.MSG_SORT_COMBAT)
    return
  end
  if (GetNumRaidMembers() or 0) == 0 then
    PrintMsg(L.MSG_SORT_NOT_RAID)
    return
  end
  if not (IsRaidLeader() or IsRaidOfficer()) then
    PrintMsg(L.MSG_SORT_NO_PERM)
    return
  end
  builderSortMoves = 0
  builderSortSteps = 0
  if StepSortRaidGroups() then
    builderSortActive = true
    builderSortTimer = 0.22
    PrintMsg(L.MSG_SORT_START)
  else
    PrintMsg(L.MSG_SORT_ALREADY)
  end
end

-------------------------------------------------------------------------------
-- 3. Live Side Panel Attached Directly to Blizzard InspectFrame!
-------------------------------------------------------------------------------
local sidePanel = nil

-- Native WoW 3.3.5a inline status icons (renders cleanly in ALL Cyrillic/Latin fonts!)
local ICO_OK   = "|TInterface\\RaidFrame\\ReadyCheck-Ready:13:13:0:0|t "
local ICO_ERR  = "|TInterface\\RaidFrame\\ReadyCheck-NotReady:13:13:0:0|t "
local ICO_WARN = "|TInterface\\DialogFrame\\UI-Dialog-Icon-AlertNew:13:13:0:0|t "
local ICO_WAIT = "|TInterface\\RaidFrame\\ReadyCheck-Waiting:13:13:0:0|t "

UpdateInspectSidePanel = function()
  if not sidePanel or not InspectFrame or not InspectFrame:IsShown() then return end
  local unit = InspectFrame.unit or "target"
  if not UnitExists(unit) or not UnitIsPlayer(unit) then
    sidePanel:Hide()
    return
  end

  local name = StripRealm(UnitName(unit))
  local _, engClass = UnitClass(unit)
  local audit = AuditUnitInGame(unit)
  local sync = GetSyncPlayer(name)

  sidePanel.targetName = name
  sidePanel:Show()

  SetClassIcon(sidePanel.clsIcon, engClass)
  sidePanel.nameTxt:SetText("|c" .. (CLASS_HEX[engClass] or "ffffffff") .. name .. "|r")

  if not audit then
    sidePanel.bodyTxt:SetText(L.LOADING_GEAR)
    return
  end

  local lines = {}
  local gHex = GradeColorHex(audit.grade)
  tinsert(lines, string.format("|cffe2b76bGS:|r |cffffffff%d|r  |cff8fa3bf(iLvl %d)|r", audit.gs, audit.ilvl))
  tinsert(lines, string.format("|cffe2b76b%s|r |c%s%s (%d%%)|r", L.SIDE_AUDIT, gHex, audit.grade, audit.score))
  if audit.spec ~= "" then
    tinsert(lines, "|cffe2b76b" .. L.SIDE_SPEC .. "|r |cff7dd3fc" .. audit.spec .. "|r")
  end
  tinsert(lines, " ")

  if audit.missEnch == 0 then
    tinsert(lines, ICO_OK .. L.SIDE_ENCH_OK)
  else
    tinsert(lines, ICO_ERR .. string.format(L.SIDE_ENCH_MISS, audit.missEnch))
    tinsert(lines, "|cfffca5a5  " .. FormatSlotList(audit.missEnchSlots) .. "|r")
  end

  if audit.gemsUnknown then
    tinsert(lines, ICO_WAIT .. L.SIDE_GEMS_UNK)
  elseif audit.missGem == 0 then
    tinsert(lines, ICO_OK .. L.SIDE_GEMS_OK)
  else
    tinsert(lines, ICO_ERR .. string.format(L.SIDE_GEMS_MISS, audit.missGem))
    tinsert(lines, "|cfffca5a5  " .. FormatEmptySocketList(audit.emptySocketSlots) .. "|r")
  end

  if audit.pvp == 0 then
    tinsert(lines, ICO_OK .. L.SIDE_PVP_OK)
  else
    tinsert(lines, ICO_WARN .. string.format(L.SIDE_PVP_FOUND, audit.pvp))
    tinsert(lines, "|cffe9d5ff  " .. FormatSlotList(audit.pvpSlots) .. "|r")
  end

  if sync then
    tinsert(lines, " ")
    tinsert(lines, L.SIDE_ARMORY_HDR)
    if sync.profs and sync.profs ~= "" then
      tinsert(lines, string.format(L.SIDE_PROFS, sync.profs))
    end
    if sync.badges and sync.badges ~= "" then
      tinsert(lines, string.format(L.SIDE_RAIDS, sync.badges))
    else
      tinsert(lines, L.SIDE_RAIDS_NONE)
    end
  end

  sidePanel.bodyTxt:SetText(table.concat(lines, "\n"))
end

local function CreateInspectSidePanel()
  if sidePanel or not InspectFrame then return end
  sidePanel = CreateFrame("Frame", "WarmaneInspectorSidePanel", InspectFrame)
  sidePanel:SetSize(244, 360)
  sidePanel:SetPoint("TOPLEFT", InspectFrame, "TOPRIGHT", -28, -14)
  sidePanel:SetBackdrop({
    bgFile = "Interface\\DialogFrame\\UI-DialogBox-Background-Dark",
    edgeFile = "Interface\\Tooltips\\UI-Tooltip-Border",
    tile = true, tileSize = 16, edgeSize = 14,
    insets = { left = 4, right = 4, top = 4, bottom = 4 },
  })
  sidePanel:SetBackdropColor(0.04, 0.06, 0.11, 0.96)
  sidePanel:SetBackdropBorderColor(0.88, 0.72, 0.42, 0.85)

  sidePanel.hdr = sidePanel:CreateFontString(nil, "OVERLAY", "GameFontNormal")
  sidePanel.hdr:SetPoint("TOPLEFT", 12, -10)
  sidePanel.hdr:SetPoint("TOPRIGHT", -12, -10)
  sidePanel.hdr:SetHeight(16)
  ClampSingleLine(sidePanel.hdr, "LEFT")
  sidePanel.hdr:SetText(L.SIDE_HEADER)

  sidePanel.clsIcon = sidePanel:CreateTexture(nil, "ARTWORK")
  sidePanel.clsIcon:SetSize(20, 20)
  sidePanel.clsIcon:SetPoint("TOPLEFT", 12, -30)

  sidePanel.nameTxt = sidePanel:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
  sidePanel.nameTxt:SetPoint("LEFT", sidePanel.clsIcon, "RIGHT", 6, 0)
  sidePanel.nameTxt:SetPoint("RIGHT", sidePanel, "RIGHT", -12, 0)
  sidePanel.nameTxt:SetHeight(16)
  ClampSingleLine(sidePanel.nameTxt, "LEFT")

  sidePanel.bodyTxt = sidePanel:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  sidePanel.bodyTxt:SetPoint("TOPLEFT", 12, -58)
  sidePanel.bodyTxt:SetPoint("BOTTOMRIGHT", -12, 66)
  sidePanel.bodyTxt:SetJustifyH("LEFT")
  sidePanel.bodyTxt:SetJustifyV("TOP")
  sidePanel.bodyTxt:SetSpacing(2)

  sidePanel.btnArmory = CreateFrame("Button", nil, sidePanel, "UIPanelButtonTemplate")
  sidePanel.btnArmory:SetSize(218, 24)
  sidePanel.btnArmory:SetPoint("BOTTOM", 0, 36)
  sidePanel.btnArmory:SetText(L.BTN_SIDE_OVERLAY)
  sidePanel.btnArmory:SetScript("OnClick", function()
    if sidePanel.targetName then WI:SendToOverlay(sidePanel.targetName) end
  end)

  sidePanel.btnReport = CreateFrame("Button", nil, sidePanel, "UIPanelButtonTemplate")
  sidePanel.btnReport:SetSize(218, 22)
  sidePanel.btnReport:SetPoint("BOTTOM", 0, 10)
  sidePanel.btnReport:SetText(L.BTN_SIDE_REPORT)
  sidePanel.btnReport:SetScript("OnClick", function()
    if sidePanel.targetName then SendReportToGroupOrSelf(sidePanel.targetName) end
  end)

  InspectFrame:HookScript("OnShow", function()
    UpdateInspectSidePanel()
  end)
end

-------------------------------------------------------------------------------
-- 4. Native Context Menu ("Warmane Inspect" -> Overlay) + Secure Raid Controls
-- Works inside DropDownList1 for BOTH Horde & Alliance players (including ElvUI
-- solo enemy targets and Arena enemies), hides cleanly on NPCs/bosses, AND wraps
-- Blizzard's protected RAID_MAINTANK / RAID_MAINASSIST / SET_FOCUS / CLEAR_FOCUS
-- buttons with SecureActionButtonTemplate overlays so Raid Leaders NEVER get
-- ADDON_ACTION_BLOCKED when assigning Main Tank / Main Assist or Focus in 3.3.5a!
-------------------------------------------------------------------------------
UnitPopupButtons["WARMANE_INSPECT"] = {
  text = L.POPUP_MENU,
  dist = 0,
}

local PLAYER_MENUS = {
  "FRIEND", "PLAYER", "PARTY", "RAID_PLAYER", "RAID",
  "GUILD", "CHAT_ROSTER", "SELF", "FOCUS", "TARGET", "ARENAENEMY",
}
for _, menuName in ipairs(PLAYER_MENUS) do
  local menu = UnitPopupMenus[menuName]
  if menu then
    local exists = false
    for _, item in ipairs(menu) do
      if item == "WARMANE_INSPECT" then exists = true; break end
    end
    if not exists then
      local insertPos = #menu
      for idx, item in ipairs(menu) do
        if item == "CANCEL" then insertPos = idx; break end
      end
      tinsert(menu, insertPos, "WARMANE_INSPECT")
    end
  end
end

-- Hide "Warmane Inspect" on NPCs/bosses (when menu is TARGET/FOCUS for a non-player unit)
hooksecurefunc("UnitPopup_HideButtons", function()
  local dropdownMenu = UIDROPDOWNMENU_INIT_MENU
  if not dropdownMenu or not dropdownMenu.which then return end
  local menu = UnitPopupMenus[dropdownMenu.which]
  if not menu then return end
  local isNonPlayer = dropdownMenu.unit and not UnitIsPlayer(dropdownMenu.unit)
  if not isNonPlayer then return end
  local shownLevel = UnitPopupShown and UnitPopupShown[UIDROPDOWNMENU_MENU_LEVEL]
  if not shownLevel then return end
  for idx, value in ipairs(menu) do
    if value == "WARMANE_INSPECT" then
      shownLevel[idx] = 0
    end
  end
end)

hooksecurefunc("UnitPopup_OnClick", function(self)
  if self.value == "WARMANE_INSPECT" then
    local dropdown = UIDROPDOWNMENU_INIT_MENU
    local name = dropdown and dropdown.name
    if (not name or name == "") and dropdown and dropdown.unit then
      name = UnitName(dropdown.unit)
    end
    if name and name ~= "" then
      WI:SendToOverlay(name)
    end
  end
end)

-- SecureActionButtonTemplate overlays for protected UnitPopup actions in WotLK 3.3.5a
-- Ensures RAID_MAINTANK, RAID_MAINASSIST, SET_FOCUS, and CLEAR_FOCUS NEVER fail with
-- ADDON_ACTION_BLOCKED even for Raid Leaders running vanilla Blizzard UI (without ElvUI_Extras).
local securePopupState = CreateFrame("Frame", "WarmaneInspectorSecurePopupState", UIParent, "SecureHandlerStateTemplate")
securePopupState:SetAttribute("_onstate-combatstate", [[
  if newstate == "hide" then
    local b1 = self:GetFrameRef("maintank")
    local b2 = self:GetFrameRef("mainassist")
    local b3 = self:GetFrameRef("focus")
    local b4 = self:GetFrameRef("clearfocus")
    if b1 then b1:ClearAllPoints(); b1:Hide() end
    if b2 then b2:ClearAllPoints(); b2:Hide() end
    if b3 then b3:ClearAllPoints(); b3:Hide() end
    if b4 then b4:ClearAllPoints(); b4:Hide() end
  end
]])
RegisterStateDriver(securePopupState, "combatstate", "[combat] hide; show")

local function CreateSecurePopupOverlay(frameName, refKey, attrType, attrAction, macroText)
  local btn = CreateFrame("Button", frameName, UIParent, "SecureActionButtonTemplate")
  btn:SetFrameStrata("TOOLTIP")
  btn:RegisterForClicks("LeftButtonUp")
  btn:SetAttribute("type", attrType)
  if attrAction then btn:SetAttribute("action", attrAction) end
  if macroText then btn:SetAttribute("macrotext", macroText) end
  btn:Hide()
  btn:SetScript("PostClick", function()
    CloseDropDownMenus()
  end)
  securePopupState:SetFrameRef(refKey, btn)
  return btn
end

local secMaintankBtn   = CreateSecurePopupOverlay("WarmaneInspectorSecTankBtn",       "maintank",   "maintank",   "toggle", nil)
local secMainassistBtn = CreateSecurePopupOverlay("WarmaneInspectorSecAssistBtn",     "mainassist", "mainassist", "toggle", nil)
local secFocusBtn      = CreateSecurePopupOverlay("WarmaneInspectorSecFocusBtn",      "focus",      "focus",      nil,      nil)
local secClearFocusBtn = CreateSecurePopupOverlay("WarmaneInspectorSecClearFocusBtn", "clearfocus", "macro",      nil,      "/clearfocus")

local function HideSecurePopupOverlays()
  if InCombatLockdown() then return end
  for _, b in ipairs({ secMaintankBtn, secMainassistBtn, secFocusBtn, secClearFocusBtn }) do
    b:ClearAllPoints()
    b:Hide()
  end
end

local function AttachSecurePopupOverlay(origBtn, secBtn, unitToken)
  if InCombatLockdown() or not origBtn or not secBtn then return end
  secBtn:ClearAllPoints()
  secBtn:SetAllPoints(origBtn)
  if unitToken then
    secBtn:SetAttribute("unit", unitToken)
  end
  secBtn:SetScript("OnEnter", function()
    local fn = origBtn:GetScript("OnEnter")
    if fn then fn(origBtn) end
  end)
  secBtn:SetScript("OnLeave", function()
    local fn = origBtn:GetScript("OnLeave")
    if fn then fn(origBtn) end
  end)
  secBtn:SetScript("OnMouseDown", function()
    origBtn:SetButtonState("PUSHED")
  end)
  secBtn:SetScript("OnMouseUp", function()
    origBtn:SetButtonState("NORMAL")
  end)
  secBtn:Show()
end

local function ResolvePopupUnitToken(dropdownMenu, unit, name, userData)
  if unit and unit ~= "" then return unit end
  if dropdownMenu and dropdownMenu.unit and dropdownMenu.unit ~= "" then
    return dropdownMenu.unit
  end
  local idx = tonumber(userData) or (dropdownMenu and tonumber(dropdownMenu.userData))
  if idx and idx >= 1 and idx <= 40 then
    return "raid" .. idx
  end
  local targetName = (name and name ~= "" and name) or (dropdownMenu and dropdownMenu.name)
  if targetName and targetName ~= "" then
    local lowTarget = strlower(StripRealm(targetName))
    local numRaid = GetNumRaidMembers() or 0
    for i = 1, numRaid do
      local rName = GetRaidRosterInfo(i)
      if rName and strlower(StripRealm(rName)) == lowTarget then
        return "raid" .. i
      end
    end
    local numParty = GetNumPartyMembers() or 0
    for i = 1, numParty do
      local pName = UnitName("party" .. i)
      if pName and strlower(StripRealm(pName)) == lowTarget then
        return "party" .. i
      end
    end
  end
  return "target"
end

hooksecurefunc("UnitPopup_ShowMenu", function(dropdownMenu, which, unit, name, userData)
  if UIDROPDOWNMENU_MENU_LEVEL ~= 1 or InCombatLockdown() then return end
  HideSecurePopupOverlays()

  local targetUnit = ResolvePopupUnitToken(dropdownMenu, unit, name, userData)
  local hasElvTank = _G["ElvUI_SecureTankButton"] and _G["ElvUI_SecureTankButton"]:IsShown()
  local hasElvAssist = _G["ElvUI_SecureAssistButton"] and _G["ElvUI_SecureAssistButton"]:IsShown()

  for i = 1, UIDROPDOWNMENU_MAXBUTTONS do
    local button = _G["DropDownList1Button" .. i]
    if button and button:IsShown() then
      local val = button.value
      if val == "RAID_MAINTANK" and not hasElvTank then
        AttachSecurePopupOverlay(button, secMaintankBtn, targetUnit)
      elseif val == "RAID_MAINASSIST" and not hasElvAssist then
        AttachSecurePopupOverlay(button, secMainassistBtn, targetUnit)
      elseif val == "SET_FOCUS" then
        AttachSecurePopupOverlay(button, secFocusBtn, targetUnit)
      elseif val == "CLEAR_FOCUS" then
        AttachSecurePopupOverlay(button, secClearFocusBtn, nil)
      end
    end
  end
end)

if DropDownList1 then
  DropDownList1:HookScript("OnHide", HideSecurePopupOverlays)
end

-------------------------------------------------------------------------------
-- 5. GameTooltip Integration (Synced Armory + Live Session Audit)
-------------------------------------------------------------------------------
GameTooltip:HookScript("OnTooltipSetUnit", function(tooltip)
  if WarmaneInspectorDB and WarmaneInspectorDB.tooltipEnabled == false then return end
  local _, unit = tooltip:GetUnit()
  if not unit or not UnitIsPlayer(unit) then return end

  local name = StripRealm(UnitName(unit))
  local sync = GetSyncPlayer(name)
  local live = liveAuditCache[strlower(name)]
  if not sync and not live then return end

  local gs = (live and live.gs > 0) and live.gs or (sync and sync.gs) or 0
  local ilvl = (live and live.ilvl > 0) and live.ilvl or (sync and sync.ilvl) or 0
  local grade = (live and live.grade) or (sync and sync.grade) or ""
  local score = (live and live.score) or (sync and sync.score) or 0
  local missEnch = (live and live.missEnch) or (sync and sync.missEnch) or 0
  local missGem = (live and live.missGem) or (sync and sync.missGem) or 0
  local pvp = (live and live.pvp) or (sync and sync.pvp) or 0
  local spec = (live and live.spec ~= "" and live.spec) or (sync and sync.spec) or ""

  tooltip:AddLine(" ")
  if gs > 0 or grade ~= "" then
    local tag = live and "|cff4ade80[Live]|r " or ""
    tooltip:AddDoubleLine(
      tag .. "|cff38bdf8WI:|r " .. (gs > 0 and (gs .. " GS (iLvl " .. ilvl .. ")") or L.TT_AUDIT_FALLBACK),
      L.TT_GRADE .. " |c" .. GradeColorHex(grade) .. grade .. " (" .. score .. "%)|r",
      0.9, 0.94, 1, 1, 1, 1
    )
    if spec ~= "" then
      tooltip:AddDoubleLine(L.TT_SPEC, spec, 0.6, 0.7, 0.85, 1, 0.85, 0.45)
    end
    local issues = {}
    if missEnch > 0 then tinsert(issues, "|cfff87171-" .. missEnch .. " " .. L.TT_ENCH_SHORT .. "|r") end
    if missGem > 0 then tinsert(issues, "|cfff87171-" .. missGem .. " " .. L.TT_GEM_SHORT .. "|r") end
    if pvp > 0 then tinsert(issues, "|cffd8b4fe" .. pvp .. " PvP|r") end
    if #issues > 0 then
      tooltip:AddDoubleLine(L.TT_ISSUES, table.concat(issues, ", "), 0.6, 0.7, 0.85, 1, 1, 1)
    else
      tooltip:AddDoubleLine(L.TT_AUDIT, L.TT_ALL_OK, 0.6, 0.7, 0.85, 0.3, 0.9, 0.5)
    end
  end

  if sync and sync.badges and sync.badges ~= "" then
    tooltip:AddDoubleLine(L.TT_RAIDS, sync.badges, 0.6, 0.7, 0.85, 0.9, 0.72, 0.42)
  end
  if sync and sync.profs and sync.profs ~= "" then
    tooltip:AddDoubleLine(L.TT_PROFS, sync.profs, 0.6, 0.7, 0.85, 0.85, 0.9, 1)
  end
end)

-------------------------------------------------------------------------------
-- 6. Main In-Game Raid Leader Window (/wi) — 4 Tabs!
-------------------------------------------------------------------------------
mainFrame = CreateFrame("Frame", "WarmaneInspectorFrame", UIParent)
mainFrame:SetSize(756, 480)
mainFrame:SetPoint("CENTER")
mainFrame:SetFrameStrata("HIGH")
mainFrame:SetMovable(true)
mainFrame:EnableMouse(true)
mainFrame:RegisterForDrag("LeftButton")
mainFrame:SetScript("OnDragStart", mainFrame.StartMoving)
mainFrame:SetScript("OnDragStop", mainFrame.StopMovingOrSizing)
mainFrame:SetBackdrop({
  bgFile = "Interface\\DialogFrame\\UI-DialogBox-Background-Dark",
  edgeFile = "Interface\\Tooltips\\UI-Tooltip-Border",
  tile = true, tileSize = 16, edgeSize = 16,
  insets = { left = 4, right = 4, top = 4, bottom = 4 },
})
mainFrame:SetBackdropColor(0.04, 0.06, 0.11, 0.96)
mainFrame:SetBackdropBorderColor(0.88, 0.72, 0.42, 0.85)
mainFrame:Hide()
tinsert(UISpecialFrames, "WarmaneInspectorFrame")

local titleIcon = mainFrame:CreateTexture(nil, "ARTWORK")
titleIcon:SetSize(22, 22)
titleIcon:SetPoint("TOPLEFT", 14, -12)
titleIcon:SetTexture("Interface\\Icons\\Achievement_Boss_LichKing")
titleIcon:SetTexCoord(0.08, 0.92, 0.08, 0.92)

local closeBtn = CreateFrame("Button", nil, mainFrame, "UIPanelCloseButton")
closeBtn:SetPoint("TOPRIGHT", -4, -4)

-- Live EN / UA Language Switcher Button in top-right header
local langBtn = CreateFrame("Button", nil, mainFrame, "UIPanelButtonTemplate")
langBtn:SetSize(38, 20)
langBtn:SetPoint("RIGHT", closeBtn, "LEFT", -4, 0)
langBtn:SetText(L.LANG_CODE)
langBtn:SetScript("OnClick", function()
  WarmaneInspectorDB = WarmaneInspectorDB or {}
  local cur = WarmaneInspector_ResolveLocale()
  WarmaneInspectorDB.lang = (cur == "ua") and "en" or "ua"
  ApplyLocale()
  PrintMsg(string.format(L.MSG_LANG_SET, L.LANG_CODE))
end)
langBtn:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_BOTTOMLEFT")
  GameTooltip:AddLine(L.TIP_LANG_TITLE)
  GameTooltip:AddLine(L.TIP_LANG_DESC, 0.85, 0.9, 1, true)
  GameTooltip:Show()
end)
langBtn:SetScript("OnLeave", function() GameTooltip:Hide() end)

local syncInfoText = mainFrame:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
syncInfoText:SetPoint("RIGHT", langBtn, "LEFT", -10, 0)
syncInfoText:SetHeight(16)
ClampSingleLine(syncInfoText, "RIGHT")
syncInfoText:SetTextColor(0.6, 0.7, 0.85)

local titleText = mainFrame:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
titleText:SetPoint("LEFT", titleIcon, "RIGHT", 8, 0)
titleText:SetPoint("RIGHT", syncInfoText, "LEFT", -10, 0)
titleText:SetHeight(18)
ClampSingleLine(titleText, "LEFT")
titleText:SetText("|cff38bdf8Warmane|r |cffe2b76bInspector|r  |cff8fa3bf" .. L.PANEL_SUBTITLE .. "|r")

-- Tab Bar (5 equal-width tabs filling full 728px inner width: 5*140 + 4*7 = 728)
local activeTab = "raid" -- raid | builder | pugs | sync | target
local searchQuery = ""

local tabRaid = CreateFrame("Button", nil, mainFrame, "UIPanelButtonTemplate")
tabRaid:SetSize(140, 24)
tabRaid:SetPoint("TOPLEFT", 14, -44)
tabRaid:SetText(L.TAB_RAID)
ClampButtonLabel(tabRaid, 6)

local tabBuilder = CreateFrame("Button", nil, mainFrame, "UIPanelButtonTemplate")
tabBuilder:SetSize(140, 24)
tabBuilder:SetPoint("LEFT", tabRaid, "RIGHT", 7, 0)
tabBuilder:SetText(L.TAB_BUILDER)
ClampButtonLabel(tabBuilder, 6)

local tabPugs = CreateFrame("Button", nil, mainFrame, "UIPanelButtonTemplate")
tabPugs:SetSize(140, 24)
tabPugs:SetPoint("LEFT", tabBuilder, "RIGHT", 7, 0)
tabPugs:SetText(L.TAB_PUGS)
ClampButtonLabel(tabPugs, 6)

local tabSync = CreateFrame("Button", nil, mainFrame, "UIPanelButtonTemplate")
tabSync:SetSize(140, 24)
tabSync:SetPoint("LEFT", tabPugs, "RIGHT", 7, 0)
tabSync:SetText(L.TAB_SYNC)
ClampButtonLabel(tabSync, 6)

local tabTarget = CreateFrame("Button", nil, mainFrame, "UIPanelButtonTemplate")
tabTarget:SetSize(140, 24)
tabTarget:SetPoint("LEFT", tabSync, "RIGHT", 7, 0)
tabTarget:SetText(L.TAB_TARGET)
ClampButtonLabel(tabTarget, 6)

-- Context Toolbar (inner width: 728px, strictly bounded on left and right)
local toolbarFrame = CreateFrame("Frame", nil, mainFrame)
toolbarFrame:SetPoint("TOPLEFT", 14, -74)
toolbarFrame:SetPoint("TOPRIGHT", -14, -74)
toolbarFrame:SetHeight(28)

local btnScanRaid = CreateFrame("Button", nil, toolbarFrame, "UIPanelButtonTemplate")
btnScanRaid:SetSize(158, 22)
btnScanRaid:SetPoint("LEFT", 0, 0)
btnScanRaid:SetText(L.BTN_SCAN_RAID)
ClampButtonLabel(btnScanRaid, 5)

local btnCopyRaid = CreateFrame("Button", nil, toolbarFrame, "UIPanelButtonTemplate")
btnCopyRaid:SetSize(158, 22)
btnCopyRaid:SetPoint("LEFT", btnScanRaid, "RIGHT", 6, 0)
btnCopyRaid:SetText(L.BTN_COPY_RAID)
ClampButtonLabel(btnCopyRaid, 5)

local scanStatusTxt = toolbarFrame:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
scanStatusTxt:SetPoint("LEFT", btnCopyRaid, "RIGHT", 10, 0)
scanStatusTxt:SetPoint("RIGHT", toolbarFrame, "RIGHT", -2, 0)
scanStatusTxt:SetHeight(16)
ClampSingleLine(scanStatusTxt, "LEFT")
scanStatusTxt:SetTextColor(0.55, 0.7, 0.85)

-- Builder / Invite Toolbar Controls (114+5+96+5+106+5+86 = 417px -> 301px bounded status)
local btnBuilderInviteAll = CreateFrame("Button", nil, toolbarFrame, "UIPanelButtonTemplate")
btnBuilderInviteAll:SetSize(114, 22)
btnBuilderInviteAll:SetPoint("LEFT", 0, 0)
btnBuilderInviteAll:SetText(L.BTN_INVITE_ALL)
ClampButtonLabel(btnBuilderInviteAll, 5)
btnBuilderInviteAll:Hide()

local btnBuilderSortGroups = CreateFrame("Button", nil, toolbarFrame, "UIPanelButtonTemplate")
btnBuilderSortGroups:SetSize(96, 22)
btnBuilderSortGroups:SetPoint("LEFT", btnBuilderInviteAll, "RIGHT", 5, 0)
btnBuilderSortGroups:SetText(L.BTN_SORT_GROUPS)
ClampButtonLabel(btnBuilderSortGroups, 5)
btnBuilderSortGroups:Hide()

local btnBuilderImport = CreateFrame("Button", nil, toolbarFrame, "UIPanelButtonTemplate")
btnBuilderImport:SetSize(106, 22)
btnBuilderImport:SetPoint("LEFT", btnBuilderSortGroups, "RIGHT", 5, 0)
btnBuilderImport:SetText(L.BTN_IMPORT_PLAN)
ClampButtonLabel(btnBuilderImport, 5)
btnBuilderImport:Hide()

local btnBuilderClear = CreateFrame("Button", nil, toolbarFrame, "UIPanelButtonTemplate")
btnBuilderClear:SetSize(86, 22)
btnBuilderClear:SetPoint("LEFT", btnBuilderImport, "RIGHT", 5, 0)
btnBuilderClear:SetText(L.BTN_CLEAR_PLAN)
ClampButtonLabel(btnBuilderClear, 5)
btnBuilderClear:Hide()

local builderStatusTxt = toolbarFrame:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
builderStatusTxt:SetPoint("LEFT", btnBuilderClear, "RIGHT", 8, 0)
builderStatusTxt:SetPoint("RIGHT", toolbarFrame, "RIGHT", -2, 0)
builderStatusTxt:SetHeight(16)
ClampSingleLine(builderStatusTxt, "RIGHT")
builderStatusTxt:SetTextColor(0.85, 0.9, 1)
builderStatusTxt:Hide()

local searchBox = CreateFrame("EditBox", "WarmaneInspectorSearch", toolbarFrame, "InputBoxTemplate")
searchBox:SetSize(138, 22)
searchBox:SetPoint("LEFT", 5, 0)
searchBox:SetAutoFocus(false)
searchBox:Hide()

-- Armory DB Management Controls (Filter, Sort, Prune PUGs, Clear All / Restore, Counter)
local syncFilter = "all" -- all | guild | pugs | recent
local syncSort = "gs"    -- gs | recent | score | name

local btnSyncFilter = CreateFrame("Button", nil, toolbarFrame, "UIPanelButtonTemplate")
btnSyncFilter:SetSize(108, 22)
btnSyncFilter:SetPoint("LEFT", searchBox, "RIGHT", 6, 0)
btnSyncFilter:SetText("All")
ClampButtonLabel(btnSyncFilter, 5)
btnSyncFilter:Hide()

local btnSyncSort = CreateFrame("Button", nil, toolbarFrame, "UIPanelButtonTemplate")
btnSyncSort:SetSize(98, 22)
btnSyncSort:SetPoint("LEFT", btnSyncFilter, "RIGHT", 5, 0)
btnSyncSort:SetText(L.SYNC_SORT_GS)
ClampButtonLabel(btnSyncSort, 5)
btnSyncSort:Hide()

local btnSyncClean = CreateFrame("Button", nil, toolbarFrame, "UIPanelButtonTemplate")
btnSyncClean:SetSize(104, 22)
btnSyncClean:SetPoint("LEFT", btnSyncSort, "RIGHT", 5, 0)
btnSyncClean:SetText(L.BTN_SYNC_CLEAN)
ClampButtonLabel(btnSyncClean, 5)
btnSyncClean:Hide()

local btnSyncClearAll = CreateFrame("Button", nil, toolbarFrame, "UIPanelButtonTemplate")
btnSyncClearAll:SetSize(108, 22)
btnSyncClearAll:SetPoint("LEFT", btnSyncClean, "RIGHT", 5, 0)
btnSyncClearAll:SetText(L.BTN_SYNC_CLEAR_ALL)
ClampButtonLabel(btnSyncClearAll, 5)
btnSyncClearAll:Hide()

local syncCountTxt = toolbarFrame:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
syncCountTxt:SetPoint("LEFT", btnSyncClearAll, "RIGHT", 6, 0)
syncCountTxt:SetPoint("RIGHT", toolbarFrame, "RIGHT", -2, 0)
syncCountTxt:SetHeight(16)
ClampSingleLine(syncCountTxt, "RIGHT")
syncCountTxt:Hide()

local btnClearPugs = CreateFrame("Button", nil, toolbarFrame, "UIPanelButtonTemplate")
btnClearPugs:SetSize(142, 22)
btnClearPugs:SetPoint("LEFT", 0, 0)
btnClearPugs:SetText(L.BTN_CLEAR_PUGS)
ClampButtonLabel(btnClearPugs, 5)
btnClearPugs:Hide()

local pugsHint = toolbarFrame:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
pugsHint:SetPoint("LEFT", btnClearPugs, "RIGHT", 10, 0)
pugsHint:SetPoint("RIGHT", toolbarFrame, "RIGHT", -2, 0)
pugsHint:SetHeight(16)
ClampSingleLine(pugsHint, "LEFT")
pugsHint:SetText(L.PUGS_HINT)
pugsHint:Hide()

-- Properly aligned column headers (exact same X offsets as row columns!)
local colHeaderFrame = CreateFrame("Frame", nil, mainFrame)
colHeaderFrame:SetPoint("TOPLEFT", 14, -104)
colHeaderFrame:SetPoint("TOPRIGHT", -14, -104)
colHeaderFrame:SetHeight(18)

local hdr1 = colHeaderFrame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
hdr1:SetPoint("LEFT", 26, 0); hdr1:SetSize(122, 16); ClampSingleLine(hdr1, "LEFT")
local hdr2 = colHeaderFrame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
hdr2:SetPoint("LEFT", 150, 0); hdr2:SetSize(58, 16); ClampSingleLine(hdr2, "LEFT")
local hdr3 = colHeaderFrame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
hdr3:SetPoint("LEFT", 210, 0); hdr3:SetSize(68, 16); ClampSingleLine(hdr3, "LEFT")
local hdr4 = colHeaderFrame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
hdr4:SetPoint("LEFT", 280, 0); hdr4:SetSize(94, 16); ClampSingleLine(hdr4, "LEFT")
local hdr5 = colHeaderFrame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
hdr5:SetPoint("LEFT", 378, 0); hdr5:SetSize(218, 16); ClampSingleLine(hdr5, "LEFT")

local function SetColumnHeaders(t1, t2, t3, t4, t5)
  hdr1:SetText("|cffe2b76b" .. t1 .. "|r")
  hdr2:SetText("|cffe2b76b" .. t2 .. "|r")
  hdr3:SetText("|cffe2b76b" .. t3 .. "|r")
  hdr4:SetText("|cffe2b76b" .. t4 .. "|r")
  hdr5:SetText("|cffe2b76b" .. t5 .. "|r")
end

-- Scrollable List Container (12 spacious single-line rows, flush 728px width)
local ROW_COUNT = 12
local rows = {}
local currentList = {}
local scrollOffset = 0

local listContainer = CreateFrame("Frame", nil, mainFrame)
listContainer:SetPoint("TOPLEFT", 14, -124)
listContainer:SetPoint("BOTTOMRIGHT", -14, 46)
listContainer:EnableMouseWheel(true)

for i = 1, ROW_COUNT do
  local row = CreateFrame("Button", nil, listContainer)
  row:SetSize(728, 24)
  row:SetPoint("TOPLEFT", 0, -(i - 1) * 24)
  row:RegisterForClicks("LeftButtonUp", "RightButtonUp")

  local hl = row:CreateTexture(nil, "HIGHLIGHT")
  hl:SetAllPoints()
  hl:SetTexture(0.22, 0.74, 0.97, 0.16)

  local bg = row:CreateTexture(nil, "BACKGROUND")
  bg:SetAllPoints()
  bg:SetTexture(1, 1, 1, (i % 2 == 0) and 0.035 or 0.0)

  row.icon = row:CreateTexture(nil, "ARTWORK")
  row.icon:SetSize(17, 17)
  row.icon:SetPoint("LEFT", 5, 0)

  row.nameTxt = row:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  row.nameTxt:SetPoint("LEFT", 26, 0)
  row.nameTxt:SetSize(122, 16)
  ClampSingleLine(row.nameTxt, "LEFT")

  row.col2 = row:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  row.col2:SetPoint("LEFT", 150, 0)
  row.col2:SetSize(58, 16)
  ClampSingleLine(row.col2, "LEFT")

  row.col3 = row:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  row.col3:SetPoint("LEFT", 210, 0)
  row.col3:SetSize(68, 16)
  ClampSingleLine(row.col3, "LEFT")

  row.col4 = row:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  row.col4:SetPoint("LEFT", 280, 0)
  row.col4:SetSize(94, 16)
  ClampSingleLine(row.col4, "LEFT")

  row.col5 = row:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
  row.col5:SetPoint("LEFT", 378, 0)
  row.col5:SetSize(218, 16)
  ClampSingleLine(row.col5, "LEFT")

  -- Action buttons on right side of each row (flush with 728px edge)
  row.btnArmory = CreateFrame("Button", nil, row, "UIPanelButtonTemplate")
  row.btnArmory:SetSize(64, 19)
  row.btnArmory:SetPoint("RIGHT", -2, 0)
  row.btnArmory:SetText("Armory")

  row.btnExtra = CreateFrame("Button", nil, row, "UIPanelButtonTemplate")
  row.btnExtra:SetSize(56, 19)
  row.btnExtra:SetPoint("RIGHT", row.btnArmory, "LEFT", -4, 0)
  row.btnExtra:SetText(L.BTN_REPORT)
  row.btnExtra:RegisterForClicks("LeftButtonUp", "RightButtonUp")

  row.btnDel = CreateFrame("Button", nil, row, "UIPanelButtonTemplate")
  row.btnDel:SetSize(20, 19)
  row.btnDel:SetPoint("RIGHT", row.btnExtra, "LEFT", -3, 0)
  row.btnDel:SetText("x")
  row.btnDel:Hide()

  row.btnDel:SetScript("OnClick", function()
    if not row.charName then return end
    if activeTab == "builder" then
      RemovePlayerFromActivePlan(row.charName)
    elseif activeTab == "pugs" then
      local low = strlower(StripRealm(row.charName))
      for idx = #pugWhispers, 1, -1 do
        if strlower(StripRealm(pugWhispers[idx].name)) == low then
          table.remove(pugWhispers, idx)
        end
      end
      if mainFrame:IsShown() then RebuildUI() end
    else
      WarmaneInspectorDB = WarmaneInspectorDB or {}
      WarmaneInspectorDB.hiddenSyncPlayers = WarmaneInspectorDB.hiddenSyncPlayers or {}
      WarmaneInspectorDB.hiddenSyncPlayers[strlower(StripRealm(row.charName))] = true
      PrintMsg(string.format(L.MSG_SYNC_HIDDEN_ONE, row.charName))
      if mainFrame:IsShown() then RebuildUI() end
    end
  end)
  row.btnDel:SetScript("OnEnter", function(self)
    GameTooltip:SetOwner(self, "ANCHOR_LEFT")
    if activeTab == "builder" then
      GameTooltip:AddLine(L.TIP_BUILDER_DEL_TITLE)
      GameTooltip:AddLine(L.TIP_BUILDER_DEL_DESC, 0.85, 0.9, 1, true)
    elseif activeTab == "pugs" then
      GameTooltip:AddLine(L.TIP_PUG_DEL_TITLE)
      GameTooltip:AddLine(L.TIP_PUG_DEL_DESC, 0.85, 0.9, 1, true)
    else
      GameTooltip:AddLine(L.TIP_SYNC_DEL_TITLE)
      GameTooltip:AddLine(L.TIP_SYNC_DEL_DESC, 0.85, 0.9, 1, true)
    end
    GameTooltip:Show()
  end)
  row.btnDel:SetScript("OnLeave", function() GameTooltip:Hide() end)

  row.btnArmory:SetScript("OnClick", function()
    if row.charName then WI:SendToOverlay(row.charName) end
  end)

  row.btnArmory:SetScript("OnEnter", function(self)
    GameTooltip:SetOwner(self, "ANCHOR_LEFT")
    GameTooltip:AddLine(L.TIP_ARMORY_TITLE)
    GameTooltip:AddLine(L.TIP_ARMORY_DESC, 0.85, 0.9, 1, true)
    GameTooltip:Show()
  end)
  row.btnArmory:SetScript("OnLeave", function() GameTooltip:Hide() end)

  row.btnExtra:SetScript("OnClick", function(_, btn)
    if not row.charName then return end
    if activeTab == "pugs" then
      InviteUnit(row.charName)
      PrintMsg(string.format(L.MSG_INVITED, row.charName))
    elseif activeTab == "builder" then
      if not row.inRaidAlready then
        local plan = GetActiveRaidPlan()
        if plan and (tonumber(plan.size) or 25) > 5 and (GetNumRaidMembers() or 0) == 0 then
          builderAutoConvert = true
          if (GetNumPartyMembers() or 0) >= 1 then ConvertToRaid() end
        end
        InviteUnit(row.charName)
        builderInvitedAt[strlower(StripRealm(row.charName))] = GetTime()
        PrintMsg(string.format(L.MSG_INVITED, row.charName))
        if mainFrame:IsShown() then RebuildUI() end
      end
    elseif btn == "RightButton" then
      ChatFrame_SendTell(row.charName)
    else
      SendReportToGroupOrSelf(row.charName)
    end
  end)

  row.btnExtra:SetScript("OnEnter", function(self)
    GameTooltip:SetOwner(self, "ANCHOR_LEFT")
    if activeTab == "pugs" or activeTab == "builder" then
      GameTooltip:AddLine(L.TIP_INV_TITLE)
      GameTooltip:AddLine(L.TIP_INV_DESC, 0.85, 0.9, 1, true)
    else
      GameTooltip:AddLine(L.TIP_REP_TITLE)
      GameTooltip:AddDoubleLine(L.TIP_LMB, L.TIP_REP_LMB, 0.9, 0.9, 0.9, 1, 0.82, 0.4)
      GameTooltip:AddDoubleLine(L.TIP_SHIFT_LMB, L.TIP_REP_SHIFT, 0.9, 0.9, 0.9, 0.45, 0.85, 1)
      GameTooltip:AddDoubleLine(L.TIP_RMB, L.TIP_REP_RMB, 0.9, 0.9, 0.9, 0.9, 0.6, 1)
    end
    GameTooltip:Show()
  end)
  row.btnExtra:SetScript("OnLeave", function() GameTooltip:Hide() end)

  row:SetScript("OnClick", function(self, btn)
    if not self.charName then return end
    if btn == "RightButton" then
      ChatFrame_SendTell(self.charName)
    else
      WI:SendToOverlay(self.charName)
    end
  end)

  rows[i] = row
end

-- Target Detailed Audit View (Tab 4) — Structured 3-Zone Raid Leader Card
local targetView = CreateFrame("Frame", nil, mainFrame)
targetView:SetPoint("TOPLEFT", 14, -76)
targetView:SetPoint("BOTTOMRIGHT", -14, 38)
targetView:Hide()

local function StyleSubCard(f, borderR, borderG, borderB, borderA)
  f:SetBackdrop({
    bgFile = "Interface\\DialogFrame\\UI-DialogBox-Background-Dark",
    edgeFile = "Interface\\Tooltips\\UI-Tooltip-Border",
    tile = true, tileSize = 16, edgeSize = 12,
    insets = { left = 4, right = 4, top = 4, bottom = 4 },
  })
  f:SetBackdropColor(0.06, 0.09, 0.16, 0.92)
  f:SetBackdropBorderColor(borderR or 0.25, borderG or 0.36, borderB or 0.52, borderA or 0.75)
end

-- Zone 1: Hero Banner (Identity + GS Box + Audit Grade Box)
local tgtHero = CreateFrame("Frame", nil, targetView)
tgtHero:SetPoint("TOPLEFT", 0, 0)
tgtHero:SetPoint("TOPRIGHT", 0, 0)
tgtHero:SetHeight(70)
StyleSubCard(tgtHero, 0.88, 0.72, 0.42, 0.8)

local tgtClsIcon = tgtHero:CreateTexture(nil, "ARTWORK")
tgtClsIcon:SetSize(40, 40)
tgtClsIcon:SetPoint("LEFT", 14, 0)

-- Metric Tile: Audit Grade (Rightmost)
local tgtGradeBox = CreateFrame("Frame", nil, tgtHero)
tgtGradeBox:SetSize(124, 52)
tgtGradeBox:SetPoint("RIGHT", -10, 0)
StyleSubCard(tgtGradeBox, 0.22, 0.74, 0.97, 0.55)

local tgtGradeLbl = tgtGradeBox:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
tgtGradeLbl:SetPoint("TOP", 0, -6)
tgtGradeLbl:SetText("|cff8fa3bf" .. L.METRIC_AUDIT .. "|r")

local tgtGradeVal = tgtGradeBox:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
tgtGradeVal:SetPoint("CENTER", 0, -2)

local tgtGradeSub = tgtGradeBox:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
tgtGradeSub:SetPoint("BOTTOM", 0, 5)

-- Metric Tile: GearScore (Left of Grade)
local tgtGsBox = CreateFrame("Frame", nil, tgtHero)
tgtGsBox:SetSize(112, 52)
tgtGsBox:SetPoint("RIGHT", tgtGradeBox, "LEFT", -8, 0)
StyleSubCard(tgtGsBox, 0.88, 0.72, 0.42, 0.55)

local tgtGsLbl = tgtGsBox:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
tgtGsLbl:SetPoint("TOP", 0, -6)
tgtGsLbl:SetText("|cff8fa3bf" .. L.METRIC_GS .. "|r")

local tgtGsVal = tgtGsBox:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
tgtGsVal:SetPoint("CENTER", 0, -2)

local tgtIlvlSub = tgtGsBox:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
tgtIlvlSub:SetPoint("BOTTOM", 0, 5)

local tgtNameTxt = tgtHero:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
tgtNameTxt:SetPoint("TOPLEFT", tgtClsIcon, "TOPRIGHT", 12, -1)
tgtNameTxt:SetPoint("RIGHT", tgtGsBox, "LEFT", -10, 0)
tgtNameTxt:SetHeight(20)
ClampSingleLine(tgtNameTxt, "LEFT")

local tgtSubTxt = tgtHero:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
tgtSubTxt:SetPoint("TOPLEFT", tgtNameTxt, "BOTTOMLEFT", 0, -4)
tgtSubTxt:SetPoint("RIGHT", tgtGsBox, "LEFT", -10, 0)
tgtSubTxt:SetHeight(16)
ClampSingleLine(tgtSubTxt, "LEFT")

-- Zone 2: Two Structured Cards (Left: Live Gear Audit | Right: Armory Profile)
local tgtLeftCard = CreateFrame("Frame", nil, targetView)
tgtLeftCard:SetPoint("TOPLEFT", tgtHero, "BOTTOMLEFT", 0, -8)
tgtLeftCard:SetPoint("BOTTOMRIGHT", targetView, "BOTTOM", -4, 38)
StyleSubCard(tgtLeftCard, 0.22, 0.74, 0.97, 0.45)

local tgtLeftHdr = tgtLeftCard:CreateFontString(nil, "OVERLAY", "GameFontNormal")
tgtLeftHdr:SetPoint("TOPLEFT", 12, -10)
tgtLeftHdr:SetText(L.HDR_GEAR_AUDIT)

local tgtLeftDiv = tgtLeftCard:CreateTexture(nil, "ARTWORK")
tgtLeftDiv:SetHeight(1)
tgtLeftDiv:SetPoint("TOPLEFT", 10, -28)
tgtLeftDiv:SetPoint("TOPRIGHT", -10, -28)
tgtLeftDiv:SetTexture(0.35, 0.48, 0.68, 0.35)

local tgtLeftBody = tgtLeftCard:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
tgtLeftBody:SetPoint("TOPLEFT", 12, -36)
tgtLeftBody:SetPoint("BOTTOMRIGHT", -12, 10)
tgtLeftBody:SetJustifyH("LEFT")
tgtLeftBody:SetJustifyV("TOP")
tgtLeftBody:SetSpacing(5)

local tgtRightCard = CreateFrame("Frame", nil, targetView)
tgtRightCard:SetPoint("TOPLEFT", targetView, "TOP", 4, -78)
tgtRightCard:SetPoint("BOTTOMRIGHT", targetView, "BOTTOMRIGHT", 0, 38)
StyleSubCard(tgtRightCard, 0.22, 0.74, 0.97, 0.45)

local tgtRightHdr = tgtRightCard:CreateFontString(nil, "OVERLAY", "GameFontNormal")
tgtRightHdr:SetPoint("TOPLEFT", 12, -10)
tgtRightHdr:SetText(L.HDR_ARMORY_PROFILE)

local tgtRightDiv = tgtRightCard:CreateTexture(nil, "ARTWORK")
tgtRightDiv:SetHeight(1)
tgtRightDiv:SetPoint("TOPLEFT", 10, -28)
tgtRightDiv:SetPoint("TOPRIGHT", -10, -28)
tgtRightDiv:SetTexture(0.35, 0.48, 0.68, 0.35)

local tgtRightBody = tgtRightCard:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
tgtRightBody:SetPoint("TOPLEFT", 12, -36)
tgtRightBody:SetPoint("BOTTOMRIGHT", -12, 10)
tgtRightBody:SetJustifyH("LEFT")
tgtRightBody:SetJustifyV("TOP")
tgtRightBody:SetSpacing(5)

-- Zone 3: Action Buttons Bar (4 equal 176px buttons flush across 728px: 4*176 + 3*8 = 728)
local btnTgtRefresh = CreateFrame("Button", nil, targetView, "UIPanelButtonTemplate")
btnTgtRefresh:SetSize(176, 26)
btnTgtRefresh:SetPoint("BOTTOMLEFT", 0, 4)
btnTgtRefresh:SetText(L.BTN_TGT_REFRESH)
ClampButtonLabel(btnTgtRefresh, 6)

local btnTgtOverlay = CreateFrame("Button", nil, targetView, "UIPanelButtonTemplate")
btnTgtOverlay:SetSize(176, 26)
btnTgtOverlay:SetPoint("LEFT", btnTgtRefresh, "RIGHT", 8, 0)
btnTgtOverlay:SetText(L.BTN_TGT_OVERLAY)
ClampButtonLabel(btnTgtOverlay, 6)

local btnTgtReport = CreateFrame("Button", nil, targetView, "UIPanelButtonTemplate")
btnTgtReport:SetSize(176, 26)
btnTgtReport:SetPoint("LEFT", btnTgtOverlay, "RIGHT", 8, 0)
btnTgtReport:SetText(L.BTN_TGT_REPORT)
ClampButtonLabel(btnTgtReport, 6)

local btnTgtCopy = CreateFrame("Button", nil, targetView, "UIPanelButtonTemplate")
btnTgtCopy:SetSize(176, 26)
btnTgtCopy:SetPoint("LEFT", btnTgtReport, "RIGHT", 8, 0)
btnTgtCopy:SetText(L.BTN_TGT_COPY)
ClampButtonLabel(btnTgtCopy, 6)

-- Bottom Status Bar (strictly bounded left-to-right inside mainFrame)
local bottomHint = mainFrame:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
bottomHint:SetPoint("BOTTOMLEFT", 14, 15)
bottomHint:SetPoint("BOTTOMRIGHT", -14, 15)
bottomHint:SetHeight(16)
ClampSingleLine(bottomHint, "LEFT")
bottomHint:SetText(L.BOTTOM_LIST_HINT)

-------------------------------------------------------------------------------
-- Data Collection & Rendering for All 4 Tabs
-------------------------------------------------------------------------------
local ENG_CLASS_CANONICAL = {
  WARRIOR = "Warrior",
  PALADIN = "Paladin",
  HUNTER = "Hunter",
  ROGUE = "Rogue",
  PRIEST = "Priest",
  DEATHKNIGHT = "Death Knight",
  SHAMAN = "Shaman",
  MAGE = "Mage",
  WARLOCK = "Warlock",
  DRUID = "Druid",
}

local function CleanExportField(s)
  return strtrim(tostring(s or ""):gsub("[|,:;\r\n]", " "))
end

local function InferExportRoleCode(engClass, specStr, raidRole, assignedRole)
  local clsUp = strtrim(strupper(tostring(engClass or "")))
  local primarySpec = strtrim((tostring(specStr or ""):match("^([^/]+)") or "")):lower()

  if primarySpec ~= "" then
    if primarySpec:find("prot", 1, true) or primarySpec:find("защ", 1, true) then
      return "T"
    end
    if primarySpec:find("holy", 1, true) or primarySpec:find("disc", 1, true)
       or primarySpec:find("restor", 1, true) or primarySpec:find("свет", 1, true)
       or primarySpec:find("послуш", 1, true) or primarySpec:find("исцел", 1, true) then
      return "H"
    end
    if primarySpec:find("balance", 1, true) or primarySpec:find("elem", 1, true)
       or primarySpec:find("shadow", 1, true) or primarySpec:find("arcane", 1, true)
       or primarySpec:find("fire", 1, true) or primarySpec:find("afflic", 1, true)
       or primarySpec:find("demon", 1, true) or primarySpec:find("destr", 1, true)
       or primarySpec:find("marksm", 1, true) or primarySpec:find("beast", 1, true)
       or primarySpec:find("surviv", 1, true) or primarySpec:find("баланс", 1, true)
       or primarySpec:find("стихи", 1, true) or primarySpec:find("тьма", 1, true) then
      return "R"
    end
    if primarySpec:find("frost", 1, true) or primarySpec:find("лед", 1, true) then
      if clsUp == "MAGE" then return "R" end
      if raidRole == "MAINTANK" or assignedRole == "TANK" then return "T" end
      return "M"
    end
    if primarySpec:find("blood", 1, true) or primarySpec:find("кров", 1, true) then
      if assignedRole == "DAMAGER" then return "M" end
      return "T"
    end
    if primarySpec:find("feral", 1, true) or primarySpec:find("сила зверя", 1, true) then
      if raidRole == "MAINTANK" or assignedRole == "TANK" then return "T" end
      return "M"
    end
    if primarySpec:find("retrib", 1, true) or primarySpec:find("enhanc", 1, true)
       or primarySpec:find("arms", 1, true) or primarySpec:find("fury", 1, true)
       or primarySpec:find("unholy", 1, true) or primarySpec:find("assas", 1, true)
       or primarySpec:find("combat", 1, true) or primarySpec:find("subtl", 1, true)
       or primarySpec:find("воздаян", 1, true) or primarySpec:find("соверш", 1, true)
       or primarySpec:find("неист", 1, true) or primarySpec:find("оруж", 1, true)
       or primarySpec:find("нечест", 1, true) then
      return "M"
    end
  end

  if raidRole == "MAINTANK" or assignedRole == "TANK" then return "T" end
  if assignedRole == "HEALER" then return "H" end
  if clsUp == "MAGE" or clsUp == "WARLOCK" or clsUp == "HUNTER" then return "R" end
  if clsUp == "ROGUE" then return "M" end
  return "?"
end

local function GetUnitAssignedRoleSafe(unit)
  if not unit or not UnitGroupRolesAssigned then return nil end
  local isT, isH, isD = UnitGroupRolesAssigned(unit)
  if isT then return "TANK" end
  if isH then return "HEALER" end
  if isD then return "DAMAGER" end
  return nil
end

local function CollectRaidMembers()
  local list = {}
  local numRaid = GetNumRaidMembers() or 0
  local entries = {}

  if numRaid > 0 then
    for i = 1, numRaid do
      local rName, _, subgroup, _, _, fileName, _, _, _, raidRole = GetRaidRosterInfo(i)
      local unit = "raid" .. i
      local clean = StripRealm(rName or UnitName(unit) or "")
      if clean ~= "" then
        local _, unitClass = UnitClass(unit)
        tinsert(entries, {
          unit = unit,
          name = clean,
          engClass = fileName or unitClass,
          subgroup = subgroup or 1,
          inRaid = true,
          raidRole = raidRole,
          assignedRole = GetUnitAssignedRoleSafe(unit),
        })
      end
    end
  else
    local partyUnits = { "player" }
    for i = 1, (GetNumPartyMembers() or 0) do
      tinsert(partyUnits, "party" .. i)
    end
    for _, unit in ipairs(partyUnits) do
      local clean = StripRealm(UnitName(unit) or "")
      if clean ~= "" then
        local _, unitClass = UnitClass(unit)
        tinsert(entries, {
          unit = unit,
          name = clean,
          engClass = unitClass,
          subgroup = 1,
          inRaid = false,
          raidRole = nil,
          assignedRole = GetUnitAssignedRoleSafe(unit),
        })
      end
    end
  end

  for _, item in ipairs(entries) do
    local name = item.name
    local live = liveAuditCache[strlower(name)]
    local sync = GetSyncPlayer(name)
    local bestGS = (live and live.gs > 0) and live.gs or (sync and sync.gs) or 0
    -- Warmane transmog / partial itemcache protection: Armory SyncDB GS is immune to transmog!
    if sync and sync.gs and sync.gs > 0 then
      if (not live) or live.gsMayBePartial or (sync.gs > bestGS and (sync.gs - bestGS) >= 250) then
        bestGS = sync.gs
      end
    end
    tinsert(list, {
      unit = item.unit,
      name = name,
      cls = item.engClass or (sync and sync.cls) or "",
      subgroup = item.subgroup or 1,
      inRaid = item.inRaid,
      raidRole = item.raidRole,
      assignedRole = item.assignedRole,
      gs = bestGS,
      grade = (live and live.grade) or (sync and sync.grade) or "",
      score = (live and live.score) or (sync and sync.score) or 0,
      missEnch = (live and live.missEnch) or (sync and sync.missEnch) or 0,
      missGem = (live and live.missGem) or (sync and sync.missGem) or 0,
      gemsUnknown = (live and live.gemsUnknown) or false,
      pvp = (live and live.pvp) or (sync and sync.pvp) or 0,
      badges = (sync and sync.badges) or "",
      spec = (live and live.spec ~= "" and live.spec) or (sync and sync.spec) or "",
      specEn = (live and live.specEn and live.specEn ~= "" and live.specEn)
        or (sync and sync.spec and strtrim((tostring(sync.spec):match("^([^/]+)") or "")))
        or "",
      isLive = live ~= nil,
    })
  end

  table.sort(list, function(a, b)
    if (a.subgroup or 1) ~= (b.subgroup or 1) then
      return (a.subgroup or 1) < (b.subgroup or 1)
    end
    return strlower(a.name) < strlower(b.name)
  end)
  return list
end

local function BuildWowRaidExportCode()
  local members = CollectRaidMembers()
  if #members == 0 then return nil, 0 end

  local numRaid = GetNumRaidMembers() or 0
  local maxSub = 1
  for _, m in ipairs(members) do
    if (m.subgroup or 1) > maxSub then maxSub = m.subgroup or 1 end
  end

  local size = 25
  if numRaid == 0 then
    size = 10
  elseif numRaid <= 10 and maxSub <= 2 then
    local diff = GetRaidDifficulty and GetRaidDifficulty() or 1
    size = (diff == 2 or diff == 4) and 25 or 10
  end

  -- Keep WIRAID 100% pure ASCII so WoW 3.3.5a Win32 clipboard never corrupts Cyrillic into CP1251 mojibake!
  local title = ""
  if IsInInstance then
    local _, instType = IsInInstance()
    if instType == "raid" then
      local zRaw = CleanExportField(GetRealZoneText and GetRealZoneText() or "")
      local zAscii = ""
      if zRaw:find("Icecrown", 1, true) or zRaw:find("Ледяной Короны", 1, true) then zAscii = "ICC"
      elseif zRaw:find("Ruby", 1, true) or zRaw:find("Рубиновое", 1, true) then zAscii = "RS"
      elseif zRaw:find("Crusader", 1, true) or zRaw:find("крестоносца", 1, true) then zAscii = "ToC"
      elseif zRaw:find("Ulduar", 1, true) or zRaw:find("Ульдуар", 1, true) then zAscii = "Ulduar"
      elseif zRaw:find("Naxxramas", 1, true) or zRaw:find("Наксрамас", 1, true) then zAscii = "Naxx"
      elseif zRaw:find("Archavon", 1, true) or zRaw:find("Аркавона", 1, true) then zAscii = "VoA"
      elseif zRaw:find("Onyxia", 1, true) or zRaw:find("Ониксии", 1, true) then zAscii = "Onyxia"
      elseif not zRaw:find("[\128-\255]") then zAscii = zRaw
      end
      if zAscii ~= "" then
        local diff = GetRaidDifficulty and GetRaidDifficulty() or 1
        local modeTag = (diff == 4 and "25 HC") or (diff == 3 and "10 HC") or (diff == 2 and "25 NM") or "10 NM"
        title = zAscii .. " " .. modeTag
      end
    end
  end

  local chunks = {}
  for _, m in ipairs(members) do
    local clsUp = strupper(tostring(m.cls or ""))
    local clsName = ENG_CLASS_CANONICAL[clsUp] or CleanExportField(m.cls)
    local rawSpecEn = CleanExportField(m.specEn or "")
    if rawSpecEn:find("[\128-\255]") then rawSpecEn = "" end
    local roleCode = InferExportRoleCode(clsUp, (rawSpecEn ~= "" and rawSpecEn) or m.spec, m.raidRole, m.assignedRole)
    local sg = tonumber(m.subgroup) or 1
    local outGrp = (sg >= 1 and sg <= 5) and sg or 0 -- Groups 6-8 map cleanly to Reserve / Bench
    tinsert(chunks, table.concat({
      CleanExportField(m.name),
      clsName,
      roleCode,
      tostring(outGrp),
      tostring(tonumber(m.gs) or 0),
      rawSpecEn,
    }, ":"))
  end

  local realm = CleanExportField(GetRealmShort())
  return string.format("WIRAID;%s;%d;%s;%s", realm, size, CleanExportField(title), table.concat(chunks, ",")), #members
end

local function RenderTargetAuditTab()
  local unit = (UnitExists("target") and UnitIsPlayer("target")) and "target" or "player"
  local name = StripRealm(UnitName(unit))
  local locClass, engClass = UnitClass(unit)
  local lvl = UnitLevel(unit) or 80
  local guildName = GetGuildInfo(unit)
  local live = liveAuditCache[strlower(name)]
  if unit == "player" then live = AuditUnitInGame("player") end
  local sync = GetSyncPlayer(name)

  targetView.activeTargetName = name
  SetClassIcon(tgtClsIcon, engClass)
  tgtNameTxt:SetText(string.format("|c%s%s|r  |cff8fa3bf(%s)|r",
    CLASS_HEX[engClass] or "ffffffff", name, unit == "player" and L.YOU or L.TARGET))

  local specDisplay = (live and live.spec ~= "" and live.spec) or (sync and sync.spec ~= "" and sync.spec) or L.SPEC_UNKNOWN
  local guildPart = guildName and ("|cffe2b76b<" .. guildName .. ">|r  -  ") or ((sync and sync.guild ~= "") and ("|cffe2b76b<" .. sync.guild .. ">|r  -  ") or "")
  tgtSubTxt:SetText(string.format("%s%d %s  -  |cff7dd3fc%s|r", guildPart, lvl, locClass or "", specDisplay))

  -- GS & Audit Metric Tiles (prefer Armory SyncDB GS when Warmane transmog or partial itemcache skews live GS)
  local gs = (live and live.gs and live.gs > 0) and live.gs or (sync and sync.gs) or 0
  local ilvl = (live and live.ilvl and live.ilvl > 0) and live.ilvl or (sync and sync.ilvl) or 0
  if sync and sync.gs and sync.gs > 0 and ((not live) or live.gsMayBePartial or (sync.gs - gs) >= 250) then
    gs = sync.gs
    if sync.ilvl and sync.ilvl > 0 then ilvl = sync.ilvl end
  end
  local grade = (live and live.grade) or (sync and sync.grade) or ""
  local score = (live and live.score) or (sync and sync.score) or 0

  if gs > 0 then
    tgtGsVal:SetText("|cffe2b76b" .. gs .. "|r")
    tgtIlvlSub:SetText("|cff8fa3bfiLvl " .. ilvl .. "|r")
  else
    tgtGsVal:SetText("|cff64748b-|r")
    tgtIlvlSub:SetText("|cff64748b" .. L.NOT_SCANNED .. "|r")
  end

  if grade ~= "" then
    local gHex = GradeColorHex(grade)
    local verdict = (grade == "S" or grade == "A") and L.VERDICT_READY or (grade == "B" and L.VERDICT_WARN or L.VERDICT_FAIL)
    tgtGradeVal:SetText("|c" .. gHex .. grade .. " " .. score .. "%|r")
    tgtGradeSub:SetText(verdict)
  else
    tgtGradeVal:SetText("|cff64748b-|r")
    tgtGradeSub:SetText("|cff64748b" .. L.NO_DATA .. "|r")
  end

  -- Left Card: Live In-Game Equipment Audit
  local leftLines = {}
  if live then
    tinsert(leftLines, L.LBL_ENCHANTS)
    if live.missEnch == 0 then
      tinsert(leftLines, ICO_OK .. L.ENCH_ALL_OK)
    else
      tinsert(leftLines, ICO_ERR .. string.format(L.ENCH_MISSING, live.missEnch))
      tinsert(leftLines, "   |cfffca5a5" .. FormatSlotList(live.missEnchSlots) .. "|r")
    end

    tinsert(leftLines, " ")
    tinsert(leftLines, L.LBL_SOCKETS)
    if live.gemsUnknown then
      tinsert(leftLines, ICO_WAIT .. L.GEMS_UNKNOWN_1)
      tinsert(leftLines, L.GEMS_UNKNOWN_2)
    elseif live.missGem == 0 then
      tinsert(leftLines, ICO_OK .. L.GEMS_ALL_OK)
    else
      tinsert(leftLines, ICO_ERR .. string.format(L.GEMS_MISSING, live.missGem))
      tinsert(leftLines, "   |cfffca5a5" .. FormatEmptySocketList(live.emptySocketSlots) .. "|r")
    end

    tinsert(leftLines, " ")
    tinsert(leftLines, L.LBL_PVP)
    if live.pvp == 0 then
      tinsert(leftLines, ICO_OK .. L.PVP_NONE)
    else
      tinsert(leftLines, ICO_WARN .. string.format(L.PVP_FOUND, live.pvp))
      tinsert(leftLines, "   |cffe9d5ff" .. FormatSlotList(live.pvpSlots) .. "|r")
    end
  else
    tinsert(leftLines, ICO_WAIT .. L.NOT_SCANNED_TITLE)
    tinsert(leftLines, " ")
    tinsert(leftLines, L.NOT_SCANNED_HINT1)
    tinsert(leftLines, L.NOT_SCANNED_HINT1B)
    tinsert(leftLines, " ")
    tinsert(leftLines, L.NOT_SCANNED_HINT2)
    tinsert(leftLines, L.NOT_SCANNED_HINT2B)
    tinsert(leftLines, L.NOT_SCANNED_HINT2C)
  end
  tgtLeftBody:SetText(table.concat(leftLines, "\n"))

  -- Right Card: Synced Armory Profile (Specs, Profs, WotLK Raid Achievements)
  local rightLines = {}
  if sync then
    tinsert(rightLines, L.LBL_ARMORY_SPECS)
    tinsert(rightLines, "  |cff7dd3fc" .. ((sync.spec and sync.spec ~= "") and sync.spec or "-") .. "|r")

    tinsert(rightLines, " ")
    tinsert(rightLines, L.LBL_PROFS)
    tinsert(rightLines, "  |cffcbd5e1" .. ((sync.profs and sync.profs ~= "") and sync.profs or L.NO_DATA) .. "|r")

    tinsert(rightLines, " ")
    tinsert(rightLines, L.LBL_WOTLK_RAIDS)
    if sync.badges and sync.badges ~= "" then
      tinsert(rightLines, "  " .. ICO_OK .. "|cffe2b76b" .. sync.badges .. "|r")
    else
      tinsert(rightLines, L.NO_KEY_ACH)
    end

    tinsert(rightLines, " ")
    tinsert(rightLines, L.LBL_ARMORY_GS_ACH)
    tinsert(rightLines, string.format(L.ACH_PTS_FMT,
      (sync.gs and sync.gs > 0) and tostring(sync.gs) or "-", sync.ach or 0))
  else
    tinsert(rightLines, L.NO_SYNC_1)
    tinsert(rightLines, " ")
    tinsert(rightLines, L.NO_SYNC_2)
    tinsert(rightLines, L.NO_SYNC_3)
    tinsert(rightLines, L.NO_SYNC_4)
    tinsert(rightLines, L.NO_SYNC_5)
    tinsert(rightLines, L.NO_SYNC_6)
    tinsert(rightLines, L.NO_SYNC_7)
  end
  tgtRightBody:SetText(table.concat(rightLines, "\n"))
end

local function RefreshRows()
  local total = #currentList
  if scrollOffset > math.max(0, total - ROW_COUNT) then
    scrollOffset = math.max(0, total - ROW_COUNT)
  end
  if scrollOffset < 0 then scrollOffset = 0 end

  for i = 1, ROW_COUNT do
    local e = currentList[i + scrollOffset]
    local row = rows[i]
    if e then
      row.charName = e.name
      row.inRaidAlready = false
      if activeTab == "builder" then
        SetClassIcon(row.icon, e.cls)
        local cHex = CLASS_HEX[e.cls] or "ffe6edf7"
        local dot = e.inRaid and "|cff4ade80• |r" or "|cff64748b• |r"
        row.nameTxt:SetText(dot .. "|c" .. cHex .. e.name .. "|r")
        if e.group and e.group >= 1 then
          row.col2:SetText("|cff7dd3fc" .. string.format(L.BUILDER_GRP_FMT, e.group) .. "|r")
        else
          row.col2:SetText("|cffe2b76b" .. L.BUILDER_BENCH .. "|r")
        end
        row.col3:SetText(RoleCodeLabel(e.role))
        row.col4:SetText((e.gs and e.gs > 0) and ("|cffe2b76b" .. e.gs .. " GS|r") or "|cff64748b—|r")
        local specTail = (e.spec and e.spec ~= "") and (" |cff8fa3bf(" .. e.spec .. ")|r") or ""
        row.col5:SetText((e.statusText or L.BUILDER_WAITING) .. specTail)
        row.inRaidAlready = e.inRaid or false
        if e.inRaid then
          row.btnExtra:SetText(L.BTN_IN_RAID_SHORT)
          row.btnExtra:Disable()
        else
          row.btnExtra:SetText(L.BTN_INVITE)
          row.btnExtra:Enable()
        end
        row.btnExtra:Show()
      elseif activeTab == "pugs" then
        SetClassIcon(row.icon, e.cls)
        local cHex = CLASS_HEX[e.cls] or "ffe879f9"
        row.nameTxt:SetText("|c" .. cHex .. e.name .. "|r")
        row.col2:SetText("|cff8fa3bf" .. (e.timeStr or "") .. "|r")
        row.col3:SetText(e.gs > 0 and ("|cffe2b76b" .. e.gs .. "|r") or "|cff64748b—|r")
        row.col4:SetText(e.badges ~= "" and ("|cffe2b76b" .. e.badges .. "|r") or "|cff64748b—|r")
        row.col5:SetText("|cfff5d0fe" .. (e.message or "") .. "|r")
        row.btnExtra:SetText(L.BTN_INVITE)
        row.btnExtra:Enable()
        row.btnExtra:Show()
      else
        SetClassIcon(row.icon, e.cls)
        local cHex = CLASS_HEX[e.cls] or "ffe6edf7"
        local grpTag = (activeTab == "raid" and e.inRaid and e.subgroup) and ("|cff64748b[" .. e.subgroup .. "]|r ") or ""
        local prefix = e.isLive and "|cff4ade80•|r" or ""
        row.nameTxt:SetText(grpTag .. prefix .. "|c" .. cHex .. e.name .. "|r")
        row.col2:SetText(e.gs > 0 and ("|cffe2b76b" .. e.gs .. "|r") or "|cff64748b—|r")
        if e.grade and e.grade ~= "" then
          row.col3:SetText("|c" .. GradeColorHex(e.grade) .. e.grade .. " " .. (e.score or 0) .. "%|r")
        else
          row.col3:SetText("|cff64748b—|r")
        end
        if e.gs > 0 or e.isLive then
          local gemPart = e.gemsUnknown and "|cff94a3b8?|r" or ((e.missGem > 0) and ("|cfff87171-" .. e.missGem .. "|r") or "|cff4ade800|r")
          row.col4:SetText(string.format("%s/%s/%s",
            (e.missEnch > 0) and ("|cfff87171-" .. e.missEnch .. "|r") or "|cff4ade800|r",
            gemPart,
            (e.pvp > 0) and ("|cffd8b4fe" .. e.pvp .. "|r") or "|cff4ade800|r"
          ))
        else
          row.col4:SetText("|cff64748b" .. L.OUT_OF_RANGE .. "|r")
        end
        local info = (e.badges and e.badges ~= "") and e.badges or (e.spec and e.spec ~= "" and e.spec) or (e.profs or "")
        if #info > 28 then info = info:sub(1, 26) .. ".." end
        row.col5:SetText("|cffcbd5e1" .. info .. "|r")
        row.btnExtra:SetText(L.BTN_REPORT)
        row.btnExtra:Enable()
        row.btnExtra:Show()
      end
      if activeTab == "sync" or activeTab == "builder" or activeTab == "pugs" then
        row.col5:SetWidth(196)
        row.btnDel:Show()
      else
        row.col5:SetWidth(218)
        row.btnDel:Hide()
      end
      row:Show()
    else
      row.charName = nil
      row.inRaidAlready = false
      row.btnDel:Hide()
      row:Hide()
    end
  end
end

listContainer:SetScript("OnMouseWheel", function(_, delta)
  scrollOffset = scrollOffset - (delta * 3)
  RefreshRows()
end)

RebuildUI = function()
  local syncedAt = (WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.syncedAt) or L.NOT_SYNCED
  syncInfoText:SetText(L.SYNC_LABEL .. syncedAt)
  tabPugs:SetText(#pugWhispers > 0 and string.format(L.TAB_PUGS_COUNT, #pugWhispers) or L.TAB_PUGS)

  local activePlan = GetActiveRaidPlan()
  local inGrpMap, numRaid = GetCurrentGroupLookup()
  if activePlan and activePlan.members and #activePlan.members > 0 then
    local inCount = 0
    local activeTotal = 0
    for _, pm in ipairs(activePlan.members) do
      if (tonumber(pm.group) or 0) >= 1 then
        activeTotal = activeTotal + 1
        if inGrpMap[strlower(StripRealm(pm.name))] then
          inCount = inCount + 1
        end
      end
    end
    tabBuilder:SetText(string.format(L.TAB_BUILDER_COUNT, inCount, activeTotal))
  else
    tabBuilder:SetText(L.TAB_BUILDER)
  end

  btnScanRaid:Hide(); btnCopyRaid:Hide(); scanStatusTxt:Hide()
  btnBuilderInviteAll:Hide(); btnBuilderSortGroups:Hide(); btnBuilderImport:Hide(); btnBuilderClear:Hide(); builderStatusTxt:Hide()
  searchBox:Hide(); btnSyncFilter:Hide(); btnSyncSort:Hide(); btnSyncClean:Hide(); btnSyncClearAll:Hide(); syncCountTxt:Hide()
  btnClearPugs:Hide(); pugsHint:Hide()

  if activeTab == "target" then
    colHeaderFrame:Hide()
    listContainer:Hide()
    targetView:Show()
    bottomHint:SetText(L.BOTTOM_TARGET_HINT)
    RenderTargetAuditTab()
    return
  end

  targetView:Hide()
  colHeaderFrame:Show()
  listContainer:Show()
  if activeTab == "builder" then
    bottomHint:SetText(L.BOTTOM_BUILDER_HINT)
  elseif activeTab == "sync" then
    bottomHint:SetText(L.BOTTOM_SYNC_HINT)
  else
    bottomHint:SetText(L.BOTTOM_LIST_HINT)
  end
  currentList = {}
  scrollOffset = 0

  if activeTab == "raid" then
    btnScanRaid:Show(); btnCopyRaid:Show(); scanStatusTxt:Show()
    SetColumnHeaders(L.COL_PLAYER, L.COL_GS, L.COL_AUDIT, L.COL_ENCH_GEM_PVP, L.COL_RAID_SPEC)
    currentList = CollectRaidMembers()
  elseif activeTab == "builder" then
    btnBuilderInviteAll:Show(); btnBuilderSortGroups:Show(); btnBuilderImport:Show(); btnBuilderClear:Show(); builderStatusTxt:Show()
    SetColumnHeaders(L.COL_PLAYER, L.COL_GROUP, L.COL_ROLE, L.COL_GS, L.COL_STATUS)
    if activePlan and activePlan.members and #activePlan.members > 0 then
      local nowT = GetTime()
      local inCount = 0
      local activeTotal = 0
      for _, pm in ipairs(activePlan.members) do
        local clean = StripRealm(pm.name)
        local low = strlower(clean)
        local gInfo = inGrpMap[low]
        local sync = GetSyncPlayer(clean)
        local grp = tonumber(pm.group) or 0
        if grp >= 1 then
          activeTotal = activeTotal + 1
          if gInfo then inCount = inCount + 1 end
        end
        local stText = L.BUILDER_WAITING
        if gInfo then
          if numRaid > 0 then
            if grp >= 1 and gInfo.subgroup ~= grp then
              stText = string.format(L.BUILDER_IN_RAID_MOVE, gInfo.subgroup, grp)
            else
              stText = string.format(L.BUILDER_IN_RAID, gInfo.subgroup)
            end
          else
            stText = L.BUILDER_IN_PARTY
          end
        elseif builderInvitedAt[low] and (nowT - builderInvitedAt[low]) < 65 then
          stText = L.BUILDER_INVITED
        end
        tinsert(currentList, {
          name = clean,
          cls = (pm.cls and pm.cls ~= "") and pm.cls or (sync and sync.cls) or "",
          role = pm.role or "M",
          group = grp,
          gs = (pm.gs and pm.gs > 0) and pm.gs or (sync and sync.gs) or 0,
          spec = (pm.spec and pm.spec ~= "") and pm.spec or (sync and sync.spec) or "",
          inRaid = gInfo ~= nil,
          statusText = stText,
        })
      end
      table.sort(currentList, function(a, b)
        local ga = (a.group >= 1) and a.group or 99
        local gb = (b.group >= 1) and b.group or 99
        if ga ~= gb then return ga < gb end
        if a.inRaid ~= b.inRaid then return not a.inRaid end
        return (a.name or "") < (b.name or "")
      end)
      builderStatusTxt:SetText(string.format(L.BUILDER_STATUS_FMT, activePlan.title or "Raid", inCount, activeTotal))
      btnBuilderInviteAll:Enable(); btnBuilderSortGroups:Enable(); btnBuilderClear:Enable()
    else
      builderStatusTxt:SetText(L.BUILDER_EMPTY)
      btnBuilderInviteAll:Disable(); btnBuilderSortGroups:Disable(); btnBuilderClear:Disable()
    end
  elseif activeTab == "pugs" then
    btnClearPugs:Show(); pugsHint:Show()
    SetColumnHeaders(L.COL_PLAYER, L.COL_TIME, L.COL_GS, L.COL_BADGES, L.COL_WHISPER)
    for _, w in ipairs(pugWhispers) do
      local sync = GetSyncPlayer(w.name)
      tinsert(currentList, {
        name = w.name,
        cls = (sync and sync.cls) or "",
        timeStr = w.timeStr,
        gs = (sync and sync.gs) or 0,
        badges = (sync and sync.badges) or "",
        message = w.message,
      })
    end
  elseif activeTab == "sync" then
    searchBox:Show(); btnSyncFilter:Show(); btnSyncSort:Show(); btnSyncClean:Show(); btnSyncClearAll:Show(); syncCountTxt:Show()
    SetColumnHeaders(L.COL_PLAYER, L.COL_GS, L.COL_AUDIT, L.COL_ENCH_GEM_PVP, L.COL_RAID_PROFS)

    local hiddenMap = (WarmaneInspectorDB and WarmaneInspectorDB.hiddenSyncPlayers) or {}
    local myGuild = strlower(GetGuildInfo("player") or (WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.guild) or "")
    local nowSec = time()
    local recentCutoff = nowSec - (7 * 86400)
    local q = strlower(searchQuery or "")

    local cntAll, cntGuild, cntPugs, cntRecent, cntHidden = 0, 0, 0, 0, 0
    if WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.players then
      for k, p in pairs(WarmaneInspector_SyncDB.players) do
        local lowKey = strlower(StripRealm(p.name or k or ""))
        if hiddenMap[lowKey] then
          cntHidden = cntHidden + 1
        else
          local pGuild = strlower(p.guild or "")
          local isGuild = (myGuild ~= "" and pGuild == myGuild)
          local isRecent = (tonumber(p.updated) or 0) >= recentCutoff
          cntAll = cntAll + 1
          if isGuild then cntGuild = cntGuild + 1 else cntPugs = cntPugs + 1 end
          if isRecent then cntRecent = cntRecent + 1 end

          local passScope = (syncFilter == "all")
            or (syncFilter == "guild" and isGuild)
            or (syncFilter == "pugs" and not isGuild)
            or (syncFilter == "recent" and isRecent)

          if passScope then
            local hay = strlower((p.name or "") .. " " .. (p.cls or "") .. " " .. (p.guild or "") .. " " .. (p.spec or "") .. " " .. (p.profs or "") .. " " .. (p.badges or ""))
            if q == "" or hay:find(q, 1, true) then
              tinsert(currentList, p)
            end
          end
        end
      end
    end

    if syncFilter == "guild" then btnSyncFilter:SetText(string.format(L.SYNC_FILTER_GUILD, cntGuild))
    elseif syncFilter == "pugs" then btnSyncFilter:SetText(string.format(L.SYNC_FILTER_PUGS, cntPugs))
    elseif syncFilter == "recent" then btnSyncFilter:SetText(string.format(L.SYNC_FILTER_RECENT, cntRecent))
    else btnSyncFilter:SetText(string.format(L.SYNC_FILTER_ALL, cntAll)) end

    if syncSort == "recent" then btnSyncSort:SetText(L.SYNC_SORT_RECENT)
    elseif syncSort == "score" then btnSyncSort:SetText(L.SYNC_SORT_SCORE)
    elseif syncSort == "name" then btnSyncSort:SetText(L.SYNC_SORT_NAME)
    else btnSyncSort:SetText(L.SYNC_SORT_GS) end

    btnSyncClean:SetText(L.BTN_SYNC_CLEAN)
    btnSyncClearAll:SetText((cntAll == 0 and cntHidden > 0) and L.BTN_SYNC_RESTORE or L.BTN_SYNC_CLEAR_ALL)
    local hiddenTail = (cntHidden > 0) and string.format(L.SYNC_HIDDEN_FMT, cntHidden) or ""
    syncCountTxt:SetText(string.format(L.SYNC_COUNT_FMT, #currentList, cntAll) .. hiddenTail)

    table.sort(currentList, function(a, b)
      if syncSort == "recent" then
        local ua, ub = tonumber(a.updated) or 0, tonumber(b.updated) or 0
        if ua ~= ub then return ua > ub end
      elseif syncSort == "score" then
        local sa, sb = tonumber(a.score) or 0, tonumber(b.score) or 0
        if sa ~= sb then return sa > sb end
      elseif syncSort == "name" then
        return (a.name or "") < (b.name or "")
      end
      if (a.gs or 0) ~= (b.gs or 0) then return (a.gs or 0) > (b.gs or 0) end
      return (a.name or "") < (b.name or "")
    end)
  end

  RefreshRows()
end

-- Live locale re-application (switches EN <-> UA instantly with zero /reload!)
ApplyLocale = function()
  L = WarmaneInspector_GetL()
  titleText:SetText("|cff38bdf8Warmane|r |cffe2b76bInspector|r  |cff8fa3bf" .. L.PANEL_SUBTITLE .. "|r")
  langBtn:SetText(L.LANG_CODE)
  tabRaid:SetText(L.TAB_RAID)
  tabBuilder:SetText(L.TAB_BUILDER)
  tabPugs:SetText(#pugWhispers > 0 and string.format(L.TAB_PUGS_COUNT, #pugWhispers) or L.TAB_PUGS)
  tabSync:SetText(L.TAB_SYNC)
  tabTarget:SetText(L.TAB_TARGET)
  btnScanRaid:SetText(L.BTN_SCAN_RAID)
  btnCopyRaid:SetText(L.BTN_COPY_RAID)
  btnBuilderInviteAll:SetText(L.BTN_INVITE_ALL)
  btnBuilderSortGroups:SetText(L.BTN_SORT_GROUPS)
  btnBuilderImport:SetText(L.BTN_IMPORT_PLAN)
  btnBuilderClear:SetText(L.BTN_CLEAR_PLAN)
  btnSyncClean:SetText(L.BTN_SYNC_CLEAN)
  btnSyncClearAll:SetText(L.BTN_SYNC_CLEAR_ALL)
  btnClearPugs:SetText(L.BTN_CLEAR_PUGS)
  pugsHint:SetText(L.PUGS_HINT)
  tgtGradeLbl:SetText("|cff8fa3bf" .. L.METRIC_AUDIT .. "|r")
  tgtGsLbl:SetText("|cff8fa3bf" .. L.METRIC_GS .. "|r")
  tgtLeftHdr:SetText(L.HDR_GEAR_AUDIT)
  tgtRightHdr:SetText(L.HDR_ARMORY_PROFILE)
  btnTgtRefresh:SetText(L.BTN_TGT_REFRESH)
  btnTgtOverlay:SetText(L.BTN_TGT_OVERLAY)
  btnTgtReport:SetText(L.BTN_TGT_REPORT)
  btnTgtCopy:SetText(L.BTN_TGT_COPY)
  copyTitle:SetText(L.COPY_TITLE)
  if UnitPopupButtons["WARMANE_INSPECT"] then
    UnitPopupButtons["WARMANE_INSPECT"].text = L.POPUP_MENU
  end
  if sidePanel then
    if sidePanel.hdr then sidePanel.hdr:SetText(L.SIDE_HEADER) end
    if sidePanel.btnArmory then sidePanel.btnArmory:SetText(L.BTN_SIDE_OVERLAY) end
    if sidePanel.btnReport then sidePanel.btnReport:SetText(L.BTN_SIDE_REPORT) end
    if InspectFrame and InspectFrame:IsShown() then UpdateInspectSidePanel() end
  end
  if mainFrame:IsShown() then RebuildUI() end
end

-- Tab Button Handlers
tabRaid:SetScript("OnClick", function() activeTab = "raid"; RebuildUI() end)
tabBuilder:SetScript("OnClick", function() activeTab = "builder"; RebuildUI() end)
tabPugs:SetScript("OnClick", function() activeTab = "pugs"; RebuildUI() end)
tabSync:SetScript("OnClick", function() activeTab = "sync"; RebuildUI() end)

btnBuilderInviteAll:SetScript("OnClick", StartInviteAllMissing)
btnBuilderInviteAll:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_BOTTOMRIGHT")
  GameTooltip:AddLine(L.TIP_INV_ALL_TITLE)
  GameTooltip:AddLine(L.TIP_INV_ALL_DESC, 0.85, 0.9, 1, true)
  GameTooltip:Show()
end)
btnBuilderInviteAll:SetScript("OnLeave", function() GameTooltip:Hide() end)

btnBuilderSortGroups:SetScript("OnClick", StartSortRaidGroups)
btnBuilderSortGroups:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_BOTTOMRIGHT")
  GameTooltip:AddLine(L.TIP_SORT_TITLE)
  GameTooltip:AddLine(L.TIP_SORT_DESC, 0.85, 0.9, 1, true)
  GameTooltip:Show()
end)
btnBuilderSortGroups:SetScript("OnLeave", function() GameTooltip:Hide() end)

btnBuilderImport:SetScript("OnClick", function() WI:ShowImportPlanPopup() end)
btnBuilderImport:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_BOTTOMRIGHT")
  GameTooltip:AddLine(L.TIP_IMPORT_TITLE)
  GameTooltip:AddLine(L.TIP_IMPORT_DESC, 0.85, 0.9, 1, true)
  GameTooltip:Show()
end)
btnBuilderImport:SetScript("OnLeave", function() GameTooltip:Hide() end)

btnBuilderClear:SetScript("OnClick", ClearActiveRaidPlan)
btnBuilderClear:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_BOTTOMRIGHT")
  GameTooltip:AddLine(L.TIP_CLEAR_PLAN_TITLE)
  GameTooltip:AddLine(L.TIP_CLEAR_PLAN_DESC, 0.85, 0.9, 1, true)
  GameTooltip:Show()
end)
btnBuilderClear:SetScript("OnLeave", function() GameTooltip:Hide() end)

-- Armory DB Management Handlers (Filter Cycle, Sort Cycle, Prune PUGs / Shift+Restore)
local SYNC_FILTER_CYCLE = { all = "guild", guild = "pugs", pugs = "recent", recent = "all" }
local SYNC_SORT_CYCLE = { gs = "recent", recent = "score", score = "name", name = "gs" }

btnSyncFilter:SetScript("OnClick", function()
  syncFilter = SYNC_FILTER_CYCLE[syncFilter] or "all"
  WarmaneInspectorDB = WarmaneInspectorDB or {}
  WarmaneInspectorDB.syncFilter = syncFilter
  RebuildUI()
end)
btnSyncFilter:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_BOTTOMRIGHT")
  GameTooltip:AddLine(L.TIP_SYNC_FILTER_TITLE)
  GameTooltip:AddLine(L.TIP_SYNC_FILTER_DESC, 0.85, 0.9, 1, true)
  GameTooltip:Show()
end)
btnSyncFilter:SetScript("OnLeave", function() GameTooltip:Hide() end)

btnSyncSort:SetScript("OnClick", function()
  syncSort = SYNC_SORT_CYCLE[syncSort] or "gs"
  WarmaneInspectorDB = WarmaneInspectorDB or {}
  WarmaneInspectorDB.syncSort = syncSort
  RebuildUI()
end)
btnSyncSort:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_BOTTOMRIGHT")
  GameTooltip:AddLine(L.TIP_SYNC_SORT_TITLE)
  GameTooltip:AddLine(L.TIP_SYNC_SORT_DESC, 0.85, 0.9, 1, true)
  GameTooltip:Show()
end)
btnSyncSort:SetScript("OnLeave", function() GameTooltip:Hide() end)

btnSyncClean:SetScript("OnClick", function()
  WarmaneInspectorDB = WarmaneInspectorDB or {}
  WarmaneInspectorDB.hiddenSyncPlayers = WarmaneInspectorDB.hiddenSyncPlayers or {}
  if IsShiftKeyDown() then
    local restored = 0
    for _ in pairs(WarmaneInspectorDB.hiddenSyncPlayers) do restored = restored + 1 end
    WarmaneInspectorDB.hiddenSyncPlayers = {}
    PrintMsg(string.format(L.MSG_SYNC_RESTORED, restored))
    RebuildUI()
    return
  end
  local myGuild = strlower(GetGuildInfo("player") or (WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.guild) or "")
  local hiddenCnt = 0
  if WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.players then
    for k, p in pairs(WarmaneInspector_SyncDB.players) do
      local lowKey = strlower(StripRealm(p.name or k or ""))
      local pGuild = strlower(p.guild or "")
      local isGuild = (myGuild ~= "" and pGuild == myGuild)
      if not isGuild and not WarmaneInspectorDB.hiddenSyncPlayers[lowKey] then
        WarmaneInspectorDB.hiddenSyncPlayers[lowKey] = true
        hiddenCnt = hiddenCnt + 1
      end
    end
  end
  if hiddenCnt > 0 then
    PrintMsg(string.format(L.MSG_SYNC_PRUNED, hiddenCnt))
  else
    PrintMsg(L.MSG_SYNC_PRUNE_NONE)
  end
  RebuildUI()
end)
btnSyncClean:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_BOTTOMRIGHT")
  GameTooltip:AddLine(L.TIP_SYNC_CLEAN_TITLE)
  GameTooltip:AddDoubleLine(L.TIP_LMB, L.TIP_SYNC_CLEAN_LMB, 0.9, 0.9, 0.9, 1, 0.82, 0.4)
  GameTooltip:AddDoubleLine(L.TIP_SHIFT_LMB, L.TIP_SYNC_CLEAN_SHIFT, 0.9, 0.9, 0.9, 0.45, 0.85, 1)
  GameTooltip:Show()
end)
btnSyncClean:SetScript("OnLeave", function() GameTooltip:Hide() end)

btnSyncClearAll:SetScript("OnClick", function()
  WarmaneInspectorDB = WarmaneInspectorDB or {}
  WarmaneInspectorDB.hiddenSyncPlayers = WarmaneInspectorDB.hiddenSyncPlayers or {}

  -- Count visible entries in SyncDB
  local visibleCnt, hiddenCnt = 0, 0
  if WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.players then
    for k, p in pairs(WarmaneInspector_SyncDB.players) do
      local lowKey = strlower(StripRealm(p.name or k or ""))
      if WarmaneInspectorDB.hiddenSyncPlayers[lowKey] then
        hiddenCnt = hiddenCnt + 1
      else
        visibleCnt = visibleCnt + 1
      end
    end
  end

  if IsShiftKeyDown() or (visibleCnt == 0 and hiddenCnt > 0) then
    local restored = 0
    for _ in pairs(WarmaneInspectorDB.hiddenSyncPlayers) do restored = restored + 1 end
    WarmaneInspectorDB.hiddenSyncPlayers = {}
    PrintMsg(string.format(L.MSG_SYNC_RESTORED, restored))
    RebuildUI()
    return
  end

  local cleared = 0
  if WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.players then
    for k, p in pairs(WarmaneInspector_SyncDB.players) do
      local lowKey = strlower(StripRealm(p.name or k or ""))
      if not WarmaneInspectorDB.hiddenSyncPlayers[lowKey] then
        WarmaneInspectorDB.hiddenSyncPlayers[lowKey] = true
        cleared = cleared + 1
      end
    end
  end
  PrintMsg(string.format(L.MSG_SYNC_CLEARED_ALL, cleared))
  RebuildUI()
end)
btnSyncClearAll:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_BOTTOMLEFT")
  GameTooltip:AddLine(L.TIP_SYNC_CLEAR_TITLE)
  GameTooltip:AddDoubleLine(L.TIP_LMB, L.TIP_SYNC_CLEAR_LMB, 0.9, 0.9, 0.9, 1, 0.82, 0.4)
  GameTooltip:AddDoubleLine(L.TIP_SHIFT_LMB, L.TIP_SYNC_CLEAR_SHIFT, 0.9, 0.9, 0.9, 0.45, 0.85, 1)
  GameTooltip:Show()
end)
btnSyncClearAll:SetScript("OnLeave", function() GameTooltip:Hide() end)
tabTarget:SetScript("OnClick", function()
  activeTab = "target"
  if UnitExists("target") and UnitIsPlayer("target") and CanInspect("target") then
    pendingInspectUnit = "target"
    NotifyInspect("target")
  end
  RebuildUI()
end)

btnScanRaid:SetScript("OnClick", function()
  if InCombatLockdown() then
    PrintMsg(L.MSG_COMBAT)
    return
  end
  raidScanQueue = {}
  local members = CollectRaidMembers()
  for _, m in ipairs(members) do
    if m.unit == "player" then
      AuditUnitInGame("player")
    elseif m.unit and UnitIsConnected(m.unit) and CanInspect(m.unit) then
      tinsert(raidScanQueue, m.unit)
    end
  end
  if #raidScanQueue == 0 then
    scanStatusTxt:SetText(L.MSG_SELF_ONLY)
    RebuildUI()
    return
  end
  raidScanActive = true
  raidScanTimer = 0.2
  scanStatusTxt:SetText(string.format(L.MSG_SCANNING_N, #raidScanQueue))
end)

btnCopyRaid:SetScript("OnClick", function()
  local code, count = BuildWowRaidExportCode()
  if not code or count == 0 then PrintMsg(L.MSG_NOT_IN_GROUP); return end
  WI:ShowCopyBridge(code, L.COPY_RAID_HINT)
end)
btnCopyRaid:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_BOTTOMRIGHT")
  GameTooltip:AddLine(L.TIP_EXPORT_RAID_TITLE)
  GameTooltip:AddLine(L.TIP_EXPORT_RAID_DESC, 0.85, 0.9, 1, true)
  GameTooltip:Show()
end)
btnCopyRaid:SetScript("OnLeave", function() GameTooltip:Hide() end)

btnClearPugs:SetScript("OnClick", function()
  pugWhispers = {}
  RebuildUI()
end)

searchBox:SetScript("OnTextChanged", function(self)
  searchQuery = self:GetText() or ""
  if activeTab == "sync" then RebuildUI() end
end)
searchBox:SetScript("OnEscapePressed", function(self) self:ClearFocus() end)

btnTgtRefresh:SetScript("OnClick", function()
  local u = (UnitExists("target") and UnitIsPlayer("target")) and "target" or "player"
  if u == "player" then
    AuditUnitInGame("player")
    RenderTargetAuditTab()
  elseif CanInspect("target") then
    pendingInspectUnit = "target"
    NotifyInspect("target")
    PrintMsg(string.format(L.MSG_INSPECT_REQ, StripRealm(UnitName("target"))))
  else
    PrintMsg(L.MSG_TOO_FAR)
  end
end)

btnTgtOverlay:SetScript("OnClick", function()
  if targetView.activeTargetName then WI:SendToOverlay(targetView.activeTargetName) end
end)

btnTgtReport:SetScript("OnClick", function()
  if targetView.activeTargetName then SendReportToGroupOrSelf(targetView.activeTargetName) end
end)

btnTgtCopy:SetScript("OnClick", function()
  if targetView.activeTargetName then
    WI:ShowCopyBridge("WI:" .. targetView.activeTargetName .. ":" .. GetRealmShort())
  end
end)

mainFrame:SetScript("OnShow", RebuildUI)

-- Background Raid Scan, Auto-Invite & Subgroup Sorter Driver
WI:SetScript("OnUpdate", function(_, dt)
  -- 1. Throttled Auto-Invite Queue (auto-converts party -> raid!)
  if #builderInviteQueue > 0 then
    builderInviteTimer = builderInviteTimer - dt
    if builderInviteTimer <= 0 then
      local numRaid = GetNumRaidMembers() or 0
      local numParty = GetNumPartyMembers() or 0
      if builderAutoConvert and numRaid == 0 and numParty >= 1 then
        ConvertToRaid()
        builderInviteTimer = 0.45
      elseif numRaid == 0 and numParty >= 4 then
        -- Wait briefly for ConvertToRaid() before inviting #6+
        ConvertToRaid()
        builderInviteTimer = 0.50
      else
        local targetName = table.remove(builderInviteQueue, 1)
        if targetName and targetName ~= "" then
          local inGrp = GetCurrentGroupLookup()
          if not inGrp[strlower(targetName)] then
            InviteUnit(targetName)
            builderInvitedAt[strlower(targetName)] = GetTime()
          end
        end
        builderInviteTimer = 0.40
        if mainFrame:IsShown() and activeTab == "builder" then RebuildUI() end
      end
    end
  end

  -- 2. Throttled Subgroup 1-5 Sorter
  if builderSortActive then
    builderSortTimer = builderSortTimer - dt
    if builderSortTimer <= 0 then
      builderSortSteps = builderSortSteps + 1
      if builderSortSteps > 45 or not StepSortRaidGroups() then
        builderSortActive = false
        PrintMsg(string.format(L.MSG_SORT_DONE, builderSortMoves))
        if mainFrame:IsShown() and activeTab == "builder" then RebuildUI() end
      else
        builderSortTimer = 0.22
      end
    end
  end

  -- 3. In-Game Raid Inspect Scanner
  if not raidScanActive then return end
  if InCombatLockdown() then
    raidScanActive = false
    scanStatusTxt:SetText(L.MSG_SCAN_PAUSED)
    return
  end
  raidScanTimer = raidScanTimer - dt
  if raidScanTimer > 0 then return end

  local nextUnit = table.remove(raidScanQueue, 1)
  if not nextUnit then
    raidScanActive = false
    scanStatusTxt:SetText(L.MSG_SCAN_DONE)
    if mainFrame:IsShown() and activeTab == "raid" then RebuildUI() end
    return
  end

  if UnitExists(nextUnit) and CanInspect(nextUnit) then
    pendingInspectUnit = nextUnit
    NotifyInspect(nextUnit)
    scanStatusTxt:SetText(string.format(L.MSG_SCAN_UNIT, StripRealm(UnitName(nextUnit)), #raidScanQueue))
  end
  raidScanTimer = 1.15
end)

-------------------------------------------------------------------------------
-- 7. Minimap Icon Button (Draggable, Standard & ElvUI Friendly)
-------------------------------------------------------------------------------
local minimapBtn = CreateFrame("Button", "WarmaneInspectorMinimapButton", Minimap)
minimapBtn:SetSize(31, 31)
minimapBtn:SetFrameStrata("MEDIUM")
minimapBtn:SetFrameLevel(8)
minimapBtn:SetHighlightTexture("Interface\\Minimap\\UI-Minimap-ZoomButton-Highlight")
minimapBtn:RegisterForClicks("LeftButtonUp", "RightButtonUp")
minimapBtn:RegisterForDrag("LeftButton")

local mmBg = minimapBtn:CreateTexture(nil, "BACKGROUND")
mmBg:SetSize(21, 21)
mmBg:SetPoint("CENTER", 0, 0)
mmBg:SetTexture("Interface\\Icons\\Achievement_Boss_LichKing")
mmBg:SetTexCoord(0.08, 0.92, 0.08, 0.92)

local mmBorder = minimapBtn:CreateTexture(nil, "OVERLAY")
mmBorder:SetSize(53, 53)
mmBorder:SetPoint("TOPLEFT", 0, 0)
mmBorder:SetTexture("Interface\\Minimap\\MiniMap-TrackingBorder")

local function UpdateMinimapPosition(angleDeg)
  local rad = math.rad(angleDeg or 220)
  minimapBtn:ClearAllPoints()
  minimapBtn:SetPoint("CENTER", Minimap, "CENTER", math.cos(rad) * 80, math.sin(rad) * 80)
end

minimapBtn:SetScript("OnDragStart", function(self)
  self:LockHighlight()
  self:SetScript("OnUpdate", function()
    local mx, my = Minimap:GetCenter()
    local cx, cy = GetCursorPosition()
    local scale = Minimap:GetEffectiveScale()
    local angle = math.deg(math.atan2((cy / scale) - my, (cx / scale) - mx))
    WarmaneInspectorDB = WarmaneInspectorDB or {}
    WarmaneInspectorDB.minimapAngle = angle
    UpdateMinimapPosition(angle)
  end)
end)

minimapBtn:SetScript("OnDragStop", function(self)
  self:UnlockHighlight()
  self:SetScript("OnUpdate", nil)
end)

minimapBtn:SetScript("OnClick", function(_, button)
  if button == "RightButton" then
    if UnitExists("target") and UnitIsPlayer("target") then
      WI:SendToOverlay(UnitName("target"))
    else
      PrintMsg(L.MSG_RMB_TARGET)
    end
  elseif IsShiftKeyDown() then
    activeTab = "pugs"
    mainFrame:Show()
    RebuildUI()
  else
    if mainFrame:IsShown() then mainFrame:Hide() else mainFrame:Show() end
  end
end)

minimapBtn:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_LEFT")
  GameTooltip:AddLine("|cff38bdf8Warmane|r |cffe2b76bInspector v3.2|r")
  GameTooltip:AddLine(" ")
  GameTooltip:AddDoubleLine(L.TIP_LMB, L.MM_LMB, 0.9, 0.9, 0.9, 0.22, 0.74, 0.97)
  GameTooltip:AddDoubleLine(L.TIP_RMB, L.MM_RMB, 0.9, 0.9, 0.9, 0.88, 0.72, 0.42)
  GameTooltip:AddDoubleLine(L.TIP_SHIFT_LMB, L.MM_SHIFT, 0.9, 0.9, 0.9, 0.9, 0.5, 0.98)
  local count = 0
  if WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.players then
    for _ in pairs(WarmaneInspector_SyncDB.players) do count = count + 1 end
  end
  GameTooltip:AddLine(" ")
  GameTooltip:AddDoubleLine(L.MM_DB_COUNT, string.format(L.MM_PLAYERS, count), 0.6, 0.7, 0.85, 0.9, 0.94, 1)
  GameTooltip:AddDoubleLine(L.MM_WHISPERS, tostring(#pugWhispers), 0.6, 0.7, 0.85, 0.9, 0.6, 1)
  GameTooltip:Show()
end)
minimapBtn:SetScript("OnLeave", function() GameTooltip:Hide() end)

-------------------------------------------------------------------------------
-- 8. Guild Notes & Ranks Auto-Exporter (SavedVariables -> Companion App)
-------------------------------------------------------------------------------
local function SanitizeTsvField(s)
  if not s or s == "" then return "" end
  return (tostring(s):gsub("[\t\r\n]+", " "))
end

local function CaptureGuildRosterToDB()
  if not IsInGuild() then return 0 end
  local guildName = GetGuildInfo("player")
  if not guildName or guildName == "" then return 0 end
  local total = GetNumGuildMembers(true) or 0
  if total == 0 then return 0 end

  local realm = GetRealmShort()
  local gKey = strlower(realm .. ":" .. guildName)
  local rows = {}
  local notesCount = 0

  for i = 1, total do
    local fullName, rank, rankIndex, _, _, _, note, officernote = GetGuildRosterInfo(i)
    local short = StripRealm(fullName)
    if short and short ~= "" then
      local pub = SanitizeTsvField(note)
      local off = SanitizeTsvField(officernote)
      if pub ~= "" or off ~= "" then notesCount = notesCount + 1 end
      tinsert(rows, table.concat({
        short,
        tostring(tonumber(rankIndex) or 99),
        SanitizeTsvField(rank),
        pub,
        off,
      }, "\t"))
    end
  end

  if #rows > 0 then
    WarmaneInspectorDB = WarmaneInspectorDB or {}
    WarmaneInspectorDB.guildExport = WarmaneInspectorDB.guildExport or {}
    WarmaneInspectorDB.guildExport[gKey] = {
      guild = guildName,
      realm = realm,
      updatedAt = time(),
      total = #rows,
      notesCount = notesCount,
      rows = rows,
    }
  end
  return notesCount
end

-------------------------------------------------------------------------------
-- 9. Core Events
-------------------------------------------------------------------------------
WI:RegisterEvent("ADDON_LOADED")
WI:RegisterEvent("PLAYER_LOGIN")
WI:RegisterEvent("GUILD_ROSTER_UPDATE")
WI:RegisterEvent("INSPECT_TALENT_READY")
WI:RegisterEvent("CHAT_MSG_WHISPER")
WI:RegisterEvent("CHAT_MSG_WHISPER_INFORM")
WI:RegisterEvent("PLAYER_TARGET_CHANGED")
WI:RegisterEvent("PARTY_MEMBERS_CHANGED")
WI:RegisterEvent("RAID_ROSTER_UPDATE")

WI:SetScript("OnEvent", function(_, event, arg1, arg2)
  if event == "ADDON_LOADED" and arg1 == "Blizzard_InspectUI" then
    CreateInspectSidePanel()
  elseif event == "PLAYER_LOGIN" then
    WarmaneInspectorDB = WarmaneInspectorDB or { tooltipEnabled = true, minimapAngle = 220, hideMinimap = false, lang = "auto" }
    if WarmaneInspectorDB.syncFilter then syncFilter = WarmaneInspectorDB.syncFilter end
    if WarmaneInspectorDB.syncSort then syncSort = WarmaneInspectorDB.syncSort end
    -- Auto-heal any legacy pipe-escaped member names (e.g. "|25|Name") from older WIPLAN:v1 imports
    if WarmaneInspectorDB.raidPlan and WarmaneInspectorDB.raidPlan.members then
      for _, pm in ipairs(WarmaneInspectorDB.raidPlan.members) do
        if type(pm.name) == "string" and pm.name:find("|", 1, true) then
          pm.name = strtrim(pm.name:gsub("^.*|", ""))
        end
      end
    end
    ApplyLocale()
    UpdateMinimapPosition(WarmaneInspectorDB.minimapAngle or 220)
    if WarmaneInspectorDB.hideMinimap then minimapBtn:Hide() else minimapBtn:Show() end
    if InspectFrame then CreateInspectSidePanel() end
    AuditUnitInGame("player")
    if IsInGuild() then GuildRoster() end

    local count = 0
    if WarmaneInspector_SyncDB and WarmaneInspector_SyncDB.players then
      for _ in pairs(WarmaneInspector_SyncDB.players) do count = count + 1 end
    end
    PrintMsg(string.format(L.MSG_LOADED, count))
  elseif event == "GUILD_ROSTER_UPDATE" then
    CaptureGuildRosterToDB()
  elseif event == "INSPECT_TALENT_READY" then
    if pendingInspectUnit and UnitExists(pendingInspectUnit) then
      AuditUnitInGame(pendingInspectUnit)
      pendingInspectUnit = nil
      if mainFrame:IsShown() then RebuildUI() end
    end
    if InspectFrame and InspectFrame:IsShown() then
      UpdateInspectSidePanel()
    end
  elseif event == "PLAYER_TARGET_CHANGED" then
    if mainFrame:IsShown() and activeTab == "target" then
      if UnitExists("target") and UnitIsPlayer("target") and CanInspect("target") then
        pendingInspectUnit = "target"
        NotifyInspect("target")
      end
      RenderTargetAuditTab()
    end
  elseif event == "PARTY_MEMBERS_CHANGED" or event == "RAID_ROSTER_UPDATE" then
    if builderAutoConvert then
      if (GetNumRaidMembers() or 0) > 0 then
        builderAutoConvert = false
      elseif (GetNumPartyMembers() or 0) >= 1 then
        ConvertToRaid()
      end
    end
    if mainFrame:IsShown() and (activeTab == "builder" or activeTab == "raid") then
      RebuildUI()
    end
  elseif event == "CHAT_MSG_WHISPER" then
    local msg, sender = arg1, StripRealm(arg2)
    if type(msg) == "string" and sender ~= "" then
      -- Record PUG whisper for in-game tab
      for idx = #pugWhispers, 1, -1 do
        if strlower(pugWhispers[idx].name) == strlower(sender) then
          table.remove(pugWhispers, idx)
        end
      end
      tinsert(pugWhispers, 1, {
        name = sender,
        message = msg,
        timeStr = date("%H:%M"),
      })
      while #pugWhispers > 30 do table.remove(pugWhispers) end
      if mainFrame:IsShown() then RebuildUI() end
    end
  end
end)

-------------------------------------------------------------------------------
-- 9. Slash Commands (/wi, /wi <Name>, /wi raid, /wi pugs, /wi sync, /wi lang en|ua|auto)
-------------------------------------------------------------------------------
SLASH_WARMANEINSPECTOR1 = "/wi"
SLASH_WARMANEINSPECTOR2 = "/warmane"
SlashCmdList["WARMANEINSPECTOR"] = function(msg)
  local cmd = strtrim(msg or "")
  local low = strlower(cmd)

  if cmd == "" then
    if mainFrame:IsShown() then mainFrame:Hide() else mainFrame:Show() end
    return
  end
  if low == "raid" then activeTab = "raid"; mainFrame:Show(); RebuildUI(); return end
  if low == "build" or low == "builder" or low == "plan" or low == "invite" or low == "inv" then
    activeTab = "builder"; mainFrame:Show(); RebuildUI(); return
  end
  if low == "pugs" or low == "pug" or low == "w" then activeTab = "pugs"; mainFrame:Show(); RebuildUI(); return end
  if low == "sync" or low == "db" or low == "guild" then activeTab = "sync"; mainFrame:Show(); RebuildUI(); return end
  if low == "target" or low == "t" then
    if UnitExists("target") and UnitIsPlayer("target") then WI:SendToOverlay(UnitName("target"))
    else PrintMsg(L.MSG_NO_TARGET) end
    return
  end
  if low:sub(1, 4) == "lang" then
    local arg = strtrim(low:sub(5))
    WarmaneInspectorDB = WarmaneInspectorDB or {}
    if arg == "en" or arg == "ua" or arg == "auto" then
      WarmaneInspectorDB.lang = arg
    else
      WarmaneInspectorDB.lang = (WarmaneInspector_ResolveLocale() == "ua") and "en" or "ua"
    end
    ApplyLocale()
    PrintMsg(string.format(L.MSG_LANG_SET, L.LANG_CODE .. " (" .. (WarmaneInspectorDB.lang or "auto") .. ")"))
    return
  end
  if low == "minimap" or low == "icon" then
    WarmaneInspectorDB = WarmaneInspectorDB or {}
    WarmaneInspectorDB.hideMinimap = not WarmaneInspectorDB.hideMinimap
    if WarmaneInspectorDB.hideMinimap then minimapBtn:Hide(); PrintMsg(L.MSG_MM_HIDDEN)
    else minimapBtn:Show(); PrintMsg(L.MSG_MM_SHOWN) end
    return
  end
  if low == "tooltip" then
    WarmaneInspectorDB = WarmaneInspectorDB or {}
    WarmaneInspectorDB.tooltipEnabled = not (WarmaneInspectorDB.tooltipEnabled ~= false)
    PrintMsg(WarmaneInspectorDB.tooltipEnabled and L.MSG_TT_ON or L.MSG_TT_OFF)
    return
  end

  -- Default: 1-click open player in Companion Overlay!
  WI:SendToOverlay(cmd)
end
