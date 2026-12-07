import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  FASHIONS,
  GEAR_PARTS,
  MAPS,
  MAX_ENHANCE,
  MAX_LEVEL,
  MAX_STAT_PTS,
  PET_MAX_LEVEL,
  SERVER_DEFINITIONS,
  STAT_PTS_PER_LEVEL,
} from '../game/constants.ts';
import { normGear, sanitizeUsername } from '../game/stats.ts';
import type {
  AdminAnnouncement,
  AdminAuditEntry,
  AdminBanRecord,
  AdminPlayerPatch,
  AdminPlayerSnapshot,
  BossSpawnOrder,
  ClassId,
  PlayerData,
  RuntimeServerConfigMap,
  ServerId,
  WorldRuntimeState,
} from '../game/types.ts';

const ADMIN_DATA_PATH = path.resolve(process.cwd(), '.admin-data.json');

const MAX_LOGIN_FAILS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const MAX_IP_TRACKER = 2000;
const TOKEN_TTL_MS = 4 * 60 * 60 * 1000;

interface IpAttemptState {
  fails: number;
  windowStart: number;
  lockedUntil: number;
}

interface PersistedAdminData {
  hmacSecret: string;
  passcodeSalt?: string;
  passcodeHash?: string;
  multipliers: RuntimeServerConfigMap;
  bans: AdminBanRecord[];
  pendingPatches: AdminPlayerPatch[];
  playerDirectory: Record<string, AdminPlayerSnapshot>;
  bossSpawns: BossSpawnOrder[];
  lastAnnouncement: AdminAnnouncement | null;
  resetEpoch?: number;
  auditLogs: AdminAuditEntry[];
}

function defaultMultipliers(): RuntimeServerConfigMap {
  const sl1 = SERVER_DEFINITIONS.find((s) => s.id === 'SL-1') || SERVER_DEFINITIONS[0];
  const sl2 = SERVER_DEFINITIONS.find((s) => s.id === 'SL-2') || SERVER_DEFINITIONS[1];
  const sl1Gold = sl1.goldMult ?? sl1.expMult;
  const sl1Dia = sl1.diamondMult ?? sl1.dropMult;
  const sl2Gold = sl2.goldMult ?? sl2.expMult;
  const sl2Dia = sl2.diamondMult ?? sl2.dropMult;
  return {
    'SL-1': {
      expMult: sl1.expMult,
      goldMult: sl1Gold,
      diamondMult: sl1Dia,
      petExpMult: 1,
      mode: 'permanent',
      startsAt: null,
      endsAt: null,
      baseExpMult: sl1.expMult,
      baseGoldMult: sl1Gold,
      baseDiamondMult: sl1Dia,
      basePetExpMult: 1,
      updatedAt: Date.now(),
    },
    'SL-2': {
      expMult: sl2.expMult,
      goldMult: sl2Gold,
      diamondMult: sl2Dia,
      petExpMult: 1,
      mode: 'permanent',
      startsAt: null,
      endsAt: null,
      baseExpMult: sl2.expMult,
      baseGoldMult: sl2Gold,
      baseDiamondMult: sl2Dia,
      basePetExpMult: 1,
      updatedAt: Date.now(),
    },
  };
}

function createInitialData(): PersistedAdminData {
  return {
    hmacSecret: process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex'),
    multipliers: defaultMultipliers(),
    bans: [],
    pendingPatches: [],
    playerDirectory: {},
    bossSpawns: [],
    lastAnnouncement: null,
    resetEpoch: 0,
    auditLogs: [],
  };
}

