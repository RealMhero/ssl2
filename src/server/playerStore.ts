import fs from 'node:fs';
import path from 'node:path';
import {
  FASHIONS,
  GEAR_PARTS,
  MAPS,
  MAX_CHARACTER_SLOTS,
  MAX_ENHANCE,
  MAX_LEVEL,
  PET_MAX_LEVEL,
} from '../game/constants.ts';
import {
  applyAdminPatchToPlayerData,
  calcCP,
  normGear,
  sanitizePlayerState,
  sanitizeUsername,
} from '../game/stats.ts';
import type {
  AccountSlotsDoc,
  AdminPlayerPatch,
  AdminPlayerSnapshot,
  ClassId,
  LeaderboardEntry,
  PlayerData,
  ServerId,
} from '../game/types.ts';

const PLAYER_DATA_PATH = path.resolve(process.cwd(), '.player-data.json');

export interface StoredEnhancementLog {
  id: number;
  partKey: string;
  fromLevel: number;
  toLevel: number;
  success: boolean;
  goldSpent: number;
  stonesSpent: number;
  createdAt: string;
}

interface StoredAccountRecord {
  uid: string;
  displayName: string;
  activeSlot: number;
  preferredServer: ServerId;
  slots: (PlayerData | null)[];
  slotServers: Record<string, ServerId>;
  updatedAt: number;
}

interface PersistedPlayerDatabase {
  nextEnhanceId: number;
  accounts: Record<string, StoredAccountRecord>;
  enhancementLogs: Record<string, StoredEnhancementLog[]>;
}

function createEmptyDb(): PersistedPlayerDatabase {
  return {
    nextEnhanceId: 1,
    accounts: {},
    enhancementLogs: {},
  };
}

function normalizeServerId(raw: unknown): ServerId {
  return raw === 'SL-2' ? 'SL-2' : 'SL-1';
}

function clampSlot(slotIndex: number): number {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= MAX_CHARACTER_SLOTS) {
    throw new Error('Invalid character slot index');
  }
  return slotIndex;
}

export class PlayerStore {
  private data: PersistedPlayerDatabase;

  constructor() {
    this.data = this.loadFromDisk();
  }

