// game.js — input, camera intent, practice, guidance and presentation.
import * as L from './sim/land.js';
import * as S from './sim/survival.js';
import { guide } from './sim/guide.js';
import { pickFlare, pulseStrength, CYCLE, FLARE, DODGE, OPTIONAL, IMPACT_RADIUS } from './sim/events.js';
import { LocalSession, openSession } from './net.js';
import { Sound } from './sound.js';

const $ = (id) => document.getElementById(id),
  body = document.body,
  app = $('app'),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  store = {
    get(k) {
      try {
        return localStorage.getItem('ember.' + k);
      } catch {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem('ember.' + k, v);
      } catch {
        /* private mode */
      }
    },
  };
/** Phones are looked at in daylight, so they start brighter. */
const glow = () => clamp(+store.get('light') || (matchMedia('(pointer: coarse)').matches ? 1.25 : 1.05), 0.7, 2);
function bright() {
  if (!stage) return;
  stage.light = glow();
  const c = document.querySelector('.soft');
  if (c) c.style.filter = `brightness(${(0.4 + 0.6 * glow()).toFixed(2)})`;
}
const buzz = (ms) => {
  if (!reduced.matches)
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* not on this device */
    }
};
const text = (el, s) => {
  if (el.textContent !== s) el.textContent = s;
};
const sound = new Sound(),
  reduced = matchMedia('(prefers-reduced-motion: reduce)');
let stage,
  shared = null,
  practice = null,
  ses = null,
  phase = 'boot',
  last = 0,
  lastFeed = 0,
  lastSeq = -1,
  lastScene = -1,
  pulses = [],
  hint = null,
  shown = {},
  hudAt = 0,
  endAt = 0,
  pick = 0,
  askJoin = false,
  cardT = 0,
  foreT = 0,
  titleWorld = null;
const me = { x: 0, z: 0.3, vx: 0, vz: 0, hx: 0, hz: -1, ack: 0, rel: 0, px: 0, pz: 0, dead: false, warm: 1 };
const inp = {
  x: 0,
  y: 0,
  keys: new Set(),
  stick: null,
  fan: null,
  start: 0,
  flare: 800,
  cycle: 0,
  orbit: new Map(),
  pinch: 0,
  tapT: 0,
};

/* ---------- input ---------- */
const stickEl = $('stick'),
  knob = stickEl.firstElementChild,
  fanEl = $('fan'),
  arc = fanEl.querySelector('.a'),
  dot = fanEl.querySelector('.d');
function setStick(e) {
  const r = stickEl.getBoundingClientRect(),
    R = r.width * 0.36;
  let x = (e.clientX - r.left - r.width / 2) / R,
    y = (e.clientY - r.top - r.height / 2) / R;
  const m = Math.hypot(x, y);
  if (m > 1) {
    x /= m;
    y /= m;
  }
  knob.style.transform = `translate(${x * R}px,${y * R}px)`;
  const k = Math.min(1, m),
    out = k < 0.14 ? 0 : (k - 0.14) / 0.86;
  inp.x = m > 0 ? (x / Math.max(k, 1e-3)) * out * (m > 1 ? 1 : 1) : 0;
  inp.y = m > 0 ? (-y / Math.max(k, 1e-3)) * out : 0;
}
const dropStick = () => {
  inp.stick = null;
  inp.x = inp.y = 0;
  knob.style.transform = '';
};
stickEl.addEventListener('pointerdown', (e) => {
  if (inp.stick != null) return;
  inp.stick = e.pointerId;
  try {
    stickEl.setPointerCapture(e.pointerId);
  } catch {
    /* synthetic pointer */
  }
  setStick(e);
  e.preventDefault();
});
stickEl.addEventListener('pointermove', (e) => {
  if (e.pointerId === inp.stick) setStick(e);
});
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'])
  stickEl.addEventListener(n, (e) => {
    if (e.pointerId === inp.stick) dropStick();
  });

function fanDown(id) {
  if (inp.fan != null || phase !== 'play' || me.dead) return;
  inp.fan = id;
  inp.start = performance.now();
  inp.cycle = 0;
  inp.flare = pickFlare(inp.flare);
  inp.cued = false;
  fanEl.classList.add('down');
}
function fanUp(id, cancel) {
  if (inp.fan !== id) return;
  const t = performance.now(),
    total = t - inp.start,
    c = total % CYCLE;
  inp.fan = null;
  fanEl.classList.remove('down', 'hit');
  if (cancel || phase !== 'play' || me.dead) return;
  const f = Math.floor(total / CYCLE) === inp.cycle ? inp.flare : pickFlare(inp.flare),
    P = pulseStrength(total, c, f);
  if (P <= 0) return;
  const rel = { n: ++me.rel, total, c, flare: f, x: me.x, z: me.z };
  inp.rel = rel;
  pulses.push({ x: me.x, z: me.z, P, hx: me.hx, hz: me.hz });
  stage.pulse(me.x, me.z, P, true);
  sound.cue('pulse', { v: P, mine: true });
  if (P >= 1) buzz(14);
}
fanEl.addEventListener('pointerdown', (e) => {
  if (e.button > 0) return;
  try {
    fanEl.setPointerCapture(e.pointerId);
  } catch {
    /* synthetic pointer */
  }
  fanDown(e.pointerId);
  e.preventDefault();
  e.stopPropagation();
});
fanEl.addEventListener('pointerup', (e) => fanUp(e.pointerId, false));
fanEl.addEventListener('pointercancel', (e) => fanUp(e.pointerId, true));
fanEl.addEventListener('lostpointercapture', (e) => fanUp(e.pointerId, true));
fanEl.addEventListener('contextmenu', (e) => e.preventDefault());
fanEl.addEventListener('click', (e) => e.preventDefault());
$('fanzone').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
}); // a near miss does nothing at all
stickEl.addEventListener('contextmenu', (e) => e.preventDefault());

const cv = $('scene');
cv.addEventListener('pointerdown', (e) => {
  inp.orbit.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try {
    cv.setPointerCapture(e.pointerId);
  } catch {
    /* synthetic pointer */
  }
  const t = performance.now();
  if (body.classList.contains('quiet') && t - inp.tapT < 340) quiet(false);
  inp.tapT = t;
});
cv.addEventListener('pointermove', (e) => {
  const p = inp.orbit.get(e.pointerId);
  if (!p || phase !== 'play') return;
  const dx = e.clientX - p.x;
  if (inp.orbit.size === 1) stage.yaw -= dx * 0.0042;
  p.x = e.clientX;
  p.y = e.clientY;
  if (inp.orbit.size === 2) {
    const [a, b] = [...inp.orbit.values()],
      d = Math.hypot(a.x - b.x, a.y - b.y);
    if (inp.pinch) stage.dist = clamp((stage.dist * inp.pinch) / d, 0.66, 1.75);
    inp.pinch = d;
  }
});
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'])
  cv.addEventListener(n, (e) => {
    inp.orbit.delete(e.pointerId);
    inp.pinch = 0;
  });
cv.addEventListener(
  'wheel',
  (e) => {
    if (phase === 'play') stage.dist = clamp(stage.dist * Math.exp(e.deltaY * 0.0011), 0.66, 1.75);
    e.preventDefault();
  },
  { passive: false },
);
const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName),
  open_ = () => document.querySelector('dialog[open]');
