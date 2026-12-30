import * as THREE from 'three';
import { softDot } from './FX3D';
import { Sector, SectorBaker } from './Sectors';
import { box, cone, cyl, PartBuilder, toonMat } from './ToonKit';

interface Box { minX: number; maxX: number; minZ: number; maxZ: number; topY: number; bottomY?: number }
type Quality = 'low' | 'medium' | 'high';

/** Every prop faces +z (toward the road once placed). hw/hd are its footprint; top > 0 makes it solid; glow is its light on the ground at night. */
interface PropDef { make: () => PartBuilder; hw: number; hd: number; top: number; weight: number; glow?: [color: number, size: number]; tints?: number[] }

const SLATE = 0x33406a;
const PALE = 0xe4eaf7;

const PROPS: Record<string, PropDef> = {
  vending: {
    hw: 0.6, hd: 0.45, top: 1.95, weight: 9, glow: [0x9fe8ff, 4.4], tints: [0xff6a5a, 0x5aa9ff, 0x59d49a, 0xffc94a],
    make: () => {
      const b = new PartBuilder().add(box(1.15, 1.95, 0.8), 0xffffff, { p: [0, 0.98, 0] }).add(box(1.0, 0.16, 0.06), SLATE, { p: [0, 0.28, 0.41], flat: true })
        .add(box(0.74, 1.12, 0.03), 0xd8f6ff, { p: [-0.12, 1.22, 0.405], glow: true, flat: true }).add(box(0.16, 0.5, 0.03), SLATE, { p: [0.42, 1.2, 0.41], flat: true }).add(box(0.1, 0.06, 0.02), 0x6dffb0, { p: [0.42, 1.36, 0.43], glow: true, flat: true });
      const cans = [0xff5a6a, 0xffb52e, 0x3aa8ff, 0x7a5cff, 0x2fc98a];
      b.add(box(0.94, 1.6, 0.03), 0xc9d0e2, { p: [0, 1.02, -0.405], flat: true });
      for (let r = 0; r < 6; r++) b.add(box(0.7, 0.05, 0.02), SLATE, { p: [0, 0.5 + r * 0.12, -0.425], flat: true });
      for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) b.add(box(0.09, 0.2, 0.02), cans[(r * 2 + c) % 5], { p: [-0.4 + c * 0.14, 0.9 + r * 0.33, 0.425], glow: true, flat: true });
      return b;
    },
  },
  planter: {
    hw: 1.05, hd: 0.4, top: 0.62, weight: 13,
    make: () => {
      const b = new PartBuilder().add(box(2.05, 0.58, 0.76), 0xc9b3a2, { p: [0, 0.29, 0] }).add(box(1.86, 0.06, 0.58), 0x4b352a, { p: [0, 0.57, 0], flat: true });
      [[-0.62, 0.36], [0.02, 0.44], [0.64, 0.34]].forEach(([x, r], i) => b.add(new THREE.IcosahedronGeometry(r, 1), [0x3fae67, 0x57c47c, 0x349a5c][i], { p: [x, 0.76, 0], s: [1, 0.86, 0.9] }));
      const petals = [0xff7fb0, 0xffd34d, 0xffffff, 0xff8a5c];
      for (let i = 0; i < 9; i++) b.add(new THREE.OctahedronGeometry(0.07), petals[i % 4], { p: [-0.8 + i * 0.2, 1.0 + Math.sin(i * 2.4) * 0.09, 0.24 + Math.cos(i * 1.7) * 0.08], flat: true });
      return b;
    },
  },
  bench: {
    hw: 0.95, hd: 0.36, top: 0, weight: 10,
    make: () => new PartBuilder().add(box(1.9, 0.09, 0.56), 0xd08a4c, { p: [0, 0.48, 0] }).add(box(1.9, 0.42, 0.08), 0xc07a40, { p: [0, 0.82, -0.26], r: [-0.16, 0, 0] }).pair(() => box(0.09, 0.48, 0.5), SLATE, { p: [0.8, 0.24, 0], flat: true }),
  },
  bin: {
    hw: 0.32, hd: 0.32, top: 0, weight: 10,
    make: () => new PartBuilder().add(cyl(0.29, 0.25, 0.86, 10), 0x2f9c8c, { p: [0, 0.43, 0] }).add(cyl(0.32, 0.32, 0.1, 10), SLATE, { p: [0, 0.9, 0] }).add(box(0.26, 0.1, 0.04), 0x10162c, { p: [0, 0.76, 0.27], flat: true }),
  },
  hydrant: {
    hw: 0.22, hd: 0.22, top: 0, weight: 7,
    make: () => new PartBuilder().add(cyl(0.13, 0.16, 0.56, 9), 0xff5b3a, { p: [0, 0.3, 0] }).add(cyl(0.03, 0.17, 0.16, 9), 0xffc23a, { p: [0, 0.66, 0] }).add(cyl(0.07, 0.07, 0.46, 7), 0xffc23a, { p: [0, 0.42, 0], r: [0, 0, Math.PI / 2] }).add(cyl(0.2, 0.2, 0.06, 9), 0xd8432a, { p: [0, 0.05, 0], flat: true }),
  },
  kiosk: {
    hw: 0.42, hd: 0.2, top: 2.2, weight: 6, glow: [0x58dcff, 5.2],
    make: () => {
      const b = new PartBuilder().add(box(0.8, 2.2, 0.26), SLATE, { p: [0, 1.1, 0] }).add(box(0.62, 1.2, 0.02), 0x0f4f8a, { p: [0, 1.4, 0.135], glow: true, flat: true }).add(box(0.84, 0.07, 0.3), 0x5be4ff, { p: [0, 2.2, 0], glow: true });
      for (let i = 0; i < 4; i++) b.add(box(0.5, 0.025, 0.02), 0x6fe9ff, { p: [0, 1.0 + i * 0.26, 0.15], glow: true, flat: true }).add(box(0.025, 0.96, 0.02), 0x6fe9ff, { p: [-0.21 + i * 0.14, 1.39, 0.15], glow: true, flat: true });
      return b.add(box(0.1, 0.1, 0.02), 0xffc94a, { p: [0.07, 1.53, 0.16], glow: true, flat: true });
    },
  },
  locker: {
    hw: 0.86, hd: 0.34, top: 1.8, weight: 5, tints: [0xffc94a, 0x8fb7ff, 0x7fdcb4],
    make: () => {
      const b = new PartBuilder().add(box(1.7, 1.8, 0.62), 0xffffff, { p: [0, 0.9, 0] });
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) if (c !== 2 || r !== 2) b.add(box(0.36, 0.38, 0.02), 0xdfe4f2, { p: [-0.6 + c * 0.4, 0.26 + r * 0.43, 0.315], flat: true }).add(box(0.03, 0.09, 0.02), SLATE, { p: [-0.48 + c * 0.4, 0.26 + r * 0.43, 0.33], flat: true });
      return b.add(box(0.32, 0.3, 0.02), 0x5be4ff, { p: [0.2, 1.12, 0.32], glow: true, flat: true });
    },
  },
  crates: {
    hw: 0.75, hd: 0.45, top: 1.15, weight: 7,
    make: () => new PartBuilder().add(box(0.78, 0.62, 0.7), 0xd3a26a, { p: [-0.34, 0.31, 0] }).add(box(0.62, 0.5, 0.6), 0xc18f58, { p: [0.42, 0.25, 0.04], r: [0, 0.2, 0] }).add(box(0.56, 0.48, 0.52), 0xe0b27c, { p: [-0.26, 0.87, -0.02], r: [0, -0.24, 0] })
      .add(box(0.8, 0.09, 0.02), 0xf4e3c2, { p: [-0.34, 0.33, 0.355], flat: true }).add(box(0.14, 0.14, 0.02), 0xe2475a, { p: [-0.5, 0.5, 0.36], flat: true }),
  },
  cafe: {
    hw: 1.15, hd: 0.95, top: 0, weight: 8, glow: [0xffc27a, 5], tints: [0xff7a5c, 0x4fa4f2, 0xffc94a, 0x57c79a],
    make: () => {
      const b = new PartBuilder().add(cyl(0.52, 0.52, 0.06, 14), PALE, { p: [0, 0.76, 0] }).add(cyl(0.05, 0.05, 2.4, 6), SLATE, { p: [0, 1.2, 0], flat: true }).add(cone(1.25, 0.55, 8), 0xffffff, { p: [0, 2.45, 0] }).add(cyl(0.28, 0.32, 0.05, 10), SLATE, { p: [0, 0.03, 0], flat: true });
      return b.pair(() => cyl(0.24, 0.24, 0.07, 10), 0xd08a4c, { p: [0.86, 0.48, 0.1] }).pair(() => cyl(0.04, 0.06, 0.46, 6), SLATE, { p: [0.86, 0.23, 0.1], flat: true }).add(cyl(0.07, 0.05, 0.1, 8), 0xffffff, { p: [0.18, 0.84, 0.12], flat: true });
    },
  },
  shelter: {
    hw: 1.85, hd: 0.75, top: 2.6, weight: 5, glow: [0xfff0c8, 8],
    make: () => new PartBuilder().add(box(3.7, 0.14, 1.6), 0x3f6fd0, { p: [0, 2.55, 0] }).add(box(3.5, 0.05, 1.3), 0xfff3d0, { p: [0, 2.46, 0], glow: true, flat: true }).pair(() => box(0.09, 2.5, 0.09), SLATE, { p: [1.72, 1.25, 0.62] }).pair(() => box(0.09, 2.5, 0.09), SLATE, { p: [1.72, 1.25, -0.66] })
      .add(box(3.3, 1.7, 0.05), 0xa8d4ec, { p: [0, 1.35, -0.68] }).add(box(2.5, 0.08, 0.42), 0xd08a4c, { p: [0.3, 0.5, -0.36] }).add(box(0.07, 0.48, 0.36), SLATE, { p: [-0.7, 0.25, -0.36], flat: true }).add(box(0.07, 0.48, 0.36), SLATE, { p: [1.3, 0.25, -0.36], flat: true })
      .add(box(0.1, 1.7, 1.05), SLATE, { p: [-1.72, 1.3, -0.02] }).add(box(0.02, 1.5, 0.88), 0xff8fd2, { p: [-1.66, 1.3, -0.02], glow: true, flat: true }).add(box(0.02, 0.3, 0.6), 0xffffff, { p: [-1.645, 1.62, -0.02], glow: true, flat: true }).add(box(1.4, 0.24, 0.04), 0x0f1c3c, { p: [0, 2.3, 0.7], flat: true }).add(box(1.1, 0.1, 0.02), 0xffc94a, { p: [0, 2.3, 0.73], glow: true, flat: true }),
  },
};

