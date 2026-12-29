// npm run materials                       Every large surface that is still plain paint gets a real, scanned material. You only say WHAT IT IS MADE OF.
//   1. It lists the painted surfaces, the largest first, in materials.json. Look at the photograph and fill in "is": two or three words, "clay court", "brushed concrete", "oak".
//      Really smooth paint, lacquer or plastic in the photograph: "is": "paint".
//      Billboards, posters, screens, signs: say what one SEES: "screen: perfume advertisement, face of a woman, magenta". They get a picture, and screens glow. Also "glass", "steel".
//   2. Run it again: it searches the free collections, takes the best one, colours it like the approved surface, and puts it on. Nothing in src/ has to be edited.
// npm run materials -- --pick 3=C         another one from downloads/materials.jpg for surface 3
// npm run materials -- --scale 3=0.5      its pattern half as large          --off 3   paint again
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { readAssets, writeAssets } from './asset-list.mjs'
import { launch } from './browser.mjs'
import { get } from './convert.mjs'
import { SOURCES, credit, fetchAsset, sourceOf } from './sources.mjs'
import { record } from './status.mjs'

const F = 'materials.json', SKINS = 'src/skins.json', json = (f, or) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : or),
  save = (f, v) => writeFileSync(f, JSON.stringify(v, null, 1) + '\n'), args = process.argv.slice(2),
  opt = (n) => args.flatMap((a, i) => (args[i - 1] === n ? a.split(',') : []))
// sofas, chairs and cloth stand in the middle of every picture, however small they are beside a floor
const softThing = /\b(sofa|couch|armchair|ottoman|pouf|cushion|pillow|rug|carpet|curtains?|blanket|throw|bed|mattress)\b/i
let list = json(F, []), skins = json(SKINS, {})
const by = (id) => list.find((m) => m.id === +id) ?? (console.error(`STOP: materials.json has no surface ${id}`), process.exit(1))

const browser = await launch(), page = await browser.newPage()
page.on('pageerror', (e) => console.error('page error:', e.message))
// ---------------------------------------------------------------- 1. what is still paint?
const vite = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } })
await vite.listen()
let seen
for (let go = 1; !seen; go++)
  try {
    await page.goto(vite.resolvedUrls.local[0] + 'scripts/detail.html')
    seen = await page.evaluate(async () => {
      const load = (p) => import(/* @vite-ignore */ p)
      await (await load('/src/engine/draw.ts')).loadPrintAssets()
      const st = (await load('/src/scene.ts')).buildStatic()
      const all = new Map()
      for (const b of [st.b, ...(await load('/src/scene.ts')).buildMoving().map((m) => m.b)]) for (const [key, v] of b.painted) { const o = all.get(key); if (!o) all.set(key, { key, ...v, board: b.boards.get(key) }); else for (const k of ['area', 'up', 'down', 'side']) o[k] += v[k] }
      return [...all.values()]
    })
  } catch (e) {
    if (go > 3 || !/dynamically imported|context was destroyed|navigat|Outdated/i.test(String(e.message))) {
      console.error('STOP: the scene does not build: ' + String(e.message).split('\n')[0])
      process.exit(1)
    }
    await new Promise((f) => setTimeout(f, 1500))
  }
