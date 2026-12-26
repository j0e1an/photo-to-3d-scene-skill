// Stairs, escalator and the B1F concourse they arrive in.
import * as THREE from 'three'
import { B1F, ESC, HALL, LANDING_AT, LANDING_LEN, OPEN, RISE, RISERS, STAIR, STAIR_END, TREAD } from './config'
import { Builder, S, poly, print } from './kit'
import { M, glow } from './shell'
import { P } from './art'

/** Distance (towards -z) of riser k's face, k = 1..RISERS. */
const riser = (k: number) => (k - 1) * TREAD + (k > LANDING_AT ? LANDING_LEN : 0)
/** Height of the stair walking surface at z. */
export function stairY(z: number) {
  let y = 0
  for (let k = 1; k <= RISERS; k++) if (-z >= riser(k)) y = k * RISE
  return y
}
/** Line through the nosings. */
const noseLine = (z: number) => {
  const d = -z,
    dl = riser(LANDING_AT),
    s = RISE / TREAD
  return d <= dl
    ? RISE + d * s
    : d <= dl + LANDING_LEN + TREAD
      ? LANDING_AT * RISE + Math.max(0, d - dl - LANDING_LEN) * s
      : Math.min(B1F, LANDING_AT * RISE + (d - dl - LANDING_LEN) * s)
}

const R = 0.62,
  RUN = B1F / ESC.slope
const ease = (t: number) => (t < -R ? 0 : t > R ? t : (t + R) ** 2 / (4 * R))
/** Escalator pitch line (step nose height). */
export const escY = (z: number) => ESC.slope * (ease(-z + ESC.z0 - R) - ease(-z + ESC.z0 - R - RUN))
const ESC_TOP = ESC.z0 - R - RUN

/** Sweeps a closed (x, n) section along a (z, y) polyline; n is the in-plane normal to the left of travel. */
export function sweepZY(b: Builder, s: S0, path: number[][], x: number, sec: number[][], caps = true) {
  const pos: number[] = [],
    idx: number[] = [],
    N = path.length,
    m = sec.length
  const area = sec.reduce((a, p, i) => {
    const q = sec[(i + 1) % m]
    return a + p[0] * q[1] - q[0] * p[1]
  }, 0)
  const ring = path.map((p, i) => {
    const a = path[Math.max(0, i - 1)],
      c = path[Math.min(N - 1, i + 1)]
    const t1 = norm([p[0] - a[0], p[1] - a[1]]),
      t2 = norm([c[0] - p[0], c[1] - p[1]]),
      t = norm([(i ? t1[0] : t2[0]) + (i < N - 1 ? t2[0] : t1[0]), (i ? t1[1] : t2[1]) + (i < N - 1 ? t2[1] : t1[1])])
    const n = [-t[1], t[0]],
      k = 1 / Math.max(0.5, i && i < N - 1 ? t[0] * t1[0] + t[1] * t1[1] : 1)
    return sec.map((q) => [x + q[0], p[1] + n[1] * q[1] * k, p[0] + n[0] * q[1] * k])
  })
  for (let i = 0; i < N - 1; i++)
    for (let j = 0; j < m; j++) {
      const a = ring[i][j],
        c = ring[i][(j + 1) % m],
        d = ring[i + 1][(j + 1) % m],
        e = ring[i + 1][j]
      pos.push(...(area > 0 ? [...a, ...c, ...d, ...a, ...d, ...e] : [...a, ...d, ...c, ...a, ...e, ...d]))
    }
  if (caps)
    for (const [r, f] of [
      [ring[0], 1],
      [ring[N - 1], -1],
    ] as const)
      for (let j = 1; j < m - 1; j++)
        pos.push(...(area > 0 === f > 0 ? [...r[0], ...r[j + 1], ...r[j]] : [...r[0], ...r[j], ...r[j + 1]]))
  let g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  // orientation check: outward normals must point away from the section centroid
  const c0 = ring[0].reduce((a, p) => [a[0] + p[0] / m, a[1] + p[1] / m, a[2] + p[2] / m], [0, 0, 0]),
    n = g.attributes.normal,
    q = ring[0][0]
  if ((q[0] - c0[0]) * n.getX(0) + (q[1] - c0[1]) * n.getY(0) + (q[2] - c0[2]) * n.getZ(0) < 0) {
    for (let i = 0; i < pos.length; i += 9)
      for (let k = 0; k < 3; k++) [pos[i + 3 + k], pos[i + 6 + k]] = [pos[i + 6 + k], pos[i + 3 + k]]
    g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
  }
  b.geo(s, g)
  void idx
}
type S0 = ReturnType<typeof S>
const norm = (v: number[]) => {
  const l = Math.hypot(v[0], v[1]) || 1
  return [v[0] / l, v[1] / l]
}
const rect = (w: number, n0: number, n1: number) => [
  [-w / 2, n0],
  [w / 2, n0],
  [w / 2, n1],
  [-w / 2, n1],
]

