// The shapes for rough.mjs: a simple but recognizable model of each thing, used by `npm run panel`. Metres. All coordinates are inside the thing:
// x to the right, z towards you, both 0 in its middle; y = height above its FOOT. The directions are those of the room (a thing on the right wall reaches towards -x).
import { repeat, terraces, bay } from './architecture.mjs'
import { poster, signPicture } from './kits.mjs'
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
const put2 = (q, r, x, y, z) => { const m = new T.Mesh(new T.RingGeometry(r - 0.004, r, 48), new T.MeshStandardMaterial({ color: '#8b8f92', roughness: 0.3, side: T.DoubleSide })); m.position.set(x, y, z); q.group.add(m); return m }
const k0tap = (q, x, y, z, c, o) => {
  q.cyl(0.026, 0.012, c, x, y, z, o)
  q.cyl(0.016, 0.2, c, x, y + 0.01, z, o)
  q.tube([[x, y + 0.2, z], [x, y + 0.31, z + 0.012], [x, y + 0.355, z + 0.09], [x, y + 0.325, z + 0.17], [x, y + 0.25, z + 0.19]], 0.011, c, o)
  q.bar([x + 0.012, y + 0.12, z], [x + 0.075, y + 0.15, z], 0.006, c, o)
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
    /**
     * Fitted furniture in w x h x d (directions of the room, middle at 0): kitchen runs, islands, wall cabinets, wardrobes, washstands, sideboards, office cupboards.
     * units, from left to right as one stands before it: 'door' 'doors' 'drawers' 'open' 'glass' 'oven' 'dishwasher' 'sink' 'hob' 'tall' 'fridge' 'blank', or ['drawers', 0.8] with its width in metres.
     * front = colour of the doors, body = of the carcass, top = of the worktop (null for wall cabinets and wardrobes), plinth = colour or null, style 'flat' | 'shaker',
     * handle 'bar' | 'knob' | 'groove' | 'none', face = where the fronts look, back = colour of a finished back side (island), over = how far the worktop reaches out in front and behind [front, back]
     */
    cabinets: (w, h, d, { units = ['doors', 'drawers'], front = '#e9e7e1', body = '#d8d5cd', top = '#efeeea', plinth = '#3a3a3a', style = 'flat', handle = 'bar', metal = '#b9bbbb', face = '+z', back = null, over = [0.02, 0], thick = 0.03, foot = 0.1 } = {}) => {
      const side = face[1] === 'x', W = side ? d : w, D = side ? w : d
      facing(face, (q) => {
        const steel = { metalness: 0.85, roughness: 0.28 }, black = { roughness: 0.08 }, f0 = plinth ? foot : 0, t = top ? thick : 0, zb = -D / 2 + over[1], zf = D / 2 - over[0] - 0.02, deep = zf - zb, H = h - f0 - t, gap = 0.004
        const list = units.map((u) => (Array.isArray(u) ? [u[0], u[1] ?? 0] : [u, 0])), rest = list.filter((u) => !u[1]).length, given = list.reduce((s, u) => s + u[1], 0), one = rest ? (W - given) / rest : 0, scale = rest ? 1 : W / given
        if (rest && one < 0.15) throw new Error('k.cabinets: the units are wider than the furniture')
        if (!rest && Math.abs(given - W) > 0.08) throw new Error(`k.cabinets: the units are ${given.toFixed(2)} m wide together, the furniture ${W.toFixed(2)} m. Leave the width out for one of them ('doors' instead of ['doors', 0.6]): it takes the rest`)
        if (plinth) q.box(W - 0.01, f0, deep - 0.08, plinth, 0, 0, zb + 0.03 + (deep - 0.08) / 2)
        if (back) q.box(W, h - t, 0.018, back, 0, 0, zb - 0.0095)
        const holes = []
        // one front with its frame and handle. y = its lower edge
        const leaf = (x, y, lw, lh, grip = 'top', c = front, o = { roughness: 0.42 }) => {
          const a = lw - gap, b = lh - gap
          q.box(a, b, 0.019, c, x, y + gap / 2, zf + 0.0095, o)
          if (style === 'shaker' && a > 0.2 && b > 0.16) {
            const r = Math.min(0.07, b * 0.24)
            for (const s of [-1, 1]) (q.box(r, b, 0.008, c, x + s * (a / 2 - r / 2), y + gap / 2, zf + 0.023, o), q.box(a - 2 * r, r, 0.008, c, x, y + gap / 2 + (s > 0 ? b - r : 0), zf + 0.023, o))
          }
          const z = zf + 0.019 + (style === 'shaker' ? 0.008 : 0), out = z + 0.028
          if (handle === 'none' || grip === 'no') return
          const up = grip === 'left' || grip === 'right', L = Math.min(up ? 0.32 : 0.5, (up ? b : a) * 0.5), hx = up ? x + (grip === 'left' ? -1 : 1) * (a / 2 - 0.04) : x, high = y + b, hy = up ? (y > 1 ? y + 0.06 + L / 2 : high - 0.06 - L / 2) : high - Math.min(0.045, b * 0.3)
          if (handle === 'knob') return void q.ball(0.014, metal, hx, up ? (y > 1 ? y + 0.08 : high - 0.08) : hy, z + 0.016, steel)
          if (handle === 'groove') return void (up ? q.box(0.012, b, 0.004, '#4a4846', hx + (grip === 'left' ? -0.03 : 0.03), y, z) : q.box(a, 0.014, 0.004, '#4a4846', x, high - 0.012, z))
          const ends = up ? [[hx, hy - L / 2], [hx, hy + L / 2]] : [[hx - L / 2, hy], [hx + L / 2, hy]]
          q.bar([...ends[0], out], [...ends[1], out], 0.0055, metal, steel)
          for (const e of ends) { const m = [hx + (e[0] - hx) * 0.86, hy + (e[1] - hy) * 0.86]; q.bar([...m, z - 0.002], [...m, out], 0.0045, metal, steel) }
        }
        let x = -W / 2
        for (const [kind, given] of list) {
          const u = given ? given * scale : one, c = x + u / 2, y = f0
          if (kind === 'open' || kind === 'glass') {
            for (const s of [-1, 1]) q.box(0.018, H, deep, body, c + s * (u / 2 - 0.009), y, zb + deep / 2)
            q.box(u - 0.036, H, 0.012, body, c, y, zb + 0.006)
            const n = Math.max(2, Math.round(H / 0.34) + 1)
            for (let i = 0; i < n; i++) q.box(u - 0.036, 0.02, deep - 0.02, body, c, y + ((H - 0.02) * i) / (n - 1), zb + deep / 2)
            if (kind === 'glass') {
              for (const s of [-1, 1]) (q.box(0.045, H - gap, 0.019, front, c + s * (u / 2 - 0.024), y, zf + 0.0095), q.box(u - 0.093, 0.045, 0.019, front, c, y + (s > 0 ? H - 0.048 : 0), zf + 0.0095))
              q.box(u - 0.09, H - 0.09, 0.005, '#dfe8e8', c, y + 0.045, zf + 0.008, { transparent: true, opacity: 0.15, roughness: 0.05 })
            }
          } else {
            // under a basin the cupboard is open at the top, or its block would fill the basin
            const cut = kind === 'sink' && top ? Math.min(0.24, H * 0.6) : 0
            q.box(u, H - cut, deep, body, c, y, zb + deep / 2)
            if (cut) {
              for (const s of [-1, 1]) (q.box(0.016, cut, deep, body, c + s * (u / 2 - 0.008), y + H - cut, zb + deep / 2), q.box(u - 0.032, cut, 0.016, body, c, y + H - cut, zb + deep / 2 + s * (deep / 2 - 0.008)))
            }
            // the joints between the fronts are deep and dark
            q.box(u - 0.002, H - 0.002, 0.002, '#1a1816', c, y + 0.001, zf + 0.0005)
            if (kind === 'drawers') { const n = H > 0.5 ? 3 : 2, p = n === 3 ? [0.4, 0.38, 0.22] : [0.6, 0.4]; let v = y; for (const s of p) (leaf(c, v, u, H * s), (v += H * s)) }
            else if (kind === 'oven' || kind === 'hob') {
              if (kind === 'hob') { leaf(c, y, u, H * 0.5); leaf(c, y + H * 0.5, u, H * 0.5) }
              else {
                // in a tall cupboard the oven sits at the height of the hands, with a door above it
                const oh = Math.min(0.595, H), rise = H > 1.3 ? 0.78 : H - oh, above = H - rise - oh
                if (rise > 0.05) leaf(c, y, u, rise)
                if (above > 0.08) leaf(c, y + rise + oh, u, above, 'left')
                q.box(u - 0.006, oh - 0.004, 0.02, '#101113', c, y + rise + 0.002, zf + 0.01, black)
                q.box(u - 0.006, 0.09, 0.004, '#3b3d3f', c, y + rise + oh - 0.094, zf + 0.022, steel)
                q.box(0.11, 0.035, 0.002, '#0a2a33', c, y + rise + oh - 0.067, zf + 0.025, black)
                for (const s of [-1, 1]) q.bar([c + s * u * 0.33, y + rise + oh - 0.049, zf + 0.02], [c + s * u * 0.33, y + rise + oh - 0.049, zf + 0.046], 0.017, metal, steel)
                q.bar([c - u * 0.4, y + rise + oh - 0.135, zf + 0.062], [c + u * 0.4, y + rise + oh - 0.135, zf + 0.062], 0.009, metal, steel)
                for (const s of [-1, 1]) q.bar([c + s * u * 0.36, y + rise + oh - 0.135, zf + 0.018], [c + s * u * 0.36, y + rise + oh - 0.135, zf + 0.062], 0.007, metal, steel)
              }
              if (top) {
                q.box(Math.min(0.59, u - 0.02), 0.006, 0.51, '#0d0e10', c, h, zb + deep / 2, black)
                for (const [a, b, r] of [[-0.15, -0.11, 0.09], [0.15, -0.11, 0.075], [-0.15, 0.13, 0.075], [0.15, 0.13, 0.1]]) { const ring = put2(q, r, c + a, h + 0.0068, zb + deep / 2 + b); ring.rotation.x = -Math.PI / 2 }
              }
            } else if (kind === 'fridge') {
              const low = H * 0.36
              for (const [v, lh] of [[y, low], [y + low, H - low]]) q.box(u - 0.005, lh - 0.005, 0.045, metal, c, v + 0.0025, zf + 0.0225, { metalness: 0.75, roughness: 0.36 })
              for (const [a, b] of [[y + low * 0.45, y + low - 0.05], [y + low + 0.05, y + low + (H - low) * 0.5]]) {
                q.bar([c - u / 2 + 0.06, a, zf + 0.085], [c - u / 2 + 0.06, b, zf + 0.085], 0.01, '#d5d6d6', steel)
                for (const e of [a + 0.03, b - 0.03]) q.bar([c - u / 2 + 0.06, e, zf + 0.04], [c - u / 2 + 0.06, e, zf + 0.085], 0.008, '#d5d6d6', steel)
              }
            } else if (kind === 'dishwasher') leaf(c, y, u, H)
            else if (kind === 'blank') leaf(c, y, u, H, 'no')
            else if (kind === 'doors' || (kind === 'sink' && u > 0.65)) (leaf(c - u / 4, y, u / 2, H, 'right'), leaf(c + u / 4, y, u / 2, H, 'left'))
            else leaf(c, y, u, H, c > 0 ? 'left' : 'right')
            if (kind === 'sink' && top) holes.push([c, Math.min(0.72, u - 0.08)])
          }
          x += u
        }
        if (!top) return
        // the worktop, with real basins
        const z0 = -D / 2, z1 = D / 2, sd = Math.min(0.42, D * 0.7), sz = zb + deep / 2 + 0.02, st = { roughness: 0.3 }
        let from = -W / 2
        for (const [c, sw] of holes.sort((a, b) => a[0] - b[0])) {
          const a = c - sw / 2, b = c + sw / 2
          q.box(a - from, t, D, top, (from + a) / 2, h - t, 0, st)
          q.box(sw, t, z1 - (sz + sd / 2), top, c, h - t, (z1 + sz + sd / 2) / 2, st)
          q.box(sw, t, sz - sd / 2 - z0, top, c, h - t, (z0 + sz - sd / 2) / 2, st)
          q.vessel(sw + 0.02, 0.2, sd + 0.02, '#c3c6c6', 0.012, 0.185, c, h - t - 0.2, sz, steel)
          k0tap(q, c, h, sz - sd / 2 - 0.035, metal, steel)
          from = b
        }
        q.box(W / 2 - from, t, D, top, (from + W / 2) / 2, h - t, 0, st)
      })
    },
    /** kitchen or basin tap: swan neck, 0.36 high. x, z = its foot; it reaches 0.2 towards +z */
    tap: (c = '#b9bbbb', x = 0, y = 0, z = 0) => k0tap(k, x, y, z, c, { metalness: 0.9, roughness: 0.2 }),
    /** extractor hood on a wall: slim canopy and chimney in w x h x d, its back at the wall. face = where it looks */
    hood: (w, h, d, { colour = '#b9bbbb', face = '+z', chimney = 0.26 } = {}) => {
      const side = face[1] === 'x', W = side ? d : w, D = side ? w : d, o = { metalness: 0.8, roughness: 0.32 }
      facing(face, (q) => {
        q.box(W, 0.06, D, colour, 0, 0, 0, o)
        q.box(W - 0.08, 0.004, D - 0.1, '#6f7272', 0, -0.0035 + 0.0035, 0.01, o)
        q.box(chimney, h - 0.06, Math.min(chimney, D * 0.6), colour, 0, 0.06, -D / 2 + Math.min(chimney, D * 0.6) / 2, o)
        for (const s of [-1, 0, 1]) q.bar([s * 0.05, 0.03, D / 2], [s * 0.05, 0.03, D / 2 + 0.004], 0.008, '#2a2b2c')
      })
    },
    /** one seat, on visible legs; same words as k.sofa */
    armchair: (w, h, d, c, o = {}) => k.sofa(w, h, d, c, { seats: 1, back: 'tight', leg: 0.17, ...o }),
    repeat,
    bay: spec => bay(k.box,spec),
    stadiumStand: spec => terraces(k.box,spec),
    stairFlight: spec => terraces(k.box,spec,false),
    /** builds with the front to +z and turns it: facing('-x', (q) => q.box(...)) */
    facing,
    /** a board of width w cut to an outline: points [[z, y], ...] of its side view, x = its middle. For gates, counters, seats, ramps, stair cheeks */
    outline: (points, w, c, x = 0, o = {}) => {
      const s = new T.Shape(points.map(([z, y]) => new T.Vector2(z, y))), g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false })
      g.rotateY(-Math.PI / 2)
      g.translate(w / 2, 0, 0)
      return put(g, c, x, 0, 0, o)
    },
    /** flat paint on the floor: points [[x, z], ...] of its outline, y = how high it lies */
    flat: (points, c, y = 0.004, o = {}) => {
      const g = new T.ShapeGeometry(new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z))))
      g.rotateX(-Math.PI / 2)
      return put(g, c, 0, y, 0, { roughness: 0.55, ...o })
    },
    /** a flat picture, w x h, y = its lower edge, its front to +z. pic = a canvas, or  k.write(['出口 A', 'Exit A'], w, h, { colour, ink, arrow }) . glow = light behind it, back = seen from behind (-z) */
    picture: (pic, w, h, x = 0, y = 0, z = 0, { glow = 0, back = false, turn = back ? Math.PI : 0, rough = 0.35 } = {}) => {
      const t = pic ? new T.CanvasTexture(pic) : null
      if (t) t.colorSpace = T.SRGBColorSpace
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ color: '#ffffff', map: t, roughness: rough, side: T.FrontSide, ...(glow ? { emissive: '#ffffff', emissiveMap: t, emissiveIntensity: glow } : {}) }))
      m.position.set(x, y + h / 2, z)
      m.rotation.y = turn
      group.add(m)
      return m
    },
    /** food in a bowl or on a plate: a round picture taken from above, laid over a low hill; bright parts stand out a little. r = radius, high = height of its middle, rough = its bumps in metres */
    dish: (pic, r, high = 0.01, x = 0, y = 0, z = 0, { bump = 0.004, rough = 0.3 } = {}) => {
      const N = 26, M = 52, P = [], U = [], I = [], n = 104, s = Object.assign(document.createElement('canvas'), { width: n, height: n }), g2 = s.getContext('2d', { willReadFrequently: true })
      g2.drawImage(pic, 0, 0, n, n)
      const px = g2.getImageData(0, 0, n, n).data, light = (u, v) => { const i = (Math.min(n - 1, Math.floor((1 - v) * n)) * n + Math.min(n - 1, Math.floor(u * n))) * 4; return (px[i] + px[i + 1] + px[i + 2]) / 765 }
      for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const q = i / N, a = (j / M) * Math.PI * 2, cx = Math.cos(a) * q, cz = Math.sin(a) * q, u = 0.5 + cx * 0.47, v = 0.5 - cz * 0.47; P.push(cx * r, high * (1 - q * q) + bump * (light(u, v) - 0.4) * (1 - q ** 6), cz * r); U.push(u, v) }
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; I.push(a, a + 1, b, a + 1, b + 1, b) }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals()
      const t = new T.CanvasTexture(pic); t.colorSpace = T.SRGBColorSpace
      const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: '#ffffff', map: t, roughness: rough, side: T.FrontSide })); m.position.set(x, y, z); group.add(m)
      return m
    },
    /** writing for k.picture: sign (default) or a poster with { poster: true } */
    write: (text, w, h, o = {}) => (o.poster ? poster : signPicture)({ ...o, text }, w, h),
    /** a printed box: packet, carton */
    packet: (pic, w, h, d, x = 0, y = 0, z = 0) => { const t = pic ? new T.CanvasTexture(pic) : null; if (t) t.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: '#ffffff', map: t, roughness: 0.5 })); m.position.set(x, y + h / 2, z); group.add(m); return m },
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
