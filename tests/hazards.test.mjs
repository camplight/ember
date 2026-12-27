import test from 'node:test';
import assert from 'node:assert/strict';
import { S, L, camp, hold, put, near, noDrops } from './helpers.mjs';
import { spawn, capacityCheck } from './helpers2.mjs';

const world = (o = {}, ids = ['a']) => noDrops(camp(ids, { logs: [{}], heat: 0.6, ...o }));
test('a pinecone delivery: one cone, 24 points of heat, 36 of warmth each, ash cleared, respawn at 15.6 s', () => {
  const w = world({}, ['a', 'b']),
    c = w.fire.cones[2];
  w.fire.ash = 0.8;
  w.guests.a.warmth = 0.5;
  w.guests.b.warmth = 0.2;
  const l = Math.hypot(c.x, c.z),
    h = w.fire.heat;
  const from = { x: (c.x / l) * 4.55, z: (c.z / l) * 4.55 };
  put(w, 'a', from.x, from.z);
  put(w, 'b', 0, 0);
  let t = 0;
  for (; t < 40 && c.back == null; t++) {
    const k = 4.55 - t * 0.16;
    S.sample(w, 'a', { x: c.x === undefined ? 0 : (from.x / 4.55) * k, z: (from.z / 4.55) * k }, (t + 1) * 50, { ease: 0 });
    S.sample(w, 'b', { x: 0, z: 0 }, (t + 1) * 50, { ease: 0 });
  }
  assert.ok(c.back != null, 'walked home');
  assert.equal(w.fire.stats.cones, 1);
  assert.equal(w.fire.score, 65);
  assert.equal(w.fire.ash, 0);
  assert.ok(near(w.fire.heat, h + 0.24, 0.05));
  assert.ok(w.guests.b.warmth > 0.55);
  const back = c.back;
  hold(w, { a: { x: 0, z: 0 }, b: { x: 0, z: 0 } }, 15.5);
  assert.ok(c.back != null);
  hold(w, { a: { x: 0, z: 0 }, b: { x: 0, z: 0 } }, 0.3);
  assert.equal(c.back, null);
  assert.ok(near(Math.hypot(c.x, c.z), 3.98, 1e-6));
  assert.ok(back > 15.6);
});

test('each missed hazard costs heat now and dulls later splits; full ash leaves 2.8 points a split', () => {
  const w = world();
  spawn(w.fire, w.guests, 'vent').due = w.fire.t + 0.1;
  const h = w.fire.heat;
  hold(w, { a: { x: 0, z: 0 } }, 0.2);
  assert.ok(near(w.fire.ash, 0.27, 1e-6));
  assert.ok(near(w.fire.heat, h - 0.11, 0.01));
  assert.equal(w.fire.stats.missed, 1);
  w.fire.ash = 1;
  w.fire.logs[0].burn = 0.9999;
  const g = w.fire.heat;
  hold(w, { a: S.seamOf(w.fire.logs[0]) }, 0.05);
  assert.ok(near(w.fire.heat - g, 0.028, 0.002));
});
test('crowds share the cost of a miss', () => {
  const ids = ['a', 'b', 'c', 'd'],
    w = world({}, ids);
  spawn(w.fire, w.guests, 'vent').due = w.fire.t + 0.1;
  const h = w.fire.heat;
  hold(w, Object.fromEntries(ids.map((i) => [i, { x: 0, z: 0 }])), 0.2);
  assert.ok(near(w.fire.ash, 0.09, 1e-6));
  assert.ok(near(h - w.fire.heat, 0.11 / Math.sqrt(3), 0.01));
});

test('forest coal: cooled rescuers bring it home for 145, hot ones light the grass', () => {
  const run = (warmth) => {
    const w = world();
    const k = spawn(w.fire, w.guests, 'coal');
    Object.assign(k, { x: 2.85, z: 2.85, on: w.fire.t });
    w.guests.a.warmth = warmth;
    put(w, 'a', 3.3, 3.3);
    for (let i = 0; i < 60 && w.fire.tasks.length; i++) {
      const r = warmth > 0.62 ? 3.35 : 3.3 - i * 0.05;
      w.guests.a.warmth = Math.max(w.guests.a.warmth, warmth);
      S.sample(w, 'a', { x: r, z: r, hx: -0.7, hz: -0.7 }, (i + 1) * 50, { ease: 0 });
    }
    return w;
  };
  const cool = run(0.55);
  assert.equal(cool.fire.stats.embers, 1);
  assert.equal(cool.fire.score, 145);
  assert.equal(cool.fire.stats.missed, 0);
  const hot = run(0.95);
  assert.equal(hot.fire.stats.embers, 0);
  assert.equal(hot.fire.stats.missed, 1);
  assert.ok(hot.fire.t < 1.6, 'about a second');
});

