// Grows a plant that fits the photograph: every leaf, fan or feather is tried in many positions, the one that fills the real outline best stays.
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
/** half width of a leaf along its length 0..1, largest value 1 */
export const FORM = {
  oval: (t) => Math.sin(Math.PI * Math.pow(t, 0.85)) ** 0.8, round: (t) => Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), lance: (t) => Math.sin(Math.PI * Math.pow(t, 0.75)) ** 1.1, drop: (t) => Math.sin(Math.PI * Math.pow(t, 1.45)) ** 0.9,
  heart: (t) => (t < 0.28 ? 0.6 + 0.4 * Math.sin((t / 0.28) * (Math.PI / 2)) : Math.cos(((t - 0.28) / 0.72) * (Math.PI / 2)) ** 0.9), needle: (t) => (t < 0.9 ? 1 : (1 - t) * 10), long: (t) => (t < 0.2 ? 0.4 + 3 * t : t < 0.55 ? 1 : Math.cos(((t - 0.55) / 0.45) * (Math.PI / 2)) ** 0.8),
}
export const FORMS = Object.keys(FORM), GROWS = ['single', 'fan', 'feather']
const flat = (v, d) => unit(sub(v, d.map((q) => q * dot(v, d)))) // the part of v that stands square on d
/** the middle line of a leaf: base, direction, upper side, length, how much it hangs */
const spine = (base, dir, up, l, bend, N) => { const o = []; let p = base, d = dir, u = flat(up, dir); const side = unit(cross(d, u)); for (let i = 0; i <= N; i++) { o.push([p, d, unit(cross(side, d))]); d = unit(add(d, [0, -1, 0], (bend * 1.6) / N)); d = flat(d, side); p = add(p, d, l / N) } return { line: o, side } }
const curve = (P, n) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]]; for (let k = 0; k < n; k++) { const t = k / n; o.push(b.map((_, e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3))) } } o.push(P.at(-1)); return o }
/** A rod along places, its thickness from ra to rb. Several strands wind round each other (rope, braided trunk). */
export function rod(S, P, ra, rb, { sides = 7, strands = 1, turns = 1.5, smooth = 6 } = {}) {
  const line = P.length > 2 || strands > 1 ? curve(P.length > 2 ? P : [P[0], add(P[0], sub(P[1], P[0]), 0.5), P[1]], strands > 1 ? 24 : smooth) : P
  for (let s = 0; s < strands; s++) {
    const first = S.pos.length / 3; let u = null, at = 0
    line.forEach((q, i) => {
      const t = i / (line.length - 1), d = unit(sub(line[Math.min(line.length - 1, i + 1)], line[Math.max(0, i - 1)])); u = flat(u ?? (Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]), d)
      const v = cross(d, u), R = ra + (rb - ra) * t, a = (s / strands + t * turns) * 2 * Math.PI, r = strands > 1 ? R * (strands > 2 ? 0.5 : 0.55) : R, c = strands > 1 ? add(add(q, u, Math.cos(a) * R * 0.5), v, Math.sin(a) * R * 0.5) : q
      if (i) at += len(sub(q, line[i - 1]))
      for (let k = 0; k <= sides; k++) { const w = (k / sides) * 2 * Math.PI, m = add(u.map((e) => e * Math.cos(w)), v, Math.sin(w)); S.pos.push(...add(c, m, r)); S.nor.push(...m); S.uv?.push(1 - Math.abs((2 * k) / sides - 1), t) }
    })
    for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < sides; k++) { const a = first + i * (sides + 1) + k, b = a + sides + 1; S.idx.push(a, a + 1, b, a + 1, b + 1, b) }
    for (const [i, e] of [[0, 1], [line.length - 1, -1]]) { const m = S.pos.length / 3, a = first + i * (sides + 1); S.pos.push(...[0, 1, 2].map((x) => { let v = 0; for (let k = 0; k < sides; k++) v += S.pos[(a + k) * 3 + x]; return v / sides })); S.nor.push(...unit(sub(line[i], line[i + e]))); S.uv?.push(0.5, i ? 1 : 0); for (let k = 0; k < sides; k++) S.idx.push(m, ...(e > 0 ? [a + k + 1, a + k] : [a + k, a + k + 1])) }
  }
}
/**
 * inside(x, y): does the photograph show leaves there. box [x0, x1, y0, y1]. foot: where the stems begin. colour(x, y): of the photograph, [r, g, b]. All in metres.
 * tones: the colours of the leaf pictures; each leaf takes the one that is nearest to the photograph at its place.
 */
