// land.js — the ten scenes, their weather, and how pressure scales with the crowd.
// Pure data and pure functions. Shared by the browser, the server and the tests.

export const SCENE_SECONDS = 180;
export const MINUTE = 60;
export const WINDOWS = [
  [13, 21],
  [29, 38],
  [46, 56],
];
export const WARN_SECONDS = 4;

export const BED_CENTER_SHELTER = 0.63;
export const LOG_SHELTER = 0.46;
export const CUT_SHELTER_SECONDS = 3.1;
export const HOT_RADIUS = 3.12;
export const HOT_RADIUS_MAX = 3.52;
export const REBOUND_RADIUS = 4.54;
export const WALK_RADIUS = 5.3;
export const LANE_HALF_WIDTH = 0.53;

// `deck` is the order incidents are dealt in. `wood` is the order log types arrive in.
export const SCENES = [
  {
    id: 'pine',
    name: 'Pine Hollow',
    rule: 'Cool on the moss, then send stray coals home. Hot flames scorch dry grass.',
    weather: ['rain', 'still', 'squall'],
    deck: ['coal', 'smolder', 'coal', 'coal'],
    wood: ['pine', 'hollow', 'pine', 'wet', 'resin'],
  },
  {
    id: 'snow',
    name: 'Snowdrift',
    rule: 'Thaw frozen bark before it burns. Too much Fan melts the banks and floods the bed.',
    weather: ['gale', 'still', 'gale'],
    deck: ['ice', 'ice', 'splash'],
    wood: ['pine', 'pine', 'hollow', 'wet', 'pine'],
  },
  {
    id: 'stone',
    name: 'Blackstone',
    rule: 'Get behind the coal and roll it down the groove to charge a gold slab.',
    weather: ['still', 'gale', 'still'],
    deck: ['stone', 'stone', 'vent'],
    wood: ['pine', 'resin', 'hollow', 'pine', 'wet'],
  },
  {
    id: 'dunes',
    name: 'Red Dunes',
    rule: 'Fan sand off the coals. Shelter against wood when the wind rises.',
    weather: ['gale', 'still', 'gale'],
    deck: ['sand', 'sand', 'coal'],
    wood: ['pine', 'resin', 'pine', 'hollow', 'resin'],
  },
  {
    id: 'coast',
    name: 'Storm Coast',
    rule: 'The tide drags coals out to sea. Get seaward of them and push inland.',
    weather: ['rain', 'squall', 'rain'],
    deck: ['drift', 'splash', 'drift', 'bottle'],
    wood: ['wet', 'pine', 'wet', 'hollow', 'pine'],
  },
  {
    id: 'cave',
    name: 'Crystal Cave',
    rule: 'Air is scarce. Fan the blocked vents open to bring the draft back.',
    weather: ['still', 'still', 'gale'],
    deck: ['vent', 'drop', 'vent'],
    wood: ['hollow', 'pine', 'hollow', 'resin', 'wet'],
  },
  {
    id: 'autumn',
    name: 'Autumn Forest',
    rule: 'Push dry leaves in and wet leaves out. Snuff sparks on dry ground.',
    weather: ['gale', 'rain', 'still'],
    deck: ['dryleaf', 'wetleaf', 'smolder', 'dryleaf', 'wetleaf'],
    wood: ['pine', 'hollow', 'wet', 'pine', 'resin'],
  },
  {
    id: 'jungle',
    name: 'Rainforest',
    rule: 'Watch the canopy. Step out of the shadow before a heavy drop lands.',
    weather: ['rain', 'squall', 'rain'],
    deck: ['drop', 'wetleaf', 'drop', 'drop'],
    wood: ['wet', 'hollow', 'wet', 'pine', 'wet'],
  },
  {
    id: 'peak',
    name: 'High Altitude',
    rule: 'Huddle to warm up fast, and keep the vent fanned in the thin air.',
    weather: ['gale', 'still', 'gale'],
    deck: ['vent', 'ice', 'vent'],
    wood: ['pine', 'pine', 'resin', 'hollow', 'wet'],
  },
  {
    id: 'camp',
    name: 'Festival Camp',
    rule: 'Clear litter, dodge the poker, and hold supper at a gentle heat.',
    weather: ['still', 'gale', 'rain'],
    deck: ['bottle', 'grill', 'poker', 'paper', 'coffee', 'potato'],
    wood: ['pine', 'hollow', 'pine', 'resin', 'wet'],
  },
];

/**
 * A fire's `offset` is its route through the places. The last digit is where it starts. The tens choose how far it skips each
 * time: by 1, 3, 7 or 9, which share no factor with ten, so every route visits all ten places before one comes back.
 */