test('moss cools a hot flame at 0.48 per second, but only down to 55%', () => {
  const w = world();
  w.guests.a.warmth = 1;
  hold(w, { a: { x: 0, z: 4 } }, 0.5);
  assert.ok(near(w.guests.a.warmth, 0.76, 0.02));
  hold(w, { a: { x: 0, z: 4 } }, 1);
  assert.ok(w.guests.a.warmth > 0.48);
});

test('Blackstone: a coal charges the slab at the end of every groove', () => {
  for (let axis = 0; axis < 4; axis++) {
    const w = world({ offset: 2 });
    w.fire.axis = axis - 1;
    const k = spawn(w.fire, w.guests, 'stone');
    assert.equal(k.axis, axis);
    const s = L.slabAt(axis),
      h = w.fire.heat;
    put(w, 'a', s.ux * 1.8 + s.uz * 0.1, s.uz * 1.8 + s.ux * 0.1);
    for (let i = 0; i < 60 && w.fire.tasks.length; i++) {
      const r = 1.8 + i * 0.12;
      S.sample(w, 'a', { x: s.ux * r, z: s.uz * r, hx: s.ux, hz: s.uz }, (i + 1) * 50, { ease: 0 });
    }
    assert.equal(w.fire.tasks.length, 0, 'axis ' + axis);
    assert.equal(w.fire.score, 160);
    assert.ok(w.fire.heat - h > 0.2);
    assert.ok(near(w.fire.slab.until - w.fire.t, 12.5, 0.2));
    w.guests.a.warmth = 0.2;
    put(w, 'a', s.x, s.z);
    const T = w.fire.t;
    S.sample(w, 'a', { x: s.x, z: s.z }, T * 1000 + 50, { ease: 0 });
    assert.equal(S.climate(w.fire, w.guests.a, w.guests).why, 'slab');
  }
});

test('snow: too much Fan floods the bed, and rest lets the banks refreeze', () => {
  const w = world({ offset: 1, logs: [{}] });
  hold(w, { a: { x: 0, z: 2, fan: true } }, 5);
  assert.ok(w.fire.melt > 0.4);
  const m = w.fire.melt;
  hold(w, { a: { x: 0, z: 0 } }, 1);
  assert.ok(near(m - w.fire.melt, 0.15, 0.02));
  w.fire.melt = 0.99;
  const h = w.fire.heat;
  hold(w, { a: { x: 0, z: 2, fan: true } }, 0.3);
  assert.ok(near(h - w.fire.heat, 0.16, 0.015));
  assert.ok(w.fire.melt < 0.1);
});

test('bottles leave the ring outward and are counted', () => {
  const w = world({ offset: 9 });
  const k = spawn(w.fire, w.guests, 'bottle');
  Object.assign(k, { x: 2.6, z: 0, on: w.fire.t });
  put(w, 'a', 1.9, 0);
  for (let i = 0; i < 40 && w.fire.tasks.length; i++)
    S.sample(w, 'a', { x: 1.9 + i * 0.1, z: 0, hx: 1, hz: 0 }, (i + 1) * 50, { ease: 0 });
  assert.equal(w.fire.stats.bottles, 1);
});

test('dinner pays points alone: 350 for a gentle heat, nothing lost when it burns', () => {
  const cook = (x, fan) => {
    const w = world({ offset: 9, heat: 0.6 });
    w.fire.logs = [];
    w.fire.ash = 0.5;
    const k = spawn(w.fire, w.guests, 'grill');
    Object.assign(k, { x: 0, z: 0, on: w.fire.t });
    hold(w, { a: { x, z: 0, fan } }, 12, { each: () => w.fire.tasks.length > 0 });
    return w;
  };
  const good = cook(0.85, false);
  assert.equal(good.fire.stats.dinners, 1);
  assert.equal(good.fire.score, 350);
  assert.equal(good.fire.ash, 0.5);
  const burnt = cook(0.3, true);
  assert.equal(burnt.fire.stats.dinners, 0);
  assert.equal(burnt.fire.stats.missed, 0);
  assert.equal(burnt.fire.ash, 0.5);
  assert.ok(burnt.fire.heat > 0.5);
});

