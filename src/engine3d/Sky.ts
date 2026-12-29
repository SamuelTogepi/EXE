import * as THREE from 'three';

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
    sunCol: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(-0.55, 0.22, -0.8).normalize() }, uTime: { value: 0 }, night: { value: 0 },
  };
  private stars: THREE.Points;
  private rift: THREE.Group;
  public label = 'Golden Hour';
  public night = 0;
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
        fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 cloud; uniform vec3 sunCol; uniform vec3 sunDir; uniform float uTime; uniform float night; varying vec3 vD;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
          float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<${quality === 'low' ? 3 : 4};i++){ s += a*n(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }
          void main(){
            vec3 d = normalize(vD);
            float y = clamp(d.y, 0.0, 1.0);
            vec3 c = mix(horizon, mid, smoothstep(0.0, 0.24, y));
            c = mix(c, top, smoothstep(0.2, 0.75, y));
            float s = max(dot(d, sunDir), 0.0);
            c += sunCol * (pow(s, 9.0) * 0.28) * (1.0 - night);
            c = mix(c, vec3(1.0, 0.97, 0.86), smoothstep(0.9965, 0.9975, s) * (1.0 - night));
            // Two-tone cel clouds
            if (d.y > 0.02) {
              vec2 p = d.xz / (d.y + 0.22) * 1.5 + vec2(uTime * 0.006, uTime * 0.002);
              float f = fbm(p * 1.35);
              float band = smoothstep(0.02, 0.16, d.y) * smoothstep(0.95, 0.35, d.y);
              float body = smoothstep(0.53, 0.56, f) * band;
              float lit = smoothstep(0.60, 0.63, fbm(p * 1.35 + vec2(0.07, -0.09)));
              c = mix(c, mix(cloud * 0.84 + mid * 0.1, cloud, lit), body * 0.88);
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
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, fog: false, depthWrite: false, side: THREE.DoubleSide }));
      m.renderOrder = -8;
      this.rift.add(m);
    };
    strip(34, 0xb04dff, 0.28, 0);
    strip(17, 0xff5fd8, 0.75, 1);
    strip(6, 0xfff0ff, 1, 2);
    scene.add(this.rift);
  }

  update(time: number, camPos: THREE.Vector3, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, fog: THREE.Fog, lampMat: THREE.Material & { emissiveIntensity: number }) {
    this.dome.position.copy(camPos);
    this.stars.position.copy(camPos);
    this.rift.position.set(camPos.x, 0, camPos.z);
    const pulse = 1 + Math.sin(time * 1.1) * 0.06;
    this.rift.scale.set(1, pulse, 1);

    const t = (time / this.cycleSeconds) % 1;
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
    fog.color.copy(u.horizon.value).lerp(u.mid.value, 0.45);
    sun.color.copy(u.sunCol.value);
    sun.intensity = this.veil ? 2.1 : THREE.MathUtils.lerp(a.sunI, b.sunI, f);
    this.rift.visible = !this.veil;
    hemi.color.copy(u.mid.value).lerp(new THREE.Color(0xffffff), 0.55);
    hemi.intensity = this.veil ? 1.5 : THREE.MathUtils.lerp(a.hemiI, b.hemiI, f);
    const sm = this.stars.material as THREE.PointsMaterial;
    sm.opacity = Math.max(0, this.night - 0.35) * 1.4;
    this.stars.visible = sm.opacity > 0.02;
    lampMat.emissiveIntensity = 0.25 + this.night * 1.2;
    this.label = f < 0.5 ? a.label : b.label;
  }
}
