import React, { useEffect, useRef, useState } from 'react';
import {
  ACCENT_COLORS,
  CLASSES,
  HAIR_COLORS,
  SKIN_TONES,
  SKL_UNLOCK,
} from '../game/constants';
import { CharacterPreviewEngine, PreviewPoseMode } from '../game/previewEngine';
import {
  defaultAppearance,
  defaultPlayerData,
  getClassDef,
  sanitizeUsername,
} from '../game/stats';
import { CharacterAppearance, ClassId, PlayerData, ServerId } from '../game/types';
import { ClassIcon } from './ClassIcon';

interface CharacterCreateScreenProps {
  accountName: string;
  serverId: ServerId;
  slotIndex: number;
  onCreateSave: (slotIndex: number, charData: PlayerData) => Promise<void>;
  onCancelBack: () => void;
}

const HAIR_STYLE_LABELS = ['มาตรฐาน', 'ปัดข้าง', 'แหลมคม'];
const CLASS_LIST: ClassId[] = ['swordsman', 'mage', 'assassin'];

export const CharacterCreateScreen: React.FC<CharacterCreateScreenProps> = ({
  accountName,
  serverId,
  slotIndex,
  onCreateSave,
  onCancelBack,
}) => {
  const [stepTab, setStepTab] = useState<'class' | 'style'>('class');
  const [pose, setPose] = useState<PreviewPoseMode>('idle');
  const [name, setName] = useState<string>(() => {
    const base = sanitizeUsername(accountName || 'นักผจญภัย').slice(0, 12);
    return slotIndex > 0 ? `${base}_${slotIndex + 1}` : base;
  });
  const [classId, setClassId] = useState<ClassId>(
    slotIndex === 1 ? 'mage' : slotIndex === 2 ? 'assassin' : 'swordsman'
  );
  const [appearance, setAppearance] = useState<CharacterAppearance>(() =>
    defaultAppearance(slotIndex === 1 ? 'mage' : slotIndex === 2 ? 'assassin' : 'swordsman')
  );
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState('');

  const previewRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CharacterPreviewEngine | null>(null);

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
    engineRef.current?.setCharacter(classId, appearance, 'f0', 0);
  }, [classId, appearance]);

  const handleClassPick = (cls: ClassId) => {
    setClassId(cls);
    setAppearance(defaultAppearance(cls));
    setPose('attack');
    engineRef.current?.triggerPose('attack');
  };

  const handlePose = (nextPose: PreviewPoseMode) => {
    setPose(nextPose);
    engineRef.current?.triggerPose(nextPose);
  };

  const handleSubmitCreate = async () => {
    const clean = sanitizeUsername(name);
    if (clean.length < 2) {
      setStepTab('class');
      setFormErr('กรุณาตั้งชื่อตัวละครอย่างน้อย 2 ตัวอักษร');
      return;
    }
    setBusy(true);
    setFormErr('');
    try {
      const fresh = defaultPlayerData(clean, classId, appearance, slotIndex);
      await onCreateSave(slotIndex, fresh);
    } catch {
      setFormErr('บันทึกตัวละครไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      setBusy(false);
    }
  };

  const activeCls = getClassDef(classId);

  return (
    <div className="min-h-screen bg-[#070910] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-800/90 bg-[#090d18]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onCancelBack}
              className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 text-xs font-semibold text-slate-200 hover:border-amber-400 whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              ← กลับหน้าเลือกตัวละคร
            </button>
            <div className="min-w-0">
              <div className="font-display text-base sm:text-lg font-bold text-amber-300 truncate">
                สร้างตัวละครใหม่ (ช่องที่ {slotIndex + 1})
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                เซิร์ฟเวอร์ที่เลือก: <strong className="text-slate-200">{serverId}</strong>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5 animate-panel-in">
        <div className="rounded-xl border border-slate-800 bg-[#0c111d] overflow-hidden grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-[500px]">
          {/* Left: Full 3D Interactive Spotlight */}
          <div className="lg:col-span-6 relative bg-[#090d1a] flex flex-col border-b lg:border-b-0 lg:border-r border-slate-800 min-h-[300px]">
            <div className="px-4 py-2.5 border-b border-slate-800/70 bg-[#080c17] flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-white">{name || 'ตัวละครใหม่'}</span>
                <span className="text-slate-500">·</span>
                <span className="font-semibold" style={{ color: activeCls.colorHex }}>
                  {activeCls.nameTh}
                </span>
              </div>
              <span className="text-[11px] text-slate-400">ลากหมุนดูโมเดล 360°</span>
            </div>

            <div ref={previewRef} className="flex-1 w-full min-h-[260px]" />

            <div className="px-3 py-2.5 border-t border-slate-800/70 bg-[#080c17] flex items-center justify-center gap-1.5">
              {(
                [
                  { id: 'idle', label: 'ยืนสงบ' },
                  { id: 'run', label: 'วิ่งออกศึก' },
                  { id: 'attack', label: 'ท่าโจมตี' },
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
          </div>

          {/* Right: Step Tabs (Class & Name / Appearance) */}
          <div className="lg:col-span-6 p-5 sm:p-6 flex flex-col justify-between gap-4 bg-[#0d1323]">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#080c16] border border-slate-800">
                <button
                  type="button"
                  onClick={() => setStepTab('class')}
                  className={`py-2 rounded-md text-xs sm:text-sm font-bold cursor-pointer transition ${
                    stepTab === 'class'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  1. ตั้งชื่อ & เลือกสายอาชีพ
                </button>
                <button
                  type="button"
                  onClick={() => setStepTab('style')}
                  className={`py-2 rounded-md text-xs sm:text-sm font-bold cursor-pointer transition ${
                    stepTab === 'style'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  2. ปรับแต่งหน้าตา & ชุด
                </button>
              </div>

              {stepTab === 'class' ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                      ชื่อตัวละคร (2–16 ตัวอักษร)
                    </label>
                    <input
                      type="text"
                      maxLength={16}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="กรอกชื่อตัวละครของคุณ"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#080c16] border border-slate-700 text-slate-100 text-sm font-semibold focus:outline-none focus:border-amber-400 transition"
                    />
                  </div>

                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-slate-400">
                      เลือกสายอาชีพ ({SKL_UNLOCK.length} สกิลและท่าทางเฉพาะตัว)
                    </div>
                    {CLASS_LIST.map((cid) => {
                      const cls = CLASSES[cid];
                      const active = classId === cid;
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => handleClassPick(cid)}
                          className={`w-full text-left rounded-lg p-3.5 border transition cursor-pointer ${
                            active
                              ? 'border-amber-400 bg-slate-800/90 shadow-lg shadow-amber-500/5'
                              : 'border-slate-800 bg-[#080c16] hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-3">
                              <span className="w-10 h-10 rounded-lg border border-slate-700 bg-[#0d1424] flex items-center justify-center text-slate-100 shrink-0">
                                <ClassIcon classId={cid} size={24} />
                              </span>
                              <div>
                                <div className="font-bold text-slate-100 text-sm">{cls.nameTh}</div>
                                <div className="text-[11px] font-medium" style={{ color: cls.colorHex }}>
                                  {cls.roleTh} · {cls.weaponTh}
                                </div>
                              </div>
                            </div>
                            <div className="font-mono-num text-[11px] text-slate-400 text-right shrink-0">
                              STR {cls.baseStats.str} · AGI {cls.baseStats.agi} · INT{' '}
                              {cls.baseStats.acc}
                            </div>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                            {cls.descriptionTh}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-800 bg-[#080c16] p-4 space-y-4">
                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-2">สีผิว</div>
                    <div className="flex flex-wrap gap-2.5">
                      {SKIN_TONES.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          title={t.label}
                          onClick={() => setAppearance((a) => ({ ...a, skinTone: t.hex }))}
                          className={`w-8 h-8 rounded-lg border-2 cursor-pointer transition ${
                            appearance.skinTone === t.hex ? 'border-amber-400 scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: t.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-2">สีผม</div>
                    <div className="flex flex-wrap gap-2.5">
                      {HAIR_COLORS.map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          title={h.label}
                          onClick={() => setAppearance((a) => ({ ...a, hairColor: h.hex }))}
                          className={`w-8 h-8 rounded-lg border-2 cursor-pointer transition ${
                            appearance.hairColor === h.hex ? 'border-amber-400 scale-110' : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: h.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-2">ทรงผม</div>
                    <div className="grid grid-cols-3 gap-2">
                      {HAIR_STYLE_LABELS.map((lbl, idx) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => setAppearance((a) => ({ ...a, hairStyle: idx }))}
                          className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                            appearance.hairStyle === idx
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-700 bg-slate-800 text-slate-300'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-300 mb-2">
                      สีชุดเกราะ & ผ้าคลุม
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {ACCENT_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          title={c.label}
                          onClick={() => setAppearance((a) => ({ ...a, accentColor: c.hex }))}
                          className={`w-8 h-8 rounded-lg border-2 cursor-pointer transition ${
                            appearance.accentColor === c.hex
                              ? 'border-amber-400 scale-110'
                              : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {formErr && (
                <div className="text-xs text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-lg px-3 py-2">
                  {formErr}
                </div>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onCancelBack}
                className="px-4 py-3 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 font-display font-bold text-xs sm:text-sm hover:border-slate-500 whitespace-nowrap shrink-0 transition cursor-pointer"
              >
                ← ยกเลิก
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSubmitCreate}
                className="flex-1 py-3.5 px-6 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-sm sm:text-base hover:brightness-110 disabled:opacity-50 active:scale-95 transition cursor-pointer"
              >
                {busy ? 'กำลังสร้างตัวละคร...' : '✅ สร้างตัวละครนี้ & กลับไปหน้าเลือกตัว →'}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
