import * as THREE from 'three';
import { toonGradient } from './ToonKit';

export type CapeMode = 'cloth' | 'guard' | 'lash';

export interface CapeSphere { c: THREE.Vector3; r: number }

export interface CapeInput {
  dt: number;
  time: number;
  /** World matrix of the torso bone the cape hangs from. */
  torso: THREE.Matrix4;
  /** Body yaw frame (world), used for body collision and guided poses. */
  yaw: number;
  root: THREE.Vector3;
  floorY: number;
  spheres: CapeSphere[];
  mode: CapeMode;
  lash: number; // 0..1
  gliding: boolean;
  flying: boolean;
  shadow: boolean;
  empowered: boolean;
  /** Extra world-space wind acceleration (title screen, storms). */
  wind?: THREE.Vector3;
}

const COLS = 17;
const ROWS = 15;
const PHI0 = 1.52; // just behind each arm
const PHI1 = Math.PI * 2 - PHI0;
const TOP_Y = 0.47; // relative to the torso bone (hips)
const RX = 0.285;
const RZ = 0.2;
const LENGTH = 1.86; // longer than shoulder height, so the hem pools on the ground

function capeTexture(base: string, dark: string, light: string, ink: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  // Tapered fold shapes that widen toward the hem, as painted in the reference art
  const fold = (x: number, top: number, w: number, lean: number, col: string) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(x, top);
    g.quadraticCurveTo(x + lean * 0.4 - w * 0.2, (top + 512) / 2, x + lean - w, 512);
    g.lineTo(x + lean + w, 512);
    g.quadraticCurveTo(x + lean * 0.4 + w * 0.35, (top + 512) / 2, x, top);
    g.fill();
  };
  fold(64, 40, 20, -16, dark);
  fold(142, 90, 26, -10, dark);
  fold(228, 20, 22, -4, dark);
  fold(300, 120, 28, 6, dark);
  fold(382, 60, 24, 12, dark);
  fold(456, 100, 18, 18, dark);
  fold(100, 200, 9, -12, light);
  fold(188, 150, 10, -6, light);
  fold(340, 180, 11, 8, light);
  fold(420, 220, 9, 14, light);
  g.strokeStyle = ink;
  g.lineWidth = 9;
  g.strokeRect(0, -20, 512, 530);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Living cape: a Verlet cloth grid in world space, with guided poses for guard and lash. */
export class CapeCloth {
  public readonly object = new THREE.Group();
  private pos = new Float32Array(COLS * ROWS * 3);
  private prev = new Float32Array(COLS * ROWS * 3);
  private restH = new Float32Array(COLS * ROWS);
  private restV: number;
  private anchors: THREE.Vector3[] = [];
  private lastAnchor = new THREE.Vector3(1e9, 0, 0);
  private geo: THREE.PlaneGeometry;
  private outer: THREE.MeshToonMaterial;
  private inner: THREE.MeshToonMaterial;
  private tmp = new THREE.Vector3();
  private stretch = 1;
  private fold = 0.18;

  constructor(outer: [string, string, string, string], lining: [string, string, string, string]) {
    this.geo = new THREE.PlaneGeometry(1, 1, COLS - 1, ROWS - 1);
    this.outer = new THREE.MeshToonMaterial({ map: capeTexture(...outer), gradientMap: toonGradient(), side: THREE.DoubleSide });
    this.inner = new THREE.MeshToonMaterial({ map: capeTexture(...lining), gradientMap: toonGradient(), side: THREE.FrontSide });
    // The grid runs left arm -> back -> right arm, so its front face points outward.
    this.outer.side = THREE.FrontSide;
    this.inner.side = THREE.BackSide;
    const a = new THREE.Mesh(this.geo, this.outer);
    const b = new THREE.Mesh(this.geo, this.inner);
    a.frustumCulled = b.frustumCulled = false;
    a.castShadow = true;
    this.outer.shadowSide = THREE.DoubleSide;
    this.object.add(a, b);
    this.restV = LENGTH / (ROWS - 1);
    for (let j = 0; j < COLS; j++) {
      const phi = THREE.MathUtils.lerp(PHI0, PHI1, j / (COLS - 1));
      this.anchors.push(new THREE.Vector3(Math.sin(phi) * RX, TOP_Y, Math.cos(phi) * RZ));
    }
    for (let i = 0; i < ROWS; i++) {
      const f = this.flare(i / (ROWS - 1));
      for (let j = 0; j < COLS - 1; j++) this.restH[i * COLS + j] = this.anchors[j].distanceTo(this.anchors[j + 1]) * f;
    }
  }