addEventListener('keydown', (e) => {
  if (typing(e) || open_() || phase !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.code;
  if (/^(Key[WASD]|Arrow)/.test(k)) {
    inp.keys.add(k);
    e.preventDefault();
  } else if (k === 'Space') {
    if (!e.repeat) {
      if (me.dead) $('again').click();
      else fanDown('key');
    }
    e.preventDefault();
  } else if (k === 'KeyH' && !e.repeat) quiet(!body.classList.contains('quiet'));
  else if (k === 'Equal' || k === 'NumpadAdd') stage.dist = clamp(stage.dist * 0.92, 0.66, 1.75);
  else if (k === 'Minus' || k === 'NumpadSubtract') stage.dist = clamp(stage.dist * 1.08, 0.66, 1.75);
});
addEventListener('keyup', (e) => {
  inp.keys.delete(e.code);
  if (e.code === 'Space') fanUp('key', false);
});
function calm() {
  inp.keys.clear();
  dropStick();
  if (inp.fan != null) fanUp(inp.fan, true);
  inp.orbit.clear();
  inp.pinch = 0;
}
addEventListener('blur', calm);
addEventListener('orientationchange', calm);
document.addEventListener('visibilitychange', () => {
  calm();
  if (document.hidden) {
    if (phase === 'play' && ses === shared) {
      ses.leave();
      toTitle('You stepped away, so your flame left the fire. The coals are banked.');
    }
    sound.ctx?.suspend?.().catch(() => {});
  } else {
    last = 0;
    if (sound.on) sound.ctx?.resume?.().catch(() => {});
  }
});
addEventListener('pagehide', () => {
  if (phase === 'play' && ses === shared) ses.leave();
});
for (const n of ['gesturestart', 'dblclick'])
  document.addEventListener(
    n,
    (e) => {
      if (!typing(e)) e.preventDefault();
    },
    { passive: false },
  );

function axes() {
  const k = inp.keys;
  let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0),
    y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
  if (x || y) {
    const l = Math.hypot(x, y);
    return [x / l, y / l];
  }
  return [inp.x, inp.y];
}

/* ---------- moving my flame ---------- */
function move(dt, f, g) {
  if (g.out != null) {
    me.vx = me.vz = 0;
    if (!me.dead) {
      me.dead = true;
      calm();
    }
    return;
  }
  if (me.dead) {
    me.dead = false;
    me.x = 0;
    me.z = 0.2;
    me.vx = me.vz = 0;
    inp.again = false;
  }
  const [ix, iy] = axes(),
    yaw = stage.yaw,
    top = f.t < g.rush ? S.RUN : S.WALK,
    fx = -Math.sin(yaw),
    fz = -Math.cos(yaw),
    rx = Math.cos(yaw),
    rz = -Math.sin(yaw),
    wx = (rx * ix + fx * iy) * top,
    wz = (rz * ix + fz * iy) * top,
    k = 1 - Math.exp(-dt * 17);
  me.vx += (wx - me.vx) * k;
  me.vz += (wz - me.vz) * k;
  const m = Math.hypot(ix, iy);
  if (m > 0.05) {
    const l = Math.hypot(wx, wz) || 1;
    me.hx = wx / l;
    me.hz = wz / l;
  } else if (Math.hypot(me.vx, me.vz) < 0.05) me.vx = me.vz = 0;
  me.sheltered = S.sheltered(f, me.x, me.z);
  const d = L.driftAt(f.t, f.offset, me.sheltered);
  if (g.shoveNo > me.ack) {
    me.ack = g.shoveNo;
    me.px += g.sx;
    me.pz += g.sz;
  }
  const q = 1 - Math.exp(-dt * 13),
    qx = me.px * q,
    qz = me.pz * q;
  me.px -= qx;
  me.pz -= qz;
  me.x += (me.vx + d.x) * dt + qx;
  me.z += (me.vz + d.z) * dt + qz;
  const r = Math.hypot(me.x, me.z);
  if (r > L.WALK_RADIUS) {
    me.x *= L.WALK_RADIUS / r;
    me.z *= L.WALK_RADIUS / r;
  }
  if (ses.kind !== 'practice' && ses.kind !== 'device' && g.tx !== undefined && Math.hypot(g.tx - me.x, g.tz - me.z) > 2.2) {
    me.x += (g.tx - me.x) * 0.2;
    me.z += (g.tz - me.z) * 0.2;
  }
}
function holding() {
  if (inp.fan == null) return null;
  const total = performance.now() - inp.start,
    n = Math.floor(total / CYCLE);
  if (n !== inp.cycle) {
    inp.cycle = n;
    inp.flare = pickFlare(inp.flare);
    inp.cued = false;
  }
  return { total, c: total % CYCLE, flare: inp.flare };
}

/* ---------- what happened, as sound and light ---------- */
const NAMES = {
    coal: 'Ember home',
    drift: 'Ember saved',
    stone: 'Slab charged',
    smolder: 'Snuffed out',
    ice: 'Ice cleared',
    wetleaf: 'Wet leaf out',
    dryleaf: 'Kindling in',
    bottle: 'Bottle cleared',
    potato: 'Potato saved',
    sand: 'Sand cleared',
    vent: 'Draft restored',
    paper: 'Paper burned',
    grill: 'Perfect dinner',
    coffee: 'Coffee is ready',
    drop: 'Dodged',
    splash: 'Dodged',
    poker: 'Dodged',
  },
  MISSED = {
    coal: 'The grass caught',
    smolder: 'The grass caught',
    ice: 'Meltwater in the coals',
    sand: 'Sand choked the coals',
    vent: 'The draft died',
    drift: 'Lost to the tide',
    dryleaf: 'Leaves blew away',
    wetleaf: 'The leaf smothered coals',
    bottle: 'Plastic in the fire',
    potato: 'Potato burned',
    paper: 'Sparks flew',
    stone: 'The coal went cold',
    drop: 'Doused',
    splash: 'Doused',
    poker: 'Knocked flat',
  };