await vite.close()
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
seen.sort((a, b) => b.area - a.area)
// the short way knows every surface: all of them are listed, and the lawn outside does not count
const known = existsSync('room.json')
const total = seen.reduce((t, v) => t + v.area, 0)
let sum = 0
for (const v of seen) {
  const old = list.find((m) => m.on === v.key)
  const most = [v.up, v.down, v.side].indexOf(Math.max(v.up, v.down, v.side)), where = v.area * 0.6 > [v.up, v.down, v.side][most] ? 'all sides' : ['seen from above', 'seen from below (ceiling)', 'upright (wall, front)'][most]
  if (old) (old.m2 = +v.area.toFixed(1)), (old.where = where)
  else if (known ? v.area > 0.04 : ((sum < total * 0.93 && v.area > total * 0.002) || (softThing.test(v.key.split('|')[0]) && v.area > 0.25)) && list.length < (known ? 150 : 48)) list.push({ id: Math.max(0, ...list.map((m) => m.id)) + 1, on: v.key, m2: +v.area.toFixed(1), where, is: '' })
  sum += v.area
}
// a colour that was changed a little is still the same surface
for (const m of list) if (!seen.some((v) => v.key === m.on)) {
  const far = (k) => Math.max(...hex(k.slice(-7)).map((c, i) => Math.abs(c - hex(m.on.slice(-7))[i]))),
    v = seen.filter((q) => q.key.split('|')[0] === m.on.split('|')[0] && far(q.key) <= 40).sort((a, b) => far(a.key) - far(b.key))[0]
  if (!v) continue
  const twin = list.findIndex((q) => q !== m && q.on === v.key)
  if (twin >= 0 && list[twin].is) continue
  if (twin >= 0) list[twin].gone = true
  if (skins[m.on]) (skins[v.key] = skins[m.on]), delete skins[m.on]
  m.on = v.key
  m.again = true // its scan is coloured anew below, or the correction would never be seen
}
list = list.filter((m) => !m.gone && seen.some((v) => v.key === m.on)) // things that are gone or got another material in src/