const SKIPS = [1, 3, 7, 9];
export const ROUTES = SKIPS.length * SCENES.length;
export const sceneIndex = (t, offset = 0) =>
  ((offset % SCENES.length) + Math.floor(t / SCENE_SECONDS) * SKIPS[Math.floor(offset / SCENES.length) % SKIPS.length]) %
  SCENES.length;
/** A route picked by `seed` that starts at none of the places in `avoid`. */
export function pickRoute(seed, avoid = []) {
  let h = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = (h ^ (h >>> 16)) >>> 0;
  const open = Array.from({ length: ROUTES }, (_, o) => o).filter((o) => !avoid.includes(sceneIndex(0, o)));
  return open[h % open.length];
}
export const sceneAt = (t, offset = 0) => SCENES[sceneIndex(t, offset)];
export const sceneLeft = (t) => SCENE_SECONDS - (t % SCENE_SECONDS);

/* ---------- the sky grows old with the fire ---------- */
// Every fire is lit in the dark. First light comes after four minutes and the sun after eight. A whole day lasts seven scenes,
// which has no factor in common with ten, so every scene gets a sunrise of its own in turn.
export const DAY_SECONDS = SCENE_SECONDS * 7;
export const FIRST_LIGHT = 240,
  SUNRISE = 480,
  SUNSET = 770,
  NIGHTFALL = 860;
const ease = (k) => {
  k = Math.max(0, Math.min(1, k));
  return k * k * (3 - 2 * k);
};
/**
 * The sky at fire age t. `light` runs from 0 (night) to 1 (morning) and back, `alt` is the sun's height in degrees, `arc` its way
 * along the day, `sunrises` how many this fire has lived to see, `next` the seconds until another one.
 * `up` and `q` drive the little dial: is the sun in the sky, and how far has it (or the moon) travelled.
 */
export function skyAt(t) {
  t = Math.max(0, t);
  const day = Math.floor(t / DAY_SECONDS),
    u = t - day * DAY_SECONDS,
    arc = (u - SUNRISE) / (SUNSET - SUNRISE);
  const light =
    u < FIRST_LIGHT || u >= NIGHTFALL
      ? 0
      : u < SUNRISE
        ? 0.66 * ease(((u - FIRST_LIGHT) / (SUNRISE - FIRST_LIGHT)) ** 1.15)
        : u < 690
          ? 0.66 + 0.34 * ease((u - SUNRISE) / 70)
          : 1 - ease((u - 690) / (NIGHTFALL - 690));
  const up = u >= SUNRISE && u < SUNSET,
    dark = day || u >= SUNSET ? DAY_SECONDS - (SUNSET - SUNRISE) : SUNRISE;
  return {
    light,
    alt: 5 * Math.sin(Math.PI * Math.max(-0.25, Math.min(1.25, arc))),
    arc,
    up,
    q: up ? arc : (u >= SUNSET ? u - SUNSET : day ? u + DAY_SECONDS - SUNSET : u) / dark,
    part: u < FIRST_LIGHT || u >= NIGHTFALL ? 'night' : u < SUNRISE ? 'dawn' : u < 690 ? 'morning' : 'sunset',
    sunrises: day + (u >= SUNRISE ? 1 : 0),
    next: u < SUNRISE ? SUNRISE - u : DAY_SECONDS - u + SUNRISE,
  };
}

/** Weather at fire age t: current kind, seconds left, and the next window if it is within the warning. */
export function weatherAt(t, offset = 0) {
  const scene = sceneAt(t, offset),
    m = t % MINUTE;
  for (let i = 0; i < 3; i++) {
    const [a, b] = WINDOWS[i];
    if (m >= a && m < b) return { kind: scene.weather[i], left: b - m, into: m - a, next: null, nextIn: 0 };
    if (m < a)
      return { kind: 'fair', left: a - m, into: 0, next: a - m <= WARN_SECONDS ? scene.weather[i] : null, nextIn: a - m };
  }
  return { kind: 'fair', left: MINUTE - m + WINDOWS[0][0], into: 0, next: null, nextIn: 0 };
}
export const isWet = (kind) => kind === 'rain' || kind === 'squall';
export const isWindy = (kind) => kind === 'gale' || kind === 'squall';

/** Unit wind direction. It holds for one weather window, then changes. */
export function windAt(t, offset = 0) {
  const s = sceneIndex(t, offset);
  if (SCENES[s].id === 'coast') return { x: 0.18, z: -0.984 }; // out to sea
  if (SCENES[s].id === 'dunes') return { x: 0.97, z: -0.243 }; // across the ridge
  const w = Math.floor(t / MINUTE) * 3 + (t % MINUTE < 25 ? 0 : t % MINUTE < 42 ? 1 : 2);
  const a = (w * 2.399963 + s * 0.7) % (Math.PI * 2);
  return { x: Math.cos(a), z: Math.sin(a) * 0.72 };
}

