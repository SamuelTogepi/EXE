import React, { useState } from 'react';
import { Sparkles, X, Zap } from 'lucide-react';
import { ACTIVE_POWERS, ACTIVE_POWER_MAP } from '../data/powers';
import { ActivePowerId } from '../types/game';
import { PowerIcon } from './PowerIcon';

interface RadialWheelProps {
  equippedSlots: [ActivePowerId, ActivePowerId, ActivePowerId, ActivePowerId];
  aetherium: number;
  heavenMode: boolean;
  onCastNow: (id: ActivePowerId) => void;
  onAssignSlot: (slotIndex: number, id: ActivePowerId) => void;
  onClose: () => void;
  unlocked: ActivePowerId[];
}

export const RadialWheel: React.FC<RadialWheelProps> = ({
  equippedSlots,
  aetherium,
  heavenMode,
  onCastNow,
  onAssignSlot,
  onClose,
  unlocked,
}) => {
  const [selectedId, setSelectedId] = useState<ActivePowerId>(equippedSlots[0]);
  const selected = ACTIVE_POWER_MAP[selectedId];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-3xl rounded-3xl border border-[#38bdf8]/50 bg-[#0a1329]/95 shadow-[0_0_50px_rgba(27,133,218,0.35)] p-5 text-slate-100">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="text-lg font-black tracking-wide text-white">Powers</h2>
              <p className="text-xs text-sky-300/80">
                Time slows while this is open. Cast a power now, or bind it to one of your four quick slots.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Power Grid (10 Playable Active Powers) */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-4">
          {ACTIVE_POWERS.map((p) => {
            const id = p.activeId!;
            const isSelected = selectedId === id;
            const slotIdx = equippedSlots.indexOf(id);
            const canAfford = heavenMode || aetherium >= p.aetheriumCost;
            const locked = !unlocked.includes(id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(id)}
                className={`relative rounded-2xl p-2.5 border-2 text-left transition active:scale-95 ${
                  isSelected
                    ? 'bg-[#142a56] border-[#94EED8] shadow-[0_0_16px_rgba(148,238,216,0.35)]'
                    : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-950 text-sky-300">
                    #{p.number}
                  </span>
                  {slotIdx >= 0 && (
                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/40">
                      SLOT {slotIdx + 1}
                    </span>
                  )}
                </div>
                <div className="text-xs font-extrabold text-white leading-tight truncate flex items-center gap-1.5">
                  <PowerIcon id={id} className="w-4 h-4 shrink-0" color={locked ? '#64748b' : p.color} />
                  {p.shortLabel}
                </div>
                <div className="text-[10px] text-slate-400 truncate mt-0.5">{p.name}</div>
                <div className={`text-[10px] font-bold mt-1.5 ${locked ? 'text-slate-500' : canAfford ? 'text-cyan-300' : 'text-rose-400'}`}>
                  {locked ? 'Locked' : heavenMode ? '∞ Æ' : `${p.aetheriumCost.toLocaleString()} Æ`}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Power Detail & Quick-Slot Assignment */}
        {selected && (
          <div className="rounded-2xl bg-slate-900/90 border border-slate-700/80 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: selected.color, boxShadow: `0 0 10px ${selected.color}` }}
                />
                <h3 className="text-base font-black text-white">
                  #{selected.number} {selected.name}
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  CONFIRMED CANON
                </span>
                {!unlocked.includes(selectedId) && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-600">LOCKED</span>
                )}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{selected.gameplayRole}</p>
            </div>

            <div className="flex flex-col gap-2 shrink-0 w-full sm:w-auto">
              {!unlocked.includes(selectedId) && (
                <div className="text-[11px] font-bold text-amber-300 text-center">LOCKED — unlocks through the story campaign</div>
              )}
              <button
                type="button"
                disabled={!unlocked.includes(selectedId)}
                onClick={() => {
                  onCastNow(selectedId);
                  onClose();
                }}
                className="w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#1B85DA] to-cyan-500 hover:brightness-110 text-white text-xs font-black tracking-wider flex items-center justify-center gap-1.5 shadow-lg"
              >
                <Zap className="w-4 h-4 text-amber-200" />
                CAST NOW ({heavenMode ? '∞' : `${selected.aetheriumCost} Æ`})
              </button>
              <div className="flex items-center gap-1.5">
                {[0, 1, 2, 3].map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => onAssignSlot(slot, selectedId)}
                    className={`flex-1 px-2.5 py-2 rounded-lg text-[11px] font-black border transition ${
                      equippedSlots[slot] === selectedId
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <span className="whitespace-nowrap">Slot {slot + 1}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
