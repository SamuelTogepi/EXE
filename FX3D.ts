import * as THREE from 'three';

/** Pooled floating damage / pickup numbers rendered as camera-facing sprites. */
export class DamageTextPool {
  private items: Array<{ sprite: THREE.Sprite; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; life: number; vel: number }> = [];
  private next = 0;

  constructor(scene: THREE.Scene, size = 28) {
    for (let i = 0; i < size; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
      sprite.scale.set(3.2, 0.8, 1);
      sprite.visible = false;
      sprite.renderOrder = 20;
      scene.add(sprite);
      this.items.push({ sprite, canvas, tex, life: 0, vel: 0 });
    }
  }

  spawn(pos: THREE.Vector3, text: string, color: string, big = false) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    const g = it.canvas.getContext('2d')!;
    g.clearRect(0, 0, 256, 64);
    g.font = `900 ${big ? 46 : 38}px Inter, system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 7;
    g.strokeStyle = 'rgba(5,8,20,0.9)';
    g.strokeText(text, 128, 34);
    g.fillStyle = color;
    g.fillText(text, 128, 34);
    it.tex.needsUpdate = true;
    it.sprite.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0, (Math.random() - 0.5) * 0.8));
    const s = big ? 1.25 : 1;
    it.sprite.scale.set(3.2 * s, 0.8 * s, 1);
    it.sprite.visible = true;
    it.life = 0.9;
    it.vel = 2.2;
  }

  update(dt: number) {
    for (const it of this.items) {
      if (it.life <= 0) continue;
      it.life -= dt;
      it.sprite.position.y += it.vel * dt;
      it.vel *= 0.94;
      (it.sprite.material as THREE.SpriteMaterial).opacity = Math.min(1, it.life / 0.35);
      if (it.life <= 0) it.sprite.visible = false;
    }
  }
}

/** Small billboard HP bar for regular enemies. */
export class HpBar {
  public sprite: THREE.Sprite;
  private canvas: HTMLCanvasElement;
  private tex: THREE.CanvasTexture;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 64;
    this.canvas.height = 10;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false }));
    this.sprite.scale.set(1.6, 0.25, 1);
    this.sprite.visible = false;
  }

  set(ratio: number, shielded: boolean) {
    const g = this.canvas.getContext('2d')!;
    g.clearRect(0, 0, 64, 10);
    g.fillStyle = 'rgba(5,8,20,0.85)';
    g.fillRect(0, 0, 64, 10);
    g.fillStyle = shielded ? '#fb923c' : '#f43f5e';
    g.fillRect(1, 1, Math.max(0, 62 * ratio), 8);
    this.tex.needsUpdate = true;
    this.sprite.visible = ratio < 1 && ratio > 0;
  }
}

/** Shared geometry/material cache for projectiles to avoid per-shot allocations. */
export class ProjectileAssets {
  private geos = new Map<string, THREE.BufferGeometry>();
  private mats = new Map<number, THREE.MeshBasicMaterial>();

  geo(kind: string, radius: number): THREE.BufferGeometry {
    const key = `${kind}_${radius.toFixed(2)}`;
    let g = this.geos.get(key);
    if (!g) {
      g = kind === 'slab' ? new THREE.DodecahedronGeometry(radius) : kind === 'pillar' ? new THREE.CylinderGeometry(radius, radius, 7, 12) : new THREE.SphereGeometry(radius, 10, 8);
      this.geos.set(key, g);
    }
    return g;
  }

  mat(color: number): THREE.MeshBasicMaterial {
    let m = this.mats.get(color);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
      this.mats.set(color, m);
    }
    return m;
  }
}

export function makeWaypointBeacon(): THREE.Group {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.9, 90, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  beam.position.y = 45;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.2, 2.8, 32),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.3;
  ring.name = 'wpRing';
  g.add(beam, ring);
  return g;
}

export function makeReticle(): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 0.94, 4, 1),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false, depthWrite: false })
  );
  m.renderOrder = 15;
  m.visible = false;
  return m;
}

let dot: THREE.CanvasTexture | null = null;
/** Soft round particle sprite (PointsMaterial draws squares without one). */
export function softDot(): THREE.CanvasTexture {
  if (!dot) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    dot = new THREE.CanvasTexture(c);
  }
  return dot;
}

/** Flat crescent in the XZ plane, swept by uK (0..1). */
export function makeSlash(): THREE.Mesh {
  const g = new THREE.RingGeometry(0.75, 1.75, 40, 1, Math.PI * 0.02, Math.PI * 0.96);
  g.rotateX(Math.PI / 2); // arc opens toward +Z
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 }, uColor: { value: new THREE.Color(0x7fe9ff) } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform float uK; uniform vec3 uColor;
      void main(){ float a = atan(vP.z, vP.x) / 3.14159; float r = (length(vP.xz) - 0.75);
        float head = uK * 1.5; float tail = smoothstep(head - 0.65, head, a) * step(a, head);
        float body = smoothstep(0.0, 0.75, r) * smoothstep(1.0, 0.9, r);
        float fade = 1.0 - smoothstep(0.55, 1.0, uK);
        gl_FragColor = vec4(mix(uColor, vec3(1.0), smoothstep(0.7, 0.95, r)), tail * body * fade * 0.95); }`,
  }));
  m.visible = false;
  m.renderOrder = 6;
  return m;
}
