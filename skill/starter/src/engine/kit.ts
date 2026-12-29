// Geometry builder: parts are written straight into per-material buckets, in world space.
import * as THREE from 'three'
import type { Fixture } from '../config'
import { rng } from './state'

export type Kind = 'paint' | 'print' | 'floor' | 'tactile' | 'walltile' | 'concrete' | 'bed' | 'brushed' | 'glass' | 'interior' | 'scan' | 'water' | 'decal'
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
  scan?: string // kind 'scan': id of a downloaded texture
  scale?: number // kind 'scan': 1 = real size
  lift?: number // kind 'scan': brighter than the scan itself
  grain?: number // kind 'scan': its pattern so many times stronger, for scans one would not see
  mean?: number[] // kind 'scan': its middle colour (linear), needed for grain
  floor?: boolean // kind 'scan': a walked-on floor with reflections
  cut?: boolean // the picture has holes (leaves)
  model?: boolean // part of a downloaded model
  made?: boolean // part of a model made with npm run cad
  sky?: boolean
  stain?: boolean // kind 'glass': coloured glass that also colours the light behind it
  joint?: { w: number; h: number; gap: number; shift?: number; color: number; tones?: [number, number, number][] } // kind 'scan': joints cut into a surface without joints
  water?: { level: number; depth: number; ripple: number; murk?: number; puddle?: boolean }
  wear?: 'scuff' | 'streak' | 'rust' | 'stain' // kind 'decal'
  strength?: number // kind 'decal'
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
  room: string
  pos: number[]
  nor: number[]
  uv: number[]
  col: number[]
  gain: number[]
  idx: number[]
  /** place of each corner in the light picture, see lightmap.ts */
  lm?: number[]
  /** owner of each geo() call, from this index on: read by npm run judge */
  own: [number, string][]
  calls: Map<string, number>
}
/** The same small thing at many places. */
export interface Swarm {
  name: string
  b: Builder
  at: THREE.Matrix4[]
  far: number
  room: string
  own: string
}
export interface AreaLight {
  c: THREE.Vector3
  u: THREE.Vector3
  v: THREE.Vector3
  n: THREE.Vector3
  rad: number[]
  fixture: Fixture
  /** 0 = shines to all sides of its face, 3 = a spot of about 65 degrees, 10 = a narrow one */
  beam?: number
  /** a glowing ball: shines all round, u and v are its radius */
  ball?: boolean
}

const _m = new THREE.Matrix4(),
  _n = new THREE.Matrix3(),
  _v = new THREE.Vector3(),
  _c = new THREE.Color()
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }

/** The studio (npm run studio): only the object with this name is built, at the place `to`. Everything else is left out. */
export const studio = { only: '', on: false, to: new THREE.Matrix4(), first: null as THREE.Matrix4 | null, kept: 0, leaves: false, share: 0 }
/** Things of src/layout.ts replace things of the same name that the scene still builds itself: those are left out, only their lamps go on shining. */
export const plan = { titles: [] as string[], names: new Set<string>(), placing: false, mute: false, old: new Set<string>() }

// materials chosen with npm run materials: 'name of the thing|#colour' -> a scan that takes the place of plain paint
interface Skin { grain?: number; mean?: number[]; scan?: string; tint?: string; lift?: number; scale?: number; art?: string; glow?: number; rough?: number; metal?: number }
/** pictures made with npm run paint, filled by loadAssets */
export const arts = new Map<string, HTMLCanvasElement>()
const SKINS = (Object.values(import.meta.glob('../skins.json', { eager: true, import: 'default' }))[0] ?? {}) as Record<string, Skin>
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(-7).slice(i, i + 2), 16)),
  skinOf = new Map<string, Skin | null>()
