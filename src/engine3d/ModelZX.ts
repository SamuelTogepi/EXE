/**
 * MEGA MAN MODEL ZX, built from the supplied turnaround sheet.
 *
 * Crimson helmet with two tall horns, teal crest, white side fins, green eyes, waist-length blond hair.
 * Cropped crimson jacket with white trim over a navy undersuit. White hips and thighs with twin teal belt
 * gems. Crimson forearms with a teal gem, gold wrists and ankles, navy soles.
 *
 * He shares the `human` skeleton with the rest of the cast, so proportions and shading match.
 * He carries no ZX-Saber and no ZX-Buster: he fights only with his 30 powers.
 */
import * as THREE from 'three';
import { human } from './Characters';
import type { Character, CharAnim } from './Characters';
import { applyRimLight, ball, cone, crownPatch, cyl, lathe, loft, PartBuilder, pill, rbox } from './ToonKit';

const RED = 0xd92f50;
const RED_DARK = 0xa51f3d;
const WHITE = 0xf4f3f8;
const NAVY = 0x2c2f52;
const GOLD = 0xf0b83f;
const TEAL = 0x2fc9ab;
const HAIR = 0xf3cf72;

const joint = (parent: THREE.Object3D, x: number, y: number, z: number) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};
const damp = (g: THREE.Object3D, x: number, y: number, z: number, k: number) => {
  g.rotation.x += (x - g.rotation.x) * k;
  g.rotation.y += (y - g.rotation.y) * k;
  g.rotation.z += (z - g.rotation.z) * k;
};

