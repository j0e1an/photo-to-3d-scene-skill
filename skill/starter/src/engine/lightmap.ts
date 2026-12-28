// Light pictures: every flat surface of some size (floor, wall, ceiling, table top, cupboard) gets its own picture of the light that falls on it, a few
// centimetres per pixel. Nobody has to ask for it: npm run bake finds the surfaces and calculates them, and here they are put on.
// Small and round things, and all that moves, keep using the light points of GRID. Switch off with ?lightmap=0.
import * as THREE from 'three'
import type { Bucket, Builder } from './kit'
import { FRAMES } from './sun'

/** One flat surface. A place on it: s along u and t along v in metres, measured from the origin of the world. */
export interface Chart {
  n: number[]
  d: number // distance of the plane from the origin
  u: number[]
  v: number[]
  s: number // its lower corner
  t: number
  w: number // size in metres
  h: number
  x: number // its place in the picture, in pixels, with a border of one pixel
  y: number
}
export interface LightmapFile {
  texel: number
  width: number
  height: number
  layers: number
  charts: Chart[]
}
const SAME = 0.9995, // two directions count as one
  NEAR = 0.0025 // and two planes
export const size = (c: Chart, texel: number): [number, number] => [Math.max(1, Math.ceil(c.w / texel - 1e-6)) + 2, Math.max(1, Math.ceil(c.h / texel - 1e-6)) + 2]

const lit = (b: Bucket) => !b.surf.sky && !(b.surf.gain > 0) && !b.surf.cut && b.surf.kind !== 'glass' && b.surf.kind !== 'water'
const dot = (a: number[], x: number, y: number, z: number) => a[0] * x + a[1] * y + a[2] * z

/** Visits every flat triangle whose corners all look the same way. */
function flat(b: Bucket, f: (i: number, n: number[], d: number, area: number) => void) {
  const { pos: p, nor: m, idx } = b
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3,
      c = idx[i + 1] * 3,
      e = idx[i + 2] * 3
    const x1 = p[c] - p[a], y1 = p[c + 1] - p[a + 1], z1 = p[c + 2] - p[a + 2],
      x2 = p[e] - p[a], y2 = p[e + 1] - p[a + 1], z2 = p[e + 2] - p[a + 2]
    let x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2
    const l = Math.hypot(x, y, z)
    if (l < 1e-9) continue
    ;(x /= l), (y /= l), (z /= l)
    // the corners say which side is the front
    if (x * m[a] + y * m[a + 1] + z * m[a + 2] < 0) (x = -x), (y = -y), (z = -z)
    if ([a, c, e].some((k) => x * m[k] + y * m[k + 1] + z * m[k + 2] < SAME)) continue
    f(i, [x, y, z], x * p[a] + y * p[a + 1] + z * p[a + 2], l / 2)
  }
}

