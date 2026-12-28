// Two floors in one house (room.json: "below", "joins", "pits"): the opening in the floor, stairs, escalators whose steps move and carry the visitor,
// pits (tracks, pools) and tunnels, rows of light strips. y = 0 is the upper floor, the lower one lies at -depth.
import * as THREE from 'three'
import { Builder, S, type Surf, poly, print } from './kit'
import type { Moving, Obstacle } from '../scene'

export interface Flight { kind: 'stairs' | 'escalator'; x: number; z0: number; z1: number; w: number; runs: 'up' | 'down' | 'still' } // z0 = its upper end, z1 = its lower end
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Pit extends Rect { deep: number; tunnel: number; rails: boolean } // tunnel = metres it goes on behind the end walls
export interface Levels { depth: number; h: number; flights: Flight[]; holes: Rect[]; pits: Pit[] } // h = height of the lower room
interface House { x: number; z: number; h: number; levels?: Levels | null }

/** Floors that come and go: the inside of a train while it stands with open doors. Set by motion.ts. */
export const decks = new Map<string, Rect & { y: number }>()
const STEP = 0.4, // depth of an escalator step
  SPEED = 0.5,
  SIDE = 0.16 // width of a balustrade
const inside = (r: Rect, x: number, z: number, e = 0) => x > r.x0 - e && x < r.x1 + e && z > r.z0 - e && z < r.z1 + e
const box = (f: Flight): Rect => ({ x0: f.x - f.w / 2, x1: f.x + f.w / 2, z0: Math.min(f.z0, f.z1), z1: Math.max(f.z0, f.z1) })
/** height of a flight at z */
const slope = (f: Flight, D: number, z: number) => -D * Math.min(1, Math.max(0, (z - f.z0) / (f.z1 - f.z0)))

/** The floor at (x, z) that lies nearest to the height y; null = none. */
export function floorOf(p: House, x: number, z: number, y: number): number | null {
  if (Math.abs(x) > p.x || Math.abs(z) > p.z) return null
  for (const d of decks.values()) if (inside(d, x, z) && Math.abs(y - d.y) < 0.6) return d.y
  const L = p.levels
  if (!L) return 0
  for (const f of L.flights) if (inside(box(f), x, z)) return slope(f, L.depth, z)
  const up = L.holes.some((r) => inside(r, x, z)) ? null : 0,
    low = L.pits.some((r) => inside(r, x, z)) ? null : -L.depth
  if (up === null || low === null) return up ?? low
  return Math.abs(y - up) <= Math.abs(y - low) ? up : low
}
/** What carries the visitor along at this place, metres per second in z. */
let house: House | null = null
export function carry(x: number, z: number, y: number): number {
  const L = house?.levels
  if (!L) return 0
  for (const f of L.flights) if (f.kind === 'escalator' && inside(box(f), x, z, 0.05) && Math.abs(y - slope(f, L.depth, z)) < 0.6) return Math.sign(f.z1 - f.z0) * (f.runs === 'down' ? 1 : f.runs === 'up' ? -1 : 0) * SPEED * 0.87
  return 0
}

/** A rectangle without some others: the pieces that are left. */
export function cut(r: Rect, holes: Rect[]): Rect[] {
  const zs = [...new Set([r.z0, r.z1, ...holes.flatMap((h) => [h.z0, h.z1])])].filter((z) => z >= r.z0 && z <= r.z1).sort((a, b) => a - b),
    out: Rect[] = []
  for (let i = 0; i + 1 < zs.length; i++) {
    const mid = (zs[i] + zs[i + 1]) / 2
    let from = r.x0
    for (const h of holes.filter((q) => mid > q.z0 && mid < q.z1).sort((a, b) => a.x0 - b.x0)) {
      if (h.x0 > from + 1e-4) out.push({ x0: from, x1: Math.min(h.x0, r.x1), z0: zs[i], z1: zs[i + 1] })
      from = Math.max(from, h.x1)
    }
    if (from < r.x1 - 1e-4) out.push({ x0: from, x1: r.x1, z0: zs[i], z1: zs[i + 1] })
  }
  return out
}

