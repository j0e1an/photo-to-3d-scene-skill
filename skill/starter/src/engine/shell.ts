// The empty room, complete: floor, walls with real openings, ceiling with a cornice, skirting, windows, doors, lamps in the ceiling, ground and hedge outside.
// It is described in room.json; npm run room writes src/room.ts from it. Colours get their real material (wood, tiles, plaster) through npm run materials.
import * as THREE from 'three'
import { type Builder, S, type Surf } from './kit'
import * as K from '../build'
import type { Obstacle } from '../scene'
import { type Levels, type Rect, fittings, storeys, strips, tunnelTop } from './levels'

export type Side = 'back' | 'front' | 'left' | 'right'
export interface RoomOpening { kind: 'window' | 'door' | 'glass door'; wall: Side; at: number; width: number; sill: number; top: number; colour: string; frame: string }
export interface RoomPlan {
  x: number // half width
  z: number // half length
  h: number
  floor: string
  stones?: Stones
  ceiling: string
  trim: string
  walls: Record<Side, string>
  openings: RoomOpening[]
  downlights: number // strength, 0 = none
  strips?: boolean // rows of long lamps instead of round ones
  levels?: Levels | null // a second floor below
  slats?: boolean // the ceiling is made of bars with dark gaps
  below?: { slats?: boolean; floor: string; stones?: Stones; ceiling: string; walls: Record<Side, string>; pit: string }
  outside: string | null // panorama photograph seen through the windows
}
/** a floor of large stones: size of one in metres, and the colours in which they are mixed */
export interface Stones { tile: [number, number]; tones: string[]; joint?: string; shift?: number }
function stones(floor: string, o?: Stones): Surf['joint'] {
  if (!o) return undefined
  const base = new THREE.Color(floor)
  return { w: o.tile[0], h: o.tile[1], gap: 0.004, shift: o.shift ?? 0, color: hex(o.joint ?? '#6d6459'), ...(o.tones.length ? { tones: o.tones.map((t) => { const c = new THREE.Color(t); return [c.r / Math.max(0.004, base.r), c.g / Math.max(0.004, base.g), c.b / Math.max(0.004, base.b)].map((v) => +v.toFixed(3)) as [number, number, number] }) } : {}) }
}
const hex = (c: string) => parseInt(c.slice(1), 16),
  OUT = 0.2

