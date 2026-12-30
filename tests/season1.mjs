// Season 1: uses the real "Skip to Season 1" menu, then plays all nine missions through the live engine.
// Damage to enemies is applied directly, so this checks progression and recovery, not difficulty.
// Usage: npm run build && PW_ROOT=/tmp/pw node tests/season1.mjs
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(process.env.PW_ROOT ? resolve(process.env.PW_ROOT, 'noop.js') : import.meta.url);
const { chromium } = require('playwright');
const OUT = process.env.QA_OUT || '.qa';
mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (name, ok, detail = '') => { checks.push(ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  ${detail}`}`); };

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1204, height: 753 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/404|bad HTTP response code/.test(m.text())) errors.push(m.text().slice(0, 300)); });
// Served over http like the real game: Chromium can drop recent localStorage writes when leaving a file:// page
const html = readFileSync(resolve('dist/index.html'));
const server = createServer((req, res) => { if (!req.url.startsWith('/?')) { res.statusCode = 404; res.end(); return; } res.setHeader('content-type', 'text/html'); res.end(html); });
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const url = `http://127.0.0.1:${server.address().port}/?debug&edition=mac`;
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 80, timeout: 120000 });
const stored = (k) => page.evaluate((x) => localStorage.getItem(x), k);

// A main save from the previous version, part-way through chapter 4
await page.addInitScript(() => {
  if (localStorage.getItem('seeded')) return;
  localStorage.setItem('seeded', '1');
  localStorage.setItem('exe-veilbreaker-save-v3', JSON.stringify({ version: 3, aetherium: 70000, shards: 321, upgrades: { frame: 1 }, equippedSlots: ['energy_projection', 'cape_manipulation', 'shadow_teleport', 'chain_manipulation'], campaign: { stage: 3, kills: 9 } }));
});
await page.goto(url);
await page.waitForTimeout(3500);
await shot('title');
await page.getByRole('button', { name: /Skip to Season 1/ }).click({ timeout: 120000 });
await shot('title-skip-confirm');
await page.getByRole('button', { name: 'Start Season 1' }).click({ timeout: 120000 });
await page.waitForFunction(() => !!window.__exe, null, { timeout: 120000 });
await page.waitForTimeout(1500);
check('recap is the first thing shown', await page.getByText('EXE came through a crack').count() === 1);
await shot('season-start');
const start = await page.evaluate(() => { const g = window.__exe; return { near: g.enemies.filter((e) => Math.hypot(e.pos.x, e.pos.z) < 48).length, stage: g.campaign.stage, shards: g.shards, unlocked: g.unlocked.size, all: Object.keys(g.cooldowns).length }; });
check('skip starts after the main story with every power', start.stage === 11 && start.shards === 1200 && start.unlocked === start.all, JSON.stringify(start));
check('no roaming enemies in the Plaza', start.near === 0, start.near);

