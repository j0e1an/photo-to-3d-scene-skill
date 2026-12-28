// The real walker in the real room: from every place it reaches it tries to go on in four directions, until there is nothing new.
import * as THREE from 'three'
import { VIEWS, VIEW_KEYS } from '../src/config'
import { LAYOUT } from '../src/layout'
import { MOVES } from '../src/moves'
import { animate, buildMoving, buildStatic } from '../src/scene'
import { loadPrintAssets } from '../src/engine/draw'
import { footprint } from '../src/engine/motion'
import { decks } from '../src/engine/levels'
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
  // from a to b in a straight line, with the real walker
  const straight = (a: At, b: [number, number]) => {
    w.view({ name: '', pos: [a[0], a[1] + 1.6, a[2]], look: [b[0], a[1] + 1.6, b[1]] } as never, true)
    const far = Math.hypot(b[0] - a[0], b[1] - a[2])
    key('keydown')
    for (let t = 0; t < far / 1.5 + 6 && Math.hypot(w.pos.x - a[0], w.pos.z - a[2]) < far - 0.05; t += 1 / 30) w.update(1 / 30)
    key('keyup')
    run(0.2)
    return Math.hypot(w.pos.x - b[0], w.pos.z - b[1]) < 0.6 ? foot() : null
  }
  // gates are there to be walked through, not round
  for (const b of boxes.filter((q) => (q.p.kit === 'gates' || /\b(ticket|fare|security|entry) ?(gates?|barriers?)\b|\bturnstiles?\b/i.test(q.n)) && !/sign|poster/i.test(q.n))) {
    const { x0, x1, z0, z1 } = b.f, long = x1 - x0 > z1 - z0, y = b.p.y ?? 0
    if (b.p.kit === 'gates' && b.p.blocks) {
      // every lane of a ready row is open from one side to the other
      const q = b.p.blocks.map((k) => (long ? [k[0], k[1]] : [k[2], k[3]])).sort((m, n) => m[0] - n[0]), c = long ? b.p.x : b.p.z, shut = q.slice(1).filter((k, i) => { const u = c + (q[i][1] + k[0]) / 2; return straight(long ? [u, y, z1 + 0.7] : [x1 + 0.7, y, u], long ? [u, z0 - 0.7] : [x0 - 0.7, u]) === null }).length
      if (shut) bad.push(`${shut} of ${q.length - 1} lanes of ${b.n} are blocked: something stands before or behind them`)
      continue
    }
    let open = 0
    for (let u = (long ? x0 : z0) + 0.3; u < (long ? x1 : z1) - 0.2; u += 0.12) if (straight(long ? [u, y, z1 + 0.6] : [x1 + 0.6, y, u], long ? [u, z0 - 0.6] : [x0 - 0.6, u]) !== null) open++
    if (!open) bad.push(`nobody gets THROUGH ${b.n}: the whole row is one solid block. In room.json: "kit": "gates". Elsewhere: one line in src/layout.ts for every pedestal, 0.7 m free between them`)
  }
  // stairs and escalators: down and up again on each
  const house = Object.values(import.meta.glob('../src/room.ts', { eager: true, import: 'PLAN' }))[0] as { levels?: { depth: number; flights: { kind: string; x: number; z0: number; z1: number; runs: string }[] } } | undefined
  for (const f of house?.levels?.flights ?? []) {
    const D = house!.levels!.depth, d = Math.sign(f.z1 - f.z0), top: At = [f.x, 0, f.z0 - d * 0.6], low: At = [f.x, -D, f.z1 + d * 0.6]
    if (f.runs !== 'up' && Math.abs((straight(top, [low[0], low[2]]) ?? 9) + D) > 0.1) bad.push(`nobody gets DOWN the ${f.kind} at x ${f.x}`)
    if (f.runs !== 'down' && Math.abs(straight(low, [top[0], top[2]]) ?? 9) > 0.1) bad.push(`nobody gets UP the ${f.kind} at x ${f.x}`)
  }
  if (house?.levels && !spots.some((s) => s[1] < -1)) bad.push('from the start nobody gets to the floor below')
  // into every train that opens its doors, and out again
  for (const m of MOVES) {
    const p = LAYOUT.find((l) => l.name === m.name && l.kit === 'train')
    if (m.kind !== 'drive' || !p) continue
    eye.set(0, 99, 0)
    for (let i = 0; i < m.every * 20 && !decks.has(m.name); i++) animate((clock += 0.1), 0.1, parts, eye, false)
    const d = decks.get(m.name), n = Math.sign(Math.sin(p.ry ?? 0)), door = p.z + p.size[0] / Number(p.opts?.doors ?? 6) * (Number(p.opts?.doors ?? 6) % 2 ? 0 : 0.5), out = p.x + n * (p.size[2] / 2 + 1.3)
    if (!d) { bad.push(`${m.name} never opens its doors`); continue }
    if (straight([out, d.y, door], [p.x, door]) === null) { bad.push(`nobody gets into ${m.name}: something stands before its door at x ${out.toFixed(1)}, z ${door.toFixed(1)}`); continue }
    eye.copy(cam.position)
    for (let i = 0; i < 600; i++) animate((clock += 0.1), 0.1, parts, eye, false)
    if (!decks.has(m.name) || straight([p.x, d.y, door], [out, door]) === null) bad.push(`${m.name} leaves with the visitor in it, or its doors close on them`)
    eye.set(0, 99, 0)
  }
  // the measured camera of the photograph may stand where nobody can walk, if visitors enter elsewhere
  for (const n of VIEW_KEYS.slice(1)) if (n !== Object.keys(VIEWS)[0] && flood(start(n), step, 6).length < 6) bad.push(`who chooses the view "${n}" is stuck there`)
  return { bad: [...new Set(bad)], m2, spots: spots.length, step }
}
