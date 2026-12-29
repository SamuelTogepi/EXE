import * as THREE from 'three';
import { Character, makeCharacter } from './Characters';
import { addBuildings, addTrees, BuildingXf, CityUniforms } from './CityVisuals';
import { dressPlaza, dressRelay, dressSkyway, dressSpire } from './Landmarks';
import { cyl, PartBuilder, toonGradient, toonMat } from './ToonKit';

export interface Collider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  bottomY?: number;
}

export type NpcId = 'kira' | 'pike' | 'gus';

export interface WorldObject {
  kind: 'crystal' | 'orb' | 'lore' | 'sigil' | 'anchor' | 'checkpoint' | 'plasma' | 'civilian' | 'npc' | 'ring_start' | 'pylon' | 'gate';
  id: string;
  pos: THREE.Vector3;
  mesh: THREE.Object3D;
  activated: boolean;
  label?: string;
  loreText?: string;
  value?: number;
  npc?: NpcId;
  respawnT?: number;
  discovered?: boolean;
}

export interface RingDef {
  pos: THREE.Vector3;
  mesh: THREE.Mesh;
}

export interface WorldData {
  colliders: Collider[];
  objects: WorldObject[];
  enemySpawns: Array<{ kind: 'skirmisher' | 'sentinel' | 'warden' | 'wisp' | 'brute'; x: number; z: number }>;
  breachSpots: THREE.Vector3[];
  rings: RingDef[];
  vexSpawn: THREE.Vector3;
  corvusSpawn: THREE.Vector3;
  playerSpawn: THREE.Vector3;
  bounds: number;
  lampMat: THREE.MeshStandardMaterial;
  city: CityUniforms;
  npcs: Map<string, Character>;
}

export const WORLD_HALF = 230;
/** Road centerlines (both axes) — buildings are generated between them. */
export const ROADS = Array.from({ length: 13 }, (_, k) => -181 + 34 * k);

/** Cel-shaded prop material (PBR-only options from callers are ignored). */
function std(color: number, opts: { emissive?: number; emissiveIntensity?: number; roughness?: number; metalness?: number } = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 1 });
}