const r = await page.evaluate(() => {
  const g = window.__exe;
  const V3 = g.pos.constructor;
  const said = [];
  g.cb.onTriggerDialogue = (id) => said.push(id);
  g.cb.onPlayerDefeated = () => {};
  g.setPaused(true);
  g.god = true;
  const s1 = g.campaign.season1;
  const step = (sec = 1 / 30) => { for (let i = 0; i < Math.max(1, Math.round(sec * 30)); i++) { g.time += 1 / 30; g.step(1 / 30); g.clearOneShots(); } };
  const tp = (x, z) => { g.pos.set(x, 0, z); g.vel.set(0, 0, 0); g.flying = false; };
  const slay = () => g.enemies.filter((e) => e.temporary && !e.dead).forEach((e) => { e.shielded = false; g.damageEnemy(e, 1e6, new V3(), true); });
  const use = () => { g.input.interactPressed = true; step(); };
  const boss = () => g.enemies.find((e) => e.kind === 'zx_boss' && !e.dead);
  const die = () => { g.hp = 0; g.dead = true; step(0.2); g.respawn(); step(0.2); };
  const missions = g.seasonOne.constructor && g.seasonOne;
  const out = { log: [], unreachable: [], powers: [], fails: [] };

  // Everything must be walkable from the start
  step(1);
  const reach = (x, z) => { const n = g.nav; let [cx, cz] = n.nearestFree(0, 20); n.setGoal(x, z, 400); for (let i = 0; i < 3000; i++) { if (Math.hypot(cx - x, cz - z) < 4) return true; const d = n.direction(cx, cz); if (!d) return false; cx += d.x * 0.5; cz += d.z * 0.5; } return false; };
  missions.medallions.forEach((m, id) => { if (!reach(m.position.x, m.position.z)) out.unreachable.push(id); });

  const play = [
    () => { for (const t of [...missions.mission.targets]) { if (!reach(t.x, t.z)) out.unreachable.push(t.id); tp(t.x, t.z); step(0.2); } },
    () => { const t = missions.mission.targets[0]; tp(t.x, t.z); step(16); out.prompt = missions.prompt(); use(); },
    () => { for (const t of [...missions.mission.targets]) { if (!reach(t.x, t.z)) out.unreachable.push(t.id); tp(t.x, t.z); step(0.2); use(); } },
    () => { for (const [i, t] of [...missions.mission.targets].entries()) { if (!reach(t.x, t.z)) out.unreachable.push(t.id); tp(t.x, t.z); step(0.2); use(); if (i === 1) { die(); tp(t.x, t.z); step(0.2); use(); } step(0.3); slay(); step(0.3); } },
    () => { tp(0, -84); step(3); const b = boss(); if (!b) return out.fails.push('no duel'); step(2); g.damageEnemy(b, 1e6, new V3(), true); step(0.5); },
    () => { for (const t of [...missions.mission.targets]) { if (!reach(t.x, t.z)) out.unreachable.push(t.id); tp(t.x, t.z); step(0.2); use(); } },
    () => { tp(23, 121); step(1); die(); tp(23, 121); step(1); for (let i = 0; i < 4 && s1.mission === 6; i++) { slay(); step(0.5); } },
    () => { tp(0, 14); step(5); die(); tp(0, 14); step(0.5); for (let i = 0; i < 60 && s1.mission === 7; i++) { slay(); step(1); } },
    () => {
      tp(0, 14); step(3);
      if (!boss()) return out.fails.push('no final boss');
      die();
      if (boss()) out.fails.push('boss survived the restart');
      step(4);
      const b = boss();
      if (!b) return out.fails.push('boss did not come back after a loss');
      // Every attack runs to completion without error or leaving him invisible
      const moves = ['hand_blasts', 'strength', 'shockwave', 'telekinesis', 'psychic', 'earth', 'speed', 'electro', 'arm', 'guard', 'lightning', 'ice', 'vortex', 'ambush', 'scream', 'pyro', 'portal', 'time'];
      g.god = false;
      for (const m of moves) {
        g.hp = g.maxHp(); g.invuln = 0; b.telegraph = 0; b.shielded = false; b.lastHurt = g.time;
        g.pos.copy(b.pos).add(new V3(2, 0, 0)).setY(0);
        g.zxBegin(b, m);
        let first = null;
        const warned = b.telegraph;
        for (let i = 0; i < 100; i++) { b.attackCd = 9; const hp = g.hp; step(); if (first === null && g.hp < hp) first = i / 30; if (g.dead) { g.dead = false; g.hp = g.maxHp(); } }
        if (!b.group.visible) out.fails.push(`${m} left him invisible`);
        if (first !== null && first < 0.4) out.fails.push(`${m} hits after ${first.toFixed(2)}s`);
        out.powers.push(`${m}:${warned.toFixed(2)}s${first === null ? '' : `, lands ${first.toFixed(2)}s`}`);
      }
      g.god = true;
      // Healing: only when left alone, and never back into an earlier phase
      b.shielded = false; g.damageEnemy(b, b.maxHp * 0.4, new V3(), true); b.stagger = 0; const low = b.hp;
      b.lastHurt = g.time; b.stagger = 0; step(3); out.earlyHeal = b.hp > low;
      b.lastHurt = -999; for (let i = 0; i < 80; i++) { b.stagger = 0; step(1); if (!boss()) break; }
      out.healed = b.hp > low; out.capped = b.hp <= b.maxHp * 0.67 + 1;
      g.damageEnemy(b, b.maxHp * 0.38, new V3(), true); b.stagger = 0; step(1); out.phase = b.phase;
      b.shielded = false; g.damageEnemy(b, 1e6, new V3(), true); step(1);
    },
  ];
  for (let i = 0; i < play.length; i++) {
    let err = '';
    try { step(0.5); play[i](); step(0.3); } catch (e) { err = String(e.stack || e).slice(0, 400); }
    out.log.push({ mission: i + 1, ok: s1.mission === i + 1 && !err, err, at: s1.mission });
    if (s1.mission !== i + 1) break;
  }
  g.seasonOne.medallions.forEach((m) => { tp(m.position.x, m.position.z); step(0.2); });
  step(0.5);
  out.medallions = s1.medallions.length;
  out.lanMedal = g.zxMedalShown;
  out.said = said;
  out.zxDefeated = s1.zxDefeated;
  out.leftovers = g.zxFx.count;
  step(6);
  out.leftoversLater = g.zxFx.count;
  return out;
});
r.log.forEach((m) => check(`mission ${m.mission} completes`, m.ok, `stopped at ${m.at} ${m.err}`));
check('missions 4, 7, 8 and 9 recover after a defeat', r.log.length === 9 && r.log.every((m) => m.ok));
check('every objective and medallion can be walked to', r.unreachable.length === 0, r.unreachable.join(', '));
check('every attack resolves, and none lands within 0.4 seconds', r.fails.length === 0 && r.powers.length === 18, r.fails.join('; '));
check('he heals only when left alone, never past his phase', !r.earlyHeal && r.healed && r.capped, JSON.stringify([r.earlyHeal, r.healed, r.capped]));
check('third phase reached', r.phase === 3, r.phase);
check('all 12 medallions collected and Lan wears one', r.medallions === 12 && r.lanMedal, r.medallions);
check('effects are cleaned up', r.leftoversLater === 0, r.leftoversLater);
check('finale played', r.said.includes('s1_finale') && r.zxDefeated);
console.log('     ' + r.powers.join('\n     '));

