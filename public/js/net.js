// net.js — four ways to hold the same fire: a server, a live room, this device, or practice.
import * as S from './sim/survival.js';
import * as L from './sim/land.js';
import { touch, applyPulses, moveBody, bodyKind, hasBody } from './sim/events.js';
import { packFire, unpackFire, packCast, unpackGuest, blankGuest } from './sim/pack.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (p, ms, v = null) => Promise.race([p, wait(ms).then(() => v)]);
const rid = () => {
  const a = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(a, (b) => b.toString(36).padStart(2, '0'))
    .join('')
    .slice(0, 20);
};

/* ---------- drawing objects smoothly between updates ---------- */
/** Predicts contact with the host's own motion rules and folds corrections in gently. Never scores anything. */
export class Mirror {
  constructor() {
    this.fire = null;
    this.err = new Map();
    this.slew = 0;
  }
  take(fire, lag = 0) {
    const old = this.fire && this.fire.seq === fire.seq ? this.fire : null;
    fire.t += lag;
    if (old) {
      const d = fire.t - old.t;
      if (Math.abs(d) < 0.5) {
        this.slew = d;
        fire.t = old.t;
      } else this.slew = 0;
      const match = (a, b, key) => {
        if (!b) return;
        const ex = a.x - b.x,
          ez = a.z - b.z;
        if (Math.hypot(ex, ez) > 1.3) {
          this.err.delete(key);
          return;
        }
        this.err.set(key, { x: ex, z: ez, vx: a.vx, vz: a.vz });
        a.x = b.x;
        a.z = b.z;
        a.vx = b.vx * 0.5 + a.vx * 0.5;
        a.vz = b.vz * 0.5 + a.vz * 0.5;
      };
      for (const c of fire.cones)
        if (c.back == null) {
          const o = old.cones[c.i];
          match(c, o?.back == null ? o : null, 'c' + c.i);
        }
      for (const k of fire.tasks)
        if (hasBody(k))
          match(
            k,
            old.tasks.find((o) => o.id === k.id),
            't' + k.id,
          );
    } else {
      this.err.clear();
      this.slew = 0;
    }
    this.fire = fire;
  }
  step(dt, flames, pulses) {
    const f = this.fire;
    if (!f || f.status !== 'burning') return;
    const k = Math.max(-0.5 * dt, Math.min(0.5 * dt, this.slew));
    this.slew -= k;
    f.t += dt + k;
    if (f.empty) return;
    f.scene = L.sceneIndex(f.t, f.offset);
    const n = Math.max(1, Math.ceil(dt / 0.034)),
      h = dt / n;
    const move = (b, key) => {
      const kind = b.kind;
      b.kind = bodyKind(kind);
      for (let i = 0; i < n; i++) {
        for (const g of flames) touch(b, g, h);
        if (i === 0 && pulses.length) applyPulses(b, pulses);
        moveBody(b, f, h);
      }
      b.kind = kind;
      const e = this.err.get(key);
      if (e) {
        const q = 1 - Math.exp(-dt * 9);
        b.x += e.x * q;
        b.z += e.z * q;
        e.x *= 1 - q;
        e.z *= 1 - q;
      }
    };
    for (const c of f.cones) if (c.back == null) move(c, 'c' + c.i);
    for (const t of f.tasks) if (hasBody(t) && f.t >= t.on) move(t, 't' + t.id);
  }
}

/** A stalled frame is not an absence: keep my own flame present across short hitches, rejoin after long ones. */
function present(w, id, name, now) {
  const f = w.fire,
    g = w.guests[id];
  if (!f || f.status !== 'burning') return;
  const t = (now - f.lit) / 1000;
  if (g && t - g.seen < 12) g.seen = Math.max(g.seen, t);
  S.settle(w, now);
  if (!w.guests[id] && w.fire.status === 'burning') S.join(w, { id, name }, now);
}

