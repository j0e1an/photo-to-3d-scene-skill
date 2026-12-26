# Visual review sheet

Fill this in for **each** photograph. Look at the full picture first, then at the 100% tiles from `npm run crops`. Compare with `references/shots/station-*.jpg` side by side.

0 = clearly fake or broken. 1 = game-like. 2 = believable. 3 = could be a photograph.

| # | Question | 0-1 looks like | 2-3 looks like |
| --- | --- | --- | --- |
| 1 | **Light**: is every surface shaded with a gradient? | Flat even grey, or black corners | Brighter near lamps, soft falloff, darker under benches and beams |
| 2 | **Contact**: does everything touch? | Objects float, no dark line at the foot | Thin dark contact line and a soft shadow |
| 3 | **Reflections**: does the floor show the right things? | Mirror, or none, or streaks in empty air | Lamps and signs stretched and broken by tile edges |
| 4 | **Materials**: can you name each material? | Everything is the same plastic | Tile, painted steel, bare steel, rubber and concrete differ in shine |
| 5 | **Colour**: is it calm? | Pure white, black, red | Slightly dirty whites, soft blacks, two light colours |
| 6 | **Edges**: are they clean? | Jagged, crawling, dotted lines | Smooth, with a thin highlight |
| 7 | **Prints**: are they real design? | Placeholder text, mirrored, blurry | Readable, aligned, plausible words, slight ageing |
| 8 | **Detail near the camera** (under 3 m) | Large empty surfaces, bare boxes | Joints, screws, labels, seams, handles |
| 9 | **Depth** | Everything at one distance | Something near, middle and far; the view continues through openings |
| 10 | **Logic**: could it be built and used? | Pipes ending in air, blocked doors | Every item has a support, a purpose and a way to reach it |
| 11 | **Wear** | Factory new, or noisy dirt all over | Dirt where hands, feet and water would leave it |
| 12 | **Exposure** | Blown signs, crushed shadows | Text readable on lit signs, detail in dark areas |

Then answer in writing:
- What is the first thing that gives it away as computer graphics? Fix that first.
- Cover the best object with your hand. Is the rest still good?
- Day against night: did lamps switch off, or did the picture only get darker?

Example of a useful entry: `03-bench, 8: score 1. Wall behind the bench is 3 m of empty tile. Add hydrant cabinet, conduit and a poster.`
Example of a useless entry: `Looks great, photorealistic.`

If you cannot open images, say so to the user. Do not score pictures you have not seen.
