import React from 'react';
import { Gem, Wrench, X } from 'lucide-react';
import { UPGRADES } from '../data/campaign';
import { CharacterPortrait } from './ExePortrait';

interface UpgradesModalProps {
  shards: number;
  upgrades: Record<string, number>;
  onBuy: (id: string, cost: number) => void;
  onClose: () => void;
}

export const UpgradesModal: React.FC<UpgradesModalProps> = ({ shards, upgrades, onBuy, onClose }) => (
  <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
    <div className="w-full max-w-2xl max-h-[90vh] rounded-3xl border border-amber-400/40 bg-[#0b1226] shadow-2xl flex flex-col overflow-hidden text-slate-100">
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-[#111a35]">
        <div className="flex items-center gap-3">
          <CharacterPortrait speaker="pike" size={44} />
          <div>
            <h2 className="text-base font-black tracking-wide flex items-center gap-2"><Wrench className="w-4 h-4 text-amber-300" /> PIKE’S NETFRAME UPGRADE BENCH</h2>
            <p className="text-xs text-amber-200/80">“Hold still, this might tickle. Or explode. Mostly tickle.”</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 rounded-xl bg-violet-950/80 border border-violet-400/50 text-violet-200 text-sm font-black flex items-center gap-1.5">
            <Gem className="w-4 h-4" /> {shards.toLocaleString()}
          </div>
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto exe-scroll p-5 space-y-3">
        {UPGRADES.map((u) => {
          const lvl = upgrades[u.id] || 0;
          const maxed = lvl >= u.costs.length;
          const cost = maxed ? 0 : u.costs[lvl];
          const afford = shards >= cost;
          return (
            <div key={u.id} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: u.color, boxShadow: `0 0 8px ${u.color}` }} />
                  <h3 className="text-sm font-black text-white">{u.name}</h3>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">{u.description} <span className="text-cyan-300 font-bold">{u.perLevel}</span></p>
                <div className="flex gap-1.5 mt-2">
                  {u.costs.map((_, i) => (
                    <div key={i} className="h-2 w-10 rounded-full" style={{ backgroundColor: i < lvl ? u.color : '#1e293b' }} />
                  ))}
                </div>
              </div>
              <button
                type="button"
                disabled={maxed || !afford}
                onClick={() => onBuy(u.id, cost)}
                className={`px-4 py-2.5 rounded-xl text-xs font-black min-w-[130px] transition ${
                  maxed ? 'bg-emerald-900/50 text-emerald-300 border border-emerald-500/40' : afford ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:brightness-110 active:scale-95' : 'bg-slate-800 text-slate-500'
                }`}
              >
                {maxed ? 'MAXED' : `UPGRADE • ${cost} ◆`}
              </button>
            </div>
          );
        })}
        <p className="text-[11px] text-slate-500 text-center pt-1">Earn Halcyon Shards (◆) from Riftborn, sealed breaches, rescued citizens, lore, sigils, bosses and Skyring Runs.</p>
      </div>
    </div>
  </div>
);