/** Rows of light strips under a ceiling. y = its underside, not = places without them. */
export function strips(b: Builder, W: number, L: number, y: number, strength: number, not: Rect[] = []) {
  const nx = Math.max(1, Math.round((2 * W) / 3.2)), nz = Math.max(1, Math.round((2 * L) / 3.6)), long = Math.min(3, (2 * L) / nz - 0.5), body = S(0xd8dadb, 0.4), glow = S(0xf6f8ff, 0.5, 0, { gain: 2.6 * Math.min(1.2, strength), fixture: 'main', nee: true }), k = 4.6 * strength
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = -W + (2 * W * (i + 0.5)) / nx, z = -L + (2 * L * (j + 0.5)) / nz
    if (not.some((r) => r.x0 < x + 0.1 && r.x1 > x - 0.1 && r.z0 < z + long / 2 && r.z1 > z - long / 2)) continue
    b.box(body, x, y - 0.02, z, 0.19, 0.04, long + 0.04, 0.004)
    b.box(glow, x, y - 0.043, z, 0.14, 0.01, long, 0)
    b.light([x, y - 0.052, z], [0.07, 0, 0], [0, 0, long / 2], [0, -1, 0], [k * 0.97, k * 0.99, k], 'main')
  }
}

/** What makes a ceiling of a station or shop look built: metal panels with joints, air slots beside the lamps, loudspeakers, sprinklers, cameras. y = its underside. */
export function fittings(b: Builder, W: number, L: number, y: number, not: Rect[] = [], slats = '') {
  const nx = Math.max(1, Math.round((2 * W) / 3.2)), nz = Math.max(1, Math.round((2 * L) / 3.6)), px = (2 * W) / nx, pz = (2 * L) / nz,
    joint = S(0x4d5052, 0.9), slot = S(0x24282a, 0.7), white = S(0xeceded, 0.45), steel = S(0xb4b6b4, 0.3, 0.88), dome = S(0x15191b, 0.08),
    free = (x: number, z: number, e = 0.2) => !not.some((r) => inside(r, x, z, e))
  // joints: thin dark lines, cut where the ceiling is open
  const line = (r: Rect) => { for (const q of cut(r, not)) b.span(joint, q.x0, q.x1, y - 0.003, y + 0.001, q.z0, q.z1, 0) }
  // slats: rounded bars with dark gaps, drawn, because hundreds of real ones would make the light picture huge
  if (slats) {
    for (const r of cut({ x0: -W + 0.02, x1: W - 0.02, z0: -L + 0.02, z1: L - 0.02 }, not)) {
      const m = Math.max(1, Math.round((r.x1 - r.x0) / 2.4)), w = (r.x1 - r.x0) / m, n = Math.max(1, Math.round(w / 0.15))
      for (let i = 0; i < m; i++) for (let z = r.z0; z < r.z1 - 1e-3; z += 4) { const l = Math.min(4, r.z1 - z); b.panel(print(slatted(n, slats), 0.6), r.x0 + w * (i + 0.5), y - 0.003, z + l / 2, w, l, 0, Math.PI / 2) }
    }
  }
  if (!slats) for (let i = 0, n = nx * 4; i <= n; i++) if (i % 4 !== 2) { const x = -W + (2 * W * i) / n; line({ x0: Math.max(-W, x - 0.006), x1: Math.min(W, x + 0.006), z0: -L, z1: L }) }
  if (!slats) for (let j = 0, n = nz * 2; j <= n; j++) { const z = -L + (2 * L * j) / n; line({ x0: -W, x1: W, z0: Math.max(-L, z - 0.006), z1: Math.min(L, z + 0.006) }) }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = -W + px * (i + 0.5), z = -L + pz * (j + 0.5), k = i * 7 + j * 3
    if (free(x + px * 0.32, z, 1.3) && k % 2 === 0) for (const e of [-0.05, 0, 0.05]) b.box(slot, x + px * 0.32 + e, y - 0.004, z, 0.024, 0.008, Math.min(2.4, pz - 0.8), 0)
    if (free(x - px * 0.32, z + pz * 0.25)) {
      if (k % 3 === 0) { b.rod(white, [x - px * 0.32, y - 0.012, z + pz * 0.25], [x - px * 0.32, y, z + pz * 0.25], 0.11, 24); b.rod(slot, [x - px * 0.32, y - 0.014, z + pz * 0.25], [x - px * 0.32, y - 0.012, z + pz * 0.25], 0.085, 24) }
      else { b.rod(steel, [x - px * 0.32, y - 0.045, z + pz * 0.25], [x - px * 0.32, y, z + pz * 0.25], 0.012, 8); b.rod(steel, [x - px * 0.32, y - 0.048, z + pz * 0.25], [x - px * 0.32, y - 0.045, z + pz * 0.25], 0.028, 12) }
    }
    if (k % 8 === 1 && free(x - px * 0.32, z - pz * 0.25)) { b.rod(white, [x - px * 0.32, y - 0.05, z - pz * 0.25], [x - px * 0.32, y, z - pz * 0.25], 0.075, 24); b.rod(dome, [x - px * 0.32, y - 0.1, z - pz * 0.25], [x - px * 0.32, y - 0.05, z - pz * 0.25], 0.055, 24) }
  }
}

