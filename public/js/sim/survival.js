// survival.js — the shared clock, the wood, the heat, and the fire's history.
// One world = { fire, guests }. The same code is the server, the live-room host and local practice.
import * as L from './land.js';
import {
  clamp,
  roll,
  say,
  stepTasks,
  stepCones,
  scheduleIncidents,
  shakeLoose,
  pulseStrength,
  pulseRadius,
  FLARE_MIN,
  FLARE_MAX,
  CYCLE,
} from './events.js';

export const STEP = 0.05;
export const PRESENCE = 2.4; // seconds a guest stays after their last sample
export const ACTIVE = 13; // seconds of input that count toward difficulty
export const REKINDLE_AFTER = 2.1;
export const LAND_SECONDS = 0.65;
export const SMOTHER_SECONDS = 10;
export const RUSH_SECONDS = 3;
export const WALK = 3.35,
  RUN = 4.6;
export const FAN_EVERY = 0.62,
  FAN_DECAY = 1.14;
export const REACH = 0.48;
export const START_HEAT = 0.84;
export const WOODS = ['pine', 'wet', 'hollow', 'resin'];

/* ---------- creating worlds ---------- */
export function newFire({
  seq = 1,
  now = 0,
  offset = 0,
  previous = null,
  best = null,
  practice = false,
  seed = (now ^ (seq * 2654435761)) >>> 0,
} = {}) {
  const f = {
    v: 1,
    rev: 1,
    seq,
    status: 'burning',
    practice,
    offset,
    lit: now,
    t: 0,
    seed: seed >>> 0,
    ids: 0,
    heat: START_HEAT,
    ash: 0,
    radius: L.HOT_RADIUS,
    logs: [],
    nextSlot: 0,
    dealt: 0,
    drops: { left: 6, n: 0, second: null },
    cones: [0, 1, 2, 3].map((i) => ({ i, kind: 'cone', ...L.coneHome(i), vx: 0, vz: 0, back: null })),
    tasks: [],
    inc: { at: 6.7, n: 0, deal: 0 },
    chain: { n: 0, at: -99 },
    breaks: [],
    smother: null,
    melt: 0,
    slab: null,
    threw: false,
    scene: L.sceneIndex(0, offset),
    empty: { t: 0, heat: START_HEAT },
    score: 0,
    stats: { joined: 0, logs: 0, cones: 0, embers: 0, prevented: 0, bottles: 0, dinners: 0, coffees: 0, missed: 0 },
    feed: [],
    feedNo: 0,
    outcome: null,
    previous,
    best,
  };
  for (const wood of ['pine', 'pine', 'wet']) addLog(f, wood, -2);
  return f;
}
export const emptyWorld = () => ({ fire: null, guests: {} });

function addLog(f, wood = null, at = f.t) {
  const taken = new Set(f.logs.map((l) => l.slot));
  let slot = -1;
  for (let i = 0; i < 6; i++) {
    const s = (f.nextSlot + i) % 6;
    if (!taken.has(s)) {
      slot = s;
      break;
    }
  }
  if (slot < 0) return null;
  f.nextSlot = (slot + 1) % 6;
  const scene = L.SCENES[f.scene],
    n = f.dealt++;
  const log = {
    id: ++f.ids,
    slot,
    wood: wood || scene.wood[n % scene.wood.length],
    at,
    burn: 0,
    stage: 0,
    till: null,
    side: n % 2 ? 1 : -1,
    frost: scene.id === 'snow' && n % 3 !== 2 ? 1 : 0,
    rushed: false,
    team: 0,
  };
  f.logs.push(log);
  say(f, 'drop', L.SLOTS[slot].x, L.SLOTS[slot].z, { id: log.id, kind: log.wood });
  return log;
}
export const landed = (f, l) => f.t - l.at >= LAND_SECONDS;

/** Where a flame must stand to heat this log right now. */
export function seamOf(l) {
  if (l.frost > 0) return L.alongLog(l.slot, 0);
  if (l.wood === 'wet') return L.alongLog(l.slot, 0.65 * l.side * (l.stage ? -1 : 1));
  if (l.wood === 'hollow' && l.burn < 0.24) return L.alongLog(l.slot, 1.01 * l.side);
  return L.alongLog(l.slot, 0);
}

