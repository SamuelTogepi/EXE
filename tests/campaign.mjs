// Plays New Game from chapter 1 to the epilogue through the real engine, one chapter at a time.
// Damage is applied directly (this checks progression and reachability, not difficulty).
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(process.env.PW_ROOT ? resolve(process.env.PW_ROOT, 'noop.js') : import.meta.url);
const { chromium } = require('playwright');

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 683, height: 512 }, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`file://${resolve('dist/index.html')}?debug`);
await page.getByText('Start game').click({ timeout: 120000 });
await page.waitForFunction(() => !!window.__exe, null, { timeout: 120000 });

const result = await page.evaluate(() => {
  const g = window.__exe;
  const log = [];
  const V3 = g.pos.constructor;
  g.god = true;
  g.cb.onTriggerDialogue = () => {};
  g.cb.onOpenUpgrades = () => {};
  g.setPaused(true); // freeze the render loop's own stepping; we drive time ourselves
  const step = (seconds = 1 / 30) => {
    for (let i = 0; i < Math.max(1, Math.round(seconds * 30)); i++) { g.time += 1 / 30; g.step(1 / 30); g.clearOneShots(); }
  };
  const tp = (x, y, z) => { g.pos.set(x, y, z); g.vel.set(0, 0, 0); g.flying = false; };
  const obj = (pred) => g.world.objects.filter(pred);
  const slay = (pred) => {
    let n = 0;
    for (const e of g.enemies.filter((e) => !e.dead && !e.remove && pred(e))) {
      e.shielded = false;
      g.damageEnemy(e, 100000, new V3(), true);
      n++;
    }
    return n;
  };
  const near = (x, z, r) => (e) => Math.hypot(e.pos.x - x, e.pos.z - z) < r;
  const power = (id) => { g.cooldowns[id] = 0; g.aetherium = 88888; g.activatePower(id); };
  const interact = () => { step(0.2); g.input.interactPressed = true; step(); };

  const chapters = [
    () => { for (let i = 0; i < 40 && g.campaign.stage === 0; i++) { slay(near(0, 0, 90)); if (g.campaign.stage === 0) g.spawnEnemy('skirmisher', 10, 12, true); } },
    () => { const k = obj((o) => o.npc === 'kira')[0]; tp(k.pos.x - 1.8, 0, k.pos.z); interact(); },
    () => { for (const p of obj((o) => o.kind === 'plasma')) { tp(p.pos.x, p.pos.y, p.pos.z + 4); g.facing = Math.PI; g.camYaw = 0; step(0.2); power('arctic_breath'); step(1); } },
    () => {
      for (const p of obj((o) => o.kind === 'pylon')) {
        tp(p.pos.x + 7, 0, p.pos.z); step(0.2); power('electricity');
        for (let i = 0; i < 40 && !p.activated; i++) { step(0.5); slay(near(p.pos.x, p.pos.z, 30)); }
      }
    },
    () => { for (let i = 0; i < 10 && g.campaign.stage === 4; i++) { step(0.5); slay((e) => e.kind === 'echo'); } },
    () => {
      for (const s of obj((o) => o.kind === 'sigil')) {
        tp(s.pos.x + 4, 0, s.pos.z); step(0.5); slay(near(s.pos.x, s.pos.z, 30)); step(0.2);
        g.input.meleePressed = true; g.meleeCd = 0; step(0.8);
      }
    },
    () => { tp(0, 11.1, -160); step(1); slay((e) => e.kind === 'corvus_boss'); step(1); },
    () => { tp(23, 0, 125); for (let i = 0; i < 40 && g.campaign.stage === 7; i++) { step(1); slay(near(23, 125, 60)); } },
    () => {
      for (const c of obj((o) => o.kind === 'crystal' && !o.activated).slice(0, 6)) { tp(c.pos.x, Math.max(0, c.pos.y - 1), c.pos.z); step(0.1); }
      const p = obj((o) => o.npc === 'pike')[0]; tp(p.pos.x, 0, p.pos.z + 1.8); interact();
    },
    () => {
      const gate = obj((o) => o.kind === 'gate')[0]; step(0.2); tp(gate.pos.x, 0, gate.pos.z + 2); interact();
      for (const s of g.veil.shards) { tp(s.pos.x, s.pos.y - 1.3, s.pos.z); step(0.1); }
      const a = g.veil.arena; tp(a.x, a.y + 0.1, a.z); step(1); slay((e) => e.kind === 'null_boss'); step(5);
    },
    () => { tp(0, 0.3, -82); step(1); slay((e) => e.kind === 'vex_boss'); step(2); },
  ];

  for (let stage = 0; stage < chapters.length; stage++) {
    const marker = g.objectivePos();
    const entry = { chapter: stage + 1, marker: marker ? marker.toArray().map(Math.round).join(',') : null };
    try { chapters[stage](); step(0.5); } catch (err) { entry.error = String(err.stack || err).slice(0, 300); }
    entry.cleared = g.campaign.stage === stage + 1;
    log.push(entry);
    if (!entry.cleared) break;
  }
  return { log, finalStage: g.campaign.stage, inVeil: g.inVeil };
});

for (const e of result.log) console.log(`chapter ${e.chapter}: ${e.cleared ? 'cleared' : 'STUCK'}  marker=${e.marker}${e.error ? `  ${e.error}` : ''}`);
const ok = result.finalStage === 11 && !errors.length && result.log.every((e) => e.marker);
console.log(ok ? 'PASS: story completable' : `FAIL (stage ${result.finalStage}, inVeil ${result.inVeil}) ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
process.exit(ok ? 0 : 1);