const drawn = new Map<string, HTMLCanvasElement>()
function slatted(n: number, colour: string) {
  const key = n + colour, old = drawn.get(key)
  if (old) return old
  const c = document.createElement('canvas')
  c.width = n * 48
  c.height = 16
  const g = c.getContext('2d')!
  g.fillStyle = '#16171a'
  g.fillRect(0, 0, c.width, 16)
  for (let i = 0; i < n; i++) {
    g.fillStyle = colour
    g.fillRect(i * 48 + 8, 0, 32, 16)
    const s = g.createLinearGradient(i * 48 + 8, 0, i * 48 + 40, 0)
    s.addColorStop(0, 'rgba(0,0,0,0.62)'); s.addColorStop(0.3, 'rgba(0,0,0,0.08)'); s.addColorStop(0.5, 'rgba(255,255,255,0.12)'); s.addColorStop(0.7, 'rgba(0,0,0,0.08)'); s.addColorStop(1, 'rgba(0,0,0,0.62)')
    g.fillStyle = s
    g.fillRect(i * 48 + 8, 0, 32, 16)
  }
  drawn.set(key, c)
  return c
}
const ribs = () => {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#5b6063'
  g.fillRect(0, 0, 256, 128)
  for (let i = 0; i < 32; i++) (g.fillStyle = '#25282a', g.fillRect(i * 8, 0, 3, 128))
  g.fillStyle = '#e0b532'
  g.fillRect(0, 0, 256, 8)
  g.fillRect(0, 0, 9, 128)
  g.fillRect(247, 0, 9, 128)
  return c
}
let ribbed: HTMLCanvasElement | null = null

/** Everything between the two floors, and the floors themselves. floors: colours of upper floor, lower floor and lower ceiling. */
export function storeys(b: Builder, p: House, s: { floor: Surf; low: Surf; ceiling: Surf; pit: Surf }, solid: Obstacle[]) {
  house = p
  const L = p.levels!,
    D = L.depth,
    slab = D - L.h,
    all: Rect = { x0: -p.x, x1: p.x, z0: -p.z, z1: p.z },
    edge = S(0xbfc1c0, 0.45),
    steel = S(0xb4b6b4, 0.3, 0.88),
    glass = S(0xcfdcda, 0.05, 0, { kind: 'glass', opacity: 0.1 }),
    rubber = S(0x1b2122, 0.6)
  for (const r of cut(all, L.holes)) {
    b.span(s.floor, r.x0, r.x1, -0.06, 0, r.z0, r.z1, 0)
    b.span(edge, r.x0, r.x1, -slab + 0.03, -0.06, r.z0, r.z1, 0)
    b.span(s.ceiling, r.x0, r.x1, -slab, -slab + 0.03, r.z0, r.z1, 0)
  }
  for (const r of cut(all, L.pits)) b.span(s.low, r.x0, r.x1, -D - 0.06, -D, r.z0, r.z1, 0)
  for (const q of L.pits) pit(b, p, q, D, s, edge)
  // glass round the opening, open where a flight begins
  const rail = (x0: number, x1: number, z0: number, z1: number) => {
    const X = x1 - x0 > z1 - z0, a = X ? [x0, z0] : [x0, z0], n = Math.max(1, Math.round((X ? x1 - x0 : z1 - z0) / 1.5)), len = X ? x1 - x0 : z1 - z0
    if (len < 0.08) return
    if (X) {
      b.span(steel, x0, x1, 0, 0.1, z0 - 0.03, z0 + 0.03)
      b.span(glass, x0, x1, 0.1, 1.05, z0 - 0.006, z0 + 0.006, 0)
      b.rod(steel, [x0, 1.08, z0], [x1, 1.08, z0], 0.025, 12)
    } else {
      b.span(steel, x0 - 0.03, x0 + 0.03, 0, 0.1, z0, z1)
      b.span(glass, x0 - 0.006, x0 + 0.006, 0.1, 1.05, z0, z1, 0)
      b.rod(steel, [x0, 1.08, z0], [x0, 1.08, z1], 0.025, 12)
    }
    for (let i = 0; i <= n; i++) b.box(steel, X ? a[0] + (len * i) / n : a[0], 0.53, X ? a[1] : a[1] + (len * i) / n, 0.035, 1.06, 0.035)
    solid.push({ x0: x0 - (X ? 0 : 0.04), x1: x1 + (X ? 0 : 0.04), z0: z0 - (X ? 0.04 : 0), z1: z1 + (X ? 0.04 : 0), y: 0, h: 1.1 })
  }
  for (const h of L.holes) {
    const e = 0.08
    rail(h.x0 - e, h.x0 - e, h.z0 - e, h.z1 + e)
    rail(h.x1 + e, h.x1 + e, h.z0 - e, h.z1 + e)
    for (const [z, out] of [[h.z0, -1], [h.z1, 1]]) {
      // which flights begin at this edge?
      const mine = L.flights.filter((f) => Math.abs(f.z0 - z) < 0.05 && f.x > h.x0 && f.x < h.x1).sort((q, r) => q.x - r.x)
      let from = h.x0 - e
      for (const f of mine) {
        rail(from, f.x - f.w / 2 - SIDE, z + out * e, z + out * e)
        from = f.x + f.w / 2 + SIDE
      }
      rail(from, h.x1 + e, z + out * e, z + out * e)
    }
  }
  for (const f of L.flights) flight(b, f, D, { steel, glass, rubber, edge }, solid)
}

