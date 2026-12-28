# Photo to 3D scene: a skill for AI coding agents

Tell your AI agent what place you wish for, such as "a cozy living room" or "an Olympic tennis court", or give it a picture, and it builds a scene you can walk through in the browser, with realistic objects, materials and light: planned, built, lit and checked step by step. Made for smaller models too. Three.js WebGPU with a WebGL2 fallback.

**Built with this skill by Qwen 3.8 Flash Next, without corrections along the way:**

![A clay tennis court with full stands, seen from five places](https://cdn.jsdelivr.net/gh/j0e1an/photo-to-3d-scene-skill@774964f922d0/docs/sheet-tennis.jpg)

[More about the tennis court](#example-1-an-olympic-tennis-court) · [Best demo so far: a photorealistic Tokyo subway station, by Claude Opus 5.6](#example-2-a-tokyo-subway-station)

## Install

```sh
git clone https://github.com/j0e1an/photo-to-3d-scene-skill.git
mkdir -p ~/.claude/skills
cp -r photo-to-3d-scene-skill/skill ~/.claude/skills/photoreal-threejs-architect
```

`~/.claude/skills` is the folder of Claude Code; other agents look elsewhere, for example `~/.agents/skills`. You need [Node.js](https://nodejs.org) (tested on version 24).

Then ask for a scene:

- "Build a walkable, photorealistic hotel lobby."
- "Turn this photograph into a room I can walk in."
- "Improve the lobby in /path/to/project with the photoreal skill."

Without an agent, the starter works too: `sh skill/scripts/new-project.sh /absolute/path/to/new-project`

## How the skill works

Nobody gets a whole place right in one go. So the work is cut into small steps, and `npm run next` always says what to do now and checks the result.

The room is designed in 3D first, with everything you named and with real sizes. An image generator then paints a photograph over that layout, and this picture, always marked as generated, is what the finished room is compared with. Real photographs are searched as reference for objects, materials and light (Wikimedia Commons, Openverse and, if you have a [SearXNG](https://github.com/searxng/searxng) server, the whole web: `SEARXNG_URL`). Your own picture leads if you give one. For an exact copy of one photograph, ask for it: then its camera is measured, which takes much longer.

1. **Plan.** Real photographs as reference, chosen with you, a simple 3D model of the whole place, and a picture painted over it. You approve them together ([example](skill/examples/bathroom)).
2. **Version 1.** The whole room, walkable: real surfaces, its real light, and the simple model of every thing in its place. From here on the scene is complete at any moment and only gets better.
3. **Details, the largest things first.** Each of the few things that fill the view stands alone in a small studio beside its picture until it is right, then replaces its simple model. Then the small things, in groups. One command turns all approved simple models into exact shapes with a real CAD kernel ([replicad](https://github.com/sgenoud/replicad) on OpenCASCADE): round-overs, hollows, mirrors, glass. The AI only adds details. General things are downloaded from free collections or made from a picture.

4. **Real materials.** The AI only says what each surface is made of ("brushed concrete", "oak"). `npm run materials` finds a scanned material, colours it like the approved surface and puts it on.
5. **Movement, atmosphere,** and comparing with the photographs.

**The AI does not judge its own work.** `npm run judge` measures the scene against the approved plan and against what real things are like (a basin holds water, a mirror reflects, nothing is black behind a door). Then it gives marks for texture, detail and light, compared with the photograph. It names every fault, the worst first, and the AI repairs until the marks are good or nothing helps any more. `npm run size` looks up real dimensions, so that nothing is guessed.

You are asked three times: for photographs, which one comes closest, and whether the plan is right. If you say "thorough", every single thing gets this care and you check more steps. An existing scene can be improved without building it again.

Where things come from, freely mixed:

| | |
| --- | --- |
| Textures, skies, general models | Poly Haven, ambientCG, Amazon Berkeley Objects, Google Scanned Objects (searched together, licence and credit handled) |
| Exact objects: machines, fittings, furniture | `npm run cad`: a real CAD kernel (OpenCASCADE via replicad) driven by short JavaScript files; Sculta or three.js code also work |
| Labels, posters, views, item pictures | A [ComfyUI](https://github.com/comfyanonymous/ComfyUI) server of your own (`COMFYUI_URL`), Gemini (Nano Banana), ChatGPT, or any other image tool: without a server the commands print the prompts |
| People, alone or in crowds | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT), posed by `npm run people` |
| Irregular solid things: food, figures | From a picture to a model, with ComfyUI and Hunyuan3D |

![Left: the construction plan of a test room with size, place and order of each thing. Right: one object alone in the studio, from four sides](https://cdn.jsdelivr.net/gh/j0e1an/photo-to-3d-scene-skill@774964f922d0/docs/sheet-skill.jpg)

## Example: a modern home kitchen

![A kitchen with oak fronts, marble and a stand mixer, by day and in the evening](https://cdn.jsdelivr.net/gh/j0e1an/photo-to-3d-scene-skill@288c1dbf5700/docs/sheet-kitchen.jpg)

"Build a modern home kitchen that I can walk through in the browser." Qwen 3.8 Flash Next built the room alone in 19.5 minutes. Claude Opus 5.6 then improved light and furnishing and added two things that no model collection had: the stand mixer and the large plant, both built out of pictures with [Prisma](https://github.com/Mdx2025/prisma-render). These are unretouched captures.

[Full prompt, code and who made what](examples/kitchen) · [Download the complete scene](https://github.com/j0e1an/photo-to-3d-scene-skill/releases/tag/kitchen-example)

## Example 1: an Olympic tennis court

Qwen 3.8 Flash Next was asked for an Olympic-standard tennis court like those of recent Games, built with [Sculta](https://www.npmjs.com/package/sculta-3d). It chose the photograph, looked up the official sizes, planned the stadium and built it, without corrections along the way. It is walkable, holds about 9,000 seats, and ran at 60 frames per second on an Apple M5 Max.

The first walkable version was online after about one hour, and these pictures show the scene after about two. The language model ran on a computer with two RTX 5090 graphics cards, the image model on a Mac in the same network. Neither is required: another setup only takes a different amount of time, any capable coding agent can use the skill, and without an image server the commands print the prompts for an image tool of your choice.

These are unretouched captures of unfinished work. Space and proportions are its strong side. Materials, light and fine details are not photographic yet, and they are what the skill is being improved on next. The block-shaped people come from this version too: the skill has since learned to add realistic ones (`npm run people`). This is an unofficial demonstration, not affiliated with or endorsed by the Olympic Games, Roland-Garros or any player.

## Example 2: a Tokyo subway station

**The best demo so far.** Shinjuku-sanchōme at 21:42, built by Claude Opus 5.6. What it learned while building became the first version of this skill, and the goal since then is that smaller models reach the same level. The complete station is in this repository.

![A tiled subway platform with trains, stairs, vending machines and the upper concourse](https://cdn.jsdelivr.net/gh/j0e1an/photo-to-3d-scene-skill@774964f922d0/docs/sheet-station.jpg)

These are unretouched captures of the running scene.

### Run it

```sh
cd photo-to-3d-scene-skill
npm install
npm run build
npm run preview
```

Open http://127.0.0.1:5191. The baked light, textures and photographs are included, so there is nothing else to download. To open it from another device on your network, use `npm run lan` instead of `npm run preview`. Browsers allow WebGPU only on https or localhost, so other devices get the WebGL2 version.

### Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Walk (`Shift` runs, `C` crouches) |
| Drag, or double-click to lock the pointer | Look around |
| `1` to `5` | Jump to a view |
| `T` | Switch between 21:42 and 00:38 |
| `P` | Performance panel |
| `H` | Hide the interface |
| Touch | Left side walks, right side looks |

### What is in the scene

- An island platform with arriving, stopping and departing trains, and platform doors that open with them
- Stairs and a moving escalator to an upper concourse with ticket gates
- Two moods: at night, lamps really switch off and amber emergency lights take over
- Signs, posters, timetables and departure boards, all drawn in code
- Synthesised sound: room tone, trains, door chimes and footsteps

### How it works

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
- The skill's workflow is new. The tennis court above is the first large scene another model built with it, and it did not pass all of the skill's own checks. Extended brightness (HDR) has not been seen on such a display.
- The station is inspired by the real one and is not an exact copy.

## Credits

**[Prisma](https://github.com/Mdx2025/prisma-render) by [MDX (Mdx2025)](https://github.com/Mdx2025)** turns single photographs into the plants, pots, vases and lamps of these scenes (`npm run photo3d`). Whenever no ready 3D model exists, but pictures do, this skill builds the thing with Prisma. A really nice piece of work: have a look at it and give it a star. Apache-2.0, © 2026 MDX; it is fetched on first use, not copied into this repository.

Textures from [Poly Haven](https://polyhaven.com) and photographs from Wikimedia Commons, all CC0. Typeface: Noto Sans JP (SIL Open Font License). Details in [CREDITS.md](CREDITS.md). The skill's advice on turning a picture into three.js code follows some ideas of [img2threejs](https://github.com/img2threejs/img2threejs) (Apache-2.0). Its list of faults that give a picture away follows the "hard eye" list of [gamedev](https://github.com/Serion89/gamedev) (MIT, © 2026 Sahil Bhatt). The shops and products shown are fictional. Not affiliated with Tokyo Metro.
