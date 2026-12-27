// sound.js — everything you hear is synthesised: close cracks, hiss, wind, weather, cues, and a quiet score.
const SCALES = {
  pine: [50, 53, 57, 60, 62, 65],
  snow: [52, 55, 59, 62, 64, 71],
  stone: [48, 51, 55, 58, 60, 63],
  dunes: [50, 51, 55, 57, 60, 62],
  coast: [45, 52, 55, 57, 60, 64],
  cave: [47, 54, 57, 59, 62, 66],
  autumn: [48, 52, 55, 59, 60, 64],
  jungle: [49, 52, 56, 59, 61, 64],
  peak: [50, 57, 62, 64, 69, 74],
  camp: [55, 57, 59, 62, 64, 67],
};
const hz = (m) => 440 * 2 ** ((m - 69) / 12),
  rnd = (a, b) => a + Math.random() * (b - a);

export class Sound {
  constructor() {
    this.on = false;
    this.ctx = null;
    this.scene = 'pine';
    this.mode = 'title';
    this.v = { heat: 0.8, fan: 0, gust: 0, rain: 0, danger: 0, day: 0 };
    this.nextCrack = 0;
    this.nextNote = 0;
    this.nextAmb = 0;
    this.nextBeat = 0;
  }
  async enable(on) {
    this.on = on;
    if (on && !this.ctx) this.build();
    if (!this.ctx) return;
    if (on) {
      try {
        await this.ctx.resume();
      } catch {
        /* needs a tap */
      }
    }
    this.master.gain.setTargetAtTime(on ? 0.85 : 0, this.ctx.currentTime, 0.15);
    if (!on)
      setTimeout(() => {
        if (!this.on) this.ctx.suspend().catch(() => {});
      }, 700);
  }
  build() {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    const c = (this.ctx = new A({ latencyHint: 'interactive' })),
      sr = c.sampleRate;
    const m = (this.master = c.createGain());
    m.gain.value = 0;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -14;
    lim.ratio.value = 5;
    lim.attack.value = 0.004;
    lim.release.value = 0.22;
    m.connect(lim);
    lim.connect(c.destination);
    const buf = (sec, f, ch = 1) => {
      const b = c.createBuffer(ch, Math.floor(sr * sec), sr);
      for (let k = 0; k < ch; k++) f(b.getChannelData(k), k);
      return b;
    };
    this.white = buf(3, (d) => {
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    });
    this.brown = buf(5, (d) => {
      let l = 0;
      for (let i = 0; i < d.length; i++) {
        l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        d[i] = l * 3.4;
      }
      const n = 2000;
      for (let i = 0; i < n; i++) d[i] = (d[i] * i) / n + d[d.length - n + i] * (1 - i / n);
    });
    const ir = buf(
      2.9,
      (d) => {
        let l = 0;
        for (let i = 0; i < d.length; i++) {
          const t = i / sr;
          l += (Math.random() * 2 - 1 - l) * (0.55 * Math.exp(-t * 1.1) + 0.05);
          d[i] = l * Math.exp(-t * 2.3) * Math.min(1, t * 60);
        }
      },
      2,
    );
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    const vg = c.createGain();
    vg.gain.value = 0.55;
    this.verb.connect(vg);
    vg.connect(m);
    const loop = (b, type, f, q, to = m) => {
      const s = c.createBufferSource();
      s.buffer = b;
      s.loop = true;
      const F = c.createBiquadFilter();
      F.type = type;
      F.frequency.value = f;
      F.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(F);
      F.connect(g);
      g.connect(to);
      s.start(0, Math.random() * 2);
      return { g: g.gain, f: F.frequency };
    };
    this.l = {
      bed: loop(this.brown, 'lowpass', 260, 0.4),
      body: loop(this.white, 'bandpass', 520, 0.6),
      roar: loop(this.white, 'bandpass', 1500, 0.7),
      wind: loop(this.brown, 'bandpass', 420, 0.9),
      wind2: loop(this.white, 'bandpass', 900, 3.2),
      rain: loop(this.white, 'highpass', 2300, 0.4),
      rain2: loop(this.brown, 'lowpass', 900, 0.4),
      sea: loop(this.brown, 'lowpass', 620, 0.3),
      air: loop(this.white, 'bandpass', 5200, 6),
    };
    this.music = c.createGain();
    this.music.gain.value = 0.5;
    const mf = c.createBiquadFilter();
    mf.type = 'lowpass';
    mf.frequency.value = 2400;
    this.music.connect(mf);
    mf.connect(m);
    mf.connect(this.verb);
  }
  /** Called every frame with the state of the fire. */
  tick(dt, v) {
    Object.assign(this.v, v);
    const c = this.ctx;
    if (!c || !this.on || c.state !== 'running') return;
    const t = c.currentTime,
      L = this.l,
      s = this.v,
      set = (p, x, k = 0.12) => p.setTargetAtTime(x, t, k);
    const h = Math.max(0, s.heat);
    set(L.bed.g, 0.04 + 0.16 * h);
    set(L.body.g, 0.007 + 0.019 * h);
    set(L.roar.g, 0.045 * s.fan + 0.004 * h, 0.06);
    set(L.roar.f, 1100 + 1500 * s.fan, 0.08);
    set(L.wind.g, 0.03 + 0.62 * s.gust, 0.35);
    set(L.wind.f, 300 + 340 * s.gust + 70 * Math.sin(t * 0.7), 0.3);
    set(L.wind2.g, 0.02 * s.gust * s.gust, 0.4);
    set(L.wind2.f, 800 + 500 * Math.sin(t * 0.43) * s.gust, 0.4);
    set(L.rain.g, 0.055 * s.rain, 0.4);
    set(L.rain2.g, 0.14 * s.rain, 0.4);
    set(L.sea.g, this.scene === 'coast' ? 0.1 + 0.2 * Math.max(0, Math.sin(t * 0.55)) ** 2 : 0, 0.5);
    set(L.air.g, this.scene === 'peak' ? 0.006 : 0, 0.8);
    if (t > this.nextCrack) {
      this.nextCrack = t + -Math.log(1 - Math.random()) / (1.2 + 6.5 * h + 5 * s.fan);
      this.crack(0.07 + 0.22 * Math.random() ** 3 * (0.6 + h), rnd(900, 5200));
    }
    if (s.rain > 0.3 && Math.random() < dt * 9) this.noise(0.02 * Math.random(), 0.05, 3200, 7000, 1);
    if (t > this.nextAmb) {
      this.nextAmb = t + rnd(1.6, 5.5);
      this.ambient();
    }
    if (t > this.nextNote) this.score(t);
    if (s.danger > 0 && t > this.nextBeat) {
      this.nextBeat = t + 0.98;
      this.tone(58, 0.32, 0.26, 'sine', 40);
      this.tone(58, 0.18, 0.18, 'sine', 40, 0.2);
    }
  }
  pan(p) {
    const c = this.ctx;
    if (!c.createStereoPanner) return this.master;
    const n = c.createStereoPanner();
    n.pan.value = Math.max(-0.85, Math.min(0.85, p));
    n.connect(this.master);
    return n;
  }
  crack(v, f, p = rnd(-0.6, 0.6), wet = 0.12) {
    const c = this.ctx,
      t = c.currentTime,
      s = c.createBufferSource(),
      F = c.createBiquadFilter(),
      g = c.createGain(),
      d = rnd(0.004, 0.028);
    s.buffer = this.white;
    F.type = 'bandpass';
    F.frequency.value = f;
    F.Q.value = rnd(0.8, 5);
    g.gain.setValueAtTime(v * 3.2, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + d);
    s.connect(F);
    F.connect(g);
    g.connect(this.pan(p));
    if (wet) {
      const w = c.createGain();
      w.gain.value = wet;
      g.connect(w);
      w.connect(this.verb);
    }
    s.start(t, Math.random() * 2.5, d + 0.02);
  }
  noise(v, d, f0, f1, q = 0.8, p = 0, at = 0, attack = 0.006) {
    const c = this.ctx,
      t = c.currentTime + at,
      s = c.createBufferSource(),
      F = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = this.white;
    F.type = 'bandpass';
    F.Q.value = q;
    F.frequency.setValueAtTime(f0, t);
    F.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0004, t + d);
    s.connect(F);
    F.connect(g);
    g.connect(this.pan(p));
    s.start(t, Math.random() * 2, d + 0.05);
  }
  tone(f, d, v, type = 'sine', f1 = f, at = 0, wet = 0, p = 0) {
    const c = this.ctx,
      t = c.currentTime + at,
      o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f1 !== f) o.frequency.exponentialRampToValueAtTime(f1, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0004, t + d);
    o.connect(g);
    g.connect(this.pan(p));
    if (wet) {
      const w = c.createGain();
      w.gain.value = wet;
      g.connect(w);
      w.connect(this.verb);
    }
    o.start(t);
    o.stop(t + d + 0.03);
  }
  bell(m, v, at = 0, p = 0) {
    this.tone(hz(m), 1.1, v, 'sine', hz(m), at, 0.5, p);
    this.tone(hz(m) * 2.76, 0.28, v * 0.22, 'sine', hz(m) * 2.76, at, 0.3, p);
    this.tone(hz(m) * 2, 0.5, v * 0.25, 'triangle', hz(m) * 2, at, 0.3, p);
  }
  pad(m, d, v) {
    const c = this.ctx,
      t = c.currentTime,
      g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + d * 0.42);
    g.gain.linearRampToValueAtTime(0.0001, t + d);
    g.connect(this.music);
    for (const [k, w, b] of [
      ['triangle', 0.5, -4],
      ['sine', 0.8, 3],
      ['sawtooth', 0.045, 6],
    ]) {
      const o = c.createOscillator(),
        q = c.createGain();
      o.type = k;
      o.frequency.value = hz(m);
      o.detune.value = b;
      q.gain.value = w;
      o.connect(q);
      q.connect(g);
      o.start(t);
      o.stop(t + d + 0.1);
    }
  }
  score(t) {
    const S = SCALES[this.scene] || SCALES.pine,
      calm = this.mode !== 'play',
      d = calm ? rnd(6.5, 9) : rnd(8, 11);
    this.nextNote = t + d * 0.62;
    const r = S[Math.floor(Math.random() * 3)];
    this.pad(r - 12, d, 0.085);
    if (Math.random() < 0.75) this.pad(r + [7, 12, 5][Math.floor(Math.random() * 3)] - 12, d, 0.042);
    if (Math.random() < (calm ? 0.75 : 0.42)) {
      let at = rnd(0.8, 2.4);
      for (let i = 0; i < 1 + Math.random() * 3; i++) {
        const m = S[Math.floor(Math.random() * S.length)] + 12;
        this.pluck(m, 0.05, at);
        at += rnd(0.28, 0.9);
      }
    }
  }
  pluck(m, v, at) {
    const f = hz(m);
    this.tone(f, 1.6, v, 'triangle', f, at, 0.7, rnd(-0.3, 0.3));
    this.tone(f * 2.003, 0.7, v * 0.3, 'sine', f * 2.003, at, 0.6);
  }
  /** Morning voices. Song is a string of short glides, with a pause for breath between phrases. */
  birds() {
    const s = this.scene,
      r = Math.random,
      p = rnd(-0.8, 0.8),
      sing = (f, n, v, step, dip) => {
        for (let i = 0; i < n; i++) {
          const a = f * rnd(0.86, 1.18);
          this.tone(
            a,
            rnd(0.05, 0.11),
            v * rnd(0.6, 1),
            'sine',
            a * (r() < 0.5 ? dip : 1 / dip),
            i * step + rnd(0, 0.02),
            0.45,
            p,
          );
        }
      };
    if (s === 'coast') {
      for (let i = 0; i < 2 + r() * 3; i++) {
        const f = rnd(1050, 1320);
        this.tone(f, 0.26, 0.011, 'triangle', f * 0.66, i * 0.31, 0.8, p);
        this.tone(f * 2.02, 0.2, 0.004, 'sine', f * 1.36, i * 0.31, 0.8, p);
      }
    } else if (s === 'autumn' && r() < 0.5) {
      for (let i = 0; i < 4 + r() * 5; i++) {
        const f = i % 2 ? 335 : 415;
        this.tone(f, 0.17, 0.01, 'sawtooth', f * 0.9, i * rnd(0.22, 0.3), 1.1, p);
      }
    } else if (s === 'dunes' || s === 'stone' || s === 'peak') sing(rnd(2300, 2900), 5 + r() * 8, 0.008, 0.075, 0.88);
    else if (s === 'jungle') {
      const f = rnd(900, 1500);
      if (r() < 0.5) for (let i = 0; i < 3; i++) this.tone(f, 0.2, 0.014, 'sine', f * 1.32, i * 0.3, 0.9, p);
      else sing(rnd(2600, 3700), 6 + r() * 7, 0.01, 0.085, 0.8);
    } else if (s === 'cave') {
      if (r() < 0.4) sing(rnd(2400, 3000), 4, 0.005, 0.12, 0.85);
    } else {
      sing(rnd(2700, 3900), 3 + r() * 6, 0.012, rnd(0.085, 0.13), rnd(0.72, 0.9));
      if (r() < 0.4) this.tone(620, 0.34, 0.012, 'sine', 560, rnd(0.6, 1.2), 1.1, -p);
    }
  }
  ambient() {
    const s = this.scene,
      r = Math.random;
    if (r() < this.v.day * 0.85) {
      if (this.v.rain < 0.3) this.birds();
      return;
    }
    if (s === 'pine' || s === 'autumn') {
      if (r() < 0.65) {
        const f = rnd(3900, 4500),
          p = rnd(-0.8, 0.8);
        for (let i = 0; i < 3 + r() * 4; i++) this.tone(f, 0.045, 0.01, 'sine', f * 0.99, i * 0.066, 0.2, p);
      } else if (r() < 0.25) {
        this.tone(392, 0.42, 0.018, 'sine', 370, 0, 1.2, 0.6);
        this.tone(330, 0.7, 0.018, 'sine', 318, 0.55, 1.2, 0.6);
      }
    } else if (s === 'cave') {
      const f = rnd(700, 1700);
      this.tone(f, 0.12, 0.05, 'sine', f * 1.5, 0, 1.6, rnd(-0.8, 0.8));
    } else if (s === 'jungle') {
      const f = rnd(2300, 5200),
        p = rnd(-0.9, 0.9);
      for (let i = 0; i < 6; i++) this.tone(f, 0.03, 0.009, 'sine', f * 1.05, i * 0.05, 0.3, p);
      if (r() < 0.3) this.tone(rnd(500, 800), 0.2, 0.02, 'sine', rnd(900, 1300), 0.3, 1, -p);
    } else if (s === 'camp' && r() < 0.8) {
      const S = SCALES.camp;
      let at = 0;
      for (let i = 0; i < 4; i++) {
        this.tone(hz(S[Math.floor(r() * 6)] - 12), 0.5, 0.012, 'triangle', undefined, at, 0.9, 0.7);
        at += 0.26;
      }
    } else if (s === 'dunes' || s === 'snow' || s === 'peak') this.noise(0.012, 1.8, 500, 900, 2.5, rnd(-0.8, 0.8), 0, 0.7);
  }
  thunder() {
    if (!this.ready()) return;
    const at = rnd(0.5, 1.6);
    this.noise(0.5, 2.8, 220, 60, 0.4, rnd(-0.5, 0.5), at, 0.08);
    this.noise(0.2, 1.1, 900, 140, 0.5, 0, at, 0.02);
  }
  ready() {
    return this.ctx && this.on && this.ctx.state === 'running';
  }
  /** Named cues. `d` is distance in metres, `p` pan. */
  cue(k, { d = 0, p = 0, v = 1, n = 1, team = false, mine = false } = {}) {
    if (!this.ready()) return;
    const a = v / (1 + 0.22 * d),
      S = SCALES[this.scene] || SCALES.pine;
    switch (k) {
      case 'split':
        this.noise(0.85 * a, 0.1, 2600, 700, 0.5, p, 0, 0.001);
        this.noise(0.5 * a, 0.3, 700, 140, 0.6, p, 0.004, 0.002);
        this.tone(108, 0.34, 0.75 * a, 'sine', 42, 0, 0, p);
        for (let i = 0; i < 7; i++)
          setTimeout(() => this.ready() && this.crack(0.16 * a, rnd(1200, 4800), p + rnd(-0.2, 0.2), 0.3), 25 + i * rnd(22, 60));
        this.bell(S[Math.min(5, n - 1)] + 12, 0.055 * a, 0.03, p);
        if (team) {
          this.bell(S[2] + 12, 0.07 * a, 0.09, p);
          this.bell(S[4] + 12, 0.07 * a, 0.17, p);
        }
        break;
      case 'drip':
        this.noise(0.045 * a, 0.26, 6800, 3600, 1.2, p, 0.05, 0.012);
        if (Math.random() < 0.4) this.crack(0.07 * a, rnd(2600, 6200), p);
        break;
      case 'spit':
        for (let i = 0; i < 2 + 3 * v; i++)
          setTimeout(() => this.ready() && this.crack(0.13 * a, rnd(1800, 6400), p + rnd(-0.15, 0.15), 0.2), i * rnd(14, 46));
        this.noise(0.05 * a, 0.16, 5200, 2300, 0.9, p, 0, 0.004);
        break;
      case 'land':
        this.tone(82, 0.22, 0.42 * a, 'sine', 44, 0, 0, p);
        this.noise(0.2 * a, 0.14, 420, 160, 0.7, p);
        this.crack(0.1 * a, 1700, p);
        break;
      case 'pulse':
        this.noise((0.1 + 0.22 * v) / (1 + 0.3 * d), 0.24 + 0.14 * v, 420, 1900 + 900 * v, 0.7, p, 0, 0.012);
        if (v >= 1) {
          this.tone(150, 0.28, 0.3 / (1 + 0.3 * d), 'sine', 62, 0, 0, p);
          this.bell(S[5] + 12, 0.045 / (1 + d), 0, p);
        }
        break;
      case 'flare':
        this.tone(hz(S[4] + 24), 0.16, 0.022, 'sine', hz(S[4] + 24), 0, 0.4);
        break;
      case 'cone':
        this.noise(0.34 * a, 0.7, 260, 1700, 0.6, p, 0, 0.09);
        [0, 2, 4].forEach((i, j) => this.bell(S[i] + 12, 0.085 * a, j * 0.09, p));
        break;
      case 'done':
        this.bell(S[2] + 12, 0.08 * a, 0, p);
        this.bell(S[4] + 12, 0.08 * a, 0.11, p);
        break;
      case 'slab':
        [0, 2, 3, 5].forEach((i, j) => this.bell(S[i] + 12, 0.08 * a, j * 0.12, p));
        this.tone(55, 1.6, 0.25 * a, 'sine', 55, 0, 0.3);
        break;
      case 'miss':
        this.tone(150, 0.5, 0.22 * a, 'triangle', 62, 0, 0.3, p);
        this.noise(0.18 * a, 0.5, 900, 130, 0.6, p);
        break;
      case 'warn':
        this.tone(hz(S[1] + 12), 0.22, 0.06 * a, 'triangle', hz(S[1] + 12), 0, 0.3, p);
        this.tone(hz(S[0] + 12), 0.32, 0.06 * a, 'triangle', hz(S[0] + 12), 0.15, 0.3, p);
        break;
      case 'splash':
        this.noise(0.45 * a, 0.4, 1500, 300, 0.5, p, 0, 0.003);
        this.tone(120, 0.2, 0.3 * a, 'sine', 50, 0, 0, p);
        this.noise(0.14 * a, 1.2, 5200, 2400, 0.5, p, 0.05, 0.05);
        break;
      case 'out':
        this.noise(0.35, 0.9, 3600, 500, 0.6, 0, 0, 0.02);
        this.tone(220, 0.8, 0.1, 'sine', 90, 0, 0.5);
        break;
      case 'rekindle':
        this.noise(0.3, 0.6, 300, 1900, 0.6, 0, 0, 0.12);
        this.bell(S[2] + 12, 0.07, 0.1);
        this.bell(S[5] + 12, 0.07, 0.22);
        break;
      case 'carry':
        this.noise(0.22 * a, 0.3, 500, 2600, 0.8, p, 0, 0.02);
        this.bell(S[3] + 12, 0.06 * a, 0, p);
        break;
      case 'smother':
        this.tone(70, 1.4, 0.4, 'sawtooth', 44, 0, 0.2);
        break;
      case 'scene':
        [0, 2, 4].forEach((i, j) => this.bell(S[i], 0.07, j * 0.22));
        this.noise(0.1, 2.4, 300, 1500, 0.8, 0, 0, 1.1);
        break;
      case 'dawn':
        [0, 2, 3].forEach((i, j) => this.bell(S[i] + 12, 0.05, j * 0.45, 0.3 - j * 0.3));
        this.pad(S[0] - 12, 9, 0.1);
        this.pad(S[0] - 5, 9, 0.06);
        break;
      case 'sunrise': {
        const k = S[0] - 12;
        [0, 7, 12, 16].forEach((i, j) => this.pad(k + i, 10 - j, 0.11 - j * 0.018));
        [0, 4, 7, 12, 16].forEach((i, j) => this.bell(k + 24 + i, 0.075 - j * 0.006, 0.25 + j * 0.24, (j - 2) * 0.22));
        this.noise(0.12, 4.2, 260, 2400, 0.7, 0, 0, 2.0);
        this.nextNote = this.ctx.currentTime + 7;
        break;
      }
      case 'end':
        this.noise(0.3, 3.4, 2200, 160, 0.5, 0, 0, 0.2);
        [4, 2, 0].forEach((i, j) => this.bell(S[i], 0.09, 0.4 + j * 0.6));
        break;
      case 'tap':
        this.tone(620, 0.05, 0.035, 'sine', 520);
        break;
      default:
    }
  }
}