/* ---------- shelter and climate ---------- */
export function sheltered(f, x, z) {
  const r = Math.hypot(x, z);
  if (r > f.radius) return false;
  if (r < L.BED_CENTER_SHELTER) return true;
  for (const l of f.logs) if (landed(f, l) && L.distanceToLog(l.slot, x, z) < L.LOG_SHELTER) return true;
  for (const b of f.breaks) if (f.t - b.t < L.CUT_SHELTER_SECONDS && L.distanceToLog(b.slot, x, z) < L.LOG_SHELTER) return true;
  return false;
}
/** Personal warmth change per second, with a reason the HUD can name. */
export function climate(f, g, guests) {
  const w = L.weatherAt(f.t, f.offset).kind,
    id = L.SCENES[f.scene].id,
    r = Math.hypot(g.x, g.z);
  if (f.slab && f.t < f.slab.until) {
    const s = L.slabAt(f.slab.axis);
    if (Math.hypot(g.x - s.x, g.z - s.z) < 1.15) return { rate: 0.42, why: 'slab' };
  }
  if (r <= f.radius) {
    if (L.isWet(w) && !sheltered(f, g.x, g.z)) return { rate: -0.16, why: 'rain' };
    if (id === 'peak' && guests)
      for (const o of Object.values(guests))
        if (o !== g && o.out == null && Math.hypot(o.x - g.x, o.z - g.z) < 0.96) return { rate: 0.52, why: 'huddle' };
    return { rate: 0.25, why: 'bed' };
  }
  if (L.hasDryGround(id) && L.onLane(g.x, g.z) && g.warmth > 0.55) return { rate: -0.48, why: 'moss' };
  if (L.isWet(w)) return { rate: -0.27, why: 'rain' };
  if (L.isWindy(w)) return { rate: -0.156, why: 'gale' };
  return { rate: -0.092, why: 'outside' };
}

/* ---------- counting people ---------- */
export const guestsOf = (w) => Object.values(w.guests);
export const activeCount = (w) => {
  const f = w.fire;
  let n = 0;
  for (const g of guestsOf(w)) if (g.out == null && f.t - g.active <= ACTIVE) n++;
  return Math.max(n, Object.keys(w.guests).length ? 1 : 0);
};

