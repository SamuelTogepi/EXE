import * as THREE from 'three';
import { SectorBaker } from './Sectors';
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
  const tex = canvasTex(1024, (g, s) => {
    const h = s / 2;
    const shades = ['#4f9294', '#448184', '#58a0a0', '#4a8a8d'];
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const X = x * h, Y = y * h;
      g.fillStyle = '#2b5a5f'; g.fillRect(X, Y, h, h);
      g.fillStyle = shades[(x + y * 2) % 4]; g.fillRect(X + 7, Y + 7, h - 14, h - 14);
      g.fillStyle = 'rgba(200,245,240,0.35)'; g.fillRect(X + 7, Y + 7, h - 14, 4); g.fillRect(X + 7, Y + 7, 4, h - 14);
      if ((x + y) % 2) {
        // Raised tread
        g.strokeStyle = 'rgba(28,72,76,0.55)'; g.lineWidth = 5; g.lineCap = 'round';
        for (let j = 0; j < 15; j++) for (let i = 0; i < 15; i++) { const cx = X + 44 + i * 30, cy = Y + 44 + j * 30, k = (i + j) % 2 ? 7 : -7; g.beginPath(); g.moveTo(cx - 7, cy - k); g.lineTo(cx + 7, cy + k); g.stroke(); }
      }
      for (let i = 0; i < 6; i++) for (const e of [24, h - 24]) for (const [bx, by] of [[24 + i * ((h - 48) / 5), e], [e, 24 + i * ((h - 48) / 5)]]) { g.fillStyle = '#28565a'; g.beginPath(); g.arc(X + bx, Y + by, 6, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(210,250,245,0.55)'; g.beginPath(); g.arc(X + bx - 1.5, Y + by - 1.5, 2.2, 0, Math.PI * 2); g.fill(); }
    }
    // Drain grille, hazard strip, stencil
    g.fillStyle = '#1f4246'; g.fillRect(h + 70, 170, 372, 96); g.fillStyle = '#6fb5b2'; for (let i = 0; i < 18; i++) g.fillRect(h + 78 + i * 20.4, 176, 9, 84);
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#ffc21a' : '#22383f'; g.beginPath(); g.moveTo(60 + i * 32, h + 420); g.lineTo(92 + i * 32, h + 420); g.lineTo(76 + i * 32, h + 452); g.lineTo(44 + i * 32, h + 452); g.fill(); }
    g.fillStyle = 'rgba(232,255,250,0.5)'; g.font = "900 58px 'Exo 2', system-ui, sans-serif"; g.textAlign = 'left'; g.fillText('RELAY 07', 62, 250); g.font = "800 24px 'Exo 2', system-ui, sans-serif"; g.fillText('AETHERGRID SUBSTATION', 64, 286);
  }, [96 / 9, 116 / 9]);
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
      for (let k = 0; k < 3; k++) b.add(box(w * 0.23, w * 0.045, 0.08).rotateZ((k / 3) * Math.PI + 0.3).rotateY(a), 0x8fb0c8, { p: at(-w * 0.2, h * 0.36, 0.5), flat: true });
      b.add(cyl(w * 0.03, w * 0.03, 0.14, 10).rotateX(Math.PI / 2).rotateY(a), 0xffc21a, { p: at(-w * 0.2, h * 0.36, 0.505), flat: true });
      for (let k = 0; k < 5; k++) b.add(box(w * 0.7, 0.14, 0.12).rotateY(a), trim, { p: at(0, h * 0.7 + k * 0.32, 0.475), flat: true });
      const teeth = Math.floor(w / 1.1);
      for (let k = 0; k < teeth; k++) if (k % 2 === 0) b.add(box(w / teeth, 0.5, 0.06).rotateY(a), 0xffc21a, { p: at((k + 0.5) * (w / teeth) - w / 2, 0.45, 0.505), flat: true });
      b.add(box(w * 0.96, 0.09, 0.09).rotateY(a), 0xffc21a, { p: at(0, h * 0.86 + 1.0, 0.47) });
      for (let k = -2; k <= 2; k++) b.add(box(0.08, 1.0, 0.08), 0xffc21a, { p: at(k * w * 0.23, h * 0.86 + 0.5, 0.47), flat: true });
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
  // Arena wall: a keyboard and a stave run round it, on both faces
  const wall = new SectorBaker(400);
  const seg = new PartBuilder().add(box(9.9, 0.7, 2.3), 0x2c1260, { p: [0, 0.35, 0] }).add(box(9.5, 3.7, 1.5), 0x6a3cc0, { p: [0, 2.5, 0] }).add(box(9.9, 0.3, 2.0), 0xffc84a, { p: [0, 4.5, 0] }).add(box(9.5, 0.36, 1.6), 0x4b2594, { p: [0, 4.82, 0] }).pair(() => box(0.7, 4.2, 2.0), 0x4b2594, { p: [4.55, 2.4, 0] });
  for (const s of [1, -1]) {
    seg.add(box(8.3, 1.2, 0.06), 0x1a0a3a, { p: [0, 1.42, 0.76 * s], flat: true });
    for (let i = 0; i < 14; i++) {
      seg.add(box(0.54, 1.04, 0.1), 0xf7f2ff, { p: [-3.83 + i * 0.59, 1.42, 0.8 * s], flat: true });
      if (i % 7 !== 2 && i % 7 !== 6 && i < 13) seg.add(box(0.3, 0.62, 0.12), 0x1a0a3a, { p: [-3.53 + i * 0.59, 1.63, 0.86 * s], flat: true });
    }
    for (let k = 0; k < 5; k++) seg.add(box(8.3, 0.04, 0.04), 0xff9be8, { p: [0, 2.6 + k * 0.3, 0.77 * s], glow: true, flat: true });
    [[-3, 1], [-1.1, 3], [0.9, 0], [2.7, 2]].forEach(([x, n]) => seg.add(ball(0.17, 8, 6), 0xffd98a, { p: [x, 2.6 + n * 0.3, 0.8 * s], s: [1.25, 0.9, 0.5], glow: true, flat: true }).add(box(0.05, 0.95, 0.05), 0xffd98a, { p: [x + 0.19, 3.06 + n * 0.3 - (n > 1 ? 0.9 : 0), 0.8 * s], glow: true, flat: true }));
  }
  const segProto = seg.build(toonMat(), 0.045);
  for (let i = 0; i < 16; i++) {
    if (i % 4 === 0) continue;
    const a = (i / 16) * Math.PI * 2;
    wall.add(segProto, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * 30, 0, Math.sin(a) * 30), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2), new THREE.Vector3(1, 1, 1)));
  }
  wall.build(g, 9999, true);
  // Stepped foot and lit windows on the tower
  const foot = new PartBuilder().add(cyl(8.7, 9.1, 0.5, 8), 0x2c1260, { p: [0, 0.45, 0] }).add(cyl(8.45, 8.7, 0.4, 8), 0xffc84a, { p: [0, 0.9, 0] }).add(cyl(7.2, 7.3, 0.4, 8), 0xffc84a, { p: [0, 5.9, 0] });
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const d = 7.36;
    foot.add(box(2.6, 3.1, 0.3), 0x2c1260, { p: [Math.sin(a) * d, 3.0, Math.cos(a) * d], r: [-0.22, a, 0].map((v, k) => (k === 0 ? 0 : v)) as [number, number, number] });
    for (let w = -1; w <= 1; w++) foot.add(box(0.42, 2.0 - Math.abs(w) * 0.5, 0.06), 0xff8be8, { p: [Math.sin(a) * (d + 0.17) + Math.cos(a) * w * 0.72, 3.0 - Math.abs(w) * 0.2, Math.cos(a) * (d + 0.17) - Math.sin(a) * w * 0.72], r: [0, a, 0], glow: true, flat: true });
  }
  g.add(foot.build(toonMat(), 0.05));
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

