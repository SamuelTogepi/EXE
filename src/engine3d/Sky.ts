import * as THREE from 'three';
import { softDot } from './FX3D';

interface SkyKey {
  t: number;
  top: THREE.Color;
  mid: THREE.Color;
  horizon: THREE.Color;
  cloud: THREE.Color;
  sun: THREE.Color;
  sunI: number;
  hemiI: number;
  night: number;
  label: string;
}

const K = (t: number, top: number, mid: number, horizon: number, cloud: number, sun: number, sunI: number, hemiI: number, night: number, label: string): SkyKey => ({
  t, top: new THREE.Color(top), mid: new THREE.Color(mid), horizon: new THREE.Color(horizon), cloud: new THREE.Color(cloud), sun: new THREE.Color(sun), sunI, hemiI, night, label,
});

// Light intensities are physical (three.js r155+): about 3 is full daylight.
const KEYS: SkyKey[] = [
  K(0.0, 0x3569d6, 0x86b4f5, 0xffd9a8, 0xfff0dc, 0xffe2b8, 2.5, 1.5, 0.12, 'Golden Hour'),
  K(0.16, 0x37359a, 0xc866ae, 0xff9a5e, 0xffb59a, 0xffb27a, 2.2, 1.35, 0.45, 'Sunset'),
  K(0.3, 0x141c56, 0x3a3f97, 0x7c62b8, 0x5560ac, 0x9db4ff, 1.35, 1.35, 1.0, 'Night'),
  K(0.52, 0x0f1a4e, 0x2a4490, 0x4f7cc4, 0x4a66ac, 0xa9c2ff, 1.35, 1.35, 1.0, 'Night'),
  K(0.66, 0x3d5fc4, 0xe79cc0, 0xffc79a, 0xffd3cf, 0xffd0a4, 2.0, 1.4, 0.4, 'Dawn'),
  K(0.8, 0x1f74e0, 0x6cb8f7, 0xcdefff, 0xffffff, 0xfff6e2, 2.7, 1.6, 0.0, 'Day'),
  K(1.0, 0x3569d6, 0x86b4f5, 0xffd9a8, 0xfff0dc, 0xffe2b8, 2.5, 1.5, 0.12, 'Golden Hour'),
];