function pit(b: Builder, p: House, q: Pit, D: number, s: { ceiling: Surf; pit: Surf }, edge: Surf) {
  const y0 = -D - q.deep, W = 0.15, dark = S(0x4a4b4a, 0.95), warn = S(0xe3bd3c, 0.6)
  b.span(s.pit, q.x0, q.x1, y0 - 0.08, y0, q.z0, q.z1, 0)
  const ends = [Math.abs(q.z0 + p.z) < 0.05, Math.abs(q.z1 - p.z) < 0.05]
  for (const [x, o] of [[q.x0, -1], [q.x1, 1]]) if (Math.abs(x) < p.x - 0.05) {
    b.span(s.pit, Math.min(x, x + o * W), Math.max(x, x + o * W), y0, -D - 0.06, q.z0, q.z1, 0)
    b.span(edge, Math.min(x, x + o * 0.12), Math.max(x, x + o * 0.12), -D, -D + 0.004, q.z0, q.z1, 0)
    b.span(warn, Math.min(x + o * 0.5, x + o * 0.62), Math.max(x + o * 0.5, x + o * 0.62), -D, -D + 0.004, q.z0, q.z1, 0)
  } else b.span(s.pit, Math.min(x, x + o * W), Math.max(x, x + o * W), y0, -D, q.z0, q.z1, 0)
  for (const [i, z, o] of [[0, q.z0, -1], [1, q.z1, 1]]) if (!(ends[i] && q.tunnel > 0)) b.span(s.pit, q.x0, q.x1, y0, -D - (ends[i] ? 0 : 0.06), Math.min(z, z + o * W), Math.max(z, z + o * W), 0)
  const from = q.tunnel > 0 && ends[0] ? q.z0 - q.tunnel : q.z0, to = q.tunnel > 0 && ends[1] ? q.z1 + q.tunnel : q.z1
  if (q.tunnel > 0) for (const [i, o] of [[0, -1], [1, 1]]) if (ends[i]) {
    const a = o * p.z, c = o * (p.z + q.tunnel), z0 = Math.min(a, c), z1 = Math.max(a, c), top = tunnelTop(p)
    b.span(dark, q.x0, q.x1, y0 - 0.1, y0, z0, z1, 0)
    b.span(dark, q.x0, q.x1, top, top + 0.1, z0, z1, 0)
    b.span(dark, q.x0 - W, q.x0, y0, top + 0.1, z0, z1, 0)
    b.span(dark, q.x1, q.x1 + W, y0, top + 0.1, z0, z1, 0)
    b.span(dark, q.x0, q.x1, y0, top, c - 0.05, c + 0.05, 0)
    // a few dim lamps, so that the tunnel has depth
    for (let z = p.z + 4; z < p.z + q.tunnel; z += 9) {
      const wall = q.x0 + 0.04
      b.box(S(0xffe6bb, 0.5, 0, { gain: 2, fixture: 'main', nee: true }), wall, -D + 1.6, o * z, 0.05, 0.1, 0.4, 0.004)
      b.light([wall + 0.03, -D + 1.6, o * z], [0, 0.05, 0], [0, 0, 0.2], [1, 0, 0], [9, 7.6, 5.4], 'main')
    }
  }
  if (!q.rails) return
  const x = (q.x0 + q.x1) / 2, rust = S(0x5d4a3c, 0.6, 0.4), top = S(0xb9bbbb, 0.25, 0.9), sleeper = S(0x7b7872, 0.9)
  for (const e of [-1, 1]) {
    b.span(rust, x + e * 0.72 - 0.035, x + e * 0.72 + 0.035, y0 + 0.05, y0 + 0.14, from, to, 0.004)
    b.span(top, x + e * 0.72 - 0.03, x + e * 0.72 + 0.03, y0 + 0.14, y0 + 0.15, from, to, 0)
  }
  for (let z = q.z0 + 0.3; z < q.z1; z += 0.7) b.box(sleeper, x, y0 + 0.03, z, Math.min(2.4, q.x1 - q.x0 - 0.3), 0.06, 0.24, 0.006)
}
/** upper edge of the tunnel mouth */
export const tunnelTop = (p: House) => -p.levels!.depth + Math.min(p.levels!.h - 0.25, 3.3)

