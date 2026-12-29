import * as THREE from 'three';
import { ball, box, cone, cyl, lathe, loft, PartBuilder, rbox, ring, toonGradient, toonMat } from './ToonKit';

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

function floorPlane(scene: THREE.Object3D, geo: THREE.BufferGeometry, tex: THREE.Texture, x: number, y: number, z: number) {
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex }));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  scene.add(m);
}

/** Aether Plaza: a paved civic square with a tiered fountain. */
export function dressPlaza(scene: THREE.Object3D) {
  const tex = canvasTex(1024, (g, s) => {
    const c = s / 2;
    const disc = (r: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(c, c, r * c, 0, Math.PI * 2); g.fill(); };
    disc(1, '#5d6da8');
    disc(0.975, '#d9e2f4');
    // Alternating wedge paving in two rings
    for (const [r0, r1, n, a, b] of [[0.62, 0.95, 32, '#c4d0ea', '#e6ecf9'], [0.36, 0.58, 24, '#a9bce6', '#ccd8f2']] as Array<[number, number, number, string, string]>) {
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? a : b;
        g.beginPath();
        g.arc(c, c, r1 * c, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2);
        g.arc(c, c, r0 * c, ((i + 1) / n) * Math.PI * 2, (i / n) * Math.PI * 2, true);
        g.fill();
      }
    }
    g.lineWidth = 9;
    for (const [r, col] of [[0.96, '#2f7fe0'], [0.6, '#2f7fe0'], [0.34, '#ffc21a']] as Array<[number, string]>) { g.strokeStyle = col; g.beginPath(); g.arc(c, c, r * c, 0, Math.PI * 2); g.stroke(); }
    // Compass star
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2;
      const L = (i % 2 ? 0.5 : 0.93) * c;
      g.fillStyle = i % 2 ? '#8fe8cb' : '#4fa4f2';
      g.beginPath();
      g.moveTo(c + Math.cos(t) * L, c + Math.sin(t) * L);
      g.lineTo(c + Math.cos(t + 0.32) * 0.3 * c, c + Math.sin(t + 0.32) * 0.3 * c);
      g.lineTo(c + Math.cos(t - 0.32) * 0.3 * c, c + Math.sin(t - 0.32) * 0.3 * c);
      g.fill();
    }
  });
  floorPlane(scene, new THREE.CircleGeometry(24.5, 56), tex, 0, 0.03, 0);

  const f = new PartBuilder()
    .add(lathe([[5.6, 0.0], [6.0, 0.1], [6.0, 1.3], [6.3, 1.45], [6.3, 1.65], [5.5, 1.65], [5.4, 1.2]], 1, 1, 0, Math.PI * 2, 40), 0xe6ecf9)
    .add(lathe([[6.02, 0.5], [6.02, 0.85]], 1, 1, 0, Math.PI * 2, 40, 0.03), 0x2f7fe0, { flat: true })
    .add(cyl(0.7, 1.1, 2.2, 16), 0xe6ecf9, { p: [0, 1.9, 0] })
    .add(lathe([[0.5, 2.7], [2.2, 3.1], [2.5, 3.3], [2.4, 3.45], [1.6, 3.35]], 1, 1, 0, Math.PI * 2, 28), 0xe6ecf9)
    .add(cyl(0.35, 0.6, 1.2, 12), 0xffc21a, { p: [0, 3.9, 0] });
  for (let i = 0; i < 4; i++) {
    const t = (i / 4) * Math.PI * 2 + Math.PI / 4;
    f.add(cone(0.35, 1.2, 4), 0xffc21a, { p: [Math.cos(t) * 5.9, 2.2, Math.sin(t) * 5.9] });
  }
  scene.add(f.build(toonMat(), 0.045));
  const water = new THREE.Mesh(new THREE.CircleGeometry(5.5, 32), new THREE.MeshBasicMaterial({ color: 0x5fd4ff, transparent: true, opacity: 0.9 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 1.45;
  scene.add(water);
  const fall = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.9, 1.95, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0xc8f4ff, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
  fall.position.y = 2.4;
  scene.add(fall);

  // Benches facing the fountain
  const bench = new PartBuilder().add(box(2.6, 0.14, 0.7), 0xd98a4a, { p: [0, 0.55, 0] }).add(box(2.6, 0.55, 0.12), 0xd98a4a, { p: [0, 0.98, -0.36], r: [-0.15, 0, 0] }).pair(() => box(0.14, 0.55, 0.6), 0x46516f, { p: [1.05, 0.28, 0] }).build(toonMat(), 0.03);
  for (let i = 0; i < 8; i++) {
    const t = ((i + 0.5) / 8) * Math.PI * 2;
    const b = bench.clone();
    b.position.set(Math.cos(t) * 19, 0.03, Math.sin(t) * 19);
    b.rotation.y = -t - Math.PI / 2;
    scene.add(b);
  }
}

/** Skyway Overpass: mag-rail deck markings, gantries and under-lighting. */
export function dressSkyway(scene: THREE.Object3D) {
  const tex = canvasTex(512, (g, s) => {
    g.fillStyle = '#59689a'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#6d7db2'; g.fillRect(0, 60, s, s - 120);
    g.fillStyle = '#4b5a8a';
    for (let i = 0; i < 4; i++) g.fillRect(i * 128, 60, 5, s - 120);
    g.fillStyle = '#eef3ff'; g.fillRect(0, 54, s, 9); g.fillRect(0, s - 63, s, 9);
    // Hazard edge
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#ffc21a' : '#2a3358'; for (const y of [8, s - 36]) { g.beginPath(); g.moveTo(i * 32, y); g.lineTo(i * 32 + 32, y); g.lineTo(i * 32 + 18, y + 28); g.lineTo(i * 32 - 14, y + 28); g.fill(); } }
    // Mag-rail pair
    for (const y of [190, 306]) { g.fillStyle = '#2a3358'; g.fillRect(0, y - 7, s, 30); g.fillStyle = '#4fe3ff'; g.fillRect(0, y + 3, s, 9); }
    g.fillStyle = '#8fa0d2';
    for (let i = 0; i < 8; i++) g.fillRect(i * 64 + 20, 180, 22, 160);
    g.fillStyle = '#4fe3ff'; g.fillRect(0, 193, s, 9); g.fillRect(0, 309, s, 9);
  }, [150 / 14, 1]);
  floorPlane(scene, new THREE.PlaneGeometry(150, 14), tex, 0, 11.02, -160);
  const gantry = new PartBuilder()
    .pair(() => box(0.7, 7, 0.7), 0x8391c4, { p: [6.8, 3.5, 0] })
    .add(box(14.3, 0.8, 0.9), 0x8391c4, { p: [0, 7, 0] })
    .add(box(9, 0.28, 1.0), 0x4fe3ff, { p: [0, 6.55, 0], glow: true })
    .pair(() => cone(0.5, 1.1, 4), 0xffc21a, { p: [6.8, 7.9, 0] })
    .build(toonMat(), 0.05);
  for (const x of [-52, 0, 52]) {
    const g = gantry.clone();
    g.position.set(x, 11, -160);
    g.rotation.y = Math.PI / 2;
    scene.add(g);
  }
}

/** Sunken Relay: riveted plating, conduits and working machinery that fills each collider box. */
export function dressRelay(scene: THREE.Object3D, machines: Array<[number, number, number, number]>) {
  const tex = canvasTex(512, (g, s) => {
    g.fillStyle = '#4d8f92'; g.fillRect(0, 0, s, s);
    const shades = ['#569a9c', '#478588', '#5ea6a6', '#4d8f92'];
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      g.fillStyle = shades[(x + y * 2) % 4];
      g.fillRect(x * 256 + 5, y * 256 + 5, 246, 246);
      g.fillStyle = '#2f6468';
      for (const [a, b] of [[22, 22], [234, 22], [22, 234], [234, 234]]) { g.beginPath(); g.arc(x * 256 + a, y * 256 + b, 7, 0, Math.PI * 2); g.fill(); }
    }
    g.strokeStyle = '#3f7a7e'; g.lineWidth = 7;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(285 + i * 34, 40); g.lineTo(285 + i * 34, 216); g.stroke(); }
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#ffc21a' : '#25484c'; g.beginPath(); g.moveTo(20 + i * 24, 470); g.lineTo(44 + i * 24, 470); g.lineTo(34 + i * 24, 492); g.lineTo(10 + i * 24, 492); g.fill(); }
  }, [96 / 11, 116 / 11]);
  floorPlane(scene, new THREE.PlaneGeometry(96, 116), tex, 152, 0.215, 0);

  machines.forEach(([x, z, w, h], i) => {
    const b = new PartBuilder();
    const main = [0x57c2b2, 0xe8a24d, 0x6fa3e0][i % 3];
    const trim = 0x2c4a63;
    b.add(rbox(w * 0.94, h * 0.86, w * 0.94, 0.5, 2), main, { p: [0, h * 0.43, 0] });
    b.add(box(w, 0.9, w), trim, { p: [0, 0.45, 0] });
    b.add(box(w * 0.98, 0.5, w * 0.98), trim, { p: [0, h * 0.62, 0] });
    for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.add(box(0.7, h * 0.95, 0.7), trim, { p: [cx * w * 0.465, h * 0.475, cz * w * 0.465] });
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2;
      const fx = Math.sin(a);
      const fz = Math.cos(a);
      const at = (u: number, y: number, d = 0.5): [number, number, number] => [fx * w * d + fz * u, y, fz * w * d - fx * u];
      b.add(cyl(w * 0.13, w * 0.13, 0.3, 20).rotateX(Math.PI / 2).rotateY(a), trim, { p: at(-w * 0.2, h * 0.36, 0.475) });
      b.add(box(w * 0.3, 0.45, 0.2).rotateY(a), 0x7dffe0, { p: at(w * 0.22, h * 0.46, 0.475), glow: true });
      b.add(box(w * 0.3, 0.45, 0.2).rotateY(a), 0xffb347, { p: at(w * 0.22, h * 0.34, 0.475), glow: true });
      b.add(box(w * 0.3, 0.45, 0.2).rotateY(a), 0x7dffe0, { p: at(w * 0.22, h * 0.22, 0.475), glow: true });
    }
    b.add(cyl(w * 0.2, w * 0.22, h * 0.34, 18), 0xdfe9f5, { p: [-w * 0.2, h * 0.98, -w * 0.18] });
    b.add(ball(w * 0.2, 16, 10), 0xdfe9f5, { p: [-w * 0.2, h * 1.14, -w * 0.18], s: [1, 0.5, 1] });
    b.add(cyl(0.55, 0.55, 6, 12), trim, { p: [w * 0.25, h + 2, w * 0.22] });
    b.add(ring(0.7, 0.16), 0xffc21a, { p: [w * 0.25, h + 4.2, w * 0.22], r: [Math.PI / 2, 0, 0] });
    const g = b.build(toonMat(), 0.06);
    g.position.set(x, 0, z);
    scene.add(g);
  });

  // Overhead conduits linking the machines (above head height, no collision needed)
  const pipes = new PartBuilder();
  for (let i = 0; i < machines.length - 1; i++) {
    const [ax, az, , ah] = machines[i];
    const [bx, bz, , bh] = machines[i + 1];
    const y = Math.max(ah, bh) + 1.4 + (i % 2);
    const len = Math.hypot(bx - ax, bz - az);
    pipes.add(new THREE.CylinderGeometry(0.42, 0.42, len, 10).rotateX(Math.PI / 2).rotateY(Math.atan2(bx - ax, bz - az)), i % 2 ? 0xe8a24d : 0x8fd8d0, { p: [(ax + bx) / 2, y, (az + bz) / 2] });
    pipes.add(cyl(0.42, 0.42, Math.max(0.5, y - ah), 10), i % 2 ? 0xe8a24d : 0x8fd8d0, { p: [ax, ah + (y - ah) / 2, az] });
    pipes.add(cyl(0.42, 0.42, Math.max(0.5, y - bh), 10), i % 2 ? 0xe8a24d : 0x8fd8d0, { p: [bx, bh + (y - bh) / 2, bz] });
  }
  scene.add(pipes.build(toonMat(), 0.05));
}

