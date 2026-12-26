# 新宿三丁目 — Shinjuku-sanchōme, 21:42

A walkable, real-time underground station in the browser. Three.js 0.188 `WebGPURenderer` (native WebGPU, WebGL2 fallback), TSL, TypeScript, Vite.

```sh
npm install
npm run dev        # http://127.0.0.1:5190
npm run build && npm run preview
npm run lan        # serves the build to your network on port 5191
```

The baked light and downloaded assets live in `public/`. To regenerate them:

```sh
npm run assets     # CC0 scans and photographs
npm run bake       # path-traces both moods; GPU=1 npm run bake uses a hardware GPU
npm run capture    # needs a build; seven PNGs into shots/, fails on any error or blank image
npm run check      # movement, collision, timetable and controls
npm run verify     # bake + build + check + capture
```

Re-bake after moving geometry, lights or `GRID`/`LEVELS` in `src/config.ts`.

## Controls

`WASD` walk, `Shift` run, `C` crouch, drag or double-click (pointer lock) to look, `1`–`5` views, `T` 21:42 / 00:38, `P` performance panel, `H` hide interface. On touch, the left side of the screen walks and the right side looks.

URL options: `?view=hero|tunnel|stairs|vending|overview|concourse`, `&mood=night`, `&train=stop|approach|clear|auto` (or one per track, `stop,approach`), `&pr=1.5`, `&backend=webgl`, `&freeze`, `&clean`.

## Where things are

| File | Role |
| --- | --- |
| `src/config.ts` | Dimensions, light levels per mood, views |
| `src/kit.ts`, `src/batch.ts` | Geometry builder; merging and atlas packing |
| `src/shell.ts`, `ascent.ts`, `gates.ts`, `props.ts`, `train.ts` | The station and rolling stock |
| `src/prints.ts` | Signage, posters, weathering |
| `src/materials.ts`, `lighting.ts` | Surface shaders, probe GI, reflections, shadows |
| `src/optics.ts` | AO, SSR, TRAA, dust, bloom, film |
| `scripts/bake.ts` | Path tracer for the irradiance probes |