type Solid = { minX: number; maxX: number; minZ: number; maxZ: number; topY: number };
const solid = (x: number, z: number, hw: number, hd: number, topY: number): Solid => ({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd, topY });

/** Harborlight Market: a boarded square ringed with canopied stalls, paper lanterns and string lights. The middle stays open for the siege. */
export function dressHarbor(scene: THREE.Object3D): { solids: Solid[]; lights: Array<[number, number]> } {
  const CX = 23;
  const CZ = 125;
  // One 4.8 m tile of sixteen boards, repeated, so the planks are plank-sized
  const boards = canvasTex(1024, (g, s) => {
    const h = s / 16;
    const tones = ['#b58a5d', '#a97e52', '#bd9367', '#a2774c', '#b28559'];
    let seed = 31;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 16; i++) {
      const cut = ((i * 5) % 16) / 16 * s;
      for (const [x0, x1] of [[cut - s, cut], [cut, cut + s]]) {
        g.fillStyle = tones[Math.floor(rnd() * tones.length)];
        g.fillRect(x0, i * h, x1 - x0, h);
      }
      g.strokeStyle = 'rgba(84,50,24,0.22)'; g.lineWidth = 2;
      for (let k = 0; k < 3; k++) { const y = i * h + 12 + rnd() * (h - 24); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(s * 0.3, y + 7, s * 0.6, y - 7, s, y); g.stroke(); }
      g.fillStyle = '#6a4425'; g.fillRect(0, i * h, s, 4); g.fillRect(cut - 2, i * h, 4, h);
      g.fillStyle = 'rgba(255,232,196,0.3)'; g.fillRect(0, i * h + 4, s, 3);
      g.fillStyle = '#5b3a20';
      for (const nx of [cut - 14, cut + 14]) for (const ny of [16, h - 14]) { g.beginPath(); g.arc((nx + s) % s, i * h + ny, 3.4, 0, Math.PI * 2); g.fill(); }
    }
  }, [62 / 4.8, 62 / 4.8]);
  floorPlane(scene, new THREE.PlaneGeometry(62, 62), boards, CX, 0.04, CZ);

  const crest = canvasTex(1024, (g, s) => {
    const c = s / 2;
    const ringAt = (r: number, w: number, col: string) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); };
    g.fillStyle = '#c9512b'; g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e5743a'; g.beginPath(); g.arc(c, c, c * 0.72, 0, Math.PI * 2); g.fill();
    ringAt(c * 0.975, 14, '#ffe7b8'); ringAt(c * 0.73, 8, '#ffe7b8');
    // Lettering set around the ring
    g.fillStyle = '#fff1d2'; g.font = "900 78px 'Exo 2', system-ui, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    const word = 'HARBORLIGHT  ◆  NIGHT MARKET  ◆  ';
    [...word].forEach((ch, i) => { g.save(); g.translate(c, c); g.rotate((i / word.length) * Math.PI * 2); g.fillText(ch, 0, -c * 0.852); g.restore(); });
    // Lantern over waves
    g.fillStyle = '#fff1d2';
    for (let w = 0; w < 3; w++) { g.beginPath(); for (let x = -5; x <= 5; x++) g.lineTo(c + x * 44, c + 150 + w * 44 + (x % 2 ? 16 : 0)); for (let x = 5; x >= -5; x--) g.lineTo(c + x * 44, c + 166 + w * 44 + (x % 2 ? 16 : 0)); g.fill(); }
    g.fillStyle = '#ffd34d'; g.beginPath(); g.ellipse(c, c - 40, 108, 132, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#c9512b'; g.lineWidth = 9;
    for (const k of [0.33, 0.7]) { g.beginPath(); g.ellipse(c, c - 40, 108 * k, 132, 0, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = '#7a2a16'; g.fillRect(c - 58, c - 192, 116, 26); g.fillRect(c - 58, c + 84, 116, 26);
  });
  floorPlane(scene, new THREE.CircleGeometry(8.2, 56), crest, CX, 0.055, CZ);

  const solids: Solid[] = [];
  const lights: Array<[number, number]> = [];
  const CLOTH: Array<[number, number]> = [[0xe2475a, 0xfff3de], [0x2f86d8, 0xf4f8ff], [0x25a884, 0xfff3de], [0xf2a324, 0xfff8e6], [0x8a5bd6, 0xfdf0ff], [0xe86f3a, 0xfff3de]];
  const stall = (x: number, z: number, kind: number) => {
    const [main, pale] = CLOTH[kind % CLOTH.length];
    const p = new PartBuilder().add(box(3.6, 0.12, 1.3), 0xc58a52, { p: [0, 1.06, 0.35] }).add(box(3.4, 0.96, 0.08), 0x8a5a32, { p: [0, 0.52, 0.86], flat: true }).add(box(3.4, 0.96, 0.9), 0x6f4524, { p: [0, 0.5, 0.38] })
      .pair(() => box(0.13, 2.5, 0.13), 0x5a3418, { p: [1.8, 1.25, 1.0] }).pair(() => box(0.13, 2.9, 0.13), 0x5a3418, { p: [1.8, 1.45, -0.95] }).add(box(3.6, 1.0, 0.08), 0x7a4e2a, { p: [0, 2.0, -0.95] });
    // Striped canopy and the cloth hanging on the counter
    for (let i = 0; i < 8; i++) {
      const cx = -1.75 + i * 0.5;
      const col = i % 2 ? pale : main;
      p.add(box(0.5, 0.07, 2.5), col, { p: [cx, 2.76, 0.06], r: [0.19, 0, 0] }).add(box(0.5, 0.3, 0.05), col, { p: [cx, 2.42, 1.27], flat: true });
      p.add(box(0.44, 0.5, 0.03), i % 2 ? main : pale, { p: [cx * 0.94, 0.78, 0.92], flat: true });
    }
    // Goods: fruit, bowls, books, flowers, jars, lamps
    const g = kind % 6;
    const cols = [[0xff6b4a, 0xffc23a, 0x7ecb4f], [0xe2384d, 0xfff1d8, 0x5aa9ff], [0x3f7fd0, 0xe2475a, 0x57c47c], [0xff7fb0, 0xffd34d, 0xffffff], [0x59d4c8, 0xffb45c, 0xc98bff], [0xffd34d, 0xff9a4a, 0xfff1d8]][g];
    for (let i = 0; i < 9; i++) {
      const gx = -1.45 + (i % 5) * 0.72;
      const gz = 0.12 + Math.floor(i / 5) * 0.5;
      const c = cols[i % 3];
      if (g === 0) p.add(new THREE.IcosahedronGeometry(0.15, 1), c, { p: [gx, 1.25, gz] }).add(new THREE.IcosahedronGeometry(0.13, 1), cols[(i + 1) % 3], { p: [gx + 0.2, 1.23, gz + 0.1], flat: true });
      else if (g === 1) p.add(cyl(0.2, 0.12, 0.16, 10), c, { p: [gx, 1.2, gz] });
      else if (g === 2) p.add(box(0.3, 0.34, 0.1), c, { p: [gx, 1.29, gz], r: [-0.2, 0, 0] });
      else if (g === 3) p.add(cyl(0.12, 0.09, 0.2, 8), 0x8a5a32, { p: [gx, 1.22, gz] }).add(new THREE.IcosahedronGeometry(0.19, 0), c, { p: [gx, 1.42, gz] });
      else p.add(cyl(0.12, 0.12, 0.28, 8), c, { p: [gx, 1.26, gz], glow: g === 5 && i % 2 === 0, flat: g === 5 && i % 2 === 0 });
    }
    p.pair(() => new THREE.SphereGeometry(0.2, 10, 8), 0xffd98a, { p: [1.25, 2.2, 1.12], s: [1, 1.2, 1], glow: true });
    const m = p.build(toonMat(), 0.032);
    m.position.set(x, 0, z);
    m.rotation.y = Math.atan2(CX - x, CZ - z);
    scene.add(m);
    solids.push(solid(x, z, 1.75, 1.75, 2.4));
    lights.push([x + Math.sin(m.rotation.y) * 1.8, z + Math.cos(m.rotation.y) * 1.8]);
  };
  // Clear of the four street entrances; the seventh is Marisol's, beside her sign
  ([[25, 25], [65, 25], [115, 25], [155, 25], [205, 25], [245, 25], [319, 21.5], [288, 25], [340, 26]] as Array<[number, number]>).forEach(([deg, r], i) => { const a = (deg * Math.PI) / 180; stall(CX + Math.cos(a) * r, CZ + Math.sin(a) * r, i === 6 ? 1 : i === 1 ? 5 : i); });

  // Lantern posts joined by sagging strings of bulbs
  const posts = new PartBuilder();
  const N = 12;
  const at = (i: number): [number, number] => { const a = ((i + 0.5) / N) * Math.PI * 2; return [CX + Math.cos(a) * 17, CZ + Math.sin(a) * 17]; };
  const bulbs = [0xffe0a0, 0xffb45c, 0xff8a6a];
  for (let i = 0; i < N; i++) {
    const [x, z] = at(i);
    const [x2, z2] = at(i + 1);
    posts.add(cyl(0.07, 0.1, 4.6, 7), 0x5a3418, { p: [x, 2.3, z] }).add(cyl(0.24, 0.3, 0.22, 8), 0x3a4468, { p: [x, 0.11, z] });
    const inX = (CX - x) / 17;
    const inZ = (CZ - z) / 17;
    posts.add(new THREE.SphereGeometry(0.36, 12, 9), i % 2 ? 0xff8a4a : 0xffc94a, { p: [x + inX * 0.5, 3.72, z + inZ * 0.5], s: [1, 1.22, 1], glow: true }).add(cyl(0.15, 0.15, 0.09, 8), 0x7a2a16, { p: [x + inX * 0.5, 4.17, z + inZ * 0.5], flat: true }).add(cyl(0.15, 0.15, 0.09, 8), 0x7a2a16, { p: [x + inX * 0.5, 3.27, z + inZ * 0.5], flat: true });
    posts.add(box(0.05, 0.05, 0.7), 0x5a3418, { p: [x + inX * 0.3, 4.28, z + inZ * 0.3], r: [0, Math.atan2(inX, inZ), 0], flat: true });
    const S = 9;
    const pt = (k: number): [number, number, number] => { const u = k / S; return [x + (x2 - x) * u, 4.55 - Math.sin(u * Math.PI) * 0.85, z + (z2 - z) * u]; };
    for (let k = 0; k < S; k++) {
      const p0 = new THREE.Vector3(...pt(k));
      const p1 = new THREE.Vector3(...pt(k + 1));
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), p1.clone().sub(p0).normalize()));
      posts.add(box(0.03, 0.03, p0.distanceTo(p1)), 0x2a2438, { p: [mid.x, mid.y, mid.z], r: [e.x, e.y, e.z], flat: true });
      if (k) posts.add(new THREE.OctahedronGeometry(0.1), bulbs[(k + i) % 3], { p: [p0.x, p0.y - 0.1, p0.z], glow: true, flat: true });
    }
    lights.push([x + inX * 0.5, z + inZ * 0.5]);
  }
  // Places to sit, and stock piled behind the stalls
  for (const [deg, r] of [[45, 12.5], [135, 12.5], [225, 12.5], [300, 13]] as Array<[number, number]>) {
    const x = CX + Math.cos((deg * Math.PI) / 180) * r;
    const z = CZ + Math.sin((deg * Math.PI) / 180) * r;
    posts.add(cyl(0.7, 0.7, 0.08, 14), 0xc58a52, { p: [x, 0.74, z] }).add(cyl(0.09, 0.16, 0.7, 7), 0x5a3418, { p: [x, 0.36, z], flat: true }).add(cyl(0.16, 0.1, 0.13, 9), 0xe2384d, { p: [x + 0.2, 0.84, z + 0.1], flat: true });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; posts.add(cyl(0.24, 0.27, 0.46, 9), k % 2 ? 0x2f86d8 : 0xe2475a, { p: [x + Math.cos(a) * 1.15, 0.23, z + Math.sin(a) * 1.15] }); }
  }
  for (const [deg, r] of [[45, 28], [135, 28.5], [225, 28], [262, 27]] as Array<[number, number]>) {
    const x = CX + Math.cos((deg * Math.PI) / 180) * r;
    const z = CZ + Math.sin((deg * Math.PI) / 180) * r;
    posts.add(box(1, 0.8, 0.9), 0xd3a26a, { p: [x, 0.4, z], r: [0, 0.3, 0] }).add(box(0.7, 0.6, 0.7), 0xc18f58, { p: [x + 0.1, 1.1, z], r: [0, -0.3, 0] }).add(cyl(0.38, 0.38, 0.95, 10), 0x8a5a32, { p: [x + 1.1, 0.47, z + 0.3] }).add(cyl(0.4, 0.4, 0.08, 10), 0x3a4468, { p: [x + 1.1, 0.68, z + 0.3], flat: true });
    solids.push(solid(x + 0.4, z, 1.1, 0.7, 1.4));
  }
  scene.add(posts.build(toonMat(), 0.028));
  return { solids, lights };
}