const popped = [];
function pop(s, x, z, bad, y = 0.7) {
  if (body.classList.contains('quiet')) return;
  const p = stage.screen(x, y, z);
  if (!p.front) return;
  const b = document.createElement('b'),
    now = performance.now();
  b.textContent = s;
  if (bad) b.className = 'bad';
  $('pops').append(b);
  const w = b.offsetWidth / 2 + 10,
    X = clamp(p.x, w, innerWidth - w);
  let Y = clamp(p.y, 110, innerHeight - 150);
  while (popped.length && now - popped[0].t > 900) popped.shift();
  for (let i = 0; i < 6; i++) {
    const q = popped.find((o) => Math.abs(o.x - X) < o.w + w - 12 && Math.abs(o.y - Y) < 25);
    if (!q) break;
    Y = q.y + 26;
  }
  popped.push({ x: X, y: Y, w, t: now });
  b.style.left = X + 'px';
  b.style.top = Y + 'px';
  b.style.transform = 'translate(-50%,-50%)';
  setTimeout(() => b.remove(), 1300);
  while ($('pops').childElementCount > 7) $('pops').firstChild.remove();
}
function hear(e, f) {
  const dx = e.x - me.x,
    dz = e.z - me.z,
    d = phase === 'play' ? Math.hypot(dx, dz) : 4,
    p = clamp((dx * Math.cos(stage.yaw) - dz * Math.sin(stage.yaw)) / 4, -0.8, 0.8),
    o = { d, p },
    mine = e.by === ses?.me || (Array.isArray(e.by) && e.by.includes(ses?.me));
  switch (e.k) {
    case 'split':
      sound.cue('split', { ...o, n: e.c, team: (e.by?.length || 0) > 1 });
      if (mine) buzz(e.c > 1 ? [16, 30, 16] : 18);
      if (mine || d < 3) pop(`+${e.v}${e.c > 1 ? `  chain ×${e.c}` : ''}`, e.x, e.z);
      break;
    case 'pulse':
      if (e.by !== ses?.me) {
        stage.pulse(e.x, e.z, e.v, false);
        sound.cue('pulse', { ...o, v: e.v });
      }
      break;
    case 'cone':
      sound.cue('cone', o);
      stage.cheer(e.x, e.z, true);
      pop('+24% heat', e.x, e.z);
      break;
    case 'done':
      sound.cue('done', o);
      stage.cheer(e.x, e.z, e.v > 120);
      pop(`${NAMES[e.kind] || 'Done'}  +${e.v}`, e.x, e.z);
      break;
    case 'slab':
      sound.cue('slab', o);
      stage.cheer(e.x, e.z, true);
      break;
    case 'miss':
      sound.cue('miss', o);
      stage.shake(0.25, e.x, e.z);
      pop(MISSED[e.kind] || 'Missed', e.x, e.z, true);
      break;
    case 'spoiled':
      pop(e.kind === 'grill' ? 'Dinner burned' : 'Boiled over', e.x, e.z, true);
      break;
    case 'impact':
      sound.cue(e.kind === 'poker' ? 'land' : 'splash', { ...o, v: 1.3 });
      stage.shake(0.5, e.x, e.z);
      if (e.kind === 'poker' && stage.clash) stage.clash(e.x, e.z);
      else for (let i = 0; i < 5; i++) stage.steam(e.x + Math.random() - 0.5, e.z + Math.random() - 0.5, 0.6);
      break;
    case 'spawn':
      if (!OPTIONAL.has(e.kind)) sound.cue('warn', o);
      break;
    case 'carry':
      sound.cue('carry', o);
      if (mine) pop('Heat carried', e.x, e.z);
      break;
    case 'flip':
      if (d < 2.4) pop('Now the far end', e.x, e.z);
      break;
    case 'reset':
      if (d < 2.4) pop('It went damp again', e.x, e.z, true);
      break;
    case 'thaw':
      if (d < 2.4) pop('Thawed', e.x, e.z);
      break;
    case 'smother':
      sound.cue('smother');
      break;
    case 'flood':
      pop('Meltwater flooded the bed', 0, 0, true);
      stage.flood?.();
      sound.cue('splash', { v: 1.4 });
      break;
    case 'scorch':
      pop('Dry grass scorched', e.x, e.z, true);
      stage.steam(e.x, e.z, 0.6);
      sound.cue('miss', o);
      break;
    case 'ignite':
      stage.cheer(e.x, e.z, true);
      break;
    case 'out':
      if (e.by === ses?.me) sound.cue('out');
      break;
    case 'rekindle':
      if (e.by === ses?.me) sound.cue('rekindle');
      break;
    default:
  }
}
function feed(f) {
  if (f.seq !== lastSeq) {
    if (lastSeq !== -1 || phase === 'play') stage.pile.reset();
    lastSeq = f.seq;
    lastFeed = f.feedNo;
    if (f.t < 1.5) lastFeed = 0;
  }
  for (const e of f.feed)
    if (e.n > lastFeed) {
      lastFeed = e.n;
      if (f.t - e.t < 2.5) hear(e, f);
    }
}

/* ---------- guidance ---------- */
const SAY = {
  seam: 'Burn here',
  smother: 'Split any log',
  carry: 'Carry your heat',
  rescue: 'Get behind it',
  groove: 'Get behind it',
  clear: 'Push it out',
  cone: 'Bring it in',
  cool: 'Cool on the moss',
  fan: 'Fan it clear',
  snuff: 'Release on white-gold',
  paper: 'Stay close to burn it',
  cook: 'Hold a gentle heat',
  dodge: 'Move away',
  home: 'Warm up here',
  shelter: 'Shelter here',
};
function sayHint(h, f, g) {
  if (h.log) {
    const l = h.log;
    if (h.kind === 'smother') return 'Split any log';
    if (h.kind === 'carry') return 'Carry your heat';
    if (l.frost > 0) return 'Thaw the bark';
    if (l.wood === 'wet') return l.stage ? `Far end, ${Math.max(0, l.till - f.t).toFixed(0)}s` : 'Heat this end first';
    if (l.wood === 'hollow') return l.burn < 0.24 ? 'Enter the hollow end' : 'Finish at the middle';
    if (l.wood === 'resin') return l.burn > 0.62 ? 'Ease off Fan' : 'Burn here, gently';
    return 'Burn here';
  }
  if (h.push) {
    const a = h.push.x - h.x,
      b = h.push.z - h.z,
      c = h.x - me.x,
      d = h.z - me.z,
      q = (a * c + b * d) / ((Math.hypot(a, b) || 1) * (Math.hypot(c, d) || 1));
    if (q > 0.8 && Math.hypot(c, d) < 1.3)
      return h.kind === 'clear' ? 'Push it out' : h.kind === 'groove' ? 'Roll it to the gold slab' : 'Push it home';
    if (h.kind === 'clear') return 'Get on the inside';
    if (h.kind === 'cone') return 'Bring the pinecone in';
    return h.task?.kind === 'dryleaf' ? 'Get behind the leaf' : 'Get behind the coal';
  }
  if (h.kind === 'cook') return h.h > 0.72 ? 'Too hot, step back' : 'Hold a gentle heat';
  return SAY[h.kind] || '';
}
let trailT = 0;
function marker(h, f, g, dt) {
  const el = $('marker');
  shown.mark = null;
  if (!h || h.kind === 'wait' || body.classList.contains('quiet')) {
    el.classList.remove('on');
    return;
  }
  const at =
      h.stand && Math.hypot(h.stand.x - me.x, h.stand.z - me.z) > 0.5 && !/home|out|slab/.test(shown.hint || '') ? h.stand : h,
    lift = h.log ? 0.95 : 0.85,
    p = stage.screen(at.x, stage.heightAt(at.x, at.z) + lift, at.z);
  const s = sayHint(h, f, g);
  shown.hint = s;
  text(el.lastElementChild, s);
  const W = innerWidth,
    H = innerHeight,
    mx = 74,
    my = H < 480 ? 104 : 128,
    C = $('card'),
    top = Math.max(shown.top || 118, C.classList.contains('on') && C.offsetTop < H * 0.4 ? C.offsetTop + C.offsetHeight + 52 : 0),
    off = !p.front || p.x < mx || p.x > W - mx || p.y < top || p.y > H - my;
  let x = p.x,
    y = p.y,
    rot = 0;
  if (off) {
    let dx = p.x - W / 2,
      dy = p.y - H / 2;
    if (!p.front) {
      dx = -dx;
      dy = Math.abs(dy) + 1;
    }
    const k = Math.min((W / 2 - mx) / Math.max(1, Math.abs(dx)), (dy < 0 ? H / 2 - top : H / 2 - my) / Math.max(1, Math.abs(dy)));
    x = W / 2 + dx * k;
    y = H / 2 + dy * k;
    rot = Math.atan2(dy, dx) - Math.PI / 2;
  }
  shown.mark = [x, y, el.lastElementChild.offsetWidth];
  el.classList.toggle('edge', off);
  el.classList.toggle('urgent', (h.urgent || 0) >= 3);
  el.classList.toggle('cool', h.kind === 'cool' || h.kind === 'shelter');
  el.classList.toggle('cook', h.kind === 'cook');
  if (h.kind === 'cook') {
    const q = el.querySelector('.gauge').style;
    q.setProperty('--at', h.h.toFixed(3));
    q.setProperty('--done', (h.p || 0).toFixed(3));
  }
  el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
  el.firstElementChild.style.transform = off ? `rotate(${rot}rad)` : '';
  const near =
    h.log &&
    Math.hypot(h.x - me.x, h.z - me.z) < 0.45 &&
    !(h.log.stage || h.log.frost > 0 || (h.log.wood === 'resin' && h.log.burn > 0.62));
  el.classList.toggle('on', !near);
  if (near) shown.mark = null;
  if (h.push && (trailT += dt) > 0.085) {
    trailT = 0;
    const dx = h.push.x - h.x,
      dz = h.push.z - h.z,
      l = Math.hypot(dx, dz) || 1,
      q = (performance.now() / 1100) % 1,
      r = 0.3 + q * Math.min(1.5, l);
    stage.mote(h.x + (dx / l) * r, h.z + (dz / l) * r, dx / l, dz / l);
  }
}

