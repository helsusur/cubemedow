// Procedural audio: an original generative soundtrack (pads, bass, arpeggio, horn-like lead, drums)
// that changes with the mood (day / night / cave / ember) plus synthesized sound effects. No audio files.
const Sound = {
  ctx: null, master: null, musicGain: null, sfxGain: null, reverb: null, noiseBuf: null,
  mood: 'day', on: true, volume: 0.6, step: 0, nextT: 0, timer: null,

  start() {
    if (this.ctx) { try { this.ctx.resume(); } catch (e) {} return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(ctx.destination);
    this.musicGain = ctx.createGain(); this.musicGain.gain.value = this.on ? 0.55 : 0;
    this.sfxGain = ctx.createGain(); this.sfxGain.gain.value = 0.9; this.sfxGain.connect(this.master);
    // reverb impulse
    const len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.reverb = ctx.createConvolver(); this.reverb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.55;
    this.musicGain.connect(this.master); this.musicGain.connect(this.reverb); this.reverb.connect(wet); wet.connect(this.master);
    // noise buffer
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.nextT = ctx.currentTime + 0.3;
    this.timer = setInterval(() => this.tick(), 150);
  },

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; },
  toggleMusic() { this.on = !this.on; if (this.musicGain) this.musicGain.gain.value = this.on ? 0.55 : 0; return this.on; },
  setMood(m) { this.mood = m; },

  // ---- music ----
  PROG: {
    day:   { tempo: 76, base: 110, chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], roots: [0, -4, 3, -2], arp: true, lead: true, drums: 1 },
    night: { tempo: 54, base: 110, chords: [[0, 3, 7], [-5, -2, 2], [-4, 0, 3], [-7, -4, 0]], roots: [0, -5, -4, -7], arp: false, lead: true, drums: 0 },
    cave:  { tempo: 44, base: 82.4, chords: [[0, 7], [0, 5], [0, 7], [-2, 5]], roots: [0, 0, 0, -2], arp: false, lead: false, drums: 0 },
    ember: { tempo: 92, base: 98, chords: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 1, 5]], roots: [0, 1, 0, -2], arp: true, lead: true, drums: 2 },
  },
  hz(base, semis) { return base * Math.pow(2, semis / 12); },

  tick() {
    const ctx = this.ctx; if (!ctx) return;
    const P = this.PROG[this.mood] || this.PROG.day;
    const dur = 60 / P.tempo / 2;      // eighth note
    while (this.nextT < ctx.currentTime + 0.6) {
      if (this.on) this.playStep(this.step, this.nextT, dur, P);
      this.nextT += dur; this.step++;
    }
  },

  voice(type, freq, t, dur, vol, atk, rel, lp) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + atk);
    g.gain.setValueAtTime(vol, t + Math.max(atk, dur - rel)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    let node = o;
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); node = f; }
    node.connect(g); g.connect(this.musicGain);
    o.start(t); o.stop(t + dur + 0.1);
  },

  playStep(s, t, dur, P) {
    const bar = Math.floor(s / 8) % 4, e = s % 8, chord = P.chords[bar], root = P.roots[bar], base = P.base;
    const barDur = dur * 8;
    if (e === 0) {
      chord.forEach((n, i) => {
        this.voice('sawtooth', this.hz(base, n) * (i % 2 ? 1.003 : 0.997), t, barDur, 0.035, 0.9, 1.4, 650);
        this.voice('sine', this.hz(base, n + 12), t, barDur, 0.03, 1.2, 1.4, 1200);
      });
      this.voice('sine', this.hz(base, root - 12), t, barDur, 0.16, 0.05, 0.8, 300);
    }
    if (P.drums && (e === 0 || (P.drums > 1 && e === 4))) this.kick(t, e === 0 ? 0.5 : 0.3);
    if (P.drums > 1 && e % 2 === 1) this.hat(t, 0.05);
    if (P.drums && bar === 3 && e === 6) this.hat(t, 0.1);
    if (P.arp) {
      const seq = [0, 1, 2, 1, 2, 1, 0, 1], idx = seq[e] % chord.length;
      this.voice('triangle', this.hz(base, chord[idx] + 24), t, dur * 0.9, 0.04, 0.01, 0.2, 2400);
    }
    if (P.lead && (e === 0 || e === 4) && ((bar + (e ? 1 : 0)) % 2 === 0)) {
      const n = chord[(bar + e) % chord.length] + 12 + (bar === 2 ? 12 : 0);
      this.voice('sawtooth', this.hz(base, n), t, dur * 4, 0.035, 0.35, 0.8, 1300);
      this.voice('sine', this.hz(base, n - 12), t, dur * 4, 0.05, 0.35, 0.8, 900);
    }
    if (this.mood === 'cave' && Math.random() < 0.08) this.voice('sine', this.hz(base, chord[0] + 36 + ((Math.random() * 3) | 0) * 2), t, 1.8, 0.03, 0.02, 1.6, 3000);
  },

  kick(t, vol) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.28);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g); g.connect(this.musicGain); o.start(t); o.stop(t + 0.5);
  },
  hat(t, vol) { this.noise(t, 0.05, vol, 7000, 'highpass', this.musicGain); },

  noise(t, dur, vol, freq, type, dest) {
    const ctx = this.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noiseBuf; f.type = type || 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || this.sfxGain); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  },
  tone(freq, dur, type, vol, slideTo) {
    const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxGain); o.start(t); o.stop(t + dur + 0.02);
  },

  // ---- sound effects ----
  sfx(name) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'break': this.noise(t, 0.16, 0.5, 900, 'lowpass'); this.tone(120, 0.12, 'square', 0.12, 60); break;
      case 'place': this.noise(t, 0.08, 0.35, 1600, 'lowpass'); this.tone(220, 0.08, 'triangle', 0.15, 160); break;
      case 'step': this.noise(t, 0.05, 0.12, 500, 'lowpass'); break;
      case 'hit': this.noise(t, 0.1, 0.5, 2200, 'bandpass'); this.tone(200, 0.1, 'sawtooth', 0.15, 90); break;
      case 'hurt': this.tone(300, 0.25, 'sawtooth', 0.3, 80); this.noise(t, 0.12, 0.3, 800, 'lowpass'); break;
      case 'death': this.tone(220, 0.9, 'sawtooth', 0.3, 40); break;
      case 'eat': for (let i = 0; i < 3; i++) this.noise(t + i * 0.12, 0.06, 0.35, 1800, 'bandpass'); break;
      case 'splash': this.noise(t, 0.35, 0.4, 1200, 'lowpass'); break;
      case 'portal': this.tone(180, 1.2, 'sine', 0.25, 700); this.tone(270, 1.2, 'triangle', 0.15, 1050); break;
      case 'click': this.tone(660, 0.05, 'square', 0.08); break;
      case 'fire': this.noise(t, 0.3, 0.2, 3000, 'highpass'); break;
      case 'zap': this.tone(900, 0.2, 'sawtooth', 0.15, 200); break;
      case 'craft': this.tone(520, 0.1, 'triangle', 0.2); this.tone(780, 0.14, 'triangle', 0.2); break;
    }
  },
};
