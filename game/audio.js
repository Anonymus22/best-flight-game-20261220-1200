// ASHFALL BOMBER audio: every sound synthesized live with WebAudio.
// One job: engine, wind, water, fire crackle and radio blips. No files.
'use strict';
var AB = window.AB || (window.AB = {});

AB.Audio = {
  ctx: null, master: null, engineOsc: null, engineGain: null,
  windGain: null, fireGain: null, muted: false,

  start: function () {
    if (this.ctx) { if (this.ctx.resume) this.ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(ctx.destination);

    // Twin radial engines: two detuned saws through a low-pass growl.
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420; filter.Q.value = 2;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc = [];
    [0, 7].forEach(function (detune) {
      var o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = 58; o.detune.value = detune;
      o.connect(filter); o.start();
      AB.Audio.engineOsc.push(o);
    }, this);
    this.engineFilter = filter;

    // Looped noise buffer shared by wind and fire.
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    var wind = ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
    var windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    wind.connect(windFilter); windFilter.connect(this.windGain);
    this.windGain.connect(this.master); wind.start();

    var fire = ctx.createBufferSource(); fire.buffer = buf; fire.loop = true;
    fire.playbackRate.value = 0.37;
    var fireFilter = ctx.createBiquadFilter();
    fireFilter.type = 'lowpass'; fireFilter.frequency.value = 380;
    this.fireGain = ctx.createGain(); this.fireGain.gain.value = 0;
    fire.connect(fireFilter); fireFilter.connect(this.fireGain);
    this.fireGain.connect(this.master); fire.start();
  },

  // Called every frame with the plane state and nearest-fire heat 0..1.
  update: function (plane, heat, playing) {
    if (!this.ctx) return;
    var t = this.ctx.currentTime;
    var rpm = playing ? 52 + plane.throttle * 74 + plane.speed * 0.22 : 0;
    this.engineOsc.forEach(function (o) {
      o.frequency.setTargetAtTime(Math.max(30, rpm), t, 0.08);
    });
    this.engineFilter.frequency.setTargetAtTime(300 + plane.throttle * 700, t, 0.1);
    this.engineGain.gain.setTargetAtTime(playing ? 0.05 + plane.throttle * 0.11 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(playing ? Math.min(0.16, plane.speed * 0.0022) : 0, t, 0.15);
    this.fireGain.gain.setTargetAtTime(playing ? heat * 0.30 : 0, t, 0.2);
  },

  blip: function (freq, dur, type, vol) {
    if (!this.ctx) return;
    var ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.16, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(this.master);
    o.start(); o.stop(ctx.currentTime + dur + 0.02);
  },
  noiseBurst: function (dur, freq, vol) {
    if (!this.ctx) return;
    var ctx = this.ctx;
    var src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(); src.stop(ctx.currentTime + dur + 0.02);
  },

  drop: function () { this.noiseBurst(0.9, 900, 0.28); },
  splash: function () { this.noiseBurst(0.7, 1400, 0.22); this.blip(660, 0.18, 'sine', 0.10); },
  scoop: function () { this.noiseBurst(0.5, 2000, 0.12); },
  alarm: function () { this.blip(1180, 0.14, 'square', 0.07); },
  objective: function () { this.blip(784, 0.16, 'sine', 0.14); this.blip(1046, 0.22, 'sine', 0.12); },
  thud: function () { this.noiseBurst(0.35, 220, 0.4); },
  fanfare: function () {
    var notes = [523, 659, 784, 1046], self = this;
    notes.forEach(function (n, i) {
      setTimeout(function () { self.blip(n, 0.34, 'triangle', 0.18); }, i * 150);
    });
  },
  toggleMute: function () {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
    return this.muted;
  }
};