export function buildAscent(b: Builder) {
  stairs(b)
  escalator(b)
  concourse(b)
}

function stairs(b: Builder) {
  const { x0, x1 } = STAIR,
    tread = S(0xa9a69c, 0.5),
    run: number[][] = []
  const pts: number[][] = [[0, 0]]
  for (let k = 1; k <= RISERS; k++) {
    const z = -riser(k)
    pts.push([z, (k - 1) * RISE], [z, k * RISE])
  }
  b.profileZY(
    M.concrete,
    poly([...pts.map((p) => [p[0], p[1] - 0.02]), [STAIR_END, B1F - 0.4], [STAIR_END + 0.4, B1F - 0.4], [-0.9, 0], [0, -0.03]]),
    x0,
    x1,
  )
  for (let k = 1; k <= RISERS; k++) {
    const z = -riser(k),
      next = k === RISERS ? STAIR_END - 0.3 : -riser(k + 1),
      y = k * RISE
    b.span(tread, x0, x1, y - 0.03, y, next - 0.01, z + 0.018, 0.004)
    b.span(
      k === 1 || k === LANDING_AT || k === LANDING_AT + 1 || k === RISERS ? M.yellow : S(0x4a4b48, 0.8),
      x0 + 0.03,
      x1 - 0.03,
      y - 0.001,
      y + 0.0022,
      z - 0.034,
      z + 0.01,
      0.001,
    )
    b.span(M.steel, x0 + 0.03, x1 - 0.03, y - 0.022, y + 0.0014, z + 0.014, z + 0.021, 0.001)
    run.push([z, y])
  }
  // tactile warning at foot, landing and head
  b.span(M.tactile, x0 + 0.05, x1 - 0.05, 0, 0.004, 0.3, 0.9, 0)
  // side wall: solid down to the platform, its coping parallel to the nosings
  const line: number[][] = [[0.24, 0.32]]
  for (let z = 0.12; z > STAIR_END; z -= 0.12) line.push([z, noseLine(Math.min(z, 0)) + 0.17])
  line.push([STAIR_END, B1F + 0.17])
  b.profileZY(M.tile, poly([[0.24, 0], ...line, [STAIR_END, 0]]), x0 - 0.13, x0)
  sweepZY(b, M.steel, line, x0 - 0.065, rect(0.15, -0.026, 0.006))
  b.span(M.steel, x0 - 0.14, x0 + 0.01, 0, 0.33, 0.235, 0.25, 0.004)
  // barrier-free double handrails on both flanks, bent from one tube each
  const path = (h: number) => {
    const p: number[][] = [],
      dl = -riser(LANDING_AT),
      dl2 = dl - LANDING_LEN - TREAD,
      f = (z: number) => noseLine(z) + h
    const corner = (z: number, y: number, s1: number, s2: number) => {
      for (const t of [0.09, 0.03, -0.03, -0.09]) {
        const g = t > 0 ? s1 * -t : s2 * -t
        p.push([z + t, y + g])
      }
    }
    const s = RISE / TREAD
    p.push([0.62, f(0)])
    corner(0, f(0), 0, s)
    corner(dl, f(dl), s, 0)
    corner(dl2 + TREAD, f(dl2 + TREAD), 0, s)
    corner(STAIR_END + 0.02, B1F + h, s, 0)
    p.push([STAIR_END - 0.4, B1F + h])
    return p
  }
  for (const [x, wall] of [
    [x0 + 0.075, x0],
    [x1 - 0.075, x1],
  ]) {
    for (const h of [0.88, 0.66]) {
      const p = path(h),
        low = p[0],
        hi = p[p.length - 1]
      b.tube(
        M.steel,
        p.map((q) => [x, q[1], q[0]]),
        0.017,
        150,
        12,
        0.5,
      )
      b.rod(M.steel, [x, low[1], low[0]], [x, low[1], low[0] + 0.004], 0.019, 12)
      b.rod(M.steel, [x, hi[1], hi[0]], [x, hi[1], hi[0] - 0.004], 0.019, 12)
    }
    // stanchions carry both rails and stand on the stair string
    for (const z of [0.35, -0.9, -2.2, -3.5, -4.8, -5.9, -6.9, -8.2, -9.5, -10.8, -12.1, STAIR_END - 0.2]) {
      const y = z > 0 ? 0 : stairY(z - 0.001),
        t = (z > 0 ? noseLine(0) : noseLine(z)) + 0.88
      b.rod(M.steel, [x, y, z], [x, t - 0.014, z], 0.0145, 10)
      b.rod(M.steel, [x, y, z], [x, y + 0.01, z], 0.036, 14)
      for (const q of [-1, 1]) b.bolt(M.steelDark, x + q * 0.024, y + 0.01, z, 0.005, 0.004)
    }
    void wall
  }
  // store-room enclosure under the upper flight, seen from the north
  b.span(M.tile, x0 - 0.13, 1.88, 0, 3.9, STAIR_END - 0.12, STAIR_END, 0)
  b.at(-0.9, 0, STAIR_END - 0.12, Math.PI, () => {
    b.box(M.steelDark, 0, 1.04, 0.012, 0.98, 2.08, 0.05, 0.006)
    b.panel(print(P.cabinet('#9ba39d', 1)), 0, 1.03, 0.039, 0.9, 2.0)
    b.panel(print(P.doorSign()), 0, 1.5, 0.042, 0.2, 0.28)
    b.rod(M.steel, [0.36, 1, 0.03], [0.36, 1, 0.08], 0.011, 8)
    b.rod(M.steel, [0.37, 1, 0.08], [0.26, 1, 0.08], 0.011, 8)
  })
  for (const z of [0.9, 0.9]) void z
}

