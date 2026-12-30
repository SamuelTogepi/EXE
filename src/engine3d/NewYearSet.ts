/**
 * NEW YEAR, FIRST STEPS — Halcyon dressed for 2027.
 *
 * Countdown Arch over the plaza's south entrance, twin towers with a gilt "2027" crest
 * and a clock ring, plus catenary lantern strings that sway and catch the neon. Built
 * for both editions; cost is trivial (emissive + one canvas texture).
 */
import * as THREE from 'three';
import { softDot } from './FX3D';
import type { Collider } from './WorldBuilder';

export interface NewYearSet {
  group: THREE.Group;
  /** Arch legs, so nobody walks through them */
  colliders: Collider[];
  update(t: number, dt: number): void;
  /** Queues firework shells in the sky ahead of the camera. Returns false if all are busy. */
  launch(around: THREE.Vector3, camYaw: number, count: number): boolean;
}

const SPARKS = 110;
interface Shell { points: THREE.Points; vel: Float32Array; t: number; wait: number; origin: THREE.Vector3 }

function makeCrestTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 512, 192);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Gilt 2027 with a thin neon halo — drawn twice, far and near
  g.font = '900 128px "Arial Black", Arial, sans-serif';
  g.shadowColor = '#ffd34d';
  g.shadowBlur = 26;
  g.fillStyle = '#fff3c4';
  g.fillText('2027', 256, 84);
  g.shadowBlur = 0;
  g.fillStyle = '#f5c33b';
  g.fillText('2027', 256, 84);
  g.font = '700 26px Arial, sans-serif';
  g.fillStyle = '#eaf6ff';
  g.fillText('H A L C Y O N   C I T Y', 256, 158);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function lanternString(a: THREE.Vector3, b: THREE.Vector3, sag: number, count: number, color: number): { line: THREE.Line; bulbs: THREE.Mesh[] } {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(Math.PI * t) * sag;
    pts.push(p);
  }
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0x223344, transparent: true, opacity: 0.9 })
  );
  const bulbs: THREE.Mesh[] = [];
  const bulbGeo = new THREE.SphereGeometry(0.09, 6, 5);
  const bulbMat = new THREE.MeshBasicMaterial({ color });
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(Math.PI * t) * sag + 0.14;
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.copy(p);
    bulbs.push(bulb);
  }
  return { line, bulbs };
}

