import {
  CLASSES,
  DUNGEONS,
  FASHIONS,
  GEAR_PARTS,
  getClassTierInfo,
  getFashionForClass,
  getPetOptionBounds,
  getPetOptionDef,
  getPetUnlockedSlotCount,
  isPetSpecialSlot,
  MAPS,
  MAX_ENHANCE,
  MAX_LEVEL,
  MAX_SKILL_LEVEL,
  MAX_STAT_PTS,
  PET_MAX_LEVEL,
  PET_OPTION_DEFS,
  PET_OPTION_GROUP_RANGES,
  PET_REROLL_DIAMOND_COST,
  petNeedExp,
  RATE,
  TOTAL_SKILL_SLOTS,
  SKILLS_BY_CLASS,
  SP_PER_LEVEL,
  STAT_PTS_PER_LEVEL,
} from './constants.ts';
import type {
  AdminPlayerPatch,
  CharacterAppearance,
  ClassId,
  ClassTierNumber,
  FashionDef,
  GearPartDef,
  GearSlotKey,
  PetData,
  PetOptionGroup,
  PetOptionSlot,
  PetOptionStat,
  PlayerData,
  PotionTier,
  PotionTiers,
  SkillDef,
} from './types.ts';

export interface ActiveBuffSnapshot {
  atkPct?: number;
  dmgReducePct?: number;
  critRate?: number;
  critDmg?: number;
  evaRate?: number;
  cdrPct?: number;
}

export interface PassiveTotals {
  atkPct: number;
  defPct: number;
  hpPct: number;
  critRate: number;
  critDmg: number;
  evaRate: number;
  cdrPct: number;
  allStats: number;
  acc: number;
  moveSpeedPct: number;
  lifestealPct: number;
}

export const BASE_QN = 12;
export const MOB_HP_MULT = 28.0;
export const BOSS_HP_MULT = 115.0;
export const SK_CD_PER_LV = 2;
export const SK_CD_MAX = 18;

export function sanitizeUsername(raw: unknown): string {
  return String(raw || '')
    .replace(/[<>&"'`]/g, '')
    .trim()
    .slice(0, 16);
}

export function getClassDef(classId?: ClassId) {
  return CLASSES[classId || 'swordsman'] || CLASSES.swordsman;
}

export function getClassSkills(classId?: ClassId): SkillDef[] {
  return SKILLS_BY_CLASS[classId || 'swordsman'] || SKILLS_BY_CLASS.swordsman;
}

export function getSkillById(classId: ClassId, skillId: string | null | undefined): SkillDef | undefined {
  if (!skillId) return undefined;
  return getClassSkills(classId).find((s) => s.id === skillId);
}

export function defaultAppearance(classId: ClassId = 'swordsman'): CharacterAppearance {
  if (classId === 'mage') {
    return { skinTone: '#f0c4a0', hairColor: '#cbd5e1', hairStyle: 1, accentColor: '#6d28d9' };
  }
  if (classId === 'assassin') {
    return { skinTone: '#e0b08a', hairColor: '#1c1b22', hairStyle: 2, accentColor: '#b91c3b' };
  }
  return { skinTone: '#e0b08a', hairColor: '#4a2b1a', hairStyle: 0, accentColor: '#2f55c4' };
}

export function defaultPetData(): PetData {
  return {
    acquired: false,
    lv: 1,
    exp: 0,
    freeRollsLeft: 1,
    options: [],
  };
}

export function normPetData(raw: unknown): PetData {
  const def = defaultPetData();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<PetData>;
  const acquired = Boolean(r.acquired);
  const lv = Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(Number(r.lv) || 1)));
  const rawExp = Number(r.exp);
  const exp = Number.isFinite(rawExp) && rawExp >= 0 ? rawExp : 0;
  const freeRollsLeft = Math.max(0, Math.min(50, Math.floor(r.freeRollsLeft !== undefined ? Number(r.freeRollsLeft) : 1)));
  const maxSlots = getPetUnlockedSlotCount(lv);
  const validStats = new Set<PetOptionStat>(PET_OPTION_DEFS.map((d) => d.stat));
  const options: PetOptionSlot[] = [];
  if (Array.isArray(r.options)) {
    for (let i = 0; i < r.options.length; i++) {
      if (options.length >= maxSlots) break;
      const item = r.options[i];
      if (!item || typeof item !== 'object') continue;
      const stKey = item.stat as PetOptionStat;
      if (!validStats.has(stKey)) continue;
      const bounds = getPetOptionBounds(stKey, isPetSpecialSlot(options.length));
      const val = Math.max(bounds.min, Math.min(bounds.max, Math.round(Number(item.value) || bounds.min)));
      options.push({
        stat: stKey,
        value: val,
        locked: Boolean(item.locked),
      });
    }
  }
  return {
    acquired,
    lv,
    exp: lv >= PET_MAX_LEVEL ? 0 : Math.round(exp * 100) / 100,
    freeRollsLeft,
    options,
  };
}

export function getPetRerollDiamondCost(pet: Partial<PetData> | undefined, group: PetOptionGroup = 'all'): number {
  if (!pet || !pet.acquired) return PET_REROLL_DIAMOND_COST;
  if ((pet.freeRollsLeft ?? 0) > 0) return 0;
  const unlocked = getPetUnlockedSlotCount(pet.lv || 1);
  const opts = Array.isArray(pet.options) ? pet.options : [];
  if (group === 'all') {
    const groups: ('c1' | 'c2' | 'c3' | 'sp50')[] = ['c1', 'c2', 'c3', 'sp50'];
    const activeGroups = groups.filter((g) => unlocked > PET_OPTION_GROUP_RANGES[g].start).length;
    let lockedCount = 0;
    for (let i = 0; i < Math.min(unlocked, opts.length); i++) {
      if (opts[i]?.locked) lockedCount++;
    }
    return Math.max(1, activeGroups) * PET_REROLL_DIAMOND_COST + lockedCount * 50;
  }
  const range = PET_OPTION_GROUP_RANGES[group];
  if (unlocked <= range.start) return PET_REROLL_DIAMOND_COST;
  const end = Math.min(unlocked, range.start + range.count);
  let lockedInGroup = 0;
  for (let i = range.start; i < Math.min(end, opts.length); i++) {
    if (opts[i]?.locked) lockedInGroup++;
  }
  return PET_REROLL_DIAMOND_COST + lockedInGroup * 50;
}

export function rollOnePetOption(locked = false, isSpecial = false): PetOptionSlot {
  const def = PET_OPTION_DEFS[Math.floor(Math.random() * PET_OPTION_DEFS.length)];
  const bounds = getPetOptionBounds(def.stat, isSpecial);
  const val = bounds.min + Math.floor(Math.random() * (bounds.max - bounds.min + 1));
  return { stat: def.stat, value: val, locked };
}

