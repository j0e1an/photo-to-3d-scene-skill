// The shapes for rough.mjs: a simple but recognizable model of each thing, used by `npm run panel`. Metres. All coordinates are inside the thing:
// x to the right, z towards you, both 0 in its middle; y = height above its FOOT. The directions are those of the room (a thing on the right wall reaches towards -x).
import { repeat, terraces, bay } from './architecture.mjs'
import * as T from 'three'
export const chrome = { metalness: 0.6, roughness: 0.25 }
/** A padded body: rounded all round, and its faces bulge like stuffed cloth. It fills w x h x d exactly. puff 0 = flat faces, 0.3 = full cushion */
function padded(w, h, d, round, puff, N = 12) {
  const g = new T.BoxGeometry(2, 2, 2, N, N, N), p = g.attributes.position, half = [w / 2, h / 2, d / 2], r = Math.max(0.001, Math.min(round, ...half.map((v) => v * 0.98))), sums = new Map()
  // a third of the grid lies in the rounded edge, whatever the size
  const place = (u, a) => { const e = 1 - 4 / N, q = Math.abs(u), i = half[a] - r; return Math.sign(u) * (q <= e ? (q / e) * i : i + ((q - e) / (1 - e)) * r) }
  for (let i = 0; i < p.count; i++) {
    const u = [p.getX(i), p.getY(i), p.getZ(i)], v = u.map(place), inner = v.map((q, a) => Math.max(r - half[a], Math.min(half[a] - r, q))), n = v.map((q, a) => q - inner[a]), l = Math.hypot(...n) || 1,
      s = inner.map((q, a) => q + (n[a] / l) * r)
    // the middle of a face keeps the full size, towards the edges it goes back
    const f = s.map((_, a) => { const [b, c] = [0, 1, 2].filter((k) => k !== a).map((k) => Math.min(1, Math.abs(s[k]) / half[k])); return 1 - puff * (1 - (1 - b ** 4) * (1 - c ** 4)) * (half[a] === Math.min(...half) ? 1 : 0.15) })
    p.setXYZ(i, s[0] * f[0], s[1] * f[1], s[2] * f[2])
  }
  g.computeVertexNormals()
  // one smooth skin over the six sides
  const N3 = g.attributes.normal, key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((q) => Math.round(q * 1e4)).join()
  for (let i = 0; i < p.count; i++) { const k = key(i), s = sums.get(k) ?? [0, 0, 0]; s[0] += N3.getX(i); s[1] += N3.getY(i); s[2] += N3.getZ(i); sums.set(k, s) }
  for (let i = 0; i < p.count; i++) { const s = sums.get(key(i)), l = Math.hypot(...s) || 1; N3.setXYZ(i, s[0] / l, s[1] / l, s[2] / l) }
  g.type = 'PaddedGeometry'
  return g
}
const TURN = { '+z': 0, '+x': Math.PI / 2, '-z': Math.PI, '-x': -Math.PI / 2 }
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
  /** builds in a group whose front looks to +z, then turns the pieces to `face` */
  const facing = (face, build) => {
    if (!(face in TURN)) throw new Error(`face must be '+z', '-z', '+x' or '-x': where its front looks`)
    const g = new T.Group(), m = new T.Matrix4().makeRotationY(TURN[face])
    build(kit(g))
    for (const c of [...g.children]) (c.applyMatrix4(m), group.add(c))
  }
  const k = {
    /** padded block: seat, back, mattress, pouf. x, z = middle, y = underside. round = radius of its edges, puff = how much it bulges (0 to 0.3) */
    soft: (w, h, d, c, x = 0, y = 0, z = 0, { round = Math.min(w, h, d) * 0.35, puff = 0.1 } = {}) => put(padded(w, h, d, round, puff), c, x, y + h / 2, z, { roughness: 0.95 }),
    /** loose cushion that stands on its lower edge and leans back. face = where its front looks, lean and turn in radians. It fits into a space of about w x h x (thick + 0.3 h) */
    pillow: (w, h, c, x = 0, y = 0, z = 0, { thick = 0.14, face = '+z', lean = 0.25, turn = 0 } = {}) => {
      const g = padded(w, h, thick, thick * 0.42, 0.62), p = g.attributes.position
      // the seams between the corners draw in a little
      for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / w) * 2, v = (p.getY(i) / h) * 2; p.setX(i, p.getX(i) * (1 - 0.07 * (1 - v * v))); p.setY(i, p.getY(i) * (1 - 0.07 * (1 - u * u))) }
      g.rotateX(-lean)
      g.rotateY(TURN[face] + turn)
      g.computeBoundingBox()
      g.translate(0, -g.boundingBox.min.y, 0)
      return put(g, c, x, y, z, { roughness: 0.95 })
    },
    /**
     * a whole sofa in w x h x d (directions of the room, middle at 0). face = where one looks who sits on it.
     * seats: number of seat cushions; arms: 'round' | 'slim' | 'none'; back: 'cushions' | 'tight'; seat = height of the seat; legs = colour of the legs, null = down to the floor; leg = their height
     */
    sofa: (w, h, d, c, { face = '+z', seats = 3, arms = 'round', back = 'cushions', seat = Math.min(0.44, h * 0.55), legs = '#5a4030', leg = 0.12, cushions = c } = {}) => {
      const side = face[1] === 'x', W = side ? d : w, D = side ? w : d
      facing(face, (q) => {
        const foot = legs ? leg : 0.02, a = arms === 'none' ? 0 : arms === 'slim' ? Math.min(0.1, W * 0.12) : Math.min(0.2, W * 0.17), thick = Math.min(0.17, (seat - foot) * 0.55), base = seat - thick * 0.9 - foot, bd = Math.min(0.2, D * 0.24), inW = W - 2 * a, one = inW / seats
        if (legs) for (const x of [-1, 1]) for (const z of [-1, 1]) q.cyl(0.016, foot + 0.02, legs, x * (W / 2 - 0.09), 0, z * (D / 2 - 0.09), {}, 0.024)
        q.soft(W - (a ? 0.02 : 0), base, D - 0.03, c, 0, foot, 0, { round: 0.03, puff: 0.02 })
        q.soft(W - (a ? a * 0.6 : 0), h - foot - 0.02 - (back === 'cushions' ? 0.06 : 0), bd, c, 0, foot + 0.02, -D / 2 + bd / 2, { round: bd * 0.42, puff: 0.06 })
        for (let i = 0; i < seats; i++) {
          const x = -inW / 2 + one * (i + 0.5)
          q.soft(one - 0.008, thick, D - bd - 0.01, cushions, x, seat - thick, bd / 2, { round: thick * 0.4, puff: 0.14 })
          if (back === 'cushions') q.pillow(one - 0.02, h - seat + 0.01, cushions, x, seat - 0.02, -D / 2 + bd + Math.min(0.1, D * 0.11), { thick: Math.min(0.2, D * 0.23), lean: 0.16 })
        }
        const top = arms === 'slim' ? seat + 0.16 : seat + 0.19
        if (a) for (const s of [-1, 1]) q.soft(a, Math.min(h * 0.85, top) - foot, D, c, s * (W / 2 - a / 2), foot, 0, { round: a * (arms === 'round' ? 0.48 : 0.3), puff: 0.05 })
      })
    },
    /** one seat, on visible legs; same words as k.sofa */
    armchair: (w, h, d, c, o = {}) => k.sofa(w, h, d, c, { seats: 1, back: 'tight', leg: 0.17, ...o }),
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
