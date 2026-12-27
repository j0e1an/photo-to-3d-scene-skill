# Walkable scene

```sh
npm install && npm run assets
npm run bake:draft && npm run build && npm run preview   # http://127.0.0.1:5191
```

Edit `src/config.ts`, `src/scene.ts` and `src/prints.ts`; construction helpers are in `src/build.ts`. `src/assets.ts` is written by `npm run add`. `src/engine/` is the renderer and rarely changes.

| Command | What it does |
| --- | --- |
| `npm run next` | Says what to do next |
| `npm run try -- 01` | Draft light, build, one photograph |
| `npm run refs`, `compare` | Real photographs, and yours next to them |
| `npm run find`, `add` | Search and download free models, textures and skies |
| `npm run views -- "name"` | The missing sides of one thing, made from its real picture |
| `npm run sculta -- name` | An exact 3D model from `models/name.sculta` |
| `npm run paint`, `sculpt` | Pictures for packets and posters, 3D models of food and figures, from `art.json` with a ComfyUI server |
| `npm run match` | Finds the camera of the main photograph and checks the layout |
| `npm run surface` | Own floor and wall materials |
| `npm run panel -- --blocks`, `panel`, `item`, `plan`, `studio` | The scene in pictures, one picture per thing, the construction plan, one object alone |
| `npm run around`, `flicker` | What one sees when turning round; surfaces that shimmer |
| `npm run walkaround`, `objects`, `check` | Holes and emptiness, single objects, movement |
| `npm run verify`, `report` | Everything at full quality, and what is still valid |
| `npm run lan` | Serves the build to the local network on port 5191 |

`WASD` walk, `Shift` run, `C` crouch, drag or double-click to look, number keys for views, `T` mood, `P` performance, `H` hide interface, `R` report this spot (saves the picture and the exact place), `F` hand torch if it is switched on.
URL options: `?view=door&mood=night&freeze&clean&pr=1&backend=webgl&sun=1.5`.

Sources and licences of all scans, models and photographs: `CREDITS.md`. Keep that file with the project: some licences require it.
