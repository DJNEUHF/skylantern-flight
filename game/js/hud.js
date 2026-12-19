/* SKYLANTERN - hud.js
 * One clear job: everything the pilot reads. Cyan glass instruments
 * floating over the sunset, plus the title / pause / end screens.
 * It only reads state; it never changes the flight.
 */
(function (global) {
  'use strict';

  var SL = global.SL;
  var U = SL.U;
  var P = SL.PALETTE;
  var Hud = SL.Hud = {};

  var FONT = '"Segoe UI", system-ui, Arial, sans-serif';

  function panel(ctx, x, y, w, h, radius) {
    ctx.save();
    ctx.shadowColor = 'rgba(95,240,255,0.35)';
    ctx.shadowBlur = 14;
    U.roundRect(ctx, x, y, w, h, radius || 12);
    ctx.fillStyle = P.hudBack;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(95,240,255,0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
  Hud.panel = panel;

  function glowText(ctx, str, x, y, size, colour, align, weight) {
    ctx.save();
    ctx.shadowColor = colour || P.hud;
    ctx.shadowBlur = 10;
    U.text(ctx, str, x, y,
      (weight || 600) + ' ' + size + 'px ' + FONT,
      colour || P.hud, align || 'center');
    ctx.restore();
  }
  Hud.glowText = glowText;

  /* Heading compass strip across the top: ticks scroll with heading,
     cardinal letters ride along, a fixed caret marks the nose. */
  Hud.drawCompass = function (ctx, heading) {
    var cx = SL.W / 2;
    var y = 44;
    var width = 520;
    panel(ctx, cx - width / 2, y - 24, width, 48, 14);
    ctx.save();
    U.roundRect(ctx, cx - width / 2 + 4, y - 20, width - 8, 40, 10);
    ctx.clip();
    var deg = ((U.degrees(heading) % 360) + 360) % 360;
    var pxPerDeg = 3.1;
    var cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE',
      180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    for (var d = -100; d <= 100; d += 5) {
      var bearing = Math.round((deg + d) / 5) * 5;
      var offset = ((bearing - deg + 540) % 360) - 180;
      var x = cx + offset * pxPerDeg;
      if (x < cx - width / 2 + 8 || x > cx + width / 2 - 8) continue;
      var norm = ((bearing % 360) + 360) % 360;
      var major = norm % 45 === 0;
      ctx.strokeStyle = major ? P.hud : P.hudDim;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y + 14);
      ctx.lineTo(x, y + (major ? 2 : 8));
      ctx.stroke();
      if (cardinals[norm]) {
        glowText(ctx, cardinals[norm], x, y - 10, 15, P.hud);
      } else if (norm % 30 === 0) {
        U.text(ctx, String(norm / 10), x, y - 10,
          '600 11px ' + FONT, P.hudDim);
      }
    }
    ctx.restore();
    /* Nose caret and digital readout. */
    U.poly(ctx, [[cx - 8, y + 28], [cx + 8, y + 28], [cx, y + 18]], P.ring);
    glowText(ctx, U.pad(Math.round(deg) % 360, 3) + '°', cx, y + 44, 15, P.ring);
  };

  /* Artificial horizon: a little glass ball that banks and pitches
     with the aircraft, sky over ground, fixed wings in the middle. */
  Hud.drawHorizon = function (ctx, roll, pitch) {
    var cx = SL.W / 2;
    var cy = SL.H - 96;
    var r = 56;
    ctx.save();
    ctx.shadowColor = 'rgba(95,240,255,0.4)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
    ctx.fillStyle = P.hudBack;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(95,240,255,0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-roll);
    var pitchPx = pitch * 92;
    var skyGrad = ctx.createLinearGradient(0, -r, 0, pitchPx);
    skyGrad.addColorStop(0, 'rgba(95,180,255,0.85)');
    skyGrad.addColorStop(1, 'rgba(255,190,130,0.9)');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-r - 8, -r - 8, (r + 8) * 2, r + 8 + pitchPx);
    ctx.fillStyle = 'rgba(62,107,58,0.92)';
    ctx.fillRect(-r - 8, pitchPx, (r + 8) * 2, r + 8);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, pitchPx);
    ctx.lineTo(r, pitchPx);
    ctx.stroke();
    /* Pitch ladder. */
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.4;
    [-30, -15, 15, 30].forEach(function (degStep) {
      var ly = pitchPx + degStep * 1.55;
      var half = degStep % 30 === 0 ? 22 : 13;
      ctx.beginPath();
      ctx.moveTo(-half, ly);
      ctx.lineTo(half, ly);
      ctx.stroke();
    });
    ctx.restore();
    /* Fixed aircraft symbol. */
    ctx.save();
    ctx.strokeStyle = P.ring;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.shadowColor = P.ring;
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy);
    ctx.lineTo(cx - 11, cy);
    ctx.lineTo(cx - 11, cy + 7);
    ctx.moveTo(cx + 34, cy);
    ctx.lineTo(cx + 11, cy);
    ctx.lineTo(cx + 11, cy + 7);
    ctx.stroke();
    ctx.fillStyle = P.ring;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  /* Vertical tape gauge (airspeed left, altitude right). The numbers
     scroll past a fixed window; the exact value sits in the middle. */
  Hud.drawTape = function (ctx, x, label, value, unit, step, dangerBelow) {
    var cy = SL.H / 2 + 30;
    var h = 300;
    panel(ctx, x - 46, cy - h / 2, 92, h, 14);
    ctx.save();
    U.roundRect(ctx, x - 42, cy - h / 2 + 34, 84, h - 68, 10);
    ctx.clip();
    var pxPerUnit = 1.15;
    var first = Math.floor((value - 130 / pxPerUnit) / step) * step;
    for (var v = first; v < value + 140 / pxPerUnit; v += step) {
      if (v < 0) continue;
      var y = cy - (v - value) * pxPerUnit;
      var major = Math.round(v / step) % 2 === 0;
      ctx.strokeStyle = (dangerBelow != null && v < dangerBelow)
        ? P.danger : P.hudDim;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x - 34, y);
      ctx.lineTo(x - (major ? 16 : 24), y);
      ctx.stroke();
      if (major) {
        U.text(ctx, String(Math.round(v)), x + 14, y,
          '600 14px ' + FONT,
          (dangerBelow != null && v < dangerBelow) ? P.danger : P.hud);
      }
    }
    ctx.restore();
    /* Centre window with the exact reading. */
    U.roundRect(ctx, x - 42, cy - 21, 84, 42, 9);
    ctx.fillStyle = 'rgba(4,26,40,0.88)';
    ctx.fill();
    ctx.strokeStyle = P.hud;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    glowText(ctx, String(Math.round(value)), x, cy - 3, 25, '#eaffff');
    U.text(ctx, unit, x, cy + 14, '600 10px ' + FONT, P.hudDim);
    glowText(ctx, label, x, cy - h / 2 + 18, 13, P.hud);
  };

  function bar(ctx, x, y, w, label, fraction, colour, warn) {
    U.text(ctx, label, x, y, '700 12px ' + FONT, P.hud, 'left');
    U.roundRect(ctx, x + 66, y - 7, w, 14, 7);
    ctx.fillStyle = 'rgba(10,30,48,0.75)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(95,240,255,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    var f = U.clamp(fraction, 0, 1);
    if (f > 0.005) {
      U.roundRect(ctx, x + 68, y - 5, (w - 4) * f, 10, 5);
      ctx.fillStyle = warn ? P.danger : colour;
      ctx.save();
      ctx.shadowColor = warn ? P.danger : colour;
      ctx.shadowBlur = 9;
      ctx.fill();
      ctx.restore();
    }
  }

  /* Bottom-left cluster: throttle, fuel, hull. */
  Hud.drawSystems = function (ctx, state) {
    var x = 34;
    var y = SL.H - 118;
    panel(ctx, x - 14, y - 26, 292, 104, 14);
    bar(ctx, x, y, 178, 'THR', state.throttle, P.ring, false);
    bar(ctx, x, y + 30, 178, 'FUEL', state.fuel / 100,
      '#7dffb0', state.fuel < 18);
    bar(ctx, x, y + 60, 178, 'HULL', state.hull / 100,
      P.hud, state.hull < 35);
    if (state.boosting) {
      glowText(ctx, 'BOOST', x + 252, y, 14, P.ring);
    }
  };

  /* Top-right mission card: score, combo, rings, clock. */
  Hud.drawMission = function (ctx, state) {
    var x = SL.W - 316;
    var y = 26;
    panel(ctx, x, y, 282, 122, 14);
    U.text(ctx, 'SCORE', x + 20, y + 24, '700 12px ' + FONT, P.hudDim, 'left');
    glowText(ctx, U.formatScore(state.score), x + 262, y + 26, 27, '#eaffff', 'right');
    U.text(ctx, 'RINGS', x + 20, y + 58, '700 12px ' + FONT, P.hudDim, 'left');
    glowText(ctx, state.ringsDone + ' / ' + state.ringsTotal,
      x + 150, y + 58, 19, P.ring, 'right');
    U.text(ctx, 'TIME', x + 178, y + 58, '700 12px ' + FONT, P.hudDim, 'left');
    glowText(ctx, U.formatTime(state.elapsed), x + 262, y + 58, 19, P.hud, 'right');
    U.text(ctx, 'COMBO', x + 20, y + 92, '700 12px ' + FONT, P.hudDim, 'left');
    var comboColour = state.combo > 1 ? P.ring : P.hudDim;
    glowText(ctx, 'x' + state.combo.toFixed(2), x + 150, y + 92, 19, comboColour, 'right');
    U.text(ctx, state.courseName, x + 262, y + 92,
      '700 12px ' + FONT, P.hudDim, 'right');
    /* Par-time progress hairline. */
    var f = U.clamp(state.elapsed / state.parTime, 0, 1);
    ctx.fillStyle = 'rgba(95,240,255,0.25)';
    ctx.fillRect(x + 20, y + 108, 242, 3);
    ctx.fillStyle = f >= 1 ? P.danger : P.hud;
    ctx.fillRect(x + 20, y + 108, 242 * f, 3);
  };

  /* Direction arrow to the active gate when it is off-centre. */
  Hud.drawTargetArrow = function (ctx, state) {
    if (!state.target) return;
    var tx = state.target.x;
    var ty = state.target.y;
    var cx = SL.W / 2;
    var cy = SL.H / 2 - 30;
    var dx = tx - cx;
    var dy = ty - cy;
    var dist = Math.hypot(dx, dy);
    if (dist < 150) return;
    var angle = Math.atan2(dy, dx);
    var ax = cx + Math.cos(angle) * 128;
    var ay = cy + Math.sin(angle) * 128;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.shadowColor = P.ring;
    ctx.shadowBlur = 14;
    U.poly(ctx, [[20, 0], [-12, -11], [-5, 0], [-12, 11]], P.ring);
    ctx.restore();
    if (state.target.distance != null) {
      glowText(ctx, Math.round(state.target.distance) + ' m',
        ax, ay + 30, 13, P.ring);
    }
  };

  /* Centre-screen announcements: ring results, warnings, countdowns. */
  Hud.drawMessage = function (ctx, state) {
    if (state.message && state.messageTimer > 0) {
      var a = U.clamp(state.messageTimer, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      glowText(ctx, state.message, SL.W / 2, 196, 34,
        state.messageColour || P.ring);
      if (state.subMessage) {
        glowText(ctx, state.subMessage, SL.W / 2, 232, 17, P.hud);
      }
      ctx.restore();
    }
    if (state.warning) {
      var blink = 0.55 + 0.45 * Math.sin(state.time * 9);
      ctx.save();
      ctx.globalAlpha = blink;
      glowText(ctx, state.warning, SL.W / 2, SL.H - 196, 24, P.danger);
      ctx.restore();
    }
  };

  /* Assemble the full in-flight HUD. Always on while flying. */
  Hud.drawFlight = function (ctx, state) {
    Hud.drawCompass(ctx, state.heading);
    Hud.drawTape(ctx, 92, 'SPEED', state.speed, 'KNOTS', 20,
      SL.FLIGHT.stallSpeed + 12);
    Hud.drawTape(ctx, SL.W - 92, 'ALT', state.altitude, 'METRES', 100, null);
    Hud.drawHorizon(ctx, state.roll, state.pitch);
    Hud.drawSystems(ctx, state);
    Hud.drawMission(ctx, state);
    Hud.drawTargetArrow(ctx, state);
    Hud.drawMessage(ctx, state);
    if (state.muted) {
      glowText(ctx, 'MUTED', SL.W - 70, SL.H - 34, 13, P.hudDim);
    }
  };

  /* ---- screens ------------------------------------------------------ */

  /* Big glowing title treatment shared by title and end screens. */
  Hud.drawTitleText = function (ctx, time) {
    var cx = SL.W / 2 + 150;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255,179,71,0.9)';
    ctx.shadowBlur = 34;
    U.text(ctx, 'SKYLANTERN', cx, 168,
      '800 92px ' + FONT, '#fff3da');
    ctx.shadowBlur = 0;
    /* Amber rule with a lantern dot at its heart. */
    var grad = ctx.createLinearGradient(cx - 330, 0, cx + 330, 0);
    grad.addColorStop(0, 'rgba(255,179,71,0)');
    grad.addColorStop(0.5, 'rgba(255,179,71,0.95)');
    grad.addColorStop(1, 'rgba(255,179,71,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 330, 214, 660, 3);
    ctx.shadowColor = P.ring;
    ctx.shadowBlur = 18 + Math.sin(time * 2.4) * 6;
    ctx.fillStyle = P.ringHot;
    ctx.beginPath();
    ctx.arc(cx, 215, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    glowText(ctx, 'A L P I N E   C O U R I E R', cx, 248, 21, P.hud);
  };

  /* Course picker cards on the title screen. */
  Hud.drawCourseCards = function (ctx, selected) {
    var cardW = 300;
    var gap = 26;
    var total = cardW * 3 + gap * 2;
    var x0 = SL.W / 2 - total / 2;
    var y = 508;
    SL.COURSES.forEach(function (course, i) {
      var x = x0 + i * (cardW + gap);
      var active = selected === i;
      ctx.save();
      if (active) {
        ctx.shadowColor = 'rgba(255,179,71,0.75)';
        ctx.shadowBlur = 22;
      }
      U.roundRect(ctx, x, y, cardW, 104, 14);
      ctx.fillStyle = active ? 'rgba(58,34,20,0.72)' : 'rgba(8,18,38,0.62)';
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = active ? P.ring : 'rgba(95,240,255,0.4)';
      ctx.lineWidth = active ? 2 : 1.2;
      ctx.stroke();
      ctx.restore();

      /* Row 1: number + name alone (nothing shares this line, so a
         long name like RIDGE RUNNER can never collide with the meta).
         Row 2-3: tagline. Row 4: rings / par on their own line. */
      glowText(ctx, String(course.id), x + 30, y + 26, 25,
        active ? P.ring : P.hud);
      U.text(ctx, course.name, x + 56, y + 26,
        '800 18px ' + FONT, '#f4f7ff', 'left');
      /* Tagline wrapped by hand into two short lines. */
      var words = course.tagline.split(' ');
      var line1 = '';
      var line2 = '';
      words.forEach(function (word) {
        if ((line1 + ' ' + word).trim().length <= 34 && !line2) {
          line1 = (line1 + ' ' + word).trim();
        } else {
          line2 = (line2 + ' ' + word).trim();
        }
      });
      U.text(ctx, line1, x + 22, y + 51, '500 13px ' + FONT,
        'rgba(226,238,255,0.88)', 'left');
      U.text(ctx, line2, x + 22, y + 68, '500 13px ' + FONT,
        'rgba(226,238,255,0.88)', 'left');
      U.text(ctx, course.rings.length + ' rings',
        x + 22, y + 90, '700 12.5px ' + FONT, P.ring, 'left');
      U.text(ctx, 'par ' + U.formatTime(course.parTime),
        x + cardW - 22, y + 90, '600 12.5px ' + FONT, P.hudDim, 'right');
    });
  };

  Hud.drawTitleScreen = function (ctx, state) {
    Hud.drawTitleText(ctx, state.time);
    var pulse = 0.72 + 0.28 * Math.sin(state.time * 3);
    ctx.save();
    ctx.globalAlpha = pulse;
    glowText(ctx, 'ENTER TO FLY', SL.W / 2 + 150, 330, 34, P.ringHot);
    ctx.restore();
    U.text(ctx, 'or click anywhere · keys 1 2 3 choose the course',
      SL.W / 2 + 150, 368, '500 16px ' + FONT, 'rgba(234,244,255,0.9)');
    Hud.drawCourseCards(ctx, state.courseIndex);
    U.text(ctx, 'W/S pitch · A/D bank · Shift/Ctrl throttle · Space boost · P pause · M mute',
      SL.W / 2, 662, '600 15px ' + FONT, 'rgba(95,240,255,0.85)');
  };

  Hud.drawPause = function (ctx) {
    ctx.fillStyle = 'rgba(6,8,24,0.55)';
    ctx.fillRect(0, 0, SL.W, SL.H);
    panel(ctx, SL.W / 2 - 260, SL.H / 2 - 150, 520, 300, 18);
    glowText(ctx, 'PAUSED', SL.W / 2, SL.H / 2 - 104, 42, P.hud);
    SL.KEYS_HELP.forEach(function (row, i) {
      var y = SL.H / 2 - 52 + i * 30;
      U.text(ctx, row[0], SL.W / 2 - 36, y, '700 16px ' + FONT, P.ring, 'right');
      U.text(ctx, row[1], SL.W / 2 - 16, y, '500 16px ' + FONT,
        'rgba(234,244,255,0.92)', 'left');
    });
    glowText(ctx, 'P to resume', SL.W / 2, SL.H / 2 + 122, 17, P.hud);
  };

  /* End screens: delivered, or down in the valley. Same glass card,
     honest numbers, one clear way back into the air. */
  Hud.drawEndScreen = function (ctx, state) {
    ctx.fillStyle = state.won ? 'rgba(10,16,34,0.42)' : 'rgba(26,8,14,0.55)';
    ctx.fillRect(0, 0, SL.W, SL.H);
    var cx = SL.W / 2;
    panel(ctx, cx - 320, 132, 640, 456, 20);
    glowText(ctx, state.won ? 'DELIVERED' : 'DOWN IN THE VALLEY',
      cx, 196, 46, state.won ? '#7dffb0' : P.danger);
    U.text(ctx, state.endReason, cx, 240,
      '500 17px ' + FONT, 'rgba(234,244,255,0.92)');

    var rows = [
      ['Course', state.courseName],
      ['Rings flown', state.ringsDone + ' / ' + state.ringsTotal],
      ['Best combo', 'x' + state.bestCombo.toFixed(2)],
      ['Time', U.formatTime(state.elapsed)
        + '  (par ' + U.formatTime(state.parTime) + ')'],
      ['Hull remaining', Math.max(0, Math.round(state.hull)) + '%'],
      ['Fuel remaining', Math.max(0, Math.round(state.fuel)) + '%']
    ];
    rows.forEach(function (row, i) {
      var y = 292 + i * 36;
      U.text(ctx, row[0], cx - 210, y, '600 16px ' + FONT, P.hudDim, 'left');
      U.text(ctx, row[1], cx + 210, y, '700 17px ' + FONT, '#f4f7ff', 'right');
    });

    ctx.strokeStyle = 'rgba(95,240,255,0.4)';
    ctx.beginPath();
    ctx.moveTo(cx - 210, 508);
    ctx.lineTo(cx + 210, 508);
    ctx.stroke();
    U.text(ctx, 'SCORE', cx - 210, 538, '700 15px ' + FONT, P.hudDim, 'left');
    glowText(ctx, U.formatScore(state.score), cx + 210, 538, 32,
      P.ringHot, 'right');
    var pulse = 0.72 + 0.28 * Math.sin(state.time * 3);
    ctx.save();
    ctx.globalAlpha = pulse;
    glowText(ctx, 'ENTER TO FLY AGAIN', cx, 648, 24, P.ring);
    ctx.restore();
  };
})(window);