/** Finds the surfaces and gives each its place in the picture. Only the bake calls this. */
export function findCharts(st: Builder, texel: number, most: number, lo: THREE.Vector3, hi: THREE.Vector3): LightmapFile {
  type Tri = { d: number; area: number; at: number[] }
  const ways = new Map<string, { n: number[]; tris: Tri[] }>()
  for (const b of st.buckets.values()) {
    if (!lit(b) || b.surf.kind === 'decal') continue
    flat(b, (i, n, d, area) => {
      if (area < 0.0004) return
      const k = n.map((v) => Math.round(v * 200)).join()
      let w = ways.get(k)
      if (!w) ways.set(k, (w = { n, tris: [] }))
      const at: number[] = []
      for (let c = 0; c < 3; c++) at.push(...[0, 1, 2].map((a) => b.pos[b.idx[i + c] * 3 + a]))
      w.tris.push({ d, area, at })
    })
  }
  const found: Chart[] = []
  const glows: THREE.Vector3[] = st.lights.map((l) => l.c)
  for (const b of st.buckets.values()) if (b.surf.gain > 0 && !b.surf.sky) for (let i = 0; i < b.pos.length; i += 9) glows.push(new THREE.Vector3(b.pos[i], b.pos[i + 1], b.pos[i + 2]))
  for (const { n, tris } of ways.values()) {
    const N = new THREE.Vector3(...(n as [number, number, number])),
      U = Math.abs(N.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(N).normalize()
    U.addScaledVector(N, -U.dot(N)).normalize()
    const u = U.toArray(),
      v = N.clone().cross(U).toArray()
    tris.sort((a, b) => a.d - b.d)
    for (let a = 0; a < tris.length; ) {
      let e = a + 1
      while (e < tris.length && tris[e].d - tris[e - 1].d < 0.0006 && tris[e].d - tris[a].d < NEAR) e++
      // pieces of one plane that touch belong together, so that no edge shows between them
      type Piece = { s0: number; s1: number; t0: number; t1: number; area: number }
      let list: Piece[] = tris.slice(a, e).map(({ at, area }) => {
        const s = [0, 3, 6].map((k) => dot(u, at[k], at[k + 1], at[k + 2])),
          t = [0, 3, 6].map((k) => dot(v, at[k], at[k + 1], at[k + 2]))
        return { s0: Math.min(...s), s1: Math.max(...s), t0: Math.min(...t), t1: Math.max(...t), area }
      })
      for (let before = -1; before !== list.length; ) {
        before = list.length
        list.sort((p, q) => p.s0 - q.s0)
        const out: Piece[] = []
        let open: Piece[] = []
        for (const p of list) {
          open = open.filter((o) => o.s1 > p.s0 - 0.01)
          const o = open.find((o) => o.t0 < p.t1 + 0.01 && o.t1 > p.t0 - 0.01)
          if (o) {
            o.s1 = Math.max(o.s1, p.s1)
            o.t0 = Math.min(o.t0, p.t0)
            o.t1 = Math.max(o.t1, p.t1)
            o.area += p.area
          } else {
            out.push(p)
            open.push(p)
          }
        }
        list = out
      }
      const d = tris.slice(a, e).reduce((q, t) => q + t.d, 0) / (e - a)
      for (const p of list) {
        const w = p.s1 - p.s0,
          h = p.t1 - p.t0,
          c = N.clone().multiplyScalar(d).addScaledVector(U, p.s0 + w / 2).addScaledVector(new THREE.Vector3(...(v as [number, number, number])), p.t0 + h / 2)
        if (p.area < 0.1 || Math.min(w, h) < 0.1) continue
        // the outer side of the walls of a room: nobody sees it
        if (!st.indoors.isEmpty() && !st.indoors.containsPoint(c.clone().addScaledVector(N, 0.05)) && N.dot(c.clone().sub(st.indoors.getCenter(new THREE.Vector3()))) > 0) continue
        // the housing of a lamp, a hand's breadth from its tube: one picture for so much difference would only be white
        if (Math.min(w, h) < 0.5 && glows.some((g) => {
          const s = g.dot(U) - p.s0, t = dot(v, g.x, g.y, g.z) - p.t0, off = g.dot(N) - d
          return off > -0.01 && off < 0.15 && s > -0.08 && t > -0.08 && s < w + 0.08 && t < h + 0.08
        })) continue
        // what lies outside the walkable place is only seen from far: the light points do
        if (c.x < lo.x || c.y < lo.y || c.z < lo.z || c.x > hi.x || c.y > hi.y || c.z > hi.z) continue
        // lying down it wastes less room in the picture
        found.push(w >= h ? { n, d, u, v, s: p.s0, t: p.t0, w, h, x: 0, y: 0 } : { n, d, u: v, v: u, s: p.t0, t: p.s0, w: h, h: w, x: 0, y: 0 })
      }
      a = e
    }
  }
  // a big place gets coarser pixels instead of an endless bake
  for (;;) {
    const total = found.reduce((q, c) => q + size(c, texel)[0] * size(c, texel)[1], 0),
      widest = found.reduce((q, c) => Math.max(q, ...size(c, texel)), 0)
    if (total <= most && widest <= 2040) break
    texel *= Math.max(1.03, Math.sqrt(total / most))
  }
  found.sort((a, b) => size(b, texel)[1] - size(a, texel)[1] || size(b, texel)[0] - size(a, texel)[0])
  const total = found.reduce((q, c) => q + size(c, texel)[0] * size(c, texel)[1], 0),
    width = Math.ceil(Math.max(64, Math.sqrt(total) * 1.1, ...found.map((c) => size(c, texel)[0])) / 4) * 4
  let x = 0, y = 0, row = 0
  for (const c of found) {
    const [w, h] = size(c, texel)
    if (x + w > width) (x = 0), (y += row), (row = 0)
    ;(c.x = x), (c.y = y)
    x += w
    row = Math.max(row, h)
  }
  return { texel, width, height: Math.max(1, y + row), layers: 2 + FRAMES, charts: found }
}

/** For every flat triangle the surface it lies on. The bake and the scene both ask here, so they agree. */
function finder(file: LightmapFile) {
  const cells = new Map<number, Chart[]>(),
    key = (d: number) => Math.round(d / 0.05)
  for (const c of file.charts) for (const k of new Set([key(c.d - 0.02), key(c.d), key(c.d + 0.02)])) cells.set(k, [...(cells.get(k) ?? []), c])
  return (b: Bucket, i: number, n: number[], d: number): Chart | null => {
    const decal = b.surf.kind === 'decal' // dirt lies a little in front of its wall and takes the wall's light
    for (const c of cells.get(key(d)) ?? []) {
      const gap = d - c.d
      if (dot(c.n, n[0], n[1], n[2]) < SAME || gap < -NEAR || gap > (decal ? 0.012 : NEAR)) continue
      let inside = true
      for (let k = 0; k < 3 && inside; k++) {
        const j = b.idx[i + k] * 3,
          s = dot(c.u, b.pos[j], b.pos[j + 1], b.pos[j + 2]) - c.s,
          t = dot(c.v, b.pos[j], b.pos[j + 1], b.pos[j + 2]) - c.t
        inside = s > -0.004 && t > -0.004 && s < c.w + 0.004 && t < c.h + 0.004
      }
      if (inside) return c
    }
    return null
  }
}

/** Marks the pixels that lie on a real part of their surface (not in a window hole). */
export function covered(st: Builder, file: LightmapFile): Uint8Array {
  const out = new Uint8Array(file.width * file.height),
    find = finder(file),
    k = file.texel
  for (const b of st.buckets.values()) {
    if (!lit(b) || b.surf.kind === 'decal') continue
    flat(b, (i, n, d) => {
      const c = find(b, i, n, d)
      if (!c) return
      const [w, h] = size(c, k),
        q = [0, 1, 2].map((j) => {
          const a = b.idx[i + j] * 3
          return [(dot(c.u, b.pos[a], b.pos[a + 1], b.pos[a + 2]) - c.s) / k + 0.5, (dot(c.v, b.pos[a], b.pos[a + 1], b.pos[a + 2]) - c.t) / k + 0.5]
        }),
        turn = Math.sign((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0])) || 1,
        r = (a: number) => [Math.max(0, Math.ceil(Math.min(q[0][a], q[1][a], q[2][a]))), Math.min((a ? h : w) - 1, Math.floor(Math.max(q[0][a], q[1][a], q[2][a])))]
      const [x0, x1] = r(0), [y0, y1] = r(1)
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          let all = true
          for (let e = 0; e < 3 && all; e++) {
            const p = q[e], o = q[(e + 1) % 3]
            all = turn * ((o[0] - p[0]) * (y - p[1]) - (o[1] - p[1]) * (x - p[0])) >= -1e-4
          }
          if (all) out[(c.y + y) * file.width + c.x + x] = 1
        }
    })
  }
  return out
}

