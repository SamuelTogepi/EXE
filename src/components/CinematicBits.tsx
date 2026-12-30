import React, { useEffect, useRef, useState } from 'react';
import { Crown, Flame } from 'lucide-react';

/** Combo style rank: D → C → B → A → S → SS → SSS, fighting-game style. */
export function comboRank(combo: number): { rank: string; color: string; label: string } | null {
  if (combo >= 30) return { rank: 'SSS', color: '#fef08a', label: 'VEILBREAKER' };
  if (combo >= 22) return { rank: 'SS', color: '#f0abfc', label: 'SUPERNOVA' };
  if (combo >= 16) return { rank: 'S', color: '#fda4af', label: 'SAVAGE' };
  if (combo >= 11) return { rank: 'A', color: '#fdba74', label: 'BLAZING' };
  if (combo >= 7) return { rank: 'B', color: '#7dd3fc', label: 'RISING' };
  if (combo >= 4) return { rank: 'C', color: '#a5b4fc', label: 'WARMING UP' };
  if (combo >= 3) return { rank: 'D', color: '#94a3b8', label: 'NOT BAD' };
  return null;
}

export const ComboMeter: React.FC<{ combo: number }> = ({ combo }) => {
  const r = comboRank(combo);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || combo < 3) return;
    el.classList.remove('combo-pop');
    void el.offsetWidth;
    el.classList.add('combo-pop');
  }, [combo]);
  if (!r) return null;
  return (
    <div ref={ref} className="flex items-center gap-2.5 px-4 py-1.5 rounded-2xl bg-slate-950/90 border-2 shadow-xl" style={{ borderColor: r.color }}>
      <span className="font-display text-2xl leading-none" style={{ color: r.color, textShadow: `0 0 14px ${r.color}` }}>{r.rank}</span>
      <span className="flex flex-col leading-none">
        <span className="text-sm font-black text-white">{combo} HITS</span>
        <span className="text-[10px] font-black tracking-[0.2em]" style={{ color: r.color }}>{r.label}</span>
      </span>
      {combo >= 11 && <Flame className="w-4 h-4 animate-pulse" style={{ color: r.color }} />}
    </div>
  );
};

/** How many phases each boss really has, so the intro card never promises one that doesn't exist. */
const BOSS_PHASES: Record<string, number> = { VEX: 3 };