/* ---------- heads-up display ---------- */
function prompt_(f, g) {
  const w = L.weatherAt(f.t, f.offset),
    P = $('prompt'),
    W = { rain: 'Rain', gale: 'Gale', squall: 'Squall', still: 'Still air' },
    T = { rain: 'shelter beside wood', gale: 'get behind wood', squall: 'shelter beside wood', still: 'Fan carries the fire' };
  let s = '',
    c = '';
  if (f.smother != null) {
    s = `Six logs are smothering the coals. Split one in ${Math.max(0, Math.ceil(f.smother - f.t))}s`;
    c = 'bad';
  } else if (g.out == null && g.warmth < 0.26) {
    s =
      g.why === 'rain'
        ? 'You are going out. Shelter beside wood'
        : Math.hypot(me.x, me.z) > f.radius
          ? 'You are going out. Get back to the coals'
          : 'Hold on. The coals are warming you';
    c = 'bad';
  } else if (ses.link === 'lost') {
    s = 'Connection lost. Trying to rejoin the camp';
    c = 'bad';
  } else if (ses.link === 'moving') s = 'Passing the fire to another player';
  else if (f.heat < 0.14) {
    s = 'The fire is almost cold. Bring a pinecone';
    c = 'bad';
  } else if (f.scene === 1 && f.melt > 0.64) {
    s = 'The snowbanks are melting. Ease off Fan';
    c = 'bad';
  } else if (g.scorch > 0.7 || (hint?.kind === 'cool' && Math.hypot(me.x, me.z) > f.radius))
    s = 'Too hot for dry grass. Cool down on the moss';
  else if (w.next) {
    s = `${W[w.next]} in ${Math.ceil(w.nextIn)}s, ${T[w.next]}`;
    c = 'cold';
  } else if (w.kind !== 'fair') {
    s = `${W[w.kind]}, ${T[w.kind]}`;
    c = 'cold';
  } else if (f.ash > 0.5) s = 'Ash is dulling every split. A pinecone clears it';
  text(P, s);
  if (P.className !== c) P.className = c;
  shown.top = (s ? P.offsetTop + P.offsetHeight : $('hud').offsetTop + $('hud').offsetHeight) + 50;
}
function hud(f, g, now) {
  if (now < hudAt) return;
  hudAt = now + 100;
  text($('sname'), L.SCENES[f.scene].name);
  text($('sfire'), f.practice ? '' : '#' + String(f.seq).padStart(2, '0'));
  text($('age'), L.clock(f.t));
  $('ptag').hidden = !f.practice;
  $('heat').style.transform = `scaleX(${f.heat.toFixed(3)})`;
  $('ash').style.transform = `scaleX(${(f.ash * f.heat * 0.75).toFixed(3)})`;
  text($('heatn'), Math.round(f.heat * 100) + '%');
  text($('logs'), `${f.logs.length}/6 logs`);
  $('logs').classList.toggle('hot', f.logs.length >= 5);
  text($('pts'), `${f.score.toLocaleString('en')} pts`);
  const n = Object.keys(ses.guests).length;
  text($('crew'), n > 1 ? `${n} here` : 'Solo');
  const lv = $('leave'),
    left = !f.practice && n <= 1 ? L.reserveText(S.reserveSeconds(f)) : '';
  if (lv.dataset.t !== left) {
    lv.dataset.t = left;
    lv.textContent = 'Leave';
    if (left) {
      const k = document.createElement('small');
      k.textContent = left;
      lv.append(k);
    }
    lv.setAttribute('aria-label', left ? `Leave. The fire would last about ${left}` : 'Leave');
  }
  prompt_(f, g);
  if (!f.practice && n <= 1 && now > foreT) {
    foreT = now + 45000;
    const r = S.reserveSeconds(f);
    if (f.t > 20) {
      text(
        $('forecast'),
        f.smother != null
          ? `If you leave now, the fire dies in ${Math.ceil(r)}s.`
          : `If you leave now, the fire will last about ${L.reserveText(r)}.`,
      );
      $('forecast').classList.add('on');
      setTimeout(() => $('forecast').classList.remove('on'), 5200);
    }
  }
}
const tags = new Map();
function names(f, list) {
  const C = $('card'),
    high = C.classList.contains('on') && C.offsetTop < innerHeight * 0.4 ? C.offsetTop + C.offsetHeight + 34 : 0,
    seen = new Set(),
    floor = Math.max(high, (shown.top || 112) - 16),
    box = $('tags'),
    lab = list.length ? S.labels((ses || shared)?.guests || {}) : {},
    at = [];
  for (const p of list) {
    const v = stage.looks.get(p.id);
    if (!v || v.x === undefined) continue;
    const q = stage.screen(p.x, v.y + Math.max(0.35, v.h * 0.8) + 0.1, p.z);
    if (!q.front) continue;
    let t = tags.get(p.id);
    if (!t) {
      t = { el: document.createElement('span'), x: q.x, y: q.y };
      box.append(t.el);
      tags.set(p.id, t);
    }
    text(t.el, lab[p.id] || p.name || '');
    t.el.className = (p.me ? 'me' : '') + (p.out != null ? ' out' : '');
    seen.add(p.id);
    at.push({ t, x: q.x, y: Math.max(q.y, floor), w: t.el.offsetWidth || 70 });
  }
  at.sort((a, b) => b.y - a.y);
  for (let i = 0; i < at.length; i++)
    for (let j = 0; j < i; j++) {
      const a = at[i],
        b = at[j];
      if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 4 && Math.abs(a.y - b.y) < 24) a.y = b.y - 25;
    }
  const M = shown.mark;
  if (M)
    for (const a of at) {
      const w = (a.w + M[2]) / 2 + 6,
        top = M[1] - 46;
      if (Math.abs(a.x - M[0]) < w && a.y > top && a.y - 24 < M[1] - 18) {
        if (top - 2 >= floor) a.y = top - 2;
        else a.x = M[0] + (a.x >= M[0] ? w : -w);
      }
    } // never print a name across the objective
  for (const a of at) {
    a.t.y += (a.y - a.t.y) * 0.4;
    a.t.x += (a.x - a.t.x) * 0.6;
    a.t.el.style.transform = `translate(${a.t.x.toFixed(1)}px,${a.t.y.toFixed(1)}px) translate(-50%,-100%)`;
  }
  for (const [k, t] of tags)
    if (!seen.has(k)) {
      t.el.remove();
      tags.delete(k);
    }
}
/** Seconds on the sky clock: the age of the fire, or the hour picked for practice. The welcome picture keeps its own. */
const skyAge = (f) => f.age ?? f.t + (ses?.hour || 0);
let part = '',
  skyMark = '';
