# Engine guide: how to add things

Contents: [files](#files), [config](#config), [surfaces](#surfaces), [Builder](#builder), [lamps](#lamps), [prints](#prints), [openings](#openings), [solids and floors](#solids-and-floors), [moving parts](#moving-parts), [second storey](#second-storey), [new scan or material](#new-scan-or-material), [tests](#tests)

## Files

| File | Edit? | Contains |
| --- | --- | --- |
| `src/config.ts` | yes, first | Dimensions, probe grid, light levels, reflectors, views, shots |
| `src/scene.ts` | yes, most work | Palette `M`, all geometry, moving parts, floor heights. Split into modules (`shell.ts`, `props.ts`...) when it passes 300 lines, and keep its exports |
| `src/prints.ts` | yes | Every sign, poster and label |
| `scripts/check.mjs` | yes | Add tests under "this scene" |
| `index.html` | texts only | Loading sign, buttons, title |
| `src/engine/audio.ts` | for sounds | Room tone, chime, steps |
| `src/engine/materials.ts` | for `movingLight` or a new material | Shaders |
| rest of `src/engine/`, `scripts/` | no | Renderer and tools |

## Config

| Name | Rule |
| --- | --- |
| `GRID` | Light is stored on this lattice. It must enclose every place one can see from close by, plus one cell. `nx = ceil(width / pitch) + 2`, same for `ny`, `nz`; `origin` = lowest corner minus about half a cell. `pitch` 0.6. Up to about 100,000 cells is fine |
| `bakeCell` | Return false for cells inside solid ground. Saves bake time in L-shaped or two-storey scenes |
| `LEVELS` | `[day, night]` colour multipliers per lamp group. 0 = really off |
| `REFLECTORS` | Rectangles of polished floor, with exact height `y` |
| `ENV` | `pos`: open spot at eye height near the main view. `lo`/`hi`: inside faces of the main room |
| `KEY.cut` | Height just **below** the lowest beam, sign rod and lamp. Too high: big wrong shadows on the floor |
| `VIEWS` | `pos` must be a place one can stand; `pos[1]` is the eye height (1.6) |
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
b.at(x, y, z, ry, () => { ... })                          // local frame: build an object at the origin facing +z, then place it
b.rand()                                                  // repeatable random number. Never Math.random()
```

Write each object as a function `thing(b, x, z, ry)` that uses `b.at`. Build it facing +z with its foot at y = 0.

Two surfaces must never lie in the same plane: they flicker. Lift a panel 1.5 mm off its cabinet and end crossing beams at heights 10 mm apart.

## Lamps

```ts
b.span(M.white, x - .17, x + .17, y + .02, y + .11, z - .6, z + .6)                    // housing
b.rod(glow(0xfffaf0, 14, 'main', true), [x, y, z - .55], [x, y, z + .55], .0105, 10)   // visible tube
b.light([x, y - .03, z], [.05, 0, 0], [0, 0, .55], [0, -1, 0], [15, 15, 14], 'main')   // light for the bake
//      centre            half width   half length  direction   strength r g b    group
```

- The centre must be **in front of** the visible lamp (2 to 4 cm), not inside the housing.
- Total light = strength x area. A small lamp needs a high number: 0.15 m downlight `[62, 36, 14]`, 3 m twin tube `[15, 15, 14]`, 1.2 m panel `[10, 9.5, 8]`.
- Visible `gain`: tubes 8 to 15, panels 6 to 9, small LEDs 1 to 3, lit signs 0.9, lit posters 0.85 to 1.2. A gain above 1.3 on a print burns the text out.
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

Build a wall around the gap: left piece, right piece, head piece. See `wall(...)` in the starter's `shell()`. Then build the room behind (`vestibule()`): floor, walls, ceiling, a lamp of another colour, something at the end. For a stair opening, split the ceiling slab **and** the beams.

For cut-outs in a profile use `shape.holes.push(path)`. The hole must be fully inside the outline: a hole that touches or crosses it produces a slab where the gap should be.

## Solids and floors

- `solid.push({ x0, x1, z0, z1, y })`: box one cannot walk through. `y` is the floor it stands on. The walker keeps 0.24 m away by itself, so use the real size.
- `floorAt(x, z, y)`: height of the floor there, or `null`. `y` is the height of the walker's feet: use it to choose between two storeys. Steps up to 0.6 m are climbed.
- Leave 1.2 m or more between obstacles in walkways.

```ts
if (inStair(x, z)) return Math.max(0, Math.min(TOP, Math.ceil((Z0 - z) / TREAD) * RISE))   // stairs
```

## Moving parts

1. In `buildMoving()` return `{ name: 'lift', b, bake: true }`, built in its rest position. `bake: false` for vehicles that are away most of the time.
2. In `animate()` set `parts.lift.position`. Use `ease()` for doors, and real acceleration for vehicles (train: 1 m/s2).
3. When `held` is true (photographs), use a fixed, good-looking pose.
4. Moving light (headlamps, windows): write a formula in `movingLight(p, n)` in `materials.ts`, driven by a `uniform` you update in `animate()`. Copy `trainLight()` from `examples/station/src/materials.ts`.
5. Many equal parts (escalator steps): one `InstancedMesh`. See `STEP_COUNT` in the example's `main.ts`.

## Second storey

Example: `examples/station/src/ascent.ts`. Checklist: opening cut in slab and beams; `GRID.ny` covers both levels; `bakeCell` skips the solid parts; a second `REFLECTORS` entry with its `y`; `floorAt` uses the third argument; railings round the opening; `y` in the `solid` boxes upstairs.

## New scan or material

1. Pick a CC0 texture from Poly Haven. Add its name to `TEX` in `scripts/fetch-assets.mjs`, run `npm run assets`.
2. Add it to the scan list and to `MEAN` (its average linear colour) in `materials.ts`.
3. Add a `Kind` in `kit.ts`, a branch in `makeMaterial`, and a function modelled on `concreteSurface()`. Texture scale is in metres. Use `_nor_gl_` normal maps.

For the bake a surface is only its colour. Keep the average colour of the material close to the colour given to `S()`.

## Tests

In `scripts/check.mjs`, `go(x, z, yaw, keys, seconds)` walks with simulated time and returns the end position. yaw 0 looks to -z, PI/2 to -x, -PI/2 to +x, PI to +z.

```js
out.stairs = go(2, -4, 0, ['KeyW'], 12)                                    // inside page.evaluate
ok('stairs lead to the upper floor', r.stairs.y > 5, r.stairs.y.toFixed(2))  // below
```

Prove that a new test can fail: break the feature, see `FAIL`, restore it.
