// Exact shapes from formulas for npm run cad. Under it works a real CAD kernel (OpenCASCADE, the one in FreeCAD, through replicad): curves stay curves until the last step.
// Everything in METRES and in the directions of the room: x to the right, y UP, z towards you. Shapes stand with their foot at y = 0, in the middle of x and z.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import * as R from 'replicad'
const need = createRequire(import.meta.url),
  oc = need.resolve('replicad-opencascadejs/wasm'),
  start = (await import('replicad-opencascadejs')).default
R.setOC(await start({ wasmBinary: readFileSync(oc) }))

const mm = 1000, // the kernel counts in millimetres, z up: (x, y, z) here is (x, -z, y) there
  P = ([x, y, z]) => [x * mm, -z * mm, y * mm],
  AXIS = { x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] }
export const notes = [] // what had to be made simpler
class Shape {
  constructor(s) {
    this.s = s
  }
  at(x = 0, y = 0, z = 0) {
    return new Shape(this.s.clone().translate(P([x, y, z])))
  }
  /** turn about 'x', 'y' or 'z' through the origin, in degrees */
  turn(axis, deg) {
    return new Shape(this.s.clone().rotate(deg, [0, 0, 0], AXIS[axis]))
  }
  size(k) {
    return new Shape(this.s.clone().scale(k, [0, 0, 0]))
  }
  /** this without the others */
  cut(...o) {
    return new Shape(o.flat().reduce((s, q) => s.cut(q.s.clone()), this.s.clone()))
  }
  /** this and the others as one piece */
  join(...o) {
    return new Shape(o.flat().reduce((s, q) => s.fuse(q.s.clone()), this.s.clone()))
  }
  /** only what both have */
  both(o) {
    return new Shape(this.s.clone().intersect(o.s.clone()))
  }
  /** round-over of radius r. where: 'all', 'top', 'bottom', 'upright'. Too large a radius is made smaller by itself. */
  round(r, where = 'all') {
    return this.#edges('fillet', r, where)
  }
  /** the same as a flat slope */
  bevel(r, where = 'all') {
    return this.#edges('chamfer', r, where)
  }
  #edges(how, r, where) {
    const [[x0, y0, z0], [x1, y1, z1]] = this.s.boundingBox.bounds,
      pick = { top: (e) => e.inPlane('XY', z1), bottom: (e) => e.inPlane('XY', z0), upright: (e) => e.inDirection('Z') }[where]
    if (where !== 'all' && !pick) throw new Error(`round: where must be 'all', 'top', 'bottom' or 'upright', not '${where}'`)
    const most = Math.min(x1 - x0, y1 - y0, z1 - z0) * 0.49
    if (r * mm > most) notes.push(`a round-over of ${r} m is more than half of the piece, ${(most / mm).toFixed(4)} m was taken`)
    for (let k = Math.min(r * mm, most), i = 0; i < 5; i++, k *= 0.6) {
      try {
        const s = this.s.clone()[how](k, pick)
        if (R.measureVolume(s) > 0) {
          if (i) notes.push(`a round-over of ${r} m does not fit there, ${(k / mm).toFixed(4)} m was taken`)
          return new Shape(s)
        }
      } catch {}
    }
    notes.push(`a round-over of ${r} m (${where}) was left out: the edges are too short for it`)
    return this
  }
  /** hollowed out with this thickness of wall, open at the top (or 'bottom', 'front', 'back') */
  hollow(wall, open = 'top') {
    const [[x0, y0, z0], [x1, y1, z1]] = this.s.boundingBox.bounds,
      f = { top: ['XY', z1], bottom: ['XY', z0], front: ['XZ', -y0], back: ['XZ', -y1] }[open]
    return new Shape(this.s.clone().shell(wall * mm, (q) => q.inPlane(...f)))
  }
}
const solid = (drawing, h, plane = 'XY', from = 0) => new Shape(drawing.sketchOnPlane(plane, from).extrude(h)),
  rect = (w, d, r = 0) => R.drawRoundedRectangle(w * mm, d * mm, Math.min(r, w / 2 - 1e-5, d / 2 - 1e-5) * mm),
  closed = (pts) => {
    const n = pts.length
    let d = R.draw(pts[0].map((v) => v * mm))
    for (let i = 1; i < n; i++) d = d.lineTo(pts[i].map((v) => v * mm))
    return d.close()
  }

