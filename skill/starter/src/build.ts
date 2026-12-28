// CONSTRUCTION HELPERS for the building itself: ceilings, lamps, walls with openings, glass, pipes, signs. Tested.
// Equipment and furniture are NOT here: you build those from your reference photographs. cabinet() at the end shows how much detail one needs.
// Objects take (b, x, z, ry, options): they are built facing +z, their back at the given point, then turned by ry
// (0 faces +z, Math.PI/2 faces +x, -Math.PI/2 faces -x, Math.PI faces -z). Pass `solid` so that visitors cannot walk through.
export { art, crowd, model, scan, sky, three } from './engine/models' // downloaded assets and painted pictures: npm run find, add, paint
export { facade, type Front } from './engine/facade' // fronts of buildings: windows with rooms, shops, signs, billboards
export { simple } from './engine/rough' // the approved simple model, to build details on
export { goods, stock } from './engine/goods' // packets, cups, bottles, trays, books: things that are sold or stored
import { terraces, bay as buildBay, type Bay, type Terrace } from '../scripts/architecture.mjs'
export { repeat } from '../scripts/architecture.mjs'
import * as THREE from 'three'
import { LIGHT, type Fixture } from './config'
import type { Obstacle } from './scene'
import { LAYOUT, type Place } from './layout'
import { OBJECTS } from './objects'
import { FLAT, blocks, footprint, moves } from './engine/motion'
import { hasRough, kitPiece, rough } from './engine/rough'
import { model } from './engine/models'
import { P } from './engine/art'
import { Builder, S, plan, print, type Surf } from './engine/kit'

const Q = Math.PI / 2
plan.titles = LAYOUT.map((p) => p.name)
for (const p of LAYOUT) plan.names.add(p.name)
/** General palette. Real photographed colours; none is pure white, black or a primary. */
export const C = {
  white: S(0xdcdcd6, 0.42),
  cream: S(0xd8d2c2, 0.5),
  grey: S(0x9b9f9e, 0.45),
  dark: S(0x2b3134, 0.5),
  rubber: S(0x1b2122, 0.72),
  steel: S(0xb4b6b4, 0.3, 0.88),
  steelDark: S(0x6c6e6d, 0.42, 0.82),
  brushed: S(0xc6c7c4, 0.34, 0.86, { kind: 'brushed' }),
  wood: S(0x8a6442, 0.48),
  woodDark: S(0x553c29, 0.45),
  plaster: S(0xdad9d2, 0.85),
  cable: S(0x24282a, 0.66),
  green: S(0x4d6a3c, 0.6),
  glass: S(0x9fb2ad, 0.05, 0, { kind: 'glass', opacity: 0.08 }),
}
const lit = (color: number, gain: number, fixture: Fixture, nee = false): Surf => S(color, 0.5, 0, { gain, fixture, nee })

/** Adds the footprint of an object (width along its front, depth behind-to-front) to the solid list. */
function block(solid: Obstacle[] | undefined, x: number, z: number, ry: number, w: number, d: number) {
  if (!solid) return
  const s = Math.round(Math.sin(ry)),
    c = Math.round(Math.cos(ry)),
    X = [s * 0, s * d, (c * w) / 2, (-c * w) / 2],
    Z = [0, c * d, (s * w) / 2, (-s * w) / 2]
  const xs = s ? [x, x + X[1]] : [x + X[2], x + X[3]],
    zs = s ? [z + Z[2], z + Z[3]] : [z, z + Z[1]]
  solid.push({ x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) })
}

export function bay(b: Builder, spec: Bay) {
  buildBay((w,h,d,color,x,y,z) => b.box(S(color), x,y+h/2,z,w,h,d),spec)
}
export function stadiumStand(b: Builder, spec: Terrace) {
  terraces((w,h,d,color,x,y,z) => b.box(S(color), x,y+h/2,z,w,h,d),spec,true,true)
}
export function stairFlight(b: Builder, spec: Terrace) {
  terraces((w,h,d,color,x,y,z) => b.box(S(color), x,y+h/2,z,w,h,d),spec,false)
}

