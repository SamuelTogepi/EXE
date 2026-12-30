// Headless playtest: boots the production build at 12.9" iPad Pro size, then audits the live world.
// Usage: npm run build && node tests/smoke.mjs   (requires `playwright` to be resolvable)
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(process.env.PW_ROOT ? resolve(process.env.PW_ROOT, 'noop.js') : import.meta.url);
const { chromium } = require('playwright');

const OUT = process.env.QA_OUT || '.qa';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 1024 }, hasTouch: true });
// iOS 15 has no canvas roundRect: run without it so nothing quietly depends on it
await page.addInitScript(() => { delete CanvasRenderingContext2D.prototype.roundRect; });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 300)}`); });

await page.goto(`file://${resolve('dist/index.html')}?debug`);
await page.waitForTimeout(5000);
await page.screenshot({ path: `${OUT}/title.jpg`, type: 'jpeg', quality: 70 });

await page.getByText('Veil Simulator').first().click({ timeout: 120000 });
await page.waitForFunction(() => !!window.__exe, null, { timeout: 90000 });
await page.waitForTimeout(3000);
for (let i = 0; i < 6; i++) {
  const skip = page.getByRole('button', { name: /SKIP/ });
  if (await skip.count()) await skip.first().click();
  await page.waitForTimeout(250);
}
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/plaza.jpg`, type: 'jpeg', quality: 70 });

// ---- World audit: live enemy positions and district props vs. buildings ----
const audit = await page.evaluate(() => {
  const g = window.__exe;
  const inside = (x, y, z) => g.world.colliders.some((c) => x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ && y < c.topY && y > (c.bottomY ?? -1));
  const enemiesInWalls = g.enemies.filter((e) => inside(e.pos.x, e.pos.y + 0.8, e.pos.z)).map((e) => e.id);
  const objectsInWalls = g.world.objects.filter((o) => !['sigil', 'pylon', 'npc'].includes(o.kind) && inside(o.pos.x, o.pos.y + 0.9, o.pos.z)).map((o) => o.id);
  const big = g.world.colliders.filter((c) => c.maxX - c.minX >= 13 && c.maxZ - c.minZ >= 13 && c.topY < 60 && (c.bottomY ?? 0) === 0);
  const props = g.world.colliders.filter((c) => c.maxX - c.minX < 8 && c.maxZ - c.minZ < 5 && c.topY <= 4.6 && (c.bottomY ?? 0) === 0);
  const propsInBuildings = props.filter((p) => big.some((c) => p.minX < c.maxX && p.maxX > c.minX && p.minZ < c.maxZ && p.maxZ > c.minZ && c.maxX < 90 && c.minX > -170)).length;
  return { enemiesInWalls, objectsInWalls, propsInBuildings };
});

// ---- Simulated play (steps the engine directly, so it runs the same on a slow CI box) ----
const sim = await page.evaluate(() => {
  const g = window.__exe;
  const out = { crashes: [] };
  const input = g.input;
  g.god = true;
  g.settings = { ...g.settings, difficulty: 'standard' };
  const run = (seconds, each) => {
    for (let i = 0; i < seconds * 30; i++) {
      g.time += 1 / 30;
      try { g.step(1 / 30); } catch (err) { out.crashes.push(String(err.stack || err).slice(0, 300)); return; }
      g.clearOneShots();
      each?.(i);
    }
  };
  const tp = (x, y, z) => { g.pos.set(x, y, z); g.vel.set(0, 0, 0); };
  const inside = (p) => g.pointInSolid(p.clone().setY(p.y + 0.8));

  // 1. Pathfinding: a Skirmisher on the far side of a tower must get to EXE
  g.enemies.forEach((e) => { e.dead = true; e.temporary = true; e.group.visible = false; });
  const b = g.world.colliders.find((c) => c.topY > 20 && c.minX > 25 && c.maxX < 90 && c.minZ > -80 && c.maxZ < 60);
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const [px, pz] = g.nav.nearestFree(cx, b.minZ - 3);
  const [ex, ez] = g.nav.nearestFree(cx, b.maxZ + 3);
  tp(px, 0, pz);
  const foe = g.spawnEnemy('skirmisher', ex, ez, true);
  const startGap = Math.hypot(foe.pos.x - g.pos.x, foe.pos.z - g.pos.z);
  const startBlocked = !g.nav.lineClear(foe.pos.x, foe.pos.z, g.pos.x, g.pos.z);
  let best = startGap;
  run(12, () => { best = Math.min(best, Math.hypot(foe.pos.x - g.pos.x, foe.pos.z - g.pos.z)); });
  out.pathfinding = { startBlocked, startGap: +startGap.toFixed(1), closestGap: +best.toFixed(1) };
  foe.dead = true; foe.group.visible = false;

  // 2. Crowd fight in the Plaza: attack tokens must cap simultaneous wind-ups
  tp(0, 0, 20);
  for (let i = 0; i < 9; i++) g.spawnEnemy(['skirmisher', 'skirmisher', 'sentinel'][i % 3], -12 + i * 3, 12 + (i % 2) * 14, true);
  let maxWindups = 0;
  let stuck = 0;
  run(25, () => {
    const live = g.enemies.filter((e) => !e.dead && !e.remove);
    maxWindups = Math.max(maxWindups, live.filter((e) => e.telegraph > 0).length);
    stuck = Math.max(stuck, live.filter((e) => inside(e.pos)).length);
  });
  out.crowd = { maxSimultaneousWindups: maxWindups, maxEnemiesInWalls: stuck };

  // 3. Lan keeps up, stays out of the lens and never takes the prompt while following
  g.enemies.forEach((e) => { e.dead = true; e.temporary = true; e.group.visible = false; });
  tp(0, 0, 40);
  let promptStolen = 0;
  let minLens = 99;
  const lan = g.world.objects.find((o) => o.npc === 'lan');
  input.moveY = -1;
  run(6, (i) => {
    if (g.interactTarget?.npc === 'lan') promptStolen++;
    if (i > 60 && lan.mesh.visible) minLens = Math.min(minLens, g.camera.position.distanceTo(lan.pos));
  });
  input.moveY = 0;
  run(3);
  out.lanSpot = { exe: g.pos.toArray().map((n) => +n.toFixed(1)), lan: lan.pos.toArray().map((n) => +n.toFixed(1)) };
  out.lan = { distance: +lan.pos.distanceTo(g.pos).toFixed(1), framesPromptStolen: promptStolen, closestToCamera: +minLens.toFixed(1), visible: lan.mesh.visible };

  // 5. Elites
  const clear = () => { g.enemies.forEach((e) => { e.dead = true; e.temporary = true; e.remove = true; g.scene.remove(e.group); }); run(0.1); };
  const none = g.vel.clone().set(0, 0, 0);
  const hit = (e, n) => { const hp = e.hp; e.shielded = false; g.combo = 0; g.damageEnemy(e, n, none, true); return hp - e.hp; };
  clear(); tp(0, 0, 60);
  const boss = g.spawnEnemy('warden', 6, 60, true, undefined, 'commander');
  const grunt = g.spawnEnemy('brute', 9, 62, true);
  const guarded = hit(grunt, 40);
  hit(boss, 1e6);
  const open = hit(grunt, 40);
  const stunned = grunt.bound > 2;
  clear();
  const bomb = g.spawnEnemy('skirmisher', 4, 60, true, undefined, 'volatile');
  const neighbour = g.spawnEnemy('brute', 5.5, 61, true);
  const hpBefore = neighbour.hp;
  hit(bomb, 1e6);
  const marked = g.blasts.count;
  neighbour.bound = 9; g.god = false; g.invuln = 0; tp(2.5, 0, 60); const myHp = g.hp = g.maxHp();
  run(1.6);
  out.elites = { guarded, open, stunned, marked, blastOnNeighbour: Math.round(hpBefore - neighbour.hp), blastOnPlayer: Math.round(myHp - g.hp), left: g.blasts.count };
  g.god = true; g.hp = g.maxHp(); clear();

  // 6. Noodle Run: rooftops are standable, and a runner without Flight beats the clock
  const stand = g.world.objects.find((o) => o.kind === 'stand');
  const badRoofs = g.world.rooftops.filter((r) => Math.abs(g.groundAt(r.x, r.z, r.y + 0.5) - r.y) > 0.05).length;
  const legs = [];
  for (let n = 0; n < 2; n++) {
    clear(); g.breach = null; g.breachTimer = 999; tp(stand.pos.x, 0, stand.pos.z + 1.6); run(0.2);
    if (g.interactTarget?.kind !== 'stand') out.crashes.push('stand not interactable');
    input.interactPressed = true; run(1 / 30);
    let guard = 0;
    while (g.delivery && guard++ < 2400) {
      const d = g.delivery; const i = d.i; const to = d.stops[i];
      const dx = to.x - g.pos.x; const dz = to.z - g.pos.z; const far = Math.hypot(dx, dz);
      g.camYaw = Math.atan2(-dx, -dz);
      input.moveY = far > 1.2 ? -Math.min(1, far / 5) : 0; input.moveX = 0;
      input.jumpHeld = to.y > g.pos.y + 0.5 || !g.grounded || far > 14;
      if (g.grounded && (to.y > g.pos.y + 0.5 || far > 14)) input.jumpPressed = true;
      const heat = d.heat;
      run(1 / 30);
      if (!g.delivery || g.delivery.i !== i) legs.push(+heat.toFixed(2));
    }
    input.moveY = 0; input.jumpHeld = false;
  }
  out.noodle = { rooftops: g.world.rooftops.length, badRoofs, heatOnArrival: legs, best: g.campaign.noodleBest };

  // 7. Rain: soaks the ground, turns the sky, lets Volt reach further
  tp(0, 0, 60); clear();
  g.weather.set(true, 999); run(12);
  const wet = { rain: +g.weather.rain.toFixed(2), wet: +g.weather.wet.toFixed(2), overcast: +g.sky.overcast.toFixed(2) };
  const chain = (raining) => { clear(); g.weather.rain = raining ? 1 : 0; g.weather.set(raining, 999); tp(0, 0, 60); g.camYaw = 0; for (let i = 0; i < 9; i++) { const e = g.spawnEnemy('brute', 0, 52 - i * 8, true); e.bound = 9; } run(0.1); const hp = g.enemies.map((e) => e.hp); g.cooldowns.electricity = 0; g.aetherium = 88888; g.activatePower('electricity'); return g.enemies.filter((e, i) => e.hp < hp[i]).length; };
  out.weather = { ...wet, voltDry: chain(false), voltWet: chain(true) };
  g.weather.set(false, 999); g.weather.rain = 0; g.weather.wet = 0; clear();

  // 4. Every power, every boss arena and the Veil: no exceptions, no NaN
  const powers = ['energy_projection', 'cape_manipulation', 'shadow_teleport', 'chain_manipulation', 'flight', 'pyrokinesis', 'arctic_breath', 'energy_absorption', 'time_manipulation', 'black_hole', 'electricity', 'telekinesis', 'cloning'];
  for (const [x, y, z] of [[30, 11.1, -160], [0, 0.3, -85], [23, 0, 125]]) {
    tp(x, y, z);
    run(8);
    for (const id of powers) { g.cooldowns[id] = 0; g.aetherium = 88888; try { g.activatePower(id); } catch (err) { out.crashes.push(`${id}: ${err}`); } run(0.5); }
    input.meleePressed = true; run(0.5); input.blastReleased = true; run(0.5); input.dodgePressed = true; run(1);
    if (g.flying) { g.activatePower('flight'); run(1); }
  }
  try { g.enterVeil(); run(8); g.exitVeil?.(); } catch (err) { out.crashes.push(`veil: ${err}`); }
  const nums = [g.pos, ...g.enemies.map((e) => e.pos)].flatMap((v) => [v.x, v.y, v.z]);
  out.allFinite = nums.every(Number.isFinite);
  out.bossesSeen = [...new Set(g.enemies.filter((e) => e.kind.endsWith('_boss')).map((e) => e.kind))];
  out.crashes = [...new Set(out.crashes)].slice(0, 6);
  return out;
});

// ---- Look at the districts ----
await page.reload();
await page.waitForTimeout(3000);
await page.getByText('Veil Simulator').first().click({ timeout: 120000 });
await page.waitForFunction(() => !!window.__exe, null, { timeout: 90000 });
await page.waitForTimeout(1500);
for (let i = 0; i < 6; i++) { const s = page.getByRole('button', { name: /SKIP/ }); if (await s.count()) await s.first().click(); await page.waitForTimeout(200); }
for (const [name, x, z, yaw] of [['harbor', 23, 154, 0], ['twin', -96, 122, 0], ['rows', -113, 40, 0.5]]) {
  await page.evaluate(([x, z, yaw]) => {
    const g = window.__exe;
    g.god = true; g.pos.set(x, 0, z); g.vel.set(0, 0, 0); g.camYaw = yaw; g.facing = Math.PI + yaw; g.camPos.set(0, 0, 0);
    g.enemies.forEach((e) => { e.dead = true; e.temporary = true; e.group.visible = false; });
    for (let i = 0; i < 75; i++) { g.time += 1 / 30; g.step(1 / 30); g.clearOneShots(); }
    g.toast = null;
  }, [x, z, yaw]);
  await page.waitForTimeout(2500);
  for (let i = 0; i < 4; i++) { const s = page.getByRole('button', { name: /SKIP/ }); if (await s.count()) await s.first().click(); await page.waitForTimeout(200); }
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 70 });
}

const perf = await page.evaluate(() => {
  const i = window.__exe.renderer.info;
  return { drawCalls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures };
});

console.log(JSON.stringify({ audit, sim, perf, errors: [...new Set(errors)].slice(0, 15) }, null, 2));
await browser.close();

const failures = [];
if (audit.enemiesInWalls.length || audit.objectsInWalls.length || audit.propsInBuildings) failures.push('something is buried in a building');
if (!sim.pathfinding.startBlocked || sim.pathfinding.closestGap > 8) failures.push('enemy could not path to EXE');
if (sim.crowd.maxSimultaneousWindups > 5) failures.push('attack tokens not limiting wind-ups');
if (sim.lan.framesPromptStolen || sim.lan.distance > 12 || sim.lan.distance < 1.2) failures.push('companion behaviour');
if (!(sim.elites.guarded < sim.elites.open * 0.75) || !sim.elites.stunned || sim.elites.blastOnNeighbour < 50 || sim.elites.blastOnPlayer < 5 || sim.elites.left) failures.push('elite behaviour');
if (sim.noodle.badRoofs || sim.noodle.rooftops < 12 || sim.noodle.heatOnArrival.length < 6 || sim.noodle.best == null) failures.push('noodle run not finishable on foot');
if (sim.weather.rain < 0.6 || sim.weather.overcast < 0.6 || sim.weather.voltWet <= sim.weather.voltDry) failures.push('weather');
if (sim.crashes.length || !sim.allFinite) failures.push('simulation crashed or produced NaN');
if (errors.some((e) => e.startsWith('pageerror'))) failures.push('page errors');
console.log(failures.length ? `FAIL: ${failures.join('; ')}` : 'PASS');
process.exit(failures.length ? 1 : 0);
