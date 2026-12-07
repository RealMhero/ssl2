import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  adminAnnounceApi,
  adminBanPlayerApi,
  adminClaimPasscodeApi,
  adminEditPlayerApi,
  adminLoginApi,
  adminLogoutApi,
  adminOverviewApi,
  AdminOverviewResponse,
  adminResetServerApi,
  adminSetMultipliersApi,
  adminSpawnBossApi,
  adminStatusApi,
  adminTransferCurrencyApi,
  adminUnbanPlayerApi,
} from '../game/api';
import {
  FASHIONS,
  GEAR_PARTS,
  MAPS,
  MAX_ENHANCE,
  MAX_LEVEL,
  MAX_STAT_PTS,
  PET_MAX_LEVEL,
  SP_PER_LEVEL,
  STAT_PTS_PER_LEVEL,
} from '../game/constants';
import { syncLeaderboardEntry } from '../game/firebase';
import { AdminPlayerSnapshot, ServerId, ServerMultipliers } from '../game/types';
import {
  adminPatchFirestoreCharacter,
  adminResetAllFirestorePlayerData,
  fetchAllFirestoreCharactersAdmin,
} from '../lib/firebase';

interface AdminControlPanelProps {
  onRuntimeRefresh?: () => void;
}

type AdminSection = 'players' | 'world' | 'pet' | 'transfer';
type MultMode = 'permanent' | 'duration' | 'window';

