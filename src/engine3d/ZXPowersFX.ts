/**
 * One visual per Model ZX ability. All 30 are distinct shapes and motions, not recolours.
 * Purely cosmetic: damage and timing live in Game3D, so an effect can also be used in a story scene.
 */
import * as THREE from 'three';

type V3 = THREE.Vector3;
interface Effect { obj: THREE.Object3D; t: number; life: number; tick: (u: number, dt: number) => void }
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const glow = (color: number, opacity = 0.8) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
const solid = (color: number) => new THREE.MeshLambertMaterial({ color, transparent: true });
const setOpacity = (o: THREE.Object3D, a: number) => o.traverse((c) => {
  const m = (c as THREE.Mesh).material as THREE.Material | undefined;
  if (m) m.opacity = a;
});

export class ZXPowersFX {
  private live: Effect[] = [];
  constructor(private scene: THREE.Scene) {}

  private add(obj: THREE.Object3D, at: V3, life: number, tick: Effect['tick']) {
    obj.position.add(at);
    this.scene.add(obj);
    tick(0, 0);
    this.live.push({ obj, t: 0, life, tick });
  }
  private ring(at: V3, color: number, from: number, to: number, life: number, vertical = false, tube = 0.08) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(1, tube, 6, 48), glow(color));
    if (!vertical) m.rotation.x = Math.PI / 2;
    this.add(m, at, life, (u) => { m.scale.setScalar(Math.max(0.01, from + (to - from) * u)); setOpacity(m, 0.85 * (1 - u)); });
  }
  private bolt(from: V3, to: V3, color: number, life = 0.35, jag = 0.6) {
    const pts: V3[] = [];
    for (let i = 0; i <= 12; i++) {
      const p = from.clone().lerp(to, i / 12);
      if (i > 0 && i < 12) p.add(v((Math.random() - 0.5) * jag, (Math.random() - 0.5) * jag, (Math.random() - 0.5) * jag));
      pts.push(p);
    }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 24, 0.055, 4), glow(color, 1));
    this.add(m, v(), life, (u) => { setOpacity(m, (1 - u) * (Math.sin(u * 40) > -0.4 ? 1 : 0.3)); });
  }
  private rocks(at: V3, color: number, count: number, tick: (m: THREE.Mesh, i: number, u: number, dt: number) => void, life: number) {
    const g = new THREE.Group();
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 + (i % 4) * 0.08, 0), solid(color));
      m.rotation.set(i, i * 2, 0);
      g.add(m);
    }
    this.add(g, at, life, (u, dt) => {
      g.children.forEach((c, i) => { tick(c as THREE.Mesh, i, u, dt); c.rotation.x += dt * 2; });
      setOpacity(g, u > 0.75 ? (1 - u) * 4 : 1);
    });
  }
  private cone(at: V3, dir: V3, color: number, length: number, radius: number, life: number) {
    const geo = new THREE.ConeGeometry(radius, length, 20, 1, true).translate(0, -length / 2, 0);
    const m = new THREE.Mesh(geo, glow(color, 0.45));
    m.quaternion.setFromUnitVectors(v(0, -1, 0), dir);
    this.add(m, at, life, (u) => { m.scale.setScalar(Math.max(0.05, Math.min(1, u * 3))); setOpacity(m, 0.45 * (1 - u)); });
  }

  /** Plays ability `id` at the caster's feet `at`, aimed at `target`. */
  play(id: string, at: V3, target: V3) {
    const chest = at.clone().add(v(0, 1.5, 0));
    const aim = target.clone().sub(at).setY(0);
    const dir = (aim.length() > 0.1 ? aim : v(0, 0, 1)).normalize();
    switch (id) {
      case 'zx_strength':
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; this.bolt(at.clone().add(v(0, 0.1, 0)), at.clone().add(v(Math.cos(a) * 3, 0.1, Math.sin(a) * 3)), 0xff9a4d, 0.7, 0.5); }
        break;
      case 'zx_telekinesis':
        this.rocks(chest, 0xb59ad6, 12, (m, i, u) => { const a = i * 0.52 + u * 5; m.position.set(Math.cos(a) * 2.6, Math.sin(i + u * 6) * 0.7 + 0.4, Math.sin(a) * 2.6); }, 1.8);
        break;
      case 'zx_invulnerability': {
        const m = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 1), glow(0xffffff, 0.6));
        this.add(m, chest, 0.8, (u) => { m.rotation.y = u * 2; setOpacity(m, 0.5 * (1 - u)); });
        break;
      }
      case 'zx_hand_blasts':
        this.cone(chest.clone().addScaledVector(dir, 0.6), dir, 0xff6b8d, 1.6, 0.6, 0.35);
        break;
      case 'zx_invisibility': {
        // A bright line wipes down his body, leaving scattered slivers of light
        const m = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.03, 4, 24).rotateX(Math.PI / 2), glow(0xa5f3fc));
        this.add(m, at, 0.8, (u) => { m.position.y = at.y + 2.6 * (1 - u); });
        break;
      }
      case 'zx_teleportation': {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 14, 16, 1, true), glow(0xc084fc, 0.7));
        this.add(m, at.clone().add(v(0, 7, 0)), 0.55, (u) => { m.scale.set(1 - u, 1, 1 - u); });
        this.ring(at.clone().add(v(0, 0.1, 0)), 0xc084fc, 0.4, 2.6, 0.55);
        break;
      }
      case 'zx_healing_factor':
        for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.035, 5, 28).rotateX(Math.PI / 2), glow(0x4ade80)); this.add(m, at, 1.1, (u) => { m.position.y = at.y + ((u + i / 3) % 1) * 2.6; setOpacity(m, 0.8 * (1 - u)); }); }
        break;
      case 'zx_healing_people': {
        // A plus-shaped light settles over the person he is mending
        const g = new THREE.Group();
        g.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.1, 0.1), glow(0x86efac)), new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.1), glow(0x86efac)));
        this.add(g, target.clone().add(v(0, 3.4, 0)), 2, (u) => { g.position.y = target.y + 3.4 - u * 1.4; g.rotation.y = u * 3; setOpacity(g, 0.9 * (1 - u)); });
        break;
      }
      case 'zx_underwater_breathing':
        for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.08 + (i % 3) * 0.05, 8, 6), glow(0x7cd4ff, 0.6)); const x = Math.sin(i * 2.4) * 0.8; const z = Math.cos(i * 1.7) * 0.8; this.add(m, at, 2.2, (u) => { m.position.set(at.x + x + Math.sin(u * 9 + i) * 0.15, at.y + ((u * 1.6 + i / 12) % 1) * 3.2, at.z + z); }); }
        break;
      case 'zx_psychic':
        for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.5 + i * 0.28, 0.025, 5, 36), glow(0xf0abfc)); this.add(m, at.clone().add(v(0, 2.3, 0)), 1.2, (u) => { m.rotation.set(u * 4 + i, u * 3 * (i % 2 ? -1 : 1), 0); setOpacity(m, 0.9 * (1 - u)); }); }
        break;
      case 'zx_sonic_scream':
        for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 5, 32), glow(0xfde047)); m.quaternion.setFromUnitVectors(v(0, 0, 1), dir); const from = at.clone().add(v(0, 2, 0)); this.add(m, from, 0.8, (u) => { const w = Math.max(0, u - i * 0.1); m.position.copy(from).addScaledVector(dir, w * 11); m.scale.setScalar(0.2 + w * 3.4); setOpacity(m, w > 0 ? 0.8 * (1 - u) : 0); }); }
        break;
      case 'zx_ice_breath': {
        this.cone(at.clone().add(v(0, 1.9, 0)), dir.clone().setY(-0.12).normalize(), 0xbdf3ff, 8, 2.6, 0.8);
        const g = new THREE.Group();
        for (let i = 0; i < 16; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7 + (i % 3) * 0.4, 5), solid(0xd6f6ff)); const d = 2 + (i / 16) * 6; const s = ((i * 7) % 5 - 2) * d * 0.13; c.position.set(dir.x * d - dir.z * s, 0.3, dir.z * d + dir.x * s); c.rotation.z = (i % 3 - 1) * 0.3; g.add(c); }
        this.add(g, at.clone().setY(0), 2.4, (u) => { g.scale.y = Math.max(0.01, Math.min(1, u * 5)); setOpacity(g, Math.min(1, (1 - u) * 2)); });
        break;
      }
      case 'zx_electrokinesis':
        for (let i = 0; i < 7; i++) { const a = i * 0.9; this.bolt(chest, chest.clone().add(v(Math.cos(a) * 2, Math.sin(i * 2) * 1.2, Math.sin(a) * 2)), 0xfff06b, 0.4, 0.5); }
        break;
      case 'zx_lightning':
        for (let i = 0; i < 3; i++) this.bolt(target.clone().add(v(i * 2 - 2, 34, 3)), target.clone().add(v(0, 0.1, 0)), 0xfff7b0, 0.4 + i * 0.08, 3);
        break;
      case 'zx_pyrokinesis':
        for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.8, 7), glow(i % 2 ? 0xff7a2b : 0xffc04a, 0.75)); const a = (i / 14) * Math.PI * 2; this.add(m, at, 1, (u) => { const r = 1 + u * 8; m.position.set(at.x + Math.cos(a) * r, 0.8, at.z + Math.sin(a) * r); m.scale.y = 0.7 + Math.sin(u * 30 + i) * 0.25; setOpacity(m, 0.75 * (1 - u)); }); }
        break;
      case 'zx_earth_manipulation':
        for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), solid(i % 2 ? 0x8b6f52 : 0x6f5a45)); m.scale.set(0.8, 1.7, 0.8); const p = at.clone().setY(0).addScaledVector(dir, 3).add(v(-dir.z * (i - 3) * 1.2, 0, dir.x * (i - 3) * 1.2)); this.add(m, p, 2.2, (u) => { m.position.y = -2 + Math.sin(Math.min(1, u * 1.15) * Math.PI) * 2.7; }); }
        break;
      case 'zx_flight':
        this.ring(at, 0xffffff, 0.3, 2.2, 0.6);
        for (const s of [-1, 1]) this.cone(at.clone().add(v(s * 0.15, 0.2, 0)), v(0, -1, 0), 0xaee6ff, 1.8, 0.3, 0.7);
        break;
      case 'zx_space_survival': {
        const g = new THREE.Group();
        for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.05), glow(0xffffff)); m.position.set(Math.sin(i * 5.1) * 2.4, Math.cos(i * 3.3) * 1.8, Math.sin(i * 2.2) * 2.4); g.add(m); }
        const planet = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), solid(0x3f7fd0)); planet.position.set(1.9, 0.8, 0); g.add(planet);
        this.add(g, at.clone().add(v(0, 2.2, 0)), 2.6, (u) => { g.rotation.y = u * 2; setOpacity(g, Math.sin(u * Math.PI)); });
        break;
      }
      case 'zx_force_fields': {
        const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, wireframe: true, transparent: true, opacity: 0.4, depthWrite: false }));
        this.add(m, at.clone().setY(0), 3, (u) => { m.scale.setScalar(Math.min(1, u * 4) * 13 + 0.01); setOpacity(m, 0.4 * Math.min(1, (1 - u) * 3)); });
        break;
      }
      case 'zx_portal_creation':
        for (const p of [chest.clone().add(v(0, 1.4, 0)).addScaledVector(dir, -1.6), target.clone().add(v(0, 3.4, 0))]) { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.1, 8, 40), glow(0xc4b5fd)), new THREE.Mesh(new THREE.CircleGeometry(1.15, 32), glow(0x4c1d95, 0.55))); g.lookAt(dir); this.add(g, p, 1.5, (u) => { g.scale.setScalar(Math.max(0.01, Math.sin(u * Math.PI))); g.rotateZ(0.1); }); }
        break;
      case 'zx_translation':
        // Speech-bubble tiles fan out, one per language in the crowd
        for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.38), glow([0xa7f3d0, 0x93c5fd, 0xfde68a][i % 3], 0.75)); this.add(m, at.clone().add(v(0, 2.6, 0)), 2, (u) => { const a = (i - 2.5) * 0.45; m.position.set(at.x + Math.sin(a) * (0.5 + u * 2.4), at.y + 2.7 + Math.cos(a) * u * 1.4, at.z); setOpacity(m, 0.8 * (1 - u)); }); }
        break;
      case 'zx_time_slowing': {
        const g = new THREE.Group();
        for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, i % 3 ? 0.5 : 1), glow(0xf5d0fe)); const a = (i / 12) * Math.PI * 2; m.position.set(Math.sin(a) * 5, 0, Math.cos(a) * 5); m.rotation.y = a; g.add(m); }
        const hand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 4.4).translate(0, 0, 2.2), glow(0xf5d0fe)); g.add(hand);
        this.add(g, at.clone().setY(0.2), 3, (u) => { hand.rotation.y = -u * u * 6; setOpacity(g, 0.85 * (1 - u)); });
        break;
      }
      case 'zx_x_ray_vision':
        for (const s of [-1, 1]) this.cone(at.clone().add(v(s * 0.09, 2, 0)), dir, 0xfb7185, 7, 0.7, 1.1);
        break;
      case 'zx_shockwave':
        for (let i = 0; i < 3; i++) this.ring(at.clone().add(v(0, 0.15 + i * 0.5, 0)), 0xffe0bd, 0.5, 8.6 - i * 1.6, 0.55 + i * 0.08, false, 0.05);
        break;
      case 'zx_vortex':
        for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.6 + i * 0.26, 0.05, 4, 28, Math.PI * 1.5).rotateX(Math.PI / 2), glow(0x9be8f7, 0.6)); this.add(m, at.clone().setY(0.3 + i * 0.55), 1.8, (u) => { m.rotation.y = -u * 24 - i * 0.6; setOpacity(m, 0.6 * (1 - u)); }); }
        break;
      case 'zx_animal_communication':
        for (let i = 0; i < 7; i++) { const g = new THREE.Group(); const wing = () => new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.14), new THREE.MeshBasicMaterial({ color: 0x3b4260, side: THREE.DoubleSide, transparent: true })); const l = wing(); const r = wing(); l.position.x = -0.16; r.position.x = 0.16; g.add(l, r); this.add(g, at, 4, (u) => { const a = u * 9 + i * 0.9; g.position.set(at.x + Math.cos(a) * (2 + i * 0.2), at.y + 2.6 + Math.sin(u * 7 + i) * 0.5, at.z + Math.sin(a) * (2 + i * 0.2)); g.rotation.set(-Math.PI / 2, 0, -a); l.rotation.y = Math.sin(u * 90 + i) * 0.8; r.rotation.y = -l.rotation.y; setOpacity(g, Math.min(1, (1 - u) * 4)); }); }
        break;
      case 'zx_genius': {
        const g = new THREE.Group();
        for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicMaterial({ color: 0xbfdbfe, wireframe: true, transparent: true })); m.position.set((i % 3 - 1) * 0.42, Math.floor(i / 3) * 0.42, 0); g.add(m); }
        this.add(g, at.clone().add(v(0, 2.7, 0)), 2.2, (u) => { g.rotation.y = u * 3; g.children.forEach((c, i) => c.scale.setScalar(Math.max(0.01, Math.min(1, u * 9 - i * 0.6)))); setOpacity(g, Math.min(1, (1 - u) * 3)); });
        break;
      }
      case 'zx_super_speed':
        for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.3, 3, 8), glow(i % 2 ? 0xd92f50 : 0xffffff, 0.35)); this.add(m, chest.clone().addScaledVector(dir, -i * 0.8), 0.5, (u) => { setOpacity(m, 0.35 * (1 - u) * (1 - i / 7)); }); }
        break;
      case 'zx_super_hearing':
        for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 5, 24, Math.PI), glow(0xd1fae5)); const side = i % 2 ? 1 : -1; m.rotation.z = -side * Math.PI / 2; this.add(m, at.clone().add(v(side * 0.4, 2, 0)), 1.6, (u) => { m.scale.setScalar(Math.max(0.05, (1 - u) * (1.4 + i * 0.3))); setOpacity(m, u * 0.9); }); }
        break;
      default: break; // zx_skeletal_arm has its own system in SkeletalArm.ts
    }
  }

  get count() { return this.live.length; }

  update(dt: number) {
    this.live = this.live.filter((e) => {
      e.t += dt / e.life;
      if (e.t < 1) { e.tick(e.t, dt); return true; }
      this.free(e.obj);
      return false;
    });
  }
  private free(obj: THREE.Object3D) {
    this.scene.remove(obj);
    obj.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); });
  }
  clear() { this.live.forEach((e) => this.free(e.obj)); this.live = []; }
}