/** Gust envelope 0..1 so wind swells instead of switching on. */
export function gustAt(t, offset = 0) {
  const w = weatherAt(t, offset);
  if (!isWindy(w.kind)) return 0;
  const edge = Math.min(1, w.into / 0.9, w.left / 0.7);
  return Math.max(0, edge) * (0.78 + 0.22 * Math.sin(t * 2.3) * Math.sin(t * 0.91 + 1.3));
}

/** Sideways drift, in m/s, on an unsheltered flame. */
export function driftAt(t, offset, sheltered) {
  if (sheltered) return { x: 0, z: 0 };
  const g = gustAt(t, offset),
    s = sceneAt(t, offset),
    w = windAt(t, offset);
  let k = g * (s.id === 'dunes' ? 1.15 : 0.62),
    x = w.x * k,
    z = w.z * k;
  if (s.id === 'coast') {
    const wave = Math.max(0, Math.sin(t * 0.8));
    z -= 0.42 * wave;
  }
  return { x, z };
}

export function capacity(n) {
  return n <= 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : n <= 12 ? 4 : 6;
}
export const hotRadiusFor = (n) => Math.min(HOT_RADIUS_MAX, HOT_RADIUS + 0.055 * (Math.max(1, n) - 1));
export const splitHeat = (n) => 0.112 / Math.min(4, 1 + 0.56 * (Math.max(1, n) - 1));
export function dropInterval(splits, n) {
  const solo = Math.max(5.55, 7.4 - 0.056 * splits);
  return Math.max(0.76, solo / Math.min(8, 1 + 0.57 * (Math.max(1, n) - 1)));
}
export const INCIDENT_GAPS = [16.5, 18.19, 19.88];
export const incidentGap = (n, c) => Math.max(3.6, INCIDENT_GAPS[n % 3] / c);

/** Cooling moss: inside the four lanes along the axes, in the two dry forests. */
export const hasDryGround = (id) => id === 'pine' || id === 'autumn';
export const onLane = (x, z) => Math.abs(x) <= LANE_HALF_WIDTH || Math.abs(z) <= LANE_HALF_WIDTH;

export const SLOTS = [
  { x: 0.08, z: -0.93, yaw: 0.225 },
  { x: 1.75, z: 1.32, yaw: 0.39 },
  { x: -1.76, z: 1.31, yaw: -0.29 },
  { x: 0, z: 0.18, yaw: 1.04 },
  { x: 1.08, z: -0.05, yaw: -0.88 },
  { x: -1.08, z: -0.05, yaw: -1.28 },
];
export const LOG_HALF = 1.28;
export const LOG_RADIUS = 0.25;
export const axisOf = (slot) => {
  const s = SLOTS[slot];
  return { x: Math.cos(s.yaw), z: -Math.sin(s.yaw) };
};
export function alongLog(slot, d) {
  const s = SLOTS[slot],
    a = axisOf(slot);
  return { x: s.x + a.x * d, z: s.z + a.z * d };
}
export function distanceToLog(slot, x, z) {
  const s = SLOTS[slot],
    a = axisOf(slot),
    px = x - s.x,
    pz = z - s.z;
  const k = Math.max(-LOG_HALF, Math.min(LOG_HALF, px * a.x + pz * a.z));
  return Math.hypot(px - a.x * k, pz - a.z * k);
}

const CONE_ANGLES = [28, 118, 208, 298].map((d) => (d * Math.PI) / 180);
export const CONE_RADIUS = 3.98;
export const coneHome = (i) => ({ x: Math.cos(CONE_ANGLES[i]) * CONE_RADIUS, z: Math.sin(CONE_ANGLES[i]) * CONE_RADIUS });

/** Blackstone's four grooves run out along the axes to a gold slab. */
export const SLAB_RADIUS = 4.12;
export const slabAt = (axis) => {
  const a = (axis * Math.PI) / 2;
  return { x: Math.cos(a) * SLAB_RADIUS, z: Math.sin(a) * SLAB_RADIUS, ux: Math.cos(a), uz: Math.sin(a) };
};

export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds)),
    h = Math.floor(s / 3600),
    m = Math.floor(s / 60) % 60,
    q = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${q(m)}:${q(s % 60)}` : `${q(m)}:${q(s % 60)}`;
}
/** Rounded-down, spoken-length reserve: "about 4h 30m". */
export function reserveText(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}
export const RESERVE_SECONDS = 21600;
