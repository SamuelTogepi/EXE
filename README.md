# EXE: Veilbreaker (v0.0.4, The New Year's Update 2027)

A 3D open-world superhero action-adventure built with React, TypeScript, Vite and Three.js.

## Before you push this

- **Restore your music.** `src/engine/` was never uploaded to GitHub, so `AudioManager.ts` here is a stand-in.
  Copy your original `AudioManager.ts` (and `SaveManager.ts`, to keep old saves) over the files in `src/engine/`.
  Leave `Sound.ts` alone: it maps newer sound names onto whatever your original has, so nothing breaks.
- **Character rights.** EXE and Lan Hikari are Capcom's characters. The project owner has permission to use them. Keep that
  permission in writing, check that it covers a free public download, and add any credit line Capcom asks for.

## New in v0.0.4: Season 1, New Year, First Steps

- **Nine missions** that follow the epilogue, with Mega Man Model ZX as the antagonist. He acts alone.
- **Skip to Season 1** on the title screen. It uses its own save, so your main story is never changed.
- **Two Model ZX fights** (Missions 5 and 9). All 30 powers appear in battle or in the story; see Codex, Model ZX.
- **New Year in Halcyon:** arch, lanterns, fireworks, a countdown and 12 medallions. None of it depends on the date.
- **Settings:** changeable keys, save export/import, dialogue text size, camera inversion, five volume sliders, graphics options.
- **Two editions** from the same code and save format.

## Build both editions

```bash
npm install
npm run build:ipad    # dist-ipad/  touch controls by default
npm run build:mac     # dist-mac/   keyboard and mouse by default
npm run build         # dist/       picks by device; ?edition=ipad or ?edition=mac overrides
```

**iPad:** put `dist-ipad/` on any https host, open it in Safari, Share, Add to Home Screen.
**MacBook Neo:** put `dist-mac/` on any https host and open it in a desktop browser. It is a web app, not a native macOS app.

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

Needs **iOS / iPadOS 16.4 or newer**. iOS 11 and 12 cannot run the modern build: the 3D engine needs WebGL2, and the
interface needs a recent Safari/WebKit.

### Legacy IPA for iPad 6 / iPad mini 4 (experimental)

On a Mac with Xcode and CocoaPods installed:

```bash
LEGACY_IOS_TARGET=12.0 scripts/build-legacy-ipa.sh
LEGACY_IOS_TARGET=11.0 scripts/build-legacy-ipa.sh
```

The script also has a GitHub Actions version: **Build legacy unsigned iOS IPA**. The 12.0 build can use a hosted
macOS runner; the 11.0 build needs a self-hosted Mac with Xcode 14.x because newer Xcode versions no longer accept an
iOS 11 deployment target.

If several Xcode versions are installed in `/Applications`, the script automatically selects the newest compatible
one. You can also choose one explicitly:

```bash
XCODE_PATH=/Applications/Xcode_16.4.app LEGACY_IOS_TARGET=12.0 scripts/build-legacy-ipa.sh
XCODE_PATH=/Applications/Xcode_14.3.1.app LEGACY_IOS_TARGET=11.0 scripts/build-legacy-ipa.sh
```

Recent Xcode releases only accept much newer deployment targets, so an iOS 12 build requires Xcode 16 or older and an
iOS 11 build requires Xcode 14.x.

This lowers the **native shell's** minimum version and builds the web code for Safari 11/12, but it does not add a
WebGL1 engine. The current game needs WebGL2, which is available by default from iPadOS 15. So use an updated
iPad (6th generation) on iPadOS 15/16 or an updated iPad mini 4 on iPadOS 15 for the playable build. A device still on
iOS 11/12 can install the shell, but it will show the unsupported-WebGL2 message until a legacy rendering fallback is
implemented.

## Controls

WASD / left stick move, drag to look, Space jump and glide, J strike, K blast (hold for beam), L dodge,
Shift cape, E scan, F interact, T or tap Lan's card to make him wait or follow, 1-4 powers, Q wheel, M map.