/** A colour that was changed a little in the code keeps its material: the nearest one of the same thing counts. */
function skin(name: string) {
  let s = skinOf.get(name)
  if (s === undefined) {
    const own = name.slice(0, name.lastIndexOf('|') + 1),
      far = (k: string) => Math.max(...rgb(k).map((v, i) => Math.abs(v - rgb(name)[i]))),
      near = Object.keys(SKINS).filter((k) => k.startsWith(own) && far(k) <= 40).sort((a, b) => far(a) - far(b))[0]
    skinOf.set(name, (s = SKINS[name] ?? (near ? SKINS[near] : null)))
  }
  return s
}
/** Lays one picture upright on the large faces of a board, never mirrored; its narrow sides get the edge of the picture. */
function picture(g: THREE.BufferGeometry, m: THREE.Matrix4) {
  const f = g.index ? g.toNonIndexed() : g.clone(),
    box = new THREE.Box3().setFromBufferAttribute(f.attributes.position as THREE.BufferAttribute),
    s = box.getSize(new THREE.Vector3()).toArray(),
    thin = s.indexOf(Math.min(...s)),
    // the axis that points up when the board stands at its place
    up = [0, 1, 2].filter((k) => k !== thin).sort((a, b) => Math.abs(m.elements[b * 4 + 1]) * s[b] - Math.abs(m.elements[a * 4 + 1]) * s[a])[0],
    side = 3 - thin - up,
    sign = m.elements[up * 4 + 1] < 0 ? -1 : 1,
    p = f.attributes.position,
    uv = new Float32Array(p.count * 2),
    lo = box.min.toArray()
  if (!f.attributes.normal) f.computeVertexNormals()
  const n = f.attributes.normal,
    order = (thin + 1) % 3 === side ? 1 : -1 // side x up points along +thin or -thin
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)], face = [n.getX(i), n.getY(i), n.getZ(i)][thin] < 0 ? -1 : 1
    let u = (q[side] - lo[side]) / (s[side] || 1), v = (q[up] - lo[up]) / (s[up] || 1)
    if (order * face * sign < 0) u = 1 - u
    if (sign < 0) v = 1 - v
    uv.set([u, v], i * 2)
  }
  f.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return f
}
const _b3 = new THREE.Box3()
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3()
function areaOf(g: THREE.BufferGeometry, m: THREE.Matrix4) {
  const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, at = (i: number) => (ix ? ix.getX(i) : i)
  const sum = { area: 0, up: 0, down: 0, side: 0 }
  for (let i = 0; i < n; i += 3) {
    _a.fromBufferAttribute(p, at(i)).applyMatrix4(m)
    _b.fromBufferAttribute(p, at(i + 1)).applyMatrix4(m).sub(_a)
    _d.fromBufferAttribute(p, at(i + 2)).applyMatrix4(m).sub(_a)
    const v = _b.cross(_d),
      s = v.length() / 2
    sum.area += s
    sum[Math.abs(v.y) < s * 1.4 ? 'side' : v.y > 0 ? 'up' : 'down'] += s
  }
  return sum
}

