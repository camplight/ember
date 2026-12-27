// pack.js — a whole fire in under two kilobytes, for live rooms and polling clients.
import { WOODS } from './survival.js';
const KINDS = [
  'coal',
  'smolder',
  'ice',
  'stone',
  'sand',
  'vent',
  'drift',
  'dryleaf',
  'wetleaf',
  'bottle',
  'potato',
  'paper',
  'grill',
  'coffee',
  'drop',
  'splash',
  'poker',
];
const STATS = ['joined', 'logs', 'cones', 'embers', 'prevented', 'bottles', 'dinners', 'coffees', 'missed'];
const q = (v, d = 2) => (v == null || !Number.isFinite(v) ? null : +v.toFixed(d));

export function packFire(f, feed = 14) {
  return [
    2,
    f.rev,
    f.seq,
    f.status === 'burning' ? 1 : 0,
    f.practice ? 1 : 0,
    f.offset,
    f.lit,
    q(f.t, 3),
    f.seed,
    f.ids,
    q(f.heat, 5),
    q(f.ash, 3),
    q(f.radius, 3),
    f.logs.map((l) => [
      l.id,
      l.slot,
      WOODS.indexOf(l.wood),
      q(l.at),
      q(l.burn, 3),
      l.stage,
      q(l.till),
      l.side,
      q(l.frost),
      l.rushed ? 1 : 0,
      q(l.team),
    ]),
    f.nextSlot,
    f.dealt,
    [q(f.drops.left, 3), f.drops.n, q(f.drops.second, 3)],
    f.cones.map((c) => (c.back != null ? [q(c.back)] : [q(c.x, 3), q(c.z, 3), q(c.vx), q(c.vz)])),
    f.tasks.map((k) => [
      k.id,
      KINDS.indexOf(k.kind),
      q(k.at),
      q(k.on),
      q(k.due),
      q(k.x, 3),
      q(k.z, 3),
      q(k.vx),
      q(k.vz),
      q(k.p, 3),
      k.axis ?? null,
      q(k.h, 3),
      q(k.fx),
      q(k.fz),
    ]),
    [q(f.inc.at), f.inc.n, f.inc.deal],
    [f.chain.n, q(f.chain.at)],
    f.breaks.map((b) => [b.id, b.slot, WOODS.indexOf(b.wood), q(b.t), b.seed, b.n]),
    q(f.smother),
    q(f.melt, 3),
    f.slab ? [f.slab.axis, q(f.slab.until)] : null,
    f.threw ? 1 : 0,
    f.scene,
    f.empty ? [q(f.empty.t, 3), q(f.empty.heat, 6)] : null,
    f.score,
    f.splits || 0,
    STATS.map((s) => f.stats[s] || 0),
    f.feed.slice(-feed).map((e) => {
      const { n, t, k, x, z, ...r } = e;
      return Object.keys(r).length ? [n, t, k, x, z, r] : [n, t, k, x, z];
    }),
    f.feedNo,
    f.outcome ? [f.outcome.cause, q(f.outcome.duration, 3), f.outcome.scene, f.outcome.at, f.record ? 1 : 0] : null,
    q(f.previous, 3),
    q(f.best, 3),
  ];
}
export function unpackFire(a) {
  if (!Array.isArray(a) || a[0] !== 2) return null;
  let i = 0;
  const n = () => a[i++];
  n();
  const f = {
    v: 1,
    rev: n(),
    seq: n(),
    status: n() ? 'burning' : 'ended',
    practice: !!n(),
    offset: n(),
    lit: n(),
    t: n(),
    seed: n(),
    ids: n(),
    heat: n(),
    ash: n(),
    radius: n(),
  };
  f.logs = n().map((l) => ({
    id: l[0],
    slot: l[1],
    wood: WOODS[l[2]],
    at: l[3],
    burn: l[4],
    stage: l[5],
    till: l[6],
    side: l[7],
    frost: l[8],
    rushed: !!l[9],
    team: l[10] || 0,
  }));
  f.nextSlot = n();
  f.dealt = n();
  const d = n();
  f.drops = { left: d[0], n: d[1], second: d[2] };
  f.cones = n().map((c, k) =>
    c.length === 1
      ? { i: k, kind: 'cone', x: 0, z: 0, vx: 0, vz: 0, back: c[0] }
      : { i: k, kind: 'cone', x: c[0], z: c[1], vx: c[2], vz: c[3], back: null },
  );
  f.tasks = n().map((k) => {
    const t = { id: k[0], kind: KINDS[k[1]], at: k[2], on: k[3], due: k[4], x: k[5], z: k[6], vx: k[7], vz: k[8], p: k[9] };
    if (k[10] != null) t.axis = k[10];
    if (k[11] != null) t.h = k[11];
    if (k[12] != null) {
      t.fx = k[12];
      t.fz = k[13];
    }
    return t;
  });
  const c = n();
  f.inc = { at: c[0], n: c[1], deal: c[2] };
  const h = n();
  f.chain = { n: h[0], at: h[1] };
  f.breaks = n().map((b) => ({ id: b[0], slot: b[1], wood: WOODS[b[2]], t: b[3], seed: b[4], n: b[5], frost: 0 }));
  f.smother = n();
  f.melt = n();
  const s = n();
  f.slab = s ? { axis: s[0], until: s[1] } : null;
  f.threw = !!n();
  f.scene = n();
  const e = n();
  f.empty = e ? { t: e[0], heat: e[1] } : null;
  f.score = n();
  f.splits = n();
  const st = n();
  f.stats = Object.fromEntries(STATS.map((k, j) => [k, st[j]]));
  f.feed = n().map((v) => ({ n: v[0], t: v[1], k: v[2], x: v[3], z: v[4], ...(v[5] || {}) }));
  f.feedNo = n();
  const o = n();
  f.outcome = o ? { cause: o[0], duration: o[1], scene: o[2], at: o[3] } : null;
  if (o) f.record = !!o[4];
  f.previous = n();
  f.best = n();
  return f;
}
/** Guest facts the host owns. Positions travel separately, straight from each player. */
export const packGuest = (g, t) => [
  q(g.warmth, 3),
  g.out == null ? null : q(g.out),
  g.rush > t ? q(g.rush) : 0,
  g.carry ? 1 : 0,
  g.shoveNo,
  q(g.sx),
  q(g.sz),
  g.why,
  q(g.since),
  q(g.active, 1),
  g.rel,
];
export const unpackGuest = (a) => ({
  warmth: a[0],
  out: a[1],
  rush: a[2],
  carry: !!a[3],
  shoveNo: a[4],
  sx: a[5],
  sz: a[6],
  why: a[7],
  since: a[8],
  active: a[9],
  rel: a[10],
});
/** One live-room message, at most `max` bytes: the event tail shrinks first, then guest facts take turns. */
export function packCast(w, term, { bye = false, max = 3900, turn = 0 } = {}) {
  const ids = Object.keys(w.guests),
    facts = (list) => Object.fromEntries(list.map((id) => [id, packGuest(w.guests[id], w.fire.t)])),
    size = (m) => JSON.stringify(m).length,
    make = (feed, list) => {
      const m = { k: term, f: packFire(w.fire, feed), g: facts(list) };
      if (list.length < ids.length) m.p = ids.length;
      if (bye) m.bye = 1;
      return m;
    };
  for (const feed of [14, 10, 6, 3]) {
    const m = make(feed, ids);
    if (size(m) <= max) return m;
  }
  for (let n = ids.length; n > 1;) {
    n = Math.ceil(n / 2);
    const parts = Math.ceil(ids.length / n),
      at = (turn % parts) * n,
      m = make(3, ids.slice(at, at + n));
    if (size(m) <= max) return m;
  }
  return make(0, []);
}
export const blankGuest = (id, name, t) => ({
  id,
  name,
  x: 0,
  z: 0.3,
  tx: 0,
  tz: 0.3,
  ease: 0,
  hx: 0,
  hz: -1,
  speed: 0,
  warmth: 1,
  fan: false,
  imp: 0,
  puff: 0,
  held: 0,
  flare: 800,
  queue: [],
  rel: 0,
  out: null,
  rush: 0,
  carry: false,
  seen: t,
  active: t,
  since: t,
  scorch: 0,
  shoveAt: -9,
  shoveNo: 0,
  sx: 0,
  sz: 0,
  why: 'bed',
});
