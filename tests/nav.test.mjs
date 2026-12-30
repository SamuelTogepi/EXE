// Unit tests for enemy navigation and aiming. Run: node --test tests/nav.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { transformSync } from 'esbuild';

const source = readFileSync(new URL('../src/engine3d/NavGrid.ts', import.meta.url), 'utf8');
const { code } = transformSync(source, { loader: 'ts', format: 'esm' });
const { NavGrid, screenBearing, leadOffset } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);

const wall = { minX: -10, maxX: 10, minZ: -1, maxZ: 1, topY: 10 };

test('threat arrow points to the side the enemy is actually on', () => {
  // Camera looking down -z: +x is screen right (positive, CSS clockwise)
  assert.ok(Math.abs(screenBearing(5, 0, 0, -1) - Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(screenBearing(-5, 0, 0, -1) + Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(screenBearing(0, -5, 0, -1)) < 1e-9);
  // Camera looking down +x: +z is screen right
  assert.ok(Math.abs(screenBearing(0, 5, 1, 0) - Math.PI / 2) < 1e-9);
});

test('a building breaks line of sight and the flow field walks round it', () => {
  const nav = new NavGrid([wall], 40);
  assert.equal(nav.lineClear(0, -10, 0, 10), false);
  assert.equal(nav.lineClear(20, -10, 20, 10), true);
  nav.setGoal(0, 10);
  let x = 0;
  let z = -10;
  for (let i = 0; i < 400 && Math.hypot(x, z - 10) > 2; i++) {
    const d = nav.direction(x, z);
    assert.ok(d, 'path exists');
    x += d.x * 0.3;
    z += d.z * 0.3;
    assert.equal(nav.isBlocked(x, z), false, `walked into the wall at ${x.toFixed(1)},${z.toFixed(1)}`);
  }
  assert.ok(Math.hypot(x, z - 10) <= 2, 'arrived');
});

test('spawns inside a wall are pushed to open ground; rooftops and bridges do not block', () => {
  const nav = new NavGrid([wall, { minX: 20, maxX: 30, minZ: 20, maxZ: 30, topY: 11, bottomY: 9.8 }], 40);
  assert.equal(nav.isBlocked(...nav.nearestFree(0, 0)), false);
  assert.equal(nav.isBlocked(25, 25), false);
});

test('a sealed-off goal reports no path instead of walking through walls', () => {
  const box = [
    { minX: -8, maxX: 8, minZ: -8, maxZ: -6, topY: 5 }, { minX: -8, maxX: 8, minZ: 6, maxZ: 8, topY: 5 },
    { minX: -8, maxX: -6, minZ: -8, maxZ: 8, topY: 5 }, { minX: 6, maxX: 8, minZ: -8, maxZ: 8, topY: 5 },
  ];
  const nav = new NavGrid(box, 40);
  nav.setGoal(0, 0);
  assert.equal(nav.direction(20, 20), null);
});

test('lead aim scales with skill', () => {
  assert.deepEqual(leadOffset(14, 14, 8, 0, 0), [0, 0]);
  assert.deepEqual(leadOffset(14, 14, 8, 0, 0.5), [4, 0]);
});
