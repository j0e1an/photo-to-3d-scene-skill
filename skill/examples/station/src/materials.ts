// Station materials: scanned PBR maps in world metres + procedural wear, lit by baked irradiance probes.
import * as THREE from 'three'
import { LightingNode, MeshStandardNodeMaterial } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { EDGE, GRID, HALF, LEVELS, TRACK, TRAIN, nightMix, rng, trainU, type Fixture } from './config'
import type { Surf } from './kit'
import { brushed } from './prints'

const {
  abs,
  attribute,
  bumpMap,
  cameraPosition,
  cameraViewMatrix,
  clamp,
  dot,
  exp,
  float,
  floor,
  fract,
  fwidth,
  dFdx,
  dFdy,
  max,
  min,
  mix,
  mod,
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
  step,
  texture,
  texture3D,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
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
    SCANS.flatMap((k) => {
      scan[k] = {} as never
      return (['d', 'n', 'r'] as const).map(async (m) => {
        const t = await L.loadAsync(`${import.meta.env.BASE_URL}tex/${k}_${m === 'd' ? 'diff' : m === 'n' ? 'nor' : 'rough'}.jpg`)
        t.colorSpace = m === 'd' ? THREE.SRGBColorSpace : THREE.NoColorSpace
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.anisotropy = 8
        scan[k][m] = t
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

const probes: THREE.Data3DTexture[] = []
export const envU = {
  tex: null as THREE.Texture | null,
  avg: uniform(new THREE.Vector3(0.4, 0.4, 0.4)),
  gain: uniform(0.9),
  pos: new THREE.Vector3(2.2, 1.75, 11),
}

export async function loadProbes() {
  await Promise.all(
    ['active', 'night'].map(async (k, i) => {
      const r = await fetch(`${import.meta.env.BASE_URL}bake/${k}.bin`)
      if (!r.ok) throw new Error(`probe grid ${k} missing: run "npm run bake"`)
      const data = new Uint16Array(await r.arrayBuffer()),
        { nx, ny, nz } = GRID
      if (data.length !== nx * ny * nz * 24) throw new Error(`probe grid ${k} does not match GRID: run "npm run bake"`)
      const t = new THREE.Data3DTexture(data, nx * 6, ny, nz)
      t.format = THREE.RGBAFormat
      t.type = THREE.HalfFloatType
      t.minFilter = t.magFilter = THREE.LinearFilter
      t.unpackAlignment = 1
      t.needsUpdate = true
      probes[i] = t
    }),
  )
}
/** Mean probe colour around the reflection capture point; normalises the environment map. */
export function probeMean(night: number) {
  const { nx, ny, nz, pitch, origin } = GRID,
    c = envU.pos,
    out = new THREE.Vector3()
  let n = 0
  const at = [Math.round((c.x - origin.x) / pitch), Math.round((c.y - origin.y) / pitch), Math.round((c.z - origin.z) / pitch)]
  for (let z = at[2] - 8; z <= at[2] + 8; z += 2)
    for (let l = 0; l < 6; l++)
      for (const [m, w] of [
        [0, 1 - night],
        [1, night],
      ]) {
        const d = probes[m].image.data as unknown as Uint16Array,
          i = (l * nx + at[0] + nx * 6 * (at[1] + ny * Math.min(nz - 1, Math.max(0, z)))) * 4
        out.x += w * THREE.DataUtils.fromHalfFloat(d[i])
        out.y += w * THREE.DataUtils.fromHalfFloat(d[i + 1])
        out.z += w * THREE.DataUtils.fromHalfFloat(d[i + 2])
        n += w
      }
  return out.divideScalar(n)
}

// ------------------------------------------------------------------ probe irradiance
/** Six-lobe irradiance (E / pi) at a world position for a world normal. */
export function probeLight(p: N, n: N): N {
  const { nx, ny, nz, pitch, origin: o } = GRID,
    size = vec3(nx, ny, nz)
  const q: N = clamp(
    p
      .add(n.mul(0.34))
      .sub(vec3(o.x, o.y, o.z))
      .div(pitch),
    vec3(0),
    size.sub(1),
  )
    .add(0.5)
    .div(size)
    .toVar()
  const w: N = n.mul(n)
  const lobe = [select(n.x.greaterThan(0), 0, 1), select(n.y.greaterThan(0), 2, 3), select(n.z.greaterThan(0), 4, 5)]
  const grid = (t: THREE.Data3DTexture): N => {
    const s = (l: N) => (texture3D(t, vec3(float(l).add(q.x).div(6), q.y, q.z)) as N).level(0).rgb
    return s(lobe[0]).mul(w.x).add(s(lobe[1]).mul(w.y)).add(s(lobe[2]).mul(w.z))
  }
  const box: N = mix(grid(probes[0]), grid(probes[1]), nightMix).toVar()
  // beyond the lattice: station glow decays into the bores, sodium lamps every 12 m take over
  const d: N = max(abs(p.z).sub(HALF + 0.8), 0).toVar(),
    cell: N = mod(d.add(1.8), 12).sub(6)
  const sod: N = vec3(0.21, 0.105, 0.033)
    .mul(exp(cell.mul(cell).mul(-0.11)))
    .mul(mix(0.85, 1.4, nightMix))
    .mul(smoothstep(0, 5, d))
  return box
    .mul(exp(d.mul(-0.17)))
    .add(sod)
    .add(vec3(0.0035, 0.0032, 0.003).mul(step(0.01, d)))
}

/** Moving light from the trains: headlight cones and the wash from lit saloon windows. */
function trainLight(p: N, n: N): N {
  let sum: N = vec3(0)
  trainU.forEach((t, i) => {
    const s = i ? 1 : -1,
      dir = i ? 1 : -1
    for (const e of [-1, 1]) {
      const v: N = vec3(s * TRACK + e * 0.78, 1.91, t.nose).sub(p),
        d2: N = dot(v, v),
        l: N = v.div(d2.sqrt()),
        c: N = l.z.mul(-dir)
      sum = sum.add(
        vec3(1, 0.93, 0.8)
          .mul(t.head)
          .mul(
            smoothstep(0.93, 0.995, c)
              .mul(260)
              .add(smoothstep(0.55, 0.95, c).mul(16)),
          )
          .mul(clamp(dot(n, l), 0, 1))
          .div(d2.add(3)),
      )
    }
    const along: N = p.z.sub(t.nose).mul(-dir),
      dx: N = abs(p.x.sub(s * TRACK)).sub(1.4),
      tow: N = sign(float(s * TRACK).sub(p.x))
    const facing: N = clamp(n.x.mul(tow).mul(0.62).add(n.y.mul(0.2)).add(0.16), 0, 1)
    sum = sum.add(
      vec3(1, 0.95, 0.86)
        .mul(t.cabin)
        .mul(0.62)
        .mul(exp(max(dx, 0).mul(-0.62)))
        .mul(facing)
        .mul(smoothstep(-2, 1, along))
        .mul(smoothstep(TRAIN + 2, TRAIN - 1, along))
        .mul(smoothstep(-0.9, 0.5, p.y))
        .mul(smoothstep(4.4, 2.0, p.y)),
    )
  })
  return sum
}

/** Adds probe diffuse + capture specular. No hemisphere, no uniform ambient, no PMREM diffuse. */
class StationLight extends LightingNode {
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
    let e: N
    if (this.kind === 'interior')
      e = mix(vec3(0.3, 0.292, 0.275), vec3(0.72, 0.705, 0.665), smoothstep(-1, 1, n.y))
        .mul(mix(1, 0.5, smoothstep(1.1, 0.05, p.y)))
        .toVar()
    else e = probeLight(p, n).add(trainLight(p, n).div(Math.PI)).toVar()
    ctx.irradiance.addAssign(e.mul(Math.PI))
    if (envU.tex) {
      // mirror direction, bent to the normal on rough surfaces, parallax-corrected to the station box
      const v: N = (positionViewDirection as N).negate().reflect(normalView),
        r: N = (mix(v, normalView, pow(roughness, 4)) as N).normalize().transformDirection(TSL.cameraWorldMatrix)
      const lo = vec3(-8.2, -1.3, -56),
        hi = vec3(8.2, 4.2, 56),
        q: N = clamp(p, lo.add(0.02), hi.sub(0.02))
      const t: N = max(hi.sub(q).div(r), lo.sub(q).div(r)),
        hit: N = q.add(r.mul(min(t.x, min(t.y, t.z)))).sub(vec3(envU.pos.x, envU.pos.y, envU.pos.z))
      const dir: N = p.y.greaterThan(4.6).select(r, hit.normalize())
      // localise: scale the single capture by how bright it really is here
      const local: N = clamp(e.div(envU.avg), vec3(0.02), vec3(3))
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
  const m = new MeshStandardNodeMaterial() as N
  const tint: N = attribute('color', 'vec3'),
    pack: N = uv()
  let alpha: N | null = null
  m.roughness = s.rough
  m.metalness = s.metal
  const K = s.kind
  if (K === 'print') {
    m.map = map
    m.colorNode = texture(map!, uv()).rgb.mul(tint)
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
    m.roughnessNode = clamp(float(0.03).add(smear.sub(0.5).mul(0.14)), 0.03, 0.2)
    m.opacityNode = alpha
  } else if (K === 'paint') {
    const st = planar()
    m.colorNode = tint.mul(grime(st, 0.8))
    m.metalnessNode = pack.y
    m.roughnessNode = clamp(pack.x.add(NZ(st.mul(0.9)).r.sub(0.55).mul(0.22)), 0.06, 1)
  } else if (K === 'floor') floorSurface(m, tint, pack)
  else if (K === 'tactile') tactileSurface(m)
  else if (K === 'walltile') tileSurface(m, tint, pack)
  else concreteSurface(m, tint, pack, K === 'bed')

  if (s.gain > 0)
    m.emissiveNode = (K === 'print' ? texture(map!, uv()).rgb : tint)
      .mul(attribute('emissiveGain', 'float'))
      .mul(fixtureLevel(s.fixture))
  m.setupEnvironment = () => new StationLight(K, alpha)
  m.customProgramCacheKey = () => ['station', K, s.fixture ?? '', s.gain > 0, s.opacity ?? '', map?.uuid ?? ''].join('|')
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
  // commuters polish two lanes beside the column line and leave drag marks across them
  const ax: N = abs(p.x),
    lane: N = smoothstep(1.15, 0.2, abs(ax.sub(2.15)))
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
  const edge: N = smoothstep(0.45, 0.02, abs(ax.sub(3.29)))
    .mul(0.12)
    .add(smoothstep(0.8, 0.36, max(ax, abs(mod(p.y.add(4), 8).sub(4)))).mul(0.2))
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
  const p: N = P.xz.sub(vec2(sign(P.x).mul(3.29), 0)).toVar(),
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
  const low: N = smoothstep(1.0, -0.15, P.y).mul(P.y.lessThan(4.5).select(0.24, 0)),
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
    // brake dust between the rails and standing damp in the drain
    const x: N = abs(abs(P.x).sub(TRACK)),
      rust: N = smoothstep(0.42, 0.05, abs(x.sub(0.7525))),
      wet: N = smoothstep(0.75, 0.2, x)
        .mul(smoothstep(0.42, 0.66, big))
        .toVar()
    col = col.mul(mix(vec3(1), vec3(0.62, 0.42, 0.3), rust.mul(0.75))).mul(float(1).sub(wet.mul(0.5)))
    rough = mix(rough, 0.16, wet)
  }
  m.colorNode = col
  m.roughnessNode = clamp(rough, 0.12, 1)
  m.metalness = 0
  m.normalNode = toView(perturb(n.mul(bed ? 0.9 : 0.6)))
  void EDGE
  void cameraPosition
  void vec4
}