/* ---------- one live step ---------- */
export function step(w, dt) {
  const f = w.fire,
    guests = w.guests;
  f.t += dt;
  const list = guestsOf(w);

  // Scene change: keep the fire, drop the scene's own jobs without penalty.
  const s = L.sceneIndex(f.t, f.offset);
  if (s !== f.scene) {
    f.scene = s;
    f.tasks = [];
    f.melt = 0;
    f.slab = null;
    f.threw = false;
    f.inc.deal = 0;
    f.inc.at = Math.max(f.inc.at, f.t + 4);
    if (L.SCENES[s].id === 'snow') for (const l of f.logs) if (l.burn < 0.35) l.frost = 1;
    say(f, 'scene', 0, 0, { v: s });
  }
  const scene = L.SCENES[s],
    weather = L.weatherAt(f.t, f.offset).kind,
    n = activeCount(w),
    rain = L.isWet(weather),
    still = weather === 'still';

  /* flames */
  const pulses = [];
  for (const g of list) {
    const ox = g.x,
      oz = g.z;
    if (g.ease > dt) {
      const k = dt / g.ease;
      g.x += (g.tx - g.x) * k;
      g.z += (g.tz - g.z) * k;
      g.ease -= dt;
    } else {
      g.x = g.tx;
      g.z = g.tz;
      g.ease = 0;
    }
    const vx = (g.x - ox) / dt,
      vz = (g.z - oz) / dt,
      sp = Math.hypot(vx, vz);
    g.speed = Math.min(sp, RUN + 1.2);
    if (sp > 0.12) {
      g.hx = vx / sp;
      g.hz = vz / sp;
    }
    if (g.out != null) {
      g.imp = 0;
      g.fan = false;
      continue;
    }
    // Fan: a full puff every 0.62 s while held, fading in between.
    g.imp = Math.max(0, g.imp - FAN_DECAY * dt);
    g.puff -= dt;
    if (g.fan && g.puff <= 0) {
      g.imp = 1;
      g.puff = FAN_EVERY;
    }
    if (g.fan) g.held += dt * 1000;
    else g.held = 0;
    // A release lands on the last substep of the sweep that carried the flame there.
    if (g.queue.length && (g.ease === 0 || Math.hypot(g.queue[0].x - g.x, g.queue[0].z - g.z) < 0.06))
      for (const p of g.queue.splice(0)) {
        pulses.push({ ...p, by: g.id });
        say(f, 'pulse', p.x, p.z, { v: +p.P.toFixed(2), by: g.id });
      }
    const c = climate(f, g, guests);
    g.why = c.why;
    g.warmth = clamp(g.warmth + c.rate * dt, 0, 1);
    // Hot flames scorch dry ground beyond the rim.
    if (L.hasDryGround(scene.id)) {
      const r = Math.hypot(g.x, g.z),
        dry = r > f.radius + 0.15 && !L.onLane(g.x, g.z) && g.warmth > 0.62;
      g.scorch = clamp(g.scorch + (dry ? dt * (g.speed < 1.2 ? 1 : 0.3) : -dt * 1.5), -2, 2);
      if (g.scorch >= 1.9) {
        g.scorch = -2;
        f.heat = clamp(f.heat - 0.035, 0, 1);
        say(f, 'scorch', g.x, g.z, { by: g.id });
      }
    } else g.scorch = 0;
    if (g.warmth <= 0) {
      g.out = f.t;
      g.rush = 0;
      g.carry = false;
      g.fan = false;
      g.imp = 0;
      g.queue.length = 0;
      say(f, 'out', g.x, g.z, { by: g.id });
    }
  }
  const live = list.filter((g) => g.out == null);

  // Pulses move other flames a little, once every 0.76 s, and never harm them.
  if (pulses.length)
    for (const g of live) {
      if (f.t - g.shoveAt < 0.76) continue;
      let x = 0,
        z = 0;
      for (const p of pulses) {
        if (p.by === g.id) continue;
        const R = pulseRadius(p.P),
          dx = g.x - p.x,
          dz = g.z - p.z,
          d = Math.hypot(dx, dz);
        if (d < R && d > 1e-3) {
          const k = (0.44 * p.P * (1 - 0.4 * (d / R) ** 2)) / d;
          x += dx * k;
          z += dz * k;
        }
      }
      const l = Math.hypot(x, z);
      if (l < 0.01) continue;
      const k = Math.min(1, 0.44 / l);
      g.shoveAt = f.t;
      g.shoveNo++;
      g.sx = x * k;
      g.sz = z * k;
      g.x += g.sx;
      g.z += g.sz;
      g.tx = g.x;
      g.tz = g.z;
    }

  /* loose objects and incidents */
  stepCones(f, guests, pulses, dt);
  stepTasks(f, guests, n, pulses, dt);

  /* wood */
  const L6 = f.logs.length;
  for (const l of [...f.logs]) {
    if (!landed(f, l)) continue;
    const at = seamOf(l),
      crew = live.filter((g) => Math.hypot(g.x - at.x, g.z - at.z) <= REACH);
    if (l.frost > 0) {
      if (crew.length) {
        const F = crew.reduce((a, g) => a + g.imp, 0) / crew.length;
        l.frost = Math.max(0, l.frost - (0.55 + 0.54 * F + (crew.length > 1 ? 0.32 : 0)) * dt);
        if (l.frost === 0) say(f, 'thaw', at.x, at.z, { id: l.id });
      }
      continue;
    }
    // Rush: carried heat lands once per log, however many arrive together.
    const runner = !l.rushed && crew.find((g) => g.carry && f.t < g.rush);
    if (runner) {
      l.rushed = true;
      runner.carry = false;
      l.burn = Math.min(1, l.burn + 0.32);
      say(f, 'carry', at.x, at.z, { id: l.id, by: runner.id });
    }
    if (crew.length) {
      const N = crew.length,
        F = crew.reduce((a, g) => a + g.imp, 0) / N;
      let rate = N === 1 ? 0.232 : Math.min(0.71, 0.422 + 0.073 * (N - 2));
      rate *= rain ? 0.8 + 1.35 * F : still ? 0.21 + 2.35 * F : 1 + 1.25 * F;
      rate /= 1 + 0.087 * Math.max(0, L6 - 2);
      if (scene.id === 'peak' && N === 1 && n > 1) rate *= 0.73;
      l.burn += rate * dt;
      l.team = N > 1 ? l.team + dt : l.team;
    } else l.burn = Math.max(0, l.burn - (rain ? 0.025 : 0.009) * dt);
    if (l.wood === 'wet') {
      if (!l.stage && l.burn >= 0.42) {
        l.stage = 1;
        l.till = f.t + 4;
        const far = seamOf(l),
          mate = live.find((g) => !crew.includes(g) && Math.hypot(g.x - far.x, g.z - far.z) <= REACH);
        if (mate) {
          l.burn += 0.27;
          l.team = Math.max(l.team, 0.5);
        }
        say(f, 'flip', far.x, far.z, { id: l.id });
      } else if (l.stage && f.t >= l.till && l.burn < 1) {
        l.stage = 0;
        l.till = null;
        l.burn = 0.18;
        say(f, 'reset', at.x, at.z, { id: l.id });
      }
    }
    if (l.burn >= 1) split(w, l, crew, n);
  }

  /* the drop clock */
  const d = f.drops,
    room = 6 - f.logs.length,
    solo = n <= 1,
    rescue = solo && f.tasks.some((k) => k.kind !== 'grill' && k.kind !== 'coffee');
  if (d.second != null) {
    d.second -= dt;
    if (d.second <= 0) {
      d.second = null;
      if (room > 0) addLog(f);
    }
  }
  if (room > 0) {
    const pace = (rescue ? 0.575 : 1) * (f.logs.length <= 1 ? 2.3 : f.logs.length === 2 ? 1.25 : 1);
    d.left -= dt * pace;
    if (d.left <= 0) {
      if (solo && rescue && f.logs.length >= 5)
        d.left = 0.6; // never bury a lone rescuer
      else {
        addLog(f);
        d.n++;
        d.left += L.dropInterval(f.splits || 0, n);
        if (d.left < 0) d.left = L.dropInterval(f.splits || 0, n);
        if (d.n % 4 === 0 && f.logs.length < 6) d.second = 1.15;
      }
    }
  }
  scheduleIncidents(f, guests, n);

  /* snowmelt */
  if (scene.id === 'snow') {
    const act = Math.max(1, n),
      fan = live.filter((g) => g.fan).length,
      banks = live.filter((g) => g.warmth > 0.75 && Math.hypot(g.x, g.z) > f.radius - 0.2).length;
    const rise = 0.105 * Math.sqrt(fan / act) + 0.05 * Math.sqrt(banks / act);
    f.melt = clamp(f.melt + (rise > 0 ? rise : -0.15) * dt, 0, 1);
    if (f.melt >= 1) {
      f.heat = clamp(f.heat - 0.16, 0, 1);
      f.melt = 0.05;
      say(f, 'flood');
    }
  }

  /* shared heat */
  let drain = 0.009 + 0.00165 * f.logs.length + (rain ? 0.005 : still ? 0.013 : weather === 'gale' ? 0.004 : 0);
  let draft = 0;
  for (const g of live) if (Math.hypot(g.x, g.z) <= f.radius) draft = Math.max(draft, g.imp);
  drain -= draft * (still ? 0.048 : 0.005);
  if (f.slab) {
    if (f.t < f.slab.until) drain -= 0.017;
    else f.slab = null;
  }
  f.heat = clamp(f.heat - drain * dt, 0, 1);
  const want = L.hotRadiusFor(n);
  f.radius += clamp(want - f.radius, -0.12 * dt, 0.12 * dt);

  /* six logs smother */
  if (f.logs.length >= 6 && f.logs.every((l) => landed(f, l))) {
    if (f.smother == null) {
      f.smother = f.t + SMOTHER_SECONDS;
      say(f, 'smother');
    }
  } else if (f.logs.length < 6) f.smother = null;
  if (f.breaks.length && f.t - f.breaks[0].t > 9) f.breaks = f.breaks.filter((b) => f.t - b.t <= 9);

  if (f.heat <= 0) end(f, 'cold', f.t);
  else if (f.smother != null && f.t >= f.smother) end(f, 'smothered', f.smother);
}

