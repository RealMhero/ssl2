import type {
  ClassDef,
  ClassId,
  ClassTierInfo,
  ClassTierNumber,
  DungeonDef,
  FashionDef,
  GearPartDef,
  MapDef,
  PetClassTier,
  PetOptionStat,
  PotionTier,
  PotionTierDef,
  ServerConfig,
  SkillAnimKind,
  SkillBuffEffect,
  SkillCategory,
  SkillDef,
  SkillPassiveBonus,
} from './types.ts';

export const MAX_LEVEL = 120;
export const MOB_MAX_LEVEL = 135;
export const MAX_ENHANCE = 15;
export const MAX_SKILL_LEVEL = 10;
export const PET_MAX_LEVEL = 50;
export const PET_UNLOCK_PLAYER_LV = 10;
export const PET_REROLL_DIAMOND_COST = 100;
export const PET_SLOTS_PER_CLASS = 10;
export const PET_LV50_SPECIAL_SLOTS = 5;
export const PET_TOTAL_SLOTS = PET_SLOTS_PER_CLASS * 3 + PET_LV50_SPECIAL_SLOTS;

export const PET_OPTION_GROUP_RANGES: Record<'c1' | 'c2' | 'c3' | 'sp50', { start: number; count: number; reqLv: number; labelTh: string }> = {
  c1: { start: 0, count: 10, reqLv: 1, labelTh: 'คลาส 1 (10 ช่อง)' },
  c2: { start: 10, count: 10, reqLv: 10, labelTh: 'คลาส 2 (10 ช่อง)' },
  c3: { start: 20, count: 10, reqLv: 30, labelTh: 'คลาส 3 (10 ช่อง)' },
  sp50: { start: 30, count: 5, reqLv: 50, labelTh: 'โบนัสพิเศษ Lv.50 (5 ช่อง)' },
};

export interface PetOptionDef {
  stat: PetOptionStat;
  labelTh: string;
  shortTh: string;
  min: number;
  max: number;
  unit: '' | '%';
  icon: string;
}

export const PET_OPTION_DEFS: PetOptionDef[] = [
  { stat: 'atk', labelTh: 'โจมตี (ATK)', shortTh: 'ATK', min: 1, max: 100, unit: '', icon: '⚔️' },
  { stat: 'def', labelTh: 'ป้องกัน (DEF)', shortTh: 'DEF', min: 1, max: 100, unit: '', icon: '🛡️' },
  { stat: 'hp', labelTh: 'HP สูงสุด', shortTh: 'HP', min: 250, max: 1000, unit: '', icon: '❤️' },
  { stat: 'lifesteal', labelTh: 'ดูดเลือด', shortTh: 'ดูดเลือด', min: 1, max: 3, unit: '%', icon: '🩸' },
  { stat: 'eva', labelTh: 'หลบหลีก', shortTh: 'หลบหลีก', min: 1, max: 3, unit: '%', icon: '💨' },
  { stat: 'accuracy', labelTh: 'แม่นยำ', shortTh: 'แม่นยำ', min: 1, max: 3, unit: '%', icon: '🎯' },
  { stat: 'allStats', labelTh: 'All สเตตัส', shortTh: 'All Stats', min: 5, max: 10, unit: '', icon: '🌟' },
  { stat: 'crit', labelTh: 'โอกาสติดคริ', shortTh: 'คริเรท', min: 1, max: 3, unit: '%', icon: '💥' },
  { stat: 'critDmg', labelTh: 'ความแรงคริ', shortTh: 'แรงคริ', min: 1, max: 3, unit: '%', icon: '⚡' },
  { stat: 'cdr', labelTh: 'ลดคูลดาวน์ของสกิล', shortTh: 'ลดคูลดาวน์', min: 1, max: 3, unit: '%', icon: '⏱️' },
  { stat: 'dmgReduce', labelTh: 'ดูดซับดาเมจที่ได้รับ', shortTh: 'ซับดาเมจ', min: 1, max: 3, unit: '%', icon: '🔰' },
  { stat: 'armorPen', labelTh: 'โจมตีไม่สนเกราะ', shortTh: 'ทะลุเกราะ', min: 1, max: 3, unit: '%', icon: '🗡️' },
  { stat: 'penResist', labelTh: 'ป้องกันการโจมตีทะลุเกราะ', shortTh: 'กันทะลุเกราะ', min: 1, max: 3, unit: '%', icon: '🧱' },
  { stat: 'bossDmg', labelTh: 'โจมตีบอสแรงขึ้น', shortTh: 'ตีบอสแรง', min: 1, max: 3, unit: '%', icon: '👑' },
  { stat: 'mobDmg', labelTh: 'โจมตีมอนสเตอร์แรงขึ้น', shortTh: 'ตีมอนแรง', min: 1, max: 3, unit: '%', icon: '👾' },
  { stat: 'moveSpeed', labelTh: 'เพิ่มความเร็วในการวิ่ง', shortTh: 'วิ่งไว', min: 1, max: 3, unit: '%', icon: '🥾' },
];

export type PetOptionTier = 'normal' | 'mid' | 'max';

export function getPetOptionDef(stat: PetOptionStat): PetOptionDef {
  return PET_OPTION_DEFS.find((d) => d.stat === stat) || PET_OPTION_DEFS[0];
}

export function isPetSpecialSlot(slotIdx: number): boolean {
  return slotIdx >= PET_SLOTS_PER_CLASS * 3 && slotIdx < PET_TOTAL_SLOTS;
}

export function getPetOptionBounds(stat: PetOptionStat, isSpecial = false): { min: number; max: number } {
  const def = getPetOptionDef(stat);
  if (!isSpecial) return { min: def.min, max: def.max };
  if (def.unit === '%') {
    return { min: Math.max(def.min + 1, 2), max: def.max + 2 }; // Special Lv.50 bonus: 2% - 5%
  }
  return { min: def.min * 2, max: def.max * 2 }; // Special Lv.50 bonus: 2x flat range
}

export function getPetOptionTier(stat: PetOptionStat, value: number, isSpecial = false): PetOptionTier {
  const bounds = getPetOptionBounds(stat, isSpecial);
  const ratio = (value - bounds.min) / Math.max(1, bounds.max - bounds.min);
  if (ratio >= 0.75) return 'max';
  if (ratio >= 0.34) return 'mid';
  return 'normal';
}

export function getPetClassTier(petLv: number): PetClassTier {
  const safeLv = Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(Number(petLv) || 1)));
  if (safeLv >= 30) return 3;
  if (safeLv >= 10) return 2;
  return 1;
}

export function getPetUnlockedSlotCount(petLv: number): number {
  const safeLv = Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(Number(petLv) || 1)));
  if (safeLv >= PET_MAX_LEVEL) return PET_TOTAL_SLOTS; // 35 (10 + 10 + 10 + 5 special)
  if (safeLv >= 30) return PET_SLOTS_PER_CLASS * 3; // 30 (Class 1 + 2 + 3)
  if (safeLv >= 10) return PET_SLOTS_PER_CLASS * 2; // 20 (Class 1 + 2)
  return PET_SLOTS_PER_CLASS; // 10 (Class 1)
}

export function getPetClassTitleTh(tier: PetClassTier): string {
  if (tier === 3) return 'คลาส 3 · จักรพรรดิมังกรสวรรค์ (Lv.30+)';
  if (tier === 2) return 'คลาส 2 · มังกรเกราะผลึก (Lv.10+)';
  return 'คลาส 1 · มังกรน้อยคู่หู (Lv.1+)';
}

export function petNeedExp(petLv: number): number {
  const safeLv = Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(Number(petLv) || 1)));
  return Math.round(100 * Math.pow(1.4, safeLv - 1));
}
export const MAX_CHARACTER_SLOTS = 3;
export const SKILL_BAR_SIZE = 8;
export const SKILL_BAR_PAGES = 5;
export const TOTAL_SKILL_SLOTS = SKILL_BAR_SIZE * SKILL_BAR_PAGES;
export const SERVER_CAP = 50;
export const STALE_PLAYER_MS = 28000;
export const TOWN_MAP_INDEX = 0;
export const ARENA_MAP_INDEX = 14;
export const BOSS_RESPAWN_MS = 30 * 60 * 1000;
export const DUEL_COUNTDOWN_SEC = 5;
export const DUEL_DURATION_SEC = 180;
export const POTION_SHOP_PRICE = 300;
export const STONE_SHOP_PRICE = 500;
export const POTION_HEAL_AMOUNT = 2000;
export const POTION_COOLDOWN_SEC = 3;
export const POTION_TIERS: PotionTierDef[] = [
  { tier: 1, key: 't1', name: 'โพชั่นฟื้นพลัง Lv.1 (เล็ก)', shortName: 'Lv.1', heal: 500, price: 300, accentHex: '#fb7185' },
  { tier: 2, key: 't2', name: 'โพชั่นฟื้นพลัง Lv.2 (กลาง)', shortName: 'Lv.2', heal: 2000, price: 600, accentHex: '#f43f5e' },
  { tier: 3, key: 't3', name: 'โพชั่นฟื้นพลัง Lv.3 (ใหญ่)', shortName: 'Lv.3', heal: 5000, price: 1200, accentHex: '#e11d48' },
];
export function getPotionTierDef(tier: PotionTier | number): PotionTierDef {
  return POTION_TIERS.find((p) => p.tier === tier) || POTION_TIERS[0];
}
export const SP_PER_LEVEL = 3;
export const STAT_PTS_PER_LEVEL = 8;
export const MAX_STAT_PTS = 5000;
export const ADMIN_GOOGLE_EMAIL = 'aomhaha502022@gmail.com';

export const SERVER_DEFINITIONS: ServerConfig[] = [
  {
    id: 'SL-1',
    name: 'SL-1 · Safe Zone',
    subtitle: 'เซิร์ฟเวอร์ฟาร์มชิล ปลอดภัย ไม่มีการต่อสู้ระหว่างผู้เล่น เหมาะสำหรับมือใหม่และล่าบอสชิลๆ (เปิด PvP เฉพาะในลานประลอง)',
    mode: 'pve',
    badge: 'PvE ปลอดภัย 100%',
    pvpEnabled: false,
    expMult: 0.75,
    dropMult: 0.7,
    goldMult: 0.75,
    diamondMult: 0.7,
    capacity: SERVER_CAP,
    status: 'ONLINE',
    region: 'Asia-South',
  },
  {
    id: 'SL-2',
    name: 'SL-2 · PvP Hardcore',
    subtitle: 'เซิร์ฟเวอร์สงครามเต็มรูปแบบ เปิด PvP ทุกแผนที่ โบนัส EXP และโอกาสดรอปเพชรสูงกว่าปกติ',
    mode: 'pvp',
    badge: 'PvP + โบนัสฟาร์มสูง',
    pvpEnabled: true,
    expMult: 1.35,
    dropMult: 1.25,
    goldMult: 1.35,
    diamondMult: 1.25,
    capacity: SERVER_CAP,
    status: 'ONLINE',
    region: 'Asia-South',
  },
];

export const SKIN_TONES = [
  { id: 'fair', label: 'ผิวขาวสว่าง', hex: '#f0c4a0' },
  { id: 'warm', label: 'ผิวขาวเหลือง', hex: '#e0b08a' },
  { id: 'tan', label: 'ผิวสีแทน', hex: '#c58c63' },
  { id: 'dark', label: 'ผิวเข้มคม', hex: '#8d593c' },
];

export const HAIR_COLORS = [
  { id: 'obsidian', label: 'ดำนิล', hex: '#1c1b22' },
  { id: 'chestnut', label: 'น้ำตาลเข้ม', hex: '#4a2b1a' },
  { id: 'crimson', label: 'แดงเพลิง', hex: '#9e1f33' },
  { id: 'silver', label: 'เงินสว่าง', hex: '#cbd5e1' },
  { id: 'azure', label: 'ครามเอเธอร์', hex: '#2563eb' },
  { id: 'gold', label: 'ทองคำ', hex: '#d4a017' },
];

export const ACCENT_COLORS = [
  { id: 'royal', label: 'น้ำเงินราชัน', hex: '#2f55c4' },
  { id: 'crimson', label: 'แดงโลหิต', hex: '#b91c3b' },
  { id: 'arcane', label: 'ม่วงเอเธอร์', hex: '#6d28d9' },
  { id: 'emerald', label: 'เขียวมรกต', hex: '#0f766e' },
  { id: 'gold', label: 'ทองสุริยัน', hex: '#b45309' },
];

