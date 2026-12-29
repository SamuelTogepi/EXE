import * as THREE from 'three';
import { ExeAnim, ExeLook, ExeRig, HERO_LOOK, idleAnim, NULL_LOOK } from './ExeModel';
import { ball, cone, crownPatch, cyl, lathe, loft, loopTube, PartBuilder, pill, rbox, ring, toonGradient, toonMat } from './ToonKit';

export type CharacterKind = 'skirmisher' | 'sentinel' | 'warden' | 'wisp' | 'brute' | 'vex_boss' | 'corvus_boss' | 'null_boss' | 'drum_boss' | 'echo' | 'kira' | 'pike' | 'gus' | 'citizen';

export interface CharAnim {
  time: number;
  dt: number;
  /** 0 = still, 1 = normal move speed */
  move: number;
  /** 0..1 wind-up of the current attack */
  tell: number;
  /** 0..1, decays after an attack lands */
  strike: number;
  talking?: boolean;
}

export interface Character {
  group: THREE.Group;
  mat: THREE.MeshToonMaterial;
  shield?: THREE.Object3D;
  animate(a: CharAnim): void;
}

const BONE = 0xf3edff;
const RIFT = 0x6a35d0;
const RIFT_DARK = 0x35156f;
const CORE = 0xff4fd8;

const bone = (parent: THREE.Object3D, x: number, y: number, z: number) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};
const damp = (g: THREE.Object3D, x: number, y: number, z: number, k: number) => {
  g.rotation.x += (x - g.rotation.x) * k;
  g.rotation.y += (y - g.rotation.y) * k;
  g.rotation.z += (z - g.rotation.z) * k;
};

// ================= Riftborn =================
function skirmisher(): Character {
  const group = new THREE.Group();
  const mat = toonMat();
  const body = bone(group, 0, 0.92, 0);
  body.add(new PartBuilder()
    .add(ball(0.4), RIFT, { s: [1, 1.05, 1.15], p: [0, 0.1, -0.05] })
    .add(ball(0.24), RIFT_DARK, { p: [0, -0.2, 0.02] })
    .add(cone(0.12, 0.45, 5), RIFT_DARK, { p: [0, 0.42, -0.34], r: [-0.9, 0, 0] })
    .add(cone(0.1, 0.36, 5), RIFT_DARK, { p: [0, 0.18, -0.52], r: [-1.3, 0, 0] })
    .add(ball(0.13), CORE, { p: [0, -0.02, 0.36], glow: true, flat: true })
    .build(mat));
  const head = bone(body, 0, 0.42, 0.24);
  head.add(new PartBuilder()
    .add(ball(0.25), RIFT_DARK, { p: [0, 0.04, -0.04] })
    .add(loft([{ z: 0, w: 0.4, y0: -0.16, y1: 0.24, pow: 2.4 }, { z: 0.14, w: 0.34, y0: -0.2, y1: 0.18, pow: 2.4 }, { z: 0.24, w: 0.14, y0: -0.24, y1: 0.02, pow: 2 }]), BONE)
    .pair(() => cone(0.06, 0.42, 6), BONE, { p: [0.17, 0.32, -0.04], r: [-0.45, 0, -0.45] })
    .pair(() => rbox(0.13, 0.05, 0.05, 0.02), CORE, { p: [0.085, 0.03, 0.185], r: [0.1, 0.35, 0.42], glow: true, flat: true })
    .build(mat));
  const arm = (s: 1 | -1) => {
    const a = bone(body, 0.36 * s, 0.14, 0.08);
    a.add(new PartBuilder()
      .add(pill(0.075, 0.3), RIFT, { p: [0.04 * s, -0.2, 0] })
      .add(ball(0.11), RIFT_DARK, { p: [0.06 * s, -0.42, 0.04] })
      .add(cone(0.055, 0.62, 4), BONE, { p: [0.08 * s, -0.5, 0.34], r: [Math.PI / 2 - 0.1, 0, 0] })
      .add(cone(0.035, 0.44, 4), BONE, { p: [0.0, -0.52, 0.26], r: [Math.PI / 2, 0, 0.1 * s] })
      .build(mat, 0.012));
    return a;
  };
  const leg = (s: 1 | -1) => {
    const l = bone(group, 0.18 * s, 0.78, -0.04);
    l.add(new PartBuilder()
      .add(pill(0.11, 0.22), RIFT, { p: [0, -0.16, 0.06], r: [-0.5, 0, 0] })
      .add(pill(0.065, 0.34), RIFT_DARK, { p: [0, -0.5, 0.02], r: [0.35, 0, 0] })
      .add(rbox(0.16, 0.09, 0.3, 0.04), RIFT_DARK, { p: [0, -0.73, 0.06] })
      .build(mat, 0.012));
    return l;
  };
  const [aL, aR, lL, lR] = [arm(1), arm(-1), leg(1), leg(-1)];
  return {
    group, mat,
    animate(a) {
      const k = 1 - Math.exp(-a.dt * 14);
      const w = Math.sin(a.time * 11) * Math.min(1, a.move);
      body.position.y = 0.92 + Math.abs(Math.cos(a.time * 11)) * 0.07 * a.move - a.tell * 0.18;
      damp(body, 0.18 + a.move * 0.2 - a.tell * 0.35 + a.strike * 0.7, 0, 0, k);
      damp(head, -0.12 - a.move * 0.15, Math.sin(a.time * 1.7) * 0.2, Math.sin(a.time * 2.3) * 0.08, k);
      damp(aL, -0.3 + w * 0.6 + a.tell * 2.0 - a.strike * 2.4, 0, 0.35 + a.tell * 0.5, k);
      damp(aR, -0.3 - w * 0.6 + a.tell * 2.0 - a.strike * 2.4, 0, -0.35 - a.tell * 0.5, k);
      damp(lL, -w * 0.85 - a.strike * 0.7, 0, 0.05, k);
      damp(lR, w * 0.85 + a.strike * 0.6, 0, -0.05, k);
    },
  };
}

