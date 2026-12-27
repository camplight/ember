// stage.js — puts it together: lights the set, moves the camera, keeps the frame rate.
import { THREE, QUALITY, sharedUniforms, texture, props } from './util.js';
import { loadBed, makeBed, bedY } from './bed.js';
import { Pile } from './wood.js';
import { Flames } from './flames.js';
import { Sparks } from './sparks.js';
import { Post } from './post.js';
import { World, LOOK, groundY } from './world.js';
import { Things } from './things.js';
import * as L from '../sim/land.js';
import { FLARE, DIP, CYCLE } from '../sim/events.js';

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const mix = (a, b, k) => a + (b - a) * k,
  sat = (x) => Math.max(0, Math.min(1, x)),
  smooth = (a, b, x) => {
    const t = sat((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };

/** Is WebGL being faked on the processor? Then the CPU renderer is ten times faster. */
export const faked = (gl) => {
  const e = gl.getExtension('WEBGL_debug_renderer_info');
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(
    String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)),
  );
};
export function pickQuality(want) {
  const forced = new URLSearchParams(location.search).get('q') || want;
  if (QUALITY[forced]) return { ...QUALITY[forced] };
  const phone = matchMedia('(pointer: coarse)').matches,
    cores = navigator.hardwareConcurrency || 4;
  let gpu = '';
  try {
    const g = document.createElement('canvas').getContext('webgl2'),
      e = g?.getExtension('WEBGL_debug_renderer_info');
    gpu = String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g?.getParameter(g.RENDERER) || '');
    g?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    /* keep the default */
  }
  const n = (re) => +(gpu.match(re)?.[1] || 0),
    ad = n(/adreno[^\d]*(\d{3})/i),
    ma = n(/mali-g(\d+)/i),
    weak = (ad && ad < 640) || (ma && (ma < 71 || ma === 610 || ma === 615)) || /powervr|mali-[4t]/i.test(gpu);
  if (phone) return { ...(weak || (cores <= 4 && !/apple/i.test(gpu)) ? QUALITY.low : QUALITY.mid) };
  return { ...(/intel|mali|adreno/i.test(gpu) || cores <= 4 ? QUALITY.mid : QUALITY.high) };
}

/** Offset toward an objective: full strength nearby, fading out when it is far away. */
const clampV = (x, z, m, far) => {
  const l = Math.hypot(x, z);
  if (l < 0.01 || l > far) return [0, 0];
  const k = Math.min(1, m / l) * sat((far - l) / 1.2);
  return [x * k, z * k];
};

