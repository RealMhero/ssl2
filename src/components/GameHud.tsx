import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getBgmVolume, getSfxVolume, isSfxEnabled, sfx } from '../game/audio';
import {
  ARENA_MAP_INDEX,
  CLASSES,
  CLASS_TIERS,
  DUNGEONS,
  FASHIONS,
  GEAR_PARTS,
  getClassTierInfo,
  getCpReadinessInfo,
  getDungeonByMapIdx,
  getFashionForClass,
  getMapRecommendedCp,
  getPetClassTier,
  getPetClassTitleTh,
  getPetOptionBounds,
  getPetOptionDef,
  getPetOptionTier,
  getPetUnlockedSlotCount,
  getPotionTierDef,
  isPetSpecialSlot,
  MAPS,
  MAX_ENHANCE,
  MAX_LEVEL,
  MAX_SKILL_LEVEL,
  PET_LV50_SPECIAL_SLOTS,
  PET_MAX_LEVEL,
  PET_OPTION_DEFS,
  PET_OPTION_GROUP_RANGES,
  PET_REROLL_DIAMOND_COST,
  PET_SLOTS_PER_CLASS,
  PET_TOTAL_SLOTS,
  PET_UNLOCK_PLAYER_LV,
  petNeedExp,
  POTION_COOLDOWN_SEC,
  POTION_TIERS,
  RATE,
  SERVER_CAP,
  SKILL_BAR_SIZE,
  SKILL_BAR_PAGES,
  TOTAL_SKILL_SLOTS,
  SP_PER_LEVEL,
  STONE_SHOP_PRICE,
  TOWN_MAP_INDEX,
  WC,
} from '../game/constants';
import { recordEnhancementApi } from '../game/api';
import { GameEngine, GatePromptInfo, TargetHudInfo, WarpTransitionInfo } from '../game/engine';

const EquipmentThumb: React.FC<{ imageUrl?: string; icon: string; name: string }> = ({
  imageUrl,
  icon,
  name,
}) => {
  const [failed, setFailed] = useState(false);
  if (!imageUrl || failed) {
    return <span>{icon}</span>;
  }
  return (
    <img
      src={imageUrl}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-9 h-9 object-contain"
    />
  );
};
import { buildLeaderboardRankings } from '../game/firebase';
import {
  applyRecommendedSkillBar,
  applyRecommendedStatAllocation,
  calcCP,
  calcGearPartStatsAtLevel,
  computeDerivedStats,
  getBossRewardMult,
  getClassDef,
  getClassSkills,
  getFashionObj,
  getPetRerollDiamondCost,
  getRecommendedUpgrades,
  getTotalOwnedFashionBonus,
  needExp,
  normAutoMask,
  normPetData,
  normPotTiers,
  normSelectedPotTier,
  questGoal,
  questStoneReward,
  skillCdOf,
  skillDmgMultOf,
} from '../game/stats';
import {
  ActiveBuffHudItem,
  AdminAnnouncement,
  ClassId,
  DuelIncomingInvite,
  DuelSessionState,
  DungeonHudState,
  DungeonPromptInfo,
  GearPartDef,
  LeaderboardEntry,
  OnlinePlayerSummary,
  PetOptionGroup,
  PlayerData,
  PotionTier,
  RemotePlayerSelectInfo,
  RuntimeServerConfigMap,
  ServerId,
  ServerMultipliers,
  TownNpcInfo,
  TradeIncomingInvite,
  TradeSessionState,
} from '../game/types';
import { worldSocket, type WsBossStatusPayload } from '../game/worldSocket';
import {
  isFullscreenSupported,
  isGameFullscreen,
  toggleGameFullscreen,
} from '../lib/fullscreen';
import { ClassIcon } from './ClassIcon';
import { GearEnhancementPanel, GearEnhancementResult } from './GearEnhancementPanel';
import { SkillIcon } from './SkillIcon';

type ActiveModal =
  | null
  | 'status'
  | 'equipment'
  | 'skills'
  | 'pet'
  | 'npc_upgrade'
  | 'npc_shop'
  | 'npc_mentor'
  | 'fashion'
  | 'map'
  | 'auto'
  | 'leaderboard'
  | 'server'
  | 'settings';

type ConfirmAction =
  | { type: 'warp'; mapIdx: number }
  | { type: 'server'; serverId: ServerId }
  | { type: 'lobby' }
  | { type: 'portal' }
  | { type: 'exit_dungeon' };

type PendingPurchase =
  | { kind: 'potion'; tier: PotionTier; qty: number; label: string; goldCost: number; diamondCost: 0 }
  | { kind: 'stone'; qty: number; label: string; goldCost: number; diamondCost: 0 }
  | { kind: 'ticket'; dungeonId: string; qty: number; label: string; goldCost: 0; diamondCost: number }
  | { kind: 'fashion'; fashId: string; label: string; goldCost: number; diamondCost: number };

interface GameHudProps {
  uid: string;
  serverId: ServerId;
  initialChar: PlayerData;
  leaderboard: LeaderboardEntry[];
  sl1Count: number;
  sl2Count: number;
  sl1Online?: OnlinePlayerSummary[];
  sl2Online?: OnlinePlayerSummary[];
  serverMultipliers?: ServerMultipliers;
  runtimeMultipliers?: RuntimeServerConfigMap;
  onKickedBan?: (reason: string) => void;
  onServerReset?: (message: string) => void;
  onExitToPortal: (latestData: PlayerData) => Promise<void> | void;
  onOpenLobby: (latestData: PlayerData) => Promise<void> | void;
  onSwitchServer: (nextServer: ServerId, latestData: PlayerData) => Promise<void> | void;
  onPlayerSnapshot: (latestData: PlayerData) => void;
}

const SLOT_HOTKEYS = ['1', '2', '3', '4', '5', '6', '7', '8'];

function slotHotkeyLabel(idx: number): string {
  const localIdx = ((idx % SKILL_BAR_SIZE) + SKILL_BAR_SIZE) % SKILL_BAR_SIZE;
  return SLOT_HOTKEYS[localIdx] || String(localIdx + 1);
}

