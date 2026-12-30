import * as THREE from 'three';

/**
 * Rain that comes and goes. Drops live in a box that wraps around the camera, are moved entirely on the GPU and cost one draw call.
 * `rain` is how hard it is falling; `wet` is how soaked the ground is, which lags behind and dries slowly.
 */
export class Weather {
  public rain = 0;
  public wet = 0;
  private want = 0;
  private timer: number;
  private lines: THREE.LineSegments;
  private mat: THREE.ShaderMaterial;
  private readonly rnd: () => number;

  constructor(scene: THREE.Scene, quality: 'low' | 'medium' | 'high', firstShowerIn = 95, rnd: () => number = Math.random) {
    this.rnd = rnd;
    this.timer = firstShowerIn;
    const n = quality === 'low' ? 450 : quality === 'medium' ? 950 : 1500;
    const base = new Float32Array(n * 6);
    const end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const p = [Math.random() * 44, Math.random() * 26, Math.random() * 44];
      base.set([...p, ...p], i * 6);
      end[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(base, 3));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uAmt: { value: 0 }, uCol: { value: new THREE.Color(0xcfe2ff) } },
      transparent: true, depthWrite: false,
      vertexShader: `attribute float aEnd; uniform vec3 uCam; uniform float uTime; varying float vA;
        void main(){
          vec3 fall = vec3(1.7, -27.0, 0.9);
          float s = 0.85 + 0.3 * fract(position.x * 7.31);
          vec3 p = position + fall * uTime * s;
          vec3 lo = uCam - vec3(22.0, 9.0, 22.0);
          p = lo + mod(p - lo, vec3(44.0, 26.0, 44.0));
          p -= fall * 0.022 * aEnd;
          float d = distance(p, uCam);
          vA = (1.0 - aEnd * 0.75) * smoothstep(1.2, 4.0, d) * smoothstep(23.0, 12.0, d);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'uniform vec3 uCol; uniform float uAmt; varying float vA; void main(){ gl_FragColor = vec4(uCol, vA * uAmt * 0.55); }',
    });
    this.lines = new THREE.LineSegments(g, this.mat);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    this.lines.renderOrder = 8;
    scene.add(this.lines);
  }

  get raining(): boolean { return this.want > 0; }

  /** Starts or stops a shower now (used by tests). */
  set(raining: boolean, seconds: number) {
    this.want = raining ? 1 : 0;
    this.timer = seconds;
  }

  /** Returns 'start' or 'stop' on the frame the weather turns. */
  update(dt: number, time: number, cam: THREE.Vector3, indoors: boolean): 'start' | 'stop' | null {
    let turned: 'start' | 'stop' | null = null;
    if (!indoors) this.timer -= dt;
    if (this.timer <= 0) {
      this.want = this.want > 0 ? 0 : 0.7 + this.rnd() * 0.3;
      this.timer = this.want > 0 ? 65 + this.rnd() * 45 : 150 + this.rnd() * 120;
      turned = this.want > 0 ? 'start' : 'stop';
    }
    this.rain += (this.want - this.rain) * Math.min(1, dt * 0.35);
    if (this.want === 0 && this.rain < 0.01) this.rain = 0;
    this.wet += (Math.min(1, this.rain * 1.15) - this.wet) * Math.min(1, dt * (this.rain > this.wet ? 0.2 : 0.035));
    const shown = indoors ? 0 : this.rain;
    this.lines.visible = shown > 0.02;
    this.mat.uniforms.uAmt.value = shown;
    this.mat.uniforms.uTime.value = time % 1000;
    (this.mat.uniforms.uCam.value as THREE.Vector3).copy(cam);
    return turned;
  }
}