function split(w, l, crew, n) {
  const f = w.fire,
    c = L.SLOTS[l.slot];
  f.logs = f.logs.filter((k) => k !== l);
  f.splits = (f.splits || 0) + 1;
  f.stats.logs++;
  f.chain.n = f.t - f.chain.at <= 5.5 ? Math.min(5, f.chain.n + 1) : 1;
  f.chain.at = f.t;
  const pts = 100 * f.chain.n + (l.team > 0.48 ? 50 : 0);
  f.score += pts;
  const F = crew.length ? crew.reduce((a, g) => a + g.imp, 0) / crew.length : 0;
  f.heat = clamp(f.heat + L.splitHeat(n) * (1 - 0.75 * f.ash), 0, 1);
  for (const g of crew) {
    g.rush = f.t + RUSH_SECONDS;
    g.carry = true;
  }
  if (f.logs.length < 6) f.smother = null;
  f.breaks.push({ id: l.id, slot: l.slot, wood: l.wood, frost: 0, t: f.t, seed: (roll(f) * 65536) | 0, n: f.chain.n });
  say(f, 'split', c.x, c.z, { id: l.id, kind: l.wood, v: pts, c: f.chain.n, by: crew.map((g) => g.id).slice(0, 4) });
  shakeLoose(f, w.guests, n, c.x, c.z, l.wood === 'resin' && F > 0.62);
}