/** A plain block that only marks where a large thing will stand, while the layout is being compared with the photograph. All must be gone at the end. */
export function grey(b: Builder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color = 0xb9b7b0) {
  b.span(S(color, 0.7), x0, x1, y0, y1, z0, z1, 0.004)
}

/** A thing called lamp, pendant or chandelier shines: light leaves its shade downwards (hanging) or up and down (standing). */
function lampLight(b: Builder, p: Place, y: number) {
  if (!/\b(lamp|pendant|chandelier|sconce|lantern)\b/i.test(p.name)) return
  const r = Math.min(0.14, Math.min(p.size[0], p.size[2]) * 0.3),
    c = [30, 22, 13.5],
    hangs = y > 1.2
  b.light([p.x, hangs ? y - 0.012 : y + p.size[1] + 0.012, p.z], [r, 0, 0], [0, 0, hangs ? r : -r], [0, hangs ? -1 : 1, 0], c.map((v) => (v * 0.0144) / (r * r)), 'main')
}

/** Puts everything from src/layout.ts into the scene: the real object when it is ready, a grey block until then. */
export function placeAll(b: Builder, solid?: Obstacle[]) {
  plan.placing = true
  for (const [i, p] of LAYOUT.entries()) {
    b.owner = ''
    if (moves(p.name)) {
      if (solid && !p.through) blocks(p, solid)
      continue // built by movers()
    }
    const y = p.y ?? 0,
      ry = p.ry ?? 0,
      make = OBJECTS[p.name]
    if (p.ready && !make && !p.model) throw new Error(`src/layout.ts says "${p.name}" is ready, but src/objects.ts has no object of this name`)
    b.owner = '#' + i
    if (p.model) {
      b.object(p.name, p.x, y, p.z, ry, () => model(b, p.model!, 0, 0, 0, 0, { height: p.size[1] }))
      lampLight(b, p, y)
    } else if (p.kit) b.at(p.x, y, p.z, ry, () => kitPiece(b, p))
    else if (p.ready) b.object(p.name, p.x, y, p.z, ry, () => make(b))
    else {
      b.at(p.x, y, p.z, hasRough(p.shape ?? p.name) ? 0 : ry, () => rough(b, p.shape ?? p.name, p.size))
      lampLight(b, p, y)
    }
    if (!solid || p.through || p.size[1] <= FLAT) continue // rugs, mats and lines are walked over
    // each part has its own height: a sign over the way, a thing on the floor below
    for (const q of p.blocks ?? [null]) solid.push({ ...(q ? { x0: p.x + q[0], x1: p.x + q[1], z0: p.z + q[2], z1: p.z + q[3] } : footprint(p)), y, h: p.size[1] })
  }
  b.owner = ''
  plan.placing = false
}