export class Builder {
  /** plain painted surfaces that could have a real material: 'name|#colour' -> m2. Read by npm run materials. */
  painted = new Map<string, { area: number; up: number; down: number; side: number }>()
  /** width and height of the largest upright piece of each painted surface */
  boards = new Map<string, number[]>()
  private paint(name: string, v: { area: number; up: number; down: number; side: number }, times = 1) {
    const o = this.painted.get(name) ?? { area: 0, up: 0, down: 0, side: 0 }
    for (const k of ['area', 'up', 'down', 'side'] as const) o[k] += v[k] * times
    this.painted.set(name, o)
  }
  private get title() {
    return this.owner.startsWith('#') ? (plan.titles[+this.owner.slice(1)] ?? this.owner) : this.owner || 'the building'
  }
  buckets = new Map<string, Bucket>()
  lights: AreaLight[] = []
  rand = rng(20260)
  /** One record per part, read by `npm run walkaround`. */
  parts: { c: THREE.Vector3; r: number; color: number; print: number }[] = []
  swarms: Swarm[] = []
  private inRoom = ''
  /** what is being built now: '#3' = line 3 of LAYOUT, else the name of an object */
  owner = ''
  /** Everything built inside fn belongs to this room and is not drawn while nobody can see into it: see ROOMS in config.ts. */
  room(name: string, fn: () => void) {
    const was = this.inRoom
    this.inRoom = studio.only ? '' : name
    fn()
    this.inRoom = was
  }
  /**
   * Hundreds or thousands of the same small thing (leaves, screws, pebbles, cups). make builds one, standing at 0, 0, 0; it is drawn at all places.
   * far: not drawn beyond this distance in metres (default: where it becomes smaller than about two pixels).
   */
  many(name: string, places: { x: number; y: number; z: number; ry?: number; rx?: number; rz?: number; size?: number }[], make: (b: Builder) => void, far?: number) {
    if (!places.length || plan.mute || (studio.only && !studio.on)) return
    const b = new Builder()
    b.owner = this.owner || name
    make(b)
    for (const [k, v] of b.painted) this.paint(k, v, places.length)
    const at = places.map((p) =>
      new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'YXZ'))
        .scale(new THREE.Vector3().setScalar(p.size ?? 1))
        .setPosition(p.x, p.y, p.z)
        .premultiply(this.top),
    )
    const box = new THREE.Box3()
    for (const k of b.buckets.values()) for (let i = 0; i < k.pos.length; i += 3) box.expandByPoint(_v.set(k.pos[i], k.pos[i + 1], k.pos[i + 2]))
    const size = box.getSize(new THREE.Vector3()).length()
    this.swarms.push({ name, b, at, far: far ?? Math.max(6, size * 400), room: this.inRoom, own: this.owner })
    const c = new THREE.Vector3()
    for (const m of at) {
      for (const p of b.parts) this.parts.push({ ...p, c: p.c.clone().applyMatrix4(m) })
      this.openBox?.expandByPoint(c.setFromMatrixPosition(m))
    }
  }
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

  /** Named objects, photographed one by one by `npm run objects`. */
  objects: { name: string; box: THREE.Box3; front: THREE.Vector3; parts: number; prints: number; colours: number; models: number; mean: number[] }[] = []
  private placed = 0
  private openBox: THREE.Box3 | null = null
  /**
   * Same as at(), and gives the object a name. Build it with its front to +z and its foot at y = 0.
   * Wrap every piece of equipment in this, so that it gets its own photograph.
   */
  object(name: string, x: number, y: number, z: number, ry: number, fn: () => void) {
    if (!studio.only && !plan.placing && !plan.mute && plan.names.has(name)) {
      plan.mute = true
      plan.old.add(name)
      this.at(x, y, z, ry, fn)
      plan.mute = false
      return
    }
    if (plan.mute) return this.at(x, y, z, ry, fn)
    if (studio.only && !studio.on) {
      const at = this.top.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z))
      if (name !== studio.only) return this.at(x, y, z, ry, fn) // it may contain the one we look for
      // the first one, and what belongs to it (the second leaf of a door); not the other copies
      studio.first ??= at.clone().invert()
      const beside = studio.first.clone().multiply(at),
        d = new THREE.Vector3().setFromMatrixPosition(beside).length()
      if (d > 0.001 && (d > 2.5 || !studio.leaves)) return
      studio.on = true
      this.stack.push(studio.to.clone().multiply(beside))
      this.object(name, 0, 0, 0, 0, fn)
      this.stack.pop()
      studio.on = false
      studio.kept++
      return
    }
    const outer = this.openBox,
      start = this.parts.length,
      box = (this.openBox = new THREE.Box3()),
      before = this.placed,
      was = this.owner
    this.owner ||= name
    this.at(x, y, z, ry, fn)
    this.owner = was
    const mine = this.parts.slice(start),
      front = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)).transformDirection(this.top)
    this.objects.push({
      name,
      box,
      front,
      parts: mine.length,
      prints: new Set(mine.filter((p) => p.print).map((p) => p.print)).size,
      colours: new Set(mine.map((p) => p.color)).size,
      models: this.placed - before,
      mean: [16, 8, 0].map((s) => mine.reduce((a, p) => a + ((p.color >> s) & 255) * p.r ** 2, 0) / (mine.reduce((a, p) => a + p.r ** 2, 0) || 1)),
    })
    this.openBox = outer
    if (outer) outer.union(box)
  }

  geo(s: Surf, g: THREE.BufferGeometry, m?: THREE.Matrix4) {
    if (plan.mute || (studio.only && !studio.on)) return
    if (s.kind === 'paint' && !(s.gain > 0) && s.metal < 0.5 && !(s.model && !s.made)) {
      const name = `${this.title}|#${s.color.toString(16).padStart(6, '0')}`,
        k = skin(name)
      this.paint(name, areaOf(g, m ? _m.multiplyMatrices(this.top, m) : this.top))
      if (!g.boundingBox) g.computeBoundingBox()
      const d = _b3.copy(g.boundingBox!).applyMatrix4(m ? _m.multiplyMatrices(this.top, m) : this.top).getSize(_v),
        wide = Math.hypot(d.x, d.z),
        o = this.boards.get(name)
      if (!o || wide * d.y > o[0] * o[1]) this.boards.set(name, [wide, d.y])
      const pic = k?.art ? arts.get(k.art) : undefined
      if (pic) {
        g = picture(g, m ? _m.multiplyMatrices(this.top, m) : this.top)
        s = print(pic, 0.35, k!.glow ?? 0, 'sign')
      } else if (k?.scan) s = S(parseInt(k.tint!.slice(1), 16), s.rough, 0, { kind: 'scan', floor: s.floor, scan: k.scan, scale: k.scale ?? 1, lift: k.lift, grain: k.grain, mean: k.mean, joint: s.joint })
      else if (k?.rough !== undefined) s = { ...s, rough: k.rough, metal: k.metal ?? 0, color: k.metal !== undefined ? s.color : new THREE.Color(s.color).multiplyScalar(0.35).getHex() }
    }
    const bake = s.kind === 'print' || s.kind === 'interior' ? (s.canvas ? idOf(s.canvas) : 0) : 0
    const key = [
      s.kind,
      s.fixture ?? '',
      s.gain > 0 ? 'e' + (s.nee ? 'n' : '') : '',
      s.kind === 'print' || s.kind === 'brushed' ? s.rough + '/' + s.metal : '',
      bake,
      s.opacity ?? '',
      s.scan ? s.scan + s.scale + (s.floor ? 'f' : '') + (s.grain ?? '') : '',
      s.cut ? 'cut' : '',
      s.stain ? 'stain' : '',
      s.joint ? JSON.stringify(s.joint) : '',
      s.water ? JSON.stringify(s.water) : '',
      s.wear ? s.wear + s.strength : '',
      this.inRoom ? 'room:' + this.inRoom : '',
    ].join('|')
    let b = this.buckets.get(key)
    if (!b) this.buckets.set(key, (b = { key, surf: s, room: this.inRoom, pos: [], nor: [], uv: [], col: [], gain: [], idx: [], own: [], calls: new Map() }))
    if (b.own.at(-1)?.[1] !== this.owner) b.own.push([b.idx.length, this.owner])
    b.calls.set(this.owner, (b.calls.get(this.owner) ?? 0) + (s.model ? Math.min(24, Math.max(1, Math.round((g.index ? g.index.count : g.attributes.position.count) / 900))) : 1))
    g = splitLong(g)
    const w = m ? _m.multiplyMatrices(this.top, m) : _m.copy(this.top)
    _n.getNormalMatrix(w)
    if (!g.boundingSphere) g.computeBoundingSphere()
    // a downloaded model is one mesh but many real parts: count it by its triangles
    const pieces = s.model ? Math.min(24, Math.max(1, Math.round((g.index ? g.index.count : g.attributes.position.count) / 900))) : 1
    if (s.model) this.placed++
    for (let i = 0; i < pieces; i++)
      this.parts.push({
        c: g.boundingSphere!.center.clone().applyMatrix4(w),
        r: g.boundingSphere!.radius,
        color: s.color,
        print: s.canvas && !s.model ? idOf(s.canvas) : 0,
      })
    if (!g.attributes.normal) g.computeVertexNormals()
    const p = g.attributes.position,
      n = g.attributes.normal,
      uv = g.attributes.uv,
      base = b.pos.length / 3
    _c.setHex(s.color).multiplyScalar(s.lift ?? 1)
    // every door and board is cut from another place of the wood; floors, walls and stone go on without a break
    const cut = s.kind === 'scan' && !s.floor && !s.joint && /wood|oak|veneer|walnut|plank|timber|pine|beech|birch|ash|teak/i.test(s.scan!) && g.boundingSphere!.radius < 1.6,
      own = cut ? 0.05 + 0.95 * Math.abs((Math.sin(w.elements[12] * 127.1 + w.elements[13] * 311.7 + w.elements[14] * 74.7) * 43758.547) % 1) : 0
    const mapped = s.kind === 'print' || s.kind === 'brushed' || s.kind === 'decal' || s.kind === 'water'
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(w)
      b.pos.push(_v.x, _v.y, _v.z)
      this.openBox?.expandByPoint(_v)
      _v.fromBufferAttribute(n, i).applyMatrix3(_n).normalize()
      b.nor.push(_v.x, _v.y, _v.z)
      if (mapped) b.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0)
      else if (s.kind === 'scan') b.uv.push(own, 0)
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
  /** Windows of the room `indoors`: the bake aims at them. c = middle, u and v = half sides, n = into the room. */
  portals: { c: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; n: THREE.Vector3 }[] = []
  indoors = new THREE.Box3()
  light(c: number[], u: number[], v: number[], n: number[], rad: number[], fixture: Fixture, o: { beam?: number; ball?: boolean } = {}) {
    if (studio.only) return
    const V = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2])
    this.lights.push({
      c: V(c).applyMatrix4(this.top),
      u: V(u).transformDirection(this.top).multiplyScalar(V(u).length()),
      v: V(v).transformDirection(this.top).multiplyScalar(V(v).length()),
      n: V(n).transformDirection(this.top),
      rad,
      fixture,
      ...o,
    })
  }
}

/** Bisects edges over 12 m. A 110 m by 2 cm triangle interpolates depth so badly that stray pixels show through walls. */
function splitLong(g: THREE.BufferGeometry, L = 12): THREE.BufferGeometry {
  g.computeBoundingBox()
  const s = g.boundingBox!.getSize(new THREE.Vector3())
  if (!Number.isFinite(s.x + s.y + s.z)) throw new Error('a shape has a point that is not a number (NaN): a size or place is missing or undefined')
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
