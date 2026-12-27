// Every scene against section 6 of the specification: its place in the cycle, its weather, its main decision and its jobs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, L, camp, hold, put, near, noDrops } from './helpers.mjs';
import { spawn } from './helpers2.mjs';
import { moveBody, DEADLINE } from '../public/js/sim/events.js';

const SPEC = [
  ['Pine Hollow', 'rain', 'still', 'squall', ['coal']],
  ['Snowdrift', 'gale', 'still', 'gale', ['ice']],
  ['Blackstone', 'still', 'gale', 'still', ['stone']],
  ['Red Dunes', 'gale', 'still', 'gale', ['sand']],
  ['Storm Coast', 'rain', 'squall', 'rain', ['drift', 'splash']],
  ['Crystal Cave', 'still', 'still', 'gale', ['vent']],
  ['Autumn Forest', 'gale', 'rain', 'still', ['dryleaf', 'wetleaf', 'smolder']],
  ['Rainforest', 'rain', 'squall', 'rain', ['drop']],
  ['High Altitude', 'gale', 'still', 'gale', ['vent']],
  ['Festival Camp', 'still', 'gale', 'rain', ['grill', 'coffee', 'bottle', 'paper', 'potato', 'poker']],
];
const world = (offset, ids = ['a'], o = {}) => noDrops(camp(ids, { offset, logs: [{}], heat: 0.6, ...o }));
/** Walk one guest along a line behind an object until the job is gone. */
const shove = (w, from, dir, speed = 0.12, steps = 90) => {
  put(w, 'a', from.x, from.z);
  for (let i = 0; i < steps && w.fire.tasks.length; i++)
    S.sample(
      w,
      'a',
      { x: from.x + dir.x * speed * i, z: from.z + dir.z * speed * i, hx: dir.x, hz: dir.z },
      w.fire.lit + (w.fire.t + 0.05) * 1000,
      { ease: 0 },
    );
  return w;
};
const job = (w, kind, at) =>
  Object.assign(spawn(w.fire, w.guests, kind), { on: w.fire.t, due: w.fire.t + DEADLINE[kind], ...at });
const fan = (w, k, sec = 8) => hold(w, { a: { x: k.x, z: k.z, fan: true } }, sec, { each: () => w.fire.tasks.length > 0 });

test('ten scenes of three minutes, in order, with the right weather at the right second', () => {
  SPEC.forEach(([name, a, b, c, jobs], i) => {
    const s = L.sceneAt(i * 180 + 1);
    assert.equal(s.name, name);
    assert.equal(L.sceneAt(i * 180 + 179.9).name, name);
    assert.equal(L.sceneAt(i * 180 + 1800 + 5).name, name, 'the cycle repeats');
    for (let m = 0; m < 3; m++) {
      const t = i * 180 + m * 60;
      assert.deepEqual(
        [13, 20.9, 29, 37.9, 46, 55.9].map((q) => L.weatherAt(t + q).kind),
        [a, a, b, b, c, c],
        name,
      );
      assert.deepEqual(
        [5, 25, 42, 58].map((q) => L.weatherAt(t + q).kind),
        ['fair', 'fair', 'fair', 'fair'],
        name,
      );
    }
    for (const k of jobs) assert.ok(s.deck.includes(k), `${name} deals ${k}`);
  });
});

test('a scene change keeps the fire and clears only what belonged to the old scene', () => {
  const w = world(1, ['a'], { at: 179.5 }),
    f = w.fire;
  f.melt = 0.7;
  f.ash = 0.3;
  f.score = 40;
  job(w, 'ice', { x: 2.4, z: 0 });
  const cones = f.cones.length;
  hold(w, { a: { x: 0, z: 0 } }, 1);
  assert.equal(L.SCENES[f.scene].id, 'stone');
  assert.equal(f.tasks.length, 0);
  assert.equal(f.melt, 0);
  assert.equal(f.stats.missed, 0);
  assert.ok(near(f.ash, 0.3));
  assert.equal(f.score, 40);
  assert.equal(f.logs.length, 1);
  assert.equal(f.cones.length, cones);
  assert.ok(f.heat > 0.55);
});

