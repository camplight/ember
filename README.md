# Ember

A cooperative campfire survival game for the browser. Everyone is a flame in one shared fire, and what you leave behind is the fire the next person inherits.

This folder is the complete game: the browser client, the server that keeps the public fire, and the tests. It has no dependencies to install.

## Run it

You need Node.js 20 or newer (22.13 and later keep the fire in SQLite, older versions use a JSON file).

```bash
npm start
```

Open http://localhost:8080. Open it again in a second window or on your phone (same network, use your computer's address) and both flames share one fire. No account is needed.

## Put it online

```bash
docker compose up -d --build
```

keeps it running on http://127.0.0.1:8080 with the fire in a Docker volume. `deploy/README.md` has the rest: a server that sets itself up from GitHub, nginx, Caddy, systemd, RunCloud, and running under a folder such as `example.net/ember/`.

`public/` also works from any static host, just without a shared fire: practice works in full, and a fire you light is kept on that device only.

## Night and day

Every fire is lit at night. After four minutes of burning the sky begins to turn, after eight the sun comes up, and a new night follows. The clock is the age of the fire, so everyone around it sees the same sunrise, and each morning falls in another scene. It changes nothing in the rules. In Practice you can start at night, just before sunrise, or in the morning.

`skyAt()` in `public/js/sim/land.js` is that clock. `public/js/gfx/day.js` says how each place looks in the morning.

## Test it

```bash
npm test                # rules, timing, history, store, API and each scene against the specification: 93 tests, a few seconds
npm run load            # 30 synthetic clients for 20 seconds against a real server

npm install --no-save playwright && npx playwright install chromium
npm run test:browser    # two thumbs, two browsers on one server, all ten scenes, a merciless graphics driver
```

`CHROME=/path/to/chrome` uses a browser you already have.

Add `?q=high`, `?q=mid`, `?q=low` or `?q=cpu` to the address to force a picture quality. `cpu` draws without WebGL. The game picks it by itself when WebGL 2 is missing, is only emulated on the processor, rejects a shader, loses its context or falls below about 14 frames a second at its smallest size.

`tests/browser/gpu.mjs` replaces every GLSL call whose result is undefined for some inputs with one that returns NaN, the way some phone chips behave, and then searches every light buffer in every scene for broken numbers, from night through sunrise and back, with resin on the fire, ash on the coals and the bed flooded halfway through. All shaders must be created through `Shader` in `public/js/gfx/util.js`, which makes that maths safe. While it runs, the game also checks its own picture now and then and changes to the CPU version if a chip still returns broken numbers.

## Where things are

| Folder | What it does |
|---|---|
| `docs/SPECIFICATION.md` | The design this game follows, revision 9 |
| `public/js/sim/` | The rules. One pure simulation shared by the server, practice, every browser and the tests. `survival.js` owns the clock, heat, wood and history, `events.js` the hazards, pushes and pulses, `land.js` the ten scenes, weather, group limits and the sky clock, `guide.js` the read-only guidance, `pack.js` the compact network form. |
| `public/js/game.js` | Input, camera intent, practice, HUD, menus, results |
| `public/js/net.js` | How a page holds the fire: a server, a live room on claude.ai, this device, or practice |
| `public/js/gfx/` | The WebGL 2 renderer. `stage.js` puts it together, `wood.js` and `resin.js` make the logs, `bed.js` the coals, `flames.js` the guests, `world.js` the ten sets and their light, `day.js` how that light changes until sunrise, `birds.js` who flies then, `sets.js` the big shapes in them (firs, maples, basalt, dead trees, sea, lighthouse, cave, Ferris wheel), `relief.js` the drifts, dunes and shoreline, `things.js` the hazards, `sparks.js` sparks and weather, `post.js` the lens and film |
| `public/js/soft.js` | The same game drawn on the CPU |
| `public/js/sound.js` | Every sound, synthesised live |
| `server/` | Static files and `/api/hearth`, the authority over the shared fire, and its store |
| `deploy/` | Ready setups for several kinds of server, and a guide |
| `studio/` | The scripts that made the assets: fluid simulation, path-traced coals, graded skies, baked pictures. For reference, not needed to run the game. Paths inside point at the machine they ran on. |

## The server's promises

- One authority. Clients send a random session key, a name, position, heading, Fan state and numbered releases. They cannot send time, heat, score or outcome.
- Every save is a compare-and-swap on a revision number. Two people relighting at once join one new fire.
- Looking never tends. `GET /api/hearth` changes nothing.
- An empty fire costs nothing. Its deadline is arithmetic, so it ends at the right second even if the next visitor comes days later.
- Other players see a public id, never your session key.
- One address gets a limited number of seats and requests, so nobody can fill the fire alone.

## Checked, and not checked

Checked by the tests above: the rules in sections 3 to 6 of the specification, the reserve table and the 10:00 worked example, both pulse edges to the millisecond, wet, hollow, resin and frosted wood, a full 30-minute scene cycle, crowds of 1, 2, 5, 12 and 30 simulated players and their shrinking, two browsers on one server, simultaneous relights in both stores, a server handing over to new code, the game under a folder of another site, touch and keyboard input, all ten scenes in both renderers, and the shaders on an emulated driver that breaks on undefined maths.

Also run here once, over plain HTTP: the Docker image, the nginx setups and the self-installing server, including updates.

Opened once in Chrome on a Mac with a real graphics chip: the title, the scene picker and a sunrise in Storm Coast ran in real time at full quality.

Not checked: a real server with a certificate, real phones and tablets (only their screen sizes and touch events were emulated), measured frame rates on real graphics hardware, Safari and Firefox, sound by ear, and 30 real people on 30 real connections. The load test uses synthetic clients on one machine.

Conventions for changing the code are in `CLAUDE.md`. Credits and licences are in `CREDITS.md`. The project itself is under the MIT licence, see `LICENSE`.
