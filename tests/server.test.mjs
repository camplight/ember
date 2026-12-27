import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { start } from '../server/server.mjs';
import { openStore } from '../server/store.mjs';
import { Hearth, publicId } from '../server/hearth.mjs';
import { unpackFire } from '../public/js/sim/pack.js';
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ember-')),
  post = async (p, b) =>
    (
      await fetch(`http://127.0.0.1:${p}/api/hearth`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(b),
      })
    ).json(),
  get = async (p) => (await fetch(`http://127.0.0.1:${p}/api/hearth`)).json(),
  A = 'session-aaaaaaa',
  B = 'session-bbbbbbb';

test('two guests share one fire; looking changes nothing; a restart keeps it', async () => {
  const d = dir();
  let s = await start({ port: 0, host: '127.0.0.1', data: d, quiet: true });
  assert.equal((await get(s.port)).info.status, 'none');
  assert.equal((await get(s.port)).info.next, 1);
  const a = await post(s.port, { op: 'join', key: A, name: 'Mira' }),
    b = await post(s.port, { op: 'join', key: B, name: 'Mira' });
  assert.notEqual(a.me, b.me);
  assert.equal(Object.keys(b.guests).length, 2);
  assert.equal(unpackFire(b.fire).seq, 1);
  assert.ok(!JSON.stringify(b).includes(A), 'session keys stay private');
  const m = await post(s.port, {
    op: 's',
    key: A,
    s: { x: 0.4, z: 0.1, hx: 1, hz: 0, fan: true, held: 100, flare: 800, ack: 0, t: 9e9, score: 5000, heat: 1, status: 'ended' },
  });
  const f = unpackFire(m.fire);
  assert.equal(f.score, 0);
  assert.ok(f.t < 5);
  const rev = s.hearth.rev;
  for (let i = 0; i < 5; i++) await get(s.port);
  assert.ok(s.hearth.rev - rev <= 2);
  await post(s.port, { op: 'leave', key: A });
  const last = await post(s.port, { op: 'leave', key: B });
  assert.equal(last.info.status, 'burning');
  assert.ok(!last.info.online);
  assert.ok(last.info.reserve > 17000);
  await s.stop();
  s = await start({ port: 0, host: '127.0.0.1', data: d, quiet: true });
  const back = await get(s.port);
  assert.equal(back.info.status, 'burning');
  assert.equal(back.info.seq, 1);
  assert.ok(back.info.reserve <= last.info.reserve);
  const again = await post(s.port, { op: 'join', key: A, name: 'Mira' });
  assert.equal(unpackFire(again.fire).seq, 1);
  await s.stop();
});