test('Pine Hollow: the first split throws a coal beyond the ring', () => {
  const w = world(0, ['a'], { logs: [{ burn: 0.999 }, {}] });
  w.fire.inc.at = w.fire.t + 99;
  hold(w, { a: S.seamOf(w.fire.logs[0]) }, 0.1);
  const k = w.fire.tasks[0];
  assert.equal(k?.kind, 'coal');
  assert.ok(Math.hypot(k.x, k.z) > w.fire.radius + 0.3);
  assert.ok(!L.onLane(k.x, k.z), 'it lands in dry grass, not on moss');
});

test('Snowdrift: arriving frosts lightly burned wood, two of three new logs come frozen, and ice must leave', () => {
  const w = world(0, ['a'], { at: 179.8, logs: [{ burn: 0.1 }, { burn: 0.6 }] });
  hold(w, { a: { x: 0, z: 2 } }, 0.5);
  assert.equal(L.SCENES[w.fire.scene].id, 'snow');
  assert.deepEqual(
    w.fire.logs.map((l) => l.frost > 0),
    [true, false],
  );
  const s = camp(['a'], { offset: 1, logs: [] }),
    seen = new Map();
  s.fire.drops.left = 0.01;
  for (let i = 0; i < 420 && seen.size < 9; i++) {
    hold(s, { a: { x: 0, z: 2.9 } }, 0.25);
    for (const l of s.fire.logs) if (!seen.has(l.id)) seen.set(l.id, l.frost > 0);
    if (s.fire.logs.length > 3) s.fire.logs = s.fire.logs.slice(-2);
    s.fire.smother = null;
    s.fire.heat = 0.8;
    s.guests.a.warmth = 1;
  }
  assert.equal([...seen.values()].slice(0, 9).filter(Boolean).length, 6);
  const i = world(1),
    k = job(i, 'ice', { x: 2.6, z: 0 });
  shove(i, { x: 1.9, z: 0 }, { x: 1, z: 0 });
  assert.equal(i.fire.stats.prevented, 1);
  assert.ok(k);
});

test('Blackstone: a charged slab feeds the fire 0.017 heat a second and warms those beside it', () => {
  const run = (on) => {
    const w = world(2);
    if (on) w.fire.slab = { axis: 0, until: w.fire.t + 12.5 };
    const h = w.fire.heat;
    hold(w, { a: { x: 0, z: 2 } }, 5);
    return w.fire.heat - h;
  };
  assert.ok(near(run(true) - run(false), 0.085, 0.004));
});

test('Red Dunes: Fan clears sand, the gale pushes harder than elsewhere, wood shelters, and it rolls pinecones', () => {
  const w = world(3),
    k = job(w, 'sand', { x: 2.5, z: 0 });
  fan(w, k);
  assert.equal(w.fire.stats.prevented, 1);
  assert.equal(w.fire.score, 80);
  const t = 17,
    push = (o, s) => {
      const d = L.driftAt(t, o, s);
      return Math.hypot(d.x, d.z);
    };
  assert.ok(push(3, false) > push(1, false) * 1.5);
  assert.equal(push(3, true), 0);
  const cone = { kind: 'cone', x: 4, z: 0, vx: 0, vz: 0 },
    calm = { ...cone };
  for (let i = 0; i < 60; i++) {
    moveBody(cone, { t: 14 + i / 30, offset: 3 }, 1 / 30);
    moveBody(calm, { t: 14 + i / 30, offset: 1 }, 1 / 30);
  }
  assert.ok(Math.hypot(cone.x - 4, cone.z) > 0.1);
  assert.ok(near(Math.hypot(calm.x - 4, calm.z), 0, 1e-9));
});

test('Storm Coast: the tide takes a coal out to sea unless somebody pushes it inland', () => {
  const free = { kind: 'coal', x: 0, z: -3.8, vx: 0, vz: 0 };
  for (let i = 0; i < 240; i++) moveBody(free, { t: i / 30, offset: 4 }, 1 / 30);
  assert.ok(free.z < -4.2, 'dragged seaward');
  const w = world(4);
  job(w, 'drift', { x: 0, z: -3.75 });
  shove(w, { x: 0, z: -4.35 }, { x: 0, z: 1 });
  assert.equal(w.fire.stats.embers, 1);
  assert.equal(w.fire.stats.missed, 0);
});

test('Crystal Cave: fanning opens a blocked vent, and still air makes the Fan count for more', () => {
  const w = world(5),
    k = job(w, 'vent', { x: 2.6, z: 0 });
  fan(w, k);
  assert.equal(w.fire.stats.prevented, 1);
  const burn = (f) => {
    const q = world(5, ['a'], { at: 15 });
    hold(q, { a: { ...S.seamOf(q.fire.logs[0]), fan: f } }, 1.2);
    return q.fire.logs[0]?.burn ?? 1;
  };
  assert.ok(burn(true) > burn(false) * 4);
});