export function rollPetOptions(pet: PetData, group: PetOptionGroup = 'all'): PetOptionSlot[] {
  const unlocked = getPetUnlockedSlotCount(pet.lv);
  let start = 0;
  let end = unlocked;
  if (group !== 'all') {
    const range = PET_OPTION_GROUP_RANGES[group];
    start = range.start;
    end = Math.min(unlocked, range.start + range.count);
  }
  const totalLen = Math.min(unlocked, Math.max(pet.options?.length || 0, end));
  const next: PetOptionSlot[] = [];
  for (let i = 0; i < totalLen; i++) {
    const isSpecial = isPetSpecialSlot(i);
    const existing = pet.options?.[i];
    if (i >= start && i < end) {
      if (existing && existing.locked) {
        const bounds = getPetOptionBounds(existing.stat, isSpecial);
        next.push({
          ...existing,
          value: Math.max(bounds.min, Math.min(bounds.max, existing.value)),
          locked: true,
        });
      } else {
        next.push(rollOnePetOption(false, isSpecial));
      }
    } else if (existing) {
      const bounds = getPetOptionBounds(existing.stat, isSpecial);
      next.push({
        ...existing,
        value: Math.max(bounds.min, Math.min(bounds.max, existing.value)),
        locked: Boolean(existing.locked),
      });
    } else {
      next.push(rollOnePetOption(false, isSpecial));
    }
  }
  return next;
}

export function getPetOptionTotals(pet: Partial<PetData> | undefined): Record<PetOptionStat, number> {
  const out: Record<PetOptionStat, number> = {
    atk: 0,
    def: 0,
    hp: 0,
    lifesteal: 0,
    eva: 0,
    accuracy: 0,
    allStats: 0,
    crit: 0,
    critDmg: 0,
    cdr: 0,
    dmgReduce: 0,
    armorPen: 0,
    penResist: 0,
    bossDmg: 0,
    mobDmg: 0,
    moveSpeed: 0,
  };
  if (!pet || !pet.acquired || !Array.isArray(pet.options)) return out;
  const maxSlots = getPetUnlockedSlotCount(pet.lv || 1);
  for (let i = 0; i < Math.min(maxSlots, pet.options.length); i++) {
    const opt = pet.options[i];
    if (!opt || !(opt.stat in out)) continue;
    const bounds = getPetOptionBounds(opt.stat, isPetSpecialSlot(i));
    const val = Math.max(0, Math.min(bounds.max, Number(opt.value) || 0));
    out[opt.stat] += val;
  }
  return out;
}

export function defaultPlayerData(
  username = 'นักผจญภัย',
  classId: ClassId = 'swordsman',
  appearance?: CharacterAppearance,
  slotIndex = 0
): PlayerData {
  const cls = getClassDef(classId);
  const skills = getClassSkills(classId);
  const starterSkill = skills[0].id;
  const bar: (string | null)[] = new Array(TOTAL_SKILL_SLOTS).fill(null);
  bar[0] = starterSkill;
  const data: PlayerData = {
    slotIndex,
    username: sanitizeUsername(username) || 'นักผจญภัย',
    classId,
    appearance: appearance || defaultAppearance(classId),
    lv: 1,
    xp: 0,
    hp: 200,
    gold: 300,
    st: 5,
    map: 0,
    visitedMaps: [0],
    clr: MAPS.map(() => 0),
    qs: MAPS.map(() => ({ k: 0, b: 0 })),
    sk: { [starterSkill]: 1 },
    bar,
    sp: 3,
    pot: 3,
    potTiers: { t1: 3, t2: 0, t3: 0 },
    selectedPotTier: 1,
    statPts: 5,
    stats: { ...cls.baseStats },
    gear: { weapon: 0, armor: 0, helm: 0, arms: 0, legs: 0, ring: 0, necklace: 0 },
    ownedFash: ['f0'],
    fashion: 'f0',
    cp: 120,
    auto: { range: 6, mode: 'mobs', mask: '1'.repeat(TOTAL_SKILL_SLOTS), potOn: 0, potPct: 50 },
    pos: { x: 0, z: 8 },
    pvpKills: 0,
    dungeonTickets: {},
    unlockedClassTier: 1,
    pet: defaultPetData(),
    settings: { sfx: 1, zoom: 1, envFx: true, sfxVol: 80, bgmVol: 40 },
  };
  data.cp = calcCP(data);
  data.hp = computeDerivedStats(data, 0).maxHp;
  return data;
}

export interface GearPartStats {
  allStat: number;
  atk: number;
  def: number;
  maxHp: number;
  acc: number;
  eva: number;
  critRate: number;
  critDmgPct: number;
  skillDmgPct: number;
  armorPenPct: number;
}

export function normGear(raw: unknown): Record<GearSlotKey, number> {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const clampLv = (v: unknown) => Math.max(0, Math.min(MAX_ENHANCE, Math.floor(Number(v) || 0)));
  return {
    weapon: clampLv(obj.weapon),
    armor: clampLv(obj.armor),
    helm: clampLv(obj.helm),
    arms: clampLv(obj.arms),
    legs: clampLv(obj.legs),
    ring: clampLv(obj.ring),
    necklace: clampLv(obj.necklace !== undefined ? obj.necklace : obj.brac),
  };
}

export function getGearEnhanceStepAllStatGainForPart(key: GearSlotKey, stepLv: number): number {
  const s = Math.floor(Number(stepLv) || 0);
  if (s <= 0 || s > MAX_ENHANCE) return 0;
  switch (key) {
    case 'weapon':
      if (s <= 6) return 3;
      if (s <= 9) return 5;
      if (s <= 13) return 10;
      return 20;
    case 'armor':
      if (s <= 6) return 2;
      if (s <= 9) return 4;
      if (s <= 13) return 7;
      return 15;
    case 'arms':
    case 'legs':
      if (s <= 6) return 2;
      if (s <= 9) return 3;
      if (s <= 13) return 7;
      return 13;
    case 'helm':
      if (s <= 6) return 1;
      if (s <= 9) return 2;
      if (s <= 13) return 5;
      return 7;
    case 'ring':
      if (s <= 6) return 1;
      if (s <= 9) return 2;
      if (s <= 13) return 3;
      return 5;
    case 'necklace':
      return 0;
  }
}

export function getGearEnhanceAllStatBonusForPart(key: GearSlotKey, lv: number): number {
  const clamped = Math.max(0, Math.min(MAX_ENHANCE, Math.floor(Number(lv) || 0)));
  let total = 0;
  for (let i = 1; i <= clamped; i++) {
    total += getGearEnhanceStepAllStatGainForPart(key, i);
  }
  return total;
}

