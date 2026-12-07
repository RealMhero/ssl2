import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ADMIN_GOOGLE_EMAIL,
  MAPS,
  MAX_CHARACTER_SLOTS,
  MAX_LEVEL,
  MAX_STAT_PTS,
  PET_MAX_LEVEL,
  SERVER_CAP,
  SERVER_DEFINITIONS,
  TOTAL_SKILL_SLOTS,
  STALE_PLAYER_MS,
} from '../game/constants';
import { applyAdminPatchToPlayerData, normAutoMask, normBar, normDungeonTickets, normGear, normPetData, sanitizePlayerState } from '../game/stats';
import type {
  AdminPlayerPatch,
  AdminPlayerSnapshot,
  ClassId,
  LeaderboardEntry,
  OnlinePlayerSummary,
  PlayerData,
  ServerConfig,
  ServerId,
} from '../game/types';

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const firestoreDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutAccount() {
  return signOut(auth);
}

export function subscribeAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export function isMainAuthSignedInForUid(uid: string): boolean {
  return Boolean(auth.currentUser && auth.currentUser.uid === uid);
}

export function isMainAuthVerifiedForUid(uid: string): boolean {
  return Boolean(
    auth.currentUser &&
      auth.currentUser.uid === uid &&
      auth.currentUser.emailVerified === true
  );
}

export function isVerifiedAdminGoogleUser(): boolean {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if ((user.email || '').toLowerCase() !== ADMIN_GOOGLE_EMAIL) return false;
  return user.providerData.some((p) => p.providerId === 'google.com');
}

export async function getCurrentFirebaseIdToken(): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken();
  } catch {
    return null;
  }
}

