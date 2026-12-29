import * as THREE from 'three';
import { CITIZEN_LOOKS } from './Characters';
import { ball, blob, box as cube, cyl, INK, lathe, loft, PartBuilder, toonGradient, toonMat } from './ToonKit';

export interface BuildingXf { x: number; z: number; w: number; d: number; h: number; color: THREE.Color }
export interface Box2 { minX: number; maxX: number; minZ: number; maxZ: number; topY: number; bottomY?: number }
type Quality = 'low' | 'medium' | 'high';

export interface CityUniforms { uNight: { value: number }; uTime: { value: number } }

/** World-space facade: window grid, lit rooms at night, shopfronts with striped awnings at street level. */
function facadeMaterial(u: CityUniforms): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = u.uNight;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBP; varying vec3 vBN; varying float vBH;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBP = (instanceMatrix * vec4(position, 1.0)).xyz; vBN = normal; vBH = instanceMatrix[1][1];`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vBP; varying vec3 vBN; varying float vBH; uniform float uNight;
        float bh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (abs(vBN.y) < 0.5) {
          float along = abs(vBN.x) > 0.5 ? vBP.z : vBP.x;
          float dist = length(vViewPosition);
          float detail = smoothstep(210.0, 90.0, dist);
          vec2 cell = vec2(along / 1.9, (vBP.y - 0.9) / 2.7);
          vec2 id = floor(cell); vec2 f = fract(cell);
          float seed = floor(vBH * 13.0) + dot(vBN.xz, vec2(3.0, 7.0));
          float r = bh(id + seed);
          float street = step(vBP.y, 3.6);
          float inX = step(0.14, f.x) * step(f.x, 0.86);
          float win = inX * step(0.24, f.y) * step(f.y, 0.84) * (1.0 - street) * step(vBP.y, vBH - 1.2);
          float frame = step(0.10, f.x) * step(f.x, 0.90) * step(0.19, f.y) * step(f.y, 0.89) * (1.0 - street) * step(vBP.y, vBH - 1.0);
          vec3 glass = mix(vec3(0.10, 0.20, 0.42), vec3(0.42, 0.68, 0.92), smoothstep(0.2, 1.0, f.y + (f.x - 0.5) * 0.5));
          glass = mix(glass, vec3(0.78, 0.92, 1.0), step(0.62, f.x + f.y * 0.55) * step(f.x + f.y * 0.55, 0.74) * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.62, (frame - win) * detail);
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * mix(0.35, 1.0, detail));
          diffuseColor.rgb *= 1.0 - 0.13 * step(0.96, f.y) * (1.0 - street) * detail;
          float lit = step(1.0 - (0.16 + 0.42 * uNight), r);
          vec3 lamp = mix(vec3(1.0, 0.70, 0.32), vec3(0.50, 0.86, 1.0), step(0.72, bh(id * 1.7 + seed)));
          totalEmissiveRadiance += lamp * lit * win * (0.12 + 0.85 * uNight);
          // Shopfronts
          float shop = floor(along / 5.7);
          float sr = bh(vec2(shop, seed));
          float sx = fract(along / 5.7);
          float glassS = street * step(0.07, sx) * step(sx, 0.93) * step(0.45, vBP.y) * step(vBP.y, 2.55);
          vec3 shopCol = 0.55 + 0.45 * cos(6.2831 * (sr + vec3(0.0, 0.33, 0.67)));
          float awn = street * step(2.55, vBP.y) * step(vBP.y, 3.3) * step(0.03, sx) * step(sx, 0.97);
          float stripe = step(0.5, fract(along * 0.9));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(shopCol, vec3(0.96), stripe), awn);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.26, 0.42), glassS);
          totalEmissiveRadiance += glassS * mix(vec3(1.0, 0.78, 0.45), shopCol, 0.35) * (0.14 + 0.62 * uNight) * step(0.2, sr);
        }`);
  };
  return m;
}

