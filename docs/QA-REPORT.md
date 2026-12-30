# v0.0.4 test status

| Status | What |
|---|---|
| Automated, passed | Main story, 11 chapters (`tests/campaign.mjs`) |
| Automated, passed | Season 1 through the real skip menu, 9 missions, recovery after defeats, all 18 boss moves, both save slots, v3 save migration (`tests/season1.mjs`) |
| Automated, passed | Navigation and sound (`npm test`) |
| Looked at in a desktop browser | Title and skip menu, New Year arch and fireworks, Model ZX front and back, skeletal arm |
| Not tested | Any physical iPad or MacBook Neo, frame rate, battery, controllers, real touch, how the audio sounds, difficulty with a human player |

The story tests move the player between objectives and apply damage directly. They show the story can be finished, not that it is balanced.

## Requested but not done
- WebGL 1 and Canvas 2D fallbacks. The game needs WebGL 2, so iPads limited to iPadOS 15 (such as iPad mini 4) are not supported.
- New animations, cape simulation and models for EXE, Lan and the existing cast. Model ZX is the only new model.
- Hover-Cycle and 16 castable powers: this repository was v0.0.2, with 13 castable powers and no Hover-Cycle.
- Real-time reflections, anti-aliasing and lighting options, new interiors, multiple slots per story.
- Model ZX in the Veil Simulator.

---

# Earlier report (v0.0.2)

# Test Report

## Not tested
- **A real iPad.** Everything below ran in a desktop browser at the iPad Pro 10.5" screen size, with software graphics. Frame rate, heat, thumb comfort, Safari audio and Home Screen install are unknown.
- **Human play.** The automated player proves the story can be finished. It cannot tell you whether it is fun or fair.
- **A physical controller.** The mapping is written, not tried.
- **How the music sounds.** Levels were measured and every track plays. Nobody has listened to it.

## How the story is tested
`tests/bot.js` plays the game through the same inputs a person uses: stick, camera and buttons, with a reaction delay. It reads positions from the game instead of looking at the screen. It does not teleport, add damage or skip objectives.

| Check | Result |
|---|---|
| Full suite, `tests/e2e.mjs` | 26 of 26 passed |
| Complete playthroughs from a new save | 4 of 4, before the last boss tuning, plus one inside the final suite |
| Player who never dodges or guards, Standard difficulty | Finished, with 9 deaths across the chapters |
| Opens and starts a new game with the network off, after one visit | Passed in Chromium |
| Type check and production build | Clean |

The bot finishes the main story in about 8 minutes of game time because it never explores, reads or gets lost. Expect a person to take considerably longer. No human time has been measured.

## Problems found by testing, now fixed
- Bosses died in seconds (Corvus in about 7, Vex in about 20). Rebuilt with more health, a stagger gauge and new attacks.
- A later change made Corvus impossible for weak players (55 straight losses). Eased, and repeated losses now reduce the damage you take.
- Hitting a Sigil Pillar while guarding did nothing.
- "Save & return to title" did not save.
- Music stayed off after leaving the app and coming back.
- Sky colours were written without colour conversion, which made the whole game dark and red.
- The cape's outward force had the wrong sign, so it hung as a narrow strip.

## Correction to the previous report
The earlier report said an automated run "played the whole campaign". That run used debug commands to teleport between objectives and to defeat enemies and bosses. It did not show the game could be completed. The current test does.

## Running the tests
Install Playwright with Chromium somewhere (default `/tmp/pw`, or set `PW`), serve `dist/` on port 4173 (or set `PORT`), then run `node tests/e2e.mjs`.