function flight(b: Builder, f: Flight, D: number, m: Record<string, Surf>, solid: Obstacle[]) {
  const d = Math.sign(f.z1 - f.z0), run = Math.abs(f.z1 - f.z0), Y = (s: number) => -D * (s / run), Z = (s: number) => f.z0 + d * s, x0 = f.x - f.w / 2, x1 = f.x + f.w / 2,
    // outline along the flight: points (metres from the upper end, height above the slope line)
    band = (a: number, c: number, lo: number, hi: number) => poly([[Z(a), Y(a) + lo], [Z(c), Y(c) + lo], [Z(c), Y(c) + hi], [Z(a), Y(a) + hi]]),
    moving = f.kind === 'escalator',
    // the body below it, closed down to the floor
    under = moving ? 0.42 : 0.26, body = moving ? S(0xc6c9ca, 0.4, 0.6) : S(0xd9dad8, 0.45), far = run - (run * under) / D
  b.profileZY(body, poly([[Z(0), -D], [Z(far), -D], [Z(0), -under]]), x0 - SIDE + 0.004, x1 + SIDE - 0.004)
  if (!moving) {
    const n = Math.round(D / 0.165), rise = D / n, deep = run / n, tread = S(0xb7b2a8, 0.55), nose = S(0x34383a, 0.8)
    for (let i = 0; i < n; i++) {
      const y = -rise * (i + 1), z = Z(deep * (i + 0.5))
      if (i < n - 1) b.box(tread, f.x, y - rise * 0.75 + 0.0, z, f.w, rise * 1.5, deep + 0.012, 0.004)
      if (i < n - 1) b.box(nose, f.x, y + 0.002, Z(deep * (i + 1) - 0.03), f.w - 0.04, 0.005, 0.045, 0)
    }
    // the edge of the landing
    b.box(nose, f.x, 0.002, Z(-0.03), f.w - 0.04, 0.005, 0.045, 0)
  } else {
    for (const [s, y] of [[-0.45, 0], [run + 0.45, -D]]) {
      b.box(m.steel, f.x, y + 0.004, Z(s), f.w, 0.012, 0.9, 0.003)
      b.box(S(0x3a3d3f, 0.5, 0.5), f.x, y + 0.011, Z(s + (y ? -0.4 : 0.4)), f.w - 0.05, 0.004, 0.1, 0)
    }
  }
  for (const e of [-1, 1]) {
    const a = e < 0 ? x0 - SIDE : x1, c = a + SIDE, mid = (a + c) / 2
    // side board, glass, handrail with round ends
    b.profileZY(moving ? m.steel : body, band(0, run, -0.5, moving ? 0.14 : 0.1), a, c)
    b.profileZY(m.glass, band(0, run, 0.13, 0.92), mid - 0.006, mid + 0.006)
    const r = 0.36, H = 0.95, ends = [[-0.75, 0, -1], [run + 0.75, -D, 1]], pts: number[][] = []
    const curl = (s: number, y: number, o: number) => Array.from({ length: 9 }, (_, i) => { const t = -Math.PI / 2 + (Math.PI * i) / 8; return [mid, y + H - r + Math.sin(t) * r, Z(s + o * Math.cos(t) * r)] })
    if (moving) {
      for (const [s, y, o] of ends) {
        const near = o < 0 ? 0 : run
        b.span(m.steel, a, c, y, y + 0.14, Math.min(Z(s), Z(near)), Math.max(Z(s), Z(near)))
        b.span(m.glass, mid - 0.006, mid + 0.006, y + 0.13, y + H - 0.03, Math.min(Z(s), Z(near)), Math.max(Z(s), Z(near)), 0)
        solid.push({ x0: a, x1: c, z0: Math.min(Z(s + o * r), Z(near)), z1: Math.max(Z(s + o * r), Z(near)), y, h: 1 })
      }
      pts.push(...curl(-0.75, 0, -1), [mid, H, Z(-0.3)], [mid, H, Z(0)])
      for (let i = 1; i < 6; i++) pts.push([mid, Y((run * i) / 6) + H, Z((run * i) / 6)])
      pts.push([mid, -D + H, Z(run)], [mid, -D + H, Z(run + 0.3)], ...curl(run + 0.75, -D, 1).reverse())
      b.tube(m.rubber, pts, 0.035, 120, 10)
    } else {
      b.tube(m.steel, [[mid, H, Z(-0.3)], [mid, H, Z(0)], [mid, Y(run / 2) + H, Z(run / 2)], [mid, -D + H, Z(run)], [mid, -D + H, Z(run + 0.3)]], 0.025, 60, 12)
      for (const [s, y] of [[-0.28, 0], [run + 0.28, -D]]) b.rod(m.steel, [mid, y, Z(s)], [mid, y + H, Z(s)], 0.02, 10)
      for (let i = 1; i < 6; i++) b.rod(m.steel, [mid, Y((run * i) / 6), Z((run * i) / 6)], [mid, Y((run * i) / 6) + H, Z((run * i) / 6)], 0.014, 8)
    }
    for (let i = 0, n = Math.ceil(run / 0.5); i < n; i++) {
      const s0 = (run * i) / n, s1 = (run * (i + 1)) / n
      solid.push({ x0: a, x1: c, z0: Math.min(Z(s0), Z(s1)), z1: Math.max(Z(s0), Z(s1)), y: Y(s1), h: Y(s0) - Y(s1) + 1 })
      const h = Y(s1) - 0.45 + D
      if (h > 0.05) solid.push({ x0: x0 - SIDE, x1: x1 + SIDE, z0: Math.min(Z(s0), Z(s1)), z1: Math.max(Z(s0), Z(s1)), y: -D, h })
    }
  }
}

