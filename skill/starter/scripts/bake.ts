// GPU path tracer for the irradiance lattice. Runs in a page; scripts/bake.mjs drives it and saves the result.
//
// Every texel is one path. Columns 0..DIRS-1 leave the probe along a golden spiral and bounce diffusely up to
// four times; the remaining columns sample the area lights straight from the probe. Light sampling uses
// resampled importance sampling with one real BVH shadow ray per estimate. Both moods share the same paths.
import { lighter } from '../src/engine/light'
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { BVHShaderGLSL, FloatVertexAttributeTexture, MeshBVH, MeshBVHUniformStruct, SAH } from 'three-mesh-bvh'
import { buildMoving, buildStatic } from '../src/scene'
import { loadPrintAssets } from '../src/engine/draw'
import { GRID, LEVELS, LIGHT, bakeCell } from '../src/config'
import { EDGE, liveLamps } from '../src/engine/lamps'
import { FRAMES, fineGrids, sunBetween, type Grid } from '../src/engine/sun'
import { textureMean } from '../src/engine/models'
import type { Builder, Bucket } from '../src/engine/kit'
import { covered, findCharts, size, type LightmapFile } from '../src/engine/lightmap'

const Q = new URLSearchParams(location.search),
  DIRS = +(Q.get('dirs') ?? 256),
  LIGHTS = +(Q.get('lights') ?? 72),
  ROWS = 96,
  // light pictures of the flat surfaces: pixels in metres, rays per pixel, at most so many pixels
  TEXEL = +(Q.get('texel') ?? 0.04),
  MOST = +(Q.get('most') ?? 520000)
let RAYS = +(Q.get('rays') ?? 256)
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)

function canvasMean(c: HTMLCanvasElement) {
  const t = document.createElement('canvas')
  t.width = t.height = 24
  const g = t.getContext('2d', { willReadFrequently: true })!
  g.drawImage(c, 0, 0, 24, 24)
  const d = g.getImageData(0, 0, 24, 24).data,
    o = [0, 0, 0]
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) o[k] += lin(d[i + k] / 255) / 576
  return o
}

/** Colour of a picture at (u, v), from a small copy: a model or a sky has different colours in different places. */
function lookup(c: HTMLCanvasElement) {
  const n = 64,
    t = document.createElement('canvas')
  t.width = t.height = n
  const g = t.getContext('2d', { willReadFrequently: true })!
  g.drawImage(c, 0, 0, n, n)
  const d = g.getImageData(0, 0, n, n).data
  return (u: number, v: number) => {
    const i = (Math.min(n - 1, Math.floor((1 - v) * n)) * n + Math.min(n - 1, Math.floor(u * n))) * 4
    return [lin(d[i] / 255), lin(d[i + 1] / 255), lin(d[i + 2] / 255), d[i + 3] / 255]
  }
}

function flatten(st: Builder, open = false) {
  const pos: number[] = [],
    alb: number[] = [],
    day: number[] = [],
    night: number[] = [],
    v = new THREE.Vector3(),
    e1 = new THREE.Vector3(),
    e2 = new THREE.Vector3()
  const add = (b: Bucket, m?: THREE.Matrix4) => {
    const s = b.surf
    if ((s.kind === 'glass' && !s.stain) || s.kind === 'water' || s.kind === 'decal' || (s.sky && (open || LIGHT.sun))) return // the sun shines through a painted sky, and the light of the sky is counted once, with the sun
    const at = s.canvas && (s.model || s.sky) ? lookup(s.canvas) : null
    let mean = s.kind === 'scan' ? textureMean(s.scan!) : s.canvas ? canvasMean(s.canvas) : s.kind === 'brushed' ? [0.72, 0.72, 0.72] : [1, 1, 1],
      [ld, ln] = LEVELS[s.fixture ?? 'sign']
    for (let i = 0; i < b.idx.length; i += 3) {
      const p: number[] = []
      for (let k = 0; k < 3; k++) {
        const j = b.idx[i + k] * 3
        v.set(b.pos[j], b.pos[j + 1], b.pos[j + 2])
        if (m) v.applyMatrix4(m)
        p.push(v.x, v.y, v.z)
      }
      const a = b.idx[i],
        gain = b.gain[a],
        area =
          e1
            .set(p[3] - p[0], p[4] - p[1], p[5] - p[2])
            .cross(e2.set(p[6] - p[0], p[7] - p[1], p[8] - p[2]))
            .length() / 2
      if (area < (gain > 0 ? 1e-6 : s.model ? 4e-6 : 6e-5)) continue // bolts and wire do not move light at this scale
      if (at) {
        const j = [b.idx[i], b.idx[i + 1], b.idx[i + 2]],
          p4 = at((b.uv[j[0] * 2] + b.uv[j[1] * 2] + b.uv[j[2] * 2]) / 3, (b.uv[j[0] * 2 + 1] + b.uv[j[1] * 2 + 1] + b.uv[j[2] * 2 + 1]) / 3)
        if (s.cut && p4[3] < 0.5) continue // the hole between leaves
        mean = p4
      }
      const metal = s.kind === 'paint' ? b.uv[a * 2 + 1] : s.metal,
        c = [0, 1, 2].map((k) => Math.min(0.86, b.col[a * 3 + k] * mean[k]) * (1 - 0.35 * metal))
      const em = gain > 0 && !s.nee ? c.map((x) => x * gain) : [0, 0, 0]
      pos.push(...p)
      for (let k = 0; k < 3; k++) {
        // alpha 0 marks coloured glass: light goes on through it and takes the colour
        if (s.stain) alb.push(b.col[a * 3], b.col[a * 3 + 1], b.col[a * 3 + 2], 0)
        else alb.push(c[0], c[1], c[2], 1)
        day.push(em[0] * ld[0], em[1] * ld[1], em[2] * ld[2], 1)
        night.push(em[0] * ln[0], em[1] * ln[1], em[2] * ln[2], 1)
      }
    }
  }
  for (const b of st.buckets.values()) add(b)
  for (const w of st.swarms) {
    // thousands of detailed things: for the light a simple shape is enough
    const parts = [...w.b.buckets.values()],
      tris = parts.reduce((n, b) => n + b.idx.length / 3, 0),
      share = Math.min(1, 200000 / (tris * w.at.length)),
      light = share < 1 ? parts.map((b) => Object.assign(Object.create(b), { idx: [...lighter(b.pos, b.idx, Math.max(share, 24 / tris))] }) as typeof b) : parts
    for (const m of w.at) for (const b of light) add(b, m)
  }
  for (const v of buildMoving()) if (v.bake) for (const b of v.b.buckets.values()) add(b) // in their rest pose
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const tex = (a: number[]) => {
    const t = new FloatVertexAttributeTexture()
    t.updateFrom(new THREE.Float32BufferAttribute(a, 4))
    return t
  }
  const bvh = new MeshBVHUniformStruct()
  const tree = new MeshBVH(g, { strategy: SAH, targetLeafSize: 6 } as never)
  bvh.updateFrom(tree)
  return { tree, bvh, alb: tex(alb), day: tex(day), night: tex(night), tris: pos.length / 9 }
}