function normalizeText(raw: unknown, maxLen = 120): string {
  return String(raw || '')
    .replace(/[<>&"'`]/g, '')
    .trim()
    .slice(0, maxLen);
}

function normalizeNameKey(raw: unknown): string {
  return sanitizeUsername(raw).toLowerCase();
}

function clampNum(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeServerId(raw: unknown): ServerId {
  return raw === 'SL-2' ? 'SL-2' : 'SL-1';
}

function hashPasscode(passcode: string, saltHex: string): Buffer {
  return crypto.scryptSync(passcode, saltHex, 64);
}

export class AdminStore {
  private data: PersistedAdminData;
  private ipAttempts = new Map<string, IpAttemptState>();
  private revokedJtis = new Set<string>();
  private rtdbCache: { fetchedAt: number; entries: AdminPlayerSnapshot[] } = { fetchedAt: 0, entries: [] };
  private envSalt = crypto.createHash('sha256').update('sword-slow-life-admin-env-salt').digest('hex').slice(0, 32);

  constructor() {
    this.data = this.loadFromDisk();
  }

  private loadFromDisk(): PersistedAdminData {
    try {
      if (!fs.existsSync(ADMIN_DATA_PATH)) {
        const init = createInitialData();
        this.writeToDisk(init);
        return init;
      }
      const raw = fs.readFileSync(ADMIN_DATA_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedAdminData>;
      const def = createInitialData();
      return {
        hmacSecret: process.env.ADMIN_SESSION_SECRET?.trim() || parsed.hmacSecret || def.hmacSecret,
        passcodeSalt: parsed.passcodeSalt,
        passcodeHash: parsed.passcodeHash,
        multipliers: {
          'SL-1': { ...def.multipliers['SL-1'], ...(parsed.multipliers?.['SL-1'] || {}) },
          'SL-2': { ...def.multipliers['SL-2'], ...(parsed.multipliers?.['SL-2'] || {}) },
        },
        bans: Array.isArray(parsed.bans) ? parsed.bans : [],
        pendingPatches: Array.isArray(parsed.pendingPatches) ? parsed.pendingPatches : [],
        playerDirectory:
          parsed.playerDirectory && typeof parsed.playerDirectory === 'object' ? parsed.playerDirectory : {},
        bossSpawns: Array.isArray(parsed.bossSpawns) ? parsed.bossSpawns : [],
        lastAnnouncement: parsed.lastAnnouncement || null,
        resetEpoch: Number(parsed.resetEpoch || 0),
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs.slice(0, 80) : [],
      };
    } catch (err) {
      console.error('[adminStore] Failed to load persisted admin data, using defaults:', err);
      return createInitialData();
    }
  }

  private writeToDisk(target = this.data) {
    try {
      const tmp = `${ADMIN_DATA_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(target, null, 2), { mode: 0o600 });
      fs.renameSync(tmp, ADMIN_DATA_PATH);
    } catch (err) {
      console.error('[adminStore] Failed to persist admin data:', err);
    }
  }

  private addAudit(action: string, summary: string, ip: string) {
    const entry: AdminAuditEntry = {
      id: `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      ts: Date.now(),
      action: normalizeText(action, 48),
      summary: normalizeText(summary, 200),
      ip: normalizeText(ip, 64),
    };
    this.data.auditLogs.unshift(entry);
    if (this.data.auditLogs.length > 80) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 80);
    }
    this.writeToDisk();
  }

  private getSigningSecret(): string {
    return process.env.ADMIN_SESSION_SECRET?.trim() || this.data.hmacSecret;
  }

  private getEnvPasscode(): string | null {
    const val = process.env.ADMIN_PASSCODE?.trim();
    return val ? val : null;
  }

  public isPasscodeConfigured(): boolean {
    if (this.getEnvPasscode()) return true;
    return Boolean(this.data.passcodeHash && this.data.passcodeSalt);
  }

  public getAuthStatus(ip: string) {
    const lock = this.getIpLockInfo(ip);
    return {
      configured: this.isPasscodeConfigured(),
      needsSetup: !this.isPasscodeConfigured(),
      source: this.getEnvPasscode() ? 'env' : this.data.passcodeHash ? 'claimed' : 'unset',
      locked: lock.locked,
      retryAfterSec: lock.retryAfterSec,
    };
  }

  private getIpLockInfo(ip: string): { locked: boolean; retryAfterSec: number; fails: number } {
    const now = Date.now();
    const rec = this.ipAttempts.get(ip);
    if (!rec) return { locked: false, retryAfterSec: 0, fails: 0 };
    if (rec.lockedUntil > now) {
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000)),
        fails: rec.fails,
      };
    }
    if (now - rec.windowStart > LOGIN_WINDOW_MS) {
      this.ipAttempts.delete(ip);
      return { locked: false, retryAfterSec: 0, fails: 0 };
    }
    return { locked: false, retryAfterSec: 0, fails: rec.fails };
  }

  private recordLoginFailure(ip: string): { locked: boolean; retryAfterSec: number; remainingAttempts: number } {
    const now = Date.now();
    if (!this.ipAttempts.has(ip) && this.ipAttempts.size >= MAX_IP_TRACKER) {
      const oldestKey = this.ipAttempts.keys().next().value;
      if (oldestKey) this.ipAttempts.delete(oldestKey);
    }
    const prev = this.ipAttempts.get(ip);
    const rec: IpAttemptState =
      !prev || now - prev.windowStart > LOGIN_WINDOW_MS
        ? { fails: 1, windowStart: now, lockedUntil: 0 }
        : { ...prev, fails: prev.fails + 1 };

    if (rec.fails >= MAX_LOGIN_FAILS) {
      rec.lockedUntil = now + LOGIN_LOCK_MS;
      this.ipAttempts.set(ip, rec);
      this.addAudit('LOGIN_LOCKOUT', `ล็อกไอพีชั่วคราว 15 นาทีหลังกรอกรหัสผิด ${rec.fails} ครั้ง`, ip);
      return {
        locked: true,
        retryAfterSec: Math.ceil(LOGIN_LOCK_MS / 1000),
        remainingAttempts: 0,
      };
    }

    this.ipAttempts.set(ip, rec);
    return {
      locked: false,
      retryAfterSec: 0,
      remainingAttempts: Math.max(0, MAX_LOGIN_FAILS - rec.fails),
    };
  }

  private clearLoginFailures(ip: string) {
    this.ipAttempts.delete(ip);
  }

  public claimInitialPasscode(passcode: string, ip: string): { ok: boolean; error?: string; token?: string; expiresAt?: number } {
    if (this.isPasscodeConfigured()) {
      return { ok: false, error: 'รหัสผู้ดูแลระบบถูกตั้งค่าไว้แล้ว' };
    }
    const clean = String(passcode || '').trim();
    if (clean.length < 6 || clean.length > 64) {
      return { ok: false, error: 'รหัสผ่านต้องมีความยาว 6 ถึง 64 ตัวอักษร' };
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasscode(clean, salt).toString('hex');
    this.data.passcodeSalt = salt;
    this.data.passcodeHash = hash;
    this.writeToDisk();
    this.addAudit('PASSCODE_CLAIMED', 'ตั้งรหัสผู้ดูแลระบบครั้งแรกสำเร็จ', ip);
    const session = this.issueAdminToken();
    return { ok: true, token: session.token, expiresAt: session.expiresAt };
  }

  private checkPasscodeCandidate(candidate: string): boolean {
    const envPass = this.getEnvPasscode();
    if (envPass) {
      const a = hashPasscode(candidate, this.envSalt);
      const b = hashPasscode(envPass, this.envSalt);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    }
    if (this.data.passcodeHash && this.data.passcodeSalt) {
      const a = hashPasscode(candidate, this.data.passcodeSalt);
      const b = Buffer.from(this.data.passcodeHash, 'hex');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    }
    return false;
  }

  public verifyPasscodeForAction(
    passcode: string,
    ip: string,
    actionLabel = 'ยืนยันคำสั่งผู้ดูแลระบบ'
  ): {
    ok: boolean;
    status: number;
    error?: string;
    retryAfterSec?: number;
    remainingAttempts?: number;
  } {
    const lock = this.getIpLockInfo(ip);
    if (lock.locked) {
      return {
        ok: false,
        status: 429,
        error: `กรอกรหัสผ่านผิดเกินกำหนด กรุณารออีก ${lock.retryAfterSec} วินาที`,
        retryAfterSec: lock.retryAfterSec,
        remainingAttempts: 0,
      };
    }

    if (!this.isPasscodeConfigured()) {
      return {
        ok: false,
        status: 400,
        error: 'ยังไม่ได้ตั้งรหัสผู้ดูแลระบบ กรุณาตั้งรหัสครั้งแรกก่อนใช้งาน',
      };
    }

    const candidate = String(passcode || '').trim();
    if (!candidate || candidate.length > 128) {
      const fail = this.recordLoginFailure(ip);
      return {
        ok: false,
        status: fail.locked ? 429 : 401,
        error: fail.locked
          ? `กรอกรหัสผ่านผิดเกินกำหนด ล็อกชั่วคราว ${fail.retryAfterSec} วินาที`
          : `รหัสผ่านไม่ถูกต้อง (เหลือโอกาสอีก ${fail.remainingAttempts} ครั้ง)`,
        retryAfterSec: fail.retryAfterSec,
        remainingAttempts: fail.remainingAttempts,
      };
    }

    if (!this.checkPasscodeCandidate(candidate)) {
      const fail = this.recordLoginFailure(ip);
      this.addAudit(
        'PASSCODE_FAILED',
        `${actionLabel}ไม่สำเร็จ: รหัสผ่านไม่ถูกต้อง (ครั้งที่ ${MAX_LOGIN_FAILS - fail.remainingAttempts})`,
        ip
      );
      return {
        ok: false,
        status: fail.locked ? 429 : 401,
        error: fail.locked
          ? `กรอกรหัสผ่านผิดเกินกำหนด ล็อกชั่วคราว ${fail.retryAfterSec} วินาที`
          : `รหัสผ่านไม่ถูกต้อง (เหลือโอกาสอีก ${fail.remainingAttempts} ครั้ง)`,
        retryAfterSec: fail.retryAfterSec,
        remainingAttempts: fail.remainingAttempts,
      };
    }

    this.clearLoginFailures(ip);
    return { ok: true, status: 200 };
  }

  public verifyLogin(passcode: string, ip: string): {
    ok: boolean;
    status: number;
    error?: string;
    token?: string;
    expiresAt?: number;
    retryAfterSec?: number;
    remainingAttempts?: number;
  } {
    const check = this.verifyPasscodeForAction(passcode, ip, 'เข้าสู่ระบบจัดการเซิฟเวอร์');
    if (!check.ok) {
      return check;
    }

    this.addAudit('LOGIN_SUCCESS', 'ปลดล็อกระบบจัดการเซิฟเวอร์สำเร็จ', ip);
    const session = this.issueAdminToken();
    return { ok: true, status: 200, token: session.token, expiresAt: session.expiresAt };
  }

  public issueAdminToken() {
    const now = Date.now();
    const expiresAt = now + TOKEN_TTL_MS;
    const payload = {
      role: 'admin',
      iat: now,
      exp: expiresAt,
      jti: crypto.randomBytes(12).toString('hex'),
    };
    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', this.getSigningSecret()).update(encodedPayload).digest('base64url');
    return {
      token: `${encodedPayload}.${sig}`,
      expiresAt,
    };
  }

  public verifyAdminToken(token: string): { valid: boolean; jti?: string; expiresAt?: number } {
    if (!token || typeof token !== 'string') return { valid: false };
    const dot = token.indexOf('.');
    if (dot <= 0) return { valid: false };
    const encodedPayload = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    if (!encodedPayload || !sig) return { valid: false };

    const expectedSig = crypto
      .createHmac('sha256', this.getSigningSecret())
      .update(encodedPayload)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }

    try {
      const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as {
        role?: string;
        exp?: number;
        jti?: string;
      };
      if (parsed.role !== 'admin' || typeof parsed.exp !== 'number' || !parsed.jti) {
        return { valid: false };
      }
      if (Date.now() >= parsed.exp) return { valid: false };
      if (this.revokedJtis.has(parsed.jti)) return { valid: false };
      return { valid: true, jti: parsed.jti, expiresAt: parsed.exp };
    } catch {
      return { valid: false };
    }
  }

  public revokeToken(token: string, ip: string) {
    const check = this.verifyAdminToken(token);
    if (check.valid && check.jti) {
      this.revokedJtis.add(check.jti);
      if (this.revokedJtis.size > 500) {
        const first = this.revokedJtis.values().next().value;
        if (first) this.revokedJtis.delete(first);
      }
      this.addAudit('LOGOUT', 'ออกจากระบบจัดการเซิฟเวอร์', ip);
    }
  }

  // ==================== RUNTIME STATE (MULTIPLIERS / ANNOUNCE / BOSS) ====================

  public tickMultiplierSchedules(): boolean {
    const now = Date.now();
    let changed = false;
    (['SL-1', 'SL-2'] as ServerId[]).forEach((srv) => {
      const m = this.data.multipliers[srv];
      const def = SERVER_DEFINITIONS.find((s) => s.id === srv) || SERVER_DEFINITIONS[0];
      const baseExp = m.baseExpMult ?? def.expMult;
      const baseGold = m.baseGoldMult ?? def.goldMult ?? def.expMult;
      const baseDia = m.baseDiamondMult ?? def.diamondMult ?? def.dropMult;
      const basePetExp = m.basePetExpMult ?? 1;

      if (
        m.mode === 'window' &&
        typeof m.startsAt === 'number' &&
        now >= m.startsAt &&
        typeof m.scheduledExpMult === 'number'
      ) {
        const nextExp = m.scheduledExpMult;
        const nextGold = typeof m.scheduledGoldMult === 'number' ? m.scheduledGoldMult : m.goldMult;
        const nextDia = typeof m.scheduledDiamondMult === 'number' ? m.scheduledDiamondMult : m.diamondMult;
        const nextPetExp =
          typeof m.scheduledPetExpMult === 'number' ? m.scheduledPetExpMult : m.petExpMult ?? 1;
        this.data.multipliers[srv] = {
          ...m,
          expMult: nextExp,
          goldMult: nextGold,
          diamondMult: nextDia,
          petExpMult: nextPetExp,
          scheduledExpMult: null,
          scheduledGoldMult: null,
          scheduledDiamondMult: null,
          scheduledPetExpMult: null,
          updatedAt: now,
        };
        this.addAudit(
          'MULTIPLIER_STARTED',
          `เริ่มกิจกรรมอัตราคูณ ${srv} ตามกำหนด: EXP ×${nextExp}, เงิน ×${nextGold}, เพชร ×${nextDia}, สัตว์เลี้ยง EXP ×${nextPetExp}`,
          'scheduler'
        );
        changed = true;
      }

      const cur = this.data.multipliers[srv];
      if ((cur.mode === 'duration' || cur.mode === 'window') && typeof cur.endsAt === 'number' && now >= cur.endsAt) {
        this.data.multipliers[srv] = {
          expMult: baseExp,
          goldMult: baseGold,
          diamondMult: baseDia,
          petExpMult: basePetExp,
          mode: 'permanent',
          startsAt: null,
          endsAt: null,
          baseExpMult: baseExp,
          baseGoldMult: baseGold,
          baseDiamondMult: baseDia,
          basePetExpMult: basePetExp,
          scheduledExpMult: null,
          scheduledGoldMult: null,
          scheduledDiamondMult: null,
          scheduledPetExpMult: null,
          updatedAt: now,
        };
        this.addAudit(
          'MULTIPLIER_EXPIRED',
          `หมดเวลาคูณ ${srv} ระบบกลับสู่ค่ามาตรฐาน EXP ×${baseExp}, เงิน ×${baseGold}, เพชร ×${baseDia}, สัตว์เลี้ยง EXP ×${basePetExp}`,
          'scheduler'
        );
        changed = true;
      }
    });
    if (changed) {
      this.writeToDisk();
    }
    return changed;
  }

  public getMultipliers(): RuntimeServerConfigMap {
    this.tickMultiplierSchedules();
    return {
      'SL-1': { ...this.data.multipliers['SL-1'] },
      'SL-2': { ...this.data.multipliers['SL-2'] },
    };
  }

  public setServerMultipliers(
    serverId: ServerId,
    input: {
      expMult?: unknown;
      goldMult?: unknown;
      diamondMult?: unknown;
      petExpMult?: unknown;
      mode?: unknown;
      durationMinutes?: unknown;
      startsAt?: unknown;
      endsAt?: unknown;
    },
    ip: string
  ): RuntimeServerConfigMap {
    const srv = sanitizeServerId(serverId);
    const cur = this.data.multipliers[srv];
    const def = SERVER_DEFINITIONS.find((s) => s.id === srv) || SERVER_DEFINITIONS[0];
    const now = Date.now();

    const curPet = cur.petExpMult ?? 1;
    const nextExp = Number(clampNum(input.expMult ?? cur.expMult, 0.1, 100, cur.expMult).toFixed(2));
    const nextGold = Number(clampNum(input.goldMult ?? cur.goldMult, 0.1, 100, cur.goldMult).toFixed(2));
    const nextDiamond = Number(clampNum(input.diamondMult ?? cur.diamondMult, 0.1, 100, cur.diamondMult).toFixed(2));
    const nextPetExp = Number(clampNum(input.petExpMult ?? curPet, 0.1, 100, curPet).toFixed(2));
    const mode: 'permanent' | 'duration' | 'window' =
      input.mode === 'duration' || input.mode === 'window' ? input.mode : 'permanent';

    const baseExp = cur.baseExpMult ?? (cur.mode === 'permanent' ? cur.expMult : def.expMult);
    const baseGold = cur.baseGoldMult ?? (cur.mode === 'permanent' ? cur.goldMult : def.goldMult ?? def.expMult);
    const baseDia =
      cur.baseDiamondMult ?? (cur.mode === 'permanent' ? cur.diamondMult : def.diamondMult ?? def.dropMult);
    const basePetExp = cur.basePetExpMult ?? (cur.mode === 'permanent' ? curPet : 1);

    if (mode === 'duration') {
      const mins = clampNum(input.durationMinutes, 1, 43200, 60);
      const endsAt = now + Math.round(mins * 60000);
      this.data.multipliers[srv] = {
        expMult: nextExp,
        goldMult: nextGold,
        diamondMult: nextDiamond,
        petExpMult: nextPetExp,
        mode: 'duration',
        startsAt: now,
        endsAt,
        baseExpMult: baseExp,
        baseGoldMult: baseGold,
        baseDiamondMult: baseDia,
        basePetExpMult: basePetExp,
        scheduledExpMult: null,
        scheduledGoldMult: null,
        scheduledDiamondMult: null,
        scheduledPetExpMult: null,
        updatedAt: now,
      };
      this.addAudit(
        'SET_MULTIPLIERS',
        `ตั้งอัตราคูณ ${srv} ชั่วคราว ${Math.round(mins)} นาที: EXP ×${nextExp}, เงิน ×${nextGold}, เพชร ×${nextDiamond}, สัตว์เลี้ยง EXP ×${nextPetExp}`,
        ip
      );
    } else if (mode === 'window') {
      const rawStart = Number(input.startsAt);
      const rawEnd = input.endsAt !== undefined && input.endsAt !== null && input.endsAt !== '' ? Number(input.endsAt) : NaN;
      const startsAt = Number.isFinite(rawStart) && rawStart > 0 ? Math.floor(rawStart) : now;
      const endsAt = Number.isFinite(rawEnd) && rawEnd > 0 ? Math.floor(rawEnd) : null;
      if (endsAt !== null && endsAt <= startsAt) {
        throw new Error('เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น');
      }
      if (endsAt !== null && endsAt <= now) {
        throw new Error('เวลาสิ้นสุดต้องอยู่ในอนาคต');
      }
      if (startsAt > now) {
        this.data.multipliers[srv] = {
          expMult: baseExp,
          goldMult: baseGold,
          diamondMult: baseDia,
          petExpMult: basePetExp,
          mode: 'window',
          startsAt,
          endsAt,
          baseExpMult: baseExp,
          baseGoldMult: baseGold,
          baseDiamondMult: baseDia,
          basePetExpMult: basePetExp,
          scheduledExpMult: nextExp,
          scheduledGoldMult: nextGold,
          scheduledDiamondMult: nextDiamond,
          scheduledPetExpMult: nextPetExp,
          updatedAt: now,
        };
        this.addAudit(
          'SET_MULTIPLIERS',
          `ตั้งตารางเวลาคูณ ${srv} ล่วงหน้า: EXP ×${nextExp}, เงิน ×${nextGold}, เพชร ×${nextDiamond}, สัตว์เลี้ยง EXP ×${nextPetExp}`,
          ip
        );
      } else {
        this.data.multipliers[srv] = {
          expMult: nextExp,
          goldMult: nextGold,
          diamondMult: nextDiamond,
          petExpMult: nextPetExp,
          mode: 'window',
          startsAt,
          endsAt,
          baseExpMult: baseExp,
          baseGoldMult: baseGold,
          baseDiamondMult: baseDia,
          basePetExpMult: basePetExp,
          scheduledExpMult: null,
          scheduledGoldMult: null,
          scheduledDiamondMult: null,
          scheduledPetExpMult: null,
          updatedAt: now,
        };
        this.addAudit(
          'SET_MULTIPLIERS',
          `ตั้งอัตราคูณ ${srv} ตามช่วงเวลา: EXP ×${nextExp}, เงิน ×${nextGold}, เพชร ×${nextDiamond}, สัตว์เลี้ยง EXP ×${nextPetExp}`,
          ip
        );
      }
    } else {
      this.data.multipliers[srv] = {
        expMult: nextExp,
        goldMult: nextGold,
        diamondMult: nextDiamond,
        petExpMult: nextPetExp,
        mode: 'permanent',
        startsAt: null,
        endsAt: null,
        baseExpMult: nextExp,
        baseGoldMult: nextGold,
        baseDiamondMult: nextDiamond,
        basePetExpMult: nextPetExp,
        scheduledExpMult: null,
        scheduledGoldMult: null,
        scheduledDiamondMult: null,
        scheduledPetExpMult: null,
        updatedAt: now,
      };
      this.addAudit(
        'SET_MULTIPLIERS',
        `ปรับอัตราคูณ ${srv} ถาวร: EXP ×${nextExp}, เงิน ×${nextGold}, เพชร ×${nextDiamond}, สัตว์เลี้ยง EXP ×${nextPetExp}`,
        ip
      );
    }

    this.writeToDisk();
    return this.getMultipliers();
  }

  public createAnnouncement(rawMsg: string, ip: string): AdminAnnouncement {
    const message = normalizeText(rawMsg, 220);
    if (!message) {
      throw new Error('กรุณากรอกข้อความประกาศ');
    }
    const now = Date.now();
    const ann: AdminAnnouncement = {
      id: `ann_${now}_${crypto.randomBytes(3).toString('hex')}`,
      message,
      createdAt: now,
      expiresAt: now + 5000,
    };
    this.data.lastAnnouncement = ann;
    this.addAudit('ANNOUNCE', `ประกาศกลางจอ: "${message}"`, ip);
    return ann;
  }

  public getActiveBossSpawns(): BossSpawnOrder[] {
    const now = Date.now();
    const filtered = this.data.bossSpawns.filter((b) => now - b.spawnedAt < 30 * 60 * 1000);
    if (filtered.length !== this.data.bossSpawns.length) {
      this.data.bossSpawns = filtered;
      this.writeToDisk();
    }
    return filtered;
  }

  public getBossSpawnForMap(serverId: ServerId, mapIdx: number): BossSpawnOrder | null {
    return this.getActiveBossSpawns().find((b) => b.serverId === serverId && b.mapIdx === mapIdx) || null;
  }

  public spawnMapBoss(
    input: {
      serverId: unknown;
      mapIdx: unknown;
      exp?: unknown;
      gold?: unknown;
      st?: unknown;
      pot?: unknown;
    },
    ip: string
  ): BossSpawnOrder {
    const serverId = sanitizeServerId(input.serverId);
    const mapIdx = Math.floor(clampNum(input.mapIdx, 1, MAPS.length - 1, 1));
    const mapDef = MAPS[mapIdx];
    if (!mapDef || mapDef.isTown) {
      throw new Error('แผนที่นี้ไม่มีบอสให้เรียกเกิด');
    }

    const customRewards: BossSpawnOrder['customRewards'] = {};
    if (input.exp !== undefined && input.exp !== '' && Number(input.exp) >= 0) {
      customRewards.exp = Math.floor(clampNum(input.exp, 0, 500000000, 0));
    }
    if (input.gold !== undefined && input.gold !== '' && Number(input.gold) >= 0) {
      customRewards.gold = Math.floor(clampNum(input.gold, 0, 500000000, 0));
    }
    if (input.st !== undefined && input.st !== '' && Number(input.st) >= 0) {
      customRewards.st = Math.floor(clampNum(input.st, 0, 1000000, 0));
    }
    if (input.pot !== undefined && input.pot !== '' && Number(input.pot) >= 0) {
      customRewards.pot = Math.floor(clampNum(input.pot, 0, 999, 0));
    }

    const order: BossSpawnOrder = {
      id: `boss_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      serverId,
      mapIdx,
      mapName: mapDef.n,
      bossName: mapDef.bn,
      customRewards: Object.keys(customRewards).length > 0 ? customRewards : undefined,
      spawnedAt: Date.now(),
    };

    this.data.bossSpawns = [
      order,
      ...this.data.bossSpawns.filter((b) => !(b.serverId === serverId && b.mapIdx === mapIdx)),
    ].slice(0, 40);

    const rewardDesc = order.customRewards
      ? ` [EXP:${order.customRewards.exp ?? '-'} Gold:${order.customRewards.gold ?? '-'} เพชร:${order.customRewards.st ?? '-'} โพชั่น:${order.customRewards.pot ?? '-'}]`
      : '';
    this.addAudit('BOSS_SPAWN', `เรียกบอส "${mapDef.bn}" ที่ ${mapDef.n} (${serverId})${rewardDesc}`, ip);
    return order;
  }

  public getRuntimeState(): WorldRuntimeState {
    const now = Date.now();
    const ann = this.data.lastAnnouncement && this.data.lastAnnouncement.expiresAt > now
      ? this.data.lastAnnouncement
      : null;
    return {
      multipliers: this.getMultipliers(),
      announcement: ann,
      bossSpawns: this.getActiveBossSpawns(),
      resetEpoch: Number(this.data.resetEpoch || 0),
    };
  }

  public resetAllPlayerData(
    passcode: string,
    ip: string
  ): {
    ok: boolean;
    status: number;
    error?: string;
    retryAfterSec?: number;
    remainingAttempts?: number;
    resetEpoch?: number;
  } {
    const check = this.verifyPasscodeForAction(passcode, ip, 'รีเซ็ตข้อมูลเซิร์ฟเวอร์');
    if (!check.ok) return check;

    const resetEpoch = Date.now();
    this.data.playerDirectory = {};
    this.data.pendingPatches = [];
    this.data.bossSpawns = [];
    this.data.resetEpoch = resetEpoch;
    this.rtdbCache = { fetchedAt: 0, entries: [] };
    this.addAudit('RESET_SERVER', 'รีเซ็ตข้อมูลผู้เล่นทั้งเซิร์ฟเวอร์เพื่อเริ่มต้นใหม่ทั้งหมด', ip);
    return { ok: true, status: 200, resetEpoch };
  }

  // ==================== BANS ====================

  public getBans(): AdminBanRecord[] {
    return [...this.data.bans].sort((a, b) => b.bannedAt - a.bannedAt);
  }

  public isBanned(uid?: string, username?: string): AdminBanRecord | null {
    const cleanUid = String(uid || '').trim();
    const cleanNameKey = normalizeNameKey(username);
    for (const ban of this.data.bans) {
      if (cleanUid && ban.uid && ban.uid === cleanUid) return ban;
      if (cleanNameKey && ban.username && normalizeNameKey(ban.username) === cleanNameKey) return ban;
    }
    return null;
  }

  public banPlayer(input: { uid?: string; username?: string; reason?: string }, ip: string): AdminBanRecord {
    const username = sanitizeUsername(input.username);
    let uid = String(input.uid || '').trim().slice(0, 128);
    if (!uid && username) {
      const matched = this.findInDirectoryByName(username);
      if (matched) uid = matched.uid;
    }
    if (!uid && !username) {
      throw new Error('กรุณาระบุชื่อผู้เล่นหรือ UID ที่ต้องการแบน');
    }

    const key = uid ? `uid:${uid}` : `name:${normalizeNameKey(username)}`;
    const reason = normalizeText(input.reason || 'ฝ่าฝืนกฎของเซิร์ฟเวอร์', 180) || 'ฝ่าฝืนกฎของเซิร์ฟเวอร์';
    const record: AdminBanRecord = {
      key,
      uid: uid || undefined,
      username: username || undefined,
      reason,
      bannedAt: Date.now(),
    };

    this.data.bans = [
      record,
      ...this.data.bans.filter((b) => b.key !== key && (!username || normalizeNameKey(b.username) !== normalizeNameKey(username))),
    ];
    this.addAudit('BAN_PLAYER', `แบนผู้เล่น ${username || uid} (${reason})`, ip);
    return record;
  }

  public unbanPlayer(keyOrName: string, ip: string): boolean {
    const raw = decodeURIComponent(String(keyOrName || '')).trim();
    const nameKey = normalizeNameKey(raw);
    const before = this.data.bans.length;
    this.data.bans = this.data.bans.filter(
      (b) => b.key !== raw && b.uid !== raw && normalizeNameKey(b.username) !== nameKey
    );
    const removed = this.data.bans.length < before;
    if (removed) {
      this.addAudit('UNBAN_PLAYER', `ปลดแบนผู้เล่น ${raw}`, ip);
    }
    return removed;
  }

  // ==================== PLAYER DIRECTORY & PATCHING ====================

  public upsertDirectoryFromPlayer(
    uid: string,
    slotIndex: number,
    player: Partial<PlayerData>,
    serverId: ServerId = 'SL-1'
  ) {
    const cleanUid = String(uid || '').trim().slice(0, 128);
    const username = sanitizeUsername(player.username);
    if (!cleanUid || !username) return;
    const validSlot = Math.max(0, Math.min(2, Math.floor(Number(slotIndex) || 0)));
    const key = `${cleanUid}:${validSlot}`;
    const prev = this.data.playerDirectory[key];
    const classId: ClassId =
      player.classId === 'mage' || player.classId === 'assassin' || player.classId === 'swordsman'
        ? player.classId
        : prev?.classId || 'swordsman';

    const gear = normGear({ ...(prev?.gear || {}), ...(player.gear || {}) });

    const ownedFash = Array.isArray(player.ownedFash) && player.ownedFash.length
      ? player.ownedFash.slice(0, 32)
      : prev?.ownedFash || ['f0'];

    const petLv = player.pet?.acquired
      ? Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(Number(player.pet.lv || 1))))
      : prev?.petLv ?? 0;

    this.data.playerDirectory[key] = {
      key,
      uid: cleanUid,
      slotIndex: validSlot,
      username,
      classId,
      lv: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(player.lv ?? prev?.lv ?? 1)))),
      cp: Math.max(50, Math.floor(Number(player.cp ?? prev?.cp ?? 100))),
      gold: Math.max(0, Math.floor(Number(player.gold ?? prev?.gold ?? 0))),
      st: Math.max(0, Math.floor(Number(player.st ?? prev?.st ?? 0))),
      pvpKills: Math.max(0, Math.floor(Number(player.pvpKills ?? prev?.pvpKills ?? 0))),
      statPts: Math.max(0, Math.min(MAX_STAT_PTS, Math.floor(Number(player.statPts ?? prev?.statPts ?? 0)))),
      petLv,
      gear,
      fashion: typeof player.fashion === 'string' ? player.fashion : prev?.fashion || 'f0',
      ownedFash,
      serverId: sanitizeServerId(serverId),
      mapIdx: Math.max(0, Math.min(MAPS.length - 1, Math.floor(Number(player.map ?? prev?.mapIdx ?? 0)))),
      online: false,
      banned: Boolean(this.isBanned(cleanUid, username)),
      updatedAt: Date.now(),
    };
    this.writeToDisk();
  }

  public findInDirectoryByName(username: string): AdminPlayerSnapshot | null {
    const key = normalizeNameKey(username);
    if (!key) return null;
    const matches = Object.values(this.data.playerDirectory).filter(
      (p) => normalizeNameKey(p.username) === key
    );
    if (!matches.length) return null;
    matches.sort((a, b) => b.updatedAt - a.updatedAt);
    return matches[0];
  }

  public getDirectoryAccountCount(): number {
    return new Set(
      Object.values(this.data.playerDirectory)
        .map((p) => p.uid)
        .filter(Boolean)
    ).size;
  }

  public async listPlayers(
    onlineDetails: Array<{
      uid: string;
      username: string;
      classId: ClassId;
      lv: number;
      cp: number;
      fashion: string;
      gearMaxPlus: number;
      map: number;
      serverId: ServerId;
      lastSeen: number;
    }>,
    sqlSearchEntries: AdminPlayerSnapshot[] = [],
    searchQuery = ''
  ): Promise<AdminPlayerSnapshot[]> {
    const merged = new Map<string, AdminPlayerSnapshot>();

    // 1. Persisted server directory
    for (const p of Object.values(this.data.playerDirectory)) {
      merged.set(p.key, { ...p, online: false, banned: Boolean(this.isBanned(p.uid, p.username)) });
    }

    // 3. SQL rows if configured
    for (const p of sqlSearchEntries) {
      const existing = merged.get(p.key);
      merged.set(p.key, {
        ...(existing || p),
        ...p,
        online: existing?.online || false,
        banned: Boolean(this.isBanned(p.uid, p.username)),
      });
    }

    // 4. Live WebSocket players
    for (const op of onlineDetails) {
      const existing = Object.values(this.data.playerDirectory).find(
        (d) => d.uid === op.uid && normalizeNameKey(d.username) === normalizeNameKey(op.username)
      );
      const key = existing?.key || `${op.uid}:0`;
      const prev = merged.get(key);
      merged.set(key, {
        key,
        uid: op.uid,
        slotIndex: existing?.slotIndex ?? 0,
        username: op.username,
        classId: op.classId,
        lv: op.lv,
        cp: op.cp,
        gold: prev?.gold ?? 0,
        st: prev?.st ?? 0,
        pvpKills: prev?.pvpKills ?? 0,
        statPts: prev?.statPts ?? 0,
        petLv: prev?.petLv ?? 0,
        gear: prev?.gear || {
          weapon: op.gearMaxPlus,
          armor: op.gearMaxPlus,
          helm: op.gearMaxPlus,
          arms: op.gearMaxPlus,
          legs: op.gearMaxPlus,
          ring: op.gearMaxPlus,
          necklace: op.gearMaxPlus,
        },
        fashion: op.fashion || prev?.fashion || 'f0',
        ownedFash: prev?.ownedFash || ['f0', op.fashion || 'f0'],
        serverId: op.serverId,
        mapIdx: op.map,
        online: true,
        banned: Boolean(this.isBanned(op.uid, op.username)),
        updatedAt: op.lastSeen || Date.now(),
      });
    }

    const q = normalizeNameKey(searchQuery);
    const list = Array.from(merged.values()).filter((p) => {
      if (!q) return true;
      return normalizeNameKey(p.username).includes(q) || p.uid.toLowerCase().includes(q);
    });

    list.sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
    return list.slice(0, 2000);
  }

  public async resolveTargetByName(
    rawName: string,
    onlineDetails: Array<{
      uid: string;
      username: string;
      classId: ClassId;
      lv: number;
      cp: number;
      fashion: string;
      gearMaxPlus: number;
      map: number;
      serverId: ServerId;
      lastSeen: number;
    }>,
    sqlMatches: AdminPlayerSnapshot[] = []
  ): Promise<AdminPlayerSnapshot | null> {
    const clean = sanitizeUsername(rawName);
    if (!clean) return null;
    const nameKey = normalizeNameKey(clean);

    const all = await this.listPlayers(onlineDetails, sqlMatches);
    const exactOnline = all.find((p) => p.online && normalizeNameKey(p.username) === nameKey);
    if (exactOnline) return exactOnline;
    const exactAny = all.find((p) => normalizeNameKey(p.username) === nameKey);
    if (exactAny) return exactAny;
    return null;
  }

  public queuePlayerPatch(patch: Omit<AdminPlayerPatch, 'id' | 'createdAt'>): AdminPlayerPatch {
    const full: AdminPlayerPatch = {
      ...patch,
      id: `pch_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      createdAt: Date.now(),
    };
    this.data.pendingPatches.push(full);
    if (this.data.pendingPatches.length > 500) {
      this.data.pendingPatches = this.data.pendingPatches.slice(-500);
    }

    // Also update local directory cache immediately so subsequent admin views reflect new balances
    const matchKey =
      full.targetUid && full.slotIndex !== undefined
        ? `${full.targetUid}:${full.slotIndex}`
        : full.targetName
        ? this.findInDirectoryByName(full.targetName)?.key
        : undefined;
    if (matchKey && this.data.playerDirectory[matchKey]) {
      const snap = { ...this.data.playerDirectory[matchKey] };
      if (full.goldSet !== undefined) snap.gold = Math.max(0, Math.min(1000000000, full.goldSet));
      if (full.goldDelta !== undefined) snap.gold = Math.max(0, Math.min(1000000000, snap.gold + full.goldDelta));
      if (full.stSet !== undefined) snap.st = Math.max(0, Math.min(10000000, full.stSet));
      if (full.stDelta !== undefined) snap.st = Math.max(0, Math.min(10000000, snap.st + full.stDelta));
      const oldLv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(snap.lv) || 1)));
      if (full.lvSet !== undefined) snap.lv = Math.max(1, Math.min(MAX_LEVEL, full.lvSet));
      if (full.lvDelta !== undefined) snap.lv = Math.max(1, Math.min(MAX_LEVEL, snap.lv + full.lvDelta));
      if (snap.lv > oldLv) {
        const gained = snap.lv - oldLv;
        snap.statPts = Math.min(MAX_STAT_PTS, snap.statPts + gained * STAT_PTS_PER_LEVEL);
      }
      if (full.statPtsSet !== undefined) snap.statPts = Math.max(0, Math.min(MAX_STAT_PTS, full.statPtsSet));
      if (full.statPtsDelta !== undefined) snap.statPts = Math.max(0, Math.min(MAX_STAT_PTS, snap.statPts + full.statPtsDelta));
      if (full.pvpKillsSet !== undefined) snap.pvpKills = Math.max(0, Math.min(1000000, full.pvpKillsSet));
      if (full.pvpKillsDelta !== undefined) snap.pvpKills = Math.max(0, Math.min(1000000, (snap.pvpKills || 0) + full.pvpKillsDelta));
      if (full.petLvSet !== undefined) {
        snap.petLv = Math.max(1, Math.min(PET_MAX_LEVEL, Math.floor(full.petLvSet)));
      }
      if (full.gearAllSet !== undefined) {
        const gLv = Math.max(0, Math.min(MAX_ENHANCE, full.gearAllSet));
        GEAR_PARTS.forEach((gp) => {
          snap.gear[gp.key] = gLv;
        });
      }
      if (full.gearSlot) {
        snap.gear[full.gearSlot.key] = Math.max(0, Math.min(MAX_ENHANCE, full.gearSlot.level));
      }
      if (full.fashionId && FASHIONS.some((f) => f.id === full.fashionId)) {
        snap.fashion = full.fashionId;
        if (!snap.ownedFash.includes(full.fashionId)) {
          snap.ownedFash = [...snap.ownedFash, full.fashionId];
        }
      }
      snap.updatedAt = Date.now();
      this.data.playerDirectory[matchKey] = snap;
    }

    this.writeToDisk();
    return full;
  }

  public recordAdminEditAudit(username: string, summary: string, ip: string) {
    this.addAudit('EDIT_PLAYER', `แก้ไขตัวละคร "${username}": ${summary}`, ip);
  }

  public recordTransferAudit(fromName: string, toName: string, gold: number, st: number, ip: string) {
    this.addAudit('TRANSFER_CURRENCY', `โยกทรัพย์จาก "${fromName}" -> "${toName}" (Gold: ${gold}, เพชร: ${st})`, ip);
  }

  public getPendingPatchesForPlayer(uid?: string, username?: string, slotIndex?: number): AdminPlayerPatch[] {
    const cleanUid = String(uid || '').trim();
    const nameKey = normalizeNameKey(username);
    return this.data.pendingPatches.filter((p) => {
      if (cleanUid && p.targetUid && p.targetUid === cleanUid) {
        if (slotIndex !== undefined && p.slotIndex !== undefined && p.slotIndex !== slotIndex) return false;
        return true;
      }
      if (nameKey && p.targetName && normalizeNameKey(p.targetName) === nameKey) {
        return true;
      }
      return false;
    });
  }

  public ackPatches(patchIds: string[], uid?: string, username?: string) {
    if (!Array.isArray(patchIds) || patchIds.length === 0) return;
    const idSet = new Set(patchIds.map((x) => String(x)));
    const cleanUid = String(uid || '').trim();
    const nameKey = normalizeNameKey(username);
    const before = this.data.pendingPatches.length;
    this.data.pendingPatches = this.data.pendingPatches.filter((p) => {
      if (!idSet.has(p.id)) return true;
      const matchesUid = cleanUid && p.targetUid === cleanUid;
      const matchesName = nameKey && p.targetName && normalizeNameKey(p.targetName) === nameKey;
      return !(matchesUid || matchesName);
    });
    if (this.data.pendingPatches.length !== before) {
      this.writeToDisk();
    }
  }

  public getAuditLogs(): AdminAuditEntry[] {
    return [...this.data.auditLogs];
  }
}

export const adminStore = new AdminStore();
