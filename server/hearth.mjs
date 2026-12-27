// hearth.mjs — the one authority over the public fire. Transport-free, so tests can drive its clock.
import { createHash } from 'node:crypto';
import * as S from '../public/js/sim/survival.js';
import { packFire, packGuest } from '../public/js/sim/pack.js';

export const MAX_GUESTS = Number(process.env.EMBER_MAX_GUESTS || 40);
/** Players see this id. The session key that controls a flame is never sent to anyone else. */
export const publicId = (key) =>
  createHash('sha256')
    .update('ember:' + key)
    .digest('hex')
    .slice(0, 10);

export class Hearth {
  constructor(store) {
    this.store = store;
    const s = store.load();
    this.rev = s.rev;
    this.world = s.world?.fire ? { fire: s.world.fire, guests: s.world.guests || {} } : S.emptyWorld();
    this.dirty = false;
    this.savedAt = 0;
  }
  /** Someone else committed first: take their fire and let the caller try again. */
  reload() {
    const s = this.store.load();
    this.rev = s.rev;
    this.world = s.world?.fire ? { fire: s.world.fire, guests: s.world.guests || {} } : S.emptyWorld();
  }
  commit(now) {
    const r = this.store.commit(this.rev, this.world, now);
    if (r === false) {
      this.reload();
      return false;
    }
    this.rev = r;
    this.savedAt = now;
    this.dirty = false;
    return true;
  }
  /** Advance live play. An empty fire needs no ticking, its deadline is arithmetic. */
  tick(now) {
    const f = this.world.fire;
    if (!f || f.status !== 'burning' || f.empty) return;
    const seq = f.seq;
    S.settle(this.world, now);
    this.dirty = true;
    const over = this.world.fire.status !== 'burning' || this.world.fire.empty;
    if (over || now - this.savedAt > 1000) this.commit(now);
    return seq;
  }
  /** Read-only. Never advances, saves or tends anything. */
  look(now) {
    const info = S.peek(this.world, now),
      out = { now, info };
    if (info.status === 'burning') {
      const w = structuredClone(this.world);
      S.settle(w, now);
      if (w.fire.status === 'burning') {
        out.fire = packFire(w.fire, 0);
        out.guests = this.people(w);
      }
    }
    return out;
  }
  people(w) {
    const o = {},
      t = w.fire.t;
    for (const g of Object.values(w.guests))
      o[g.id] = [
        g.name,
        +g.x.toFixed(2),
        +g.z.toFixed(2),
        +g.hx.toFixed(2),
        +g.hz.toFixed(2),
        g.fan ? 1 : 0,
        Math.round(g.held),
        g.flare | 0,
        ...packGuest(g, t),
      ];
    return o;
  }
  reply(now, id, extra) {
    const f = this.world.fire;
    return {
      now,
      me: id,
      info: { status: f.status, seq: f.seq, previous: f.previous, best: f.best },
      fire: packFire(f),
      guests: this.people(this.world),
      ...extra,
    };
  }
  join(key, name, now) {
    const id = publicId(key);
    for (let i = 0; i < 4; i++) {
      S.settle(this.world, now);
      if (!this.world.guests[id] && Object.keys(this.world.guests).length >= MAX_GUESTS)
        return { now, full: true, info: S.peek(this.world, now) };
      S.join(this.world, { id, name, seed: (Math.random() * 2 ** 32) >>> 0 }, now);
      if (this.commit(now)) return this.reply(now, id);
    }
    return { now, busy: true, info: S.peek(this.world, now) };
  }
  sample(key, s, now) {
    const id = publicId(key),
      f = this.world.fire;
    const ok = S.sample(this.world, id, s || {}, now);
    this.dirty = true;
    if (!this.world.fire) return { now, gone: true, info: S.peek(this.world, now) };
    if (f && this.world.fire.status !== 'burning' && this.savedAt !== -1) {
      this.commit(now);
    }
    return this.reply(now, id, !ok && this.world.fire.status === 'burning' ? { gone: true } : undefined);
  }
  leave(key, now) {
    S.leave(this.world, publicId(key), now);
    this.commit(now);
    return { now, info: S.peek(this.world, now) };
  }
}
