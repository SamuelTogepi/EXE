import React from 'react';
import { Anchor, Bird, CircleDot, Flame, Hourglass, Link2, Magnet, Move3d, Shield, Snowflake, Users, Zap, ZapOff } from 'lucide-react';
import { ActivePowerId } from '../types/game';

const ICONS: Record<ActivePowerId, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  energy_projection: CircleDot,
  cape_manipulation: Shield,
  shadow_teleport: ZapOff,
  chain_manipulation: Link2,
  flight: Bird,
  pyrokinesis: Flame,
  arctic_breath: Snowflake,
  energy_absorption: Magnet,
  time_manipulation: Hourglass,
  black_hole: Anchor,
  electricity: Zap,
  telekinesis: Move3d,
  cloning: Users,
};
ICONS.shadow_teleport = ({ className, style }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className={className} style={style}><path d="M4 12h4M10 12h1" opacity=".5" /><path d="M14 5l7 7-7 7" /><path d="M9 5l4 4M9 19l4-4" opacity=".6" /></svg>
);
ICONS.black_hole = ({ className, style }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={className} style={style}><circle cx="12" cy="12" r="3.4" fill="currentColor" /><path d="M3 14c2 5 14 6 18-2M21 10C19 5 7 4 3 12" /></svg>
);

export const PowerIcon: React.FC<{ id: ActivePowerId; className?: string; color?: string }> = ({ id, className, color }) => {
  const I = ICONS[id];
  return <I className={className} style={{ color }} />;
};
