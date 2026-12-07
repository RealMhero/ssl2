import { auth, getCurrentFirebaseIdToken } from '../lib/firebase';
import { getActiveLegacyMember } from './firebase';
import type {
  AccountSlotsDoc,
  AdminAnnouncement,
  AdminAuditEntry,
  AdminBanRecord,
  AdminPlayerPatch,
  AdminPlayerSnapshot,
  BossSpawnOrder,
  LeaderboardEntry,
  PlayerData,
  RuntimeServerConfigMap,
  ServerId,
  ServerSnapshot,
  WorldRuntimeState,
} from './types';

export class BannedAccountError extends Error {
  public reason: string;
  constructor(reason: string) {
    super(`บัญชีถูกระงับการใช้งาน: ${reason}`);
    this.name = 'BannedAccountError';
    this.reason = reason;
  }
}

export interface AccountApiResponse extends AccountSlotsDoc {
  preferredServer: ServerId;
  displayName: string;
}

export interface EnhancementHistoryEntry {
  id: number;
  partKey: string;
  fromLevel: number;
  toLevel: number;
  success: boolean;
  goldSpent: number;
  stonesSpent: number;
  createdAt: string;
}

let cachedBearerToken: string | null = null;
let cachedBearerUid: string | null = null;

export async function refreshCachedAuthToken(): Promise<string | null> {
  const activeUser = auth.currentUser || getActiveLegacyMember();
  if (!activeUser) {
    cachedBearerToken = null;
    cachedBearerUid = null;
    return null;
  }
  const token = await activeUser.getIdToken();
  cachedBearerToken = token;
  cachedBearerUid = activeUser.uid;
  return token;
}

async function getAuthHeaders(): Promise<HeadersInit> {
  const activeUser = auth.currentUser || getActiveLegacyMember();
  if (!activeUser) {
    throw new Error('Authentication required');
  }
  const token = await activeUser.getIdToken();
  cachedBearerToken = token;
  cachedBearerUid = activeUser.uid;
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function adminHeaders(token?: string): Promise<HeadersInit> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const idToken = await getCurrentFirebaseIdToken();
  if (idToken) headers['X-Firebase-Id-Token'] = idToken;
  return headers;
}

export async function fetchWorldServersApi(): Promise<ServerSnapshot[]> {
  const res = await fetch('/api/world/servers');
  if (!res.ok) {
    throw new Error('Unable to load world servers');
  }
  const data = (await res.json()) as { servers?: ServerSnapshot[] };
  return Array.isArray(data.servers) ? data.servers : [];
}

export async function fetchWorldRuntimeApi(): Promise<WorldRuntimeState> {
  const res = await fetch('/api/world/runtime');
  if (!res.ok) {
    throw new Error('Unable to load world runtime');
  }
  return (await res.json()) as WorldRuntimeState;
}

export async function fetchPublicStatsApi(): Promise<{ onlineCount: number; totalAccounts: number }> {
  const res = await fetch('/api/public/stats');
  if (!res.ok) {
    throw new Error('Unable to load public stats');
  }
  const data = (await res.json()) as { onlineCount?: unknown; totalAccounts?: unknown };
  return {
    onlineCount: Math.max(0, Number(data.onlineCount || 0)),
    totalAccounts: Math.max(0, Number(data.totalAccounts || 0)),
  };
}

export async function fetchLeaderboardApi(): Promise<LeaderboardEntry[]> {
  const res = await fetch('/api/leaderboard');
  if (!res.ok) {
    throw new Error('Unable to load leaderboard');
  }
  const data = (await res.json()) as { entries?: LeaderboardEntry[] };
  return Array.isArray(data.entries) ? data.entries : [];
}

export async function fetchAccountApi(): Promise<AccountApiResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/account', { headers });
  if (res.status === 403) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string; reason?: string };
    if (errBody.error === 'ACCOUNT_BANNED') {
      throw new BannedAccountError(errBody.reason || 'ฝ่าฝืนกฎของเซิร์ฟเวอร์');
    }
  }
  if (!res.ok) {
    throw new Error('Unable to load account');
  }
  return (await res.json()) as AccountApiResponse;
}

export async function updateAccountPreferencesApi(prefs: {
  activeSlot?: number;
  preferredServer?: ServerId;
}): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/account/preferences', {
    method: 'PATCH',
    headers,
    body: JSON.stringify(prefs),
  });
  if (!res.ok) {
    throw new Error('Unable to save preferences');
  }
}

