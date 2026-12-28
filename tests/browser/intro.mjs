// The explanation a new player gets before their first game: when it shows, what it leads to, and that it fits small screens.
import { launch, serve, ok, done, watch, title } from './lib.mjs';
const srv = await serve(),
  b = await launch(),
  open = async (name, viewport, touch = false) => {
    const c = await b.newContext({ viewport, hasTouch: touch, isMobile: touch }),
      p = watch(await c.newPage(), name, true);
    await p.goto(`http://127.0.0.1:${srv.port}/?q=cpu`);
    await title(p);
    await p.waitForFunction(() => !document.getElementById('go').disabled);
    return p;
  },
  shown = (p) => p.evaluate(() => !!document.getElementById('intro')?.open),
  phase = (p) => p.evaluate(() => ember.phase),
  playing = (p) =>
    p
      .waitForFunction(() => ember.phase === 'play', null, { timeout: 20000 })
      .then(
        () => true,
        () => false,
      ),
  press = (p, id) => p.evaluate((i) => document.getElementById(i)?.click(), id);

const p = await open('desktop', { width: 1100, height: 700 }),
  rev = srv.hearth.rev;
ok('the start screen waits for the player', !(await shown(p)));
await p.fill('#nick', 'Mira');
await p.press('#nick', 'Enter');
await p.waitForTimeout(400);
ok('a first game begins with the explanation', (await shown(p)) && (await phase(p)) === 'title');
ok('reading it does not tend the fire', srv.hearth.rev === rev);
await p.keyboard.press('Escape');
await p.waitForTimeout(200);
ok('closing it goes back without joining', !(await shown(p)) && (await phase(p)) === 'title' && srv.hearth.rev === rev);
await press(p, 'go');
await p.waitForTimeout(200);
ok('it is still there for someone who only closed it', await shown(p));
await press(p, 'introgo');
ok('its button joins the fire', (await playing(p)) && !(await shown(p)));
ok('the nickname survives', await p.evaluate(() => Object.values(ember.session.guests).some((g) => g.name === 'Mira')));
await press(p, 'leave');
await p.waitForFunction(() => ember.phase === 'title' && !document.getElementById('go').disabled);
await press(p, 'how');
await p.waitForTimeout(200);
ok('How to play opens it again', await shown(p));
await press(p, 'introgo');
await p.waitForTimeout(300);
ok('and there its button only closes it', !(await shown(p)) && (await phase(p)) === 'title');
await p.reload();
await title(p);
await p.waitForFunction(() => !document.getElementById('go').disabled);
await press(p, 'go');
ok('a returning player goes straight in', (await playing(p)) && !(await shown(p)));

for (const [name, w, h] of [
  ['phone upright', 390, 700],
  ['small phone upright', 320, 568],
  ['phone sideways', 844, 390],
  ['small phone sideways', 667, 375],
]) {
  const q = await open(name, { width: w, height: h }, true);
  await press(q, 'practice');
  await press(q, 'playscene');
  await q.waitForTimeout(300);
  ok(`${name}: practice explains itself too`, await shown(q));
  const fit = await q.evaluate(() => {
    const d = document.getElementById('intro'),
      r = document.getElementById('introgo')?.getBoundingClientRect();
    return r && { top: r.top, bottom: r.bottom, h: innerHeight, over: d.scrollWidth - d.clientWidth };
  });
  ok(
    `${name}: the button is in view and nothing is cut off sideways`,
    fit && fit.top > 0 && fit.bottom <= fit.h && fit.over <= 0,
    fit,
  );
  if (process.env.SHOTS) await q.screenshot({ path: `${process.env.SHOTS}/${name.replaceAll(' ', '-')}.png` });
  await press(q, 'introgo');
  ok(`${name}: and then starts`, await playing(q));
  await q.context().close();
}
await b.close();
await srv.stop();
done();
