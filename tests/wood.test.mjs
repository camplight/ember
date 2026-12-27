import test from 'node:test';
import assert from 'node:assert/strict';
import { S, L, camp, hold, put, near, noDrops } from './helpers.mjs';
const at = (l) => S.seamOf(l),
  one = (o, ids = ['a'], opt = {}) => noDrops(camp(ids, { logs: [o], heat: 0.9, ...opt }));

test('opening: 84% heat, two pine and one wet oak, first new log near six seconds', () => {
  const w = camp();
  assert.equal(w.fire.heat, 0.84);
  assert.deepEqual(
    w.fire.logs.map((l) => l.wood),
    ['pine', 'pine', 'wet'],
  );
  let t = null;
  hold(w, { a: { x: 0, z: 0 } }, 8, {
    each: (q) => {
      if (t == null && q.fire.logs.length > 3) t = q.fire.t;
    },
  });
  assert.ok(t >= 5.9 && t <= 6.2, String(t));
});

test('solo burn rate is 0.232 per second in fair air, and wind of the Fan helps', () => {
  const w = one({});
  const p = at(w.fire.logs[0]);
  hold(w, { a: p }, 2);
  assert.ok(near(w.fire.logs[0].burn, 0.464, 0.02));
  const v = one({});
  hold(v, { a: { ...at(v.fire.logs[0]), fan: true } }, 2);
  assert.ok(v.fire.logs[0]?.burn > 0.75 || !v.fire.logs.length);
});

test('crowds burn faster up to the cap', () => {
  const run = (n) => {
    const ids = Array.from({ length: n }, (_, i) => 'g' + i),
      w = one({}, ids),
      p = at(w.fire.logs[0]);
    hold(w, Object.fromEntries(ids.map((i) => [i, p])), 1);
    return w.fire.logs[0]?.burn ?? 1;
  };
  const a = run(1),
    b = run(2),
    c = run(6),
    d = run(12);
  assert.ok(near(b, 0.422, 0.03));
  assert.ok(a < b && b < c);
  assert.ok(near(c, 0.71, 0.04) && near(d, 0.71, 0.04));
});

test('wet oak: first end to 42%, then the far end inside four seconds', () => {
  const w = one({ wood: 'wet' }),
    l = () => w.fire.logs[0];
  hold(w, { a: { ...at(l()), fan: true } }, 6, { each: () => !l()?.stage });
  assert.equal(l().stage, 1);
  assert.ok(Math.hypot(at(l()).x - L.alongLog(0, -0.65).x, at(l()).z - L.alongLog(0, -0.65).z) < 1e-9);
  const far = at(l());
  hold(w, { a: { ...far, fan: true } }, 4, { each: () => w.fire.logs.length > 0 });
  assert.equal(w.fire.logs.length, 0);
  assert.equal(w.fire.stats.logs, 1);
});
test('wet oak: missing the window resets progress to 18%', () => {
  const w = one({ wood: 'wet', burn: 0.41 });
  hold(w, { a: at(w.fire.logs[0]) }, 0.2);
  assert.equal(w.fire.logs[0].stage, 1);
  hold(w, { a: { x: 0, z: 3 } }, 4.0);
  assert.equal(w.fire.logs[0].stage, 0);
  assert.ok(near(w.fire.logs[0].burn, 0.18, 0.01));
});
test('wet oak: a teammate waiting at the far end adds 27 points', () => {
  const run = (mate) => {
    const w = one({ wood: 'wet', burn: 0.41 }, ['a', 'b']);
    hold(w, { a: at(w.fire.logs[0]), b: mate ? L.alongLog(0, -0.65) : { x: 3, z: 0 } }, 0.1);
    return w.fire.logs[0].burn;
  };
  assert.ok(run(true) - run(false) > 0.24);
});

test('hollow opens from its end, then finishes in the middle', () => {
  const w = one({ wood: 'hollow' }),
    end = L.alongLog(0, 1.01),
    mid = L.alongLog(0, 0);
  hold(w, { a: mid }, 1);
  assert.equal(w.fire.logs[0].burn, 0);
  hold(w, { a: end }, 1.2);
  assert.ok(w.fire.logs[0].burn >= 0.24);
  assert.ok(Math.hypot(at(w.fire.logs[0]).x - mid.x, at(w.fire.logs[0]).z - mid.z) < 1e-9);
});

test('resin throws a coal only when it is fanned hard at the break', () => {
  const run = (fan) => {
    const w = one({ wood: 'resin', burn: 0.7 }, ['a'], { offset: 3 });
    w.fire.seed = 1;
    hold(w, { a: { ...at(w.fire.logs[0]), fan } }, 4, { each: () => w.fire.logs.length > 0 });
    return w.fire.tasks.length;
  };
  assert.equal(run(true), 1);
  assert.equal(run(false), 0);
});

