import React, { useEffect, useMemo, useState } from 'react';
import { fetchPublicStatsApi } from '../game/api';
import {
  CLASSES,
  GEAR_PARTS,
  MAPS,
  MAX_CHARACTER_SLOTS,
  MAX_ENHANCE,
  SKL_UNLOCK,
} from '../game/constants';
import { buildLeaderboardRankings } from '../game/firebase';
import {
  computeDerivedStats,
  getFashionObj,
  needExp,
} from '../game/stats';
import {
  ClassId,
  LeaderboardEntry,
  PlayerData,
  ServerId,
  ServerSnapshot,
} from '../game/types';
import { AdminControlPanel } from './AdminControlPanel';
import { ClassIcon } from './ClassIcon';

export type PortalPage = 'home' | 'login' | 'ranking' | 'guide' | 'updates' | 'admin';

interface WebsitePortalProps {
  isLoggedIn: boolean;
  isAdminGoogle?: boolean;
  accountName: string;
  selectedServer: ServerId;
  servers: ServerSnapshot[];
  slots: (PlayerData | null)[];
  activeSlot: number;
  leaderboard: LeaderboardEntry[];
  banNotice?: string | null;
  onDismissBanNotice?: () => void;
  resetNotice?: string | null;
  onDismissResetNotice?: () => void;
  onRefreshData?: () => void;
  onLogin: (usernameOrEmail: string, password: string) => Promise<void>;
  onRegister: (username: string, password: string) => Promise<void>;
  onGoogleLogin: () => Promise<void>;
  onLogout: () => Promise<void>;
  onProceedToServers: () => void;
  onProceedToCharacters: () => void;
  onQuickPlaySlot: (slotIndex: number, serverId?: ServerId) => void;
}

const CLASS_ORDER: ClassId[] = ['swordsman', 'mage', 'assassin'];

function getSignalInfo(onlineCount: number, capacity: number, status: string) {
  if (status !== 'ONLINE') {
    return { bars: 0, label: 'ปิดปรับปรุง', colorClass: 'bg-amber-400', textClass: 'text-amber-300' };
  }
  const ratio = onlineCount / Math.max(1, capacity);
  if (onlineCount <= 0) {
    return { bars: 1, label: 'ว่างมาก', colorClass: 'bg-emerald-400', textClass: 'text-emerald-300' };
  }
  if (ratio < 0.25) {
    return { bars: 2, label: 'ลื่นไหล', colorClass: 'bg-emerald-400', textClass: 'text-emerald-300' };
  }
  if (ratio < 0.55) {
    return { bars: 3, label: 'ปกติ', colorClass: 'bg-cyan-400', textClass: 'text-cyan-300' };
  }
  if (ratio < 0.85) {
    return { bars: 4, label: 'คึกคัก', colorClass: 'bg-amber-400', textClass: 'text-amber-300' };
  }
  return { bars: 5, label: ratio >= 1 ? 'เต็ม' : 'หนาแน่น', colorClass: 'bg-rose-400', textClass: 'text-rose-300' };
}

const CLASS_TIPS: Record<ClassId, { statRatio: string; skillTip: string; gearTip: string }> = {
  swordsman: {
    statRatio: 'เน้น STR 60% · AGI 20% · INT 20%',
    skillTip: 'เปิดด้วย เอาโล่พุ่งชน → ปาโล่กระแทกศึก → กระโดดทุ่มโล่ทลายทัพ → โยนโล่อสนีทองคำดึงกลับ',
    gearTip: 'ตีบวกเกราะ & หัวก่อนเพื่อยืนชนบอส 3D ได้นิ่งที่สุด',
  },
  mage: {
    statRatio: 'เน้น INT 60% · AGI 20% · STR 20%',
    skillTip: 'ร่าย ศรเวทย์เอเธอร์ → สายฟ้าฟาดพิภพ → อุกกาบาตถล่มวงกว้าง',
    gearTip: 'เสริมแหวน & แขนเพิ่ม ATK เวทย์และเร่งค่าลดคูลดาวน์',
  },
  assassin: {
    statRatio: 'เน้น AGI 60% · STR 20% · INT 20%',
    skillTip: 'พุ่งเข้าประชิดด้วย ก้าวพริบตา → พายุมีดคู่ → คมมีดตัดวิญญาณ',
    gearTip: 'ตีบวกแขน & ขาเร่งอัตราคริติคอลและหลบหลีกสูงสุด',
  },
};

const EMBERS = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  left: `${(i * 4.7 + 3) % 96}%`,
  size: 2 + (i % 4),
  dur: `${7 + (i % 6) * 1.4}s`,
  delay: `${-((i * 0.9) % 8)}s`,
  drift: `${(i % 2 === 0 ? 1 : -1) * (12 + (i % 5) * 8)}px`,
  opacity: 0.35 + (i % 5) * 0.11,
  tone: i % 3 === 0 ? '#fb7185' : i % 3 === 1 ? '#f59e0b' : '#fde68a',
}));

const GearThumb: React.FC<{ imageUrl?: string; icon: string; name: string }> = ({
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
      className="w-4 h-4 object-contain shrink-0"
    />
  );
};