/**
 * Every lamp must be known to the light sampler. Two mistakes are easy to make and hard to see:
 *  - a bright surface without b.light(): paths find it only by luck, which leaves glowing smudges on walls and ceilings;
 *  - glow(..., nee = true) without b.light(): the lamp looks lit but gives no light at all.
 */
function auditLamps(st: Builder) {
  const out: string[] = [],
    c = new THREE.Vector3(),
    d = new THREE.Vector3()
  const gap = (p: THREE.Vector3) =>
    st.lights.reduce((m, l) => {
      d.copy(p).sub(l.c)
      for (const e of [l.u, l.v]) {
        const h = e.length(),
          u = e.clone().normalize(),
          k = d.dot(u)
        d.addScaledVector(u, -Math.max(-h, Math.min(h, k)))
      }
      return Math.min(m, d.length())
    }, 1e9)
  for (const b of st.buckets.values()) {
    if (!(b.surf.gain > 0)) continue
    for (let i = 0; i < b.idx.length; i += 3) {
      if (!b.surf.nee && b.gain[b.idx[i]] < 3) continue // dim panels are found often enough by chance
      c.set(0, 0, 0)
      for (let k = 0; k < 3; k++) {
        const j = b.idx[i + k] * 3
        c.x += b.pos[j] / 3
        c.y += b.pos[j + 1] / 3
        c.z += b.pos[j + 2] / 3
      }
      if (gap(c) > 0.35) {
        out.push(
          `${b.surf.nee ? 'nee = true but no b.light() beside it, so it gives no light' : 'bright lamp without b.light(), so it bakes as random smudges'}: fixture "${b.surf.fixture}", gain ${b.gain[b.idx[i]]}, near (${c
            .toArray()
            .map((v) => v.toFixed(2))
            .join(', ')})`,
        )
        break
      }
    }
  }
  return out
}

let zs: number[] = []
/** lamps that the viewer draws live: their straight light stays out of the bake */
let live = new Set<unknown>()
/** In a white room the light that comes back from ceiling and walls fills every shadow. Photographs of rooms in the evening show more contrast: this much of it stays. */
const BOUNCE = 0.35
function lightTable(st: Builder) {
  // sorted along the hall, so a window of indices is a neighbourhood of lights
  st.lights.sort((a, b) => a.c.z - b.c.z)
  zs = st.lights.map((l) => l.c.z)
  const d = new Float32Array(st.lights.length * 6 * 4)
  st.lights.forEach((l, i) => {
    const [a, n] = LEVELS[l.fixture]
    d.set(
      [
        ...l.c.toArray(),
        l.ball ? l.u.length() : 0,
        ...l.u.toArray(),
        l.beam ?? 0,
        ...l.v.toArray(),
        4 * l.u.length() * l.v.length(),
        ...l.n.toArray(),
        live.has(l) ? 1 : 0,
        ...l.rad.map((r, k) => r * a[k]),
        0,
        ...l.rad.map((r, k) => r * n[k]),
        0,
      ],
      i * 24,
    )
  })
  const t = new THREE.DataTexture(d, 6, st.lights.length, THREE.RGBAFormat, THREE.FloatType)
  t.needsUpdate = true
  return t
}