/* ---------- the fire lives in this page: practice, or a fire kept on this device ---------- */
export class LocalSession {
  constructor({ practice = false, offset = null, key = null, hour = 0 } = {}) {
    this.kind = practice ? 'practice' : 'device';
    this.practice = practice;
    this.offset = offset;
    this.hour = hour;
    this.key = key;
    this.me = 'me';
    this.joined = false;
    this.link = 'live';
    this.clock = practice ? 1_000_000 : null;
    this.world = S.emptyWorld();
    this.saveAt = 0;
    if (key)
      try {
        const j = JSON.parse(localStorage.getItem(key) || 'null');
        if (j?.fire) this.world = { fire: j.fire, guests: {} };
      } catch {
        /* private mode */
      }
  }
  now() {
    return this.practice ? this.clock : Date.now();
  }
  get info() {
    return S.peek(this.world, this.now());
  }
  async join(name) {
    S.bank(this.world);
    S.join(
      this.world,
      { id: this.me, name, offset: this.offset, practice: this.practice, seed: (Math.random() * 2 ** 32) >>> 0 },
      this.now(),
    );
    this.joined = true;
    this.save(true);
    return { ok: true };
  }
  advance(dt, s) {
    if (this.practice) this.clock += dt * 1000;
    const now = this.now();
    if (this.joined && s) {
      present(this.world, this.me, this.name, now);
      S.sample(this.world, this.me, s, now, { ease: 0 });
    } else S.settle(this.world, now);
    if (!this.practice && now > this.saveAt) this.save();
  }
  save(force) {
    if (!this.key) return;
    this.saveAt = Date.now() + 4000;
    try {
      localStorage.setItem(this.key, JSON.stringify({ fire: this.world.fire }));
    } catch {
      /* storage may be full or blocked */
    }
  }
  leave() {
    if (this.joined) S.leave(this.world, this.me, this.now());
    this.joined = false;
    this.save(true);
  }
  get fire() {
    return this.world.fire;
  }
  get guests() {
    return this.world.guests;
  }
}

/* ---------- shared plumbing for sessions that follow a host ---------- */
class Follower {
  constructor() {
    this.mirror = new Mirror();
    this.others = {};
    this.joined = false;
    this.link = 'live';
    this.me = null;
    this.world = null;
  }
  get fire() {
    return this.mirror.fire;
  }
  get guests() {
    return this.others;
  }
  place(id, name, x, z, hx, hz, fan, held, flare, facts) {
    let g = this.others[id];
    if (!g) {
      g = this.others[id] = blankGuest(id, name, this.fire?.t || 0);
      g.x = x;
      g.z = z;
    }
    g.name = name;
    g.tx = x;
    g.tz = z;
    g.hx = hx;
    g.hz = hz;
    g.fan = fan;
    if (fan) {
      if (Math.abs((g.held || 0) - held) > 160 || !g.was) g.held = held;
      g.flare = flare;
    }
    g.was = fan;
    Object.assign(g, facts);
    return g;
  }
  glide(dt) {
    for (const g of Object.values(this.others)) {
      if (g.id === this.me) continue;
      const k = 1 - Math.exp(-dt * 11),
        ox = g.x,
        oz = g.z;
      g.x += (g.tx - g.x) * k;
      g.z += (g.tz - g.z) * k;
      g.vx = (g.x - ox) / Math.max(dt, 1e-3);
      g.vz = (g.z - oz) / Math.max(dt, 1e-3);
      g.speed = Math.hypot(g.vx, g.vz);
      if (g.fan) g.held = (g.held + dt * 1000) % 1680;
    }
  }
  predict(dt, s, pulses) {
    const list = [];
    if (s && this.joined) list.push({ x: s.x, z: s.z, hx: s.hx, hz: s.hz, speed: s.speed || 0 });
    for (const g of Object.values(this.others)) if (g.id !== this.me && g.out == null) list.push(g);
    this.mirror.step(dt, list, pulses);
  }
}

