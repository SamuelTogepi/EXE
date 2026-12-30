import * as THREE from 'three';
import { Character, makeCharacter } from './Characters';
import { addBuildings, addDistantCity, addTrees, BuildingXf, CityUniforms } from './CityVisuals';
import { makeFenceMaterial, makePlasmaMaterial, poolGeometry } from './EnergyMaterials';
import { addFacadeDetails } from './Facades';
import { GroundUniforms, makeGroundMaterial } from './GroundMaterial';
import { Sector, SectorBaker } from './Sectors';
import { addStreetProps, StreetLights } from './StreetProps';
import { dressHarbor, dressPlaza, dressRelay, dressRows, dressSkyway, dressSpire, dressTwinCircuit } from './Landmarks';
import { cone, cyl, lathe, PartBuilder, ring, toonGradient, toonMat } from './ToonKit';

export interface Collider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  bottomY?: number;
}

export type NpcId = 'kira' | 'pike' | 'gus' | 'lan';

export interface WorldObject {
  kind: 'crystal' | 'orb' | 'lore' | 'sigil' | 'anchor' | 'checkpoint' | 'plasma' | 'civilian' | 'npc' | 'ring_start' | 'pylon' | 'gate' | 'stand';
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
  ground: GroundUniforms;
  streetLights: StreetLights;
  sectors: Sector[];
  /** Clear rooftop centres within reach of Harborlight, for deliveries. */
  rooftops: THREE.Vector3[];
  dropPad: THREE.Group;
  npcs: Map<string, Character>;
}

export const WORLD_HALF = 230;
/** Road centerlines (both axes) — buildings are generated between them. */
export const ROADS = Array.from({ length: 13 }, (_, k) => -181 + 34 * k);

/** Cel-shaded prop material (PBR-only options from callers are ignored). */
function std(color: number, opts: { emissive?: number; emissiveIntensity?: number; roughness?: number; metalness?: number } = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.emissiveIntensity ?? 1 });
}

interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }
const RESERVED_RECTS: Rect[] = [
  { minX: -100, maxX: 100, minZ: -182, maxZ: -114 }, // Skyway Overpass
  { minX: 98, maxX: 205, minZ: -62, maxZ: 62 }, // Sunken Relay
  { minX: -9, maxX: 55, minZ: 93, maxZ: 157 }, // Harborlight Market deck
  { minX: -108, maxX: -84, minZ: 96, maxZ: 120 }, // Twin Circuit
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
  const { material: groundMat, uniforms: groundUniforms } = makeGroundMaterial(quality);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1040, 1040), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // City limits: an energy fence strung between pylons
  const B = WORLD_HALF;
  const fenceMat = makeFenceMaterial();
  const fenceBaker = new SectorBaker(120);
  const fencePost = new PartBuilder().add(new THREE.BoxGeometry(1.1, 9.4, 1.1), 0x33406a, { p: [0, 4.7, 0] }).add(new THREE.BoxGeometry(1.7, 0.7, 1.7), 0x4a5a8a, { p: [0, 0.35, 0] }).add(new THREE.BoxGeometry(1.5, 0.5, 1.5), 0xffc21a, { p: [0, 9.6, 0] })
    .add(new THREE.OctahedronGeometry(0.62), 0x7defff, { p: [0, 10.7, 0], s: [1, 1.5, 1], glow: true }).pair(() => new THREE.BoxGeometry(0.06, 7.6, 0.24), 0x5fe4ff, { p: [0.56, 4.7, 0], glow: true, flat: true }).build(toonMat(), 0.05);
  for (const [x, z, ry] of [[0, -B - 3, 0], [0, B + 3, 0], [-B - 3, 0, Math.PI / 2], [B + 3, 0, Math.PI / 2]] as Array<[number, number, number]>) {
    const field = new THREE.Mesh(new THREE.PlaneGeometry(B * 2 + 8, 16), fenceMat);
    field.position.set(x, 8, z);
    field.rotation.y = ry;
    field.renderOrder = 3;
    scene.add(field);
    for (let i = 0; i <= 18; i++) {
      const s = -B - 3 + (i / 18) * (B * 2 + 6);
      if (ry && (i === 0 || i === 18)) continue; // corners are shared
      fenceBaker.add(fencePost, new THREE.Matrix4().makeTranslation(ry ? x : s, 0, ry ? s : z));
    }
  }
  const fenceSectors = fenceBaker.build(scene, 260, false);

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
  const { shopfronts, sectors: facadeSectors } = addFacadeDetails(scene, buildingXf, quality);
  if (quality !== 'low') addDistantCity(scene, city, WORLD_HALF, palette);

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
  const treeSectors = addTrees(scene, treeSpots, quality);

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
  for (let i = 0; i < 16; i++) {
    if (i % 4 === 0) continue; // four entrances
    const a = (i / 16) * Math.PI * 2;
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
  const plasmaMat = makePlasmaMaterial();
  plasmaSpots.forEach(([x, z], i) => {
    const pool = new THREE.Mesh(poolGeometry(), plasmaMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, 0.3, z);
    scene.add(pool);
    objects.push({ kind: 'plasma', id: `plasma_${i}`, pos: new THREE.Vector3(x, 0.25, z), mesh: pool, activated: false });
  });

  // ---------- Aether Plaza fountain ----------
  dressPlaza(scene);
  const harbor = dressHarbor(scene);
  colliders.push(...harbor.solids, ...dressRows(scene), ...dressTwinCircuit(scene));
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

  // Pickups: one shared prototype each, cloned per spot
  const crystalProto = new PartBuilder()
    .add(new THREE.OctahedronGeometry(0.62), 0x5fd0ff, { s: [0.72, 1.5, 0.72] }).add(new THREE.OctahedronGeometry(0.3), 0xe8fbff, { s: [0.7, 1.7, 0.7], glow: true, flat: true })
    .add(new THREE.OctahedronGeometry(0.32), 0x2f9bff, { p: [0.5, -0.32, 0.12], s: [0.7, 1.4, 0.7], r: [0, 0, -0.42] }).add(new THREE.OctahedronGeometry(0.28), 0x8fe4ff, { p: [-0.46, -0.36, -0.1], s: [0.7, 1.4, 0.7], r: [0, 0, 0.46] })
    .add(ring(0.86, 0.03), 0x9fefff, { p: [0, -0.1, 0], r: [Math.PI / 2 - 0.25, 0.2, 0], glow: true, flat: true }).build(toonMat(), 0.035);
  const crystalSpots: Array<[number, number, number]> = [
    [R[6], 2, R[6]], [R[4], 2, R[7]], [R[7], 2, R[4]], [R[3], 2, R[5]], [R[8], 2, R[8]],
    [R[2], 2, R[8]], [0, 12.6, -160], [125, 2, -48], [R[1], 2, R[2]], [R[7], 2, R[9]],
  ];
  roofTargets.forEach((b) => crystalSpots.push([b.x, b.h + 1.6, b.z]));
  crystalSpots.forEach(([x, y, z], i) => {
    addObject({ kind: 'crystal', id: `crystal_${i}`, pos: new THREE.Vector3(x, y, z), mesh: crystalProto.clone(), activated: false, value: 2200 });
  });

  const orbProto = new PartBuilder()
    .add(new THREE.BoxGeometry(0.34, 0.92, 0.3), 0x3fe0a0, {}).add(new THREE.BoxGeometry(0.92, 0.34, 0.3), 0x3fe0a0, {}).add(new THREE.BoxGeometry(0.16, 0.66, 0.34), 0xeafff5, { glow: true, flat: true }).add(new THREE.BoxGeometry(0.66, 0.16, 0.34), 0xeafff5, { glow: true, flat: true })
    .add(ring(0.8, 0.035), 0x7dffc8, { r: [0.35, 0, 0], glow: true, flat: true }).build(toonMat(), 0.035);
  [[-14, 2, -14], [R[6], 2, R[5]], [R[4], 2, R[8]], [R[8], 2, R[5]], [140, 2, 0], [-40, 12.4, -160], [R[2], 2, R[3]], [R[9], 2, R[10]]].forEach(([x, y, z], i) => {
    addObject({ kind: 'orb', id: `orb_${i}`, pos: new THREE.Vector3(x, y, z), mesh: orbProto.clone(), activated: false, value: 40 });
  });

  const tablet = new PartBuilder().add(new THREE.BoxGeometry(0.92, 1.26, 0.13), 0xf0a63a, {}).add(new THREE.BoxGeometry(0.78, 1.1, 0.15), 0x3a2140, { flat: true }).add(new THREE.OctahedronGeometry(0.11), 0xfff1c4, { p: [0, 0.76, 0], s: [1, 1.4, 1], glow: true });
  for (const z of [0.08, -0.08]) [0.62, 0.46, 0.58, 0.34, 0.5].forEach((w, i) => tablet.add(new THREE.BoxGeometry(w, 0.055, 0.012), i === 0 ? 0xffd97a : 0xffb347, { p: [(w - 0.62) / 2, 0.36 - i * 0.17, z], glow: true, flat: true }));
  const loreProto = tablet.build(toonMat(), 0.035);
  const loreSpots: Array<[number, number, number, string, string]> = [
    [R[6], 2, R[4], 'Grid Log #01', 'Halcyon Transit noticed rhythmic Seam pulses beneath the Plaza three nights before the breach.'],
    [R[3], 2, R[6], 'Vex Echo #02', '“Order is simply chaos that has learned to hold still.” — Recorded resonance of Vex inside the Relay.'],
    [20, 12.6, -158, 'Skyway Manifest', 'The Skyway Overpass was built directly over the widest Seam fault. Someone is siphoning it from below.'],
    [150, 2, 50, 'Relay B Warning', 'Plasma pools here are unstable Seam runoff. Arctic Breath can freeze them solid.'],
    [-44, 2, -105, 'Spire Survey', 'Fracture Spire was officially a "weather station." Twelve years ago it was the emergency Seam seal.'],
    [R[9], 2, R[9], 'Harborlight Flyer', '“Seen a blue phantom with a cape? Free noodles for a photo!” — Harborlight Market noodle stand.'],
    [roofLore.x, roofLore.h + 1.6, roofLore.z, 'Rooftop Journal', 'Corvus Vale’s patrol notes: "Twelve years. The blue one appeared the night the Seam closed. Coincidence? No."'],
    [-92, 2, 114, 'Twin Circuit Log', 'PET operator note: If Hub ever walks out of a crack in the sky, tell him his twin still has the other headset. — L. Hikari'],
    [-120, 2, 30, 'Rows Blackout Memo', 'Old Halcyon Rows: three pylons, one hospital, zero backup. Volt is the only jump-start that works.'],
    [28, 2, 128, 'Noodle Receipt', 'Harborlight Market siege drill: If the cape guy shows up, extra spicy is on the house.'],
  ];
  loreSpots.forEach(([x, y, z, label, text], i) => {
    addObject({ kind: 'lore', id: `lore_${i}`, pos: new THREE.Vector3(x, y, z), mesh: loreProto.clone(), activated: false, label, loreText: text });
  });

  const sigilBody = new PartBuilder().add(cyl(1.5, 1.7, 0.4, 8), 0x3b2450, { p: [0, 0.2, 0] }).add(cyl(1.2, 1.35, 0.4, 8), 0x5a3a72, { p: [0, 0.58, 0] }).add(cyl(0.72, 1.02, 3.7, 8), 0x7d5494, { p: [0, 2.6, 0] }).add(cyl(1.0, 0.76, 0.4, 8), 0x3b2450, { p: [0, 4.6, 0] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 8;
    sigilBody.add(cone(0.16, 1.15, 4), 0xf2c94a, { p: [Math.cos(a) * 0.82, 5.3, Math.sin(a) * 0.82], r: [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3] });
    for (let k = 0; k < 3; k++) sigilBody.add(new THREE.BoxGeometry(0.34 - k * 0.06, 0.07, 0.06), 0xff7fd4, { p: [Math.sin(i * Math.PI / 2) * (0.93 - k * 0.07), 1.7 + k * 0.85, Math.cos(i * Math.PI / 2) * (0.93 - k * 0.07)], r: [0, i * Math.PI / 2, 0], glow: true, flat: true }).add(new THREE.BoxGeometry(0.07, 0.42, 0.06), 0xff7fd4, { p: [Math.sin(i * Math.PI / 2) * (0.91 - k * 0.07), 1.95 + k * 0.85, Math.cos(i * Math.PI / 2) * (0.91 - k * 0.07)], r: [0, i * Math.PI / 2, 0], glow: true, flat: true });
  }
  const sigilProto = sigilBody.build(toonMat(), 0.04);
  const sigilTopGeo = new THREE.OctahedronGeometry(0.85);
  const sigilSpots: Array<[number, number]> = [[R[4], R[3]], [R[7], R[5]], [R[2], R[6]]];
  sigilSpots.forEach(([x, z], i) => {
    const grp = new THREE.Group();
    const base = sigilProto.clone();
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

  const chkProto = new PartBuilder().add(cyl(1.0, 1.15, 0.22, 8), 0x33406a, { p: [0, 0.11, 0] }).add(cyl(0.62, 0.8, 0.3, 8), 0x4c5a86, { p: [0, 0.36, 0] }).add(cyl(0.2, 0.34, 2.7, 8), 0x5d6c98, { p: [0, 1.8, 0] }).add(cyl(0.36, 0.22, 0.22, 8), 0xffc21a, { p: [0, 3.1, 0] })
    .pair(() => new THREE.BoxGeometry(0.1, 1.5, 0.42), 0x33406a, { p: [0.34, 1.35, 0], r: [0, 0, 0.1] }).add(ring(0.92, 0.05), 0x7defff, { p: [0, 0.26, 0], r: [Math.PI / 2, 0, 0], glow: true, flat: true }).add(ring(0.78, 0.045), 0x7defff, { p: [0, 3.8, 0], r: [1.25, 0, 0], glow: true, flat: true }).add(ring(0.78, 0.045), 0x7defff, { p: [0, 3.8, 0], r: [1.25, Math.PI / 2, 0], glow: true, flat: true }).build(toonMat(), 0.03);
  const chkSpots: Array<[number, number, string]> = [
    [14, -16, 'Aether Plaza'], [20, -74, 'Spire Approach'], [112, -6, 'Sunken Relay'], [R[6], R[10], 'Harborlight Market'], [R[1], R[5], 'Old Halcyon Rows'], [-80, -140, 'Skyway West Stairs'], [-96, 95, 'Twin Circuit'],
  ];
  chkSpots.forEach(([x, z, label], i) => {
    const grp = new THREE.Group();
    const pole = chkProto.clone();
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.46), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.5 }));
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
    ['lan', -96, 106, 0, 'Lan Hikari'],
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
    if (npc !== 'lan') colliders.push({ minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5, topY: 2.2 });
  });

  // Trapped civilians (rift cocoons — revealed by Soul Perception)
  const cocoonGeo = new THREE.IcosahedronGeometry(1.3, 1);
  const civSpots: Array<[number, number]> = [
    [R[1], R[7]], [R[8], R[3]], [R[5], R[10]], [R[10], R[2]], [R[0], R[1]], [R[9], R[11]],
    [R[11], R[8]], [R[3], R[11]], [R[0], R[10]], [R[8], R[11]], [R[0], R[4]], [R[11], R[1]],
  ];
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

  // Marisol's stand: a big bowl on a post, and the glowing pad that marks each rooftop drop-off
  const bowl = (b: PartBuilder, y: number, s: number) => b
    .add(lathe([[0.12, 0], [0.34, 0.03], [0.56, 0.3], [0.62, 0.46], [0.56, 0.46], [0.5, 0.3]], 1, 1, 0, Math.PI * 2, 18), 0xe2384d, { p: [0, y, 0], s })
    .add(lathe([[0.02, 0.4], [0.56, 0.4]], 1, 1, 0, Math.PI * 2, 18), 0xf6d9a0, { p: [0, y, 0], s, flat: true })
    .add(ring(0.34, 0.05), 0xffefc2, { p: [0, y + 0.42 * s, 0], r: [Math.PI / 2, 0, 0], s, flat: true }).add(ring(0.17, 0.05), 0xffe3a0, { p: [0.06 * s, y + 0.44 * s, 0.04 * s], r: [Math.PI / 2, 0, 0], s, flat: true })
    .add(cyl(0.025, 0.018, 1.15, 6), 0x5a2a1a, { p: [0.36 * s, y + 0.72 * s, 0], r: [0, 0, -0.62], s }).add(cyl(0.025, 0.018, 1.15, 6), 0x5a2a1a, { p: [0.4 * s, y + 0.68 * s, 0.14 * s], r: [0.1, 0, -0.7], s });
  const standMesh = bowl(new PartBuilder().add(cyl(0.09, 0.13, 2.3, 8), 0x5a3418, { p: [0, 1.15, 0] }).add(cyl(0.5, 0.6, 0.18, 12), 0x7a4a22, { p: [0, 0.09, 0] }), 2.3, 1.25)
    .add(ring(1.25, 0.05), 0xffb45c, { p: [0, 0.08, 0], r: [Math.PI / 2, 0, 0], glow: true, flat: true }).build(toonMat(), 0.03);
  addObject({ kind: 'stand', id: 'noodle_stand', pos: new THREE.Vector3(33.2, 0, 115.4), mesh: standMesh, activated: false, label: 'Noodle Run' });
  const dropPad = bowl(new PartBuilder().add(ring(1.7, 0.07), 0xffb45c, { p: [0, 0.1, 0], r: [Math.PI / 2, 0, 0], glow: true, flat: true }).add(ring(1.2, 0.04), 0xffe3a0, { p: [0, 0.1, 0], r: [Math.PI / 2, 0, 0], glow: true, flat: true }), 1.5, 1.0).build(toonMat(), 0.03);
  dropPad.visible = false;
  scene.add(dropPad);
  const rooftops = buildingXf.filter((b) => b.h > 11 && b.h < 38 && Math.hypot(b.x - 33, b.z - 115) < 150 && Math.abs(b.x) < 205 && Math.abs(b.z) < 205).map((b) => new THREE.Vector3(b.x, b.h, b.z));

  // Street furniture goes in last, so it can keep clear of everything the player needs to reach
  const streetLights = addStreetProps(scene, colliders, {
    roads: ROADS, lamps: lampSpots, lampMat, shopfronts, extraLights: harbor.lights, blocked: rectBlocked, quality,
    keepClear: objects.filter((o) => o.pos.y < 6).map((o): [number, number] => [o.pos.x, o.pos.z]),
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
    { kind: 'skirmisher', x: 18, z: 118 }, { kind: 'sentinel', x: 40, z: 132 }, { kind: 'wisp', x: 6, z: 140 },
    { kind: 'skirmisher', x: -110, z: 18 }, { kind: 'warden', x: -130, z: 48 }, { kind: 'brute', x: -100, z: 70 },
    { kind: 'skirmisher', x: -82, z: 92 }, { kind: 'wisp', x: -98, z: 112 }, { kind: 'sentinel', x: 30, z: 108 },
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
    ground: groundUniforms,
    streetLights,
    sectors: [...fenceSectors, ...facadeSectors, ...treeSectors, ...streetLights.sectors],
    rooftops,
    dropPad,
    npcs,
  };
}

export function districtAt(x: number, z: number): string {
  if (Math.hypot(x, z + 105) < 34) return 'Fracture Spire';
  if (z < -116 && Math.abs(x) < 100) return 'Skyway Overpass';
  if (x > 98 && Math.abs(z) < 62) return 'Sunken Relay';
  if (Math.hypot(x + 96, z - 108) < 18) return 'Twin Circuit';
  if (Math.hypot(x, z) < 36) return 'Aether Plaza';
  if (x < -60) return 'Old Halcyon Rows';
  if (z > 60) return 'Harborlight Market';
  return 'Midtown Grid';
}
