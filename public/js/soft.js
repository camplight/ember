// soft.js — the same fire drawn on the CPU, for devices without WebGL 2.
// The coal bed and the land are marched column by column through real height maps ("voxel space"), and wood, objects
// and surroundings are pictures rendered once by the full renderer. Same camera API as gfx/stage.js.
import * as L from './sim/land.js';
import { seamOf, landed } from './sim/survival.js';
import { FLARE, DIP, CYCLE, IMPACT_RADIUS, DODGE, HANDS, bodyKind } from './sim/events.js';
import { reliefY, DISC, WHEEL, LAMP } from './gfx/relief.js';
import { dayLight, MORNING } from './gfx/day.js';

const url = (n) => new URL('../assets/' + n, import.meta.url).href,
  sat = (x) => Math.max(0, Math.min(1, x)),
  damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)),
  smooth = (a, b, x) => {
    const t = sat((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
const pic = async (n) => {
  const i = new Image();
  i.src = url(n);
  await i.decode();
  return i;
};
const pixels = (img, w = img.width, h = img.height) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
};
// air colour at the horizon, moonlight tint on the coals, how thick the mist is
const AIR = {
  pine: [32, 62, 64, 0.55],
  snow: [52, 74, 122, 0.5],
  stone: [22, 40, 44, 0.42],
  dunes: [104, 36, 28, 0.5],
  coast: [52, 66, 74, 0.5],
  cave: [30, 46, 72, 0.45],
  autumn: [104, 56, 30, 0.55],
  jungle: [28, 66, 50, 0.6],
  peak: [46, 62, 104, 0.4],
  camp: [62, 38, 52, 0.4],
};
// the same air in the blue hour and in the morning, and the light a morning throws on cold coals
const BLUE = [56, 66, 106, 0.46],
  MORN = {
    pine: [206, 184, 140, 0.42],
    snow: [206, 192, 206, 0.36],
    stone: [184, 152, 138, 0.32],
    dunes: [204, 142, 108, 0.34],
    coast: [186, 166, 160, 0.34],
    cave: [140, 122, 112, 0.36],
    autumn: [208, 158, 106, 0.38],
    jungle: [150, 158, 100, 0.44],
    peak: [196, 180, 208, 0.26],
    camp: [190, 162, 148, 0.3],
  };
const NIGHT = L.skyAt(0),
  PLAIN = {
    amb: [0, 0, 0],
    gnd: [0, 0, 0],
    fog: [0, 0, 0],
    fogD: 0,
    exp: 1,
    mist: 0,
    sat: 1,
    lift: [0, 0, 0],
    gain: [1, 1, 1],
    air: [0, 0, 0],
    moon: [1, 1, 1],
    moonD: [0, 1, 0],
  },
  mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k),
  canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const TINT = {
  pine: [0.86, 1, 1],
  snow: [1.05, 1.18, 1.5],
  stone: [0.8, 1.05, 1],
  dunes: [1.35, 0.82, 0.74],
  coast: [0.88, 0.96, 1.02],
  cave: [0.8, 0.92, 1.2],
  autumn: [1.3, 0.92, 0.74],
  jungle: [0.8, 1.05, 0.9],
  peak: [0.95, 1.06, 1.36],
  camp: [1.12, 0.94, 1.1],
};
// sprite sheet: half size in metres and centre height above the ground, as measured when they were rendered
const SHEET = {
    cone: [0, 0.322, 0.23],
    coal: [1, 0.194, 0.16],
    ice: [2, 0.274, 0.184],
    potato: [3, 0.326, 0.163],
    bottle: [4, 0.248, 0.118],
    dryleaf: [5, 0.328, 0.087],
    wetleaf: [6, 0.32, 0.065],
    sand: [7, 1.08, 0.131],
    vent: [8, 0.661, 0.06],
    paper: [9, 0.725, 0.359],
    grill: [10, 0.602, 0.348],
    coffee: [11, 0.673, 0.414],
    drop: [12, 0.412, 0.581],
    poker: [13, 2.9, 2.8],
  },
  CELL = 192;
const LOG = { w: 704, h: 132, half: 1.32, tall: 0.495 },
  ROW = { pine: 0, wet: 1, hollow: 2, resin: 3 },
  RING = { r: 9, top: 6.83, bot: -0.55 },
  NEAR = 4.2,
  WIDE = 12,
  N = 1024,
  M = 768;

/** Past the edge of a land map, walk back into it, so the ground never ends. */
const fold = (v) => {
  v = (v + WIDE) % (4 * WIDE);
  if (v < 0) v += 4 * WIDE;
  return Math.min(WIDE - 0.01, (v < 2 * WIDE ? v : 4 * WIDE - v) - WIDE);
};

export class SoftStage {
  constructor(canvas) {
    this.c = canvas;
    canvas.dataset.used = '1';
    this.g = canvas.getContext('2d', { alpha: false });
    this.looks = new Map();
    this.world = { set: true };
    this.yaw = 0;
    this.dist = 1;
    this.t = 0;
    this.bits = [];
    this.rings = [];
    this.puffs = [];
    this.irons = new Map();
    this.choke = 0;
    this.steamT = 0;
    this.px = 0;
    this.py = 2;
    this.pz = 4;
    this.lookX = 0;
    this.lookZ = 0;
    this.sh = 0;
    this.known = new Map();
    this.halves = [];
    this.seen = new Set();
    this.fresh = true;
    this.roll = new Map();
    this.heat = 0.84;
    this.ash = 0;
    this.wet = 0;
    this.row = 0;
    this.scale = 1;
    this.ft = 24;
    this.fc = 0;
    this.pile = {
      reset: () => {
        this.known.clear();
        this.seen.clear();
        this.halves = [];
        this.fresh = true;
      },
    };
  }
  async load(progress = () => {}) {
    const [f, coal, glow, logs, things, h] = await Promise.all([
      pic('flame.webp'),
      pic('soft_coal.webp'),
      pic('soft_glow.webp'),
      pic('soft_logs.webp'),
      pic('soft_things.webp'),
      fetch(url('bed_h.json')).then((r) => r.json()),
      pic('soft_hand.webp').then((i) => {
        this.hand = i;
      }),
      pic('soft_poker.webp').then((i) => {
        this.iron = i;
      }),
    ]);
    progress(0.8);
    this.logs = logs;
    this.things = things;
    const w = f.width / 2,
      q = f.height / 2,
      c = document.createElement('canvas');
    c.width = w;
    c.height = q;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(f, 0, 0, w, q);
    const d = g.getImageData(0, 0, w, q),
      p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const e = p[i] / 255,
        I = e * e * 1.9,
        r = 1 - Math.exp(-I * 3.4),
        a = 1 - Math.exp(-(I ** 1.46) * 2.1),
        b = 1 - Math.exp(-(I ** 2.5) * 1.2);
      p[i] = r * 255;
      p[i + 1] = a * 255;
      p[i + 2] = b * 255;
      p[i + 3] = Math.min(255, Math.max(r, a) * 290);
    }
    g.putImageData(d, 0, 0);
    this.flame = c;
    this.fw = w / 8;
    this.fh = q / 8;
    this.cold = pixels(coal, N, N);
    this.hot = pixels(glow, N, N);
    this.near = new Uint32Array(N * N);
    this.nearY = new Float32Array(N * N);
    const raw = atob(h.b),
      S = 257,
      at = (x, y) => (raw.charCodeAt(y * S + x) / 255) * 0.6;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const u = ((((i + 0.5) / N) * 8.4) / 8.4) * (S - 1),
          v = ((j + 0.5) / N) * (S - 1),
          a = Math.min(S - 2, u | 0),
          b = Math.min(S - 2, v | 0),
          x = u - a,
          y = v - b;
        this.nearY[j * N + i] =
          (at(a, b) * (1 - x) + at(a + 1, b) * x) * (1 - y) + (at(a, b + 1) * (1 - x) + at(a + 1, b + 1) * x) * y;
      }
    this.wide = new Uint32Array(M * M).fill(0xff101010);
    this.wideY = new Float32Array(M * M);
    this.small = document.createElement('canvas');
    this.tiny = document.createElement('canvas');
    progress(1);
  }
  async setScene(id, instant = false, sky = NIGHT) {
    this.building = id;
    const [night, ring, land, dawn] = await Promise.all([
      pic(`sky_${id}.webp`),
      pic(`soft_r_${id}.webp`),
      pic(`soft_g_${id}.webp`),
      sky.light > 0 ? this.morning(id) : null,
    ]);
    if (this.building !== id) return;
    const d = pixels(land, M, M),
      W = new Uint32Array(M * M),
      Y = new Float32Array(M * M);
    W.set(new Uint32Array(d.buffer));
    const step = 4,
      m = M / step + 1,
      C = new Float32Array(m * m);
    for (let j = 0; j < m; j++)
      for (let i = 0; i < m; i++)
        C[j * m + i] = reliefY(id, ((i * step) / M - 0.5) * 2 * WIDE, ((j * step) / M - 0.5) * 2 * WIDE);
    for (let j = 0; j < M; j++) {
      const v = j / step,
        b = v | 0,
        q = v - b;
      for (let i = 0; i < M; i++) {
        const u = i / step,
          a = u | 0,
          p = u - a,
          o = b * m + a;
        Y[j * M + i] = (C[o] * (1 - p) + C[o + 1] * p) * (1 - q) + (C[o + m] * (1 - p) + C[o + m + 1] * p) * q;
      }
    }
    this.wide = W;
    this.nightLand = W.slice();
    this.wideY = Y;
    this.sky = night;
    this.ring = ring;
    this.id = this.sceneId = id;
    this.dawn = dawn;
    this.asked = !!dawn;
    this.ready = dawn ? 1 : 0;
    this.landK = 0;
    this.landRow = 0;
    this.now = dayLight(id, PLAIN, sky, 0, this.ready);
    this.turn(M);
    this.compose(N);
  }
  /** Morning versions of the sky, the ring of scenery and the land, and a mask of where the open sky is. */
  async morning(id) {
    const [sky, ring, land] = await Promise.all([pic(`dawn_${id}.webp`), pic(`soft_rd_${id}.webp`), pic(`soft_gd_${id}.webp`)]),
      w = 1280,
      h = 256,
      mask = canvas(w, h),
      g = mask.getContext('2d', { willReadFrequently: true }),
      [lo, hi] = MORNING[id].veil;
    g.drawImage(sky, 0, 0, w, h);
    const im = g.getImageData(0, 0, w, h),
      p = im.data,
      end = (h * 58) / 72;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        p[i + 3] =
          y > end
            ? 0
            : 255 *
              smooth(
                lo,
                lo + (hi - lo) * 0.45,
                (0.2126 * p[i] * p[i] + 0.7152 * p[i + 1] * p[i + 1] + 0.0722 * p[i + 2] * p[i + 2]) / 65025,
              );
      }
    g.putImageData(im, 0, 0);
    return { sky, ring, mask, land: new Uint32Array(pixels(land, M, M).buffer), tint: null, q: -1 };
  }
  async wake() {
    if (this.asked) return;
    this.asked = true;
    const id = this.id;
    try {
      const d = await this.morning(id);
      if (this.id === id && !this.dawn) this.dawn = d;
    } catch {
      /* the night simply lasts here */
    }
  }
  /** Carry the land from night to morning, a few rows at a time. */
  turn(rows) {
    if (!this.dawn) return;
    const want = this.now.w;
    if (this.landRow === 0) {
      if (Math.abs(want - this.landK) < 0.006 && !(want === 1 && this.landK < 1)) return;
      this.landK = want;
    }
    const f = Math.round(this.landK * 256),
      e = 256 - f,
      A = this.nightLand,
      B = this.dawn.land,
      O = this.wide,
      end = Math.min(M, this.landRow + rows);
    for (let i = this.landRow * M, n = end * M; i < n; i++) {
      const a = A[i],
        b = B[i];
      O[i] =
        0xff000000 |
        ((((a & 0xff00ff) * e + (b & 0xff00ff) * f) / 256) & 0xff00ff) |
        ((((a & 0xff00) * e + (b & 0xff00) * f) / 256) & 0xff00);
    }
    this.landRow = end >= M ? 0 : end;
  }
  /** Blend cold coals, embers and ash into the near map, a few rows at a time. */
  compose(rows) {
    const t = mix(TINT[this.id || 'pine'], [1.3, 1.16, 1.04], 0.8 * (this.now?.w || 0)),
      t0 = t[0] * 0.62,
      t1 = t[1] * 0.62,
      t2 = t[2] * 0.62,
      C = this.cold,
      H = this.hot,
      O = this.near,
      ash = this.ash,
      k = Math.pow(sat(this.heat), 0.7) * 1.12 * (1 - ash * 0.35),
      wet = 1 - this.wet * 0.4,
      now = this.t;
    for (let n = 0; n < rows; n++) {
      const j = this.row;
      this.row = (j + 1) % N;
      const fl = 1 + 0.1 * Math.sin(now * 1.7 + j * 0.021) + 0.06 * Math.sin(now * 3.1 - j * 0.047);
      let o = j * N,
        q = o * 4;
      for (let i = 0; i < N; i++, o++, q += 4) {
        const e = k * fl * (1 + 0.08 * Math.sin(i * 0.031 + now)),
          a = ash * 62;
        const r = (C[q] * t0 + a) * wet + H[q] * e,
          g = (C[q + 1] * t1 + a) * wet + H[q + 1] * e,
          b = (C[q + 2] * t2 + a) * wet + H[q + 2] * e;
        O[o] = 0xff000000 | ((b > 255 ? 255 : b) << 16) | ((g > 255 ? 255 : g) << 8) | (r > 255 ? 255 : r);
      }
    }
  }
  resize() {
    const w = this.c.clientWidth || innerWidth,
      h = this.c.clientHeight || innerHeight,
      k = Math.min(1, Math.sqrt((560000 * this.scale) / (w * h)));
    this.W = this.c.width = Math.round(w * k);
    this.H = this.c.height = Math.round(h * k);
    this.cssW = w;
    this.cssH = h;
    this.k = k;
    const tw = (this.tw = Math.max(64, Math.round(this.W * 0.56))),
      th = (this.th = Math.max(64, Math.round(this.H * 0.56)));
    this.land = document.createElement('canvas');
    this.land.width = tw;
    this.land.height = th;
    this.lg = this.land.getContext('2d');
    this.img = this.lg.createImageData(tw, th);
    this.buf = new Uint32Array(this.img.data.buffer);
    this.top = new Float32Array(tw);
    this.small.width = Math.ceil(this.W / 6);
    this.small.height = Math.ceil(this.H / 6);
    this.tiny.width = Math.ceil(this.W / 20);
    this.tiny.height = Math.ceil(this.H / 20);
    const v = (this.vig = document.createElement('canvas'));
    v.width = 160;
    v.height = Math.max(2, Math.round((160 * this.H) / this.W));
    const g = v.getContext('2d'),
      q = g.createRadialGradient(80, v.height / 2, v.height * 0.42, 80, v.height / 2, Math.max(160, v.height) * 0.72);
    q.addColorStop(0, 'rgba(0,0,0,0)');
    q.addColorStop(1, 'rgba(0,0,0,.72)');
    g.fillStyle = q;
    g.fillRect(0, 0, 160, v.height);
  }
  heightAt(x, z) {
    let y = this.groundAt(x, z);
    for (const o of this.known.values()) {
      if (o.y > o.rest + 0.06) continue; // still falling
      const d = L.distanceToLog(o.slot, x, z);
      if (d < 0.24) y = Math.max(y, o.y + Math.sqrt(Math.max(0, 0.0576 - d * d)) * 0.94);
    }
    return y;
  }
  groundAt(x, z) {
    const r = Math.hypot(x, z);
    if (r > 4.02) return reliefY(this.id || 'pine', x, z, r);
    let s = 0;
    for (const [a, b] of [
      [0, 0],
      [0.12, 0],
      [-0.12, 0],
      [0, 0.12],
      [0, -0.12],
    ]) {
      const i = Math.min(N - 1, Math.max(0, ((((x + a) / NEAR) * 0.5 + 0.5) * N) | 0)),
        j = Math.min(N - 1, Math.max(0, ((((z + b) / NEAR) * 0.5 + 0.5) * N) | 0));
      s += this.nearY[j * N + i];
    }
    return s / 5;
  }
  shake(v) {
    if (!this.reduced) this.sh = Math.min(1, this.sh + v);
  }
  spray(x, y, z, n, s, up, life = 1.1) {
    for (let i = 0; i < n * (this.reduced ? 0.4 : 1); i++) {
      const a = Math.random() * 6.28,
        v = s * (0.4 + Math.random());
      this.bits.push({
        x,
        y,
        z,
        vx: Math.cos(a) * v,
        vy: up * (0.4 + Math.random()),
        vz: Math.sin(a) * v,
        t: 0,
        l: life * (0.6 + Math.random() * 0.8),
      });
    }
    if (this.bits.length > 260) this.bits.splice(0, this.bits.length - 260);
  }
  pulse(x, z, P, mine) {
    this.rings.push({ x, z, P, t: 0 });
    this.spray(x, this.heightAt(x, z) + 0.2, z, 10 + 14 * P, 3 + 3 * P, 0.5, 0.4);
    if (mine && P >= 1) this.shake(0.3);
  }
  cheer(x, z, big) {
    this.spray(x, this.heightAt(x, z) + 0.1, z, big ? 34 : 16, 0.8, 2.6, 1.4);
  }
  /** Smoke and steam: soft round clouds that rise, spread and thin out. */
  puff(x, y, z, { size = 0.5, life = 2, alpha = 0.4, dark = 0, vy = 0.7 } = {}) {
    this.puffs.push({ x, y, z, s: size, l: life, a: alpha, dark, vy, t: 0, r: Math.random() * 6.28 });
    if (this.puffs.length > 46) this.puffs.shift();
  }
  steam(x, z, a = 0.4) {
    this.puff(x, this.heightAt(x, z) + 0.1, z, { size: 0.7, alpha: a * 0.8, vy: 1 });
  }
  clash(x, z) {
    this.spray(x, this.heightAt(x, z) + 0.15, z, 34, 2.6, 2.4, 0.9);
  }
  flood() {
    this.wet = 1;
    this.steamT = 2.2;
    this.shake(0.3);
  }
  clouds(dt, gust) {
    if (this.cloudOf !== this.id) {
      this.cloudOf = this.id;
      const A = AIR[this.id] || AIR.pine;
      this.cloud = [A.slice(0, 3).map((v) => (v * 1.15 + 34) | 0), A.slice(0, 3).map((v) => (v * 0.3 + 12) | 0)].map((c) => {
        const k = document.createElement('canvas');
        k.width = k.height = 72;
        const q = k.getContext('2d');
        for (let i = 0; i < 9; i++) {
          const a = i * 2.4,
            r = i ? 13 : 0,
            x = 36 + Math.cos(a) * r,
            y = 36 + Math.sin(a) * r,
            R = 15 + ((i * 7) % 8),
            d = q.createRadialGradient(x, y, 0, x, y, R);
          d.addColorStop(0, `rgba(${c},.26)`);
          d.addColorStop(1, `rgba(${c},0)`);
          q.fillStyle = d;
          q.fillRect(0, 0, 72, 72);
        }
        return k;
      });
    }
    const g = this.g;
    for (const p of this.puffs) {
      p.t += dt;
      const u = p.t / p.l;
      if (u >= 1) continue;
      p.y += p.vy * dt * (1 - u * 0.5);
      p.x += gust * dt * p.t;
      const q = this.project(p.x, p.y, p.z);
      if (!q || q.d < 0.9) continue;
      const R = p.s * (0.45 + 1.5 * Math.sqrt(u)) * q.s;
      g.globalAlpha = sat(p.a * smooth(0, 0.12, u) * (1 - u) ** 1.4 * 0.85);
      g.save();
      g.translate(q.x, q.y);
      g.rotate(p.r + p.t * 0.3);
      g.drawImage(this.cloud[p.dark > 0.3 ? 1 : 0], -R, -R, R * 2, R * 2);
      g.restore();
    }
    g.globalAlpha = 1;
    this.puffs = this.puffs.filter((p) => p.t < p.l);
  }
  /** What the wood and the bed give off: resin that drips and spits, smoke when six logs choke the coals, steam after a flood. */
  fumes(f, S, dt) {
    const R = Math.random;
    if (S.mode === 'end') return;
    for (const l of f.logs) {
      const o = this.known.get(l.id);
      if (!o || l.burn < 0.06 || l.frost > 0) continue;
      const c = L.SLOTS[l.slot],
        e = L.axisOf(l.slot),
        at = (u) => [c.x + e.x * u, c.z + e.z * u];
      if (l.wood === 'resin') {
        const risk =
          l.burn > 0.45 && S.flames.some((q) => q.fan && q.out == null && Math.hypot(q.x - c.x, q.z - c.z) < 0.55) ? 1 : 0;
        if (R() < dt * (1 + 3 * l.burn)) {
          const [x, z] = at((R() - 0.5) * 2 * (0.1 + l.burn)),
            d = R() < 0.5 ? -1 : 1;
          this.bits.push({ x: x - e.z * d * 0.27, y: o.y - 0.02, z: z + e.x * d * 0.27, vx: 0, vy: 0, vz: 0, t: 0, l: 0.55 });
          this.onSap?.('drip', x, z, 0.3);
        }
        if (R() < dt * (l.burn * 4 + risk * 16)) {
          const [x, z] = at((R() - 0.5) * 0.5);
          this.spray(x, o.y + 0.2, z, 3 + 3 * risk, 1 + risk, 1.6 + risk, 0.6);
          this.onSap?.('spit', x, z, risk);
        }
        if (R() < dt * 2.4 * l.burn) {
          const [x, z] = at((R() - 0.5) * 0.6);
          this.puff(x, o.y + 0.2, z, { size: 0.4, alpha: 0.34, dark: 0.6 });
        }
      } else if (l.wood === 'wet' && R() < dt * 2.6 * l.burn) {
        const [x, z] = at((R() - 0.5) * 0.5);
        this.puff(x, o.y + 0.2, z, { size: 0.45, alpha: 0.34, vy: 0.9 });
      }
    }
    if (this.choke > 0.05 && f.logs.length && R() < dt * (3 + 7 * this.choke)) {
      const l = f.logs[(R() * f.logs.length) | 0],
        c = L.SLOTS[l.slot],
        e = L.axisOf(l.slot),
        u = (R() - 0.5) * 2;
      this.puff(c.x + e.x * u, 0.5, c.z + e.z * u, {
        size: 0.9,
        life: 2.6,
        alpha: 0.3 + 0.4 * this.choke,
        dark: R() < 0.5 ? 0.6 : 0,
        vy: 0.8,
      });
    }
    if (this.steamT > 0) {
      this.steamT -= dt;
      if (R() < dt * 18) {
        const a = R() * 6.28,
          r = Math.sqrt(R()) * f.radius;
        this.puff(Math.cos(a) * r, 0.2, Math.sin(a) * r, { size: 1.1, alpha: 0.55, vy: 1.6 });
      }
    }
    for (const b of S.things) {
      const k = b.task;
      if (!k || S.t < k.on || (HANDS.has(k.kind) && k.kind !== 'bottle' && k.kind !== 'potato')) continue;
      const age = sat((S.t - k.on) / Math.max(1, k.due - k.on));
      if ((k.kind === 'bottle' || k.kind === 'potato') && age > 0.4 && R() < dt * 5 * age)
        this.puff(b.x, 0.35, b.z, { size: 0.45, alpha: 0.5 * age, dark: 0.7 });
      else if ((k.kind === 'ice' || k.kind === 'wetleaf') && R() < dt * 4 * (0.3 + age))
        this.puff(b.x, 0.3, b.z, { size: 0.4, alpha: 0.4, vy: 0.9 });
    }
  }
  mote(x, z, dx, dz) {
    this.bits.push({ x, y: this.heightAt(x, z) + 0.1, z, vx: dx, vy: 0.2, vz: dz, t: 0, l: 0.5 });
  }
  project(x, y, z) {
    const dx = x - this.px,
      dz = z - this.pz,
      F = dx * this.fx + dz * this.fz;
    if (F < 0.15) return null;
    const s = this.foc / F;
    return { x: this.W / 2 + (dx * this.rx + dz * this.rz) * s, y: this.hor + (this.py - y) * s, s, d: F };
  }
  screen(x, y, z) {
    const p = this.project(x, y, z);
    return p ? { x: p.x / this.k, y: p.y / this.k, front: true, d: p.d } : { x: 0, y: 0, front: false };
  }

  /** March every screen column outward over the height maps, nearest first, filling upward. */
  terrain() {
    const w = this.tw,
      h = this.th,
      B = this.buf,
      q = w / this.W,
      foc = this.foc * q,
      hor = this.hor * q,
      cy = this.py,
      nc = this.near,
      nh = this.nearY,
      wc = this.wide,
      wh = this.wideY,
      A = this.A,
      am = (A[2] << 16) | A[0],
      ag = A[1] << 8,
      thick = A[3],
      kn = N / (2 * NEAR),
      kw = M / (2 * WIDE),
      far = this.id === 'coast' ? 70 : 20;
    B.fill(0);
    let highest = h;
    for (let i = 0; i < w; i++) {
      const u = (i + 0.5 - w / 2) / foc,
        dx = this.fx + this.rx * u,
        dz = this.fz + this.rz * u;
      let top = h,
        z = 0.55,
        dz_ = 0.012;
      while (z < far && top > 0) {
        const x = this.px + dx * z,
          y = this.pz + dz * z;
        let c, e;
        const r2 = x * x + y * y;
        if (r2 < 16.0) {
          const o = (((y + NEAR) * kn) | 0) * N + (((x + NEAR) * kn) | 0);
          e = nh[o];
          c = nc[o];
          if (r2 > 12.6 && e < 0.05) {
            const s = (((y + WIDE) * kw) | 0) * M + (((x + WIDE) * kw) | 0);
            c = wc[s];
            e = 0.05;
          }
        } else {
          const X = x > -WIDE && x < WIDE ? x : fold(x),
            Y = y > -WIDE && y < WIDE ? y : fold(y),
            o = (((Y + WIDE) * kw) | 0) * M + (((X + WIDE) * kw) | 0);
          c = wc[o];
          e = wh[o];
        }
        const sy = hor + ((cy - e) / z) * foc;
        if (sy < top) {
          if (z > 4.2) {
            let f = (z - 4.2) * 0.085 * thick * 1.6;
            f = ((f > 0.92 ? 0.92 : f) * 256) | 0;
            const g = 256 - f;
            c = 0xff000000 | ((((c & 0xff00ff) * g + am * f) / 256) & 0xff00ff) | ((((c & 0xff00) * g + ag * f) / 256) & 0xff00);
          }
          const a = sy < 0 ? 0 : Math.ceil(sy),
            b = top < h ? Math.ceil(top) : h,
            n = b - a;
          if (n < 4) for (let y2 = a, o = a * w + i; y2 < b; y2++, o += w) B[o] = c;
          else {
            const R = c & 255,
              G = (c >> 8) & 255,
              U = (c >> 16) & 255,
              st = 0.62 / n;
            for (let y2 = a, o = a * w + i, m = 1; y2 < b; y2++, o += w, m -= st)
              B[o] = 0xff000000 | ((U * m) << 16) | ((G * m) << 8) | (R * m);
          }
          top = sy;
        }
        z += dz_;
        dz_ = z < 5.5 ? 0.006 + z * z * 0.0021 : 0.05 + (z - 5.5) * 0.014;
      }
      this.top[i] = top;
      if (top < highest) highest = top;
    }
    this.lg.putImageData(this.img, 0, 0);
    return highest / q;
  }
  /** Trees, rocks and tents: a panorama bent around the fire so it slides the way near things should. */
  around(R = this.ring) {
    const g = this.g,
      W = this.W,
      n = Math.max(48, Math.round(W / 12)),
      at = (sx) => {
        const u = (sx - W / 2) / this.foc,
          dx = this.fx + this.rx * u,
          dz = this.fz + this.rz * u,
          a = dx * dx + dz * dz,
          b = this.px * dx + this.pz * dz,
          c = this.px * this.px + this.pz * this.pz - RING.r * RING.r,
          k = b * b - a * c;
        if (k < 0) return null;
        const t = (-b + Math.sqrt(k)) / a,
          x = this.px + dx * t,
          z = this.pz + dz * t;
        return { t, u: (Math.atan2(x, -z) / 6.283185 + 0.5) * R.width };
      };
    let p = at(0);
    for (let i = 1; i <= n; i++) {
      const x0 = ((i - 1) / n) * W,
        x1 = (i / n) * W,
        q = at(x1);
      if (p && q && p.t > 0.4) {
        let a = p.u,
          b = q.u;
        if (b < a - R.width / 2) b += R.width;
        const m = 2 / (1 / p.t + 1 / q.t),
          y0 = this.hor + ((this.py - RING.top) * this.foc) / m,
          y1 = this.hor + ((this.py - RING.bot) * this.foc) / m;
        if (b > a && b <= R.width) g.drawImage(R, a, 0, b - a, R.height, x0, y0, x1 - x0 + 0.6, y1 - y0);
        else if (b > a) {
          const c = a % R.width;
          g.drawImage(R, Math.min(c, R.width - (b - a)), 0, b - a, R.height, x0, y0, x1 - x0 + 0.6, y1 - y0);
        }
      }
      p = q;
    }
  }
  frame(dt, S) {
    if (!this.W || this.stale) {
      this.stale = false;
      this.resize();
    }
    if (!this.sky) return;
    const sky = S.sky || NIGHT,
      soon = S.soon || sky;
    if (soon.light > 0) this.wake();
    if (this.dawn && this.ready < 1) this.ready = Math.min(1, this.ready + dt * 0.7);
    const g = this.g,
      f = S.fire,
      t = (this.t += dt),
      me = S.me,
      W = this.W,
      H = this.H,
      tall = W / H < 0.8,
      id = this.id,
      w = L.weatherAt(S.t, f.offset),
      rain = L.isWet(w.kind) ? 1 : 0,
      gust = L.gustAt(S.t, f.offset);
    this.choke = damp(
      this.choke,
      f.smother != null && f.status === 'burning' ? 0.3 + 0.7 * sat(1 - (f.smother - S.t) / 10) : 0,
      2.2,
      dt,
    );
    this.heat = damp(
      this.heat,
      S.mode === 'end' ? 0.02 : (S.mode === 'title' ? 0.35 + 0.65 * f.heat : f.heat) * (1 - 0.62 * this.choke),
      S.mode === 'end' ? 0.8 : 3,
      dt,
    );
    this.ash = damp(this.ash, f.ash, 1.8, dt);
    this.wet = damp(this.wet, rain, rain ? 1 : 0.1, dt);
    {
      const D = (this.now = dayLight(id, PLAIN, sky, this.wet, this.ready || 0)),
        a = mix(mix(AIR[id], BLUE, 0.75 * smooth(0, 0.34, D.k)), MORN[id], D.w);
      this.A = [a[0] | 0, a[1] | 0, a[2] | 0, a[3]];
    }
    this.turn(96);
    this.compose(40);
    const h = S.hint,
      near = h && me && (h.push || h.task || h.kind === 'cool') && Math.hypot(h.x - me.x, h.z - me.z) < 4 ? 0.22 : 0,
      tx = me ? me.x + (near ? (h.x - me.x) * near : 0) : 0,
      tz = me ? me.z + (near ? (h.z - me.z) * near : 0) : 0;
    this.lookX = damp(this.lookX, tx, 5, dt);
    this.lookZ = damp(this.lookZ, tz, 5, dt);
    this.modeT = S.mode === this.mode ? (this.modeT || 0) + dt : 0;
    this.mode = S.mode;
    const title = S.mode === 'title',
      end = S.mode === 'end',
      wideK = W / H,
      D = title
        ? tall
          ? 2.9
          : 2.7
        : end
          ? 3.6 + Math.min(2.4, this.modeT * 0.3)
          : this.dist * (tall ? 5.7 : wideK < 1.2 ? 4.4 : 4.05),
      yaw = this.yaw + (end ? this.modeT * 0.05 : 0),
      orbit = title ? 0.2 : end ? 0.36 + Math.min(0.3, this.modeT * 0.04) : tall ? 0.44 : 0.335,
      view = title ? 0.17 : end ? orbit : tall ? 0.35 : 0.208;
    this.cD = damp(this.cD ?? D, D, title ? 9 : 4, dt);
    this.cP = damp(this.cP ?? orbit, orbit, 4, dt);
    this.cV = damp(this.cV ?? view, view, 4, dt);
    this.fx = -Math.sin(yaw);
    this.fz = -Math.cos(yaw);
    this.rx = Math.cos(yaw);
    this.rz = -Math.sin(yaw);
    const back = Math.cos(this.cP) * this.cD;
    this.px = this.lookX - this.fx * back;
    this.pz = this.lookZ - this.fz * back;
    this.py = 0.56 + Math.sin(this.cP) * this.cD;
    this.foc = H * (tall ? 0.866 : 1.412);
    this.hor = H * 0.5 - Math.tan(this.cV) * this.foc;
    if (title) {
      const u = Math.sin(t * 0.06),
        push = smooth(0, 9, this.modeT) * 0.42;
      this.px = (tall ? 0.02 : 0.12) + u * 0.34;
      this.pz = 2.35 - push;
      this.py = 0.98 + 0.08 * Math.sin(t * 0.09);
      const lx = tall ? 0.02 + u * 0.1 : -0.66 - (Math.min(1.6, wideK) - 1) * 0.42 + u * 0.12,
        dx = lx - this.px,
        dz = -1 - this.pz,
        l = Math.hypot(dx, dz);
      this.fx = dx / l;
      this.fz = dz / l;
      this.rx = -this.fz;
      this.rz = this.fx;
      this.foc = H * (tall ? 0.94 : 1.45);
      this.hor = H * 0.5 - ((this.py - (tall ? 0.42 : 0.3)) / l) * this.foc;
    }
    const az = Math.atan2(-this.fx, -this.fz);
    this.sh = Math.max(0, this.sh - dt * 2);
    const j = this.sh * this.sh * 9;
    g.setTransform(1, 0, 0, 1, Math.sin(t * 70) * j, Math.cos(t * 63) * j);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'low';
    const A = this.A,
      Q = this.now,
      air = `${A[0]},${A[1]},${A[2]}`,
      hor = this.hor;
    /* sky */
    {
      const ph = this.foc / 57.3;
      g.fillStyle = `rgb(${air})`;
      g.fillRect(-9, -9, W + 18, H + 18);
      if (Q.day < 1) this.strip(this.sky, az, ph, 1);
      if (Q.day > 0) this.strip(this.blue(Q), az, ph, Q.day);
      if (id === 'stone' && Q.stars > 0.02) this.aurora(az, ph, t, Q.stars);
      this.heavens(id, az, ph, t, Q);
    }
    const band = (a, up_, dn, k) => {
      const q = g.createLinearGradient(0, hor - up_, 0, hor + dn);
      q.addColorStop(0, `rgba(${air},0)`);
      q.addColorStop(up_ / (up_ + dn), `rgba(${air},${a * k})`);
      q.addColorStop(1, `rgba(${air},0)`);
      g.fillStyle = q;
      g.fillRect(-9, hor - up_, W + 18, up_ + dn);
    };
    band(A[3] * 1.3, H * 0.22, H * 0.12, 1);
    /* land */
    this.terrain();
    g.drawImage(this.land, 0, 0, W, H);
    if (Q.w < 0.995) this.around();
    if (Q.w > 0.005) {
      g.globalAlpha = Q.w;
      this.around(this.dawn.ring);
      g.globalAlpha = 1;
    }
    band(A[3], H * 0.1, H * 0.16, 0.75);
    /* firelight on the coals */
    g.globalCompositeOperation = 'lighter';
    const foot = (x, y, z, r, c) => {
      const p = this.project(x, y, z);
      if (!p) return;
      const R = r * p.s;
      g.save();
      g.translate(p.x, p.y);
      g.scale(1, 0.42);
      const q = g.createRadialGradient(0, 0, 0, 0, 0, R);
      q.addColorStop(0, c);
      q.addColorStop(1, 'rgba(255,80,10,0)');
      g.fillStyle = q;
      g.fillRect(-R, -R, R * 2, R * 2);
      g.restore();
    };
    for (const q of S.flames)
      if (q.out == null)
        foot(q.x, this.groundAt(q.x, q.z), q.z, 1.5, `rgba(255,104,34,${end ? 0 : 0.3 * (0.4 + 0.6 * sat(q.warmth))})`);
    for (const r of this.rings) {
      r.t += dt;
      const a = sat(1 - r.t / 0.6) * r.P,
        y = this.groundAt(r.x, r.z) + 0.06;
      g.beginPath();
      let on = false;
      for (let i = 0; i <= 36; i++) {
        const b = (i / 36) * 6.283,
          q = this.project(r.x + Math.cos(b) * (0.2 + r.t * 3.4), y, r.z + Math.sin(b) * (0.2 + r.t * 3.4));
        if (q) {
          g[on ? 'lineTo' : 'moveTo'](q.x, q.y);
          on = true;
        }
      }
      g.strokeStyle = `rgba(255,170,80,${a * 0.3})`;
      g.lineWidth = 14;
      g.stroke();
      g.strokeStyle = `rgba(255,232,170,${a * 0.7})`;
      g.lineWidth = 2;
      g.stroke();
    }
    this.rings = this.rings.filter((r) => r.t < 0.6);
    if (id === 'stone' && f.slab && S.t < f.slab.until) {
      const s = L.slabAt(f.slab.axis);
      foot(s.x, 0.07, s.z, 0.9, 'rgba(255,190,80,.9)');
    }
    g.globalCompositeOperation = 'source-over';
    /* everything that stands up, far to near */
    const list = (this.list = []),
      add = (x, y, z, fn) => {
        const p = this.project(x, y, z);
        if (p && p.x > -500 && p.x < W + 500 && !(title && p.d < 1.35)) list.push({ d: p.d, p, fn });
      };
    this.wood(f, S, dt, add);
    for (const b of S.things) this.thing(b, S, dt, add, f);
    for (const [k, q] of this.irons) {
      if (!q.live && (q.gone += dt) > 0.95) {
        this.irons.delete(k);
        continue;
      }
      q.live = false;
      if (!q.gone) {
        const n = S.things.find((b) => b.key === k)?.task;
        if (n) q.u = sat((S.t - n.at) / (n.due - n.at));
        else q.u = 1;
      }
      const s = sat((q.u - 0.87) / 0.13),
        far = (1 - sat(q.u / 0.2)) ** 2 * 5 + (q.gone > 0.16 ? (q.gone - 0.16) ** 2 * 11 : 0),
        lift =
          s <= 0
            ? 0.95 + 0.06 * Math.sin(S.t * 3.1)
            : s < 0.38
              ? 0.95 + 0.28 * Math.sin((s / 0.38) * 1.5708)
              : 1.23 * (1 - ((s - 0.38) / 0.62) ** 2.2),
        dx = q.side * far * 0.56;
      add(q.x + this.rx * dx, q.y + lift + far * 0.83, q.z + this.rz * dx, (p) => {
        const m = p.s / 120;
        g.save();
        g.translate(p.x, p.y);
        g.scale(q.side * m, m);
        g.drawImage(this.iron, -0.35 * 120, -3.3 * 120);
        g.restore();
      });
    }
    for (const q of S.flames) {
      let v = this.looks.get(q.id);
      if (!v) this.looks.set(q.id, (v = { h: 0.2, x: 0, z: 0, y: 0, lx: 0, fr: Math.random() * 64, gold: 0 }));
      this.lit(q, v, dt, add, end ? sat(1 - this.modeT / 2.4) : 1, gust);
    }
    for (const k of [...this.looks.keys()]) if (!S.flames.some((q) => q.id === k)) this.looks.delete(k);
    list.sort((a, b) => b.d - a.d);
    for (const i of list) i.fn(i.p);
    this.fumes(f, S, dt);
    this.clouds(dt, gust);
    /* sparks, weather, lens */
    g.globalCompositeOperation = 'lighter';
    if (Math.random() < dt * 16 * this.heat) {
      const a = Math.random() * 6.28,
        r = Math.sqrt(Math.random()) * f.radius;
      this.bits.push({
        x: Math.cos(a) * r,
        y: 0.2,
        z: Math.sin(a) * r,
        vx: (Math.random() - 0.5) * 0.3,
        vy: 0.5 + Math.random() * 0.6,
        vz: 0,
        t: 0,
        l: 2.8,
        up: 1,
      });
    }
    for (const b of this.bits) {
      b.t += dt;
      if (!b.up) b.vy -= 3.2 * dt;
      else b.vx += Math.sin(t * 3 + b.z * 9) * dt * 0.6 + gust * dt;
      b.x += b.vx * dt;
      b.y = Math.max(0.1, b.y + b.vy * dt);
      b.z += b.vz * dt;
      const p = this.project(b.x, b.y, b.z),
        o = this.project(b.x - b.vx * 0.03, b.y - b.vy * 0.03, b.z - b.vz * 0.03);
      if (p && o && p.d > 0.8) {
        const a = sat(1 - b.t / b.l),
          s = Math.max(1.3, p.s * 0.01);
        g.strokeStyle = `rgba(255,${(120 + 100 * a) | 0},${(50 + 60 * a) | 0},${a})`;
        g.lineWidth = s;
        g.beginPath();
        g.moveTo(o.x, o.y);
        g.lineTo(p.x, p.y + 0.5);
        g.stroke();
      }
    }
    this.bits = this.bits.filter((b) => b.t < b.l);
    if (rain || id === 'snow' || id === 'peak') {
      const sn = !rain,
        n = rain ? 110 : id === 'snow' ? 90 : 34;
      g.strokeStyle = g.fillStyle = sn ? 'rgba(225,234,255,.75)' : 'rgba(150,180,205,.30)';
      g.lineWidth = 1.2;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const z = 0.5 + ((i * 37) % 100) / 100,
          x =
            ((((i * 97.3 +
              t * (sn ? 16 + gust * 200 : 60 + gust * 300) * z +
              (sn ? Math.sin(t + i) * 9 : 0) -
              yaw * W * 0.8 * z) %
              (W + 40)) +
              W +
              40) %
              (W + 40)) -
            20,
          y = ((i * 53.7 + t * (sn ? 44 : 980) * z) % (H + 20)) - 10;
        if (sn) {
          const s = 1.4 + 2.2 * z;
          g.fillRect(x, y, s, s);
        } else {
          g.moveTo(x, y);
          g.lineTo(x + 2 + gust * 6, y + 20 * z);
        }
      }
      if (!sn) g.stroke();
    }
    {
      const s = this.small,
        a = s.getContext('2d'),
        b = this.tiny,
        c = b.getContext('2d');
      a.globalCompositeOperation = 'copy';
      a.drawImage(this.c, 0, 0, s.width, s.height);
      a.globalCompositeOperation = 'multiply';
      a.drawImage(s, 0, 0);
      c.globalCompositeOperation = 'copy';
      c.drawImage(s, 0, 0, b.width, b.height);
      g.globalAlpha = 0.3 - 0.22 * Q.w;
      g.drawImage(b, 0, 0, W, H);
      g.globalAlpha = 1;
    }
    g.globalCompositeOperation = 'source-over';
    g.drawImage(this.vig, -9, -9, W + 18, H + 18);
    if (end) {
      g.fillStyle = `rgba(4,3,3,${0.5 * sat(this.modeT / 3)})`;
      g.fillRect(-9, -9, W + 18, H + 18);
    }
    this.adapt(dt);
  }
  /** One slice of a sky panorama, as wide as the picture. */
  strip(s, az, ph, a) {
    const g = this.g,
      W = this.W,
      deg = s.width / 360,
      vf = Math.atan(W / 2 / this.foc) * 57.3 * 2,
      sx = ((((0.5 - az / 6.283 - vf / 720) * s.width) % s.width) + s.width) % s.width,
      y0 = this.hor - 58 * ph,
      w1 = Math.min(vf * deg, s.width - sx);
    g.globalAlpha = a;
    g.drawImage(s, sx, 0, w1, s.height, 0, y0, (W * w1) / (vf * deg) + 1, 72 * ph);
    if (w1 < vf * deg)
      g.drawImage(s, 0, 0, vf * deg - w1, s.height, (W * w1) / (vf * deg), y0, W * (1 - w1 / (vf * deg)), 72 * ph);
    g.globalAlpha = 1;
  }
  /** The morning sky as the blue hour shows it. */
  blue(D) {
    const d = this.dawn,
      q = smooth(0.34, 0.94, D.k);
    if (q >= 1) return d.sky;
    if (Math.abs(q - d.q) > 0.012) {
      d.q = q;
      const c = (d.tint ||= canvas(1280, 256)),
        g = c.getContext('2d');
      g.globalCompositeOperation = 'copy';
      g.drawImage(d.sky, 0, 0, 1280, 256);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = `rgb(${mix([0.115, 0.18, 0.37], [1, 1, 1], q).map((v) => (Math.sqrt(v) * 255) | 0)})`;
      g.fillRect(0, 0, 1280, 256);
    }
    return d.tint;
  }
  /** Moon, first glow and sun, birds, the festival wheel and the lighthouse beam. */
  heavens(id, az, ph, t, D) {
    const g = this.g,
      d = DISC[id],
      at = (deg) => {
        const a = deg / 57.3 + az;
        return Math.cos(a) > 0.25 ? this.W / 2 + Math.tan(a) * this.foc : null;
      },
      halo = (x, y, r, sy, stops) => {
        const q = g.createRadialGradient(0, 0, 0, 0, 0, r);
        for (const [k, c] of stops) q.addColorStop(k, c);
        g.save();
        g.translate(x, y);
        g.scale(1, sy);
        g.fillStyle = q;
        g.fillRect(-r, -r, 2 * r, 2 * r);
        g.restore();
      };
    if (d && D.disc[1] > 0.01) {
      const x = at(d[0]),
        r = d[3] * ph;
      if (x !== null) {
        const y = this.hor - (d[1] + D.disc[0]) * ph,
          m = Math.max(...d[4]),
          c = d[4].map((v) => Math.round(255 * Math.sqrt(v / m))),
          k = (d[2] ? 0.8 : 1) * D.disc[1];
        g.globalCompositeOperation = 'lighter';
        halo(x, y, r * 7, 1, [
          [0, `rgba(${c},${0.5 * k})`],
          [0.18, `rgba(${c},${0.2 * k})`],
          [1, `rgba(${c},0)`],
        ]);
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = `rgba(${mix(c, [255, 250, 235], 0.42).map((v) => v | 0)},${0.9 * k})`;
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
      }
    }
    if (D.glow[2] > 0.01) {
      const x = at(D.glow[0]),
        c = D.glowC.map((v) => (255 * Math.min(1, v * 1.25)) | 0);
      if (x !== null)
        halo(x, this.hor, 46 * ph, 0.34, [
          [0, `rgba(${c},${0.62 * D.glow[2]})`],
          [0.45, `rgba(${c},${0.26 * D.glow[2]})`],
          [1, `rgba(${c},0)`],
        ]);
    }
    if (D.sun[3] > 0.01 && this.dawn) {
      const x = at(D.sun[0]),
        [, el, R, k] = D.sun;
      if (x !== null) {
        const y = this.hor - el * ph,
          r = R * ph,
          m = Math.max(...D.sunC),
          hot = smooth(4, 12, m),
          c = mix([255, 160, 92], [255, 208, 164], hot).map((v) => v | 0);
        halo(x, y, r * 11, 1, [
          [0, `rgba(${c},${0.85 * k})`],
          [0.13, `rgba(${c},${0.5 * k})`],
          [0.4, `rgba(${c},${0.17 * k})`],
          [1, `rgba(${c},0)`],
        ]);
        const S = (this.disc ||= canvas(128, 128)),
          q = S.getContext('2d'),
          u = this.dawn.mask,
          pd = u.width / 360,
          sp = R * 1.12;
        q.globalCompositeOperation = 'copy';
        q.fillStyle = 'rgba(0,0,0,0)';
        q.fillRect(0, 0, 128, 128);
        q.globalCompositeOperation = 'source-over';
        const b = q.createLinearGradient(0, 8, 0, 120);
        b.addColorStop(0, `rgb(255,${(234 + 18 * hot) | 0},${(166 + 66 * hot) | 0})`);
        b.addColorStop(1, `rgb(255,${(176 + 72 * hot) | 0},${(84 + 118 * hot) | 0})`);
        q.fillStyle = b;
        q.beginPath();
        q.arc(64, 64, 57, 0, 7);
        q.fill();
        q.globalCompositeOperation = 'destination-in';
        q.drawImage(u, (D.sun[0] + 180 - sp) * pd, (58 - el - sp) * pd, 2 * sp * pd, 2 * sp * pd, 0, 0, 128, 128);
        g.globalAlpha = Math.min(1, k * 1.6);
        g.drawImage(S, x - sp * ph, y - sp * ph, 2 * sp * ph, 2 * sp * ph);
        g.globalAlpha = 1;
      }
    }
    if (D.flock && D.birds > 0.02) {
      const n = D.flock === 2 ? 6 : 9,
        P = D.flock === 2 ? 1e9 : 32,
        u = t % P,
        w = Math.floor(t / P) % 2 ? -1 : 1;
      if (u < 18 || n === 6) {
        g.strokeStyle = `rgba(34,27,30,${0.8 * D.birds * (n === 6 ? 1 : smooth(0, 1.5, u) * smooth(18, 16.5, u))})`;
        g.lineJoin = g.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          const s = i * 2.4,
            q = Math.ceil(i / 2) * (i % 2 ? 1 : -1),
            a =
              D.flock === 2
                ? 4 + 12 * Math.cos(t * (0.24 + 0.03 * i) + s)
                : D.sun[0] + (u - 9) * 9 * w + (D.flock === 3 ? -Math.abs(q) * 2.5 * w : Math.sin(s * 3) * 8),
            e = D.flock === 2 ? 9 + 2.6 * Math.sin(t * 0.4 + s) : 7 + (D.flock === 3 ? q * 1.1 : Math.sin(s * 5) * 2.2),
            x = at(a);
          if (x === null) continue;
          const y = this.hor - e * ph,
            r = (0.62 + 0.2 * Math.sin(s)) * ph * (D.flock === 1 ? 0.75 : 1.2),
            f = Math.sin(t * (D.flock === 1 ? 9 : 5) + s * 2);
          g.lineWidth = Math.max(1, r * 0.22);
          g.beginPath();
          g.moveTo(x - r, y - f * r * 0.25);
          g.lineTo(x - r * 0.42, y - f * r * 0.5 - r * 0.12);
          g.lineTo(x, y);
          g.lineTo(x + r * 0.42, y - f * r * 0.5 - r * 0.12);
          g.lineTo(x + r, y - f * r * 0.25);
          g.stroke();
        }
        g.lineCap = 'butt';
        g.lineJoin = 'miter';
      }
    }
    if (id === 'camp') {
      const [x, y, z, R] = WHEEL,
        h = this.project(x, y, z),
        on = D.lamps;
      if (h && on < 0.98) {
        g.strokeStyle = `rgba(66,48,52,${0.75 * (1 - on)})`;
        g.lineWidth = Math.max(1, 0.05 * h.s);
        g.beginPath();
        g.arc(h.x, h.y, R * h.s, 0, 7);
        g.moveTo(h.x + R * h.s * 0.9, h.y);
        g.arc(h.x, h.y, R * h.s * 0.9, 0, 7);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * 6.283 + t * 0.11;
          g.moveTo(h.x, h.y);
          g.lineTo(h.x + Math.cos(a) * R * h.s, h.y - Math.sin(a) * R * h.s);
        }
        for (const s of [-1, 1]) {
          g.moveTo(h.x, h.y);
          g.lineTo(h.x + s * R * 0.5 * h.s, h.y + R * 1.25 * h.s);
        }
        g.stroke();
      }
      if (h && on > 0.02) {
        g.globalAlpha = on;
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * 6.283 + t * 0.11,
            q = R * h.s,
            s = Math.max(1.5, 0.13 * h.s) * (1 + 0.4 * Math.sin(i * 1.05 - t * 2.6));
          g.fillStyle = ['rgba(255,170,70,.9)', 'rgba(255,110,150,.9)', 'rgba(120,180,255,.9)', 'rgba(255,220,140,.9)'][i % 4];
          g.beginPath();
          g.arc(h.x + Math.cos(a) * q, h.y - Math.sin(a) * q, s, 0, 7);
          g.fill();
          if (i % 3 === 0) {
            g.strokeStyle = 'rgba(150,110,160,.16)';
            g.lineWidth = 1;
            g.beginPath();
            g.moveTo(h.x, h.y);
            g.lineTo(h.x + Math.cos(a) * q, h.y - Math.sin(a) * q);
            g.stroke();
          }
        }
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
      }
    }
    if (id === 'coast' && D.lamps > 0.05) {
      const [x, y, z] = LAMP,
        dx = Math.cos(t * 0.55),
        dz = Math.sin(t * 0.55);
      g.globalCompositeOperation = 'lighter';
      for (const s of [-1, 1]) {
        let last = this.project(x, y, z);
        for (let i = 1; i <= 9 && last; i++) {
          const u = i / 9,
            p = this.project(x + dx * s * u * 26, y - u * 0.5, z + dz * s * u * 26);
          if (!p) break;
          g.strokeStyle = `rgba(255,226,170,${0.2 * D.lamps * (1 - u) ** 1.3})`;
          g.lineWidth = Math.max(1, (0.12 + u * 1.5) * p.s);
          g.beginPath();
          g.moveTo(last.x, last.y);
          g.lineTo(p.x, p.y);
          g.stroke();
          last = p;
        }
      }
      g.globalCompositeOperation = 'source-over';
    }
  }
  aurora(az, ph, t, on = 1) {
    if (!this.veil) {
      const c = (this.veil = document.createElement('canvas'));
      c.width = 4;
      c.height = 128;
      const q = c.getContext('2d'),
        l = q.createLinearGradient(0, 128, 0, 0);
      l.addColorStop(0, 'rgba(20,255,140,0)');
      l.addColorStop(0.1, 'rgba(40,255,150,.95)');
      l.addColorStop(0.35, 'rgba(30,200,130,.45)');
      l.addColorStop(0.75, 'rgba(110,60,190,.18)');
      l.addColorStop(1, 'rgba(110,40,190,0)');
      q.fillStyle = l;
      q.fillRect(0, 0, 4, 128);
    }
    const g = this.g,
      n = 64,
      w = this.W / n;
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < n; i++) {
        const x = Math.atan(((i + 0.5) * w - this.W / 2) / this.foc) - az,
          b = 2.4 + k * 3.2 + 1.9 * Math.sin(x * (2.1 + k) + t * 0.05 + k * 2) + 1.4 * Math.sin(x * 5.3 - t * 0.07),
          r = 0.45 + 0.35 * Math.sin(x * 23 + t * 0.5 + k) * Math.sin(x * 9.1 - t * 0.23) + 0.2 * Math.sin(x * 47 + t * 0.9),
          a = sat(r) * (0.55 - 0.2 * k);
        if (a > 0.02) {
          g.globalAlpha = a * on;
          const y = this.hor - b * ph,
            h = (17 + 9 * r) * ph;
          g.drawImage(this.veil, i * w - 0.5, y - h, w + 1.5, h);
        }
      }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
  adapt(dt) {
    this.ft = this.ft * 0.92 + dt * 80;
    if (++this.fc < 40) return;
    this.fc = 0;
    const s = this.scale;
    if (this.ft > 40 && s > 0.3) this.scale = Math.max(0.3, s * 0.78);
    else if (this.ft < 19 && s < 1) this.scale = Math.min(1, s * 1.12);
    if (s !== this.scale) this.stale = true;
  }
  dispose() {}

  /* ---------- wood ---------- */
  /** Wrap a strip of the log sheet around the line A–B. `x0`,`x1` are metres along the log. */
  tube(A, B, row, x0, x1, alpha = 1, n = 12, shift = 0) {
    const g = this.g,
      sl = [],
      len = x1 - x0,
      e0 = this.project(...A),
      e1 = this.project(...B);
    if (e0 && e1) n = Math.min(40, Math.round(n * 0.7 + 34 * Math.abs(Math.log(e0.s / e1.s))));
    else n = 24;
    let last = null;
    for (let i = 0; i <= n; i++) {
      const k = i / n,
        p = this.project(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k);
      if (p && last) sl.push([last, p, x0 + (len * (i - 1)) / n, x0 + len * k]);
      last = p;
    }
    const near = sl.length && sl[0][0].d < sl[sl.length - 1][1].d;
    if (near) sl.reverse();
    for (const [p, q, a, b] of sl) {
      const al = typeof alpha === 'function' ? alpha((a + b) / 2) : alpha;
      if (al < 0.01) continue;
      let ex = q.x - p.x,
        ey = q.y - p.y;
      const l = Math.hypot(ex, ey) || 1e-3;
      let nx = -ey / l,
        ny = ex / l;
      if (ny < 0) {
        nx = -nx;
        ny = -ny;
      }
      if (ny < 0.35) {
        const k = sat((l / ((p.s * len) / n)) * 3);
        nx *= k;
        ny = Math.sqrt(1 - nx * nx);
      }
      const th = ((p.s + q.s) / 2) * LOG.tall,
        sx = (((a - shift) / LOG.half) * 0.5 + 0.5) * LOG.w,
        sw = ((b - a) / LOG.half) * 0.5 * LOG.w;
      if (sx < 0 || sx + sw > LOG.w + 0.5) continue;
      g.save();
      g.globalAlpha = al;
      g.transform(ex / sw, ey / sw, (nx * th) / LOG.h, (ny * th) / LOG.h, p.x - (nx * th) / 2, p.y - (ny * th) / 2);
      g.drawImage(this.logs, sx, row * LOG.h, sw, LOG.h, 0, 0, sw + (0.7 * sw) / l, LOG.h);
      g.restore();
    }
    g.globalAlpha = 1;
  }
  cap(P, ax, cell, glow = 0) {
    const p = this.project(...P);
    if (!p) return;
    const hx = -ax[2],
      hz = ax[0],
      q = this.project(P[0] + hx * 0.236, P[1], P[2] + hz * 0.236);
    if (!q) return;
    const g = this.g,
      vx = this.px - P[0],
      vz = this.pz - P[2],
      face = (ax[0] * vx + ax[2] * vz) / (Math.hypot(vx, vz) || 1);
    if (face <= 0.1) return;
    const r = p.s * 0.236;
    g.save();
    g.transform(q.x - p.x, q.y - p.y, 0, r, p.x, p.y);
    g.beginPath();
    g.arc(0, 0, 1, 0, 7);
    g.clip();
    g.drawImage(this.logs, cell * 132 + 14, 9 * LOG.h + 20, 100, 104, -1.06, -1.06, 2.12, 2.12);
    if (glow) {
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(255,130,40,${glow})`;
      g.fillRect(-1, -1, 2, 2);
    }
    g.restore();
  }
  wood(f, S, dt, add) {
    const live = new Set(f.logs.map((l) => l.id));
    for (const b of f.breaks)
      if (!this.seen.has(b.id)) {
        this.seen.add(b.id);
        if (!this.fresh && S.t - b.t < 1.5) {
          const s = L.SLOTS[b.slot],
            o = this.known.get(b.id);
          for (const side of [-1, 1])
            this.halves.push({
              slot: b.slot,
              wood: b.wood,
              side,
              t: 0,
              y: o?.y ?? 0.45,
              vy: 2.3 + Math.random() * 0.5,
              a: 0,
              va: side * (2.0 + Math.random()),
              out: 0,
            });
          this.spray(s.x, 0.5, s.z, 40, 2.4, 3.8);
          this.shake(0.5);
          this.onBreak?.(s, b);
        }
      }
    for (const l of [...f.logs].sort((a, b) => a.at - b.at)) {
      const s = L.SLOTS[l.slot],
        e = L.axisOf(l.slot);
      let o = this.known.get(l.id);
      if (!o) {
        let rest = 0;
        for (const u of [-1, -0.5, 0, 0.5, 1]) rest = Math.max(rest, this.groundAt(s.x + e.x * u, s.z + e.z * u) + 0.21);
        for (const p of this.known.values())
          if (Math.hypot(L.SLOTS[p.slot].x - s.x, L.SLOTS[p.slot].z - s.z) < 1.3) rest = Math.max(rest, p.rest + 0.4);
        this.known.set(l.id, (o = { slot: l.slot, rest, y: rest, ice: l.frost, burn: l.burn, thud: this.fresh }));
      }
      const u = Math.max(0, 0.65 - (S.t - l.at));
      o.y = o.rest + 6.6 * u * (1.3 - u) * 0.9;
      o.burn = damp(o.burn, l.burn, 9, dt);
      o.ice = damp(o.ice, l.frost > 0 ? 0.35 + 0.65 * l.frost : 0, 7, dt);
      if (!u && !o.thud) {
        o.thud = true;
        this.shake(0.3);
        this.spray(s.x, 0.4, s.z, 12, 1.2, 1.6);
        this.onLand?.(s, 5);
      }
      this.log(l, o, S, add, landed(f, l), S.hint?.log?.id === l.id);
    }
    for (const k of [...this.known.keys()]) if (!live.has(k)) this.known.delete(k);
    this.fresh = false;
    for (const h of this.halves) {
      h.t += dt;
      h.vy -= 10 * dt;
      h.y += h.vy * dt;
      h.out = Math.min(0.55, h.out + dt * 0.8);
      h.a += h.va * dt;
      const c = L.alongLog(h.slot, h.side * (0.66 + h.out)),
        e = L.axisOf(h.slot),
        fl = this.groundAt(c.x, c.z) + 0.22;
      if (h.y < fl) {
        h.y = fl;
        h.vy = Math.abs(h.vy) > 0.8 ? -h.vy * 0.25 : 0;
        h.va *= Math.exp(-dt * 9);
        h.a *= Math.exp(-dt * 3);
      }
      const ca = Math.cos(h.a),
        sa = Math.sin(h.a),
        at = (u) => [c.x + e.x * u * ca, h.y + u * sa, c.z + e.z * u * ca],
        q = ROW[h.wood] ?? 0;
      add(c.x, h.y, c.z, () => {
        const a = sat((3 - h.t) * 1.2),
          A = at(-0.6),
          B = at(0.6),
          hot = h.side < 0 ? B : A,
          ax = [e.x * -h.side, 0, e.z * -h.side];
        this.g.globalAlpha = a;
        this.tube(A, B, 4 + q, h.side < 0 ? -1.32 : 0.06, h.side < 0 ? -0.06 : 1.32, a, 8);
        this.g.globalAlpha = a;
        this.cap(hot, ax, 3);
        this.g.globalAlpha = 1;
      });
    }
    this.halves = this.halves.filter((h) => h.t < 3);
  }
  log(l, o, S, add, down, hinted) {
    const g = this.g,
      c = L.SLOTS[l.slot],
      e = L.axisOf(l.slot),
      A = [c.x - e.x * 1.32, o.y, c.z - e.z * 1.32],
      B = [c.x + e.x * 1.32, o.y, c.z + e.z * 1.32],
      s = seamOf(l),
      along = (s.x - c.x) * e.x + (s.z - c.z) * e.z,
      q = ROW[l.wood] ?? 0,
      burn = o.burn,
      reach = 0.1 + burn * 1.05;
    if (
      S.mode === 'title' &&
      [A, B].some((e2) => {
        const p = this.project(...e2);
        return !p || p.d < 1.15;
      })
    )
      return;
    add(c.x, o.y, c.z, () => {
      {
        const a = this.project(A[0], o.y - 0.24, A[2]),
          b = this.project(B[0], o.y - 0.24, B[2]);
        if (a && b) {
          g.strokeStyle = 'rgba(4,2,1,.42)';
          g.lineCap = 'round';
          g.lineWidth = ((a.s + b.s) / 2) * 0.34;
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
          g.stroke();
          g.lineCap = 'butt';
        }
      }
      const k = l.wood === 'hollow' ? 1 : l.wood === 'wet' ? 2 : 0,
        A2 = [c.x - e.x * 1.285, o.y, c.z - e.z * 1.285],
        B2 = [c.x + e.x * 1.285, o.y, c.z + e.z * 1.285];
      this.tube(A, B, q, -1.32, 1.32, 1, 12);
      if (o.ice > 0.03) this.tube(A, B, 8, -1.32, 1.32, sat(o.ice), 10);
      this.cap(A2, [-e.x, 0, -e.z], k);
      this.cap(B2, [e.x, 0, e.z], k);
      if (burn > 0.01) {
        const v = smooth(0.01, 0.16, burn);
        this.tube(A, B, 4 + q, -1.32, 1.32, (x) => v * smooth(reach, reach * 0.42, Math.abs(x - along)), 22, along * 0.5);
      }
      const m = this.project(s.x, o.y + 0.1, s.z);
      if (m && down) {
        const pul = 0.6 + 0.4 * Math.sin(this.t * 3),
          r = m.s * (0.2 + 0.42 * burn),
          a = (hinted ? 0.3 : 0.12) * pul + 0.55 * burn,
          h = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, r);
        h.addColorStop(0, `rgba(255,${(150 + 60 * burn) | 0},70,${a})`);
        h.addColorStop(1, 'rgba(255,80,10,0)');
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = h;
        g.fillRect(m.x - r, m.y - r, r * 2, r * 2);
        g.globalCompositeOperation = 'source-over';
      }
    });
  }

  /* ---------- flames ---------- */
  lit(q, v, dt, add, last, gust) {
    const g = this.g,
      out = q.out != null;
    let gr = 0,
      gold = 0;
    if (q.fan && !out) {
      const c = q.held,
        s = q.flare;
      if (c < s - DIP) gr = (0.3 * c) / (s - DIP);
      else if (c < s) gr = -0.1;
      else if (c < s + FLARE) {
        gold = 1;
        gr = 0.5;
      } else gr = 0.3 * sat(1 - (c - s - FLARE) / 260);
    }
    v.gold = damp(v.gold, gold, 30, dt);
    v.h = damp(
      v.h,
      (out ? 0.12 : 1.4 * (0.3 + 0.7 * sat(q.warmth) ** 0.65)) * (1 + gr) * (1 + 0.1 * q.rush) * (0.02 + 0.98 * last),
      gold ? 30 : 12,
      dt,
    );
    v.x = q.x;
    v.z = q.z;
    v.y = damp(v.y, this.heightAt(q.x, q.z), 14, dt);
    v.lx = damp(
      v.lx,
      (-(q.vx * this.rx + q.vz * this.rz) * 0.11 + gust * 0.35 * (q.sheltered ? 0.3 : 1)) * (1 - v.gold * 0.8),
      7,
      dt,
    );
    v.fr = (v.fr + dt * (q.fan ? 38 : 27)) % 64;
    add(q.x, v.y, q.z, (p) => {
      const hh = v.h * p.s,
        ww = hh * 0.46,
        i = v.fr | 0,
        k = v.fr - i,
        cell = (n) => [(n % 8) * this.fw, Math.floor((n % 64) / 8) * this.fh],
        r = hh * 0.95,
        halo = g.createRadialGradient(p.x, p.y - hh * 0.4, 0, p.x, p.y - hh * 0.4, r);
      g.save();
      g.globalCompositeOperation = 'lighter';
      halo.addColorStop(0, v.gold > 0.4 ? 'rgba(255,206,120,.34)' : 'rgba(255,120,36,.24)');
      halo.addColorStop(1, 'rgba(255,90,20,0)');
      g.globalAlpha = last;
      g.fillStyle = halo;
      g.fillRect(p.x - r, p.y - hh * 0.4 - r, r * 2, r * 2);
      g.transform(1, 0, -v.lx, 1, v.lx * p.y, 0);
      const draw = (n, a) => {
        const [sx, sy] = cell(n);
        g.globalAlpha = a * last;
        g.drawImage(this.flame, sx, sy, this.fw, this.fh, p.x - ww / 2, p.y - hh + p.s * 0.05, ww, hh);
      };
      g.globalCompositeOperation = 'screen';
      draw(i, 1 - k * 0.5);
      draw((i + 1) % 64, k);
      if (v.gold > 0.3) {
        g.globalCompositeOperation = 'lighter';
        draw(i, v.gold * 0.8);
      }
      g.restore();
    });
  }

  /* ---------- objects ---------- */
  thing(b, S, dt, add, f) {
    const g = this.g,
      k = b.task,
      kind = b.kind === 'cone' ? 'cone' : bodyKind(b.kind),
      y = this.groundAt(b.x, b.z),
      e = k ? sat((S.t - k.at) / Math.max(0.01, k.on - k.at)) : 1,
      reach = k && HANDS.has(b.kind) && b.kind !== 'poker',
      cell = SHEET[kind] ? kind : null;
    let x = k?.fx != null ? k.fx + (b.x - k.fx) * e : b.x,
      z = k?.fz != null ? k.fz + (b.z - k.fz) * e : b.z,
      up = k?.fx != null ? 6 * e * (1 - e) : (1 - e) * 3;
    let R = this.roll.get(b.key);
    if (!R) this.roll.set(b.key, (R = { x, z, a: 0, side: b.x * this.rx + b.z * this.rz >= 0 ? 1 : -1 }));
    if (reach) {
      // the camper's gloved hand reaches in from the side, lets go and draws back
      const T = S.t - k.at,
        on = Math.max(0.1, k.on - k.at),
        out = Math.max(0, (T - on - 0.12) / 0.75),
        far = (1 - sat(T / on)) ** 3 + out * out,
        d = R.side * (0.05 + far * 4.4),
        hi = b.kind === 'grill' ? 1.02 : b.kind === 'coffee' ? 1.22 : 0.42,
        hx = b.x + this.rx * d,
        hz = b.z + this.rz * d,
        hy = y + hi + far * 1.5;
      up = 0;
      if (T < on) {
        x = hx;
        z = hz;
        up = far * 1.5 + 0.08;
        R.x = x;
        R.z = z;
      }
      if (out < 1.4)
        add(hx - this.fx * 0.05, hy, hz - this.fz * 0.05, (p) => {
          const q = p.s / 170,
            I = this.hand;
          g.save();
          g.translate(p.x, p.y);
          g.scale(R.side * q, q);
          g.drawImage(I, -0.85 * 170, -0.95 * 170);
          g.restore();
        });
    }
    const dx = (x - R.x) * this.rx + (z - R.z) * this.rz;
    if (Math.abs(dx) < 0.5) R.a += dx / 0.19;
    R.x = x;
    R.z = z;
    if (this.roll.size > 40) this.roll.delete(this.roll.keys().next().value);
    add(x, y, z, (p) => {
      const s = p.s,
        blob = (r, a, dy = 0) => {
          g.fillStyle = `rgba(3,2,1,${a})`;
          g.beginPath();
          g.ellipse(p.x, p.y + dy, r * s, r * s * 0.36, 0, 0, 7);
          g.fill();
        },
        glow = (r, c, dy = 0, sq = 1) => {
          const R2 = r * s;
          g.save();
          g.translate(p.x, p.y + dy * s);
          g.scale(1, sq);
          g.globalCompositeOperation = 'lighter';
          const q = g.createRadialGradient(0, 0, 0, 0, 0, R2);
          q.addColorStop(0, c);
          q.addColorStop(1, 'rgba(255,80,10,0)');
          g.fillStyle = q;
          g.fillRect(-R2, -R2, R2 * 2, R2 * 2);
          g.restore();
        };
      const put = (name, { rot = 0, k: kk = 1, lift = 0, a = 1 } = {}) => {
        const [i, half, cy] = SHEET[name],
          h = half * s * kk,
          Y = p.y - (cy * kk + lift) * s;
        g.save();
        g.globalAlpha = a;
        g.translate(p.x, Y);
        if (rot) g.rotate(rot);
        g.drawImage(this.things, (i % 5) * CELL, Math.floor(i / 5) * CELL, CELL, CELL, -h, -h, h * 2, h * 2);
        g.restore();
      };
      if (kind === 'cone') {
        blob(0.24, 0.5);
        put('cone', { rot: R.a * 0.5, lift: 0.02 });
        const near = Math.max(0, 0.55 - (Math.hypot(b.x, b.z) - f.radius) * 1.4);
        if (near > 0.02) glow(0.36, `rgba(255,120,30,${Math.min(0.8, near * 0.5)})`, -0.24);
      } else if (kind === 'coal') {
        glow(0.95, 'rgba(255,110,30,.42)', -0.05, 0.45);
        blob(0.2, 0.5);
        put('coal', { rot: R.a, lift: up });
        glow(0.42, `rgba(255,140,50,${0.45 + 0.3 * (k?.p || 0)})`, -0.17 - up);
        if (Math.random() < dt * 9) this.bits.push({ x, y: y + 0.3 + up, z, vx: 0, vy: 0.8, vz: 0, t: 0, l: 1.2, up: 1 });
      } else if (kind === 'smolder') {
        const v = 0.4 + 0.6 * Math.min(1, (S.t - k.on) / 13),
          fl = 0.8 + 0.2 * Math.sin(this.t * 7);
        glow(0.75 * v + 0.2, `rgba(255,110,26,${0.75 * fl})`, 0, 0.42);
        glow(0.34, `rgba(255,190,90,${0.55 * fl})`, 0, 0.42);
        if (Math.random() < dt * 12)
          this.bits.push({
            x: x + (Math.random() - 0.5) * 0.5,
            y: y + 0.1,
            z: z + (Math.random() - 0.5) * 0.5,
            vx: 0,
            vy: 0.7,
            vz: 0,
            t: 0,
            l: 1.3,
            up: 1,
          });
      } else if (kind === 'sand') {
        const q = Math.min(1, (S.t - k.at) / 0.7) * (1 - (k.p || 0) * 0.85);
        put('sand', { k: 0.95 * (0.4 + 0.6 * q), a: 0.3 + 0.7 * q });
      } else if (kind === 'vent') {
        put('vent');
        glow(0.36, `rgba(255,140,50,${0.15 + 0.85 * (k.p || 0)})`, 0, 0.42);
      } else if (kind === 'paper') {
        put('paper', { a: 1 - (k.p || 0) * 0.7 });
        if (k.p > 0.02) glow(0.5, `rgba(255,140,40,${0.35 + 0.5 * k.p})`, -0.15, 0.7);
      } else if (kind === 'grill' || kind === 'coffee') {
        blob(0.42, 0.45);
        put(kind);
        const hot = k.h || 0,
          w = 0.8 * s,
          X = p.x - w / 2,
          Y = p.y - (kind === 'coffee' ? 1.26 : 1.12) * s;
        g.fillStyle = 'rgba(10,7,5,.75)';
        g.fillRect(X - 2, Y - 2, w + 4, 9);
        g.fillStyle = 'rgba(255,214,140,.35)';
        g.fillRect(X + w * 0.4, Y, w * 0.4, 5);
        g.fillStyle = hot > 0.8 ? '#ff6a4a' : hot >= 0.4 ? '#ffd48a' : '#9fc4dc';
        g.fillRect(X, Y, w * sat(hot), 5);
      } else if (DODGE.has(kind)) {
        const u = sat((S.t - k.at) / (k.due - k.at));
        if (kind === 'poker') this.irons.set(b.key, { x, y, z, side: R.side, u, gone: 0, live: true });
        const c = kind === 'poker' ? '255,150,70' : '150,215,255';
        g.strokeStyle = `rgba(${c},.95)`;
        g.lineWidth = 2.5;
        for (const r of [IMPACT_RADIUS, IMPACT_RADIUS * (1 - u)]) {
          g.beginPath();
          g.ellipse(p.x, p.y, Math.max(1, r * s), Math.max(1, r * s * 0.42), 0, 0, 7);
          g.stroke();
        }
        blob(IMPACT_RADIUS * u, 0.5 * u);
        if (u > 0.72) {
          const fall = 1 - ((u - 0.72) / 0.28) ** 2;
          if (kind !== 'poker') put('drop', { lift: fall * 6, k: kind === 'splash' ? 1.4 : 1.1 });
        }
      } else if (cell) {
        const leaf = /leaf/.test(kind);
        blob(leaf ? 0.2 : 0.26, 0.45);
        put(kind, {
          rot: leaf ? Math.sin(this.t * 2 + b.id) * 0.1 : kind === 'bottle' ? 0 : R.a,
          lift: up + (leaf ? 0.04 : 0),
          k: leaf ? 1.15 : 1,
        });
      }
    });
  }
}
