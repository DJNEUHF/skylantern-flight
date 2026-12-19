/* SKYLANTERN - aircraft.js
 * One clear job: draw the little bush plane, entirely in code, from a
 * chase three-quarter view. White body, orange cheatline, high wing,
 * struts, fixed gear, blurred propeller and a rim of sunset light.
 * The caller positions/rolls it; this module only knows aeroplanes.
 */
(function (global) {
  'use strict';

  var SL = global.SL;
  var U = SL.U;
  var P = SL.PALETTE;
  var A = SL.Aircraft = {};

  /* Soft contact shadow, used on the apron and low over the strip. */
  A.drawShadow = function (ctx, x, y, scale, alpha) {
    U.ellipse(ctx, x, y, 150 * scale, 17 * scale,
      'rgba(16,14,40,' + (alpha == null ? 0.32 : alpha) + ')');
    U.ellipse(ctx, x, y, 92 * scale, 10 * scale,
      'rgba(16,14,40,' + ((alpha == null ? 0.32 : alpha) * 0.7) + ')');
  };

  /* Wingtip contrails: two fading ribbons that remember where the
     tips have been. `trail` is a list of past screen positions. */
  A.drawContrails = function (ctx, trail, roll, scale, strength) {
    if (!trail || trail.length < 3 || strength <= 0.02) return;
    var cos = Math.cos(roll);
    var sin = Math.sin(roll);
    [-1, 1].forEach(function (side) {
      for (var i = 1; i < trail.length; i++) {
        var t = i / trail.length;
        var a = trail[i - 1];
        var b = trail[i];
        var off = side * 168 * scale;
        ctx.strokeStyle = 'rgba(255,240,224,'
          + (strength * (1 - t) * 0.34) + ')';
        ctx.lineWidth = Math.max(1, (1 - t) * 5 * scale + 0.6);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x + off * cos, a.y + off * sin - 34 * scale);
        ctx.lineTo(b.x + off * cos, b.y + off * sin - 34 * scale);
        ctx.stroke();
      }
    });
  };

  function wingShape(ctx, side, flap) {
    /* One high wing panel with a tapered, slightly swept tip. */
    var rootX = side * 26;
    var tipX = side * 196;
    var rootY = -58;
    var tipY = -66 - flap * 7;
    U.poly(ctx, [
      [rootX, rootY - 13],
      [tipX, tipY - 6],
      [tipX + side * 10, tipY + 3],
      [rootX, rootY + 15]
    ], P.planeBody);
    /* Underside shading so the panel has thickness in the light. */
    U.poly(ctx, [
      [rootX, rootY + 6],
      [tipX + side * 10, tipY + 3],
      [rootX, rootY + 15]
    ], P.planeShade);
    /* Orange tip cap, the courier livery's signature. */
    U.poly(ctx, [
      [side * 168, tipY - 5],
      [tipX, tipY - 6],
      [tipX + side * 10, tipY + 3],
      [side * 168, tipY + 8]
    ], P.planeStripe);
    /* Aileron hinge line. */
    ctx.strokeStyle = 'rgba(90,100,128,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(side * 92, rootY + 9);
    ctx.lineTo(side * 188, tipY + 4);
    ctx.stroke();
    /* Sunset rim light along the leading edge. */
    ctx.strokeStyle = P.rimLight;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(rootX, rootY - 13);
    ctx.lineTo(tipX, tipY - 6);
    ctx.stroke();
    /* Navigation light: red left, green right. */
    ctx.save();
    ctx.shadowColor = side < 0 ? '#ff4a3d' : '#3dff8e';
    ctx.shadowBlur = 12;
    ctx.fillStyle = side < 0 ? '#ff6a5d' : '#6dffab';
    ctx.beginPath();
    ctx.arc(tipX + side * 6, tipY, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function strut(ctx, side) {
    /* The classic bush-plane wing struts, V-braced to the gear legs. */
    ctx.strokeStyle = '#cfd6e4';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 24, 26);
    ctx.lineTo(side * 118, -52);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90,100,128,0.6)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(side * 24, 29);
    ctx.lineTo(side * 118, -49);
    ctx.stroke();
    ctx.strokeStyle = P.rimLight;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(side * 24, 23);
    ctx.lineTo(side * 118, -55);
    ctx.stroke();
  }

  function tailFeathers(ctx, rudder) {
    /* Horizontal stabiliser with orange tips. */
    U.poly(ctx, [[-86, 44], [86, 44], [96, 58], [-96, 58]], P.planeBody);
    U.poly(ctx, [[-96, 58], [96, 58], [70, 66], [-70, 66]], P.planeShade);
    U.poly(ctx, [[-96, 58], [-72, 46], [-70, 66]], P.planeStripe);
    U.poly(ctx, [[96, 58], [72, 46], [70, 66]], P.planeStripe);
    ctx.strokeStyle = P.rimLight;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-86, 44);
    ctx.lineTo(86, 44);
    ctx.stroke();

    /* Vertical fin and rudder, deflected a touch with the turn. */
    var sway = rudder * 9;
    U.poly(ctx, [
      [-7, 52], [-5 + sway, -34], [10 + sway, -44],
      [20, 30], [16, 58], [-2, 60]
    ], P.planeBody);
    U.poly(ctx, [
      [4 + sway * 0.7, -18], [10 + sway, -44], [20, 30], [13, 34]
    ], P.planeStripe);
    ctx.strokeStyle = P.rimLight;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-5 + sway, -34);
    ctx.lineTo(10 + sway, -44);
    ctx.stroke();
    /* Tail beacon. */
    ctx.save();
    ctx.shadowColor = '#ff4a3d';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ff7a6d';
    ctx.beginPath();
    ctx.arc(3 + sway, -42, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function fuselage(ctx) {
    /* Tapered body seen from behind-above: wide shoulders at the wing,
       narrowing to the tail cone toward the viewer. */
    var bodyGrad = ctx.createLinearGradient(-46, 0, 46, 0);
    bodyGrad.addColorStop(0, '#aeb9cf');
    bodyGrad.addColorStop(0.34, P.planeBody);
    bodyGrad.addColorStop(0.58, '#ffffff');
    bodyGrad.addColorStop(1, '#9fb0c9');
    ctx.beginPath();
    ctx.moveTo(0, -96);
    ctx.bezierCurveTo(34, -92, 46, -58, 44, -14);
    ctx.bezierCurveTo(42, 26, 26, 58, 12, 74);
    ctx.bezierCurveTo(5, 82, -5, 82, -12, 74);
    ctx.bezierCurveTo(-26, 58, -42, 26, -44, -14);
    ctx.bezierCurveTo(-46, -58, -34, -92, 0, -96);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    /* Orange cheatline sweeping along both flanks. */
    [-1, 1].forEach(function (side) {
      ctx.beginPath();
      ctx.moveTo(side * 43, -30);
      ctx.bezierCurveTo(side * 44, 8, side * 30, 44, side * 13, 68);
      ctx.lineTo(side * 7, 62);
      ctx.bezierCurveTo(side * 22, 38, side * 34, 4, side * 34, -30);
      ctx.closePath();
      ctx.fillStyle = P.planeStripe;
      ctx.fill();
    });

    /* Spine highlight and sunset rim on the shoulders. */
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -90);
    ctx.bezierCurveTo(4, -40, 3, 20, 0, 66);
    ctx.stroke();
    ctx.strokeStyle = P.rimLight;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-40, -52);
    ctx.bezierCurveTo(-30, -86, -12, -95, 8, -95);
    ctx.stroke();
  }

  function cockpit(ctx, time) {
    /* Glasshouse under the wing: deep blue glass, one hard glint. */
    var glass = ctx.createLinearGradient(-30, -84, 30, -30);
    glass.addColorStop(0, '#2c4a72');
    glass.addColorStop(0.45, '#7fb6d9');
    glass.addColorStop(0.62, '#274264');
    glass.addColorStop(1, '#16283f');
    ctx.beginPath();
    ctx.moveTo(-30, -34);
    ctx.bezierCurveTo(-31, -68, -16, -86, 0, -87);
    ctx.bezierCurveTo(16, -86, 31, -68, 30, -34);
    ctx.bezierCurveTo(16, -26, -16, -26, -30, -34);
    ctx.closePath();
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,236,242,0.9)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    /* Window frames. */
    ctx.strokeStyle = 'rgba(20,32,54,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -87);
    ctx.lineTo(0, -29);
    ctx.moveTo(-30, -52);
    ctx.lineTo(30, -52);
    ctx.stroke();
    /* The glint: a white slash that breathes with the light. */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,246,220,' + (0.5 + 0.22 * Math.sin(time * 1.7)) + ')';
    U.poly(ctx, [[-20, -80], [-6, -84], [-16, -40], [-26, -38]], ctx.fillStyle);
    ctx.restore();
  }

  function propeller(ctx, time, throttle) {
    /* Seen from behind, the prop is a translucent disc peeking around
       the cowling, with two blurred blade ghosts sweeping through it. */
    var radius = 58;
    var cy = -92;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var disc = ctx.createRadialGradient(0, cy, 6, 0, cy, radius);
    disc.addColorStop(0, 'rgba(255,240,214,0.05)');
    disc.addColorStop(0.8, 'rgba(255,240,214,0.13)');
    disc.addColorStop(1, 'rgba(255,214,160,0.30)');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(0, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,226,180,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    var angle = time * (14 + throttle * 46);
    for (var i = 0; i < 2; i++) {
      var a = angle + i * Math.PI;
      ctx.save();
      ctx.translate(0, cy);
      ctx.rotate(a);
      ctx.fillStyle = 'rgba(38,42,58,0.55)';
      U.ellipse(ctx, 0, -radius * 0.58, 5.5, radius * 0.44, ctx.fillStyle);
      ctx.fillStyle = 'rgba(242,98,46,0.8)';
      ctx.fillRect(-5.5, -radius * 0.98, 11, 9);
      ctx.restore();
    }
    /* Spinner. */
    ctx.fillStyle = P.planeStripe;
    ctx.beginPath();
    ctx.arc(0, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(-2.4, cy - 2.6, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function landingGear(ctx, deployed) {
    if (!deployed) return;
    [-1, 1].forEach(function (side) {
      /* Spring legs down to tundra tyres with orange spats. */
      ctx.strokeStyle = '#d7deeb';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 22, 30);
      ctx.lineTo(side * 52, 84);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(90,100,128,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(side * 8, 52);
      ctx.lineTo(side * 52, 84);
      ctx.stroke();
      /* Wheel: dark tyre, pale hub, sunset kiss on top. */
      U.ellipse(ctx, side * 54, 96, 15, 19, '#23262f');
      U.ellipse(ctx, side * 54, 96, 7, 9, '#c8d2e2');
      ctx.strokeStyle = P.rimLight;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(side * 54, 96, 15, Math.PI * 1.15, Math.PI * 1.75);
      ctx.stroke();
      /* Spat fairing. */
      U.poly(ctx, [
        [side * 40, 78], [side * 66, 78], [side * 62, 94], [side * 44, 94]
      ], P.planeStripe);
    });
    /* Tailwheel. */
    ctx.strokeStyle = '#d7deeb';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 72);
    ctx.lineTo(0, 92);
    ctx.stroke();
    U.ellipse(ctx, 0, 98, 6, 8, '#23262f');
  }

  /* Main entry. opts: roll, pitch, throttle, gear, time, rudder.
     Pitch foreshortens the airframe; roll banks the whole drawing. */
  A.draw = function (ctx, x, y, scale, opts) {
    var o = opts || {};
    var roll = o.roll || 0;
    var pitch = o.pitch || 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(roll);
    ctx.scale(scale, scale * (1 - Math.abs(pitch) * 0.16));
    ctx.translate(0, pitch * 26);

    propeller(ctx, o.time || 0, o.throttle == null ? 0.6 : o.throttle);
    wingShape(ctx, -1, o.flap || 0);
    wingShape(ctx, 1, o.flap || 0);
    strut(ctx, -1);
    strut(ctx, 1);
    tailFeathers(ctx, o.rudder || roll);
    fuselage(ctx);
    cockpit(ctx, o.time || 0);
    landingGear(ctx, o.gear !== false);

    /* Exhaust shimmer and a warm bounce-light under the belly. */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var bounce = ctx.createRadialGradient(0, 60, 4, 0, 60, 90);
    bounce.addColorStop(0, 'rgba(255,190,130,0.20)');
    bounce.addColorStop(1, 'rgba(255,190,130,0)');
    ctx.fillStyle = bounce;
    ctx.beginPath();
    ctx.arc(0, 60, 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  };

  /* Parked hero pose for the title apron: bigger, gear down, prop
     ticking over slowly, nose lifted toward the sunset. */
  A.drawParked = function (ctx, x, y, scale, time) {
    A.drawShadow(ctx, x + 26 * scale, y + 118 * scale, scale * 1.12, 0.4);
    A.draw(ctx, x, y, scale, {
      roll: -0.045,
      pitch: 0.16,
      throttle: 0.16,
      gear: true,
      time: time,
      rudder: 0.1
    });
  };
})(window);
