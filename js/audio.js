/* =====================================================================
   WaveLab — Optional Web Audio API Sonifier
   Synthesizes one period of the currently displayed wave so users can
   hear the timbre difference between sine, square, saw, triangle, beats,
   and custom equations. Safely muted until toggled by the user.
   ===================================================================== */
(function (global) {
  'use strict';

  class WaveAudio {
    constructor() {
      this.ctx = null;
      this.gain = null;
      this.source = null;
      this.enabled = false;
      this.lastUpdate = 0;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        this.gain = this.ctx.createGain();
        this.gain.gain.value = 0.0;
        this.gain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return true;
    }

    toggle(sampleFn, baseFreqHz = 220) {
      if (this.enabled) {
        this.stop();
        return false;
      }
      if (!this.ensureContext()) return false;
      this.enabled = true;
      this.update(sampleFn, baseFreqHz, true);
      this.gain.gain.setTargetAtTime(0.14, this.ctx.currentTime, 0.04);
      return true;
    }

    stop() {
      this.enabled = false;
      if (this.gain && this.ctx) {
        this.gain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.03);
      }
      if (this.source) {
        try { this.source.stop(this.ctx.currentTime + 0.12); } catch {}
        this.source = null;
      }
    }

    update(sampleFn, baseFreqHz = 220, force = false) {
      if (!this.enabled || !this.ctx) return;
      const now = performance.now();
      if (!force && now - this.lastUpdate < 160) return;
      this.lastUpdate = now;

      // Sample 1024 points across the visible window as a looping wavetable
      const sr = this.ctx.sampleRate;
      const len = 2048;
      const buffer = this.ctx.createBuffer(1, len, sr);
      const data = buffer.getChannelData(0);

      let maxAbs = 0.0001;
      for (let i = 0; i < len; i++) {
        const x = (i / len) * 12 - 6;
        const val = sampleFn(x);
        const s = Number.isFinite(val) ? val : 0;
        data[i] = s;
        if (Math.abs(s) > maxAbs) maxAbs = Math.abs(s);
      }

      // Normalize + apply tiny crossfade taper at edges to avoid clicks
      const fade = 48;
      for (let i = 0; i < len; i++) {
        let env = 1;
        if (i < fade) env = i / fade;
        else if (i > len - fade) env = (len - i) / fade;
        data[i] = (data[i] / maxAbs) * env;
      }

      const nextSource = this.ctx.createBufferSource();
      nextSource.buffer = buffer;
      nextSource.loop = true;
      // Map pitch smoothly to audible range (130 Hz – 520 Hz)
      const desiredFreq = Math.max(130, Math.min(520, baseFreqHz));
      nextSource.playbackRate.value = (desiredFreq * len) / sr;
      nextSource.connect(this.gain);
      nextSource.start();

      if (this.source) {
        try { this.source.stop(); } catch {}
      }
      this.source = nextSource;
    }
  }

  global.WaveAudio = WaveAudio;
})(typeof window !== 'undefined' ? window : globalThis);
