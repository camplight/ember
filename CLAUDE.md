# Ember

A cooperative campfire survival game in the browser. Everyone is a flame in one shared fire. No build step and no dependencies to install: what is in `public/` is what players get.

## Commands

- `npm start` runs the game on http://localhost:8080
- `npm test` checks the rules, the sky clock, the server and every scene (a few seconds)
- `npm run test:browser` plays the real game in Chromium. It needs `npm install --no-save playwright && npx playwright install chromium` and takes a while without a graphics chip.
- `npm run format` lays out JavaScript, CSS and the shaders. Run it before you commit.

## Where things are

- `docs/SPECIFICATION.md` is the owner's design, revision 9: what the game promises and every number in it. The night and day cycle came later and is described in `README.md`.
- `public/js/sim/` holds the rules: pure functions shared by the server, practice, the browser and the tests. `land.js` has the ten scenes, the weather and the sky clock. `survival.js` has time, heat, wood and history. `events.js` has the hazards and pushes. `guide.js` decides the hints.
- `public/js/game.js` is input, screens and HUD. `net.js` connects to a server, a claude.ai room, or keeps the fire on this device.
- `public/js/gfx/` is the WebGL 2 renderer. `stage.js` puts it together, `world.js` holds the ten places, `day.js` their light by night and morning, `post.js` the lens and film.
- `public/js/soft.js` draws the same game without WebGL. When you change how a place looks, check it with `?q=cpu` too.
- `server/` serves the files and `/api/hearth`. It is the only authority over the shared fire.
- The explanation before a first game is `#intro` in `public/index.html`. Its pictures (`public/assets/how_*.webp`) and those in `docs/pictures/` come from `node studio/pictures.mjs`.
- `studio/` otherwise holds the scripts that made the assets. The game does not need it, and the paths inside point at the machine they ran on.

## Rules that keep it working

- Never let a client send time, heat, score or an outcome. The server decides those.
- `sim/` never reads the page, the clock or chance by itself. They are passed in, so the same input always gives the same fire.
- Create every shader through `Shader` in `gfx/util.js`. It makes `pow`, `normalize`, `smoothstep` and others safe on phone chips that return NaN for some inputs. Add new shader types to `samples()` in `world.js`, so a new scene never stops to compile.
- A uniform used by both the vertex and the fragment shader needs the same precision in both.
- One address gets a limited number of seats and requests (`server/limits.mjs`). Set `EMBER_TRUST_PROXY=1` only behind a proxy, or anyone can invent an address.
- Use relative addresses only (`./api/hearth`, `assets/…`). The game has to run in a folder such as `/ember/`. The one exception is the sharing tags at the top of `index.html`, which need the full public address.
- The numbers in `docs/SPECIFICATION.md` are covered by tests. If a test fails after a balance change, ask before changing the test.
- `?q=high`, `mid`, `low` or `cpu` forces a picture quality.
- The owner also has a copy of `public/` on claude.ai, with a shared fire of its own. Changes made here do not reach that copy.