function makeGroundTexture(): THREE.CanvasTexture {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  // Sidewalk / block base
  g.fillStyle = '#8d9abb';
  g.fillRect(0, 0, S, S);
  // Subtle paving grid
  g.strokeStyle = 'rgba(40,52,92,0.22)';
  g.lineWidth = 1;
  for (let i = 0; i < S; i += 16) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke();
  }
  const half = 23;
  const centers = [0, 256, 512, 768, 1024];
  // Asphalt roads
  g.fillStyle = '#3d4866';
  for (const cpos of centers) {
    g.fillRect(cpos - half, 0, half * 2, S);
    g.fillRect(0, cpos - half, S, half * 2);
  }
  // Curbs
  g.fillStyle = '#dfe7f7';
  for (const cpos of centers) {
    g.fillRect(cpos - half - 2, 0, 2, S);
    g.fillRect(cpos + half, 0, 2, S);
    g.fillRect(0, cpos - half - 2, S, 2);
    g.fillRect(0, cpos + half, S, 2);
  }
  // Glowing Aethergrid dashed centerlines
  g.strokeStyle = '#4fd6ff';
  g.lineWidth = 3;
  g.setLineDash([22, 18]);
  for (const cpos of centers) {
    g.beginPath(); g.moveTo(cpos, 0); g.lineTo(cpos, S); g.stroke();
    g.beginPath(); g.moveTo(0, cpos); g.lineTo(S, cpos); g.stroke();
  }
  g.setLineDash([]);
  // Crosswalk stripes + intersection pads
  for (const cx of centers) {
    for (const cy of centers) {
      g.fillStyle = '#3d4866';
      g.fillRect(cx - half, cy - half, half * 2, half * 2);
      g.fillStyle = 'rgba(244,248,255,0.85)';
      for (let s = -half + 4; s < half - 2; s += 8) {
        g.fillRect(cx + s, cy - half - 14, 4, 10);
        g.fillRect(cx + s, cy + half + 4, 4, 10);
        g.fillRect(cx - half - 14, cy + s, 10, 4);
        g.fillRect(cx + half + 4, cy + s, 10, 4);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const R = 540 / 136; // one texture tile = 4 city blocks (136 units)
  tex.repeat.set(R, R);
  tex.offset.set(-21 / 136, -9 / 136); // align texture roads with ROADS centerlines
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }
const RESERVED_RECTS: Rect[] = [
  { minX: -100, maxX: 100, minZ: -182, maxZ: -114 }, // Skyway Overpass
  { minX: 98, maxX: 205, minZ: -62, maxZ: 62 }, // Sunken Relay
];
const RESERVED_CIRCLES: Array<[number, number, number]> = [
  [0, 0, 36], // Aether Plaza
  [0, -105, 38], // Fracture Spire
];

function rectBlocked(r: Rect): boolean {
  for (const z of RESERVED_RECTS) {
    if (r.maxX > z.minX && r.minX < z.maxX && r.maxZ > z.minZ && r.minZ < z.maxZ) return true;
  }
  for (const [cx, cz, rad] of RESERVED_CIRCLES) {
    const nx = THREE.MathUtils.clamp(cx, r.minX, r.maxX);
    const nz = THREE.MathUtils.clamp(cz, r.minZ, r.maxZ);
    if (Math.hypot(nx - cx, nz - cz) < rad) return true;
  }
  return false;
}

export function buildWorld(scene: THREE.Object3D, quality: 'low' | 'medium' | 'high'): WorldData {
  const colliders: Collider[] = [];
  const objects: WorldObject[] = [];
  const npcs = new Map<string, Character>();
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // ---------- Ground ----------
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(540, 540),
    new THREE.MeshLambertMaterial({ map: makeGroundTexture() })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Border walls (energy fence)
  const wallMat = std(0x0e2a4d, { emissive: 0x0a3a66, emissiveIntensity: 0.8 });
  const mkWall = (x: number, z: number, w: number, d: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 8, d), wallMat);
    m.position.set(x, 4, z);
    scene.add(m);
  };
  const B = WORLD_HALF;
  mkWall(0, -B - 3, B * 2 + 12, 2);
  mkWall(0, B + 3, B * 2 + 12, 2);
  mkWall(-B - 3, 0, 2, B * 2 + 12);
  mkWall(B + 3, 0, 2, B * 2 + 12);

  // ---------- Buildings (instanced) ----------
  const buildingXf: BuildingXf[] = [];
  const parks: Array<{ x: number; z: number; w: number; d: number }> = [];
  const palette = [0xdfe6f5, 0xf2c9a8, 0x9fb6e0, 0xc4b2e8, 0xf0dfc0, 0x8fc7d6, 0xe59f94, 0x7f8fc4, 0xb9d9c6];

  for (let k = 0; k <= 12; k++) {
    for (let l = 0; l <= 12; l++) {
      const gx = -210 + 34 * k;
      const gz = -210 + 34 * l;
      const cx = gx + 8 + rand() * 8;
      const cz = gz + 8 + rand() * 8;
      const w = 14 + rand() * 6;
      const d = 14 + rand() * 6;
      const rect = { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 };
      if (rectBlocked(rect)) { rand(); rand(); continue; }
      if (rand() < 0.16) {
        parks.push({ x: cx, z: cz, w, d });
        continue;
      }
      const central = Math.abs(cx) < 120 && Math.abs(cz) < 120;
      const h = central ? 18 + rand() * 30 : 10 + rand() * 18;
      buildingXf.push({ x: cx, z: cz, w, d, h, color: new THREE.Color(palette[Math.floor(rand() * palette.length)]) });
      colliders.push({ ...rect, topY: h });
    }
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const city = addBuildings(scene, buildingXf, colliders, quality);

  // ---------- Parks ----------
  const grassMat = std(0x63c178);
  const treeSpots: Array<[number, number]> = [];
  for (const p of parks) {
    const grass = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.12, p.d), grassMat);
    grass.position.set(p.x, 0.06, p.z);
    grass.receiveShadow = true;
    scene.add(grass);
    for (let t = 0; t < 4; t++) treeSpots.push([p.x + (rand() - 0.5) * (p.w - 3), p.z + (rand() - 0.5) * (p.d - 3)]);
  }
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2; // offset so no trunk blocks the N/S/E/W plaza entrances
    treeSpots.push([Math.cos(a) * 27, Math.sin(a) * 27]);
  }
  treeSpots.forEach(([x, z]) => colliders.push({ minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.4, maxZ: z + 0.4, topY: 2.4 }));
  addTrees(scene, treeSpots, quality);

  // ---------- Street lamps (at intersections) ----------
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.2 });
  const lampSpots: Array<[number, number]> = [];
  ROADS.forEach((rx, a) => ROADS.forEach((rz, b) => {
    if ((a + b) % 2 !== 0) return;
    const x = rx + 3.6;
    const z = rz + 3.6;
    if (rectBlocked({ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5 })) return;
    lampSpots.push([x, z]);
  }));
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.14, 5.4, 6), std(0x5d6c98), lampSpots.length);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 8, 8), lampMat, lampSpots.length);
  lampSpots.forEach(([x, z], i) => {
    m4.compose(new THREE.Vector3(x, 2.7, z), q, new THREE.Vector3(1, 1, 1));
    poles.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(x, 5.5, z), q, new THREE.Vector3(1, 1, 1));
    heads.setMatrixAt(i, m4);
  });
  scene.add(poles, heads);

  // ---------- Fracture Spire ----------
  const spireGroup = new THREE.Group();
  spireGroup.position.set(0, 0, -105);
  const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(7, 8.4, 6, 8), std(0x5a2fa8)); // visual fits inside its ±8.5 collider
  spireBase.position.y = 3;
  spireBase.castShadow = true;
  spireGroup.add(spireBase);
  const spireTower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 5, 46, 8), std(0x6a35c4, { emissive: 0x1e0838 }));
  spireTower.position.y = 29;
  spireTower.castShadow = true;
  spireGroup.add(spireTower);
  const spireCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(4), new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xa21caf, emissiveIntensity: 1.4 }));
  spireCrystal.position.y = 57;
  spireCrystal.name = 'spireCrystal';
  spireGroup.add(spireCrystal);
  const segMat = std(0x6a3cc0, { emissive: 0x160828 });
  for (let i = 0; i < 16; i++) {
    if (i % 4 === 0) continue; // four entrances
    const a = (i / 16) * Math.PI * 2;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(9.5, 5, 1.6), segMat);
    seg.position.set(Math.cos(a) * 30, 2.5, Math.sin(a) * 30);
    seg.rotation.y = -a + Math.PI / 2;
    seg.castShadow = true;
    spireGroup.add(seg);
    for (let s = -1.5; s <= 1.5; s += 1) {
      const px = Math.cos(a) * 30 + Math.cos(a + Math.PI / 2) * s * 3;
      const pz = -105 + Math.sin(a) * 30 + Math.sin(a + Math.PI / 2) * s * 3;
      colliders.push({ minX: px - 1.3, maxX: px + 1.3, minZ: pz - 1.3, maxZ: pz + 1.3, topY: 5 });
    }
  }
  scene.add(spireGroup);
  colliders.push({ minX: -8.5, maxX: 8.5, minZ: -113.5, maxZ: -96.5, topY: 6 });
  const arenaPad = new THREE.Mesh(new THREE.CylinderGeometry(29, 29, 0.2, 32), std(0x9c7fe0, { emissive: 0x1a0a30, emissiveIntensity: 1 }));
  arenaPad.position.set(0, 0.1, -105);
  arenaPad.receiveShadow = true;
  scene.add(arenaPad);
  dressSpire(scene).name = 'spireOrbit';

  // ---------- Skyway Overpass + functional stairs ----------
  const skywayMat = std(0x6f8fd0);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(150, 1.2, 14), skywayMat);
  deck.position.set(0, 10.4, -160);
  deck.castShadow = true;
  deck.receiveShadow = true;
  scene.add(deck);
  dressSkyway(scene);
  colliders.push({ minX: -75, maxX: 75, minZ: -167, maxZ: -153, topY: 11, bottomY: 9.8 });
  const railMat = std(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 0.9 });
  [-166.8, -153.2].forEach((z) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(150, 0.3, 0.3), railMat);
    rail.position.set(0, 12, z);
    scene.add(rail);
  });
  for (let x = -60; x <= 60; x += 30) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(3.5, 10, 3.5), std(0x4a62a0));
    p.position.set(x, 5, -160);
    p.castShadow = true;
    scene.add(p);
    colliders.push({ minX: x - 1.75, maxX: x + 1.75, minZ: -161.75, maxZ: -158.25, topY: 9.8 });
  }
  const STEPS = 18;
  const stairMesh = new THREE.InstancedMesh(unitBox, skywayMat, STEPS * 2);
  let si = 0;
  [[-75, -67], [67, 75]].forEach(([x0, x1]) => {
    for (let k = 1; k <= STEPS; k++) {
      const top = (11 / STEPS) * k;
      const z0 = -153 + (STEPS - k) * 1.6;
      m4.compose(new THREE.Vector3((x0 + x1) / 2, top / 2, z0 + 0.8), q, new THREE.Vector3(x1 - x0, top, 1.6));
      stairMesh.setMatrixAt(si++, m4);
      colliders.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z0 + 1.6, topY: top });
    }
  });
  stairMesh.castShadow = true;
  stairMesh.receiveShadow = true;
  scene.add(stairMesh);

  // ---------- Sunken Relay ----------
  const relayFloor = new THREE.Mesh(new THREE.BoxGeometry(96, 0.2, 116), std(0x4f9c98));
  relayFloor.position.set(152, 0.1, 0);
  relayFloor.receiveShadow = true;
  scene.add(relayFloor);
  const machinery: Array<[number, number, number, number]> = [
    [132, -32, 12, 9], [168, -44, 16, 13], [186, 10, 14, 16], [132, 38, 14, 11], [174, 44, 12, 9], [190, -20, 10, 7],
  ];
  dressRelay(scene, machinery);
  for (const [x, z, w, h] of machinery) colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - w / 2, maxZ: z + w / 2, topY: h });
  const plasmaSpots: Array<[number, number]> = [[152, -10], [156, 22], [120, 4]];
  plasmaSpots.forEach(([x, z], i) => {
    const pool = new THREE.Mesh(new THREE.CircleGeometry(8, 24), new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0x9f1239, emissiveIntensity: 1 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, 0.3, z);
    scene.add(pool);
    objects.push({ kind: 'plasma', id: `plasma_${i}`, pos: new THREE.Vector3(x, 0.25, z), mesh: pool, activated: false });
  });

  // ---------- Aether Plaza fountain ----------
  dressPlaza(scene);
  colliders.push({ minX: -6, maxX: 6, minZ: -6, maxZ: 6, topY: 1.6 });
  const fountainTop = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12), new THREE.MeshStandardMaterial({ color: 0x94eed8, emissive: 0x38bdf8, emissiveIntensity: 1.2 }));
  fountainTop.position.set(0, 5.6, 0);
  fountainTop.scale.setScalar(0.62);
  fountainTop.name = 'fountainTop';
  scene.add(fountainTop);

  // ---------- Interactives ----------
  const addObject = (o: WorldObject) => {
    o.mesh.position.copy(o.pos);
    scene.add(o.mesh);
    objects.push(o);
  };
  const R = ROADS;

  // Rooftop reward spots: tallest building near midtown center
  const roofTargets = [...buildingXf].sort((a, b) => Math.hypot(a.x - 45, a.z + 25) - Math.hypot(b.x - 45, b.z + 25)).slice(0, 2);
  const roofLore = [...buildingXf].sort((a, b) => Math.hypot(a.x + 60, a.z - 60) - Math.hypot(b.x + 60, b.z - 60))[0];

  const crystalGeo = new THREE.OctahedronGeometry(0.9);
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.4 });
  const crystalSpots: Array<[number, number, number]> = [
    [R[6], 2, R[6]], [R[4], 2, R[7]], [R[7], 2, R[4]], [R[3], 2, R[5]], [R[8], 2, R[8]],
    [R[2], 2, R[8]], [0, 12.6, -160], [125, 2, -48], [R[1], 2, R[2]], [R[7], 2, R[9]],
  ];
  roofTargets.forEach((b) => crystalSpots.push([b.x, b.h + 1.6, b.z]));
  crystalSpots.forEach(([x, y, z], i) => {
    addObject({ kind: 'crystal', id: `crystal_${i}`, pos: new THREE.Vector3(x, y, z), mesh: new THREE.Mesh(crystalGeo, crystalMat), activated: false, value: 2200 });
  });

  const orbGeo = new THREE.SphereGeometry(0.7, 12, 10);
  const orbMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 1.3 });
  [[-14, 2, -14], [R[6], 2, R[5]], [R[4], 2, R[8]], [R[8], 2, R[5]], [140, 2, 0], [-40, 12.4, -160], [R[2], 2, R[3]], [R[9], 2, R[10]]].forEach(([x, y, z], i) => {
    addObject({ kind: 'orb', id: `orb_${i}`, pos: new THREE.Vector3(x, y, z), mesh: new THREE.Mesh(orbGeo, orbMat), activated: false, value: 40 });
  });

  const loreGeo = new THREE.BoxGeometry(1.1, 1.5, 0.25);
  const loreMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 1 });
  const loreSpots: Array<[number, number, number, string, string]> = [
    [R[6], 2, R[4], 'Grid Log #01', 'Halcyon Transit noticed rhythmic Seam pulses beneath the Plaza three nights before the breach.'],
    [R[3], 2, R[6], 'Vex Echo #02', '“Order is simply chaos that has learned to hold still.” — Recorded resonance of Vex inside the Relay.'],
    [20, 12.6, -158, 'Skyway Manifest', 'The Skyway Overpass was built directly over the widest Seam fault. Someone is siphoning it from below.'],
    [150, 2, 50, 'Relay B Warning', 'Plasma pools here are unstable Seam runoff. Arctic Breath can freeze them solid.'],
    [-44, 2, -105, 'Spire Survey', 'Fracture Spire was officially a "weather station." Twelve years ago it was the emergency Seam seal.'],
    [R[9], 2, R[9], 'Harborlight Flyer', '“Seen a blue phantom with a cape? Free noodles for a photo!” — Harborlight Market noodle stand.'],
    [roofLore.x, roofLore.h + 1.6, roofLore.z, 'Rooftop Journal', 'Corvus Vale’s patrol notes: "Twelve years. The blue one appeared the night the Seam closed. Coincidence? No."'],
  ];
  loreSpots.forEach(([x, y, z, label, text], i) => {
    addObject({ kind: 'lore', id: `lore_${i}`, pos: new THREE.Vector3(x, y, z), mesh: new THREE.Mesh(loreGeo, loreMat), activated: false, label, loreText: text });
  });

  const sigilBaseGeo = new THREE.CylinderGeometry(1.1, 1.4, 5, 8);
  const sigilTopGeo = new THREE.OctahedronGeometry(0.85);
  const sigilSpots: Array<[number, number]> = [[R[4], R[3]], [R[7], R[5]], [R[2], R[6]]];
  sigilSpots.forEach(([x, z], i) => {
    const grp = new THREE.Group();
    const base = new THREE.Mesh(sigilBaseGeo, std(0x8a5a86));
    base.position.y = 2.5;
    base.castShadow = true;
    const top = new THREE.Mesh(sigilTopGeo, new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xdb2777, emissiveIntensity: 1.3 }));
    top.position.y = 5.8;
    grp.add(base, top);
    addObject({ kind: 'sigil', id: `sigil_${i}`, pos: new THREE.Vector3(x, 0, z), mesh: grp, activated: false, label: `Sigil Pillar ${i + 1}` });
    colliders.push({ minX: x - 1.2, maxX: x + 1.2, minZ: z - 1.2, maxZ: z + 1.2, topY: 5 });
  });

  const ringGeo = new THREE.TorusGeometry(1.6, 0.18, 10, 24);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 1.2 });
  const anchorSpots: Array<[number, number, number]> = [
    [R[5], 9, R[4]], [R[4], 8, R[5]], [R[7], 8, R[7]], [0, 17, -176], [125, 8, 0], [R[3], 9, R[3]],
    [-70, 15, -140], [70, 15, -140], [R[8], 10, R[6]], [R[5], 10, R[8]],
  ];
  anchorSpots.forEach(([x, y, z], i) => {
    addObject({ kind: 'anchor', id: `anchor_${i}`, pos: new THREE.Vector3(x, y, z), mesh: new THREE.Mesh(ringGeo, ringMat), activated: false, label: 'Chain Anchor' });
  });

  const chkGeo = new THREE.CylinderGeometry(0.5, 0.7, 3.4, 8);
  const chkSpots: Array<[number, number, string]> = [
    [14, -16, 'Aether Plaza'], [20, -74, 'Spire Approach'], [112, -6, 'Sunken Relay'], [R[6], R[10], 'Harborlight Market'], [R[1], R[5], 'Old Halcyon Rows'], [-80, -140, 'Skyway West Stairs'],
  ];
  chkSpots.forEach(([x, z, label], i) => {
    const grp = new THREE.Group();
    const pole = new THREE.Mesh(chkGeo, std(0x4c5a86));
    pole.position.y = 1.7;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.5 }));
    beacon.position.y = 3.8;
    beacon.name = 'beacon';
    grp.add(pole, beacon);
    addObject({ kind: 'checkpoint', id: `chk_${i}`, pos: new THREE.Vector3(x, 0, z), mesh: grp, activated: false, label });
  });

  // NPCs
  const npcSpots: Array<[NpcId, number, number, number, string]> = [
    ['pike', 9, 14, Math.PI, 'Dr. Orson Pike'],
    ['kira', 112, 16, -Math.PI / 2, 'Kira Vance'],
    ['gus', R[3], R[7] + 3, 0, 'Gus the Pigeon'],
  ];
  npcSpots.forEach(([npc, x, z, rot, label]) => {
    const char = makeCharacter(npc);
    const mesh = char.group;
    npcs.set(`npc_${npc}`, char);
    mesh.rotation.y = rot;
    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 1.5 }));
    marker.position.y = npc === 'gus' ? 1.5 : 2.6;
    marker.name = 'npcMarker';
    mesh.add(marker);
    addObject({ kind: 'npc', id: `npc_${npc}`, npc, pos: new THREE.Vector3(x, 0, z), mesh, activated: false, label });
    colliders.push({ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5, topY: 2.2 });
  });

  // Trapped civilians (rift cocoons — revealed by Soul Perception)
  const cocoonGeo = new THREE.IcosahedronGeometry(1.3, 1);
  const civSpots: Array<[number, number]> = [[R[1], R[7]], [R[8], R[3]], [R[5], R[10]], [R[10], R[2]], [R[0], R[1]], [R[9], R[11]]];
  civSpots.forEach(([x, z], i) => {
    const grp = new THREE.Group();
    const cocoon = new THREE.Mesh(cocoonGeo, new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.9, transparent: true, opacity: 0.6, flatShading: true }));
    cocoon.position.y = 1.4;
    const person = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.9, 4, 8), std(0xf97316));
    person.position.y = 1.3;
    grp.add(person, cocoon);
    grp.visible = false;
    addObject({ kind: 'civilian', id: `civ_${i}`, pos: new THREE.Vector3(x, 0, z), mesh: grp, activated: false, label: 'Trapped Citizen', discovered: false });
  });

  // Dead Aethergrid pylons in Old Halcyon Rows (restarted with Volt)
  const pylonSpots: Array<[number, number]> = [[R[1], R[4]], [R[0], R[7]], [R[2], R[9]]];
  pylonSpots.forEach(([x, z], i) => {
    const b = new PartBuilder()
      .add(cyl(1.5, 1.9, 0.7, 8), 0x5d6c98, { p: [0, 0.35, 0] }).add(cyl(0.45, 0.8, 5.4, 8), 0x8fa0d0, { p: [0, 3.3, 0] })
      .add(cyl(1.25, 1.25, 0.3, 14), 0xffc21a, { p: [0, 4.2, 0] }).add(cyl(1.05, 1.05, 0.3, 14), 0xffc21a, { p: [0, 4.9, 0] }).add(cyl(0.85, 0.85, 0.3, 14), 0xffc21a, { p: [0, 5.6, 0] });
    const mesh = b.build(toonMat(), 0.04);
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), new THREE.MeshBasicMaterial({ color: 0x39415f }));
    orb.position.y = 6.7;
    orb.name = 'orb';
    mesh.add(orb);
    addObject({ kind: 'pylon', id: `pylon_${i}`, pos: new THREE.Vector3(x, 0, z), mesh, activated: false, label: `Grid Pylon ${i + 1}` });
    colliders.push({ minX: x - 1.1, maxX: x + 1.1, minZ: z - 1.1, maxZ: z + 1.1, topY: 6 });
  });

  // Rift gate into the Veil (appears once Pike's Anchor is built)
  const gate = new THREE.Group();
  const gateRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.24, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffc84a }));
  const gateCore = new THREE.Mesh(new THREE.CircleGeometry(2.5, 40), new THREE.MeshBasicMaterial({ color: 0xd45be8, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  gateRing.position.y = gateCore.position.y = 2.9;
  gateRing.name = 'gateRing';
  gate.add(gateRing, gateCore);
  gate.visible = false;
  addObject({ kind: 'gate', id: 'gate', pos: new THREE.Vector3(-12, 0, -11), mesh: gate, activated: false, label: 'Rift Gate' });

  // Skyring Run start beacon
  const ringStart = new THREE.Group();
  const rsBase = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 0.5, 16), std(0x4c5a86));
  rsBase.position.y = 0.25;
  const rsRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 8, 24), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 1.5 }));
  rsRing.position.y = 1.6;
  rsRing.name = 'rsRing';
  ringStart.add(rsBase, rsRing);
  addObject({ kind: 'ring_start', id: 'ring_start', pos: new THREE.Vector3(-13, 0, 17), mesh: ringStart, activated: false, label: 'Skyring Run' });

  const courseRingGeo = new THREE.TorusGeometry(2.8, 0.28, 10, 32);
  const coursePts: Array<[number, number, number]> = [
    [R[5], 5, -20], [R[5], 9, R[4]], [R[6], 12, R[4]], [R[6], 15, R[5]], [R[7], 12, R[5]], [R[7], 9, R[6]], [R[6], 6, R[6]], [-6, 4, 22],
  ];
  const rings: RingDef[] = coursePts.map(([x, y, z], i) => {
    const mesh = new THREE.Mesh(courseRingGeo, new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 1.3, transparent: true, opacity: 0.9 }));
    mesh.position.set(x, y, z);
    const next = coursePts[Math.min(i + 1, coursePts.length - 1)];
    const prev = coursePts[Math.max(i - 1, 0)];
    const dir = new THREE.Vector3(next[0] - prev[0], 0, next[2] - prev[2]);
    mesh.rotation.y = Math.atan2(dir.x, dir.z);
    mesh.visible = false;
    scene.add(mesh);
    return { pos: new THREE.Vector3(x, y, z), mesh };
  });

  const enemySpawns: WorldData['enemySpawns'] = [
    { kind: 'skirmisher', x: 16, z: 10 }, { kind: 'skirmisher', x: -18, z: -8 },
    { kind: 'sentinel', x: 8, z: -22 }, { kind: 'wisp', x: -12, z: 26 },
    { kind: 'skirmisher', x: 22, z: -4 }, { kind: 'skirmisher', x: -6, z: 20 },
    { kind: 'skirmisher', x: R[4], z: R[3] }, { kind: 'sentinel', x: R[7], z: R[4] },
    { kind: 'warden', x: 20, z: -64 }, { kind: 'wisp', x: R[3], z: -125 },
    { kind: 'skirmisher', x: 128, z: 18 }, { kind: 'warden', x: 150, z: -28 },
    { kind: 'sentinel', x: 140, z: 46 }, { kind: 'wisp', x: 108, z: -20 },
    { kind: 'skirmisher', x: R[2], z: R[8] }, { kind: 'sentinel', x: R[8], z: R[9] },
    { kind: 'warden', x: R[5], z: R[10] }, { kind: 'skirmisher', x: R[9], z: R[2] },
    { kind: 'wisp', x: R[1], z: R[4] }, { kind: 'sentinel', x: R[10], z: R[7] },
    { kind: 'brute', x: -24, z: -66 }, { kind: 'brute', x: 172, z: 0 }, { kind: 'brute', x: R[2], z: R[10] },
  ];

  const breachSpots = [
    [R[3], R[4]], [R[8], R[6]], [R[6], R[8]], [R[2], R[3]], [R[7], R[2]], [R[1], R[9]], [R[10], R[10]], [R[4], R[11]],
  ].map(([x, z]) => new THREE.Vector3(x, 0, z));

  return {
    colliders,
    objects,
    enemySpawns,
    breachSpots,
    rings,
    vexSpawn: new THREE.Vector3(0, 0, -118),
    corvusSpawn: new THREE.Vector3(30, 11, -160),
    playerSpawn: new THREE.Vector3(0, 0, 30),
    bounds: WORLD_HALF,
    lampMat,
    city,
    npcs,
  };
}

export function districtAt(x: number, z: number): string {
  if (Math.hypot(x, z + 105) < 34) return 'Fracture Spire';
  if (z < -116 && Math.abs(x) < 100) return 'Skyway Overpass';
  if (x > 98 && Math.abs(z) < 62) return 'Sunken Relay';
  if (Math.hypot(x, z) < 36) return 'Aether Plaza';
  if (x < -60) return 'Old Halcyon Rows';
  if (z > 60) return 'Harborlight Market';
  return 'Midtown Grid';
}