function sentinel(): Character {
  const group = new THREE.Group();
  const mat = toonMat();
  const core = bone(group, 0, 1.45, 0);
  core.add(new PartBuilder()
    .add(ball(0.46, 20, 16), BONE)
    .add(crownPatch(0.47, 150 * Math.PI / 180, 260 * Math.PI / 180, -1.2, 1.2), RIFT, { flat: true })
    .add(cyl(0.29, 0.33, 0.12, 24), RIFT_DARK, { p: [0, 0, 0.4], r: [Math.PI / 2, 0, 0] })
    .add(cyl(0.2, 0.22, 0.06, 24), 0xff3355, { p: [0, 0, 0.47], r: [Math.PI / 2, 0, 0], glow: true, flat: true })
    .add(ball(0.07), 0xffffff, { p: [0.06, 0.07, 0.5], glow: true, flat: true })
    .pair(() => loft([{ z: -0.4, w: 0.05, y0: 0, y1: 0.1 }, { z: 0, w: 0.09, y0: -0.12, y1: 0.22 }, { z: 0.35, w: 0.04, y0: -0.05, y1: 0.05 }]), RIFT, { p: [0.52, 0, 0], r: [0, 0.2, 0] })
    .build(mat));
  const halo = bone(core, 0, 0, 0);
  const hb = new PartBuilder();
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2;
    hb.add(rbox(0.1, 0.34, 0.08, 0.02), i % 2 ? RIFT : BONE, { p: [Math.cos(t) * 0.78, Math.sin(t) * 0.78, -0.1], r: [0, 0, t] });
  }
  halo.add(hb.build(mat, 0.012));
  return {
    group, mat,
    animate(a) {
      halo.rotation.z += a.dt * (1.2 + a.tell * 14);
      const s = 1 - a.tell * 0.28 + a.strike * 0.3;
      halo.scale.setScalar(s);
      core.rotation.x = Math.sin(a.time * 1.4) * 0.08 - a.strike * 0.4;
      core.rotation.z = Math.sin(a.time * 0.9) * 0.1;
    },
  };
}

function warden(): Character {
  const group = new THREE.Group();
  const mat = toonMat();
  const STEEL = 0x5d6c98;
  const body = bone(group, 0, 1.05, 0);
  body.add(new PartBuilder()
    .add(lathe([[0.2, -0.3], [0.42, -0.22], [0.46, 0.05], [0.58, 0.4], [0.5, 0.6], [0.2, 0.68]], 1.05, 0.78), STEEL)
    .add(lathe([[0.45, -0.24], [0.475, -0.12]], 1.05, 0.78, 0, Math.PI * 2, 20, 0.012), 0xffb020)
    .add(cyl(0.15, 0.17, 0.08, 6), CORE, { p: [0, 0.22, 0.42], r: [Math.PI / 2 - 0.1, 0, 0], glow: true })
    .pair(() => ball(0.3), 0x3d4870, { p: [0.62, 0.5, 0], s: [1, 0.8, 1] })
    .pair(() => cone(0.09, 0.3, 5), BONE, { p: [0.68, 0.78, 0], r: [0, 0, -0.3] })
    .build(mat));
  const head = bone(body, 0, 0.72, 0.06);
  head.add(new PartBuilder()
    .add(rbox(0.42, 0.42, 0.44, 0.1), 0x3d4870, { p: [0, 0.12, 0] })
    .add(rbox(0.3, 0.3, 0.1, 0.04), BONE, { p: [0, 0.08, 0.2] })
    .add(rbox(0.24, 0.05, 0.06, 0.02), CORE, { p: [0, 0.14, 0.24], glow: true, flat: true })
    .add(loft([{ z: -0.3, w: 0.06, y0: 0.2, y1: 0.4 }, { z: 0, w: 0.09, y0: 0.2, y1: 0.52 }, { z: 0.22, w: 0.05, y0: 0.25, y1: 0.36 }]), 0xffb020)
    .build(mat));
  const arm = (s: 1 | -1) => {
    const a = bone(body, 0.62 * s, 0.4, 0);
    a.add(new PartBuilder()
      .add(pill(0.12, 0.26), 0x3d4870, { p: [0.02 * s, -0.25, 0] })
      .add(cyl(0.2, 0.16, 0.32, 10), STEEL, { p: [0.03 * s, -0.56, 0.04] })
      .add(ball(0.17), RIFT_DARK, { p: [0.03 * s, -0.78, 0.05] })
      .build(mat));
    return a;
  };
  const leg = (s: 1 | -1) => {
    const l = bone(group, 0.24 * s, 0.8, 0);
    l.add(new PartBuilder().add(cyl(0.17, 0.2, 0.5, 10), 0x3d4870, { p: [0, -0.3, 0] }).add(rbox(0.36, 0.26, 0.5, 0.08), STEEL, { p: [0, -0.66, 0.06] }).build(mat));
    return l;
  };
  const [aL, aR, lL, lR] = [arm(1), arm(-1), leg(1), leg(-1)];
  const shield = bone(group, 0, 1.1, 0.82);
  shield.name = 'shield';
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.7, 14, 1, true, -0.7, 1.4), new THREE.MeshBasicMaterial({ color: 0xff9d2e, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }));
  plate.position.z = -0.95;
  shield.add(plate);
  const rim = new THREE.Mesh(loopTube([[-0.68, -0.85, -0.14], [-0.68, 0.85, -0.14], [0, 0.95, 0.1], [0.68, 0.85, -0.14], [0.68, -0.85, -0.14], [0, -0.95, 0.1]], 0.035, 40), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  shield.add(rim);
  return {
    group, mat, shield,
    animate(a) {
      const k = 1 - Math.exp(-a.dt * 11);
      const w = Math.sin(a.time * 6.5) * Math.min(1, a.move);
      body.position.y = 1.05 + Math.abs(w) * 0.05 - a.tell * 0.12;
      damp(body, 0.05 - a.tell * 0.25 + a.strike * 0.45, w * 0.08, 0, k);
      damp(head, 0, Math.sin(a.time * 0.9) * 0.12, 0, k);
      damp(aL, -1.0 - a.strike * 0.6, 0, 0.1, k);
      damp(aR, a.tell * 1.4 - a.strike * 2.0 - 0.2, 0, -0.18, k);
      damp(lL, -w * 0.6, 0, 0, k);
      damp(lR, w * 0.6, 0, 0, k);
      (plate.material as THREE.MeshBasicMaterial).opacity = 0.36 + Math.sin(a.time * 5) * 0.08;
    },
  };
}

