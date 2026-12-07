import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import {
  deleteFirestoreCharacterSlot,
  deleteFirestoreLeaderboardSlot,
  fetchFirestoreAccount,
  isMainAuthSignedInForUid,
  isMainAuthVerifiedForUid,
  saveFirestoreAccountPrefs,
  saveFirestoreCharacterSlot,
  syncFirestoreLeaderboard,
} from '../lib/firebase';
import {
  ackPlayerPatchesApi,
  BannedAccountError,
  deleteCharacterSlotApi,
  fetchAccountApi,
  fetchWorldRuntimeApi,
  refreshCachedAuthToken,
  saveCharacterSlotApi,
  syncPlayerSnapshotApi,
  type AccountApiResponse,
} from './api';
import { MAX_CHARACTER_SLOTS, MAX_LEVEL, SERVER_CAP } from './constants';
import {
  applyAdminPatchToPlayerData,
  calcCP,
  defaultPlayerData,
  sanitizePlayerState,
  sanitizeUsername,
} from './stats';
import {
  AccountSlotsDoc,
  ClassId,
  LeaderboardEntry,
  OnlinePlayerSummary,
  PlayerData,
  ServerId,
} from './types';

// Legacy member Auth config (email/password member login & character migration)
const firebaseConfig = {
  apiKey: 'AIzaSyCVDx21BPGWhI10cKB84rpCM_in7hhWihQ',
  authDomain: 'slowlifecbred.firebaseapp.com',
  projectId: 'slowlifecbred',
  storageBucket: 'slowlifecbred.firebasestorage.app',
  messagingSenderId: '860009385704',
  appId: '1:860009385704:web:698ad16ea4c15c7e71835d',
};

const WORLD_APP_NAME = 'world-rtdb';
const worldApp =
  firebase.apps.find((a) => a.name === WORLD_APP_NAME) ||
  firebase.initializeApp(firebaseConfig, WORLD_APP_NAME);

export const legacyAuth = worldApp.auth();

export function getActiveLegacyMember(): firebase.User | null {
  const u = legacyAuth.currentUser;
  return u && !u.isAnonymous ? u : null;
}

export const toAuthEmail = (u: string) => {
  const trimmed = u.trim();
  if (trimmed.includes('@')) return trimmed.toLowerCase();
  const ascii = trimmed.toLowerCase().replace(/[^a-z0-9._-]/g, '');
  if (ascii.length >= 2 && ascii.length === trimmed.length) {
    return `${ascii}@swordslowlife.game`;
  }
  const bytes = new TextEncoder().encode(trimmed.toLowerCase());
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 40);
  return `u_${hex || 'hero'}@swordslowlife.game`;
};

export async function loginLegacyAccount(usernameOrEmail: string, password: string) {
  const email = toAuthEmail(usernameOrEmail);
  return legacyAuth.signInWithEmailAndPassword(email, password);
}

export async function registerLegacyAccount(username: string, password: string) {
  const cleanName = sanitizeUsername(username) || 'นักผจญภัย';
  const email = toAuthEmail(username);
  const cred = await legacyAuth.createUserWithEmailAndPassword(email, password);
  if (cred.user) {
    await cred.user.updateProfile({ displayName: cleanName }).catch(() => {});
  }
  return cred;
}

export async function logoutLegacyAccount() {
  if (legacyAuth.currentUser && !legacyAuth.currentUser.isAnonymous) {
    await legacyAuth.signOut();
  }
}

export const sNow = () => Date.now();

