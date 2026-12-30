import * as THREE from 'three';

export interface GroundUniforms {
  uNight: { value: number };
  uTime: { value: number };
  /** 0 = dry, 1 = soaked */
  uWet: { value: number };
  /** 0 = no rain falling, 1 = downpour (drives the ripples) */
  uRain: { value: number };
  uSky: { value: THREE.Color };
}

/** A hex colour as a linear-space GLSL literal. */
const lin = (hex: number) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

/**
 * Streets, curbs, crossings and paving worked out per pixel from world position.
 * A texture big enough for the whole city goes blurry under the camera; this stays sharp at any distance.
 * Roads repeat every 34 m with a centreline at x = 23, z = 23, matching ROADS in WorldBuilder.
 */
export function makeGroundMaterial(quality: 'low' | 'medium' | 'high'): { material: THREE.MeshLambertMaterial; uniforms: GroundUniforms } {
  const uniforms: GroundUniforms = { uNight: { value: 0 }, uTime: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uSky: { value: new THREE.Color(0xffd9a8) } };
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
  material.customProgramCacheKey = () => `halcyon_ground_${quality}`;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGW; uniform float uNight; uniform float uTime; uniform float uWet; uniform float uRain; uniform vec3 uSky;
        float gh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }
        // Anti-aliased "inside" test for a signed distance, w = pixel footprint in metres
        float gi(float d, float w){ return clamp(0.5 - d / w, 0.0, 1.0); }
        float gb(float x, float a, float b, float w){ return gi(a - x, w) * gi(x - b, w); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 gp = vGW.xz;
        vec2 fw = fwidth(gp) + 1e-4;
        float px = max(fw.x, fw.y);
        float fine = 1.0 - smoothstep(0.03, 0.16, px);
        vec2 gc = mod(gp - 23.0, 34.0) - 17.0;                 // position inside the block, roads at +-17
        vec2 gid = floor((gp - 23.0) / 34.0);
        vec2 r = 17.0 - abs(gc);                               // distance to the nearest road centreline on each axis
        vec2 l = gc - sign(gc) * 17.0;                         // signed offset from the nearest crossing
        vec2 q = abs(gc) - 12.55;
        float block = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 1.4;   // < 0 on the sidewalk, rounded corners
        float wB = abs(gc.x) > abs(gc.y) ? fw.x : fw.y;
        float walk = gi(block, wB);

        // ---- Asphalt ----
        float blot = gn(gp * 0.55) * 0.6 + gn(gp * 2.3) * 0.4;
        vec3 road = ${lin(0x39435f)} * (0.86 + 0.28 * blot);
        road *= 1.0 + (gh(floor(gp * 26.0)) - 0.5) * 0.16 * fine;
        float lane = min(r.x, r.y);
        road = mix(road, ${lin(0x4c587a)}, (gb(lane, 0.75, 1.35, 0.35) + gb(lane, 1.95, 2.5, 0.35)) * 0.32);
        vec2 pc = floor(gp / 4.25); vec2 pf = fract(gp / 4.25) - 0.5;
        float patchy = step(0.86, gh(pc + 7.0));
        vec2 ps = vec2(0.26 + 0.16 * gh(pc + 3.0), 0.2 + 0.16 * gh(pc + 5.0));
        float pd = max(abs(pf.x) - ps.x, abs(pf.y) - ps.y) * 4.25;
        road = mix(road, road * 0.74, patchy * gi(pd, px));
        road = mix(road, ${lin(0x1b2136)}, patchy * gb(pd, -0.05, 0.05, px) * 0.8 * fine);
        ${quality === 'low' ? '' : 'float crack = abs(gn(gp * 0.8 + 40.0) - 0.5); road *= 1.0 - 0.45 * fine * gi(crack - 0.007, 0.012) * step(0.56, gn(gp * 0.17));'}

        // ---- Painted markings ----
        float open = gi(5.3 - max(r.x, r.y), px);              // clear of the crossing itself
        vec3 paint = ${lin(0xe9eefb)};
        float worn = 0.72 + 0.28 * smoothstep(0.25, 0.6, gn(gp * 3.1));
        float onX = gi(r.x - 2.8, fw.x);                       // on a road running along z
        float onZ = gi(r.y - 2.8, fw.y);
        float zebraA = onX * gb(r.y, 3.55, 5.0, fw.y) * gi(abs(mod(r.x + 0.55, 1.1) - 0.55) - 0.29, fw.x);
        float zebraB = onZ * gb(r.x, 3.55, 5.0, fw.x) * gi(abs(mod(r.y + 0.55, 1.1) - 0.55) - 0.29, fw.y);
        float half1 = step(0.0, l.x * l.y);
        float stopA = onX * gb(r.y, 5.4, 5.7, fw.y) * half1;
        float stopB = onZ * gb(r.x, 5.4, 5.7, fw.x) * (1.0 - half1);
        float edgeA = gb(r.x, 2.62, 2.74, fw.x) * open * step(r.x, r.y);
        float edgeB = gb(r.y, 2.62, 2.74, fw.y) * open * step(r.y, r.x);
        road = mix(road, paint, clamp(zebraA + zebraB + stopA + stopB, 0.0, 1.0) * worn * 0.92);
        road = mix(road, paint, (edgeA + edgeB) * worn * 0.5);

        // ---- Aethergrid conduit down the middle of every road ----
        float alongA = abs(mod(gc.y + 17.0, 5.6667) - 2.8333) - 1.35;
        float alongB = abs(mod(gc.x + 17.0, 5.6667) - 2.8333) - 1.35;
        float dA = max(r.x - 0.1, alongA) + step(r.y, 6.0) * 9.0;
        float dB = max(r.y - 0.1, alongB) + step(r.x, 6.0) * 9.0;
        float dG = min(dA, dB);
        float core = gi(dG, px);
        float slot = gi(dG - 0.12, px) - core;
        float halo = exp(-max(dG, 0.0) * 3.4);
        float flow = 0.72 + 0.28 * sin((dA < dB ? gp.y : gp.x) * 1.4 - uTime * 4.0);
        road = mix(road, ${lin(0x141a30)}, slot * 0.8);
        road = mix(road, ${lin(0x63e2ff)}, core);

        // ---- Gutter, drains, manholes ----
        road *= 1.0 - 0.38 * gb(block, 0.0, 0.26, wB);
        vec2 dr = vec2(abs(r.y - 7.4), block);
        vec2 dr2 = vec2(abs(r.x - 7.4), block);
        float grate = max(gi(dr.x - 0.5, fw.y) * step(r.x, r.y), gi(dr2.x - 0.5, fw.x) * step(r.y, r.x)) * gb(block, 0.03, 0.42, wB);
        float bars = step(0.5, fract((gp.x + gp.y) * 6.0));
        road = mix(road, mix(${lin(0x141a2c)}, ${lin(0x6a779c)}, bars * fine + 0.35 * (1.0 - fine)), grate);
        vec2 mh = l - vec2(1.35, 9.0 + 9.0 * gh(gid + 11.0));
        float mr = length(mh);
        float lid = gi(mr - 0.42, px) * step(0.4, gh(gid + 2.0));
        road = mix(road, ${lin(0x2a3350)} * (0.8 + 0.5 * step(0.5, fract((mh.x + mh.y) * 5.0)) * fine), lid);
        road = mix(road, ${lin(0x7583a8)}, gb(mr, 0.36, 0.42, px) * step(0.4, gh(gid + 2.0)));

        // ---- Sidewalk: slabs, a border course of setts, tactile paving at the crossings ----
        vec2 sc = floor(gc / 1.7); vec2 sf = mod(gc, 1.7);
        float tone = gh(sc + gid * 37.0);
        vec3 slab = ${lin(0x98a4c6)} * (0.88 + 0.2 * tone + 0.08 * gn(gp * 1.3));
        slab = mix(slab, ${lin(0xb3a9bd)}, step(0.9, gh(sc * 1.7 + gid)) * 0.55);
        slab *= 1.0 + (gh(floor(gp * 22.0)) - 0.5) * 0.07 * fine;
        vec2 jd = min(sf, 1.7 - sf);
        float joint = max(gi(jd.x - 0.022, fw.x), gi(jd.y - 0.022, fw.y));
        float lip = max(gb(sf.x, 0.022, 0.07, fw.x), gb(sf.y, 0.022, 0.07, fw.y));
        slab = mix(slab, slab * 1.16, lip * fine);
        slab = mix(slab, slab * 0.6, joint * (1.0 - smoothstep(0.05, 0.4, px)));
        float setts = gb(block, -1.05, -0.3, wB);
        vec2 tf = mod(gc, 0.425); vec2 td = min(tf, 0.425 - tf);
        vec3 sett = ${lin(0x7f8bb0)} * (0.82 + 0.3 * gh(floor(gc / 0.425) + gid * 5.0) * fine + 0.12);
        sett = mix(sett, sett * 0.62, max(gi(td.x - 0.014, fw.x), gi(td.y - 0.014, fw.y)) * fine);
        slab = mix(slab, sett, setts);
        float padA = gb(r.x, 3.5, 4.5, fw.x) * gb(r.y, 3.8, 5.0, fw.y);
        float padB = gb(r.y, 3.5, 4.5, fw.y) * gb(r.x, 3.8, 5.0, fw.x);
        float studs = length(mod(gc, 0.2) - 0.1);
        vec3 tactile = ${lin(0xeab94a)} * mix(1.0, 0.74 + 0.42 * gi(studs - 0.055, px), fine);
        slab = mix(slab, tactile, max(padA, padB));
        // Curb stone with a bright worn edge
        float curb = gb(block, -0.3, 0.0, wB);
        vec3 stone = ${lin(0xcfd8ec)} * (0.9 + 0.14 * gn(gp * 4.0));
        float cj = abs(gc.x) > abs(gc.y) ? mod(gc.y, 1.7) : mod(gc.x, 1.7);
        stone *= 1.0 - 0.3 * gi(cj - 0.03, px) * fine;
        slab = mix(slab, stone, curb);
        slab = mix(slab, ${lin(0xf2f6ff)}, gb(block, -0.07, 0.0, wB) * 0.8);

        vec3 ground = mix(road, slab, walk);

        // ---- Rain: darker stone, puddles that mirror the sky, ripples while it falls ----
        float pool = smoothstep(0.56, 0.68, gn(gp * 0.21 + 9.0) + 0.16 * gn(gp * 1.1) - 0.12 * walk) * uWet;
        float sheen = uWet * mix(0.55, 0.22, walk);
        ground *= 1.0 - uWet * mix(0.34, 0.2, walk) - pool * 0.22;
        vec3 vw = normalize(vViewPosition);
        float graze = pow(1.0 - clamp(dot(vw, normalize(vNormal)), 0.0, 1.0), 3.0);
        float mirror = clamp(sheen * graze + pool * (0.2 + 0.8 * graze), 0.0, 0.92);
        vec2 rc = floor(gp / 0.62); vec2 rf = fract(gp / 0.62) - 0.5;
        float rt = fract(uTime * 1.25 + gh(rc + 3.0) * 7.0);
        vec2 ro = (vec2(gh(rc + 21.0), gh(rc + 47.0)) - 0.5) * 0.5;
        float ripple = gb(length(rf - ro), rt * 0.24, rt * 0.24 + 0.022, 0.03) * (1.0 - rt) * (1.0 - rt) * uRain * fine * (0.2 + 0.8 * pool);
        diffuseColor.rgb *= ground * (1.0 - mirror * 0.75);
        totalEmissiveRadiance += uSky * mirror * mix(0.85, 0.5, uNight) + vec3(0.7, 0.82, 1.0) * ripple * 0.3;
        totalEmissiveRadiance += ${lin(0x4fd6ff)} * (1.0 - walk) * (core * flow * (0.3 + 0.75 * uNight) + halo * flow * (0.05 + 0.2 * uNight) * (1.0 + pool));`);
  };
  return { material, uniforms };
}