export function getGearEnhanceStepAllStatGain(lv: number, key: GearSlotKey = 'armor'): number {
  return getGearEnhanceStepAllStatGainForPart(key, lv);
}

export function getGearEnhanceAllStatBonus(lv: number, key: GearSlotKey = 'armor'): number {
  return getGearEnhanceAllStatBonusForPart(key, lv);
}

export function calcGearPartStatsAtLevel(key: GearSlotKey, lv: number): GearPartStats {
  const l = Math.max(0, Math.min(MAX_ENHANCE, Math.floor(Number(lv) || 0)));
  const allStat = getGearEnhanceAllStatBonusForPart(key, l);
  switch (key) {
    case 'weapon':
      return {
        allStat,
        atk: 7 * l,
        def: 0,
        maxHp: 0,
        acc: 5 * l,
        eva: 0,
        critRate: Number((0.5 * l).toFixed(1)),
        critDmgPct: Number((2 * l).toFixed(1)),
        skillDmgPct: 0,
        armorPenPct: 0,
      };
    case 'armor':
      return {
        allStat,
        atk: 0,
        def: 12 * l,
        maxHp: 20 * l,
        acc: 0,
        eva: 5 * l,
        critRate: 0,
        critDmgPct: 0,
        skillDmgPct: 0,
        armorPenPct: 0,
      };
    case 'arms':
      return {
        allStat,
        atk: 3 * l,
        def: 3 * l,
        maxHp: 0,
        acc: 9 * l,
        eva: 0,
        critRate: 0,
        critDmgPct: 0,
        skillDmgPct: Number((1.2 * l).toFixed(1)),
        armorPenPct: 0,
      };
    case 'legs':
      return {
        allStat,
        atk: 0,
        def: 5 * l,
        maxHp: 13 * l,
        acc: 0,
        eva: 9 * l,
        critRate: 0,
        critDmgPct: 0,
        skillDmgPct: 0,
        armorPenPct: 0,
      };
    case 'helm':
      return {
        allStat,
        atk: 0,
        def: 3 * l,
        maxHp: 0,
        acc: 0,
        eva: 0,
        critRate: Number((0.7 * l).toFixed(1)),
        critDmgPct: Number((3 * l).toFixed(1)),
        skillDmgPct: Number((0.3 * l).toFixed(1)),
        armorPenPct: 0,
      };
    case 'ring':
      return {
        allStat,
        atk: 10 * l,
        def: 0,
        maxHp: 0,
        acc: 10 * l,
        eva: 0,
        critRate: Number((0.7 * l).toFixed(1)),
        critDmgPct: Number((4 * l).toFixed(1)),
        skillDmgPct: 0,
        armorPenPct: 0,
      };
    case 'necklace':
      return {
        allStat: 0,
        atk: 13 * l,
        def: 0,
        maxHp: 0,
        acc: 13 * l,
        eva: 0,
        critRate: Number((0.8 * l).toFixed(1)),
        critDmgPct: Number((4.6 * l).toFixed(1)),
        skillDmgPct: Number((1 * l).toFixed(1)),
        armorPenPct: Number((1 * l).toFixed(1)),
      };
  }
}

export function getGearBonuses(data: Partial<PlayerData>) {
  const g = normGear(data.gear);
  let atkB = 0,
    defB = 0,
    hpB = 0,
    accB = 0,
    evaB = 0,
    critB = 0,
    critDmgPctB = 0,
    skillDmgPctB = 0,
    armorPenPctB = 0,
    allStatB = 0,
    totalPlus = 0;
  for (const part of GEAR_PARTS) {
    const lv = g[part.key] || 0;
    totalPlus += lv;
    const s = calcGearPartStatsAtLevel(part.key, lv);
    allStatB += s.allStat;
    atkB += s.atk;
    defB += s.def;
    hpB += s.maxHp;
    accB += s.acc;
    evaB += s.eva;
    critB += s.critRate;
    critDmgPctB += s.critDmgPct;
    skillDmgPctB += s.skillDmgPct;
    armorPenPctB += s.armorPenPct;
  }
  return {
    atkB,
    defB,
    hpB,
    accB,
    evaB,
    critB: Number(critB.toFixed(1)),
    critDmgPctB: Number(critDmgPctB.toFixed(1)),
    skillDmgPctB: Number(skillDmgPctB.toFixed(1)),
    armorPenPctB: Number(armorPenPctB.toFixed(1)),
    allStatB,
    totalPlus,
  };
}

export function getFashionObj(data: Partial<PlayerData>): FashionDef {
  return getFashionForClass(data.fashion, data.classId);
}

export function getTotalOwnedFashionBonus(data: Partial<PlayerData>): { str: number; agi: number; acc: number; count: number } {
  const ownedSet = new Set<string>(['f0']);
  if (Array.isArray(data.ownedFash)) {
    data.ownedFash.forEach((id) => {
      if (typeof id === 'string' && FASHIONS.some((f) => f.id === id)) {
        ownedSet.add(id);
      }
    });
  }
  if (typeof data.fashion === 'string' && FASHIONS.some((f) => f.id === data.fashion)) {
    ownedSet.add(data.fashion);
  }
  let str = 0;
  let agi = 0;
  let acc = 0;
  ownedSet.forEach((id) => {
    const f = FASHIONS.find((item) => item.id === id);
    if (f) {
      str += f.bonus.str;
      agi += f.bonus.agi;
      acc += f.bonus.acc;
    }
  });
  return { str, agi, acc, count: ownedSet.size };
}

