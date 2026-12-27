// guide.js — read-only advice. It points at the most useful thing; it never moves or collects anything.
import * as L from './land.js';
import { seamOf, landed } from './survival.js';
import { OPTIONAL, DODGE, PUSH_IN, PUSH_OUT, FANNED, IMPACT_RADIUS } from './events.js';

const far = (g, p) => Math.hypot(p.x - g.x, p.z - g.z);
/** Where to stand to push `o` along (dx, dz). */
const behind = (o, dx, dz, d = 0.55) => {
  const l = Math.hypot(dx, dz) || 1;
  return { x: o.x - (dx / l) * d, z: o.z - (dz / l) * d };
};

/** Best next thing for one flame: { kind, x, z, stand?, push?, urgent } */
export function guide(f, g, guests = null) {
  const mates = guests ? Object.values(guests).filter((o) => o.id !== g.id && o.out == null) : [];
  const ahead = (x, z) => {
    const d = Math.hypot(x - g.x, z - g.z);
    let n = 0;
    for (const o of mates) if (Math.hypot(o.x - x, o.z - z) < d) n++;
    return n;
  };
  const r = Math.hypot(g.x, g.z),
    scene = L.SCENES[f.scene],
    w = L.weatherAt(f.t, f.offset).kind;
  for (const k of f.tasks)
    if (DODGE.has(k.kind) && f.t < k.due && far(g, k) < IMPACT_RADIUS + 0.12)
      return { kind: 'dodge', task: k, x: k.x, z: k.z, urgent: 3 };
  if (f.smother != null) {
    const l = bestLog(f, g, false, ahead);
    if (l) return { ...l, kind: 'smother', urgent: 3 };
  }
  if (g.warmth < 0.3 && r > f.radius - 0.1) return { kind: 'home', x: 0, z: 0, urgent: 2 };
  if (g.warmth < 0.26 && L.isWet(w)) return { kind: 'shelter', x: 0, z: 0, urgent: 2 };
  const rush = g.carry && f.t < g.rush ? bestLog(f, g, true) : null;
  if (rush && far(g, rush) < (g.rush - f.t) * 4.4) return { ...rush, kind: 'carry', urgent: 1 };
  let best = null;
  for (const k of f.tasks) {
    if (f.t < k.on - 0.6 || DODGE.has(k.kind)) continue;
    const out = Math.hypot(k.x, k.z) || 1,
      ux = k.x / out,
      uz = k.z / out;
    let c;
    if (k.kind === 'stone') {
      const s = L.slabAt(k.axis);
      c = { kind: 'groove', x: k.x, z: k.z, stand: behind(k, s.ux, s.uz), push: { x: s.x, z: s.z } };
    } else if (PUSH_IN.has(k.kind)) {
      c = {
        kind: 'rescue',
        x: k.x,
        z: k.z,
        stand: behind(k, -ux, -uz),
        push: { x: ux * (f.radius - 0.7), z: uz * (f.radius - 0.7) },
      };
      if (k.kind === 'coal' && L.hasDryGround(scene.id) && g.warmth > 0.62)
        c = { ...c, kind: 'cool', ...lane(k), stand: null, push: null };
    } else if (PUSH_OUT.has(k.kind))
      c = {
        kind: 'clear',
        x: k.x,
        z: k.z,
        stand: behind(k, ux, uz),
        push: { x: ux * (f.radius + 0.9), z: uz * (f.radius + 0.9) },
      };
    else if (FANNED.has(k.kind)) c = { kind: 'fan', x: k.x, z: k.z };
    else if (k.kind === 'smolder') {
      c = { kind: 'snuff', x: k.x, z: k.z };
      if (g.warmth > 0.62) c = { kind: 'cool', ...lane(k) };
    } else if (k.kind === 'paper') c = { kind: 'paper', x: k.x, z: k.z };
    else c = { kind: 'cook', x: k.x, z: k.z, h: k.h, p: k.p };
    c.task = k;
    c.urgent = OPTIONAL.has(k.kind) ? 0 : 1;
    const score = k.due - f.t + far(g, k) * 1.5 + (OPTIONAL.has(k.kind) ? 9 : 0),
      crowd = ahead(k.x, k.z);
    if (crowd > (FANNED.has(k.kind) || k.kind === 'paper' ? 1 : 0)) continue; // someone nearer has it
    if (!best || score < best.score) best = { ...c, score };
  }
  if (best && (best.urgent || f.heat > 0.4)) return best;
  if ((f.ash > 0.3 || f.heat < 0.55) && f.logs.length < 6) {
    let c = null;
    for (const o of f.cones)
      if (o.back == null) {
        if (ahead(o.x, o.z) > 0) continue;
        const d = far(g, o);
        if (!c || d < c.d) c = { d, o };
      }
    if (c) {
      const o = c.o,
        l = Math.hypot(o.x, o.z) || 1;
      return {
        kind: 'cone',
        x: o.x,
        z: o.z,
        stand: behind(o, -o.x, -o.z),
        push: { x: (o.x / l) * (f.radius - 0.6), z: (o.z / l) * (f.radius - 0.6) },
        cone: o,
        urgent: 1,
      };
    }
  }
  const l = bestLog(f, g, false, ahead);
  if (l) return { ...l, kind: 'seam', urgent: 0 };
  return best || { kind: 'wait', x: 0, z: 0, urgent: 0 };
}
/** Nearest cooling moss to a point beyond the rim. */
function lane(k) {
  const r = 3.95;
  return Math.abs(k.x) > Math.abs(k.z)
    ? { x: Math.sign(k.x) * r, z: Math.sign(k.z) * 0.3 }
    : { x: Math.sign(k.x) * 0.3, z: Math.sign(k.z) * r };
}
export function bestLog(f, g, fresh = false, ahead = null) {
  let best = null;
  for (const l of f.logs) {
    if (!landed(f, l) || (fresh && (l.rushed || l.frost > 0))) continue;
    const s = seamOf(l),
      d =
        far(g, s) -
        l.burn * 1.6 -
        (l.stage ? 3 : 0) +
        (l.frost > 0 ? 0.6 : 0) +
        (ahead ? Math.max(0, ahead(s.x, s.z) - 1) * 1.1 : 0);
    if (!best || d < best.d) best = { d, x: s.x, z: s.z, log: l };
  }
  return best;
}