function escalator(b: Builder) {
  const c = ESC.x,
    zs: number[] = []
  for (let z = 0.55; z > ESC_TOP - 2.1; z -= 0.1) zs.push(z)
  const end = zs[zs.length - 1],
    band = (o0: number, o1: number, a = 0.55, e = end) => {
      const q = zs.filter((z) => z <= a + 1e-6 && z >= e - 1e-6)
      return poly([
        ...q.map((z) => [z, escY(z) + o0]),
        ...q
          .slice()
          .reverse()
          .map((z) => [z, escY(z) + o1]),
      ])
    }
  const line = (o: number) => zs.map((z) => [z, escY(z) + o])
  for (const s of [-1, 1]) {
    const inner = c + s * 0.515,
      outer = c + s * 0.8,
      X = (a: number, d: number) => [Math.min(a, d), Math.max(a, d)] as const
    b.profileZY(S(0x9b9d9a, 0.3, 0.85), band(-0.3, 0.13), ...X(inner - s * 0.004, inner + s * 0.02)) // skirt
    sweepZY(b, M.rubber, line(0.075), inner - s * 0.012, rect(0.016, -0.012, 0.012), true) // skirt brush
    sweepZY(b, M.steel, line(0.13), c + s * 0.57, rect(0.13, 0, 0.03))
    sweepZY(b, M.steel, line(0.15), c + s * 0.725, rect(0.17, -0.02, 0.012)) // decks
    // glass balustrade and rubber handrail share one exact outline with semicircular newels
    const H0 = 0.17,
      H1 = 0.9,
      r = (H1 - H0) / 2,
      zb = 0.42,
      zt = end + 0.45,
      q = zs.filter((z) => z <= zb && z >= zt)
    const arc = (z: number, dir: number, rr: number, n = 14) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = -Math.PI / 2 + (Math.PI * i) / n
        return [z + dir * Math.cos(a) * rr, escY(z) + H0 + r + Math.sin(a) * rr]
      })
    const outline = [
      ...arc(zb, 1, r),
      ...q.slice(1, -1).map((z) => [z, escY(z) + H1]),
      ...arc(zt, -1, r).reverse(),
      ...q
        .slice(1, -1)
        .reverse()
        .map((z) => [z, escY(z) + H0]),
    ]
    const gx = c + s * 0.64
    b.profileZY(M.glass, poly(outline), gx - 0.006, gx + 0.006)
    const rail = [
      ...arc(zb, 1, r + 0.012).slice(1),
      ...q.slice(1, -1).map((z) => [z, escY(z) + H1 + 0.012]),
      ...arc(zt, -1, r + 0.012)
        .reverse()
        .slice(0, -1),
    ]
    // C-shaped rubber section wrapped over a steel guide
    const C = [
      [-0.012, 0.0],
      [-0.03, -0.006],
      [-0.04, 0.006],
      [-0.038, 0.022],
      [-0.024, 0.034],
      [0, 0.038],
      [0.024, 0.034],
      [0.038, 0.022],
      [0.04, 0.006],
      [0.03, -0.006],
      [0.012, 0.0],
    ]
    sweepSmooth(b, S(0x1c2021, 0.38), rail, gx, C)
    sweepZY(b, M.steel, rail, gx, rect(0.022, -0.02, 0.002))
    for (const z of [-0.6, -2.4, -4.2, -6, -7.8, -9.6])
      b.span(M.steel, gx - 0.012, gx + 0.012, escY(z) + H0 - 0.02, escY(z) + H0 + 0.03, z - 0.05, z + 0.05, 0.003)
    // newel base where the handrail enters the balustrade
    b.span(M.brushed, ...X(c + s * 0.52, outer), 0, 0.17, 0.5, 0.86, 0.02)
    b.span(M.rubber, gx - 0.055, gx + 0.055, 0.17, 0.215, 0.62, 0.8, 0.01)
    b.at(gx, 0.09, 0.862, 0, () => {
      b.disc(M.dark, 0, 0, 0.001, 0.032, 0, 0, 20)
      b.disc(s > 0 ? glow(0xd2402c, 1.6, 'sign') : glow(0x3fbf72, 2.6, 'sign'), 0, 0, 0.002, 0.02, 0, 0, 16)
    })
  }
  // truss cladding: closed to the platform, jointed every 1.4 m
  const zc = zs.filter((z) => z <= 0.5)
  const clad = (x0: number, x1: number, m: S0) => {
    for (let i = 0; i < zc.length - 1; i += 14) {
      const q = zc.slice(i, Math.min(zc.length, i + 15)),
        g = 0.004,
        a = q.map((z, j) => [j === 0 ? z - g : j === q.length - 1 ? z + g : z, escY(z) + 0.14])
      b.profileZY(m, poly([...a, [a[a.length - 1][0], 0.12], [a[0][0], 0.12]]), x0, x1)
    }
  }
  clad(1.86, 1.88, S(0xb9bcb8, 0.36, 0.78))
  b.profileZY(
    M.dark,
    poly([[0.48, 0], [0.48, 0.12], ...zc.filter((z) => z < 0.3).map((z) => [z, escY(z) + 0.1]), [end, 0]]),
    1.82,
    1.859,
  )
  b.span(M.rubber, 1.84, 1.885, 0, 0.12, end, 0.5, 0.003)
  clad(0.13, 0.25, S(0xb9bcb8, 0.36, 0.78))
  b.span(M.rubber, 0.13, 0.25, 0, 0.12, end, 0.5, 0)
  sweepZY(
    b,
    M.steel,
    zc.map((z) => [z, escY(z) + 0.14]),
    0.19,
    rect(0.14, -0.004, 0.012),
  )
  // landing plates and combs
  for (const [y, z, d] of [
    [0, ESC.z0 + 0.62, 1],
    [B1F, ESC_TOP - 1.2, -1],
  ]) {
    b.span(M.steelDark, c - 0.52, c + 0.52, y - 0.02, y + 0.006, Math.min(z, z + d * 1.3), Math.max(z, z + d * 1.3), 0.002)
    for (let i = 0; i < 46; i++)
      b.span(
        M.steel,
        c - 0.5 + i * 0.0218,
        c - 0.49 + i * 0.0218,
        y + 0.004,
        y + 0.009,
        Math.min(z + d * 0.16, z + d * 1.24),
        Math.max(z + d * 0.16, z + d * 1.24),
        0,
      )
    b.span(M.yellow, c - 0.5, c + 0.5, y + 0.002, y + 0.011, z - 0.07, z + 0.07, 0.003)
    for (let i = 0; i < 40; i++)
      b.span(
        M.yellow,
        c - 0.49 + i * 0.025,
        c - 0.478 + i * 0.025,
        y + 0.001,
        y + 0.008,
        Math.min(z - d * 0.12, z),
        Math.max(z - d * 0.12, z),
        0,
      )
  }
  b.span(M.dark, c - 0.52, c + 0.52, -0.02, 0.0, 0.9, -0.3, 0)
  // guide bollards
  for (const x of [0.16, 1.96]) {
    b.rod(M.steel, [x, 0, 1.75], [x, 0.92, 1.75], 0.032, 18)
    b.rod(M.steel, [x, 0.92, 1.75], [x, 0.935, 1.75], 0.032, 18, 0.02)
    b.rod(M.yellow, [x, 0.78, 1.75], [x, 0.84, 1.75], 0.0328, 18)
    b.rod(M.steelDark, [x, 0, 1.75], [x, 0.014, 1.75], 0.07, 20)
  }
}
/** Section sweep with smooth normals, for soft rubber. */
function sweepSmooth(b: Builder, s: S0, path: number[][], x: number, sec: number[][]) {
  const N = path.length,
    m = sec.length,
    pos: number[] = [],
    idx: number[] = []
  path.forEach((p, i) => {
    const a = path[Math.max(0, i - 1)],
      c = path[Math.min(N - 1, i + 1)],
      t = norm([c[0] - a[0], c[1] - a[1]])
    let n = [-t[1], t[0]]
    const out = [t[1], -t[0]]
    if (outward(path) < 0) n = out
    for (const q of sec) pos.push(x + q[0], p[1] + n[1] * q[1], p[0] + n[0] * q[1])
  })
  for (let i = 0; i < N - 1; i++)
    for (let j = 0; j < m; j++) {
      const a = i * m + j,
        c = i * m + ((j + 1) % m)
      idx.push(a, c, c + m, a, c + m, a + m)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // section vertex 5 is the crown: its normal has to agree with the outward direction
  const k = Math.floor(N / 2) * m + 5,
    n = g.attributes.normal
  if (n.getY(k) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
    g.setIndex(idx)
    g.computeVertexNormals()
  }
  b.geo(s, g)
}
const outward = (p: number[][]) => {
  let a = 0
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length]
    a += p[i][0] * q[1] - q[0] * p[i][1]
  }
  return -a
}

