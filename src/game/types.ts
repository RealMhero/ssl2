export type ClassId = 'swordsman' | 'mage' | 'assassin';

export type ServerId = 'SL-1' | 'SL-2';

export type SkillAnimKind =
  | 'slash'
  | 'thrust'
  | 'spin'
  | 'flurry'
  | 'guard'
  | 'dash'
  | 'cast'
  | 'overhead'
  | 'radiance'
  | 'tempest'
  | 'cataclysm';

export interface CharacterAppearance {
  skinTone: string;
  hairColor: string;
  hairStyle: number; // 0, 1, 2
  accentColor: string;
}

export interface ClassDef {
  id: ClassId;
  nameTh: string;
  nameEn: string;
  roleTh: string;
  weaponTh: string;
  descriptionTh: string;
  primaryColor: number;
  secondaryColor: number;
  colorHex: string;
  attackRange: number;
  moveSpeedBonus: number;
  baseStats: { str: number; agi: number; acc: number };
  scaling: {
    atkPerStr: number;
    atkPerAgi: number;
    atkPerAcc: number;
    hpPerStr: number;
    hpPerAgi: number;
    hpPerAcc: number;
    defPerStr: number;
    defPerAgi: number;
    defPerAcc: number;
    dodgePerAgi: number;
    hitPerAgi: number;
    critPerAgi: number;
    evaPerAgi: number;
    cdrPerAcc: number;
    skillDmgPerStrPct: number;
    skillDmgPerAgiPct: number;
    skillDmgPerAccPct: number;
  };
  recommendedRatio: { str: number; agi: number; acc: number };
  recommendedTip: string;
  recommendedBar: string[];
}

export type ClassTierNumber = 1 | 2 | 3;

export interface ClassTierInfo {
  tier: ClassTierNumber;
  titleTh: string;
  titleEn: string;
  allStatBonus: number;
  minLv: number;
  badgeTh: string;
}

export type SkillCategory = 'attack' | 'buff' | 'passive';

export interface SkillPassiveBonus {
  atkPctPerLv?: number;
  defPctPerLv?: number;
  hpPctPerLv?: number;
  critRatePerLv?: number;
  critDmgPerLv?: number;
  evaRatePerLv?: number;
  cdrPctPerLv?: number;
  allStatsPerLv?: number;
  accPerLv?: number;
  moveSpeedPctPerLv?: number;
  lifestealPctPerLv?: number;
}

export interface SkillBuffEffect {
  atkPct?: number;
  dmgReducePct?: number;
  critRate?: number;
  critDmg?: number;
  evaRate?: number;
  cdrPct?: number;
  healPctBase?: number;
  healPctPerLv?: number;
  baseDurSec?: number;
  durPerLv?: number;
  aoeMult?: number;
  toastText?: string;
}

export interface ActiveBuffHudItem {
  skillId: string;
  name: string;
  remainingSec: number;
  totalSec: number;
}

export interface SkillDef {
  id: string;
  n: string;
  i: string;
  iconKey: string;
  category: SkillCategory;
  classTier: ClassTierNumber;
  lv: number;
  cd: number;
  c: number;
  t: string; // VFX key
  anim: SkillAnimKind;
  dur: number;
  ds: string;
  tier: number;
  baseMult: number;
  range: number;
  passiveBonus?: SkillPassiveBonus;
  buffEffect?: SkillBuffEffect;
}

export interface MapDef {
  n: string;
  isTown?: boolean;
  isArena?: boolean;
  lv: number;
  recCp?: number;
  g: number;
  sky: number;
  mn: string;
  mc: number;
  mh: number;
  ma: number;
  mx: number;
  bn: string;
  bc: number;
  bh: number;
  ba: number;
  bx: number;
  p: [number, number];
}

export type TownNpcKind = 'upgrade' | 'shop' | 'mentor';

export type PetOptionStat =
  | 'atk'
  | 'def'
  | 'hp'
  | 'lifesteal'
  | 'eva'
  | 'accuracy'
  | 'allStats'
  | 'crit'
  | 'critDmg'
  | 'cdr'
  | 'dmgReduce'
  | 'armorPen'
  | 'penResist'
  | 'bossDmg'
  | 'mobDmg'
  | 'moveSpeed';

export type PetClassTier = 1 | 2 | 3;

export type PetOptionGroup = 'c1' | 'c2' | 'c3' | 'sp50' | 'all';

export interface PetOptionSlot {
  stat: PetOptionStat;
  value: number;
  locked?: boolean;
}

export interface PetData {
  acquired: boolean;
  lv: number;
  exp: number;
  freeRollsLeft: number;
  options: PetOptionSlot[];
}