test('Autumn Forest: dry leaves go in, wet leaves go out, and a white-gold pulse snuffs a smouldering patch', () => {
  const a = world(6);
  job(a, 'dryleaf', { x: 3.9, z: 0 });
  shove(a, { x: 4.5, z: 0 }, { x: -1, z: 0 });
  assert.equal(a.fire.stats.prevented, 1);
  const b = world(6);
  job(b, 'wetleaf', { x: 2.5, z: 0 });
  shove(b, { x: 1.8, z: 0 }, { x: 1, z: 0 });
  assert.equal(b.fire.stats.prevented, 1);
  const c = world(6);
  job(c, 'smolder', { x: 3, z: 3 });
  put(c, 'a', 3, 2.6);
  S.sample(
    c,
    'a',
    { x: 3, z: 2.6, rel: { n: 1, total: 900, c: 900, flare: 800, x: 3, z: 2.6 } },
    c.fire.lit + (c.fire.t + 0.05) * 1000,
    { ease: 0 },
  );
  hold(c, { a: { x: 3, z: 2.6 } }, 0.1);
  assert.equal(c.fire.stats.prevented, 1);
  const d = world(6);
  d.guests.a.warmth = 1;
  const h = d.fire.heat;
  hold(d, { a: { x: 3, z: 3 } }, 2.2);
  assert.ok(d.fire.feed.some((e) => e.k === 'scorch'));
  assert.ok(d.fire.heat < h - 0.03);
});

test('Rainforest: leave the shadow and the drop misses', () => {
  const w = world(7, ['a', 'b']);
  job(w, 'drop', { x: 0, z: 0 });
  hold(w, { a: { x: 0.9, z: 0 }, b: { x: -1.4, z: 0 } }, 3.7);
  assert.equal(w.fire.stats.prevented, 1);
  assert.equal(w.fire.stats.missed, 0);
});

test('High Altitude: huddling warms at 0.52, and a lone worker is slower only when others are up here', () => {
  const w = world(8, ['a', 'b']);
  put(w, 'a', 0, 0);
  put(w, 'b', 0.6, 0);
  assert.equal(S.climate(w.fire, w.guests.a, w.guests).rate, 0.52);
  put(w, 'b', 2.5, 0);
  assert.equal(S.climate(w.fire, w.guests.a, w.guests).rate, 0.25);
  const burn = (ids) => {
    const q = world(8, ids),
      at = { a: S.seamOf(q.fire.logs[0]) };
    if (ids.length > 1) at.b = { x: 0, z: 2.6 };
    hold(q, at, 1);
    return q.fire.logs[0].burn;
  };
  assert.ok(near(burn(['a', 'b']) / burn(['a']), 0.73, 0.01));
});

test('Festival Camp: litter goes out, paper burns, coffee pays 180, and the poker misses whoever moves', () => {
  for (const kind of ['bottle', 'potato']) {
    const w = world(9);
    job(w, kind, { x: 2.5, z: 0 });
    shove(w, { x: 1.8, z: 0 }, { x: 1, z: 0 });
    assert.equal(w.fire.stats[kind === 'bottle' ? 'bottles' : 'prevented'], 1, kind);
  }
  const p = world(9);
  job(p, 'paper', { x: 1.5, z: 0 });
  hold(p, { a: { x: 1.2, z: 0 } }, 6, { each: () => p.fire.tasks.length > 0 });
  assert.equal(p.fire.stats.prevented, 1);
  const c = world(9);
  c.fire.logs = [];
  const h = c.fire.heat;
  job(c, 'coffee', { x: 0, z: 0 });
  hold(c, { a: { x: 0.85, z: 0 } }, 12, { each: () => c.fire.tasks.length > 0 });
  assert.equal(c.fire.score, 180);
  assert.ok(c.fire.heat <= h, 'points alone');
  const k = world(9);
  job(k, 'poker', { x: 0, z: 0 });
  hold(k, { a: { x: 1.0, z: 0 } }, 3.7);
  assert.equal(k.fire.stats.prevented, 1);
  assert.ok(k.guests.a.warmth > 0.95);
});