test('frozen bark thaws before anything burns', () => {
  const w = one({ frost: 1 }, ['a'], { offset: 1 });
  hold(w, { a: at(w.fire.logs[0]) }, 1);
  assert.equal(w.fire.logs[0].burn, 0);
  assert.ok(near(w.fire.logs[0].frost, 0.45, 0.03));
  hold(w, { a: at(w.fire.logs[0]) }, 1.2);
  assert.equal(w.fire.logs[0].frost, 0);
  assert.ok(w.fire.logs[0].burn > 0);
});

test('a split pays 100 times the chain and restores 11.2 points for a solo flame', () => {
  const w = noDrops(camp(['a'], { logs: [{ burn: 0.999 }, { burn: 0.999 }, { burn: 0 }], heat: 0.5 }));
  hold(w, { a: at(w.fire.logs[0]) }, 0.05);
  assert.equal(w.fire.score, 100);
  assert.ok(near(w.fire.heat, 0.612, 0.004));
  hold(w, { a: at(w.fire.logs[0]) }, 0.05);
  assert.equal(w.fire.score, 300);
  assert.equal(w.fire.chain.n, 2);
});
test('the chain resets after 5.5 seconds and stops at five', () => {
  const w = noDrops(camp(['a'], { logs: Array.from({ length: 5 }, () => ({ burn: 0.99 })), heat: 0.9 }));
  w.fire.chain = { n: 5, at: w.fire.t };
  hold(w, { a: at(w.fire.logs[0]) }, 0.1);
  assert.equal(w.fire.chain.n, 5);
  hold(w, { a: { x: 3, z: 0 } }, 5.7);
  w.fire.logs[0].burn = 0.99;
  hold(w, { a: at(w.fire.logs[0]) }, 0.1);
  assert.equal(w.fire.chain.n, 1);
});
test('working together on a joint adds 50', () => {
  const w = one({ burn: 0.5 }, ['a', 'b']),
    p = at(w.fire.logs[0]);
  hold(w, { a: p, b: p }, 3, { each: () => w.fire.logs.length > 0 });
  assert.equal(w.fire.score, 150);
});

test('Rush: three seconds to land 32 points, once per log', () => {
  const start = () => {
    const w = noDrops(camp(['a', 'b'], { logs: [{ burn: 0.999 }, {}], heat: 0.8 })),
      p = at(w.fire.logs[0]);
    hold(w, { a: p, b: p }, 0.1);
    assert.ok(w.guests.a.carry && w.guests.b.carry);
    return w;
  };
  const w = start(),
    l = w.fire.logs[0],
    p = at(l);
  hold(w, { a: { x: 0, z: 2.5 }, b: { x: 0, z: 2.5 } }, 1.0);
  put(w, 'a', p.x, p.z);
  put(w, 'b', p.x, p.z);
  const b0 = l.burn;
  hold(w, { a: p, b: p }, 0.05);
  assert.ok(l.rushed);
  assert.ok(l.burn - b0 < 0.36 && l.burn - b0 > 0.31, String(l.burn - b0));
  assert.equal([w.guests.a.carry, w.guests.b.carry].filter(Boolean).length, 1);
  const late = start(),
    q = late.fire.logs[0];
  hold(late, { a: { x: 0, z: 2.5 }, b: { x: 0, z: 2.5 } }, 3.05);
  hold(late, { a: at(q) }, 0.05);
  assert.ok(!q.rushed);
});

test('new wood ignores heat for its first 0.65 s', () => {
  const w = one({});
  w.fire.logs[0].at = w.fire.t;
  const p = at(w.fire.logs[0]);
  hold(w, { a: p }, 0.6);
  assert.equal(w.fire.logs[0].burn, 0);
  hold(w, { a: p }, 0.4);
  assert.ok(w.fire.logs[0].burn > 0);
});

test('six logs smother in ten seconds, and any split clears it', () => {
  const mk = () => noDrops(camp(['a'], { logs: Array.from({ length: 6 }, (_, i) => ({ burn: i ? 0 : 0.9 })), heat: 1 }));
  const w = mk();
  hold(w, { a: { x: 3, z: 0 } }, 12);
  assert.equal(w.fire.outcome.cause, 'smothered');
  assert.ok(near(w.fire.outcome.duration, 10.05, 0.06));
  const v = mk();
  hold(v, { a: { x: 3, z: 0 } }, 6);
  assert.ok(v.fire.smother);
  hold(v, { a: at(v.fire.logs[0]) }, 1.5, { each: () => v.fire.logs.length > 5 });
  assert.equal(v.fire.smother, null);
  assert.equal(v.fire.status, 'burning');
});
