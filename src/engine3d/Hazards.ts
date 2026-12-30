import * as THREE from 'three';

type Hit = (damage: number, from: THREE.Vector3) => void;
interface Wave { pos: THREE.Vector3; r: number; speed: number; max: number; damage: number; mesh: THREE.Mesh; delay: number; hit: boolean }
interface Beam { origin: () => THREE.Vector3; arms: number; angle: number; spin: number; warm: number; t: number; length: number; damage: number; group: THREE.Group; mats: THREE.MeshBasicMaterial[]; cd: number }
interface Lane { from: THREE.Vector3; dir: THREE.Vector3; length: number; width: number; t: number; total: number; mesh: THREE.Mesh }

const flat = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });

/** Boss area attacks. Each one is drawn exactly where it hurts, and each has a clean answer: jump, dodge or walk. */
export class Hazards {
  private waves: Wave[] = [];
  private beams: Beam[] = [];
  private lanes: Lane[] = [];
  private arena: THREE.Mesh[] = [];

  constructor(private scene: THREE.Scene) {}

  /** Expanding ground ring: jump over it or dodge through it. */
  wave(pos: THREE.Vector3, color: number, damage: number, speed = 13, max = 30, delay = 0) {
    const g = new THREE.TorusGeometry(1, 0.045, 6, 72);
    g.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }));
    mesh.position.copy(pos).y += 0.35;
    mesh.visible = false;
    this.scene.add(mesh);
    this.waves.push({ pos: pos.clone(), r: 1, speed, max, damage, mesh, delay, hit: false });
  }

  /** Slowly turning beams centred on the boss: walk with the rotation or dodge through. */
  beam(origin: () => THREE.Vector3, arms: number, color: number, damage: number, spin: number, seconds: number, angle: number, length = 27) {
    const group = new THREE.Group();
    const mats: THREE.MeshBasicMaterial[] = [];
    for (let i = 0; i < arms; i++) {
      const arm = new THREE.Group();
      arm.rotation.y = (i / arms) * Math.PI * 2;
      const guide = new THREE.Mesh(new THREE.PlaneGeometry(1.5, length).rotateX(-Math.PI / 2).translate(0, 0.1, length / 2), flat(color, 0.4));
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, length, 10).rotateX(Math.PI / 2).translate(0, 1.1, length / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }));
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, length, 12, 1, true).rotateX(Math.PI / 2).translate(0, 1.1, length / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      arm.add(guide, core, glow);
      mats.push(guide.material as THREE.MeshBasicMaterial, core.material as THREE.MeshBasicMaterial, glow.material as THREE.MeshBasicMaterial);
      group.add(arm);
    }
    this.scene.add(group);
    this.beams.push({ origin, arms, angle, spin, warm: 0.9, t: seconds, length, damage, group, mats, cd: 0 });
  }

  /** Red floor lane showing where a dash is about to travel. */
  lane(from: THREE.Vector3, dir: THREE.Vector3, length: number, width: number, seconds: number) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2).translate(0, 0, length / 2), flat(0xff3b4e, 0.35));
    mesh.position.copy(from).y += 0.12;
    mesh.rotation.y = Math.atan2(dir.x, dir.z);
    this.scene.add(mesh);
    this.lanes.push({ from: from.clone(), dir: dir.clone(), length, width, t: seconds, total: seconds, mesh });
  }

  /** Sealed arena walls while a boss is alive. */
  setArena(kind: 'none' | 'skyway' | 'spire' | 'plaza') {
    this.arena.forEach((m) => { this.scene.remove(m); m.geometry.dispose(); });
    this.arena = [];
    const add = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
      m.position.set(x, y, z);
      this.scene.add(m);
      this.arena.push(m);
    };
    if (kind === 'skyway') {
      add(new THREE.PlaneGeometry(148, 7), 0xff3b4e, 0, 14.5, -166.9);
      add(new THREE.PlaneGeometry(148, 7), 0xff3b4e, 0, 14.5, -153.1);
      add(new THREE.PlaneGeometry(14, 7).rotateY(Math.PI / 2), 0xff3b4e, 74.5, 14.5, -160);
      add(new THREE.PlaneGeometry(14, 7).rotateY(Math.PI / 2), 0xff3b4e, -74.5, 14.5, -160);
    } else if (kind === 'spire') add(new THREE.CylinderGeometry(28, 28, 12, 48, 1, true), 0xff66e0, 0, 6, -105);
    else if (kind === 'plaza') add(new THREE.CylinderGeometry(34, 34, 14, 48, 1, true), 0xff5f9e, 0, 7, 0);
  }

  clear() {
    this.waves.forEach((w) => this.scene.remove(w.mesh));
    this.beams.forEach((b) => this.scene.remove(b.group));
    this.lanes.forEach((l) => this.scene.remove(l.mesh));
    this.waves = [];
    this.beams = [];
    this.lanes = [];
    this.setArena('none');
  }

  get active() { return this.beams.length > 0; }

  update(dt: number, time: number, player: THREE.Vector3, hit: Hit) {
    this.arena.forEach((m) => { (m.material as THREE.MeshBasicMaterial).opacity = 0.13 + Math.sin(time * 2.2) * 0.05; });
    this.waves = this.waves.filter((w) => {
      if ((w.delay -= dt) > 0) return true;
      w.mesh.visible = true;
      w.r += w.speed * dt;
      w.mesh.scale.set(w.r, Math.max(2.5, 9 - w.r * 0.2), w.r);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (w.max - w.r) / 5);
      const d = Math.hypot(player.x - w.pos.x, player.z - w.pos.z);
      if (!w.hit && Math.abs(d - w.r) < 0.7 && player.y - w.pos.y < 0.85) { w.hit = true; hit(w.damage, w.pos); }
      if (w.r < w.max) return true;
      this.scene.remove(w.mesh);
      return false;
    });
    this.beams = this.beams.filter((b) => {
      const o = b.origin();
      b.group.position.set(o.x, o.y, o.z);
      if (b.warm > 0) {
        b.warm -= dt;
        b.mats.forEach((m, i) => { m.opacity = i % 3 === 0 ? 0.25 + 0.3 * Math.abs(Math.sin(time * 16)) : 0; });
      } else {
        b.t -= dt;
        b.angle += b.spin * dt;
        b.mats.forEach((m, i) => { m.opacity = i % 3 === 0 ? 0.35 : i % 3 === 1 ? 0.95 : 0.5 + Math.sin(time * 40) * 0.12; });
        b.cd -= dt;
        const dx = player.x - o.x;
        const dz = player.z - o.z;
        for (let i = 0; i < b.arms && b.cd <= 0; i++) {
          const a = b.angle + (i / b.arms) * Math.PI * 2;
          const along = dx * Math.sin(a) + dz * Math.cos(a);
          const off = Math.abs(dx * Math.cos(a) - dz * Math.sin(a));
          if (along > 0 && along < b.length && off < 0.95 && player.y - o.y < 1.9) { b.cd = 0.7; hit(b.damage, o); }
        }
      }
      b.group.rotation.y = b.angle;
      if (b.t > 0) return true;
      this.scene.remove(b.group);
      return false;
    });
    this.lanes = this.lanes.filter((l) => {
      l.t -= dt;
      (l.mesh.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.4 * (1 - l.t / l.total);
      if (l.t > 0) return true;
      this.scene.remove(l.mesh);
      return false;
    });
  }
}
