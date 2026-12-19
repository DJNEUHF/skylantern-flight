/* SKYLANTERN - terrain.js
 * One clear job: the valley itself. Builds the deterministic world
 * (rings, strip, river, village) and paints it in five depth bands:
 * sky + sun, snow peaks, far ridges, near ridges, valley floor.
 * Everything is projected from world metres through one camera model,
 * so the chase view, ring view and runway view are the same place.
 */
(function (global) {
  'use strict';

  var SL = global.SL;
  var U = SL.U;
  var P = SL.PALETTE;
  var T = SL.Terrain = {};

  var FOCAL = 920;              // projection focal length in pixels

  /* ---- world shape ------------------------------------------------ */

  /* The river meanders down the valley; one sine family, seeded phase,
     so it is the same river on every load and in every screenshot. */
  T.riverX = function (z) {
    return 240 * Math.sin(z * 0.00042 + 1.7)
         + 130 * Math.sin(z * 0.00113 + 0.4)
         + 60 * U.fbm1(z * 0.0006, 77, 3);
  };

  /* Terrain height in metres. Flat patchwork floor in the middle,
     forested walls rising to snow on both sides, gentle noise so
     no two shoulders match. The strip area is flattened by buildWorld. */
  T.heightAt = function (x, z) {
    var ax = Math.abs(x);
    var floor = 78 + 26 * U.fbm1(z * 0.00035 + x * 0.0002, 31, 3);
    var wall = Math.pow(U.smoothstep(620, 2600, ax), 1.6) * 1500;
    var shoulder = U.smoothstep(420, 1100, ax) * 180
      * (0.6 + 0.4 * U.fbm1(z * 0.0009, x > 0 ? 91 : 57, 3));
    var riverDip = -14 * Math.exp(-Math.pow((x - T.riverX(z)) / 130, 2));
    return floor + wall + shoulder + riverDip;
  };

  /* Build one course: gates down the valley, strip and lake at the end. */
  T.buildWorld = function (course) {
    var rings = course.rings.map(function (r, i) {
      return {
        index: i,
        x: r.x,
        y: r.y,
        z: SL.WORLD.firstRingZ + i * SL.WORLD.ringSpacing,
        radius: course.ringRadius,
        passed: false,
        missed: false
      };
    });
    var lastZ = rings[rings.length - 1].z;
    var runwayZ = lastZ + 1700;
    return {
      course: course,
      rings: rings,
      runway: {
        x: 0,
        z: runwayZ,
        length: SL.WORLD.runwayLength,
        width: SL.WORLD.runwayWidth,
        altitude: SL.WORLD.runwayAltitude
      },
      lakeZ: runwayZ + SL.WORLD.runwayLength + 420,
      endZ: runwayZ + SL.WORLD.runwayLength + 2600
    };
  };

  /* Flattened height near the strip so landing maths is honest. */
  T.groundHeight = function (world, x, z) {
    var rw = world.runway;
    var nearStrip = Math.abs(x - rw.x) < 260
      && z > rw.z - 700 && z < rw.z + rw.length + 500;
    if (nearStrip) {
      var blend = U.smoothstep(260, 90, Math.abs(x - rw.x));
      return U.lerp(T.heightAt(x, z), rw.altitude - 4, blend);
    }
    return T.heightAt(x, z);
  };

  /* ---- camera ----------------------------------------------------- */

  /* Project a world point. Returns null behind the camera.
     Heading rotates the world; pitch slides the horizon; roll is
     applied by the caller as a whole-scene rotation. */
  T.project = function (cam, wx, wy, wz) {
    var dx = wx - cam.x;
    var dz = wz - cam.z;
    var sin = Math.sin(-cam.heading);
    var cos = Math.cos(-cam.heading);
    var rx = dx * cos - dz * sin;
    var rz = dx * sin + dz * cos;
    if (rz < 24) return null;
    var scale = FOCAL / rz;
    return {
      x: SL.W / 2 + rx * scale,
      y: SL.HORIZON + cam.pitch * 620 + (cam.y - wy) * scale,
      scale: scale,
      depth: rz
    };
  };

  function projectQuad(ctx, cam, corners, fill) {
    var pts = [];
    for (var i = 0; i < corners.length; i++) {
      var p = T.project(cam, corners[i][0], corners[i][1], corners[i][2]);
      if (!p) return false;
      pts.push([p.x, p.y]);
    }
    U.poly(ctx, pts, fill);
    return true;
  }

  /* ---- sky, sun, ridges (depth bands 1-3) ------------------------- */

  T.drawSky = function (ctx, cam, time) {
    var horizon = SL.HORIZON + cam.pitch * 620;
    var grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizon + 90, 1));
    grad.addColorStop(0, P.skyTop);
    grad.addColorStop(0.42, P.skyMid);
    grad.addColorStop(0.74, P.skyLow);
    grad.addColorStop(1, P.skyGlow);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, SL.W, SL.H);

    /* Early stars up top where the blue is still deep. */
    var rng = U.makeRng(SL.SEED + 5);
    ctx.fillStyle = 'rgba(255,244,214,0.75)';
    for (var i = 0; i < 90; i++) {
      var sx = rng() * SL.W;
      var sy = rng() * 190;
      var tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i * 1.7));
      ctx.globalAlpha = tw * (1 - sy / 210);
      ctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1.4, i % 7 === 0 ? 2 : 1.4);
    }
    ctx.globalAlpha = 1;

    T.drawSun(ctx, cam, time);
  };

  /* Sun low centre-right, blooming through the haze: layered radial
     gradients, a lighter-composite core and a horizontal glare streak. */
  T.drawSun = function (ctx, cam, time) {
    var horizon = SL.HORIZON + cam.pitch * 620;
    var sunX = SL.W * 0.63 - cam.heading * 420;
    var sunY = horizon - 118 + Math.sin(time * 0.05) * 2;

    var bloom = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 250);
    bloom.addColorStop(0, 'rgba(255,236,190,0.55)');
    bloom.addColorStop(0.25, 'rgba(255,210,127,0.34)');
    bloom.addColorStop(0.6, 'rgba(242,145,90,0.14)');
    bloom.addColorStop(1, 'rgba(242,145,90,0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(sunX - 260, sunY - 260, 520, 520);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var core = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 46);
    core.addColorStop(0, 'rgba(255,252,238,0.85)');
    core.addColorStop(0.5, 'rgba(255,226,160,0.5)');
    core.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
    ctx.fill();

    /* Glare streak, stretched thin across the valley. */
    var streak = ctx.createLinearGradient(sunX - 300, sunY, sunX + 300, sunY);
    streak.addColorStop(0, 'rgba(255,210,127,0)');
    streak.addColorStop(0.5, 'rgba(255,236,190,0.26)');
    streak.addColorStop(1, 'rgba(255,210,127,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(sunX - 300, sunY - 2, 600, 4);
    ctx.restore();

    return { x: sunX, y: sunY };
  };

  /* One jagged ridge silhouette. `parallax` slides it against heading
     and lateral position; snow caps are painted on the tall teeth. */
  T.drawRidge = function (ctx, cam, opts) {
    var horizon = SL.HORIZON + cam.pitch * 620;
    var baseY = horizon + opts.baseLift;
    var shift = -cam.heading * opts.parallax - cam.x * opts.parallax * 0.0016;
    var step = 46;
    var pts = [];
    var x;
    for (x = -step; x <= SL.W + step; x += step) {
      var n = U.fbm1((x - shift) * opts.frequency, opts.seed, 4);
      var peak = Math.pow(Math.abs(n), 1.35) * opts.height;
      pts.push([x, baseY - 26 - peak]);
    }
    ctx.beginPath();
    ctx.moveTo(-step, SL.H);
    pts.forEach(function (p) { ctx.lineTo(p[0], p[1]); });
    ctx.lineTo(SL.W + step, SL.H);
    ctx.closePath();
    ctx.fillStyle = opts.fill;
    ctx.fill();

    if (!opts.snow) return;
    /* Lit faces on the sun side, shadow faces away from it, then snow. */
    for (var i = 1; i < pts.length - 1; i++) {
      var p = pts[i];
      var tall = baseY - p[1];
      if (tall < opts.height * 0.52) continue;
      var cap = Math.min(64, tall * 0.34);
      var halfW = step * (0.55 + cap / 90);
      U.poly(ctx, [[p[0], p[1]], [p[0] + halfW, p[1] + cap], [p[0], p[1] + cap * 0.82]],
        U.haze(P.peakLit, opts.haze));
      U.poly(ctx, [[p[0], p[1]], [p[0] - halfW, p[1] + cap], [p[0], p[1] + cap * 0.82]],
        U.haze(P.peakShadow, opts.haze));
    }
  };

  T.drawMountains = function (ctx, cam) {
    /* Bands 2-4: snow peaks, far ridge, near forested ridge. */
    T.drawRidge(ctx, cam, { seed: 11, frequency: 0.0016, height: 330,
      baseLift: 6, parallax: 130, fill: U.haze(P.ridgeFar, 0.6),
      snow: true, haze: 0.4 });
    T.drawRidge(ctx, cam, { seed: 23, frequency: 0.0023, height: 238,
      baseLift: 34, parallax: 260, fill: U.haze(P.ridgeMid, 0.38),
      snow: true, haze: 0.2 });
    T.drawRidge(ctx, cam, { seed: 41, frequency: 0.0034, height: 150,
      baseLift: 74, parallax: 470, fill: U.haze(P.ridgeNear, 0.14),
      snow: false, haze: 0 });
  };

  /* ---- valley floor (depth band 5) -------------------------------- */

  var FIELD_COLOURS = [P.meadow, P.forest, P.ochre, P.vineyard,
    '#a8c95e', '#6da34c', '#e0c06a', '#84b356', '#c98a52', '#9cc46a'];

  function groundColour(x, z, height) {
    var depth = 0; // filled by caller through haze mix below
    var ax = Math.abs(x);
    var base;
    if (height > 1150) base = '#f2ecfa';                    // snowfields
    else if (height > 780) base = '#9398bc';                // bare rock
    else if (height > 430) base = '#3d7a42';                // high forest
    else if (ax < 980) {
      /* Patchwork fields: stable per 260m parcel, terraced stripes
         on the vineyard parcels so the valley reads cultivated. */
      var parcel = U.hash2(Math.floor(x / 260), Math.floor(z / 340));
      base = FIELD_COLOURS[Math.floor(parcel * FIELD_COLOURS.length)];
      if (parcel > 0.82 && Math.floor(z / 34) % 2 === 0) base = '#8f7a3e';
    } else {
      base = U.hash2(Math.floor(x / 300), Math.floor(z / 300)) > 0.5
        ? P.forest : '#3d7a42';
    }
    return { base: base, depth: depth };
  }

  /* The floor is a projected mesh: rows crowd near the camera and
     stretch to the horizon, columns follow the valley walls up. */
  T.drawGround = function (ctx, cam, world, time) {
    var rows = [];
    var dz = 46;
    while (dz < 7600) {
      rows.push(dz);
      dz *= 1.16;
    }
    rows.push(8600);
    var cols = [];
    for (var cx = -3000; cx <= 3000; cx += 250) cols.push(cx);

    /* Far to near so nearer parcels paint over the haze. */
    for (var r = rows.length - 2; r >= 0; r--) {
      var zNear = cam.z + rows[r];
      var zFar = cam.z + rows[r + 1];
      var hazeAmt = U.clamp(rows[r] / 7600, 0, 1);
      for (var c = 0; c < cols.length - 1; c++) {
        var x0 = cols[c];
        var x1 = cols[c + 1];
        var h00 = T.groundHeight(world, x0, zNear);
        var h10 = T.groundHeight(world, x1, zNear);
        var h11 = T.groundHeight(world, x1, zFar);
        var h01 = T.groundHeight(world, x0, zFar);
        var midH = (h00 + h10 + h11 + h01) / 4;
        var col = groundColour((x0 + x1) / 2, (zNear + zFar) / 2, midH);
        /* Sun-side slope shading: east faces catch the last light,
           shaded faces stay a readable blue-green, never black. */
        var slope = U.clamp((h00 - h10) / 220, -0.5, 0.5);
        var fill = U.haze(U.mix(col.base, slope > 0 ? '#ffe0ae' : '#46507e',
          Math.abs(slope) * (slope > 0 ? 0.45 : 0.3)), hazeAmt * 0.5);
        projectQuad(ctx, cam, [
          [x0, h00, zNear], [x1, h10, zNear],
          [x1, h11, zFar], [x0, h01, zFar]
        ], fill);
      }
      T.drawRiverSlice(ctx, cam, zNear, zFar, hazeAmt, time);
      T.drawLakeSlice(ctx, cam, world, zNear, zFar, hazeAmt, time);
    }
    T.drawVillage(ctx, cam, world, time);
    T.drawTrees(ctx, cam, world);
  };

  /* Turquoise ribbon following riverX, with sun glints that shimmer
     as the camera moves: the chase screenshot's signature reflection. */
  T.drawRiverSlice = function (ctx, cam, zNear, zFar, hazeAmt, time) {
    var half = 80;
    var xNear = T.riverX(zNear);
    var xFar = T.riverX(zFar);
    var yNear = T.heightAt(xNear, zNear) + 6;
    var yFar = T.heightAt(xFar, zFar) + 6;
    /* Pale sandy banks first, then the bright turquoise ribbon and a
       lighter centre thread, so the river winds visibly through the
       patchwork even at chase-shot range. */
    projectQuad(ctx, cam, [
      [xNear - half - 22, yNear - 1, zNear], [xNear + half + 22, yNear - 1, zNear],
      [xFar + half + 22, yFar - 1, zFar], [xFar - half - 22, yFar - 1, zFar]
    ], U.haze('#e6d29a', hazeAmt * 0.4));
    var fill = U.mix(P.riverDeep, P.river, 0.78 + 0.18 * Math.sin(zNear * 0.002));
    projectQuad(ctx, cam, [
      [xNear - half, yNear, zNear], [xNear + half, yNear, zNear],
      [xFar + half, yFar, zFar], [xFar - half, yFar, zFar]
    ], U.haze(fill, hazeAmt * 0.3));
    projectQuad(ctx, cam, [
      [xNear - 28, yNear + 1, zNear], [xNear + 28, yNear + 1, zNear],
      [xFar + 28, yFar + 1, zFar], [xFar - 28, yFar + 1, zFar]
    ], U.haze('#8fe8ec', hazeAmt * 0.3));

    /* Glint dashes where the sun path crosses the water. */
    var glintSeed = U.hash2(Math.floor(zNear / 90), 7);
    if (glintSeed > 0.42) {
      var gx = xNear + (glintSeed - 0.7) * 70;
      var p = T.project(cam, gx, yNear + 1, zNear + 30);
      if (p) {
        var w = Math.max(3, 46 * p.scale * (0.6 + 0.4 * Math.sin(time * 2.4 + zNear)));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = U.rgba(P.glint, 0.55 * (1 - hazeAmt * 0.7));
        ctx.fillRect(p.x - w / 2, p.y, w, Math.max(1.2, 3.4 * p.scale));
        ctx.restore();
      }
    }
  };

  /* The lake beyond the strip: wide, calm, holding the sky. */
  T.drawLakeSlice = function (ctx, cam, world, zNear, zFar, hazeAmt, time) {
    if (zFar < world.lakeZ) return;
    var y = SL.WORLD.runwayAltitude - 8;
    var fill = U.haze(U.mix(P.river, P.skyLow, 0.22), hazeAmt * 0.35);
    projectQuad(ctx, cam, [
      [-1500, y, Math.max(zNear, world.lakeZ)], [1500, y, Math.max(zNear, world.lakeZ)],
      [1500, y, zFar], [-1500, y, zFar]
    ], fill);
    var glint = U.hash2(Math.floor(zNear / 130), 19);
    if (glint > 0.5 && zNear > world.lakeZ) {
      var p = T.project(cam, (glint - 0.75) * 900, y + 1, zNear + 60);
      if (p) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = U.rgba(P.glint, 0.4);
        var w = Math.max(6, 130 * p.scale);
        ctx.fillRect(p.x - w / 2, p.y, w, Math.max(1.4, 4 * p.scale));
        ctx.restore();
      }
    }
  };

  /* Lakeside village: white walls, terracotta roofs, lit windows.
     Fixed seeded layout near the strip and one hamlet mid-valley. */
  T.drawVillage = function (ctx, cam, world, time) {
    var clusters = [
      { x: -430, z: world.runway.z - 260, n: 26, seed: 301 },
      { x: 520, z: world.runway.z + 180, n: 16, seed: 307 },
      { x: -560, z: 5200, n: 18, seed: 311 }
    ];
    clusters.forEach(function (cluster) {
      var rng = U.makeRng(cluster.seed);
      for (var i = 0; i < cluster.n; i++) {
        var hx = cluster.x + (rng() - 0.5) * 520;
        var hz = cluster.z + (rng() - 0.5) * 620;
        var size = 16 + rng() * 22;
        var base = T.project(cam, hx, T.groundHeight(world, hx, hz), hz);
        if (!base || base.depth > 5200) continue;
        var w = size * base.scale;
        var h = size * 0.72 * base.scale;
        if (w < 2.2) continue;
        var hazeAmt = U.clamp(base.depth / 5200, 0, 1);
        ctx.fillStyle = U.haze('#fff3e0', hazeAmt * 0.5);
        ctx.fillRect(base.x - w / 2, base.y - h, w, h);
        U.poly(ctx, [
          [base.x - w * 0.62, base.y - h],
          [base.x, base.y - h - w * 0.42],
          [base.x + w * 0.62, base.y - h]
        ], U.haze('#c95f36', hazeAmt * 0.5));
        if (w > 9) {
          /* One warm window per house; dusk is coming on. */
          var flicker = 0.75 + 0.25 * Math.sin(time * 3 + i * 2.1);
          ctx.fillStyle = 'rgba(255,205,120,' + (0.85 * flicker) + ')';
          ctx.fillRect(base.x - w * 0.14, base.y - h * 0.62, w * 0.28, h * 0.3);
        }
      }
    });
  };

  /* Pine specks on the forested slopes: cheap triangles, big payoff
     in speed sensation when they stream past below. */
  T.drawTrees = function (ctx, cam, world) {
    var startBand = Math.floor(cam.z / 220);
    for (var band = startBand + 26; band > startBand; band--) {
      var rng = U.makeRng(band * 131 + 17);
      for (var i = 0; i < 14; i++) {
        var side = rng() > 0.5 ? 1 : -1;
        var tx = side * (560 + rng() * 1500);
        var tz = band * 220 + rng() * 220;
        var th = T.groundHeight(world, tx, tz);
        if (th > 900) continue;
        var p = T.project(cam, tx, th, tz);
        if (!p || p.depth > 4600) continue;
        var h = 30 * p.scale;
        if (h < 2) continue;
        var hazeAmt = U.clamp(p.depth / 4600, 0, 1);
        U.poly(ctx, [
          [p.x - h * 0.32, p.y], [p.x, p.y - h], [p.x + h * 0.32, p.y]
        ], U.haze(i % 2 ? P.forest : P.forestDark, hazeAmt * 0.55));
      }
    }
  };

  /* ---- clouds ------------------------------------------------------ */

  /* Clustered ellipses, warm tops and cool undersides, each casting a
     soft shadow blob on the fields. Positions wrap around the camera
     so the sky never empties, but stay seeded for screenshots. */
  T.drawClouds = function (ctx, cam, world, time, foreground) {
    var span = 9000;
    for (var i = 0; i < 13; i++) {
      var seed = U.hash2(i, 401);
      var seed2 = U.hash2(i, 409);
      var cz = cam.z + ((seed * span + 900 - cam.z) % span + span) % span;
      var cx = (seed2 - 0.5) * 5200 + Math.sin(time * 0.01 + i) * 60;
      var cy = 1250 + seed * 750;
      var p = T.project(cam, cx, cy, cz);
      if (!p) continue;
      var isFore = p.depth < 2600;
      if (foreground !== isFore) continue;
      var w = (240 + seed2 * 320) * p.scale;
      if (w < 26) continue;
      /* Soft and translucent; foreground wisps thinner still so they
         never hide a ring or the strip. */
      var alpha = U.clamp(0.72 - p.depth / 14000, 0.16, 0.58)
        * (foreground ? 0.7 : 1);

      /* Shadow first, projected onto the valley floor. */
      var sh = T.project(cam, cx + 180, T.groundHeight(world, cx, cz) + 6, cz);
      if (sh && !foreground) {
        U.ellipse(ctx, sh.x, sh.y, w * 0.85, w * 0.13,
          'rgba(24,26,58,' + (0.10 * alpha) + ')');
      }

      /* Few, flat, irregular puffs whose gradients fade fully to
         transparent at the rim: no hard disc edges, no banding. */
      var puffs = 5;
      for (var k = 0; k < puffs; k++) {
        var t = puffs === 1 ? 0.5 : k / (puffs - 1);
        var jitterX = (U.hash2(i * 7 + k, 421) - 0.5) * w * 0.34;
        var jitterY = (U.hash2(i * 7 + k, 431) - 0.5) * w * 0.13;
        var px = p.x + (t - 0.5) * w * 1.9 + jitterX;
        var py = p.y + Math.sin(t * Math.PI) * -w * 0.10 + jitterY;
        var pr = w * (0.26 + 0.24 * Math.sin(t * Math.PI))
          * (0.75 + U.hash2(i * 7 + k, 443) * 0.6);
        var grad = ctx.createRadialGradient(
          px, py - pr * 0.35, pr * 0.05, px, py, pr);
        grad.addColorStop(0, 'rgba(255,230,205,' + alpha * 0.85 + ')');
        grad.addColorStop(0.5, 'rgba(232,190,205,' + alpha * 0.45 + ')');
        grad.addColorStop(0.82, 'rgba(170,150,195,' + alpha * 0.16 + ')');
        grad.addColorStop(1, 'rgba(150,135,185,0)');
        U.ellipse(ctx, px, py, pr * 1.55, pr * 0.4, grad);
      }
    }
  };

  /* ---- rings and runway -------------------------------------------- */

  /* A courier gate: amber torus with a pulsing halo, depth ticks at
     the cardinal points and a soft inner disc so it reads at range.
     The active gate burns bright; cleared gates cool to green. */
  T.drawRing = function (ctx, cam, ring, isActive, time) {
    var p = T.project(cam, ring.x, ring.y, ring.z);
    if (!p || p.depth > 7200) return null;
    var r = ring.radius * p.scale;
    if (r < 3) return p;
    var pulse = 0.5 + 0.5 * Math.sin(time * 3.2 - ring.index);
    var colour = ring.passed ? '#7dffb0' : (ring.missed ? '#8a8fa8' : P.ring);

    ctx.save();
    if (isActive && !ring.passed) {
      ctx.shadowColor = P.ring;
      ctx.shadowBlur = 34 + pulse * 22;
      var halo = ctx.createRadialGradient(p.x, p.y, r * 0.7, p.x, p.y, r * 1.55);
      halo.addColorStop(0, 'rgba(255,179,71,0)');
      halo.addColorStop(0.72, 'rgba(255,179,71,' + (0.20 + pulse * 0.14) + ')');
      halo.addColorStop(1, 'rgba(255,179,71,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 1.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowColor = colour;
    ctx.shadowBlur = isActive ? 26 : 10;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(2, r * 0.075);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = ring.passed ? 'rgba(200,255,220,0.9)' : U.rgba(P.ringHot, 0.95);
    ctx.lineWidth = Math.max(1.2, r * 0.028);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.965, 0, Math.PI * 2);
    ctx.stroke();

    /* Depth ticks: little radial spokes that spin slowly, giving the
       gate volume as you close on it. */
    ctx.strokeStyle = U.rgba(colour === P.ring ? P.ring : '#cfe8ff', 0.85);
    ctx.lineWidth = Math.max(1.4, r * 0.035);
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4 + time * (isActive ? 0.35 : 0.08);
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * r * 1.04, p.y + Math.sin(a) * r * 1.04);
      ctx.lineTo(p.x + Math.cos(a) * r * 1.16, p.y + Math.sin(a) * r * 1.16);
      ctx.stroke();
    }

    if (isActive && r > 26) {
      /* Centre pip: the bullseye the combo is judged against. */
      ctx.fillStyle = U.rgba(P.ringHot, 0.75 + pulse * 0.25);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2, r * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return p;
  };

  /* Lakeside strip in perspective: asphalt, threshold bars, centreline
     dashes, numbers, and edge lights with core-plus-halo glow. */
  T.drawRunway = function (ctx, cam, world, time) {
    var rw = world.runway;
    var z0 = rw.z;
    var z1 = rw.z + rw.length;
    var hw = rw.width / 2;
    var y = rw.altitude;
    var near = T.project(cam, 0, y, z0);
    if (!near || near.depth > 9000) return;

    /* Mown safety strip, pale apron shoulder, then asphalt light
       enough to read as a surface (not a black hole) against the
       bright fields, with a paler centre band. */
    projectQuad(ctx, cam, [
      [-hw - 58, y - 2, z0 - 90], [hw + 58, y - 2, z0 - 90],
      [hw + 58, y - 2, z1 + 60], [-hw - 58, y - 2, z1 + 60]
    ], '#7fae57');
    projectQuad(ctx, cam, [
      [-hw - 30, y - 1, z0 - 40], [hw + 30, y - 1, z0 - 40],
      [hw + 30, y - 1, z1 + 40], [-hw - 30, y - 1, z1 + 40]
    ], '#9a8d6e');
    projectQuad(ctx, cam, [
      [-hw, y, z0], [hw, y, z0], [hw, y, z1], [-hw, y, z1]
    ], '#454b59');
    projectQuad(ctx, cam, [
      [-13, y + 0.2, z0], [13, y + 0.2, z0],
      [13, y + 0.2, z1], [-13, y + 0.2, z1]
    ], '#545b6b');

    /* Continuous white edge lines: the trapezoid's outline. */
    [-1, 1].forEach(function (side) {
      var ex = side * (hw - 2.2);
      projectQuad(ctx, cam, [
        [ex - 1.6, y + 0.4, z0 + 2], [ex + 1.6, y + 0.4, z0 + 2],
        [ex + 1.6, y + 0.4, z1 - 2], [ex - 1.6, y + 0.4, z1 - 2]
      ], 'rgba(248,250,255,0.95)');
    });

    /* Threshold piano keys, big and bright. */
    for (var i = 0; i < 8; i++) {
      var tx = -hw + 6 + i * ((rw.width - 12) / 8);
      projectQuad(ctx, cam, [
        [tx, y + 0.5, z0 + 8], [tx + 5.2, y + 0.5, z0 + 8],
        [tx + 5.2, y + 0.5, z0 + 62], [tx, y + 0.5, z0 + 62]
      ], 'rgba(248,250,255,0.97)');
    }

    /* Touchdown-zone marker pairs flanking the centreline. */
    [150, 250, 350].forEach(function (tz) {
      [-1, 1].forEach(function (side) {
        var mx = side * 15;
        projectQuad(ctx, cam, [
          [mx - 3.4, y + 0.5, z0 + tz], [mx + 3.4, y + 0.5, z0 + tz],
          [mx + 3.4, y + 0.5, z0 + tz + 34], [mx - 3.4, y + 0.5, z0 + tz + 34]
        ], 'rgba(248,250,255,0.92)');
      });
    });

    /* Centreline dashes marching to the far end. */
    for (var dz = 96; dz < rw.length - 60; dz += 92) {
      projectQuad(ctx, cam, [
        [-2.8, y + 0.5, z0 + dz], [2.8, y + 0.5, z0 + dz],
        [2.8, y + 0.5, z0 + dz + 46], [-2.8, y + 0.5, z0 + dz + 46]
      ], 'rgba(248,250,255,0.95)');
    }

    /* Edge lights: warm cores inside additive halos, brighter as
       dusk deepens; green at the threshold, red at the far end. */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var lz = 0; lz <= rw.length; lz += 72) {
      [-1, 1].forEach(function (side) {
        var p = T.project(cam, side * (hw + 5), y + 2, z0 + lz);
        if (!p) return;
        var isThresh = lz === 0;
        var isEnd = lz >= rw.length - 72;
        var colour = isThresh ? '#54ff9a' : (isEnd ? '#ff5a4e' : '#ffd9a0');
        var haloR = Math.max(5, 22 * p.scale);
        var grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloR);
        grad.addColorStop(0, U.rgba(colour, 0.9));
        grad.addColorStop(0.4, U.rgba(colour, 0.4));
        grad.addColorStop(1, U.rgba(colour, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff8e8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.6, 3.4 * p.scale), 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.restore();

    /* Approach light bars on the ground before the threshold,
       blinking in sequence toward it, plus PAPI boxes alongside. */
    for (var a = 1; a <= 5; a++) {
      var az = z0 - a * 110;
      var lit = Math.floor(time * 2.2) % 5 === (5 - a);
      projectQuad(ctx, cam, [
        [-17, y + 1, az], [17, y + 1, az],
        [17, y + 1, az + 10], [-17, y + 1, az + 10]
      ], lit ? 'rgba(255,244,194,0.98)' : 'rgba(255,244,194,0.4)');
    }
    for (var pi = 0; pi < 4; pi++) {
      var pp = T.project(cam, -hw - 20, y + 3, z0 + 120 + pi * 26);
      if (!pp) continue;
      ctx.save();
      ctx.shadowColor = pi < 2 ? '#ff5a4e' : '#ffffff';
      ctx.shadowBlur = 12;
      ctx.fillStyle = pi < 2 ? '#ff7a6d' : '#fff8e8';
      var pw = Math.max(3, 7 * pp.scale);
      ctx.fillRect(pp.x - pw / 2, pp.y - pw / 2, pw, pw * 0.7);
      ctx.restore();
    }
  };

  /* Cinematic finish: vignette plus a soft letterbox gradient so the
     frame edges fall away and the valley glows in the middle. */
  T.drawVignette = function (ctx, strength) {
    var s = strength == null ? 1 : strength;
    var grad = ctx.createRadialGradient(
      SL.W / 2, SL.H / 2, SL.H * 0.42, SL.W / 2, SL.H / 2, SL.W * 0.72);
    grad.addColorStop(0, 'rgba(8,8,24,0)');
    grad.addColorStop(1, 'rgba(8,8,24,' + (0.28 * s) + ')');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, SL.W, SL.H);

    var top = ctx.createLinearGradient(0, 0, 0, 74);
    top.addColorStop(0, 'rgba(6,6,20,' + (0.26 * s) + ')');
    top.addColorStop(1, 'rgba(6,6,20,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, SL.W, 74);

    var bottom = ctx.createLinearGradient(0, SL.H - 84, 0, SL.H);
    bottom.addColorStop(0, 'rgba(6,6,20,0)');
    bottom.addColorStop(1, 'rgba(6,6,20,' + (0.3 * s) + ')');
    ctx.fillStyle = bottom;
    ctx.fillRect(0, SL.H - 84, SL.W, 84);
  };
})(window);
