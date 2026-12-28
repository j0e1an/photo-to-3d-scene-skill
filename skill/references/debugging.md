# Debugging

First find out **what** you are looking at, then why. Tools, after `npm run build`:

```sh
npm run debug -- --view=hero "--pixel=820,250;60,650"   # which surface is there, exact position, colour (pixels of the 1920x1080 picture)
npm run debug -- --view=hero --buffers                  # shots/debug: main (raw render), ao, ssr (reflections), comp (combined)
npm run debug -- --view=hero --lights=820,250           # brightness there with each real-time light off
npm run lint:probes                                     # is the baked light healthy?
```

Add `--night` for the night mood. Read the buffers in this order: defect already in `main` = geometry, material or baked light. Only in `ao` or `ssr` = that pass. Only in the final picture = film stage.

## Light

| Symptom | Cause | Fix |
| --- | --- | --- |
| `lamp audit failed` | A bright surface has no `b.light`, or `nee = true` without one | Add `b.light` 2 to 4 cm in front of the lamp at the printed position |
| Lamp glows, surroundings dark | `b.light` centre is inside the housing, or its direction points into the ceiling | Move it below the housing; direction `[0, -1, 0]` |
| Everything black, `a mood baked completely black`, or `probe grid ... does not match GRID` | Lamp strengths or `LEVELS` are 0, the bake failed, or it was made for another `GRID` | Run the bake again and read its output to the last line |
| Glowing smudge on a ceiling or wall | Few rays found a tiny bright emitter | Register it with `b.light`; make the full bake |
| Soft blotches everywhere | Draft bake | Full bake. Draft quality is only for working |
| Light goes through a wall | Wall thinner than 0.15 m between a bright and a dark space | Make walls 0.2 m |
| Room looks flat | One lamp colour, no beams, no dark areas | Add beams, a second lamp colour, gaps between lamps |
| Night is only darker | `LEVELS` scales everything | Switch groups off (0), raise the emergency group |
| Change is not visible | Baked light or `dist/` is old | Bake, then build. The scripts stop when `dist/` is old and print `WARNING: src/ changed after the last bake` when the light may be old |
| Large dark shapes on the floor | `KEY.cut` is above beams or lamps, so they cast shadows | Lower `KEY.cut` |

## What the new tools say

| Message | Meaning | Do |
| --- | --- | --- |
| `HOLES: ... looking -x` | From that spot there is nothing in that direction. The picture is black there | Build the wall, or turn a panel that shows its back (`ry + Math.PI`). A `panel` is visible from one side only |
| `parts ... at least 350` | The place is emptier than a real one | Next objects of your list, services on ceiling and walls, prints. Not hidden parts |
| `has only 5 parts` | It is still a bare box | "How to build an object" in realism.md |
| `TOO DARK` in compare | Darker than the real photograph | More rows of lamps as in the photograph, paler ceiling and walls, then stronger lamps |
| `UPPER THIRD TOO DARK`, `TOO FEW BRIGHT SURFACES` | White ceiling and walls look grey | Paler `S()` colour (white paint is about 0xe8e6e0), more rows of lamps, stronger `b.light`, brighter floor (it lights the ceiling) |
| `TOO EMPTY` in compare | Large plain areas in the parts of the picture it names | See which things stand or hang there in the photograph and build them. Finer print on things you already have hardly changes it, and is not the point |
| `COLOURS TOO STRONG` | Toy colours | Mix each colour with grey, use strong colour only in prints |
| `the scene was changed afterwards` | The result belongs to an older version | Run the command again |

## Shimmer and surprises