export class SkySystem {
  private dome: THREE.Mesh;
  private u = {
    top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, cloud: { value: new THREE.Color() },
    sunCol: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(-0.55, 0.22, -0.8).normalize() }, uTime: { value: 0 }, night: { value: 0 }, cover: { value: 0 },
  };
  private stars: THREE.Points;
  private rift: THREE.Group;
  private riftMats: THREE.MeshBasicMaterial[] = [];
  private moon: THREE.Group;
  private moonMat: THREE.MeshBasicMaterial;
  private haloMat: THREE.MeshBasicMaterial;
  private meteors: THREE.LineSegments;
  private meteorState: Array<{ p: THREE.Vector3; v: THREE.Vector3; wait: number; life: number }>;
  private lastTime = 0;
  /** 0 = clear, 1 = storm. Driven by the weather. */
  public overcast = 0;
  public label = 'Golden Hour';
  public night = 0;
  /** Season 1 set pieces hold the city at night */
  public holdNight = false;
  public veil = false;
  private cycleSeconds = 480;

  constructor(scene: THREE.Scene, quality: 'low' | 'medium' | 'high') {
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(900, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 cloud; uniform vec3 sunCol; uniform vec3 sunDir; uniform float uTime; uniform float night; uniform float cover; varying vec3 vD;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
          float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<${quality === 'low' ? 3 : 4};i++){ s += a*n(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }
          void main(){
            vec3 d = normalize(vD);
            float y = clamp(d.y, 0.0, 1.0);
            vec3 c = mix(horizon, mid, smoothstep(0.0, 0.24, y));
            c = mix(c, top, smoothstep(0.2, 0.75, y));
            // Rich horizon atmospheric Mie glow & twilight scattering
            float horizGlow = pow(1.0 - y, 4.2);
            c += mix(horizon, sunCol, 0.45) * horizGlow * (0.28 - 0.1 * night);
            float s = max(dot(d, sunDir), 0.0);
            c += sunCol * (pow(s, 4.0) * 0.18 + pow(s, 28.0) * 0.42) * (1.0 - night * 0.85);
            c = mix(c, vec3(1.0, 0.98, 0.90), smoothstep(0.996, 0.9978, s) * (1.0 - night));
            // Aurora: soft curtains with a bright hem, rays running up them
            if (night > 0.15 && d.y > 0.08) {
              vec2 az = normalize(d.xz + 1e-4);
              float wave = fbm(az * 1.7 + vec2(uTime * 0.012, 4.0));
              float up = (d.y - (0.24 + wave * 0.34)) / 0.42;
              float sheet = smoothstep(0.0, 0.07, up) * exp(-max(up, 0.0) * 3.0) * smoothstep(0.34, 0.6, fbm(az * 2.3 + 11.0));
              float rays = 0.45 + 0.55 * n(az * 21.0 + vec2(uTime * 0.07, wave * 5.0));
              c += mix(vec3(0.16, 0.85, 0.66), vec3(0.72, 0.3, 0.95), clamp(up * 1.5, 0.0, 1.0)) * sheet * rays * night * 0.5 * (1.0 - cover);
            }
            // Layered stylized clouds with warm sunlit rims and cool undersides
            if (d.y > 0.015) {
              vec2 p = d.xz / (d.y + 0.20) * 1.45 + vec2(uTime * 0.0055, uTime * 0.0018);
              float f = fbm(p * 1.32);
              float f2 = fbm(p * 2.4 + vec2(-uTime * 0.003, 1.2));
              float band = smoothstep(0.015, 0.14, d.y) * smoothstep(0.96, 0.32, d.y);
              float body = smoothstep(0.51 - cover * 0.24, 0.56 - cover * 0.2, f) * band;
              float lit = smoothstep(0.58, 0.65, fbm(p * 1.32 + vec2(0.08, -0.10)));
              float rim = smoothstep(0.49, 0.54, f) * (1.0 - smoothstep(0.54, 0.60, f)) * pow(s, 1.6) * (1.0 - night);
              vec3 shadeCol = mix(mid * 0.78 + top * 0.22, cloud * 0.86, 0.45);
              c = mix(c, mix(shadeCol, cloud, lit), body * 0.86);
              c += sunCol * rim * 0.55;
              // Soft upper cirrus wisps
              c = mix(c, cloud, smoothstep(0.66, 0.76, f2) * band * 0.22 * (1.0 - night * 0.5));
            }
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      })
    );
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    const count = quality === 'low' ? 300 : 900;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const th = Math.random() * Math.PI * 2;
      const y = 0.12 + Math.random() * 0.88;
      const r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(th) * r * 860, y * 860, Math.sin(th) * r * 860], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    // The Seam: a jagged crack across the northern sky, hanging over Fracture Spire
    this.rift = new THREE.Group();
    const pts: THREE.Vector3[] = [];
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let x = -330; x <= 330; x += 30) pts.push(new THREE.Vector3(x + rnd() * 12, 330 + (rnd() - 0.5) * 110 - Math.abs(x) * 0.12, -640));
    const strip = (w: number, color: number, opacity: number, z: number) => {
      const v: number[] = [];
      const idx: number[] = [];
      pts.forEach((p, i) => {
        const t = 1 - Math.abs(i / (pts.length - 1) - 0.5) * 2;
        const hw = w * (0.15 + t) * (0.7 + 0.6 * Math.abs(Math.sin(i * 2.3)));
        v.push(p.x, p.y + hw, p.z + z, p.x, p.y - hw, p.z + z);
        if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setIndex(idx);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, fog: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = -8;
      this.rift.add(m);
      this.riftMats.push(mat);
    };
    strip(34, 0xb04dff, 0.28, 0);
    strip(17, 0xff5fd8, 0.75, 1);
    strip(6, 0xfff0ff, 1, 2);
    // Crackling energy motes orbiting the rift core
    const moteCount = quality === 'low' ? 40 : 120;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const p = pts[Math.floor(Math.random() * pts.length)];
      motePos.set([p.x + (Math.random() - 0.5) * 60, p.y + (Math.random() - 0.5) * 60, p.z + (Math.random() - 0.5) * 20], i * 3);
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: 0xff9df0, size: 3.2, sizeAttenuation: false, transparent: true, opacity: 0.85, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    motes.frustumCulled = false;
    motes.name = 'riftMotes';
    this.rift.add(motes);
    scene.add(this.rift);

    // Crescent moon, cut as a real shape so no dark disc shows against a bright sky
    this.moon = new THREE.Group();
    const crescent = new THREE.Shape();
    crescent.absarc(0, 0, 34, 1.0755, Math.PI * 2 - 1.0755, false);
    crescent.absarc(14, 0, 30, Math.PI * 2 - 1.499, 1.499, true);
    this.moonMat = new THREE.MeshBasicMaterial({ color: 0xfaf6ff, fog: false, transparent: true, opacity: 0, depthWrite: false });
    this.haloMat = new THREE.MeshBasicMaterial({ color: 0xa9bcff, map: softDot(), fog: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(250, 250), this.haloMat);
    halo.position.z = -2;
    const disc = new THREE.Mesh(new THREE.ShapeGeometry(crescent, 40), this.moonMat);
    halo.renderOrder = disc.renderOrder = -9;
    this.moon.add(halo, disc);
    this.moon.position.set(-300, 430, -700);
    this.moon.lookAt(0, 0, 0);
    this.moon.rotateZ(0.5);
    scene.add(this.moon);

    // Shooting stars: a bright head fading along its own path
    const n = quality === 'low' ? 1 : 3;
    this.meteorState = Array.from({ length: n }, (_, i) => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), wait: 4 + i * 6, life: 0 }));
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    mg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 6).map((_, i) => (i % 6 < 3 ? 1 : 0)), 3));
    this.meteors = new THREE.LineSegments(mg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.meteors.frustumCulled = false;
    this.meteors.renderOrder = -9;
    scene.add(this.meteors);
  }

  private updateMeteors(dt: number) {
    const show = !this.veil && this.night > 0.6 && this.overcast < 0.4;
    const mat = this.meteors.material as THREE.LineBasicMaterial;
    mat.opacity += ((show ? 1 : 0) - mat.opacity) * Math.min(1, dt * 2);
    this.meteors.visible = mat.opacity > 0.02;
    if (!this.meteors.visible) return;
    const attr = this.meteors.geometry.attributes.position as THREE.BufferAttribute;
    this.meteorState.forEach((m, i) => {
      if (m.life <= 0) {
        m.wait -= dt;
        if (m.wait > 0) { attr.setXYZ(i * 2, 0, -9999, 0); attr.setXYZ(i * 2 + 1, 0, -9999, 0); return; }
        const th = Math.random() * Math.PI * 2;
        m.p.set(Math.cos(th) * 620, 330 + Math.random() * 230, Math.sin(th) * 620);
        m.v.set(-Math.sin(th), -0.42, Math.cos(th)).multiplyScalar((Math.random() < 0.5 ? -1 : 1) * (300 + Math.random() * 160));
        m.v.y = -Math.abs(m.v.y);
        m.life = 0.9 + Math.random() * 0.5;
        m.wait = 5 + Math.random() * 14;
      }
      m.life -= dt;
      m.p.addScaledVector(m.v, dt);
      attr.setXYZ(i * 2, m.p.x, m.p.y, m.p.z);
      attr.setXYZ(i * 2 + 1, m.p.x - m.v.x * 0.16, m.p.y - m.v.y * 0.16, m.p.z - m.v.z * 0.16);
    });
    attr.needsUpdate = true;
  }

  update(time: number, camPos: THREE.Vector3, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, fog: THREE.Fog, lampMat: THREE.Material & { emissiveIntensity: number }) {
    this.dome.position.copy(camPos);
    this.stars.position.copy(camPos);
    this.moon.position.set(camPos.x - 300, 430, camPos.z - 700);
    this.meteors.position.copy(camPos);
    this.rift.position.set(camPos.x, 0, camPos.z);
    const pulse = 1 + Math.sin(time * 1.1) * 0.06;
    this.rift.scale.set(1, pulse, 1);
    // Lightning flicker running along the crack
    const flicker = Math.pow(Math.max(0, Math.sin(time * 7.3) * Math.sin(time * 3.1 + 1.7)), 6);
    this.riftMats.forEach((m, i) => { m.opacity = [0.28, 0.75, 1][i] * (0.82 + flicker * 0.55 + Math.sin(time * 2.2 + i * 2) * 0.06); });
    const motes = this.rift.getObjectByName('riftMotes');
    if (motes) motes.rotation.z = Math.sin(time * 0.14) * 0.05;

    const t = this.holdNight ? 0.4 : (time / this.cycleSeconds) % 1;
    let i = 0;
    while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const f = THREE.MathUtils.smoothstep((t - a.t) / (b.t - a.t), 0, 1);
    const u = this.u;
    u.top.value.lerpColors(a.top, b.top, f);
    u.mid.value.lerpColors(a.mid, b.mid, f);
    u.horizon.value.lerpColors(a.horizon, b.horizon, f);
    u.cloud.value.lerpColors(a.cloud, b.cloud, f);
    u.sunCol.value.lerpColors(a.sun, b.sun, f);
    this.night = u.night.value = THREE.MathUtils.lerp(a.night, b.night, f);
    u.uTime.value = time;
    if (this.veil) {
      u.top.value.setHex(0x1b0a52); u.mid.value.setHex(0x8a3fd0); u.horizon.value.setHex(0xff8fd8); u.cloud.value.setHex(0xd9a8ff); u.sunCol.value.setHex(0xf3d6ff);
      this.night = u.night.value = 0.6;
    }
    const oc = this.veil ? 0 : this.overcast;
    if (oc > 0.001) {
      const dark = 1 - this.night * 0.62;
      const grey = (hex: number) => new THREE.Color(hex).multiplyScalar(dark);
      u.top.value.lerp(grey(0x46587f), oc * 0.86);
      u.mid.value.lerp(grey(0x7488ab), oc * 0.86);
      u.horizon.value.lerp(grey(0xa8b6cc), oc * 0.8);
      u.cloud.value.lerp(grey(0x8593ae), oc * 0.8);
    }
    u.cover.value = oc;
    fog.color.copy(u.horizon.value).lerp(u.mid.value, 0.45);
    sun.color.copy(u.sunCol.value);
    sun.intensity = this.veil ? 2.1 : THREE.MathUtils.lerp(a.sunI, b.sunI, f) * (1 - 0.5 * oc);
    this.rift.visible = !this.veil;
    hemi.color.copy(u.mid.value).lerp(new THREE.Color(0xffffff), 0.55);
    hemi.intensity = this.veil ? 1.5 : THREE.MathUtils.lerp(a.hemiI, b.hemiI, f);
    const sm = this.stars.material as THREE.PointsMaterial;
    sm.opacity = Math.max(0, this.night - 0.35) * 1.4;
    this.stars.visible = sm.opacity > 0.02;
    const clear = 1 - this.overcast;
    sm.opacity *= clear;
    const moonlight = this.veil ? 0 : THREE.MathUtils.smoothstep(this.night, 0.4, 0.9) * (0.25 + 0.75 * clear);
    this.moon.visible = moonlight > 0.02;
    this.moonMat.opacity = moonlight * 0.96;
    this.haloMat.opacity = moonlight * 0.42;
    this.updateMeteors(Math.min(0.1, Math.max(0, time - this.lastTime)));
    this.lastTime = time;
    lampMat.emissiveIntensity = 0.25 + this.night * 1.2;
    this.label = f < 0.5 ? a.label : b.label;
  }
}
