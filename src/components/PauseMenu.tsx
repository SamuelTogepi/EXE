import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Circle, Map as MapIcon, Play, RotateCcw, ScrollText, Settings as SettingsIcon, Wrench } from 'lucide-react';
import { WorldHud } from '../types/game';
import { Minimap } from './Minimap';

interface PauseMenuProps {
  world: WorldHud | undefined;
  rects: Array<[number, number, number, number]>;
  sandbox: boolean;
  playtime: number;
  score: number;
  onResume: () => void;
  onRestart: () => void;
  onCodex: () => void;
  onSettings: () => void;
  onUpgrades: () => void;
  onTitle: () => void;
  onFastTravel: (id: string) => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({ world, rects, sandbox, playtime, score, onResume, onRestart, onCodex, onSettings, onUpgrades, onTitle, onFastTravel }) => {
  const [tab, setTab] = useState<'map' | 'quests'>('map');
  const travel = (world?.markers ?? []).filter((m) => m.kind === 'checkpoint' && m.active && m.id);
  // As large as the panel allows: beside the menu and legend on wide screens, full width on narrow ones
  const wide = window.innerWidth >= 1024;
  const mapSize = Math.min(560, wide ? Math.min(1024, window.innerWidth - 24) - 256 - 32 - 200 : window.innerWidth - 60, window.innerHeight - 170);

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3">
      <div className="w-full max-w-5xl max-h-[94vh] rounded-3xl border border-[#38bdf8]/50 bg-[#081228] shadow-2xl flex flex-col md:flex-row overflow-hidden">
        {/* Left: actions */}
        <div className="md:w-64 shrink-0 p-5 border-b md:border-b-0 md:border-r border-slate-800 space-y-2.5">
          <h2 className="text-2xl font-black text-white tracking-wide">PAUSED</h2>
          {world && (
            <div className="text-[11px] text-sky-300 leading-tight">
              <div className="font-bold">{world.chapter}</div>
              <div className="text-slate-400">{world.district} • {world.timeOfDay}</div>
              <div className="text-violet-300 font-bold mt-1">◆ {world.shards.toLocaleString()} Halcyon Shards</div>
              <div className="text-slate-400 mt-1">This session: {Math.floor(playtime / 60)}:{String(playtime % 60).padStart(2, '0')}, score {score.toLocaleString()}</div>
              {world.companion && (
                <div className="text-orange-300 font-bold mt-1">LAN · {world.companion.following ? 'following' : 'holding'} — {world.companion.line}</div>
              )}
            </div>
          )}
          <button type="button" onClick={onResume} className="w-full py-3 rounded-xl bg-[#1B85DA] hover:bg-sky-500 text-white font-black text-sm flex items-center justify-center gap-2">
            <Play className="w-4 h-4 fill-white" /> RESUME
          </button>
          <button type="button" onClick={onUpgrades} className="w-full py-2.5 rounded-xl bg-amber-600/80 hover:bg-amber-500 text-white font-bold text-xs flex items-center justify-center gap-2">
            <Wrench className="w-4 h-4" /> UPGRADES
          </button>
          <button type="button" onClick={onCodex} className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-200 font-bold text-xs flex items-center justify-center gap-2">
            <BookOpen className="w-4 h-4" /> CODEX & 70 POWERS
          </button>
          <button type="button" onClick={onSettings} className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-2">
            <SettingsIcon className="w-4 h-4" /> SETTINGS & TOUCH
          </button>
          <button type="button" onClick={onRestart} className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-2">
            <RotateCcw className="w-4 h-4" /> {sandbox ? 'RESET SIMULATOR' : 'RELOAD LAST SAVE'}
          </button>
          <button type="button" onClick={onTitle} className="w-full py-2.5 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-200 font-bold text-xs">
            SAVE & RETURN TO TITLE
          </button>
        </div>

        {/* Right: map / quests */}
        <div className="flex-1 p-4 flex flex-col min-h-0">
          <div className="flex gap-2 mb-3">
            <button type="button" onClick={() => setTab('map')} className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 ${tab === 'map' ? 'bg-[#1B85DA] text-white' : 'bg-slate-900 text-slate-300'}`}>
              <MapIcon className="w-4 h-4" /> HALCYON MAP
            </button>
            <button type="button" onClick={() => setTab('quests')} className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 ${tab === 'quests' ? 'bg-[#1B85DA] text-white' : 'bg-slate-900 text-slate-300'}`}>
              <ScrollText className="w-4 h-4" /> QUEST LOG
            </button>
          </div>
          <div className="flex-1 overflow-y-auto exe-scroll min-h-0">
            {tab === 'map' && world && (
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <Minimap world={world} rects={rects} size={mapSize} full onSelectCheckpoint={(id) => onFastTravel(id)} />
                <div className="text-[11px] text-slate-300 space-y-1.5 min-w-[170px]">
                  <div className="font-black text-emerald-300 uppercase tracking-wider">Fast travel</div>
                  {travel.length === 0 && <p className="text-slate-400 pb-2">Touch a checkpoint beacon in the city to unlock it.</p>}
                  <div className="grid gap-1.5 pb-2.5">
                    {travel.map((c) => (
                      <button key={c.id} type="button" onClick={() => onFastTravel(c.id!)} className="px-3 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-100 text-xs font-extrabold text-left active:scale-[0.98]">{c.label}</button>
                    ))}
                  </div>
                  <div className="font-black text-sky-300 uppercase tracking-wider">Legend</div>
                  {[
                    ['#fbbf24', 'Objective'], ['#34d399', 'Ally / NPC'], ['#38bdf8', 'Aetherium crystal'], ['#f472b6', 'Sigil Pillar'],
                    ['#c084fc', 'Trapped citizen'], ['#e879f9', 'Rift Breach'], ['#22d3ee', 'Skyring and Noodle Runs'], ['#ef4444', 'Boss'], ['#94a3b8', 'Checkpoint'],
                  ].map(([c, l]) => (
                    <div key={l} className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c }} />{l}</div>
                  ))}
                </div>
              </div>
            )}
            {tab === 'quests' && world && (
              <div className="space-y-2.5">
                {world.quests.map((q) => (
                  <div key={q.title} className={`rounded-2xl border p-3.5 flex gap-3 ${q.main ? 'border-amber-400/50 bg-amber-950/20' : 'border-slate-800 bg-slate-900/70'}`}>
                    {q.done ? <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" /> : <Circle className={`w-5 h-5 shrink-0 ${q.main ? 'text-amber-300' : 'text-slate-500'}`} />}
                    <div>
                      <div className={`text-sm font-black ${q.main ? 'text-amber-200' : 'text-white'}`}>{q.main ? '★ ' : ''}{q.title}</div>
                      <div className="text-xs text-slate-300">{q.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
