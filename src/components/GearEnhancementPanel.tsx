import React, { useMemo, useState } from 'react';
import { GEAR_PARTS, MAX_ENHANCE, RATE, WC } from '../game/constants';
import {
  calcGearPartStatsAtLevel,
  GearPartStats,
  getGearBonuses,
  getGearEnhanceAllStatBonusForPart,
  getGearEnhanceStepAllStatGainForPart,
  getRecommendedUpgrades,
} from '../game/stats';
import { GearPartDef, GearSlotKey, PlayerData } from '../game/types';

export interface GearEnhancementResult {
  part: GearPartDef;
  prevLv: number;
  nextLv: number;
  success: boolean;
  downgraded: boolean;
}

interface GearEnhancementPanelProps {
  player: PlayerData;
  onEnhance: (part: GearPartDef) => GearEnhancementResult | void;
  onNotify?: (msg: string) => void;
}

function tierColorHex(lv: number): string {
  const raw = WC[Math.min(WC.length - 1, Math.max(0, lv))];
  return `#${raw.toString(16).padStart(6, '0')}`;
}

function tierLabel(lv: number): string {
  if (lv >= 15) return 'MYTHIC +15';
  if (lv >= 11) return 'RADIANT +11';
  if (lv >= 7) return 'MASTER +7';
  if (lv >= 4) return 'RARE +4';
  if (lv >= 1) return 'ENHANCED';
  return 'BASE +0';
}

interface StatDisplayRow {
  label: string;
  cur: number;
  nxt: number;
  suffix?: string;
  accent?: boolean;
}

function buildStatRows(
  key: GearSlotKey,
  cur: GearPartStats,
  nxt: GearPartStats,
  nextStepAllStat: number
): StatDisplayRow[] {
  const rows: StatDisplayRow[] = [];
  if (key !== 'necklace') {
    rows.push({
      label: 'ALL STATS',
      cur: cur.allStat,
      nxt: cur.allStat + nextStepAllStat,
      accent: true,
    });
  }
  if (cur.atk > 0 || nxt.atk > 0) rows.push({ label: 'ATK', cur: cur.atk, nxt: nxt.atk });
  if (cur.def > 0 || nxt.def > 0) rows.push({ label: 'DEF', cur: cur.def, nxt: nxt.def });
  if (cur.maxHp > 0 || nxt.maxHp > 0) rows.push({ label: 'Max HP', cur: cur.maxHp, nxt: nxt.maxHp });
  if (cur.acc > 0 || nxt.acc > 0) rows.push({ label: 'แม่นยำ (ACC)', cur: cur.acc, nxt: nxt.acc });
  if (cur.eva > 0 || nxt.eva > 0) rows.push({ label: 'หลบหลีก (EVA)', cur: cur.eva, nxt: nxt.eva });
  if (cur.critRate > 0 || nxt.critRate > 0) {
    rows.push({ label: 'คริติคอล (Crit Rate)', cur: cur.critRate, nxt: nxt.critRate, suffix: '%' });
  }
  if (cur.critDmgPct > 0 || nxt.critDmgPct > 0) {
    rows.push({ label: 'ดาเมจคริ (Crit DMG)', cur: cur.critDmgPct, nxt: nxt.critDmgPct, suffix: '%' });
  }
  if (cur.skillDmgPct > 0 || nxt.skillDmgPct > 0) {
    rows.push({ label: 'โบนัสสกิล', cur: cur.skillDmgPct, nxt: nxt.skillDmgPct, suffix: '%' });
  }
  if (cur.armorPenPct > 0 || nxt.armorPenPct > 0) {
    rows.push({ label: 'เจาะเกราะ', cur: cur.armorPenPct, nxt: nxt.armorPenPct, suffix: '%' });
  }
  return rows;
}