  private loadFromDisk(): PersistedPlayerDatabase {
    try {
      if (!fs.existsSync(PLAYER_DATA_PATH)) {
        const init = createEmptyDb();
        this.writeToDisk(init);
        return init;
      }
      const raw = fs.readFileSync(PLAYER_DATA_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedPlayerDatabase>;
      return {
        nextEnhanceId: Math.max(1, Number(parsed.nextEnhanceId || 1)),
        accounts: parsed.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : {},
        enhancementLogs:
          parsed.enhancementLogs && typeof parsed.enhancementLogs === 'object' ? parsed.enhancementLogs : {},
      };
    } catch (err) {
      console.error('[playerStore] Failed to load persisted player data, starting clean:', err);
      return createEmptyDb();
    }
  }

  private writeToDisk(target = this.data) {
    try {
      const tmp = `${PLAYER_DATA_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(target), { mode: 0o600 });
      fs.renameSync(tmp, PLAYER_DATA_PATH);
    } catch (err) {
      console.error('[playerStore] Failed to persist player data:', err);
    }
  }

  private ensureAccount(uid: string, fallbackName = 'นักผจญภัย'): StoredAccountRecord {
    const cleanUid = String(uid || '').trim().slice(0, 128);
    if (!cleanUid) throw new Error('Missing uid');
    const existing = this.data.accounts[cleanUid];
    if (existing) {
      if (!Array.isArray(existing.slots) || existing.slots.length !== MAX_CHARACTER_SLOTS) {
        const padded: (PlayerData | null)[] = [null, null, null];
        for (let i = 0; i < MAX_CHARACTER_SLOTS; i++) {
          padded[i] = existing.slots?.[i] || null;
        }
        existing.slots = padded;
      }
      if (!existing.slotServers || typeof existing.slotServers !== 'object') {
        existing.slotServers = {};
      }
      return existing;
    }
    const created: StoredAccountRecord = {
      uid: cleanUid,
      displayName: sanitizeUsername(fallbackName) || 'นักผจญภัย',
      activeSlot: 0,
      preferredServer: 'SL-1',
      slots: [null, null, null],
      slotServers: {},
      updatedAt: Date.now(),
    };
    this.data.accounts[cleanUid] = created;
    return created;
  }

  public getAccountData(
    uid: string,
    fallbackName: string
  ): AccountSlotsDoc & { preferredServer: ServerId; displayName: string } {
    const acc = this.ensureAccount(uid, fallbackName);
    const cleanName = sanitizeUsername(fallbackName);
    if (cleanName && (!acc.displayName || acc.displayName === 'นักผจญภัย')) {
      acc.displayName = cleanName;
      this.writeToDisk();
    }
    const slots: (PlayerData | null)[] = [null, null, null];
    for (let i = 0; i < MAX_CHARACTER_SLOTS; i++) {
      const raw = acc.slots[i];
      if (raw && typeof raw === 'object') {
        slots[i] = sanitizePlayerState(raw, raw.username || acc.displayName, i);
      }
    }
    return {
      activeSlot: Math.max(0, Math.min(MAX_CHARACTER_SLOTS - 1, Number(acc.activeSlot) || 0)),
      preferredServer: normalizeServerId(acc.preferredServer),
      displayName: acc.displayName || cleanName || 'นักผจญภัย',
      slots,
    };
  }

  public updatePreferences(
    uid: string,
    prefs: { activeSlot?: number; preferredServer?: ServerId; displayName?: string }
  ): void {
    const acc = this.ensureAccount(uid, prefs.displayName || 'นักผจญภัย');
    if (typeof prefs.activeSlot === 'number') {
      acc.activeSlot = clampSlot(prefs.activeSlot);
    }
    if (prefs.preferredServer !== undefined) {
      acc.preferredServer = normalizeServerId(prefs.preferredServer);
    }
    if (prefs.displayName) {
      const clean = sanitizeUsername(prefs.displayName);
      if (clean) acc.displayName = clean;
    }
    acc.updatedAt = Date.now();
    this.writeToDisk();
  }

  public getCharacterSlot(uid: string, slotIndex: number): PlayerData | null {
    const validSlot = clampSlot(slotIndex);
    const acc = this.data.accounts[uid];
    if (!acc || !acc.slots[validSlot]) return null;
    const raw = acc.slots[validSlot]!;
    return sanitizePlayerState(raw, raw.username || acc.displayName, validSlot);
  }

  public saveCharacterSlot(
    uid: string,
    slotIndex: number,
    rawData: Partial<PlayerData>,
    rawServerId: unknown,
    fallbackName: string
  ): PlayerData {
    const validSlot = clampSlot(slotIndex);
    const serverId = normalizeServerId(rawServerId);
    const acc = this.ensureAccount(uid, fallbackName);

    const incomingTs = Number(rawData.clientTs || rawData.updatedAt || 0);
    const prev = acc.slots[validSlot];
    const clean = sanitizePlayerState(rawData, rawData.username || fallbackName, validSlot);
    clean.cp = calcCP(clean);
    const now = Date.now();
    clean.clientTs = incomingTs > 0 && incomingTs <= now + 60000 ? incomingTs : now;
    clean.updatedAt = clean.clientTs;

    // Avoid accidental stale overwrite when two requests cross in flight
    if (prev && typeof prev.clientTs === 'number' && prev.clientTs > clean.clientTs + 2000) {
      return sanitizePlayerState(prev, prev.username || fallbackName, validSlot);
    }

    acc.slots[validSlot] = clean;
    acc.slotServers[String(validSlot)] = serverId;
    acc.activeSlot = validSlot;
    acc.preferredServer = serverId;
    if (!acc.displayName || acc.displayName === 'นักผจญภัย') {
      acc.displayName = sanitizeUsername(fallbackName) || clean.username;
    }
    acc.updatedAt = now;
    this.writeToDisk();
    return clean;
  }

  public deleteCharacterSlot(uid: string, slotIndex: number): void {
    const validSlot = clampSlot(slotIndex);
    const acc = this.data.accounts[uid];
    if (!acc) return;
    acc.slots[validSlot] = null;
    delete acc.slotServers[String(validSlot)];
    delete this.data.enhancementLogs[`${uid}:${validSlot}`];
    acc.updatedAt = Date.now();
    this.writeToDisk();
  }

  public recordEnhancementLog(
    uid: string,
    slotIndex: number,
    input: Omit<StoredEnhancementLog, 'id' | 'createdAt'>
  ): void {
    const validSlot = clampSlot(slotIndex);
    const key = `${uid}:${validSlot}`;
    const prev = this.data.enhancementLogs[key] || [];
    prev.unshift({
      id: this.data.nextEnhanceId++,
      partKey: input.partKey,
      fromLevel: Math.max(0, Math.min(MAX_ENHANCE, Math.floor(Number(input.fromLevel) || 0))),
      toLevel: Math.max(0, Math.min(MAX_ENHANCE, Math.floor(Number(input.toLevel) || 0))),
      success: Boolean(input.success),
      goldSpent: Math.max(0, Math.floor(Number(input.goldSpent) || 0)),
      stonesSpent: Math.max(0, Math.floor(Number(input.stonesSpent) || 0)),
      createdAt: new Date().toISOString(),
    });
    this.data.enhancementLogs[key] = prev.slice(0, 25);
    this.writeToDisk();
  }

  public getEnhancementHistory(uid: string, slotIndex: number): StoredEnhancementLog[] {
    const validSlot = clampSlot(slotIndex);
    return this.data.enhancementLogs[`${uid}:${validSlot}`] || [];
  }

  public getLeaderboard(limit = 1000): LeaderboardEntry[] {
    const entries: LeaderboardEntry[] = [];
    for (const acc of Object.values(this.data.accounts)) {
      for (let i = 0; i < MAX_CHARACTER_SLOTS; i++) {
        const c = acc.slots[i];
        if (!c) continue;
        const clean = sanitizePlayerState(c, c.username || acc.displayName, i);
        entries.push({
          uid: acc.uid,
          entryKey: `${acc.uid}_s${i}`,
          slotIndex: i,
          user: clean.username,
          lv: clean.lv,
          cp: clean.cp,
          gold: clean.gold,
          st: clean.st,
          pvpKills: clean.pvpKills || 0,
          server: normalizeServerId(acc.slotServers[String(i)] || acc.preferredServer),
          classId: clean.classId,
        });
      }
    }
    entries.sort((a, b) => b.cp - a.cp || b.lv - a.lv);
    return entries.slice(0, Math.max(50, Math.min(2000, limit)));
  }

  public listCharacters(search = '', limit = 2000): AdminPlayerSnapshot[] {
    const q = sanitizeUsername(search).toLowerCase();
    const out: AdminPlayerSnapshot[] = [];
    for (const acc of Object.values(this.data.accounts)) {
      for (let i = 0; i < MAX_CHARACTER_SLOTS; i++) {
        const c = acc.slots[i];
        if (!c) continue;
        const clean = sanitizePlayerState(c, c.username || acc.displayName, i);
        if (q && !clean.username.toLowerCase().includes(q) && !acc.uid.toLowerCase().includes(q)) {
          continue;
        }
        const gear = normGear(clean.gear);
        const petLv = clean.pet?.acquired
          ? Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(Number(clean.pet.lv || 1))))
          : 0;
        out.push({
          key: `${acc.uid}:${i}`,
          uid: acc.uid,
          slotIndex: i,
          username: clean.username,
          classId: clean.classId as ClassId,
          lv: Math.max(1, Math.min(MAX_LEVEL, clean.lv)),
          cp: clean.cp,
          gold: clean.gold,
          st: clean.st,
          pvpKills: clean.pvpKills || 0,
          statPts: clean.statPts,
          petLv,
          gear,
          fashion: clean.fashion || 'f0',
          ownedFash: clean.ownedFash?.length ? clean.ownedFash : ['f0'],
          serverId: normalizeServerId(acc.slotServers[String(i)] || acc.preferredServer),
          mapIdx: Math.max(0, Math.min(MAPS.length - 1, clean.map)),
          online: false,
          banned: false,
          updatedAt: Number(clean.clientTs || clean.updatedAt || acc.updatedAt || Date.now()),
        });
      }
    }
    out.sort((a, b) => b.updatedAt - a.updatedAt);
    return out.slice(0, Math.max(1, Math.min(2000, limit)));
  }

  public applyAdminEdit(
    uid: string,
    slotIndex: number,
    patch: AdminPlayerPatch
  ): PlayerData | null {
    const validSlot = clampSlot(slotIndex);
    const acc = this.data.accounts[uid];
    if (!acc || !acc.slots[validSlot]) return null;
    const current = sanitizePlayerState(acc.slots[validSlot]!, acc.slots[validSlot]!.username, validSlot);
    const next = applyAdminPatchToPlayerData(current, patch);
    if (patch.fashionId && FASHIONS.some((f) => f.id === patch.fashionId)) {
      if (!next.ownedFash.includes(patch.fashionId)) next.ownedFash.push(patch.fashionId);
      next.fashion = patch.fashionId;
    }
    if (patch.gearAllSet !== undefined) {
      const gLv = Math.max(0, Math.min(MAX_ENHANCE, Math.floor(patch.gearAllSet)));
      GEAR_PARTS.forEach((gp) => {
        next.gear[gp.key] = gLv;
      });
    }
    next.cp = calcCP(next);
    next.updatedAt = next.clientTs || Date.now();
    acc.slots[validSlot] = next;
    acc.updatedAt = Date.now();
    this.writeToDisk();
    return next;
  }

  public transferCurrency(
    fromUid: string,
    fromSlot: number,
    toUid: string,
    toSlot: number,
    goldAmount: number,
    stAmount: number
  ): { ok: boolean; error?: string } {
    const sSlot = clampSlot(fromSlot);
    const dSlot = clampSlot(toSlot);
    const srcAcc = this.data.accounts[fromUid];
    const dstAcc = this.data.accounts[toUid];
    if (!srcAcc?.slots[sSlot] || !dstAcc?.slots[dSlot]) {
      return { ok: false, error: 'not_in_store' };
    }
    const src = sanitizePlayerState(srcAcc.slots[sSlot]!, srcAcc.slots[sSlot]!.username, sSlot);
    const dst = sanitizePlayerState(dstAcc.slots[dSlot]!, dstAcc.slots[dSlot]!.username, dSlot);
    if (src.gold < goldAmount) return { ok: false, error: 'ยอด Gold ของผู้ส่งไม่เพียงพอ' };
    if (src.st < stAmount) return { ok: false, error: 'ยอดเพชรของผู้ส่งไม่เพียงพอ' };

    src.gold = Math.max(0, src.gold - goldAmount);
    src.st = Math.max(0, src.st - stAmount);
    src.cp = calcCP(src);
    src.clientTs = Date.now();
    src.updatedAt = src.clientTs;

    dst.gold = Math.min(1000000000, dst.gold + goldAmount);
    dst.st = Math.min(10000000, dst.st + stAmount);
    dst.cp = calcCP(dst);
    dst.clientTs = Date.now();
    dst.updatedAt = dst.clientTs;

    srcAcc.slots[sSlot] = src;
    dstAcc.slots[dSlot] = dst;
    srcAcc.updatedAt = Date.now();
    dstAcc.updatedAt = Date.now();
    this.writeToDisk();
    return { ok: true };
  }

  public getAccountCount(): number {
    return Object.keys(this.data.accounts).length;
  }

  public resetAllPlayers(): void {
    this.data.accounts = {};
    this.data.enhancementLogs = {};
    this.writeToDisk();
  }
}

export const playerStore = new PlayerStore();