test('heavy drops hurt only those who stay: up to 54 points', () => {
  const w = world({ offset: 7 }, ['a', 'b']);
  const k = spawn(w.fire, w.guests, 'drop');
  Object.assign(k, { x: 0, z: 0 });
  put(w, 'a', 0, 0);
  put(w, 'b', 0.95, 0);
  w.guests.a.warmth = w.guests.b.warmth = 1;
  hold(w, { a: { x: 0, z: 0 }, b: { x: 0.95, z: 0 } }, 3.65);
  assert.ok(near(w.guests.a.warmth, 0.46, 0.05));
  assert.ok(w.guests.b.warmth > 0.9);
});

test('a shrinking crowd sheds jobs at once and without penalty', () => {
  const ids = Array.from({ length: 14 }, (_, i) => 'g' + i),
    w = world({}, ids);
  for (const k of ['vent', 'sand', 'vent', 'sand', 'vent', 'sand']) spawn(w.fire, w.guests, k);
  hold(w, Object.fromEntries(ids.map((i) => [i, { x: 0, z: 0 }])), 0.1);
  assert.equal(w.fire.tasks.length, 6);
  const h = w.fire.heat,
    a = w.fire.ash;
  for (const i of ids.slice(1)) S.leave(w, i, w.fire.t * 1000);
  hold(w, { g0: { x: 0, z: 0 } }, 0.05);
  assert.equal(w.fire.tasks.length, 1);
  assert.equal(w.fire.stats.missed, 0);
  assert.equal(w.fire.ash, a);
  assert.ok(near(w.fire.heat, h, 0.01));
});
test('capacity and hot radius follow the crowd table', () => {
  assert.deepEqual([1, 2, 3, 4, 6, 7, 12, 13, 30].map(L.capacity), [1, 2, 2, 3, 3, 4, 4, 6, 6]);
  assert.equal(L.hotRadiusFor(1), 3.12);
  assert.ok(near(L.hotRadiusFor(3), 3.23));
  assert.equal(L.hotRadiusFor(30), 3.52);
  assert.ok(
    near(L.dropInterval(0, 1), 7.4) &&
      near(L.dropInterval(100, 1), 5.55) &&
      near(L.dropInterval(0, 30), 0.925) &&
      near(L.dropInterval(200, 30), 0.76),
  );
  capacityCheck(assert);
});
test('idle guests stop counting after 13 seconds but stay present', () => {
  const w = world({}, ['a', 'b']);
  hold(w, { a: { x: 0, z: 0 }, b: { x: 0.5, z: 0, fan: true } }, 14);
  assert.equal(Object.keys(w.guests).length, 2);
  assert.equal(S.activeCount(w), 1);
});
test('weather windows repeat each minute with four seconds of warning', () => {
  assert.equal(L.weatherAt(12.9).kind, 'fair');
  assert.equal(L.weatherAt(9.1).next, 'rain');
  assert.equal(L.weatherAt(8.9).next, null);
  assert.equal(L.weatherAt(13).kind, 'rain');
  assert.equal(L.weatherAt(21).kind, 'fair');
  assert.equal(L.weatherAt(30).kind, 'still');
  assert.equal(L.weatherAt(50).kind, 'squall');
  assert.equal(L.weatherAt(133).kind, 'rain');
});
test('rain shelter: bed centre, log strips and freshly cut wood', () => {
  const w = world({ at: 15 });
  const f = w.fire;
  assert.ok(S.sheltered(f, 0.3, 0.3));
  assert.ok(!S.sheltered(f, 0, 2.6));
  const p = L.alongLog(0, 1.0);
  assert.ok(S.sheltered(f, p.x, p.z));
  f.logs[0].burn = 0.9999;
  hold(w, { a: S.seamOf(f.logs[0]) }, 0.05);
  assert.equal(f.logs.length, 0);
  assert.ok(S.sheltered(f, p.x, p.z));
  hold(w, { a: { x: 0, z: 0 } }, 3.2);
  assert.ok(!S.sheltered(f, p.x, p.z));
});
