import React from 'react';
import { ChevronRight, FastForward } from 'lucide-react';
import { DialogueLine } from '../types/game';
import { CharacterPortrait } from './ExePortrait';

interface DialogueOverlayProps {
  line: DialogueLine;
  index: number;
  total: number;
  textScale: number;
  onNext: () => void;
  onSkip: () => void;
}

export const DialogueOverlay: React.FC<DialogueOverlayProps> = ({
  line,
  index,
  total,
  textScale,
  onNext,
  onSkip,
}) => {
  const accentMap: Record<DialogueLine['speaker'], string> = {
    exe: 'border-[#38bdf8] text-[#94EED8]',
    kira: 'border-emerald-400 text-emerald-300',
    pike: 'border-amber-400 text-amber-300',
    vex: 'border-fuchsia-400 text-fuchsia-300',
    system: 'border-slate-500 text-slate-300',
    corvus: 'border-red-500 text-red-300',
    civilian: 'border-orange-300 text-orange-200',
    gus: 'border-stone-400 text-stone-300',
    null: 'border-fuchsia-600 text-fuchsia-300',
    lan: 'border-orange-400 text-orange-300',
    zx: 'border-rose-400 text-rose-300',
  };

  return (
    <div
      className="fixed inset-x-0 bottom-5 z-50 px-4 flex justify-center pointer-events-auto"
      onClick={onNext}
    >
      <div
        className={`w-full max-w-3xl rounded-2xl border-2 bg-[#070f24]/95 backdrop-blur-md p-4 shadow-[0_12px_40px_rgba(0,0,0,0.7)] flex items-center gap-4 cursor-pointer ${
          accentMap[line.speaker]
        }`}
      >
        <CharacterPortrait speaker={line.speaker} expression={line.expression || 'neutral'} size={68} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-black tracking-widest uppercase">{line.name}</span>
            <span className="text-[11px] font-bold text-slate-400">
              {index + 1} / {total}
            </span>
          </div>
          <p className="text-slate-100 font-medium leading-snug" style={{ fontSize: `${16 * textScale}px` }}>{line.text}</p>
        </div>
        <div className="flex flex-col gap-1.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onNext();
            }}
            className="px-3.5 py-2 rounded-xl bg-[#1B85DA] hover:bg-sky-500 text-white text-xs font-black flex items-center gap-1"
          >
            NEXT <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSkip();
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold flex items-center justify-center gap-1"
          >
            <FastForward className="w-3 h-3" /> SKIP
          </button>
        </div>
      </div>
    </div>
  );
};