function wisp(): Character {
  const group = new THREE.Group();
  const mat = toonMat();
  const core = bone(group, 0, 1.6, 0);
  core.add(new PartBuilder()
    .add(lathe([[0.36, -0.12], [0.43, 0.02], [0.38, 0.24], [0.2, 0.42], [0.02, 0.48]]), 0xb45cff)
    .add(lathe([[0.02, -0.1], [0.36, -0.12]]), RIFT_DARK, { flat: true })
    .add(ball(0.25), BONE, { p: [0, 0.06, 0.32], s: [1.05, 1.0, 0.7] })
    .pair(() => ball(0.05), 0x2a0a4a, { p: [0.09, 0.1, 0.475], s: [0.8, 1.5, 0.5], flat: true })
    .add(ball(0.045), 0x2a0a4a, { p: [0, -0.05, 0.485], s: [1, 0.8, 0.5], flat: true })
    .add(ball(0.09), CORE, { p: [0, 0.56, 0], glow: true })
    .build(mat));
  const tails: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2;
    const g = bone(core, Math.cos(t) * 0.24, -0.1, Math.sin(t) * 0.24);
    g.add(new PartBuilder().add(cone(0.065, 0.7, 6), i % 2 ? 0xb45cff : CORE, { p: [0, -0.33, 0], r: [Math.PI, 0, 0] }).build(mat, 0.01));
    tails.push(g);
  }
  return {
    group, mat,
    animate(a) {
      tails.forEach((g, i) => { g.rotation.x = Math.sin(a.time * 3.2 + i * 1.1) * 0.35 - a.move * 0.3; g.rotation.z = Math.cos(a.time * 2.7 + i) * 0.3; });
      const pulse = 1 + Math.sin(a.time * 4) * 0.05 + a.tell * 0.35 - a.strike * 0.25;
      core.scale.set(pulse, 2 - pulse, pulse);
      core.rotation.z = Math.sin(a.time * 1.6) * 0.18;
    },
  };
}

function brute(): Character {
  const group = new THREE.Group();
  const mat = toonMat();
  const HOT = 0xff8a2b;
  const body = bone(group, 0, 1.3, 0);
  body.add(new PartBuilder()
    .add(ball(0.92, 20, 14), RIFT_DARK, { p: [0, 0.42, -0.08], s: [1.15, 0.92, 0.9] })
    .add(ball(0.62), RIFT, { p: [0, -0.12, 0.08], s: [1.05, 0.9, 0.95] })
    .add(rbox(0.5, 0.08, 0.08, 0.03), HOT, { p: [0.12, 0.35, 0.72], r: [0, 0, 0.6], glow: true, flat: true })
    .add(rbox(0.42, 0.07, 0.08, 0.03), HOT, { p: [-0.2, 0.18, 0.74], r: [0, 0, -0.5], glow: true, flat: true })
    .add(rbox(0.3, 0.06, 0.08, 0.03), HOT, { p: [0.1, 0.02, 0.7], r: [0, 0, 0.3], glow: true, flat: true })
    .pair(() => cone(0.18, 0.6, 6), BONE, { p: [0.62, 1.1, -0.2], r: [-0.3, 0, -0.5] })
    .add(cone(0.16, 0.55, 6), BONE, { p: [0, 1.2, -0.45], r: [-0.6, 0, 0] })
    .build(mat, 0.02));
  const head = bone(body, 0, 0.82, 0.86);
  head.add(new PartBuilder()
    .add(ball(0.36), RIFT_DARK)
    .add(loft([{ z: 0.04, w: 0.6, y0: -0.28, y1: 0.24 }, { z: 0.24, w: 0.52, y0: -0.3, y1: 0.18 }, { z: 0.36, w: 0.34, y0: -0.26, y1: 0.06 }]), BONE)
    .pair(() => rbox(0.17, 0.07, 0.06, 0.02), HOT, { p: [0.13, 0.03, 0.32], r: [0, 0.25, 0.35], glow: true, flat: true })
    .pair(() => cone(0.06, 0.26, 6), 0xffe9c9, { p: [0.16, -0.14, 0.36], r: [0.2, 0, -0.1] })
    .build(mat, 0.018));
  const arm = (s: 1 | -1) => {
    const a = bone(body, 0.98 * s, 0.55, 0.1);
    a.add(new PartBuilder()
      .add(pill(0.24, 0.5), RIFT, { p: [0.08 * s, -0.4, 0] })
      .add(rbox(0.66, 0.66, 0.7, 0.18), RIFT_DARK, { p: [0.12 * s, -1.15, 0.1] })
      .add(rbox(0.68, 0.1, 0.72, 0.04), HOT, { p: [0.12 * s, -1.05, 0.1], glow: true })
      .pair(() => rbox(0.2, 0.2, 0.18, 0.06), BONE, { p: [0.12, -1.35, 0.46] })
      .build(mat, 0.02));
    return a;
  };
  const leg = (s: 1 | -1) => {
    const l = bone(group, 0.38 * s, 0.85, 0);
    l.add(new PartBuilder().add(cyl(0.28, 0.24, 0.55, 12), RIFT, { p: [0, -0.25, 0] }).add(rbox(0.52, 0.34, 0.66, 0.12), RIFT_DARK, { p: [0, -0.67, 0.08] }).build(mat, 0.018));
    return l;
  };
  const [aL, aR, lL, lR] = [arm(1), arm(-1), leg(1), leg(-1)];
  return {
    group, mat,
    animate(a) {
      const k = 1 - Math.exp(-a.dt * 9);
      const w = Math.sin(a.time * 4.6) * Math.min(1, a.move);
      body.position.y = 1.3 + Math.sin(a.time * 2) * 0.03 + Math.abs(w) * 0.05 + a.tell * 0.12 - a.strike * 0.35;
      damp(body, 0.12 - a.tell * 0.4 + a.strike * 0.8, w * 0.1, 0, k);
      damp(aL, -w * 0.4 - a.tell * 2.7 - a.strike * 0.9, 0, 0.18, k * 1.3);
      damp(aR, w * 0.4 - a.tell * 2.7 - a.strike * 0.9, 0, -0.18, k * 1.3);
      damp(head, -0.1 + a.tell * 0.3, Math.sin(a.time * 0.8) * 0.15, 0, k);
      damp(lL, -w * 0.5, 0, 0, k);
      damp(lR, w * 0.5, 0, 0, k);
    },
  };
}

// ================= Humans =================
interface HumanLook { skin: number; top: number; bottom: number; shoe: number; eye: string; stern?: boolean; mask?: boolean }

