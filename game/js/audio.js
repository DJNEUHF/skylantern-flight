/* SKYLANTERN - audio.js
 * One clear job: sound, all synthesised with WebAudio. A puttering
 * engine whose pitch follows the throttle, wind that rises with speed,
 * and small musical rewards for rings, landings and mistakes.
 * Nothing starts until the first user gesture, as browsers require.
 */
(function (global) {
  'use strict';

  var SL = global.SL;
  var AudioSys = SL.Audio = {};

  var ctx = null;
  var master = null;
  var engineOsc = null;
  var engineOsc2 = null;
  var engineGain = null;
  var engineFilter = null;
  var windGain = null;
  var windFilter = null;
  var muted = false;
  var started = false;

  AudioSys.isMuted = function () { return muted; };
  AudioSys.isStarted = function () { return started; };

  function makeNoiseBuffer(seconds) {
    var length = Math.floor(ctx.sampleRate * seconds);
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /* Build the graph once: engine putter + wind bed through a master
     gain. Safe to call on every input; only the first call works. */
  AudioSys.start = function () {
    if (started) {
      if (ctx && ctx.state === 'suspended') ctx.resume();
      return;
    }
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
    } catch (err) {
      return;
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);

    /* Engine: two detuned saws through a low-pass, chopped by a slow
       amplitude wobble so it putters like a flat-four at idle. */
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineFilter.Q.value = 2.2;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    engineFilter.connect(engineGain);
    engineGain.connect(master);

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 58;
    engineOsc.connect(engineFilter);
    engineOsc.start();

    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 29;
    var subGain = ctx.createGain();
    subGain.gain.value = 0.55;
    engineOsc2.connect(subGain);
    subGain.connect(engineFilter);
    engineOsc2.start();

    var putter = ctx.createOscillator();
    putter.type = 'sine';
    putter.frequency.value = 11;
    var putterGain = ctx.createGain();
    putterGain.gain.value = 90;
    putter.connect(putterGain);
    putterGain.connect(engineFilter.frequency);
    putter.start();

    /* Wind: looped noise, band-passed, gain follows airspeed. */
    var wind = ctx.createBufferSource();
    wind.buffer = makeNoiseBuffer(2.5);
    wind.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 640;
    windFilter.Q.value = 0.55;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    wind.start();

    started = true;
  };

  /* Called every frame while flying: throttle drives engine pitch and
     growl, speed drives the wind. Smooth ramps avoid zipper noise. */
  AudioSys.update = function (throttle, speed, boosting, flying) {
    if (!started || !ctx) return;
    var t = ctx.currentTime;
    var rpm = flying ? (0.35 + throttle * 0.85 + (boosting ? 0.22 : 0)) : 0.22;
    engineOsc.frequency.setTargetAtTime(46 + rpm * 74, t, 0.09);
    engineOsc2.frequency.setTargetAtTime(23 + rpm * 37, t, 0.09);
    engineFilter.frequency.setTargetAtTime(320 + rpm * 760, t, 0.12);
    engineGain.gain.setTargetAtTime(flying ? 0.055 + throttle * 0.05 : 0.028, t, 0.15);
    var windLevel = flying ? Math.min(0.14, Math.max(0, (speed - 55)) * 0.0011) : 0;
    windGain.gain.setTargetAtTime(windLevel, t, 0.25);
    windFilter.frequency.setTargetAtTime(480 + speed * 4.2, t, 0.3);
  };

  AudioSys.setMuted = function (value) {
    muted = !!value;
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.03);
    }
    return muted;
  };

  AudioSys.toggleMute = function () {
    return AudioSys.setMuted(!muted);
  };

  /* One soft sine/triangle note with a gentle envelope. */
  function note(freq, delay, duration, volume, type) {
    if (!started || !ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume || 0.16, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  /* Ring cleared: a bright two-note chime that climbs with the combo,
     so a clean streak literally sounds higher. */
  AudioSys.ringChime = function (combo) {
    var step = Math.min(8, Math.floor((combo - 1) * 4));
    var base = 659.25 * Math.pow(2, step / 12);      // E5 upward
    note(base, 0, 0.5, 0.17, 'sine');
    note(base * 1.5, 0.07, 0.65, 0.15, 'sine');
    note(base * 2, 0.14, 0.8, 0.08, 'triangle');
  };

  AudioSys.missTone = function () {
    note(220, 0, 0.32, 0.10, 'triangle');
    note(174.61, 0.12, 0.42, 0.10, 'triangle');
  };

  /* Scraping the valley wall: filtered noise thump. */
  AudioSys.scrape = function () {
    if (!started || !ctx) return;
    var src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(0.35);
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    var gain = ctx.createGain();
    var t = ctx.currentTime;
    gain.gain.setValueAtTime(0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
    note(73.42, 0, 0.4, 0.16, 'sine');
  };

  AudioSys.crash = function () {
    if (!started || !ctx) return;
    var src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(0.9);
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.85);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.4, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
    note(49, 0, 1.1, 0.22, 'sine');
  };

  /* Touchdown chirp, then the little delivered fanfare. */
  AudioSys.touchdown = function () {
    note(523.25, 0, 0.22, 0.12, 'triangle');
    note(659.25, 0.1, 0.3, 0.12, 'triangle');
  };

  AudioSys.fanfare = function () {
    [523.25, 659.25, 783.99, 1046.5].forEach(function (freq, i) {
      note(freq, i * 0.13, 0.85, 0.15, 'triangle');
      note(freq / 2, i * 0.13, 0.85, 0.06, 'sine');
    });
  };

  AudioSys.click = function () {
    note(880, 0, 0.08, 0.07, 'triangle');
  };

  AudioSys.stallWarning = function () {
    note(1174.66, 0, 0.12, 0.055, 'square');
    note(1174.66, 0.16, 0.12, 0.055, 'square');
  };
})(window);