| What you see | Reason and repair |
| --- | --- |
| `flicker` names two surfaces in the SAME place | One lies exactly in the other. Move it by 2 mm, or leave out the hidden one |
| `flicker` names one surface only | Stripes or gaps finer than a pixel at that distance: make them wider, or draw them as a print |
| Bright dots or a line of sun on the floor | Gap between wall and roof, see [light-and-water.md](light-and-water.md#daylight) |
| Water shows nothing but one colour | `murk` too high, or no basin below it |
| Coloured blotches on walls beside coloured glass | Draft light. `npm run bake` before you judge |

## Geometry

| Symptom | Cause | Fix |
| --- | --- | --- |
| Flickering patches | Two surfaces in one plane | Move one by 1.5 mm (panels) or 10 mm (beams) |
| A window or glass front is black | The wall behind the glass has no opening | Give `K.wall` an opening of the same size (`from`, `to`, `h`, `sill`) and build what is behind |
| Things inside glass invisible | The body behind the glass is a solid box | Build it hollow: back, sides, top, bottom |
| Object looks into the wall, text not visible | Built facing -z, or wrong `ry` | Front is +z. `ry`: 0 = +z, PI/2 = +x, -PI/2 = -x, PI = -z |
| Long object lies across the aisle | Its length runs along local x, and `ry` turned it | Draw a plan: with ry = PI/2, local x becomes world -z |
| Pale slab inside a doorway | The hole touches or crosses the outline of its shape | Enlarge the outline so the hole is inside |
| Sign text mirrored | Negative scale | Turn by `Math.PI` |
| Sign text stretched | Canvas and panel proportions differ | Make them equal |
| White text area burnt out | Print gain too high | Gain 0.85 to 1.0 |
| Print missing or tinted | Panel faces away, or lies behind its cabinet | Check `ry`; lift it 1.5 mm |
| Stripes that shimmer (steps, grilles) | Pattern under 30 mm with strong contrast | Bring the two colours closer |
| Handrail or escalator kinks | Built from turned boxes | Use `b.tube` and `b.profileZY` |
| Object floats | No foot, or foot above y = 0 | Add base plate and bolts at y = 0 |

## Picture

| Symptom | Cause | Fix |
| --- | --- | --- |
| Pure white picture with WebGPU | Headless Chromium does not show WebGPU canvases | Use `npm run capture -- --backend=webgpu`, which reads the picture back |
| Dotted dark lines along edges | Half-size pass reads depth between two pixels, or a triangle is very long and thin | Sample with `snap()` as in `optics.ts`; `kit.ts` already splits edges over 12 m |
| Jagged edges in a photograph | Too few frames | `--frames=12` or more |
| Double image after a jump | History not cleared | Call `optics.reset()` after moving the camera by script |
| Floor reflects something wrong | `REFLECTORS` height or `ENV` box is off | Use the exact floor height and the inside faces of the room |
| Picture too bright or dark overall | Lamp strength | Change `b.light` strengths and gains, not the exposure |

## Commands

| Symptom | Cause | Fix |
| --- | --- | --- |
| `STOP: dist/ is older than src/` | You edited or baked after building | `npm run build` |
| Bake "worked" but nothing changed | It was cut off by a timeout, and a pipe hid the exit code | Longer timeout or background; look for the `done in` line and exit code 0 |
| Capture or bake times out | Timeout of your tool too short, or too much running at once | Stop other heavy work, one job at a time, `--size=1280x720 --frames=6` |
| `every view starts where one can walk` fails | A view stands in a wall or object | Move `pos` in `VIEWS` |
| No browser found | Chromium is missing | `npx playwright install chromium`, or `CHROME=/path/to/chrome npm run ...` |
| WebGL2 on another device | Plain http address | Expected. WebGPU needs https or localhost |
| Works in `dev`, fails in build | Path without `import.meta.env.BASE_URL` | See `loadPrintAssets()` |

A graphics card is found and used by itself (remembered in `status/graphics.json`). `GPU=0` in front of a command = the processor draws, `GPU=1` = look for the card again.

## When you are stuck

1. Make the smallest scene that still shows it: comment out the calls in `buildStatic()` one by one.
2. Compare with the untouched starter. It works, so the cause is in the difference.
3. After two failed fixes, stop guessing. Write down what each tool above printed.
