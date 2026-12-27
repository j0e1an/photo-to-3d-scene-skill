---
name: photoreal-threejs-architect
description: Build walkable, photorealistic, real-time 3D interiors and architecture in the browser (stations, shops, lobbies, corridors, offices, garages, streets) with Three.js WebGPU/TSL and WebGL2 fallback, path-traced baked light, reflections, film look, sound and automated picture checks. Starts from photographs of the real place, ships a tested starter project, and leads step by step with a command that says what to do next and checks the result. It contains its own planning and approval steps with the user, so open it FIRST, instead of a general brainstorming or planning skill. Use when asked for a realistic, photoreal or walkable 3D scene, room, station, shop or building in Three.js.
---

# Photorealistic walkable scenes in Three.js

You do not write a renderer; it is in the starter. Your work is to **look at photographs of the real place and rebuild what you see, one small thing at a time**. Nobody gets a whole room right in one go, so you never try: first the plan, then each object alone, then the room out of finished objects. `SKILL` below means the folder this file is in.

## Do exactly this

```sh
sh SKILL/scripts/new-project.sh /absolute/path/to/new-project
cd /absolute/path/to/new-project
npm run next
```

`npm run next` prints **one step**. Do that step, then run `npm run next` again. Repeat until it prints `ALL STEPS DONE`. It reads your files and test results, so it cannot be talked round. Do not plan your own order and do not do several steps at once. Steps 2 to 4 are the design phase with the user's approval: no separate design document or plan is needed. If another skill has already written a plan, still start here and follow these steps; that plan does not replace them.

## Improving a scene that exists

Does the user want a scene **improved** that was made with this skill? Do not build it again and do not make a second project:

```sh
sh SKILL/scripts/improve-project.sh /absolute/path/to/project
cd /absolute/path/to/project
npm run next
```

The scene, the photographs and the plan stay; engine and tools become new, and the state before is kept in `<project>-before`. `npm run next` then leads through the same nine steps, but each one works on what is there. For one small change in a scene that is up to date, change it and run `npm run next`.

The skill is for any place: shop, station, church, pool, workshop, street. Daylight, a moving sun, water, coloured glass, a hand torch, loose clutter, several rooms and wear are ready to switch on ([references/light-and-water.md](references/light-and-water.md)); take what your photographs show.

The nine steps:

1. The tools work.
2. Photographs, chosen with the user.
3. Write down what is in them.
4. **Scene on paper:** what can be downloaded, camera of the main photograph, *where, when, what, who, how* in words, a **simple 3D model of the whole place, shown from four sides** and compared with the photograph (the user approves it), a **list of every thing** in it, one picture for each thing, and **its other sides** (the user approves them).
5. **Construction plan:** place, height and size of every thing, drawn from above and checked; how moving things move (way, speed, braking, stops); then the empty building with a grey block at every place (the user approves it).
6. **Objects:** each one alone in the studio, beside its picture, until it is right. A download, Sculta, code, or a model made from a picture. Then into the room, one by one.
7. **Textures** on floor, walls, ceiling and large things; then movement.
8. **Atmosphere:** lamps, brightness, reflections, sound; then rounds of comparing with the photographs, and turning round.
9. Final test.

## From pictures to an object

Never build a side that you have not seen. For each thing:

1. **A picture of it:** from the user, or found and approved by the user.
2. **Count the sides** you have for real: front, side, back, top. Look through all photographs, the user's first.
3. **All there, or the others are never seen?** Build. **Some missing?** `npm run views -- "<name>"` makes them from the real picture with an image generator, marked GENERATED.
4. **The user looks** at all things on one sheet, once, before anything is built.
5. Build, and compare all four sides in the studio.

A real photograph is always right; a generated side is only the most likely answer. Where the two disagree, follow the photograph.

## Where each thing comes from

Go down the list and take the first that gives a thing that looks like the photograph. Mix them freely in one scene.