export function normalizeAccountSlots(raw: unknown, fallbackName = 'นักผจญภัย'): AccountSlotsDoc {
  const empty: AccountSlotsDoc = { activeSlot: 0, slots: [null, null, null] };
  if (!raw || typeof raw !== 'object') return empty;
  const obj = raw as Record<string, unknown>;

  if (obj.slots && (Array.isArray(obj.slots) || typeof obj.slots === 'object')) {
    const rawSlots = obj.slots as Record<string, unknown> | unknown[];
    const slots: (PlayerData | null)[] = [null, null, null];
    for (let i = 0; i < MAX_CHARACTER_SLOTS; i++) {
      const candidate = Array.isArray(rawSlots)
        ? rawSlots[i]
        : (rawSlots as Record<string, unknown>)[String(i)];
      if (candidate && typeof candidate === 'object') {
        slots[i] = sanitizePlayerState(candidate as Partial<PlayerData>, fallbackName, i);
      }
    }
    const activeSlot = Math.max(0, Math.min(MAX_CHARACTER_SLOTS - 1, Number(obj.activeSlot) || 0));
    return { activeSlot, slots };
  }

  if (obj.lv !== undefined || obj.username !== undefined || obj.sk !== undefined) {
    const legacyChar = sanitizePlayerState(obj as Partial<PlayerData>, fallbackName, 0);
    return { activeSlot: 0, slots: [legacyChar, null, null] };
  }

  return empty;
}