export function grow({ inside, box, foot, spread, depth = 0.9, length, width, form = 'oval', grows = 'single', per = 6, droop = 0.35, stem = 0.0015, seed = 1, colour, tones = [[90, 120, 60]], most = 1500, tilt = 0 }) {
  let s = seed * 7919
  const r = () => ((s = (s * 48271) % 2147483647), s / 2147483647), some = (a, b) => a + (b - a) * r(), [x0, x1, y0, y1] = box, prof = FORM[form] ?? FORM.oval
  // the outline as a field of small squares, a third of a leaf wide
  const q = Math.min(Math.max(width / 3.2, (y1 - y0) / 260), (y1 - y0) / 60), pad = 6, GW = Math.ceil((x1 - x0) / q) + pad * 2, GH = Math.ceil((y1 - y0) / q) + pad * 2, G = new Int8Array(GW * GH), near = new Uint8Array(GW * GH), stamp = new Int32Array(GW * GH), rows = []
  let all = 0, turn = 0
  for (let j = 0; j < GH; j++) { let a = 1e9, b = -1e9; for (let i = 0; i < GW; i++) if (inside(x0 + (i - pad + 0.5) * q, y0 + (j - pad + 0.5) * q)) { G[j * GW + i] = 1; all++; a = Math.min(a, i); b = Math.max(b, i) } rows.push(b >= a ? [x0 + ((a + b + 1) / 2 - pad) * q, ((b - a + 1) / 2) * q] : null) }
  for (let j = 1; j < GH - 1; j++) for (let i = 1; i < GW - 1; i++) if (!G[j * GW + i] && (G[j * GW + i - 1] || G[j * GW + i + 1] || G[(j - 1) * GW + i] || G[(j + 1) * GW + i])) near[j * GW + i] = 1
  if (!all) return { leaves: { pos: [], nor: [], uv: [], idx: [] }, stems: { pos: [], nor: [], idx: [] }, count: 0, filled: 0 }
  const covered = new Uint8Array(GW * GH), room = (y) => { const w = rows[Math.max(0, Math.min(GH - 1, Math.floor((y - y0) / q) + pad))]; return w ?? [(x0 + x1) / 2, length * 0.3] }, half = Math.max(...rows.filter(Boolean).map((w) => w[1]))
  /** which squares does this set of leaves cover, and is that good? */
  const cells = (set, f) => { turn++; for (const l of set) { const n = Math.max(3, Math.ceil(l.l / q)), S = spine(l.p, l.d, l.up, l.l, l.bend, n); S.line.forEach(([p], i) => { const h = (l.w / 2) * prof(Math.min(0.99, Math.max(0.01, i / n))), k = Math.ceil(h / q); for (let e = -k; e <= k; e++) { const v = k ? (e / k) * h : 0, X = Math.floor((p[0] + S.side[0] * v - x0) / q) + pad, Y = Math.floor((p[1] + S.side[1] * v - (p[2] + S.side[2] * v) * tilt - y0) / q) + pad, c = X < 0 || Y < 0 || X >= GW || Y >= GH ? -1 : Y * GW + X; if (c < 0) f(-1); else if (stamp[c] !== turn) (stamp[c] = turn), f(c) } }) } },
    worth = (set) => { let v = 0; cells(set, (c) => (v += c < 0 ? -1.3 : G[c] ? (covered[c] ? -0.12 : 1) : near[c] ? -0.25 : -1.3)); return v }
  const leaf = (p, d, up, k = 1) => ({ p, d: unit(d), up, l: length * k, w: width * Math.sqrt(k) * some(0.9, 1.08), bend: droop * some(0.5, 1.4) })
  const free = [], pick = () => { for (let i = 0; i < 40; i++) { const c = free[Math.floor(r() * free.length)]; if (!covered[c]) return [x0 + ((c % GW) - pad + 0.5) * q, y0 + (Math.floor(c / GW) - pad + 0.5) * q] } const c = free[Math.floor(r() * free.length)]; return [x0 + ((c % GW) - pad + 0.5) * q, y0 + (Math.floor(c / GW) - pad + 0.5) * q] }
  for (let c = 0; c < G.length; c++) if (G[c]) free.push(c)
  // thin tips stand at the rim of the outline: begin there, the middle fills itself
  if (grows === 'feather') for (const c of [...free]) { const [m, w] = room(y0 + (Math.floor(c / GW) - pad) * q); if (Math.abs(x0 + ((c % GW) - pad) * q - m) > w * 0.6 || Math.floor(c / GW) - pad > (GH - 2 * pad) * 0.75) free.push(c, c) }
  const inDepth = (x, y, front) => { const [m, h] = room(y), z = Math.sqrt(Math.max(0, 1 - ((x - m) / (h + 1e-6)) ** 2)) * h * depth; return (front ? some(-0.15, 1) : some(-1, 0.2)) * z }
  const make = {
    single: (front) => { let [x, y] = pick(); const z = inDepth(x, y, front); y += z * tilt; const out = unit([x - foot[0], 0.25 * half, z * 1.1 + 1e-6]), d = unit([out[0] + some(-0.9, 0.9), some(-0.75, 0.75) + 0.15, out[2] + some(-0.9, 0.9)]), k = some(0.62, 1.12); return { set: [leaf(add([x, y, z], d, -length * k * 0.5), d, [some(-0.6, 0.6), 1, some(-0.3, 0.9)], k)] } },
    fan: (front) => {
      let [x, y] = pick(); const z = inDepth(x, y, front) * 0.7; y += z * tilt; const hub = [x, y, z], out = unit([x - foot[0], half * some(0.1, 0.9), z + 1e-6]), axis = unit(add(out, [some(-0.5, 0.5), some(0.1, 0.8), some(-0.4, 0.6)])), u = flat([some(-1, 1), some(-1, 1), some(-1, 1)], axis), v = cross(axis, u), n = Math.max(3, Math.round(per + some(-1.2, 1.2))), open = some(0.9, 1.45), k = some(0.72, 1.1)
      return { hub, set: Array.from({ length: n }, (_, i) => { const a = ((i + some(-0.15, 0.15)) / n) * 2 * Math.PI, e = add(u.map((w) => w * Math.cos(a)), v, Math.sin(a)); return leaf(hub, add(axis.map((w) => w * Math.cos(open)), e, Math.sin(open)), axis, k * (0.78 + 0.26 * Math.abs(Math.cos(a / 2)))) }) }
    },
    feather: (front) => {
      let [x, y] = pick(); const z = inDepth(x, y, front); y += z * tilt; const tip = [x, y, z], a = r() * 6.283, b = [foot[0] + Math.cos(a) * spread * Math.sqrt(r()), foot[1], foot[2] + Math.sin(a) * spread * Math.sqrt(r())], L = len(sub(tip, b)), mid = add(add(b, sub(tip, b), 0.5), [0, 1, 0], L * some(0.04, 0.3)); mid[0] = b[0] + (tip[0] - b[0]) * some(0.22, 0.5); mid[2] = b[2] + (tip[2] - b[2]) * some(0.22, 0.5)
      const line = curve([b, mid, tip], 14), n = Math.max(3, Math.round(per * some(0.55, 1.15) * Math.min(1.2, 0.35 + L / (y1 - foot[1] + 1e-6)))), set = [], tw = some(-0.8, 0.8), start = some(0.3, 0.48)
      for (let i = 0; i < n; i++) { const t = start + ((i + 0.6) / n) * (0.98 - start), j = Math.min(line.length - 2, Math.floor(t * (line.length - 1))), p = add(line[j], sub(line[j + 1], line[j]), t * (line.length - 1) - j), d = unit(sub(line[j + 1], line[j])), up = flat([tw, 1, 0.25], d), side = cross(d, up), k = 0.55 + 0.5 * Math.sin(Math.PI * (0.2 + 0.7 * (i / n))); for (const e of [-1, 1]) set.push(leaf(p, add(add(d.map((w) => w * some(0.55, 0.95)), side, e * 0.85), up, 0.18), up, k)) }
      const j = line.length - 2; set.push(leaf(line[j + 1], sub(line[j + 1], line[j]), [tw, 1, 0.25], 0.7))
      return { rib: line, set }
    },
  }[GROWS.includes(grows) ? grows : 'single']
  const units = [], each = grows === 'single' ? 1 : grows === 'fan' ? per : per * 2, tries = grows === 'single' ? 90 : grows === 'fan' ? 260 : 420, limit = Date.now() + 25000
  let done = 0, dull = 0
  while (units.length * each < most && done < all * 0.97 && dull < 25 && Date.now() < limit) {
    let best = null, v = -1e9
    for (let i = 0; i < tries; i++) { const c = make(true), e = worth(c.set) / Math.sqrt(c.set.length); if (e > v) (v = e), (best = c) }
    // turn and push it a little as long as that fills the outline better
    for (let i = 0, a = 1; i < 90; i++, a *= 0.985) {
      const pivot = best.rib ? best.rib[0] : best.hub ?? best.set[0].p, w = [some(-0.35, 0.35) * a, some(-0.35, 0.35) * a, some(-0.35, 0.35) * a], m = best.rib ? [0, 0, 0] : [some(-0.3, 0.3) * length * a, some(-0.3, 0.3) * length * a, 0], turnBy = (v) => { const g = len(w) || 1e-6, k = w.map((e) => e / g), c = Math.cos(g), n = Math.sin(g), x = cross(k, v), d = dot(k, v); return v.map((e, j) => e * c + x[j] * n + k[j] * d * (1 - c)) }, place = (p) => add(add(pivot, turnBy(sub(p, pivot))), m)
      const c = { set: best.set.map((l) => ({ ...l, p: place(l.p), d: turnBy(l.d), up: turnBy(l.up) })), ...(best.hub ? { hub: place(best.hub) } : {}), ...(best.rib ? { rib: best.rib.map(place) } : {}) }, e = worth(c.set) / Math.sqrt(c.set.length)
      if (e > v) (v = e), (best = c)
    }
    let size = 0; cells(best.set, () => size++)
    if ((v * Math.sqrt(best.set.length)) / size < 0.06) { dull++; continue }
    dull = 0; units.push(best); cells(best.set, (c) => { if (c >= 0 && G[c] && !covered[c]) (covered[c] = 1), done++ })
  }
  const seen = units.length
  // the far side: as thick as the near one, and it must not stick out either
  for (let i = 0; i < Math.ceil(seen * 0.7); i++) { let best = null, v = -1e9; for (let k = 0; k < 30; k++) { const c = make(false); let bad = 0, n = 0; cells(c.set, (e) => { n++; if (e < 0 || !(G[e] || near[e])) bad++ }); if (-bad / n > v) (v = -bad / n), (best = c) } if (v > -0.12) units.push(best) }
  const S = { pos: [], nor: [], idx: [] }, L = { pos: [], nor: [], uv: [], idx: [] }, N = form === 'needle' ? 3 : 8, tone = (l) => { const p = add(l.p, l.d, l.l * 0.5), c = colour?.(p[0], p[1] - p[2] * tilt); if (!c) return Math.floor(r() * tones.length); let b = 0, v = 1e9; tones.forEach((t, i) => { const e = Math.hypot(t[0] - c[0], t[1] - c[1], t[2] - c[2]) * some(0.8, 1.25); if (e < v) (v = e), (b = i) }); return b }
  let count = 0
  const put = (l) => {
    const first = L.pos.length / 3, sp = spine(l.p, l.d, l.up, l.l, l.bend, N), fold = some(0.1, 0.32), wave = some(-0.1, 0.1), sheet = tone(l), h = l.w / 2
    sp.line.forEach(([p, , up], i) => { const t = i / N, w = h * Math.max(0.03, prof(Math.min(0.999, Math.max(0.001, t)))), lift = w * (fold + wave * Math.sin(t * 9)); for (const e of [-1, -0.5, 0, 0.5, 1]) { L.pos.push(...add(add(p, sp.side, e * w), up, Math.abs(e) ** 1.4 * lift)); L.nor.push(...unit(add(up, sp.side, -e * fold * 1.3))); L.uv.push((sheet + 0.5 + e * 0.47 * (w / h)) / tones.length, 1 - t) } })
    for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const a = first + i * 5 + k; L.idx.push(a, a + 1, a + 5, a + 1, a + 6, a + 5) }
    count++
  }
  for (const c of units) for (const l of c.set) put(l)
  // stems
  if (grows === 'feather') for (const c of units) rod(S, c.rib.filter((_, i) => i % 3 === 0 || i === c.rib.length - 1), stem, stem * 0.3, { sides: 5, smooth: 3 })
  else {
    const ends = units.map((c) => c.hub ?? c.set[0].p)
    if (ends.length <= 60) for (const e of ends) { const a = r() * 6.283, b = add(foot, [Math.cos(a) * spread * r(), 0, Math.sin(a) * spread * r()]), m = add(b, sub(e, b), 0.5); m[1] += Math.abs(e[1] - b[1]) * 0.12 + len(sub(e, b)) * 0.06; rod(S, [b, m, e], stem, stem * 0.65, { sides: 6 }) }
    else {
      // many leaves: branches that divide, each free end is pulled by the leaves near it
      const step = Math.max(length * 0.35, (y1 - y0) * 0.02), nodes = [], node = (p, up) => (nodes.push({ p, up, load: 0, kids: 0 }), nodes.length - 1), left = ends.map((g) => ({ g, at: -1, b: 0, d: 1e9 }))
      for (let i = 0; i < 5; i++) { const a = i * 2.4, w = spread * Math.sqrt((i + 0.3) / 5); node([foot[0] + Math.cos(a) * w, foot[1], foot[2] + Math.sin(a) * w], -1) }
      let from = 0
      for (let k = 0; k < 300 && from < nodes.length; k++) {
        const now = nodes.length, pull = new Map()
        for (const o of left) { if (o.at >= 0) continue; for (let i = from; i < now; i++) { const e = len(sub(o.g, nodes[i].p)); if (e < o.d) (o.d = e), (o.b = i) } if (o.d < step * 1.6) o.at = o.b; else pull.set(o.b, add(pull.get(o.b) ?? [0, 0, 0], unit(sub(o.g, nodes[o.b].p)))) }
        from = now
        for (const [i, v] of pull) { const n = nodes[i], old = n.up >= 0 ? unit(sub(n.p, nodes[n.up].p)) : [0, 1, 0]; if (++n.kids > 4) continue; node(add(n.p, unit(add(add(unit(v), old, 0.45), [0, 0.1, 0])), step), i) }
      }
      for (const o of left) for (let i = o.b; i >= 0; i = nodes[i].up) nodes[i].load++
      const thick = (n) => stem * Math.min(3, 0.4 + 0.25 * Math.sqrt(n))
      for (const n of nodes) if (n.up >= 0 && n.load) rod(S, [nodes[n.up].p, n.p], thick(nodes[n.up].load), thick(n.load), { sides: 6 })
      for (const o of left) rod(S, [nodes[o.b].p, o.g], stem * 0.45, stem * 0.35, { sides: 4 })
    }
  }
  return { leaves: L, stems: S, count, units: units.length, filled: done / all }
}
