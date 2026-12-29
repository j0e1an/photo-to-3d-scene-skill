// The measuring part of npm run stands. The whole scene is filled into small cells; cells that touch belong together. What does not belong to the ground floats.
import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { VIEWS } from '../src/config'
import { loadPrintAssets } from '../src/engine/draw'
import { arts, type Builder } from '../src/engine/kit'
import { PEOPLE } from '../src/engine/models'
import { LAYOUT } from '../src/layout'
import { buildMoving, buildStatic, floorAt } from '../src/scene'

export async function stands() {
  await loadPrintAssets()
  const { b } = buildStatic(),
    box = new THREE.Box3(),
    v = new THREE.Vector3(),
    tri: number[] = [],
    triOwn: number[] = [], // whose triangle
    who: string[] = [],
    names: string[] = []
  const all: Builder[] = [b, ...buildMoving().map((m) => m.b)]
  const real = (k: { surf: { kind?: string; sky?: boolean } }) => k.surf.kind !== 'decal' && k.surf.kind !== 'water' && !k.surf.sky
  for (const q of all) for (const k of q.buckets.values()) if (real(k)) for (let i = 0; i < k.pos.length; i += 3) box.expandByPoint(v.fromArray(k.pos, i))
  const size = box.getSize(new THREE.Vector3()),
    cell = Math.min(0.2, Math.max(0.03, Math.max(size.x, size.z) / 450)),
    nx = Math.ceil(size.x / cell) + 3,
    ny = Math.ceil(size.y / cell) + 3,
    grid = new Map<number, number>(), // cell -> number of the piece
    parent: number[] = [],
    root = (i: number): number => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]]
      return i
    },
    key = (x: number, y: number, z: number) => (Math.floor((x - box.min.x) / cell) + 1) + nx * (Math.floor((y - box.min.y) / cell) + 1 + ny * (Math.floor((z - box.min.z) / cell) + 1))
  const owner = new Map<string, number>()
  const id = (n: string) => owner.get(n) ?? (owner.set(n, names.push(n) - 1), names.length - 1)
  const own: number[] = []
  const put = (x: number, y: number, z: number, o: number) => {
    const k = key(x, y, z)
    if (grid.has(k)) return
    grid.set(k, parent.push(parent.length) - 1)
    own.push(o)
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3()
  /** points on a triangle, closer together than the cells */
  const fill = (use: (x: number, y: number, z: number) => void, step = cell) => {
    const n = Math.max(1, Math.ceil(Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)) / (step * 0.9)))
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const p = i / n, q = j / n, r = 1 - p - q
      use(A.x * p + B.x * q + C.x * r, A.y * p + B.y * q + C.y * r, A.z * p + B.z * q + C.z * r)
    }
  }
  const M = new THREE.Matrix4()
  const add = (q: Builder, name?: string) => {
    for (const k of q.buckets.values()) {
      if (!real(k)) continue
      let o = 0
      for (let i = 0; i < k.idx.length; i += 3) {
        while (o + 1 < k.own.length && k.own[o + 1][0] <= i) o++
        const n = id(name ?? k.own[o]?.[1] ?? '')
        A.fromArray(k.pos, k.idx[i] * 3); B.fromArray(k.pos, k.idx[i + 1] * 3); C.fromArray(k.pos, k.idx[i + 2] * 3)
        tri.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z)
        triOwn.push(n)
        fill((x, y, z) => put(x, y, z, n))
      }
    }
    // the same thing at many places: its points once, then at every place
    for (const s of q.swarms) {
      // a place may enlarge the thing: its points must be as close there as everywhere
      const pts = new Map<string, number[]>(),
        step = cell / Math.max(1, ...s.at.map((m) => m.getMaxScaleOnAxis()))
      for (const k of s.b.buckets.values()) {
        if (!real(k)) continue
        for (let i = 0; i < k.idx.length; i += 3) {
          A.fromArray(k.pos, k.idx[i] * 3); B.fromArray(k.pos, k.idx[i + 1] * 3); C.fromArray(k.pos, k.idx[i + 2] * 3)
          fill((x, y, z) => pts.set([x, y, z].map((c) => Math.round((c / step) * 1.5)).join(), [x, y, z]), step)
        }
      }
      const n = id(name ?? (s.own || s.name)),
        list = [...pts.values()],
        bb = new THREE.Box3().setFromPoints(list.map((p) => new THREE.Vector3().fromArray(p)))
      for (const m of s.at) {
        for (const p of list) (v.fromArray(p).applyMatrix4(m), put(v.x, v.y, v.z, n))
        // for the cameras a block is enough
        const g = new THREE.BoxGeometry(...bb.getSize(new THREE.Vector3()).toArray()).translate(...bb.getCenter(new THREE.Vector3()).toArray()).applyMatrix4(M.copy(m)).toNonIndexed().attributes.position.array
        for (const c of g) tri.push(c)
        for (let i = 0; i < g.length; i += 9) triOwn.push(n)
      }
    }
  }
  for (const q of all) add(q)
  const near: number[] = []
  for (let z = 0; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (z * nx * ny + y * nx + x > 0) near.push(x + nx * (y + ny * z))
  for (const [k, i] of grid) for (const d of near) {
    const j = grid.get(k + d)
    if (j !== undefined) parent[root(i)] = root(j)
  }
  // the ground is the piece with most cells; whatever stands at the height of a floor is carried too
  const pieces = new Map<number, { n: number; box: THREE.Box3; own: Map<number, number> }>()
  for (const [k, i] of grid) {
    const r = root(i), x = (k % nx) - 1, y = (Math.floor(k / nx) % ny) - 1, z = Math.floor(k / nx / ny) - 1
    let p = pieces.get(r)
    if (!p) pieces.set(r, (p = { n: 0, box: new THREE.Box3(), own: new Map() }))
    p.n++
    p.box.expandByPoint(v.set(box.min.x + (x + 0.5) * cell, box.min.y + (y + 0.5) * cell, box.min.z + (z + 0.5) * cell))
    p.own.set(own[i], (p.own.get(own[i]) ?? 0) + 1)
  }
  const list = [...pieces.values()].sort((a, c) => c.n - a.n),
    floats = new Map<string, { name: string; count: number; at: number[]; size: number[]; gap: number; free: boolean }>(),
    geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(tri), 3)),
    bvh = new MeshBVH(geo, { indirect: true }),
    ray = new THREE.Ray(),
    title = (o: string) => (o.startsWith('#') ? LAYOUT[+o.slice(1)]?.name ?? o : o)
  for (const p of list.slice(1)) {
    const s = p.box.getSize(new THREE.Vector3()).addScalar(cell),
      at = p.box.getCenter(new THREE.Vector3())
    if (Math.max(s.x, s.y, s.z) < Math.max(0.08, cell * 1.5)) continue // crumbs
    const f = floorAt(at.x, at.z, p.box.min.y)
    if (f !== null && Math.abs(p.box.min.y - f) < cell * 2) continue
    if (p.box.min.y < box.min.y + cell * 2) continue
    const o = names[[...p.own].sort((a, c) => c[1] - a[1])[0][0]],
      name = title(o)
    // distance to what is not part of it
    let gap = 0
    const wide = p.box.clone().expandByScalar(cell)
    for (let i = 0; i < 90; i++) {
      const y = 1 - (2 * (i + 0.5)) / 90, r = Math.sqrt(1 - y * y), a = i * 2.39996323
      ray.origin.copy(at); ray.direction.set(Math.cos(a) * r, y, Math.sin(a) * r)
      for (const h of bvh.raycast(ray, THREE.DoubleSide)) {
        if (wide.containsPoint(h.point)) continue
        const d = wide.distanceToPoint(h.point)
        if (!gap || d < gap) gap = d
      }
    }
    if (gap && gap < cell) continue // nearly touching: not visible
    const q = floats.get(name)
    if (q) q.count++
    else floats.set(name, { name, count: 1, at: at.toArray(), size: s.toArray(), gap, free: o.startsWith('#') && !!(LAYOUT[+o.slice(1)] as { floats?: string })?.floats })
  }
  // flat things (lines on a floor, signs, mats) must lie IN FRONT of what they lie on: at the same depth they flicker or are gone
  const flat = new Map<number, { box: THREE.Box3; t: number[] }>()
  triOwn.forEach((o, i) => {
    if (!title(names[o])) return
    let f = flat.get(o)
    if (!f) flat.set(o, (f = { box: new THREE.Box3(), t: [] }))
    for (let k = 0; k < 9; k += 3) f.box.expandByPoint(v.fromArray(tri, i * 9 + k))
    f.t.push(i)
  })
  const buried: { name: string; part: number; at: number[] }[] = [], N = new THREE.Vector3()
  for (const [o, f] of flat) {
    const s = f.box.getSize(new THREE.Vector3()).toArray(), thin = s.indexOf(Math.min(...s))
    if (s[thin] > 0.04 || Math.max(...s) < 0.15) continue
    let hid = 0, all = 0, at: number[] = []
    // the side one looks at: up for things on the floor, both sides for upright ones, the better one counts
    const sides = thin === 1 ? [1] : [1, -1], got = sides.map(() => [0, 0])
    sides.forEach((side, w) => {
      for (let q = 0; q < f.t.length; q += Math.max(1, Math.floor(f.t.length / 400))) {
        A.fromArray(tri, f.t[q] * 9); B.fromArray(tri, f.t[q] * 9 + 3); C.fromArray(tri, f.t[q] * 9 + 6)
        N.crossVectors(B.clone().sub(A), C.clone().sub(A))
        if (N.length() < 1e-5) continue
        if (N.normalize().getComponent(thin) * side < 0.9) continue
        for (const [p, r] of [[0.33, 0.33], [0.7, 0.15], [0.15, 0.7]]) {
          ray.origin.copy(A).multiplyScalar(1 - p - r).addScaledVector(B, p).addScaledVector(C, r)
          const here = ray.origin.clone()
          ray.origin.addScaledVector(N, 0.03); ray.direction.copy(N).negate()
          let mine = 9, other = 9
          for (const h of bvh.raycast(ray, THREE.DoubleSide)) { if (triOwn[h.faceIndex!] === o) mine = Math.min(mine, h.distance); else if (h.distance > 0.001) other = Math.min(other, h.distance) }
          got[w][1]++
          if (other < mine + 0.002) { got[w][0]++; at = here.toArray() }
        }
      }
    })
    const w = got.map((g) => (g[1] ? g[0] / g[1] : 1)), k = w.indexOf(Math.min(...w))
    ;[hid, all] = got[k]
    if (all && hid / all > 0.3) buried.push({ name: title(names[o]), part: hid / all, at })
  }
  // signs and screens that glow and show nothing; pictures that were made and hang nowhere
  const blank = new Map<string, number>(), hung = new Set<unknown>()
  for (const q of all.flatMap((a) => [a, ...a.swarms.map((s) => s.b)])) for (const k of q.buckets.values()) {
    if (k.surf.canvas) hung.add(k.surf.canvas)
    if (!(k.surf.gain > 0) || k.surf.canvas || k.surf.nee || k.surf.sky) continue
    let o = 0
    for (let i = 0; i < k.idx.length; i += 3) {
      while (o + 1 < k.own.length && k.own[o + 1][0] <= i) o++
      A.fromArray(k.pos, k.idx[i] * 3); B.fromArray(k.pos, k.idx[i + 1] * 3); C.fromArray(k.pos, k.idx[i + 2] * 3)
      N.crossVectors(B.clone().sub(A), C.clone().sub(A))
      const s = N.length() / 2, n = title(k.own[o]?.[1] ?? '')
      // the edge of a thin lamp is no screen: a panel is higher than 8 cm
      if (n && s > 0.02 && Math.abs(N.y) < s * 0.6 && Math.max(A.y, B.y, C.y) - Math.min(A.y, B.y, C.y) > 0.08) blank.set(n, (blank.get(n) ?? 0) + s / 2)
    }
  }
  const empty = [...blank].filter(([n, s]) => s > 0.12 && !/lamp|light|strip|tube|lantern|candle|fire|stove|window|sun|moon|neon|train|sconce|chandelier|pendant|bulb|oven|aquarium/i.test(n)).map(([name, area]) => ({ name, area })),
    unhung = [...arts].filter(([id, c]) => !hung.has(c) && !LAYOUT.some((p) => p.opts?.art === id)).map(([id]) => id)
  // cameras: the first one belongs to the photograph and may stand outside
  const cameras: { name: string; at: number[]; why: string }[] = [],
    views = Object.values(VIEWS)
  for (const w of views.slice(1)) {
    const at = new THREE.Vector3().fromArray(w.pos),
      ahead = new THREE.Vector3().fromArray(w.look).sub(at).normalize(),
      side = new THREE.Vector3().crossVectors(ahead, new THREE.Vector3(0, 1, 0)).normalize(),
      up = new THREE.Vector3().crossVectors(side, ahead),
      t = Math.tan(((w.fov ?? 60) * Math.PI) / 360)
    let close = 0, back = 0, n = 0
    for (let i = -8; i <= 8; i++) for (let j = -5; j <= 5; j++) {
      ray.origin.copy(at)
      ray.direction.copy(ahead).addScaledVector(side, (i / 8) * t * 1.7).addScaledVector(up, (j / 5) * t).normalize()
      n++
      const h = bvh.raycastFirst(ray, THREE.DoubleSide)
      if (!h) continue
      if (h.distance < 0.7) close++
      if (h.face && h.face.normal.dot(ray.direction) > 0 && h.distance < 1.5) back++
    }
    if (back / n > 0.12) cameras.push({ name: w.name, at: w.pos as number[], why: 'stands inside something: one sees its inner side' })
    else if (close / n > 0.25) cameras.push({ name: w.name, at: w.pos as number[], why: `has something less than 0.7 m before it on ${Math.round((close / n) * 100)} % of the picture` })
  }
  // people: not before the lens, not inside the furniture
  const crowded: { why: string; at: number[] }[] = []
  for (const w of views) for (const q of PEOPLE) {
    const dx = q.x - w.pos[0], dz = q.z - w.pos[2], d = Math.hypot(dx, dz), lx = w.look[0] - w.pos[0], lz = w.look[2] - w.pos[2],
      turn = (Math.acos(Math.max(-1, Math.min(1, (dx * lx + dz * lz) / (d * Math.hypot(lx, lz) || 1)))) * 180) / Math.PI
    if (Math.abs(w.pos[1] - q.y - (q.sits ? 0.6 : 1.4)) < 0.9 && (d < 0.4 || (d < (q.sits ? 1.1 : 1.6) && turn < 52))) crowded.push({ at: [q.x, q.y, q.z], why: `stands ${d.toFixed(1)} m before the camera of the view "${w.name}" and fills the picture: ${q.sits ? 1.2 : 1.7} m or more, or out of its sight` })
  }
  for (const q of PEOPLE) if (!q.sits) for (const p of LAYOUT as { name: string; x: number; z: number; y?: number; ry: number; size: number[]; blocks?: number[][]; through?: boolean; kit?: string; model?: string }[]) {
    const foot = p.y ?? 0
    if (p.through || p.size[1] < 0.3 || p.model?.startsWith('person_') || ['gates', 'train', 'shop', 'mosaic', 'marking'].includes(p.kit ?? '') || foot > q.y + 1.7 || foot + p.size[1] < q.y + 0.25) continue
    const c = Math.cos(p.ry), s = Math.sin(p.ry), dx = q.x - p.x, dz = q.z - p.z,
      inside = p.blocks ? p.blocks.some((k) => dx > k[0] - 0.08 && dx < k[1] + 0.08 && dz > k[2] - 0.08 && dz < k[3] + 0.08) : Math.abs(dx * c - dz * s) < p.size[0] / 2 + 0.08 && Math.abs(dx * s + dz * c) < p.size[2] / 2 + 0.08
    if (inside) { crowded.push({ at: [q.x, q.y, q.z], why: `stands inside "${p.name}"` }); break }
  }
  return { crowded, floats: [...floats.values()].sort((a, c) => Math.max(...c.size) * c.count - Math.max(...a.size) * a.count), cameras, buried, empty, unhung, views: views.length, cell }
}
