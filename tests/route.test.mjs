import test from 'node:test';
import assert from 'node:assert/strict';
import { S, L } from './helpers.mjs';
import { packFire, unpackFire } from '../public/js/sim/pack.js';
import { Hearth } from '../server/hearth.mjs';
const route = (offset) => Array.from({ length: 10 }, (_, i) => L.sceneIndex(i * L.SCENE_SECONDS + 1, offset)),
  /** One world, relit `n` times. */
  relight = (n) => {
    const w = S.emptyWorld(),
      fires = [];
    for (let i = 0; i < n; i++) {
      S.join(w, { id: 'a', name: 'a', offset: null, seed: (i * 2654435761 + 99) >>> 0 }, i * 1e8);
      fires.push(w.fire);
      S.settle(w, i * 1e8 + 9e7); // long after it went out
      assert.equal(w.fire.status, 'ended');
    }
    return fires;
  };

test('new fires start anywhere, about equally often, and take different routes', () => {
  const fires = relight(1000),
    starts = Array(10).fill(0);
  for (const f of fires) starts[L.sceneIndex(0, f.offset)]++;
  assert.ok(Math.min(...starts) > 60 && Math.max(...starts) < 145, starts.join());
  assert.ok(new Set(fires.map((f) => route(f.offset).join())).size >= 35);
});

test('a new fire never starts where the last one started or went out', () => {
  const fires = relight(400);
  for (let i = 1; i < fires.length; i++) {
    const s = L.sceneIndex(0, fires[i].offset);
    assert.notEqual(s, L.sceneIndex(0, fires[i - 1].offset));
    assert.notEqual(s, fires[i - 1].outcome.scene);
  }
});

test('every route visits all ten places before one comes back', () => {
  for (let o = 0; o < L.ROUTES; o++) {
    assert.equal(new Set(route(o)).size, 10, `route ${o}`);
    assert.equal(L.sceneIndex(L.SCENE_SECONDS * 10 + 1, o), L.sceneIndex(1, o));
  }
});

test('everyone around the fire follows the same route', () => {
  for (const f of relight(40)) assert.deepEqual(route(unpackFire(packFire(f)).offset), route(f.offset));
});

test('the server lights its fires in different places', () => {
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    const h = new Hearth({ load: () => ({ rev: 0, world: null }), commit: () => 1 });
    h.join('session-aaaaaaa', 'Mira', 1000);
    seen.add(h.world.fire.scene);
  }
  assert.ok(seen.size > 5, [...seen].join());
});