const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; precision highp isampler2D;
${BVHShaderGLSL.common_functions}
${BVHShaderGLSL.bvh_struct_definitions}
${BVHShaderGLSL.bvh_ray_functions}
OUTPUTS
#ifdef SUN
uniform vec3 sDir[2], sSun[2], sZen[2], sHor[2], sGlow[2];
vec3 sky(int i, vec3 d) { float up = max(d.y, 0.0), a = max(dot(d, sDir[i]), 0.0); return d.y < 0.0 ? sHor[i] * 0.22 : mix(sHor[i], sZen[i], pow(up, 0.42)) + sGlow[i] * (0.35 * pow(a, 6.0) + 0.9 * pow(a, 40.0)); }
// windows of a room: rays are aimed at them, so that daylight does not have to find its way in by luck
uniform int nPort; uniform vec3 pC[12], pU[12], pV[12], pN[12], rLo, rHi;
bool indoors(vec3 p) { return nPort > 0 && all(greaterThan(p, rLo)) && all(lessThan(p, rHi)); }
#endif
uniform BVH bvh; uniform sampler2D tAlb, tDay, tNight, tLight, tProbe; uniform int nLive, nLight, nDir, first, HW; uniform vec2 zRange; uniform int zBin[256];
uint st;
float rnd() { st = st * 747796405u + 2891336453u; uint w = ((st >> ((st >> 28u) + 4u)) ^ st) * 277803737u; return float((w >> 22u) ^ w) / 4294967296.0; }
bool hitScene(vec3 o, vec3 d, out uvec4 f, out vec3 n, out float side, out float t) { vec3 b; f = uvec4(0u); n = vec3(0.0); side = 1.0; t = 0.0; return bvhIntersectFirstHit(bvh, o, d, f, n, b, side, t); }
// is the way open? Coloured glass lets light through and colours it
bool open(vec3 o, vec3 d, float D, out vec3 tint) {
  tint = vec3(1.0);
  for (int i = 0; i < 4; i++) {
    uvec4 f; vec3 n; float s, t; if (!hitScene(o, d, f, n, s, t) || t > D) return true;
    vec4 c = texelFetch1D(tAlb, f.x); if (c.a > 0.5) return false;
    tint *= c.rgb; o += d * (t + 0.004); D -= t + 0.004;
  }
  return false;
}
// direct light at p (n = 0 for a probe): RIS over 8 light points, then one shadow ray
void direct(vec3 p, vec3 n, bool surf, bool first, out vec3 d, out vec3 g, out vec3 l) {
  float sum = 0.0, ph = 0.0, ball = 0.0; vec3 fd = vec3(0.0), fg = vec3(0.0), q = p; d = g = vec3(0.0); l = vec3(0.0, 1.0, 0.0);
  int c0 = zBin[clamp(int((p.z - zRange.x) / (zRange.y - zRange.x) * 256.0), 0, 255)], w0 = clamp(c0 - HW, 0, max(0, nLight - 2 * HW - 1)), wn = 2 * HW + 1;
  for (int i = 0; i < 8; i++) {
    int k = rnd() < 0.8 ? w0 + min(int(rnd() * float(wn)), wn - 1) : min(int(rnd() * float(nLight)), nLight - 1);
    float pk = 0.2 / float(nLight) + (k >= w0 && k < w0 + wn ? 0.8 / float(wn) : 0.0);
    vec4 v = texelFetch(tLight, ivec2(2, k), 0); vec4 ln = texelFetch(tLight, ivec2(3, k), 0), lc = texelFetch(tLight, ivec2(0, k), 0), lu = texelFetch(tLight, ivec2(1, k), 0);
    vec3 y = lc.xyz + lu.xyz * (rnd() * 2.0 - 1.0) + v.xyz * (rnd() * 2.0 - 1.0);
    vec3 e = y - p; float r2 = max(dot(e, e), 0.01); vec3 w = e / sqrt(r2);
    float away = max(-dot(w, lc.w > 0.0 ? vec3(0.0, -1.0, 0.0) : ln.xyz), 0.0), G = (lc.w > 0.0 ? mix(0.3, 1.0, smoothstep(-0.5, 0.34, w.y)) : away * (lu.w > 0.0 ? pow(max(away, 1e-4), lu.w) * (lu.w + 2.0) * 0.5 : 1.0)) / r2 * (first && ln.w > 0.5 ? 1.0 - smoothstep(EDGE0, EDGE1, away) : 1.0) * (surf ? max(dot(w, n), 0.0) : 1.0), inv = v.w / (8.0 * pk);
    vec3 a = texelFetch(tLight, ivec2(4, k), 0).rgb * G, b = texelFetch(tLight, ivec2(5, k), 0).rgb * G; float t = dot(a + b * 2.0, vec3(0.3, 0.5, 0.2)), wt = t * inv; sum += wt;
    if (wt > 0.0 && rnd() * sum <= wt) { fd = a; fg = b; ph = t; q = y; ball = lc.w; }
  }
  if (ph <= 0.0) return;
  vec3 e = q - p; float D = length(e); l = e / D; vec3 tint;
  if (!open(p, l, D - 0.05 - ball * 1.5, tint)) return; // blocked (tolerance clears the tube and its reflector)
  d = tint * fd * (sum / ph); g = tint * fg * (sum / ph);
}
#ifdef SUN
void portal(vec3 p, vec3 n, bool surf, out vec3 d, out vec3 g, out vec3 l) {
  d = g = vec3(0.0); l = vec3(0.0, 1.0, 0.0); int k = min(int(rnd() * float(nPort)), nPort - 1);
  vec3 e = pC[k] + pU[k] * (rnd() * 2.0 - 1.0) + pV[k] * (rnd() * 2.0 - 1.0) - p; float r2 = max(dot(e, e), 0.03); l = normalize(e);
  float G = max(-dot(l, pN[k]), 0.0) / r2 * (surf ? max(dot(l, n), 0.0) : 1.0) * 4.0 * length(pU[k]) * length(pV[k]) * float(nPort); vec3 tint;
  if (G <= 0.0 || !open(p, l, 1e9, tint)) return;
  d = sky(0, l) * G * tint; g = sky(1, l) * G * tint;
}
#endif
// follows one ray through the room. flag -1: it met the back of something close by, so it began inside a solid thing
void follow(vec3 p, vec3 dir, bool in0, out vec3 L, out vec3 N, out float flag) {
  vec3 thr = vec3(1.0); L = vec3(0.0); N = vec3(0.0); flag = 1.0;
  int real = 0; // coloured glass is no bounce
  for (int b = 0; b < 8 && real < 4; b++) {
    uvec4 f; vec3 n; float side, t; if (!hitScene(p, dir, f, n, side, t)) {
#ifdef SUN
      if (!in0) { L += thr * sky(0, dir); N += thr * sky(1, dir); }
#endif
      break; }
    { vec4 q = texelFetch1D(tAlb, f.x); if (q.a < 0.5) { thr *= q.rgb; p += dir * (t + 0.004); continue; } }
    real++;
    if (side < 0.0) { if (b == 0) flag = t < 0.9 ? -1.0 : 0.0; break; }
    p += dir * t + n * 0.002; vec3 alb = texelFetch1D(tAlb, f.x).rgb; vec3 d, g, l;
#ifdef SUN
    d = g = vec3(0.0); for (int i = 0; i < 2; i++) { float c = dot(n, sDir[i]); vec3 tint; if (c > 0.0 && sSun[i].r > 0.0 && open(p, sDir[i], 1e9, tint)) { if (i == 0) d = sSun[i] * c * tint; else g = sSun[i] * c * tint; } }
    in0 = indoors(p); if (in0) for (int i = 0; i < 2; i++) { vec3 a, c; portal(p, n, true, a, c, l); d += a * 0.5; g += c * 0.5; }
#else
    if (b == 0 && nLive > 0) thr *= BOUNCE;
    L += thr * texelFetch1D(tDay, f.x).rgb; N += thr * texelFetch1D(tNight, f.x).rgb; direct(p, n, true, false, d, g, l);
#endif
    thr *= alb; L += thr * d * 0.31830989; N += thr * g * 0.31830989;
    float z = rnd() * 2.0 - 1.0, h = rnd() * 6.2831853; dir = normalize(n * 1.0001 + vec3(sqrt(1.0 - z * z) * vec2(cos(h), sin(h)), z));
  }
}
`
const OUT = (n: number) => ['oDay', 'oNight', 'oDay2', 'oNight2'].slice(0, n).map((v, i) => `layout(location = ${i}) out vec4 ${v};`).join(' ')
const FRAG = COMMON.replace('OUTPUTS', OUT(2)) + /* glsl */ `
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy); int row = first + px.y; st = uint(row) * 9781u + uint(px.x) * 6271u + 26699u; rnd(); rnd();
  ivec2 ts = textureSize(tProbe, 0); vec3 p = texelFetch(tProbe, ivec2(row % ts.x, row / ts.x), 0).xyz;