export const CLASSES: Record<ClassId, ClassDef> = {
  swordsman: {
    id: 'swordsman',
    nameTh: 'อัศวินดาบ',
    nameEn: 'Blade Knight',
    roleTh: 'นักรบระยะประชิด · สมดุล & อึดทน',
    weaponTh: 'ดาบยาวรูน & โล่อัศวิน (Longsword & Shield)',
    descriptionTh: 'แนวหน้าผู้แกร่งกล้า ถือดาบยาวคู่โล่อัศวิน ฟาดฟันคลื่นพลัง 3 จังหวะ มี HP และเกราะป้องกันสูง พร้อมสกิลกวาดล้างรอบตัว',
    primaryColor: 0x3b82f6,
    secondaryColor: 0xffd23a,
    colorHex: '#60a5fa',
    attackRange: 4.5,
    moveSpeedBonus: 0,
    baseStats: { str: 7, agi: 4, acc: 4 },
    scaling: {
      atkPerStr: 22,
      atkPerAgi: 10,
      atkPerAcc: 10,
      hpPerStr: 24,
      hpPerAgi: 10,
      hpPerAcc: 6,
      defPerStr: 22,
      defPerAgi: 10,
      defPerAcc: 6,
      dodgePerAgi: 20,
      hitPerAgi: 10,
      critPerAgi: 0.55,
      evaPerAgi: 0.45,
      cdrPerAcc: 0.012,
      skillDmgPerStrPct: 0.05,
      skillDmgPerAgiPct: 0.02,
      skillDmgPerAccPct: 0.2,
    },
    recommendedRatio: { str: 6, agi: 2, acc: 2 },
    recommendedTip: 'เน้น STR (ATK +22, HP +24, DEF +22/แต้ม) เสริม AGI/INT เพื่อหลบหลีก แม่นยำ และลดคูลดาวน์ (ได้ +8 แต้ม/Lv)',
    recommendedBar: ['arc', 'dash', 'gale', 'nova', 'stone', 's_sanctum', 's_tempest', 's_eternity'],
  },
  mage: {
    id: 'mage',
    nameTh: 'จอมเวทย์เอเธอร์',
    nameEn: 'Arcane Elementalist',
    roleTh: 'จอมเวทย์ระยะไกล · ระเบิดธาตุ & ลดคูลดาวน์',
    weaponTh: 'คทาคริสตัลดารา (Celestial Staff)',
    descriptionTh: 'ผู้ควบคุมมานาแห่งเอเธอร์ โจมตีปกติด้วยการยิงลูกแก้วเวทย์ติดตามเป้าหมายระยะไกล ร่ายคาถา 30 บทถล่มทั้งพื้นที่',
    primaryColor: 0xa855f7,
    secondaryColor: 0x38bdf8,
    colorHex: '#c084fc',
    attackRange: 11.5,
    moveSpeedBonus: 0.4,
    baseStats: { str: 3, agi: 4, acc: 8 },
    scaling: {
      atkPerStr: 10,
      atkPerAgi: 10,
      atkPerAcc: 22,
      hpPerStr: 18,
      hpPerAgi: 9,
      hpPerAcc: 14,
      defPerStr: 16,
      defPerAgi: 9,
      defPerAcc: 12,
      dodgePerAgi: 20,
      hitPerAgi: 10,
      critPerAgi: 0.55,
      evaPerAgi: 0.48,
      cdrPerAcc: 0.02,
      skillDmgPerStrPct: 0.05,
      skillDmgPerAgiPct: 0.02,
      skillDmgPerAccPct: 0.2,
    },
    recommendedRatio: { str: 2, agi: 2, acc: 6 },
    recommendedTip: 'เน้น INT (ATK +22, ดาเมจสกิล +0.2%, ลดคูลดาวน์ +0.02%/แต้ม) เสริม STR เพื่อความอึด (ได้ +8 แต้ม/Lv)',
    recommendedBar: ['m_arc', 'm_dash', 'm_gale', 'm_nova', 'm_stone', 'm_astral_prism', 'm_chronos', 'm_eternity'],
  },
  assassin: {
    id: 'assassin',
    nameTh: 'นักฆ่าเงา',
    nameEn: 'Shadow Assassin',
    roleTh: 'มือสังหารความเร็วสูง · คริติคอล & หลบหลีก',
    weaponTh: 'มีดคู่เงามรณะ (Twin Shadow Daggers)',
    descriptionTh: 'จอมลอบสังหารที่ว่องไวที่สุด โจมตี 2 ครั้งติดกันต่อ 1 คอมโบ เดินเร็วกว่าอาชีพอื่น พร้อมอัตราคริติคอลและหลบหลีกสูง',
    primaryColor: 0xf43f5e,
    secondaryColor: 0x34d399,
    colorHex: '#fb7185',
    attackRange: 4.1,
    moveSpeedBonus: 1.3,
    baseStats: { str: 4, agi: 8, acc: 3 },
    scaling: {
      atkPerStr: 11,
      atkPerAgi: 22,
      atkPerAcc: 10,
      hpPerStr: 18,
      hpPerAgi: 14,
      hpPerAcc: 6,
      defPerStr: 16,
      defPerAgi: 14,
      defPerAcc: 6,
      dodgePerAgi: 20,
      hitPerAgi: 10,
      critPerAgi: 0.72,
      evaPerAgi: 0.62,
      cdrPerAcc: 0.012,
      skillDmgPerStrPct: 0.05,
      skillDmgPerAgiPct: 0.02,
      skillDmgPerAccPct: 0.2,
    },
    recommendedRatio: { str: 2, agi: 6, acc: 2 },
    recommendedTip: 'เน้น AGI (ATK +22, คริเรท +0.72%, หลบ +20, แม่น +10/แต้ม) เสริม STR/INT (ได้ +8 แต้ม/Lv)',
    recommendedBar: ['a_arc', 'a_dash', 'a_gale', 'a_nova', 'a_stone', 'a_blood_lotus', 'a_phantom', 'a_eternity'],
  },
};

export const CLASS_TIERS: Record<ClassId, Record<ClassTierNumber, ClassTierInfo>> = {
  swordsman: {
    1: { tier: 1, titleTh: 'อัศวินดาบ', titleEn: 'Blade Knight', allStatBonus: 0, minLv: 1, badgeTh: 'คลาส 1' },
    2: { tier: 2, titleTh: 'อัศวินศิลาศักดิ์สิทธิ์', titleEn: 'Sacred Blade Paladin', allStatBonus: 100, minLv: 30, badgeTh: 'คลาส 2' },
    3: { tier: 3, titleTh: 'จักรพรรดิดาบนิรันดร์', titleEn: 'Eternal Sword Emperor', allStatBonus: 300, minLv: 80, badgeTh: 'คลาส 3' },
  },
  mage: {
    1: { tier: 1, titleTh: 'จอมเวทย์เอเธอร์', titleEn: 'Arcane Elementalist', allStatBonus: 0, minLv: 1, badgeTh: 'คลาส 1' },
    2: { tier: 2, titleTh: 'มหาจอมเวทย์ดารา', titleEn: 'Archmage of Stars', allStatBonus: 100, minLv: 30, badgeTh: 'คลาส 2' },
    3: { tier: 3, titleTh: 'เทพพยากรณ์จักรวาล', titleEn: 'Cosmic Arcane Sovereign', allStatBonus: 300, minLv: 80, badgeTh: 'คลาส 3' },
  },
  assassin: {
    1: { tier: 1, titleTh: 'นักฆ่าเงา', titleEn: 'Shadow Assassin', allStatBonus: 0, minLv: 1, badgeTh: 'คลาส 1' },
    2: { tier: 2, titleTh: 'มัจจุราชไร้เงา', titleEn: 'Phantom Reaper', allStatBonus: 100, minLv: 30, badgeTh: 'คลาส 2' },
    3: { tier: 3, titleTh: 'จ้าวมิติสุญญากาศ', titleEn: 'Void Sovereign Assassin', allStatBonus: 300, minLv: 80, badgeTh: 'คลาส 3' },
  },
};

export function getClassTierNumber(lv: number, unlockedClassTier?: ClassTierNumber | number): ClassTierNumber {
  const safeLv = Math.max(1, Math.floor(Number(lv) || 1));
  const lvTier: ClassTierNumber = safeLv >= 80 ? 3 : safeLv >= 30 ? 2 : 1;
  if (unlockedClassTier === undefined) return lvTier;
  const unlocked: ClassTierNumber = unlockedClassTier >= 3 ? 3 : unlockedClassTier >= 2 ? 2 : 1;
  return (Math.min(lvTier, unlocked) as ClassTierNumber);
}

export function getClassTierInfo(
  classId: ClassId | undefined,
  lv: number,
  unlockedClassTier?: ClassTierNumber | number
): ClassTierInfo {
  const cls: ClassId = classId === 'mage' || classId === 'assassin' ? classId : 'swordsman';
  const tierNum = getClassTierNumber(lv, unlockedClassTier);
  return CLASS_TIERS[cls][tierNum];
}

export const MAPS: MapDef[] = [
  { n: 'เมืองอันเดอร์กราว', isTown: true, lv: 1, recCp: 0, g: 0x262c3a, sky: 0x0e1424, mn: 'เขตปลอดภัย', mc: 0x5ce1ff, mh: 0, ma: 0, mx: 0, bn: '-', bc: 0x5ce1ff, bh: 0, ba: 0, bx: 0, p: [0, 0] },
  { n: 'ทุ่งหญ้าเริ่มต้น', lv: 1, recCp: 2500, g: 0x4ea335, sky: 0x7ec8ff, mn: 'สไลม์เขียว', mc: 0x4ce078, mh: 45, ma: 8, mx: 18, bn: 'ราชาสไลม์', bc: 0x17b855, bh: 1100, ba: 32, bx: 220, p: [10, 78] },
  { n: 'ป่าลึกต้องสาป', lv: 6, recCp: 8500, g: 0x275436, sky: 0x49738c, mn: 'หมาป่าเงา', mc: 0x9868f2, mh: 140, ma: 18, mx: 48, bn: 'จ่าฝูงเงามืด', bc: 0x5926b8, bh: 3200, ba: 68, bx: 580, p: [26, 52] },
  { n: 'ทะเลทรายเพลิง', lv: 12, recCp: 16500, g: 0xd4b266, sky: 0xffd896, mn: 'แมงป่องทราย', mc: 0xe08628, mh: 310, ma: 36, mx: 105, bn: 'ราชันแมงป่อง', bc: 0xd03528, bh: 7400, ba: 125, bx: 1200, p: [12, 28] },
  { n: 'ถ้ำน้ำแข็งนิรันดร์', lv: 19, recCp: 27000, g: 0xc8e4f2, sky: 0x8ec0ec, mn: 'โกเลมน้ำแข็ง', mc: 0x72e2ff, mh: 640, ma: 62, mx: 210, bn: 'ราชาน้ำแข็ง', bc: 0x2682de, bh: 15800, ba: 195, bx: 2400, p: [34, 14] },
  { n: 'ปราสาทลาวา', lv: 27, recCp: 42000, g: 0x2b2022, sky: 0x591b16, mn: 'ปีศาจลาวา', mc: 0xff581c, mh: 1220, ma: 98, mx: 380, bn: 'มังกรเพลิงโบราณ', bc: 0xff1c1c, bh: 32500, ba: 285, bx: 4800, p: [48, 38] },
  { n: 'หนองน้ำพิษ', lv: 36, recCp: 62000, g: 0x374920, sky: 0x7a8f49, mn: 'คางคกพิษ', mc: 0x9aff36, mh: 2150, ma: 140, mx: 620, bn: 'ราชันคางคกอสูร', bc: 0x58a200, bh: 56000, ba: 395, bx: 7800, p: [40, 72] },
  { n: 'ยอดเขาสายฟ้า', lv: 45, recCp: 85000, g: 0x667084, sky: 0x566c91, mn: 'วิญญาณพายุ', mc: 0x66baff, mh: 3500, ma: 192, mx: 950, bn: 'เทพอสนี', bc: 0xffe033, bh: 94000, ba: 525, bx: 12500, p: [58, 88] },
  { n: 'ป่าคริสตัลสวรรค์', lv: 54, recCp: 112000, g: 0x4a296e, sky: 0x6e46a8, mn: 'แมงมุมคริสตัล', mc: 0xff66de, mh: 5400, ma: 255, mx: 1380, bn: 'ราชินีคริสตัล', bc: 0xcf26ff, bh: 152000, ba: 685, bx: 18500, p: [70, 58] },
  { n: 'นครซากปรักหักพัง', lv: 64, recCp: 145000, g: 0x5c5852, sky: 0x4a6370, mn: 'อัศวินวิญญาณ', mc: 0x64ffd0, mh: 8200, ma: 330, mx: 1950, bn: 'จอมมรณะ', bc: 0x26ffa0, bh: 235000, ba: 875, bx: 27000, p: [84, 32] },
  { n: 'ขอบฟ้าเอเธอร์', lv: 74, recCp: 185000, g: 0x1b1234, sky: 0x241547, mn: 'ผีว่างเปล่า', mc: 0xb268ff, mh: 12400, ma: 430, mx: 2750, bn: 'ราชันแห่งความว่างเปล่า', bc: 0xff28ae, bh: 375000, ba: 1120, bx: 39000, p: [88, 76] },
  { n: 'สุสานมังกรบรรพกาล', lv: 82, recCp: 235000, g: 0x3b352c, sky: 0x2c221e, mn: 'ไวเวิร์นโครงกระดูก', mc: 0xe6d6b5, mh: 19500, ma: 550, mx: 3900, bn: 'ราชันมังกรกระดูก', bc: 0x5ce1ff, bh: 610000, ba: 1420, bx: 58000, p: [92, 54] },
  { n: 'วิหารสวรรค์ล่มสลาย', lv: 89, recCp: 290000, g: 0xc2b8a3, sky: 0x6b7aa1, mn: 'เทวทูตตกสวรรค์', mc: 0xffe066, mh: 31500, ma: 720, mx: 5600, bn: 'อัครทูตผู้ล่วงลับ', bc: 0xffb703, bh: 980000, ba: 1820, bx: 88000, p: [96, 36] },
  { n: 'ขุมนรกนิรันดร์กาล', lv: 96, recCp: 355000, g: 0x1c0b14, sky: 0x290714, mn: 'จอมอสูรโลหิต', mc: 0xff2a55, mh: 52000, ma: 980, mx: 8400, bn: 'จอมมารแห่งจุดจบ', bc: 0xff0044, bh: 1650000, ba: 2450, bx: 138000, p: [100, 18] },
  { n: 'ลานประลอง', isArena: true, lv: 1, recCp: 50000, g: 0x5c5346, sky: 0x2b1d2e, mn: 'สนามดวล PvP', mc: 0xff5a5f, mh: 0, ma: 0, mx: 0, bn: 'กลาดิเอเตอร์บรรพกาล', bc: 0xffb703, bh: 500000, ba: 650, bx: 45000, p: [50, 92] },
  { n: 'หุบเขามังกรโบราณ', lv: 108, recCp: 460000, g: 0x273545, sky: 0x13223b, mn: 'มังกรศิลาสวรรค์', mc: 0x38bdf8, mh: 88000, ma: 1350, mx: 12800, bn: 'จ้าวมังกรอสนีคราม', bc: 0x0ea5e9, bh: 2750000, ba: 3300, bx: 210000, p: [94, 12] },
  { n: 'บัลลังก์แห่งเทพนิรันดร์', lv: 124, recCp: 580000, g: 0x3e2d54, sky: 0x1e1133, mn: 'ผู้พิทักษ์ดาราสวรรค์', mc: 0xfbbf24, mh: 148000, ma: 1850, mx: 19500, bn: 'มหาเทพสุริยันจันทรา', bc: 0xf59e0b, bh: 4600000, ba: 4400, bx: 320000, p: [98, 6] },
];