/**
 * Old Halcyon Rows: neon signs and dumpsters hugging the curbs. Buildings never come closer than 3 units to a
 * road centreline, so anything placed within 3 units of one can't end up inside a wall.
 */
export function dressRows(scene: THREE.Object3D): Solid[] {
  const signs = new PartBuilder();
  [[-130, 20.4], [-96, 54.4], [-130, -13.6], [-96, -42.4], [-130, 88.4]].forEach(([x, z], i) => {
    signs.add(rbox(4.4, 1.4, 0.2, 0.04), i % 2 ? 0xff4fd8 : 0x4fe3ff, { p: [x, 6.2, z], glow: true, flat: true });
    signs.add(box(0.15, 6.9, 0.15), 0x2a2438, { p: [x - 2.25, 3.45, z] });
  });
  scene.add(signs.build(toonMat(), 0.04));

  const solids: Solid[] = [];
  for (const [x, z, alongZ] of [[-110.8, 8, 1], [-144.8, 40, 1], [-81.2, 70, 1], [-125, -13.3, 0]]) {
    const c = new PartBuilder()
      .add(rbox(2.2, 1.4, 1.3, 0.08), 0x3d8a4a, { p: [0, 0.7, 0] })
      .add(rbox(2.3, 0.12, 1.4, 0.04), 0x2a5c32, { p: [0, 1.42, 0] })
      .build(toonMat(), 0.03);
    c.position.set(x, 0, z);
    if (alongZ) c.rotation.y = Math.PI / 2;
    scene.add(c);
    solids.push(solid(x, z, alongZ ? 0.65 : 1.1, alongZ ? 1.1 : 0.65, 1.45));
  }
  return solids;
}

