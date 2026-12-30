import React, { useState } from 'react';
import { FastForward, PartyPopper, RotateCcw } from 'lucide-react';
import { SEASON, SEASON1_MISSIONS } from '../data/season1';
import { LAST_STAGE } from '../data/campaign';
import { SaveData } from '../types/game';

interface Props {
  mainSave: SaveData | null;
  seasonSave: SaveData | null;
  item: string;
  /** Start (or restart) Season 1 in its own save slot */
  onSkip: () => void;
  onContinueSeason: () => void;
}

const progress = (s: SaveData) => SEASON1_MISSIONS[s.campaign.season1.mission]?.title ?? 'Season complete, free roam';

/** Title-screen entry for Season 1. Skipping uses a separate save, so the main story is never changed. */
export const SeasonOneMenu: React.FC<Props> = ({ mainSave, seasonSave, item, onSkip, onContinueSeason }) => {
  const [open, setOpen] = useState(false);
  const row = `${item} bg-gradient-to-r from-[#b3213f] to-[#7a1c5c] hover:from-[#cc2a4b] hover:to-[#8f246c] text-white`;

  if (seasonSave) {
    return (
      <div className="flex gap-2.5">
        <button type="button" onClick={onContinueSeason} className={row}>
          <PartyPopper className="w-5 h-5 text-[#ffd34d] shrink-0" />
          <span className="flex flex-col leading-tight">
            <span>Continue Season 1</span>
            <span className="text-xs font-semibold text-white/80">{progress(seasonSave)}</span>
          </span>
        </button>
        <button
          type="button"
          aria-label={open ? 'Confirm restarting Season 1' : 'Restart Season 1'}
          onClick={() => (open ? onSkip() : setOpen(true))}
          onBlur={() => setOpen(false)}
          className="shrink-0 rounded-xl px-4 text-sm font-extrabold text-white bg-[#0a1238]/75 hover:bg-[#14225c]/90 flex items-center gap-2"
        >
          <RotateCcw className="w-5 h-5" />{open && 'Restart?'}
        </button>
      </div>
    );
  }
  if (open) {
    return (
      <div className="rounded-xl bg-[#0a1238]/90 border border-[#ffd34d]/60 px-5 py-3">
        <p className="text-sm font-semibold text-white mb-1">Skip to Season 1 with every story power unlocked and 1,200 shards?</p>
        <p className="text-xs font-semibold text-white/75 mb-2.5">
          {mainSave && mainSave.campaign.stage < LAST_STAGE ? 'Your main story save stays exactly where it is.' : 'It uses its own save.'} This reveals how the main story ends.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={onSkip} className="px-4 py-2 rounded-lg bg-[#d92f50] hover:bg-[#ec4666] text-white text-sm font-extrabold">Start Season 1</button>
          <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-extrabold">Not yet</button>
        </div>
      </div>
    );
  }
  return (
    <button type="button" onClick={() => setOpen(true)} className={row}>
      <FastForward className="w-5 h-5 fill-white shrink-0" />
      <span className="flex flex-col leading-tight">
        <span>Skip to Season 1</span>
        <span className="text-xs font-semibold text-white/80">{SEASON.name}: the Model ZX story</span>
      </span>
    </button>
  );
};