export function getSkillPassiveTotals(data: Partial<PlayerData>): PassiveTotals {
  const skills = getClassSkills(data.classId);
  const playerLv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(data.lv) || 1)));
  const effClassTier = getClassTierInfo(data.classId, playerLv, data.unlockedClassTier).tier;
  const out: PassiveTotals = {
    atkPct: 0,
    defPct: 0,
    hpPct: 0,
    critRate: 0,
    critDmg: 0,
    evaRate: 0,
    cdrPct: 0,
    allStats: 0,
    acc: 0,
    moveSpeedPct: 0,
    lifestealPct: 0,
  };
  for (const s of skills) {
    if (s.category !== 'passive' || !s.passiveBonus || playerLv < s.lv || effClassTier < s.classTier) continue;
    const skLv = Math.max(0, Math.min(MAX_SKILL_LEVEL, Math.floor(Number(data.sk?.[s.id] || 0))));
    if (skLv <= 0) continue;
    const b = s.passiveBonus;
    out.atkPct += (b.atkPctPerLv || 0) * skLv;
    out.defPct += (b.defPctPerLv || 0) * skLv;
    out.hpPct += (b.hpPctPerLv || 0) * skLv;
    out.critRate += (b.critRatePerLv || 0) * skLv;
    out.critDmg += (b.critDmgPerLv || 0) * skLv;
    out.evaRate += (b.evaRatePerLv || 0) * skLv;
    out.cdrPct += (b.cdrPctPerLv || 0) * skLv;
    out.allStats += (b.allStatsPerLv || 0) * skLv;
    out.acc += (b.accPerLv || 0) * skLv;
    out.moveSpeedPct += (b.moveSpeedPctPerLv || 0) * skLv;
    out.lifestealPct += (b.lifestealPctPerLv || 0) * skLv;
  }
  out.atkPct = Number(out.atkPct.toFixed(2));
  out.defPct = Number(out.defPct.toFixed(2));
  out.hpPct = Number(out.hpPct.toFixed(2));
  out.critRate = Number(out.critRate.toFixed(2));
  out.critDmg = Number(out.critDmg.toFixed(4));
  out.evaRate = Number(out.evaRate.toFixed(2));
  out.cdrPct = Number(out.cdrPct.toFixed(2));
  out.allStats = Math.round(out.allStats);
  out.acc = Math.round(out.acc);
  out.moveSpeedPct = Number(out.moveSpeedPct.toFixed(2));
  out.lifestealPct = Number(out.lifestealPct.toFixed(2));
  return out;
}

export function getEffStats(data: Partial<PlayerData>) {
  const fb = getTotalOwnedFashionBonus(data);
  const gearAllStat = getGearBonuses(data).allStatB;
  const classTier = getClassTierInfo(data.classId, data.lv || 1, data.unlockedClassTier);
  const passive = getSkillPassiveTotals(data);
  const petBonus = getPetOptionTotals(data.pet);
  const sharedAll = gearAllStat + classTier.allStatBonus + passive.allStats + petBonus.allStats;
  const base = (k: 'str' | 'agi' | 'acc') => Math.max(1, Math.floor(Number(data.stats?.[k] ?? 5)));
  return {
    str: base('str') + fb.str + sharedAll,
    agi: base('agi') + fb.agi + sharedAll,
    acc: base('acc') + fb.acc + sharedAll + passive.acc,
  };
}

export function computeDerivedStats(data: Partial<PlayerData>, buffSec = 0, activeBuff?: ActiveBuffSnapshot | null) {
  const cls = getClassDef(data.classId);
  const sc = cls.scaling;
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(data.lv) || 1)));
  const classTier = getClassTierInfo(data.classId, lv, data.unlockedClassTier);
  const passive = getSkillPassiveTotals(data);
  const petBonus = getPetOptionTotals(data.pet);
  const { str, agi, acc } = getEffStats(data);
  const gb = getGearBonuses(data);
  const fash = getFashionObj(data);

  const buffAtkMult = buffSec > 0 ? 1 + (activeBuff?.atkPct ?? 0.09) : 1;
  const rawAtk =
    10 +
    lv * 2.8 +
    str * sc.atkPerStr +
    agi * sc.atkPerAgi +
    acc * sc.atkPerAcc +
    gb.atkB +
    petBonus.atk;
  const atkVal = Math.max(1, Math.round(rawAtk * (1 + passive.atkPct / 100) * buffAtkMult));
  const defVal = Math.max(
    1,
    Math.round(
      (4 + lv * 1.6 + str * sc.defPerStr + agi * sc.defPerAgi + acc * sc.defPerAcc + gb.defB + petBonus.def) *
        (1 + passive.defPct / 100)
    )
  );
  const rawHp =
    (110 + lv * 24 + str * sc.hpPerStr + agi * sc.hpPerAgi + acc * sc.hpPerAcc + gb.hpB + petBonus.hp) *
    (1 + passive.hpPct / 100);
  const maxHpVal = Math.max(10, Math.round(rawHp));

  const dodgePoints = Math.max(0, Math.round(agi * sc.dodgePerAgi + gb.evaB));
  const hitPoints = Math.max(0, Math.round(agi * sc.hitPerAgi + gb.accB));
  const skillDmgBonusPct = Number(
    (
      str * sc.skillDmgPerStrPct +
      agi * sc.skillDmgPerAgiPct +
      acc * sc.skillDmgPerAccPct +
      gb.skillDmgPctB
    ).toFixed(2)
  );

  const critRate = Math.min(
    90,
    Number(
      (5 + agi * sc.critPerAgi + gb.critB + passive.critRate + petBonus.crit + (buffSec > 0 ? activeBuff?.critRate ?? 0 : 0)).toFixed(1)
    )
  );
  const critDmg = Number(
    (
      1.65 +
      Math.min(1.0, agi * 0.008) +
      (cls.id === 'assassin' ? 0.15 : 0) +
      passive.critDmg +
      (gb.critDmgPctB + petBonus.critDmg) / 100 +
      (buffSec > 0 ? activeBuff?.critDmg ?? 0 : 0)
    ).toFixed(2)
  );
  const evaRate = Math.min(
    75,
    Number(
      (
        3 +
        (dodgePoints / (dodgePoints + 12000)) * 55 +
        passive.evaRate +
        petBonus.eva +
        (buffSec > 0 ? activeBuff?.evaRate ?? 0 : 0)
      ).toFixed(1)
    )
  );
  const accuracy = Number((90 + (hitPoints / (hitPoints + 4000)) * 12 + petBonus.accuracy).toFixed(2));
  const cdrPct = Math.min(
    65,
    Number((acc * sc.cdrPerAcc + passive.cdrPct + petBonus.cdr + (buffSec > 0 ? activeBuff?.cdrPct ?? 0 : 0)).toFixed(2))
  );

  return {
    atk: atkVal,
    def: defVal,
    maxHp: maxHpVal,
    critRate,
    critDmg,
    evaRate,
    accuracy,
    cdrPct,
    dodgePoints,
    hitPoints,
    skillDmgBonusPct,
    gb,
    fash,
    str,
    agi,
    acc,
    classTier,
    moveSpeedPct: passive.moveSpeedPct + petBonus.moveSpeed,
    lifestealPct: passive.lifestealPct + petBonus.lifesteal,
    dmgReducePct: petBonus.dmgReduce,
    armorPenPct: Number((petBonus.armorPen + gb.armorPenPctB).toFixed(1)),
    penResistPct: petBonus.penResist,
    bossDmgPct: petBonus.bossDmg,
    mobDmgPct: petBonus.mobDmg,
    passive,
    petBonus,
  };
}