export class Stage {
  constructor(canvas, q = pickQuality()) {
    this.q = q;
    this.canvas = canvas;
    const r = (this.r = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: !!new URLSearchParams(location.search).get('debug'),
    }));
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.autoClear = false;
    r.setPixelRatio(1);
    r.debug.checkShaderErrors = true;
    r.debug.onShaderError = (gl, prog, vs, fs) => {
      this.broken = (gl.getProgramInfoLog(prog) || gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(vs) || 'shader')
        .trim()
        .slice(0, 300);
      console.warn('Ember shader:', this.broken);
    };
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(38, 1, 0.08, 90);
    this.U = sharedUniforms(q);
    this.post = new Post(r, q, this.U);
    this.flames = new Flames(this.U, q);
    this.sparks = new Sparks(this.U, q);
    this.pile = new Pile(this.scene, this.U, q);
    this.time = 0;
    this.looks = new Map();
    this.rings = [];
    this.trauma = 0;
    this.scale = 1;
    this.ft = 16;
    this.fc = 0;
    this.fade = 1;
    this.fadeTo = 1;
    this.pos = new THREE.Vector3(0, 1.5, 4.5);
    this.look = new THREE.Vector3(0, 0.4, 0);
    this.want = new THREE.Vector3();
    this.wantLook = new THREE.Vector3();
    this.kick = 0;
    this.yaw = 0;
    this.dist = 1;
    this.focus = 3.5;
    this.reduced = false;
    this.emberAcc = 0;
    this.wet = 0;
    this.melt = 0;
    this.exp = 1;
    this.slow = 1;
    this.mode = 'title';
    this.modeT = 0;
    this.light = 1;
    this.probes = 0;
    this.frames = 0;
    this.heat = 0.84;
    this.ash = 0;
  }
  async load(progress = () => {}) {
    let done = 0;
    const jobs = [],
      add = (p) => {
        jobs.push(p);
        return p.then((v) => {
          progress(++done / jobs.length);
          return v;
        });
      };
    let kit, bed;
    const a = add(loadBed()),
      b = add(texture('noise.webp', { aniso: 1 })),
      c = add(texture('char.webp', { aniso: this.q.aniso })),
      d = add(props()),
      e = add(this.pile.load()),
      f = add(this.flames.load()),
      g = add(a.then(() => makeBed(this.q, this.U, this.q.aniso)));
    [, this.U.tNoise.value, this.U.tChar.value, kit, , , bed] = await Promise.all([a, b, c, d, e, f, g]);
    this.kit = kit;
    this.scene.add(bed);
    this.bed = bed;
    this.world = new World(this.scene, this.U, this.q, kit);
    this.things = new Things(this.scene, this.U, this.q, kit, this.world);
    await this.things.load();
    this.pile.onLand = (o, v) => {
      this.dust(o.x, o.z, v);
      this.shake(0.1 + v * 0.035, o.x, o.z);
      this.onLand?.(o, v);
    };
    this.pile.onBreak = (o, br) => this.burst(o, br);
    this.world.onBolt = () => this.onBolt?.();
    this.resize();
  }
  /** `sky` is skyAt() for the moment the scene opens, so a morning scene is born in daylight. */
  async setScene(id, instant = false, sky = L.skyAt(0)) {
    if (this.sceneId === id || this.building === id) return;
    this.building = id;
    if (!instant && this.sceneId) {
      this.fadeTo = 0.0;
      await Promise.all([
        this.world.textures(id),
        sky.light > 0 ? this.world.dawn(id).catch(() => {}) : null,
        new Promise((r) => setTimeout(r, 420)),
      ]);
    }
    if (this.building !== id || !(await this.world.build(id, sky))) return;
    this.sparks.bulbs(this.world.bulbs);
    this.sceneId = id;
    this.building = null;
    this.fadeTo = 1;
    if (instant) this.fade = 1;
    this.lookNow = LOOK[id];
  }
  /** Compile every shader while the title is up, off the main thread where the browser can, and keep one of each alive so no later scene or object has to stop the film. */
  async warmUp() {
    if (this.kept) return;
    const s = new THREE.Scene(),
      g = new THREE.BufferGeometry();
    this.kept = s;
    for (const k of [
      'cone',
      'coal',
      'ice',
      'potato',
      'bottle',
      'dryleaf',
      'sand',
      'vent',
      'paper',
      'grill',
      'coffee',
      'smolder',
      'drop',
      'poker',
    ]) {
      const it = this.things.make(k, 1);
      this.things.root.remove(it.g);
      s.add(it.g);
    }
    for (const m of this.world.samples()) s.add(new THREE.Mesh(g, m));
    s.add(new THREE.Mesh(g, this.sparks.bulbMat()));
    for (const k of Object.keys(this.pile.kit)) s.add(new THREE.Mesh(g, this.pile.material(k)));
    const go = async (x) => {
      try {
        await (this.r.compileAsync ? this.r.compileAsync(x, this.cam) : this.r.compile(x, this.cam));
      } catch {
        /* best effort: they compile on first use instead */
      }
    };
    await go(s);
    await go(this.sparks.scene);
    await go(this.flames.scene);
  }
  resize() {
    const w = Math.max(2, this.canvas.clientWidth || innerWidth),
      h = Math.max(2, this.canvas.clientHeight || innerHeight),
      dpr = Math.min(devicePixelRatio || 1, 2) * this.q.scale;
    let k = dpr * this.scale;
    const px = w * h * k * k;
    if (px > this.q.maxPixels) k *= Math.sqrt(this.q.maxPixels / px);
    const W = Math.max(2, Math.round(w * k)),
      H = Math.max(2, Math.round(h * k));
    if (W === this.W && H === this.H) return;
    this.W = W;
    this.H = H;
    this.r.setSize(W, H, false);
    this.post.size(W, H);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.cssW = w;
    this.cssH = h;
  }
  shake(v, x, z) {
    if (this.reduced) return;
    let k = 1;
    if (x !== undefined && this.me) k = 1 / (1 + 0.35 * Math.hypot(x - this.me.x, z - this.me.z));
    this.trauma = Math.min(1, this.trauma + v * k);
  }
  dust(x, z, v) {
    const n = Math.min(26, 6 + v * 4) * (this.reduced ? 0.4 : 1),
      t = this.time;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28,
        s = 0.5 + Math.random() * 1.5;
      this.sparks.emit(
        x + Math.cos(a) * 0.3,
        bedY(x, z) + 0.12,
        z + Math.sin(a) * 0.3,
        Math.cos(a) * s,
        0.9 + Math.random() * 1.8,
        Math.sin(a) * s,
        { life: 0.6 + Math.random() * 0.9, size: 0.0038, heat: 1.0, kind: 1, now: t },
      );
    }
    this.flames.puff(x, bedY(x, z) + 0.15, z, { vy: 0.35, size: 1.0, life: 1.6, alpha: 0.34, now: t });
  }
  burst(o, b) {
    const t = this.time,
      n = Math.round((this.reduced ? 22 : 64) * (this.q.name === 'low' ? 0.5 : 1)),
      y = o.y + 0.1;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28,
        up = Math.random(),
        s = 1.2 + Math.random() * 3.4;
      this.sparks.emit(
        o.x + (Math.random() - 0.5) * 0.2,
        y,
        o.z + (Math.random() - 0.5) * 0.2,
        Math.cos(a) * s * (1 - up * 0.6),
        1.2 + up * 4.6,
        Math.sin(a) * s * (1 - up * 0.6),
        {
          life: 0.7 + Math.random() * 1.7,
          size: 0.003 + Math.random() * 0.0045,
          heat: 1.15 + Math.random() * 0.4,
          kind: i % 3 ? 1 : 0,
          now: t,
        },
      );
    }
    if (b.wood === 'resin')
      for (let i = 0; i < n * 0.6; i++) {
        const a = Math.random() * 6.28,
          q = 0.4 + Math.random() * 2.2;
        this.sparks.emit(
          o.x + o.ax * (Math.random() - 0.5),
          y,
          o.z + o.az * (Math.random() - 0.5),
          Math.cos(a) * q,
          1.6 + Math.random() * 3.4,
          Math.sin(a) * q,
          { life: 0.8 + Math.random() * 1.2, size: 0.005 + Math.random() * 0.0045, heat: 1.5, kind: 1, now: t },
        );
      }
    for (let i = 0; i < 3; i++)
      this.flames.puff(o.x + (Math.random() - 0.5) * 0.4, y + 0.1 * i, o.z + (Math.random() - 0.5) * 0.4, {
        vy: 0.9 + i * 0.3,
        size: 0.8,
        life: 2.2,
        alpha: b.wood === 'wet' ? 0.55 : 0.34,
        dark: b.wood === 'resin' ? 0.5 : 0,
        now: t + i * 0.05,
      });
    this.shake(0.42, o.x, o.z);
    this.kick = Math.max(this.kick, 1 / (1 + Math.hypot(o.x - (this.me?.x ?? 0), o.z - (this.me?.z ?? 0)) * 0.5));
    if (!this.reduced) this.slow = 0.35;
    this.onBreak?.(o, b);
  }
  pulse(x, z, P, mine) {
    this.rings.unshift({ x, z, t: this.time, P });
    this.rings.length = Math.min(3, this.rings.length);
    const n = Math.round((this.reduced || !mine ? 10 : 34) * (0.4 + 0.6 * P)),
      y = groundY(x, z) + 0.16;
    for (let i = 0; i < n; i++) {
      const a = ((i + Math.random()) / n) * 6.283,
        s = (3 + 4.6 * P) * (0.75 + Math.random() * 0.5);
      this.sparks.emit(
        x + Math.cos(a) * 0.12,
        y + Math.random() * 0.12,
        z + Math.sin(a) * 0.12,
        Math.cos(a) * s,
        0.5 + Math.random() * 0.8,
        Math.sin(a) * s,
        { life: 0.34 + Math.random() * 0.21, size: 0.0038, heat: 1.2 + 0.3 * P, kind: 2, now: this.time },
      );
    }
    if (mine && P >= 1) {
      this.shake(0.2);
      this.kick = Math.max(this.kick, 0.55);
    }
  }
  cheer(x, z, big) {
    const n = big ? 60 : 26,
      y = groundY(x, z) + 0.15;
    for (let i = 0; i < n * (this.reduced ? 0.4 : 1); i++) {
      const a = Math.random() * 6.28,
        s = Math.random() * 1.2;
      this.sparks.emit(
        x + Math.cos(a) * 0.2,
        y,
        z + Math.sin(a) * 0.2,
        Math.cos(a) * s,
        1.0 + Math.random() * 2.6,
        Math.sin(a) * s,
        { life: 1.1 + Math.random() * 1.6, size: 0.0038 + Math.random() * 0.006, heat: 1.35, kind: 0, now: this.time },
      );
    }
  }
  /** Meltwater runs into the coals: the bed hisses, goes dark and dries again. */
  flood() {
    this.wet = 1;
    this.steamT = 2.4;
    this.shake(0.3);
  }
  /** Iron on coals: a sheet of sparks and a puff of ash. */
  clash(x, z) {
    const y = groundY(x, z) + 0.14,
      t = this.time,
      n = (this.reduced ? 16 : 52) * (this.q.name === 'low' ? 0.6 : 1);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283,
        s = 1.4 + Math.random() * 3.6;
      this.sparks.emit(
        x + Math.cos(a) * 0.12,
        y,
        z + Math.sin(a) * 0.12,
        Math.cos(a) * s,
        0.8 + Math.random() * 3.2,
        Math.sin(a) * s,
        { life: 0.5 + Math.random() * 1.0, size: 0.004, heat: 1.45, kind: 1, now: t },
      );
    }
    for (let i = 0; i < 3; i++)
      this.flames.puff(x + (Math.random() - 0.5) * 0.5, y, z + (Math.random() - 0.5) * 0.5, {
        vy: 0.7,
        size: 0.9,
        life: 1.8,
        alpha: 0.36,
        now: t,
      });
  }
  steam(x, z, a = 0.4) {
    this.flames.puff(x, groundY(x, z) + 0.12, z, { vy: 1.0, size: 0.75, life: 2.0, alpha: a, now: this.time });
  }

  /** One film frame. `S`: { fire, t, me, flames, things, hint, mode, quiet } in display space. */
  frame(dt, S) {
    if (!this.world?.set) return;
    if (this.stale) {
      this.stale = false;
      this.resize();
    }
    dt = Math.min(dt, 0.1);
    this.slow = damp(this.slow, 1, 7, dt);
    const wdt = dt * this.slow;
    this.time += wdt;
    const t = this.time,
      U = this.U,
      f = S.fire,
      place = this.lookNow || LOOK.pine;
    U.uTime.value = t;
    this.modeT = S.mode === this.mode ? this.modeT + dt : 0;
    if (S.mode !== this.mode) this.mode = S.mode;
    /* shared air */
    const w = L.weatherAt(S.t, f.offset),
      g = L.gustAt(S.t, f.offset),
      wd = L.windAt(S.t, f.offset),
      rain = L.isWet(w.kind) ? Math.min(1, w.into / 0.8, w.left / 0.6 + 0.15) : 0;
    U.uGust.value.set(
      damp(U.uGust.value.x, wd.x * g, 2.5, dt),
      damp(U.uGust.value.y, g, 2.5, dt),
      damp(U.uGust.value.z, wd.z * g, 2.5, dt),
    );
    U.uDrift.value.addScaledVector(U.uGust.value, wdt);
    this.wet = rain > this.wet ? damp(this.wet, rain, 1.1, dt) : Math.max(0, this.wet - dt * 0.055);
    U.uWet.value = this.wet;
    U.uRain.value = damp(U.uRain.value, rain, 1.6, dt);
    this.heat = damp(this.heat, S.mode === 'end' ? 0.03 : f.heat, S.mode === 'end' ? 0.8 : 3, dt);
    this.ash = damp(this.ash, f.ash, 1.8, dt);
    this.choke = damp(
      this.choke || 0,
      f.smother != null && f.status === 'burning' ? 0.3 + 0.7 * sat(1 - (f.smother - S.t) / 10) : 0,
      f.smother != null ? 2.6 : 1.6,
      dt,
    );
    U.uHeat.value = (S.mode === 'title' ? 0.35 + 0.65 * this.heat : this.heat) * (1 - 0.62 * this.choke);
    {
      const k = this.reduced ? 0 : 0.11,
        q = Math.sin(t * 7.3) * Math.sin(t * 4.1 + 1) * 0.6 + Math.sin(t * 13.7 + 2) * Math.sin(t * 2.3) * 0.4;
      U.uEmber.value.setRGB(1, 0.315, 0.082).multiplyScalar(1 + k * q);
    }
    U.uAsh.value = this.ash;
    U.uBedR.value = damp(U.uBedR.value, f.radius, 2, dt);
    U.uFrost.value = this.sceneId === 'snow' ? 1 : 0;
    if (this.world.melt) this.world.melt.value = damp(this.world.melt.value, f.melt, 4, dt);
    if (this.world.slab) {
      const on = f.slab && S.t < f.slab.until;
      this.world.slab.value.set(f.slab ? f.slab.axis : -1, damp(this.world.slab.value.y, on ? 1 : 0, 3, dt), 0, 0);
    }
    this.world.update(dt, t, w.kind === 'squall', S.sky, S.soon, U.uRain.value);
    const look = this.world.now,
      snow = place.snowfall || 0;
    this.sparks.V.uLamp.value = look.lamps;
    this.sparks.weather(
      [
        rain * (w.kind === 'squall' ? 1 : 0.75),
        snow ? Math.min(1, snow + g * 0.5) : 0,
        this.sceneId === 'dunes' ? 0.12 + g : 0,
        (place.flies || 0) * look.flies,
        Math.min(1, 0.05 + this.ash * 0.95 + this.choke * 0.4),
      ],
      dt,
    );
    this.sparks.V.uCenter.value.set(this.look.x, 0, this.look.z);
    /* wood */
    const f2 = f.status === 'burning' || S.mode === 'title' ? f : { ...f, logs: f.logs };
    this.pile.sync(f2, S.t, S.crowd >= 4 ? 2.15 : 3.2);
    this.pile.update(wdt, f2, S.t, S.hint?.log?.id, S.flames);
    /* objects */
    const caps = this.pile.caps,
      lights = [];
    this.things.yaw = this.yaw;
    this.things.update(wdt, f, S.t, S.things, (x, z) => this.pile.topY(x, z), caps, lights);
    for (let i = 0; i < this.q.NC; i++) {
      const c = caps[i],
        a = U.uCapA.value[i],
        b = U.uCapB.value[i];
      if (c) {
        a.set(c[0], c[1], c[2], c[3]);
        b.set(c[4], c[5], c[6], c[7]);
      } else b.w = 0;
    }
    /* flames */
    const list = [],
      me = S.me;
    const near = me || { x: this.look.x, z: this.look.z };
    const seen = new Set();
    for (const p of S.flames) {
      seen.add(p.id);
      let v = this.looks.get(p.id);
      if (!v) {
        v = {
          y: groundY(p.x, p.z),
          h: 0.2,
          lx: 0,
          lz: 0,
          gold: 0,
          pow: 0,
          frame: Math.random() * 64,
          seed: Math.random(),
          cool: 0,
          al: 0,
          sm: 0,
        };
        this.looks.set(p.id, v);
        this.cheer(p.x, p.z, false);
      }
      this.flame(p, v, S, wdt, list);
    }
    for (const id of [...this.looks.keys()])
      if (!seen.has(id)) {
        const v = this.looks.get(id);
        if (v.x !== undefined) this.flames.puff(v.x, v.y + 0.3, v.z, { size: 0.7, alpha: 0.4, now: t });
        this.looks.delete(id);
      }
    this.me = me;
    this.goldMe = 0;
    if (me) {
      const v = this.looks.get(me.id);
      if (v) {
        me.y = v.y;
        this.goldMe = v.gold;
      }
    }
    const src = list
      .map((l) => ({
        x: l.x + l.lx * 0.35,
        y: l.y + l.h * 0.36,
        z: l.z + l.lz * 0.35,
        w: l.lum,
        gold: l.gold,
        me: l.me,
        d: Math.hypot(l.x - near.x, l.z - near.z) - (l.me ? 100 : 0),
      }))
      .filter((l) => l.w > 0.01);
    for (const q of lights)
      src.push({ x: q[0], y: q[1], z: q[2], w: q[3], gold: 0, d: Math.hypot(q[0] - near.x, q[2] - near.z) });
    if (f.slab && S.t < f.slab.until && this.sceneId === 'stone') {
      const s = L.slabAt(f.slab.axis);
      src.push({
        x: s.x,
        y: 0.42,
        z: s.z,
        w: 0.9 * (this.world.slab?.value.y || 0),
        gold: 1,
        d: Math.hypot(s.x - near.x, s.z - near.z),
      });
    }
    src.sort((a, b) => a.d - b.d);
    for (let i = 0; i < this.q.NF; i++) {
      const s = src[i],
        a = U.uFl.value[i],
        c = U.uFlC.value[i];
      if (s) {
        a.set(s.x, s.y, s.z, s.w);
        c.set(1, mix(0.5, 0.7, s.gold), mix(0.175, 0.36, s.gold));
      } else a.set(0, -9, 0, 0);
    }
    for (let i = 0; i < 3; i++) {
      const r = this.rings[i];
      U.uRing.value[i].set(r?.x || 0, r?.z || 0, r ? t - r.t : 9, r ? r.P : 0);
    }
    this.embers(wdt, f, S, g, rain, list);
    this.camera(dt, S, g);
    if (me) U.uMe.value.set(me.x, 0, me.z);
    else U.uMe.value.set(this.cam.position.x, 0, this.cam.position.z);
    U.uPix.value = (2 * Math.tan((this.cam.fov * Math.PI) / 360)) / Math.max(1, this.H);
    this.flames.set(list, this.cam.position);
    this.flames.V.uMist.value = (look.mist ?? 0.15) * (this.q.steps && !this.post.lean ? 0.62 : 1) * (1 + rain * 0.35);
    /* lens and film */
    const P = this.post,
      F = P.m.fin.uniforms,
      V = P.V,
      dn = this.cam.position;
    this.focus = damp(
      this.focus,
      me && S.mode !== 'end'
        ? Math.max(0.9, Math.hypot(me.x - dn.x, (me.y || 0.2) + 0.4 - dn.y, me.z - dn.z))
        : this.titleFocus || 4,
      5,
      dt,
    );
    const title = S.mode === 'title' || S.mode === 'end';
    V.uLens.value.set(this.focus, title ? 0.45 : 1.15, title ? 0.0085 : 0.0034, title ? 0.0165 : 0.0052);
    V.uTime.value = t;
    V.uNF.value.set(this.cam.near, this.cam.far);
    P.m.res.uniforms.uHaze.value = this.reduced ? 0.02 : 0.05 + 0.1 * this.heat;
    this.fade = damp(this.fade, this.fadeTo, this.fadeTo ? 2.6 : 9, dt);
    F.uGam.value.setScalar(1 + (this.light - 1) * 0.4);
    F.uLift.value.set(...look.lift);
    F.uGain.value.set(...look.gain);
    F.uSat.value = look.sat;
    F.uExp.value = look.exp * this.light * this.fade * (S.mode === 'end' ? mix(1, 0.85, sat(this.modeT / 4)) : 1);
    F.uBloom.value = 0.105;
    F.uDim.value = damp(F.uDim.value, S.mode === 'end' ? 0.55 : S.dim || 0, 2.2, dt);
    F.uVig.value = title ? 0.72 : 0.52;
    F.uCA.value = this.q.name === 'low' ? 0 : 0.0032 + this.kick * 0.016;
    F.uGrain.value = 0.03;
    F.uStreak.value = this.q.name === 'low' || this.post.lean ? 0 : 0.045 + 0.15 * (this.goldMe || 0) + 0.1 * this.kick;
    if (P.m.vol) {
      const a = look.air;
      P.m.vol.uniforms.uAir.value.set(a[0] * (1 + rain * 0.45 + this.ash * 0.15), a[1], a[2], 26);
      let green = 0;
      for (const l of f.logs) if (l.wood === 'wet' || l.wood === 'resin') green += l.burn;
      this.smoke = damp(
        this.smoke ?? 0.1,
        (S.mode === 'title' ? 0.1 : 0.05) +
          0.06 * Math.min(1.5, green) +
          0.1 * this.ash +
          0.85 * this.choke +
          0.35 * Math.max(0, (this.steamT || 0) / 2.4),
        1.2,
        dt,
      );
      P.m.vol.uniforms.uPlume.value.set(
        this.smoke * (S.mode === 'end' ? mix(1, 1.6, sat(this.modeT / 3)) : 1),
        0.1 + U.uGust.value.x * 0.55,
        -0.06 + U.uGust.value.z * 0.55,
        0,
      );
    }
    this.title(!!S.titleOn, dt);
    this.sparks.flush();
    this.r.info.autoReset = false;
    this.r.info.reset();
    P.run({ scene: this.scene, camera: this.cam, flames: this.flames, sparks: this.sparks, noise: U.tNoise.value });
    if (++this.frames % 45 === 0 && this.probes < 8) this.probe();
    this.adapt(dt);
  }
  flame(p, v, S, dt, list) {
    const out = p.out != null,
      ground = Math.max(groundY(p.x, p.z), this.pile.topY(p.x, p.z));
    v.y = damp(v.y, ground, ground > v.y ? 17 : 10, dt);
    v.x = p.x;
    v.z = p.z;
    // growth, dip and flare share one clock with the release calculation
    let grow = 0,
      gold = 0;
    if (p.fan && !out) {
      const c = p.held,
        s = p.flare;
      if (c < s - DIP) grow = 0.3 * smooth(0, s - DIP, c);
      else if (c < s) grow = 0.3 - 0.4 * Math.sin(sat((c - s + DIP) / DIP) * Math.PI * 0.5);
      else if (c < s + FLARE) {
        const k = (c - s) / FLARE;
        gold = 1 - 0.15 * k;
        grow = 0.52 - 0.1 * k;
      } else grow = 0.42 * (1 - smooth(s + FLARE, Math.min(CYCLE, s + FLARE + 260), c));
    }
    v.gold = gold > v.gold ? damp(v.gold, gold, 60, dt) : damp(v.gold, gold, 11, dt);
    let crowd = 0;
    for (const o of S.flames) if (o !== p && o.out == null && Math.hypot(o.x - p.x, o.z - p.z) < 0.9) crowd++;
    const warm = out ? 0.02 : 0.3 + 0.7 * Math.pow(sat(p.warmth), 0.65),
      rush = p.rush || 0;
    const last = S.mode === 'end' ? sat(1 - (this.modeT - 0.4) / 2.4) : 1;
    if (last < 1 && last > 0 && Math.random() < dt * 5)
      this.flames.puff(p.x, v.y + 0.15 + v.h * 0.6, p.z, { size: 0.5, vy: 0.65, alpha: 0.42, life: 2.8, now: this.time });
    const h =
      (0.02 + 0.98 * last) *
      (out ? 0.12 : 1.42) *
      warm *
      (1 + Math.min(0.24, crowd * 0.08)) *
      (1 + 0.1 * rush) *
      (1 + grow) *
      (p.me ? 1.04 : 1);
    v.h = damp(v.h, h, gold > 0.5 ? 34 : grow < 0 ? 26 : 9, dt);
    v.pow = damp(
      v.pow,
      out ? 0.05 : Math.min(1.34, 0.8 + 0.32 * sat(p.warmth) + 0.3 * rush + 0.1 * v.gold + (p.fan ? 0.12 : 0)),
      8,
      dt,
    );
    v.cool = damp(v.cool, out ? 1 : sat((0.55 - p.warmth) * 1.9), 4, dt);
    v.al = damp(v.al, out ? 0.25 : 1, 5, dt);
    const g = this.U.uGust.value,
      sh = p.sheltered ? 0.25 : 1,
      up = 1 - v.gold * 0.85,
      lx = (-p.vx * 0.105 + g.x * 0.62 * sh) * up,
      lz = (-p.vz * 0.105 + g.z * 0.62 * sh) * up;
    v.lx = damp(v.lx, lx * v.h, 7.5, dt);
    v.lz = damp(v.lz, lz * v.h, 7.5, dt);
    v.frame += dt * (27 + (p.fan ? 11 : 0) + rush * 13);
    const cz = this.cam.position,
      d = Math.hypot(p.x - cz.x, v.y - cz.y, p.z - cz.z),
      coc = (Math.max(0, Math.abs(d - this.focus) - 1.0) * 0.006) / Math.max(0.6, d * 0.3),
      fl = 0.9 + 0.1 * Math.sin(this.time * 17 + v.seed * 60) * Math.sin(this.time * 11.3 + v.seed * 90);
    list.push({
      me: p.me,
      x: p.x,
      y: v.y,
      z: p.z,
      w: Math.max(0.1, v.h * 0.445 * (1 + 0.1 * v.gold) * (1 + 0.12 * crowd * 0.5)),
      h: Math.max(0.1, v.h),
      lx: v.lx,
      lz: v.lz,
      phase: v.seed,
      frame: v.frame,
      gold: v.gold,
      power: v.pow,
      cool: v.cool,
      alpha: v.al * Math.min(1, last * 2.2),
      blur: Math.min(3.2, coc * 150),
      glow: v.pow * (0.5 + 0.55 * Math.min(1.9, v.h)) * v.al * last * (1 - v.gold * 0.42),
      lum: last * (out ? 0.05 : 2.5 * warm * v.pow * fl * (1 + 0.55 * v.gold)),
    });
    if (out && !v.dead) {
      v.dead = 1;
      for (let i = 0; i < 4; i++)
        this.flames.puff(p.x, v.y + 0.2 + i * 0.12, p.z, {
          size: 0.55,
          vy: 0.7,
          alpha: 0.5,
          life: 2.4,
          now: this.time + i * 0.12,
        });
    }
    if (!out) v.dead = 0;
    if (p.scorch > 0.12 && !out) {
      const q = sat(p.scorch / 1.9);
      if (Math.random() < dt * (4 + 16 * q)) {
        const a = Math.random() * 6.283,
          r = 0.1 + 0.34 * Math.random();
        this.flames.puff(p.x + Math.cos(a) * r, v.y + 0.05, p.z + Math.sin(a) * r, {
          vy: 0.6,
          size: 0.34 + 0.3 * q,
          life: 1.7,
          alpha: 0.24 + 0.3 * q,
          dark: 0.3,
          now: this.time,
        });
        this.sparks.emit(
          p.x + Math.cos(a) * r,
          v.y + 0.04,
          p.z + Math.sin(a) * r,
          Math.cos(a) * 0.3,
          0.3 + Math.random() * 0.4,
          Math.sin(a) * 0.3,
          { life: 0.6 + Math.random() * 0.6, size: 0.0048, heat: 1.0 + q * 0.4, kind: 0, now: this.time },
        );
      }
    }
    if (rush > 0 && Math.random() < dt * 26) {
      const a = Math.random() * 6.28;
      this.sparks.emit(
        p.x + Math.cos(a) * 0.16,
        v.y + 0.2 + Math.random() * 0.5,
        p.z + Math.sin(a) * 0.16,
        -p.vx * 0.2 + Math.cos(a) * 0.6,
        1.1 + Math.random(),
        -p.vz * 0.2 + Math.sin(a) * 0.6,
        { life: 0.5 + Math.random() * 0.5, size: 0.0038, heat: 1.4, kind: 0, now: this.time },
      );
    }
    if (v.gold > 0.6 && Math.random() < dt * 40) {
      const a = Math.random() * 6.28;
      this.sparks.emit(
        p.x + Math.cos(a) * 0.08,
        v.y + 0.35,
        p.z + Math.sin(a) * 0.08,
        Math.cos(a) * 0.35,
        1.8 + Math.random() * 1.2,
        Math.sin(a) * 0.35,
        { life: 0.5, size: 0.0038, heat: 1.7, kind: 0, now: this.time },
      );
    }
  }
  embers(dt, f, S, g, rain, list) {
    this.emberAcc +=
      dt *
      (5 + 17 * this.heat) *
      (this.reduced ? 0.35 : 1) *
      (1 - rain * 0.5) *
      (this.q.name === 'low' ? 0.5 : 1) *
      (S.mode === 'title' ? 1.3 : 1);
    while (this.emberAcc > 1) {
      this.emberAcc--;
      let x, z;
      const l = list.length && Math.random() < 0.45 ? list[Math.floor(Math.random() * list.length)] : null;
      if (l) {
        x = l.x + (Math.random() - 0.5) * 0.5;
        z = l.z + (Math.random() - 0.5) * 0.5;
      } else {
        const a = Math.random() * 6.28,
          r = Math.sqrt(Math.random()) * f.radius;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
      }
      this.sparks.emit(
        x,
        bedY(x, z) + 0.05,
        z,
        (Math.random() - 0.5) * 0.3,
        0.35 + Math.random() * 0.7,
        (Math.random() - 0.5) * 0.3,
        {
          life: 1.8 + Math.random() * 3.6,
          size: 0.0022 + Math.random() * 0.0032,
          heat: 0.85 + Math.random() * 0.45,
          kind: 0,
          now: this.time,
        },
      );
    }
    if (Math.random() < dt * (0.35 + rain * 5 + this.ash * 1.6)) {
      const a = Math.random() * 6.28,
        r = Math.sqrt(Math.random()) * f.radius;
      this.flames.puff(Math.cos(a) * r, 0.25, Math.sin(a) * r, {
        vy: 0.55 + rain * 0.5,
        size: 0.7 + rain * 0.4,
        life: 2.8,
        alpha: 0.12 + rain * 0.16 + this.ash * 0.08,
        now: this.time,
      });
    }
    for (const l of f.logs)
      if (l.wood === 'wet' && l.burn > 0.08 && Math.random() < dt * 5 * l.burn) {
        const o = this.pile.logs.get(l.id);
        if (o)
          this.flames.puff(o.x + o.ax * (o.seam || 0), o.y + 0.22, o.z + o.az * (o.seam || 0), {
            vy: 0.8,
            size: 0.5,
            life: 1.8,
            alpha: 0.3,
            now: this.time,
          });
      }
    for (const it of this.things.items.values()) {
      const gy = groundY(it.x, it.z),
        y = it.air && it.y ? it.y : gy + 0.2,
        n = this.time;
      if (it.smoke) {
        if (Math.random() < dt * (it.air ? 26 : 3 + 6 * (it.task?.p || 0)))
          this.flames.puff(it.x, y, it.z, {
            vy: it.air ? 0.15 : 0.6,
            size: it.air ? 0.24 : 0.35,
            life: it.air ? 1.2 : 1.9,
            alpha: 0.24,
            now: n,
          });
        if (Math.random() < dt * (it.air ? 70 : 3 + 6 * (it.task?.p || 0)))
          this.sparks.emit(
            it.x,
            y,
            it.z,
            (Math.random() - 0.5) * 0.5,
            it.air ? 0.1 : 0.8 + Math.random(),
            (Math.random() - 0.5) * 0.5,
            {
              life: it.air ? 0.45 + Math.random() * 0.5 : 0.9,
              size: it.air ? 0.0042 : 0.006,
              heat: it.air ? 1.3 : 1.1,
              kind: it.air ? 1 : 0,
              now: n,
            },
          );
      } else if (it.steam && Math.random() < dt * (2 + 9 * it.steam))
        this.flames.puff(it.x, gy + 0.95, it.z, { vy: 0.7, size: 0.35, life: 1.3, alpha: 0.12 + 0.3 * it.steam, now: n });
      if (it.fume > 0 && Math.random() < dt * (3 + 11 * it.fume))
        this.flames.puff(it.x + (Math.random() - 0.5) * 0.16, y + 0.05, it.z + (Math.random() - 0.5) * 0.16, {
          vy: 0.75 + 0.5 * it.fume,
          size: 0.34 + 0.3 * it.fume,
          life: 2.0,
          alpha: 0.3 + 0.38 * it.fume,
          dark: it.sooty ? 0.85 : 0,
          now: n,
        });
      if (it.wetness > 0 && Math.random() < dt * (2 + 9 * it.wetness))
        this.flames.puff(it.x + (Math.random() - 0.5) * 0.2, y - 0.05, it.z + (Math.random() - 0.5) * 0.2, {
          vy: 0.9,
          size: 0.36,
          life: 1.3,
          alpha: 0.16 + 0.26 * it.wetness,
          now: n,
        });
      if (it.stir > 0) {
        it.stir -= dt;
        if (Math.random() < dt * 34) {
          const a = Math.random() * 6.283,
            v = 0.5 + Math.random() * 0.9;
          if (it.kind === 'vent')
            this.sparks.emit(
              it.x + Math.cos(a) * 0.2,
              gy + 0.1,
              it.z + Math.sin(a) * 0.2,
              Math.cos(a) * 0.3,
              1.2 + Math.random() * 1.6,
              Math.sin(a) * 0.3,
              { life: 0.8 + Math.random() * 0.7, size: 0.0042, heat: 1.25, kind: 0, now: n },
            );
          else
            this.flames.puff(it.x + Math.cos(a) * 0.35, gy + 0.16, it.z + Math.sin(a) * 0.35, {
              vx: Math.cos(a) * v,
              vy: 0.45,
              vz: Math.sin(a) * v,
              size: 0.42,
              life: 1.1,
              alpha: 0.42,
              now: n,
            });
        }
      }
    }
    this.sap(dt, f, S);
    if (this.steamT > 0) {
      this.steamT -= dt;
      const n = dt * (this.q.name === 'low' ? 16 : 30),
        k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
      for (let i = 0; i < k; i++) {
        const a = Math.random() * 6.283,
          r = Math.sqrt(Math.random()) * f.radius,
          x = Math.cos(a) * r,
          z = Math.sin(a) * r;
        this.flames.puff(x, bedY(x, z) + 0.1, z, {
          vy: 1.5 + Math.random(),
          size: 0.9 + Math.random() * 0.6,
          life: 1.9,
          alpha: 0.5,
          now: this.time,
        });
      }
    }
    if (this.choke > 0.05 && f.logs.length && Math.random() < dt * (3 + 9 * this.choke)) {
      const l = f.logs[Math.floor(Math.random() * f.logs.length)],
        o = this.pile.logs.get(l.id),
        u = (Math.random() - 0.5) * 2;
      if (o)
        this.flames.puff(o.x + o.ax * u, o.y + 0.1, o.z + o.az * u, {
          vy: 0.55,
          size: 0.75,
          life: 2.6,
          alpha: 0.24 + 0.24 * this.choke,
          dark: 0.45,
          now: this.time,
        });
    }
  }
  /** Resin answers heat: it drips, flares where it lands, spits, and spits harder when somebody keeps fanning it. */
  sap(dt, f, S) {
    if (S.mode === 'end') return;
    const n = this.time,
      few = this.reduced || this.q.name === 'low' ? 0.5 : 1;
    for (const l of f.logs) {
      if (l.wood !== 'resin' || l.burn < 0.05 || l.frost > 0) continue;
      const o = this.pile.logs.get(l.id);
      if (!o) continue;
      const k = Math.min(1, l.burn),
        seam = o.seam || 0,
        risk = o.risk || 0,
        at = (u) => [o.x + o.ax * u, o.y + Math.sin(o.tilt) * u, o.z + o.az * u];
      if (Math.random() < dt * (1.0 + 4.2 * k) * few) {
        const u = Math.max(-1.1, Math.min(1.1, seam + (Math.random() - 0.5) * 2 * (0.1 + k))),
          side = Math.random() < 0.5 ? -1 : 1,
          [x0, y0, z0] = at(u),
          x = x0 - o.az * side * 0.27,
          z = z0 + o.ax * side * 0.27,
          g = bedY(x, z) + 0.05,
          h = Math.max(0.02, y0 - 0.1 - g),
          fall = Math.sqrt(h / 2.6);
        this.sparks.emit(x, y0 - 0.1, z, 0, 0, 0, { life: fall + 0.03, size: 0.0115, heat: 0.98, kind: 1, now: n });
        for (let i = 0; i < 5 * few; i++)
          this.sparks.emit(x, g + 0.02, z, (Math.random() - 0.5) * 0.9, 0.9 + Math.random() * 1.3, (Math.random() - 0.5) * 0.9, {
            life: 0.3 + Math.random() * 0.45,
            size: 0.0036,
            heat: 1.45,
            kind: 1,
            now: n,
            delay: fall,
          });
        this.flames.puff(x, g, z, { vy: 0.7, size: 0.26, life: 1.0, alpha: 0.26, now: n + fall });
        if (Math.random() < 0.5) this.onSap?.('drip', x, z, fall);
      }
      if (Math.random() < dt * (k * k * 5 + risk * 24) * few) {
        const [x, y, z] = at(seam + (Math.random() - 0.5) * 0.5),
          a = Math.random() * 6.283,
          v = 0.8 + Math.random() * (1.2 + 1.8 * risk);
        for (let i = 0; i < 3 + 4 * risk; i++)
          this.sparks.emit(
            x,
            y + 0.2,
            z,
            Math.cos(a) * v + (Math.random() - 0.5) * 0.5,
            1.4 + Math.random() * (1.4 + 1.6 * risk),
            Math.sin(a) * v + (Math.random() - 0.5) * 0.5,
            { life: 0.4 + Math.random() * 0.6, size: 0.0034 + Math.random() * 0.002, heat: 1.5, kind: 1, now: n },
          );
        this.onSap?.('spit', x, z, risk);
      }
      if (Math.random() < dt * 4.5 * k) {
        const [x, y, z] = at(seam + (Math.random() - 0.5) * 0.7 * k);
        this.flames.puff(x, y + 0.24, z, { vy: 0.85, size: 0.42, life: 1.9, alpha: 0.3, dark: 0.55, now: n });
      }
    }
  }
  camera(dt, S, g) {
    const portrait = this.cam.aspect < 0.8,
      wide = Math.min(1.6, this.cam.aspect),
      t = this.time,
      c = this.cam,
      W = this.want,
      K = this.wantLook,
      me = S.me;
    let k = 4.2,
      fov = portrait ? 60 : this.cam.aspect < 1.2 ? 46 : 39;
    if (S.mode === 'title') {
      const u = Math.sin(t * 0.06),
        push = smooth(0, 9, this.modeT) * 0.42;
      W.set((portrait ? 0.02 : 0.12) + u * 0.34, 0.98 + 0.08 * Math.sin(t * 0.09), 2.35 - push);
      K.set(portrait ? 0.02 + u * 0.1 : -0.66 - (wide - 1) * 0.42 + u * 0.12, portrait ? 0.42 : 0.3, -1.0);
      this.titleFocus = 2.3 + 0.4 * Math.sin(t * 0.16);
      k = this.modeT < 0.1 ? 60 : 1.2;
      fov = portrait ? 56 : 38;
    } else if (S.mode === 'end') {
      const u = smooth(0, 9, this.modeT),
        a = this.yaw + 0.5 * u;
      W.set(Math.sin(a) * (3.4 + u * 1.8), 1.3 + u * 2.6, Math.cos(a) * (3.4 + u * 1.8));
      K.set(0, 0.2, 0);
      this.titleFocus = W.length();
      k = 1.1;
    } else if (me) {
      const yaw = this.yaw,
        pitch = portrait ? 0.44 : 0.335,
        zoom =
          this.dist *
          (portrait ? 5.7 : this.cam.aspect < 1.2 ? 4.4 : 4.05) *
          (1 - 0.05 * (me.fan ? 1 : 0) + 0.07 * (me.rush || 0)),
        y = me.y ?? 0.3,
        fx = -Math.sin(yaw),
        fz = -Math.cos(yaw),
        lead = 0.16;
      const h = S.hint,
        hx = h && (h.push || h.task || h.kind === 'cool') ? clampV(h.x - me.x, h.z - me.z, 1.5, 4.2) : [0, 0];
      this.fx = damp(this.fx ?? 0, hx[0] * 0.42, 1.8, dt);
      this.fz = damp(this.fz ?? 0, hx[1] * 0.5, 1.8, dt);
      const ax = me.x + me.vx * lead + this.fx,
        az = me.z + me.vz * lead + this.fz,
        ahead = portrait ? 0.9 : 1.25;
      W.set(ax - fx * Math.cos(pitch) * zoom, y * 0.55 + 0.42 + Math.sin(pitch) * zoom, az - fz * Math.cos(pitch) * zoom);
      K.set(ax + fx * ahead, y * 0.55 + (portrait ? 0.64 : 0.68), az + fz * ahead);
      k = this.modeT < 1.7 ? 2.2 + this.modeT * 1.4 : 6.5;
      fov += 3.5 * (me.rush || 0);
    } else {
      W.copy(this.pos);
      K.copy(this.look);
    }
    if (this.modeT === 0 && this.first !== false) {
      this.pos.copy(W);
      this.look.copy(K);
      this.first = false;
    }
    this.pos.lerp(W, 1 - Math.exp(-k * dt));
    this.look.lerp(K, 1 - Math.exp(-k * 1.15 * dt));
    this.kick = Math.max(0, this.kick - dt * 3.4);
    this.trauma = Math.max(0, this.trauma - dt * 1.5);
    const s = this.reduced ? 0 : this.trauma ** 2,
      n = (a, b) => Math.sin(t * a + b) * Math.sin(t * a * 0.73 + b * 2),
      sway = this.reduced ? 0 : 0.01;
    c.position.copy(this.pos);
    c.position.x += n(31, 1) * s * 0.09 + Math.sin(t * 0.6) * sway + g * n(5, 2) * 0.012;
    c.position.y += n(37, 4) * s * 0.09 + Math.sin(t * 0.83 + 1) * sway;
    c.position.y = Math.max(c.position.y, groundY(c.position.x, c.position.z) + 0.16);
    c.up.set(n(27, 7) * s * 0.035 + Math.sin(t * 0.37) * sway * 0.35, 1, 0);
    c.lookAt(this.look.x, this.look.y, this.look.z);
    const F = fov - this.kick * 2.2 * (this.reduced ? 0 : 1);
    if (Math.abs(F - c.fov) > 0.01) {
      c.fov = this.fovNow = damp(this.fovNow ?? F, F, 9, dt);
      c.updateProjectionMatrix();
    }
    c.updateMatrixWorld();
  }
  /** The logotype is drawn through the lens, so heat bends it and its edges bloom. */
  title(on, dt) {
    const u = this.post.m.res.uniforms;
    this.titleA = damp(this.titleA ?? 0, on ? 1 : 0, on ? 2.2 : 6, dt);
    u.uTitle.value = this.titleA;
    if (!on && this.titleA < 0.01) {
      this.burnIn = 0;
      return;
    }
    this.burnIn = Math.min(1, Math.max(0.12, this.burnIn || 0) + dt * (this.reduced ? 9 : 0.5));
    u.uBurnIn.value = this.burnIn;
    if (!this.titleRect || (this.titleAt && this.time < this.titleAt && this.titleW === this.cssW)) return;
    const [x, y, w, h, pw, ph, fs] = this.titleRect();
    if (!(w > 0)) return;
    this.titleAt = this.time + 0.5;
    this.titleW = this.cssW;
    u.uTR.value.set(x, y, w, h);
    const key = `${Math.round(pw)}x${Math.round(ph)}`;
    if (this.titleKey === key) return;
    this.titleKey = key;
    const W = 1024,
      H = Math.max(64, Math.round((W * (ph * 1.7)) / (pw * 1.22))),
      c = document.createElement('canvas'),
      g = c.getContext('2d');
    c.width = W;
    c.height = H;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    const k = W / (pw * 1.22),
      size = parseFloat(fs) * k;
    g.font = `${size}px "Young Serif", Georgia, serif`;
    g.textBaseline = 'alphabetic';
    const word = 'Ember',
      tr = -0.035 * size,
      x0 = (W * (0.22 / 2)) / 1.22,
      y0 = H / 2 + size * 0.33;
    let cx = x0;
    const pos = [...word].map((ch) => {
      const q = cx;
      cx += g.measureText(ch).width + tr;
      return [ch, q];
    });
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = '#0f0';
    g.shadowColor = '#0f0';
    g.shadowBlur = size * 0.16;
    g.shadowOffsetX = W * 3;
    for (let i = 0; i < 2; i++) {
      g.globalAlpha = 0.5;
      for (const [ch, q] of pos) g.fillText(ch, q - W * 3, y0);
    }
    g.globalAlpha = 1;
    g.shadowColor = 'transparent';
    g.shadowBlur = 0;
    g.shadowOffsetX = 0;
    g.fillStyle = '#f00';
    for (const [ch, q] of pos) g.fillText(ch, q, y0);
    u.tTitle.value?.dispose();
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    u.tTitle.value = t;
  }
  heightAt(x, z) {
    return Math.max(groundY(x, z), this.pile.topY(x, z));
  }
  /** A drifting spark that shows which way to push. */
  mote(x, z, dx, dz) {
    this.sparks.emit(x, groundY(x, z) + 0.1, z, dx * 0.9, 0.25, dz * 0.9, {
      life: 0.55,
      size: 0.0055,
      heat: 1.05,
      kind: 0,
      now: this.time,
    });
  }
  /** Project a world point to CSS pixels. */
  screen(x, y, z) {
    const v = (this._v ||= new THREE.Vector3()).set(x, y, z).project(this.cam);
    return { x: (v.x * 0.5 + 0.5) * this.cssW, y: (-v.y * 0.5 + 0.5) * this.cssH, front: v.z < 1, d: v.z };
  }
  /** Look at what this graphics chip really produced. Broken numbers over more than a speck of the frame mean it cannot be trusted. */
  probe() {
    this.probes++;
    const n = this.post.sick();
    if (n > 0.02) {
      console.warn(`Ember: ${(n * 100).toFixed(0)}% of the frame is broken on this graphics chip.`);
      this.onSick?.();
    }
  }
  /** After the first frames: did this graphics driver really draw them? */
  proof() {
    if (this.broken) throw new Error(this.broken);
    const gl = this.r.getContext(),
      e = gl.getError();
    if (gl.isContextLost()) throw new Error('context lost');
    if (e === gl.INVALID_FRAMEBUFFER_OPERATION || e === gl.OUT_OF_MEMORY) throw new Error('gl ' + e);
  }
  adapt(dt) {
    if (this.lock || this.time < 2.5) return;
    this.ft = this.ft * 0.9 + dt * 1000 * 0.1;
    if (++this.fc < 30) return;
    this.fc = 0;
    if (this.ft > 27 && this.scale < 0.72 && !this.post.lean) {
      this.post.trim();
      return;
    }
    if (this.ft > 72 && this.scale <= 0.5) {
      if (++this.crawl > 2) {
        this.crawl = 0;
        this.onCrawl?.();
      }
      return;
    }
    this.crawl = 0;
    if (this.ft > 23 && this.scale > 0.5) {
      this.scale = Math.max(0.5, this.scale * Math.min(0.92, Math.max(0.66, Math.sqrt(17 / this.ft))));
      this.stay = 0;
      this.stale = true;
    } else if (this.ft < 14.5 && this.scale < 1 && ++this.stay > 12) {
      this.scale = Math.min(1, this.scale * 1.08);
      this.stay = 0;
      this.stale = true;
    }
  }
  dispose() {
    this.r.dispose();
  }
}
