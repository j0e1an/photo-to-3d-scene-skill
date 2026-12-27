/** shift = how far the lens is moved up, in half picture heights: as architects photograph, or a picture that was cut. The walls stay upright. */
/** Picture position in % of a scene point, or null when it lies behind the camera. fov = vertical angle in degrees. */
import { confidence } from './calibration.mjs'
export function project(c, p, aspect) {
  const [dx, dy, dz] = [p[0] - c.pos[0], p[1] - c.pos[1], p[2] - c.pos[2]],
    [sy, cy, sp, cp, sr, cr] = [
      Math.sin(c.yaw),
      Math.cos(c.yaw),
      Math.sin(c.pitch),
      Math.cos(c.pitch),
      Math.sin(c.roll),
      Math.cos(c.roll),
    ]
  // inverse of the rotation Y(yaw) X(pitch) Z(roll); the camera looks to -z
  const x1 = cy * dx - sy * dz,
    z1 = sy * dx + cy * dz,
    y2 = cp * dy + sp * z1,
    z2 = -sp * dy + cp * z1,
    x3 = cr * x1 + sr * y2,
    y3 = -sr * x1 + cr * y2
  if (z2 > -0.05) return null
  const t = Math.tan((c.fov * Math.PI) / 360)
  return [50 + (50 * x3) / (-z2 * t * aspect), 50 - (50 * y3) / (-z2 * t) + 50 * (c.shift ?? 0)]
}
const pack = (v) => ({
  pos: [v[0], v[1], v[2]],
  yaw: v[3],
  pitch: v[4],
  roll: v[5],
  fov: v[6],
  shift: v[7],
})
/** Least squares with damping, from many starting places. Errors above `soft` % count less, so that one wrong point does not spoil the rest.
 * lean = what leaning() measured in the photograph: then the tilt comes from there, and the lens may be shifted. */
