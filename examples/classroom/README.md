# Example: a Japanese high school classroom

![The classroom by day and in the evening, from three places](../../docs/sheet-classroom.jpg)

## The prompt

> Use the skill photoreal-threejs-architect to build a high school classroom in Japan that I can walk through in the browser. I have no photographs and no particular place in mind. I am not available for questions during this run: make every choice yourself as the skill describes for that case, and go on until `npm run next` says that all steps are done, or until you cannot go further. At the end tell me honestly what is good and what is not.

(Only the sentence with the folder on the test computer is left out.)

## Who made what

- **Qwen 3.8 Flash Next**, alone, in about 27 minutes: the first complete version, with the layout, the choice of ready-made models and materials, the writing on the board, and two rubber plants built out of single pictures with `npm run photo3d`, which uses [Prisma](https://github.com/Mdx2025/prisma-render) by [MDX](https://github.com/Mdx2025).
- **Qwen again, told by a person what looked wrong**, in about 20 minutes: one blackboard instead of two, a paper board on each side of it, English words with their Japanese meaning, bags hanging from the desks, better chairs, and narrower doors at the ends of the wall.
- **Claude Opus 5.6** named the double blackboard as a fault and removed the background sound of the template.

So this is a fair picture of how the skill is used: a first version by itself, then a few plain sentences about what to change.

## Walk through it

Download `classroom-example.zip` from the [releases](https://github.com/j0e1an/photo-to-3d-scene-skill/releases/tag/classroom-example) (72 MB, everything included), then:

```sh
cd classroom-example
npm install
npm run build
npm run preview
```

Open http://127.0.0.1:5191.

## The code

| File | Contents |
| --- | --- |
| `room.json` | The whole room: size, windows, doors, materials, and every thing with its place |
| `rough.mjs` | The things drawn in code: chairs, boards, lamps, teacher's desk |
| `src/` | What `npm run room` made out of it, the settings, the list of models, and the boards and posters (`prints.ts`) |
| `materials.json` | Which scanned material lies on which surface |
| `photo3d/*.json` | What was read off the pictures of the two plants |
| `models/` | The two finished plants |

The pictures of the plants are not included, because they belong to others; the names of their files in `photo3d/*.json` lead nowhere here.

## What is not good yet

The garden behind the windows is a Chinese one, the bookshelves are empty, and walls and ceiling look cloudy. Sources and licences: [CREDITS.md](CREDITS.md).