export function getEvadeMaxCd(data: Partial<PlayerData>) {
  const d = computeDerivedStats(data, 0);
  const statReduction = d.agi * 0.012 + d.str * 0.004;
  return Math.max(0.65, Number((1.5 - statReduction).toFixed(2)));
}

export function calcCP(data: Partial<PlayerData>): number {
  if (!data || typeof data !== 'object') return 50;
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(data.lv) || 1)));
  const { str, agi, acc } = getEffStats(data);
  const gb = getGearBonuses(data);
  const skSum = Object.values(data.sk || {}).reduce((a, b) => a + Math.max(0, Number(b) || 0), 0);
  const d = computeDerivedStats(data, 0);
  return Math.max(
    50,
    Math.round(
      d.atk * 6.5 +
        d.def * 4.5 +
        d.maxHp * 0.35 +
        d.critRate * 18 +
        Math.max(0, d.critDmg - 150) * 6 +
        d.evaRate * 18 +
        d.cdrPct * 22 +
        d.skillDmgBonusPct * 12 +
        d.armorPenPct * 20 +
        lv * 45 +
        (str + agi + acc) * 12 +
        gb.totalPlus * 85 +
        skSum * 90
    )
  );
}

export function needExp(lv: number): number {
  const safeLv = Math.max(1, lv);
  const base = Math.max(100, Math.floor(240 * Math.pow(safeLv, 1.85) + safeLv * 180));
  return safeLv >= 100 ? base * 5 : base;
}

export function questGoal(mapIdx: number, clr: number[]): number {
  return Math.max(BASE_QN, Math.round(BASE_QN * Math.pow(1.25, Math.max(0, Math.min(30, Number(clr?.[mapIdx] || 0))))));
}

export function questRewardMult(mapIdx: number, clr: number[]): number {
  return Math.pow(1.35, Math.max(0, Math.min(30, Number(clr?.[mapIdx] || 0))));
}

export function questStoneReward(mapIdx: number, clrCount: number, playerLv: number, serverDropMult = 1): number {
  const safeMap = Math.max(0, Math.min(MAPS.length - 1, Math.floor(Number(mapIdx) || 0)));
  if (MAPS[safeMap]?.isTown || MAPS[safeMap]?.isArena) return 0;
  const combatIdx = Math.max(0, safeMap - 1);
  const safeClr = Math.max(0, Math.floor(Number(clrCount) || 0));
  const safeLv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(playerLv) || 1)));
  const levelStep = Math.max(0, safeLv - 1) + safeClr;
  const baseStones = 4 + combatIdx;
  const mult = Math.max(0.1, Number(serverDropMult) || 1);
  return Math.max(1, Math.round(baseStones * Math.pow(1.019, levelStep) * mult));
}

export function getBossRewardMult(mapIdx: number): number {
  const safeMap = Math.max(0, Math.min(MAPS.length - 1, Math.floor(Number(mapIdx) || 0)));
  if (MAPS[safeMap]?.isTown || MAPS[safeMap]?.isArena) return 1;
  const combatIdx = Math.max(0, safeMap - 1);
  return Number((1.3 + combatIdx * 0.2).toFixed(2));
}

export function skCdPct(skLv: number): number {
  return Math.min(SK_CD_MAX, SK_CD_PER_LV * (Math.max(1, skLv) - 1));
}

export function skillCdOf(
  skill: SkillDef,
  data: PlayerData,
  buffSec = 0,
  activeBuff: ActiveBuffSnapshot | null = null
): number {
  const lv = Math.max(0, Math.min(MAX_SKILL_LEVEL, Number(data.sk[skill.id] || 0)));
  const cdrFactor = Math.max(0, 1 - computeDerivedStats(data, buffSec, activeBuff).cdrPct / 100);
  return Number((skill.cd * (1 - skCdPct(lv) / 100) * cdrFactor).toFixed(1));
}

export function skillDmgMultOf(skill: SkillDef, data: PlayerData): number {
  if (skill.category === 'passive') return 0;
  const lv = Math.max(1, Math.min(MAX_SKILL_LEVEL, Number(data.sk[skill.id] || 1)));
  const st = computeDerivedStats(data, 0);
  const effBonusPct = (st.skillDmgBonusPct * 260) / (st.skillDmgBonusPct + 260);
  return Number((skill.baseMult * (1 + 0.045 * (lv - 1)) * (1 + effBonusPct / 100)).toFixed(2));
}

export function getMobLevelTierInfo(mobLv: number, playerLv: number) {
  const diff = Number(mobLv || 1) - Number(playerLv || 1);
  if (diff >= 8) return { key: 'red', label: 'แดง', colorHex: '#ff4757', expMult: 1.2, atkMult: 1.48, hpMult: 1.7 };
  if (diff >= 4) return { key: 'orange', label: 'ส้ม', colorHex: '#ffa502', expMult: 1.1, atkMult: 1.22, hpMult: 1.32 };
  if (diff >= 0) return { key: 'white', label: 'ขาว', colorHex: '#ffffff', expMult: 1.0, atkMult: 1.0, hpMult: 1.0 };
  if (diff >= -3) return { key: 'green', label: 'เขียว', colorHex: '#39e88b', expMult: 0.85, atkMult: 0.95, hpMult: 0.95 };
  return { key: 'blue', label: 'ฟ้า', colorHex: '#5ce1ff', expMult: 0.55, atkMult: 0.9, hpMult: 0.9 };
}

export function normSk(sk: unknown, classId: ClassId): Record<string, number> {
  const skills = getClassSkills(classId);
  const out: Record<string, number> = {};
  if (sk && typeof sk === 'object') {
    Object.entries(sk as Record<string, unknown>).forEach(([id, raw]) => {
      const v = Math.floor(Number(raw) || 0);
      if (v > 0 && skills.some((s) => s.id === id)) out[id] = Math.min(MAX_SKILL_LEVEL, v);
    });
  }
  const starterId = skills[0].id;
  if (!out[starterId]) out[starterId] = 1;
  return out;
}

export function normBar(b: unknown, classId: ClassId): (string | null)[] {
  const skills = getClassSkills(classId);
  const out: (string | null)[] = new Array(TOTAL_SKILL_SLOTS).fill(null);
  const put = (i: number, v: unknown) => {
    if (i >= 0 && i < TOTAL_SKILL_SLOTS && typeof v === 'string' && v && skills.some((s) => s.id === v && s.category !== 'passive')) {
      out[i] = v;
    }
  };
  if (Array.isArray(b)) b.forEach((v, i) => put(i, v));
  else if (b && typeof b === 'object') {
    Object.entries(b as Record<string, unknown>).forEach(([k, v]) =>
      put(parseInt(String(k).replace(/\D/g, ''), 10), v)
    );
  }
  return out;
}

