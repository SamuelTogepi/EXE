import React, { useEffect, useMemo, useRef } from 'react';
import { BookOpen, FlaskConical, Gamepad2, Play, RotateCcw, Settings, Swords, TabletSmartphone, Zap } from 'lucide-react';
import { CHAPTERS, LAST_STAGE } from '../data/campaign';
import { SEASON1_MISSIONS } from '../data/season1';
import { EDITION } from '../edition';
import { SeasonOneMenu } from './SeasonOneMenu';
import { TitleScene } from '../engine3d/TitleScene';
import { GameSettings, SaveData } from '../types/game';

interface TitleScreenProps {
  save: SaveData | null;
  seasonSave: SaveData | null;
  onSkipToSeason: () => void;
  onContinueSeason: () => void;
  quality: GameSettings['quality'];
  onStartNew: () => void;
  onContinue: () => void;
  onSelectLevel: (index: number) => void;
  onOpenCodex: () => void;
  onOpenSettings: () => void;
}

const PATCH_NOTES = [
  'Season 1: nine new missions set as Halcyon counts down to 2027',
  'Mega Man Model ZX: two boss fights and all 30 of his powers',
  'New Year decorations, fireworks and 12 hidden Countdown Medallions',
  'Skip to Season 1 from this menu, in its own save',
  'Changeable keys, save export and import, bigger text, more graphics options',
];

