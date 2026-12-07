import type {
  AdminAnnouncement,
  AdminPlayerPatch,
  BossSpawnOrder,
  ClassId,
  ClassTierNumber,
  DuelIncomingInvite,
  DuelSessionState,
  OnlinePlayerSummary,
  PotionTier,
  ServerId,
  SkillAnimKind,
  TradeIncomingInvite,
  TradeSessionState,
  WorldRuntimeState,
} from './types';

export interface WsBossStatusPayload {
  mapIdx: number;
  mapName: string;
  bossName: string;
  alive: boolean;
  hp: number;
  maxHp: number;
  respawnAt: number;
  killedByName?: string | null;
}

export interface WsTradeCompleteResult {
  tradeId: string;
  giveGold: number;
  giveSt: number;
  receiveGold: number;
  receiveSt: number;
  partnerName: string;
}

export interface WsPlayerPayload {
  uid: string;
  username: string;
  classId: ClassId;
  lv: number;
  cp: number;
  fashion: string;
  appearance: {
    skinTone: string;
    hairColor: string;
    hairStyle: number;
    accentColor: string;
  };
  gearMaxPlus: number;
  hp: number;
  maxHp: number;
  gold?: number;
  st?: number;
  map: number;
  x: number;
  y: number;
  z: number;
  ry: number;
  isDead: boolean;
  lastSeen: number;
}

export interface WsDropPayload {
  id: string;
  type: 'gold' | 'st' | 'pot';
  amount: number;
  potTier?: PotionTier;
  label: string;
  x: number;
  z: number;
  by: string;
  createdAt: number;
}

export interface WsFxPayload {
  uid: string;
  map: number;
  classId: ClassId;
  classTier?: ClassTierNumber;
  type: string;
  c: number;
  sc: number;
  x: number;
  y: number;
  z: number;
  ry: number;
  tx: number | null;
  ty: number | null;
  tz: number | null;
  anim: SkillAnimKind | null;
  dur: number | null;
  isBasic: boolean;
  comboStep: number | null;
  isEvade: boolean;
  ts: number;
}

export interface WsMobStatePayload {
  id: string;
  hp?: number;
  maxHp?: number;
  baseMax?: number;
  x?: number;
  z?: number;
  homeX?: number;
  homeZ?: number;
  ry?: number;
  enraged?: boolean;
  summoned?: boolean;
  respawned?: boolean;
  respawnAt?: number;
  killedByUid?: string | null;
  killedByName?: string | null;
  updatedBy?: string;
  moverUid?: string;
  dmg?: number;
  dmgCr?: boolean;
  dmgAt?: number;
  atkAt?: number;
  spawnSeq?: number;
  ts?: number;
  moveTs?: number;
}

export interface WsPvpHitPayload {
  hitId: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  dmg: number;
  armorPenPct?: number;
  accuracy?: number;
  ts: number;
}

export interface WsPvpKillPayload {
  killId?: string;
  killerUid: string;
  killerName: string;
  victimUid: string;
  victimName: string;
}

export interface WorldHandlers {
  onConnected?: (connected: boolean) => void;
  onWorldSnapshot?: (payload: {
    serverId: ServerId;
    mapIdx: number;
    players: WsPlayerPayload[];
    drops: WsDropPayload[];
    chests: Record<string, { opened: boolean; respawnAt: number }>;
    mobs: Record<string, WsMobStatePayload>;
  }) => void;
  onPlayerUpsert?: (player: WsPlayerPayload) => void;
  onPlayerRemove?: (uid: string) => void;
  onFx?: (fx: WsFxPayload) => void;
  onDropAdded?: (mapIdx: number, drop: WsDropPayload) => void;
  onDropRemoved?: (mapIdx: number, dropId: string) => void;
  onChestState?: (mapIdx: number, chestIdx: number, opened: boolean, respawnAt: number) => void;
  onMobUpdate?: (mapIdx: number, mob: WsMobStatePayload) => void;
  onBossStatus?: (serverId: ServerId, status: WsBossStatusPayload) => void;
  onBossStatusAll?: (serverId: ServerId, statuses: WsBossStatusPayload[]) => void;
  onPvpHit?: (hit: WsPvpHitPayload) => void;
  onPvpKill?: (kill: WsPvpKillPayload) => void;
  onTradeInvite?: (invite: TradeIncomingInvite) => void;
  onTradeSession?: (session: TradeSessionState) => void;
  onTradeComplete?: (result: WsTradeCompleteResult) => void;
  onTradeCancelled?: (tradeId: string, reason: string) => void;
  onTradeNotice?: (ok: boolean, message: string) => void;
  onDuelInvite?: (invite: DuelIncomingInvite) => void;
  onDuelState?: (duel: DuelSessionState) => void;
  onDuelNotice?: (ok: boolean, message: string) => void;
  onRuntimeUpdate?: (runtime: WorldRuntimeState) => void;
  onAnnouncement?: (ann: AdminAnnouncement) => void;
  onBossSpawn?: (order: BossSpawnOrder) => void;
  onPlayerPatch?: (patch: AdminPlayerPatch) => void;
  onBanned?: (reason: string) => void;
  onServerReset?: (message: string, resetEpoch?: number) => void;
}

