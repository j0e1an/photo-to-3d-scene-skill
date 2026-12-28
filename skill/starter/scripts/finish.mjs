// npm run finish     TEXTURE, DETAIL and LIGHT, each of 100 points (npm run judge runs it too).    npm run finish -- --back   puts the best looking state back
//                    Texture, light and polish. Cuts the same surface out of the photograph (LEFT) and out of your picture (RIGHT), puts them side by side in
//                    shots/finish/sheet.jpg and measures what differs: size of the pattern, how lively the surface is, colour, brightness, burnt-out white, second mood.
// Does LEFT show something else (another thing stands in front, or the camera is not quite the same)? Say where the surface is, in any photograph, in % of the picture:
//   npm run finish -- "--photo=floor:13:20,60,30,25"      = refs/13.jpg, left 20, top 60, width 30, height 25; kept in finish.json
// Needs: npm run try -- 01   and   npm run judge   (it knows which surface is where in the picture). Compare only what the main photograph really shows.
import { requirePhoto } from './evidence.mjs'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { record, result } from './status.mjs'

const BEST = 'status/best-look', mine = () => readdirSync('src').filter((f) => f.endsWith('.ts') || f === 'skins.json')
if (process.argv.includes('--back')) {
  if (!existsSync(BEST)) (console.error('STOP: there is no best state yet.'), process.exit(1))
  mkdirSync('status/before-back', { recursive: true })
  for (const f of mine()) cpSync('src/' + f, 'status/before-back/' + f)
  for (const f of readdirSync(BEST)) cpSync(`${BEST}/${f}`, 'src/' + f)
  console.log(`src/ is again the best looking state (${result('finish')?.best} points). What it was before lies in status/before-back/. Next: npm run try -- 01`)
  process.exit(0)
}
const vite = await createServer({ logLevel: 'error', server: { middlewareMode: true, ws: false, hmr: false, watch: null }, appType: 'custom' }),
  { SHOTS, VIEWS } = await vite.ssrLoadModule('/src/config.ts')
await vite.close()
const key = Object.keys(VIEWS)[0],
  shot = SHOTS.find(([, v, night]) => v === key && !night)?.[0],
  night = SHOTS.find(([, v, n]) => n && SHOTS.some(([, w, m]) => w === v && !m)),
  twin = night && SHOTS.find(([, v, n]) => v === night[1] && !n),
  ref = `refs/${VIEWS[key].ref}.jpg`,
  need = [[ref, 'the main view needs ref: a photograph'], [`shots/${shot}.png`, 'npm run try -- 01'], ['status/map.json', 'npm run judge']].filter(([f]) => !existsSync(f))