| You need | First | Then | Then |
| --- | --- | --- | --- |
| **Surface** (floor, wall, wood, metal) | `npm run find -- texture` (Poly Haven, ambientCG) | `npm run surface` with an image generator | drawn in code |
| **General object** (chair, plant, crate, food) | `npm run find -- model` (Poly Haven, Amazon Berkeley Objects, Google Scanned Objects) | Sculta, or `sculpt` | code |
| **Made object with exact shape** (machine, tap, handle, lamp, furniture with round-overs) | **Sculta:** write `models/<name>.sculta`, then `npm run sculta -- <name>` | **three.js code** built after the picture: `b.box`, `b.geo`, or a whole `THREE.Group` with `K.three` ([how](references/realism.md#from-a-picture-to-threejs-code)) | |
| **Irregular solid object** (fried food, figure, soft toy) | `npm run find -- model` | `npm run sculpt` (picture to model, ComfyUI) | leave it out; a lump is worse |
| **Picture** (label, packet, poster, menu, view of the scene, picture of one thing) | an image generator, see below | a crop of the photograph, only as a model to build after | drawn in code |
| **Sky, view outside** | `npm run find -- sky` | an image generator | |

**Image generators.** Any of these is right; use the one you have:

1. **ComfyUI** on the user's own computer or network: `paint`, `surface`, `panel`, `item`, `views` and `sculpt` use it by themselves (`COMFYUI_URL`). Free and private. `views` and `panel` need the MiniMax-H3-Image model there (tested; FLUX Kontext failed); without it, use 2 or 3 for them.
2. **Gemini (Nano Banana)** or **ChatGPT images**, through a tool, MCP server or API that you already have. Run the same command: it prints the finished prompt, the size and the file name. Make the picture, save it there, run the command again.
3. **No tool?** Give the user the printed prompts to paste into Gemini or ChatGPT, tell them the file names, and wait for the pictures.

These two are services on the internet that may cost money: ask the user before you use them for the first time, and never send them the user's own photographs without a yes. Every generated picture is called generated.

## The goal

**Rebuild the main photograph, not a place of the same kind.** Same camera, same layout, same heights, same light, same sorts of things, equally full. A room that is "a shop with shelves" but does not line up with the photograph has failed, however clean it is. The work ends only when the main view agrees with it, or when the user accepts the difference.

## The user chooses the look

Step 2 has two questions for the user, and they matter more than anything you build later:

1. **Before searching:** do they have photographs, or a real place, brand or style in mind? Their own pictures go into `refs/mine/` and lead over all others.
2. **After searching:** show them `refs/sheet.jpg`. Which numbers are right, which ONE comes closest, what should be different?

Four more follow while changes are still cheap: the panel of views (step 4; painted views are always called invented), the pictures of the single things with their sides (step 4), the construction plan with grey blocks (step 5) and the first finished object (step 6).

Each time **stop and wait** for the answer. An error or a notice from the question tool is not an answer from the user: then ask in a normal message and end your turn. Do not guess it, do not write an approval they did not give, and do not build in the meantime. Only when the user has said that they are away, continue with your own choice, and say so at the top of your final message. If searching does not work, asking the user is the way out, not memory.

## Rules

1. **Photographs decide, not memory and not the starter.** The starter room is only a test that the tools work. Do not keep its ceiling, colours or lamps unless your photographs show the same.
2. **Never write that you saw something you did not open.** Every "I see" needs the number of the photograph.
3. **Open every picture you make**, one by one, before you write about it. "PASS" means only that no script found an error. Scripts cannot see ugliness.
   **The main view is not the scene.** A visitor turns round, looks at the floor and steps up to the wall. `npm run around` takes those pictures.
4. **One object, one picture, one judgement.** While you work on an object, forget the room. `npm run studio` shows it alone in half a minute. Only finished objects go into the room, one at a time.
5. **Never turn a camera away from a weak place, never lower a limit, never edit a test tool.** Improve the scene. What still fails is reported to the user as failed; only they can accept it.
6. **"Acceptable" and "no change needed" are not results.** Similar measurements do not mean that it looks like the photograph. The same repair written twice counts once. If you notice a defect, repair it now or list it in REVIEW.md and tell the user.
7. **Units are metres**, y = 0 is the floor, the long axis runs along z.
8. **Light comes only from lamps** with `b.light(...)`, and from the sun and sky with `LIGHT.sun`. No ambient or point lights.
9. **Nothing that people buy, open or operate is a plain coloured block.** It has a label, a joint, a handle, an inside.
10. **Download the general, build the special.** Chairs, plants, crates, clocks, food, wood, plaster: search with `npm run find` first (step 4) and take what looks like the photograph. Machines, fittings and furniture you build, with Sculta (`npm run sculta`) or in three.js code; signs you draw; packets, labels and posters get their picture from `npm run paint`; irregular solid things that no collection has (fried food, figures) come from `npm run sculpt`. Only free licences, always credited.
11. **No pure colours** (`0xffffff`, `0x000000`, `0xff0000`), and no rainbow: take the colours from the photographs.
12. **Do not edit `src/engine/`** unless a reference tells you to.
13. **Do not cut output with `tail`, `head` or `grep`.** The commands here print little, and a pipe hides the exit code. Use `npm run -s <command>`.
14. **Any change to `src/` makes earlier results invalid.** Copy the results for your final message from `npm run report`.

## Commands

| Command | What it does | Time without graphics card |
| --- | --- | --- |
| `npm run next` | The next step | 1 s |
| `npm run refs -- "search" "search"` | Finds real photographs, takes in the user's from `refs/mine/`, makes `refs/sheet.jpg` | 20 s |
| `npm run find -- model "stool"` | Searches four free collections (Poly Haven, ambientCG, Amazon Berkeley Objects, Google Scanned Objects) for models, textures and skies, makes `downloads/sheet.jpg` | 10 s |
| `npm run add -- model <id>` | Downloads it, credits it, prints how to place it. Also `texture`, `sky`, and `file` for a `.glb` of the user | 5 to 15 s each |
| `npm run match` | Finds the camera of the main photograph from points you measured; `-- grid` shows it with a ruler, `-- scene` checks your layout | 5 s |
| `npm run paint` | Makes pictures for packets, labels, posters, food from `art.json`, with ComfyUI, or prints the prompts for Gemini, ChatGPT or another image tool | 15 s per picture |
| `npm run sculpt` | Makes 3D models of irregular solid things (food, figures) from lines with `"form": "solid"` in `art.json`; needs a ComfyUI server with Hunyuan3D | 1.5 min per model |
| `npm run sculta -- name` | Builds `models/name.sculta` into an exact 3D model (round-overs, holes, bent pipes, gears) with four views; `-- --help-language` prints the language | 1 to 3 s |
| `npm run surface` | Makes floor and wall materials that no collection has, from `surfaces.json` | 30 s each |
| `npm run panel`, then `npm run panel -- --real` | ONE place from four sides: `panel.json` says what stands where, `rough.mjs` gives each thing a simple, recognizable shape (example: `examples/bathroom`), the red outlines in `check.jpg` compare it with the photograph. The user approves this model. `--real` gives the same views real materials | 3 s; `--real` 4 min |
| `npm run item -- "name"` | The picture of one thing to build it after: `--crop=07:left,top,right,bottom` out of a photograph, or painted | 5 to 20 s |
| `npm run views -- "name"` | The missing sides of one thing (front, side, back, top), made from its real picture; `--back=07:left,top,right,bottom` takes a side from a photograph | 2 min, longer when the server is busy |
| `npm run plan` | Construction plan from `src/layout.ts` and `src/moves.ts`: drawing, order of building; finds what overlaps, floats, or is hit by something that moves | 3 s |
| `npm run studio -- "name"` | One object alone in even light from four sides, beside its picture, and each side under the picture of that side. No room, no baked light needed | 25 s |
| `npm run try -- 01 03` | Draft light, build, photographs 01 and 03. Use it after every change | 30 s to 2 min |
| `npm run walkaround` | Finds holes in the building and empty areas, from everywhere one can walk | 5 s |
| `npm run objects -- --only="name"` | Photographs single objects where they stand in the room | 10 s per object |
| `npm run around` | What a visitor sees who turns round, looks down, steps close | 1 to 4 min |
| `npm run flicker` | Finds surfaces that shimmer while one walks | 1 to 4 min |
| `npm run compare` | Real photograph left, yours right, with measurements | 10 s |
| `npm run check` | Walking, doors, controls, your own tests | 20 s |
| `npm run debug -- --view=hero "--pixel=800,400"` | Says which surface is at that point | 20 s |
| `npm run verify` | Everything in final quality. Short tests first; it stops before the long photographs if one fails, and skips what already passed | 5 to 20 min, use a long timeout |
| `npm run report` | What was tested, and whether it is still valid | 1 s |

## Read when needed

| File | When |
| --- | --- |
| [references/engine-guide.md](references/engine-guide.md) | Before step 5: config, walls, lamps, downloaded assets, painted pictures, goods, prints, doors, stairs, tests |
| [references/light-and-water.md](references/light-and-water.md) | Before step 5: daylight, finer light, water, wear, clutter, coloured glass, torch, several rooms, own surfaces |
| [references/realism.md](references/realism.md) | Before steps 4 and 6: sizes, colours, **how to build an object** |
| [references/debugging.md](references/debugging.md) | Something looks wrong or a command fails |
| [references/how-it-works.md](references/how-it-works.md) | Only to change the renderer |
| `examples/station/src/` | A finished scene. Look up how a thing was solved, for example `grep -n "function vending" -A 60 examples/station/src/props.ts` |
| `references/shots/station-*.jpg` | The quality to reach (not the look: yours follows your photographs) |

**Timeouts:** many tools stop waiting after 2 minutes. Give `try` with several shots, `objects` and `capture` a timeout of 10 minutes, `verify` 20 minutes. If a command was moved to the background, wait for it; never start it twice.

If you cannot open images, tell the user at once: this work cannot be done blind.
