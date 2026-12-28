// Takes the pictures in docs/pictures and on the "How to play" screen from the real game, posed frame by frame.
//   node studio/pictures.mjs [folder] [name …]     needs Playwright and Google Chrome, and wants a real graphics chip
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start } from '../server/server.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url)('playwright'),
  [out = 'pictures', ...only] = process.argv.slice(2),
  srv = await start({ port: 0, host: '127.0.0.1', data: fs.mkdtempSync(path.join(os.tmpdir(), 'ember-')), quiet: true }),
  b = await chromium.launch({
    ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
    args: [
      ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
fs.mkdirSync(out, { recursive: true });
const wants = (n) => !only.length || only.includes(n);
async function open({ w = 1280, h = 720, touch = false, fresh = false, scale = 1 } = {}) {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: scale }),
    p = await c.newPage();
  p.on('pageerror', (e) => console.log('page error:', e.message));
  if (!fresh) await p.addInitScript(() => localStorage.setItem('ember.intro', 'read'));
  await p.goto(`http://127.0.0.1:${srv.port}/?q=high`);
  await p.waitForFunction(() => window.ember?.phase === 'title', null, { timeout: 120000 });
  return p;
}
/** Practice in one scene with a posed fire. `pose` is a name in POSES below; everything it needs runs inside the page. */
async function pose(name, { scene = 0, hour = 0, clean = false, after = null, ...view }, set) {
  if (!wants(name)) return;
  const p = await open(view);
  await p.evaluate(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => (window.__stop ? 0 : raf(f));
    window.__stop = true;
  });
  await p.waitForTimeout(300);
  await p.evaluate(
    async ([scene, hour]) => {
      const click = (id) => document.getElementById(id).click();
      let t = performance.now();
      performance.now = () => t;
      window.S = await import('/js/sim/survival.js');
      window.L = await import('/js/sim/land.js');
      window.E = await import('/js/sim/events.js');
      window.rest = (ms) => new Promise((r) => setTimeout(r, ms));
      /** Play `sec` seconds; `each` may hold things still. */
      window.play = async (sec, each) => {
        for (let k = 0; k < sec * 30; k++) {
          t += 1000 / 30;
          each?.(k / 30);
          ember.frame(1 / 30, t);
          if (k % 10 === 0) await rest(1);
        }
      };
      window.fan = (on, held = 0) => {
        ember.inp.fan = on ? 'key' : null;
        ember.inp.start = t - held;
      };
      window.at = (x, z, hx = -x, hz = -z) => {
        const l = Math.hypot(hx, hz) || 1;
        Object.assign(ember.me, { x, z, vx: 0, vz: 0, hx: hx / l, hz: hz / l });
      };
      window.logs = (list) => {
        const f = ember.session.fire;
        f.logs = list.map((l, i) => ({
          id: 900 + i, slot: i, wood: 'pine', at: f.t - 5, burn: 0, stage: 0, till: null, side: 1, frost: 0, rushed: false, team: 0, ...l,
        }));
      };
      /** Other flames, kept present and standing where they are put. */
      window.friends = (list) => {
        const w = ember.session.world;
        list.forEach(([name, x, z], i) => {
          const id = 'f' + i;
          if (!w.guests[id]) S.join(w, { id, name, seed: 1 }, ember.session.now());
          Object.assign(w.guests[id], { x, z, tx: x, tz: z, hx: -x, hz: -z, speed: 0, warmth: 0.95, seen: w.fire.t, active: w.fire.t });
        });
      };
      window.still = () => {
        const f = ember.session.fire;
        f.drops.left = 1e9;
        f.drops.second = null;
        f.inc.at = 1e9;
        ember.session.guests.me.warmth = 0.95;
      };
      click('practice');
      document.querySelectorAll('#hours button')[hour].click();
      document.querySelectorAll('#picks button')[scene].click();
      click('playscene');
      for (let k = 0; k < 200 && document.body.dataset.phase !== 'play'; k++) await rest(30);
      for (let k = 0; k < 200 && ember.stage.sceneId !== L.SCENES[scene].id; k++) {
        await play(0.034);
        await rest(25);
      }
    },
    [scene, hour],
  );
  await p.evaluate(set);
  if (clean) await p.addStyleTag({ content: '#hud,#tools,#prompt,#controls,#card,#forecast,#marker,#pops,.bar{display:none!important}' });
  await p.waitForTimeout(1200);
  if (after) await p.evaluate(after);
  await p.screenshot({ path: path.join(out, `${name}.png`) });
  console.log(name, await p.evaluate(() => ember.stage.constructor.name));
  await p.context().close();
}
const NEAR = { w: 960, h: 640, clean: true };