if (need.length) {
  console.error('STOP: first  ' + need.map((n) => n[1]).join('   and   '))
  process.exit(1)
}
requirePhoto(VIEWS[key].ref, true)
const spots = existsSync('finish.json') ? JSON.parse(readFileSync('finish.json', 'utf8')) : {}
for (const spot of Object.values(spots)) requirePhoto(spot.photo)
for (const a of process.argv.filter((v) => v.startsWith('--photo='))) {
  const m = a.slice(8).match(/^(.+):([\w-]+):([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/)
  if (!m || !existsSync(`refs/${m[2]}.jpg`) || +m[3] + +m[5] > 100 || +m[4] + +m[6] > 100 || !(+m[5] > 1 && +m[6] > 1)) {
    console.error('STOP: write it like  "--photo=floor:13:20,60,30,25"  (name of the surface : photograph in refs/ : left,top,width,height in %)')
    process.exit(1)
  }
  requirePhoto(m[2])
  spots[m[1]] = { photo: m[2], box: m.slice(3).map(Number) }
  writeFileSync('finish.json', JSON.stringify(spots, null, 1))
}
// Only a camera that fits to the pixel shows the same surface at the same place. Otherwise the court is compared with a wall and tinted like it.
const fit = result('match')?.errors?.map((e) => e[1]).sort((a, b) => a - b), off = fit?.length ? fit[fit.length >> 1] : 99, loose = off > 1.5
const url = (f) => `data:image/${f.endsWith('png') ? 'png' : 'jpeg'};base64,${readFileSync(f).toString('base64')}`,
  map = JSON.parse(readFileSync('status/map.json', 'utf8')),
  browser = await launch(),
  page = await browser.newPage()
page.on('pageerror', (e) => console.error('page error:', e.message))
const out = await page.evaluate(
  async ([photo, mine, map, moods, spots]) => {
    const load = async (s) => createImageBitmap(await (await fetch(s)).blob()),
      A = await load(photo), B = await load(mine),
      { w, h } = map,
      // both pictures are cut to what the rays of the judge saw and get the same, honest number of pixels
      H = Math.min(1080, A.height, B.height), W = Math.round((H * w) / h),
      cut = (p) => {
        const c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true }), k = Math.min(p.width / p.height, w / h), cw = p.height * k, W2 = Math.min(W, Math.round(H * k))
        g.imageSmoothingQuality = 'high'
        g.drawImage(p, (p.width - cw) / 2, 0, cw, p.height, (W - W2) / 2, 0, W2, H)
        return { c, d: g.getImageData(0, 0, W, H).data, x0: (W - W2) / 2, x1: (W + W2) / 2 }
      },
      P = cut(A), Q = cut(B), s = H / h
    const who = map.who.map((v, k) => v || map.surface[k] || ''),
      best = {}
    // the largest clean rectangle of every surface
    const up = new Int32Array(w)
    const names = [...new Set(who)].filter((n) => n && n !== 'cut' && !/window|glass|mirror|screen|lamp|light|sky/i.test(n))
    for (const n of names) {
      up.fill(0)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) up[x] = who[y * w + x] === n && x * s >= P.x0 && (x + 1) * s <= P.x1 && x * s >= Q.x0 && (x + 1) * s <= Q.x1 ? up[x] + 1 : 0
        for (let x = 0; x < w; x++) {
          let low = up[x]
          for (let e = x; e < w && low; e++) {
            low = Math.min(low, up[e])
            const a = Math.min(low, (e - x + 1) * 1.6) * Math.min(e - x + 1, low * 2.5)
            if (low >= 3 && e - x >= 2 && a > (best[n]?.a ?? 0)) best[n] = { a, x, y: y - low + 1, w: e - x + 1, h: low }
          }
        }
      }
    }
    const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116),
      lab = (r, g, b) => { const l = [r, g, b].map(lin), Y = f(0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]); return [116 * Y - 16, 500 * (f((0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.95047) - Y), 200 * (Y - f((0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.08883))] }
    // size of a pattern: how many pixels one can go until the surface no longer resembles itself (half of the likeness is gone)
    const reach = (L, w, h) => {
      const D = new Float32Array(L.length), m = L.reduce((t, v) => t + v, 0) / L.length
      let sx = 0, sy = 0, xx = 0, yy = 0
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = x - (w - 1) / 2, b = y - (h - 1) / 2, v = L[y * w + x] - m; sx += a * v; sy += b * v; xx += a * a; yy += b * b }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) D[y * w + x] = L[y * w + x] - m - (sx / xx) * (x - (w - 1) / 2) - (sy / yy) * (y - (h - 1) / 2) // without the even fall of light
      const own = D.reduce((t, v) => t + v * v, 0) / D.length
      if (own < 0.01) return 0
      const along = (dx, dy) => {
        let before = 1
        for (let s = 1; s < Math.min(w, h) / 2.5; s++) {
          let e = 0, n = 0
          for (let y = 0; y < h - dy * s; y++) for (let x = 0; x < w - dx * s; x++) (e += D[y * w + x] * D[(y + dy * s) * w + x + dx * s]), n++
          const c = e / n / own
          if (c < 0.5) return s - 1 + (before - 0.5) / (before - c)
          before = c
        }
        return Math.min(w, h) / 2.5
      }
      return 2 * Math.min(along(1, 0), along(0, 1))
    }
    const measure = (d, r, row = W) => {
      const n = r.w * r.h, L = new Float32Array(n), c = [0, 0, 0]
      for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
        const o = ((r.y + y) * row + r.x + x) * 4
        for (let k = 0; k < 3; k++) c[k] += d[o + k] / n
        L[y * r.w + x] = lab(d[o], d[o + 1], d[o + 2])[0]
      }
      // how much the surface varies at sizes of 2, 4, 8, 16, 32 pixels
      const bands = []
      let a = L, aw = r.w, ah = r.h
      for (let b = 0; b < 5 && aw >= 6 && ah >= 6; b++) {
        const nw = aw >> 1, nh = ah >> 1, q = new Float32Array(nw * nh)
        let e = 0
        for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
          const i = 2 * y * aw + 2 * x, v = [a[i], a[i + 1], a[i + aw], a[i + aw + 1]], m = (v[0] + v[1] + v[2] + v[3]) / 4
          q[y * nw + x] = m
          e += v.reduce((t, z) => t + (z - m) ** 2, 0) / 4
        }
        bands.push(Math.sqrt(e / (nw * nh)))
        a = q; aw = nw; ah = nh
      }
      const all = bands.reduce((t, v) => t + v * v, 0)
      // a piece with two clearly different halves shows two things, not one surface
      const part = Array.from({ length: 9 }, () => [0, 0, 0, 0])
      for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const o = ((r.y + y) * row + r.x + x) * 4, q = part[Math.floor((y * 3) / r.h) * 3 + Math.floor((x * 3) / r.w)]; q[0] += d[o]; q[1] += d[o + 1]; q[2] += d[o + 2]; q[3]++ }
      const tones = part.map((q) => lab(q[0] / q[3], q[1] / q[3], q[2] / q[3])), mixed = Math.max(...tones.flatMap((p, i) => tones.slice(i + 1).map((q) => Math.hypot(...p.map((v, k) => v - q[k])))))
      return { mixed, lab: lab(...c), rgb: c, bands, life: Math.sqrt(all), size: reach(L, r.w, r.h) }
    }
    const rows = Object.entries(best).map(([n, r]) => {
      const m = 0.12, R = { x: Math.ceil((r.x + r.w * m) * s), y: Math.ceil((r.y + r.h * m) * s), w: Math.floor(r.w * (1 - 2 * m) * s), h: Math.floor(r.h * (1 - 2 * m) * s) }
      return { n, r: R, area: who.filter((v) => v === n).length / who.length }
    }).filter((v) => v.r.w >= 24 && v.r.h >= 24 && v.area > 0.008).sort((a, b) => b.area - a.area).slice(0, 10)
    for (const v of rows) {
      v.b = measure(Q.d, v.r)
      const z = spots[v.n]
      if (z) {
        const p = await load(z.url), [bx, by, bw, bh] = z.box.map((q, i) => (q / 100) * (i % 2 ? p.height : p.width)), k = Math.min(1, Math.sqrt((v.r.w * v.r.h) / (bw * bh))), c = new OffscreenCanvas(Math.max(24, Math.round(bw * k)), Math.max(24, Math.round(bh * k))), q = c.getContext('2d')
        q.imageSmoothingQuality = 'high'
        q.drawImage(p, bx, by, bw, bh, 0, 0, c.width, c.height)
        v.own = c
        v.a = measure(q.getImageData(0, 0, c.width, c.height).data, { x: 0, y: 0, w: c.width, h: c.height }, c.width)
        v.from = z.photo
      } else v.a = measure(P.d, v.r)
    }
    // the sheet: each surface at the same place and the same enlargement
    const cw = 470, ch = 250, sheet = new OffscreenCanvas(cw * 2 + 30, rows.length * (ch + 34) + 10), g = sheet.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, sheet.width, sheet.height); g.imageSmoothingQuality = 'high'
    rows.forEach((v, i) => {
      const y = i * (ch + 34) + 30, k = Math.min(4, Math.max(cw / v.r.w, ch / v.r.h)), sw = Math.min(v.r.w, cw / k), sh = Math.min(v.r.h, ch / k), x0 = v.r.x + (v.r.w - sw) / 2, y0 = v.r.y + (v.r.h - sh) / 2
      if (v.own) { const e = Math.min(cw / v.own.width, ch / v.own.height); g.drawImage(v.own, 10, y, v.own.width * e, v.own.height * e) } else g.drawImage(P.c, x0, y0, sw, sh, 10, y, sw * k, sh * k)
      g.drawImage(Q.c, x0, y0, sw, sh, cw + 20, y, sw * k, sh * k)
      g.fillStyle = '#111'; g.font = 'bold 17px sans-serif'; g.fillText(`${i + 1}  ${v.n}      LEFT: photograph      RIGHT: yours`, 10, y - 9)
    })
    // ---- how much there is to see: share of the points on an edge, in tiles of 1/16 x 1/9 of the picture; and bare paint where the photograph has a grain
    const edges = (p) => {
      const kw = Math.round((W * 540) / H), c = new OffscreenCanvas(kw, 540), q = c.getContext('2d', { willReadFrequently: true })
      q.imageSmoothingQuality = 'high'; q.drawImage(p.c, 0, 0, kw, 540)
      const d = q.getImageData(0, 0, kw, 540).data, L = new Float32Array(kw * 540)
      for (let i = 0; i < L.length; i++) L[i] = lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])[0]
      const flat = new Float32Array(144), tone = Array.from({ length: 144 }, () => [0, 0, 0]), n = new Float32Array(144), hit = new Float32Array(144), grain = new Float32Array(w * h), many = new Float32Array(w * h)
      for (let y = 1; y < 539; y++) for (let x = 1; x < kw - 1; x++) {
        const X = (x * W) / kw
        if (X < P.x0 + 3 || X > P.x1 - 3 || X < Q.x0 + 3 || X > Q.x1 - 3) continue
        const i = y * kw + x, g = Math.hypot(L[i + 1] - L[i - 1], L[i + kw] - L[i - kw]), t = Math.floor((y * 9) / 540) * 16 + Math.floor((x * 16) / kw), k = Math.floor((y * h) / 540) * w + Math.floor((x * w) / kw)
        n[t]++; if (g > 9) (hit[t]++, (flat[t] += Math.abs(L[i + 1] - L[i - 1]) / (Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + kw] - L[i - kw]))))
        if (!(x & 3) && !(y & 3)) { const q = lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); for (let k = 0; k < 3; k++) tone[t][k] += q[k] * 16 }
        many[k]++; grain[k] += Math.min(g, 9)
      }
      return { n, hit, flat, tone, grain: grain.map((v, k) => (many[k] ? v / many[k] : 0)) }
    }
    const ea = edges(P), eb = edges(Q), tiles = [], thingAt = (t) => { const c = {}, tx = t % 16, ty = Math.floor(t / 16); for (let y = Math.floor((ty * h) / 9); y < Math.floor(((ty + 1) * h) / 9); y++) for (let x = Math.floor((tx * w) / 16); x < Math.floor(((tx + 1) * w) / 16); x++) { const v = who[y * w + x] || 'nothing (sky or a gap)'; if (v !== 'cut') c[v] = (c[v] ?? 0) + 1 } return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 2).map((v) => v[0]) }
    // cameras never agree to the pixel: a tile is compared together with its neighbours, the middle counts most
    const soft = (e, t) => { let s = 0, m = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const x = (t % 16) + u, y = Math.floor(t / 16) + v; if (x < 0 || y < 0 || x > 15 || y > 8) continue; const g = u || v ? 0.35 : 1, k = y * 16 + x; if (e.n[k] > 100) (s += (g * e.hit[k]) / e.n[k]), (m += g) } return m ? s / m : 0 }
    let need = 0, got = 0
    for (let t = 0; t < 144; t++) if (ea.n[t] > 400) { const a = soft(ea, t), c = Math.hypot(...[1, 2].map((k) => ea.tone[t][k] / ea.n[t] - eb.tone[t][k] / eb.n[t])), turn = Math.abs(ea.flat[t] / Math.max(1, ea.hit[t]) - eb.flat[t] / Math.max(1, eb.hit[t])),
        // coloured blocks strewn over a wall are edges too: only what has the colours and the directions of the photograph counts in full
        like = Math.max(0.25, 1 - Math.max(0, c - 14) / 45 - Math.max(0, turn - 0.12) * 1.5), b = soft(eb, t) * like
      need += a; got += Math.min(a, b); tiles.push({ t, a, b, miss: a - Math.min(a, b), who: thingAt(t) }) }
    tiles.sort((x, y) => y.miss - x.miss)
    const bare = {}
    let grainy = 0, plain = 0
    for (let k = 0; k < who.length; k++) {
      const n = who[k], x = (k % w) * s
      if (!n || n === 'cut' || x < P.x0 || x > P.x1 || x < Q.x0 || x > Q.x1 || /window|glass|mirror|screen|lamp|light|sky/i.test(n)) continue
      if (ea.grain[k] < 0.9) continue // smooth in the photograph too
      grainy++
      if (map.bare?.[k]) (plain++, (bare[n] = (bare[n] ?? 0) + 1))
    }
    // what shines in the photograph must shine here: the brightest points of each tile
    const top = (p) => {
      const l = Array.from({ length: 144 }, () => [])
      for (let y = 2; y < H; y += 5) for (let x = Math.ceil(Math.max(P.x0, Q.x0)); x < Math.min(P.x1, Q.x1); x += 5) { const o = (y * W + x) * 4; l[Math.floor((y * 9) / H) * 16 + Math.floor((x * 16) / W)].push(0.3 * p.d[o] + 0.6 * p.d[o + 1] + 0.1 * p.d[o + 2]) }
      return l.map((v) => (v.length > 40 ? v.sort((a, b) => a - b)[Math.floor(v.length * 0.95)] : -1))
    }
    const ga = top(P), gb = top(Q), dim = {}
    let dims = 0, brights = 0
    ga.forEach((v, t) => { if (v <= 170) return; brights++; if (gb[t] < v * 0.5) (dims++, (dim[thingAt(t)[0]] = (dim[thingAt(t)[0]] ?? 0) + 1)) })
    const worst = tiles.slice(0, 5).filter((v) => v.miss > 0.02), tw = W / 16, th = H / 9, view = new OffscreenCanvas(1000, Math.max(1, worst.length) * 300), vg = view.getContext('2d')
    vg.fillStyle = '#fff'; vg.fillRect(0, 0, 1000, view.height); vg.font = 'bold 17px sans-serif'
    worst.forEach((v, i) => {
      const vw = tw * 2.6, vh = th * 1.5, x = Math.max(0, Math.min(W - vw, ((v.t % 16) + 0.5) * tw - vw / 2)), y = Math.max(0, Math.min(H - vh, (Math.floor(v.t / 16) + 0.5) * th - vh / 2)), e = Math.min(490 / vw, 262 / vh)
      vg.drawImage(P.c, x, y, vw, vh, 5, i * 300 + 30, vw * e, vh * e); vg.drawImage(Q.c, x, y, vw, vh, 505, i * 300 + 30, vw * e, vh * e)
      vg.fillStyle = '#111'; vg.fillText(`${'ABCDE'[i]}  ${v.who.join(', ')}      LEFT: photograph      RIGHT: yours`, 6, i * 300 + 21)
    })
    const jpg = async (c) => { const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 })).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s) }
    const craft = { dims, brights, dim: Object.entries(dim).sort((a, b) => b[1] - a[1]).slice(0, 4).map((v) => v[0]), need, got, worst, grainy, plain, bare: Object.entries(bare).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, v]) => [n, v / who.length]), cells: who.length, sheet: await jpg(view) }
    const whole = (d, x0, x1) => { const l = []; let burnt = 0; for (let y = 0; y < H; y += 3) for (let x = Math.ceil(x0); x < x1; x += 3) { const o = (y * W + x) * 4; l.push(lab(d[o], d[o + 1], d[o + 2])[0]); if (Math.min(d[o], d[o + 1], d[o + 2]) > 249) burnt++ } l.sort((a, b) => a - b); const at = (q) => l[Math.floor(q * (l.length - 1))]; return { burnt: burnt / l.length, dark: at(0.05), low: at(0.25), mid: at(0.5), high: at(0.75), light: at(0.95) } }
    // the main colours, wherever they are: this needs no camera that fits. 12 families of colour, and how much of the picture each one fills
    const family = (p) => {
      const l = Array.from({ length: 12 }, () => [0, 0, 0, 0]); let n = 0
      for (let y = 0; y < H; y += 3) for (let x = Math.ceil(Math.max(P.x0, Q.x0)); x < Math.min(P.x1, Q.x1); x += 3) {
        const o = (y * W + x) * 4, q = lab(p.d[o], p.d[o + 1], p.d[o + 2]); n++
        if (Math.hypot(q[1], q[2]) < 22) continue
        const f = l[Math.floor(((Math.atan2(q[2], q[1]) * 6) / Math.PI + 12) % 12)]; for (let k = 0; k < 3; k++) f[k] += p.d[o + k]; f[3]++
      }
      return l.map((f) => ({ part: f[3] / n, rgb: f[3] ? f.slice(0, 3).map((v) => Math.round(v / f[3])) : null }))
    }
    const colours = [family(P), family(Q)]
    let same = null
    if (moods) {
      const small = (p) => { const c = new OffscreenCanvas(96, 54), q = c.getContext('2d'); q.drawImage(p, 0, 0, 96, 54); return q.getImageData(0, 0, 96, 54).data }, a = small(await load(moods[0])), b = small(await load(moods[1]))
      same = a.reduce((t, v, i) => t + Math.abs(v - b[i]), 0) / (96 * 54 * 3)
    }
    const buf = new Uint8Array(await (await sheet.convertToBlob({ type: 'image/jpeg', quality: 0.92 })).arrayBuffer())
    let str = ''
    for (let i = 0; i < buf.length; i += 32768) str += String.fromCharCode(...buf.subarray(i, i + 32768))
    for (const v of rows) delete v.own
    return { rows, colours, sheet: btoa(str), all: [whole(P.d, P.x0, P.x1), whole(Q.d, Q.x0, Q.x1)], same, craft }
  },
  [url(ref), url(`shots/${shot}.png`), map, night && twin && existsSync(`shots/${night[0]}.png`) && existsSync(`shots/${twin[0]}.png`) ? [url(`shots/${night[0]}.png`), url(`shots/${twin[0]}.png`)] : null, Object.fromEntries(Object.entries(spots).map(([k, v]) => [k, { ...v, url: url(`refs/${v.photo}.jpg`) }]))],
)
await browser.close()
mkdirSync('shots/finish', { recursive: true })
writeFileSync('shots/finish/sheet.jpg', Buffer.from(out.sheet, 'base64'))

