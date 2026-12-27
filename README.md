# Shinjuku-sanchōme, 21:42

A walkable Tokyo subway station that runs in the browser in real time, built to look like a photograph. Three.js WebGPU with a WebGL2 fallback.

![The platform at 21:42, with tiled floor reflections, hanging signs and platform doors](docs/01-hero-active.jpg)

| | |
| --- | --- |
| ![Train standing at the platform with its doors open](docs/02-train-doors-tunnel.jpg) | ![Escalator and stairs up to the concourse](docs/03-escalator-b1f.jpg) |
| ![Close-up of the vending machines](docs/04-vending-closeup.jpg) | ![The same platform after midnight, lit by a few lamps](docs/05-hero-late-night.jpg) |
| ![Symmetrical view along the platform](docs/06-wide-overview.jpg) | ![Upper concourse with ticket gates](docs/07-concourse.jpg) |

These are unretouched captures of the running scene.

## Run it

You need [Node.js](https://nodejs.org) (tested on version 24) and a current browser.

```sh
git clone https://github.com/j0e1an/sanchome-station.git
cd sanchome-station
npm install
npm run build
npm run preview
```

Open http://127.0.0.1:5191. The baked light, textures and photographs are included, so there is nothing else to download.

To open it from another device on your network, use `npm run lan` instead of `npm run preview`. Browsers allow WebGPU only on https or localhost, so other devices get the WebGL2 version.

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

## Build your own: the AI skill

[`skill/`](skill/) teaches an AI coding agent to build scenes like this one, for any kind of place. It is written for weaker models too: nobody gets a whole room right in one go, so the work is cut into small steps, and `npm run next` always says what to do now and checks the result.

1. **On paper.** Real photographs, chosen with you. Where, when, what, who and how, in words. From that a simple 3D model of the whole place that you approve from four sides ([example](skill/examples/bathroom)), a list of every thing in it, and one picture for each thing. Sides that no photograph shows (front, side, back, top) are generated from the real picture and marked, so that nothing is built by guessing.
2. **Construction plan.** Place, height and size of everything, drawn to scale and checked: what overlaps, floats, or is hit by something that moves. Doors, trains and lifts get a way, a speed and real braking.
3. **One object at a time.** Each stands alone in a small studio beside its picture until it is right: downloaded from free collections, modelled with [Sculta](https://github.com/wrong-nebula/sculta), written in three.js, or made from a picture. Then into the room, one by one.
4. **Textures, then atmosphere:** lamps, reflections, sound, and rounds of comparing with the photographs.

You are asked at five points: the photographs, the panel, the pictures of the single things, the plan and the first object. An existing scene can be improved without building it again.

Where things come from, freely mixed:

| | |
| --- | --- |
| Textures, skies, general models | Poly Haven, ambientCG, Amazon Berkeley Objects, Google Scanned Objects (searched together, licence and credit handled) |
| Exact objects: machines, fittings, furniture | Sculta scripts, or three.js code built after a picture; any `THREE.Group` can be used |
| Labels, posters, views, item pictures | A [ComfyUI](https://github.com/comfyanonymous/ComfyUI) server of your own (`COMFYUI_URL`), Gemini (Nano Banana), ChatGPT, or any other image tool: without a server the commands print the prompts |
| Irregular solid things: food, figures | From a picture to a model, with ComfyUI and Hunyuan3D |

| | |
| --- | --- |
| ![Construction plan of a test room: place, size and order of each thing, and the way of the things that move](docs/skill-plan.jpg) | ![One object alone in the studio, from four sides](docs/skill-studio.jpg) |

Copy it to the folder where your agent looks for skills, for example:

```sh
mkdir -p ~/.claude/skills
cp -r skill ~/.claude/skills/photoreal-threejs-architect
```

Then ask for a scene, such as "build a walkable, photorealistic hotel lobby". Or, for a scene you already have: "improve the lobby in /path/to/project with the photoreal skill". You can also use the starter without an agent:

```sh
sh skill/scripts/new-project.sh /absolute/path/to/new-project
```

## Limits

- Developed and tested with software rendering. Frame rate on real graphics cards has not been measured; `P` shows yours.
- Touch controls and sound have not been checked on real devices.
- The skill's current workflow is new: its tools have been tested one by one, but no AI has built a complete scene with it yet. Extended brightness (HDR) has not been seen on such a display.
- The station is inspired by the real one and is not an exact copy.

## Credits

Textures from [Poly Haven](https://polyhaven.com) and photographs from Wikimedia Commons, all CC0. Typeface: Noto Sans JP (SIL Open Font License). Details in [CREDITS.md](CREDITS.md). The skill's advice on turning a picture into three.js code follows some ideas of [img2threejs](https://github.com/img2threejs/img2threejs) (Apache-2.0). The shops and products shown are fictional. Not affiliated with Tokyo Metro.