function formatDateTimeLocal(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatRemainingTime(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (d > 0) return `${d} วัน ${h} ชม. ${m} น.`;
  if (h > 0) return `${h} ชม. ${m} น. ${s} วิ.`;
  if (m > 0) return `${m} นาที ${s} วิ.`;
  return `${s} วินาที`;
}

export const AdminControlPanel: React.FC<AdminControlPanelProps> = ({ onRuntimeRefresh }) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [lockedSec, setLockedSec] = useState(0);
  const [passInput, setPassInput] = useState('');
  const [passConfirmInput, setPassConfirmInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Security: admin token lives strictly in React memory (never persisted to storage)
  const [token, setToken] = useState<string>('');
  const [expiresAt, setExpiresAt] = useState<number>(0);

  const [section, setSection] = useState<AdminSection>('players');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [firestorePlayers, setFirestorePlayers] = useState<AdminPlayerSnapshot[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busyAction, setBusyAction] = useState<string>('');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // 1. Ban & Directory filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [banName, setBanName] = useState('');
  const [banUid, setBanUid] = useState('');
  const [banReason, setBanReason] = useState('ฝ่าฝืนกฎเซิร์ฟเวอร์');

  // 2. Edit Player state
  const [editTargetName, setEditTargetName] = useState('');
  const [editTargetUid, setEditTargetUid] = useState('');
  const [editTargetSlot, setEditTargetSlot] = useState<number | undefined>(undefined);
  const [goldDelta, setGoldDelta] = useState('');
  const [goldSet, setGoldSet] = useState('');
  const [stDelta, setStDelta] = useState('');
  const [stSet, setStSet] = useState('');
  const [lvSet, setLvSet] = useState('');
  const [petLvSet, setPetLvSet] = useState('');
  const [statPtsDelta, setStatPtsDelta] = useState('');
  const [statPtsSet, setStatPtsSet] = useState('');
  const [pvpKillsSet, setPvpKillsSet] = useState('');
  const [gearAllSet, setGearAllSet] = useState('');
  const [gearPartKey, setGearPartKey] = useState<string>(GEAR_PARTS[0].key);
  const [gearPartLevel, setGearPartLevel] = useState('');
  const [fashionId, setFashionId] = useState('');

  // Reset Server Confirmation Modal state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetPasscodeInput, setResetPasscodeInput] = useState('');

  // 3. Server Multipliers & Schedule state
  const [multDraft, setMultDraft] = useState<
    Record<
      ServerId,
      {
        expMult: string;
        goldMult: string;
        diamondMult: string;
        petExpMult: string;
        mode: MultMode;
        durationMinutes: string;
        startsAtLocal: string;
        endsAtLocal: string;
      }
    >
  >({
    'SL-1': {
      expMult: '0.75',
      goldMult: '0.75',
      diamondMult: '0.7',
      petExpMult: '1',
      mode: 'permanent',
      durationMinutes: '60',
      startsAtLocal: '',
      endsAtLocal: '',
    },
    'SL-2': {
      expMult: '1.35',
      goldMult: '1.35',
      diamondMult: '1.25',
      petExpMult: '1',
      mode: 'permanent',
      durationMinutes: '60',
      startsAtLocal: '',
      endsAtLocal: '',
    },
  });

  // 4. Broadcast state
  const [announceMsg, setAnnounceMsg] = useState('');

  // 5. Boss Spawner state
  const [bossServerId, setBossServerId] = useState<ServerId>('SL-1');
  const [bossMapIdx, setBossMapIdx] = useState<number>(14);
  const [bossExp, setBossExp] = useState('');
  const [bossGold, setBossGold] = useState('');
  const [bossSt, setBossSt] = useState('');
  const [bossPot, setBossPot] = useState('');

  // 6. Currency Transfer state
  const [txFromName, setTxFromName] = useState('');
  const [txToName, setTxToName] = useState('');
  const [txGold, setTxGold] = useState('');
  const [txSt, setTxSt] = useState('');

  const showNotice = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
  };

  const checkStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const st = await adminStatusApi();
      setNeedsSetup(st.needsSetup);
      setLockedSec(st.retryAfterSec || 0);
    } catch {
      setAuthError('ไม่สามารถตรวจสอบสถานะระบบจัดการเซิร์ฟได้');
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  useEffect(() => {
    if (lockedSec <= 0) return;
    const id = window.setInterval(() => {
      setLockedSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [lockedSec]);

  useEffect(() => {
    if (!token) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [token]);

  const loadOverview = useCallback(
    async (activeToken: string, query = '') => {
      try {
        const [res, fsList] = await Promise.all([
          adminOverviewApi(activeToken, query),
          fetchAllFirestoreCharactersAdmin().catch(() => [] as AdminPlayerSnapshot[]),
        ]);
        setOverview(res);
        setFirestorePlayers(fsList);
        const buildDraft = (m: ServerMultipliers) => ({
          expMult: String(m.scheduledExpMult ?? m.expMult),
          goldMult: String(m.scheduledGoldMult ?? m.goldMult),
          diamondMult: String(m.scheduledDiamondMult ?? m.diamondMult),
          petExpMult: String(m.scheduledPetExpMult ?? m.petExpMult ?? 1),
          mode: (m.mode === 'duration' || m.mode === 'window' ? m.mode : 'permanent') as MultMode,
          durationMinutes:
            m.mode === 'duration' && m.endsAt
              ? String(Math.max(1, Math.round((m.endsAt - Date.now()) / 60000)))
              : '60',
          startsAtLocal: formatDateTimeLocal(m.startsAt),
          endsAtLocal: formatDateTimeLocal(m.endsAt),
        });
        setMultDraft({
          'SL-1': buildDraft(res.runtime.multipliers['SL-1']),
          'SL-2': buildDraft(res.runtime.multipliers['SL-2']),
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'เซสชันหมดอายุ';
        setToken('');
        setOverview(null);
        setAuthError(msg);
      }
    },
    []
  );

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!passInput.trim()) {
      setAuthError('กรุณากรอกรหัสผ่านผู้ดูแลระบบ');
      return;
    }
    if (needsSetup) {
      if (passInput.trim().length < 6) {
        setAuthError('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
        return;
      }
      if (passInput !== passConfirmInput) {
        setAuthError('รหัสผ่านยืนยันไม่ตรงกัน');
        return;
      }
    }
    setAuthBusy(true);
    try {
      const authRes = needsSetup
        ? await adminClaimPasscodeApi(passInput.trim())
        : await adminLoginApi(passInput.trim());
      setToken(authRes.token);
      setExpiresAt(authRes.expiresAt);
      setPassInput('');
      setPassConfirmInput('');
      setNeedsSetup(false);
      await loadOverview(authRes.token, '');
    } catch (err: unknown) {
      const eObj = err as Error & { retryAfterSec?: number };
      if (eObj.retryAfterSec) setLockedSec(eObj.retryAfterSec);
      setAuthError(eObj.message || 'รหัสผ่านไม่ถูกต้อง');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLockPanel = async () => {
    if (token) {
      await adminLogoutApi(token);
    }
    setToken('');
    setExpiresAt(0);
    setOverview(null);
    setPassInput('');
    setAuthError('');
    setNotice(null);
  };

  const bans = useMemo(() => overview?.bans || [], [overview?.bans]);

  const allMergedPlayers = useMemo(() => {
    const map = new Map<string, AdminPlayerSnapshot>();
    const banSet = new Set(bans.map((b) => (b.uid ? `uid:${b.uid}` : `name:${(b.username || '').toLowerCase()}`)));
    const isBannedMatch = (uid: string, name: string) =>
      banSet.has(`uid:${uid}`) || banSet.has(`name:${name.toLowerCase()}`);

    for (const fsPl of firestorePlayers) {
      map.set(fsPl.key, {
        ...fsPl,
        banned: isBannedMatch(fsPl.uid, fsPl.username),
      });
    }
    for (const srvPl of overview?.players || []) {
      const prev = map.get(srvPl.key);
      if (!prev) {
        map.set(srvPl.key, srvPl);
      } else {
        const preferSrv = srvPl.online || srvPl.updatedAt > prev.updatedAt;
        map.set(srvPl.key, {
          ...(preferSrv ? prev : srvPl),
          ...(preferSrv ? srvPl : prev),
          gold: srvPl.online ? (srvPl.gold || prev.gold) : Math.max(prev.gold, srvPl.gold),
          st: srvPl.online ? (srvPl.st || prev.st) : Math.max(prev.st, srvPl.st),
          pvpKills: Math.max(prev.pvpKills || 0, srvPl.pvpKills || 0),
          statPts: Math.max(prev.statPts || 0, srvPl.statPts || 0),
          online: srvPl.online,
          banned: srvPl.banned || isBannedMatch(srvPl.uid, srvPl.username),
        });
      }
    }
    const list = Array.from(map.values());
    list.sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
    return list;
  }, [firestorePlayers, overview?.players, bans]);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMergedPlayers.filter((p) => {
      if (statusFilter === 'online' && !p.online) return false;
      if (statusFilter === 'offline' && p.online) return false;
      if (!q) return true;
      return p.username.toLowerCase().includes(q) || p.uid.toLowerCase().includes(q);
    });
  }, [allMergedPlayers, searchQuery, statusFilter]);

  const onlineTotalCount = useMemo(
    () => allMergedPlayers.filter((p) => p.online).length,
    [allMergedPlayers]
  );
  const offlineTotalCount = Math.max(0, allMergedPlayers.length - onlineTotalCount);

  // ==================== LOCKED / PASSCODE GATE VIEW ====================
  if (!token) {
    return (
      <div className="max-w-md mx-auto rounded-xl border border-rose-500/35 bg-[#0c111d] p-6 shadow-2xl space-y-5 animate-panel-in">
        <div className="text-center space-y-1.5">
          <div className="inline-flex w-12 h-12 rounded-xl border border-rose-500/40 bg-rose-950/35 items-center justify-center text-2xl mx-auto">
            🔐
          </div>
          <div className="text-[11px] font-semibold uppercase tracking-widest text-rose-400">
            Protected Server Administration
          </div>
          <h2 className="font-display text-2xl font-bold text-white">ระบบจัดการเซิร์ฟเวอร์</h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            {statusLoading
              ? 'กำลังตรวจสอบสถานะความปลอดภัย...'
              : needsSetup
              ? 'ตั้งค่ารหัสผ่านผู้ดูแลระบบครั้งแรก (เข้ารหัส scrypt + ป้องกัน Brute-Force)'
              : 'กรุณากรอกรหัสผ่านผู้ดูแลระบบเพื่อเข้าสู่หน้าควบคุมเซิร์ฟเวอร์'}
          </p>
        </div>

        <form onSubmit={handleAuthSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              {needsSetup ? 'กำหนดรหัสผ่านผู้ดูแล (ขั้นต่ำ 6 ตัว)' : 'รหัสผ่านผู้ดูแลระบบ'}
            </label>
            <input
              type="password"
              autoComplete="off"
              value={passInput}
              disabled={statusLoading || authBusy || lockedSec > 0}
              onChange={(e) => setPassInput(e.target.value)}
              placeholder="กรอกรหัสผ่านผู้ดูแล..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#080c16] border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-rose-400 transition"
            />
          </div>

          {needsSetup && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                ยืนยันรหัสผ่านอีกครั้ง
              </label>
              <input
                type="password"
                autoComplete="off"
                value={passConfirmInput}
                disabled={statusLoading || authBusy}
                onChange={(e) => setPassConfirmInput(e.target.value)}
                placeholder="ยืนยันรหัสผ่าน..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#080c16] border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-rose-400 transition"
              />
            </div>
          )}

          {lockedSec > 0 && (
            <div className="text-xs font-mono-num text-amber-200 bg-amber-950/60 border border-amber-500/40 rounded-lg px-3 py-2">
              ⛔ ถูกล็อกชั่วคราวเนื่องจากใส่รหัสผิดเกินกำหนด (รออีก {lockedSec} วินาที)
            </div>
          )}

          {authError && (
            <div className="text-xs text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-lg px-3 py-2">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={statusLoading || authBusy || lockedSec > 0}
            className="w-full py-3 rounded-lg bg-gradient-to-r from-rose-500 to-orange-500 text-slate-950 font-display font-bold text-sm hover:brightness-110 disabled:opacity-45 active:scale-95 transition cursor-pointer"
          >
            {authBusy
              ? 'กำลังยืนยันสิทธิ์...'
              : needsSetup
              ? '🔓 ตั้งรหัสและเปิดระบบจัดการเซิร์ฟ'
              : '🔓 ปลดล็อกระบบจัดการเซิร์ฟ'}
          </button>
        </form>

        <div className="rounded-lg border border-slate-800 bg-[#080c16] px-3 py-2.5 text-[11px] text-slate-400 space-y-1">
          <div className="font-semibold text-slate-300">🛡️ มาตรการป้องกันการเจาะระบบ</div>
          <div>• โทเคน HMAC-SHA256 เก็บเฉพาะในหน่วยความจำชั่วคราว</div>
          <div>• บล็อก IP อัตโนมัติ 15 นาที หากกรอกรหัสผิดครบ 5 ครั้ง</div>
        </div>
      </div>
    );
  }

  // ==================== AUTHENTICATED ADMIN CONSOLE ====================
  const auditLogs = overview?.auditLogs || [];
  const spawnableMaps = MAPS.map((m, idx) => ({ ...m, idx })).filter((m) => !m.isTown);

  const selectPlayerForActions = (pl: AdminPlayerSnapshot) => {
    setEditTargetName(pl.username);
    setEditTargetUid(pl.uid);
    setEditTargetSlot(pl.slotIndex);
    setBanName(pl.username);
    setBanUid(pl.uid);
    if (!txFromName) setTxFromName(pl.username);
    else if (!txToName && txFromName !== pl.username) setTxToName(pl.username);
    showNotice('ok', `เลือกผู้เล่น "${pl.username}" (${pl.online ? 'ออนไลน์' : 'ออฟไลน์'}) เข้าสู่แบบฟอร์มควบคุมแล้ว`);
  };

  const handleBanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banName.trim() && !banUid.trim()) {
      showNotice('err', 'กรุณาระบุชื่อผู้เล่นหรือ UID ที่ต้องการแบน');
      return;
    }
    setBusyAction('ban');
    try {
      const matched = allMergedPlayers.find(
        (p) => p.username.toLowerCase() === banName.trim().toLowerCase()
      );
      const res = await adminBanPlayerApi(token, {
        username: banName.trim() || undefined,
        uid: banUid.trim() || matched?.uid || undefined,
        reason: banReason.trim() || 'ฝ่าฝืนกฎเซิร์ฟเวอร์',
      });
      showNotice('ok', `🚫 แบน "${res.ban.username || res.ban.uid}" สำเร็จ (เตะออนไลน์ ${res.kicked} จุด)`);
      setBanName('');
      setBanUid('');
      await loadOverview(token, searchQuery);
    } catch (err: unknown) {
      showNotice('err', err instanceof Error ? err.message : 'แบนผู้เล่นไม่สำเร็จ');
    } finally {
      setBusyAction('');
    }
  };

  const handleUnban = async (key: string, label: string) => {
    setBusyAction(`unban:${key}`);
    try {
      await adminUnbanPlayerApi(token, key);
      showNotice('ok', `✅ ปลดแบน "${label}" แล้ว`);
      await loadOverview(token, searchQuery);
    } catch (err: unknown) {
      showNotice('err', err instanceof Error ? err.message : 'ปลดแบนไม่สำเร็จ');
    } finally {
      setBusyAction('');
    }
  };

  const handleEditPlayerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetNameClean = editTargetName.trim();
    if (!targetNameClean) {
      showNotice('err', 'กรุณาใส่ชื่อผู้เล่นที่ต้องการปรับแต่ง');
      return;
    }
    const matched =
      (editTargetUid &&
        allMergedPlayers.find(
          (p) => p.uid === editTargetUid && (editTargetSlot === undefined || p.slotIndex === editTargetSlot)
        )) ||
      allMergedPlayers.find((p) => p.username.toLowerCase() === targetNameClean.toLowerCase());

    const payload: Parameters<typeof adminEditPlayerApi>[1] = {
      username: targetNameClean,
      targetUid: matched?.uid || (editTargetUid || undefined),
      slotIndex: matched?.slotIndex ?? editTargetSlot,
    };
    if (goldDelta !== '') payload.goldDelta = Number(goldDelta);
    if (goldSet !== '') payload.goldSet = Number(goldSet);
    if (stDelta !== '') payload.stDelta = Number(stDelta);
    if (stSet !== '') payload.stSet = Number(stSet);
    if (lvSet !== '') payload.lvSet = Number(lvSet);
    if (petLvSet !== '') payload.petLvSet = Math.max(1, Math.min(PET_MAX_LEVEL, Number(petLvSet)));
    if (statPtsDelta !== '') payload.statPtsDelta = Number(statPtsDelta);
    if (statPtsSet !== '') payload.statPtsSet = Number(statPtsSet);
    if (pvpKillsSet !== '') payload.pvpKillsSet = Number(pvpKillsSet);
    if (gearAllSet !== '') payload.gearAllSet = Number(gearAllSet);
    if (gearPartLevel !== '') {
      payload.gearPartKey = gearPartKey;
      payload.gearPartLevel = Number(gearPartLevel);
    }
    if (fashionId) payload.fashionId = fashionId;

    const hasAnyField =
      payload.goldDelta !== undefined ||
      payload.goldSet !== undefined ||
      payload.stDelta !== undefined ||
      payload.stSet !== undefined ||
      payload.lvSet !== undefined ||
      payload.petLvSet !== undefined ||
      payload.statPtsDelta !== undefined ||
      payload.statPtsSet !== undefined ||
      payload.pvpKillsSet !== undefined ||
      payload.gearAllSet !== undefined ||
      payload.gearPartLevel !== undefined ||
      Boolean(payload.fashionId);

    if (!hasAnyField) {
      showNotice('err', 'กรุณากรอกค่าที่ต้องการปรับอย่างน้อย 1 รายการ');
      return;
    }

    setBusyAction('editPlayer');
    try {
      const res = await adminEditPlayerApi(token, payload);
      const patchedFs = await adminPatchFirestoreCharacter(
        res.target.uid,
        res.target.slotIndex,
        res.patch,
        matched?.serverId || res.target.serverId
      );
      if (patchedFs) {
        syncLeaderboardEntry(res.target.uid, patchedFs, matched?.serverId || res.target.serverId, true);
      }
      showNotice(
        'ok',
        `🎁 ปรับปรุงตัวละคร "${res.target.username}" สำเร็จ (${
          res.deliveredLive ? 'ส่งผลในเกมทันที!' : 'บันทึกเข้าฐานข้อมูลถาวรเรียบร้อย'
        })`
      );
      setGoldDelta('');
      setGoldSet('');
      setStDelta('');
      setStSet('');
      setLvSet('');
      setPetLvSet('');
      setStatPtsDelta('');
      setStatPtsSet('');
      setPvpKillsSet('');
      setGearAllSet('');
      setGearPartLevel('');
      setFashionId('');
      onRuntimeRefresh?.();
      await loadOverview(token, searchQuery);
    } catch (err: unknown) {
      showNotice('err', err instanceof Error ? err.message : 'ปรับแต่งตัวละครไม่สำเร็จ');
    } finally {
      setBusyAction('');
    }
  };

  const handleResetServerConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = resetPasscodeInput.trim();
    if (!code) {
      showNotice('err', 'กรุณากรอกรหัสผ่านผู้ดูแลระบบเพื่อยืนยันการรีเซ็ตเซิร์ฟเวอร์');
      return;
    }
    setBusyAction('resetServer');
    try {
      const res = await adminResetServerApi(token, code);
      const [fsRes] = await Promise.allSettled([
        adminResetAllFirestorePlayerData(),
      ]);
      const deletedFs = fsRes.status === 'fulfilled' ? fsRes.value.deletedDocs : 0;
      setResetModalOpen(false);
      setResetPasscodeInput('');
      setFirestorePlayers([]);
      onRuntimeRefresh?.();
      await loadOverview(token, searchQuery);
      showNotice(
        'ok',
        `🔄 รีเซ็ตเซิร์ฟเวอร์ทั้งหมดเรียบร้อย! (ล้างตัวละคร & อันดับ SQL/Firebase รวม ${deletedFs} เอกสาร · Epoch ${res.resetEpoch})`
      );
    } catch (err: unknown) {
      showNotice('err', err instanceof Error ? err.message : 'รีเซ็ตเซิร์ฟเวอร์ไม่สำเร็จ');
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveMultiplier = async (srvId: ServerId) => {
    const draft = multDraft[srvId];
    const startsAt =
      draft.mode === 'window' && draft.startsAtLocal
        ? new Date(draft.startsAtLocal).getTime()
        : null;
    const endsAt =
      draft.mode === 'window' && draft.endsAtLocal
        ? new Date(draft.endsAtLocal).getTime()
        : null;

    if (draft.mode === 'window') {
      if (startsAt !== null && !Number.isFinite(startsAt)) {
        showNotice('err', 'รูปแบบวันเวลาเริ่มต้นไม่ถูกต้อง');
        return;
      }
      if (endsAt !== null && !Number.isFinite(endsAt)) {
        showNotice('err', 'รูปแบบวันเวลาสิ้นสุดไม่ถูกต้อง');
        return;
      }
    }

    setBusyAction(`mult:${srvId}`);
    try {
      await adminSetMultipliersApi(token, {
        serverId: srvId,
        expMult: Number(draft.expMult) || 1,
        goldMult: Number(draft.goldMult) || 1,
        diamondMult: Number(draft.diamondMult) || 1,
        petExpMult: Number(draft.petExpMult) || 1,
        mode: draft.mode,
        durationMinutes: draft.mode === 'duration' ? Math.max(1, Number(draft.durationMinutes) || 60) : undefined,
        startsAt,
        endsAt,
      });
      const modeDesc =
        draft.mode === 'permanent'
          ? 'ถาวร'
          : draft.mode === 'duration'
          ? `ชั่วคราว ${Math.max(1, Number(draft.durationMinutes) || 60)} นาที`
          : 'ตามกำหนดเวลา';
      showNotice(
        'ok',
        `⚡ อัปเดตอัตราคูณ ${srvId} (${modeDesc}) เป็น EXP ×${draft.expMult} · เงิน ×${draft.goldMult} · เพชร ×${draft.diamondMult} · สัตว์เลี้ยง EXP ×${draft.petExpMult} เรียบร้อย`
      );
      onRuntimeRefresh?.();
      await loadOverview(token, searchQuery);
    } catch (err: unknown) {
      showNotice('err', err instanceof Error ? err.message : 'ปรับอัตราคูณไม่สำเร็จ');
    } finally {
      setBusyAction('');
    }
  };

  const handleSavePetExpRate = async (srvId: ServerId, overrideRate?: number) => {
    const draft = multDraft[srvId];
    const activeCfg = overview?.runtime.multipliers[srvId];
    const nextPetExp = Math.max(0.1, Math.min(100, Number(overrideRate ?? draft.petExpMult) || 1));
    setBusyAction(`petmult:${srvId}`);
    try {
      await adminSetMultipliersApi(token, {
        serverId: srvId,
        expMult: activeCfg?.expMult ?? (Number(draft.expMult) || 1),
        goldMult: activeCfg?.goldMult ?? (Number(draft.goldMult) || 1),
        diamondMult: activeCfg?.diamondMult ?? (Number(draft.diamondMult) || 1),
        petExpMult: nextPetExp,
        mode: 'permanent',
      });
      showNotice('ok', `🐉 อัปเดตอัตรา Pet EXP ของ ${srvId} เป็น ×${nextPetExp} (ได้ ${nextPetExp} EXP ต่อมอน 1 ตัว) เรียบร้อย`);
      onRuntimeRefresh?.();
      await loadOverview(token, searchQuery);
    } catch (err: unknown) {
      showNotice('err', err instanceof Error ? err.message : 'ปรับอัตรา Pet EXP ไม่สำเร็จ');
    } finally {
      setBusyAction('');
    }
  };

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announceMsg.trim()) {
      showNotice('err', 'กรุณาพิมพ์ข้อความประกาศ');
      return;
    }
    setBusyAction('announce');
    try {
      const ann = await adminAnnounceApi(token, announceMsg.trim());
      showNotice('ok', `📢 ส่งประกาศกลางจอเกมสำเร็จ: "${ann.message}" (แสดงผล 5 วินาที)`);
      setAnnounceMsg('');
      await loadOverview(token, searchQuery);
    } catch (err: unknown) {
      showNotice('err', err instanceof Error ? err.message : 'ส่งประกาศไม่สำเร็จ');
    } finally {
      setBusyAction('');
    }
  };

  const handleSpawnBoss = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('spawnBoss');
    try {
      const res = await adminSpawnBossApi(token, {
        serverId: bossServerId,
        mapIdx: bossMapIdx,
        exp: bossExp !== '' ? Number(bossExp) : undefined,
        gold: bossGold !== '' ? Number(bossGold) : undefined,
        st: bossSt !== '' ? Number(bossSt) : undefined,
        pot: bossPot !== '' ? Number(bossPot) : undefined,
      });
      showNotice(
        'ok',
        `👑 ปล่อยบอส "${res.order.bossName}" บน ${res.order.serverId} (แผนที่ ${
          MAPS[res.order.mapIdx]?.n || res.order.mapIdx
        }) เรียบร้อย!`
      );
      await loadOverview(token, searchQuery);
    } catch (err: unknown) {
      showNotice('err', err instanceof Error ? err.message : 'เรียกบอสไม่สำเร็จ');
    } finally {
      setBusyAction('');
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const gAmt = Math.max(0, Math.floor(Number(txGold) || 0));
    const sAmt = Math.max(0, Math.floor(Number(txSt) || 0));
    if (!txFromName.trim() || !txToName.trim()) {
      showNotice('err', 'กรุณากรอกชื่อผู้ส่งและผู้รับให้ครบถ้วน');
      return;
    }
    if (gAmt <= 0 && sAmt <= 0) {
      showNotice('err', 'กรุณาระบุจำนวนเงินหรือเพชรที่ต้องการโยกย้าย');
      return;
    }
    setBusyAction('transfer');
    try {
      const res = await adminTransferCurrencyApi(token, {
        fromName: txFromName.trim(),
        toName: txToName.trim(),
        goldAmount: gAmt,
        stAmount: sAmt,
      });
      const srcPl = allMergedPlayers.find((p) => p.username.toLowerCase() === res.from.toLowerCase());
      const dstPl = allMergedPlayers.find((p) => p.username.toLowerCase() === res.to.toLowerCase());
      if (srcPl) {
        const patchedSrc = await adminPatchFirestoreCharacter(
          srcPl.uid,
          srcPl.slotIndex,
          {
            id: `tx_src_${Date.now()}`,
            goldDelta: gAmt > 0 ? -gAmt : undefined,
            stDelta: sAmt > 0 ? -sAmt : undefined,
            createdAt: Date.now(),
          },
          srcPl.serverId
        );
        if (patchedSrc) syncLeaderboardEntry(srcPl.uid, patchedSrc, srcPl.serverId, true);
      }
      if (dstPl) {
        const patchedDst = await adminPatchFirestoreCharacter(
          dstPl.uid,
          dstPl.slotIndex,
          {
            id: `tx_dst_${Date.now()}`,
            goldDelta: gAmt > 0 ? gAmt : undefined,
            stDelta: sAmt > 0 ? sAmt : undefined,
            createdAt: Date.now(),
          },
          dstPl.serverId
        );
        if (patchedDst) syncLeaderboardEntry(dstPl.uid, patchedDst, dstPl.serverId, true);
      }
      showNotice(
        'ok',
        `💱 โยกย้ายจาก "${res.from}" → "${res.to}" สำเร็จ (💰${res.goldAmount.toLocaleString()} G, 💎${res.stAmount.toLocaleString()})`
      );
      setTxGold('');
      setTxSt('');
      onRuntimeRefresh?.();
      await loadOverview(token, searchQuery);
    } catch (err: unknown) {
      showNotice('err', err instanceof Error ? err.message : 'โยกย้ายทรัพย์สินไม่สำเร็จ');
    } finally {
      setBusyAction('');
    }
  };

  return (
    <div className="space-y-5 animate-panel-in">
      {/* Top Status & Controls Header */}
      <div className="rounded-xl border border-rose-500/40 bg-[#0c111d] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl border border-rose-500/50 bg-rose-950/35 flex items-center justify-center text-2xl shrink-0">
            🛡️
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-widest text-rose-400">
              Admin Command Console · HMAC Verified
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              ระบบจัดการเซิร์ฟเวอร์ (Game Master)
            </h2>
            <div className="text-xs text-slate-400 font-mono-num">
              ผู้เล่นออนไลน์ <strong className="text-emerald-300">{overview?.onlineCount ?? 0}</strong> ·
              บัญชีถูกแบน <strong className="text-rose-300">{bans.length}</strong> · หมดอายุ{' '}
              {expiresAt ? new Date(expiresAt).toLocaleTimeString('th-TH') : '--:--'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setResetPasscodeInput('');
              setResetModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-lg border border-red-500/70 bg-red-950/70 text-xs font-bold text-red-200 hover:bg-red-900/80 transition cursor-pointer"
          >
            ⚠️ รีเซ็ตเซิร์ฟเวอร์ (Reset Server)
          </button>
          <button
            type="button"
            onClick={() => loadOverview(token, searchQuery)}
            className="px-3.5 py-2 rounded-lg border border-slate-700 bg-[#080c16] text-xs font-bold text-slate-200 hover:border-cyan-400 transition cursor-pointer"
          >
            🔄 รีเฟรชข้อมูล
          </button>
          <button
            type="button"
            onClick={handleLockPanel}
            className="px-3.5 py-2 rounded-lg border border-rose-500/45 bg-rose-950/50 text-xs font-bold text-rose-200 hover:bg-rose-900/60 transition cursor-pointer"
          >
            🔒 ล็อกระบบ
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
            notice.kind === 'ok'
              ? 'border-emerald-500/45 bg-emerald-950/45 text-emerald-200'
              : 'border-rose-500/45 bg-rose-950/50 text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs px-2 py-0.5 rounded bg-black/30 hover:bg-black/50 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Sub-Navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'players', label: '1–2. แบน & แก้ไขผู้เล่น / ไอเทม / แฟชั่น' },
            { id: 'world', label: '3–5. อัตราคูณเซิร์ฟ / ประกาศ 5 วิ / เสกบอส' },
            { id: 'pet', label: '🐉 6. สัตว์เลี้ยง (Pet EXP)' },
            { id: 'transfer', label: '7. โยกย้ายเงิน & เพชร + บันทึกคำสั่ง' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-bold transition cursor-pointer ${
              section === tab.id
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-800 bg-[#0c111d] text-slate-300 hover:border-slate-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ==================== TAB 1: PLAYERS, BAN & EDIT ==================== */}
      {section === 'players' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Player Lookup + Ban Management */}
          <div className="lg:col-span-5 space-y-5">
            {/* Quick Player Directory Search */}
            <div className="rounded-xl border border-slate-800 bg-[#0c111d] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-white">
                  🔎 รายชื่อผู้เล่นทั้งหมด (ออนไลน์ + ออฟไลน์)
                </h3>
                <span className="text-[11px] font-mono-num text-slate-400">
                  พบ {filteredPlayers.length} / {allMergedPlayers.length} ตัว
                </span>
              </div>
              <div className="flex gap-1.5 text-[11px] font-bold">
                {(
                  [
                    { id: 'all', label: `ทั้งหมด (${allMergedPlayers.length})` },
                    { id: 'online', label: `ออนไลน์ (${onlineTotalCount})` },
                    { id: 'offline', label: `ออฟไลน์ (${offlineTotalCount})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`flex-1 py-1.5 rounded-lg border transition cursor-pointer ${
                      statusFilter === f.id
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-[#080c16] text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="พิมพ์ชื่อตัวละคร หรือ UID..."
                  className="flex-1 px-3 py-2 rounded-lg bg-[#080c16] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={() => loadOverview(token, searchQuery)}
                  className="px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400 cursor-pointer shrink-0"
                >
                  ค้นหา
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                {filteredPlayers.length === 0 ? (
                  <div className="text-xs text-slate-400 py-4 text-center">
                    ไม่พบผู้เล่นที่ค้นหา (พิมพ์ชื่อตรงๆ ในช่องด้านขวาได้เลย)
                  </div>
                ) : (
                  filteredPlayers.map((pl) => (
                    <button
                      key={`${pl.uid}_${pl.slotIndex}_${pl.username}`}
                      type="button"
                      onClick={() => selectPlayerForActions(pl)}
                      className="w-full text-left rounded-lg border border-slate-800 bg-[#080c16] hover:border-amber-400/60 px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-100 truncate flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              pl.online ? 'bg-emerald-400' : 'bg-slate-600'
                            }`}
                          />
                          <span className="truncate">{pl.username}</span>
                          <span className="text-[9px] font-normal text-slate-500">
                            {pl.online ? 'ออนไลน์' : 'ออฟไลน์'}
                          </span>
                          {pl.banned && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-950 border border-rose-500/40 text-[9px] text-rose-300">
                              BANNED
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono-num text-slate-400 truncate">
                          Lv.{pl.lv} · 💰{pl.gold.toLocaleString()} · 💎{pl.st.toLocaleString()} · 🏆{pl.pvpKills || 0}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono-num text-cyan-300 shrink-0">
                        {pl.serverId}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* 1. Ban / Unban Card */}
            <div className="rounded-xl border border-rose-500/35 bg-[#0c111d] p-4 space-y-3.5">
              <h3 className="font-display text-base font-bold text-rose-300">
                🚫 1. แบนผู้เล่น / ปลดแบน
              </h3>
              <form onSubmit={handleBanSubmit} className="space-y-2.5">
                <input
                  type="text"
                  value={banName}
                  onChange={(e) => setBanName(e.target.value)}
                  placeholder="ชื่อตัวละครที่ต้องการแบน"
                  className="w-full px-3 py-2 rounded-lg bg-[#080c16] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-rose-400"
                />
                <input
                  type="text"
                  value={banUid}
                  onChange={(e) => setBanUid(e.target.value)}
                  placeholder="หรือระบุ UID (ถ้ามี)"
                  className="w-full px-3 py-2 rounded-lg bg-[#080c16] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-rose-400"
                />
                <input
                  type="text"
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  placeholder="เหตุผลการแบน"
                  className="w-full px-3 py-2 rounded-lg bg-[#080c16] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-rose-400"
                />
                <button
                  type="submit"
                  disabled={busyAction === 'ban'}
                  className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs disabled:opacity-45 cursor-pointer transition"
                >
                  {busyAction === 'ban' ? 'กำลังดำเนินการ...' : '🔨 ยืนยันแบนและเตะออกจากเกม'}
                </button>
              </form>

              <div className="border-t border-slate-800 pt-3 space-y-2">
                <div className="text-xs font-semibold text-slate-300">
                  รายชื่อผู้ถูกแบน ({bans.length})
                </div>
                {bans.length === 0 ? (
                  <div className="text-[11px] text-slate-500">ยังไม่มีบัญชีที่ถูกแบน</div>
                ) : (
                  <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                    {bans.map((b) => (
                      <div
                        key={b.key}
                        className="rounded-lg border border-slate-800 bg-[#080c16] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-rose-200 truncate">
                            {b.username || b.uid || b.key}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{b.reason}</div>
                        </div>
                        <button
                          type="button"
                          disabled={busyAction === `unban:${b.key}`}
                          onClick={() => handleUnban(b.key, b.username || b.uid || b.key)}
                          className="px-2.5 py-1 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                        >
                          ปลดแบน
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: 2. Give Currencies / Gear / Level / Stats / Fashion */}
          <div className="lg:col-span-7">
            <form
              onSubmit={handleEditPlayerSubmit}
              className="rounded-xl border border-amber-500/35 bg-[#0c111d] p-5 space-y-4"
            >
              <div>
                <h3 className="font-display text-lg font-bold text-amber-300">
                  🎁 2. เสกเพชร, เงิน, ระดับไอเทม, เลเวล, แต้มสเตตัส & ชุดแฟชั่น
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  กรอกชื่อตัวละครและใส่เฉพาะช่องที่ต้องการปรับ (ช่องที่ไม่กรอกจะคงค่าเดิมไว้)
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  ชื่อตัวละครเป้าหมาย *
                </label>
                <input
                  type="text"
                  value={editTargetName}
                  onChange={(e) => {
                    setEditTargetName(e.target.value);
                    setEditTargetUid('');
                    setEditTargetSlot(undefined);
                  }}
                  placeholder="พิมพ์ชื่อผู้เล่น หรือคลิกจากรายการซ้าย"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080c16] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-800 bg-[#080c16] p-3 space-y-2">
                  <div className="font-bold text-amber-300">💰 เงิน Gold</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={goldDelta}
                      onChange={(e) => setGoldDelta(e.target.value)}
                      placeholder="+ เพิ่ม/ลด เช่น 50000"
                      className="px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                    />
                    <input
                      type="number"
                      min={0}
                      value={goldSet}
                      onChange={(e) => setGoldSet(e.target.value)}
                      placeholder="ตั้งค่าตรง (Set)"
                      className="px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#080c16] p-3 space-y-2">
                  <div className="font-bold text-cyan-300">💎 เพชร (Diamonds)</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={stDelta}
                      onChange={(e) => setStDelta(e.target.value)}
                      placeholder="+ เพิ่ม/ลด เช่น 500"
                      className="px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                    />
                    <input
                      type="number"
                      min={0}
                      value={stSet}
                      onChange={(e) => setStSet(e.target.value)}
                      placeholder="ตั้งค่าตรง (Set)"
                      className="px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#080c16] p-3 space-y-2">
                  <div className="font-bold text-emerald-300">⭐ เลเวล (1–{MAX_LEVEL})</div>
                  <input
                    type="number"
                    min={1}
                    max={MAX_LEVEL}
                    value={lvSet}
                    onChange={(e) => setLvSet(e.target.value)}
                    placeholder={`กำหนดเลเวลใหม่ (1-${MAX_LEVEL})`}
                    className="w-full px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                  />
                  <div className="text-[10px] text-emerald-300/80">
                    * เมื่อเพิ่มเลเวล ระบบมอบ +{SP_PER_LEVEL} SP และ +{STAT_PTS_PER_LEVEL} StatPts/Lv อัตโนมัติ
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#080c16] p-3 space-y-2">
                  <div className="font-bold text-purple-300">📊 แต้มสเตตัส (สูงสุด {MAX_STAT_PTS.toLocaleString()})</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={statPtsDelta}
                      onChange={(e) => setStatPtsDelta(e.target.value)}
                      placeholder="+ เพิ่ม/ลดแต้ม"
                      className="px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                    />
                    <input
                      type="number"
                      min={0}
                      max={MAX_STAT_PTS}
                      value={statPtsSet}
                      onChange={(e) => setStatPtsSet(e.target.value)}
                      placeholder="ตั้งค่าตรง (Set)"
                      className="px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#080c16] p-3 space-y-2">
                  <div className="font-bold text-rose-300">🏆 คะแนนสังหาร PvP (Kill Score)</div>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    value={pvpKillsSet}
                    onChange={(e) => setPvpKillsSet(e.target.value)}
                    placeholder="กำหนดคะแนนสังหาร PvP ตรง (เว้นว่างหากไม่แก้ไข)"
                    className="w-full px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                  />
                </div>

                <div className="rounded-lg border border-purple-500/35 bg-[#080c16] p-3 space-y-2">
                  <div className="font-bold text-purple-300">🐉 เลเวลสัตว์เลี้ยงมังกร (1–{PET_MAX_LEVEL})</div>
                  <input
                    type="number"
                    min={1}
                    max={PET_MAX_LEVEL}
                    value={petLvSet}
                    onChange={(e) => setPetLvSet(e.target.value)}
                    placeholder={`กำหนดเลเวลสัตว์เลี้ยง (1-${PET_MAX_LEVEL})`}
                    className="w-full px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                  />
                  <div className="text-[10px] text-purple-300/80">
                    * 1 เลเวล = +1 ช่องออฟชั่น (สูงสุด 5 ช่อง) · คลาส 2 ที่ Lv.10 / คลาส 3 ที่ Lv.30
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#080c16] p-3 space-y-2 sm:col-span-2">
                  <div className="font-bold text-orange-300">
                    🔨 ระดับไอเทมอุปกรณ์ (+0 ถึง +{MAX_ENHANCE})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="number"
                      min={0}
                      max={MAX_ENHANCE}
                      value={gearAllSet}
                      onChange={(e) => setGearAllSet(e.target.value)}
                      placeholder={`ตั้งทุกชิ้นพร้อมกัน (0-${MAX_ENHANCE})`}
                      className="px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                    />
                    <select
                      value={gearPartKey}
                      onChange={(e) => setGearPartKey(e.target.value)}
                      className="px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100"
                    >
                      {GEAR_PARTS.map((p) => (
                        <option key={p.key} value={p.key}>
                          เฉพาะชิ้น: {p.icon} {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={MAX_ENHANCE}
                      value={gearPartLevel}
                      onChange={(e) => setGearPartLevel(e.target.value)}
                      placeholder={`ระดับชิ้นที่เลือก (0-${MAX_ENHANCE})`}
                      className="px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#080c16] p-3 space-y-2 sm:col-span-2">
                  <div className="font-bold text-pink-300">👘 มอบ & สวมใส่ชุดแฟชั่น (T1–T15)</div>
                  <select
                    value={fashionId}
                    onChange={(e) => setFashionId(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 text-xs"
                  >
                    <option value="">-- ไม่เปลี่ยนชุดแฟชั่น --</option>
                    {FASHIONS.map((f, idx) => (
                      <option key={f.id} value={f.id}>
                        T{idx + 1} · {f.name} (STR+{f.bonus.str} / AGI+{f.bonus.agi} / INT+{f.bonus.acc})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={busyAction === 'editPlayer'}
                className="w-full py-3 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-sm hover:brightness-110 disabled:opacity-45 cursor-pointer transition"
              >
                {busyAction === 'editPlayer'
                  ? 'กำลังบันทึกและส่งคำสั่งเข้าตัวเกม...'
                  : '✨ บันทึกและส่งมอบให้ผู้เล่นทันที'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: MULTIPLIERS, ANNOUNCEMENT & BOSS ==================== */}
      {section === 'world' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 3. Server Multipliers */}
          <div className="rounded-xl border border-emerald-500/35 bg-[#0c111d] p-5 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-emerald-300">
                ⚡ 3. ปรับอัตราการคูณเซิร์ฟเวอร์แบบเรียลไทม์
              </h3>
              <p className="text-xs text-slate-400">
                กำหนดตัวคูณ EXP, เงิน (Gold) และเพชร (Diamonds) แยกตามเซิร์ฟเวอร์ (0.1x – 100x)
              </p>
            </div>

            {(['SL-1', 'SL-2'] as ServerId[]).map((srvId) => {
              const draft = multDraft[srvId];
              const activeCfg = overview?.runtime.multipliers[srvId];
              const isScheduledFuture =
                activeCfg?.mode === 'window' &&
                typeof activeCfg.startsAt === 'number' &&
                activeCfg.startsAt > nowMs;
              const isTimedActive =
                (activeCfg?.mode === 'duration' || activeCfg?.mode === 'window') &&
                !isScheduledFuture &&
                typeof activeCfg?.endsAt === 'number' &&
                activeCfg.endsAt > nowMs;

              return (
                <div
                  key={srvId}
                  className="rounded-lg border border-slate-800 bg-[#080c16] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <span
                        className={`font-display font-bold text-sm ${
                          srvId === 'SL-2' ? 'text-rose-300' : 'text-emerald-300'
                        }`}
                      >
                        {srvId} · {srvId === 'SL-2' ? 'PvP Hardcore' : 'Safe Zone'}
                      </span>
                      <div className="text-[10px] font-mono-num text-slate-400 mt-0.5">
                        ใช้งานอยู่: EXP ×{activeCfg?.expMult ?? draft.expMult} · เงิน ×
                        {activeCfg?.goldMult ?? draft.goldMult} · เพชร ×
                        {activeCfg?.diamondMult ?? draft.diamondMult} · Pet EXP ×
                        {activeCfg?.petExpMult ?? draft.petExpMult}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction === `mult:${srvId}`}
                      onClick={() => handleSaveMultiplier(srvId)}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      {busyAction === `mult:${srvId}` ? 'กำลังบันทึก...' : 'อัปเดตทันที'}
                    </button>
                  </div>

                  {isTimedActive && activeCfg?.endsAt && (
                    <div className="text-[11px] font-mono-num text-emerald-200 bg-emerald-950/50 border border-emerald-500/35 rounded px-2.5 py-1.5">
                      ⏱️ กำลังเปิดคูณตามเวลา · เหลือ {formatRemainingTime(activeCfg.endsAt - nowMs)} (หมดเวลาจะกลับเป็น ×
                      {activeCfg.baseExpMult ?? activeCfg.expMult})
                    </div>
                  )}
                  {isScheduledFuture && activeCfg?.startsAt && (
                    <div className="text-[11px] font-mono-num text-amber-200 bg-amber-950/50 border border-amber-500/35 rounded px-2.5 py-1.5">
                      🗓️ รอเริ่มกิจกรรมใน {formatRemainingTime(activeCfg.startsAt - nowMs)} (EXP ×
                      {activeCfg.scheduledExpMult ?? draft.expMult})
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">EXP ×</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        max="100"
                        value={draft.expMult}
                        onChange={(e) =>
                          setMultDraft((prev) => ({
                            ...prev,
                            [srvId]: { ...prev[srvId], expMult: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">เงิน Gold ×</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        max="100"
                        value={draft.goldMult}
                        onChange={(e) =>
                          setMultDraft((prev) => ({
                            ...prev,
                            [srvId]: { ...prev[srvId], goldMult: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">เพชร ×</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        max="100"
                        value={draft.diamondMult}
                        onChange={(e) =>
                          setMultDraft((prev) => ({
                            ...prev,
                            [srvId]: { ...prev[srvId], diamondMult: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-purple-300 mb-1">🐉 Pet EXP ×</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        max="100"
                        value={draft.petExpMult}
                        onChange={(e) =>
                          setMultDraft((prev) => ({
                            ...prev,
                            [srvId]: { ...prev[srvId], petExpMult: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded bg-[#0c111d] border border-purple-500/45 text-purple-100 font-mono-num"
                      />
                    </div>
                  </div>

                  {/* Schedule Mode */}
                  <div className="border-t border-slate-800/80 pt-2.5 space-y-2 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'permanent', label: '♾️ ถาวร' },
                          { id: 'duration', label: '⏱️ นับถอยหลัง' },
                          { id: 'window', label: '🗓️ ช่วงวัน-เวลา' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setMultDraft((prev) => ({
                              ...prev,
                              [srvId]: { ...prev[srvId], mode: opt.id },
                            }))
                          }
                          className={`px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer transition ${
                            draft.mode === opt.id
                              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                              : 'border-slate-800 bg-[#0c111d] text-slate-400 hover:border-slate-600'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {draft.mode === 'duration' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-slate-300">ระยะเวลา (นาที):</span>
                        <input
                          type="number"
                          min={1}
                          max={43200}
                          value={draft.durationMinutes}
                          onChange={(e) =>
                            setMultDraft((prev) => ({
                              ...prev,
                              [srvId]: { ...prev[srvId], durationMinutes: e.target.value },
                            }))
                          }
                          className="w-24 px-2.5 py-1.5 rounded bg-[#0c111d] border border-slate-700 text-slate-100 font-mono-num"
                        />
                        {[30, 60, 180, 1440].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              setMultDraft((prev) => ({
                                ...prev,
                                [srvId]: { ...prev[srvId], durationMinutes: String(m) },
                              }))
                            }
                            className="px-2 py-1 rounded border border-slate-700 bg-[#0c111d] text-[10px] text-slate-300 hover:border-cyan-400 cursor-pointer"
                          >
                            {m >= 60 ? `${m / 60} ชม.` : `${m} น.`}
                          </button>
                        ))}
                      </div>
                    )}

                    {draft.mode === 'window' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">เริ่มวันที่/เวลา</label>
                          <input
                            type="datetime-local"
                            value={draft.startsAtLocal}
                            onChange={(e) =>
                              setMultDraft((prev) => ({
                                ...prev,
                                [srvId]: { ...prev[srvId], startsAtLocal: e.target.value },
                              }))
                            }
                            className="w-full px-2 py-1.5 rounded bg-[#0c111d] border border-slate-700 text-[11px] text-slate-100 font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 mb-1">สิ้นสุดวันที่/เวลา</label>
                          <input
                            type="datetime-local"
                            value={draft.endsAtLocal}
                            onChange={(e) =>
                              setMultDraft((prev) => ({
                                ...prev,
                                [srvId]: { ...prev[srvId], endsAtLocal: e.target.value },
                              }))
                            }
                            className="w-full px-2 py-1.5 rounded bg-[#0c111d] border border-slate-700 text-[11px] text-slate-100 font-mono-num"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-5">
            {/* 4. Global Broadcast (5s) */}
            <form
              onSubmit={handleSendAnnouncement}
              className="rounded-xl border border-amber-500/35 bg-[#0c111d] p-5 space-y-3"
            >
              <div>
                <h3 className="font-display text-lg font-bold text-amber-300">
                  📢 4. ประกาศข้อความกลางหน้าจอเกม (5 วินาที)
                </h3>
                <p className="text-xs text-slate-400">
                  ส่งข้อความแจ้งเตือนด่วนกลางหน้าจอผู้เล่นทุกเซิร์ฟเวอร์และหายไปอัตโนมัติใน 5 วินาที
                </p>
              </div>
              <textarea
                rows={2}
                maxLength={220}
                value={announceMsg}
                onChange={(e) => setAnnounceMsg(e.target.value)}
                placeholder="เช่น กิจกรรมคูณ 3 เริ่มแล้ว! บอสลานประลองกำลังจะเกิด..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#080c16] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                disabled={busyAction === 'announce'}
                className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs sm:text-sm cursor-pointer"
              >
                {busyAction === 'announce' ? 'กำลังส่งประกาศ...' : '📣 ส่งประกาศกลางจอเกมทันที'}
              </button>
            </form>

            {/* 5. Boss Spawner */}
            <form
              onSubmit={handleSpawnBoss}
              className="rounded-xl border border-purple-500/35 bg-[#0c111d] p-5 space-y-3"
            >
              <div>
                <h3 className="font-display text-lg font-bold text-purple-300">
                  👑 5. ปล่อยบอสลงแผนที่ & กำหนดรางวัล
                </h3>
                <p className="text-xs text-slate-400">
                  เลือกแผนที่ (รวมลานประลอง) และกำหนดรางวัลพิเศษเพิ่มเติมได้ตามต้องการ
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">เซิร์ฟเวอร์</label>
                  <select
                    value={bossServerId}
                    onChange={(e) => setBossServerId(e.target.value as ServerId)}
                    className="w-full px-3 py-2 rounded-lg bg-[#080c16] border border-slate-700 text-slate-100"
                  >
                    <option value="SL-1">SL-1 · Safe Zone</option>
                    <option value="SL-2">SL-2 · PvP Hardcore</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">แผนที่เป้าหมาย</label>
                  <select
                    value={bossMapIdx}
                    onChange={(e) => setBossMapIdx(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#080c16] border border-slate-700 text-slate-100"
                  >
                    {spawnableMaps.map((m) => (
                      <option key={m.idx} value={m.idx}>
                        {m.isArena ? `⚔️ ${m.n}` : `โซน ${m.idx}. ${m.n}`} — {m.bn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <input
                  type="number"
                  min={0}
                  value={bossExp}
                  onChange={(e) => setBossExp(e.target.value)}
                  placeholder="EXP พิเศษ"
                  className="px-2.5 py-2 rounded bg-[#080c16] border border-slate-700 text-slate-100 font-mono-num"
                />
                <input
                  type="number"
                  min={0}
                  value={bossGold}
                  onChange={(e) => setBossGold(e.target.value)}
                  placeholder="เงิน Gold"
                  className="px-2.5 py-2 rounded bg-[#080c16] border border-slate-700 text-slate-100 font-mono-num"
                />
                <input
                  type="number"
                  min={0}
                  value={bossSt}
                  onChange={(e) => setBossSt(e.target.value)}
                  placeholder="เพชร"
                  className="px-2.5 py-2 rounded bg-[#080c16] border border-slate-700 text-slate-100 font-mono-num"
                />
                <input
                  type="number"
                  min={0}
                  value={bossPot}
                  onChange={(e) => setBossPot(e.target.value)}
                  placeholder="โพชั่น"
                  className="px-2.5 py-2 rounded bg-[#080c16] border border-slate-700 text-slate-100 font-mono-num"
                />
              </div>

              <button
                type="submit"
                disabled={busyAction === 'spawnBoss'}
                className="w-full py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-rose-500 text-white font-display font-bold text-xs sm:text-sm cursor-pointer"
              >
                {busyAction === 'spawnBoss' ? 'กำลังอัญเชิญบอส...' : '🔥 ปล่อยบอสลงแผนที่ทันที'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: PET EXP MANAGEMENT ==================== */}
      {section === 'pet' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {(['SL-1', 'SL-2'] as ServerId[]).map((srvId) => {
            const draft = multDraft[srvId];
            const activeCfg = overview?.runtime.multipliers[srvId];
            const currentPetMult = activeCfg?.petExpMult ?? 1;
            return (
              <div
                key={srvId}
                className="rounded-xl border border-purple-500/40 bg-[#0c111d] p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="font-display text-lg font-bold text-purple-300">
                      🐉 จัดการ EXP สัตว์เลี้ยง · {srvId}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      พื้นฐาน: ฆ่ามอนสเตอร์ 1 ตัว = 1 Pet EXP · ปัจจุบันใช้งาน:{' '}
                      <strong className="text-purple-200 font-mono-num">
                        ×{currentPetMult} ({currentPetMult} Pet EXP/ตัว)
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-300">
                    ตัวคูณ EXP สัตว์เลี้ยง (0.1x – 100x)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="100"
                      value={draft.petExpMult}
                      onChange={(e) =>
                        setMultDraft((prev) => ({
                          ...prev,
                          [srvId]: { ...prev[srvId], petExpMult: e.target.value },
                        }))
                      }
                      className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#080c16] border border-slate-700 text-sm text-purple-100 font-mono-num"
                    />
                    <button
                      type="button"
                      disabled={busyAction === `petmult:${srvId}`}
                      onClick={() => handleSavePetExpRate(srvId)}
                      className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-purple-500 to-fuchsia-500 hover:brightness-110 text-white font-bold text-xs cursor-pointer shrink-0"
                    >
                      {busyAction === `petmult:${srvId}` ? 'กำลังบันทึก...' : 'บันทึกค่า Pet EXP'}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-400">ปุ่มลัดตั้งค่าทันที:</div>
                  <div className="flex flex-wrap gap-2">
                    {[1, 2, 5, 10, 25, 50].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        disabled={busyAction === `petmult:${srvId}`}
                        onClick={() => handleSavePetExpRate(srvId, rate)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-mono-num font-bold cursor-pointer transition ${
                          currentPetMult === rate
                            ? 'border-purple-400 bg-purple-500/25 text-purple-100'
                            : 'border-slate-800 bg-[#080c16] text-slate-300 hover:border-purple-400/60'
                        }`}
                      >
                        ×{rate}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#080c16] p-3 text-[11px] text-slate-300 space-y-1">
                  <div className="font-bold text-slate-200">ข้อมูลระบบสัตว์เลี้ยงมังกร</div>
                  <div>• ปลดล็อกเควสที่ NPC หน้าปราสาทเมืองอันเดอร์กราว เมื่อผู้เล่นถึง Lv.10</div>
                  <div>• อัพ 1 เลเวลเปิด 1 ช่องออฟชั่น (สูงสุด 5 ช่อง) | คลาส 2: Lv.10+ | คลาส 3: Lv.30+ (สูงสุด Lv.50)</div>
                  <div>• อัตรา EXP สัตว์เลี้ยง: Lv.1 = 100 · แต่ละเลเวลถัดไป ×1.4 เท่าของเลเวลก่อนหน้า · สุ่มออฟชั่น 16 ชนิด (ขาว/ม่วง/แดง)</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================== TAB 4: CURRENCY TRANSFER & AUDIT LOG ==================== */}
      {section === 'transfer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleTransferSubmit}
            className="lg:col-span-6 rounded-xl border border-cyan-500/35 bg-[#0c111d] p-5 space-y-4"
          >
            <div>
              <h3 className="font-display text-lg font-bold text-cyan-300">
                💱 7. โยกย้ายเงิน Gold & เพชรระหว่างผู้เล่น
              </h3>
              <p className="text-xs text-slate-400">
                หักยอดจากผู้เล่นต้นทางและโอนเข้าตัวละครปลายทางแบบตรวจสอบยอดคงเหลืออัตโนมัติ
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">ชื่อตัวละครต้นทาง (ผู้ส่ง)</label>
                <input
                  type="text"
                  value={txFromName}
                  onChange={(e) => setTxFromName(e.target.value)}
                  placeholder="ชื่อผู้เล่นต้นทาง"
                  className="w-full px-3 py-2.5 rounded-lg bg-[#080c16] border border-slate-700 text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">ชื่อตัวละครปลายทาง (ผู้รับ)</label>
                <input
                  type="text"
                  value={txToName}
                  onChange={(e) => setTxToName(e.target.value)}
                  placeholder="ชื่อผู้เล่นปลายทาง"
                  className="w-full px-3 py-2.5 rounded-lg bg-[#080c16] border border-slate-700 text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">จำนวนเงิน (Gold)</label>
                <input
                  type="number"
                  min={0}
                  value={txGold}
                  onChange={(e) => setTxGold(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2.5 rounded-lg bg-[#080c16] border border-slate-700 text-amber-200 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">จำนวนเพชร (Diamonds)</label>
                <input
                  type="number"
                  min={0}
                  value={txSt}
                  onChange={(e) => setTxSt(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2.5 rounded-lg bg-[#080c16] border border-slate-700 text-cyan-200 font-mono-num"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busyAction === 'transfer'}
              className="w-full py-3 rounded-lg bg-gradient-to-r from-cyan-500 to-teal-400 text-slate-950 font-display font-bold text-sm hover:brightness-110 cursor-pointer"
            >
              {busyAction === 'transfer' ? 'กำลังโยกย้ายยอด...' : '💱 ยืนยันโยกย้ายเงิน & เพชร'}
            </button>
          </form>

          <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-[#0c111d] p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white">
              📜 บันทึกการทำงานผู้ดูแลล่าสุด (Audit Log)
            </h3>
            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {auditLogs.length === 0 ? (
                <div className="text-xs text-slate-500 py-6 text-center">ยังไม่มีบันทึกคำสั่ง</div>
              ) : (
                auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-slate-800 bg-[#080c16] px-3 py-2 text-xs flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="font-mono-num text-[10px] font-bold text-amber-300 mr-2">
                        [{log.action}]
                      </span>
                      <span className="text-slate-200 break-words">{log.summary}</span>
                    </div>
                    <span className="font-mono-num text-[10px] text-slate-500 shrink-0">
                      {new Date(log.ts).toLocaleTimeString('th-TH')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== RESET SERVER CONFIRMATION MODAL ==================== */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={handleResetServerConfirm}
            className="w-full max-w-md rounded-2xl border-2 border-red-500/75 bg-[#160a10]/98 p-6 space-y-4 shadow-2xl animate-panel-in"
          >
            <div className="text-center space-y-1.5">
              <div className="text-3xl">⚠️</div>
              <h3 className="font-display text-xl font-bold text-red-300">
                ยืนยันรีเซ็ตเซิร์ฟเวอร์ทั้งหมด (Reset Server)
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                คำสั่งนี้จะล้างข้อมูลตัวละครของผู้เล่นทุกคน, เงิน, เพชร, เลเวล, สัตว์เลี้ยง และตารางอันดับทั้งหมด (SQL / Firebase Firestore / RTDB) เพื่อเริ่มซีซันใหม่ทันที และตัดการเชื่อมต่อผู้เล่นที่ออนไลน์อยู่ทั้งหมด
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-red-200 mb-1">
                กรอกรหัสผ่านผู้ดูแลระบบอีกครั้งเพื่อยืนยัน *
              </label>
              <input
                type="password"
                autoComplete="off"
                value={resetPasscodeInput}
                onChange={(e) => setResetPasscodeInput(e.target.value)}
                placeholder="รหัสผ่านผู้ดูแลระบบ..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#080c16] border border-red-500/50 text-sm text-white focus:outline-none focus:border-red-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={busyAction === 'resetServer'}
                onClick={() => setResetModalOpen(false)}
                className="py-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 font-bold text-xs cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={busyAction === 'resetServer' || !resetPasscodeInput.trim()}
                className="py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs disabled:opacity-45 cursor-pointer"
              >
                {busyAction === 'resetServer' ? 'กำลังล้างข้อมูลเซิร์ฟเวอร์...' : '🔥 ยืนยันรีเซ็ตเซิร์ฟเวอร์'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
