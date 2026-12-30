# EXE: Veilbreaker (v0.0.2)

A 3D open-world superhero action-adventure built with React, TypeScript, Vite and Three.js.

## Before you push this

- **Restore your music.** `src/engine/` was never uploaded to GitHub, so `AudioManager.ts` here is a stand-in.
  Copy your original `AudioManager.ts` (and `SaveManager.ts`, to keep old saves) over the files in `src/engine/`.
  Leave `Sound.ts` alone: it maps newer sound names onto whatever your original has, so nothing breaks.
- **Character rights.** EXE and Lan Hikari are Capcom's characters. The project owner has permission to use them. Keep that
  permission in writing, check that it covers a free public download, and add any credit line Capcom asks for.

## New in v0.0.2

- **City:** streets drawn per pixel (sharp up close, wet in the rain), shops and flats you can see into, awnings, neon signs,
  balconies, street furniture, lamplight, a rebuilt Harborlight Market, Relay and Spire arena, and blocks out to the horizon.
- **Weather:** showers roll in and out. Volt reaches eight enemies instead of five in the rain; fire burns half as long.
- **Elite Riftborn** (from chapter 3): Commander, Volatile and Swift.
- **Noodle Run:** timed rooftop deliveries from Marisol's stand in Harborlight Market (after chapter 1).
- **Also:** twelve named citizens to rescue, bosses that talk mid-fight, combo ranks, fast-travel buttons, a loading screen.

## Run and test

```bash
npm install
npm run dev                        # play locally
npm run build                      # output in dist/

node --test tests/nav.test.mjs tests/sound.test.mjs   # navigation, aiming, audio swap

# Browser tests need Playwright installed somewhere, e.g.:
#   npm install --prefix /tmp/pw playwright && npx --prefix /tmp/pw playwright install chromium
PW_ROOT=/tmp/pw node tests/smoke.mjs      # world audit, combat, elites, weather, deliveries, boss arenas
PW_ROOT=/tmp/pw node tests/campaign.mjs   # plays all 11 chapters from New Game
```

The browser tests drive the engine directly with invulnerability on. They check that nothing breaks and the story
can be finished, not difficulty, frame rate or how it feels in your hands.

## Play it on your iPad

**Home Screen (works today):** upload `dist/` to any https host, open it in Safari, Share, Add to Home Screen.

**Sideloaded IPA (not yet tried):** push to GitHub, open Actions, run "Build unsigned iOS IPA", download the
artifact and sign it with your sideloading tool.

Needs **iOS / iPadOS 16.4 or newer**. iOS 11 and 12 cannot run it: the 3D engine needs WebGL2, and the interface needs a recent Safari.

## Controls

WASD / left stick move, drag to look, Space jump and glide, J strike, K blast (hold for beam), L dodge,
Shift cape, E scan, F interact, T or tap Lan's card to make him wait or follow, 1-4 powers, Q wheel, M map.
