import * as THREE from 'three';
import { Expression, GameSettings, SpeakerId } from '../types/game';
import { Character, CharacterKind, makeCharacter } from './Characters';
import { AtmosphereFX } from './AtmosphereFX';
import { addBuildings, BuildingXf } from './CityVisuals';
import { ExeRig, idleAnim, NULL_LOOK } from './ExeModel';
import { SkySystem } from './Sky';
import { box, cyl, PartBuilder, toonMat, tuneRenderer } from './ToonKit';

/** Live title backdrop: EXE on a rooftop above Halcyon at sunset, cape in the wind. */
export class TitleScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 1200);
  private rig = new ExeRig();
  private sky: SkySystem;
  private sun = new THREE.DirectionalLight(0xffffff, 2.4);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x8a80b8, 1.4);
  private fog = new THREE.Fog(0xffd9a8, 90, 420);
  private lamp = new THREE.MeshToonMaterial();
  private raf = 0;
  private last = performance.now();
  private time = 0;
  private city: ReturnType<typeof addBuildings>;
  private pos = new THREE.Vector3(0, 0, 0);
  private lan: Character;
  private atmosphere: AtmosphereFX;
  private lookX = 0;
  private lookY = 0;
  private targetLookX = 0;
  private targetLookY = 0;

  constructor(private host: HTMLElement, quality: GameSettings['quality']) {
    this.renderer = tuneRenderer(new THREE.WebGLRenderer({ antialias: quality !== 'low', powerPreference: 'high-performance' }));
    this.renderer.setPixelRatio(quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.scene.fog = this.fog;
    const gq: 'low' | 'medium' | 'high' = quality === 'low' ? 'low' : quality === 'medium' ? 'medium' : 'high';
    this.sky = new SkySystem(this.scene, gq);
    this.sun.castShadow = true;
    this.sun.position.set(-7, 11, 9);
    this.sun.shadow.mapSize.set(gq === 'high' ? 2048 : 1024, gq === 'high' ? 2048 : 1024);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -4.5; sc.right = sc.top = 4.5; sc.far = 40;
    this.sun.shadow.bias = -0.0012;
    const rim = new THREE.DirectionalLight(0x6ac8ff, 0.85);
    rim.position.set(8, 6, -8);
    this.scene.add(this.sun, this.sun.target, rim, this.hemi, new THREE.AmbientLight(0xc2ccff, 0.5), this.rig.group, this.rig.cape.object);
    this.atmosphere = new AtmosphereFX(this.scene, gq);
    const lan = makeCharacter('lan');
    lan.group.position.set(1.22, 0, 0.52);
    lan.group.rotation.y = -0.46;
    lan.group.scale.setScalar(0.94);
    lan.animate({ time: 1, dt: 1, move: 0, tell: 0, strike: 0 });
    this.scene.add(lan.group);
    this.lan = lan;
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });

    // Skyline
    const xf: BuildingXf[] = [];
    const cols = [0xdfe6f5, 0xf2c9a8, 0x9fb6e0, 0xc4b2e8, 0xf0dfc0, 0x8fc7d6, 0xe59f94, 0x7f8fc4];
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let r = 0; r < 7; r++) for (let i = -9; i <= 9; i++) {
      if (r === 0 && Math.abs(i) < 2) continue;
      const h = 18 + rnd() * 34;
      xf.push({ x: i * 25 + (rnd() - 0.5) * 9, z: -34 - r * 32 + (rnd() - 0.5) * 9, w: 14 + rnd() * 6, d: 14 + rnd() * 6, h, color: new THREE.Color(cols[Math.floor(rnd() * cols.length)]) });
    }
    const holder = new THREE.Scene();
    this.city = addBuildings(holder, xf, [], gq);
    const g = new THREE.Group();
    g.add(...holder.children);
    g.position.y = -46;
    this.scene.add(g);
    const spire = new PartBuilder().add(cyl(3, 8, 110, 8), 0x7a42d6, { p: [0, 0, 0] }).add(new THREE.OctahedronGeometry(7), 0xff7be6, { p: [0, 66, 0], glow: true }).build(toonMat(), 0.3);
    spire.position.set(-46, -20, -210);
    this.scene.add(spire);

    // The ledge EXE stands on
    const ledge = new PartBuilder()
      .add(box(11, 0.6, 9.6), 0x8fa0d0, { p: [0.6, -0.3, 0.1] })
      .add(box(11.4, 0.35, 0.5), 0xdfe6f5, { p: [0.6, -0.12, 4.95] })
      .add(box(11.2, 14, 9.4), 0x6b7bb0, { p: [0.6, -7.6, 0.1] })
      .add(box(11.25, 0.18, 9.5), 0x4fe3ff, { p: [0.6, -1.2, 0.1], glow: true })
      .add(cyl(0.09, 0.13, 5.5, 6), 0x5d6c98, { p: [3.9, 2.7, -3.4] })
      .add(box(1.3, 0.09, 0.09), 0x5d6c98, { p: [3.9, 4.3, -3.4] })
      .build(toonMat(), 0.03);
    ledge.traverse((o) => { o.receiveShadow = true; });
    this.scene.add(ledge);

    window.addEventListener('resize', this.resize);
    this.resize();
    for (let i = 0; i < 70; i++) this.animate(1 / 45);
    this.loop();
  }

  private resize = () => {
    const w = this.host.clientWidth || window.innerWidth;
    const h = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  };

  private onPointerMove = (e: PointerEvent) => {
    this.targetLookX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.55;
    this.targetLookY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 0.28;
  };

  private animate(dt: number) {
    this.time += dt;
    const t = this.time;
    const beat = Math.floor(t / 6) % 3;
    this.lookX += (this.targetLookX - this.lookX) * Math.min(1, dt * 3);
    this.lookY += (this.targetLookY - this.lookY) * Math.min(1, dt * 3);
    this.rig.update(idleAnim({
      dt, time: t, pos: this.pos, yaw: -0.34, floorY: 0, expression: beat === 1 ? 'smirk' : 'fierce',
      wind: new THREE.Vector3(10 + Math.sin(t * 0.85) * 3.8, 1.5 + Math.sin(t * 1.6) * 1.3, -2.5),
    }));
    this.lan.animate({ time: t, dt, move: 0, tell: 0, strike: 0, talking: beat === 2 });
    this.sky.update(62 + t * 0.35, this.camera.position, this.sun, this.hemi, this.fog, this.lamp);
    this.sun.intensity = Math.max(2.2, this.sun.intensity);
    this.city.uNight.value = Math.max(0.32, this.sky.night);
    this.city.uSky.value.copy(this.fog.color);
    this.atmosphere.update(dt, t, this.pos, this.sky.night, false);
    const wide = this.camera.aspect > 1;
    // Squarer screens (iPad is 4:3) need the camera further back so both figures stay clear of the menu and edge
    const squarish = this.camera.aspect < 1.55;
    const aimX = wide ? (squarish ? -0.55 : -0.78) : 0.45;
    this.camera.position.set(
      aimX - (wide ? 0.17 : 0) + Math.sin(t * 0.17) * 0.18 + this.lookX * 0.6,
      0.98 + Math.sin(t * 0.22) * 0.05 - this.lookY * 0.5,
      wide ? (squarish ? 6.3 : 5.15) : 8.2
    );
    this.camera.lookAt(aimX, 1.15 - this.lookY * 0.25, 0);
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.animate(dt);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('pointermove', this.onPointerMove);
    this.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

// ---------------- Portraits rendered from the real models ----------------
const cache = new Map<string, string>();
const FRAMES: Partial<Record<SpeakerId, { kind: CharacterKind; y: number; d: number; bg: [string, string] }>> = {
  kira: { kind: 'kira', y: 1.72, d: 1.75, bg: ['#0c5a54', '#35d0b0'] },
  pike: { kind: 'pike', y: 1.76, d: 1.95, bg: ['#7a4312', '#ffb648'] },
  corvus: { kind: 'corvus_boss', y: 2.2, d: 2.4, bg: ['#3a0c18', '#d43a4c'] },
  vex: { kind: 'vex_boss', y: 3.15, d: 2.7, bg: ['#2a0f5c', '#d45be8'] },
  gus: { kind: 'gus', y: 0.72, d: 1.75, bg: ['#28465c', '#8fc4dc'] },
  civilian: { kind: 'citizen', y: 1.76, d: 1.6, bg: ['#7a3a16', '#ffa860'] },
  lan: { kind: 'lan', y: 1.68, d: 1.62, bg: ['#7c2d12', '#ff7a2e'] },
  zx: { kind: 'zx_boss', y: 2.05, d: 2.25, bg: ['#471030', '#ff5f9e'] },
};

/** Renders every portrait once, then frees the GPU context (iPadOS limits how many can be alive). */
export function renderPortraits(): Map<string, string> {
  if (cache.size) return cache;
  let r: THREE.WebGLRenderer;
  try { r = tuneRenderer(new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })); } catch { return cache; }
  const S = 320;
  r.setSize(S, S, false);
  r.toneMapping = THREE.NeutralToneMapping;
  r.toneMappingExposure = 1.06;
  const out = document.createElement('canvas');
  out.width = out.height = S;
  const g = out.getContext('2d')!;
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  const shoot = (key: string, objs: THREE.Object3D[], y: number, d: number, yaw: number, bg: [string, string]) => {
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xfff4e0, 2.7);
    sun.position.set(-2.2, 3.2, 4.2);
    const rim = new THREE.DirectionalLight(0x88d4ff, 1.0);
    rim.position.set(2.5, 2.0, -3.5);
    scene.add(sun, rim, new THREE.HemisphereLight(0xffffff, 0x8b84c0, 1.5), new THREE.AmbientLight(0xffffff, 0.52), ...objs);
    cam.position.set(Math.sin(yaw) * d, y - 0.08, Math.cos(yaw) * d);
    cam.lookAt(0, y, 0);
    r.setClearColor(0x000000, 0);
    r.render(scene, cam);
    const grad = g.createLinearGradient(0, 0, S, S);
    grad.addColorStop(0, bg[0]);
    grad.addColorStop(1, bg[1]);
    g.fillStyle = grad;
    g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = -2; i < 6; i++) { g.beginPath(); g.moveTo(i * 60, S); g.lineTo(i * 60 + 24, S); g.lineTo(i * 60 + 144, 0); g.lineTo(i * 60 + 120, 0); g.fill(); }
    g.drawImage(r.domElement, 0, 0);
    cache.set(key, out.toDataURL('image/png'));
  };
  const rig = new ExeRig();
  (['neutral', 'smirk', 'fierce', 'hurt'] as Expression[]).forEach((ex) => {
    for (let i = 0; i < 25; i++) rig.update(idleAnim({ dt: 0.05, time: 1 + i * 0.01, expression: ex === 'hurt' ? 'hurt' : ex }));
    shoot(`exe_${ex}`, [rig.group, rig.cape.object], 1.7, 1.75, 0.34, ['#0a2a6e', '#3f9bf2']);
  });
  const dark = new ExeRig(NULL_LOOK);
  for (let i = 0; i < 25; i++) dark.update(idleAnim({ dt: 0.05, time: 1 + i * 0.01, expression: 'smirk' }));
  shoot('null', [dark.group, dark.cape.object], 1.72, 1.62, 0.32, ['#0d0220', '#a11a72']);
  (Object.keys(FRAMES) as SpeakerId[]).forEach((k) => {
    const f = FRAMES[k]!;
    const c = makeCharacter(f.kind);
    c.animate({ time: 1, dt: 1, move: 0, tell: 0, strike: 0 });
    shoot(k, [c.group], f.y, f.d, k === 'corvus' || k === 'zx' ? -0.12 : 0.3, f.bg);
  });
  r.dispose();
  r.forceContextLoss();
  return cache;
}