const season = JSON.parse(await stored('exe-veilbreaker-save-v4-season1'));
check('season progress saved in its own slot', season?.campaign.season1.mission === 9);
check('main save was not written by skipping', (await stored('exe-veilbreaker-save-v4')) === null && JSON.parse(await stored('exe-veilbreaker-save-v3')).campaign.stage === 3);
await page.goto(url);
const shown = (t) => page.getByText(t).waitFor({ timeout: 60000 }).then(() => true, () => false);
check('title offers both saves', await shown('Chapter 4 — Blackout') && await shown('Season complete, free roam'));
await page.getByRole('button', { name: /^Continue Chapter/ }).click({ timeout: 120000 });
await page.waitForFunction(() => !!window.__exe, null, { timeout: 120000 });
const back = await page.evaluate(() => ({ stage: window.__exe.campaign.stage, shards: window.__exe.shards, up: window.__exe.upgrades.frame }));
check('old v3 save migrates with its progress', back.stage === 3 && back.shards === 321 && back.up === 1, JSON.stringify(back));
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
server.close();
const ok = checks.every(Boolean);
console.log(ok ? `PASS (${checks.length} checks)` : `FAILED ${checks.filter((c) => !c).length} of ${checks.length}`);
process.exit(ok ? 0 : 1);
