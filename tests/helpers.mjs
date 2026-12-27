import * as S from '../public/js/sim/survival.js';
import * as L from '../public/js/sim/land.js';
export { S, L };
export const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
/** A burning world with named guests, frozen in fair weather unless told otherwise. */
export function camp(ids = ['a'], { offset = 0, seed = 7, at = 0, logs = null, heat = null, quietJobs = true } = {}) {
  const w = S.emptyWorld();
  for (const id of ids) S.join(w, { id, name: id, seed, offset }, 0);
  const f = w.fire;
  if (at) {
    f.t = at;
    f.lit = -at * 1000;
    f.scene = L.sceneIndex(at, offset);
    for (const g of Object.values(w.guests)) {
      g.seen = at;
      g.active = at;
    }
    for (const l of f.logs) l.at = at - 5;
    f.inc.at = at + 6;
  }
  if (quietJobs) f.inc.at = 1e9;
  if (heat != null) f.heat = heat;
  if (logs)
    f.logs = logs.map((l, i) => ({
      id: 900 + i,
      slot: i,
      wood: 'pine',
      at: f.t - 5,
      burn: 0,
      stage: 0,
      till: null,
      side: 1,
      frost: 0,
      rushed: false,
      team: 0,
      ...l,
    }));
  f.now0 = at;
  return w;
}
/** Hold guests still (or fanning) at points for `sec`, sampling like a client. `at` maps id -> {x,z,fan}. */
export function hold(w, at, sec, { dt = 0.05, each = null } = {}) {
  const f0 = w.fire;
  for (const [id, p] of Object.entries(at))
    if (w.guests[id]) Object.assign(w.guests[id], { x: p.x, z: p.z, tx: p.x, tz: p.z, ease: 0 });
  for (let t = 0; t < sec - 1e-9; t += dt) {
    const now = f0.lit + (w.fire.t + dt) * 1000;
    S.settle(w, now);
    for (const [id, p] of Object.entries(at))
      S.sample(
        w,
        id,
        {
          x: p.x,
          z: p.z,
          hx: p.hx ?? 0,
          hz: p.hz ?? -1,
          fan: !!p.fan,
          ack: 99,
          rel: p.rel && !p.sent ? ((p.sent = true), p.rel) : undefined,
        },
        now,
        { ease: 0 },
      );
    if (each && each(w) === false) break;
    if (w.fire.status !== 'burning') break;
  }
  return w;
}
export const put = (w, id, x, z) => Object.assign(w.guests[id], { x, z, tx: x, tz: z, ease: 0 });
export const release = (n, x, z, total = 900, flare = 800) => ({ n, total, c: total % 1680, flare, x, z });
export const noDrops = (w) => {
  w.fire.drops.left = 1e9;
  w.fire.drops.second = null;
  return w;
};