/** Twin Circuit: Lan's operator lab, with PET terminals and twin rings. */
export function dressTwinCircuit(scene: THREE.Object3D): Solid[] {
  const X = -96;
  const Z = 108;
  const tex = canvasTex(1024, (g, s) => {
    const c = s / 2;
    g.fillStyle = '#2a3d68'; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#38bdf8'; g.lineWidth = 10;
    g.beginPath(); g.arc(c, c, c * 0.84, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#ff7a2e';
    g.beginPath(); g.arc(c, c, c * 0.68, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ffc21a';
    g.beginPath(); g.arc(c, c, 48, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e11d48';
    g.beginPath(); g.arc(c, c, 28, 0, Math.PI * 2); g.fill();
  });
  floorPlane(scene, new THREE.CircleGeometry(13, 48), tex, X, 0.05, Z);

  const lab = new PartBuilder()
    .add(rbox(7.5, 0.4, 3.0, 0.1), 0x1e2a48, { p: [0, 1.1, -7] })
    .add(rbox(3.2, 1.8, 0.3, 0.06), 0x38bdf8, { p: [-1.6, 2.2, -7.6], glow: true, flat: true })
    .add(rbox(3.2, 1.8, 0.3, 0.06), 0xff7a2e, { p: [1.6, 2.2, -7.6], glow: true, flat: true })
    .add(cyl(0.18, 0.18, 2.4, 8), 0x8fa0d0, { p: [-3.4, 1.2, -7.6] })
    .add(cyl(0.18, 0.18, 2.4, 8), 0x8fa0d0, { p: [3.4, 1.2, -7.6] })
    .add(ring(4.8, 0.12), 0x38bdf8, { p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0], glow: true })
    .add(ring(3.4, 0.12), 0xff7a2e, { p: [0, 0.22, 0], r: [Math.PI / 2, 0, 0], glow: true })
    .build(toonMat(), 0.04);
  lab.position.set(X, 0, Z);
  scene.add(lab);

  const solids: Solid[] = [solid(X, Z - 7.2, 3.8, 1.6, 3.1)];
  for (const [dx, col] of [[-7.5, 0x38bdf8], [7.5, 0xff7a2e]] as Array<[number, number]>) {
    const p = new PartBuilder()
      .add(cyl(0.55, 0.7, 4.2, 10), col, { p: [0, 2.1, 0], glow: true })
      .add(ball(0.45), 0xffc21a, { p: [0, 4.5, 0], glow: true })
      .build(toonMat(), 0.04);
    p.position.set(X + dx, 0, Z);
    scene.add(p);
    solids.push(solid(X + dx, Z, 0.7, 0.7, 4.6));
  }
  return solids;
}

/** Shared toon material for simple coloured floor slabs. */
export const slabMat = (color: number) => new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