function humanFace(l: HumanLook): THREE.MeshToonMaterial {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = `#${l.skin.toString(16).padStart(6, '0')}`;
  g.fillRect(0, 0, 256, 256);
  for (const s of [1, -1]) {
    const x = 128 + 40 * s;
    g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(x, 142, 17, 23, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = l.eye;
    g.beginPath(); g.ellipse(x - 2 * s, 144, 11, 19, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0c0a1c';
    g.beginPath(); g.ellipse(x - 2 * s, 145, 5, 10, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(x + 4, 136, 4, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#1a1230';
    g.lineCap = 'round';
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(x - 18 * s, 124); g.quadraticCurveTo(x, 116, x + 20 * s, 124); g.stroke();
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(x - 16 * s, l.stern ? 112 : 104); g.lineTo(x + 18 * s, l.stern ? 98 : 102); g.stroke();
  }
  g.strokeStyle = '#6d2f1c';
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(112, 194); g.quadraticCurveTo(130, l.stern ? 190 : 202, 148, 192); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshToonMaterial({ map: t, gradientMap: toonGradient() });
}

interface Human { group: THREE.Group; mat: THREE.MeshToonMaterial; hips: THREE.Group; torso: THREE.Group; head: THREE.Group; armL: THREE.Group; armR: THREE.Group; elbL: THREE.Group; elbR: THREE.Group; legL: THREE.Group; legR: THREE.Group }

function human(l: HumanLook, decorate: (where: 'torso' | 'head' | 'leg' | 'fore', b: PartBuilder, s: 1 | -1) => void): Human {
  const group = new THREE.Group();
  const mat = toonMat();
  const hips = bone(group, 0, 1.0, 0);
  const torso = bone(hips, 0, 0, 0);
  const tb = new PartBuilder().add(lathe([[0.02, -0.08], [0.15, -0.05], [0.155, 0.05], [0.135, 0.18], [0.17, 0.36], [0.17, 0.46], [0.09, 0.53], [0.055, 0.56], [0.055, 0.64]], 1.18, 0.82), l.top);
  decorate('torso', tb, 1);
  torso.add(tb.build(mat, 0.012));
  const head = bone(torso, 0, 0.62, 0.01);
  const hb = new PartBuilder().add(cyl(0.05, 0.055, 0.1, 10), l.skin, { p: [0, 0, 0] }).add(ball(0.185, 18, 14), l.skin, { p: [0, 0.2, 0], s: [0.95, 1.1, 1] });
  decorate('head', hb, 1);
  head.add(hb.build(mat, 0.012));
  if (!l.mask) {
    const fg = new THREE.SphereGeometry(0.19, 24, 18, 0, Math.PI, 0.6, 2.3);
    const p = fg.attributes.position as THREE.BufferAttribute;
    const uv = fg.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i) * 0.95, p.getY(i) * 1.1, p.getZ(i)); uv.setXY(i, p.getX(i) / 0.42 + 0.5, p.getY(i) / 0.42 + 0.5); }
    const f = new THREE.Mesh(fg, humanFace(l));
    f.position.set(0, 0.2, 0.004);
    head.add(f);
  }
  const arm = (s: 1 | -1): [THREE.Group, THREE.Group] => {
    const u = bone(torso, 0.225 * s, 0.42, 0);
    u.add(new PartBuilder().add(pill(0.055, 0.2), l.top, { p: [0, -0.13, 0] }).build(mat, 0.011));
    const e = bone(u, 0, -0.27, 0);
    const b = new PartBuilder().add(pill(0.048, 0.18), l.top, { p: [0, -0.11, 0] }).add(ball(0.06), l.skin, { p: [0, -0.27, 0.01], s: [0.9, 1.1, 1] });
    decorate('fore', b, s);
    e.add(b.build(mat, 0.011));
    return [u, e];
  };
  const leg = (s: 1 | -1) => {
    const g = bone(hips, 0.09 * s, -0.02, 0);
    const b = new PartBuilder().add(lathe([[0.05, -0.88], [0.062, -0.8], [0.07, -0.5], [0.085, -0.2], [0.095, 0], [0.05, 0.05]]), l.bottom).add(loft([{ z: -0.09, w: 0.1, y0: -0.98, y1: -0.84 }, { z: 0.02, w: 0.13, y0: -0.98, y1: -0.83 }, { z: 0.14, w: 0.13, y0: -0.98, y1: -0.9 }, { z: 0.19, w: 0.07, y0: -0.98, y1: -0.93 }]), l.shoe);
    decorate('leg', b, s);
    g.add(b.build(mat, 0.011));
    return g;
  };
  const [armL, elbL] = arm(1);
  const [armR, elbR] = arm(-1);
  return { group, mat, hips, torso, head, armL, armR, elbL, elbR, legL: leg(1), legR: leg(-1) };
}

function standIdle(h: Human, a: CharAnim, armPose: [number, number]) {
  const k = 1 - Math.exp(-a.dt * 8);
  const b = Math.sin(a.time * 2.1);
  h.hips.position.y = 1.0 + b * 0.006;
  damp(h.torso, 0.02 + b * 0.012, Math.sin(a.time * 0.5) * 0.06, 0, k);
  damp(h.head, a.talking ? Math.sin(a.time * 7) * 0.06 : 0, Math.sin(a.time * 0.7) * 0.14, 0, k);
  damp(h.armL, armPose[0] + (a.talking ? Math.sin(a.time * 4) * 0.25 : 0), 0, 0.12, k);
  damp(h.armR, armPose[1], 0, -0.12, k);
}

function kira(): Character {
  const h = human({ skin: 0xf0b48c, top: 0x12907f, bottom: 0x28305c, shoe: 0xe8f4ff, eye: '#0ea37f' }, (w, b, s) => {
    if (w === 'torso') {
      b.add(lathe([[0.17, -0.2], [0.17, -0.05], [0.152, 0.12], [0.182, 0.36], [0.18, 0.46]], 1.2, 0.88, 0.5, Math.PI * 2 - 1.0, 20, 0.012), 0x0c6e66);
      b.pair(() => rbox(0.07, 0.32, 0.02, 0.008), 0xf2fbff, { p: [0.07, 0.3, 0.16], r: [-0.06, 0.25, 0.14], flat: true });
      b.add(rbox(0.09, 0.12, 0.03, 0.01), 0x4ff0c0, { p: [-0.13, 0.06, 0.13], glow: true });
      b.add(loopTube([[0, 0.52, 0.12], [0.12, 0.53, 0], [0, 0.54, -0.11], [-0.12, 0.53, 0]], 0.03), 0x0c6e66);
    } else if (w === 'head') {
      const H = 0x3a2468;
      b.add(ball(0.205, 18, 14), H, { p: [0, 0.225, -0.03], s: [1, 1.08, 1] });
      b.add(loft([{ z: -0.02, w: 0.38, y0: 0.32, y1: 0.42 }, { z: 0.14, w: 0.36, y0: 0.27, y1: 0.4 }, { z: 0.19, w: 0.26, y0: 0.27, y1: 0.33 }]), H);
      b.pair(() => loft([{ z: -0.05, w: 0.06, y0: -0.02, y1: 0.24 }, { z: 0.06, w: 0.07, y0: -0.06, y1: 0.26 }, { z: 0.13, w: 0.04, y0: 0.05, y1: 0.24 }]), H, { p: [0.175, 0.06, 0.0] });
      b.add(pill(0.075, 0.28), H, { p: [0, 0.14, -0.26], r: [0.25, 0, 0] });
      b.add(ring(0.055, 0.018), 0x4ff0c0, { p: [0, 0.32, -0.23], r: [0.5, 0, 0] });
      b.add(rbox(0.36, 0.05, 0.05, 0.02), 0x1b2448, { p: [0, 0.33, 0.17] });
      b.pair(() => cyl(0.05, 0.05, 0.04, 14), 0x66ffd6, { p: [0.07, 0.34, 0.195], r: [Math.PI / 2, 0, 0], glow: true });
    } else if (w === 'fore' && s === 1) b.add(rbox(0.13, 0.12, 0.13, 0.03), 0x1b2448, { p: [0, -0.16, 0] }).add(rbox(0.09, 0.07, 0.02, 0.005), 0x66ffd6, { p: [0, -0.16, 0.07], glow: true, flat: true });
  });
  h.elbL.rotation.x = -1.4;
  h.elbR.rotation.x = -0.25;
  return { group: h.group, mat: h.mat, animate: (a) => standIdle(h, a, [-0.45, 0.05]) };
}

function pike(): Character {
  const h = human({ skin: 0xf3c39c, top: 0xf4f7ff, bottom: 0x6b5a46, shoe: 0x3c2f28, eye: '#8a5a1a' }, (w, b) => {
    if (w === 'torso') {
      b.add(lathe([[0.22, -0.45], [0.19, -0.1], [0.16, 0.12], [0.185, 0.38], [0.18, 0.46]], 1.2, 0.9, 0.35, Math.PI * 2 - 0.7, 22, 0.01), 0xf4f7ff);
      b.add(rbox(0.13, 0.42, 0.02, 0.006), 0x3f7fd0, { p: [0, 0.22, 0.142], r: [-0.05, 0, 0], flat: true });
      b.add(cone(0.035, 0.2, 4), 0xff7a1a, { p: [0, 0.3, 0.165], r: [Math.PI, 0, 0] });
      b.pair(() => cyl(0.012, 0.012, 0.12, 6), 0x34e0ff, { p: [0.12, 0.33, 0.15], glow: true });
    } else if (w === 'head') {
      const H = 0xd5dcec;
      b.add(ball(0.19), H, { p: [0, 0.24, -0.05], s: [1.05, 1.05, 1] });
      for (let i = 0; i < 9; i++) { const t = -1.9 + (i / 8) * 3.8; b.add(cone(0.075, 0.27, 5), H, { p: [Math.sin(t) * 0.2, 0.3 + Math.cos(t) * 0.14, -0.06], r: [-0.25, 0, -t * 0.8] }); }
      b.pair(() => cyl(0.068, 0.072, 0.05, 16), 0x7a4a20, { p: [0.082, 0.33, 0.165], r: [Math.PI / 2 - 0.2, 0, 0] });
      b.pair(() => cyl(0.05, 0.05, 0.02, 16), 0xffd75e, { p: [0.082, 0.336, 0.193], r: [Math.PI / 2 - 0.2, 0, 0], glow: true, flat: true });
      b.pair(() => pill(0.026, 0.09), H, { p: [0.055, 0.115, 0.185], r: [0, 0, 1.15] });
    }
  });
  h.elbL.rotation.x = -0.9;
  h.elbR.rotation.x = -1.7;
  return { group: h.group, mat: h.mat, animate(a) { standIdle(h, a, [-0.15, -0.75]); h.elbR.rotation.z = Math.sin(a.time * 5) * 0.2; } };
}

export const CITIZEN_LOOKS: HumanLook[] = [
  { skin: 0xc98a5e, top: 0xff7a2e, bottom: 0x334070, shoe: 0x222a48, eye: '#3b2416' },
  { skin: 0xf6c9a2, top: 0xf2c230, bottom: 0x3b2d5c, shoe: 0xffffff, eye: '#2466a8' },
  { skin: 0x8c5a3a, top: 0x33b1c9, bottom: 0x4a3b34, shoe: 0x151a30, eye: '#22150d' },
  { skin: 0xe8b088, top: 0xe2557a, bottom: 0x2a3350, shoe: 0xd9e3ff, eye: '#2f7d4f' },
];

function citizen(look = 0): Character {
  const l = CITIZEN_LOOKS[look % CITIZEN_LOOKS.length];
  const hairs = [0x2b1a12, 0xb5651d, 0x14101c, 0x7a2f1a];
  const h = human(l, (w, b) => {
    if (w === 'head') b.add(ball(0.2), hairs[look % 4], { p: [0, 0.245, -0.035], s: [1.02, 1.02, 1] }).add(loft([{ z: 0, w: 0.36, y0: 0.32, y1: 0.42 }, { z: 0.15, w: 0.33, y0: 0.29, y1: 0.39 }, { z: 0.2, w: 0.2, y0: 0.29, y1: 0.33 }]), hairs[look % 4]);
    if (w === 'torso') b.add(lathe([[0.158, -0.06], [0.16, -0.02]], 1.18, 0.82, 0, Math.PI * 2, 18, 0.008), 0x20263f);
  });
  return { group: h.group, mat: h.mat, animate: (a) => standIdle(h, a, [0, 0]) };
}

function gus(): Character {
  const group = new THREE.Group();
  const mat = toonMat();
  const body = bone(group, 0, 0.42, 0);
  body.add(new PartBuilder()
    .add(ball(0.32), 0x8e97ad, { s: [0.95, 0.9, 1.25] })
    .add(loft([{ z: -0.62, w: 0.26, y0: 0.05, y1: 0.09 }, { z: -0.3, w: 0.3, y0: -0.05, y1: 0.12 }]), 0x565f7a)
    .pair(() => loft([{ z: -0.42, w: 0.05, y0: -0.05, y1: 0.05 }, { z: 0, w: 0.08, y0: -0.16, y1: 0.12 }, { z: 0.2, w: 0.04, y0: -0.08, y1: 0.08 }]), 0x6b7590, { p: [0.29, 0.04, -0.02] })
    .pair(() => cyl(0.02, 0.02, 0.22, 6), 0xff7f5c, { p: [0.1, -0.32, 0.02] })
    .pair(() => rbox(0.1, 0.03, 0.16, 0.01), 0xff7f5c, { p: [0.1, -0.41, 0.05] })
    .build(mat));
  const head = bone(body, 0, 0.26, 0.28);
  head.add(new PartBuilder()
    .add(cyl(0.12, 0.2, 0.22, 14), 0x2fb8a0, { p: [0, 0, -0.03], r: [0.25, 0, 0] })
    .add(ball(0.17), 0x9aa4bb, { p: [0, 0.16, 0.03] })
    .add(cone(0.05, 0.17, 6), 0xffb020, { p: [0, 0.14, 0.25], r: [Math.PI / 2, 0, 0] })
    .pair(() => ball(0.055), 0xffffff, { p: [0.105, 0.2, 0.13] })
    .pair(() => ball(0.032), 0xd2401c, { p: [0.125, 0.2, 0.165], flat: true })
    .pair(() => rbox(0.1, 0.025, 0.05, 0.008), 0x4a5268, { p: [0.105, 0.25, 0.15], r: [0, 0.3, 0.25] })
    .build(mat));
  return {
    group, mat,
    animate(a) {
      const peck = Math.max(0, Math.sin(a.time * 0.9)) ** 12;
      body.rotation.x = peck * 0.7;
      head.position.z = 0.28 + Math.sin(a.time * 5) * 0.03;
      head.rotation.y = Math.round(Math.sin(a.time * 0.8) * 2) * 0.35;
    },
  };
}

// ================= Bosses =================
function corvus(): Character {
  const STEEL = 0x3a4466;
  const LIGHT = 0xb9c6e2;
  const RED = 0xe3263a;
  const h = human({ skin: 0xe2ab85, top: 0x232a45, bottom: 0x1a2038, shoe: 0x3a4466, eye: '#d33', stern: true, mask: true }, (w, b, s) => {
    if (w === 'torso') {
      b.add(loft([{ z: -0.13, w: 0.3, y0: 0.14, y1: 0.48 }, { z: 0.04, w: 0.44, y0: 0.1, y1: 0.5 }, { z: 0.17, w: 0.26, y0: 0.16, y1: 0.44 }]), STEEL);
      b.add(rbox(0.05, 0.24, 0.03, 0.01), RED, { p: [0, 0.3, 0.175], glow: true, flat: true });
      b.pair(() => loft([{ z: -0.12, w: 0.14, y0: -0.05, y1: 0.08 }, { z: 0, w: 0.22, y0: -0.07, y1: 0.12 }, { z: 0.13, w: 0.12, y0: -0.05, y1: 0.06 }]), LIGHT, { p: [0.25, 0.45, 0], r: [0, 0, -0.3] });
      b.add(loopTube([[0, 0.5, 0.15], [0.16, 0.52, 0], [0, 0.53, -0.13], [-0.16, 0.52, 0]], 0.055), RED);
      b.add(loopTube([[0.02, 0.56, 0.12], [0.13, 0.57, 0], [0, 0.58, -0.11], [-0.13, 0.57, 0]], 0.042), 0xb3162a);
      b.add(rbox(0.36, 0.06, 0.3, 0.02), 0x7d8bb0, { p: [0, 0.0, 0] });
    } else if (w === 'head') {
      b.add(crownPatch(0.215, -0.35, 3.7, -1.57, 1.57, 22, 20), STEEL, { p: [0, 0.2, 0] });
      b.add(loft([{ z: 0.02, w: 0.36, y0: 0.02, y1: 0.16 }, { z: 0.16, w: 0.26, y0: 0.0, y1: 0.16 }, { z: 0.3, w: 0.06, y0: 0.0, y1: 0.08 }]), LIGHT);
      b.add(crownPatch(0.224, -0.12, 0.2, -0.95, 0.95, 4, 16, 0.12), 0xff3b4e, { p: [0, 0.2, 0], glow: true, flat: true });
      b.add(loft([{ z: -0.42, w: 0.03, y0: 0.46, y1: 0.56 }, { z: -0.1, w: 0.05, y0: 0.36, y1: 0.54 }, { z: 0.16, w: 0.03, y0: 0.38, y1: 0.42 }]), RED);
      b.pair(() => cone(0.045, 0.3, 4), LIGHT, { p: [0.2, 0.34, -0.1], r: [-0.7, 0, -0.35] });
    } else if (w === 'leg') {
      b.add(lathe([[0.075, -0.84], [0.098, -0.7], [0.105, -0.46], [0.08, -0.4]]), STEEL).add(cone(0.06, 0.2, 4), LIGHT, { p: [0, -0.42, 0.1], r: [0.25, 0, 0] });
    } else {
      b.add(lathe([[0.06, -0.25], [0.085, -0.2], [0.095, -0.04], [0.07, 0]]), STEEL);
      for (let i = -1; i <= 1; i++) b.add(cone(0.02, 0.2, 4), LIGHT, { p: [i * 0.04, -0.34, 0.06], r: [Math.PI - 0.35, 0, 0] });
      b.add(rbox(0.02, 0.18, 0.02, 0.005), RED, { p: [0.09 * s, -0.12, 0], glow: true, flat: true });
    }
  });
  const root = new THREE.Group();
  h.group.scale.setScalar(1.24);
  root.add(h.group);
  const wing = (s: 1 | -1) => {
    const w = bone(h.torso, 0.12 * s, 0.4, -0.17);
    const b = new PartBuilder().add(pill(0.05, 0.5), STEEL, { p: [0.3 * s, 0.16, -0.05], r: [0, 0, -1.05 * s] });
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const len = 1.15 - t * 0.5;
      b.add(loft([{ z: -0.012, w: 0.05, y0: 0, y1: len, pow: 2 }, { z: 0.012, w: 0.12, y0: -0.05, y1: len * 0.94, pow: 1.6 }]), i % 2 ? LIGHT : 0x8391b8, { p: [(0.6 - t * 0.5) * s, 0.3 - t * 0.2, -0.05 - t * 0.02], r: [0.05, 0, -(1.75 + t * 0.95) * s] });
    }
    b.add(ball(0.07), RED, { p: [0.55 * s, 0.32, -0.03], glow: true });
    w.add(b.build(h.mat, 0.011));
    return w;
  };
  const wL = wing(1);
  const wR = wing(-1);
  return {
    group: root, mat: h.mat,
    animate(a) {
      const k = 1 - Math.exp(-a.dt * 12);
      const w = Math.sin(a.time * 8) * Math.min(1, a.move);
      h.hips.position.y = 1.0 - a.tell * 0.12 + Math.sin(a.time * 2.2) * 0.012;
      damp(h.torso, 0.14 + a.move * 0.15 - a.tell * 0.3 + a.strike * 0.5, -0.25 + a.strike * 0.9, 0, k);
      damp(h.head, -0.1, 0.22, 0, k);
      damp(h.armL, -0.7 + w * 0.3 - a.strike * 0.6, 0, 0.25 + a.tell * 0.9, k);
      damp(h.armR, 0.25 - w * 0.3 + a.tell * 0.9 - a.strike * 2.1, 0, -0.35 - a.tell * 0.5, k);
      damp(h.elbL, -1.2 + a.strike, 0, 0, k);
      damp(h.elbR, -0.9 + a.strike * 0.8, 0, 0, k);
      damp(h.legL, -0.3 - w * 0.7, 0, 0.1, k);
      damp(h.legR, 0.25 + w * 0.7, 0, -0.1, k);
      const flap = Math.sin(a.time * 3) * 0.08;
      damp(wL, 0, -0.35 + a.tell * 0.5, flap + a.tell * 0.75 - a.strike * 0.5, k);
      damp(wR, 0, 0.35 - a.tell * 0.5, -flap - a.tell * 0.75 + a.strike * 0.5, k);
    },
  };
}

