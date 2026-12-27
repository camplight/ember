import test from 'node:test';
import assert from 'node:assert/strict';
import { S, camp, hold, put, near, release, noDrops } from './helpers.mjs';
import {
  pulseStrength,
  pulseRadius,
  pulseAt,
  pickFlare,
  applyPulses,
  touch,
  moveBody,
  FLARE,
  CYCLE,
} from '../public/js/sim/events.js';

test('the white-gold window: first and last eligible millisecond', () => {
  const f = 700;
  assert.equal(pulseStrength(f, f, f), 1);
  assert.equal(pulseStrength(f + FLARE - 1, f + FLARE - 1, f), 1);
  assert.ok(pulseStrength(f - 1, f - 1, f) <= 0.59);
  assert.ok(pulseStrength(f + FLARE, f + FLARE, f) <= 0.59);
  assert.equal(pulseStrength(100, 100, f), 0.25);
  assert.equal(pulseStrength(250, 250, f), 0.25);
  assert.ok(pulseStrength(400, 400, f) > 0.25);
  assert.ok(pulseStrength(1600, 1600, f) < 0.59);
  const c = 900;
  assert.equal(pulseStrength(CYCLE + c, c, 800), 1);
});
test('flare starts stay in range and jump at least 105 ms', () => {
  let last = null;
  for (let i = 0; i < 4000; i++) {
    const v = pickFlare(last);
    assert.ok(v >= 550 && v <= 1120);
    if (last != null) assert.ok(Math.abs(v - last) >= 105);
    last = v;
  }
});
test('reach: 0.68 m for a tap, 0.96 m for a full push', () => {
  assert.ok(near(pulseRadius(0.25), 0.68));
  assert.ok(near(pulseRadius(1), 0.96));
  assert.ok(pulseAt({ x: 0, z: 0, P: 0.25 }, 0.679, 0));
  assert.equal(pulseAt({ x: 0, z: 0, P: 0.25 }, 0.681, 0), null);
  assert.ok(pulseAt({ x: 0, z: 0, P: 1 }, 0.959, 0));
  assert.equal(pulseAt({ x: 0, z: 0, P: 1 }, 0.961, 0), null);
  const j = pulseAt({ x: 0, z: 0, P: 1 }, 0.48, 0);
  assert.ok(near(Math.hypot(j.x, j.z), 7.6 * (1 - 0.28 * 0.25), 1e-6));
});
test('one release sends objects on opposite sides in opposite directions', () => {
  const a = { kind: 'cone', x: 0.5, z: 0, vx: 0, vz: 0 },
    b = { kind: 'bottle', x: -0.5, z: 0, vx: 0, vz: 0 },
    c = { kind: 'cone', x: 2, z: 0, vx: 0, vz: 0 };
  for (const o of [a, b, c]) applyPulses(o, [{ x: 0, z: 0, P: 1 }]);
  assert.ok(a.vx > 6 && b.vx < -6 && c.vx === 0 && Math.abs(a.vz) < 1e-9);
});
test('two flames releasing together combine before limits', () => {
  const o = { kind: 'coal', x: 0, z: 0, vx: 0, vz: 0 };
  applyPulses(o, [
    { x: -0.5, z: 0, P: 1 },
    { x: 0.5, z: 0, P: 1 },
  ]);
  assert.ok(Math.abs(o.vx) < 1e-9);
  const q = { kind: 'coal', x: 0, z: 0, vx: 0, vz: 0 };
  applyPulses(q, [
    { x: -0.5, z: 0.1, P: 1 },
    { x: -0.5, z: -0.1, P: 1 },
  ]);
  assert.ok(q.vx > 8 && q.vx <= 8.4 + 1e-9);
});