  private flare(t: number) { return 1 + 2.1 * t; }

  /** Drop the cloth straight down from the shoulders (spawn, fast travel). */
  private settle(torso: THREE.Matrix4, floorY: number) {
    for (let i = 0; i < ROWS; i++) {
      const t = i / (ROWS - 1);
      for (let j = 0; j < COLS; j++) {
        const k = (i * COLS + j) * 3;
        const a = this.anchors[j];
        this.tmp.set(a.x * this.flare(t), a.y - LENGTH * t, a.z * this.flare(t) - 0.12 * t).applyMatrix4(torso);
        this.pos[k] = this.prev[k] = this.tmp.x;
        this.pos[k + 1] = this.prev[k + 1] = Math.max(floorY + 0.02, this.tmp.y);
        this.pos[k + 2] = this.prev[k + 2] = this.tmp.z;
      }
    }
  }

  update(o: CapeInput) {
    const top = this.tmp.set(0, TOP_Y, -RZ).applyMatrix4(o.torso).clone();
    if (top.distanceTo(this.lastAnchor) > 3) this.settle(o.torso, o.floorY);
    this.lastAnchor.copy(top);

    const wantStretch = o.mode === 'lash' ? 1 + 1.15 * Math.sin(Math.min(1, Math.max(0, o.lash)) * Math.PI) : o.mode === 'guard' ? 1.7 : 1;
    this.fold = o.mode === 'cloth' ? 0.18 : 0;
    this.stretch += (wantStretch - this.stretch) * Math.min(1, o.dt * 22);

    const steps = o.dt > 0.02 ? 3 : 2;
    const h = o.dt / steps;
    for (let s = 0; s < steps; s++) this.substep(h, o);
    this.write();
    this.outer.emissive.setHex(o.shadow ? 0x1b0d52 : o.empowered || o.mode !== 'cloth' ? 0x0a3f7a : 0x000000);
    this.outer.color.setHex(o.shadow ? 0x7d78d8 : 0xffffff);
  }

