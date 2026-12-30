import * as THREE from 'three';

/** Shared clock for every animated surface below; the engine advances it once per step. */
export const energyTime = { value: 0 };

const NOISE = `
  float eh(vec2 p){ p = fract(p * vec2(0.1031, 0.1130) + 0.07); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float en(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(eh(i), eh(i+vec2(1,0)), f.x), mix(eh(i+vec2(0,1)), eh(i+vec2(1,1)), f.x), f.y); }`;

/** Unlit material whose colour and alpha come from a snippet; `vEp` is the local position in metres. */
function energyMaterial(key: string, body: string, side: THREE.Side = THREE.FrontSide): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side });
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = energyTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEp = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vEp; uniform float uTime;${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>\n${body}`);
  };
  return m;
}

/** Radius of the hazard itself; the disc is a little larger so the glow has room to fall off. */
export const POOL_RADIUS = 8;
export const poolGeometry = () => new THREE.CircleGeometry(POOL_RADIUS + 2.4, 48);
const POOL_EDGE = `vec2 p = vEp.xy; float r = length(p); float edge = ${POOL_RADIUS.toFixed(1)} - 0.45 + 0.7 * en(normalize(p + 1e-4) * 3.4 + 5.0); float inside = smoothstep(edge, edge - 0.16, r);`;

/** Raw Seam plasma: slow convection in flat cel bands, a cooling crust, bubbles that rise and burst. */
export const makePlasmaMaterial = () => energyMaterial('halcyon_plasma', `
  ${POOL_EDGE}
  vec2 w = vec2(en(p * 0.42 + uTime * 0.15), en(p * 0.42 - uTime * 0.12 + 9.0));
  float heat = en(p * 0.62 + w * 2.8 + vec2(0.0, uTime * 0.2)) * 0.62 + en(p * 1.5 - w * 3.2 - vec2(uTime * 0.27, 0.0)) * 0.38;
  vec3 c = mix(vec3(0.24, 0.005, 0.06), vec3(0.74, 0.03, 0.13), smoothstep(0.32, 0.35, heat));
  c = mix(c, vec3(1.0, 0.2, 0.08), smoothstep(0.5, 0.53, heat));
  c = mix(c, vec3(1.0, 0.68, 0.26), smoothstep(0.65, 0.68, heat));
  float crust = smoothstep(edge - 1.25, edge - 0.5, r + (heat - 0.5) * 1.6);
  c = mix(c, vec3(0.07, 0.012, 0.045), crust * 0.9);
  c += vec3(1.0, 0.32, 0.1) * smoothstep(0.16, 0.0, abs(r + (heat - 0.5) * 1.6 - (edge - 1.05))) * 0.9;
  vec2 g = p * 0.5, gi = floor(g), gf = fract(g) - 0.5;
  float bt = fract(uTime * 0.34 + eh(gi) * 6.0), bd = length(gf - (vec2(eh(gi + 3.0), eh(gi + 7.0)) - 0.5) * 0.4), br = bt * 0.3;
  c += vec3(1.0, 0.66, 0.34) * (smoothstep(br, br - 0.03, bd) - smoothstep(br - 0.045, br - 0.075, bd)) * (1.0 - bt) * (1.0 - crust);
  float glow = exp(-max(r - edge, 0.0) * 1.9) * (0.5 + 0.1 * sin(uTime * 2.2));
  diffuseColor = vec4(mix(vec3(1.0, 0.16, 0.1), c, inside), max(inside, glow * smoothstep(${(POOL_RADIUS + 2.4).toFixed(1)}, ${(POOL_RADIUS + 1).toFixed(1)}, r)));`);

/** The same pool after Arctic Breath: pale ice with fracture lines and a frosted rim. */
export const makeIceMaterial = () => energyMaterial('halcyon_ice', `
  ${POOL_EDGE}
  float crack = smoothstep(0.02, 0.006, abs(en(p * 0.85) - 0.5)) + 0.55 * smoothstep(0.018, 0.005, abs(en(p * 2.2 + 20.0) - 0.5));
  vec3 c = mix(vec3(0.12, 0.44, 0.8), vec3(0.42, 0.78, 0.98), smoothstep(0.35, 0.62, en(p * 0.55 + 3.0)));
  c = mix(c, vec3(0.88, 0.96, 1.0), clamp(crack, 0.0, 1.0));
  c = mix(c, vec3(0.86, 0.95, 1.0), smoothstep(edge - 1.3, edge - 0.2, r + (en(p * 3.0) - 0.5) * 0.9));
  c += vec3(0.5, 0.6, 0.7) * smoothstep(0.98, 1.0, en(p * 9.0 + floor(uTime * 2.0)));
  diffuseColor = vec4(c, inside * 0.97);`);

/** City limits: a hexagonal field that thins out with height. Local x runs along the wall, y goes up from -8 to 8. */
export const makeFenceMaterial = () => energyMaterial('halcyon_fence', `
  float h = (vEp.y + 8.0) / 16.0;
  vec2 q = vEp.xy * 0.4; vec2 s = vec2(1.0, 1.7320508);
  vec2 a = mod(q, s) - s * 0.5, b = mod(q - s * 0.5, s) - s * 0.5;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  vec2 ab = abs(g);
  float hd = 0.5 - max(dot(ab, s * 0.5), ab.x);
  float soft = clamp((fwidth(q.x) + fwidth(q.y)) * 1.2, 0.0, 1.0);
  float line = smoothstep(0.045 + soft * 0.1, 0.012, hd) * (1.0 - smoothstep(0.3, 1.0, soft));
  vec2 id = floor((q - g) * 4.0 + 0.5);
  float blink = step(0.95, eh(id + floor(uTime * 1.4 + eh(id) * 4.0)));
  float scan = smoothstep(0.05, 0.0, abs(h - fract(uTime * 0.09)));
  diffuseColor = vec4(mix(vec3(0.03, 0.22, 0.78), vec3(0.3, 0.88, 1.0), clamp(line + scan + blink * 0.6, 0.0, 1.0)), pow(1.0 - h, 1.5) * clamp(0.2 + line * 0.7 + blink * 0.3 + scan * 0.35, 0.0, 0.95));`, THREE.DoubleSide);
