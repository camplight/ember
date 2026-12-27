// The sky clock: a pure function of the fire's age, so everyone around one fire sees the same sunrise.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../public/js/sim/land.js';

test('a fire is lit at night, sees first light after four minutes and the sun after eight', () => {
  assert.equal(L.skyAt(0).light, 0);
  assert.equal(L.skyAt(239).part, 'night');
  assert.equal(L.skyAt(241).part, 'dawn');
  assert.ok(L.skyAt(360).light > 0.1 && L.skyAt(360).light < 0.4);
  assert.ok(L.skyAt(479).alt < 0);
  assert.ok(L.skyAt(481).alt > 0);
  assert.equal(L.skyAt(479).sunrises, 0);
  assert.equal(L.skyAt(480).sunrises, 1);
  assert.ok(L.skyAt(600).light > 0.999);
});
test('the light never jumps, and the sun is never out at night', () => {
  let last = L.skyAt(0);
  for (let t = 0; t <= L.DAY_SECONDS * 2 + 10; t += 0.5) {
    const s = L.skyAt(t);
    assert.ok(s.light >= 0 && s.light <= 1);
    assert.ok(Math.abs(s.light - last.light) < 0.011, `light at ${t}`);
    assert.ok(Math.abs(s.alt - last.alt) < 0.05 || t % L.DAY_SECONDS === 0, `sun at ${t}`);
    if (s.light === 0) assert.ok(s.alt < -2.5);
    if (s.up) assert.ok(s.light > 0.3);
    last = s;
  }
});
test('the countdown is right all the way, across nights', () => {
  for (const t of [0, 100, 479.5, 480, 700, 900, 1259, 1260, 1500, 5000]) {
    const s = L.skyAt(t),
      at = t + s.next;
    assert.ok(L.skyAt(at - 0.01).alt < 0 && L.skyAt(at + 0.01).alt > 0, `next sunrise from ${t}`);
    assert.equal(L.skyAt(at + 0.01).sunrises, s.sunrises + 1);
  }
});
test('the dial only runs forward and starts again at sunrise and sunset', () => {
  let last = L.skyAt(0);
  for (let t = 1; t < L.DAY_SECONDS * 3; t++) {
    const s = L.skyAt(t);
    assert.ok(s.q >= 0 && s.q <= 1);
    if (s.up === last.up) assert.ok(s.q > last.q, `dial at ${t}`);
    last = s;
  }
});
test('the sun never rises on top of a scene change, and every scene gets its turn', () => {
  const seen = new Set();
  for (let d = 0; d < 10; d++) {
    const t = d * L.DAY_SECONDS + L.SUNRISE;
    assert.ok(L.sceneLeft(t) >= 45 && L.SCENE_SECONDS - L.sceneLeft(t) >= 45);
    seen.add(L.sceneAt(t).id);
  }
  assert.equal(seen.size, 10);
});
