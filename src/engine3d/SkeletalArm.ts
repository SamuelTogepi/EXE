/**
 * Skeletal Arm Manipulation, Model ZX's signature power.
 *
 * The street cracks and slabs tilt up, then an enormous human arm bone bursts out in a shower of rock.
 * It then grabs (fingers close), strikes (falls flat) or shields (stands with its palm out) before sinking back.
 */
import * as THREE from 'three';

export type ArmMode = 'grab' | 'strike' | 'shield';
interface Arm {
  root: THREE.Group; arm: THREE.Group; fore: THREE.Group; fingers: THREE.Group[]; slabs: THREE.Mesh[]; rocks: Array<{ m: THREE.Mesh; v: THREE.Vector3 }>;
  crack: THREE.LineSegments; dust: THREE.Mesh; at: THREE.Vector3; mode: ArmMode; t: number; hit: boolean;
}
const DEPTH = 9.6;
const RISE = 0.38;
const HOLD: Record<ArmMode, number> = { grab: 1.1, strike: 1.0, shield: 4 };
const SINK = 0.8;

export class SkeletalArmFX {
  private arms: Arm[] = [];
  onErupt: (at: THREE.Vector3) => void = () => undefined;
  onExtended: (at: THREE.Vector3, mode: ArmMode) => void = () => undefined;
  constructor(private scene: THREE.Scene) {}