export function makeModelZX(): Character {
  const h = human({ skin: 0xf3c6a0, top: NAVY, bottom: NAVY, shoe: 0x262a4c, eye: '#1fae6b', stern: true }, (where, b, s) => {
    if (where === 'torso') {
      // Cropped jacket, white hem, high navy collar
      b.add(lathe([[0.186, 0.2], [0.2, 0.3], [0.198, 0.42], [0.14, 0.51], [0.085, 0.54]], 1.18, 0.95), RED);
      b.add(lathe([[0.19, 0.17], [0.203, 0.19], [0.196, 0.225]], 1.18, 0.95), WHITE);
      b.add(rbox(0.016, 0.3, 0.02, 0.006), RED_DARK, { p: [0, 0.35, 0.187], flat: true });
      b.add(lathe([[0.078, 0.5], [0.082, 0.58]], 1.05, 1), NAVY);
      // White hip armour and twin teal gems
      b.add(lathe([[0.05, -0.14], [0.165, -0.08], [0.172, 0.0], [0.15, 0.05]], 1.2, 0.95), WHITE);
      b.pair(() => cyl(0.052, 0.052, 0.04, 18), WHITE, { p: [0.085, 0.01, 0.155], r: [Math.PI / 2, 0, 0] });
      b.pair(() => cyl(0.034, 0.034, 0.05, 18), TEAL, { p: [0.085, 0.01, 0.162], r: [Math.PI / 2, 0, 0], glow: true });
    } else if (where === 'head') {
      b.add(crownPatch(0.216, 0.42, 3.75, -1.57, 1.57, 22, 20), RED, { p: [0, 0.2, 0] });
      // Navy band at the back of the helmet
      b.add(lathe([[0.2, 0.06], [0.215, 0.12], [0.212, 0.17]], 1, 1, Math.PI / 2 + 0.7, Math.PI - 1.4, 16), NAVY);
      // Pointed brow and teal crest
      b.add(loft([{ z: 0.06, w: 0.41, y0: 0.3, y1: 0.37 }, { z: 0.17, w: 0.32, y0: 0.295, y1: 0.37 }, { z: 0.245, w: 0.07, y0: 0.27, y1: 0.34 }]), RED_DARK);
      b.add(loft([{ z: -0.02, w: 0.1, y0: 0.37, y1: 0.455 }, { z: 0.12, w: 0.17, y0: 0.34, y1: 0.45 }, { z: 0.25, w: 0.05, y0: 0.3, y1: 0.38 }]), TEAL);
      // Tall horns, white side fins, ear discs
      b.pair(() => cone(0.085, 0.4, 5), RED, { p: [0.155, 0.5, -0.05], r: [-0.1, 0, -0.26] });
      b.pair(() => cone(0.036, 0.25, 5), RED_DARK, { p: [0.152, 0.47, -0.012], r: [-0.1, 0, -0.26], flat: true });
      b.pair(() => cone(0.04, 0.3, 4), WHITE, { p: [0.34, 0.24, -0.05], r: [0, 0.25, -1.25] });
      b.pair(() => cyl(0.065, 0.065, 0.05, 16), WHITE, { p: [0.208, 0.18, 0], r: [0, 0, Math.PI / 2] });
      // Side locks framing the face
      b.pair(() => pill(0.026, 0.24), HAIR, { p: [0.165, 0.02, 0.09], r: [0, 0, 0.08] });
    } else if (where === 'leg') {
      b.add(lathe([[0.08, -0.44], [0.118, -0.34], [0.132, -0.18], [0.12, -0.04], [0.06, 0.04]]), WHITE);
      b.add(lathe([[0.09, -0.8], [0.112, -0.68], [0.108, -0.5], [0.088, -0.42]]), RED);
      b.add(loft([{ z: 0.05, w: 0.15, y0: -0.54, y1: -0.37 }, { z: 0.11, w: 0.12, y0: -0.52, y1: -0.38 }, { z: 0.14, w: 0.05, y0: -0.49, y1: -0.41 }]), RED);
      b.add(lathe([[0.1, -0.87], [0.112, -0.84], [0.1, -0.78]]), GOLD);
      b.add(loft([{ z: -0.08, w: 0.15, y0: -0.94, y1: -0.85 }, { z: 0.06, w: 0.18, y0: -0.94, y1: -0.84 }, { z: 0.19, w: 0.12, y0: -0.94, y1: -0.89 }]), RED);
    } else {
      b.add(lathe([[0.075, -0.2], [0.092, -0.14], [0.086, -0.02], [0.06, 0.02]]), RED);
      b.add(lathe([[0.072, -0.245], [0.086, -0.22], [0.078, -0.19]]), GOLD);
      b.add(ball(0.03, 10, 8), TEAL, { p: [0.083 * s, -0.1, 0.02], s: [0.5, 1.3, 1], glow: true });
      b.add(ball(0.066), WHITE, { p: [0, -0.28, 0.01], s: [0.9, 1.05, 1] });
    }
  });
  applyRimLight(h.mat, 0xff6f86, 0.5, 2.5);

  // Puffed short sleeves with white cuffs
  for (const upper of [h.armL, h.armR]) {
    upper.add(new PartBuilder()
      .add(lathe([[0.076, -0.17], [0.112, -0.1], [0.112, 0.0], [0.05, 0.075]]), RED)
      .add(lathe([[0.078, -0.195], [0.086, -0.18], [0.082, -0.155]]), WHITE)
      .build(h.mat, 0.011));
  }

  // Long blond hair: four linked segments so it trails and settles
  const hair: THREE.Group[] = [];
  let parent: THREE.Object3D = h.head;
  const lengths = [0.3, 0.32, 0.32, 0.34];
  lengths.forEach((len, i) => {
    const j = joint(parent, 0, i === 0 ? 0.08 : -lengths[i - 1], i === 0 ? -0.17 : 0);
    // One tapering lock: each segment starts at the width the last one ended, overlapped to hide the joint
    const w = [0.12, 0.175, 0.165, 0.12, 0.004];
    const b = new PartBuilder().add(lathe([[0.004, -len - 0.05], [w[i + 1] * 0.96, -len + 0.005], [(w[i] + w[i + 1]) / 2 + 0.012, -len / 2], [w[i], 0], [w[i] * 0.55, 0.05], [0.004, 0.07]], 1, 0.42), HAIR);
    j.add(b.build(h.mat, 0.011));
    hair.push(j);
    parent = j;
  });

  const root = new THREE.Group();
  h.group.scale.setScalar(1.24);
  root.add(h.group);

  // Force Fields: shown while his guard is up. Guard-breaking hits shatter it.
  const shield = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.75, 2),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.2, wireframe: true, depthWrite: false }),
  );
  shield.name = 'shield';
  shield.position.y = 1.25;
  shield.visible = false;
  root.add(shield);

  return {
    group: root,
    mat: h.mat,
    shield,
    animate(a: CharAnim) {
      const k = 1 - Math.exp(-a.dt * 11);
      const breath = Math.sin(a.time * 1.6);
      const stride = Math.sin(a.time * 8) * Math.min(1, a.move);
      const calm = 1 - Math.min(1, a.move + a.tell + a.strike);
      // Every few seconds he raises his chin and opens a hand, as if accepting applause
      const pose = calm * Math.max(0, Math.sin(a.time * 0.42)) ** 6;
      h.hips.position.y = 1.0 + breath * 0.007 - a.tell * 0.07;
      damp(h.torso, 0.02 + breath * 0.012 + a.move * 0.16 - a.tell * 0.22 + a.strike * 0.4, a.strike * 0.5 - pose * 0.18, 0, k);
      damp(h.head, (a.talking ? Math.sin(a.time * 6.5) * 0.05 : 0) - 0.05 - pose * 0.14, Math.sin(a.time * 0.5) * 0.12 * calm, 0, k);
      damp(h.armL, -0.1 + stride * 0.4 - a.tell * 1.3 - pose * 0.9 - (a.talking ? 0.5 + Math.sin(a.time * 3.1) * 0.25 : 0), 0, 0.2 + a.tell * 0.6 + pose * 0.5, k);
      damp(h.armR, -0.1 - stride * 0.4 + a.tell * 0.5 - a.strike * 1.8, 0, -0.2 - a.tell * 0.35, k);
      damp(h.elbL, -0.3 - a.tell * 0.5 - pose * 0.5 - (a.talking ? 0.5 : 0), 0, 0, k);
      damp(h.elbR, -0.3 - a.tell * 0.9 + a.strike * 0.3, 0, 0, k);
      damp(h.legL, -0.05 - stride * 0.5 + a.move * 0.2, 0, 0.08, k);
      damp(h.legR, 0.05 + stride * 0.5 + a.move * 0.35, 0, -0.08, k);
      hair.forEach((j, i) => {
        damp(j, 0.06 + a.move * 0.24 + a.strike * 0.12 + Math.sin(a.time * 2 - i * 0.7) * 0.05, 0, Math.sin(a.time * 1.4 - i * 0.6) * 0.05, k * 0.6);
      });
      shield.rotation.y += a.dt * 0.6;
    },
  };
}
