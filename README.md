# Ember

**You are a flame. Keep one campfire alive together, for as long as you can.**

[**Play it now**](https://xmas2026.camplight.net/ember/) · in the browser, on a phone or a computer, no account

![Four flames, Mira, Ana, Tom and You, around burning logs in a pine forest at night](docs/pictures/together.jpg)

Everyone who opens the link is a flame in the same fire. It has no levels and no finish. It burns while someone feeds it, lives on the heat you leave behind when you go, and goes out for good if nobody comes back in time.

## How to play

| Move | Burn the logs |
|:--|:--|
| ![A flame leaning as it moves across the coals](docs/pictures/move.jpg) | ![A flame standing on the glowing crack of a log](docs/pictures/burn.jpg) |
| Left thumb on a phone. `W` `A` `S` `D` or the arrow keys on a computer. | Stand on a glowing crack and hold **Fan** (or `Space`) until the log splits. That feeds the fire. |
| **Push things back in** | **Watch out** |
| ![A white-gold flame on the moss, behind a burning coal that fell out of the fire](docs/pictures/push.jpg) | ![Six logs piled on the coals, smoke rising](docs/pictures/smother.jpg) |
| Get behind a stray coal or pinecone. Hold **Fan**, then let go when your flame turns white-gold. A pinecone brought home gives the fire 24% heat. | Six logs at once smother the fire in ten seconds. Rain, wind and open ground cool you. The coals warm you up again. |

The game shows this before your first fire, and again under **How to play**.

### What is on the screen

![The play view with seven numbered parts](docs/pictures/labelled.jpg)

1. **Team heat.** The life of the fire. At zero it is out, for everyone.
2. **Logs.** How many are lying on the coals. Never let it reach six.
3. **The sky.** How far it is to sunrise.
4. **The hint.** The most useful thing you could do right now.
5. **Move.** The stick, for thumbs.
6. **Fan.** Hold it to burn, let go on white-gold to push.
7. **Leave.** When you are the last one, it also shows how long the fire would last without you. A full fire lasts six hours.

### Keep it burning and the sun comes up

| Night | After about 8 minutes | Morning |
|:-:|:-:|:-:|
| ![Storm Coast at night, with a lighthouse beam](docs/pictures/coast-night.jpg) | ![The same coast as the sun rises from the sea](docs/pictures/coast-dawn.jpg) | ![The same coast in the morning, with birds](docs/pictures/coast-morning.jpg) |

### Ten places, one fire

Every new fire starts somewhere else. It moves on every three minutes, in an order picked by chance, and each place has a rule of its own. **Practice in a scene** lets you try any of them alone.

| | |
|:--|:--|
| ![Pine Hollow](docs/pictures/pine-night.jpg)<br>**Pine Hollow.** Cool on the moss, then send stray coals home. Hot flames scorch dry grass. | ![Snowdrift](docs/pictures/snow-night.jpg)<br>**Snowdrift.** Thaw frozen bark before it burns. Too much Fan melts the banks and floods the bed. |
| ![Blackstone](docs/pictures/stone-night.jpg)<br>**Blackstone.** Get behind the coal and roll it down the groove to charge a gold slab. | ![Red Dunes](docs/pictures/dunes-night.jpg)<br>**Red Dunes.** Fan sand off the coals. Shelter against wood when the wind rises. |
| ![Storm Coast](docs/pictures/coast-night.jpg)<br>**Storm Coast.** The tide drags coals out to sea. Get seaward of them and push inland. | ![Crystal Cave](docs/pictures/cave-night.jpg)<br>**Crystal Cave.** Air is scarce. Fan the blocked vents open to bring the draft back. |
| ![Autumn Forest](docs/pictures/autumn-night.jpg)<br>**Autumn Forest.** Push dry leaves in and wet leaves out. Snuff sparks on dry ground. | ![Rainforest](docs/pictures/jungle-night.jpg)<br>**Rainforest.** Watch the canopy. Step out of the shadow before a heavy drop lands. |
| ![High Altitude](docs/pictures/peak-night.jpg)<br>**High Altitude.** Huddle to warm up fast, and keep the vent fanned in the thin air. | ![Festival Camp](docs/pictures/camp-night.jpg)<br>**Festival Camp.** Clear litter, dodge the poker, and hold supper at a gentle heat. |

## Run it

You need Node.js 20 or newer (22.13 and later keep the fire in SQLite, older versions use a JSON file).

```bash
npm start
```

Open http://localhost:8080. Open it again in a second window or on your phone (same network, use your computer's address) and both flames share one fire. No account is needed.

## Change it

Everyone is welcome to. There is nothing to build: edit a file in `public/`, reload the page, and you see it.

1. Fork the repository, or make a branch if you are in the Camplight organisation.
2. Run `npm start`, change something, and try it in **Practice**.
3. Run `npm test`, then open a pull request.

Whatever lands on `main` is live for everyone about two minutes later.

| To change | Open |
|---|---|
| A place: its name, rule, weather and hazards | `public/js/sim/land.js` |
| How fast wood burns and heat fades | `public/js/sim/survival.js` |
| What a push does, and what falls out of the fire | `public/js/sim/events.js` |
| Words, buttons and menus | `public/index.html`, `public/js/game.js`, `public/css/ember.css` |
| How it looks | `public/js/gfx/` |
| How it sounds | `public/js/sound.js` |

## How it works

```mermaid
flowchart LR
  A[Your browser] -- "where I am, am I fanning" --> S[Server<br>keeps the one fire]
  B[A friend's browser] -- "where I am, am I fanning" --> S
  S -- "the fire, and everyone in it" --> A
  S -- "the fire, and everyone in it" --> B
  S --- D[(Saved fire)]
  R[["public/js/sim<br>the rules"]] -. same code .-> A
  R -. same code .-> S
```

Browsers only say what a player does. The server alone decides time, heat and score, with the same rules your browser uses to draw ahead smoothly.

![The game on a phone held sideways, with the stick on the left and Fan on the right](docs/pictures/phone.jpg)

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
npm test                # rules, timing, history, store, API and each scene against the specification: 99 tests, a few seconds
npm run load            # 30 synthetic clients for 20 seconds against a real server

npm install --no-save playwright && npx playwright install chromium
npm run test:browser    # the explanation, two thumbs, two browsers on one server, all ten scenes, a merciless graphics driver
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
| `studio/` | `pictures.mjs` takes the pictures on this page from the real game. The rest are the scripts that made the assets: fluid simulation, path-traced coals, graded skies, baked pictures. For reference, not needed to run the game. Paths inside point at the machine they ran on. |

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

Live on a real server with a certificate since December 2026, checked there with two synthetic players in one fire.

Not checked: real phones and tablets (only their screen sizes and touch events were emulated), measured frame rates on real graphics hardware, Safari and Firefox, sound by ear, and 30 real people on 30 real connections. The load test uses synthetic clients on one machine.

Conventions for changing the code are in `CLAUDE.md`. Credits and licences are in `CREDITS.md`. The project itself is under the MIT licence, see `LICENSE`.