if (wants('title')) {
  const p = await open();
  await p.waitForTimeout(5000);
  await p.screenshot({ path: path.join(out, 'title.png') });
  await p.context().close();
}
const four = async () => {
  logs([{ burn: 0.6 }, { wood: 'resin', burn: 0.5 }, { wood: 'wet', burn: 0.3 }, { wood: 'hollow', burn: 0.4 }]);
  at(0.5, 2.6);
  await play(9, () => {
    still();
    friends([['Mira', -1.9, 0.6], ['Tom', 1.9, -0.2], ['Ana', -0.4, -1.9]]);
  });
  document.getElementById('card').remove();
  document.getElementById('ptag').hidden = true;
};
if (wants('how-to-play')) {
  const p = await open({ fresh: true });
  await p.waitForTimeout(3000);
  await p.click('#go');
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(out, 'how-to-play.png') });
  await p.context().close();
}
await pose('together', { clean: true }, four);
/** public/assets/share.jpg, what a shared link shows. */
await pose(
  'share',
  {
    w: 1200,
    h: 630,
    clean: true,
    after: () => {
      document.getElementById('tags').remove();
      const e = document.createElement('div');
      e.style.cssText =
        "position:fixed;inset:0;z-index:99;text-align:center;padding-top:22px;color:#fff6e0;background:linear-gradient(rgba(5,3,2,.72),transparent 52%);font:700 32px 'Alegreya Sans',sans-serif;text-shadow:0 2px 14px #000";
      e.innerHTML =
        "<div style=\"font:400 136px/1 'Young Serif',serif;letter-spacing:-.03em;background:linear-gradient(#fff6e0 25%,#ffd596 50%,#ff9340 85%);-webkit-background-clip:text;color:transparent;text-shadow:none;padding-bottom:12px\">Ember</div>Keep one campfire alive together";
      document.body.append(e);
    },
  },
  four,
);
/** The play view with numbers, explained in README.md. */
await pose('labelled', { after: () => {
  [['.heat', -20, 0], ['#logs', 0, 24], ['#sky', 34, 0], ['#marker span', 0, -26], ['#stick', 0, -78], ['#fan', 0, -84], ['#leave', 0, 40]].forEach(([q, dx, dy], i) => {
    const r = document.querySelector(q).getBoundingClientRect(),
      e = document.createElement('b');
    e.textContent = i + 1;
    e.style.cssText = `position:fixed;z-index:99;left:${r.left + r.width / 2 + dx - 15 - (i ? 0 : r.width / 2)}px;top:${r.top + r.height / 2 + dy - 15}px;width:30px;height:30px;border-radius:50%;background:#fff6e0;color:#2a1204;font:800 18px/30px 'Alegreya Sans',sans-serif;text-align:center;box-shadow:0 0 0 3px #ff9340,0 2px 12px #000`;
    document.body.append(e);
  });
} }, four);
await pose('phone', { w: 844, h: 390, touch: true, scale: 2 }, four);
await pose('move', { ...NEAR }, async () => {
  logs([{ burn: 0.4 }, {}]);
  await play(4, still);
  at(-2.2, 2.4);
  ember.inp.x = 1;
  await play(0.6, still);
});
await pose('burn', { ...NEAR }, async () => {
  logs([{ burn: 0.55 }]);
  const s = S.seamOf(ember.session.fire.logs[0]);
  at(s.x, s.z + 0.35);
  fan(true);
  await play(7, () => {
    still();
    ember.session.fire.logs[0] && (ember.session.fire.logs[0].burn = 0.7);
  });
});
await pose('push', { ...NEAR }, async () => {
  logs([{ burn: 0.4 }, {}]);
  await play(5, still);
  const f = ember.session.fire;
  E.spawn(f, ember.session.guests, 'coal');
  const k = f.tasks.at(-1),
    hold = () => {
      still();
      Object.assign(k, { x: 0.1, z: 3.6, vx: 0, vz: 0, due: f.t + 9 });
      at(0.1, 4.6);
      ember.stage.yaw = 1.15;
    };
  await play(2.4, hold);
  fan(true, 0);
  await play(0.8, hold);
});
await pose('smother', { ...NEAR }, async () => {
  logs([0, 1, 2, 3, 4, 5].map((i) => ({ wood: ['pine', 'wet', 'pine', 'hollow', 'pine', 'resin'][i], burn: 0.1 })));
  at(0.2, 3.4);
  await play(5, () => {
    still();
    ember.session.fire.smother = null;
    ember.stage.dist = 0.95;
  });
});
const PLACES = ['pine', 'snow', 'stone', 'dunes', 'coast', 'cave', 'autumn', 'jungle', 'peak', 'camp'],
  HOURS = ['night', 'dawn', 'morning'];
for (const [i, id] of PLACES.entries())
  for (const hour of id === 'coast' ? [0, 1, 2] : [0])
    await pose(`${id}-${HOURS[hour]}`, { scene: i, hour, w: 960, h: 540, clean: true }, async () => {
      logs([{ burn: 0.6 }, { burn: 0.5 }, { wood: 'hollow', burn: 0.4 }]);
      at(0.9, 2.7);
      await play(5, () => {
        still();
        friends([['Mira', -1.9, 0.6], ['Tom', 1.6, -0.6]]);
      });
      document.getElementById('tags').remove();
    });
await b.close();
await srv.stop();
