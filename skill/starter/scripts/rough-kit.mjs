// The shapes for rough.mjs: a simple but recognizable model of each thing, used by `npm run panel`. Metres. All coordinates are inside the thing:
// x to the right, z towards you, both 0 in its middle; y = height above its FOOT. The directions are those of the room (a thing on the right wall reaches towards -x).
import { repeat, terraces, bay } from './architecture.mjs'
import * as T from 'three'
export const chrome = { metalness: 0.6, roughness: 0.25 }
export function kit(group) {
  const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.6, side: T.DoubleSide, ...o }),
    put = (g, c, x, y, z, o) => {
      const m = new T.Mesh(g, mat(c, o))
      m.position.set(x, y, z)
      m.castShadow = m.receiveShadow = true
      group.add(m)
      return m
    },
    oval = (w, d, r) => {
      const s = new T.Shape(), x = -w / 2, y = -d / 2
      s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0).absarc(x + w - r, y + d - r, r, 0, Math.PI / 2).absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI).absarc(x + r, y + r, r, Math.PI, 1.5 * Math.PI)
      s.closePath()
      return s
    }
  const k = {
    repeat,
    bay: spec => bay(k.box,spec),
    stadiumStand: spec => terraces(k.box,spec),
    stairFlight: spec => terraces(k.box,spec,false),
    T, group, chrome,
    /** width (x), height (y), depth (z), colour, middle x, height of its underside, middle z, material: {metalness, roughness, emissive, emissiveIntensity, opacity, transparent} */
    box: (w, h, d, c, x = 0, y = 0, z = 0, o) => put(new T.BoxGeometry(w, h, d), c, x, y + h / 2, z, o),
    /** standing cylinder; top = other radius at the top (cone, bucket, lamp shade) */
    cyl: (r, h, c, x = 0, y = 0, z = 0, o, top = r) => put(new T.CylinderGeometry(top, r, h, 28), c, x, y + h / 2, z, o),
    /** round bar between two points: legs, rails, handles, taps */
    bar: (a, b, r, c, o) => {
      const p = new T.Vector3(...a), q = new T.Vector3(...b), m = put(new T.CylinderGeometry(r, r, p.distanceTo(q), 18), c, 0, 0, 0, o)
      m.position.copy(p).add(q).multiplyScalar(0.5)
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.sub(p).normalize())
      return m
    },
    /** soft tube through points: hoses, cables, bent handles */
    tube: (points, r, c, o) => put(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), 60, r, 10), c, 0, 0, 0, o),
    ball: (r, c, x = 0, y = 0, z = 0, o, flat = 1) => {
      const m = put(new T.SphereGeometry(r, 20, 14), c, x, y, z, o)
      m.scale.y = flat
      return m
    },
    /** turned things from [radius, height] points: vases, cups, bowls, bottles, lamps */
    lathe: (points, c, x = 0, y = 0, z = 0, o) => put(new T.LatheGeometry(points.map((p) => new T.Vector2(...p)), 36), c, x, y, z, o),
    /** gathered cloth, hanging: width it takes, height, colour, x, height of its lower edge, z. along 'x' or 'z' */
    cloth: (w, h, c, x = 0, y = 0, z = 0, along = 'x', depth = 0.03) => {
      const g = new T.PlaneGeometry(w, h, 110, 24), p = g.attributes.position, waves = Math.max(3, Math.round(w / 0.05))
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) / w, v = p.getY(i) / h + 0.5
        p.setZ(i, Math.sin(u * waves * 2 * Math.PI + Math.sin(v * 3) * 0.4) * depth * (1 - 0.3 * v))
      }
      g.computeVertexNormals()
      const m = put(g, c, x, y + h / 2, z, { roughness: 0.95 })
      if (along === 'z') m.rotation.y = Math.PI / 2
      return m
    },
    /** open vessel with a rim and rounded inside: bathtub, sink, planter, crate. rim = width of the rim, deep = how deep it is inside */
    vessel: (w, h, d, c, rim = 0.06, deep = h * 0.8, x = 0, y = 0, z = 0, o = { roughness: 0.25 }) => {
      const iw = w - 2 * rim, id = d - 2 * rim, r = Math.min(iw, id) * 0.3, s = new T.Shape([new T.Vector2(-w / 2, -d / 2), new T.Vector2(w / 2, -d / 2), new T.Vector2(w / 2, d / 2), new T.Vector2(-w / 2, d / 2)]), t = Math.min(0.03, h * 0.2)
      s.holes.push(new T.Path(oval(iw, id, r).getPoints(12)))
      put(new T.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }), c, x, y + h - t, z, o).rotation.x = -Math.PI / 2
      for (const q of [-1, 1]) {
        k.box(0.012, h - t, d, c, x + q * (w / 2 - 0.006), y, z, o)
        k.box(w, h - t, 0.012, c, x, y, z + q * (d / 2 - 0.006), o)
      }
      const N = 14, ring = oval(iw, id, r).getSpacedPoints(96), v = [], ix = []
      for (let i = 0; i <= N; i++) {
        const a = i / N, f = 1 - 0.1 * a - 0.14 * a ** 4
        for (const q of ring) v.push(q.x * f, h - deep * Math.sin((a * Math.PI) / 2), -q.y * f)
      }
      const m = ring.length
      for (let i = 0; i < N; i++) for (let j = 0; j < m - 1; j++) ix.push(i * m + j, (i + 1) * m + j, i * m + j + 1, i * m + j + 1, (i + 1) * m + j, (i + 1) * m + j + 1)
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
      g.setIndex(ix)
      g.computeVertexNormals()
      put(g, c, x, y, z, o)
      put(new T.ShapeGeometry(oval(iw * 0.77, id * 0.77, r * 0.76)), c, x, y + h - deep + 0.002, z, o).rotation.x = -Math.PI / 2
    },
    /** leaves of a plant in a space of this size */
    leaves: (w, h, d, c, x = 0, y = 0, z = 0, n = 40) => {
      for (let i = 0; i < n; i++) {
        const a = i * 2.4, q = Math.sqrt(((i * 7) % n) / n) * 0.8, m = put(new T.SphereGeometry(Math.min(w, d) * 0.13, 8, 6), i % 3 ? c : new T.Color(c).multiplyScalar(0.7), x + (Math.cos(a) * q * w) / 2, y + h * (0.12 + 0.78 * (i / n)), z + (Math.sin(a) * q * d) / 2)
        m.scale.set(1, 0.3, 0.6)
        m.rotation.set(Math.sin(a) * 0.7, a, 0)
      }
    },
  }
  return k
}
