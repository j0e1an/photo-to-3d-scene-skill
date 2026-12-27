// The measuring part of npm run judge. Runs in the browser page of judge.mjs, on the real geometry, with rays: no picture, no graphics card, the same answer every time.
// A = what the user approved (panel.json + rough.mjs), B = what stands in the scene now.
import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { ENV, VIEWS, type View } from '../src/config'
import { loadPrintAssets } from '../src/engine/draw'
import { Builder } from '../src/engine/kit'
import { pose } from '../src/engine/pose'
import { hasRough, rough } from '../src/engine/rough'
import { openings, shiftLens } from '../src/engine/view'
import { LAYOUT } from '../src/layout'
import { MOVES } from '../src/moves'
import { buildMoving, buildStatic } from '../src/scene'

export interface Need { bowl?: number; niche?: number; round?: number; mirror?: number; metal?: number; glass?: number; pieces?: number; glow?: boolean }
export interface Thing { name: string; size: [number, number, number]; at: [number, number, number]; need: Need }
export interface Panel { room?: { x: [number, number]; z: [number, number]; h: number }; things: Thing[] }
export interface Fault { thing: string; kind: string; how: number; text: string; at?: number[]; box?: number[] }

/** Triangles with their owner. */
class Soup {
  pos: number[] = []
  who: string[] = []
  look: { rough: number; metal: number; glass: boolean; glow: boolean; model: boolean; made: boolean; paint: boolean }[] = []
  pieces = new Map<string, number>()
  bvh?: MeshBVH
  add(b: Builder, m = new THREE.Matrix4(), owner?: string) {
    const v = new THREE.Vector3()
    for (const k of b.buckets.values()) {
      if (k.surf.kind === 'decal') continue
      const mapped = k.surf.kind === 'print' || k.surf.kind === 'brushed' || k.surf.kind === 'water'
      let o = 0
      for (let i = 0; i < k.idx.length; i += 3) {
        while (o + 1 < k.own.length && k.own[o + 1][0] <= i) o++
        const a = k.idx[i]
        for (let j = 0; j < 3; j++) {
          v.fromArray(k.pos, k.idx[i + j] * 3).applyMatrix4(m)
          this.pos.push(v.x, v.y, v.z)
        }
        this.who.push(owner ?? k.own[o]?.[1] ?? '')
        this.look.push({ paint: k.surf.kind === 'paint' && !(k.surf.model && !k.surf.made), rough: mapped ? k.surf.rough : k.uv[a * 2], metal: mapped ? k.surf.metal : k.uv[a * 2 + 1], glass: k.surf.kind === 'glass' || (k.surf.opacity ?? 1) < 0.6, glow: k.gain[a] > 0, model: !!k.surf.model && !k.surf.made, made: !!k.surf.made })
      }
    }
    for (const s of b.swarms)
      for (const at of s.at.slice(0, 3000)) {
        this.add(s.b, m.clone().multiply(at), owner ?? s.own)
        this.pieces.set(owner ?? s.own, (this.pieces.get(owner ?? s.own) ?? 0) + s.b.parts.length)
      }
    return this
  }
  only(who: string) {
    const s = new Soup()
    this.who.forEach((w, i) => {
      if (w !== who) return
      for (let j = 0; j < 9; j++) s.pos.push(this.pos[i * 9 + j])
      s.who.push(w)
      s.look.push(this.look[i])
    })
    return s
  }
  /** moves the triangles of one owner */
  moved(m: Map<string, THREE.Matrix4>) {
    const s = new Soup(),
      v = new THREE.Vector3()
    s.who = this.who
    s.look = this.look
    for (let i = 0; i < this.pos.length; i += 3) {
      const k = m.get(this.who[Math.floor(i / 9)])
      v.fromArray(this.pos, i)
      if (k) v.applyMatrix4(k)
      s.pos.push(v.x, v.y, v.z)
    }
    return s
  }
  box() {
    const b = new THREE.Box3(),
      v = new THREE.Vector3()
    for (let i = 0; i < this.pos.length; i += 3) b.expandByPoint(v.fromArray(this.pos, i))
    return b
  }
  private ray = new THREE.Ray()
  hit(o: THREE.Vector3, d: THREE.Vector3): { t: number; i: number } | null {
    if (!this.who.length) return null
    this.bvh ??= new MeshBVH(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3)))
    this.ray.origin.copy(o)
    this.ray.direction.copy(d)
    const h = this.bvh.raycastFirst(this.ray, THREE.DoubleSide)
    return h ? { t: h.distance, i: Math.floor(h.face!.a / 3) } : null
  }
}

