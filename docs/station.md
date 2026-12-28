# A Tokyo subway station

[Back to the main page](../README.md)

![A tiled subway platform with trains, stairs, vending machines and the upper concourse](sheet-station.jpg)

Shinjuku-sanchōme at 21:42, built by Claude Opus 5.6. What it learned while building became the first version of this skill. The complete scene is in this repository: the files `index.html`, `src/`, `public/` and `scripts/` in the main folder. These are unretouched captures of the running scene.

## Run it

```sh
cd photo-to-3d-scene-skill
npm install
npm run build
npm run preview
```

Open http://127.0.0.1:5191. The baked light, textures and photographs are included, so there is nothing else to download. To open it from another device on your network, use `npm run lan` instead of `npm run preview`. Browsers allow WebGPU only on https or localhost, so other devices get the WebGL2 version.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Walk (`Shift` runs, `C` crouches) |
| Drag, or double-click to lock the pointer | Look around |
| `1` to `5` | Jump to a view |
| `T` | Switch between 21:42 and 00:38 |
| `P` | Performance panel |
| `H` | Hide the interface |
| Touch | Left side walks, right side looks |

## What is in the scene

- An island platform with arriving, stopping and departing trains, and platform doors that open with them
- Stairs and a moving escalator to an upper concourse with ticket gates
- Two moods: at night, lamps really switch off and amber emergency lights take over
- Signs, posters, timetables and departure boards, all drawn in code
- Synthesised sound: room tone, trains, door chimes and footsteps

## How it works

- **Baked light.** A path tracer running in the browser follows light for four bounces from 207 lamps and stores it in a 3D grid, once for each mood. The scene uses no flat ambient light.
- **Materials.** Shaders combine scanned surfaces with tile joints, dirt, scratches and polished walking lanes.
- **Image.** Ambient occlusion, screen-space reflections, temporal anti-aliasing, dust, bloom and a film stage.
- **Automatic checks.** Scripts walk through the station, take the photographs above, and fail on errors or blank images.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 5190 |
| `npm run bake` | Recompute the light, about 4 minutes on 8 CPU cores (`GPU=1 npm run bake` uses a graphics card) |
| `npm run check` | Test movement, collision, trains and controls |
| `npm run capture` | Take the seven photographs into `shots/` |
| `npm run verify` | Bake, build, check and capture |
| `npm run assets` | Download the textures and photographs again |

Run `npm run build` before `check` or `capture`, and `npm run bake` after moving geometry or lamps. The baking and test scripts need Chromium: `npx playwright install chromium`.

<details>
<summary>URL options and source files</summary>

`?view=hero|tunnel|stairs|vending|overview|concourse`, `&mood=night`, `&train=stop|approach|clear|auto`, `&pr=1.5` (pixel ratio), `&backend=webgl`, `&freeze`, `&clean`

| File | Contents |
| --- | --- |
| `src/config.ts` | Dimensions, light levels, views |
| `src/shell.ts`, `ascent.ts`, `gates.ts`, `props.ts`, `train.ts` | The station and trains |
| `src/prints.ts` | Signs, posters, weathering |
| `src/kit.ts`, `batch.ts` | Geometry builder, merging, texture atlas |
| `src/materials.ts`, `lighting.ts`, `optics.ts` | Surfaces, light, image processing |
| `scripts/bake.ts` | The path tracer |

</details>

## Limits

- The station was developed and tested with software rendering. Its frame rate on real graphics cards has not been measured; `P` shows yours.
- Touch controls and sound have not been checked on real devices.
- It is inspired by the real station and is not an exact copy. The shops and products shown are fictional. Not affiliated with Tokyo Metro.
