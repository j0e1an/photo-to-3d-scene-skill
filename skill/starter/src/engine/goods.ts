// GOODS: the shapes of things that are sold, stored or displayed. The outline is here; the look comes from the picture (npm run paint).
// All stand with the middle of their foot at (x, y, z) and look to +z. Sizes are real ones; change them with { w, h, d }.
import * as THREE from 'three'
import { art } from './models'
import { type Builder, S, type Surf, poly, print } from './kit'

export type Form = 'bag' | 'cup' | 'can' | 'bottle' | 'carton' | 'wrap' | 'tray' | 'book'
/** width, height, depth in metres */
export const SIZES: Record<Form, [number, number, number]> = {
  bag: [0.17, 0.23, 0.06],
  cup: [0.096, 0.108, 0.096],
  can: [0.066, 0.122, 0.066],
  bottle: [0.066, 0.215, 0.066],
  carton: [0.11, 0.16, 0.035],
  wrap: [0.1, 0.095, 0.035],
  tray: [0.22, 0.045, 0.16],
  book: [0.21, 0.28, 0.006],
}
export interface Look {
  w?: number
  h?: number
  d?: number
  /** Colour of what the picture does not cover: lid, cap, drink. Default: the edge colour of the picture. */
  color?: number
  /** Leans back by this angle (magazines, bags on a sloping shelf). */
  lean?: number
}

const edges = new WeakMap<HTMLCanvasElement, number>()
/** Mean colour along the border of a picture: the sides of a box continue it. */
function edge(c: HTMLCanvasElement) {
  let e = edges.get(c)
  if (e === undefined) {
    const s = document.createElement('canvas')
    s.width = s.height = 12
    const g = s.getContext('2d', { willReadFrequently: true })!
    g.drawImage(c, 0, 0, 12, 12)
    const d = g.getImageData(0, 0, 12, 12).data,
      o = [0, 0, 0]
    let n = 0
    for (let i = 0; i < 144; i++) {
      if (i % 12 && i % 12 !== 11) continue
      n++
      for (let k = 0; k < 3; k++) o[k] += d[i * 4 + k]
    }
    e = (Math.round(o[0] / n) << 16) | (Math.round(o[1] / n) << 8) | Math.round(o[2] / n)
    edges.set(c, e)
  }
  return e
}
const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z)

/** Two filled sheets sealed at top and bottom, with soft creases that differ from bag to bag. */
function pillow(b: Builder, face: Surf, w: number, h: number, d: number) {
  const nx = 8,
    ny = 11,
    a = b.rand() * 6,
    c = b.rand() * 6
  for (const side of [1, -1]) {
    const g = new THREE.PlaneGeometry(1, 1, nx, ny),
      p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2,
        v = p.getY(i) * 2,
        seal = Math.max(0, 1 - (Math.abs(v) / 0.9) ** 4), // flat strips above and below
        f = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.6)) * Math.sqrt(seal)
      const crease = f * (0.05 * Math.sin(u * 5 + v * 4 + a) + 0.045 * Math.sin(v * 9 - u * 3 + c)) + (1 - seal) * 0.05 * Math.sin(u * 14 + a)
      p.setXYZ(i, (u / 2) * w * (1 - 0.05 * seal), (v / 2 + 0.5) * h, side * d * (0.5 * f + crease * 0.6) + side * 0.0006)
    }
    if (side < 0) {
      const ix = g.index!
      for (let i = 0; i < ix.count; i += 3) {
        const t = ix.getX(i)
        ix.setX(i, ix.getX(i + 1))
        ix.setX(i + 1, t)
      }
    }
    g.computeVertexNormals()
    b.geo(face, g)
  }
}
/** The picture twice round a cylinder or cone: once in front, once behind. */
function round(b: Builder, face: Surf, r0: number, r1: number, y0: number, y1: number, seg = 10) {
  for (const s of [-1, 1]) b.geo(face, new THREE.CylinderGeometry(r1, r0, y1 - y0, seg, 1, true, (s * Math.PI) / 2, Math.PI), T(0, (y0 + y1) / 2, 0))
}
const turned = (b: Builder, s: Surf, pts: number[][], seg = 16) => b.geo(s, new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg))

