// Shared by the browser checks. They need Playwright: `npm install --no-save playwright && npx playwright install chromium`.
// CHROME=/path/to/chrome uses a browser you already have; PLAYWRIGHT_FROM=/some/node_modules/ finds Playwright elsewhere.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start } from '../../server/server.mjs';
export const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url)('playwright');
export const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROME || undefined,
    args: [
      '--no-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
export const serve = () =>
  start({ port: 0, host: '127.0.0.1', data: fs.mkdtempSync(path.join(os.tmpdir(), 'ember-')), quiet: true });
let bad = 0;
export const ok = (name, pass, detail = '') => {
  console.log(pass ? 'ok  ' : 'FAIL', name, pass ? '' : JSON.stringify(detail));
  if (!pass) bad++;
};
export const done = () => {
  console.log(bad ? `${bad} failed` : 'all passed');
  process.exitCode = bad ? 1 : 0;
};
/** Reports page errors. The page belongs to someone who has played before, unless `fresh`. */
export const watch = (page, name = '', fresh = false) => {
  if (!fresh) page.addInitScript(() => localStorage.setItem('ember.intro', 'read')).catch(() => {});
  page.on('pageerror', (e) => ok(`${name} page error: ${e.message}`, false));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/404/.test(m.text())) ok(`${name} console error: ${m.text().slice(0, 200)}`, false);
  });
  return page;
};
/** Slow machines slide the controls in late: wait until an element has stopped moving before aiming at it. */
export const settled = async (page, selector) => {
  await page.waitForFunction(() => document.body.dataset.phase === 'play', null, { timeout: 30000 });
  const at = async () => JSON.stringify(await page.locator(selector).boundingBox());
  for (let was = await at(), same = 0, i = 0; same < 4 && i < 60; i++) {
    await page.waitForTimeout(150);
    const is = await at();
    same = is === was ? same + 1 : 0;
    was = is;
  }
};
export const title = (page) => page.waitForFunction(() => window.ember?.phase === 'title', null, { timeout: 120000 });
