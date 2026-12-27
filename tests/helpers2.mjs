import { spawn as sp } from '../public/js/sim/events.js';
import * as L from '../public/js/sim/land.js';
export const spawn = (f, g, k) => sp(f, g, k);
export const capacityCheck = (assert) => {
  for (const s of L.SCENES) {
    assert.equal(s.weather.length, 3);
    assert.ok(s.deck.length >= 3);
    assert.ok(s.rule.length < 90);
  }
  assert.equal(L.SCENES.length, 10);
};