  summon(target: THREE.Vector3, mode: ArmMode) {
    const at = target.clone().setY(0);
    const bone = new THREE.MeshLambertMaterial({ color: 0xeee8d5, emissive: 0x2a251c });
    const joint = new THREE.MeshLambertMaterial({ color: 0xd3caaf, emissive: 0x1d1a14 });
    const stone = new THREE.MeshLambertMaterial({ color: 0x5b5f6e, transparent: true });
    const soil = new THREE.MeshLambertMaterial({ color: 0x6b5139, transparent: true });
    const root = new THREE.Group();
    root.position.copy(at);
    root.rotation.y = Math.random() * Math.PI * 2;
    const part = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      p.add(mesh);
      return mesh;
    };
    // Humerus, then the two forearm bones, wrist, palm bones and jointed fingers
    const arm = new THREE.Group();
    root.add(arm);
    part(new THREE.CylinderGeometry(0.42, 0.55, 4, 10), bone, arm, 0, 2, 0);
    part(new THREE.SphereGeometry(0.62, 12, 9), joint, arm, -0.25, 4.1, 0);
    part(new THREE.SphereGeometry(0.55, 12, 9), joint, arm, 0.35, 4.1, 0);
    const fore = new THREE.Group();
    fore.position.y = 4.3;
    arm.add(fore);
    part(new THREE.CylinderGeometry(0.24, 0.32, 3.3, 8), bone, fore, -0.32, 1.7, 0).rotation.z = 0.05;
    part(new THREE.CylinderGeometry(0.2, 0.27, 3.3, 8), bone, fore, 0.32, 1.7, 0).rotation.z = -0.05;
    for (let i = 0; i < 6; i++) part(new THREE.SphereGeometry(0.24, 8, 6), joint, fore, (i % 3 - 1) * 0.34, 3.45 + Math.floor(i / 3) * 0.28, 0);
    const fingers: THREE.Group[] = [];
    for (let i = 0; i < 5; i++) {
      const thumb = i === 0;
      const x = thumb ? -0.62 : -0.66 + i * 0.36;
      if (!thumb) part(new THREE.CylinderGeometry(0.11, 0.14, 1, 7), bone, fore, x * 0.8, 4.35, 0).rotation.z = -x * 0.18;
      const lengths = thumb ? [0.6, 0.5] : [0.75, 0.55, 0.42];
      let parent: THREE.Object3D = fore;
      lengths.forEach((len, j) => {
        const g = new THREE.Group();
        if (j === 0) { g.position.set(x, thumb ? 3.9 : 4.9, 0); g.rotation.z = thumb ? 0.85 : -(x + 0.05) * 0.28; } else g.position.y = lengths[j - 1];
        part(new THREE.SphereGeometry(0.15 - j * 0.02, 8, 6), joint, g, 0, 0, 0);
        part(new THREE.CylinderGeometry(0.085 - j * 0.012, 0.115 - j * 0.012, len, 7), bone, g, 0, len / 2, 0);
        parent.add(g);
        parent = g;
        fingers.push(g);
      });
    }
    // Broken paving tilted outward round the hole
    const slabs: THREE.Mesh[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.2;
      const s = part(new THREE.BoxGeometry(1 + (i % 3) * 0.3, 0.22, 0.9), i % 3 ? stone : soil, root, Math.cos(a) * 1.7, 0, Math.sin(a) * 1.7);
      s.rotation.y = -a;
      slabs.push(s);
    }
    const rocks = Array.from({ length: 16 }, (_, i) => {
      const a = i * 2.4;
      return { m: part(new THREE.DodecahedronGeometry(0.14 + (i % 4) * 0.08, 0), i % 2 ? stone : soil, root, Math.cos(a), 0.2, Math.sin(a)), v: new THREE.Vector3(Math.cos(a) * (3 + (i % 5)), 8 + (i % 6) * 1.3, Math.sin(a) * (3 + (i % 5))) };
    });
    // Jagged cracks spreading from the hole
    const pts: number[] = [];
    for (let i = 0; i < 11; i++) {
      let a = (i / 11) * Math.PI * 2;
      let x = 0;
      let z = 0;
      for (let k = 0; k < 6; k++) { a += (Math.random() - 0.5) * 0.9; const nx = x + Math.cos(a) * 0.8; const nz = z + Math.sin(a) * 0.8; pts.push(x, 0.09, z, nx, 0.09, nz); x = nx; z = nz; }
    }
    const crack = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color: 0x120d0a, transparent: true }));
    root.add(crack);
    const dust = new THREE.Mesh(new THREE.TorusGeometry(1, 0.42, 6, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xa8977d, transparent: true, depthWrite: false }));
    dust.position.y = 0.3;
    root.add(dust);
    this.scene.add(root);
    this.arms.push({ root, arm, fore, fingers, slabs, rocks, crack, dust, at, mode, t: 0, hit: false });
    this.onErupt(at);
  }

  update(dt: number) {
    this.arms = this.arms.filter((a) => {
      a.t += dt;
      const rise = Math.min(1, a.t / RISE);
      const up = 1 - (1 - rise) ** 3;
      const act = THREE.MathUtils.smoothstep(a.t, RISE, RISE + 0.22);
      const sink = Math.max(0, (a.t - RISE - HOLD[a.mode]) / SINK);
      a.arm.position.y = -DEPTH * (1 - up) - DEPTH * sink * sink - (a.mode === 'grab' ? 1.2 : 2);
      a.arm.rotation.x = a.mode === 'strike' ? act * 0.75 : 0;
      a.fore.rotation.x = a.mode === 'strike' ? act * 0.85 : a.mode === 'grab' ? act * 0.4 : -0.08;
      const curl = a.mode === 'grab' ? act * 1.15 : a.mode === 'shield' ? 0.05 : 0.25 + act * 0.2;
      a.fingers.forEach((f) => { f.rotation.x += (curl - f.rotation.x) * Math.min(1, dt * 14); });
      a.slabs.forEach((s, i) => { s.rotation.z = up * (0.4 + (i % 3) * 0.16); s.position.y = up * 0.25; });
      a.rocks.forEach(({ m, v }) => { if (m.position.y < 0.05 && v.y < 0) return; v.y -= 24 * dt; m.position.addScaledVector(v, dt); m.rotation.x += dt * 6; });
      a.crack.scale.setScalar(0.3 + up * 0.8);
      const puff = Math.min(1, a.t / 0.9);
      a.dust.scale.setScalar(1 + puff * 4);
      (a.dust.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - puff);
      if (!a.hit && a.t >= RISE + 0.12) { a.hit = true; this.onExtended(a.at, a.mode); }
      if (sink > 0) for (const o of [a.slabs[0], a.slabs[1]]) (o.material as THREE.Material).opacity = 1 - sink;
      if (sink < 1) return true;
      this.free(a);
      return false;
    });
  }

  private free(a: Arm) {
    this.scene.remove(a.root);
    a.root.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); });
  }
  clear() { this.arms.forEach((a) => this.free(a)); this.arms = []; }
}