function cleanStr(raw: unknown, maxLen: number, fallback: string): string {
  const s = String(raw || '')
    .replace(/[<>&"'`]/g, '')
    .trim()
    .slice(0, maxLen);
  return s || fallback;
}

function safeFiniteInt(raw: unknown, min: number, max: number, fallback = min): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function safeClassId(raw: unknown): ClassId {
  return raw === 'mage' || raw === 'assassin' ? raw : 'swordsman';
}

function normalizeServerDoc(raw: Record<string, unknown>, fallback: ServerConfig): ServerConfig {
  const mode = raw.mode === 'pvp' ? 'pvp' : raw.mode === 'pve' ? 'pve' : fallback.mode;
  const status = raw.status === 'MAINTENANCE' ? 'MAINTENANCE' : 'ONLINE';
  return {
    id: raw.id === 'SL-2' ? 'SL-2' : raw.id === 'SL-1' ? 'SL-1' : fallback.id,
    name: cleanStr(raw.name, 60, fallback.name),
    subtitle: cleanStr(raw.subtitle, 200, fallback.subtitle),
    mode,
    badge: cleanStr(raw.badge, 40, fallback.badge),
    pvpEnabled: typeof raw.pvpEnabled === 'boolean' ? raw.pvpEnabled : fallback.pvpEnabled,
    expMult:
      typeof raw.expMult === 'number' && raw.expMult > 0 && raw.expMult <= 100
        ? raw.expMult
        : fallback.expMult,
    dropMult:
      typeof raw.dropMult === 'number' && raw.dropMult > 0 && raw.dropMult <= 100
        ? raw.dropMult
        : fallback.dropMult,
    goldMult:
      typeof raw.goldMult === 'number' && raw.goldMult > 0 && raw.goldMult <= 100
        ? raw.goldMult
        : fallback.goldMult,
    diamondMult:
      typeof raw.diamondMult === 'number' && raw.diamondMult > 0 && raw.diamondMult <= 100
        ? raw.diamondMult
        : fallback.diamondMult,
    petExpMult:
      typeof raw.petExpMult === 'number' && raw.petExpMult > 0 && raw.petExpMult <= 100
        ? raw.petExpMult
        : fallback.petExpMult ?? 1,
    capacity:
      typeof raw.capacity === 'number' && raw.capacity >= 10 && raw.capacity <= 500
        ? Math.round(raw.capacity)
        : fallback.capacity,
    status,
    region: cleanStr(raw.region, 40, fallback.region),
  };
}

let serversSeedPromise: Promise<void> | null = null;

export async function ensureFirestoreServersSeeded(): Promise<void> {
  if (!isVerifiedAdminGoogleUser()) return;
  if (serversSeedPromise) return serversSeedPromise;
  serversSeedPromise = (async () => {
    for (const def of SERVER_DEFINITIONS) {
      const path = `servers/${def.id}`;
      const ref = doc(firestoreDb, 'servers', def.id);
      try {
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            ...def,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    }
  })().finally(() => {
    serversSeedPromise = null;
  });
  return serversSeedPromise;
}

export function subscribeFirestoreServers(onServers: (servers: ServerConfig[]) => void): Unsubscribe {
  const path = 'servers';
  return onSnapshot(
    collection(firestoreDb, path),
    (snapshot) => {
      const byId = new Map<ServerId, ServerConfig>();
      SERVER_DEFINITIONS.forEach((d) => byId.set(d.id, d));
      snapshot.forEach((docSnap) => {
        const id = docSnap.id === 'SL-2' ? 'SL-2' : docSnap.id === 'SL-1' ? 'SL-1' : null;
        if (!id) return;
        const fallback = SERVER_DEFINITIONS.find((s) => s.id === id) || SERVER_DEFINITIONS[0];
        byId.set(id, normalizeServerDoc(docSnap.data() as Record<string, unknown>, fallback));
      });
      onServers([byId.get('SL-1')!, byId.get('SL-2')!]);
    },
    () => {
      onServers([...SERVER_DEFINITIONS]);
    }
  );
}

export function subscribeFirestoreServerOnline(
  serverId: ServerId,
  onOnline: (players: OnlinePlayerSummary[]) => void
): Unsubscribe {
  const path = `servers/${serverId}/online`;
  return onSnapshot(
    query(collection(firestoreDb, 'servers', serverId, 'online'), limit(SERVER_CAP * 2)),
    (snapshot) => {
      const now = Date.now();
      const list: OnlinePlayerSummary[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const lastSeen = Number(d.lastSeen || 0);
        if (lastSeen > 0 && now - lastSeen <= STALE_PLAYER_MS * 2) {
          list.push({
            uid: cleanStr(d.uid || docSnap.id, 128, docSnap.id),
            name: cleanStr(d.name, 20, 'นักผจญภัย'),
            lv: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(d.lv) || 1))),
            cp: Math.max(50, Math.floor(Number(d.cp) || 50)),
            map: cleanStr(d.map, 64, MAPS[0].n),
            mapIdx: Math.max(0, Math.min(MAPS.length - 1, Math.floor(Number(d.mapIdx) || 0))),
            classId:
              d.classId === 'mage' || d.classId === 'assassin' || d.classId === 'swordsman'
                ? d.classId
                : 'swordsman',
          });
        }
      });
      onOnline(list.slice(0, SERVER_CAP));
    },
    () => {
      onOnline([]);
    }
  );
}

