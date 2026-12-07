import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { BOSS_RESPAWN_MS, DUEL_COUNTDOWN_SEC, DUEL_DURATION_SEC, MAPS, MAX_LEVEL, SERVER_CAP } from '../game/constants.ts';
import { BOSS_HP_MULT } from '../game/stats.ts';
import type { BossSpawnOrder, DuelParticipantState, DuelSessionState, PotionTier, TradeOfferSide, TradeSessionState } from '../game/types.ts';
import { adminStore } from './adminStore.ts';

type ServerId = 'SL-1' | 'SL-2';

interface ServerPlayerRecord {
  uid: string;
  username: string;
  classId: 'swordsman' | 'mage' | 'assassin';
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
  gold: number;
  st: number;
  map: number;
  x: number;
  y: number;
  z: number;
  ry: number;
  isDead: boolean;
  lastSeen: number;
  ws: WebSocket;
}

interface ServerDropRecord {
  id: string;
  type: 'gold' | 'st' | 'pot';
  amount: number;
  potTier?: PotionTier;
  label: string;
  x: number;
  z: number;
  by: string;
  createdAt: number;
  claimed: boolean;
}

interface ServerMobRecord {
  id: string;
  hp: number;
  maxHp: number;
  baseMax: number;
  x: number;
  z: number;
  homeX?: number;
  homeZ?: number;
  ry: number;
  enraged: boolean;
  summoned?: boolean;
  respawned?: boolean;
  spawnSeq?: number;
  respawnAt: number;
  killedByUid?: string | null;
  killedByName?: string | null;
  updatedBy?: string;
  moverUid?: string;
  dmg?: number;
  dmgCr?: boolean;
  dmgAt?: number;
  atkAt?: number;
  ts: number;
}

interface RoomState {
  players: Map<string, ServerPlayerRecord>;
  drops: Map<number, Map<string, ServerDropRecord>>;
  chests: Map<number, Map<number, number>>;
  mobs: Map<number, Map<string, ServerMobRecord>>;
}

interface ClientMeta {
  serverId: ServerId | null;
  uid: string | null;
  lastPvpByTarget: Map<string, number>;
  dropSpawnTimestamps: number[];
}

interface PendingInvite {
  fromUid: string;
  toUid: string;
  serverId: ServerId;
  mapIdx: number;
  expiresAt: number;
}

interface ServerTradeSession {
  id: string;
  serverId: ServerId;
  a: TradeOfferSide;
  b: TradeOfferSide;
  status: 'open' | 'completed' | 'cancelled';
  createdAt: number;
}

interface ServerDuelSession {
  id: string;
  serverId: ServerId;
  mapIdx: number;
  phase: 'countdown' | 'active' | 'ended';
  countdownEndsAt: number;
  endsAt: number;
  p1: DuelParticipantState;
  p2: DuelParticipantState;
  countdownTimer: NodeJS.Timeout | null;
  endTimer: NodeJS.Timeout | null;
  lastBroadcastAt: number;
}