export function fit(points, aspect, box, soft = 6, lean = null, starts = 16) {
  points = points.filter(p => confidence(p) > 0)
  const mean = points.reduce((sum,p) => sum + confidence(p),0) / points.length
  if (!mean) throw Error('No usable camera measurements')
  const factors = new Map(points.map(p => [p,Math.sqrt(confidence(p)/mean)]))
  const n = 8,
    residual = (v) => {
      const c = pack(v),
        r = []
      for (const p of points) {
        const q = project(c, p.at, aspect),
          e = q ? [(q[0] - p.x) * aspect, q[1] - p.y] : [90, 90],
          l = Math.hypot(e[0], e[1]),
          k = l > soft ? Math.sqrt((2 * soft * l - soft * soft) / (l * l)) : 1
        r.push(e[0] * k * factors.get(p), e[1] * k * factors.get(p))
      }
      // weak wishes: a normal lens and eye height decide only what the points leave open. The horizon IS level: the camera of the scene cannot tilt, so a tilt here would only hide wrong sizes.
      r.push((c.fov - 48) * 0.04, (c.pos[1] - 1.55) * (c.pos[1] > 1.55 ? 0.12 : 0.8), // from a stand, a bridge or a window one looks down from high up
        c.roll * 3000)
      if (lean) r.push((Math.tan(c.pitch) * Math.tan((c.fov * Math.PI) / 360) - lean.k) * 200, c.shift * 1.5)
      else r.push(c.pitch * 1.5, c.shift * 3000)
      return r
    }
  const cost = (r) => r.reduce((t, e) => t + e * e, 0)
  let best = null
  const mid = [0, 1, 2].map((k) => points.reduce((t, p) => t + p.at[k], 0) / points.length)
  for (let a = 0; a < starts; a++)
    for (const far of [2, 4, 7]) {
      const w = (a / starts) * Math.PI * 2,
        x = mid[0] + Math.sin(w) * far,
        z = mid[2] + Math.cos(w) * far
      let v = [x, 1.55, z, w, 0, 0, 48, 0],
        r = residual(v),
        c = cost(r),
        damp = 1
      for (let i = 0; i < 60; i++) {
        const J = v.map((_, k) => {
          const h = k === 6 ? 0.01 : 1e-4,
            u = v.slice()
          u[k] += h
          return residual(u).map((e, j) => (e - r[j]) / h)
        })
        const M = J.map((p, j) => [
          ...J.map((q, k) => p.reduce((t, e, m) => t + e * q[m], 0) * (j === k ? 1 + damp : 1) + (j === k ? 1e-9 : 0)),
          -p.reduce((t, e, m) => t + e * r[m], 0),
        ])
        for (let j = 0; j < n; j++) {
          let q = j
          for (let k = j + 1; k < n; k++) if (Math.abs(M[k][j]) > Math.abs(M[q][j])) q = k
          ;[M[j], M[q]] = [M[q], M[j]]
          for (let k = 0; k < n; k++) if (k !== j) for (let m = n, f = M[k][j] / M[j][j]; m >= j; m--) M[k][m] -= f * M[j][m]
        }
        const u = v.map((e, k) => e + M[k][n] / M[k][k])
        u[6] = Math.min(95, Math.max(18, u[6]))
        for (let k = 0; k < 3; k++) u[k] = Math.min(box.hi[k], Math.max(box.lo[k], u[k]))
        const s = residual(u),
          d = cost(s)
        if (d < c) {
          const small = c - d < 1e-7 * c
          ;[v, r, c, damp] = [u, s, d, damp * 0.35]
          if (small) break
        } else if ((damp *= 4) > 1e8) break
      }
      if (!best || c < best.c)
        best = {
          v,
          c,
        }
    }
  const camera = pack(best.v)
  camera.roll = 0
  camera.shift = lean && Math.abs(camera.shift) > 0.015 ? camera.shift : 0
  camera.yaw = Math.atan2(Math.sin(camera.yaw), Math.cos(camera.yaw))
  return {
    camera,
    points: points.map((p) => {
      const q = project(camera, p.at, aspect)
      return {
        ...p,
        seen: q,
        error: q ? Math.hypot((q[0] - p.x) * Math.min(1, aspect), q[1] - p.y) : 99,
      }
    }),
  }
}

/** Some points are always wrong: a circle on the wrong thing, a guessed size. Averaged in, they turn the whole camera. So: the camera on which MOST points agree, and the names of the others.
 * Tries many small groups of points, keeps the camera with the most points closer than `close` %, and measures again with those alone. */
export function agree(points, aspect, box, lean = null, close = 2.5, ms = 12000) {
  points = points.filter(p => confidence(p) > 0)
  if (points.length < 6) throw Error('Need six non-generated measurements to estimate a camera')
  const total = points.reduce((t,p) => t + confidence(p),0)
  const all = fit(points, aspect, box, 4, lean), n = points.length, end = Date.now() + ms,
    weigh = (r) => r.points.reduce((t, p) => t + confidence(p) * Math.max(0, 1 - (p.error / close) ** 2), 0)
  let best = all, value = weigh(all), seed = 7
  const dice = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const see = (camera) => ({ camera, points: points.map((p) => { const q = project(camera, p.at, aspect); return { ...p, seen: q, error: q ? Math.hypot((q[0] - p.x) * Math.min(1, aspect), q[1] - p.y) : 99 } }) })
  for (let k = 0; k < 400 && Date.now() < end && value < total * 0.9; k++) {
    const pick = points.map((p) => [dice(), p]).sort((a, b) => a[0] - b[0]).slice(0, Math.max(6, Math.round(n * 0.45))).map((v) => v[1])
    let r = see(fit(pick, aspect, box, 3, lean, 5).camera)
    for (let i = 0; i < 2; i++) { const good = r.points.filter((p) => p.error < close * 1.4); if (good.length < 6) break; r = see(fit(good, aspect, box, 3, lean, 6).camera) }
    const v = weigh(r)
    if (v > value) (best = r), (value = v)
  }
  return { ...best, agree: best.points.filter((p) => p.error < close).length }
}

