import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  ADMIN_GOOGLE_EMAIL,
  FASHIONS,
  GEAR_PARTS,
  MAX_ENHANCE,
  MAX_LEVEL,
  MAX_STAT_PTS,
  PET_MAX_LEVEL,
  SERVER_DEFINITIONS,
} from './src/game/constants.ts';
import type { AdminPlayerPatch, PlayerData, ServerId } from './src/game/types.ts';
import { adminStore } from './src/server/adminStore.ts';
import { playerStore } from './src/server/playerStore.ts';
import { attachWorldWebSocketServer } from './src/server/worldServer.ts';
import { isSqlConfigured } from './src/db/index.ts';
import {
  applyAdminEditInDb,
  deleteCharacterSlotFromDb,
  getAccountData,
  getEnhancementHistoryFromDb,
  getLeaderboardFromDb,
  getTotalAccountCountFromDb,
  listCharactersFromDb,
  recordEnhancementLogInDb,
  resetAllPlayersInDb,
  saveCharacterSlotToDb,
  transferCurrencyInDb,
  updateUserPreferences,
} from './src/db/gameRepo.ts';
import { verifyAnyFirebaseIdToken } from './src/lib/firebase-admin.ts';
import { requireAuth, type AuthenticatedRequest } from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getClientIp(req: Request): string {
  return String(req.ip || req.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}

function extractBearer(req: Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice('Bearer '.length).trim();
}

async function requireAdminGoogleAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const idToken = String(req.header('x-firebase-id-token') || '').trim();
  if (!idToken) {
    res.status(401).json({ error: 'กรุณาเข้าสู่ระบบด้วยบัญชี Google ผู้ดูแลระบบก่อน' });
    return;
  }
  try {
    const decoded = await verifyAnyFirebaseIdToken(idToken);
    const email = typeof decoded.email === 'string' ? decoded.email.toLowerCase() : '';
    const provider = decoded.firebase?.sign_in_provider;
    if (email !== ADMIN_GOOGLE_EMAIL || decoded.email_verified !== true || provider !== 'google.com') {
      res.status(403).json({ error: 'อนุญาตเฉพาะบัญชี Google ผู้ดูแลระบบที่ยืนยันแล้วเท่านั้น' });
      return;
    }
    next();
  } catch {
    res.status(403).json({ error: 'โทเคนบัญชี Google ผู้ดูแลระบบไม่ถูกต้องหรือหมดอายุ' });
  }
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  const check = adminStore.verifyAdminToken(token);
  if (!check.valid) {
    res.status(401).json({ error: 'กรุณาเข้าสู่ระบบผู้ดูแลเซิร์ฟเวอร์ก่อนดำเนินการ' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));
  const httpServer = http.createServer(app);
  const worldServer = attachWorldWebSocketServer(httpServer);
  const sqlEnabled = isSqlConfigured();

  setInterval(() => {
    if (adminStore.tickMultiplierSchedules()) {
      worldServer.broadcastAll({ type: 'world:runtime', runtime: adminStore.getRuntimeState() });
    }
  }, 15000);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, persistence: sqlEnabled ? 'cloudsql+firebase' : 'firebase' });
  });

  app.get('/api/world/online', (_req, res) => {
    res.json(worldServer.getRoster());
  });

  app.get('/api/world/runtime', (_req, res) => {
    res.json(adminStore.getRuntimeState());
  });

  app.get('/api/public/stats', async (_req, res) => {
    const roster = worldServer.getRoster();
    const onlineCount = roster.sl1.length + roster.sl2.length;
    let totalAccounts = Math.max(playerStore.getAccountCount(), adminStore.getDirectoryAccountCount());
    if (sqlEnabled) {
      const dbCount = await getTotalAccountCountFromDb();
      totalAccounts = Math.max(totalAccounts, dbCount);
    }
    res.json({ onlineCount, totalAccounts });
  });

  app.get('/api/world/servers', (_req, res) => {
    const roster = worldServer.getRoster();
    const mults = adminStore.getMultipliers();
    const servers = SERVER_DEFINITIONS.map((def) => {
      const onlinePlayers = def.id === 'SL-1' ? roster.sl1 : roster.sl2;
      const m = mults[def.id];
      return {
        ...def,
        expMult: m.expMult,
        goldMult: m.goldMult,
        diamondMult: m.diamondMult,
        petExpMult: m.petExpMult ?? 1,
        dropMult: m.diamondMult,
        onlineCount: onlinePlayers.length,
        players: onlinePlayers,
      };
    });
    res.json({ servers, updatedAt: Date.now() });
  });

  app.get('/api/leaderboard', async (_req, res) => {
    if (!sqlEnabled) {
      res.json({ entries: playerStore.getLeaderboard(1000) });
      return;
    }
    try {
      const entries = await getLeaderboardFromDb(1000);
      res.json({ entries });
    } catch (err) {
      console.error('[GET /api/leaderboard]', err);
      res.json({ entries: [] });
    }
  });

  app.get('/api/account', requireAuth, async (req: AuthenticatedRequest, res) => {
    const ban = adminStore.isBanned(req.user!.uid, req.user!.displayName);
    if (ban) {
      res.status(403).json({ error: 'ACCOUNT_BANNED', reason: ban.reason });
      return;
    }

    if (!sqlEnabled) {
      const account = playerStore.getAccountData(req.user!.uid, req.user!.displayName);
      account.slots.forEach((slotData, idx) => {
        if (slotData) {
          adminStore.upsertDirectoryFromPlayer(req.user!.uid, idx, slotData, account.preferredServer);
        }
      });
      res.json(account);
      return;
    }
    try {
      const account = await getAccountData(req.user!.uid, req.user!.displayName);
      account.slots.forEach((slotData, idx) => {
        if (slotData) {
          adminStore.upsertDirectoryFromPlayer(req.user!.uid, idx, slotData, account.preferredServer);
        }
      });
      res.json(account);
    } catch (err) {
      console.error('[GET /api/account]', err);
      res.status(500).json({ error: 'Unable to load account data' });
    }
  });

  app.patch('/api/account/preferences', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const body = req.body as { activeSlot?: unknown; preferredServer?: unknown };
      const prefs: { activeSlot?: number; preferredServer?: 'SL-1' | 'SL-2' } = {};

      if (body.activeSlot !== undefined) {
        const slotNum = Number(body.activeSlot);
        if (!Number.isInteger(slotNum) || slotNum < 0 || slotNum > 2) {
          res.status(400).json({ error: 'Invalid slot index' });
          return;
        }
        prefs.activeSlot = slotNum;
      }

      if (body.preferredServer !== undefined) {
        if (body.preferredServer !== 'SL-1' && body.preferredServer !== 'SL-2') {
          res.status(400).json({ error: 'Invalid server selection' });
          return;
        }
        prefs.preferredServer = body.preferredServer;
      }

      if (!sqlEnabled) {
        playerStore.updatePreferences(req.user!.uid, {
          ...prefs,
          displayName: req.user!.displayName,
        });
        res.json({ ok: true });
        return;
      }

      await updateUserPreferences(req.user!.uid, prefs);
      res.json({ ok: true });
    } catch (err) {
      console.error('[PATCH /api/account/preferences]', err);
      res.status(500).json({ error: 'Unable to update preferences' });
    }
  });

  app.put('/api/characters/:slotIndex', requireAuth, async (req: AuthenticatedRequest, res) => {
    const slotIndex = Number(req.params.slotIndex);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 2) {
      res.status(400).json({ error: 'Invalid character slot' });
      return;
    }

    try {
      const body = req.body as { character?: Record<string, unknown>; serverId?: unknown };
      if (!body || !body.character || typeof body.character !== 'object') {
        res.status(400).json({ error: 'Missing character payload' });
        return;
      }

      const charName = typeof body.character.username === 'string' ? body.character.username : '';
      const ban = adminStore.isBanned(req.user!.uid, charName);
      if (ban) {
        res.status(403).json({ error: 'ACCOUNT_BANNED', reason: ban.reason });
        return;
      }

      const srvId: ServerId = body.serverId === 'SL-2' ? 'SL-2' : 'SL-1';

      if (!sqlEnabled) {
        const saved = playerStore.saveCharacterSlot(
          req.user!.uid,
          slotIndex,
          body.character as Partial<PlayerData>,
          srvId,
          req.user!.displayName
        );
        adminStore.upsertDirectoryFromPlayer(req.user!.uid, slotIndex, saved, srvId);
        res.json({ character: saved });
        return;
      }

      const saved = await saveCharacterSlotToDb(
        req.user!.uid,
        slotIndex,
        body.character,
        body.serverId,
        req.user!.displayName
      );
      adminStore.upsertDirectoryFromPlayer(req.user!.uid, slotIndex, saved, srvId);
      res.json({ character: saved });
    } catch (err) {
      console.error('[PUT /api/characters/:slotIndex]', err);
      res.status(500).json({ error: 'Unable to save character' });
    }
  });

  app.post('/api/players/sync-snapshot', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as {
      slotIndex?: unknown;
      character?: Partial<PlayerData>;
      serverId?: unknown;
    };
    const slotIndex = Math.max(0, Math.min(2, Math.floor(Number(body.slotIndex ?? 0))));
    const srvId: ServerId = body.serverId === 'SL-2' ? 'SL-2' : 'SL-1';
    const charName = typeof body.character?.username === 'string' ? body.character.username : req.user!.displayName;
    const ban = adminStore.isBanned(req.user!.uid, charName);
    if (ban) {
      res.json({
        banned: true,
        reason: ban.reason,
        pendingPatches: [],
        runtime: adminStore.getRuntimeState(),
      });
      return;
    }

    if (body.character && typeof body.character === 'object') {
      adminStore.upsertDirectoryFromPlayer(req.user!.uid, slotIndex, body.character, srvId);
    }
    const pendingPatches = adminStore.getPendingPatchesForPlayer(req.user!.uid, charName, slotIndex);
    res.json({
      banned: false,
      pendingPatches,
      runtime: adminStore.getRuntimeState(),
    });
  });

  app.post('/api/players/ack-patches', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as { patchIds?: unknown; username?: unknown };
    const patchIds = Array.isArray(body.patchIds) ? body.patchIds.map(String) : [];
    const username = typeof body.username === 'string' ? body.username : req.user!.displayName;
    adminStore.ackPatches(patchIds, req.user!.uid, username);
    res.json({ ok: true });
  });

  app.delete('/api/characters/:slotIndex', requireAuth, async (req: AuthenticatedRequest, res) => {
    const slotIndex = Number(req.params.slotIndex);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 2) {
      res.status(400).json({ error: 'Invalid character slot' });
      return;
    }

    if (!sqlEnabled) {
      playerStore.deleteCharacterSlot(req.user!.uid, slotIndex);
      res.json({ ok: true });
      return;
    }

    try {
      await deleteCharacterSlotFromDb(req.user!.uid, slotIndex);
      res.json({ ok: true });
    } catch (err) {
      console.error('[DELETE /api/characters/:slotIndex]', err);
      res.status(500).json({ error: 'Unable to delete character' });
    }
  });

  app.post(
    '/api/characters/:slotIndex/enhancements',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const slotIndex = Number(req.params.slotIndex);
      if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 2) {
        res.status(400).json({ error: 'Invalid character slot' });
        return;
      }

      try {
        const body = req.body as {
          partKey?: string;
          fromLevel?: number;
          toLevel?: number;
          success?: boolean;
          goldSpent?: number;
          stonesSpent?: number;
        };
        if (!body || typeof body.partKey !== 'string') {
          res.status(400).json({ error: 'Invalid enhancement payload' });
          return;
        }

        if (!sqlEnabled) {
          playerStore.recordEnhancementLog(req.user!.uid, slotIndex, {
            partKey: body.partKey,
            fromLevel: Number(body.fromLevel || 0),
            toLevel: Number(body.toLevel || 0),
            success: Boolean(body.success),
            goldSpent: Number(body.goldSpent || 0),
            stonesSpent: Number(body.stonesSpent || 0),
          });
          res.json({ ok: true });
          return;
        }

        await recordEnhancementLogInDb(req.user!.uid, slotIndex, {
          partKey: body.partKey,
          fromLevel: Number(body.fromLevel || 0),
          toLevel: Number(body.toLevel || 0),
          success: Boolean(body.success),
          goldSpent: Number(body.goldSpent || 0),
          stonesSpent: Number(body.stonesSpent || 0),
        });
        res.json({ ok: true });
      } catch (err) {
        console.error('[POST /api/characters/:slotIndex/enhancements]', err);
        res.status(500).json({ error: 'Unable to record enhancement log' });
      }
    }
  );

  app.get(
    '/api/characters/:slotIndex/enhancements',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const slotIndex = Number(req.params.slotIndex);
      if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 2) {
        res.status(400).json({ error: 'Invalid character slot' });
        return;
      }

      if (!sqlEnabled) {
        res.json({ logs: playerStore.getEnhancementHistory(req.user!.uid, slotIndex) });
        return;
      }

      try {
        const logs = await getEnhancementHistoryFromDb(req.user!.uid, slotIndex, 25);
        res.json({ logs });
      } catch (err) {
        console.error('[GET /api/characters/:slotIndex/enhancements]', err);
        res.json({ logs: [] });
      }
    }
  );

  // ==================== ADMIN MANAGEMENT API ====================

  app.get('/api/admin/status', requireAdminGoogleAuth, (req, res) => {
    const ip = getClientIp(req);
    res.json(adminStore.getAuthStatus(ip));
  });

  app.post('/api/admin/claim', requireAdminGoogleAuth, (req, res) => {
    const ip = getClientIp(req);
    const body = (req.body || {}) as { passcode?: unknown };
    const result = adminStore.claimInitialPasscode(String(body.passcode || ''), ip);
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }
    res.json({ ok: true, token: result.token, expiresAt: result.expiresAt });
  });

  app.post('/api/admin/login', requireAdminGoogleAuth, async (req, res) => {
    const ip = getClientIp(req);
    const body = (req.body || {}) as { passcode?: unknown };
    const result = adminStore.verifyLogin(String(body.passcode || ''), ip);
    if (!result.ok) {
      await new Promise((resolve) => setTimeout(resolve, 220));
      res.status(result.status).json({
        error: result.error,
        retryAfterSec: result.retryAfterSec,
        remainingAttempts: result.remainingAttempts,
      });
      return;
    }
    res.json({ ok: true, token: result.token, expiresAt: result.expiresAt });
  });

  app.post('/api/admin/logout', requireAdminGoogleAuth, (req, res) => {
    const token = extractBearer(req);
    adminStore.revokeToken(token, getClientIp(req));
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAdminGoogleAuth, requireAdminAuth, async (req, res) => {
    const online = worldServer.getConnectedPlayerDetails();
    const sqlPlayers = sqlEnabled
      ? await listCharactersFromDb('', 2000)
      : playerStore.listCharacters('', 2000);
    const players = await adminStore.listPlayers(online, sqlPlayers, String(req.query.q || ''));
    res.json({
      runtime: adminStore.getRuntimeState(),
      bans: adminStore.getBans(),
      auditLogs: adminStore.getAuditLogs(),
      players,
      onlineCount: online.length,
    });
  });

  app.get('/api/admin/players', requireAdminGoogleAuth, requireAdminAuth, async (req, res) => {
    const q = String(req.query.q || '');
    const online = worldServer.getConnectedPlayerDetails();
    const sqlPlayers = sqlEnabled
      ? await listCharactersFromDb(q, 2000)
      : playerStore.listCharacters(q, 2000);
    const players = await adminStore.listPlayers(online, sqlPlayers, q);
    res.json({ players });
  });

  app.post('/api/admin/bans', requireAdminGoogleAuth, requireAdminAuth, async (req, res) => {
    try {
      const body = (req.body || {}) as { username?: unknown; uid?: unknown; reason?: unknown };
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      let uid = typeof body.uid === 'string' ? body.uid.trim() : '';

      if (!uid && username) {
        const online = worldServer.getConnectedPlayerDetails();
        const sqlPlayers = sqlEnabled
          ? await listCharactersFromDb(username, 50)
          : playerStore.listCharacters(username, 50);
        const resolved = await adminStore.resolveTargetByName(username, online, sqlPlayers);
        if (resolved) uid = resolved.uid;
      }

      const ban = adminStore.banPlayer(
        {
          uid: uid || undefined,
          username: username || undefined,
          reason: typeof body.reason === 'string' ? body.reason : undefined,
        },
        getClientIp(req)
      );
      const kicked = worldServer.kickByUidOrName(ban.uid, ban.username, ban.reason);
      res.json({ ok: true, ban, kicked });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'ไม่สามารถแบนผู้เล่นได้' });
    }
  });

  app.delete('/api/admin/bans/:key', requireAdminGoogleAuth, requireAdminAuth, (req, res) => {
    const ok = adminStore.unbanPlayer(req.params.key, getClientIp(req));
    res.json({ ok, bans: adminStore.getBans() });
  });

  app.post('/api/admin/multipliers', requireAdminGoogleAuth, requireAdminAuth, (req, res) => {
    try {
      const body = (req.body || {}) as {
        serverId?: unknown;
        expMult?: unknown;
        goldMult?: unknown;
        diamondMult?: unknown;
        petExpMult?: unknown;
        mode?: unknown;
        durationMinutes?: unknown;
        startsAt?: unknown;
        endsAt?: unknown;
      };
      const srvId: ServerId = body.serverId === 'SL-2' ? 'SL-2' : 'SL-1';
      const multipliers = adminStore.setServerMultipliers(
        srvId,
        {
          expMult: body.expMult,
          goldMult: body.goldMult,
          diamondMult: body.diamondMult,
          petExpMult: body.petExpMult,
          mode: body.mode,
          durationMinutes: body.durationMinutes,
          startsAt: body.startsAt,
          endsAt: body.endsAt,
        },
        getClientIp(req)
      );
      const runtime = adminStore.getRuntimeState();
      worldServer.broadcastAll({ type: 'world:runtime', runtime });
      res.json({ ok: true, multipliers, runtime });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'ไม่สามารถตั้งค่าอัตราคูณได้' });
    }
  });

  app.post('/api/admin/announce', requireAdminGoogleAuth, requireAdminAuth, (req, res) => {
    try {
      const body = (req.body || {}) as { message?: unknown };
      const announcement = adminStore.createAnnouncement(String(body.message || ''), getClientIp(req));
      worldServer.broadcastAll({ type: 'admin:announcement', announcement });
      res.json({ ok: true, announcement });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'ไม่สามารถส่งประกาศได้' });
    }
  });

  app.post('/api/admin/boss-spawn', requireAdminGoogleAuth, requireAdminAuth, (req, res) => {
    try {
      const body = (req.body || {}) as {
        serverId?: unknown;
        mapIdx?: unknown;
        exp?: unknown;
        gold?: unknown;
        st?: unknown;
        pot?: unknown;
      };
      const order = adminStore.spawnMapBoss(
        {
          serverId: body.serverId,
          mapIdx: body.mapIdx,
          exp: body.exp,
          gold: body.gold,
          st: body.st,
          pot: body.pot,
        },
        getClientIp(req)
      );
      worldServer.triggerMapBossSpawn(order);
      const runtime = adminStore.getRuntimeState();
      worldServer.broadcastAll({ type: 'world:runtime', runtime });
      res.json({ ok: true, order, runtime });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'ไม่สามารถเรียกบอสได้' });
    }
  });

  app.post('/api/admin/player-edit', requireAdminGoogleAuth, requireAdminAuth, async (req, res) => {
    try {
      const body = (req.body || {}) as {
        username?: unknown;
        targetUid?: unknown;
        slotIndex?: unknown;
        goldDelta?: unknown;
        goldSet?: unknown;
        stDelta?: unknown;
        stSet?: unknown;
        lvSet?: unknown;
        lvDelta?: unknown;
        statPtsDelta?: unknown;
        statPtsSet?: unknown;
        pvpKillsSet?: unknown;
        pvpKillsDelta?: unknown;
        petLvSet?: unknown;
        gearAllSet?: unknown;
        gearPartKey?: unknown;
        gearPartLevel?: unknown;
        fashionId?: unknown;
      };
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const explicitUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
      const explicitSlot =
        body.slotIndex !== undefined && Number.isInteger(Number(body.slotIndex))
          ? Math.max(0, Math.min(2, Number(body.slotIndex)))
          : undefined;
      if (!username) {
        res.status(400).json({ error: 'กรุณาระบุชื่อผู้เล่น' });
        return;
      }

      const online = worldServer.getConnectedPlayerDetails();
      const sqlPlayers = sqlEnabled
        ? await listCharactersFromDb(username, 50)
        : playerStore.listCharacters(username, 50);
      let target = await adminStore.resolveTargetByName(username, online, sqlPlayers);
      if (!target && explicitUid) {
        target = {
          key: `${explicitUid}:${explicitSlot ?? 0}`,
          uid: explicitUid,
          slotIndex: explicitSlot ?? 0,
          username,
          classId: 'swordsman',
          lv: 1,
          cp: 100,
          gold: 0,
          st: 0,
          pvpKills: 0,
          statPts: 0,
          petLv: 0,
          gear: { weapon: 0, armor: 0, helm: 0, arms: 0, legs: 0, ring: 0, necklace: 0 },
          fashion: 'f0',
          ownedFash: ['f0'],
          serverId: 'SL-1',
          mapIdx: 0,
          online: false,
          banned: Boolean(adminStore.isBanned(explicitUid, username)),
          updatedAt: Date.now(),
        };
      }
      if (!target) {
        res.status(404).json({ error: `ไม่พบข้อมูลตัวละครชื่อ "${username}"` });
        return;
      }

      const patchInput: Omit<AdminPlayerPatch, 'id' | 'createdAt'> = {
        targetUid: target.uid,
        targetName: target.username,
        slotIndex: target.slotIndex,
      };
      const summaryParts: string[] = [];

      const optNum = (v: unknown) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);

      const goldSet = optNum(body.goldSet);
      const goldDelta = optNum(body.goldDelta);
      if (goldSet !== undefined) {
        patchInput.goldSet = Math.max(0, Math.min(1000000000, Math.floor(goldSet)));
        summaryParts.push(`Gold=${patchInput.goldSet}`);
      } else if (goldDelta !== undefined && goldDelta !== 0) {
        patchInput.goldDelta = Math.floor(goldDelta);
        summaryParts.push(`Gold ${patchInput.goldDelta >= 0 ? '+' : ''}${patchInput.goldDelta}`);
      }

      const stSet = optNum(body.stSet);
      const stDelta = optNum(body.stDelta);
      if (stSet !== undefined) {
        patchInput.stSet = Math.max(0, Math.min(10000000, Math.floor(stSet)));
        summaryParts.push(`เพชร=${patchInput.stSet}`);
      } else if (stDelta !== undefined && stDelta !== 0) {
        patchInput.stDelta = Math.floor(stDelta);
        summaryParts.push(`เพชร ${patchInput.stDelta >= 0 ? '+' : ''}${patchInput.stDelta}`);
      }

      const lvSet = optNum(body.lvSet);
      const lvDelta = optNum(body.lvDelta);
      if (lvSet !== undefined) {
        patchInput.lvSet = Math.max(1, Math.min(MAX_LEVEL, Math.floor(lvSet)));
        summaryParts.push(`Lv=${patchInput.lvSet}`);
      } else if (lvDelta !== undefined && lvDelta !== 0) {
        patchInput.lvDelta = Math.floor(lvDelta);
        summaryParts.push(`Lv ${patchInput.lvDelta >= 0 ? '+' : ''}${patchInput.lvDelta}`);
      }

      const statPtsSet = optNum(body.statPtsSet);
      const statPtsDelta = optNum(body.statPtsDelta);
      if (statPtsSet !== undefined) {
        patchInput.statPtsSet = Math.max(0, Math.min(MAX_STAT_PTS, Math.floor(statPtsSet)));
        summaryParts.push(`แต้มสเตตัส=${patchInput.statPtsSet}`);
      } else if (statPtsDelta !== undefined && statPtsDelta !== 0) {
        patchInput.statPtsDelta = Math.floor(statPtsDelta);
        summaryParts.push(`แต้มสเตตัส ${patchInput.statPtsDelta >= 0 ? '+' : ''}${patchInput.statPtsDelta}`);
      }

      const pvpKillsSet = optNum(body.pvpKillsSet);
      const pvpKillsDelta = optNum(body.pvpKillsDelta);
      if (pvpKillsSet !== undefined) {
        patchInput.pvpKillsSet = Math.max(0, Math.min(1000000, Math.floor(pvpKillsSet)));
        summaryParts.push(`คะแนนสังหาร=${patchInput.pvpKillsSet}`);
      } else if (pvpKillsDelta !== undefined && pvpKillsDelta !== 0) {
        patchInput.pvpKillsDelta = Math.floor(pvpKillsDelta);
        summaryParts.push(`คะแนนสังหาร ${patchInput.pvpKillsDelta >= 0 ? '+' : ''}${patchInput.pvpKillsDelta}`);
      }

      const petLvSet = optNum(body.petLvSet);
      if (petLvSet !== undefined) {
        patchInput.petLvSet = Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(petLvSet)));
        summaryParts.push(`สัตว์เลี้ยง=Lv.${patchInput.petLvSet}`);
      }

      const gearAllSet = optNum(body.gearAllSet);
      if (gearAllSet !== undefined) {
        patchInput.gearAllSet = Math.max(0, Math.min(MAX_ENHANCE, Math.floor(gearAllSet)));
        summaryParts.push(`ตีบวกทุกชิ้น +${patchInput.gearAllSet}`);
      } else if (
        typeof body.gearPartKey === 'string' &&
        GEAR_PARTS.some((gp) => gp.key === body.gearPartKey) &&
        optNum(body.gearPartLevel) !== undefined
      ) {
        const gLv = Math.max(0, Math.min(MAX_ENHANCE, Math.floor(Number(body.gearPartLevel))));
        patchInput.gearSlot = { key: body.gearPartKey as keyof PlayerData['gear'], level: gLv };
        summaryParts.push(`${body.gearPartKey} +${gLv}`);
      }

      if (typeof body.fashionId === 'string' && FASHIONS.some((f) => f.id === body.fashionId)) {
        patchInput.fashionId = body.fashionId;
        const fObj = FASHIONS.find((f) => f.id === body.fashionId);
        summaryParts.push(`แฟชั่น=${fObj?.name || body.fashionId}`);
      }

      if (summaryParts.length === 0) {
        res.status(400).json({ error: 'กรุณาระบุค่าที่ต้องการแก้ไขอย่างน้อย 1 รายการ' });
        return;
      }

      patchInput.note = `แอดมินปรับแต่งตัวละคร (${summaryParts.join(', ')})`;

      const queuedPatch = adminStore.queuePlayerPatch(patchInput);
      if (sqlEnabled) {
        await applyAdminEditInDb(target.uid, target.slotIndex, patchInput);
      } else {
        playerStore.applyAdminEdit(target.uid, target.slotIndex, queuedPatch);
      }
      adminStore.recordAdminEditAudit(target.username, summaryParts.join(', '), getClientIp(req));
      const deliveredLive = worldServer.sendToUid(target.uid, {
        type: 'admin:player_patch',
        patch: queuedPatch,
      });

      res.json({ ok: true, target, patch: queuedPatch, deliveredLive });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'ไม่สามารถแก้ไขข้อมูลผู้เล่นได้' });
    }
  });

  app.post('/api/admin/transfer', requireAdminGoogleAuth, requireAdminAuth, async (req, res) => {
    try {
      const body = (req.body || {}) as {
        fromName?: unknown;
        toName?: unknown;
        goldAmount?: unknown;
        stAmount?: unknown;
      };
      const fromName = typeof body.fromName === 'string' ? body.fromName.trim() : '';
      const toName = typeof body.toName === 'string' ? body.toName.trim() : '';
      const goldAmount = Math.max(0, Math.floor(Number(body.goldAmount || 0)));
      const stAmount = Math.max(0, Math.floor(Number(body.stAmount || 0)));

      if (!fromName || !toName) {
        res.status(400).json({ error: 'กรุณาระบุชื่อผู้เล่นต้นทางและปลายทาง' });
        return;
      }
      if (fromName.toLowerCase() === toName.toLowerCase()) {
        res.status(400).json({ error: 'ผู้เล่นต้นทางและปลายทางต้องเป็นคนละคนกัน' });
        return;
      }
      if (goldAmount <= 0 && stAmount <= 0) {
        res.status(400).json({ error: 'กรุณาระบุจำนวน Gold หรือเพชรที่ต้องการโยกย้าย' });
        return;
      }

      const online = worldServer.getConnectedPlayerDetails();
      const sqlAll = sqlEnabled
        ? await listCharactersFromDb('', 2000)
        : playerStore.listCharacters('', 2000);
      const src = await adminStore.resolveTargetByName(fromName, online, sqlAll);
      const dst = await adminStore.resolveTargetByName(toName, online, sqlAll);

      if (!src) {
        res.status(404).json({ error: `ไม่พบผู้เล่นต้นทาง "${fromName}"` });
        return;
      }
      if (!dst) {
        res.status(404).json({ error: `ไม่พบผู้เล่นปลายทาง "${toName}"` });
        return;
      }
      if (src.gold < goldAmount) {
        res.status(400).json({ error: `Gold ของ "${src.username}" มีเพียง ${src.gold.toLocaleString()} ไม่พอโยกย้าย` });
        return;
      }
      if (src.st < stAmount) {
        res.status(400).json({ error: `เพชรของ "${src.username}" มีเพียง ${src.st.toLocaleString()} ไม่พอโยกย้าย` });
        return;
      }

      if (sqlEnabled) {
        const sqlRes = await transferCurrencyInDb(
          src.uid,
          src.slotIndex,
          dst.uid,
          dst.slotIndex,
          goldAmount,
          stAmount
        );
        if (!sqlRes.ok && sqlRes.error !== 'not_in_sql') {
          res.status(400).json({ error: sqlRes.error || 'ไม่สามารถโยกย้ายข้อมูลในฐานข้อมูลได้' });
          return;
        }
      } else {
        const storeRes = playerStore.transferCurrency(
          src.uid,
          src.slotIndex,
          dst.uid,
          dst.slotIndex,
          goldAmount,
          stAmount
        );
        if (!storeRes.ok && storeRes.error !== 'not_in_store') {
          res.status(400).json({ error: storeRes.error || 'ไม่สามารถโยกย้ายข้อมูลบนเซิร์ฟเวอร์ได้' });
          return;
        }
      }

      const srcPatch = adminStore.queuePlayerPatch({
        targetUid: src.uid,
        targetName: src.username,
        slotIndex: src.slotIndex,
        goldDelta: goldAmount > 0 ? -goldAmount : undefined,
        stDelta: stAmount > 0 ? -stAmount : undefined,
        note: `แอดมินโยกทรัพย์ไปยัง ${dst.username}`,
      });
      const dstPatch = adminStore.queuePlayerPatch({
        targetUid: dst.uid,
        targetName: dst.username,
        slotIndex: dst.slotIndex,
        goldDelta: goldAmount > 0 ? goldAmount : undefined,
        stDelta: stAmount > 0 ? stAmount : undefined,
        note: `ได้รับทรัพย์จากการโยกย้ายโดยแอดมินจาก ${src.username}`,
      });

      adminStore.recordTransferAudit(src.username, dst.username, goldAmount, stAmount, getClientIp(req));
      worldServer.sendToUid(src.uid, { type: 'admin:player_patch', patch: srcPatch });
      worldServer.sendToUid(dst.uid, { type: 'admin:player_patch', patch: dstPatch });

      res.json({ ok: true, from: src.username, to: dst.username, goldAmount, stAmount });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'ไม่สามารถโยกย้ายทรัพย์ได้' });
    }
  });

  app.post('/api/admin/reset-server', requireAdminGoogleAuth, requireAdminAuth, async (req, res) => {
    try {
      const ip = getClientIp(req);
      const body = (req.body || {}) as { passcode?: unknown };
      const result = adminStore.resetAllPlayerData(String(body.passcode || ''), ip);
      if (!result.ok) {
        await new Promise((resolve) => setTimeout(resolve, 220));
        res.status(result.status).json({
          error: result.error,
          retryAfterSec: result.retryAfterSec,
          remainingAttempts: result.remainingAttempts,
        });
        return;
      }

      playerStore.resetAllPlayers();
      if (sqlEnabled) {
        await resetAllPlayersInDb();
      }

      const resetEpoch = result.resetEpoch || Date.now();
      worldServer.resetWorldRooms('เซิร์ฟเวอร์ถูกรีเซ็ตข้อมูลทั้งหมด กรุณาสร้างตัวละครใหม่', resetEpoch);
      worldServer.broadcastAll({ type: 'world:runtime', runtime: adminStore.getRuntimeState() });

      res.json({
        ok: true,
        resetEpoch,
        auditLogs: adminStore.getAuditLogs(),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'ไม่สามารถรีเซ็ตข้อมูลเซิร์ฟเวอร์ได้' });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  let viteMounted = false;

  if (process.env.NODE_ENV !== 'production') {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
      viteMounted = true;
    } catch {
      viteMounted = false;
    }
  }

  if (!viteMounted) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
