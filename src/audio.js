(function (global) {
  "use strict";

  var ENV_FLOOR = 0.0001;

  function NoraAudioEngine() {
    this.ctx = null;
    this.masterGain = null;
    this.enabled = true;
    this.noiseBuffer = null;
  }

  NoraAudioEngine.prototype.init = function () {
    if (this.ctx) return this.ctx;
    var AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;

    var ctx = new AudioCtx();
    var master = ctx.createGain();
    master.gain.value = this.enabled ? 0.72 : 0.0;

    var limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2.0;
    limiter.knee.value = 4.0;
    limiter.ratio.value = 12.0;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.08;

    master.connect(limiter);
    limiter.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.noiseBuffer = this._createNoiseBuffer(ctx);
    return ctx;
  };

  NoraAudioEngine.prototype.unlock = function () {
    var ctx = this.init();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(function () {});
    }
  };

  NoraAudioEngine.prototype.setEnabled = function (enabled) {
    this.enabled = Boolean(enabled);
    if (this.masterGain && this.ctx) {
      var now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.72 : 0.0, now, 0.02);
    }
  };

  NoraAudioEngine.prototype._createNoiseBuffer = function (ctx) {
    var length = Math.floor(ctx.sampleRate * 0.12);
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  };

  NoraAudioEngine.prototype._woodTap = function (time, freq, gainVal, duration) {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    var ctx = this.ctx;

    var osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(90, freq * 0.58), time + duration);

    var filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(freq * 1.15, time);
    filter.Q.value = 2.6;

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(ENV_FLOOR, time);
    gain.gain.linearRampToValueAtTime(gainVal, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(ENV_FLOOR, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + duration + 0.01);

    if (this.noiseBuffer) {
      var noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      var nFilter = ctx.createBiquadFilter();
      nFilter.type = "bandpass";
      nFilter.frequency.setValueAtTime(1400, time);
      nFilter.Q.value = 1.8;

      var nGain = ctx.createGain();
      nGain.gain.setValueAtTime(ENV_FLOOR, time);
      nGain.gain.linearRampToValueAtTime(gainVal * 0.25, time + 0.002);
      nGain.gain.exponentialRampToValueAtTime(ENV_FLOOR, time + 0.025);

      noise.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(this.masterGain);

      noise.start(time);
      noise.stop(time + 0.03);
    }
  };

  NoraAudioEngine.prototype._marimbaNote = function (time, freq, gainVal, duration) {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    var ctx = this.ctx;

    var osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, time);

    var overtone = ctx.createOscillator();
    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(freq * 2, time);

    var overGain = ctx.createGain();
    overGain.gain.setValueAtTime(ENV_FLOOR, time);
    overGain.gain.linearRampToValueAtTime(gainVal * 0.16, time + 0.005);
    overGain.gain.exponentialRampToValueAtTime(ENV_FLOOR, time + duration * 0.35);

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(ENV_FLOOR, time);
    gain.gain.linearRampToValueAtTime(gainVal, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(ENV_FLOOR, time + duration);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    overtone.start(time);
    osc.stop(time + duration + 0.02);
    overtone.stop(time + duration + 0.02);
  };

  NoraAudioEngine.prototype.playDiceRoll = function () {
    this.unlock();
    if (!this.ctx || !this.enabled) return;
    var now = this.ctx.currentTime + 0.015;
    var offsets = [0.0, 0.075, 0.155, 0.255, 0.375];
    var freqs = [340, 420, 310, 460, 290];
    var gains = [0.16, 0.19, 0.15, 0.18, 0.24];
    for (var i = 0; i < offsets.length; i++) {
      this._woodTap(now + offsets[i], freqs[i], gains[i], 0.055);
    }
  };

  NoraAudioEngine.prototype.playStep = function (stepIndex) {
    this.unlock();
    if (!this.ctx || !this.enabled) return;
    var now = this.ctx.currentTime + 0.01;
    var pitch = 320 + Math.min(stepIndex || 0, 6) * 28;
    this._woodTap(now, pitch, 0.22, 0.065);
  };

  NoraAudioEngine.prototype.playCapture = function () {
    this.unlock();
    if (!this.ctx || !this.enabled) return;
    var now = this.ctx.currentTime + 0.01;
    // Playful 3-part wooden knock-out: impact clack -> rising pop -> soft settle tap in base
    this._woodTap(now, 410, 0.24, 0.065);
    this._woodTap(now + 0.08, 560, 0.20, 0.075);
    this._woodTap(now + 0.48, 230, 0.22, 0.095);
  };

  NoraAudioEngine.prototype.playSafeChime = function () {
    this.unlock();
    if (!this.ctx || !this.enabled) return;
    var now = this.ctx.currentTime + 0.02;
    this._marimbaNote(now, 523.25, 0.16, 0.32); // C5
    this._marimbaNote(now + 0.07, 659.25, 0.14, 0.38); // E5
  };

  NoraAudioEngine.prototype.playGoalChime = function () {
    this.unlock();
    if (!this.ctx || !this.enabled) return;
    var now = this.ctx.currentTime + 0.02;
    this._marimbaNote(now, 523.25, 0.18, 0.35); // C5
    this._marimbaNote(now + 0.08, 659.25, 0.18, 0.38); // E5
    this._marimbaNote(now + 0.16, 783.99, 0.20, 0.45); // G5
  };

  NoraAudioEngine.prototype.playWinFanfare = function () {
    this.unlock();
    if (!this.ctx || !this.enabled) return;
    var now = this.ctx.currentTime + 0.03;
    var notes = [523.25, 659.25, 783.99, 1046.50]; // C5 E5 G5 C6
    for (var i = 0; i < notes.length; i++) {
      this._marimbaNote(now + i * 0.12, notes[i], 0.22, 0.55);
    }
  };

  NoraAudioEngine.prototype.playSixSparkle = function () {
    this.unlock();
    if (!this.ctx || !this.enabled) return;
    var now = this.ctx.currentTime + 0.01;
    this._marimbaNote(now, 783.99, 0.13, 0.28); // G5
    this._marimbaNote(now + 0.075, 1046.50, 0.13, 0.34); // C6
  };

  NoraAudioEngine.prototype.playDieSwap = function () {
    this.unlock();
    if (!this.ctx || !this.enabled) return;
    var now = this.ctx.currentTime + 0.01;
    this._woodTap(now, 220, 0.09, 0.045);
  };

  NoraAudioEngine.prototype.playCandyPop = function () {
    this.unlock();
    if (!this.ctx || !this.enabled) return;
    var ctx = this.ctx;
    var now = ctx.currentTime + 0.01;
    var osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.065);

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(ENV_FLOOR, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(ENV_FLOOR, now + 0.085);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.095);
  };

  NoraAudioEngine.prototype.playCeramicClink = function () {
    this.unlock();
    if (!this.ctx || !this.enabled) return;
    var now = this.ctx.currentTime + 0.01;
    this._marimbaNote(now, 1320, 0.10, 0.14);
    this._marimbaNote(now + 0.018, 1980, 0.07, 0.12);
  };

  global.NoraAudio = new NoraAudioEngine();
})(window);
