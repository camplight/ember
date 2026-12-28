import test from 'node:test';
import assert from 'node:assert/strict';
import { S, L, camp, hold, near } from './helpers.mjs';
import { Bot, play } from './bot.mjs';
import { packFire, unpackFire, packCast } from '../public/js/sim/pack.js';
import { Mirror } from '../public/js/net.js';

test('losing a flame never resets the team, and Rekindle waits 2.1 seconds', () => {
  const w = camp(['a', 'b']);
  w.guests.a.warmth = 0.001;
  w.guests.a.carry = true;
  hold(w, { a: { x: 0, z: 5 }, b: { x: 0, z: 0 } }, 0.2);
  const g = w.guests.a,
    t = w.fire.t;
  assert.ok(g.out != null && !g.carry);
  S.sample(w, 'a', { x: 0, z: 5, rekindle: true }, (t + 1) * 1000, { ease: 0 });
  S.sample(w, 'b', { x: 0, z: 0 }, (t + 1) * 1000, { ease: 0 });
  assert.ok(g.out != null);
  S.sample(w, 'b', { x: 0, z: 0 }, (t + 2.2) * 1000, { ease: 0 });
  S.sample(w, 'a', { x: 0, z: 5, rekindle: true }, (t + 2.2) * 1000, { ease: 0 });
  assert.equal(g.out, null);
  assert.equal(g.warmth, 1);
  assert.ok(Math.hypot(g.x, g.z) < 0.5);
  assert.equal(w.fire.seq, 1);
  assert.ok(near(w.fire.t, t + 2.2, 1e-6));
});

test('a relight counts up once, keeps Previous and the longest Best', () => {
  const w = camp();
  w.fire.t = 500;
  w.fire.best = 900;
  w.fire.heat = 1e-6;
  w.guests.a.seen = 500;
  w.guests.a.active = 500;
  S.settle(w, w.fire.lit + 500.2e3);
  assert.equal(w.fire.status, 'ended');
  const now = w.fire.lit + 600e3,
    a = S.join(w, { id: 'a', name: 'A' }, now),
    b = S.join(w, { id: 'b', name: 'B' }, now + 5);
  assert.ok(a.relit && !b.relit);
  assert.equal(w.fire.seq, 2);
  assert.ok(near(w.fire.previous, 500, 0.2));
  assert.equal(w.fire.best, 900);
  assert.equal(w.fire.score, 0);
  assert.equal(w.fire.stats.joined, 2);
  assert.ok(near(w.fire.heat, 0.84, 1e-3));
  assert.notEqual(L.SCENES[w.fire.scene].id, 'pine', 'it moves on from where the last one was');
});

test('later visits count as new participations', () => {
  const w = camp();
  S.leave(w, 'a', 1000);
  S.join(w, { id: 'a', name: 'a' }, 2000);
  assert.equal(w.fire.stats.joined, 2);
});

test('names: 16 characters, no control characters, duplicates numbered', () => {
  const w = S.emptyWorld();
  for (const [id, n] of [
    ['1', 'Mira'],
    ['2', 'mira'],
    ['3', '  A\u0000very long nickname indeed  '],
    ['4', ''],
  ])
    S.join(w, { id, name: n }, 0);
  const l = S.labels(w.guests);
  assert.equal(l['1'], 'Mira');
  assert.equal(l['2'], 'mira 2');
  assert.equal(l['3'], 'Avery long nickn');
  assert.match(l['4'], /^[A-Z][a-z]+ \d\d$/);
});

test('scenes rotate every three minutes for a whole 30-minute cycle with no forced ending', () => {
  const seen = [],
    w = play({
      bots: [new Bot('a'), new Bot('b')],
      seconds: 1830,
      onStep: (q) => {
        if (seen.at(-1) !== q.fire.scene) seen.push(q.fire.scene);
      },
    });
  assert.equal(w.fire.status, 'burning');
  assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
});

test('practice starts in any scene and never touches the shared world', () => {
  const shared = camp(),
    before = JSON.stringify(shared);
  for (let i = 0; i < 10; i++) {
    const w = play({ bots: [new Bot('me')], seconds: 20, offset: i, practice: true });
    assert.equal(w.fire.scene, i);
    assert.ok(w.fire.practice);
    assert.equal(L.sceneIndex(w.fire.t + 180, i), (i + 1) % 10);
  }
  assert.equal(JSON.stringify(shared), before);
});

