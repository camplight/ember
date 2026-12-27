# Studio

The scripts that made the game's pictures. The game runs without them, and the paths inside point at the machine they were written on. They need Python with numpy, numba, OpenCV, Pillow and cairocffi, Blender for the coals, and Node with Playwright for the baked pictures.

| Folder | What it made |
|---|---|
| `fetch.py` | Downloads the CC0 photographs and models from Poly Haven |
| `coals/` | The bed: over a thousand lumps, path-traced in Blender |
| `flame/` | The flame: a 3D fluid simulation in C, packed into 64 frames |
| `pano/` | The skies. `grade.py` makes the ten nights, `dawn.py` the mornings from the same photographs, `peaks.py` and `peaks_dawn.py` the mountains, `festival.py` the festival |
| `props/`, `plants/`, `tex/`, `logs/` | Objects, branches, char and bark |
| `soft/bake.mjs` | The surroundings for devices without a 3D chip, by night and in the morning. Run it again after changing how a place looks. |
| `lab.html` | A bare page for looking at one scene. Copy it into `public/` and open `lab.html?s=4&hour=490`: scene 4, 490 seconds into the sky clock. |
| `format-shaders.mjs` | Lays out the shaders, used by `npm run format` |