const faults = [], open = [], [real, own] = out.all, n = (v) => Math.round(v),
  // the photograph as a whole may be brighter or darker; a surface is judged by its place in its own picture
  lift = own.mid - real.mid
for (const [i, { n: name, a, b, area, from }] of out.rows.entries()) {
  const t = `${i + 1} ${name}`, big = 1 + Math.min(1.5, area * 8), ratio = b.size && a.size ? b.size / a.size : 1,
    put = (how, kind, text) => faults.push({ how: how * big, thing: name, kind, text: `${t}: ${text}` })
  // no measurement without the certainty that LEFT is the same thing
  if (loose && !from) { open.push(name); put(1.5, 'NOT COMPARED', `your camera is ${off > 50 ? 'not measured' : off.toFixed(1) + ' % beside the real one'}, so LEFT shows something else at this place. Point at this surface in a photograph:  npm run finish -- "--photo=${name}:<photograph>:left,top,width,height"  (in %)`); continue }
  if (from && a.mixed > 42) { open.push(name); put(1.5, 'POINTED WRONG', `the place in refs/${from}.jpg that you gave shows two different things (or an edge). OPEN shots/finish/sheet.jpg, LEFT. Choose a smaller one with only this surface`); continue }
  if (a.life > 1.2 && b.life < a.life * 0.45) put(2.4, 'TOO PLAIN', `the photograph has a lively surface here (${a.life.toFixed(1)}), yours is nearly flat (${b.life.toFixed(1)}). What is it LEFT: grain, joints, weave, dirt, brush marks, prints? A scan of this material (npm run materials, or npm run surface), its joints, or K.wear`)
  else if (b.life > 1.2 && b.life > a.life * 2.2) put(2.2, 'TOO ROUGH', `it varies ${(b.life / Math.max(0.3, a.life)).toFixed(1)} times as much as in the photograph (${b.life.toFixed(1)}, real ${a.life.toFixed(1)}). A calmer scan of the same material, or less K.wear`)
  if (!from && a.life > 1.2 && b.life > a.life * 0.45 && (ratio > 1.6 || ratio < 0.62)) put(2.3, 'PATTERN SIZE', `its pattern is about ${ratio > 1 ? ratio.toFixed(1) + ' times too large' : (1 / ratio).toFixed(1) + ' times too small'}. Multiply its scale by ${(1 / ratio).toFixed(2)} (npm run materials -- --scale <number>=..., or scale in K.scan). Still another pattern (cracks instead of grains)? Then it is the wrong scan: search with the name of the real material`)
  const c = Math.hypot(b.lab[1] - a.lab[1], b.lab[2] - a.lab[2])
  if (c > 13) put(1.6 + c / 40, 'COLOUR', `photograph rgb(${a.rgb.map(n)}), yours rgb(${b.rgb.map(n)}). Change tint of the scan (or color) towards the photograph; never the lamps for one surface`)
  const l = b.lab[0] - a.lab[0] - lift
  if (!from && Math.abs(l) > 16) put(1.7 + Math.abs(l) / 40, l > 0 ? 'TOO LIGHT' : 'TOO DARK', `compared with the rest of its own picture it is ${n(Math.abs(l))} steps of 100 ${l > 0 ? 'lighter' : 'darker'} than in the photograph. All things there together? Then it is the light (which lamp or window reaches this place?). Only this one? Its tint`)
}
if (own.burnt > real.burnt + 0.03) faults.push({ how: 7, thing: 'light', kind: 'BURNT OUT', text: `${(own.burnt * 100).toFixed(0)} % of your picture is pure white without any drawing (photograph ${(real.burnt * 100).toFixed(0)} %). Which lamp, sun or sky is too strong? Lower its strength (LEVELS, b.light, gain), not the colour of the surface` })
const span = [real.high - real.low, own.high - own.low]
if (span[1] < span[0] * 0.6) faults.push({ how: 6, thing: 'light', kind: 'FLAT LIGHT', text: `between lighter and darker places there are only ${n(span[1])} steps (photograph ${n(span[0])}). Fewer or weaker lamps that shine everywhere, stronger ones where the photograph has its light, dark corners stay dark` })
if (span[1] > span[0] * 1.7 && span[1] > 25) faults.push({ how: 5.5, thing: 'light', kind: 'HARD LIGHT', text: `between lighter and darker places there are ${n(span[1])} steps (photograph ${n(span[0])}). Shadows are too deep: larger light areas, light from the sky or from bright walls` })
// ---- the main colours of the whole picture
const [ca, cb] = out.colours, round12 = (l, i) => l[i].part + 0.5 * (l[(i + 1) % 12].part + l[(i + 11) % 12].part)
let paint = 0
if (process.argv.includes('--numbers')) ca.forEach((c, i) => console.log(`colour ${i}: photograph ${(c.part * 100).toFixed(1)} % rgb(${c.rgb})   yours ${(cb[i].part * 100).toFixed(1)} % rgb(${cb[i].rgb})`))
ca.forEach((c, i) => { if (c.part > 0.04 && round12(cb, i) < c.part * 0.45) (paint++, faults.push({ how: 4 + c.part * 12, thing: 'the whole picture', kind: 'MAIN COLOUR MISSING', text: `${n(c.part * 100)} % of the photograph is a colour like rgb(${c.rgb}), in yours it is ${n(cb[i].part * 100)} %. Which large thing has it there? Give THAT thing this colour, in the light it has here` })) })
const strong = (c) => { const [r, g, b] = c.rgb; return (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b) }
ca.forEach((c, i) => { if (c.part > 0.06 && cb[i].part > 0.04 && strong(cb[i]) < strong(c) * 0.72) (paint++, faults.push({ how: 3 + c.part * 8, thing: 'the whole picture', kind: 'MAIN COLOUR TOO PALE', text: `the strong colour of the photograph is rgb(${c.rgb}), yours is only rgb(${cb[i].rgb}). Which large thing has it? A stronger tint for THAT thing` })) })
cb.forEach((c, i) => { if (c.part > 0.07 && round12(ca, i) < c.part * 0.3) (paint++, faults.push({ how: 3.5 + c.part * 8, thing: 'the whole picture', kind: 'COLOUR OF ITS OWN', text: `${n(c.part * 100)} % of your picture is a colour like rgb(${c.rgb}), in the photograph only ${n(ca[i].part * 100)} %. Which large thing has it here, and what colour is that thing in the photograph?` })) })
if (out.same !== null && out.same < 6) faults.push({ how: 2.2, thing: 'light', kind: 'SECOND MOOD', text: `day and night look the same (${night[0]}). Which lamps go off, which signs glow, how dark is the sky? LEVELS has two values for each group: day, night` })
// ---------------------------------------------------------------- the three marks
const K = out.craft
if (K.dims >= 10) faults.push({ how: 4 + (K.dims / K.brights) * 8, thing: K.dim[0], kind: 'DOES NOT SHINE', text: `${K.dims} of ${K.brights} bright places of the photograph are dark in yours, at: ${K.dim.join(', ')}. Signs, screens, lit windows, the bright end of the street? Boards and screens: "is": "screen: <what one sees>" in materials.json, npm run materials. Lit windows and lamps: gain on the surface, and b.light() for what lights its surroundings. Far things swallowed by haze: a smaller density in FOG (src/config.ts)` })
const LIGHTS = /^(DOES NOT SHINE|BURNT OUT|FLAT LIGHT|HARD LIGHT|SECOND MOOD|TOO LIGHT|TOO DARK)$/, cost = (l) => l.reduce((t, f) => t + Math.min(4, f.how) * 3, 0),
  bareShare = K.grainy > K.cells * 0.02 ? K.plain / K.grainy : 0,
  sure = 100 - (45 * open.length) / Math.max(1, out.rows.length), // what was not compared cannot get full marks
  texture = Math.max(0, Math.round(sure - bareShare * 60 - cost(faults.filter((f) => !LIGHTS.test(f.kind))))),
  detail = K.need > 0.3 ? Math.round((100 * K.got) / K.need) : 100,
  light = Math.max(0, Math.round(sure - 2 * cost(faults.filter((f) => LIGHTS.test(f.kind))))),
  points = Math.round((texture + detail + light) / 3), last = result('finish'), old = last?.ref && last.ref !== ref ? null : last // another main picture: other marks, nothing to compare