const SIGNS: Array<{ title: string; sub: string; bg: string; fg: string; accent: string }> = [
  { title: 'HARBORLIGHT', sub: 'NOODLES 24H', bg: '#e2384d', fg: '#fff4d6', accent: '#ffc21a' },
  { title: 'AETHER+', sub: 'POWER YOUR HOME', bg: '#0b57c9', fg: '#ffffff', accent: '#8fe8cb' },
  { title: 'KIKO!', sub: 'STAR SODA', bg: '#ffb81c', fg: '#3a1466', accent: '#ff4fa3' },
  { title: 'SKYLINE', sub: 'MAG-RAIL', bg: '#14264f', fg: '#7fe9ff', accent: '#ffffff' },
  { title: 'CAPE?', sub: 'WHO IS THE BLUE PHANTOM', bg: '#2a1a66', fg: '#ffffff', accent: '#2f9bff' },
  { title: 'GUS SAYS', sub: 'FEED THE BIRDS', bg: '#1fa58c', fg: '#ffffff', accent: '#ffe08a' },
];

function signTexture(s: (typeof SIGNS)[number]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = s.bg;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = s.accent;
  g.beginPath(); g.moveTo(0, 256); g.lineTo(0, 196); g.lineTo(512, 150); g.lineTo(512, 256); g.fill();
  g.globalAlpha = 0.25;
  for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(40 + i * 76, 34, 14, 0, Math.PI * 2); g.fill(); }
  g.globalAlpha = 1;
  g.textAlign = 'center';
  g.fillStyle = s.fg;
  let size = 96;
  do { g.font = `900 ${size}px Inter, system-ui, sans-serif`; size -= 4; } while (g.measureText(s.title).width > 460);
  g.fillText(s.title, 256, 128);
  g.fillStyle = s.bg;
  g.font = '800 34px Inter, system-ui, sans-serif';
  g.fillText(s.sub, 256, 224, 470);
  g.strokeStyle = '#0a1030';
  g.lineWidth = 14;
  g.strokeRect(0, 0, 512, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function addBuildings(scene: THREE.Object3D, xf: BuildingXf[], colliders: Box2[], quality: Quality): CityUniforms {
  const u: CityUniforms = { uNight: { value: 0.3 }, uTime: { value: 0 } };
  const box = new THREE.BoxGeometry(1, 1, 1);
  const walls = new THREE.InstancedMesh(box, facadeMaterial(u), xf.length);
  const hull = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }), xf.length);
  const caps = new THREE.InstancedMesh(box, new THREE.MeshToonMaterial({ gradientMap: toonGradient() }), xf.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const c = new THREE.Color();
  xf.forEach((b, i) => {
    walls.setMatrixAt(i, m4.compose(v.set(b.x, b.h / 2, b.z), q, s.set(b.w, b.h, b.d)));
    walls.setColorAt(i, b.color);
    hull.setMatrixAt(i, m4.compose(v.set(b.x, b.h / 2 + 0.05, b.z), q, s.set(b.w + 0.34, b.h + 0.34, b.d + 0.34)));
    caps.setMatrixAt(i, m4.compose(v.set(b.x, b.h - 0.25, b.z), q, s.set(b.w + 0.7, 0.5, b.d + 0.7)));
    caps.setColorAt(i, c.copy(b.color).lerp(new THREE.Color(0xffffff), 0.35));
  });
  walls.castShadow = quality !== 'low';
  walls.receiveShadow = true;
  scene.add(walls, hull, caps);

  // Neon edge strips on the taller towers
  const tall = xf.filter((b, i) => b.h > 24 && i % 2 === 0);
  const neon = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), tall.length * 2);
  const neonCols = [0x35e0ff, 0xff5fc4, 0xffc94d, 0x8f7bff, 0x5cffb8];
  tall.forEach((b, i) => {
    [1, -1].forEach((k, j) => {
      neon.setMatrixAt(i * 2 + j, m4.compose(v.set(b.x + (b.w / 2) * k, b.h * 0.56, b.z + (b.d / 2) * k), q, s.set(0.32, b.h * 0.82, 0.32)));
      neon.setColorAt(i * 2 + j, c.setHex(neonCols[i % neonCols.length]));
    });
  });
  scene.add(neon);

  // Billboards facing the streets
  const byDesign: THREE.Matrix4[][] = SIGNS.map(() => []);
  xf.forEach((b, i) => {
    if (i % 3 !== 0 || b.h < 15) return;
    const side = i % 4;
    const face = side < 2 ? b.w : b.d;
    const W = Math.min(9, face * 0.62);
    const y = Math.min(b.h - W * 0.35, 8.5 + (i % 5) * 1.9);
    const o = new THREE.Object3D();
    if (side === 0) o.position.set(b.x, y, b.z + b.d / 2 + 0.3);
    else if (side === 1) { o.position.set(b.x, y, b.z - b.d / 2 - 0.3); o.rotation.y = Math.PI; }
    else if (side === 2) { o.position.set(b.x + b.w / 2 + 0.3, y, b.z); o.rotation.y = Math.PI / 2; }
    else { o.position.set(b.x - b.w / 2 - 0.3, y, b.z); o.rotation.y = -Math.PI / 2; }
    o.scale.set(W, W / 2, 1);
    o.updateMatrix();
    byDesign[(i / 3) % SIGNS.length | 0].push(o.matrix.clone());
  });
  const plane = new THREE.PlaneGeometry(1, 1);
  byDesign.forEach((list, d) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map: signTexture(SIGNS[d]) }), list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    scene.add(im);
  });

  // Rooftop clutter, kept to the corners so landing in the middle is always clean
  const tank = new PartBuilder().add(cyl(1, 1, 1.7, 14), 0xc98a4a, { p: [0, 1.75, 0] }).add(cyl(0.05, 1.12, 0.6, 14), 0x7a4a2a, { p: [0, 2.9, 0] })
    .add(cyl(1.03, 1.03, 0.12, 14), 0x5a341c, { p: [0, 1.3, 0] }).pair(() => cube(0.14, 0.95, 0.14), 0x3c4664, { p: [0.65, 0.45, 0.5] }).pair(() => cube(0.14, 0.95, 0.14), 0x3c4664, { p: [0.65, 0.45, -0.5] }).build(toonMat(), 0.05);
  const ac = new PartBuilder().add(cube(2.2, 1.2, 1.6), 0xb9c4dc, { p: [0, 0.6, 0] }).add(cyl(0.5, 0.5, 0.12, 16), 0x46516f, { p: [0, 1.22, 0] })
    .add(cube(2.0, 0.08, 0.06), 0x6f7c9c, { p: [0, 0.75, 0.81] }).add(cube(2.0, 0.08, 0.06), 0x6f7c9c, { p: [0, 0.45, 0.81] }).build(toonMat(), 0.05);
  const mast = new PartBuilder().add(cyl(0.07, 0.12, 7, 6), 0x8a96b4, { p: [0, 3.5, 0] }).add(cube(1.4, 0.08, 0.08), 0x8a96b4, { p: [0, 5.2, 0] }).add(cube(0.9, 0.08, 0.08), 0x8a96b4, { p: [0, 6, 0] })
    .add(ball(0.2), 0xff4a4a, { p: [0, 7.1, 0], glow: true }).build(toonMat(), 0.04);
  const place = (proto: THREE.Group, spots: Array<[number, number, number, number]>) => {
    proto.children.forEach((ch) => {
      const src = ch as THREE.Mesh;
      const im = new THREE.InstancedMesh(src.geometry, src.material as THREE.Material, spots.length);
      spots.forEach(([x, y, z, r], i) => im.setMatrixAt(i, m4.compose(v.set(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r, 0)), s.set(1, 1, 1))));
      im.castShadow = src.castShadow && quality === 'high';
      scene.add(im);
    });
  };
  const tanks: Array<[number, number, number, number]> = [];
  const acs: Array<[number, number, number, number]> = [];
  const masts: Array<[number, number, number, number]> = [];
  xf.forEach((b, i) => {
    const cx = b.w / 2 - 2;
    const cz = b.d / 2 - 2;
    const solid = (x: number, z: number, r: number, h: number) => colliders.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, topY: b.h + h, bottomY: b.h });
    if (i % 3 === 0) { tanks.push([b.x - cx, b.h, b.z - cz, 0]); solid(b.x - cx, b.z - cz, 1, 2.6); }
    if (i % 2 === 0) { acs.push([b.x + cx, b.h, b.z - cz, i % 4 ? 0 : Math.PI / 2]); solid(b.x + cx, b.z - cz, 1.05, 1.2); }
    if (i % 4 === 1) masts.push([b.x + cx, b.h, b.z + cz, i]);
  });
  place(tank, tanks);
  place(ac, acs);
  place(mast, masts);
  return u;
}