const STALE_PLAYER_MS = 28000;
const DROP_TTL_MS = 300000;
const CHEST_RESPAWN_MS = 20000;

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function sanitizeName(raw: unknown): string {
  return String(raw || 'นักผจญภัย')
    .replace(/[<>&"'`]/g, '')
    .trim()
    .slice(0, 16) || 'นักผจญภัย';
}

function normalizeClassId(raw: unknown): 'swordsman' | 'mage' | 'assassin' {
  if (raw === 'mage' || raw === 'assassin' || raw === 'swordsman') return raw;
  return 'swordsman';
}

function serializePlayer(p: ServerPlayerRecord) {
  return {
    uid: p.uid,
    username: p.username,
    classId: p.classId,
    lv: p.lv,
    cp: p.cp,
    fashion: p.fashion,
    appearance: p.appearance,
    gearMaxPlus: p.gearMaxPlus,
    hp: p.hp,
    maxHp: p.maxHp,
    map: p.map,
    x: p.x,
    y: p.y,
    z: p.z,
    ry: p.ry,
    isDead: p.isDead,
    lastSeen: p.lastSeen,
  };
}

function createEmptyRoom(): RoomState {
  return {
    players: new Map(),
    drops: new Map(),
    chests: new Map(),
    mobs: new Map(),
  };
}

export function attachWorldWebSocketServer(httpServer: HttpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws-world' });

  const rooms: Record<ServerId, RoomState> = {
    'SL-1': createEmptyRoom(),
    'SL-2': createEmptyRoom(),
  };

  const clientMeta = new WeakMap<WebSocket, ClientMeta>();
  const mapNames = MAPS.map((m) => m.n);

  const pendingTradeInvites = new Map<string, PendingInvite>();
  const activeTradesById = new Map<string, ServerTradeSession>();
  const activeTradeByUid = new Map<string, string>();

  const pendingDuelInvites = new Map<string, PendingInvite>();
  const activeDuelsById = new Map<string, ServerDuelSession>();
  const activeDuelByUid = new Map<string, string>();

  const sendJson = (ws: WebSocket, payload: Record<string, unknown>) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket error
    }
  };

  const buildRosterList = (srvId: ServerId) => {
    const now = Date.now();
    const list: { uid: string; name: string; lv: number; map: string; classId: string }[] = [];
    for (const p of rooms[srvId].players.values()) {
      if (now - p.lastSeen <= STALE_PLAYER_MS) {
        list.push({
          uid: p.uid,
          name: p.username,
          lv: p.lv,
          map: mapNames[p.map] || 'ทุ่งหญ้าเริ่มต้น',
          classId: p.classId,
        });
      }
    }
    return list.slice(0, SERVER_CAP);
  };

  let rosterBroadcastTimer: NodeJS.Timeout | null = null;
  const broadcastRosterSoon = () => {
    if (rosterBroadcastTimer) return;
    rosterBroadcastTimer = setTimeout(() => {
      rosterBroadcastTimer = null;
      const payload = {
        type: 'roster',
        sl1: buildRosterList('SL-1'),
        sl2: buildRosterList('SL-2'),
      };
      const encoded = JSON.stringify(payload);
      wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          try {
            client.send(encoded);
          } catch {
            // ignore
          }
        }
      });
    }, 80);
  };

  const broadcastToRoomMap = (
    srvId: ServerId,
    mapIdx: number,
    payload: Record<string, unknown>,
    excludeWs?: WebSocket
  ) => {
    const encoded = JSON.stringify(payload);
    for (const p of rooms[srvId].players.values()) {
      if (p.map === mapIdx && p.ws !== excludeWs && p.ws.readyState === WebSocket.OPEN) {
        try {
          p.ws.send(encoded);
        } catch {
          // ignore
        }
      }
    }
  };

  const broadcastToRoom = (srvId: ServerId, payload: Record<string, unknown>, excludeWs?: WebSocket) => {
    const encoded = JSON.stringify(payload);
    for (const p of rooms[srvId].players.values()) {
      if (p.ws !== excludeWs && p.ws.readyState === WebSocket.OPEN) {
        try {
          p.ws.send(encoded);
        } catch {
          // ignore
        }
      }
    }
  };

  const getMapDrops = (room: RoomState, mapIdx: number) => {
    let m = room.drops.get(mapIdx);
    if (!m) {
      m = new Map();
      room.drops.set(mapIdx, m);
    }
    return m;
  };

  const getMapChests = (room: RoomState, mapIdx: number) => {
    let m = room.chests.get(mapIdx);
    if (!m) {
      m = new Map();
      room.chests.set(mapIdx, m);
    }
    return m;
  };

  const getMapMobs = (room: RoomState, mapIdx: number) => {
    let m = room.mobs.get(mapIdx);
    if (!m) {
      m = new Map();
      room.mobs.set(mapIdx, m);
    }
    return m;
  };

  const isNaturalBossMap = (mapIdx: number): boolean => {
    const def = MAPS[mapIdx];
    return Boolean(def && !def.isTown && !def.isArena && def.bh > 0);
  };

  const getCanonicalBossMaxHp = (mapIdx: number): number => {
    const def = MAPS[mapIdx];
    if (!def || def.isTown || def.bh <= 0) return 0;
    return Math.max(1000, Math.round(def.bh * BOSS_HP_MULT));
  };

  const ensureCanonicalBossRecord = (
    room: RoomState,
    mapIdx: number,
    now = Date.now()
  ): { rec: ServerMobRecord | null; justRespawned: boolean } => {
    const mobMap = getMapMobs(room, mapIdx);
    const existing = mobMap.get('boss_main');
    if (!isNaturalBossMap(mapIdx)) {
      if (existing && existing.hp <= 0 && existing.respawnAt > 0 && now >= existing.respawnAt) {
        mobMap.delete('boss_main');
        return { rec: null, justRespawned: false };
      }
      return { rec: existing || null, justRespawned: false };
    }

    const canonicalMax = getCanonicalBossMaxHp(mapIdx);
    if (!existing) {
      const fresh: ServerMobRecord = {
        id: 'boss_main',
        hp: canonicalMax,
        maxHp: canonicalMax,
        baseMax: canonicalMax,
        x: 0,
        z: -40,
        homeX: 0,
        homeZ: -40,
        ry: 0,
        enraged: false,
        summoned: false,
        respawned: false,
        spawnSeq: 1,
        respawnAt: 0,
        killedByUid: null,
        killedByName: null,
        ts: now,
      };
      mobMap.set('boss_main', fresh);
      return { rec: fresh, justRespawned: false };
    }

    if (existing.hp <= 0 && existing.respawnAt > 0 && now >= existing.respawnAt) {
      const respawnedRec: ServerMobRecord = {
        ...existing,
        hp: canonicalMax,
        maxHp: canonicalMax,
        baseMax: canonicalMax,
        x: existing.homeX ?? 0,
        z: existing.homeZ ?? -40,
        ry: 0,
        enraged: false,
        summoned: false,
        respawned: true,
        spawnSeq: now,
        respawnAt: 0,
        killedByUid: null,
        killedByName: null,
        updatedBy: 'SERVER',
        ts: now,
      };
      mobMap.set('boss_main', respawnedRec);
      return { rec: respawnedRec, justRespawned: true };
    }

    if (existing.maxHp !== canonicalMax || existing.baseMax !== canonicalMax) {
      const ratio = existing.maxHp > 0 ? clamp(existing.hp / existing.maxHp, 0, 1) : 1;
      const normalizedHp = existing.hp <= 0 ? 0 : Math.max(1, Math.round(ratio * canonicalMax));
      const normalized: ServerMobRecord = {
        ...existing,
        hp: normalizedHp,
        maxHp: canonicalMax,
        baseMax: canonicalMax,
      };
      mobMap.set('boss_main', normalized);
      return { rec: normalized, justRespawned: false };
    }

    return { rec: existing, justRespawned: false };
  };

  const buildBossStatusPayload = (mapIdx: number, rec: ServerMobRecord) => ({
    mapIdx,
    mapName: MAPS[mapIdx]?.n || '',
    bossName: MAPS[mapIdx]?.bn || '',
    alive: rec.hp > 0,
    hp: rec.hp,
    maxHp: rec.maxHp,
    respawnAt: rec.respawnAt || 0,
    killedByName: rec.killedByName || null,
  });

  const buildBossStatusList = (srvId: ServerId, now = Date.now()) => {
    const room = rooms[srvId];
    const list: ReturnType<typeof buildBossStatusPayload>[] = [];
    for (let i = 0; i < MAPS.length; i++) {
      if (!isNaturalBossMap(i)) continue;
      const { rec } = ensureCanonicalBossRecord(room, i, now);
      if (rec) list.push(buildBossStatusPayload(i, rec));
    }
    return list;
  };

  const serializeTradeFor = (session: ServerTradeSession, viewerUid: string): TradeSessionState => {
    const isA = session.a.uid === viewerUid;
    return {
      id: session.id,
      serverId: session.serverId,
      me: isA ? { ...session.a } : { ...session.b },
      partner: isA ? { ...session.b } : { ...session.a },
      status: session.status,
    };
  };

  const sendTradeSessionToBoth = (session: ServerTradeSession) => {
    const pA = rooms[session.serverId].players.get(session.a.uid);
    const pB = rooms[session.serverId].players.get(session.b.uid);
    if (pA) sendJson(pA.ws, { type: 'trade:session', session: serializeTradeFor(session, session.a.uid) });
    if (pB) sendJson(pB.ws, { type: 'trade:session', session: serializeTradeFor(session, session.b.uid) });
  };

  const cancelTradeSession = (session: ServerTradeSession, reason: string) => {
    if (session.status !== 'open') return;
    session.status = 'cancelled';
    activeTradesById.delete(session.id);
    if (activeTradeByUid.get(session.a.uid) === session.id) activeTradeByUid.delete(session.a.uid);
    if (activeTradeByUid.get(session.b.uid) === session.id) activeTradeByUid.delete(session.b.uid);
    const pA = rooms[session.serverId].players.get(session.a.uid);
    const pB = rooms[session.serverId].players.get(session.b.uid);
    if (pA) sendJson(pA.ws, { type: 'trade:cancelled', tradeId: session.id, reason });
    if (pB) sendJson(pB.ws, { type: 'trade:cancelled', tradeId: session.id, reason });
  };

  const serializeDuel = (duel: ServerDuelSession, winnerUid?: string | null, reason?: string): DuelSessionState => ({
    id: duel.id,
    serverId: duel.serverId,
    mapIdx: duel.mapIdx,
    phase: duel.phase,
    countdownEndsAt: duel.countdownEndsAt,
    endsAt: duel.endsAt,
    serverNow: Date.now(),
    p1: { ...duel.p1 },
    p2: { ...duel.p2 },
    winnerUid,
    reason,
  });

  const sendDuelStateToBoth = (duel: ServerDuelSession, winnerUid?: string | null, reason?: string) => {
    const payload = { type: 'duel:state', duel: serializeDuel(duel, winnerUid, reason) };
    const p1 = rooms[duel.serverId].players.get(duel.p1.uid);
    const p2 = rooms[duel.serverId].players.get(duel.p2.uid);
    if (p1) sendJson(p1.ws, payload);
    if (p2) sendJson(p2.ws, payload);
  };

  const finishDuelSession = (duel: ServerDuelSession, winnerUid: string | null, reason: string) => {
    if (duel.phase === 'ended') return;
    duel.phase = 'ended';
    if (duel.countdownTimer) {
      clearTimeout(duel.countdownTimer);
      duel.countdownTimer = null;
    }
    if (duel.endTimer) {
      clearTimeout(duel.endTimer);
      duel.endTimer = null;
    }
    activeDuelsById.delete(duel.id);
    if (activeDuelByUid.get(duel.p1.uid) === duel.id) activeDuelByUid.delete(duel.p1.uid);
    if (activeDuelByUid.get(duel.p2.uid) === duel.id) activeDuelByUid.delete(duel.p2.uid);
    sendDuelStateToBoth(duel, winnerUid, reason);
  };

  const sendWorldSnapshot = (ws: WebSocket, srvId: ServerId, mapIdx: number) => {
    const room = rooms[srvId];
    const now = Date.now();
    const players: ReturnType<typeof serializePlayer>[] = [];
    for (const p of room.players.values()) {
      if (p.map === mapIdx && now - p.lastSeen <= STALE_PLAYER_MS) {
        players.push(serializePlayer(p));
      }
    }

    const dropMap = getMapDrops(room, mapIdx);
    const drops: Omit<ServerDropRecord, 'claimed'>[] = [];
    for (const [id, d] of dropMap.entries()) {
      if (d.claimed || now - d.createdAt > DROP_TTL_MS) {
        dropMap.delete(id);
        continue;
      }
      drops.push({
        id: d.id,
        type: d.type,
        amount: d.amount,
        potTier: d.potTier,
        label: d.label,
        x: d.x,
        z: d.z,
        by: d.by,
        createdAt: d.createdAt,
      });
    }

    const chestMap = getMapChests(room, mapIdx);
    const chests: Record<string, { opened: boolean; respawnAt: number }> = {};
    for (const [idx, respawnAt] of chestMap.entries()) {
      if (respawnAt > now) {
        chests[String(idx)] = { opened: true, respawnAt };
      } else {
        chestMap.delete(idx);
      }
    }

    ensureCanonicalBossRecord(room, mapIdx, now);
    const mobMap = getMapMobs(room, mapIdx);
    const mobs: Record<string, ServerMobRecord> = {};
    for (const [mobId, m] of mobMap.entries()) {
      mobs[mobId] = m;
    }

    sendJson(ws, {
      type: 'world:snapshot',
      serverId: srvId,
      mapIdx,
      players,
      drops,
      chests,
      mobs,
    });
  };

  const cleanupUserSocialState = (uid: string, leaveReason: string) => {
    const tId = activeTradeByUid.get(uid);
    if (tId) {
      const sess = activeTradesById.get(tId);
      if (sess) cancelTradeSession(sess, leaveReason);
    }
    const dId = activeDuelByUid.get(uid);
    if (dId) {
      const duel = activeDuelsById.get(dId);
      if (duel) {
        const oppUid = duel.p1.uid === uid ? duel.p2.uid : duel.p1.uid;
        finishDuelSession(duel, oppUid, 'คู่ต่อสู้ออกจากเกมหรือตัดการเชื่อมต่อ');
      }
    }
  };

  const removePlayerFromRoom = (ws: WebSocket) => {
    const meta = clientMeta.get(ws);
    if (!meta || !meta.serverId || !meta.uid) return;
    const room = rooms[meta.serverId];
    const existing = room.players.get(meta.uid);
    if (existing && existing.ws === ws) {
      cleanupUserSocialState(meta.uid, 'คู่เทรดออกจากเกม');
      room.players.delete(meta.uid);
      broadcastToRoom(meta.serverId, { type: 'player:remove', uid: meta.uid }, ws);
      broadcastRosterSoon();
    }
    meta.serverId = null;
    meta.uid = null;
  };

  const parseIncomingPlayer = (
    raw: Record<string, unknown>,
    ws: WebSocket,
    fallbackUid?: string
  ): ServerPlayerRecord | null => {
    const uid = String(raw.uid || fallbackUid || '').trim().slice(0, 128);
    if (!uid) return null;
    const app = (raw.appearance as Record<string, unknown>) || {};
    return {
      uid,
      username: sanitizeName(raw.username),
      classId: normalizeClassId(raw.classId),
      lv: Math.floor(clamp(Number(raw.lv || 1), 1, MAX_LEVEL)),
      cp: Math.floor(clamp(Number(raw.cp || 50), 50, 50000000)),
      fashion: typeof raw.fashion === 'string' ? raw.fashion.slice(0, 16) : 'f0',
      appearance: {
        skinTone: typeof app.skinTone === 'string' ? app.skinTone.slice(0, 16) : '#f3c6a5',
        hairColor: typeof app.hairColor === 'string' ? app.hairColor.slice(0, 16) : '#2c221e',
        hairStyle: Math.floor(clamp(Number(app.hairStyle || 0), 0, 2)),
        accentColor: typeof app.accentColor === 'string' ? app.accentColor.slice(0, 16) : '#38bdf8',
      },
      gearMaxPlus: Math.floor(clamp(Number(raw.gearMaxPlus || 0), 0, 15)),
      hp: Math.floor(clamp(Number(raw.hp ?? 100), 0, 50000000)),
      maxHp: Math.floor(clamp(Number(raw.maxHp ?? 100), 1, 50000000)),
      gold: Math.floor(clamp(Number(raw.gold ?? 0), 0, 2000000000)),
      st: Math.floor(clamp(Number(raw.st ?? 0), 0, 100000000)),
      map: Math.floor(clamp(Number(raw.map || 0), 0, MAPS.length - 1)),
      x: Number(clamp(Number(raw.x || 0), -130, 130).toFixed(2)),
      y: Number(clamp(Number(raw.y || 0), -10, 40).toFixed(2)),
      z: Number(clamp(Number(raw.z || 0), -130, 130).toFixed(2)),
      ry: Number(clamp(Number(raw.ry || 0), -100, 100).toFixed(2)),
      isDead: Boolean(raw.isDead) || Number(raw.hp ?? 1) <= 0,
      lastSeen: Date.now(),
      ws,
    };
  };

  // Periodic stale player, drop, chest, invite & canonical boss respawn tick
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    let rosterChanged = false;
    (['SL-1', 'SL-2'] as ServerId[]).forEach((srvId) => {
      const room = rooms[srvId];
      for (const [uid, p] of room.players.entries()) {
        if (now - p.lastSeen > STALE_PLAYER_MS || p.ws.readyState !== WebSocket.OPEN) {
          cleanupUserSocialState(uid, 'คู่เทรดขาดการเชื่อมต่อ');
          room.players.delete(uid);
          broadcastToRoom(srvId, { type: 'player:remove', uid });
          rosterChanged = true;
        }
      }
      for (const dropMap of room.drops.values()) {
        for (const [dId, d] of dropMap.entries()) {
          if (d.claimed || now - d.createdAt > DROP_TTL_MS) {
            dropMap.delete(dId);
          }
        }
      }
      for (const chestMap of room.chests.values()) {
        for (const [idx, resp] of chestMap.entries()) {
          if (now >= resp) chestMap.delete(idx);
        }
      }
      for (let mapIdx = 0; mapIdx < MAPS.length; mapIdx++) {
        if (!isNaturalBossMap(mapIdx)) continue;
        const { rec, justRespawned } = ensureCanonicalBossRecord(room, mapIdx, now);
        if (justRespawned && rec) {
          broadcastToRoomMap(srvId, mapIdx, { type: 'mob:update', mapIdx, mob: { ...rec, respawned: true } });
          broadcastToRoom(srvId, { type: 'boss:status', serverId: srvId, status: buildBossStatusPayload(mapIdx, rec) });
        }
      }
    });
    for (const [k, inv] of pendingTradeInvites.entries()) {
      if (now >= inv.expiresAt) pendingTradeInvites.delete(k);
    }
    for (const [k, inv] of pendingDuelInvites.entries()) {
      if (now >= inv.expiresAt) pendingDuelInvites.delete(k);
    }
    if (rosterChanged) broadcastRosterSoon();
  }, 4000);

  wss.on('close', () => clearInterval(cleanupInterval));

  wss.on('connection', (ws) => {
    clientMeta.set(ws, {
      serverId: null,
      uid: null,
      lastPvpByTarget: new Map(),
      dropSpawnTimestamps: [],
    });

    // Send live server roster and runtime multipliers immediately on connect
    sendJson(ws, {
      type: 'roster',
      sl1: buildRosterList('SL-1'),
      sl2: buildRosterList('SL-2'),
    });
    sendJson(ws, {
      type: 'world:runtime',
      runtime: adminStore.getRuntimeState(),
    });

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');
      const meta = clientMeta.get(ws)!;

      if (type === 'ping') {
        sendJson(ws, { type: 'pong', serverTs: Date.now(), clientTs: msg.clientTs || 0 });
        return;
      }

      if (type === 'join') {
        const srvId: ServerId = msg.serverId === 'SL-2' ? 'SL-2' : 'SL-1';
        const rawPlayer = (msg.player as Record<string, unknown>) || {};
        const parsed = parseIncomingPlayer(rawPlayer, ws);
        if (!parsed) return;

        const ban = adminStore.isBanned(parsed.uid, parsed.username);
        if (ban) {
          sendJson(ws, { type: 'admin:banned', reason: ban.reason });
          setTimeout(() => {
            try {
              ws.close(4003, 'BANNED');
            } catch {
              // ignore
            }
          }, 50);
          return;
        }

        if (meta.serverId && (meta.serverId !== srvId || meta.uid !== parsed.uid)) {
          removePlayerFromRoom(ws);
        }

        const prevSocketPlayer = rooms[srvId].players.get(parsed.uid);
        if (prevSocketPlayer && prevSocketPlayer.ws !== ws) {
          try {
            prevSocketPlayer.ws.close();
          } catch {
            // ignore
          }
        }

        meta.serverId = srvId;
        meta.uid = parsed.uid;
        rooms[srvId].players.set(parsed.uid, parsed);

        sendWorldSnapshot(ws, srvId, parsed.map);
        sendJson(ws, {
          type: 'boss:status_all',
          serverId: srvId,
          statuses: buildBossStatusList(srvId),
        });
        broadcastToRoom(srvId, { type: 'player:upsert', player: serializePlayer(parsed) }, ws);
        broadcastRosterSoon();
        return;
      }

      if (type === 'leave') {
        removePlayerFromRoom(ws);
        return;
      }

      if (!meta.serverId || !meta.uid) return;
      const srvId = meta.serverId;
      const room = rooms[srvId];
      const selfPlayer = room.players.get(meta.uid);

      if (type === 'presence') {
        const rawPlayer = (msg.player as Record<string, unknown>) || {};
        const parsed = parseIncomingPlayer(rawPlayer, ws, meta.uid);
        if (!parsed) return;

        const ban = adminStore.isBanned(parsed.uid, parsed.username);
        if (ban) {
          sendJson(ws, { type: 'admin:banned', reason: ban.reason });
          removePlayerFromRoom(ws);
          setTimeout(() => {
            try {
              ws.close(4003, 'BANNED');
            } catch {
              // ignore
            }
          }, 50);
          return;
        }

        const prevMap = selfPlayer?.map;
        const prevLv = selfPlayer?.lv;
        room.players.set(meta.uid, parsed);
        broadcastToRoom(srvId, { type: 'player:upsert', player: serializePlayer(parsed) }, ws);

        // Sync active duel HP or auto-forfeit if duelist left map
        const activeDuelId = activeDuelByUid.get(meta.uid);
        if (activeDuelId) {
          const duel = activeDuelsById.get(activeDuelId);
          if (duel && duel.phase !== 'ended') {
            if (parsed.map !== duel.mapIdx) {
              const oppUid = duel.p1.uid === meta.uid ? duel.p2.uid : duel.p1.uid;
              finishDuelSession(duel, oppUid, `${parsed.username} ออกนอกแผนที่ประลอง`);
            } else if (duel.phase === 'active') {
              const side = duel.p1.uid === meta.uid ? duel.p1 : duel.p2;
              const prevSideHp = side.hp;
              side.hp = parsed.hp;
              side.maxHp = parsed.maxHp;
              side.cp = parsed.cp;
              side.lv = parsed.lv;
              if (parsed.isDead || parsed.hp <= 0) {
                side.hp = 0;
                const oppUid = duel.p1.uid === meta.uid ? duel.p2.uid : duel.p1.uid;
                finishDuelSession(duel, oppUid, 'น็อกเอาท์! คู่ต่อสู้ HP หมด');
              } else if (prevSideHp !== parsed.hp && Date.now() - duel.lastBroadcastAt >= 180) {
                duel.lastBroadcastAt = Date.now();
                sendDuelStateToBoth(duel);
              }
            }
          }
        }

        // Cancel open trade if player changed map
        if (prevMap !== undefined && prevMap !== parsed.map) {
          const activeTradeId = activeTradeByUid.get(meta.uid);
          if (activeTradeId) {
            const trade = activeTradesById.get(activeTradeId);
            if (trade) cancelTradeSession(trade, `${parsed.username} ย้ายแผนที่`);
          }
        }

        if (prevMap !== parsed.map) {
          sendWorldSnapshot(ws, srvId, parsed.map);
          broadcastRosterSoon();
        } else if (prevLv !== parsed.lv) {
          broadcastRosterSoon();
        }
        return;
      }

      if (type === 'map:sync') {
        const mapIdx = Math.floor(clamp(Number(msg.mapIdx || 0), 0, MAPS.length - 1));
        sendWorldSnapshot(ws, srvId, mapIdx);
        return;
      }

      if (type === 'fx' && msg.fx && typeof msg.fx === 'object') {
        const fx = msg.fx as Record<string, unknown>;
        const mapIdx = Math.floor(clamp(Number(fx.map ?? selfPlayer?.map ?? 0), 0, MAPS.length - 1));
        broadcastToRoomMap(
          srvId,
          mapIdx,
          {
            type: 'fx',
            fx: {
              ...fx,
              uid: meta.uid,
              map: mapIdx,
              ts: Date.now(),
            },
          },
          ws
        );
        return;
      }

      if (type === 'drop:spawn' && msg.drop && typeof msg.drop === 'object') {
        const now = Date.now();
        // Anti-dupe rate limit: max 36 drop spawns per 4 seconds per player (supports AoE multi-kills)
        meta.dropSpawnTimestamps = meta.dropSpawnTimestamps.filter((t) => now - t < 4000);
        if (meta.dropSpawnTimestamps.length >= 36) return;
        meta.dropSpawnTimestamps.push(now);

        const mapIdx = Math.floor(clamp(Number(msg.mapIdx ?? selfPlayer?.map ?? 0), 0, MAPS.length - 1));
        const d = msg.drop as Record<string, unknown>;
        const dropType = d.type === 'st' || d.type === 'pot' ? d.type : 'gold';
        const maxAmount = dropType === 'gold' ? 250000 : dropType === 'st' ? 100 : 10;
        const amount = Math.floor(clamp(Number(d.amount || 1), 1, maxAmount));
        const id =
          typeof d.id === 'string' && d.id.length > 0 && d.id.length <= 80
            ? d.id
            : `ws_${now}_${Math.random().toString(36).slice(2, 9)}`;

        const mapDrops = getMapDrops(room, mapIdx);
        if (mapDrops.has(id)) return;
        const potTier: PotionTier | undefined =
          dropType === 'pot'
            ? d.potTier === 3
              ? 3
              : d.potTier === 2
              ? 2
              : 1
            : undefined;
        const record: ServerDropRecord = {
          id,
          type: dropType,
          amount,
          potTier,
          label: sanitizeName(d.label || (dropType === 'st' ? `💎 +${amount}` : dropType === 'pot' ? `🧪 Lv.${potTier || 1} +${amount}` : `💰 +${amount}G`)),
          x: Number(clamp(Number(d.x || 0), -130, 130).toFixed(2)),
          z: Number(clamp(Number(d.z || 0), -130, 130).toFixed(2)),
          by: meta.uid,
          createdAt: now,
          claimed: false,
        };
        mapDrops.set(id, record);
        broadcastToRoomMap(srvId, mapIdx, {
          type: 'drop:added',
          mapIdx,
          drop: {
            id: record.id,
            type: record.type,
            amount: record.amount,
            potTier: record.potTier,
            label: record.label,
            x: record.x,
            z: record.z,
            by: record.by,
            createdAt: record.createdAt,
          },
        });
        return;
      }

      if (type === 'drop:claim') {
        const mapIdx = Math.floor(clamp(Number(msg.mapIdx ?? selfPlayer?.map ?? 0), 0, MAPS.length - 1));
        const dropId = String(msg.dropId || '').trim();
        if (!dropId) return;
        const mapDrops = getMapDrops(room, mapIdx);
        const drop = mapDrops.get(dropId);
        if (!drop || drop.claimed) {
          sendJson(ws, { type: 'drop:claim_result', dropId, ok: false });
          return;
        }
        // Atomic server-side claim prevents any item duplication or ghost deletion
        drop.claimed = true;
        mapDrops.delete(dropId);
        sendJson(ws, {
          type: 'drop:claim_result',
          dropId,
          ok: true,
          dropType: drop.type,
          amount: drop.amount,
          potTier: drop.potTier,
          label: drop.label,
        });
        broadcastToRoomMap(srvId, mapIdx, { type: 'drop:removed', mapIdx, dropId });
        return;
      }

      if (type === 'chest:claim') {
        const mapIdx = Math.floor(clamp(Number(msg.mapIdx ?? selfPlayer?.map ?? 0), 0, MAPS.length - 1));
        const chestIdx = Math.floor(clamp(Number(msg.chestIdx ?? -1), 0, 20));
        if (chestIdx < 0) return;
        const now = Date.now();
        const chestMap = getMapChests(room, mapIdx);
        const existingRespawn = chestMap.get(chestIdx) || 0;
        if (existingRespawn > now) {
          sendJson(ws, { type: 'chest:claim_result', mapIdx, chestIdx, ok: false, respawnAt: existingRespawn });
          return;
        }
        const respawnAt = now + CHEST_RESPAWN_MS;
        chestMap.set(chestIdx, respawnAt);
        sendJson(ws, { type: 'chest:claim_result', mapIdx, chestIdx, ok: true, respawnAt });
        broadcastToRoomMap(srvId, mapIdx, {
          type: 'chest:state',
          mapIdx,
          chestIdx,
          opened: true,
          respawnAt,
        });
        return;
      }

      if ((type === 'mob:update' || type === 'mob:move') && msg.mob && typeof msg.mob === 'object') {
        const mapIdx = Math.floor(clamp(Number(msg.mapIdx ?? selfPlayer?.map ?? 0), 0, MAPS.length - 1));
        const m = msg.mob as Record<string, unknown>;
        const mobId = String(m.id || '').trim().slice(0, 64);
        if (!mobId) return;
        const mobMap = getMapMobs(room, mapIdx);
        const now = Date.now();
        const isBossMain = mobId === 'boss_main';
        const prev = isBossMain
          ? ensureCanonicalBossRecord(room, mapIdx, now).rec || mobMap.get(mobId)
          : mobMap.get(mobId);

        if (type === 'mob:move') {
          if (prev && prev.hp <= 0) return;
          const x = m.x !== undefined ? Number(clamp(Number(m.x), -130, 130).toFixed(2)) : prev?.x ?? 0;
          const z = m.z !== undefined ? Number(clamp(Number(m.z), -130, 130).toFixed(2)) : prev?.z ?? 0;
          const ry = m.ry !== undefined ? Number(clamp(Number(m.ry), -100, 100).toFixed(2)) : prev?.ry ?? 0;
          if (!prev) {
            broadcastToRoomMap(
              srvId,
              mapIdx,
              {
                type: 'mob:update',
                mapIdx,
                mob: {
                  id: mobId,
                  x,
                  z,
                  ry,
                  enraged: Boolean(m.enraged),
                  moverUid: meta.uid,
                  atkAt: m.atkAt !== undefined ? now : undefined,
                  ts: now,
                },
              },
              ws
            );
            return;
          }
          const nextRec: ServerMobRecord = {
            ...prev,
            x,
            z,
            ry,
            enraged: m.enraged !== undefined ? Boolean(m.enraged) : prev.enraged,
            respawned: false,
            summoned: false,
            moverUid: meta.uid,
            atkAt: m.atkAt !== undefined ? now : prev.atkAt,
            ts: now,
          };
          mobMap.set(mobId, nextRec);
          broadcastToRoomMap(srvId, mapIdx, { type: 'mob:update', mapIdx, mob: nextRec }, ws);
          return;
        }

        // Canonical server-authoritative boss handling (fixes 1-shot bug & syncs 30-min cooldown server-wide)
        if (isBossMain) {
          const canonicalMax = prev?.maxHp || getCanonicalBossMaxHp(mapIdx) || Math.max(1000, Math.round(Number(m.maxHp || 1000)));
          const incomingSeq = Number(m.spawnSeq || 0);
          const prevSeq = Number(prev?.spawnSeq || 0);
          const wantsRespawn = Boolean(m.respawned) || (incomingSeq > 0 && prevSeq > 0 && incomingSeq > prevSeq);

          if (prev && prev.hp <= 0 && prev.respawnAt > now) {
            // Boss is dead on server cooldown — reject hit/early respawn and sync authoritative dead state back to caller
            sendJson(ws, { type: 'mob:update', mapIdx, mob: { ...prev, authoritative: true } });
            return;
          }

          if (wantsRespawn && (!prev || prev.hp <= 0 || now >= (prev.respawnAt || 0))) {
            const nextSeq = incomingSeq || (prevSeq || 0) + 1 || now;
            const respawnRec: ServerMobRecord = {
              id: 'boss_main',
              hp: canonicalMax,
              maxHp: canonicalMax,
              baseMax: canonicalMax,
              x: m.x !== undefined ? Number(clamp(Number(m.x), -130, 130).toFixed(2)) : prev?.x ?? 0,
              z: m.z !== undefined ? Number(clamp(Number(m.z), -130, 130).toFixed(2)) : prev?.z ?? -40,
              homeX: m.homeX !== undefined ? Number(clamp(Number(m.homeX), -130, 130).toFixed(2)) : prev?.homeX ?? 0,
              homeZ: m.homeZ !== undefined ? Number(clamp(Number(m.homeZ), -130, 130).toFixed(2)) : prev?.homeZ ?? -40,
              ry: m.ry !== undefined ? Number(clamp(Number(m.ry), -100, 100).toFixed(2)) : 0,
              enraged: false,
              summoned: false,
              respawned: true,
              spawnSeq: nextSeq,
              respawnAt: 0,
              killedByUid: null,
              killedByName: null,
              updatedBy: meta.uid,
              moverUid: meta.uid,
              ts: now,
            };
            mobMap.set('boss_main', respawnRec);
            broadcastToRoomMap(srvId, mapIdx, { type: 'mob:update', mapIdx, mob: respawnRec }, ws);
            broadcastToRoom(srvId, {
              type: 'boss:status',
              serverId: srvId,
              status: buildBossStatusPayload(mapIdx, respawnRec),
            });
            return;
          }

          const currentHp = prev && prev.hp > 0 ? prev.hp : canonicalMax;
          const incomingDmg = Number(m.dmg || 0);
          let nextHp = currentHp;
          if (Number.isFinite(incomingDmg) && incomingDmg > 0) {
            const boundedDmg = Math.max(1, Math.min(canonicalMax, Math.round(incomingDmg)));
            nextHp = Math.max(0, currentHp - boundedDmg);
          } else if (m.hp !== undefined && Number.isFinite(Number(m.hp))) {
            const reportedHp = Math.max(0, Math.min(canonicalMax, Math.round(Number(m.hp))));
            if (reportedHp <= 0 && m.killedByUid && currentHp <= canonicalMax * 0.45) {
              nextHp = 0;
            } else if (reportedHp > 0 && reportedHp < currentHp && currentHp - reportedHp <= canonicalMax * 0.45) {
              nextHp = reportedHp;
            }
          }

          const justDied = nextHp <= 0 && currentHp > 0;
          const nextRespawnAt = justDied ? now + BOSS_RESPAWN_MS : nextHp <= 0 ? prev?.respawnAt || now + BOSS_RESPAWN_MS : 0;
          const nextRec: ServerMobRecord = {
            id: 'boss_main',
            hp: nextHp,
            maxHp: canonicalMax,
            baseMax: canonicalMax,
            x: m.x !== undefined ? Number(clamp(Number(m.x), -130, 130).toFixed(2)) : prev?.x ?? 0,
            z: m.z !== undefined ? Number(clamp(Number(m.z), -130, 130).toFixed(2)) : prev?.z ?? -40,
            homeX: prev?.homeX ?? 0,
            homeZ: prev?.homeZ ?? -40,
            ry: m.ry !== undefined ? Number(clamp(Number(m.ry), -100, 100).toFixed(2)) : prev?.ry ?? 0,
            enraged: nextHp > 0 ? nextHp <= canonicalMax * 0.4 || Boolean(m.enraged) : false,
            summoned: false,
            respawned: false,
            spawnSeq: prev?.spawnSeq || 1,
            respawnAt: nextRespawnAt,
            killedByUid: nextHp <= 0 ? String(m.killedByUid || prev?.killedByUid || meta.uid) : null,
            killedByName: nextHp <= 0 ? sanitizeName(m.killedByName || prev?.killedByName || selfPlayer?.username) : null,
            updatedBy: meta.uid,
            moverUid: m.moverUid ? String(m.moverUid) : meta.uid,
            dmg: incomingDmg > 0 ? Math.round(incomingDmg) : undefined,
            dmgCr: m.dmgCr !== undefined ? Boolean(m.dmgCr) : undefined,
            dmgAt: incomingDmg > 0 ? now : undefined,
            ts: now,
          };
          mobMap.set('boss_main', nextRec);
          broadcastToRoomMap(srvId, mapIdx, { type: 'mob:update', mapIdx, mob: nextRec }, ws);
          if (justDied || (m.hp !== undefined && Math.abs(nextHp - Number(m.hp)) > 0)) {
            sendJson(ws, { type: 'mob:update', mapIdx, mob: { ...nextRec, authoritative: true } });
          }
          if (justDied) {
            broadcastToRoom(srvId, {
              type: 'boss:status',
              serverId: srvId,
              status: buildBossStatusPayload(mapIdx, nextRec),
            });
          }
          return;
        }

        const incomingSeq = Number(m.spawnSeq || 0);
        const prevSeq = Number(prev?.spawnSeq || 0);
        const isRespawn = Boolean(m.respawned) || (incomingSeq > 0 && prevSeq > 0 && incomingSeq > prevSeq);
        let nextHp = m.hp !== undefined ? Math.max(0, Math.round(Number(m.hp))) : prev?.hp ?? 100;
        const maxHp = Math.max(1, Math.round(Number(m.maxHp || prev?.maxHp || 100)));

        // Authoritative monotonic HP guard on server using normalized HP ratios across player levels
        if (prev && !isRespawn) {
          if (prev.hp <= 0 && ((prev.respawnAt && now < prev.respawnAt) || now - prev.ts < 3000)) {
            nextHp = 0;
          } else if (prev.hp > 0) {
            const prevRatio = prev.maxHp > 0 ? prev.hp / prev.maxHp : 1;
            const nextRatio = maxHp > 0 ? nextHp / maxHp : 1;
            if (nextRatio > prevRatio) {
              const incomingDmg = Number(m.dmg || 0);
              if (Number.isFinite(incomingDmg) && incomingDmg > 0) {
                nextHp = Math.max(0, Math.round(prevRatio * maxHp - incomingDmg));
              } else {
                nextHp = Math.max(0, Math.round(prevRatio * maxHp));
              }
            }
          }
        }

        const nextSeq = isRespawn ? (incomingSeq || prevSeq + 1 || now) : (incomingSeq || prevSeq || 1);
        const nextRec: ServerMobRecord = {
          id: mobId,
          hp: nextHp,
          maxHp,
          baseMax: Math.max(1, Math.round(Number(m.baseMax || prev?.baseMax || maxHp))),
          x: m.x !== undefined ? Number(clamp(Number(m.x), -130, 130).toFixed(2)) : prev?.x ?? 0,
          z: m.z !== undefined ? Number(clamp(Number(m.z), -130, 130).toFixed(2)) : prev?.z ?? 0,
          homeX: m.homeX !== undefined ? Number(clamp(Number(m.homeX), -130, 130).toFixed(2)) : prev?.homeX,
          homeZ: m.homeZ !== undefined ? Number(clamp(Number(m.homeZ), -130, 130).toFixed(2)) : prev?.homeZ,
          ry: m.ry !== undefined ? Number(clamp(Number(m.ry), -100, 100).toFixed(2)) : prev?.ry ?? 0,
          enraged: m.enraged !== undefined ? Boolean(m.enraged) : prev?.enraged ?? false,
          summoned: false,
          respawned: false,
          spawnSeq: nextSeq,
          respawnAt: m.respawnAt !== undefined ? Number(m.respawnAt) : prev?.respawnAt ?? 0,
          killedByUid: isRespawn ? null : m.killedByUid !== undefined ? (m.killedByUid as string | null) : prev?.killedByUid,
          killedByName: isRespawn ? null : m.killedByName !== undefined ? (m.killedByName as string | null) : prev?.killedByName,
          updatedBy: meta.uid,
          moverUid: m.moverUid ? String(m.moverUid) : meta.uid,
          dmg: m.dmg !== undefined ? Number(m.dmg) : undefined,
          dmgCr: m.dmgCr !== undefined ? Boolean(m.dmgCr) : undefined,
          dmgAt: m.dmgAt !== undefined ? now : undefined,
          ts: now,
        };
        mobMap.set(mobId, nextRec);
        broadcastToRoomMap(srvId, mapIdx, { type: 'mob:update', mapIdx, mob: { ...nextRec, respawned: isRespawn } }, ws);
        return;
      }

      // ===== Player-to-Player Trade Flow =====
      if (type === 'trade:request') {
        const targetUid = String(msg.targetUid || '').trim();
        if (!targetUid || targetUid === meta.uid) return;
        const targetPlayer = room.players.get(targetUid);
        if (!targetPlayer || targetPlayer.isDead) {
          sendJson(ws, { type: 'trade:notice', ok: false, message: 'ไม่พบผู้เล่นเป้าหมายหรือผู้เล่นกำลังล้มลง' });
          return;
        }
        if ((selfPlayer && MAPS[selfPlayer.map]?.isArena) || MAPS[targetPlayer.map]?.isArena) {
          sendJson(ws, { type: 'trade:notice', ok: false, message: 'ไม่สามารถส่งคำขอเทรดภายในลานประลองได้' });
          return;
        }
        if (activeTradeByUid.has(meta.uid) || activeTradeByUid.has(targetUid)) {
          sendJson(ws, { type: 'trade:notice', ok: false, message: 'ผู้เล่นกำลังอยู่ในระหว่างการเทรดอื่น' });
          return;
        }
        const now = Date.now();
        const expiresAt = now + 25000;
        const key = `${meta.uid}->${targetUid}`;
        pendingTradeInvites.set(key, {
          fromUid: meta.uid,
          toUid: targetUid,
          serverId: srvId,
          mapIdx: selfPlayer?.map ?? 0,
          expiresAt,
        });
        sendJson(targetPlayer.ws, {
          type: 'trade:invite',
          invite: {
            fromUid: meta.uid,
            fromName: selfPlayer?.username || 'นักผจญภัย',
            lv: selfPlayer?.lv || 1,
            classId: selfPlayer?.classId || 'swordsman',
            expiresAt,
          },
        });
        sendJson(ws, { type: 'trade:notice', ok: true, message: `ส่งคำขอเทรดไปยัง ${targetPlayer.username} แล้ว` });
        return;
      }

      if (type === 'trade:respond') {
        const fromUid = String(msg.fromUid || '').trim();
        const accept = Boolean(msg.accept);
        const key = `${fromUid}->${meta.uid}`;
        const inv = pendingTradeInvites.get(key);
        pendingTradeInvites.delete(key);
        if (!inv || Date.now() >= inv.expiresAt) {
          sendJson(ws, { type: 'trade:notice', ok: false, message: 'คำขอเทรดหมดอายุแล้ว' });
          return;
        }
        const requester = room.players.get(fromUid);
        if (!requester || !selfPlayer) {
          sendJson(ws, { type: 'trade:notice', ok: false, message: 'ผู้เล่นอีกฝ่ายออฟไลน์แล้ว' });
          return;
        }
        if (!accept) {
          sendJson(requester.ws, { type: 'trade:notice', ok: false, message: `${selfPlayer.username} ปฏิเสธคำขอเทรด` });
          return;
        }
        if (activeTradeByUid.has(fromUid) || activeTradeByUid.has(meta.uid)) {
          sendJson(ws, { type: 'trade:notice', ok: false, message: 'มีฝ่ายใดฝ่ายหนึ่งกำลังเทรดอยู่แล้ว' });
          return;
        }
        const tradeId = `tr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const session: ServerTradeSession = {
          id: tradeId,
          serverId: srvId,
          a: { uid: requester.uid, name: requester.username, gold: 0, st: 0, locked: false, confirmed: false },
          b: { uid: selfPlayer.uid, name: selfPlayer.username, gold: 0, st: 0, locked: false, confirmed: false },
          status: 'open',
          createdAt: Date.now(),
        };
        activeTradesById.set(tradeId, session);
        activeTradeByUid.set(requester.uid, tradeId);
        activeTradeByUid.set(selfPlayer.uid, tradeId);
        sendTradeSessionToBoth(session);
        return;
      }

      if (type === 'trade:offer') {
        const tradeId = String(msg.tradeId || activeTradeByUid.get(meta.uid) || '');
        const session = activeTradesById.get(tradeId);
        if (!session || session.status !== 'open' || !selfPlayer) return;
        const side = session.a.uid === meta.uid ? session.a : session.b.uid === meta.uid ? session.b : null;
        if (!side) return;
        const gold = Math.floor(clamp(Number(msg.gold || 0), 0, selfPlayer.gold));
        const st = Math.floor(clamp(Number(msg.st || 0), 0, selfPlayer.st));
        side.gold = gold;
        side.st = st;
        session.a.locked = false;
        session.a.confirmed = false;
        session.b.locked = false;
        session.b.confirmed = false;
        sendTradeSessionToBoth(session);
        return;
      }

      if (type === 'trade:lock') {
        const tradeId = String(msg.tradeId || activeTradeByUid.get(meta.uid) || '');
        const session = activeTradesById.get(tradeId);
        if (!session || session.status !== 'open') return;
        const side = session.a.uid === meta.uid ? session.a : session.b.uid === meta.uid ? session.b : null;
        if (!side) return;
        const nextLocked = msg.locked !== undefined ? Boolean(msg.locked) : !side.locked;
        side.locked = nextLocked;
        if (!nextLocked) {
          session.a.confirmed = false;
          session.b.confirmed = false;
        }
        sendTradeSessionToBoth(session);
        return;
      }

      if (type === 'trade:confirm') {
        const tradeId = String(msg.tradeId || activeTradeByUid.get(meta.uid) || '');
        const session = activeTradesById.get(tradeId);
        if (!session || session.status !== 'open') return;
        const side = session.a.uid === meta.uid ? session.a : session.b.uid === meta.uid ? session.b : null;
        if (!side) return;
        if (!session.a.locked || !session.b.locked) {
          sendJson(ws, { type: 'trade:notice', ok: false, message: 'ต้องล็อคข้อเสนอทั้งสองฝ่ายก่อนกดยืนยัน' });
          return;
        }
        side.confirmed = true;
        if (!session.a.confirmed || !session.b.confirmed) {
          sendTradeSessionToBoth(session);
          return;
        }
        const pA = room.players.get(session.a.uid);
        const pB = room.players.get(session.b.uid);
        if (!pA || !pB || pA.gold < session.a.gold || pA.st < session.a.st || pB.gold < session.b.gold || pB.st < session.b.st) {
          cancelTradeSession(session, 'ยอดเงินหรือเพชรไม่เพียงพอ การเทรดถูกยกเลิก');
          return;
        }
        session.status = 'completed';
        activeTradesById.delete(session.id);
        activeTradeByUid.delete(session.a.uid);
        activeTradeByUid.delete(session.b.uid);

        pA.gold = pA.gold - session.a.gold + session.b.gold;
        pA.st = pA.st - session.a.st + session.b.st;
        pB.gold = pB.gold - session.b.gold + session.a.gold;
        pB.st = pB.st - session.b.st + session.a.st;

        sendJson(pA.ws, {
          type: 'trade:complete',
          result: {
            tradeId: session.id,
            giveGold: session.a.gold,
            giveSt: session.a.st,
            receiveGold: session.b.gold,
            receiveSt: session.b.st,
            partnerName: session.b.name,
          },
        });
        sendJson(pB.ws, {
          type: 'trade:complete',
          result: {
            tradeId: session.id,
            giveGold: session.b.gold,
            giveSt: session.b.st,
            receiveGold: session.a.gold,
            receiveSt: session.a.st,
            partnerName: session.a.name,
          },
        });
        return;
      }

      if (type === 'trade:cancel') {
        const tradeId = String(msg.tradeId || activeTradeByUid.get(meta.uid) || '');
        const session = activeTradesById.get(tradeId);
        if (session && (session.a.uid === meta.uid || session.b.uid === meta.uid)) {
          cancelTradeSession(session, `${selfPlayer?.username || 'ผู้เล่น'} ยกเลิกการเทรด`);
        }
        return;
      }

      // ===== 1v1 PvP Duel Flow (Blocked inside Free-For-All Arena) =====
      if (type === 'duel:request') {
        const targetUid = String(msg.targetUid || '').trim();
        if (!targetUid || targetUid === meta.uid || !selfPlayer) return;
        const targetPlayer = room.players.get(targetUid);
        if (!targetPlayer || targetPlayer.isDead || targetPlayer.map !== selfPlayer.map) {
          sendJson(ws, { type: 'duel:notice', ok: false, message: 'ต้องอยู่แผนที่เดียวกันและผู้เล่นต้องพร้อมประลอง' });
          return;
        }
        if (MAPS[selfPlayer.map]?.isArena || MAPS[targetPlayer.map]?.isArena) {
          sendJson(ws, { type: 'duel:notice', ok: false, message: 'ในลานประลองสามารถโจมตี PvP ได้โดยตรง ไม่ต้องท้าประลอง 1-1' });
          return;
        }
        if (activeDuelByUid.has(meta.uid) || activeDuelByUid.has(targetUid)) {
          sendJson(ws, { type: 'duel:notice', ok: false, message: 'มีฝ่ายใดฝ่ายหนึ่งกำลังประลอง 1-1 อยู่' });
          return;
        }
        const now = Date.now();
        const expiresAt = now + 25000;
        const key = `${meta.uid}->${targetUid}`;
        pendingDuelInvites.set(key, {
          fromUid: meta.uid,
          toUid: targetUid,
          serverId: srvId,
          mapIdx: selfPlayer.map,
          expiresAt,
        });
        sendJson(targetPlayer.ws, {
          type: 'duel:invite',
          invite: {
            fromUid: meta.uid,
            fromName: selfPlayer.username,
            lv: selfPlayer.lv,
            cp: selfPlayer.cp,
            classId: selfPlayer.classId,
            mapIdx: selfPlayer.map,
            expiresAt,
          },
        });
        sendJson(ws, { type: 'duel:notice', ok: true, message: `ส่งคำท้าประลอง 1-1 ไปยัง ${targetPlayer.username} แล้ว` });
        return;
      }

      if (type === 'duel:respond') {
        const fromUid = String(msg.fromUid || '').trim();
        const accept = Boolean(msg.accept);
        const key = `${fromUid}->${meta.uid}`;
        const inv = pendingDuelInvites.get(key);
        pendingDuelInvites.delete(key);
        if (!inv || Date.now() >= inv.expiresAt) {
          sendJson(ws, { type: 'duel:notice', ok: false, message: 'คำท้าประลองหมดอายุแล้ว' });
          return;
        }
        const challenger = room.players.get(fromUid);
        if (!challenger || !selfPlayer) {
          sendJson(ws, { type: 'duel:notice', ok: false, message: 'ผู้ท้าประลองออฟไลน์แล้ว' });
          return;
        }
        if (!accept) {
          sendJson(challenger.ws, { type: 'duel:notice', ok: false, message: `${selfPlayer.username} ปฏิเสธการประลอง 1-1` });
          return;
        }
        if (challenger.map !== selfPlayer.map || challenger.isDead || selfPlayer.isDead) {
          sendJson(ws, { type: 'duel:notice', ok: false, message: 'ไม่สามารถเริ่มประลองได้ กรุณาอยู่แผนที่เดียวกัน' });
          return;
        }
        if (activeDuelByUid.has(fromUid) || activeDuelByUid.has(meta.uid)) {
          sendJson(ws, { type: 'duel:notice', ok: false, message: 'มีฝ่ายใดฝ่ายหนึ่งกำลังประลองอยู่แล้ว' });
          return;
        }

        const now = Date.now();
        const countdownEndsAt = now + DUEL_COUNTDOWN_SEC * 1000;
        const endsAt = countdownEndsAt + DUEL_DURATION_SEC * 1000;
        const duelId = `duel_${now}_${Math.random().toString(36).slice(2, 8)}`;

        challenger.hp = challenger.maxHp;
        selfPlayer.hp = selfPlayer.maxHp;

        const duel: ServerDuelSession = {
          id: duelId,
          serverId: srvId,
          mapIdx: selfPlayer.map,
          phase: 'countdown',
          countdownEndsAt,
          endsAt,
          p1: {
            uid: challenger.uid,
            name: challenger.username,
            lv: challenger.lv,
            cp: challenger.cp,
            classId: challenger.classId,
            hp: challenger.maxHp,
            maxHp: challenger.maxHp,
          },
          p2: {
            uid: selfPlayer.uid,
            name: selfPlayer.username,
            lv: selfPlayer.lv,
            cp: selfPlayer.cp,
            classId: selfPlayer.classId,
            hp: selfPlayer.maxHp,
            maxHp: selfPlayer.maxHp,
          },
          countdownTimer: null,
          endTimer: null,
          lastBroadcastAt: now,
        };

        duel.countdownTimer = setTimeout(() => {
          if (duel.phase !== 'countdown') return;
          duel.phase = 'active';
          duel.countdownTimer = null;
          sendDuelStateToBoth(duel);
          duel.endTimer = setTimeout(() => {
            if (duel.phase !== 'active') return;
            duel.endTimer = null;
            if (duel.p1.hp > duel.p2.hp) {
              finishDuelSession(duel, duel.p1.uid, 'หมดเวลา 3:00 — ชนะด้วย HP คงเหลือเยอะกว่า');
            } else if (duel.p2.hp > duel.p1.hp) {
              finishDuelSession(duel, duel.p2.uid, 'หมดเวลา 3:00 — ชนะด้วย HP คงเหลือเยอะกว่า');
            } else {
              finishDuelSession(duel, null, 'หมดเวลา 3:00 — เสมอกัน (HP เท่ากัน)');
            }
          }, DUEL_DURATION_SEC * 1000);
        }, DUEL_COUNTDOWN_SEC * 1000);

        activeDuelsById.set(duelId, duel);
        activeDuelByUid.set(challenger.uid, duelId);
        activeDuelByUid.set(selfPlayer.uid, duelId);
        sendDuelStateToBoth(duel);
        return;
      }

      if (type === 'duel:forfeit') {
        const duelId = String(msg.duelId || activeDuelByUid.get(meta.uid) || '');
        const duel = activeDuelsById.get(duelId);
        if (duel && (duel.p1.uid === meta.uid || duel.p2.uid === meta.uid)) {
          const oppUid = duel.p1.uid === meta.uid ? duel.p2.uid : duel.p1.uid;
          finishDuelSession(duel, oppUid, `${selfPlayer?.username || 'ผู้เล่น'} ยอมแพ้การประลอง`);
        }
        return;
      }

      if (type === 'duel:defeated') {
        const duelId = String(msg.duelId || activeDuelByUid.get(meta.uid) || '');
        const duel = activeDuelsById.get(duelId);
        if (duel && duel.phase === 'active' && (duel.p1.uid === meta.uid || duel.p2.uid === meta.uid)) {
          const side = duel.p1.uid === meta.uid ? duel.p1 : duel.p2;
          side.hp = 0;
          const oppUid = duel.p1.uid === meta.uid ? duel.p2.uid : duel.p1.uid;
          finishDuelSession(duel, oppUid, 'น็อกเอาท์! คู่ต่อสู้ HP หมด');
        }
        return;
      }

      const activeDuelIdForHit = activeDuelByUid.get(meta.uid);
      const activeDuelForHit = activeDuelIdForHit ? activeDuelsById.get(activeDuelIdForHit) : undefined;
      const isArenaHere = Boolean(MAPS[selfPlayer?.map ?? 0]?.isArena);
      if (type === 'pvp:hit' && msg.hit && typeof msg.hit === 'object') {
        const hit = msg.hit as Record<string, unknown>;
        const toUid = String(hit.toUid || '').trim();
        if (!toUid || toUid === meta.uid) return;
        const targetPlayer = room.players.get(toUid);
        if (!targetPlayer || targetPlayer.isDead || (selfPlayer && targetPlayer.map !== selfPlayer.map)) return;

        const isDuelPair = Boolean(
          activeDuelForHit &&
            activeDuelForHit.phase === 'active' &&
            ((activeDuelForHit.p1.uid === meta.uid && activeDuelForHit.p2.uid === toUid) ||
              (activeDuelForHit.p2.uid === meta.uid && activeDuelForHit.p1.uid === toUid))
        );
        const isDuelCountdownBlock = Boolean(
          activeDuelForHit &&
            activeDuelForHit.phase === 'countdown' &&
            (activeDuelForHit.p1.uid === toUid || activeDuelForHit.p2.uid === toUid)
        );
        if (isDuelCountdownBlock) return;

        if (!isDuelPair) {
          if (MAPS[targetPlayer.map]?.isTown || (selfPlayer && MAPS[selfPlayer.map]?.isTown)) return;
          if (srvId !== 'SL-2' && !isArenaHere && !MAPS[targetPlayer.map]?.isArena) return;
        }

        const now = Date.now();
        const prevHitTs = meta.lastPvpByTarget.get(toUid) || 0;
        if (now - prevHitTs < 45) return;
        meta.lastPvpByTarget.set(toUid, now);

        const dmg = Math.floor(clamp(Number(hit.dmg || 1), 1, 500000));
        const armorPenPct = Number(clamp(Number(hit.armorPenPct || 0), 0, 100).toFixed(2));
        const accuracy = Math.floor(clamp(Number(hit.accuracy || 0), 0, 1000000));
        const hitId =
          typeof hit.hitId === 'string' && hit.hitId.length > 0
            ? hit.hitId.slice(0, 80)
            : `pvp_${now}_${Math.random().toString(36).slice(2, 8)}`;

        sendJson(targetPlayer.ws, {
          type: 'pvp:hit',
          hit: {
            hitId,
            fromUid: meta.uid,
            fromName: selfPlayer?.username || sanitizeName(hit.fromName),
            toUid,
            dmg,
            armorPenPct,
            accuracy,
            ts: now,
          },
        });
        return;
      }

      if (type === 'pvp:kill' && (srvId === 'SL-2' || isArenaHere) && msg.kill && typeof msg.kill === 'object') {
        const kill = msg.kill as Record<string, unknown>;
        const mapIdx = selfPlayer?.map ?? 0;
        if (MAPS[mapIdx]?.isTown) return;
        if (srvId !== 'SL-2' && !MAPS[mapIdx]?.isArena) return;
        const now = Date.now();
        const killId =
          typeof kill.killId === 'string' && kill.killId.trim().length > 0
            ? kill.killId.trim().slice(0, 80)
            : `pvpk_${now}_${Math.random().toString(36).slice(2, 8)}`;
        broadcastToRoomMap(srvId, mapIdx, {
          type: 'pvp:kill',
          kill: {
            killId,
            killerUid: String(kill.killerUid || ''),
            killerName: sanitizeName(kill.killerName),
            victimUid: meta.uid,
            victimName: selfPlayer?.username || sanitizeName(kill.victimName),
          },
        });
      }
    });

    ws.on('close', () => {
      removePlayerFromRoom(ws);
    });

    ws.on('error', () => {
      removePlayerFromRoom(ws);
    });
  });

  const broadcastAll = (payload: Record<string, unknown>) => {
    const encoded = JSON.stringify(payload);
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(encoded);
        } catch {
          // ignore
        }
      }
    });
  };

  const sendToUid = (uid: string, payload: Record<string, unknown>) => {
    let sent = false;
    (['SL-1', 'SL-2'] as ServerId[]).forEach((srvId) => {
      const p = rooms[srvId].players.get(uid);
      if (p && p.ws.readyState === WebSocket.OPEN) {
        sendJson(p.ws, payload);
        sent = true;
      }
    });
    return sent;
  };

  const kickByUidOrName = (uid?: string, username?: string, reason = 'บัญชีถูกระงับการใช้งาน') => {
    const cleanUid = String(uid || '').trim();
    const cleanName = sanitizeName(username).toLowerCase();
    let kicked = 0;
    (['SL-1', 'SL-2'] as ServerId[]).forEach((srvId) => {
      for (const [pUid, p] of rooms[srvId].players.entries()) {
        if ((cleanUid && pUid === cleanUid) || (cleanName && p.username.toLowerCase() === cleanName)) {
          sendJson(p.ws, { type: 'admin:banned', reason });
          rooms[srvId].players.delete(pUid);
          broadcastToRoom(srvId, { type: 'player:remove', uid: pUid }, p.ws);
          setTimeout(() => {
            try {
              p.ws.close(4003, 'BANNED');
            } catch {
              // ignore
            }
          }, 50);
          kicked++;
        }
      }
    });
    if (kicked > 0) broadcastRosterSoon();
    return kicked;
  };

  const triggerMapBossSpawn = (order: BossSpawnOrder) => {
    const room = rooms[order.serverId];
    if (!room) return;
    const mobMap = getMapMobs(room, order.mapIdx);
    const prev = mobMap.get('boss_main');
    const now = order.spawnedAt || Date.now();
    const mapDef = MAPS[order.mapIdx];
    const maxHp = Math.max(1000, Math.round((mapDef?.bh || 500000) * BOSS_HP_MULT));
    const nextRec: ServerMobRecord = {
      id: 'boss_main',
      hp: maxHp,
      maxHp,
      baseMax: maxHp,
      x: 0,
      z: mapDef?.isArena ? -24 : prev?.homeZ ?? prev?.z ?? -40,
      homeX: 0,
      homeZ: mapDef?.isArena ? -24 : prev?.homeZ ?? -40,
      ry: 0,
      enraged: false,
      summoned: true,
      respawned: true,
      spawnSeq: now,
      respawnAt: 0,
      killedByUid: null,
      killedByName: null,
      updatedBy: 'ADMIN',
      ts: now,
    };
    mobMap.set('boss_main', nextRec);
    broadcastToRoomMap(order.serverId, order.mapIdx, {
      type: 'mob:update',
      mapIdx: order.mapIdx,
      mob: { ...nextRec, respawned: true, summoned: true },
    });
    broadcastToRoom(order.serverId, {
      type: 'boss:status',
      serverId: order.serverId,
      status: buildBossStatusPayload(order.mapIdx, nextRec),
    });
    broadcastToRoom(order.serverId, {
      type: 'admin:boss_spawn',
      order,
    });
  };

  const getConnectedPlayerDetails = () => {
    const now = Date.now();
    const out: Array<{
      uid: string;
      username: string;
      classId: 'swordsman' | 'mage' | 'assassin';
      lv: number;
      cp: number;
      fashion: string;
      gearMaxPlus: number;
      map: number;
      serverId: ServerId;
      lastSeen: number;
    }> = [];
    (['SL-1', 'SL-2'] as ServerId[]).forEach((srvId) => {
      for (const p of rooms[srvId].players.values()) {
        if (now - p.lastSeen <= STALE_PLAYER_MS) {
          out.push({
            uid: p.uid,
            username: p.username,
            classId: p.classId,
            lv: p.lv,
            cp: p.cp,
            fashion: p.fashion,
            gearMaxPlus: p.gearMaxPlus,
            map: p.map,
            serverId: srvId,
            lastSeen: p.lastSeen,
          });
        }
      }
    });
    return out;
  };

  const resetWorldRooms = (
    message = 'เซิร์ฟเวอร์ถูกรีเซ็ตข้อมูลทั้งหมด กรุณาสร้างตัวละครใหม่',
    resetEpoch = Date.now()
  ) => {
    for (const duel of activeDuelsById.values()) {
      if (duel.countdownTimer) clearTimeout(duel.countdownTimer);
      if (duel.endTimer) clearTimeout(duel.endTimer);
    }
    pendingTradeInvites.clear();
    activeTradesById.clear();
    activeTradeByUid.clear();
    pendingDuelInvites.clear();
    activeDuelsById.clear();
    activeDuelByUid.clear();

    (['SL-1', 'SL-2'] as ServerId[]).forEach((srvId) => {
      for (const p of rooms[srvId].players.values()) {
        const m = clientMeta.get(p.ws);
        if (m) {
          m.serverId = null;
          m.uid = null;
        }
      }
      rooms[srvId] = createEmptyRoom();
    });

    broadcastAll({
      type: 'admin:server_reset',
      message,
      resetEpoch,
    });
    broadcastRosterSoon();
  };

  return {
    getRoster: () => ({
      sl1: buildRosterList('SL-1'),
      sl2: buildRosterList('SL-2'),
    }),
    broadcastAll,
    sendToUid,
    kickByUidOrName,
    triggerMapBossSpawn,
    getConnectedPlayerDetails,
    resetWorldRooms,
  };
}
