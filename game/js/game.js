/* SKYLANTERN - game.js
 * One clear job: run the show. Owns state, input, flight physics,
 * ring judging, landing, screens and the main loop; delegates all
 * painting to Terrain / Aircraft / Hud and all sound to Audio.
 */
(function (global) {
  'use strict';

  var SL = global.SL;
  var U = SL.U;
  var P = SL.PALETTE;

  var canvas = document.getElementById('game');
  var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx) {
    var fallback = document.getElementById('fallback');
    if (fallback) fallback.hidden = false;
    return;
  }

  var shotName = U.shotMode();
  var shot = shotName ? SL.SHOTS[shotName] : null;

  /* ---- state -------------------------------------------------------- */

  var state = {
    scene: 'title',          // title | flight | paused | ended
    time: 0,
    courseIndex: 0,
    course: SL.COURSES[0],
    world: null,
    plane: null,
    score: 0,
    combo: 1,
    bestCombo: 1,
    ringsDone: 0,
    activeRing: 0,
    elapsed: 0,
    fuel: 100,
    hull: 100,
    message: '',
    subMessage: '',
    messageColour: P.ring,
    messageTimer: 0,
    warning: '',
    won: false,
    endReason: '',
    muted: false,
    boosting: false,
    target: null,
    trail: [],
    particles: [],
    scrapeCooldown: 0,
    stallBeepTimer: 0,
    shake: 0,
    shotMode: !!shot
  };

  function freshPlane(course) {
    return {
      x: 0, y: 460, z: 0,
      heading: 0, roll: 0, pitch: 0.02,
      speed: SL.FLIGHT.cruiseSpeed,
      throttle: 0.62,
      vy: 0,
      gear: true
    };
  }

  function resetCourse(index) {
    state.courseIndex = U.clamp(index, 0, SL.COURSES.length - 1);
    state.course = SL.COURSES[state.courseIndex];
    state.world = SL.Terrain.buildWorld(state.course);
    state.plane = freshPlane(state.course);
    state.score = 0;
    state.combo = 1;
    state.bestCombo = 1;
    state.ringsDone = 0;
    state.activeRing = 0;
    state.elapsed = 0;
    state.fuel = state.course.fuel;
    state.hull = 100;
    state.message = '';
    state.subMessage = '';
    state.messageTimer = 0;
    state.warning = '';
    state.won = false;
    state.endReason = '';
    state.trail = [];
    state.particles = [];
    state.scrapeCooldown = 0;
    state.shake = 0;
  }

  function announce(message, sub, colour) {
    state.message = message;
    state.subMessage = sub || '';
    state.messageColour = colour || P.ring;
    state.messageTimer = 2.4;
  }

  /* Screenshot scenes: pose the world exactly once, beautifully.
     Time then creeps so halos pulse but nothing drifts out of frame. */
  function setupShot() {
    resetCourse(0);
    state.time = shot.time;
    if (shot.scene === 'title') {
      state.scene = 'title';
      return;
    }
    state.scene = 'flight';
    var plane = state.plane;
    var ring = state.world.rings[0];
    plane.roll = shot.roll || 0;
    plane.pitch = shot.pitch || 0;
    plane.y = shot.altitude || 560;
    plane.speed = shot.speed || 100;
    plane.throttle = 0.68;
    state.elapsed = 42;
    state.score = 3250;
    state.combo = 1.75;
    state.bestCombo = 1.75;
    state.fuel = 76;

    if (shot.approach) {
      /* Low on final, close enough that the strip fills the lower
         frame as a big centred trapezoid: gear down, nose level. */
      state.ringsDone = state.world.rings.length;
      state.activeRing = state.world.rings.length;
      state.world.rings.forEach(function (r) { r.passed = true; });
      plane.x = 0;
      plane.z = state.world.runway.z - (shot.approachDistance || 400);
      plane.heading = 0;
      plane.gear = true;
      state.score = 14800;
      state.elapsed = 118;
      announce('', '');
      state.messageTimer = 0;
    } else {
      /* Gate ahead at the requested range, offset sideways and near
         eye level so it sits big and clear of the airframe. */
      plane.z = ring.z - (shot.ringDistance || 1200);
      plane.x = ring.x - (shot.ringOffsetX || 0);
      ring.y = plane.y - (shotName === 'ring' ? 6 : 10);
      if (shotName === 'chase') {
        plane.x = -180;
        ring.x = 80;
      }
    }
  }

  /* ---- input -------------------------------------------------------- */

  var keys = {};
  var mouse = { down: false, x: SL.W / 2, y: SL.H / 2 };

  function startFlight() {
    SL.Audio.start();
    SL.Audio.click();
    resetCourse(state.courseIndex);
    state.scene = 'flight';
    announce(state.course.name, state.course.tagline, P.ring);
  }

  function onKeyDown(event) {
    var code = event.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
        .indexOf(code) >= 0) {
      event.preventDefault();
    }
    if (event.repeat) { keys[code] = true; return; }
    keys[code] = true;
    SL.Audio.start();

    if (code === 'KeyM') {
      state.muted = SL.Audio.toggleMute();
      return;
    }
    if (shot) return;   // screenshot scenes ignore gameplay keys

    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
      var index = Number(code.slice(-1)) - 1;
      if (state.scene === 'title' || state.scene === 'ended') {
        resetCourse(index);
        state.scene = 'title';
        SL.Audio.click();
      }
      return;
    }
    if (code === 'Enter' || code === 'NumpadEnter') {
      if (state.scene === 'title' || state.scene === 'ended') startFlight();
      return;
    }
    if (code === 'KeyP' || code === 'Escape') {
      if (state.scene === 'flight') state.scene = 'paused';
      else if (state.scene === 'paused') state.scene = 'flight';
    }
  }

  function onKeyUp(event) {
    keys[event.code] = false;
  }

  function canvasPoint(event) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * SL.W / rect.width,
      y: (event.clientY - rect.top) * SL.H / rect.height
    };
  }

  function onPointerDown(event) {
    SL.Audio.start();
    var point = canvasPoint(event);
    mouse.down = true;
    mouse.x = point.x;
    mouse.y = point.y;
    if (shot) return;
    if (state.scene === 'title') {
      /* Clicking a course card selects it; anywhere else, fly. */
      var cardY = 508;
      if (point.y > cardY && point.y < cardY + 104) {
        var cardW = 300;
        var gap = 26;
        var x0 = SL.W / 2 - (cardW * 3 + gap * 2) / 2;
        for (var i = 0; i < 3; i++) {
          var x = x0 + i * (cardW + gap);
          if (point.x > x && point.x < x + cardW) {
            if (state.courseIndex === i) { startFlight(); }
            else { resetCourse(i); state.scene = 'title'; SL.Audio.click(); }
            return;
          }
        }
      }
      startFlight();
    } else if (state.scene === 'ended') {
      startFlight();
    } else if (state.scene === 'paused') {
      state.scene = 'flight';
    }
  }

  function onPointerMove(event) {
    var point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
  }

  function onPointerUp() {
    mouse.down = false;
  }

  global.addEventListener('keydown', onKeyDown);
  global.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  global.addEventListener('pointerup', onPointerUp);

  /* ---- flight model ------------------------------------------------- */

  function readControls() {
    var rollInput = 0;
    var pitchInput = 0;
    if (keys.KeyA || keys.ArrowLeft) rollInput -= 1;
    if (keys.KeyD || keys.ArrowRight) rollInput += 1;
    if (keys.KeyW || keys.ArrowUp) pitchInput -= 1;    // nose down
    if (keys.KeyS || keys.ArrowDown) pitchInput += 1;  // nose up
    if (mouse.down && state.scene === 'flight') {
      rollInput += U.clamp((mouse.x - SL.W / 2) / 330, -1, 1);
      pitchInput += U.clamp((mouse.y - SL.H / 2) / 260, -1, 1);
    }
    return {
      roll: U.clamp(rollInput, -1, 1),
      pitch: U.clamp(pitchInput, -1, 1),
      throttleUp: !!(keys.ShiftLeft || keys.ShiftRight || keys.KeyR),
      throttleDown: !!(keys.ControlLeft || keys.ControlRight || keys.KeyF),
      boost: !!keys.Space
    };
  }

  function burst(x, y, colour, count) {
    for (var i = 0; i < count; i++) {
      var angle = Math.random() * Math.PI * 2;
      var speed = 40 + Math.random() * 190;
      state.particles.push({
        x: x, y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        life: 0.9 + Math.random() * 0.5,
        age: 0,
        colour: colour,
        size: 2 + Math.random() * 3.4
      });
    }
  }

  function endFlight(won, reason) {
    state.scene = 'ended';
    state.won = won;
    state.endReason = reason;
    if (won) {
      var timeBonus = Math.max(0, state.course.parTime - state.elapsed)
        * SL.SCORE.timeBonusPerSecond;
      state.score += Math.round(timeBonus);
      SL.Audio.fanfare();
    } else {
      SL.Audio.crash();
      state.shake = 14;
    }
  }

  function judgeRing(ring, plane) {
    var dx = plane.x - ring.x;
    var dy = plane.y - ring.y;
    var offset = Math.hypot(dx, dy);
    if (offset <= ring.radius) {
      ring.passed = true;
      state.ringsDone++;
      var centring = 1 - offset / ring.radius;
      var gained = Math.round(
        (SL.SCORE.ringBase + SL.SCORE.ringCentreBonus * centring)
        * state.combo);
      state.score += gained;
      var label = centring > 0.82 ? 'DEAD CENTRE'
        : (centring > 0.5 ? 'CLEAN GATE' : 'THROUGH');
      announce(label + '  +' + U.formatScore(gained),
        state.ringsDone + ' of ' + state.world.rings.length + ' rings',
        P.ringHot);
      SL.Audio.ringChime(state.combo);
      burst(SL.W / 2, SL.H / 2 - 40, P.ring, 26);
      state.combo = Math.min(SL.SCORE.comboMax,
        state.combo + SL.SCORE.comboStep);
      state.bestCombo = Math.max(state.bestCombo, state.combo);
    } else {
      ring.missed = true;
      state.combo = 1;
      announce('GATE MISSED', 'The next lantern is already lit.', '#c9d4ea');
      SL.Audio.missTone();
    }
    state.activeRing++;
    if (state.activeRing >= state.world.rings.length) {
      announce('ALL GATES FLOWN', 'Bring her home to the lakeside strip.',
        '#7dffb0');
    }
  }

  function updateFlight(dt) {
    var plane = state.plane;
    var course = state.course;
    var controls = readControls();
    var prevZ = plane.z;

    /* Attitude: inputs ask, the airframe answers with lag. */
    var targetRoll = controls.roll * SL.FLIGHT.maxRoll;
    var targetPitch = controls.pitch * SL.FLIGHT.maxPitch;
    plane.roll = U.damp(plane.roll, targetRoll, 3.4, dt);
    plane.pitch = U.damp(plane.pitch, targetPitch, 2.8, dt);

    if (controls.throttleUp) plane.throttle += dt * 0.55;
    if (controls.throttleDown) plane.throttle -= dt * 0.55;
    plane.throttle = U.clamp(plane.throttle, 0, 1);
    state.boosting = controls.boost && state.fuel > 0;

    /* Speed chases throttle, trades against pitch, boost shoves. */
    var targetSpeed = U.lerp(SL.FLIGHT.minSpeed, SL.FLIGHT.maxSpeed,
      plane.throttle);
    if (state.boosting) targetSpeed = SL.FLIGHT.boostSpeed;
    targetSpeed -= plane.pitch * 46;
    plane.speed = U.damp(plane.speed, targetSpeed, 0.55, dt);

    /* Heading follows bank; gusts shove the nose on harder courses. */
    plane.heading += (plane.roll / SL.FLIGHT.maxRoll)
      * SL.FLIGHT.turnRate * dt;
    var gust = Math.sin(state.time * 0.9 + plane.z * 0.001)
      * course.wind * 0.05;
    plane.heading = U.wrapAngle(plane.heading + gust * dt);
    /* Soft wall: the valley itself turns you back toward the strip. */
    if (Math.abs(plane.x) > SL.WORLD.valleyHalfWidth) {
      plane.heading = U.damp(plane.heading,
        plane.x > 0 ? -0.5 : 0.5, 0.7, dt);
    }

    var metresPerSecond = plane.speed * 0.514;
    plane.x += Math.sin(plane.heading) * metresPerSecond * dt;
    plane.z += Math.cos(plane.heading) * metresPerSecond * dt;

    /* Vertical: pitch climbs, low speed sinks, stall drops the nose. */
    var stalled = plane.speed < SL.FLIGHT.stallSpeed + 8;
    plane.vy = plane.pitch * 58
      + (plane.speed - 78) * 0.10
      - (stalled ? 17 : 0);
    plane.y += plane.vy * dt;
    plane.y = Math.min(plane.y, SL.FLIGHT.ceiling);
    plane.gear = plane.y < 420 || state.activeRing >= state.world.rings.length;

    state.elapsed += dt;
    state.fuel -= dt * (0.16 + plane.throttle * SL.FLIGHT.fuelBurn
      + (state.boosting ? SL.FLIGHT.boostBurn : 0));
    if (state.fuel <= 0) {
      state.fuel = 0;
      plane.throttle = Math.min(plane.throttle, 0.12);
    }

    /* Warnings the pilot actually needs. */
    state.warning = '';
    if (stalled) state.warning = 'STALL';
    else if (state.fuel <= 0) state.warning = 'FUEL EMPTY - GLIDE HOME';
    else if (state.fuel < 15) state.warning = 'LOW FUEL';
    else if (plane.y - SL.Terrain.groundHeight(state.world, plane.x, plane.z) < 90
        && state.activeRing < state.world.rings.length) {
      state.warning = 'TERRAIN';
    }
    if (stalled) {
      state.stallBeepTimer -= dt;
      if (state.stallBeepTimer <= 0) {
        SL.Audio.stallWarning();
        state.stallBeepTimer = 0.85;
      }
    }

    /* Ring judging on the crossing frame. */
    var ring = state.world.rings[state.activeRing];
    if (ring && prevZ < ring.z && plane.z >= ring.z) {
      judgeRing(ring, plane);
    }

    updateGroundContact(dt);
    SL.Audio.update(plane.throttle, plane.speed, state.boosting, true);
  }

  function updateGroundContact(dt) {
    var plane = state.plane;
    var world = state.world;
    var rw = world.runway;
    state.scrapeCooldown = Math.max(0, state.scrapeCooldown - dt);

    var onStrip = Math.abs(plane.x - rw.x) < rw.width / 2 + 8
      && plane.z > rw.z - 40 && plane.z < rw.z + rw.length;
    var ground = onStrip ? rw.altitude
      : SL.Terrain.groundHeight(world, plane.x, plane.z);
    var clearance = plane.y - ground;

    if (clearance > 10) return;

    if (onStrip && state.activeRing >= world.rings.length) {
      var gentle = plane.vy > -13 && plane.speed < 118
        && Math.abs(U.wrapAngle(plane.heading)) < 0.42;
      if (gentle) {
        var soft = U.clamp(1 - Math.abs(plane.vy) / 13, 0, 1);
        state.score += SL.SCORE.landingBase
          + Math.round(SL.SCORE.landingSoft * soft);
        SL.Audio.touchdown();
        burst(SL.W / 2, SL.H - 150, '#7dffb0', 34);
        endFlight(true, soft > 0.65
          ? 'A greaser of a landing. The lanterns are lit.'
          : 'Down safe on the lakeside strip, cargo intact.');
      } else {
        state.hull -= 46;
        plane.y = ground + 64;
        plane.pitch = Math.max(plane.pitch, 0.12);
        state.shake = 9;
        SL.Audio.scrape();
        announce('HARD ARRIVAL', 'Too fast or too steep - go around!',
          P.danger);
        if (state.hull <= 0) {
          endFlight(false, 'The gear folded on the strip.');
        }
      }
      return;
    }

    if (onStrip) {
      /* Landing early: bounce back into the circuit, gates first. */
      plane.y = ground + 90;
      plane.pitch = 0.3;
      announce('NOT YET', 'Fly every gate before you land.', P.hud);
      return;
    }

    /* Valley floor or wall. A shallow graze costs hull; a real
       arrival ends the run. */
    if (plane.vy < -16 || plane.speed > 150 || clearance < -6) {
      endFlight(false, 'The valley caught up with you at '
        + Math.round(plane.speed) + ' knots.');
      return;
    }
    if (state.scrapeCooldown <= 0) {
      state.hull -= 24;
      state.score = Math.max(0, state.score - SL.SCORE.scrapePenalty);
      state.combo = 1;
      state.scrapeCooldown = SL.FLIGHT.hullGrace;
      state.shake = 8;
      SL.Audio.scrape();
      announce('SCRAPED THE VALLEY', 'Hull ' + Math.max(0, Math.round(state.hull)) + '%',
        P.danger);
      if (state.hull <= 0) {
        endFlight(false, 'One scrape too many; the airframe gave up.');
        return;
      }
    }
    plane.y = ground + 42;
    plane.pitch = Math.max(plane.pitch, 0.18);
  }

  /* ---- rendering ---------------------------------------------------- */

  function camera() {
    var plane = state.plane;
    return {
      x: plane.x,
      y: plane.y + 16,
      z: plane.z - 58,
      heading: plane.heading,
      pitch: plane.pitch
    };
  }

  function planeScreenPos() {
    var plane = state.plane;
    return {
      x: SL.W / 2 - plane.roll * 46,
      y: SL.H * 0.70 - plane.pitch * 66
    };
  }

  function drawParticles(dt) {
    state.particles = state.particles.filter(function (p) {
      p.age += dt;
      if (p.age >= p.life) return false;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 130 * dt;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - p.age / p.life;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    });
  }

  /* The flying scene, shared by play and the chase/ring/runway shots.
     World rolls gently against the bank; the plane rolls fully. */
  function drawFlightScene(dt) {
    var plane = state.plane;
    var cam = camera();
    var shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    var shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;

    ctx.save();
    ctx.translate(SL.W / 2 + shakeX, SL.H / 2 + shakeY);
    ctx.rotate(-plane.roll * 0.42);
    ctx.scale(1.06, 1.06);
    ctx.translate(-SL.W / 2, -SL.H / 2);

    SL.Terrain.drawSky(ctx, cam, state.time);
    SL.Terrain.drawMountains(ctx, cam);
    SL.Terrain.drawClouds(ctx, cam, state.world, state.time, false);
    SL.Terrain.drawGround(ctx, cam, state.world, state.time);
    SL.Terrain.drawRunway(ctx, cam, state.world, state.time);

    /* Gates far to near so the active one paints last and brightest. */
    var rings = state.world.rings;
    for (var i = rings.length - 1; i >= 0; i--) {
      if (rings[i].z < plane.z - 80) continue;
      SL.Terrain.drawRing(ctx, cam, rings[i],
        i === state.activeRing, state.time);
    }
    SL.Terrain.drawClouds(ctx, cam, state.world, state.time, true);
    ctx.restore();

    /* Target marker for the HUD arrow (unrotated screen space). */
    state.target = null;
    var active = rings[state.activeRing];
    if (active) {
      var p = SL.Terrain.project(cam, active.x, active.y, active.z);
      if (p) {
        state.target = {
          x: p.x, y: p.y,
          distance: Math.max(0, active.z - plane.z)
        };
      }
    } else {
      var rw = state.world.runway;
      var rp = SL.Terrain.project(cam, rw.x, rw.altitude + 30, rw.z + 200);
      if (rp) {
        state.target = {
          x: rp.x, y: rp.y,
          distance: Math.max(0, rw.z - plane.z)
        };
      }
    }

    /* Contrails remember the last second of screen positions. In the
       runway shot the aircraft is framed up-left so the centred strip,
       its threshold bars and centreline are not hidden behind it. */
    var pos = planeScreenPos();
    if (shotName === 'runway') {
      pos.x -= 104;
      pos.y -= 72;
    }
    if (!shot) {
      state.trail.unshift({ x: pos.x, y: pos.y });
      if (state.trail.length > 42) state.trail.pop();
    } else if (state.trail.length === 0) {
      for (var t = 0; t < 42; t++) {
        state.trail.push({
          x: pos.x + Math.sin(t * 0.22) * 9 + t * plane.roll * 3.2,
          y: pos.y + t * 2.6
        });
      }
    }
    var contrailStrength = U.clamp((plane.speed - 86) / 70, 0, 1)
      + (state.boosting ? 0.5 : 0);
    SL.Aircraft.drawContrails(ctx, state.trail, plane.roll, 0.92,
      Math.min(1, contrailStrength));

    /* Ground shadow when low, so height reads at a glance. */
    var ground = SL.Terrain.groundHeight(state.world, plane.x, plane.z + 120);
    var heightAbove = plane.y - ground;
    if (heightAbove < 340) {
      var sp = SL.Terrain.project(cam, plane.x, ground + 2, plane.z + 130);
      if (sp) {
        SL.Aircraft.drawShadow(ctx, sp.x, sp.y,
          U.clamp(1.15 - heightAbove / 420, 0.4, 1.1),
          U.clamp(0.42 - heightAbove / 1100, 0.08, 0.42));
      }
    }

    SL.Aircraft.draw(ctx, pos.x, pos.y, 0.94, {
      roll: plane.roll,
      pitch: plane.pitch,
      throttle: plane.throttle,
      gear: plane.gear,
      time: state.time,
      rudder: plane.roll,
      flap: plane.speed < 80 ? 1 : 0
    });

    drawParticles(dt);
    SL.Terrain.drawVignette(ctx, 1);
  }

  function hudState() {
    var plane = state.plane;
    return {
      heading: plane.heading,
      roll: plane.roll,
      pitch: plane.pitch,
      speed: plane.speed,
      altitude: plane.y,
      throttle: plane.throttle,
      fuel: state.fuel,
      hull: state.hull,
      boosting: state.boosting,
      score: state.score,
      combo: state.combo,
      ringsDone: state.ringsDone,
      ringsTotal: state.world.rings.length,
      elapsed: state.elapsed,
      parTime: state.course.parTime,
      courseName: state.course.name,
      target: state.target,
      message: state.message,
      subMessage: state.subMessage,
      messageColour: state.messageColour,
      messageTimer: state.messageTimer,
      warning: state.warning,
      time: state.time,
      muted: state.muted
    };
  }

  /* Title scene: the plane parked frame-left on the apron, sun low
     centre-right, ridges layered behind, cloud bank overhead. The
     camera sits near the strip so title and landing share a place. */
  function drawTitleScene() {
    var rw = state.world.runway;
    var cam = {
      x: 210, y: 300, z: rw.z - 2100,
      heading: -0.06, pitch: 0.03
    };
    SL.Terrain.drawSky(ctx, cam, state.time);
    SL.Terrain.drawMountains(ctx, cam);
    SL.Terrain.drawClouds(ctx, cam, state.world, state.time, false);
    SL.Terrain.drawGround(ctx, cam, state.world, state.time);
    SL.Terrain.drawRunway(ctx, cam, state.world, state.time);

    /* Apron slab under the hero plane. */
    ctx.save();
    var apron = ctx.createLinearGradient(0, 520, 0, 720);
    apron.addColorStop(0, 'rgba(84,82,92,0)');
    apron.addColorStop(0.35, 'rgba(84,82,92,0.32)');
    apron.addColorStop(1, 'rgba(52,52,70,0.58)');
    ctx.fillStyle = apron;
    ctx.fillRect(0, 500, SL.W, 220);
    ctx.restore();

    SL.Aircraft.drawParked(ctx, 292, 404, 1.28, state.time);

    /* A lantern on a post beside the plane: the namesake. */
    var lx = 548;
    var ly = 470;
    ctx.strokeStyle = '#2c2f42';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(lx, ly + 92);
    ctx.lineTo(lx, ly - 34);
    ctx.lineTo(lx + 30, ly - 34);
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = P.ring;
    ctx.shadowBlur = 34 + Math.sin(state.time * 2.6) * 9;
    var lamp = ctx.createRadialGradient(lx + 30, ly - 16, 2, lx + 30, ly - 16, 30);
    lamp.addColorStop(0, '#fff6dc');
    lamp.addColorStop(0.55, P.ring);
    lamp.addColorStop(1, 'rgba(255,150,60,0.25)');
    ctx.fillStyle = lamp;
    U.roundRect(ctx, lx + 17, ly - 32, 26, 34, 9);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(60,36,18,0.9)';
    ctx.lineWidth = 2;
    U.roundRect(ctx, lx + 17, ly - 32, 26, 34, 9);
    ctx.stroke();

    SL.Terrain.drawVignette(ctx, 0.9);
    SL.Hud.drawTitleScreen(ctx, {
      time: state.time,
      courseIndex: state.courseIndex
    });
  }

  function drawEndedScene(dt) {
    drawFlightScene(dt);
    SL.Hud.drawEndScreen(ctx, {
      won: state.won,
      endReason: state.endReason,
      courseName: state.course.name,
      ringsDone: state.ringsDone,
      ringsTotal: state.world.rings.length,
      bestCombo: state.bestCombo,
      elapsed: state.elapsed,
      parTime: state.course.parTime,
      hull: state.hull,
      fuel: state.fuel,
      score: state.score,
      time: state.time
    });
  }

  /* ---- main loop ------------------------------------------------------ */

  var lastStamp = null;

  function frame(stamp) {
    global.requestAnimationFrame(frame);
    if (lastStamp == null) lastStamp = stamp;
    var dt = Math.min(0.05, (stamp - lastStamp) / 1000);
    lastStamp = stamp;
    if (dt <= 0) dt = 0.016;

    if (shot) {
      /* Frozen pose, slow pulse: halos breathe, nothing moves house. */
      state.time += dt * 0.35;
      if (state.scene === 'title') {
        drawTitleScene();
      } else {
        drawFlightScene(0);
        SL.Hud.drawFlight(ctx, hudState());
      }
      return;
    }

    state.shake = Math.max(0, state.shake - dt * 26);
    state.messageTimer = Math.max(0, state.messageTimer - dt);

    if (state.scene === 'title') {
      state.time += dt;
      drawTitleScene();
      SL.Audio.update(0.16, 0, false, false);
    } else if (state.scene === 'flight') {
      state.time += dt;
      updateFlight(dt);
      drawFlightScene(dt);
      SL.Hud.drawFlight(ctx, hudState());
    } else if (state.scene === 'paused') {
      drawFlightScene(0);
      SL.Hud.drawFlight(ctx, hudState());
      SL.Hud.drawPause(ctx);
      SL.Audio.update(0, 0, false, false);
    } else if (state.scene === 'ended') {
      state.time += dt;
      drawEndedScene(dt);
      SL.Audio.update(0, 0, false, false);
    }
  }

  /* Boot: screenshot pose if asked, otherwise the title apron. */
  if (shot) {
    setupShot();
  } else {
    resetCourse(0);
    state.scene = 'title';
  }
  global.requestAnimationFrame(frame);
})(window);