#ifdef SUN
  bool in0 = indoors(p);
#endif
  if (px.x >= nDir) { // light columns carry the direction (octahedral) in alpha
    vec3 l;
#ifdef SUN
    oDay.rgb = oNight.rgb = vec3(0.0); l = vec3(0.0, 1.0, 0.0); if (in0) portal(p, vec3(0.0), false, oDay.rgb, oNight.rgb, l);
#else
    direct(p, vec3(0.0), false, true, oDay.rgb, oNight.rgb, l);
#endif
    l /= abs(l.x) + abs(l.y) + abs(l.z); vec2 o = l.y >= 0.0 ? l.xz : (1.0 - abs(l.zx)) * vec2(l.x >= 0.0 ? 1.0 : -1.0, l.z >= 0.0 ? 1.0 : -1.0); oDay.a = o.x; oNight.a = o.y; return;
  }
  float y = 1.0 - (float(px.x) + 0.5) * 2.0 / float(nDir), a = float(px.x) * 2.39996323; vec3 dir = vec3(cos(a) * sqrt(1.0 - y * y), y, sin(a) * sqrt(1.0 - y * y));
  vec3 L, N; float flag;
#ifdef SUN
  follow(p, dir, in0, L, N, flag);
#else
  follow(p, dir, false, L, N, flag);
#endif
  oDay = vec4(min(L, vec3(40.0)), flag); oNight = vec4(min(N, vec3(40.0)), flag);
}`
// The same for a flat surface: every pixel is one place on it. Light that comes straight from a lamp or a window and light that has bounced are kept apart,
// because only the second kind may be smoothed. Each pass adds one path to the sum of the passes before.
const SURFACE = COMMON.replace('OUTPUTS', OUT(4)) + /* glsl */ `
uniform sampler2D tNormal, was0, was1, was2, was3; uniform int pass, passes;
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy); int id = first + px.y * SPAN + px.x; ivec2 ts = textureSize(tProbe, 0), at = ivec2(id % ts.x, id / ts.x);
  oDay = texelFetch(was0, px, 0); oNight = texelFetch(was1, px, 0); oDay2 = texelFetch(was2, px, 0); oNight2 = texelFetch(was3, px, 0);
  if (id >= ts.x * ts.y) return;
  vec4 q = texelFetch(tProbe, at, 0); if (q.w < 0.5) return;
  vec3 p = q.xyz, n = texelFetch(tNormal, at, 0).xyz;
  st = uint(id) * 9781u + 26699u; rnd(); rnd(); float r0 = rnd(), r1 = rnd(); st += uint(pass) * 6271u; rnd(); rnd();
  vec3 d, g, l; bool in0 = false;
#ifdef SUN
  in0 = indoors(p);
