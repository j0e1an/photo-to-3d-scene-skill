// Materials: scanned PBR maps in world metres + procedural wear, lit by baked irradiance probes.
import { studio } from './kit'
import * as THREE from 'three'
import { LightingNode, MeshStandardNodeMaterial } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { ENV, FOOT_LANE, GRID, LEVELS, LIGHT, ROOMS, type Fixture } from '../config'
import { dayU, nightMix, rng } from './state'
import { FRAMES, fineGrids, type Grid } from './sun'
import { torchLight } from './torch'
import { lightmap } from './lightmap'
import { lampLight, lampsOnly } from './lamps'
import { waterMaterial } from './water'
import { TEXTURES } from '../assets'
import type { Surf } from './kit'
import { brushed } from './draw'

const {
  abs,
  attribute,
  bumpMap,
  cameraViewMatrix,
  clamp,
  dot,
  float,
  floor,
  fract,
  fwidth,
  dFdx,
  dFdy,
  max,
  min,
  mix,
  normalize,
  normalView,
  normalWorld,
  normalWorldGeometry,
  pmremTexture,
  positionViewDirection,
  positionWorld,
  pow,
  roughness,
  select,
  sin,
  smoothstep,
  texture,
  texture3D,
  uniform,
  uv,
  vec2,
  vec3,
  length,
  sign,
} = TSL
/* eslint-disable @typescript-eslint/no-explicit-any */
type N = any