export function shell(b: Builder, r: RoomPlan, solid: Obstacle[] = []) {
  const trim = S(hex(r.trim), 0.5),
    { x: W, z: L, h: H } = r
  const upper = S(hex(r.floor), 0.32, 0, { kind: 'paint', floor: true, joint: stones(r.floor, r.stones) })
  if (r.levels && r.below) lower(b, r, r.levels, r.below, upper, solid)
  else b.span(upper, -W, W, -0.06, 0, -L, L, 0)
  const sides: [Side, 'x' | 'z', number, number, 1 | -1][] = [['back', 'x', -L, W, -1], ['front', 'x', L, W, 1], ['left', 'z', -W, L, -1], ['right', 'z', W, L, 1]]
  for (const [side, axis, at, half, out] of sides) {
    const mine = r.openings.filter((o) => o.wall === side),
      holes = mine.map((o) => ({ from: o.at - o.width / 2, to: o.at + o.width / 2, h: o.top, sill: o.sill || undefined }))
    // two of the walls go round the corners, or light from outside gets in through the joint
    const round = axis === 'x' ? OUT : 0
    K.wall(b, axis, at, -half - round, half + round, H, out, S(hex(r.walls[side]), 0.85), holes, null, OUT)
    // put(along0, along1, y0, y1, into the room 0, into the room 1)
    const put = (s: Surf, a: number, c: number, y0: number, y1: number, i0: number, i1: number, bevel = 0.003) => {
      const p = at - out * i0, q = at - out * i1
      if (axis === 'x') b.span(s, a, c, y0, y1, Math.min(p, q), Math.max(p, q), bevel)
      else b.span(s, Math.min(p, q), Math.max(p, q), y0, y1, a, c, bevel)
    }
    // skirting between the doors, cornice all along
    let from = -half
    for (const o of [...mine.filter((m) => m.kind !== 'window')].sort((p, q) => p.at - q.at)) {
      put(trim, from, o.at - o.width / 2 - 0.07, 0, 0.09, 0, 0.014)
      from = o.at + o.width / 2 + 0.07
    }
    put(trim, from, half, 0, 0.09, 0, 0.014)
    put(trim, -half, half, H - 0.05, H + 0.03, 0, 0.03, 0.012) // it ends inside the ceiling: a joint of a millimetre glitters
    for (const o of mine) {
      opening(b, o, put, axis, at + out * 0.1)
      if (o.kind === 'door') continue
      const V = (along: number, y: number, to: number) => (axis === 'x' ? new THREE.Vector3(along, y, to) : new THREE.Vector3(to, y, along))
      b.portals.push({ c: V(o.at, (o.sill + o.top) / 2, at + out * 0.02), u: V(o.width / 2, 0, 0), v: V(0, (o.top - o.sill) / 2, 0), n: V(0, 0, -out) })
    }
  }
  b.indoors.set(new THREE.Vector3(-W, r.levels ? -r.levels.depth : 0, -L), new THREE.Vector3(W, H, L))
  // the roof reaches over the walls, or the sun shines through the joint
  b.span(S(hex(r.ceiling), 0.9), -W - OUT, W + OUT, H, H + 0.2, -L - OUT, L + OUT, 0)
  if (r.downlights > 0 && r.strips) {
    strips(b, W, L, H, r.downlights)
    fittings(b, W, L, H, [], r.slats ? r.ceiling : '')
    if (r.levels) fittings(b, W, L, -r.levels.depth + r.levels.h, r.levels.holes, r.below?.slats ? r.below.ceiling : '')
    if (r.levels) strips(b, W, L, -r.levels.depth + r.levels.h, r.downlights, r.levels.holes)
  } else if (r.downlights > 0) {
    const nx = Math.max(1, Math.round((2 * W) / 2.3)), nz = Math.max(1, Math.round((2 * L) / 2.3)) // few and strong: many weak ones wash out each other's shadows
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) K.downlight(b, -W + (2 * W * (i + 0.5)) / nx, -L + (2 * L * (j + 0.5)) / nz, H, 'alt', 0xffeedd, r.downlights)
  }
  // outside: a photograph all round; without one a lawn, and a hedge that closes the view
  if (r.outside) return void K.sky(b, r.outside, { gain: 2.2, radius: 60, y: 1.6, turn: 0 })
  const R = Math.max(W, L) + 7, lawn = S(0x7f9560, 0.95), hedge = S(0x64804a, 0.95)
  for (const [x0, x1, z0, z1] of [[-R, R, -R, -L - OUT], [-R, R, L + OUT, R], [-R, -W - OUT, -L - OUT, L + OUT], [W + OUT, R, -L - OUT, L + OUT]]) b.span(lawn, x0, x1, -0.25, -0.08, z0, z1, 0)
  for (const s of [-1, 1]) {
    b.span(hedge, -R, R, -0.2, 1.75, s * R - 0.4, s * R + 0.4, 0.15)
    b.span(hedge, s * R - 0.4, s * R + 0.4, -0.2, 1.75, -R, R, 0.15)
  }
}