export async function saveCharacterSlotApi(
  slotIndex: number,
  character: PlayerData,
  serverId: ServerId = 'SL-1',
  opts?: { keepalive?: boolean }
): Promise<PlayerData> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/characters/${slotIndex}`, {
    method: 'PUT',
    headers,
    keepalive: Boolean(opts?.keepalive),
    body: JSON.stringify({ character, serverId }),
  });
  if (res.status === 403) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string; reason?: string };
    if (errBody.error === 'ACCOUNT_BANNED') {
      throw new BannedAccountError(errBody.reason || 'ฝ่าฝืนกฎของเซิร์ฟเวอร์');
    }
  }
  if (!res.ok) {
    throw new Error('Unable to save character');
  }
  const data = (await res.json()) as { character: PlayerData };
  return data.character;
}

export function saveCharacterSlotKeepalive(
  uid: string,
  slotIndex: number,
  character: PlayerData,
  serverId: ServerId = 'SL-1'
): void {
  const activeUser = auth.currentUser || getActiveLegacyMember();
  const token = cachedBearerToken && cachedBearerUid === uid ? cachedBearerToken : null;
  if (!token || !activeUser || activeUser.uid !== uid) return;
  try {
    void fetch(`/api/characters/${slotIndex}`, {
      method: 'PUT',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        character: { ...character, clientTs: Date.now() },
        serverId,
      }),
    }).catch(() => {});
  } catch {
    // Ignore unload fetch errors
  }
}

export async function syncPlayerSnapshotApi(
  slotIndex: number,
  character: Partial<PlayerData> | null,
  serverId: ServerId = 'SL-1'
): Promise<{
  banned: boolean;
  reason?: string;
  pendingPatches: AdminPlayerPatch[];
  runtime?: WorldRuntimeState;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/players/sync-snapshot', {
    method: 'POST',
    headers,
    body: JSON.stringify({ slotIndex, character, serverId }),
  });
  if (!res.ok) {
    throw new Error('Unable to sync player snapshot');
  }
  return (await res.json()) as {
    banned: boolean;
    reason?: string;
    pendingPatches: AdminPlayerPatch[];
    runtime?: WorldRuntimeState;
  };
}

export async function ackPlayerPatchesApi(patchIds: string[], username?: string): Promise<void> {
  if (!patchIds.length) return;
  const headers = await getAuthHeaders();
  await fetch('/api/players/ack-patches', {
    method: 'POST',
    headers,
    body: JSON.stringify({ patchIds, username }),
  });
}

export async function deleteCharacterSlotApi(slotIndex: number): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/characters/${slotIndex}`, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    throw new Error('Unable to delete character');
  }
}