function vex(): Character {
  const group = new THREE.Group();
  const mat = toonMat();
  const PLUM = 0x4b1f8f;
  const DEEP = 0x240c52;
  const GOLD = 0xffc84a;
  const PALE = 0xf7f2ff;
  const body = bone(group, 0, 1.75, 0);
  body.add(new PartBuilder()
    .add(lathe([[0.95, -1.5], [0.72, -1.05], [0.42, -0.45], [0.3, 0.0], [0.36, 0.42], [0.44, 0.72], [0.2, 0.9]], 1, 0.82), PLUM)
    .add(lathe([[0.02, -1.45], [0.94, -1.49]], 1, 0.82), DEEP, { flat: true })
    .add(lathe([[0.88, -1.42], [0.71, -1.05], [0.41, -0.45], [0.29, 0], [0.35, 0.42], [0.42, 0.7]], 1, 0.82, -0.34, 0.68, 6, 0.012), PALE, { flat: true })
    .add(lathe([[0.952, -1.5], [0.9, -1.4]], 1, 0.82, 0, Math.PI * 2, 24, 0.01), GOLD)
    .pair(() => rbox(0.05, 0.05, 0.03, 0.02), GOLD, { p: [0.08, 0.32, 0.31] })
    .pair(() => rbox(0.05, 0.05, 0.03, 0.02), GOLD, { p: [0.08, 0.12, 0.27] })
    .pair(() => rbox(0.05, 0.05, 0.03, 0.02), GOLD, { p: [0.09, -0.12, 0.28] })
    .add(rbox(0.12, 0.12, 0.05, 0.03), 0xff3fb4, { p: [0, 0.55, 0.36], r: [0, 0, Math.PI / 4], glow: true })
    // Flared shoulders and a tall conductor's collar
    .pair(() => loft([{ z: -0.18, w: 0.2, y0: -0.05, y1: 0.08 }, { z: 0, w: 0.52, y0: -0.08, y1: 0.16 }, { z: 0.18, w: 0.2, y0: -0.05, y1: 0.06 }]), PLUM, { p: [0.5, 0.72, 0], r: [0, 0, 0.22] })
    .pair(() => rbox(0.5, 0.035, 0.32, 0.015), GOLD, { p: [0.52, 0.81, 0], r: [0, 0, 0.22] })
    .add(lathe([[0.2, 0.78], [0.3, 1.0], [0.42, 1.32]], 1.05, 1, 0.75, Math.PI * 2 - 1.5, 20), DEEP)
    .add(lathe([[0.19, 0.78], [0.285, 1.0], [0.4, 1.31]].map(([r, y]) => [r, y] as [number, number]).reverse() as Array<[number, number]>, 1.05, 1, 0.75, Math.PI * 2 - 1.5, 20), 0xff66c8, { flat: true })
    .build(mat, 0.02));
  const head = bone(body, 0, 1.05, 0.02);
  head.add(new PartBuilder()
    .add(ball(0.24), DEEP, { p: [0, 0.2, -0.05] })
    .add(loft([{ z: 0, w: 0.42, y0: -0.12, y1: 0.46, pow: 2.2 }, { z: 0.14, w: 0.36, y0: -0.12, y1: 0.42, pow: 2.2 }, { z: 0.24, w: 0.16, y0: -0.06, y1: 0.28, pow: 2 }]), PALE)
    .pair(() => rbox(0.13, 0.028, 0.03, 0.01), 0xff3fb4, { p: [0.095, 0.17, 0.215], r: [0, 0.45, 0.28], glow: true, flat: true })
    .pair(() => rbox(0.012, 0.16, 0.02, 0.004), 0xff3fb4, { p: [0.1, 0.06, 0.205], r: [-0.1, 0.4, 0], flat: true })
    .add(rbox(0.1, 0.014, 0.02, 0.004), 0x2a0a3a, { p: [0, 0.0, 0.225], flat: true })
    .pair(() => loft([{ z: -0.02, w: 0.05, y0: 0, y1: 0.55, pow: 2 }, { z: 0.02, w: 0.07, y0: 0, y1: 0.5, pow: 2 }]), GOLD, { p: [0.13, 0.4, 0], r: [-0.12, 0, -0.25] })
    .add(loft([{ z: -0.02, w: 0.06, y0: 0, y1: 0.75, pow: 2 }, { z: 0.02, w: 0.09, y0: 0, y1: 0.7, pow: 2 }]), GOLD, { p: [0, 0.42, 0], r: [-0.12, 0, 0] })
    .add(ring(0.21, 0.028), GOLD, { p: [0, 0.42, 0.0], r: [Math.PI / 2 - 0.1, 0, 0] })
    .build(mat, 0.016));
  const arm = (s: 1 | -1) => {
    const u = bone(body, 0.6 * s, 0.68, 0);
    u.add(new PartBuilder().add(pill(0.1, 0.42), PLUM, { p: [0, -0.28, 0] }).build(mat, 0.016));
    const e = bone(u, 0, -0.55, 0);
    const b = new PartBuilder()
      .add(lathe([[0.27, -0.55], [0.17, -0.25], [0.1, 0.05]]), PLUM)
      .add(lathe([[0.275, -0.56], [0.262, -0.5]], 1, 1, 0, Math.PI * 2, 20, 0.008), GOLD)
      .add(rbox(0.13, 0.17, 0.1, 0.04), PALE, { p: [0, -0.62, 0.02] });
    if (s === -1) b.add(cyl(0.014, 0.024, 1.15, 8), PALE, { p: [0, -0.66, 0.55], r: [Math.PI / 2, 0, 0] }).add(ball(0.06), 0xff66e0, { p: [0, -0.66, 1.14], glow: true });
    else for (let i = 0; i < 4; i++) b.add(cone(0.022, 0.22, 5), PALE, { p: [(i - 1.5) * 0.036, -0.78, 0.04], r: [Math.PI - 0.15, 0, 0] });
    e.add(b.build(mat, 0.015));
    return [u, e] as const;
  };
  const [aL, eL] = arm(1);
  const [aR, eR] = arm(-1);
  // Five orbiting tuning forks: his "orchestra"
  const orbit = bone(body, 0, 0.5, -0.1);
  const ob = new PartBuilder();
  for (let i = 0; i < 5; i++) {
    const t = (i / 5) * Math.PI * 2;
    const x = Math.cos(t) * 1.75;
    const y = Math.sin(t) * 1.75;
    ob.add(cyl(0.025, 0.025, 0.4, 6), GOLD, { p: [x, y - 0.25, 0] }).add(rbox(0.2, 0.05, 0.05, 0.015), GOLD, { p: [x, y - 0.03, 0] });
    ob.add(cyl(0.022, 0.022, 0.42, 6), GOLD, { p: [x + 0.08, y + 0.18, 0] }).add(cyl(0.022, 0.022, 0.42, 6), GOLD, { p: [x - 0.08, y + 0.18, 0] });
    ob.add(ball(0.05), 0xff66e0, { p: [x, y + 0.2, 0], glow: true });
  }
  orbit.add(ob.build(mat, 0.012));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.018, 6, 64), new THREE.MeshBasicMaterial({ color: 0xff8be8, transparent: true, opacity: 0.8 }));
  orbit.add(halo);
  return {
    group, mat,
    animate(a) {
      const k = 1 - Math.exp(-a.dt * 10);
      const beat = Math.sin(a.time * 3.2);
      body.position.y = 1.75 + Math.sin(a.time * 1.8) * 0.06;
      damp(body, 0.05 + a.move * 0.18 - a.tell * 0.2 + a.strike * 0.35, Math.sin(a.time * 0.8) * 0.1, beat * 0.03, k);
      damp(head, 0.02, Math.sin(a.time * 0.9) * 0.15, beat * 0.05, k);
      damp(aR, -0.75 + beat * 0.25 - a.tell * 1.9 + a.strike * 0.6, 0, -0.45 - a.tell * 0.4, k);
      damp(eR, -0.65 + beat * 0.3 + a.tell * 0.3, 0, 0, k);
      damp(aL, -0.45 - beat * 0.2 - a.tell * 1.4 + a.strike * 0.4, 0, 0.55 + a.tell * 0.5, k);
      damp(eL, -1.0 + a.tell * 0.6, 0, 0, k);
      orbit.rotation.z += a.dt * (0.5 + a.tell * 6);
      orbit.scale.setScalar(1 - a.tell * 0.25 + a.strike * 0.2);
    },
  };
}