export function addTrees(scene: THREE.Object3D, spots: Array<[number, number]>, quality: Quality) {
  const tree = new PartBuilder()
    .add(cyl(0.2, 0.34, 2.4, 7), 0x7b4a2c, { p: [0, 1.2, 0] })
    .add(blob(1.55), 0x37b26c, { p: [0, 3.7, 0], s: [1, 0.9, 1] })
    .add(blob(1.1), 0x4fcb7c, { p: [0.65, 4.6, 0.35] })
    .add(blob(1.0), 0x2c9a5c, { p: [-0.75, 4.2, -0.35] })
    .add(blob(0.8), 0x6ee094, { p: [-0.1, 5.35, 0] })
    .build(toonMat(), 0.06);
  const m4 = new THREE.Matrix4();
  tree.children.forEach((ch) => {
    const src = ch as THREE.Mesh;
    const im = new THREE.InstancedMesh(src.geometry, src.material as THREE.Material, spots.length);
    spots.forEach(([x, z], i) => {
      const s = 0.85 + ((i * 13) % 7) / 16;
      im.setMatrixAt(i, m4.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 1.7, 0)), new THREE.Vector3(s, s, s)));
    });
    im.castShadow = src.castShadow && quality !== 'low';
    scene.add(im);
  });
}

// ================= Moving city life =================
interface Walker { x: number; z: number; axis: 0 | 1; dir: 1 | -1; min: number; max: number; speed: number; phase: number; mesh: number; slot: number; scare: number }
interface Car { lane: number; axis: 0 | 1; dir: 1 | -1; s: number; speed: number; y: number }

