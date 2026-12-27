// server.mjs — static files and /api/hearth. No dependencies: `node server/server.mjs`.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { openStore } from './store.mjs';
import { Hearth, publicId } from './hearth.mjs';
import { addressOf, bucket } from './limits.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.bin': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
};

/** The game loads nothing from anywhere else, so the browser may refuse everything that is not ours. */
const GUARD = {
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' data: blob:; media-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",
  'referrer-policy': 'same-origin',
};

export async function start({
  port = 8080,
  host = '0.0.0.0',
  data = path.join(process.cwd(), 'data'),
  store = null,
  clock = Date.now,
  quiet = false,
  base = '',
  seatsPerAddress = Number(process.env.EMBER_SEATS_PER_ADDRESS || 20),
  ratePerAddress = Number(process.env.EMBER_RATE_PER_ADDRESS || 300),
  trustProxy = process.env.EMBER_TRUST_PROXY === '1',
} = {}) {
  base = base.replace(/^\/*/, '/').replace(/\/+$/, ''); // '/ember' when the game lives at example.net/ember/, '' when it has a name of its own
  const st = store || (await openStore(data)),
    hearth = new Hearth(st),
    packed = new Map(),
    keys = bucket(30, 40),
    addresses = bucket(ratePerAddress, ratePerAddress * 2),
    seats = new Map(); // session key -> the address it joined from
  const tick = setInterval(() => {
    try {
      hearth.tick(clock());
    } catch (e) {
      console.error('tick', e);
    }
  }, 100);
  const sweep = setInterval(() => {
    keys.sweep();
    addresses.sweep();
    for (const key of seats.keys()) if (!seated(key)) seats.delete(key);
  }, 60000);
  const seated = (key) => !!hearth.world.guests[publicId(key)];
  /** One address may not fill the whole circle. Whoever already sits there can always come back. */
  const roomFor = (key, from) => {
    if (seated(key)) return true;
    let n = 0;
    for (const [k, a] of seats) if (a === from && seated(k)) n++;
    return n < seatsPerAddress;
  };
  tick.unref?.();
  sweep.unref?.();
  const json = (res, code, body) => {
    res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    res.end(JSON.stringify(body));
  };
  const api = (req, res) => {
    const from = addressOf(req, trustProxy);
    if (!addresses.take(from)) return json(res, 429, { error: 'slow down' });
    if (req.method === 'GET') return json(res, 200, hearth.look(clock()));
    if (req.method !== 'POST') return json(res, 405, { error: 'GET or POST' });
    let size = 0;
    const parts = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 4096) {
        json(res, 413, { error: 'too large' });
        req.destroy();
      } else parts.push(c);
    });
    req.on('end', () => {
      if (size > 4096) return;
      let b;
      try {
        b = JSON.parse(Buffer.concat(parts).toString('utf8'));
      } catch {
        return json(res, 400, { error: 'bad json' });
      }
      const key = typeof b?.key === 'string' && /^[\w-]{8,64}$/.test(b.key) ? b.key : null;
      if (!key) return json(res, 400, { error: 'missing session key' });
      if (!keys.take(key)) return json(res, 429, { error: 'slow down' });
      try {
        const now = clock();
        if (b.op === 'join') {
          if (!roomFor(key, from)) return json(res, 200, { ...hearth.look(now), fire: undefined, guests: undefined, full: true });
          seats.set(key, from);
          return json(res, 200, hearth.join(key, b.name, now));
        }
        if (b.op === 's') return json(res, 200, hearth.sample(key, b.s, now));
        if (b.op === 'leave') return json(res, 200, hearth.leave(key, now));
        return json(res, 400, { error: 'unknown op' });
      } catch (e) {
        console.error(b?.op, e);
        return json(res, 500, { error: 'the fire did not answer' });
      }
    });
  };
  const file = (req, res) => {
    let p;
    try {
      p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (p.includes('\0')) {
      res.writeHead(400).end();
      return;
    }
    if (p.endsWith('/')) p += 'index.html';
    const full = path.normalize(path.join(ROOT, p));
    if (!full.startsWith(ROOT + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    fs.stat(full, (e, s) => {
      if (e || !s.isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
        return;
      }
      const ext = path.extname(full),
        tag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`,
        h = {
          'content-type': TYPES[ext] || 'application/octet-stream',
          etag: tag,
          'cache-control': /\.(html|js|css)$/.test(ext) ? 'no-cache' : 'public, max-age=86400',
          'x-content-type-options': 'nosniff',
          ...(ext === '.html' && GUARD),
        };
      if (req.headers['if-none-match'] === tag) {
        res.writeHead(304, h).end();
        return;
      }
      if (req.method === 'HEAD') {
        res.writeHead(200, { ...h, 'content-length': s.size }).end();
        return;
      }
      if (/\.(html|js|css|json)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
        const k = full + tag;
        let z = packed.get(k);
        if (!z) {
          z = zlib.gzipSync(fs.readFileSync(full), { level: 8 });
          packed.set(k, z);
        }
        res.writeHead(200, { ...h, 'content-encoding': 'gzip', 'content-length': z.length, vary: 'accept-encoding' }).end(z);
        return;
      }
      res.writeHead(200, { ...h, 'content-length': s.size });
      fs.createReadStream(full).pipe(res);
    });
  };
  const server = http.createServer((req, res) => {
    if (base && req.url.split('?')[0] === base) {
      res.writeHead(308, { location: base + '/' + req.url.slice(base.length) }).end();
      return;
    }
    if (base && req.url.startsWith(base + '/')) req.url = req.url.slice(base.length);
    const u = req.url.split('?')[0];
    if (u === '/api/hearth') return api(req, res);
    if (u === '/healthz') return json(res, 200, { ok: true });
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end();
      return;
    }
    file(req, res);
  });
  server.keepAliveTimeout = 65000;
  await new Promise((r) => server.listen(port, host, r));
  const at = server.address().port;
  if (!quiet) console.log(`Ember is burning on http://localhost:${at}${base}/  (${st.kind} store in ${data})`);
  const stop = async () => {
    clearInterval(tick);
    clearInterval(sweep);
    hearth.tick(clock());
    if (hearth.dirty) hearth.commit(clock());
    await new Promise((r) => {
      server.close(r);
      server.closeAllConnections?.();
    });
    st.close();
  };
  return { port: at, hearth, stop };
}
/** Names and dates of every file whose code is held in memory: the server and the rules it shares with the browser. */
const onDisk = () =>
  ['server', 'public/js/sim']
    .flatMap((d) =>
      fs.readdirSync(path.join(ROOT, '..', d)).map((f) => `${f} ${fs.statSync(path.join(ROOT, '..', d, f)).mtimeMs}`),
    )
    .join('\n');

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = await start({
    port: Number(process.env.PORT || 8080),
    host: process.env.HOST || '0.0.0.0',
    data: process.env.EMBER_DATA || path.join(process.cwd(), 'data'),
    base: process.env.EMBER_BASE,
  });
  const leave = () => s.stop().then(() => process.exit(0));
  for (const k of ['SIGINT', 'SIGTERM']) process.on(k, leave);
  // EMBER_RELOAD=5 looks every five seconds for new code. Once the files have settled, the fire is saved and the process ends, so whatever keeps it running starts the new version.
  const every = Number(process.env.EMBER_RELOAD) * 1000;
  if (every > 0) {
    const born = onDisk();
    let last = born;
    setInterval(() => {
      let now;
      try {
        now = onDisk();
      } catch {
        return;
      }
      if (now !== born && now === last) leave();
      last = now;
    }, every);
  }
}