// the short way: room.json says already what everything is made of
if (existsSync('room.json')) {
  const r = json('room.json', {}), house = {}, put = (o, or) => { const c = /^#[0-9a-f]{6}$/i.test(o?.colour ?? '') ? o.colour.toLowerCase() : or; if (c && o?.is) house[c] ??= o.is }
  if (r.below) { put(r.below.floor, '#8d8a86'); put(r.below.walls, '#e4e2dc'); for (const s of ['back', 'front', 'left', 'right']) put(r.below.walls?.[s]); put(r.below.ceiling, '#dfe0df'); house['#6b6966'] ??= 'rough concrete' }
  put(r.floor, '#b08a5e'); put(r.walls, '#eeebe4'); put(r.ceiling, '#f7f6f3')
  for (const s of ['back', 'front', 'left', 'right']) put(r.walls?.[s])
  for (const o of r.openings ?? []) put(o, '#f1efe9')
  house['#7f9560'] ??= 'grass lawn'
  house['#64804a'] ??= 'paint'
  const largest = new Map()
  for (const m of [...list].sort((a, b) => b.m2 - a.m2)) {
    const [n, c] = m.on.split('|'), t = (r.things ?? []).find((q) => q.name === n)
    const is = n === 'the building' ? house[c] : typeof t?.is === 'string' ? (largest.has(n) ? 'paint' : t.is) : Object.entries(t?.is ?? {}).find(([k]) => k.toLowerCase() === c)?.[1]
    largest.set(n, 1)
    // other words in room.json: another material is searched
    if (is && m.said !== is) { delete m.scan; delete m.skin; delete m.found; delete skins[m.on]; m.is = is; m.said = is }
    if (!m.is) m.is = 'paint'
  }
  for (const t of r.things ?? []) if (t.is && typeof t.is === 'object') {
    const have = seen.map((v) => v.key.split('|')).filter(([n]) => n === t.name).map(([, c]) => c), none = Object.keys(t.is).filter((c) => !have.includes(c.toLowerCase()))
    if (none.length && have.length) console.log(`NOTE  ${t.name}: ${none.join(', ')} in "is" changes nothing. Metal, lamps and glass get their look in rough.mjs. Its other colours: ${have.join(', ')}`)
  }
}

// ---------------------------------------------------------------- 2. find, colour, put on
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
  dull = /\b(cracked|mossy|moss|damaged|broken|dirty|weathered|rusty|rust|ruined|peeling|burnt|wet|snow|leaves|leaf|grass|roots?)\b/gi
/** how to colour a scan so that its mean becomes the colour of the surface */
const OWN = /\b(wood|oak|walnut|pine|beech|birch|maple|cherry|teak|bamboo|cork|bricks?|leather|copper|brass|gold|terracotta)\b/i
const toColour = (mean, want, is = '') => {
  let f = hex(want).map((v, k) => lin(v) / Math.max(0.004, lin(mean[k]))), odd = false
  // white oak from brown oak: raising single colours that strongly turns the material green or violet. Then it keeps its own colour
  if (OWN.test(is) && Math.max(...f) > 2.5 && Math.max(...f) / Math.min(...f) > 2.2) { const s = Math.min(1.5, Math.max(0.6, f[1])); f = [s, s, s]; odd = true }
  const lift = Math.min(6, Math.max(1, ...f))
  return { tint: '#' + f.map((v) => { const q = Math.min(1, v / lift), s = q <= 0.0031308 ? q * 12.92 : 1.055 * q ** (1 / 2.4) - 0.055; return Math.round(s * 255).toString(16).padStart(2, '0') }).join(''), lift: +lift.toFixed(3), ...(odd ? { odd } : {}) }
}
/** 0 = the colour fits; 1 and more = it would have to be bleached or dyed so strongly that it looks false */
const strain = (mean, want) => { const f = hex(want).map((v, k) => lin(v) / Math.max(0.004, lin(mean[k]))), hi = Math.max(...f), lo = Math.min(...f); return Math.max(0, Math.log2(hi / lo) - 0.5) + Math.max(0, Math.log2(hi) - 1.6) }
const meanOf = (data, middle) => page.evaluate(async ([d, middle]) => {
  const p = await createImageBitmap(await (await fetch(d)).blob()), c = new OffscreenCanvas(24, 24), g = c.getContext('2d'), k = middle ? 0.3 : 0
  g.drawImage(p, p.width * k, p.height * k, p.width * (1 - 2 * k), p.height * (1 - 2 * k), 0, 0, 24, 24)
  const q = g.getImageData(0, 0, 24, 24).data, o = [0, 0, 0]
  for (let i = 0; i < q.length; i++) if (i % 4 < 3) o[i % 4] += q[i] / 576
  return o
}, [data, middle])
/** how much of the pattern are large pieces, wider than a tenth of the picture: 0.05 fine terrazzo, 0.16 pieces like a fist */
const coarseOf = (data) => page.evaluate(async (d) => {
  const p = await createImageBitmap(await (await fetch(d)).blob()), n = 256, k = 16, c = new OffscreenCanvas(n, n), g = c.getContext('2d', { willReadFrequently: true })
  g.imageSmoothingQuality = 'high'; g.drawImage(p, 0, 0, n, n)
  const q = g.getImageData(0, 0, n, n).data, l = Array.from({ length: n * n }, (_, i) => 0.3 * q[i * 4] + 0.6 * q[i * 4 + 1] + 0.1 * q[i * 4 + 2]), spread = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length }, large = []
  for (let y = 0; y < n; y += k) for (let x = 0; x < n; x += k) { let t = 0; for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) t += l[(y + v) * n + x + u]; large.push(t / k / k) }
  return spread(large) / Math.max(1, spread(l))
}, data)
/** how much one sees of the pattern: spread of the brightness in parts of its mean, at about 4 mm a point. The slow change from side to side does not count */
const patternOf = (data, size) => page.evaluate(async ([d, size]) => {
  const p = await createImageBitmap(await (await fetch(d)).blob()), n = Math.round(Math.min(512, Math.max(64, (size?.[0] ?? 2) / 0.004))), c = new OffscreenCanvas(n, n), g = c.getContext('2d', { willReadFrequently: true })
  g.imageSmoothingQuality = 'high'
  g.drawImage(p, 0, 0, n, n)
  const q = g.getImageData(0, 0, n, n).data, l = Array.from({ length: n * n }, (_, i) => 0.3 * q[i * 4] + 0.6 * q[i * 4 + 1] + 0.1 * q[i * 4 + 2]), k = 16
  let sum = 0, dev = 0, m = 0
  for (let y = 0; y + k <= n; y += k) for (let x = 0; x + k <= n; x += k) {
    let a = 0, b = 0
    for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) { const t = l[(y + v) * n + x + u]; a += t; b += t * t }
    a /= k * k; dev += Math.sqrt(Math.max(0, b / (k * k) - a * a)); sum += a; m++
  }
  // a motif: a part of the points has clearly another colour than the rest (stripes, checks, flowers)
  const mid = [0, 1, 2].map((h) => { let t = 0; for (let i = h; i < q.length; i += 4) t += q[i]; return t / (n * n) }), all = mid[0] + mid[1] + mid[2]
  let other = 0
  for (let i = 0; i < q.length; i += 4) { const t = q[i] + q[i + 1] + q[i + 2] + 1; if (Math.hypot(...mid.map((v, h) => q[i + h] / t - v / all)) > 0.035) other++ }
  return { seen: dev / m / Math.max(8, sum / m), motif: other / (n * n) }
}, [data, size])
// cloth, wood, stone: one SEES what they are. Smooth plaster is meant to be quiet
const CLOTH = /\b(fabric|cloth|linen|cotton|wool|knit\w*|jute|sisal|rug|carpet|velvet|tweed|canvas|woven|upholster\w*|felt|burlap|textile)\b/i
const WOOD = /\b(wood\w*|oak|walnut|pine|beech|birch|maple|cherry|teak|bamboo)\b/i
const MOTIF = /\b(check\w*|plaid|tartan|strip\w*|flower\w*|floral|pattern\w*|persian|oriental|kilim|motif|ornament\w*|print\w*)\b/i
const LIVELY = /\b(fabric|cloth|linen|cotton|wool|knit\w*|jute|sisal|rug|carpet|velvet|tweed|canvas|woven|weave|upholster\w*|felt|burlap|wood|oak|walnut|pine|beech|birch|maple|cherry|teak|bamboo|cork|rattan|wicker|bricks?|gravel|grass)\b/i, SEEN = 0.05, LOUD = 0.15
const colourOf = (m) => m.on.split('|').at(-1), A = readAssets(), jpg = (b) => 'data:image/jpeg;base64,' + b.toString('base64')
async function putOn(m, id) {
  if (!A.TEXTURES[id]) {
    const place = sourceOf(id), v = (await place.list('texture', id.slice(place.prefix.length))).find((x) => x.id === id)
    await fetchAsset('texture', id)
    A.TEXTURES[id] = { name: v?.title ?? id, size: v?.size ?? (/terrazzo/i.test(`${id} ${v?.title}`) ? [0.7, 0.7] : [2, 2]) } // the stones of terrazzo are 5 to 20 mm
    const line = credit(id, 'texture', v?.title ?? id), t = existsSync('CREDITS.md') ? readFileSync('CREDITS.md', 'utf8') : ''
    if (!t.includes(line)) writeFileSync('CREDITS.md', t.trimEnd() + '\n' + line + '\n')
    writeAssets(A)
  }
  const pic = jpg(readFileSync(`public/tex/${id}_diff.jpg`)), mean = await meanOf(pic), c = toColour(mean, colourOf(m), m.is), size = A.TEXTURES[id].size.map((v) => v * (m.scale ?? 1))
  m.scan = id
  m.mean = mean.map((v) => Math.round(v))
  const look = await patternOf(pic, size)
  m.pattern = +look.seen.toFixed(3)
  m.motif = +look.motif.toFixed(3)
  m.strain = +strain(mean, colourOf(m)).toFixed(2)
  // too quiet to be seen: its own pattern, made stronger
  const grain = LIVELY.test(m.is) && m.pattern < SEEN * 1.3 ? +Math.min(3.5, (SEEN * 1.3) / Math.max(0.005, m.pattern)).toFixed(2) : 1
  skins[m.on] = { scan: id, scale: m.scale ?? 1, tint: c.tint, lift: c.lift, ...(grain > 1.05 ? { grain, mean: mean.map((v) => +lin(v).toFixed(4)) } : {}) }
  if (c.odd) console.log(`NOTE  ${m.id} ${m.on.split('|')[0]}: the approved colour ${colourOf(m)} is no natural colour of "${m.is}"; the material keeps its own. Look at the photograph: is it painted ("paint"), or was the colour of the plan wrong?`)
}
for (const p of opt('--off')) { const m = by(p); delete skins[m.on]; delete m.scan; delete m.skin; delete m.art; m.is = 'paint' }
for (const p of opt('--scale')) { const [i, v] = p.split('='), m = by(i); if (!m.scan || !(+v > 0.02 && +v < 50)) { console.error('STOP: --scale 3=0.5, for a surface that has a material'); process.exit(1) } m.scale = +v; await putOn(m, m.scan) }
for (const m of list) { if (m.again && m.scan) await putOn(m, m.scan).catch(() => {}); delete m.again }
for (const p of opt('--pick')) { const [i, v] = p.split('='), m = by(i), id = m.found?.includes(v) ? v : /^[a-z]$/i.test(v ?? '') ? m.found?.[v.toUpperCase().charCodeAt(0) - 65] : undefined; if (!id) { console.error(`STOP: surface ${i} has no ${v}`); process.exit(1) } await putOn(m, id) }
// ---------------------------------------------------------------- pictures, glass and metal are no scans
const PIC = /^\s*(glowing |lit |bright )?(picture|billboard|poster|screen|advert\w*|sign|display|photo\w*)\b\s*:?\s*/i, pics = []
for (const m of list.filter((q) => q.is && !q.scan && !q.skin)) {
  if (PIC.test(m.is)) {
    const look = m.is.replace(PIC, '').trim(), [w, h] = seen.find((v) => v.key === m.on)?.board ?? [1, 1]
    if (look.length < 12) { pics.push(`${m.id}: write what is on it, "screen: perfume advertisement, face of a woman, magenta and gold"`); continue }
    m.art ??= 'surface_' + m.id
    const art = json('art.json', []).filter((d) => d.id !== m.art)
    save('art.json', [...art, { id: m.art, form: h > w * 1.15 ? 'poster' : w > h * 1.9 ? 'banner' : 'picture', look }])
  } else if (/^(\w+ )?(glass|mirror glass|window)$/i.test(m.is.trim())) (m.skin = 'glass'), (skins[m.on] = { rough: 0.04 })
  // a pot or a basin of ceramic has a glaze, no tiles
  else if (known && !m.on.startsWith('the building|') && /\b(ceramic|porcelain|enamel|earthenware|stoneware)\b/i.test(m.is) && !/tile/i.test(m.is)) (m.skin = 'glaze'), (skins[m.on] = { rough: 0.16, metal: 0 })
  else if (/^(\w+ )?(steel|chrome|aluminium|aluminum|metal|brass|copper|bronze|gold|nickel|iron)$/i.test(m.is.trim())) (m.skin = 'metal'), (skins[m.on] = { rough: 0.32, metal: 1 })
}
const PAINT = /^(paint|painted|plain|plastic|lacquer|varnish|none|smooth paint)$/i, failed = []
// paint stays paint: without this line it would take the material of the nearest colour of the same thing
if (known) for (const m of list) if (PAINT.test(m.is.trim()) && !softThing.test(m.on.split('|')[0])) skins[m.on] = {}
for (const m of list) if (m.is && PAINT.test(m.is.trim()) && softThing.test(m.on.split('|')[0]) && m.m2 > 0.15 && !/^(metal|leg)/i.test(m.on)) {
  // a painted sofa does not exist
  console.log(`NOTE  ${m.id} ${m.on.split('|')[0]}: "${m.is}" is no material for a soft thing; "woven fabric" is taken. Better: say which cloth it is (linen, wool, velvet, jute)`)
  m.is = 'woven fabric'
}
for (const m of list.filter((q) => q.is && !q.scan && !q.skin && !PIC.test(q.is) && !PAINT.test(q.is.trim()))) {
  const words = m.is.toLowerCase().replace(/[^\p{L}\d ]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !/^(the|and|with|court|wall|floor|surface|slabs?|panels?|sheets?|solid|smooth|polished|honed|glossy|matt?e?|satin|glazed|modern|natural|real|fine|colou?r(ed)?|red|green|blue|grey|gray|white|black|brown|beige|orange|yellow|tan|light|dark)$/.test(w)),
    hits = new Map(), lists = async (q) => (await Promise.all(SOURCES.filter((s) => s.kinds.includes('texture')).map((s) => s.list('texture', q).catch(() => [])))).flat()
  // all words together first, then each alone: "brushed concrete", then "concrete"
  for (const q of [...new Set([words.join(' '), ...[...words].reverse(), ...(CLOTH.test(m.is) ? (/rug|carpet|jute|sisal/i.test(m.is) ? ['carpet', 'wool', 'fabric'] : ['fabric']) : [])])].filter(Boolean)) {
    const need = q.split(' ')
    for (const v of await lists(q)) {
      const name = `${v.id} ${v.title}`.toLowerCase().replace(/_/g, ' '), rest = `${v.tags} ${v.about}`.toLowerCase(), has = (t, w) => new RegExp('(^|[^a-z])' + w.replace(/s$/, '')).test(t) // whole words: a rug is not in corRUGated iron
      // a floor is laid of boards, a plain piece of wood is not
      const laid = /\bfloor\b/i.test(m.is) && /floor|parquet/.test(name) ? 6 : 0
      const s = laid + words.reduce((t, w) => t + (has(name, w) ? 5 : has(rest, w) ? 2 : 0), 0)
      if (!need.every((w) => has(name + ' ' + rest + ' ' + v.text.toLowerCase(), w))) continue
      // cloth stays cloth, whatever word was found
      if (CLOTH.test(m.is) && !CLOTH.test(name + ' ' + rest)) continue
      const bad = new Set((`${name} ${rest}`.match(dull) ?? []).map((w) => w.toLowerCase())).size
      const odd = /\b(roof|tiles?|planks?|bricks?|pattern|wall ?paper|rocks?|stones?)\b/.test(name) && !/roof|tile|plank|brick|pattern|paper|rock|stone/.test(m.is) ? 3 : 0
      const score = s - (dull.test(m.is) ? 0 : bad * 2.5) - odd + Math.log10(1 + (v.rank ?? 0)) * 0.4
      dull.lastIndex = 0
      if (!hits.has(v.id) || hits.get(v.id).score < score) hits.set(v.id, { v, score })
    }
    if (hits.size >= (known ? 12 : 6)) break
  }
  const best = [...hits.values()].sort((a, b) => b.score - a.score).slice(0, CLOTH.test(m.is) ? 16 : known ? 12 : 6).map((h) => h.v)
  if (!best.length) { failed.push(`${m.id} "${m.is}"`); continue }
  mkdirSync('downloads/thumbs', { recursive: true })
  await Promise.all(best.filter((v) => v.thumb && !existsSync(`downloads/thumbs/${v.id}.img`)).map(async (v) => { const d = await get(v.thumb, 2).catch(() => null); if (d) writeFileSync(`downloads/thumbs/${v.id}.img`, d) }))
  let done = false
  const twin = list.find((q) => q !== m && q.scan && q.is === m.is && q.on.split('|')[0] === m.on.split('|')[0] && !(strain(q.mean ?? [128, 128, 128], colourOf(m)) >= 0.8))
  if (twin) { await putOn(m, twin.scan); m.found = twin.found; continue }
  // a blue denim cannot become beige: what needs a strong other colour turns green or violet. The small pictures show it before anything large is loaded
  if (CLOTH.test(m.is) || WOOD.test(m.is) || (known && !OWN.test(m.is) && !/grass|lawn/.test(m.is))) {
    const cloth = CLOTH.test(m.is), mark = new Map()
    for (const [i, v] of best.entries()) {
      const f = `downloads/thumbs/${v.id}.img`
      if (!existsSync(f) || !readFileSync(f).length) { mark.set(v.id, 50 + i); continue }
      const mean = await meanOf(jpg(readFileSync(f)), true).catch(() => null), coarse = /terrazzo/i.test(m.is) && !/large|coarse|big/i.test(m.is) ? Math.max(0, (await coarseOf(jpg(readFileSync(f))).catch(() => 0)) - 0.08) * 60 : 0
      // wood that is red in one place and black in the next keeps this, whatever colour it is given
      const motley = mean && !cloth && WOOD.test(m.is) ? 5 * (await patternOf(jpg(readFileSync(f)), null).catch(() => ({ motif: 0 }))).motif : 0
      mark.set(v.id, mean ? motley + coarse + i * (cloth ? 0.15 : 0.5) + 4 * strain(mean, colourOf(m)) + (/denim|jeans|leather|lace|sequin/i.test(v.id + v.title) && !/denim|jeans|leather|lace/i.test(m.is) ? 4 : 0) : 50 + i)
    }
    best.sort((a, b) => mark.get(a.id) - mark.get(b.id)).splice(6)
  }
  m.found = best.map((v) => v.id)
  // the best name is not enough: a cloth without a visible weave looks like plastic. Up to four are tried, the first with a clear pattern stays
  const tried = []
  for (const v of best) if (!done && tried.length < 5) try { await putOn(m, v.id); const plain = !CLOTH.test(m.is) || MOTIF.test(m.is) || (m.motif < 0.03 && m.strain < 0.8 && m.pattern < LOUD); tried.push([v.id, plain ? m.pattern : m.strain < 0.8 && m.motif < 0.03 ? 0.01 / m.pattern : m.pattern / 1000]); done = !LIVELY.test(m.is) || (plain && m.pattern >= SEEN) } catch (e) { console.log(`   ${v.id} could not be loaded (${String(e.message).slice(0, 60)}); the next one is taken`) }
  if (!done && tried.length) { const top = tried.sort((p, q) => q[1] - p[1])[0][0]; if (m.scan !== top) await putOn(m, top); done = true; console.log(`NOTE  ${m.id} ${m.on.split('|')[0]}: all scans of "${m.is}" are too quiet or too loud, have a motif nobody asked for or another colour; the clearest plain one is taken${skins[m.on].grain ? ' and its pattern made stronger' : ''}. Another look: --pick, or name the motif ("checked wool")`) }
  if (!done) failed.push(`${m.id} "${m.is}"`)
}
const wantArt = list.filter((m) => m.art && !m.skin)
if (wantArt.length) {
  const { spawnSync } = await import('node:child_process')
  console.log(`${wantArt.length} picture(s) for boards and screens:`)
  spawnSync(process.execPath, ['scripts/paint.mjs'], { stdio: 'inherit' })
  for (const m of wantArt) if (existsSync(`public/art/${m.art}.jpg`)) (m.skin = 'picture'), (skins[m.on] = { art: m.art, glow: /^\s*(glowing|lit|bright|billboard|screen|display|sign|advert)/i.test(m.is) ? 1.6 : 0 })
  else pics.push(`${m.id}: no picture yet. Make it with your image tool from the prompt above and save it as art/mine/${m.art}.png`)
}
save(F, list); save(SKINS, Object.fromEntries(Object.entries(skins).filter(([k]) => list.some((m) => m.on === k))))
// ---------------------------------------------------------------- 3. the sheet: every candidate in the colour of the surface
const chosen = list.filter((m) => m.found?.length)
if (chosen.length) {
  const thumbs = {}, want = [...new Set(chosen.flatMap((m) => m.found))]
  for (const id of want) if (existsSync(`downloads/thumbs/${id}.img`) && readFileSync(`downloads/thumbs/${id}.img`).length) thumbs[id] = jpg(readFileSync(`downloads/thumbs/${id}.img`))
  const rows = await Promise.all(chosen.map(async (m) => ({ id: m.id, on: m.on, is: m.is, colour: colourOf(m), scan: m.scan, found: await Promise.all(m.found.map(async (id) => ({ id, pic: thumbs[id] }))) })))
  const url = await page.evaluate(async (rows) => {
    const w = 210, c = Object.assign(document.createElement('canvas'), { width: 7 * w, height: rows.length * 246 }), g = c.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
    for (const [y, r] of rows.entries()) {
      g.fillStyle = r.colour; g.fillRect(4, y * 246 + 26, w - 10, 190); g.fillStyle = '#111'; g.font = 'bold 15px sans-serif'; g.fillText(`${r.id}  ${r.on.split('|')[0]}: ${r.is}`, 6, y * 246 + 18, 7 * w - 12); g.font = '13px sans-serif'; g.fillText('approved colour', 8, y * 246 + 234)
      for (const [i, f] of r.found.entries()) {
        const x = (i + 1) * w, p = f.pic && (await createImageBitmap(await (await fetch(f.pic)).blob()).catch(() => null))
        if (p) {
          g.drawImage(p, p.width * 0.2, p.height * 0.2, p.width * 0.6, p.height * 0.6, x + 4, y * 246 + 26, w - 10, 190)
          // every point times the same factor, so that the middle colour is the approved one
          const im = g.getImageData(x + 4, y * 246 + 26, w - 10, 190), d = im.data, m = [0, 0, 0], k = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), want = [1, 3, 5].map((q) => k(parseInt(r.colour.slice(q, q + 2), 16)))
          for (let q = 0; q < d.length; q++) if (q % 4 < 3) m[q % 4] += k(d[q]) / (d.length / 4)
          for (let q = 0; q < d.length; q++) if (q % 4 < 3) { const v = Math.min(1, (k(d[q]) * want[q % 4]) / Math.max(0.004, m[q % 4])); d[q] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) }
          g.putImageData(im, x + 4, y * 246 + 26)
        }
        if (f.id === r.scan) { g.strokeStyle = '#0a0'; g.lineWidth = 5; g.strokeRect(x + 5, y * 246 + 27, w - 12, 188) }
        g.fillStyle = '#111'; g.fillText(`${'ABCDEF'[i]}  ${f.id}`, x + 6, y * 246 + 234, w - 12)
      }
    }
    return c.toDataURL('image/jpeg', 0.88)
  }, rows)
  mkdirSync('downloads', { recursive: true })
  writeFileSync('downloads/materials.jpg', Buffer.from(url.split(',')[1], 'base64'))
}
await browser.close()
const open = list.filter((m) => !m.is), share = list.filter((m) => m.scan || m.skin).reduce((t, m) => t + m.m2, 0) / (list.reduce((t, m) => t + m.m2, 0) || 1)
for (const m of list) console.log(`${String(m.id).padStart(3)}  ${m.on.replace('|', '  ').padEnd(46)} ${String(m.m2).padStart(8)} m2  ${(m.where ?? '').padEnd(26)} ${!m.is ? 'WHAT IS IT MADE OF?' : m.skin ? `${m.is.slice(0, 50)}  ->  ${m.skin}` : m.scan ? `${m.is}  ->  ${m.scan}${m.scale ? ' x ' + m.scale : ''}` : m.is}`)
if (pics.length) console.log('\nPICTURES MISSING\n  ' + pics.join('\n  '))
if (failed.length) console.log(`\nFAIL  nothing found for ${failed.join(', ')}. Say it with one more common word (clay -> soil, sand), or npm run surface makes one.`)
if (open.length) console.log(`\nOPEN the main photograph and fill in "is" in ${F} for ${open.length} surface(s): what is it made of there? Two words, "brushed concrete". Only what is really smooth paint or plastic: "paint". Then npm run materials again.`)
else if (chosen.length) console.log(`\n${Math.round(share * 100)} % of these surfaces have a real material now. OPEN downloads/materials.jpg: each row one surface, green = chosen. Does another one look more like the photograph?  npm run materials -- --pick 3=C\nThen  npm run try -- 01  and OPEN it. Pattern too large or small?  npm run materials -- --scale 3=0.5`)
record('materials', !open.length && !failed.length && !pics.length, { share, open: open.length, paint: list.filter((m) => PAINT.test(m.is.trim())).map((m) => [m.on, m.m2]), scans: list.filter((m) => m.scan).length })
process.exit(open.length || failed.length || pics.length ? 1 : 0)
