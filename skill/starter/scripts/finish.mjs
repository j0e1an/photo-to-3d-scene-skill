// npm run finish     Texture, light and polish. Cuts the same surface out of the photograph (LEFT) and out of your picture (RIGHT), puts them side by side in
//                    shots/finish/sheet.jpg and measures what differs: size of the pattern, how lively the surface is, colour, brightness, burnt-out white, second mood.
// Does LEFT show something else (another thing stands in front, or the camera is not quite the same)? Say where the surface is, in any photograph, in % of the picture:
//   npm run finish -- "--photo=floor:13:20,60,30,25"      = refs/13.jpg, left 20, top 60, width 30, height 25; kept in finish.json
// Needs: npm run try -- 01   and   npm run judge   (it knows which surface is where in the picture). Compare only what the main photograph really shows.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { record, result } from './status.mjs'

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
const spots = existsSync('finish.json') ? JSON.parse(readFileSync('finish.json', 'utf8')) : {}
for (const a of process.argv.filter((v) => v.startsWith('--photo='))) {
  const m = a.slice(8).match(/^(.+):([\w-]+):([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/)
  if (!m || !existsSync(`refs/${m[2]}.jpg`) || +m[3] + +m[5] > 100 || +m[4] + +m[6] > 100 || !(+m[5] > 1 && +m[6] > 1)) {
    console.error('STOP: write it like  "--photo=floor:13:20,60,30,25"  (name of the surface : photograph in refs/ : left,top,width,height in %)')
    process.exit(1)
  }
  spots[m[1]] = { photo: m[2], box: m.slice(3).map(Number) }
  writeFileSync('finish.json', JSON.stringify(spots, null, 1))
}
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
      return { lab: lab(...c), rgb: c, bands, life: Math.sqrt(all), size: reach(L, r.w, r.h) }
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
    const whole = (d, x0, x1) => { const l = []; let burnt = 0; for (let y = 0; y < H; y += 3) for (let x = Math.ceil(x0); x < x1; x += 3) { const o = (y * W + x) * 4; l.push(lab(d[o], d[o + 1], d[o + 2])[0]); if (Math.min(d[o], d[o + 1], d[o + 2]) > 249) burnt++ } l.sort((a, b) => a - b); const at = (q) => l[Math.floor(q * (l.length - 1))]; return { burnt: burnt / l.length, dark: at(0.05), low: at(0.25), mid: at(0.5), high: at(0.75), light: at(0.95) } }
    let same = null
    if (moods) {
      const small = (p) => { const c = new OffscreenCanvas(96, 54), q = c.getContext('2d'); q.drawImage(p, 0, 0, 96, 54); return q.getImageData(0, 0, 96, 54).data }, a = small(await load(moods[0])), b = small(await load(moods[1]))
      same = a.reduce((t, v, i) => t + Math.abs(v - b[i]), 0) / (96 * 54 * 3)
    }
    const buf = new Uint8Array(await (await sheet.convertToBlob({ type: 'image/jpeg', quality: 0.92 })).arrayBuffer())
    let str = ''
    for (let i = 0; i < buf.length; i += 32768) str += String.fromCharCode(...buf.subarray(i, i + 32768))
    for (const v of rows) delete v.own
    return { rows, sheet: btoa(str), all: [whole(P.d, P.x0, P.x1), whole(Q.d, Q.x0, Q.x1)], same }
  },
  [url(ref), url(`shots/${shot}.png`), map, night && twin && existsSync(`shots/${night[0]}.png`) && existsSync(`shots/${twin[0]}.png`) ? [url(`shots/${night[0]}.png`), url(`shots/${twin[0]}.png`)] : null, Object.fromEntries(Object.entries(spots).map(([k, v]) => [k, { ...v, url: url(`refs/${v.photo}.jpg`) }]))],
)
await browser.close()
mkdirSync('shots/finish', { recursive: true })
writeFileSync('shots/finish/sheet.jpg', Buffer.from(out.sheet, 'base64'))

const faults = [], [real, own] = out.all, n = (v) => Math.round(v),
  // the photograph as a whole may be brighter or darker; a surface is judged by its place in its own picture
  lift = own.mid - real.mid