export async function recordEnhancementApi(
  slotIndex: number,
  payload: {
    partKey: string;
    fromLevel: number;
    toLevel: number;
    success: boolean;
    goldSpent: number;
    stonesSpent: number;
  }
): Promise<void> {
  const headers = await getAuthHeaders();
  await fetch(`/api/characters/${slotIndex}/enhancements`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
}

export async function fetchEnhancementHistoryApi(
  slotIndex: number
): Promise<EnhancementHistoryEntry[]> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/characters/${slotIndex}/enhancements`, { headers });
  if (!res.ok) return [];
  const data = (await res.json()) as { logs?: EnhancementHistoryEntry[] };
  return Array.isArray(data.logs) ? data.logs : [];
}

// ==================== ADMIN MANAGEMENT API CLIENT ====================

export interface AdminAuthStatusResponse {
  configured: boolean;
  needsSetup: boolean;
  source: 'env' | 'claimed' | 'unset';
  locked: boolean;
  retryAfterSec: number;
}

export interface AdminOverviewResponse {
  runtime: WorldRuntimeState;
  bans: AdminBanRecord[];
  auditLogs: AdminAuditEntry[];
  players: AdminPlayerSnapshot[];
  onlineCount: number;
}

export async function adminStatusApi(): Promise<AdminAuthStatusResponse> {
  const res = await fetch('/api/admin/status', {
    headers: await adminHeaders(),
  });
  if (!res.ok) throw new Error('Unable to read admin auth status');
  return (await res.json()) as AdminAuthStatusResponse;
}

export async function adminClaimPasscodeApi(passcode: string): Promise<{ token: string; expiresAt: number }> {
  const res = await fetch('/api/admin/claim', {
    method: 'POST',
    headers: await adminHeaders(),
    body: JSON.stringify({ passcode }),
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string; token?: string; expiresAt?: number };
  if (!res.ok || !body.token) {
    throw new Error(body.error || 'ตั้งค่ารหัสผ่านไม่สำเร็จ');
  }
  return { token: body.token, expiresAt: Number(body.expiresAt || 0) };
}

export async function adminLoginApi(passcode: string): Promise<{ token: string; expiresAt: number }> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: await adminHeaders(),
    body: JSON.stringify({ passcode }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    error?: string;
    token?: string;
    expiresAt?: number;
    retryAfterSec?: number;
  };
  if (!res.ok || !body.token) {
    const err = new Error(body.error || 'เข้าสู่ระบบผู้ดูแลไม่สำเร็จ') as Error & { retryAfterSec?: number };
    err.retryAfterSec = body.retryAfterSec;
    throw err;
  }
  return { token: body.token, expiresAt: Number(body.expiresAt || 0) };
}

export async function adminLogoutApi(token: string): Promise<void> {
  await fetch('/api/admin/logout', {
    method: 'POST',
    headers: await adminHeaders(token),
  }).catch(() => {});
}

export async function adminOverviewApi(token: string, q = ''): Promise<AdminOverviewResponse> {
  const res = await fetch(`/api/admin/overview?q=${encodeURIComponent(q)}`, {
    headers: await adminHeaders(token),
  });
  const body = (await res.json().catch(() => ({}))) as AdminOverviewResponse & { error?: string };
  if (!res.ok) {
    throw new Error(body.error || 'เซสชันผู้ดูแลหมดอายุ');
  }
  return body;
}

export async function adminSearchPlayersApi(token: string, q = ''): Promise<AdminPlayerSnapshot[]> {
  const res = await fetch(`/api/admin/players?q=${encodeURIComponent(q)}`, {
    headers: await adminHeaders(token),
  });
  const body = (await res.json().catch(() => ({}))) as { players?: AdminPlayerSnapshot[]; error?: string };
  if (!res.ok) throw new Error(body.error || 'ค้นหาผู้เล่นไม่สำเร็จ');
  return body.players || [];
}

export async function adminBanPlayerApi(
  token: string,
  payload: { username?: string; uid?: string; reason?: string }
): Promise<{ ban: AdminBanRecord; kicked: number }> {
  const res = await fetch('/api/admin/bans', {
    method: 'POST',
    headers: await adminHeaders(token),
    body: JSON.stringify(payload),
  });
  const body = (await res.json().catch(() => ({}))) as { ban?: AdminBanRecord; kicked?: number; error?: string };
  if (!res.ok || !body.ban) throw new Error(body.error || 'แบนผู้เล่นไม่สำเร็จ');
  return { ban: body.ban, kicked: Number(body.kicked || 0) };
}

export async function adminUnbanPlayerApi(token: string, key: string): Promise<AdminBanRecord[]> {
  const res = await fetch(`/api/admin/bans/${encodeURIComponent(key)}`, {
    method: 'DELETE',
    headers: await adminHeaders(token),
  });
  const body = (await res.json().catch(() => ({}))) as { bans?: AdminBanRecord[]; error?: string };
  if (!res.ok) throw new Error(body.error || 'ปลดแบนไม่สำเร็จ');
  return body.bans || [];
}

export async function adminSetMultipliersApi(
  token: string,
  payload: {
    serverId: ServerId;
    expMult: number;
    goldMult: number;
    diamondMult: number;
    petExpMult?: number;
    mode?: 'permanent' | 'duration' | 'window';
    durationMinutes?: number;
    startsAt?: number | null;
    endsAt?: number | null;
  }
): Promise<{ multipliers: RuntimeServerConfigMap; runtime: WorldRuntimeState }> {
  const res = await fetch('/api/admin/multipliers', {
    method: 'POST',
    headers: await adminHeaders(token),
    body: JSON.stringify(payload),
  });
  const body = (await res.json().catch(() => ({}))) as {
    multipliers?: RuntimeServerConfigMap;
    runtime?: WorldRuntimeState;
    error?: string;
  };
  if (!res.ok || !body.multipliers || !body.runtime) {
    throw new Error(body.error || 'ปรับอัตราคูณไม่สำเร็จ');
  }
  return { multipliers: body.multipliers, runtime: body.runtime };
}

export async function adminAnnounceApi(token: string, message: string): Promise<AdminAnnouncement> {
  const res = await fetch('/api/admin/announce', {
    method: 'POST',
    headers: await adminHeaders(token),
    body: JSON.stringify({ message }),
  });
  const body = (await res.json().catch(() => ({}))) as { announcement?: AdminAnnouncement; error?: string };
  if (!res.ok || !body.announcement) throw new Error(body.error || 'ส่งประกาศไม่สำเร็จ');
  return body.announcement;
}

export async function adminSpawnBossApi(
  token: string,
  payload: { serverId: ServerId; mapIdx: number; exp?: number; gold?: number; st?: number; pot?: number }
): Promise<{ order: BossSpawnOrder; runtime: WorldRuntimeState }> {
  const res = await fetch('/api/admin/boss-spawn', {
    method: 'POST',
    headers: await adminHeaders(token),
    body: JSON.stringify(payload),
  });
  const body = (await res.json().catch(() => ({}))) as {
    order?: BossSpawnOrder;
    runtime?: WorldRuntimeState;
    error?: string;
  };
  if (!res.ok || !body.order || !body.runtime) throw new Error(body.error || 'เรียกบอสไม่สำเร็จ');
  return { order: body.order, runtime: body.runtime };
}

export async function adminEditPlayerApi(
  token: string,
  payload: {
    username: string;
    targetUid?: string;
    slotIndex?: number;
    goldDelta?: number;
    goldSet?: number;
    stDelta?: number;
    stSet?: number;
    lvSet?: number;
    lvDelta?: number;
    statPtsDelta?: number;
    statPtsSet?: number;
    pvpKillsSet?: number;
    pvpKillsDelta?: number;
    petLvSet?: number;
    gearAllSet?: number;
    gearPartKey?: string;
    gearPartLevel?: number;
    fashionId?: string;
  }
): Promise<{ target: AdminPlayerSnapshot; patch: AdminPlayerPatch; deliveredLive: boolean }> {
  const res = await fetch('/api/admin/player-edit', {
    method: 'POST',
    headers: await adminHeaders(token),
    body: JSON.stringify(payload),
  });
  const body = (await res.json().catch(() => ({}))) as {
    target?: AdminPlayerSnapshot;
    patch?: AdminPlayerPatch;
    deliveredLive?: boolean;
    error?: string;
  };
  if (!res.ok || !body.target || !body.patch) throw new Error(body.error || 'แก้ไขตัวละครไม่สำเร็จ');
  return { target: body.target, patch: body.patch, deliveredLive: Boolean(body.deliveredLive) };
}

export async function adminTransferCurrencyApi(
  token: string,
  payload: { fromName: string; toName: string; goldAmount: number; stAmount: number }
): Promise<{ from: string; to: string; goldAmount: number; stAmount: number }> {
  const res = await fetch('/api/admin/transfer', {
    method: 'POST',
    headers: await adminHeaders(token),
    body: JSON.stringify(payload),
  });
  const body = (await res.json().catch(() => ({}))) as {
    from?: string;
    to?: string;
    goldAmount?: number;
    stAmount?: number;
    error?: string;
  };
  if (!res.ok) throw new Error(body.error || 'โยกย้ายทรัพย์ไม่สำเร็จ');
  return {
    from: body.from || payload.fromName,
    to: body.to || payload.toName,
    goldAmount: Number(body.goldAmount ?? payload.goldAmount),
    stAmount: Number(body.stAmount ?? payload.stAmount),
  };
}

export async function adminResetServerApi(
  token: string,
  passcode: string
): Promise<{ ok: boolean; resetEpoch: number; auditLogs: AdminAuditEntry[] }> {
  const res = await fetch('/api/admin/reset-server', {
    method: 'POST',
    headers: await adminHeaders(token),
    body: JSON.stringify({ passcode }),
  });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    resetEpoch?: number;
    auditLogs?: AdminAuditEntry[];
    error?: string;
    retryAfterSec?: number;
  };
  if (!res.ok || !body.ok) {
    const err = new Error(body.error || 'รีเซ็ตข้อมูลเซิร์ฟเวอร์ไม่สำเร็จ') as Error & {
      retryAfterSec?: number;
    };
    err.retryAfterSec = body.retryAfterSec;
    throw err;
  }
  return {
    ok: true,
    resetEpoch: Number(body.resetEpoch || Date.now()),
    auditLogs: Array.isArray(body.auditLogs) ? body.auditLogs : [],
  };
}

