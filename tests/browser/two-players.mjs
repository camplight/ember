// Two real browsers around one server: names, shared numbers, leaving, expiry and a simultaneous relight.
import { launch, serve, ok, done, watch, title } from './lib.mjs';
const srv = await serve(),
  b = await launch(),
  open = async (n) => {
    const c = await b.newContext({ viewport: { width: 900, height: 506 } }),
      p = watch(await c.newPage(), n);
    await p.goto(`http://127.0.0.1:${srv.port}/?q=cpu`);
    await title(p);
    return p;
  },
  A = await open('A'),
  B = await open('B');
const txt = (p, id) => p.evaluate((i) => document.getElementById(i).textContent, id),
  join = async (p, n) => {
    await p.fill('#nick', n);
    await p.waitForFunction(() => !document.getElementById('go').disabled);
    await p.click('#go');
    await p.waitForFunction(() => ember.phase === 'play' && document.body.dataset.phase === 'play', null, { timeout: 15000 });
  },
  st = (p) =>
    p.evaluate(() => {
      const s = ember.session,
        f = s.fire;
      return {
        t: f.t,
        seq: f.seq,
        score: f.score,
        logs: f.logs.map((l) => l.id).join(),
        n: Object.keys(s.guests).length,
        tags: [...document.querySelectorAll('#tags span')].map((e) => e.textContent).sort(),
      };
    });
ok(
  'a first visitor sees fire #01 waiting',
  /Fire #01 is waiting/.test(await txt(A, 'live')) && /No previous fire yet/.test(await txt(A, 'prev')),
);
const looks = srv.hearth.rev;
await A.reload();
await title(A);
ok('looking and refreshing write nothing', srv.hearth.rev === looks);
await join(A, 'Mira');
await B.waitForFunction(
  () =>
    /Fire #01/.test(document.getElementById('live').textContent) && /tending/.test(document.getElementById('left').textContent),
  null,
  { timeout: 9000 },
);
ok('the second visitor sees the burning fire and who tends it', /One flame is tending it now/.test(await txt(B, 'left')));
await join(B, 'Mira');
await A.waitForTimeout(1200);
const same = (x, y) => Math.abs(x.t - y.t) < 0.5 && x.seq === y.seq && x.logs === y.logs && x.score === y.score,
  agree = async () => {
    let x, y;
    for (let i = 0; i < 12; i++) {
      [x, y] = await Promise.all([st(A), st(B)]);
      if (same(x, y)) break;
      await A.waitForTimeout(150);
    }
    return [x, y];
  }; // a sample may be a quarter of a second old
let [a, c] = await agree();
ok('both share one age, pile and score', same(a, c), [a, c]);
ok('duplicate names are told apart on both screens', a.tags.join() === 'Mira,Mira 2' && c.tags.join() === a.tags.join(), [
  a.tags,
  c.tags,
]);
await A.keyboard.press('h');
ok(
  'names stay readable in quiet mode',
  await A.waitForFunction(
    () => {
      const e = document.querySelector('#tags span');
      return !!e && getComputedStyle(e).opacity > 0.4 && getComputedStyle(document.getElementById('hud')).opacity < 0.7;
    },
    null,
    { timeout: 10000 },
  ).then(
    () => true,
    () => false,
  ),
);
await A.keyboard.press('h');
await A.keyboard.down('KeyW');
await A.waitForTimeout(480);
await A.keyboard.up('KeyW');
await A.keyboard.down('Space');
await A.waitForTimeout(4600);
await A.keyboard.up('Space');
await A.waitForTimeout(500);
[a, c] = await agree();
ok('a split counts once for everyone', a.score > 0 && a.score === c.score, [a, c]);
await A.click('#leave');
await B.waitForFunction(() => /\d+h/.test(document.getElementById('leave').textContent), null, { timeout: 10000 }).catch(
  () => {},
); // slow machines draw late
ok('the last player sees what they would leave', /Leave\d+h \d+m/.test(await txt(B, 'leave')), await txt(B, 'leave'));
await B.click('#leave');
await B.waitForTimeout(3200);
ok(
  'an empty fire counts down on the welcome screen',
  /Nobody is tending it. \d:\d\d:\d\d of heat left/.test(await txt(B, 'left')),
  await txt(B, 'left'),
);
srv.hearth.world.fire.empty.heat = 0.00005;
await B.waitForTimeout(3600);
ok(
  'it goes out at its deadline',
  /Next fire #02/.test(await txt(B, 'live')) &&
    /Fire #01 lasted/.test(await txt(B, 'left')) &&
    /Start a new fire/.test(await txt(B, 'go')),
  await txt(B, 'live'),
);
await A.waitForTimeout(2600);
await Promise.all([join(A, 'Mira'), join(B, 'Tom')]);
await A.waitForTimeout(900);
a = await st(A);
c = await st(B);
ok(
  'two people relighting at once share one new fire',
  a.seq === 2 && c.seq === 2 && a.n === 2 && c.n === 2 && srv.hearth.world.fire.seq === 2,
  [a, c],
);
await b.close();
await srv.stop();
done();
