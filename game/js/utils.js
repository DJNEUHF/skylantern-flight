/* SKYLANTERN - utils.js
 * One clear job: maths, deterministic randomness and tiny canvas helpers
 * shared by every other module. Nothing here knows what a plane is.
 */
(function (global) {
  'use strict';

  var SL = global.SL = global.SL || {};
  var U = SL.U = {};

  U.clamp = function (v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  };

  U.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  /* Frame-rate independent approach: move `a` toward `b` with a
     half-life feel, so controls feel identical at 30 or 144 fps. */
  U.damp = function (a, b, lambda, dt) {
    return U.lerp(a, b, 1 - Math.exp(-lambda * dt));
  };

  U.smoothstep = function (edge0, edge1, x) {
    var t = U.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  U.wrapAngle = function (a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };

  U.degrees = function (rad) {
    return rad * 180 / Math.PI;
  };

  /* Deterministic PRNG (mulberry32). Same seed, same valley, every load:
     that is what makes the screenshot scenes stable frame to frame. */
  U.makeRng = function (seed) {
    var state = seed >>> 0;
    return function () {
      state = (state + 0x6D2B79F5) >>> 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* Hash a pair of integers to a stable 0..1 value. Used for terrain
     features keyed by world position, so the valley never reshuffles
     when the camera moves. */
  U.hash2 = function (x, y) {
    var h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  /* Smooth value noise in 1D: ridge lines and river meanders. */
  U.noise1 = function (x, seed) {
    var xi = Math.floor(x);
    var xf = x - xi;
    var a = U.hash2(xi, seed);
    var b = U.hash2(xi + 1, seed);
    var t = xf * xf * (3 - 2 * xf);
    return U.lerp(a, b, t) * 2 - 1;   // -1..1
  };

  /* Fractal noise: a few octaves of noise1, amplitude halving. */
  U.fbm1 = function (x, seed, octaves) {
    var sum = 0;
    var amp = 0.55;
    var freq = 1;
    var norm = 0;
    for (var i = 0; i < (octaves || 4); i++) {
      sum += U.noise1(x * freq, seed + i * 101) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.13;
    }
    return sum / norm;                 // roughly -1..1
  };

  /* Colour helpers. Hex or rgb()/rgba() in, rgba string out; mix two
     colours. Accepting rgb() matters: U.mix returns rgb(), and feeding
     that back into U.haze/U.mix must not produce NaN channels (an
     invalid fillStyle is silently ignored by canvas, which once left
     the whole valley floor painted near-black). */
  U.hexToRgb = function (hex) {
    if (typeof hex === 'string' && hex.charAt(0) !== '#') {
      var parts = hex.match(/[\d.]+/g) || [0, 0, 0];
      return {
        r: Math.round(parseFloat(parts[0]) || 0),
        g: Math.round(parseFloat(parts[1]) || 0),
        b: Math.round(parseFloat(parts[2]) || 0)
      };
    }
    var n = parseInt(String(hex).slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  };

  U.rgba = function (hex, alpha) {
    var c = U.hexToRgb(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + alpha + ')';
  };

  U.mix = function (hexA, hexB, t) {
    var a = U.hexToRgb(hexA);
    var b = U.hexToRgb(hexB);
    var r = Math.round(U.lerp(a.r, b.r, t));
    var g = Math.round(U.lerp(a.g, b.g, t));
    var bl = Math.round(U.lerp(a.b, b.b, t));
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  };

  /* Aerial perspective: distant things melt toward the sunset haze.
     `depth` is 0 at the camera, 1 at the far ridge. */
  U.haze = function (hex, depth) {
    return U.mix(hex, '#d9a58e', U.clamp(depth, 0, 1) * 0.52);
  };

  /* Canvas shorthand used everywhere below. */
  U.poly = function (ctx, points, fill) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (var i = 1; i < points.length; i++) {
      ctx.lineTo(points[i][0], points[i][1]);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
  };

  U.ellipse = function (ctx, x, y, rx, ry, fill) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(rx, 0.1), Math.max(ry, 0.1), 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
  };

  U.roundRect = function (ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  };

  U.text = function (ctx, str, x, y, font, fill, align) {
    ctx.font = font;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = fill;
    ctx.fillText(str, x, y);
  };

  /* Format helpers for the HUD and end screens. */
  U.pad = function (n, width) {
    var s = String(Math.floor(Math.abs(n)));
    while (s.length < width) s = '0' + s;
    return (n < 0 ? '-' : '') + s;
  };

  U.formatTime = function (seconds) {
    var s = Math.max(0, Math.floor(seconds));
    return U.pad(Math.floor(s / 60), 2) + ':' + U.pad(s % 60, 2);
  };

  U.formatScore = function (score) {
    return String(Math.floor(score)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  };

  /* Read ?shot=... once. Returns the shot name or null for normal play. */
  U.shotMode = function () {
    try {
      var q = new URLSearchParams(global.location.search);
      var shot = q.get('shot');
      return (shot && SL.SHOTS[shot]) ? shot : null;
    } catch (err) {
      return null;
    }
  };
})(window);
