// Geometry builder: parts are written straight into per-material buckets, in world space.
import * as THREE from 'three'
import { rng, type Fixture } from './config'

export type Kind = 'paint' | 'print' | 'floor' | 'tactile' | 'walltile' | 'concrete' | 'bed' | 'brushed' | 'glass' | 'interior'
export interface Surf {
  kind: Kind
  color: number
  rough: number
  metal: number
  gain: number // emissive radiance; 0 = not emissive
  fixture?: Fixture // lighting group the emission belongs to
  nee?: boolean // emission is sampled explicitly by the baker (area light)
  canvas?: HTMLCanvasElement
  opacity?: number
}
export const S = (color: number, rough = 0.5, metal = 0, o: Partial<Surf> = {}): Surf => ({
  kind: 'paint',
  color,
  rough,
  metal,
  gain: 0,
  ...o,
})
export const print = (canvas: HTMLCanvasElement, rough = 0.45, gain = 0, fixture?: Fixture, kind: Kind = 'print'): Surf => ({
  kind,
  color: 0xffffff,
  rough,
  metal: 0,
  gain,
  fixture,
  canvas,
})

export interface Bucket {
  key: string
  surf: Surf
  pos: number[]
  nor: number[]
  uv: number[]
  col: number[]
  gain: number[]
  idx: number[]
}
export interface AreaLight {
  c: THREE.Vector3
  u: THREE.Vector3
  v: THREE.Vector3
  n: THREE.Vector3
  rad: number[]
  fixture: Fixture
}

const _m = new THREE.Matrix4(),
  _n = new THREE.Matrix3(),
  _v = new THREE.Vector3(),
  _c = new THREE.Color()
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }

