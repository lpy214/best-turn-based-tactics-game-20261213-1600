// audio.js — every sound is synthesised with WebAudio; no audio files.
export class Sfx {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; } }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  tone(freq, dur = 0.12, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
    if (this.muted) return; const ctx = this.ensure(); if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ctx.destination); osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  noise(dur = 0.15, gain = 0.1, delay = 0) {
    if (this.muted) return; const ctx = this.ensure(); if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(ctx.destination); src.start(t0);
  }
  select() { this.tone(660, 0.06, 'triangle', 0.06); }
  move() { this.noise(0.08, 0.03); this.tone(220, 0.07, 'triangle', 0.04, 180); }
  swing() { this.noise(0.12, 0.07); }
  shoot() { this.tone(1200, 0.14, 'sawtooth', 0.05, 300); }
  hit() { this.noise(0.16, 0.14); this.tone(140, 0.16, 'square', 0.08, 70); }
  crit() { this.hit(); this.tone(880, 0.2, 'square', 0.07, 1320, 0.05); }
  miss() { this.tone(500, 0.14, 'sine', 0.06, 900); }
  heal() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.16, 'sine', 0.07, null, i * 0.07)); }
  nova() { this.noise(0.35, 0.16); this.tone(90, 0.35, 'sawtooth', 0.1, 40); }
  death() { this.tone(320, 0.4, 'triangle', 0.09, 60); }
  levelUp() { [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.08, null, i * 0.08)); }
  banner(enemy) { const base = enemy ? 196 : 392; this.tone(base, 0.22, 'triangle', 0.09); this.tone(base * 1.5, 0.3, 'triangle', 0.09, null, 0.12); }
  victory() { [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.09, null, i * 0.13)); }
  defeat() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.09, null, i * 0.16)); }
}