export interface TownNpcInfo {
  id: string;
  kind: TownNpcKind;
  name: string;
  title: string;
  x: number;
  z: number;
}

export interface DungeonDef {
  id: string;
  mapIdx: number;
  name: string;
  entryLv: number;
  recCp: number;
  mobMinLv: number;
  mobMaxLv: number;
  waveCount: number;
  waveTimeSec: number;
  bossPrepSec: number;
  bossTimeSec: number;
  clearExp: number;
  clearGold: number;
  clearDiamonds: number;
  ticketName: string;
  ticketDiamondPrice: number;
}

export type DungeonPhase = 'countdown' | 'wave' | 'boss_countdown' | 'boss' | 'cleared' | 'failed';

export interface DungeonHudState {
  active: boolean;
  mapIdx: number;
  name: string;
  entryLv: number;
  recCp?: number;
  phase: DungeonPhase;
  wave: number;
  totalWaves: number;
  mobsRemaining: number;
  mobsTotal: number;
  timeRemainingSec: number;
  totalPhaseSec: number;
  bossName: string;
  bossLv: number;
  diamondsEarned: number;
  goldEarned: number;
  expEarned: number;
  summaryReason?: string;
}

export interface DungeonPromptInfo {
  dungeonId: string;
  mapIdx: number;
  name: string;
  entryLv: number;
  recCp: number;
  mobMinLv: number;
  mobMaxLv: number;
  clearExp: number;
  clearGold: number;
  clearDiamonds: number;
  bossName: string;
  ticketName: string;
  ticketDiamondPrice: number;
}

export type GearSlotKey = 'weapon' | 'armor' | 'helm' | 'arms' | 'legs' | 'ring' | 'necklace';

export interface GearPartDef {
  key: GearSlotKey;
  name: string;
  icon: string;
  imageUrl?: string;
  baseAtk: number;
  baseDef: number;
  baseHp: number;
  baseCrit: number;
  baseEva: number;
}

export interface FashionDef {
  id: string;
  name: string;
  price: number;
  stonePrice?: number;
  arm: number;
  cape: number;
  scarf: number;
  helm: number;
  bonus: { str: number; agi: number; acc: number };
}

export interface AutoConfig {
  range: number;
  mode: 'mobs' | 'players' | 'all';
  mask: string;
  potOn: number;
  potPct: number;
}

export interface QuestProgress {
  k: number;
  b: number;
}

export type PotionTier = 1 | 2 | 3;

export interface PotionTiers {
  t1: number;
  t2: number;
  t3: number;
}

export interface PotionTierDef {
  tier: PotionTier;
  key: 't1' | 't2' | 't3';
  name: string;
  shortName: string;
  heal: number;
  price: number;
  accentHex: string;
}

export interface RemotePlayerSelectInfo {
  uid: string;
  name: string;
  lv: number;
  cp: number;
  classId: ClassId;
  hp: number;
  maxHp: number;
  mapIdx: number;
  serverId: ServerId;
}

export interface TradeOfferSide {
  uid: string;
  name: string;
  gold: number;
  st: number;
  locked: boolean;
  confirmed: boolean;
}

export interface TradeSessionState {
  id: string;
  serverId: ServerId;
  me: TradeOfferSide;
  partner: TradeOfferSide;
  status: 'open' | 'completed' | 'cancelled';
}

export interface TradeIncomingInvite {
  fromUid: string;
  fromName: string;
  lv: number;
  classId: ClassId;
  expiresAt: number;
}

export interface DuelParticipantState {
  uid: string;
  name: string;
  lv: number;
  cp: number;
  classId: ClassId;
  hp: number;
  maxHp: number;
}

export interface DuelSessionState {
  id: string;
  serverId: ServerId;
  mapIdx: number;
  phase: 'countdown' | 'active' | 'ended';
  countdownEndsAt: number;
  endsAt: number;
  serverNow: number;
  p1: DuelParticipantState;
  p2: DuelParticipantState;
  winnerUid?: string | null;
  reason?: string;
}

export interface DuelIncomingInvite {
  fromUid: string;
  fromName: string;
  lv: number;
  cp: number;
  classId: ClassId;
  mapIdx: number;
  expiresAt: number;
}

