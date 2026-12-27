// Two thumbs, cancelled touches, near misses, interruptions and the keyboard, in a phone-sized page.
import { launch, serve, ok, done, watch, title, settled } from './lib.mjs';
const srv = await serve(),
  b = await launch(),
  ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }),
  p = watch(await ctx.newPage(), 'input');
await p.goto(`http://127.0.0.1:${srv.port}/?q=cpu`);
await title(p);
await p.waitForTimeout(400);
await p.tap('#practice');
await p.waitForTimeout(200);
await p.tap('#playscene');
await p.waitForTimeout(2300);
await settled(p, '#stick');
await settled(p, '#fan');
// Pointer events with their own ids, sent where a browser sends them: to the element under the finger, then to whichever element captured that pointer.
await p.evaluate(() => {
  const cap = new Map();
  window.__pt = (type, id, x, y) => {
    const el = type === 'pointerdown' ? document.elementFromPoint(x, y) : cap.get(id);
    if (!el) return;
    const to = type === 'pointerdown' ? el.closest('#stick,#fan,#fanzone,#scene,button') || el : el;
    if (type === 'pointerdown') cap.set(id, to);
    to.dispatchEvent(
      new PointerEvent(type, {
        pointerId: id,
        clientX: x,
        clientY: y,
        bubbles: true,
        cancelable: true,
        pointerType: 'touch',
        isPrimary: id === 1,
      }),
    );
    if (type === 'pointerup' || type === 'pointercancel') {
      cap.delete(id);
      to.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: id, bubbles: true, pointerType: 'touch' }));
    }
  };
});
const pts = new Map(),
  box = async (q) => {
    const r = await p.locator(q).boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  },
  ev = (t, id) => p.evaluate(([t, id, x, y]) => window.__pt(t, id, x, y), [t, id, ...pts.get(id)]),
  down = async (id, x, y) => {
    pts.set(id, [x, y]);
    await ev('pointerdown', id);
  },
  move = async (id, x, y) => {
    pts.set(id, [x, y]);
    await ev('pointermove', id);
  },
  up = async (id) => {
    await ev('pointerup', id);
    pts.delete(id);
  };
const st = () =>
    p.evaluate(() => ({
      x: +ember.inp.x.toFixed(2),
      y: +ember.inp.y.toFixed(2),
      fan: ember.inp.fan != null,
      rel: ember.me.rel,
      yaw: +ember.stage.yaw.toFixed(3),
      scroll: scrollX + scrollY,
      phase: ember.phase,
    })),
  [sx, sy] = await box('#stick'),
  [fx, fy] = await box('#fan');
let s;
await down(1, sx, sy);
await move(1, sx + 40, sy);
s = await st();
ok('the stick steers', s.x > 0.8 && Math.abs(s.y) < 0.05, s);
await down(2, fx, fy);
await p.waitForTimeout(60);
s = await st();
ok('Fan starts while steering', s.fan && s.x > 0.8, s);
const r0 = s.rel;
await up(1);
s = await st();
ok('lifting the stick leaves Fan held', s.fan && s.x === 0 && s.rel === r0, s);
await p.waitForTimeout(150);
await up(2);
s = await st();
ok('lifting Fan releases one pulse', !s.fan && s.rel === r0 + 1, s);
await down(1, sx, sy);
await move(1, sx, sy - 40);
await down(2, fx, fy);
await p.waitForTimeout(300);
await up(2);
s = await st();
ok('lifting Fan first leaves the stick', !s.fan && s.y > 0.8 && s.rel === r0 + 2, s);
await move(1, sx + 300, sy - 200);
s = await st();
ok('the thumb may leave the stick', Math.hypot(s.x, s.y) > 0.95, s);
const y0 = s.yaw;
await down(3, 420, 150);
await move(3, 500, 170);
await p.waitForTimeout(40);
s = await st();
ok('dragging the scenery only turns the camera', s.yaw !== y0 && Math.hypot(s.x, s.y) > 0.95 && !s.fan && s.rel === r0 + 2, s);
await up(3);
await up(1);
s = await st();
ok('everything lets go', s.x === 0 && s.y === 0 && !s.fan, s);
const y1 = s.yaw;
await down(4, fx - 62, fy - 46);
await move(4, fx - 70, fy - 60);
await p.waitForTimeout(120);
await up(4);
s = await st();
ok('a near miss beside Fan does nothing', s.rel === r0 + 2 && s.yaw === y1 && !s.fan, s);
await down(5, fx, fy);
await p.waitForTimeout(200);
await move(5, fx - 260, fy - 120);
s = await st();
ok('the thumb may slide off Fan and keep holding', s.fan, s);
await ev('pointercancel', 5);
pts.delete(5);
await p.waitForTimeout(60);
s = await st();
ok('a cancelled touch makes no pulse', !s.fan && s.rel === r0 + 2, s);
await down(1, sx, sy);
await move(1, sx - 40, sy);
await down(2, fx, fy);
await p.waitForTimeout(120);
await p.evaluate(() => dispatchEvent(new Event('blur')));
s = await st();
ok('losing focus clears both thumbs without a pulse', !s.fan && s.x === 0 && s.rel === r0 + 2, s);
await up(1);
await up(2);
s = await st();
ok('late lifts after an interruption do nothing', s.rel === r0 + 2 && !s.fan, s);
for (const v of [true, false]) {
  await p.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { value: h, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, v);
  await p.waitForTimeout(250);
}
s = await st();
ok('coming back to the tab replays nothing', s.rel === r0 + 2 && !s.fan && s.phase === 'play' && s.scroll === 0, s);
for (let i = 0; i < 7; i++) await p.keyboard.down('Space');
s = await st();
ok('a held, repeating Space is one press', s.fan, s);
await p.waitForTimeout(200);
await p.keyboard.up('Space');
s = await st();
ok('Space releases once', !s.fan && s.rel === r0 + 3, s);
await p.keyboard.down('KeyW');
await p.keyboard.down('KeyD');
await p.waitForTimeout(500);
const v = await p.evaluate(() => Math.hypot(ember.me.vx, ember.me.vz));
ok('diagonal keys are no faster than one', v < 3.6 && v > 2.4, v);
await p.keyboard.up('KeyW');
await p.keyboard.up('KeyD');
await p.keyboard.press('h');
ok('H hides the controls', await p.evaluate(() => document.body.classList.contains('quiet')));
await p.touchscreen.tap(420, 150);
await p.touchscreen.tap(421, 151);
await p.waitForTimeout(80);
ok('a double tap brings them back', !(await p.evaluate(() => document.body.classList.contains('quiet'))));
await b.close();
await srv.stop();
done();