export const DUNGEONS: DungeonDef[] = [
  {
    id: 'dg_z2',
    mapIdx: 2,
    name: 'ดันเจี้ยนป่าลึกต้องสาป',
    entryLv: 15,
    recCp: 24000,
    mobMinLv: 15,
    mobMaxLv: 30,
    waveCount: 5,
    waveTimeSec: 90,
    bossPrepSec: 30,
    bossTimeSec: 300,
    clearExp: 28000,
    clearGold: 25000,
    clearDiamonds: 15,
    ticketName: 'ใบดันเจี้ยน: ป่าลึกต้องสาป',
    ticketDiamondPrice: 5,
  },
  {
    id: 'dg_z4',
    mapIdx: 4,
    name: 'ดันเจี้ยนถ้ำน้ำแข็งนิรันดร์',
    entryLv: 30,
    recCp: 52000,
    mobMinLv: 30,
    mobMaxLv: 45,
    waveCount: 5,
    waveTimeSec: 90,
    bossPrepSec: 30,
    bossTimeSec: 300,
    clearExp: 95000,
    clearGold: 85000,
    clearDiamonds: 25,
    ticketName: 'ใบดันเจี้ยน: ถ้ำน้ำแข็งนิรันดร์',
    ticketDiamondPrice: 10,
  },
  {
    id: 'dg_z7',
    mapIdx: 7,
    name: 'ดันเจี้ยนยอดเขาสายฟ้า',
    entryLv: 45,
    recCp: 98000,
    mobMinLv: 45,
    mobMaxLv: 60,
    waveCount: 5,
    waveTimeSec: 90,
    bossPrepSec: 30,
    bossTimeSec: 300,
    clearExp: 240000,
    clearGold: 220000,
    clearDiamonds: 40,
    ticketName: 'ใบดันเจี้ยน: ยอดเขาสายฟ้า',
    ticketDiamondPrice: 16,
  },
  {
    id: 'dg_z9',
    mapIdx: 9,
    name: 'ดันเจี้ยนนครซากปรักหักพัง',
    entryLv: 50,
    recCp: 128000,
    mobMinLv: 50,
    mobMaxLv: 65,
    waveCount: 5,
    waveTimeSec: 90,
    bossPrepSec: 30,
    bossTimeSec: 300,
    clearExp: 360000,
    clearGold: 380000,
    clearDiamonds: 55,
    ticketName: 'ใบดันเจี้ยน: นครซากปรักหักพัง',
    ticketDiamondPrice: 22,
  },
  {
    id: 'dg_z10',
    mapIdx: 10,
    name: 'ดันเจี้ยนขอบฟ้าเอเธอร์',
    entryLv: 70,
    recCp: 205000,
    mobMinLv: 70,
    mobMaxLv: 85,
    waveCount: 5,
    waveTimeSec: 90,
    bossPrepSec: 30,
    bossTimeSec: 300,
    clearExp: 720000,
    clearGold: 850000,
    clearDiamonds: 80,
    ticketName: 'ใบดันเจี้ยน: ขอบฟ้าเอเธอร์',
    ticketDiamondPrice: 32,
  },
  {
    id: 'dg_z11',
    mapIdx: 11,
    name: 'ดันเจี้ยนสุสานมังกรบรรพกาล',
    entryLv: 80,
    recCp: 265000,
    mobMinLv: 80,
    mobMaxLv: 95,
    waveCount: 5,
    waveTimeSec: 90,
    bossPrepSec: 30,
    bossTimeSec: 300,
    clearExp: 1050000,
    clearGold: 1400000,
    clearDiamonds: 110,
    ticketName: 'ใบดันเจี้ยน: สุสานมังกรบรรพกาล',
    ticketDiamondPrice: 44,
  },
  {
    id: 'dg_z12',
    mapIdx: 12,
    name: 'ดันเจี้ยนวิหารสวรรค์ล่มสลาย',
    entryLv: 90,
    recCp: 340000,
    mobMinLv: 90,
    mobMaxLv: 100,
    waveCount: 5,
    waveTimeSec: 90,
    bossPrepSec: 30,
    bossTimeSec: 300,
    clearExp: 1500000,
    clearGold: 2200000,
    clearDiamonds: 150,
    ticketName: 'ใบดันเจี้ยน: วิหารสวรรค์ล่มสลาย',
    ticketDiamondPrice: 60,
  },
];

export function getDungeonByMapIdx(mapIdx: number): DungeonDef | undefined {
  return DUNGEONS.find((d) => d.mapIdx === mapIdx);
}

export function getMapRecommendedCp(mapIdx: number): number {
  const m = MAPS[mapIdx];
  if (!m || m.isTown) return 0;
  return m.recCp ?? Math.max(2000, Math.round(m.lv * 2600));
}

export function getCpReadinessInfo(playerCp: number, recCp: number): {
  status: 'ready' | 'caution' | 'danger';
  labelTh: string;
  badgeClass: string;
  textClass: string;
} {
  if (recCp <= 0 || playerCp >= recCp) {
    return {
      status: 'ready',
      labelTh: 'พร้อมลุย',
      badgeClass: 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200',
      textClass: 'text-emerald-300',
    };
  }
  if (playerCp >= recCp * 0.78) {
    return {
      status: 'caution',
      labelTh: 'ท้าทาย',
      badgeClass: 'border-amber-500/50 bg-amber-950/60 text-amber-200',
      textClass: 'text-amber-300',
    };
  }
  return {
    status: 'danger',
    labelTh: 'อันตรายสูง',
    badgeClass: 'border-rose-500/50 bg-rose-950/60 text-rose-200',
    textClass: 'text-rose-300',
  };
}

export const GEAR_PARTS: GearPartDef[] = [
  {
    key: 'weapon',
    name: 'อาวุธ',
    icon: '⚔️',
    imageUrl:
      'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjv5C1UuQCOVIo69_r6EWEq_4SIrGRww_xAvhm31Xkbyrpo98ml1ggltIWJCUSjTNOMb263-z4O1tbAGvnHD2tafVkeK2FqieMWMM6dst004MwEBzb1PLSSE4fwqOFZEWwJXCozzk8SzgdOvpLtKHX5PvDTD1l3xhqZ_7omCHtLYEd15aDJd9PrPwUYXQKy/s676/1000054469.png',
    baseAtk: 7,
    baseDef: 0,
    baseHp: 0,
    baseCrit: 0.5,
    baseEva: 0,
  },
  {
    key: 'helm',
    name: 'หัว',
    icon: '🪖',
    imageUrl:
      'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjk5t2m2wHC_xCgfYsAUrLV8TzqR7lkiIELekNHv9g5Tjsbpt7dZUe3ybAtkSRPTfrckMELGmznCmraRF0UkzFO_EOYn05p4QLWJ-h7douFwrYCG9TPRYAUIGX67OK_Oa6XsEadtEOh4h4oJ9UUiiHo2IfNrkbkbkX4obQVhmSOmTd6c_3QrzBYXXrmu2gy/s273/1000054460.png',
    baseAtk: 0,
    baseDef: 3,
    baseHp: 0,
    baseCrit: 0.7,
    baseEva: 0,
  },
  {
    key: 'armor',
    name: 'เกราะ',
    icon: '🛡️',
    imageUrl:
      'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgTjrYxqIMgbMTXMoxp4S5grCyOnNIdS0iw_vw7NGul9YL_HIT04sbPbz97mNoo74YOhPo0XTzaWiU_xLxuMW-tKIb5qq92yQMLKeSpD_DOOvqwmozIQ6kP4ivwUleeeF5HqjCNgUk5IZ9FwUuWnXaPKCjKY6yzZpNXmKvED59TbbA1-QACcBIWpWZIQ9X3/s282/1000054466.png',
    baseAtk: 0,
    baseDef: 12,
    baseHp: 20,
    baseCrit: 0,
    baseEva: 5,
  },
  {
    key: 'arms',
    name: 'แขน',
    icon: '🧤',
    imageUrl:
      'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhsss2t7_oTj64qiNb_fYNmUl25W2ALt2XOuyluUodfvVpJrQQFTOO8Ckj6zrjhLce8M-7EIaXKWQgFN19qfWtsPgK0UdUpFBNcIyfi66TevBgRMTMuctMDruX-BXKYHcgB2KXw539nQT4CJ-l_XIq1yAvzZmhMYGN7xpJemsnz2kGvuf9vFqiJN82l5O8t/s207/1000054456.png',
    baseAtk: 3,
    baseDef: 3,
    baseHp: 0,
    baseCrit: 0,
    baseEva: 0,
  },
  {
    key: 'legs',
    name: 'ขา',
    icon: '🥾',
    imageUrl:
      'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEheSTfFVPtq0pWTHPwQCDfC3ffTC14WjQfnw2_K7qsK0hDnbx0mqKWsE6h5LXDvJ67fq7sikrrKFz_I_Wce4RncgIv7WxnVZeX4fzQbeHsBQ0aIw2muDAn3lJj12tvmogGHV83rJGzY4wlo908X6iW-B7fuakBZrjUkslzJEAzuFBqBHXVsukugrtFGkrfS/s291/1000054464.png',
    baseAtk: 0,
    baseDef: 5,
    baseHp: 13,
    baseCrit: 0,
    baseEva: 9,
  },
  {
    key: 'ring',
    name: 'แหวน',
    icon: '💍',
    imageUrl:
      'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhXPiq4MZ1bxOSuT7Ipr5-xCQDK-iuc1nKuKXsRScNuG-IlIBPewwLYN5vage6K9oTmz9NNNrvaWi7LKghIpKsph0OOSr_8sd73K0cxy9-aFfExRkTVf4l9x31kRiRuQADas5Ac8FdTosAHwqgx8MDDVlVWjKjueGUSh_WpI6ZqOOVPmQF11cMv_q85tohd/s172/1000054458.png',
    baseAtk: 10,
    baseDef: 0,
    baseHp: 0,
    baseCrit: 0.7,
    baseEva: 0,
  },
  {
    key: 'necklace',
    name: 'สร้อย',
    icon: '📿',
    imageUrl:
      'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjfa9A47w9UrUQikWF3OfKT5-LEX_W9oGRlNvYw2Y3FpbcNujuCDVcrCyE407uzlhucxy6BYvx6grz1i7udxiB_dLQGmZMa9Ewmkys1-SlWxAKv_NvpSGiFitegR3xcTlSc148Ohv-0vAOU5KxQErtK5qr2-LWh2-bAJJu7S7PZIkwri9b2h_8ooICKqiuP/s305/1000054462.png',
    baseAtk: 13,
    baseDef: 0,
    baseHp: 0,
    baseCrit: 0.8,
    baseEva: 0,
  },
];

