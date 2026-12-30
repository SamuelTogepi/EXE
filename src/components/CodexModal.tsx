import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Flame, ShieldAlert, Sparkles, Swords, X } from 'lucide-react';
import { POWER_CATALOGUE } from '../data/powers';
import { CANON_TRACKER, WORLD_BIBLE } from '../data/story';
import { CHAPTERS } from '../data/campaign';
import { CharacterPortrait } from './ExePortrait';
import { RivalFile } from './RivalFile';

interface CodexModalProps {
  collectedLore: string[];
  onClose: () => void;
}

export const CodexModal: React.FC<CodexModalProps> = ({ collectedLore, onClose }) => {
  const [tab, setTab] = useState<'powers' | 'zx' | 'combos' | 'world' | 'qa'>('powers');
  const [filter, setFilter] = useState<'all' | 'implemented' | 'canon' | 'proposals'>('all');

  const filteredPowers = useMemo(() => {
    return POWER_CATALOGUE.filter((p) => {
      if (filter === 'implemented') return p.truthStatus === 'IMPLEMENTED' || p.truthStatus === 'PASSIVE_ACTIVE';
      if (filter === 'canon') return p.canonStatus === 'CONFIRMED_CANON';
      if (filter === 'proposals') return p.canonStatus === 'OPTIONAL_PROPOSAL';
      return true;
    });
  }, [filter]);

  const truthBadge = (status: string) => {
    switch (status) {
      case 'IMPLEMENTED':
        return 'bg-sky-500/20 text-sky-300 border-sky-400/40';
      case 'PASSIVE_ACTIVE':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40';
      case 'STORY_CONDITION':
        return 'bg-amber-500/20 text-amber-300 border-amber-400/40';
      default:
        return 'bg-slate-800 text-slate-400 border-slate-700';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[90vh] rounded-3xl border border-[#38bdf8]/40 bg-[#081024] shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-[#0b1633]">
          <div className="flex items-center gap-3">
            <BookOpen className="w-6 h-6 text-[#38bdf8]" />
            <div>
              <h2 className="text-lg font-black tracking-wide text-white">Codex</h2>
              <p className="text-xs text-sky-300/80">
                Powers, combos, controls, the world, and what has actually been tested
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 px-5 py-3 border-b border-slate-800 bg-[#09132b]">
          {[
            { id: 'powers', label: 'Powers', icon: Sparkles },
            { id: 'zx', label: 'Model ZX', icon: Swords },
            { id: 'combos', label: 'Combos and controls', icon: Flame },
            { id: 'world', label: 'World and cast', icon: BookOpen },
            { id: 'qa', label: 'Canon and testing', icon: ShieldAlert },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition ${
                  tab === t.id
                    ? 'bg-[#1B85DA] text-white shadow-md'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto exe-scroll p-5">
          {tab === 'zx' && <RivalFile />}
          {tab === 'powers' && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: 'All 70' },
                    { id: 'implemented', label: 'In the game now' },
                    { id: 'canon', label: 'Confirmed Canon (1–50)' },
                    { id: 'proposals', label: 'Optional Proposals (51–70)' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id as typeof filter)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                        filter === f.id
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-slate-400">Showing {filteredPowers.length} entries</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredPowers.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: p.color }}
                          />
                          <h3 className="text-sm font-black text-white">
                            #{p.number} {p.name}
                          </h3>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              p.canonStatus === 'CONFIRMED_CANON'
                                ? 'bg-indigo-500/15 text-indigo-200 border-indigo-400/30'
                                : 'bg-fuchsia-500/15 text-fuchsia-200 border-fuchsia-400/30'
                            }`}
                          >
                            {p.canonStatus === 'CONFIRMED_CANON' ? 'CANON' : 'PROPOSAL'}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${truthBadge(p.truthStatus)}`}>
                            {p.truthStatus.replace('_', ' ')}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{p.gameplayRole}</p>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1.5 border-t border-slate-800/80">
                      <span>Family: {p.family}</span>
                      <span className="font-bold text-cyan-300">
                        {p.aetheriumCost > 0 ? `${p.aetheriumCost.toLocaleString()} Æ` : 'Passive / 0 Æ'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'combos' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  { name: 'COMMANDER', color: '#ffd34d', how: 'Gold tethers mark the enemies it protects: they take 40% less damage. Beat it first and the pack is stunned.' },
                  { name: 'VOLATILE', color: '#ff7a3c', how: 'Explodes just after it falls, hurting everyone in the ring, Riftborn included. Finish it in a crowd, then get out.' },
                  { name: 'SWIFT', color: '#5fe8ff', how: 'Moves and attacks about a third faster. Freeze it, chain it, or make it miss.' },
                ].map((c) => (
                  <div key={c.name} className="rounded-2xl border bg-slate-900/80 p-4" style={{ borderColor: `${c.color}66` }}>
                    <h3 className="text-sm font-black mb-1" style={{ color: c.color }}>Elite: {c.name}</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">{c.how}</p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  { name: 'UMBRAL AMBUSH', combo: 'Shadow Blink, then strike or blast', effect: 'Bonus damage from the shadows.', color: '#818cf8' },
                  { name: 'CRYO SHATTER', combo: 'Arctic Breath, then strike', effect: 'Shatters a frozen enemy for double damage.', color: '#67e8f9' },
                  { name: 'SEARING SHACKLE', combo: 'Chains, then Pyrokinesis', effect: 'Flames hit bound enemies almost twice as hard.', color: '#fb923c' },
                  { name: 'AETHER COUNTER', combo: 'Raise the cape just as a shot lands', effect: 'Reflects it and makes your next beam free.', color: '#38bdf8' },
                  { name: 'PERFECT DODGE', combo: 'Dodge in the last instant before a hit', effect: 'Time slows and your next beam is free.', color: '#7fe9ff' },
                  { name: 'EVENT HORIZON', combo: 'Chrono, then Black Hole inside the bubble', effect: 'A bigger, longer singularity.', color: '#c084fc' },
                  { name: 'CHAIN LIGHTNING', combo: 'Volt with three or more enemies close together', effect: 'Leaps between up to five and shorts out shields. In the rain it reaches eight.', color: '#ffe14d' },
                  { name: 'ANCHOR BREAK', combo: 'Scan while a boss is teleporting', effect: 'Pins him and leaves him staggered.', color: '#f59e0b' },
                ].map((c) => (
                  <div key={c.name} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                    <h3 className="text-sm font-black mb-1" style={{ color: c.color }}>
                      {c.name}
                    </h3>
                    <div className="text-xs font-bold text-slate-200 mb-1">{c.combo}</div>
                    <p className="text-xs text-slate-400">{c.effect}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-sky-500/30 bg-sky-950/25 p-4">
                <h3 className="text-sm font-black text-sky-300 mb-3">Controls</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-200">
                    <thead className="text-slate-400"><tr><th className="py-1.5 pr-3">Action</th><th className="pr-3">Keyboard</th><th className="pr-3">iPad touch</th><th>Controller</th></tr></thead>
                    <tbody>
                      {[
                        ['Move', 'A W S D or arrows', 'Left stick', 'Left stick'],
                        ['Look', 'Drag the mouse', 'Drag anywhere', 'Right stick'],
                        ['Jump, glide, climb', 'Space (hold)', 'JUMP (hold)', 'A / ✕'],
                        ['Strike, or slam in mid-air', 'J', 'STRIKE', 'X / □'],
                        ['Blast, hold for beam', 'K', 'BLAST', 'RB / R1'],
                        ['Dodge', 'L', 'DODGE', 'B / ○'],
                        ['Cape guard, or descend in flight', 'Shift (hold)', 'CAPE (hold)', 'LB / L1'],
                        ['Cape lash', 'C, or strike while guarding', 'LASH', 'Click right stick'],
                        ['Scan', 'E', 'SCAN', 'LT / L2'],
                        ['Talk, rescue, enter', 'F', 'Yellow button', 'Y / △'],
                        ['Quick powers', '1 2 3 4', 'Four slots', 'D-pad'],
                        ['All powers', 'Q', 'POWERS', 'RT / R2'],
                        ['Map and pause', 'M or Esc', 'Pause or minimap', 'Menu'],
                      ].map((r) => (
                        <tr key={r[0]} className="border-t border-slate-800">{r.map((x, i) => <td key={i} className={`py-1.5 pr-3 ${i === 0 ? 'font-extrabold text-white' : ''}`}>{x}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'world' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-sky-500/30 bg-slate-900/80 p-4">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h3 className="text-base font-black text-white">{WORLD_BIBLE.title}</h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                    {WORLD_BIBLE.subtitleNote}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed mb-2">{WORLD_BIBLE.premise}</p>
                <p className="text-xs text-cyan-300/90 leading-relaxed">
                  <strong>Aetherium Economy Rule:</strong> {WORLD_BIBLE.aetheriumRule}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {WORLD_BIBLE.cast.map((char) => (
                  <div key={char.id} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 flex gap-3.5 items-start">
                    <CharacterPortrait speaker={char.id as 'exe' | 'kira' | 'pike' | 'vex' | 'lan' | 'corvus'} expression="smirk" size={60} />
                    <div>
                      <h4 className="text-sm font-black text-white">{char.name}</h4>
                      <div className="text-[11px] font-bold text-sky-300 mb-1">{char.role}</div>
                      <p className="text-xs text-slate-300 leading-relaxed">{char.bio}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-amber-400/30 bg-slate-900/70 p-4">
                <h4 className="text-xs font-black tracking-wider text-amber-300 uppercase mb-2">Chapters (story proposal, open to your changes)</h4>
                <ol className="space-y-1.5 text-xs text-slate-200">
                  {CHAPTERS.map((c) => (
                    <li key={c.stage} className="flex flex-wrap gap-x-2">
                      <span className="font-black text-white">{c.title}</span>
                      <span className="text-slate-400">— {c.objective}</span>
                      {c.unlocksOnComplete.length > 0 && <span className="text-cyan-300 font-bold">Unlocks: {c.unlocksOnComplete.join(', ')}</span>}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <h4 className="text-xs font-black tracking-wider text-amber-300 uppercase mb-2">
                  Recovered Halcyon Lore Fragments ({collectedLore.length})
                </h4>
                {collectedLore.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Golden tablets are hidden around the city. Two are on rooftops.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-slate-200 list-disc pl-4">
                    {collectedLore.map((entry, idx) => (
                      <li key={idx}>{entry}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {tab === 'qa' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-amber-400/40 bg-amber-950/20 p-4 text-xs text-amber-100 leading-relaxed">
                <strong className="text-amber-300 block mb-1">What has been tested</strong>
                An automated test plays all 11 story chapters in order from a new save. It jumps between locations and cannot be hurt, so it shows the story can be finished, not how hard or fun it is.
                Separate tests cover enemy pathfinding, elites, weather, deliveries and the boss arenas, all in a desktop browser.
                <strong> Still untested:</strong> any real iPad or iPhone (frame rate, heat, thumb comfort, Home Screen install, offline start), a real controller, and human play for difficulty.
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {CANON_TRACKER.map((row) => (
                  <div key={row.item} className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-white">{row.item}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-sky-300">
                          {row.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{row.note}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