function end(f, cause, t) {
  if (f.status !== 'burning') return;
  f.status = 'ended';
  f.t = t;
  const duration = t;
  f.outcome = { cause, duration, scene: L.sceneIndex(Math.max(0, t - 1e-6), f.offset), at: f.lit + t * 1000 };
  if (cause === 'cold') f.heat = 0;
  f.tasks = [];
  f.smother = null;
  f.record = f.best == null || duration > f.best;
  say(f, 'end', 0, 0, { kind: cause });
}

/* ---------- wall-clock settlement ---------- */
/** Bring the world to `now`. Live time runs in 50 ms steps; empty time is one exact subtraction. */
export function settle(w, now) {
  const f = w.fire;
  if (!f || f.status !== 'burning') return w;
  const target = (now - f.lit) / 1000;
  while (f.status === 'burning' && target - f.t > 1e-6) {
    if (f.empty) {
      settleEmpty(f, target);
      break;
    }
    // Anyone who stopped sending leaves at an exact moment, not when we happened to look.
    let gone = Infinity;
    for (const g of guestsOf(w)) gone = Math.min(gone, g.seen + PRESENCE);
    if (gone <= f.t + 1e-9) {
      for (const g of guestsOf(w)) if (g.seen + PRESENCE <= f.t + 1e-9) delete w.guests[g.id];
      if (!guestsOf(w).length) vacate(w);
      continue;
    }
    step(w, Math.min(STEP, target - f.t, Math.max(1e-6, gone - f.t)));
  }
  return w;
}
function settleEmpty(f, target) {
  const cold = f.empty.t + f.empty.heat * L.RESERVE_SECONDS,
    dead = f.smother != null ? Math.min(cold, f.smother) : cold;
  if (target >= dead - 1e-9) {
    const cause = dead < cold ? 'smothered' : 'cold';
    f.scene = L.sceneIndex(dead, f.offset);
    end(f, cause, dead);
    return;
  }
  const gone = target - f.t;
  f.t = target;
  f.heat = clamp(f.empty.heat - (target - f.empty.t) / L.RESERVE_SECONDS, 0, 1);
  for (const l of f.logs) if (l.burn > 0) l.burn = Math.max(0, l.burn - 0.009 * gone);
  f.scene = L.sceneIndex(f.t, f.offset);
}
/** Bank the coals: no drops, no weather damage, no incidents. A running smother deadline still counts. */
function vacate(w) {
  const f = w.fire;
  f.empty = { t: f.t, heat: f.heat };
  f.tasks = [];
  f.slab = null;
  f.melt = 0;
  f.breaks = [];
  for (const l of f.logs) {
    if (l.stage) {
      l.stage = 0;
      l.till = null;
      l.burn = Math.min(l.burn, 0.18);
    }
  }
}
/** Seconds the fire would last with nobody here. */
export function reserveSeconds(f) {
  if (!f || f.status !== 'burning') return 0;
  const cold = f.heat * L.RESERVE_SECONDS;
  return f.smother != null ? Math.max(0, Math.min(cold, f.smother - f.t)) : cold;
}

