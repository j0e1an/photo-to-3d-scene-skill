// The real walker in the real room: from every place it reaches it tries to go on in four directions, until there is nothing new.
import * as THREE from 'three'
import { VIEWS, VIEW_KEYS } from '../src/config'
import { LAYOUT } from '../src/layout'
import { MOVES } from '../src/moves'
import { animate, buildMoving, buildStatic } from '../src/scene'
import { loadPrintAssets } from '../src/engine/draw'
import { footprint } from '../src/engine/motion'
import { Walker } from '../src/engine/walker'
import { used } from './ways.mjs'

export async function walk(notNeeded: string[]) {
  await loadPrintAssets()
  const { solid } = buildStatic(),
    parts = Object.fromEntries(buildMoving().map((m) => [m.name, new THREE.Object3D()])),
    cam = new THREE.PerspectiveCamera(),
    w = new Walker(cam, document.createElement('canvas'), solid),
    key = (type: string) => dispatchEvent(new KeyboardEvent(type, { code: 'KeyW', key: 'w' })),
    eye = new THREE.Vector3(),
    doors = MOVES.filter((m) => m.kind === 'slide' || m.kind === 'swing')
  let clock = 0
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 30) w.update(1 / 30)
  }
  // a door that opens for a visitor gets the time to do so
  const wait = (x: number, y: number, z: number) => {
    eye.set(x, y + 1.6, z)
    const near = doors.some((m) => {
      const p = LAYOUT.find((l) => l.name === m.name)
      if (!p || !('trigger' in m)) return false
      const c = m.near ?? [p.x, p.z]
      return m.trigger === 'always' || Math.hypot(x - c[0], z - c[1]) < (m.radius ?? 2)
    })
    if (near) for (let i = 0; i < 50; i++) animate((clock += doors.some((m) => 'trigger' in m && m.trigger === 'always') ? 0.1 : 0), 0.1, parts, eye, false)
  }
  type At = [number, number, number]
  const foot = () => cam.position.y - 1.6
  const flood = (from: At, step: number, most: number) => {
    const id = (p: At) => `${Math.round(p[0] / step)},${Math.round(p[1] / 1.5)},${Math.round(p[2] / step)}`,
      seen = new Map<string, At>([[id(from), from]]),
      queue = [from]
    while (queue.length && seen.size < most) {
      const [x, y, z] = queue.pop()!
      wait(x, y, z)
      for (const [dx, dz] of [[0, -1], [-1, 0], [0, 1], [1, 0]]) {
        w.view({ name: '', pos: [x, y + 1.6, z], look: [x + dx, y + 1.6, z + dz] } as never, true)
        key('keydown')
        run(step / 1.5 + 0.12)
        key('keyup')
        run(0.3)
        const p: At = [w.pos.x, foot(), w.pos.z],
          k = id(p)
        if (!seen.has(k)) seen.set(k, p), queue.push(p)
      }
    }
    return [...seen.values()]
  }
  const start = (name: string): At => {
    w.view(name)
    const p: At = [w.pos.x, 0, w.pos.z]
    key('keydown')
    run(0.04) // the first step puts the feet on the floor
    key('keyup')
    p[1] = foot()
    run(0.3)
    return p
  }
  const xs = LAYOUT.map((p) => p.x), zs = LAYOUT.map((p) => p.z),
    area = (Math.max(...xs) - Math.min(...xs) + 2) * (Math.max(...zs) - Math.min(...zs) + 2),
    step = Math.min(0.8, Math.max(0.25, Math.sqrt(area / 2500))),
    first = VIEW_KEYS[0],
    begin = start(first),
    spots = flood(begin, step, 6000),
    bad: string[] = [],
    boxes = LAYOUT.map((p) => ({ p, f: footprint(p), n: p.name })),
    near = (b: (typeof boxes)[0]) => spots.some(([x, y, z]) => Math.abs((b.p.y ?? 0) - y) < 2 && Math.hypot(Math.max(b.f.x0 - x, 0, x - b.f.x1), Math.max(b.f.z0 - z, 0, z - b.f.z1)) < 0.6 + step / 2)
  const m2 = spots.length * step * step
  if (spots.length < 6) bad.push(`the visitor is stuck at the start (${begin.map((v) => v.toFixed(1)).join(', ')}): view "${first}"`)
  else
    for (const b of boxes) {
      if (b.p.walkTo === false || near(b)) continue
      if (b.p.walkTo) bad.push(`nobody can walk up to ${b.n} at x ${b.p.x}, z ${b.p.z}`)
      else if ((b.p.y ?? 0) <= 0.4 && used(b.n) && !notNeeded.includes(b.n.toLowerCase()) && !boxes.some((o) => o !== b && o.n === b.n && near(o))) bad.push(`nobody can walk up to ${b.n} at x ${b.p.x}, z ${b.p.z}`)
    }
  // the measured camera of the photograph may stand where nobody can walk, if visitors enter elsewhere
  for (const n of VIEW_KEYS.slice(1)) if (n !== Object.keys(VIEWS)[0] && flood(start(n), step, 6).length < 6) bad.push(`who chooses the view "${n}" is stuck there`)
  return { bad: [...new Set(bad)], m2, spots: spots.length, step }
}