/** The steps of all escalators: each a chain that goes on by one step and begins again. */
export function escalators(p: House): Moving[] {
  const L = p.levels
  return (L?.flights ?? []).flatMap((f, k): Moving[] => {
    if (f.kind !== 'escalator') return []
    const b = new Builder(), run = Math.abs(f.z1 - f.z0), n = Math.round(run / STEP), deep = run / n, rise = L!.depth / n, d = Math.sign(f.z1 - f.z0), side = S(0x4b5053, 0.5, 0.5)
    ribbed ??= ribs()
    b.owner = 'escalator steps'
    for (let i = 0; i < n; i++) {
      // from the lower end up; the last one stands one step below the landing
      const y = -L!.depth + rise * i - 0.004, z = f.z1 - d * deep * (i + 0.5)
      b.box(side, f.x, y - rise * 0.6, z, f.w - 0.03, rise * 1.2, deep + 0.004, 0.003)
      b.panel(print(ribbed, 0.5), f.x, y + 0.0015, z, f.w - 0.034, deep, d > 0 ? 0 : Math.PI, -Math.PI / 2)
    }
    return [{ name: `escalator ${k}`, b, bake: true }]
  })
}
export function runEscalators(p: House, t: number, parts: Record<string, THREE.Object3D>) {
  const L = p.levels
  if (!L) return
  L.flights.forEach((f, k) => {
    const o = parts[`escalator ${k}`]
    if (!o) return
    const run = Math.abs(f.z1 - f.z0), n = Math.round(run / STEP), deep = run / n, rise = L.depth / n, d = Math.sign(f.z1 - f.z0)
    if (f.runs === 'still') return
    let s = ((t * SPEED * 0.87) / deep) % 1
    if (f.runs === 'down') s = 1 - s
    o.position.set(0, rise * s, -d * deep * s)
  })
}
