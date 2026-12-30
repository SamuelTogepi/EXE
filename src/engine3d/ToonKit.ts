import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Cel-shading toolkit shared by EXE, allies, enemies and bosses.
 * Every body part is merged into ONE vertex-coloured mesh plus ONE ink-outline mesh, so a detailed
 * character stays at roughly 20 draw calls.
 */

let gradientTex: THREE.DataTexture | null = null;
export function toonGradient(): THREE.DataTexture {
  if (!gradientTex) {
    // AAA 5-band anime ramp (deep shadow -> bounce fill -> midtone -> crisp key -> soft highlight)
    // Gives much richer sculptural depth than harsh 2-band cel while keeping sharp anime character readability.
    const ramp = [62, 68, 76, 98, 128, 176, 198, 224, 248, 255, 255, 255];
    gradientTex = new THREE.DataTexture(new Uint8Array(ramp), ramp.length, 1, THREE.RedFormat);
    gradientTex.minFilter = THREE.LinearFilter;
    gradientTex.magFilter = THREE.LinearFilter;
    gradientTex.needsUpdate = true;
  }
  return gradientTex;
}

/** Checking each shader makes the browser wait for it to finish compiling, so only do that with ?debug in the address. */
export function tuneRenderer(r: THREE.WebGLRenderer): THREE.WebGLRenderer {
  r.debug.checkShaderErrors = new URLSearchParams(window.location.search).has('debug');
  return r;
}

/** Injects a sleek anime Fresnel rim-light + subtle top-hemisphere sheen into any MeshToonMaterial. */
export function applyRimLight(mat: THREE.MeshToonMaterial, colorHex = 0x99dcff, strength = 0.42, power = 3.0): THREE.MeshToonMaterial {
  const rimCol = new THREE.Color(colorHex);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimCol = { value: rimCol };
    shader.uniforms.uRimStr = { value: strength };
    shader.uniforms.uRimPow = { value: power };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRimCol;
        uniform float uRimStr;
        uniform float uRimPow;`
      )
      .replace(
        '#include <opaque_fragment>',
        `
        vec3 rimN = normalize(normal);
        vec3 rimV = normalize(vViewPosition);
        float fresnel = pow(clamp(1.0 - max(dot(rimN, rimV), 0.0), 0.0, 1.0), uRimPow);
        float topBias = clamp(rimN.y * 0.5 + 0.65, 0.25, 1.0);
        outgoingLight += uRimCol * fresnel * topBias * uRimStr;
        #include <opaque_fragment>`
      );
  };
  mat.customProgramCacheKey = () => `rim_${colorHex}_${strength}_${power}`;
  return mat;
}

export function toonMat(opts: Partial<THREE.MeshToonMaterialParameters> = {}, rim?: { color?: number; strength?: number; power?: number }): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient(), ...opts });
  if (rim !== undefined) applyRimLight(m, rim.color ?? 0x99dcff, rim.strength ?? 0.36, rim.power ?? 2.9);
  else applyRimLight(m, 0xa8d8ff, 0.24, 3.2);
  return m;
}

export function heroArmorMat(rimColor = 0x7fd8ff, rimStrength = 0.48): THREE.MeshToonMaterial {
  return applyRimLight(
    new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() }),
    rimColor,
    rimStrength,
    2.6
  );
}

export const INK = 0x070b1f;
const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });

type V3 = [number, number, number];
export interface PartOpts {
  p?: V3;
  r?: V3;
  s?: V3 | number;
  /** Skip the ink hull (use for thin decals laid on a surface). */
  flat?: boolean;
  /** Unlit, always-bright part (eyes, energy cores). */
  glow?: boolean;
}

function prepare(geo: THREE.BufferGeometry, color: number, o: PartOpts): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  const s = o.s === undefined ? [1, 1, 1] : typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s;
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...(o.p || [0, 0, 0])),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r || [0, 0, 0]))),
    new THREE.Vector3(s[0], s[1], s[2])
  );
  g.applyMatrix4(m);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function inkHull(src: THREE.BufferGeometry, thickness: number): THREE.BufferGeometry {
  const only = new THREE.BufferGeometry();
  only.setAttribute('position', src.attributes.position.clone());
  const g = mergeVertices(only, 1e-3);
  g.computeVertexNormals();
  const p = g.attributes.position as THREE.BufferAttribute;
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * thickness, p.getY(i) + n.getY(i) * thickness, p.getZ(i) + n.getZ(i) * thickness);
  g.deleteAttribute('normal');
  return g;
}