#endif
  for (int i = 0; i < 4; i++) {
#ifdef SUN
  d = g = vec3(0.0); if (in0) portal(p, n, true, d, g, l);
#else
  direct(p, n, true, true, d, g, l);
#endif
  oDay.rgb += min(d * 0.31830989, vec3(40.0)) * 0.25; oNight.rgb += min(g * 0.31830989, vec3(40.0)) * 0.25; }
  float r = sqrt((float(pass) + r0) / float(passes)), a = float(pass) * 2.39996323 + r1 * 6.2831853;
  vec3 x = normalize(abs(n.y) > 0.9 ? cross(n, vec3(1.0, 0.0, 0.0)) : cross(n, vec3(0.0, 1.0, 0.0))), y = cross(n, x), L, N; float flag;
  follow(p, normalize(x * (r * cos(a)) + y * (r * sin(a)) + n * sqrt(max(1.0 - r * r, 1e-4))), in0, L, N, flag);
  oDay2 += vec4(min(L, vec3(40.0)), 1.0); oNight2 += vec4(min(N, vec3(40.0)), flag < -0.5 ? 1.0 : 0.0);
}`


type Scene = ReturnType<typeof flatten>
const t0 = performance.now(),
  since = () => ((performance.now() - t0) / 1000).toFixed(0) + ' s'
/** One box of light. pair = two positions of the sun; without it: the lamps in both moods. */
async function trace(b: Builder, S: Scene, grid: Grid, name: string, pair?: [number, number]) {
  const { nx, ny, nz, pitch, origin: o } = grid,
    total = nx * ny * nz,
    LIGHT_COLS = pair && !b.portals.length ? 0 : LIGHTS
  const ids: number[] = [],
    where: number[] = []
  for (let k = 0; k < total; k++) {
    const x = o.x + (k % nx) * pitch,
      y = o.y + (Math.floor(k / nx) % ny) * pitch,
      z = o.z + Math.floor(k / (nx * ny)) * pitch
    if (bakeCell(x, y, z)) {
      ids.push(k)
      where.push(x + 0.011, y + 0.013, z + 0.017, 1)
    }
  }
  // points beyond the walls of the room take the light of their neighbours inside: otherwise daylight shines through the corners
  const walls = !b.indoors.isEmpty(),
    { min: lo, max: hi } = b.indoors,
    outside = (x: number, y: number, z: number) => x < lo.x || x > hi.x || y < lo.y || y > hi.y || z < lo.z || z > hi.z
  const zr: [number, number] = [o.z, o.z + (nz - 1) * pitch]
  const pw = 1024,
    ph = Math.ceil(ids.length / pw),
    pd = new Float32Array(pw * ph * 4)
  pd.set(where)
  const tProbe = new THREE.DataTexture(pd, pw, ph, THREE.RGBAFormat, THREE.FloatType)
  tProbe.needsUpdate = true
  const r = gl(),
    W = DIRS + LIGHT_COLS,
    rt = new THREE.WebGLRenderTarget(W, ROWS, {
      count: 2,
      type: THREE.FloatType,
      depthBuffer: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    })
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    defines: { EDGE0: EDGE[0].toFixed(3), EDGE1: EDGE[1].toFixed(3), BOUNCE: BOUNCE.toFixed(2), ...(pair ? { SUN: 1 } : {}) },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: FRAG,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      bvh: { value: S.bvh },
      tAlb: { value: S.alb },
      tDay: { value: S.day },
      tNight: { value: S.night },
      tLight: { value: lightTable(b) },
      zBin: {
        value: Int32Array.from({ length: 256 }, (_, i) => {
          const z = zr[0] + ((i + 0.5) / 256) * (zr[1] - zr[0])
          let k = 0
          zs.forEach((v, j) => {
            if (Math.abs(v - z) < Math.abs(zs[k] - z)) k = j
          })
          return k
        }),
      },
      tProbe: { value: tProbe },
      nLive: { value: live.size }, nLight: { value: b.lights.length },
      nDir: { value: DIRS },
      HW: { value: Math.min(12, (b.lights.length - 1) >> 1) },
      zRange: { value: new THREE.Vector2(...zr) },
      first: { value: 0 },
      ...(pair ? { ...sunUniforms(pair), ...portalUniforms(b) } : {}),
    },
  })
  const quad = new FullScreenQuad(m),
    buf = [0, 1].map(() => new Float32Array(W * ROWS * 4)),
    E = [0, 1].map(() => new Float32Array(total * 18)),
    ok = new Uint8Array(total)
  const dir = Array.from({ length: DIRS }, (_, i) => {
      const y = 1 - ((i + 0.5) * 2) / DIRS,
        a = i * 2.39996323,
        q = Math.sqrt(1 - y * y)
      return [Math.cos(a) * q, y, Math.sin(a) * q]
    }),
    kd = 4 / DIRS,
    kl = 1 / (Math.PI * Math.max(1, LIGHT_COLS))
  for (let at = 0, tick = 0; at < ids.length; at += ROWS) {
    m.uniforms.first.value = at
    r.setRenderTarget(rt)
    quad.render(r)
    for (const i of [0, 1]) r.readRenderTargetPixels(rt, 0, 0, W, ROWS, buf[i], undefined, i)
    for (let j = 0; j < ROWS && at + j < ids.length; j++) {
      const id = ids[at + j]
      let back = 0
      for (let i = 0; i < W; i++) {
        const q = (j * W + i) * 4
        let d: number[],
          k = kd
        if (i < DIRS) {
          d = dir[i]
          if (buf[0][q + 3] < -0.5) back++
        } else {
          const x = buf[0][q + 3],
            z = buf[1][q + 3],
            y = 1 - Math.abs(x) - Math.abs(z),
            c = y < 0 ? [(1 - Math.abs(z)) * (x >= 0 ? 1 : -1), y, (1 - Math.abs(x)) * (z >= 0 ? 1 : -1)] : [x, y, z],
            l = Math.hypot(c[0], c[1], c[2]) || 1
          d = [c[0] / l, c[1] / l, c[2] / l]
          k = kl
        }
        for (let a = 0; a < 3; a++) {
          const w = Math.abs(d[a]) * k,
            e = (id * 6 + a * 2 + (d[a] < 0 ? 1 : 0)) * 3
          for (const s of [0, 1]) for (let c = 0; c < 3; c++) E[s][e + c] += buf[s][q + c] * w
        }
      }
      ok[id] = back < DIRS * 0.2 && !(walls && outside(where[(at + j) * 4], where[(at + j) * 4 + 1], where[(at + j) * 4 + 2])) ? 1 : 0
    }
    if (tick++ % 60 === 0) {
      console.log(`${name}: ${((at / ids.length) * 100).toFixed(0)}%  ${since()}`)
      await new Promise((z) => setTimeout(z))
    }
  }
  if (!pair && grid === MAIN && !LIGHT.sun && !E.every((e) => e.some((v) => v > 0))) throw new Error('a mood baked completely black: check LEVELS and b.light(...)')
  const err = r.getContext().getError()
  if (err) throw new Error('GL error ' + err)
  const out = E.map((e) => pack(e, ok.slice(), grid))
  const mean = E.map((e) => {
    let s = 0,
      n = 0
    for (let k = 0; k < total; k++)
      if (ok[k]) {
        s += e[k * 18 + 7]
        n++
      }
    return (s / n).toFixed(4)
  })
  rt.dispose()
  m.dispose()
  tProbe.dispose()
  console.log(`${name}: done at ${since()}, ${ok.reduce((a, v) => a + v, 0)}/${total} open probes, mean up-facing irradiance ${pair ? `sun ${pair.join(' and ')}: ${mean.join(' and ')}` : `active ${mean[0]} night ${mean[1]}`}`)
  return out
}
/** The light pictures of all flat surfaces: one position of the lamps or of the sun after the other. */
function surfacePoints(b: Builder, S: Scene, f: LightmapFile) {
  const { width: W, height: H, texel: k } = f,
    on = covered(b, f),
    pos = new Float32Array(W * H * 4),
    nor = new Float32Array(W * H * 4),
    owner = new Int32Array(W * H).fill(-1),
    // is the way from a pixel to its right and to its upper neighbour open? Otherwise a wall stands between them
    shut = [new Uint8Array(W * H), new Uint8Array(W * H)],
    ray = new THREE.Ray(),
    P = new THREE.Vector3(),
    V = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2])
  f.charts.forEach((c, n) => {
    const [w, h] = size(c, k), N = V(c.n), U = V(c.u), T = V(c.v)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (c.y + y) * W + c.x + x
        owner[i] = n
        P.copy(N).multiplyScalar(c.d + 0.01).addScaledVector(U, c.s + (x - 0.5) * k).addScaledVector(T, c.t + (y - 0.5) * k)
        pos.set([P.x, P.y, P.z, on[i]], i * 4)
        nor.set([c.n[0], c.n[1], c.n[2], 0], i * 4)
        for (const [a, dir] of [U, T].entries()) {
          ray.origin.copy(P)
          ray.direction.copy(dir)
          const hit = S.tree.raycastFirst(ray, THREE.DoubleSide)
          shut[a][i] = hit && hit.distance < k ? 1 : 0
        }
      }
  })
  return { on, pos, nor, owner, shut }
}
async function traceSurfaces(b: Builder, S: Scene, f: LightmapFile, pts: ReturnType<typeof surfacePoints>, name: string, pair?: [number, number]) {
  const { width: W, height: H } = f,
    total = W * H,
    SPAN = 256,
    TALL = 64,
    r = gl(),
    tex = (d: Float32Array) => {
      const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType)
      t.needsUpdate = true
      return t
    },
    make = () => new THREE.WebGLRenderTarget(SPAN, TALL, { count: 4, type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
    tPos = tex(pts.pos),
    tNor = tex(pts.nor),
    lights = lightTable(b),
    lo = Math.min(...zs, GRID.origin.z),
    hi = Math.max(...zs, GRID.origin.z + (GRID.nz - 1) * GRID.pitch)
  let one = make(),
    two = make()
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    defines: { SPAN, EDGE0: EDGE[0].toFixed(3), EDGE1: EDGE[1].toFixed(3), BOUNCE: BOUNCE.toFixed(2), ...(pair ? { SUN: 1 } : {}) },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: SURFACE,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      bvh: { value: S.bvh }, tAlb: { value: S.alb }, tDay: { value: S.day }, tNight: { value: S.night }, tLight: { value: lights },
      zBin: { value: Int32Array.from({ length: 256 }, (_, i) => { const z = lo + ((i + 0.5) / 256) * (hi - lo); let q = 0; zs.forEach((v, j) => { if (Math.abs(v - z) < Math.abs(zs[q] - z)) q = j }); return q }) },
      tProbe: { value: tPos }, tNormal: { value: tNor }, nLive: { value: live.size }, nLight: { value: b.lights.length }, nDir: { value: 0 }, HW: { value: Math.min(12, (b.lights.length - 1) >> 1) },
      zRange: { value: new THREE.Vector2(lo, hi) }, first: { value: 0 }, pass: { value: 0 }, passes: { value: RAYS },
      was0: { value: null }, was1: { value: null }, was2: { value: null }, was3: { value: null },
      ...(pair ? { ...sunUniforms(pair), ...portalUniforms(b) } : {}),
    },
  })
  const quad = new FullScreenQuad(m),
    buf = [0, 1, 2, 3].map(() => new Float32Array(SPAN * TALL * 4)),
    straight = [0, 1].map(() => new Float32Array(total * 3)),
    bounced = [0, 1].map(() => new Float32Array(total * 3)),
    ok = new Uint8Array(total)
  let said = performance.now()
  for (let at = 0; at < total; at += SPAN * TALL) {
    m.uniforms.first.value = at
    r.setRenderTarget(one)
    r.setClearColor(0, 0)
    r.clear()
    for (let q = 0; q < RAYS; q++) {
      m.uniforms.pass.value = q
      for (let j = 0; j < 4; j++) m.uniforms['was' + j].value = one.textures[j]
      r.setRenderTarget(two)
      quad.render(r)
      ;[one, two] = [two, one]
      if (q % 16 === 15) r.getContext().flush()
    }
    for (let j = 0; j < 4; j++) r.readRenderTargetPixels(one, 0, 0, SPAN, TALL, buf[j], undefined, j)
    for (let j = 0; j < SPAN * TALL && at + j < total; j++) {
      const n = buf[2][j * 4 + 3]
      if (n < 1) continue
      ok[at + j] = buf[3][j * 4 + 3] < n * 0.3 ? 1 : 0
      for (const e of [0, 1]) for (let c = 0; c < 3; c++) {
        straight[e][(at + j) * 3 + c] = buf[e][j * 4 + c] / n
        bounced[e][(at + j) * 3 + c] = buf[e + 2][j * 4 + c] / n
      }
    }
    if (performance.now() - said > 5000) {
      said = performance.now()
      console.log(`${name}: ${((at / total) * 100).toFixed(0)}%  ${since()}`)
      await new Promise((z) => setTimeout(z))
    }
  }
  const err = r.getContext().getError()
  if (err) throw new Error('GL error ' + err)
  for (const t of [one, two, m, tPos, tNor, lights]) t.dispose()
  console.log(`${name}: done at ${since()}, ${ok.reduce((a, v) => a + v, 0)} of ${total} pixels`)
  return [0, 1].map((e) => finish(straight[e], bounced[e], ok, f, pts, b))
}

/** Fills hidden pixels from their neighbours, smooths the bounced light, never across a wall. */
function finish(straight: Float32Array, bounced: Float32Array, valid: Uint8Array, f: LightmapFile, { pos, owner, shut }: ReturnType<typeof surfacePoints>, b: Builder) {
  const W = f.width,
    total = W * f.height,
    ok = valid.slice(),
    step = [1, -1, W, -W],
    lum = (a: Float32Array, i: number) => a[i * 3] + a[i * 3 + 1] + a[i * 3 + 2],
    all = (i: number) => lum(straight, i) + lum(bounced, i),
    /** the neighbour in direction k, or -1; wall = something stands between */
    next = (i: number, k: number) => { const j = i + step[k]; return j >= 0 && j < total && owner[j] === owner[i] ? j : -1 },
    wall = (i: number, j: number, k: number) => shut[k >> 1][k & 1 ? j : i] === 1,
    room = b.indoors,
    P = new THREE.Vector3(),
    /** how far outside the room */
    away = (i: number) => (room.isEmpty() ? 0 : room.distanceToPoint(P.set(pos[i * 4], pos[i * 4 + 1], pos[i * 4 + 2])))
  // a surface goes on behind the wall that stands on it: its first pixel there must not darken or brighten the visible edge
  const drop: number[] = []
  for (let i = 0; i < total; i++)
    if (owner[i] >= 0 && ok[i])
      for (let k = 0; k < 4; k++) {
        const j = next(i, k)
        if (j < 0 || !ok[j] || !wall(i, j, k)) continue
        if (all(i) < all(j) * 0.15 || away(i) > away(j) + 1e-4) { drop.push(i); break }
      }
  for (const i of drop) ok[i] = 0
  const real = ok.slice(),
    dropped = new Set(drop)
  // lamps and windows keep their sharp shadows: only the grain goes
  smooth(straight, RAYS < 100 ? [1, 2, 1] : [1, 1], RAYS < 100 ? 1.5 : 6)
  // smooth the bounced light: near neighbours first, then wider rings
  smooth(bounced, RAYS < 100 ? [1, 2, 4, 2, 1] : [1, 2, 3, 1], RAYS < 100 ? 0.4 : 4)
  function smooth(field: Float32Array, rings: number[], strict: number) {
  for (const reach of rings) {
    const from = field.slice()
    for (const axis of [0, 1]) {
      const src = axis ? field.slice() : from
      for (let i = 0; i < total; i++) {
        if (!real[i]) continue
        const here = lum(src, i), s = [src[i * 3], src[i * 3 + 1], src[i * 3 + 2]]
        let w = 1
        for (const k of [axis * 2, axis * 2 + 1]) {
          let j = i
          for (let q = 1; q <= reach; q++) {
            const o = next(j, k)
            if (o < 0 || !real[o] || wall(j, o, k)) break
            j = o
            const d = Math.abs(lum(src, j) - here) / (here + 0.01), a = Math.exp(-((q / reach) ** 2)) / (1 + (d * strict) ** 2)
            w += a
            for (let c = 0; c < 3; c++) s[c] += src[j * 3 + c] * a
          }
        }
        for (let c = 0; c < 3; c++) field[i * 3 + c] = s[c] / w
      }
    }
  }
  }
  const sum = new Float32Array(total * 3)
  for (let i = 0; i < total; i++) if (real[i]) for (let c = 0; c < 3; c++) sum[i * 3 + c] = straight[i * 3 + c] + bounced[i * 3 + c]
  let edge: number[] = [], ring = 0
  const sure = Float32Array.from(real)
  for (let i = 0; i < total; i++) if (owner[i] >= 0 && !ok[i]) edge.push(i)
  while (edge.length) {
    const fill: [number, number[]][] = [], rest: number[] = []
    for (const i of edge) {
      let open: number[] = [], any: number[] = [], behind: number[] = []
      for (let k = 0; k < 4; k++) {
        const j = next(i, k)
        if (j >= 0 && ok[j]) (any.push(j), (wall(i, j, k) ? behind : open).push(j))
      }
      // a pixel hidden behind a wall takes the light of the side one looks from
      const near = Math.min(...any.map(away)),
        use = (dropped.has(i) && behind.length ? behind : any).filter((j) => !any.length || away(j) < near + 1e-4 || !real[j]).slice(0, 4)
      if (!use.length) { rest.push(i); continue }
      fill.push([i, [0, 1, 2].map((c) => use.reduce((a, j) => a + sum[j * 3 + c], 0) / use.length)])
    }
    if (!fill.length) break
    for (const [i, v] of fill) (sum.set(v, i * 3), (ok[i] = 1), ring < 2 && (sure[i] = 1))
    ring++
    edge = rest
  }
  const h = new Uint16Array(total * 4)
  for (let i = 0; i < total; i++) {
    for (let c = 0; c < 3; c++) h[i * 4 + c] = THREE.DataUtils.toHalfFloat(sum[i * 3 + c])
    h[i * 4 + 3] = THREE.DataUtils.toHalfFloat(sure[i])
  }
  return new Uint8Array(h.buffer)
}
const MAIN: Grid = GRID
let shared: THREE.WebGLRenderer | null = null
const gl = () => (shared ??= new THREE.WebGLRenderer())
function sunUniforms(pair: [number, number]) {
  const s = pair.map((i) => sunBetween(i)),
    v = (k: 'sun' | 'zenith' | 'horizon' | 'glow') => ({ value: s.map((x) => new THREE.Vector3(...(x[k] as [number, number, number]))) })
  return { sDir: { value: s.map((x) => x.dir) }, sSun: v('sun'), sZen: v('zenith'), sHor: v('horizon'), sGlow: v('glow') }
}
function portalUniforms(b: Builder) {
  const p = b.portals.slice(0, 12),
    v = (k: 'c' | 'u' | 'v' | 'n') => ({ value: Array.from({ length: 12 }, (_, i) => p[i]?.[k] ?? new THREE.Vector3(0, 1, 0)) })
  return { nPort: { value: p.length }, pC: v('c'), pU: v('u'), pV: v('v'), pN: v('n'), rLo: { value: b.indoors.min }, rHi: { value: b.indoors.max } }
}
async function bake() {
  await loadPrintAssets()
  const { b } = buildStatic(),
    S = flatten(b),
    grids: [Grid, string][] = [[GRID, ''], ...fineGrids().map((g, i): [Grid, string] => [g, `fine${i}-`])],
    out: Record<string, string> = {}
  live = new Set(liveLamps(b))
  out['lamps.json'] = btoa(JSON.stringify({ live: live.size }))
  console.log(`scene ${S.tris} triangles, ${b.lights.length} area lights, BVH ready in ${since()}`)
  if (!b.lights.length && !LIGHT.sun) throw new Error('no area lights: every luminaire needs b.light(...)')
  const wrong = auditLamps(b)
  if (wrong.length) throw new Error('lamp audit failed\n  ' + wrong.join('\n  '))
  const open = LIGHT.sun ? flatten(b, true) : S
  if (Q.get('surfaces') !== '0') {
    const lo = GRID.origin,
      f = findCharts(b, TEXEL, MOST, lo, lo.clone().add(new THREE.Vector3(GRID.nx - 1, GRID.ny - 1, GRID.nz - 1).multiplyScalar(GRID.pitch)))
    if (f.charts.length) {
      // a hall has large pixels: the grain of one shows as a cloud on the wall, so each gets more rays
      if (!Q.get('rays') && f.texel > 0.08) RAYS = 768
      const pts = surfacePoints(b, S, f),
        seen = pts.on.reduce((a, v) => a + v, 0)
      console.log(`${f.charts.length} flat surfaces, light picture ${f.width} x ${f.height}, ${(f.texel * 100).toFixed(1)} cm per pixel, ${seen} pixels, ready in ${since()}`)
      const layers: Uint8Array[] = b.lights.length ? await traceSurfaces(b, S, f, pts, 'surfaces, lamps') : [0, 1].map(() => new Uint8Array(f.width * f.height * 8))
      for (let i = 0; i < FRAMES; i += 2) layers.push(...(await traceSurfaces(b, open, f, pts, 'surfaces, sun', [i, Math.min(i + 1, FRAMES - 1)])).slice(0, FRAMES - i))
      const bin = new Uint8Array(layers.reduce((a, l) => a + l.length, 0))
      layers.forEach((l, i) => bin.set(l, i * l.length))
      out['surfaces'] = b64(bin)
      out['surfaces.json'] = btoa(JSON.stringify(f, (_, v) => (typeof v === 'number' ? +v.toFixed(6) : v)))
    }
  }
  for (const [g, name] of grids) {
    if (b.lights.length) {
      const [day, night] = await trace(b, S, g, (name || 'room') + ' lamps')
      out[name + 'active'] = b64(day)
      out[name + 'night'] = b64(night)
    } else out[name + 'active'] = out[name + 'night'] = b64(new Uint8Array(g.nx * g.ny * g.nz * 48)) // daylight only
    for (let i = 0; i < FRAMES; i += 2) {
      const two = await trace(b, open, g, (name || 'room') + ' sun', [i, Math.min(i + 1, FRAMES - 1)])
      out[name + 'sun' + i] = b64(two[0])
      if (i + 1 < FRAMES) out[name + 'sun' + (i + 1)] = b64(two[1])
    }
  }
  return out
}


/** Fills buried probes from their open neighbours, then an edge-stopping 6-neighbour denoise, then half floats. */
function pack(e: Float32Array, ok: Uint8Array, { nx, ny, nz, pitch }: Grid) {
  const total = nx * ny * nz,
    step = [1, -1, nx, -nx, nx * ny, -nx * ny],
    near = (k: number) => {
      const x = k % nx,
        y = Math.floor(k / nx) % ny,
        z = Math.floor(k / (nx * ny))
      return step.map((s, i) => ([x < nx - 1, x > 0, y < ny - 1, y > 0, z < nz - 1, z > 0][i] ? k + s : -1))
    }
  const open = ok.slice()
  for (let it = 0; it < 6; it++) {
    const was = ok.slice()
    for (let k = 0; k < total; k++)
      if (!was[k]) {
        const n = near(k).filter((j) => j >= 0 && was[j])
        if (!n.length) continue
        for (let c = 0; c < 18; c++) e[k * 18 + c] = n.reduce((a, j) => a + e[j * 18 + c], 0) / n.length
        ok[k] = 1
      } else void 0
  }
  const f = new Float32Array(e.length)
  // close points may share more of their light than far ones
  for (let go = pitch < 0.2 ? 3 : 1; go > 0; go--) {
    if (f.some((v) => v)) e.set(f)
  for (let k = 0; k < total; k++) {
    const n = near(k)
    for (let l = 0; l < 6; l++) {
      const b = k * 18 + l * 3,
        lum = e[b] + e[b + 1] + e[b + 2]
      let w = 1.6,
        s = [e[b] * w, e[b + 1] * w, e[b + 2] * w]
      for (const j of n)
        if (j >= 0 && open[j] === open[k]) {
          const q = j * 18 + l * 3,
            d = Math.abs(e[q] + e[q + 1] + e[q + 2] - lum) / (lum + 0.02),
            a = 1 / (1 + (d * 3.2) ** 2)
          w += a
          for (let c = 0; c < 3; c++) s[c] += e[q + c] * a
        }
      for (let c = 0; c < 3; c++) f[b + c] = s[c] / w
    }
  }
  }
  const h = new Uint16Array(total * 24),
    one = THREE.DataUtils.toHalfFloat(1)
  for (let k = 0; k < total; k++) {
    const x = k % nx,
      row = Math.floor(k / nx)
    for (let l = 0; l < 6; l++) {
      const i = (row * nx * 6 + l * nx + x) * 4
      for (let c = 0; c < 3; c++) h[i + c] = THREE.DataUtils.toHalfFloat(f[k * 18 + l * 3 + c])
      h[i + 3] = one
    }
  }
  return new Uint8Array(h.buffer)
}
const b64 = (u: Uint8Array) => {
  let s = ''
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768))
  return btoa(s)
}
Object.assign(window, { baked: bake() })