function readRecordTs(raw: unknown): number {
  if (!raw || typeof raw !== 'object') return 0;
  const r = raw as {
    clientTs?: unknown;
    updatedAt?: unknown;
  };
  const clientTs = Number(r.clientTs || 0);
  if (Number.isFinite(clientTs) && clientTs > 0) return clientTs;
  const upd = r.updatedAt;
  if (typeof upd === 'number' && Number.isFinite(upd)) return upd;
  if (upd && typeof upd === 'object') {
    const tsObj = upd as { toMillis?: () => number; seconds?: number };
    if (typeof tsObj.toMillis === 'function') {
      const ms = Number(tsObj.toMillis());
      if (Number.isFinite(ms) && ms > 0) return ms;
    }
    if (typeof tsObj.seconds === 'number' && Number.isFinite(tsObj.seconds)) {
      return tsObj.seconds * 1000;
    }
  }
  if (typeof upd === 'string') {
    const parsed = Date.parse(upd);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

export async function loadAndSyncAccountSlots(
  uid: string,
  fallbackName: string
): Promise<AccountApiResponse> {
  await refreshCachedAuthToken().catch(() => null);
  let sqlBanErr: BannedAccountError | null = null;
  const [fsResult, sqlResult, runtimeState] = await Promise.all([
    isMainAuthSignedInForUid(uid)
      ? fetchFirestoreAccount(uid, fallbackName).catch(() => null)
      : Promise.resolve(null),
    fetchAccountApi().catch((err): AccountApiResponse | null => {
      if (err instanceof BannedAccountError) sqlBanErr = err;
      return null;
    }),
    fetchWorldRuntimeApi().catch(() => null),
  ]);

  if (sqlBanErr) throw sqlBanErr;

  const resetEpoch = Number(runtimeState?.resetEpoch || 0);
  const preferredServer: ServerId =
    fsResult?.preferredServer || sqlResult?.preferredServer || 'SL-1';
  const activeSlot = Math.max(
    0,
    Math.min(MAX_CHARACTER_SLOTS - 1, sqlResult?.activeSlot ?? fsResult?.activeSlot ?? 0)
  );
  const displayName =
    fsResult?.displayName ||
    sqlResult?.displayName ||
    sanitizeUsername(fallbackName) ||
    'นักผจญภัย';

  const mergedSlots: (PlayerData | null)[] = [null, null, null];
  const syncTasks: Promise<unknown>[] = [];

  for (let i = 0; i < MAX_CHARACTER_SLOTS; i++) {
    const candidates: { src: 'fs' | 'sql'; raw: Partial<PlayerData>; ts: number }[] = [];
    let hadPreResetStale = false;
    let fsTs = 0;
    let sqlTs = 0;
    let hasValidFs = false;
    let hasValidSql = false;

    if (fsResult?.slots?.[i]) {
      const c = fsResult.slots[i]!;
      const ts = readRecordTs(c);
      if (resetEpoch > 0 && ts < resetEpoch) {
        hadPreResetStale = true;
        if (isMainAuthVerifiedForUid(uid)) {
          syncTasks.push(deleteFirestoreCharacterSlot(uid, i).catch(() => {}));
          syncTasks.push(deleteFirestoreLeaderboardSlot(uid, i).catch(() => {}));
        }
      } else {
        fsTs = ts;
        hasValidFs = true;
        candidates.push({ src: 'fs', raw: c, ts });
      }
    }
    if (sqlResult?.slots?.[i]) {
      const c = sqlResult.slots[i]!;
      const ts = readRecordTs(c);
      if (resetEpoch > 0 && ts < resetEpoch) {
        hadPreResetStale = true;
        syncTasks.push(deleteCharacterSlotApi(i).catch(() => {}));
      } else {
        sqlTs = ts;
        hasValidSql = true;
        candidates.push({ src: 'sql', raw: c, ts });
      }
    }

    if (candidates.length === 0) {
      if (hadPreResetStale) lbSyncCache.delete(`${uid}_s${i}`);
      continue;
    }
    candidates.sort((a, b) => b.ts - a.ts);
    const newest = candidates[0];
    let clean = sanitizePlayerState(newest.raw, newest.raw.username || fallbackName, i);
    clean.clientTs = newest.ts || Date.now();
    let patchedApplied = false;

    try {
      const snapRes = await syncPlayerSnapshotApi(i, clean, preferredServer);
      if (snapRes.banned) {
        throw new BannedAccountError(snapRes.reason || 'ฝ่าฝืนกฎของเซิร์ฟเวอร์');
      }
      if (snapRes.pendingPatches && snapRes.pendingPatches.length > 0) {
        const appliedIds: string[] = [];
        for (const patch of snapRes.pendingPatches) {
          clean = applyAdminPatchToPlayerData(clean, patch);
          appliedIds.push(patch.id);
        }
        patchedApplied = true;
        await ackPlayerPatchesApi(appliedIds, clean.username).catch(() => {});
      }
    } catch (err) {
      if (err instanceof BannedAccountError) throw err;
    }

    mergedSlots[i] = clean;
    syncLeaderboardEntry(uid, clean, preferredServer);

    if (isMainAuthVerifiedForUid(uid) && (!hasValidFs || fsTs < newest.ts || patchedApplied)) {
      syncTasks.push(saveFirestoreCharacterSlot(uid, i, clean).catch(() => {}));
    }
    if (!hasValidSql || sqlTs < newest.ts || patchedApplied) {
      syncTasks.push(saveCharacterSlotApi(i, clean, preferredServer).catch(() => {}));
    }
  }

  if (syncTasks.length > 0) {
    await Promise.allSettled(syncTasks);
  }

  return {
    activeSlot,
    preferredServer,
    displayName,
    slots: mergedSlots,
  };
}

export async function loadAccountSlots(uid: string, fallbackName: string): Promise<AccountSlotsDoc> {
  const res = await loadAndSyncAccountSlots(uid, fallbackName);
  return { activeSlot: res.activeSlot, slots: res.slots };
}

export async function saveAccountPreferences(
  uid: string,
  displayName: string,
  activeSlot: number,
  preferredServer: ServerId
): Promise<void> {
  if (!uid || !isMainAuthVerifiedForUid(uid)) return;
  await saveFirestoreAccountPrefs(uid, displayName, activeSlot, preferredServer).catch(() => {});
}

export async function saveCharacterSlot(
  uid: string,
  slotIndex: number,
  data: PlayerData,
  serverId: ServerId | null = null,
  opts?: { keepalive?: boolean }
): Promise<PlayerData> {
  const clean = sanitizePlayerState(data, data.username, slotIndex);
  clean.clientTs = Date.now();
  const srv = serverId || 'SL-1';

  const [, sqlRes] = await Promise.allSettled([
    isMainAuthVerifiedForUid(uid)
      ? saveFirestoreCharacterSlot(uid, slotIndex, clean)
      : Promise.resolve(),
    saveCharacterSlotApi(slotIndex, clean, srv, opts),
  ]);

  if (sqlRes.status === 'rejected' && sqlRes.reason instanceof BannedAccountError) {
    throw sqlRes.reason;
  }
  if (sqlRes.status === 'rejected') {
    throw new Error('Failed to save character to server');
  }
  return clean;
}

export async function deleteCharacterSlot(uid: string, slotIndex: number): Promise<void> {
  const safeSlot = Math.max(0, Math.min(MAX_CHARACTER_SLOTS - 1, Math.floor(Number(slotIndex) || 0)));
  lbSyncCache.delete(`${uid}_s${safeSlot}`);
  await Promise.allSettled([
    isMainAuthVerifiedForUid(uid)
      ? deleteFirestoreCharacterSlot(uid, safeSlot)
      : Promise.resolve(),
    isMainAuthVerifiedForUid(uid)
      ? deleteFirestoreLeaderboardSlot(uid, safeSlot)
      : Promise.resolve(),
    deleteCharacterSlotApi(safeSlot),
  ]);
}

export function clearLeaderboardSyncCache() {
  lbSyncCache.clear();
}

export async function wipeOwnFirestoreCharacterSlots(uid: string): Promise<void> {
  if (!uid || !isMainAuthVerifiedForUid(uid)) return;
  lbSyncCache.clear();
  await Promise.allSettled([
    deleteFirestoreCharacterSlot(uid, 0),
    deleteFirestoreCharacterSlot(uid, 1),
    deleteFirestoreCharacterSlot(uid, 2),
    deleteFirestoreLeaderboardSlot(uid, 0),
    deleteFirestoreLeaderboardSlot(uid, 1),
    deleteFirestoreLeaderboardSlot(uid, 2),
  ]);
}

/**
 * Allows a player signed in with Google to import characters from a member login account
 * via the authenticated backend API without disturbing the active session.
 */
export async function pullLegacyAccountByCredentials(
  usernameOrEmail: string,
  password: string
): Promise<(PlayerData | null)[]> {
  const importerName = `legacy-import-${Date.now()}`;
  const tempApp = firebase.initializeApp(firebaseConfig, importerName);
  try {
    const tempAuth = tempApp.auth();
    const email = toAuthEmail(usernameOrEmail);
    const cred = await tempAuth.signInWithEmailAndPassword(email, password);
    const idToken = cred.user ? await cred.user.getIdToken() : '';
    await tempAuth.signOut().catch(() => {});
    if (!idToken) return [null, null, null];

    const res = await fetch('/api/account', {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) return [null, null, null];
    const data = (await res.json()) as { slots?: (Partial<PlayerData> | null)[]; activeSlot?: number };
    const doc = normalizeAccountSlots(
      data,
      sanitizeUsername(usernameOrEmail.split('@')[0]) || 'นักผจญภัย'
    );
    return doc.slots;
  } finally {
    await tempApp.delete().catch(() => {});
  }
}

const lbSyncCache = new Map<string, { sig: string; wealthSig: string; at: number }>();

export function syncLeaderboardEntry(
  uid: string,
  data: PlayerData,
  serverId: ServerId = 'SL-1',
  force = false
) {
  if (!uid || !data) return;
  const slotIdx = Math.max(0, Math.min(MAX_CHARACTER_SLOTS - 1, Math.floor(Number(data.slotIndex) || 0)));
  const entryKey = `${uid}_s${slotIdx}`;
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(data.lv) || 1)));
  const user = sanitizeUsername(data.username) || 'นักผจญภัย';
  const cp = Math.max(50, Math.floor(Number(data.cp) || calcCP(data)));
  const gold = Math.max(0, Math.min(1000000000, Math.floor(Number(data.gold) || 0)));
  const st = Math.max(0, Math.min(10000000, Math.floor(Number(data.st) || 0)));
  const pvpKills = Math.max(0, Math.min(1000000, Math.floor(Number(data.pvpKills) || 0)));
  const sig = `${lv}|${user}|${cp}|${serverId}|${data.classId}|${pvpKills}`;
  const wealthSig = `${gold}|${st}`;
  const prev = lbSyncCache.get(entryKey);
  const now = Date.now();
  if (
    !force &&
    prev &&
    prev.sig === sig &&
    (prev.wealthSig === wealthSig || now - prev.at < 15000) &&
    now - prev.at < 60000
  ) {
    return;
  }
  lbSyncCache.set(entryKey, { sig, wealthSig, at: now });
  if (isMainAuthVerifiedForUid(uid)) {
    syncFirestoreLeaderboard(
      uid,
      { ...data, slotIndex: slotIdx, username: user, lv, cp, gold, st, pvpKills },
      serverId
    ).catch(() => {
      lbSyncCache.delete(entryKey);
    });
  }
}

