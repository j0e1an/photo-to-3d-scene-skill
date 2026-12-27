/** Picture position in % of a scene point, or null when it lies behind the camera. fov = vertical angle in degrees. */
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
  return [50 + (50 * x3) / (-z2 * t * aspect), 50 - (50 * y3) / (-z2 * t)]
}
const pack = (v) => ({
  pos: [v[0], v[1], v[2]],
  yaw: v[3],
  pitch: v[4],
  roll: v[5],
  fov: v[6],
})
/** Least squares with damping, from many starting places. Errors above `soft` % count less, so that one wrong point does not spoil the rest. */
export function fit(points, aspect, box, soft = 6) {
  const n = 7,
    residual = (v) => {
      const c = pack(v),
        r = []
      for (const p of points) {
        const q = project(c, p.at, aspect),
          e = q ? [(q[0] - p.x) * aspect, q[1] - p.y] : [90, 90],
          l = Math.hypot(e[0], e[1]),
          k = l > soft ? Math.sqrt((2 * soft * l - soft * soft) / (l * l)) : 1
        r.push(e[0] * k, e[1] * k)
      }
      // weak wishes: a normal lens and eye height decide only what the points leave open. The horizon IS level: the camera of the scene cannot tilt, so a tilt here would only hide wrong sizes.
      r.push((c.fov - 48) * 0.04, (c.pos[1] - 1.55) * 0.8, c.roll * 3000, c.pitch * 1.5)
      return r
    }
  const cost = (r) => r.reduce((t, e) => t + e * e, 0)
  let best = null
  const mid = [0, 1, 2].map((k) => points.reduce((t, p) => t + p.at[k], 0) / points.length)
  for (let a = 0; a < 16; a++)
    for (const far of [2, 4, 7]) {
      const w = (a / 16) * Math.PI * 2,
        x = mid[0] + Math.sin(w) * far,
        z = mid[2] + Math.cos(w) * far
      let v = [x, 1.55, z, w, 0, 0, 48],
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