test('the server rejects junk and serves the game safely', async () => {
  const s = await start({ port: 0, host: '127.0.0.1', data: dir(), quiet: true }),
    u = `http://127.0.0.1:${s.port}`;
  assert.equal((await fetch(u + '/api/hearth', { method: 'POST', body: '{' })).status, 400);
  assert.equal((await fetch(u + '/api/hearth', { method: 'POST', body: JSON.stringify({ op: 'join', key: 'x' }) })).status, 400);
  assert.equal(
    (await fetch(u + '/api/hearth', { method: 'POST', body: 'x'.repeat(9000) }).catch(() => ({ status: 413 }))).status,
    413,
  );
  assert.equal((await fetch(u + '/')).status, 200);
  assert.equal((await fetch(u + '/js/sim/land.js')).headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.ok([403, 404].includes((await fetch(u + '/..%2f..%2fpackage.json')).status));
  await s.stop();
});

for (const kind of ['sqlite', 'file'])
  test(`${kind}: two processes racing to relight make one new fire`, async () => {
    const d = dir(),
      s1 = await openStore(d, kind),
      s2 = await openStore(d, kind),
      one = new Hearth(s1);
    let now = Date.now();
    one.join(A, 'A', now);
    one.world.fire.heat = 0.001;
    one.leave(A, now);
    now += 3600e3;
    const h1 = new Hearth(s1),
      h2 = new Hearth(s2);
    const a = h1.join(A, 'A', now),
      b = h2.join(B, 'B', now + 3);
    const fa = unpackFire(a.fire),
      fb = unpackFire(b.fire);
    assert.equal(fa.seq, 2);
    assert.equal(fb.seq, 2);
    assert.equal(fa.lit, fb.lit, 'the same run');
    assert.equal(Object.keys(b.guests).length, 2);
    assert.ok(Math.abs(fb.previous - 0.001 * 21600) < 1);
    assert.equal(h1.commit(now + 9), false, 'a stale revision cannot write');
    s1.close();
    s2.close();
  });

test('stale clients cannot advance time or claim one cone twice', async () => {
  const d = dir(),
    st = await openStore(d),
    h = new Hearth(st),
    t0 = Date.now();
  h.join(A, 'A', t0);
  const c = h.world.fire.cones[0],
    g = h.world.guests[publicId(A)];
  Object.assign(g, { x: c.x * 1.08, z: c.z * 1.08, tx: c.x * 1.08, tz: c.z * 1.08 });
  const rel = { n: 1, total: 900, c: 900, flare: 800, x: g.x, z: g.z };
  for (let i = 1; i < 60; i++) h.sample(A, { x: g.x, z: g.z, rel }, t0 + i * 50);
  assert.equal(h.world.fire.stats.cones, 1);
  const t = h.world.fire.t;
  h.sample(A, { x: 0, z: 0 }, t0 - 60000);
  assert.equal(h.world.fire.t, t);
  st.close();
});

test('new code on disk: the server saves the fire and ends, and the next one carries on', async () => {
  const home = dir();
  for (const d of ['server', 'public/js/sim'])
    fs.cpSync(fileURLToPath(new URL('../' + d, import.meta.url)), path.join(home, d), { recursive: true });
  fs.writeFileSync(path.join(home, 'package.json'), '{"type":"module"}');
  const run = () => {
    const c = spawn(process.execPath, ['--no-warnings', 'server/server.mjs'], {
      cwd: home,
      env: { ...process.env, PORT: '0', HOST: '127.0.0.1', EMBER_DATA: path.join(home, 'data'), EMBER_RELOAD: '0.15' },
    });
    return {
      c,
      port: new Promise((r) =>
        c.stdout.on('data', (b) => {
          const m = /localhost:(\d+)/.exec(String(b));
          if (m) r(Number(m[1]));
        }),
      ),
      end: new Promise((r) => c.on('exit', r)),
    };
  };
  const one = run();
  await post(await one.port, { op: 'join', key: A, name: 'Mira' });
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(one.c.exitCode, null, 'it keeps running while nothing changes');
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(path.join(home, 'public/js/sim/land.js'), later, later);
  assert.equal(await one.end, 0);
  const two = run(),
    { info } = await get(await two.port);
  assert.equal(info.status, 'burning');
  assert.equal(info.seq, 1);
  two.c.kill('SIGTERM');
  assert.equal(await two.end, 0);
});

test("the game can live in a folder of someone else's site", async () => {
  const s = await start({ port: 0, host: '127.0.0.1', data: dir(), quiet: true, base: '/ember/' }),
    u = `http://127.0.0.1:${s.port}`,
    r = await fetch(u + '/ember?q=cpu', { redirect: 'manual' });
  assert.equal(r.status, 308);
  assert.equal(r.headers.get('location'), '/ember/?q=cpu');
  for (const [p, type] of [
    ['/ember/', /html/],
    ['/ember/js/game.js', /javascript/],
    ['/ember/assets/still_pine.jpg', /jpeg/],
    ['/ember/api/hearth', /json/],
    ['/healthz', /json/],
  ]) {
    const q = await fetch(u + p);
    assert.equal(q.status, 200, p);
    assert.match(q.headers.get('content-type'), type, p);
    await q.arrayBuffer();
  }
  assert.equal((await fetch(u + '/embers/')).status, 404);
  assert.equal((await fetch(u + '/ember/../server/server.mjs')).status, 404);
  const html = await (await fetch(u + '/ember/')).text();
  assert.ok(!/(src|href)="\//.test(html), 'every address in the page is relative');
  await s.stop();
});
