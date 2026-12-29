# Places that look lived in: lessons from a ramen counter

![A small ramen counter made with this skill](shots/ramen-counter.jpg)

Everything here was built with `room.json`, `rough.mjs` and thirty lines in `src/scene.ts`. The files are in [examples/ramen-counter](examples/ramen-counter): open them when you build a bar, cafe, shop, kitchen or office. Take over **how** it is done, not the place itself: yours has its own photograph.

## What makes such a place look real, the most important first

1. **Copy ONE photograph, from its camera.** Choose the photograph that shows most of the room. Put the camera where the photographer stood, at the same height, and place things until the same things overlap. Ten photographs of different branches give a room that is none of them.
2. **Make it as small and as full as it is.** This room is 5 x 8.4 m with a ceiling at 2.4 m and a beam at 2.14 m. Wide and empty is the most frequent mistake.
3. **Layers from front to back.** Seat, table, raised ledge, cook, worktop, shelf, wall. Every layer hides a part of the next one. If the picture shows empty floor in its middle, a layer is missing.
4. **People do something.** Hands on the lap look like dolls. `npm run people -- sit_eat 9 --table=0.33`, `stand_work 4 --as=chef`, `stand_phone 4`. Choose them by their clothes in [people.jpg](people.jpg) with `--who=`: season, country, place. Nobody twice in one view.
5. **Two kinds of light.** Warm small lamps over the guests, cold panels over the work (`K.downlight` with `0xffd2a0`, `K.lightPanel` with `0xd4e6ff`). One colour everywhere looks computed. A board with a name needs a lamp of its own half a metre before it.
6. **Middle colours, not dark ones.** Dark comes from the light. Wall `#6e5142`, not `#2a1a14`: a surface that is nearly black shows neither light nor material.
7. **Small things in number**, in groups, on every surface: `"kit": "small"`, `shelf`, `rail`, `papers`. Notices on the front of the counter: `"kit": "picture"` with `at`, `y` and `face`.
8. **Writing like there.** A name written with a brush: `"letters": "brush"`, a wooden board: `"wood": true`.

The same shop once more, every object built with Sculta ([room and 12 of its models](examples/ramen-counter-sculta), [how](engine-guide.md#models-built-with-sculta)). The camera stands where the photographer stood, and that helped as much as the better objects:

![The same counter, every object built with Sculta](shots/ramen-counter-sculta.jpg)

## In which order

1. The room, the large pieces and the camera. `node scripts/room.mjs --check` until it passes.
2. `npm run room`, open the picture **beside the photograph**, write down the three largest differences, repair these three together. Four to eight rounds of a minute each bring more than an hour of planning.
3. Usually first the brightness, then the camera, then the wood and metal, then the people, last the small things.
4. `node scripts/stands.mjs` at the end: it finds people in furniture and before cameras.

## What does not work, so do not lose time with it

- **Faces and clothes** come from one free library: few Asian faces, no winter coats, one cook. Show people from behind or from the side.
- **People do not touch things exactly.** A hand is near the bowl, not round it.
- **Measured sizes can be wrong.** When the box lies over a guest, a counter becomes 0.11 m high. Trust what you know about sizes, and say so: `"but": "the box lies over a guest"`.
- **Steam, wet surfaces, crumpled cloth, stains** are only hinted at.
- **It is no photograph.** Beside one, you see the difference at once. The aim is a place one believes while walking through it.