export class CityLife {
  private carMeshes: THREE.InstancedMesh[] = [];
  private cars: Car[] = [];
  private walkMeshes: THREE.InstancedMesh[][] = [];
  private walkers: Walker[] = [];
  private uTime = { value: 0 };
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private span: number;

  constructor(scene: THREE.Object3D, roads: number[], half: number, colliders: Box2[], quality: Quality) {
    this.span = half + 30;
    const nCars = quality === 'low' ? 16 : quality === 'medium' ? 30 : 44;
    const nWalk = quality === 'low' ? 16 : quality === 'medium' ? 36 : 56;

    const car = new PartBuilder()
      .add(loft([{ z: -2.3, w: 1.5, y0: 0.1, y1: 0.7 }, { z: -1.7, w: 1.95, y0: -0.1, y1: 0.85 }, { z: 0.9, w: 2.0, y0: -0.12, y1: 0.78 }, { z: 2.1, w: 1.7, y0: 0.0, y1: 0.6 }, { z: 2.45, w: 1.2, y0: 0.1, y1: 0.45 }], 12), 0xffffff)
      .add(loft([{ z: -1.5, w: 1.3, y0: 0.6, y1: 1.05 }, { z: -0.8, w: 1.55, y0: 0.6, y1: 1.45 }, { z: 0.5, w: 1.5, y0: 0.6, y1: 1.4 }, { z: 1.3, w: 1.2, y0: 0.55, y1: 0.85 }], 10), 0x1b2d5a)
      .pair(() => cube(0.45, 0.14, 0.1), 0xfff3c4, { p: [0.5, 0.35, 2.36], glow: true, flat: true })
      .pair(() => cube(0.4, 0.14, 0.1), 0xff3a4a, { p: [0.45, 0.48, -2.28], glow: true, flat: true })
      .pair(() => cyl(0.42, 0.5, 0.16, 14), 0x4be3ff, { p: [0.7, -0.18, 1.2], glow: true, flat: true })
      .pair(() => cyl(0.42, 0.5, 0.16, 14), 0x4be3ff, { p: [0.7, -0.18, -1.3], glow: true, flat: true })
      .build(toonMat(), 0.05);
    const paint = [0xff5a4f, 0xffc21a, 0x3fc1ff, 0xf4f7ff, 0x8f7bff, 0x3ddc97];
    car.children.forEach((ch, k) => {
      const src = ch as THREE.Mesh;
      const im = new THREE.InstancedMesh(src.geometry, src.material as THREE.Material, nCars);
      im.frustumCulled = false;
      if (k === 0) for (let i = 0; i < nCars; i++) im.setColorAt(i, new THREE.Color(paint[i % paint.length]));
      scene.add(im);
      this.carMeshes.push(im);
    });
    for (let i = 0; i < nCars; i++) {
      const axis = (i % 2) as 0 | 1;
      const dir = i % 4 < 2 ? 1 : -1;
      this.cars.push({ lane: roads[(i * 5 + 1) % roads.length], axis, dir, s: ((i * 97) % (this.span * 2)) - this.span, speed: 13 + (i % 5) * 2.4, y: (axis ? 20 : 16.2) + (dir > 0 ? 0 : 1.9) });
    }

    // Citizens: four looks, legs and arms swung in the vertex shader
    CITIZEN_LOOKS.forEach((l, li) => {
      const hair = [0x2b1a12, 0xb5651d, 0x14101c, 0x7a2f1a][li];
      const proto = new PartBuilder()
        .pair(() => lathe([[0.05, 0.02], [0.065, 0.2], [0.075, 0.5], [0.095, 0.95], [0.05, 1.0]], 1, 1, 0, Math.PI * 2, 8), l.bottom, { p: [0.09, 0, 0] })
        .pair(() => cube(0.13, 0.1, 0.27), l.shoe, { p: [0.09, 0.05, 0.05] })
        .add(lathe([[0.15, 0.93], [0.15, 1.1], [0.18, 1.38], [0.14, 1.48], [0.05, 1.52]], 1.15, 0.8, 0, Math.PI * 2, 12), l.top)
        .pair(() => cyl(0.055, 0.05, 0.52, 7), l.top, { p: [0.23, 1.16, 0], r: [0, 0, 0.08] })
        .pair(() => ball(0.055, 8, 6), l.skin, { p: [0.255, 0.88, 0] })
        .add(ball(0.18, 12, 10), l.skin, { p: [0, 1.72, 0], s: [0.95, 1.1, 1] })
        .add(ball(0.195, 12, 10), hair, { p: [0, 1.77, -0.035] })
        .pair(() => ball(0.022, 6, 5), 0x14101c, { p: [0.065, 1.71, 0.165], s: [1, 1.6, 0.5], flat: true })
        .build(this.walkMaterial(toonMat()), 0.014);
      const count = Math.ceil(nWalk / 4);
      const phases = new Float32Array(count).map((_, i) => i * 1.9 + li);
      this.walkMeshes.push(proto.children.map((ch, k) => {
        const src = ch as THREE.Mesh;
        const geo = src.geometry.clone();
        geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
        const mat = k === 0 ? (src.material as THREE.Material) : this.walkMaterial((src.material as THREE.Material).clone());
        const im = new THREE.InstancedMesh(geo, mat, count);
        im.frustumCulled = false;
        im.castShadow = k === 0 && quality === 'high';
        scene.add(im);
        return im;
      }));
      for (let i = 0; i < count; i++) this.spawnWalker(roads, colliders, li, i);
    });
  }