export function mergeOnlineLists(
  primary: OnlinePlayerSummary[],
  secondary: OnlinePlayerSummary[]
): OnlinePlayerSummary[] {
  const byUid = new Map<string, OnlinePlayerSummary>();
  for (const p of secondary) {
    if (p && p.uid) byUid.set(p.uid, p);
  }
  for (const p of primary) {
    if (p && p.uid) byUid.set(p.uid, p);
  }
  return Array.from(byUid.values()).slice(0, SERVER_CAP);
}

function resolveLeaderboardKey(row: LeaderboardEntry): string {
  if (row.entryKey) return row.entryKey;
  if (row.slotIndex !== undefined) return `${row.uid}_s${row.slotIndex}`;
  return row.uid;
}

export function mergeLeaderboards(
  sqlList: LeaderboardEntry[],
  rtdbList: LeaderboardEntry[]
): LeaderboardEntry[] {
  const map = new Map<string, LeaderboardEntry>();
  const ingest = (row: LeaderboardEntry) => {
    const key = resolveLeaderboardKey(row);
    const prev = map.get(key);
    if (!prev) {
      map.set(key, { ...row, entryKey: key });
    } else {
      const winner = row.cp >= prev.cp ? row : prev;
      map.set(key, {
        ...winner,
        entryKey: key,
        gold: Math.max(prev.gold || 0, row.gold || 0),
        st: Math.max(prev.st || 0, row.st || 0),
        pvpKills: Math.max(prev.pvpKills || 0, row.pvpKills || 0),
      });
    }
  };
  for (const row of rtdbList) ingest(row);
  for (const row of sqlList) ingest(row);

  // Dedupe legacy single-uid doc if matching slot entry already exists for same uid+name
  const keys = Array.from(map.keys());
  for (const key of keys) {
    if (!key.endsWith('_s0') && !key.endsWith('_s1') && !key.endsWith('_s2')) {
      const legacy = map.get(key);
      if (!legacy) continue;
      const hasSlotMatch = [0, 1, 2].some((s) => {
        const slotRow = map.get(`${legacy.uid}_s${s}`);
        return slotRow && slotRow.user === legacy.user;
      });
      if (hasSlotMatch) {
        map.delete(key);
      }
    }
  }

  const merged = Array.from(map.values());
  merged.sort((a, b) => b.cp - a.cp || b.lv - a.lv);
  return merged.slice(0, 1000);
}