function heavens(sky, f) {
  const was = part;
  part = sky.part;
  if (was === part || !was || f.status !== 'burning') return;
  if (part === 'dawn') {
    card('First light', 'The night is ending. Four minutes to sunrise.', 4200);
    sound.cue('dawn');
  } else if (part === 'morning') {
    film(true);
    setTimeout(() => film(false), 3800);
    card('Sunrise', sky.sunrises > 1 ? `This fire has seen ${sky.sunrises} mornings.` : 'This fire lasted the night.', 5200);
    sound.cue('sunrise');
  } else if (part === 'sunset') card('Sunset', 'Another night to get through.', 4200);
}
function skyDial(sky) {
  const a = Math.PI * (1 - sky.q),
    mark = `${(20 + 14 * Math.cos(a)).toFixed(1)}px,${(18.5 - 14 * Math.sin(a)).toFixed(1)}px`,
    E = $('sky'),
    say = sky.up
      ? `Sunset in ${L.clock(L.SUNSET - L.SUNRISE - sky.q * (L.SUNSET - L.SUNRISE))}`
      : `Sunrise in ${L.clock(sky.next)}`;
  if (mark !== skyMark) {
    skyMark = mark;
    E.lastElementChild.style.transform = `translate(${mark})`;
    E.classList.toggle('up', sky.up);
  }
  if (E.getAttribute('aria-label') !== say) E.setAttribute('aria-label', say);
}
function card(a, b, ms = 3600) {
  const c = $('card');
  text(c.firstElementChild, a);
  text(c.lastElementChild, b);
  c.classList.add('on');
  clearTimeout(cardT);
  cardT = setTimeout(() => c.classList.remove('on'), ms);
}
function film(on) {
  app.classList.toggle('film', on);
}
function quiet(on) {
  body.classList.toggle('quiet', on);
  $('eye').setAttribute('aria-pressed', on);
  $('eye').setAttribute('aria-label', on ? 'Show controls' : 'Hide controls');
}
function dial() {
  const h = holding();
  if (!h || body.classList.contains('quiet')) return h;
  const a = arc.style;
  a.strokeDasharray = `${FLARE} ${CYCLE}`;
  a.strokeDashoffset = -h.flare;
  dot.style.transform = `rotate(${(h.c / CYCLE) * 360}deg)`;
  const hit = h.c >= h.flare && h.c < h.flare + FLARE;
  fanEl.classList.toggle('hit', hit);
  if (hit && !inp.cued) {
    inp.cued = true;
    sound.cue('flare');
  }
  return h;
}

/* ---------- welcome ---------- */
const pad2 = (n) => '#' + String(n).padStart(2, '0');
function welcome() {
  if (phase !== 'title') return;
  const go = $('go'),
    live = $('live'),
    t = live.lastElementChild,
    left = $('left');
  if (!shared) {
    live.className = 'live';
    text(t, 'Finding the shared fire…');
    text(left, '');
    go.disabled = true;
    text(go, 'One moment…');
    return;
  }
  const i = shared.info;
  live.className = 'live' + (i.status === 'burning' ? ' on' : '');
  if (i.status === 'burning') {
    text(t, `Fire ${pad2(i.seq)} · ${L.clock(i.t)} · ${L.SCENES[i.scene].name}`);
    text(
      left,
      i.online
        ? `${i.online === 1 ? 'One flame is' : `${i.online} flames are`} tending it now`
        : i.smother != null
          ? `Smothering. ${Math.max(0, Math.ceil(i.reserve))}s left to save it`
          : `Nobody is tending it. ${L.clock(i.reserve)} of heat left`,
    );
    text(go, askJoin ? 'Joining…' : 'Join the fire');
  } else if (i.status === 'ended') {
    text(t, `Next fire ${pad2(i.next)} · Somewhere new`);
    text(left, `Fire ${pad2(i.seq)} lasted ${L.clock(i.duration)}`);
    text(go, askJoin ? 'Lighting…' : 'Start a new fire');
  } else if (i.status === 'unknown') {
    text(t, 'The shared fire is not answering yet');
    text(left, 'Practice works in the meantime');
    text(go, askJoin ? 'Joining…' : 'Try to join');
  } else {
    text(t, 'Fire #01 is waiting to be lit');
    text(left, '');
    text(go, askJoin ? 'Lighting…' : 'Start a new fire');
  }
  go.disabled = askJoin;
  const fact = (el, k, v) => {
    el.textContent = '';
    if (v == null) return;
    el.append(k + ' ');
    const b = document.createElement('b');
    b.textContent = L.clock(v);
    el.append(b);
  };
  if (i.previous == null) text($('prev'), 'No previous fire yet');
  else fact($('prev'), 'Previous fire', i.previous);
  fact($('best'), 'Best', i.best);
}
async function begin(s, name) {
  askJoin = true;
  welcome();
  $('note').textContent = '';
  s.name = name;
  const r = await s.join(name);
  askJoin = false;
  if (!r.ok) {
    $('note').textContent = r.why || 'That did not work. Try again.';
    welcome();
    return;
  }
  ses = s;
  Object.assign(me, { x: 0, z: 0.3, vx: 0, vz: 0, hx: 0, hz: -1, ack: 0, dead: false, px: 0, pz: 0 });
  const g = s.guests[s.me];
  if (g) {
    me.x = g.x;
    me.z = g.z;
    me.ack = g.shoveNo || 0;
    me.rel = Math.max(me.rel, g.rel || 0);
  }
  const f = s.fire;
  lastSeq = f.seq;
  lastFeed = f.feedNo;
  titleWorld = null;
  stage.pile.reset();
  stage.yaw = 0;
  foreT = performance.now() + 25000;
  lastScene = -1;
  part = '';
  endAt = 0;
  phase = 'play';
  film(true);
  body.dataset.phase = 'join';
  sound.mode = 'play';
  if (store.get('sound') !== 'off') setSound(true);
  sound.cue('rekindle');
  setTimeout(
    () => {
      if (phase === 'play') {
        body.dataset.phase = 'play';
        film(false);
      }
    },
    reduced.matches ? 100 : 1700,
  );
  cv.focus({ preventScroll: true });
}
function toTitle(note = '') {
  calm();
  phase = 'title';
  body.dataset.phase = 'title';
  film(false);
  quiet(false);
  ses = null;
  practice = null;
  hint = null;
  $('marker').classList.remove('on');
  $('rekindle').classList.remove('on');
  $('forecast').classList.remove('on');
  $('card').classList.remove('on');
  for (const t of tags.values()) t.el.remove();
  tags.clear();
  titleWorld = null;
  lastScene = -1;
  lastSeq = -1;
  sound.mode = 'title';
  $('note').textContent = note;
  welcome();
}
$('join').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!shared || askJoin) return;
  $('nick').blur();
  const n = S.cleanName($('nick').value);
  store.set('nick', n);
  explain(() => {
    sound.enable(store.get('sound') !== 'off');
    begin(shared, n);
  });
});
$('leave').addEventListener('click', () => {
  const f = ses?.fire,
    n = Object.keys(ses?.guests || {}).length,
    p = ses === practice;
  const r = f ? S.reserveSeconds(f) : 0;
  ses?.leave();
  toTitle(
    p || !f || f.status !== 'burning'
      ? ''
      : n > 1
        ? 'You left the fire in good hands.'
        : `You left ${L.reserveText(r)} on the fire.`,
  );
});
$('again').addEventListener('click', () => {
  inp.again = true;
});