type RosterListener = (sl1: OnlinePlayerSummary[], sl2: OnlinePlayerSummary[]) => void;
type RuntimeListener = (runtime: WorldRuntimeState) => void;
type ResetListener = (message: string, resetEpoch?: number) => void;

class WorldSocketClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private backoffMs = 800;
  private connected = false;
  private serverOffset = 0;

  private rosterListeners = new Set<RosterListener>();
  private runtimeListeners = new Set<RuntimeListener>();
  private resetListeners = new Set<ResetListener>();
  private lastSl1: OnlinePlayerSummary[] = [];
  private lastSl2: OnlinePlayerSummary[] = [];
  private lastRuntime: WorldRuntimeState | null = null;

  private activeSession: { serverId: ServerId; player: WsPlayerPayload } | null = null;
  private worldHandlers: WorldHandlers | null = null;

  private pendingDropClaims = new Map<
    string,
    {
      resolve: (res: { ok: boolean; type?: 'gold' | 'st' | 'pot'; amount?: number; potTier?: PotionTier; label?: string }) => void;
      timer: number;
    }
  >();
  private pendingChestClaims = new Map<
    string,
    { resolve: (res: { ok: boolean; respawnAt?: number }) => void; timer: number }
  >();

  constructor() {
    if (typeof window !== 'undefined') {
      this.connect();
    }
  }

  public isConnected(): boolean {
    return this.connected && this.ws?.readyState === WebSocket.OPEN;
  }

  public now(): number {
    return Date.now() + this.serverOffset;
  }

  public getLatestRoster(): { sl1: OnlinePlayerSummary[]; sl2: OnlinePlayerSummary[] } {
    return { sl1: this.lastSl1, sl2: this.lastSl2 };
  }

  public subscribeRoster(fn: RosterListener): () => void {
    this.rosterListeners.add(fn);
    fn(this.lastSl1, this.lastSl2);
    this.ensureConnected();
    return () => {
      this.rosterListeners.delete(fn);
    };
  }

  public subscribeRuntime(fn: RuntimeListener): () => void {
    this.runtimeListeners.add(fn);
    if (this.lastRuntime) fn(this.lastRuntime);
    this.ensureConnected();
    return () => {
      this.runtimeListeners.delete(fn);
    };
  }

  public subscribeServerReset(fn: ResetListener): () => void {
    this.resetListeners.add(fn);
    this.ensureConnected();
    return () => {
      this.resetListeners.delete(fn);
    };
  }

  public getLastRuntime(): WorldRuntimeState | null {
    return this.lastRuntime;
  }

  public setWorldHandlers(handlers: WorldHandlers | null) {
    this.worldHandlers = handlers;
  }

  public joinWorld(serverId: ServerId, player: WsPlayerPayload) {
    this.activeSession = { serverId, player };
    this.ensureConnected();
    this.send({ type: 'join', serverId, player });
  }

  public leaveWorld() {
    if (this.activeSession) {
      this.send({ type: 'leave' });
    }
    this.activeSession = null;
    this.worldHandlers = null;
  }

  public sendPresence(player: WsPlayerPayload) {
    if (this.activeSession) {
      this.activeSession.player = player;
    }
    this.send({ type: 'presence', player });
  }

  public sendFx(fx: WsFxPayload) {
    this.send({ type: 'fx', fx });
  }

  public sendMobUpdate(mapIdx: number, mob: WsMobStatePayload, isMoveOnly = false) {
    this.send({ type: isMoveOnly ? 'mob:move' : 'mob:update', mapIdx, mob });
  }

  public sendDropSpawn(
    mapIdx: number,
    drop: { id: string; type: 'gold' | 'st' | 'pot'; amount: number; potTier?: PotionTier; label: string; x: number; z: number }
  ) {
    this.send({ type: 'drop:spawn', mapIdx, drop });
  }

  public claimDrop(
    mapIdx: number,
    dropId: string
  ): Promise<{ ok: boolean; type?: 'gold' | 'st' | 'pot'; amount?: number; potTier?: PotionTier; label?: string }> {
    if (!this.isConnected()) {
      return Promise.resolve({ ok: false });
    }
    return new Promise((resolve) => {
      const prev = this.pendingDropClaims.get(dropId);
      if (prev) {
        clearTimeout(prev.timer);
        prev.resolve({ ok: false });
      }
      const timer = window.setTimeout(() => {
        this.pendingDropClaims.delete(dropId);
        resolve({ ok: false });
      }, 2500);
      this.pendingDropClaims.set(dropId, { resolve, timer });
      this.send({ type: 'drop:claim', mapIdx, dropId });
    });
  }

  public claimChest(mapIdx: number, chestIdx: number): Promise<{ ok: boolean; respawnAt?: number }> {
    if (!this.isConnected()) {
      return Promise.resolve({ ok: false });
    }
    const key = `${mapIdx}:${chestIdx}`;
    return new Promise((resolve) => {
      const prev = this.pendingChestClaims.get(key);
      if (prev) {
        clearTimeout(prev.timer);
        prev.resolve({ ok: false });
      }
      const timer = window.setTimeout(() => {
        this.pendingChestClaims.delete(key);
        resolve({ ok: false });
      }, 2500);
      this.pendingChestClaims.set(key, { resolve, timer });
      this.send({ type: 'chest:claim', mapIdx, chestIdx });
    });
  }

  public sendPvpHit(hit: WsPvpHitPayload) {
    this.send({ type: 'pvp:hit', hit });
  }

  public sendPvpKill(kill: WsPvpKillPayload) {
    this.send({ type: 'pvp:kill', kill });
  }

  public sendTradeRequest(targetUid: string) {
    this.send({ type: 'trade:request', targetUid });
  }

  public sendTradeRespond(fromUid: string, accept: boolean) {
    this.send({ type: 'trade:respond', fromUid, accept });
  }

  public sendTradeOffer(tradeId: string, gold: number, st: number) {
    this.send({ type: 'trade:offer', tradeId, gold, st });
  }

  public sendTradeLock(tradeId: string, locked: boolean) {
    this.send({ type: 'trade:lock', tradeId, locked });
  }

  public sendTradeConfirm(tradeId: string) {
    this.send({ type: 'trade:confirm', tradeId });
  }

  public sendTradeCancel(tradeId?: string) {
    this.send({ type: 'trade:cancel', tradeId });
  }

  public sendDuelRequest(targetUid: string) {
    this.send({ type: 'duel:request', targetUid });
  }

  public sendDuelRespond(fromUid: string, accept: boolean) {
    this.send({ type: 'duel:respond', fromUid, accept });
  }

  public sendDuelForfeit(duelId?: string) {
    this.send({ type: 'duel:forfeit', duelId });
  }

  public sendDuelDefeated(duelId?: string) {
    this.send({ type: 'duel:defeated', duelId });
  }

  public requestMapSnapshot(mapIdx: number) {
    this.send({ type: 'map:sync', mapIdx });
  }

  private ensureConnected() {
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
      this.connect();
    }
  }

  private connect() {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws-world`;

    try {
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        this.connected = true;
        this.backoffMs = 800;
        this.worldHandlers?.onConnected?.(true);
        if (this.activeSession) {
          this.send({
            type: 'join',
            serverId: this.activeSession.serverId,
            player: this.activeSession.player,
          });
        }
        if (this.pingTimer) clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          this.send({ type: 'ping', clientTs: Date.now() });
        }, 12000);
        this.send({ type: 'ping', clientTs: Date.now() });
      };

      socket.onmessage = (evt) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(evt.data));
        } catch {
          return;
        }
        this.handleMessage(msg);
      };

      socket.onclose = () => {
        this.connected = false;
        this.worldHandlers?.onConnected?.(false);
        if (this.pingTimer) {
          clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        this.flushPendingOnDisconnect();
        this.scheduleReconnect();
      };

      socket.onerror = () => {
        // onclose will schedule reconnect
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private flushPendingOnDisconnect() {
    this.pendingDropClaims.forEach(({ resolve, timer }) => {
      clearTimeout(timer);
      resolve({ ok: false });
    });
    this.pendingDropClaims.clear();
    this.pendingChestClaims.forEach(({ resolve, timer }) => {
      clearTimeout(timer);
      resolve({ ok: false });
    });
    this.pendingChestClaims.clear();
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null) return;
    const delay = this.backoffMs;
    this.backoffMs = Math.min(5000, Math.round(this.backoffMs * 1.5));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        // ignore transient send errors
      }
    }
  }

  private handleMessage(msg: Record<string, unknown>) {
    const type = String(msg.type || '');
    if (type === 'pong') {
      const serverTs = Number(msg.serverTs || 0);
      if (serverTs > 0) this.serverOffset = serverTs - Date.now();
      return;
    }

    if (type === 'roster') {
      this.lastSl1 = Array.isArray(msg.sl1) ? (msg.sl1 as OnlinePlayerSummary[]) : [];
      this.lastSl2 = Array.isArray(msg.sl2) ? (msg.sl2 as OnlinePlayerSummary[]) : [];
      this.rosterListeners.forEach((fn) => fn(this.lastSl1, this.lastSl2));
      return;
    }

    if (type === 'world:snapshot') {
      this.worldHandlers?.onWorldSnapshot?.({
        serverId: msg.serverId === 'SL-2' ? 'SL-2' : 'SL-1',
        mapIdx: Number(msg.mapIdx || 0),
        players: Array.isArray(msg.players) ? (msg.players as WsPlayerPayload[]) : [],
        drops: Array.isArray(msg.drops) ? (msg.drops as WsDropPayload[]) : [],
        chests:
          msg.chests && typeof msg.chests === 'object'
            ? (msg.chests as Record<string, { opened: boolean; respawnAt: number }>)
            : {},
        mobs:
          msg.mobs && typeof msg.mobs === 'object'
            ? (msg.mobs as Record<string, WsMobStatePayload>)
            : {},
      });
      return;
    }

    if (type === 'player:upsert' && msg.player) {
      this.worldHandlers?.onPlayerUpsert?.(msg.player as WsPlayerPayload);
      return;
    }

    if (type === 'player:remove' && typeof msg.uid === 'string') {
      this.worldHandlers?.onPlayerRemove?.(msg.uid);
      return;
    }

    if (type === 'fx' && msg.fx) {
      this.worldHandlers?.onFx?.(msg.fx as WsFxPayload);
      return;
    }

    if (type === 'drop:added' && msg.drop) {
      this.worldHandlers?.onDropAdded?.(Number(msg.mapIdx || 0), msg.drop as WsDropPayload);
      return;
    }

    if (type === 'drop:removed' && typeof msg.dropId === 'string') {
      this.worldHandlers?.onDropRemoved?.(Number(msg.mapIdx || 0), msg.dropId);
      return;
    }

    if (type === 'drop:claim_result' && typeof msg.dropId === 'string') {
      const pending = this.pendingDropClaims.get(msg.dropId);
      if (pending) {
        clearTimeout(pending.timer);
        this.pendingDropClaims.delete(msg.dropId);
        pending.resolve({
          ok: Boolean(msg.ok),
          type: msg.dropType as 'gold' | 'st' | 'pot' | undefined,
          amount: msg.amount !== undefined ? Number(msg.amount) : undefined,
          potTier: msg.potTier !== undefined ? (Number(msg.potTier) as PotionTier) : undefined,
          label: typeof msg.label === 'string' ? msg.label : undefined,
        });
      }
      return;
    }

    if (type === 'chest:state') {
      this.worldHandlers?.onChestState?.(
        Number(msg.mapIdx || 0),
        Number(msg.chestIdx || 0),
        Boolean(msg.opened),
        Number(msg.respawnAt || 0)
      );
      return;
    }

    if (type === 'chest:claim_result') {
      const key = `${Number(msg.mapIdx || 0)}:${Number(msg.chestIdx || 0)}`;
      const pending = this.pendingChestClaims.get(key);
      if (pending) {
        clearTimeout(pending.timer);
        this.pendingChestClaims.delete(key);
        pending.resolve({
          ok: Boolean(msg.ok),
          respawnAt: msg.respawnAt !== undefined ? Number(msg.respawnAt) : undefined,
        });
      }
      return;
    }

    if (type === 'mob:update' && msg.mob) {
      this.worldHandlers?.onMobUpdate?.(Number(msg.mapIdx || 0), msg.mob as WsMobStatePayload);
      return;
    }

    if (type === 'boss:status' && msg.status) {
      this.worldHandlers?.onBossStatus?.(msg.serverId === 'SL-2' ? 'SL-2' : 'SL-1', msg.status as WsBossStatusPayload);
      return;
    }

    if (type === 'boss:status_all' && Array.isArray(msg.statuses)) {
      this.worldHandlers?.onBossStatusAll?.(
        msg.serverId === 'SL-2' ? 'SL-2' : 'SL-1',
        msg.statuses as WsBossStatusPayload[]
      );
      return;
    }

    if (type === 'pvp:hit' && msg.hit) {
      this.worldHandlers?.onPvpHit?.(msg.hit as WsPvpHitPayload);
      return;
    }

    if (type === 'pvp:kill' && msg.kill) {
      this.worldHandlers?.onPvpKill?.(msg.kill as WsPvpKillPayload);
      return;
    }

    if (type === 'trade:invite' && msg.invite) {
      this.worldHandlers?.onTradeInvite?.(msg.invite as TradeIncomingInvite);
      return;
    }

    if (type === 'trade:session' && msg.session) {
      this.worldHandlers?.onTradeSession?.(msg.session as TradeSessionState);
      return;
    }

    if (type === 'trade:complete' && msg.result) {
      this.worldHandlers?.onTradeComplete?.(msg.result as WsTradeCompleteResult);
      return;
    }

    if (type === 'trade:cancelled') {
      this.worldHandlers?.onTradeCancelled?.(
        String(msg.tradeId || ''),
        typeof msg.reason === 'string' ? msg.reason : 'การเทรดถูกยกเลิก'
      );
      return;
    }

    if (type === 'trade:notice') {
      this.worldHandlers?.onTradeNotice?.(Boolean(msg.ok), String(msg.message || ''));
      return;
    }

    if (type === 'duel:invite' && msg.invite) {
      this.worldHandlers?.onDuelInvite?.(msg.invite as DuelIncomingInvite);
      return;
    }

    if (type === 'duel:state' && msg.duel) {
      this.worldHandlers?.onDuelState?.(msg.duel as DuelSessionState);
      return;
    }

    if (type === 'duel:notice') {
      this.worldHandlers?.onDuelNotice?.(Boolean(msg.ok), String(msg.message || ''));
      return;
    }

    if (type === 'world:runtime' && msg.runtime) {
      this.lastRuntime = msg.runtime as WorldRuntimeState;
      this.runtimeListeners.forEach((fn) => fn(this.lastRuntime!));
      this.worldHandlers?.onRuntimeUpdate?.(this.lastRuntime);
      return;
    }

    if (type === 'admin:announcement' && msg.announcement) {
      this.worldHandlers?.onAnnouncement?.(msg.announcement as AdminAnnouncement);
      return;
    }

    if (type === 'admin:boss_spawn' && msg.order) {
      this.worldHandlers?.onBossSpawn?.(msg.order as BossSpawnOrder);
      return;
    }

    if (type === 'admin:player_patch' && msg.patch) {
      this.worldHandlers?.onPlayerPatch?.(msg.patch as AdminPlayerPatch);
      return;
    }

    if (type === 'admin:banned') {
      const reason = typeof msg.reason === 'string' ? msg.reason : 'บัญชีถูกระงับการใช้งาน';
      this.worldHandlers?.onBanned?.(reason);
      return;
    }

    if (type === 'admin:server_reset') {
      const message =
        typeof msg.message === 'string' && msg.message.trim()
          ? msg.message
          : 'เซิร์ฟเวอร์ถูกรีเซ็ตข้อมูลทั้งหมด กรุณาสร้างตัวละครใหม่';
      const resetEpoch = typeof msg.resetEpoch === 'number' ? msg.resetEpoch : undefined;
      this.resetListeners.forEach((fn) => fn(message, resetEpoch));
      this.worldHandlers?.onServerReset?.(message, resetEpoch);
    }
  }
}

export const worldSocket = new WorldSocketClient();
