import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** A square of the city whose static props are merged into a few meshes, so it can be skipped when far away or off screen. */
export interface Sector { group: THREE.Group; x: number; z: number; range: number }

type Layer = { material: THREE.Material; name: string; parts: THREE.BufferGeometry[] };

/**
 * Collects PartBuilder props and bakes them per sector. One draw call per material per sector, however many props it holds,
 * and three.js can cull each sector for both the camera and the shadow map.
 */
export class SectorBaker {
  private cells = new Map<string, { cx: number; cz: number; layers: Map<string, Layer> }>();
  constructor(private readonly size = 86) {}

  add(proto: THREE.Group, at: THREE.Matrix4, tint?: THREE.Color) {
    const px = at.elements[12];
    const pz = at.elements[14];
    const i = Math.floor(px / this.size);
    const j = Math.floor(pz / this.size);
    const key = `${i},${j}`;
    let cell = this.cells.get(key);
    if (!cell) this.cells.set(key, (cell = { cx: (i + 0.5) * this.size, cz: (j + 0.5) * this.size, layers: new Map() }));
    for (const child of proto.children) {
      const src = child as THREE.Mesh;
      let layer = cell.layers.get(src.name);
      if (!layer) cell.layers.set(src.name, (layer = { material: src.material as THREE.Material, name: src.name, parts: [] }));
      const g = src.geometry.clone().applyMatrix4(at);
      if (tint && src.name === 'solid') {
        const c = g.attributes.color as THREE.BufferAttribute;
        for (let k = 0; k < c.count; k++) c.setXYZ(k, c.getX(k) * tint.r, c.getY(k) * tint.g, c.getZ(k) * tint.b);
      }
      layer.parts.push(g);
    }
  }

  build(parent: THREE.Object3D, range: number, castShadow: boolean): Sector[] {
    const out: Sector[] = [];
    for (const cell of this.cells.values()) {
      const group = new THREE.Group();
      for (const layer of cell.layers.values()) {
        const m = new THREE.Mesh(mergeGeometries(layer.parts)!, layer.material);
        layer.parts.forEach((p) => p.dispose());
        m.name = layer.name;
        m.castShadow = castShadow && layer.name === 'solid';
        m.receiveShadow = layer.name === 'solid';
        m.matrixAutoUpdate = false;
        group.add(m);
      }
      parent.add(group);
      out.push({ group, x: cell.cx, z: cell.cz, range: range + this.size * 0.71 });
    }
    this.cells.clear();
    return out;
  }
}

export function cullSectors(sectors: Sector[], x: number, z: number) {
  for (const s of sectors) s.group.visible = Math.hypot(s.x - x, s.z - z) < s.range;
}
