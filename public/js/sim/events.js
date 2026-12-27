// events.js — loose objects, the 360° pulse, and every incident from spawn to resolution.
// The motion helpers at the top run unchanged on the client, so predicted objects match the host.
import {
  sceneAt,
  weatherAt,
  windAt,
  gustAt,
  isWet,
  isWindy,
  capacity,
  incidentGap,
  sceneLeft,
  hasDryGround,
  onLane,
  REBOUND_RADIUS,
  coneHome,
  slabAt,
  sceneIndex,
  SCENES,
} from './land.js';

/* ---------- small helpers ---------- */
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, k) => a + (b - a) * k;
/** Seeded random number stored on the fire, so every run can be replayed exactly. */
export function roll(f) {
  f.seed = (f.seed + 0x6d2b79f5) >>> 0;
  let t = f.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const between = (f, a, b) => a + (b - a) * roll(f);

/* ---------- contact ---------- */
export const TOUCH = 0.64;
export const DRAG = { coal: 4.5, cone: 4.7, bottle: 3.7, ice: 2.7, potato: 5.0, wetleaf: 6.2, dryleaf: 5.2 };
export const BODIES = new Set(Object.keys(DRAG));
const GUIDE_COS = Math.cos(Math.PI / 3);

/** A moving flame carries an object ahead of itself. It never pulls one back. */
export function touch(b, f, dt) {
  const dx = b.x - f.x,
    dz = b.z - f.z,
    d = Math.hypot(dx, dz);
  if (d >= TOUCH || f.speed < 0.12) return false;
  const nx = d > 1e-4 ? dx / d : f.hx,
    nz = d > 1e-4 ? dz / d : f.hz,
    c = nx * f.hx + nz * f.hz,
    press = 1 - d / TOUCH;
  if (c >= GUIDE_COS) {
    const along = b.vx * f.hx + b.vz * f.hz,
      want = f.speed * (1.0 + press * 0.55);
    if (along < want) {
      const a = (want - along) * Math.min(1, dt * 24);
      b.vx += f.hx * a;
      b.vz += f.hz * a;
    }
    // Ease sideways drift toward the heading line.
    const px = -f.hz,
      pz = f.hx,
      off = dx * px + dz * pz,
      v = b.vx * px + b.vz * pz,
      dv = (-off * 4.4 * Math.min(1, f.speed) - v) * Math.min(1, dt * 11);
    b.vx += px * dv;
    b.vz += pz * dv;
    return true;
  }
  if (c > -0.12) {
    // A glancing touch deflects outward, and straight sideways at the most: never back past the flame.
    let ox = nx,
      oz = nz;
    if (c < 0) {
      ox -= f.hx * c;
      oz -= f.hz * c;
      const l = Math.hypot(ox, oz) || 1;
      ox /= l;
      oz /= l;
    }
    const out = b.vx * ox + b.vz * oz,
      want = f.speed * (0.32 + 0.5 * press);
    if (out < want) {
      const a = (want - out) * Math.min(1, dt * 15);
      b.vx += ox * a;
      b.vz += oz * a;
    }
    return true;
  }
  return false;
}

/* ---------- the pulse ---------- */
export const CYCLE = 1680,
  FLARE = 340,
  TAP = 250,
  DIP = 165,
  FLARE_MIN = 550,
  FLARE_MAX = 1120,
  FLARE_GAP = 105;
export const TAP_RADIUS = 0.68,
  FULL_RADIUS = 0.96;

/** Choose the next flare start, never within 105 ms of the last one. */
export function pickFlare(last, rnd = Math.random) {
  for (let i = 0; i < 24; i++) {
    const v = Math.round(FLARE_MIN + rnd() * (FLARE_MAX - FLARE_MIN));
    if (last == null || Math.abs(v - last) >= FLARE_GAP) return v;
  }
  return last > 835 ? FLARE_MIN : FLARE_MAX;
}
/** Strength of a release. `total` is the whole hold, `c` the time into the current cycle. */
export function pulseStrength(total, c, flare) {
  if (!(total >= 0) || !(c >= 0)) return 0;
  if (total <= TAP) return 0.25;
  if (c >= flare && c < flare + FLARE) return 1;
  if (c < flare)
    return 0.25 + 0.34 * clamp((c - (total > c + 1 ? 0 : TAP)) / Math.max(1, flare - (total > c + 1 ? 0 : TAP)), 0, 1);
  return clamp(0.59 - (0.3 * (c - flare - FLARE)) / Math.max(1, CYCLE - flare - FLARE), 0.29, 0.59);
}
export const pulseRadius = (p) => lerp(TAP_RADIUS, FULL_RADIUS, clamp((p - 0.25) / 0.75, 0, 1));
/** Outward impulse, in m/s, felt at (x, z). Null when out of reach. */
export function pulseAt(p, x, z) {
  const R = pulseRadius(p.P),
    dx = x - p.x,
    dz = z - p.z,
    d = Math.hypot(dx, dz);
  if (d > R) return null;
  const v = (2.7 + 4.9 * p.P) * (1 - 0.28 * (d / R) ** 2),
    n = d > 1e-3 ? 1 / d : 0;
  return n ? { x: dx * n * v, z: dz * n * v, d, R } : { x: (p.hx || 0) * v, z: (p.hz ?? -1) * v, d, R };
}
/** Apply every pulse released on this step at once, so opposing pushes combine before limits. */
export function applyPulses(b, pulses) {
  let x = 0,
    z = 0,
    hit = false;
  for (const p of pulses) {
    const j = pulseAt(p, b.x, b.z);
    if (j) {
      x += j.x;
      z += j.z;
      hit = true;
    }
  }
  if (!hit) return false;
  const l = Math.hypot(x, z);
  if (l < 1e-6) return true;
  const nx = x / l,
    nz = z / l,
    back = Math.min(0, b.vx * nx + b.vz * nz),
    cap = Math.min(l, 8.4);
  b.vx += nx * (cap - back);
  b.vz += nz * (cap - back);
  return true;
}

/* ---------- motion ---------- */
/** Roll, drift and rebound for one step. `env` is {t, offset}. */
export function moveBody(b, env, dt) {
  const id = sceneAt(env.t, env.offset).id,
    k = DRAG[b.kind] ?? 4.6;
  if (id === 'coast' && b.kind === 'coal') {
    const pull = 1.05 + 0.75 * Math.max(0, Math.sin(env.t * 0.8));
    b.vz -= pull * dt;
    b.vx += 0.12 * Math.sin(env.t * 0.7 + b.x) * dt;
  }
  const g = gustAt(env.t, env.offset);
  if (g > 0 && ((id === 'dunes' && (b.kind === 'cone' || b.kind === 'coal')) || (id === 'autumn' && b.kind === 'dryleaf'))) {
    const w = windAt(env.t, env.offset),
      a = g * (b.kind === 'dryleaf' ? 2.2 : 1.5);
    b.vx += w.x * a * dt;
    b.vz += w.z * a * dt;
  }
  if (b.axis != null) {
    // a coal in a Blackstone groove keeps to the channel
    const s = slabAt(b.axis),
      px = -s.uz,
      pz = s.ux,
      off = b.x * px + b.z * pz,
      v = b.vx * px + b.vz * pz;
    const a = (-off * 26 - v * 7) * dt;
    b.vx += px * a;
    b.vz += pz * a;
  }
  const d = Math.exp(-k * dt);
  b.vx *= d;
  b.vz *= d;
  const sp = Math.hypot(b.vx, b.vz),
    slow = Math.max(0, sp - 0.32 * dt);
  if (sp > 0) {
    b.vx *= slow / sp;
    b.vz *= slow / sp;
  }
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  const r = Math.hypot(b.x, b.z);
  if (r > REBOUND_RADIUS) {
    const nx = b.x / r,
      nz = b.z / r,
      out = b.vx * nx + b.vz * nz;
    b.x = nx * REBOUND_RADIUS;
    b.z = nz * REBOUND_RADIUS;
    if (out > 0) {
      b.vx -= nx * out * 1.34;
      b.vz -= nz * out * 1.34;
    }
  }
}

/* ---------- incident catalogue ---------- */
export const DEADLINE = {
  coal: 15.6,
  smolder: 13,
  ice: 15,
  stone: 18,
  sand: 15,
  vent: 15,
  drift: 15.6,
  dryleaf: 15,
  wetleaf: 14,
  bottle: 16,
  potato: 15,
  paper: 14,
  grill: 13,
  coffee: 13,
  drop: 3.6,
  splash: 3.6,
  poker: 3.6,
};
export const IMPACT_RADIUS = 0.86;
export const OPTIONAL = new Set(['grill', 'coffee']);
export const PUSH_OUT = new Set(['bottle', 'ice', 'potato', 'wetleaf']);
export const PUSH_IN = new Set(['coal', 'drift', 'dryleaf']);
export const DODGE = new Set(['drop', 'splash', 'poker']);
export const FANNED = new Set(['sand', 'vent']);
export const HANDS = new Set(['bottle', 'potato', 'paper', 'grill', 'coffee', 'poker']);
export const bodyKind = (k) => (k === 'drift' || k === 'stone' ? 'coal' : k);
export const hasBody = (task) => BODIES.has(bodyKind(task.kind));

const polar = (r, a) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r });
/** Dry-ground angle that stays clear of the moss lanes. */
function dryAngle(f, near) {
  const base =
    near == null
      ? (Math.floor(roll(f) * 4) * Math.PI) / 2 + Math.PI / 4
      : (Math.round((near - Math.PI / 4) / (Math.PI / 2)) * Math.PI) / 2 + Math.PI / 4;
  return base + between(f, -0.38, 0.38);
}
const living = (guests) => Object.values(guests).filter((g) => g.out == null);