export const FASHIONS: FashionDef[] = [
  { id: 'f0', name: 'ชุดผู้กล้าเริ่มต้น', price: 0, stonePrice: 0, arm: 0x334b7a, cape: 0x8e2430, scarf: 0xa63442, helm: 0x1e2433, bonus: { str: 0, agi: 0, acc: 0 } },
  { id: 'f1', name: 'ชุดอัศวินโลหิต', price: 12000, stonePrice: 0, arm: 0x7c1d2c, cape: 0x360d14, scarf: 0xc7923a, helm: 0x241218, bonus: { str: 5, agi: 5, acc: 5 } },
  { id: 'f2', name: 'ชุดจอมดาบน้ำแข็ง', price: 38000, stonePrice: 0, arm: 0x2a5c8a, cape: 0x6f9cb8, scarf: 0xdbe4ee, helm: 0x17283b, bonus: { str: 10, agi: 10, acc: 10 } },
  { id: 'f3', name: 'ชุดเทพสายฟ้า', price: 85000, stonePrice: 0, arm: 0xb38a36, cape: 0x2b3668, scarf: 0xdfca8c, helm: 0x1e223d, bonus: { str: 15, agi: 15, acc: 15 } },
  { id: 'f4', name: 'ชุดราชันเอเธอร์', price: 180000, stonePrice: 0, arm: 0x5b306e, cape: 0x873b58, scarf: 0xd4b263, helm: 0x1e132b, bonus: { str: 20, agi: 20, acc: 20 } },
  { id: 'f5', name: 'ชุดจอมมารเพลิงนิรันดร์', price: 380000, stonePrice: 120, arm: 0x8f341b, cape: 0x2b1615, scarf: 0xc87032, helm: 0x1f1110, bonus: { str: 25, agi: 25, acc: 25 } },
  { id: 'f6', name: 'ชุดเทพวายุสวรรค์', price: 680000, stonePrice: 220, arm: 0x1e6b62, cape: 0x6aa396, scarf: 0xd4e2de, helm: 0x132622, bonus: { str: 30, agi: 30, acc: 30 } },
  { id: 'f7', name: 'ชุดมังกรทองคำบรรพกาล', price: 1150000, stonePrice: 360, arm: 0xb8862e, cape: 0x5c1414, scarf: 0xe6d8b8, helm: 0x2b1b0e, bonus: { str: 35, agi: 35, acc: 35 } },
  { id: 'f8', name: 'ชุดจักรพรรดิสุริยัน', price: 1900000, stonePrice: 550, arm: 0xb35d1e, cape: 0xc99c42, scarf: 0xe8e4dc, helm: 0x2e1a0c, bonus: { str: 40, agi: 40, acc: 40 } },
  { id: 'f9', name: 'ชุดเทพธิดาจันทรา', price: 3100000, stonePrice: 820, arm: 0x364378, cape: 0x9aa4c4, scarf: 0xaac7db, helm: 0x161b30, bonus: { str: 45, agi: 45, acc: 45 } },
  { id: 'f10', name: 'ชุดอสูรรัตติกาล', price: 5000000, stonePrice: 1200, arm: 0x5c1732, cape: 0x170d16, scarf: 0xa8384e, helm: 0x100a12, bonus: { str: 50, agi: 50, acc: 50 } },
  { id: 'f11', name: 'ชุดผู้พิทักษ์ดาราจักร', price: 8000000, stonePrice: 1800, arm: 0x1f5c85, cape: 0x4b427d, scarf: 0x9ab8cf, helm: 0x121c2e, bonus: { str: 55, agi: 55, acc: 55 } },
  { id: 'f12', name: 'ชุดจ้าวแห่งมิติเวลา', price: 12800000, stonePrice: 2600, arm: 0x197065, cape: 0x113630, scarf: 0xb8d4cd, helm: 0x10211e, bonus: { str: 60, agi: 60, acc: 60 } },
  { id: 'f13', name: 'ชุดมหาเทพแห่งจุดจบ', price: 20000000, stonePrice: 3800, arm: 0x752148, cape: 0x2d1e54, scarf: 0xcfb05b, helm: 0x190e21, bonus: { str: 70, agi: 70, acc: 70 } },
  { id: 'f14', name: 'ชุดนิรันดร์กาลไร้เทียมทาน', price: 32000000, stonePrice: 5500, arm: 0xc9b06b, cape: 0xe8e6e1, scarf: 0x9cc0c9, helm: 0x1b192b, bonus: { str: 100, agi: 100, acc: 100 } },
];

export interface ClassFashionTheme {
  name: string;
  arm: number;
  cape: number;
  scarf: number;
  helm: number;
  auraPrimary: number;
  auraSecondary: number;
}

export const CLASS_FASHION_THEMES: Record<ClassId, ClassFashionTheme[]> = {
  swordsman: [
    { name: 'เกราะอัศวินฝึกหัด', arm: 0x334b7a, cape: 0x8e2430, scarf: 0xa63442, helm: 0x1e2433, auraPrimary: 0x60a5fa, auraSecondary: 0xe0f2fe },
    { name: 'เกราะอัศวินโลหิต', arm: 0x7c1d2c, cape: 0x360d14, scarf: 0xc7923a, helm: 0x241218, auraPrimary: 0xff3355, auraSecondary: 0xff9a3c },
    { name: 'เกราะราชองครักษ์เหมันต์', arm: 0x2a5c8a, cape: 0x6f9cb8, scarf: 0xdbe4ee, helm: 0x17283b, auraPrimary: 0x5ce1ff, auraSecondary: 0xbff6ff },
    { name: 'เกราะอัศวินเทพอสนี', arm: 0xb38a36, cape: 0x2b3668, scarf: 0xdfca8c, helm: 0x1e223d, auraPrimary: 0xffd23a, auraSecondary: 0xfff2a0 },
    { name: 'เกราะเทมพลาร์เอเธอร์', arm: 0x5b306e, cape: 0x873b58, scarf: 0xd4b263, helm: 0x1e132b, auraPrimary: 0xff4dff, auraSecondary: 0x7ad7ff },
    { name: 'เกราะขุนศึกเพลิงนรก', arm: 0x8f341b, cape: 0x2b1615, scarf: 0xc87032, helm: 0x1f1110, auraPrimary: 0xff5722, auraSecondary: 0xffd54f },
    { name: 'เกราะพาราดินวายุสวรรค์', arm: 0x1e6b62, cape: 0x6aa396, scarf: 0xd4e2de, helm: 0x132622, auraPrimary: 0x1de9b6, auraSecondary: 0xe0f2f1 },
    { name: 'เกราะมังกรทองคำบรรพกาล', arm: 0xb8862e, cape: 0x5c1414, scarf: 0xe6d8b8, helm: 0x2b1b0e, auraPrimary: 0xffca28, auraSecondary: 0xff5252 },
    { name: 'เกราะจักรพรรดิสุริยัน', arm: 0xb35d1e, cape: 0xc99c42, scarf: 0xe8e4dc, helm: 0x2e1a0c, auraPrimary: 0xff9100, auraSecondary: 0xffffff },
    { name: 'เกราะอัศวินแสงจันทรา', arm: 0x364378, cape: 0x9aa4c4, scarf: 0xaac7db, helm: 0x161b30, auraPrimary: 0x80d8ff, auraSecondary: 0xe8eaf6 },
    { name: 'เกราะจอมราชันโลหิต', arm: 0x5c1732, cape: 0x170d16, scarf: 0xa8384e, helm: 0x100a12, auraPrimary: 0xff1744, auraSecondary: 0xd500f9 },
    { name: 'เกราะผู้พิทักษ์ดาราจักร', arm: 0x1f5c85, cape: 0x4b427d, scarf: 0x9ab8cf, helm: 0x121c2e, auraPrimary: 0x7c4dff, auraSecondary: 0x40c4ff },
    { name: 'เกราะพาลาดินกาลเวลา', arm: 0x197065, cape: 0x113630, scarf: 0xb8d4cd, helm: 0x10211e, auraPrimary: 0x00e5ff, auraSecondary: 0xa7ffeb },
    { name: 'เกราะมหาเทพพิพากษา', arm: 0x752148, cape: 0x2d1e54, scarf: 0xcfb05b, helm: 0x190e21, auraPrimary: 0xf50057, auraSecondary: 0xffd740 },
    { name: 'เกราะจักรพรรดินิรันดร์กาล', arm: 0xc9b06b, cape: 0xe8e6e1, scarf: 0x9cc0c9, helm: 0x1b192b, auraPrimary: 0xffe57f, auraSecondary: 0x00e5ff },
  ],
  mage: [
    { name: 'อาภรณ์ศิษย์เอเธอร์', arm: 0x2b3f73, cape: 0x1b274d, scarf: 0x67e8f9, helm: 0x172038, auraPrimary: 0x38bdf8, auraSecondary: 0xe0f2fe },
    { name: 'อาภรณ์นักเวทย์เพลิงชาด', arm: 0x6e1f3a, cape: 0x311022, scarf: 0xfb7185, helm: 0x240c18, auraPrimary: 0xf43f5e, auraSecondary: 0xfdba74 },
    { name: 'อาภรณ์ปราชญ์เหมันต์', arm: 0x1d4e78, cape: 0x3a6f9c, scarf: 0xe0f2fe, helm: 0x0f253b, auraPrimary: 0x38bdf8, auraSecondary: 0xbae6fd },
    { name: 'อาภรณ์ผู้ทออสนีเวทย์', arm: 0x312e81, cape: 0x1e1b4b, scarf: 0xfde047, helm: 0x17143b, auraPrimary: 0x818cf8, auraSecondary: 0xfef08a },
    { name: 'อาภรณ์โหราดาราเนบิวลา', arm: 0x581c87, cape: 0x3b0764, scarf: 0xe879f9, helm: 0x230a38, auraPrimary: 0xc084fc, auraSecondary: 0x67e8f9 },
    { name: 'อาภรณ์ฟีนิกซ์สุริยคราส', arm: 0x7c2d12, cape: 0x431407, scarf: 0xfbbf24, helm: 0x290c04, auraPrimary: 0xf97316, auraSecondary: 0xfef08a },
    { name: 'อาภรณ์พฤกษาวายุนิรันดร์', arm: 0x115e59, cape: 0x134e4a, scarf: 0x5eead4, helm: 0x0a2e2c, auraPrimary: 0x2dd4bf, auraSecondary: 0x99f6e4 },
    { name: 'อาภรณ์มหาโหราทองคำ', arm: 0x92400e, cape: 0x451a03, scarf: 0xfef08a, helm: 0x2b1203, auraPrimary: 0xfacc15, auraSecondary: 0xffffff },
    { name: 'อาภรณ์เปลวสุริยเทพ', arm: 0x9a3412, cape: 0xb45309, scarf: 0xfef9c3, helm: 0x331205, auraPrimary: 0xfb923c, auraSecondary: 0xfde047 },
    { name: 'อาภรณ์เทพีจันทราสีคราม', arm: 0x3730a3, cape: 0x6366f1, scarf: 0xe0e7ff, helm: 0x1e1b4b, auraPrimary: 0x60a5fa, auraSecondary: 0xe0e7ff },
    { name: 'อาภรณ์จอมเวทย์ห้วงอนธการ', arm: 0x4c1d95, cape: 0x1e1b4b, scarf: 0xf472b6, helm: 0x14082b, auraPrimary: 0xa855f7, auraSecondary: 0xf472b6 },
    { name: 'อาภรณ์ผู้พิทักษ์หมู่ดาว', arm: 0x1e3a8a, cape: 0x312e81, scarf: 0x7dd3fc, helm: 0x0f172a, auraPrimary: 0x38bdf8, auraSecondary: 0xc084fc },
    { name: 'อาภรณ์มหาปราชญ์กาลเวลา', arm: 0x0f766e, cape: 0x164e63, scarf: 0xa5f3fc, helm: 0x082f49, auraPrimary: 0x22d3ee, auraSecondary: 0xfde047 },
    { name: 'อาภรณ์เทวะพยากรณ์จักรวาล', arm: 0x6b21a8, cape: 0x311042, scarf: 0xfde047, helm: 0x1a0826, auraPrimary: 0xe879f9, auraSecondary: 0xfef08a },
    { name: 'อาภรณ์มหาเทพดารานิรันดร์', arm: 0x4338ca, cape: 0xf8fafc, scarf: 0x67e8f9, helm: 0x1e1b4b, auraPrimary: 0xe0e7ff, auraSecondary: 0x38bdf8 },
  ],
  assassin: [
    { name: 'ชุดนินจาเงาฝึกหัด', arm: 0x1f2430, cape: 0x141720, scarf: 0x9f1239, helm: 0x0f1219, auraPrimary: 0xf43f5e, auraSecondary: 0x94a3b8 },
    { name: 'ชุดนินจาโลหิตลับ', arm: 0x2b1524, cape: 0x160b14, scarf: 0xe11d48, helm: 0x12080f, auraPrimary: 0xe11d48, auraSecondary: 0x4c1d95 },
    { name: 'ชุดนินจาหมอกคราม', arm: 0x182138, cape: 0x0f1426, scarf: 0x6366f1, helm: 0x0c101d, auraPrimary: 0x818cf8, auraSecondary: 0x38bdf8 },
    { name: 'ชุดนินจาอสนีนิล', arm: 0x231b38, cape: 0x120d21, scarf: 0x7c3aed, helm: 0x0d0917, auraPrimary: 0x8b5cf6, auraSecondary: 0xfacc15 },
    { name: 'ชุดนินจาเงาม่วงเร้นลับ', arm: 0x241338, cape: 0x12091d, scarf: 0x6d28d9, helm: 0x0b0612, auraPrimary: 0x7c3aed, auraSecondary: 0x4c1d95 },
    { name: 'ชุดนินจามัจจุราชทมิฬ', arm: 0x1e0e2e, cape: 0x0e0617, scarf: 0x7e22ce, helm: 0x09040f, auraPrimary: 0x6b21a8, auraSecondary: 0xbe123c },
    { name: 'ชุดนินจาวายุอนธการ', arm: 0x17102b, cape: 0x0b0718, scarf: 0x5b21b6, helm: 0x080510, auraPrimary: 0x7e22ce, auraSecondary: 0x2dd4bf },
    { name: 'ชุดนินจามังกรรัตติกาล', arm: 0x1c0b2b, cape: 0x0a0412, scarf: 0x9333ea, helm: 0x08030e, auraPrimary: 0x9333ea, auraSecondary: 0x4c1d95 },
    { name: 'ชุดนินจาสุริยคราสทมิฬ', arm: 0x160926, cape: 0x090311, scarf: 0x7e22ce, helm: 0x07030c, auraPrimary: 0x7e22ce, auraSecondary: 0xc084fc },
    { name: 'ชุดนินจาเงาจันทรามืด', arm: 0x140822, cape: 0x080310, scarf: 0x8b5cf6, helm: 0x06020b, auraPrimary: 0x6d28d9, auraSecondary: 0xa855f7 },
    { name: 'ชุดนินจาอสูรดำนิล', arm: 0x11061e, cape: 0x07020e, scarf: 0x9333ea, helm: 0x050209, auraPrimary: 0x7e22ce, auraSecondary: 0x3b0764 },
    { name: 'ชุดนินจาดาราอนธการ', arm: 0x0f051c, cape: 0x06020c, scarf: 0xa855f7, helm: 0x040108, auraPrimary: 0x9333ea, auraSecondary: 0x581c87 },
    { name: 'ชุดนินจาข้ามมิติเงา', arm: 0x0d0418, cape: 0x05020a, scarf: 0x7e22ce, helm: 0x040107, auraPrimary: 0x6b21a8, auraSecondary: 0xc084fc },
    { name: 'ชุดจ้าวนินจาห้วงมรณะ', arm: 0x0a0314, cape: 0x040108, scarf: 0x9333ea, helm: 0x030106, auraPrimary: 0x7e22ce, auraSecondary: 0xe879f9 },
    { name: 'ชุดจักรพรรดินินจาเงาอนันต์', arm: 0x07020e, cape: 0x030106, scarf: 0xa855f7, helm: 0x020105, auraPrimary: 0x9333ea, auraSecondary: 0xd8b4fe },
  ],
};