test('a release fires once, at the release point, even while moving', () => {
  const w = noDrops(camp(['a'])),
    c = w.fire.cones[0];
  c.x = 3.6;
  c.z = 0;
  const from = { x: 4.3, z: 0 };
  put(w, 'a', from.x, from.z);
  w.guests.a.warmth = 1;
  const rel = release(1, 4.3, 0);
  const now = 50;
  S.sample(w, 'a', { ...from, rel }, now, { ease: 0 });
  for (let i = 1; i < 30; i++) S.sample(w, 'a', { ...from, rel }, now + i * 50, { ease: 0 });
  assert.equal(w.fire.feed.filter((e) => e.k === 'pulse').length, 1);
  assert.equal(w.fire.stats.cones, 1);
});
test('teammates get one gentle nudge of at most 0.44 m', () => {
  const w = noDrops(camp(['a', 'b']));
  put(w, 'a', 0, 0);
  put(w, 'b', 0.3, 0);
  S.sample(w, 'b', { x: 0.3, z: 0 }, 50, { ease: 0 });
  const warm = w.guests.b.warmth;
  S.sample(w, 'a', { x: 0, z: 0, rel: release(1, 0, 0) }, 60, { ease: 0 });
  S.sample(w, 'a', { x: 0, z: 0, rel: release(2, 0, 0) }, 160, { ease: 0 });
  S.settle(w, 300);
  const g = w.guests.b,
    d = Math.hypot(g.x - 0.3, g.z);
  assert.ok(d > 0.1 && d <= 0.4401, String(d));
  assert.equal(g.shoveNo, 1);
  assert.ok(g.warmth >= warm);
  assert.equal(w.guests.a.shoveNo, 0);
});
test('cancelled holds and stale release numbers do nothing', () => {
  const w = camp(['a']);
  S.sample(w, 'a', { x: 0, z: 0, fan: true }, 50, { ease: 0 });
  S.sample(w, 'a', { x: 0, z: 0, fan: false }, 900, { ease: 0 });
  assert.ok(!w.fire.feed.some((e) => e.k === 'pulse'));
  S.sample(w, 'a', { x: 0, z: 0, rel: release(3, 0, 0) }, 950, { ease: 0 });
  S.sample(w, 'a', { x: 0, z: 0, rel: release(2, 0, 0) }, 1000, { ease: 0 });
  S.settle(w, 1200);
  assert.equal(w.fire.feed.filter((e) => e.k === 'pulse').length, 1);
});

test('a light stick never drags a resting cone backward', () => {
  for (const speed of [0.15, 0.5, 1.2, 3.35])
    for (let a = 0; a < 6.28; a += 0.4) {
      const c = { kind: 'cone', x: Math.cos(a) * 0.5, z: Math.sin(a) * 0.5, vx: 0, vz: 0 },
        f = { x: 0, z: 0, hx: 1, hz: 0, speed },
        x0 = c.x;
      for (let i = 0; i < 20; i++) {
        touch(c, f, 1 / 60);
        moveBody(c, { t: 1, offset: 0 }, 1 / 60);
        f.x += speed / 60;
      }
      assert.ok(c.x >= x0 - 1e-6, `speed ${speed} angle ${a}`);
    }
});
test('contact looks the same at 30, 60 and 120 frames a second', () => {
  const run = (fps) => {
    const c = { kind: 'cone', x: 0.45, z: 0.12, vx: 0, vz: 0 },
      f = { x: 0, z: 0, hx: 1, hz: 0, speed: 3.35 };
    let maxStep = 0;
    for (let i = 0; i < fps; i++) {
      const x = c.x;
      touch(c, f, 1 / fps);
      moveBody(c, { t: 1, offset: 0 }, 1 / fps);
      f.x += 3.35 / fps;
      maxStep = Math.max(maxStep, Math.abs(c.x - x) * fps);
    }
    return [c.x, maxStep];
  };
  const [a] = run(30),
    [b] = run(60),
    [c, m] = run(120);
  assert.ok(Math.abs(a - b) < 0.12 && Math.abs(b - c) < 0.08, `${a} ${b} ${c}`);
  assert.ok(m < 6);
});
test('objects rebound inside the outer wall so a flame can get behind them', () => {
  const c = { kind: 'cone', x: 4.3, z: 0, vx: 7, vz: 0 };
  let far = 0;
  for (let i = 0; i < 90; i++) {
    moveBody(c, { t: 1, offset: 0 }, 1 / 60);
    far = Math.max(far, c.x);
  }
  assert.ok(far <= 4.54 + 1e-9 && c.x < 4.54);
});

test('pulses land on a new fire after many pulses on an earlier one', () => {
  const w = camp(['a']);
  S.sample(w, 'a', { x: 0, z: 0, rel: release(61, 0, 0) }, 50, { ease: 0 });
  S.settle(w, 200);
  assert.equal(w.fire.feed.filter((e) => e.k === 'pulse').length, 1);
});
