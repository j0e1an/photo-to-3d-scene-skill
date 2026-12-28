# How the renderer works

Read this only to change `src/engine/` or `scripts/bake.ts`. Everything here is implemented in the starter; the code is the reference.

## One frame

1. `lighting.ts`: fog, one shadow-casting overhead light (floors only, contact shadows; only where the lamps are not live, see below), one 384-pixel reflection cube of the lit scene, filtered with PMREM. No ambient light of any kind.
2. `materials.ts`: every material gets diffuse light from the baked probes and specular light from the reflection cube.
3. `optics.ts`, all in linear HDR: scene with 8-sample jitter; linear depth; half-size ambient occlusion; half-size screen-space reflections on `REFLECTORS`; combine; temporal anti-aliasing (closest-depth reprojection, Catmull-Rom history, YCoCg variance clipping); dust; five-level bloom; film stage (lens, vignette, tone curve, desaturation, shadow lift, sRGB, grain).

## Baked light (`scripts/bake.ts`)

- The scene becomes triangles in a `three-mesh-bvh` tree, traced in a WebGL2 shader.
- Each probe sends 256 directions, 4 bounces. At each hit, 8 candidate lamps are weighted and one is tested with a **real shadow ray**. Never replace the shadow ray by a formula: that flattens all shadows.
- 80% of candidates come from nearby lamps, 20% from all, with exact probabilities. Without this, scenes with many lamps get blotches.
- Both moods use the same paths and go into two files, `active.bin` and `night.bin`: six directions per cell (+x -x +y -y +z -z), half floats.
- Cells inside solids are detected and filled from their neighbours, so walls do not go dark.
- Lamps registered with `nee = true` are not counted again when a ray hits them by chance.
- **Light pictures** (`src/engine/lightmap.ts`): every flat surface larger than 0.1 m2 (floor, wall, ceiling, table top, cupboard) gets a picture of its own light, 4 cm per pixel, coarser in very large places. `findCharts()` finds the surfaces during the bake, `applyLightmap()` puts them on when the scene starts; both compare planes, so nothing has to be named. The light points then only serve small, round and moving things and the small bumps of a material. Light straight from a lamp or window and bounced light are kept apart: only the second is smoothed, and never across a wall. Pixels hidden behind a wall or inside a thing take their neighbour's light; where nothing is known the light points stay. Compare with `?lightmap=0`. Bake switches: `--texel=0.04 --rays=256 --surfaces=0`.
- **Live lamps** (`src/engine/lamps.ts`): in a room (`b.indoors`) with at most 25 small lamps the straight light of each lamp is worked out for every pixel. All lamps share one shadow sheet of 4096 pixels, drawn once at the start: one texture, because WebGL2 allows 16. 12 looks find what stands in the way, 28 more blur the edge by lamp size and distance. The surface's own plane is taken into account, so it does not shade itself. Beyond 60 to 70 degrees from the axis the bake takes over (`EDGE`); bake and viewer ask the same `liveLamps()`. `public/bake/lamps.json` says how many lamps the bake left out: an older bake has no such file, and then nothing is added twice.
- `BOUNCE` in `bake.ts` = 0.35: this much of the reflected lamp light stays in such rooms. Not physics but taste: in a white room the full amount fills every shadow.
- `auditLamps()` compares glowing surfaces with registered lamps. It replaced a statistic on bright cells, which missed planted faults and also flagged good bakes.

## Extras

- `sun.ts` holds sun and sky as plain numbers. The baker traces the sky and the light that comes back from sunlit surfaces; the direct sun is a real-time shadow light. Both use the same formula, so they agree. Every position on the path is one more frame in the light files; between two frames the light is mixed.
- All frames lie in one 3D texture per box, stacked in y: more textures would exceed the 16 that WebGL2 allows. Boxes of `LIGHT.fine` replace the coarse light inside, blended over one cell.
- `torch.ts`: a spot light with shadow, plus 7 rays traced on the processor every frame. Each place they hit is a small lamp for the shader (one bounce, no shadow, 6 m).
- `water.ts`: `reflector()` from TSL at half size. Water is on layer 1, so mirrors, shadows and the reflection cube do not see it. The way through the water comes from a copy of the depth buffer, which must be a float texture like the original.
- Eye: one pixel with the mean log brightness of the picture, mixed with its value of the frame before. Nothing is read back.
- Coloured glass: `castShadowNode` with `shadowMap.transmitted` for the live sun; in the baker a ray goes on through it and takes the colour.

## Facts about three 0.188

- There is **no** `context.iblIrradiance`. Probe light is added by a `LightingNode` returned from `material.setupEnvironment`: irradiance x PI into `context.irradiance`, reflections into `context.radiance`. Adding the PMREM as diffuse too would count light twice.
- Textures of render targets are flipped automatically on WebGL2. All passes use one top-down UV. Only clip depth differs: WebGPU 0 to 1, WebGL2 -1 to 1.
- `renderer.outputColorSpace = LinearSRGBColorSpace` and `NoToneMapping`, because the film stage does both.
- Use `PCFShadowMap`. `PCFSoftShadowMap` is gone.
- Set `customProgramCacheKey` on custom materials, or different materials share one shader.
- The browser may not offer WebGPU. Never treat the WebGL2 fallback as an error; test both.

## Geometry pipeline

`Builder` writes parts directly into one bucket per material, in world space. `batch()` turns buckets into about 25 to 100 draw calls. Colour, roughness and metalness are per vertex, so 60 paints cost one draw call. Prints go into 4096-pixel atlas pages with padding. Lamp groups stay separate, so each can be switched off at night.

## Numbers from the finished station

688,000 triangles baked, 207 lamps, 54,000 open probes, full bake 4 minutes in software. Per picture 84 to 136 draw calls and 0.9 to 1.8 million triangles. WebGPU and WebGL2 pictures differ by under 1%. Baked light 8 MB, scans 20 MB.