const cm = (v: number) => `${Math.round(v * 100)} cm`,
  AXES = ['x', 'y', 'z'] as const,
  SIDE = [['left', 'right'], ['below', 'above'], ['behind (-z)', 'in front (+z)']]

/** Heights of a thing seen along one axis: `sign` -1 looks towards the negative end. NaN = nothing there. */
function relief(s: Soup, box: THREE.Box3, axis: 0 | 1 | 2, sign: 1 | -1, most = 96) {
  const u = axis === 0 ? 2 : 0,
    v = axis === 1 ? 2 : 1,
    lo = box.min.toArray(),
    hi = box.max.toArray(),
    cell = Math.max(0.004, Math.max(hi[u] - lo[u], hi[v] - lo[v]) / most),
    nu = Math.max(1, Math.ceil((hi[u] - lo[u]) / cell)),
    nv = Math.max(1, Math.ceil((hi[v] - lo[v]) / cell)),
    h = new Float32Array(nu * nv).fill(NaN),
    o = [0, 0, 0],
    d = [0, 0, 0]
  d[axis] = sign
  const from = sign < 0 ? hi[axis] + 0.01 : lo[axis] - 0.01,
    dir = new THREE.Vector3(...d)
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      // a tiny offset: a ray exactly along a shared edge would slip through
      o[u] = lo[u] + (i + 0.5) * cell + 0.00037
      o[v] = lo[v] + (j + 0.5) * cell + 0.00023
      o[axis] = from
      const hit = s.hit(new THREE.Vector3(...o), dir)
      if (hit) h[j * nu + i] = hit.t - 0.01 // way from the edge of the box to the surface
    }
  return { h, nu, nv, cell, u, v, lo, axis, sign }
}
type Relief = ReturnType<typeof relief>
/** cells of b that are not within `r` cells of a filled cell of a */
function outside(a: Relief, b: Relief, r: number) {
  const { nu, nv } = a,
    near = new Uint8Array(nu * nv)
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) if (!Number.isNaN(a.h[j * nu + i])) for (let y = Math.max(0, j - r); y <= Math.min(nv - 1, j + r); y++) for (let x = Math.max(0, i - r); x <= Math.min(nu - 1, i + r); x++) near[y * nu + x] = 1
  const out: number[] = []
  for (let k = 0; k < b.h.length; k++) if (!Number.isNaN(b.h[k]) && !near[k]) out.push(k)
  return out
}
/** How deep water would stand: heights are filled up to the lowest way out (priority flood). Returns the depth held over at least `share` of the face. */
function holds(r: Relief, share = 0.06) {
  const { h, nu, nv } = r,
    n = nu * nv,
    level = new Float32Array(n).fill(Infinity), // "way down from the top" of the water surface, as a height: larger = higher
    high = (k: number) => (Number.isNaN(h[k]) ? -Infinity : -h[k]),
    done = new Uint8Array(n),
    heap: [number, number][] = [],
    push = (v: number, k: number) => {
      let i = heap.push([v, k]) - 1
      while (i && heap[(i - 1) >> 1][0] > heap[i][0]) {
        const p = (i - 1) >> 1
        ;[heap[p], heap[i]] = [heap[i], heap[p]]
        i = p
      }
    },
    pop = () => {
      const top = heap[0],
        last = heap.pop()!
      if (heap.length) {
        heap[0] = last
        for (let i = 0; ; ) {
          let c = 2 * i + 1
          if (c >= heap.length) break
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++
          if (heap[c][0] >= heap[i][0]) break
          ;[heap[c], heap[i]] = [heap[i], heap[c]]
          i = c
        }
      }
      return top
    }
  let filled = 0
  for (let k = 0; k < n; k++) {
    if (!Number.isNaN(h[k])) filled++
    const x = k % nu,
      y = Math.floor(k / nu)
    // the outer edge, and every place where one sees through, is a way out
    if (!x || !y || x === nu - 1 || y === nv - 1 || Number.isNaN(h[k])) (done[k] = 1), (level[k] = high(k)), push(high(k), k)
  }
  while (heap.length) {
    const [v, k] = pop(),
      x = k % nu,
      y = Math.floor(k / nu)
    for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      const q = b * nu + a
      if (a < 0 || b < 0 || a >= nu || b >= nv || done[q]) continue
      done[q] = 1
      level[q] = Math.max(v, high(q))
      push(level[q], q)
    }
  }
  const deep: number[] = []
  for (let k = 0; k < n; k++) if (!Number.isNaN(h[k])) deep.push(level[k] - high(k))
  deep.sort((a, b) => b - a)
  return deep[Math.floor(filled * share)] ?? 0
}