/** Create an incident. `from` is where a thrown coal leaves the pile. */
export function spawn(f, guests, kind, from = null) {
  const id = ++f.ids,
    t = f.t,
    live = living(guests),
    task = { id, kind, at: t, on: t, due: t + DEADLINE[kind], x: 0, z: 0, vx: 0, vz: 0, p: 0 };
  const pick = live.length ? live[Math.floor(roll(f) * live.length) % live.length] : { x: 0, z: 0 };
  switch (kind) {
    case 'coal':
    case 'smolder': {
      const o = from || polar(between(f, 0.3, 1.6), roll(f) * 6.283),
        a = sceneAt(t, f.offset).id === 'dunes' ? roll(f) * 6.283 : dryAngle(f, Math.atan2(o.z, o.x));
      const p = polar(between(f, 3.92, 4.22), a);
      task.x = p.x;
      task.z = p.z;
      task.fx = o.x;
      task.fz = o.z;
      task.on = t + 1.05;
      task.due = task.on + DEADLINE[kind];
      break;
    }
    case 'drift': {
      const p = polar(between(f, 3.75, 3.95), -Math.PI / 2 + between(f, -0.85, 0.85));
      Object.assign(task, p);
      task.fx = p.x * 0.3;
      task.fz = p.z * 0.3;
      task.on = t + 0.9;
      task.due = task.on + DEADLINE.drift;
      break;
    }
    case 'stone': {
      task.axis = f.axis = ((f.axis ?? -1) + 1) % 4;
      const s = slabAt(task.axis);
      task.x = s.ux * 2.35;
      task.z = s.uz * 2.35;
      break;
    }
    case 'dryleaf':
      Object.assign(task, polar(between(f, 3.85, 4.2), roll(f) * 6.283));
      task.on = t + 0.9;
      break;
    case 'ice':
    case 'wetleaf':
      Object.assign(task, polar(between(f, 2.15, 2.6), roll(f) * 6.283));
      task.on = t + 0.8;
      break;
    case 'bottle':
    case 'potato':
      Object.assign(task, polar(between(f, 2.25, 2.7), roll(f) * 6.283));
      task.on = t + 1.0;
      break;
    case 'paper':
      Object.assign(task, polar(between(f, 1.5, 2.3), roll(f) * 6.283));
      task.on = t + 1.0;
      break;
    case 'grill':
    case 'coffee':
      Object.assign(task, polar(between(f, 1.5, 2.2), roll(f) * 6.283));
      task.on = t + 1.0;
      task.due = task.on + DEADLINE[kind];
      task.h = 0.32;
      break;
    case 'sand':
      Object.assign(task, polar(between(f, 2.3, 2.8), roll(f) * 6.283));
      break;
    case 'vent':
      Object.assign(task, polar(between(f, 2.5, 2.95), roll(f) * 6.283));
      break;
    default: {
      const a = roll(f) * 6.283,
        r = Math.sqrt(roll(f)) * 0.35;
      task.x = clamp(pick.x + Math.cos(a) * r, -3.4, 3.4);
      task.z = clamp(pick.z + Math.sin(a) * r, -3.4, 3.4);
    }
  }
  f.tasks.push(task);
  say(f, 'spawn', task.x, task.z, { id, kind });
  return task;
}