export interface PlayerData {
  slotIndex: number;
  username: string;
  classId: ClassId;
  appearance: CharacterAppearance;
  lv: number;
  xp: number;
  hp: number;
  gold: number;
  st: number;
  map: number;
  visitedMaps?: number[];
  clr: number[];
  qs: QuestProgress[];
  sk: Record<string, number>;
  bar: (string | null)[];
  sp: number;
  pot: number;
  potTiers?: PotionTiers;
  selectedPotTier?: PotionTier;
  statPts: number;
  stats: { str: number; agi: number; acc: number };
  gear: Record<GearSlotKey, number>;
  ownedFash: string[];
  fashion: string;
  cp: number;
  auto: AutoConfig;
  pos: { x: number; z: number };
  pvpKills?: number;
  dungeonTickets?: Record<string, number>;
  unlockedClassTier?: ClassTierNumber;
  pet?: PetData;
  settings?: { sfx: number; zoom: number; envFx?: boolean; sfxVol?: number; bgmVol?: number };
  clientTs?: number;
  updatedAt?: number;
}

export interface AccountSlotsDoc {
  activeSlot: number;
  slots: (PlayerData | null)[];
}

export interface LeaderboardEntry {
  uid: string;
  entryKey?: string;
  slotIndex?: number;
  user: string;
  lv: number;
  cp: number;
  gold?: number;
  st?: number;
  pvpKills?: number;
  server: ServerId;
  classId?: ClassId;
}

export interface OnlinePlayerSummary {
  uid: string;
  name: string;
  lv: number;
  map: string;
  classId?: ClassId;
  cp?: number;
  mapIdx?: number;
}

export interface ServerConfig {
  id: ServerId;
  name: string;
  subtitle: string;
  mode: 'pve' | 'pvp';
  badge: string;
  pvpEnabled: boolean;
  expMult: number;
  dropMult: number;
  goldMult?: number;
  diamondMult?: number;
  petExpMult?: number;
  capacity: number;
  status: 'ONLINE' | 'MAINTENANCE';
  region: string;
}

export interface ServerSnapshot extends ServerConfig {
  onlineCount: number;
  players: OnlinePlayerSummary[];
  source?: 'firebase' | 'realtime' | 'hybrid';
}

export interface ServerMultipliers {
  expMult: number;
  goldMult: number;
  diamondMult: number;
  petExpMult?: number;
  mode?: 'permanent' | 'duration' | 'window';
  startsAt?: number | null;
  endsAt?: number | null;
  baseExpMult?: number;
  baseGoldMult?: number;
  baseDiamondMult?: number;
  basePetExpMult?: number;
  scheduledExpMult?: number | null;
  scheduledGoldMult?: number | null;
  scheduledDiamondMult?: number | null;
  scheduledPetExpMult?: number | null;
  updatedAt?: number;
}

export type RuntimeServerConfigMap = Record<ServerId, ServerMultipliers>;

export interface AdminAnnouncement {
  id: string;
  message: string;
  createdAt: number;
  expiresAt: number;
}

export interface BossSpawnOrder {
  id: string;
  serverId: ServerId;
  mapIdx: number;
  mapName: string;
  bossName: string;
  customRewards?: {
    exp?: number;
    gold?: number;
    st?: number;
    pot?: number;
  };
  spawnedAt: number;
}

export interface AdminBanRecord {
  key: string;
  uid?: string;
  username?: string;
  reason: string;
  bannedAt: number;
}

export interface AdminPlayerPatch {
  id: string;
  targetUid?: string;
  targetName?: string;
  slotIndex?: number;
  goldDelta?: number;
  goldSet?: number;
  stDelta?: number;
  stSet?: number;
  lvSet?: number;
  lvDelta?: number;
  statPtsDelta?: number;
  statPtsSet?: number;
  gearAllSet?: number;
  gearSlot?: { key: keyof PlayerData['gear']; level: number };
  fashionId?: string;
  pvpKillsSet?: number;
  pvpKillsDelta?: number;
  petLvSet?: number;
  note?: string;
  createdAt: number;
}

export interface AdminPlayerSnapshot {
  key: string;
  uid: string;
  slotIndex: number;
  username: string;
  classId: ClassId;
  lv: number;
  cp: number;
  gold: number;
  st: number;
  pvpKills?: number;
  petLv?: number;
  statPts: number;
  gear: Record<GearSlotKey, number>;
  fashion: string;
  ownedFash: string[];
  serverId: ServerId;
  mapIdx: number;
  online: boolean;
  banned: boolean;
  updatedAt: number;
}

export interface AdminAuditEntry {
  id: string;
  ts: number;
  action: string;
  summary: string;
  ip: string;
}

export interface WorldRuntimeState {
  multipliers: RuntimeServerConfigMap;
  announcement: AdminAnnouncement | null;
  bossSpawns: BossSpawnOrder[];
  resetEpoch?: number;
}