// ================================================================ CEILINGS AND LAMPS
/** Suspended ceiling of flat panels with fine joints (shops, offices, lobbies). y = its underside. Nothing above it is visible, so leave out beams. */
export function panelCeiling(
  b: Builder,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y: number,
  tile = 0.6,
  surf: Surf = S(0xdfded8, 0.88),
) {
  const above = S(0x6f6f6a, 0.9)
  b.span(above, x0, x1, y + 0.022, y + 0.2, z0, z1, 0)
  // a rim hidden inside the walls: without it a low sun shines through the gap above them
  for (const x of [x0 - 0.05, x1 + 0.05]) b.span(above, x - 0.04, x + 0.04, y - 0.03, y + 0.2, z0 - 0.09, z1 + 0.09, 0)
  for (const z of [z0 - 0.05, z1 + 0.05]) b.span(above, x0 - 0.09, x1 + 0.09, y - 0.03, y + 0.2, z - 0.04, z + 0.04, 0)
  const nx = Math.max(1, Math.round((x1 - x0) / tile)),
    nz = Math.max(1, Math.round((z1 - z0) / tile)),
    dx = (x1 - x0) / nx,
    dz = (z1 - z0) / nz
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++)
      b.box(surf, x0 + (i + 0.5) * dx, y + 0.011, z0 + (j + 0.5) * dz, dx - 0.005, 0.022, dz - 0.005, 0.002)
}
/** Unbroken line of LED bars along z under a ceiling at height y: the usual light of a modern shop. Use one line about every 1.8 m. */
export function lightLine(b: Builder, x: number, z0: number, z1: number, y: number, fixture: Fixture, strength = 1) {
  const n = Math.max(1, Math.round((z1 - z0) / 1.2)),
    len = (z1 - z0) / n
  b.span(C.white, x - 0.045, x + 0.045, y - 0.03, y, z0, z1, 0.003)
  for (let i = 0; i < n; i++) {
    const z = z0 + (i + 0.5) * len
    b.span(
      lit(0xfffaf2, 11 * strength, fixture, true),
      x - 0.032,
      x + 0.032,
      y - 0.052,
      y - 0.03,
      z - len / 2 + 0.012,
      z + len / 2 - 0.012,
      0.006,
    )
    b.light(
      [x, y - 0.072, z],
      [0.034, 0, 0],
      [0, 0, len / 2 - 0.012],
      [0, -1, 0],
      [34 * strength, 33.4 * strength, 31.6 * strength],
      fixture,
    )
  }
}
/** Flat square light set in the ceiling. */
export function lightPanel(
  b: Builder,
  x: number,
  z: number,
  y: number,
  w: number,
  d: number,
  fixture: Fixture,
  color = 0xfff4e4,
  strength = 1,
) {
  const c = new THREE.Color(color),
    k = 9 * strength
  b.box(C.white, x, y - 0.004, z, w + 0.05, 0.012, d + 0.05, 0.003)
  b.panel(lit(color, 7.5 * strength, fixture, true), x, y - 0.0115, z, w, d, 0, Q)
  b.light([x, y - 0.03, z], [w / 2, 0, 0], [0, 0, d / 2], [0, -1, 0], [k * c.r, k * c.g, k * c.b], fixture)
}
/** Small round warm lamp set in the ceiling. */
export function downlight(b: Builder, x: number, z: number, y: number, fixture: Fixture, color = 0xffd9a8, strength = 1) {
  const c = new THREE.Color(color),
    k = 58 * strength
  b.geo(C.white, new THREE.TorusGeometry(0.066, 0.008, 8, 28), new THREE.Matrix4().makeRotationX(Q).setPosition(x, y - 0.002, z))
  b.disc(lit(color, 13, fixture, true), x, y - 0.0035, z, 0.06, 0, Q)
  b.light([x, y - 0.022, z], [0.052, 0, 0], [0, 0, 0.052], [0, -1, 0], [k * c.r, k * c.g, k * c.b], fixture, { beam: 3 })
}
/** Hanging lamp with a metal shade. y = height of the shade's lower edge. */
export function pendant(
  b: Builder,
  x: number,
  z: number,
  y: number,
  ceiling: number,
  fixture: Fixture,
  shade: Surf = C.dark,
  strength = 1,
) {
  const p = [
    [0.03, 0.24],
    [0.05, 0.2],
    [0.09, 0.16],
    [0.19, 0.02],
    [0.2, 0],
    [0.19, 0.004],
    [0.085, 0.145],
    [0.03, 0.19],
  ].map((v) => new THREE.Vector2(v[0], v[1]))
  b.geo(shade, new THREE.LatheGeometry(p, 40), new THREE.Matrix4().setPosition(x, y, z))
  b.rod(C.cable, [x, y + 0.23, z], [x, ceiling, z], 0.004, 6)
  b.rod(shade, [x, ceiling - 0.03, z], [x, ceiling, z], 0.05, 24)
  b.geo(lit(0xffd9a8, 9, fixture, true), new THREE.SphereGeometry(0.045, 18, 12), new THREE.Matrix4().setPosition(x, y + 0.06, z))
  b.light([x, y + 0.004, z], [0.09, 0, 0], [0, 0, 0.09], [0, -1, 0], [22 * strength, 14.6 * strength, 7.6 * strength], fixture)
}

// ================================================================ WALLS
export interface Opening {
  from: number
  to: number
  h: number
  sill?: number
}
/**
 * Wall with real openings. axis 'x': runs along x at z = at. axis 'z': runs along z at x = at. `out` = 1 or -1: side on which its thickness lies
 * (away from the room). Openings are given by their positions along the wall, e.g. [{ from: -1, to: 1, h: 2.15 }] for a door, with sill for a window.
 */