export function buildNewYearSet(quality: 'low' | 'medium' | 'high'): NewYearSet {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x2b3550, roughness: 0.45, metalness: 0.75, emissive: 0x0a1230, emissiveIntensity: 0.4 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xffc832, roughness: 0.3, metalness: 0.85, emissive: 0x6b4a00, emissiveIntensity: 0.6 });
  const bulbColors = [0xffd34d, 0x7de3ff, 0xff8ad4, 0x9dffa1];

  // ---- Countdown Arch at the plaza south entrance (z = +30)
  const arch = new THREE.Group();
  arch.position.set(0, 0, 30);
  for (const s of [1, -1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, 11.5, 10), metal);
    pillar.position.set(7.6 * s, 5.75, 0);
    pillar.castShadow = true;
    arch.add(pillar);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.9, 0.6, 10), trim);
    cap.position.set(7.6 * s, 11.7, 0);
    arch.add(cap);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.55, 1.5, 10), trim);
    base.position.set(7.6 * s, 0.75, 0);
    arch.add(base);
    // Neon edges
    const neon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 10.6, 6), new THREE.MeshBasicMaterial({ color: s > 0 ? 0x7de3ff : 0xff8ad4 }));
    neon.position.set(6.72 * s, 5.75, 0);
    arch.add(neon);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(17.6, 1.35, 1.5), metal);
  beam.position.set(0, 11.4, 0);
  beam.castShadow = true;
  arch.add(beam);
  const crest = new THREE.Mesh(
    new THREE.PlaneGeometry(8.6, 3.2),
    new THREE.MeshBasicMaterial({ map: makeCrestTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false })
  );
  crest.position.set(0, 13.6, 0);
  arch.add(crest);
  // Clock ring with fixed hands at 11:59
  const clock = new THREE.Group();
  clock.position.set(0, 9.4, 0.78);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.18, 28), new THREE.MeshStandardMaterial({ color: 0x0c1836, roughness: 0.4, emissive: 0x1c3a6e, emissiveIntensity: 0.8 }));
  face.rotation.x = Math.PI / 2;
  clock.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.14, 8, 28), trim);
  clock.add(rim);
  const handMat = new THREE.MeshBasicMaterial({ color: 0xffd34d });
  for (const [len, ang] of [[1.05, 0], [0.72, -Math.PI / 36]] as Array<[number, number]>) {
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, len, 0.05), handMat);
    hand.position.set(Math.sin(ang) * len * 0.5, Math.cos(ang) * len * 0.5, 0.12);
    hand.rotation.z = -ang;
    clock.add(hand);
  }
  arch.add(clock);
  group.add(arch);

  // ---- Lantern strings across the plaza (south half), swaying gently
  const strings: Array<{ line: THREE.Line; bulbs: THREE.Mesh[]; phase: number }> = [];
  const spans: Array<[THREE.Vector3, THREE.Vector3]> = [
    [new THREE.Vector3(-24, 7.4, 18), new THREE.Vector3(24, 7.4, 18)],
    [new THREE.Vector3(-20, 6.6, 30), new THREE.Vector3(0, 6.2, 31.5)],
    [new THREE.Vector3(0, 6.2, 31.5), new THREE.Vector3(20, 6.6, 30)],
    [new THREE.Vector3(-18, 7.0, 6), new THREE.Vector3(18, 7.0, 6)],
  ];
  spans.forEach(([a, b], i) => {
    const s = lanternString(a, b, 1.5 + i * 0.2, 16, bulbColors[i % bulbColors.length]);
    strings.push({ ...s, phase: i * 1.7 });
    group.add(s.line, ...s.bulbs);
  });

  // ---- Market lantern rows (Harborlight) — shorter strings with warm bulbs
  for (let i = 0; i < 3; i++) {
    const z = 112 + i * 9;
    const s = lanternString(new THREE.Vector3(6, 5.2, z), new THREE.Vector3(42, 5.2, z + 2), 1.1, 13, 0xffd34d);
    strings.push({ ...s, phase: 2 + i * 2.1 });
    group.add(s.line, ...s.bulbs);
  }

  // ---- Plaza floor confetti (instanced quads, catch-light)
  const confettiGeo = new THREE.PlaneGeometry(0.14, 0.09);
  const confetti = new THREE.InstancedMesh(confettiGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 240);
  const dummy = new THREE.Object3D();
  const palette = [0xffd34d, 0xff8ad4, 0x7de3ff, 0x9dffa1, 0xf5f5fa];
  const color = new THREE.Color();
  for (let i = 0; i < 240; i++) {
    const r = Math.sqrt(Math.random()) * 27;
    const a = Math.random() * Math.PI * 2;
    dummy.position.set(Math.cos(a) * r, 0.03 + Math.random() * 0.02, Math.sin(a) * r + 6);
    dummy.rotation.set(-Math.PI / 2 + (Math.random() - 0.5) * 0.4, 0, Math.random() * Math.PI);
    dummy.updateMatrix();
    confetti.setMatrixAt(i, dummy.matrix);
    confetti.setColorAt(i, color.setHex(palette[i % palette.length]));
  }
  confetti.instanceMatrix.needsUpdate = true;
  if (confetti.instanceColor) confetti.instanceColor.needsUpdate = true;
  group.add(confetti);

  // ---- Fireworks: a fixed pool of shells, so a long party never grows memory
  const palettes = [0xffd34d, 0xff8ad4, 0x7de3ff, 0x9dffa1, 0xc084fc, 0xff6b5e];
  const shells: Shell[] = Array.from({ length: quality === 'low' ? 4 : 12 }, () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.2, map: softDot(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    points.frustumCulled = false;
    points.visible = false;
    group.add(points);
    return { points, vel: new Float32Array(SPARKS * 3), t: -1, wait: 0, origin: new THREE.Vector3() };
  });
  let shot = 0;

  const colliders: Collider[] = [-1, 1].map((s) => ({ minX: 7.6 * s - 1.4, maxX: 7.6 * s + 1.4, minZ: 28.6, maxZ: 31.4, topY: 12 }));

  return {
    group,
    colliders,
    launch(around, camYaw, count) {
      let fired = false;
      for (let n = 0; n < count; n++) {
        const s = shells.find((x) => x.t < 0);
        if (!s) break;
        fired = true;
        const a = camYaw + Math.PI + (Math.random() - 0.5) * 1.3;
        const d = 75 + Math.random() * 45;
        s.origin.set(around.x + Math.sin(a) * d, 48 + Math.random() * 24, around.z + Math.cos(a) * d);
        s.t = 0;
        s.wait = n * 0.3;
        const style = shot % 3; // sphere, ring, falling willow
        (s.points.material as THREE.PointsMaterial).color.setHex(palettes[shot++ % palettes.length]);
        for (let i = 0; i < SPARKS; i++) {
          const phi = Math.acos(1 - (2 * (i + 0.5)) / SPARKS);
          const th = i * 2.39996;
          const speed = style === 1 ? 20 : style === 2 ? 11 + (i % 5) * 1.6 : 15 + (i % 3) * 2;
          const flat = style === 1;
          s.vel[i * 3] = (flat ? Math.cos(th) : Math.sin(phi) * Math.cos(th)) * speed;
          s.vel[i * 3 + 1] = (flat ? Math.sin(th) * 0.9 : Math.cos(phi)) * speed + (style === 2 ? 5 : 0);
          s.vel[i * 3 + 2] = flat ? 0 : Math.sin(phi) * Math.sin(th) * speed;
        }
      }
      return fired;
    },
    update(t: number, dt: number) {
      for (const s of shells) {
        if (s.t < 0) continue;
        if (s.wait > 0) { s.wait -= dt; continue; }
        s.t += dt / 2.4;
        s.points.visible = s.t < 1;
        if (s.t >= 1) { s.t = -1; continue; }
        const sec = s.t * 2.4;
        const drag = (1 - Math.exp(-sec * 1.6)) / 1.6;
        const pos = s.points.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < SPARKS; i++) pos.setXYZ(i, s.origin.x + s.vel[i * 3] * drag, s.origin.y + s.vel[i * 3 + 1] * drag - 2.6 * sec * sec, s.origin.z + s.vel[i * 3 + 2] * drag);
        pos.needsUpdate = true;
        (s.points.material as THREE.PointsMaterial).opacity = Math.min(1, (1 - s.t) * 1.7);
      }
      // Lantern sway — position bob + bulb shimmer
      for (const s of strings) {
        for (let i = 0; i < s.bulbs.length; i++) {
          const bulb = s.bulbs[i];
          bulb.position.y += Math.sin(t * 1.6 + s.phase + i * 0.55) * 0.0022;
          const pulse = 0.82 + Math.sin(t * 2.3 + i * 1.3 + s.phase) * 0.22;
          bulb.scale.setScalar(pulse);
        }
      }
      crest.position.y = 13.6 + Math.sin(t * 0.9) * 0.06;
    },
  };
}
