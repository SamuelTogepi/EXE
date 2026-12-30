import * as THREE from 'three';

/** Pooled floating damage / pickup numbers rendered as camera-facing sprites. */
export class DamageTextPool {
  private items: Array<{ sprite: THREE.Sprite; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; life: number; maxLife: number; vel: number; vy: number; pop: number }> = [];
  private next = 0;

  constructor(scene: THREE.Scene, size = 36) {
    for (let i = 0; i < size; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 72;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
      sprite.scale.set(3.2, 0.9, 1);
      sprite.visible = false;
      sprite.renderOrder = 20;
      scene.add(sprite);
      this.items.push({ sprite, canvas, tex, life: 0, maxLife: 1, vel: 0, vy: 0, pop: 0 });
    }
  }

  spawn(pos: THREE.Vector3, text: string, color: string, big = false) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    const g = it.canvas.getContext('2d')!;
    g.clearRect(0, 0, 256, 72);
    g.font = `900 ${big ? 46 : 36}px 'Exo 2', Inter, system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = big ? 9 : 7;
    g.strokeStyle = 'rgba(5,8,20,0.92)';
    g.strokeText(text, 128, 38);
    // Hot gradient fill for big hits
    if (big) {
      const grad = g.createLinearGradient(0, 10, 0, 64);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, color);
      grad.addColorStop(1, color);
      g.fillStyle = grad;
    } else {
      g.fillStyle = color;
    }
    g.fillText(text, 128, 38);
    it.tex.needsUpdate = true;
    it.sprite.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0, (Math.random() - 0.5) * 0.9));
    const s = big ? 1.3 : 1;
    it.sprite.scale.set(3.2 * s, 0.9 * s, 1);
    it.sprite.visible = true;
    it.maxLife = it.life = big ? 1.15 : 0.9;
    it.vel = 2.4;
    it.vy = (Math.random() - 0.5) * 1.2;
    it.pop = 1;
  }

  update(dt: number) {
    for (const it of this.items) {
      if (it.life <= 0) continue;
      it.life -= dt;
      it.sprite.position.y += it.vel * dt;
      it.sprite.position.x += it.vy * dt;
      it.vel *= 0.94;
      it.pop = Math.max(0, it.pop - dt * 4);
      const grow = 1 + it.pop * 0.35;
      const base = it.maxLife > 1 ? 1.3 : 1;
      it.sprite.scale.set(3.2 * base * grow, 0.9 * base * grow, 1);
      (it.sprite.material as THREE.SpriteMaterial).opacity = Math.min(1, it.life / 0.35);
      if (it.life <= 0) it.sprite.visible = false;
    }
  }
}

/** Rounded rectangle path. `CanvasRenderingContext2D.roundRect` only exists from iOS 16, and iOS 15 is supported. */
function roundedPath(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + k, y);
  g.arcTo(x + w, y, x + w, y + h, k);
  g.arcTo(x + w, y + h, x, y + h, k);
  g.arcTo(x, y + h, x, y, k);
  g.arcTo(x, y, x + w, y, k);
  g.closePath();
}

/** Small billboard HP bar for regular enemies. */
export class HpBar {
  public sprite: THREE.Sprite;
  private canvas: HTMLCanvasElement;
  private tex: THREE.CanvasTexture;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 72;
    this.canvas.height = 12;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false }));
    this.sprite.scale.set(1.7, 0.28, 1);
    this.sprite.visible = false;
  }

  set(ratio: number, shielded: boolean) {
    const g = this.canvas.getContext('2d')!;
    g.clearRect(0, 0, 72, 12);
    g.fillStyle = 'rgba(5,8,20,0.85)';
    roundedPath(g, 0, 0, 72, 12, 4);
    g.fill();
    const w = Math.max(0, 68 * ratio);
    const grad = g.createLinearGradient(0, 0, 72, 0);
    if (shielded) { grad.addColorStop(0, '#fbbf24'); grad.addColorStop(1, '#fb923c'); }
    else if (ratio > 0.5) { grad.addColorStop(0, '#f43f5e'); grad.addColorStop(1, '#fb7185'); }
    else { grad.addColorStop(0, '#be123c'); grad.addColorStop(1, '#f43f5e'); }
    g.fillStyle = grad;
    if (w > 0) {
      roundedPath(g, 2, 2, w, 8, 3);
      g.fill();
    }
    // Segment ticks
    g.fillStyle = 'rgba(5,8,20,0.6)';
    for (let i = 1; i < 4; i++) g.fillRect(2 + (68 / 4) * i, 2, 1, 8);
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
      g = kind === 'slab' ? new THREE.DodecahedronGeometry(radius)
        : kind === 'pillar' ? new THREE.CylinderGeometry(radius, radius, 7, 12)
          : kind === 'feather' ? new THREE.ConeGeometry(radius * 0.5, radius * 3.2, 5)
            : new THREE.SphereGeometry(radius, 12, 9);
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

/** Pooled expanding shockwave rings for slams, parries, boss phases. */
export class ShockwavePool {
  private items: Array<{ mesh: THREE.Mesh; life: number; maxLife: number; maxR: number }> = [];
  private next = 0;

  constructor(scene: THREE.Scene, size = 10) {
    for (let i = 0; i < size; i++) {
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 1, 48),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.renderOrder = 7;
      scene.add(mesh);
      this.items.push({ mesh, life: 0, maxLife: 1, maxR: 6 });
    }
  }

  spawn(pos: THREE.Vector3, color: number, maxR = 6, dur = 0.55, y = 0.25) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    (it.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    it.mesh.position.set(pos.x, pos.y + y, pos.z);
    it.mesh.visible = true;
    it.maxLife = it.life = dur;
    it.maxR = maxR;
  }

  update(dt: number) {
    for (const it of this.items) {
      if (it.life <= 0) continue;
      it.life -= dt;
      const k = 1 - Math.max(0, it.life / it.maxLife);
      const eased = 1 - Math.pow(1 - k, 3);
      const r = 0.5 + eased * it.maxR;
      it.mesh.scale.set(r, r, 1);
      (it.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
      if (it.life <= 0) it.mesh.visible = false;
    }
  }
}

/** Vertical light pillars for spawns, rescues, checkpoint claims. */
export class PillarFlashPool {
  private items: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  private next = 0;

  constructor(scene: THREE.Scene, size = 8) {
    for (let i = 0; i < size; i++) {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.7, 1.1, 14, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
      );
      mesh.visible = false;
      mesh.renderOrder = 7;
      scene.add(mesh);
      this.items.push({ mesh, life: 0, maxLife: 1 });
    }
  }

  spawn(pos: THREE.Vector3, color: number, dur = 0.7, height = 14) {
    const it = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    (it.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    it.mesh.position.set(pos.x, pos.y + height / 2, pos.z);
    it.mesh.scale.set(1, height / 14, 1);
    it.mesh.visible = true;
    it.maxLife = it.life = dur;
  }

  update(dt: number) {
    for (const it of this.items) {
      if (it.life <= 0) continue;
      it.life -= dt;
      const k = it.life / it.maxLife;
      (it.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(k * Math.PI) * 0.75;
      const s = 1 + (1 - k) * 0.8;
      it.mesh.scale.x = s;
      it.mesh.scale.z = s;
      if (it.life <= 0) it.mesh.visible = false;
    }
  }
}

/** Ribbon trail for melee swings, dives and blinks. */
export class Trail {
  public mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private pts: THREE.Vector3[] = [];
  private max = 14;
  private life = 0;

  constructor(color = 0x7fe9ff) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.max * 2 * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < this.max - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uFade: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uFade; void main(){ gl_FragColor = vec4(uColor, uFade * 0.7); }',
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  setColor(c: number) { (this.mat.uniforms.uColor.value as THREE.Color).setHex(c); }

  push(p: THREE.Vector3, width = 0.35) {
    this.pts.unshift(p.clone());
    if (this.pts.length > this.max) this.pts.pop();
    this.life = 0.35;
    this.mesh.visible = true;
    const attr = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.max; i++) {
      const pt = this.pts[Math.min(i, this.pts.length - 1)] ?? p;
      const taper = width * (1 - i / this.max);
      attr.setXYZ(i * 2, pt.x, pt.y + taper, pt.z);
      attr.setXYZ(i * 2 + 1, pt.x, pt.y - taper, pt.z);
    }
    attr.needsUpdate = true;
  }

  update(dt: number) {
    if (this.life <= 0) { this.mesh.visible = false; this.pts.length = 0; return; }
    this.life -= dt;
    this.mat.uniforms.uFade.value = Math.max(0, this.life / 0.35);
  }
}

export function makeWaypointBeacon(): THREE.Group {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const x = c.getContext('2d')!;
  const fade = x.createLinearGradient(0, 256, 0, 0);
  fade.addColorStop(0, 'rgba(255,255,255,0)');
  fade.addColorStop(0.07, 'rgba(255,255,255,0.15)');
  fade.addColorStop(0.2, 'rgba(255,255,255,0.75)');
  fade.addColorStop(0.55, 'rgba(255,255,255,0.45)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = fade;
  x.fillRect(0, 0, 4, 256);
  const alpha = new THREE.CanvasTexture(c);
  const column = (r: number, color: number, opacity: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 60, 14, 1, true), new THREE.MeshBasicMaterial({ color, map: alpha, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    m.position.y = 30;
    return m;
  };
  const beam = column(0.75, 0xffb52e, 0.4);
  const beam2 = column(0.2, 0xffe39a, 0.7);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.2, 2.8, 32),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.3;
  ring.name = 'wpRing';
  const chev = new THREE.Mesh(
    new THREE.ConeGeometry(0.8, 1.6, 4),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 })
  );
  chev.position.y = 6;
  chev.rotation.x = Math.PI;
  chev.name = 'wpChev';
  g.add(beam, beam2, ring, chev);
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
