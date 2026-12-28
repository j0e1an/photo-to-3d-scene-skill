# Example: a modern home kitchen

![The kitchen by day and in the evening, from four places](../../docs/sheet-kitchen.jpg)

## The prompt

> Use the skill photoreal-threejs-architect to build a modern home kitchen that I can walk through in the browser. I have no photographs and no particular place in mind. I am not available for questions during this run: make every choice yourself as the skill describes for that case, and go on until `npm run next` says that all steps are done, or until you cannot go further. At the end tell me honestly what is good and what is not.

(Only the sentence with the folder on the test computer is left out.)

## Who made what

- **Qwen 3.8 Flash Next**, alone, in 19.5 minutes: the room, its layout, the cabinets, the choice of the ready-made models and materials.
- **Claude Opus 5.6**, afterwards: the finer light, the garden behind the windows and a better cut of the wood (now part of the skill), changes in the furnishing (among them no sink in the island), and the stand mixer and the large plant, both built out of pictures with `npm run photo3d`, which uses [Prisma](https://github.com/Mdx2025/prisma-render) by [MDX](https://github.com/Mdx2025).

## Walk through it

Download `kitchen-example.zip` from the [releases](https://github.com/j0e1an/photo-to-3d-scene-skill/releases/tag/kitchen-example) (32 MB, everything included), then:

```sh
cd kitchen-example
npm install
npm run build
npm run preview
```

Open http://127.0.0.1:5191.

## The code

| File | Contents |
| --- | --- |
| `room.json` | The whole room: size, windows, materials, and every thing with its place |
| `rough.mjs` | The things drawn in code: cabinets, island, hood, pendant |
| `src/` | What `npm run room` made out of it, the settings and the list of models |
| `materials.json` | Which scanned material lies on which surface |
| `photo3d/*.json` | What was read off the pictures of the mixer and the plant: parts, outlines, height |
| `models/` | The two finished models |

The mixer was measured from three sides (front, side, top), the plant from one. The pictures themselves are not included, because they belong to others; the names of their files in `photo3d/*.json` lead nowhere here. The mixer is an unofficial likeness, not made or endorsed by any manufacturer.

## What is not good yet

The range hood is blocky, the ceiling looks slightly cloudy, and the plant has more and smaller leaves than its picture. Sources and licences: [CREDITS.md](CREDITS.md).
