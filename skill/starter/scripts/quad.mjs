// Four corners in a picture <-> a rectangle: straightens a board out of a photograph, and turns a slanted map into places in the room.
/** 3 x 3 matrix that takes (u, v) in 0..1 to the picture. corners: [left far, right far, right near, left near], for a board: [left top, right top, right bottom, left bottom] */
export function square([a, b, c, d]) {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], sx = a[0] - b[0] + c[0] - d[0], dy1 = b[1] - c[1], dy2 = d[1] - c[1], sy = a[1] - b[1] + c[1] - d[1], n = dx1 * dy2 - dx2 * dy1,
    g = (sx * dy2 - dx2 * sy) / n, h = (dx1 * sy - sx * dy1) / n
  return [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1], g, h, 1]
}
export const apply = (m, [x, y]) => { const w = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w] }
export function inverse([a, b, c, d, e, f, g, h, i]) {
  const A = e * i - f * h, B = c * h - b * i, C = b * f - c * e, n = a * A + d * B + g * C
  return [A, B, C, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map((v) => v / n)
}
/** what is wrong with these corners, or null. They must go round clockwise as one sees them: otherwise the room would be mirrored */
export function wrongQuad(q) {
  if (!(Array.isArray(q) && q.length === 4 && q.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)))) return 'needs four corners [x, y], numbers from the grid (0 to 1000)'
  const turns = q.map((p, i) => { const a = q[(i + 1) % 4], b = q[(i + 2) % 4]; return (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]) })
  if (turns.every((t) => t < 0)) return 'the corners go round the wrong way, everything would be mirrored. Clockwise: left far, right far, right near, left near'
  if (!turns.every((t) => t > 0)) return 'the corners cross. Clockwise: left far, right far, right near, left near'
  return null
}
/** runs in the browser page: cuts the quad out of a picture (data address), straight, w x h points; returns a jpg in base64 */
export const straighten = (page, src, corners, w, h, quality = 0.92) => page.evaluate(async ([src, m, w, h, quality]) => {
  const i = await createImageBitmap(await (await fetch(src)).blob()), c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(i, 0, 0)
  const s = g.getImageData(0, 0, i.width, i.height).data, o = Object.assign(document.createElement('canvas'), { width: w, height: h }), q = o.getContext('2d'), out = q.createImageData(w, h), N = 2
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = [0, 0, 0]
    for (let k = 0; k < N * N; k++) {
      const u = (x + ((k % N) + 0.5) / N) / w, v = (y + (Math.floor(k / N) + 0.5) / N) / h, z = m[6] * u + m[7] * v + 1,
        X = Math.min(i.width - 1.001, Math.max(0, (((m[0] * u + m[1] * v + m[2]) / z) * i.width) / 1000)), Y = Math.min(i.height - 1.001, Math.max(0, (((m[3] * u + m[4] * v + m[5]) / z) * i.height) / 1000)),
        a = X | 0, b = Y | 0, fx = X - a, fy = Y - b, p = (b * i.width + a) * 4, r = p + i.width * 4
      for (let e = 0; e < 3; e++) t[e] += (s[p + e] * (1 - fx) + s[p + 4 + e] * fx) * (1 - fy) + (s[r + e] * (1 - fx) + s[r + 4 + e] * fx) * fy
    }
    const p = (y * w + x) * 4
    for (let e = 0; e < 3; e++) out.data[p + e] = t[e] / (N * N)
    out.data[p + 3] = 255
  }
  q.putImageData(out, 0, 0)
  return o.toDataURL('image/jpeg', quality).split(',')[1]
}, [src, square(corners), w, h, quality])