export function normAutoMask(mask: unknown): string {
  const raw = typeof mask === 'string' ? mask : '';
  let out = '';
  for (let i = 0; i < TOTAL_SKILL_SLOTS; i++) {
    out += raw[i] === '0' ? '0' : '1';
  }
  return out;
}

export function normalizeVisitedMaps(raw: unknown, currentMap = 0): number[] {
  const set = new Set<number>([0]);
  if (Number.isInteger(currentMap) && currentMap >= 0 && currentMap < MAPS.length) {
    set.add(currentMap);
  }
  if (Array.isArray(raw)) {
    raw.forEach((v) => {
      const n = Math.floor(Number(v));
      if (Number.isFinite(n) && n >= 0 && n < MAPS.length) {
        set.add(n);
      }
    });
  }
  return Array.from(set).sort((a, b) => a - b).slice(0, MAPS.length);
}

const VALID_DUNGEON_IDS = new Set(DUNGEONS.map((d) => d.id));

export function normDungeonTickets(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  Object.entries(raw as Record<string, unknown>).forEach(([key, val]) => {
    if (!VALID_DUNGEON_IDS.has(key)) return;
    const count = Math.max(0, Math.min(999, Math.floor(Number(val) || 0)));
    if (count > 0) out[key] = count;
  });
  return out;
}

export function normPotTiers(rawTiers: unknown, legacyPot = 0): PotionTiers {
  if (rawTiers && typeof rawTiers === 'object') {
    const obj = rawTiers as Record<string, unknown>;
    if ('t1' in obj || 't2' in obj || 't3' in obj) {
      return {
        t1: Math.max(0, Math.min(999, Math.floor(Number(obj.t1) || 0))),
        t2: Math.max(0, Math.min(999, Math.floor(Number(obj.t2) || 0))),
        t3: Math.max(0, Math.min(999, Math.floor(Number(obj.t3) || 0))),
      };
    }
  }
  const safeLegacy = Math.max(0, Math.min(999, Math.floor(Number(legacyPot) || 0)));
  // Migrate pre-3-tier potions (which healed 2000 HP) into Lv.2
  return { t1: 0, t2: safeLegacy, t3: 0 };
}

export function normSelectedPotTier(raw: unknown): PotionTier {
  const n = Math.floor(Number(raw) || 1);
  return n === 2 ? 2 : n === 3 ? 3 : 1;
}