export function buildLeaderboardRankings(entries: LeaderboardEntry[]) {
  const sortedByPower = [...entries].sort((a, b) => b.cp - a.cp || b.lv - a.lv);
  const sortedByGold = [...entries].sort((a, b) => (b.gold || 0) - (a.gold || 0) || b.cp - a.cp);
  const sortedByDiamonds = [...entries].sort((a, b) => (b.st || 0) - (a.st || 0) || b.cp - a.cp);
  const sortedByPvp = [...entries].sort(
    (a, b) => (b.pvpKills || 0) - (a.pvpKills || 0) || b.cp - a.cp || b.lv - a.lv
  );
  return {
    all: sortedByPower.slice(0, 50),
    byClass: {
      swordsman: sortedByPower.filter((e) => (e.classId || 'swordsman') === 'swordsman').slice(0, 50),
      mage: sortedByPower.filter((e) => e.classId === 'mage').slice(0, 50),
      assassin: sortedByPower.filter((e) => e.classId === 'assassin').slice(0, 50),
    } as Record<ClassId, LeaderboardEntry[]>,
    byGold: sortedByGold.slice(0, 50),
    byDiamonds: sortedByDiamonds.slice(0, 50),
    byPvp: sortedByPvp.slice(0, 50),
  };
}

export function createStarterCharacterForSlot(
  name: string,
  classId: ClassId,
  slotIndex: number,
  appearance?: PlayerData['appearance']
): PlayerData {
  return defaultPlayerData(name, classId, appearance, slotIndex);
}