/** EXE-shaped character (NULL, clones). The rig lives in world space so its cape can simulate properly. */
export class ExeDouble implements Character {
  public readonly group = new THREE.Group();
  public readonly mat: THREE.MeshToonMaterial;
  public pose: Partial<ExeAnim> = {};
  private inner = new THREE.Group();
  private rig: ExeRig;
  private last = new THREE.Vector3();

  constructor(look: ExeLook = HERO_LOOK) {
    this.rig = new ExeRig(look);
    this.mat = this.rig.bodyMat;
    this.inner.matrixAutoUpdate = false;
    this.inner.add(this.rig.group, this.rig.cape.object);
    this.group.add(this.inner);
  }
  animate(a: CharAnim) {
    const g = this.group;
    g.updateMatrix();
    this.inner.matrix.copy(g.matrix).invert();
    const pos = g.position.clone();
    const speed = Math.min(20, Math.hypot(pos.x - this.last.x, pos.z - this.last.z) / Math.max(a.dt, 1e-3));
    this.last.copy(pos);
    this.rig.update(idleAnim({
      dt: a.dt, time: a.time, pos, yaw: g.rotation.y, floorY: pos.y, speed, expression: 'fierce', empowered: false,
      charge: this.pose.blast ? 0 : a.tell, ...this.pose,
    }));
  }
}