export async function upsertFirestoreOnlinePlayer(
  serverId: ServerId,
  uid: string,
  payload: {
    name: string;
    lv: number;
    cp: number;
    map: string;
    mapIdx: number;
    classId: ClassId;
  }
): Promise<void> {
  if (!isMainAuthVerifiedForUid(uid)) return;
  const path = `servers/${serverId}/online/${uid}`;
  try {
    await setDoc(doc(firestoreDb, 'servers', serverId, 'online', uid), {
      uid: cleanStr(uid, 128, uid),
      name: cleanStr(payload.name, 20, 'นักผจญภัย'),
      lv: safeFiniteInt(payload.lv, 1, MAX_LEVEL, 1),
      cp: safeFiniteInt(payload.cp, 50, 2000000000, 50),
      map: cleanStr(payload.map, 64, MAPS[0].n),
      mapIdx: safeFiniteInt(payload.mapIdx, 0, MAPS.length - 1, 0),
      classId: safeClassId(payload.classId),
      serverId,
      lastSeen: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeFirestoreOnlinePlayer(serverId: ServerId, uid: string): Promise<void> {
  if (!isMainAuthVerifiedForUid(uid)) return;
  const path = `servers/${serverId}/online/${uid}`;
  try {
    await deleteDoc(doc(firestoreDb, 'servers', serverId, 'online', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchFirestoreAccount(
  uid: string,
  fallbackName: string
): Promise<{
  activeSlot: number;
  preferredServer: ServerId;
  displayName: string;
  slots: (Partial<PlayerData> | null)[];
} | null> {
  if (!isMainAuthSignedInForUid(uid)) return null;
  const accountPath = `accounts/${uid}`;
  const charsPath = `accounts/${uid}/characters`;
  try {
    const [accSnap, charsSnap] = await Promise.all([
      getDoc(doc(firestoreDb, 'accounts', uid)),
      getDocs(collection(firestoreDb, 'accounts', uid, 'characters')),
    ]);

    const accData = accSnap.exists() ? (accSnap.data() as Record<string, unknown>) : {};
    const slots: (Partial<PlayerData> | null)[] = [null, null, null];
    charsSnap.forEach((docSnap) => {
      const idx = Number(docSnap.id);
      if (Number.isInteger(idx) && idx >= 0 && idx < MAX_CHARACTER_SLOTS) {
        slots[idx] = docSnap.data() as Partial<PlayerData>;
      }
    });

    const activeSlotRaw = Number(accData.activeSlot ?? 0);
    const activeSlot =
      Number.isInteger(activeSlotRaw) && activeSlotRaw >= 0 && activeSlotRaw < MAX_CHARACTER_SLOTS
        ? activeSlotRaw
        : 0;
    const preferredServer: ServerId = accData.preferredServer === 'SL-2' ? 'SL-2' : 'SL-1';
    const displayName = cleanStr(accData.displayName, 32, cleanStr(fallbackName, 32, 'นักผจญภัย'));

    if (!accSnap.exists() && isMainAuthVerifiedForUid(uid)) {
      await setDoc(doc(firestoreDb, 'accounts', uid), {
        uid,
        displayName,
        activeSlot,
        preferredServer,
        updatedAt: serverTimestamp(),
      });
    }

    return { activeSlot, preferredServer, displayName, slots };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${accountPath} (${charsPath})`);
  }
}

export async function saveFirestoreAccountPrefs(
  uid: string,
  displayName: string,
  activeSlot: number,
  preferredServer: ServerId
): Promise<void> {
  if (!isMainAuthVerifiedForUid(uid)) return;
  const path = `accounts/${uid}`;
  try {
    await setDoc(doc(firestoreDb, 'accounts', uid), {
      uid,
      displayName: cleanStr(displayName, 32, 'นักผจญภัย'),
      activeSlot: safeFiniteInt(activeSlot, 0, MAX_CHARACTER_SLOTS - 1, 0),
      preferredServer: preferredServer === 'SL-2' ? 'SL-2' : 'SL-1',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function buildFirestoreCharacterPayload(slotStr: string, clean: PlayerData): Record<string, unknown> {
  const safeCls = safeClassId(clean.classId);
  const safePet = normPetData(clean.pet);
  const safeTickets = normDungeonTickets(clean.dungeonTickets);
  const safeMap = safeFiniteInt(clean.map, 0, MAPS.length - 1, 0);
  const safeVisited =
    Array.isArray(clean.visitedMaps) && clean.visitedMaps.length
      ? Array.from(
          new Set(
            clean.visitedMaps.map((m) => safeFiniteInt(m, 0, MAPS.length - 1, 0))
          )
        )
          .sort((a, b) => a - b)
          .slice(0, MAPS.length)
      : [0];
  if (!safeVisited.includes(0)) safeVisited.unshift(0);
  const safeOwnedFash =
    Array.isArray(clean.ownedFash) && clean.ownedFash.length
      ? Array.from(new Set(clean.ownedFash.map((f) => cleanStr(f, 16, 'f0')))).slice(0, 32)
      : ['f0'];
  if (!safeOwnedFash.includes('f0')) safeOwnedFash.unshift('f0');

  const safeClr = Array.isArray(clean.clr)
    ? clean.clr.slice(0, MAPS.length).map((v) => safeFiniteInt(v, 0, 1000000, 0))
    : MAPS.map(() => 0);
  const safeQs = Array.isArray(clean.qs)
    ? clean.qs.slice(0, MAPS.length).map((item) => ({
        k: safeFiniteInt(item?.k, 0, 1000000, 0),
        b: item?.b ? 1 : 0,
      }))
    : MAPS.map(() => ({ k: 0, b: 0 }));

  const safeZoomRaw = Number(clean.settings?.zoom ?? 1);
  const safePosX = Number(clean.pos?.x ?? 0);
  const safePosZ = Number(clean.pos?.z ?? 8);

  const safeAppearance = {
    skinTone: cleanStr(clean.appearance?.skinTone, 24, '#f1c29b'),
    hairColor: cleanStr(clean.appearance?.hairColor, 24, '#1e293b'),
    hairStyle: safeFiniteInt(clean.appearance?.hairStyle, 0, 2, 0),
    accentColor: cleanStr(clean.appearance?.accentColor, 24, '#38bdf8'),
  };
  const safeSk: Record<string, number> = {};
  if (clean.sk && typeof clean.sk === 'object') {
    for (const [k, v] of Object.entries(clean.sk)) {
      const cleanKey = cleanStr(k, 32, '');
      const numVal = Number(v);
      if (cleanKey && Number.isFinite(numVal) && numVal >= 1) {
        safeSk[cleanKey] = safeFiniteInt(numVal, 1, 10, 1);
      }
    }
  }

  return {
    slotIndex: safeFiniteInt(slotStr, 0, MAX_CHARACTER_SLOTS - 1, 0),
    username: cleanStr(clean.username, 20, 'นักผจญภัย'),
    classId: safeCls,
    appearance: safeAppearance,
    lv: safeFiniteInt(clean.lv, 1, MAX_LEVEL, 1),
    xp: safeFiniteInt(clean.xp, 0, 1000000000000, 0),
    hp: safeFiniteInt(Math.round(Number(clean.hp) || 0), 0, 1000000000, 0),
    gold: safeFiniteInt(clean.gold, 0, 1000000000, 0),
    st: safeFiniteInt(clean.st, 0, 10000000, 0),
    map: safeMap,
    visitedMaps: safeVisited.slice(0, MAPS.length),
    clr: safeClr,
    qs: safeQs,
    sk: safeSk,
    bar: normBar(clean.bar, safeCls).slice(0, TOTAL_SKILL_SLOTS),
    sp: safeFiniteInt(clean.sp, 0, 1000, 0),
    pot: safeFiniteInt(clean.pot, 0, 999, 0),
    potTiers: {
      t1: safeFiniteInt(clean.potTiers?.t1, 0, 999, 0),
      t2: safeFiniteInt(clean.potTiers?.t2, 0, 999, 0),
      t3: safeFiniteInt(clean.potTiers?.t3, 0, 999, 0),
    },
    selectedPotTier: clean.selectedPotTier === 2 ? 2 : clean.selectedPotTier === 3 ? 3 : 1,
    unlockedClassTier: clean.unlockedClassTier === 3 ? 3 : clean.unlockedClassTier === 2 ? 2 : 1,
    pet: safePet,
    statPts: safeFiniteInt(clean.statPts, 0, MAX_STAT_PTS, 0),
    pvpKills: safeFiniteInt(clean.pvpKills, 0, 1000000, 0),
    dungeonTickets: safeTickets,
    stats: {
      str: safeFiniteInt(clean.stats?.str, 1, 9999, 5),
      agi: safeFiniteInt(clean.stats?.agi, 1, 9999, 5),
      acc: safeFiniteInt(clean.stats?.acc, 1, 9999, 5),
    },
    gear: normGear(clean.gear),
    ownedFash: safeOwnedFash.slice(0, 32),
    fashion: cleanStr(clean.fashion, 16, 'f0'),
    cp: safeFiniteInt(clean.cp, 50, 2000000000, 50),
    auto: {
      range: safeFiniteInt(clean.auto?.range, 1, 100, 6),
      mode: clean.auto?.mode === 'players' || clean.auto?.mode === 'all' ? clean.auto.mode : 'mobs',
      mask: normAutoMask(clean.auto?.mask).slice(0, TOTAL_SKILL_SLOTS),
      potOn: clean.auto?.potOn ? 1 : 0,
      potPct: safeFiniteInt(clean.auto?.potPct, 10, 95, 50),
    },
    pos: {
      x: Number.isFinite(safePosX) ? Math.round(safePosX * 100) / 100 : 0,
      z: Number.isFinite(safePosZ) ? Math.round(safePosZ * 100) / 100 : 8,
    },
    settings: {
      sfx: Number(clean.settings?.sfx ?? 1) ? 1 : 0,
      zoom: Number.isFinite(safeZoomRaw) && safeZoomRaw > 0 ? safeZoomRaw : 1,
      envFx: clean.settings?.envFx !== false,
      sfxVol: safeFiniteInt(Math.round(Number(clean.settings?.sfxVol ?? 80)), 0, 100, 80),
      bgmVol: safeFiniteInt(Math.round(Number(clean.settings?.bgmVol ?? 40)), 0, 100, 40),
    },
    clientTs: safeFiniteInt(clean.clientTs, 0, 9999999999999, Date.now()),
    updatedAt: serverTimestamp(),
  };
}

export async function saveFirestoreCharacterSlot(
  uid: string,
  slotIndex: number,
  clean: PlayerData
): Promise<void> {
  if (!isMainAuthVerifiedForUid(uid)) return;
  const slotStr = String(safeFiniteInt(slotIndex, 0, MAX_CHARACTER_SLOTS - 1, 0));
  const path = `accounts/${uid}/characters/${slotStr}`;
  try {
    const payload = buildFirestoreCharacterPayload(slotStr, clean);
    await setDoc(doc(firestoreDb, 'accounts', uid, 'characters', slotStr), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFirestoreCharacterSlot(uid: string, slotIndex: number): Promise<void> {
  if (!isMainAuthVerifiedForUid(uid)) return;
  const slotStr = String(safeFiniteInt(slotIndex, 0, MAX_CHARACTER_SLOTS - 1, 0));
  const path = `accounts/${uid}/characters/${slotStr}`;
  try {
    await deleteDoc(doc(firestoreDb, 'accounts', uid, 'characters', slotStr));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeFirestoreLeaderboard(
  onEntries: (entries: LeaderboardEntry[]) => void
): Unsubscribe {
  const path = 'leaderboard';
  const q = query(collection(firestoreDb, path), orderBy('cp', 'desc'), limit(800));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: LeaderboardEntry[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const slotIdxRaw =
          typeof d.slotIndex === 'number'
            ? d.slotIndex
            : docSnap.id.match(/_s([0-2])$/)
            ? Number(docSnap.id.match(/_s([0-2])$/)![1])
            : undefined;
        list.push({
          uid: cleanStr(d.uid || docSnap.id.replace(/_s[0-2]$/, ''), 128, docSnap.id),
          entryKey: docSnap.id,
          slotIndex:
            slotIdxRaw !== undefined
              ? Math.max(0, Math.min(MAX_CHARACTER_SLOTS - 1, Math.floor(slotIdxRaw)))
              : undefined,
          user: cleanStr(d.user, 20, 'นักผจญภัย'),
          lv: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(d.lv) || 1))),
          cp: Math.max(50, Math.floor(Number(d.cp) || 50)),
          gold: Math.max(0, Math.min(1000000000, Math.floor(Number(d.gold) || 0))),
          st: Math.max(0, Math.min(10000000, Math.floor(Number(d.st) || 0))),
          pvpKills: Math.max(0, Math.min(1000000, Math.floor(Number(d.pvpKills) || 0))),
          classId:
            d.classId === 'mage' || d.classId === 'assassin' || d.classId === 'swordsman'
              ? d.classId
              : 'swordsman',
          server: d.server === 'SL-2' ? 'SL-2' : 'SL-1',
        });
      });
      onEntries(list);
    },
    () => {
      onEntries([]);
    }
  );
}

export async function syncFirestoreLeaderboard(
  uid: string,
  data: PlayerData,
  serverId: ServerId
): Promise<void> {
  if (!isMainAuthVerifiedForUid(uid) && !isVerifiedAdminGoogleUser()) return;
  const slotIdx = safeFiniteInt(data.slotIndex, 0, MAX_CHARACTER_SLOTS - 1, 0);
  const entryId = `${uid}_s${slotIdx}`;
  const path = `leaderboard/${entryId}`;
  try {
    await setDoc(doc(firestoreDb, 'leaderboard', entryId), {
      uid: cleanStr(uid, 128, uid),
      slotIndex: slotIdx,
      user: cleanStr(data.username, 20, 'นักผจญภัย'),
      lv: safeFiniteInt(data.lv, 1, MAX_LEVEL, 1),
      cp: safeFiniteInt(data.cp, 50, 2000000000, 50),
      gold: safeFiniteInt(data.gold, 0, 1000000000, 0),
      st: safeFiniteInt(data.st, 0, 10000000, 0),
      pvpKills: safeFiniteInt(data.pvpKills, 0, 1000000, 0),
      classId: safeClassId(data.classId),
      server: serverId === 'SL-2' ? 'SL-2' : 'SL-1',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllFirestoreCharactersAdmin(): Promise<AdminPlayerSnapshot[]> {
  if (!isVerifiedAdminGoogleUser()) return [];
  try {
    const [charsSnap, accSnap] = await Promise.all([
      getDocs(query(collectionGroup(firestoreDb, 'characters'), limit(500))),
      getDocs(query(collection(firestoreDb, 'accounts'), limit(500))).catch(() => null),
    ]);
    const preferredServerByUid = new Map<string, ServerId>();
    if (accSnap) {
      accSnap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        preferredServerByUid.set(docSnap.id, d.preferredServer === 'SL-2' ? 'SL-2' : 'SL-1');
      });
    }

    const out: AdminPlayerSnapshot[] = [];
    charsSnap.forEach((docSnap) => {
      const uid = docSnap.ref.parent.parent?.id || '';
      if (!uid) return;
      const slotIndex = Math.max(0, Math.min(MAX_CHARACTER_SLOTS - 1, Math.floor(Number(docSnap.id) || 0)));
      const raw = docSnap.data() as Partial<PlayerData> & { updatedAt?: { toMillis?: () => number } };
      const clean = sanitizePlayerState(raw, raw.username || 'นักผจญภัย', slotIndex);
      const updatedMs =
        typeof raw.clientTs === 'number' && raw.clientTs > 0
          ? raw.clientTs
          : raw.updatedAt && typeof raw.updatedAt.toMillis === 'function'
          ? raw.updatedAt.toMillis()
          : Date.now();
      out.push({
        key: `${uid}:${slotIndex}`,
        uid,
        slotIndex,
        username: clean.username,
        classId: clean.classId,
        lv: clean.lv,
        cp: clean.cp,
        gold: clean.gold,
        st: clean.st,
        pvpKills: clean.pvpKills || 0,
        petLv: clean.pet?.acquired ? Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(Number(clean.pet.lv || 1)))) : 0,
        statPts: clean.statPts,
        gear: clean.gear,
        fashion: clean.fashion,
        ownedFash: clean.ownedFash,
        serverId: preferredServerByUid.get(uid) || 'SL-1',
        mapIdx: clean.map,
        online: false,
        banned: false,
        updatedAt: updatedMs,
      });
    });
    return out;
  } catch {
    return [];
  }
}

export async function adminPatchFirestoreCharacter(
  uid: string,
  slotIndex: number,
  patch: AdminPlayerPatch,
  serverId: ServerId = 'SL-1'
): Promise<PlayerData | null> {
  if (!isVerifiedAdminGoogleUser() || !uid) return null;
  const safeSlot = Math.max(0, Math.min(MAX_CHARACTER_SLOTS - 1, Math.floor(Number(slotIndex) || 0)));
  const slotStr = String(safeSlot);
  const charRef = doc(firestoreDb, 'accounts', uid, 'characters', slotStr);
  try {
    const snap = await getDoc(charRef);
    if (!snap.exists()) return null;
    const raw = snap.data() as Partial<PlayerData>;
    const current = sanitizePlayerState(raw, raw.username || 'นักผจญภัย', safeSlot);
    const patched = applyAdminPatchToPlayerData(current, patch);
    await setDoc(charRef, buildFirestoreCharacterPayload(slotStr, patched));
    await syncFirestoreLeaderboard(uid, patched, serverId).catch(() => {});
    return patched;
  } catch {
    return null;
  }
}

export async function deleteFirestoreLeaderboardSlot(uid: string, slotIndex: number): Promise<void> {
  if (!isMainAuthVerifiedForUid(uid)) return;
  const slotIdx = Math.max(0, Math.min(MAX_CHARACTER_SLOTS - 1, Math.floor(Number(slotIndex) || 0)));
  const entryId = `${uid}_s${slotIdx}`;
  try {
    await deleteDoc(doc(firestoreDb, 'leaderboard', entryId));
  } catch {
    // Ignore missing entry
  }
}

export async function adminResetAllFirestorePlayerData(): Promise<{ deletedDocs: number }> {
  if (!isVerifiedAdminGoogleUser()) return { deletedDocs: 0 };
  let deletedDocs = 0;

  const deleteAllInQuery = async (makeQuery: () => ReturnType<typeof query>) => {
    try {
      for (let round = 0; round < 10; round++) {
        const snap = await getDocs(makeQuery());
        if (snap.empty) break;
        const tasks: Promise<void>[] = [];
        snap.forEach((docSnap) => {
          tasks.push(
            deleteDoc(docSnap.ref)
              .then(() => {
                deletedDocs++;
              })
              .catch(() => {})
          );
        });
        await Promise.allSettled(tasks);
        if (snap.size < 450) break;
      }
    } catch {
      // ignore missing/blocked collections
    }
  };

  await Promise.allSettled([
    deleteAllInQuery(() => query(collection(firestoreDb, 'leaderboard'), limit(450))),
    deleteAllInQuery(() => query(collection(firestoreDb, 'servers', 'SL-1', 'online'), limit(450))),
    deleteAllInQuery(() => query(collection(firestoreDb, 'servers', 'SL-2', 'online'), limit(450))),
    deleteAllInQuery(() => query(collectionGroup(firestoreDb, 'characters'), limit(450))),
  ]);
  await deleteAllInQuery(() => query(collection(firestoreDb, 'accounts'), limit(450)));

  return { deletedDocs };
}