export const WebsitePortal: React.FC<WebsitePortalProps> = ({
  isLoggedIn,
  isAdminGoogle = false,
  accountName,
  selectedServer,
  servers,
  slots,
  activeSlot,
  leaderboard,
  banNotice,
  onDismissBanNotice,
  resetNotice,
  onDismissResetNotice,
  onRefreshData,
  onLogin,
  onRegister,
  onGoogleLogin,
  onLogout,
  onProceedToServers,
  onProceedToCharacters,
  onQuickPlaySlot,
}) => {
  const [showStartScreen, setShowStartScreen] = useState<boolean>(() => !isLoggedIn);
  const [selectedStartClass, setSelectedStartClass] = useState<ClassId>('swordsman');
  const [showTricksModal, setShowTricksModal] = useState(false);
  const [tricksTab, setTricksTab] = useState<'controls' | 'combat' | 'systems'>('controls');
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [publicStats, setPublicStats] = useState<{ onlineCount: number; totalAccounts: number }>({
    onlineCount: 0,
    totalAccounts: 0,
  });

  const [activePage, setActivePage] = useState<PortalPage>('home');
  const [lbScope, setLbScope] = useState<'all' | ClassId | 'gold' | 'diamonds' | 'pvp'>('all');
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  useEffect(() => {
    if (!isAdminGoogle && activePage === 'admin') {
      setActivePage('home');
    }
  }, [isAdminGoogle, activePage]);

  useEffect(() => {
    if (isLoggedIn) {
      setShowStartScreen(false);
    }
  }, [isLoggedIn]);

  useEffect(() => {
    let cancelled = false;
    const loadStats = async () => {
      try {
        const res = await fetchPublicStatsApi();
        if (!cancelled) setPublicStats(res);
      } catch {
        // Keep last valid snapshot
      }
    };
    loadStats();
    const timer = window.setInterval(loadStats, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const rankings = useMemo(() => buildLeaderboardRankings(leaderboard), [leaderboard]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    if (username.trim().length < 2) {
      setAuthErr('กรุณากรอกชื่อผู้ใช้หรืออีเมลอย่างน้อย 2 ตัวอักษร');
      return;
    }
    if (password.length < 6) {
      setAuthErr('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
      return;
    }
    setAuthBusy(true);
    try {
      if (authTab === 'login') {
        await onLogin(username.trim(), password);
      } else {
        await onRegister(username.trim(), password);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อได้';
      setAuthErr(
        msg.includes('invalid-credential') ||
          msg.includes('wrong-password') ||
          msg.includes('user-not-found')
          ? 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'
          : msg.includes('email-already-in-use')
          ? 'ชื่อผู้ใช้นี้ถูกใช้งานแล้ว กรุณาเข้าสู่ระบบหรือใช้ชื่ออื่น'
          : msg
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthErr('');
    setAuthBusy(true);
    try {
      await onGoogleLogin();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเข้าสู่ระบบได้';
      setAuthErr(
        msg.includes('popup-closed-by-user')
          ? 'คุณปิดหน้าต่างเข้าสู่ระบบก่อนดำเนินการเสร็จสิ้น'
          : msg.includes('popup-blocked')
          ? 'เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัปแล้วลองใหม่'
          : 'ไม่สามารถเข้าสู่ระบบด้วย Google ได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const totalOnline = servers.reduce((sum, s) => sum + s.onlineCount, 0);
  const totalCapacity = servers.reduce((sum, s) => sum + s.capacity, 0);
  const occupiedSlots = slots.filter((s): s is PlayerData => s !== null);
  const totalAccountCp = occupiedSlots.reduce((sum, s) => sum + (s.cp || 0), 0);
  const liveOnlinePlayers = Math.max(publicStats.onlineCount, totalOnline);
  const uniqueLbAccounts = useMemo(
    () => new Set(leaderboard.map((e) => e.uid).filter(Boolean)).size,
    [leaderboard]
  );
  const liveTotalAccounts = Math.max(publicStats.totalAccounts, uniqueLbAccounts);

  const navItems: { id: PortalPage; label: string }[] = [
    { id: 'home', label: 'หน้าแรก' },
    { id: 'login', label: isLoggedIn ? 'บัญชีของฉัน' : 'เข้าสู่ระบบ' },
    { id: 'ranking', label: 'อันดับท็อปเซิฟ' },
    { id: 'guide', label: 'สายอาชีพ & แนะนำ' },
    { id: 'updates', label: 'การอัพเดท' },
    ...(isAdminGoogle ? [{ id: 'admin' as PortalPage, label: 'ระบบจัดการเซิฟ' }] : []),
  ];

  const tricksModalEl = showTricksModal && (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
      onClick={() => setShowTricksModal(false)}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] rounded-xl border border-amber-500/35 bg-[#0a0e18] shadow-2xl flex flex-col overflow-hidden animate-panel-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-[#070a12]">
          <div>
            <div className="text-[11px] font-semibold text-amber-400 tracking-wide">
              คู่มือและทริคทั้งหมดสำหรับผู้เล่นใหม่และระดับสูง
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold text-white">
              ทริคทั้งหมด (มือถือ & คอมพิวเตอร์)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowTricksModal(false)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
          >
            ปิด
          </button>
        </div>

        <div className="px-5 pt-3 pb-2 border-b border-slate-800/80 bg-[#080c15] flex flex-wrap gap-1.5">
          {(
            [
              { id: 'controls', label: 'ปุ่มควบคุม มือถือ & PC' },
              { id: 'combat', label: 'สกิล 5 หน้า & การต่อสู้' },
              { id: 'systems', label: 'ตีบวก +15 / สัตว์เลี้ยง / บอส' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTricksTab(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                tricksTab === t.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#0e1424] text-slate-300 border border-slate-800 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-sm text-slate-200 leading-relaxed">
          {tricksTab === 'controls' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-4 space-y-2.5">
                <div className="font-display text-base font-bold text-cyan-300">
                  คอมพิวเตอร์ (PC / Keyboard & Mouse)
                </div>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  <li>· <strong className="text-white">W A S D / ปุ่มลูกศร</strong> — เคลื่อนที่รอบทิศ 360 องศา</li>
                  <li>· <strong className="text-white">Space / คลิกซ้ายในฉาก</strong> — โจมตีคอมโบพื้นฐาน</li>
                  <li>· <strong className="text-white">ปุ่มตัวเลข 1 – 8</strong> — ใช้สกิลในหน้าที่เปิดอยู่ (40 ช่อง 5 หน้า)</li>
                  <li>· <strong className="text-white">Shift</strong> — พุ่งหลบ (Evade) พร้อมอมตะชั่วขณะ</li>
                  <li>· <strong className="text-white">F</strong> — พูดคุยกับ NPC ช่างตีเหล็ก / ร้านค้า / มหาปราชญ์มังกร</li>
                  <li>· <strong className="text-white">R</strong> — ดื่มยาฟื้นพลังชีวิต (เลือกขวด T1–T3 ข้างปุ่มยาได้)</li>
                  <li>· <strong className="text-white">T</strong> — เปิด/ปิดระบบต่อสู้อัตโนมัติ (Auto Hunt)</li>
                  <li>· <strong className="text-white">คลิกขวาช่องสกิล</strong> — เปิด/ปิดการใช้อัตโนมัติเฉพาะช่องนั้น</li>
                  <li>· <strong className="text-white">ลากเมาส์ / ลูกกลิ้งเมาส์</strong> — หมุนมุมกล้องและซูมเข้า-ออก</li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-4 space-y-2.5">
                <div className="font-display text-base font-bold text-amber-300">
                  มือถือ / แท็บเล็ต (Touchscreen)
                </div>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  <li>· <strong className="text-white">จอยสติ๊กฝั่งซ้าย</strong> — ลากนิ้วด้านซ้ายของหน้าจอเพื่อเดิน</li>
                  <li>· <strong className="text-white">ปัดจอฝั่งขวา / สองนิ้วจีบ</strong> — หมุนมุมกล้อง 3D และซูมเข้า-ออก</li>
                  <li>· <strong className="text-white">ปุ่มโจมตี & พุ่งหลบมุมขวาล่าง</strong> — ตีคอมโบและพุ่งหลบแบบตอบสนองทันที</li>
                  <li>· <strong className="text-white">ปัดซ้าย-ขวาที่บาร์สกิล</strong> — เลื่อนเปลี่ยนหน้าสกิลได้สูงสุด 5 หน้า (หน้าละ 8 ช่อง)</li>
                  <li>· <strong className="text-white">แตะตัวมอนสเตอร์ / ปุ่มเล็งเป้า 🎯</strong> — ล็อกหัวเป้าหมายเดิมจนกว่าจะตาย (ระบบออโต้จะไม่สลับตัวมั่ว)</li>
                  <li>· <strong className="text-white">แตะปุ่มคุย NPC ด้านล่างกลาง</strong> — เปิดตีเหล็ก ร้านค้า หรือเควสสัตว์เลี้ยงทันที</li>
                  <li>· <strong className="text-white">แถบ T1 · T2 · T3</strong> — สลับระดับขวดยาฟื้นฟูที่ใช้กดด่วนได้ตลอดเวลา</li>
                </ul>
              </div>
            </div>
          )}

          {tricksTab === 'combat' && (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-4 space-y-1.5">
                <div className="font-bold text-amber-300 text-sm">คัมภีร์สกิล 3 สาย & บาร์สกิล 5 หน้า</div>
                <p className="text-slate-300">
                  หน้าต่างสกิลแบ่งเป็น 3 หน้าชัดเจน คือ <strong className="text-white">1. สกิลโจมตี</strong>,{' '}
                  <strong className="text-white">2. สกิลบัพช่วยเหลือ</strong> (เมื่อกดใช้จะแสดงไอคอนและเวลานับถอยหลังเหนือบาร์สกิล) และ{' '}
                  <strong className="text-white">3. สกิลติดตัว</strong> สามารถอัพเต็ม Lv.10 ได้ทุกสกิลและลากวางลงบาร์สกิล 8 ช่อง × 5 หน้าได้อิสระ
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-4 space-y-1.5">
                <div className="font-bold text-emerald-300 text-sm">ระบบออโต้ฉลาด & ล็อกเป้าเดี่ยว</div>
                <p className="text-slate-300">
                  เมื่อเปิดบอท (ปุ่ม T หรือปุ่มออโต้) ระบบจัดลำดับสกิลจะเลือกใช้สกิลที่พลังโจมตีสูงและพร้อมใช้งานก่อนเสมอ
                  หากคุณแตะล็อกเป้าหมายบนตัวมอนสเตอร์หรือบอส ระบบจะโจมตีเป้าหมายนั้นต่อเนื่องจนตายโดยไม่เปลี่ยนตัวไปหามอนอื่นรอบข้าง
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-4 space-y-1.5">
                <div className="font-bold text-cyan-300 text-sm">ดาเมจคริติคอล & แรงค์พลัง</div>
                <p className="text-slate-300">
                  ตัวเลขดาเมจสีขาวคือการโจมตีปกติ ส่วนตัวเลขสีฟ้าตัวเอียงหนาพร้อมป้าย <em className="text-sky-300 font-bold">CRIT</em>{' '}
                  คือดาเมจคริติคอล ซึ่งทวีความรุนแรงตามค่า Crit Rate และ Crit DMG จากอุปกรณ์และสเตตัส
                </p>
              </div>
            </div>
          )}

          {tricksTab === 'systems' && (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-4 space-y-1.5">
                <div className="font-bold text-amber-300 text-sm">ตีบวกอุปกรณ์ 7 ชิ้น (+1 ถึง +15) & ออร่าสายฟ้า</div>
                <p className="text-slate-300">
                  ตีบวกได้ครบทั้ง 7 ช่องบนโครงร่างมนุษย์: อาวุธ, หัว, เกราะ, แขน, ขา, แหวน และสร้อยคอ (สร้อยคอเพิ่มค่าเจาะเกราะสูงสุด +15%)
                  ตั้งแต่ +11 อาวุธจะเปล่งประกายแสง และเมื่อถึง +15 จะปลดปล่อยออร่าสายฟ้าไหลจากโคนจรดปลายอาวุธ
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-4 space-y-1.5">
                <div className="font-bold text-purple-300 text-sm">สัตว์เลี้ยงมังกร Lv.50 · แฟชั่น T13–T15 & บอสโลก</div>
                <p className="text-slate-300">
                  รับเควสคู่หูมังกรได้ที่ NPC มหาปราชญ์เซราฟินตั้งแต่ตัวละคร Lv.10 ขึ้นไป สะสมเลเวลสัตว์เลี้ยงเพื่อวิวัฒนาการและเปิดออฟชั่นพิเศษ 35 รูปแบบ
                  ส่วนชุดแฟชั่นระดับ T13–T15 จะมาพร้อมออร่าพลังงานรอบตัวและปีกเต็มรูปแบบ ทั้งนี้บอสทุกแมพและของดรอปจะซิงค์ร่วมกันแบบเรียลไทม์ทุกผู้เล่น
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0d1322] p-4 space-y-1.5">
                <div className="font-bold text-rose-300 text-sm">การเลือกเซิร์ฟเวอร์ (SL-1 & SL-2)</div>
                <p className="text-slate-300">
                  SL-1 เหมาะกับการฟาร์มและลงดันเจี้ยนแบบปลอดภัย ส่วน SL-2 เป็นแดนเดือดที่เปิด PvP ทุกแผนที่นอกเมืองและมีอัตราคูณรางวัลสูงกว่า
                  ตัวละครทั้ง 3 ช่องบันทึกเชื่อมฐานข้อมูลเดียวกัน สามารถกดสลับเซิร์ฟเวอร์ได้ตลอดเวลา
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const termsModalEl = showTermsModal && (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
      onClick={() => setShowTermsModal(false)}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] rounded-xl border border-slate-700 bg-[#0a0e18] shadow-2xl flex flex-col overflow-hidden animate-panel-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-[#070a12]">
          <h3 className="font-display text-lg font-bold text-amber-300">
            ข้อตกลงและกฎการให้บริการเซิร์ฟเวอร์
          </h3>
          <button
            type="button"
            onClick={() => setShowTermsModal(false)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
          >
            ปิด
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3 text-xs sm:text-sm text-slate-300 leading-relaxed">
          <p>
            1. <strong className="text-white">การเล่นอย่างยุติธรรม (Fair Play):</strong> ห้ามใช้โปรแกรมดัดแปลงแพ็กเก็ต บอทภายนอก หรือแสวงหาผลประโยชน์จากบั๊กของระบบ หากตรวจพบทีมงานขอสงวนสิทธิ์ระงับบัญชีถาวรโดยไม่ต้องแจ้งล่วงหน้า
          </p>
          <p>
            2. <strong className="text-white">ความปลอดภัยของบัญชี:</strong> 1 บัญชีสามารถสร้างตัวละครได้สูงสุด 3 ตัว ผู้เล่นควรเก็บรักษารหัสผ่านและบัญชี Google ของตนเองเป็นความลับ ทีมงานจะไม่ขอรหัสผ่านจากผู้เล่นทุกกรณี
          </p>
          <p>
            3. <strong className="text-white">มารยาทในชุมชนและแชทโลก:</strong> ใช้ถ้อยคำสุภาพ ไม่ก่อกวน แอบอ้างเป็นทีมงาน หรือส่งลิงก์หลอกลวงผู้อื่นภายในเกมและลานประลอง
          </p>
          <p>
            4. <strong className="text-white">การปรับสมดุลและบันทึกข้อมูล:</strong> ทีมพัฒนาอาจปรับสมดุลสกิล อัตราการดรอป หรือความแข็งแกร่งของบอสเพื่อความสนุกโดยรวม ข้อมูลตัวละครทุกการเปลี่ยนแปลงจะถูกซิงค์กับฐานข้อมูลกลางโดยอัตโนมัติ
          </p>
        </div>
      </div>
    </div>
  );

  const selectedClassObj = CLASSES[selectedStartClass] || CLASSES.swordsman;
  const selectedClassTip = CLASS_TIPS[selectedStartClass];

  if (showStartScreen) {
    return (
      <div className="relative min-h-screen overflow-x-hidden bg-[#06070d] text-slate-100 flex flex-col">
        {/* Atmospheric Dark Fantasy Backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0"
          style={{
            background:
              'radial-gradient(ellipse 80% 55% at 50% 14%, rgba(185, 28, 28, 0.24) 0%, rgba(245, 158, 11, 0.08) 38%, rgba(6, 7, 13, 0.98) 78%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
          }}
        />

        {/* Animated Rising Embers */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
          {EMBERS.map((e) => (
            <span
              key={e.id}
              className="start-ember"
              style={
                {
                  left: e.left,
                  width: `${e.size}px`,
                  height: `${e.size}px`,
                  backgroundColor: e.tone,
                  boxShadow: `0 0 ${e.size * 3}px ${e.tone}`,
                  animationDuration: e.dur,
                  animationDelay: e.delay,
                  '--ember-dur': e.dur,
                  '--ember-drift': e.drift,
                  '--ember-opacity': String(e.opacity),
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-8 pb-8 flex flex-col items-center justify-center gap-7">
          {resetNotice && (
            <div className="w-full rounded-xl border border-amber-400/55 bg-amber-950/65 px-4 py-3 text-xs sm:text-sm text-amber-100 flex items-center justify-between gap-3">
              <span>
                <strong>รีเซ็ตเซิร์ฟเวอร์ใหม่:</strong> {resetNotice}
              </span>
              {onDismissResetNotice && (
                <button
                  type="button"
                  onClick={onDismissResetNotice}
                  className="px-2.5 py-1 rounded bg-black/35 text-xs font-bold cursor-pointer shrink-0"
                >
                  ปิด
                </button>
              )}
            </div>
          )}

          {banNotice && (
            <div className="w-full rounded-xl border border-rose-500/50 bg-rose-950/70 px-4 py-3 text-xs sm:text-sm text-rose-100 flex items-center justify-between gap-3">
              <span>
                <strong>บัญชีของคุณถูกระงับการใช้งาน:</strong> {banNotice}
              </span>
              {onDismissBanNotice && (
                <button
                  type="button"
                  onClick={onDismissBanNotice}
                  className="px-2.5 py-1 rounded bg-black/35 text-xs font-bold cursor-pointer shrink-0"
                >
                  ปิด
                </button>
              )}
            </div>
          )}

          {/* Animated Glowing Emblem + Game Title */}
          <section className="text-center flex flex-col items-center gap-3">
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center">
              <div
                aria-hidden="true"
                className="start-emblem-glow absolute inset-1 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(245, 158, 11, 0.36) 0%, rgba(225, 29, 72, 0.18) 52%, transparent 72%)',
                }}
              />
              <svg
                viewBox="0 0 120 120"
                className="start-emblem-ring absolute inset-0 w-full h-full text-amber-400/75"
                aria-hidden="true"
              >
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.25"
                  strokeDasharray="6 6"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="42"
                  fill="none"
                  stroke="#fb7185"
                  strokeWidth="1"
                  strokeDasharray="2 7"
                  opacity="0.7"
                />
              </svg>
              <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-amber-400/50 bg-[#0d101b] flex items-center justify-center shadow-[0_0_32px_rgba(245,158,11,0.28)]">
                <svg viewBox="0 0 48 48" className="w-10 h-10 sm:w-11 sm:h-11 text-amber-300" fill="none" aria-hidden="true">
                  <path d="M24 5 L28 29 L24 34 L20 29 Z" stroke="currentColor" strokeWidth="2.1" fill="rgba(245,158,11,0.16)" />
                  <path d="M15 29 H33" stroke="#fb7185" strokeWidth="2.4" strokeLinecap="round" />
                  <path d="M24 34 V43" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                  <circle cx="24" cy="43" r="2.2" fill="#f59e0b" />
                </svg>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-display tracking-[0.26em] uppercase text-amber-400/90">
                Dark Fantasy 3D Action MMORPG
              </div>
              <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white">
                Sword<span className="text-amber-400">SlowLife</span>
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto">
                เลือกเส้นทางนักรบในโลกแฟนตาซี 3 มิติเต็มรูปแบบ ตีบวกอาวุธสายฟ้า +15 พิชิตบอสโลก และท้าดวลข้ามเขตแดน
              </p>
            </div>
          </section>

          {/* 3 Classes Showcase BELOW Logo */}
          <section className="w-full space-y-3" aria-label="สายอาชีพทั้ง 3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {CLASS_ORDER.map((cid) => {
                const cls = CLASSES[cid];
                const selected = selectedStartClass === cid;
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => setSelectedStartClass(cid)}
                    className={`text-left rounded-xl border p-4 transition cursor-pointer flex flex-col justify-between gap-3 ${
                      selected
                        ? 'border-amber-400/80 bg-[#121624] shadow-[0_0_24px_rgba(245,158,11,0.16)]'
                        : 'border-slate-800/90 bg-[#0b0e18]/90 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="w-11 h-11 rounded-xl border bg-[#070a12] flex items-center justify-center shrink-0 text-slate-100"
                        style={{ borderColor: cls.colorHex }}
                      >
                        <ClassIcon classId={cid} size={25} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display font-bold text-base text-white truncate">
                          {cls.nameTh}
                        </div>
                        <div className="text-xs font-medium" style={{ color: cls.colorHex }}>
                          {cls.roleTh} · {cls.weaponTh}
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                      {cls.descriptionTh}
                    </p>
                    <div className="text-[11px] font-mono-num text-slate-400">
                      {cls.nameEn} · ระยะ {cls.attackRange}m · {SKL_UNLOCK.length} สกิล
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Class Insight Strip */}
            <div className="rounded-xl border border-slate-800/90 bg-[#0a0d17]/95 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-display font-bold" style={{ color: selectedClassObj.colorHex }}>
                  {selectedClassObj.nameTh}
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-slate-200 truncate">{selectedClassTip.skillTip}</span>
              </div>
              <span className="font-mono-num text-amber-300 shrink-0">
                {selectedClassTip.statRatio}
              </span>
            </div>
          </section>

          {/* Minimal Server Status Card (ONLY ONLINE status, Online Players, Total Account IDs) */}
          <section className="w-full max-w-2xl rounded-xl border border-slate-800 bg-[#0a0e18]/95 px-5 py-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center text-center sm:text-left">
              <div className="flex flex-col items-center sm:items-start">
                <span className="text-[11px] text-slate-400">สถานะเซิร์ฟเวอร์</span>
                <div className="mt-1 inline-flex items-center gap-2 font-display text-base font-bold text-emerald-400">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  <span>ONLINE</span>
                </div>
              </div>

              <div className="flex flex-col items-center sm:items-start sm:border-l sm:border-slate-800 sm:pl-4">
                <span className="text-[11px] text-slate-400">ผู้เล่นออนไลน์</span>
                <span className="mt-1 font-mono-num text-lg font-bold text-amber-300">
                  {liveOnlinePlayers.toLocaleString()} คน
                </span>
              </div>

              <div className="flex flex-col items-center sm:items-start sm:border-l sm:border-slate-800 sm:pl-4">
                <span className="text-[11px] text-slate-400">ไอดีทั้งหมดในระบบ</span>
                <span className="mt-1 font-mono-num text-lg font-bold text-cyan-300">
                  {liveTotalAccounts.toLocaleString()} ไอดี
                </span>
              </div>
            </div>
          </section>

          {/* Primary Actions */}
          <section className="flex flex-wrap items-center justify-center gap-3 w-full">
            <button
              type="button"
              onClick={() => {
                if (isLoggedIn) {
                  onProceedToServers();
                } else {
                  setShowStartScreen(false);
                  setActivePage('login');
                }
              }}
              className="px-7 py-3 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-sm sm:text-base whitespace-nowrap shrink-0 hover:brightness-110 active:scale-95 transition cursor-pointer shadow-[0_8px_28px_rgba(245,158,11,0.28)]"
            >
              {isLoggedIn ? 'เลือกเซิร์ฟเวอร์เข้าเล่น' : 'ล็อคอินเข้าสู่เกม'}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowStartScreen(false);
                setActivePage('home');
              }}
              className="px-6 py-3 rounded-lg border border-slate-700 bg-[#0d1220] hover:border-amber-400/60 text-slate-100 font-display font-bold text-sm whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              เข้าสู่เว็บไซต์
            </button>

            <button
              type="button"
              onClick={() => setShowTricksModal(true)}
              className="px-6 py-3 rounded-lg border border-cyan-500/40 bg-[#0b1523] hover:border-cyan-400 text-cyan-200 font-display font-bold text-sm whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              ทริคทั้งหมด
            </button>
          </section>
        </main>

        {/* Quiet Start Screen Footer */}
        <footer className="relative z-10 border-t border-slate-800/80 bg-[#060810]/90 py-4 px-4 sm:px-6">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setShowTermsModal(true)}
                className="text-slate-300 hover:text-amber-300 underline-offset-4 hover:underline cursor-pointer whitespace-nowrap"
              >
                ข้อตกลง
              </button>
              <span aria-hidden="true" className="text-slate-700">·</span>
              <span>SwordSlowLife</span>
            </div>
            <a
              href="https://www.fb.com/sova2519"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-300 hover:text-amber-300 transition underline-offset-4 hover:underline whitespace-nowrap"
            >
              by thanawut khlueabkhunthod
            </a>
          </div>
        </footer>

        {tricksModalEl}
        {termsModalEl}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070910] text-slate-100 flex flex-col">
      {/* Sticky Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#080c16]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setShowStartScreen(true)}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer"
            title="กลับหน้าเริ่มต้นเกม"
          >
            <span className="w-9 h-9 rounded-lg border border-amber-400/40 bg-[#101627] flex items-center justify-center text-xl">
              ⚔️
            </span>
            <div className="text-left">
              <span className="font-display text-lg font-bold tracking-wide text-white block leading-none">
                Sword<span className="text-amber-400">SlowLife</span>
              </span>
              <span className="text-[10px] text-slate-400 tracking-wider uppercase block mt-0.5">
                3D Action MMORPG
              </span>
            </div>
          </button>

          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActivePage(item.id)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                    active
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-400/35'
                      : 'text-slate-300 border border-transparent hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  {item.label}
                  {item.id === 'login' && isLoggedIn && (
                    <span className="ml-1.5 font-mono-num text-[11px] text-cyan-300">
                      ({occupiedSlots.length}/{MAX_CHARACTER_SLOTS})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {isLoggedIn ? (
              <>
                <button
                  type="button"
                  onClick={() => setActivePage('login')}
                  className="hidden sm:inline-flex px-3 py-2 rounded-lg border border-slate-700 bg-[#101627] text-xs font-semibold text-slate-200 hover:border-amber-400/60 whitespace-nowrap shrink-0 transition cursor-pointer"
                >
                  👤 {accountName}
                </button>
                <button
                  type="button"
                  onClick={onProceedToServers}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-display font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 hover:brightness-110 active:scale-95 transition cursor-pointer"
                >
                  🌐 เข้าเล่นเกม →
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setActivePage('login')}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 hover:brightness-110 active:scale-95 transition cursor-pointer"
              >
                เข้าสู่ระบบ
              </button>
            )}
          </div>
        </div>

        {/* Mobile Menu Bar */}
        <div className="md:hidden border-t border-slate-800/70 px-3 py-1.5 flex items-center gap-1 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActivePage(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                activePage === item.id
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {resetNotice && (
          <div className="mb-6 rounded-xl border border-amber-400/55 bg-amber-950/65 px-4 py-3 text-xs sm:text-sm text-amber-100 flex items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-2.5">
              <span className="text-lg shrink-0">🔄</span>
              <span>
                <strong>รีเซ็ตเซิร์ฟเวอร์ใหม่:</strong> {resetNotice}
              </span>
            </div>
            {onDismissResetNotice && (
              <button
                type="button"
                onClick={onDismissResetNotice}
                className="px-2.5 py-1 rounded bg-black/35 hover:bg-black/55 text-xs font-bold shrink-0 cursor-pointer"
              >
                ปิด
              </button>
            )}
          </div>
        )}

        {banNotice && (
          <div className="mb-6 rounded-xl border border-rose-500/50 bg-rose-950/70 px-4 py-3 text-xs sm:text-sm text-rose-100 flex items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-2.5">
              <span className="text-lg shrink-0">🚫</span>
              <span>
                <strong>บัญชีของคุณถูกระงับการใช้งาน:</strong> {banNotice}
              </span>
            </div>
            {onDismissBanNotice && (
              <button
                type="button"
                onClick={onDismissBanNotice}
                className="px-2.5 py-1 rounded bg-black/35 hover:bg-black/55 text-xs font-bold shrink-0 cursor-pointer"
              >
                ปิด
              </button>
            )}
          </div>
        )}

        {/* ==================== PAGE 1: HOME ==================== */}
        {activePage === 'home' && (
          <div className="space-y-8 animate-panel-in">
            {/* Hero Panel */}
            <section className="rounded-2xl border border-slate-800/90 bg-gradient-to-b from-[#0f1628] to-[#0a0f1c] p-6 sm:p-10 text-center space-y-5 shadow-2xl">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-xl border border-amber-400/45 bg-[#090d18] text-4xl shadow-lg">
                ⚔️
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-wide text-white">
                  Sword<span className="text-amber-400">SlowLife</span>
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
                  3D Action MMORPG ออนไลน์แบบเรียลไทม์ · 3 สายอาชีพ · {SKL_UNLOCK.length * 3} สกิลเฉพาะตัว (บาร์สกิล 8 ช่อง + ผังสกิล 3 สาย) ·
                  โมเดล 3D ปรับแต่งได้ · ระบบตีบวก +15 และบอสประสานเซิร์ฟเวอร์
                </p>
              </div>

              {/* Compact Telemetry KPIs */}
              <div className="inline-flex flex-wrap items-center justify-center gap-4 sm:gap-6 rounded-xl border border-slate-800 bg-[#080c16] px-5 py-3 text-left">
                <div>
                  <div className="text-[11px] text-slate-400">การเชื่อมต่อโลก</div>
                  <div className="font-display font-bold text-sm text-emerald-400">
                    FIREBASE LIVE SYNC
                  </div>
                </div>
                <div className="h-7 w-px bg-slate-800 hidden sm:block" />
                <div>
                  <div className="text-[11px] text-slate-400">ผู้เล่นออนไลน์รวม</div>
                  <div className="font-mono-num font-bold text-base text-amber-300">
                    {totalOnline} / {totalCapacity} คน
                  </div>
                </div>
                <div className="h-7 w-px bg-slate-800 hidden sm:block" />
                <div>
                  <div className="text-[11px] text-slate-400">เซิร์ฟเวอร์เปิดบริการ</div>
                  <div className="font-mono-num font-bold text-sm text-cyan-300">
                    {servers.filter((s) => s.status === 'ONLINE').length} / {servers.length} โลก
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                {isLoggedIn ? (
                  <>
                    <button
                      type="button"
                      onClick={onProceedToServers}
                      className="px-7 py-3 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-display font-bold text-sm sm:text-base whitespace-nowrap shrink-0 hover:brightness-110 active:scale-95 transition cursor-pointer shadow-lg shadow-emerald-500/15"
                    >
                      🌐 เลือกเซิร์ฟเวอร์เข้าเล่น →
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePage('login')}
                      className="px-5 py-3 rounded-lg border border-slate-700 bg-[#0c1220] text-slate-100 font-display font-bold text-sm whitespace-nowrap shrink-0 hover:border-amber-400/60 transition cursor-pointer"
                    >
                      👤 บัญชีของฉัน ({occupiedSlots.length}/{MAX_CHARACTER_SLOTS} ตัวละคร)
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActivePage('login')}
                    className="px-8 py-3.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-sm sm:text-base whitespace-nowrap shrink-0 hover:brightness-110 active:scale-95 transition cursor-pointer shadow-lg shadow-amber-500/15"
                  >
                    🔑 เข้าสู่ระบบสมาชิกเพื่อเริ่มผจญภัย
                  </button>
                )}
              </div>
            </section>

            {/* Live Firebase Server Cards */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                  🌐 สถานะเซิร์ฟเวอร์เรียลไทม์ (Firebase)
                </h2>
                <span className="text-xs font-mono-num text-slate-400">
                  อัปเดตสดอัตโนมัติ
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {servers.map((srv) => {
                  const isPvp = srv.pvpEnabled;
                  const sig = getSignalInfo(srv.onlineCount, srv.capacity, srv.status);
                  return (
                    <div
                      key={srv.id}
                      className="rounded-xl border border-slate-800 bg-[#0c111d] p-5 space-y-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                isPvp
                                  ? 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                                  : 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                              }`}
                            >
                              {srv.badge}
                            </span>
                            <span className="text-[11px] font-mono-num text-slate-400">
                              {srv.id}
                            </span>
                          </div>
                          <h3
                            className={`font-display font-bold text-xl truncate ${
                              isPvp ? 'text-rose-300' : 'text-emerald-300'
                            }`}
                          >
                            {srv.name}
                          </h3>
                        </div>

                        {/* 5-Bar Signal Indicator */}
                        <div
                          className="rounded-lg border border-slate-800 bg-[#080c16] px-3 py-2 flex items-center gap-2.5 shrink-0"
                          title={`ผู้เล่นออนไลน์ ${srv.onlineCount}/${srv.capacity} คน (${sig.label})`}
                        >
                          <div className="flex items-end gap-[3px] h-5">
                            {[1, 2, 3, 4, 5].map((barIdx) => {
                              const active = barIdx <= sig.bars;
                              const hPx = 5 + barIdx * 3;
                              return (
                                <span
                                  key={barIdx}
                                  className={`w-1.5 rounded-t-[2px] transition-all ${
                                    active ? sig.colorClass : 'bg-slate-800'
                                  }`}
                                  style={{ height: `${hPx}px` }}
                                />
                              );
                            })}
                          </div>
                          <div className="text-right font-mono-num leading-tight">
                            <div className={`text-[11px] font-bold ${sig.textClass}`}>{sig.label}</div>
                            <div className="text-[10px] text-slate-400">
                              {srv.onlineCount}/{srv.capacity}
                            </div>
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-slate-400 leading-relaxed">{srv.subtitle}</p>

                      <div className="flex items-center justify-between rounded-lg border border-slate-800/90 bg-[#080c16] px-3.5 py-2 text-xs font-mono-num">
                        <span className="text-slate-400">อัตราคูณเซิร์ฟเวอร์</span>
                        <span className="text-amber-300 font-bold text-right">
                          EXP ×{srv.expMult} · เงิน ×{srv.goldMult ?? srv.expMult} · เพชร ×{srv.diamondMult ?? srv.dropMult} · Pet ×{srv.petExpMult ?? 1}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ==================== PAGE 2: MY ACCOUNT (ALL CHARACTER DETAILS) OR LOGIN ==================== */}
        {activePage === 'login' && (
          <div className="animate-panel-in">
            {isLoggedIn ? (
              <div className="space-y-6">
                {/* Account Header Bar */}
                <div className="rounded-xl border border-slate-800 bg-[#0c111d] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-12 h-12 rounded-xl border border-amber-400/50 bg-[#12192b] flex items-center justify-center text-2xl shrink-0">
                      🛡️
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-emerald-400">
                        บัญชีสมาชิก · เชื่อมต่อ Firebase สำเร็จ
                      </div>
                      <h2 className="font-display text-2xl font-bold text-white truncate">
                        {accountName}
                      </h2>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono-num mt-0.5">
                        <span>
                          ตัวละคร:{' '}
                          <strong className="text-amber-300">
                            {occupiedSlots.length}/{MAX_CHARACTER_SLOTS}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          CP รวมไอดี:{' '}
                          <strong className="text-cyan-300">
                            {totalAccountCp.toLocaleString()}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          เซิร์ฟหลัก:{' '}
                          <strong
                            className={
                              selectedServer === 'SL-2' ? 'text-rose-300' : 'text-emerald-300'
                            }
                          >
                            {selectedServer}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onProceedToServers}
                      className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-display font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 hover:brightness-110 transition cursor-pointer"
                    >
                      🌐 เลือกเซิร์ฟเวอร์
                    </button>
                    <button
                      type="button"
                      onClick={onProceedToCharacters}
                      className="px-4 py-2.5 rounded-lg border border-amber-400/50 bg-amber-500/15 text-amber-200 font-display font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 hover:bg-amber-500/25 transition cursor-pointer"
                    >
                      👥 จัดการ / สร้างตัวละคร
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="px-4 py-2.5 rounded-lg border border-rose-500/40 bg-rose-950/50 text-xs font-bold text-rose-200 whitespace-nowrap shrink-0 hover:bg-rose-900/60 transition cursor-pointer"
                    >
                      ออกจากระบบ
                    </button>
                  </div>
                </div>

                {/* All 3 Character Slots Full Breakdown */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold text-white">
                      📋 รายละเอียดตัวละครทั้งหมดในบัญชี ({occupiedSlots.length}/{MAX_CHARACTER_SLOTS})
                    </h3>
                    <span className="text-xs text-slate-400">
                      กดปุ่มเข้าเล่นที่ตัวละครใดก็ได้เพื่อเข้าสู่โลก 3D ทันที
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    {Array.from({ length: MAX_CHARACTER_SLOTS }).map((_, idx) => {
                      const ch = slots[idx];
                      if (!ch) {
                        return (
                          <div
                            key={idx}
                            className="rounded-xl border border-dashed border-slate-700 bg-[#0a0f1b] p-5 flex flex-wrap items-center justify-between gap-4"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-11 h-11 rounded-lg border border-slate-700 bg-[#0d1424] flex items-center justify-center text-xl text-slate-400">
                                ➕
                              </div>
                              <div>
                                <div className="font-display font-bold text-slate-200">
                                  ช่องตัวละครที่ {idx + 1} · ยังว่างอยู่
                                </div>
                                <div className="text-xs text-slate-400">
                                  สามารถสร้างนักรบใหม่เลือกได้ทั้ง อัศวินดาบ, จอมเวทย์เอเธอร์ หรือ นักฆ่าเงา
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={onProceedToCharacters}
                              className="px-4 py-2 rounded-lg border border-amber-400/50 bg-amber-500/15 text-amber-200 font-display font-bold text-xs whitespace-nowrap shrink-0 hover:bg-amber-500/25 transition cursor-pointer"
                            >
                              ➕ ไปหน้าสร้างตัวละคร
                            </button>
                          </div>
                        );
                      }

                      const cls = CLASSES[ch.classId] || CLASSES.swordsman;
                      const derived = computeDerivedStats(ch, 0);
                      const fash = getFashionObj(ch);
                      const reqExp = needExp(ch.lv);
                      const expPct = Math.min(
                        100,
                        Math.round((ch.xp / Math.max(1, reqExp)) * 100)
                      );
                      const mapDef = MAPS[ch.map] || MAPS[0];
                      const clearedTotal = (ch.clr || []).reduce((a, b) => a + (Number(b) || 0), 0);
                      const unlockedSkillCount = Object.values(ch.sk || {}).filter(
                        (v) => Number(v) > 0
                      ).length;
                      const equippedBarCount = (ch.bar || []).filter(Boolean).length;
                      const isActive = activeSlot === idx;

                      return (
                        <div
                          key={idx}
                          className={`rounded-xl border bg-[#0c111d] p-5 space-y-4 ${
                            isActive ? 'border-amber-400/70' : 'border-slate-800'
                          }`}
                        >
                          {/* Top Row: Identity + Quick Play */}
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div
                                className="w-12 h-12 rounded-xl border bg-[#080c16] flex items-center justify-center text-slate-100 shrink-0"
                                style={{ borderColor: cls.colorHex }}
                              >
                                <ClassIcon classId={ch.classId} size={26} />
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono-num text-[10px] text-slate-300">
                                    SLOT #{idx + 1}
                                  </span>
                                  {isActive && (
                                    <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-300">
                                      ตัวละครล่าสุด
                                    </span>
                                  )}
                                  <span
                                    className="text-xs font-bold"
                                    style={{ color: cls.colorHex }}
                                  >
                                    {cls.nameTh} ({cls.nameEn})
                                  </span>
                                </div>
                                <h4 className="font-display text-xl font-bold text-white truncate mt-0.5">
                                  {ch.username}
                                </h4>
                                <div className="text-xs text-slate-400">
                                  อาวุธ: {cls.weaponTh} · แฟชั่น: <span className="text-cyan-300">{fash.name}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <div className="text-right font-mono-num mr-2">
                                <div className="text-lg font-bold text-amber-300">
                                  Lv.{ch.lv}
                                </div>
                                <div className="text-xs font-bold text-cyan-300">
                                  CP {ch.cp.toLocaleString()}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onQuickPlaySlot(idx, selectedServer)}
                                className="px-4 py-2.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-display font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 hover:brightness-110 active:scale-95 transition cursor-pointer"
                              >
                                🚀 เข้าเล่นตัวนี้ ({selectedServer})
                              </button>
                            </div>
                          </div>

                          {/* EXP + Map Progress */}
                          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center rounded-lg border border-slate-800/90 bg-[#080c16] p-3 text-xs">
                            <div className="md:col-span-6 space-y-1.5">
                              <div className="flex justify-between font-mono-num text-[11px]">
                                <span className="text-slate-400">ประสบการณ์ (EXP)</span>
                                <span className="text-amber-300">
                                  {ch.xp.toLocaleString()} / {reqExp.toLocaleString()} ({expPct}%)
                                </span>
                              </div>
                              <div className="h-2 rounded bg-slate-900 overflow-hidden border border-slate-800">
                                <div
                                  className="h-full bg-gradient-to-r from-amber-500 to-yellow-300"
                                  style={{ width: `${Math.max(2, expPct)}%` }}
                                />
                              </div>
                            </div>
                            <div className="md:col-span-6 flex flex-wrap items-center justify-between gap-2 font-mono-num text-[11px]">
                              <span className="text-slate-300">
                                🗺️ <strong className="text-amber-300">{mapDef.n}</strong> (
                                {mapDef.isTown
                                  ? 'เมืองเริ่มต้น · เขตปลอดภัย'
                                  : mapDef.isArena
                                  ? 'ลานประลอง PvP'
                                  : `โซน ${ch.map > 14 ? ch.map - 1 : ch.map}/${MAPS.filter((x) => !x.isTown && !x.isArena).length}`})
                              </span>
                              <span className="text-emerald-300">
                                🏆 เคลียร์บอสสะสม {clearedTotal} ครั้ง
                              </span>
                            </div>
                          </div>

                          {/* Combat Stats & Base Stats & Currencies */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-xs">
                            {[
                              { label: 'ATK', val: derived.atk.toLocaleString(), tone: 'text-white' },
                              { label: 'DEF', val: derived.def.toLocaleString(), tone: 'text-white' },
                              { label: 'Max HP', val: derived.maxHp.toLocaleString(), tone: 'text-rose-300' },
                              { label: 'สกิล / หลบ EVA', val: `+${derived.skillDmgBonusPct}% · ${derived.evaRate}%`, tone: 'text-amber-300' },
                              { label: 'ลดคูลดาวน์', val: `${derived.cdrPct}% / 100%`, tone: 'text-cyan-300' },
                              {
                                label: 'STR / AGI / INT',
                                val: (
                                  <span className="inline-flex flex-wrap items-center gap-x-1">
                                    <span>
                                      {ch.stats.str}
                                      {derived.str > ch.stats.str && (
                                        <span className="text-emerald-400">+{derived.str - ch.stats.str}</span>
                                      )}
                                    </span>
                                    <span className="text-slate-500">/</span>
                                    <span>
                                      {ch.stats.agi}
                                      {derived.agi > ch.stats.agi && (
                                        <span className="text-emerald-400">+{derived.agi - ch.stats.agi}</span>
                                      )}
                                    </span>
                                    <span className="text-slate-500">/</span>
                                    <span>
                                      {ch.stats.acc}
                                      {derived.acc > ch.stats.acc && (
                                        <span className="text-emerald-400">+{derived.acc - ch.stats.acc}</span>
                                      )}
                                    </span>
                                  </span>
                                ),
                                tone: 'text-slate-200',
                              },
                              {
                                label: 'สกิลที่ปลดล็อก',
                                val: `${unlockedSkillCount}/${SKL_UNLOCK.length} (บาร์ ${equippedBarCount}/20)`,
                                tone: 'text-emerald-300',
                              },
                              {
                                label: 'ทรัพย์สิน',
                                val: `💰${ch.gold.toLocaleString()} · 💎${ch.st.toLocaleString()} · 🧪${ch.pot}`,
                                tone: 'text-amber-200',
                              },
                            ].map((stat) => (
                              <div
                                key={stat.label}
                                className="rounded-lg border border-slate-800 bg-[#080c16] px-2.5 py-2"
                              >
                                <div className="text-[10px] text-slate-400 truncate">{stat.label}</div>
                                <div className={`font-mono-num font-bold text-xs truncate mt-0.5 ${stat.tone}`}>
                                  {stat.val}
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* 7 Gear Part Enhancements */}
                          <div className="rounded-lg border border-slate-800/90 bg-[#080c16] p-3 space-y-2">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-slate-300">
                                🔨 ระดับตีบวกอุปกรณ์ 7 ชิ้น (+1 ถึง +15)
                              </span>
                              <span className="font-mono-num text-emerald-300 font-bold">
                                ตีบวกรวม +{derived.gb.totalPlus} / +{MAX_ENHANCE * GEAR_PARTS.length}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                              {GEAR_PARTS.map((part) => {
                                const lv = ch.gear?.[part.key] || 0;
                                return (
                                  <div
                                    key={part.key}
                                    className="rounded border border-slate-800 bg-[#0d1322] px-2 py-1.5 flex items-center justify-between gap-1.5 text-xs"
                                  >
                                    <span className="flex items-center gap-1.5 text-slate-300 truncate min-w-0">
                                      <GearThumb imageUrl={part.imageUrl} icon={part.icon} name={part.name} />
                                      <span className="truncate">{part.name}</span>
                                    </span>
                                    <span
                                      className={`font-mono-num font-bold shrink-0 ${
                                        lv >= 11
                                          ? 'text-rose-300'
                                          : lv >= 7
                                          ? 'text-amber-300'
                                          : lv >= 1
                                          ? 'text-cyan-300'
                                          : 'text-slate-500'
                                      }`}
                                    >
                                      +{lv}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="max-w-md mx-auto rounded-xl border border-slate-800 bg-[#0c111d] p-6 shadow-2xl space-y-5">
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="text-center space-y-1">
                    <div className="text-xs font-semibold uppercase tracking-widest text-amber-400">
                      ขั้นตอนที่ 1 จาก 4 · Account Login
                    </div>
                    <h2 className="font-display text-2xl font-bold text-white">
                      {authTab === 'login' ? 'เข้าสู่ระบบ' : 'สมัครไอดีใหม่'}
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      ล็อกอินด้วยไอดีเกมเดิมหรือบัญชี Google เพื่อซิงค์ตัวละครและเซิร์ฟเวอร์จาก Firebase
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#080c16] border border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('login');
                        setAuthErr('');
                      }}
                      className={`py-2 rounded-md text-sm font-bold cursor-pointer transition ${
                        authTab === 'login'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      เข้าสู่ระบบ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('register');
                        setAuthErr('');
                      }}
                      className={`py-2 rounded-md text-sm font-bold cursor-pointer transition ${
                        authTab === 'register'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      สมัครไอดีใหม่
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      ชื่อบัญชี / Username (1 ไอดีสร้างได้ 3 ตัวละคร)
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="เช่น knight01 หรือชื่อภาษาไทย"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#080c16] border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-amber-400 transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#080c16] border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-amber-400 transition"
                    />
                  </div>

                  {authErr && (
                    <div className="text-xs text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-lg px-3 py-2">
                      {authErr}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full py-3 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-sm hover:brightness-110 disabled:opacity-50 active:scale-95 transition cursor-pointer"
                  >
                    {authBusy
                      ? 'กำลังเชื่อมต่อฐานข้อมูล...'
                      : authTab === 'login'
                      ? 'เข้าสู่ระบบสมาชิก → ไปเลือกเซิร์ฟเวอร์'
                      : 'สมัครสมาชิกใหม่ → ไปเลือกเซิร์ฟเวอร์'}
                  </button>
                </form>

                <div className="flex items-center gap-3 text-[11px] text-slate-500">
                  <div className="h-px flex-1 bg-slate-800" />
                  <span>หรือเข้าสู่ระบบด่วนด้วย</span>
                  <div className="h-px flex-1 bg-slate-800" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={authBusy}
                  className="w-full py-3 px-4 rounded-lg bg-white text-slate-900 font-display font-bold text-sm hover:bg-slate-100 disabled:opacity-50 active:scale-95 transition cursor-pointer flex items-center justify-center gap-3 shadow-lg"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>เข้าสู่ระบบด้วย Google</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* ==================== PAGE 3: UNIFIED LEADERBOARD (CLASS + WEALTH + PVP) ==================== */}
        {activePage === 'ranking' && (() => {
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
          const scopeTitle =
            lbScope === 'pvp'
              ? 'Top 50 นักรบ PvP (1 Kill = +1 คะแนน)'
              : lbScope === 'gold'
              ? 'Top 50 ความมั่งคั่งสูงสุด (เงิน Gold)'
              : lbScope === 'diamonds'
              ? 'Top 50 ความมั่งคั่งสูงสุด (เพชร)'
              : lbScope === 'swordsman'
              ? 'Top 50 อาชีพ: อัศวินดาบ'
              : lbScope === 'mage'
              ? 'Top 50 อาชีพ: จอมเวทย์เอเธอร์'
              : lbScope === 'assassin'
              ? 'Top 50 อาชีพ: นักฆ่าเงา'
              : 'Top 50 รวมทุกอาชีพ (ทุกเซิร์ฟเวอร์)';
          return (
            <div className="rounded-xl border border-slate-800 bg-[#0c111d] p-6 space-y-4 animate-panel-in">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-widest text-amber-400">
                    Global Ranking · Unified Across Servers
                  </div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    🏆 {scopeTitle}
                  </h2>
                </div>
                <span className="text-xs font-mono-num text-slate-400">
                  แสดง {activeRows.length} / 50 อันดับ
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: '🌐 รวมทั้งหมด (Top 50)', classId: null },
                    { id: 'swordsman', label: 'อัศวินดาบ (Top 50)', classId: 'swordsman' as ClassId },
                    { id: 'mage', label: 'จอมเวทย์เอเธอร์ (Top 50)', classId: 'mage' as ClassId },
                    { id: 'assassin', label: 'นักฆ่าเงา (Top 50)', classId: 'assassin' as ClassId },
                    { id: 'pvp', label: '⚔️ คะแนน PvP Kill (Top 50)', classId: null },
                    { id: 'gold', label: '💰 มั่งคั่งเงิน Gold (Top 50)', classId: null },
                    { id: 'diamonds', label: '💎 มั่งคั่งเพชร (Top 50)', classId: null },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLbScope(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                      lbScope === tab.id
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-[#080c16] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {tab.classId && <ClassIcon classId={tab.classId} size={15} />}
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>

              {activeRows.length === 0 ? (
                <div className="rounded-lg border border-slate-800 bg-[#080c16] p-8 text-center text-xs text-slate-400">
                  ยังไม่มีข้อมูลอันดับในหมวดนี้ — เข้าเล่นเพื่อชิงอันดับ 1 ได้เลย!
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-1">
                  {activeRows.map((row, idx) => {
                    const clsId = row.classId || 'swordsman';
                    const clsDef = CLASSES[clsId];
                    return (
                      <div
                        key={row.entryKey || `${row.uid}_s${row.slotIndex ?? 0}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-[#080c16] px-4 py-2.5 text-xs sm:text-sm"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`font-mono-num font-bold w-8 shrink-0 ${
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
                          <span className="w-7 h-7 rounded-md border border-slate-700 bg-[#0c111d] flex items-center justify-center text-slate-100 shrink-0">
                            <ClassIcon classId={clsId} size={18} />
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-100 truncate">{row.user}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {clsDef.nameTh} · Lv.{row.lv}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 sm:gap-4 font-mono-num text-xs shrink-0">
                          {lbScope === 'pvp' ? (
                            <span className="text-rose-300 font-bold text-sm">
                              ⚔️ {(row.pvpKills ?? 0).toLocaleString()} คะแนน
                            </span>
                          ) : lbScope === 'gold' ? (
                            <span className="text-amber-300 font-bold text-sm">
                              💰 {(row.gold ?? 0).toLocaleString()} G
                            </span>
                          ) : lbScope === 'diamonds' ? (
                            <span className="text-cyan-300 font-bold text-sm">
                              💎 {(row.st ?? 0).toLocaleString()} เพชร
                            </span>
                          ) : (
                            <>
                              <span className="text-slate-300">Lv.{row.lv}</span>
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

        {/* ==================== PAGE 4: CLASS & BUILD GUIDE ==================== */}
        {activePage === 'guide' && (
          <div className="space-y-5 animate-panel-in">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-amber-400">
                Class & Build Guide
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                สายอาชีพ & แนะนำแนวทางอัพเกรด
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {CLASS_ORDER.map((cid) => {
                const cls = CLASSES[cid];
                const tip = CLASS_TIPS[cid];
                return (
                  <div
                    key={cid}
                    className="rounded-xl border border-slate-800 bg-[#0c111d] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="w-11 h-11 rounded-xl border border-slate-700 bg-[#080c16] flex items-center justify-center text-slate-100">
                          <ClassIcon classId={cid} size={26} />
                        </span>
                        <span className="font-mono-num text-xs text-slate-400">
                          ระยะโจมตี {cls.attackRange}m
                        </span>
                      </div>
                      <div>
                        <h3 className="font-display text-xl font-bold text-white">{cls.nameTh}</h3>
                        <div className="text-xs font-semibold" style={{ color: cls.colorHex }}>
                          {cls.roleTh} · {cls.weaponTh}
                        </div>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{cls.descriptionTh}</p>
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-[#080c16] p-3 space-y-1.5 text-[11px]">
                      <div className="font-bold text-cyan-300">💡 แนะนำการปั้นสายนี้</div>
                      <div className="text-slate-200">{tip.statRatio}</div>
                      <div className="text-slate-400">{tip.skillTip}</div>
                      <div className="text-amber-300/90">{tip.gearTip}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== PAGE 5: PATCH UPDATES ==================== */}
        {activePage === 'updates' && (
          <div className="rounded-xl border border-slate-800 bg-[#0c111d] p-6 space-y-4 animate-panel-in">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
                Patch Notes
              </div>
              <h2 className="font-display text-2xl font-bold text-white">✨ การอัพเดทล่าสุด</h2>
            </div>

            <div className="space-y-3 text-xs sm:text-sm">
              {[
                {
                  title: 'ปรับสมดุลสเตตัส INT ใหม่ · รีเวิร์คสัตว์เลี้ยง Lv.50 · ไอคอนสกิลสีสันสดใส & วาร์ปยืนยันประตูมิติ',
                  body: `เปลี่ยน ACC เป็น INT ปรับสเตตัส +5 และ +3 SP ต่อเลเวล, รีเวิร์คระบบสัตว์เลี้ยงมังกรวิวัฒนาการ คลาส 2 (Lv.10) และคลาส 3 (Lv.30) เปิดออฟชั่น 16 แบบ (ขาว/ม่วง/แดง), ยกเครื่องหน้าต่างเรียนสกิล ไอคอนสีสันสวยงาม, เทเลพอร์ตสายจอมเวทย์, กราฟฟิคสภาพอากาศ 3D เปิด-ปิดได้ และระบบลานประลองครบวงจร!`,
                },
                {
                  title: 'ประตูมิติลานประลอง PvP · เกิดฟรีกลับเมืองอันเดอร์กราว · ระบบจัดการเซิร์ฟเวอร์',
                  body: 'เพิ่มประตูวาร์ปทิศใต้ในเมืองอันเดอร์กราวสู่ "ลานประลอง" เขต PvP อิสระทุกเซิร์ฟเวอร์ ปรับปุ่มเกิดฟรีให้ส่งกลับเมืองเริ่มต้นทันที และเพิ่มเมนู "ระบบจัดการเซิฟ" สำหรับ GM ควบคุมแบน, เสกไอเทม, คูณเซิร์ฟ, ประกาศ 5 วิ, เรียกบอส, ปรับเลเวลสัตว์เลี้ยง และโอนเงิน/เพชร',
                },
                {
                  title: `ปลดล็อกเลเวลตัวละคร Lv.120 + ระบบเปลี่ยนคลาส 1–3 (${SKL_UNLOCK.length} สกิลต่ออาชีพ)`,
                  body: `เลื่อนเพดานเลเวลเป็น Lv.120 พร้อมระบบเปลี่ยนคลาส 2 (Lv.30: All Stats +100) และคลาส 3 (Lv.80: All Stats +300) แยกหมวดสกิลโจมตีและสกิลบัพ/ติดตัว อัปเกรดได้สูงสุด Lv.10 รวม ${SKL_UNLOCK.length * 3} สกิล`,
                },
                {
                  title: 'เมนู "อุปกรณ์" & สเตตัสหลัก + โบนัสสีเขียว + แฟชั่น T6–T15 ใช้เพชรคู่ทอง',
                  body: 'เพิ่มหน้าต่างตรวจสอบอุปกรณ์ 6 ชิ้นและแฟชั่นที่สวมใส่ แสดงสเตตัสหลักคู่กับโบนัสเสริมสีเขียว (+โบนัส) เปลี่ยนชื่อแร่อัพเกรดเป็น "เพชร" และปรับชุดแฟชั่นตั้งแต่ T6 ขึ้นไปใช้ทั้ง Gold และเพชรในการซื้อ',
                },
                {
                  title: 'รวมระบบจัดอันดับ Top 50 + จัดอันดับความมั่งคั่ง เงิน & เพชร แยกหมวดหมู่',
                  body: 'รวมอันดับพลังรบจากทุกเซิร์ฟเวอร์ แยกดูตามสายอาชีพได้ทันที พร้อมเพิ่มอันดับเศรษฐีเงิน (Gold), เศรษฐีเพชร และอันดับ PvP Kill แยกกันสูงสุด 50 อันดับ',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-lg border border-slate-800 bg-[#080c16] p-4 space-y-1"
                >
                  <div className="font-bold text-amber-300">{item.title}</div>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== PAGE 6: SERVER ADMIN MANAGEMENT ==================== */}
        {activePage === 'admin' && isAdminGoogle && (
          <AdminControlPanel onRuntimeRefresh={onRefreshData} />
        )}
      </main>

      <footer className="border-t border-slate-800/80 bg-[#060810] py-4 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShowStartScreen(true)}
              className="text-slate-300 hover:text-amber-300 cursor-pointer whitespace-nowrap"
            >
              หน้าเริ่มต้น
            </button>
            <span aria-hidden="true" className="text-slate-700">·</span>
            <button
              type="button"
              onClick={() => setShowTricksModal(true)}
              className="text-slate-300 hover:text-cyan-300 cursor-pointer whitespace-nowrap"
            >
              ทริคทั้งหมด
            </button>
            <span aria-hidden="true" className="text-slate-700">·</span>
            <button
              type="button"
              onClick={() => setShowTermsModal(true)}
              className="text-slate-300 hover:text-amber-300 cursor-pointer whitespace-nowrap"
            >
              ข้อตกลง
            </button>
          </div>
          <a
            href="https://www.fb.com/sova2519"
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-300 hover:text-amber-300 transition underline-offset-4 hover:underline whitespace-nowrap"
          >
            by thanawut khlueabkhunthod
          </a>
        </div>
      </footer>

      {tricksModalEl}
      {termsModalEl}
    </div>
  );
};