/** The approved thing and the present one, each alone, seen from six sides. */
function same(thing: Thing, a: Soup, b: Soup, faults: Fault[]) {
  const A = a.box(),
    B = b.box(),
    size = A.getSize(new THREE.Vector3()).toArray(),
    at = B.getCenter(new THREE.Vector3()).toArray(),
    put = (kind: string, how: number, text: string) => faults.push({ thing: thing.name, kind, how, text, at, box: [...B.min.toArray(), ...B.max.toArray()] }),
    shift = B.getCenter(new THREE.Vector3()).sub(A.getCenter(new THREE.Vector3()))
  if (shift.length() > Math.max(0.06, Math.max(...size) * 0.12)) {
    const k = shift.toArray().map(Math.abs).indexOf(Math.max(...shift.toArray().map(Math.abs)))
    put('place', 3 + shift.length(), `stands ${cm(Math.abs(shift.getComponent(k)))} too far ${SIDE[k][shift.getComponent(k) > 0 ? 1 : 0]}. Its middle must be at x ${A.getCenter(new THREE.Vector3()).toArray().map((v) => v.toFixed(2)).join(', y ').replace(/, y ([^,]*)$/, ', z $1')}`)
    return // everything below would only repeat it
  }
  const all = A.clone().union(B)
  let outer: { n: number; side: string } | null = null,
    gone: { n: number; side: string } | null = null,
    other = 0,
    from = ''
  for (const axis of [0, 1, 2] as const)
    for (const sign of [-1, 1] as const) {
      if (axis === 1 && sign > 0) continue // nobody sees it from below
      const loose = (thing.need.pieces ?? 0) >= 25 || b.look.some((l) => l.model) ? 3 : Math.max(...size) < 0.5 ? 2 : 1, // leaves need not hang where they hung; a scanned chair is not the simple chair
        ra = relief(a, all, axis, sign, 96),
        rb = relief(b, all, axis, sign, 96),
        r = Math.max(1, Math.round((loose * Math.max(0.012, Math.min(size[ra.u], size[ra.v]) * 0.04)) / ra.cell)),
        filled = ra.h.filter((v) => !Number.isNaN(v)).length || 1,
        face = size[ra.u] * size[ra.v]
      if (face < Math.max(size[0] * size[1], size[1] * size[2], size[0] * size[2]) * 0.2) continue // the thin edge says nothing
      const where = (list: number[]) => {
        const mid = [0, 0]
        for (const k of list) (mid[0] += ra.lo[ra.u] + ((k % ra.nu) + 0.5) * ra.cell), (mid[1] += ra.lo[ra.v] + (Math.floor(k / ra.nu) + 0.5) * ra.cell)
        const c = A.getCenter(new THREE.Vector3()).toArray(),
          e = [(mid[0] / list.length - c[ra.u]) / (size[ra.u] || 1), (mid[1] / list.length - c[ra.v]) / (size[ra.v] || 1)],
          i = Math.abs(e[0]) > Math.abs(e[1]) ? 0 : 1,
          ax = i ? ra.v : ra.u
        return Math.abs(e[i]) < 0.15 ? 'in the middle' : SIDE[ax][e[i] > 0 ? 1 : 0]
      }
      const more = outside(ra, rb, r),
        less = outside(rb, ra, r)
      if (more.length / filled > (outer?.n ?? 0.04 * loose)) outer = { n: more.length / filled, side: where(more) }
      if (less.length / filled > (gone?.n ?? 0.1 * loose)) gone = { n: less.length / filled, side: where(less) }
      // the same outline, but another relief: boards instead of a vessel. Deeper is allowed where the thing must be hollow
      let bad = 0,
        both = 0
      const lim = Math.max(0.025, size[axis] * 0.12)
      for (let k = 0; k < ra.h.length; k++)
        if (!Number.isNaN(ra.h[k]) && !Number.isNaN(rb.h[k])) {
          both++
          const d = rb.h[k] - ra.h[k]
          if (d < -lim || (d > lim && !thing.need.bowl && !thing.need.niche)) bad++
        }
      if (both && bad / both > Math.max(0.3 * Math.min(2, loose), other)) (other = bad / both), (from = axis === 1 ? (sign < 0 ? 'from above' : 'from below') : axis === 0 ? 'from the side' : sign < 0 ? 'from the front' : 'from behind')
    }
  if (outer) put('extra', 2 + outer.n, `something sticks out ${outer.side}: ${Math.round(outer.n * 100)} % more outline than the approved thing. Remove what is there twice or too large`)
  if (gone) put('part missing', 2 + gone.n, `${Math.round(gone.n * 100)} % of the approved outline is missing, ${gone.side}`)
  if (other) put('shape', 2 + other, `another shape than the approved one, seen ${from} (${Math.round(other * 100)} % of its surface lies elsewhere). Begin again from K.simple and only add`)
}