export function sanitizePlayerState(raw: Partial<PlayerData>, fallbackName = 'นักผจญภัย', slotIndex = 0): PlayerData {
  const classId: ClassId =
    raw.classId === 'mage' || raw.classId === 'assassin' || raw.classId === 'swordsman' ? raw.classId : 'swordsman';
  const def = defaultPlayerData(fallbackName, classId, raw.appearance, slotIndex);
  const P: PlayerData = {
    ...def,
    ...raw,
    slotIndex: typeof raw.slotIndex === 'number' ? raw.slotIndex : slotIndex,
    classId,
    username: sanitizeUsername(raw.username || fallbackName) || 'นักผจญภัย',
    appearance: {
      ...defaultAppearance(classId),
      ...(raw.appearance || {}),
    },
    stats: {
      ...def.stats,
      ...(raw.stats || {}),
    },
    gear: normGear(raw.gear),
    auto: {
      ...def.auto,
      ...(raw.auto || {}),
      mask: normAutoMask(raw.auto?.mask),
    },
    pos: {
      x: Number(raw.pos?.x || 0),
      z: Number(raw.pos?.z || 0),
    },
  };

  P.lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(P.lv) || 1)));
  P.xp = Math.max(0, Math.min(Math.floor(Number(P.xp) || 0), needExp(P.lv)));
  P.gold = Math.max(0, Math.min(1000000000, Math.floor(Number(P.gold) || 0)));
  P.st = Math.max(0, Math.min(10000000, Math.floor(Number(P.st) || 0)));
  P.map = Math.max(0, Math.min(MAPS.length - 1, Math.floor(Number(P.map) || 0)));
  P.visitedMaps = normalizeVisitedMaps(raw.visitedMaps, P.map);
  P.sp = Math.max(0, Math.min(1000, Math.floor(Number(P.sp) || 0)));
  P.statPts = Math.max(0, Math.min(MAX_STAT_PTS, Math.floor(Number(P.statPts) || 0)));
  const settingsObj = raw.settings as (PlayerData['settings'] & {
    potTiers?: unknown;
    selectedPotTier?: unknown;
    pet?: unknown;
    unlockedClassTier?: unknown;
  }) | undefined;
  P.potTiers = normPotTiers(raw.potTiers ?? settingsObj?.potTiers, Number(raw.pot) || 0);
  P.selectedPotTier = normSelectedPotTier(raw.selectedPotTier ?? settingsObj?.selectedPotTier);
  P.pot = Math.min(999, P.potTiers.t1 + P.potTiers.t2 + P.potTiers.t3);
  P.pvpKills = Math.max(0, Math.min(1000000, Math.floor(Number(raw.pvpKills) || 0)));
  P.dungeonTickets = normDungeonTickets(raw.dungeonTickets);
  P.pet = normPetData(raw.pet ?? settingsObj?.pet);
  P.settings = {
    sfx: Number(settingsObj?.sfx ?? 1) ? 1 : 0,
    zoom: Number(settingsObj?.zoom || 1) || 1,
    envFx: settingsObj?.envFx !== false,
    sfxVol:
      typeof settingsObj?.sfxVol === 'number' && Number.isFinite(settingsObj.sfxVol)
        ? Math.max(0, Math.min(100, Math.round(settingsObj.sfxVol)))
        : 80,
    bgmVol:
      typeof settingsObj?.bgmVol === 'number' && Number.isFinite(settingsObj.bgmVol)
        ? Math.max(0, Math.min(100, Math.round(settingsObj.bgmVol)))
        : 40,
  };

  const skills = getClassSkills(classId);
  if (raw.sk && typeof raw.sk === 'object') {
    Object.entries(raw.sk as Record<string, unknown>).forEach(([id, val]) => {
      const lvNum = Math.floor(Number(val) || 0);
      if (lvNum > 0 && !skills.some((s) => s.id === id)) {
        P.sp = Math.min(1000, P.sp + Math.min(MAX_SKILL_LEVEL, lvNum));
      }
    });
  }
  P.sk = normSk(raw.sk, classId);
  P.bar = normBar(raw.bar, classId);

  const rawTierVal = raw.unlockedClassTier ?? settingsObj?.unlockedClassTier;
  let unlockedClassTier: ClassTierNumber = 1;
  if (rawTierVal !== undefined && rawTierVal !== null) {
    const n = Math.floor(Number(rawTierVal) || 1);
    unlockedClassTier = n >= 3 && P.lv >= 80 ? 3 : n >= 2 && P.lv >= 30 ? 2 : 1;
  } else {
    // Legacy save inference: preserve already-learned Class 2/3 skills on pre-quest saves
    const hasT3Skill = P.lv >= 80 && skills.some((s) => s.classTier === 3 && (P.sk[s.id] || 0) > 0);
    const hasT2Skill = P.lv >= 30 && skills.some((s) => s.classTier === 2 && (P.sk[s.id] || 0) > 0);
    unlockedClassTier = hasT3Skill ? 3 : hasT2Skill ? 2 : 1;
  }
  P.unlockedClassTier = unlockedClassTier;

  skills.forEach((s) => {
    if (P.sk[s.id] && (P.lv < s.lv || unlockedClassTier < s.classTier)) {
      P.sp = Math.min(1000, P.sp + Number(P.sk[s.id]));
      delete P.sk[s.id];
      P.bar = P.bar.map((b) => (b === s.id ? null : b));
    }
  });

  P.stats.str = Math.max(1, Math.min(9999, Math.floor(Number(P.stats.str) || 5)));
  P.stats.agi = Math.max(1, Math.min(9999, Math.floor(Number(P.stats.agi) || 5)));
  P.stats.acc = Math.max(1, Math.min(9999, Math.floor(Number(P.stats.acc) || 5)));

  // Guarantee characters receive full level-appropriate SP & Stat points (including retroactive balance upgrades)
  const skSpent = Object.values(P.sk).reduce((acc, v) => acc + Math.max(0, Number(v) || 0), 0);
  const expectedMinTotalSp = 4 + (P.lv - 1) * SP_PER_LEVEL; // starter lv1 + 3 starting SP + SP_PER_LEVEL per level
  if (skSpent + P.sp < expectedMinTotalSp) {
    P.sp = Math.min(1000, P.sp + (expectedMinTotalSp - (skSpent + P.sp)));
  }
  const clsDef = getClassDef(classId);
  const baseStatSum = clsDef.baseStats.str + clsDef.baseStats.agi + clsDef.baseStats.acc;
  const allocatedStatPts = Math.max(0, P.stats.str + P.stats.agi + P.stats.acc - baseStatSum);
  const expectedMinTotalStatPts = 5 + (P.lv - 1) * STAT_PTS_PER_LEVEL;
  if (allocatedStatPts + P.statPts < expectedMinTotalStatPts) {
    P.statPts = Math.min(MAX_STAT_PTS, P.statPts + (expectedMinTotalStatPts - (allocatedStatPts + P.statPts)));
  }

  P.gear = normGear(P.gear);

  if (!Array.isArray(P.ownedFash) || !P.ownedFash.length) P.ownedFash = ['f0'];
  if (!P.ownedFash.includes('f0')) P.ownedFash.unshift('f0');
  if (!P.ownedFash.includes(P.fashion)) P.fashion = 'f0';

  if (!Array.isArray(P.clr)) P.clr = MAPS.map(() => 0);
  while (P.clr.length < MAPS.length) P.clr.push(0);
  P.clr = P.clr.slice(0, MAPS.length).map((v) => Math.max(0, Math.floor(Number(v) || 0)));

  const nextQs = MAPS.map(() => ({ k: 0, b: 0 }));
  if (Array.isArray(raw.qs)) {
    raw.qs.forEach((item, idx) => {
      if (nextQs[idx] && item) {
        nextQs[idx].k = Math.max(0, Math.floor(Number(item.k) || 0));
        nextQs[idx].b = item.b ? 1 : 0;
      }
    });
  }
  P.qs = nextQs;

  P.bar = P.bar.map((id) => {
    if (!id || !P.sk[id]) return null;
    const sk = skills.find((s) => s.id === id);
    return sk && sk.category !== 'passive' ? id : null;
  });
  if (!P.bar.some(Boolean)) {
    const owned = sortSkillsByPowerDesc(
      skills.filter((s) => s.category !== 'passive' && (P.sk[s.id] || 0) > 0),
      P.sk
    )
      .map((s) => s.id)
      .slice(0, TOTAL_SKILL_SLOTS);
    owned.forEach((id, idx) => {
      P.bar[idx] = id;
    });
  }

  const mhp = computeDerivedStats(P, 0).maxHp;
  P.hp = Math.max(0, Math.min(mhp, Number.isFinite(Number(raw.hp)) ? Number(raw.hp) : mhp));
  P.cp = calcCP(P);
  return P;
}

// ==================== RECOMMENDED UPGRADE ADVISOR ====================
export interface UpgradeRecommendation {
  primaryStat: 'str' | 'agi' | 'acc';
  statAdvice: string;
  nextSkill?: SkillDef;
  bestGearUpgrade?: { key: GearPartDef['key']; name: string; icon: string; curLv: number; goldCost: number; stoneCost: number; rate: number; affordable: boolean };
  nextFashion?: FashionDef;
}

export function getRecommendedUpgrades(data: PlayerData): UpgradeRecommendation {
  const cls = getClassDef(data.classId);
  const skills = getClassSkills(data.classId);
  const primaryStat: 'str' | 'agi' | 'acc' =
    cls.id === 'swordsman' ? 'str' : cls.id === 'mage' ? 'acc' : 'agi';

  const effTier = getClassTierInfo(data.classId, data.lv, data.unlockedClassTier).tier;
  // Find highest-tier unlocked skill that isn't MAX_SKILL_LEVEL yet, or next skill to unlock
  const unlockedNotMax = [...skills]
    .reverse()
    .find((s) => data.lv >= s.lv && effTier >= s.classTier && (data.sk[s.id] || 0) < MAX_SKILL_LEVEL);
  const nextToUnlock = skills.find((s) => data.lv < s.lv || effTier < s.classTier);

  // Recommend cheapest / highest-impact gear enhancement
  const sortedGear = [...GEAR_PARTS].sort((a, b) => (data.gear[a.key] || 0) - (data.gear[b.key] || 0));
  const candidate = sortedGear.find((g) => (data.gear[g.key] || 0) < MAX_ENHANCE);
  let bestGearUpgrade: UpgradeRecommendation['bestGearUpgrade'];
  if (candidate) {
    const curLv = data.gear[candidate.key] || 0;
    const goldCost = 80 * (curLv + 1) * (curLv + 1);
    const stoneCost = 1 + Math.floor(curLv / 2);
    bestGearUpgrade = {
      key: candidate.key,
      name: candidate.name,
      icon: candidate.icon,
      curLv,
      goldCost,
      stoneCost,
      rate: RATE[Math.min(RATE.length - 1, curLv)],
      affordable: data.gold >= goldCost && data.st >= stoneCost,
    };
  }

  const nextFashion = FASHIONS.find((f) => !data.ownedFash.includes(f.id));

  return {
    primaryStat,
    statAdvice: cls.recommendedTip,
    nextSkill: unlockedNotMax || nextToUnlock,
    bestGearUpgrade,
    nextFashion,
  };
}

