import test from 'node:test';
import assert from 'node:assert/strict';
import { S, L, camp, near } from './helpers.mjs';
const H = 3600e3,
  day = Date.UTC(2026, 0, 5, 10, 0, 0);

test('reserve table: heat at departure sets the unattended time', () => {
  for (const [h, s] of [
    [1, 21600],
    [0.84, 18144],
    [0.75, 16200],
    [0.5, 10800],
    [0.25, 5400],
    [0, 0],
  ]) {
    const w = camp();
    w.fire.heat = h;
    assert.ok(near(S.reserveSeconds(w.fire), s, 1e-6));
  }
  assert.equal(L.reserveText(16200), '4h 30m');
  assert.equal(L.clock(0.24 * 21600), '1:26:24');
});

test('worked example: lit 10:00, left 10:03 at 75%, resumed 13:03, or expired 14:33', () => {
  const lit = () => {
    const w = S.emptyWorld();
    S.join(w, { id: 'a', name: 'A', seed: 1 }, day);
    w.fire.seq = 7;
    w.fire.inc.at = 1e9;
    w.fire.t = 180;
    w.guests.a.seen = 180;
    w.fire.heat = 0.75;
    S.leave(w, 'a', day + 180e3);
    return w;
  };
  const a = lit();
  assert.ok(near(S.reserveSeconds(a.fire), 16200, 0.01));
  const v = S.peek(a, day + 3 * H + 180e3);
  assert.equal(v.status, 'burning');
  assert.ok(near(v.heat, 0.25, 1e-6));
  assert.equal(L.clock(v.t), '3:03:00');
  S.join(a, { id: 'b', name: 'B' }, day + 3 * H + 180e3);
  assert.equal(a.fire.seq, 7);
  assert.ok(near(a.fire.heat, 0.25, 1e-6));
  assert.ok(near(a.fire.t, 3 * 3600 + 180, 0.01));
  const b = lit();
  const e = S.peek(b, day + 8 * H);
  assert.equal(e.status, 'ended');
  assert.ok(near(e.duration, 4 * 3600 + 33 * 60, 0.01));
  assert.equal(e.next, 8);
  S.join(b, { id: 'c', name: 'C' }, day + 8 * H);
  assert.equal(b.fire.seq, 8);
  assert.ok(near(b.fire.previous, 16380, 0.01));
  assert.ok(near(b.fire.best, 16380, 0.01));
  assert.equal(b.fire.t, 0);
});

test('looking never tends: repeated checks add nothing and match one late check', () => {
  const w = camp();
  w.fire.heat = 0.6;
  S.leave(w, 'a', 0);
  const before = JSON.stringify(w);
  for (let m = 1; m < 200; m++) S.peek(w, m * 60e3);
  assert.equal(JSON.stringify(w), before);
  const step = structuredClone(w);
  for (let m = 1; m <= 180; m++) S.settle(step, m * 60e3);
  const jump = structuredClone(w);
  S.settle(jump, 180 * 60e3);
  assert.ok(near(step.fire.heat, jump.fire.heat, 1e-9));
  S.settle(step, 40 * H);
  S.settle(jump, 40 * H);
  assert.equal(step.fire.outcome.duration, jump.fire.outcome.duration);
  assert.ok(near(jump.fire.outcome.duration, 0.6 * 21600, 1e-6));
});

test('a returning visitor cannot mint reserve by joining and leaving', () => {
  const w = camp();
  w.fire.heat = 0.5;
  S.leave(w, 'a', 0);
  for (let i = 1; i <= 20; i++) {
    S.join(w, { id: 'a', name: 'a' }, i * 1000);
    S.leave(w, 'a', i * 1000 + 10);
  }
  assert.ok(w.fire.heat < 0.5);
});

test('six logs: leaving with four seconds left means four seconds', () => {
  const w = camp(['a'], { logs: Array.from({ length: 6 }, () => ({})), heat: 1 });
  const f = w.fire;
  f.drops.left = 1e9;
  S.settle(w, 100);
  f.smother = f.t + 4;
  S.leave(w, 'a', f.lit + f.t * 1000);
  const t = f.t;
  assert.ok(near(S.reserveSeconds(f), 4, 1e-6));
  const e = S.peek(w, f.lit + (t + 60) * 1000);
  assert.equal(e.status, 'ended');
  assert.equal(e.cause, 'smothered');
  assert.ok(near(e.duration, t + 4, 1e-6));
});

test('closing a tab releases the player 2.4 s after the last sample', () => {
  const w = camp(['a', 'b']);
  S.sample(w, 'a', { x: 0, z: 0 }, 1000, { ease: 0 });
  S.sample(w, 'b', { x: 0, z: 0 }, 1000, { ease: 0 });
  S.sample(w, 'b', { x: 0, z: 0 }, 3000, { ease: 0 });
  assert.deepEqual(Object.keys(w.guests), ['a', 'b']);
  S.sample(w, 'b', { x: 0, z: 0 }, 3500, { ease: 0 });
  assert.deepEqual(Object.keys(w.guests), ['b']);
  S.settle(w, 9000);
  assert.equal(Object.keys(w.guests).length, 0);
  assert.ok(near(w.fire.empty.t, 5.9, 1e-6));
});

test('absence keeps pile and score, drops tasks without penalty, cools burns, adds no wood', () => {
  const w = camp(['a'], { quietJobs: false });
  const f = w.fire;
  f.logs[0].burn = 0.5;
  f.score = 777;
  S.settle(w, 1000);
  f.tasks.push({ id: 5, kind: 'ice', at: 0, on: 0, due: 30, x: 2, z: 0, vx: 0, vz: 0, p: 0 });
  const heat = f.heat,
    ash = f.ash,
    n = f.logs.length;
  S.leave(w, 'a', 1000);
  S.settle(w, 21000);
  assert.equal(f.tasks.length, 0);
  assert.equal(f.score, 777);
  assert.equal(f.logs.length, n);
  assert.equal(f.ash, ash);
  assert.ok(near(f.heat, heat - 20 / 21600, 1e-6));
  assert.ok(f.logs[0].burn < 0.5 && f.logs[0].burn > 0.25);
});

test('welcome facts: first fire is #01 and unknown durations stay blank', () => {
  const p = S.peek(S.emptyWorld(), 0);
  assert.deepEqual(p, { status: 'none', next: 1, previous: null, best: null });
  const w = camp();
  assert.equal(w.fire.seq, 1);
  assert.equal(w.fire.previous, null);
  assert.equal(L.clock(59 * 60 + 59), '59:59');
  assert.equal(L.clock(4028), '1:07:08');
  assert.equal(L.clock(26 * 3600), '26:00:00');
});