export class PartBuilder {
  private solid: THREE.BufferGeometry[] = [];
  private hull: THREE.BufferGeometry[] = [];
  private glow: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: number, o: PartOpts = {}): this {
    const g = prepare(geo, color, o);
    geo.dispose();
    (o.glow ? this.glow : this.solid).push(g);
    if (!o.flat) this.hull.push(g);
    return this;
  }

  /** Same part on both sides of the body (x mirrored by position/rotation, never by negative scale). */
  pair(make: () => THREE.BufferGeometry, color: number, o: PartOpts = {}): this {
    const p = o.p || [0, 0, 0];
    const r = o.r || [0, 0, 0];
    this.add(make(), color, o);
    this.add(make(), color, { ...o, p: [-p[0], p[1], p[2]], r: [r[0], -r[1], -r[2]] });
    return this;
  }

  build(mat: THREE.Material, outline = 0.014): THREE.Group {
    const group = new THREE.Group();
    if (this.solid.length) {
      const m = new THREE.Mesh(mergeGeometries(this.solid)!, mat);
      m.castShadow = true;
      m.name = 'solid';
      group.add(m);
    }
    if (this.hull.length && outline > 0) {
      const o = new THREE.Mesh(mergeGeometries(this.hull.map((g) => inkHull(g, outline).toNonIndexed()))!, inkMat);
      o.name = 'ink';
      group.add(o);
    }
    if (this.glow.length) {
      const e = new THREE.Mesh(mergeGeometries(this.glow)!, glowMat);
      e.name = 'glow';
      group.add(e);
    }
    return group;
  }
}

// ---------------- Shape helpers ----------------
export const rbox = (w: number, h: number, d: number, r = 0.03, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
/** Plain box / low-poly blob for props that are instanced many times. */
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const blob = (r: number) => new THREE.IcosahedronGeometry(r, 2);
export const ball = (r: number, ws = 16, hs = 12) => new THREE.SphereGeometry(r, ws, hs);
export const pill = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 10);
export const cone = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg);
export const cyl = (r0: number, r1: number, h: number, seg = 16) => new THREE.CylinderGeometry(r0, r1, h, seg);
export const ring = (r: number, tube: number, arc = Math.PI * 2, seg = 28) => new THREE.TorusGeometry(r, tube, 8, seg, arc);

/** Revolved profile of [radius, y] pairs listed bottom -> top. phi 0 = +Z (front), PI/2 = +X. */
export function lathe(profile: Array<[number, number]>, sx = 1, sz = 1, phi0 = 0, phiLen = Math.PI * 2, seg = 20, lift = 0): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r + lift), y)), seg, phi0, phiLen);
  g.scale(sx, 1, sz);
  return g;
}

/** Patch on a sphere whose poles sit at the ears: u sweeps front -> crown -> nape, v sweeps ear -> ear. */
export function crownPatch(R: number, u0: number, u1: number, v0: number, v1: number, nu = 16, nv = 16, dip = 0): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      const v = v0 + ((v1 - v0) * j) / nv;
      const across = 1 - Math.abs((j / nv) * 2 - 1);
      const u = THREE.MathUtils.lerp(u0 - dip * across, u1, i / nu);
      pos.push(R * Math.sin(v), R * Math.cos(v) * Math.sin(u), R * Math.cos(v) * Math.cos(u));
    }
  }
  const w = nv + 1;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * w + j;
    idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export interface LoftSection { z: number; w: number; y0: number; y1: number; pow?: number; x?: number }
/** Rounded cross-sections lofted along +Z (boots, wings, muzzles). */
export function loft(sections: LoftSection[], seg = 18): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const sp = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  sections.forEach((s) => {
    const e = 2 / (s.pow ?? 3);
    for (let i = 0; i < seg; i++) {
      const t = (i / seg) * Math.PI * 2;
      pos.push((s.x ?? 0) + (s.w / 2) * sp(Math.cos(t), e), (s.y0 + s.y1) / 2 + ((s.y1 - s.y0) / 2) * sp(Math.sin(t), e), s.z);
    }
  });
  for (let k = 0; k < sections.length - 1; k++) for (let i = 0; i < seg; i++) {
    const a = k * seg + i;
    const b = k * seg + ((i + 1) % seg);
    idx.push(a, b, a + seg, b, b + seg, a + seg);
  }
  const cap = (k: number, front: boolean) => {
    const s = sections[k];
    const c = pos.length / 3;
    pos.push(s.x ?? 0, (s.y0 + s.y1) / 2, s.z);
    for (let i = 0; i < seg; i++) {
      const a = k * seg + i;
      const b = k * seg + ((i + 1) % seg);
      if (front) idx.push(c, a, b);
      else idx.push(c, b, a);
    }
  };
  cap(0, false);
  cap(sections.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Tube through a closed loop of points (scarf folds, collars). */
export function loopTube(points: V3[], radius: number, seg = 48): THREE.BufferGeometry {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), true), seg, radius, 8, true);
}

/** Additive rim-light shell used for auras and energy bubbles. */
export function rimShell(geo: THREE.BufferGeometry, color: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  return new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0 }, uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){ float face = abs(dot(normalize(vN), normalize(vV)));
          float band = smoothstep(0.02, 0.35, face) * (1.0 - smoothstep(0.35, 0.8, face));
          float a = atan(vP.z, vP.x);
          float lick = n(vec2(a * 5.0, vP.y * 2.6 - uTime * 4.2)) * 0.65 + n(vec2(a * 11.0, vP.y * 6.0 - uTime * 7.0)) * 0.35;
          float up = smoothstep(1.05, -0.9, vP.y);
          gl_FragColor = vec4(uColor, band * smoothstep(0.42, 0.72, lick) * (0.35 + 0.65 * up) * uOpacity * 0.75); }`,
    })
  );
}