  private walkMaterial<T extends THREE.Material>(m: T): T {
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.uTime;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; attribute float aPhase;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float sw = sin(uTime * 7.5 + aPhase) * sign(position.x);
          if (position.y < 0.98) transformed.z += sw * (0.98 - position.y) * 0.5;
          else if (abs(position.x) > 0.17 && position.y < 1.5) transformed.z -= sw * (1.45 - position.y) * 0.5;`);
    };
    return m;
  }

  private spawnWalker(roads: number[], colliders: Box2[], mesh: number, slot: number) {
    for (let tries = 0; tries < 40; tries++) {
      const seed = mesh * 31 + slot * 7 + tries * 13;
      const axis = (seed % 2) as 0 | 1;
      const lane = roads[(seed * 3) % roads.length] + (seed % 3 ? 3.7 : -3.7);
      const k = 1 + (seed * 5) % (roads.length - 3);
      const min = roads[k] - 2;
      const max = roads[k + 1] + 2;
      const clear = !colliders.some((c) => {
        const [a0, a1, b0, b1] = axis ? [c.minZ, c.maxZ, c.minX, c.maxX] : [c.minX, c.maxX, c.minZ, c.maxZ];
        return (c.bottomY ?? 0) < 2 && lane > a0 - 0.5 && lane < a1 + 0.5 && b1 > min && b0 < max;
      });
      if (!clear) continue;
      const s = min + ((seed * 11) % 100) / 100 * (max - min);
      this.walkers.push({ x: axis ? s : lane, z: axis ? lane : s, axis, dir: seed % 5 < 3 ? 1 : -1, min, max, speed: 1.3 + (seed % 6) * 0.12, phase: seed, mesh, slot, scare: 0 });
      return;
    }
    // No clear sidewalk found: park the slot out of sight instead of clipping through a wall
    this.walkMeshes[mesh].forEach((im) => im.setMatrixAt(slot, this.m4.makeScale(0, 0, 0)));
  }

  /** Citizens run from fights: pass the position of active combat (or null). */
  update(dt: number, danger: THREE.Vector3 | null) {
    this.uTime.value += dt;
    this.cars.forEach((c, i) => {
      c.s += c.speed * c.dir * dt;
      if (c.s > this.span) c.s = -this.span;
      if (c.s < -this.span) c.s = this.span;
      const bob = Math.sin(this.uTime.value * 1.7 + i) * 0.14;
      this.v.set(c.axis ? c.s : c.lane + c.dir * 1.4, c.y + bob, c.axis ? c.lane + c.dir * 1.4 : c.s);
      this.q.setFromEuler(this.e.set(0, c.axis ? (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : c.dir > 0 ? 0 : Math.PI, 0));
      this.m4.compose(this.v, this.q, this.one);
      this.carMeshes.forEach((m) => m.setMatrixAt(i, this.m4));
    });
    this.carMeshes.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
    for (const w of this.walkers) {
      const s = w.axis ? w.x : w.z;
      if (danger && Math.hypot(danger.x - w.x, danger.z - w.z) < 16) {
        w.scare = 2.5;
        w.dir = (w.axis ? w.x - danger.x : w.z - danger.z) >= 0 ? 1 : -1;
      }
      w.scare = Math.max(0, w.scare - dt);
      const ns = s + w.dir * w.speed * (w.scare > 0 ? 3.2 : 1) * dt;
      if (ns > w.max) w.dir = -1;
      else if (ns < w.min) w.dir = 1;
      const cl = THREE.MathUtils.clamp(ns, w.min, w.max);
      if (w.axis) w.x = cl; else w.z = cl;
      this.q.setFromEuler(this.e.set(w.scare > 0 ? 0.2 : 0, w.axis ? (w.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : w.dir > 0 ? 0 : Math.PI, 0));
      this.m4.compose(this.v.set(w.x, Math.abs(Math.sin(this.uTime.value * 7.5 + w.phase)) * 0.035, w.z), this.q, this.one);
      this.walkMeshes[w.mesh].forEach((m) => m.setMatrixAt(w.slot, this.m4));
    }
    this.walkMeshes.forEach((l) => l.forEach((m) => { m.instanceMatrix.needsUpdate = true; }));
  }
}