export function getFashionForClass(
  fashionId: string | undefined,
  classId: ClassId = 'swordsman'
): FashionDef & { auraPrimary: number; auraSecondary: number } {
  const fIdx = Math.max(0, FASHIONS.findIndex((f) => f.id === fashionId));
  const base = FASHIONS[fIdx] || FASHIONS[0];
  const themeList = CLASS_FASHION_THEMES[classId] || CLASS_FASHION_THEMES.swordsman;
  const theme = themeList[fIdx] || themeList[0];
  return {
    ...base,
    name: theme.name,
    arm: theme.arm,
    cape: theme.cape,
    scarf: theme.scarf,
    helm: theme.helm,
    auraPrimary: theme.auraPrimary,
    auraSecondary: theme.auraSecondary,
  };
}

export const RATE = [100, 95, 90, 80, 70, 55, 40, 30, 20, 10, 8, 6, 4, 3, 2];
export const WC = [0xcccccc, 0x66aaff, 0x66aaff, 0x66ccff, 0xaa66ff, 0xaa66ff, 0xcc44ff, 0xffcc33, 0xffaa00, 0xff7700, 0xff2255, 0xff44cc, 0x5ce1ff, 0x39e88b, 0xff1e56, 0xffffff];
export const SKL_UNLOCK = [
  // Class 1 (Skills 1–10: Lv.1–29)
  1, 3, 5, 8, 11, 14, 17, 20, 24, 28,
  // Class 2 (Skills 11–17: Lv.30–79)
  30, 36, 42, 50, 58, 66, 74,
  // Class 3 (Skills 18–30: Lv.80–120)
  80, 84, 88, 92, 95, 98, 101, 104, 108, 112, 115, 118, 120,
];

type RawSkill = {
  id: string;
  n: string;
  i: string;
  iconKey?: string;
  category: SkillCategory;
  cd: number;
  c: number;
  t: string;
  anim: SkillAnimKind;
  dur: number;
  ds: string;
  baseMult?: number;
  range?: number;
  passiveBonus?: SkillPassiveBonus;
  buffEffect?: SkillBuffEffect;
};

function buildClassSkills(rawList: RawSkill[]): SkillDef[] {
  return rawList.map((s, idx) => {
    const unlockLv = SKL_UNLOCK[idx] ?? 120;
    const classTier: ClassTierNumber = unlockLv >= 80 ? 3 : unlockLv >= 30 ? 2 : 1;
    const defaultMult =
      s.category === 'passive'
        ? 0
        : s.category === 'buff'
        ? s.buffEffect?.aoeMult ?? 0.65
        : Number((1.22 + idx * 0.135).toFixed(2));
    return {
      ...s,
      iconKey: s.iconKey || s.id,
      classTier,
      tier: idx,
      lv: unlockLv,
      baseMult: s.baseMult ?? defaultMult,
      range: s.range ?? 8.5,
    };
  });
}