export class Builder {
  buckets = new Map<string, Bucket>()
  lights: AreaLight[] = []
  rand = rng(20260)
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]
  get top() {
    return this.stack[this.stack.length - 1]
  }

  /** Runs `fn` with a local frame at (x, y, z), rotated about y. */
  at(x: number, y: number, z: number, ry: number, fn: () => void, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z)
    this.stack.push(this.top.clone().multiply(m))
    fn()
    this.stack.pop()
  }

  geo(s: Surf, g: THREE.BufferGeometry, m?: THREE.Matrix4) {
    const bake = s.kind === 'print' || s.kind === 'interior' ? (s.canvas ? idOf(s.canvas) : 0) : 0
    const key = [
      s.kind,
      s.fixture ?? '',
      s.gain > 0 ? 'e' + (s.nee ? 'n' : '') : '',
      s.kind === 'print' || s.kind === 'brushed' ? s.rough + '/' + s.metal : '',
      bake,
      s.opacity ?? '',
    ].join('|')
    let b = this.buckets.get(key)
    if (!b) this.buckets.set(key, (b = { key, surf: s, pos: [], nor: [], uv: [], col: [], gain: [], idx: [] }))
    g = splitLong(g)
    const w = m ? _m.multiplyMatrices(this.top, m) : _m.copy(this.top)
    _n.getNormalMatrix(w)
    if (!g.attributes.normal) g.computeVertexNormals()
    const p = g.attributes.position,
      n = g.attributes.normal,
      uv = g.attributes.uv,
      base = b.pos.length / 3
    _c.setHex(s.color)
    const mapped = s.kind === 'print' || s.kind === 'brushed'
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(w)
      b.pos.push(_v.x, _v.y, _v.z)
      _v.fromBufferAttribute(n, i).applyMatrix3(_n).normalize()
      b.nor.push(_v.x, _v.y, _v.z)
      if (mapped) b.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0)
      else b.uv.push(s.rough, s.metal)
      b.col.push(_c.r, _c.g, _c.b)
      b.gain.push(s.gain)
    }
    const flip = w.determinant() < 0
    const ix = g.index,
      count = ix ? ix.count : p.count
    for (let i = 0; i < count; i += 3) {
      const a = ix ? ix.getX(i) : i,
        c = ix ? ix.getX(i + 1) : i + 1,
        d = ix ? ix.getX(i + 2) : i + 2
      if (flip) b.idx.push(base + a, base + d, base + c)
      else b.idx.push(base + a, base + c, base + d)
    }
  }

  /** Box with softened arrises (3 mm default): real edges catch light, CG edges don't. */
  box(s: Surf, x: number, y: number, z: number, w: number, h: number, d: number, bevel = 0.003) {
    const r = Math.min(bevel, w / 3, h / 3, d / 3)
    this.geo(s, r > 0.0004 ? chamferBox(w, h, d, r) : new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().setPosition(x, y, z))
  }
  /** Box given by its extents. */
  span(s: Surf, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, bevel = 0.003) {
    this.box(s, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), bevel)
  }
  rod(s: Surf, a: number[], b: number[], r: number, seg = 10, r2 = r, open = false) {
    const p = new THREE.Vector3(...(a as [number, number, number])),
      q = new THREE.Vector3(...(b as [number, number, number]))
    const d = q.clone().sub(p),
      len = d.length()
    const m = new THREE.Matrix4()
      .makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(AX.y, d.normalize()))
      .setPosition(p.add(q).multiplyScalar(0.5))
    this.geo(s, new THREE.CylinderGeometry(r2, r, len, seg, 1, open), m)
  }
  /** Round tube through points (smoothed with a CatmullRom curve). */
  tube(s: Surf, pts: number[][], r: number, steps = pts.length * 8, seg = 10, tension = 0.5, closed = false) {
    const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      closed,
      'centripetal',
      tension,
    )
    this.geo(s, new THREE.TubeGeometry(curve, steps, r, seg, closed))
    if (!closed)
      for (const [t, k] of [
        [0, -1],
        [1, 1],
      ]) {
        const c = curve.getPointAt(t),
          dir = curve.getTangentAt(t).multiplyScalar(k)
        this.geo(
          s,
          new THREE.CircleGeometry(r, seg),
          new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(AX.z, dir)).setPosition(c),
        )
      }
  }
  /** Extrudes a (z, y) outline along x from x0 to x1. */
  profileZY(s: Surf, shape: THREE.Shape, x0: number, x1: number, bevel = 0) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: x1 - x0 - bevel * 2,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelOffset: -bevel,
      bevelSegments: 1,
      curveSegments: 14,
    })
    // shape x -> world z, shape y -> world y, depth -> world x (orientation-reversing, handled by determinant)
    this.geo(s, g, new THREE.Matrix4().set(0, 0, 1, x0 + bevel, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1))
  }
  /** Extrudes an (x, y) outline along z from z0 to z1. */
  profileXY(s: Surf, shape: THREE.Shape, z0: number, z1: number, curveSegments = 14) {
    this.geo(
      s,
      new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, curveSegments }),
      new THREE.Matrix4().setPosition(0, 0, z0),
    )
  }
  /** Flat panel facing +z in the local frame rotated by ry. */
  panel(s: Surf, x: number, y: number, z: number, w: number, h: number, ry = 0, rx = 0) {
    this.geo(
      s,
      new THREE.PlaneGeometry(w, h),
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z),
    )
  }
  disc(s: Surf, x: number, y: number, z: number, r: number, ry = 0, rx = 0, seg = 40) {
    this.geo(
      s,
      new THREE.CircleGeometry(r, seg),
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z),
    )
  }
  /** Hex-head fixing whose axis points along the given unit direction. */
  bolt(s: Surf, x: number, y: number, z: number, r = 0.009, h = 0.007, dir: number[] = [0, 1, 0]) {
    this.rod(s, [x, y, z], [x + dir[0] * h, y + dir[1] * h, z + dir[2] * h], r, 6)
  }
  /** Registers an emitter for next-event estimation: rectangle centre, half-extent vectors, facing. */
  light(c: number[], u: number[], v: number[], n: number[], rad: number[], fixture: Fixture) {
    const V = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2])
    this.lights.push({
      c: V(c).applyMatrix4(this.top),
      u: V(u).transformDirection(this.top).multiplyScalar(V(u).length()),
      v: V(v).transformDirection(this.top).multiplyScalar(V(v).length()),
      n: V(n).transformDirection(this.top),
      rad,
      fixture,
    })
  }
}