function makeSignal(): PartBuilder {
  const b = new PartBuilder().add(cyl(0.08, 0.11, 4.7, 7), 0x4a5a8a, { p: [0, 2.35, 0] }).add(cyl(0.2, 0.24, 0.36, 8), SLATE, { p: [0, 0.18, 0] }).add(box(0.09, 0.09, 2.5), 0x4a5a8a, { p: [0, 4.5, 1.2] }).add(box(0.36, 1.12, 0.36), 0x18203c, { p: [0, 4.05, 2.35] }).add(box(0.3, 0.42, 0.24), 0x18203c, { p: [0, 2.6, 0.2] }).add(box(0.18, 0.24, 0.02), 0x6dffb0, { p: [0, 2.6, 0.33], glow: true, flat: true });
  [[4.4, 0xff4a4a], [4.05, 0xffb52e], [3.7, 0x3fe08a]].forEach(([y, c]) => b.pair(() => new THREE.CircleGeometry(0.115, 9), c, { p: [0.187, y, 2.35], r: [0, Math.PI / 2, 0], glow: true, flat: true }));
  return b;
}
function makeLampPost(): PartBuilder {
  return new PartBuilder().add(cyl(0.2, 0.26, 0.5, 8), SLATE, { p: [0, 0.25, 0] }).add(cyl(0.07, 0.11, 5.0, 7), 0x5d6c98, { p: [0, 2.9, 0] }).add(cyl(0.14, 0.14, 0.1, 8), 0xffc94a, { p: [0, 1.5, 0], flat: true })
    .add(box(1.0, 0.09, 0.09), 0x5d6c98, { p: [-0.42, 5.36, 0], r: [0, 0, -0.12] }).add(cone(0.44, 0.3, 8), SLATE, { p: [-0.86, 5.5, 0] });
}