export function wall(
  b: Builder,
  axis: 'x' | 'z',
  at: number,
  from: number,
  to: number,
  h: number,
  out: 1 | -1,
  surf: Surf = C.plaster,
  openings: Opening[] = [],
  skirting: Surf | null = C.rubber,
  thick = 0.2,
) {
  const t0 = Math.min(at, at + out * thick),
    t1 = Math.max(at, at + out * thick)
  const piece = (s: Surf, a: number, c: number, y0: number, y1: number, lift = 0) => {
    if (c - a < 0.001 || y1 - y0 < 0.001) return
    if (lift) {
      // the skirting goes 2 mm past the end of the wall: two ends in one plane shimmer
      a -= 0.002
      c += 0.002
    }
    if (axis === 'x') b.span(s, a, c, y0, y1, t0 - lift, t1 + lift, lift ? 0.004 : 0)
    else b.span(s, t0 - lift, t1 + lift, y0, y1, a, c, lift ? 0.004 : 0)
  }
  let p = from
  for (const o of [...openings].sort((a, c) => a.from - c.from)) {
    piece(surf, p, o.from, 0, h)
    if (skirting) piece(skirting, p, o.from, 0, 0.1, 0.012)
    piece(surf, o.from, o.to, o.h, h)
    if (o.sill) {
      piece(surf, o.from, o.to, 0, o.sill)
      if (skirting) piece(skirting, o.from, o.to, 0, 0.1, 0.012)
    }
    p = o.to
  }
  piece(surf, p, to, 0, h)
  if (skirting) piece(skirting, p, to, 0, 0.1, 0.012)
  if (LIGHT.sun) {
    // two walls that only touch at a corner let a line of sky through: a strip in the outer half closes it
    const mid = at + (out * thick) / 2,
      end = at + out * thick
    for (const e of [from, to]) {
      const a = e - 0.06,
        c = e + 0.06,
        [q0, q1] = [Math.min(mid, end), Math.max(mid, end)]
      if (axis === 'x') b.span(surf, a, c, 0, h, q0, q1, 0)
      else b.span(surf, q0, q1, 0, h, a, c, 0)
    }
  }
}
/** Glass front in a metal frame, same placing rules as wall(). Put it in an opening, or let it be the whole wall. */
export function glazing(
  b: Builder,
  axis: 'x' | 'z',
  at: number,
  from: number,
  to: number,
  y0: number,
  y1: number,
  bay = 1.2,
  frame: Surf = C.steelDark,
) {
  const n = Math.max(1, Math.round((to - from) / bay)),
    d = 0.035
  const put = (s: Surf, a: number, c: number, p: number, q: number, t: number, bevel = 0.003) => {
    if (axis === 'x') b.span(s, a, c, p, q, at - t, at + t, bevel)
    else b.span(s, at - t, at + t, p, q, a, c, bevel)
  }
  for (let i = 0; i <= n; i++) {
    const p = from + ((to - from) * i) / n
    put(frame, Math.max(from, p - 0.025), Math.min(to, p + 0.025), y0, y1, d)
  }
  put(frame, from, to, y0, y0 + 0.07, d + 0.002)
  put(frame, from, to, y1 - 0.06, y1, d + 0.002)
  for (let i = 0; i < n; i++) {
    const p = from + ((to - from) * i) / n
    put(C.glass, p + 0.025, p + (to - from) / n - 0.025, y0 + 0.07, y1 - 0.06, 0.004, 0)
  }
}

