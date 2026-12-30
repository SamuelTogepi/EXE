import * as THREE from 'three';
import { Expression } from '../types/game';
import { CapeCloth, CapeMode, CapeSphere } from './CapeCloth';
import { applyRimLight, ball, cone, crownPatch, cyl, heroArmorMat, lathe, loft, loopTube, PartBuilder, pill, rbox, rimShell, ring, toonGradient } from './ToonKit';

/** Palette read from the caped reference art. CAPE_BLUE is shared by gloves, boots and cape (locked canon). */
export const CAPE_BLUE = 0x0f83ea;
export const EXE_COLORS = {
  armorBlue: CAPE_BLUE,
  armorDeep: 0x0a57c0,
  helmet: 0x0d5fce,
  helmetSide: 0x1186ec,
  visor: 0x15228a,
  shinTab: 0x1a2a96,
  sole: 0x2a2a72,
  navy: 0x1a2660,
  navyDark: 0x12163a,
  mint: 0x8fe8cb,
  mintDeep: 0x3aa88c,
  gold: 0xffc21a,
  goldDeep: 0xf08c1c,
  red: 0xe5202c,
  skin: 0xffc998,
  hair: 0x181a46,
};

// ---------------- Face (drawn, one canvas per expression) ----------------
type FaceKey = Expression | 'blink';
export interface ExeLook {
  colors: typeof EXE_COLORS;
  skin: string;
  skinShade: string;
  iris: [string, string, string];
  cape: [string, string, string, string];
  lining: [string, string, string, string];
}
export const HERO_LOOK: ExeLook = {
  colors: EXE_COLORS, skin: '#ffc998', skinShade: '#e79a66', iris: ['#0b5a2c', '#17a049', '#5fe08a'],
  cape: ['#0f83ea', '#0a5cc2', '#3aa2ff', '#071038'], lining: ['#0b37a8', '#071f78', '#1450c8', '#050a2a'],
};
/** NULL: the shape EXE left behind in the Seam. */
export const NULL_LOOK: ExeLook = {
  colors: { armorBlue: 0x5b2a9c, armorDeep: 0x3a1670, helmet: 0x3f1c78, helmetSide: 0x55288f, visor: 0x14062c, shinTab: 0x1c0a3a, sole: 0x12061f, navy: 0x1d1030, navyDark: 0x0f081c, mint: 0xff5fd0, mintDeep: 0xa02a86, gold: 0xb9b2d6, goldDeep: 0x7d74a8, red: 0xff2f9e, skin: 0xcfc6e6, hair: 0x0c0616 },
  skin: '#cfc6e6', skinShade: '#8f82b8', iris: ['#7a0a4e', '#ff2f9e', '#ffa8dc'],
  cape: ['#4a1f86', '#2f1160', '#6f35b8', '#0c0420'], lining: ['#c2207e', '#8a1258', '#ff5fb8', '#22041a'],
};
function drawFace(key: FaceKey, look: ExeLook): THREE.CanvasTexture {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const k = 2; // 1024px supersampled crisp anime linework
  // Warm peach skin with subtle lower-jaw gradient depth
  const skinGrad = g.createRadialGradient(S * 0.5, S * 0.65, 60, S * 0.5, S * 0.62, S * 0.52);
  skinGrad.addColorStop(0, look.skin);
  skinGrad.addColorStop(0.85, look.skin);
  skinGrad.addColorStop(1, look.skinShade);
  g.fillStyle = skinGrad;
  g.fillRect(0, 0, S, S);
  // Subtle healthy anime cheekbone warmth
  for (const sx of [-1, 1]) {
    const cg = g.createRadialGradient(512 + sx * 210, 740, 8, 512 + sx * 210, 740, 95);
    cg.addColorStop(0, 'rgba(235, 118, 92, 0.22)');
    cg.addColorStop(1, 'rgba(235, 118, 92, 0)');
    g.fillStyle = cg;
    g.fillRect(0, 560, S, 320);
  }
  // Sharp anime cast shadow under the V-shaped helmet visor brow
  g.fillStyle = look.skinShade;
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(S, 0); g.lineTo(S, 266 * k);
  g.lineTo(304 * k, 276 * k); g.lineTo(256 * k, 328 * k); g.lineTo(208 * k, 276 * k);
  g.lineTo(0, 266 * k);
  g.closePath();
  g.fill();

  const ink = '#15102b';
  const eye = (cx: number, dir: 1 | -1) => {
    g.save();
    g.translate(cx * k, 326 * k);
    g.scale(dir * 1.12 * k, 1.12 * k);
    if (key === 'blink' || key === 'hurt') {
      g.strokeStyle = ink;
      g.lineWidth = 11.5;
      g.lineCap = 'round';
      g.beginPath();
      if (key === 'hurt') { g.moveTo(-36, -16); g.lineTo(26, 6); g.lineTo(-30, 30); }
      else { g.moveTo(-42, 8); g.quadraticCurveTo(0, 32, 44, 2); }
      g.stroke();
      g.restore();
      return;
    }
    const narrow = key === 'fierce' ? 12 : key === 'smirk' ? 6 : 0;
    const shape = () => {
      g.beginPath();
      g.moveTo(-42, -26 + narrow);
      g.quadraticCurveTo(2, -56 + narrow, 46, -60 + narrow);
      g.quadraticCurveTo(56, 4, 34, 48);
      g.quadraticCurveTo(0, 65, -28, 44);
      g.quadraticCurveTo(-46, 16, -42, -26 + narrow);
      g.closePath();
    };
    shape();
    g.fillStyle = '#ffffff';
    g.fill();
    g.save();
    shape();
    g.clip();
    // Subtle sclera top eyelid shadow
    const sclGrad = g.createLinearGradient(0, -60, 0, 10);
    sclGrad.addColorStop(0, 'rgba(130, 152, 200, 0.45)');
    sclGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = sclGrad;
    g.fillRect(-60, -70, 120, 80);

    // Rich emerald anime iris matching uploaded art
    const iris = g.createLinearGradient(0, -48, 0, 50);
    iris.addColorStop(0, look.iris[0]);
    iris.addColorStop(0.45, look.iris[1]);
    iris.addColorStop(0.85, look.iris[2]);
    iris.addColorStop(1, '#c8ffdc');
    g.fillStyle = iris;
    g.beginPath(); g.ellipse(-2, 0, 30, 49, 0, 0, Math.PI * 2); g.fill();

    // Inner glowing crescent at bottom of iris
    g.fillStyle = 'rgba(205, 255, 215, 0.65)';
    g.beginPath(); g.ellipse(-2, 26, 20, 14, 0, 0, Math.PI * 2); g.fill();

    g.strokeStyle = '#043218'; g.lineWidth = 4.5;
    g.beginPath(); g.ellipse(-2, 0, 30, 49, 0, 0, Math.PI * 2); g.stroke();

    // Deep glossy pupil
    g.fillStyle = '#031d0c';
    g.beginPath(); g.ellipse(-2, -1, 13.5, 26, 0, 0, Math.PI * 2); g.fill();

    // Crisp upper iris shadow band under brow
    g.fillStyle = 'rgba(12, 22, 52, 0.36)';
    g.fillRect(-60, -70, 120, 32 + narrow);

    // Crisp anime double catchlights
    g.fillStyle = '#ffffff';
    g.beginPath(); g.ellipse(10 * dir, -20, 10.5, 13.5, -0.2 * dir, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(-13 * dir, 22, 5.5, 6.5, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(14 * dir, 8, 3.2, 0, Math.PI * 2); g.fill();
    g.restore();

    // Bold upper anime lash curve
    g.strokeStyle = ink;
    g.lineCap = 'round';
    g.lineWidth = 13.5;
    g.beginPath(); g.moveTo(-44, -22 + narrow); g.quadraticCurveTo(2, -55 + narrow, 49, -60 + narrow); g.stroke();
    g.lineWidth = 6.5;
    g.beginPath(); g.moveTo(47, -53 + narrow); g.quadraticCurveTo(56, 4, 35, 48); g.stroke();
    g.lineWidth = 4.2;
    g.beginPath(); g.moveTo(-24, 48); g.quadraticCurveTo(4, 62, 34, 48); g.stroke();
    g.restore();
  };
  eye(256 + 88, 1);
  eye(256 - 88, -1);

  // Subtle nose shadow tick
  g.fillStyle = look.skinShade;
  g.beginPath(); g.moveTo(256 * k, 358 * k); g.lineTo(246 * k, 384 * k); g.lineTo(260 * k, 382 * k); g.closePath(); g.fill();
  g.strokeStyle = '#7e3a20';
  g.lineWidth = 4.5 * k;
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(258 * k, 370 * k); g.lineTo(249 * k, 382 * k); g.lineTo(260 * k, 384 * k); g.stroke();

  // Expressive anime mouth
  g.strokeStyle = '#4e1912';
  if (key === 'fierce') {
    g.fillStyle = '#ffffff';
    g.lineWidth = 6 * k;
    g.beginPath();
    g.moveTo(206 * k, 415 * k); g.quadraticCurveTo(260 * k, 404 * k, 318 * k, 396 * k);
    g.quadraticCurveTo(324 * k, 424 * k, 300 * k, 434 * k);
    g.quadraticCurveTo(248 * k, 444 * k, 218 * k, 436 * k);
    g.closePath();
    g.fill(); g.stroke();
    g.lineWidth = 2.8 * k;
    g.beginPath(); g.moveTo(212 * k, 425 * k); g.lineTo(318 * k, 412 * k); g.stroke();
  } else if (key === 'smirk') {
    g.lineWidth = 6.5 * k;
    g.beginPath(); g.moveTo(216 * k, 418 * k); g.quadraticCurveTo(270 * k, 434 * k, 314 * k, 398 * k); g.stroke();
    g.lineWidth = 4.5 * k;
    g.beginPath(); g.moveTo(308 * k, 390 * k); g.lineTo(322 * k, 403 * k); g.stroke();
  } else if (key === 'hurt') {
    g.fillStyle = '#6f181c';
    g.lineWidth = 6 * k;
    g.beginPath(); g.ellipse(258 * k, 420 * k, 32 * k, 21 * k, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#ff9292';
    g.beginPath(); g.ellipse(258 * k, 431 * k, 18 * k, 8 * k, 0, 0, Math.PI * 2); g.fill();
  } else {
    g.lineWidth = 6 * k;
    g.beginPath(); g.moveTo(222 * k, 418 * k); g.quadraticCurveTo(258 * k, 426 * k, 296 * k, 412 * k); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function faceGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.214, 32, 26, 0, Math.PI, 0.7, 2.44); // front half (+Z)
  const p = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i);
    let y = p.getY(i) * 1.09;
    let z = p.getZ(i);
    if (y < -0.07) {
      const k = Math.min(1, (-0.07 - y) / 0.165);
      x *= 1 - 0.42 * k * k; // anime chin
      z = z * (1 - 0.12 * k) + 0.012 * k;
      y -= 0.012 * k;
    }
    p.setXYZ(i, x, y, z);
    uv.setXY(i, (x + 0.24) / 0.48, (y + 0.26) / 0.48);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------- Rig ----------------
export interface ExeAnim {
  dt: number;
  time: number;
  pos: THREE.Vector3;
  yaw: number;
  floorY: number;
  speed: number;
  vy: number;
  grounded: boolean;
  flying: boolean;
  gliding: boolean;
  /** 0..1 progress through the current strike, or -1 */
  melee: number;
  meleeStep: number;
  blast: boolean;
  charge: number;
  guard: boolean;
  lash: number; // 0..1 or -1
  casting: boolean;
  stealth: boolean;
  absorbing: boolean;
  heaven: boolean;
  empowered: boolean;
  expression: Expression;
  visible: boolean;
  wind?: THREE.Vector3;
  wallRun?: boolean;
  /** 0..1 through a dodge, or -1 */
  dodge?: number;
  diving?: boolean;
}

interface Limb { up: THREE.Group; low: THREE.Group }
const DEG = Math.PI / 180;

export class ExeRig {
  public readonly group = new THREE.Group();
  public readonly cape: CapeCloth;
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private arm: [Limb, Limb]; // [left (+X), right (-X)]
  private leg: [Limb, Limb];
  private faceMat: THREE.MeshToonMaterial;
  private faces: Record<FaceKey, THREE.CanvasTexture>;
  private face: FaceKey = 'neutral';
  public readonly bodyMat = heroArmorMat(0x88dcff, 0.52);
  private charge: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private aura: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private stride = 0;
  private land = 0;
  private wasGrounded = true;
  private lastVy = 0;
  private spheres: CapeSphere[] = Array.from({ length: 4 }, () => ({ c: new THREE.Vector3(), r: 0.17 }));

  constructor(look: ExeLook = HERO_LOOK) {
    const C = look.colors;
    this.cape = new CapeCloth(look.cape, look.lining);
    const F = (k: FaceKey) => drawFace(k, look);
    this.faces = { neutral: F('neutral'), smirk: F('smirk'), fierce: F('fierce'), hurt: F('hurt'), blink: F('blink') };
    this.faceMat = applyRimLight(new THREE.MeshToonMaterial({ map: this.faces.neutral, gradientMap: toonGradient() }), look === NULL_LOOK ? 0xff7be0 : 0xffdfb8, 0.26, 3.0);
    if (look === NULL_LOOK) {
      applyRimLight(this.bodyMat, 0xff5fd0, 0.62, 2.3);
    }
    this.group.add(this.hips);
    this.hips.position.y = 0.95;
    this.hips.add(this.torso);
    this.buildTorso(C);
    this.buildHead(C);
    this.arm = [this.buildArm(1, C), this.buildArm(-1, C)];
    this.leg = [this.buildLeg(1, C), this.buildLeg(-1, C)];

    this.charge = new THREE.Mesh(ball(0.13), new THREE.MeshBasicMaterial({ color: 0xaef6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.charge.position.set(0, -0.4, 0.02);
    this.arm[1].low.add(this.charge);
    this.aura = rimShell(pill(0.62, 1.05), 0x7fe9ff);
    this.aura.position.y = 1.02;
    this.group.add(this.aura);
  }

  private buildTorso(C: typeof EXE_COLORS) {
    const b = new PartBuilder();
    const profile: Array<[number, number]> = [[0.02, -0.1], [0.12, -0.08], [0.155, -0.02], [0.152, 0.06], [0.128, 0.17], [0.143, 0.28], [0.176, 0.38], [0.178, 0.45], [0.13, 0.52], [0.072, 0.56], [0.066, 0.66]];
    const SX = 1.2;
    const SZ = 0.86;
    b.add(lathe(profile, SX, SZ, 0, Math.PI * 2, 26), C.navy);
    // Darker back and flanks, then the mint side stripes running hip -> armpit
    const side = profile.slice(2, 8);
    b.add(lathe(side, SX, SZ, 2.2, Math.PI * 2 - 4.4, 14, 0.002), C.navyDark, { flat: true });
    for (const s of [1, -1]) {
      const a = s > 0 ? 0.92 : -0.92 - 0.42;
      b.add(lathe(side, SX, SZ, a - 0.05, 0.52, 5, 0.003), C.navyDark, { flat: true });
      b.add(lathe(side, SX, SZ, a, 0.42, 5, 0.006), C.mint, { flat: true });
      b.add(lathe(side, SX, SZ, s > 0 ? a : a + 0.3, 0.12, 3, 0.008), C.mintDeep, { flat: true });
    }
    // Signature chest emblem
    const ez = 0.158;
    const er: [number, number, number] = [Math.PI / 2 - 0.1, 0, 0];
    b.add(cyl(0.104, 0.118, 0.045, 28), C.goldDeep, { p: [0, 0.35, ez - 0.012], r: er });
    b.add(cyl(0.094, 0.104, 0.03, 28), C.gold, { p: [0, 0.352, ez + 0.012], r: er });
    b.add(cyl(0.068, 0.072, 0.03, 28), C.red, { p: [0, 0.353, ez + 0.024], r: er });
    // Facet highlight, thin diagonal cut, and the two dark rim notches at opposite ends of it
    const disc = (r0: number, r1: number, a0: number, len: number, col: number, z: number) => b.add(new THREE.RingGeometry(r0, r1, 14, 1, a0, len), col, { p: [0, 0.354, ez + z], r: [-0.1, 0, 0], flat: true });
    disc(0.0, 0.067, 0.75, 1.5, 0xff5d57, 0.0405);
    disc(0.0, 0.067, 3.9, 1.5, 0xb8141f, 0.0405);
    disc(0.044, 0.069, 0.42, 0.62, 0x14060a, 0.042);
    disc(0.044, 0.069, 3.56, 0.62, 0x14060a, 0.042);
    b.add(rbox(0.136, 0.011, 0.007, 0.002), 0x16040a, { p: [0, 0.354, ez + 0.042], r: [-0.1, 0, 0.72], flat: true });
    b.add(rbox(0.068, 0.009, 0.006, 0.002), 0x16040a, { p: [0, 0.354, ez + 0.042], r: [-0.1, 0, -0.85], flat: true });
    b.add(cone(0.036, 0.11, 3), C.mintDeep, { p: [0, 0.2, 0.128], r: [Math.PI + 0.16, 0, 0], s: [1, 1, 0.3], flat: true });
    // Gold shoulder pads peeking out from under the cape
    b.pair(() => ball(0.1, 18, 12), C.gold, { p: [0.222, 0.455, 0.045], s: [1.12, 0.82, 1.02], r: [0, 0, -0.35] });
    // Cape mantle over the shoulders + the wrapped scarf collar
    b.add(lathe([[0.292, 0.41], [0.285, 0.47], [0.24, 0.53], [0.15, 0.585], [0.1, 0.61]], 1.04, 0.82, 0.98, Math.PI * 2 - 1.96, 24), C.armorBlue);
    b.pair(() => loft([{ z: -0.13, w: 0.09, y0: -0.05, y1: 0.05, pow: 2 }, { z: 0, w: 0.12, y0: -0.055, y1: 0.05, pow: 2 }, { z: 0.13, w: 0.07, y0: -0.05, y1: 0.03, pow: 2 }]), C.armorBlue, { p: [0.215, 0.515, 0.09], r: [0.25, -0.7, -0.55] });
    const strand = (rx: number, rz: number, y: number, dip: number, phase: number, r: number, col: number) => {
      const pts: Array<[number, number, number]> = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        pts.push([Math.sin(a) * rx, y - dip * Math.max(0, Math.cos(a - phase)) + 0.012 * Math.sin(a * 3 + phase * 2), Math.cos(a) * rz + 0.015]);
      }
      b.add(loopTube(pts, r), col);
    };
    strand(0.205, 0.168, 0.515, 0.058, 0.15, 0.048, C.armorDeep);
    strand(0.188, 0.156, 0.555, 0.052, 0.42, 0.052, C.armorBlue);
    strand(0.158, 0.136, 0.606, 0.044, -0.45, 0.046, C.armorBlue);
    strand(0.126, 0.114, 0.642, 0.022, 0.78, 0.038, C.armorDeep);
    // Crisp glowing inner core rim behind the NetNavi emblem
    b.add(ring(0.116, 0.009, Math.PI * 2, 28), 0xffe67a, { p: [0, 0.352, ez - 0.006], r: [-0.1, 0, 0], glow: true, flat: true });
    const g = b.build(this.bodyMat);
    this.torso.add(g);
  }

  private buildHead(C: typeof EXE_COLORS) {
    this.head.position.set(0, 0.64, 0.01);
    this.torso.add(this.head);
    const H = 0.205; // skull centre above the neck pivot
    const b = new PartBuilder();
    const at = (y = 0, z = 0): { p: [number, number, number] } => ({ p: [0, H + y, z] });
    b.add(ball(0.186, 18, 12), C.hair, at(-0.022, -0.018));
    // Helmet: side shells, then the centre stripe, then the two gold crest plates with an ink gap between
    const R = 0.252;
    const U0 = -3 * DEG;
    const U1 = 212 * DEG;
    b.add(crownPatch(R, U0, U1, -90 * DEG, 90 * DEG, 30, 28), C.helmetSide, at());
    b.add(crownPatch(R + 0.003, U0, U1, -37 * DEG, 37 * DEG, 30, 12), C.helmet, { ...at(), flat: true });
    b.add(crownPatch(R + 0.0045, U0 + 8 * DEG, 92 * DEG, -23.5 * DEG, 23.5 * DEG, 16, 8), 0x0a1650, { ...at(), flat: true });
    b.add(crownPatch(R + 0.0075, U0 + 9.5 * DEG, 40 * DEG, -21.5 * DEG, 21.5 * DEG, 10, 8), C.gold, { ...at(), flat: true });
    b.add(crownPatch(R + 0.0075, 48 * DEG, 90 * DEG, -21.5 * DEG, 21.5 * DEG, 10, 8), C.gold, { ...at(), flat: true });
    b.add(crownPatch(R + 0.009, U0 + 9.5 * DEG, 17 * DEG, -21.5 * DEG, 21.5 * DEG, 5, 8), C.goldDeep, { ...at(), flat: true });
    b.add(crownPatch(R + 0.0045, 41.5 * DEG, 46.5 * DEG, -23.5 * DEG, 23.5 * DEG, 3, 8), C.helmet, { ...at(), flat: true });
    // Mint fins running front to back
    for (const s of [1, -1]) {
      const x = 0.152 * s;
      const r = Math.sqrt(R * R - x * x) + 0.004;
      const fin = new THREE.TorusGeometry(r, 0.017, 6, 30, 172 * DEG);
      fin.rotateY(-Math.PI / 2); // arc now runs from +Z over the crown
      b.add(fin, C.mint, { p: [x, H, 0], s: [1.25, 1, 1] });
    }
    // Brow band and the V-shaped visor point
    b.add(crownPatch(R + 0.008, U0 - 2 * DEG, U0 + 5 * DEG, -72 * DEG, 72 * DEG, 3, 28), C.visor, { ...at(), flat: true });
    b.add(crownPatch(R + 0.011, U0 - 1 * DEG, U0 + 6 * DEG, -25 * DEG, 25 * DEG, 5, 20, 13 * DEG), C.visor, { ...at(), flat: true });
    // Ear pods: stepped gold housings with red cores
    const pod: Array<[number, number]> = [[0.02, -0.035], [0.118, -0.03], [0.124, 0.0], [0.108, 0.034], [0.09, 0.044], [0.0, 0.045]];
    b.pair(() => lathe(pod, 1, 1, 0, Math.PI * 2, 24), C.gold, { p: [0.236, H - 0.03, 0.0], r: [0, 0, -Math.PI / 2] });
    b.pair(() => cyl(0.078, 0.084, 0.02, 24), C.red, { p: [0.286, H - 0.03, 0], r: [0, 0, -Math.PI / 2] });
    b.pair(() => rbox(0.012, 0.15, 0.014, 0.004), 0x14060a, { p: [0.298, H - 0.03, 0], r: [0.5, 0, 0], flat: true });
    b.pair(() => rbox(0.012, 0.03, 0.06, 0.004), 0x14060a, { p: [0.297, H - 0.085, 0.02], r: [0.5, 0, 0], flat: true });
    // Swept-back hair spikes
    b.pair(() => cone(0.05, 0.38, 5), C.hair, { p: [0.165, H - 0.02, -0.29], r: [-Math.PI / 2 + 0.2, 0, -0.3] });
    b.pair(() => cone(0.038, 0.22, 5), C.hair, { p: [0.15, H - 0.09, -0.22], r: [-Math.PI / 2 - 0.1, 0, -0.35] });
    b.add(cyl(0.066, 0.076, 0.1, 14), C.navyDark, { p: [0, 0.01, -0.01] });
    this.head.add(b.build(this.bodyMat, 0.013));
    const face = new THREE.Mesh(faceGeometry(), this.faceMat);
    face.position.set(0, H, 0.026);
    this.head.add(face);
  }

  private buildArm(s: 1 | -1, C: typeof EXE_COLORS): Limb {
    const up = new THREE.Group();
    up.position.set(0.232 * s, 0.44, 0.01);
    this.torso.add(up);
    up.add(new PartBuilder().add(pill(0.056, 0.17), C.navy, { p: [0, -0.115, 0] }).build(this.bodyMat, 0.012));
    const low = new THREE.Group();
    low.position.y = -0.245;
    up.add(low);
    const b = new PartBuilder();
    // Wide cuff at the elbow -> slim wrist -> big fist, exactly as drawn
    b.add(lathe([[0.03, 0.045], [0.1, 0.05], [0.118, 0.03], [0.122, -0.075], [0.108, -0.095], [0.074, -0.11], [0.07, -0.2], [0.082, -0.225], [0.03, -0.235]].reverse() as Array<[number, number]>, 1, 1, 0, Math.PI * 2, 22), C.armorBlue);
    b.add(lathe([[0.119, -0.085], [0.1235, -0.075], [0.1235, -0.058], [0.12, -0.05]], 1, 1, 0, Math.PI * 2, 22, 0.001), C.armorDeep, { flat: true });
    b.add(rbox(0.165, 0.155, 0.15, 0.05, 2), C.armorBlue, { p: [0, -0.305, 0.0] });
    for (let f = 0; f < 4; f++) b.add(rbox(0.045, 0.085, 0.062, 0.02, 2), C.armorBlue, { p: [(f - 1.5) * 0.042, -0.345, 0.062], r: [0.12, 0, 0] });
    b.add(pill(0.028, 0.06), C.armorBlue, { p: [-0.088 * s, -0.3, 0.05], r: [0.6, 0, 0.35 * s] });
    b.add(rbox(0.15, 0.02, 0.02, 0.006), C.armorDeep, { p: [0, -0.3, 0.09], flat: true });
    low.add(b.build(this.bodyMat, 0.013));
    return { up, low };
  }

  private buildLeg(s: 1 | -1, C: typeof EXE_COLORS): Limb {
    const up = new THREE.Group();
    up.position.set(0.094 * s, -0.01, 0);
    this.hips.add(up);
    const thigh: Array<[number, number]> = [[0.074, -0.34], [0.08, -0.26], [0.095, -0.12], [0.1, -0.02], [0.05, 0.05]];
    const t = new PartBuilder();
    t.add(lathe(thigh, 1, 1.05, 0, Math.PI * 2, 18), C.navy);
    const a = s > 0 ? 1.0 : -1.0 - 0.6;
    t.add(lathe(thigh.slice(0, 4), 1, 1.05, a, 0.6, 5, 0.004), C.mint, { flat: true });
    t.add(lathe(thigh.slice(0, 4), 1, 1.05, s > 0 ? a : a + 0.45, 0.15, 3, 0.006), C.mintDeep, { flat: true });
    up.add(t.build(this.bodyMat, 0.012));

    const low = new THREE.Group();
    low.position.y = -0.285;
    up.add(low);
    const b = new PartBuilder();
    // Boot: flared cuff, slim shaft, chunky foot, two-tone sole
    b.add(lathe([[0.06, -0.545], [0.098, -0.54], [0.1, -0.45], [0.094, -0.36], [0.088, -0.25], [0.098, -0.17], [0.13, -0.13], [0.148, -0.11], [0.15, 0.0], [0.142, 0.022], [0.112, 0.03], [0.07, 0.0]], 1, 1.06, 0, Math.PI * 2, 24), C.armorBlue);
    b.add(lathe([[0.13, -0.133], [0.15, -0.112], [0.152, -0.096], [0.151, -0.09]], 1, 1.06, 0, Math.PI * 2, 24, 0.001), C.armorDeep, { flat: true });
    b.add(lathe([[0.112, 0.031], [0.076, 0.012]], 1, 1.06, 0, Math.PI * 2, 24, 0.001), C.armorDeep, { flat: true });
    b.add(lathe([[0.091, -0.31], [0.087, -0.25], [0.096, -0.185]], 1, 1.06, -0.42, 0.84, 6, 0.006), C.shinTab, { flat: true });
    b.add(loft([
      { z: -0.11, w: 0.13, y0: -0.655, y1: -0.52 }, { z: -0.07, w: 0.19, y0: -0.655, y1: -0.45 }, { z: 0.04, w: 0.205, y0: -0.655, y1: -0.44 },
      { z: 0.13, w: 0.22, y0: -0.655, y1: -0.5 }, { z: 0.22, w: 0.225, y0: -0.655, y1: -0.545 }, { z: 0.275, w: 0.17, y0: -0.655, y1: -0.575 }, { z: 0.29, w: 0.09, y0: -0.655, y1: -0.6 },
    ]), C.armorBlue);
    b.add(loft([
      { z: -0.125, w: 0.13, y0: -0.665, y1: -0.612 }, { z: -0.09, w: 0.205, y0: -0.665, y1: -0.612 }, { z: 0.1, w: 0.232, y0: -0.665, y1: -0.612 },
      { z: 0.235, w: 0.238, y0: -0.665, y1: -0.6 }, { z: 0.292, w: 0.18, y0: -0.665, y1: -0.595 }, { z: 0.308, w: 0.1, y0: -0.665, y1: -0.605 },
    ]), C.sole);
    low.add(b.build(this.bodyMat, 0.014));
    return { up, low };
  }

  // ---------------- Animation ----------------
  private to(g: THREE.Object3D, x: number, y: number, z: number, k: number) {
    g.rotation.x += (x - g.rotation.x) * k;
    g.rotation.y += (y - g.rotation.y) * k;
    g.rotation.z += (z - g.rotation.z) * k;
  }

  update(a: ExeAnim) {
    const { dt, time } = a;
    const run = Math.min(1, a.speed / 8.5);
    const sprint = THREE.MathUtils.clamp((a.speed - 9.5) / 4.5, 0, 1);
    this.stride += a.speed * dt * ((Math.PI * 2) / (3 + 0.13 * a.speed));
    const p = this.stride;
    if (a.grounded && !this.wasGrounded) this.land = Math.min(1, Math.max(0.35, -this.lastVy / 16));
    this.wasGrounded = a.grounded;
    this.lastVy = a.vy;
    this.land = Math.max(0, this.land - dt * 4.2);

    // Targets: [x, y, z] per joint. Negative X swings a limb forward.
    let torso: number[] = [0.03, 0, 0];
    let head: number[] = [0, Math.sin(time * 0.6) * 0.12, 0];
    let hipY = 0.95;
    let hipPitch = 0;
    let armL: number[] = [-0.35, 0, 0.42];
    let armR: number[] = [-0.35, 0, -0.42];
    let elbL: number[] = [-1.35, 0, -0.25];
    let elbR: number[] = [-1.35, 0, 0.25];
    let legL: number[] = [-0.1, 0, 0.17];
    let legR: number[] = [0.1, 0, -0.17];
    let kneeL = 0.12;
    let kneeR = 0.1;
    let rate = 16;

    if (a.flying) {
      const f = Math.min(1, a.speed / 13);
      hipPitch = 1.12 * f;
      hipY = 0.98 + Math.sin(time * 2.2) * 0.04 * (1 - f);
      torso = [0.06, 0, Math.sin(time * 1.3) * 0.04];
      head = [-0.75 * f, 0, 0];
      armR = [THREE.MathUtils.lerp(-0.25, -2.75, f), 0, THREE.MathUtils.lerp(-0.5, -0.12, f)];
      elbR = [THREE.MathUtils.lerp(-0.5, -0.05, f), 0, 0];
      armL = [THREE.MathUtils.lerp(-0.25, 0.35, f), 0, THREE.MathUtils.lerp(0.5, 0.3, f)];
      elbL = [-0.5, 0, 0];
      legL = [THREE.MathUtils.lerp(-0.5, 0.12, f), 0, 0.06];
      legR = [0.12, 0, -0.06];
      kneeL = THREE.MathUtils.lerp(0.95, 0.12, f);
      kneeR = 0.25;
      rate = 8;
    } else if (a.wallRun) {
      const s = Math.sin(time * 19);
      const c = Math.cos(time * 19);
      hipPitch = -1.05;
      hipY = 0.8;
      torso = [0.25, 0, 0]; head = [0.35, 0, 0];
      legL = [-0.55 - s * 0.85, 0, 0.08]; legR = [-0.55 + s * 0.85, 0, -0.08];
      kneeL = 0.5 + Math.max(0, c) * 1.1; kneeR = 0.5 + Math.max(0, -c) * 1.1;
      armL = [-1.0 + s * 0.9, 0, 0.3]; armR = [-1.0 - s * 0.9, 0, -0.3];
      elbL = [-1.2, 0, 0]; elbR = [-1.2, 0, 0];
      rate = 24;
    } else if (a.diving) {
      hipPitch = 0.5;
      torso = [0.5, 0, 0]; head = [-0.5, 0, 0];
      armR = [-2.6, 0, -0.1]; elbR = [-0.1, 0, 0];
      armL = [0.6, 0, 0.6]; elbL = [-0.8, 0, 0];
      legL = [-0.9, 0, 0.08]; legR = [0.35, 0, -0.08];
      kneeL = 1.5; kneeR = 0.4;
      rate = 26;
    } else if (!a.grounded) {
      if (a.gliding) {
        torso = [0.32, 0, 0];
        head = [-0.3, 0, 0];
        armL = [0.15, 0, 1.38]; armR = [0.15, 0, -1.38];
        elbL = [-0.18, 0, 0]; elbR = [-0.18, 0, 0];
        legL = [0.35, 0, 0.1]; legR = [0.55, 0, -0.1];
        kneeL = 0.35; kneeR = 0.7;
      } else if (a.vy > 0) {
        torso = [0.1, 0, 0];
        armL = [-1.0, 0, 0.5]; armR = [0.7, 0, -0.4];
        elbL = [-1.2, 0, 0]; elbR = [-0.9, 0, 0];
        legL = [-1.15, 0, 0.08]; legR = [0.28, 0, -0.08];
        kneeL = 1.5; kneeR = 0.5;
      } else {
        torso = [0.12, 0, 0];
        armL = [-0.5, 0, 1.0]; armR = [-0.5, 0, -1.0];
        elbL = [-0.7, 0, 0]; elbR = [-0.7, 0, 0];
        legL = [-0.65, 0, 0.14]; legR = [-0.1, 0, -0.14];
        kneeL = 0.95; kneeR = 0.55;
      }
      rate = 12;
    } else if (run > 0.06) {
      const s = Math.sin(p);
      const c = Math.cos(p);
      const amp = 0.5 + 0.42 * run + 0.18 * sprint;
      const k = Math.min(1, run * 1.6);
      torso = [(0.16 + 0.24 * sprint) * k, s * 0.2 * k, 0];
      head = [-(0.1 + 0.18 * sprint) * k, -s * 0.14 * k, 0];
      hipY = 0.95 - 0.05 * k + Math.abs(c) * 0.075 * k;
      legL = [-s * amp * k, 0, 0.05]; legR = [s * amp * k, 0, -0.05];
      kneeL = 0.18 + Math.max(0, c) * (1.25 + 0.4 * sprint) * k;
      kneeR = 0.18 + Math.max(0, -c) * (1.25 + 0.4 * sprint) * k;
      armL = [s * amp * 0.95 * k - 0.05, 0, 0.26]; armR = [-s * amp * 0.95 * k - 0.05, 0, -0.26];
      elbL = [-1.45, 0, -0.1]; elbR = [-1.45, 0, 0.1];
      rate = 26;
    } else {
      const br = Math.sin(time * 2.4);
      torso = [0.03 + br * 0.012, 0.06, 0];
      hipY = 0.935 + br * 0.006;
      armL[0] += br * 0.03;
      armR[0] += br * 0.03;
    }

    if (a.guard) {
      torso = [0.26, 0, 0];
      hipY = 0.84;
      legL = [-0.62, 0, 0.2]; legR = [0.28, 0, -0.2];
      kneeL = 0.75; kneeR = 0.5;
      armL = [-1.15, 0, -0.2]; armR = [-1.15, 0, 0.2];
      elbL = [-1.25, 0, -0.7]; elbR = [-1.25, 0, 0.7];
      rate = 24;
    }
    if (a.casting) {
      armL = [-1.5, 0, 0.25]; armR = [-1.5, 0, -0.25];
      elbL = [-0.1, 0, 0]; elbR = [-0.1, 0, 0];
      rate = 30;
    }
    if (a.lash >= 0) {
      torso = [0.12, THREE.MathUtils.lerp(-0.8, 0.8, a.lash), 0];
      armR = [-0.9, 0, -0.9]; elbR = [-0.4, 0, 0];
      rate = 30;
    }
    if (a.blast || a.charge > 0.08) {
      torso = [0.06, 0.3, 0];
      head = [0, -0.3, 0];
      armR = [-1.52 + (a.blast ? -0.16 : Math.sin(time * 40) * 0.02 * a.charge), 0, 0.02];
      elbR = [-0.02, 0, 0];
      armL = [-0.95, 0, -0.35]; elbL = [-0.95, 0, -0.6];
      rate = 34;
    }
    if (a.melee >= 0) {
      const m = a.melee;
      const hit = m < 0.28 ? 0 : 1 - Math.pow(1 - (m - 0.28) / 0.72, 3);
      if (a.meleeStep === 1) {
        torso = [0.18, THREE.MathUtils.lerp(-0.7, 0.75, hit), 0];
        armR = [THREE.MathUtils.lerp(0.7, -1.62, hit), 0, -0.05]; elbR = [THREE.MathUtils.lerp(-1.9, -0.02, hit), 0, 0];
        armL = [-0.6, 0, 0.3]; elbL = [-1.7, 0, 0];
      } else if (a.meleeStep === 2) {
        torso = [0.14, THREE.MathUtils.lerp(0.75, -0.8, hit), 0];
        armL = [THREE.MathUtils.lerp(0.2, -1.5, hit), 0, THREE.MathUtils.lerp(1.1, -0.25, hit)]; elbL = [-0.55, 0, 0];
        armR = [-0.6, 0, -0.3]; elbR = [-1.7, 0, 0];
      } else {
        torso = [THREE.MathUtils.lerp(-0.4, 0.62, hit), 0.1, 0];
        armR = [THREE.MathUtils.lerp(-3.0, -0.95, hit), 0, -0.1]; elbR = [-0.25, 0, 0];
        armL = [THREE.MathUtils.lerp(-3.0, -0.95, hit), 0, 0.1]; elbL = [-0.25, 0, 0];
        hipY -= 0.1 * hit;
      }
      if (a.grounded) { legR = [0.45, 0, -0.12]; legL = [-0.6, 0, 0.12]; kneeL = 0.6; kneeR = 0.2; hipY -= 0.06; }
      rate = 60;
    }
    if (a.dodge !== undefined && a.dodge >= 0) {
      const low = Math.sin(a.dodge * Math.PI);
      hipY = 0.95 - 0.38 * low;
      torso = [0.75 * low, 0.35, 0]; head = [-0.6 * low, -0.3, 0];
      legL = [-1.3 * low, 0, 0.12]; legR = [0.75 * low, 0, -0.12];
      kneeL = 1.35 * low; kneeR = 0.5;
      armL = [0.7, 0, 0.5]; armR = [0.9, 0, -0.5]; elbL = [-0.6, 0, 0]; elbR = [-0.6, 0, 0];
      rate = 40;
    }
    if (a.expression === 'hurt') { torso = [-0.38, 0.2, 0.1]; head = [0.25, 0, 0]; armL = [0.2, 0, 1.0]; armR = [0.2, 0, -1.0]; rate = 24; }
    if (this.land > 0 && a.grounded) {
      hipY -= this.land * 0.2;
      legL[0] -= this.land * 0.6; legR[0] -= this.land * 0.45;
      kneeL += this.land * 1.0; kneeR += this.land * 0.85;
      torso[0] += this.land * 0.3;
    }

    const k = 1 - Math.exp(-dt * rate);
    this.hips.position.y += (hipY - this.hips.position.y) * k;
    this.hips.rotation.x += (hipPitch - this.hips.rotation.x) * k;
    this.to(this.torso, torso[0], torso[1], torso[2], k);
    this.to(this.head, head[0], head[1], head[2], k);
    this.to(this.arm[0].up, armL[0], armL[1], armL[2], k);
    this.to(this.arm[1].up, armR[0], armR[1], armR[2], k);
    this.to(this.arm[0].low, elbL[0], elbL[1], elbL[2], k);
    this.to(this.arm[1].low, elbR[0], elbR[1], elbR[2], k);
    this.to(this.leg[0].up, legL[0], legL[1], legL[2], k);
    this.to(this.leg[1].up, legR[0], legR[1], legR[2], k);
    this.to(this.leg[0].low, kneeL, 0, -legL[2] * 0.8, k);
    this.to(this.leg[1].low, kneeR, 0, -legR[2] * 0.8, k);

    // Expression + blinking
    const blink = a.expression !== 'hurt' && time % 3.7 < 0.11;
    const face: FaceKey = blink ? 'blink' : a.melee >= 0 || a.blast || a.charge > 0.3 || a.casting ? 'fierce' : a.expression;
    if (face !== this.face) { this.face = face; this.faceMat.map = this.faces[face]; }

    this.charge.material.opacity = a.charge > 0.05 ? 0.35 + a.charge * 0.6 : 0;
    this.charge.scale.setScalar(0.5 + a.charge * 1.3 + Math.sin(time * 34) * 0.06);
    const auraOn = a.absorbing || a.heaven || a.empowered || a.charge > 0.3;
    const u = this.aura.material.uniforms;
    u.uOpacity.value += ((auraOn ? 0.9 : 0) - u.uOpacity.value) * Math.min(1, dt * 7);
    u.uTime.value = time;
    (u.uColor.value as THREE.Color).setHex(a.absorbing ? 0x34f5a5 : a.heaven ? 0xffe066 : a.charge > 0.3 ? 0xffc94d : 0x59d8ff);
    this.aura.visible = u.uOpacity.value > 0.02;
    this.bodyMat.emissive.setHex(a.stealth ? 0x1a1060 : 0x000000);

    this.group.position.copy(a.pos);
    this.group.rotation.y = a.yaw;
    this.group.visible = a.visible;
    this.cape.object.visible = a.visible;
    this.group.updateMatrixWorld(true);
    this.leg.forEach((l, i) => {
      this.spheres[i * 2].c.set(0, -0.05, 0).applyMatrix4(l.low.matrixWorld);
      this.spheres[i * 2].r = 0.185;
      this.spheres[i * 2 + 1].c.set(0, -0.5, 0.02).applyMatrix4(l.low.matrixWorld);
      this.spheres[i * 2 + 1].r = 0.17;
    });
    const mode: CapeMode = a.lash >= 0 ? 'lash' : a.guard ? 'guard' : 'cloth';
    this.cape.update({
      dt, time, torso: this.torso.matrixWorld, yaw: a.yaw, root: a.pos, floorY: a.floorY, spheres: this.spheres,
      mode, lash: a.lash, gliding: a.gliding, flying: a.flying, shadow: a.stealth, empowered: a.empowered || a.heaven, wind: a.wind,
    });
  }
}

/** Idle defaults so menus and viewers can drive the same rig. */
export function idleAnim(over: Partial<ExeAnim> = {}): ExeAnim {
  return {
    dt: 0.016, time: 0, pos: new THREE.Vector3(), yaw: 0, floorY: 0, speed: 0, vy: 0, grounded: true, flying: false, gliding: false,
    melee: -1, meleeStep: 0, blast: false, charge: 0, guard: false, lash: -1, casting: false, stealth: false, absorbing: false,
    heaven: false, empowered: false, expression: 'fierce', visible: true, ...over,
  };
}
