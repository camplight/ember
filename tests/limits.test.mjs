import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { start } from '../server/server.mjs';
import { network } from '../server/limits.mjs';

/** A real server on a free local port with a store of its own. */
async function camp(t, options = {}) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-test-'));
  const s = await start({ port: 0, host: '127.0.0.1', quiet: true, data, ...options });
  t.after(async () => {
    await s.stop();
    fs.rmSync(data, { recursive: true, force: true });
  });
  const ask = (method, url, body, headers = {}) =>
    new Promise((resolve, reject) => {
      const q = http.request({ port: s.port, host: '127.0.0.1', method, path: url, headers, agent: false }, (r) => {
        let text = '';
        r.on('data', (c) => (text += c));
        r.on('end', () => resolve({ status: r.statusCode, headers: r.headers, text }));
      });
      q.on('error', reject);
      q.end(body && JSON.stringify(body));
    });
  const post = async (body, headers) => {
    const r = await ask('POST', '/api/hearth', body, headers);
    return { ...r, json: JSON.parse(r.text) };
  };
  return { ask, post };
}
const from = (ip) => ({ 'x-forwarded-for': ip });

test('a null byte in the path is refused and the server keeps running', async (t) => {
  const { ask } = await camp(t);
  assert.equal((await ask('GET', '/%00')).status, 400);
  assert.equal((await ask('GET', '/healthz')).status, 200);
});

test('one address cannot take every seat', async (t) => {
  const { post } = await camp(t, { seatsPerAddress: 3 });
  for (let i = 0; i < 3; i++) assert.ok((await post({ op: 'join', key: `session-${i}` })).json.fire);
  assert.equal((await post({ op: 'join', key: 'session-3' })).json.full, true);
  assert.ok((await post({ op: 'join', key: 'session-0' })).json.fire, 'a seated guest may resume');
});

test('leaving frees the seat for the same address', async (t) => {
  const { post } = await camp(t, { seatsPerAddress: 1 });
  await post({ op: 'join', key: 'session-a' });
  await post({ op: 'leave', key: 'session-a' });
  assert.ok((await post({ op: 'join', key: 'session-b' })).json.fire);
});

test('requests are limited per address, whatever session key they carry', async (t) => {
  const { ask, post } = await camp(t, { ratePerAddress: 1 });
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await ask('GET', '/api/hearth')).status);
  assert.equal(codes[0], 200);
  assert.equal(codes.at(-1), 429);
  assert.equal((await post({ op: 'join', key: 'fresh-key' })).status, 429);
});

test('behind a trusted proxy the last forwarded address counts', async (t) => {
  const { post } = await camp(t, { seatsPerAddress: 1, trustProxy: true });
  assert.ok((await post({ op: 'join', key: 'session-a' }, from('9.9.9.9, 1.1.1.1'))).json.fire);
  assert.equal((await post({ op: 'join', key: 'session-b' }, from('8.8.8.8, 1.1.1.1'))).json.full, true);
  assert.ok((await post({ op: 'join', key: 'session-c' }, from('2.2.2.2'))).json.fire);
});

test('without a trusted proxy a forwarded address is ignored', async (t) => {
  const { post } = await camp(t, { seatsPerAddress: 1 });
  await post({ op: 'join', key: 'session-a' }, from('1.1.1.1'));
  assert.equal((await post({ op: 'join', key: 'session-b' }, from('2.2.2.2'))).json.full, true);
});

test('pages carry security headers', async (t) => {
  const { ask } = await camp(t);
  const h = (await ask('GET', '/')).headers;
  assert.match(h['content-security-policy'] ?? '', /default-src 'self'/);
  assert.equal(h['referrer-policy'], 'same-origin');
});

test('one IPv6 network counts as one address', () => {
  assert.equal(network('2001:db8:1:2:aaaa::1'), network('2001:db8:1:2:bbbb::9'));
  assert.notEqual(network('2001:db8:1:2::1'), network('2001:db8:1:3::1'));
  assert.equal(network('::ffff:10.0.0.7'), '10.0.0.7');
});