// ================================================================ SERVICES AND SIGNS
/** Pipe or conduit through points, with clamps every 0.95 m on straight pieces. */
export function pipe(b: Builder, pts: number[][], r = 0.02, surf: Surf = S(0xa9aca8, 0.42, 0.75)) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i],
      c = pts[i + 1],
      len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    b.rod(surf, a, c, r, 14)
    if (i) b.geo(surf, new THREE.SphereGeometry(r * 1.02, 14, 10), new THREE.Matrix4().setPosition(a[0], a[1], a[2]))
    const at = (t: number) => a.map((v, k) => v + (c[k] - v) * t)
    for (let d = 0.3; d < len - 0.1; d += 0.95) b.rod(C.steelDark, at((d - 0.012) / len), at((d + 0.012) / len), r + 0.005, 14)
  }
}
/** Sign in a case, hung by two rods from height `ceiling`. y = its centre. Faces are canvases, e.g. P.aisle('...'). Back face optional. */
export function hangSign(
  b: Builder,
  x: number,
  y: number,
  z: number,
  ry: number,
  w: number,
  ceiling: number,
  front: HTMLCanvasElement,
  back?: HTMLCanvasElement,
  gain = 0.9,
) {
  const h = (w * front.height) / front.width,
    d = 0.06
  b.at(x, 0, z, ry, () => {
    b.box(C.steelDark, 0, y, 0, w + 0.024, h + 0.024, d, 0.006)
    b.panel(print(front, 0.3, gain, 'sign'), 0, y, d / 2 + 0.0015, w, h)
    if (back) b.panel(print(back, 0.3, gain, 'sign'), 0, y, -d / 2 - 0.0015, w, h, Math.PI)
    for (const s of [-1, 1]) {
      b.rod(C.steel, [s * w * 0.38, y + h / 2, 0], [s * w * 0.38, ceiling, 0], 0.005, 8)
      b.rod(C.steel, [s * w * 0.38, ceiling - 0.012, 0], [s * w * 0.38, ceiling, 0], 0.022, 16)
    }
  })
}
/** Framed print flat on a wall. y = centre. gain > 0 makes it a light box. */
export function framed(
  b: Builder,
  x: number,
  y: number,
  z: number,
  ry: number,
  w: number,
  art: HTMLCanvasElement,
  o: { frame?: Surf; gain?: number } = {},
) {
  const h = (w * art.height) / art.width,
    { frame = C.steelDark, gain = 0 } = o
  b.at(x, y, z, ry, () => {
    for (const s of [-1, 1]) {
      b.box(frame, s * (w / 2 + 0.012), 0, 0.014, 0.024, h + 0.048, 0.028, 0.003)
      b.box(frame, 0, s * (h / 2 + 0.012), 0.014, w, 0.024, 0.0276, 0.003)
    }
    b.box(C.dark, 0, 0, 0.005, w, h, 0.01, 0)
    b.panel(print(art, 0.35, gain, gain ? 'ad' : undefined), 0, 0, 0.0115, w, h)
  })
}
// ================================================================ EXAMPLE OBJECT
/** Two-door steel cabinet with hinges, vents, lock and a conduit to the ceiling. v = 0..2 gives a different wear. */
export function cabinet(
  b: Builder,
  x: number,
  z: number,
  ry: number,
  o: { v?: number; ceiling?: number; solid?: Obstacle[] } = {},
) {
  const { v = 0, ceiling = 2.7 } = o
  b.object('steel cabinet', x, 0, z, ry, () => {
    b.box(C.rubber, 0, 0.05, 0.17, 0.76, 0.1, 0.3, 0.004)
    b.box(C.white, 0, 0.85, 0.17, 0.8, 1.5, 0.34, 0.01)
    for (const s of [-1, 1]) {
      b.panel(print(P.cabinet('#c9cac4', (v + (s > 0 ? 1 : 0)) % 3), 0.4), s * 0.1985, 0.85, 0.3415, 0.385, 1.44)
      for (const y of [0.3, 0.85, 1.4]) b.rod(C.steel, [s * 0.397, y - 0.04, 0.346], [s * 0.397, y + 0.04, 0.346], 0.007, 8)
    }
    b.box(C.steel, 0.04, 0.9, 0.348, 0.024, 0.13, 0.014, 0.004)
    b.rod(C.steelDark, [0.04, 0.8, 0.342], [0.04, 0.8, 0.352], 0.009, 12)
    for (let i = 0; i < 6; i++) b.box(C.dark, -0.2, 1.36 + i * 0.022, 0.343, 0.22, 0.007, 0.004, 0)
    pipe(
      b,
      [
        [0.25, 1.6, 0.06],
        [0.25, ceiling, 0.06],
      ],
      0.018,
    )
  })
  block(o.solid, x, z, ry, 0.8, 0.35)
}

