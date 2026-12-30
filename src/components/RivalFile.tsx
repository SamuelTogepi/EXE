import React from 'react';
import { MODEL_ZX_ABILITIES, ZXAbilityUse } from '../data/modelzx';
import { CharacterPortrait } from './ExePortrait';

const USE: Record<ZXAbilityUse, [string, string]> = {
  BATTLE: ['Used in battle', 'text-rose-300'],
  STORY: ['Seen in the story', 'text-amber-300'],
  PASSIVE: ['Always active', 'text-emerald-300'],
};

export const RivalFile: React.FC = () => (
  <div className="space-y-4">
    <div className="flex items-center gap-4">
      <CharacterPortrait speaker="zx" size={84} />
      <div>
        <h3 className="text-base font-black text-white">Mega Man Model ZX</h3>
        <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
          He believes a city needs exactly one protector, and that it should be him. He works alone, and he fights with these 30 powers and nothing else. This page contains Season 1 spoilers.
        </p>
      </div>
    </div>
    <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
      {MODEL_ZX_ABILITIES.map((a) => (
        <li key={a.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 flex gap-3">
          <span className="w-7 shrink-0 text-right text-sm font-black text-slate-500">{a.number}</span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm font-extrabold text-white">{a.name}</span>
              <span className={`text-xs font-bold ${USE[a.use][1]}`}>{USE[a.use][0]}</span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">{a.where}</p>
            {a.use !== 'STORY' && <p className="text-xs text-sky-300 mt-0.5">{a.counter}</p>}
          </div>
        </li>
      ))}
    </ul>
  </div>
);