/** One thing. `pic` = id of a picture from npm run paint, or a canvas from src/prints.ts. */
export function goods(b: Builder, form: Form, pic: string | HTMLCanvasElement, x: number, y: number, z: number, ry = 0, o: Look = {}) {
  const c = typeof pic === 'string' ? art(pic) : pic,
    [w, h, d] = [o.w ?? SIZES[form][0], o.h ?? SIZES[form][1], o.d ?? SIZES[form][2]],
    own = o.color ?? edge(c),
    r = w / 2
  b.at(
    x,
    y,
    z,
    ry,
    () => {
      if (form === 'bag') pillow(b, print(c, 0.3), w, h, d)
      else if (form === 'cup') {
        round(b, print(c, 0.45), r * 0.76, r * 0.97, 0, h * 0.95)
        turned(b, S(o.color ?? 0xdedcd4, 0.4), [[r * 0.96, h * 0.945], [r, h * 0.95], [r, h * 0.985], [r * 0.95, h], [0.0001, h * 0.985]])
      } else if (form === 'can') {
        round(b, print(c, 0.3, 0), r, r, h * 0.06, h * 0.9)
        turned(b, S(0xb4b6b4, 0.3, 0.88), [[0.0001, 0.004], [r * 0.8, 0], [r, h * 0.06]])
        turned(b, S(0xb4b6b4, 0.3, 0.88), [[r, h * 0.9], [r * 0.82, h * 0.985], [r * 0.82, h], [r * 0.76, h], [r * 0.74, h * 0.97], [0.0001, h * 0.97]])
      } else if (form === 'bottle') {
        const drink = S(own, 0.12)
        turned(b, drink, [[0.0001, 0.003], [r * 0.8, 0], [r * 0.97, h * 0.03], [r * 0.97, h * 0.3]])
        round(b, print(c, 0.35), r, r, h * 0.3, h * 0.66)
        turned(b, drink, [[r * 0.97, h * 0.66], [r * 0.95, h * 0.72], [r * 0.7, h * 0.82], [r * 0.42, h * 0.89], [r * 0.4, h * 0.92]])
        turned(b, S(0xdedcd4, 0.4), [[r * 0.46, h * 0.915], [r * 0.46, h * 0.995], [r * 0.4, h], [0.0001, h]], 12)
      } else if (form === 'carton' || form === 'book') {
        const pages = form === 'book'
        b.box(S(pages ? 0xd9d6cc : own, 0.5), 0, h / 2, 0, w, h, d, pages ? 0 : 0.0015)
        b.panel(print(c, pages ? 0.28 : 0.4), 0, h / 2, d / 2 + 0.0008, w - 0.002, h - 0.002)
        if (!pages) b.panel(print(c, 0.4), 0, h / 2, -d / 2 - 0.0008, w - 0.002, h - 0.002, Math.PI)
      } else if (form === 'wrap') {
        // rounded triangle, as for sandwiches and rice balls
        const s = poly([[-0.5, 0.05], [-0.45, 0], [0.45, 0], [0.5, 0.05], [0.5, 0.12], [0.08, 0.96], [0, 1], [-0.08, 0.96], [-0.5, 0.12]].map(([u, v]) => [u * w, v * h]))
        b.profileXY(S(own, 0.35), s, -d / 2, d / 2)
        for (const side of [1, -1]) {
          const g = new THREE.ShapeGeometry(s),
            p = g.attributes.position,
            uv = g.attributes.uv
          for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h)
          b.geo(print(c, 0.3), g, new THREE.Matrix4().makeRotationY(side > 0 ? 0 : Math.PI).setPosition(0, 0, side * (d / 2 + 0.0008)))
        }
      } else {
        // open tray with its contents under a clear lid: the picture lies on top
        const u = 0.42,
          v = [-1, 1],
          body = S(o.color ?? 0x23262a, 0.45)
        b.box(body, 0, h * 0.36, 0, w, h * 0.72, d, 0.006)
        b.box(body, 0, h * 0.75, 0, w + 0.008, 0.004, d + 0.008, 0.0012)
        const g = new THREE.PlaneGeometry(1, 1, 8, 6),
          p = g.attributes.position
        for (let i = 0; i < p.count; i++) {
          const [px, py] = [p.getX(i), p.getY(i)],
            rise = Math.min(1, (0.5 - Math.abs(px)) * 8) * Math.min(1, (0.5 - Math.abs(py)) * 8)
          p.setXYZ(i, px * w * 0.97, h * 0.8 + rise * h * 0.18 * (0.8 + 0.4 * Math.sin(px * 17 + py * 11)), -py * d * 0.96)
        }
        g.computeVertexNormals()
        b.geo(print(c, 0.3), g)
        for (const e of v) b.box(S(0xc9ccca, 0.2), 0, h * (0.76 + u * 0.1), (e * d) / 2, w * 0.98, h * 0.07, 0.002, 0)
      }
    },
    -(o.lean ?? 0),
  )
}