export const SKILLS_BY_CLASS: Record<ClassId, SkillDef[]> = {
  swordsman: buildClassSkills([
    // Class 1 (1–10: Lv.1–29)
    { id: 'arc', n: 'คลื่นดาบจันทรา', i: '🌙', category: 'attack', cd: 2.8, c: 0x66ffcc, t: 'arc', anim: 'slash', dur: 0.24, ds: 'ตวัดดาบยาวปล่อยคลื่นพลังงานรูปเสี้ยวจันทราตัดผ่านแนวหน้า', baseMult: 1.08, range: 9.5 },
    { id: 'dash', n: 'เอาโล่พุ่งชน', i: '🛡️', category: 'attack', cd: 4.2, c: 0x60a5fa, t: 'dash', anim: 'dash', dur: 0.24, ds: 'ยกโล่กระแทกพุ่งชนทะลวงแนวหน้า พร้อมปลดปล่อยคลื่นโล่ขยายพลังกระแทกศัตรู', baseMult: 1.18, range: 9.0 },
    { id: 'gale', n: 'คมมีดวายุหมุน', i: '🌪️', category: 'attack', cd: 3.8, c: 0x88f7d2, t: 'gale', anim: 'slash', dur: 0.25, ds: 'ปลดปล่อยเกลียวคลื่นลมคมดาบพุ่งเฉือนศัตรู', baseMult: 1.26, range: 8.5 },
    { id: 'nova', n: 'ปฐพีอัคคีปะทุ', i: '🔥', category: 'attack', cd: 5.5, c: 0xff7a1a, t: 'nova', anim: 'overhead', dur: 0.28, ds: 'ฟาดดาบลงพื้นจุดระเบิดเปลวเพลิงขยายตัวรอบตัว', baseMult: 1.38, range: 8.0 },
    { id: 'stone', n: 'เกราะศิลาพิทักษ์', i: '🪨', category: 'buff', cd: 12.0, c: 0xc9a96e, t: 'stone', anim: 'guard', dur: 0.26, ds: 'บัฟลดดาเมจที่ได้รับ 7.8% + ATK +5.4% (นาน 6.6–12 วิ) พร้อมผลักศัตรูรอบตัว', baseMult: 0.7, range: 6.5, buffEffect: { atkPct: 0.054, dmgReducePct: 0.078, baseDurSec: 6, durPerLv: 0.6, aoeMult: 0.7, toastText: '🪨 เกราะศิลาพิทักษ์ทำงาน!' } },
    { id: 'lance', n: 'ปาโล่กระแทกศึก', i: '🛡️', category: 'attack', cd: 6.0, c: 0x38bdf8, t: 'lance', anim: 'thrust', dur: 0.26, ds: 'ขว้างโล่อัศวินหมุนควงพุ่งทะลวงเป้าหมายเป็นเส้นตรง', baseMult: 1.48, range: 11.5 },
    { id: 'flurry', n: 'เพลงดาบ 6 จังหวะ', i: '🗡️', category: 'attack', cd: 8.0, c: 0xffffff, t: 'flurry', anim: 'flurry', dur: 0.32, ds: 'หมุนตัวฟาดฟันดาบยาวต่อเนื่อง 6 จังหวะอันรุนแรง', baseMult: 1.6, range: 6.5 },
    { id: 'bolt', n: 'สายฟ้าผ่าปฐพี', i: '⚡', category: 'attack', cd: 7.8, c: 0xaad4ff, t: 'bolt', anim: 'cast', dur: 0.3, ds: 'ชูดาบเรียกสายฟ้า 5 สายผ่าลงใส่กลุ่มศัตรู', baseMult: 1.68, range: 14.0 },
    { id: 's_ironwill', n: 'จิตวิญญาณนักรบเหล็ก', i: '🛡️', category: 'passive', cd: 0, c: 0x60a5fa, t: 'passive', anim: 'guard', dur: 0.2, ds: 'สกิลติดตัว: เพิ่ม Max HP +1.2% และ DEF +1.05% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { hpPctPerLv: 1.2, defPctPerLv: 1.05 } },
    { id: 'heal', n: 'แสงศักดิ์สิทธิ์ฟื้นกาย', i: '💚', category: 'buff', cd: 14.0, c: 0x66ff99, t: 'heal', anim: 'guard', dur: 0.26, ds: 'บัฟฟื้นฟู HP 7.5% (+1.2%/Lv) + ลดดาเมจ 6.6% + ATK +3.6% (นาน 6.6–12 วิ)', baseMult: 0.58, range: 6.5, buffEffect: { atkPct: 0.036, dmgReducePct: 0.066, healPctBase: 0.075, healPctPerLv: 0.012, baseDurSec: 6, durPerLv: 0.6, aoeMult: 0.58, toastText: '💚 แสงศักดิ์สิทธิ์ฟื้นฟูพลัง!' } },

    // Class 2 (11–17: Lv.30–79) — อัศวินศิลาศักดิ์สิทธิ์
    { id: 's_sanctum', n: 'คลื่นดาบแสงพิพากษา', i: '⚜️', category: 'attack', cd: 8.5, c: 0xfbbf24, t: 's_lv30', anim: 'radiance', dur: 0.34, ds: 'ท่าเปลี่ยนคลาส Lv.30: ฟาดดาบปลดปล่อยคลื่นเปลวแสงทองคำและไอหมอกศักดิ์สิทธิ์ซัดกวาดศัตรู', baseMult: 1.86, range: 11.5 },
    { id: 'tidal', n: 'โยนโล่พายุหมุนรอบตัว', i: '🛡️', category: 'attack', cd: 9.0, c: 0x38bdf8, t: 'tidal', anim: 'spin', dur: 0.32, ds: 'ขว้างโล่แสงหลายใบหมุนวนกระจายรอบตัว กวาดล้างศัตรูทุกทิศทาง', baseMult: 2.02, range: 9.5 },
    { id: 's_mastery', n: 'วิถีคมดาบอัศวิน', i: '⚔️', category: 'passive', cd: 0, c: 0xf59e0b, t: 'passive', anim: 'slash', dur: 0.2, ds: 'สกิลติดตัวคลาส 2: เพิ่ม ATK +1.05% และ Crit Rate +0.36% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { atkPctPerLv: 1.05, critRatePerLv: 0.36 } },
    { id: 'solar', n: 'กระโดดทุ่มโล่ทลายทัพ', i: '🛡️', category: 'attack', cd: 10.5, c: 0xfacc15, t: 'solar', anim: 'cataclysm', dur: 0.42, ds: 'กระโดดลอยตัวทุ่มโล่ลงพื้นอย่างรุนแรง สร้างตราโล่ยักษ์ขยายกว้างบนพื้นกระแทกศัตรูทั้งวง', baseMult: 2.18, range: 12.5 },
    { id: 'aegis', n: 'โล่ศักดิ์สิทธิ์แห่งราชัน', i: '🛡️', category: 'buff', cd: 18.0, c: 0xffe27a, t: 'aegis', anim: 'guard', dur: 0.26, ds: 'บัฟคลาส 2: เพิ่ม ATK +8.4% และลดความเสียหายที่ได้รับ 10.8% (นาน 8.8–16 วิ)', baseMult: 0.6, range: 6.5, buffEffect: { atkPct: 0.084, dmgReducePct: 0.108, baseDurSec: 8, durPerLv: 0.8, aoeMult: 0.6, toastText: '🛡️ โล่ศักดิ์สิทธิ์แห่งราชันทำงาน!' } },
    { id: 'sand', n: 'พายุทรายกลืนสมรภูมิ', i: '🏜️', category: 'attack', cd: 12.0, c: 0xffb74d, t: 'sand', anim: 'spin', dur: 0.32, ds: 'ปลุกพายุฝุ่นทรายและประกายเพลิงหมุนวนดูดกลืนศัตรูรอบตัว', baseMult: 2.3, range: 11.0 },
    { id: 's_valkyrie', n: 'ปีกแสงวาลคิรีพิชิตศึก', i: '🪽', category: 'attack', cd: 15.0, c: 0xffd166, t: 'valkyrie', anim: 'radiance', dur: 0.36, ds: 'กางปีกแสงวาลคิรีพุ่งฟันคลื่นกางเขนทองคำ 4 ทิศทาง', baseMult: 2.45, range: 14.5 },

    // Class 3 (18–30: Lv.80–120) — จักรพรรดิดาบนิรันดร์
    { id: 's_tempest', n: 'พายุดาบจักรพรรดิ', i: '🌀', category: 'attack', cd: 16.0, c: 0x38bdf8, t: 'tempest', anim: 'tempest', dur: 0.4, ds: 'ท่าปลุกพลังคลาส 3 (Lv.80): หมุนดาบยักษ์สร้างพายุคลื่นคมดาบสีฟ้ากวาดล้างศัตรู', baseMult: 2.62, range: 15.5 },
    { id: 's_emperor_aura', n: 'ปราณจักรพรรดินิรันดร์', i: '👑', category: 'passive', cd: 0, c: 0xfbbf24, t: 'passive', anim: 'guard', dur: 0.2, ds: 'สกิลติดตัวคลาส 3: เพิ่ม All Stats +3.6 และ Max HP +0.9% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { allStatsPerLv: 3.6, hpPctPerLv: 0.9 } },
    { id: 'rift', n: 'ฟันผ่าห้วงมิติ', i: '🌀', category: 'attack', cd: 14.5, c: 0x00e5ff, t: 'rift', anim: 'thrust', dur: 0.32, ds: 'ฟาดคมดาบฉีกรอยแยกมิติสีฟ้าครามปล่อยคลื่นกระแทกมหาศาล', baseMult: 2.74, range: 12.5 },
    { id: 's_war_banner', n: 'ธงชัยแห่งสงคราม', i: '🚩', category: 'buff', cd: 22.0, c: 0xf97316, t: 's_banner', anim: 'radiance', dur: 0.3, ds: 'บัฟคลาส 3: เพิ่ม ATK +10.8%, Crit +4.5%, ลดดาเมจ 8.4% (นาน 9.7–16 วิ)', baseMult: 0.72, range: 8.0, buffEffect: { atkPct: 0.108, critRate: 4.5, dmgReducePct: 0.084, baseDurSec: 9, durPerLv: 0.7, aoeMult: 0.72, toastText: '🚩 ธงชัยแห่งสงครามปักลงสมรภูมิ!' } },
    { id: 'volc', n: 'ปฐพีเดือดคำราม', i: '🌋', category: 'attack', cd: 16.5, c: 0xff3a1a, t: 'volc', anim: 'overhead', dur: 0.35, ds: 'ทุบดาบแยกแผ่นดินให้ลาวาปะทุเป็นคลื่นขยาย 3 ระลอก', baseMult: 2.86, range: 13.0 },
    { id: 'meteor', n: 'อุกกาบาตทำลายล้าง', i: '☄️', category: 'attack', cd: 17.0, c: 0xff5522, t: 'meteor', anim: 'overhead', dur: 0.3, ds: 'เรียกอุกกาบาตเพลิงขนาดยักษ์ตกกระแทกบดขยี้พื้นที่เป้าหมาย', baseMult: 2.98, range: 13.5 },
    { id: 's_bloodthirst', n: 'คมดาบดูดวิญญาณ', i: '🩸', category: 'passive', cd: 0, c: 0xe11d48, t: 'passive', anim: 'slash', dur: 0.2, ds: 'สกิลติดตัวคลาส 3: ดูดเลือดจากดาเมจ +0.24% และ Crit Dmg +1.2% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { lifestealPctPerLv: 0.24, critDmgPerLv: 0.012 } },
    { id: 'dragon', n: 'โยนโล่อสนีทองคำดึงกลับ', i: '⚡', category: 'attack', cd: 20.0, c: 0xfacc15, t: 'dragon', anim: 'radiance', dur: 0.45, ds: 'ขว้างโล่สายฟ้าสีทองพุ่งทะลวงไปข้างหน้าแล้วดึงกลับมาพร้อมพายุสายฟ้าสีทองอันตระการตา', baseMult: 3.12, range: 15.5 },
    { id: 'sword', n: 'ดาบสวรรค์ลงทัณฑ์', i: '🌌', category: 'attack', cd: 24.0, c: 0xffd0ff, t: 'sword', anim: 'overhead', dur: 0.35, ds: 'อัญเชิญดาบยักษ์แห่งฟากฟ้าผ่าลงล้างสมรภูมิ', baseMult: 3.28, range: 18.0 },
    { id: 's_immortal_body', n: 'กายาอมตะแห่งเทพสงคราม', i: '🔱', category: 'buff', cd: 26.0, c: 0x38bdf8, t: 's_immortal', anim: 'guard', dur: 0.3, ds: 'บัฟสูงสุดคลาส 3: ฟื้น HP 9% (+0.75%/Lv) + ATK +12% + ลดดาเมจ 12.6% (นาน 10.8–18 วิ)', baseMult: 0.78, range: 7.5, buffEffect: { atkPct: 0.12, dmgReducePct: 0.126, healPctBase: 0.09, healPctPerLv: 0.0075, baseDurSec: 10, durPerLv: 0.8, aoeMult: 0.78, toastText: '🔱 กายาอมตะแห่งเทพสงครามตื่นขึ้น!' } },
    { id: 's_imperium', n: 'บัลลังก์ดาบพิพากษา', i: '👑', category: 'attack', cd: 26.0, c: 0xffb703, t: 'imperium', anim: 'cataclysm', dur: 0.42, ds: 'ปลุกบัลลังก์ดาบทองคำ 6 เล่มปักลงจากฟ้าสั่นสะเทือนทั้งสนามรบ', baseMult: 3.44, range: 18.5 },
    { id: 's_transcend', n: 'ไร้เทียมทานเหนือกาลเวลา', i: '✨', category: 'passive', cd: 0, c: 0xffffff, t: 'passive', anim: 'radiance', dur: 0.2, ds: 'สกิลติดตัวขั้นสุด: ATK +1.2%, All Stats +6, ลดคูลดาวน์ +0.3% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { atkPctPerLv: 1.2, allStatsPerLv: 6, cdrPctPerLv: 0.3 } },
    { id: 's_eternity', n: 'ดาบนิรันดร์ตัดฟ้าดิน', i: '⚡', category: 'attack', cd: 30.0, c: 0xffffff, t: 'eternity', anim: 'cataclysm', dur: 0.45, ds: 'ท่าไม้ตาย Lv.120: รวมจิตวิญญาณดาบนิรันดร์ฟาดฟันทะลุฟ้าดินทำลายล้างทุกสรรพสิ่ง', baseMult: 3.65, range: 20.0 },
  ]),

  mage: buildClassSkills([
    // Class 1 (1–10: Lv.1–29)
    { id: 'm_arc', n: 'ศรเวทย์เอเธอร์', i: '🔮', category: 'attack', cd: 2.5, c: 0x38bdf8, t: 'arc', anim: 'cast', dur: 0.22, ds: 'ยิงคลื่นพลังงานเอเธอร์ติดตามทะลวงแนวหน้า', baseMult: 1.08, range: 13.0 },
    { id: 'm_dash', n: 'วาร์ปพริบตาระเบิดมานา', i: '✨', category: 'attack', cd: 4.0, c: 0xe0f2fe, t: 'dash', anim: 'dash', dur: 0.2, ds: 'เทเลพอร์ตพุ่งข้ามมิติทิ้งคลื่นระเบิดมานา', baseMult: 1.16, range: 11.0 },
    { id: 'm_gale', n: 'เกลียวคลื่นอาร์เคน', i: '🌀', category: 'attack', cd: 3.6, c: 0xa78bfa, t: 'gale', anim: 'cast', dur: 0.24, ds: 'ปล่อยกระแสลมอาร์เคนหมุนวนฉีกกระชากศัตรู', baseMult: 1.25, range: 12.0 },
    { id: 'm_nova', n: 'วงเวทย์อัคคีผลาญ', i: '🔥', category: 'attack', cd: 5.0, c: 0xff6b35, t: 'nova', anim: 'cast', dur: 0.26, ds: 'จุดระเบิดวงเวทย์เพลิงปะทุตรงตำแหน่งเป้าหมาย', baseMult: 1.38, range: 11.5 },
    { id: 'm_stone', n: 'บาเรียคริสตัลสะท้อน', i: '💎', category: 'buff', cd: 12.0, c: 0x67e8f9, t: 'stone', anim: 'guard', dur: 0.24, ds: 'บัฟม่านผลึกเอเธอร์ลดดาเมจ 6.6% + ATK เวทย์ +6% + ลดคูลดาวน์ 1.5% (นาน 6.6–12 วิ)', baseMult: 0.7, range: 8.5, buffEffect: { atkPct: 0.06, dmgReducePct: 0.066, cdrPct: 1.5, baseDurSec: 6, durPerLv: 0.6, aoeMult: 0.7, toastText: '💎 บาเรียคริสตัลสะท้อนทำงาน!' } },
    { id: 'm_frost', n: 'พายุหิมะเยือกแข็ง', i: '❄️', category: 'attack', cd: 6.5, c: 0xbae6fd, t: 'frost', anim: 'cast', dur: 0.27, ds: 'เรียกผลึกเหมันต์เยือกแข็งระเบิดความหนาวใส่ศัตรูเป็นวงกว้าง', baseMult: 1.48, range: 12.5 },
    { id: 'm_bolt', n: 'อสนีบาตพิพากษา', i: '⚡', category: 'attack', cd: 7.2, c: 0x7dd3fc, t: 'bolt', anim: 'cast', dur: 0.28, ds: 'อัญเชิญสายฟ้า 5 สายฟาดเป้าหมายระยะไกล', baseMult: 1.58, range: 16.0 },
    { id: 'm_flurry', n: 'ฝนดาวตกอาร์เคน', i: '❄️', category: 'attack', cd: 8.2, c: 0x38bdf8, t: 'flurry', anim: 'cast', dur: 0.3, ds: 'อัญเชิญผนึกดาวน้ำแข็งตกลงมาจากฟากฟ้า 6 ระลอกโจมตีพื้นที่เป้าหมาย', baseMult: 1.66, range: 13.5 },
    { id: 'm_manaflow', n: 'วงจรไหลเวียนมานา', i: '💠', category: 'passive', cd: 0, c: 0x38bdf8, t: 'passive', anim: 'cast', dur: 0.2, ds: 'สกิลติดตัว: เพิ่ม INT +3 และลดคูลดาวน์สกิล +0.36% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { accPerLv: 3, cdrPctPerLv: 0.36 } },
    { id: 'm_heal', n: 'มนตราฟื้นฟูชีวา', i: '💖', category: 'buff', cd: 14.0, c: 0x4ade80, t: 'heal', anim: 'guard', dur: 0.25, ds: 'บัฟอาบแสงมานาฟื้น HP 7.5% (+1.2%/Lv) + ATK +3.6% + ลดดาเมจ 5.4% + ลดคูลดาวน์ 1.8% (นาน 6.6–12 วิ)', baseMult: 0.58, range: 8.5, buffEffect: { atkPct: 0.036, dmgReducePct: 0.054, cdrPct: 1.8, healPctBase: 0.075, healPctPerLv: 0.012, baseDurSec: 6, durPerLv: 0.6, aoeMult: 0.58, toastText: '💖 มนตราฟื้นฟูชีวาทำงาน!' } },

    // Class 2 (11–17: Lv.30–79) — มหาจอมเวทย์ดารา
    { id: 'm_astral_prism', n: 'เนบิวลาแสงดาราปะทุ', i: '🌌', category: 'attack', cd: 8.0, c: 0xc084fc, t: 'm_lv30', anim: 'cast', dur: 0.34, ds: 'ท่าเปลี่ยนคลาส Lv.30: กางกลุ่มหมอกเนบิวลาดาราและพลาสม่าออโรร่าถล่มศัตรูอย่างงดงาม', baseMult: 1.88, range: 14.0 },
    { id: 'm_chain', n: 'พันธนาการโซ่วิญญาณ', i: '🕸️', category: 'attack', cd: 8.8, c: 0xc084fc, t: 'chain', anim: 'cast', dur: 0.27, ds: 'ยิงโซ่เวทย์อาร์เคนตรึงและฉีกกระชากพลังวิญญาณเป้าหมาย', baseMult: 2.04, range: 13.5 },
    { id: 'm_arcane_mind', n: 'ปัญญาแห่งมหาจอมเวทย์', i: '📖', category: 'passive', cd: 0, c: 0xa855f7, t: 'passive', anim: 'cast', dur: 0.2, ds: 'สกิลติดตัวคลาส 2: เพิ่ม ATK +1.14% และ Crit Rate +0.3% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { atkPctPerLv: 1.14, critRatePerLv: 0.3 } },
    { id: 'm_lunar', n: 'จันทราสีครามพิฆาต', i: '🌙', category: 'attack', cd: 10.0, c: 0xd8b4fe, t: 'lunar', anim: 'cast', dur: 0.3, ds: 'กางวงเวทย์จันทรา 3 ชั้นบดขยี้ศัตรูทั้งหมดในรัศมี', baseMult: 2.2, range: 13.5 },
    { id: 'm_aegis', n: 'ม่านพลังเทพดารา', i: '🔰', category: 'buff', cd: 18.0, c: 0xfde047, t: 'aegis', anim: 'guard', dur: 0.25, ds: 'บัฟคลาส 2: พลังเวทย์ +9.6% + ลดคูลดาวน์ 2.4% + ลดดาเมจ 9% (นาน 8.8–16 วิ)', baseMult: 0.6, range: 8.0, buffEffect: { atkPct: 0.096, dmgReducePct: 0.09, cdrPct: 2.4, baseDurSec: 8, durPerLv: 0.8, aoeMult: 0.6, toastText: '🔰 ม่านพลังเทพดาราทำงาน!' } },
    { id: 'm_sand', n: 'หุบเหวแรงโน้มถ่วง', i: '🕳️', category: 'attack', cd: 11.8, c: 0xa855f7, t: 'sand', anim: 'cast', dur: 0.32, ds: 'บิดเบือนแรงโน้มถ่วงสร้างพายุหมอกมืดและฝุ่นดาวดูดกลืนศัตรู', baseMult: 2.32, range: 14.0 },
    { id: 'm_singularity', n: 'เอกภพไร้ขอบเขต', i: '🪐', category: 'attack', cd: 14.5, c: 0xa855f7, t: 'valkyrie', anim: 'radiance', dur: 0.36, ds: 'อัญเชิญวงโคจรดาราจักรบีบอัดแรงโน้มถ่วงระเบิดพลังอาร์เคน', baseMult: 2.45, range: 16.5 },

    // Class 3 (18–30: Lv.80–120) — เทพพยากรณ์จักรวาล
    { id: 'm_chronos', n: 'วงเวทย์กาลเวลาสูญสลาย', i: '⏳', category: 'attack', cd: 15.5, c: 0x22d3ee, t: 'tempest', anim: 'tempest', dur: 0.4, ds: 'ท่าปลุกพลังคลาส 3 (Lv.80): เปิดวงเวทย์กาลเวลาหมุนวนฉีกกระชากมิติต่อเนื่อง', baseMult: 2.62, range: 17.5 },
    { id: 'm_cosmic_core', n: 'แก่นแท้ดาราจักร', i: '🌟', category: 'passive', cd: 0, c: 0x38bdf8, t: 'passive', anim: 'cast', dur: 0.2, ds: 'สกิลติดตัวคลาส 3: เพิ่ม All Stats +3.6 และ INT +4.2 ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { allStatsPerLv: 3.6, accPerLv: 4.2 } },
    { id: 'm_rift', n: 'ฉีกรอยแยกเอกภพ', i: '🌌', category: 'attack', cd: 14.0, c: 0x22d3ee, t: 'rift', anim: 'cast', dur: 0.32, ds: 'เปิดประตูมิติฉีกกระชากพื้นที่ด้านหน้าด้วยคลื่นเอเธอร์', baseMult: 2.75, range: 15.0 },
    { id: 'm_star_blessing', n: 'พรแห่งกลุ่มดาวนิรันดร์', i: '✨', category: 'buff', cd: 22.0, c: 0x818cf8, t: 'm_blessing', anim: 'radiance', dur: 0.3, ds: 'บัฟคลาส 3: ATK +11.4%, ลดคูลดาวน์ +3.6%, Crit +4.2%, ลดดาเมจ 6.6% (นาน 9.7–16 วิ)', baseMult: 0.72, range: 9.5, buffEffect: { atkPct: 0.114, cdrPct: 3.6, critRate: 4.2, dmgReducePct: 0.066, baseDurSec: 9, durPerLv: 0.7, aoeMult: 0.72, toastText: '✨ พรแห่งกลุ่มดาวนิรันดร์ส่องสว่าง!' } },
    { id: 'm_storm', n: 'มหาพายุสายฟ้าจักรวาล', i: '🌩️', category: 'attack', cd: 16.0, c: 0x818cf8, t: 'storm', anim: 'overhead', dur: 0.34, ds: 'เรียกสายฟ้าจักรวาล 10 ลูกผ่าลงกลางดงศัตรู', baseMult: 2.88, range: 18.0 },
    { id: 'm_meteor', n: 'ดาวหางเพลิงล้างโลก', i: '☄️', category: 'attack', cd: 16.5, c: 0xf97316, t: 'meteor', anim: 'overhead', dur: 0.3, ds: 'อัญเชิญดาวหางยักษ์กระแทกทำลายล้างจุดเป้าหมาย', baseMult: 3.0, range: 16.0 },
    { id: 'm_soul_siphon', n: 'ดูดกลืนพลังเวทย์นิรันดร์', i: '🔮', category: 'passive', cd: 0, c: 0xc084fc, t: 'passive', anim: 'cast', dur: 0.2, ds: 'สกิลติดตัวคลาส 3: ดูดเลือดเวทย์ +0.24% และ Crit Dmg +1.2% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { lifestealPctPerLv: 0.24, critDmgPerLv: 0.012 } },
    { id: 'm_dragon', n: 'อัญเชิญมังกรดาราจักร', i: '🐲', category: 'attack', cd: 19.5, c: 0xc084fc, t: 'dragon', anim: 'overhead', dur: 0.35, ds: 'อัญเชิญมังกรดาราวนพุ่งทำลายล้างทั้งแผนที่', baseMult: 3.14, range: 16.5 },
    { id: 'm_sword', n: 'มหาเวทย์พิพากษาสวรรค์', i: '🌟', category: 'attack', cd: 23.0, c: 0xfef08a, t: 'sword', anim: 'overhead', dur: 0.35, ds: 'ลำแสงพิพากษาขนาดมหึมาตกลงมาจากฟากฟ้า', baseMult: 3.3, range: 19.0 },
    { id: 'm_ether_avatar', n: 'ร่างอวตารเทพเอเธอร์', i: '👁️', category: 'buff', cd: 26.0, c: 0x22d3ee, t: 'm_avatar', anim: 'guard', dur: 0.3, ds: 'บัฟสูงสุดคลาส 3: ฟื้น HP 8.4% (+0.75%/Lv) + ATK +13.2% + ลดคูลดาวน์ +4.2% + ลดดาเมจ 10.8% (นาน 10.8–18 วิ)', baseMult: 0.78, range: 9.0, buffEffect: { atkPct: 0.132, dmgReducePct: 0.108, cdrPct: 4.2, healPctBase: 0.084, healPctPerLv: 0.0075, baseDurSec: 10, durPerLv: 0.8, aoeMult: 0.78, toastText: '👁️ ร่างอวตารเทพเอเธอร์จุติ!' } },
    { id: 'm_genesis', n: 'ปฐมบททลายสวรรค์', i: '🌠', category: 'attack', cd: 25.0, c: 0xfef08a, t: 'imperium', anim: 'cataclysm', dur: 0.42, ds: 'รวบรวมพลังดวงดาวทั้งจักรวาลปล่อยลำแสงปฐมบทถล่มทั้งสมรภูมิ', baseMult: 3.46, range: 20.0 },
    { id: 'm_omniscience', n: 'สัพพัญญูเหนือสรรพเวทย์', i: '🌀', category: 'passive', cd: 0, c: 0xe0e7ff, t: 'passive', anim: 'radiance', dur: 0.2, ds: 'สกิลติดตัวขั้นสุด: ATK +1.26%, All Stats +6, ลดคูลดาวน์ +0.36% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { atkPctPerLv: 1.26, allStatsPerLv: 6, cdrPctPerLv: 0.36 } },
    { id: 'm_eternity', n: 'มหาเวทย์นิรันดร์กาล', i: '✨', category: 'attack', cd: 29.0, c: 0xe0e7ff, t: 'eternity', anim: 'cataclysm', dur: 0.45, ds: 'ท่าไม้ตาย Lv.120: ปลุกคัมภีร์เอเธอร์สูงสุดอัญเชิญวงเวทย์นิรันดร์ถล่มทั้งสมรภูมิ', baseMult: 3.65, range: 21.0 },
  ]),

  assassin: buildClassSkills([
    // Class 1 (1–10: Lv.1–29)
    { id: 'a_arc', n: 'คมมีดเฉือนเงา', i: '🗡️', category: 'attack', cd: 2.3, c: 0xf43f5e, t: 'arc', anim: 'slash', dur: 0.18, ds: 'ตวัดมีดคู่ปล่อยคลื่นเงาสีเลือดฟันฉับไว', baseMult: 1.08, range: 7.5 },
    { id: 'a_dash', n: 'ก้าวพริบตาสังหาร', i: '⚡', category: 'attack', cd: 3.6, c: 0xfb7185, t: 'dash', anim: 'dash', dur: 0.16, ds: 'พุ่งทะลุร่างศัตรูด้วยความเร็วแสง', baseMult: 1.16, range: 9.5 },
    { id: 'a_gale', n: 'กงจักรวายุพิษ', i: '🌀', category: 'attack', cd: 3.4, c: 0x34d399, t: 'gale', anim: 'slash', dur: 0.2, ds: 'ขว้างกงจักรลมสังหารหมุนเฉือนศัตรู', baseMult: 1.24, range: 9.0 },
    { id: 'a_nova', n: 'ระเบิดควันมีดพิษ', i: '☠️', category: 'attack', cd: 4.8, c: 0x4ade80, t: 'nova', anim: 'spin', dur: 0.22, ds: 'ปาระเบิดพิษและมีดสั้นกระจายรอบทิศทาง', baseMult: 1.36, range: 7.5 },
    { id: 'a_stone', n: 'ม่านเงาลวงตา', i: '💨', category: 'buff', cd: 12.0, c: 0x94a3b8, t: 'stone', anim: 'guard', dur: 0.22, ds: 'บัฟหลบหลีก +3% + ลดดาเมจ 6% + ATK +5.4% (นาน 6.6–12 วิ)', baseMult: 0.7, range: 6.5, buffEffect: { atkPct: 0.054, evaRate: 3, dmgReducePct: 0.06, baseDurSec: 6, durPerLv: 0.6, aoeMult: 0.7, toastText: '💨 ม่านเงาลวงตาทำงาน!' } },
    { id: 'a_lance', n: 'แทงจุดตายทะลวงเกราะ', i: '🩸', category: 'attack', cd: 5.6, c: 0xe11d48, t: 'lance', anim: 'thrust', dur: 0.2, ds: 'พุ่งแทงด้วยมีดคู่เจาะเกราะศัตรูอย่างรุนแรง', baseMult: 1.46, range: 9.0 },
    { id: 'a_flurry', n: 'ระบำมีดคู่ 12 ทิศ', i: '⚔️', category: 'attack', cd: 7.5, c: 0xf43f5e, t: 'flurry', anim: 'flurry', dur: 0.28, ds: 'ร่ายรำฟันด้วยความเร็วสูง 6 จังหวะต่อเนื่อง', baseMult: 1.56, range: 7.0 },
    { id: 'a_bolt', n: 'มีดอสนีปลิดชีพ', i: '⚡', category: 'attack', cd: 7.2, c: 0x38bdf8, t: 'bolt', anim: 'cast', dur: 0.24, ds: 'วาร์ปปามีดอสนีลงจุดตาย 5 เป้าหมาย', baseMult: 1.66, range: 13.0 },
    { id: 'a_shadow_step', n: 'สัญชาตญาณนักล่า', i: '🥷', category: 'passive', cd: 0, c: 0x34d399, t: 'passive', anim: 'dash', dur: 0.2, ds: 'สกิลติดตัว: เพิ่ม Crit Rate +0.45% และ Evade +0.36% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { critRatePerLv: 0.45, evaRatePerLv: 0.36 } },
    { id: 'a_heal', n: 'จิตสงบเร่งชีพจร', i: '💚', category: 'buff', cd: 14.0, c: 0x34d399, t: 'heal', anim: 'guard', dur: 0.22, ds: 'บัฟฟื้น HP 7.2% (+1.2%/Lv) + ATK +3.6% + หลบหลีก +1.8% + ลดดาเมจ 5.4% (นาน 6.6–12 วิ)', baseMult: 0.58, range: 6.5, buffEffect: { atkPct: 0.036, dmgReducePct: 0.054, evaRate: 1.8, healPctBase: 0.072, healPctPerLv: 0.012, baseDurSec: 6, durPerLv: 0.6, aoeMult: 0.58, toastText: '💚 จิตสงบเร่งชีพจรทำงาน!' } },

    // Class 2 (11–17: Lv.30–79) — มัจจุราชไร้เงา
    { id: 'a_blood_lotus', n: 'บงกชโลหิตกลืนเงา', i: '🪷', category: 'attack', cd: 7.8, c: 0xf43f5e, t: 'a_lv30', anim: 'radiance', dur: 0.3, ds: 'ท่าเปลี่ยนคลาส Lv.30: พุ่งฟันระเบิดกลีบหมอกโลหิตและควันเงาสังหารทั่วบริเวณ', baseMult: 1.86, range: 10.5 },
    { id: 'a_tidal', n: 'พายุมีดคลั่งมรณะ', i: '🌪️', category: 'attack', cd: 8.2, c: 0x2dd4bf, t: 'tidal', anim: 'spin', dur: 0.26, ds: 'หมุนควงมีดคู่สร้างกระแสลมมรกตบาดลึก', baseMult: 2.02, range: 9.0 },
    { id: 'a_lethal_edge', n: 'คมมีดปลิดชีพขั้นสุด', i: '🩸', category: 'passive', cd: 0, c: 0xf43f5e, t: 'passive', anim: 'slash', dur: 0.2, ds: 'สกิลติดตัวคลาส 2: เพิ่ม ATK +1.05% และ Crit Dmg +1.35% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { atkPctPerLv: 1.05, critDmgPerLv: 0.0135 } },
    { id: 'a_lunar', n: 'จันทร์เสี้ยวโลหิต', i: '🩸', category: 'attack', cd: 9.8, c: 0xfb7185, t: 'lunar', anim: 'spin', dur: 0.26, ds: 'วงแหวนมีดโลหิต 3 ชั้นหมุนเชือดเฉือนศัตรู', baseMult: 2.18, range: 10.0 },
    { id: 'a_aegis', n: 'กายาเงาอมตะ', i: '🥷', category: 'buff', cd: 18.0, c: 0xfde047, t: 'aegis', anim: 'guard', dur: 0.22, ds: 'บัฟคลาส 2: ATK +9% + หลบหลีก +3% + คริ +2.4% + ลดดาเมจ 8.4% (นาน 8.8–16 วิ)', baseMult: 0.6, range: 6.5, buffEffect: { atkPct: 0.09, dmgReducePct: 0.084, evaRate: 3, critRate: 2.4, baseDurSec: 8, durPerLv: 0.8, aoeMult: 0.6, toastText: '🥷 กายาเงาอมตะทำงาน!' } },
    { id: 'a_sand', n: 'พายุหมอกทรายลอบสังหาร', i: '🏜️', category: 'attack', cd: 11.5, c: 0xf59e0b, t: 'sand', anim: 'spin', dur: 0.28, ds: 'พายุหมอกทรายอำพรางกายพร้อมดูดกลืนและเชือดเฉือนศัตรู', baseMult: 2.3, range: 10.5 },
    { id: 'a_eclipse', n: 'จันทรุปราคาสีเลือด', i: '🌘', category: 'attack', cd: 14.0, c: 0xf43f5e, t: 'valkyrie', anim: 'radiance', dur: 0.34, ds: 'กระโดดไขว้มีดสร้างคราสสีเลือดตัดผ่านศัตรูทั่วรัศมีในพริบตา', baseMult: 2.45, range: 14.0 },

    // Class 3 (18–30: Lv.80–120) — จ้าวมิติสุญญากาศ
    { id: 'a_phantom', n: 'เงาอสูรพันคมมีด', i: '👥', category: 'attack', cd: 15.0, c: 0x34d399, t: 'tempest', anim: 'tempest', dur: 0.38, ds: 'ท่าปลุกพลังคลาส 3 (Lv.80): แยกร่างเงาพายุหมุนฟันมีดมรกตไร้ปรานีรอบสนาม', baseMult: 2.6, range: 15.0 },
    { id: 'a_void_reflex', n: 'ประสาทสัมผัสไร้เงา', i: '👁️', category: 'passive', cd: 0, c: 0x34d399, t: 'passive', anim: 'dash', dur: 0.2, ds: 'สกิลติดตัวคลาส 3: เพิ่ม All Stats +3.6 และความเร็วเคลื่อนที่ +0.45% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { allStatsPerLv: 3.6, moveSpeedPctPerLv: 0.45 } },
    { id: 'a_rift', n: 'ตัดเส้นมิติสุญญากาศ', i: '🌀', category: 'attack', cd: 13.5, c: 0x22d3ee, t: 'rift', anim: 'thrust', dur: 0.28, ds: 'ตวัดมีดผ่ามิติเกิดแรงระเบิดสุญญากาศตัดทะลวง', baseMult: 2.74, range: 12.0 },
    { id: 'a_crimson_frenzy', n: 'คลั่งโลหิตไร้ปรานี', i: '🔥', category: 'buff', cd: 22.0, c: 0xf43f5e, t: 'a_frenzy', anim: 'radiance', dur: 0.26, ds: 'บัฟคลาส 3: ATK +11.4%, Crit +5.4%, Crit Dmg +9%, ลดดาเมจ 6% (นาน 9.7–16 วิ)', baseMult: 0.72, range: 7.5, buffEffect: { atkPct: 0.114, critRate: 5.4, critDmg: 0.09, dmgReducePct: 0.06, baseDurSec: 9, durPerLv: 0.7, aoeMult: 0.72, toastText: '🔥 คลั่งโลหิตไร้ปรานีทำงาน!' } },
    { id: 'a_storm', n: 'แยกร่างเงาอสนี', i: '🌩️', category: 'attack', cd: 15.5, c: 0xc084fc, t: 'storm', anim: 'cast', dur: 0.3, ds: 'แยกร่างเงาอสนีฟาดฟัน 10 ครั้งทั่วสนามรบ', baseMult: 2.86, range: 15.0 },
    { id: 'a_volc', n: 'โลหิตปะทุล้างสนาม', i: '🌋', category: 'attack', cd: 16.0, c: 0xe11d48, t: 'volc', anim: 'overhead', dur: 0.3, ds: 'คลื่นมีดโลหิตระเบิดขยาย 3 ระลอกอย่างบ้าคลั่ง', baseMult: 2.98, range: 12.5 },
    { id: 'a_soul_harvest', n: 'เก็บเกี่ยววิญญาณมรณะ', i: '💀', category: 'passive', cd: 0, c: 0xe11d48, t: 'passive', anim: 'slash', dur: 0.2, ds: 'สกิลติดตัวคลาส 3: ดูดเลือด +0.3% และ Crit Rate +0.36% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { lifestealPctPerLv: 0.3, critRatePerLv: 0.36 } },
    { id: 'a_dragon', n: 'มังกรเงากลืนวิญญาณ', i: '🐉', category: 'attack', cd: 19.0, c: 0xbe123c, t: 'dragon', anim: 'spin', dur: 0.32, ds: 'ปลดปล่อยมังกรเงาทมิฬพุ่งทะลวงรอบทิศ', baseMult: 3.12, range: 13.5 },
    { id: 'a_sword', n: 'พิพากษารัตติกาล', i: '🌑', category: 'attack', cd: 22.5, c: 0xf43f5e, t: 'sword', anim: 'overhead', dur: 0.32, ds: 'คมมีดแห่งรัตติกาลขนาดมหึมาตกลงปิดฉากศัตรู', baseMult: 3.28, range: 17.0 },
    { id: 'a_void_shroud', n: 'ผ้าคลุมสุญญากาศนิรันดร์', i: '🕶️', category: 'buff', cd: 26.0, c: 0xa855f7, t: 'a_shroud', anim: 'guard', dur: 0.26, ds: 'บัฟสูงสุดคลาส 3: ฟื้น HP 8.4% (+0.75%/Lv) + หลบหลีก +4.8% + Crit Dmg +7.5% + ATK +12% + ลดดาเมจ 10.8% (นาน 10.8–18 วิ)', baseMult: 0.78, range: 7.5, buffEffect: { atkPct: 0.12, evaRate: 4.8, critDmg: 0.075, dmgReducePct: 0.108, healPctBase: 0.084, healPctPerLv: 0.0075, baseDurSec: 10, durPerLv: 0.8, aoeMult: 0.78, toastText: '🕶️ ผ้าคลุมสุญญากาศนิรันดร์ทำงาน!' } },
    { id: 'a_oblivion', n: 'สุญญากาศปลิดวิญญาณ', i: '🕳️', category: 'attack', cd: 24.5, c: 0xe11d48, t: 'imperium', anim: 'cataclysm', dur: 0.4, ds: 'ฟันตัดเส้นมิติ 6 ทิศทางปิดผนึกและระเบิดความมืดดับสิ้นศัตรู', baseMult: 3.44, range: 17.5 },
    { id: 'a_nightmare', n: 'จ้าวแห่งฝันร้ายไร้ตัวตน', i: '🌑', category: 'passive', cd: 0, c: 0xf43f5e, t: 'passive', anim: 'radiance', dur: 0.2, ds: 'สกิลติดตัวขั้นสุด: ATK +1.2%, All Stats +6, Crit Dmg +1.5% ต่อเลเวล', baseMult: 0, range: 0, passiveBonus: { atkPctPerLv: 1.2, allStatsPerLv: 6, critDmgPerLv: 0.015 } },
    { id: 'a_eternity', n: 'เงาสังหารนิรันดร์กาล', i: '🗡️', category: 'attack', cd: 28.5, c: 0xf43f5e, t: 'eternity', anim: 'cataclysm', dur: 0.42, ds: 'ท่าไม้ตาย Lv.120: ผสานเงาแห่งห้วงมิติพุ่งตัดเส้นชีพจรศัตรูทั่วสนามรบในชั่วพริบตา', baseMult: 3.65, range: 19.0 },
  ]),
};
