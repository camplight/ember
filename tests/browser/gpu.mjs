// The picture on a graphics driver with no mercy: whatever GLSL leaves undefined comes back as NaN, as on some phone chips.
// Every scene is played from night through sunrise and back into night, while the raw light buffers are searched for broken
// numbers and the frame for black squares.
// node tests/browser/gpu.mjs [mid high low] [seconds per scene]
import fs from 'node:fs';
import { launch, serve, ok, done, watch, title } from './lib.mjs';
const args = process.argv.slice(2),
  secs = Number(args.find((a) => /^\d+$/.test(a)) || 12),
  kinds = args.filter((a) => /^[a-z]+$/.test(a)),
  srv = await serve(),
  strict = fs.readFileSync(new URL('./strict.js', import.meta.url), 'utf8');
for (const q of kinds.length ? kinds : ['mid', 'high', 'low']) {
  const b = await launch(),
    p = watch(await (await b.newContext({ viewport: { width: 390, height: 700 } })).newPage(), q);
  await p.addInitScript(`window.__strict='all';` + strict);
  await p.goto(`http://127.0.0.1:${srv.port}/?q=${q}&debug=1`);
  await title(p);
  await p.evaluate(() => {
    window.__wait = (t) => new Promise((r) => setTimeout(r, t));
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => (window.__stop ? 0 : raf(f));
    window.__stop = true;
    window.__sick = () => {
      const r = ember.stage.r,
        t = ember.stage.post.t,
        out = {};
      for (const k of ['A', 'F', 'V', 'V2', 'D0', 'D1', 'B', 'dn', 'up', 'S1'])
        for (const rt of [t[k]].flat()) {
          if (!rt || (/V/.test(k) && !ember.stage.q.steps)) continue;
          const px = new Uint16Array(rt.width * rt.height * 4);
          r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px);
          let n = 0;
          for (let i = 0; i < px.length; i++) if ((px[i] & 0x7c00) === 0x7c00) n++;
          if (n) out[k] = (out[k] || 0) + n;
        }
      return out;
    };
    window.__black = () => {
      const c = document.getElementById('scene'),
        w = 130,
        h = Math.round((130 * c.height) / c.width),
        k = document.createElement('canvas');
      k.width = w;
      k.height = h;
      const g = k.getContext('2d', { willReadFrequently: true });
      g.drawImage(c, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data;
      let n = 0,
        all = 0,
        sum = 0;
      for (let y = 0; y + 10 <= h; y += 10)
        for (let x = 0; x + 10 <= w; x += 10) {
          let m = 0;
          for (let j = 0; j < 10; j++)
            for (let i = 0; i < 10; i++) {
              const o = ((y + j) * w + x + i) * 4,
                l = Math.max(d[o], d[o + 1], d[o + 2]);
              m = Math.max(m, l);
              sum += l;
            }
          all++;
          if (m < 9) n++;
        }
      return [n, all, sum / all / 100];
    };
  });
  await p.waitForTimeout(300);
  for (let s = 0; s < 10; s++) {
    const r = await p.evaluate(
      async ([i, secs]) => {
        const G = await import('/js/sim/guide.js'),
          L = await import('/js/sim/land.js'),
          click = (id) => document.getElementById(id).click(),
          st = ember.stage,
          me = ember.me,
          now = performance.now.bind(performance);
        let t = window.__clock || now();
        performance.now = () => t;
        const step = (draw) => {
          t += 1000 / 30;
          const run = st.post.run;
          if (!draw) st.post.run = () => {};
          ember.frame(1 / 30, t);
          st.post.run = run;
        };
        click('practice');
        document.querySelectorAll('#picks button')[i].click();
        click('playscene');
        for (let k = 0; k < 100 && ember.phase !== 'play'; k++) await __wait(20);
        for (let k = 0; k < 200 && st.sceneId !== L.SCENES[i].id; k++) {
          step(false);
          await __wait(20);
        }
        for (let k = 0; k < 60; k++) step(false);
        const ses = ember.session,
          sick = {};
        ses.fire.logs[0].wood = 'resin';
        st.pile.reset(); // resin, ash and a flooded bed have shaders of their own
        ses.fire.ash = 0.8;
        let worst = 0,
          light = 0,
          n = 0,
          gold = 0,
          day = 0,
          shade = 0;
        for (let k = 0; k < secs * 30; k++) {
          if (k === secs * 15) st.flood();
          const f = ses.fire,
            g = ses.guests[ses.me];
          if (f.status !== 'burning') break;
          ses.hour = 210 + (670 * k) / (secs * 30) - f.t;
          if (k % 12 === 0) await __wait(st.world.ready < 1 || !st.world.shaded ? 40 : 4);
          if (st.world.now.day > 0.99) day = Math.max(day, st.world.now.w);
          if (st.world.shaded) shade = 1;
          const h = G.guide(f, { ...g, x: me.x, z: me.z }, ses.guests),
            a = h.stand && Math.hypot(h.stand.x - me.x, h.stand.z - me.z) > 0.3 ? h.stand : h.push || h,
            dx = a.x - me.x,
            dz = a.z - me.z,
            l = Math.hypot(dx, dz) || 1,
            m = Math.min(1, l * 4);
          ember.inp.x = (dx / l) * m;
          ember.inp.y = (-dz / l) * m;
          if (h.log || h.kind === 'fan') {
            if (ember.inp.fan == null) {
              ember.inp.fan = 'key';
              ember.inp.start = t - 300;
            }
          } else ember.inp.fan = null;
          if (g.out != null) ember.inp.again = true;
          const draw = k % 24 === 0 || (st.goldMe > 0.8 && gold++ % 10 === 0) || f.breaks.some((b) => f.t - b.t < 0.04);
          step(draw);
          if (draw) {
            for (const [q, v] of Object.entries(__sick())) sick[q] = Math.max(sick[q] || 0, v);
            const [bl, all, lum] = __black();
            worst = Math.max(worst, bl / all);
            light += lum;
            n++;
          }
        }
        ember.inp.fan = null;
        ember.inp.x = ember.inp.y = 0;
        const out = { scene: st.sceneId, frames: n, sick, black: +worst.toFixed(3), light: Math.round(light / n), day, shade };
        click('leave');
        step(true);
        window.__clock = t;
        performance.now = now;
        return out;
      },
      [s, secs],
    );
    ok(
      `${q} ${r.scene}: ${r.frames} frames, no broken numbers, mean brightness ${r.light}/255, darkest frame has ${(r.black * 100).toFixed(0)}% black blocks, the sun came up`,
      !Object.keys(r.sick).length && r.black < 0.12 && r.day > 0.99 && r.shade,
      r,
    );
  }
  await b.close();
}
await srv.stop();
done();
