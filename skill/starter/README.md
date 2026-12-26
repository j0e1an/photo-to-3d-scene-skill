# Walkable scene

```sh
npm install && npm run assets
npm run bake:draft && npm run build && npm run preview   # http://127.0.0.1:5191
```

Edit `src/config.ts`, `src/scene.ts` and `src/prints.ts`. `src/engine/` is the renderer and rarely changes.

| Command | What it does |
| --- | --- |
| `npm run bake:draft` / `bake` | Path-traces the light for both moods. Needed after any change to geometry, colours, lamps, `GRID` or `LEVELS` |
| `npm run lint:probes` | Checks the baked light |
| `npm run build` | Type-check and bundle. Needed after every bake or edit, before `check`, `capture` or `debug` |
| `npm run check` | Walking, collision, controls, scene features |
| `npm run capture` | Fixed photographs into `shots/`, fails on errors and bad exposure |
| `npm run crops` | Cuts the photographs into 100% tiles |
| `npm run detail` | Counts modelled parts, prints and colours per view |
| `npm run debug` | Names the surface under a pixel, dumps buffers, switches lights off one by one |
| `npm run verify` | All of the above in order |
| `npm run lan` | Serves the build to the local network on port 5191 |

`WASD` walk, `Shift` run, `C` crouch, drag or double-click to look, `1`-`4` views, `T` mood, `P` performance, `H` hide interface.
URL options: `?view=door&mood=night&freeze&clean&pr=1&backend=webgl`.

Scans: Poly Haven (CC0). Photographs: see `CREDITS.md`.