/** Append to the short feed that clients replay as sound, sparks and captions. */
export function say(f, k, x = 0, z = 0, extra = null) {
  f.feed.push({ n: ++f.feedNo, t: +f.t.toFixed(2), k, x: +x.toFixed(2), z: +z.toFixed(2), ...extra });
  if (f.feed.length > 24) f.feed.splice(0, f.feed.length - 24);
}

export const hazards = (f) => f.tasks.filter((k) => !OPTIONAL.has(k.kind));

/** Close an incident as handled. Exactly once: the task leaves the list here. */
function succeed(f, task, { points = 80, heat = 0.095, stat = null } = {}) {
  f.tasks = f.tasks.filter((k) => k !== task);
  f.score += points;
  f.heat = clamp(f.heat + heat, 0, 1);
  if (!OPTIONAL.has(task.kind)) f.ash = clamp(f.ash - 0.55, 0, 1);
  if (stat) f.stats[stat]++;
  say(f, 'done', task.x, task.z, { id: task.id, kind: task.kind, v: points });
}
/** Close an incident as missed: heat falls now, ash dulls every split after it. */
export function miss(f, task, active) {
  f.tasks = f.tasks.filter((k) => k !== task);
  if (OPTIONAL.has(task.kind)) {
    say(f, 'spoiled', task.x, task.z, { id: task.id, kind: task.kind });
    return;
  }
  const C = capacity(active);
  f.heat = clamp(f.heat - 0.11 / Math.sqrt(C), 0, 1);
  f.ash = clamp(f.ash + 0.27 / C, 0, 1);
  f.stats.missed++;
  say(f, 'miss', task.x, task.z, { id: task.id, kind: task.kind });
}

