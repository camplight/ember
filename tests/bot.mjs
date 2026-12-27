// A deterministic player. It follows the same read-only guide a person sees.
import { guide } from '../public/js/sim/guide.js';
import { bestLog } from '../public/js/sim/guide.js';
import * as S from '../public/js/sim/survival.js';
import * as L from '../public/js/sim/land.js';
import { pickFlare } from '../public/js/sim/events.js';

export class Bot {
  constructor(id, { speed = 3.2, jobs = true, cones = true, every = 0.25 } = {}) {
    Object.assign(this, { id, speed, jobs, cones, every, rel: 0, last: null, hold: 0, x: 0, z: 0, ack: 0 });
  }
  sample(w, dt) {
    const f = w.fire,
      g = w.guests[this.id];
    if (!g) return null;
    if (g.shoveNo > this.ack) {
      this.ack = g.shoveNo;
      this.x += g.sx;
      this.z += g.sz;
    }
    if (g.out != null) {
      this.x = 0;
      this.z = 0.2;
      return { x: g.x, z: g.z, rekindle: true, ack: this.ack };
    }
    if (Math.hypot(g.tx - this.x, g.tz - this.z) > 1.2) {
      this.x = g.tx;
      this.z = g.tz;
    }
    let a = guide(f, { ...g, x: this.x, z: this.z }, w.guests),
      fan = false,
      rel = null,
      tx = a.x,
      tz = a.z;
    const job = !['seam', 'carry', 'smother', 'wait', 'home', 'shelter'].includes(a.kind);
    if ((job && !this.jobs && a.kind !== 'cone') || (a.kind === 'cone' && !this.cones)) {
      const l = bestLog(f, g);
      a = l ? { ...l, kind: 'seam' } : { kind: 'wait', x: 0, z: 0 };
      tx = a.x;
      tz = a.z;
    }
    const snow = L.SCENES[f.scene].id === 'snow',
      d = () => Math.hypot(tx - this.x, tz - this.z);
    if (a.kind === 'dodge') {
      const dx = this.x - a.x,
        dz = this.z - a.z,
        l = Math.hypot(dx, dz) || 1;
      tx = a.x + (dx / l || 1) * 1.3;
      tz = a.z + (dz / l) * 1.3;
    } else if (a.push) {
      const px = a.push.x - a.x,
        pz = a.push.z - a.z,
        pl = Math.hypot(px, pz) || 1,
        ux = px / pl,
        uz = pz / pl;
      const ox = this.x - a.x,
        oz = this.z - a.z,
        along = ox * ux + oz * uz,
        side = -ox * uz + oz * ux; // object frame: +along is the goal side
      if (along < -0.15 && Math.abs(side) < 0.16 - along * 0.12) {
        tx = a.push.x;
        tz = a.push.z;
      } // lined up behind it: walk it home
      else if (along < -0.45) {
        tx = a.x - ux * 0.78;
        tz = a.z - uz * 0.78;
      } // slide onto the line
      else {
        const sd = Math.sign(side) || 1;
        tx = a.x - uz * sd * 0.92 - ux * (Math.abs(side) > 0.8 ? 0.85 : -0.1);
        tz = a.z + ux * sd * 0.92 - uz * (Math.abs(side) > 0.8 ? 0.85 : -0.1);
      } // go around
    } else if (a.kind === 'cook') {
      const l = Math.hypot(this.x - a.x, this.z - a.z) || 1;
      tx = a.x + ((this.x - a.x) / l) * 0.85;
      tz = a.z + ((this.z - a.z) / l) * 0.85;
    } else if (['seam', 'carry', 'smother'].includes(a.kind))
      fan = d() < 0.5 && !(snow && f.melt > 0.5) && (!snow || Math.floor(f.t * 2) % 2 === 0);
    else if (a.kind === 'fan') fan = d() < 0.9;
    else if (a.kind === 'snuff') {
      if (d() < 0.6) {
        this.hold += dt;
        if (this.hold > 0.9) {
          rel = { n: ++this.rel, total: 900, c: 900, flare: 800, x: this.x, z: this.z };
          this.hold = 0;
        } else fan = true;
      }
    }
    const dist = d(),
      v = (f.t < g.rush ? this.speed * 1.37 : this.speed) * dt,
      k = dist > 1e-3 ? Math.min(1, v / dist) : 0,
      stop = a.kind === 'fan' ? 0.4 : a.kind === 'cool' ? 0.1 : 0.05;
    const hx = dist > 1e-3 ? (tx - this.x) / dist : 0,
      hz = dist > 1e-3 ? (tz - this.z) / dist : 0;
    if (dist > stop) {
      this.x += (tx - this.x) * k;
      this.z += (tz - this.z) * k;
      const r = Math.hypot(this.x, this.z);
      if (r > 5.3) {
        this.x *= 5.3 / r;
        this.z *= 5.3 / r;
      }
    }
    return { x: this.x, z: this.z, hx, hz, fan, rel, ack: this.ack };
  }
}
/** Run a world with bots for `seconds`; returns the world and a trace. */
export function play({ bots, seconds, seed = 7, offset = 0, onStep = null, practice = false }) {
  const w = S.emptyWorld();
  let now = 1_000_000;
  for (const b of bots) S.join(w, { id: b.id, seed, offset, practice }, now);
  const next = bots.map((b, i) => i * 0.013),
    t0 = now;
  for (let t = 0; t < seconds && w.fire.status === 'burning';) {
    let i = 0;
    for (let j = 1; j < bots.length; j++) if (next[j] < next[i]) i = j;
    t = next[i] += bots[i].every;
    now = t0 + t * 1000;
    S.settle(w, now);
    if (w.fire.status !== 'burning') break;
    const s = bots[i].sample(w, bots[i].every);
    if (s) S.sample(w, bots[i].id, s, now);
    onStep?.(w, t);
  }
  return w;
}
