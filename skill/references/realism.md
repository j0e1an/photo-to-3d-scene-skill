# Realism: sizes, colours, detail, recipes

Contents: [how to build an object](#how-to-build-an-object), [sizes](#sizes), [colours](#colours), [layers of detail](#layers-of-detail), [logic](#logic), [wear](#wear), [prints](#prints), [recipes](#recipes)

## How to build an object

Is it sold, stored or displayed? Then use `K.goods` and `K.stock` with painted pictures ([engine-guide.md](engine-guide.md#goods)); your work is the shelf, the order and the fullness. Never boxes and cylinders in one colour.

Is it in your plan as a downloaded model? Then place that, check its size and colour against the photograph, and spend your time on the things that cannot be downloaded.

Do this for every object, with its photograph open. Has the user approved a simple model (`rough.mjs`)? Then start from it and only add:

```ts
// src/objects.ts. Directions, size and place are already right; a colour of the simple model gets a better material, null leaves its pieces out
'washbasin cabinet': (b) => {
  K.simple(b, 'washbasin cabinet', { '#b8733a': K.scan('oak_veneer'), '#d3d7d9': null })
  // now what is missing: the real hollow of the basin, round edges, hinges, the gap under the top
},
```

1. **Outline.** Is it really a box? Look at the side view: sloping front, rounded corner, thin legs, overhanging top. Curved or sloping sides: `b.profileZY`. Round things: `b.geo` with `LatheGeometry`. Soft or bent things: a `PlaneGeometry` or `BoxGeometry` with many segments whose points you move.
2. **Pieces.** Real things are assembled. Find the joints: foot, body, doors or panels with gaps of 3 to 5 mm, top, edge strips. Build each piece separately.
3. **Inside.** If one can look into it (glass, open shelf, slot), build a real hollow: back, two sides, bottom, top. Never put a solid box behind glass: everything inside would be hidden. Contents reach to the front edge and fill the space as in the photograph. Give it its own lamp if the real one has one.
4. **Print.** Every product, machine and notice has a designed face. Write ONE function with a number as input that draws many different faces, and lay it on the front as a panel 1 mm before the body:

```ts
// prints.ts: the number chooses name, colours and layout, so 20 numbers give 20 designs
export const label = (n: number) => mk(240, 300, (g, w, h) => {
  const [ground, second, ink] = INKS[n % INKS.length]
  fill(g, ground, 0, 0, w, h)
  if (n % 3 === 0) fill(g, second, 0, h * 0.6, w, h * 0.4)
  text(g, NAMES[n % NAMES.length], w / 2, h * 0.25, 44, ink, 700, 'center')
  // a picture of the contents, small text at the bottom, a round sticker on some
  paper(g, w, h, n)
})
// round things: the same print on an open cylinder, 0.3 mm larger than the body
b.geo(print(P.label(n), 0.35), new THREE.CylinderGeometry(r, r, h, 20, 1, true, -Math.PI, Math.PI * 2), new THREE.Matrix4().makeTranslation(0, y, 0))
```

5. **Order of repeated things.** People put equal things side by side: 3 to 6 of the same, then the next kind, aligned to the front edge, with small irregularities (`b.rand()`, 1 to 3 degrees) and rarely a gap. Random colours one by one look like toy blocks.
6. **Fixings and use.** Handles, hinges, screws, feet, cables to the socket, price or name plates, a sticker.
7. **Colours** from the photograph: pick them at 3 or 4 places. Most surfaces are pale and dull; strong colour is only on the prints.
8. **Look** at `npm run studio`, compare, repair the three clearest differences, look again.

Fewer finished objects are better than many bare ones. If time is short, build the objects nearest to the cameras completely and leave out others.

## From a picture to three.js code

For one object with its picture open. Write three things down first: which edge or foot everything is measured from, the real height, and what no picture shows (the inside). That is a guess: keep it plain and say so.

Its other sides are in `refs/items/<name>/sheet.jpg` (`npm run views`): real ones are facts, generated ones a likely answer.

Then go through the object part by part. For each part choose the method by what you see:

| You see | Method |
| --- | --- |
| Round, turned on a lathe: bottle, lamp, knob, vase, bell, table leg | `LatheGeometry` from half its outline. Is it open? Draw the inner wall too, back down to the bottom; never close a hole with a dark disc |
| A flat plate with an outline, holes or slots | `Shape` with `holes`, `ExtrudeGeometry` with a small `bevelSize` |
| A bent tube, cable, handle, piping | `TubeGeometry` along a `CatmullRomCurve3`, or `b.tube` |
| A body that gets thicker, thinner or changes its section: car body, shoe, bag, horn | rings of points at several heights, joined to a surface of your own `BufferGeometry` |
| Cloth, cushion, leaf, sack | a `PlaneGeometry` or `BoxGeometry` with many segments, points moved; folds and sag, never a ripple that repeats |
| The same small part many times: screws, ribs, keys, slats | one geometry and an `InstancedMesh`, or a loop |
| A box | `b.box`, or `RoundedBoxGeometry`. No real thing has knife edges: round over 1 to 5 mm |
| Print, a scale, a label | a canvas on a thin face of its own, not on the whole body |

Work in this order and look at `npm run studio` after each: **1** rough bodies until the outline agrees, **2** parts, gaps and joints, **3** round-overs and small parts, **4** colours, roughness, print and wear. Do not start with 4 to hide a wrong 1. One repair, one look; undo it if it did not help. Parts must touch: check from a second side that nothing floats.

A whole model in ordinary three.js goes into the scene like this:

```ts
import * as THREE from 'three'
import * as K from './build'
'desk lamp': (b) => {
  const g = new THREE.Group(), brass = new THREE.MeshStandardMaterial({ color: 0xa8894f, roughness: 0.35, metalness: 1 })
  g.add(new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.09, 0.012], [0.015, 0.03], [0.012, 0.3]].map(([r, y]) => new THREE.Vector2(r, y)), 48), brass))
  K.three(b, g)          // { height: 0.45 } gives it its real height
},
```

`K.three` keeps shape, colour, roughness, metal, glass and canvas pictures, gives baked light and shadows, and works with groups and `InstancedMesh`. A glowing round thing (`emissive`, 3 to 60 cm) becomes a real lamp; other lamps need `b.light`. It leaves out relief maps, own shaders and animation (use `src/moves.ts`). A picture from a file must be loaded already: draw it with `K.art` instead.

**More help for one important object:** [img2threejs](https://github.com/img2threejs/img2threejs) (Apache-2.0) is a whole skill for rebuilding the object in one picture as three.js code; the advice above follows some of its ideas. It is large and has its own steps and state. Use it only if it is installed already or the user wants it, for a single object, in a folder outside this project, with its procedural profile (its textured one uses a paid service). Then copy the finished function into `src/`, hand its group to `K.three`, and go on with `npm run next` here.

## Sizes

| Element | Metres |
| --- | --- |
| Eye height standing / crouching | 1.60 / 1.05 |
| Ceiling: corridor / platform / lobby | 2.6 to 3.0 / 3.5 to 4.5 / 3.0 to 5.0 |
| Door | 0.9 x 2.1; double sliding 1.9 x 2.15 |
| Stair rise / tread | 0.16 to 0.175 / 0.28 to 0.35 |
| Handrail | 0.88, second one at 0.66; tube radius 0.017 to 0.02 |
| Railing, glass barrier | 1.10 |
| Escalator | 30 degrees, step 0.40 deep, 0.60 to 1.00 wide, 0.5 m/s |
| Column | 0.5 to 0.8 wide, every 4 to 8 |
| Beam | 0.3 to 0.4 wide, 0.4 to 0.6 deep |
| Skirting | 0.10 high, 0.012 thick |
| Floor tile / wall tile / ceiling panel | 0.3 to 0.6 / 0.10 to 0.15 / 0.6 |
| Guiding path | 0.30 wide |
| Fluorescent tube | radius 0.0105 to 0.0125, length 1.1 to 1.2 |
| Seat height / depth / width per person | 0.42 / 0.44 / 0.45 to 0.52 |
| Vending machine | 1.0 wide, 1.83 high, 0.74 deep |
| Litter bin | 0.48 x 0.9 x 0.42 |
| Hung sign: underside | 2.4 or more above floor |
| Poster B1 / wide | 0.73 x 1.03 / 2.4 x 1.4, centre at 1.5 |
| Light switch, card reader | 1.0 to 1.1 high |
| Train car | 2.8 wide, 18 to 20 long, floor level with platform |
| Rails | gauge 1.435, rail head 1.1 below platform |
| Platform screen door | 1.25 to 1.3 high |

## Colours

A camera never records pure colours on matte surfaces.

| Surface | Wrong | Right | Roughness, metal |
| --- | --- | --- | --- |
| White enamel, sign | `0xffffff` | `0xd6d8d1` to `0xe2e1d8` | 0.34, 0 |
| White tile | `0xffffff` | `0xdedbd0` | 0.22, 0 |
| Painted ceiling | `0xffffff` | `0xdad9d2` | 0.85, 0 |
| Raw concrete | `0x888888` | `0x8f8b81` | 0.88, 0 |
| Granite floor | `0xaaaaaa` | `0xb7b3a8` | 0.30, 0 |
| Rubber, asphalt | `0x000000` | `0x1b2122` to `0x282727` | 0.72, 0 |
| Red | `0xff0000` | `0xb9382a`, `0x9c3226` | 0.4, 0 |
| Safety yellow | `0xffff00` | `0xd19a1b` to `0xe0a72a`, four shades mixed | 0.62, 0 |
| Green | `0x00ff00` | `0x4f8f63` | 0.4, 0 |
| Steel | `0xffffff` | `0xb4b6b4` | 0.30, 0.88 |
| Dark steel, brackets | `0x444444` | `0x6c6e6d` | 0.42, 0.82 |
| Galvanised duct | `0xcccccc` | `0xa9aca8` | 0.42, 0.75 |

Light: cool tube `0xfffaf0`, warm ceiling panel `0xfff0da`, downlight `0xffdcae`, emergency `0xffb765`. Three main colours in a scene, plus one accent used rarely.

## Layers of detail

Real places have all seven layers in every view. Build them in this order. `npm run walkaround` counts what one sees.

| Layer | Examples | Part size |
| --- | --- | --- |
| 1. Structure | slab, beams, columns, openings | over 1 m |
| 2. Lining | tile, coloured band, skirting, panel joints, expansion joints | 0.1 to 1 m |
| 3. Services | lamps, ducts, pipes, cable trays, sprinklers, speakers, cameras | 0.05 to 1 m |
| 4. Equipment | benches, machines, bins, cabinets, clocks, railings | 0.3 to 2 m |
| 5. Prints | signs, posters, maps, labels, screens, stickers | 0.05 to 2 m |
| 6. Fixings | bolts, base plates, clamps, brackets, hinges, handles, locks, cables | under 0.05 m |
| 7. Wear | dirt, scratches, weak lamp, small misalignment | |

`npm run walkaround` counts what one sees from a typical place in the room. There is no limit to reach: a packed station shows 692 parts, a clean sports court far fewer. How full your place must be is in its photograph; `npm run compare` measures it (TOO EMPTY). Never add pebbles, plates or stickers to raise a number.

## Logic

- Every load has a path to the ground: slab, beam, column, base plate, floor.
- Every pipe, cable and duct starts and ends at something, or goes through a wall.
- Hung things have rods up to the **slab**, not to thin air. Cables sag between supports.
- Doors have a frame, a handle, a lock and a sign. Behind them is a space.
- Glass shows real things behind it: bottles in the machine, seats in the train.
- Reflections, shadows, glow and light beams come from the renderer (`glass`, `REFLECTORS`, `b.light`). Never build them as white lines, streaks or dark patches: they look like sticks.
- Backs and undersides are finished: louvres, service panels, cable to the socket.
- Signs point to where the thing really is.
- Shared numbers live once in `config.ts`: train doors, platform doors and floor marks use the same list.

## Wear

- `weather()` on every painted panel, with variants 0, 1, 2 so neighbours differ.
- One lamp in twelve weaker and warmer. One poster turned by 0.003 rad.
- Dirt where feet, hands and water come: foot of walls, round handles, under pipes, floor edges. `K.wear` makes it, see [light-and-water.md](light-and-water.md#wear).
- A little randomness from `b.rand()` in rotation (up to 0.015 rad) for repeated loose items.
- Less is better. Heavy dirt on everything looks as fake as none.

## Prints

- Look for a real layout first: big symbol, main words, small second language, line colour, number in a ring.
- Two type sizes with a clear difference (ratio 2 or more). Generous margins. Everything on common left edges.
- Posters: CC0 photograph over the whole area, dark gradient where text goes, one headline, one small line, a strip with the details.
- Do not use real brands or people. Invent names.
- Screens show plausible content and a time that fits the mood.

## Recipes

Function names refer to `examples/station/src/`. Find them with `grep -n "function vending" -r examples/station/src`. Its imports differ slightly from the starter: in your project `kit`, `art` and `batch` live in `./engine/`, and fixture groups such as `vend`, `led`, `hall` must first be added to `Fixture` and `LEVELS` in your `config.ts`.

| Object | Built from | Example |
| --- | --- | --- |
| **Ceiling lamp** | Housing, two lit slanted reflectors, 2 x 3 tubes (r 0.0105), sockets at each end, two rods to the slab, one `b.light` | `shell.ts luminaires` |
| **Column** | Core, rubber foot 0.16, steel ring, three enamel panels with 6 mm joints, colour band 0.18, capital; base plate 0.94 with 12 bolts and nuts; name strip on two sides; three conduits with clamps every 0.95 and a junction box | `shell.ts columns` |
| **Ceiling services** | Duct with flanges and hangers, cable tray with rungs, bundle of 5 cables, red pipe with clamps | `shell.ts services` |
| **Vending machine** | Carcass round a real recess 0.17 deep, 3 shelves, 24 turned bottles and cans with labels, price strips, buttons, inner lamp, glass, header, delivery flap, coin slot, lock, louvred back, cable | `props.ts vending, bottle` |
| **Bench** | Curved seat outline 16 mm thick stretched 0.45 wide, steel beam, two feet with plates and bolts, armrests between seats, one seat in another colour | `props.ts bench, seatShape` |
| **Bins** | Two bodies, coloured lids, round openings with ring and dark inside, label, plinth, panel on the back | `props.ts bins` |
| **Hung sign** | Dark case 0.13 deep, two prints 1.5 mm in front, two rods with collars, a sagging cable | `props.ts hang` |
| **Clock** | Open cylinder, two round discs, steel ring (torus), rod | `props.ts clock` |
| **Information board** | Two posts with foot plates, panel, coloured head, map and timetable, glass, both sides | `props.ts infoBoard` |
| **Extinguisher, hydrant, defibrillator** | Turned body with hose and label; cabinets with prints and red lamp | `props.ts extinguisher, buildProps` |
| **Camera, speaker, monitor** | Rod, base, dark half dome; box with grille; screen with hood and cable | `props.ts buildProps` |
| **Lit poster** | Steel case, inner frame, print 1.25 gain in group `ad`, two supply cables | `props.ts wallFurniture` |
| **Stairs** | Exact rise and tread, steel nosing with grip strip, side strings, two-height handrails with brackets, closed underside, landing | `ascent.ts stairs, stairY` |
| **Escalator** | Truss, moving steps with cleats and yellow edges, combs, skirts, glass balustrade with round ends, continuous handrail, lit skirt line | `ascent.ts escalator, buildStep, stepPose` |
| **Upper hall** | Panel ceiling with light panels and downlights, glass railing with posts, ticket gates, posters on the end wall | `ascent.ts concourse` |
| **Platform doors** | Fixed panels with glass, headers, sliding leaves on the train's door positions | `gates.ts` |
| **Train** | Curved body section, real door and window holes, interior with seats, poles, straps, adverts, lamps, number, running gear, nose | `train.ts` |
| **Train movement** | Arrive, brake, doors, dwell, leave as one function of time | `trains.ts evaluate` |
| **Tunnel** | Portal wall with ladder and signs, curved lining, lamps every few metres, cables | `shell.ts headwall, tunnels` |

See also `cabinet()` in the starter's `src/build.ts`: a box became 20 parts.
