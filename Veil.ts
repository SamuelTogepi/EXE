import * as THREE from 'three';
import { addBuildings, BuildingXf, Box2 } from './CityVisuals';
import { box, cone, cyl, PartBuilder, toonMat } from './ToonKit';

export interface VeilIsland { x: number; y: number; z: number; w: number; d: number }
export interface VeilWorld {
  group: THREE.Group;
  start: THREE.Vector3;
  islands: VeilIsland[];
  shards: Array<{ pos: THREE.Vector3; mesh: THREE.Mesh; taken: boolean }>;
  arena: VeilIsland;
  hanging: THREE.Group;
}

/** The inside of the Seam: floating islands under an upside-down Halcyon. Sits 300 m above the city, never visible from it. */
export function buildVeil(scene: THREE.Scene, colliders: Box2[], quality: 'low' | 'medium' | 'high'): VeilWorld {
  const group = new THREE.Group();
  const islands: VeilIsland[] = [
    { x: 0, y: 300, z: 70, w: 16, d: 14 }, { x: 0, y: 301, z: 53, w: 9, d: 9 }, { x: 9, y: 302.6, z: 39, w: 9, d: 9 }, { x: -4, y: 304.2, z: 27, w: 9, d: 9 },
    { x: -16, y: 306, z: 16, w: 10, d: 10 }, { x: -10, y: 308.4, z: 1, w: 8, d: 12 }, { x: 5, y: 310.4, z: -8, w: 9, d: 9 }, { x: 20, y: 311, z: -17, w: 11, d: 10 },
    { x: 20, y: 325, z: -34, w: 10, d: 10 }, // the monolith: wall-run up its face
  ];
  const arena: VeilIsland = { x: 0, y: 312, z: -78, w: 52, d: 52 };

  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const g = tile.getContext('2d')!;
  g.fillStyle = '#b7a2f0'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#c9b8fa'; g.fillRect(6, 6, 118, 118); g.fillRect(132, 132, 118, 118);
  g.fillStyle = '#a890e6'; g.fillRect(132, 6, 118, 118); g.fillRect(6, 132, 118, 118);
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = '700 15px monospace';
  ['01000101', 'run', '01011000', '> _', '01000101'].forEach((t, i) => g.fillText(t, 16 + (i % 2) * 126, 36 + i * 46));
  const tex = new THREE.CanvasTexture(tile);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;

  const rock = new PartBuilder();
  const floor = (i: VeilIsland) => {
    const t = tex.clone();
    t.repeat.set(i.w / 5, i.d / 5);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(i.w, i.d), new THREE.MeshLambertMaterial({ map: t }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(i.x, i.y + 0.02, i.z);
    m.receiveShadow = true;
    group.add(m);
  };
  [...islands, arena].forEach((i, n) => {
    const tall = i.y > 320;
    const depth = tall ? 26 : 1.4;
    rock.add(box(i.w, depth, i.d), tall ? 0x7a58d8 : 0x8a6be0, { p: [i.x, i.y - depth / 2, i.z] });
    rock.add(box(i.w + 0.5, 0.35, i.d + 0.5), 0xff7bdc, { p: [i.x, i.y - 0.2, i.z] });
    rock.add(cone(Math.min(i.w, i.d) * 0.62, 5 + i.w * 0.35, 7), 0x4b2f9c, { p: [i.x, i.y - depth - (5 + i.w * 0.35) / 2 + 0.2, i.z], r: [Math.PI, n, 0] });
    colliders.push({ minX: i.x - i.w / 2, maxX: i.x + i.w / 2, minZ: i.z - i.d / 2, maxZ: i.z + i.d / 2, topY: i.y, bottomY: i.y - depth });
    floor(i);
  });
  // Drifting rubble and dead terminals
  let seed = 9;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 46; i++) {
    const s = 0.6 + rnd() * 2.6;
    rock.add(new THREE.OctahedronGeometry(s), [0x8a6be0, 0x4b2f9c, 0xff7bdc][i % 3], { p: [(rnd() - 0.5) * 130, 285 + rnd() * 60, 90 - rnd() * 230], r: [rnd() * 3, rnd() * 3, 0], s: [1, 0.6 + rnd(), 1] });
  }
  for (const [x, z] of [[-24, -56], [24, -56], [-24, -100], [24, -100]]) {
    rock.add(cyl(1.1, 1.5, 9, 8), 0x5a3ab4, { p: [x, 316.5, z] }).add(box(3, 1.8, 0.4), 0x1a0a3a, { p: [x, 322, z], r: [0.2, Math.atan2(-x, -78 - z), 0] }).add(box(2.6, 1.4, 0.42), 0x7dffe0, { p: [x, 322, z], r: [0.2, Math.atan2(-x, -78 - z), 0], glow: true, flat: true });
  }
  group.add(rock.build(toonMat(), 0.06));

  // The city, hanging overhead
  const xf: BuildingXf[] = [];
  const cols = [0xdfe6f5, 0xf2c9a8, 0x9fb6e0, 0xc4b2e8, 0xe59f94, 0x7f8fc4];
  for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) {
    if (rnd() < 0.3) continue;
    xf.push({ x: x * 27 + rnd() * 8, z: z * 27 + rnd() * 8, w: 13 + rnd() * 7, d: 13 + rnd() * 7, h: 18 + rnd() * 38, color: new THREE.Color(cols[Math.floor(rnd() * cols.length)]).multiplyScalar(0.75) });
  }
  const holder = new THREE.Scene();
  addBuildings(holder, xf, [], quality === 'high' ? 'medium' : quality).uNight.value = 0.9;
  const hanging = new THREE.Group();
  hanging.add(...holder.children);
  hanging.rotation.x = Math.PI;
  hanging.position.set(0, 408, -20);
  group.add(hanging);

  const shardAt = [2, 4, 7, 8];
  const shards = shardAt.map((i) => {
    const s = islands[i];
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.8), new THREE.MeshBasicMaterial({ color: 0xffd6f6 }));
    const pos = new THREE.Vector3(s.x, s.y + 1.7, s.z);
    mesh.position.copy(pos);
    group.add(mesh);
    return { pos, mesh, taken: false };
  });
  group.visible = false;
  scene.add(group);
  return { group, start: new THREE.Vector3(0, 300, 73), islands, shards, arena, hanging };
}