const GearItemThumb: React.FC<{
  part: GearPartDef;
  sizeClass?: string;
  iconTextClass?: string;
}> = ({ part, sizeClass = 'w-10 h-10', iconTextClass = 'text-xl' }) => {
  const [failed, setFailed] = useState(false);
  if (!part.imageUrl || failed) {
    return (
      <span className={`${sizeClass} flex items-center justify-center ${iconTextClass} select-none`}>
        {part.icon}
      </span>
    );
  }
  return (
    <img
      src={part.imageUrl}
      alt={part.name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)] select-none pointer-events-none`}
    />
  );
};

export const GearEnhancementPanel: React.FC<GearEnhancementPanelProps> = ({
  player,
  onEnhance,
  onNotify,
}) => {
  const recommendation = useMemo(() => getRecommendedUpgrades(player), [player]);
  const [selectedKey, setSelectedKey] = useState<GearSlotKey>(
    () => recommendation.bestGearUpgrade?.key || 'weapon'
  );
  const [lastResult, setLastResult] = useState<GearEnhancementResult | null>(null);
  const [pendingConfirmPart, setPendingConfirmPart] = useState<GearPartDef | null>(null);

  const partMap = useMemo(() => {
    const m = {} as Record<GearSlotKey, GearPartDef>;
    GEAR_PARTS.forEach((p) => {
      m[p.key] = p;
    });
    return m;
  }, []);

  const selectedPart = partMap[selectedKey] || GEAR_PARTS[0];
  const totalBonuses = useMemo(() => getGearBonuses(player), [player]);

  const curLv = player.gear[selectedPart.key] || 0;
  const isMax = curLv >= MAX_ENHANCE;
  const nextLv = Math.min(MAX_ENHANCE, curLv + 1);
  const curStats = calcGearPartStatsAtLevel(selectedPart.key, curLv);
  const nextStats = calcGearPartStatsAtLevel(selectedPart.key, nextLv);
  const nextStepAllStatGain = isMax
    ? 0
    : getGearEnhanceStepAllStatGainForPart(selectedPart.key, nextLv);
  const statRows = buildStatRows(selectedPart.key, curStats, nextStats, nextStepAllStatGain);

  const goldCost = 80 * (curLv + 1) * (curLv + 1);
  const stoneCost = 1 + Math.floor(curLv / 2);
  const successRate = RATE[Math.min(RATE.length - 1, curLv)];
  const canAfford = !isMax && player.gold >= goldCost && player.st >= stoneCost;

  const executeEnhance = (part: GearPartDef) => {
    const lv = player.gear[part.key] || 0;
    if (lv >= MAX_ENHANCE) {
      onNotify?.('อุปกรณ์ชิ้นนี้ตีบวกเต็ม +15 แล้ว');
      return;
    }
    const gCost = 80 * (lv + 1) * (lv + 1);
    const sCost = 1 + Math.floor(lv / 2);
    if (player.gold < gCost || player.st < sCost) {
      onNotify?.(`ทรัพยากรไม่พอ (ต้องการ ${gCost.toLocaleString()}G และ 💎${sCost})`);
      return;
    }
    const res = onEnhance(part);
    if (res) {
      setLastResult(res);
    }
  };

  const triggerEnhance = (part: GearPartDef) => {
    const lv = player.gear[part.key] || 0;
    if (lv >= MAX_ENHANCE) {
      onNotify?.('อุปกรณ์ชิ้นนี้ตีบวกเต็ม +15 แล้ว');
      return;
    }
    const gCost = 80 * (lv + 1) * (lv + 1);
    const sCost = 1 + Math.floor(lv / 2);
    if (player.gold < gCost || player.st < sCost) {
      onNotify?.(`ทรัพยากรไม่พอ (ต้องการ ${gCost.toLocaleString()}G และ 💎${sCost})`);
      return;
    }
    if (lv >= 7) {
      setPendingConfirmPart(part);
      return;
    }
    executeEnhance(part);
  };

  const confirmLv = pendingConfirmPart ? player.gear[pendingConfirmPart.key] || 0 : 0;
  const confirmGold = 80 * (confirmLv + 1) * (confirmLv + 1);
  const confirmStones = 1 + Math.floor(confirmLv / 2);
  const confirmRate = RATE[Math.min(RATE.length - 1, confirmLv)];

  const renderSlotButton = (key: GearSlotKey, badgeSide: 'left' | 'right' | 'top' = 'right') => {
    const part = partMap[key];
    if (!part) return null;
    const lv = player.gear[key] || 0;
    const isSelected = selectedKey === key;
    const isRec = recommendation.bestGearUpgrade?.key === key;
    const color = tierColorHex(lv);

    return (
      <button
        key={key}
        type="button"
        onClick={() => {
          setSelectedKey(key);
          setPendingConfirmPart(null);
        }}
        className={`group relative flex items-center gap-2 rounded-xl border p-1.5 sm:p-2 transition-all cursor-pointer w-full text-left ${
          isSelected
            ? 'bg-gradient-to-br from-[#1b243c] to-[#0e1526] border-amber-400 shadow-[0_0_16px_rgba(245,185,66,0.28)] scale-[1.02]'
            : 'bg-[#090e1c]/95 border-slate-700/80 hover:border-slate-500 hover:bg-[#10182c]'
        }`}
        style={!isSelected && lv > 0 ? { borderColor: `${color}66` } : undefined}
      >
        <div
          className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-lg border flex items-center justify-center shrink-0 overflow-hidden bg-[#060913]"
          style={{
            borderColor: lv > 0 ? color : '#334155',
            boxShadow: lv >= 11 ? `0 0 12px ${color}45` : undefined,
          }}
        >
          <GearItemThumb part={part} sizeClass="w-9 h-9 sm:w-10 sm:h-10" iconTextClass="text-xl" />
          <span
            className="absolute bottom-0 right-0 px-1 py-0.2 rounded-tl text-[9px] font-mono-num font-extrabold bg-[#050811]/90 leading-tight"
            style={{ color: lv > 0 ? color : '#94a3b8' }}
          >
            +{lv}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="font-bold text-xs text-slate-100 truncate">{part.name}</span>
            {isRec && (
              <span
                className="text-[9px] font-bold text-cyan-300 bg-cyan-950/80 border border-cyan-500/40 px-1 rounded shrink-0"
                title="แนะนำตีบวก"
              >
                ★
              </span>
            )}
          </div>
          <div className="text-[10px] font-mono-num text-slate-400 truncate mt-0.5">
            {key === 'necklace'
              ? `เจาะเกราะ +${lv}% · สกิล +${lv}%`
              : `All +${getGearEnhanceAllStatBonusForPart(key, lv)}`}
          </div>
        </div>

        {badgeSide === 'top' && isSelected && (
          <span className="sr-only">เลือกอยู่</span>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Currency & Total Gear Power Header */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-[#080c16] p-3 text-xs">
        <div className="flex items-center justify-between sm:justify-start sm:gap-2">
          <span className="text-slate-400">ทองที่มี</span>
          <span className="font-mono-num font-bold text-amber-300 text-sm">
            💰 {player.gold.toLocaleString()} G
          </span>
        </div>
        <div className="flex items-center justify-between sm:justify-start sm:gap-2">
          <span className="text-slate-400">เพชร</span>
          <span className="font-mono-num font-bold text-cyan-300 text-sm">
            💎 {player.st.toLocaleString()} ชิ้น
          </span>
        </div>
        <div className="flex items-center justify-between sm:justify-end sm:gap-2">
          <span className="text-slate-400">พลังตีบวกรวม 7 ชิ้น</span>
          <span className="font-mono-num font-bold text-emerald-300 text-sm">
            +{totalBonuses.totalPlus} / +{MAX_ENHANCE * GEAR_PARTS.length}
          </span>
        </div>
      </div>

      {/* Main Layout: Human Silhouette Left + Enhancement Forge Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        {/* LEFT: Interactive Human Silhouette Equipment Diagram */}
        <div className="lg:col-span-5 rounded-xl border border-slate-700/80 bg-[radial-gradient(circle_at_50%_46%,rgba(30,45,78,0.42),rgba(6,10,20,0.98)_76%)] p-3 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div>
              <div className="text-xs font-bold text-amber-300 tracking-wide">
                🧍 อุปกรณ์สวมใส่ 7 ชิ้น (คลิกเพื่อตีบวก)
              </div>
              <div className="text-[10px] text-slate-400">
                เลือกชิ้นส่วนบนโครงร่างมนุษย์เพื่อเสริมพลัง +1 ถึง +15
              </div>
            </div>
            <span className="font-mono-num text-[11px] font-bold text-cyan-300 bg-cyan-950/60 border border-cyan-500/35 px-2 py-0.5 rounded">
              +{totalBonuses.totalPlus}
            </span>
          </div>

          {/* Top Center: Helm */}
          <div className="max-w-[190px] w-full mx-auto mb-2 z-10">
            {renderSlotButton('helm', 'top')}
          </div>

          {/* 3-Column Anatomical Core: Left Gear | SVG Silhouette | Right Gear */}
          <div className="relative grid grid-cols-[minmax(0,1fr)_96px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_116px_minmax(0,1fr)] items-center gap-1.5 sm:gap-2 my-auto py-1">
            {/* Left Side: Weapon, Arms, Ring */}
            <div className="space-y-2.5 z-10">
              {renderSlotButton('weapon', 'left')}
              {renderSlotButton('arms', 'left')}
              {renderSlotButton('ring', 'left')}
            </div>

            {/* Center: Stylized Anatomical Human Silhouette SVG + Active Part Indicator Nodes */}
            <div className="relative flex items-center justify-center h-[230px] sm:h-[250px] select-none pointer-events-none">
              <svg
                viewBox="0 0 160 280"
                className="w-full h-full drop-shadow-[0_0_16px_rgba(56,189,248,0.16)]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="bodyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1e293b" stopOpacity="0.92" />
                    <stop offset="55%" stopColor="#0f172a" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#090d18" stopOpacity="0.95" />
                  </linearGradient>
                  <linearGradient id="runeRing" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#f5b942" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.45" />
                  </linearGradient>
                </defs>

                {/* Floor Magic Rune Circle */}
                <ellipse
                  cx="80"
                  cy="258"
                  rx="56"
                  ry="12"
                  fill="none"
                  stroke="url(#runeRing)"
                  strokeWidth="1.3"
                  strokeDasharray="4 3"
                />
                <ellipse
                  cx="80"
                  cy="258"
                  rx="40"
                  ry="7"
                  fill="rgba(56,189,248,0.08)"
                  stroke="rgba(245,185,66,0.3)"
                  strokeWidth="0.9"
                />

                {/* Leader Lines from Body Joints to Gear Columns */}
                <line x1="65" y1="26" x2="80" y2="8" stroke={selectedKey === 'helm' ? '#f5b942' : '#334155'} strokeWidth="1.2" strokeDasharray="2 2" />
                <line x1="20" y1="95" x2="4" y2="62" stroke={selectedKey === 'weapon' ? '#f5b942' : '#334155'} strokeWidth="1.2" strokeDasharray="2 2" />
                <line x1="34" y1="112" x2="4" y2="132" stroke={selectedKey === 'arms' ? '#f5b942' : '#334155'} strokeWidth="1.2" strokeDasharray="2 2" />
                <line x1="25" y1="148" x2="4" y2="205" stroke={selectedKey === 'ring' ? '#f5b942' : '#334155'} strokeWidth="1.2" strokeDasharray="2 2" />
                <line x1="88" y1="58" x2="156" y2="55" stroke={selectedKey === 'necklace' ? '#f5b942' : '#334155'} strokeWidth="1.2" strokeDasharray="2 2" />
                <line x1="94" y1="92" x2="156" y2="132" stroke={selectedKey === 'armor' ? '#f5b942' : '#334155'} strokeWidth="1.2" strokeDasharray="2 2" />
                <line x1="100" y1="206" x2="156" y2="208" stroke={selectedKey === 'legs' ? '#f5b942' : '#334155'} strokeWidth="1.2" strokeDasharray="2 2" />

                {/* Human Head & Neck */}
                <ellipse cx="80" cy="34" rx="16" ry="19" fill="url(#bodyFill)" stroke="#475569" strokeWidth="1.4" />
                <path d="M72 51 L88 51 L91 61 L69 61 Z" fill="url(#bodyFill)" stroke="#475569" strokeWidth="1.1" />

                {/* Shoulders, Torso & Waist */}
                <path
                  d="M44 74 Q54 60 80 60 Q106 60 116 74 L106 112 L101 144 L59 144 L54 112 Z"
                  fill="url(#bodyFill)"
                  stroke="#475569"
                  strokeWidth="1.4"
                />

                {/* Left Arm & Hand (Weapon / Arms / Ring side) */}
                <path
                  d="M44 74 Q32 82 28 106 L22 142 Q21 152 28 153 Q34 152 36 142 L43 108 L49 85 Z"
                  fill="url(#bodyFill)"
                  stroke="#475569"
                  strokeWidth="1.3"
                />

                {/* Right Arm & Hand */}
                <path
                  d="M116 74 Q128 82 132 106 L138 142 Q139 152 132 153 Q126 152 124 142 L117 108 L111 85 Z"
                  fill="url(#bodyFill)"
                  stroke="#475569"
                  strokeWidth="1.3"
                />

                {/* Pelvis & Legs */}
                <path
                  d="M59 144 L101 144 L105 164 L98 214 L102 252 L88 255 L82 212 L80 168 L78 212 L72 255 L58 252 L62 214 L55 164 Z"
                  fill="url(#bodyFill)"
                  stroke="#475569"
                  strokeWidth="1.4"
                />

                {/* Chest Core Linework */}
                <path d="M62 76 L80 86 L98 76 M80 62 L80 138" stroke="rgba(148,163,184,0.28)" strokeWidth="1" fill="none" />

                {/* Anatomical Glow Nodes */}
                {[
                  { k: 'helm' as GearSlotKey, cx: 80, cy: 26 },
                  { k: 'necklace' as GearSlotKey, cx: 80, cy: 58 },
                  { k: 'armor' as GearSlotKey, cx: 80, cy: 92 },
                  { k: 'weapon' as GearSlotKey, cx: 24, cy: 100 },
                  { k: 'arms' as GearSlotKey, cx: 36, cy: 112 },
                  { k: 'ring' as GearSlotKey, cx: 27, cy: 147 },
                  { k: 'legs' as GearSlotKey, cx: 95, cy: 205 },
                ].map((node) => {
                  const active = selectedKey === node.k;
                  const lv = player.gear[node.k] || 0;
                  const c = active ? '#f5b942' : lv > 0 ? tierColorHex(lv) : '#64748b';
                  return (
                    <g key={node.k}>
                      {active && (
                        <circle cx={node.cx} cy={node.cy} r="9" fill={c} fillOpacity="0.22" />
                      )}
                      <circle
                        cx={node.cx}
                        cy={node.cy}
                        r={active ? 4.8 : 3.4}
                        fill={c}
                        stroke="#050811"
                        strokeWidth="1.2"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Right Side: Necklace, Armor, Legs */}
            <div className="space-y-2.5 z-10">
              {renderSlotButton('necklace', 'right')}
              {renderSlotButton('armor', 'right')}
              {renderSlotButton('legs', 'right')}
            </div>
          </div>

          {/* Total Cumulative 7-Piece Bonus Summary Strip */}
          <div className="mt-2.5 pt-2 border-t border-slate-800/90 flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-mono-num">
            <span className="px-2 py-0.5 rounded bg-[#0c1324] border border-slate-800 text-cyan-300">
              All +{totalBonuses.allStatB}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#0c1324] border border-slate-800 text-amber-200">
              ATK +{totalBonuses.atkB}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#0c1324] border border-slate-800 text-slate-200">
              DEF +{totalBonuses.defB}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#0c1324] border border-slate-800 text-rose-300">
              HP +{totalBonuses.hpB}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#0c1324] border border-slate-800 text-emerald-300">
              สกิล +{totalBonuses.skillDmgPctB}%
            </span>
            <span className="px-2 py-0.5 rounded bg-[#0c1324] border border-slate-800 text-purple-300">
              เจาะเกราะ +{totalBonuses.armorPenPctB}%
            </span>
          </div>
        </div>

        {/* RIGHT: Selected Gear Forge & +1..+15 Upgrade Card */}
        <div className="lg:col-span-7 rounded-xl border border-slate-700/80 bg-[#0a1020] p-4 flex flex-col justify-between space-y-3.5">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="w-14 h-14 rounded-xl border-2 flex items-center justify-center bg-[#060913] shrink-0 overflow-hidden"
                  style={{
                    borderColor: tierColorHex(curLv),
                    boxShadow: curLv >= 7 ? `0 0 18px ${tierColorHex(curLv)}35` : undefined,
                  }}
                >
                  <GearItemThumb part={selectedPart} sizeClass="w-11 h-11" iconTextClass="text-3xl" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-display text-lg font-bold text-white">
                      {selectedPart.name}
                    </h4>
                    <span
                      className="font-mono-num text-sm font-bold"
                      style={{ color: tierColorHex(curLv) }}
                    >
                      +{curLv}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400">
                      · {tierLabel(curLv)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {curLv >= 7 && !isMax
                      ? '⚠️ ตั้งแต่ +7 ขึ้นไป หากล้มเหลวระดับจะลดลง 1 ขั้น (ต้องกดยืนยัน)'
                      : isMax
                      ? '✨ ตีบวกระดับสูงสุด +15 และเปิดพลังเต็มพิกัดแล้ว'
                      : '✅ ช่วงปลอดภัย (+1 ถึง +7 ล้มเหลวระดับไม่ลด)'}
                  </div>
                  <div className="text-[11px] font-mono-num text-cyan-300 mt-0.5">
                    {curLv >= 11
                      ? '⚔️ ออร่าและเอฟเฟคสายฟ้าอาวุธทำงานอยู่ (+11 ถึง +15)'
                      : '✨ ตีบวก +11/+15 เพื่อปลดล็อกเอฟเฟคออร่าและสายฟ้าประจำอาวุธ'}
                  </div>
                </div>
              </div>

              {recommendation.bestGearUpgrade && !isMax && (
                <button
                  type="button"
                  onClick={() => {
                    const recPart = partMap[recommendation.bestGearUpgrade!.key];
                    if (recPart) {
                      setSelectedKey(recPart.key);
                      setPendingConfirmPart(null);
                      triggerEnhance(recPart);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg border border-cyan-400/50 bg-cyan-950/50 text-xs font-bold text-cyan-200 hover:bg-cyan-900/60 transition cursor-pointer"
                >
                  ✨ ตีบวกที่แนะนำ ({recommendation.bestGearUpgrade.name})
                </button>
              )}
            </div>

            {/* +7 and above Downgrade Risk Confirmation Box */}
            {pendingConfirmPart && (
              <div className="rounded-xl border border-rose-500/70 bg-rose-950/45 p-3.5 space-y-2.5">
                <div>
                  <div className="font-display text-sm font-bold text-rose-200">
                    ⚠️ ยืนยันการตีบวก +{confirmLv} → +{confirmLv + 1} ({pendingConfirmPart.name})
                  </div>
                  <p className="text-xs text-rose-100/90 mt-1 leading-relaxed">
                    การตีบวกตั้งแต่ <strong>+7 ขึ้นไป</strong> มีความเสี่ยง: หากล้มเหลวระดับอุปกรณ์จะลดลง 1 ขั้น
                    (จาก <strong className="font-mono-num">+{confirmLv}</strong> เหลือ{' '}
                    <strong className="font-mono-num">+{Math.max(0, confirmLv - 1)}</strong>)
                  </p>
                  <div className="text-[11px] font-mono-num text-amber-200 mt-1.5">
                    โอกาสสำเร็จ {confirmRate}% · ใช้ 💰 {confirmGold.toLocaleString()} G · 💎 {confirmStones} เพชร
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPendingConfirmPart(null)}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-600 bg-slate-800 text-xs font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = pendingConfirmPart;
                      setPendingConfirmPart(null);
                      executeEnhance(target);
                    }}
                    className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-rose-500 to-amber-500 text-slate-950 text-xs font-extrabold hover:brightness-110 cursor-pointer"
                  >
                    ยืนยันตีบวก +{confirmLv} → +{confirmLv + 1}
                  </button>
                </div>
              </div>
            )}

            {/* +1 to +15 Visual Segmented Progress Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-semibold">
                  ระดับเสริมพลัง ({selectedPart.name})
                </span>
                <span className="font-mono-num font-bold text-amber-300">
                  +{curLv} / +{MAX_ENHANCE} ({Math.round((curLv / MAX_ENHANCE) * 100)}%)
                </span>
              </div>

              <div className="relative h-2.5 rounded bg-slate-900 border border-slate-700/80 overflow-hidden">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${(curLv / MAX_ENHANCE) * 100}%`,
                    background:
                      'linear-gradient(90deg, #38bdf8 0%, #a855f7 45%, #f5b942 75%, #fb7185 100%)',
                  }}
                />
              </div>

              <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-1">
                {Array.from({ length: MAX_ENHANCE }).map((_, idx) => {
                  const stepLv = idx + 1;
                  const filled = curLv >= stepLv;
                  const isMilestone = stepLv === 7 || stepLv === 11 || stepLv === 15;
                  return (
                    <div key={stepLv} className="flex flex-col items-center gap-1">
                      <div
                        className={`w-full h-2.5 rounded-sm border transition-all duration-300 ${
                          filled
                            ? 'border-white/50 shadow-[0_0_8px_rgba(245,185,66,0.28)]'
                            : isMilestone
                            ? 'border-amber-400/50 bg-slate-900'
                            : 'border-slate-800 bg-slate-950'
                        }`}
                        style={filled ? { backgroundColor: tierColorHex(stepLv) } : undefined}
                        title={`ระดับ +${stepLv}`}
                      />
                      <span
                        className={`text-[9px] font-mono-num leading-none ${
                          stepLv <= curLv
                            ? 'text-slate-200 font-bold'
                            : isMilestone
                            ? 'text-amber-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {stepLv}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Stat Comparison Current -> Next (Exact per-slot stats) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {statRows.map((row) => {
                const diff = Number((row.nxt - row.cur).toFixed(1));
                return (
                  <div
                    key={row.label}
                    className={`rounded-lg border px-2.5 py-2 ${
                      row.accent
                        ? 'border-cyan-500/45 bg-[#071120]'
                        : 'border-slate-800 bg-[#070b15]'
                    }`}
                  >
                    <div
                      className={`text-[10px] ${
                        row.accent ? 'text-cyan-300 font-bold' : 'text-slate-400'
                      }`}
                    >
                      {row.label}
                    </div>
                    <div
                      className={`font-mono-num font-bold mt-0.5 ${
                        row.accent ? 'text-cyan-100' : 'text-slate-100'
                      }`}
                    >
                      +{row.cur}
                      {row.suffix || ''}
                      {!isMax && diff > 0 && (
                        <span className="text-emerald-400 text-[11px] ml-1">
                          (+{diff}
                          {row.suffix || ''})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            {!isMax ? (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-800">
                <div className="flex flex-wrap items-center gap-3.5 text-xs font-mono-num">
                  <span>
                    โอกาสสำเร็จ:{' '}
                    <strong
                      className={
                        successRate >= 70
                          ? 'text-emerald-300'
                          : successRate >= 30
                          ? 'text-amber-300'
                          : 'text-rose-400'
                      }
                    >
                      {successRate}%
                    </strong>
                  </span>
                  <span className={player.gold >= goldCost ? 'text-slate-200' : 'text-rose-400'}>
                    💰 {goldCost.toLocaleString()} G
                  </span>
                  <span className={player.st >= stoneCost ? 'text-slate-200' : 'text-rose-400'}>
                    💎 {stoneCost} เพชร
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => triggerEnhance(selectedPart)}
                  className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-display font-bold text-sm hover:brightness-110 disabled:opacity-40 transition cursor-pointer"
                >
                  🔨 ตีบวก +{curLv} → +{nextLv}
                </button>
              </div>
            ) : (
              <div className="pt-2.5 border-t border-slate-800 text-center text-sm font-bold text-emerald-300">
                🏆 อุปกรณ์ชิ้นนี้เสริมพลังเต็มระดับ +15 แล้ว
              </div>
            )}

            {lastResult && (
              <div
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold border ${
                  lastResult.success
                    ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
                    : 'border-rose-500/50 bg-rose-950/40 text-rose-200'
                }`}
              >
                {lastResult.success
                  ? `✨ เสริมพลังสำเร็จ! ${lastResult.part.name} เลื่อนขั้นเป็น +${lastResult.nextLv}`
                  : lastResult.downgraded
                  ? `💥 เสริมพลังล้มเหลว! ${lastResult.part.name} ลดขั้นจาก +${lastResult.prevLv} เหลือ +${lastResult.nextLv}`
                  : `💨 เสริมพลังล้มเหลว (${lastResult.part.name} คงระดับ +${lastResult.nextLv})`}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