/** The lower floor: its walls with the mouths of the tunnels, and all that joins the two. */
function lower(b: Builder, r: RoomPlan, v: Levels, c: NonNullable<RoomPlan['below']>, upper: Surf, solid: Obstacle[]) {
  const { x: W, z: L } = r, D = v.depth, wallOf = (s: Side) => S(hex(c.walls[s]), 0.6), top = tunnelTop(r)
  storeys(b, r, { floor: upper, low: S(hex(c.floor), 0.32, 0, { kind: 'paint', floor: true, joint: stones(c.floor, c.stones) }), ceiling: S(hex(c.ceiling), 0.9), pit: S(hex(c.pit), 0.95) }, solid)
  for (const [side, z, o] of [['back', -L, -1], ['front', L, 1]] as [Side, number, number][]) {
    const mouths: Rect[] = v.pits.filter((p) => p.tunnel > 0 && Math.abs((o < 0 ? p.z0 : p.z1) - z) < 0.05).sort((p, q) => p.x0 - q.x0), z0 = Math.min(z, z + o * OUT), z1 = Math.max(z, z + o * OUT)
    let from = -W - OUT
    for (const m of mouths) {
      b.span(wallOf(side), from, m.x0, -D, -0.06, z0, z1, 0)
      b.span(wallOf(side), m.x0, m.x1, top, -0.06, z0, z1, 0)
      from = m.x1
    }
    b.span(wallOf(side), from, W + OUT, -D, -0.06, z0, z1, 0)
  }
  b.span(wallOf('left'), -W - OUT, -W, -D, -0.06, -L, L, 0)
  b.span(wallOf('right'), W, W + OUT, -D, -0.06, -L, L, 0)
  // skirting, where no pit is
  const trim = S(0x6d7173, 0.5)
  for (const s of [-1, 1]) if (!v.pits.some((p) => (s < 0 ? p.x0 < -W + 0.05 : p.x1 > W - 0.05))) b.span(trim, s < 0 ? -W : W - 0.014, s < 0 ? -W + 0.014 : W, -D, -D + 0.12, -L, L)
}

function opening(b: Builder, o: RoomOpening, put: (s: Surf, a: number, c: number, y0: number, y1: number, i0: number, i1: number, bevel?: number) => void, axis: 'x' | 'z', mid: number) {
  const a = o.at - o.width / 2, c = o.at + o.width / 2, frame = S(hex(o.frame), 0.4), leaf = S(hex(o.colour), 0.45)
  // the casing round it
  for (const [p, q] of [[a - 0.065, a], [c, c + 0.065]]) put(frame, p, q, o.sill, o.top + 0.065, -0.004, 0.016)
  put(frame, a - 0.065, c + 0.065, o.top, o.top + 0.065, -0.004, 0.018)
  // its lining in the depth of the wall
  for (const [p, q] of [[a, a + 0.012], [c - 0.012, c]]) put(frame, p, q, o.sill, o.top, -OUT, 0, 0)
  put(frame, a, c, o.top - 0.012, o.top, -OUT, 0, 0)
  if (o.kind === 'door') {
    const w = o.width - 0.03, n = 2
    put(leaf, a + 0.014, c - 0.014, 0.006, o.top - 0.014, -0.11, -0.07)
    // two sunk panels, drawn by the frame that stands before them
    const r = 0.11
    for (const [p, q, y0, y1] of [[a + 0.015, a + 0.015 + r, 0.007, o.top - 0.015], [c - 0.015 - r, c - 0.015, 0.007, o.top - 0.015], [a + 0.015 + r, c - 0.015 - r, o.top - 0.015 - r, o.top - 0.015], [a + 0.015 + r, c - 0.015 - r, 0.007, 0.2], [a + 0.015 + r, c - 0.015 - r, 0.95, 0.95 + r]]) put(leaf, p, q, y0, y1, -0.071, -0.06, 0.004)
    void w
    void n
    put(K.C.brushed, c - 0.09, c - 0.05, 0.97, 1.13, -0.061, -0.053)
    put(K.C.brushed, c - 0.078, c - 0.062, 1.05, 1.066, -0.054, -0.01)
    put(K.C.brushed, c - 0.19, c - 0.062, 1.05, 1.068, -0.018, -0.002, 0.006)
  } else {
    K.glazing(b, axis, mid, a + 0.012, c - 0.012, o.sill + 0.02, o.top - 0.012, o.kind === 'window' ? 0.95 : 1.1, frame)
    if (o.sill) put(frame, a - 0.08, c + 0.08, o.sill - 0.012, o.sill + 0.02, -OUT + 0.02, 0.045, 0.004)
    else put(K.C.brushed, a, c, 0, 0.022, -OUT, 0)
  }
}