export const TitleScreen: React.FC<TitleScreenProps> = ({ save, seasonSave, onSkipToSeason, onContinueSeason, quality, onStartNew, onContinue, onSelectLevel, onOpenCodex, onOpenSettings }) => {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    const scene = new TitleScene(host.current, quality);
    return () => scene.dispose();
  }, [quality]);

  const [confirmNew, setConfirmNew] = React.useState(false);
  const [showNotes, setShowNotes] = React.useState(false);
  const stage = save?.campaign.stage ?? 0;
  const chapter = (stage >= LAST_STAGE && SEASON1_MISSIONS[save!.campaign.season1.mission]?.title) || CHAPTERS[Math.min(stage, LAST_STAGE)].title;
  const item = 'w-full text-left px-5 py-3 rounded-xl font-extrabold text-[15px] flex items-center gap-3 transition active:scale-[0.98]';

  const shards = useMemo(() => Array.from({ length: 14 }).map((_, i) => ({
    left: `${(i * 71) % 100}%`,
    size: 6 + ((i * 37) % 10),
    dur: `${9 + ((i * 53) % 12)}s`,
    delay: `${-((i * 29) % 14)}s`,
    color: i % 3 === 0 ? '#38bdf8' : i % 3 === 1 ? '#e879f9' : '#fbbf24',
  })), []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#8a6fc0]">
      <div ref={host} className="absolute inset-0" />
      {/* Floating aether shards */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {shards.map((s, i) => (
          <span
            key={i}
            className="drift-shard"
            style={{
              left: s.left, width: s.size, height: s.size,
              background: s.color, clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
              boxShadow: `0 0 12px ${s.color}`,
              animationDuration: s.dur, animationDelay: s.delay,
            }}
          />
        ))}
      </div>
      {/* Readability gradients */}
      <div className="absolute inset-y-0 left-0 w-[62%] max-w-[760px] bg-gradient-to-r from-[#0a1238]/90 via-[#0a1238]/55 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#060a16]/80 to-transparent pointer-events-none" />

      <div className="title-menu relative z-10 h-full safe-top safe-bottom safe-x flex flex-col justify-center px-8 sm:px-12 w-full max-w-[500px]">
        <h1 className="font-display rise-in leading-none">
          <span
            className="exe-logo-shine block text-[104px] sm:text-[132px] tracking-tight"
            style={{ filter: 'drop-shadow(0 5px 0 #0f83ea) drop-shadow(0 10px 0 #071038) drop-shadow(0 18px 40px rgba(7,16,56,0.6))' }}
          >
            EXE
          </span>
          <span className="block text-[26px] tracking-[0.18em] text-[#ffc21a] mt-5" style={{ textShadow: '0 3px 0 #071038' }}>VEILBREAKER</span>
        </h1>
        <p className="rise-in mt-3 mb-4 text-[15px] font-semibold text-white/95 leading-snug" style={{ animationDelay: '80ms' }}>
          Halcyon City has a crack in its sky. You came out of it. Lan Hikari has your six — zero powers, full nerve.
        </p>
        <div className="rise-in mb-5 flex flex-wrap items-center gap-2" style={{ animationDelay: '110ms' }}>
          <span className="px-2.5 py-0.5 rounded-full bg-[#0f83ea]/90 border border-sky-200/70 text-[10px] font-black tracking-[0.2em] text-white shadow">v0.0.4</span>
          <span className="text-[11px] font-black tracking-[0.18em] text-[#ffc21a]">{EDITION.name}</span>
          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className="px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-[10px] font-black tracking-[0.14em] text-white transition"
          >
            {showNotes ? 'HIDE PATCH NOTES' : '★ WHAT’S NEW'}
          </button>
        </div>

        {showNotes && (
          <ul className="title-notes rise-in mb-4 rounded-2xl bg-[#0a1238]/85 border border-sky-400/30 backdrop-blur-md px-4 py-3 space-y-1.5 text-[12px] font-semibold text-sky-100">
            {PATCH_NOTES.map((n, i) => (
              <li key={i} className="flex items-start gap-2">
                <Zap className="w-3.5 h-3.5 mt-0.5 text-amber-300 shrink-0" />{n}
              </li>
            ))}
          </ul>
        )}

        <nav className="rise-in space-y-2.5" style={{ animationDelay: '160ms' }}>
          {save ? (
            <>
              <button type="button" onClick={onContinue} className={`${item} bg-[#0f83ea] hover:bg-[#2b98f7] text-white shadow-[0_5px_0_#0a4fa8]`}>
                <Play className="w-5 h-5 fill-white" />
                <span className="flex flex-col leading-tight">
                  <span>Continue</span>
                  <span className="text-xs font-semibold text-white/80">{chapter}</span>
                </span>
              </button>
              {confirmNew ? (
                <div className="rounded-xl bg-[#0a1238]/90 border border-rose-400/70 px-5 py-3">
                  <p className="text-sm font-semibold text-white mb-2.5">Start over? Your current save will be erased.</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={onStartNew} className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-extrabold">Erase and start</button>
                    <button type="button" onClick={() => setConfirmNew(false)} className="px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-extrabold">Keep my save</button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmNew(true)} className={`${item} bg-[#0a1238]/75 hover:bg-[#14225c]/90 text-white`}>
                  <RotateCcw className="w-5 h-5" /> New game
                </button>
              )}
            </>
          ) : (
            <button type="button" onClick={onStartNew} className={`${item} bg-[#0f83ea] hover:bg-[#2b98f7] text-white shadow-[0_5px_0_#0a4fa8] exe-glow`}>
              <Play className="w-5 h-5 fill-white" /> Start game
            </button>
          )}
          <SeasonOneMenu mainSave={save} seasonSave={seasonSave} item={item} onSkip={onSkipToSeason} onContinueSeason={onContinueSeason} />
          <button type="button" onClick={() => onSelectLevel(3)} className={`${item} bg-[#0a1238]/75 hover:bg-[#14225c]/90 text-white`}>
            <FlaskConical className="w-5 h-5 text-[#ffc21a]" />
            <span className="flex flex-col leading-tight">
              <span>Veil Simulator</span>
              <span className="text-xs font-semibold text-white/70">Free play with every power unlocked</span>
            </span>
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={onOpenCodex} className={`${item} bg-[#0a1238]/75 hover:bg-[#14225c]/90 text-white`}><BookOpen className="w-5 h-5" /> Codex</button>
            <button type="button" onClick={onOpenSettings} className={`${item} bg-[#0a1238]/75 hover:bg-[#14225c]/90 text-white`}><Settings className="w-5 h-5" /> Settings</button>
          </div>
        </nav>
        {save && save.bestScore > 0 && (
          <p className="mt-4 text-sm font-semibold text-white/80 flex items-center gap-2">
            <Swords className="w-4 h-4 text-amber-300" /> Best score {save.bestScore.toLocaleString()}
          </p>
        )}
        <div className="title-note mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-white/70 max-w-sm">
          <TabletSmartphone className="w-4 h-4 mt-0.5 shrink-0 text-sky-300" />
          <span>
            {EDITION.note} Controllers <Gamepad2 className="inline w-3.5 h-3.5 -mt-0.5" /> work too.
          </span>
        </div>
      </div>
    </div>
  );
};