/** Fracture Spire: Vex's concert hall. The arena floor is one giant score. */
export function dressSpire(scene: THREE.Object3D): THREE.Group {
  const tex = canvasTex(1024, (g, s) => {
    const c = s / 2;
    const R = (r: number) => r * c;
    g.fillStyle = '#4a2c8f'; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5b38aa'; g.beginPath(); g.arc(c, c, R(0.93), 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 24; i += 2) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.beginPath(); g.moveTo(c, c); g.arc(c, c, R(0.93), (i / 24) * Math.PI * 2, ((i + 1) / 24) * Math.PI * 2); g.fill(); }
    // Five staff lines wrapped into rings
    g.strokeStyle = '#ffb8f0'; g.lineWidth = 4;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(c, c, R(0.62 + i * 0.045), 0, Math.PI * 2); g.stroke(); }
    g.strokeStyle = '#ffc84a'; g.lineWidth = 10;
    for (const r of [0.94, 0.5, 0.36]) { g.beginPath(); g.arc(c, c, R(r), 0, Math.PI * 2); g.stroke(); }
    // Notes on the staff
    let seed = 5;
    for (let i = 0; i < 22; i++) {
      seed = (seed * 16807) % 2147483647;
      const t = (i / 22) * Math.PI * 2;
      const r = R(0.62 + ((seed % 9) / 8) * 0.18);
      const x = c + Math.cos(t) * r;
      const y = c + Math.sin(t) * r;
      g.save(); g.translate(x, y); g.rotate(t + Math.PI / 2);
      g.fillStyle = '#ffe9ff'; g.beginPath(); g.ellipse(0, 0, 15, 10, -0.35, 0, Math.PI * 2); g.fill();
      g.fillRect(11, -52, 5, 52);
      if (seed % 3 === 0) { g.beginPath(); g.moveTo(16, -52); g.quadraticCurveTo(38, -40, 28, -18); g.quadraticCurveTo(30, -34, 16, -36); g.fill(); }
      g.restore();
    }
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; g.strokeStyle = 'rgba(255,200,74,0.7)'; g.lineWidth = 6; g.beginPath(); g.moveTo(c + Math.cos(t) * R(0.36), c + Math.sin(t) * R(0.36)); g.lineTo(c + Math.cos(t) * R(0.5), c + Math.sin(t) * R(0.5)); g.stroke(); }
  });
  floorPlane(scene, new THREE.CircleGeometry(28.8, 64), tex, 0, 0.225, -105);

  const g = new THREE.Group();
  g.position.set(0, 0, -105);
  const b = new PartBuilder();
  for (let i = 0; i < 8; i++) {
    const t = ((i + 0.5) / 8) * Math.PI * 2;
    b.add(loft([{ z: -0.5, w: 0.6, y0: 0, y1: 15, pow: 2 }, { z: 0.6, w: 1.2, y0: 0, y1: 10, pow: 2 }, { z: 1.7, w: 0.5, y0: 0, y1: 4.5, pow: 2 }]).rotateY(Math.PI / 2 - t), i % 2 ? 0x8a56e0 : 0x5a2fa8, { p: [Math.cos(t) * 5.8, 0, Math.sin(t) * 5.8] });
  }
  for (const [y, r] of [[9, 4.95], [16, 4.45], [24, 3.95], [33, 3.35], [42, 2.8]]) {
    b.add(cyl(r, r + 0.05, 0.8, 8), 0xffc84a, { p: [0, y, 0] });
    b.add(cyl(r - 0.02, r, 0.4, 8), 0xff6be0, { p: [0, y + 0.85, 0], glow: true });
  }
  g.add(b.build(toonMat(), 0.07));
  // Organ-pipe crowns on the arena wall
  const pipes = new PartBuilder();
  for (let i = 0; i < 16; i++) {
    if (i % 4 === 0) continue;
    const a = (i / 16) * Math.PI * 2;
    for (let k = -2; k <= 2; k++) {
      const x = Math.cos(a) * 30 - Math.sin(a) * k * 1.7;
      const z = Math.sin(a) * 30 + Math.cos(a) * k * 1.7;
      const h = 4.2 - Math.abs(k) * 1.0;
      pipes.add(cyl(0.5, 0.5, h, 10), 0xffc84a, { p: [x, 5 + h / 2, z] });
      pipes.add(cyl(0.34, 0.34, 0.1, 10), 0xff6be0, { p: [x, 5.02 + h, z], glow: true, flat: true });
    }
  }
  g.add(pipes.build(toonMat(), 0.05));
  scene.add(g);

  // Shards of the Spire orbiting the crystal
  const orbit = new THREE.Group();
  orbit.position.set(0, 52, -105);
  const sb = new PartBuilder();
  for (let i = 0; i < 9; i++) {
    const t = (i / 9) * Math.PI * 2;
    const r = 8 + (i % 3) * 2.2;
    sb.add(new THREE.OctahedronGeometry(0.9 + (i % 3) * 0.4), i % 2 ? 0xb56bff : 0xff8be8, { p: [Math.cos(t) * r, Math.sin(i * 2.1) * 5, Math.sin(t) * r], s: [0.6, 1.8, 0.6], r: [0.2, t, 0.3] });
  }
  orbit.add(sb.build(toonMat(), 0.06));
  scene.add(orbit);
  return orbit;
}

/** Shared toon material for simple coloured floor slabs. */
export const slabMat = (color: number) => new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