/* ---------- guests ---------- */
export const cleanName = (s) =>
  String(s ?? '')
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
const FIRST = [
  'Ash',
  'Fern',
  'Rowan',
  'Wren',
  'Moss',
  'Flint',
  'Hazel',
  'Pip',
  'Sorrel',
  'Birch',
  'Juno',
  'Tarn',
  'Clove',
  'Sage',
  'Lark',
  'Thorn',
];
export const madeUpName = (id) => {
  let h = 7;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `${FIRST[h % FIRST.length]} ${10 + ((h >>> 6) % 90)}`;
};
/** Same name twice? The later guest gets a small number, never a different look. */
export function labels(guests) {
  const seen = new Map(),
    out = {};
  for (const g of Object.values(guests).sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1))) {
    const k = g.name.toLowerCase(),
      c = (seen.get(k) || 0) + 1;
    seen.set(k, c);
    out[g.id] = c > 1 ? `${g.name} ${c}` : g.name;
  }
  return out;
}

/** Join, resume or relight. Two people starting together share one new run. Without an `offset` a new fire takes a route by chance. */
export function join(w, { id, name, offset = null, practice = false, seed }, now) {
  settle(w, now);
  let relit = false;
  if (!w.fire || w.fire.status !== 'burning') {
    const p = w.fire;
    w.guests = {};
    relit = true;
    w.fire = newFire({
      seq: p ? p.seq + 1 : 1,
      now,
      offset: offset ?? L.pickRoute(seed ?? now, p ? [L.sceneIndex(0, p.offset), p.outcome?.scene] : []),
      practice,
      seed,
      previous: p?.outcome ? p.outcome.duration : (p?.previous ?? null),
      best: p?.outcome ? Math.max(p.outcome.duration, p.best ?? 0) : (p?.best ?? null),
    });
    if (p) w.fire.rev = p.rev + 1;
  }
  const f = w.fire,
    back = w.guests[id];
  if (f.empty) {
    f.empty = null;
    f.inc.at = Math.max(f.inc.at, f.t + (relit ? 6.7 : 5));
    f.drops.left = Math.max(f.drops.left, 2.5);
  }
  if (!back) {
    f.stats.joined++;
    const a = f.stats.joined * 2.399963,
      r = guestsOf(w).length ? 0.9 : 0.01;
    w.guests[id] = {
      id,
      name: cleanName(name) || madeUpName(id),
      x: Math.cos(a) * r,
      z: Math.sin(a) * r + 0.3,
      tx: 0,
      tz: 0,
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
      seen: f.t,
      active: f.t,
      since: f.t,
      scorch: 0,
      shoveAt: -9,
      shoveNo: 0,
      sx: 0,
      sz: 0,
      why: 'bed',
    };
    const g = w.guests[id];
    g.tx = g.x;
    g.tz = g.z;
    say(f, 'join', g.x, g.z, { by: id });
  } else {
    back.seen = f.t;
    back.active = f.t;
    if (name) back.name = cleanName(name) || back.name;
  }
  f.rev++;
  return { guest: w.guests[id], relit };
}

