---
name: photoreal-threejs-architect
description: Build walkable, photorealistic, real-time 3D interiors and architecture in the browser (stations, concourses, corridors, shops, lobbies, garages) with Three.js WebGPU/TSL and WebGL2 fallback, path-traced baked light, reflections, film look, sound and automated picture checks. Ships a tested starter project, a finished example station, a gated task list and debugging tools, so any AI can follow it step by step. Use when asked for a realistic, photoreal or walkable 3D scene, room, station or building in Three.js.
---

# Photorealistic walkable scenes in Three.js

You do not write a renderer. A tested one is in `starter/`. You copy it, then spend your effort on **what is in the scene** and on **looking at the pictures**. `SKILL` below means the folder this file is in.

## Start here

```sh
sh SKILL/scripts/new-project.sh /absolute/path/to/new-project
cd /absolute/path/to/new-project
npm run bake:draft && npm run build && npm run check && npm run capture
```

Open `shots/01-hero-day.png`. It must look like `SKILL/references/shots/starter-01-hero-day.jpg`: a tiled hall with ceiling tubes reflected in the floor. If it does not, fix that first with [references/debugging.md](references/debugging.md). Do not build on a broken start.

Then open [references/build-tasks.md](references/build-tasks.md) and do the tasks **in order**. Each has a command and a "done when". Do not start a task before the one above it is done.

## The loop (repeat for every change)

| Step | Command | Needed when |
| --- | --- | --- |
| 1. Edit | `src/config.ts`, `src/scene.ts`, `src/prints.ts` | always |
| 2. Bake light | `npm run bake:draft` | geometry, colours, lamps, `GRID` or `LEVELS` changed |
| 3. Build | `npm run build` | always, also after a bake |
| 4. Photograph | `npm run capture -- --only=01 --size=1280x720 --frames=8` | always |
| 5. **Open the PNG and look** | your image viewer or file-reading tool | always |
| 6. Fix the worst thing you see | debugging table | always |

Use one shot and a draft bake while working. Use the full versions at the end of each task group: `npm run verify`.

## Rules that must not be broken

1. **Units are metres.** y = 0 is the main floor. The long axis of the scene runs along z. Use the size table in [references/realism.md](references/realism.md); never guess a size.
2. **Every lamp needs two things**: a visible glowing part `glow(..., nee = true)` and `b.light(...)` just below it. The bake stops with "lamp audit failed" if one is missing.
3. **Do not add ambient, hemisphere or point lights** to brighten a scene. All soft light comes from the bake. If it is too dark, add or strengthen real lamps.
4. **Do not edit `src/engine/`** unless a task or the debugging table says so.
5. **Never use pure colours** (`0xffffff`, `0x000000`, `0xff0000`). Use the colour table.
6. **Nothing floats and nothing is a plain box.** Everything stands on the floor, or hangs by rods from the slab, or is bolted to a wall.
7. **Openings are real.** Cut the wall or ceiling, and build a lit space behind it.
8. **Call prints as `P.name()`**, never `prints.name()`.
9. **"PASS" is not "looks real".** Scripts cannot see an ugly picture. Look at every PNG, and at 100% crops (`npm run crops`).
10. **Never claim a step worked without its output.** Do not pipe commands into `grep` or `tail` when you need the exit code: the pipe hides failures.
11. **Do not guess the cause of a defect.** Run `npm run debug` on the pixel. Guesses were wrong more often than right when this skill was made.
12. **Do not lower a limit in a script to make it pass.** Fix the scene.

## Finished means all of these

- `npm run verify` exits 0. That includes `npm run detail`: the bare starter fails it on purpose, because an empty room is not finished.
- Every photograph scores at least 2 on every line of [references/visual-review.md](references/visual-review.md), and you have written the scores down.
- `check.mjs` has one test for every feature the user asked for.
- WebGPU was photographed too: `npm run capture -- --backend=webgpu --size=1280x720`.
- Your report says what was not tested (for example real GPU frame rate, or how the sound is heard).

## What is in this skill

| Path | Use it for |
| --- | --- |
| [references/build-tasks.md](references/build-tasks.md) | The ordered task list with commands and "done when". **Read first.** |
| [references/engine-guide.md](references/engine-guide.md) | How to add walls, lamps, signs, doors, stairs, vehicles, materials. Read before editing `scene.ts` |
| [references/realism.md](references/realism.md) | Sizes, colours, layers of detail, wear, part-by-part recipes |
| [references/debugging.md](references/debugging.md) | Symptom, cause, fix. How to use the diagnostic tools |
| [references/visual-review.md](references/visual-review.md) | Scoring sheet for the photographs |
| [references/how-it-works.md](references/how-it-works.md) | The renderer: bake, materials, reflections, film. Only for engine changes |
| `references/shots/` | Target pictures. Compare yours with these |
| `starter/` | The project that `scripts/new-project.sh` copies |
| `examples/station/` | Complete source of the finished subway station in the target pictures. Read it for recipes; copy functions from it freely |

## Tools used

Node 20+ and npm; `three` 0.188 (WebGPU renderer, TSL shaders); `three-mesh-bvh` (ray tracing for the bake); TypeScript; Vite; Playwright with Chromium (bakes and photographs, works without a GPU); Poly Haven CC0 scans; CC0 photographs from Wikimedia Commons; Noto Sans JP. Keep `three` at 0.188: the shader API changes between versions.