/* ---------- panels ---------- */
for (const d of document.querySelectorAll('dialog')) {
  d.querySelector('.x')?.addEventListener('click', () => d.close());
  if (d.id !== 'results')
    d.addEventListener('click', (e) => {
      if (e.target === d) d.close();
    });
  d.addEventListener('close', () => {
    calm();
  });
}
$('results').addEventListener('cancel', (e) => e.preventDefault());
/** Before someone's first game, show how to play and start from its button. Closing it starts nothing. */
let introRead = store.get('intro') === 'read',
  afterIntro = null;
function explain(start) {
  if (introRead) return start();
  intro(start);
}
function intro(start = null) {
  afterIntro = start;
  text($('introgo'), start ? "Got it, let's play" : 'Got it');
  $('intro').showModal();
}
$('how').addEventListener('click', () => intro());
$('introgo').addEventListener('click', () => {
  const start = afterIntro;
  introRead = true;
  store.set('intro', 'read');
  $('intro').close();
  start?.();
});
function scenes() {
  const box = $('picks');
  if (!box.childElementCount)
    L.SCENES.forEach((s, i) => {
      const b = document.createElement('button'),
        t = document.createElement('span');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      t.textContent = s.name;
      b.append(t);
      b.addEventListener('click', () => choose(i));
      b.addEventListener('dblclick', () => $('playscene').click());
      box.append(b);
    });
  if (!$('hours').firstElementChild.onclick)
    [...$('hours').children].forEach((b, k) => {
      b.onclick = () => {
        hour = k;
        choose(pick);
      };
    });
  if (!$('rule')) {
    const r = document.createElement('p');
    r.id = 'rule';
    box.after(r);
  }
  choose(pick);
  $('scenes').showModal();
}
/** Practice can begin at night, seconds before sunrise, or on a clear morning. */
const HOURS = [0, L.SUNRISE - 14, L.SUNRISE + 60];
let hour = 0;
function choose(i) {
  pick = i;
  const day = hour ? 'rise' : 'still';
  [...$('picks').children].forEach((b, k) => {
    b.setAttribute('aria-checked', k === i);
    const u = `url("assets/${day}_${L.SCENES[k].id}.jpg")`;
    if (b.style.backgroundImage !== u) b.style.backgroundImage = u;
  });
  [...$('hours').children].forEach((b, k) => b.setAttribute('aria-checked', k === hour));
  text($('rule'), L.SCENES[i].rule);
  text($('playscene'), `Play ${L.SCENES[i].name}`);
}
$('practice').addEventListener('click', scenes);
$('playscene').addEventListener('click', () => {
  $('scenes').close();
  explain(() => {
    sound.enable(store.get('sound') !== 'off');
    drill(pick);
  });
});
function drill(i) {
  practice = new LocalSession({ practice: true, offset: i, hour: HOURS[hour] });
  begin(practice, S.cleanName($('nick').value) || 'You');
}
$('ask').addEventListener('click', () => {
  help();
  $('help').showModal();
});
function help() {
  const f = phase === 'play' && !ses?.fire?.practice ? ses.fire : null,
    r = f ? S.reserveSeconds(f) : null,
    n = Object.keys(ses?.guests || {}).length,
    q = store.get('q') || 'auto',
    H = $('helpbody');
  H.innerHTML = `<div class="two"><div><h3>Burn</h3><p>Stand on the glowing seam and hold Fan. Wet oak needs one end, then the other. A hollow log opens from its end. Resin drips and spits, so ease off Fan before it breaks. Six logs at once smother the fire in ten seconds.</p></div><div><h3>Push</h3><p>Walk behind something to roll it, or hold Fan and let go when your flame springs up white-gold. That pushes everything near you outward.</p></div><div><h3>Bring pinecones home</h3><p>A pinecone gives the fire 24% heat, warms everyone and clears the ash that dulls every split.</p></div><div><h3>Mind yourself</h3><p>The coals warm you. Rain, wind and open ground cool you. Wood shelters you. Hot flames scorch dry grass, so cool down on the moss first.</p></div></div>
  <div class="two"><div><h3>If you leave</h3><p id="fcast"></p></div><div><h3>Night and day</h3><p>Every fire is lit at night. Keep it burning for eight minutes and the sun comes up. The little arc beside the clock shows how far it is.</p></div></div><div class="two"><div><h3>Controls</h3><dl><dt>Move</dt><dd>Left thumb, WASD or arrows</dd><dt>Fan</dt><dd>Right thumb or hold Space</dd><dt>Nudge</dt><dd>Quick tap of Fan</dd><dt>Look</dt><dd>Drag the scene</dd><dt>Zoom</dt><dd>Pinch, wheel, + and −</dd><dt>Hide</dt><dd>Eye or H, then double-tap</dd></dl></div><div><h3>Picture</h3><p><label for="qsel">Detail</label> <select id="qsel"><option value="auto">Automatic</option><option value="high">Full</option><option value="mid">Balanced</option><option value="low">Light</option><option value="cpu">Without 3D chip</option></select></p><p class="lum"><label for="lsel">Brightness</label> <input id="lsel" type="range" min="0.7" max="2" step="0.05"></p></div></div>`;
  $('fcast').textContent = f
    ? f.smother != null
      ? `Six logs are down. If you leave now the fire dies in ${Math.ceil(r)} seconds.`
      : n > 1
        ? `The team holds ${Math.round(f.heat * 100)}% heat. If everyone left now it would last about ${L.reserveText(r)}.`
        : `If you leave now, the fire will last about ${L.reserveText(r)}. Someone else can pick it up before then.`
    : 'A full fire burns for six hours with nobody there. The timer keeps running, and the next visitor picks up exactly what you left.';
  const b = $('lsel');
  b.value = glow();
  b.addEventListener('input', () => {
    store.set('light', b.value);
    bright();
  });
  const s = $('qsel');
  s.value = q;
  s.addEventListener('change', () => {
    store.set('q', s.value);
    if (phase === 'play') ses?.leave();
    location.reload();
  });
}
function results(f) {
  const o = f.outcome,
    B = $('rbody'),
    st = f.stats,
    li = [
      ['Flames joined', st.joined],
      ['Logs burned', st.logs],
      ['Pinecones', st.cones],
      ['Embers rescued', st.embers],
      ['Fires prevented', st.prevented],
      ['Bottles cleared', st.bottles],
      ['Perfect dinners', st.dinners],
      ['Team score', f.score.toLocaleString('en')],
      ['Best time', f.practice ? '—' : L.clock(Math.max(o.duration, f.best ?? 0))],
    ];
  B.textContent = '';
  const E = (t, c, s) => {
    const e = document.createElement(t);
    if (c) e.className = c;
    if (s !== undefined) e.textContent = s;
    B.append(e);
    return e;
  };
  const h = E('h2', '', 'We kept it alive for');
  h.id = 'rh';
  E('p', 'big', L.clock(o.duration));
  E(
    'p',
    'why',
    `${f.practice ? 'Practice' : `Fire ${pad2(f.seq)}`} ended in ${L.SCENES[o.scene].name}. ${o.cause === 'smothered' ? 'Smothered: six logs covered the coals.' : 'Cold ashes: the last heat is gone.'}${f.record && !f.practice ? ' A new best.' : ''}`,
  );
  if (!ses?.hour) {
    const k = L.skyAt(o.duration);
    E(
      'p',
      'sun',
      k.sunrises > 1
        ? `It saw ${k.sunrises} sunrises.`
        : k.sunrises
          ? 'It lived to see the sun come up.'
          : `Sunrise was ${L.clock(k.next)} away.`,
    );
  }
  const u = E('ul');
  for (const [k, v] of li) {
    const l = document.createElement('li'),
      b = document.createElement('b');
    b.textContent = v;
    l.append(b, k);
    u.append(l);
  }
  E('p', 'end', 'Every flame mattered.');
  const a = E('div', 'acts'),
    g = document.createElement('button'),
    m = document.createElement('button');
  g.className = 'go';
  g.type = m.type = 'button';
  g.textContent = f.practice ? 'Practice again' : 'Start a new fire';
  m.className = 'plain';
  m.textContent = 'Main menu';
  a.append(g, m);
  g.addEventListener('click', async () => {
    $('results').close();
    if (f.practice) {
      const i = practice?.offset ?? pick;
      drill(i);
    } else {
      const s = shared;
      ses = null;
      phase = 'title';
      begin(s, S.cleanName($('nick').value));
    }
  });
  m.addEventListener('click', () => {
    $('results').close();
    if (ses?.joined) ses.leave();
    toTitle();
  });
  $('results').showModal();
  g.focus({ preventScroll: true });
}
function setSound(on) {
  sound.enable(on);
  $('snd').setAttribute('aria-pressed', on);
  $('snd').setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on');
}
$('snd').addEventListener('click', () => {
  const on = !sound.on;
  store.set('sound', on ? 'on' : 'off');
  setSound(on);
});
$('eye').addEventListener('click', () => quiet(!body.classList.contains('quiet')));
let shareCtl = null;
async function invite(btn) {
  if (shared?.ui) {
    if (shareCtl) {
      shareCtl.set({ open: true }).catch(() => {});
      return;
    }
  }
  const u = location.href.split(/[?#]/)[0];
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches && !window.claude?.use) {
      await navigator.share({ title: 'Ember', text: 'Help me keep this campfire alive.', url: u });
      return;
    }
  } catch {
    return;
  }
  try {
    await navigator.clipboard.writeText(u);
    const o = btn.textContent;
    btn.textContent = 'Link copied';
    setTimeout(() => {
      btn.textContent = o;
    }, 1600);
  } catch {
    if (phase === 'title') $('note').textContent = u;
  }
}
$('invite').addEventListener('click', (e) => invite(e.currentTarget));
$('crew').addEventListener('click', (e) => {
  if (ses !== practice) invite(e.currentTarget);
});