  private substep(dt: number, o: CapeInput) {
    const { pos, prev } = this;
    const sin = Math.sin(o.yaw);
    const cos = Math.cos(o.yaw);
    const drag = o.flying ? 1.5 : 2.1;
    const keep = Math.max(0, 1 - drag * dt);
    // Ambient breeze plus a slow "breathing" ripple so the cape always reads as alive
    const gust = 0.9 + 0.7 * Math.sin(o.time * 0.7) + 0.4 * Math.sin(o.time * 1.9 + 1.3);
    const wx = -sin * gust * 1.1 + 0.8 * Math.sin(o.time * 0.45);
    const wz = -cos * gust * 1.1 + 0.6 * Math.cos(o.time * 0.38);
    const lift = o.gliding ? 6 : 0;
    const g = o.flying ? -6.5 : -11.5;

    for (let i = 1; i < ROWS; i++) {
      const t = i / (ROWS - 1);
      for (let j = 0; j < COLS; j++) {
        const k = (i * COLS + j) * 3;
        const ripple = Math.sin(o.time * 3.1 - i * 0.62 + j * 0.8) * 1.5 * t;
        const side = 1 - (2 * j) / (COLS - 1); // +1 at EXE's left arm (+X), -1 at his right
        // The living cape holds its own wide silhouette: edges push outward, the middle drapes back
        const spread = o.gliding ? 15 : o.flying ? 5 : 6.5;
        const back = o.gliding || o.flying ? 0 : 3.2 * (1 - Math.abs(side)) * t;
        const ax = wx + ripple * -sin + cos * side * spread * t - sin * back;
        const az = wz + ripple * -cos - sin * side * spread * t - cos * back;
        const x = pos[k];
        const y = pos[k + 1];
        const z = pos[k + 2];
        pos[k] = x + (x - prev[k]) * keep + (ax + (o.wind ? o.wind.x * (0.4 + 0.6 * t) : 0)) * dt * dt;
        pos[k + 1] = y + (y - prev[k + 1]) * keep + (g + lift * t + (o.wind ? o.wind.y * t : 0)) * dt * dt;
        pos[k + 2] = z + (z - prev[k + 2]) * keep + (az + (o.wind ? o.wind.z : 0)) * dt * dt;
        prev[k] = x;
        prev[k + 1] = y;
        prev[k + 2] = z;
      }
    }

    // Guided poses (the cape acts on its own)
    if (o.mode !== 'cloth') this.guide(dt, o, sin, cos);

    // Anchors
    for (let j = 0; j < COLS; j++) {
      this.tmp.copy(this.anchors[j]).applyMatrix4(o.torso);
      const k = j * 3;
      pos[k] = prev[k] = this.tmp.x;
      pos[k + 1] = prev[k + 1] = this.tmp.y;
      pos[k + 2] = prev[k + 2] = this.tmp.z;
    }

    for (let it = 0; it < 4; it++) {
      for (let i = 1; i < ROWS; i++) {
        for (let j = 0; j < COLS; j++) {
          const k = i * COLS + j;
          this.link(k - COLS, k, this.restV * this.stretch, i === 1 ? 0 : 0.5);
          if (j < COLS - 1) this.link(k, k + 1, this.restH[k], 0.5);
        }
      }
      // Long-range attachment: a vertex can never be further from its shoulder than its own cloth length
      for (let i = 2; i < ROWS; i++) for (let j = 0; j < COLS; j++) this.leash(j, i * COLS + j, this.restV * i * this.stretch * 1.03);
      this.collide(o, sin, cos);
    }
  }