export interface Item extends Look {
  form: Form
  pic: string | HTMLCanvasElement
  /** How many side by side; default 2 to 4. */
  n?: number
  /** How many on top of each other (cartons, cans, trays). */
  high?: number
}
/**
 * Fills one shelf from x0 to x1 the way staff do: equal things side by side and one behind the other, front edges in line.
 * y = top of the shelf, z = its front edge, depth = how far back it is filled. `clear` = free height up to the next shelf: nothing may be taller.
 * Returns how many different things found room. Give 5 or more kinds for each metre, as in the photograph.
 */
export function stock(b: Builder, items: Item[], at: { x0: number; x1: number; y: number; z: number; depth: number; clear?: number; rows?: number }) {
  let x = at.x0 + 0.006,
    k = 0,
    misses = 0
  const used = new Set<Item>()
  if (!items.length) throw new Error('stock(): no items')
  while (misses < items.length) {
    const i = items[k++ % items.length],
      [w, h, d] = [i.w ?? SIZES[i.form][0], i.h ?? SIZES[i.form][1], i.d ?? SIZES[i.form][2]],
      gap = i.form === 'bag' ? -0.006 : 0.004,
      step = w + gap
    if (at.clear && h > at.clear) throw new Error(`stock(): "${typeof i.pic === 'string' ? i.pic : i.form}" is ${h} m high, but only ${at.clear} m are free under the next shelf`)
    const room = Math.floor((at.x1 - x + 0.002) / step)
    if (room < 1) {
      misses++
      continue
    }
    misses = 0
    used.add(i)
    const n = Math.min(room, i.n ?? 2 + Math.floor(b.rand() * 3)),
      deep = Math.max(1, Math.min(at.rows ?? 2, Math.floor(at.depth / (d + 0.006)))), // what stands further back is not seen
      high = Math.max(1, Math.min(i.high ?? (i.form === 'tray' ? 2 : 1), at.clear ? Math.floor(at.clear / h) : 9))
    for (let a = 0; a < n; a++)
      for (let q = 0; q < deep; q++)
        for (let s = 0; s < high; s++) {
          if (!q && !s && b.rand() < 0.03) break // one was just sold
          goods(b, i.form, i.pic, x + step * (a + 0.5), at.y + s * h, at.z - d / 2 - 0.008 - q * (d + 0.006) - b.rand() * 0.006, (b.rand() - 0.5) * 0.07, i)
        }
    x += step * n + 0.006
  }
  return used.size
}