test('balance: chopping alone starves, tending pinecones lasts', () => {
  const a = play({ bots: [new Bot('a', { jobs: false, cones: false })], seconds: 650 }),
    b = play({ bots: [new Bot('a', { jobs: false, cones: true })], seconds: 650 });
  assert.equal(a.fire.outcome?.cause, 'cold');
  assert.ok(a.fire.t > 120 && a.fire.t < 260, String(a.fire.t));
  assert.ok(a.fire.splits > 30);
  assert.equal(b.fire.status, 'burning');
  assert.ok(b.fire.stats.cones >= 6);
});

test('thirty players: limits hold for state, jobs, wood and messages', () => {
  let jobs = 0,
    feed = 0,
    logs = 0,
    bytes = 0,
    whole = true;
  const w = play({
    bots: Array.from({ length: 30 }, (_, i) => new Bot('guest-of-the-' + (100 + i))),
    seconds: 200,
    onStep: (q) => {
      const f = q.fire;
      jobs = Math.max(jobs, f.tasks.length);
      feed = Math.max(feed, f.feed.length);
      logs = Math.max(logs, f.logs.length);
      const m = packCast(q, 12);
      bytes = Math.max(bytes, JSON.stringify(m).length);
      whole &&= !m.p;
    },
  });
  assert.equal(w.fire.status, 'burning');
  assert.ok(jobs <= 6 && feed <= 24 && logs <= 6);
  assert.ok(bytes <= 3900, `${bytes} bytes`);
  assert.ok(whole, 'every message carries all thirty');
});

test('a crowd beyond thirty takes turns inside the message limit', () => {
  const w = camp(Array.from({ length: 70 }, (_, i) => 'guest-of-the-' + (100 + i))),
    seen = new Set();
  for (let i = 0; i < 6; i++) {
    const m = packCast(w, 3, { turn: i }),
      s = JSON.stringify(m);
    assert.ok(s.length <= 3900, `${s.length} bytes`);
    assert.equal(m.p, 70);
    for (const id of Object.keys(m.g)) seen.add(id);
  }
  assert.equal(seen.size, 70);
});

test('the compact form carries the whole fire to a new host', () => {
  const w = play({ bots: [new Bot('a'), new Bot('b')], seconds: 95 }),
    p = JSON.parse(JSON.stringify(packFire(w.fire, 24))),
    f = unpackFire(p);
  assert.deepEqual(packFire(f, 24), p);
  const q = { fire: f, guests: {} };
  S.join(q, { id: 'c', name: 'C' }, f.lit + f.t * 1000);
  const t = f.t;
  for (let i = 1; i < 60; i++) S.sample(q, 'c', { x: 0, z: 0 }, f.lit + (t + i * 0.1) * 1000, { ease: 0 });
  assert.equal(q.fire.seq, w.fire.seq);
  assert.ok(near(q.fire.t, t + 5.9, 1e-3));
});

test('followers draw smooth motion through late updates and never score by themselves', () => {
  const host = camp(['a']);
  host.fire.inc.at = 1e9;
  const m = new Mirror();
  m.take(unpackFire(packFire(host.fire)));
  const c = m.fire.cones[0],
    x0 = c.x,
    me = { x: c.x + 0.4, z: c.z + 0.22, hx: -0.87, hz: -0.49, speed: 3.35 };
  let max = 0;
  for (let i = 0; i < 90; i++) {
    const px = m.fire.cones[0].x;
    m.step(1 / 60, [me], []);
    me.x += (me.hx * 3.35) / 60;
    me.z += (me.hz * 3.35) / 60;
    max = Math.max(max, Math.abs(m.fire.cones[0].x - px));
    if (i % 17 === 0) m.take(unpackFire(packFire(host.fire)), 0);
  }
  assert.ok(max < 0.4, 'no jumps: ' + max);
  assert.equal(m.fire.stats.cones, 0);
  assert.equal(m.fire.score, 0);
  assert.notEqual(m.fire.cones[0].x, x0);
});