/** Is it like a real one? The numbers come from facts.mjs. */
function real(thing: Thing, b: Soup, a: Soup | null, pieces: number, before: number, faults: Fault[]) {
  const n = thing.need,
    box = b.box(),
    put = (kind: string, how: number, text: string) => faults.push({ thing: thing.name, kind, how, text, at: box.getCenter(new THREE.Vector3()).toArray(), box: [...box.min.toArray(), ...box.max.toArray()] }),
    e = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  if (/\b(people|person|crowds?|spectators?|audience|pedestrians?|passers?-?by|players?|umpire|referee|visitors?|customers?|staff|ball ?(boy|girl|kid)s?)\b/i.test(thing.name) && !/chair|seat|bench|stand|desk|sign|counter|barrier|entrance|room/i.test(thing.name) && !b.look.some((l) => l.model))
    put('people of boxes', 3, 'nobody takes a block with a ball on top for a human being. npm run people -- stand 4 sit 4 , then K.crowd(b, name, places, how) for many, K.model for one. Or leave people out')
  let all = 0,
    round = 0,
    mirror = 0,
    metal = 0,
    glass = 0,
    glow = false
  const turns = new Map<number, number>() // a thing may stand at an angle: its own directions are those of most of its surface
  const flat: [number, number, number][] = []
  for (let i = 0; i < b.who.length; i++) {
    for (let j = 0; j < 3; j++) e[j].fromArray(b.pos, i * 9 + j * 3)
    const c = e[1].sub(e[0]).cross(e[2].sub(e[0])),
      area = c.length() / 2
    if (!(area > 0)) continue
    c.normalize()
    all += area
    const l = b.look[i]
    if (l.metal > 0.8 && l.rough <= 0.12) mirror += area
    if (l.metal > 0.45) metal += area
    if (l.glass) glass += area
    glow ||= l.glow
    if (Math.abs(c.y) > 0.985) continue
    const turn = Math.round((((Math.atan2(c.x, c.z) * 180) / Math.PI + 720) % 90) / 5) % 18
    if (Math.abs(c.y) < 0.17) turns.set(turn, (turns.get(turn) ?? 0) + area)
    flat.push([area, c.y, ((Math.atan2(c.x, c.z) * 180) / Math.PI + 720) % 90])
  }
  const main = ([...turns].sort((p, q) => q[1] - p[1])[0]?.[0] ?? 0) * 5
  for (const [area, y, t] of flat) {
    const d = Math.abs(((t - main + 135) % 90) - 45)
    if (Math.abs(y) > 0.17 || d > 9) round += area
  }
  const pc = (v: number) => `${Math.round((100 * v) / (all || 1))} %`,
    less = (v: number, want?: number) => want !== undefined && v / (all || 1) < want
  if (n.bowl) {
    const r = relief(b, box, 1, -1),
      d = holds(r, 0.05)
    if (d < n.bowl * 0.8) put('not hollow', 3, d < 0.01 ? `it holds no water: its hollow is flat, drawn, or leaks between loose parts. A real one is ${cm(n.bowl)} deep or more` : `its hollow is ${cm(d)} deep, a real one ${cm(n.bowl)} or more`)
  }
  if (n.niche) {
    const d = Math.max(...([[0, 1], [0, -1], [2, 1], [2, -1]] as const).map(([ax, s]) => holds(relief(b, box, ax, s, 64), 0.15)))
    if (d < n.niche * 0.8) put('not hollow', 2.5, `nothing can be put into it: its open spaces are ${cm(d)} deep, real ones ${cm(n.niche)} or more. Build back, sides and boards, not a solid box`)
  }
  if (less(round, n.round)) put('too square', 1.5, `only ${pc(round)} of its surface is round or bent, a real one has ${Math.round(n.round! * 100)} % or more: these are boxes`)
  if (less(mirror, n.mirror)) put('no mirror', 2, `only ${pc(mirror)} of it reflects like a mirror (metal 1, rough below 0.1); needed ${Math.round(n.mirror! * 100)} %`)
  if (less(metal, n.metal)) put('not metal', 1.2, `only ${pc(metal)} of it is metal, needed ${Math.round(n.metal! * 100)} %`)
  if (less(glass, n.glass)) put('no glass', 1.5, `only ${pc(glass)} of it is glass, needed ${Math.round(n.glass! * 100)} %`)
  if (n.glow && !glow) put('no light', 1.5, 'nothing in it gives light')
  if (n.pieces && pieces < n.pieces) put('too simple', 1 + (n.pieces - pieces) / n.pieces, `assembled from ${pieces} parts, a real one from ${n.pieces} or more`)
  else if (a && pieces <= before && !b.look.some((l) => l.model || l.made) && !thing.need.round && !faults.some((f) => f.thing === thing.name)) put('nothing added', 1, `still the simple model (${pieces} parts): no detail was added`)
}

