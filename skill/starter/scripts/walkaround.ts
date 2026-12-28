import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { GRID, VIEWS } from '../src/config'
import { buildMoving, buildStatic, floorAt } from '../src/scene'
import { loadPrintAssets } from '../src/engine/draw'
import { blocks } from '../src/engine/walker'
import type { Builder } from '../src/engine/kit'

const SIDES = ['+x (right on the plan)', '-x', '+z', '-z', 'up', 'down']

export async function walkaround() {
  await loadPrintAssets()
  const { b, solid } = buildStatic(),
    all: Builder[] = [b, ...buildMoving().map((m) => m.b)]
  const pos: number[] = []
  for (const q of all)
    for (const k of q.buckets.values()) if (k.surf.kind !== 'water' && k.surf.kind !== 'decal') for (const i of k.idx) pos.push(k.pos[i * 3], k.pos[i * 3 + 1], k.pos[i * 3 + 2]) // repeated small things never close a hole
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  const bvh = new MeshBVH(geometry),
    ray = new THREE.Ray()

  // spots: everywhere one can really walk to from the first view
  const { nx, nz, pitch, origin } = GRID,
    step = Math.min(0.8, Math.max(0.2, (Math.min(nx, nz) * pitch) / 10)), // small rooms: small steps
    seen = new Set<string>(),
    spots: THREE.Vector3[] = []
  const first = Object.values(VIEWS)[0].pos,
    queue = [[first[0], floorAt(first[0], first[2], first[1] - 1.6) ?? 0, first[2]]]
  const blocked = (x: number, y: number, z: number) =>
    solid.some((s) => blocks(s, y) && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1)
  // the first photograph may be taken from outside the floor or from above a thing: then begin at the free place nearest to it
  const stands = (x: number, z: number) => {
    const y = floorAt(x, z, first[1] - 1.6)
    return y !== null && !blocked(x, y, z) && ![[0.24, 0], [-0.24, 0], [0, 0.24], [0, -0.24]].some(([dx, dz]) => floorAt(x + dx, z + dz, y) === null)
  }
  const free: number[][] = []
  for (let x = origin.x + 0.1; x < origin.x + nx * pitch; x += step / 2) for (let z = origin.z + 0.1; z < origin.z + nz * pitch; z += step / 2) if (stands(x, z)) free.push([x, floorAt(x, z, first[1] - 1.6)!, z])
  free.sort((a, c) => Math.hypot(a[0] - first[0], a[2] - first[2]) - Math.hypot(c[0] - first[0], c[2] - first[2]))
  if (free[0]) queue.push(free[0])
  while (queue.length && seen.size < 6000) {
    const [x, y, z] = queue.pop()!,
      key = `${Math.round(x / step)},${Math.round(y / 1.5)},${Math.round(z / step)}`
    if (seen.has(key)) continue
    seen.add(key)
    if (x < origin.x || z < origin.z || x > origin.x + nx * pitch || z > origin.z + nz * pitch || blocked(x, y, z)) continue
    if (![[0.24, 0], [-0.24, 0], [0, 0.24], [0, -0.24]].some(([dx, dz]) => floorAt(x + dx, z + dz, y) === null)) spots.push(new THREE.Vector3(x, y + 1.6, z))
    for (const [dx, dz] of [
      [step, 0],
      [-step, 0],
      [0, step],
      [0, -step],
    ]) {
      let h: number | null = y
      for (let i = 1; i <= 4 && h !== null; i++) {
        // small strides, so stairs are followed; closed doors count as open
        const f: number | null = floorAt(x + (dx * i) / 4, z + (dz * i) / 4, h)
        h = f === null ? (i < 4 ? h : null) : Math.abs(f - h) < 0.6 ? f : null
      }
      if (h !== null) queue.push([x + dx, h, z + dz])
    }
  }
  const pick = spots.filter((_, i) => i % Math.max(1, Math.floor(spots.length / 90)) === 0)

  const DIRS = 220,
    found = new Map<string, { x: string; z: string; side: string; count: number; at: string[] }>()
  let missed = 0
  const up = new THREE.Vector3(0, 1, 0),
    outdoors = new Map(
      pick.map((p) => {
        ray.origin.copy(p)
        ray.direction.copy(up)
        return [p, !bvh.raycastFirst(ray, THREE.DoubleSide)]
      }),
    )
  for (const p of pick)
    for (let i = 0; i < DIRS; i++) {
      const y = 1 - (2 * (i + 0.5)) / DIRS,
        r = Math.sqrt(1 - y * y),
        a = i * 2.39996323
      if (outdoors.get(p) && y > 0.12) continue // open sky
      ray.origin.copy(p)
      ray.direction.set(Math.cos(a) * r, y, Math.sin(a) * r)
      if (bvh.raycastFirst(ray, THREE.FrontSide)) continue
      missed++
      const d = ray.direction,
        m = [Math.abs(d.x), Math.abs(d.z), Math.abs(y)],
        axis = m.indexOf(Math.max(...m))
      const side = SIDES[axis === 0 ? (d.x > 0 ? 0 : 1) : axis === 1 ? (d.z > 0 ? 2 : 3) : y > 0 ? 4 : 5],
        key = `${p.x.toFixed(0)}|${p.z.toFixed(0)}|${side}`
      const h = found.get(key) ?? {
        x: p.x.toFixed(1),
        z: p.z.toFixed(1),
        side,
        count: 0,
        at: p
          .clone()
          .addScaledVector(d, 5)
          .toArray()
          .map((v) => v.toFixed(1)),
      }
      h.count++
      found.set(key, h)
    }
  const worst = new Map<string, { x: string; z: string; side: string; count: number; at: string[] }>()
  for (const h of [...found.values()].sort((a, c) => c.count - a.count))
    if ([...worst.values()].filter((w) => w.side === h.side).length < 2) worst.set(`${h.x}${h.z}${h.side}`, h)

  // emptiness: four directions from each spot, 90 degrees each
  const parts = all.flatMap((q) => q.parts),
    rows: Record<string, number[]> = { parts: [], small: [], prints: [], colours: [] }
  for (const p of pick)
    for (let q = 0; q < 4; q++) {
      const fx = [1, 0, -1, 0][q],
        fz = [0, 1, 0, -1][q]
      const see = parts.filter((k) => {
        const x = k.c.x - p.x,
          z = k.c.z - p.z,
          f = x * fx + z * fz
        return f > 0 && Math.abs(x * fz - z * fx) <= f && f < 12 && Math.abs(k.c.y - p.y) < 4
      })
      rows.parts.push(see.length)
      rows.small.push(see.filter((k) => k.r < 0.05 && k.c.distanceTo(p) < 6).length)
      rows.prints.push(new Set(see.filter((k) => k.print).map((k) => k.print)).size)
      rows.colours.push(new Set(see.map((k) => k.color)).size)
    }
  const median = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v.sort((a, c) => a - c)[v.length >> 1] ?? 0]))
  return { spots: pick.length, share: missed / Math.max(1, pick.length * DIRS), holes: [...worst.values()].slice(0, 8), median }
}