for (const [i, { n: name, a, b, area, from }] of out.rows.entries()) {
  const t = `${i + 1} ${name}`, big = 1 + Math.min(1.5, area * 8), ratio = b.size && a.size ? b.size / a.size : 1,
    put = (how, kind, text) => faults.push({ how: how * big, thing: name, kind, text: `${t}: ${text}` })
  if (a.life > 1.2 && b.life < a.life * 0.45) put(2.4, 'TOO PLAIN', `the photograph has a lively surface here (${a.life.toFixed(1)}), yours is nearly flat (${b.life.toFixed(1)}). What is it LEFT: grain, joints, weave, dirt, brush marks, prints? A scan of this material (npm run find -- texture "...", or npm run surface), its joints, or K.wear`)
  else if (b.life > 1.2 && b.life > a.life * 2.2) put(2.2, 'TOO ROUGH', `it varies ${(b.life / Math.max(0.3, a.life)).toFixed(1)} times as much as in the photograph (${b.life.toFixed(1)}, real ${a.life.toFixed(1)}). A calmer scan of the same material, or less K.wear`)
  if (!from && a.life > 1.2 && b.life > a.life * 0.45 && (ratio > 1.6 || ratio < 0.62)) put(2.3, 'PATTERN SIZE', `its pattern is about ${ratio > 1 ? ratio.toFixed(1) + ' times too large' : (1 / ratio).toFixed(1) + ' times too small'}. In K.scan multiply scale by ${(1 / ratio).toFixed(2)}. Still another pattern (cracks instead of grains)? Then it is the wrong scan: search with the name of the real material`)
  const c = Math.hypot(b.lab[1] - a.lab[1], b.lab[2] - a.lab[2])
  if (c > 13) put(1.6 + c / 40, 'COLOUR', `photograph rgb(${a.rgb.map(n)}), yours rgb(${b.rgb.map(n)}). Change tint of the scan (or color) towards the photograph; never the lamps for one surface`)
  const l = b.lab[0] - a.lab[0] - lift
  if (!from && Math.abs(l) > 16) put(1.7 + Math.abs(l) / 40, l > 0 ? 'TOO LIGHT' : 'TOO DARK', `compared with the rest of its own picture it is ${n(Math.abs(l))} steps of 100 ${l > 0 ? 'lighter' : 'darker'} than in the photograph. All things there together? Then it is the light (which lamp or window reaches this place?). Only this one? Its tint`)
}
if (own.burnt > real.burnt + 0.03) faults.push({ how: 7, thing: 'light', kind: 'BURNT OUT', text: `${(own.burnt * 100).toFixed(0)} % of your picture is pure white without any drawing (photograph ${(real.burnt * 100).toFixed(0)} %). Which lamp, sun or sky is too strong? Lower its strength (LEVELS, b.light, gain), not the colour of the surface` })
const span = [real.high - real.low, own.high - own.low]
if (span[1] < span[0] * 0.6) faults.push({ how: 6, thing: 'light', kind: 'FLAT LIGHT', text: `between lighter and darker places there are only ${n(span[1])} steps (photograph ${n(span[0])}). Fewer or weaker lamps that shine everywhere, stronger ones where the photograph has its light, dark corners stay dark` })
if (span[1] > span[0] * 1.7 && span[1] > 25) faults.push({ how: 5.5, thing: 'light', kind: 'HARD LIGHT', text: `between lighter and darker places there are ${n(span[1])} steps (photograph ${n(span[0])}). Shadows are too deep: larger light areas, light from the sky or from bright walls` })
if (out.same !== null && out.same < 6) faults.push({ how: 2.2, thing: 'light', kind: 'SECOND MOOD', text: `day and night look the same (${night[0]}). Which lamps go off, which signs glow, how dark is the sky? LEVELS has two values for each group: day, night` })
faults.sort((x, y) => y.how - x.how)
const points = Math.max(0, Math.round(100 - faults.reduce((t, f) => t + Math.min(4, f.how) * 3, 0))), old = result('finish')
console.log(`${out.rows.length} surfaces compared with ${ref}.   OPEN shots/finish/sheet.jpg: LEFT photograph, RIGHT yours, the same place, equally enlarged.\nDoes LEFT show that surface and nothing else? If not, do not repair: point at it first:  npm run finish -- "--photo=<surface>:<photograph>:left,top,width,height"  in % of the picture.\n`)
for (const f of faults.slice(0, 8)) console.log(`FAIL  ${f.kind}  ${f.text}.`)
console.log(`\n${faults.length ? 'FAILED' : 'PASS'}: finish ${points} of 100${old ? ` (last time ${old.points})` : ''}. ${faults.length ? 'Repair the first one only, npm run try -- 01, then npm run finish again. Fewer points than before? Take the change back.' : 'The measurements agree; that does not mean it looks real: OPEN the sheet.'}`)
if (!out.rows.length) console.log('No surface is large enough in the main view to compare.')
record('finish', !faults.length, { points, best: Math.max(points, old?.best ?? 0), rounds: (old?.rounds ?? 0) + 1, faults: faults.slice(0, 8).map((f) => f.kind + ' ' + f.thing) })
process.exit(faults.length ? 1 : 0)
