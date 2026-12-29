# Daylight, water, wear, clutter and other extras

Everything here is tested and **off** until you use it. Use what the photographs show, nothing else: a shop at night needs no sun, a dry floor no puddle. Each extra costs time to draw.

| You see in the photographs | Use |
| --- | --- |
| Many small things close together with soft shadows between them | [Finer light](#finer-light) |
| A room in the evening, lit by its lamps; day and evening of the same room | [Lamps of a room](#lamps-of-a-room) |
| Sunlight on the floor, bright windows, a street by day | [Daylight](#daylight), with [the eye](#the-eye-and-bright-displays) |
| Morning to evening, or "the sun should move" | [Daylight](#daylight) with 3 to 6 positions |
| A dark place that one explores | [Hand torch](#hand-torch) |
| Pool, canal, fountain, flooded floor, wet patches | [Water](#water) |
| Church window, coloured lampshade | [Coloured glass](#coloured-glass) |
| Leaves, gravel, screws, coins, tickets, hundreds of anything | [Clutter](#clutter) |
| A floor or wall that no collection has | [Own surfaces](#own-surfaces) |
| Scuffs, streaks, rust | [Wear](#wear) |
| Three rooms or more | [Several rooms](#several-rooms) |

After any change here: `npm run try -- 01`. The light is baked again.

## Finer light

Flat surfaces from 0.1 m2 on get exact light by themselves (4 cm per pixel), you do nothing for it. Small and round things take theirs from a point every 0.6 m. That is too coarse inside a shelf. Put a box with finer light round the places in the main view where small things stand together:

```ts
export const LIGHT = { ...,  fine: [{ lo: [-2.2, 0, -4.9], hi: [2.2, 2.1, -3.6], pitch: 0.2 }] }
```

- Pitch 0.15 to 0.25 m. At most 90,000 points in a box, the bake says when it is too many. Two to four boxes are enough; do not fill the whole room.
- The box should reach 0.2 m past the things in it.

## Lamps of a room

A room made with `npm run room` needs nothing for this. Up to 25 small lamps shine live, each from its own place: a shadow falls away from the lamp, is sharp at the foot of a thing and soft farther away. Only the light that comes back from walls, floor and furniture is baked. With more lamps (a hall, a station) all of it is baked.

| In `room.json` | Effect |
| --- | --- |
| `"lamps": "evening"` | By day all lamps are off and only the windows light the room: clear direction, deep shadows. Key `T` = evening, lamps only. For rooms with large windows |
| `"downlights": 0.7` | Strength of the ceiling spots, 0 to 2. Without a number: 1, and 0.7 when a thing `hangs` from the ceiling, because the hanging lamp is then the main light |

- **A glowing globe or bulb in `rough.mjs` is a real lamp:** `k.ball(0.11, '#fffdf4', x, y, z, { emissive: '#ffefcf', emissiveIntensity: 1.6 })`. Round things of 3 to 60 cm count. A glowing panel or strip only gives a little light: add `b.light(...)`.
- **A downloaded lamp model does not shine by itself.** Put a small glowing `k.ball` where its bulb is, or a `b.light(...)`.
- In your own code: `b.light(..., 'main', { beam: 3 })` is a spot of about 65 degrees, `10` a narrow one, `{ ball: true }` shines all round.
- **Evening looks flat, no shadows?** Too many lamps fill each other's shadows. Fewer and stronger ones, `"downlights"` lower, one clear main light over the table.
- To check the shadows alone: open the page with `?mood=night&lamps=only`.

## Daylight

```ts
sun: { path: [[95, 28]] }                                              // stands still
sun: { path: [[75, 12], [95, 28], [120, 46]], seconds: 240, start: 1 } // moves along these positions and back
```

- Each position is `[direction, height]` in degrees. Direction 0 = -z, 90 = +x, 180 = +z, 270 = -x. Read both from the shadows in the photograph: a shadow as long as the thing is high means 45 degrees. Never more than 40 degrees between two positions, or shadows and soft light do not fit together.
- `strength` 8 = clear day. 3 = hazy. `sky` 1 = brightness of the blue sky beside the sun.
- The sun comes in through real openings only, and through `glass`. Build the outside: ground, the house opposite. The sky is drawn for you; do not add `K.sky()`, or use it only for distant buildings.
- For a room lit mainly by the sun, set the lamps in `LEVELS` low for the first mood and `KEY.day` to `[0, 0, 0]`: that light stands for ceiling lamps. In a room made with `npm run room`, `"lamps": "evening"` does it.
- A bright line or dots on the floor where no window is: the sun comes through a gap between wall and roof. Close it: walls and roof must overlap by a few centimetres.
- `app.sun(1.5)` in a test shows the place halfway between the second and third position.

## The eye and bright displays

- `adapt: true`: the picture gets darker when one looks at a bright window and lighter in a dark corner, within two seconds, as eyes and cameras do. In photographs it is fixed for each picture. Use it with sun or torch. Without them leave it off: the comparison with the photograph is more direct.
- `hdr: true`: on displays with extended brightness and a WebGPU browser, lamps and glints become brighter than white. Everywhere else nothing changes. **You cannot see this in your pictures**; say in the report that it was not looked at on such a display.

## Hand torch

`torch: true`. Key F. It throws real shadows, lights the dust in the air, and the light that comes back from what it hits lights the surroundings a little. Test it in the second mood from two metres before a wall: the wall must be clearly visible through the beam.

## Water

```ts
K.water(b, x0, x1, z0, z1, level, { depth: 1, color: 0x3f6f6a, ripple: 0.5, murk: 0.8 })
K.puddle(b, x, z, width, length)       // on a floor at y = 0; fifth value: another height
```

- Build the basin first, floor and four walls, and leave the hole open in the room floor (four pieces of floor round it). The water is only the surface. Add the basin to `solid`.
- `ripple` 0.1 still, 0.5 a used pool, 1.5 wind. `murk` 0.2 clear, 0.8 pool, 4 canal.
- It mirrors the room by drawing it a second time, once for **each height**. Give all water in a place the same level.
- Something that floats: make it in `buildMoving()` with `shadow: true` and call `bob(parts.ball, t, 1)` (from `./engine/water`) in `animate()`. Build it in its place, half under the surface.
- Ground near water is darker and smoother: a `K.wear(b, 'stain', ...)` along the edge.

## Coloured glass

`K.stained(0xb01818)` is a surface for `b.panel` or thin boxes. The colour also falls on floor and walls, from the sun and from lamps behind it. Strong colours; the glass is always paler than its light. Put dark lead strips between the pieces, 1 to 2 cm wide.

## Clutter

```ts
const places = K.scatter(b, 900, x0, x1, z0, z1, { near: [[3.9, -5.4], [3.9, 1]], reach: 0.5, free: 0.035, tilt: 0.5 })
b.many('leaf', places, (q) => { q.box(S(0x9a6a26, 0.7), 0, 0, 0, 0.05, 0.002, 0.03, 0) })
```

- `b.many` draws one small thing at hundreds or thousands of places at the cost of a few. Your own list works too: `[{ x, y, z, ry, size }, ...]`, for example screws along a rail.
- `near` = where such things collect: corners, thresholds, under benches. Without it they lie evenly, which looks wrong.
- Make three or four kinds with different shapes and colours, each with its own `b.many`. One kind repeated is seen at once.
- They disappear at a distance where nobody can see them. `far` as last value sets it yourself.
- For goods on shelves use `K.stock`, not this.

## Own surfaces

First `npm run find -- texture "..."`. If nothing fits, write `surfaces.json` and run `npm run surface`:

```json
[{ "id": "terrazzo_grey", "look": "polished warm grey terrazzo with small white, black and ochre chips", "size": 1.2, "rough": 0.28, "relief": 0.08 }]
```

```ts
K.scan('terrazzo_grey', { floor: true, joint: { w: 0.6, h: 0.6, gap: 0.003, color: 0x3a3834 } })
```

- The picture has **no joints**; `joint` cuts them. So the tiles have exactly the size you measured, each looks different, and the joints are real grooves. `shift: 0.5` moves every second row by half (bricks, planks). It works for downloaded textures without joints too.
- Open `public/tex/<id>_diff.jpg`. Lines, shine, or one thing that catches the eye: `npm run surface -- --only=<id>`.
- Without an image server it prints the prompt for your own image tool.

## Wear

```ts
K.wear(b, 'scuff', x, 0, z, 1.5, 2.2, { floor: true })                 // before doors, counters, machines
K.wear(b, 'streak', x, y, z, 0.8, 1.2, { ry: Math.PI / 2 })            // its UPPER edge at the window sill, pipe or vent it comes from
K.wear(b, 'rust', x, y, z, 0.1, 0.4)                                   // its upper edge at the screw or iron
K.wear(b, 'stain', x, 0, z, 1, 1, { floor: true })                     // corners, drains, below a tap
```

- Every patch has a reason you can name: feet, hands, water. No reason, no patch.
- `strength` 0.2 for a clean place, 0.45 normal, 0.7 neglected. The photograph decides.
- Never two patches of the same size beside each other: that is seen as a pattern.

## Several rooms

Build each room inside `b.room('kitchen', () => { ... })` and list it in `ROOMS` in `src/config.ts` with its box and the rooms from which one can see into it. It is not drawn from anywhere else. Walk through every door once: a room that is missing when one looks in is a missing name in `seenFrom`.

## Sides that no photograph shows

`npm run panel` shows them. Views painted one by one from words never match: each is another room with similar things. Plain boxes do not work either: an image model turns a tall box into a column and two cubes into nothing. So build a simple model with recognizable shapes: `panel.json` (what stands where, in metres) and `rough.mjs` (3 to 20 shapes for each thing; whole example in `examples/bathroom`). The outlines over the main photograph show wrong places at once. The user approves the model; `npm run panel -- --real` then gives the same views real materials. If the two differ, the model is right. Colours, light and quality come from the real photographs.

## When the user reports a spot

Key R saves a picture and a text file with the exact place. Ask for the line that begins with `spot`, then:

```sh
npm run debug -- "--spot=spot 1.200,1.600,3.400,0.210,-0.150,0,0.00"
npm run debug -- "--spot=spot 1.200,..." "--pixel=800,400"      # which surface is there
```
