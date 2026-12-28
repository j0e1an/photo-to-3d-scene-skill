// Moving things, from the list MOVES in src/moves.ts: doors, trains, lifts, fans. Speeds follow real acceleration.
import * as THREE from 'three'
import { MOVES } from '../moves'
import { LAYOUT, type Place } from '../layout'
import { OBJECTS } from '../objects'
import { Builder, plan } from './kit'
import { hasRough, kitPiece, rough } from './rough'
import { model } from './models'
import { footprint, pose, seconds, travelled, waits } from './pose'
import type { Moving, Obstacle } from '../scene'

export { footprint }

export const moves = (name: string) => MOVES.some((m) => m.name === name)
/** Builds the things of MOVES at their places in LAYOUT. Call it in buildMoving(). */
export function movers(): Moving[] {
  return MOVES.map((m) => {
    const p = LAYOUT.find((l) => l.name === m.name)
    if (!p) throw new Error(`src/moves.ts names "${m.name}", which has no line in src/layout.ts`)
    const b = new Builder()
    if (p.ready && !p.model && !p.kit && !OBJECTS[p.name]) throw new Error(`src/layout.ts says "${p.name}" is ready, but src/objects.ts has no object of this name`)
    plan.placing = true
    b.owner = '#' + LAYOUT.indexOf(p)
    if (p.kit) b.at(p.x, p.y ?? 0, p.z, p.ry ?? 0, () => kitPiece(b, p))
    else if (p.model) b.object(p.name, p.x, p.y ?? 0, p.z, p.ry ?? 0, () => model(b, p.model!, 0, 0, 0, 0, { height: p.size[1] }))
    else if (p.ready) b.object(p.name, p.x, p.y ?? 0, p.z, p.ry ?? 0, () => OBJECTS[p.name](b))
    else b.at(p.x, p.y ?? 0, p.z, hasRough(p.shape ?? p.name) ? 0 : (p.ry ?? 0), () => rough(b, p.shape ?? p.name, p.size))
    plan.placing = false
    return { name: m.name, b, bake: m.kind !== 'drive', shadow: m.shadow }
  })
}
/** as in scripts/ways.mjs: up to this height one walks over a thing */
export const FLAT = 0.06
const boxes = new Map<string, Obstacle>(),
  at: Record<string, number> = {},
  since: Record<string, number> = {}
/** placeAll() registers what one cannot walk through; the box moves with the thing. */
export function blocks(p: Place, solid: Obstacle[]) {
  const o = { ...footprint(p), y: p.y ?? 0, h: p.size[1] }
  boxes.set(p.name, o)
  solid.push(o)
}
/** How far something is open: 0 to 1. Use it in floorAt() for a doorway. */
export const opened = (name: string) => at[name] ?? 0
/** Call it in animate(). */
export function runMoves(t: number, dt: number, parts: Record<string, THREE.Object3D>, eye: THREE.Vector3, held: boolean): null {
  for (const m of MOVES) {
    const p = LAYOUT.find((l) => l.name === m.name)!,
      o = parts[m.name],
      was = at[m.name] ?? 0
    let u = was,
      clock = t
    if (m.kind === 'slide' || m.kind === 'swing') {
      const L = m.kind === 'slide' ? Math.hypot(...m.by) : Math.abs(m.angle),
        all = seconds(L, m.speed, m.accel),
        middle = m.near ?? [p.x, p.z],
        d = Math.hypot(eye.x - middle[0], eye.z - middle[1]),
        host = m.with ? MOVES.find((q) => q.name === m.with) : undefined,
        left = host?.kind === 'drive' ? waits(host, t) : 0,
        want = host ? left > all + 0.6 : m.trigger === 'always' ? Math.floor(t / (all + (m.hold ?? 2))) % 2 === 0 : d < (m.radius ?? 2)
      // since = seconds of travel done; walking away turns it round after `hold` seconds
      let s = since[m.name] ?? 0
      if (want) s = Math.min(all + (m.trigger === 'always' || m.with ? 0 : (m.hold ?? 1)), s + dt)
      else s = Math.max(0, s - dt)
      u = travelled(L, m.speed, m.accel, Math.min(s, all)) / L
      const next = pose(m, p, u, t)!,
        f = footprint(p, next)
      // never close on a person
      if (u < was && eye.x > f.x0 - 0.3 && eye.x < f.x1 + 0.3 && eye.z > f.z0 - 0.3 && eye.z < f.z1 + 0.3) (u = was), (s += dt)
      since[m.name] = s
      if (held) u = m.photo ?? 0
    } else if (held) clock = (m.kind === 'drive' ? (m.first ?? 0) : 0) + (m.photo ?? 0)
    at[m.name] = u
    const q = pose(m, p, u, clock)
    // the doors of a train go along with it
    if (q && 'rides' in m && m.rides) {
      const host = MOVES.find((v) => v.name === m.rides)!,
        h = pose(host, LAYOUT.find((l) => l.name === m.rides)!, 0, held ? (host.kind === 'drive' ? (host.first ?? 0) : 0) + (host.photo ?? 0) : t)
      if (h) (q.x += h.x), (q.z += h.z)
      else {
        o.visible = false
        continue
      }
    }
    o.visible = !!q
    const box = boxes.get(m.name)
    if (!q) {
      if (box) Object.assign(box, { x0: 1e3, x1: 1e3, z0: 1e3, z1: 1e3 })
      continue
    }
    const c = Math.cos(q.ry),
      s = Math.sin(q.ry)
    o.rotation.y = q.ry
    o.position.set(q.px + q.x - (q.px * c + q.pz * s), q.y, q.pz + q.z - (-q.px * s + q.pz * c))
    if (box) Object.assign(box, footprint(p, q))
  }
  return null // scenes from earlier versions of this template hand the result on
}
