import React, { useEffect, useRef } from 'react';
import { MapMarker, WorldHud } from '../types/game';

const MARKER_STYLE: Record<MapMarker['kind'], { color: string; r: number }> = {
  objective: { color: '#fbbf24', r: 5 },
  crystal: { color: '#38bdf8', r: 2.6 },
  lore: { color: '#f59e0b', r: 2.6 },
  sigil: { color: '#f472b6', r: 3.4 },
  npc: { color: '#34d399', r: 3.6 },
  breach: { color: '#e879f9', r: 5 },
  civilian: { color: '#c084fc', r: 3.4 },
  checkpoint: { color: '#94a3b8', r: 3.2 },
  ring: { color: '#22d3ee', r: 3.2 },
  boss: { color: '#ef4444', r: 5.5 },
  enemy: { color: '#f43f5e', r: 2.2 },
};

interface MinimapProps {
  world: WorldHud;
  rects: Array<[number, number, number, number]>;
  size?: number;
  full?: boolean;
  onSelectCheckpoint?: (id: string, label?: string) => void;
}

const WORLD_HALF = 235;

export const Minimap: React.FC<MinimapProps> = ({ world, rects, size = 150, full = false, onSelectCheckpoint }) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== size * dpr) { c.width = size * dpr; c.height = size * dpr; }
    const g = c.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    const half = size / 2;

    // Projection: minimap rotates so camera-forward is up; full map is north(-Z)-up
    const range = full ? WORLD_HALF : 110;
    const scale = half / range;
    const fx = -Math.sin(world.camYaw);
    const fz = -Math.cos(world.camYaw);
    const rx = -fz;
    const rz = fx;
    const project = (x: number, z: number): [number, number] => {
      if (full) return [half + x * scale, half + z * scale];
      const dx = x - world.px;
      const dz = z - world.pz;
      return [half + (dx * rx + dz * rz) * scale, half - (dx * fx + dz * fz) * scale];
    };

    g.save();
    if (!full) {
      g.beginPath();
      g.arc(half, half, half - 1, 0, Math.PI * 2);
      g.clip();
    }
    g.fillStyle = 'rgba(8,14,32,0.88)';
    g.fillRect(0, 0, size, size);

    // Roads grid hint
    g.strokeStyle = 'rgba(56,189,248,0.12)';
    g.lineWidth = Math.max(1, 5 * scale);
    for (let k = 0; k < 13; k++) {
      const r = -181 + 34 * k;
      const a = project(r, -WORLD_HALF);
      const b = project(r, WORLD_HALF);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      const c1 = project(-WORLD_HALF, r);
      const d1 = project(WORLD_HALF, r);
      g.beginPath(); g.moveTo(c1[0], c1[1]); g.lineTo(d1[0], d1[1]); g.stroke();
    }

    // Buildings
    g.fillStyle = 'rgba(51,74,120,0.9)';
    for (const [x0, z0, x1, z1] of rects) {
      if (!full && (Math.abs((x0 + x1) / 2 - world.px) > range + 20 || Math.abs((z0 + z1) / 2 - world.pz) > range + 20)) continue;
      const p1 = project(x0, z0);
      const p2 = project(x1, z0);
      const p3 = project(x1, z1);
      const p4 = project(x0, z1);
      g.beginPath();
      g.moveTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.lineTo(p3[0], p3[1]); g.lineTo(p4[0], p4[1]);
      g.closePath();
      g.fill();
    }

    // District landmarks + labels (full map)
    const spire = project(0, -105);
    g.strokeStyle = 'rgba(232,121,249,0.7)';
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(spire[0], spire[1], 30 * scale, 0, Math.PI * 2); g.stroke();
    if (full) {
      // Every other district already has a checkpoint with its name on it
      const districts: Array<[string, number, number, string]> = [
        ['FRACTURE SPIRE', 0, -105, 'rgba(232,121,249,0.95)'],
      ];
      g.font = '900 9px Inter, system-ui, sans-serif';
      g.textAlign = 'center';
      for (const [label, x, z, col] of districts) {
        const [sx, sy] = project(x, z);
        g.fillStyle = 'rgba(2,6,18,0.65)';
        const w = g.measureText(label).width + 10;
        g.fillRect(sx - w / 2, sy - 8, w, 14);
        g.fillStyle = col;
        g.fillText(label, sx, sy + 3);
      }
      g.textAlign = 'left';
      // North arrow
      g.fillStyle = '#94a3b8';
      g.font = '900 11px Inter, system-ui, sans-serif';
      g.fillText('▲ N', 8, 16);
    }

    // Markers: the ones that matter right now breathe
    const pulse = 1 + Math.sin(performance.now() / 280) * 0.18;
    for (const m of world.markers) {
      const st = MARKER_STYLE[m.kind];
      let [sx, sy] = project(m.x, m.z);
      const hot = m.kind === 'objective' || m.kind === 'breach' || m.kind === 'boss';
      if (!full && (m.kind === 'objective' || m.kind === 'boss')) {
        const dx = sx - half;
        const dy = sy - half;
        const d = Math.hypot(dx, dy);
        if (d > half - 8) { sx = half + (dx / d) * (half - 8); sy = half + (dy / d) * (half - 8); }
      }
      if (sx < -6 || sy < -6 || sx > size + 6 || sy > size + 6) continue;
      const r = st.r * (full ? 1.25 : 1) * (hot ? pulse : 1);
      if (hot) { g.fillStyle = `${st.color}33`; g.beginPath(); g.arc(sx, sy, r * 2.1, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = m.kind === 'checkpoint' && m.active ? '#34d399' : st.color;
      g.strokeStyle = 'rgba(5,8,20,0.9)';
      g.lineWidth = 1.2;
      g.beginPath();
      if (m.kind === 'objective' || m.kind === 'breach') {
        g.moveTo(sx, sy - r); g.lineTo(sx + r, sy); g.lineTo(sx, sy + r); g.lineTo(sx - r, sy); g.closePath();
      } else g.arc(sx, sy, r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      // Small maps only name the places you can travel to, so labels stay readable
      if (full && m.label && (size >= 360 ? m.kind === 'checkpoint' || m.kind === 'npc' : m.kind === 'checkpoint' && m.active)) {
        g.font = '700 10px Inter, system-ui, sans-serif';
        g.fillStyle = '#e2e8f0';
        g.fillText(m.label, sx + 7, sy + 3);
      }
    }

    // Player arrow
    const [px, py] = project(world.px, world.pz);
    const vx = Math.sin(world.facing);
    const vz = Math.cos(world.facing);
    const ang = full ? Math.atan2(vz, vx) : Math.atan2(-(vx * fx + vz * fz), vx * rx + vz * rz);
    g.save();
    g.translate(px, py);
    g.rotate(ang);
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#1B85DA';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(8, 0); g.lineTo(-5, -5); g.lineTo(-2, 0); g.lineTo(-5, 5); g.closePath();
    g.fill();
    g.stroke();
    g.restore();
    g.restore();

    if (!full) {
      g.strokeStyle = 'rgba(56,189,248,0.7)';
      g.lineWidth = 2;
      g.beginPath(); g.arc(half, half, half - 1, 0, Math.PI * 2); g.stroke();
      // Forward tick
      g.fillStyle = '#94EED8';
      g.beginPath(); g.moveTo(half, 3); g.lineTo(half - 4, 10); g.lineTo(half + 4, 10); g.closePath(); g.fill();
    }
  }, [world, rects, size, full]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!full || !onSelectCheckpoint) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const half = size / 2;
    const scale = half / WORLD_HALF;
    const wx = ((e.clientX - rect.left) * (size / rect.width) - half) / scale;
    const wz = ((e.clientY - rect.top) * (size / rect.height) - half) / scale;
    let best: MapMarker | null = null;
    let bd = 14;
    for (const m of world.markers) {
      if (m.kind !== 'checkpoint' || !m.active || !m.id) continue;
      const d = Math.hypot(m.x - wx, m.z - wz);
      if (d < bd) { bd = d; best = m; }
    }
    if (best && best.id) onSelectCheckpoint(best.id, best.label);
  };

  return (
    <canvas
      ref={ref}
      onClick={handleClick}
      style={{ width: size, height: size }}
      className={full ? 'rounded-2xl border border-sky-500/40 cursor-crosshair max-w-full h-auto' : 'rounded-full shadow-xl'}
    />
  );
};