/** One input sample. Everything is checked; nothing about time, score or outcome is accepted. */
export function sample(w, id, s, now, { ease = null } = {}) {
  settle(w, now);
  const f = w.fire,
    g = w.guests[id];
  if (!f || f.status !== 'burning' || !g) return false;
  const num = (v, a, b, d) => (Number.isFinite(v) ? clamp(v, a, b) : d),
    gap = Math.max(0.016, f.t - g.seen);
  g.seen = f.t;
  if (g.out != null) {
    if (s.rekindle && f.t - g.out >= REKINDLE_AFTER) rekindle(f, g);
    return true;
  }
  let x = num(s.x, -L.WALK_RADIUS, L.WALK_RADIUS, g.tx),
    z = num(s.z, -L.WALK_RADIUS, L.WALK_RADIUS, g.tz);
  if ((s.ack | 0) < g.shoveNo) {
    x += g.sx;
    z += g.sz;
  } // the client has not felt this nudge yet
  const r = Math.hypot(x, z);
  if (r > L.WALK_RADIUS) {
    x *= L.WALK_RADIUS / r;
    z *= L.WALK_RADIUS / r;
  }
  const dx = x - g.tx,
    dz = z - g.tz,
    dist = Math.hypot(dx, dz),
    top = ((f.t < g.rush + 0.6 ? RUN : WALK) + 1.6) * gap + 0.45,
    k = dist > top ? top / dist : 1;
  if (dist > 0.03) g.active = f.t;
  g.tx += dx * k;
  g.tz += dz * k;
  g.ease = ease ?? clamp(gap, 0.05, 0.3);
  if (Number.isFinite(s.hx) && Number.isFinite(s.hz)) {
    const h = Math.hypot(s.hx, s.hz);
    if (h > 0.05) {
      g.hx = s.hx / h;
      g.hz = s.hz / h;
    }
  }
  const fan = !!s.fan;
  if (fan) g.active = f.t;
  if (fan && !g.fan) g.puff = Math.min(g.puff, 0);
  g.fan = fan;
  if (fan && Number.isFinite(s.held)) g.held = clamp(s.held, 0, CYCLE);
  if (Number.isFinite(s.flare)) g.flare = clamp(s.flare, FLARE_MIN, FLARE_MAX);
  if (s.rel && Number.isInteger(s.rel.n) && s.rel.n > g.rel) {
    g.rel = s.rel.n;
    g.active = f.t;
    const fl = num(s.rel.flare, FLARE_MIN, FLARE_MAX, 800),
      P = pulseStrength(num(s.rel.total, 0, 6e5, 0), num(s.rel.c, 0, CYCLE, 0), fl),
      px = num(s.rel.x, -6, 6, g.tx),
      pz = num(s.rel.z, -6, 6, g.tz),
      far = Math.hypot(px - g.tx, pz - g.tz) > 0.9;
    if (P > 0) g.queue.push({ x: far ? g.tx : px, z: far ? g.tz : pz, P, hx: g.hx, hz: g.hz });
  }
  return true;
}
function rekindle(f, g) {
  Object.assign(g, {
    out: null,
    warmth: 1,
    x: 0,
    z: 0.2,
    tx: 0,
    tz: 0.2,
    ease: 0,
    rush: 0,
    carry: false,
    fan: false,
    imp: 0,
    active: f.t,
    scorch: 0,
  });
  g.queue.length = 0;
  say(f, 'rekindle', 0, 0.2, { by: g.id });
}

export function leave(w, id, now) {
  settle(w, now);
  const f = w.fire;
  if (!f || !w.guests[id]) return;
  delete w.guests[id];
  f.rev++;
  if (f.status === 'burning' && !guestsOf(w).length) vacate(w);
}

/** A saved fire with nobody in it: treat the save as the moment the last person left. */
export function bank(w) {
  if (w.fire?.status === 'burning' && !w.fire.empty && !guestsOf(w).length) vacate(w);
  return w;
}

/** What the welcome screen may know. Works on a copy, so looking never tends the fire. */
export function peek(saved, now) {
  if (!saved?.fire) return { status: 'none', next: 1, previous: null, best: null };
  const w = structuredClone(saved);
  bank(w);
  settle(w, now);
  const f = w.fire,
    on = guestsOf(w).length;
  const base = { seq: f.seq, t: f.t, scene: f.scene, previous: f.previous, best: f.best };
  if (f.status !== 'burning')
    return {
      ...base,
      status: 'ended',
      next: f.seq + 1,
      duration: f.outcome.duration,
      cause: f.outcome.cause,
      previous: f.outcome.duration,
      best: Math.max(f.outcome.duration, f.best ?? 0),
      scene: f.outcome.scene,
    };
  return {
    ...base,
    status: 'burning',
    online: on,
    heat: f.heat,
    logs: f.logs.length,
    reserve: reserveSeconds(f),
    smother: f.smother != null ? f.smother - f.t : null,
  };
}