/** What a camera sees: owner and distance for each point of the picture. */
function look(s: Soup, v: View, w: number, h: number) {
  const cam = new THREE.PerspectiveCamera(v.fov ?? 54, w / h, 0.05, 300),
    cut = openings(v),
    who = new Array<string | null>(w * h).fill(null),
    dist = new Float32Array(w * h).fill(Infinity),
    end: (THREE.Vector3 | null)[] = new Array(w * h).fill(null),
    bare = new Array<number>(w * h).fill(0),
    start: THREE.Vector3[] = [],
    dirs: THREE.Vector3[] = []
  cam.position.set(...v.pos)
  cam.lookAt(...v.look)
  shiftLens(cam, v.shift, w, h)
  cam.updateMatrixWorld()
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const d = new THREE.Vector3(((i + 0.5) / w) * 2 - 1, 1 - ((j + 0.5) / h) * 2, 0.5).unproject(cam).sub(cam.position).normalize(),
        o = cam.position.clone()
      let from = 0
      for (const p of cut) {
        const a = p.distanceToPoint(cam.position),
          k = p.normal.dot(d)
        from = a >= 0 ? from : k > 0 ? Math.max(from, -a / k) : Infinity
      }
      start.push(o)
      dirs.push(d)
      if (!Number.isFinite(from)) (who[j * w + i] = 'cut')
      else {
        const hit = s.hit(o.clone().addScaledVector(d, from), d),
          k = j * w + i
        if (hit) (who[k] = s.who[hit.i]), (dist[k] = hit.t + from), (end[k] = o.clone().addScaledVector(d, dist[k])), (bare[k] = +(s.look[hit.i].paint && !s.look[hit.i].glow && !s.look[hit.i].glass && s.look[hit.i].metal < 0.5))
      }
    }
  return { who, dist, end, start, dirs, bare }
}

