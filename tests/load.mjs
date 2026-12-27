// Synthetic load: N clients at the real cadence over HTTP. `node tests/load.mjs 30 20` = 30 clients for 20 seconds.
// This measures one server process on this machine. It says nothing about 30 real phones on real networks.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { start } from '../server/server.mjs';
import { unpackFire } from '../public/js/sim/pack.js';
import { guide } from '../public/js/sim/guide.js';
const [N = 30, SECS = 20] = process.argv.slice(2).map(Number),
  s = await start({
    port: 0,
    host: '127.0.0.1',
    data: fs.mkdtempSync(path.join(os.tmpdir(), 'ember-load-')),
    quiet: true,
    seatsPerAddress: N,
    ratePerAddress: 1e6,
  }),
  agent = new http.Agent({ keepAlive: true, maxSockets: 200 }),
  lat = [],
  sizes = [];
let errors = 0;
const post = (b) =>
  new Promise((ok, no) => {
    const d = JSON.stringify(b),
      t = performance.now(),
      q = http.request(
        {
          host: '127.0.0.1',
          port: s.port,
          path: '/api/hearth',
          method: 'POST',
          agent,
          headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(d) },
        },
        (r) => {
          let n = 0,
            a = '';
          r.setEncoding('utf8');
          r.on('data', (c) => {
            a += c;
            n += c.length;
          });
          r.on('end', () => {
            lat.push(performance.now() - t);
            sizes.push(n);
            if (r.statusCode !== 200) {
              errors++;
              return no(new Error(r.statusCode));
            }
            ok(JSON.parse(a));
          });
        },
      );
    q.on('error', no);
    q.end(d);
  });
const t0 = performance.now(),
  cpu0 = process.cpuUsage();
let live = 0,
  peak = 0;
const client = async (i) => {
  const key = `load-client-${String(i).padStart(4, '0')}`;
  let r = await post({ op: 'join', key, name: `Guest ${i}` }),
    x = 0,
    z = 0.3,
    held = 0,
    last = performance.now();
  const me = r.me;
  live++;
  peak = Math.max(peak, live);
  while (performance.now() - t0 < SECS * 1000) {
    const f = unpackFire(r.fire),
      now = performance.now(),
      dt = (now - last) / 1000;
    last = now;
    let fan = false;
    if (f?.status === 'burning' && r.guests[me]) {
      const g = { id: me, x, z, warmth: r.guests[me][8], out: r.guests[me][9], carry: !!r.guests[me][11] },
        h = guide(f, g, {}),
        a = h.stand || h.push || h,
        dx = (a.x ?? 0) + Math.sin(i * 2.4) * 0.25 - x,
        dz = (a.z ?? 0) + Math.cos(i * 2.4) * 0.25 - z,
        l = Math.hypot(dx, dz) || 1,
        m = Math.min(l, 3.35 * dt);
      x += (dx / l) * m;
      z += (dz / l) * m;
      fan = !!h.log;
    }
    held = fan ? held + dt * 1000 : 0;
    try {
      r = await post({ op: 's', key, s: { x, z, hx: 0, hz: -1, fan, held: held % 1680, flare: 800, ack: 99, rekindle: true } });
      if (!r.fire) r = await post({ op: 'join', key, name: `Guest ${i}` });
    } catch {
      errors++;
    }
    await new Promise((q) => setTimeout(q, fan ? 110 : 260));
  }
  await post({ op: 'leave', key }).catch(() => {});
};
await Promise.all(Array.from({ length: N }, (_, i) => new Promise((r) => setTimeout(r, i * 30)).then(() => client(i))));
const secs = (performance.now() - t0) / 1000,
  cpu = process.cpuUsage(cpu0),
  q = (p) => lat.sort((a, b) => a - b)[Math.floor(lat.length * p)].toFixed(1),
  f = s.hearth.world.fire;
console.log(
  `${N} clients for ${secs.toFixed(0)} s: ${(lat.length / secs).toFixed(0)} requests/s, answer time p50 ${q(0.5)} ms, p95 ${q(0.95)} ms, p99 ${q(0.99)} ms, largest reply ${(Math.max(...sizes) / 1024).toFixed(1)} KB, errors ${errors}, CPU ${((cpu.user + cpu.system) / 1e4 / secs).toFixed(0)}% of one core (clients included), peak guests ${peak}, splits ${f.splits}, fire ${f.status} at ${f.t.toFixed(0)} s`,
);
agent.destroy();
await s.stop();