/** One escalator step, origin at the nose centre; tread runs towards -z. */
export function buildStep(b: Builder) {
  const w = 1.0,
    d = 0.4,
    alu = S(0x8b8d8a, 0.42, 0.8),
    gap = S(0x666865, 0.5, 0.8) // near the cleats' tone: a 20 mm pitch is sub-pixel a few metres away and beats into moire if the contrast is high
  b.span(gap, -w / 2, w / 2, -0.05, -0.008, -d, 0, 0)
  b.span(gap, -w / 2, w / 2, -0.24, -0.01, -0.02, -0.006, 0)
  for (let i = 0; i < 50; i++) {
    const x = -w / 2 + 0.01 + i * 0.02
    const m = i < 2 || i > 47 ? M.yellow : alu
    b.span(m, x - 0.0045, x + 0.0045, -0.01, 0, -d + 0.004, 0, 0)
    b.span(alu, x - 0.0045, x + 0.0045, -0.235, -0.002, -0.008, 0, 0)
  }
  b.span(M.yellow, -w / 2, w / 2, -0.009, 0.0004, -0.034, 0, 0)
  b.span(M.yellow, -w / 2, w / 2, -0.009, 0.0004, -d + 0.002, -d + 0.024, 0)
}
export const STEP_D = 0.4,
  STEP_START = ESC.z0 + 0.62,
  STEP_COUNT = Math.ceil((STEP_START - (ESC_TOP - 1.2)) / STEP_D) + 1