// ------------------------------------------------------------------ inputs
const SCANS = ['granite_tile', 'concrete_wall_008', 'concrete_wall_006', 'concrete_floor_02', 'long_white_tiles'] as const
type Scan = (typeof SCANS)[number]
const scan = {} as Record<Scan, { d: THREE.Texture; n: THREE.Texture; r: THREE.Texture }>
// linear mean of each albedo scan: maps modulate our calibrated paint/stone colours instead of replacing them
const MEAN: Record<Scan, [number, number, number]> = {
  granite_tile: [0.076, 0.0769, 0.0775],
  concrete_wall_008: [0.266, 0.237, 0.161],
  concrete_wall_006: [0.107, 0.082, 0.061],
  concrete_floor_02: [0.191, 0.16, 0.107],
  long_white_tiles: [0.62, 0.578, 0.485],
}
// textures added with `npm run add -- texture <id>`
const added: Record<string, { d: THREE.Texture; n: THREE.Texture; r: THREE.Texture }> = {}
let brushMap: THREE.Texture, brushBump: THREE.Texture, noiseTex: THREE.DataTexture
const NZ = (st: N): N => texture(noiseTex, st)
/** Tileable fractal noise, three decorrelated channels, mean 0.5. */
function makeNoise(n = 512) {
  const out = new Uint8Array(n * n * 4).fill(255),
    r = rng(77)
  for (let ch = 0; ch < 3; ch++) {
    const f = new Float32Array(n * n)
    for (let o = 0, cells = 4, amp = 1; o < 7; o++, cells *= 2, amp *= 0.62) {
      const g = Float32Array.from({ length: cells * cells }, () => r() - 0.5),
        k = cells / n
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const u = x * k,
            v = y * k,
            i = u | 0,
            j = v | 0,
            a = u - i,
            b = v - j,
            sa = a * a * (3 - 2 * a),
            sb = b * b * (3 - 2 * b),
            i1 = (i + 1) % cells,
            j1 = (j + 1) % cells
          f[y * n + x] +=
            amp *
            ((g[j * cells + i] * (1 - sa) + g[j * cells + i1] * sa) * (1 - sb) +
              (g[j1 * cells + i] * (1 - sa) + g[j1 * cells + i1] * sa) * sb)
        }
    }
    let m = 0,
      q = 0
    for (const v of f) {
      m += v
      q += v * v
    }
    m /= n * n
    const sd = Math.sqrt(q / (n * n) - m * m)
    for (let i = 0; i < n * n; i++) out[i * 4 + ch] = Math.max(0, Math.min(255, (0.5 + ((f[i] - m) / sd) * 0.17) * 255))
  }
  const t = new THREE.DataTexture(out, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

export async function loadScans(tick?: () => void) {
  const L = new THREE.TextureLoader()
  await Promise.all(
    [...SCANS, ...Object.keys(TEXTURES)].flatMap((k) => {
      const to = ((SCANS as readonly string[]).includes(k) ? (scan[k as Scan] = {} as never) : (added[k] = {} as never)) as Record<string, THREE.Texture>
      return (['d', 'n', 'r'] as const).map(async (m) => {
        const t = await L.loadAsync(`${import.meta.env.BASE_URL}tex/${k}_${m === 'd' ? 'diff' : m === 'n' ? 'nor' : 'rough'}.jpg`)
        t.colorSpace = m === 'd' ? THREE.SRGBColorSpace : THREE.NoColorSpace
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.anisotropy = 8
        to[m] = t
        tick?.()
      })
    }),
  )
  noiseTex = makeNoise()
  const b = brushed()
  brushMap = new THREE.CanvasTexture(b.map)
  brushMap.colorSpace = THREE.SRGBColorSpace
  brushBump = new THREE.CanvasTexture(b.bump)
  for (const t of [brushMap, brushBump]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
  }
}

// one 3D picture per box: six directions side by side in x, the frames (first mood, second mood, then the sun's positions) stacked in y
// the studio has the same soft light everywhere, also for a thing that is longer than its room: a lattice that is wide enough for all
const wide = (): Grid => ({ ...GRID, pitch: 4, origin: ENV.pos.clone().sub(new THREE.Vector3(GRID.nx - 1, GRID.ny - 1, GRID.nz - 1).multiplyScalar(2)) }),
  inStudio = typeof location !== 'undefined' && !!new URLSearchParams(location.search).get('studio')
const GRIDS: Grid[] = inStudio ? [wide()] : [GRID, ...fineGrids()],
  boxes: THREE.Data3DTexture[] = [],
  raw: Uint16Array[] = []
export const envU = {
  tex: null as THREE.Texture | null,
  avg: uniform(new THREE.Vector3(0.4, 0.4, 0.4)),
  gain: uniform(0.9),
  pos: ENV.pos,
  // the room whose reflections are shown: with two floors the one the visitor is on
  at: uniform(ENV.pos.clone()),
  lo: uniform(ENV.lo.clone()),
  hi: uniform(ENV.hi.clone()),
}

export async function loadProbes() {
  const F = 2 + FRAMES,
    names = ['active', 'night', ...Array.from({ length: FRAMES }, (_, i) => 'sun' + i)]
  await Promise.all(
    GRIDS.map(async ({ nx, ny, nz }, g) => {
      const all = (raw[g] = new Uint16Array(nx * 6 * ny * F * nz * 4)),
        row = nx * 6 * ny * 4
      if (inStudio) {
        // the same soft light everywhere, a little stronger from above and from the front
        const soft = [0.17, 0.17, 0.27, 0.11, 0.21, 0.14].map((v) => THREE.DataUtils.toHalfFloat(v)),
          one = THREE.DataUtils.toHalfFloat(1)
        for (let z = 0; z < nz; z++)
          for (let y = 0; y < ny * 2; y++) for (let x = 0; x < nx * 6; x++) all.set([soft[Math.floor(x / nx)], soft[Math.floor(x / nx)], soft[Math.floor(x / nx)], one], ((z * ny * F + y) * nx * 6 + x) * 4)
      } else
      await Promise.all(
        names.map(async (k, f) => {
          const file = (g ? `fine${g - 1}-` : '') + k,
            r = await fetch(`${import.meta.env.BASE_URL}bake/${file}.bin`)
          if (!r.ok || r.headers.get('content-type')?.includes('html'))
            throw new Error(`baked light ${file} is missing: run "npm run bake:draft", then build again`)
          const data = new Uint16Array(await r.arrayBuffer())
          if (data.length !== nx * ny * nz * 24) throw new Error(`baked light ${file} does not match ${g ? 'LIGHT.fine' : 'GRID'}: run "npm run bake"`)
          for (let z = 0; z < nz; z++) all.set(data.subarray(z * row, (z + 1) * row), (z * F + f) * row)
        }),
      )
      const t = new THREE.Data3DTexture(all, nx * 6, ny * F, nz)
      t.format = THREE.RGBAFormat
      t.type = THREE.HalfFloatType
      t.minFilter = t.magFilter = THREE.LinearFilter
      t.unpackAlignment = 1
      t.needsUpdate = true
      boxes[g] = t
    }),
  )
}
/** Mean probe colour around the reflection capture point; normalises the environment map. */
export function probeMean(night: number) {
  const { nx, ny, nz, pitch, origin } = GRID,
    F = 2 + FRAMES,
    c = envU.at.value,
    out = new THREE.Vector3()
  let n = 0
  const at = [Math.round((c.x - origin.x) / pitch), Math.round((c.y - origin.y) / pitch), Math.round((c.z - origin.z) / pitch)]
  for (let z = at[2] - 8; z <= at[2] + 8; z += 2)
    for (let l = 0; l < 6; l++)
      for (const [m, w] of [
        [0, 1 - night],
        [1, night],
        ...(FRAMES ? [[2 + Math.round(dayU.value), 1]] : []),
      ]) {
        const d = raw[0],
          i = (l * nx + at[0] + nx * 6 * (at[1] + m * ny + F * ny * Math.min(nz - 1, Math.max(0, z)))) * 4
        out.x += w * THREE.DataUtils.fromHalfFloat(d[i])
        out.y += w * THREE.DataUtils.fromHalfFloat(d[i + 1])
        out.z += w * THREE.DataUtils.fromHalfFloat(d[i + 2])
        if (m < 2) n += w
      }
  return out.divideScalar(n)
}

// ------------------------------------------------------------------ probe irradiance
/** Six-lobe irradiance (E / pi) at a world position for a world normal, from one box. */
function boxLight(g: number, p: N, n: N): N {
  const { nx, ny, nz, pitch, origin: o } = GRIDS[g],
    F = 2 + FRAMES,
    size = vec3(nx, ny, nz)
  // look half a cell in front of the surface: the cell behind it may be inside the wall
  const q: N = clamp(
    p
      .add(n.mul(pitch * 0.567))
      .sub(vec3(o.x, o.y, o.z))
      .div(pitch),
    vec3(0),
    size.sub(1),
  )
    .add(0.5)
    .toVar()
  // daylight outside is many times brighter: what lies inside a room may only use light points inside the same room
  if (FRAMES)
    for (const r of [ENV, ...Object.values(ROOMS).map((k) => ({ lo: new THREE.Vector3(...k.lo), hi: new THREE.Vector3(...k.hi) }))]) {
      const a = r.lo.clone().sub(o).divideScalar(pitch).ceil().max(new THREE.Vector3()),
        b = r.hi.clone().sub(o).divideScalar(pitch).floor().min(new THREE.Vector3(nx - 1, ny - 1, nz - 1))
      if (b.x < a.x || b.y < a.y || b.z < a.z) continue // this room and this box of light do not overlap
      const m = 0.03,
        within: N = p.x
          .greaterThan(r.lo.x - m)
          .and(p.x.lessThan(r.hi.x + m))
          .and(p.y.greaterThan(r.lo.y - 1.5))
          .and(p.y.lessThan(r.hi.y + m))
          .and(p.z.greaterThan(r.lo.z - m))
          .and(p.z.lessThan(r.hi.z + m))
      const low = a.addScalar(0.5),
        top = b.addScalar(0.5)
      q.assign(select(within, clamp(q, vec3(low.x, 0.5, low.z), vec3(top.x, top.y, top.z)), q))
    }
  const w: N = n.mul(n).toVar(),
    lobe = [select(n.x.greaterThan(0), 0, 1), select(n.y.greaterThan(0), 2, 3), select(n.z.greaterThan(0), 4, 5)]
  const frame = (f: N): N => {
    const s = (l: N) => (texture3D(boxes[g], vec3(float(l).add(q.x.div(nx)).div(6), float(f).mul(ny).add(q.y).div(ny * F), q.z.div(nz))) as N).level(0).rgb
    return s(lobe[0]).mul(w.x).add(s(lobe[1]).mul(w.y)).add(s(lobe[2]).mul(w.z))
  }
  let e: N = mix(frame(float(0)), frame(float(1)), nightMix)
  if (FRAMES === 1) e = e.add(frame(float(2)))
  else if (FRAMES > 1) e = e.add(mix(frame(floor(dayU).add(2)), frame(min(floor(dayU).add(1), FRAMES - 1).add(2)), fract(dayU)))
  return e
}
/** Baked light at a place: the finest box that contains it, blended at its border. */
const allBoxes: N = TSL.Fn(([p, n]: N) => {
  const e: N = boxLight(0, p, n).toVar()
  for (let g = 1; g < GRIDS.length; g++) {
    const { nx, ny, nz, pitch, origin: o } = GRIDS[g],
      a: N = p.sub(vec3(o.x, o.y, o.z)),
      b: N = vec3((nx - 1) * pitch, (ny - 1) * pitch, (nz - 1) * pitch).sub(a),
      d: N = min(min(min(a.x, a.y), a.z), min(min(b.x, b.y), b.z)),
      w: N = smoothstep(-pitch * 0.5, pitch * 0.5, d).toVar()
    TSL.If(w.greaterThan(0.001), () => {
      e.assign(mix(e, boxLight(g, p, n), w))
    })
  }
  return e
})
export const probeLight = (p: N, n: N): N => (GRIDS.length > 1 ? allBoxes(p, n) : boxLight(0, p, n).toVar())

/**
 * Light the bake cannot know about: vehicles, a hand torch, a lift car. Return radiant exitance-free irradiance (W/m2 style) at p for normal n.
 * Keep it analytic and cheap. See examples/station/src/materials.ts trainLight() for headlamp cones and window spill.
 */
function movingLight(p: N, n: N): N {
  return LIGHT.torch ? torchLight(p, n) : vec3(0)
}

/** Adds probe diffuse + capture specular. No hemisphere, no uniform ambient, no PMREM diffuse. */
class ProbeLight extends LightingNode {
  constructor(
    private kind: string,
    private glassAlpha: N | null,
  ) {
    super()
  }
  setup(builder: N): N {
    const ctx = builder.context,
      n: N = normalWorld,
      p: N = positionWorld
    let e: N,
      base: N = null // what the bake knows, to compare with the place of the reflection picture
    if (this.kind === 'interior')
      e = mix(vec3(0.3, 0.292, 0.275), vec3(0.72, 0.705, 0.665), smoothstep(-1, 1, n.y))
        .mul(mix(1, 0.5, smoothstep(1.1, 0.05, p.y)))
        .toVar()
    else {
      e = probeLight(p, n).toVar()
      if (lightmap) {
        // a flat surface has its own light picture; the light points only say how the small bumps of the material turn away from the light
        const at: N = attribute('lm', 'vec2'),
          layer = (f: N): N => (texture(lightmap!, at) as N).depth(TSL.int(f)).level(0),
          sum = (c: N): N => dot(c, vec3(0.3, 0.55, 0.15)).add(1e-4)
        TSL.If(at.x.greaterThanEqual(0), () => {
          const bump: N = clamp(sum(e).div(sum(probeLight(p, Ng))), 0.5, 1.6)
          const l: N = mix(layer(0), layer(1), nightMix).toVar(),
            known: N = smoothstep(0.3, 0.8, l.a).toVar()
          if (FRAMES === 1) l.addAssign(layer(2))
          else if (FRAMES > 1) l.addAssign(mix(layer(floor(dayU).add(2)), layer(min(floor(dayU).add(1), FRAMES - 1).add(2)), fract(dayU)))
          e.assign(mix(e, l.rgb.mul(bump), known)) // where the picture knows nothing (a rim narrower than a pixel) the light points stay
        })
      }
      e.addAssign(movingLight(p, n).div(Math.PI))
      base = e.toVar()
      if (lampsOnly) e.assign(lampLight(p, n, Ng))
      else e.addAssign(lampLight(p, n, Ng))
    }
    ctx.irradiance.addAssign(e.mul(Math.PI))
    if (envU.tex) {
      // mirror direction, bent to the normal on rough surfaces, parallax-corrected to the room box
      const v: N = (positionViewDirection as N).negate().reflect(normalView),
        r: N = (mix(v, normalView, pow(roughness, 4)) as N).normalize().transformDirection(TSL.cameraWorldMatrix)
      const lo: N = vec3(envU.lo as N),
        hi: N = vec3(envU.hi as N),
        q: N = clamp(p, lo.add(0.02), hi.sub(0.02))
      const t: N = max(hi.sub(q).div(r), lo.sub(q).div(r)),
        hit: N = q.add(r.mul(min(t.x, min(t.y, t.z)))).sub(vec3(envU.at as N))
      const dir: N = p.y.greaterThan(hi.y.add(0.4)).select(r, hit.normalize()) // other storeys: plain direction
      // localise: scale the single capture by how bright it really is here
      const local: N = clamp((base ?? e).div(envU.avg), vec3(0.02), vec3(3))
      let rad: N = pmremTexture(envU.tex, dir, roughness).mul(envU.gain).mul(local)
      if (this.glassAlpha) rad = rad.div(this.glassAlpha)
      if (this.kind === 'floor') rad = rad.mul(0.42) // the screen-space trace supplies the rest
      ctx.radiance.addAssign(rad)
    }
    return undefined
  }
}

// ------------------------------------------------------------------ surfaces
const hash = (c: N): N => fract(sin(dot(c, vec2(127.1, 311.7))).mul(43758.547))
const P: N = positionWorld,
  Ng: N = normalWorldGeometry
/** Dominant-axis planar coordinates in metres. */
const planar = (): N => {
  const a: N = abs(Ng)
  return select(a.y.greaterThan(0.58), vec2(P.x, P.z), select(a.x.greaterThan(0.5), vec2(P.z, P.y), vec2(P.x, P.y))).toVar()
}
/** Tangent-space detail (x, y slopes) to a world normal on the dominant plane. */
const perturb = (t: N): N => {
  const a: N = abs(Ng),
    o: N = select(a.y.greaterThan(0.58), vec3(t.x, 0, t.y), select(a.x.greaterThan(0.5), vec3(0, t.y, t.x), vec3(t.x, t.y, 0)))
  return normalize(Ng.add(o))
}
const toView = (n: N): N => n.transformDirection(cameraViewMatrix)
const detail = (k: Scan, c: N): N => c.rgb.div(vec3(...MEAN[k]))
/** Floor-level dirt, triplanar mottling and dust on up-facing ledges. */
function grime(st: N, amount = 1): N {
  const a: N = NZ(st.mul(0.31)).r,
    b: N = NZ(st.mul(1.7).add(0.37)).r
  const floorY: N = smoothstep(0.42, 0.0, abs(P.y)).mul(smoothstep(0.35, 0.65, a.add(0.12)))
  return clamp(
    float(1)
      .sub(floorY.mul(0.3 * amount))
      .sub(smoothstep(0.55, 0.85, a.mul(0.6).add(b.mul(0.4))).mul(0.13 * amount)),
    0.4,
    1,
  )
}

export function fixtureLevel(f?: Fixture): N {
  const [d, n] = LEVELS[f ?? 'sign']
  return mix(vec3(d[0], d[1], d[2]), vec3(n[0], n[1], n[2]), nightMix)
}

export function makeMaterial(s: Surf, map: THREE.Texture | null): THREE.Material {
  if (s.kind === 'water') return waterMaterial(s, noiseTex, probeLight)
  const m = new MeshStandardNodeMaterial() as N
  const tint: N = attribute('color', 'vec3'),
    pack: N = uv()
  let alpha: N | null = null
  m.roughness = s.rough
  m.metalness = s.metal
  const K = s.kind
  if (K === 'print') {
    m.map = map
    m.colorNode = s.sky ? vec3(0) : texture(map!, uv()).rgb.mul(tint)
    if (s.cut) {
      m.opacityNode = texture(map!, uv()).a
      m.alphaTest = 0.5
      m.side = THREE.DoubleSide
    }
  } else if (K === 'interior') {
    m.colorNode = tint
    m.roughnessNode = pack.x
    m.metalnessNode = pack.y
  } else if (K === 'brushed') {
    m.colorNode = texture(brushMap, uv().mul(vec2(2, 2)))
      .rgb.mul(tint)
      .mul(1.5)
    m.bumpMap = brushBump
    m.bumpScale = 0.00035
    m.normalNode = bumpMap(texture(brushBump, uv().mul(vec2(2, 2))), float(0.00035))
    m.roughnessNode = float(s.rough).add(texture(brushMap, uv().mul(2)).r.sub(0.45).mul(0.25))
  } else if (K === 'glass') {
    const nv: N = clamp(dot(normalView, positionViewDirection), 0, 1)
    alpha = float(s.opacity ?? 0.1)
      .add(float(1 - (s.opacity ?? 0.1)).mul(float(0.05).add(pow(nv.oneMinus(), 5).mul(0.6))))
      .toVar()
    const smear: N = NZ(planar().mul(0.7)).r
    m.transparent = true
    m.depthWrite = false
    m.side = THREE.DoubleSide
    m.colorNode = tint.mul(0.35)
    if (s.stain) {
      // seen against the light it glows in its colour; the live sun throws the same colour through it
      m.emissiveNode = tint.mul(probeLight(P, Ng.negate()).add(probeLight(P, Ng)).mul(0.5))
      m.castShadowNode = TSL.vec4(tint, 1)
    }
    m.roughnessNode = clamp(float(0.03).add(smear.sub(0.5).mul(0.14)), 0.03, 0.2)
    m.opacityNode = alpha
  } else if (K === 'paint') {
    const st = planar()
    m.colorNode = tint.mul(grime(st, 0.8))
    m.metalnessNode = pack.y
    m.roughnessNode = clamp(pack.x.add(NZ(st.mul(0.9)).r.sub(0.55).mul(0.22)), 0.06, 1)
  } else if (K === 'decal') alpha = decalSurface(m, tint, s)
  else if (K === 'scan') scanSurface(m, tint, s)
  else if (K === 'floor') floorSurface(m, tint, pack)
  else if (K === 'tactile') tactileSurface(m)
  else if (K === 'walltile') tileSurface(m, tint, pack)
  else concreteSurface(m, tint, pack, K === 'bed')

  if (s.gain > 0 && !s.stain)
    m.emissiveNode = (K === 'print' ? texture(map!, uv()).rgb : tint)
      .mul(attribute('emissiveGain', 'float'))
      .mul(fixtureLevel(s.fixture))
  m.setupEnvironment = () => new ProbeLight(s.floor ? 'floor' : K, alpha)
  m.customProgramCacheKey = () => ['scene', K, s.fixture ?? '', s.gain > 0, s.opacity ?? '', s.scan ?? '', s.scale ?? '', !!s.floor, !!s.cut, !!s.sky, !!s.stain, s.wear ?? '', s.strength ?? '', s.joint ? JSON.stringify(s.joint) : '', map?.uuid ?? ''].join('|')
  return m
}

/** 400 mm honed granite setts: cross-cut scan sampled per tile, sub-pixel grout, scuffs and foot-polished lanes. */
function floorSurface(m: N, tint: N, pack: N) {
  const T = 0.4,
    p: N = P.xz.toVar(),
    c: N = floor(p.div(T)).toVar(),
    f: N = fract(p.div(T)).toVar()
  const h: N = hash(c).toVar(),
    h2: N = hash(c.add(17.3)).toVar(),
    px: N = max(fwidth(p.x), fwidth(p.y)).toVar()
  const pick: N = floor(vec2(h.mul(4.999), h2.mul(4.999))),
    st: N = pick.add(f.sub(0.5).mul(0.84).add(0.5)).div(5),
    gx: N = dFdx(p).div(2.3),
    gy: N = dFdy(p).div(2.3)
  const rock: N = (texture(scan.granite_tile.d, st) as N).grad(gx, gy),
    rn: N = (texture(scan.granite_tile.n, st) as N).grad(gx, gy).xy.mul(2).sub(1)
  const e: N = min(f, f.oneMinus()).mul(T).toVar(),
    d: N = min(e.x, e.y),
    g = 0.0016
  const grout: N = smoothstep(px.mul(0.6).add(g), g * 0.4, d)
    .mul(clamp(float(g * 2.2).div(max(px, g)), 0.12, 1))
    .toVar()
  const big: N = NZ(p.mul(0.11)).r,
    mid: N = texture(scan.concrete_floor_02.d, p.mul(0.23).add(0.3)).g,
    fine: N = NZ(p.mul(0.7)).g
  // feet polish a lane and leave drag marks across it
  const ax: N = abs(p.x),
    lane: N = smoothstep(1.15, 0.2, abs(ax.sub(FOOT_LANE)))
      .mul(0.75)
      .add(big.mul(0.25))
      .toVar()
  const scuff: N = smoothstep(
    0.62,
    0.8,
    texture(scan.concrete_wall_006.d, p.mul(vec2(0.9, 0.24)).add(0.13))
      .r.mul(3.1)
      .add(fine.mul(0.35)),
  ).mul(0.4)
  const edge: N = smoothstep(0.7, 0.0, float(ENV.hi.x).sub(ax)).mul(0.16) // dirt collects where the mop does not reach
  const pits: N = smoothstep(0.42, 0.2, rock.g.div(0.08))
  let col: N = tint
    .mul(mix(vec3(1), detail('granite_tile', rock), 0.34))
    .mul(h.mul(0.14).add(0.93))
    .mul(vec3(1, 1, 1).add(vec3(0.02, 0, -0.03).mul(h2.sub(0.5).mul(2))))
  col = col
    .mul(float(1).sub(mid.sub(0.156).mul(0.9)))
    .mul(float(1).sub(scuff.mul(0.32)))
    .mul(float(1).sub(edge))
    .mul(float(1).sub(pits.mul(0.12)))
  m.colorNode = mix(col, vec3(0.105, 0.098, 0.088), grout.mul(0.72))
  m.roughnessNode = clamp(
    pack.x
      .sub(0.04)
      .sub(lane.mul(0.1))
      .add(h2.mul(0.07))
      .add(scuff.mul(0.3))
      .add(big.sub(0.5).mul(0.2))
      .add(grout.mul(0.5))
      .add(edge.mul(0.5)),
    0.18,
    0.9,
  )
  m.metalness = 0
  const fade: N = smoothstep(0.012, 0.002, px),
    bev: N = smoothstep(vec2(0.0045), vec2(0.0012), e)
      .mul(sign(f.sub(0.5)))
      .mul(0.3)
      .mul(fade)
  m.normalNode = toView(
    perturb(
      rn
        .mul(0.05)
        .add(bev)
        .add(vec2(h.sub(0.5), h2.sub(0.5)).mul(0.006)),
    ),
  )
}

/** 300 mm warning blocks, five by five truncated domes, individually faded. */
function tactileSurface(m: N) {
  const p: N = P.xz.toVar(),
    c: N = floor(p.div(0.3)),
    h: N = hash(c).toVar(),
    px: N = max(fwidth(p.x), fwidth(p.y))
  const q: N = fract(p.div(0.06)).sub(0.5).mul(0.06).toVar(),
    r: N = length(q),
    near: N = smoothstep(0.02, 0.004, px)
  const slope: N = smoothstep(0.0075, 0.009, r)
      .mul(smoothstep(0.0165, 0.0135, r))
      .mul(near),
    dome: N = smoothstep(0.0165, 0.0085, r).mul(near)
  const e: N = min(fract(p.div(0.3)), fract(p.div(0.3)).oneMinus()).mul(0.3),
    gr: N = smoothstep(px.mul(0.6).add(0.0018), 0.0006, min(e.x, e.y)).mul(clamp(float(0.004).div(max(px, 0.0018)), 0.1, 1))
  const dirt: N = NZ(P.xz.mul(0.8)).r,
    wear: N = texture(scan.concrete_floor_02.d, P.xz.mul(0.35)).g
  const base: N = mix(vec3(0.62, 0.31, 0.011), vec3(0.74, 0.41, 0.02), h)
  m.colorNode = mix(
    base
      .mul(float(1.06).sub(dirt.mul(0.42)).sub(wear.mul(0.5)))
      .mul(mix(0.8, 1.08, dome))
      .mul(mix(1, 0.86, slope)),
    vec3(0.1, 0.085, 0.06),
    gr.mul(0.7),
  )
  m.roughnessNode = clamp(float(0.5).add(dirt.sub(0.5).mul(0.5)).sub(dome.mul(0.12)), 0.25, 0.9)
  m.metalness = 0
  m.normalNode = toView(perturb(q.div(max(r, 0.0005)).mul(slope).mul(0.62)))
}

/** Glazed ceramic wall tile from a 1.27 m scan, with per-tile glaze drift and water streaks. */
function tileSurface(m: N, tint: N, pack: N) {
  const st = planar(),
    u: N = st.div(1.27),
    d: N = texture(scan.long_white_tiles.d, u),
    n: N = texture(scan.long_white_tiles.n, u).xy.mul(2).sub(1),
    r: N = texture(scan.long_white_tiles.r, u).r
  const id: N = floor(vec2(u.x.mul(31), u.y.mul(10))),
    h: N = hash(id),
    px: N = max(fwidth(st.x), fwidth(st.y)),
    keep: N = smoothstep(0.03, 0.006, px)
  const streak: N = NZ(vec2(st.x.mul(0.9), st.y.mul(0.07))).g,
    big: N = NZ(st.mul(0.17)).r
  const low: N = smoothstep(1.0, -0.15, P.y).mul(0.24),
    dirt: N = smoothstep(0.52, 0.86, streak.mul(0.6).add(big.mul(0.45)))
      .mul(0.2)
      .add(low.mul(big.add(0.4)))
  m.colorNode = tint
    .mul(detail('long_white_tiles', d))
    .mul(h.mul(0.09).mul(keep).add(0.95))
    .mul(mix(vec3(1), vec3(0.62, 0.55, 0.45), clamp(dirt, 0, 0.8)))
  m.roughnessNode = clamp(pack.x.sub(0.06).add(r.mul(0.34)).add(dirt.mul(0.6)).add(h.mul(0.04)), 0.09, 0.9)
  m.metalness = 0
  m.normalNode = toView(
    perturb(
      n.mul(0.55).add(
        vec2(h.sub(0.5), hash(id.add(9)).sub(0.5))
          .mul(0.028)
          .mul(keep),
      ),
    ),
  )
}

/** A downloaded texture in its own colours and its real size. Large areas get slow drift, so that the repeat is not seen. */
function scanSurface(m: N, tint: N, s: Surf) {
  const t = added[s.scan!],
    [w, h] = TEXTURES[s.scan!].size,
    st = planar(),
    piece: N = uv().x,
    q: N = st.div(vec2(w * (s.scale ?? 1), h * (s.scale ?? 1))).add(vec2(piece, piece.mul(7.3)))
  const drift: N = NZ(st.mul(0.17).add(0.4)).r
  const G = s.mean ? (s.grain ?? 1) : 1,
    mid: N = vec3(...((s.mean ?? [1, 1, 1]).map((v) => Math.max(0.004, v)) as [number, number, number])),
    raw: N = (texture(t.d, q) as N).rgb
  m.colorNode = (G > 1 ? pow(max(raw.div(mid), vec3(0.02)), vec3(G)).min(vec3(2.5)).mul(mid) : raw).mul(tint).mul(drift.sub(0.5).mul(0.35).add(1)).mul(piece.greaterThan(0.01).select(fract(piece.mul(13.7)).mul(0.14).add(0.93), 1))
  m.roughnessNode = clamp((texture(t.r, q) as N).r, 0.08, 1)
  m.metalness = 0
  const bump: N = (texture(t.n, q) as N).xy.mul(2).sub(1).mul(0.8 * Math.min(1.6, G))
  if (!s.joint) {
    m.normalNode = toView(perturb(bump))
    return
  }
  // joints: every piece gets its own part of the picture, a small difference in tone, soft edges and a recessed, dull, dirty joint
  const J = s.joint,
    row: N = floor(st.y.div(J.h)),
    g: N = vec2(st.x.div(J.w).add(row.mul(J.shift ?? 0)), st.y.div(J.h)).toVar(),
    c: N = floor(g).toVar(),
    f: N = fract(g).toVar(),
    k: N = hash(c).toVar(),
    k2: N = hash(c.add(17.3)).toVar(),
    e: N = min(f, f.oneMinus()).mul(vec2(J.w, J.h)).toVar(),
    px: N = max(fwidth(st.x), fwidth(st.y)).toVar(),
    half = J.gap / 2
  const own: N = q.add(vec2(k, k2)),
    dx: N = dFdx(q),
    dy: N = dFdy(q)
  const line: N = smoothstep(px.mul(0.6).add(half), half * 0.6, min(e.x, e.y)).mul(clamp(float(J.gap).div(max(px, J.gap)), 0, 1)).toVar(),
    jc = new THREE.Color(J.color)
  // stones of several tones: each takes one of them, neighbours differ (tones: how much of red, green, blue against the colour of the floor)
  let tone: N = vec3(1)
  J.tones?.forEach((v, i) => { tone = i ? select(k2.mul(J.tones!.length).greaterThanEqual(i), vec3(...v), tone) : vec3(...v) })
  m.colorNode = mix(
    (texture(t.d, own) as N).grad(dx, dy).rgb.mul(tint).mul(tone).mul(k.mul(0.12).add(0.94)).mul(drift.sub(0.5).mul(0.25).add(1)),
    vec3(jc.r, jc.g, jc.b).mul(drift.add(0.5)),
    line,
  )
  m.roughnessNode = clamp((texture(t.r, own) as N).grad(dx, dy).r.add(k2.sub(0.5).mul(0.08)).add(line.mul(0.5)), 0.08, 1)
  const bevel: N = smoothstep(vec2(half + 0.003), vec2(half), e).mul(sign(f.sub(0.5))).mul(0.35).mul(smoothstep(0.01, 0.002, px))
  m.normalNode = toView(perturb((texture(t.n, own) as N).grad(dx, dy).xy.mul(2).sub(1).mul(0.8).add(bevel).add(vec2(k.sub(0.5), k2.sub(0.5)).mul(0.006))))
}

/** Dirt where it belongs, on top of any surface. uv 0..1 over the patch, v = 1 at the top. */
function decalSurface(m: N, tint: N, s: Surf): N {
  const q: N = uv(),
    st = planar(),
    a: N = NZ(st.mul(0.9)).r,
    b: N = NZ(st.mul(3.1).add(0.3)).g,
    side: N = smoothstep(0, 0.22, q.x).mul(smoothstep(0, 0.22, q.x.oneMinus())),
    ends: N = smoothstep(0, 0.22, q.y).mul(smoothstep(0, 0.22, q.y.oneMinus()))
  let k: N
  if (s.wear === 'streak' || s.wear === 'rust') {
    // runs down from the top edge, thins out below, every run has its own length
    const run: N = NZ(vec2(st.x.mul(1.7), 0.37)).r,
      thin: N = NZ(vec2(st.x.mul(5.3), st.y.mul(0.13))).g
    k = smoothstep(0.38, 0.72, run.mul(0.65).add(thin.mul(0.45)))
      .mul(smoothstep(run.mul(-1.1).add(0.95), 1, q.y))
      .mul(side)
  } else if (s.wear === 'scuff') {
    const rub: N = NZ(vec2(st.x.mul(2.9), st.y.mul(0.55))).r
    k = smoothstep(0.5, 0.78, rub.mul(0.7).add(b.mul(0.35))).mul(a.add(0.3)).mul(side).mul(ends)
  } else k = smoothstep(0.34, 0.62, a.mul(0.75).add(b.mul(0.3))).mul(side).mul(ends)
  const alpha: N = clamp(k.mul(s.strength ?? 0.5), 0, 0.95).toVar()
  m.transparent = true
  m.depthWrite = false
  m.polygonOffset = true
  m.polygonOffsetFactor = m.polygonOffsetUnits = -2
  m.colorNode = tint.mul(b.mul(0.5).add(0.75))
  m.roughnessNode = float(0.85)
  m.metalness = 0
  m.opacityNode = alpha
  return null
}

/** Board-marked concrete, painted where the tint is light; `bed` is damp slab track. */
function concreteSurface(m: N, tint: N, pack: N, bed: boolean) {
  const st = planar(),
    k: Scan = bed ? 'concrete_wall_006' : 'concrete_wall_008',
    sc = bed ? 2 : 2.71
  const d: N = texture(scan[k].d, st.div(sc)),
    n: N = texture(scan[k].n, st.div(sc)).xy.mul(2).sub(1),
    r: N = texture(scan[k].r, st.div(sc)).r
  const big: N = NZ(st.mul(0.13).add(0.21)).r,
    streak: N = NZ(vec2(st.x.mul(0.6), st.y.mul(0.09))).g
  const stain: N = smoothstep(0.5, 0.85, big.mul(0.55).add(streak.mul(0.5))).mul(bed ? 0.4 : 0.16)
  let col: N = tint.mul(mix(vec3(1), detail(k, d), bed ? 0.85 : 0.6)).mul(mix(vec3(1), vec3(0.58, 0.5, 0.4), stain))
  let rough: N = pack.x.mul(r.mul(0.5).add(0.62))
  if (bed) {
    const wet: N = smoothstep(0.42, 0.66, big).toVar() // standing damp
    col = col.mul(float(1).sub(wet.mul(0.5)))
    rough = mix(rough, 0.16, wet)
  }
  m.colorNode = col
  m.roughnessNode = clamp(rough, 0.12, 1)
  m.metalness = 0
  m.normalNode = toView(perturb(n.mul(bed ? 0.9 : 0.6)))
}