/* ---------- server: /api/hearth ---------- */
export class HttpSession extends Follower {
  constructor(url, first) {
    super();
    this.kind = 'http';
    this.url = url;
    this.key = rid();
    this.info = first.info;
    this.skew = first.now - Date.now();
    this.next = 0;
    this.busy = false;
    this.misses = 0;
    this.pull();
  }
  async call(body) {
    const t0 = performance.now(),
      r = await fetch(
        this.url,
        body
          ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, key: this.key }) }
          : { cache: 'no-store' },
      );
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json(),
      lag = (performance.now() - t0) / 2;
    this.skew = j.now + lag - Date.now();
    return { j, lag: lag / 1000 };
  }
  async pull() {
    clearTimeout(this.poll);
    if (!this.joined) {
      try {
        const { j } = await this.call();
        this.info = j.info;
        this.link = 'live';
        this.onInfo?.();
      } catch {
        this.link = 'lost';
        this.onInfo?.();
      }
      this.poll = setTimeout(() => this.pull(), 2500);
    }
  }
  absorb({ j, lag }) {
    if (!j.fire) return;
    this.me = j.me ?? this.me;
    const f = unpackFire(j.fire);
    this.info = {
      ...j.info,
      t: f.t,
      scene: f.scene,
      heat: f.heat,
      logs: f.logs.length,
      online: Object.keys(j.guests).length,
      reserve: S.reserveSeconds(f),
      smother: f.smother,
      next: f.seq + 1,
      duration: f.outcome?.duration ?? f.t,
      cause: f.outcome?.cause,
    };
    this.mirror.take(f, lag);
    const seen = new Set();
    for (const [id, a] of Object.entries(j.guests)) {
      seen.add(id);
      this.place(id, a[0], a[1], a[2], a[3], a[4], !!a[5], a[6], a[7], unpackGuest(a.slice(8)));
    }
    for (const id of Object.keys(this.others)) if (!seen.has(id)) delete this.others[id];
    this.misses = 0;
    this.link = 'live';
  }
  async join(name) {
    try {
      const r = await this.call({ op: 'join', name });
      if (!r.j.fire)
        return {
          ok: false,
          why: r.j.full
            ? 'There is no room left around this fire. Try again in a moment.'
            : 'The fire is busy. Try again in a moment.',
        };
      this.absorb(r);
      this.joined = true;
      this.next = 0;
      return { ok: true };
    } catch {
      this.link = 'lost';
      return { ok: false, why: 'The camp is out of reach. Check your connection and try again.' };
    }
  }
  advance(dt, s, pulses = []) {
    this.glide(dt);
    this.predict(dt, s, pulses);
    if (!this.joined || !s) return;
    const now = performance.now();
    if (s.rel) this.release = s.rel;
    if (s.rekindle) this.again = true;
    const due = now >= this.next || (this.release && now > (this.last || 0) + 30);
    if (this.busy || !due) return;
    this.busy = true;
    this.last = now;
    this.next = now + (s.fan || s.near ? 110 : 260);
    const m = {
      x: +s.x.toFixed(3),
      z: +s.z.toFixed(3),
      hx: +s.hx.toFixed(2),
      hz: +s.hz.toFixed(2),
      fan: s.fan,
      held: Math.round(s.held || 0),
      flare: s.flare,
      ack: s.ack,
      rel: this.release || undefined,
      rekindle: this.again || undefined,
    };
    this.release = null;
    this.again = false;
    this.call({ op: 's', s: m })
      .then((r) => {
        if (this.joined) this.absorb(r);
        if (r.j.gone && this.joined)
          this.call({ op: 'join', name: this.name })
            .then((q) => this.absorb(q))
            .catch(() => {});
      })
      .catch(() => {
        if (++this.misses > 3) this.link = 'lost';
      })
      .finally(() => {
        this.busy = false;
      });
  }
  leave() {
    if (!this.joined) return;
    this.joined = false;
    this.others = {};
    const b = JSON.stringify({ op: 'leave', key: this.key });
    if (!navigator.sendBeacon?.(this.url, new Blob([b], { type: 'application/json' })))
      fetch(this.url, { method: 'POST', body: b, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(
        () => {},
      );
    setTimeout(() => this.pull(), 250);
  }
}

/* ---------- live room on claude.ai: one player keeps the clock, everyone else follows ---------- */
export class RoomSession extends Follower {
  constructor(db, room, ui) {
    super();
    this.kind = 'room';
    this.db = db;
    this.room = room;
    this.ui = ui;
    this.saved = null;
    this.live = 0;
    this.term = 0;
    this.keeper = false;
    this.skew = 0;
    this.holder = rid();
    this.emitAt = 0;
    this.saveAt = 0;
    this.leaseAt = 0;
    this.sendAt = 0;
    this.known = new Map();
    this.doc = db.doc('hearth/fire');
    this.lease = db.doc('hearth/lease');
  }
  now() {
    return Date.now() + this.skew;
  }
  async open() {
    let first;
    const got = new Promise((r) => {
      first = r;
    });
    this.doc.onSnapshot(
      (s) => {
        const d = s.data();
        if (s.exists && d?.fire)
          try {
            this.saved = { fire: unpackFire(JSON.parse(d.fire)), at: d.at || 0, n: d.n || 0 };
          } catch {
            /* unreadable save: ignore it */
          }
        this.ready = true;
        first(true);
        this.onInfo?.();
      },
      () => {
        this.dead = true;
        first(false);
        this.onInfo?.();
      },
    );
    if (this.room) {
      this.room.on(
        'fire',
        (m) => this.hear(m),
        () => {},
      );
      this.room.onPeers(
        (c) => {
          for (const p of c.left) if (this.keeper) this.gone(p.peer);
          this.onInfo?.();
        },
        () => {},
      );
    }
    return within(got, 10000, false);
  }
  peer() {
    return this.room?.peers().find((p) => p.sameTab)?.peer || this.holder;
  }
  fresh(ms = 2600) {
    return this.live && performance.now() - this.live < ms;
  }
  get info() {
    if (this.fresh() && this.fire) {
      const f = this.fire;
      if (f.status === 'burning')
        return {
          status: 'burning',
          seq: f.seq,
          t: f.t,
          scene: f.scene,
          previous: f.previous,
          best: f.best,
          online: Math.max(1, Object.keys(this.others).length),
          heat: f.heat,
          logs: f.logs.length,
          reserve: S.reserveSeconds(f),
          smother: f.smother,
        };
    }
    if (!this.saved) return { status: this.ready ? 'none' : 'unknown', next: 1, previous: null, best: null };
    const i = S.peek({ fire: this.saved.fire, guests: {} }, this.now());
    if (i.status === 'burning' && this.saved.n && this.now() - this.saved.at < 15000) i.online = this.saved.n;
    return i;
  }
  hear(m) {
    const d = m.data;
    if (m.sameTab || !d || !Array.isArray(d.f)) return;
    if ((d.k | 0) < this.term) return;
    if (this.keeper) {
      if ((d.k | 0) > this.term || ((d.k | 0) === this.term && m.peer < this.peer())) this.stepDown();
      else return;
    } // two hosts: the later lease wins, then the lower id
    this.term = d.k | 0;
    this.live = performance.now();
    const f = unpackFire(d.f);
    if (!f) return;
    this.mirror.take(f, 0.06);
    this.facts = d.p ? { ...this.facts, ...d.g } : d.g || {};
    this.host = m.peer;
    if (d.bye) this.live = performance.now() - 2400;
    this.follow();
  }
  follow() {
    const seen = new Set(),
      me = this.peer();
    this.me = me;
    for (const p of this.room.peers()) {
      const a = this.facts?.[p.peer],
        s = p.presence;
      if (!a || (!s?.p && p.peer !== me)) continue;
      seen.add(p.peer);
      const q = s?.p || [0, 0, 0, -1, 0, 0, 800];
      this.place(
        p.peer,
        S.cleanName(s?.n) || S.madeUpName(p.peer),
        +q[0] || 0,
        +q[1] || 0,
        +q[2] || 0,
        +q[3] || 0,
        !!q[4],
        +q[5] || 0,
        +q[6] || 800,
        unpackGuest(a),
      );
    }
    for (const id of Object.keys(this.others)) if (!seen.has(id)) delete this.others[id];
  }
  async join(name) {
    this.name = S.cleanName(name);
    this.want = true;
    if (this.room)
      this.room.presence({ j: 1, n: this.name || S.madeUpName(this.peer()), p: [0, 0.3, 0, -1, 0, 0, 800, 0] }).catch(() => {});
    if (this.fresh(1500)) {
      for (let i = 0; i < 24; i++) {
        if (this.others[this.peer()]) {
          this.joined = true;
          return { ok: true };
        }
        await wait(125);
      }
    }
    const r = await this.keep();
    if (r.ok) this.joined = true;
    else {
      this.want = false;
      this.room?.presence({ j: null, p: null }).catch(() => {});
    }
    return r;
  }
  async keep() {
    if (this.taking) return this.taking;
    this.taking = (async () => {
      for (let i = 0; i < 9; i++) {
        let r;
        try {
          r = await this.lease.acquire({ holder: this.holder, ttlMs: 5000 });
        } catch (e) {
          return {
            ok: false,
            why:
              e?.code === 'invalid_argument'
                ? 'You can watch this fire, but tending it needs Contributor access. Practice is open to everyone.'
                : 'The shared fire is out of reach right now. Practice still works.',
          };
        }
        if (r.expiresAt) {
          const srv = Date.parse(r.expiresAt);
          if (r.acquired && Number.isFinite(srv)) this.skew = srv - 5000 - Date.now();
        }
        if (r.acquired) {
          await this.takeOver(r.version | 0);
          return { ok: true };
        }
        for (let k = 0; k < 8; k++) {
          await wait(130);
          if (this.fresh(900) && this.others[this.peer()]) return { ok: true };
        }
      }
      return { ok: false, why: 'Someone else is lighting the fire. Try again in a moment.' };
    })();
    const out = await this.taking;
    this.taking = null;
    return out;
  }
  async takeOver(term) {
    let base = this.fire && this.live && performance.now() - this.live < 20000 ? this.fire : null;
    if (base) {
      base = unpackFire(packFire(base, 24));
      base.lit = this.now() - base.t * 1000;
    } else {
      let snap = null;
      try {
        snap = await within(this.doc.get(), 6000);
      } catch {
        /* fall back to what we last saw */
      }
      const d = snap?.exists ? snap.data() : null;
      if (d?.fire)
        try {
          this.saved = { fire: unpackFire(JSON.parse(d.fire)), at: d.at, n: d.n };
        } catch {
          /* keep the older copy */
        }
      base = this.saved ? unpackFire(packFire(this.saved.fire, 24)) : null;
    }
    const w = (this.world = { fire: base, guests: {} }),
      now = this.now();
    if (base && this.facts && this.live && performance.now() - this.live < 20000) {
      for (const g of Object.values(this.others))
        w.guests[g.id] = { ...blankGuest(g.id, g.name, base.t), ...g, seen: base.t, queue: [] };
    } else S.bank(w);
    this.term = Math.max(this.term + 1, term);
    this.keeper = true;
    this.me = this.peer();
    this.live = 0;
    S.join(w, { id: this.me, name: this.name, seed: (Math.random() * 2 ** 32) >>> 0 }, now);
    this.leaseAt = performance.now() + 1500;
    this.save();
  }
  stepDown() {
    this.keeper = false;
    this.world = null;
  }
  gone(id) {
    if (this.world?.guests[id]) S.leave(this.world, id, this.now());
    this.known.delete(id);
  }
  get fire() {
    return this.keeper ? this.world?.fire : this.mirror.fire;
  }
  get guests() {
    return this.keeper ? this.world?.guests || {} : this.others;
  }
  tell(s) {
    if (!this.room) return;
    const now = performance.now();
    if (s.rel)
      this.rel = [s.rel.n, Math.round(s.rel.total), Math.round(s.rel.c), s.rel.flare, +s.rel.x.toFixed(2), +s.rel.z.toFixed(2)];
    if (s.rekindle) this.rk = (this.rk || 0) + 1;
    if (now < this.sendAt && !s.rel) return;
    const p = [
        +s.x.toFixed(2),
        +s.z.toFixed(2),
        +s.hx.toFixed(2),
        +s.hz.toFixed(2),
        s.fan ? 1 : 0,
        Math.round(s.held || 0),
        s.flare | 0,
        s.ack | 0,
      ],
      k = JSON.stringify([p, this.rel, this.rk]);
    if (k === this.lastTold) return;
    this.lastTold = k;
    this.sendAt = now + (s.fan || s.near ? 75 : 110);
    this.room
      .presence({ j: 1, n: this.name || S.madeUpName(this.peer()), p, r: this.rel || null, k: this.rk || null })
      .catch(() => {});
  }
  advance(dt, s, pulses = []) {
    const now = performance.now();
    if (s && this.joined) this.tell(s);
    if (this.keeper) {
      const w = this.world,
        T = this.now();
      if (s && this.joined) {
        present(w, this.me, this.name, T);
        S.sample(w, this.me, s, T, { ease: 0 });
      } else S.settle(w, T);
      if (this.room && w.fire.status === 'burning')
        for (const p of this.room.peers()) {
          if (p.sameTab || p.kind !== 'viewer') continue;
          const a = p.presence,
            id = p.peer;
          if (!a?.j || !Array.isArray(a.p)) {
            if (w.guests[id]) this.gone(id);
            continue;
          }
          const g = w.guests[id] || S.join(w, { id, name: a.n }, T).guest;
          g.seen = w.fire.t;
          const k = this.known.get(id);
          if (k?.a === a) continue;
          const [x, z, hx, hz, fan, held, flare, ack] = a.p,
            r = a.r;
          g.name = S.cleanName(a.n) || g.name;
          S.sample(
            w,
            id,
            {
              x,
              z,
              hx,
              hz,
              fan: !!fan,
              held,
              flare,
              ack,
              rekindle: (a.k || 0) > (k?.k || 0),
              rel:
                Array.isArray(r) && r[0] > (k?.r || 0)
                  ? { n: g.rel + 1, total: r[1], c: r[2], flare: r[3], x: r[4], z: r[5] }
                  : null,
            },
            T,
            { ease: 0.11 },
          );
          this.known.set(id, { a, k: a.k || 0, r: r?.[0] || 0 });
        }
      if (this.room && now > this.emitAt && this.room.peers().length > 1) {
        this.emitAt = now + 110;
        this.cast();
      }
      if (now > this.saveAt || (w.fire.status !== 'burning' && !this.closed)) {
        this.closed = w.fire.status !== 'burning';
        this.save();
      }
      if (now > this.leaseAt) {
        this.leaseAt = now + 1600;
        this.lease
          .acquire({ holder: this.holder, ttlMs: 5000 })
          .then((r) => {
            if (!r.acquired && this.keeper) this.stepDown();
          })
          .catch(() => {});
      }
      this.link = 'live';
      return;
    }
    if (this.fire) {
      this.glide(dt);
      this.predict(dt, s, pulses);
      if (this.room && this.facts) {
        if (now > (this.seenAt || 0)) {
          this.seenAt = now + 60;
          this.follow();
        }
      }
    }
    if (this.joined && !this.fresh() && this.fire?.status === 'burning') {
      this.link = 'moving';
      if (now > (this.tryAt || 0)) {
        this.tryAt = now + 700 + Math.random() * 900;
        this.keep();
      }
    } else if (this.joined) this.link = 'live';
  }
  cast(bye) {
    this.room
      .emit('fire', packCast(this.world, this.term, { bye: !!bye, turn: (this.turn = (this.turn || 0) + 1) }))
      .catch(() => {});
  }
  save() {
    this.saveAt = performance.now() + 6000;
    if (this.saving) {
      this.again = true;
      return;
    }
    const w = this.world;
    if (!w?.fire) return;
    const n = Object.keys(w.guests).length,
      body = { v: 1, fire: JSON.stringify(packFire(w.fire, 4)), at: Math.round(this.now()), n };
    this.saving = this.doc
      .set(body)
      .catch(() => {})
      .finally(() => {
        this.saving = null;
        if (this.again) {
          this.again = false;
          this.save();
        }
      });
    this.saved = { fire: unpackFire(JSON.parse(body.fire)), at: body.at, n };
  }
  leave() {
    if (!this.joined) return;
    this.joined = false;
    this.want = false;
    this.room?.presence({ j: null, p: null, r: null, k: null }).catch(() => {});
    this.lastTold = null;
    if (this.keeper) {
      S.leave(this.world, this.me, this.now());
      this.save();
      if (this.room && this.room.peers().length > 1) this.cast(true);
      this.lease.acquire({ holder: this.holder, ttlMs: 1000 }).catch(() => {});
      this.mirror.fire = this.world.fire;
      this.keeper = false;
      this.world = null;
      this.live = 0;
    }
    this.others = {};
    this.onInfo?.();
  }
}

/** Find the best place for the shared fire. `say` reports progress in plain words. */
export async function openSession() {
  if (window.claude?.use) {
    const [db, room, ui] = await Promise.all([
      within(
        window.claude.use('db').catch(() => null),
        12000,
      ),
      within(
        window.claude.use('room').catch(() => null),
        9000,
      ),
      within(
        window.claude.use('ui').catch(() => null),
        9000,
      ),
    ]);
    if (db) {
      const s = new RoomSession(db, room, ui);
      await s.open();
      if (!s.dead) return s;
    }
    const l = new LocalSession({ key: 'ember.fire.v1' });
    l.ui = ui;
    return l;
  }
  try {
    const r = await within(fetch('./api/hearth', { cache: 'no-store' }), 5000);
    if (r?.ok && /json/.test(r.headers.get('content-type') || '')) return new HttpSession('./api/hearth', await r.json());
  } catch {
    /* no server here */
  }
  return new LocalSession({ key: 'ember.fire.v1' });
}
