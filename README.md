# EXE: Veilbreaker *(working subtitle)*

A 3D open-world superhero action-adventure starring EXE, built for the 10.5-inch iPad Pro as an installable web app.

- Deadline: May 14, 2027
- Built with React, Vite, Tailwind, TypeScript and Three.js. All models, textures, music and sound effects are generated in code.
- More: [design](docs/GAME-DESIGN.md), [story](docs/STORY-BIBLE.md), [test report](docs/QA-REPORT.md)

## Run it
```bash
npm install
npm run dev      # play locally
npm run build    # output in dist/
```

## Put it on the iPad
1. Upload the contents of `dist/` to any web host that uses **https**.
2. Open the address in Safari, tap Share, then **Add to Home Screen**.
3. Launch it from the Home Screen in landscape. After one online start it should also open offline.

This is a web app, not an App Store app.

## Controls
| Action | Keyboard | iPad | Controller |
|---|---|---|---|
| Move / look | WASD / drag mouse | Left stick / drag | Sticks |
| Jump, glide, wall-run | Space (hold) | JUMP (hold) | A / ✕ |
| Strike, or slam in mid-air | J | STRIKE | X / □ |
| Blast, hold for beam | K | BLAST | RB / R1 |
| Dodge | L | DODGE | B / ○ |
| Cape guard, or descend in flight | Shift | CAPE | LB / L1 |
| Cape lash | C, or strike while guarding | LASH | Right stick click |
| Scan | E | SCAN | LT / L2 |
| Talk, rescue, enter | F | Yellow button | Y / △ |
| Quick powers | 1–4 | Four slots | D-pad |
| All powers | Q | POWERS | RT / R2 |
| Map and pause | M / Esc | Pause | Menu |

## Code map
```
src/App.tsx                  sessions, HUD, input, dialogue
src/engine3d/Game3D.ts       movement, combat, powers, enemies, bosses, missions
src/engine3d/ExeModel.ts     EXE's model, faces and animation
src/engine3d/CapeCloth.ts    cape cloth simulation
src/engine3d/Characters.ts   allies, enemies, bosses
src/engine3d/ToonKit.ts      cel shading and ink outlines
src/engine3d/WorldBuilder.ts city layout and collision
src/engine3d/CityVisuals.ts  building shader, billboards, traffic, pedestrians
src/engine3d/Landmarks.ts    Plaza, Skyway, Relay, Spire
src/engine3d/Veil.ts         the Seam dimension
src/engine3d/Hazards.ts      boss area attacks
src/engine3d/TitleScene.ts   live title screen and portraits
src/engine/AudioManager.ts   music and sound effects
src/data/                    powers, story, chapters, upgrades
tests/                       bot.js plays the game; e2e.mjs checks everything
```
