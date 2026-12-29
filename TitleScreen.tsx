import React, { useEffect, useRef } from 'react';
import { BookOpen, FlaskConical, Play, RotateCcw, Settings } from 'lucide-react';
import { CHAPTERS, LAST_STAGE } from '../data/campaign';
import { TitleScene } from '../engine3d/TitleScene';
import { GameSettings, SaveData } from '../types/game';

interface TitleScreenProps {
  save: SaveData | null;
  quality: GameSettings['quality'];
  onStartNew: () => void;
  onContinue: () => void;
  onSelectLevel: (index: number) => void;
  onOpenCodex: () => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ save, quality, onStartNew, onContinue, onSelectLevel, onOpenCodex, onOpenSettings }) => {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    const scene = new TitleScene(host.current, quality);
    return () => scene.dispose();
  }, [quality]);

  const [confirmNew, setConfirmNew] = React.useState(false);
  const chapter = CHAPTERS[Math.min(save?.campaign?.stage ?? 0, LAST_STAGE)].title;
  const item = 'w-full text-left px-5 py-3 rounded-xl font-extrabold text-[15px] flex items-center gap-3 transition active:scale-[0.98]';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#8a6fc0]">
      <div ref={host} className="absolute inset-0" />
      <div className="absolute inset-y-0 left-0 w-[58%] max-w-[720px] bg-gradient-to-r from-[#0a1238]/85 via-[#0a1238]/50 to-transparent pointer-events-none" />

      <div className="relative z-10 h-full safe-top safe-bottom safe-x flex flex-col justify-center px-8 sm:px-12 w-full max-w-[470px]">
        <h1 className="font-display rise-in leading-none">
          <span className="block text-[104px] sm:text-[128px] tracking-tight text-white" style={{ textShadow: '0 5px 0 #0f83ea, 0 10px 0 #071038, 0 18px 40px rgba(7,16,56,0.6)' }}>EXE</span>
          <span className="block text-[26px] tracking-[0.18em] text-[#ffc21a] mt-5" style={{ textShadow: '0 3px 0 #071038' }}>VEILBREAKER</span>
        </h1>
        <p className="rise-in mt-3 mb-7 text-[15px] font-semibold text-white/90" style={{ animationDelay: '80ms' }}>
          Halcyon City has a crack in its sky. You came out of it.
        </p>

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
            <button type="button" onClick={onStartNew} className={`${item} bg-[#0f83ea] hover:bg-[#2b98f7] text-white shadow-[0_5px_0_#0a4fa8]`}>
              <Play className="w-5 h-5 fill-white" /> Start game
            </button>
          )}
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
        {save && save.bestScore > 0 && <p className="mt-5 text-sm font-semibold text-white/80">Best score {save.bestScore.toLocaleString()}</p>}
      </div>
    </div>
  );
};
