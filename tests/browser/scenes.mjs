// Plays all ten practice scenes for fifty seconds each with an automated player that follows the on-screen guide. `?q=low` or `?q=cpu` as argument.
import { launch, serve, ok, done, watch, title } from './lib.mjs';
const srv = await serve(),
  b = await launch(),
  p = watch(await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage(), 'scenes'),
  q = process.argv[2] || 'low';
await p.goto(`http://127.0.0.1:${srv.port}/?q=${q}`);
await title(p);
const before = JSON.stringify(srv.hearth.world);
await p.evaluate(() => {
  window.__hold = (t) => new Promise((r) => setTimeout(r, t));
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => (window.__stop ? 0 : raf(f));
  window.__stop = true;
});
await p.waitForTimeout(300);
for (let i = 0; i < 10; i++) {
  const r = await p.evaluate(async (i) => {
    const G = await import('/js/sim/guide.js'),
      L = await import('/js/sim/land.js'),
      click = (id) => document.getElementById(id).click(),
      st = ember.stage,
      me = ember.me;
    let t = window.__clock || performance.now();
    const now = performance.now.bind(performance);
    performance.now = () => t;
    const step = (draw) => {
      t += 1000 / 30;
      const run = st.post?.run;
      if (st.post && !draw) st.post.run = () => {};
      ember.frame(1 / 30, t);
      if (st.post) st.post.run = run;
    };
    click('practice');
    document.querySelectorAll('#picks button')[i].click();
    click('playscene');
    for (let k = 0; k < 100 && ember.phase !== 'play'; k++) await __hold(30);
    for (let k = 0; k < 200 && st.sceneId !== L.SCENES[i].id; k++) {
      step(false);
      await __hold(25);
    }
    step(true);
    const s = ember.session;
    const kinds = new Set();
    for (let k = 0; k < 1500 && s.fire.status === 'burning'; k++) {
      const f = s.fire,
        g = s.guests[s.me];
      for (const j of f.tasks) kinds.add(j.kind);
      const h = G.guide(f, { ...g, x: me.x, z: me.z }, s.guests),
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
      step(k % 150 === 0);
    }
    const f = s.fire,
      out = {
        scene: st.sceneId,
        t: Math.round(f.t),
        status: f.status,
        splits: f.splits,
        score: f.score,
        kinds: [...kinds].join(' '),
      };
    ember.inp.fan = null;
    ember.inp.x = ember.inp.y = 0;
    click('leave');
    step(true);
    window.__clock = t;
    performance.now = now;
    return out;
  }, i);
  ok(
    `${r.scene}: ${r.splits} splits, ${r.score} points, jobs: ${r.kinds}`,
    r.status === 'burning' && r.t >= 49 && r.splits > 5,
    r,
  );
}
ok('practice never touched the shared fire', JSON.stringify(srv.hearth.world) === before);
await b.close();
await srv.stop();
done();
