import * as THREE from 'three';
import { softDot } from './FX3D';

/** Drifting golden-hour motes, night embers and Veil sparks around the player. */
export class AtmosphereFX {
  private motes: THREE.Points;
  private motePos: Float32Array;
  private moteVel: Float32Array;
  private moteMat: THREE.PointsMaterial;
  private count: number;

  constructor(scene: THREE.Scene, quality: 'low' | 'medium' | 'high') {
    this.count = quality === 'low' ? 90 : quality === 'medium' ? 180 : 280;
    this.motePos = new Float32Array(this.count * 3);
    this.moteVel = new Float32Array(this.count * 3);
    for (let i = 0; i < this.count; i++) {
      this.motePos[i * 3] = (Math.random() - 0.5) * 90;
      this.motePos[i * 3 + 1] = Math.random() * 28;
      this.motePos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      this.moteVel[i * 3] = (Math.random() - 0.5) * 1.1;
      this.moteVel[i * 3 + 1] = 0.25 + Math.random() * 0.65;
      this.moteVel[i * 3 + 2] = (Math.random() - 0.5) * 1.1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.motePos, 3));
    this.moteMat = new THREE.PointsMaterial({
      size: 0.2,
      map: softDot(),
      color: 0xffe6b0,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.motes = new THREE.Points(geo, this.moteMat);
    this.motes.frustumCulled = false;
    scene.add(this.motes);

  }

  update(dt: number, time: number, focus: THREE.Vector3, night: number, inVeil: boolean) {
    const p = this.motePos;
    const v = this.moteVel;
    const span = 45;
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      p[i3] += v[i3] * dt + Math.sin(time * 0.8 + i) * 0.35 * dt;
      p[i3 + 1] += v[i3 + 1] * dt;
      p[i3 + 2] += v[i3 + 2] * dt + Math.cos(time * 0.7 + i * 0.5) * 0.35 * dt;
      if (p[i3] - focus.x > span) p[i3] -= span * 2;
      else if (p[i3] - focus.x < -span) p[i3] += span * 2;
      if (p[i3 + 2] - focus.z > span) p[i3 + 2] -= span * 2;
      else if (p[i3 + 2] - focus.z < -span) p[i3 + 2] += span * 2;
      if (p[i3 + 1] > focus.y + 22) p[i3 + 1] = Math.max(0.2, focus.y - 6);
      if (p[i3 + 1] < Math.max(0, focus.y - 8)) p[i3 + 1] = focus.y + 18;
    }
    (this.motes.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    if (inVeil) {
      this.moteMat.color.setHex(0xf59dff);
      this.moteMat.opacity = 0.72;
    } else if (night > 0.55) {
      this.moteMat.color.setHex(0x7fe6ff);
      this.moteMat.opacity = 0.55;
    } else {
      this.moteMat.color.setHex(0xffe2a8);
      this.moteMat.opacity = 0.45;
    }
  }
}
