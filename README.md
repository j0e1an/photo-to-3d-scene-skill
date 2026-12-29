# Photo to 3D scene

**A skill for AI coding agents.** Name a place ("a modern home kitchen") or show a picture of one, and your agent builds it as a 3D scene you can walk through in the browser, with realistic objects, materials and light. Made so that smaller models can do it too.

![A kitchen with oak fronts, marble and a stand mixer, by day and in the evening](https://cdn.jsdelivr.net/gh/j0e1an/photo-to-3d-scene-skill@288c1dbf5700/docs/sheet-kitchen.jpg)

[Examples](#examples) · [Install](#install) · [How it works](#how-it-works) · [Where the objects come from](#where-the-objects-come-from) · [Limits](#limits) · [Credits](#credits)

## Install

You need [Node.js](https://nodejs.org) (tested with version 24) and a coding agent such as Claude Code or Pi.

```sh
git clone https://github.com/j0e1an/photo-to-3d-scene-skill.git
mkdir -p ~/.claude/skills
cp -r photo-to-3d-scene-skill/skill ~/.claude/skills/photoreal-threejs-architect
```

`~/.claude/skills` is the folder of Claude Code. Other agents look elsewhere, for example in `~/.agents/skills`.

Then ask for a scene:

- "Build a modern home kitchen that I can walk through in the browser."
- "Turn this photograph into a room I can walk in."
- "Improve the lobby in /path/to/project with the photoreal skill."

## Examples

| Scene | Built by | More |
| --- | --- | --- |
| **Modern home kitchen** (picture above) | Qwen 3.8 Flash Next in 19.5 minutes, then improved by Claude Opus 5.6 | [Prompt, code and who made what](examples/kitchen) · [Download the scene](https://github.com/j0e1an/photo-to-3d-scene-skill/releases/tag/kitchen-example) |
| **Japanese high school classroom** | Qwen 3.8 Flash Next: first version alone in about 27 minutes, then changes asked for by a person | [Prompt, code and who made what](examples/classroom) · [Download the scene](https://github.com/j0e1an/photo-to-3d-scene-skill/releases/tag/classroom-example) |
| **Olympic tennis court** | Qwen 3.8 Flash Next alone, in about two hours, with an early version of the skill | [About the court](docs/tennis-court.md) |
| **Tokyo subway station** | Claude Opus 5.6 | [Run it, controls, how it is made](docs/station.md) |

All pictures are unretouched captures of the running scenes.

**Japanese high school classroom**

![A classroom with rows of desks, a green board and school bags, by day and in the evening](https://cdn.jsdelivr.net/gh/j0e1an/photo-to-3d-scene-skill@2c0b4d1b7d59/docs/sheet-classroom.jpg)

**Olympic tennis court**

![A clay tennis court with full stands, seen from five places](https://cdn.jsdelivr.net/gh/j0e1an/photo-to-3d-scene-skill@774964f922d0/docs/sheet-tennis.jpg)

**Tokyo subway station**

![A tiled subway platform with trains, stairs, vending machines and the upper concourse](https://cdn.jsdelivr.net/gh/j0e1an/photo-to-3d-scene-skill@774964f922d0/docs/sheet-station.jpg)

## How it works

The agent runs `npm run next`. It names one small step, checks the result, and then names the next one, so the agent never has to plan the whole job at once.

**Rooms: finished things first.** This is the normal way.

1. The agent asks for your own picture and your wishes. A picture is welcome but not needed.
2. It searches for real photographs as a reference, and for finished 3D models.
3. It writes the room down as a list: size, windows, and every thing with its place.
4. One command builds the room, puts scanned materials on floor, walls and furniture, and works out the light. Every wall, floor and table top gets its own light picture, about 4 cm per pixel, with bounced light and soft shadows. By day the sun comes through the windows; in the evening every lamp shines from its own place and throws its own shadows (key `T`).

   ![The same kitchen by day, lit by the windows only, and in the evening, lit by its lamps only](docs/light-day-evening.jpg)

5. It looks at its own pictures and repairs the worst faults, in up to three rounds.
6. A final test checks the scene: can one walk to everything, does nothing float, are there no holes?

**Two other ways**

- **Stations, shops and halls:** two floors with stairs and moving escalators, ticket gates, signs, shop fronts, trains with opening doors are ready parts. The agent names them in one file; checks walk through every gate and up and down every stair.
- **A real place** ("Mong Kok station"): the agent collects photographs of only this place, looks at its official map, and measures the photographs: one picture gives a plan in metres, with the real size of gates, columns and signs. Then it lays its own pictures beside the real ones. The official map decides where gates, stairs and shops stand, real notice boards are read in the photographs and set anew (no part of a photograph is ever pasted into a scene), and while you walk, the corner of the page shows the real photograph of the place where you are.
- **Places without finished models,** such as streets and gardens: the agent first designs the place as a simple 3D model, and an image generator paints a photograph over it as the goal ([example of such a plan](skill/examples/bathroom)).
- **An exact copy of one photograph:** ask for it. The camera of the picture is then measured, which takes much longer.

A scene that exists can be improved without building it again.

## Where the objects come from

The agent takes the first of these that works:

| | Source | Good for |
| --- | --- | --- |
| 1 | **A finished model** from Poly Haven, Amazon Berkeley Objects or Google Scanned Objects | Furniture, dishes, lamps, small things |
| 2 | **Built out of photographs** with [Prisma](https://github.com/Mdx2025/prisma-render): one is enough, a side or top view makes it more accurate | Plants, vases, bowls, kitchen machines |
| 3 | **Drawn in code**, if needed as exact shapes with a CAD kernel ([replicad](https://github.com/sgenoud/replicad)) | Cabinets, counters, shelves, fittings |

Scanned materials and skies come from Poly Haven and ambientCG, people from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox). Sources and licences are written into the `CREDITS.md` of each scene.

**Optional helpers.** Everything works without them.

- `COMFYUI_URL`: your own [ComfyUI](https://github.com/comfyanonymous/ComfyUI) server for generated pictures. Without it, the commands print the prompts for an image tool of your choice.
- `SEARXNG_URL`: your own [SearXNG](https://github.com/searxng/searxng) server, to search the whole web for reference photographs instead of only Wikimedia Commons and Openverse.

## Limits

- Results depend on the model. Smaller ones build a whole room alone, but leave faults that a person sees at once.
- Things drawn in code look simpler than scanned ones.
- The scenes use WebGPU. Browsers allow it only on https or localhost, so another device in your network gets the WebGL2 version.

## What is in this repository

| Folder | Contents |
| --- | --- |
| [`skill/`](skill) | The skill itself. This is all you need to install |
| [`examples/`](examples) | Prompt, code and models of the kitchen and the classroom |
| [`docs/`](docs) | Pictures, and the pages about the tennis court and the station |
| `src/`, `public/`, `scripts/` | The subway station |

## Credits

**[Prisma](https://github.com/Mdx2025/prisma-render) by [MDX (Mdx2025)](https://github.com/Mdx2025)** turns photographs into the plants, vases and machines of these scenes (`npm run photo3d`). A really nice piece of work: have a look at it and give it a star. Apache-2.0, © 2026 MDX. It is fetched on first use, not copied into this repository.

Textures from [Poly Haven](https://polyhaven.com) and photographs from Wikimedia Commons, all CC0. Typefaces: Noto Sans JP and Yuji Boku (SIL Open Font License). Details in [CREDITS.md](CREDITS.md). The skill's advice on turning a picture into three.js code follows some ideas of [img2threejs](https://github.com/img2threejs/img2threejs) (Apache-2.0). Its list of faults that give a picture away follows the "hard eye" list of [gamedev](https://github.com/Serion89/gamedev) (MIT, © 2026 Sahil Bhatt). The shops and products in the station are fictional; not affiliated with Tokyo Metro.
