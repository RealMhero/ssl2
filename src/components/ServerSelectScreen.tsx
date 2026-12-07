import React from 'react';
import { ServerId, ServerSnapshot } from '../game/types';

interface ServerSelectScreenProps {
  accountName: string;
  selectedServer: ServerId;
  servers: ServerSnapshot[];
  onSelectServer: (serverId: ServerId) => void;
  onBackToPortal: () => void;
  onLogout: () => Promise<void>;
}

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

export const ServerSelectScreen: React.FC<ServerSelectScreenProps> = ({
  accountName,
  selectedServer,
  servers,
  onSelectServer,
  onBackToPortal,
  onLogout,
}) => {
  const totalOnline = servers.reduce((sum, s) => sum + s.onlineCount, 0);

  return (
    <div className="min-h-screen bg-[#070910] text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-800/90 bg-[#090d18]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg border border-amber-400/40 bg-[#101627] flex items-center justify-center text-xl shrink-0">
              ⚔️
            </span>
            <div className="min-w-0">
              <div className="font-display text-base sm:text-lg font-bold text-amber-300 truncate">
                SwordSlowLife · เลือกเซิร์ฟเวอร์
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                บัญชี: <strong className="text-slate-200">{accountName}</strong>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <button
              type="button"
              onClick={onBackToPortal}
              className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:border-amber-400 whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              ← กลับหน้าแรก
            </button>
            <button
              type="button"
              onClick={() => onLogout()}
              className="px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-950/50 text-rose-200 hover:bg-rose-900/60 whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col justify-center gap-6 animate-panel-in">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
              ขั้นตอนที่ 2 · Select Server
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
              เลือกเซิร์ฟเวอร์
            </h1>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0c111d] px-3.5 py-2 text-xs font-mono-num text-slate-300">
            ออนไลน์รวม <strong className="text-amber-300 text-sm">{totalOnline}</strong> คน
          </div>
        </div>

        {/* Clean Server List Cards with Signal Bars */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {servers.map((srv) => {
            const isSelected = selectedServer === srv.id;
            const isPvp = srv.pvpEnabled;
            const full = srv.onlineCount >= srv.capacity;
            const unavailable = srv.status !== 'ONLINE';
            const sig = getSignalInfo(srv.onlineCount, srv.capacity, srv.status);

            return (
              <div
                key={srv.id}
                className={`rounded-xl border bg-[#0c111d] p-5 sm:p-6 flex flex-col justify-between gap-5 transition-all duration-150 ${
                  isSelected
                    ? isPvp
                      ? 'border-rose-400 shadow-lg shadow-rose-500/10'
                      : 'border-emerald-400 shadow-lg shadow-emerald-500/10'
                    : 'border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="space-y-4">
                  {/* Header + Signal Bars */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            isPvp
                              ? 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                              : 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                          }`}
                        >
                          {srv.badge}
                        </span>
                        <span className="text-[11px] font-mono-num text-slate-400">{srv.id}</span>
                      </div>
                      <h2
                        className={`font-display text-xl font-bold truncate ${
                          isPvp ? 'text-rose-300' : 'text-emerald-300'
                        }`}
                      >
                        {srv.name}
                      </h2>
                    </div>

                    {/* 5-Bar Signal Indicator */}
                    <div
                      className="rounded-lg border border-slate-800 bg-[#080c16] px-3 py-2 flex items-center gap-2.5 shrink-0"
                      title={`ผู้เล่นออนไลน์ ${srv.onlineCount}/${srv.capacity} คน (${sig.label})`}
                    >
                      <div className="flex items-end gap-[3px] h-5" aria-label={`สัญญาณ ${sig.bars} จาก 5 ขีด`}>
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

                  <p className="text-xs text-slate-300 leading-relaxed">{srv.subtitle}</p>

                  {/* Compact Multipliers */}
                  <div className="flex items-center justify-between rounded-lg border border-slate-800/90 bg-[#080c16] px-3.5 py-2.5 text-xs font-mono-num">
                    <span className="text-slate-400">อัตราคูณเซิร์ฟ</span>
                    <span className="text-amber-300 font-bold text-right">
                      EXP ×{srv.expMult} · เงิน ×{srv.goldMult ?? srv.expMult} · เพชร ×{srv.diamondMult ?? srv.dropMult} · Pet ×{srv.petExpMult ?? 1}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={full || unavailable}
                  onClick={() => onSelectServer(srv.id)}
                  className={`w-full py-3 rounded-lg font-display font-bold text-sm hover:brightness-110 disabled:opacity-40 active:scale-95 transition cursor-pointer ${
                    isPvp
                      ? 'bg-gradient-to-r from-rose-500 to-orange-400 text-slate-950'
                      : 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950'
                  }`}
                >
                  {unavailable
                    ? 'ปิดปรับปรุงชั่วคราว'
                    : full
                    ? 'เซิร์ฟเวอร์เต็ม'
                    : `เข้าเซิร์ฟ ${srv.id} → เลือกตัวละคร`}
                </button>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
};
