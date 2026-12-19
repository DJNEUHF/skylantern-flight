/* SKYLANTERN - config.js
 * One clear job: every tunable number, colour and course definition
 * lives here so the rest of the game reads like a story, not a spreadsheet.
 * Classic script; everything hangs off the single global namespace SL.
 */
(function (global) {
  'use strict';

  var SL = global.SL = global.SL || {};

  SL.W = 1280;            // canvas width  (fixed stage)
  SL.H = 720;             // canvas height (fixed stage)
  SL.HORIZON = 408;       // y of the horizon line in chase view
  SL.SEED = 20261219;     // deterministic world seed: stable screenshots

  /* Golden-hour palette, straight from the design spec. */
  SL.PALETTE = {
    skyTop: '#24366b',
    skyMid: '#8a5aa0',
    skyLow: '#f6a05e',
    skyGlow: '#ffd27f',
    peakLit: '#f7eefb',
    peakShadow: '#7a80b0',
    ridgeFar: '#7d71ad',
    ridgeMid: '#5d5a8f',
    ridgeNear: '#454b7d',
    forestDark: '#2f6638',
    forest: '#478544',
    meadow: '#8fbc55',
    ochre: '#dbb95e',
    vineyard: '#a8904e',
    river: '#4fd3d8',
    riverDeep: '#35b6c9',
    glint: '#fff4c2',
    planeBody: '#e8ecf2',
    planeShade: '#b9c2d4',
    planeStripe: '#f2622e',
    rimLight: '#ffd9a0',
    hud: '#5ff0ff',
    hudDim: 'rgba(95, 240, 255, 0.55)',
    hudBack: 'rgba(6, 18, 34, 0.46)',
    ring: '#ffb347',
    ringHot: '#ffe3ae',
    danger: '#ff5a4e',
    ink: '#10182e'
  };

  /* Flight model constants. Units are deliberately arcade:
     metres for altitude, knots for the gauge, seconds for time. */
  SL.FLIGHT = {
    minSpeed: 42,          // knots, below this the wing complains
    cruiseSpeed: 96,
    maxSpeed: 168,
    boostSpeed: 196,
    stallSpeed: 38,
    climbRate: 26,         // metres per second at full pitch up
    sinkRate: 30,
    turnRate: 0.62,        // radians of heading per second at full bank
    maxRoll: 0.92,         // radians, about 53 degrees
    maxPitch: 0.55,
    ceiling: 2400,         // metres above the valley floor
    groundClearance: 14,   // metres; below this outside the strip = crash
    fuelBurn: 0.55,        // percent per second at full throttle
    boostBurn: 2.4,
    hullGrace: 2.2         // seconds of invulnerability after a scrape
  };

  /* Scoring: rings are the job, style is the bonus. */
  SL.SCORE = {
    ringBase: 500,
    ringCentreBonus: 500,  // scaled by how close to dead centre you were
    comboStep: 0.25,       // multiplier gained per consecutive clean ring
    comboMax: 3,
    landingBase: 1500,
    landingSoft: 1000,     // extra for a gentle touchdown
    timeBonusPerSecond: 12,
    scrapePenalty: 350
  };

  /* The three courier courses. Ring offsets are lateral/vertical metres
     relative to the valley centre line; the game turns them into gates
     strung down the valley, always ending at the lakeside strip.
     difficulty scales ring radius, wind and how rude the terrain gets. */
  SL.COURSES = [
    {
      id: 1,
      name: 'VALLEY POST',
      tagline: 'Letters for the lakeside village. Gentle air, wide gates.',
      parTime: 150,
      ringRadius: 46,
      wind: 0.12,
      fuel: 100,
      rings: [
        { x: 0,    y: 420 }, { x: -140, y: 460 }, { x: 120,  y: 520 },
        { x: 260,  y: 470 }, { x: 60,   y: 430 }, { x: -220, y: 500 },
        { x: -60,  y: 560 }, { x: 180,  y: 500 }, { x: 40,   y: 440 },
        { x: 0,    y: 360 }
      ]
    },
    {
      id: 2,
      name: 'RIDGE RUNNER',
      tagline: 'Medicine over the pass before the light goes. Mind the gusts.',
      parTime: 135,
      ringRadius: 38,
      wind: 0.34,
      fuel: 92,
      rings: [
        { x: 80,   y: 520 }, { x: -260, y: 640 }, { x: -420, y: 780 },
        { x: -180, y: 860 }, { x: 160,  y: 820 }, { x: 420,  y: 700 },
        { x: 300,  y: 560 }, { x: -40,  y: 620 }, { x: -340, y: 540 },
        { x: -120, y: 470 }, { x: 140,  y: 430 }, { x: 0,    y: 350 }
      ]
    },
    {
      id: 3,
      name: 'LANTERN DASH',
      tagline: 'Festival lanterns, last light, no second chances.',
      parTime: 115,
      ringRadius: 31,
      wind: 0.55,
      fuel: 84,
      rings: [
        { x: -120, y: 430 }, { x: 300,  y: 380 }, { x: 520,  y: 560 },
        { x: 240,  y: 760 }, { x: -260, y: 880 }, { x: -560, y: 720 },
        { x: -380, y: 500 }, { x: 40,   y: 420 }, { x: 430,  y: 620 },
        { x: 520,  y: 900 }, { x: 120,  y: 980 }, { x: -300, y: 760 },
        { x: -80,  y: 520 }, { x: 0,    y: 340 }
      ]
    }
  ];

  /* Where the strip sits at the end of every course, in world metres.
     The valley runs along +Z; the aircraft starts at z = 0. */
  SL.WORLD = {
    ringSpacing: 1150,     // metres between consecutive gates
    firstRingZ: 1500,
    runwayLength: 1080,
    runwayWidth: 68,       // wide arcade strip: reads clearly on final
    runwayAltitude: 96,    // lakeside strip elevation
    valleyHalfWidth: 1500, // beyond this the walls get serious
    lakeZ: 0               // filled in per course: just past the strip
  };

  /* Screenshot scenes: ?shot=title|chase|ring|runway renders one fixed,
     beautiful frame immediately. Times are frozen (with a slow pulse)
     so captures are stable and comparable. */
  SL.SHOTS = {
    title:  { scene: 'title',  time: 12.0 },
    chase:  { scene: 'flight', time: 8.0,  roll: -0.32, pitch: 0.04,
              altitude: 620, speed: 104, ringDistance: 820 },
    ring:   { scene: 'flight', time: 21.0, roll: 0.10,  pitch: -0.02,
              altitude: 560, speed: 98,  ringDistance: 430, ringOffsetX: 130 },
    runway: { scene: 'flight', time: 33.0, roll: 0.0,   pitch: -0.05,
              altitude: 195, speed: 74,  approach: true, approachDistance: 400 }
  };

  SL.KEYS_HELP = [
    ['W / S', 'pitch nose down / up'],
    ['A / D', 'bank and turn'],
    ['Shift / Ctrl', 'throttle up / down  (or R / F)'],
    ['Space', 'boost'],
    ['Mouse', 'hold and steer toward the pointer'],
    ['1  2  3', 'choose course'],
    ['P', 'pause        M  mute        Enter  fly / restart']
  ];
})(window);