export const parts = []
export const cad = {
  /** A piece of the finished thing: name, shape, colour '#rrggbb', { rough: 0..1, metal: 0 or 1, glass: true } */
  part(name, shape, colour = '#cccccc', o = {}) {
    if (!(shape instanceof Shape)) throw new Error(`part '${name}': the second value must be a shape`)
    parts.push({ name, shape: shape.s, colour, ...o })
  },
  chrome: { rough: 0.1, metal: 1 },
  steel: { rough: 0.32, metal: 1 },
  enamel: { rough: 0.12, metal: 0 },
  /** box: width x, height y, depth z. corner = radius of the upright corners, edge = round-over of all other edges */
  block(w, h, d, { corner = 0, edge = 0 } = {}) {
    const s = solid(rect(w, d, corner), h * mm)
    return edge ? s.round(edge, corner ? 'top' : 'all') : s
  },
  /** standing cylinder; top = another radius at the top */
  cyl(r, h, { top = r, edge = 0 } = {}) {
    const s = top === r ? new Shape(R.makeCylinder(r * mm, h * mm)) : cad.turn([[r, 0], [top, h]], { smooth: false })
    return edge ? s.round(edge) : s
  },
  ball: (r) => new Shape(R.makeSphere(r * mm)).at(0, r, 0),
  /** ellipsoid: half width, half height, half depth */
  egg: (a, b, c) => new Shape(R.makeEllipsoid(a * mm, c * mm, b * mm)).at(0, b, 0),
  ring: (R0, r) => new Shape(R.drawCircle(r * mm).translate(R0 * mm, r * mm).sketchOnPlane('XZ').revolve([0, 0, 1])),
  /** turned on a lathe: [radius, height] points from the foot upwards. smooth = one flowing curve through them (bottle, vase, lamp), else straight pieces. wall = hollow like a cup */
  turn(points, { smooth = true, wall = 0 } = {}) {
    const q = points.map(([r, y]) => [r * mm, y * mm]),
      a = q[0],
      z = q.at(-1)
    let d = R.draw([0, a[1]])
    if (a[0] > 1e-6) d = d.lineTo(a)
    if (smooth && q.length > 2) d = d.smoothSplineTo ? q.slice(1).reduce((s, p) => s.smoothSplineTo(p), d) : d
    else for (const p of q.slice(1)) d = d.lineTo(p)
    if (z[0] > 1e-6) d = d.lineTo([0, z[1]])
    const s = new Shape(d.close().sketchOnPlane('XZ').revolve([0, 0, 1]))
    return wall ? s.hollow(wall) : s
  },
  /** a round bar or pipe through points, bends rounded with radius bend. closed = a ring */
  sweep(points, r, { bend = r * 2.5, closed: ring = false, wall = 0 } = {}) {
    const p = points.map(P),
      edges = []
    if (ring) {
      edges.push(R.makeBSplineApproximation(p, { tolerance: 0.05 }))
    } else {
      // straight pieces joined by arcs that touch both: what a pipe bender makes
      const len = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])),
        go = (a, b, t) => a.map((v, i) => v + ((b[i] - v) * t) / len(a, b))
      let from = p[0]
      for (let i = 1; i < p.length - 1; i++) {
        const u = go([0, 0, 0], p[i - 1].map((v, k) => v - p[i][k]), 1),
          v = go([0, 0, 0], p[i + 1].map((q, k) => q - p[i][k]), 1),
          cos = u.reduce((s, q, k) => s + q * v[k], 0)
        if (cos < -0.9999) continue // straight on
        const half = Math.acos(Math.min(1, cos)) / 2,
          t = Math.min((bend * mm) / Math.tan(half), len(p[i], p[i - 1]) * 0.48, len(p[i], p[i + 1]) * 0.48),
          rad = t * Math.tan(half),
          a = go(p[i], p[i - 1], t),
          b = go(p[i], p[i + 1], t),
          m = go([0, 0, 0], u.map((q, k) => q + v[k]), 1).map((q, k) => p[i][k] + q * (rad / Math.sin(half) - rad))
        if (len(from, a) > 1e-4) edges.push(R.makeLine(from, a))
        edges.push(R.makeThreePointArc(a, m, b))
        from = b
      }
      edges.push(R.makeLine(from, p.at(-1)))
    }
    const wire = R.assembleWire(edges),
      tube = (q) => {
        const dir = edges[0].tangentAt(0),
          c = R.assembleWire([R.makeCircle(q * mm, edges[0].startPoint, dir)])
        return new Shape(R.genericSweep(c, wire.clone(), { transitionMode: 'round' }))
      }
    return wall ? tube(r).cut(tube(r - wall)) : tube(r)
  },
  /** a plate of any outline: [x, y] points seen from the front, thickness in z. round = radius of its corners */
  plate(outline, thick, { round = 0 } = {}) {
    const d = round ? closed(outline).fillet(round * mm) : closed(outline)
    return solid(d, thick * mm, 'XZ', (thick * mm) / 2)
  },
  /** an upright body whose plan follows a formula: f(t) for t = 0..1 gives [x, z]. For everything mathematical: ovals, hearts, gears, waves */
  formula: (f, h, points = 72) => {
    const p = Array.from({ length: points }, (_, i) => f(i / points).map((v, k) => v * mm * (k ? -1 : 1)))
    return solid(R.drawPointsInterpolation([...p, p[0]], {}, { closeShape: true }), h * mm)
  },
  /** superellipse, the shape between oval (2) and rectangle (10): good for basins, seats, phones, table tops */
  superoval: (w, d, h, n = 4) => cad.formula((t) => [Math.cos, Math.sin].map((g, i) => { const c = g(t * 2 * Math.PI); return (Math.sign(c) * Math.abs(c) ** (2 / n) * (i ? d : w)) / 2 }), h, 96),
  /** body that changes its plan on the way up: [[height, width, depth, corner], ...] */
  loft(levels, { straight = levels.length < 3 } = {}) {
    const s = levels.map(([y, w, d, r = 0.001]) => rect(w, d, Math.max(r, 0.0005)).sketchOnPlane('XY', y * mm))
    return new Shape(s[0].loftWith(s.slice(1), { ruled: straight }))
  },
  /** THE HOLLOW of a basin, tub, tray or sink, to be cut out of a block: rounded plan, sloping walls, rounded floor. Its opening lies at height y = top */
  bowl(w, d, deep, { corner = Math.min(w, d) * 0.25, slope = 0.12, floor = Math.min(deep * 0.45, 0.06), top = 0 } = {}) {
    const k = 1 - slope,
      up = 0.05, // it reaches above the opening, so that the cut is clean
      g = 1 + ((1 - k) * up) / deep,
      s = cad.loft([[0, w * k, d * k, corner * k], [deep + up, w * g, d * g, corner * g]]).round(floor, 'bottom')
    return s.at(0, top - deep, 0)
  },

  // ---- finished things: call them with real sizes, then add your own parts
  /** a basin, bathtub or sink as one piece: outer size, rim, inside depth */
  vessel({ w, h, d, rim = 0.05, deep = h * 0.8, corner = 0.03, inside, slope = 0.12 }) {
    const iw = w - 2 * rim,
      id = d - 2 * rim
    return cad.block(w, h, d, { corner }).cut(cad.bowl(iw, id, deep, { top: h, slope, ...(inside ? { corner: inside } : {}) })).round(Math.min(rim * 0.25, 0.012), 'top')
  },
  /** a single-lever tap: height, reach of the spout (towards z), radius of the body */
  tap({ h = 0.16, reach = 0.12, r = 0.02 } = {}) {
    cad.part('foot plate', cad.cyl(r * 1.35, 0.006, { edge: 0.002 }), '#d5d9dc', cad.chrome)
    cad.part('body', cad.cyl(r, h * 0.8, { top: r * 0.88, edge: 0.002 }), '#d5d9dc', cad.chrome)
    cad.part('spout', cad.sweep([[0, h * 0.62, 0], [0, h * 0.72, reach * 0.9], [0, h * 0.5, reach]], r * 0.55, { bend: 0.02 }), '#d5d9dc', cad.chrome)
    cad.part('aerator', cad.cyl(r * 0.42, 0.006).at(0, h * 0.5 - 0.006, reach), '#77797b', cad.steel)
    cad.part('lever', cad.block(r * 0.9, 0.008, reach * 0.62, { corner: r * 0.4, edge: 0.0025 }).turn('x', -14).at(0, h * 0.87, reach * 0.18), '#d5d9dc', cad.chrome)
    cad.part('joint', cad.cyl(r * 0.92, h * 0.09, { edge: 0.002 }).at(0, h * 0.8 + 0.001, 0), '#c4c8cb', cad.chrome)
  },
  /** a handle or grab bar: length along x, distance from the wall (its back at z = 0) */
  handle({ length = 0.3, stand = 0.05, r = 0.014, colour = '#d5d9dc', look = cad.chrome } = {}) {
    const x = length / 2 - r * 1.6
    cad.part('bar', cad.sweep([[-x, r * 2, 0], [-x, r * 2, stand], [x, r * 2, stand], [x, r * 2, 0]], r, { bend: Math.min(stand * 0.7, 0.035) }), colour, look)
    for (const s of [-1, 1]) cad.part(s < 0 ? 'plate left' : 'plate right', cad.cyl(r * 1.9, 0.005, { edge: 0.0015 }).turn('x', 90).at(s * x, r * 2, 0), colour, look)
  },
}
/** Meshes for the .glb: metres, y up, one normal for each point. */
export function meshes(fine = 0.25) {
  return parts.map((p) => {
    const m = p.shape.mesh({ tolerance: fine, angularTolerance: 0.22 }),
      v = new Float32Array(m.vertices.length),
      n = new Float32Array(m.vertices.length)
    for (let i = 0; i < v.length; i += 3) {
      v.set([m.vertices[i] / mm, m.vertices[i + 2] / mm, -m.vertices[i + 1] / mm], i)
      const [a, b, c] = [m.normals[i], m.normals[i + 2], -m.normals[i + 1]],
        l = Math.hypot(a, b, c) || 1
      n.set([a / l, b / l, c / l], i)
    }
    return { ...p, v, n, i: new Uint32Array(m.triangles), volume: R.measureVolume(p.shape) / mm ** 3 }
  })
}