export interface StreetLights { sectors: Sector[]; setNight(night: number, wet: number): void }

/** Dresses the sidewalks with street furniture and lights the city after dark. Solid props are added to `colliders`. */
export function addStreetProps(scene: THREE.Object3D, colliders: Box[], o: {
  roads: number[]; lamps: Array<[number, number]>; lampMat: THREE.Material; shopfronts: Array<{ x: number; z: number; ry: number; w: number }>;
  /** Other places that should glow on the ground at night. */
  extraLights: Array<[number, number]>;
  blocked: (r: { minX: number; maxX: number; minZ: number; maxZ: number }) => boolean; keepClear: Array<[number, number]>; quality: Quality;
}): StreetLights {
  let seed = 90210;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const up = new THREE.Vector3(0, 1, 0);
  const xf = (x: number, z: number, ry: number, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(up, ry), new THREE.Vector3(s, s, s));
  const walls = colliders.filter((c) => (c.bottomY ?? 0) < 2 && c.topY > 0.5);
  const spots: Record<string, Array<{ m: THREE.Matrix4; tint: number }>> = {};
  const pools: Array<{ x: number; z: number; w: number; d: number; ry: number; c: number }> = [];
  const placed: Box[] = [];
  const names = Object.keys(PROPS);
  const total = names.reduce((a, n) => a + PROPS[n].weight, 0);
  const density = o.quality === 'low' ? 0.16 : o.quality === 'medium' ? 0.26 : 0.34;

  const tryPlace = (x: number, z: number, ry: number) => {
    let k = rnd() * total;
    const name = names.find((n) => (k -= PROPS[n].weight) <= 0) ?? 'bin';
    const p = PROPS[name];
    const turned = Math.abs(Math.sin(ry)) > 0.5;
    const [hx, hz] = turned ? [p.hd, p.hw] : [p.hw, p.hd];
    // Keep a walkable gap to walls and other props, and leave landmarks and pickups alone
    const r = { minX: x - hx - 0.45, maxX: x + hx + 0.45, minZ: z - hz - 0.45, maxZ: z + hz + 0.45 };
    const hits = (c: Box) => r.maxX > c.minX && r.minX < c.maxX && r.maxZ > c.minZ && r.minZ < c.maxZ;
    if (o.blocked(r) || walls.some(hits) || placed.some(hits) || o.keepClear.some(([kx, kz]) => Math.hypot(kx - x, kz - z) < 5)) return;
    const solid: Box = { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, topY: p.top };
    placed.push(solid);
    if (p.top > 0) colliders.push(solid);
    (spots[name] ??= []).push({ m: xf(x, z, ry), tint: p.tints ? p.tints[Math.floor(rnd() * p.tints.length)] : 0xffffff });
    if (p.glow) pools.push({ x: x + Math.sin(ry) * 1.1, z: z + Math.cos(ry) * 1.1, w: p.glow[1], d: p.glow[1], ry: 0, c: p.glow[0] });
  };

  // Street-furniture strip: 5 m from each road centreline, between the setts and the shopfronts
  const L = o.roads.length;
  for (let a = 0; a < L; a++) for (let b = 0; b < L - 1; b++) for (const side of [1, -1]) for (const t of [8.2, 11.8, 15.4, 19, 22.6, 26.2]) {
    if (rnd() < density) tryPlace(o.roads[a] + side * 5.05, o.roads[b] + t, side > 0 ? -Math.PI / 2 : Math.PI / 2);
    if (rnd() < density) tryPlace(o.roads[b] + t, o.roads[a] + side * 5.05, side > 0 ? Math.PI : 0);
  }

  const mat = toonMat();
  const big = new SectorBaker();
  const thin = new SectorBaker();
  const c0 = new THREE.Color();
  const put = (baker: SectorBaker, proto: THREE.Group, list: Array<{ m: THREE.Matrix4; tint: number }>) => list.forEach((it) => baker.add(proto, it.m, it.tint === 0xffffff ? undefined : c0.setHex(it.tint)));
  for (const [name, list] of Object.entries(spots)) put(big, PROPS[name].make().build(mat, 0.022), list);

  // Signals at the crossings that have no street lamp, two per crossing on opposite corners
  const signals: Array<{ m: THREE.Matrix4; tint: number }> = [];
  o.roads.forEach((rx, a) => o.roads.forEach((rz, b) => {
    if ((a + b) % 2 === 0) return;
    for (const s of [1, -1]) {
      const x = rx + 3.75 * s;
      const z = rz + 3.75 * s;
      if (o.blocked({ minX: x - 1, maxX: x + 1, minZ: z - 1, maxZ: z + 1 })) continue;
      signals.push({ m: xf(x, z, s > 0 ? Math.PI : 0), tint: 0xffffff });
    }
  }));
  put(thin, makeSignal().build(mat, 0.02), signals);

  // Lamps
  const lampX = o.lamps.map(([x, z]) => ({ m: xf(x, z, 0), tint: 0xffffff }));
  put(thin, makeLampPost().build(mat, 0.022), lampX);
  const sectors = [...big.build(scene, 105, o.quality !== 'low'), ...thin.build(scene, 150, false)];
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.27, 10, 8), o.lampMat, o.lamps.length);
  o.lamps.forEach(([x, z], i) => bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x - 0.86, 5.3, z)));
  scene.add(bulbs);

  // ---------------- After dark ----------------
  const glowPos = new Float32Array(o.lamps.flatMap(([x, z]) => [x - 0.86, 5.25, z]));
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.BufferAttribute(glowPos, 3));
  const glowMat = new THREE.PointsMaterial({ size: 4.6, map: softDot(), color: 0xffc887, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const glows = new THREE.Points(gg, glowMat);
  glows.frustumCulled = false;
  scene.add(glows);

  for (const [x, z] of o.lamps) pools.push({ x: x - 0.86, z, w: 13, d: 13, ry: 0, c: 0xffb867 });
  for (const [x, z] of o.extraLights) pools.push({ x, z, w: 7.5, d: 7.5, ry: 0, c: 0xffa24a });
  if (o.quality !== 'low') for (const s of o.shopfronts) pools.push({ x: s.x + Math.sin(s.ry) * 1.3, z: s.z + Math.cos(s.ry) * 1.3, w: s.w * 1.15, d: 4.6, ry: s.ry, c: 0xffa95c });
  const poolMat = new THREE.MeshBasicMaterial({ map: softDot(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const poolMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat, pools.length);
  const c = new THREE.Color();
  pools.forEach((p, i) => {
    poolMesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(p.x, 0.07, p.z), new THREE.Quaternion().setFromAxisAngle(up, p.ry), new THREE.Vector3(p.w, 1, p.d)));
    poolMesh.setColorAt(i, c.setHex(p.c));
  });
  poolMesh.renderOrder = 1;
  scene.add(poolMesh);

  return {
    sectors,
    setNight(night, wet) {
      const k = THREE.MathUtils.smoothstep(night, 0.3, 0.85);
      glowMat.opacity = k * 0.62;
      poolMat.opacity = k * (0.3 + 0.16 * wet);
      glows.visible = poolMesh.visible = k > 0.02;
    },
  };
}
