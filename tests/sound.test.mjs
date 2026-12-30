// The game must keep working when AudioManager.ts is replaced with the author's original, which has fewer sounds.
// Run: node --test tests/sound.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const entry = fileURLToPath(new URL('../src/engine/Sound.ts', import.meta.url));

async function loadWith(stub) {
  const out = await build({
    entryPoints: [entry], bundle: true, write: false, format: 'esm',
    plugins: [{ name: 'stub', setup(b) {
      b.onResolve({ filter: /AudioManager$/ }, () => ({ path: 'stub', namespace: 'stub' }));
      b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: stub, loader: 'js' }));
    } }],
  });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}#${Math.random()}`);
}

const BASE = `const log = globalThis.__log = []; const known = new Set('ui_click victory teleport synergy jump cape_lash chain pyro arctic absorb chrono blackhole charge_beam blast scan melee dodge land pickup cape_parry hit hurt step'.split(' '));
const songs = new Set(['title', 'explore', 'corvus', 'vex', 'none']);
export const audioManager = { unlock(){}, applySettings(){}, suspend(){}, resume(){}, setIntensity(){},
  setMusic(id){ if (!songs.has(id)) throw new Error('unknown music ' + id); log.push(id); },
  playSfx(id){ if (!known.has(id)) throw new Error('unknown sound ' + id); log.push(id); } };`;

// Every sound and song name the game asks for, read from the source
const used = ['../src/engine3d/Game3D.ts', '../src/App.tsx'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
const names = (fn) => [...new Set([...used.matchAll(new RegExp(`audioManager\\.${fn}\\(([^)]*)\\)`, 'g'))].flatMap((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1])))];

test('every sound the game plays exists in, or maps onto, the original audio', async () => {
  const { sound } = await loadWith(BASE);
  const sfx = names('playSfx');
  const music = names('setMusic');
  assert.ok(sfx.length > 25 && music.length >= 5, 'found the call sites');
  sfx.forEach((id) => sound.playSfx(id));
  music.forEach((id) => sound.setMusic(id));
  sound.stinger('phase');
  sound.setRain(0.5);
});

test('the newer audio receives the newer names untouched', async () => {
  const { sound } = await loadWith(`const log = globalThis.__log = []; export const audioManager = { playSfx: (id) => log.push(id), setMusic: (id) => log.push(id), stinger: (k) => log.push('s:' + k), setRain: (n) => log.push(n) };`);
  sound.playSfx('melee_heavy');
  sound.setMusic('veil');
  sound.stinger('phase');
  sound.setRain(1);
  assert.deepEqual(globalThis.__log, ['melee_heavy', 'veil', 's:phase', 1]);
});