/** Bisects edges over 12 m. A 110 m by 2 cm triangle interpolates depth so badly that stray pixels show through walls. */
function splitLong(g: THREE.BufferGeometry, L = 12): THREE.BufferGeometry {
  g.computeBoundingBox()
  const s = g.boundingBox!.getSize(new THREE.Vector3())
  if (Math.max(s.x, s.y, s.z) <= L) return g
  if (!g.attributes.normal) g.computeVertexNormals()
  const at = ['position', 'normal', 'uv']
      .filter((k) => g.attributes[k])
      .map((k) => ({ k, n: g.attributes[k].itemSize, a: Array.from(g.attributes[k].array as Float32Array) })),
    P = at[0].a
  const q = g.index ? Array.from(g.index.array) : P.slice(0, P.length / 3).map((_, i) => i),
    out: number[] = [],
    mid = new Map<string, number>()
  const len = (a: number, b: number) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2])
  while (q.length) {
    const c = q.pop()!,
      b = q.pop()!,
      a = q.pop()!,
      l = [len(a, b), len(b, c), len(c, a)],
      m = Math.max(...l)
    if (m <= L) {
      out.push(a, b, c)
      continue
    }
    const [u, v, w] = l[0] === m ? [a, b, c] : l[1] === m ? [b, c, a] : [c, a, b],
      key = u < v ? `${u},${v}` : `${v},${u}`
    let k = mid.get(key)
    if (k === undefined) {
      k = P.length / 3
      mid.set(key, k)
      for (const t of at) for (let i = 0; i < t.n; i++) t.a.push((t.a[u * t.n + i] + t.a[v * t.n + i]) / 2)
    }
    q.push(u, k, w, k, v, w)
  }
  const r = new THREE.BufferGeometry()
  for (const t of at) r.setAttribute(t.k, new THREE.Float32BufferAttribute(t.a, t.n))
  r.setIndex(out)
  return r
}

const ids = new WeakMap<object, number>()
let next = 1
function idOf(o: object) {
  let i = ids.get(o)
  if (!i) ids.set(o, (i = next++))
  return i
}

function chamferBox(w: number, h: number, d: number, r: number) {
  const H = [w / 2, h / 2, d / 2],
    pos: number[] = [],
    nor: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  // one vertex per (corner, face): index = corner * 3 + axis
  for (let c = 0; c < 8; c++)
    for (let a = 0; a < 3; a++) {
      const sg = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1]
      const p = sg.map((s, k) => s * (H[k] - (k === a ? 0 : r)))
      pos.push(...p)
      nor.push(...sg.map((s, k) => (k === a ? s : 0)))
      const [i, j] = a === 0 ? [2, 1] : a === 1 ? [0, 2] : [0, 1]
      uv.push(p[i] / (2 * H[i]) + 0.5, p[j] / (2 * H[j]) + 0.5)
    }
  const P = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])
  const tri = (a: number, b: number, c: number) => {
    const A = P(a),
      n = P(b).sub(A).cross(P(c).sub(A))
    if (n.dot(A.add(P(b)).add(P(c))) > 0) idx.push(a, b, c)
    else idx.push(a, c, b)
  }
  const quad = (a: number, b: number, c: number, e: number) => {
    tri(a, b, c)
    tri(a, c, e)
  }
  for (let a = 0; a < 3; a++) {
    const i = 1 << ((a + 1) % 3),
      j = 1 << ((a + 2) % 3),
      k = 1 << a
    for (const s of [0, k]) quad(s * 3 + a, (s | i) * 3 + a, (s | i | j) * 3 + a, (s | j) * 3 + a)
    // edges parallel to axis a
    const b1 = (a + 1) % 3,
      b2 = (a + 2) % 3
    for (const q of [0, i, j, i | j]) quad(q * 3 + b1, (q | k) * 3 + b1, (q | k) * 3 + b2, q * 3 + b2)
  }
  for (let c = 0; c < 8; c++) tri(c * 3, c * 3 + 1, c * 3 + 2)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

/** Rounded rectangle outline centred on (cx, cy). */
export function roundRect(
  w: number,
  h: number,
  r: number,
  cx = 0,
  cy = 0,
  T: typeof THREE.Shape | typeof THREE.Path = THREE.Shape,
) {
  const s = new T(),
    x = cx - w / 2,
    y = cy - h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false)
  s.lineTo(x + w, y + h - r)
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false)
  s.lineTo(x + r, y + h)
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(x, y + r)
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false)
  return s as THREE.Shape
}
export const poly = (pts: number[][]) => new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])))
