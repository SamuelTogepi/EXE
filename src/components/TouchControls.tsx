import React, { useRef, useState } from 'react';
import { Crosshair, Hand, Lock, Shield, Sparkles, Swords, Zap } from 'lucide-react';
import { ACTIVE_POWER_MAP } from '../data/powers';
import { PowerIcon } from './PowerIcon';
import { ActivePowerId, GameSettings } from '../types/game';

interface TouchControlsProps {
  settings: GameSettings;
  equippedSlots: [ActivePowerId, ActivePowerId, ActivePowerId, ActivePowerId];
  cooldowns: Record<ActivePowerId, number>;
  isFlying: boolean;
  onMoveVector: (x: number, y: number) => void;
  onJumpChange: (held: boolean, pressed?: boolean) => void;
  onMelee: () => void;
  onBlastChange: (held: boolean, released?: boolean) => void;
  onCapeChange: (held: boolean) => void;
  onCapeLash: () => void;
  onDodge: () => void;
  onScan: () => void;
  onSlotTrigger: (slotIndex: number) => void;
  onOpenWheel: () => void;
  unlocked: ActivePowerId[];
  interactLabel: string | null;
  onInteract: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  settings,
  equippedSlots,
  cooldowns,
  isFlying,
  onMoveVector,
  onJumpChange,
  onMelee,
  onBlastChange,
  onCapeChange,
  onCapeLash,
  onDodge,
  onScan,
  onSlotTrigger,
  onOpenWheel,
  unlocked,
  interactLabel,
  onInteract,
}) => {
  const stickBaseRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const maxRadius = 46;

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    const dead = 0.14;
    const nx = dx / maxRadius;
    const ny = dy / maxRadius;
    onMoveVector(Math.abs(nx) < dead ? 0 : nx, Math.abs(ny) < dead ? 0 : ny);
  };

  const handleStickDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerId.current = e.pointerId;
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent) => {
    if (activePointerId.current !== e.pointerId) return;
    activePointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onMoveVector(0, 0);
  };

  const stickZone = (
    <div
      className="touch-stick-zone pointer-events-auto flex flex-col items-center gap-2 touch-none-strict"
      style={{
        transform: `scale(calc(${settings.touchScale} * var(--hud-fit, 1)))`,
        transformOrigin: settings.leftHanded ? 'bottom right' : 'bottom left',
        opacity: settings.touchOpacity,
      }}
    >
      {/* Soul Scan + Radial Wheel quick utility pill */}
      <div className="flex items-center gap-2 mb-1">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onScan();
          }}
          className="px-3.5 py-2 rounded-full bg-teal-950/80 border border-teal-400/70 text-teal-200 text-xs font-bold tracking-wider flex items-center gap-1.5 active:scale-95 shadow-lg"
        >
          <Crosshair className="w-3.5 h-3.5" />
          SCAN / ANCHOR
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onOpenWheel();
          }}
          className="px-3.5 py-2 rounded-full bg-[#10254d]/90 border border-[#38bdf8]/80 text-sky-200 text-xs font-bold tracking-wider flex items-center gap-1.5 active:scale-95 shadow-lg"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          POWERS
        </button>
      </div>

      {/* Virtual Analog Thumbstick */}
      <div
        ref={stickBaseRef}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="relative w-32 h-32 rounded-full bg-slate-950/60 border-2 border-[#38bdf8]/50 backdrop-blur-sm flex items-center justify-center shadow-[0_0_24px_rgba(27,133,218,0.28)]"
      >
        <div className="w-20 h-20 rounded-full border border-sky-400/20" />
        <div
          className="absolute w-14 h-14 rounded-full bg-gradient-to-br from-[#38bdf8] to-[#1B85DA] border-2 border-[#94EED8] shadow-lg flex items-center justify-center"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        >
          <div className="w-4 h-4 rounded-full bg-white/30" />
        </div>
      </div>
    </div>
  );

  const actionZone = (
    <div
      className="touch-action-zone pointer-events-auto flex flex-col items-end gap-2.5 touch-none-strict"
      style={{
        transform: `scale(calc(${settings.touchScale} * var(--hud-fit, 1)))`,
        transformOrigin: settings.leftHanded ? 'bottom left' : 'bottom right',
        opacity: settings.touchOpacity,
      }}
    >
      {interactLabel && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onInteract();
          }}
          className="px-4 py-2.5 rounded-2xl bg-amber-500/90 border-2 border-amber-200 text-white text-xs font-black flex items-center gap-1.5 shadow-lg animate-pulse active:scale-95"
        >
          <Hand className="w-4 h-4" /> {interactLabel.toUpperCase()}
        </button>
      )}
      {/* 4 Quick Power Slots */}
      <div className="flex items-center gap-2">
        {equippedSlots.map((powerId, idx) => {
          const def = ACTIVE_POWER_MAP[powerId];
          const cd = cooldowns[powerId] || 0;
          const activeFlight = powerId === 'flight' && isFlying;
          const locked = !unlocked.includes(powerId);
          return (
            <button
              key={`${powerId}_${idx}`}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onSlotTrigger(idx);
              }}
              className={`relative w-14 h-14 rounded-2xl border-2 flex flex-col items-center justify-center text-[10px] font-extrabold tracking-tight transition active:scale-90 shadow-lg ${
                activeFlight
                  ? 'bg-sky-500/40 border-amber-300 text-white'
                  : 'bg-slate-950/75 border-slate-600/80 text-slate-100'
              }`}
              style={{ borderColor: cd > 0 ? '#475569' : def?.color }}
            >
              <PowerIcon id={powerId} className="w-5 h-5 mb-0.5" color={def?.color} />
              <span>{def?.shortLabel || `P${idx + 1}`}</span>
              {cd > 0 && !locked && (
                <div className="absolute inset-0 rounded-2xl bg-slate-950/75 flex items-center justify-center text-xs font-black text-amber-300">
                  {cd.toFixed(1)}
                </div>
              )}
              {locked && (
                <div className="absolute inset-0 rounded-2xl bg-slate-900 flex items-center justify-center">
                  <Lock className="w-4 h-4 text-slate-400" />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Core Combat & Movement Cluster */}
      <div className="flex items-end gap-3">
        {/* Cape Guard (Hold) + Cape Lash (Tap) */}
        <div className="flex flex-col gap-2">
          <div className="flex gap-1.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onCapeLash();
              }}
              className="w-14 h-14 rounded-2xl bg-[#105A9E]/85 border-2 border-[#38bdf8] text-[10px] font-black text-sky-100 active:scale-90 shadow-lg"
            >
              LASH
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onDodge();
              }}
              className="w-16 h-14 rounded-2xl bg-cyan-600/90 border-2 border-cyan-100 text-[11px] font-black text-white active:scale-90 shadow-lg"
            >
              DODGE
            </button>
          </div>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onCapeChange(true);
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              onCapeChange(false);
            }}
            onPointerLeave={() => onCapeChange(false)}
            onPointerCancel={() => onCapeChange(false)}
            className="w-16 h-16 self-end rounded-full bg-[#1B85DA]/85 border-2 border-[#94EED8] flex flex-col items-center justify-center text-[10px] font-black text-white active:scale-90 shadow-lg"
          >
            <Shield className="w-5 h-5" />
            {isFlying ? 'DOWN' : 'CAPE'}
          </button>
        </div>

        {/* Energy Blast (Tap / Hold to Charge) + Strike */}
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onBlastChange(true, false);
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              onBlastChange(false, true);
            }}
            onPointerCancel={() => onBlastChange(false, true)}
            className="w-16 h-16 rounded-full bg-gradient-to-br from-sky-500 to-indigo-700 border-2 border-cyan-200 flex flex-col items-center justify-center text-[10px] font-black text-white active:scale-90 shadow-lg"
          >
            <Zap className="w-5 h-5 text-amber-300" />
            BLAST
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onMelee();
            }}
            className="w-16 h-16 rounded-full bg-gradient-to-br from-amber-500 to-red-600 border-2 border-amber-200 flex flex-col items-center justify-center text-[10px] font-black text-white active:scale-90 shadow-lg"
          >
            <Swords className="w-5 h-5" />
            STRIKE
          </button>
        </div>

        {/* Large Ergonomic Jump / Glide Button */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            onJumpChange(true, true);
          }}
          onPointerUp={(e) => {
            e.preventDefault();
            onJumpChange(false, false);
          }}
          onPointerLeave={() => onJumpChange(false, false)}
          onPointerCancel={() => onJumpChange(false, false)}
          className="w-20 h-20 rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 border-2 border-emerald-200 flex flex-col items-center justify-center text-xs font-black text-white active:scale-90 shadow-[0_0_20px_rgba(16,185,129,0.45)]"
        >
          <span>{isFlying ? 'RISE' : 'JUMP'}</span>
          <span className="text-[9px] font-bold text-emerald-100/90">{isFlying ? 'HOLD' : 'HOLD GLIDE'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 safe-bottom safe-x flex items-end justify-between pb-3">
      {settings.leftHanded ? (
        <>
          {actionZone}
          {stickZone}
        </>
      ) : (
        <>
          {stickZone}
          {actionZone}
        </>
      )}
    </div>
  );
};