/** Boss title card, shown for a moment when a fight starts. */
export const BossIntroCard: React.FC<{ name: string; title: string }> = ({ name, title }) => (
  <div className="pointer-events-none fixed inset-x-0 top-[30%] z-20 flex justify-center px-4">
    <div className="boss-card-in text-center">
      <div className="font-display text-4xl sm:text-6xl text-white drop-shadow-[0_4px_24px_rgba(244,63,94,0.8)]">{name}</div>
      <div className="mt-1.5 text-sm font-black tracking-[0.3em] text-fuchsia-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">{title}</div>
      <div className="mt-2.5 flex items-center justify-center gap-1.5">
        {Array.from({ length: BOSS_PHASES[name] ?? 2 }).map((_, i) => <span key={i} className="inline-block h-1.5 w-10 rounded-full bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />)}
      </div>
    </div>
  </div>
);

/** Compact persistent boss bar (top-center), with ghost damage + stagger meter. */
export const BossBar: React.FC<{
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  phase: number;
  staggered: boolean;
  poise: number;
  compact?: boolean;
}> = ({ name, title, hp, maxHp, phase, staggered, poise, compact }) => {
  const pct = Math.max(0, (hp / maxHp) * 100);
  const [ghost, setGhost] = useState(pct);
  useEffect(() => {
    if (pct < ghost) {
      const t = setTimeout(() => setGhost(pct), 120);
      return () => clearTimeout(t);
    }
    setGhost(pct);
  }, [pct, ghost]);
  return (
    <div className={`w-full rounded-2xl bg-[#19082e]/92 border-2 border-fuchsia-400/70 shadow-[0_0_24px_rgba(232,121,249,0.4)] backdrop-blur-md ${compact ? 'px-3 py-1.5' : 'px-3.5 py-2'}`}>
      <div className={`flex items-center justify-between font-black ${compact ? 'text-[11px] mb-1' : 'text-xs mb-1'}`}>
        <span className="text-fuchsia-200 flex items-center gap-1.5 truncate">
          <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="truncate">{name} — {title}</span>
        </span>
        <span className={staggered ? 'text-white animate-pulse' : 'text-amber-300'}>
          {staggered ? '★ STAGGERED — PUNISH!' : `PHASE ${phase}`}
        </span>
      </div>
      <div className={`w-full rounded-full bg-slate-950 overflow-hidden border border-fuchsia-500/40 relative ${compact ? 'h-2' : 'h-3'}`}>
        <div className="ghost-bar absolute inset-y-0 left-0 bg-white/70" style={{ width: `${ghost}%` }} />
        <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-fuchsia-600 via-pink-500 to-amber-300 transition-all duration-100" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1 flex items-center gap-1.5">
        <span className="text-[9px] font-black text-amber-200/80 tracking-wider">STAGGER</span>
        <div className="flex-1 h-1.5 rounded-full bg-slate-950 overflow-hidden">
          <div className={`h-full transition-all duration-150 ${staggered ? 'bg-white animate-pulse' : 'bg-amber-300'}`} style={{ width: `${staggered ? 100 : (1 - poise) * 100}%` }} />
        </div>
      </div>
    </div>
  );
};

/** Letterbox bars. They sit under the HUD, so health and objectives are never covered. */
export const CinematicBars: React.FC<{ on: boolean }> = ({ on }) => (
  <>
    <div className="cine-bar pointer-events-none fixed inset-x-0 top-0 z-10" style={{ height: on ? '8vh' : 0 }} />
    <div className="cine-bar pointer-events-none fixed inset-x-0 bottom-0 z-10" style={{ height: on ? '8vh' : 0 }} />
  </>
);

/** District entry banner with flavor subtitle. */
const DISTRICT_SUB: Record<string, string> = {
  'Aether Plaza': 'The heart of Halcyon',
  'Skyway Overpass': 'The mag-rail over the northern fault',
  'Sunken Relay': 'Flooded gridworks, still humming',
  'Fracture Spire': 'Where the Seam was sealed',
  'Harborlight Market': 'Noodles, lanterns and late nights',
  'Old Halcyon Rows': 'Neon alleys on the west grid',
  'Twin Circuit': 'The operator lab',
  'The Veil': 'Inside the Seam. Mind the fall',
  'Midtown Grid': 'Rooftops made for running',
};
export const DistrictBanner: React.FC<{ district: string }> = ({ district }) => (
  <div className="hud-banner pointer-events-none fixed inset-x-0 top-[24%] z-20 flex justify-center px-4">
    <div className="text-center" style={{ animation: 'bannerSweep 2.6s ease-out both' }} key={district}>
      <div className="text-[11px] font-black tracking-[0.45em] text-sky-300">— ENTERING —</div>
      <div className="font-display text-3xl sm:text-5xl text-white tracking-wide drop-shadow-[0_4px_22px_rgba(27,133,218,0.95)]">
        {district.toUpperCase()}
      </div>
      <div className="mt-1 text-[11px] sm:text-xs font-bold text-sky-200/90 italic">
        {DISTRICT_SUB[district] ?? 'Halcyon City'}
      </div>
    </div>
  </div>
);

const LOADING_TIPS = [
  'Hold JUMP while running at a building to run straight up it.',
  'Dodge in the last instant before a hit. Time slows and your next beam is free.',
  'A Commander shields its whole pack. Take it down first and the rest falter.',
  'Lure a Volatile next to its friends before you finish it.',
  'Rain makes Volt leap further. It also puts fires out faster.',
  'Raise your cape just as a shot lands to send it back.',
  'Marisol at Harborlight Market pays well for hot deliveries.',
  'Strike in mid-air to dive. The higher you start, the harder it lands.',
];

/** Covers the moment the city is built. The spinner only uses transforms, so it keeps turning while the page is busy. */
export const LoadingScreen: React.FC<{ on: boolean; seed: number }> = ({ on, seed }) => (
  <div className={`fixed inset-0 z-[60] flex flex-col items-center justify-center gap-6 bg-gradient-to-b from-[#0a1238] via-[#2a1a66] to-[#0a1238] transition-opacity duration-500 ${on ? 'opacity-100' : 'opacity-0 pointer-events-none'}`} aria-hidden={!on}>
    <div className="relative w-20 h-20">
      <div className={`absolute inset-0 rounded-full border-4 border-sky-300/25 border-t-sky-300 ${on ? 'animate-spin' : ''}`} />
      <div className="absolute inset-[26px] rotate-45 rounded-[4px] bg-fuchsia-400 shadow-[0_0_24px_rgba(232,121,249,0.9)]" />
    </div>
    <div className="text-center px-8">
      <div className="font-display text-2xl text-white tracking-wide">Halcyon City</div>
      <p className="mt-2.5 text-sm font-semibold text-sky-100/90 max-w-md">{LOADING_TIPS[seed % LOADING_TIPS.length]}</p>
    </div>
  </div>
);