/**
 * How strongly do upright edges lean together towards the top? k = tan(tilt) * tan(half the vertical lens angle); 0 = they stand parallel (level camera, or a lens that was shifted or a picture that was cut).
 * d = RGBA pixels. Measured from the picture alone, so wrong sizes in match.json cannot spoil it. sure: 0..1
 */
export function leaning(d, w, h) {
  const L = new Float32Array(w * h), rows = []
  for (let i = 0; i < w * h; i++) L[i] = Math.sqrt(0.3 * d[i * 4] + 0.6 * d[i * 4 + 1] + 0.1 * d[i * 4 + 2])
  // long straight pieces only: follow an edge downwards over 1/14 of the height
  const step = Math.max(6, Math.round(h / 14)), g = (x, y) => L[y * w + x + 1] - L[y * w + x - 1] + (L[(y - 1) * w + x + 1] - L[(y - 1) * w + x - 1] + L[(y + 1) * w + x + 1] - L[(y + 1) * w + x - 1]) / 2
  for (let y = 2; y < h - step - 2; y += Math.max(2, step >> 1))
    for (let x = 3; x < w - 3; x++) {
      const a = g(x, y)
      if (Math.abs(a) < 1.6 || Math.abs(a) < Math.abs(g(x - 1, y)) || Math.abs(a) <= Math.abs(g(x + 1, y))) continue
      const pts = [[0, x]]
      let at = x, low = 0
      for (let s = 1; s <= step; s++) {
        let best = 0, bx = at
        for (let q = Math.max(2, at - 1); q <= Math.min(w - 3, at + 1); q++) { const v = g(q, y + s) * Math.sign(a) * (q === at ? 1.05 : 1); if (v > best) (best = v), (bx = q) }
        if (best < Math.abs(a) * 0.35) { low++; if (low > 1) break } else at = bx
        pts.push([s, at])
      }
      if (pts.length <= step) continue
      const n = pts.length, ms = pts.reduce((q, p) => q + p[0], 0) / n, mx = pts.reduce((q, p) => q + p[1], 0) / n,
        slope = pts.reduce((q, p) => q + (p[0] - ms) * (p[1] - mx), 0) / pts.reduce((q, p) => q + (p[0] - ms) ** 2, 0),
        off = Math.sqrt(pts.reduce((q, p) => q + (p[1] - mx - slope * (p[0] - ms)) ** 2, 0) / n)
      if (off < 0.6 && Math.abs(slope) < 0.8) rows.push([(mx - w / 2) / (h / 2), 1 - (y + ms) / (h / 2), slope, Math.min(4, Math.abs(a))])
    }
  // a line x, y (up) with slope dx/dy(down) = x * k / (1 - k * y): try all k, count the edges that agree. The left and the right half count the same
  const score = (k) => {
    const s = [0, 0], n = [1e-6, 1e-6]
    for (const [x, y, m, v] of rows) {
      if (Math.abs(x) < 0.25) continue
      const want = (x * k) / Math.max(0.2, 1 - k * y), half = x < 0 ? 0 : 1, e = (m - want) / 0.022
      s[half] += v * Math.exp(-e * e); n[half] += v
    }
    return Math.sqrt((s[0] / n[0]) * (s[1] / n[1]))
  }
  let best = [0, 0], all = 0, c = 0
  for (let k = -0.7; k <= 0.7001; k += 0.01) { const s = score(k); all += s; c++; if (s > best[1]) best = [k, s] }
  return { k: +best[0].toFixed(2), sure: rows.length < 60 ? 0 : Math.max(0, Math.min(1, (best[1] / (all / c) - 1.6) / 1.6)), edges: rows.length }
}