let file: LightmapFile | null = null
/** the picture itself, one layer for each mood and each position of the sun; null = this scene has none */
export let lightmap: THREE.DataArrayTexture | null = null
export async function loadLightmap() {
  if (typeof location !== 'undefined' && (new URLSearchParams(location.search).get('lightmap') === '0' || new URLSearchParams(location.search).get('studio'))) return
  const get = async (n: string) => {
    const r = await fetch(`${import.meta.env.BASE_URL}bake/${n}`)
    return r.ok && !r.headers.get('content-type')?.includes('html') ? r : null
  }
  const about = await get('surfaces.json')
  if (!about) return // baked before there were light pictures: the light points do it all
  const f = (await about.json()) as LightmapFile,
    bin = await get('surfaces.bin')
  if (!bin || !f.charts.length) return
  const data = new Uint16Array(await bin.arrayBuffer())
  if (f.layers !== 2 + FRAMES || data.length !== f.width * f.height * f.layers * 4) throw new Error('the baked light of the surfaces does not match the scene: run "npm run bake"')
  const t = new THREE.DataArrayTexture(data, f.width, f.height, f.layers)
  t.format = THREE.RGBAFormat
  t.type = THREE.HalfFloatType
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  lightmap = t
  file = f
}

/** Gives the corners of every flat surface their place in the picture: b.lm, two numbers each, -1 = none. */
export function applyLightmap(st: Builder) {
  if (!file) return
  const f = file,
    find = finder(f)
  for (const b of st.buckets.values()) {
    if (!lit(b)) continue
    const lm: number[] = new Array((b.pos.length / 3) * 2).fill(-1),
      owner = new Map<number, Chart | null>(),
      chart: (Chart | null)[] = new Array(b.idx.length / 3).fill(null)
    let any = false
    flat(b, (i, n, d) => {
      if ((chart[i / 3] = find(b, i, n, d))) any = true
    })
    if (!any) continue
    const twin = new Map<string, number>()
    for (let i = 0; i < b.idx.length; i++) {
      const c = chart[(i / 3) | 0]
      let j = b.idx[i]
      if (!owner.has(j)) owner.set(j, c)
      else if (owner.get(j) !== c) {
        // a corner that two surfaces share: each gets its own
        const k = j + '|' + (c ? f.charts.indexOf(c) : '')
        let t = twin.get(k)
        if (t === undefined) {
          t = b.pos.length / 3
          for (let a = 0; a < 3; a++) (b.pos.push(b.pos[j * 3 + a]), b.nor.push(b.nor[j * 3 + a]), b.col.push(b.col[j * 3 + a]))
          b.uv.push(b.uv[j * 2], b.uv[j * 2 + 1])
          b.gain.push(b.gain[j])
          lm.push(-1, -1)
          twin.set(k, t)
          owner.set(t, c)
        }
        b.idx[i] = j = t
      }
      if (c) {
        const x = b.pos[j * 3], y = b.pos[j * 3 + 1], z = b.pos[j * 3 + 2]
        lm[j * 2] = (c.x + 1 + (dot(c.u, x, y, z) - c.s) / f.texel) / f.width
        lm[j * 2 + 1] = (c.y + 1 + (dot(c.v, x, y, z) - c.t) / f.texel) / f.height
      }
    }
    b.lm = lm
  }
}