export async function judge(panel: Panel, only: string[]) {
  await loadPrintAssets()
  const st = buildStatic().b,
    movers = buildMoving(),
    B = new Soup().add(st)
  for (const m of movers) B.add(m.b)
  // names instead of numbers: '#3' = third line of LAYOUT
  const nameOf = (w: string | null) => (w?.startsWith('#') ? LAYOUT[+w.slice(1)].name : (w ?? '')),
    faults: Fault[] = [],
    taken = new Set<number>(),
    A = new Soup(),
    checked: string[] = [],
    pairs: { t: Thing; i: number }[] = []
  for (const t of panel.things) {
    // several things of one name: the nearest place
    const c = LAYOUT.map((p, i) => ({ p, i }))
      .filter(({ p, i }) => p.name.toLowerCase() === t.name.toLowerCase() && !taken.has(i))
      .sort((a, b) => Math.hypot(a.p.x - t.at[0], a.p.z - t.at[2]) - Math.hypot(b.p.x - t.at[0], b.p.z - t.at[2]))[0]
    if (c) taken.add(c.i)
    if (hasRough(t.name)) {
      const b = new Builder()
      b.at(t.at[0], t.at[1], t.at[2], 0, () => rough(b, t.name, t.size))
      A.add(b, undefined, c ? '#' + c.i : t.name)
    }
    if (!c) faults.push({ thing: t.name, kind: 'missing', how: 5, text: 'is in the approved room (panel.json) but has no line in src/layout.ts' })
    else pairs.push({ t, i: c.i })
  }
  const mine = (n: string) => !only.length || only.some((o) => o.toLowerCase() === n.toLowerCase()),
    count = (own: string) => [st, ...movers.map((m) => m.b)].reduce((s, b) => s + [...b.buckets.values()].reduce((q, k) => q + (k.calls?.get(own) ?? 0), 0), 0) + (B.pieces.get(own) ?? 0),
    seen = new Set<string>()
  for (const { t, i } of pairs) {
    if (!mine(t.name)) continue
    const own = '#' + i,
      b = B.only(own),
      a = A.only(own)
    if (!b.who.length) {
      faults.push({ thing: t.name, kind: 'missing', how: 5, text: 'has a line in src/layout.ts but nothing is drawn there' })
      continue
    }
    if (a.who.length && LAYOUT[i].ready) same(t, a, b, faults)
    else if (a.who.length) {
      const d = b.box().getCenter(new THREE.Vector3()).distanceTo(a.box().getCenter(new THREE.Vector3()))
      if (d > 0.08) same(t, a, b, faults)
    }
    if (LAYOUT[i].ready && !seen.has(t.name)) {
      seen.add(t.name)
      const plain = new Builder()
      if (hasRough(t.name)) rough(plain, t.name, t.size)
      real(t, b, a.who.length ? a : null, count(own), plain.parts.length, faults)
    }
    checked.push(t.name)
  }

  // ------------------------------------------------ the room, seen with eyes
  const W = 192,
    H = 108,
    R = panel.room,
    main = Object.values(VIEWS)[0],
    views: [string, View][] = [['the main view', main]]
  let map: { w: number; h: number; who: (string | null)[]; surface: string[]; bare: number[] } | null = null
  if (!only.length) {
    const lo = R ? [R.x[0], 0, R.z[0]] : ENV.lo.toArray(),
      hi = R ? [R.x[1], R.h, R.z[1]] : ENV.hi.toArray(),
      eye = Math.min(1.55, hi[1] * 0.7),
      e = 0.35,
      free = (x: number, z: number) => !B.hit(new THREE.Vector3(x, eye, z), new THREE.Vector3(1, 0, 0)) || !LAYOUT.some((p, i) => (p.y ?? 0) < eye && (p.y ?? 0) + p.size[1] > eye && !p.through && Math.abs(p.x - x) < p.size[0] / 2 && Math.abs(p.z - z) < p.size[2] / 2 && i >= 0)
    for (const [n, x, z] of [['the corner left at the back', lo[0] + e, lo[2] + e], ['the corner right at the back', hi[0] - e, lo[2] + e], ['the corner left in front', lo[0] + e, hi[2] - e], ['the corner right in front', hi[0] - e, hi[2] - e]] as [string, number, number][])
      if (free(x, z)) views.push([`from ${n}`, { name: n, pos: [x, eye, z], look: [(lo[0] + hi[0]) / 2, eye * 0.62, (lo[2] + hi[2]) / 2], fov: 75 }])
    /** the approved room is an empty box: distance to its wall, floor or ceiling from a point inside */
    const shell = (o: THREE.Vector3, d: THREE.Vector3): [number, string] => {
      let t = Infinity,
        side = ''
      const oo = o.toArray(),
        dd = d.toArray()
      for (let k = 0; k < 3; k++) {
        if (Math.abs(dd[k]) < 1e-9) continue
        const q = ((dd[k] > 0 ? hi[k] : lo[k]) - oo[k]) / dd[k]
        if (q > 0 && q < t) (t = q), (side = k === 1 ? (dd[k] > 0 ? 'ceiling' : 'floor') : `wall ${SIDE[k][dd[k] > 0 ? 1 : 0]}`)
      }
      return [t, side]
    }
    const windows = pairs.filter(({ t }) => /window|door|opening|\bgate\b|glass wall|shutter/i.test(t.name)).map(({ t, i }) => ({ t, box: A.only('#' + i).box().union(B.only('#' + i).box()) }))
    const cuts = openings(main) // the strip where the room was cut open for the camera
    for (const [n, v] of views) {
      const b = look(B, v, W, H),
        a = look(A, v, W, H),
        surface = new Array<string>(W * H).fill(''),
        gap: number[] = [],
        lost: number[] = [],
        strange = new Map<string, number[]>()
      for (let k = 0; k < W * H; k++) {
        if (b.who[k] === 'cut') continue
        const [t, side] = R ? shell(b.start[k], b.dirs[k]) : [Infinity, ''],
          into = b.start[k].clone().addScaledVector(b.dirs[k], t),
          room = R && t < Infinity && into.x > lo[0] - 0.01 && into.x < hi[0] + 0.01 && into.y > -0.01 && into.y < hi[1] + 0.01 && into.z > lo[2] - 0.01 && into.z < hi[2] + 0.01
        // a camera outside looks past the room: there is nothing to see
        const past = v === main && !room
        if (room && a.dist[k] > t) surface[k] = side
        if (past || (v === main && cuts.some((p) => p.distanceToPoint(into) < 0.1))) continue
        if (b.dist[k] === Infinity) {
          lost.push(k)
          continue
        }
        if (room && surface[k]) {
          const w = windows.find((q) => q.box.clone().expandByScalar(0.03).containsPoint(into))
          if (b.dist[k] > t + 0.12 && !w && !b.who[k]!.startsWith('#')) gap.push(k)
          if (b.who[k] && !b.who[k]!.startsWith('#') && b.dist[k] < t - 0.12) strange.set(b.who[k]!, [...(strange.get(b.who[k]!) ?? []), k])
        }
      }
      if (v === main) map = { w: W, h: H, who: b.who.map((w, k) => (b.dist[k] === Infinity ? null : w === 'cut' ? w : nameOf(w))), surface: surface.map((q, k) => (b.who[k] === '' && b.dist[k] < Infinity ? q : '')), bare: b.bare }
      const near = (p: THREE.Vector3) => {
          const q = pairs.map(({ t, i }) => ({ t, d: B.only('#' + i).box().distanceToPoint(p) })).sort((x, y) => x.d - y.d)[0]
          return q ? `next to: ${q.t.name}` : ''
        },
        /** the largest connected patch, so that single grazing rays do not count */
        patch = (list: number[]) => {
          const set = new Set(list)
          let best: number[] = []
          while (set.size) {
            const first = set.values().next().value as number,
              g = [first]
            set.delete(first)
            for (let q = 0; q < g.length; q++) for (const d of [1, -1, W, -W]) if (set.delete(g[q] + d)) g.push(g[q] + d)
            if (g.length > best.length) best = g
          }
          return best
        },
        middle = (g: number[], dist: (k: number) => number) => g.reduce((s, k) => s.add(b.start[k].clone().addScaledVector(b.dirs[k], dist(k))), new THREE.Vector3()).divideScalar(g.length),
        frame = (g: number[]) => [Math.min(...g.map((k) => k % W)) / W, Math.min(...g.map((k) => Math.floor(k / W))) / H, (Math.max(...g.map((k) => k % W)) + 1) / W, (Math.max(...g.map((k) => Math.floor(k / W))) + 1) / H]
      const g = patch(gap)
      if (g.length > W * H * 0.0025) {
        const p = middle(g, (k) => shell(b.start[k], b.dirs[k])[0])
        faults.push({ thing: 'the building', kind: 'hole in the wall', how: 4 + g.length / (W * H), at: p.toArray(), text: `${n}: one looks through the ${surface[g[0]]} at x ${p.x.toFixed(2)}, y ${p.y.toFixed(2)}, z ${p.z.toFixed(2)} (${near(p)}). A hole has exactly the edges of its window or door`, ...(v === main ? { box: undefined } : {}) })
      }
      const l = patch(lost)
      if (l.length > W * H * 0.002) {
        const p = R ? middle(l, (k) => Math.min(shell(b.start[k], b.dirs[k])[0], 50)) : middle(l, () => 5)
        faults.push({ thing: 'the building', kind: 'black hole', how: 4 + l.length / (W * H), at: p.toArray(), text: `${n}: there is NOTHING behind x ${p.x.toFixed(2)}, y ${p.y.toFixed(2)}, z ${p.z.toFixed(2)} (${near(p)}): it is black. Something real and lit must stand there` })
      }
      for (const [w, list] of strange) if (list.length > W * H * 0.004) faults.push({ thing: w, kind: 'in no plan', how: 1.5, text: `${n}: "${w}" stands before the wall, but it is not in src/layout.ts` })
      // hidden: seen in the approved room, not here
      if (v !== main) continue
      const vis = new Map<string, number[]>()
      a.who.forEach((w, k) => {
        if (w && w !== 'cut' && (!R || a.dist[k] < shell(a.start[k], a.dirs[k])[0] + 0.05)) vis.set(w, [...(vis.get(w) ?? []), k])
      })
      for (const [w, list] of vis) {
        if (list.length < 40) continue
        const there = list.filter((k) => b.who[k] === w).length / list.length
        if (there > 0.5) continue
        const by = new Map<string, number>()
        for (const k of list) if (b.who[k] !== w) by.set(nameOf(b.who[k]) || 'the building (wall, hall, door frame)', (by.get(nameOf(b.who[k]) || 'the building (wall, hall, door frame)') ?? 0) + 1)
        const first = [...by].sort((x, y) => y[1] - x[1])[0]
        if (first && !faults.some((f) => f.thing === nameOf(w) && (f.kind === 'missing' || f.kind === 'place'))) faults.push({ thing: nameOf(w), kind: 'hidden', how: 4 + (1 - there), text: `only ${Math.round(there * 100)} % of it can be seen in the main view, where the approved room shows all of it. In front of it: ${first[0]}` })
      }
    }
    // doors that open: what is behind them?
    for (const m of MOVES) {
      if (m.kind !== 'slide' && m.kind !== 'swing') continue
      const i = LAYOUT.findIndex((p) => p.name === m.name),
        p = LAYOUT[i],
        q = p && pose(m, p, 1, 1e3)
      if (!q || p.size[1] < 1.5) continue
      const turn = new THREE.Matrix4().makeTranslation(q.px + q.x, q.y, q.pz + q.z).multiply(new THREE.Matrix4().makeRotationY(q.ry)).multiply(new THREE.Matrix4().makeTranslation(-q.px, 0, -q.pz)),
        open = B.moved(new Map([['#' + i, turn]])),
        c = new THREE.Vector3((lo[0] + hi[0]) / 2, eye, (lo[2] + hi[2]) / 2),
        door = new THREE.Vector3(p.x, 1.1, p.z),
        away = Math.abs(p.z - lo[2]) < 0.4 || Math.abs(p.z - hi[2]) < 0.4 ? new THREE.Vector3(0, 0, c.z > p.z ? 1 : -1) : new THREE.Vector3(c.x > p.x ? 1 : -1, 0, 0),
        spot = door.clone().addScaledVector(away, 1.1).setY(eye),
        s = look(open, { name: m.name, pos: spot.toArray(), look: door.toArray(), fov: 80 }, 128, 96),
        miss = s.dist.reduce((n, d) => n + (d === Infinity ? 1 : 0), 0) / s.dist.length
      if (miss > 0.004) {
        const k = [...s.dist.keys()].filter((k) => s.dist[k] === Infinity),
          mean = k.reduce((v, j) => v.add(s.dirs[j]), new THREE.Vector3()).normalize()
        faults.push({ thing: m.name, kind: 'black behind the door', how: 3 + miss, at: door.toArray(), text: `when it is open, ${(miss * 100).toFixed(1)} % of the view through it is black, mostly ${mean.y < -0.35 ? 'below: the floor ends' : mean.y > 0.2 ? 'above: no ceiling or lintel' : 'straight ahead: no wall behind it'}. Continue floor, walls and ceiling at least 1 m behind the opening` })
      }
    }
  }
  // the same hole seen from several places is one fault
  const once = faults.sort((a, b) => b.how - a.how).filter((f, i) => f.thing !== 'the building' || !faults.slice(0, i).some((g) => g.kind === f.kind && Math.hypot(...g.at!.map((v, k) => v - f.at![k])) < 0.6))
  return { faults: once, checked, map, views: views.length, ready: pairs.filter(({ i }) => LAYOUT[i].ready).length, main: { pos: main.pos, look: main.look, fov: main.fov ?? 54, shift: main.shift ?? 0 } }
}
