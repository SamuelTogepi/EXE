import * as THREE from 'three';

/** Elite Riftborn. Each one changes how a fight should be played, not just how long it takes. */
export type EliteKind = 'swift' | 'volatile' | 'commander';

export const ELITE_ORDER: EliteKind[] = ['commander', 'volatile', 'swift'];
export const ELITES: Record<EliteKind, { label: string; color: number; hp: number; tip: string }> = {
  swift: { label: 'SWIFT', color: 0x5fe8ff, hp: 1.5, tip: 'SWIFT RIFTBORN: IT ACTS FASTER. FREEZE IT OR CHAIN IT DOWN' },
  volatile: { label: 'VOLATILE', color: 0xff7a3c, hp: 1.6, tip: 'VOLATILE RIFTBORN: IT EXPLODES WHEN BEATEN. DROP IT NEXT TO THE OTHERS' },
  commander: { label: 'COMMANDER', color: 0xffd34d, hp: 2, tip: 'COMMANDER: IT PROTECTS ITS PACK. TAKE IT DOWN FIRST' },
};
export const COMMAND_RANGE = 13;
export const BLAST_RADIUS = 5;

/** Ground ring and name tag carried by an elite. */
export function makeEliteMark(kind: EliteKind, height: number): THREE.Group {
  const def = ELITES[kind];
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1.0, 6, 1),
    new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  ring.name = 'eliteRing';
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 44;
  const x = c.getContext('2d')!;
  x.font = "900 32px 'Exo 2', system-ui, sans-serif";
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineWidth = 8;
  x.strokeStyle = 'rgba(5,8,20,0.92)';
  x.strokeText(def.label, 128, 23);
  x.fillStyle = `#${def.color.toString(16).padStart(6, '0')}`;
  x.fillText(def.label, 128, 23);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  tag.scale.set(2.1, 0.36, 1);
  tag.position.y = height + 0.86;
  g.add(ring, tag);
  return g;
}

/** Gold tethers from a Commander to everything it is protecting. */
export class CommandLinks {
  private readonly max = 12;
  private lines: THREE.LineSegments;
  private n = 0;

  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.max * 6), 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.75, depthWrite: false }));
    this.lines.frustumCulled = false;
    scene.add(this.lines);
  }
  begin() { this.n = 0; }
  link(a: THREE.Vector3, b: THREE.Vector3) {
    if (this.n >= this.max) return;
    const p = this.lines.geometry.attributes.position as THREE.BufferAttribute;
    p.setXYZ(this.n * 2, a.x, a.y, a.z);
    p.setXYZ(this.n * 2 + 1, b.x, b.y, b.z);
    this.n++;
  }
  end(time: number) {
    this.lines.visible = this.n > 0;
    this.lines.geometry.setDrawRange(0, this.n * 2);
    (this.lines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.lines.material as THREE.LineBasicMaterial).opacity = 0.5 + Math.sin(time * 6) * 0.22;
  }
}

/** Marked explosions: a ring fills up on the ground, then everything inside is hit. */
export class Detonations {
  private items: Array<{ pos: THREE.Vector3; t: number; total: number; ring: THREE.Mesh; fill: THREE.Mesh }> = [];
  constructor(private readonly scene: THREE.Scene) {}

  add(pos: THREE.Vector3, seconds: number) {
    const mat = (o: number) => new THREE.MeshBasicMaterial({ color: 0xff5a2c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(BLAST_RADIUS - 0.22, BLAST_RADIUS, 44), mat(0.95));
    const fill = new THREE.Mesh(new THREE.CircleGeometry(BLAST_RADIUS, 40), mat(0.32));
    for (const m of [ring, fill]) { m.rotation.x = -Math.PI / 2; m.position.copy(pos).y += 0.1; m.renderOrder = 2; this.scene.add(m); }
    fill.scale.setScalar(0.01);
    this.items.push({ pos: pos.clone(), t: seconds, total: seconds, ring, fill });
  }

  update(dt: number, explode: (pos: THREE.Vector3) => void) {
    // Copied first: an explosion can defeat another Volatile and add to the list
    for (const d of [...this.items]) {
      d.t -= dt;
      d.fill.scale.setScalar(Math.max(0.01, 1 - d.t / d.total));
      if (d.t > 0) continue;
      this.drop(d);
      explode(d.pos);
    }
  }
  clear() { [...this.items].forEach((d) => this.drop(d)); }
  get count() { return this.items.length; }
  private drop(d: (typeof this.items)[number]) {
    this.items = this.items.filter((o) => o !== d);
    for (const m of [d.ring, d.fill]) { this.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  }
}
