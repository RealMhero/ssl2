import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  audioInit,
  getBgmVolume,
  getSfxVolume,
  isSfxEnabled,
  setBgmVolume,
  setSfxEnabled,
  setSfxVolume,
  sfx,
  skillSfx,
  startAmbience,
  startDungeonMusic,
  stopAmbience,
} from './audio';
import {
  animateCharacterRig,
  CharacterRig,
  createCharacterRig,
  rebuildRigFashionAura,
} from './characterModel';
import {
  ARENA_MAP_INDEX,
  DUNGEONS,
  GEAR_PARTS,
  getClassTierInfo,
  getPetClassTier,
  getPetClassTitleTh,
  getPetUnlockedSlotCount,
  getDungeonByMapIdx,
  getMapRecommendedCp,
  getPotionTierDef,
  MAPS,
  MAX_LEVEL,
  MAX_STAT_PTS,
  MOB_MAX_LEVEL,
  PET_MAX_LEVEL,
  PET_OPTION_GROUP_RANGES,
  PET_UNLOCK_PLAYER_LV,
  petNeedExp,
  POTION_COOLDOWN_SEC,
  SKILL_BAR_SIZE,
  SKILL_BAR_PAGES,
  TOTAL_SKILL_SLOTS,
  SP_PER_LEVEL,
  STALE_PLAYER_MS,
  STAT_PTS_PER_LEVEL,
  TOWN_MAP_INDEX,
} from './constants';
import { removeFirestoreOnlinePlayer, upsertFirestoreOnlinePlayer } from '../lib/firebase';
import { ackPlayerPatchesApi, refreshCachedAuthToken, saveCharacterSlotKeepalive } from './api';
import { saveCharacterSlot, sNow, syncLeaderboardEntry } from './firebase';
import { animateMonsterRig, createMonsterMesh, makeGroundTextures, type MonsterAnimRig } from './monsters';
import { animatePetDragonRig, buildPetDragonRig, type PetDragonRig } from './petModel';
import {
  type ActiveBuffSnapshot,
  applyAdminPatchToPlayerData,
  BOSS_HP_MULT,
  calcCP,
  computeDerivedStats,
  getBossRewardMult,
  getClassDef,
  getClassSkills,
  getEvadeMaxCd,
  getMobLevelTierInfo,
  getPetRerollDiamondCost,
  MOB_HP_MULT,
  needExp,
  normalizeVisitedMaps,
  normPetData,
  normPotTiers,
  normSelectedPotTier,
  questGoal,
  questRewardMult,
  questStoneReward,
  rollPetOptions,
  sanitizePlayerState,
  sanitizeUsername,
  skillCdOf,
  skillDmgMultOf,
} from './stats';
import {
  ActiveBuffHudItem,
  AdminAnnouncement,
  BossSpawnOrder,
  ClassId,
  DuelIncomingInvite,
  DuelSessionState,
  DungeonDef,
  DungeonHudState,
  DungeonPhase,
  DungeonPromptInfo,
  PetOptionGroup,
  PlayerData,
  PotionTier,
  RemotePlayerSelectInfo,
  ServerId,
  ServerMultipliers,
  SkillAnimKind,
  SkillDef,
  TownNpcInfo,
  TownNpcKind,
  TradeIncomingInvite,
  TradeSessionState,
} from './types';
import {
  ARENA_BRAZIER_COLLIDERS,
  ARENA_MAX_RADIUS,
  buildArenaEnvironment,
  buildBiomeEnvironment,
  getBiomeShoreColor,
} from './biomeBuilder';
import { buildUndergroundTown, UndergroundTownController } from './townBuilder';
import { addm, VfxManager } from './vfx';
import {
  worldSocket,
  type WsBossStatusPayload,
  type WsDropPayload,
  type WsFxPayload,
  type WsMobStatePayload,
  type WsPlayerPayload,
  type WsPvpHitPayload,
  type WsTradeCompleteResult,
} from './worldSocket';

const MOB_RESPAWN_MS = 10000;
const MOB_RESPAWN_JITTER = 3000;
const ELITE_RESPAWN_MS = 16000;
const ELITE_RESPAWN_JITTER = 4000;
const BOSS_RESPAWN_MS = 30 * 60 * 1000;
const SPAWN_SAFE_RADIUS = 2.0;
const SPAWN_RETRY_MS = 600;
const SPAWN_RETRY_MAX = 1;
const SPAWN_GRACE_SEC = 1.4;
const DUNGEON_BARRIER_RADIUS = 52;

const MAPH = [0, 0.95, 1.1, 1.35, 0.95, 1.2, 0.75, 1.25, 1.15, 0.9, 1.15, 1.25, 1.05, 1.3, 0, 1.35, 1.4];
const MAPSPD = [1, 0.8, 1.35, 1.1, 0.75, 1, 0.85, 1.25, 1.2, 1, 1.15, 1.2, 1.25, 1.3, 1, 1.25, 1.3];
const PON: [number, number, number][] = [
  [22, -16, 10],
  [-64, 48, 18],
];
const SUNC = [0xc2d5ff, 0xfff4e0, 0xa8c4ff, 0xffd9a0, 0xdcefff, 0xff9a60, 0xd5e890, 0xcfdcff, 0xe0b8ff, 0xbfe8ff, 0xb8a0ff, 0xf4d8a8, 0xfff3c4, 0xff5a7a, 0xffb366, 0xffdf9a, 0xffefd0];
const STARS = [0.45, 0, 0.35, 0, 0, 0, 0, 0, 0.6, 0.5, 1, 0.4, 0.25, 0.95, 0.25, 0.45, 0.75];

function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const _projVec = new THREE.Vector3();
const _scratchA = new THREE.Vector3();
const _camLookPos = new THREE.Vector3();

let _mobHaloGeo: THREE.RingGeometry | null = null;
let _mobDiamondGeo: THREE.OctahedronGeometry | null = null;
let _dropOctaGeo: THREE.OctahedronGeometry | null = null;
const _sharedAddmMap = new Map<string, THREE.MeshBasicMaterial>();
const _sharedDropMatMap = new Map<number, THREE.MeshStandardMaterial>();

function getMobHaloGeo() {
  if (!_mobHaloGeo) {
    _mobHaloGeo = new THREE.RingGeometry(1.15, 1.55, 32);
    _mobHaloGeo.userData.__sharedResource = true;
  }
  return _mobHaloGeo;
}

function getMobDiamondGeo() {
  if (!_mobDiamondGeo) {
    _mobDiamondGeo = new THREE.OctahedronGeometry(0.42, 1);
    _mobDiamondGeo.userData.__sharedResource = true;
  }
  return _mobDiamondGeo;
}

function getDropOctaGeo() {
  if (!_dropOctaGeo) {
    _dropOctaGeo = new THREE.OctahedronGeometry(0.45, 1);
    _dropOctaGeo.userData.__sharedResource = true;
  }
  return _dropOctaGeo;
}

function getSharedAddm(c: number, opacity = 1) {
  const key = `${c}:${opacity.toFixed(2)}`;
  let mat = _sharedAddmMap.get(key);
  if (!mat) {
    mat = addm(c);
    mat.opacity = opacity;
    mat.userData.__sharedResource = true;
    _sharedAddmMap.set(key, mat);
  }
  return mat;
}

function getSharedDropMat(c: number) {
  let mat = _sharedDropMatMap.get(c);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color: c,
      emissive: c,
      emissiveIntensity: 1.3,
      roughness: 0.22,
      metalness: 0.4,
    });
    mat.userData.__sharedResource = true;
    _sharedDropMatMap.set(c, mat);
  }
  return mat;
}

function disposeSceneBranch(root: THREE.Object3D | null | undefined) {
  if (!root) return;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
    if (mesh.geometry && !mesh.geometry.userData?.__sharedResource) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => {
          if (m && !m.userData?.__sharedResource) m.dispose();
        });
      } else if (!mesh.material.userData?.__sharedResource) {
        mesh.material.dispose();
      }
    }
  });
}