/* ---------- per-step task logic ---------- */
export function stepTasks(f, guests, active, pulses, dt) {
  const scene = sceneAt(f.t, f.offset),
    live = living(guests),
    C = capacity(active);
  for (const k of [...f.tasks]) {
    if (f.t < k.on) continue;
    const r = Math.hypot(k.x, k.z);
    if (hasBody(k)) {
      const b = k;
      const kind = b.kind;
      b.kind = bodyKind(kind);
      for (const g of live) if (touch(b, g, dt)) b.by = g.id;
      if (pulses.length) applyPulses(b, pulses);
      moveBody(b, f, dt);
      b.kind = kind;
    }
    const rr = Math.hypot(k.x, k.z);
    if (k.kind === 'stone') {
      const s = slabAt(k.axis);
      if (Math.hypot(k.x - s.x, k.z - s.z) < 0.49) {
        f.slab = { axis: k.axis, until: f.t + 12.5 };
        succeed(f, k, { points: 160, heat: 0.24, stat: 'embers' });
        say(f, 'slab', s.x, s.z);
        continue;
      }
    } else if (PUSH_IN.has(k.kind)) {
      if (rr < f.radius - 0.02) {
        const ember = k.kind !== 'dryleaf';
        succeed(f, k, {
          points: k.kind === 'coal' && scene.id === 'pine' ? 145 : k.kind === 'drift' ? 120 : 80,
          stat: ember ? 'embers' : 'prevented',
        });
        continue;
      }
      if (k.kind === 'coal' && hasDryGround(scene.id) && !onLane(k.x, k.z)) {
        // an overheated rescuer lights the grass
        const hot = live.some(
          (g) => g.warmth > 0.62 && Math.hypot(g.x - k.x, g.z - k.z) < 0.92 && Math.hypot(g.x, g.z) > f.radius - 0.1,
        );
        k.p = clamp(k.p + (hot ? dt : -dt * 0.8), 0, 1);
        if (k.p >= 1) {
          miss(f, k, active);
          say(f, 'ignite', k.x, k.z);
          continue;
        }
      }
    } else if (PUSH_OUT.has(k.kind)) {
      if (rr > f.radius + 0.34) {
        succeed(f, k, { stat: k.kind === 'bottle' ? 'bottles' : 'prevented' });
        continue;
      }
    } else if (k.kind === 'smolder') {
      for (const p of pulses) {
        const d = Math.hypot(p.x - k.x, p.z - k.z);
        if (d < 0.96) k.p += p.P >= 1 ? 1 : p.P * 0.62;
      }
      if (k.p >= 1) {
        succeed(f, k, { stat: 'prevented' });
        continue;
      }
      const hot = live.some((g) => g.warmth > 0.62 && Math.hypot(g.x - k.x, g.z - k.z) < 0.92);
      if (hot) k.due -= dt * 3.2;
    } else if (FANNED.has(k.kind)) {
      let best = 0,
        n = 0;
      for (const g of live)
        if (g.imp > 0.02 && Math.hypot(g.x - k.x, g.z - k.z) < 0.95) {
          best = Math.max(best, g.imp);
          n++;
        }
      k.p = clamp(k.p + best * 0.62 * Math.min(2, 1 + 0.35 * (n - 1)) * dt, 0, 1);
      if (k.p >= 1) {
        succeed(f, k, { stat: 'prevented' });
        continue;
      }
    } else if (k.kind === 'paper') {
      let n = 0,
        fan = 0;
      for (const g of live)
        if (Math.hypot(g.x - k.x, g.z - k.z) < 0.8) {
          n++;
          fan = Math.max(fan, g.imp);
        }
      if (n) k.p = clamp(k.p + (0.3 + 0.22 * fan) * Math.min(2, 1 + 0.4 * (n - 1)) * dt, 0, 1);
      if (k.p >= 1) {
        succeed(f, k, { stat: 'prevented' });
        continue;
      }
    } else if (OPTIONAL.has(k.kind)) {
      let rate = 0;
      for (const g of live) {
        const d = Math.hypot(g.x - k.x, g.z - k.z);
        if (d < 1.17) rate += (d < 0.47 ? 0.42 : 0.085) + g.imp * 0.3;
      }
      k.h = clamp(k.h + (rate || -0.05) * dt, 0, 1);
      if (k.h >= 1) {
        miss(f, k, active);
        continue;
      }
      if (k.h >= 0.4 && k.h <= 0.8) k.p += dt / 4.2;
      if (k.p >= 1) {
        succeed(f, k, { points: k.kind === 'grill' ? 350 : 180, heat: 0, stat: k.kind === 'grill' ? 'dinners' : 'coffees' });
        continue;
      }
    }
    if (f.t >= k.due) {
      if (DODGE.has(k.kind)) {
        let hit = 0;
        for (const g of live) {
          const d = Math.hypot(g.x - k.x, g.z - k.z);
          if (d <= IMPACT_RADIUS) {
            const dmg = 0.54 * (1 - (0.45 * d) / IMPACT_RADIUS);
            g.warmth = clamp(g.warmth - dmg, 0, 1);
            hit++;
          }
        }
        say(f, 'impact', k.x, k.z, { id: k.id, kind: k.kind, v: hit });
        if (hit) miss(f, k, active);
        else succeed(f, k, { stat: 'prevented' });
      } else miss(f, k, active);
    }
  }
  // A smaller team never inherits a crowd's work.
  while (f.tasks.length > C) {
    const spare = [...f.tasks].sort((a, b) => OPTIONAL.has(b.kind) - OPTIONAL.has(a.kind) || b.due - a.due)[0];
    f.tasks = f.tasks.filter((k) => k !== spare);
    say(f, 'eased', spare.x, spare.z, { id: spare.id });
  }
}

