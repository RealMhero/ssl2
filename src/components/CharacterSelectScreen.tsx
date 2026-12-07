import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_CHARACTER_SLOTS } from '../game/constants';
import { CharacterPreviewEngine, PreviewPoseMode } from '../game/previewEngine';
import {
  computeDerivedStats,
  getClassDef,
  getRecommendedUpgrades,
} from '../game/stats';
import { PlayerData, ServerId } from '../game/types';
import { ClassIcon } from './ClassIcon';

interface CharacterSelectScreenProps {
  accountName: string;
  serverId: ServerId;
  slots: (PlayerData | null)[];
  selectedSlot: number;
  onSelectSlot: (slotIndex: number) => void;
  onGoToCreate: (slotIndex: number) => void;
  onDeleteSlot: (slotIndex: number) => Promise<void>;
  onStartGame: (slotIndex: number) => void;
  onChangeServer: () => void;
  onBackToPortal: () => void;
  onImportLegacy?: (usernameOrEmail: string, password: string) => Promise<number>;
  resetNotice?: string | null;
  onDismissResetNotice?: () => void;
}

export const CharacterSelectScreen: React.FC<CharacterSelectScreenProps> = ({
  accountName,
  serverId,
  slots,
  selectedSlot,
  onSelectSlot,
  onGoToCreate,
  onDeleteSlot,
  onStartGame,
  onChangeServer,
  onBackToPortal,
  onImportLegacy,
  resetNotice,
  onDismissResetNotice,
}) => {
  const [pose, setPose] = useState<PreviewPoseMode>('idle');
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<number | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [importOpen, setImportOpen] = useState<boolean>(false);
  const [legacyUser, setLegacyUser] = useState<string>('');
  const [legacyPass, setLegacyPass] = useState<string>('');
  const [importMsg, setImportMsg] = useState<string>('');

  const previewRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CharacterPreviewEngine | null>(null);

  const activeChar = slots[selectedSlot] || null;
  const createdCount = slots.filter(Boolean).length;

  useEffect(() => {
    setConfirmDeleteSlot(null);
  }, [selectedSlot]);

  useEffect(() => {
    if (!previewRef.current) return;
    let eng: CharacterPreviewEngine | null = null;
    try {
      eng = new CharacterPreviewEngine(previewRef.current);
      engineRef.current = eng;
    } catch {
      engineRef.current = null;
    }
    return () => {
      if (eng) eng.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (activeChar) {
      const maxPlus = Math.max(...Object.values(activeChar.gear || { armor: 0 }));
      eng.setCharacter(activeChar.classId, activeChar.appearance, activeChar.fashion, maxPlus);
    }
  }, [activeChar]);

  const handlePose = (nextPose: PreviewPoseMode) => {
    setPose(nextPose);
    engineRef.current?.triggerPose(nextPose);
  };

  const handleConfirmDelete = async () => {
    if (confirmDeleteSlot === null) return;
    setBusy(true);
    try {
      await onDeleteSlot(confirmDeleteSlot);
      setConfirmDeleteSlot(null);
    } finally {
      setBusy(false);
    }
  };

  const derived = useMemo(
    () => (activeChar ? computeDerivedStats(activeChar, 0) : null),
    [activeChar]
  );
  const recommendation = useMemo(
    () => (activeChar ? getRecommendedUpgrades(activeChar) : null),
    [activeChar]
  );

  const activeCls = activeChar ? getClassDef(activeChar.classId) : null;
  const firstEmptySlot = slots.findIndex((s) => s === null);

  return (
    <div className="min-h-screen bg-[#070910] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-800/90 bg-[#090d18]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg border border-amber-400/40 bg-[#101627] flex items-center justify-center text-slate-100 shrink-0">
              <ClassIcon classId={activeChar?.classId || 'swordsman'} size={22} />
            </span>
            <div className="min-w-0">
              <div className="font-display text-base sm:text-lg font-bold text-amber-300 truncate">
                เลือกตัวละครเข้าสู่โลกเกม
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                บัญชี <strong className="text-slate-200">{accountName}</strong> · สร้างแล้ว{' '}
                <span className="font-mono-num">
                  {createdCount}/{MAX_CHARACTER_SLOTS}
                </span>{' '}
                ตัวละคร
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <button
              type="button"
              onClick={onChangeServer}
              className={`px-3 py-1.5 rounded-lg border font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                serverId === 'SL-2'
                  ? 'border-rose-500/50 bg-rose-950/60 text-rose-200 hover:bg-rose-900/70'
                  : 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/70'
              }`}
              title="เปลี่ยนเซิร์ฟเวอร์"
            >
              🌐 {serverId} (เปลี่ยน)
            </button>
            <button
              type="button"
              onClick={onBackToPortal}
              className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              หน้าแรก
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5 animate-panel-in">
        {resetNotice && (
          <div className="rounded-xl border border-amber-400/55 bg-amber-950/65 px-4 py-3 text-xs sm:text-sm text-amber-100 flex items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-2.5">
              <span className="text-lg shrink-0">🔄</span>
              <span>
                <strong>รีเซ็ตเซิร์ฟเวอร์ใหม่:</strong> {resetNotice} กรุณาสร้างตัวละครใหม่เพื่อเริ่มผจญภัยอีกครั้ง!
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
        {/* Step Breadcrumb */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-amber-400">
              ขั้นตอนที่ 3 จาก 4 · Select Character
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
              คลิกเลือกตัวละครของคุณ หรือกดช่องว่างเพื่อสร้างตัวใหม่
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onImportLegacy && (
              <button
                type="button"
                onClick={() => {
                  setImportMsg('');
                  setImportOpen((v) => !v);
                }}
                className="px-3.5 py-2 rounded-lg border border-cyan-500/50 bg-cyan-950/40 text-cyan-200 font-display font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 hover:bg-cyan-900/50 active:scale-95 transition cursor-pointer"
              >
                📥 ดึงตัวละครจากไอดีเดิม
              </button>
            )}
            {firstEmptySlot !== -1 && (
              <button
                type="button"
                onClick={() => onGoToCreate(firstEmptySlot)}
                className="px-4 py-2 rounded-lg border border-amber-400/60 bg-amber-500/15 text-amber-200 font-display font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 hover:bg-amber-500/25 active:scale-95 transition cursor-pointer"
              >
                ➕ สร้างตัวละครใหม่ (ช่องที่ {firstEmptySlot + 1})
              </button>
            )}
          </div>
        </div>

        {importOpen && onImportLegacy && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setImportMsg('');
              if (legacyUser.trim().length < 2 || legacyPass.length < 6) {
                setImportMsg('กรุณากรอกชื่อผู้ใช้และรหัสผ่านไอดีเดิมให้ครบถ้วน');
                return;
              }
              setBusy(true);
              try {
                const count = await onImportLegacy(legacyUser.trim(), legacyPass);
                if (count > 0) {
                  setImportMsg(`✅ ดึงข้อมูลตัวละคร ${count} ตัวเข้าสู่ระบบสำเร็จ!`);
                  setLegacyUser('');
                  setLegacyPass('');
                } else {
                  setImportMsg('ไม่พบข้อมูลตัวละครในไอดีเดิม หรือช่องตัวละครเต็มแล้ว');
                }
              } catch {
                setImportMsg('ชื่อผู้ใช้หรือรหัสผ่านของไอดีเดิมไม่ถูกต้อง');
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-xl border border-cyan-500/40 bg-[#0c1424] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">ชื่อบัญชีเดิม (Firebase)</label>
              <input
                type="text"
                value={legacyUser}
                onChange={(e) => setLegacyUser(e.target.value)}
                placeholder="Username เดิม"
                className="w-full px-3 py-2 rounded-lg bg-[#080c16] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">รหัสผ่านเดิม</label>
              <input
                type="password"
                value={legacyPass}
                onChange={(e) => setLegacyPass(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 rounded-lg bg-[#080c16] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="py-2 px-4 rounded-lg bg-cyan-500 text-slate-950 font-display font-bold text-xs hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'กำลังดึงข้อมูล...' : 'ดึงตัวละครเข้าช่องว่าง'}
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="py-2 px-4 rounded-lg border border-slate-700 bg-slate-800 text-slate-300 text-xs cursor-pointer"
            >
              ปิดหน้าต่าง
            </button>
            {importMsg && (
              <div className="sm:col-span-4 text-xs text-cyan-200">{importMsg}</div>
            )}
          </form>
        )}

        {/* 3 Character Slots */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {Array.from({ length: MAX_CHARACTER_SLOTS }).map((_, idx) => {
            const ch = slots[idx];
            const cls = ch ? getClassDef(ch.classId) : null;
            const selected = selectedSlot === idx;

            if (!ch) {
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onGoToCreate(idx)}
                  className="rounded-xl border border-dashed border-slate-700 hover:border-amber-400 bg-[#0b101d] hover:bg-[#11182c] p-4 text-left flex items-center justify-between gap-3 transition cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-lg border border-slate-700 group-hover:border-amber-400 bg-[#080c16] flex items-center justify-center text-xl text-amber-300 shrink-0">
                      ➕
                    </div>
                    <div className="min-w-0">
                      <div className="font-display font-bold text-sm text-slate-200 group-hover:text-amber-300">
                        ช่องที่ {idx + 1} · ว่าง
                      </div>
                      <div className="text-xs text-slate-400">กดเพื่อเข้าสู่หน้าสร้างตัวละคร</div>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-amber-300 whitespace-nowrap shrink-0">
                    สร้างตัว →
                  </span>
                </button>
              );
            }

            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectSlot(idx)}
                className={`rounded-xl border p-4 text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                  selected
                    ? 'border-amber-400 bg-[#121a2f] shadow-lg shadow-amber-500/10'
                    : 'border-slate-800 bg-[#0c111d] hover:border-slate-600'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-11 h-11 rounded-lg border bg-[#080c16] flex items-center justify-center text-slate-100 shrink-0"
                    style={{ borderColor: cls?.colorHex || '#f59e0b' }}
                  >
                    <ClassIcon classId={ch.classId} size={24} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm text-white truncate">
                      {ch.username}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      <span style={{ color: cls?.colorHex }}>{cls?.nameTh}</span> · Lv.
                      <span className="font-mono-num">{ch.lv}</span>
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono-num shrink-0">
                  <div className="text-xs font-bold text-cyan-300">CP {ch.cp.toLocaleString()}</div>
                  {selected && (
                    <div className="text-[10px] font-bold text-amber-300 mt-0.5">กำลังเลือก</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Main Workspace: Left 3D Preview · Right Stats & Play CTA */}
        <div className="flex-1 rounded-xl border border-slate-800 bg-[#0c111d] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[430px]">
          {/* Left 3D Turntable */}
          <div className="lg:col-span-6 relative bg-[#090d1a] flex flex-col border-b lg:border-b-0 lg:border-r border-slate-800 min-h-[290px]">
            <div className="px-4 py-2.5 border-b border-slate-800/70 bg-[#080c17] flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-white">
                  {activeChar ? activeChar.username : 'ยังไม่ได้เลือกตัวละคร'}
                </span>
                {activeCls && (
                  <>
                    <span className="text-slate-500">·</span>
                    <span className="font-semibold" style={{ color: activeCls.colorHex }}>
                      {activeCls.nameTh}
                    </span>
                  </>
                )}
              </div>
              <span className="text-[11px] text-slate-400">ลากหมุนตัวละคร 360°</span>
            </div>

            <div className="relative flex-1 w-full min-h-[240px]">
              <div
                ref={previewRef}
                className={`w-full h-full ${activeChar ? 'block' : 'hidden'}`}
              />
              {!activeChar && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-4">
                  <div className="text-4xl">🛡️</div>
                  <div>
                    <div className="font-display text-lg font-bold text-white">
                      ยังไม่มีตัวละครในช่องที่ {selectedSlot + 1}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      กดปุ่มด้านล่างเพื่อเข้าสู่หน้าสร้างตัวละครและเลือกสายอาชีพของคุณ
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onGoToCreate(selectedSlot)}
                    className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-sm hover:brightness-110 transition cursor-pointer"
                  >
                    ➕ ไปหน้าสร้างตัวละคร
                  </button>
                </div>
              )}
            </div>

            {activeChar && (
              <div className="px-3 py-2.5 border-t border-slate-800/70 bg-[#080c17] flex items-center justify-center gap-1.5">
                {(
                  [
                    { id: 'idle', label: 'ยืนสงบ' },
                    { id: 'run', label: 'วิ่งออกศึก' },
                    { id: 'attack', label: 'คอมโบ' },
                    { id: 'skill', label: 'ร่ายสกิล' },
                  ] as { id: PreviewPoseMode; label: string }[]
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePose(p.id)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold border transition cursor-pointer ${
                      pose === p.id
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Character Detail + Enter World CTA */}
          <div className="lg:col-span-6 p-5 sm:p-6 flex flex-col justify-between gap-5 bg-[#0d1323]">
            {activeChar && activeCls && derived ? (
              <>
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold" style={{ color: activeCls.colorHex }}>
                        {activeCls.nameTh} · {activeCls.roleTh}
                      </div>
                      <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
                        {activeChar.username}
                      </h2>
                      <div className="text-xs text-slate-400 mt-0.5">
                        อาวุธประจำตัว: {activeCls.weaponTh}
                      </div>
                    </div>
                    <div className="text-right font-mono-num shrink-0">
                      <div className="text-xl font-bold text-amber-300">Lv.{activeChar.lv}</div>
                      <div className="text-xs text-cyan-300">
                        CP {activeChar.cp.toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { label: 'ATK', val: derived.atk.toLocaleString() },
                      { label: 'DEF', val: derived.def.toLocaleString() },
                      { label: 'Max HP', val: derived.maxHp.toLocaleString() },
                      { label: 'โบนัสสกิล', val: `+${derived.skillDmgBonusPct}%` },
                      { label: 'หลบ / EVA', val: `${derived.dodgePoints.toLocaleString()} (${derived.evaRate}%)` },
                      { label: 'ลดคูลดาวน์', val: `${derived.cdrPct}% / 100%` },
                    ].map((s) => (
                      <div
                        key={s.label}
                        className="rounded-lg border border-slate-800 bg-[#080c16] px-3 py-2"
                      >
                        <div className="text-[10px] text-slate-400">{s.label}</div>
                        <div className="font-mono-num text-sm font-bold text-slate-100">
                          {s.val}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#080c16] px-4 py-2.5 flex items-center justify-between text-xs font-mono-num">
                    <span className="text-amber-300">💰 {activeChar.gold.toLocaleString()} G</span>
                    <span className="text-cyan-300">💎 {activeChar.st.toLocaleString()} เพชร</span>
                    <span className="text-rose-300">🧪 {activeChar.pot}</span>
                  </div>

                  {recommendation && (
                    <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-4 py-3 text-xs text-slate-300 leading-relaxed">
                      <span className="font-bold text-cyan-300">💡 แนะนำการปั้นตัว: </span>
                      {recommendation.statAdvice}
                    </div>
                  )}

                  {/* Delete character */}
                  <div>
                    {confirmDeleteSlot === selectedSlot ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/50 bg-rose-950/60 p-3 text-xs">
                        <span className="text-rose-200 font-semibold">
                          ยืนยันลบตัวละคร {activeChar.username}?
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleConfirmDelete}
                            className="px-3 py-1 rounded-md bg-rose-600 text-white font-bold cursor-pointer"
                          >
                            ลบทันที
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSlot(null)}
                            className="px-3 py-1 rounded-md bg-slate-800 text-slate-200 cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSlot(selectedSlot)}
                        className="text-xs text-slate-500 hover:text-rose-300 transition cursor-pointer"
                      >
                        🗑️ ลบตัวละครในช่องนี้
                      </button>
                    )}
                  </div>
                </div>

                {/* Big Clear Enter Game Button */}
                <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onChangeServer}
                    className="px-4 py-3 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 font-display font-bold text-xs sm:text-sm hover:border-slate-500 whitespace-nowrap shrink-0 transition cursor-pointer"
                  >
                    ← เปลี่ยนเซิร์ฟเวอร์
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartGame(selectedSlot)}
                    className="flex-1 py-3.5 px-6 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-display font-bold text-base hover:brightness-110 active:scale-95 transition cursor-pointer shadow-lg shadow-emerald-500/20"
                  >
                    🚀 เริ่มเข้าสู่เกม ({serverId}) →
                  </button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-4 py-10">
                <div className="text-4xl">✨</div>
                <div>
                  <h3 className="font-display text-xl font-bold text-white">
                    พร้อมสร้างนักผจญภัยใหม่หรือยัง?
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm">
                    1 ไอดีสามารถสร้างได้สูงสุด {MAX_CHARACTER_SLOTS} ตัวละคร เลือกได้ทั้งสายดาบ เวทย์มนตร์ และนักฆ่าเงา
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onGoToCreate(selectedSlot)}
                  className="px-6 py-3 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-sm hover:brightness-110 active:scale-95 transition cursor-pointer"
                >
                  ➕ สร้างตัวละครในช่องที่ {selectedSlot + 1}
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