function slotPageLabel(idx: number): string {
  const page = Math.floor(Math.max(0, idx) / SKILL_BAR_SIZE) + 1;
  const local = (Math.max(0, idx) % SKILL_BAR_SIZE) + 1;
  return `หน้า ${page} · ช่อง ${local}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  uid,
  serverId,
  initialChar,
  leaderboard,
  sl1Count,
  sl2Count,
  sl1Online = [],
  sl2Online = [],
  serverMultipliers,
  runtimeMultipliers,
  onKickedBan,
  onServerReset,
  onExitToPortal,
  onOpenLobby,
  onSwitchServer,
  onPlayerSnapshot,
}) => {
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const flashRef = useRef<HTMLDivElement | null>(null);
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [P, setP] = useState<PlayerData>(initialChar);
  const [toast, setToast] = useState<string>('');
  const [deathBy, setDeathBy] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<'ok' | 'saving' | 'error'>('ok');
  const [autoOn, setAutoOn] = useState<boolean>(false);
  const [combo, setCombo] = useState<number>(0);
  const [activeBuffs, setActiveBuffs] = useState<ActiveBuffHudItem[]>([]);
  const [targetInfo, setTargetInfo] = useState<TargetHudInfo | null>(null);
  const [questExpanded, setQuestExpanded] = useState<boolean>(true);
  const [dungeonHudExpanded, setDungeonHudExpanded] = useState<boolean>(true);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [modal, setModal] = useState<ActiveModal>(null);
  const [nearbyNpc, setNearbyNpc] = useState<TownNpcInfo | null>(null);
  const [lbScope, setLbScope] = useState<'all' | ClassId | 'gold' | 'diamonds' | 'pvp'>('all');
  const [shopTab, setShopTab] = useState<'items' | 'tickets' | 'fashion'>('items');
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [pendingPurchase, setPendingPurchase] = useState<PendingPurchase | null>(null);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSfxEnabled());
  const [sfxVol, setSfxVol] = useState<number>(() =>
    typeof initialChar.settings?.sfxVol === 'number' ? initialChar.settings.sfxVol : getSfxVolume()
  );
  const [bgmVol, setBgmVol] = useState<number>(() =>
    typeof initialChar.settings?.bgmVol === 'number' ? initialChar.settings.bgmVol : getBgmVolume()
  );
  const [envFxOn, setEnvFxOn] = useState<boolean>(initialChar.settings?.envFx !== false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isGameFullscreen());
  const [petOptionTab, setPetOptionTab] = useState<PetOptionGroup>('all');
  const [liveServerMultipliers, setLiveServerMultipliers] = useState<ServerMultipliers>(
    () =>
      serverMultipliers || {
        expMult: serverId === 'SL-2' ? 1.35 : 0.75,
        goldMult: serverId === 'SL-2' ? 1.35 : 0.75,
        diamondMult: serverId === 'SL-2' ? 1.25 : 0.7,
        petExpMult: 1,
      }
  );
  const [skillPageTab, setSkillPageTab] = useState<'attack' | 'buff' | 'passive'>('attack');
  const [skillTierFilter, setSkillTierFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [activeSkillPage, setActiveSkillPage] = useState<number>(0);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [assigningSkillId, setAssigningSkillId] = useState<string | null>(null);
  const [dragSkillId, setDragSkillId] = useState<string | null>(null);
  const [dragFromSlot, setDragFromSlot] = useState<number | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<number | null>(null);
  const [holdDragSkill, setHoldDragSkill] = useState<{ skillId: string; x: number; y: number } | null>(null);
  const [bossStatus, setBossStatus] = useState<{
    alive: boolean;
    respawnAt: number;
    bossName: string;
    bonusPct: number;
  } | null>(null);
  const [bossStatusMap, setBossStatusMap] = useState<Record<number, WsBossStatusPayload>>({});
  const [dungeonState, setDungeonState] = useState<DungeonHudState | null>(null);
  const [dungeonPrompt, setDungeonPrompt] = useState<DungeonPromptInfo | null>(null);
  const [gatePrompt, setGatePrompt] = useState<GatePromptInfo | null>(null);
  const [selectedRemotePlayer, setSelectedRemotePlayer] = useState<RemotePlayerSelectInfo | null>(null);
  const [tradeInvite, setTradeInvite] = useState<TradeIncomingInvite | null>(null);
  const [tradeSession, setTradeSession] = useState<TradeSessionState | null>(null);
  const [tradeGoldInput, setTradeGoldInput] = useState<string>('0');
  const [tradeDiamondInput, setTradeDiamondInput] = useState<string>('0');
  const [duelInvite, setDuelInvite] = useState<DuelIncomingInvite | null>(null);
  const [duelState, setDuelState] = useState<DuelSessionState | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const holdTimerRef = useRef<number | null>(null);
  const holdOriginRef = useRef<{ x: number; y: number } | null>(null);
  const barSwipeRef = useRef<{ startX: number; startY: number; swiped: boolean } | null>(null);
  const suppressSlotClickRef = useRef<boolean>(false);
  const suppressClickRef = useRef<boolean>(false);
  const fastTapRef = useRef<number>(0);
  const modalOpenedAtRef = useRef<number>(0);
  const confirmOpenedAtRef = useRef<number>(0);

  const fastTapProps = (action: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      fastTapRef.current = performance.now();
      action();
    },
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      if (performance.now() - fastTapRef.current < 400) return;
      action();
    },
  });

  const [warpOverlay, setWarpOverlay] = useState<{ key: number; info: WarpTransitionInfo } | null>(null);
  const [zoneBanner, setZoneBanner] = useState<{
    key: number;
    mapName: string;
    isTown: boolean;
    lv: number;
    newlyUnlocked: boolean;
  } | null>(null);
  const zoneBannerTimerRef = useRef<number | null>(null);

  const triggerZoneBanner = (
    mapName: string,
    isTown: boolean,
    lv: number,
    newlyUnlocked = false
  ) => {
    if (zoneBannerTimerRef.current) clearTimeout(zoneBannerTimerRef.current);
    setZoneBanner({
      key: Date.now() + Math.random(),
      mapName,
      isTown,
      lv,
      newlyUnlocked,
    });
    zoneBannerTimerRef.current = window.setTimeout(() => {
      setZoneBanner(null);
    }, 3250);
  };

  const [announcementBanner, setAnnouncementBanner] = useState<AdminAnnouncement | null>(null);
  const announcementTimerRef = useRef<number | null>(null);

  const triggerAnnouncementBanner = (ann: AdminAnnouncement) => {
    if (announcementTimerRef.current) clearTimeout(announcementTimerRef.current);
    setAnnouncementBanner(ann);
    const remain = Math.min(5000, Math.max(800, ann.expiresAt - Date.now()));
    announcementTimerRef.current = window.setTimeout(() => {
      setAnnouncementBanner(null);
    }, remain);
  };

  const toastTimerRef = useRef<number | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2500);
  };

  useEffect(() => {
    document.body.classList.add('in-game');
    const syncFs = () => setIsFullscreen(isGameFullscreen());
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.body.classList.remove('in-game');
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  useEffect(() => {
    if (!canvasWrapRef.current || !overlayRef.current) return;
    const eng = new GameEngine(
      canvasWrapRef.current,
      overlayRef.current,
      uid,
      serverId,
      initialChar,
      {
        onPlayerUpdate: (data) => {
          setP(data);
          if (data.settings) {
            setSoundOn(Boolean(Number(data.settings.sfx ?? 1)));
            if (typeof data.settings.sfxVol === 'number') setSfxVol(data.settings.sfxVol);
            if (typeof data.settings.bgmVol === 'number') setBgmVol(data.settings.bgmVol);
          }
          onPlayerSnapshot(data);
        },
        onToast: (msg) => showToast(msg),
        onDeath: (attackerLabel) => setDeathBy(attackerLabel),
        onSyncState: (state) => setSyncState(state),
        onAutoStateChange: (on) => setAutoOn(on),
        onOpenAutoConfig: () => {
          modalOpenedAtRef.current = performance.now();
          setModal('auto');
        },
        onComboChange: (c) => setCombo(c),
        onBuffsChange: (buffs) => setActiveBuffs(buffs),
        onTargetChange: (t) => setTargetInfo(t),
        onBossStatusChange: (status) => setBossStatus(status),
        onNearbyNpcChange: (npc) => setNearbyNpc(npc),
        onInteractNpc: (kind) => {
          setMenuOpen(false);
          setShopTab('items');
          modalOpenedAtRef.current = performance.now();
          setModal(kind === 'upgrade' ? 'npc_upgrade' : kind === 'mentor' ? 'npc_mentor' : 'npc_shop');
        },
        onWarpTransition: (info) => {
          if (info.phase === 'start') {
            setModal(null);
            setMenuOpen(false);
            setWarpOverlay({ key: Date.now(), info });
          } else if (info.phase === 'arrive') {
            triggerZoneBanner(info.mapName, info.isTown, info.lv, info.newlyUnlocked);
          } else if (info.phase === 'end') {
            setWarpOverlay(null);
          }
        },
        onAnnouncement: (ann) => triggerAnnouncementBanner(ann),
        onBanned: (reason) => onKickedBan?.(reason),
        onServerReset: (message) => onServerReset?.(message),
        onDungeonStateChange: (st) => setDungeonState(st),
        onDungeonPrompt: (pr) => setDungeonPrompt(pr),
        onGatePrompt: (pr) => setGatePrompt(pr),
        onSelectRemotePlayer: (info) => {
          setMenuOpen(false);
          setSelectedRemotePlayer(info);
        },
        onTradeInvite: (invite) => setTradeInvite(invite),
        onTradeSession: (session) => {
          setTradeSession(session);
          if (session) {
            setTradeInvite(null);
            setSelectedRemotePlayer(null);
            setTradeGoldInput(String(session.me.gold || 0));
            setTradeDiamondInput(String(session.me.st || 0));
          } else {
            setTradeGoldInput('0');
            setTradeDiamondInput('0');
          }
        },
        onTradeComplete: () => {
          setTradeGoldInput('0');
          setTradeDiamondInput('0');
        },
        onDuelInvite: (invite) => setDuelInvite(invite),
        onDuelState: (duel) => {
          setDuelState(duel);
          if (duel) {
            setDuelInvite(null);
            setSelectedRemotePlayer(null);
          }
        },
        onBossStatusMapUpdate: (statuses) => setBossStatusMap(statuses),
        onServerMultipliersChange: (mults) => setLiveServerMultipliers(mults),
      },
      serverMultipliers
    );
    eng.attachDomRefs({
      minimap: minimapRef.current,
      flash: flashRef.current,
      joyBase: joyBaseRef.current,
      joyKnob: joyKnobRef.current,
    });
    engineRef.current = eng;

    const startMap = MAPS[initialChar.map] || MAPS[0];
    triggerZoneBanner(startMap.n, !!startMap.isTown, startMap.lv, false);

    return () => {
      if (zoneBannerTimerRef.current) clearTimeout(zoneBannerTimerRef.current);
      if (announcementTimerRef.current) clearTimeout(announcementTimerRef.current);
      eng.dispose();
      engineRef.current = null;
    };
    // Recreate engine only when session identity changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, serverId, initialChar.slotIndex]);

  useEffect(() => {
    if (serverMultipliers) {
      setLiveServerMultipliers(serverMultipliers);
      engineRef.current?.setServerMultipliers(serverMultipliers);
    }
  }, [serverMultipliers]);

  useEffect(() => {
    engineRef.current?.setSkillBarPage(activeSkillPage);
  }, [activeSkillPage]);

  useEffect(() => {
    if (modal || deathBy || tradeSession || pendingPurchase || gatePrompt) {
      engineRef.current?.clearInputState();
    }
  }, [modal, deathBy, tradeSession, pendingPurchase, gatePrompt]);

  useEffect(() => {
    if (P.map === ARENA_MAP_INDEX || Boolean(MAPS[P.map]?.isArena)) {
      if (tradeInvite) setTradeInvite(null);
      if (duelInvite) setDuelInvite(null);
    }
  }, [P.map, tradeInvite, duelInvite]);

  useEffect(() => {
    const needsFastTick = Boolean(duelState && duelState.phase !== 'ended');
    const needsTick =
      needsFastTick ||
      Boolean(bossStatus && !bossStatus.alive && bossStatus.respawnAt) ||
      Boolean(modal === 'map') ||
      Boolean(tradeInvite) ||
      Boolean(duelInvite);
    if (!needsTick) return;
    setNowTick(Date.now());
    const id = window.setInterval(() => setNowTick(Date.now()), needsFastTick ? 250 : 1000);
    return () => clearInterval(id);
  }, [bossStatus, modal, tradeInvite, duelInvite, duelState]);

  useEffect(() => {
    if (!tradeInvite) return;
    const remain = Math.max(0, tradeInvite.expiresAt - Date.now());
    const timer = window.setTimeout(() => setTradeInvite(null), remain + 100);
    return () => clearTimeout(timer);
  }, [tradeInvite]);

  useEffect(() => {
    if (!duelInvite) return;
    const remain = Math.max(0, duelInvite.expiresAt - Date.now());
    const timer = window.setTimeout(() => setDuelInvite(null), remain + 100);
    return () => clearTimeout(timer);
  }, [duelInvite]);

  useEffect(() => {
    if (duelState?.phase !== 'ended') return;
    const timer = window.setTimeout(() => setDuelState(null), 6500);
    return () => clearTimeout(timer);
  }, [duelState]);

  useEffect(() => {
    if (!holdDragSkill) return;
    const findSlotAtPoint = (clientX: number, clientY: number): number | null => {
      const els = document.elementsFromPoint(clientX, clientY);
      for (const el of els) {
        const slotEl = (el as HTMLElement).closest('[data-skill-slot-idx]') as HTMLElement | null;
        if (slotEl) {
          const parsed = Number(slotEl.dataset.skillSlotIdx);
          if (Number.isInteger(parsed) && parsed >= 0 && parsed < TOTAL_SKILL_SLOTS) {
            return parsed;
          }
        }
      }
      return null;
    };
    const onMove = (e: PointerEvent) => {
      setHoldDragSkill((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null));
      setDragOverSlot(findSlotAtPoint(e.clientX, e.clientY));
    };
    const onUp = (e: PointerEvent) => {
      const targetSlot = findSlotAtPoint(e.clientX, e.clientY);
      if (targetSlot !== null) {
        handleAssignSlot(targetSlot, holdDragSkill.skillId);
      }
      setHoldDragSkill(null);
      setDragSkillId(null);
      setDragOverSlot(null);
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdDragSkill]);

  const clsDef = getClassDef(P.classId);
  const classSkills = useMemo(() => getClassSkills(P.classId), [P.classId]);
  const derived = useMemo(() => computeDerivedStats(P, 0), [P]);
  const totalFashBonus = useMemo(() => getTotalOwnedFashionBonus(P), [P]);
  const recommendation = useMemo(() => getRecommendedUpgrades(P), [P]);
  const expReq = needExp(P.lv);
  const curMap = MAPS[P.map] || MAPS[0];
  const huntingZoneCount = useMemo(() => MAPS.filter((m) => !m.isTown).length, []);
  const quest = P.qs[P.map] || { k: 0, b: 0 };
  const qGoal = questGoal(P.map, P.clr);
  const pendingPoints = P.statPts + P.sp;
  const safeAutoMask = normAutoMask(P.auto.mask);

  const pushPlayerMutation = (next: PlayerData) => {
    if (engineRef.current) {
      engineRef.current.updatePlayerData(next, true);
    } else {
      setP(next);
    }
  };

  // ==================== STAT & BUILD ADVISOR ====================
  const handleAddStat = (key: 'str' | 'agi' | 'acc', amount: number) => {
    if (P.statPts <= 0) return;
    const spend = Math.min(amount, P.statPts);
    const prevMaxHp = computeDerivedStats(P, 0).maxHp;
    const next: PlayerData = {
      ...P,
      statPts: P.statPts - spend,
      stats: {
        ...P.stats,
        [key]: (P.stats[key] || 5) + spend,
      },
    };
    next.cp = calcCP(next);
    const nextMaxHp = computeDerivedStats(next, 0).maxHp;
    next.hp = Math.min(nextMaxHp, next.hp + Math.max(0, nextMaxHp - prevMaxHp));
    pushPlayerMutation(next);
    sfx('levelup');
  };

  const handleApplyRecommendedStats = () => {
    if (P.statPts <= 0) {
      showToast('ไม่มีแต้มสเตตัสคงเหลือ');
      return;
    }
    const next = applyRecommendedStatAllocation(P);
    pushPlayerMutation(next);
    sfx('levelup');
    showToast(`✨ จัดสเตตัสแนะนำสาย ${clsDef.nameTh} สำเร็จ!`);
  };

  // ==================== SKILLS (30 PER CLASS · MAX LV.10 · 8 SLOTS) ====================
  const handleUpgradeSkill = (skillId: string, levels = 1) => {
    const skDef = classSkills.find((s) => s.id === skillId);
    if (!skDef) return;
    const curLv = P.sk[skillId] || 0;
    if (P.lv < skDef.lv) {
      showToast(`🔒 ต้องถึง Lv.${skDef.lv} ก่อน`);
      return;
    }
    if (derived.classTier.tier < skDef.classTier) {
      showToast(`🔒 ต้องเลื่อนขั้นเป็นคลาส ${skDef.classTier} ที่ NPC หน้าปราสาทเมืองอันเดอร์กราวก่อน`);
      return;
    }
    if (curLv >= MAX_SKILL_LEVEL) {
      showToast(`สกิลนี้ระดับสูงสุด (Lv.${MAX_SKILL_LEVEL}) แล้ว`);
      return;
    }
    if (P.sp < 1) {
      showToast(`SP ไม่เพียงพอ (ได้ +${SP_PER_LEVEL} SP ต่อเลเวล)`);
      return;
    }
    const addLv = Math.min(levels, MAX_SKILL_LEVEL - curLv, P.sp);
    const nextBar = Array.from({ length: TOTAL_SKILL_SLOTS }, (_, i) => P.bar[i] || null);
    if (curLv === 0 && skDef.category !== 'passive') {
      const emptyIdx = nextBar.findIndex((x) => !x);
      if (emptyIdx !== -1) nextBar[emptyIdx] = skillId;
    }
    const next: PlayerData = {
      ...P,
      sp: P.sp - addLv,
      sk: { ...P.sk, [skillId]: curLv + addLv },
      bar: nextBar,
    };
    next.cp = calcCP(next);
    pushPlayerMutation(next);
    sfx('levelup');
    showToast(`✨ อัพเกรด ${skDef.n} เป็น Lv.${curLv + addLv}`);
  };

  const handleAssignSlot = (slotIdx: number, skillId: string) => {
    const skDef = classSkills.find((s) => s.id === skillId);
    if (skDef?.category === 'passive') {
      showToast('สกิลติดตัวทำงานอัตโนมัติ ไม่ต้องติดตั้งบนบาร์');
      setAssigningSkillId(null);
      return;
    }
    if (!(P.sk[skillId] > 0)) {
      showToast('กรุณาปลดล็อกสกิลนี้ก่อนติดตั้ง');
      return;
    }
    const nextBar = Array.from({ length: TOTAL_SKILL_SLOTS }, (_, i) => P.bar[i] || null);
    const existingIdx = nextBar.indexOf(skillId);
    if (existingIdx !== -1) nextBar[existingIdx] = nextBar[slotIdx];
    nextBar[slotIdx] = skillId;
    pushPlayerMutation({ ...P, bar: nextBar });
    setAssigningSkillId(null);
    showToast(`ติดตั้งสกิลลง${slotPageLabel(slotIdx)} แล้ว`);
  };

  const handleSwapOrDropSlot = (targetSlotIdx: number) => {
    if (dragFromSlot !== null) {
      if (dragFromSlot !== targetSlotIdx) {
        const nextBar = Array.from({ length: TOTAL_SKILL_SLOTS }, (_, i) => P.bar[i] || null);
        const tmp = nextBar[targetSlotIdx];
        nextBar[targetSlotIdx] = nextBar[dragFromSlot];
        nextBar[dragFromSlot] = tmp;
        pushPlayerMutation({ ...P, bar: nextBar });
        showToast(
          `สลับ ${slotPageLabel(dragFromSlot)} ↔ ${slotPageLabel(targetSlotIdx)} แล้ว`
        );
      }
      setDragFromSlot(null);
      setDragSkillId(null);
      setDragOverSlot(null);
      return;
    }
    if (dragSkillId) {
      handleAssignSlot(targetSlotIdx, dragSkillId);
      setDragSkillId(null);
      setDragOverSlot(null);
    }
  };

  const handleClearSlot = (slotIdx: number) => {
    if (!P.bar[slotIdx]) return;
    const nextBar = Array.from({ length: TOTAL_SKILL_SLOTS }, (_, i) => P.bar[i] || null);
    nextBar[slotIdx] = null;
    pushPlayerMutation({ ...P, bar: nextBar });
    showToast(`ถอดสกิลออกจาก${slotPageLabel(slotIdx)} แล้ว`);
  };

  const handleApplyRecommendedBar = () => {
    const next = applyRecommendedSkillBar(P);
    const maskChars = normAutoMask(next.auto.mask).split('');
    next.bar.forEach((id, idx) => {
      if (id) maskChars[idx] = '1';
    });
    next.auto = { ...next.auto, mask: maskChars.join('') };
    pushPlayerMutation(next);
    setActiveSkillPage(0);
    showToast(`🎯 จัดสกิลพลังสูงสุดไว้หน้าแรก (5 หน้า) สำหรับ ${clsDef.nameTh} แล้ว`);
  };

  // ==================== GEAR ENHANCEMENT ====================
  const handleEnhanceGear = (part: GearPartDef): GearEnhancementResult | void => {
    const curLv = P.gear[part.key] || 0;
    if (curLv >= MAX_ENHANCE) {
      showToast('อุปกรณ์ชิ้นนี้ตีบวกเต็ม +15 แล้ว');
      return;
    }
    const goldCost = 80 * (curLv + 1) * (curLv + 1);
    const stoneCost = 1 + Math.floor(curLv / 2);
    if (P.gold < goldCost || P.st < stoneCost) {
      showToast(`ทรัพยากรไม่พอ (ต้องใช้ ${goldCost.toLocaleString()}G และ 💎${stoneCost})`);
      return;
    }
    const rate = RATE[Math.min(RATE.length - 1, curLv)];
    const success = Math.random() * 100 < rate;
    const nextLv = success ? curLv + 1 : curLv >= 7 ? curLv - 1 : curLv;
    const next: PlayerData = {
      ...P,
      gold: P.gold - goldCost,
      st: P.st - stoneCost,
      gear: { ...P.gear, [part.key]: nextLv },
    };
    next.cp = calcCP(next);
    pushPlayerMutation(next);
    recordEnhancementApi(P.slotIndex, {
      partKey: part.key,
      fromLevel: curLv,
      toLevel: nextLv,
      success,
      goldSpent: goldCost,
      stonesSpent: stoneCost,
    }).catch(() => {});
    if (success) {
      sfx('enhance_ok');
      showToast(`✨ ตีบวก ${part.name} สำเร็จ! (+${nextLv})`);
    } else {
      sfx('enhance_fail');
      showToast(
        nextLv < curLv
          ? `💥 ตีบวกล้มเหลว! ${part.name} ลดเหลือ +${nextLv}`
          : `💨 ตีบวกล้มเหลว (${part.name} คงเดิม +${curLv})`
      );
    }
    return {
      part,
      prevLv: curLv,
      nextLv,
      success,
      downgraded: !success && nextLv < curLv,
    };
  };

  // ==================== NPC SHOP & FASHION ====================
  const handleBuyPotion = (tier: PotionTier, qty: number) => {
    const def = getPotionTierDef(tier);
    const curTiers = normPotTiers(P.potTiers, P.pot);
    const curQty = curTiers[def.key] || 0;
    const room = 999 - curQty;
    if (room <= 0) {
      showToast(`🧪 ${def.name} เต็มคลังแล้ว (สูงสุด 999 ขวด)`);
      return;
    }
    const count = Math.max(1, Math.min(qty, room));
    const cost = count * def.price;
    if (P.gold < cost) {
      showToast(`ทองไม่พอ (ต้องการ ${cost.toLocaleString()} G)`);
      return;
    }
    const nextTiers = { ...curTiers, [def.key]: Math.min(999, curQty + count) };
    const next: PlayerData = {
      ...P,
      gold: P.gold - cost,
      potTiers: nextTiers,
      selectedPotTier: tier,
      pot: Math.min(999, nextTiers.t1 + nextTiers.t2 + nextTiers.t3),
    };
    pushPlayerMutation(next);
    sfx('loot');
    showToast(`🧪 ซื้อ ${def.shortName} ×${count} สำเร็จ (-${cost.toLocaleString()} G)`);
  };

  const handleBuyStone = (qty: number) => {
    const room = 10000000 - (P.st || 0);
    if (room <= 0) {
      showToast('💎 เพชรเต็มคลังแล้ว');
      return;
    }
    const count = Math.max(1, Math.min(qty, room));
    const cost = count * STONE_SHOP_PRICE;
    if (P.gold < cost) {
      showToast(`ทองไม่พอ (ต้องการ ${cost.toLocaleString()} G)`);
      return;
    }
    const next: PlayerData = {
      ...P,
      gold: P.gold - cost,
      st: Math.min(10000000, (P.st || 0) + count),
    };
    pushPlayerMutation(next);
    sfx('loot');
    showToast(`💎 ซื้อเพชร ×${count} สำเร็จ (-${cost.toLocaleString()} G)`);
  };

  const handleBuyFashion = (fashId: string) => {
    const fash = getFashionForClass(fashId, P.classId);
    if (!fash) return;
    if (P.ownedFash.includes(fashId)) {
      const next = { ...P, fashion: fashId };
      next.cp = calcCP(next);
      pushPlayerMutation(next);
      showToast(`👘 สวมใส่ ${fash.name} แล้ว`);
      return;
    }
    const stoneNeed = fash.stonePrice || 0;
    if (P.gold < fash.price || P.st < stoneNeed) {
      if (P.gold < fash.price && P.st < stoneNeed) {
        showToast(
          `ทรัพยากรไม่พอ (ต้องการ ${fash.price.toLocaleString()} G และ 💎 ${stoneNeed.toLocaleString()} เพชร)`
        );
      } else if (P.gold < fash.price) {
        showToast(`ทองไม่พอ (ต้องการ ${fash.price.toLocaleString()} G)`);
      } else {
        showToast(`💎 เพชรไม่พอ (ต้องการ ${stoneNeed.toLocaleString()} เพชร)`);
      }
      return;
    }
    const next: PlayerData = {
      ...P,
      gold: P.gold - fash.price,
      st: P.st - stoneNeed,
      ownedFash: [...P.ownedFash, fashId],
      fashion: fashId,
    };
    next.cp = calcCP(next);
    pushPlayerMutation(next);
    sfx('levelup');
    showToast(`🎉 ซื้อและสวมใส่ ${fash.name} สำเร็จ!`);
  };

  const handleFashionAction = (fashId: string) => {
    const fash = getFashionForClass(fashId, P.classId);
    if (!fash) return;
    const owned = P.ownedFash.includes(fashId);
    if (!owned) {
      showToast('🛍️ ชุดแฟชั่นนี้ต้องซื้อที่ NPC แม่ค้าเอลาร่า ในเมืองอันเดอร์กราว');
      return;
    }
    const next = { ...P, fashion: fashId };
    next.cp = calcCP(next);
    pushPlayerMutation(next);
    showToast(`👘 สวมใส่ ${fash.name} แล้ว`);
  };

  const handleBuyDungeonTicket = (dungeonId: string, qty: number) => {
    const dg = DUNGEONS.find((d) => d.id === dungeonId);
    if (!dg) return;
    const owned = Math.max(0, Math.floor(Number(P.dungeonTickets?.[dg.id]) || 0));
    const room = 999 - owned;
    if (room <= 0) {
      showToast(`🎫 ${dg.ticketName} เต็มคลังแล้ว (สูงสุด 999 ใบ)`);
      return;
    }
    const count = Math.max(1, Math.min(qty, room));
    const diamondCost = count * dg.ticketDiamondPrice;
    if (P.st < diamondCost) {
      showToast(`💎 เพชรไม่พอ (ต้องการ ${diamondCost.toLocaleString()} เพชร)`);
      return;
    }
    const next: PlayerData = {
      ...P,
      st: P.st - diamondCost,
      dungeonTickets: {
        ...(P.dungeonTickets || {}),
        [dg.id]: Math.min(999, owned + count),
      },
    };
    pushPlayerMutation(next);
    sfx('loot');
    showToast(`🎫 ซื้อ ${dg.ticketName} ×${count} สำเร็จ (-💎 ${diamondCost.toLocaleString()})`);
  };

  const executePendingPurchase = () => {
    if (!pendingPurchase) return;
    const item = pendingPurchase;
    setPendingPurchase(null);
    if (item.kind === 'potion') {
      handleBuyPotion(item.tier, item.qty);
    } else if (item.kind === 'stone') {
      handleBuyStone(item.qty);
    } else if (item.kind === 'ticket') {
      handleBuyDungeonTicket(item.dungeonId, item.qty);
    } else if (item.kind === 'fashion') {
      handleBuyFashion(item.fashId);
    }
  };

  // ==================== AUTO CONFIG ====================
  const handleAutoConfigChange = (patch: Partial<PlayerData['auto']>) => {
    pushPlayerMutation({
      ...P,
      auto: {
        ...P.auto,
        ...patch,
        mask: normAutoMask(patch.mask ?? P.auto.mask),
      },
    });
  };

  const openModal = (nextModal: ActiveModal) => {
    setMenuOpen(false);
    setAssigningSkillId(null);
    setConfirmAction(null);
    modalOpenedAtRef.current = performance.now();
    setModal(nextModal);
  };

  const requestConfirmAction = (action: ConfirmAction) => {
    if (action.type === 'warp' || action.type === 'server') {
      if (performance.now() - modalOpenedAtRef.current < 260) return;
    }
    setMenuOpen(false);
    confirmOpenedAtRef.current = performance.now();
    setConfirmAction(action);
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    if (performance.now() - confirmOpenedAtRef.current < 240) return;
    const action = confirmAction;
    setConfirmAction(null);
    setModal(null);
    setAssigningSkillId(null);
    if (action.type === 'warp') {
      engineRef.current?.goToMap(action.mapIdx);
    } else if (action.type === 'server') {
      setSyncState('saving');
      const latestSnap = engineRef.current ? await engineRef.current.flushAndSaveAsync(true) : P;
      await onSwitchServer(action.serverId, latestSnap);
    } else if (action.type === 'lobby') {
      setSyncState('saving');
      const latestSnap = engineRef.current ? await engineRef.current.flushAndSaveAsync(true) : P;
      await onOpenLobby(latestSnap);
    } else if (action.type === 'portal') {
      setSyncState('saving');
      const latestSnap = engineRef.current ? await engineRef.current.flushAndSaveAsync(true) : P;
      await onExitToPortal(latestSnap);
    } else if (action.type === 'exit_dungeon') {
      engineRef.current?.exitDungeon('aborted');
    }
  };

  const rankings = useMemo(() => buildLeaderboardRankings(leaderboard), [leaderboard]);

  const skillPageCounts = useMemo(() => {
    let attack = 0;
    let buff = 0;
    let passive = 0;
    classSkills.forEach((s) => {
      if (s.category === 'buff') buff += 1;
      else if (s.category === 'passive') passive += 1;
      else attack += 1;
    });
    return { attack, buff, passive };
  }, [classSkills]);

  const pageSkills = useMemo(() => {
    return classSkills
      .filter((sk) => {
        const cat = sk.category || 'attack';
        if (cat !== skillPageTab) return false;
        if (skillTierFilter !== 'all' && sk.classTier !== skillTierFilter) return false;
        return true;
      })
      .sort((a, b) => a.lv - b.lv);
  }, [classSkills, skillPageTab, skillTierFilter]);

  const inspectedSkill = useMemo(
    () =>
      pageSkills.find((s) => s.id === selectedSkillId) ||
      pageSkills[0] ||
      classSkills.find((s) => s.id === selectedSkillId) ||
      classSkills[0] ||
      null,
    [classSkills, pageSkills, selectedSkillId]
  );

  const nextQuestStones = questStoneReward(
    P.map,
    P.clr[P.map] || 0,
    P.lv,
    liveServerMultipliers.diamondMult ?? (serverId === 'SL-2' ? 1.25 : 0.7)
  );
  const bossRemainSec =
    bossStatus && !bossStatus.alive && bossStatus.respawnAt > nowTick
      ? Math.max(0, Math.ceil((bossStatus.respawnAt - nowTick) / 1000))
      : 0;
  const bossCountdownStr = `${String(Math.floor(bossRemainSec / 60)).padStart(2, '0')}:${String(
    bossRemainSec % 60
  ).padStart(2, '0')}`;

  const potTiers = useMemo(() => normPotTiers(P.potTiers, P.pot), [P.potTiers, P.pot]);
  const selectedPotTier = normSelectedPotTier(P.selectedPotTier);
  const selectedPotDef = getPotionTierDef(selectedPotTier);
  const selectedPotCount = potTiers[selectedPotDef.key] || 0;
  const totalPotCount = potTiers.t1 + potTiers.t2 + potTiers.t3;

  const hpPct = Math.max(0, Math.min(100, (P.hp / Math.max(1, derived.maxHp)) * 100));
  const expPct = Math.max(0, Math.min(100, (P.xp / Math.max(1, expReq)) * 100));

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#070910] select-none">
      {/* Isolated WebGL World Canvas Container */}
      <div ref={canvasWrapRef} className="fixed inset-0 z-0" />

      {/* Projected DOM Tags Overlay (Mobs, Remote Players, Drops, Floating Damage) */}
      <div ref={overlayRef} className="fixed inset-0 z-[2] pointer-events-none" />

      {/* Screen Hit Flash Overlay */}
      <div
        ref={flashRef}
        className="fixed inset-0 z-[3] pointer-events-none opacity-0 transition-opacity duration-75"
      />

      {/* 2-Second Dimensional Warp Effect Overlay */}
      {warpOverlay && (
        <div
          key={warpOverlay.key}
          className="fixed inset-0 z-[35] pointer-events-none flex items-center justify-center animate-warp-veil"
          style={{
            background: warpOverlay.info.isTown
              ? 'radial-gradient(circle at 50% 50%, rgba(56,189,248,0.28) 0%, rgba(8,14,28,0.88) 56%, rgba(4,7,14,0.98) 100%)'
              : 'radial-gradient(circle at 50% 50%, rgba(245,185,66,0.26) 0%, rgba(12,14,26,0.88) 56%, rgba(5,7,14,0.98) 100%)',
          }}
        >
          <div className="relative flex flex-col items-center justify-center px-6 text-center">
            <div className="relative w-44 h-44 sm:w-56 sm:h-56 flex items-center justify-center">
              <svg
                viewBox="0 0 200 200"
                className="w-full h-full animate-warp-ring"
                aria-hidden="true"
              >
                <circle
                  cx="100"
                  cy="100"
                  r="86"
                  fill="none"
                  stroke={warpOverlay.info.isTown ? '#5ce1ff' : '#f5b942'}
                  strokeWidth="1.5"
                  strokeDasharray="10 8"
                  opacity="0.85"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="64"
                  fill="none"
                  stroke={warpOverlay.info.isTown ? '#a5f3fc' : '#fde68a'}
                  strokeWidth="1.2"
                  strokeDasharray="4 6"
                  opacity="0.7"
                />
                <polygon
                  points="100,18 171,141 29,141"
                  fill="none"
                  stroke={warpOverlay.info.isTown ? '#38bdf8' : '#fbbf24'}
                  strokeWidth="1.2"
                  opacity="0.65"
                />
                <polygon
                  points="100,182 171,59 29,59"
                  fill="none"
                  stroke={warpOverlay.info.isTown ? '#38bdf8' : '#fbbf24'}
                  strokeWidth="1.2"
                  opacity="0.65"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[10px] font-display uppercase tracking-[0.28em] text-cyan-200/85">
                  DIMENSIONAL WARP
                </span>
                <span className="mt-1 text-base sm:text-lg font-display font-bold text-white drop-shadow-lg">
                  {warpOverlay.info.mapName}
                </span>
              </div>
            </div>
            <div className="mt-2 text-xs sm:text-sm font-medium text-slate-200/90 tracking-wide">
              กำลังเคลื่อนย้ายมิติ...
            </div>
          </div>
        </div>
      )}

      {/* Center-Screen City / Map Arrival Name Banner */}
      {zoneBanner && (
        <div
          key={zoneBanner.key}
          className="fixed left-1/2 top-1/2 z-[36] pointer-events-none animate-zone-banner w-[min(88vw,520px)] text-center"
        >
          <div className="px-6 py-4 rounded-2xl bg-[#070b16]/76 border border-amber-300/25 shadow-[0_12px_48px_rgba(0,0,0,0.65)]">
            <div className="flex items-center justify-center gap-3 mb-1.5">
              <span
                className={`h-px flex-1 max-w-[72px] ${
                  zoneBanner.isTown
                    ? 'bg-gradient-to-r from-transparent to-cyan-400/80'
                    : 'bg-gradient-to-r from-transparent to-amber-400/80'
                }`}
              />
              <span
                className={`text-[10px] sm:text-[11px] font-display font-semibold uppercase tracking-[0.28em] ${
                  zoneBanner.isTown ? 'text-cyan-300' : 'text-amber-300'
                }`}
              >
                {zoneBanner.isTown
                  ? 'SAFE SANCTUARY · เขตปลอดภัย'
                  : `FIELD ZONE · Lv.${zoneBanner.lv}`}
              </span>
              <span
                className={`h-px flex-1 max-w-[72px] ${
                  zoneBanner.isTown
                    ? 'bg-gradient-to-l from-transparent to-cyan-400/80'
                    : 'bg-gradient-to-l from-transparent to-amber-400/80'
                }`}
              />
            </div>

            <div className="font-display font-extrabold text-2xl sm:text-4xl tracking-wide text-white drop-shadow-[0_3px_14px_rgba(0,0,0,0.95)]">
              {zoneBanner.mapName}
            </div>

            {zoneBanner.newlyUnlocked && (
              <div className="mt-1.5 text-[11px] sm:text-xs font-semibold text-emerald-300">
                ✨ ค้นพบดินแดนใหม่ · ปลดล็อกจุดวาปในเมนูแผนที่แล้ว
              </div>
            )}
          </div>
        </div>
      )}

      {/* Center-Screen 5-Second Admin Broadcast Announcement */}
      {announcementBanner && (
        <div
          key={announcementBanner.id}
          className="fixed left-1/2 top-24 sm:top-20 -translate-x-1/2 z-[38] pointer-events-none w-[min(92vw,580px)] text-center animate-panel-in"
        >
          <div className="px-5 py-3.5 rounded-2xl bg-[#160b12]/92 border border-amber-400/70 shadow-[0_12px_40px_rgba(0,0,0,0.8)]">
            <div className="text-[10px] sm:text-xs font-display font-bold uppercase tracking-[0.22em] text-amber-300 mb-1">
              📢 ประกาศจากผู้ดูแลเซิร์ฟเวอร์
            </div>
            <div className="font-display font-bold text-base sm:text-xl text-white leading-snug drop-shadow">
              {announcementBanner.message}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Touch Joystick */}
      <div
        ref={joyBaseRef}
        className="fixed z-20 hidden -translate-x-1/2 -translate-y-1/2 w-[114px] h-[114px] rounded-full border-2 border-amber-300/35 bg-[#090d1a]/38 pointer-events-none shadow-2xl"
      >
        <div
          ref={joyKnobRef}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-gradient-to-br from-amber-300/85 to-amber-500/85 border border-white/70 shadow-lg"
        />
      </div>

      {/* ==================== TOP-CENTER CURRENCIES BAR (GOLD & DIAMONDS) ==================== */}
      <div
        data-ui-block="true"
        className="hud-top-currency fixed top-1.5 sm:top-2.5 left-1/2 -translate-x-1/2 z-[23] pointer-events-auto"
      >
        <div className="flex items-center gap-2 sm:gap-3.5 px-3 sm:px-4 py-1 sm:py-1.5 rounded-xl border border-amber-400/40 bg-gradient-to-b from-[#141d34]/96 to-[#090e1c]/96 shadow-[0_10px_28px_rgba(0,0,0,0.65)] font-mono-num text-[11px] sm:text-xs font-extrabold whitespace-nowrap">
          <span className="flex items-center gap-1 text-amber-300" title="ทอง (Gold)">
            <span>💰</span>
            <span>{P.gold.toLocaleString()}</span>
          </span>
          <span className="h-3.5 w-px bg-slate-700/80" />
          <span className="flex items-center gap-1 text-cyan-300" title="เพชร (Diamonds)">
            <span>💎</span>
            <span>{P.st.toLocaleString()}</span>
          </span>
        </div>
      </div>

      {/* ==================== TOP-LEFT TACTICAL PLAYER HUD ==================== */}
      <div
        data-ui-block="true"
        className="hud-player-panel fixed top-10 sm:top-3 left-2 sm:left-3 z-20 flex flex-col gap-1.5 w-[186px] sm:w-[206px] md:w-[244px] lg:w-[274px] pointer-events-auto"
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => openModal('status')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openModal('status');
            }
          }}
          title="แตะเพื่อดูสถานะตัวละครปัจจุบัน"
          className="hud-player-card relative overflow-hidden rounded-2xl border border-amber-400/35 bg-gradient-to-br from-[#0f172a]/96 via-[#0a1020]/96 to-[#060913]/96 hover:border-amber-300/75 px-2.5 sm:px-3 py-2 sm:py-2.5 shadow-[0_14px_32px_rgba(0,0,0,0.62)] cursor-pointer active:scale-[0.99] transition"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-amber-300/90 via-cyan-300/75 to-transparent" />
          {/* Row 1: Identity + Quick Switch */}
          <div className="flex items-center justify-between gap-1.5 mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl border-2 flex items-center justify-center text-slate-100 shrink-0 bg-gradient-to-b from-[#17223b] to-[#0b1120] shadow-inner"
                style={{ borderColor: clsDef.colorHex }}
              >
                <ClassIcon classId={P.classId} size={19} />
              </div>
              <div className="min-w-0">
                <div className="font-display font-bold text-xs sm:text-sm text-slate-100 truncate leading-tight">
                  {P.username}
                </div>
                <div className="text-[10px] font-medium text-slate-300 leading-tight truncate mt-0.5">
                  Lv.<strong className="text-amber-300 font-mono-num">{P.lv}</strong> ·{' '}
                  <span className="text-cyan-300 font-semibold">{derived.classTier.badgeTh}</span> ·{' '}
                  <span className={serverId === 'SL-2' ? 'text-rose-400' : 'text-emerald-400'}>
                    {serverId}
                  </span>
                  <span className="text-slate-400 font-mono-num hidden md:inline">
                    {' '}
                    · 🌐 {serverId === 'SL-2' ? sl2Count : sl1Count}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  requestConfirmAction({ type: 'lobby' });
                }}
                className="w-6 h-6 rounded-lg bg-slate-800/90 hover:bg-slate-700 active:scale-95 border border-slate-600/70 text-[11px] text-slate-200 transition cursor-pointer flex items-center justify-center"
                title="สลับตัวละคร (3 ช่อง)"
              >
                👥
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  requestConfirmAction({ type: 'portal' });
                }}
                className="w-6 h-6 rounded-lg bg-slate-800/90 hover:bg-slate-700 active:scale-95 border border-slate-600/70 text-[11px] text-slate-200 transition cursor-pointer flex items-center justify-center"
                title="กลับหน้าหลัก"
              >
                🏠
              </button>
            </div>
          </div>

          {/* Row 2: Sculpted HP & EXP (%) Bars */}
          <div className="space-y-1.5">
            <div
              className="relative h-4 sm:h-[18px] rounded-md overflow-hidden border border-rose-500/45 shadow-[inset_0_2px_5px_rgba(0,0,0,0.75)]"
              style={{
                background:
                  'repeating-linear-gradient(135deg, #0b101d 0px, #0b101d 6px, #161d31 6px, #161d31 12px)',
              }}
            >
              <div
                className="relative h-full bg-gradient-to-r from-rose-700 via-rose-500 to-orange-400 transition-all duration-150 shadow-[0_0_12px_rgba(244,63,94,0.45)]"
                style={{ width: `${hpPct}%` }}
              >
                <div className="absolute inset-x-0 top-0 h-[40%] bg-white/25 pointer-events-none" />
              </div>
              <div className="absolute inset-0 px-2 flex items-center justify-between text-[10px] font-mono-num font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                <span className="tracking-wider text-rose-100">HP</span>
                <span>
                  {Math.ceil(P.hp).toLocaleString()} / {derived.maxHp.toLocaleString()}
                </span>
              </div>
            </div>

            <div
              className="relative h-3.5 sm:h-4 rounded-md overflow-hidden border border-amber-400/35 shadow-[inset_0_2px_4px_rgba(0,0,0,0.75)]"
              style={{
                background:
                  'repeating-linear-gradient(135deg, #090d19 0px, #090d19 6px, #151b2d 6px, #151b2d 12px)',
              }}
            >
              <div
                className="relative h-full bg-gradient-to-r from-amber-600 via-amber-400 to-cyan-300 transition-all duration-200 shadow-[0_0_10px_rgba(251,191,36,0.4)]"
                style={{ width: `${P.lv >= MAX_LEVEL ? 100 : expPct}%` }}
              >
                <div className="absolute inset-x-0 top-0 h-[38%] bg-white/30 pointer-events-none" />
              </div>
              <div className="absolute inset-0 px-2 flex items-center justify-between text-[9px] font-mono-num font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                <span className="text-amber-100 tracking-wider">EXP</span>
                <span>{P.lv >= MAX_LEVEL ? 'MAX' : `${expPct.toFixed(2)}%`}</span>
              </div>
            </div>
          </div>

          {/* Row 3: Prominent Combat Power (CP) + Save State */}
          <div className="mt-2 pt-1.5 border-t border-slate-700/55 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-[9px] font-display font-extrabold tracking-wider text-amber-300 shrink-0">
                CP
              </span>
              <span className="font-mono-num text-xs sm:text-sm font-black tracking-tight text-white drop-shadow truncate">
                ⚔️ {P.cp.toLocaleString()}
              </span>
            </div>
            <span className="text-[10px] text-slate-300 shrink-0" title="สถานะบันทึกข้อมูล">
              {syncState === 'saving' ? '⏳' : syncState === 'error' ? '⚠️' : '☁️'}
            </span>
          </div>
        </div>

        {/* Collapsible Quest & Zone Strip OR Compact Side Dungeon Panel */}
        {dungeonState &&
        dungeonState.active &&
        dungeonState.phase !== 'cleared' &&
        dungeonState.phase !== 'failed' ? (
          (() => {
            const min = Math.floor(dungeonState.timeRemainingSec / 60);
            const sec = dungeonState.timeRemainingSec % 60;
            const timeStr = `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
            const pct =
              dungeonState.totalPhaseSec > 0
                ? Math.max(
                    0,
                    Math.min(100, (dungeonState.timeRemainingSec / dungeonState.totalPhaseSec) * 100)
                  )
                : 0;
            const urgent =
              dungeonState.phase === 'countdown' || dungeonState.timeRemainingSec <= 15;
            const dgRecCp = dungeonState.recCp ?? getDungeonByMapIdx(dungeonState.mapIdx)?.recCp ?? 0;
            const dgReady = getCpReadinessInfo(P.cp, dgRecCp);
            const statusText =
              dungeonState.phase === 'countdown'
                ? 'กำลังเริ่มใน...'
                : dungeonState.phase === 'wave'
                ? `เวฟ ${dungeonState.wave}/${dungeonState.totalWaves} · เหลือ ${dungeonState.mobsRemaining}/${dungeonState.mobsTotal}`
                : dungeonState.phase === 'boss_countdown'
                ? '⏳ รอบอสปรากฏตัว'
                : `👑 ${dungeonState.bossName}`;
            return (
              <div
                className={`rounded-xl px-2.5 py-2 text-[11px] shadow-xl border ${
                  urgent
                    ? 'border-rose-400 bg-[#1e0b15]/95'
                    : 'border-rose-500/50 bg-[#140a16]/94'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDungeonHudExpanded((v) => !v)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                    title="ย่อ/ขยายรายละเอียดดันเจี้ยน"
                  >
                    <div className="flex items-center gap-1 text-[10px] font-bold text-rose-300 truncate">
                      <span className="truncate">⛩️ {dungeonState.name}</span>
                      <span className="text-slate-400 shrink-0">
                        {dungeonHudExpanded ? '▾' : '▸'}
                      </span>
                    </div>
                    <div className="text-[10px] font-semibold text-white truncate">
                      {statusText}
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`font-mono-num text-sm sm:text-base font-extrabold leading-none ${
                        urgent ? 'text-rose-300' : 'text-amber-300'
                      }`}
                    >
                      {timeStr}
                    </span>
                    <button
                      type="button"
                      onClick={() => requestConfirmAction({ type: 'exit_dungeon' })}
                      className="px-1.5 py-1 rounded-md border border-rose-500/50 bg-rose-950/75 hover:border-rose-400 text-[10px] font-bold text-rose-100 cursor-pointer whitespace-nowrap shrink-0"
                      title="ออกจากดันเจี้ยนกลับหน้าทางเข้า"
                    >
                      🚪 ออก
                    </button>
                  </div>
                </div>

                <div className="mt-1.5 h-1.5 rounded bg-slate-950/90 overflow-hidden border border-slate-800">
                  <div
                    className={`h-full transition-all duration-200 ${
                      urgent
                        ? 'bg-rose-500'
                        : dungeonState.phase === 'boss'
                        ? 'bg-gradient-to-r from-rose-500 to-amber-400'
                        : 'bg-gradient-to-r from-rose-500 via-purple-500 to-cyan-400'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {dungeonHudExpanded && (
                  <div className="mt-1.5 pt-1.5 border-t border-rose-500/25 space-y-1 text-[10px] text-slate-200">
                    <div className="flex items-center justify-between font-mono-num gap-1">
                      <span className="text-cyan-300">
                        💎 +{dungeonState.diamondsEarned.toLocaleString()}
                      </span>
                      <span className="text-amber-300">
                        💰 +{dungeonState.goldEarned.toLocaleString()}G
                      </span>
                      <span className="text-emerald-300">
                        ⭐ +{dungeonState.expEarned.toLocaleString()}
                      </span>
                    </div>
                    {dgRecCp > 0 && (
                      <div className="flex items-center justify-between gap-1 text-[9px] font-mono-num">
                        <span className="text-slate-300">
                          CP แนะนำ {dgRecCp.toLocaleString()}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded border font-sans font-bold ${dgReady.badgeClass}`}>
                          {dgReady.labelTh}
                        </span>
                      </div>
                    )}
                    <div className="text-[9px] text-rose-200/85 leading-tight">
                      🔴 เขตบาเรียสีแดง · ดรอปเพชร 1–2/ตัว
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        ) : (
          (() => {
            const zoneRecCp = getMapRecommendedCp(P.map);
            const zoneReady = getCpReadinessInfo(P.cp, zoneRecCp);
            return (
              <div className="rounded-xl border border-slate-600/40 bg-[#090f1d]/94 px-2.5 py-1.5 text-[11px] shadow-lg">
                <button
                  type="button"
                  onClick={() => setQuestExpanded((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="font-bold text-amber-300 truncate">
                    {curMap.isTown ? '🏰' : curMap.isArena ? '⚔️' : '🗺️'} {curMap.n}
                  </span>
                  <span className="font-mono-num text-[10px] text-slate-300 shrink-0">
                    {questExpanded ? '▾' : '▸'}{' '}
                    {curMap.isTown
                      ? 'เขตปลอดภัย'
                      : curMap.isArena
                      ? 'ลานประลอง PvP'
                      : `${quest.k}/${qGoal}`}
                  </span>
                </button>
                {questExpanded && (
                  <div className="mt-1 pt-1 border-t border-slate-700/45 space-y-1 text-[10px] text-slate-200">
                    {!curMap.isTown && zoneRecCp > 0 && (
                      <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono-num">
                        <span className="text-cyan-200/90 truncate">
                          ⚔️ CP แนะนำ {zoneRecCp.toLocaleString()}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded border font-sans text-[9px] font-bold shrink-0 ${zoneReady.badgeClass}`}>
                          {zoneReady.labelTh}
                        </span>
                      </div>
                    )}
                    {curMap.isTown ? (
                      <div className="text-emerald-300 leading-snug">
                        เขตปลอดภัยไร้ PvP/มอน · คุย NPC ตีบวก & ร้านค้า หรือเข้าประตู 5 ทิศรอบเมือง (รวมลานประลอง)
                      </div>
                    ) : curMap.isArena ? (
                      <>
                        <div className="text-rose-300 leading-snug">
                          ⚔️ เขตประลองอิสระ (PvP เปิดทุกเซิร์ฟ) · บอสเกิดเมื่อผู้ดูแลเรียก
                        </div>
                        {bossStatus && bossStatus.alive && (
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="text-amber-300 font-semibold truncate">
                              👑 บอส {bossStatus.bossName} เกิดแล้ว
                            </span>
                            <span className="font-mono-num text-rose-300 shrink-0">พร้อมท้าชิง!</span>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">
                            ล่า {curMap.mn}: {quest.k}/{qGoal} (💎+{nextQuestStones})
                          </span>
                          <span className="font-mono-num text-slate-300 shrink-0">
                            เคลียร์ {P.clr[P.map] || 0}
                          </span>
                        </div>
                        {bossStatus && (
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span
                              className={
                                bossStatus.alive
                                  ? 'text-rose-300 font-semibold truncate'
                                  : 'text-slate-400 truncate'
                              }
                            >
                              {bossStatus.alive
                                ? `👑 บอส ${bossStatus.bossName} เกิดแล้ว`
                                : `⏳ บอส ${bossStatus.bossName}`}
                            </span>
                            <span className="font-mono-num text-amber-300 shrink-0">
                              {bossStatus.alive ? `+${bossStatus.bonusPct}% รางวัล` : bossCountdownStr}
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })()
        )}
      </div>

      {/* ==================== 5-SECOND DUNGEON START COUNTDOWN (NON-BLOCKING) ==================== */}
      {dungeonState && dungeonState.active && dungeonState.phase === 'countdown' && !deathBy && (
        <div className="fixed inset-x-0 top-[26%] z-[22] flex flex-col items-center justify-center pointer-events-none select-none px-4">
          <div className="px-6 py-4 rounded-2xl border border-rose-500/70 bg-[#120710]/94 shadow-[0_0_40px_rgba(244,63,94,0.35)] text-center">
            <div className="text-[11px] font-display font-bold tracking-[0.2em] uppercase text-rose-300">
              🔴 {dungeonState.name}
            </div>
            <div className="mt-1 font-mono-num text-6xl sm:text-7xl font-black text-amber-300 drop-shadow-[0_4px_18px_rgba(251,191,36,0.55)] leading-none">
              {Math.max(1, Math.min(5, dungeonState.timeRemainingSec))}
            </div>
            <div className="mt-1.5 text-xs sm:text-sm font-bold text-slate-100">
              ⚔️ เตรียมพร้อม! ศัตรูเวฟที่ 1/{dungeonState.totalWaves} กำลังเริ่มในไม่กี่วินาที...
            </div>
          </div>
        </div>
      )}

      {/* ==================== 1v1 PVP DUEL TOP VS HUD & COUNTDOWN ==================== */}
      {duelState && duelState.phase !== 'ended' && (() => {
        const isP1 = duelState.p1.uid === uid;
        const meSide = isP1 ? duelState.p1 : duelState.p2;
        const foeSide = isP1 ? duelState.p2 : duelState.p1;
        const meHpPct = Math.max(0, Math.min(100, (meSide.hp / Math.max(1, meSide.maxHp)) * 100));
        const foeHpPct = Math.max(0, Math.min(100, (foeSide.hp / Math.max(1, foeSide.maxHp)) * 100));
        const clockOffset = duelState.serverNow ? Date.now() - duelState.serverNow : 0;
        const adjNow = nowTick - clockOffset;
        const cdSec = Math.max(1, Math.ceil((duelState.countdownEndsAt - adjNow) / 1000));
        const remSec = Math.max(0, Math.ceil((duelState.endsAt - adjNow) / 1000));
        const remStr = `${String(Math.floor(remSec / 60)).padStart(2, '0')}:${String(remSec % 60).padStart(2, '0')}`;
        return (
          <>
            <div
              data-ui-block="true"
              className="fixed top-11 sm:top-[52px] left-1/2 -translate-x-1/2 z-[24] w-[min(94vw,520px)] pointer-events-auto"
            >
              <div className="rounded-xl border-2 border-rose-500/70 bg-[#140a14]/94 px-3 py-2 shadow-2xl">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                      <span className="text-emerald-300 truncate">{meSide.name}</span>
                      <span className="font-mono-num text-slate-300 shrink-0">Lv.{meSide.lv}</span>
                    </div>
                    <div className="mt-1 relative h-2.5 rounded bg-slate-950 overflow-hidden border border-slate-700">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-150"
                        style={{ width: `${meHpPct}%` }}
                      />
                    </div>
                    <div className="text-[9px] font-mono-num text-slate-300 mt-0.5">
                      {Math.ceil(meSide.hp).toLocaleString()} / {meSide.maxHp.toLocaleString()}
                    </div>
                  </div>

                  <div className="text-center px-1.5">
                    <div className="text-[9px] font-display font-extrabold tracking-widest text-rose-300 uppercase">
                      {duelState.phase === 'countdown' ? 'READY' : 'PVP 1v1'}
                    </div>
                    <div
                      className={`font-mono-num text-base sm:text-lg font-black leading-none mt-0.5 ${
                        duelState.phase === 'countdown'
                          ? 'text-amber-300'
                          : remSec <= 20
                          ? 'text-rose-400'
                          : 'text-white'
                      }`}
                    >
                      {duelState.phase === 'countdown' ? `00:0${Math.min(5, cdSec)}` : remStr}
                    </div>
                    <button
                      type="button"
                      onClick={() => worldSocket.sendDuelForfeit(duelState.id)}
                      className="mt-1 px-2 py-0.5 rounded border border-rose-500/50 bg-rose-950/75 hover:bg-rose-900 text-[9px] font-bold text-rose-100 cursor-pointer"
                    >
                      🏳️ ยอมแพ้
                    </button>
                  </div>

                  <div className="min-w-0 text-right">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                      <span className="font-mono-num text-slate-300 shrink-0">Lv.{foeSide.lv}</span>
                      <span className="text-rose-300 truncate">{foeSide.name}</span>
                    </div>
                    <div className="mt-1 relative h-2.5 rounded bg-slate-950 overflow-hidden border border-slate-700">
                      <div
                        className="h-full bg-gradient-to-l from-rose-600 to-orange-400 transition-all duration-150 ml-auto"
                        style={{ width: `${foeHpPct}%` }}
                      />
                    </div>
                    <div className="text-[9px] font-mono-num text-slate-300 mt-0.5">
                      {Math.ceil(foeSide.hp).toLocaleString()} / {foeSide.maxHp.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {duelState.phase === 'countdown' && (
              <div className="fixed inset-x-0 top-[26%] z-[25] flex flex-col items-center justify-center pointer-events-none select-none px-4">
                <div className="px-7 py-4 rounded-2xl border border-rose-400/75 bg-[#140712]/94 shadow-[0_0_45px_rgba(244,63,94,0.45)] text-center">
                  <div className="text-xs font-display font-bold uppercase tracking-[0.22em] text-rose-300">
                    ⚔️ ประลอง PVP 1-1 · 3:00 นาที
                  </div>
                  <div className="mt-1 font-mono-num text-6xl sm:text-7xl font-black text-amber-300 drop-shadow-[0_4px_18px_rgba(251,191,36,0.65)] leading-none">
                    {Math.min(5, cdSec)}
                  </div>
                  <div className="mt-1.5 text-xs font-bold text-slate-100">
                    {meSide.name} VS {foeSide.name}
                  </div>
                </div>
              </div>
            )}
          </>
        );
      })()}

      {duelState && duelState.phase === 'ended' && (() => {
        const isDraw = !duelState.winnerUid;
        const iWon = duelState.winnerUid === uid;
        return (
          <div className="fixed inset-x-0 top-[22%] z-[26] flex justify-center px-4 pointer-events-none">
            <div
              data-ui-block="true"
              className={`pointer-events-auto max-w-sm w-full rounded-2xl border-2 px-5 py-4 text-center shadow-2xl animate-panel-in ${
                isDraw
                  ? 'border-amber-400/70 bg-[#12131f]/95'
                  : iWon
                  ? 'border-emerald-400/80 bg-[#0b1915]/95'
                  : 'border-rose-500/75 bg-[#1a0b12]/95'
              }`}
            >
              <div className="text-3xl">{isDraw ? '🤝' : iWon ? '🏆' : '⚔️'}</div>
              <div
                className={`mt-1 font-display text-xl font-extrabold ${
                  isDraw ? 'text-amber-300' : iWon ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {isDraw ? 'เสมอกัน!' : iWon ? 'คุณชนะการประลอง!' : 'พ่ายแพ้ในการประลอง'}
              </div>
              <div className="mt-1 text-xs text-slate-200">{duelState.reason || 'จบการประลอง 1-1'}</div>
              <button
                type="button"
                onClick={() => setDuelState(null)}
                className="mt-3 px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </div>
        );
      })()}

      {/* ==================== TOP-CENTER TARGET HP & TOAST ==================== */}
      {targetInfo && (
        <div className="hud-target-bar fixed top-[208px] sm:top-[48px] left-1/2 -translate-x-1/2 z-20 pointer-events-none w-[224px] sm:w-[288px] transition-all duration-150">
          <div
            className={`hud-glass rounded-xl px-3 py-1.5 shadow-xl ${
              targetInfo.locked ? 'border-sky-400/70' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 text-[11px] mb-1">
              <span
                className={`font-bold truncate ${
                  targetInfo.isBoss
                    ? 'text-rose-300'
                    : targetInfo.isPvp
                    ? 'text-pink-300'
                    : targetInfo.isElite
                    ? 'text-amber-300'
                    : 'text-slate-100'
                }`}
              >
                {targetInfo.locked ? '🎯 ' : ''}
                {targetInfo.isBoss ? '💀 ' : targetInfo.isPvp ? '⚔️ ' : ''}
                {targetInfo.name}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {targetInfo.locked && (
                  <button
                    type="button"
                    data-ui-block="true"
                    onClick={() => engineRef.current?.clearTarget()}
                    title="ปลดล็อกเป้าหมาย"
                    className="pointer-events-auto rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 px-1.5 py-0.5 text-[9px] font-bold text-sky-200 leading-none"
                  >
                    ล็อกเป้า ✕
                  </button>
                )}
                <span className="font-mono-num text-[10px] text-slate-300">
                  Lv.{targetInfo.lv}
                </span>
              </div>
            </div>
            <div className="relative h-2 rounded bg-slate-950/85 overflow-hidden border border-slate-700/70">
              <div
                className={`h-full transition-all duration-150 ${
                  targetInfo.isBoss
                    ? 'bg-gradient-to-r from-rose-600 to-amber-500'
                    : 'bg-gradient-to-r from-rose-500 to-orange-400'
                }`}
                style={{
                  width: `${Math.max(0, Math.min(100, (targetInfo.hp / targetInfo.maxHp) * 100))}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`hud-toast-bar fixed ${
            targetInfo ? 'top-[266px] sm:top-[108px]' : 'top-[208px] sm:top-[48px]'
          } left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-1.5 rounded-lg border border-amber-400/50 bg-[#090d1a]/88 text-xs font-bold text-amber-200 shadow-2xl max-w-[90vw] truncate`}
        >
          {toast}
        </div>
      )}

      {/* ==================== TOP-RIGHT MINIMAP & MENU DRAWER ==================== */}
      <div
        data-ui-block="true"
        className="hud-minimap-dock fixed top-10 sm:top-3 right-2 sm:right-3 z-20 flex flex-col items-end gap-1.5 pointer-events-auto"
      >
        <div className="flex items-start gap-1.5">
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => engineRef.current?.adjZoom(-2)}
              className="hud-glass w-6 h-6 sm:w-7 sm:h-7 rounded-md text-xs text-slate-200 font-bold hover:border-amber-400 active:scale-95 transition cursor-pointer"
              title="ซูมเข้า"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.adjZoom(2)}
              className="hud-glass w-6 h-6 sm:w-7 sm:h-7 rounded-md text-xs text-slate-200 font-bold hover:border-amber-400 active:scale-95 transition cursor-pointer"
              title="ซูมออก"
            >
              -
            </button>
          </div>

          <button
            type="button"
            onClick={() => openModal('map')}
            className="rounded-full p-0 border-2 border-slate-600/70 hover:border-amber-400 bg-[#090d1a]/65 shadow-xl transition cursor-pointer overflow-hidden"
            title={`กดเพื่อเปิดแผนที่โลก (เมืองเริ่มต้น + ${huntingZoneCount} ดินแดน)`}
          >
            <canvas
              ref={minimapRef}
              width={100}
              height={100}
              className="hud-minimap-canvas w-[74px] h-[74px] sm:w-[96px] sm:h-[96px] block opacity-90"
            />
          </button>
        </div>

        {/* Compact Menu Toggle */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="hud-glass relative px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold text-slate-100 hover:border-amber-400 active:scale-95 transition cursor-pointer shadow-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>{menuOpen ? '✕ ปิด' : '☰ เมนู'}</span>
            {pendingPoints > 0 && !menuOpen && (
              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-mono-num text-[10px] leading-none font-extrabold">
                +{pendingPoints}
              </span>
            )}
          </button>
        </div>

        {/* Menu Drawer */}
        <div
          className={`hud-glass w-[228px] max-h-[calc(100vh-145px)] sm:max-h-[calc(100vh-210px)] overflow-y-auto rounded-xl p-2 grid grid-cols-2 gap-1.5 shadow-2xl origin-top-right transition-all duration-150 ${
            menuOpen
              ? 'opacity-100 scale-100 pointer-events-auto'
              : 'opacity-0 scale-95 pointer-events-none hidden'
          }`}
        >
          <button
            type="button"
            onClick={() => openModal('status')}
            className="px-2.5 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-[11px] font-semibold text-left text-slate-100 cursor-pointer flex items-center justify-between"
          >
            <span>📊 สถานะ</span>
            {P.statPts > 0 && (
              <span className="font-mono-num text-[10px] text-amber-300 font-bold">+{P.statPts}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => openModal('equipment')}
            className="px-2.5 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-[11px] font-semibold text-left text-slate-100 cursor-pointer flex items-center justify-between"
          >
            <span>🛡️ อุปกรณ์</span>
            <span className="font-mono-num text-[10px] text-cyan-300 font-bold">
              +{derived.gb.totalPlus}
            </span>
          </button>
          <button
            type="button"
            onClick={() => openModal('skills')}
            className="px-2.5 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-[11px] font-semibold text-left text-slate-100 cursor-pointer flex items-center justify-between"
          >
            <span>📖 {classSkills.length} สกิล</span>
            {P.sp > 0 && (
              <span className="font-mono-num text-[10px] text-emerald-300 font-bold">+{P.sp}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => openModal('pet')}
            className="px-2.5 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-[11px] font-semibold text-left text-slate-100 cursor-pointer flex items-center justify-between"
          >
            <span>🐉 สัตว์เลี้ยง</span>
            <span className="font-mono-num text-[10px] text-purple-300 font-bold">
              {P.pet?.acquired ? `Lv.${P.pet.lv}` : 'Lv.10+'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => openModal('fashion')}
            className="px-2.5 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-[11px] font-semibold text-left text-slate-100 cursor-pointer"
          >
            <span>👘 แฟชั่น</span>
          </button>
          <button
            type="button"
            onClick={() => openModal('map')}
            className="px-2.5 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-[11px] font-semibold text-left text-slate-100 cursor-pointer"
          >
            🗺️ แผนที่โลก
          </button>
          <button
            type="button"
            onClick={() => openModal('auto')}
            className="px-2.5 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-[11px] font-semibold text-left text-slate-100 cursor-pointer"
          >
            ⚙️ ออโต้
          </button>
          <button
            type="button"
            onClick={() => openModal('leaderboard')}
            className="px-2.5 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-[11px] font-semibold text-left text-slate-100 cursor-pointer"
          >
            🏆 อันดับ
          </button>
          <button
            type="button"
            onClick={() => openModal('server')}
            className="px-2.5 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-[11px] font-semibold text-left text-slate-100 cursor-pointer"
          >
            🌐 ย้ายเซิร์ฟ
          </button>
          <button
            type="button"
            onClick={() => openModal('settings')}
            className="col-span-2 px-2.5 py-2 rounded-lg bg-indigo-950/70 border border-indigo-400/50 text-[11px] font-bold text-indigo-100 hover:bg-indigo-900/70 cursor-pointer flex items-center justify-between"
          >
            <span>⚙️ ตั้งค่าเกม & เสียง</span>
            <span className="font-mono-num text-[10px] text-cyan-300">
              SFX {sfxVol}% · BGM {bgmVol}%
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !soundOn;
              setSoundOn(next);
              engineRef.current?.setAudioSettings({ sfxEnabled: next });
            }}
            className="col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 hover:text-white cursor-pointer"
          >
            {soundOn ? '🔊 เสียงเอฟเฟค: เปิด' : '🔇 เสียงเอฟเฟค: ปิด'}
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !envFxOn;
              setEnvFxOn(next);
              engineRef.current?.setEnvFxEnabled(next);
              showToast(next ? '🌦️ เปิดเอฟเฟคสภาพอากาศในแผนที่แล้ว' : '☁️ ปิดเอฟเฟคสภาพอากาศในแผนที่แล้ว');
            }}
            className="col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 hover:text-white cursor-pointer"
          >
            {envFxOn ? '🌦️ เอฟเฟคสภาพอากาศ: เปิด' : '☁️ เอฟเฟคสภาพอากาศ: ปิด'}
          </button>
          {isFullscreenSupported() && (
            <button
              type="button"
              onClick={() => toggleGameFullscreen()}
              className="col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 hover:text-white cursor-pointer"
            >
              {isFullscreen ? '🗗 ออกจากโหมดเต็มจอ' : '🖥️ เล่นแบบเต็มจอ'}
            </button>
          )}
        </div>
      </div>

      {/* ==================== BOTTOM-LEFT DESKTOP CONTROL HINT ==================== */}
      <div className="fixed bottom-3 left-3 z-10 hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-800/60 bg-[#090d1a]/55 text-[11px] text-slate-300 pointer-events-none">
        <span>WASD เดิน</span>
        <span>·</span>
        <span>Space โจมตี</span>
        <span>·</span>
        <span>F คุย NPC</span>
        <span>·</span>
        <span>1–8 สกิล</span>
        <span>·</span>
        <span>Shift พุ่งหลบ</span>
      </div>

      {/* ==================== NEARBY TOWN NPC INTERACT PROMPT ==================== */}
      {nearbyNpc && !modal && !deathBy && (
        <div
          data-ui-block="true"
          className="hud-npc-prompt fixed bottom-[154px] sm:bottom-[130px] left-1/2 -translate-x-1/2 z-20 pointer-events-auto animate-panel-in"
        >
          <button
            type="button"
            onClick={() => {
              setShopTab('items');
              openModal(
                nearbyNpc.kind === 'upgrade'
                  ? 'npc_upgrade'
                  : nearbyNpc.kind === 'mentor'
                  ? 'npc_mentor'
                  : 'npc_shop'
              );
            }}
            className="rounded-xl border-2 border-amber-400/85 bg-[#0f1629]/95 px-4 py-2 shadow-[0_8px_28px_rgba(245,158,11,0.3)] flex items-center gap-2.5 hover:border-amber-300 active:scale-95 transition cursor-pointer"
          >
            <span className="text-lg">
              {nearbyNpc.kind === 'upgrade' ? '🔨' : nearbyNpc.kind === 'mentor' ? '🐉' : '🛍️'}
            </span>
            <div className="text-left">
              <div className="text-xs sm:text-sm font-bold text-amber-200 leading-tight">
                💬 พูดคุยกับ {nearbyNpc.name}
              </div>
              <div className="text-[10px] text-slate-300 leading-tight">
                {nearbyNpc.title} · กด [F] หรือแตะที่นี่
              </div>
            </div>
          </button>
        </div>
      )}

      {/* ==================== BOTTOM-CENTER SINGLE-ROW 8-SLOT SKILL BAR & ACTIVE BUFFS ==================== */}
      <div
        data-ui-block="true"
        className="hud-skill-dock fixed bottom-2 sm:bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[calc(100vw-8px)] pointer-events-none"
      >
        {/* Above Skill Bar Row: Active Buffs + Combo Left | Evade Button Right */}
        <div className="w-full flex items-end justify-between gap-2 px-0.5">
          <div className="pointer-events-none flex items-center gap-1.5 flex-wrap max-w-[calc(100%-70px)]">
            {activeBuffs.map((ab) => {
              const bSk = classSkills.find((s) => s.id === ab.skillId);
              if (!bSk) return null;
              const pct = Math.max(0, Math.min(100, (ab.remainingSec / Math.max(0.1, ab.totalSec)) * 100));
              return (
                <div
                  key={ab.skillId}
                  className="relative overflow-hidden flex items-center gap-1.5 px-2 py-1 rounded-lg border border-emerald-400/65 bg-[#08151d]/95 shadow-[0_6px_18px_rgba(16,185,129,0.28)]"
                  title={`${bSk.n} · เหลือ ${Math.ceil(ab.remainingSec)} วินาที`}
                >
                  <SkillIcon skill={bSk} classId={P.classId} size={18} />
                  <div className="flex flex-col leading-none">
                    <span className="hidden sm:inline text-[9px] font-bold text-emerald-200 max-w-[82px] truncate">
                      {bSk.n}
                    </span>
                    <span className="font-mono-num text-[10px] font-extrabold text-emerald-300">
                      {Math.ceil(ab.remainingSec)}วิ
                    </span>
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-slate-800/80">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-400 to-cyan-300 transition-all duration-150"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {combo > 0 && (
              <div className="px-3 py-1 rounded-lg bg-gradient-to-r from-[#1a102b]/95 to-[#0d1426]/95 border border-amber-400/60 font-display text-[11px] font-bold text-amber-300 tracking-wider shadow-lg">
                COMBO x{combo}
              </div>
            )}
          </div>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              engineRef.current?.useEvade();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                engineRef.current?.useEvade();
              }
            }}
            className="hud-evade-btn pointer-events-auto relative w-[52px] h-[52px] sm:w-[62px] sm:h-[62px] rounded-2xl border-2 border-cyan-300/45 bg-gradient-to-b from-[#112238]/92 to-[#07111e]/95 hover:border-cyan-200/80 text-slate-100 overflow-hidden active:scale-95 transition cursor-pointer flex items-center justify-center touch-none shrink-0 shadow-[0_10px_24px_rgba(0,0,0,0.45)]"
            aria-label="พุ่งหลบ"
            title="พุ่งหลบ (Shift)"
          >
            <svg
              viewBox="0 0 36 36"
              fill="none"
              aria-hidden="true"
              className="w-7 h-7 sm:w-8 sm:h-8 text-cyan-100"
            >
              <g stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="23.5" cy="9.5" r="2.8" />
                <path d="M19.5 14 L15 21 L9.5 23.5" />
                <path d="M18.5 15 L25 14.5 L29.5 17" />
                <path d="M15 21 L22 25 L26 30" />
                <path d="M17.5 16.5 L12.5 15" />
                <path d="M4 13 H10 M3 18 H9 M5 23 H8" strokeWidth="1.8" opacity="0.85" />
              </g>
            </svg>
            <div
              id="sk-cd-evade"
              className="absolute bottom-0 left-0 right-0 bg-black/55 pointer-events-none"
              style={{ height: '0%' }}
            />
            <span
              id="sk-cd-txt-evade"
              className="absolute inset-0 z-[1] flex items-center justify-center font-mono-num text-[11px] sm:text-xs font-extrabold text-slate-100 leading-none pointer-events-none"
            />
          </button>
        </div>

        <div className="hud-skill-shell pointer-events-auto relative overflow-hidden rounded-2xl border border-amber-400/35 bg-gradient-to-b from-[#131c33]/96 via-[#0b1121]/96 to-[#060912]/98 px-1.5 py-1.5 sm:px-2.5 sm:py-2 shadow-[0_16px_38px_rgba(0,0,0,0.72)] flex flex-col lg:flex-row items-center gap-1.5 lg:gap-2.5">
          <div className="pointer-events-none absolute inset-x-4 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-300/75 to-transparent" />
          {/* 5-Page Horizontal Slideable Combat Skill Bar (8 slots/page · Drag/Swipe Left or Arrows) */}
          <div className="flex flex-col items-center gap-1">
            {/* Compact 5-Page Slide Controller */}
            <div className="w-full flex items-center justify-between gap-1.5 px-0.5">
              <button
                type="button"
                onClick={() => setActiveSkillPage((p) => (p - 1 + SKILL_BAR_PAGES) % SKILL_BAR_PAGES)}
                className="h-4.5 px-1.5 rounded bg-slate-900/90 border border-slate-700/80 hover:border-amber-400/70 text-[10px] font-bold text-slate-300 hover:text-amber-200 cursor-pointer transition leading-none"
                title="หน้าสกิลก่อนหน้า (ปัดขวา)"
              >
                ◀
              </button>
              <div className="flex items-center gap-1">
                {Array.from({ length: SKILL_BAR_PAGES }).map((_, pIdx) => {
                  const isActivePage = activeSkillPage === pIdx;
                  const pageCount = P.bar
                    .slice(pIdx * SKILL_BAR_SIZE, (pIdx + 1) * SKILL_BAR_SIZE)
                    .filter(Boolean).length;
                  return (
                    <button
                      key={pIdx}
                      type="button"
                      onClick={() => setActiveSkillPage(pIdx)}
                      title={`หน้า ${pIdx + 1}/5 (มีสกิล ${pageCount}/8 ช่อง)`}
                      className={`h-4.5 min-w-[24px] px-1.5 rounded font-mono-num text-[9px] font-extrabold transition cursor-pointer flex items-center justify-center gap-0.5 leading-none ${
                        isActivePage
                          ? 'bg-amber-400 text-slate-950 shadow-[0_0_8px_rgba(251,191,36,0.45)]'
                          : pageCount > 0
                          ? 'bg-slate-800/95 border border-slate-600/80 text-slate-200 hover:border-amber-400/60'
                          : 'bg-slate-900/75 border border-slate-800 text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      <span>{pIdx + 1}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setActiveSkillPage((p) => (p + 1) % SKILL_BAR_PAGES)}
                className="h-4.5 px-1.5 rounded bg-slate-900/90 border border-slate-700/80 hover:border-amber-400/70 text-[10px] font-bold text-slate-300 hover:text-amber-200 cursor-pointer transition leading-none"
                title="หน้าสกิลถัดไป (ปัดซ้าย)"
              >
                ▶
              </button>
            </div>

            {/* Slideable Viewport (332px mobile / 394px desktop) */}
            <div
              className="hud-skill-viewport w-[332px] sm:w-[394px] overflow-hidden touch-pan-y select-none"
              onWheel={(e) => {
                if (Math.abs(e.deltaX) > 16) {
                  if (e.deltaX > 0) setActiveSkillPage((p) => Math.min(SKILL_BAR_PAGES - 1, p + 1));
                  else setActiveSkillPage((p) => Math.max(0, p - 1));
                }
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                barSwipeRef.current = { startX: e.clientX, startY: e.clientY, swiped: false };
                suppressSlotClickRef.current = false;
              }}
              onPointerMove={(e) => {
                const st = barSwipeRef.current;
                if (!st || st.swiped) return;
                const dx = e.clientX - st.startX;
                const dy = e.clientY - st.startY;
                if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.15) {
                  st.swiped = true;
                  suppressSlotClickRef.current = true;
                }
              }}
              onPointerUp={(e) => {
                const st = barSwipeRef.current;
                barSwipeRef.current = null;
                if (!st) return;
                const dx = e.clientX - st.startX;
                if (st.swiped || Math.abs(dx) >= 26) {
                  suppressSlotClickRef.current = true;
                  if (dx < 0) setActiveSkillPage((p) => Math.min(SKILL_BAR_PAGES - 1, p + 1));
                  else setActiveSkillPage((p) => Math.max(0, p - 1));
                  window.setTimeout(() => {
                    suppressSlotClickRef.current = false;
                  }, 80);
                }
              }}
              onPointerCancel={() => {
                barSwipeRef.current = null;
                suppressSlotClickRef.current = false;
              }}
            >
              <div
                className="flex transition-transform duration-200 ease-out"
                style={{ transform: `translateX(-${activeSkillPage * 100}%)` }}
              >
                {Array.from({ length: SKILL_BAR_PAGES }).map((_, pIdx) => (
                  <div key={pIdx} className="w-full shrink-0 grid grid-cols-8 gap-1 sm:gap-1.5">
                    {Array.from({ length: SKILL_BAR_SIZE }).map((__, localIdx) => {
                      const globalIdx = pIdx * SKILL_BAR_SIZE + localIdx;
                      const slotNum = globalIdx + 1;
                      const skillId = P.bar[globalIdx];
                      const sk = skillId ? classSkills.find((s) => s.id === skillId) : undefined;
                      const unlocked = sk && (P.sk[sk.id] || 0) > 0;
                      const autoCastEnabled = safeAutoMask[globalIdx] === '1';
                      const hotkey = slotHotkeyLabel(localIdx);
                      const activeBuffItem = sk ? activeBuffs.find((b) => b.skillId === sk.id) : undefined;
                      return (
                        <button
                          key={slotNum}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (suppressSlotClickRef.current) return;
                            engineRef.current?.useSkillSlot(slotNum);
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const arr = safeAutoMask.split('');
                            arr[globalIdx] = autoCastEnabled ? '0' : '1';
                            handleAutoConfigChange({ mask: arr.join('') });
                          }}
                          title={
                            sk
                              ? `${sk.n} (${slotPageLabel(globalIdx)} · ปุ่ม ${hotkey} · ออโต้: ${autoCastEnabled ? 'เปิด' : 'ปิด'} · คลิกขวาเพื่อสลับ)${
                                  activeBuffItem ? ` · บัพเหลือ ${Math.ceil(activeBuffItem.remainingSec)} วิ` : ''
                                }`
                              : `${slotPageLabel(globalIdx)} (ปุ่ม ${hotkey})`
                          }
                          className={`hud-skill-slot relative w-[38px] h-[38px] sm:w-11 sm:h-11 rounded-xl border-2 flex items-center justify-center overflow-hidden active:scale-95 transition cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] ${
                            activeBuffItem
                              ? 'border-emerald-400 bg-gradient-to-b from-[#0e2d2c] to-[#08151d] shadow-[0_0_14px_rgba(52,211,153,0.45)]'
                              : unlocked
                              ? 'border-amber-400/45 bg-gradient-to-b from-[#17233f] to-[#0a1020] hover:border-amber-300'
                              : 'border-slate-700/80 bg-[#080c16]/90 opacity-60'
                          }`}
                        >
                          {sk ? (
                            <SkillIcon skill={sk} classId={P.classId} size={23} />
                          ) : (
                            <span className="text-xs text-slate-600">+</span>
                          )}
                          <span className="absolute top-0.5 left-1 text-[8px] font-mono-num font-bold text-slate-200/95 leading-none drop-shadow pointer-events-none">
                            {hotkey}
                          </span>
                          {activeBuffItem && (
                            <span className="absolute top-0.5 right-0.5 px-1 rounded bg-emerald-500/95 text-slate-950 font-mono-num text-[7px] font-black leading-tight pointer-events-none">
                              {Math.ceil(activeBuffItem.remainingSec)}s
                            </span>
                          )}
                          {sk && (
                            <span
                              className={`absolute bottom-0.5 right-0.5 px-1 rounded text-[7px] font-mono-num font-extrabold leading-tight pointer-events-none ${
                                autoCastEnabled
                                  ? 'bg-emerald-500/85 text-slate-950'
                                  : 'bg-slate-800/90 text-slate-400'
                              }`}
                            >
                              A
                            </span>
                          )}
                          <div
                            id={`sk-cd-${slotNum}`}
                            className="absolute bottom-0 left-0 right-0 bg-black/70 pointer-events-none"
                            style={{ height: '0%' }}
                          />
                          <span
                            id={`sk-cd-txt-${slotNum}`}
                            className="relative z-[1] font-mono-num text-[10px] font-extrabold text-amber-200 drop-shadow pointer-events-none"
                          />
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Flanking Compact Tactical Combat Actions */}
          <div className="hud-combat-dock flex items-center gap-1.5 border-t lg:border-t-0 lg:border-l border-slate-700/60 pt-1.5 lg:pt-0 lg:pl-2.5 w-full lg:w-auto justify-center">
            <div className="hud-combat-stack flex lg:flex-col gap-1 items-center lg:items-stretch">
              <div className="flex items-center gap-1">
                <div className="flex items-center rounded-lg border border-rose-500/50 bg-[#1a0d16]/92 overflow-hidden">
                  <button
                    type="button"
                    {...fastTapProps(() => engineRef.current?.drinkPotion(false, selectedPotTier))}
                    className="relative overflow-hidden h-8 px-2 text-[10px] sm:text-[11px] font-bold text-rose-100 hover:bg-rose-950/60 active:scale-95 transition cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 touch-none"
                    title={`ดื่ม${selectedPotDef.name} (R · +${selectedPotDef.heal.toLocaleString()} HP · CD ${POTION_COOLDOWN_SEC} วิ)`}
                  >
                    <span>🧪</span>
                    <span className="text-[9px] text-rose-300">{selectedPotDef.shortName}</span>
                    <span className="font-mono-num">{selectedPotCount}</span>
                    <div
                      id="pot-cd"
                      className="absolute bottom-0 left-0 right-0 bg-black/70 pointer-events-none"
                      style={{ height: '0%' }}
                    />
                    <span
                      id="pot-cd-txt"
                      className="relative z-[1] font-mono-num text-[10px] font-extrabold text-amber-200 pointer-events-none"
                    />
                  </button>
                  <div className="flex border-l border-rose-500/35">
                    {POTION_TIERS.map((pt) => {
                      const cnt = potTiers[pt.key] || 0;
                      const active = selectedPotTier === pt.tier;
                      return (
                        <button
                          key={pt.tier}
                          type="button"
                          onClick={() => engineRef.current?.selectPotionTier(pt.tier)}
                          className={`h-8 px-1 text-[9px] font-mono-num font-bold transition cursor-pointer ${
                            active
                              ? 'bg-rose-500/45 text-white'
                              : cnt > 0
                              ? 'text-rose-200/80 hover:bg-rose-950/60'
                              : 'text-slate-500 hover:bg-slate-900/50'
                          }`}
                          title={`${pt.name} (+${pt.heal.toLocaleString()} HP) · คงเหลือ ${cnt} ขวด`}
                        >
                          {pt.tier}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {(() => {
                  const pvpHere = serverId === 'SL-2' || Boolean(curMap.isArena) || duelState?.phase === 'active';
                  return (
                    <button
                      type="button"
                      {...fastTapProps(() => engineRef.current?.cycleTarget())}
                      className={`h-8 px-2 rounded-lg border text-[10px] sm:text-[11px] font-bold active:scale-95 transition cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 touch-none ${
                        pvpHere
                          ? 'border-rose-500/60 bg-rose-950/80 text-rose-200 hover:border-rose-400'
                          : 'border-cyan-500/55 bg-cyan-950/75 text-cyan-200 hover:border-cyan-400'
                      }`}
                      title={
                        pvpHere
                          ? 'สลับล็อกเป้าหมายมอนสเตอร์ / ผู้เล่น PvP รอบตัว'
                          : 'สลับล็อกเป้าหมายมอนสเตอร์รอบตัว'
                      }
                    >
                      <span>{pvpHere ? '🎯/⚔️ เล็ง' : '🎯 เล็ง'}</span>
                    </button>
                  );
                })()}
              </div>

              <div className="flex items-center gap-1 justify-end">
                <div className="flex items-center rounded-lg border border-slate-600/75 bg-[#090d1a]/92 overflow-hidden flex-1">
                  <button
                    type="button"
                    {...fastTapProps(() => engineRef.current?.toggleAuto())}
                    className={`flex-1 h-8 px-2.5 text-[10px] sm:text-[11px] font-bold cursor-pointer transition active:scale-95 whitespace-nowrap shrink-0 touch-none ${
                      autoOn
                        ? 'bg-emerald-500/35 text-emerald-200'
                        : 'text-slate-200 hover:bg-slate-800/75'
                    }`}
                    title="เปิด/ปิดระบบต่อสู้อัตโนมัติ (T)"
                  >
                    🤖 {autoOn ? 'ON' : 'ออโต้'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openModal('auto')}
                    className="h-8 px-2 border-l border-slate-700/75 text-[11px] text-slate-300 hover:text-amber-300 hover:bg-slate-800/75 cursor-pointer shrink-0"
                    title="ตั้งค่าสกิลออโต้ 8 ช่อง"
                  >
                    ⚙️
                  </button>
                </div>
              </div>
            </div>

            {/* Primary Attack Button spanning full dock height */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                engineRef.current?.useSkillSlot(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  engineRef.current?.useSkillSlot(0);
                }
              }}
              className="hud-attack-btn relative h-9 lg:h-[68px] px-3 lg:px-3.5 rounded-xl border-2 border-amber-400/85 bg-gradient-to-br from-amber-500/35 to-rose-600/35 text-base lg:text-xl shadow-lg hover:brightness-110 active:scale-95 transition cursor-pointer overflow-hidden flex lg:flex-col items-center justify-center gap-1 lg:gap-0.5 touch-none shrink-0"
              title="โจมตีคอมโบ (Space)"
            >
              <span className="text-slate-100 flex items-center justify-center">
                <ClassIcon classId={P.classId} size={22} />
              </span>
              <span className="text-[10px] font-bold text-amber-200 leading-none">โจมตี</span>
              <div
                id="sk-cd-0"
                className="absolute bottom-0 left-0 right-0 bg-black/60 pointer-events-none"
                style={{ height: '0%' }}
              />
            </button>
          </div>
        </div>
      </div>

      {/* ==================== GAME MODALS ==================== */}
      {modal && (
        <div
          data-ui-block="true"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 sm:p-5"
        >
          <div
            className={`w-full ${
              modal === 'skills' ? 'max-w-5xl' : 'max-w-3xl'
            } max-h-[88vh] rounded-xl border border-slate-700/80 bg-[#0c111d]/96 shadow-2xl flex flex-col overflow-hidden animate-panel-in`}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#080c16]">
              <h3 className="font-display text-base sm:text-lg font-bold text-amber-300">
                {modal === 'status' && '📊 สถานะตัวละคร & แนะนำการอัพเกรด'}
                {modal === 'equipment' && '🛡️ อุปกรณ์ตัวละคร & ชุดแฟชั่นที่สวมใส่'}
                {modal === 'skills' && `📖 คัมภีร์ ${classSkills.length} สกิล (${clsDef.nameTh}) · เหลือ ${P.sp} SP`}
                {modal === 'pet' && '🐉 คู่หูมังกรตัวน้อย — สัตว์เลี้ยง & ออฟชั่นเสริม'}
                {modal === 'npc_upgrade' && '🔨 ช่างตีเหล็กวอลแคน — ตีบวกอุปกรณ์ (+1 ถึง +15)'}
                {modal === 'npc_shop' && '🛍️ แม่ค้าเอลาร่า — ร้านค้าไอเทม & ชุดแฟชั่น'}
                {modal === 'npc_mentor' && '🐉 มหาปราชญ์มังกรเซราฟิน — เควสสัตว์เลี้ยง & เลื่อนขั้นคลาส'}
                {modal === 'fashion' && '👘 ตู้เสื้อผ้าแฟชั่น (สวมใส่ชุดที่ครอบครอง)'}
                {modal === 'map' && `🗺️ แผนที่โลก (เมืองเริ่มต้น + ${huntingZoneCount} ดินแดน)`}
                {modal === 'auto' && '⚙️ ตั้งค่าระบบต่อสู้อัตโนมัติ'}
                {modal === 'leaderboard' && '🏆 อันดับท็อป 50 ผู้เล่น & ความมั่งคั่ง'}
                {modal === 'server' && '🌐 ย้ายเซิร์ฟเวอร์ / เปลี่ยนตัวละคร'}
                {modal === 'settings' && '⚙️ ตั้งค่าเกม & เสียงในเกม'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setModal(null);
                  setAssigningSkillId(null);
                }}
                className="px-3 py-1 rounded-md bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {/* 1. STATUS + RECOMMENDED ADVISOR */}
              {modal === 'status' && (
                <>
                  {/* Class Progression Tier Card (Class 1 / Class 2 / Class 3) */}
                  <div className="rounded-xl border border-amber-400/45 bg-gradient-to-br from-[#161224] via-[#0e1526] to-[#080c16] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          ⚔️ เส้นทางวิวัฒนาการอาชีพ · {derived.classTier.badgeTh}
                        </div>
                        <div className="font-display text-base sm:text-lg font-bold text-white mt-0.5">
                          {derived.classTier.titleTh}{' '}
                          <span className="text-xs font-normal text-slate-400">
                            ({derived.classTier.titleEn})
                          </span>
                        </div>
                      </div>
                      <span className="px-3 py-1 rounded-lg border border-emerald-400/50 bg-emerald-950/60 font-mono-num text-xs font-bold text-emerald-300">
                        All Stats +{derived.classTier.allStatBonus.toLocaleString()}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                      {([1, 2, 3] as const).map((tierNum) => {
                        const info = CLASS_TIERS[P.classId]?.[tierNum] || getClassTierInfo(P.classId, tierNum === 3 ? 80 : tierNum === 2 ? 30 : 1, tierNum);
                        const unlocked = derived.classTier.tier >= tierNum;
                        const active = derived.classTier.tier === tierNum;
                        const readyAtNpc = !unlocked && P.lv >= info.minLv && (tierNum === 2 || derived.classTier.tier === 2);
                        return (
                          <div
                            key={tierNum}
                            className={`rounded-lg border px-2.5 py-2 ${
                              active
                                ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                                : unlocked
                                ? 'border-emerald-500/40 bg-emerald-950/20 text-emerald-200'
                                : readyAtNpc
                                ? 'border-purple-400/70 bg-purple-950/30 text-purple-200'
                                : 'border-slate-800 bg-[#070a12] text-slate-400'
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold">
                              <span>{info.badgeTh} · Lv.{info.minLv}+</span>
                              <span className="font-mono-num">
                                {info.allStatBonus > 0 ? `+${info.allStatBonus} All` : 'เริ่มต้น'}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate">{info.titleTh}</div>
                            {readyAtNpc && (
                              <div className="text-[10px] text-purple-300 font-bold mt-0.5">
                                พร้อมเลื่อนขั้นที่ NPC หน้าปราสาท
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl border border-cyan-500/40 bg-cyan-950/25 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                          💡 คำแนะนำอัพเกรดสาย {clsDef.nameTh}
                        </div>
                        <p className="text-xs text-slate-200 mt-1 leading-relaxed">
                          {recommendation.statAdvice}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={P.statPts <= 0}
                        onClick={handleApplyRecommendedStats}
                        className="px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-bold text-xs disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        ✨ อัพสเตตัสแนะนำทั้งหมด ({P.statPts})
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-cyan-500/20 text-xs">
                      {recommendation.bestGearUpgrade && (
                        <button
                          type="button"
                          onClick={() => {
                            if (P.map === TOWN_MAP_INDEX) {
                              setModal(null);
                              showToast('🔨 เดินไปหา NPC ช่างตีเหล็กวอลแคน ในเมืองอันเดอร์กราว แล้วกด [F] เพื่อตีบวก');
                            } else {
                              engineRef.current?.goToMap(TOWN_MAP_INDEX);
                              setModal(null);
                            }
                          }}
                          className="text-left p-2.5 rounded-lg bg-[#080c16] border border-slate-700 hover:border-amber-400 cursor-pointer"
                        >
                          <div className="text-amber-300 font-bold">
                            🔨 อุปกรณ์แนะนำ: {recommendation.bestGearUpgrade.icon}{' '}
                            {recommendation.bestGearUpgrade.name} (+{recommendation.bestGearUpgrade.curLv})
                          </div>
                          <div className="text-slate-400 mt-0.5 font-mono-num">
                            ใช้ {recommendation.bestGearUpgrade.goldCost.toLocaleString()}G · 💎
                            {recommendation.bestGearUpgrade.stoneCost} ({recommendation.bestGearUpgrade.rate}%) ·{' '}
                            {P.map === TOWN_MAP_INDEX ? 'คุยกับช่างตีเหล็กในเมือง' : 'กดเพื่อวาร์ปกลับเมืองตีบวก'}
                          </div>
                        </button>
                      )}
                      {recommendation.nextSkill && (
                        <button
                          type="button"
                          onClick={() => setModal('skills')}
                          className="text-left p-2.5 rounded-lg bg-[#080c16] border border-slate-700 hover:border-emerald-400 cursor-pointer flex items-center gap-2.5"
                        >
                          <SkillIcon skill={recommendation.nextSkill} classId={P.classId} size={30} />
                          <div>
                            <div className="text-emerald-300 font-bold">
                              📖 สกิลแนะนำ: {recommendation.nextSkill.n}
                            </div>
                            <div className="text-slate-400 mt-0.5">
                              ปลดล็อก Lv.{recommendation.nextSkill.lv} · คลิกเพื่ออัพเกรด/ติดตั้ง
                            </div>
                          </div>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Base Stats Allocation */}
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-300">แต้มสเตตัสคงเหลือ</span>
                    <span className="font-mono-num font-bold text-amber-300 text-base">
                      {P.statPts} แต้ม
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(
                      [
                        {
                          key: 'str',
                          label: 'STR (พละกำลัง)',
                          desc: 'โจมตีพื้นฐาน +20 · Max HP +20 · ป้องกัน +20 · ดาเมจสกิล +0.05%',
                          baseVal: P.stats.str,
                          bonusVal: Math.max(0, derived.str - P.stats.str),
                        },
                        {
                          key: 'agi',
                          label: 'AGI (ความว่องไว)',
                          desc: 'โจมตี +10 · HP +10 · ป้องกัน +10 · หลบ +20 · แม่น +10 · สกิล +0.02%',
                          baseVal: P.stats.agi,
                          bonusVal: Math.max(0, derived.agi - P.stats.agi),
                        },
                        {
                          key: 'acc',
                          label: 'INT (เวทย์/ลดคูลดาวน์)',
                          desc: 'โจมตี +10 · HP +5 · ป้องกัน +5 · ลดคูลดาวน์ +0.01% (ไม่เกิน 100%) · สกิล +0.2%',
                          baseVal: P.stats.acc,
                          bonusVal: Math.max(0, derived.acc - P.stats.acc),
                        },
                      ] as const
                    ).map((s) => (
                      <div
                        key={s.key}
                        className="rounded-lg border border-slate-800 bg-[#080c16] p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-200">{s.label}</span>
                          {recommendation.primaryStat === s.key && (
                            <span className="text-[10px] font-bold text-amber-300">★ แนะนำหลัก</span>
                          )}
                        </div>
                        <div className="font-mono-num text-2xl font-bold text-white flex items-baseline">
                          <span>{s.baseVal}</span>
                          {s.bonusVal > 0 && (
                            <span className="text-emerald-400 text-base font-bold ml-1.5">
                              +{s.bonusVal.toLocaleString()}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">{s.desc}</div>
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            disabled={P.statPts < 1}
                            onClick={() => handleAddStat(s.key, 1)}
                            className="flex-1 py-1.5 rounded-md bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-xs font-bold disabled:opacity-35 cursor-pointer"
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            disabled={P.statPts < 1}
                            onClick={() => handleAddStat(s.key, 5)}
                            className="flex-1 py-1.5 rounded-md bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-xs font-bold disabled:opacity-35 cursor-pointer"
                          >
                            +5
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Derived Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    {[
                      ['ATK', derived.atk.toLocaleString()],
                      ['DEF', derived.def.toLocaleString()],
                      ['Max HP', derived.maxHp.toLocaleString()],
                      ['โบนัสดาเมจสกิล', `+${derived.skillDmgBonusPct}%`],
                      ['หลบ (Dodge)', derived.dodgePoints.toLocaleString()],
                      ['แม่น (Accuracy Pts)', derived.hitPoints.toLocaleString()],
                      ['Evade / Accuracy', `${derived.evaRate}% / ${derived.accuracy}%`],
                      ['Cooldown Red.', `${derived.cdrPct}% / 100%`],
                      ['Crit Rate / Dmg', `${derived.critRate}% / ${Math.round(derived.critDmg * 100)}%`],
                      ['เจาะเกราะ (Armor Pen)', `${derived.armorPenPct}%`],
                      ...(derived.lifestealPct > 0
                        ? ([['ดูดเลือด', `${derived.lifestealPct.toFixed(1)}%`]] as [string, string][])
                        : []),
                      ...(derived.moveSpeedPct > 0
                        ? ([['ความเร็วเดิน', `+${derived.moveSpeedPct.toFixed(1)}%`]] as [string, string][])
                        : []),
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-lg border border-slate-800 bg-[#080c16] p-2.5">
                        <div className="text-slate-400">{k}</div>
                        <div className="font-mono-num font-bold text-slate-100 text-sm">{v}</div>
                      </div>
                    ))}
                  </div>
                  {(derived.gb.allStatB > 0 || derived.classTier.allStatBonus > 0 || derived.passive.allStats > 0 || P.pet?.acquired) && (
                    <div className="space-y-1.5">
                      {derived.classTier.allStatBonus > 0 && (
                        <div className="rounded-lg border border-cyan-500/35 bg-cyan-950/20 px-3 py-2 text-xs text-cyan-200 flex items-center justify-between gap-2">
                          <span>⚔️ โบนัสเปลี่ยนคลาส ({derived.classTier.badgeTh})</span>
                          <span className="font-mono-num font-bold text-cyan-300">
                            STR / AGI / INT +{derived.classTier.allStatBonus.toLocaleString()}
                          </span>
                        </div>
                      )}
                      {derived.passive.allStats > 0 && (
                        <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-200 flex items-center justify-between gap-2">
                          <span>✨ โบนัสสกิลติดตัว (All Stats)</span>
                          <span className="font-mono-num font-bold text-emerald-300">
                            STR / AGI / INT +{derived.passive.allStats.toLocaleString()}
                          </span>
                        </div>
                      )}
                      {derived.gb.allStatB > 0 && (
                        <div className="rounded-lg border border-amber-500/35 bg-amber-950/20 px-3 py-2 text-xs text-amber-200 flex items-center justify-between gap-2">
                          <span>🛡️ โบนัสชุดอุปกรณ์ตีบวก (All Stats)</span>
                          <span className="font-mono-num font-bold text-amber-300">
                            STR / AGI / INT +{derived.gb.allStatB.toLocaleString()}
                          </span>
                        </div>
                      )}
                      {P.pet?.acquired && (
                        <div className="rounded-lg border border-purple-500/35 bg-purple-950/20 px-3 py-2 text-xs text-purple-200 flex flex-wrap items-center justify-between gap-2">
                          <span>🐉 โบนัสสัตว์เลี้ยงมังกร (Lv.{P.pet.lv})</span>
                          <span className="font-mono-num font-bold text-purple-200">
                            {(() => {
                              const parts: string[] = [];
                              if (derived.petBonus.atk > 0) parts.push(`ATK +${derived.petBonus.atk}`);
                              if (derived.petBonus.def > 0) parts.push(`DEF +${derived.petBonus.def}`);
                              if (derived.petBonus.hp > 0) parts.push(`HP +${derived.petBonus.hp}`);
                              if (derived.petBonus.allStats > 0) parts.push(`All Stats +${derived.petBonus.allStats}`);
                              if (derived.petBonus.lifesteal > 0) parts.push(`ดูดเลือด +${derived.petBonus.lifesteal}%`);
                              if (derived.petBonus.eva > 0) parts.push(`หลบหลีก +${derived.petBonus.eva}%`);
                              if (derived.petBonus.accuracy > 0) parts.push(`แม่นยำ +${derived.petBonus.accuracy}%`);
                              if (derived.petBonus.crit > 0) parts.push(`คริเรท +${derived.petBonus.crit}%`);
                              if (derived.petBonus.critDmg > 0) parts.push(`แรงคริ +${derived.petBonus.critDmg}%`);
                              if (derived.petBonus.cdr > 0) parts.push(`ลดคูลดาวน์ +${derived.petBonus.cdr}%`);
                              if (derived.petBonus.dmgReduce > 0) parts.push(`ซับดาเมจ +${derived.petBonus.dmgReduce}%`);
                              if (derived.petBonus.armorPen > 0) parts.push(`ทะลุเกราะ +${derived.petBonus.armorPen}%`);
                              if (derived.petBonus.penResist > 0) parts.push(`กันทะลุเกราะ +${derived.petBonus.penResist}%`);
                              if (derived.petBonus.bossDmg > 0) parts.push(`ตีบอสแรง +${derived.petBonus.bossDmg}%`);
                              if (derived.petBonus.mobDmg > 0) parts.push(`ตีมอนแรง +${derived.petBonus.mobDmg}%`);
                              if (derived.petBonus.moveSpeed > 0) parts.push(`วิ่งไว +${derived.petBonus.moveSpeed}%`);
                              return parts.length > 0 ? parts.join(' · ') : 'ยังไม่มีออฟชั่นเสริม (กดสุ่มในหน้าสัตว์เลี้ยง)';
                            })()}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* 1B. EQUIPMENT INSPECTION MODAL */}
              {modal === 'equipment' && (() => {
                const equippedFash = getFashionObj(P);
                const fashTier = Math.max(
                  1,
                  FASHIONS.findIndex((f) => f.id === equippedFash.id) + 1
                );
                const maxGearLv = Math.max(
                  0,
                  ...GEAR_PARTS.map((part) => P.gear?.[part.key] || 0)
                );
                return (
                  <div className="space-y-4">
                    {/* Cumulative Gear Bonus Banner */}
                    <div className="rounded-xl border border-amber-500/40 bg-[#080c16] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-amber-300">
                            🛡️ สรุปโบนัสอุปกรณ์สวมใส่ {GEAR_PARTS.length} ชิ้น
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {maxGearLv >= 11
                              ? `⚔️ เอฟเฟคแสงครอบอาวุธเปิดใช้งาน (+${maxGearLv})`
                              : '✨ ตีบวกอุปกรณ์ถึง +11/+15 เพื่อเปิดเอฟเฟคแสงและสายฟ้าอาวุธ'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-xs font-bold text-emerald-300">
                            รวม +{derived.gb.totalPlus} / +{MAX_ENHANCE * GEAR_PARTS.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (P.map === TOWN_MAP_INDEX) {
                                setModal(null);
                                showToast('🔨 เดินไปหา NPC ช่างตีเหล็กวอลแคน แล้วกด [F] เพื่อตีบวก');
                              } else {
                                engineRef.current?.goToMap(TOWN_MAP_INDEX);
                                setModal(null);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 cursor-pointer"
                          >
                            {P.map === TOWN_MAP_INDEX ? '🔨 ไปตีบวกในเมือง' : '🏠 วาร์ปไปตีบวก'}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono-num">
                        {[
                          { label: 'ALL STATS', val: `+${derived.gb.allStatB}`, cls: 'text-cyan-300' },
                          { label: 'ATK', val: `+${derived.gb.atkB.toLocaleString()}`, cls: 'text-amber-200' },
                          { label: 'DEF', val: `+${derived.gb.defB.toLocaleString()}`, cls: 'text-slate-100' },
                          { label: 'MAX HP', val: `+${derived.gb.hpB.toLocaleString()}`, cls: 'text-rose-300' },
                          { label: 'แม่นยำ (ACC)', val: `+${derived.gb.accB}`, cls: 'text-sky-300' },
                          { label: 'หลบหลีก (EVA)', val: `+${derived.gb.evaB}`, cls: 'text-teal-300' },
                          { label: 'CRIT RATE', val: `+${derived.gb.critB}%`, cls: 'text-amber-300' },
                          { label: 'CRIT DMG', val: `+${derived.gb.critDmgPctB}%`, cls: 'text-orange-300' },
                          { label: 'SKILL DMG', val: `+${derived.gb.skillDmgPctB}%`, cls: 'text-emerald-300' },
                          { label: 'เจาะเกราะ', val: `+${derived.gb.armorPenPctB}%`, cls: 'text-purple-300' },
                        ].map((b) => (
                          <div key={b.label} className="rounded-lg border border-slate-800 bg-[#0c1220] px-2.5 py-1.5">
                            <div className="text-[10px] text-slate-400">{b.label}</div>
                            <div className={`font-bold mt-0.5 ${b.cls}`}>{b.val}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 7 Equipment Slots Detail Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {GEAR_PARTS.map((part) => {
                        const lv = Math.max(0, Math.min(MAX_ENHANCE, P.gear?.[part.key] || 0));
                        const ps = calcGearPartStatsAtLevel(part.key, lv);
                        const colorHex = `#${WC[Math.min(WC.length - 1, lv)].toString(16).padStart(6, '0')}`;
                        const tierText =
                          lv >= 15
                            ? 'MYTHIC +15'
                            : lv >= 11
                            ? 'RADIANT +11'
                            : lv >= 7
                            ? 'MASTER +7'
                            : lv >= 4
                            ? 'RARE +4'
                            : lv >= 1
                            ? 'ENHANCED'
                            : 'BASE +0';
                        const statEntries: Array<{ label: string; val: string; cls?: string }> = [];
                        if (part.key !== 'necklace') {
                          statEntries.push({ label: 'All', val: `+${ps.allStat}`, cls: 'text-cyan-300' });
                        }
                        if (ps.atk > 0 || part.key === 'weapon' || part.key === 'arms' || part.key === 'ring' || part.key === 'necklace') {
                          statEntries.push({ label: 'ATK', val: `+${ps.atk}` });
                        }
                        if (ps.def > 0 || part.key === 'armor' || part.key === 'arms' || part.key === 'legs' || part.key === 'helm') {
                          statEntries.push({ label: 'DEF', val: `+${ps.def}` });
                        }
                        if (ps.maxHp > 0 || part.key === 'armor' || part.key === 'legs') {
                          statEntries.push({ label: 'HP', val: `+${ps.maxHp}` });
                        }
                        if (ps.acc > 0 || part.key === 'weapon' || part.key === 'arms' || part.key === 'ring' || part.key === 'necklace') {
                          statEntries.push({ label: 'ACC', val: `+${ps.acc}` });
                        }
                        if (ps.eva > 0 || part.key === 'armor' || part.key === 'legs') {
                          statEntries.push({ label: 'EVA', val: `+${ps.eva}` });
                        }
                        if (ps.critRate > 0 || part.key === 'weapon' || part.key === 'helm' || part.key === 'ring' || part.key === 'necklace') {
                          statEntries.push({ label: 'CRIT', val: `+${ps.critRate}%` });
                        }
                        if (ps.critDmgPct > 0 || part.key === 'weapon' || part.key === 'helm' || part.key === 'ring' || part.key === 'necklace') {
                          statEntries.push({ label: 'CDMG', val: `+${ps.critDmgPct}%` });
                        }
                        if (ps.skillDmgPct > 0 || part.key === 'arms' || part.key === 'helm' || part.key === 'necklace') {
                          statEntries.push({ label: 'SKL', val: `+${ps.skillDmgPct}%` });
                        }
                        if (ps.armorPenPct > 0 || part.key === 'necklace') {
                          statEntries.push({ label: 'PEN', val: `+${ps.armorPenPct}%`, cls: 'text-purple-300' });
                        }

                        return (
                          <div
                            key={part.key}
                            className="rounded-xl border border-slate-800 bg-[#080c16] p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className="w-11 h-11 rounded-lg border bg-[#0d1424] flex items-center justify-center text-xl shrink-0 overflow-hidden"
                                  style={{ borderColor: colorHex }}
                                >
                                  <EquipmentThumb imageUrl={part.imageUrl} icon={part.icon} name={part.name} />
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-sm text-slate-100 truncate">
                                    {part.name}{' '}
                                    <span className="font-mono-num" style={{ color: colorHex }}>
                                      +{lv}
                                    </span>
                                  </div>
                                  <div className="text-[10px] font-mono-num text-slate-400">
                                    {tierText}
                                  </div>
                                </div>
                              </div>
                              <span className="text-[11px] font-mono-num text-slate-400 shrink-0">
                                {lv}/{MAX_ENHANCE}
                              </span>
                            </div>

                            <div className="h-1.5 rounded bg-slate-900 overflow-hidden">
                              <div
                                className="h-full transition-all"
                                style={{
                                  width: `${Math.round((lv / MAX_ENHANCE) * 100)}%`,
                                  backgroundColor: colorHex,
                                }}
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-num text-slate-300">
                              {statEntries.map((se) => (
                                <span key={se.label} className={se.cls || 'text-slate-300'}>
                                  {se.label} {se.val}
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Equipped Fashion Card */}
                    <div className="rounded-xl border border-cyan-500/35 bg-[#080c16] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-11 h-11 rounded-lg border border-white/40 shrink-0 flex items-center justify-center text-xl"
                            style={{
                              backgroundColor: `#${equippedFash.arm.toString(16).padStart(6, '0')}`,
                            }}
                          >
                            👘
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs text-slate-400">
                              ชุดแฟชั่นที่กำลังสวมใส่ · ครอบครอง {totalFashBonus.count}/{FASHIONS.length} ชุด
                            </div>
                            <div className="font-bold text-sm text-white truncate">
                              <span className="font-mono-num text-amber-300 mr-1.5">T{fashTier}</span>
                              {equippedFash.name}
                            </div>
                            <div className="text-xs font-mono-num text-slate-300 mt-0.5">
                              {equippedFash.bonus.str === 0 && equippedFash.bonus.agi === 0 && equippedFash.bonus.acc === 0
                                ? 'ไม่มีสเตตัสเพิ่มเติม (ชุดแฟชั่นตกแต่ง)'
                                : `โบนัสประจำชุด: STR +${equippedFash.bonus.str.toLocaleString()} · AGI +${equippedFash.bonus.agi.toLocaleString()} · INT +${equippedFash.bonus.acc.toLocaleString()}`}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setModal('fashion')}
                          className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs hover:bg-cyan-400 cursor-pointer shrink-0"
                        >
                          👘 เปลี่ยนชุดแฟชั่น
                        </button>
                      </div>
                      <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/20 px-3 py-2 text-xs font-mono-num text-emerald-300 flex flex-wrap items-center justify-between gap-2">
                        <span>✨ โบนัสสะสมถาวรจากแฟชั่นที่ครอบครองทั้งหมด ({totalFashBonus.count} ชุด)</span>
                        <span className="font-bold">
                          STR +{totalFashBonus.str.toLocaleString()} · AGI +{totalFashBonus.agi.toLocaleString()} · INT +
                          {totalFashBonus.acc.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 2. REDESIGNED 3-PAGE SKILL LEARNING & BAR CONFIG UI */}
              {modal === 'skills' && (() => {
                const assigningSkillObj = assigningSkillId
                  ? classSkills.find((s) => s.id === assigningSkillId && s.category !== 'passive') || null
                  : null;
                const describeBuffLine = (sk: (typeof classSkills)[number], lvNum: number) => {
                  const be = sk.buffEffect;
                  if (!be) return '';
                  const lvEff = Math.max(1, lvNum);
                  const durSec = ((be.baseDurSec ?? 6) + (be.durPerLv ?? 0.6) * lvEff).toFixed(1);
                  const parts: string[] = [`อยู่ ${durSec} วิ`];
                  if (be.healPctBase) {
                    const healPct = Math.round((be.healPctBase + (be.healPctPerLv ?? 0.04) * (lvEff - 1)) * 100);
                    parts.push(`ฟื้น HP ${healPct}%`);
                  }
                  if (be.atkPct) parts.push(`ATK +${Math.round(be.atkPct * 100)}%`);
                  if (be.dmgReducePct) parts.push(`ลดดาเมจ ${Math.round(be.dmgReducePct * 100)}%`);
                  if (be.critRate) parts.push(`Crit +${be.critRate}%`);
                  if (be.critDmg) parts.push(`CritDmg +${Math.round(be.critDmg * 100)}%`);
                  if (be.evaRate) parts.push(`Evade +${be.evaRate}%`);
                  if (be.cdrPct) parts.push(`CDR +${be.cdrPct}%`);
                  return parts.join(' · ');
                };
                const describePassiveLine = (sk: (typeof classSkills)[number], lvNum: number) => {
                  const pb = sk.passiveBonus;
                  if (!pb) return '';
                  const lvEff = Math.max(1, lvNum);
                  const parts: string[] = [];
                  if (pb.allStatsPerLv) parts.push(`All +${pb.allStatsPerLv * lvEff}`);
                  if (pb.accPerLv) parts.push(`INT +${pb.accPerLv * lvEff}`);
                  if (pb.atkPctPerLv) parts.push(`ATK +${(pb.atkPctPerLv * lvEff).toFixed(1)}%`);
                  if (pb.hpPctPerLv) parts.push(`HP +${(pb.hpPctPerLv * lvEff).toFixed(1)}%`);
                  if (pb.defPctPerLv) parts.push(`DEF +${(pb.defPctPerLv * lvEff).toFixed(1)}%`);
                  if (pb.critRatePerLv) parts.push(`Crit +${(pb.critRatePerLv * lvEff).toFixed(1)}%`);
                  if (pb.critDmgPerLv) parts.push(`CritDmg +${Math.round(pb.critDmgPerLv * lvEff * 100)}%`);
                  if (pb.evaRatePerLv) parts.push(`Evade +${(pb.evaRatePerLv * lvEff).toFixed(1)}%`);
                  if (pb.cdrPctPerLv) parts.push(`CDR +${(pb.cdrPctPerLv * lvEff).toFixed(1)}%`);
                  if (pb.lifestealPctPerLv) parts.push(`ดูดเลือด +${(pb.lifestealPctPerLv * lvEff).toFixed(1)}%`);
                  if (pb.moveSpeedPctPerLv) parts.push(`เร็ว +${(pb.moveSpeedPctPerLv * lvEff).toFixed(1)}%`);
                  return parts.join(' · ');
                };
                const totalPassiveLines: string[] = [];
                if (derived.passive.allStats) totalPassiveLines.push(`All Stats +${derived.passive.allStats}`);
                if (derived.passive.acc) totalPassiveLines.push(`INT +${derived.passive.acc}`);
                if (derived.passive.atkPct) totalPassiveLines.push(`ATK +${derived.passive.atkPct.toFixed(1)}%`);
                if (derived.passive.hpPct) totalPassiveLines.push(`Max HP +${derived.passive.hpPct.toFixed(1)}%`);
                if (derived.passive.defPct) totalPassiveLines.push(`DEF +${derived.passive.defPct.toFixed(1)}%`);
                if (derived.passive.critRate) totalPassiveLines.push(`Crit +${derived.passive.critRate.toFixed(1)}%`);
                if (derived.passive.critDmg) totalPassiveLines.push(`Crit Dmg +${Math.round(derived.passive.critDmg * 100)}%`);
                if (derived.passive.evaRate) totalPassiveLines.push(`Evade +${derived.passive.evaRate.toFixed(1)}%`);
                if (derived.passive.cdrPct) totalPassiveLines.push(`CDR +${derived.passive.cdrPct.toFixed(1)}%`);
                if (derived.passive.lifestealPct) totalPassiveLines.push(`ดูดเลือด +${derived.passive.lifestealPct.toFixed(1)}%`);
                if (derived.passive.moveSpeedPct) totalPassiveLines.push(`วิ่งเร็ว +${derived.passive.moveSpeedPct.toFixed(1)}%`);

                return (
                  <div className="space-y-4">
                    {/* Sticky Clean 3-Page Navigation + SP & Single-Row Bar */}
                    <div className="sticky top-0 z-20 -mx-4 sm:-mx-5 -mt-4 sm:-mt-5 px-4 sm:px-5 pt-3.5 pb-3 bg-[#0c111d]/97 border-b border-slate-800/90 space-y-2.5 shadow-xl">
                      {/* Row 1: 3 Dedicated Skill Pages + SP Counter */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="grid grid-cols-3 gap-1.5 flex-1 min-w-[270px]">
                          {(
                            [
                              {
                                id: 'attack',
                                title: '⚔️ สกิลโจมตี',
                                count: skillPageCounts.attack,
                                activeClass:
                                  'border-amber-400 bg-gradient-to-b from-amber-500/25 to-orange-950/40 text-amber-100 shadow-[0_0_14px_rgba(245,158,11,0.25)]',
                              },
                              {
                                id: 'buff',
                                title: '🛡️ สกิลบัพช่วย',
                                count: skillPageCounts.buff,
                                activeClass:
                                  'border-sky-400 bg-gradient-to-b from-sky-500/25 to-cyan-950/40 text-sky-100 shadow-[0_0_14px_rgba(56,189,248,0.25)]',
                              },
                              {
                                id: 'passive',
                                title: '✨ สกิลติดตัว',
                                count: skillPageCounts.passive,
                                activeClass:
                                  'border-emerald-400 bg-gradient-to-b from-emerald-500/25 to-teal-950/40 text-emerald-100 shadow-[0_0_14px_rgba(52,211,153,0.25)]',
                              },
                            ] as const
                          ).map((tab) => {
                            const active = skillPageTab === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => {
                                  setSkillPageTab(tab.id);
                                  setAssigningSkillId(null);
                                }}
                                className={`px-2 sm:px-3 py-2 rounded-xl border text-[11px] sm:text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                                  active
                                    ? tab.activeClass
                                    : 'border-slate-700/80 bg-[#080c17] text-slate-300 hover:border-slate-500 hover:text-white'
                                }`}
                              >
                                <span>{tab.title}</span>
                                <span className="font-mono-num text-[10px] opacity-80">({tab.count})</span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono-num text-emerald-300 font-bold text-xs px-2.5 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-500/45 whitespace-nowrap">
                            SP: {P.sp}
                          </span>
                          <button
                            type="button"
                            onClick={handleApplyRecommendedBar}
                            className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-xs font-bold hover:brightness-110 active:scale-95 transition cursor-pointer whitespace-nowrap shrink-0"
                          >
                            ⚡ จัดพลังสูงสุดไว้หน้าแรก
                          </button>
                        </div>
                      </div>

                      {/* Row 2: Class Tier Filter + Context Tip */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(
                            [
                              { id: 'all', label: 'ทุกคลาส' },
                              { id: 1, label: 'คลาส 1 (Lv.1+)' },
                              { id: 2, label: 'คลาส 2 (Lv.30+)' },
                              { id: 3, label: 'คลาส 3 (Lv.80+)' },
                            ] as const
                          ).map((t) => (
                            <button
                              key={String(t.id)}
                              type="button"
                              onClick={() => setSkillTierFilter(t.id)}
                              className={`px-2.5 py-1 rounded-md border font-bold cursor-pointer transition whitespace-nowrap ${
                                skillTierFilter === t.id
                                  ? 'border-purple-400 bg-purple-500/25 text-purple-100'
                                  : 'border-slate-700/80 bg-slate-900/75 text-slate-300 hover:text-white'
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {derived.classTier.badgeTh} · {derived.classTier.titleTh} (+{SP_PER_LEVEL} SP/เลเวล · Max Lv.{MAX_SKILL_LEVEL})
                        </span>
                      </div>

                      {/* Row 3: Single-Row 8-Slot Skill Bar (Pages 1 & 2) OR Passive Totals Summary (Page 3) */}
                      {skillPageTab === 'passive' ? (
                        <div className="rounded-xl border border-emerald-500/40 bg-gradient-to-r from-[#081a18] via-[#091522] to-[#08121f] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-300">
                            ✨ ผลรวมสกิลติดตัวทั้งหมด (ทำงานถาวรอัตโนมัติ)
                          </span>
                          <span className="font-mono-num text-[11px] font-bold text-slate-100">
                            {totalPassiveLines.length > 0
                              ? totalPassiveLines.join(' · ')
                              : 'ยังไม่อัพสกิลติดตัว — อัพสกิลด้านล่างเพื่อรับพลังถาวร'}
                          </span>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-amber-400/35 bg-[#080d1b] p-2 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-cyan-200 truncate">
                              {assigningSkillObj
                                ? `📌 แตะช่อง 1–8 (หน้า ${activeSkillPage + 1}/5) เพื่อวาง "${assigningSkillObj.n}"`
                                : `🎮 แถบสกิล 5 หน้า (หน้า ${activeSkillPage + 1}/5 · ลากวางหรือสลับช่องได้)`}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setActiveSkillPage((p) => (p - 1 + SKILL_BAR_PAGES) % SKILL_BAR_PAGES)}
                                className="px-1.5 py-0.5 rounded border border-slate-700 bg-slate-900 text-[10px] font-bold text-slate-300 hover:border-amber-400 cursor-pointer"
                              >
                                ◀
                              </button>
                              {Array.from({ length: SKILL_BAR_PAGES }).map((_, pIdx) => {
                                const cnt = P.bar
                                  .slice(pIdx * SKILL_BAR_SIZE, (pIdx + 1) * SKILL_BAR_SIZE)
                                  .filter(Boolean).length;
                                return (
                                  <button
                                    key={pIdx}
                                    type="button"
                                    onClick={() => setActiveSkillPage(pIdx)}
                                    className={`px-2 py-0.5 rounded border font-mono-num text-[10px] font-bold cursor-pointer whitespace-nowrap ${
                                      activeSkillPage === pIdx
                                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                                    }`}
                                  >
                                    หน้า {pIdx + 1}{cnt > 0 ? ` (${cnt})` : ''}
                                  </button>
                                );
                              })}
                              <button
                                type="button"
                                onClick={() => setActiveSkillPage((p) => (p + 1) % SKILL_BAR_PAGES)}
                                className="px-1.5 py-0.5 rounded border border-slate-700 bg-slate-900 text-[10px] font-bold text-slate-300 hover:border-amber-400 cursor-pointer"
                              >
                                ▶
                              </button>
                              {assigningSkillObj && (
                                <button
                                  type="button"
                                  onClick={() => setAssigningSkillId(null)}
                                  className="px-2 py-0.5 rounded border border-slate-600 bg-slate-900 hover:border-rose-400 text-[10px] font-bold text-slate-200 cursor-pointer shrink-0 ml-1"
                                >
                                  ยกเลิก
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-8 gap-1 sm:gap-1.5">
                            {Array.from({ length: SKILL_BAR_SIZE }).map((_, localIdx) => {
                              const idx = activeSkillPage * SKILL_BAR_SIZE + localIdx;
                              const sId = P.bar[idx];
                              const sObj = sId ? classSkills.find((s) => s.id === sId) : null;
                              const isDropHover = dragOverSlot === idx;
                              const hk = slotHotkeyLabel(localIdx);
                              const autoSlotOn = safeAutoMask[idx] === '1';
                              return (
                                <div
                                  key={idx}
                                  data-skill-slot-idx={idx}
                                  draggable={!!sObj}
                                  onDragStart={() => {
                                    if (sObj) {
                                      setDragFromSlot(idx);
                                      setDragSkillId(sObj.id);
                                    }
                                  }}
                                  onDragEnd={() => {
                                    setDragFromSlot(null);
                                    setDragSkillId(null);
                                    setDragOverSlot(null);
                                  }}
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    if (dragOverSlot !== idx) setDragOverSlot(idx);
                                  }}
                                  onDragLeave={() => {
                                    if (dragOverSlot === idx) setDragOverSlot(null);
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    handleSwapOrDropSlot(idx);
                                  }}
                                  onClick={() => {
                                    if (assigningSkillId) handleAssignSlot(idx, assigningSkillId);
                                    else if (sObj) setSelectedSkillId(sObj.id);
                                  }}
                                  title={
                                    sObj
                                      ? `${sObj.n} (${slotPageLabel(idx)} · ลากเพื่อสลับช่อง)`
                                      : `${slotPageLabel(idx)} (วางสกิลที่นี่)`
                                  }
                                  className={`relative p-1 rounded-lg border-2 flex flex-col items-center justify-center gap-0.5 min-h-[48px] sm:min-h-[52px] transition select-none ${
                                    sObj ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                                  } ${
                                    isDropHover
                                      ? 'border-cyan-400 bg-cyan-950/70 scale-105'
                                      : assigningSkillId
                                      ? 'border-amber-400/80 bg-amber-950/40 hover:bg-amber-900/50'
                                      : sObj && inspectedSkill?.id === sObj.id
                                      ? 'border-cyan-400 bg-[#121e38]'
                                      : sObj
                                      ? 'border-slate-600/80 bg-[#0d1426] hover:border-amber-400/70'
                                      : 'border-dashed border-slate-700 bg-[#070b15]'
                                  }`}
                                >
                                  <div className="w-full flex items-center justify-between text-[8px] sm:text-[9px] font-mono-num leading-none">
                                    <span className="text-slate-300 font-bold">{hk}</span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const arr = safeAutoMask.split('');
                                        arr[idx] = autoSlotOn ? '0' : '1';
                                        handleAutoConfigChange({ mask: arr.join('') });
                                      }}
                                      title={`สกิลอัตโนมัติ ${slotPageLabel(idx)}: ${autoSlotOn ? 'เปิด' : 'ปิด'}`}
                                      className={`px-1 rounded text-[7px] sm:text-[8px] font-bold cursor-pointer ${
                                        autoSlotOn
                                          ? 'bg-emerald-500 text-slate-950'
                                          : 'bg-slate-800 text-slate-400'
                                      }`}
                                    >
                                      A
                                    </button>
                                  </div>
                                  {sObj ? (
                                    <SkillIcon skill={sObj} classId={P.classId} size={22} />
                                  ) : (
                                    <span className="text-xs text-slate-600 py-0.5">+</span>
                                  )}
                                  {sObj && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleClearSlot(idx);
                                      }}
                                      title="ถอดสกิลออกจากช่อง"
                                      className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-slate-800 border border-slate-600 text-[9px] leading-none text-slate-300 hover:bg-rose-600 hover:text-white cursor-pointer flex items-center justify-center"
                                    >
                                      ×
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Main Split Layout: Clean Level-Ordered Skill Grid + Right Detail Inspector */}
                    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start">
                      {/* Left: Clean Grid of Skills in Current Page */}
                      {pageSkills.length === 0 ? (
                        <div className="rounded-xl border border-slate-800 bg-[#080c16] py-10 text-center text-xs text-slate-400">
                          ไม่พบสกิลในคลาสที่เลือก
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {pageSkills.map((sk) => {
                            const curLv = P.sk[sk.id] || 0;
                            const lvReqMet = P.lv >= sk.lv;
                            const tierReqMet = derived.classTier.tier >= sk.classTier;
                            const isPassive = sk.category === 'passive';
                            const isBuff = sk.category === 'buff';
                            const equippedIdx = isPassive ? -1 : P.bar.indexOf(sk.id);
                            const canUpgrade =
                              lvReqMet && tierReqMet && curLv < MAX_SKILL_LEVEL && P.sp >= 1;
                            const isSelected = inspectedSkill?.id === sk.id;
                            const isHoldDragging = holdDragSkill?.skillId === sk.id;
                            const skMult = isPassive ? 0 : skillDmgMultOf(sk, P);
                            const skCd = isPassive ? 0 : skillCdOf(sk, P, 0);
                            const canDrag = !isPassive && curLv > 0;
                            const metricSummary = isPassive
                              ? describePassiveLine(sk, Math.max(1, curLv))
                              : isBuff
                              ? `${describeBuffLine(sk, Math.max(1, curLv))} · CD ${skCd}วิ`
                              : `พลังโจมตี ×${Math.round(skMult * 100)}% · CD ${skCd}วิ`;

                            return (
                              <div
                                key={sk.id}
                                role="button"
                                tabIndex={0}
                                draggable={canDrag}
                                onDragStart={() => {
                                  if (canDrag) {
                                    setDragFromSlot(null);
                                    setDragSkillId(sk.id);
                                  }
                                }}
                                onDragEnd={() => {
                                  setDragSkillId(null);
                                  setDragOverSlot(null);
                                }}
                                onPointerDown={(e) => {
                                  if (e.pointerType === 'mouse') return;
                                  if ((e.target as HTMLElement).closest('button')) return;
                                  if (!canDrag) return;
                                  if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
                                  const startX = e.clientX;
                                  const startY = e.clientY;
                                  holdOriginRef.current = { x: startX, y: startY };
                                  holdTimerRef.current = window.setTimeout(() => {
                                    suppressClickRef.current = true;
                                    setSelectedSkillId(sk.id);
                                    setDragFromSlot(null);
                                    setDragSkillId(sk.id);
                                    setHoldDragSkill({
                                      skillId: sk.id,
                                      x: holdOriginRef.current?.x ?? startX,
                                      y: holdOriginRef.current?.y ?? startY,
                                    });
                                  }, 180);
                                }}
                                onPointerMove={(e) => {
                                  if (holdOriginRef.current && holdTimerRef.current) {
                                    if (
                                      Math.hypot(
                                        e.clientX - holdOriginRef.current.x,
                                        e.clientY - holdOriginRef.current.y
                                      ) > 10
                                    ) {
                                      clearTimeout(holdTimerRef.current);
                                      holdTimerRef.current = null;
                                    } else {
                                      holdOriginRef.current = { x: e.clientX, y: e.clientY };
                                    }
                                  }
                                }}
                                onPointerUp={() => {
                                  if (holdTimerRef.current) {
                                    clearTimeout(holdTimerRef.current);
                                    holdTimerRef.current = null;
                                  }
                                  holdOriginRef.current = null;
                                }}
                                onPointerCancel={() => {
                                  if (holdTimerRef.current) {
                                    clearTimeout(holdTimerRef.current);
                                    holdTimerRef.current = null;
                                  }
                                  holdOriginRef.current = null;
                                }}
                                onClick={() => {
                                  if (suppressClickRef.current) return;
                                  setSelectedSkillId(sk.id);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setSelectedSkillId(sk.id);
                                  }
                                }}
                                className={`relative rounded-xl border-2 p-3 flex flex-col gap-2.5 text-left transition select-none ${
                                  canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                                } ${isHoldDragging ? 'opacity-45 scale-95' : ''} ${
                                  isSelected
                                    ? 'border-cyan-400 bg-gradient-to-br from-[#13203d] to-[#0a1122] shadow-lg'
                                    : curLv > 0
                                    ? 'border-amber-400/45 bg-[#0b1222] hover:border-amber-300'
                                    : lvReqMet && tierReqMet
                                    ? 'border-emerald-500/45 bg-[#09151d] hover:border-emerald-400'
                                    : 'border-slate-800 bg-[#060a13] opacity-70'
                                }`}
                              >
                                <div className="flex items-start gap-2.5">
                                  <div
                                    className={`relative w-11 h-11 rounded-xl border-2 flex items-center justify-center shrink-0 ${
                                      curLv > 0
                                        ? isPassive
                                          ? 'border-emerald-400/75 bg-[#0e201b]'
                                          : isBuff
                                          ? 'border-sky-400/75 bg-[#0d1e30]'
                                          : 'border-amber-400/75 bg-[#121c34]'
                                        : 'border-slate-700 bg-[#0a101d]'
                                    }`}
                                  >
                                    <SkillIcon skill={sk} classId={P.classId} size={28} />
                                    <span className="absolute -bottom-1 -right-1 px-1 rounded bg-[#070b15] border border-slate-600 text-[8px] font-mono-num font-bold text-slate-200 leading-tight">
                                      Lv.{sk.lv}
                                    </span>
                                  </div>

                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex items-center justify-between gap-1.5">
                                      <span className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                                        {sk.n}
                                      </span>
                                      <span
                                        className={`font-mono-num text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                          curLv >= MAX_SKILL_LEVEL
                                            ? 'bg-emerald-950 border border-emerald-500/45 text-emerald-300'
                                            : curLv > 0
                                            ? 'bg-amber-500/20 border border-amber-400/45 text-amber-200'
                                            : 'bg-slate-900 border border-slate-700 text-slate-400'
                                        }`}
                                      >
                                        {curLv > 0 ? `Lv.${curLv}/${MAX_SKILL_LEVEL}` : `ปลดล็อก Lv.${sk.lv}`}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-900/90 border border-slate-700/70 text-slate-300 leading-none">
                                        คลาส {sk.classTier}
                                      </span>
                                      {equippedIdx !== -1 && (
                                        <span className="font-mono-num text-[9px] font-bold px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-500/50 text-cyan-200 leading-none">
                                          {slotPageLabel(equippedIdx)}
                                        </span>
                                      )}
                                      {curLv === 0 && lvReqMet && tierReqMet && P.sp >= 1 && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[8px] font-extrabold leading-none">
                                          เรียนได้
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] font-mono-num text-cyan-200/90 leading-snug line-clamp-2">
                                      {metricSummary}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 pt-1.5 border-t border-slate-800/75">
                                  <button
                                    type="button"
                                    disabled={!canUpgrade}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedSkillId(sk.id);
                                      handleUpgradeSkill(sk.id, 1);
                                    }}
                                    className={`flex-1 py-1 px-2 rounded-md text-[10px] font-bold transition whitespace-nowrap ${
                                      canUpgrade
                                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                                        : 'bg-slate-900 text-slate-500 cursor-not-allowed'
                                    }`}
                                  >
                                    {!lvReqMet
                                      ? `🔒 Lv.${sk.lv}`
                                      : !tierReqMet
                                      ? `🔒 คลาส ${sk.classTier}`
                                      : curLv === 0
                                      ? '✨ เรียน (1 SP)'
                                      : curLv >= MAX_SKILL_LEVEL
                                      ? '✅ เต็ม Lv.10'
                                      : P.sp < 1
                                      ? 'SP หมด'
                                      : '+1 (1 SP)'}
                                  </button>
                                  {canUpgrade && P.sp >= 2 && curLv < MAX_SKILL_LEVEL - 1 && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedSkillId(sk.id);
                                        handleUpgradeSkill(sk.id, MAX_SKILL_LEVEL - curLv);
                                      }}
                                      className="py-1 px-2 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-bold cursor-pointer transition whitespace-nowrap shrink-0"
                                    >
                                      ⚡ Max
                                    </button>
                                  )}
                                  {!isPassive && curLv > 0 && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedSkillId(sk.id);
                                        setAssigningSkillId(
                                          assigningSkillId === sk.id ? null : sk.id
                                        );
                                      }}
                                      className={`py-1 px-2 rounded-md border text-[10px] font-bold cursor-pointer shrink-0 whitespace-nowrap ${
                                        assigningSkillId === sk.id
                                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                          : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-amber-400/60'
                                      }`}
                                    >
                                      {assigningSkillId === sk.id ? 'เลือกช่อง' : '📌 ใส่บาร์'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Right: Sticky Selected Skill Inspector */}
                      {inspectedSkill && (() => {
                        const sk = inspectedSkill;
                        const curLv = P.sk[sk.id] || 0;
                        const lvReqMet = P.lv >= sk.lv;
                        const tierReqMet = derived.classTier.tier >= sk.classTier;
                        const isPassive = sk.category === 'passive';
                        const isBuff = sk.category === 'buff';
                        const cd = isPassive ? 0 : skillCdOf(sk, P, 0);
                        const mult = isPassive ? 0 : skillDmgMultOf(sk, P);
                        const equippedIdx = isPassive ? -1 : P.bar.indexOf(sk.id);
                        const canUpgrade = lvReqMet && tierReqMet && curLv < MAX_SKILL_LEVEL && P.sp >= 1;
                        const previewLv = Math.max(1, curLv);
                        const nextPreviewLv = Math.min(MAX_SKILL_LEVEL, curLv + 1);
                        return (
                          <div className="rounded-xl border border-cyan-500/45 bg-gradient-to-br from-[#0e172c] to-[#080c16] p-4 space-y-3 shadow-xl lg:sticky lg:top-[192px]">
                            <div className="flex items-center gap-3">
                              <div
                                draggable={!isPassive && curLv > 0}
                                onDragStart={() => {
                                  if (!isPassive && curLv > 0) {
                                    setDragFromSlot(null);
                                    setDragSkillId(sk.id);
                                  }
                                }}
                                onDragEnd={() => {
                                  setDragSkillId(null);
                                  setDragOverSlot(null);
                                }}
                                className={`w-13 h-13 rounded-xl border-2 flex items-center justify-center shrink-0 ${
                                  !isPassive && curLv > 0
                                    ? 'border-amber-400/75 bg-[#111a30] cursor-grab active:cursor-grabbing'
                                    : isPassive && curLv > 0
                                    ? 'border-emerald-400/75 bg-[#0e201b]'
                                    : 'border-slate-700 bg-[#0a0f1c]'
                                }`}
                              >
                                <SkillIcon skill={sk} classId={P.classId} size={34} />
                              </div>
                              <div className="min-w-0 flex-1 space-y-1">
                                <h4 className="font-display text-base font-bold text-white leading-tight">
                                  {sk.n}
                                </h4>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`font-mono-num text-[10px] font-bold px-2 py-0.5 rounded border leading-none ${
                                      curLv >= MAX_SKILL_LEVEL
                                        ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                                        : curLv > 0
                                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                                        : 'bg-slate-900 border-slate-700 text-slate-300'
                                    }`}
                                  >
                                    {curLv > 0 ? `Lv.${curLv}/${MAX_SKILL_LEVEL}` : `ปลดล็อก Lv.${sk.lv}`}
                                  </span>
                                  <span className="px-2 py-0.5 rounded border border-slate-700 bg-slate-900 text-[10px] font-bold text-slate-200 leading-none">
                                    คลาส {sk.classTier}
                                  </span>
                                  {equippedIdx !== -1 && (
                                    <span className="px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-500/50 font-mono-num text-[10px] font-bold text-cyan-200 leading-none">
                                      {slotPageLabel(equippedIdx)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <p className="text-xs text-slate-300 leading-relaxed">{sk.ds}</p>

                            <div className="rounded-lg border border-slate-800 bg-[#070b14] p-2.5 space-y-1.5 text-[11px] font-mono-num">
                              {isPassive ? (
                                <>
                                  <div className="flex justify-between gap-2 text-emerald-300">
                                    <span>{curLv > 0 ? `ผลปัจจุบัน Lv.${curLv}` : 'ผลเมื่อเรียน Lv.1'}</span>
                                    <span className="text-right font-bold">{describePassiveLine(sk, previewLv)}</span>
                                  </div>
                                  {curLv < MAX_SKILL_LEVEL && (
                                    <div className="flex justify-between gap-2 text-slate-400">
                                      <span>ระดับ Lv.{nextPreviewLv}</span>
                                      <span className="text-right">{describePassiveLine(sk, nextPreviewLv)}</span>
                                    </div>
                                  )}
                                </>
                              ) : isBuff ? (
                                <>
                                  <div className="flex justify-between gap-2 text-sky-300">
                                    <span>เอฟเฟคบัพ</span>
                                    <span className="text-right font-bold">{describeBuffLine(sk, previewLv)}</span>
                                  </div>
                                  <div className="flex justify-between gap-2 text-slate-300">
                                    <span>คูลดาวน์</span>
                                    <span>{cd} วินาที</span>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="flex justify-between gap-2 text-amber-300">
                                    <span>ความแรงสกิล</span>
                                    <span className="font-bold">ATK ×{Math.round(mult * 100)}%</span>
                                  </div>
                                  <div className="flex justify-between gap-2 text-slate-300">
                                    <span>ระยะโจมตี / คูลดาวน์</span>
                                    <span>{sk.range} ม. · {cd} วิ</span>
                                  </div>
                                </>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!canUpgrade}
                                onClick={() => handleUpgradeSkill(sk.id, 1)}
                                className="flex-1 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs disabled:opacity-35 cursor-pointer transition whitespace-nowrap"
                              >
                                {!lvReqMet
                                  ? `🔒 ต้องการ Lv.${sk.lv}`
                                  : !tierReqMet
                                  ? `🔒 ต้องเลื่อนคลาส ${sk.classTier}`
                                  : curLv === 0
                                  ? '✨ เรียนสกิล (1 SP)'
                                  : curLv >= MAX_SKILL_LEVEL
                                  ? `✅ สูงสุด Lv.${MAX_SKILL_LEVEL}`
                                  : '+1 ระดับ (1 SP)'}
                              </button>
                              {canUpgrade && P.sp >= 2 && curLv < MAX_SKILL_LEVEL - 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleUpgradeSkill(sk.id, MAX_SKILL_LEVEL - curLv)}
                                  className="px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer transition whitespace-nowrap"
                                >
                                  ⚡ Max
                                </button>
                              )}
                            </div>

                            {!isPassive && curLv > 0 && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAssigningSkillId(assigningSkillId === sk.id ? null : sk.id)
                                  }
                                  className={`flex-1 py-1.5 px-3 rounded-lg border text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                                    assigningSkillId === sk.id
                                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                                      : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-amber-400/60'
                                  }`}
                                >
                                  {assigningSkillId === sk.id ? '✕ ยกเลิก' : '📌 ติดตั้งลงบาร์ 1–8'}
                                </button>
                                {equippedIdx !== -1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleClearSlot(equippedIdx)}
                                    className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-rose-500/60 hover:text-rose-200 text-slate-300 text-xs font-bold cursor-pointer transition whitespace-nowrap"
                                  >
                                    ถอด
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    {/* Floating Pointer Hold-and-Drag Skill Ghost */}
                    {holdDragSkill && (() => {
                      const dragged = classSkills.find((s) => s.id === holdDragSkill.skillId);
                      if (!dragged) return null;
                      return (
                        <div
                          className="fixed z-[80] pointer-events-none -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-lg border-2 border-cyan-300 bg-[#0d182f]/95 shadow-2xl flex items-center justify-center"
                          style={{ left: holdDragSkill.x, top: holdDragSkill.y }}
                        >
                          <SkillIcon skill={dragged} classId={P.classId} size={30} />
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}

              {/* 3A. NPC BLACKSMITH (+15 GEAR ENHANCEMENT) */}
              {modal === 'npc_upgrade' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-amber-500/40 bg-gradient-to-r from-amber-950/35 to-[#080c16] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-amber-300">
                        🔨 ช่างตีเหล็กวอลแคน (เมืองอันเดอร์กราว)
                      </div>
                      <div className="text-[11px] text-slate-300 mt-0.5">
                        &ldquo;ส่งอุปกรณ์มาให้ข้าตีบวกได้เลย ตั้งแต่ +7 ขึ้นไปจะมีระบบเตือนก่อนยืนยันทุกครั้ง!&rdquo;
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-mono-num">
                      <span className="text-amber-300 font-bold">💰 {P.gold.toLocaleString()} G</span>
                      <span className="text-cyan-300 font-bold">💎 {P.st.toLocaleString()}</span>
                    </div>
                  </div>
                  <GearEnhancementPanel
                    player={P}
                    onEnhance={handleEnhanceGear}
                    onNotify={showToast}
                  />
                </div>
              )}

              {/* 3B. NPC MERCHANT SHOP (POTIONS 300G, STONES 500G, FASHION) */}
              {modal === 'npc_shop' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-cyan-500/40 bg-gradient-to-r from-cyan-950/35 to-[#080c16] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-cyan-300">
                        🛍️ แม่ค้าเอลาร่า (ร้านค้าเมืองอันเดอร์กราว)
                      </div>
                      <div className="text-[11px] text-slate-300 mt-0.5">
                        &ldquo;เตรียมโพชั่น เพชร และชุดแฟชั่นให้พร้อมก่อนออกลุยนอกเมืองนะ!&rdquo;
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
                      <span className="text-amber-300 font-bold">💰 {P.gold.toLocaleString()} G</span>
                      <span className="text-rose-300 font-bold">🧪 รวม {totalPotCount} (1:{potTiers.t1} / 2:{potTiers.t2} / 3:{potTiers.t3})</span>
                      <span className="text-cyan-300 font-bold">💎 {P.st.toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setShopTab('items')}
                      className={`py-2 px-1.5 rounded-lg border text-[11px] sm:text-xs font-bold cursor-pointer transition ${
                        shopTab === 'items'
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-800 bg-[#080c16] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      🧪 โพชั่น 3 ระดับ & 💎 เพชร
                    </button>
                    <button
                      type="button"
                      onClick={() => setShopTab('tickets')}
                      className={`py-2 px-1.5 rounded-lg border text-[11px] sm:text-xs font-bold cursor-pointer transition ${
                        shopTab === 'tickets'
                          ? 'border-purple-400 bg-purple-500/25 text-purple-200'
                          : 'border-slate-800 bg-[#080c16] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      🎫 ใบดันเจี้ยน ({DUNGEONS.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShopTab('fashion')}
                      className={`py-2 px-1.5 rounded-lg border text-[11px] sm:text-xs font-bold cursor-pointer transition ${
                        shopTab === 'fashion'
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-800 bg-[#080c16] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      👘 ชุดแฟชั่น ({FASHIONS.filter((f) => f.price > 0).length})
                    </button>
                  </div>

                  {shopTab === 'items' ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {POTION_TIERS.map((pt) => {
                          const ownedQty = potTiers[pt.key] || 0;
                          return (
                            <div
                              key={pt.tier}
                              className="rounded-xl border border-rose-500/35 bg-[#080c16] p-4 space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="font-bold text-sm text-rose-200">🧪 {pt.name}</div>
                                  <div className="text-[11px] text-slate-400 mt-0.5">
                                    ฟื้นฟู HP +{pt.heal.toLocaleString()} · คูลดาวน์ {POTION_COOLDOWN_SEC} วิ · มี {ownedQty}/999
                                  </div>
                                </div>
                                <span className="font-mono-num text-xs font-bold text-amber-300 shrink-0">
                                  {pt.price.toLocaleString()} G / 1
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                {[1, 5, 10, 50].map((qty) => {
                                  const cost = qty * pt.price;
                                  const disabled = P.gold < cost || ownedQty >= 999;
                                  return (
                                    <button
                                      key={qty}
                                      type="button"
                                      disabled={disabled}
                                      onClick={() =>
                                        setPendingPurchase({
                                          kind: 'potion',
                                          tier: pt.tier,
                                          qty,
                                          label: `${pt.name} ×${qty}`,
                                          goldCost: cost,
                                          diamondCost: 0,
                                        })
                                      }
                                      className="py-2 px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-xs font-mono-num font-bold text-rose-100 disabled:opacity-35 cursor-pointer transition"
                                    >
                                      ซื้อ ×{qty} ({cost.toLocaleString()}G)
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}

                        {/* Diamond (Upgrade Material) Card */}
                        <div className="rounded-xl border border-cyan-500/35 bg-[#080c16] p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-bold text-sm text-cyan-200">💎 เพชรอัพเกรด & แฟชั่น</div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                ใช้สำหรับตีบวกอุปกรณ์ +1 ถึง +15, ซื้อใบดันเจี้ยน และแฟชั่น T6+ · มี {P.st.toLocaleString()}
                              </div>
                            </div>
                            <span className="font-mono-num text-xs font-bold text-amber-300 shrink-0">
                              {STONE_SHOP_PRICE.toLocaleString()} G / 1
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {[1, 5, 10, 50].map((qty) => {
                              const cost = qty * STONE_SHOP_PRICE;
                              const disabled = P.gold < cost;
                              return (
                                <button
                                  key={qty}
                                  type="button"
                                  disabled={disabled}
                                  onClick={() =>
                                    setPendingPurchase({
                                      kind: 'stone',
                                      qty,
                                      label: `💎 เพชร ×${qty}`,
                                      goldCost: cost,
                                      diamondCost: 0,
                                    })
                                  }
                                  className="py-2 px-2.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-500/40 text-xs font-mono-num font-bold text-cyan-100 disabled:opacity-35 cursor-pointer transition"
                                >
                                  ซื้อ ×{qty} ({cost.toLocaleString()}G)
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShopTab('tickets')}
                        className="w-full rounded-xl border border-purple-500/45 bg-purple-950/30 hover:bg-purple-950/45 px-4 py-2.5 flex items-center justify-between gap-2 text-xs transition cursor-pointer"
                      >
                        <span className="font-bold text-purple-200">
                          🎫 ต้องการซื้อใบดันเจี้ยน? (ใช้ 💎 เพชรซื้อได้ครบทุกดันเจี้ยน)
                        </span>
                        <span className="text-cyan-300 font-bold shrink-0">เปิดแท็บใบดันเจี้ยน →</span>
                      </button>
                    </div>
                  ) : shopTab === 'tickets' ? (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-purple-500/35 bg-purple-950/25 px-3.5 py-2 text-[11px] text-purple-200">
                        🎫 ใช้ <strong>1 ใบ ต่อการเข้าดันเจี้ยน 1 รอบ</strong> · สุ่มดรอปฟรีจากมอนสเตอร์ทุกแผนที่ (โอกาส 2.5%) หรือซื้อด้วย 💎 เพชรที่นี่
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {DUNGEONS.map((dg) => {
                          const owned = Math.max(0, Math.floor(Number(P.dungeonTickets?.[dg.id]) || 0));
                          const zoneMap = MAPS[dg.mapIdx];
                          return (
                            <div
                              key={dg.id}
                              className="rounded-xl border border-purple-500/35 bg-[#0a0816] p-3.5 space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-bold text-sm text-purple-200 truncate">
                                    🎫 {dg.ticketName}
                                  </div>
                                  <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                                    เข้า {dg.name} (โซน {dg.mapIdx}: {zoneMap?.n} · Lv.{dg.entryLv}+ · CP แนะนำ {dg.recCp.toLocaleString()})
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="font-mono-num text-xs font-bold text-cyan-300">
                                    💎 {dg.ticketDiamondPrice} / 1
                                  </div>
                                  <div className="font-mono-num text-[10px] text-emerald-300">
                                    มี {owned} ใบ
                                  </div>
                                </div>
                              </div>
                              <div className="grid grid-cols-3 gap-1.5">
                                {[1, 5, 10].map((qty) => {
                                  const diamondCost = qty * dg.ticketDiamondPrice;
                                  const disabled = P.st < diamondCost || owned >= 999;
                                  return (
                                    <button
                                      key={qty}
                                      type="button"
                                      disabled={disabled}
                                      onClick={() =>
                                        setPendingPurchase({
                                          kind: 'ticket',
                                          dungeonId: dg.id,
                                          qty,
                                          label: `🎫 ${dg.ticketName} ×${qty}`,
                                          goldCost: 0,
                                          diamondCost,
                                        })
                                      }
                                      className="py-1.5 px-2 rounded-lg bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/40 text-[11px] font-mono-num font-bold text-purple-100 disabled:opacity-35 cursor-pointer transition"
                                    >
                                      ×{qty} (💎{diamondCost})
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {FASHIONS.filter((f) => f.price > 0).map((f, fIdx) => {
                        const classFash = getFashionForClass(f.id, P.classId);
                        const owned = P.ownedFash.includes(f.id);
                        const equipped = P.fashion === f.id;
                        const stoneNeed = f.stonePrice || 0;
                        const canAfford = P.gold >= f.price && P.st >= stoneNeed;
                        return (
                          <div
                            key={f.id}
                            className={`rounded-lg border p-4 space-y-2 ${
                              equipped
                                ? 'border-amber-400 bg-[#15192b]'
                                : 'border-slate-800 bg-[#080c16]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="font-bold text-slate-100">
                                <span className="text-[11px] font-mono-num text-amber-300/90 mr-1.5">
                                  T{fIdx + 2}
                                </span>
                                {classFash.name}
                              </div>
                              <div
                                className="w-5 h-5 rounded border border-white/40 shrink-0"
                                style={{ backgroundColor: `#${classFash.arm.toString(16).padStart(6, '0')}` }}
                              />
                            </div>
                            <div className="text-xs font-mono-num text-cyan-300">
                              โบนัส: STR +{f.bonus.str.toLocaleString()} · AGI +{f.bonus.agi.toLocaleString()} · INT +{f.bonus.acc.toLocaleString()}
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-2">
                              <span
                                className={`text-xs font-mono-num ${
                                  owned
                                    ? 'text-emerald-300'
                                    : canAfford
                                    ? 'text-amber-300'
                                    : 'text-rose-300'
                                }`}
                              >
                                {owned ? (
                                  'ครอบครองแล้ว'
                                ) : (
                                  <>
                                    {f.price.toLocaleString()} G
                                    {stoneNeed > 0 && (
                                      <span className="text-cyan-300 ml-1.5">
                                        + 💎 {stoneNeed.toLocaleString()} เพชร
                                      </span>
                                    )}
                                  </>
                                )}
                              </span>
                              <button
                                type="button"
                                disabled={equipped || (!owned && !canAfford)}
                                onClick={() => {
                                  if (owned) {
                                    handleBuyFashion(f.id);
                                  } else {
                                    setPendingPurchase({
                                      kind: 'fashion',
                                      fashId: f.id,
                                      label: `👘 ชุดแฟชั่น ${classFash.name}`,
                                      goldCost: f.price,
                                      diamondCost: stoneNeed,
                                    });
                                  }
                                }}
                                className={`px-3.5 py-1.5 rounded-md text-xs font-bold cursor-pointer disabled:opacity-45 shrink-0 ${
                                  equipped
                                    ? 'bg-emerald-900/60 text-emerald-200 cursor-default'
                                    : owned
                                    ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                                    : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                }`}
                              >
                                {equipped ? 'กำลังสวมใส่' : owned ? 'สวมใส่' : 'ซื้อ & สวมใส่'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 4. FASHION WARDROBE (EQUIP-ONLY FOR OWNED SETS) */}
              {modal === 'fashion' && (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-[#080c16] px-4 py-2.5 text-xs">
                      <span className="text-slate-300">
                        ครอบครอง <strong className="text-amber-300 font-mono-num">{totalFashBonus.count}/{FASHIONS.length}</strong> ชุด · สวมใส่ชุดที่มีได้ทันที
                      </span>
                      <span className="text-[11px] text-cyan-300">
                        🛍️ ซื้อชุดใหม่ได้ที่ NPC แม่ค้าเอลาร่า (เมืองอันเดอร์กราว)
                      </span>
                    </div>
                    <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/20 px-4 py-2 text-xs font-mono-num text-emerald-300 flex flex-wrap items-center justify-between gap-2">
                      <span>✨ โบนัสสะสมถาวรจากชุดแฟชั่นทั้งหมดที่มี ({totalFashBonus.count} ชุด)</span>
                      <span className="font-bold">
                        STR +{totalFashBonus.str.toLocaleString()} · AGI +{totalFashBonus.agi.toLocaleString()} · INT +
                        {totalFashBonus.acc.toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {FASHIONS.map((f, fIdx) => {
                      const classFash = getFashionForClass(f.id, P.classId);
                      const owned = P.ownedFash.includes(f.id);
                      const equipped = P.fashion === f.id;
                      const stoneNeed = f.stonePrice || 0;
                      return (
                        <div
                          key={f.id}
                          className={`rounded-lg border p-4 space-y-2 ${
                            equipped
                              ? 'border-amber-400 bg-[#15192b]'
                              : owned
                              ? 'border-slate-700 bg-[#080c16]'
                              : 'border-slate-800/70 bg-[#060911] opacity-70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="font-bold text-slate-100">
                              <span className="text-[11px] font-mono-num text-amber-300/90 mr-1.5">
                                T{fIdx + 1}
                              </span>
                              {classFash.name}
                            </div>
                            <div
                              className="w-5 h-5 rounded border border-white/40 shrink-0"
                              style={{ backgroundColor: `#${classFash.arm.toString(16).padStart(6, '0')}` }}
                            />
                          </div>
                          <div className="text-xs font-mono-num text-cyan-300">
                            {f.bonus.str === 0 && f.bonus.agi === 0 && f.bonus.acc === 0
                              ? 'ไม่มีสเตตัสเพิ่มเติม (ชุดแฟชั่นตกแต่ง)'
                              : `โบนัส: STR +${f.bonus.str.toLocaleString()} · AGI +${f.bonus.agi.toLocaleString()} · INT +${f.bonus.acc.toLocaleString()}`}
                          </div>
                          <div className="flex items-center justify-between pt-2">
                            <span
                              className={`text-xs font-mono-num ${
                                owned ? 'text-emerald-300' : 'text-slate-400'
                              }`}
                            >
                              {owned
                                ? '✅ ครอบครองแล้ว'
                                : `🔒 ร้าน NPC (${f.price.toLocaleString()} G${
                                    stoneNeed > 0 ? ` + 💎 ${stoneNeed.toLocaleString()} เพชร` : ''
                                  })`}
                            </span>
                            <button
                              type="button"
                              disabled={equipped || !owned}
                              onClick={() => handleFashionAction(f.id)}
                              className={`px-3.5 py-1.5 rounded-md text-xs font-bold ${
                                equipped
                                  ? 'bg-emerald-900/60 text-emerald-200 cursor-default'
                                  : owned
                                  ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 cursor-pointer'
                                  : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              {equipped ? 'กำลังสวมใส่' : owned ? 'สวมใส่' : 'ยังไม่ครอบครอง'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 5. WORLD MAP (UNDERGROUND TOWN + HUNTING ZONES + DUNGEONS) */}
              {modal === 'map' && (
                <div className="space-y-3">
                  <div className="rounded-lg border border-cyan-500/35 bg-cyan-950/25 px-3.5 py-2 text-xs text-cyan-200 space-y-1">
                    <div>
                      🚪 ประตูมิติ 5 ทิศในเมืองอันเดอร์กราว (4 มุมเมือง + ประตูลานประลองทิศใต้) เปิดเข้าสู่ดินแดนต่างๆ ได้ตั้งแต่ Lv.1 — <strong className="text-rose-300">ลานประลองอยู่บนสุด (PvP อิสระทุกเซิร์ฟ)</strong>
                    </div>
                    <div className="text-purple-300 font-semibold">
                      ⛩️ ดันเจี้ยนพิเศษ {DUNGEONS.length} แห่ง (5 เวฟ + บอสดันเจี้ยน · การันตีดรอป 💎 1–2 เพชร/ตัว) ตั้งอยู่ที่โซน 2 (Lv.15+), โซน 4 (Lv.30+), โซน 7 (Lv.45+), โซน 9 (Lv.50+), โซน 10 (Lv.70+), โซน 11 (Lv.80+) และ โซน 12 (Lv.90+)
                    </div>
                    {dungeonState?.active && (
                      <div className="text-amber-300 font-bold">
                        ⚠️ กำลังอยู่ในดันเจี้ยน — ไม่สามารถวาปข้ามแผนที่ได้จนกว่าจะออกจากดันเจี้ยน
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      ARENA_MAP_INDEX,
                      ...MAPS.map((_, i) => i).filter((i) => i !== ARENA_MAP_INDEX),
                    ].map((idx) => {
                      const m = MAPS[idx];
                      const open = engineRef.current
                        ? engineRef.current.mapOpen(idx)
                        : idx === 0 || (P.visitedMaps || [0]).includes(idx);
                      const current = P.map === idx;
                      const bossBonusPct = m.isTown || m.isArena ? 0 : Math.round((getBossRewardMult(idx) - 1) * 100);
                      const dg = getDungeonByMapIdx(idx);
                      const mapRecCp = getMapRecommendedCp(idx);
                      const mapReadiness = getCpReadinessInfo(P.cp, mapRecCp);
                      const dgReadiness = dg ? getCpReadinessInfo(P.cp, dg.recCp) : null;
                      return (
                        <div
                          key={m.n}
                          className={`rounded-lg border p-3.5 flex items-center justify-between gap-3 ${
                            current
                              ? 'border-emerald-400 bg-emerald-950/20'
                              : m.isTown
                              ? 'border-amber-500/40 bg-[#121628]'
                              : m.isArena
                              ? 'border-rose-500/45 bg-[#1b0e15]'
                              : dg
                              ? 'border-purple-500/45 bg-[#0e0b1a]'
                              : 'border-slate-800 bg-[#080c16]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-100 text-sm truncate flex items-center gap-1.5 flex-wrap">
                              <span>
                                {m.isTown
                                  ? `🏠 ${m.n}`
                                  : m.isArena
                                  ? `⚔️ ลานประลอง: ${m.n}`
                                  : `โซน ${idx > 14 ? idx - 1 : idx}. ${m.n}`}
                              </span>
                              <span className="font-mono-num text-xs text-amber-300">
                                {m.isTown ? 'เขตปลอดภัย' : m.isArena ? 'PvP อิสระ' : `Lv.${m.lv}+`}
                              </span>
                              {dg && dgReadiness && (
                                <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-purple-950/90 border border-purple-400/50 text-purple-200">
                                  ⛩️ ดัน Lv.{dg.entryLv}+ · CP {dg.recCp.toLocaleString()} ({dgReadiness.labelTh})
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                              {m.isTown
                                ? 'ปลอดมอนเตอร์ · NPC ตีบวก & ร้านค้า · ประตู 5 ทิศรอบเมือง'
                                : m.isArena
                                ? '⚔️ ลานประลอง · PvP อิสระทุกเซิร์ฟ · บอสเกิดตามคำสั่ง GM'
                                : `มอน: ${m.mn} · บอส: ${m.bn} (+${bossBonusPct}%) · เคลียร์ ${P.clr[idx] || 0}`}
                            </div>
                            {!m.isTown && mapRecCp > 0 && (
                              <div className="flex items-center gap-1.5 flex-wrap text-[10px] mt-1 font-mono-num">
                                <span className="text-cyan-300 font-semibold">
                                  ⚔️ CP แนะนำ: {mapRecCp.toLocaleString()}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded border font-sans font-bold ${mapReadiness.badgeClass}`}>
                                  {mapReadiness.labelTh}
                                </span>
                              </div>
                            )}
                            {!m.isTown && !m.isArena && bossStatusMap[idx] && (
                              <div className="text-[10px] mt-0.5 font-mono-num">
                                {!bossStatusMap[idx].alive && bossStatusMap[idx].respawnAt > nowTick ? (
                                  (() => {
                                    const sec = Math.max(0, Math.ceil((bossStatusMap[idx].respawnAt - nowTick) / 1000));
                                    return (
                                      <span className="text-amber-300">
                                        ⏳ บอสเกิดใหม่ใน {String(Math.floor(sec / 60)).padStart(2, '0')}:
                                        {String(sec % 60).padStart(2, '0')}
                                      </span>
                                    );
                                  })()
                                ) : (
                                  <span className="text-rose-300 font-semibold">👑 บอสประจำโซนพร้อมรบ</span>
                                )}
                              </div>
                            )}
                            <div
                              className={`text-[10px] mt-0.5 font-semibold ${
                                open ? 'text-emerald-300' : 'text-amber-300/90'
                              }`}
                            >
                              {open ? '✅ ปลดล็อกจุดวาปแล้ว' : '🚪 ต้องเดินผ่านประตูมิติก่อน'}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!open || current || Boolean(dungeonState?.active)}
                            onClick={() => requestConfirmAction({ type: 'warp', mapIdx: idx })}
                            className="px-3 py-1.5 rounded-md bg-cyan-500 text-slate-950 font-bold text-xs disabled:opacity-35 cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            {current ? 'อยู่ที่นี่' : open ? 'วาปเลย' : '🔒 ล็อก'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 6. AUTO SETTINGS (8-SLOT SKILL TOGGLES) */}
              {modal === 'auto' && (
                <div className="space-y-4 text-xs">
                  <div className="rounded-lg border border-slate-800 bg-[#080c16] p-4 space-y-3">
                    <div className="flex justify-between font-bold text-slate-200">
                      <span>รัศมีการค้นหาเป้าหมายอัตโนมัติ</span>
                      <span className="font-mono-num text-amber-300">{P.auto.range} เมตร</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={24}
                      value={P.auto.range}
                      onChange={(e) => handleAutoConfigChange({ range: Number(e.target.value) })}
                      className="w-full accent-amber-400"
                    />
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#080c16] p-4 space-y-2">
                    <div className="font-bold text-slate-200">เป้าหมายออโต้</div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'mobs', label: 'มอนสเตอร์เท่านั้น' },
                          { id: 'players', label: 'ผู้เล่นเท่านั้น (PvP)' },
                          { id: 'all', label: 'ทั้งหมด' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleAutoConfigChange({ mode: m.id })}
                          className={`py-2 rounded-md border font-semibold cursor-pointer ${
                            P.auto.mode === m.id
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-700 bg-slate-800 text-slate-300'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#080c16] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-200">
                          เปิดใช้งานสกิลอัตโนมัติ (สูงสุด 5 หน้า · 40 ช่อง)
                        </div>
                        <div className="text-[11px] text-cyan-300/90">
                          ระบบออโต้จะตรวจทุกหน้า (หน้า 1–5) และเลือกสกิลที่มีพลังสูงๆ ไว้หน้าแรก &amp; ร่ายก่อนเสมอ
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyRecommendedBar}
                        className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-[11px] font-bold hover:brightness-110 active:scale-95 transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        ⚡ จัดสกิลพลังสูงไว้หน้าแรก
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setActiveSkillPage((p) => (p - 1 + SKILL_BAR_PAGES) % SKILL_BAR_PAGES)}
                          className="px-2 py-1 rounded border border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400 cursor-pointer text-[11px] font-bold"
                        >
                          ◀
                        </button>
                        {Array.from({ length: SKILL_BAR_PAGES }).map((_, pIdx) => {
                          const start = pIdx * SKILL_BAR_SIZE;
                          const end = start + SKILL_BAR_SIZE;
                          let onCnt = 0;
                          let filledCnt = 0;
                          for (let k = start; k < end; k++) {
                            if (P.bar[k]) {
                              filledCnt++;
                              if (safeAutoMask[k] === '1') onCnt++;
                            }
                          }
                          return (
                            <button
                              key={pIdx}
                              type="button"
                              onClick={() => setActiveSkillPage(pIdx)}
                              className={`px-2.5 py-1 rounded border font-mono-num text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                                activeSkillPage === pIdx
                                  ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                              }`}
                            >
                              หน้า {pIdx + 1} ({onCnt}/{filledCnt})
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setActiveSkillPage((p) => (p + 1) % SKILL_BAR_PAGES)}
                          className="px-2 py-1 rounded border border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400 cursor-pointer text-[11px] font-bold"
                        >
                          ▶
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const start = activeSkillPage * SKILL_BAR_SIZE;
                          const arr = safeAutoMask.split('');
                          const allOn = arr.slice(start, start + SKILL_BAR_SIZE).every((c) => c === '1');
                          for (let k = start; k < start + SKILL_BAR_SIZE; k++) {
                            arr[k] = allOn ? '0' : '1';
                          }
                          handleAutoConfigChange({ mask: arr.join('') });
                        }}
                        className="px-2.5 py-1 rounded border border-slate-700 bg-slate-900 hover:border-emerald-400 text-[10px] font-bold text-slate-200 cursor-pointer whitespace-nowrap"
                      >
                        สลับทั้งหน้า {activeSkillPage + 1}
                      </button>
                    </div>

                    <div className="overflow-hidden">
                      <div
                        className="flex transition-transform duration-200 ease-out"
                        style={{ transform: `translateX(-${activeSkillPage * 100}%)` }}
                      >
                        {Array.from({ length: SKILL_BAR_PAGES }).map((_, pIdx) => (
                          <div key={pIdx} className="w-full shrink-0 grid grid-cols-4 sm:grid-cols-8 gap-2">
                            {Array.from({ length: SKILL_BAR_SIZE }).map((__, localIdx) => {
                              const idx = pIdx * SKILL_BAR_SIZE + localIdx;
                              const on = safeAutoMask[idx] === '1';
                              const sId = P.bar[idx];
                              const sk = sId ? classSkills.find((s) => s.id === sId) : null;
                              const multPct = sk && sk.category === 'attack' ? Math.round(skillDmgMultOf(sk, P) * 100) : 0;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => {
                                    const arr = safeAutoMask.split('');
                                    arr[idx] = on ? '0' : '1';
                                    handleAutoConfigChange({ mask: arr.join('') });
                                  }}
                                  className={`p-2 rounded-lg border flex flex-col items-center gap-1 cursor-pointer ${
                                    on
                                      ? 'border-emerald-400 bg-emerald-950/45'
                                      : 'border-slate-800 bg-slate-950 opacity-55'
                                  }`}
                                >
                                  {sk ? (
                                    <SkillIcon skill={sk} classId={P.classId} size={24} />
                                  ) : (
                                    <span className="text-sm text-slate-600">·</span>
                                  )}
                                  <div className="text-[9px] font-mono-num font-bold text-slate-200 leading-none">
                                    {sk ? (sk.category === 'buff' ? 'BUFF' : `×${multPct}%`) : 'ว่าง'}
                                  </div>
                                  <div className="text-[10px] font-mono-num font-bold">
                                    {slotHotkeyLabel(localIdx)} · {on ? 'ON' : 'OFF'}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#080c16] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-200">ดื่มโพชั่นอัตโนมัติ</span>
                      <button
                        type="button"
                        onClick={() => handleAutoConfigChange({ potOn: P.auto.potOn ? 0 : 1 })}
                        className={`px-3 py-1 rounded-md font-bold cursor-pointer ${
                          P.auto.potOn ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {P.auto.potOn ? 'เปิดใช้งาน' : 'ปิดอยู่'}
                      </button>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>ใช้โพชั่นเมื่อ HP ต่ำกว่า</span>
                      <span className="font-mono-num text-rose-300">{P.auto.potPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={90}
                      step={5}
                      value={P.auto.potPct}
                      onChange={(e) => handleAutoConfigChange({ potPct: Number(e.target.value) })}
                      className="w-full accent-rose-400"
                    />
                  </div>
                </div>
              )}

              {/* 7. UNIFIED LEADERBOARD (CLASS + PVP + WEALTH GOLD & DIAMONDS) */}
              {modal === 'leaderboard' && (() => {
                const activeRows =
                  lbScope === 'pvp'
                    ? rankings.byPvp
                    : lbScope === 'gold'
                    ? rankings.byGold
                    : lbScope === 'diamonds'
                    ? rankings.byDiamonds
                    : lbScope === 'swordsman'
                    ? rankings.byClass.swordsman
                    : lbScope === 'mage'
                    ? rankings.byClass.mage
                    : lbScope === 'assassin'
                    ? rankings.byClass.assassin
                    : rankings.all;
                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                      <span>
                        {lbScope === 'pvp'
                          ? 'จัดอันดับคะแนน PvP Kill สูงสุดรวมทุกเซิร์ฟเวอร์ (1 Kill = +1 คะแนน · สูงสุด 50 อันดับ)'
                          : lbScope === 'gold'
                          ? 'จัดอันดับเศรษฐีเงิน Gold สูงสุดรวมทุกเซิร์ฟเวอร์ (สูงสุด 50 อันดับ)'
                          : lbScope === 'diamonds'
                          ? 'จัดอันดับเศรษฐีเพชรสูงสุดรวมทุกเซิร์ฟเวอร์ (สูงสุด 50 อันดับ)'
                          : 'จัดอันดับพลังรบ เลเวล และชื่อตัวละครรวมทุกเซิร์ฟเวอร์ (สูงสุด 50 อันดับ)'}
                      </span>
                      <span className="font-mono-num text-amber-300 font-bold">
                        {activeRows.length} / 50
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'all', label: '🌐 รวมทั้งหมด (50)', classId: null },
                          { id: 'swordsman', label: 'อัศวินดาบ (50)', classId: 'swordsman' as ClassId },
                          { id: 'mage', label: 'จอมเวทย์ (50)', classId: 'mage' as ClassId },
                          { id: 'assassin', label: 'นักฆ่าเงา (50)', classId: 'assassin' as ClassId },
                          { id: 'pvp', label: '⚔️ PvP Kill (50)', classId: null },
                          { id: 'gold', label: '💰 มั่งคั่งเงิน (50)', classId: null },
                          { id: 'diamonds', label: '💎 มั่งคั่งเพชร (50)', classId: null },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setLbScope(tab.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                            lbScope === tab.id
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-800 bg-[#080c16] text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          {tab.classId && <ClassIcon classId={tab.classId} size={14} />}
                          <span>{tab.label}</span>
                        </button>
                      ))}
                    </div>

                    {activeRows.length === 0 ? (
                      <div className="rounded-lg border border-slate-800 bg-[#080c16] p-6 text-center text-xs text-slate-400">
                        ยังไม่มีข้อมูลอันดับในหมวดนี้
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-[52vh] overflow-y-auto pr-1">
                        {activeRows.map((row, idx) => {
                          const cId = row.classId || 'swordsman';
                          const cName = CLASSES[cId].nameTh;
                          return (
                            <div
                              key={row.entryKey || `${row.uid}_s${row.slotIndex ?? 0}`}
                              className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#080c16] px-3.5 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`font-mono-num font-bold w-7 shrink-0 ${
                                    idx === 0
                                      ? 'text-amber-300'
                                      : idx === 1
                                      ? 'text-slate-200'
                                      : idx === 2
                                      ? 'text-orange-300'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  #{idx + 1}
                                </span>
                                <span className="w-6 h-6 rounded border border-slate-700 bg-[#0c111d] flex items-center justify-center text-slate-100 shrink-0">
                                  <ClassIcon classId={cId} size={16} />
                                </span>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-100 truncate">{row.user}</div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {cName} · Lv.{row.lv}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-3 font-mono-num shrink-0">
                                {lbScope === 'pvp' ? (
                                  <span className="text-rose-300 font-bold">
                                    ⚔️ {(row.pvpKills ?? 0).toLocaleString()} คะแนน
                                  </span>
                                ) : lbScope === 'gold' ? (
                                  <span className="text-amber-300 font-bold">
                                    💰 {(row.gold ?? 0).toLocaleString()} G
                                  </span>
                                ) : lbScope === 'diamonds' ? (
                                  <span className="text-cyan-300 font-bold">
                                    💎 {(row.st ?? 0).toLocaleString()} เพชร
                                  </span>
                                ) : (
                                  <>
                                    <span>Lv.{row.lv}</span>
                                    <span className="text-cyan-300 font-bold">
                                      CP {row.cp.toLocaleString()}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 8. SERVER SWITCH & CHARACTER LOBBY */}
              {modal === 'server' && (() => {
                const sl1M =
                  serverId === 'SL-1'
                    ? liveServerMultipliers
                    : runtimeMultipliers?.['SL-1'] || { expMult: 0.75, goldMult: 0.75, diamondMult: 0.7, petExpMult: 1 };
                const sl2M =
                  serverId === 'SL-2'
                    ? liveServerMultipliers
                    : runtimeMultipliers?.['SL-2'] || { expMult: 1.35, goldMult: 1.35, diamondMult: 1.25, petExpMult: 1 };
                return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={serverId === 'SL-1'}
                      onClick={() => requestConfirmAction({ type: 'server', serverId: 'SL-1' })}
                      className="text-left rounded-lg border border-emerald-500/40 bg-[#0a131c] p-4 disabled:opacity-50 cursor-pointer"
                    >
                      <div className="font-display font-bold text-emerald-300">
                        SL-1 · Safe Zone ({sl1Count}/{SERVER_CAP})
                      </div>
                      <div className="text-xs text-slate-300 mt-1 font-mono-num">
                        ฟาร์มปลอดภัย ไร้ PvP · EXP ×{sl1M.expMult} · เงิน ×{sl1M.goldMult} · เพชร ×{sl1M.diamondMult} · Pet ×{sl1M.petExpMult ?? 1}
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={serverId === 'SL-2'}
                      onClick={() => requestConfirmAction({ type: 'server', serverId: 'SL-2' })}
                      className="text-left rounded-lg border border-rose-500/40 bg-[#170c14] p-4 disabled:opacity-50 cursor-pointer"
                    >
                      <div className="font-display font-bold text-rose-300">
                        SL-2 · PvP Hardcore ({sl2Count}/{SERVER_CAP})
                      </div>
                      <div className="text-xs text-slate-300 mt-1 font-mono-num">
                        PvP อิสระทุกแผนที่ · EXP ×{sl2M.expMult} · เงิน ×{sl2M.goldMult} · เพชร ×{sl2M.diamondMult} · Pet ×{sl2M.petExpMult ?? 1}
                      </div>
                    </button>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-200">
                        ผู้เล่นออนไลน์ใน {serverId} ({(serverId === 'SL-2' ? sl2Online : sl1Online).length} คน)
                      </span>
                      <span className="text-emerald-300">
                        แผนที่เดียวกัน:{' '}
                        {(serverId === 'SL-2' ? sl2Online : sl1Online).filter(
                          (op) => op.map === MAPS[P.map]?.n
                        ).length}{' '}
                        คน
                      </span>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                      {(serverId === 'SL-2' ? sl2Online : sl1Online).length === 0 ? (
                        <div className="text-xs text-slate-400 py-2 text-center">
                          กำลังเชื่อมต่อข้อมูลผู้เล่นในเซิร์ฟเวอร์...
                        </div>
                      ) : (
                        (serverId === 'SL-2' ? sl2Online : sl1Online).map((op) => {
                          const isSameMap = op.map === MAPS[P.map]?.n;
                          return (
                            <div
                              key={op.uid}
                              className={`flex items-center justify-between rounded px-2.5 py-1.5 text-xs border ${
                                op.uid === uid
                                  ? 'border-amber-400/50 bg-amber-500/10 text-amber-100'
                                  : isSameMap
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-slate-100'
                                    : 'border-slate-800 bg-slate-900/60 text-slate-300'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-slate-100 shrink-0">
                                  <ClassIcon classId={op.classId} size={15} />
                                </span>
                                <span className="font-semibold truncate">
                                  {op.name}
                                  {op.uid === uid ? ' (คุณ)' : ''}
                                </span>
                                <span className="font-mono-num text-[11px] text-amber-300">
                                  Lv.{op.lv}
                                </span>
                              </div>
                              <span
                                className={`text-[11px] shrink-0 ml-2 ${
                                  isSameMap ? 'text-emerald-300 font-semibold' : 'text-slate-400'
                                }`}
                              >
                                {isSameMap ? `📍 ${op.map}` : op.map}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => requestConfirmAction({ type: 'lobby' })}
                    className="w-full py-3 rounded-lg border border-amber-400/50 bg-amber-500/15 text-amber-200 font-bold text-sm cursor-pointer"
                  >
                    👥 เปิดหน้าเลือก/สร้างตัวละคร (3 ตัวละครต่อไอดี)
                  </button>
                </div>
                );
              })()}

              {/* 8B. GAME SETTINGS & AUDIO VOLUME MODAL */}
              {modal === 'settings' && (
                <div className="space-y-4">
                  {/* Combat & Game SFX Volume */}
                  <div className="rounded-xl border border-amber-400/40 bg-[#080d18] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-display text-sm sm:text-base font-bold text-amber-300">
                          🔊 เสียงโจมตี & เอฟเฟคสกิลในเกม
                        </div>
                        <div className="text-xs text-slate-400">
                          ปรับความดังเสียงฟันดาบ ร่ายเวทย์ สกิล เก็บของ และแจ้งเตือนต่างๆ
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 font-mono-num text-xs font-bold text-amber-300">
                          {soundOn ? `${sfxVol}%` : 'ปิดเสียง'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextOn = !soundOn;
                            setSoundOn(nextOn);
                            engineRef.current?.setAudioSettings({ sfxEnabled: nextOn });
                          }}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                            soundOn
                              ? 'border-emerald-400/60 bg-emerald-950/50 text-emerald-200'
                              : 'border-rose-500/60 bg-rose-950/50 text-rose-200'
                          }`}
                        >
                          {soundOn ? 'เปิดอยู่' : 'ปิดอยู่'}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const next = Math.max(0, sfxVol - 10);
                          setSfxVol(next);
                          setSoundOn(next > 0);
                          engineRef.current?.setAudioSettings({ sfxVol: next, sfxEnabled: next > 0 });
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 hover:border-amber-400 cursor-pointer"
                      >
                        -10%
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={soundOn ? sfxVol : 0}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          setSfxVol(val);
                          setSoundOn(val > 0);
                          engineRef.current?.setAudioSettings({ sfxVol: val, sfxEnabled: val > 0 });
                        }}
                        className="flex-1 accent-amber-400 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = Math.min(100, sfxVol + 10);
                          setSfxVol(next);
                          setSoundOn(true);
                          engineRef.current?.setAudioSettings({ sfxVol: next, sfxEnabled: true });
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 hover:border-amber-400 cursor-pointer"
                      >
                        +10%
                      </button>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => sfx('swing', P.classId)}
                        className="px-3.5 py-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 text-xs font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                      >
                        ⚔️ ทดสอบเสียงโจมตี ({clsDef.nameTh})
                      </button>
                    </div>
                  </div>

                  {/* Background Music (BGM) Volume */}
                  <div className="rounded-xl border border-cyan-400/40 bg-[#080d18] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-display text-sm sm:text-base font-bold text-cyan-300">
                          🎵 เสียงเพลงประกอบฉาก & ดันเจี้ยน (BGM)
                        </div>
                        <div className="text-xs text-slate-400">
                          ปรับระดับความดังเพลงประกอบทุกแผนที่และเพลงในดันเจี้ยนแบบเรียลไทม์
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 font-mono-num text-xs font-bold text-cyan-300">
                          {bgmVol}%
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = bgmVol > 0 ? 0 : 40;
                            setBgmVol(next);
                            engineRef.current?.setAudioSettings({ bgmVol: next });
                          }}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                            bgmVol > 0
                              ? 'border-cyan-400/60 bg-cyan-950/50 text-cyan-200'
                              : 'border-rose-500/60 bg-rose-950/50 text-rose-200'
                          }`}
                        >
                          {bgmVol > 0 ? 'ปิดเพลง' : 'เปิดเพลง (40%)'}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const next = Math.max(0, bgmVol - 10);
                          setBgmVol(next);
                          engineRef.current?.setAudioSettings({ bgmVol: next });
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 hover:border-cyan-400 cursor-pointer"
                      >
                        -10%
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={bgmVol}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                          setBgmVol(val);
                          engineRef.current?.setAudioSettings({ bgmVol: val });
                        }}
                        className="flex-1 accent-cyan-400 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = Math.min(100, bgmVol + 10);
                          setBgmVol(next);
                          engineRef.current?.setAudioSettings({ bgmVol: next });
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 hover:border-cyan-400 cursor-pointer"
                      >
                        +10%
                      </button>
                    </div>
                  </div>

                  {/* Display & Camera Options */}
                  <div className="rounded-xl border border-slate-800 bg-[#080c16] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3.5 py-3">
                      <div>
                        <div className="text-xs font-bold text-slate-200">🌦️ เอฟเฟคสภาพอากาศ</div>
                        <div className="text-[11px] text-slate-400">ฝน หิมะ และละอองเวทย์ในฉาก</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !envFxOn;
                          setEnvFxOn(next);
                          engineRef.current?.setEnvFxEnabled(next);
                          showToast(next ? '🌦️ เปิดเอฟเฟคสภาพอากาศแล้ว' : '☁️ ปิดเอฟเฟคสภาพอากาศแล้ว');
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                          envFxOn
                            ? 'border-emerald-400/60 bg-emerald-950/50 text-emerald-200'
                            : 'border-slate-700 bg-slate-900 text-slate-300'
                        }`}
                      >
                        {envFxOn ? 'เปิด' : 'ปิด'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3.5 py-3">
                      <div>
                        <div className="text-xs font-bold text-slate-200">📷 ระยะมุมกล้อง</div>
                        <div className="text-[11px] font-mono-num text-slate-400">
                          ซูมปัจจุบัน ×{Number(P.settings?.zoom || 1).toFixed(2)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => engineRef.current?.adjZoom(-2)}
                          className="px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 hover:border-amber-400 cursor-pointer"
                        >
                          เข้า
                        </button>
                        <button
                          type="button"
                          onClick={() => engineRef.current?.adjZoom(2)}
                          className="px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-xs font-bold text-slate-200 hover:border-amber-400 cursor-pointer"
                        >
                          ออก
                        </button>
                      </div>
                    </div>

                    {isFullscreenSupported() && (
                      <div className="sm:col-span-2 flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3.5 py-3">
                        <div>
                          <div className="text-xs font-bold text-slate-200">🖥️ โหมดเต็มจอ (Fullscreen)</div>
                          <div className="text-[11px] text-slate-400">แสดงเกมเต็มหน้าจอเพื่อให้มองเห็นฉากและปุ่มสกิลชัดเจน</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleGameFullscreen()}
                          className={`px-3.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                            isFullscreen
                              ? 'border-cyan-400/60 bg-cyan-950/50 text-cyan-200'
                              : 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                          }`}
                        >
                          {isFullscreen ? '🗗 ออกจากเต็มจอ' : '🖥️ เปิดเต็มจอ'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 9. DRAGON PET COMPANION MODAL */}
              {modal === 'pet' && (() => {
                const pet = normPetData(P.pet);
                const petTier = getPetClassTier(pet.lv);
                const unlockedSlots = getPetUnlockedSlotCount(pet.lv);
                const reqExp = petNeedExp(pet.lv);
                const petPct = pet.lv >= PET_MAX_LEVEL ? 100 : Math.min(100, Math.round((pet.exp / reqExp) * 100));
                const effectiveRollGroup: PetOptionGroup = pet.freeRollsLeft > 0 ? 'all' : petOptionTab;
                const rerollCost = getPetRerollDiamondCost(pet, effectiveRollGroup);
                const petExpRate = Math.max(0.1, Number(liveServerMultipliers.petExpMult) || 1);

                const groupKeys: ('c1' | 'c2' | 'c3' | 'sp50')[] = ['c1', 'c2', 'c3', 'sp50'];
                const activeGroupRange =
                  petOptionTab === 'all'
                    ? { start: 0, count: unlockedSlots, reqLv: 1, labelTh: `ทั้งหมด (${unlockedSlots}/${PET_TOTAL_SLOTS} ช่อง)` }
                    : PET_OPTION_GROUP_RANGES[petOptionTab];
                const sliceStart = petOptionTab === 'all' ? 0 : activeGroupRange.start;
                const sliceEnd =
                  petOptionTab === 'all'
                    ? unlockedSlots
                    : Math.min(unlockedSlots, activeGroupRange.start + activeGroupRange.count);
                const sliceLockedCount =
                  sliceEnd > sliceStart
                    ? pet.options.slice(sliceStart, sliceEnd).filter((o) => o?.locked).length
                    : 0;
                const sliceAllLocked = sliceEnd > sliceStart && sliceLockedCount >= sliceEnd - sliceStart;
                const selectedSectionUnlocked = petOptionTab === 'all' ? unlockedSlots > 0 : unlockedSlots > activeGroupRange.start;

                if (!pet.acquired) {
                  return (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-purple-500/45 bg-gradient-to-br from-[#161029] via-[#0e1526] to-[#080c16] p-5 space-y-3 text-center">
                        <div className="text-4xl">🐉</div>
                        <h4 className="font-display text-lg font-bold text-white">
                          คู่หูมังกรตัวน้อย (ยังไม่ได้รับ)
                        </h4>
                        <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
                          เมื่อตัวละครถึง <strong className="text-amber-300">Lv.{PET_UNLOCK_PLAYER_LV}+</strong>{' '}
                          สามารถไปรับเควสคู่หูมังกรได้ที่ <strong className="text-purple-300">NPC หน้าปราสาทเมืองอันเดอร์กราว</strong>
                          เพื่อปลดล็อกมังกรตัวน้อยที่ช่วยเดินเก็บไอเทมดร็อปให้อัตโนมัติ พร้อมระบบออฟชั่นทั้ง 3 คลาส + โบนัส Lv.50 รวม {PET_TOTAL_SLOTS} ช่อง!
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px] pt-2 text-left">
                          <div className="rounded-lg border border-slate-800 bg-[#080c16] p-3">
                            <div className="font-bold text-emerald-300">คลาส 1 · Lv.1+</div>
                            <div className="text-slate-400 mt-0.5">ออฟชั่น {PET_SLOTS_PER_CLASS} ช่อง (มีผลถาวร)</div>
                          </div>
                          <div className="rounded-lg border border-slate-800 bg-[#080c16] p-3">
                            <div className="font-bold text-cyan-300">คลาส 2 · Lv.10+</div>
                            <div className="text-slate-400 mt-0.5">+{PET_SLOTS_PER_CLASS} ช่อง (รวม 20 ช่อง · แสดงผลร่วมกัน)</div>
                          </div>
                          <div className="rounded-lg border border-slate-800 bg-[#080c16] p-3">
                            <div className="font-bold text-purple-300">คลาส 3 · Lv.30+</div>
                            <div className="text-slate-400 mt-0.5">+{PET_SLOTS_PER_CLASS} ช่อง (รวม 30 ช่อง · แสดงผลร่วมกัน)</div>
                          </div>
                          <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 p-3">
                            <div className="font-bold text-amber-300">🌟 พิเศษ Lv.50</div>
                            <div className="text-amber-100/80 mt-0.5">+{PET_LV50_SPECIAL_SLOTS} ช่องพิเศษ ค่าพลัง 2× (รวม 35 ช่อง)</div>
                          </div>
                        </div>
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (P.map === TOWN_MAP_INDEX) {
                                setModal(null);
                                showToast('🐉 เดินไปหน้าปราสาททางเหนือของเมือง เพื่อคุยกับ มหาปราชญ์มังกรเซราฟิน');
                              } else {
                                engineRef.current?.goToMap(TOWN_MAP_INDEX);
                                setModal(null);
                              }
                            }}
                            className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-fuchsia-500 text-white font-bold text-xs cursor-pointer"
                          >
                            {P.map === TOWN_MAP_INDEX ? '📍 เดินไปหน้าปราสาทในเมือง' : '🏠 วาร์ปกลับเมืองอันเดอร์กราว'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                const visibleGroups: ('c1' | 'c2' | 'c3' | 'sp50')[] =
                  petOptionTab === 'all' ? groupKeys : [petOptionTab];

                return (
                  <div className="space-y-4">
                    {/* Dragon Pet Summary Header */}
                    <div className="rounded-xl border border-purple-400/50 bg-gradient-to-br from-[#161029] via-[#0e1526] to-[#080c16] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-wider text-purple-300">
                            🐉 คลาส {petTier} · {getPetClassTitleTh(petTier)}
                          </div>
                          <div className="font-display text-lg font-extrabold text-white mt-0.5">
                            คู่หูมังกร · Lv.{pet.lv}
                            <span className="text-xs font-normal text-slate-400 ml-1.5">
                              / {PET_MAX_LEVEL}
                            </span>
                          </div>
                        </div>
                        <div className="text-right text-xs font-mono-num">
                          <div className="text-emerald-300 font-bold">🧲 เดินเก็บไอเทมอัตโนมัติ: เปิด</div>
                          <div className="text-purple-200 mt-0.5">
                            อัตรา Pet EXP เซิร์ฟเวอร์: ×{petExpRate} · ฐาน ×1.4/Lv
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-mono-num">
                          <span className="text-slate-400">ประสบการณ์สัตว์เลี้ยง</span>
                          <span className="text-purple-200">
                            {pet.lv >= PET_MAX_LEVEL
                              ? 'MAX LEVEL · ปลดล็อกโบนัสพิเศษ Lv.50 (+5 ช่อง) แล้ว!'
                              : `${Math.floor(pet.exp).toLocaleString()} / ${reqExp.toLocaleString()} (${petPct}%)`}
                          </span>
                        </div>
                        <div className="h-2.5 rounded bg-slate-900 overflow-hidden border border-slate-800">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-purple-400 transition-all"
                            style={{ width: `${Math.max(2, petPct)}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono-num">
                        {[
                          { tier: 1, req: 'Lv.1+', slots: '10 ช่อง (คลาส 1)', active: pet.lv >= 1 },
                          { tier: 2, req: 'Lv.10+', slots: '+10 ช่อง (คลาส 2)', active: pet.lv >= 10 },
                          { tier: 3, req: 'Lv.30+', slots: '+10 ช่อง (คลาส 3)', active: pet.lv >= 30 },
                          { tier: 4, req: 'Lv.50', slots: '+5 ช่องโบนัสพิเศษ', active: pet.lv >= 50 },
                        ].map((t) => (
                          <div
                            key={t.tier}
                            className={`rounded-lg border px-2.5 py-1.5 ${
                              t.tier === 4 && t.active
                                ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                                : t.active
                                ? 'border-emerald-500/45 bg-emerald-950/25 text-emerald-200'
                                : 'border-slate-800 bg-[#070a12] text-slate-500'
                            }`}
                          >
                            <div className="font-bold">{t.tier === 4 ? `🌟 พิเศษ (${t.req})` : `คลาส ${t.tier} (${t.req})`}</div>
                            <div>{t.slots}</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Total Pet Stat Bonuses (All 3 classes + Lv.50 special stacked) */}
                    <div className="rounded-lg border border-slate-800 bg-[#080c16] px-3.5 py-2.5 text-xs font-mono-num flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-300">
                        โบนัสรวมทุกคลาส ({unlockedSlots}/{PET_TOTAL_SLOTS} ช่อง · มีผลทั้งหมด)
                      </span>
                      <span className="text-cyan-300">
                        {(() => {
                          const parts: string[] = [];
                          if (derived.petBonus.atk > 0) parts.push(`ATK +${derived.petBonus.atk}`);
                          if (derived.petBonus.def > 0) parts.push(`DEF +${derived.petBonus.def}`);
                          if (derived.petBonus.hp > 0) parts.push(`HP +${derived.petBonus.hp}`);
                          if (derived.petBonus.allStats > 0) parts.push(`All Stats +${derived.petBonus.allStats}`);
                          if (derived.petBonus.lifesteal > 0) parts.push(`ดูดเลือด +${derived.petBonus.lifesteal}%`);
                          if (derived.petBonus.eva > 0) parts.push(`หลบหลีก +${derived.petBonus.eva}%`);
                          if (derived.petBonus.accuracy > 0) parts.push(`แม่นยำ +${derived.petBonus.accuracy}%`);
                          if (derived.petBonus.crit > 0) parts.push(`คริเรท +${derived.petBonus.crit}%`);
                          if (derived.petBonus.critDmg > 0) parts.push(`แรงคริ +${derived.petBonus.critDmg}%`);
                          if (derived.petBonus.cdr > 0) parts.push(`ลดคูลดาวน์ +${derived.petBonus.cdr}%`);
                          if (derived.petBonus.dmgReduce > 0) parts.push(`ซับดาเมจ +${derived.petBonus.dmgReduce}%`);
                          if (derived.petBonus.armorPen > 0) parts.push(`ทะลุเกราะ +${derived.petBonus.armorPen}%`);
                          if (derived.petBonus.penResist > 0) parts.push(`กันทะลุเกราะ +${derived.petBonus.penResist}%`);
                          if (derived.petBonus.bossDmg > 0) parts.push(`ตีบอสแรง +${derived.petBonus.bossDmg}%`);
                          if (derived.petBonus.mobDmg > 0) parts.push(`ตีมอนแรง +${derived.petBonus.mobDmg}%`);
                          if (derived.petBonus.moveSpeed > 0) parts.push(`วิ่งไว +${derived.petBonus.moveSpeed}%`);
                          return parts.length > 0 ? parts.join(' · ') : 'ยังไม่มีออฟชั่น (กดสุ่มออฟชั่นฟรีด้านล่าง)';
                        })()}
                      </span>
                    </div>

                    {/* Class Tabs for 10 + 10 + 10 + 5 Special Slots */}
                    <div className="flex flex-wrap gap-1.5">
                      {([
                        { id: 'all', label: `ทั้งหมด (${unlockedSlots}/${PET_TOTAL_SLOTS})`, unlocked: true },
                        { id: 'c1', label: 'คลาส 1 (10)', unlocked: unlockedSlots > 0 },
                        { id: 'c2', label: 'คลาส 2 (10 · Lv.10+)', unlocked: unlockedSlots > 10 },
                        { id: 'c3', label: 'คลาส 3 (10 · Lv.30+)', unlocked: unlockedSlots > 20 },
                        { id: 'sp50', label: '🌟 พิเศษ Lv.50 (5)', unlocked: unlockedSlots > 30 },
                      ] as const).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setPetOptionTab(tab.id)}
                          className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                            petOptionTab === tab.id
                              ? tab.id === 'sp50'
                                ? 'border-amber-400 bg-amber-500 text-slate-950'
                                : 'border-purple-400 bg-purple-500 text-white'
                              : tab.unlocked
                              ? 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                              : 'border-slate-800 bg-[#060911] text-slate-500'
                          }`}
                        >
                          {tab.unlocked ? tab.label : `🔒 ${tab.label}`}
                        </button>
                      ))}
                    </div>

                    {/* Enhancement Slots by Class Group */}
                    <div className="space-y-4">
                      {visibleGroups.map((gKey) => {
                        const range = PET_OPTION_GROUP_RANGES[gKey];
                        const isSpecialGroup = gKey === 'sp50';
                        const groupUnlocked = unlockedSlots > range.start;
                        const groupIndices = Array.from({ length: range.count }, (_, idx) => range.start + idx);
                        const groupEnd = Math.min(unlockedSlots, range.start + range.count);
                        const groupLockedCount = groupUnlocked
                          ? pet.options.slice(range.start, groupEnd).filter((o) => o?.locked).length
                          : 0;

                        return (
                          <div
                            key={gKey}
                            className={`rounded-xl border p-3.5 space-y-2.5 ${
                              isSpecialGroup
                                ? 'border-amber-400/55 bg-gradient-to-br from-amber-950/25 via-[#0b0e18] to-[#080c16]'
                                : 'border-slate-800 bg-[#070b14]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className={`font-bold ${isSpecialGroup ? 'text-amber-300' : 'text-slate-100'}`}>
                                {isSpecialGroup ? '🌟 ' : '💠 '}
                                {range.labelTh}
                                {!groupUnlocked && ` · 🔒 ปลดล็อกที่สัตว์เลี้ยง Lv.${range.reqLv}`}
                              </span>
                              {groupUnlocked && (
                                <span className="text-[11px] text-slate-400 font-mono-num">
                                  ล็อค {groupLockedCount}/{range.count} ช่อง · สุ่มหมวดนี้:{' '}
                                  <strong className="text-cyan-300">
                                    {(PET_REROLL_DIAMOND_COST + groupLockedCount * 50).toLocaleString()} เพชร
                                  </strong>
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {groupIndices.map((slotIdx, localIdx) => {
                                const isUnlocked = slotIdx < unlockedSlots;
                                const slot = isUnlocked ? pet.options[slotIdx] : undefined;
                                const isSpecial = isPetSpecialSlot(slotIdx);
                                const def = slot ? getPetOptionDef(slot.stat) : undefined;
                                const bounds = def ? getPetOptionBounds(def.stat, isSpecial) : null;
                                const tier = slot ? getPetOptionTier(slot.stat, slot.value, isSpecial) : null;

                                const tierCardCls =
                                  tier === 'max'
                                    ? 'border-rose-500/85 bg-rose-950/40 shadow-[0_0_14px_rgba(244,63,94,0.22)]'
                                    : tier === 'mid'
                                    ? 'border-purple-400/75 bg-purple-950/30'
                                    : tier === 'normal'
                                    ? isSpecial
                                      ? 'border-amber-400/65 bg-amber-950/25'
                                      : 'border-slate-300/60 bg-slate-900/70'
                                    : 'border-slate-700 bg-[#080c16]';
                                const tierTextCls =
                                  tier === 'max'
                                    ? 'text-rose-200'
                                    : tier === 'mid'
                                    ? 'text-purple-200'
                                    : isSpecial
                                    ? 'text-amber-100'
                                    : 'text-white';
                                const tierBadge =
                                  tier === 'max'
                                    ? { label: 'ค่าสูงสุด · แดง', cls: 'bg-rose-500/25 border-rose-400/70 text-rose-200' }
                                    : tier === 'mid'
                                    ? { label: 'ปานกลาง · ม่วง', cls: 'bg-purple-500/25 border-purple-400/70 text-purple-200' }
                                    : tier === 'normal'
                                    ? { label: 'ปกติ · ขาว', cls: 'bg-slate-200/15 border-slate-300/60 text-white' }
                                    : null;

                                if (!isUnlocked) {
                                  return (
                                    <div
                                      key={slotIdx}
                                      className="rounded-lg border border-slate-800/70 bg-[#060911] px-3 py-2.5 flex items-center justify-between text-xs text-slate-500"
                                    >
                                      <span>
                                        {isSpecial ? `โบนัสพิเศษ ${localIdx + 1}` : `ช่อง ${localIdx + 1}`} · ยังไม่ปลดล็อก
                                      </span>
                                      <span className="font-mono-num text-[11px]">🔒 Lv.{range.reqLv}</span>
                                    </div>
                                  );
                                }

                                return (
                                  <div
                                    key={slotIdx}
                                    className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 ${tierCardCls} ${
                                      slot?.locked ? 'ring-1 ring-amber-400/75' : ''
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-[10px] text-slate-300 font-mono-num">
                                          {isSpecial ? `🌟 พิเศษ ${localIdx + 1}` : `ช่อง ${localIdx + 1}`}{' '}
                                          {def && bounds ? `(${bounds.min}–${bounds.max}${def.unit})` : ''}
                                        </span>
                                        {tierBadge && (
                                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border leading-none ${tierBadge.cls}`}>
                                            {tierBadge.label}
                                          </span>
                                        )}
                                      </div>
                                      <div className={`text-sm font-bold mt-1 ${tierTextCls}`}>
                                        {slot && def
                                          ? `${def.icon} ${def.labelTh} +${slot.value.toLocaleString()}${def.unit}`
                                          : 'ยังไม่มีออฟชั่น (กดสุ่มด้านล่าง)'}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={!slot || (groupEnd - range.start <= 1 && !slot.locked)}
                                      onClick={() => engineRef.current?.togglePetOptionLock(slotIdx)}
                                      className={`px-2.5 py-1.5 rounded-md border text-[11px] font-bold cursor-pointer disabled:opacity-35 shrink-0 ${
                                        slot?.locked
                                          ? 'border-amber-400 bg-amber-500 text-slate-950'
                                          : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-400/60'
                                      }`}
                                    >
                                      {slot?.locked ? '🔒 ล็อคอยู่' : '🔓 ล็อค'}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Reroll CTA */}
                    <div className="rounded-xl border border-slate-800 bg-[#080c16] p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs space-y-0.5">
                        <div className="font-bold text-slate-200">
                          เพชรของคุณ: <span className="font-mono-num text-cyan-300">💎 {P.st.toLocaleString()}</span>
                          {petOptionTab !== 'all' && pet.freeRollsLeft <= 0 && (
                            <span className="ml-2 text-amber-300">· หมวดที่เลือก: {activeGroupRange.labelTh}</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          ทุกคลาสแสดงผลพร้อมกัน (10+10+10+5 ช่องพิเศษ Lv.50) · ค่าสุ่ม {PET_REROLL_DIAMOND_COST} เพชร/หมวด (+50/ช่องล็อค)
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!selectedSectionUnlocked || sliceAllLocked || (pet.freeRollsLeft <= 0 && P.st < rerollCost)}
                        onClick={() => engineRef.current?.rerollPetOptions(effectiveRollGroup)}
                        className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-display font-bold text-xs sm:text-sm disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        {pet.freeRollsLeft > 0
                          ? `🎲 สุ่มออฟชั่นทุกช่องที่ปลดล็อกฟรี (เหลือ ${pet.freeRollsLeft} ครั้ง)`
                          : !selectedSectionUnlocked
                          ? `🔒 ต้องถึงสัตว์เลี้ยง Lv.${activeGroupRange.reqLv}`
                          : petOptionTab === 'all'
                          ? `🎲 สุ่มทั้งหมดที่ปลดล็อก (💎 ${rerollCost.toLocaleString()} เพชร)`
                          : `🎲 สุ่ม ${activeGroupRange.labelTh} (💎 ${rerollCost.toLocaleString()} เพชร)`}
                      </button>
                    </div>

                    {/* All 16 Possible Pet Options Reference */}
                    <div className="rounded-xl border border-slate-800/80 bg-[#060a13] p-3.5 space-y-2">
                      <div className="text-[11px] font-bold text-slate-300">
                        📜 ตารางออฟชั่นสัตว์เลี้ยง ({PET_OPTION_DEFS.length} ชนิด · 🌟 โบนัสพิเศษ Lv.50 ค่าพลัง 2× / 2–5%)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] font-mono-num">
                        {PET_OPTION_DEFS.map((opt) => {
                          const spB = getPetOptionBounds(opt.stat, true);
                          return (
                            <div
                              key={opt.stat}
                              className="rounded-md border border-slate-800 bg-[#0b101d] px-2 py-1.5 flex items-center justify-between gap-1"
                            >
                              <span className="text-slate-200 truncate">{opt.icon} {opt.shortTh}</span>
                              <span className="text-cyan-300 shrink-0" title={`โบนัส Lv.50: +${spB.min}–${spB.max}${opt.unit}`}>
                                +{opt.min}–{opt.max}{opt.unit}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 10. CASTLE-FRONT MENTOR NPC MODAL (PET QUEST + CLASS 2/3 PROMOTION) */}
              {modal === 'npc_mentor' && (() => {
                const pet = normPetData(P.pet);
                const curTier = derived.classTier.tier;
                const c2Info = CLASS_TIERS[P.classId]?.[2] || getClassTierInfo(P.classId, 30, 2);
                const c3Info = CLASS_TIERS[P.classId]?.[3] || getClassTierInfo(P.classId, 80, 3);
                const canClaimPet = !pet.acquired && P.lv >= PET_UNLOCK_PLAYER_LV;
                const canPromoteC2 = curTier === 1 && P.lv >= 30;
                const canPromoteC3 = curTier === 2 && P.lv >= 80;

                return (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-purple-500/35 bg-purple-950/20 px-4 py-3 text-xs text-purple-100 leading-relaxed">
                      <strong>มหาปราชญ์มังกรเซราฟิน:</strong> "ยินดีต้อนรับสู่หน้าปราสาทอันเดอร์กราว นักรบ {P.username} (Lv.{P.lv}) — ข้าคือผู้พิทักษ์พันธสัญญามังกรและวิถีเลื่อนขั้นคลาสแห่งอาณาจักรนี้"
                    </div>

                    {/* Quest 1: Dragon Pet */}
                    <div className="rounded-xl border border-emerald-500/45 bg-[#080c16] p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="font-display text-base font-bold text-emerald-300">
                          🐉 1. เควสพันธสัญญามังกรตัวน้อย (Lv.{PET_UNLOCK_PLAYER_LV}+)
                        </div>
                        <div className="text-xs text-slate-300">
                          รางวัล: มังกรคู่หู 1 ตัว (เก็บไอเทมดร็อปอัตโนมัติ · คลาส 1–3 ช่องออฟชั่นคลาสละ 10 ช่อง + Lv.50 โบนัสพิเศษ 5 ช่อง รวม 35 ช่อง)
                        </div>
                      </div>
                      {pet.acquired ? (
                        <button
                          type="button"
                          onClick={() => openModal('pet')}
                          className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer shrink-0"
                        >
                          🐉 จัดการสัตว์เลี้ยง (Lv.{pet.lv})
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canClaimPet}
                          onClick={() => engineRef.current?.claimPetQuest()}
                          className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs disabled:opacity-40 cursor-pointer shrink-0"
                        >
                          {canClaimPet ? '🐉 รับเควส & รับมังกรคู่หู' : `🔒 ต้องถึง Lv.${PET_UNLOCK_PLAYER_LV}`}
                        </button>
                      )}
                    </div>

                    {/* Quest 2: Class 2 Promotion */}
                    <div className="rounded-xl border border-amber-500/45 bg-[#080c16] p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="font-display text-base font-bold text-amber-300">
                          ⚔️ 2. เลื่อนขั้นอาชีพ คลาส 2 — {c2Info.titleTh} (Lv.30+)
                        </div>
                        <div className="text-xs text-slate-300">
                          โบนัสถาวร: STR / AGI / INT +100 (All Stats +100) และปลดล็อกการใช้สกิลระดับคลาส 2
                        </div>
                      </div>
                      {curTier >= 2 ? (
                        <span className="px-3.5 py-2 rounded-lg border border-emerald-500/40 bg-emerald-950/40 text-emerald-300 font-bold text-xs shrink-0">
                          ✅ สำเร็จคลาส 2 แล้ว
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canPromoteC2}
                          onClick={() => engineRef.current?.promoteClassTier()}
                          className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs disabled:opacity-40 cursor-pointer shrink-0"
                        >
                          {canPromoteC2 ? '⚔️ ยืนยันเลื่อนขั้นคลาส 2' : '🔒 ต้องถึง Lv.30'}
                        </button>
                      )}
                    </div>

                    {/* Quest 3: Class 3 Promotion */}
                    <div className="rounded-xl border border-purple-500/50 bg-[#080c16] p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="font-display text-base font-bold text-purple-300">
                          👑 3. เลื่อนขั้นอาชีพ คลาส 3 — {c3Info.titleTh} (Lv.80+)
                        </div>
                        <div className="text-xs text-slate-300">
                          โบนัสถาวร: STR / AGI / INT +300 (All Stats +300) และปลดล็อกการใช้สกิลสูงสุดคลาส 3
                        </div>
                      </div>
                      {curTier >= 3 ? (
                        <span className="px-3.5 py-2 rounded-lg border border-emerald-500/40 bg-emerald-950/40 text-emerald-300 font-bold text-xs shrink-0">
                          ✅ สำเร็จคลาส 3 แล้ว
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canPromoteC3}
                          onClick={() => engineRef.current?.promoteClassTier()}
                          className="px-4 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-fuchsia-500 hover:brightness-110 text-white font-bold text-xs disabled:opacity-40 cursor-pointer shrink-0"
                        >
                          {canPromoteC3
                            ? '👑 ยืนยันเลื่อนขั้นคลาส 3'
                            : curTier < 2
                            ? '🔒 ต้องผ่านคลาส 2 ก่อน'
                            : '🔒 ต้องถึง Lv.80'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ==================== DUNGEON ENTRY PROMPT MODAL ==================== */}
      {dungeonPrompt && !modal && !deathBy && (() => {
        const ownedTicketCount = Math.max(
          0,
          Math.floor(Number(P.dungeonTickets?.[dungeonPrompt.dungeonId]) || 0)
        );
        const hasTicket = ownedTicketCount >= 1;
        const dgPromptReady = getCpReadinessInfo(P.cp, dungeonPrompt.recCp);
        return (
          <div
            data-ui-block="true"
            className="fixed inset-0 z-[45] flex items-center justify-center bg-black/70 p-4"
          >
            <div className="w-full max-w-md rounded-2xl border border-purple-400/60 bg-[#0d0b1c]/96 p-5 sm:p-6 space-y-4 shadow-[0_20px_60px_rgba(88,28,135,0.45)] animate-panel-in">
              <div className="text-center space-y-1">
                <div className="text-xs font-display font-bold uppercase tracking-[0.22em] text-purple-300">
                  DUNGEON GATE · Lv.{dungeonPrompt.entryLv}+
                </div>
                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                  ⛩️ {dungeonPrompt.name}
                </h3>
              </div>

              <div className="rounded-xl border border-purple-500/35 bg-[#070611] p-3.5 space-y-2 text-xs text-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">พลังรบแนะนำ (CP)</span>
                  <div className="flex items-center gap-1.5 font-mono-num">
                    <span className="font-bold text-cyan-300">
                      {dungeonPrompt.recCp.toLocaleString()}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded border font-sans text-[10px] font-bold ${dgPromptReady.badgeClass}`}>
                      {dgPromptReady.labelTh}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">ไอเทมเข้าดัน (1 ใบ/รอบ)</span>
                  <span className={`font-bold ${hasTicket ? 'text-emerald-300' : 'text-rose-300'}`}>
                    🎫 {dungeonPrompt.ticketName} (มี {ownedTicketCount} ใบ)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">รูปแบบการท้าทาย</span>
                  <span className="font-bold text-amber-300">5 เวฟ (เวฟละ 1:30 นาที)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">ระดับมอนสเตอร์</span>
                  <span className="font-mono-num font-bold text-rose-300">
                    Lv.{dungeonPrompt.mobMinLv} – {dungeonPrompt.mobMaxLv}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">บอสดันเจี้ยน (รอ 30 วิ / สู้ 5:00 นาที)</span>
                  <span className="font-bold text-purple-200">{dungeonPrompt.bossName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">ดรอปมอนทุกตัว</span>
                  <span className="font-mono-num font-bold text-cyan-300">💎 1 – 2 เพชร / ตัว</span>
                </div>
                <div className="pt-2 border-t border-slate-800 flex items-center justify-between font-mono-num">
                  <span className="text-slate-400">รางวัลพิชิตดัน</span>
                  <span className="text-emerald-300 font-bold">
                    EXP +{dungeonPrompt.clearExp.toLocaleString()} · 💰 +
                    {dungeonPrompt.clearGold.toLocaleString()}G · 💎 +{dungeonPrompt.clearDiamonds}
                  </span>
                </div>
              </div>

              {!hasTicket ? (
                <div className="rounded-lg border border-rose-500/45 bg-rose-950/35 px-3 py-2 text-[11px] text-rose-200 text-center">
                  ❌ ไม่มี {dungeonPrompt.ticketName} · สุ่มดรอป 2.5% จากมอนทุกแผนที่ หรือซื้อได้ที่ร้านขายโพชั่นในเมือง (💎 {dungeonPrompt.ticketDiamondPrice} เพชร)
                </div>
              ) : (
                <div className="text-[11px] text-slate-400 text-center">
                  * ภายในดันเจี้ยนเป็นพื้นที่ส่วนตัว ใช้ 1 ใบดันเจี้ยนต่อรอบ (CP ของคุณ: {P.cp.toLocaleString()})
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.dismissDungeonPrompt()}
                  className="py-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs cursor-pointer transition"
                >
                  ยังไม่เข้า
                </button>
                <button
                  type="button"
                  disabled={!hasTicket}
                  onClick={() => engineRef.current?.enterDungeon(dungeonPrompt.mapIdx)}
                  className="py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-cyan-500 hover:brightness-110 text-white font-bold text-xs disabled:opacity-40 cursor-pointer transition shadow-lg"
                >
                  {hasTicket ? '⚔️ ใช้ 1 ใบเข้าสู่ดันเจี้ยน' : '🔒 ต้องใช้ 1 ใบดันเจี้ยน'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================== PORTAL GATE WARP CONFIRMATION MODAL ==================== */}
      {gatePrompt && !modal && !deathBy && (() => {
        const gateRecCp = gatePrompt.recCp ?? getMapRecommendedCp(gatePrompt.mapIdx);
        const gateReady = getCpReadinessInfo(P.cp, gateRecCp);
        return (
        <div
          data-ui-block="true"
          className="fixed inset-0 z-[46] flex items-center justify-center bg-black/70 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-cyan-400/60 bg-[#0c1222]/96 p-5 sm:p-6 space-y-4 shadow-[0_20px_60px_rgba(8,145,178,0.35)] animate-panel-in">
            <div className="text-center space-y-1">
              <div className="text-xs font-display font-bold uppercase tracking-[0.22em] text-cyan-300">
                DIMENSIONAL PORTAL · {gatePrompt.lv <= 1 ? 'Lv.1+' : `Lv.${gatePrompt.lv}+`}
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                {gatePrompt.icon} {gatePrompt.mapName}
              </h3>
            </div>

            <div className="rounded-xl border border-cyan-500/35 bg-[#070b16] p-3.5 space-y-2 text-xs text-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">ระดับที่แนะนำ</span>
                <span className="font-mono-num font-bold text-amber-300">
                  {gatePrompt.lv <= 1 ? 'Lv.1 ขึ้นไป' : `Lv.${gatePrompt.lv}+`}
                </span>
              </div>
              {gateRecCp > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">พลังรบแนะนำ (CP)</span>
                  <div className="flex items-center gap-1.5 font-mono-num">
                    <span className="font-bold text-cyan-300">{gateRecCp.toLocaleString()}</span>
                    <span className={`px-1.5 py-0.5 rounded border font-sans text-[10px] font-bold ${gateReady.badgeClass}`}>
                      {gateReady.labelTh}
                    </span>
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-slate-400">สถานะจุดวาร์ป</span>
                <span className={`font-bold ${gatePrompt.visited ? 'text-emerald-300' : 'text-cyan-300'}`}>
                  {gatePrompt.visited ? '✅ ปลดล็อกจุดวาปด่วนแล้ว' : '✨ ปลดล็อกจุดวาปด่วนเมื่อเดินเข้า'}
                </span>
              </div>
              {gatePrompt.mapIdx === ARENA_MAP_INDEX && (
                <div className="rounded-lg border border-rose-500/45 bg-rose-950/35 px-3 py-2 text-[11px] text-rose-200 font-semibold text-center">
                  ⚔️ ลานประลอง: เปิด PvP อิสระทุกเซิร์ฟเวอร์ (SL-1 &amp; SL-2) · ปิดระบบเทรดและท้าดวล 1-1
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.dismissGatePrompt()}
                className="py-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs cursor-pointer transition"
              >
                ยังไม่เข้า
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.confirmGateWarp(gatePrompt.mapIdx)}
                className="py-2.5 rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 hover:brightness-110 text-slate-950 font-bold text-xs cursor-pointer transition shadow-lg"
              >
                🚪 ยืนยันวาร์ปเข้าพื้นที่
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* ==================== REMOTE PLAYER ACTION POPOVER ==================== */}
      {selectedRemotePlayer && !deathBy && (() => {
        const inArena = P.map === ARENA_MAP_INDEX || Boolean(curMap.isArena);
        return (
        <div
          data-ui-block="true"
          className="fixed inset-0 z-[52] flex items-center justify-center bg-black/55 p-4"
          onClick={() => setSelectedRemotePlayer(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl border border-cyan-400/55 bg-[#0c1222]/96 p-4 space-y-3 shadow-2xl animate-panel-in"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl border border-cyan-400/50 bg-[#080d1a] flex items-center justify-center text-slate-100 shrink-0">
                <ClassIcon classId={selectedRemotePlayer.classId} size={24} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-display font-bold text-base text-white truncate">
                  {selectedRemotePlayer.name}
                </div>
                <div className="text-[11px] font-mono-num text-slate-300">
                  {getClassDef(selectedRemotePlayer.classId).nameTh} · Lv.{selectedRemotePlayer.lv} · CP{' '}
                  {selectedRemotePlayer.cp.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[10px] font-mono-num text-slate-300">
                <span>HP</span>
                <span>
                  {Math.ceil(selectedRemotePlayer.hp).toLocaleString()} /{' '}
                  {selectedRemotePlayer.maxHp.toLocaleString()}
                </span>
              </div>
              <div className="h-2 rounded bg-slate-950 overflow-hidden border border-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-amber-400"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, (selectedRemotePlayer.hp / Math.max(1, selectedRemotePlayer.maxHp)) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 pt-1">
              {inArena ? (
                <div className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-3 py-2.5 text-center text-xs text-rose-200 font-semibold">
                  ⚔️ ในลานประลองปิดระบบเทรดและท้าดวล 1-1
                  <div className="text-[11px] font-normal text-rose-100/80 mt-0.5">
                    สามารถต่อสู้ PvP อิสระได้ทันทีทุกเซิร์ฟเวอร์!
                  </div>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      worldSocket.sendTradeRequest(selectedRemotePlayer.uid);
                      setSelectedRemotePlayer(null);
                    }}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:brightness-110 text-slate-950 font-bold text-xs cursor-pointer transition shadow"
                  >
                    🤝 เทรดแลกเปลี่ยน (ส่งเงิน / เพชร)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      worldSocket.sendDuelRequest(selectedRemotePlayer.uid);
                      setSelectedRemotePlayer(null);
                    }}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-500 hover:brightness-110 text-white font-bold text-xs cursor-pointer transition shadow"
                  >
                    ⚔️ ท้าประลอง PVP 1-1 (3 นาที)
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setSelectedRemotePlayer(null)}
                className="w-full py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs cursor-pointer transition"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* ==================== INCOMING TRADE / DUEL INVITE BANNERS ==================== */}
      {tradeInvite && !tradeSession && !deathBy && (
        <div
          data-ui-block="true"
          className="fixed bottom-[166px] sm:bottom-[142px] left-1/2 -translate-x-1/2 z-[53] w-[min(92vw,380px)]"
        >
          <div className="rounded-xl border-2 border-amber-400/80 bg-[#12101a]/96 p-3.5 shadow-2xl animate-panel-in space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-lg">🤝</span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-amber-300 truncate">
                    คำเชิญเทรดจาก {tradeInvite.fromName}
                  </div>
                  <div className="text-[10px] text-slate-300">
                    {getClassDef(tradeInvite.classId).nameTh} · Lv.{tradeInvite.lv}
                  </div>
                </div>
              </div>
              <span className="font-mono-num text-[10px] text-amber-200 shrink-0">
                {Math.max(1, Math.ceil((tradeInvite.expiresAt - nowTick) / 1000))}วิ
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  worldSocket.sendTradeRespond(tradeInvite.fromUid, false);
                  setTradeInvite(null);
                }}
                className="py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs cursor-pointer"
              >
                ปฏิเสธ
              </button>
              <button
                type="button"
                onClick={() => {
                  worldSocket.sendTradeRespond(tradeInvite.fromUid, true);
                  setTradeInvite(null);
                }}
                className="py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                ตอบรับเทรด
              </button>
            </div>
          </div>
        </div>
      )}

      {duelInvite && !duelState && !deathBy && (
        <div
          data-ui-block="true"
          className="fixed bottom-[166px] sm:bottom-[142px] left-1/2 -translate-x-1/2 z-[54] w-[min(92vw,380px)]"
        >
          <div className="rounded-xl border-2 border-rose-500/85 bg-[#170b14]/96 p-3.5 shadow-2xl animate-panel-in space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-lg">⚔️</span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-rose-300 truncate">
                    คำท้าประลอง PvP 1-1 จาก {duelInvite.fromName}
                  </div>
                  <div className="text-[10px] font-mono-num text-slate-300">
                    {getClassDef(duelInvite.classId).nameTh} · Lv.{duelInvite.lv} · CP{' '}
                    {duelInvite.cp.toLocaleString()}
                  </div>
                </div>
              </div>
              <span className="font-mono-num text-[10px] text-rose-200 shrink-0">
                {Math.max(1, Math.ceil((duelInvite.expiresAt - nowTick) / 1000))}วิ
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  worldSocket.sendDuelRespond(duelInvite.fromUid, false);
                  setDuelInvite(null);
                }}
                className="py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 font-bold text-xs cursor-pointer"
              >
                ปฏิเสธ
              </button>
              <button
                type="button"
                onClick={() => {
                  worldSocket.sendDuelRespond(duelInvite.fromUid, true);
                  setDuelInvite(null);
                }}
                className="py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs cursor-pointer"
              >
                ⚔️ รับคำท้า (3 นาที)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PLAYER-TO-PLAYER TRADE MODAL ==================== */}
      {tradeSession && tradeSession.status === 'open' && (() => {
        const { me, partner } = tradeSession;
        const canConfirm = me.locked && partner.locked && !me.confirmed;
        const applyOffer = (nextGoldRaw: string, nextStRaw: string) => {
          const g = Math.max(0, Math.min(P.gold, Math.floor(Number(nextGoldRaw) || 0)));
          const d = Math.max(0, Math.min(P.st, Math.floor(Number(nextStRaw) || 0)));
          setTradeGoldInput(String(g));
          setTradeDiamondInput(String(d));
          worldSocket.sendTradeOffer(tradeSession.id, g, d);
        };
        return (
          <div
            data-ui-block="true"
            className="fixed inset-0 z-[58] flex items-center justify-center bg-black/75 p-4"
          >
            <div className="w-full max-w-xl rounded-2xl border border-amber-400/60 bg-[#0b101d]/98 p-5 space-y-4 shadow-2xl animate-panel-in">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-amber-300">
                    🤝 เทรดแลกเปลี่ยนกับ {partner.name}
                  </h3>
                  <div className="text-[11px] text-slate-400">
                    ใส่จำนวนเงิน/เพชร แล้วกดล็อกทั้งคู่ก่อนจึงจะยืนยันแลกเปลี่ยนได้
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => worldSocket.sendTradeCancel(tradeSession.id)}
                  className="px-3 py-1 rounded-md bg-slate-800 hover:bg-rose-900/70 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  ✕ ยกเลิก
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* My Offer */}
                <div
                  className={`rounded-xl border p-3.5 space-y-3 ${
                    me.locked ? 'border-emerald-400/70 bg-emerald-950/15' : 'border-slate-700 bg-[#080c16]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-emerald-300">ฝั่งคุณ: {me.name}</span>
                    <span className="font-mono-num text-[10px]">
                      {me.confirmed ? '✅ ยืนยันแล้ว' : me.locked ? '🔒 ล็อกแล้ว' : '✏️ กำลังใส่ข้อเสนอ'}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                        <span>💰 ทอง (มี {P.gold.toLocaleString()} G)</span>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={P.gold}
                        disabled={me.locked}
                        value={tradeGoldInput}
                        onChange={(e) => applyOffer(e.target.value, tradeDiamondInput)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono-num text-amber-300 font-bold disabled:opacity-60"
                      />
                      {!me.locked && (
                        <div className="flex gap-1.5 mt-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              applyOffer(String(Math.min(P.gold, (Number(tradeGoldInput) || 0) + 1000)), tradeDiamondInput)
                            }
                            className="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono-num text-amber-200 cursor-pointer"
                          >
                            +1K
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              applyOffer(String(Math.min(P.gold, (Number(tradeGoldInput) || 0) + 10000)), tradeDiamondInput)
                            }
                            className="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono-num text-amber-200 cursor-pointer"
                          >
                            +10K
                          </button>
                          <button
                            type="button"
                            onClick={() => applyOffer('0', tradeDiamondInput)}
                            className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-[10px] text-slate-400 cursor-pointer"
                          >
                            ล้าง
                          </button>
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                        <span>💎 เพชร (มี {P.st.toLocaleString()})</span>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={P.st}
                        disabled={me.locked}
                        value={tradeDiamondInput}
                        onChange={(e) => applyOffer(tradeGoldInput, e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono-num text-cyan-300 font-bold disabled:opacity-60"
                      />
                      {!me.locked && (
                        <div className="flex gap-1.5 mt-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              applyOffer(tradeGoldInput, String(Math.min(P.st, (Number(tradeDiamondInput) || 0) + 10)))
                            }
                            className="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono-num text-cyan-200 cursor-pointer"
                          >
                            +10
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              applyOffer(tradeGoldInput, String(Math.min(P.st, (Number(tradeDiamondInput) || 0) + 100)))
                            }
                            className="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono-num text-cyan-200 cursor-pointer"
                          >
                            +100
                          </button>
                          <button
                            type="button"
                            onClick={() => applyOffer(tradeGoldInput, '0')}
                            className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-[10px] text-slate-400 cursor-pointer"
                          >
                            ล้าง
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => worldSocket.sendTradeLock(tradeSession.id, !me.locked)}
                    className={`w-full py-2 rounded-lg font-bold text-xs cursor-pointer transition ${
                      me.locked
                        ? 'border border-amber-400/60 bg-amber-500/20 text-amber-200'
                        : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                    }`}
                  >
                    {me.locked ? '🔓 ปลดล็อกเพื่อแก้ไข' : '🔒 ล็อกข้อเสนอของฉัน'}
                  </button>
                </div>

                {/* Partner Offer */}
                <div
                  className={`rounded-xl border p-3.5 flex flex-col justify-between space-y-3 ${
                    partner.locked ? 'border-emerald-400/70 bg-emerald-950/15' : 'border-slate-800 bg-[#080c16]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-amber-300">ฝั่งคู่เทรด: {partner.name}</span>
                      <span className="font-mono-num text-[10px]">
                        {partner.confirmed ? '✅ ยืนยันแล้ว' : partner.locked ? '🔒 ล็อกแล้ว' : '⏳ รอล็อก'}
                      </span>
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-slate-950/85 p-3 space-y-2 font-mono-num">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">💰 ทองที่อีกฝ่ายให้</span>
                        <span className="text-base font-bold text-amber-300">
                          +{partner.gold.toLocaleString()} G
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">💎 เพชรที่อีกฝ่ายให้</span>
                        <span className="text-base font-bold text-cyan-300">
                          +{partner.st.toLocaleString()} 💎
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-400 leading-relaxed">
                    {partner.confirmed
                      ? '✨ อีกฝ่ายยืนยันการแลกเปลี่ยนแล้ว'
                      : partner.locked
                      ? '🔒 อีกฝ่ายล็อกข้อเสนอแล้ว โปรดตรวจสอบยอดก่อนยืนยัน'
                      : '⏳ อีกฝ่ายกำลังเลือกจำนวนเงิน/เพชร...'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => worldSocket.sendTradeCancel(tradeSession.id)}
                  className="py-2.5 rounded-xl border border-rose-500/45 bg-rose-950/40 hover:bg-rose-900/60 text-rose-200 font-bold text-xs cursor-pointer"
                >
                  ❌ ยกเลิกเทรด
                </button>
                <button
                  type="button"
                  disabled={!canConfirm}
                  onClick={() => worldSocket.sendTradeConfirm(tradeSession.id)}
                  className="py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-400 hover:brightness-110 text-slate-950 font-bold text-xs disabled:opacity-40 cursor-pointer"
                >
                  {me.confirmed ? '⏳ รออีกฝ่ายยืนยัน...' : '✅ ยืนยันแลกเปลี่ยน'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================== SHOP PURCHASE CONFIRMATION MODAL ==================== */}
      {pendingPurchase && (
        <div
          data-ui-block="true"
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-amber-400/65 bg-[#0b101d]/98 p-5 space-y-4 shadow-2xl animate-panel-in">
            <div className="text-center space-y-1">
              <div className="text-2xl">🛍️</div>
              <h4 className="font-display text-lg font-bold text-amber-300">ยืนยันการซื้อไอเทม</h4>
              <p className="text-xs text-slate-200 font-semibold">{pendingPurchase.label}</p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#070a13] p-3.5 space-y-2 text-xs font-mono-num">
              {pendingPurchase.goldCost > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-400">ราคาทอง</span>
                  <span className="text-amber-300 font-bold">-{pendingPurchase.goldCost.toLocaleString()} G</span>
                </div>
              )}
              {pendingPurchase.diamondCost > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-400">ราคาเพชร</span>
                  <span className="text-cyan-300 font-bold">-💎 {pendingPurchase.diamondCost.toLocaleString()}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-800 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-400">ทองคงเหลือหลังซื้อ</span>
                  <span className="text-slate-200">
                    {Math.max(0, P.gold - pendingPurchase.goldCost).toLocaleString()} G
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">เพชรคงเหลือหลังซื้อ</span>
                  <span className="text-slate-200">
                    💎 {Math.max(0, P.st - pendingPurchase.diamondCost).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPendingPurchase(null)}
                className="py-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold text-xs cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={executePendingPurchase}
                className="py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                ✅ ยืนยันซื้อ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CONFIRM NAVIGATION / SERVER SWITCH MODAL ==================== */}
      {confirmAction && (
        <div
          data-ui-block="true"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-amber-400/55 bg-[#0b101d]/98 p-5 space-y-4 shadow-2xl animate-panel-in">
            <div className="space-y-1 text-center">
              <div className="text-2xl">
                {confirmAction.type === 'warp'
                  ? '🗺️'
                  : confirmAction.type === 'server'
                  ? '🌐'
                  : confirmAction.type === 'lobby'
                  ? '👥'
                  : confirmAction.type === 'portal'
                  ? '🏠'
                  : '🚪'}
              </div>
              <h4 className="font-display text-lg font-bold text-amber-300">
                {confirmAction.type === 'warp' && 'ยืนยันการวาปย้ายแผนที่'}
                {confirmAction.type === 'server' && 'ยืนยันการย้ายเซิร์ฟเวอร์'}
                {confirmAction.type === 'lobby' && 'เปิดหน้าเลือกตัวละคร'}
                {confirmAction.type === 'portal' && 'กลับสู่หน้าเว็บไซต์หลัก'}
                {confirmAction.type === 'exit_dungeon' && 'ยืนยันการออกจากดันเจี้ยน'}
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                {confirmAction.type === 'warp' &&
                  `ต้องการเคลื่อนย้ายไปยัง "${MAPS[confirmAction.mapIdx]?.n || ''}" หรือไม่?`}
                {confirmAction.type === 'server' &&
                  `ต้องการย้ายจาก ${serverId} ไปยัง ${confirmAction.serverId} (${
                    confirmAction.serverId === 'SL-2' ? 'PvP Hardcore' : 'Safe Zone'
                  }) หรือไม่?`}
                {confirmAction.type === 'lobby' &&
                  'ระบบจะบันทึกข้อมูลล่าสุดแล้วพาไปยังหน้าเลือก/สร้างตัวละคร'}
                {confirmAction.type === 'portal' &&
                  'ระบบจะบันทึกข้อมูลล่าสุดแล้วกลับไปยังหน้าเว็บไซต์หลัก'}
                {confirmAction.type === 'exit_dungeon' &&
                  'หากออกกลางคัน รอบดันเจี้ยนปัจจุบันจะจบลงทันทีและไม่ได้คืนใบดันเจี้ยน'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="py-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold text-xs cursor-pointer transition"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={executeConfirmedAction}
                className={`py-2.5 rounded-lg font-bold text-xs cursor-pointer transition ${
                  confirmAction.type === 'exit_dungeon' || confirmAction.type === 'server'
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                }`}
              >
                ยืนยัน
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== DUNGEON CLEAR / FAIL SUMMARY OVERLAY ==================== */}
      {dungeonState &&
        (dungeonState.phase === 'cleared' || dungeonState.phase === 'failed') &&
        !deathBy && (
          <div
            data-ui-block="true"
            className="fixed inset-0 z-[48] flex items-center justify-center bg-black/78 p-4"
          >
            <div
              className={`w-full max-w-md rounded-2xl border p-6 text-center space-y-4 shadow-2xl animate-panel-in ${
                dungeonState.phase === 'cleared'
                  ? 'border-amber-400/70 bg-[#0d1322]'
                  : 'border-rose-500/60 bg-[#180c14]'
              }`}
            >
              <div className="text-4xl">{dungeonState.phase === 'cleared' ? '🏆' : '⏳'}</div>
              <div className="space-y-1">
                <h3
                  className={`font-display text-2xl font-extrabold ${
                    dungeonState.phase === 'cleared' ? 'text-amber-300' : 'text-rose-300'
                  }`}
                >
                  {dungeonState.phase === 'cleared' ? 'พิชิตดันเจี้ยนสำเร็จ!' : 'ดันเจี้ยนล้มเหลว'}
                </h3>
                <p className="text-xs text-slate-300">
                  {dungeonState.summaryReason || dungeonState.name}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#070a13] p-4 grid grid-cols-3 gap-2 font-mono-num">
                <div>
                  <div className="text-[10px] text-slate-400">เพชรที่ได้รับ</div>
                  <div className="text-base font-bold text-cyan-300 mt-0.5">
                    💎 +{dungeonState.diamondsEarned.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">เงินที่ได้รับ</div>
                  <div className="text-base font-bold text-amber-300 mt-0.5">
                    +{dungeonState.goldEarned.toLocaleString()}G
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">EXP ที่ได้รับ</div>
                  <div className="text-base font-bold text-emerald-300 mt-0.5">
                    +{dungeonState.expEarned.toLocaleString()}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  engineRef.current?.exitDungeon(
                    dungeonState.phase === 'cleared' ? 'cleared' : 'failed'
                  )
                }
                className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-500 to-cyan-500 hover:brightness-110 text-white font-bold text-sm cursor-pointer transition"
              >
                ⛩️ กลับหน้าทางเข้าดันเจี้ยน
              </button>
            </div>
          </div>
        )}

      {/* ==================== DEATH MODAL ==================== */}
      {deathBy && (
        <div
          data-ui-block="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-rose-500/50 bg-[#140c14] p-6 text-center space-y-4 shadow-2xl animate-panel-in">
            <div className="text-4xl">💀</div>
            <h3 className="font-display text-2xl font-bold text-rose-300">คุณพ่ายแพ้ในการต่อสู้!</h3>
            <p className="text-sm text-slate-300">ถูกโจมตีจนหมดสภาพโดย {deathBy}</p>
            {dungeonState?.active ? (
              <div className="pt-2 space-y-2">
                <p className="text-xs text-slate-400">
                  เมื่อหมดสติภายในดันเจี้ยน ระบบจะส่งตัวออกไปยังด้านหน้าทางเข้าดันเจี้ยน (ไอเทมที่เก็บได้ยังคงอยู่)
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDeathBy(null);
                    engineRef.current?.reviveAtStart();
                  }}
                  className="w-full py-3 rounded-lg bg-emerald-500 text-slate-950 font-bold text-sm cursor-pointer"
                >
                  ⛩️ ออกมาหน้าทางเข้าดันเจี้ยน (ฟรี)
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setDeathBy(null);
                    engineRef.current?.reviveAtStart();
                  }}
                  className="py-3 rounded-lg bg-emerald-500 text-slate-950 font-bold text-sm cursor-pointer"
                >
                  🏠 เกิดฟรี · กลับเมืองอันเดอร์กราว
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeathBy(null);
                    engineRef.current?.reviveHere();
                  }}
                  className="py-3 rounded-lg border border-rose-400 bg-rose-950/60 text-rose-200 font-bold text-sm cursor-pointer"
                >
                  ⚡ เกิดจุดเดิม (-10% XP, -5% G)
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
