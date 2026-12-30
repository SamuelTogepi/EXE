import * as THREE from 'three';
import type { BuildingXf, CityUniforms } from './CityVisuals';
import { Sector, SectorBaker } from './Sectors';
import { box, PartBuilder, toonGradient, toonMat } from './ToonKit';

/*
 * Building fronts. The shader and the 3D pieces share the same arithmetic (bays, storeys, shop widths), so balconies land on
 * real windows and awnings on real shops. Windows look into rooms with depth: each view ray is traced into a small virtual box.
 */
const SHOP_H = 4.5; // street level, metres
const PARAPET = 1.4;

export function facadeLayout(len: number, h: number) {
  const bays = Math.max(1, Math.floor((len - 1.4) / 2.15));
  const rows = Math.max(1, Math.floor((h - SHOP_H - PARAPET) / 2.9 + 0.5));
  const shops = Math.max(1, Math.floor((len - 1) / 4.6));
  return { bays, bayW: (len - 1.4) / bays, rows, rowH: (h - SHOP_H - PARAPET) / rows, shops, shopW: (len - 1) / shops };
}

export function facadeMaterial(u: CityUniforms): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.customProgramCacheKey = () => 'halcyon_facade_v4';
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = u.uNight;
    s.uniforms.uSky = u.uSky;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBP; varying vec3 vBN; varying vec3 vBS; varying vec2 vBC; varying vec3 vBV; flat varying vec2 vSeed;\nfloat bh(vec2 p){ p = fract(p * vec2(0.1031, 0.1130) + 0.071); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 ip = instanceMatrix * vec4(position, 1.0);
        vBP = ip.xyz; vBN = normal; vBC = instanceMatrix[3].xz;
        vSeed = vec2(bh(floor(vBC * 8.0) * 0.37), bh(floor(vBC * 8.0) * 0.73 + normal.xz * 3.1));
        vBS = vec3(instanceMatrix[0][0], instanceMatrix[1][1], instanceMatrix[2][2]);
        vBV = ((modelMatrix * ip).xyz - cameraPosition) * mat3(modelMatrix);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vBP; varying vec3 vBN; varying vec3 vBS; varying vec2 vBC; varying vec3 vBV; flat varying vec2 vSeed; uniform float uNight; uniform vec3 uSky;
        float bh(vec2 p){ p = fract(p * vec2(0.1031, 0.1130) + 0.071); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float ri(float d, float w){ return clamp(0.5 - d / w, 0.0, 1.0); }
        float rb(float x, float a, float b, float w){ return ri(a - x, w) * ri(x - b, w); }
        vec3 hue(float t){ return 0.5 + 0.42 * cos(6.2831 * (t + vec3(0.0, 0.33, 0.67))); }
        // Traces the view ray into a room behind the glass. ro.z = 0 is the window, +z goes in.
        vec3 room(vec3 ro, vec3 rd, vec3 size, float h, float shop){
          vec3 ad = max(abs(rd), vec3(1e-4));
          vec3 t3 = vec3(rd.x > 0.0 ? size.x - ro.x : ro.x, rd.y > 0.0 ? size.y - ro.y : ro.y, size.z) / ad;
          float t = min(min(t3.x, t3.y), t3.z);
          vec3 p = ro + rd * t;
          vec3 wall = mix(vec3(0.62, 0.52, 0.42), hue(h) * 0.7 + 0.18, 0.55);
          vec3 c;
          if (t == t3.z) {
            c = wall;
            if (shop > 0.5) {
              vec2 g = vec2(p.x * 2.6, p.y * 1.9); vec2 gi = floor(g); vec2 gf = fract(g);
              float goods = step(0.14, gf.x) * step(gf.x, 0.86) * step(0.16, gf.y) * step(gf.y, 0.5 + 0.38 * bh(gi + h * 31.0)) * step(0.9, p.y) * step(p.y, 2.7);
              c = mix(wall * 0.5, hue(bh(gi * 1.3 + h * 17.0)), goods);
              c = mix(c, vec3(0.24, 0.15, 0.09), step(gf.y, 0.12) * step(0.9, p.y) * step(p.y, 2.75));
              c = mix(c, vec3(0.36, 0.2, 0.12), step(p.y, 0.9));
            } else {
              float fx = abs(p.x - size.x * (0.35 + 0.3 * fract(h * 7.0)));
              c = mix(c, hue(h * 3.0) * 0.9, step(fx, 0.3) * step(1.25, p.y) * step(p.y, 1.8));
              c = mix(c, hue(h * 5.0 + 0.4) * 0.55, step(abs(p.x - size.x * 0.5), 0.35 + 0.35 * fract(h * 11.0)) * step(p.y, 0.5 + 0.45 * fract(h * 13.0)));
            }
          } else if (t == t3.y) {
            if (rd.y > 0.0) c = mix(vec3(0.72), vec3(1.7, 1.55, 1.25), step(length(p.xz - size.xz * vec2(0.5, 0.45)), shop > 0.5 ? 0.62 : 0.34));
            else c = shop > 0.5 ? mix(vec3(0.42, 0.40, 0.46), vec3(0.66, 0.63, 0.66), mod(floor(p.x * 1.6) + floor(p.z * 1.6), 2.0)) : vec3(0.40, 0.25, 0.15) * (0.82 + 0.3 * step(0.5, fract(p.x * 1.7)));
          } else c = wall * 0.78;
          return c * (1.0 - 0.42 * p.z / size.z);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (abs(vBN.y) < 0.5) {
          float ax = step(0.5, abs(vBN.x));
          float len = mix(vBS.x, vBS.z, ax);
          float sx = mix(vBP.x - vBC.x, vBP.z - vBC.y, ax) + len * 0.5;
          float y = vBP.y, H = vBS.y;
          float wx = fwidth(sx) + 1e-4, wy = fwidth(y) + 1e-4, wm = max(wx, wy);
          float near = 1.0 - smoothstep(0.02, 0.12, wm);
          float mid = 1.0 - smoothstep(0.12, 0.6, wm);
          vec3 vd = vec3(mix(vBV.x, vBV.z, ax), vBV.y, max(1e-3, -dot(vBV, vBN)));
          vec3 vn = normalize(vd);
          float bs = vSeed.x, fs = vSeed.y;
          vec3 wall = diffuseColor.rgb;
          vec3 trim = mix(wall, bs > 0.5 ? vec3(0.93, 0.93, 0.96) : wall * 0.45, 0.62);
          vec3 lightOut = vec3(0.0);
          float fres = 0.1 + 0.9 * pow(1.0 - vn.z, 3.0);
          vec3 pane = mix(mix(vec3(0.24, 0.46, 0.82), uSky, 0.34), uSky * 0.8, uNight);
          vec3 refl = mix(vec3(0.08, 0.14, 0.32), pane, smoothstep(-0.35, 0.28, vn.y));

          // Wall finish: brick, panels or piers, one per building
          if (bs < 0.4) {
            float row = floor(y / 0.28); float bx = sx / 0.72 + 0.5 * mod(row, 2.0);
            float jt = max(ri(abs(fract(y / 0.28) - 0.5) * -0.28 + 0.125, wy), ri(abs(fract(bx) - 0.5) * -0.72 + 0.345, wx));
            wall *= 1.0 + (bh(vec2(floor(bx), row) + bs * 9.0) - 0.5) * 0.2 * near;
            wall = mix(wall, wall * 0.7, jt * near * 0.75);
          } else if (bs < 0.72) {
            wall = mix(wall, wall * 0.74, ri(abs(mod(y - ${SHOP_H.toFixed(1)}, 1.45) - 0.725) * -1.0 + 0.707, wy) * near * 0.7);
          }

          if (y > ${SHOP_H.toFixed(1)}) {
            float nB = max(1.0, floor((len - 1.4) / 2.15)); float cw = (len - 1.4) / nB;
            float nR = max(1.0, floor((H - ${(SHOP_H + PARAPET).toFixed(1)}) / 2.9 + 0.5)); float rh = (H - ${(SHOP_H + PARAPET).toFixed(1)}) / nR;
            float uu = (sx - 0.7) / cw, vv = (y - ${SHOP_H.toFixed(1)}) / rh;
            vec2 id = vec2(floor(uu), floor(vv));
            float lx = (uu - id.x) * cw, ly = (vv - id.y) * rh;
            float field = step(0.7, sx) * step(sx, len - 0.7) * step(y, H - ${PARAPET.toFixed(1)});
            float hw = cw * (0.3 + 0.1 * fract(bs * 7.0)), hh = rh * 0.31, yc = rh * 0.53;
            float ox = lx - cw * 0.5, oy = ly - yc;
            float d = max(abs(ox) - hw, abs(oy) - hh);
            float win = ri(d, wm) * field;
            float frame = (ri(d - 0.11, wm) - ri(d, wm)) * field;
            // Piers and storey ledges
            if (bs >= 0.72) wall = mix(wall, wall * 1.14, rb(abs(ox), cw * 0.5 - 0.22, cw * 0.5, wx) * field);
            wall = mix(wall, trim, rb(ly, 0.0, 0.14, wy) * field * 0.75);
            wall *= 1.0 - 0.26 * rb(ly, rh - 0.2, rh, wy) * field * mid;
            float sill = rb(oy, -hh - 0.25, -hh - 0.1, wy) * ri(abs(ox) - hw - 0.17, wx) * field;
            wall *= 1.0 - 0.3 * rb(oy, -hh - 0.42, -hh - 0.25, wy) * ri(abs(ox) - hw - 0.12, wx) * field * mid;
            wall = mix(wall, trim * 1.05, max(sill, frame));

            float r = bh(id * 1.7 + fs * 57.0);
            float lit = step(1.0 - (0.2 + 0.42 * uNight), r);
            vec3 inside = room(vec3(lx, ly, 0.0), vd, vec3(cw, rh, 2.6), r, 0.0);
            float k = fract(r * 17.3);
            float drawn = step(k, 0.38) * step(hw * (0.78 - 0.4 * fract(r * 31.0)), abs(ox));
            drawn = max(drawn, step(0.8, k) * step(hh * (0.7 - 1.5 * fract(r * 23.0)), oy));
            vec3 cloth = (hue(r * 2.3) * 0.5 + 0.4) * (0.84 + 0.16 * sin((k > 0.6 ? oy * 46.0 : ox * 40.0)) * near);
            inside = mix(inside, cloth, drawn);
            vec3 lamp = mix(vec3(1.0, 0.76, 0.42), vec3(0.62, 0.86, 1.0), step(0.8, fract(r * 5.7)));
            float streak = ox * 0.9 + oy * 0.5;
            vec3 glass = mix(inside * 0.2, refl, clamp(fres + 0.46 * (1.0 - uNight), 0.0, 1.0));
            glass += vec3(0.16, 0.2, 0.26) * (rb(streak, 0.05, 0.22, wm) + 0.6 * rb(streak, 0.3, 0.36, wm)) * (1.0 - 0.75 * uNight);
            glass *= 1.0 - 0.4 * rb(oy, hh - 0.2, hh, wy) * mid;
            float bar = max(ri(abs(ox) - 0.035, wx), ri(abs(oy - hh * 0.34) - 0.03, wy)) * mid;
            wall = mix(wall, mix(glass, trim, bar), win);
            lightOut = inside * lamp * lit * win * (1.0 - bar) * (1.0 - fres * 0.6) * (0.1 + 1.1 * uNight);
            // Parapet coping
            wall = mix(wall, trim, rb(y, H - 1.25, H - 1.05, wy) * 0.8);
          } else {
            float nS = max(1.0, floor((len - 1.0) / 4.6)); float sw = (len - 1.0) / nS;
            float su = (sx - 0.5) / sw; float si = floor(su); float lx = (su - si) * sw;
            float field = step(0.5, sx) * step(sx, len - 0.5);
            float sr = bh(vec2(si * 3.31 + 0.7, fs * 43.0));
            float shut = step(0.86, fract(sr * 13.7));
            vec3 brand = mix(hue(sr * 1.9), vec3(0.42, 0.45, 0.55), 0.3);
            float side = step(0.5, fract(sr * 29.0));
            float doorX = mix(0.98, sw - 0.98, side);
            float dWin = max(abs(lx - sw * 0.5) - (sw * 0.5 - 0.35), abs(y - 1.62) - 1.14);
            float dDoor = max(abs(lx - doorX) - 0.56, abs(y - 1.4) - 1.36);
            float glassM = max(ri(dWin, wm), ri(dDoor, wm)) * field;
            float fr = max(max(rb(dWin, 0.0, 0.1, wm), rb(abs(dDoor + 0.03), 0.0, 0.05, wm)), rb(abs(mod(lx - doorX + 0.56, 1.3) - 0.65), 0.62, 0.65, wx) * ri(dWin, wm)) * field;
            // Stone base, pilasters, cornice
            wall = mix(wall, trim, (1.0 - step(0.35, min(lx, sw - lx)) * field) * 0.45);
            wall = mix(wall, vec3(0.16, 0.18, 0.27), ri(y - 0.46, wy) * (1.0 - ri(dDoor, wm)) * 0.8);
            vec3 inside = room(vec3(lx, y, 0.0), vd, vec3(sw, 3.1, 4.2), sr, 1.0);
            vec3 shutter = mix(vec3(0.5, 0.55, 0.66), brand, 0.16) * (0.72 + 0.28 * mix(0.5, step(0.5, fract(y * 6.5)), mid));
            vec3 glass = mix(inside * 0.42, refl, clamp(fres * 0.9 + 0.12, 0.0, 1.0));
            float streak = lx * 0.8 + y * 0.6 - sw * 0.45;
            glass += vec3(0.14, 0.17, 0.22) * (rb(streak, 0.5, 0.8, wm) + 0.6 * rb(streak, 0.92, 1.0, wm)) * (1.0 - 0.7 * uNight);
            glass *= 1.0 - 0.35 * rb(y, 2.35, 2.76, wy);
            wall = mix(wall, mix(glass, shutter, shut), glassM);
            wall = mix(wall, brand * 0.42, fr);
            lightOut = inside * vec3(1.0, 0.84, 0.6) * glassM * (1.0 - shut) * (1.0 - fr) * (1.0 - fres * 0.6) * (0.3 + 0.85 * uNight);
            // Sign board with invented lettering
            float board = rb(y, 3.02, 3.78, wy) * rb(lx, 0.3, sw - 0.3, wx) * field;
            float n = 4.0 + floor(4.0 * fract(sr * 7.7)); float gw = 0.42;
            float gx = (lx - sw * 0.5) / gw + n * 0.5; float gi2 = floor(gx); vec2 gf = vec2(fract(gx), (y - 3.18) / 0.44);
            float inWord = step(0.0, gx) * step(gx, n) * step(0.0, gf.y) * step(gf.y, 1.0) * step(gf.x, 0.76);
            float b1 = bh(vec2(gi2 + 0.3, sr * 91.0)), b2 = fract(b1 * 7.13), b3 = fract(b1 * 13.7), b4 = fract(b1 * 23.9);
            float ink = max(max(step(gf.x, 0.18), step(0.58, gf.x) * step(0.35, b1)), max(max(step(0.8, gf.y) * step(0.3, b2), step(gf.y, 0.2) * step(0.4, b3)), step(abs(gf.y - 0.5), 0.1) * step(0.45, b4))) * inWord;
            ink = mix(0.42 * inWord, ink, mid);
            vec3 face = mix(brand * 0.62 + 0.04, vec3(1.0, 0.98, 0.9), ink);
            wall = mix(wall, face, board);
            wall = mix(wall, wall * 0.5, (rb(y, 3.78, 3.84, wy) + rb(y, 2.96, 3.02, wy)) * field);
            lightOut += (face * 0.35 + vec3(1.0, 0.95, 0.85) * ink * 0.9) * board * (1.0 - shut) * uNight;
            wall = mix(wall, trim * 1.05, rb(y, 4.12, 4.38, wy));
            wall *= 1.0 - 0.34 * rb(y, 3.92, 4.12, wy);
            wall *= mix(0.66, 1.0, smoothstep(0.0, 0.8, y));
          }
          diffuseColor.rgb = wall;
          totalEmissiveRadiance += lightOut;
        }`);
  };
  return m;
}

// ---------------- 3D pieces that break up the flat fronts ----------------
type Quality = 'low' | 'medium' | 'high';
const AWNING_COLS = [0xe2475a, 0x2f86d8, 0x25a884, 0xf2a324, 0x8a5bd6, 0xe86f3a, 0x3f4f86];
const SIGN_WORDS: Array<[string, string, string]> = [
  ['NOODLE', '#d92f45', '#fff2cf'], ['ARCADE', '#33209a', '#7dfcff'], ['BOOKS', '#0f6b5c', '#ffe9b0'], ['RADIO', '#f0a21c', '#2a1466'],
  ['HOTEL', '#152a66', '#ff8fd2'], ['TOOLS', '#d8572a', '#ffffff'], ['SALON', '#c23c86', '#fff1fa'], ['TEA 24', '#1c7a3e', '#f4ffd8'],
];

function awningGeometry(): THREE.BufferGeometry {
  // Unit wedge: x -0.5..0.5, slopes from the wall (z 0, y 0.5) to the front edge (z 1), with a short hanging valance
  const a = [-0.5, 0.52, 0], b = [0.5, 0.52, 0], c = [0.5, 0.17, 1], d = [-0.5, 0.17, 1], e = [0.5, 0, 1], f = [-0.5, 0, 1], g = [0.5, 0.2, 0], h = [-0.5, 0.2, 0];
  const tri = [a, d, c, a, c, b, d, f, e, d, e, c, b, c, g, c, e, g, a, h, d, h, f, d];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tri.flat(), 3));
  geo.computeVertexNormals();
  return geo;
}

function signAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d')!;
  SIGN_WORDS.forEach(([word, bg, fg], i) => {
    const x = i * 128;
    g.fillStyle = bg; g.fillRect(x, 0, 128, 512);
    g.strokeStyle = fg; g.lineWidth = 7; g.strokeRect(x + 12, 12, 104, 488);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = 440 / word.length;
    g.font = `900 ${Math.min(82, step * 0.98)}px 'Exo 2', system-ui, sans-serif`;
    [...word].forEach((ch, k) => g.fillText(ch, x + 64, 40 + step * (k + 0.5)));
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Awnings, hanging signs, balconies and wall units on every building. Returns the shopfronts so they can spill light at night. */
export function addFacadeDetails(scene: THREE.Object3D, xf: BuildingXf[], quality: Quality): { shopfronts: Array<{ x: number; z: number; ry: number; w: number }>; sectors: Sector[] } {
  let seed = 4099;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const dense = quality === 'low' ? 0.4 : quality === 'medium' ? 0.75 : 1;
  const M = (x: number, y: number, z: number, ry: number, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));
  const awnings: Array<[THREE.Matrix4, number]> = [];
  const signs: Array<[THREE.Matrix4, number]> = [];
  const balconies: THREE.Matrix4[] = [];
  const units: THREE.Matrix4[] = [];
  const shopfronts: Array<{ x: number; z: number; ry: number; w: number }> = [];

  for (const b of xf) {
    const homes = rnd() < 0.42;
    for (let f = 0; f < 4; f++) {
      const ry = (f * Math.PI) / 2; // 0 = +z face, then +x, -z, -x
      const nx = Math.round(Math.sin(ry));
      const nz = Math.round(Math.cos(ry));
      const len = nx ? b.d : b.w;
      const off = (nx ? b.w : b.d) / 2;
      const L = facadeLayout(len, b.h);
      // s runs along the face, out points away from the wall
      const at = (s: number, out: number): [number, number] => [b.x + nx * (off + out) + nz * s, b.z + nz * (off + out) - nx * s];
      for (let i = 0; i < L.shops; i++) {
        const s = -len / 2 + 0.5 + (i + 0.5) * L.shopW;
        const [x, z] = at(s, 0.02);
        shopfronts.push({ x, z, ry, w: L.shopW });
        if (rnd() < 0.55 * dense) awnings.push([M(x, 2.62, z, ry, L.shopW - 0.75, 1, 0.95 + rnd() * 0.35), AWNING_COLS[Math.floor(rnd() * AWNING_COLS.length)]]);
      }
      if (rnd() < 0.5 * dense) {
        const [x, z] = at((rnd() < 0.5 ? -1 : 1) * (len / 2 - 0.36), 0.66);
        signs.push([M(x, Math.min(b.h - 2.4, 6.5), z, ry), Math.floor(rnd() * SIGN_WORDS.length)]);
      }
      const pick = Math.floor(rnd() * 2);
      for (let c = 0; c < L.bays; c++) for (let r = 0; r < L.rows; r++) {
        const s = -len / 2 + 0.7 + (c + 0.5) * L.bayW;
        const y = SHOP_H + r * L.rowH;
        if (homes && f % 2 === 0 && c % 2 === pick && r < 6 && rnd() < 0.5 * dense) { const [x, z] = at(s, 0); balconies.push(M(x, y + 0.1, z, ry, L.bayW * 0.94, 1, 1)); }
        else if (rnd() < 0.025 * dense) { const [x, z] = at(s, 0.2); units.push(M(x, y + 0.3, z, ry)); }
      }
    }
  }

  const awnMat = new THREE.MeshToonMaterial({ gradientMap: toonGradient(), side: THREE.DoubleSide });
  awnMat.customProgramCacheKey = () => 'halcyon_awning';
  awnMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAx = position.x;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAx;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= mix(vColor.rgb, vec3(0.97, 0.95, 0.9), step(0.5, fract(vAx * 4.5 + 0.25)));');
  };
  const awn = new THREE.InstancedMesh(awningGeometry(), awnMat, awnings.length);
  const col = new THREE.Color();
  awnings.forEach(([m, c], i) => { awn.setMatrixAt(i, m); awn.setColorAt(i, col.setHex(c)); });
  awn.castShadow = quality === 'high';
  scene.add(awn);

  const signGeo = new THREE.BoxGeometry(0.16, 3.2, 0.95);
  const signMat = new THREE.MeshBasicMaterial({ map: signAtlas() });
  signMat.customProgramCacheKey = () => 'halcyon_blade_sign';
  signMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTile;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((vMapUv.x + aTile) / 8.0, vMapUv.y);');
  };
  signGeo.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(signs.map(([, t]) => t)), 1));
  const signMesh = new THREE.InstancedMesh(signGeo, signMat, signs.length);
  signs.forEach(([m], i) => signMesh.setMatrixAt(i, m));
  scene.add(signMesh);

  const mat = toonMat();
  const baker = new SectorBaker();
  // Balcony is one unit wide so it stretches to whatever bay it sits on
  const rail = new PartBuilder().add(box(1, 0.13, 0.95), 0xd6def0, { p: [0, 0, 0.47] }).add(box(1, 0.07, 0.07), 0x39466e, { p: [0, 0.94, 0.92], flat: true }).add(box(0.96, 0.62, 0.03), 0x8fb2e6, { p: [0, 0.5, 0.92], flat: true })
    .add(box(0.42, 0.2, 0.2), 0xb8623a, { p: [0.18, 0.18, 0.76], flat: true }).add(box(0.38, 0.17, 0.24), 0x3fae67, { p: [0.18, 0.36, 0.76], flat: true });
  const railProto = rail.build(mat, 0.03);
  balconies.forEach((m) => baker.add(railProto, m));
  const unitProto = new PartBuilder().add(box(0.95, 0.58, 0.42), 0xd3dbec, { p: [0, 0, 0] }).add(box(0.5, 0.4, 0.03), 0x4a5780, { p: [-0.14, 0, 0.215], flat: true }).add(box(0.12, 0.3, 0.03), 0x8b97b8, { p: [0.32, 0, 0.215], flat: true }).build(mat, 0.03);
  units.forEach((m) => baker.add(unitProto, m));
  return { shopfronts, sectors: baker.build(scene, 120, quality === 'high') };
}
