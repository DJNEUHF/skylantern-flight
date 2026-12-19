# SKYLANTERN — Alpine Courier

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/DJNEUHF/skylantern-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/DJNEUHF/skylantern-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A golden-hour bush-pilot run over a glacial alpine valley. Snow peaks,
terraced vineyards, a winding turquoise river and a lakeside airstrip —
and you, in a little white-and-orange courier plane, threading glowing
amber gates before the light goes.

Everything is hand-drawn in code on a 1280×720 canvas: the layered
ridges, patchwork fields, village windows, river glints, clouds and
their shadows, the rim-lit aircraft, and the cyan glass HUD. Sound is
synthesised live with WebAudio. No external assets, no network, no
fonts beyond your system.

## How to fly

Open `game/index.html` in a browser, pick a course, and press Enter
(or click) to fly. Thread every glowing ring in order, then bring her
home to the lakeside strip: slow, gentle and roughly straight earns
the soft-landing bonus.

| Key | Action |
| --- | --- |
| W / S | Pitch nose down / up |
| A / D | Bank and turn |
| Shift / Ctrl (or R / F) | Throttle up / down |
| Space | Boost (burns fuel fast) |
| Mouse | Hold and steer toward the pointer |
| 1 · 2 · 3 | Choose course |
| P | Pause |
| M | Mute |
| Enter | Fly / fly again |

Score comes from the gates — dead-centre passes pay double, and clean
streaks build a combo multiplier up to ×3 — plus landing and beating
par time. Scraping the valley costs hull and points; running the tank
dry leaves you gliding. Watch the stall warning.

## Courses

1. **Valley Post** — letters for the lakeside village. Ten wide gates,
   gentle air, a full tank. Learn the valley here.
2. **Ridge Runner** — medicine over the pass before dark. Twelve
   tighter gates, real gusts, less fuel.
3. **Lantern Dash** — festival lanterns at last light. Fourteen narrow
   gates, strong wind, no second chances.

## Screenshot scenes

The game renders four fixed scenes for capture, no input needed:

- `game/index.html?shot=title` — the plane on the apron at sunset
- `game/index.html?shot=chase` — banked over the river, gate ahead
- `game/index.html?shot=ring` — closing on a big amber gate
- `game/index.html?shot=runway` — low on final, edge lights glowing

Terrain is seeded, so every load — and every screenshot — is the same
valley.

## Layout

- `game/` — the browser game (`index.html`, `style.css`, `js/`)
  - `js/config.js` — palette, flight constants, courses
  - `js/utils.js` — maths, seeded noise, canvas helpers
  - `js/terrain.js` — valley, river, village, rings, runway
  - `js/aircraft.js` — the bush plane, drawn in code
  - `js/hud.js` — instruments and screens
  - `js/audio.js` — synthesised engine, wind and chimes
  - `js/game.js` — state, input, physics, main loop
- `main.ts` — copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json`

MIT licensed; see `LICENSE`.
