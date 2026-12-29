import React, { useEffect, useState } from 'react';
import { renderPortraits } from '../engine3d/TitleScene';
import { Expression, SpeakerId } from '../types/game';

const BORDER: Record<SpeakerId, string> = {
  exe: '#38bdf8', kira: '#34d399', pike: '#fbbf24', vex: '#e879f9', corvus: '#ef4444', civilian: '#fdba74', gus: '#94a3b8', null: '#c026d3', system: '#64748b',
};
let portraits: Map<string, string> | null = null;
const waiting = new Set<() => void>();
/** Render all portraits once, shortly after boot, so they never stall gameplay. */
export function preparePortraits() {
  if (portraits) return;
  window.setTimeout(() => {
    if (portraits) return;
    portraits = renderPortraits();
    waiting.forEach((f) => f());
    waiting.clear();
  }, 60);
}

interface Props {
  speaker: SpeakerId;
  expression?: Expression;
  size?: number;
  className?: string;
}

export const CharacterPortrait: React.FC<Props> = ({
  speaker,
  expression = 'neutral',
  size = 56,
  className = '',
}) => {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (portraits) return;
    const f = () => refresh((n) => n + 1);
    waiting.add(f);
    preparePortraits();
    return () => { waiting.delete(f); };
  }, []);
  const url = portraits?.get(speaker === 'exe' ? `exe_${expression}` : speaker);
  if (url) {
    return <img src={url} width={size} height={size} alt="" draggable={false} className={`rounded-xl border-2 shadow-lg shrink-0 ${className}`} style={{ borderColor: BORDER[speaker] }} />;
  }
  if (speaker === 'exe') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 80 80"
        className={`rounded-xl border-2 border-[#38bdf8] bg-gradient-to-br from-[#0e1c40] to-[#173672] shadow-lg shrink-0 ${className}`}
      >
        {/* Floor-length blue cape shoulders behind */}
        <path d="M8 80 L16 54 L64 54 L72 80 Z" fill="#1B85DA" />
        {/* Navy bodysuit & yellow shoulders */}
        <path d="M18 80 L22 57 L58 57 L62 80 Z" fill="#141D3D" />
        <ellipse cx="22" cy="62" rx="8" ry="6" fill="#F9BA1C" />
        <ellipse cx="58" cy="62" rx="8" ry="6" fill="#F9BA1C" />
        {/* Iconic Red & Yellow Chest Emblem */}
        <circle cx="40" cy="69" r="8" fill="#F9BA1C" />
        <circle cx="40" cy="69" r="5.6" fill="#E3242B" />
        <line x1="35.5" y1="66.5" x2="44.5" y2="71.5" stroke="#141D3D" strokeWidth="1.5" />
        <line x1="42.5" y1="64.5" x2="37.5" y2="73.5" stroke="#141D3D" strokeWidth="1.5" />

        {/* Dark spiky hair back tuft */}
        <polygon points="18,38 5,32 16,44 8,49 20,49" fill="#121626" />

        {/* Armored Blue Helmet */}
        <path d="M18 42 C18 16, 62 16, 62 42 L60 52 L20 52 Z" fill="#1B85DA" />
        {/* Mint curved helmet trim */}
        <path d="M21 34 C23 20, 32 18, 35 19" stroke="#94EED8" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M59 34 C57 20, 48 18, 45 19" stroke="#94EED8" strokeWidth="4" fill="none" strokeLinecap="round" />
        {/* Golden yellow front crest + blue horizontal split */}
        <rect x="33" y="13" width="14" height="19" rx="3" fill="#F9BA1C" />
        <rect x="33.5" y="21" width="13" height="3.2" fill="#105A9E" />
        {/* Brow visor */}
        <path d="M24 31 L56 31 L52 35 L28 35 Z" fill="#163A8A" />

        {/* Youthful Face */}
        <path d="M24 34 L56 34 L54 50 C50 56, 30 56, 26 50 Z" fill="#F6BE8F" />

        {/* Expressive Green Eyes */}
        <ellipse cx="33" cy="41.5" rx="3.8" ry="4.6" fill="#ffffff" />
        <ellipse cx="47" cy="41.5" rx="3.8" ry="4.6" fill="#ffffff" />
        <ellipse cx="33.6" cy="42" rx="2.6" ry="3.7" fill="#1EA84B" />
        <ellipse cx="46.4" cy="42" rx="2.6" ry="3.7" fill="#1EA84B" />
        <circle cx="32.4" cy="40" r="1.1" fill="#ffffff" />
        <circle cx="45.2" cy="40" r="1.1" fill="#ffffff" />

        {/* Mouth expression */}
        {expression === 'fierce' ? (
          <rect x="35" y="48.5" width="10" height="3.5" rx="1" fill="#ffffff" stroke="#7c3e20" strokeWidth="1.2" />
        ) : expression === 'smirk' ? (
          <path d="M35 50 Q41 53.5 46 48.5" stroke="#7c3e20" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        ) : expression === 'hurt' ? (
          <ellipse cx="40" cy="50.5" rx="3" ry="2.2" fill="#7c3e20" />
        ) : (
          <path d="M36 50 Q40 52 44 50" stroke="#7c3e20" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        )}

        {/* Ear yellow + red components */}
        <circle cx="20" cy="42" r="7.2" fill="#F9BA1C" />
        <circle cx="20" cy="42" r="4.5" fill="#E3242B" />
        <circle cx="60" cy="42" r="7.2" fill="#F9BA1C" />
        <circle cx="60" cy="42" r="4.5" fill="#E3242B" />
      </svg>
    );
  }

  if (speaker === 'kira') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 80 80"
        className={`rounded-xl border-2 border-emerald-400 bg-gradient-to-br from-slate-900 to-emerald-950 shrink-0 ${className}`}
      >
        <path d="M16 80 L22 56 L58 56 L64 80 Z" fill="#0f766e" />
        <path d="M22 40 C22 18, 58 18, 58 40 L62 56 L18 56 Z" fill="#1e1b4b" />
        <ellipse cx="40" cy="41" rx="14" ry="16" fill="#eab692" />
        <path d="M24 34 Q40 20 56 34 L54 24 Q40 14 26 24 Z" fill="#312e81" />
        {/* Tactical visor glasses */}
        <rect x="27" y="36" width="11" height="6" rx="2" fill="rgba(52,211,153,0.45)" stroke="#34d399" strokeWidth="1.6" />
        <rect x="42" y="36" width="11" height="6" rx="2" fill="rgba(52,211,153,0.45)" stroke="#34d399" strokeWidth="1.6" />
        <line x1="38" y1="39" x2="42" y2="39" stroke="#34d399" strokeWidth="1.6" />
        <path d="M35 49 Q40 51 45 48.5" stroke="#6b3b24" strokeWidth="1.7" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (speaker === 'pike') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 80 80"
        className={`rounded-xl border-2 border-amber-400 bg-gradient-to-br from-slate-900 to-amber-950 shrink-0 ${className}`}
      >
        <path d="M16 80 L24 56 L56 56 L64 80 Z" fill="#e2e8f0" />
        <polygon points="36,57 44,57 40,72" fill="#f59e0b" />
        {/* Wild scientist hair */}
        <path d="M18 38 L12 28 L24 26 L28 14 L40 20 L52 13 L56 26 L68 29 L62 39 Z" fill="#cbd5e1" />
        <ellipse cx="40" cy="42" rx="14" ry="15" fill="#f1c29b" />
        {/* Big round goggles */}
        <circle cx="33" cy="40" r="6" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.2" />
        <circle cx="47" cy="40" r="6" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.2" />
        <circle cx="33" cy="40" r="2.5" fill="#38bdf8" />
        <circle cx="47" cy="40" r="2.5" fill="#38bdf8" />
        {/* Mustache */}
        <path d="M30 49 Q40 46 50 49 Q45 53 40 50 Q35 53 30 49 Z" fill="#cbd5e1" />
      </svg>
    );
  }

  if (speaker === 'corvus') {
    return (
      <svg width={size} height={size} viewBox="0 0 80 80" className={`rounded-xl border-2 border-red-500 bg-gradient-to-br from-slate-900 to-red-950 shrink-0 ${className}`}>
        {/* Metal wings */}
        <polygon points="4,30 26,50 22,62 2,48" fill="#64748b" />
        <polygon points="76,30 54,50 58,62 78,48" fill="#64748b" />
        <path d="M18 80 L24 56 L56 56 L62 80 Z" fill="#334155" />
        {/* Crimson scarf */}
        <path d="M24 56 L56 56 L52 62 L28 62 Z" fill="#dc2626" />
        {/* Helmet */}
        <path d="M24 44 C24 20, 56 20, 56 44 L54 54 L26 54 Z" fill="#475569" />
        <path d="M27 38 L53 38 L50 44 L30 44 Z" fill="#ef4444" />
        <rect x="38" y="18" width="4" height="12" fill="#94a3b8" />
      </svg>
    );
  }

  if (speaker === 'civilian') {
    return (
      <svg width={size} height={size} viewBox="0 0 80 80" className={`rounded-xl border-2 border-orange-300 bg-gradient-to-br from-slate-900 to-orange-950 shrink-0 ${className}`}>
        <path d="M16 80 L22 58 L58 58 L64 80 Z" fill="#f97316" />
        <ellipse cx="40" cy="42" rx="14" ry="16" fill="#c68b62" />
        <path d="M25 36 Q40 20 55 36 L55 30 Q40 16 25 30 Z" fill="#3f2a1d" />
        <circle cx="34" cy="42" r="2" fill="#1f2937" />
        <circle cx="46" cy="42" r="2" fill="#1f2937" />
        <path d="M35 50 Q40 54 45 50" stroke="#7c3e20" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (speaker === 'gus') {
    return (
      <svg width={size} height={size} viewBox="0 0 80 80" className={`rounded-xl border-2 border-stone-400 bg-gradient-to-br from-slate-900 to-stone-800 shrink-0 ${className}`}>
        <ellipse cx="42" cy="56" rx="22" ry="16" fill="#78716c" />
        <circle cx="40" cy="32" r="14" fill="#a8a29e" />
        <path d="M30 42 Q40 48 50 42 L50 48 Q40 54 30 48 Z" fill="#14b8a6" />
        <polygon points="52,32 64,35 52,38" fill="#f59e0b" />
        <circle cx="44" cy="29" r="3.2" fill="#fef3c7" />
        <circle cx="45" cy="29" r="1.6" fill="#7c2d12" />
      </svg>
    );
  }

  if (speaker === 'system') {
    return (
      <svg width={size} height={size} viewBox="0 0 80 80" className={`rounded-xl border-2 border-slate-500 bg-slate-900 shrink-0 ${className}`}>
        <circle cx="40" cy="40" r="22" fill="none" stroke="#38bdf8" strokeWidth="4" />
        <rect x="37" y="26" width="6" height="18" rx="2" fill="#94EED8" />
        <circle cx="40" cy="52" r="3.5" fill="#94EED8" />
      </svg>
    );
  }

  // Vex, the Pale Conductor
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      className={`rounded-xl border-2 border-fuchsia-400 bg-gradient-to-br from-[#17092b] to-[#3b0764] shrink-0 ${className}`}
    >
      <path d="M12 80 L22 54 L58 54 L68 80 Z" fill="#2e1065" stroke="#e879f9" strokeWidth="1.5" />
      <polygon points="26,24 32,10 40,21 48,10 54,24" fill="#fbbf24" />
      <ellipse cx="40" cy="41" rx="14" ry="17" fill="#f8fafc" />
      <path d="M30 38 L37 40 L30 42 Z" fill="#f43f5e" />
      <path d="M50 38 L43 40 L50 42 Z" fill="#f43f5e" />
      <path d="M34 50 Q40 47 46 50" stroke="#7e22ce" strokeWidth="1.8" fill="none" />
    </svg>
  );
};