// ================================================================ WATER, WEAR, COLOURED GLASS, CLUTTER (references/light-and-water.md)
/** Open water: a pool, a canal, a fountain basin. Build the basin (floor and walls) yourself; level = height of the water. One more drawing of the room per height. */
export function water(
  b: Builder,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  level: number,
  o: { depth?: number; color?: number; ripple?: number; murk?: number } = {},
) {
  const s = S(o.color ?? 0x3f6f6a, 0.02, 0, { kind: 'water', water: { level, depth: o.depth ?? 1, ripple: o.ripple ?? 0.5, murk: o.murk } })
  b.panel(s, (x0 + x1) / 2, level, (z0 + z1) / 2, x1 - x0, z1 - z0, 0, -Math.PI / 2)
}
/** A puddle or a wet patch on a floor at height y. */
export function puddle(b: Builder, x: number, z: number, w: number, l: number, y = 0) {
  const s = S(0x1b1a17, 0.02, 0, { kind: 'water', water: { level: y + 0.003, depth: 0.004, ripple: 0.05, puddle: true } })
  b.panel(s, x, y + 0.003, z, w, l, 0, -Math.PI / 2)
}
/**
 * Dirt where it comes from. scuff: floor in front of doors, counters, the foot of walls. streak: below windows, pipes, vents. rust: below screws and iron.
 * stain: corners, round drains. x, y, z = centre of the patch; ry turns it like a poster; on a floor use floor: true (w along x, h along z).
 */
export function wear(
  b: Builder,
  kind: 'scuff' | 'streak' | 'rust' | 'stain',
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  o: { ry?: number; floor?: boolean; strength?: number; color?: number } = {},
) {
  const color = o.color ?? { scuff: 0x2e2a26, streak: 0x3a342b, rust: 0x7a3d17, stain: 0x3b3429 }[kind],
    s = S(color, 0.85, 0, { kind: 'decal', wear: kind, strength: o.strength ?? 0.45 }),
    ry = o.ry ?? 0,
    off = 0.0015
  if (o.floor) b.panel(s, x, y + off, z, w, h, 0, -Math.PI / 2)
  else b.panel(s, x + Math.sin(ry) * off, y, z + Math.cos(ry) * off, w, h, ry)
}
/** Coloured glass (church window, lampshade, bottle wall). Light that passes takes the colour. Saturated colours: 0xb01818, 0x1a3fae, 0xd9a010. */
export const stained = (color: number): Surf => S(color, 0.12, 0, { kind: 'glass', opacity: 0.55, stain: true })

/**
 * Spreads n places over a rectangle without overlaps, denser towards the edges and corners named in `near` (dirt and leaves collect there).
 * Give the result to b.many(). free: distance between two things.
 */
export function scatter(
  b: Builder,
  n: number,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  o: { y?: number; free?: number; near?: [number, number][]; reach?: number; tilt?: number; size?: [number, number]; keep?: (x: number, z: number) => boolean } = {},
) {
  const out: { x: number; y: number; z: number; ry: number; rx: number; rz: number; size: number }[] = [],
    r = b.rand,
    free = o.free ?? 0.05,
    grid = new Map<string, [number, number][]>()
  for (let tries = 0; out.length < n && tries < n * 30; tries++) {
    const x = x0 + r() * (x1 - x0),
      z = z0 + r() * (z1 - z0)
    if (o.near && r() > Math.exp(-Math.min(...o.near.map((p) => Math.hypot(p[0] - x, p[1] - z))) / (o.reach ?? 0.6))) continue
    if (o.keep && !o.keep(x, z)) continue
    const i = Math.floor(x / free),
      j = Math.floor(z / free)
    let hit = false
    for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) hit ||= (grid.get(`${i + a},${j + c}`) ?? []).some((p) => Math.hypot(p[0] - x, p[1] - z) < free)
    if (hit) continue
    grid.set(`${i},${j}`, [...(grid.get(`${i},${j}`) ?? []), [x, z]])
    const [s0, s1] = o.size ?? [0.85, 1.15],
      t = o.tilt ?? 0
    out.push({ x, y: o.y ?? 0, z, ry: r() * 6.283, rx: (r() - 0.5) * t, rz: (r() - 0.5) * t, size: s0 + r() * (s1 - s0) })
  }
  return out
}