/* ---------- the loop ---------- */
function loop(ts) {
  requestAnimationFrame(loop);
  if (document.hidden || !stage?.world?.set) {
    last = ts;
    return;
  }
  const dt = last ? clamp((ts - last) / 1000, 0.001, 0.1) : 0.016;
  last = ts;
  frame(dt, ts);
}
export function frame(dt, now) {
  let s = ses,
    f,
    list = [],
    mode = 'title',
    g = null,
    sky;
  stage.reduced = reduced.matches;
  if (phase === 'play' && s) {
    const h = dial();
    g = s.guests[s.me];
    f = s.fire;
    if (g && f.status === 'burning') {
      move(dt, f, g);
      const near = nearLoose(f),
        rel = inp.rel;
      inp.rel = null;
      s.advance(
        dt,
        {
          x: me.x,
          z: me.z,
          hx: me.hx,
          hz: me.hz,
          speed: Math.hypot(me.vx, me.vz),
          fan: !!h && !me.dead,
          held: h ? h.c : 0,
          flare: inp.flare,
          ack: me.ack,
          rel,
          near,
          rekindle: inp.again && g.out != null,
        },
        pulses,
      );
    } else s.advance(dt, null, pulses);
    pulses = [];
    f = s.fire;
    g = s.guests[s.me];
    feed(f);
    sky = L.skyAt(skyAge(f));
    heavens(sky, f);
    if (f.scene !== lastScene) {
      const first = lastScene === -1;
      lastScene = f.scene;
      sound.scene = L.SCENES[f.scene].id;
      stage.setScene(L.SCENES[f.scene].id, first && !stage.sceneId, sky);
      if (!first) {
        film(true);
        setTimeout(() => film(false), 3000);
        sound.cue('scene');
      }
      card(L.SCENES[f.scene].name, L.SCENES[f.scene].rule, first ? 4600 : 4200);
    }
    mode = 'play';
    for (const q of Object.values(s.guests)) {
      const mine = q.id === s.me;
      list.push(
        mine
          ? {
              id: q.id,
              me: true,
              name: q.name,
              x: me.x,
              z: me.z,
              vx: me.vx,
              vz: me.vz,
              warmth: q.warmth,
              scorch: q.scorch,
              out: q.out,
              fan: !!h && !me.dead,
              held: h?.c || 0,
              flare: inp.flare,
              rush: clamp((q.rush - f.t) / 0.5, 0, 1),
              sheltered: me.sheltered,
            }
          : {
              id: q.id,
              name: q.name,
              x: q.x,
              z: q.z,
              vx: q.vx ?? q.hx * q.speed,
              vz: q.vz ?? q.hz * q.speed,
              warmth: q.warmth,
              scorch: q.scorch,
              out: q.out,
              fan: q.fan,
              held: q.held % CYCLE,
              flare: q.flare,
              rush: clamp((q.rush - f.t) / 0.5, 0, 1),
              sheltered: S.sheltered(f, q.x, q.z),
            },
      );
    }
    if (g && f.status === 'burning') {
      hint = guide(f, { ...g, x: me.x, z: me.z }, s.guests);
      hud(f, g, now);
      skyDial(sky);
      marker(g.out == null ? hint : null, f, g, dt);
      const dead = g.out != null,
        R = $('rekindle');
      R.classList.toggle('on', dead);
      if (dead) {
        const w = S.REKINDLE_AFTER - (f.t - g.out);
        $('again').disabled = w > 0 || !!inp.again;
        text($('again'), w > 0 ? `Rekindle in ${Math.ceil(w)}` : 'Rekindle');
      }
    }
    if (f.status !== 'burning') {
      mode = 'end';
      if (!endAt) {
        endAt = now + 3400;
        calm();
        film(true);
        $('marker').classList.remove('on');
        $('rekindle').classList.remove('on');
        $('card').classList.remove('on');
        body.dataset.phase = 'end';
        sound.cue('end');
        sound.mode = 'title';
      } else if (endAt > 0 && now > endAt) {
        endAt = -1;
        results(f);
      }
      if (endAt === -1 && s !== practice && !$('results').open && phase === 'play') endAt = -2;
    }
  } else {
    if (shared && !shared.joined) shared.advance?.(dt, null, []);
    const v = scenery(dt);
    f = v.fire;
    list = v.list;
    sky = L.skyAt(skyAge(f));
    if (f.scene !== lastScene) {
      lastScene = f.scene;
      sound.scene = L.SCENES[f.scene].id;
      stage.setScene(L.SCENES[f.scene].id, !stage.sceneId, sky);
    }
    if (f.seq !== lastSeq) {
      lastSeq = f.seq;
      stage.pile.reset();
    }
    if (now > hudAt) {
      hudAt = now + 250;
      welcome();
    }
  }
  const things = [];
  if (f.status === 'burning') {
    for (const c of f.cones) if (c.back == null) things.push({ key: 'c' + c.i, id: c.i, kind: 'cone', x: c.x, z: c.z });
    for (const k of f.tasks) things.push({ key: 't' + k.id, id: k.id, kind: k.kind, x: k.x, z: k.z, task: k });
  }
  const mine = list.find((p) => p.me) || null;
  stage.frame(dt, {
    fire: f,
    t: f.t,
    me: mode === 'play' ? mine : null,
    flames: list,
    things,
    hint,
    mode,
    crowd: list.length,
    titleOn: phase === 'title',
    sky,
    soon: L.skyAt(skyAge(f) + 25),
  });
  names(f, mode === 'play' ? list : []);
  const w = L.weatherAt(f.t, f.offset);
  sound.tick(dt, {
    heat: f.heat,
    fan: mine?.fan ? 0.5 + 0.5 * Math.abs(Math.sin(now * 0.01)) : 0,
    gust: L.gustAt(f.t, f.offset),
    rain: L.isWet(w.kind) ? Math.min(1, w.into / 1.2, w.left) : 0,
    day: sky.light,
    danger: mode === 'play' && (f.smother != null || (g && g.out == null && g.warmth < 0.2)) ? 1 : 0,
  });
}
function nearLoose(f) {
  for (const c of f.cones) if (c.back == null && Math.hypot(c.x - me.x, c.z - me.z) < 1.3) return true;
  for (const k of f.tasks) if (Math.hypot(k.x - me.x, k.z - me.z) < 1.4) return true;
  return false;
}
/** What burns behind the welcome text: the real fire when there is one. */
function scenery(dt) {
  let f = shared?.fire,
    live = f && f.status === 'burning',
    list = [];
  if (live) {
    for (const q of Object.values(shared.guests || {}))
      if (shared.kind !== 'device')
        list.push({
          id: q.id,
          name: q.name,
          x: q.x,
          z: q.z,
          vx: q.vx || 0,
          vz: q.vz || 0,
          warmth: q.warmth,
          out: q.out,
          fan: q.fan,
          held: q.held,
          flare: q.flare,
          rush: 0,
        });
    if (f.heat < 0.3) f = { ...f, heat: 0.3 };
    return { fire: f, list };
  }
  if (!titleWorld) {
    titleWorld = S.newFire({ seq: 0, now: 0, seed: 3 });
    titleWorld.heat = 0.85;
    titleWorld.logs[0].wood = 'resin';
    for (const l of titleWorld.logs) l.burn = l.wood === 'wet' ? 0.2 : 0.46;
    const i = shared?.info;
    titleWorld.age = 0;
    if (i?.status === 'burning') {
      titleWorld.age = i.t;
      titleWorld.scene = i.scene;
      titleWorld.offset = i.scene;
      titleWorld.heat = clamp(i.heat ?? 0.6, 0.35, 1);
      titleWorld.t = i.t % 180;
    }
  }
  titleWorld.t += dt;
  if (titleWorld.age) titleWorld.age += dt;
  if (titleWorld.t % 60 > 11) titleWorld.t -= 9;
  return { fire: titleWorld, list };
}
/** A canvas that has met WebGL can never turn 2D, so the CPU picture gets a fresh one underneath. */
function under() {
  const c = document.createElement('canvas');
  c.className = 'soft';
  cv.before(c);
  cv.style.opacity = 0;
  return c;
}
/** The graphics chip gave up or crawls: carry on, mid-game if need be, with the CPU picture. */
let swapping = false;
async function lighter(why) {
  if (swapping || stage?.land) return;
  swapping = true;
  console.info('Ember: switching to the CPU picture.', why);
  try {
    const m = await import('./soft.js'),
      old = stage,
      c = document.createElement('canvas'),
      s = new m.SoftStage(c);
    await s.load();
    await s.setScene(L.SCENES[lastScene].id, true, L.skyAt(skyAge(ses?.fire || titleWorld || { t: 0 })));
    s.yaw = old.yaw;
    s.dist = old.dist;
    s.onLand = old.onLand;
    s.onSap = old.onSap;
    c.className = 'soft';
    cv.before(c);
    cv.style.opacity = 0;
    app.classList.add('flat');
    stage = s;
    bright();
    try {
      old.dispose();
    } catch {
      /* the context may be gone */
    }
  } finally {
    swapping = false;
  }
}
cv.addEventListener('webglcontextlost', () =>
  setTimeout(() => {
    if (stage?.r?.getContext().isContextLost()) lighter('the graphics context was lost');
  }, 2500),
);
async function boot() {
  const bar = $('load');
  let Stage;
  $('nick').value = store.get('nick') || '';
  $('snd').setAttribute('aria-pressed', store.get('sound') !== 'off');
  const want = new URLSearchParams(location.search).get('q') || store.get('q');
  const ready = openSession()
    .then((s) => {
      shared = s;
      s.onInfo = () => welcome();
      if (s.ui)
        s.ui
          .share({ at: $('invite'), change() {} })
          .then((c) => {
            shareCtl = c;
          })
          .catch(() => {});
      titleWorld = null;
      welcome();
    })
    .catch(() => {
      shared = new LocalSession({ key: 'ember.fire.v1' });
      welcome();
    });
  const slow = (q) => {
      bar.style.transform = `scaleX(${(q * 0.9).toFixed(3)})`;
    },
    dress = async () => {
      stage.titleRect = () => {
        const r = $('logo').getBoundingClientRect();
        return [
          r.left / innerWidth,
          1 - r.bottom / innerHeight,
          r.width / innerWidth,
          r.height / innerHeight,
          r.width,
          r.height,
          getComputedStyle($('logo')).fontSize,
        ];
      };
      const v = scenery(0);
      lastScene = v.fire.scene;
      lastSeq = v.fire.seq;
      await stage.setScene(L.SCENES[lastScene].id, true, L.skyAt(skyAge(v.fire)));
    };
  try {
    if (want === 'cpu') throw new Error('asked for the CPU picture');
    const t = document.createElement('canvas').getContext('webgl2');
    if (!t) throw new Error('no WebGL 2');
    const m = await import('./gfx/stage.js'),
      fake = m.faked(t);
    t.getExtension('WEBGL_lose_context')?.loseContext();
    if (fake && !/high|mid|low/.test(want || '')) throw new Error('WebGL runs on the processor here');
    Stage = m.Stage;
    stage = new Stage(cv, m.pickQuality(want));
    await document.fonts?.load('80px "Young Serif"').catch(() => {});
    await stage.load(slow);
    await Promise.race([ready, new Promise((r) => setTimeout(r, 1200))]);
    await dress();
    const now = performance.now();
    for (let i = 0; i < 2; i++) frame(0.016, now + i * 16);
    stage.proof();
  } catch (e) {
    console.info('Ember: drawing on the CPU.', e?.message);
    const m = await import('./soft.js');
    app.classList.add('flat');
    try {
      stage?.dispose?.();
    } catch {
      /* it never finished starting */
    }
    stage = new m.SoftStage(under());
    await stage.load(slow);
    await dress();
  }
  stage.onLand = (o, v2) => sound.cue('land', { d: Math.hypot(o.x - me.x, o.z - me.z), v: Math.min(1.4, v2 / 5) });
  stage.onBolt = () => sound.thunder();
  stage.onSap = (k, x, z, v3) => sound.cue(k, { d: Math.hypot(x - me.x, z - me.z), v: 0.5 + 0.7 * v3 });
  stage.onCrawl = () => lighter('too slow');
  stage.onSick = () => lighter('the graphics chip returns broken numbers');
  bright();
  bar.style.transform = 'none';
  phase = 'title';
  body.dataset.phase = 'title';
  welcome();
  new ResizeObserver(() => {
    stage.stale = true;
  }).observe(cv);
  requestAnimationFrame(loop);
  setTimeout(() => stage.warmUp?.(), 700);
}
window.claude?.hot?.snapshot?.(() => ({ nick: $('nick').value }));
window.claude?.hot?.ready?.((d) => {
  if (d?.nick && !$('nick').value) $('nick').value = String(d.nick).slice(0, 16);
});
window.ember = {
  get stage() {
    return stage;
  },
  get session() {
    return ses || shared;
  },
  me,
  inp,
  sound,
  frame,
  get phase() {
    return phase;
  },
};
boot();