export function scheduleIncidents(f, guests, active) {
  if (f.t < f.inc.at || !living(guests).length) return;
  const C = capacity(active),
    left = sceneLeft(f.t);
  if (left < 9) {
    f.inc.at = f.t + left + 4;
    return;
  } // never start one as a scene ends
  if (f.tasks.length >= C) {
    f.inc.at = f.t + 0.8;
    return;
  }
  const deck = sceneAt(f.t, f.offset).deck;
  spawn(f, guests, deck[f.inc.deal++ % deck.length]);
  f.inc.at = f.t + incidentGap(f.inc.n++, C);
}

/** A split can shake a coal loose, or simply bring the next job forward. */
export function shakeLoose(f, guests, active, x, z, hard) {
  if (f.tasks.length >= capacity(active) || sceneLeft(f.t) < 17) return;
  const id = sceneAt(f.t, f.offset).id,
    first = id === 'pine' && !f.threw;
  if (first || hard || (id === 'pine' && roll(f) < 0.2)) {
    if (id === 'pine') f.threw = true;
    spawn(f, guests, id === 'coast' ? 'drift' : 'coal', { x, z });
    f.inc.at = Math.max(f.inc.at, f.t + incidentGap(f.inc.n++, capacity(active)));
  } else if (f.inc.at - f.t < 3.2) f.inc.at = f.t;
}

/* ---------- pinecones ---------- */
export const CONE_RESPAWN = 15.6;
export function stepCones(f, guests, pulses, dt) {
  const live = living(guests);
  for (const c of f.cones) {
    if (c.back != null) {
      if (f.t >= c.back) {
        Object.assign(c, coneHome(c.i), { vx: 0, vz: 0, back: null });
        say(f, 'cone+', c.x, c.z);
      }
      continue;
    }
    c.kind = 'cone';
    for (const g of live) touch(c, g, dt);
    if (pulses.length) applyPulses(c, pulses);
    moveBody(c, f, dt);
    if (Math.hypot(c.x, c.z) < f.radius) {
      c.back = f.t + CONE_RESPAWN;
      f.heat = clamp(f.heat + 0.24, 0, 1);
      f.ash = 0;
      f.score += 65;
      f.stats.cones++;
      for (const g of live) g.warmth = clamp(g.warmth + 0.36, 0, 1);
      say(f, 'cone', c.x, c.z, { v: 65 });
    }
  }
}
export { sceneIndex, SCENES, isWet, isWindy, weatherAt };
