# Task list

Copy this list into your own task tracker. Do the tasks in order. A task is done only when its "Done when" is true **and you saw the evidence**.

Times on a computer without a GPU (8 cores): draft bake 10 s for a room, 1 min for a station; full bake 30 s for a room, 4 min for a station; one 1920x1080 photograph 30 s to 3 min. Set your command timeout to 10 minutes or run long commands in the background. Do not run two captures or a bake and a capture together.

## Part A: plan

### T1. Write the brief
Create `BRIEF.md` in the project with these headings, all filled in:
- **Place and moment**: a specific one ("Tokyo platform, 21:42, last trains"), not "a station".
- **Size**: length, width, ceiling height in metres, from the size table.
- **Zones**: each area, and what one sees through every opening.
- **Lamps**: every type, where, colour, and what it does at night (on, dimmed, off).
- **Equipment**: at least 25 different kinds of object, each with size and how it is fixed (floor, wall, ceiling rod).
- **Prints**: at least 15 different signs, posters, labels, screens, with their exact text.
- **Moving things**: what, path, speed, sound.
- **Views**: 5 to 7 camera positions. Each needs something close (under 2 m), something in the middle and something far. One looks along the length, one is a close-up of the best object, one is the same place at night.

If you can search the web, study 5 to 10 real photographs of such a place and list 20 small things you see (cable clamps, stickers, floor drains). Put them in Equipment.
**Done when** no heading is empty and every feature in the user's request appears in the brief.

### T2. Start the project
Run the "Start here" commands of SKILL.md.
**Done when** `npm run check` and `npm run capture` print `PASS` and the picture matches the starter picture.

## Part B: space and light

### T3. Main dimensions
Edit `src/config.ts`: `ROOM`, `BAY`, `COLUMNS`, `GRID`, `REFLECTORS`, `ENV`, `KEY`, `VIEWS`, `SHOTS`. Rules for each are in [engine-guide.md](engine-guide.md#config).
**Done when** `npm run build` passes.

### T4. Grey shell
In `scene.ts` delete the furniture and signs you do not need. Build floor, walls, ceiling, beams, columns, openings and the spaces behind them. Use the starter functions as patterns. Keep `solid` boxes in step with what you build. Every opening is a real gap.
**Done when** in every picture: no sky-black holes, no wall ends in nothing, sizes look right next to a 2.1 m door.

### T5. Lamps
Place every lamp with its housing and `b.light`. Give each a `Fixture` group. Add groups in `config.ts` if needed. Use at least two colour temperatures (cool main light, warm secondary).
**Done when** `npm run bake:draft` passes the lamp audit, `npm run lint:probes` prints `ok` twice, day picture means are 90 to 165, and shapes are clear without any furniture. Light must be good **now**. Furniture does not rescue bad light.

### T6. Night
Set `LEVELS` so night switches lamps **off**, not everything down: main at about 0.2, every second fixture at 0, emergency lamps up to 8.
**Done when** the night picture has bright and dark areas, a different colour from the day, and a mean of 45 to 95.

### T7. Movement
Write `floorAt` for all levels, stairs and ramps. Add a check to `scripts/check.mjs` for each wall type, opening and stair.
**Done when** `npm run check` prints `PASS`, and no test was deleted without a new one in its place.

## Part C: detail (most of the work)

Work on one zone at a time. After each zone: draft bake, build, capture one view, **look**. Keep a list of remaining items in `BRIEF.md`.

### T8. Structure and services
Skirting, joints between panels, column base plates with bolts, beam edges, ducts with hangers, cable trays, pipes with clamps, sprinklers, speakers, cameras.
**Done when** looking up is as interesting as looking ahead.

### T9. Equipment and furniture
Build every object in the brief from its recipe in [realism.md](realism.md#recipes). At least 8 parts per small object, 40 or more for a hero object. Copy functions from `examples/station/src/` when they fit. Finish the backs of objects too.
**Done when** each object has been photographed from about 1.5 m in a temporary view and still looks real.

### T10. Prints
Draw every sign, poster, label and screen in `src/prints.ts` at 500 pixels per metre or more. Real words, a clear hierarchy, `paper()` or `weather()` last. Use photographs (CC0) for posters.
**Done when** all text is readable at 100%, correct, not mirrored, not cut off.

### T11. Moving things and sound
Return moving parts from `buildMoving()`, move them in `animate()`. Vehicles need acceleration and braking curves, never constant speed. Add matching sounds in `src/engine/audio.ts` and their light with `movingLight` in `materials.ts`.
**Done when** `check.mjs` steps simulated time and proves each movement (start, end, that it never passes through people or walls).

### T12. Wear and small mistakes
One weak tube in twelve, a poster 0.2 degrees off, stickers, scratches at hand height, dirt at the foot of walls, four shades of the same tile. Never two identical neighbours.
**Done when** `npm run detail` prints `PASS`. It compares each view with the finished station. If you think a view should be emptier on purpose (a wide open hall), say so in your report instead of changing the limits.

## Part D: judge and repair

### T13. Full quality
`npm run verify`
**Done when** the exit code is 0. Check it with `echo $?` directly after the command.

### T14. Review
`npm run crops`, then fill in the sheet in [visual-review.md](visual-review.md) for each picture, looking at the 100% crops.
**Done when** every score is written down with a reason.

### T15. Repair
Take the **lowest score** first. Find the cause with `npm run debug` and [debugging.md](debugging.md). Fix it, then repeat T13 and T14.
**Done when** no score is below 2. Expect at least three rounds. One round is never enough.

### T16. Both renderers and hand-over
`npm run capture -- --backend=webgpu --size=1280x720`. Compare with the WebGL2 pictures: they should look the same.
If wanted on the network: `npm run lan`. Browsers allow WebGPU only on https or localhost, so other devices use WebGL2 over plain http.
**Done when** you have told the user the start command, the controls, the test results and what was not tested.