  private link(a: number, b: number, rest: number, wa: number) {
    const p = this.pos;
    const ia = a * 3;
    const ib = b * 3;
    const dx = p[ib] - p[ia];
    const dy = p[ib + 1] - p[ia + 1];
    const dz = p[ib + 2] - p[ia + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    // Cloth resists stretching firmly but folds freely when compressed
    const f = ((d - rest) / d) * (d > rest ? 1 : this.fold);
    const wb = 1 - wa;
    p[ia] += dx * f * wa;
    p[ia + 1] += dy * f * wa;
    p[ia + 2] += dz * f * wa;
    p[ib] -= dx * f * wb;
    p[ib + 1] -= dy * f * wb;
    p[ib + 2] -= dz * f * wb;
  }

  private leash(a: number, b: number, max: number) {
    const p = this.pos;
    const ia = a * 3;
    const ib = b * 3;
    const dx = p[ib] - p[ia];
    const dy = p[ib + 1] - p[ia + 1];
    const dz = p[ib + 2] - p[ia + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d <= max) return;
    const f = max / d;
    p[ib] = p[ia] + dx * f;
    p[ib + 1] = p[ia + 1] + dy * f;
    p[ib + 2] = p[ia + 2] + dz * f;
  }

  private guide(dt: number, o: CapeInput, sin: number, cos: number) {
    const p = this.pos;
    const k0 = 1 - Math.exp(-dt * (o.mode === 'lash' ? 34 : 20));
    const reach = Math.sin(Math.min(1, Math.max(0, o.lash)) * Math.PI);
    const sweep = THREE.MathUtils.lerp(1.5, -1.3, Math.min(1, Math.max(0, o.lash)));
    for (let i = 1; i < ROWS; i++) {
      const t = i / (ROWS - 1);
      for (let j = 0; j < COLS; j++) {
        const c = j / (COLS - 1) - 0.5;
        let lx: number;
        let ly: number;
        let lz: number;
        if (o.mode === 'guard') {
          // Wraps round to the front as a shell; the two edges meet ahead of the chest
          const a = Math.PI + c * 2 * Math.PI * 0.95;
          const r = 0.52 + 0.07 * Math.sin(o.time * 7 + t * 5 + j) + t * 0.12;
          lx = Math.sin(a) * r;
          lz = Math.cos(a) * r + 0.12;
          ly = 1.42 - t * 1.4;
        } else {
          // A single blade of cloth whipping right-to-left in front of EXE
          const d = 0.35 + t * 3.3 * reach;
          const a = sweep * (0.35 + 0.65 * t);
          lx = Math.sin(a) * d - Math.cos(a) * c * 0.35;
          lz = Math.cos(a) * d + Math.sin(a) * c * 0.35;
          ly = 1.25 + c * (0.55 - t * 0.35) + Math.sin(o.time * 26 + t * 7) * 0.07;
        }
        const k = (i * COLS + j) * 3;
        const x = o.root.x + lx * cos + lz * sin;
        const z = o.root.z - lx * sin + lz * cos;
        p[k] += (x - p[k]) * k0;
        p[k + 1] += (o.root.y + ly - p[k + 1]) * k0;
        p[k + 2] += (z - p[k + 2]) * k0;
      }
    }
  }

  private collide(o: CapeInput, sin: number, cos: number) {
    const { pos: p, prev } = this;
    const body = o.mode === 'cloth' && !o.flying;
    for (let i = 1; i < ROWS; i++) {
      for (let j = 0; j < COLS; j++) {
        const k = (i * COLS + j) * 3;
        if (body) {
          const dx = p[k] - o.root.x;
          const dz = p[k + 2] - o.root.z;
          const ly = p[k + 1] - o.root.y;
          if (ly > 0.05 && ly < 1.45) {
            // Elliptical torso column in EXE's facing frame
            const lx = dx * cos - dz * sin;
            const lz = dx * sin + dz * cos;
            const rx = ly > 0.75 ? 0.25 : 0.2;
            const rz = ly > 0.75 ? 0.19 : 0.17;
            const e = (lx * lx) / (rx * rx) + (lz * lz) / (rz * rz);
            if (e < 1 && e > 1e-5) {
              const f = 1 / Math.sqrt(e);
              const nx = lx * f;
              const nz = lz * f;
              p[k] = o.root.x + nx * cos + nz * sin;
              p[k + 2] = o.root.z - nx * sin + nz * cos;
            }
          }
          for (const s of o.spheres) {
            const sx = p[k] - s.c.x;
            const sy = p[k + 1] - s.c.y;
            const sz = p[k + 2] - s.c.z;
            const d2 = sx * sx + sy * sy + sz * sz;
            if (d2 < s.r * s.r && d2 > 1e-8) {
              const f = s.r / Math.sqrt(d2);
              p[k] = s.c.x + sx * f;
              p[k + 1] = s.c.y + sy * f;
              p[k + 2] = s.c.z + sz * f;
            }
          }
        }
        const floor = o.floorY + 0.018;
        if (p[k + 1] < floor) {
          p[k + 1] = floor;
          // Ground friction: the hem drags and bunches instead of sliding like ice
          prev[k] += (p[k] - prev[k]) * 0.35;
          prev[k + 2] += (p[k + 2] - prev[k + 2]) * 0.35;
        }
      }
    }
  }

  private write() {
    const a = this.geo.attributes.position as THREE.BufferAttribute;
    (a.array as Float32Array).set(this.pos);
    a.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}