function drummer(): Character {
  const c = brute();
  const root = new THREE.Group();
  c.group.scale.setScalar(1.55);
  root.add(c.group);
  const kit = new PartBuilder();
  for (const s of [1, -1]) kit.add(cyl(0.62, 0.62, 0.55, 20), 0xffc84a, { p: [0.75 * s, 2.5, -0.95], r: [1.1, 0, 0.25 * s] }).add(cyl(0.56, 0.56, 0.57, 20), 0xfff3e0, { p: [0.75 * s, 2.5, -0.95], r: [1.1, 0, 0.25 * s], flat: true });
  c.group.add(kit.build(c.mat, 0.02));
  return { group: root, mat: c.mat, animate: (a) => c.animate(a) };
}

export function makeCharacter(kind: CharacterKind, variant = 0): Character {
  switch (kind) {
    case 'skirmisher': return skirmisher();
    case 'sentinel': return sentinel();
    case 'warden': return warden();
    case 'wisp': return wisp();
    case 'brute': return brute();
    case 'corvus_boss': return corvus();
    case 'null_boss': return new ExeDouble(NULL_LOOK);
    case 'drum_boss': return drummer();
    case 'echo': return sentinel();
    case 'vex_boss': return vex();
    case 'kira': return kira();
    case 'pike': return pike();
    case 'gus': return gus();
    default: return citizen(variant);
  }
}