export function stepPose(i: number, travel: number): [number, number, number] {
  const z = STEP_START + 0.2 - ((i * STEP_D + travel) % (STEP_COUNT * STEP_D))
  return [ESC.x, escY(z) - 0.002, z]
}

function concourse(b: Builder) {
  const y = B1F,
    { x: W, z0, z1, h } = HALL,
    top = y + h,
    wall = S(0xdcdad2, 0.24, 0, { kind: 'walltile' })
  const slab = (x0: number, x1: number, a: number, c: number) => {
    b.span(M.floor, x0, x1, y - 0.05, y, a, c, 0)
    b.span(M.concrete, x0, x1, 4.84, y - 0.05, a, c, 0)
  }
  slab(-W, W, z0, OPEN.z0 - 0.02)
  slab(-W, W, OPEN.z1 + 0.1, z1)
  slab(-W, OPEN.x0 - 0.1, OPEN.z0 - 0.02, OPEN.z1 + 0.1)
  slab(OPEN.x1 + 0.1, W, OPEN.z0 - 0.02, OPEN.z1 + 0.1)
  b.span(M.steel, OPEN.x0, OPEN.x1, y - 0.06, y + 0.002, OPEN.z0 - 0.04, OPEN.z0 + 0.0, 0.002)
  b.span(M.tactile, STAIR.x0, STAIR.x1, y, y + 0.004, OPEN.z0 - 1.0, OPEN.z0 - 0.4, 0)
  for (const s of [-1, 1]) {
    b.span(wall, s > 0 ? W : -W - 0.2, s > 0 ? W + 0.2 : -W, y, top, z0, z1, 0)
    b.span(M.rubber, s > 0 ? W - 0.012 : -W, s > 0 ? W : -W + 0.012, y, y + 0.1, z0, z1, 0)
  }
  b.span(wall, -W - 0.2, W + 0.2, y, top, z1, z1 + 0.2, 0)
  b.span(wall, -W - 0.2, W + 0.2, y, top, z0 - 0.2, z0, 0)
  // suspended metal-panel ceiling with recessed warm light panels and downlights
  const panel = S(0xd9d7cf, 0.88),
    dx = (2 * W) / 12,
    nz = 23,
    dz = (z1 - z0) / nz
  b.span(S(0x77756e, 0.9), -W, W, top + 0.026, top + 0.2, z0, z1, 0)
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < nz; j++) {
      const x = -W + (i + 0.5) * dx,
        z = z0 + (j + 0.5) * dz
      if ((i === 2 || i === 5 || i === 9) && j % 3 === 1) {
        // light panel
        b.box(M.white, x, top + 0.02, z, dx - 0.01, 0.02, dz - 0.01, 0.002)
        b.panel(glow(0xfff0da, 8.5, 'hall', true), x, top + 0.0, z, dx - 0.12, dz - 0.12, 0, Math.PI / 2)
        b.light([x, top - 0.005, z], [(dx - 0.12) / 2, 0, 0], [0, 0, (dz - 0.12) / 2], [0, -1, 0], [10.5, 9.5, 7.9], 'hall')
      } else b.box(panel, x, top + 0.012, z, dx - 0.005, 0.024, dz - 0.005, 0.003)
      if ((i === 4 || i === 7) && j % 4 === 3) {
        b.rod(M.white, [x, top - 0.004, z], [x, top + 0.004, z], 0.075, 24)
        b.disc(glow(0xffdcae, 14, 'hall', true), x, top - 0.0045, z, 0.055, 0, Math.PI / 2)
        b.light([x, top - 0.006, z], [0.049, 0, 0], [0, 0, 0.049], [0, -1, 0], [14, 10, 5.9], 'hall')
      } // sampled directly: chance hits on a disc this small leave fireflies in the bake
    }
  // safety-glass parapet round the void
  const post = (x: number, z: number) => {
    b.span(M.steel, x - 0.02, x + 0.02, y, y + 1.1, z - 0.02, z + 0.02, 0.003)
    b.box(M.steelDark, x, y + 0.006, z, 0.12, 0.012, 0.12, 0.002)
    for (const i of [-1, 1]) for (const j of [-1, 1]) b.bolt(M.steel, x + i * 0.042, y + 0.012, z + j * 0.042, 0.007, 0.006)
  }
  for (const s of [-1, 1]) {
    const x = s * 2.2
    for (let i = 0; i <= 7; i++) post(x, OPEN.z0 + 0.2 + (i * (OPEN.z1 + 0.08 - OPEN.z0 - 0.2)) / 7)
    b.span(M.glass, x - 0.006, x + 0.006, y + 0.07, y + 1.05, OPEN.z0 + 0.2, OPEN.z1 + 0.1, 0)
    b.rod(M.steel, [x, y + 1.115, OPEN.z0 + 0.12], [x, y + 1.115, OPEN.z1 + 0.18], 0.024, 14)
    b.span(M.steel, x - 0.03, x + 0.03, y, y + 0.05, OPEN.z0, OPEN.z1 + 0.13, 0.003)
  }
  const zp = OPEN.z1 + 0.1
  for (const x of [-1.1, 0, 1.1]) post(x, zp)
  b.span(M.glass, -2.2, 2.2, y + 0.07, y + 1.05, zp - 0.006, zp + 0.006, 0)
  b.rod(M.steel, [-2.22, y + 1.115, zp], [2.22, y + 1.115, zp], 0.024, 14)
  b.span(M.steel, -2.2, 2.2, y, y + 0.05, zp - 0.03, zp + 0.03, 0.003)
  // ticket gates
  const gz = -19
  for (let i = 0; i < 6; i++)
    b.at(-3.0 + i * 1.1, y, gz, 0, () => {
      b.box(M.brushed, 0, 0.5, 0, 0.24, 0.96, 1.7, 0.03)
      b.box(M.rubber, 0, 0.04, 0, 0.26, 0.08, 1.74, 0.01)
      b.box(S(0x2a3033, 0.25), 0, 0.99, 0, 0.23, 0.03, 1.66, 0.012)
      for (const s of [-1, 1]) {
        b.box(S(0x3f86a8, 0.3), 0, 1.012, s * 0.58, 0.17, 0.02, 0.2, 0.006)
        b.at(0, 0.8, s * 0.853, s > 0 ? 0 : Math.PI, () =>
          b.panel(print(P.gateDisplay(i !== 2), 0.2, 2.2, 'sign'), 0, 0, 0, 0.18, 0.112),
        )
      }
      if (i < 5)
        for (const s of [-1, 1]) b.box(S(0xb9382a, 0.5), 0.12 + (s > 0 ? 0.14 : 0.72), 0.72, 0.1, 0.26, 0.34, 0.02, 0.008)
    })
  for (const s of [-1, 1]) {
    const a = s > 0 ? 2.72 : -7.2,
      c = s > 0 ? 7.2 : -3.2
    b.span(M.glass, a, c, y + 0.1, y + 1.2, gz - 0.006, gz + 0.006, 0)
    b.rod(M.steel, [a, y + 1.22, gz], [c, y + 1.22, gz], 0.022, 12)
    for (let x = a; x <= c + 0.01; x += (c - a) / 4) b.rod(M.steel, [x, y, gz], [x, y + 1.22, gz], 0.02, 12)
  }
  b.at(-0.2, y + 2.42, gz, 0, () => {
    b.box(M.dark, 0, 0, 0, 4.4, 0.84, 0.16, 0.01)
    for (const ry of [0, Math.PI])
      b.at(0, 0, 0, ry, () => b.panel(print(P.gateSign(), 0.4, 1.25, 'sign'), 0, 0, 0.082, 4.3, 0.79))
  })
  for (const x of [-1.8, 1.4]) b.rod(M.steelDark, [x, y + 2.8, gz], [x, top + 0.02, gz], 0.014, 8)
  // back wall: lit posters and maps
  const frame = (c: HTMLCanvasElement, x: number, yy: number, z: number, w: number, hh: number, ry: number, g: number) =>
    b.at(x, yy, z, ry, () => {
      b.box(M.steelDark, 0, 0, 0.04, w + 0.1, hh + 0.1, 0.08, 0.006)
      b.panel(print(c, 0.25, g, g ? 'ad' : undefined), 0, 0, 0.082, w, hh)
    })
  frame(P.posters.shinjuku(), -4.6, y + 1.5, z0, 1.05, 1.5, 0, 1.15)
  frame(P.posters.temple(), -2.9, y + 1.5, z0, 1.05, 1.5, 0, 1.15)
  frame(P.posters.city(), 0.6, y + 1.5, z0, 2.4, 1.4, 0, 1.15)
  frame(P.routeMap(), 4.4, y + 1.5, z0, 1.2, 1.42, 0, 0)
  frame(P.posters.ramen(), -W, y + 1.5, -7, 1.05, 1.5, Math.PI / 2, 1.15)
  frame(P.posters.whisky(), W, y + 1.5, -8, 2.4, 1.4, -Math.PI / 2, 1.15)
  frame(P.posters.fuji(), -W, y + 1.5, -13, 2.4, 1.4, Math.PI / 2, 1.15)
  frame(P.wallName(), 0, y + 1.9, z1, 1.8, 0.5, Math.PI, 1.1)
}
