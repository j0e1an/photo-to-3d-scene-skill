# Engine guide: how to add things

Contents: [files](#files), [config](#config), [surfaces](#surfaces), [Builder](#builder), [lamps](#lamps), [downloaded assets](#downloaded-assets), [prints](#prints), [openings](#openings), [solids and floors](#solids-and-floors), [objects, layout, moves](#objects-layout-moves), [moving parts](#moving-parts), [second storey](#second-storey), [new scan or material](#new-material), [tests](#tests)

## Files

| File | Edit? | Contains |
| --- | --- | --- |
| `src/config.ts` | yes, first | Dimensions, probe grid, light levels, reflectors, views, shots |
| `src/scene.ts` | yes | The building, floor heights, moving parts. Put objects into more files (`src/furniture.ts`...) when it passes 300 lines, and keep its exports |
| `src/objects.ts`, `src/layout.ts`, `src/moves.ts` | yes | What the things look like, where they stand, how they move |
| `src/build.ts` | use it, copy from it | Helpers: `wall` with openings, `glazing`, `panelCeiling`, `lightLine`, `lightPanel`, `downlight`, `pendant`, `pipe`, `hangSign`, `framed`, and `cabinet` as an example object. Colours in `C` |
| `src/prints.ts` | yes | Your signs, labels, posters, screens |
| `scripts/check.mjs` | yes | Add tests under "this scene" |
| `index.html` | texts only | Loading sign, buttons, title |
| `src/engine/materials.ts` | for `movingLight`, new materials | |
| rest of `src/engine/`, `scripts/` | no | Renderer, drawing tools (`draw.ts`), test tools |

Write files in pieces: shell first, then one object per edit. After each piece run `npx tsc --noEmit`.

## Config

| Name | Rule |
| --- | --- |
| `GRID` | Light is stored on this lattice. It must enclose every place one can see from close by, plus one cell. `nx = ceil(width / pitch) + 2`, same for `ny`, `nz`; `origin` = lowest corner minus about half a cell. `pitch` 0.6. Up to about 100,000 cells is fine |
| `bakeCell` | Return false for cells inside solid ground. Saves bake time in L-shaped or two-storey scenes |
| `LEVELS` | `[day, night]` colour multipliers per lamp group. 0 = really off |
| `REFLECTORS` | Rectangles of polished floor, with exact height `y` |
| `ENV` | `pos`: open spot at eye height near the main view. `lo`/`hi`: inside faces of the main room |
| `LIGHT` | Finer light, sun, torch, eye, bright displays: [light-and-water.md](light-and-water.md) |
| `ROOMS` | Rooms that are drawn only when seen |
| `KEY.cut` | Height just **below** the lowest beam, sign rod and lamp. Too high: big wrong shadows on the floor |
| `VIEWS` | `pos` must be a place one can stand; `pos[1]` is the eye height (1.6). `ref: '07'` = photograph in `refs/` taken from a similar place. Close things on one or both sides, free view into the depth |
| `PHOTOS` | Names of pictures in `public/photo/` that prints may use |
| `SHOTS` | `[file name, view, night]`. Use the same view once for day and once for night |

## Surfaces

`S(colour, roughness, metal, options)` makes a surface. Define surfaces once in `M` and reuse them.

| `kind` | Looks like | Notes |
| --- | --- | --- |
| `paint` (default) | Painted or bare metal, plastic, rubber | Bare metal: metal 0.75 to 0.9, roughness 0.3 to 0.45. Otherwise metal 0 |
| `floor` | 400 mm granite tiles with joints, wear, scuffs | Horizontal only |
| `tactile` | Yellow guiding blocks with studs | Horizontal, 0.3 m wide |
| `walltile` | Glazed ceramic tiles | Colour tints it |
| `concrete` | Board-marked concrete or painted plaster | Light colour = painted |
| `bed` | Damp raw concrete | Track beds, pits |
| `brushed` | Brushed steel | |
| `glass` | Clear glass with reflections and smears | `opacity` 0.08 to 0.15. Use thin boxes |
| `scan` | `K.scan(id, { floor, tint, joint })`: downloaded or own texture, with exact joints if you want | [light-and-water.md](light-and-water.md#own-surfaces) |
| `water`, `decal` | Use `K.water`, `K.puddle`, `K.wear` | [light-and-water.md](light-and-water.md) |
| `interior` | Inside of vehicles | Not lit by the bake. Only for things that move |

## Builder

All sizes in metres. Coordinates are **centres** unless the function says otherwise.

```ts
b.box(M.steel, x, y, z, width, height, depth, bevel)      // bevel default 0.003; use 0.01 for cabinets
b.span(M.tile, x0, x1, y0, y1, z0, z1, bevel)             // same box, given by its limits; best for walls and slabs
b.rod(M.steel, [x,y,z], [x,y,z], radius, segments)        // pipes, tubes, posts; 5th..: r2, open
b.tube(M.cable, [[x,y,z], ...], radius, steps, segments)  // smooth curve: cables, handrails
b.panel(print(P.sign(), 0.3), x, y, z, width, height, ry) // flat, faces +z; ry = PI/2 faces +x, -PI/2 faces -x, PI faces -z
b.disc(surface, x, y, z, radius, ry, rx)                  // rx = PI/2 faces down, -PI/2 faces up
b.profileZY(surface, poly([[z,y], ...]), x0, x1)          // side outline stretched along x: seats, stairs, escalators
b.profileXY(surface, poly([[x,y], ...]), z0, z1)          // cross-section stretched along z: rails, beams, kerbs
b.bolt(M.steel, x, y, z, radius, height, [0,1,0])         // hexagon head, last = direction it points
b.geo(surface, anyThreeGeometry, matrix)                  // LatheGeometry for bottles, TorusGeometry for rings
b.at(x, y, z, ry, () => { ... })                          // local frame: build at the origin facing +z, then place it
b.object('name', x, y, z, ry, () => { ... })              // the same, and it gets its own photograph. For every piece of equipment
b.rand()                                                  // repeatable random number. Never Math.random()
```

Write each object in `src/objects.ts`, facing +z with its foot at y = 0. The layout places it.

Two surfaces must never lie in the same plane: they flicker. Lift a panel 1.5 mm off its cabinet and end crossing beams at heights 10 mm apart.

## Lamps

```ts
b.span(M.white, x - .17, x + .17, y + .02, y + .11, z - .6, z + .6)                    // housing
b.rod(glow(0xfffaf0, 14, 'main', true), [x, y, z - .55], [x, y, z + .55], .0105, 10)   // visible tube
b.light([x, y - .03, z], [.05, 0, 0], [0, 0, .55], [0, -1, 0], [15, 15, 14], 'main')   // light for the bake
//      centre            half width   half length  direction   strength r g b    group
```

- The centre must be **in front of** the visible lamp (2 to 4 cm), not inside the housing.
- A place shown "at night" still uses the first mood for its normal lighting: a shop at 23:00 is bright. The second mood is the closed or power-saving state.
- Total light = strength x area. A small lamp needs a high number: 0.15 m downlight `[62, 36, 14]`, 3 m twin tube `[15, 15, 14]`, 1.2 m panel `[10, 9.5, 8]`.
- Visible `gain`: tubes 8 to 15, panels 6 to 9, small LEDs 1 to 3, lit signs 0.9, lit posters 0.85 to 1.2. A gain above 1.3 on a print burns the text out.
- A last argument gives the shape of the light: `{ beam: 3 }` a spot, `{ ball: true }` all round. Rooms: [Lamps of a room](light-and-water.md#lamps-of-a-room).
- Prints and dim panels do not need `b.light`. Anything with gain 3 or more does.

## Prints

```ts
export const platformSign = (n: number) => mk(1200, 250, (g, w, h) => {
  fill(g, PAPER, 0, 0, w, h)
  text(g, `Platform ${n}`, 60, h / 2, 110)
  paper(g, w, h, 5)                       // always last: paper() for prints, weather() for painted metal
})
// in scene.ts
b.panel(print(P.platformSign(2), 0.28, 0.9, 'sign'), x, y, z, 2.0, 0.417)   // canvas, roughness, gain, group
```

- The canvas and the panel must have the **same proportions** (1200:250 = 2.0:0.417), or the text is stretched.
- 500 pixels per metre or more. The largest side of one canvas is 4000.
- For the other side of a hanging sign, draw a second print and turn it by `Math.PI`. Never mirror with a negative scale.
- To change a print at run time (clock, departure board): `atlas.repaint(P.old(), P.new())`. The new canvas must have the same size. See `late()` in `examples/station/src/main.ts`.

## Openings

`K.wall(b, 'z', 4, -5, 5, 2.7, 1, surface, [{ from: -1, to: 1, h: 2.1 }])` makes a wall along z at x = 4 with a door opening; add `sill: 0.8` for a window. The sixth number (1 or -1) is the side of its thickness: away from the room. Then build what is behind, as `behindTheOpenings()` in the starter does: floor, walls, ceiling or sky, a lamp of another colour, something at the end. `npm run walkaround` finds what you forgot. For an outdoor area build the far side of the street too, and close both ends of the view with buildings. For a stair opening, split the ceiling slab **and** the beams.

For cut-outs in a profile use `shape.holes.push(path)`. The hole must be fully inside the outline: a hole that touches or crosses it produces a slab where the gap should be.

## Solids and floors

- `solid.push({ x0, x1, z0, z1, y })`: box one cannot walk through. `y` is the floor it stands on. The walker keeps 0.24 m away by itself, so use the real size.
- `floorAt(x, z, y)`: height of the floor there, or `null`. `y` is the height of the walker's feet: use it to choose between two storeys. Steps up to 0.6 m are climbed.
- Leave 1.2 m or more between obstacles in walkways.

```ts
if (inStair(x, z)) return Math.max(0, Math.min(TOP, Math.ceil((Z0 - z) / TREAD) * RISE))   // stairs
```

## Objects, layout, moves

Three lists make the scene. Each is changed on its own.

```ts
// src/objects.ts: what it looks like. At the origin, foot at y = 0, front to +z
'coat stand': (b) => { b.rod(M.wood, [0, 0, 0], [0, 1.75, 0], 0.02); ... },
// src/layout.ts: where it stands. ready: false = the simple model from rough.mjs stands there (or a grey block)
{ name: 'coat stand', x: -1.8, z: 2.1, ry: 0.4, size: [0.5, 1.75, 0.5], ready: false },
{ name: 'wall clock', x: 0, z: -4.96, y: 2.1, size: [0.3, 0.3, 0.06], ready: false },
```

- `K.placeAll(b, solid)` in `buildStatic()` puts all of it into the scene and makes it solid, except what is 6 cm high or less (rugs, mats, lines). `through: true` for what one walks under.
- `npm run walk` sends the real walker through the built room. Furniture and doors must be reachable; `walkTo: false` for what a visitor need not reach (behind a counter), `walkTo: true` for anything else that must be.
- The same name may stand in many places, each with its own line. An object may be made of smaller ones: `b.at(x, y, z, ry, () => OBJECTS['cup'](b))`.
- `npm run plan` needs `ROOM` or `ENV` to be the inside of the room. Things on a wall touch it (12 cm at most); things that hang include their rods up to the ceiling.

## Moving parts

```ts
// src/moves.ts: how it moves. Its place in src/layout.ts is where it rests
{ name: 'door left', kind: 'slide', by: [-0.9, 0, 0], speed: 0.5, accel: 0.8, trigger: 'near', near: [0, -5], radius: 2, hold: 1.5, photo: 0.9 },
{ name: 'gate', kind: 'swing', hinge: [-3.1, -2], angle: 1.4, speed: 1.2, accel: 2, trigger: 'near' },
{ name: 'tram', kind: 'drive', path: [[-4, 60], [-4, -60]], speed: 11, accel: 1.1, every: 70, stops: [{ at: 60, seconds: 15 }], photo: 18 },
{ name: 'fan', kind: 'spin', rpm: 120 },
```

- It speeds up and brakes with `accel`. A thing that drives runs its path with its front (+z) ahead, stops at `at` metres, and is away until the next start after `every` seconds.
- What one cannot walk through moves with it; doors do not close on a person. A doorway needs a floor: in `floorAt()` return 0 there when `opened('door left') > 0.6` (from `./engine/motion`).
- `npm run plan` draws the way and fails if something stands in it. Keep the way of vehicles out of the floor people walk on.
- `photo` is the state in photographs.

For anything else (escalators, water wheels, a swinging sign) write it by hand:

1. In `buildMoving()` return `{ name: 'lift', b, bake: true }`, built in its rest position. `bake: false` for vehicles that are away most of the time.
2. In `animate()` set `parts.lift.position`. Use `ease()` for doors, and real acceleration for vehicles (train: 1 m/s2).
3. When `held` is true (photographs), use a fixed, good-looking pose.
4. Moving light (headlamps, windows): write a formula in `movingLight(p, n)` in `materials.ts`, driven by a `uniform` you update in `animate()`. Copy `trainLight()` from `examples/station/src/materials.ts`.
5. Many equal parts (escalator steps): one `InstancedMesh`. See `STEP_COUNT` in the example's `main.ts`.

## Second storey

Example: `examples/station/src/ascent.ts`. Checklist: opening cut in slab and beams; `GRID.ny` covers both levels; `bakeCell` skips the solid parts; a second `REFLECTORS` entry with its `y`; `floorAt` uses the third argument; railings round the opening; `y` in the `solid` boxes upstairs.

## Two floors and ready kits

`src/engine/levels.ts` (written by `npm run room` from `below`, `joins`, `pits` in `room.json`): y = 0 is the upper floor, the lower one lies at `-PLAN.levels.depth`. `floorOf()` finds the floor under the visitor, `carry()` moves them along on an escalator. A solid may have a height: `{ x0, x1, z0, z1, y, h }`; it only blocks somebody whose body is between `y` and `y + h`.

`scripts/kits.mjs` draws the kits. In `src/layout.ts` such a line has `kit`, `opts`, `part` and `blocks` (what one cannot walk through, for example each pedestal of the ticket gates). In `src/moves.ts` a door opens `with` a train and `rides` along with it. While a train stands with open doors, its floor is in `decks` (`levels.ts`) and one can walk in; a visitor inside holds the doors, the train waits.

## Downloaded assets

`npm run find -- model|texture|sky "words"` searches these collections together (no account needed) and makes `downloads/sheet.jpg`. If one is down, the others still answer.

| Id begins with | Collection | Has | Licence |
| --- | --- | --- | --- |
| (nothing) | Poly Haven | Models (props, plants, tools, food, often old or worn), textures, skies | CC0 |
| `acg_` | ambientCG | Textures and skies | CC0 |
| `abo_` | Amazon Berkeley Objects | 6,400 modern chairs, sofas, tables, lamps, shelves, planters, rugs | CC BY 4.0 |
| `gso_` | Google Scanned Objects | 1,000 scanned real goods: packets, bowls, shoes, toys | CC BY 4.0 |

CC BY requires credit: the line that `add` writes into `CREDITS.md` stays with whatever you publish. Packets show real brands: use them as shelf goods, not as the sign or logo of your place.

 `npm run add -- model|texture|sky <id>` downloads, writes `src/assets.ts` and `CREDITS.md`, and prints the call to use.

```ts
const floor = K.scan('wood_floor', { floor: true })              // real size; { tint: 0xd8d2c2 } changes the colour, { scale: 1.2 } the size
b.object('stool', x, 0, z, 0.4, () => K.model(b, 'wooden_stool_01', 0, 0, 0, 0, { solid }))
K.model(b, 'croissant', 0.1, 0.72, 0, 1.2)                       // small things: y = height of the table top. Turn each one differently
K.model(b, 'fern_02', 0, 0, 0, 0, { part: 'fern_02_b', height: 0.7 })   // one plant out of a file with several
K.sky(b, 'modern_buildings_night', { gain: 0.3, turn: 1.6 })     // seen through windows and outdoors; turn chooses the side
```

- Models get baked light and throw baked shadows. They stand with the middle of their foot at the given point.
- Without `height` they keep their real size. Check it against the photograph all the same.
- Repeating one model is cheap to write but not free: 10,000 triangles x 40 is too much. Look at `P` in the browser; stay under about 2 million triangles in view.
- `sky` is a photograph far away: put real ground, and real things in front of it, for the first 10 to 15 m outside. `gain` about 1 for daylight, 0.1 to 0.4 for night. The sun in it gives only soft light; a sunny window needs a `b.light` there.
- Relief maps of models are left out. Lamps among the models do not shine: add `b.light` with a bright surface.
- A model from the user (`.glb`): `npm run add -- file /path/chair.glb "name, author, licence"`. Never take models from other places without a licence that allows it, and name it in `CREDITS.md`.

## Painted pictures

`art.json` lists every different printed thing; `npm run paint` makes the missing ones and `art/sheet.jpg`. It uses pictures you put into `art/mine/<id>.png`, or a ComfyUI server (`COMFYUI_URL`, or its address in `~/.config/photoreal/comfyui-url`). `--only=<id>` tries one again.

- Describe what is ON it and the colours, not the object: "potato chips with green seaweed flakes, fresh green and yellow".
- Big painted words are mostly right, small ones never. Check the names; signs that must be exact are drawn with `text()`.
- Do not cut goods or posters out of the reference photographs.
- On a wall: `b.panel(print(K.art('poster_ice'), 0.4), x, y, z, 0.73, 1.04)`. In your own drawing: `g.drawImage(K.art('id'), ...)` inside `mk()`.

If you have an image tool of your own (for example a ComfyUI MCP server with `text_to_image`), `npm run paint` is still easier, because it knows the sizes and prompts. Use your tool for a picture that `paint` cannot make: save it as `art/mine/<id>.png` and run `npm run paint`. Never set defaults, delete files or cancel jobs of others on a shared server.

Gemini (Nano Banana), ChatGPT images or any other generator work the same way: `npm run paint` prints prompt, size and file name when no server answers. The same goes for `surface`, `panel` and `item`. Which source for which thing: "Where each thing comes from" in SKILL.md.

## Exact shapes: npm run cad

A real CAD kernel (OpenCASCADE through replicad, as in FreeCAD) that you drive with plain JavaScript. `npm run cad` alone prints all its words. It is fetched once (50 MB) and only runs while you build; the finished scene contains only the shapes.

**Begin with `npm run cad -- --start`.** It writes `models/<name>.cad.mjs` for every approved simple model, with the right size, place and direction. Then open such a file and add to it:

```js
export default (c) => {
  // was there: body with a cut-out for the basin
  c.part('body', c.block(0.88, 0.71, 0.48, { edge: 0.004 }).at(0, 0.05, 0).cut(room), '#f6f5f1', { rough: 0.35 })
  // added: two doors with a gap of 3 mm, a handle bent from one bar, a seal
  for (const s of [-1, 1]) c.part(`door ${s}`, c.block(0.4365, 0.66, 0.018, { edge: 0.002 }).at(s * 0.2197, 0.07, 0.249), '#f7f6f3', { rough: 0.3 })
  c.part('handle', c.sweep([[-0.06, 0.66, 0.258], [-0.06, 0.66, 0.285], [0.06, 0.66, 0.285], [0.06, 0.66, 0.258]], 0.005, { bend: 0.01 }).at(-0.2, 0, 0), '#c8ccd0', c.chrome)
}
```

How to see a shape: **what is the outline from the front, from the side, from above, and which one stays the same all the way along?** The same from front to back: `c.plate`. The same all round: `c.turn`. A line with a thickness: `c.sweep`. Changing on the way up: `c.loft`. A curve with a name (oval, wave, gear): `c.formula`. Then `.cut` what is hollow and `.round` what a hand would touch.

- `.round` before `.cut` when a round-over fails; no two faces exactly on each other: move one by 0.0005.
- The zero point of the file stays: `K.model(b, '<name>', 0, 0, 0)`. Parts that move alone: `{ part: '<name>' }`.
- `{ glow: 1.5 }` is bright but lights nothing: add `b.light`. Patterns, prints and labels go on top in `src/objects.ts` (`K.scan`, `b.panel`).
- Not for leaves, cloth in folds, food, animals: download or `sculpt`.

## The strict judge: npm run judge

It sends rays through your room and through the approved one (`panel.json`, `rough.mjs`) and compares: missing, moved, hidden, sticking out, another shape, holes in walls, black places, black behind doors. Then it measures each finished thing against `scripts/facts.mjs`, where real things are described in numbers. Then colours and stains in the photograph 01. And it puts a person into the room (`scripts/sense.mjs`, also asked by `npm run panel` and `npm run plan`): does the face meet the mirror, does the tap reach the basin, can the door and the fridge be opened, is the switch at hand height?

- A thing that is not in that table, or really is otherwise: `"need": { "bowl": 0.1, "round": 0.3, "pieces": 8 }` or `"need": {}` in its line in `panel.json`.
- `ON PURPOSE: <photograph and why>` in its row in BRIEF.md waves a fault through. The user reads it in the report.
- It keeps the best state it has seen: `npm run judge -- --back`.

## Models built with Sculta

[Sculta](https://github.com/wrong-nebula/sculta) is a small free modelling program (GPL-3.0) that `npx` fetches at the first use; no graphics card, no account. You write what the thing consists of, it cuts, rounds and joins it exactly. Use it for made things whose shape matters: machines, taps, handles, lamps, tools, door closers, seats, railings with bends. For a plain box or shelf `b.box` is quicker, and three.js code does the same work if you know it better ([how](realism.md#from-a-picture-to-threejs-code)); for soft or grown things use a download or `sculpt`.

`models/espresso.sculta`:

```
_plan = fillet2d([(-0.2,-0.18,0.04), (0.2,-0.18,0.04), (0.2,0.18,0.04), (-0.2,0.18,0.04)], segs=6)
body  = extrude2d(_plan, 0.12, 0.42) | mat("steel", color=(0.7,0.71,0.72), metallic=0.9, roughness=0.3)
base  = extrude2d(_plan, 0.0, 0.07) | mat("plastic", color=(0.05,0.05,0.055), roughness=0.5)
back  = box(0.38, 0.14, 0.05, at=(0,0.1,0.095)) | mat("plastic", color=(0.05,0.05,0.055), roughness=0.5)
spout = tube([(0,-0.18,0.25), (0,-0.24,0.25), (0,-0.25,0.2)], r=0.012) | mat("chrome", color=(0.85,0.85,0.86), metallic=1, roughness=0.12)
knob  = cyl(0.03, 0.03, segs=40) | rot(90,0,0) | move(0.12,-0.195,0.34) | mat("red", color=(0.6,0.08,0.06), roughness=0.4)
```

`npm run sculta -- espresso`, open `shots/sculta/espresso.png`, then in `src/objects.ts`:

```ts
'espresso machine': (b) => {
  K.model(b, 'espresso', 0, 0, 0)
  b.panel(labelSurf, 0, 0.36, 0.181, 0.12, 0.03)   // print, lamps and dirt are added in code
},
```

- **Directions differ:** in Sculta z is up and the front looks to -y. In the scene that becomes y up and front to +z, by itself. The foot stands at z = 0.
- Metres. For millimetres write `units("mm")` in the first line.
- Every part has a name and its own `mat(...)`. A name that begins with `_` is a helper and does not appear.
- First the outline from the picture (`extrude2d` of a profile, `revolve`, `loft`), then round-overs (`bevel`, `fillet2d`), then the small parts: screws, slots, feet, seams. Edges without a round-over look like a drawing. Two or three rounds: look, correct single lines, run again.
- An error names the line. The page `npm run sculta -- --help-language` has every word; `-- --help-language patterns` shows how large things are put together.
- `lint[WARN|PART_INTERSECTION]` is harmless when parts are meant to sit in each other.
- Glass: `transmission=0.9`. `emissive` does not shine in the scene: add `b.light`. Colours are plain, without texture: large wooden or stone faces are better built in code with `K.scan`.
- A part that moves is a file, or a part, of its own: `K.model(b, 'door', 0, 0, 0, 0, { part: 'leaf' })`. A single part is moved to the middle of its own foot.
- **A whole room out of Sculta** works, and it came out nearer to its photograph than the same room drawn in `rough.mjs`: 66 kinds of things, 181 in the room, 1.15 million triangles ([picture](shots/ramen-counter-sculta.jpg), [room and 12 of the models](examples/ramen-counter-sculta)). What it needs:
  - One file for each kind of thing, 5 to 60 parts in it. Screws, seams, feet, handles, valves and labels make the difference, not finer round parts. Draw everything with the front to -y and turn it in room.json: `"turn": 90` looks to the right, `-90` to the left.
  - Wood and stone still come from the scans: `"is": { "#a56e2e": "varnished wood" }` with the colour written in `mat(...)`. Lamps, people and the view outside do not come from Sculta.
  - In room.json: `"up": 0.17` puts a thing on a lower board of a shelf model, `"top": 0.88` on a counter model with a tap says where its board is, `"holds": 9` says that one model is a stack of nine, `"lining": true` belongs to panels, tiles and pipes on a wall that others stand before.
  - Stacks are ONE model (ten bowls, 0.5 to 9 thousand triangles). Fine writing and noodles cost most: 7 to 32 thousand.
  - Noodles, cables, straw: many `tube()` along arcs round centres that lie a little off the middle. Points at least 2 r apart, no bend tighter than 3 r, otherwise it refuses.
  - `text3d` writes Latin letters only. Japanese or Chinese: `"kit": "picture"` with `"letters": "brush"`, or the outlines of a font as `extrude2d(..., holes=[...])`.
  - `inst()` takes the material from its first shape: write `inst(shape | mat(...), at=[...])`. `rot()` turns round the zero point: first `rot`, then `move`. `pipe`, `cyl` and `box` are centred on z unless you give `z0=0`.
- Do you have Sculta as an MCP server? Use it to try things out, but save the script in `models/` and make the model with `npm run sculta`, so that it is kept and can be changed.

## Objects out of a photograph: npm run photo3d

The quickest way to a believable plant, pot, vase, bottle, bowl, lamp, kettle or figure. No graphics card, no image server. A weak model can do it: it only points.

1. `npm run photo3d -- "parlor palm" --photo=refs/07.jpg` prints a grid over the photograph and a form, `photo3d/parlor_palm/object.json`.
2. Fill in: real height, the box round the object, its parts (box, what kind, what it is made of). For leaves: do they grow one by one, as a fan or as a feather, and where 1 to 4 of them lie.
3. The same command again. The tool cuts the object out, takes outline and colours from it, builds, lays the result over the photograph and says PASS, or what is wrong and where. Repair ONE thing, run again. After three tries without gain it takes the best one.
4. In a scene the model is added by itself: `K.model(b, 'parlor_palm', x, y, z, ry)`.

**More sides, more accurate:** one photograph does not show depth, `depth` is then only a guess. For machines and everything that is not round, look for a second picture of the SAME model, taken straight from its end, or a dimension drawing: `npm run photo3d -- "stand mixer" --side=refs/20.jpg --top=refs/14.jpg`. It prints a grid for each and asks for the outline of every part there. Smooth bodies are then built directly out of the measured outlines, and `look-side.jpg` shows the model beside the side photograph. Bowls, vases and plants do not need it. An example with three sides: `examples/kitchen/photo3d/stand_mixer.json` in the repository.

**Several at once:** `npm run photo3d -- "palm" "money tree" "hoya" --photo=refs/07.jpg` makes all forms, `npm run photo3d -- --all` builds everything without PASS at the same time. If you can start subagents: ONE object each, tell each only the name, the photograph and this section; every object has its own folder and the list of models is protected. You place them in the scene afterwards.

- The photograph decides. Good: the whole thing, from the side, nothing before it, quiet background. A restless background costs shape; use another photograph or let an image tool put the same object before white.
- Leaves are painted clean from the colours of the photograph; two colours in one leaf stay apart. Leaves shown wrongly are left out by themselves.
- One photograph shows one side. The other sides are made up: turned parts stay round, plants grow all round.
- Marks compare one side only. OPEN look.jpg and look at the lower picture, which is another side.
- Not for chairs, machines or anything with many straight edges: scan or `npm run cad`.
- The engine, [Prisma](https://github.com/Mdx2025/prisma-render) by MDX (Apache-2.0), is fetched and built once, about 1 minute, into the cache folder of the user. Without a C++ compiler it uses a portable one through `uv`.

## Models made from a picture

For irregular solid things that no collection has and that boxes cannot show: fried food, pastry, fruit, figures, soft toys, stones, carved or cast ornaments. First look with `npm run find -- model`.

```json
{ "id": "karaage", "form": "solid", "look": "one piece of fried chicken, golden brown crisp crust", "height": 0.045 }
```

`npm run sculpt` makes a picture, lets the server (Hunyuan3D) turn it into a shape, makes it light, and lays the picture on it from the front: about 1.5 minutes each. Then `K.model(b, 'karaage', x, y, z, ry)`.

- One object in each line, `height` = real height in metres.
- The colour comes from the front only: sides are a little smeared, the back is a mirror image. Turn the front to the visitor; small irregular things may be turned freely.
- Not for machines, furniture, packets, glass, wire or anything with straight edges, thin parts or text: these come out lumpy. Build them.
- LOOK at each one in `npm run studio`. A lump is worse than nothing: make it again or leave it out.
- 10 to 40 copies of a small one are fine.

## Goods

For everything that is sold, stored or displayed. The shape is ready, the picture is yours.

```ts
K.goods(b, 'bag', 'chips_salt', x, y, z, ry, { w: 0.2, h: 0.28 })        // one thing, foot at y, front to +z
K.stock(b, [{ form: 'bag', pic: 'chips_salt' }, { form: 'cup', pic: 'ramen_soy', n: 3, high: 2 }],
        { x0: -0.44, x1: 0.44, y: 0.8, z: 0.2, depth: 0.38, clear: 0.3 }) // one shelf, filled as staff do it. z = front edge
```

| Form | Real size w x h x d in m | For |
| --- | --- | --- |
| bag | 0.17 x 0.23 x 0.06 | crisps, sweets, bread, coffee, refills |
| cup | 0.096 x 0.108 | noodles, yoghurt, ice, coffee to go |
| can / bottle | 0.066 x 0.122 / 0.215 | drinks, sauces, shampoo (other w, h) |
| carton | 0.11 x 0.16 x 0.035 | sweets, medicine, cereals (0.19 x 0.28 x 0.06) |
| wrap | 0.1 x 0.095 x 0.035 | rice balls, sandwiches, cake slices |
| tray | 0.22 x 0.045 x 0.16 | meals, salads, meat. The picture is seen from above: place it at waist height or lower |
| book | 0.21 x 0.28 x 0.006 | magazines, books, folders, records (`lean: 0.15`) |

- Look which forms fill the photograph and in what proportion. Shelves with only cartons and bottles look like toys.
- `clear` = free height up to the next shelf. In shops goods reach to 3 to 6 cm below the next shelf: choose shelf distances for the goods.
- Give 5 or more kinds for each metre of shelf, equal kinds together (noodles with noodles).
- `rows: 2` is enough where one sees only the front; open tops need more.

## Matching the photograph

`match.json` holds points with their place in the main photograph (%) and in your room (m). `npm run match` finds the camera and writes `src/match.ts`, which the first view uses, with the lens of the photograph. `npm run match -- scene` checks that something stands at every point. When you learn better sizes later, correct `match.json` and run both again.

Grey blocks for the layout test come from `src/layout.ts` by themselves.

## New material

For a normal texture you need none of this: use `npm run add -- texture <id>` and `K.scan()`, see [Downloaded assets](#downloaded-assets). For a surface with its own logic (joints, water, polish):

1. `npm run add -- texture <id>`; in `materials.ts` its maps are `added['<id>'].d`, `.n` (relief), `.r` (roughness).
2. Add a `Kind` in `kit.ts`, a branch in `makeMaterial`, and a function modelled on `concreteSurface()`. Texture scale is in metres.

For the bake a surface is only its colour. Keep the average colour of the material close to the colour given to `S()`.

## Tests

In `scripts/check.mjs`, `go(x, z, yaw, keys, seconds)` walks with simulated time and returns the end position. yaw 0 looks to -z, PI/2 to -x, -PI/2 to +x, PI to +z.

```js
out.stairs = go(2, -4, 0, ['KeyW'], 12)                                    // inside page.evaluate
ok('stairs lead to the upper floor', r.stairs.y > 5, r.stairs.y.toFixed(2))  // below
```

Prove that a new test can fail: break the feature, see `FAIL`, restore it.

## People, crowds and many equal things

`npm run people -- sit 8 stand 2 clap 1 cheer 1` fetches people with photographed faces and clothes (Microsoft Rocketbox, MIT licence) and freezes each in a natural posture: `person_sit_01`, `person_stand_01` ... About 8 seconds each. `--as=sports` (also business, police, security, medical, chef, construction, pilot, fire, delivery, party) chooses clothes.

```ts
// sitting: y = TOP of the seat; standing, clapping, cheering: y = floor. ry = where they look, 0 = +z
K.crowd(b, 'visitors', seats.filter(() => b.rand() < 0.8).map((s) => ({ x: s.x, y: s.y + 0.42, z: s.z, ry: s.ry })), 'sit clap')
K.model(b, 'person_stand_01', 6.8, 0, 0.4, -Math.PI / 2)   // one person at one place
```

- 8 to 12 different people are enough for thousands of seats. Look into the photograph how many seats are free.
- Leave 0.75 m between seat rows, or knees go into the row in front. A stand needs 0.8 m a row.
- They do not move. In a place that is photographed empty, leave them out.

`b.many(name, places, make)` draws one thing at thousands of places. If there are many triangles it makes a lighter version by itself, with the same surfaces, and draws it from about six times the size of the thing on. So build ONE good seat for all rows; a second, simple seat for the back rows gets another colour, and one sees the border.

`npm run stands` looks at the finished geometry: pieces that touch nothing, and cameras that stand inside something. Something that hangs free on purpose gets `"floats": "why"` in `panel.json`.

The judge keeps the plan as it was when it first saw it. Changing `panel.json` afterwards does not raise the points. If a photograph or the user shows that the plan was wrong, add `"changed": "photo 03: ..."` or `"changed": "user: ..."` to the thing; the report lists it.

## Texture and light, measured

`npm run judge` ends with three marks of 100, measured against the main photograph:

- **TEXTURE**: how much of what has a grain in the photograph is still one plain colour (BARE PAINT), and whether pattern, colour and liveliness of each large surface agree. Paint that is smooth in the photograph costs nothing.
- **DETAIL**: how much there is to see, place by place. `shots/finish/detail.jpg` shows the five emptiest places beside the photograph.
- **LIGHT**: burnt out, flat, hard, too dark or too light places, a second mood that looks like the first.

Work on the lowest mark. `npm run finish -- --back` returns to the best looking state.

`npm run finish` cuts each large surface out of the main photograph and out of your picture, at the same place, and writes both side by side into `shots/finish/sheet.jpg`. It needs `npm run try -- 01` and `npm run judge` first.

| It says | What it means | Usual cause |
| --- | --- | --- |
| TOO PLAIN | the photograph has grain, joints, dirt; yours is one colour | paint (`S(...)`) where a scan belongs |
| TOO ROUGH | yours is far more restless | a scan with strong relief, too much `K.wear` |
| PATTERN SIZE | right liveliness, wrong size | `scale` of `K.scan`; it prints the factor |
| COLOUR, TOO LIGHT, TOO DARK | this surface against the rest of its own picture | `tint` |
| BURNT OUT, FLAT, HARD LIGHT | the whole picture | `LEVELS`, strength and size of the lamps, sun, sky |
| SECOND MOOD | day and night are the same picture | both values of a group in `LEVELS` are equal |

Numbers find a wrong size or colour. Whether it is the right MATERIAL only your eyes can tell: name what you see on the left before you look at the right.

## The line-up: npm run lineup

Your picture stands without a name between two real photographs. You say which is yours, how real it looks (1 to 10) and the three things that give it away. Each goes into the fault book with the picture of that moment; it is closed only when the same place has changed in a new picture and you have looked at both. A score above the measured marks is refused.

## Real materials without editing code

When shapes and places are right, `npm run materials` turns plain colours into scanned materials (Poly Haven, ambientCG; CC0):

1. It lists every large painted surface in `materials.json`, by name, colour and square metres.
2. You write what it IS: `"is": "brushed concrete"`. Or `"paint"`, if the photograph really shows smooth paint or plastic.
   Billboards, posters, screens: `"is": "screen: <what one sees>"`. The picture is painted (or its prompt printed) and laid upright on the board; screens and signs glow. `"glass"` and `"steel"` need no scan.
3. Run again: the best scan is downloaded, coloured like the approved surface, credited, and put on through `src/skins.json`. Damaged, mossy or cracked scans are avoided unless you ask for them.
4. `downloads/materials.jpg` shows six candidates for each surface. `-- --pick 3=C`, `-- --scale 3=0.5`, `-- --off 3`.

It works on everything painted with `S(...)` or `K.C`, on simple models, and on models of Sculta or CAD; a surface that uses `K.scan` in the code is left alone. If you change the colour in the code, run it again. Joints between tiles still need `K.scan(id, { joint })`.

## Traces of use

Dirt has a cause. Put it where the cause is, and nowhere else: dark runs below sills, taps and screws (`K.wear 'streak'`), rust below iron, scuffs from 0 to 0.3 m on walls and doors, darker skin around handles and switches, a worn path where people walk, dust on top and in corners. Then disorder with a reason: one chair turned as if somebody got up, books of different height, one of them leaning, a cup beside them, a cable to the lamp. Equal things differ a little: colour by 5 to 10 %, turn by 1 to 3 degrees.

## Fronts of buildings

A box with a picture of windows is what gives a street away first. `K.facade` builds a front from parts: walls with real openings, frames, glass, a lit or dark room behind each window, sills, cornice, shop front with goods and lamps, billboards on steel, rain marks below the sills. Windows are drawn together, so a whole street is about 200 draws.

```ts
// foot at y = 0, front to +z like every object; x is its middle. In src/objects.ts:
'corner house': (b) => K.facade(b, 0, 0, 0, {
  w: 24, h: 60, depth: 14,            // width, height above the shop, depth to the back
  style: 'glass',                     // 'brick', 'stone', 'concrete', 'glass': take the one of the photograph
  colour: 0x2e3a44,                   // or scan: '<texture id>' with scale, for real brick and stone
  storey: 3.7, bay: 1.6,              // COUNT the storeys and the windows in the photograph
  lit: 0.5,                           // share of rooms with light
  shop: { h: 5, sign: 'NORTH LINE', awning: 0x2f5a3c },     // sign: words of your own, or a picture from art.json
  boards: [{ x: 0, y: 8, w: 12, h: 18, art: 'perfume', glow: 2 },          // screen or billboard
           { x: 9, y: 6, w: 2, h: 9, art: 'hotel', blade: true }],         // sign that stands out from the wall
  dirt: 0.5, seed: 3 })
```

- **A row must be closed.** Between two buildings there is another building, not black sky. Every street ends in a building or in haze.
- No two neighbours alike: other height, style, colour, storey, seed.
- `boards` and shop windows are lamps: they light the street by themselves. Pictures come from `npm run paint`. Never a blank glowing board.
- Buildings that lean backwards in your picture while they stand upright in the photograph: `npm run match` measures that and writes `shift` (a moved lens, as photographers of buildings use). Keep it.

## Streets, views and distance

Far things must be there AND look far. Three things do that together:

1. **Everything is built, with less detail the farther it is.** Up to 40 m: real objects. 40 to 150 m: whole buildings with `K.facade`. Beyond: plain volumes with a facade print, one behind the other, to the end of the street. Last: `K.sky`, with a `radius` larger than the scene and smaller than `far` (`radius: 1200`). Its own horizon must be hidden behind buildings.
2. **The lens** (`LENS` in src/config.ts): `{ focus: 10, blur: 0.004, far: 1500 }`. Up to `focus` metres everything is sharp, also the ground at your feet. Beyond, things get the blur of a real lens, slowly more with distance; walk closer and it becomes sharp. 0.004 is natural, 0.012 looks like a portrait. Lamps and screens far away become soft discs by themselves.
3. **Haze** (`FOG`: red, green, blue, density). The value for a room (0.0045) swallows a street after 200 m. Take about 0.0008 to 0.0015, and as colour the sky just above the far end of the street in the photograph, not black.

**The mini map** (key M: small, large, hidden) shows in the corner of the page the reference picture of the place one looks at, and a plan. A click on the picture puts the visitor exactly where it was taken. `npm run build` makes it by itself from refs/, src/match.ts and panel.json. Tell the user about it: with it, somebody who has never been there can judge the scene.

Never blur a picture yourself, and never leave out what is far: a gap shows the edge of the world.