function finiteNum(val: unknown, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export interface TargetHudInfo {
  name: string;
  lv: number;
  hp: number;
  maxHp: number;
  isBoss: boolean;
  isElite: boolean;
  isPvp: boolean;
  locked?: boolean;
}

export interface GatePromptInfo {
  mapIdx: number;
  mapName: string;
  lv: number;
  recCp: number;
  icon: string;
  visited: boolean;
}

export interface WarpTransitionInfo {
  phase: 'start' | 'arrive' | 'end';
  mapIndex: number;
  mapName: string;
  isTown: boolean;
  lv: number;
  bossName: string;
  newlyUnlocked: boolean;
}

export interface EngineCallbacks {
  onPlayerUpdate: (data: PlayerData) => void;
  onToast: (msg: string) => void;
  onDeath: (attackerLabel: string) => void;
  onSyncState: (state: 'ok' | 'saving' | 'error') => void;
  onAutoStateChange: (on: boolean) => void;
  onOpenAutoConfig: () => void;
  onComboChange: (combo: number) => void;
  onBuffsChange?: (buffs: ActiveBuffHudItem[]) => void;
  onTargetChange?: (target: TargetHudInfo | null) => void;
  onBossStatusChange?: (status: { alive: boolean; respawnAt: number; bossName: string; bonusPct: number } | null) => void;
  onNearbyNpcChange?: (npc: TownNpcInfo | null) => void;
  onInteractNpc?: (kind: TownNpcKind) => void;
  onWarpTransition?: (info: WarpTransitionInfo) => void;
  onAnnouncement?: (ann: AdminAnnouncement) => void;
  onBanned?: (reason: string) => void;
  onDungeonStateChange?: (state: DungeonHudState | null) => void;
  onDungeonPrompt?: (prompt: DungeonPromptInfo | null) => void;
  onGatePrompt?: (prompt: GatePromptInfo | null) => void;
  onSelectRemotePlayer?: (info: RemotePlayerSelectInfo) => void;
  onTradeInvite?: (invite: TradeIncomingInvite) => void;
  onTradeSession?: (session: TradeSessionState | null) => void;
  onTradeComplete?: (result: WsTradeCompleteResult) => void;
  onDuelInvite?: (invite: DuelIncomingInvite) => void;
  onDuelState?: (duel: DuelSessionState | null) => void;
  onBossStatusMapUpdate?: (statuses: Record<number, WsBossStatusPayload>) => void;
  onServerMultipliersChange?: (mults: ServerMultipliers) => void;
  onServerReset?: (message: string) => void;
}

interface MobEntity {
  id: string;
  g: THREE.Group;
  b: THREE.Group;
  rig: MonsterAnimRig;
  mat: THREE.MeshStandardMaterial;
  base: THREE.Color;
  lv: number;
  baseMaxHp: number;
  baseAtk: number;
  hp: number;
  max: number;
  def: number;
  atk: number;
  expMult: number;
  tierKey: string;
  xp: number;
  boss: boolean;
  el: boolean;
  s: number;
  sp: number;
  dead: boolean;
  respawnAt: number;
  homeX: number;
  homeZ: number;
  patrolRadius: number;
  patrolTx: number;
  patrolTz: number;
  patrolWait: number;
  aggroRange: number;
  leashRange: number;
  atkRange: number;
  atkAnim: number;
  atkDuration: number;
  walkPhase: number;
  isMoving: boolean;
  cd: number;
  kb: number;
  fl: number;
  show: number;
  bar: HTMLDivElement;
  lbl: HTMLElement;
  spd: number;
  bob: number;
  enraged: boolean;
  summoning: boolean;
  baseDef: number;
  baseSpd: number;
  rpBlock?: number;
  lastKillAt?: number;
  lastLocalHitAt?: number;
  lastRemoteSyncAt?: number;
  spawnSeq: number;
  tx: number;
  tz: number;
  ry: number;
  remoteCombatUntil: number;
  lastMovePushAt: number;
  lastRemoteDmgAt: number;
  lastRemoteAtkAt: number;
  shockwaveCd?: number;
  phaseSeed: number;
  an: (t: number) => void;
}

interface RemotePlayerEntity {
  uid: string;
  rig: CharacterRig;
  tagEl: HTMLDivElement;
  barFill: HTMLElement;
  nameEl: HTMLElement;
  data: Record<string, unknown>;
  tx: number;
  tz: number;
  ty: number;
  ry: number;
  walkPhase: number;
  hitT: number;
  classId: ClassId;
  fashionId: string;
  appearanceKey: string;
  gearMaxPlus: number;
  isDead: boolean;
  attackTimer: number;
  attackDuration: number;
  comboStep: number;
  skillTimer: number;
  skillDuration: number;
  skillAnim: SkillAnimKind;
  evadeTimer: number;
  idleTimer: number;
  lastWsAt: number;
}

interface WorldDropEntity {
  id: string;
  type: 'gold' | 'st' | 'pot' | 'ticket';
  amount: number;
  potTier?: PotionTier;
  label: string;
  ticketId?: string;
  x: number;
  y: number;
  z: number;
  mesh: THREE.Mesh;
  tagEl: HTMLDivElement;
  isLocal?: boolean;
}

interface GateEntity {
  grp: THREE.Group;
  x: number;
  z: number;
  y: number;
  dest: number | null;
  ic: string;
  mats: THREE.MeshBasicMaterial[];
  inner: THREE.Mesh;
  disc: THREE.Mesh;
  beam: THREE.Mesh;
  tag: HTMLDivElement;
  col: number;
  label: string;
  warnAt: number;
  isDungeonGate?: boolean;
  dungeonExit?: boolean;
}

export class GameEngine {
  container: HTMLElement;
  overlayLayer: HTMLElement;
  minimapCanvas: HTMLCanvasElement | null = null;
  flashEl: HTMLElement | null = null;
  joyBaseEl: HTMLElement | null = null;
  joyKnobEl: HTMLElement | null = null;

  uid: string;
  serverId: ServerId;
  P: PlayerData;
  callbacks: EngineCallbacks;

  scene: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  skyDome: THREE.Mesh;
  groundTex: THREE.CanvasTexture;
  groundBumpTex: THREE.CanvasTexture;
  cobbleTex: THREE.CanvasTexture;
  barkTex: THREE.CanvasTexture;
  waterTex: THREE.CanvasTexture;
  vfx: VfxManager;

  playerRig!: CharacterRig;
  pl = new THREE.Group();
  plight = new THREE.PointLight(0xffffff, 0, 18);
  pvpRing: THREE.Mesh;
  mobLockRing: THREE.Mesh;

  petRig: PetDragonRig | null = null;
  petPos = new THREE.Vector3();
  petTargetYaw = 0;
  petTargetDropId: string | null = null;
  petIsFetchingDrop = false;

  mapG: THREE.Group | null = null;
  townController: UndergroundTownController | null = null;
  lastNearbyNpcId = '';
  wx: THREE.Points | null = null;
  wxAux: THREE.Points | null = null;
  wxLightningNextAt = 0;
  shadowClones: {
    rig: CharacterRig;
    start: THREE.Vector3;
    end: THREE.Vector3;
    t: number;
    dur: number;
    walkPhase: number;
    slashed: boolean;
    colorHex: number;
  }[] = [];
  CAMPS: { x: number; z: number }[] = [];
  LAIR = { x: 72, z: -58 };
  chests: { idx: number; g: THREE.Group; x: number; z: number; opened: boolean; claiming: boolean; respawnAt: number }[] = [];
  gates: GateEntity[] = [];
  lastGatePromptMapIdx: number | null = null;
  gatePromptDismissedUntil = 0;
  enemies: MobEntity[] = [];
  remotePlayers: Record<string, RemotePlayerEntity> = {};
  worldDrops: Record<string, WorldDropEntity> = {};
  claimingDrops = new Set<string>();
  claimedDropHistory = new Set<string>();
  seenPvpHitIds = new Set<string>();
  seenPvpKillIds = new Set<string>();
  lastPvpSendByUid: Record<string, number> = {};
  lastPvpAttacker: { uid: string; name: string } | null = null;
  serverMultipliers: ServerMultipliers;
  activeBossOrders: Record<number, BossSpawnOrder> = {};
  bossStatusesByMap: Record<number, WsBossStatusPayload> = {};
  activeDuel: DuelSessionState | null = null;
  appliedPatchIds = new Set<string>();

  target: MobEntity | null = null;
  pvpTargetUid: string | null = null;

  pcd = new Array(TOTAL_SKILL_SLOTS + 1).fill(0);
  pmax = [0.45, ...new Array(TOTAL_SKILL_SLOTS).fill(1)];
  activeSkillPage = 0;
  potCd = 0;
  potMaxCd = POTION_COOLDOWN_SEC;
  evadeCd = 0;
  evadeActiveMax = 1.5;
  buff = 0;
  buffBonus: ActiveBuffSnapshot | null = null;
  activeBuffs: (ActiveBuffSnapshot & ActiveBuffHudItem)[] = [];
  lastBuffHudHash = '';
  actionLock = 0;

  setSkillBarPage(page: number) {
    this.activeSkillPage = Math.max(0, Math.min(SKILL_BAR_PAGES - 1, Math.floor(Number(page) || 0)));
  }

  private getDerivedStats() {
    return computeDerivedStats(this.P, this.buff, this.buffBonus);
  }

  private syncAggregatedBuffState(forceEmit = false) {
    if (!this.activeBuffs.length) {
      this.buff = 0;
      this.buffBonus = null;
      if (forceEmit || this.lastBuffHudHash !== '') {
        this.lastBuffHudHash = '';
        this.callbacks.onBuffsChange?.([]);
      }
      return;
    }

    let maxRem = 0;
    let maxAtk = 0;
    let extraAtkSum = 0;
    let maxDr = 0;
    let extraDrSum = 0;
    let critRateSum = 0;
    let critDmgSum = 0;
    let evaRateSum = 0;
    let cdrPctSum = 0;

    for (const b of this.activeBuffs) {
      if (b.remainingSec > maxRem) maxRem = b.remainingSec;
      const a = b.atkPct || 0;
      if (a > maxAtk) {
        extraAtkSum += maxAtk;
        maxAtk = a;
      } else {
        extraAtkSum += a;
      }
      const d = b.dmgReducePct || 0;
      if (d > maxDr) {
        extraDrSum += maxDr;
        maxDr = d;
      } else {
        extraDrSum += d;
      }
      critRateSum += b.critRate || 0;
      critDmgSum += b.critDmg || 0;
      evaRateSum += b.evaRate || 0;
      cdrPctSum += b.cdrPct || 0;
    }

    this.buff = maxRem;
    this.buffBonus = {
      atkPct: Math.min(0.216, Number((maxAtk + extraAtkSum * 0.35).toFixed(3))),
      dmgReducePct: Math.min(0.165, Number((maxDr + extraDrSum * 0.3).toFixed(3))),
      critRate: Math.min(9.6, Number(critRateSum.toFixed(2))),
      critDmg: Math.min(0.195, Number(critDmgSum.toFixed(3))),
      evaRate: Math.min(8.4, Number(evaRateSum.toFixed(2))),
      cdrPct: Math.min(7.2, Number(cdrPctSum.toFixed(2))),
    };

    const hash = this.activeBuffs.map((b) => `${b.skillId}:${Math.ceil(b.remainingSec * 4)}`).join('|');
    if (forceEmit || hash !== this.lastBuffHudHash) {
      this.lastBuffHudHash = hash;
      this.callbacks.onBuffsChange?.(
        this.activeBuffs.map((b) => ({
          skillId: b.skillId,
          name: b.name,
          remainingSec: b.remainingSec,
          totalSec: b.totalSec,
        }))
      );
    }
  }

  attackTimer = 0;
  attackDuration = 0.28;
  comboStep = 0;
  comboResetTimer = 0;
  skillTimer = 0;
  skillDuration = 0.35;
  skillAnim: SkillAnimKind = 'slash';
  evadeAnimTimer = 0;
  evadeDirX = 0;
  evadeDirZ = 0;
  hitReactTimer = 0;

  autoOn = false;
  autoMove: { x: number; z: number } | null = null;
  autoPotT = 0;
  manualTargetLock = false;
  isDead = false;
  isSwitchingMap = false;
  disposed = false;
  suppressSave = false;

  camYaw = 0;
  camPitch = 0.705;
  targetCamPitch = 0.705;
  camZoom = 1;
  targetCamZoom = 1;
  playerTargetYaw = 0;
  yawLockTimer = 0;
  lastTargetHash = '';
  lastBossHudHash = '';
  lastDungeonHudHash = '';
  dungeonActive = false;
  dungeonDef: DungeonDef | null = null;
  dungeonPhase: DungeonPhase = 'wave';
  dungeonWave = 0;
  dungeonMobsTotal = 0;
  dungeonTimerSec = 0;
  dungeonTotalPhaseSec = 0;
  dungeonEarned = { diamonds: 0, gold: 0, exp: 0 };
  dungeonSummaryReason = '';
  dungeonSummonFxAt = 0;
  lastDungeonPromptMapIdx: number | null = null;
  dungeonPromptDismissedUntil = 0;
  dungeonLastCountdownBeep = 0;
  dungeonBarrierWarnAt = 0;
  dungeonBarrierGrp: THREE.Group | null = null;
  dungeonBarrierWallMat: THREE.MeshBasicMaterial | null = null;
  dungeonBarrierRingMats: THREE.MeshBasicMaterial[] = [];
  shake = 0;
  fl = 0;
  tm = 0;
  dt = 0.016;
  walkPhase = 0;
  idleTimer = 0;
  lastTime = performance.now();
  frameId = 0;
  hudT = 0;
  netSyncT = 0;
  lastNetPush = 0;
  lastFirestorePresenceAt = 0;
  lastPvpSend = 0;
  mapBuildToken = 0;

  keys: Record<string, number> = {};
  jId: number | null = null;
  jOrigin = { x: 0, y: 0 };
  camPtrs = new Map<number, { x: number; y: number }>();

  serverListeners: (() => void)[] = [];
  mobListeners: (() => void)[] = [];
  dropListeners: (() => void)[] = [];
  chestListeners: (() => void)[] = [];
  sceneListener: (() => void) | null = null;
  saveTimer: number | null = null;
  heartbeatTimer: number | null = null;
  autoSaveTimer: number | null = null;
  warpMidTimer: number | null = null;
  warpEndTimer: number | null = null;
  warpCamBoost = 0;

  ray = new THREE.Raycaster();
  ptr = new THREE.Vector2();

  constructor(
    container: HTMLElement,
    overlayLayer: HTMLElement,
    uid: string,
    serverId: ServerId,
    initialData: PlayerData,
    callbacks: EngineCallbacks,
    initialMultipliers?: ServerMultipliers
  ) {
    this.container = container;
    this.overlayLayer = overlayLayer;
    this.uid = uid;
    this.serverId = serverId;
    this.serverMultipliers = initialMultipliers
      ? {
          ...initialMultipliers,
          petExpMult: Math.max(0.1, Number(initialMultipliers.petExpMult) || 1),
        }
      : {
          expMult: serverId === 'SL-2' ? 1.35 : 0.75,
          goldMult: serverId === 'SL-2' ? 1.35 : 0.75,
          diamondMult: serverId === 'SL-2' ? 1.25 : 0.7,
          petExpMult: 1,
        };
    this.P = sanitizePlayerState(initialData, initialData.username, initialData.slotIndex);
    setSfxEnabled(Boolean(Number(this.P.settings?.sfx ?? 1)));
    if (typeof initialData.settings?.sfxVol === 'number' && Number.isFinite(initialData.settings.sfxVol)) {
      setSfxVolume(initialData.settings.sfxVol);
    } else if (this.P.settings) {
      this.P.settings.sfxVol = getSfxVolume();
    }
    if (typeof initialData.settings?.bgmVol === 'number' && Number.isFinite(initialData.settings.bgmVol)) {
      setBgmVolume(initialData.settings.bgmVol);
    } else if (this.P.settings) {
      this.P.settings.bgmVol = getBgmVolume();
    }
    if (this.P.hp <= 0) this.P.hp = computeDerivedStats(this.P, 0).maxHp;
    this.camZoom = Math.max(0.45, Math.min(3.6, Number(this.P.settings?.zoom) || 1));
    this.targetCamZoom = this.camZoom;
    this.targetCamPitch = this.camPitch;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(50, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 420);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.display = 'block';
    container.style.touchAction = 'none';

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const { groundTex, groundBumpTex, cobbleTex, barkTex, waterTex } = makeGroundTextures();
    this.groundTex = groundTex;
    this.groundBumpTex = groundBumpTex;
    this.cobbleTex = cobbleTex;
    this.barkTex = barkTex;
    this.waterTex = waterTex;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.groundTex.anisotropy = maxAniso;
    this.groundBumpTex.anisotropy = maxAniso;
    this.cobbleTex.anisotropy = maxAniso;
    this.barkTex.anisotropy = maxAniso;
    this.waterTex.anisotropy = maxAniso;

    this.hemi = new THREE.HemisphereLight(0xdbeaff, 0x4a6635, 1.15);
    this.sun = new THREE.DirectionalLight(0xfff4e0, 2.0);
    this.sun.castShadow = !this.isSoftwareGl;
    this.sun.shadow.mapSize.set(2048, 2048);
    const shc = this.sun.shadow.camera;
    shc.left = shc.bottom = -48;
    shc.right = shc.top = 48;
    shc.near = 1;
    shc.far = 160;
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.04;
    this.rimLight = new THREE.DirectionalLight(0x9bd2ff, 0.75);
    this.rimLight.position.set(-22, 18, -24);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.rimLight, new THREE.AmbientLight(0xffffff, 0.1));

    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(200, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          top: { value: new THREE.Color(0x2a4a8a) },
          hor: { value: new THREE.Color(0x9ac8ff) },
          sunDir: { value: new THREE.Vector3(0.45, 0.78, 0.4) },
          uCloudColor: { value: new THREE.Color(0xffffff) },
          stars: { value: 0 },
          uTime: { value: 0 },
        },
        vertexShader: 'varying vec3 vp;void main(){vp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'uniform vec3 top;uniform vec3 hor;uniform vec3 sunDir;uniform vec3 uCloudColor;uniform float stars;uniform float uTime;varying vec3 vp;float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}float fbm(vec2 p){float v=0.;float a=.5;for(int k=0;k<4;k++){v+=a*vnoise(p);p=p*2.04+vec2(17.1,31.7);a*=.5;}return v;}void main(){vec3 d=normalize(vp);float h=clamp(d.y,-.2,1.);vec3 c=mix(hor,top,pow(max(h,0.),.5));float s=max(dot(d,normalize(sunDir)),0.);c+=vec3(1.,.82,.55)*(pow(s,600.)*4.+pow(s,24.)*.35);vec2 cuv=d.xz/(max(d.y,.14)+.18)*1.55+vec2(uTime*.012,uTime*.006);float cl=smoothstep(.48,.82,fbm(cuv))*smoothstep(.04,.28,d.y);c=mix(c,uCloudColor,cl*(.38-stars*.2));vec2 uv=d.xz/(abs(d.y)+.3)*40.;c+=vec3(step(.985,h21(floor(uv)))*stars*smoothstep(.05,.4,d.y));gl_FragColor=vec4(c,1.);}',
      })
    );
    this.skyDome.renderOrder = -10;
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);

    this.vfx = new VfxManager(this.scene);
    this.vfx.onShake = (a) => {
      this.shake = Math.max(this.shake, a);
    };
    this.vfx.onFlash = (c) => this.triggerFlash(c);

    this.pvpRing = new THREE.Mesh(
      new THREE.RingGeometry(1.0, 1.3, 32),
      new THREE.MeshBasicMaterial({ color: 0xff2e4d, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
    );
    this.pvpRing.rotation.x = -Math.PI / 2;
    this.pvpRing.visible = false;
    this.scene.add(this.pvpRing);

    this.mobLockRing = new THREE.Mesh(
      new THREE.RingGeometry(1.18, 1.52, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
    );
    this.mobLockRing.rotation.x = -Math.PI / 2;
    this.mobLockRing.visible = false;
    this.scene.add(this.mobLockRing);

    this.rebuildPlayerCharacter();
    const spawnInTown = MAPS[this.P.map]?.isTown;
    const rawX = Number(this.P.pos?.x || 0);
    const rawZ = Number(this.P.pos?.z || 0);
    const initX = spawnInTown && Math.hypot(rawX, rawZ) < 0.2 ? 0 : rawX;
    const initZ = spawnInTown && Math.hypot(rawX, rawZ) < 0.2 ? 8 : rawZ;
    this.pl.position.set(initX, 0, initZ);
    if (spawnInTown) {
      this.pl.rotation.y = Math.PI;
      this.playerTargetYaw = Math.PI;
    }
    this.pl.position.y = this.hAt(this.pl.position.x, this.pl.position.z);
    this.scene.add(this.pl);
    this.syncPetRig(true);
    this.snapCameraImmediate();

    this.buildMap(this.P.map);
    this.bindNetwork();
    this.bindInputs();
    void refreshCachedAuthToken();

    this.heartbeatTimer = window.setInterval(() => this.syncSelfToServer(true), 4000);
    this.autoSaveTimer = window.setInterval(() => this.saveNow(), 6000);

    audioInit();
    startAmbience(this.P.map, () => !this.disposed && !this.dungeonActive);
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.loop();
  }

  snapCameraImmediate() {
    const cdist = 17.7 * this.camZoom;
    const chor = Math.cos(this.camPitch) * cdist;
    this.cam.position.set(
      this.pl.position.x + Math.sin(this.camYaw) * chor,
      this.pl.position.y + Math.sin(this.camPitch) * cdist,
      this.pl.position.z + Math.cos(this.camYaw) * chor
    );
    _camLookPos.set(this.pl.position.x, this.pl.position.y + 1.5, this.pl.position.z);
    this.cam.lookAt(_camLookPos);
  }

  attachDomRefs(refs: {
    minimap: HTMLCanvasElement | null;
    flash: HTMLElement | null;
    joyBase: HTMLElement | null;
    joyKnob: HTMLElement | null;
  }) {
    this.minimapCanvas = refs.minimap;
    this.flashEl = refs.flash;
    this.joyBaseEl = refs.joyBase;
    this.joyKnobEl = refs.joyKnob;
    this.drawMM();
  }

  rebuildPlayerCharacter() {
    if (this.playerRig) {
      this.pl.remove(this.playerRig.root);
      this.playerRig.dispose();
    }
    const maxPlus = Math.max(...GEAR_PARTS.map((p) => this.P.gear[p.key] || 0));
    this.playerRig = createCharacterRig(this.P.classId, this.P.appearance, this.P.fashion, maxPlus);
    this.pl.add(this.playerRig.root);
    this.plight.position.y = 2.5;
    this.pl.add(this.plight);
  }

  refreshAppearance() {
    const maxPlus = Math.max(...GEAR_PARTS.map((p) => this.P.gear[p.key] || 0));
    rebuildRigFashionAura(this.playerRig, this.P.fashion, maxPlus);
  }

  hAt = (x: number, z: number): number => {
    const cur = MAPS[this.P.map];
    if (cur?.isTown || cur?.isArena) return 0;
    const d = Math.hypot(x, z);
    const f = Math.min(1, Math.max(0, (d - 8) / 20));
    const b =
      f *
      (Math.sin(x * 0.04) * Math.cos(z * 0.045) * 1.45 + Math.sin(x * 0.09) * Math.cos(z * 0.11) * 0.65) *
      (MAPH[this.P.map] ?? 1);
    let q = 0;
    for (const o of PON) q = Math.max(q, 1 - Math.hypot(x - o[0], z - o[1]) / o[2]);
    return Math.max(-0.25, b * (1 - q) - q * 1.8);
  };

  getDuelPartnerUid(): string | null {
    if (!this.activeDuel || this.activeDuel.phase === 'ended') return null;
    if (this.activeDuel.p1.uid === this.uid) return this.activeDuel.p2.uid;
    if (this.activeDuel.p2.uid === this.uid) return this.activeDuel.p1.uid;
    return null;
  }

  isInActiveDuelFight(): boolean {
    return Boolean(this.activeDuel && this.activeDuel.phase === 'active');
  }

  isPvpTargetValid(rp: RemotePlayerEntity): boolean {
    if (!rp || rp.isDead || rp.uid === this.uid) return false;
    const duelPartnerUid = this.getDuelPartnerUid();
    if (this.activeDuel && this.activeDuel.phase === 'countdown' && rp.uid === duelPartnerUid) {
      return false;
    }
    if (this.isInActiveDuelFight() && rp.uid === duelPartnerUid) {
      return true;
    }
    return (
      !this.dungeonActive &&
      !MAPS[this.P.map]?.isTown &&
      (this.serverId === 'SL-2' || Boolean(MAPS[this.P.map]?.isArena))
    );
  }

  isPvpActiveHere = () =>
    !this.dungeonActive &&
    (this.serverId === 'SL-2' || Boolean(MAPS[this.P.map]?.isArena) || this.isInActiveDuelFight());
  pvpOK = () =>
    (this.isInActiveDuelFight() ||
      (!this.dungeonActive &&
        !MAPS[this.P.map]?.isTown &&
        (this.serverId === 'SL-2' || Boolean(MAPS[this.P.map]?.isArena)))) &&
    (!this.autoOn || this.P.auto.mode !== 'mobs' || !!this.pvpTargetUid || this.isInActiveDuelFight());
  mobsOK = () => !MAPS[this.P.map]?.isTown && !(this.autoOn && this.P.auto.mode === 'players');
  hasVisitedMap = (i: number) => i === 0 || normalizeVisitedMaps(this.P.visitedMaps, this.P.map).includes(i);
  mapOpen = (i: number) => this.hasVisitedMap(i);

  handleNpcClick(kind: TownNpcKind) {
    if (!this.townController || !MAPS[this.P.map]?.isTown) return;
    const npc = this.townController.npcs.find((n) => n.info.kind === kind);
    if (!npc) return;
    const dist = Math.hypot(npc.info.x - this.pl.position.x, npc.info.z - this.pl.position.z);
    if (dist > 11.5) {
      this.callbacks.onToast(`📍 เดินเข้าใกล้ ${npc.info.name} อีกนิดเพื่อพูดคุย`);
      return;
    }
    this.callbacks.onInteractNpc?.(kind);
  }

  interactNearestNpc() {
    if (!this.townController || !MAPS[this.P.map]?.isTown) return;
    let bestKind: TownNpcKind | null = null;
    let bestD = 7.2;
    for (const npc of this.townController.npcs) {
      const d = Math.hypot(npc.info.x - this.pl.position.x, npc.info.z - this.pl.position.z);
      if (d < bestD) {
        bestD = d;
        bestKind = npc.info.kind;
      }
    }
    if (bestKind) {
      this.callbacks.onInteractNpc?.(bestKind);
    }
  }

  resolveTownCollisions() {
    if (!this.townController) return;
    const px = this.pl.position.x;
    const pz = this.pl.position.z;
    let nx = px;
    let nz = pz;
    const playerRadius = 0.72;
    for (const col of this.townController.colliders) {
      if (col.kind === 'circle') {
        const minR = (col.r || 1) + playerRadius;
        const dx = nx - col.x;
        const dz = nz - col.z;
        const dist = Math.hypot(dx, dz);
        if (dist < minR) {
          if (dist > 0.001) {
            nx = col.x + (dx / dist) * minR;
            nz = col.z + (dz / dist) * minR;
          } else {
            nz = col.z + minR;
          }
        }
      } else {
        const hw = (col.hw || 1) + playerRadius;
        const hd = (col.hd || 1) + playerRadius;
        const dx = nx - col.x;
        const dz = nz - col.z;
        if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
          const penX = hw - Math.abs(dx);
          const penZ = hd - Math.abs(dz);
          if (penX < penZ) {
            nx = col.x + (dx >= 0 ? hw : -hw);
          } else {
            nz = col.z + (dz >= 0 ? hd : -hd);
          }
        }
      }
    }
    this.pl.position.x = nx;
    this.pl.position.z = nz;
  }

  clearDungeonBarrier() {
    if (this.dungeonBarrierGrp) {
      this.scene.remove(this.dungeonBarrierGrp);
      disposeSceneBranch(this.dungeonBarrierGrp);
      this.dungeonBarrierGrp = null;
    }
    this.dungeonBarrierWallMat = null;
    this.dungeonBarrierRingMats = [];
  }

  buildDungeonBarrier() {
    this.clearDungeonBarrier();
    if (!this.dungeonActive) return;
    const grp = new THREE.Group();
    const segs = 72;
    const R = DUNGEON_BARRIER_RADIUS;

    let minH = Infinity;
    let maxH = -Infinity;
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      const y = this.hAt(Math.cos(a) * R, Math.sin(a) * R);
      if (y < minH) minH = y;
      if (y > maxH) maxH = y;
    }
    if (!Number.isFinite(minH)) minH = 0;
    if (!Number.isFinite(maxH)) maxH = 0;

    // 1. Tall translucent crimson energy force-field wall around the dungeon
    const wallHeight = Math.max(24, maxH - minH + 22);
    const wallMat = new THREE.MeshBasicMaterial({
      color: 0xff1e3c,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, wallHeight, segs, 1, true),
      wallMat
    );
    wall.position.y = minH - 2 + wallHeight * 0.5;
    grp.add(wall);
    this.dungeonBarrierWallMat = wallMat;

    // 2. Terrain-conforming crimson energy ribbon along the ground & lower barrier
    const groundPositions: number[] = [];
    const groundIndices: number[] = [];
    const bandPositions: number[] = [];
    const bandIndices: number[] = [];
    for (let k = 0; k <= segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const xIn = ca * (R - 0.8);
      const zIn = sa * (R - 0.8);
      const xOut = ca * (R + 0.8);
      const zOut = sa * (R + 0.8);
      const xMid = ca * (R - 0.05);
      const zMid = sa * (R - 0.05);
      const yIn = this.hAt(xIn, zIn) + 0.22;
      const yOut = this.hAt(xOut, zOut) + 0.22;
      const yBase = this.hAt(xMid, zMid) + 0.08;

      groundPositions.push(xIn, yIn, zIn, xOut, yOut, zOut);
      bandPositions.push(xMid, yBase, zMid, xMid, yBase + 3.4, zMid);

      if (k < segs) {
        const b = k * 2;
        groundIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        bandIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }

    const groundGeo = new THREE.BufferGeometry();
    groundGeo.setAttribute('position', new THREE.Float32BufferAttribute(groundPositions, 3));
    groundGeo.setIndex(groundIndices);
    const groundMat = new THREE.MeshBasicMaterial({
      color: 0xff2e4d,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    grp.add(new THREE.Mesh(groundGeo, groundMat));
    this.dungeonBarrierRingMats.push(groundMat);

    const bandGeo = new THREE.BufferGeometry();
    bandGeo.setAttribute('position', new THREE.Float32BufferAttribute(bandPositions, 3));
    bandGeo.setIndex(bandIndices);
    const bandMat = new THREE.MeshBasicMaterial({
      color: 0xff1e3c,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    grp.add(new THREE.Mesh(bandGeo, bandMat));
    this.dungeonBarrierRingMats.push(bandMat);

    // 3. Perimeter crimson rune pylons & laser beams every 20 degrees
    const pylonCount = 18;
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x260910,
      emissive: 0x550818,
      emissiveIntensity: 0.7,
      metalness: 0.7,
      roughness: 0.35,
    });
    const crystalMat = new THREE.MeshBasicMaterial({
      color: 0xff4060,
      transparent: true,
      opacity: 0.9,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xff2244,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dungeonBarrierRingMats.push(crystalMat, beamMat);

    const pedGeo = new THREE.CylinderGeometry(0.42, 0.62, 1.4, 6);
    const cryGeo = new THREE.OctahedronGeometry(0.45, 0);
    const beamGeo = new THREE.CylinderGeometry(0.11, 0.24, 14, 8);

    for (let p = 0; p < pylonCount; p++) {
      const a = (p / pylonCount) * Math.PI * 2;
      const px = Math.cos(a) * R;
      const pz = Math.sin(a) * R;
      const py = this.hAt(px, pz);

      const pylon = new THREE.Group();
      pylon.position.set(px, py, pz);

      const ped = new THREE.Mesh(pedGeo, baseMat);
      ped.position.y = 0.7;
      const cry = new THREE.Mesh(cryGeo, crystalMat);
      cry.position.y = 2.05;
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 8.4;

      pylon.add(ped, cry, beam);
      grp.add(pylon);
    }

    this.scene.add(grp);
    this.dungeonBarrierGrp = grp;
  }

  clampDungeonBounds() {
    if (!this.dungeonActive) return;
    const maxR = DUNGEON_BARRIER_RADIUS - 0.85;
    const r = Math.hypot(this.pl.position.x, this.pl.position.z);
    if (r > maxR) {
      this.pl.position.x *= maxR / r;
      this.pl.position.z *= maxR / r;
      const now = performance.now();
      if (now - this.dungeonBarrierWarnAt > 2600) {
        this.dungeonBarrierWarnAt = now;
        this.vfx.ring(this.pl.position, 0xff2244, 2.6, 0.38, this.pl.position.y + 0.9);
        this.callbacks.onToast('🔴 ขอบเขตบาเรียดันเจี้ยน — ไม่สามารถเดินออกนอกพื้นที่ได้ (กด "🚪 ออก" เพื่อออก)');
      }
    }
  }

  clampArenaBounds() {
    if (!MAPS[this.P.map]?.isArena) return;
    let nx = this.pl.position.x;
    let nz = this.pl.position.z;
    const playerRadius = 0.72;
    for (const col of ARENA_BRAZIER_COLLIDERS) {
      const minR = col.r + playerRadius;
      const dx = nx - col.x;
      const dz = nz - col.z;
      const dist = Math.hypot(dx, dz);
      if (dist < minR) {
        if (dist > 0.001) {
          nx = col.x + (dx / dist) * minR;
          nz = col.z + (dz / dist) * minR;
        } else {
          nz = col.z + minR;
        }
      }
    }
    const r = Math.hypot(nx, nz);
    if (r > ARENA_MAX_RADIUS) {
      nx *= ARENA_MAX_RADIUS / r;
      nz *= ARENA_MAX_RADIUS / r;
    }
    this.pl.position.x = nx;
    this.pl.position.z = nz;
  }

  setServerMultipliers(mults: ServerMultipliers) {
    this.serverMultipliers = {
      expMult: Math.max(0.1, Number(mults.expMult) || 1),
      goldMult: Math.max(0.1, Number(mults.goldMult) || 1),
      diamondMult: Math.max(0.1, Number(mults.diamondMult) || 1),
      petExpMult: Math.max(0.1, Number(mults.petExpMult) || 1),
    };
    this.callbacks.onServerMultipliersChange?.({ ...this.serverMultipliers });
  }

  getServerRateMult(): number {
    return Math.max(0.1, Number(this.serverMultipliers?.expMult) || (this.serverId === 'SL-2' ? 1.35 : 0.75));
  }

  getGoldRateMult(): number {
    return Math.max(0.1, Number(this.serverMultipliers?.goldMult) || this.getServerRateMult());
  }

  getDiamondRateMult(): number {
    return Math.max(0.1, Number(this.serverMultipliers?.diamondMult) || (this.serverId === 'SL-2' ? 1.25 : 0.7));
  }

  getPetExpRateMult(): number {
    return Math.max(0.1, Number(this.serverMultipliers?.petExpMult) || 1);
  }

  syncPetRig(forceSnap = false) {
    const pet = normPetData(this.P.pet);
    this.P.pet = pet;
    if (!pet.acquired) {
      if (this.petRig) {
        this.scene.remove(this.petRig.root);
        this.petRig.dispose();
        this.petRig = null;
      }
      this.petTargetDropId = null;
      this.petIsFetchingDrop = false;
      return;
    }

    const desiredTier = getPetClassTier(pet.lv);
    const createdFresh = !this.petRig || this.petRig.tier !== desiredTier;
    if (createdFresh) {
      if (this.petRig) {
        this.scene.remove(this.petRig.root);
        this.petRig.dispose();
        this.petRig = null;
      }
      this.petRig = buildPetDragonRig(desiredTier);
      this.scene.add(this.petRig.root);
    }

    if (createdFresh || forceSnap) {
      const yaw = this.pl.rotation.y || 0;
      const sx = this.pl.position.x - Math.cos(yaw) * 1.65 - Math.sin(yaw) * 1.15;
      const sz = this.pl.position.z + Math.sin(yaw) * 1.65 - Math.cos(yaw) * 1.15;
      const sy = this.hAt(sx, sz);
      this.petPos.set(sx, sy, sz);
      this.petTargetYaw = yaw;
      if (this.petRig) {
        this.petRig.root.position.copy(this.petPos);
        this.petRig.root.rotation.y = yaw;
      }
      this.petTargetDropId = null;
      this.petIsFetchingDrop = false;
    }
  }

  claimPetQuest(): boolean {
    const pet = normPetData(this.P.pet);
    if (pet.acquired) {
      this.callbacks.onToast('🐉 คุณมีคู่หูมังกรตัวน้อยอยู่แล้ว!');
      return false;
    }
    if (this.P.lv < PET_UNLOCK_PLAYER_LV) {
      this.callbacks.onToast(`🔒 ต้องมี Lv.${PET_UNLOCK_PLAYER_LV} ขึ้นไปจึงจะรับสัตว์เลี้ยงได้`);
      return false;
    }
    this.P.pet = {
      acquired: true,
      lv: 1,
      exp: 0,
      freeRollsLeft: 1,
      options: [],
    };
    this.P.cp = calcCP(this.P);
    this.syncPetRig(true);
    this.vfx.pillar(this.petPos, 0x34d399, 1.4, 24, 1.1);
    this.vfx.burst(this.petPos.clone().setY(this.petPos.y + 0.8), 0x34d399, 40, 6, 8, 1.1);
    sfx('levelup');
    this.callbacks.onToast('🐉 ทำเควสสำเร็จ! ได้รับมังกรตัวน้อยคู่หู (สุ่มออฟชั่นฟรี 1 ครั้ง!)');
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.saveNow();
    return true;
  }

  promoteClassTier(): boolean {
    const curTier = getClassTierInfo(this.P.classId, this.P.lv, this.P.unlockedClassTier).tier;
    if (curTier >= 3) {
      this.callbacks.onToast('👑 คุณสำเร็จวิวัฒนาการอาชีพสูงสุด (คลาส 3) แล้ว!');
      return false;
    }
    if (curTier === 1) {
      if (this.P.lv < 30) {
        this.callbacks.onToast('🔒 เลื่อนขั้นคลาส 2 ต้องมี Lv.30 ขึ้นไป');
        return false;
      }
      this.P.unlockedClassTier = 2;
      const tierInfo = getClassTierInfo(this.P.classId, this.P.lv, 2);
      this.P.hp = this.getDerivedStats().maxHp;
      this.P.cp = calcCP(this.P);
      this.vfx.pillar(this.pl.position, 0xfbbf24, 2.3, 38, 1.6);
      this.vfx.burst(this.pl.position.clone().setY(this.pl.position.y + 1.2), 0xfbbf24, 80, 9, 12, 1.5);
      sfx('levelup');
      this.callbacks.onToast(`⚔️ เลื่อนขั้นสำเร็จ! ${tierInfo.badgeTh}: ${tierInfo.titleTh} (ALL STATS +${tierInfo.allStatBonus})`);
      this.callbacks.onPlayerUpdate({ ...this.P });
      this.saveNow();
      return true;
    }
    if (this.P.lv < 80) {
      this.callbacks.onToast('🔒 เลื่อนขั้นคลาส 3 ต้องมี Lv.80 ขึ้นไป');
      return false;
    }
    this.P.unlockedClassTier = 3;
    const tierInfo = getClassTierInfo(this.P.classId, this.P.lv, 3);
    this.P.hp = this.getDerivedStats().maxHp;
    this.P.cp = calcCP(this.P);
    this.vfx.pillar(this.pl.position, 0xc084fc, 2.5, 42, 1.7);
    this.vfx.burst(this.pl.position.clone().setY(this.pl.position.y + 1.2), 0xc084fc, 90, 10, 14, 1.6);
    sfx('levelup');
    this.callbacks.onToast(`👑 เลื่อนขั้นสำเร็จ! ${tierInfo.badgeTh}: ${tierInfo.titleTh} (ALL STATS +${tierInfo.allStatBonus})`);
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.saveNow();
    return true;
  }

  togglePetOptionLock(slotIdx: number): boolean {
    const pet = normPetData(this.P.pet);
    if (!pet.acquired) return false;
    const unlocked = getPetUnlockedSlotCount(pet.lv);
    if (slotIdx < 0 || slotIdx >= unlocked) return false;
    const slot = pet.options[slotIdx];
    if (!slot) {
      this.callbacks.onToast('กรุณาสุ่มออฟชั่นก่อนจึงจะล็อคช่องได้');
      return false;
    }
    if (!slot.locked) {
      const groupKey: 'c1' | 'c2' | 'c3' | 'sp50' =
        slotIdx < 10 ? 'c1' : slotIdx < 20 ? 'c2' : slotIdx < 30 ? 'c3' : 'sp50';
      const range = PET_OPTION_GROUP_RANGES[groupKey];
      const groupEnd = Math.min(unlocked, range.start + range.count);
      const groupLen = Math.max(1, groupEnd - range.start);
      let lockedInGroup = 0;
      for (let i = range.start; i < groupEnd; i++) {
        if (pet.options[i]?.locked) lockedInGroup++;
      }
      if (lockedInGroup >= groupLen - 1) {
        this.callbacks.onToast(`⚠️ ต้องเหลือช่องที่ไม่ล็อคอย่างน้อย 1 ช่องในหมวด ${range.labelTh}`);
        return false;
      }
    }
    const nextOptions = pet.options.map((o, idx) => (idx === slotIdx ? { ...o, locked: !o.locked } : o));
    this.P.pet = { ...pet, options: nextOptions };
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.save();
    return true;
  }

  rerollPetOptions(group: PetOptionGroup = 'all'): boolean {
    const pet = normPetData(this.P.pet);
    if (!pet.acquired) {
      this.callbacks.onToast('🔒 ต้องรับสัตว์เลี้ยงที่ NPC หน้าปราสาทเมืองอันเดอร์กราว (Lv.10+) ก่อน');
      return false;
    }
    const unlocked = getPetUnlockedSlotCount(pet.lv);
    const useFree = pet.freeRollsLeft > 0;
    const targetGroup: PetOptionGroup = useFree ? 'all' : group;

    let start = 0;
    let end = unlocked;
    if (targetGroup !== 'all') {
      const range = PET_OPTION_GROUP_RANGES[targetGroup];
      if (unlocked <= range.start) {
        this.callbacks.onToast(`🔒 ต้องเลี้ยงสัตว์เลี้ยงถึง Lv.${range.reqLv} จึงจะปลดล็อก ${range.labelTh}`);
        return false;
      }
      start = range.start;
      end = Math.min(unlocked, range.start + range.count);
    }

    let lockedInSlice = 0;
    for (let i = start; i < end; i++) {
      if (pet.options[i]?.locked) lockedInSlice++;
    }
    if (lockedInSlice >= Math.max(1, end - start)) {
      this.callbacks.onToast('⚠️ ช่องในหมวดนี้ถูกล็อคทั้งหมด กรุณาปลดล็อคอย่างน้อย 1 ช่อง');
      return false;
    }

    const cost = getPetRerollDiamondCost(pet, targetGroup);
    if (!useFree && this.P.st < cost) {
      this.callbacks.onToast(`💎 เพชรไม่พอ! ต้องใช้ ${cost.toLocaleString()} เพชร (มี ${this.P.st.toLocaleString()})`);
      return false;
    }

    const nextOptions = rollPetOptions(pet, targetGroup);
    const nextFreeRolls = useFree ? Math.max(0, pet.freeRollsLeft - 1) : pet.freeRollsLeft;
    if (!useFree) {
      this.P.st = Math.max(0, this.P.st - cost);
    }
    this.P.pet = {
      ...pet,
      freeRollsLeft: nextFreeRolls,
      options: nextOptions,
    };
    const maxHp = this.getDerivedStats().maxHp;
    if (this.P.hp > maxHp) this.P.hp = maxHp;
    this.P.cp = calcCP(this.P);

    if (this.petRig) {
      this.vfx.burst(this.petPos.clone().setY(this.petPos.y + 0.6), 0x38bdf8, 30, 5, 7, 1);
    }
    sfx('levelup');
    const groupLabel = targetGroup === 'all' ? 'ทั้งหมดที่ปลดล็อก' : PET_OPTION_GROUP_RANGES[targetGroup].labelTh;
    this.callbacks.onToast(
      useFree
        ? `🎲 สุ่มออฟชั่นสัตว์เลี้ยงฟรี (${groupLabel}) สำเร็จ!`
        : `🎲 สุ่มออฟชั่น ${groupLabel} สำเร็จ (-💎 ${cost.toLocaleString()} เพชร)`
    );
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.saveNow();
    return true;
  }

  updatePlayerData(next: PlayerData, shouldSave = true) {
    const prevClass = this.P.classId;
    const prevFash = this.P.fashion;
    const prevGear = JSON.stringify(this.P.gear);
    const prevApp = JSON.stringify(this.P.appearance);
    const prevPetAcq = Boolean(this.P.pet?.acquired);
    const prevPetLv = Math.max(1, Math.floor(this.P.pet?.lv || 1));
    const prevPetTier = getPetClassTier(prevPetLv);
    this.P = sanitizePlayerState(next, next.username, next.slotIndex);
    const nextPetAcq = Boolean(this.P.pet?.acquired);
    const nextPetLv = Math.max(1, Math.floor(this.P.pet?.lv || 1));
    const nextPetTier = getPetClassTier(nextPetLv);
    if (prevPetAcq !== nextPetAcq || prevPetTier !== nextPetTier || prevPetLv !== nextPetLv) {
      this.syncPetRig(!prevPetAcq && nextPetAcq);
    }
    if (prevClass !== this.P.classId || prevApp !== JSON.stringify(this.P.appearance)) {
      this.rebuildPlayerCharacter();
      this.syncSelfToServer(true);
    } else if (prevFash !== this.P.fashion || prevGear !== JSON.stringify(this.P.gear)) {
      this.refreshAppearance();
      this.syncSelfToServer(true);
    }
    this.callbacks.onPlayerUpdate({ ...this.P });
    if (shouldSave) this.save();
  }

  save = () => {
    if (this.disposed || this.suppressSave) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.saveNow(), 350);
  };

  flushSnapshot(): PlayerData {
    void this.saveNow(true);
    return sanitizePlayerState({ ...this.P }, this.P.username, this.P.slotIndex);
  }

  async flushAndSaveAsync(keepalive = true): Promise<PlayerData> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    const savePromise = this.saveNow(keepalive);
    await Promise.race([
      savePromise,
      new Promise<void>((resolve) => window.setTimeout(resolve, 1800)),
    ]);
    return sanitizePlayerState({ ...this.P }, this.P.username, this.P.slotIndex);
  }

  saveNow(keepalive = false): Promise<void> {
    if (this.disposed || this.suppressSave) return Promise.resolve();
    this.P.pos = {
      x: Number(this.pl.position.x.toFixed(2)),
      z: Number(this.pl.position.z.toFixed(2)),
    };
    this.P.cp = calcCP(this.P);
    this.P.clientTs = Date.now();
    this.callbacks.onSyncState('saving');
    if (keepalive) {
      saveCharacterSlotKeepalive(this.uid, this.P.slotIndex, this.P, this.serverId);
    }
    const tasks: Promise<unknown>[] = [
      saveCharacterSlot(this.uid, this.P.slotIndex, this.P, this.serverId, { keepalive }),
    ];
    if (keepalive) {
      tasks.push(Promise.resolve(syncLeaderboardEntry(this.uid, this.P, this.serverId, true)));
    }
    return Promise.allSettled(tasks).then((results) => {
      const saveOk = results[0]?.status === 'fulfilled';
      if (!this.disposed) this.callbacks.onSyncState(saveOk ? 'ok' : 'error');
    });
  }

  // ==================== NETWORKING ====================
  buildPresencePayload(): WsPlayerPayload {
    const d = this.getDerivedStats();
    this.P.cp = calcCP(this.P);
    const maxPlus = Math.max(...GEAR_PARTS.map((p) => this.P.gear[p.key] || 0));
    return {
      uid: this.uid,
      username: this.P.username,
      classId: this.P.classId,
      lv: this.P.lv,
      cp: this.P.cp,
      fashion: this.P.fashion,
      appearance: this.P.appearance,
      gearMaxPlus: maxPlus,
      hp: Math.max(0, Math.ceil(this.P.hp)),
      maxHp: d.maxHp,
      gold: Math.max(0, Math.floor(this.P.gold || 0)),
      st: Math.max(0, Math.floor(this.P.st || 0)),
      map: this.P.map,
      x: Number(this.pl.position.x.toFixed(2)),
      y: Number(this.pl.position.y.toFixed(2)),
      z: Number(this.pl.position.z.toFixed(2)),
      ry: Number(this.pl.rotation.y.toFixed(2)),
      isDead: this.isDead,
      lastSeen: sNow(),
    };
  }

  handleIncomingFx(fx: Partial<WsFxPayload> & Record<string, unknown>) {
    if (!fx || fx.uid === this.uid || this.dungeonActive) return;
    const nowRef = Math.max(sNow(), worldSocket.now());
    if (fx.ts && nowRef - Number(fx.ts) > 5000) return;
    if (fx.map !== undefined && Number(fx.map) !== this.P.map) return;

    const p = new THREE.Vector3(Number(fx.x || 0), Number(fx.y || 0), Number(fx.z || 0));
    const q = new THREE.Vector3(
      fx.tx !== null && fx.tx !== undefined ? Number(fx.tx) : p.x,
      fx.ty !== null && fx.ty !== undefined ? Number(fx.ty) : p.y,
      fx.tz !== null && fx.tz !== undefined ? Number(fx.tz) : p.z
    );
    const rClass: ClassId =
      fx.classId === 'mage' || fx.classId === 'assassin' || fx.classId === 'swordsman'
        ? fx.classId
        : 'swordsman';

    const rTierRaw = Number(fx.classTier || 1);
    const rTier: 1 | 2 | 3 = rTierRaw >= 3 ? 3 : rTierRaw === 2 ? 2 : 1;

    const rp = typeof fx.uid === 'string' ? this.remotePlayers[fx.uid] : undefined;
    if (rp) {
      if (typeof fx.ry === 'number') rp.ry = fx.ry;
      if (fx.isEvade) {
        rp.evadeTimer = 0.24;
      } else if (fx.isBasic) {
        rp.attackDuration = Math.max(0.18, Number(fx.dur) || 0.28);
        rp.attackTimer = rp.attackDuration;
        rp.comboStep = Number(fx.comboStep) || 0;
      } else if (fx.anim) {
        rp.skillAnim = fx.anim as SkillAnimKind;
        rp.skillDuration = Math.max(0.28, Number(fx.dur) || 0.4);
        rp.skillTimer = rp.skillDuration;
      }
    }

    if (fx.type === 'mage_proj') {
      this.vfx.mageProjectile(p, q, Number(fx.c) || 0x38bdf8);
    } else {
      const fxType = String(fx.type || 'arc');
      const fxCol = Number(fx.c) || 0x66ffcc;
      this.vfx.renderSkillVisual(fxType, fxCol, p, q, Number(fx.ry || 0), true, rClass, rTier);
      if (
        rClass === 'assassin' &&
        (fxType === 'flurry' ||
          fxType === 'a_lv30' ||
          fxType === 'storm' ||
          fxType === 'tempest' ||
          fxType === 'imperium' ||
          fxType === 'eternity')
      ) {
        this.spawnAssassinShadowClones(p, q, fxType === 'flurry' || fxType === 'a_lv30' ? 2 : 4, fxCol, rTier >= 3 ? 9 : 7);
      }
    }
  }

  handleIncomingPvpHit(hitVal: Partial<WsPvpHitPayload> & Record<string, unknown>) {
    if (!hitVal || this.isDead || this.isSwitchingMap) return;
    if (hitVal.fromUid === this.uid) return;
    const duelPartnerUid = this.getDuelPartnerUid();
    const isDuelHit = this.isInActiveDuelFight() && hitVal.fromUid === duelPartnerUid;
    if (!isDuelHit) {
      if (this.dungeonActive || !this.isPvpActiveHere() || MAPS[this.P.map]?.isTown) return;
    }
    const hitId = typeof hitVal.hitId === 'string' ? hitVal.hitId : '';
    if (hitId) {
      if (this.seenPvpHitIds.has(hitId)) return;
      this.seenPvpHitIds.add(hitId);
      if (this.seenPvpHitIds.size > 400) {
        const first = this.seenPvpHitIds.values().next().value;
        if (first) this.seenPvpHitIds.delete(first);
      }
    }
    const nowRef = Math.max(sNow(), worldSocket.now());
    if (hitVal.ts && nowRef - Number(hitVal.ts) > 6000) return;

    const attackerName = sanitizeUsername(hitVal.fromName) || 'ผู้เล่นอื่น';
    this.lastPvpAttacker = {
      uid: String(hitVal.fromUid || ''),
      name: attackerName,
    };
    this.hurt(Math.max(1, Math.min(500000, Number(hitVal.dmg) || 10)), `⚔️ ${attackerName}`, {
      isPvp: true,
      armorPenPct: Math.max(0, Number(hitVal.armorPenPct) || 0),
      accuracy: Number.isFinite(Number(hitVal.accuracy)) ? Number(hitVal.accuracy) : 95,
    });
  }

  bindNetwork() {
    this.cleanupServerListeners();

    const initialPresence = this.buildPresencePayload();
    worldSocket.setWorldHandlers({
      onWorldSnapshot: (snap) => {
        if (this.disposed || this.dungeonActive || snap.serverId !== this.serverId) return;
        if (snap.mapIdx !== this.P.map) return;

        snap.players.forEach((plInfo) => {
          if (!plInfo || plInfo.uid === this.uid || plInfo.map !== this.P.map) return;
          const record = plInfo as unknown as Record<string, unknown>;
          if (!this.remotePlayers[plInfo.uid]) this.createRemoteCharacter(plInfo.uid, record);
          else {
            const rp = this.remotePlayers[plInfo.uid];
            rp.lastWsAt = Date.now();
            rp.tx = finiteNum(plInfo.x, rp.tx);
            rp.tz = finiteNum(plInfo.z, rp.tz);
            rp.ty = finiteNum(plInfo.y, rp.ty);
            rp.ry = finiteNum(plInfo.ry, rp.ry);
            this.updateRemoteVisuals(rp, record);
          }
        });

        snap.drops.forEach((drop) => {
          if (!drop || !drop.id || this.claimedDropHistory.has(drop.id)) return;
          this.createDropVisual(drop.id, drop as unknown as Record<string, unknown>);
        });

        Object.entries(snap.chests || {}).forEach(([idxStr, st]) => {
          const idx = Number(idxStr);
          const c = this.chests[idx];
          if (!c || !st) return;
          const isOpen = Boolean(st.opened) && Number(st.respawnAt || 0) > Date.now();
          c.opened = isOpen;
          c.claiming = false;
          c.respawnAt = isOpen ? Number(st.respawnAt) : 0;
          c.g.visible = !isOpen;
        });

        Object.entries(snap.mobs || {}).forEach(([mobId, mData]) => {
          this.applyRemoteMobUpdate(mobId, mData as unknown as Record<string, unknown>);
        });
      },
      onPlayerUpsert: (plInfo) => {
        if (this.disposed || this.dungeonActive || !plInfo || plInfo.uid === this.uid) return;
        if (plInfo.map !== this.P.map) {
          this.removeRemotePlayerByUid(plInfo.uid);
          return;
        }
        const record = plInfo as unknown as Record<string, unknown>;
        if (!this.remotePlayers[plInfo.uid]) {
          this.createRemoteCharacter(plInfo.uid, record);
        } else {
          const rp = this.remotePlayers[plInfo.uid];
          rp.lastWsAt = Date.now();
          rp.tx = finiteNum(plInfo.x, rp.tx);
          rp.tz = finiteNum(plInfo.z, rp.tz);
          rp.ty = finiteNum(plInfo.y, rp.ty);
          rp.ry = finiteNum(plInfo.ry, rp.ry);
          this.updateRemoteVisuals(rp, record);
        }
      },
      onPlayerRemove: (remUid) => {
        if (remUid) this.removeRemotePlayerByUid(remUid);
      },
      onFx: (fx) => {
        if (!this.disposed) this.handleIncomingFx(fx as unknown as Record<string, unknown>);
      },
      onDropAdded: (mapIdx, drop) => {
        if (this.disposed || this.dungeonActive || mapIdx !== this.P.map || !drop?.id) return;
        if (this.claimedDropHistory.has(drop.id)) return;
        this.createDropVisual(drop.id, drop as unknown as Record<string, unknown>);
      },
      onDropRemoved: (mapIdx, dropId) => {
        if (this.disposed || this.dungeonActive || mapIdx !== this.P.map) return;
        this.removeDropVisual(dropId);
      },
      onChestState: (mapIdx, chestIdx, opened, respawnAt) => {
        if (this.disposed || this.dungeonActive || mapIdx !== this.P.map) return;
        const c = this.chests[chestIdx];
        if (!c) return;
        const isOpen = opened && respawnAt > Date.now();
        c.opened = isOpen;
        c.claiming = false;
        c.respawnAt = isOpen ? respawnAt : 0;
        c.g.visible = !isOpen;
      },
      onMobUpdate: (mapIdx, mob) => {
        if (this.disposed || this.dungeonActive || mapIdx !== this.P.map || !mob?.id) return;
        this.applyRemoteMobUpdate(mob.id, mob as unknown as Record<string, unknown>);
      },
      onBossStatus: (srvId, status) => {
        if (this.disposed || srvId !== this.serverId || !status) return;
        this.bossStatusesByMap[status.mapIdx] = status;
        this.callbacks.onBossStatusMapUpdate?.({ ...this.bossStatusesByMap });
        if (status.mapIdx === this.P.map && !this.dungeonActive) {
          const bossMob = this.enemies.find((x) => x.boss);
          if (bossMob) {
            if (!status.alive && status.respawnAt > Date.now()) {
              bossMob.dead = true;
              bossMob.hp = 0;
              bossMob.respawnAt = status.respawnAt;
              bossMob.g.visible = false;
              bossMob.bar.style.display = 'none';
              bossMob.lbl.style.display = 'none';
            } else if (status.alive && bossMob.dead) {
              bossMob.respawnAt = 0;
            }
          }
        }
      },
      onBossStatusAll: (srvId, statuses) => {
        if (this.disposed || srvId !== this.serverId || !Array.isArray(statuses)) return;
        const mapObj: Record<number, WsBossStatusPayload> = {};
        statuses.forEach((st) => {
          mapObj[st.mapIdx] = st;
        });
        this.bossStatusesByMap = mapObj;
        this.callbacks.onBossStatusMapUpdate?.({ ...this.bossStatusesByMap });
      },
      onPvpHit: (hit) => {
        if (!this.disposed) this.handleIncomingPvpHit(hit as unknown as Record<string, unknown>);
      },
      onPvpKill: (kill) => {
        if (this.disposed || !kill) return;
        const killId =
          typeof kill.killId === 'string' && kill.killId
            ? kill.killId
            : `${kill.killerUid}:${kill.victimUid}:${Math.floor(Date.now() / 1500)}`;
        if (this.seenPvpKillIds.has(killId)) return;
        this.seenPvpKillIds.add(killId);
        if (this.seenPvpKillIds.size > 400) {
          const first = this.seenPvpKillIds.values().next().value;
          if (first) this.seenPvpKillIds.delete(first);
        }
        if (kill.killerUid === this.uid) {
          this.P.pvpKills = Math.min(1000000, Math.max(0, Math.floor(Number(this.P.pvpKills) || 0)) + 1);
          this.callbacks.onPlayerUpdate({ ...this.P });
          this.saveNow();
          syncLeaderboardEntry(this.uid, this.P, this.serverId, true);
          this.callbacks.onToast(
            `🏆 สังหาร ${sanitizeUsername(kill.victimName)} สำเร็จ! (+1 แต้ม PvP · รวม ${this.P.pvpKills})`
          );
        } else {
          this.callbacks.onToast(`⚔️ ${sanitizeUsername(kill.killerName)} ปราบ ${sanitizeUsername(kill.victimName)}!`);
        }
      },
      onTradeInvite: (invite) => {
        if (!this.disposed) this.callbacks.onTradeInvite?.(invite);
      },
      onTradeSession: (session) => {
        if (!this.disposed) this.callbacks.onTradeSession?.(session);
      },
      onTradeComplete: (result) => {
        if (this.disposed) return;
        this.P.gold = Math.max(0, Math.min(1000000000, this.P.gold - result.giveGold + result.receiveGold));
        this.P.st = Math.max(0, Math.min(10000000, this.P.st - result.giveSt + result.receiveSt));
        this.callbacks.onTradeSession?.(null);
        this.callbacks.onTradeComplete?.(result);
        this.callbacks.onPlayerUpdate({ ...this.P });
        this.saveNow();
        this.syncSelfToServer(true);
      },
      onTradeCancelled: (_tradeId, reason) => {
        if (this.disposed) return;
        this.callbacks.onTradeSession?.(null);
        this.callbacks.onToast(`🤝 ${reason}`);
      },
      onTradeNotice: (ok, message) => {
        if (!this.disposed && message) this.callbacks.onToast(`${ok ? '🤝' : '⚠️'} ${message}`);
      },
      onDuelInvite: (invite) => {
        if (!this.disposed) this.callbacks.onDuelInvite?.(invite);
      },
      onDuelState: (duel) => {
        if (this.disposed) return;
        const prevPhase = this.activeDuel?.phase;
        if (duel.phase === 'ended') {
          this.activeDuel = null;
          this.isDead = false;
          this.pvpTargetUid = null;
          const mhp = computeDerivedStats(this.P, this.buff).maxHp;
          this.P.hp = mhp;
          this.callbacks.onDuelState?.(duel);
          this.callbacks.onPlayerUpdate({ ...this.P });
          this.syncSelfToServer(true);
          sfx(duel.winnerUid === this.uid ? 'levelup' : 'hurt');
          if (duel.winnerUid === this.uid) {
            this.callbacks.onToast(`🏆 ชนะการประลอง PvP 1-1! (${duel.reason || 'ชนะ'})`);
          } else if (duel.winnerUid) {
            const wName = duel.p1.uid === duel.winnerUid ? duel.p1.name : duel.p2.name;
            this.callbacks.onToast(`⚔️ ${wName} เป็นผู้ชนะในการประลอง 1-1 (${duel.reason || ''})`);
          } else {
            this.callbacks.onToast(`🤝 เสมอในการประลอง 1-1 (${duel.reason || ''})`);
          }
          return;
        }
        this.activeDuel = duel;
        const partnerUid = duel.p1.uid === this.uid ? duel.p2.uid : duel.p1.uid;
        if (prevPhase !== duel.phase) {
          if (duel.phase === 'countdown') {
            this.isDead = false;
            this.autoOn = false;
            this.autoMove = null;
            this.callbacks.onAutoStateChange(false);
            this.P.hp = computeDerivedStats(this.P, this.buff).maxHp;
            this.pvpTargetUid = partnerUid;
            this.target = null;
            this.callbacks.onPlayerUpdate({ ...this.P });
            this.syncSelfToServer(true);
            sfx('countdown');
            this.callbacks.onToast('⚔️ ตอบรับการประลอง 1-1 แล้ว! เตรียมตัวนับถอยหลัง 5 วินาที...');
          } else if (duel.phase === 'active') {
            this.pvpTargetUid = partnerUid;
            this.target = null;
            sfx('dungeon_start');
            this.callbacks.onToast('🔥 เริ่มการประลอง PvP 1-1! เวลา 3:00 นาที!');
          }
        }
        this.callbacks.onDuelState?.(duel);
      },
      onDuelNotice: (ok, message) => {
        if (!this.disposed && message) this.callbacks.onToast(`${ok ? '⚔️' : '⚠️'} ${message}`);
      },
      onRuntimeUpdate: (runtime) => {
        if (this.disposed || !runtime) return;
        const mult = runtime.multipliers?.[this.serverId];
        if (mult) this.setServerMultipliers(mult);
        (runtime.bossSpawns || []).forEach((order) => {
          if (order && order.serverId === this.serverId) {
            this.activeBossOrders[order.mapIdx] = order;
          }
        });
      },
      onAnnouncement: (ann) => {
        if (this.disposed || !ann) return;
        this.callbacks.onAnnouncement?.(ann);
      },
      onBossSpawn: (order) => {
        if (this.disposed || !order || order.serverId !== this.serverId) return;
        this.activeBossOrders[order.mapIdx] = order;
        if (order.mapIdx === this.P.map) {
          this.applyAdminBossSpawn(order);
        } else {
          const mapLabel = MAPS[order.mapIdx]?.n || `โซน ${order.mapIdx}`;
          this.callbacks.onToast(`👑 บอส ${order.bossName} ถูกปล่อยที่ ${mapLabel} แล้ว!`);
        }
      },
      onPlayerPatch: (patch) => {
        if (this.disposed || !patch || this.appliedPatchIds.has(patch.id)) return;
        this.appliedPatchIds.add(patch.id);
        const next = applyAdminPatchToPlayerData(this.P, patch);
        this.updatePlayerData(next, false);
        this.saveNow();
        this.syncSelfToServer(true);
        ackPlayerPatchesApi([patch.id], this.P.username).catch(() => {});
        this.callbacks.onToast(patch.note || '🎁 ได้รับการปรับปรุงตัวละครจากผู้ดูแลระบบ');
      },
      onBanned: (reason) => {
        this.suppressSave = true;
        if (this.saveTimer) {
          clearTimeout(this.saveTimer);
          this.saveTimer = null;
        }
        if (this.autoSaveTimer) {
          clearInterval(this.autoSaveTimer);
          this.autoSaveTimer = null;
        }
        if (this.disposed) return;
        this.callbacks.onBanned?.(reason || 'บัญชีถูกระงับการใช้งานโดยผู้ดูแลระบบ');
      },
      onServerReset: (message) => {
        this.suppressSave = true;
        if (this.saveTimer) {
          clearTimeout(this.saveTimer);
          this.saveTimer = null;
        }
        if (this.autoSaveTimer) {
          clearInterval(this.autoSaveTimer);
          this.autoSaveTimer = null;
        }
        if (this.disposed) return;
        this.callbacks.onServerReset?.(message);
      },
    });
    const lastRuntime = worldSocket.getLastRuntime();
    if (lastRuntime) {
      const mCfg = lastRuntime.multipliers?.[this.serverId];
      if (mCfg) this.setServerMultipliers(mCfg);
      (lastRuntime.bossSpawns || []).forEach((order) => {
        if (order && order.serverId === this.serverId) {
          this.activeBossOrders[order.mapIdx] = order;
        }
      });
      if (lastRuntime.announcement && lastRuntime.announcement.expiresAt > Date.now()) {
        this.callbacks.onAnnouncement?.(lastRuntime.announcement);
      }
    }
    worldSocket.joinWorld(this.serverId, initialPresence);
    worldSocket.requestMapSnapshot(this.P.map);
    this.syncSelfToServer(true);
  }

  syncSelfToServer(force = false) {
    if (this.disposed) return;
    const now = performance.now();
    if (!force && now - this.lastNetPush < 95) return;
    this.lastNetPush = now;
    const payload = this.buildPresencePayload();
    worldSocket.sendPresence(payload);
    const wallNow = Date.now();
    if (force || wallNow - this.lastFirestorePresenceAt >= 10000) {
      this.lastFirestorePresenceAt = wallNow;
      upsertFirestoreOnlinePlayer(this.serverId, this.uid, {
        name: this.P.username,
        lv: this.P.lv,
        cp: this.P.cp,
        map: MAPS[this.P.map]?.n || MAPS[0].n,
        mapIdx: this.P.map,
        classId: this.P.classId,
      }).catch(() => {});
    }
  }

  parseRemoteAppearance(info: Record<string, unknown>) {
    const raw = info.appearance as Record<string, unknown> | undefined;
    if (!raw || typeof raw !== 'object') return undefined;
    return {
      skinTone: typeof raw.skinTone === 'string' ? raw.skinTone : '#f3c6a5',
      hairColor: typeof raw.hairColor === 'string' ? raw.hairColor : '#2c221e',
      hairStyle: Math.max(0, Math.min(2, Number(raw.hairStyle) || 0)),
      accentColor: typeof raw.accentColor === 'string' ? raw.accentColor : '#38bdf8',
    };
  }

  createRemoteCharacter(uid: string, info: Record<string, unknown>) {
    if (this.remotePlayers[uid]) {
      this.updateRemoteVisuals(this.remotePlayers[uid], info);
      return;
    }
    const classId: ClassId =
      info.classId === 'mage' || info.classId === 'assassin' || info.classId === 'swordsman'
        ? info.classId
        : 'swordsman';
    const fashionId = typeof info.fashion === 'string' ? info.fashion : 'f0';
    const appearance = this.parseRemoteAppearance(info);
    const appearanceKey = JSON.stringify(appearance || null);
    const gearMaxPlus = Math.max(0, Math.min(15, Number(info.gearMaxPlus) || 0));
    const rig = createCharacterRig(classId, appearance, fashionId, gearMaxPlus);
    rig.root.position.set(Number(info.x || 0), Number(info.y || 0), Number(info.z || 0));
    rig.root.rotation.y = Number(info.ry || 0);
    this.scene.add(rig.root);

    const tagEl = document.createElement('div');
    tagEl.className = 'p-tag';
    tagEl.setAttribute('data-ui-block', 'true');
    tagEl.style.cssText =
      'position:fixed;transform:translate(-50%,-100%);pointer-events:auto;cursor:pointer;display:none;z-index:6;text-align:center;min-width:86px;padding:2px 6px;border-radius:8px;transition:transform 0.12s;';
    tagEl.innerHTML =
      '<div class="pname" style="font-size:11px;font-weight:700;text-shadow:0 1px 3px #000;white-space:nowrap;margin-bottom:2px"></div>' +
      '<div class="pbar" style="width:64px;height:5px;margin:0 auto;background:#000a;border:1px solid #fff3;border-radius:4px;overflow:hidden"><i style="display:block;height:100%;background:linear-gradient(90deg,#ff3b5c,#ff9a5c)"></i></div>';
    tagEl.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      const targetRp = this.remotePlayers[uid];
      if (targetRp) this.selectRemotePlayer(targetRp);
    });
    this.overlayLayer.appendChild(tagEl);

    const rp: RemotePlayerEntity = {
      uid,
      rig,
      tagEl,
      barFill: tagEl.querySelector('i')!,
      nameEl: tagEl.querySelector('.pname')!,
      data: info,
      tx: finiteNum(info.x, 0),
      tz: finiteNum(info.z, 0),
      ty: finiteNum(info.y, 0),
      ry: finiteNum(info.ry, 0),
      walkPhase: 0,
      hitT: 0,
      classId,
      fashionId,
      appearanceKey,
      gearMaxPlus,
      isDead: Boolean(info.isDead) || Number(info.hp ?? 1) <= 0,
      attackTimer: 0,
      attackDuration: 0.28,
      comboStep: 0,
      skillTimer: 0,
      skillDuration: 0.35,
      skillAnim: 'slash',
      evadeTimer: 0,
      idleTimer: 0,
      lastWsAt: Date.now(),
    };
    this.remotePlayers[uid] = rp;
    this.updateRemoteVisuals(rp, info);
  }

  selectRemotePlayer(rp: RemotePlayerEntity) {
    if (!rp) return;
    if (this.isPvpTargetValid(rp)) {
      this.pvpTargetUid = rp.uid;
      this.target = null;
    }
    this.callbacks.onSelectRemotePlayer?.({
      uid: rp.uid,
      name: sanitizeUsername(rp.data.username) || 'ผู้เล่น',
      lv: Math.max(1, Number(rp.data.lv || 1)),
      cp: Math.max(0, Number(rp.data.cp || 100)),
      classId: rp.classId,
      hp: Math.max(0, Math.ceil(Number(rp.data.hp || 100))),
      maxHp: Math.max(1, Math.ceil(Number(rp.data.maxHp || 100))),
      mapIdx: this.P.map,
      serverId: this.serverId,
    });
  }

  updateRemoteVisuals(rp: RemotePlayerEntity, info: Record<string, unknown>) {
    const classId: ClassId =
      info.classId === 'mage' || info.classId === 'assassin' || info.classId === 'swordsman'
        ? info.classId
        : rp.classId;
    const fId = typeof info.fashion === 'string' ? info.fashion : 'f0';
    const appearance = this.parseRemoteAppearance(info);
    const appearanceKey = JSON.stringify(appearance || null);
    const gearMaxPlus = Math.max(0, Math.min(15, Number(info.gearMaxPlus) || 0));

    if (rp.classId !== classId || rp.appearanceKey !== appearanceKey) {
      const prevPos = rp.rig.root.position.clone();
      const prevRotY = rp.rig.root.rotation.y;
      this.scene.remove(rp.rig.root);
      rp.rig.dispose();
      rp.classId = classId;
      rp.appearanceKey = appearanceKey;
      rp.fashionId = fId;
      rp.gearMaxPlus = gearMaxPlus;
      rp.rig = createCharacterRig(classId, appearance, fId, gearMaxPlus);
      rp.rig.root.position.copy(prevPos);
      rp.rig.root.rotation.y = prevRotY;
      this.scene.add(rp.rig.root);
    } else if (rp.fashionId !== fId || rp.gearMaxPlus !== gearMaxPlus) {
      rp.fashionId = fId;
      rp.gearMaxPlus = gearMaxPlus;
      rebuildRigFashionAura(rp.rig, fId, gearMaxPlus);
    }

    const prevHp = Number(rp.data?.hp ?? 100);
    const hp = Math.max(0, finiteNum(info.hp, prevHp));
    if (hp < prevHp) {
      rp.hitT = 0.18;
    }
    rp.isDead = Boolean(info.isDead) || hp <= 0;
    rp.rig.root.visible = true;
    rp.data = info;
    if (rp.isDead && this.pvpTargetUid === rp.uid) {
      this.pvpTargetUid = null;
    }
    const isPvp = this.isPvpActiveHere();
    const lv = Math.max(1, Math.min(MAX_LEVEL, Number(info.lv || 1)));
    const mhp = Math.max(1, finiteNum(info.maxHp, 100 + lv * 25));
    const cp = Number(info.cp || 100);
    const safeName = sanitizeUsername(info.username) || 'ผู้เล่น';
    const clsIcon = rp.classId === 'mage' ? '🔮' : rp.classId === 'assassin' ? '🗡️' : '⚔️';
    if (rp.isDead) {
      rp.nameEl.textContent = `💀 ${safeName} (หมดสติ)`;
      rp.nameEl.style.color = '#fda4af';
      rp.barFill.style.width = '0%';
    } else {
      rp.nameEl.textContent = `${isPvp ? '⚔️ ' : ''}${clsIcon} ${safeName} · CP ${cp}`;
      rp.nameEl.style.color = isPvp ? '#ff7a90' : '#80f5b0';
      rp.barFill.style.width = Math.max(0, Math.min(100, (hp / mhp) * 100)) + '%';
    }
  }

  removeRemotePlayerByUid(uid: string) {
    const rp = this.remotePlayers[uid];
    if (rp) {
      this.scene.remove(rp.rig.root);
      rp.rig.dispose();
      if (rp.tagEl.parentNode) rp.tagEl.parentNode.removeChild(rp.tagEl);
      delete this.remotePlayers[uid];
    }
    if (this.pvpTargetUid === uid) this.pvpTargetUid = null;
  }

  clearRemotePlayers() {
    Object.keys(this.remotePlayers).forEach((uid) => this.removeRemotePlayerByUid(uid));
  }

  reloadRemotePlayersForMap() {
    this.clearRemotePlayers();
    if (this.dungeonActive) return;
    worldSocket.requestMapSnapshot(this.P.map);
  }

  // ==================== MAP & WORLD BUILDING ====================
  buildMap(i: number) {
    const token = ++this.mapBuildToken;
    this.cleanupMobListeners();
    this.cleanupDropListeners();
    this.cleanupChestListeners();
    this.cleanupSceneListener();
    this.clearDrops();
    this.clearAllEnemies();
    this.clearGates();
    this.clearDungeonBarrier();
    this.vfx.clear();
    if (this.townController) {
      this.townController.dispose();
      this.townController = null;
    }
    this.lastNearbyNpcId = '';
    this.callbacks.onNearbyNpcChange?.(null);

    if (this.mapG) {
      this.scene.remove(this.mapG);
      disposeSceneBranch(this.mapG);
      this.mapG = null;
    }
    if (this.wx) {
      this.scene.remove(this.wx);
      disposeSceneBranch(this.wx);
      this.wx = null;
    }
    if (this.wxAux) {
      this.scene.remove(this.wxAux);
      disposeSceneBranch(this.wxAux);
      this.wxAux = null;
    }
    this.clearShadowClones();

    this.mapG = new THREE.Group();
    const m = MAPS[i] || MAPS[0];
    this.scene.background = new THREE.Color(m.sky);
    this.scene.fog = new THREE.FogExp2(m.sky, m.isTown ? 0.0042 : 0.0052);
    this.hemi.color.setHex(m.sky).lerp(new THREE.Color(0xffffff), 0.6);
    this.hemi.groundColor.setHex(m.g).lerp(new THREE.Color(0xffffff), 0.15);
    this.sun.color.setHex(SUNC[i] ?? SUNC[0]);
    this.rimLight.color.setHex(SUNC[i] ?? SUNC[0]);
    const skyUni = (this.skyDome.material as THREE.ShaderMaterial).uniforms;
    skyUni.top.value.setHex(m.sky).multiplyScalar(0.85);
    skyUni.hor.value.setHex(m.sky).lerp(new THREE.Color(0xffffff), 0.35);
    skyUni.uCloudColor.value
      .setHex(m.sky)
      .lerp(new THREE.Color(SUNC[i] ?? SUNC[0]), 0.35)
      .lerp(new THREE.Color(0xffffff), 0.35);
    skyUni.stars.value = STARS[i] ?? 0;

    if (m.isTown) {
      this.CAMPS = [];
      this.chests = [];
      this.townController = buildUndergroundTown(
        this.mapG,
        this.overlayLayer,
        {
          cobbleTex: this.cobbleTex,
          groundBumpTex: this.groundBumpTex,
          waterTex: this.waterTex,
        },
        this.isSoftwareGl,
        (kind) => this.handleNpcClick(kind)
      );
    } else if (m.isArena) {
      this.CAMPS = [];
      this.chests = [];
      this.LAIR = { x: 0, z: -24 };
      buildArenaEnvironment(this.mapG, this.cobbleTex, this.isSoftwareGl);
    } else {
      const combatIdx = Math.max(0, i - 1);
      const gg = new THREE.PlaneGeometry(340, 340, 88, 88);
      gg.rotateX(-Math.PI / 2);
      const ps = gg.attributes.position;
      const cl: number[] = [];
      const bc = new THREE.Color(m.g);
      const shoreCol = new THREE.Color(getBiomeShoreColor(combatIdx));
      const tc = new THREE.Color();
      for (let k = 0; k < ps.count; k++) {
        const x = ps.getX(k);
        const z = ps.getZ(k);
        const h = this.hAt(x, z);
        ps.setY(k, h);
        let pondBlend = 0;
        for (const o of PON) {
          const distP = Math.hypot(x - o[0], z - o[1]);
          if (distP < o[2] + 3.2) {
            pondBlend = Math.max(pondBlend, Math.min(1, (o[2] + 3.2 - distP) / 4.2));
          }
        }
        tc.copy(bc).multiplyScalar(0.84 + 0.16 * Math.sin(x * 0.25) * Math.cos(z * 0.27) + h * 0.05);
        if (pondBlend > 0) tc.lerp(shoreCol, pondBlend * 0.72);
        cl.push(tc.r, tc.g, tc.b);
      }
      gg.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
      gg.computeVertexNormals();
      const groundMesh = new THREE.Mesh(
        gg,
        new THREE.MeshStandardMaterial({
          map: this.groundTex,
          vertexColors: true,
          roughness: 0.88,
          metalness: 0.04,
          bumpMap: this.groundBumpTex,
          bumpScale: 0.085,
        })
      );
      groundMesh.receiveShadow = true;
      this.mapG.add(groundMesh);

      this.CAMPS = [];
      const rings = [
        { count: 4, minR: 14, spanR: 8, offset: 0.25 },
        { count: 8, minR: 34, spanR: 16, offset: 0.48 },
        { count: 12, minR: 64, spanR: 26, offset: 0.17 },
      ];
      rings.forEach((rg, rIdx) => {
        for (let k = 0; k < rg.count; k++) {
          const a = (k / rg.count) * Math.PI * 2 + combatIdx * 0.31 + rg.offset;
          const r = rg.minR + ((k * 7 + rIdx * 5 + combatIdx * 3) % rg.spanR);
          let cx = Math.cos(a) * r;
          let cz = Math.sin(a) * r;
          for (const o of PON) {
            const distP = Math.hypot(cx - o[0], cz - o[1]);
            if (distP < o[2] + 3) {
              const pushA = Math.atan2(cz - o[1], cx - o[0]);
              cx = o[0] + Math.cos(pushA) * (o[2] + 4);
              cz = o[1] + Math.sin(pushA) * (o[2] + 4);
            }
          }
          this.CAMPS.push({ x: Number(cx.toFixed(2)), z: Number(cz.toFixed(2)) });
        }
      });
      const la = combatIdx * 1.3 + 0.5;
      this.LAIR = { x: Number((Math.cos(la) * 72).toFixed(2)), z: Number((Math.sin(la) * 72).toFixed(2)) };

      const mapRng = createSeededRng(0x517cc1b7 ^ (combatIdx * 2654435761));
      buildBiomeEnvironment({
        combatIdx,
        mapG: this.mapG,
        barkTex: this.barkTex,
        waterTex: this.waterTex,
        ponds: PON,
        camps: this.CAMPS,
        lair: this.LAIR,
        hAt: this.hAt,
        rng: mapRng,
        isSoftwareGl: this.isSoftwareGl,
      });

      // Deterministic biome-tinted grass/ground tufts clear of ponds
      const grassColors = [
        0x4eb849, 0x265938, 0xb59558, 0x7cc8e0, 0x543228, 0x6a8224, 0x5e6e8a, 0x9a4cd4, 0x436e5e, 0x4b2978, 0x6e624d, 0xd4c89a, 0x5c182a, 0x7a6a4e, 0xd8c37a,
      ];
      const gN = combatIdx === 4 || combatIdx === 2 ? 750 : 1300;
      const gd = new THREE.Object3D();
      const gI = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.075, 0.78, 3),
        new THREE.MeshStandardMaterial({
          color: grassColors[combatIdx % grassColors.length],
          roughness: 0.9,
          metalness: 0,
        }),
        gN
      );
      let gCount = 0;
      for (let k = 0; k < gN; k++) {
        const a = mapRng() * 6.283;
        const r = 6 + Math.sqrt(mapRng()) * 108;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (PON.some((o) => Math.hypot(x - o[0], z - o[1]) < o[2] + 0.6)) continue;
        const sc = 0.7 + mapRng() * 1.1;
        gd.position.set(x, this.hAt(x, z) + 0.3, z);
        gd.rotation.set((mapRng() - 0.5) * 0.4, mapRng() * 6.28, (mapRng() - 0.5) * 0.4);
        gd.scale.set(sc, sc * (0.8 + mapRng() * 0.8), sc);
        gd.updateMatrix();
        gI.setMatrixAt(gCount++, gd.matrix);
      }
      gI.count = gCount;
      gI.computeBoundingSphere();
      gI.receiveShadow = true;
      this.mapG.add(gI);

      // Chests
      this.chests = [];
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * 6.28 + combatIdx * 0.5;
        const r = 12 + ((k * 19 + combatIdx * 11) % 85);
        const x = Number((Math.cos(a) * r).toFixed(2));
        const z = Number((Math.sin(a) * r).toFixed(2));
        const ch = new THREE.Group();
        const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 8, 8, 1, true), addm(0xffd23a));
        bm.position.y = 4;
        bm.material.opacity = 0.35;
        const box1 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.8), new THREE.MeshStandardMaterial({ color: 0x7a4a22, roughness: 0.75 }));
        box1.position.y = 0.35;
        const lid = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.2, 0.85), new THREE.MeshStandardMaterial({ color: 0xf2c94c, metalness: 0.9, roughness: 0.25 }));
        lid.position.y = 0.75;
        ch.add(box1, lid, bm);
        ch.position.set(x, this.hAt(x, z), z);
        ch.rotation.y = k * 0.9;
        this.mapG.add(ch);
        this.chests.push({ idx: k, g: ch, x, z, opened: false, claiming: false, respawnAt: 0 });
      }
    }

    this.buildGates(i);
    this.scene.add(this.mapG);
    this.initWx(i);
    startAmbience(i, () => !this.disposed && !this.dungeonActive);
    this.initSharedServerMobs(i, token);
    worldSocket.requestMapSnapshot(i);
    this.reloadRemotePlayersForMap();
    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.cam);
      } catch {
        // ignore shader precompile warning
      }
    }
    this.drawMM();
  }

  private getWeatherProfile(mapIdx: number) {
    // Authentic per-map atmospheric FX: snow only in ice regions, warm pollen/fireflies/spores/embers/rain elsewhere
    type WxKind = 'snow' | 'rain' | 'ember' | 'spore' | 'mote' | 'sand';
    const profiles: {
      col: number;
      auxCol: number;
      size: number;
      auxSize: number;
      vx: number;
      vy: number;
      vz: number;
      op: number;
      kind: WxKind;
    }[] = [
      { col: 0x38bdf8, auxCol: 0x7dd3fc, size: 0.24, auxSize: 0.16, vx: 0.08, vy: 0.18, vz: 0.06, op: 0.55, kind: 'mote' }, // 0 Town
      { col: 0xd9f99d, auxCol: 0xfef08a, size: 0.22, auxSize: 0.16, vx: 0.45, vy: 0.12, vz: 0.25, op: 0.62, kind: 'mote' }, // 1 Starter Meadow (pollen/light spores, NO snow)
      { col: 0xa3e635, auxCol: 0x34d399, size: 0.28, auxSize: 0.18, vx: 0.35, vy: 0.22, vz: 0.22, op: 0.72, kind: 'mote' }, // 2 Deep Forest (fireflies)
      { col: 0xfbbf24, auxCol: 0xfde68a, size: 0.24, auxSize: 0.35, vx: 4.8, vy: -0.35, vz: 1.6, op: 0.58, kind: 'sand' }, // 3 Burning Desert (sandstorm)
      { col: 0xe0f2fe, auxCol: 0xffffff, size: 0.34, auxSize: 0.2, vx: 0.75, vy: -2.6, vz: 0.45, op: 0.85, kind: 'snow' }, // 4 Eternal Ice Cave (snowflakes)
      { col: 0xff6a1a, auxCol: 0xfef08a, size: 0.32, auxSize: 0.22, vx: 0.4, vy: 3.1, vz: 0.2, op: 0.85, kind: 'ember' }, // 5 Lava Castle (rising embers)
      { col: 0x84cc16, auxCol: 0x4ade80, size: 0.36, auxSize: 0.24, vx: 0.22, vy: 0.9, vz: 0.18, op: 0.72, kind: 'spore' }, // 6 Poison Swamp (rising spores)
      { col: 0x93c5fd, auxCol: 0xfef08a, size: 0.38, auxSize: 0.26, vx: -1.8, vy: -11.5, vz: 0.9, op: 0.78, kind: 'rain' }, // 7 Lightning Peak (storm rain + lightning)
      { col: 0xf0abfc, auxCol: 0x67e8f9, size: 0.28, auxSize: 0.2, vx: 0.25, vy: 0.45, vz: 0.15, op: 0.78, kind: 'mote' }, // 8 Crystal Forest
      { col: 0x5eead4, auxCol: 0x99f6e4, size: 0.3, auxSize: 0.22, vx: 0.15, vy: 0.3, vz: 0.12, op: 0.65, kind: 'spore' }, // 9 Ruined City
      { col: 0xc084fc, auxCol: 0x7dd3fc, size: 0.3, auxSize: 0.18, vx: 0.28, vy: 0.75, vz: 0.2, op: 0.8, kind: 'mote' }, // 10 Ether Horizon
      { col: 0xd6d3d1, auxCol: 0x5ce1ff, size: 0.26, auxSize: 0.18, vx: 0.55, vy: -0.5, vz: 0.25, op: 0.62, kind: 'sand' }, // 11 Dragon Graveyard
      { col: 0xfef08a, auxCol: 0xffffff, size: 0.3, auxSize: 0.2, vx: 0.18, vy: 0.55, vz: 0.12, op: 0.78, kind: 'mote' }, // 12 Fallen Heaven Temple
      { col: 0xff2a55, auxCol: 0xfb923c, size: 0.32, auxSize: 0.22, vx: 0.45, vy: 2.4, vz: 0.25, op: 0.85, kind: 'ember' }, // 13 Eternal Hell
      { col: 0xfb923c, auxCol: 0xfef08a, size: 0.26, auxSize: 0.18, vx: 0.25, vy: 1.1, vz: 0.15, op: 0.72, kind: 'ember' }, // 14 Arena
      { col: 0xbae6fd, auxCol: 0xfbbf24, size: 0.3, auxSize: 0.2, vx: 0.65, vy: -1.6, vz: 0.35, op: 0.75, kind: 'snow' }, // 15 Dragon Valley
      { col: 0xfde047, auxCol: 0xc084fc, size: 0.32, auxSize: 0.22, vx: 0.16, vy: 0.7, vz: 0.12, op: 0.82, kind: 'mote' }, // 16 Eternal Throne
    ];
    return profiles[mapIdx % profiles.length];
  }

  private makeWxTexture(kind: 'snow' | 'rain' | 'ember' | 'spore' | 'mote' | 'sand'): THREE.CanvasTexture {
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 64;
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, 64, 64);
    if (kind === 'rain') {
      const grad = ctx.createLinearGradient(32, 4, 32, 60);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.92)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(29, 4, 6, 56);
    } else if (kind === 'snow') {
      const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 26);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.45, 'rgba(255,255,255,0.72)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(32, 32, 26, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 28);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.28, 'rgba(255,255,255,0.68)');
      grad.addColorStop(0.7, 'rgba(255,255,255,0.16)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.needsUpdate = true;
    return tex;
  }

  setAudioSettings(opts: { sfxEnabled?: boolean; sfxVol?: number; bgmVol?: number }, shouldSave = true) {
    if (opts.sfxEnabled !== undefined) setSfxEnabled(opts.sfxEnabled);
    if (opts.sfxVol !== undefined) setSfxVolume(opts.sfxVol);
    if (opts.bgmVol !== undefined) setBgmVolume(opts.bgmVol);
    this.P.settings = {
      ...(this.P.settings || { sfx: 1, zoom: 1, envFx: true }),
      sfx: isSfxEnabled() ? 1 : 0,
      zoom: Number(this.targetCamZoom.toFixed(2)),
      envFx: this.P.settings?.envFx !== false,
      sfxVol: getSfxVolume(),
      bgmVol: getBgmVolume(),
    };
    this.callbacks.onPlayerUpdate({ ...this.P });
    if (shouldSave) this.save();
  }

  setEnvFxEnabled(enabled: boolean) {
    this.P.settings = {
      ...(this.P.settings || { sfx: 1, zoom: 1, sfxVol: getSfxVolume(), bgmVol: getBgmVolume() }),
      sfx: this.P.settings?.sfx ?? 1,
      zoom: Number(this.targetCamZoom.toFixed(2)),
      envFx: enabled,
      sfxVol: this.P.settings?.sfxVol ?? getSfxVolume(),
      bgmVol: this.P.settings?.bgmVol ?? getBgmVolume(),
    };
    if (this.wx) this.wx.visible = enabled;
    if (this.wxAux) this.wxAux.visible = enabled;
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.save();
  }

  initWx(i: number) {
    const prof = this.getWeatherProfile(i);
    const enabled = this.P.settings?.envFx !== false;
    const n = prof.kind === 'rain' ? 460 : 320;
    const pa = new Float32Array(n * 3);
    for (let k = 0; k < n * 3; k += 3) {
      pa[k] = this.pl.position.x + (Math.random() - 0.5) * 68;
      pa[k + 1] = Math.random() * 22;
      pa[k + 2] = this.pl.position.z + (Math.random() - 0.5) * 68;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pa, 3));
    const tex = this.makeWxTexture(prof.kind);
    this.wx = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        color: prof.col,
        map: tex,
        size: prof.size,
        transparent: true,
        opacity: prof.op,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.wx.userData.i = i;
    this.wx.frustumCulled = false;
    this.wx.visible = enabled;
    this.scene.add(this.wx);

    const nAux = 140;
    const paAux = new Float32Array(nAux * 3);
    for (let k = 0; k < nAux * 3; k += 3) {
      paAux[k] = this.pl.position.x + (Math.random() - 0.5) * 64;
      paAux[k + 1] = 0.5 + Math.random() * 14;
      paAux[k + 2] = this.pl.position.z + (Math.random() - 0.5) * 64;
    }
    const gAux = new THREE.BufferGeometry();
    gAux.setAttribute('position', new THREE.BufferAttribute(paAux, 3));
    this.wxAux = new THREE.Points(
      gAux,
      new THREE.PointsMaterial({
        color: prof.auxCol,
        map: tex,
        size: prof.auxSize,
        transparent: true,
        opacity: prof.op * 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.wxAux.frustumCulled = false;
    this.wxAux.visible = enabled;
    this.scene.add(this.wxAux);

    this.wxLightningNextAt = this.tm + 2.5 + Math.random() * 4;
  }

  updWx(dt: number) {
    if (this.P.settings?.envFx === false || !this.wx) return;
    const mapIdx = Number(this.wx.userData.i || 0);
    const prof = this.getWeatherProfile(mapIdx);
    const p = this.pl.position;

    const a = this.wx.geometry.attributes.position.array as Float32Array;
    for (let k = 0; k < a.length; k += 3) {
      const sway = prof.kind === 'rain' ? 0 : Math.sin(this.tm * 1.4 + k * 0.37) * 0.45 * dt;
      const swayZ = prof.kind === 'rain' ? 0 : Math.cos(this.tm * 1.1 + k * 0.29) * 0.45 * dt;
      a[k] += prof.vx * dt + sway;
      a[k + 1] += prof.vy * dt + (prof.kind === 'mote' ? Math.sin(this.tm * 2 + k) * 0.25 * dt : 0);
      a[k + 2] += prof.vz * dt + swayZ;
      if (a[k + 1] > 23 || a[k + 1] < 0) a[k + 1] = prof.vy > 0 ? 0.2 : 22.8;
      if (a[k] - p.x > 34) a[k] -= 68;
      else if (a[k] - p.x < -34) a[k] += 68;
      if (a[k + 2] - p.z > 34) a[k + 2] -= 68;
      else if (a[k + 2] - p.z < -34) a[k + 2] += 68;
    }
    this.wx.geometry.attributes.position.needsUpdate = true;

    if (this.wxAux) {
      const b = this.wxAux.geometry.attributes.position.array as Float32Array;
      for (let k = 0; k < b.length; k += 3) {
        b[k] += prof.vx * 0.6 * dt + Math.cos(this.tm * 1.8 + k) * 0.35 * dt;
        b[k + 1] += (prof.vy >= 0 ? Math.max(0.25, prof.vy * 0.6) : prof.vy * 0.5) * dt;
        b[k + 2] += prof.vz * 0.6 * dt + Math.sin(this.tm * 1.5 + k) * 0.35 * dt;
        if (b[k + 1] > 18 || b[k + 1] < 0.2) b[k + 1] = prof.vy >= 0 ? 0.4 : 17.6;
        if (b[k] - p.x > 32) b[k] -= 64;
        else if (b[k] - p.x < -32) b[k] += 64;
        if (b[k + 2] - p.z > 32) b[k + 2] -= 64;
        else if (b[k + 2] - p.z < -32) b[k + 2] += 64;
      }
      this.wxAux.geometry.attributes.position.needsUpdate = true;
    }

    // Periodic ambient sky lightning strikes on Lightning Peak (mapIdx === 7)
    if (mapIdx === 7 && this.tm >= this.wxLightningNextAt) {
      this.wxLightningNextAt = this.tm + 3.2 + Math.random() * 4.5;
      const ang = Math.random() * Math.PI * 2;
      const dist = 16 + Math.random() * 28;
      const lx = p.x + Math.cos(ang) * dist;
      const lz = p.z + Math.sin(ang) * dist;
      const ly = this.hAt(lx, lz);
      this.vfx.bolt(new THREE.Vector3(lx, 32, lz), new THREE.Vector3(lx, ly, lz), 0xfef08a);
      this.triggerFlash('#93c5fd33');
    }
  }

  gateDest(k: string, i: number): number | null {
    let d: number | null = null;
    if (k === 'meadow') d = 1 < MAPS.length ? 1 : null;
    else if (k === 'forest') d = 2 < MAPS.length ? 2 : null;
    else if (k === 'desert') d = 3 < MAPS.length ? 3 : null;
    else if (k === 'arena') d = ARENA_MAP_INDEX < MAPS.length ? ARENA_MAP_INDEX : null;
    else if (k === 'next') {
      for (let n = i + 1; n < MAPS.length; n++) {
        if (!MAPS[n]?.isArena) {
          d = n;
          break;
        }
      }
    } else if (k === 'prev') {
      for (let n = i - 1; n >= 0; n--) {
        if (!MAPS[n]?.isArena) {
          d = n;
          break;
        }
      }
    } else if (k === 'home') d = TOWN_MAP_INDEX;
    else {
      for (let n = i + 1; n < MAPS.length; n++) {
        if (MAPS[n]?.isArena) continue;
        if (!this.hasVisitedMap(n)) {
          d = n;
          break;
        }
      }
      if (d === null) {
        let lastZone = -1;
        for (let z = MAPS.length - 1; z >= 0; z--) {
          if (!MAPS[z]?.isTown && !MAPS[z]?.isArena) {
            lastZone = z;
            break;
          }
        }
        d = lastZone > i ? lastZone : null;
      }
    }
    return d === i ? null : d;
  }

  clearGates() {
    this.gates.forEach((g) => {
      if (this.mapG && g.grp.parent === this.mapG) {
        this.mapG.remove(g.grp);
      }
      disposeSceneBranch(g.grp);
      if (g.tag.parentNode) g.tag.parentNode.removeChild(g.tag);
    });
    this.gates = [];
    if (this.lastDungeonPromptMapIdx !== null) {
      this.lastDungeonPromptMapIdx = null;
      this.callbacks.onDungeonPrompt?.(null);
    }
    if (this.lastGatePromptMapIdx !== null) {
      this.lastGatePromptMapIdx = null;
      this.callbacks.onGatePrompt?.(null);
    }
  }

  buildGates(i: number) {
    this.clearGates();
    const isTown = !!MAPS[i]?.isTown;
    const isArena = !!MAPS[i]?.isArena;
    type GateDefInput = {
      x: number;
      z: number;
      k: string;
      ic: string;
      isDungeonGate?: boolean;
      dungeonExit?: boolean;
    };
    let defs: GateDefInput[];
    if (this.dungeonActive) {
      defs = [];
    } else if (isTown) {
      defs = [
        { x: 46, z: 46, k: 'meadow', ic: '🌱' },
        { x: -46, z: 46, k: 'forest', ic: '🌲 ประตูสู่ป่า' },
        { x: -46, z: -46, k: 'desert', ic: '🔥' },
        { x: 46, z: -46, k: 'front', ic: '⭐' },
        { x: 0, z: 48, k: 'arena', ic: '⚔️ ลานประลอง' },
      ];
    } else if (isArena) {
      defs = [{ x: 0, z: 58, k: 'home', ic: '🏰 กลับเมืองอันเดอร์กราว' }];
    } else {
      defs = [
        { a: Math.PI * 0.25, k: 'next', ic: '➡️' },
        { a: Math.PI * 0.75, k: 'prev', ic: '⬅️' },
        { a: Math.PI * 1.25, k: 'home', ic: '🏰' },
        { a: Math.PI * 1.75, k: 'front', ic: '⭐' },
      ].map((item) => ({
        x: Number((Math.cos(item.a) * 98).toFixed(2)),
        z: Number((Math.sin(item.a) * 98).toFixed(2)),
        k: item.k,
        ic: item.ic,
      }));
      const dg = getDungeonByMapIdx(i);
      if (dg) {
        defs.push({ x: 0, z: -56, k: 'dungeon', ic: '⛩️ ดันเจี้ยน', isDungeonGate: true });
      }
    }

    defs.forEach((df) => {
      const x = df.x;
      const z = df.z;
      const y = this.hAt(x, z);
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.rotation.y = Math.atan2(-x, -z);
      const mats: THREE.MeshBasicMaterial[] = [];
      const mk = (op?: number) => {
        const m = addm(df.isDungeonGate ? 0xa855f7 : 0x5ce1ff);
        if (op != null) m.opacity = op;
        mats.push(m);
        return m;
      };
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.32, 12, 40), mk());
      arch.position.y = 3.1;
      const inner = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.1, 8, 36), mk());
      inner.position.y = 3.1;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 36), mk(0.32));
      disc.position.y = 3.1;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 11, 24, 1, true), mk(0.14));
      beam.position.y = 5.5;
      const base = new THREE.Mesh(new THREE.RingGeometry(2.3, 3.4, 40), mk(0.8));
      base.rotation.x = -Math.PI / 2;
      base.position.y = 0.12;
      const pm = new THREE.MeshStandardMaterial({
        color: df.isDungeonGate ? 0x3b1b59 : 0x2a3350,
        metalness: 0.7,
        roughness: 0.4,
      });
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 5.8, 0.7), pm);
      pL.position.set(-2.7, 2.9, 0);
      const pR = new THREE.Mesh(new THREE.BoxGeometry(0.7, 5.8, 0.7), pm);
      pR.position.set(2.7, 2.9, 0);
      grp.add(arch, inner, disc, beam, base, pL, pR);
      this.mapG!.add(grp);

      const tag = document.createElement('div');
      tag.style.cssText = df.isDungeonGate
        ? 'position:fixed;transform:translate(-50%,-100%);pointer-events:none;display:none;z-index:4;background:#1a0b2edd;border:1px solid #c084fcaa;color:#f3e8ff;font-size:11px;font-weight:700;padding:3px 9px;border-radius:8px;white-space:nowrap'
        : 'position:fixed;transform:translate(-50%,-100%);pointer-events:none;display:none;z-index:4;background:#090f22dd;border:1px solid #5ce1ffaa;color:#dff6ff;font-size:11px;font-weight:700;padding:3px 9px;border-radius:8px;white-space:nowrap';
      this.overlayLayer.appendChild(tag);
      this.gates.push({
        grp,
        x,
        z,
        y,
        dest: df.isDungeonGate || df.dungeonExit ? null : this.gateDest(df.k, i),
        ic: df.ic,
        mats,
        inner,
        disc,
        beam,
        tag,
        col: -1,
        label: '',
        warnAt: 0,
        isDungeonGate: df.isDungeonGate,
        dungeonExit: df.dungeonExit,
      });
    });
  }

  updateGates() {
    if (!this.gates.length) return;
    let touchingDungeonGate: DungeonDef | null = null;
    let touchingGate: GateEntity | null = null;

    for (const g of this.gates) {
      if (g.dungeonExit) {
        const col = 0x38bdf8;
        if (g.col !== col) {
          g.col = col;
          g.mats.forEach((m) => m.color.setHex(col));
        }
        g.inner.rotation.z += this.dt * 1.4;
        g.disc.rotation.z -= this.dt * 1.0;
        (g.beam.material as THREE.MeshBasicMaterial).opacity = 0.2 + Math.sin(this.tm * 3) * 0.05;
        const label = '🚪 ออกจากดันเจี้ยน (กลับโซนปกติ)';
        if (g.label !== label) {
          g.label = label;
          g.tag.textContent = label;
        }
        const d = Math.hypot(g.x - this.pl.position.x, g.z - this.pl.position.z);
        _scratchA.set(g.x, g.y + 7.2, g.z);
        const [sx, sy, ok] = this.scr(_scratchA);
        if (ok && d < 65) {
          g.tag.style.display = 'block';
          g.tag.style.left = sx + 'px';
          g.tag.style.top = sy + 'px';
        } else g.tag.style.display = 'none';

        if (d < 3.2 && !this.isSwitchingMap && !this.isDead) {
          this.exitDungeon('aborted');
          return;
        }
        continue;
      }

      if (g.isDungeonGate) {
        const dg = getDungeonByMapIdx(this.P.map);
        const lvMet = dg ? this.P.lv >= dg.entryLv : false;
        const col = lvMet ? 0xa855f7 : 0xef4444;
        if (g.col !== col) {
          g.col = col;
          g.mats.forEach((m) => m.color.setHex(col));
        }
        g.inner.rotation.z += this.dt * 1.6;
        g.disc.rotation.z -= this.dt * 1.1;
        (g.beam.material as THREE.MeshBasicMaterial).opacity = (lvMet ? 0.24 : 0.1) + Math.sin(this.tm * 3.5) * 0.05;
        const ownedTickets = dg ? this.P.dungeonTickets?.[dg.id] || 0 : 0;
        const label = dg
          ? lvMet
            ? `⛩️ ${dg.name} (Lv.${dg.entryLv}+ · 🎫${ownedTickets} ใบ)`
            : `🔒 ${dg.name} (ต้องการ Lv.${dg.entryLv}+)`
          : '🔒 ดันเจี้ยนปิด';
        if (g.label !== label) {
          g.label = label;
          g.tag.textContent = label;
        }
        const d = Math.hypot(g.x - this.pl.position.x, g.z - this.pl.position.z);
        _scratchA.set(g.x, g.y + 7.4, g.z);
        const [sx, sy, ok] = this.scr(_scratchA);
        if (ok && d < 64) {
          g.tag.style.display = 'block';
          g.tag.style.left = sx + 'px';
          g.tag.style.top = sy + 'px';
        } else g.tag.style.display = 'none';

        if (dg && d < 3.4 && !this.isSwitchingMap && !this.isDead && !this.dungeonActive) {
          if (!lvMet) {
            if (performance.now() - g.warnAt > 2500) {
              g.warnAt = performance.now();
              this.callbacks.onToast(`🔒 ต้องถึง Lv.${dg.entryLv} ก่อนจึงจะเข้า ${dg.name} ได้`);
            }
          } else {
            touchingDungeonGate = dg;
          }
        }
        continue;
      }

      const dest = g.dest;
      const open = dest != null;
      const visited = dest != null && this.hasVisitedMap(dest);
      const col = dest == null ? 0x666a7a : visited ? 0x5ce1ff : 0x39e88b;
      if (g.col !== col) {
        g.col = col;
        g.mats.forEach((m) => m.color.setHex(col));
      }
      g.inner.rotation.z += this.dt * 1.2;
      g.disc.rotation.z -= this.dt * 0.8;
      (g.beam.material as THREE.MeshBasicMaterial).opacity = (open ? 0.18 : 0.08) + Math.sin(this.tm * 3) * 0.04;
      const label =
        dest == null
          ? '🔒 สุดเขตแดน'
          : `${g.ic} ${MAPS[dest].n} ${visited ? '✅ เปิดวาปแล้ว' : '🚪 เดินเข้าเพื่อเปิดวาป'}`;
      if (g.label !== label) {
        g.label = label;
        g.tag.textContent = label;
      }
      const d = Math.hypot(g.x - this.pl.position.x, g.z - this.pl.position.z);
      _scratchA.set(g.x, g.y + 7.2, g.z);
      const [sx, sy, ok] = this.scr(_scratchA);
      if (ok && d < 60) {
        g.tag.style.display = 'block';
        g.tag.style.left = sx + 'px';
        g.tag.style.top = sy + 'px';
      } else g.tag.style.display = 'none';

      if (d < 3.2 && dest != null && !this.isSwitchingMap && !this.isDead) {
        touchingGate = g;
      }
    }

    if (touchingGate && touchingGate.dest != null) {
      if (
        performance.now() > this.gatePromptDismissedUntil &&
        this.lastGatePromptMapIdx !== touchingGate.dest
      ) {
        this.lastGatePromptMapIdx = touchingGate.dest;
        const m = MAPS[touchingGate.dest];
        this.callbacks.onGatePrompt?.({
          mapIdx: touchingGate.dest,
          mapName: m.n,
          lv: m.lv,
          recCp: getMapRecommendedCp(touchingGate.dest),
          icon: touchingGate.ic,
          visited: this.hasVisitedMap(touchingGate.dest),
        });
      }
    } else if (this.lastGatePromptMapIdx !== null) {
      this.lastGatePromptMapIdx = null;
      this.callbacks.onGatePrompt?.(null);
    }

    if (touchingDungeonGate) {
      if (
        performance.now() > this.dungeonPromptDismissedUntil &&
        this.lastDungeonPromptMapIdx !== touchingDungeonGate.mapIdx
      ) {
        this.lastDungeonPromptMapIdx = touchingDungeonGate.mapIdx;
        const m = MAPS[touchingDungeonGate.mapIdx];
        this.callbacks.onDungeonPrompt?.({
          dungeonId: touchingDungeonGate.id,
          mapIdx: touchingDungeonGate.mapIdx,
          name: touchingDungeonGate.name,
          ticketName: touchingDungeonGate.ticketName,
          ticketDiamondPrice: touchingDungeonGate.ticketDiamondPrice,
          entryLv: touchingDungeonGate.entryLv,
          recCp: touchingDungeonGate.recCp,
          mobMinLv: touchingDungeonGate.mobMinLv,
          mobMaxLv: touchingDungeonGate.mobMaxLv,
          clearExp: touchingDungeonGate.clearExp,
          clearGold: touchingDungeonGate.clearGold,
          clearDiamonds: touchingDungeonGate.clearDiamonds,
          bossName: m.bn,
        });
      }
    } else if (this.lastDungeonPromptMapIdx !== null) {
      this.lastDungeonPromptMapIdx = null;
      this.callbacks.onDungeonPrompt?.(null);
    }
  }

  confirmGateWarp(mapIdx: number) {
    this.lastGatePromptMapIdx = null;
    this.callbacks.onGatePrompt?.(null);
    this.goToMap(mapIdx, true);
  }

  dismissGatePrompt() {
    this.gatePromptDismissedUntil = performance.now() + 2600;
    this.lastGatePromptMapIdx = null;
    this.callbacks.onGatePrompt?.(null);
  }

  dismissDungeonPrompt() {
    this.dungeonPromptDismissedUntil = performance.now() + 2600;
    this.lastDungeonPromptMapIdx = null;
    this.callbacks.onDungeonPrompt?.(null);
  }

  goToMap(i: number, viaPortal = false) {
    if (this.dungeonActive) {
      this.callbacks.onToast('⛩️ กำลังอยู่ในดันเจี้ยน กรุณาเคลียร์ดันเจี้ยนหรือกดปุ่ม "🚪 ออก" ด้านข้างก่อน');
      return;
    }
    if (!viaPortal && !this.mapOpen(i)) {
      this.callbacks.onToast(`🔒 กรุณาเดินผ่านประตูมิติเข้าสู่ "${MAPS[i].n}" ก่อนจึงจะวาปจากเมนูได้`);
      return;
    }
    if (i === this.P.map || this.isSwitchingMap) return;
    if (this.warpMidTimer) {
      clearTimeout(this.warpMidTimer);
      this.warpMidTimer = null;
    }
    if (this.warpEndTimer) {
      clearTimeout(this.warpEndTimer);
      this.warpEndTimer = null;
    }

    const targetMap = MAPS[i] || MAPS[0];
    const wasVisited = this.hasVisitedMap(i);
    this.isSwitchingMap = true;
    this.actionLock = 0;
    this.attackTimer = 0;
    this.skillTimer = 0;
    this.evadeAnimTimer = 0;
    this.shake = 0;
    this.target = null;
    this.manualTargetLock = false;
    this.pvpTargetUid = null;
    this.clearInputState();

    sfx('warp');
    this.vfx.warpVortex(this.pl.position, targetMap.isTown ? 0x5ce1ff : 0xffd24a, 0.95);
    this.warpCamBoost = -0.24;

    const infoBase = {
      mapIndex: i,
      mapName: targetMap.n,
      isTown: !!targetMap.isTown,
      lv: targetMap.lv,
      bossName: targetMap.bn,
      newlyUnlocked: !wasVisited,
    };
    this.callbacks.onWarpTransition?.({ phase: 'start', ...infoBase });

    this.warpMidTimer = window.setTimeout(() => {
      this.warpMidTimer = null;
      if (this.disposed) return;
      this.P.map = i;
      this.P.visitedMaps = normalizeVisitedMaps([...(this.P.visitedMaps || [0]), i], i);
      const spawnZ = targetMap.isTown ? 8 : 0;
      this.pl.position.set(0, 0, spawnZ);
      this.pl.position.y = this.hAt(0, spawnZ);
      if (targetMap.isTown) {
        this.pl.rotation.y = Math.PI;
        this.playerTargetYaw = Math.PI;
      }
      this.buildMap(i);
      this.syncPetRig(true);
      this.snapCameraImmediate();
      this.skyDome.position.copy(this.cam.position);
      this.warpCamBoost = 0.26;
      this.vfx.warpVortex(this.pl.position, 0x7df9ff, 1.05);
      this.callbacks.onPlayerUpdate({ ...this.P });
      this.saveNow();
      this.syncSelfToServer(true);
      worldSocket.requestMapSnapshot(i);
      this.callbacks.onWarpTransition?.({ phase: 'arrive', ...infoBase });
      if (!wasVisited) {
        this.callbacks.onToast(`🔓 ปลดล็อกวาป "${targetMap.n}" ในเมนูแผนที่แล้ว!`);
      }
    }, 850);

    this.warpEndTimer = window.setTimeout(() => {
      this.warpEndTimer = null;
      if (this.disposed) return;
      this.isSwitchingMap = false;
      this.warpCamBoost = 0;
      this.lastTime = performance.now();
      this.callbacks.onWarpTransition?.({ phase: 'end', ...infoBase });
    }, 2000);
  }

  // ==================== DUNGEON INSTANCE SYSTEM ====================
  emitDungeonHud(force = false) {
    if (!this.callbacks.onDungeonStateChange) return;
    if (!this.dungeonActive || !this.dungeonDef) {
      if (this.lastDungeonHudHash !== '') {
        this.lastDungeonHudHash = '';
        this.callbacks.onDungeonStateChange(null);
      }
      return;
    }
    const dg = this.dungeonDef;
    const m = MAPS[dg.mapIdx];
    const mobsRem = this.enemies.filter((e) => !e.dead && e.hp > 0).length;
    const secCeil = Math.max(0, Math.ceil(this.dungeonTimerSec));
    const state: DungeonHudState = {
      active: true,
      mapIdx: dg.mapIdx,
      name: dg.name,
      entryLv: dg.entryLv,
      recCp: dg.recCp,
      phase: this.dungeonPhase,
      wave: this.dungeonWave,
      totalWaves: dg.waveCount,
      mobsRemaining: mobsRem,
      mobsTotal: this.dungeonMobsTotal,
      timeRemainingSec: secCeil,
      totalPhaseSec: this.dungeonTotalPhaseSec,
      bossName: m.bn,
      bossLv: dg.mobMaxLv,
      diamondsEarned: this.dungeonEarned.diamonds,
      goldEarned: this.dungeonEarned.gold,
      expEarned: this.dungeonEarned.exp,
      summaryReason: this.dungeonSummaryReason || undefined,
    };
    const hash = `${state.phase}:${state.wave}:${mobsRem}:${secCeil}:${state.diamondsEarned}:${state.goldEarned}:${state.expEarned}`;
    if (force || hash !== this.lastDungeonHudHash) {
      this.lastDungeonHudHash = hash;
      this.callbacks.onDungeonStateChange(state);
    }
  }

  enterDungeon(mapIdx: number) {
    const dg = getDungeonByMapIdx(mapIdx);
    if (!dg || this.disposed || this.isDead || this.isSwitchingMap || this.dungeonActive) return;
    if (this.P.lv < dg.entryLv) {
      this.callbacks.onToast(`🔒 ต้องถึง Lv.${dg.entryLv} จึงจะเข้า ${dg.name} ได้`);
      return;
    }
    const ownedTickets = Math.max(0, Math.floor(Number(this.P.dungeonTickets?.[dg.id]) || 0));
    if (ownedTickets < 1) {
      this.callbacks.onToast(
        `🎫 ต้องใช้ "${dg.ticketName}" 1 ใบ (ดรอป 2.5% จากมอน หรือซื้อได้ที่ร้านโพชั่นในเมือง)`
      );
      return;
    }
    audioInit();
    const nextTickets = { ...(this.P.dungeonTickets || {}) };
    if (ownedTickets <= 1) delete nextTickets[dg.id];
    else nextTickets[dg.id] = ownedTickets - 1;
    this.P.dungeonTickets = nextTickets;
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.saveNow();
    this.callbacks.onToast(`🎫 ใช้ ${dg.ticketName} 1 ใบ (เหลือ ${Math.max(0, ownedTickets - 1)} ใบ)`);
    if (this.warpMidTimer) {
      clearTimeout(this.warpMidTimer);
      this.warpMidTimer = null;
    }
    if (this.warpEndTimer) {
      clearTimeout(this.warpEndTimer);
      this.warpEndTimer = null;
    }

    this.lastDungeonPromptMapIdx = null;
    this.callbacks.onDungeonPrompt?.(null);
    this.isSwitchingMap = true;
    this.actionLock = 0;
    this.attackTimer = 0;
    this.skillTimer = 0;
    this.evadeAnimTimer = 0;
    this.shake = 0;
    this.target = null;
    this.manualTargetLock = false;
    this.pvpTargetUid = null;
    this.clearInputState();

    const m = MAPS[mapIdx] || MAPS[0];
    sfx('warp');
    this.vfx.warpVortex(this.pl.position, 0xa855f7, 1.0);
    this.warpCamBoost = -0.24;

    const infoBase = {
      mapIndex: mapIdx,
      mapName: dg.name,
      isTown: false,
      lv: dg.entryLv,
      bossName: m.bn,
      newlyUnlocked: false,
    };
    this.callbacks.onWarpTransition?.({ phase: 'start', ...infoBase });

    this.warpMidTimer = window.setTimeout(() => {
      this.warpMidTimer = null;
      if (this.disposed) return;

      if (this.P.map !== mapIdx) {
        this.P.map = mapIdx;
        this.buildMap(mapIdx);
      }

      this.dungeonActive = true;
      this.dungeonDef = dg;
      this.dungeonPhase = 'countdown';
      this.dungeonWave = 0;
      this.dungeonMobsTotal = 0;
      this.dungeonTimerSec = 5;
      this.dungeonTotalPhaseSec = 5;
      this.dungeonLastCountdownBeep = 6;
      this.dungeonEarned = { diamonds: 0, gold: 0, exp: 0 };
      this.dungeonSummaryReason = '';
      this.dungeonSummonFxAt = 0;

      // Clear all overworld entities, listeners, remote players, drops & chests
      this.cleanupMobListeners();
      this.cleanupDropListeners();
      this.cleanupChestListeners();
      this.cleanupSceneListener();
      this.clearRemotePlayers();
      this.clearDrops();
      this.clearAllEnemies();
      this.chests.forEach((c) => {
        c.opened = true;
        c.claiming = false;
        c.g.visible = false;
      });

      this.pl.position.set(0, this.hAt(0, 24), 24);
      this.pl.rotation.y = Math.PI;
      this.playerTargetYaw = Math.PI;
      this.buildGates(mapIdx);
      this.buildDungeonBarrier();
      startDungeonMusic(() => !this.disposed && this.dungeonActive);
      this.snapCameraImmediate();
      this.skyDome.position.copy(this.cam.position);
      this.warpCamBoost = 0.26;
      this.vfx.warpVortex(this.pl.position, 0xff2244, 1.1);
      this.emitDungeonHud(true);
      this.drawMM();
      this.callbacks.onWarpTransition?.({ phase: 'arrive', ...infoBase });
    }, 800);

    this.warpEndTimer = window.setTimeout(() => {
      this.warpEndTimer = null;
      if (this.disposed) return;
      this.isSwitchingMap = false;
      this.warpCamBoost = 0;
      this.lastTime = performance.now();
      this.callbacks.onWarpTransition?.({ phase: 'end', ...infoBase });
    }, 1700);
  }

  spawnDungeonWave(wave: number) {
    const dg = this.dungeonDef;
    if (!dg || !this.dungeonActive) return;
    this.clearAllEnemies();
    const m = MAPS[dg.mapIdx] || MAPS[2];
    const count = 8 + wave * 2; // 10, 12, 14, 16, 18
    const span = Math.max(0, dg.mobMaxLv - dg.mobMinLv);
    const waveBias = dg.waveCount > 1 ? (wave - 1) / (dg.waveCount - 1) : 0;

    for (let k = 0; k < count; k++) {
      const ratio = count > 1 ? k / (count - 1) : 0.5;
      const mobLv = Math.max(
        1,
        Math.min(MAX_LEVEL, dg.mobMinLv + Math.round(span * Math.min(1, ratio * 0.72 + waveBias * 0.28)))
      );
      const isEl = (wave >= 3 && k % 5 === 4) || (wave === dg.waveCount && k % 4 === 3);
      const lvScale = Math.max(0.85, 1 + (mobLv - m.lv) * 0.045);

      let x = 0;
      let z = 0;
      for (let tries = 0; tries < 10; tries++) {
        const ang = (k / count) * Math.PI * 2 + wave * 0.7 + tries * 0.45;
        const rad = 14 + ((k * 7 + wave * 5 + tries * 3) % 26);
        x = Number((Math.cos(ang) * rad).toFixed(2));
        z = Number((Math.sin(ang) * rad - 4).toFixed(2));
        const inPond = PON.some((o) => Math.hypot(x - o[0], z - o[1]) < o[2] + 3);
        const nearPl = Math.hypot(x - this.pl.position.x, z - this.pl.position.z) < 8;
        if (!inPond && !nearPl) break;
      }

      const ent = this.createMobEntityFromSpec({
        id: `dg_w${wave}_${k}`,
        boss: false,
        el: isEl,
        s: isEl ? 1.55 : 1.05,
        lv: mobLv,
        x,
        z,
        baseMaxHp: Math.round(m.mh * MOB_HP_MULT * 1.65 * lvScale * (isEl ? 2.6 : 1.0)),
        def: Math.round(mobLv * 5.8 * (isEl ? 1.65 : 1) + 28),
        baseAtk: Math.round(m.ma * lvScale * (isEl ? 2.4 : 1.75)),
        xp: Math.round(m.mx * (isEl ? 3.5 : 1.25) * (1 + wave * 0.1)),
      });
      ent.aggroRange = 30;
      ent.leashRange = 80;
      this.syncMobLevelBalance(ent, true);
      this.enemies.push(ent);
    }

    this.dungeonMobsTotal = count;
    this.dungeonPhase = 'wave';
    this.dungeonWave = wave;
    this.dungeonTimerSec = dg.waveTimeSec;
    this.dungeonTotalPhaseSec = dg.waveTimeSec;
    this.vfx.ring(this.pl.position, 0xa855f7, 8, 0.85, this.pl.position.y + 0.2);
    this.callbacks.onToast(`⛩️ เวฟที่ ${wave}/${dg.waveCount}: กำจัดมอนสเตอร์ ${count} ตัว (Lv.${dg.mobMinLv}-${dg.mobMaxLv})!`);
    this.emitDungeonHud(true);
    this.drawMM();
  }

  spawnDungeonBoss() {
    const dg = this.dungeonDef;
    if (!dg || !this.dungeonActive) return;
    this.clearAllEnemies();
    const m = MAPS[dg.mapIdx] || MAPS[2];
    const bossLv = Math.min(MAX_LEVEL, dg.mobMaxLv);
    const ent = this.createMobEntityFromSpec({
      id: `dg_boss_${dg.id}`,
      boss: true,
      el: false,
      s: 2.85,
      lv: bossLv,
      x: 0,
      z: -16,
      baseMaxHp: Math.round(m.bh * BOSS_HP_MULT * 0.85),
      def: Math.round(bossLv * 8.5 + 80),
      baseAtk: Math.round(m.ba * 3.4),
      xp: Math.round(m.bx * 2.8),
    });
    ent.aggroRange = 40;
    ent.leashRange = 90;
    this.syncMobLevelBalance(ent, true);
    this.enemies.push(ent);

    this.dungeonMobsTotal = 1;
    this.dungeonPhase = 'boss';
    this.dungeonTimerSec = dg.bossTimeSec;
    this.dungeonTotalPhaseSec = dg.bossTimeSec;
    this.vfx.ring(ent.g.position, 0xff2255, 14, 1.5, ent.g.position.y + 0.2);
    this.vfx.pillar(ent.g.position, 0xff2255, 3, 28, 1.8);
    sfx('boss');
    this.callbacks.onToast(`👑 บอสดันเจี้ยน ${m.bn} (Lv.${bossLv}) ปรากฏตัว! มีเวลา 5:00 นาที!`);
    this.emitDungeonHud(true);
    this.drawMM();
  }

  collectRemainingLocalDrops() {
    let addedSt = 0;
    let addedGold = 0;
    const addedPots: Record<PotionTier, number> = { 1: 0, 2: 0, 3: 0 };
    let addedTicketCount = 0;
    const addedTickets: Record<string, number> = {};
    Object.keys(this.worldDrops).forEach((dropId) => {
      const d = this.worldDrops[dropId];
      if (!d || !d.isLocal) return;
      if (d.type === 'st') addedSt += d.amount;
      else if (d.type === 'gold') addedGold += d.amount;
      else if (d.type === 'ticket' && d.ticketId) {
        addedTickets[d.ticketId] = (addedTickets[d.ticketId] || 0) + d.amount;
        addedTicketCount += d.amount;
      } else {
        const tier: PotionTier = d.potTier === 3 ? 3 : d.potTier === 2 ? 2 : 1;
        addedPots[tier] += d.amount;
      }
      this.removeDropVisual(dropId);
    });
    if (addedSt > 0) {
      this.P.st = Math.min(10000000, this.P.st + addedSt);
      this.dungeonEarned.diamonds += addedSt;
    }
    if (addedGold > 0) {
      this.P.gold = Math.min(1000000000, this.P.gold + addedGold);
      this.dungeonEarned.gold += addedGold;
    }
    if (addedPots[1] > 0) this.addPotionToInventory(1, addedPots[1]);
    if (addedPots[2] > 0) this.addPotionToInventory(2, addedPots[2]);
    if (addedPots[3] > 0) this.addPotionToInventory(3, addedPots[3]);
    if (addedTicketCount > 0) {
      const nextTickets = { ...(this.P.dungeonTickets || {}) };
      Object.entries(addedTickets).forEach(([tid, amt]) => {
        nextTickets[tid] = Math.min(999, (nextTickets[tid] || 0) + amt);
      });
      this.P.dungeonTickets = nextTickets;
    }
  }

  completeDungeonClear() {
    const dg = this.dungeonDef;
    if (!dg || !this.dungeonActive || this.dungeonPhase === 'cleared') return;
    this.clearAllEnemies();
    this.collectRemainingLocalDrops();

    const expReward = Math.max(100, Math.round(dg.clearExp * this.getServerRateMult()));
    const goldReward = Math.max(100, Math.round(dg.clearGold * this.getGoldRateMult()));
    const stReward = Math.max(1, Math.round(dg.clearDiamonds * this.getDiamondRateMult()));

    this.P.gold = Math.min(1000000000, this.P.gold + goldReward);
    this.P.st = Math.min(10000000, this.P.st + stReward);
    this.dungeonEarned.gold += goldReward;
    this.dungeonEarned.diamonds += stReward;
    this.gainExp(expReward);

    this.dungeonPhase = 'cleared';
    this.dungeonTimerSec = 0;
    this.dungeonMobsTotal = 0;
    this.dungeonSummaryReason = `พิชิต ${dg.name} สำเร็จ!`;
    this.vfx.pillar(this.pl.position, 0xffd23a, 2.2, 32, 1.5);
    sfx('levelup');
    this.emitDungeonHud(true);
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.saveNow();
  }

  failDungeon(reason: string) {
    if (!this.dungeonActive || this.dungeonPhase === 'failed' || this.dungeonPhase === 'cleared') return;
    this.clearAllEnemies();
    this.collectRemainingLocalDrops();
    this.dungeonPhase = 'failed';
    this.dungeonTimerSec = 0;
    this.dungeonMobsTotal = 0;
    this.dungeonSummaryReason = reason;
    this.emitDungeonHud(true);
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.saveNow();
  }

  tickDungeon(dt: number) {
    if (!this.dungeonActive || !this.dungeonDef || this.isSwitchingMap) return;
    if (this.dungeonPhase === 'cleared' || this.dungeonPhase === 'failed') return;

    const dg = this.dungeonDef;
    this.dungeonTimerSec = Math.max(0, this.dungeonTimerSec - dt);

    if (this.dungeonPhase === 'countdown') {
      const secCeil = Math.max(0, Math.ceil(this.dungeonTimerSec));
      if (secCeil >= 1 && secCeil < this.dungeonLastCountdownBeep) {
        this.dungeonLastCountdownBeep = secCeil;
        sfx('countdown');
      }
      if (this.dungeonTimerSec <= 0) {
        sfx('dungeon_start');
        this.callbacks.onToast(`⚔️ เริ่มการต่อสู้! เวฟที่ 1/${dg.waveCount} มาแล้ว!`);
        this.spawnDungeonWave(1);
        return;
      }
    } else if (this.dungeonPhase === 'wave') {
      const aliveCount = this.enemies.filter((e) => !e.dead && e.hp > 0).length;
      if (aliveCount === 0) {
        if (this.dungeonWave < dg.waveCount) {
          this.spawnDungeonWave(this.dungeonWave + 1);
        } else {
          this.clearAllEnemies();
          this.collectRemainingLocalDrops();
          this.dungeonPhase = 'boss_countdown';
          this.dungeonMobsTotal = 0;
          this.dungeonTimerSec = dg.bossPrepSec;
          this.dungeonTotalPhaseSec = dg.bossPrepSec;
          this.callbacks.onToast(`⏳ เคลียร์ครบ 5 เวฟแล้ว! บอสจะปรากฏตัวใน ${dg.bossPrepSec} วินาที!`);
          this.emitDungeonHud(true);
        }
        return;
      }
      if (this.dungeonTimerSec <= 0) {
        this.failDungeon(`หมดเวลาในเวฟที่ ${this.dungeonWave}/${dg.waveCount}`);
        return;
      }
    } else if (this.dungeonPhase === 'boss_countdown') {
      if (this.tm - this.dungeonSummonFxAt > 1.6) {
        this.dungeonSummonFxAt = this.tm;
        const pos = new THREE.Vector3(0, this.hAt(0, -16), -16);
        this.vfx.ring(pos, 0xc084fc, 9, 1.1, pos.y + 0.2);
      }
      if (this.dungeonTimerSec <= 0) {
        this.spawnDungeonBoss();
        return;
      }
    } else if (this.dungeonPhase === 'boss') {
      const bossAlive = this.enemies.some((e) => e.boss && !e.dead && e.hp > 0);
      if (!bossAlive) {
        this.completeDungeonClear();
        return;
      }
      if (this.dungeonTimerSec <= 0) {
        this.failDungeon('หมดเวลาปราบบอสดันเจี้ยน (5:00 นาที)');
        return;
      }
    }
    this.emitDungeonHud(false);
  }

  exitDungeon(mode: 'cleared' | 'failed' | 'aborted' = 'aborted') {
    if (!this.dungeonActive) return;
    const dg = this.dungeonDef;
    const returnMapIdx = dg?.mapIdx ?? this.P.map;
    this.collectRemainingLocalDrops();
    this.dungeonActive = false;
    this.dungeonDef = null;
    this.dungeonPhase = 'wave';
    this.dungeonWave = 0;
    this.dungeonMobsTotal = 0;
    this.dungeonTimerSec = 0;
    this.dungeonTotalPhaseSec = 0;
    this.dungeonSummaryReason = '';
    this.dungeonLastCountdownBeep = 0;
    this.lastDungeonHudHash = '';
    this.clearDungeonBarrier();
    this.target = null;
    this.manualTargetLock = false;
    this.pvpTargetUid = null;
    this.callbacks.onDungeonStateChange?.(null);

    this.P.map = returnMapIdx;
    this.pl.position.set(0, this.hAt(0, -47), -47);
    this.pl.rotation.y = 0;
    this.playerTargetYaw = 0;
    this.buildMap(returnMapIdx);
    this.snapCameraImmediate();
    this.syncPetRig(true);
    if (this.skyDome) this.skyDome.position.copy(this.cam.position);
    this.vfx.warpVortex(this.pl.position, 0x5ce1ff, 0.85);
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.saveNow();
    this.syncSelfToServer(true);
    worldSocket.requestMapSnapshot(returnMapIdx);

    if (mode === 'cleared') {
      this.callbacks.onToast('🏆 กลับออกมาหน้าทางเข้าดันเจี้ยนพร้อมรางวัลเรียบร้อย!');
    } else if (mode === 'failed') {
      this.callbacks.onToast('⛩️ ถูกส่งตัวกลับมาด้านหน้าทางเข้าดันเจี้ยนแล้ว');
    } else {
      this.callbacks.onToast('🚪 ออกจากดันเจี้ยนกลับสู่แผนที่ปกติแล้ว');
    }
  }

  pickRandomBossCoords(mapIdx: number): { x: number; z: number } {
    for (let tries = 0; tries < 12; tries++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 28 + Math.random() * 54 + (mapIdx % 3) * 1.5;
      const x = Number((Math.cos(ang) * rad).toFixed(2));
      const z = Number((Math.sin(ang) * rad).toFixed(2));
      const inPond = PON.some((o) => Math.hypot(x - o[0], z - o[1]) < o[2] + 3);
      if (!inPond) return { x, z };
    }
    const fallbackAng = Math.random() * Math.PI * 2;
    return {
      x: Number((Math.cos(fallbackAng) * 58).toFixed(2)),
      z: Number((Math.sin(fallbackAng) * 58).toFixed(2)),
    };
  }

  // ==================== MOBS & SHARED DROPS ====================

  getMapMobTemplates(mapIdx: number) {
    const m = MAPS[mapIdx];
    const list: {
      id: string;
      boss: boolean;
      el: boolean;
      s: number;
      lv: number;
      x: number;
      z: number;
      baseMaxHp: number;
      def: number;
      baseAtk: number;
      xp: number;
    }[] = [];
    if (!m.isArena && this.CAMPS.length > 0) {
      const stepOffsets = [0, 3, 5, 4, 3, 5];
      for (let idx = 0; idx < 96; idx++) {
        const cp = this.CAMPS[idx % this.CAMPS.length];
        const ang = (idx * 2.39996) % (Math.PI * 2);
        const rad = 2.0 + (idx % 6) * 2.4;
        const isEl = idx % 8 === 7;
        const pointTier = Math.floor(idx / 16);
        const offset = stepOffsets[pointTier % stepOffsets.length];
        const mobLv = Math.max(1, Math.min(MOB_MAX_LEVEL, m.lv + offset + (isEl ? 2 : 0)));
        list.push({
          id: 'mob_' + idx,
          boss: false,
          el: isEl,
          s: isEl ? 1.55 : 1,
          lv: mobLv,
          x: Number((cp.x + Math.cos(ang) * rad).toFixed(2)),
          z: Number((cp.z + Math.sin(ang) * rad).toFixed(2)),
          baseMaxHp: Math.round(m.mh * 1.85 * MOB_HP_MULT * (isEl ? 3.5 : 1)),
          def: Math.round(mobLv * 3.4 * (isEl ? 1.85 : 1) + 10),
          baseAtk: Math.round(m.ma * (isEl ? 1.85 : 1.15)),
          xp: Math.round(m.mx * (isEl ? 4 : 1)),
        });
      }
    }
    const bossLv = Math.max(1, Math.min(MOB_MAX_LEVEL, m.lv + 5));
    list.push({
      id: 'boss_main',
      boss: true,
      el: false,
      s: 2.55,
      lv: bossLv,
      x: Number(this.LAIR.x.toFixed(2)),
      z: Number(this.LAIR.z.toFixed(2)),
      baseMaxHp: Math.round(m.bh * BOSS_HP_MULT),
      def: Math.round(bossLv * 7.2 + 65),
      baseAtk: Math.round(m.ba * 2.85),
      xp: Math.round(m.bx * 1.5),
    });
    return list;
  }

  createMobEntityFromSpec(spec: ReturnType<GameEngine['getMapMobTemplates']>[number]): MobEntity {
    const i = this.P.map;
    const m = MAPS[i];
    const boss = !!spec.boss;
    const el = !!spec.el;
    const c = boss ? m.bc : m.mc;
    const s = spec.s || (boss ? 2.55 : el ? 1.55 : 1);
    const combatIdx = Math.max(0, i - 1);
    const M_ = createMonsterMesh(combatIdx, c, boss);
    const g = M_.g;
    const mobLv = spec.lv;
    const tierInfo = getMobLevelTierInfo(mobLv, this.P.lv);
    const maxHp = boss && !this.dungeonActive ? Math.max(1, spec.baseMaxHp) : Math.max(1, Math.round(spec.baseMaxHp * tierInfo.hpMult));
    const homeX = spec.x;
    const homeZ = spec.z;
    g.position.set(homeX, this.hAt(homeX, homeZ), homeZ);

    const halo = new THREE.Mesh(getMobHaloGeo(), getSharedAddm(el ? 0xffd23a : c, 0.75));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.08;
    g.add(halo);

    let dm: THREE.Mesh | null = null;
    if (boss || el) {
      const col = boss ? 0xff2244 : 0xffd23a;
      dm = new THREE.Mesh(getMobDiamondGeo(), getSharedAddm(col, 1));
      dm.position.y = 3.5;
      g.add(dm);
    }

    const bar = document.createElement('div');
    bar.style.cssText = `position:fixed;width:${boss ? 126 : 58}px;height:7px;background:#000b;border:1px solid #000;border-radius:4px;overflow:hidden;transform:translate(-50%,0);pointer-events:none;display:none;z-index:3`;
    bar.innerHTML = '<i style="display:block;height:100%;background:linear-gradient(90deg,#ff2e4d,#ff7a33)"></i>';
    const lbl = document.createElement('b');
    lbl.style.cssText =
      'position:fixed;transform:translate(-50%,-100%);font-size:11px;font-weight:700;white-space:nowrap;text-shadow:0 1px 3px #000;pointer-events:none;display:none;z-index:3';
    const baseLabelHtml = `<span style="color:${tierInfo.colorHex}">Lv.${mobLv} ${boss ? '💀 บอสโหด ' : el ? '⭐ ' : ''}${boss ? m.bn : m.mn}</span>`;
    lbl.innerHTML = baseLabelHtml;
    lbl.dataset.baseHtml = baseLabelHtml;
    this.overlayLayer.appendChild(bar);
    this.overlayLayer.appendChild(lbl);

    const phaseSeed = (spec.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 31, i * 97) % 628) / 100;
    const spd = (boss ? 4.4 : el ? 3.6 : 3.3) * MAPSPD[i];
    const e: MobEntity = {
      id: spec.id,
      g,
      b: M_.b,
      rig: M_,
      mat: M_.mat,
      base: M_.mat.emissive.clone(),
      lv: mobLv,
      baseMaxHp: spec.baseMaxHp,
      baseAtk: spec.baseAtk,
      hp: maxHp,
      max: maxHp,
      def: spec.def,
      atk: Math.max(1, Math.round(spec.baseAtk * tierInfo.atkMult)),
      expMult: tierInfo.expMult,
      tierKey: tierInfo.key,
      xp: spec.xp,
      boss,
      el,
      s,
      sp: 1,
      dead: false,
      respawnAt: 0,
      homeX,
      homeZ,
      patrolRadius: boss ? 4.5 : el ? 3.2 : 2.4,
      patrolTx: homeX + Math.cos(phaseSeed) * 1.4,
      patrolTz: homeZ + Math.sin(phaseSeed) * 1.4,
      patrolWait: 0.8,
      aggroRange: boss ? 16 : el ? 12.5 : 10.5,
      leashRange: boss ? 26 : el ? 18 : 14.5,
      atkRange: boss ? 4.2 : el ? 3.2 : 2.7,
      atkAnim: 0,
      atkDuration: 0.36,
      walkPhase: phaseSeed,
      isMoving: false,
      cd: 0.8 + (phaseSeed % 0.6),
      kb: 0,
      fl: 0,
      show: 0,
      bar,
      lbl,
      spd,
      bob: M_.bob || 0.08,
      enraged: false,
      summoning: false,
      baseDef: spec.def,
      baseSpd: spd,
      spawnSeq: 1,
      tx: homeX,
      tz: homeZ,
      ry: 0,
      remoteCombatUntil: 0,
      lastMovePushAt: 0,
      lastRemoteDmgAt: 0,
      lastRemoteAtkAt: 0,
      phaseSeed,
      an: (t) => {
        halo.scale.setScalar(1 + Math.sin(t * 3) * 0.08);
        if (dm) {
          dm.rotation.y = t * 2.4;
          dm.position.y = 3.5 + Math.sin(t * 3) * 0.22;
        }
      },
    };
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o !== halo) o.castShadow = !this.isSoftwareGl;
    });
    g.visible = true;
    g.scale.setScalar(s);
    this.scene.add(g);
    return e;
  }

  syncMobLevelBalance(e: MobEntity, resetHpToFull = false) {
    if (!resetHpToFull && (e.dead || e.hp <= 0)) return;
    const tierInfo = getMobLevelTierInfo(e.lv, this.P.lv);
    const newMax =
      e.boss && !this.dungeonActive ? Math.max(1, e.baseMaxHp) : Math.max(1, Math.round(e.baseMaxHp * tierInfo.hpMult));
    if (resetHpToFull || e.tierKey !== tierInfo.key || e.max !== newMax) {
      const hpRatio = e.max > 0 ? e.hp / e.max : 1;
      e.max = newMax;
      e.hp = resetHpToFull ? newMax : Math.max(1, Math.min(newMax, Math.round(newMax * hpRatio)));
    }
    if (resetHpToFull && e.boss) {
      e.enraged = false;
      e.spd = e.baseSpd;
      e.def = e.baseDef;
      e.mat.emissive.copy(e.base);
    }
    e.atk = Math.max(1, Math.round(e.baseAtk * tierInfo.atkMult * (e.enraged ? 1.45 : 1)));
    e.tierKey = tierInfo.key;
    e.expMult = tierInfo.expMult;
    const m = MAPS[this.P.map];
    const baseLabelHtml = `<span style="color:${tierInfo.colorHex}">Lv.${e.lv} ${e.boss ? '💀 บอสโหด ' : e.el ? '⭐ ' : ''}${e.boss ? m.bn : m.mn}</span>`;
    e.lbl.dataset.baseHtml = baseLabelHtml;
    e.lbl.dataset.locked = '';
    e.lbl.innerHTML = baseLabelHtml;
  }

  setMobDormant(e: MobEntity) {
    e.dead = true;
    e.hp = 0;
    e.respawnAt = 0;
    e.kb = 0;
    e.g.visible = false;
    e.bar.style.display = 'none';
    e.lbl.style.display = 'none';
    if (this.target === e) {
      this.target = null;
      this.manualTargetLock = false;
    }
  }

  applyAdminBossSpawn(order: BossSpawnOrder) {
    if (this.dungeonActive) return;
    const e = this.enemies.find((x) => x.boss);
    if (!e || this.P.map !== order.mapIdx) return;
    const x = MAPS[this.P.map]?.isArena ? 0 : this.pickRandomBossCoords(this.P.map).x;
    const z = MAPS[this.P.map]?.isArena ? -24 : this.pickRandomBossCoords(this.P.map).z;
    e.homeX = x;
    e.homeZ = z;
    this.syncMobLevelBalance(e, true);
    e.g.position.set(e.homeX, this.hAt(e.homeX, e.homeZ), e.homeZ);
    e.tx = e.homeX;
    e.tz = e.homeZ;
    e.dead = false;
    e.summoning = false;
    e.respawnAt = 0;
    e.lastLocalHitAt = 0;
    e.sp = 0.35;
    e.spawnSeq = Math.max(sNow(), order.spawnedAt || sNow());
    e.g.visible = true;
    e.g.scale.setScalar(e.s * 0.35);
    this.vfx.ring(e.g.position, 0xff4444, 10, 1.4, e.g.position.y + 0.2);
    this.vfx.pillar(e.g.position, 0xff3333, 2.5, 25, 1.6);
    this.pushMobStateToServer(e, { respawned: true, spawnSeq: e.spawnSeq, killedByUid: null, killedByName: null });
    this.callbacks.onToast(`🔥 ผู้ดูแลระบบปล่อยบอส ${order.bossName} ปรากฏตัวแล้ว!`);
  }

  summonBoss(e: MobEntity, delayMs = 0): boolean {
    if (!e || !e.boss || (!e.dead && e.hp > 0)) return false;
    const coords = this.pickRandomBossCoords(this.P.map);
    e.homeX = coords.x;
    e.homeZ = coords.z;
    this.syncMobLevelBalance(e, true);
    e.g.position.set(e.homeX, this.hAt(e.homeX, e.homeZ), e.homeZ);
    e.tx = e.homeX;
    e.tz = e.homeZ;
    if (delayMs > 0) {
      const readyAt = sNow() + delayMs;
      e.dead = true;
      e.g.visible = false;
      e.bar.style.display = 'none';
      e.lbl.style.display = 'none';
      e.respawnAt = readyAt;
      e.summoning = true;
      this.pushMobStateToServer(e, { respawned: false, killedByUid: null, killedByName: null });
      this.vfx.ring(e.g.position, 0xff4444, 10, 1.4, e.g.position.y + 0.2);
      this.vfx.pillar(e.g.position, 0xff3333, 2.5, 25, 1.6);
    } else {
      e.dead = false;
      e.summoning = false;
      e.respawnAt = 0;
      e.sp = 0.35;
      e.spawnSeq = sNow();
      e.g.visible = true;
      e.g.scale.setScalar(e.s * 0.35);
      this.pushMobStateToServer(e, { respawned: true, spawnSeq: e.spawnSeq, killedByUid: null, killedByName: null });
    }
    return true;
  }

  pushMobStateToServer(e: MobEntity, extra: Record<string, unknown> = {}) {
    if (this.disposed || this.dungeonActive) return;
    const payload = {
      hp: Math.max(0, Math.round(e.hp)),
      maxHp: e.max,
      baseMax: e.baseMaxHp,
      x: Number(e.g.position.x.toFixed(2)),
      z: Number(e.g.position.z.toFixed(2)),
      homeX: Number(e.homeX.toFixed(2)),
      homeZ: Number(e.homeZ.toFixed(2)),
      ry: Number(e.g.rotation.y.toFixed(2)),
      enraged: e.enraged,
      summoned: false,
      respawnAt: e.respawnAt || 0,
      respawned: false,
      spawnSeq: e.spawnSeq || 1,
      updatedBy: this.uid,
      ts: sNow(),
      ...extra,
    };
    worldSocket.sendMobUpdate(this.P.map, { id: e.id, ...payload } as WsMobStatePayload, false);
  }

  pushMobMoveToServer(e: MobEntity, attacked = false) {
    if (this.disposed || this.dungeonActive || e.dead) return;
    const now = performance.now();
    const minInterval = 220;
    if (!attacked && now - e.lastMovePushAt < minInterval) return;
    e.lastMovePushAt = now;
    const payload: Record<string, unknown> = {
      x: Number(e.g.position.x.toFixed(2)),
      z: Number(e.g.position.z.toFixed(2)),
      ry: Number(e.g.rotation.y.toFixed(2)),
      enraged: e.enraged,
      moverUid: this.uid,
      moveTs: sNow(),
    };
    if (attacked) payload.atkAt = sNow();
    if (worldSocket.isConnected()) {
      worldSocket.sendMobUpdate(this.P.map, { id: e.id, ...payload } as WsMobStatePayload, true);
    }
  }

  initSharedServerMobs(mapIdx: number, token: number) {
    if (MAPS[mapIdx]?.isTown) {
      this.clearAllEnemies();
      this.cleanupMobListeners();
      return;
    }
    if (token !== this.mapBuildToken || this.P.map !== mapIdx || this.disposed || this.dungeonActive) return;

    const specs = this.getMapMobTemplates(mapIdx);
    this.clearAllEnemies();
    const isArenaMap = !!MAPS[mapIdx]?.isArena;
    const nowTs = sNow();

    specs.forEach((sp) => {
      const ent = this.createMobEntityFromSpec(sp);
      this.syncMobLevelBalance(ent, true);
      if (ent.boss) {
        if (isArenaMap) {
          const order = this.activeBossOrders[mapIdx];
          const hasActiveOrder = Boolean(order && order.spawnedAt > nowTs - BOSS_RESPAWN_MS);
          if (hasActiveOrder && order) {
            this.enemies.push(ent);
            this.applyAdminBossSpawn(order);
            return;
          }
          this.setMobDormant(ent);
        } else {
          const wsBossSt = this.bossStatusesByMap[mapIdx];
          if (wsBossSt && !wsBossSt.alive && wsBossSt.respawnAt > nowTs) {
            this.setMobDormant(ent);
            ent.respawnAt = wsBossSt.respawnAt;
          }
        }
      }
      this.enemies.push(ent);
    });
  }

  applyRemoteMobUpdate(mobId: string, data: Record<string, unknown>) {
    if (this.disposed || this.dungeonActive) return;
    const e = this.enemies.find((x) => x.id === mobId);
    if (!e) return;

    const nowChg = sNow();
    e.lastRemoteSyncAt = nowChg;

    if (data.moverUid && data.moverUid !== this.uid && !e.dead) {
      if (typeof data.x === 'number' && typeof data.z === 'number') {
        e.tx = data.x;
        e.tz = data.z;
        e.remoteCombatUntil = nowChg + 1100;
      }
      if (typeof data.ry === 'number') e.ry = data.ry;
      if (typeof data.atkAt === 'number' && data.atkAt > e.lastRemoteAtkAt) {
        e.lastRemoteAtkAt = data.atkAt;
        e.atkDuration = 0.36;
        e.atkAnim = 0.36;
      }
    }

    // Ignore non-authoritative self-originated echoes and movement-only packets with no combat/HP change
    const isAuthoritative = Boolean(data.authoritative);
    if (data.updatedBy === this.uid && !isAuthoritative) return;
    if (data.moverUid === this.uid && !isAuthoritative && !data.dmgAt && !data.respawned && data.killedByUid === undefined) return;
    if (data.hp === undefined && !data.respawned && data.killedByUid === undefined) return;

    if (typeof data.dmgAt === 'number' && data.dmgAt > e.lastRemoteDmgAt && Number(data.dmg) > 0) {
      e.lastRemoteDmgAt = data.dmgAt;
      e.fl = 0.1;
      e.mat.emissive.setHex(0xffffff);
      e.show = 3.5;
      const cr = Boolean(data.dmgCr);
      this.popDamage(
        Math.round(Number(data.dmg)),
        e.g.position.clone().setY(e.g.position.y + 2.4 * Math.max(1, e.s * 0.65)),
        cr
      );
    }

    let incomingHp = e.hp;
    if (data.hp !== undefined && Number.isFinite(Number(data.hp))) {
      const rawHp = Number(data.hp);
      if (rawHp <= 0) {
        incomingHp = 0;
      } else {
        const remoteMax = Number(data.maxHp);
        if (Number.isFinite(remoteMax) && remoteMax > 0 && remoteMax !== e.max) {
          incomingHp = Math.max(1, Math.min(e.max, Math.round((rawHp / remoteMax) * e.max)));
        } else {
          incomingHp = Math.max(1, Math.min(e.max, Math.round(rawHp)));
        }
      }
    }

    const incomingSeq = Number(data.spawnSeq || 0);
    const isNewSeq = incomingSeq > (e.spawnSeq || 0);
    const isGenuineRespawn = Boolean(data.respawned) && (incomingSeq === 0 || isNewSeq);

    if (e.dead && incomingHp > 0 && e.lastKillAt && nowChg - e.lastKillAt < 3000) {
      return;
    }
    if (!e.dead && incomingHp > 0 && incomingHp > e.hp) {
      const canAllowRespawnHeal = isGenuineRespawn && (!e.lastLocalHitAt || nowChg - e.lastLocalHitAt >= 5000);
      if (!canAllowRespawnHeal) {
        return;
      }
    }
    if (e.lastLocalHitAt && nowChg - e.lastLocalHitAt < 2500 && incomingHp > 0 && incomingHp > e.hp) {
      return;
    }

    const prevHp = e.hp;
    e.hp = incomingHp;

    if (e.boss && !e.enraged && e.hp > 0 && (Boolean(data.enraged) || e.hp <= e.max * 0.4)) {
      e.enraged = true;
      e.spd = e.baseSpd * 1.35;
      e.def = Math.round(e.baseDef * 1.3);
      e.atk = Math.max(1, Math.round(e.baseAtk * getMobLevelTierInfo(e.lv, this.P.lv).atkMult * 1.45));
      e.mat.emissive.setHex(0xff1e2d);
    }

    if (e.hp <= 0) {
      const wasAlive = !e.dead && prevHp > 0;
      e.dead = true;
      e.hp = 0;
      e.lastKillAt = nowChg;
      if (!e.boss) {
        const rawResp = Number(data.respawnAt || 0);
        const fallback = e.el ? ELITE_RESPAWN_MS : MOB_RESPAWN_MS;
        const maxCap = nowChg + ELITE_RESPAWN_MS + ELITE_RESPAWN_JITTER + 2000;
        e.respawnAt = rawResp > nowChg + 400 && rawResp <= maxCap ? rawResp : nowChg + fallback;
      } else {
        const rawResp = Number(data.respawnAt || 0);
        const maxCap = nowChg + BOSS_RESPAWN_MS + 5000;
        e.respawnAt = rawResp > nowChg + 400 && rawResp <= maxCap ? rawResp : nowChg + BOSS_RESPAWN_MS;
        this.bossStatusesByMap[this.P.map] = {
          mapIdx: this.P.map,
          mapName: MAPS[this.P.map]?.n || '',
          bossName: MAPS[this.P.map]?.bn || '',
          alive: false,
          hp: 0,
          maxHp: e.max,
          respawnAt: e.respawnAt,
          killedByName: data.killedByName ? sanitizeUsername(data.killedByName) : null,
        };
        this.callbacks.onBossStatusMapUpdate?.({ ...this.bossStatusesByMap });
      }
      e.g.visible = false;
      e.bar.style.display = 'none';
      e.lbl.style.display = 'none';
      if (wasAlive) {
        this.vfx.burst(e.g.position.clone().setY(e.g.position.y + 1), MAPS[this.P.map][e.boss ? 'bc' : 'mc'], e.boss ? 60 : 22, 8, 8, 0.9);
        if (e.boss && data.killedByName) {
          this.callbacks.onToast(`👑 ${MAPS[this.P.map].bn} ถูกปราบโดย ${sanitizeUsername(data.killedByName)}! (สุ่มเกิดใหม่ใน 30 นาที)`);
        }
        if (e.lastLocalHitAt && nowChg - e.lastLocalHitAt < 20000) {
          const m = MAPS[this.P.map];
          const q = this.P.qs[this.P.map];
          const tierInfo = getMobLevelTierInfo(e.lv, this.P.lv);
          const qBonus = questRewardMult(this.P.map, this.P.clr);
          const expRate = qBonus * this.getServerRateMult();
          const goldRate = qBonus * this.getGoldRateMult();
          const diamondRate = this.getDiamondRateMult();
          const bossBonus = e.boss ? getBossRewardMult(this.P.map) : 1;
          const bossOrder = e.boss ? this.activeBossOrders[this.P.map] : undefined;
          const customRew = bossOrder?.customRewards;
          if (e.boss) {
            delete this.activeBossOrders[this.P.map];
          }
          const reqN = questGoal(this.P.map, this.P.clr);
          if (e.boss) {
            const combatIdx = Math.max(0, this.P.map - 1);
            const rg =
              customRew?.gold && customRew.gold > 0
                ? Math.round(customRew.gold * this.getGoldRateMult())
                : Math.max(1, Math.round(350 * (combatIdx + 1) * (combatIdx + 1) * goldRate * bossBonus));
            const rs =
              customRew?.st && customRew.st > 0
                ? Math.round(customRew.st * diamondRate)
                : Math.max(1, Math.round((4 + combatIdx) * bossBonus * diamondRate));
            const rPot =
              customRew?.pot && customRew.pot > 0
                ? Math.round(customRew.pot)
                : Math.max(1, Math.round((1 + Math.floor(combatIdx / 3)) * bossBonus));
            const rExp =
              customRew?.exp && customRew.exp > 0
                ? Math.round(customRew.exp * this.getServerRateMult())
                : Math.round((e.xp + m.bx * 2.0) * expRate * tierInfo.expMult * bossBonus);
            const potTier = this.rollMonsterPotionTier(this.P.map, false, true);
            this.P.gold = Math.min(1000000000, this.P.gold + rg);
            this.P.st = Math.min(10000000, this.P.st + rs);
            this.addPotionToInventory(potTier, rPot);
            this.gainExp(rExp);
            this.gainPetExp(1);
            this.callbacks.onToast(
              `🏆 ร่วมปราบบอสสำเร็จ! (โบนัส +${Math.round((bossBonus - 1) * 100)}%) +${rg.toLocaleString()}G · 💎+${rs} · 🧪Lv.${potTier}+${rPot}`
            );
          } else {
            this.gainExp(Math.round(e.xp * expRate * tierInfo.expMult));
            this.gainPetExp(1);
            q.b = 0;
            if (++q.k >= reqN) {
              q.k = 0;
              const combatIdx = Math.max(0, this.P.map - 1);
              const prevClr = this.P.clr[this.P.map] || 0;
              this.P.clr[this.P.map] = prevClr + 1;
              const qMultExp = questRewardMult(this.P.map, this.P.clr) * this.getServerRateMult();
              const qMultGold = questRewardMult(this.P.map, this.P.clr) * this.getGoldRateMult();
              const qGold = Math.max(10, Math.round(180 * (combatIdx + 1) * qMultGold));
              const qStones = questStoneReward(this.P.map, prevClr, this.P.lv, diamondRate);
              this.P.gold = Math.min(1000000000, this.P.gold + qGold);
              this.P.st = Math.min(10000000, this.P.st + qStones);
              this.gainExp(Math.round(m.mx * 6 * qMultExp));
              this.callbacks.onToast(
                `✅ เควส ${m.n} สำเร็จ! +${qGold.toLocaleString()}G · 💎+${qStones} เพชร (+1.9%/ระดับ)`
              );
            }
          }
          this.callbacks.onPlayerUpdate({ ...this.P });
          this.save();
        }
      }
      if (this.target === e) {
        this.target = null;
        this.manualTargetLock = false;
      }
    } else if (
      e.hp > 0 &&
      e.dead &&
      (isGenuineRespawn || (Number(data.respawnAt || 0) === 0 && (!e.lastKillAt || nowChg - e.lastKillAt > 6000)))
    ) {
      if (e.boss) {
        e.enraged = false;
        e.spd = e.baseSpd;
        e.def = e.baseDef;
        e.mat.emissive.copy(e.base);
        if (typeof data.homeX === 'number' && typeof data.homeZ === 'number') {
          e.homeX = data.homeX;
          e.homeZ = data.homeZ;
        } else if (typeof data.x === 'number' && typeof data.z === 'number') {
          e.homeX = data.x;
          e.homeZ = data.z;
        }
        this.bossStatusesByMap[this.P.map] = {
          mapIdx: this.P.map,
          mapName: MAPS[this.P.map]?.n || '',
          bossName: MAPS[this.P.map]?.bn || '',
          alive: true,
          hp: e.hp,
          maxHp: e.max,
          respawnAt: 0,
          killedByName: null,
        };
        this.callbacks.onBossStatusMapUpdate?.({ ...this.bossStatusesByMap });
      }
      e.dead = false;
      e.summoning = false;
      e.respawnAt = 0;
      e.lastLocalHitAt = 0;
      e.spawnSeq = incomingSeq || nowChg;
      e.sp = 0.25;
      e.g.visible = true;
      e.g.scale.setScalar(e.s * 0.25);
      if (typeof data.x === 'number' && typeof data.z === 'number') {
        e.g.position.set(data.x, this.hAt(data.x, data.z), data.z);
        e.tx = data.x;
        e.tz = data.z;
      }
      e.lastKillAt = 0;
      e.lastLocalHitAt = 0;
      if (e.boss && isGenuineRespawn) {
        this.callbacks.onToast(`👑 บอสโหด ${MAPS[this.P.map].bn} สุ่มเกิดในแผนที่แล้ว!`);
      }
    }
  }

  clearAllEnemies() {
    this.enemies.forEach((e) => {
      this.scene.remove(e.g);
      disposeSceneBranch(e.g);
      if (e.bar.parentNode) e.bar.parentNode.removeChild(e.bar);
      if (e.lbl.parentNode) e.lbl.parentNode.removeChild(e.lbl);
    });
    this.enemies = [];
    this.target = null;
    this.manualTargetLock = false;
  }

  clearDrops() {
    Object.keys(this.worldDrops).forEach((id) => this.removeDropVisual(id));
    this.claimingDrops.clear();
  }

  removeDropVisual(dropId: string) {
    const d = this.worldDrops[dropId];
    if (!d) return;
    this.scene.remove(d.mesh);
    disposeSceneBranch(d.mesh);
    if (d.tagEl.parentNode) d.tagEl.parentNode.removeChild(d.tagEl);
    delete this.worldDrops[dropId];
    this.claimingDrops.delete(dropId);
  }

  createDropVisual(dropId: string, info: Record<string, unknown>) {
    if (this.worldDrops[dropId]) return;
    const x = Number(info.x || 0);
    const z = Number(info.z || 0);
    const y = this.hAt(x, z) + 0.55;
    const type = (info.type === 'st' || info.type === 'pot' || info.type === 'ticket' ? info.type : 'gold') as
      | 'gold'
      | 'st'
      | 'pot'
      | 'ticket';
    const potTier: PotionTier | undefined =
      type === 'pot' ? (info.potTier === 3 ? 3 : info.potTier === 2 ? 2 : 1) : undefined;
    const col =
      type === 'st'
        ? 0x5ce1ff
        : type === 'pot'
        ? potTier === 3
          ? 0xe11d48
          : potTier === 2
          ? 0xf43f5e
          : 0xfb7185
        : type === 'ticket'
        ? 0xc084fc
        : 0xffd23a;
    const mesh = new THREE.Mesh(getDropOctaGeo(), getSharedDropMat(col));
    mesh.position.set(x, y, z);
    this.scene.add(mesh);

    const tagEl = document.createElement('div');
    tagEl.style.cssText =
      type === 'ticket'
        ? 'position:fixed;transform:translate(-50%,-100%);pointer-events:none;display:none;z-index:4;background:#1a0d2ee6;border:1px solid #c084fccc;color:#f3e8ff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:8px;white-space:nowrap'
        : 'position:fixed;transform:translate(-50%,-100%);pointer-events:none;display:none;z-index:4;background:#090f22cc;border:1px solid #ffd23a88;color:#ffe57f;font-size:10px;font-weight:700;padding:2px 6px;border-radius:8px;white-space:nowrap';
    tagEl.textContent = String(info.label || 'ดรอป');
    this.overlayLayer.appendChild(tagEl);
    this.worldDrops[dropId] = {
      id: dropId,
      type,
      amount: Number(info.amount || 1),
      potTier,
      label: String(info.label || 'ดรอป'),
      ticketId: info.ticketId ? String(info.ticketId) : undefined,
      x,
      y,
      z,
      mesh,
      tagEl,
      isLocal: Boolean(info.isLocal),
    };
  }

  spawnLocalDrop(
    x: number,
    z: number,
    type: 'gold' | 'st' | 'pot' | 'ticket',
    amount: number,
    label: string,
    ticketId?: string,
    potTier?: PotionTier
  ) {
    const cleanAmount = Math.max(1, Math.round(amount));
    const dropId = `local_${sNow()}_${Math.random().toString(36).slice(2, 9)}`;
    this.createDropVisual(dropId, {
      type,
      amount: cleanAmount,
      potTier,
      label,
      ticketId,
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      isLocal: true,
    });
  }

  addPotionToInventory(tier: PotionTier, amount: number) {
    const tiers = normPotTiers(this.P.potTiers, this.P.pot);
    const key = tier === 3 ? 't3' : tier === 2 ? 't2' : 't1';
    tiers[key] = Math.min(999, tiers[key] + Math.max(0, Math.round(amount)));
    this.P.potTiers = tiers;
    this.P.pot = Math.min(999, tiers.t1 + tiers.t2 + tiers.t3);
  }

  rollMonsterPotionTier(mapIdx: number, isElite: boolean, isBoss: boolean): PotionTier {
    const zoneBonus = Math.min(0.18, Math.max(0, mapIdx - 1) * 0.015);
    const r = Math.random();
    if (isBoss) {
      if (r < 0.45 + zoneBonus * 0.5) return 3;
      if (r < 0.8) return 2;
      return 1;
    }
    if (isElite) {
      if (r < 0.2 + zoneBonus * 0.6) return 3;
      if (r < 0.62) return 2;
      return 1;
    }
    if (r < 0.08 + zoneBonus * 0.5) return 3;
    if (r < 0.34 + zoneBonus * 0.6) return 2;
    return 1;
  }

  spawnSharedDropToServer(
    x: number,
    z: number,
    type: 'gold' | 'st' | 'pot',
    amount: number,
    label: string,
    potTier?: PotionTier
  ) {
    const cleanAmount = Math.max(1, Math.round(amount));
    const cleanX = Number(x.toFixed(2));
    const cleanZ = Number(z.toFixed(2));
    const dropId = `drop_${sNow()}_${Math.random().toString(36).slice(2, 9)}`;

    if (worldSocket.isConnected()) {
      worldSocket.sendDropSpawn(this.P.map, {
        id: dropId,
        type,
        amount: cleanAmount,
        potTier: type === 'pot' ? potTier || 1 : undefined,
        label,
        x: cleanX,
        z: cleanZ,
      });
    } else {
      this.createDropVisual(dropId, {
        type,
        amount: cleanAmount,
        potTier: type === 'pot' ? potTier || 1 : undefined,
        label,
        x: cleanX,
        z: cleanZ,
        isLocal: true,
      });
    }
  }

  grantPickedDropReward(
    dropId: string,
    dType: 'gold' | 'st' | 'pot' | 'ticket',
    rawAmount: number,
    ticketId?: string,
    potTier?: PotionTier
  ) {
    if (this.claimedDropHistory.has(dropId)) return;
    this.claimedDropHistory.add(dropId);
    if (this.claimedDropHistory.size > 500) {
      const oldest = this.claimedDropHistory.values().next().value;
      if (oldest) this.claimedDropHistory.delete(oldest);
    }
    const maxCap = dType === 'gold' ? 500000 : dType === 'st' ? 200 : dType === 'ticket' ? 10 : 10;
    const amount = Math.max(1, Math.min(maxCap, Math.round(rawAmount)));
    this.removeDropVisual(dropId);
    sfx('drop');
    if (dType === 'gold') {
      this.P.gold = Math.min(1000000000, this.P.gold + amount);
      if (this.dungeonActive) this.dungeonEarned.gold += amount;
      this.callbacks.onToast(`📦 เก็บ +${amount.toLocaleString()}G`);
    } else if (dType === 'st') {
      this.P.st = Math.min(10000000, this.P.st + amount);
      if (this.dungeonActive) this.dungeonEarned.diamonds += amount;
      this.callbacks.onToast(`💎 เก็บเพชร +${amount}`);
    } else if (dType === 'ticket' && ticketId) {
      const dg = DUNGEONS.find((entry) => entry.id === ticketId);
      const nextTickets = { ...(this.P.dungeonTickets || {}) };
      nextTickets[ticketId] = Math.min(999, (nextTickets[ticketId] || 0) + amount);
      this.P.dungeonTickets = nextTickets;
      this.callbacks.onToast(`🎫 เก็บ ${dg?.ticketName || 'ใบดันเจี้ยน'} +${amount}`);
    } else {
      const tier: PotionTier = potTier === 3 ? 3 : potTier === 2 ? 2 : 1;
      const pDef = getPotionTierDef(tier);
      this.addPotionToInventory(tier, amount);
      this.callbacks.onToast(`🧪 เก็บโพชั่น ${pDef.shortName} (+${pDef.heal.toLocaleString()} HP) x${amount}`);
    }
    if (this.dungeonActive) this.emitDungeonHud(true);
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.save();
  }

  claimWorldDrop(dropId: string) {
    const d = this.worldDrops[dropId];
    if (!d || this.claimingDrops.has(dropId) || this.claimedDropHistory.has(dropId)) return;
    const mapIdx = this.P.map;
    this.claimingDrops.add(dropId);
    d.mesh.visible = false;
    d.tagEl.style.display = 'none';

    if (d.isLocal) {
      this.grantPickedDropReward(dropId, d.type, d.amount, d.ticketId, d.potTier);
      return;
    }

    if (worldSocket.isConnected()) {
      worldSocket.claimDrop(mapIdx, dropId).then((wsRes) => {
        if (this.disposed) return;
        if (wsRes.ok) {
          this.grantPickedDropReward(dropId, wsRes.type || d.type, wsRes.amount ?? d.amount, d.ticketId, wsRes.potTier ?? d.potTier);
        } else {
          this.removeDropVisual(dropId);
        }
      });
    } else {
      this.grantPickedDropReward(dropId, d.type, d.amount, d.ticketId, d.potTier);
    }
  }

  updatePetCompanion(dt: number) {
    const pet = this.P.pet;
    if (!pet?.acquired) {
      if (this.petRig) this.petRig.root.visible = false;
      return;
    }
    if (!this.petRig || this.petRig.tier !== getPetClassTier(pet.lv)) {
      this.syncPetRig(false);
    }
    if (!this.petRig) return;

    if (this.isDead || this.isSwitchingMap) {
      this.petRig.root.visible = false;
      return;
    }
    this.petRig.root.visible = true;

    let targetDrop =
      this.petTargetDropId &&
      this.worldDrops[this.petTargetDropId] &&
      !this.claimingDrops.has(this.petTargetDropId) &&
      !this.claimedDropHistory.has(this.petTargetDropId)
        ? this.worldDrops[this.petTargetDropId]
        : null;

    if (targetDrop) {
      const dropToPl = Math.hypot(targetDrop.x - this.pl.position.x, targetDrop.z - this.pl.position.z);
      if (dropToPl > 48) {
        targetDrop = null;
        this.petTargetDropId = null;
      }
    }

    if (!targetDrop) {
      let bestDist = 44;
      let bestDropId: string | null = null;
      for (const dropId of Object.keys(this.worldDrops)) {
        const d = this.worldDrops[dropId];
        if (!d || this.claimingDrops.has(dropId) || this.claimedDropHistory.has(dropId)) continue;
        const distFromPl = Math.hypot(d.x - this.pl.position.x, d.z - this.pl.position.z);
        if (distFromPl <= 44) {
          const distFromPet = Math.hypot(d.x - this.petPos.x, d.z - this.petPos.z);
          if (distFromPet < bestDist) {
            bestDist = distFromPet;
            bestDropId = dropId;
          }
        }
      }
      if (bestDropId) {
        this.petTargetDropId = bestDropId;
        targetDrop = this.worldDrops[bestDropId];
      } else {
        this.petTargetDropId = null;
      }
    }

    let moving = false;
    if (targetDrop) {
      this.petIsFetchingDrop = true;
      const dx = targetDrop.x - this.petPos.x;
      const dz = targetDrop.z - this.petPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.2) {
        const claimedId = targetDrop.id;
        this.petTargetDropId = null;
        this.claimWorldDrop(claimedId);
      } else if (dist > 0.01) {
        const step = Math.min(dist, 17.5 * dt);
        this.petPos.x += (dx / dist) * step;
        this.petPos.z += (dz / dist) * step;
        this.petTargetYaw = Math.atan2(dx, dz);
        moving = true;
      }
    } else {
      this.petIsFetchingDrop = false;
      const pyaw = this.pl.rotation.y || 0;
      const homeX = this.pl.position.x - Math.cos(pyaw) * 1.65 - Math.sin(pyaw) * 1.25;
      const homeZ = this.pl.position.z + Math.sin(pyaw) * 1.65 - Math.cos(pyaw) * 1.25;
      const dx = homeX - this.petPos.x;
      const dz = homeZ - this.petPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 28) {
        this.petPos.x = homeX;
        this.petPos.z = homeZ;
      } else if (dist > 0.14) {
        const speed = Math.min(15.5, 4.5 + dist * 2.8);
        const step = Math.min(dist, speed * dt);
        this.petPos.x += (dx / dist) * step;
        this.petPos.z += (dz / dist) * step;
        this.petTargetYaw = Math.atan2(dx, dz);
        moving = dist > 0.35;
      } else {
        this.petTargetYaw = pyaw;
      }
    }

    const desiredY = this.hAt(this.petPos.x, this.petPos.z);
    this.petPos.y = THREE.MathUtils.damp(this.petPos.y, desiredY, 12, dt);
    this.petRig.root.position.copy(this.petPos);
    const yawDiff = ((this.petTargetYaw - this.petRig.root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.petRig.root.rotation.y += yawDiff * (1 - Math.exp(-14 * dt));
    animatePetDragonRig(this.petRig, this.tm, moving, this.petIsFetchingDrop);
  }

  checkDropPickups() {
    if (this.isDead) return;
    const mapIdx = this.P.map;
    Object.keys(this.worldDrops).forEach((dropId) => {
      const d = this.worldDrops[dropId];
      if (!d || this.claimingDrops.has(dropId)) return;
      if (this.claimedDropHistory.has(dropId)) {
        this.removeDropVisual(dropId);
        return;
      }
      d.mesh.rotation.y += this.dt * 2.5;
      d.mesh.position.y = d.y + Math.sin(this.tm * 4) * 0.14;
      _scratchA.set(d.mesh.position.x, d.y + 0.65, d.mesh.position.z);
      const [sx, sy, vis] = this.scr(_scratchA);
      const dist = Math.hypot(d.x - this.pl.position.x, d.z - this.pl.position.z);
      if (vis && dist < 38) {
        d.tagEl.style.display = 'block';
        d.tagEl.style.left = sx + 'px';
        d.tagEl.style.top = sy + 'px';
      } else d.tagEl.style.display = 'none';

      if (dist < 3.6) {
        this.claimWorldDrop(dropId);
      }
    });

    if (this.dungeonActive) return;

    const nowTs = sNow();
    this.chests.forEach((c) => {
      if (c.opened) {
        if (c.respawnAt && nowTs >= c.respawnAt) {
          c.opened = false;
          c.claiming = false;
          c.g.visible = true;
        }
        return;
      }
      if (c.claiming) return;
      if (Math.hypot(c.x - this.pl.position.x, c.z - this.pl.position.z) < 3.5) {
        c.claiming = true;
        const nextRespawnAt = nowTs + 20000;

        const onChestWon = (respAt: number) => {
          c.opened = true;
          c.respawnAt = respAt;
          c.g.visible = false;
          const combatIdx = Math.max(0, this.P.map - 1);
          const goldMult = questRewardMult(this.P.map, this.P.clr) * this.getGoldRateMult();
          const boxGold = Math.max(25, Math.round((80 + combatIdx * 95) * goldMult));
          const boxStone = Math.max(1, Math.round((1 + Math.floor(combatIdx / 3)) * this.getDiamondRateMult()));
          this.P.gold = Math.min(1000000000, this.P.gold + boxGold);
          this.P.st = Math.min(10000000, this.P.st + boxStone);
          let chestPotTxt = '';
          if (Math.random() < 0.65) {
            const cTier = this.rollMonsterPotionTier(this.P.map, true, false);
            this.addPotionToInventory(cTier, 1);
            chestPotTxt = ` · 🧪Lv.${cTier}+1`;
          }
          const chestPos = new THREE.Vector3(c.x, this.hAt(c.x, c.z), c.z);
          this.vfx.burst(chestPos.clone().setY(chestPos.y + 0.8), 0xffd23a, 24, 5, 6, 0.7);
          this.broadcastSkillFx('nova', 0xffd23a, 0.7, chestPos, 0, chestPos);
          sfx('chest');
          this.callbacks.onToast(`🎁 เปิดกล่องสมบัติ! +${boxGold}G · 💎+${boxStone}${chestPotTxt}`);
          this.callbacks.onPlayerUpdate({ ...this.P });
          this.save();
        };

        if (worldSocket.isConnected()) {
          worldSocket.claimChest(mapIdx, c.idx).then((res) => {
            c.claiming = false;
            if (this.disposed) return;
            if (res.ok) {
              onChestWon(res.respawnAt || nextRespawnAt);
            } else {
              c.opened = true;
              c.respawnAt = res.respawnAt || nextRespawnAt;
              c.g.visible = false;
            }
          });
          return;
        }

        c.claiming = false;
        onChestWon(nextRespawnAt);
      }
    });
  }

  // ==================== COMBAT & SKILLS ====================
  alive = (e: MobEntity | null): e is MobEntity => !!e && !e.dead && e.hp > 0 && this.enemies.includes(e);

  near(r: number, q?: THREE.Vector3): MobEntity | null {
    const pos = q || this.pl.position;
    let best: MobEntity | null = null;
    let dist = r;
    for (const e of this.enemies) {
      if (!this.alive(e)) continue;
      const x = Math.hypot(e.g.position.x - pos.x, e.g.position.z - pos.z);
      const eff = Math.max(0, x - e.s * 0.55);
      if (eff < dist) {
        dist = eff;
        best = e;
      }
    }
    return best;
  }

  faceMob(e: MobEntity) {
    this.playerTargetYaw = Math.atan2(e.g.position.x - this.pl.position.x, e.g.position.z - this.pl.position.z);
    this.pl.rotation.y = this.playerTargetYaw;
    this.yawLockTimer = 0.22;
  }

  facePos(px: number, pz: number) {
    this.playerTargetYaw = Math.atan2(px - this.pl.position.x, pz - this.pl.position.z);
    this.pl.rotation.y = this.playerTargetYaw;
    this.yawLockTimer = 0.22;
  }

  cycleTarget() {
    if (this.disposed || this.isDead || this.isSwitchingMap) return;
    if (MAPS[this.P.map]?.isTown) {
      this.callbacks.onToast('🏰 อยู่ในเขตเมืองปลอดภัย ไม่มีเป้าหมายต่อสู้');
      return;
    }

    type TargetCandidate =
      | { kind: 'pvp'; rp: RemotePlayerEntity; dist: number; id: string }
      | { kind: 'mob'; mob: MobEntity; dist: number; id: string };

    const candidates: TargetCandidate[] = [];
    if (this.isPvpActiveHere()) {
      Object.values(this.remotePlayers).forEach((rp) => {
        if (rp.isDead) return;
        const dist = rp.rig.root.position.distanceTo(this.pl.position);
        if (dist <= 36) candidates.push({ kind: 'pvp', rp, dist, id: `pvp:${rp.uid}` });
      });
    }

    const nearMobs = this.enemies
      .filter((e) => this.alive(e))
      .map((mob) => ({
        kind: 'mob' as const,
        mob,
        dist: mob.g.position.distanceTo(this.pl.position),
        id: `mob:${mob.id}`,
      }))
      .filter((m) => m.dist <= 38)
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 6);

    candidates.sort((a, b) => a.dist - b.dist);
    candidates.push(...nearMobs);

    if (candidates.length === 0) {
      this.target = null;
      this.pvpTargetUid = null;
      this.manualTargetLock = false;
      this.callbacks.onToast('🎯 ไม่พบเป้าหมายใกล้เคียงในระยะ');
      return;
    }

    const curId = this.pvpTargetUid ? `pvp:${this.pvpTargetUid}` : this.target ? `mob:${this.target.id}` : '';
    const curIdx = candidates.findIndex((c) => c.id === curId);
    const next = candidates[(curIdx + 1) % candidates.length];

    if (next.kind === 'pvp') {
      this.pvpTargetUid = next.rp.uid;
      this.target = null;
      this.manualTargetLock = true;
      this.facePos(next.rp.rig.root.position.x, next.rp.rig.root.position.z);
      this.callbacks.onToast(`⚔️ ล็อกเป้า PvP: ${sanitizeUsername(next.rp.data.username) || 'ผู้เล่น'}`);
    } else {
      this.target = next.mob;
      this.pvpTargetUid = null;
      this.manualTargetLock = true;
      this.faceMob(next.mob);
      const m = MAPS[this.P.map];
      this.callbacks.onToast(
        `🎯 ล็อกเป้า: Lv.${next.mob.lv} ${next.mob.boss ? m.bn : m.mn} (ตีตัวนี้จนตาย)`
      );
    }
  }

  clearTarget() {
    this.target = null;
    this.pvpTargetUid = null;
    this.manualTargetLock = false;
    this.callbacks.onToast('🔓 ปลดล็อกเป้าหมายแล้ว');
  }

  cyclePvpTarget() {
    if (!this.isPvpActiveHere()) {
      this.cycleTarget();
      return;
    }
    const candidates = Object.values(this.remotePlayers)
      .filter((rp) => !rp.isDead)
      .sort(
        (a, b) =>
          a.rig.root.position.distanceTo(this.pl.position) -
          b.rig.root.position.distanceTo(this.pl.position)
      );
    if (candidates.length === 0) {
      this.pvpTargetUid = null;
      this.callbacks.onToast('⚔️ ยังไม่พบผู้เล่นอื่นที่ยังมีชีวิตในแผนที่นี้');
      return;
    }
    const curIdx = candidates.findIndex((rp) => rp.uid === this.pvpTargetUid);
    const nextRp = candidates[(curIdx + 1) % candidates.length];
    this.pvpTargetUid = nextRp.uid;
    this.target = null;
    this.facePos(nextRp.rig.root.position.x, nextRp.rig.root.position.z);
    this.callbacks.onToast(`⚔️ ล็อกเป้า PvP: ${sanitizeUsername(nextRp.data.username) || 'ผู้เล่น'}`);
  }

  findPvpInRange(range = 6.5): RemotePlayerEntity | null {
    if (!this.pvpOK()) return null;
    const duelPartnerUid = this.getDuelPartnerUid();
    if (this.isInActiveDuelFight() && duelPartnerUid && this.remotePlayers[duelPartnerUid]) {
      const dRp = this.remotePlayers[duelPartnerUid];
      if (!dRp.isDead && dRp.rig.root.position.distanceTo(this.pl.position) <= range + 2.2) return dRp;
      return null;
    }
    if (this.pvpTargetUid && this.remotePlayers[this.pvpTargetUid]) {
      const sel = this.remotePlayers[this.pvpTargetUid];
      if (this.isPvpTargetValid(sel) && sel.rig.root.position.distanceTo(this.pl.position) <= range + 2) return sel;
    }
    let best: RemotePlayerEntity | null = null;
    let bestD = range;
    Object.values(this.remotePlayers).forEach((rp) => {
      if (!this.isPvpTargetValid(rp)) return;
      const d = rp.rig.root.position.distanceTo(this.pl.position);
      if (d <= bestD) {
        bestD = d;
        best = rp;
      }
    });
    return best;
  }

  sendPvpHit(rp: RemotePlayerEntity, rawDmg: number) {
    if (!this.isPvpTargetValid(rp)) return;
    const now = performance.now();
    const prevAt = this.lastPvpSendByUid[rp.uid] || 0;
    if (now - prevAt < 50) return;
    this.lastPvpSendByUid[rp.uid] = now;
    const st = this.getDerivedStats();
    const cr = Math.random() * 100 < st.critRate;
    const dmg = Math.max(
      1,
      Math.min(
        Math.max(25, st.atk * 18),
        Math.round(rawDmg * (0.92 + Math.random() * 0.16) * (cr ? st.critDmg : 1))
      )
    );
    rp.hitT = 0.16;
    this.popDamage(dmg, rp.rig.root.position.clone().setY(rp.rig.root.position.y + 2.7), cr, { prefix: '⚔️' });
    this.vfx.burst(rp.rig.root.position.clone().setY(rp.rig.root.position.y + 1.2), cr ? 0x38bdf8 : 0xffffff, cr ? 10 : 6, 4, 4, 0.35);

    const hitId = `pvp_${sNow()}_${Math.random().toString(36).slice(2, 9)}`;
    const ts = Math.max(sNow(), worldSocket.now());
    worldSocket.sendPvpHit({
      hitId,
      fromUid: this.uid,
      fromName: this.P.username,
      toUid: rp.uid,
      dmg,
      armorPenPct: st.armorPenPct || 0,
      accuracy: st.accuracy || 95,
      ts,
    });
  }

  broadcastSkillFx(
    type: string,
    colorHex: number,
    scale: number,
    pos: THREE.Vector3,
    yaw: number,
    targetPos?: THREE.Vector3 | null,
    animMeta?: { anim?: SkillAnimKind; dur?: number; isBasic?: boolean; comboStep?: number; isEvade?: boolean; classTier?: 1 | 2 | 3 }
  ) {
    const classTier = animMeta?.classTier ?? getClassTierInfo(this.P.classId, this.P.lv, this.P.unlockedClassTier).tier;
    const fxPayload: WsFxPayload = {
      uid: this.uid,
      map: this.P.map,
      classId: this.P.classId,
      classTier,
      type,
      c: Number(colorHex) || 0x66ffcc,
      sc: Math.max(0.2, Math.min(3, Number(scale) || 1)),
      x: Number(Math.max(-120, Math.min(120, pos.x)).toFixed(2)),
      y: Number(Math.max(-10, Math.min(50, pos.y)).toFixed(2)),
      z: Number(Math.max(-120, Math.min(120, pos.z)).toFixed(2)),
      ry: Number(yaw.toFixed(2)),
      tx: targetPos ? Number(Math.max(-120, Math.min(120, targetPos.x)).toFixed(2)) : null,
      ty: targetPos ? Number(Math.max(-10, Math.min(50, targetPos.y)).toFixed(2)) : null,
      tz: targetPos ? Number(Math.max(-120, Math.min(120, targetPos.z)).toFixed(2)) : null,
      anim: animMeta?.anim || null,
      dur: animMeta?.dur ? Number(animMeta.dur.toFixed(2)) : null,
      isBasic: Boolean(animMeta?.isBasic),
      comboStep: animMeta?.comboStep ?? null,
      isEvade: Boolean(animMeta?.isEvade),
      ts: Math.max(sNow(), worldSocket.now()),
    };

    worldSocket.sendFx(fxPayload);
  }

  hitMob(e: MobEntity, rawBaseDmg: number, _col?: string) {
    if (!this.mobsOK() || !this.alive(e)) return;
    if (e.tierKey !== getMobLevelTierInfo(e.lv, this.P.lv).key) {
      this.syncMobLevelBalance(e, false);
    }
    const st = this.getDerivedStats();
    const baseAtk = Math.max(1, Number(rawBaseDmg) || st.atk);
    const evFactor = e.boss ? 12 + e.lv * 0.6 : 5 + e.lv * 0.35;
    const hitChance = e.boss
      ? Math.max(92, Math.min(99.5, st.accuracy - evFactor * 0.15))
      : Math.max(78, Math.min(99, st.accuracy - evFactor * 0.35));
    if (Math.random() * 100 > hitChance) {
      this.pop('MISS', e.g.position.clone().setY(e.g.position.y + 2.3 * Math.max(1, e.s * 0.65)), '#9bb4d8', false);
      return;
    }

    const mobDef = Math.max(0, Number(e.def) || 0) * Math.max(0, 1 - (st.armorPenPct || 0) / 100);
    const defReduction = e.boss ? Math.min(0.45, mobDef / (mobDef + 260)) : mobDef / (mobDef + 50);
    const variance = 0.92 + Math.random() * 0.16;
    const targetBonusMult = 1 + (e.boss ? st.bossDmgPct || 0 : st.mobDmgPct || 0) / 100;
    let dmg = baseAtk * variance * targetBonusMult * (1 - defReduction * (e.boss ? 1 : 0.8));
    const cr = Math.random() * 100 < st.critRate;
    if (cr) dmg *= st.critDmg;
    const finalDmg = Math.max(1, Math.round(dmg));
    e.lastLocalHitAt = sNow();
    e.hp = Math.max(0, e.hp - finalDmg);
    sfx(cr ? 'crit' : 'hit', this.P.classId);
    e.fl = 0.1;
    e.mat.emissive.setHex(0xffffff);
    e.show = 3.5;
    if (!e.boss) e.kb = 0.12;

    this.popDamage(finalDmg, e.g.position.clone().setY(e.g.position.y + 2.4 * Math.max(1, e.s * 0.65)), cr);
    this.vfx.burst(e.g.position.clone().setY(e.g.position.y + 1), cr ? 0x38bdf8 : 0xffffff, cr ? 12 : 5, 4, 4, 0.5);

    if (st.lifestealPct > 0 && !this.isDead && this.P.hp < st.maxHp) {
      const leach = Math.max(1, Math.round(finalDmg * (st.lifestealPct / 100)));
      this.P.hp = Math.min(st.maxHp, this.P.hp + leach);
    }

    if (e.boss && !e.enraged && e.hp > 0 && e.hp <= e.max * 0.4) {
      e.enraged = true;
      e.spd *= 1.35;
      e.atk = Math.round(e.atk * 1.45);
      e.def = Math.round(e.def * 1.3);
      e.mat.emissive.setHex(0xff1e2d);
      this.callbacks.onToast('🔥 บอสโหดคลั่ง! พลังโจมตี เกราะ และความเร็วพุ่งสูงขึ้น!');
    }
    if (e.hp <= 0) this.killMob(e, finalDmg, cr);
    else
      this.pushMobStateToServer(e, {
        lastHitAt: e.lastLocalHitAt,
        dmg: finalDmg,
        dmgCr: cr,
        dmgAt: e.lastLocalHitAt,
        moverUid: this.uid,
        respawned: false,
      });
  }

  killMob(e: MobEntity, killDmg?: number, killCr?: boolean) {
    if (e.dead && !e.summoning) return;
    const tierInfo = getMobLevelTierInfo(e.lv, this.P.lv);
    const killTs = sNow();
    e.dead = true;
    e.summoning = false;
    e.hp = 0;
    e.rpBlock = 0;
    e.lastKillAt = killTs;
    e.lastLocalHitAt = 0;
    sfx(e.boss ? 'boss' : 'kill');
    const delay = e.boss
      ? BOSS_RESPAWN_MS
      : e.el
      ? ELITE_RESPAWN_MS + Math.random() * ELITE_RESPAWN_JITTER
      : MOB_RESPAWN_MS + Math.random() * MOB_RESPAWN_JITTER;
    e.respawnAt = killTs + delay;
    e.g.visible = false;
    e.bar.style.display = 'none';
    e.lbl.style.display = 'none';
    const dmgPayload =
      killDmg && killDmg > 0
        ? { dmg: Math.round(killDmg), dmgCr: Boolean(killCr), dmgAt: killTs }
        : {};
    this.pushMobStateToServer(
      e,
      e.boss
        ? {
            killedByUid: this.uid,
            killedByName: this.P.username,
            summoned: false,
            respawnAt: e.respawnAt,
            ...dmgPayload,
          }
        : { killedByUid: this.uid, ...dmgPayload }
    );

    this.vfx.burst(e.g.position.clone().setY(e.g.position.y + 1), MAPS[this.P.map][e.boss ? 'bc' : 'mc'], e.boss ? 70 : 26, 9, 9, 1);
    this.vfx.ring(e.g.position, 0xffffff, e.boss ? 9 : 4, 0.6, e.g.position.y + 0.15);
    if (this.target === e) {
      this.target = null;
      this.manualTargetLock = false;
    }

    const m = MAPS[this.P.map];
    const q = this.P.qs[this.P.map];
    const qBonus = questRewardMult(this.P.map, this.P.clr);
    const expRate = qBonus * this.getServerRateMult();
    const goldRate = qBonus * this.getGoldRateMult();
    const diamondRate = this.getDiamondRateMult();
    const bossBonus = e.boss ? getBossRewardMult(this.P.map) : 1;
    const bossOrder = e.boss ? this.activeBossOrders[this.P.map] : undefined;
    const customRew = bossOrder?.customRewards;
    if (e.boss && !this.dungeonActive) {
      delete this.activeBossOrders[this.P.map];
    }

    const gd = Math.max(1, Math.round(m.mx * (1 + Math.random()) * (e.boss ? 6 : e.el ? 3 : 1) * goldRate * bossBonus));
    if (!e.boss) {
      this.gainExp(Math.round(e.xp * expRate * tierInfo.expMult));
    }
    this.gainPetExp(1);

    const dx = e.g.position.x;
    const dz = e.g.position.z;

    if (this.dungeonActive) {
      const dgGold = Math.max(15, Math.round(gd * 1.35));
      this.spawnLocalDrop(dx + (Math.random() - 0.5) * 1.6, dz + (Math.random() - 0.5) * 1.6, 'gold', dgGold, `💰 +${dgGold}G`);
      const dgSt = Math.max(1, Math.round((1 + Math.floor(Math.random() * 2)) * diamondRate));
      this.spawnLocalDrop(dx + (Math.random() - 0.5) * 2, dz + (Math.random() - 0.5) * 2, 'st', dgSt, `💎 เพชร +${dgSt}`);
      if (Math.random() < (e.boss ? 1 : e.el ? 0.55 : 0.16)) {
        const potTier = this.rollMonsterPotionTier(this.P.map, e.el, e.boss);
        this.spawnLocalDrop(dx + (Math.random() - 0.5) * 2, dz + (Math.random() - 0.5) * 2, 'pot', 1, `🧪 โพชั่น Lv.${potTier} +1`, undefined, potTier);
      }
      if (e.boss) {
        this.gainExp(Math.round((e.xp + m.bx * 1.5) * expRate * tierInfo.expMult));
        this.completeDungeonClear();
        return;
      }
      this.emitDungeonHud(true);
      this.callbacks.onPlayerUpdate({ ...this.P });
      this.save();
      return;
    }

    this.spawnSharedDropToServer(dx + (Math.random() - 0.5) * 1.6, dz + (Math.random() - 0.5) * 1.6, 'gold', gd, `💰 +${gd}G`);
    const combatIdx = Math.max(0, this.P.map - 1);
    const dropChanceMult = diamondRate;
    if (Math.random() < Math.min(1, (e.boss ? 1 : e.el ? 0.9 : 0.3) * dropChanceMult)) {
      const stAmt = Math.max(1, Math.round((e.boss ? 4 + combatIdx : e.el ? 3 : 1) * diamondRate * bossBonus));
      this.spawnSharedDropToServer(dx + (Math.random() - 0.5) * 2, dz + (Math.random() - 0.5) * 2, 'st', stAmt, `💎 เพชร +${stAmt}`);
    }
    if (Math.random() < Math.min(1, (e.boss ? 1 : e.el ? 0.55 : 0.14) * dropChanceMult)) {
      const potAmt = e.boss ? Math.max(1, Math.round((1 + Math.floor(combatIdx / 3)) * bossBonus)) : 1;
      const potTier = this.rollMonsterPotionTier(this.P.map, e.el, e.boss);
      this.spawnSharedDropToServer(
        dx + (Math.random() - 0.5) * 2,
        dz + (Math.random() - 0.5) * 2,
        'pot',
        potAmt,
        `🧪 โพชั่น Lv.${potTier} +${potAmt}`,
        potTier
      );
    }
    if (Math.random() < 0.025 && DUNGEONS.length > 0) {
      const randDg = DUNGEONS[Math.floor(Math.random() * DUNGEONS.length)];
      this.spawnLocalDrop(
        dx + (Math.random() - 0.5) * 2.2,
        dz + (Math.random() - 0.5) * 2.2,
        'ticket',
        1,
        `🎫 ${randDg.ticketName}`,
        randDg.id
      );
    }

    const reqN = questGoal(this.P.map, this.P.clr);
    if (e.boss) {
      const rg =
        customRew?.gold && customRew.gold > 0
          ? Math.round(customRew.gold * this.getGoldRateMult())
          : Math.max(1, Math.round(350 * (combatIdx + 1) * (combatIdx + 1) * goldRate * bossBonus));
      const rs =
        customRew?.st && customRew.st > 0
          ? Math.round(customRew.st * diamondRate)
          : Math.max(1, Math.round((4 + combatIdx) * bossBonus * diamondRate));
      const rPot =
        customRew?.pot && customRew.pot > 0
          ? Math.round(customRew.pot)
          : Math.max(1, Math.round((1 + Math.floor(combatIdx / 3)) * bossBonus));
      const rExp =
        customRew?.exp && customRew.exp > 0
          ? Math.round(customRew.exp * this.getServerRateMult())
          : Math.round((e.xp + m.bx * 2.0) * expRate * tierInfo.expMult * bossBonus);
      const rewardPotTier = this.rollMonsterPotionTier(this.P.map, false, true);
      this.P.gold = Math.min(1000000000, this.P.gold + rg);
      this.P.st = Math.min(10000000, this.P.st + rs);
      this.addPotionToInventory(rewardPotTier, rPot);
      this.gainExp(rExp);
      this.bossStatusesByMap[this.P.map] = {
        mapIdx: this.P.map,
        mapName: m.n,
        bossName: m.bn,
        alive: false,
        hp: 0,
        maxHp: e.max,
        respawnAt: e.respawnAt,
        killedByName: this.P.username,
      };
      this.callbacks.onBossStatusMapUpdate?.({ ...this.bossStatusesByMap });
      this.callbacks.onToast(
        `🏆 ปราบบอสสำเร็จ! (โบนัส +${Math.round((bossBonus - 1) * 100)}%) +${rg.toLocaleString()}G · 💎+${rs} · 🧪Lv.${rewardPotTier}+${rPot}`
      );
    } else {
      q.b = 0;
      if (++q.k >= reqN) {
        q.k = 0;
        const prevClr = this.P.clr[this.P.map] || 0;
        this.P.clr[this.P.map] = prevClr + 1;
        const qMultExp = questRewardMult(this.P.map, this.P.clr) * this.getServerRateMult();
        const qMultGold = questRewardMult(this.P.map, this.P.clr) * this.getGoldRateMult();
        const qGold = Math.max(10, Math.round(180 * (combatIdx + 1) * qMultGold));
        const qStones = questStoneReward(this.P.map, prevClr, this.P.lv, diamondRate);
        this.P.gold = Math.min(1000000000, this.P.gold + qGold);
        this.P.st = Math.min(10000000, this.P.st + qStones);
        this.gainExp(Math.round(m.mx * 6 * qMultExp));
        this.callbacks.onToast(`✅ เควส ${m.n} สำเร็จ! +${qGold.toLocaleString()}G · 💎+${qStones} เพชร (+1.9%/ระดับ)`);
      }
    }
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.save();
  }

  gainPetExp(baseExp = 1) {
    const pet = normPetData(this.P.pet);
    if (!pet.acquired || pet.lv >= PET_MAX_LEVEL) return;
    const prevLv = pet.lv;
    const prevTier = getPetClassTier(pet.lv);
    const gain = Math.max(0.1, Number((baseExp * this.getPetExpRateMult()).toFixed(2)));
    pet.exp += gain;
    let leveled = false;
    while (pet.lv < PET_MAX_LEVEL && pet.exp >= petNeedExp(pet.lv)) {
      pet.exp -= petNeedExp(pet.lv);
      pet.lv += 1;
      leveled = true;
    }
    if (pet.lv >= PET_MAX_LEVEL) {
      pet.exp = 0;
    }
    this.P.pet = pet;
    if (leveled) {
      const nextTier = getPetClassTier(pet.lv);
      const maxHp = this.getDerivedStats().maxHp;
      if (this.P.hp > maxHp) this.P.hp = maxHp;
      this.P.cp = calcCP(this.P);
      if (pet.lv >= PET_MAX_LEVEL && prevLv < PET_MAX_LEVEL) {
        this.vfx.pillar(this.petPos, 0xfbbf24, 2.0, 32, 1.4);
        this.vfx.burst(this.petPos.clone().setY(this.petPos.y + 0.8), 0xfbbf24, 65, 8, 11, 1.3);
        sfx('levelup');
        this.callbacks.onToast(
          `🌟 สัตว์เลี้ยง Lv.${PET_MAX_LEVEL} สูงสุด! ปลดล็อกโบนัสพิเศษ +5 ช่องออฟชั่น (รวม ${getPetUnlockedSlotCount(pet.lv)} ช่อง)!`
        );
      } else if (nextTier > prevTier) {
        this.syncPetRig(false);
        this.vfx.pillar(this.petPos, nextTier === 3 ? 0xfbbf24 : 0x38bdf8, 1.8, 28, 1.3);
        this.vfx.burst(this.petPos.clone().setY(this.petPos.y + 0.8), nextTier === 3 ? 0xfbbf24 : 0x38bdf8, 55, 7, 10, 1.2);
        sfx('levelup');
        this.callbacks.onToast(
          `🐉 สัตว์เลี้ยงวิวัฒนาการเป็น ${getPetClassTitleTh(nextTier)} (Lv.${pet.lv})! ปลดล็อกช่องออฟชั่น ${getPetUnlockedSlotCount(pet.lv)} ช่อง`
        );
      } else {
        this.vfx.burst(this.petPos.clone().setY(this.petPos.y + 0.6), 0x34d399, 22, 4, 6, 0.85);
        this.callbacks.onToast(`🐲 สัตว์เลี้ยงเลเวลอัพ! Lv.${pet.lv}/${PET_MAX_LEVEL}`);
      }
    }
  }

  gainExp(x: number) {
    let val = Math.max(0, Math.min(50000000, Number(x) || 0));
    if (this.P.lv <= 10) val = Math.round(val * 1.5);
    if (this.dungeonActive) this.dungeonEarned.exp += val;
    this.P.xp += val;
    const prevLv = this.P.lv;
    let leveledUp = false;
    while (this.P.xp >= needExp(this.P.lv) && this.P.lv < MAX_LEVEL) {
      this.P.xp -= needExp(this.P.lv);
      this.P.lv++;
      leveledUp = true;
      this.P.sp = Math.min(1000, this.P.sp + SP_PER_LEVEL);
      this.P.statPts = Math.min(MAX_STAT_PTS, this.P.statPts + STAT_PTS_PER_LEVEL);
      this.P.hp = this.getDerivedStats().maxHp;
      this.callbacks.onToast(`⭐ LEVEL UP! Lv.${this.P.lv} (+${STAT_PTS_PER_LEVEL} สเตตัส, +${SP_PER_LEVEL} SP)`);
      this.vfx.pillar(this.pl.position, 0xffe27a, 1.5, 30, 1.2);
      sfx('levelup');
      this.vfx.burst(this.pl.position.clone().setY(this.pl.position.y + 1), 0xffe27a, 50, 7, 10, 1.2);
    }
    if (leveledUp) {
      const pet = normPetData(this.P.pet);
      const curClassTier = this.P.unlockedClassTier ?? 1;
      if (prevLv < PET_UNLOCK_PLAYER_LV && this.P.lv >= PET_UNLOCK_PLAYER_LV && !pet.acquired) {
        this.callbacks.onToast('🐉 ปลดล็อกเควสสัตว์เลี้ยงแล้ว! ไปคุยกับ NPC หน้าปราสาทเมืองอันเดอร์กราว');
      }
      if (prevLv < 30 && this.P.lv >= 30 && curClassTier < 2) {
        this.callbacks.onToast('⚔️ ถึง Lv.30 แล้ว! ไปเลื่อนขั้นคลาส 2 ที่ NPC หน้าปราสาทเมืองอันเดอร์กราว');
      }
      if (prevLv < 80 && this.P.lv >= 80 && curClassTier < 3) {
        this.callbacks.onToast('👑 ถึง Lv.80 แล้ว! ไปเลื่อนขั้นคลาส 3 ที่ NPC หน้าปราสาทเมืองอันเดอร์กราว');
      }
      this.P.cp = calcCP(this.P);
      this.enemies.forEach((e) => this.syncMobLevelBalance(e, false));
    }
    if (this.P.lv >= MAX_LEVEL) this.P.xp = Math.min(this.P.xp, needExp(this.P.lv));
  }

  useSkillSlot(slotIndex: number) {
    if (
      this.disposed ||
      this.isDead ||
      this.isSwitchingMap ||
      this.actionLock > 0.02 ||
      this.skillTimer > 0.02 ||
      this.evadeAnimTimer > 0.02 ||
      slotIndex < 0 ||
      slotIndex > TOTAL_SKILL_SLOTS ||
      this.pcd[slotIndex] > 0
    ) {
      return;
    }
    const cls = getClassDef(this.P.classId);
    const st = this.getDerivedStats();
    const pvpt = this.findPvpInRange(cls.attackRange + 1.5);

    if (slotIndex === 0) {
      // Class-specific 3-hit basic attack combo!
      const candMob = this.alive(this.target)
        ? this.target
        : this.near(cls.attackRange + (this.P.classId === 'mage' ? 3.5 : 1.5));
      if (pvpt && pvpt.rig.root.position.distanceTo(this.pl.position) <= cls.attackRange + 1) {
        this.facePos(pvpt.rig.root.position.x, pvpt.rig.root.position.z);
      } else if (
        candMob &&
        candMob.g.position.distanceTo(this.pl.position) - candMob.s * 0.55 <=
          cls.attackRange + (this.P.classId === 'mage' ? 3.5 : 1.5)
      ) {
        this.faceMob(candMob);
      }

      const isAssn = this.P.classId === 'assassin';
      const isMage = this.P.classId === 'mage';
      this.pmax[0] = isAssn ? 0.38 : isMage ? 0.44 : 0.42;
      this.pcd[0] = this.pmax[0];
      this.actionLock = isAssn ? 0.13 : 0.16;
      this.attackDuration = isAssn ? 0.22 : 0.28;
      this.attackTimer = this.attackDuration;
      this.comboStep = (this.comboStep + 1) % 3;
      this.comboResetTimer = 1.6;
      this.callbacks.onComboChange(this.comboStep + 1);
      sfx('swing', this.P.classId);

      const comboMult = this.comboStep === 2 ? (isAssn ? 1.28 : 1.38) : this.comboStep === 1 ? (isAssn ? 1.12 : 1.15) : 1.0;

      if (isMage) {
        const fwd = new THREE.Vector3(Math.sin(this.pl.rotation.y), 0, Math.cos(this.pl.rotation.y));
        const dest = pvpt
          ? pvpt.rig.root.position.clone()
          : candMob
          ? candMob.g.position.clone()
          : this.pl.position.clone().add(fwd.multiplyScalar(10));
        this.broadcastSkillFx('mage_proj', 0x38bdf8, 0.85, this.pl.position, this.pl.rotation.y, dest, {
          isBasic: true,
          comboStep: this.comboStep,
          dur: this.attackDuration,
        });
        this.vfx.mageProjectile(this.pl.position, dest, 0x38bdf8, () => {
          if (this.isDead || this.disposed) return;
          if (pvpt) this.sendPvpHit(pvpt, st.atk * comboMult);
          else if (candMob && this.alive(candMob)) this.hitMob(candMob, st.atk * comboMult, '#7dd3fc');
        });
      } else if (isAssn) {
        this.vfx.renderSkillVisual('twin_hit', 0xf43f5e, this.pl.position, this.pl.position, this.pl.rotation.y, false, this.P.classId);
        this.broadcastSkillFx('twin_hit', 0xf43f5e, 0.9, this.pl.position, this.pl.rotation.y, null, {
          isBasic: true,
          comboStep: this.comboStep,
          dur: this.attackDuration,
        });
        // Twin rapid dagger hits!
        this.vfx.later(0.06, () => {
          if (this.isDead || this.disposed) return;
          const pHit = this.findPvpInRange(4.3);
          if (pHit) {
            this.sendPvpHit(pHit, st.atk * 0.52 * comboMult);
            return;
          }
          const mHit =
            this.alive(this.target) && this.target.g.position.distanceTo(this.pl.position) - this.target.s * 0.55 <= 4.3
              ? this.target
              : this.near(4.3);
          if (mHit) this.hitMob(mHit, st.atk * 0.52 * comboMult, '#fb7185');
        });
        this.vfx.later(0.14, () => {
          if (this.isDead || this.disposed) return;
          const pHit = this.findPvpInRange(4.3);
          if (pHit) {
            this.sendPvpHit(pHit, st.atk * 0.52 * comboMult);
            return;
          }
          const mHit =
            this.alive(this.target) && this.target.g.position.distanceTo(this.pl.position) - this.target.s * 0.55 <= 4.3
              ? this.target
              : this.near(4.3);
          if (mHit) this.hitMob(mHit, st.atk * 0.52 * comboMult, '#34d399');
        });
      } else {
        this.vfx.renderSkillVisual('hit', 0xaadfff, this.pl.position, this.pl.position, this.pl.rotation.y, false, this.P.classId);
        this.broadcastSkillFx('hit', 0xaadfff, 0.85, this.pl.position, this.pl.rotation.y, null, {
          isBasic: true,
          comboStep: this.comboStep,
          dur: this.attackDuration,
        });
        this.vfx.later(0.1, () => {
          if (this.isDead || this.disposed) return;
          const pHit = this.findPvpInRange(4.6);
          if (pHit) {
            this.sendPvpHit(pHit, st.atk * comboMult);
            return;
          }
          const mHit =
            this.alive(this.target) && this.target.g.position.distanceTo(this.pl.position) - this.target.s * 0.55 <= 4.6
              ? this.target
              : this.near(4.6);
          if (mHit) this.hitMob(mHit, st.atk * comboMult);
        });
      }
      return;
    }

    const skills = getClassSkills(this.P.classId);
    const s = skills.find((x) => x.id === this.P.bar[slotIndex - 1]);
    if (!s || s.category === 'passive' || !(this.P.sk[s.id] > 0)) return;
    const effClassTier = getClassTierInfo(this.P.classId, this.P.lv, this.P.unlockedClassTier).tier;
    if (s.classTier > effClassTier) {
      this.callbacks.onToast(`🔒 ต้องเลื่อนขั้นเป็นคลาส ${s.classTier} ที่ NPC หน้าปราสาทก่อนใช้สกิลนี้`);
      return;
    }
    if (pvpt) this.facePos(pvpt.rig.root.position.x, pvpt.rig.root.position.z);
    else {
      const t = this.alive(this.target) ? this.target : this.near(16);
      if (t) this.faceMob(t);
    }
    this.pmax[slotIndex] = skillCdOf(s, this.P, this.buff, this.buffBonus);
    this.pcd[slotIndex] = this.pmax[slotIndex];
    const castDur = Math.max(0.32, (s.dur || 0.22) + 0.14);
    this.actionLock = castDur;
    this.castSkill(s);
  }

  clearShadowClones() {
    this.shadowClones.forEach((sc) => {
      this.scene.remove(sc.rig.root);
      sc.rig.dispose();
    });
    this.shadowClones = [];
  }

  spawnAssassinShadowClones(origin: THREE.Vector3, targetCenter: THREE.Vector3, count: number, colorHex: number, radius = 7) {
    if (this.disposed) return;
    const maxActive = 10;
    for (let i = 0; i < count && this.shadowClones.length < maxActive; i++) {
      const rig = createCharacterRig('assassin', { skinTone: '#111827', hairColor: '#0f172a', hairStyle: 2, accentColor: '#f43f5e' }, 'f0', 0);
      rig.root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if (m && 'transparent' in m) {
              m.transparent = true;
              m.opacity = 0.72;
              if ('emissive' in m && (m as THREE.MeshStandardMaterial).emissive) {
                (m as THREE.MeshStandardMaterial).emissive.setHex(i % 2 ? 0x1e1b2e : colorHex);
                (m as THREE.MeshStandardMaterial).emissiveIntensity = 0.6;
              }
            }
          });
        }
      });

      const liveMobs = this.enemies.filter((e) => this.alive(e) && e.g.position.distanceTo(origin) <= radius + 4);
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const start = origin.clone().add(new THREE.Vector3(Math.cos(ang) * 2.1, 0, Math.sin(ang) * 2.1));
      start.y = this.hAt(start.x, start.z);
      const end = liveMobs.length
        ? liveMobs[i % liveMobs.length].g.position.clone()
        : targetCenter.clone().add(new THREE.Vector3(Math.cos(ang + 1.2) * (radius * 0.55), 0, Math.sin(ang + 1.2) * (radius * 0.55)));
      end.y = this.hAt(end.x, end.z);

      rig.root.position.copy(start);
      rig.root.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
      this.scene.add(rig.root);
      this.shadowClones.push({
        rig,
        start,
        end,
        t: 0,
        dur: 0.42 + i * 0.05,
        walkPhase: i * 1.4,
        slashed: false,
        colorHex,
      });
    }
  }

  castSkill(s: SkillDef) {
    const st = this.getDerivedStats();
    const A = st.atk * skillDmgMultOf(s, this.P);
    const p = this.pl.position.clone();
    const c = s.c;
    const f = new THREE.Vector3(Math.sin(this.pl.rotation.y), 0, Math.cos(this.pl.rotation.y));
    const hc = '#' + c.toString(16).padStart(6, '0');
    const L = Math.max(1, this.P.sk[s.id] || 1);
    const t = this.alive(this.target) ? this.target : this.near(16);
    const pvpt = this.findPvpInRange(14);
    const qTarget = pvpt
      ? pvpt.rig.root.position.clone()
      : t
      ? t.g.position.clone()
      : p.clone().add(f.clone().multiplyScalar(this.P.classId === 'mage' ? 8 : 6));
    const K = s.t;
    const classTier = getClassTierInfo(this.P.classId, this.P.lv, this.P.unlockedClassTier).tier;

    this.skillAnim = s.anim;
    this.skillDuration = Math.max(0.32, s.dur + 0.14);
    this.skillTimer = this.skillDuration;

    if (!(K === 'dash' && this.P.classId === 'mage')) {
      this.vfx.renderSkillVisual(K, c, p, qTarget, this.pl.rotation.y, false, this.P.classId, classTier);
      this.broadcastSkillFx(K, c, 1, p, this.pl.rotation.y, qTarget, {
        anim: s.anim,
        dur: this.skillDuration,
        classTier,
      });
    }
    skillSfx(K, this.P.classId);

    if (
      this.P.classId === 'assassin' &&
      (K === 'flurry' || K === 'a_lv30' || K === 'storm' || K === 'tempest' || K === 'imperium' || K === 'eternity')
    ) {
      const cloneCount = K === 'flurry' || K === 'a_lv30' ? 2 : K === 'tempest' || K === 'eternity' ? 4 : 3;
      this.spawnAssassinShadowClones(p, qTarget, cloneCount, c, s.range || 8);
    }

    const aoe = (r: number, mult = 1, fn?: (e: MobEntity) => void, q?: THREE.Vector3) => {
      if (this.disposed) return;
      const center = q || this.pl.position;
      for (const e of this.enemies.slice()) {
        if (this.alive(e) && Math.hypot(e.g.position.x - center.x, e.g.position.z - center.z) < r + e.s * 0.75) {
          this.hitMob(e, A * mult, hc);
          fn?.(e);
        }
      }
      if (this.pvpOK()) {
        Object.values(this.remotePlayers).forEach((rp) => {
          if (!rp.isDead && Math.hypot(rp.rig.root.position.x - center.x, rp.rig.root.position.z - center.z) < r + 1.5) {
            this.sendPvpHit(rp, A * mult);
          }
        });
      }
    };

    const rngBonus = this.P.classId === 'mage' ? 2.0 : 0;
    const isMage = this.P.classId === 'mage';
    const spellCenter = isMage ? qTarget : p;

    if (s.category === 'buff' || s.buffEffect) {
      const be = s.buffEffect;
      const dur = (be?.baseDurSec ?? 5) + (be?.durPerLv ?? 0.5) * L;
      const nextEntry: ActiveBuffSnapshot & ActiveBuffHudItem = {
        skillId: s.id,
        name: s.n,
        remainingSec: dur,
        totalSec: dur,
        atkPct: be?.atkPct ?? 0.045,
        dmgReducePct: be?.dmgReducePct ?? 0.045,
        critRate: be?.critRate ?? 0,
        critDmg: be?.critDmg ?? 0,
        evaRate: be?.evaRate ?? 0,
        cdrPct: be?.cdrPct ?? 0,
      };
      const existingIdx = this.activeBuffs.findIndex((b) => b.skillId === s.id);
      if (existingIdx >= 0) {
        this.activeBuffs[existingIdx] = nextEntry;
      } else {
        this.activeBuffs.push(nextEntry);
      }
      this.syncAggregatedBuffState(true);
      if (be?.healPctBase) {
        const mhp = st.maxHp;
        const healAmt = mhp * (be.healPctBase + (be.healPctPerLv ?? 0.04) * (L - 1));
        this.P.hp = Math.min(mhp, this.P.hp + healAmt);
        this.pop('+HP', p.clone().setY(p.y + 3.4), '#6f9', true);
      }
      if (be?.toastText) {
        this.callbacks.onToast(be.toastText);
      }
      this.vfx.later(0.12, () => aoe(s.range + rngBonus, 1, undefined, p));
      this.callbacks.onPlayerUpdate({ ...this.P });
      this.save();
    } else if (K === 'arc') {
      this.vfx.later(0.12, () => {
        if (this.disposed) return;
        for (const e of this.enemies.slice()) {
          if (!this.alive(e)) continue;
          const d = e.g.position.clone().sub(p);
          d.y = 0;
          const len = d.length();
          if (len < 2.2 + e.s * 0.6 || (len < 11 + rngBonus + e.s * 0.6 && d.normalize().dot(f) > 0.1)) {
            this.hitMob(e, A, hc);
          }
        }
        if (this.pvpOK()) {
          Object.values(this.remotePlayers).forEach((rp) => {
            if (!rp.isDead && rp.rig.root.position.distanceTo(p) < 11 + rngBonus) this.sendPvpHit(rp, A);
          });
        }
      });
    } else if (K === 's_lv30') {
      this.vfx.later(0.14, () => {
        if (this.disposed) return;
        for (const e of this.enemies.slice()) {
          if (!this.alive(e)) continue;
          const d = e.g.position.clone().sub(p);
          d.y = 0;
          const len = d.length();
          if (len < 6.5 + e.s * 0.7 || (len < 13.5 + e.s * 0.7 && d.normalize().dot(f) > -0.15)) {
            this.hitMob(e, A, hc);
          }
        }
        if (this.pvpOK()) {
          Object.values(this.remotePlayers).forEach((rp) => {
            if (!rp.isDead && rp.rig.root.position.distanceTo(p) < 13.5) this.sendPvpHit(rp, A);
          });
        }
      });
    } else if (K === 'm_lv30') {
      const center = qTarget.clone();
      this.vfx.later(0.18, () => aoe(13.5, 1, undefined, center));
    } else if (K === 'a_lv30') {
      this.vfx.later(0.1, () => aoe(10.5, 0.54, undefined, p));
      this.vfx.later(0.24, () => aoe(11.5, 0.56, undefined, p));
    } else if (K === 'nova') {
      this.vfx.later(0.16, () => aoe(8 + rngBonus, 1, undefined, spellCenter));
    } else if (K === 'gale') {
      this.vfx.later(0.14, () => aoe(7.5 + rngBonus, 1, undefined, isMage ? qTarget : p));
    } else if (K === 'bolt' || K === 'storm') {
      const n = K === 'bolt' ? 5 : 10;
      for (let k = 0; k < n; k++) {
        this.vfx.later(0.08 + k * 0.09, () => {
          if (this.disposed) return;
          const live = this.enemies.filter((e) => this.alive(e) && e.g.position.distanceTo(p) < 18 + rngBonus);
          const lockedAlive = this.alive(this.target) && this.target.g.position.distanceTo(p) < 22 + rngBonus ? this.target : null;
          const q = lockedAlive
            ? lockedAlive.g.position.clone()
            : live.length
            ? live[k % live.length].g.position.clone()
            : pvpt && !pvpt.isDead
            ? pvpt.rig.root.position.clone()
            : new THREE.Vector3(p.x + (Math.random() - 0.5) * 18, 0, p.z + (Math.random() - 0.5) * 18);
          if (k > 0) {
            this.vfx.renderSkillVisual('bolt', c, p, q, this.pl.rotation.y, false, this.P.classId, classTier);
            this.broadcastSkillFx('bolt', c, 0.9, p, this.pl.rotation.y, q, { classTier });
          }
          aoe(isMage ? 4.4 : 3.5, K === 'bolt' ? 0.22 : 0.13, undefined, q);
        });
      }
    } else if (K === 'dash') {
      if (isMage) {
        // Instant spatial blink teleport for Mage
        const startPos = this.pl.position.clone();
        const dist = 11.5;
        this.pl.position.addScaledVector(f, dist);
        if (this.townController) this.resolveTownCollisions();
        if (this.dungeonActive) {
          this.clampDungeonBounds();
        } else if (MAPS[this.P.map]?.isArena) {
          this.clampArenaBounds();
        } else {
          const maxR = MAPS[this.P.map]?.isTown ? 69 : 118;
          const r = Math.hypot(this.pl.position.x, this.pl.position.z);
          if (r > maxR) {
            this.pl.position.x *= maxR / r;
            this.pl.position.z *= maxR / r;
          }
        }
        this.pl.position.y = this.hAt(this.pl.position.x, this.pl.position.z);
        const destPos = this.pl.position.clone();
        this.vfx.renderSkillVisual('dash', c, startPos, destPos, this.pl.rotation.y, false, 'mage', classTier);
        this.broadcastSkillFx('dash', c, 1, startPos, this.pl.rotation.y, destPos, {
          anim: s.anim,
          dur: this.skillDuration,
          classTier,
        });
        this.syncSelfToServer(true);
        this.vfx.later(0.06, () => aoe(5.8, 1, undefined, destPos));
      } else {
        const hs = new Set<string>();
        const isKnightShieldDash = this.P.classId === 'swordsman';
        this.vfx.fx(new THREE.Object3D(), 0.24, (k, dt) => {
          this.pl.position.addScaledVector(f, 30 * dt);
          if (this.dungeonActive) {
            this.clampDungeonBounds();
          } else if (MAPS[this.P.map]?.isArena) {
            this.clampArenaBounds();
          } else {
            const r = Math.hypot(this.pl.position.x, this.pl.position.z);
            if (r > 118) {
              this.pl.position.x *= 118 / r;
              this.pl.position.z *= 118 / r;
            }
          }
          const hitRadExtra = isKnightShieldDash ? 3.6 + k * 2.2 : 3.4;
          const dashDmg = isKnightShieldDash ? A * 0.85 : A;
          for (const e of this.enemies.slice()) {
            if (this.alive(e) && !hs.has(e.id) && e.g.position.distanceTo(this.pl.position) < hitRadExtra + e.s * 0.55) {
              hs.add(e.id);
              this.hitMob(e, dashDmg, hc);
            }
          }
          if (this.pvpOK()) {
            Object.values(this.remotePlayers).forEach((rp) => {
              if (!rp.isDead && !hs.has(rp.uid) && rp.rig.root.position.distanceTo(this.pl.position) < hitRadExtra + 0.2) {
                hs.add(rp.uid);
                this.sendPvpHit(rp, dashDmg);
              }
            });
          }
        });
        if (isKnightShieldDash) {
          this.vfx.later(0.18, () => aoe(5.4, 0.28));
        }
      }
    } else if (K === 'lance') {
      this.vfx.later(0.14, () => {
        if (this.disposed) return;
        for (const e of this.enemies.slice()) {
          if (!this.alive(e)) continue;
          const d = e.g.position.clone().sub(p);
          d.y = 0;
          const len = d.length();
          if (len < 2.2 + e.s * 0.6 || (len < 12 + rngBonus + e.s * 0.6 && d.normalize().dot(f) > 0.38)) {
            this.hitMob(e, A, hc);
          }
        }
        if (this.pvpOK()) {
          Object.values(this.remotePlayers).forEach((rp) => {
            if (rp.isDead) return;
            const d = rp.rig.root.position.clone().sub(p);
            d.y = 0;
            const len = d.length();
            if (len < 2.8 || (len < 12 + rngBonus && d.normalize().dot(f) > 0.3)) {
              this.sendPvpHit(rp, A);
            }
          });
        }
      });
    } else if (K === 'dragon' && this.P.classId === 'swordsman') {
      // Outbound golden shield pierce + turnaround lightning pull-back toward knight
      this.vfx.later(0.16, () => {
        if (this.disposed) return;
        for (const e of this.enemies.slice()) {
          if (!this.alive(e)) continue;
          const d = e.g.position.clone().sub(p);
          d.y = 0;
          const len = d.length();
          if (len < 3.0 + e.s * 0.6 || (len < 15.5 + e.s * 0.6 && d.normalize().dot(f) > 0.25)) {
            this.hitMob(e, A * 0.52, hc);
          }
        }
        if (this.pvpOK()) {
          Object.values(this.remotePlayers).forEach((rp) => {
            if (rp.isDead) return;
            const d = rp.rig.root.position.clone().sub(p);
            d.y = 0;
            const len = d.length();
            if (len < 3.2 || (len < 15.5 && d.normalize().dot(f) > 0.25)) {
              this.sendPvpHit(rp, A * 0.52);
            }
          });
        }
      });
      this.vfx.later(0.54, () => {
        if (this.disposed) return;
        aoe(
          15.5,
          0.56,
          (e) => {
            if (!e.boss && this.alive(e)) {
              const pullDir = p.clone().sub(e.g.position);
              pullDir.y = 0;
              const distToKnight = pullDir.length();
              if (distToKnight > 2.2) {
                pullDir.normalize();
                const pullAmt = Math.min(3.5, distToKnight - 1.8);
                e.g.position.x += pullDir.x * pullAmt;
                e.g.position.z += pullDir.z * pullAmt;
                e.g.position.y = this.hAt(e.g.position.x, e.g.position.z);
              }
            }
          },
          p
        );
      });
    } else if (K === 'frost' || K === 'chain' || K === 'tidal' || K === 'solar' || K === 'lunar' || K === 'sand' || K === 'dragon') {
      const rMap: Record<string, number> = {
        frost: 9,
        chain: 8.5,
        tidal: 9.5,
        solar: this.P.classId === 'swordsman' ? 12.5 : 10.5,
        lunar: 10.5,
        sand: 11,
        dragon: 14,
      };
      const delaySec = K === 'solar' && this.P.classId === 'swordsman' ? 0.2 : 0.18;
      this.vfx.later(delaySec, () => aoe((rMap[K] || 9) + rngBonus, 1, undefined, spellCenter));
    } else if (K === 'meteor') {
      const q = qTarget.clone();
      this.vfx.later(0.75, () => aoe(8 + rngBonus, 1, undefined, q));
    } else if (K === 'flurry') {
      if (isMage) {
        // Mage: 6 falling Ice Star Seals (visuals handled by renderSkillVisual('flurry', ... 'mage'))
        for (let k = 0; k < 6; k++) {
          this.vfx.later(0.2 + k * 0.105, () => {
            aoe(6.5 + rngBonus, 0.19, undefined, spellCenter);
          });
        }
      } else {
        for (let k = 0; k < 6; k++) {
          this.vfx.later(0.08 + k * 0.09, () => {
            this.vfx.slash(spellCenter, this.pl.rotation.y + k, 1.6, k % 2 ? 0xffffff : c, spellCenter.y + 1.2);
            aoe(6 + rngBonus, 0.19, undefined, spellCenter);
          });
        }
      }
    } else if (K === 'rift') {
      const q = qTarget.clone();
      this.vfx.later(0.2, () => aoe(11.5 + rngBonus, 1, undefined, q));
    } else if (K === 'volc') {
      [0, 1, 2].forEach((k) =>
        this.vfx.later(0.16 + k * 0.22, () => {
          const r = 5 + k * 4;
          this.vfx.ring(spellCenter, c, r * 1.1, 0.6, spellCenter.y + 0.15);
          aoe(r + 1 + rngBonus, 0.38, undefined, spellCenter);
        })
      );
    } else if (K === 'sword') {
      const q = isMage ? qTarget.clone() : p.clone().add(f.clone().multiplyScalar(6));
      q.y = this.hAt(q.x, q.z);
      this.vfx.later(0.75, () => aoe(18, 1, undefined, q));
    } else if (K === 'valkyrie') {
      const center = isMage ? qTarget.clone() : p.clone();
      [0, 1].forEach((pulse) => {
        this.vfx.later(0.16 + pulse * 0.24, () => {
          aoe(12.5 + rngBonus, 0.54, undefined, center);
        });
      });
    } else if (K === 'tempest') {
      const center = isMage ? qTarget.clone() : p.clone();
      [0, 1, 2, 3].forEach((pulse) => {
        this.vfx.later(0.12 + pulse * 0.2, () => {
          aoe(14 + rngBonus, 0.28, undefined, center);
        });
      });
    } else if (K === 'imperium') {
      const center = isMage ? qTarget.clone() : p.clone().add(f.clone().multiplyScalar(5));
      center.y = this.hAt(center.x, center.z);
      this.vfx.later(0.22, () => aoe(15 + rngBonus, 0.38, undefined, center));
      this.vfx.later(0.66, () => aoe(18.5 + rngBonus, 0.72, undefined, center));
    } else if (K === 'eternity') {
      const center = isMage ? qTarget.clone() : p.clone().add(f.clone().multiplyScalar(4));
      center.y = this.hAt(center.x, center.z);
      this.vfx.later(0.18, () => aoe(17 + rngBonus, 0.42, undefined, center));
      this.vfx.later(0.42, () => aoe(20 + rngBonus, 0.78, undefined, center));
    }
  }

  useEvade() {
    if (this.disposed || this.isDead || this.isSwitchingMap || this.evadeCd > 0) return;
    this.evadeActiveMax = getEvadeMaxCd(this.P);
    this.evadeCd = this.evadeActiveMax;
    sfx('evade');

    // Fluidly cancel basic attack / skill windup while walking or mid-combo
    this.actionLock = 0;
    this.attackTimer = 0;
    this.skillTimer = 0;
    this.yawLockTimer = 0.22;
    this.evadeAnimTimer = 0.22;

    // Resolve active movement vector (Manual WASD/Arrows/Joystick -> AutoRun -> Facing)
    const rightIn = this.keys.d || this.keys.arrowright ? 1 : 0;
    const leftIn = this.keys.a || this.keys.arrowleft ? 1 : 0;
    const downIn = this.keys.s || this.keys.arrowdown ? 1 : 0;
    const upIn = this.keys.w || this.keys.arrowup ? 1 : 0;
    let mx = rightIn - leftIn + (this.keys.jx || 0);
    let mz = downIn - upIn + (this.keys.jy || 0);
    const ml = Math.hypot(mx, mz);

    if (ml > 0.05) {
      mx /= ml;
      mz /= ml;
      const cc = Math.cos(this.camYaw);
      const ss = Math.sin(this.camYaw);
      this.evadeDirX = mx * cc + mz * ss;
      this.evadeDirZ = -mx * ss + mz * cc;
      this.playerTargetYaw = Math.atan2(this.evadeDirX, this.evadeDirZ);
      this.pl.rotation.y = this.playerTargetYaw;
    } else if (this.autoOn && this.autoMove) {
      this.evadeDirX = this.autoMove.x;
      this.evadeDirZ = this.autoMove.z;
      this.playerTargetYaw = Math.atan2(this.evadeDirX, this.evadeDirZ);
      this.pl.rotation.y = this.playerTargetYaw;
    } else {
      this.evadeDirX = Math.sin(this.pl.rotation.y);
      this.evadeDirZ = Math.cos(this.pl.rotation.y);
    }

    const col = this.P.classId === 'assassin' ? 0xf43f5e : this.P.classId === 'mage' ? 0xa855f7 : 0x5ce1ff;
    this.vfx.ring(this.pl.position, col, 3.2, 0.35, this.pl.position.y + 0.15);
    this.vfx.burst(this.pl.position.clone().setY(this.pl.position.y + 1), col, 14, 5, 4, 0.4);
    this.broadcastSkillFx('dash', col, 0.8, this.pl.position, this.pl.rotation.y, null, { isEvade: true });
  }

  selectPotionTier(tier: PotionTier) {
    this.P.selectedPotTier = normSelectedPotTier(tier);
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.save();
  }

  drinkPotion(fromAuto = false, requestedTier?: PotionTier): boolean {
    const mhp = computeDerivedStats(this.P, this.buff).maxHp;
    const tiers = normPotTiers(this.P.potTiers, this.P.pot);
    const totalPot = tiers.t1 + tiers.t2 + tiers.t3;
    if (this.disposed || this.isDead || totalPot <= 0 || this.P.hp >= mhp) return false;
    if (this.potCd > 0) {
      if (!fromAuto) {
        this.callbacks.onToast(`⏳ โพชั่นคูลดาวน์ (${this.potCd.toFixed(1)} วิ)`);
      }
      return false;
    }
    const pref = requestedTier || normSelectedPotTier(this.P.selectedPotTier);
    const order: PotionTier[] = pref === 3 ? [3, 2, 1] : pref === 2 ? [2, 3, 1] : [1, 2, 3];
    const chosenTier = order.find((t) => tiers[t === 3 ? 't3' : t === 2 ? 't2' : 't1'] > 0);
    if (!chosenTier) return false;
    const def = getPotionTierDef(chosenTier);
    tiers[def.key] = Math.max(0, tiers[def.key] - 1);
    this.P.potTiers = tiers;
    this.P.pot = Math.min(999, tiers.t1 + tiers.t2 + tiers.t3);
    this.P.selectedPotTier = chosenTier;

    this.potMaxCd = POTION_COOLDOWN_SEC;
    this.potCd = this.potMaxCd;
    sfx('potion');
    const healed = Math.min(def.heal, mhp - this.P.hp);
    this.P.hp = Math.min(mhp, this.P.hp + def.heal);
    this.vfx.burst(this.pl.position.clone().setY(this.pl.position.y + 1.2), 0xff6699, 18, 4, 5, 0.5);
    this.pop(`+${healed.toLocaleString()} HP (${def.shortName})`, this.pl.position.clone().setY(this.pl.position.y + 3.1), '#ff85b3', true);
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.save();
    return true;
  }

  toggleAuto() {
    this.autoOn = !this.autoOn;
    if (!this.autoOn) this.autoMove = null;
    this.callbacks.onAutoStateChange(this.autoOn);
    this.callbacks.onToast(this.autoOn ? '🤖 ออโต้: เปิด' : '🤖 ออโต้: ปิด');
  }

  autoPick(): { t: MobEntity | RemotePlayerEntity; kind: 'mob' | 'pl'; d: number } | null {
    const R = this.P.auto.range;
    const mode = this.P.auto.mode;

    // Strictly stick to the currently locked monster until it dies (never switch mid-kill!)
    if (mode !== 'players' && this.target && this.alive(this.target)) {
      const lockedDist = Math.hypot(
        this.target.g.position.x - this.pl.position.x,
        this.target.g.position.z - this.pl.position.z
      );
      if (this.manualTargetLock || lockedDist - this.target.s * 0.6 <= Math.max(R * 1.8, R + 22)) {
        return { t: this.target, kind: 'mob', d: lockedDist };
      }
    }

    // Also preserve a locked PvP player until defeated
    if (mode !== 'mobs' && this.isPvpActiveHere() && this.pvpTargetUid) {
      const curRp = this.remotePlayers[this.pvpTargetUid];
      if (curRp && this.isPvpTargetValid(curRp)) {
        const rpDist = Math.hypot(
          curRp.rig.root.position.x - this.pl.position.x,
          curRp.rig.root.position.z - this.pl.position.z
        );
        if (this.manualTargetLock || rpDist <= Math.max(R * 1.6, R + 16)) {
          return { t: curRp, kind: 'pl', d: rpDist };
        }
      }
    }

    if (this.target && !this.alive(this.target)) {
      this.target = null;
      this.manualTargetLock = false;
    }

    let best: MobEntity | RemotePlayerEntity | null = null;
    let bd = 1e9;
    let kind: 'mob' | 'pl' = 'mob';

    if (mode !== 'players') {
      for (const e of this.enemies) {
        if (!this.alive(e)) continue;
        const d = Math.hypot(e.g.position.x - this.pl.position.x, e.g.position.z - this.pl.position.z);
        if (d - e.s * 0.6 <= R && d < bd) {
          best = e;
          bd = d;
          kind = 'mob';
        }
      }
    }
    if (mode !== 'mobs' && this.isPvpActiveHere()) {
      for (const uid in this.remotePlayers) {
        const rp = this.remotePlayers[uid];
        if (!this.isPvpTargetValid(rp)) continue;
        const d = Math.hypot(rp.rig.root.position.x - this.pl.position.x, rp.rig.root.position.z - this.pl.position.z);
        if (d <= R && d < bd) {
          best = rp;
          bd = d;
          kind = 'pl';
        }
      }
    }
    return best ? { t: best, kind, d: bd } : null;
  }

  autoTick() {
    this.autoMove = null;
    if (!this.autoOn || MAPS[this.P.map]?.isTown || this.isDead || this.isSwitchingMap || this.evadeAnimTimer > 0) return;
    const mhp = this.getDerivedStats().maxHp;
    if (
      this.potCd <= 0 &&
      this.P.auto.potOn &&
      this.P.pot > 0 &&
      performance.now() - this.autoPotT > 400 &&
      (this.P.hp / mhp) * 100 <= this.P.auto.potPct
    ) {
      this.autoPotT = performance.now();
      this.drinkPotion(true);
    }
    const pk = this.autoPick();
    if (!pk) return;
    if (pk.kind === 'mob') {
      this.target = pk.t as MobEntity;
      this.pvpTargetUid = null;
    } else {
      this.pvpTargetUid = (pk.t as RemotePlayerEntity).uid;
      this.target = null;
    }
    const tp = pk.kind === 'mob' ? (pk.t as MobEntity).g.position : (pk.t as RemotePlayerEntity).rig.root.position;
    const dx = tp.x - this.pl.position.x;
    const dz = tp.z - this.pl.position.z;
    const d = Math.hypot(dx, dz);
    const cls = getClassDef(this.P.classId);
    const reach = (cls.id === 'mage' ? 8.5 : 3.0) + (pk.kind === 'mob' ? (pk.t as MobEntity).s * 0.6 : 0);
    if (d > reach && d > 0.01) this.autoMove = { x: dx / d, z: dz / d };
    if (this.actionLock > 0.02 || this.skillTimer > 0.02 || this.evadeAnimTimer > 0.02) return;

    const skills = getClassSkills(this.P.classId);
    const effClassTier = getClassTierInfo(this.P.classId, this.P.lv, this.P.unlockedClassTier).tier;
    let bestBuffSlot = 0;
    let bestBuffScore = -1;
    let bestAttackSlot = 0;
    let bestAttackScore = -1;
    for (let i = 1; i <= TOTAL_SKILL_SLOTS; i++) {
      const id = this.P.bar[i - 1];
      if (this.P.auto.mask[i - 1] !== '1' || !id || !(this.P.sk[id] > 0) || this.pcd[i] > 0) continue;
      const sObj = skills.find((x) => x.id === id);
      if (!sObj || sObj.category === 'passive' || sObj.classTier > effClassTier) continue;
      const sLv = Math.max(1, Number(this.P.sk[id] || 1));
      if (sObj.category === 'buff') {
        const isHeal = Boolean(sObj.buffEffect?.healPctBase);
        if (
          (isHeal && this.P.hp > mhp * 0.72) ||
          (!isHeal && this.activeBuffs.some((b) => b.skillId === sObj.id))
        ) {
          continue;
        }
        const buffScore = (isHeal ? 2000 : 1000) + sObj.lv * 10 + sLv;
        if (buffScore > bestBuffScore) {
          bestBuffScore = buffScore;
          bestBuffSlot = i;
        }
        continue;
      }
      const atkScore = sObj.baseMult * (1 + 0.045 * (sLv - 1)) * 1000 + sObj.lv * 10 + sLv;
      if (atkScore > bestAttackScore) {
        bestAttackScore = atkScore;
        bestAttackSlot = i;
      }
    }
    const chosenSlot = bestBuffSlot > 0 ? bestBuffSlot : bestAttackSlot;
    if (chosenSlot > 0) {
      this.useSkillSlot(chosenSlot);
      return;
    }
    if (this.pcd[0] <= 0) this.useSkillSlot(0);
  }

  hurt(dmg: number, sourceLabel = 'ศัตรู', opts?: { isPvp?: boolean; armorPenPct?: number; accuracy?: number }) {
    const inDuel = this.isInActiveDuelFight();
    if (this.disposed || this.isDead || this.isSwitchingMap || (MAPS[this.P.map]?.isTown && !inDuel)) return;
    const st = this.getDerivedStats();
    const attackerAccPenalty = opts?.isPvp ? Math.max(0, (opts.accuracy ?? 95) - 95) * 0.65 : 0;
    const effEva = Math.max(0, st.evaRate - attackerAccPenalty);
    if (Math.random() * 100 < effEva) {
      this.pop('MISS', this.pl.position.clone().setY(this.pl.position.y + 3.1), '#66ffcc', false);
      return;
    }
    const rawPen = Math.max(0, opts?.armorPenPct || 0);
    const effPen = Math.max(0, rawPen - (st.penResistPct || 0));
    const effDef = st.def * Math.max(0, 1 - effPen / 100);
    const dr = effDef / (effDef + 65);
    const petDmgReduceMult = Math.max(0.4, 1 - (st.dmgReducePct || 0) / 100);
    const buffMult = this.buff > 0 ? Math.max(0.75, 1 - Math.min(0.25, this.buffBonus?.dmgReducePct ?? 0.105)) : 1;
    const taken = Math.max(1, Math.round(dmg * (1 - dr * 0.65) * buffMult * petDmgReduceMult));
    this.P.hp = Math.max(0, this.P.hp - taken);
    this.hitReactTimer = 0.2;
    sfx('hurt');
    this.shake = Math.max(this.shake, 0.22);
    this.triggerFlash('#ff2233');
    this.pop('-' + taken, this.pl.position.clone().setY(this.pl.position.y + 3.1), '#ff5566', true);
    if (this.P.hp <= 0) {
      if (inDuel && this.activeDuel) {
        this.actionLock = 0;
        this.target = null;
        this.pvpTargetUid = null;
        worldSocket.sendDuelDefeated(this.activeDuel.id);
        this.callbacks.onPlayerUpdate({ ...this.P });
        this.syncSelfToServer(true);
        return;
      }
      this.isDead = true;
      sfx('death');
      this.actionLock = 0;
      this.skillTimer = 0;
      this.attackTimer = 0;
      this.activeBuffs = [];
      this.syncAggregatedBuffState(true);
      this.target = null;
      this.pvpTargetUid = null;
      this.manualTargetLock = false;
      if (this.dungeonActive) {
        this.failDungeon('หมดสติภายในดันเจี้ยน');
      } else if (this.isPvpActiveHere() && this.lastPvpAttacker) {
        const killId = `pk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        worldSocket.sendPvpKill({
          killId,
          killerUid: this.lastPvpAttacker.uid,
          killerName: this.lastPvpAttacker.name,
          victimUid: this.uid,
          victimName: this.P.username,
        });
      }
      this.callbacks.onDeath(sourceLabel);
    }
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.syncSelfToServer(true);
  }

  reviveAtStart() {
    this.isDead = false;
    this.clearInputState();
    this.target = null;
    this.pvpTargetUid = null;
    this.manualTargetLock = false;
    this.P.hp = this.getDerivedStats().maxHp;
    if (this.dungeonActive) {
      this.exitDungeon('failed');
      return;
    }
    const needReturnTown = this.P.map !== TOWN_MAP_INDEX;
    this.P.map = TOWN_MAP_INDEX;
    this.P.visitedMaps = normalizeVisitedMaps([...(this.P.visitedMaps || [TOWN_MAP_INDEX]), TOWN_MAP_INDEX], TOWN_MAP_INDEX);
    const spawnZ = 8;
    this.pl.position.set(0, 0, spawnZ);
    this.pl.rotation.y = Math.PI;
    this.playerTargetYaw = Math.PI;
    if (needReturnTown) {
      this.buildMap(TOWN_MAP_INDEX);
    }
    this.pl.position.y = this.hAt(0, spawnZ);
    this.snapCameraImmediate();
    this.syncPetRig(true);
    if (this.skyDome) this.skyDome.position.copy(this.cam.position);
    this.enemies.forEach((e) => (e.cd = 3));
    this.callbacks.onToast('🏠 ฟื้นคืนชีพที่เมืองอันเดอร์กราวแล้ว (ฟรี)');
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.saveNow();
    this.syncSelfToServer(true);
    if (needReturnTown) {
      worldSocket.requestMapSnapshot(TOWN_MAP_INDEX);
    }
  }

  reviveHere() {
    if (this.dungeonActive) {
      this.reviveAtStart();
      return;
    }
    this.isDead = false;
    this.clearInputState();
    const xpLoss = Math.floor(this.P.xp * 0.1);
    const goldLoss = Math.floor(this.P.gold * 0.05);
    this.P.xp = Math.max(0, this.P.xp - xpLoss);
    this.P.gold = Math.max(0, this.P.gold - goldLoss);
    this.P.hp = computeDerivedStats(this.P, this.buff).maxHp;
    this.enemies.forEach((e) => (e.cd = 3));
    this.vfx.pillar(this.pl.position, 0xff7a90, 1.2, 16, 0.8);
    this.callbacks.onToast(`⚡ เกิดจุดปัจจุบัน (-${xpLoss} EXP, -${goldLoss}G)`);
    this.callbacks.onPlayerUpdate({ ...this.P });
    this.saveNow();
    this.syncSelfToServer(true);
  }

  // ==================== VISUAL HELPERS & INPUTS ====================
  triggerFlash(c: string) {
    if (!this.flashEl) return;
    this.flashEl.style.background = c;
    this.flashEl.style.opacity = '0.45';
    this.fl = 0.45;
  }

  scr(v: THREE.Vector3): [number, number, boolean] {
    _projVec.copy(v).project(this.cam);
    return [(_projVec.x * 0.5 + 0.5) * window.innerWidth, (-_projVec.y * 0.5 + 0.5) * window.innerHeight, _projVec.z < 1];
  }

  popDamage(dmg: number, v: THREE.Vector3, isCrit: boolean, opts?: { prefix?: string }) {
    const [x, y, ok] = this.scr(v);
    if (!ok) return;
    const jitterX = (Math.random() - 0.5) * (isCrit ? 26 : 34);
    const jitterY = (Math.random() - 0.5) * 14;
    const driftX = (Math.random() - 0.5) * 26;
    const el = document.createElement('div');
    el.className = isCrit ? 'dmg-float-crit' : 'dmg-float-normal';
    el.style.left = `${Math.round(x + jitterX)}px`;
    el.style.top = `${Math.round(y + jitterY)}px`;
    el.style.setProperty('--dmg-dx', `${driftX.toFixed(1)}px`);

    const formatted = `${opts?.prefix ?? ''}${Math.max(1, Math.round(dmg)).toLocaleString('en-US')}`;
    if (isCrit) {
      const tag = document.createElement('span');
      tag.className = 'dmg-crit-tag';
      tag.textContent = 'CRITICAL!';
      const val = document.createElement('span');
      val.className = 'dmg-crit-val';
      val.textContent = formatted;
      el.appendChild(tag);
      el.appendChild(val);
    } else {
      el.textContent = formatted;
    }

    this.overlayLayer.appendChild(el);
    window.setTimeout(() => el.remove(), isCrit ? 1080 : 880);
  }

  pop(txt: string, v: THREE.Vector3, c: string, big: boolean) {
    const [x, y, ok] = this.scr(v);
    if (!ok) return;
    const el = document.createElement('div');
    el.className = 'animate-float-dmg';
    el.textContent = txt;
    el.style.cssText = `position:fixed;left:${x}px;top:${y}px;color:${c || '#fff'};font-family:'Barlow Condensed','Chakra Petch',sans-serif;font-size:${big ? 21 : 16}px;font-weight:800;pointer-events:none;text-shadow:-1px -1px 0 #050812,1px -1px 0 #050812,-1px 1px 0 #050812,1px 1px 0 #050812,0 2px 6px rgba(0,0,0,0.85);z-index:12;`;
    this.overlayLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 900);
  }

  adjZoom(d: number) {
    this.targetCamZoom = Math.max(0.45, Math.min(3.6, this.targetCamZoom + d * 0.08));
    this.P.settings = {
      ...(this.P.settings || { sfx: 1, envFx: true }),
      sfx: this.P.settings?.sfx ?? 1,
      zoom: Number(this.targetCamZoom.toFixed(2)),
      envFx: this.P.settings?.envFx !== false,
    };
    this.save();
    this.drawMM();
  }

  drawMM() {
    if (!this.minimapCanvas) return;
    const mmx = this.minimapCanvas.getContext('2d');
    if (!mmx) return;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const r = w / 2;
    mmx.clearRect(0, 0, w, h);
    mmx.save();
    mmx.beginPath();
    mmx.arc(r, r, r - 1, 0, 6.28);
    mmx.clip();
    mmx.fillStyle = '#' + MAPS[this.P.map].g.toString(16).padStart(6, '0');
    mmx.fillRect(0, 0, w, h);
    const sc = r / (42 * Math.min(2.5, this.camZoom));
    const toX = (x: number) => r + (x - this.pl.position.x) * sc;
    const toY = (z: number) => r + (z - this.pl.position.z) * sc;

    if (this.townController) {
      mmx.fillStyle = '#475573';
      for (const col of this.townController.colliders) {
        if (col.kind === 'box') {
          const bw = (col.hw || 1) * 2 * sc;
          const bd = (col.hd || 1) * 2 * sc;
          mmx.fillRect(toX(col.x) - bw / 2, toY(col.z) - bd / 2, bw, bd);
        }
      }
      mmx.fillStyle = '#3fd8ff';
      mmx.beginPath();
      mmx.arc(toX(0), toY(-7), 3.2, 0, 6.28);
      mmx.fill();
      for (const npc of this.townController.npcs) {
        mmx.fillStyle =
          npc.info.kind === 'upgrade' ? '#ffaa2b' : npc.info.kind === 'mentor' ? '#c084fc' : '#3ef0d0';
        mmx.beginPath();
        mmx.arc(toX(npc.info.x), toY(npc.info.z), 3.6, 0, 6.28);
        mmx.fill();
      }
    }

    for (const g of this.gates) {
      if (g.isDungeonGate) {
        mmx.fillStyle = '#c084fc';
        mmx.beginPath();
        mmx.arc(toX(g.x), toY(g.z), 3.8, 0, 6.28);
        mmx.fill();
        continue;
      }
      if (g.dungeonExit) {
        mmx.fillStyle = '#38bdf8';
        mmx.beginPath();
        mmx.arc(toX(g.x), toY(g.z), 3.8, 0, 6.28);
        mmx.fill();
        continue;
      }
      if (g.dest == null) continue;
      mmx.fillStyle = '#5ce1ff';
      mmx.beginPath();
      mmx.arc(toX(g.x), toY(g.z), 3.0, 0, 6.28);
      mmx.fill();
    }

    mmx.fillStyle = '#ffe47a';
    for (const c of this.CAMPS) {
      mmx.beginPath();
      mmx.arc(toX(c.x), toY(c.z), 2.2, 0, 6.28);
      mmx.fill();
    }
    mmx.fillStyle = '#ffd23a';
    for (const ch of this.chests) {
      if (!ch.opened) {
        mmx.beginPath();
        mmx.arc(toX(ch.x), toY(ch.z), 2, 0, 6.28);
        mmx.fill();
      }
    }
    for (const e of this.enemies) {
      if (!this.alive(e)) continue;
      mmx.fillStyle = e.boss ? '#ff2e4d' : e.el ? '#ffd23a' : '#ff9944';
      mmx.beginPath();
      mmx.arc(toX(e.g.position.x), toY(e.g.position.z), e.boss ? 4.5 : 2.3, 0, 6.28);
      mmx.fill();
    }
    mmx.fillStyle = this.isPvpActiveHere() ? '#ff6b8b' : '#39e88b';
    Object.values(this.remotePlayers).forEach((rp) => {
      mmx.beginPath();
      mmx.arc(toX(rp.rig.root.position.x), toY(rp.rig.root.position.z), 3, 0, 6.28);
      mmx.fill();
    });
    if (this.dungeonActive) {
      mmx.save();
      mmx.strokeStyle = '#ff2e4d';
      mmx.lineWidth = 2.4;
      mmx.beginPath();
      mmx.arc(toX(0), toY(0), DUNGEON_BARRIER_RADIUS * sc, 0, Math.PI * 2);
      mmx.stroke();
      mmx.restore();
    }

    mmx.fillStyle = '#fff';
    mmx.beginPath();
    mmx.arc(r, r, 3.5, 0, 6.28);
    mmx.fill();
    mmx.strokeStyle = '#ffd23a';
    mmx.lineWidth = 2;
    mmx.beginPath();
    mmx.moveTo(r, r);
    mmx.lineTo(r + Math.sin(this.pl.rotation.y) * 9, r + Math.cos(this.pl.rotation.y) * 9);
    mmx.stroke();
    mmx.restore();
  }

  clearInputState = () => {
    this.keys = {};
    this.jId = null;
    this.camPtrs.clear();
    if (this.joyBaseEl) this.joyBaseEl.style.display = 'none';
    if (this.joyKnobEl) {
      this.joyKnobEl.style.left = '50%';
      this.joyKnobEl.style.top = '50%';
    }
  };

  onVisibilityChange = () => {
    if (document.hidden) {
      this.clearInputState();
      if (!this.disposed) this.saveNow(true);
    }
  };

  onPageHide = () => {
    if (!this.disposed) this.saveNow(true);
  };

  onContextLost = (e: Event) => {
    e.preventDefault();
    this.clearInputState();
  };

  onContextRestored = () => {
    if (this.disposed) return;
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    } catch {
      // ignore pmrem restore failure
    }
    this.buildMap(this.P.map);
    this.snapCameraImmediate();
    this.skyDome.position.copy(this.cam.position);
    this.lastTime = performance.now();
  };

  bindInputs() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.clearInputState);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('pagehide', this.onPageHide);
    window.addEventListener('beforeunload', this.onPageHide);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.onCanvasPick);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  onResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  onCanvasPick = (e: PointerEvent) => {
    if (this.isDead || e.pointerId === this.jId) return;
    this.ptr.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.ptr.y = -(e.clientY / window.innerHeight) * 2 + 1;
    this.ray.setFromCamera(this.ptr, this.cam);
    if (this.townController) {
      const npcHits = this.ray.intersectObjects(this.townController.npcs.map((n) => n.group), true);
      if (npcHits.length) {
        let o: THREE.Object3D | null = npcHits[0].object;
        while (o && !this.townController.npcs.some((n) => n.group === o)) {
          o = o.parent;
        }
        const hitNpc = this.townController.npcs.find((n) => n.group === o);
        if (hitNpc) {
          this.handleNpcClick(hitNpc.info.kind);
          return;
        }
      }
      const vilHits = this.ray.intersectObjects(this.townController.villagerGroups, true);
      if (vilHits.length && this.townController.onClickVillagerGroup(vilHits[0].object)) {
        return;
      }
    }
    const hits = this.ray.intersectObjects(this.enemies.filter((x) => this.alive(x)).map((x) => x.g), true);
    if (hits.length) {
      let o: THREE.Object3D | null = hits[0].object;
      while (o?.parent && o.parent !== this.scene) o = o.parent;
      const hitMob = this.enemies.find((x) => x.g === o);
      if (hitMob) {
        const changed = this.target !== hitMob;
        this.target = hitMob;
        this.pvpTargetUid = null;
        this.manualTargetLock = true;
        if (changed) {
          const m = MAPS[this.P.map];
          this.callbacks.onToast(`🎯 ล็อกเป้า: Lv.${hitMob.lv} ${hitMob.boss ? m.bn : m.mn} (ตีตัวนี้จนตาย)`);
        }
        return;
      }
    }
    const allPlayers = Object.values(this.remotePlayers);
    if (allPlayers.length > 0) {
      const pHits = this.ray.intersectObjects(allPlayers.map((x) => x.rig.root), true);
      if (pHits.length) {
        let o: THREE.Object3D | null = pHits[0].object;
        while (o?.parent && o.parent !== this.scene) o = o.parent;
        const hitRp = allPlayers.find((x) => x.rig.root === o);
        if (hitRp) {
          this.selectRemotePlayer(hitRp);
          return;
        }
      }
    }
  };

  onPointerDown = (e: PointerEvent) => {
    if (this.isDead || (e.target as HTMLElement)?.closest('[data-ui-block="true"]')) return;
    const halfH = window.innerHeight * 0.5;
    // Bottom 50% of screen -> touch joystick; Top 50% -> camera rotation & 2-finger pinch zoom
    if (e.pointerType !== 'mouse' && e.clientY >= halfH) {
      if (this.jId !== null) return;
      this.jId = e.pointerId;
      this.jOrigin = { x: e.clientX, y: e.clientY };
      if (this.joyBaseEl) {
        this.joyBaseEl.style.left = e.clientX + 'px';
        this.joyBaseEl.style.top = Math.min(window.innerHeight - 62, e.clientY) + 'px';
        this.joyBaseEl.style.display = 'block';
      }
    } else {
      this.camPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
  };

  onPointerMove = (e: PointerEvent) => {
    if (e.pointerId === this.jId) {
      let dx = e.clientX - this.jOrigin.x;
      let dy = e.clientY - this.jOrigin.y;
      const d = Math.hypot(dx, dy);
      const max = 42;
      if (d > max) {
        dx = (dx / d) * max;
        dy = (dy / d) * max;
      }
      if (this.joyKnobEl) {
        this.joyKnobEl.style.left = 59 + dx + 'px';
        this.joyKnobEl.style.top = 59 + dy + 'px';
      }
      this.keys.jx = dx / max;
      this.keys.jy = dy / max;
      return;
    }
    const prev = this.camPtrs.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    if (this.camPtrs.size === 1) {
      this.camYaw -= (cur.x - prev.x) * 0.0072;
      this.targetCamPitch = Math.max(0.28, Math.min(1.25, this.targetCamPitch + (cur.y - prev.y) * 0.004));
    } else {
      const other = [...this.camPtrs.entries()].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
        const d1 = Math.hypot(cur.x - other.x, cur.y - other.y);
        this.targetCamZoom = Math.max(0.45, Math.min(3.6, (this.targetCamZoom * d0) / Math.max(20, d1)));
        this.P.settings = {
          ...(this.P.settings || { sfx: 1, envFx: true, sfxVol: getSfxVolume(), bgmVol: getBgmVolume() }),
          sfx: this.P.settings?.sfx ?? 1,
          zoom: Number(this.targetCamZoom.toFixed(2)),
          envFx: this.P.settings?.envFx !== false,
          sfxVol: this.P.settings?.sfxVol ?? getSfxVolume(),
          bgmVol: this.P.settings?.bgmVol ?? getBgmVolume(),
        };
        this.save();
      }
    }
    this.camPtrs.set(e.pointerId, cur);
  };

  onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.jId) {
      this.jId = null;
      if (this.joyBaseEl) this.joyBaseEl.style.display = 'none';
      if (this.joyKnobEl) {
        this.joyKnobEl.style.left = '50%';
        this.joyKnobEl.style.top = '50%';
      }
      this.keys.jx = 0;
      this.keys.jy = 0;
    }
    this.camPtrs.delete(e.pointerId);
  };

  onWheel = (e: WheelEvent) => {
    if ((e.target as HTMLElement)?.closest('[data-ui-block="true"]')) return;
    this.adjZoom(e.deltaY > 0 ? 2.5 : -2.5);
  };

  onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || this.isDead) return;
    const low = e.key.toLowerCase();
    if (low === 'arrowup' || low === 'arrowdown' || low === 'arrowleft' || low === 'arrowright' || e.code === 'Space') {
      e.preventDefault();
    }
    this.keys[low] = 1;
    if (e.code === 'Space') {
      this.useSkillSlot(0);
    }
    if (e.key >= '1' && e.key <= '8') {
      this.useSkillSlot(this.activeSkillPage * SKILL_BAR_SIZE + +e.key);
    }
    if ((e.key === 'Shift' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) this.useEvade();
    if (!e.repeat && low === 'r') this.drinkPotion();
    if (!e.repeat && low === 't') this.toggleAuto();
    if (!e.repeat && low === 'f') this.interactNearestNpc();
  };

  onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.key.toLowerCase()] = 0;
  };

  // ==================== MAIN GAME LOOP ====================
  loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    this.dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.tm += this.dt;

    if (this.actionLock > 0) this.actionLock = Math.max(0, this.actionLock - this.dt);
    if (this.yawLockTimer > 0) this.yawLockTimer = Math.max(0, this.yawLockTimer - this.dt);
    if (this.evadeCd > 0) this.evadeCd = Math.max(0, this.evadeCd - this.dt);
    if (this.activeBuffs.length > 0) {
      for (const b of this.activeBuffs) {
        b.remainingSec = Math.max(0, b.remainingSec - this.dt);
      }
      this.activeBuffs = this.activeBuffs.filter((b) => b.remainingSec > 0.02);
      this.syncAggregatedBuffState();
    } else if (this.buff > 0 || this.buffBonus) {
      this.syncAggregatedBuffState();
    }
    if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - this.dt);
    if (this.skillTimer > 0) this.skillTimer = Math.max(0, this.skillTimer - this.dt);
    if (this.evadeAnimTimer > 0) this.evadeAnimTimer = Math.max(0, this.evadeAnimTimer - this.dt);
    if (this.hitReactTimer > 0) this.hitReactTimer = Math.max(0, this.hitReactTimer - this.dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer = Math.max(0, this.comboResetTimer - this.dt);
      if (this.comboResetTimer <= 0) this.callbacks.onComboChange(0);
    }
    if (this.fl > 0 && this.flashEl) {
      this.fl = Math.max(0, this.fl - this.dt * 1.8);
      this.flashEl.style.opacity = String(this.fl);
    }

    for (let i = 0; i <= TOTAL_SKILL_SLOTS; i++) {
      if (this.pcd[i] > 0) this.pcd[i] = Math.max(0, this.pcd[i] - this.dt);
      const u = document.getElementById('sk-cd-' + i);
      if (u) u.style.height = (this.pcd[i] / Math.max(0.01, this.pmax[i])) * 100 + '%';
      const ut = document.getElementById('sk-cd-txt-' + i);
      if (ut) ut.textContent = this.pcd[i] > 0.05 ? this.pcd[i].toFixed(this.pcd[i] < 1 ? 1 : 0) : '';
    }
    if (this.potCd > 0) this.potCd = Math.max(0, this.potCd - this.dt);
    const uPot = document.getElementById('pot-cd');
    if (uPot) uPot.style.height = (this.potCd / Math.max(0.1, this.potMaxCd)) * 100 + '%';
    const uPotT = document.getElementById('pot-cd-txt');
    if (uPotT) uPotT.textContent = this.potCd > 0.05 ? this.potCd.toFixed(1) : '';
    const uEv = document.getElementById('sk-cd-evade');
    if (uEv) uEv.style.height = (this.evadeCd / Math.max(0.1, this.evadeActiveMax)) * 100 + '%';
    const uEvt = document.getElementById('sk-cd-txt-evade');
    if (uEvt) uEvt.textContent = this.evadeCd > 0.05 ? this.evadeCd.toFixed(1) : '';

    const rightIn = this.keys.d || this.keys.arrowright ? 1 : 0;
    const leftIn = this.keys.a || this.keys.arrowleft ? 1 : 0;
    const downIn = this.keys.s || this.keys.arrowdown ? 1 : 0;
    const upIn = this.keys.w || this.keys.arrowup ? 1 : 0;
    let mx = rightIn - leftIn + (this.keys.jx || 0);
    let mz = downIn - upIn + (this.keys.jy || 0);
    let ml = Math.hypot(mx, mz);
    if (ml > 1) {
      mx /= ml;
      mz /= ml;
      ml = 1;
    }
    {
      const cc = Math.cos(this.camYaw);
      const ss = Math.sin(this.camYaw);
      const wx = mx * cc + mz * ss;
      const wz = -mx * ss + mz * cc;
      mx = wx;
      mz = wz;
    }

    this.autoTick();
    if (this.autoOn && ml <= 0.05 && this.autoMove) {
      mx = this.autoMove.x;
      mz = this.autoMove.z;
      ml = 1;
    }

    const cls = getClassDef(this.P.classId);
    const stMove = this.getDerivedStats();
    const spd =
      (8.6 + cls.moveSpeedBonus + Math.min(4.5, stMove.agi * 0.03)) * (1 + (stMove.moveSpeedPct || 0) / 100);
    const isMoving = !this.isDead && !this.isSwitchingMap && ml > 0.06;
    if (isMoving) {
      const analogFactor = Math.min(1, ml);
      this.pl.position.x += mx * spd * analogFactor * this.dt;
      this.pl.position.z += mz * spd * analogFactor * this.dt;
      if (this.yawLockTimer <= 0) {
        this.playerTargetYaw = Math.atan2(mx, mz);
      }
      this.walkPhase = (this.walkPhase + this.dt * (this.P.classId === 'assassin' ? 14 : 12) * Math.max(0.65, analogFactor)) % (Math.PI * 200);
    }

    // Smooth evade dash velocity integrated directly inside the game loop
    if (this.evadeAnimTimer > 0 && !this.isDead && !this.isSwitchingMap) {
      const dashSpd = this.P.classId === 'assassin' ? 29 : 25;
      this.pl.position.x += this.evadeDirX * dashSpd * this.dt;
      this.pl.position.z += this.evadeDirZ * dashSpd * this.dt;
    }

    if (isMoving || (this.evadeAnimTimer > 0 && !this.isSwitchingMap)) {
      if (this.townController) {
        this.resolveTownCollisions();
      }
      if (this.dungeonActive) {
        this.clampDungeonBounds();
      } else if (MAPS[this.P.map]?.isArena) {
        this.clampArenaBounds();
      } else {
        const maxR = MAPS[this.P.map]?.isTown ? 69 : 118;
        const r = Math.hypot(this.pl.position.x, this.pl.position.z);
        if (r > maxR) {
          this.pl.position.x *= maxR / r;
          this.pl.position.z *= maxR / r;
        }
      }
    }

    if (this.dungeonActive && this.dungeonBarrierWallMat) {
      const pulse = Math.sin(this.tm * 3.4);
      this.dungeonBarrierWallMat.opacity = 0.14 + pulse * 0.04;
      for (let mIdx = 0; mIdx < this.dungeonBarrierRingMats.length; mIdx++) {
        const mat = this.dungeonBarrierRingMats[mIdx];
        if (mIdx === 0) mat.opacity = 0.65 + pulse * 0.15;
        else if (mIdx === 1) mat.opacity = 0.3 + pulse * 0.08;
        else if (mIdx === 2) mat.opacity = 0.88 + pulse * 0.1;
        else mat.opacity = 0.32 + Math.sin(this.tm * 4.5) * 0.12;
      }
    }

    if (this.townController) {
      this.townController.update(this.tm, this.dt, this.pl.position, (v) => this.scr(v));
      let nearestNpc: TownNpcInfo | null = null;
      let bestDist = 6.2;
      for (const npc of this.townController.npcs) {
        const nd = Math.hypot(npc.info.x - this.pl.position.x, npc.info.z - this.pl.position.z);
        if (nd < bestDist) {
          bestDist = nd;
          nearestNpc = npc.info;
        }
      }
      const nextId = nearestNpc ? nearestNpc.id : '';
      if (nextId !== this.lastNearbyNpcId) {
        this.lastNearbyNpcId = nextId;
        this.callbacks.onNearbyNpcChange?.(nearestNpc);
      }
    }

    // Smooth shortest-angle yaw rotation & terrain height tracking
    const yawDiff = ((this.playerTargetYaw - this.pl.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.pl.rotation.y += yawDiff * (1 - Math.exp(-16 * this.dt));
    const groundY = this.hAt(this.pl.position.x, this.pl.position.z);
    this.pl.position.y = THREE.MathUtils.damp(this.pl.position.y, groundY, 22, this.dt);

    const isActionBusy =
      isMoving ||
      this.attackTimer > 0 ||
      this.skillTimer > 0 ||
      this.evadeAnimTimer > 0 ||
      this.hitReactTimer > 0 ||
      this.isDead;
    if (isActionBusy) this.idleTimer = 0;
    else this.idleTimer = Math.min(120, this.idleTimer + this.dt);

    animateCharacterRig(this.playerRig, {
      moving: isMoving,
      speedRatio: Math.min(1.3, (spd * Math.min(1, ml)) / 8.5),
      walkPhase: this.walkPhase,
      attackTimer: this.attackTimer,
      attackDuration: this.attackDuration,
      comboStep: this.comboStep,
      skillTimer: this.skillTimer,
      skillDuration: this.skillDuration,
      skillAnim: this.skillAnim,
      evading: this.evadeAnimTimer > 0,
      hitTimer: this.hitReactTimer,
      isDead: this.isDead,
      elapsed: this.tm,
      dt: this.dt,
      idleDuration: this.idleTimer,
    });

    // Update Mobs
    const nowTs = sNow();
    for (const e of this.enemies) {
      if (e.dead) {
        if (MAPS[this.P.map]?.isArena || this.dungeonActive) {
          continue;
        }
        if (!e.boss) {
          const maxCap = nowTs + ELITE_RESPAWN_MS + ELITE_RESPAWN_JITTER + 2000;
          if (!e.respawnAt || e.respawnAt > maxCap) {
            e.respawnAt = nowTs + (e.el ? ELITE_RESPAWN_MS : MOB_RESPAWN_MS);
          }
        } else if (!e.respawnAt || e.respawnAt > nowTs + BOSS_RESPAWN_MS + 5000) {
          e.respawnAt = nowTs + BOSS_RESPAWN_MS;
        }
        if (e.respawnAt && nowTs >= e.respawnAt) {
          const nearHome = Math.hypot(this.pl.position.x - e.homeX, this.pl.position.z - e.homeZ) < SPAWN_SAFE_RADIUS;
          if (!e.boss && nearHome && !this.isDead && (e.rpBlock || 0) < SPAWN_RETRY_MAX) {
            e.rpBlock = (e.rpBlock || 0) + 1;
            e.respawnAt = nowTs + SPAWN_RETRY_MS;
            continue;
          }
          if (e.boss) {
            const coords = this.pickRandomBossCoords(this.P.map);
            e.homeX = coords.x;
            e.homeZ = coords.z;
          }
          e.rpBlock = 0;
          e.summoning = false;
          this.syncMobLevelBalance(e, true);
          e.respawnAt = 0;
          e.dead = false;
          e.sp = 0.25;
          e.kb = 0;
          e.cd = Math.max(e.cd, SPAWN_GRACE_SEC);
          e.g.position.set(e.homeX, this.hAt(e.homeX, e.homeZ), e.homeZ);
          e.tx = e.homeX;
          e.tz = e.homeZ;
          e.g.visible = true;
          e.g.scale.setScalar(e.s * 0.25);
          e.lastLocalHitAt = 0;
          e.spawnSeq = nowTs;
          if (e.boss) {
            this.callbacks.onToast('👑 บอสโหด ' + MAPS[this.P.map].bn + ' สุ่มเกิดในแผนที่แล้ว!');
            this.pushMobStateToServer(e, { respawned: true, spawnSeq: e.spawnSeq });
          } else {
            this.pushMobStateToServer(e, { respawned: true, spawnSeq: e.spawnSeq });
          }
        }
        continue;
      }

      if (e.sp < 1) {
        e.sp = Math.min(1, e.sp + this.dt * 5);
        e.g.scale.setScalar(e.s * e.sp);
      }
      if (e.fl > 0) {
        e.fl -= this.dt;
        if (e.fl <= 0) e.mat.emissive.copy(e.base);
      }
      if (e.show > 0) e.show -= this.dt;
      if (e.cd > 0) e.cd -= this.dt;
      if (e.shockwaveCd && e.shockwaveCd > 0) e.shockwaveCd -= this.dt;
      if (e.atkAnim > 0) e.atkAnim = Math.max(0, e.atkAnim - this.dt);

      const dx = this.pl.position.x - e.g.position.x;
      const dz = this.pl.position.z - e.g.position.z;
      const d = Math.hypot(dx, dz);
      const homeDist = Math.hypot(e.g.position.x - e.homeX, e.g.position.z - e.homeZ);
      e.g.visible = d < 64;

      const prevX = e.g.position.x;
      const prevZ = e.g.position.z;

      if (e.kb > 0) {
        e.kb -= this.dt;
        if (d > 1.2) {
          e.g.position.x -= (dx / Math.max(0.01, d)) * 7 * this.dt;
          e.g.position.z -= (dz / Math.max(0.01, d)) * 7 * this.dt;
        }
      } else if (!this.isDead && d < e.aggroRange && homeDist < e.leashRange) {
        if (d > e.atkRange * 0.85) {
          e.g.position.x += (dx / d) * e.spd * this.dt;
          e.g.position.z += (dz / d) * e.spd * this.dt;
        }
        const mYaw = Math.atan2(dx, dz);
        const mDiff = ((mYaw - e.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        e.g.rotation.y += mDiff * Math.min(1, this.dt * 12);
        let attackedNow = false;
        if (e.boss && d < 7.8 && (!e.shockwaveCd || e.shockwaveCd <= 0)) {
          e.shockwaveCd = e.enraged ? 4.2 : 6.0;
          e.atkDuration = 0.42;
          e.atkAnim = 0.42;
          attackedNow = true;
          this.vfx.ring(e.g.position, 0xff2244, 8.2, 0.65, e.g.position.y + 0.2);
          this.vfx.burst(e.g.position.clone().setY(e.g.position.y + 1.1), 0xff4422, 18, 6, 4, 0.55);
          this.hurt(Math.round(e.atk * 1.35), `${MAPS[this.P.map].bn} (คลื่นกระแทก)`);
        } else if (d < e.atkRange && e.cd <= 0) {
          e.cd = e.boss ? (e.enraged ? 1.1 : 1.35) : 1.5;
          e.atkDuration = 0.36;
          e.atkAnim = 0.36;
          attackedNow = true;
          this.hurt(e.atk, e.boss ? MAPS[this.P.map].bn : MAPS[this.P.map].mn);
        }
        this.pushMobMoveToServer(e, attackedNow);
      } else if (e.remoteCombatUntil > nowTs) {
        // Smoothly mirror monster movement pulled by another player on the server
        const rdx = e.tx - e.g.position.x;
        const rdz = e.tz - e.g.position.z;
        const rDist = Math.hypot(rdx, rdz);
        if (rDist > 0.03) {
          const dampK = 1 - Math.exp(-8 * this.dt);
          e.g.position.x += rdx * dampK;
          e.g.position.z += rdz * dampK;
        }
        const mYawDiff = ((e.ry - e.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        e.g.rotation.y += mYawDiff * (1 - Math.exp(-10 * this.dt));
      } else {
        // Smooth continuous Lissajous patrol using frame-smoothed engine time (zero wall-clock jitter/stutter)
        const tPatrol = this.tm * 0.42 + e.phaseSeed;
        const orbitR = e.patrolRadius * 0.65;
        const targetPx = e.homeX + Math.cos(tPatrol) * orbitR;
        const targetPz = e.homeZ + Math.sin(tPatrol * 0.85) * orbitR;
        const pdx = targetPx - e.g.position.x;
        const pdz = targetPz - e.g.position.z;
        const pDist = Math.hypot(pdx, pdz);
        if (pDist > 0.01) {
          const followK = 1 - Math.exp(-3.2 * this.dt);
          const desiredStep = pDist * followK;
          const maxStep = e.spd * 0.45 * this.dt;
          const step = Math.min(desiredStep, maxStep);
          e.g.position.x += (pdx / pDist) * step;
          e.g.position.z += (pdz / pDist) * step;
          if (pDist > 0.25) {
            const pYaw = Math.atan2(pdx, pdz);
            const pDiff = ((pYaw - e.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
            e.g.rotation.y += pDiff * (1 - Math.exp(-6 * this.dt));
          }
        }
      }

      const mobMaxR = this.dungeonActive ? DUNGEON_BARRIER_RADIUS - 2 : 116;
      const rFromOrigin = Math.hypot(e.g.position.x, e.g.position.z);
      if (rFromOrigin > mobMaxR) {
        e.g.position.x *= mobMaxR / rFromOrigin;
        e.g.position.z *= mobMaxR / rFromOrigin;
      }
      e.g.position.y = this.hAt(e.g.position.x, e.g.position.z);

      const movedDist = Math.hypot(e.g.position.x - prevX, e.g.position.z - prevZ);
      const rawSpeedRatio = e.kb <= 0 && movedDist > 0.0005 ? Math.min(1.4, movedDist / Math.max(0.001, e.spd * this.dt)) : 0;
      const mobSmooth = e as MobEntity & { smoothSpeed?: number };
      const smoothSpeed = THREE.MathUtils.damp(mobSmooth.smoothSpeed ?? rawSpeedRatio, rawSpeedRatio, 8, this.dt);
      mobSmooth.smoothSpeed = smoothSpeed;
      e.isMoving = e.kb <= 0 && smoothSpeed > 0.08;
      if (e.isMoving) {
        e.walkPhase = (e.walkPhase + this.dt * (5.8 + smoothSpeed * 4.2)) % (Math.PI * 200);
      }

      animateMonsterRig(e.rig, {
        moving: e.isMoving,
        speedRatio: smoothSpeed,
        walkPhase: e.walkPhase,
        atkProgress: e.atkAnim > 0 ? Math.min(1, Math.max(0, 1 - e.atkAnim / Math.max(0.2, e.atkDuration))) : 0,
        hitTimer: e.fl,
        elapsed: this.tm,
        phaseSeed: e.phaseSeed,
        isBoss: e.boss,
      });
      e.an(this.tm);

      _scratchA.set(e.g.position.x, e.g.position.y + 2.6 * e.s, e.g.position.z);
      const [sx, sy, ok] = this.scr(_scratchA);
      const vis = ok && (e.show > 0 || e.boss || this.target === e) && d < 32;
      e.bar.style.display = e.lbl.style.display = vis ? 'block' : 'none';
      if (vis) {
        const isLocked = this.target === e;
        if (e.lbl.dataset.locked !== (isLocked ? '1' : '0')) {
          e.lbl.dataset.locked = isLocked ? '1' : '0';
          e.lbl.innerHTML = (isLocked ? '<span style="color:#38bdf8">🎯 </span>' : '') + (e.lbl.dataset.baseHtml || '');
        }
        e.bar.style.left = sx + 'px';
        e.bar.style.top = sy + 'px';
        (e.bar.firstElementChild as HTMLElement).style.width = Math.max(0, (e.hp / e.max) * 100) + '%';
        e.lbl.style.left = sx + 'px';
        e.lbl.style.top = sy - 3 + 'px';
      }
    }

    if (this.target && this.alive(this.target)) {
      this.mobLockRing.visible = true;
      this.mobLockRing.position.set(this.target.g.position.x, this.target.g.position.y + 0.14, this.target.g.position.z);
      const pulseScale = Math.max(1, this.target.s * 0.92) * (1 + Math.sin(this.tm * 6) * 0.06);
      this.mobLockRing.scale.setScalar(pulseScale);
      this.mobLockRing.rotation.z = -this.tm * 2.4;
    } else {
      this.mobLockRing.visible = false;
    }

    // Update Remote Players (position, yaw, full combat/skill/evade/death pose & overhead tag)
    Object.values(this.remotePlayers).forEach((rp) => {
      const dx = rp.tx - rp.rig.root.position.x;
      const dz = rp.tz - rp.rig.root.position.z;
      const moveDelta = Math.hypot(dx, dz);
      const isMoving = !rp.isDead && moveDelta > 0.04;
      if (isMoving) {
        rp.rig.root.position.x += dx * Math.min(1, this.dt * 12);
        rp.rig.root.position.z += dz * Math.min(1, this.dt * 12);
        rp.walkPhase = (rp.walkPhase + this.dt * 12) % (Math.PI * 200);
      }
      const targetGroundY = this.hAt(rp.rig.root.position.x, rp.rig.root.position.z);
      const targetY = Math.max(targetGroundY, rp.ty);
      rp.rig.root.position.y += (targetY - rp.rig.root.position.y) * Math.min(1, this.dt * 14);
      const ryDiff = ((rp.ry - rp.rig.root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      rp.rig.root.rotation.y += ryDiff * (1 - Math.exp(-16 * this.dt));

      if (rp.hitT > 0) rp.hitT = Math.max(0, rp.hitT - this.dt);
      if (rp.attackTimer > 0) rp.attackTimer = Math.max(0, rp.attackTimer - this.dt);
      if (rp.skillTimer > 0) rp.skillTimer = Math.max(0, rp.skillTimer - this.dt);
      if (rp.evadeTimer > 0) rp.evadeTimer = Math.max(0, rp.evadeTimer - this.dt);

      const rpBusy = isMoving || rp.attackTimer > 0 || rp.skillTimer > 0 || rp.evadeTimer > 0 || rp.hitT > 0 || rp.isDead;
      if (rpBusy) rp.idleTimer = 0;
      else rp.idleTimer = Math.min(120, rp.idleTimer + this.dt);

      animateCharacterRig(rp.rig, {
        moving: isMoving,
        speedRatio: 1,
        walkPhase: rp.walkPhase,
        attackTimer: rp.attackTimer,
        attackDuration: rp.attackDuration,
        comboStep: rp.comboStep,
        skillTimer: rp.skillTimer,
        skillDuration: rp.skillDuration,
        skillAnim: rp.skillAnim,
        evading: rp.evadeTimer > 0,
        hitTimer: rp.hitT,
        isDead: rp.isDead,
        elapsed: this.tm,
        dt: this.dt,
        idleDuration: rp.idleTimer,
      });

      const distToLocal = Math.hypot(rp.rig.root.position.x - this.pl.position.x, rp.rig.root.position.z - this.pl.position.z);
      _scratchA.set(rp.rig.root.position.x, rp.rig.root.position.y + 2.9, rp.rig.root.position.z);
      const [sx, sy, ok] = this.scr(_scratchA);
      if (ok && distToLocal < 52) {
        rp.tagEl.style.display = 'block';
        rp.tagEl.style.left = sx + 'px';
        rp.tagEl.style.top = sy + 'px';
      } else {
        rp.tagEl.style.display = 'none';
      }
    });

    if (this.isPvpActiveHere() && this.pvpTargetUid && this.remotePlayers[this.pvpTargetUid] && !this.remotePlayers[this.pvpTargetUid].isDead) {
      const trp = this.remotePlayers[this.pvpTargetUid];
      this.pvpRing.visible = true;
      this.pvpRing.position.set(trp.rig.root.position.x, trp.rig.root.position.y + 0.12, trp.rig.root.position.z);
      this.pvpRing.rotation.z = this.tm * 3;
    } else {
      this.pvpRing.visible = false;
    }

    this.updatePetCompanion(this.dt);
    // Update Assassin 3D shadow clones
    for (let i = this.shadowClones.length - 1; i >= 0; i--) {
      const sc = this.shadowClones[i];
      sc.t += this.dt;
      const k = Math.min(1, sc.t / sc.dur);
      sc.rig.root.position.lerpVectors(sc.start, sc.end, Math.min(1, k * 1.45));
      sc.rig.root.position.y = this.hAt(sc.rig.root.position.x, sc.rig.root.position.z);
      sc.walkPhase += this.dt * 20;
      const attacking = k >= 0.32;
      if (attacking && !sc.slashed) {
        sc.slashed = true;
        this.vfx.slash(sc.end, sc.rig.root.rotation.y, 1.35, sc.colorHex, sc.end.y + 1.25, (i % 2 ? 1 : -1) * 0.45);
      }
      animateCharacterRig(sc.rig, {
        moving: !attacking,
        speedRatio: 1.4,
        walkPhase: sc.walkPhase,
        attackTimer: attacking ? Math.max(0, sc.dur - sc.t) : 0,
        attackDuration: sc.dur * 0.55,
        comboStep: i % 3,
        skillTimer: 0,
        skillDuration: 0.3,
        skillAnim: 'slash',
        evading: false,
        hitTimer: 0,
        isDead: false,
        elapsed: this.tm,
        dt: this.dt,
      });
      if (k > 0.65) {
        const op = Math.max(0, 0.72 * (1 - (k - 0.65) / 0.35));
        sc.rig.root.traverse((obj) => {
          const m = (obj as THREE.Mesh).material;
          if (m && !Array.isArray(m) && 'opacity' in m) (m as THREE.Material & { opacity: number }).opacity = op;
        });
      }
      if (sc.t >= sc.dur) {
        this.vfx.burst(sc.rig.root.position.clone().setY(sc.rig.root.position.y + 1.0), 0x1e1b2e, 6, 3, 2, 0.3);
        this.scene.remove(sc.rig.root);
        sc.rig.dispose();
        this.shadowClones.splice(i, 1);
      }
    }
    this.checkDropPickups();
    this.updateGates();
    this.tickDungeon(this.dt);
    this.vfx.update(this.dt);

    const sh = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    this.shake = Math.max(0, this.shake - this.dt * 2.5);
    if (this.keys.q) this.camYaw -= this.dt * 1.8;
    if (this.keys.e) this.camYaw += this.dt * 1.8;
    this.camZoom = THREE.MathUtils.damp(this.camZoom, this.targetCamZoom, 14, this.dt);
    this.camPitch = THREE.MathUtils.damp(this.camPitch, this.targetCamPitch, 16, this.dt);
    this.warpCamBoost = THREE.MathUtils.damp(this.warpCamBoost, 0, 5, this.dt);
    const cdist = 17.7 * Math.max(0.42, this.camZoom + this.warpCamBoost);
    const chor = Math.cos(this.camPitch) * cdist;
    const txCam = this.pl.position.x + Math.sin(this.camYaw) * chor + sh;
    const tyCam = this.pl.position.y + Math.sin(this.camPitch) * cdist;
    const tzCam = this.pl.position.z + Math.cos(this.camYaw) * chor;
    this.cam.position.x = THREE.MathUtils.damp(this.cam.position.x, txCam, 12, this.dt);
    this.cam.position.y = THREE.MathUtils.damp(this.cam.position.y, tyCam, 12, this.dt);
    this.cam.position.z = THREE.MathUtils.damp(this.cam.position.z, tzCam, 12, this.dt);
    _camLookPos.x = THREE.MathUtils.damp(_camLookPos.x, this.pl.position.x, 18, this.dt);
    _camLookPos.y = THREE.MathUtils.damp(_camLookPos.y, this.pl.position.y + 1.5, 18, this.dt);
    _camLookPos.z = THREE.MathUtils.damp(_camLookPos.z, this.pl.position.z, 18, this.dt);
    this.cam.lookAt(_camLookPos);
    this.sun.position.set(this.pl.position.x + 14, 24, this.pl.position.z + 12);
    this.sun.target.position.copy(this.pl.position);

    const skyUni = (this.skyDome.material as THREE.ShaderMaterial).uniforms;
    if (skyUni?.uTime) skyUni.uTime.value = this.tm;
    this.waterTex.offset.x = (this.tm * 0.025) % 1;
    this.waterTex.offset.y = (this.tm * 0.015) % 1;

    this.updWx(this.dt);
    this.skyDome.position.copy(this.cam.position);
    this.renderer.render(this.scene, this.cam);

    this.hudT += this.dt;
    if (this.hudT > 0.14) {
      this.hudT = 0;
      this.drawMM();
      this.emitTargetHud();
    }
    this.netSyncT += this.dt;
    if (this.netSyncT > 0.095) {
      this.netSyncT = 0;
      this.syncSelfToServer();
    }

    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.loop, 50);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  cleanupMobListeners() {
    this.mobListeners.forEach((fn) => fn());
    this.mobListeners = [];
  }
  cleanupDropListeners() {
    this.dropListeners.forEach((fn) => fn());
    this.dropListeners = [];
  }
  cleanupChestListeners() {
    this.chestListeners.forEach((fn) => fn());
    this.chestListeners = [];
  }
  cleanupSceneListener() {
    if (this.sceneListener) {
      this.sceneListener();
      this.sceneListener = null;
    }
  }
  cleanupServerListeners() {
    worldSocket.leaveWorld();
    removeFirestoreOnlinePlayer(this.serverId, this.uid).catch(() => {});
    this.cleanupMobListeners();
    this.cleanupDropListeners();
    this.cleanupChestListeners();
    this.cleanupSceneListener();
    this.serverListeners.forEach((fn) => fn());
    this.serverListeners = [];
    this.clearRemotePlayers();
    this.clearDrops();
  }

  emitTargetHud() {
    if (!this.callbacks.onTargetChange) return;
    let next: TargetHudInfo | null = null;
    if (this.target && this.alive(this.target)) {
      const m = MAPS[this.P.map];
      next = {
        name: this.target.boss ? m.bn : this.target.el ? `⭐ ${m.mn}` : m.mn,
        lv: this.target.lv,
        hp: Math.ceil(this.target.hp),
        maxHp: Math.max(1, this.target.max),
        isBoss: this.target.boss,
        isElite: this.target.el,
        isPvp: false,
        locked: this.manualTargetLock,
      };
    } else if (this.isPvpActiveHere() && this.pvpTargetUid && this.remotePlayers[this.pvpTargetUid]) {
      const rp = this.remotePlayers[this.pvpTargetUid];
      next = {
        name: sanitizeUsername(rp.data.username) || 'ผู้เล่น',
        lv: Number(rp.data.lv || 1),
        hp: Math.ceil(Number(rp.data.hp || 100)),
        maxHp: Math.max(1, Number(rp.data.maxHp || 100)),
        isBoss: false,
        isElite: false,
        isPvp: true,
        locked: this.manualTargetLock,
      };
    }
    const hash = next ? `${next.name}:${next.lv}:${next.hp}:${next.maxHp}:${next.locked ? 1 : 0}` : '';
    if (hash !== this.lastTargetHash) {
      this.lastTargetHash = hash;
      this.callbacks.onTargetChange(next);
    }

    if (this.callbacks.onBossStatusChange) {
      const bossMob = this.enemies.find((x) => x.boss);
      const m = MAPS[this.P.map];
      const bonusPct = Math.round((getBossRewardMult(this.P.map) - 1) * 100);
      const bossStatus = bossMob
        ? {
            alive: !bossMob.dead && bossMob.hp > 0,
            respawnAt: bossMob.respawnAt || 0,
            bossName: m.bn,
            bonusPct,
          }
        : null;
      const bHash = bossStatus
        ? `${this.P.map}:${bossStatus.alive ? 1 : 0}:${Math.floor(bossStatus.respawnAt / 1000)}`
        : '';
      if (bHash !== this.lastBossHudHash) {
        this.lastBossHudHash = bHash;
        this.callbacks.onBossStatusChange(bossStatus);
      }
    }
  }

  dispose() {
    this.saveNow(true);
    this.disposed = true;
    stopAmbience();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.saveTimer) clearTimeout(this.saveTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.autoSaveTimer) clearInterval(this.autoSaveTimer);
    if (this.warpMidTimer) clearTimeout(this.warpMidTimer);
    if (this.warpEndTimer) clearTimeout(this.warpEndTimer);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.clearInputState);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('beforeunload', this.onPageHide);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onCanvasPick);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.cleanupServerListeners();
    this.clearAllEnemies();
    this.clearGates();
    if (this.townController) {
      this.townController.dispose();
      this.townController = null;
    }
    this.vfx.clear();
    if (this.mapG) {
      this.scene.remove(this.mapG);
      disposeSceneBranch(this.mapG);
      this.mapG = null;
    }
    if (this.wx) {
      this.scene.remove(this.wx);
      disposeSceneBranch(this.wx);
      this.wx = null;
    }
    if (this.wxAux) {
      this.scene.remove(this.wxAux);
      disposeSceneBranch(this.wxAux);
      this.wxAux = null;
    }
    this.clearShadowClones();
    if (this.playerRig) this.playerRig.dispose();
    if (this.petRig) {
      this.scene.remove(this.petRig.root);
      this.petRig.dispose();
      this.petRig = null;
    }
    this.groundTex.dispose();
    this.groundBumpTex.dispose();
    this.cobbleTex.dispose();
    this.barkTex.dispose();
    this.waterTex.dispose();
    this.renderer.dispose();
  }
}
