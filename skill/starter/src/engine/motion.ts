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
import { decks } from './levels'
import { doorsOf } from '../../scripts/kits.mjs'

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
  if (p.kit === 'train') return cabin(p, solid)
  const o = { ...footprint(p), y: p.y ?? 0, h: p.size[1] }
  boxes.set(p.name, o)
  solid.push(o)
}
/** A train that stands with open doors is a room: its floor, and what one cannot walk through in there. A visitor inside holds the doors, so it never leaves with them. */
const cabins = new Map<string, { list: Obstacle[]; rest: Obstacle[]; deck: { x0: number; x1: number; z0: number; z1: number; y: number } }>(),
  delay: Record<string, number> = {}
function cabin(p: Place, solid: Obstacle[]) {
  const n = Math.sign(Math.sin(p.ry ?? 0)), [len, , deep] = p.size, y = (p.y ?? 0) + 0.955, half = deep / 2, doors = doorsOf(len, Number(p.opts?.doors ?? 6)),
    rest: Obstacle[] = [],
    // a = metres from the middle towards the doors, u = along the train
    put = (a0: number, a1: number, u0: number, u1: number, h = 2) => rest.push({ x0: Math.min(p.x + n * a0, p.x + n * a1), x1: Math.max(p.x + n * a0, p.x + n * a1), z0: p.z + u0, z1: p.z + u1, y, h }),
    cuts = [-len / 2, ...doors.flatMap((d) => [d - 0.7, d + 0.7]), len / 2]
  for (let i = 0; i < cuts.length; i += 2) {
    const w = cuts[i + 1] - cuts[i], seat = w > 1 ? 0.5 : 0.06
    put(half - seat, half, cuts[i], cuts[i + 1])
    put(-half, -half + seat, cuts[i], cuts[i + 1])
  }
  put(-half, -half + 0.06, -len / 2, len / 2)
  for (const e of [-1, 1]) put(-half, half, e < 0 ? -len / 2 : len / 2 - 0.1, e < 0 ? -len / 2 + 0.1 : len / 2)
  const list = rest.map((r) => ({ ...r, x0: 1e3, x1: 1e3 }))
  solid.push(...list)
  const a = p.x - n * half, c = p.x + n * (half + 0.3)
  cabins.set(p.name, { list, rest, deck: { x0: Math.min(a, c), x1: Math.max(a, c), z0: p.z - len / 2, z1: p.z + len / 2, y } })
}
/** Is the visitor in this train, or in its door? */
const aboard = (name: string, eye: THREE.Vector3) => { const d = decks.get(name); return !!d && eye.x > d.x0 - 0.35 && eye.x < d.x1 + 0.35 && eye.z > d.z0 && eye.z < d.z1 && Math.abs(eye.y - 1.5 - d.y) < 0.9 }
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
        left = host?.kind === 'drive' ? waits(host, t - (delay[host.name] ?? 0)) : 0,
        want = host ? left > all + 0.6 || aboard(host.name, eye) : m.trigger === 'always' ? Math.floor(t / (all + (m.hold ?? 2))) % 2 === 0 : d < (m.radius ?? 2)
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
    const room = m.kind === 'drive' ? cabins.get(m.name) : undefined
    if (room && !held) {
      if (aboard(m.name, eye)) delay[m.name] = (delay[m.name] ?? 0) + dt
      clock = t - (delay[m.name] ?? 0)
      const open = m.kind === 'drive' && waits(m, clock) > 0 && opened(`${m.name} leaves a`) > 0.9
      if (open !== decks.has(m.name)) {
        if (open) decks.set(m.name, room.deck)
        else decks.delete(m.name)
        room.list.forEach((o, i) => Object.assign(o, open ? room.rest[i] : { x0: 1e3, x1: 1e3 }))
      }
    }
    at[m.name] = u
    const q = pose(m, p, u, clock)
    // the doors of a train go along with it
    if (q && 'rides' in m && m.rides) {
      const host = MOVES.find((v) => v.name === m.rides)!,
        h = pose(host, LAYOUT.find((l) => l.name === m.rides)!, 0, held ? (host.kind === 'drive' ? (host.first ?? 0) : 0) + (host.photo ?? 0) : t - (delay[host.name] ?? 0))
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