export function applyRecommendedStatAllocation(data: PlayerData): PlayerData {
  if (data.statPts <= 0) return data;
  const cls = getClassDef(data.classId);
  const ratio = cls.recommendedRatio;
  const cycle: ('str' | 'agi' | 'acc')[] = [];
  for (let i = 0; i < ratio.str; i++) cycle.push('str');
  for (let i = 0; i < ratio.agi; i++) cycle.push('agi');
  for (let i = 0; i < ratio.acc; i++) cycle.push('acc');

  const next = { ...data, stats: { ...data.stats } };
  let idx = (next.stats.str + next.stats.agi + next.stats.acc) % cycle.length;
  while (next.statPts > 0) {
    const key = cycle[idx % cycle.length];
    next.stats[key] = (next.stats[key] || 5) + 1;
    next.statPts--;
    idx++;
  }
  next.cp = calcCP(next);
  next.hp = Math.min(computeDerivedStats(next, 0).maxHp, next.hp + 30);
  return next;
}

export function sortSkillsByPowerDesc(skillsList: SkillDef[], skMap: Record<string, number>): SkillDef[] {
  return [...skillsList].sort((a, b) => {
    const aIsAttack = a.category === 'attack' ? 1 : 0;
    const bIsAttack = b.category === 'attack' ? 1 : 0;
    if (aIsAttack !== bIsAttack) return bIsAttack - aIsAttack;
    const aLv = Math.max(1, Number(skMap[a.id] || 1));
    const bLv = Math.max(1, Number(skMap[b.id] || 1));
    const aPow = a.baseMult * (1 + 0.045 * (aLv - 1));
    const bPow = b.baseMult * (1 + 0.045 * (bLv - 1));
    if (Math.abs(bPow - aPow) > 0.0001) return bPow - aPow;
    if (b.lv !== a.lv) return b.lv - a.lv;
    if (bLv !== aLv) return bLv - aLv;
    return b.tier - a.tier;
  });
}

export function applyRecommendedSkillBar(data: PlayerData): PlayerData {
  const skills = getClassSkills(data.classId);
  const owned = skills.filter((s) => s.category !== 'passive' && (data.sk[s.id] || 0) > 0);
  const ordered = sortSkillsByPowerDesc(owned, data.sk).slice(0, TOTAL_SKILL_SLOTS);
  const bar: (string | null)[] = new Array(TOTAL_SKILL_SLOTS).fill(null);
  ordered.forEach((sk, i) => {
    bar[i] = sk.id;
  });
  return {
    ...data,
    bar,
    auto: {
      ...data.auto,
      mask: normAutoMask(data.auto?.mask),
    },
  };
}

export function applyAdminPatchToPlayerData(data: PlayerData, patch: AdminPlayerPatch): PlayerData {
  const next: PlayerData = {
    ...data,
    stats: { ...data.stats },
    gear: { ...data.gear },
    ownedFash: [...(data.ownedFash || ['f0'])],
  };

  if (patch.goldSet !== undefined) next.gold = patch.goldSet;
  if (patch.goldDelta !== undefined) next.gold += patch.goldDelta;
  next.gold = Math.max(0, Math.min(1000000000, Math.floor(next.gold)));

  if (patch.stSet !== undefined) next.st = patch.stSet;
  if (patch.stDelta !== undefined) next.st += patch.stDelta;
  next.st = Math.max(0, Math.min(10000000, Math.floor(next.st)));

  const oldLv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(next.lv) || 1)));
  if (patch.lvSet !== undefined) next.lv = patch.lvSet;
  if (patch.lvDelta !== undefined) next.lv += patch.lvDelta;
  next.lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(next.lv)));
  if (next.lv > oldLv) {
    const gained = next.lv - oldLv;
    next.sp = Math.min(1000, Math.max(0, Math.floor(Number(next.sp) || 0)) + gained * SP_PER_LEVEL);
    next.statPts = Math.min(MAX_STAT_PTS, Math.max(0, Math.floor(Number(next.statPts) || 0)) + gained * STAT_PTS_PER_LEVEL);
  }

  if (patch.statPtsSet !== undefined) next.statPts = patch.statPtsSet;
  if (patch.statPtsDelta !== undefined) next.statPts += patch.statPtsDelta;
  next.statPts = Math.max(0, Math.min(MAX_STAT_PTS, Math.floor(next.statPts)));

  if (patch.pvpKillsSet !== undefined) next.pvpKills = patch.pvpKillsSet;
  if (patch.pvpKillsDelta !== undefined) next.pvpKills = (next.pvpKills || 0) + patch.pvpKillsDelta;
  next.pvpKills = Math.max(0, Math.min(1000000, Math.floor(Number(next.pvpKills) || 0)));

  if (patch.gearAllSet !== undefined) {
    const gLv = Math.max(0, Math.min(MAX_ENHANCE, Math.floor(patch.gearAllSet)));
    GEAR_PARTS.forEach((gp) => {
      next.gear[gp.key] = gLv;
    });
  }
  if (patch.gearSlot) {
    next.gear[patch.gearSlot.key] = Math.max(0, Math.min(MAX_ENHANCE, Math.floor(patch.gearSlot.level)));
  }

  if (patch.fashionId && FASHIONS.some((f) => f.id === patch.fashionId)) {
    if (!next.ownedFash.includes(patch.fashionId)) {
      next.ownedFash.push(patch.fashionId);
    }
    next.fashion = patch.fashionId;
  }

  if (patch.petLvSet !== undefined) {
    const clampedPetLv = Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(Number(patch.petLvSet) || 1)));
    const basePet = normPetData(next.pet);
    basePet.acquired = true;
    basePet.lv = clampedPetLv;
    if (clampedPetLv >= PET_MAX_LEVEL) {
      basePet.exp = 0;
    } else {
      basePet.exp = Math.min(basePet.exp, Math.max(1, petNeedExp(clampedPetLv) - 1));
    }
    next.pet = normPetData(basePet);
  }

  const maxHp = computeDerivedStats(next, 0).maxHp;
  next.hp = Math.min(maxHp, Math.max(next.hp > 0 ? next.hp : maxHp, Math.min(maxHp, next.hp)));
  next.cp = calcCP(next);
  next.clientTs = Date.now();
  return next;
}