if (bareShare > 0.15) faults.push({ how: 3 + 3 * bareShare, thing: K.bare.map((b) => b[0]).slice(0, 4).join(', '), kind: 'BARE PAINT', text: `${Math.round(bareShare * 100)} % of what has a grain in the photograph is one plain colour in yours: ${K.bare.filter((b) => b[1] > 0.004).map((b) => `${b[0]} (${(b[1] * 100).toFixed(1)} % of the picture)`).join(', ')}. npm run materials: say what each is made of; it finds the scan and puts it on` })
if (detail < 70 && K.worst.length) faults.push({ how: 2.5 + (70 - detail) / 20, thing: K.worst[0].who[0] ?? 'the scene', kind: 'TOO LITTLE DETAIL', text: `there is ${detail} % as much to see as in the photograph. Emptiest places, OPEN shots/finish/detail.jpg: ${K.worst.map((v, i) => `${'ABCDE'[i]} ${v.who[0] ?? 'nothing'} (${v.b < 0.004 ? 'yours is empty' : (v.a / v.b).toFixed(1) + ' times less'})`).join(', ')}. Say what you see LEFT that is missing RIGHT (ledges, frames, joints, cables, handles, signs, small things standing there), and build THAT: into the thing with npm run cad or sculta, prints with K.print, small things with npm run find -- model. Never random lines or clutter` })
faults.sort((x, y) => y.how - x.how)
writeFileSync('shots/finish/detail.jpg', Buffer.from(K.sheet, 'base64'))
const src = createHash('sha256').update(mine().map((f) => readFileSync('src/' + f, 'utf8')).join('')).digest('hex'), better = points > (old?.best ?? -1)
if (better) {
  rmSync(BEST, { recursive: true, force: true })
  mkdirSync(BEST, { recursive: true })
  for (const f of mine()) cpSync('src/' + f, `${BEST}/${f}`)
}
console.log(`${out.rows.length} surfaces compared with ${ref}.   OPEN shots/finish/sheet.jpg: LEFT photograph, RIGHT yours, the same place, equally enlarged.\nDoes LEFT show that surface and nothing else? If not, do not repair: point at it first:  npm run finish -- "--photo=<surface>:<photograph>:left,top,width,height"  in % of the picture.\n`)
for (const f of faults.slice(0, 8)) console.log(`FAIL  ${f.kind}  ${f.text}.`)
const was = (k) => (old?.[k] !== undefined ? ` (last ${old[k]})` : '')
console.log(`\nTEXTURE ${texture}${was('texture')}     DETAIL ${detail}${was('detail')}     LIGHT ${light}${was('light')}     together ${points} of 100${old ? `, best ${Math.max(points, old.best ?? 0)}` : ''}`)
const low = [['TEXTURE', texture], ['DETAIL', detail], ['LIGHT', light], ['SHAPE', result('judge')?.points ?? 100]].sort((a, b) => a[1] - b[1])[0]
console.log(`THE SCENE IS ONLY AS GOOD AS ITS LOWEST MARK: ${low[0]} ${low[1]} of 100. Say this one to the user, not the best one.`)
const still = better || !old ? 0 : (old.stuck ?? 0) + (src === old.src ? 0 : 1), round = (old?.rounds ?? 0) + (src === old?.src ? 0 : 1)
if (faults.length && still >= 3) console.log(`
STOP HERE: ${still} repairs in a row brought nothing (best was ${old.best}). More of the same will not help either.
1. npm run finish -- --back     the best looking state again
2. ${round >= 5 ? 'npm run next     it leads on; what is left goes into the report. Do not go on repairing by yourself.' : `Another WAY for "${faults[0].thing}", not another number: a picture instead of coloured boards (materials.json, "screen: ..."), an exact shape (npm run cad), a model (npm run find -- model), or the camera (npm run match).`}`)
else console.log(faults.length ? `Repair the first one, npm run try -- 01, npm run judge. ${old && points < (old.best ?? 0) - 3 ? 'WORSE THAN YOUR BEST:  npm run finish -- --back   puts the best looking state back.' : ''}` : 'PASS: the measurements agree; that does not mean it looks real: OPEN the pictures.')
if (!out.rows.length) console.log('No surface is large enough in the main view to compare.')
record('finish', !faults.length, { ref, points, best: Math.max(points, old?.best ?? 0), texture, detail, light, src, stuck: better || !old ? 0 : (old.stuck ?? 0) + (src === old.src ? 0 : 1), rounds: (old?.rounds ?? 0) + (src === old?.src ? 0 : 1), faults: faults.slice(0, 8).map((f) => f.kind + ' ' + f.thing) })
process.exit(faults.length ? 1 : 0)
