// Where a moving thing is at a given moment. Pure arithmetic, used in the browser and by npm run plan.
import type { Move } from '../moves'
import type { Place } from '../layout'

/** Metres travelled after t seconds on a way of length L: speeds up with a, keeps v, brakes with a. */
export function travelled(L: number, v: number, a: number, t: number) {
  const r = Math.min(v / a, Math.sqrt(L / a)),
    top = a * r,
    all = 2 * r + Math.max(0, L - top * r) / top
  if (t <= 0) return 0
  if (t >= all) return L
  if (t < r) return (a * t * t) / 2
  if (t > all - r) return L - (a * (all - t) ** 2) / 2
  return (a * r * r) / 2 + top * (t - r)
}
export function seconds(L: number, v: number, a: number) {
  const r = Math.min(v / a, Math.sqrt(L / a))
  return 2 * r + Math.max(0, L - a * r * r) / (a * r)
}
const lengths = (p: number[][]) => p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1]))
/** Place and direction after s metres on a path of [x, z] points. */
function along(path: number[][], s: number) {
  const L = lengths(path)
  let i = 0
  while (i < L.length - 1 && s > L[i]) s -= L[i++]
  const [a, b] = [path[i], path[i + 1]],
    k = Math.min(1, Math.max(0, s / L[i]))
  return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, ry: Math.atan2(b[0] - a[0], b[1] - a[1]) }
}
/** Where a drive is t seconds after its start. Between two journeys it is away (null). */
function drive(m: Extract<Move, { kind: 'drive' }>, t: number) {
  const L = lengths(m.path).reduce((a, b) => a + b, 0),
    marks = [0, ...(m.stops ?? []).map((s) => s.at), L]
  t = Math.max(0, t) % Math.max(m.every, 1)
  for (let i = 0; i < marks.length - 1; i++) {
    const way = marks[i + 1] - marks[i],
      need = seconds(way, m.speed, m.accel)
    if (t < need) return along(m.path, marks[i] + travelled(way, m.speed, m.accel, t))
    t -= need
    const wait = m.stops?.[i]?.seconds ?? 0
    if (t < wait) return along(m.path, marks[i + 1])
    t -= wait
  }
  return null
}
/** How many seconds a drive still stands at the stop where it is now; 0 = it moves or is away. */
export function waits(m: Extract<Move, { kind: 'drive' }>, t: number) {
  t -= m.first ?? 0
  if (t < 0) return 0
  t %= Math.max(m.every, 1)
  const marks = [0, ...(m.stops ?? []).map((s) => s.at)]
  for (let i = 0; i + 1 < marks.length; i++) {
    t -= seconds(marks[i + 1] - marks[i], m.speed, m.accel)
    if (t < 0) return 0
    const w = m.stops![i].seconds
    if (t < w) return w - t
    t -= w
  }
  return 0
}
/** Place of the thing: shift and turn about its pivot. u = 0 at rest, 1 = fully open. */
export function pose(m: Move, p: Place, u: number, t: number): { x: number; y: number; z: number; ry: number; px: number; pz: number } | null {
  const rest = { x: 0, y: 0, z: 0, ry: 0, px: p.x, pz: p.z }
  if (m.kind === 'slide') return { ...rest, x: m.by[0] * u, y: m.by[1] * u, z: m.by[2] * u }
  if (m.kind === 'swing') return { ...rest, ry: m.angle * u, px: m.hinge[0], pz: m.hinge[1] }
  if (m.kind === 'spin') return { ...rest, ry: ((m.rpm * Math.PI) / 30) * t }
  const d = drive(m, t - (m.first ?? 0))
  return d && t >= (m.first ?? 0) ? { x: d.x - p.x, y: 0, z: d.z - p.z, ry: m.keeps ? 0 : d.ry - (p.ry ?? 0), px: p.x, pz: p.z } : null
}
/** The box on the floor that the thing takes up in this pose. */
export function footprint(p: Place, q = { x: 0, y: 0, z: 0, ry: 0, px: p.x, pz: p.z }) {
  const c = Math.cos(q.ry),
    s = Math.sin(q.ry),
    dx = p.x - q.px,
    dz = p.z - q.pz,
    x = q.px + q.x + dx * c + dz * s,
    z = q.pz + q.z - dx * s + dz * c,
    a = (p.ry ?? 0) + q.ry,
    [w, , d] = p.size,
    u = (w * Math.abs(Math.cos(a)) + d * Math.abs(Math.sin(a))) / 2,
    v = (w * Math.abs(Math.sin(a)) + d * Math.abs(Math.cos(a))) / 2
  return { x0: x - u, x1: x + u, z0: z - v, z1: z + v }
}
