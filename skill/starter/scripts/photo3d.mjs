// npm run photo3d -- "<name>" [--photo=refs/07.jpg]     One object out of ONE photograph. You point, the tool measures, builds and gives marks.
// It says itself what to do next; run the same command again until it says PASS or STOP. --back = the best version so far.
// Several at once:  npm run photo3d -- "palm" "vase" "lamp" --photo=refs/07.jpg     then  npm run photo3d -- --all  (every one that has no PASS yet).
// Each object has its own folder photo3d/<name>/, so several agents can also work at the same time, one object each.
// Shapes and pictures: Prisma (github.com/Mdx2025/prisma-render, Apache-2.0). Also works alone, without a scene around it.
import { cropSource, requirePhoto } from './evidence.mjs'
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { relative, resolve } from 'node:path'
import { launch } from './browser.mjs'
import { readGlb, writeGlb } from './glb.mjs'
import { slug } from './items.mjs'
import { FORM, FORMS, GROWS, grow, rod } from './leaves.mjs'
import { light, prisma, saveJson, setup } from './prisma.mjs'

const args = process.argv.slice(2), name = args.find((a) => !a.startsWith('--')), opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3)
const IS = { round: 'turned round an axis: pot, vase, bottle, cup, lamp foot, plate, bowl. The tool takes the outline from the photograph', box: 'straight sides: case, book, shelf, table top', tube: 'bent or straight rod: handle, spout, leg, cable. Give "points" and "thick"', soft: 'no axis and no straight side: figure, fruit, cushion, stone, bag. Rounded out of its outline', flat: 'a thin thing with an outline: sign, tool, plate on edge', leaves: 'all leaves and twigs of a plant, as ONE part' }
const MADE = [[/polish\w* (stainless |chrome )?(steel|metal|alumin|iron|silver)/i, 1, 0.13], [/glaz|porcelain|ceramic|enamel|lacquer/i, 0, 0.2], [/terracotta|clay|stone|concrete|earth|soil|plaster/i, 0, 0.85], [/chrome|mirror/i, 1, 0.08], [/brass|gold|copper|bronze/i, 1, 0.28], [/steel|iron|alumin|metal|silver|tin/i, 1, 0.34], [/polish|varnish/i, 0, 0.3], [/wood|bamboo|wicker/i, 0, 0.6], [/rubber/i, 0, 0.75], [/plastic|vinyl/i, 0, 0.42], [/leather/i, 0, 0.5], [/fabric|cloth|wool|felt|paper|card/i, 0, 0.92], [/leaf|leaves|plant/i, 0, 0.45], [/fruit|food|wax|soap/i, 0, 0.45]]
const stop = (t) => { console.log(t); process.exit(1) }
const names = args.filter((a) => !a.startsWith('--'))
if (args.includes('--all') || names.length > 1) {
  const get = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return {} } }, list = names.length ? names : (existsSync('photo3d') ? readdirSync('photo3d') : []).filter((d) => existsSync(`photo3d/${d}/object.json`) && !get(`photo3d/${d}/state.json`).pass)
  if (!list.length) { console.log('Every object has its PASS.'); process.exit(0) }
  const missing = setup()
  if (missing) stop('STOP: ' + missing)
  const todo = [...list], bad = [], work = async () => { while (todo.length) { const n = todo.shift(), c = spawn(process.execPath, [process.argv[1], n, ...args.filter((a) => a.startsWith('--') && a !== '--all')]); let t = ''; c.stdout.on('data', (d) => (t += d)); c.stderr.on('data', (d) => (t += d)); const code = await new Promise((r) => c.on('close', r)); if (code) bad.push(n); console.log(`\n===== ${n}\n${t.trim()}`) } }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2))) }, work))
  console.log(`\n${list.length - bad.length} of ${list.length} without FAIL.${bad.length ? ` Still open: ${bad.join(', ')}. Repair one thing in each object.json, then  npm run photo3d -- --all` : ''}`)
  process.exit(bad.length ? 1 : 0)
}
if (!name) stop(`npm run photo3d -- "<name>" --photo=<photograph>     builds one object out of one photograph`)
const id = slug(name).replaceAll('-', '_').replace(/[^a-z0-9_]/g, '') || 'thing', DIR = `photo3d/${id}/`, F = DIR + 'object.json', ST = DIR + 'state.json', again = `npm run photo3d -- "${name}"`,
  json = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch (e) { if (existsSync(f)) stop(`FAIL  ${f} cannot be read: ${e.message}`); return d } }
mkdirSync(DIR, { recursive: true })
const st = json(ST, { runs: 0, best: null, still: 0 }), keep = () => writeFileSync(ST, JSON.stringify(st, null, 1))
if (args.includes('--back')) {
  if (!st.best) stop('There is no earlier version yet.')
  for (const f of ['object.json', 'model.glb', 'look.jpg']) copyFileSync(DIR + 'best/' + f, DIR + f)
  st.still = 0; keep()
  stop(`The best version (${st.best.total} points) is back. OPEN ${DIR}look.jpg`)
}
const given = opt('photo') ?? json(F, {}).photo ?? [`refs/items/${slug(name)}.jpg`, `refs/items/mine/${slug(name)}.jpg`].find(existsSync)
if (!given || !existsSync(given)) stop(`Which photograph? ${given ? given + ' does not exist. ' : ''}${again} --photo=refs/07.jpg
A good one shows the WHOLE object, from the side at its own height (not from above), nothing in front of it, and a quiet background.
None like that? Ask the user for one, or:  npm run refs -- "<object> white background"`)
const location = relative(process.cwd(), given).replaceAll('\\', '/')
const numbered = location.match(/^refs\/(\d\d)\.jpg$/)
if (numbered) requirePhoto(numbered[1])
else if (location.startsWith('refs/') && !cropSource(given)) stop('Use a reviewed original or a fresh npm run item crop from one. Generated or unverified images cannot supply measurements.')
const missing = setup()
if (missing) stop('STOP: ' + missing)
const url = (f) => `data:image/${/png$/i.test(f) ? 'png' : 'jpeg'};base64,${readFileSync(f).toString('base64')}`, bytes = (d) => Buffer.from(d.split(',')[1], 'base64')
const b = await launch(), page = await b.newPage(), end = async (t, code = 1) => { await b.close(); console.log(t); process.exit(code) }

// 1. the photograph with a grid: places are read off, not guessed
const gridOf = (f) => page.evaluate(async (src) => {
    const p = await createImageBitmap(await (await fetch(src)).blob()), k = 1100 / Math.max(p.width, p.height), w = Math.round(p.width * k), h = Math.round(p.height * k), m = 34, c = Object.assign(document.createElement('canvas'), { width: w + m, height: h + m }), g = c.getContext('2d')
    g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(p, m, m, w, h)
    g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
    for (let i = 0; i <= 20; i++) for (const v of [0, 1]) {
      const q = m + (i / 20) * (v ? h : w)
      g.strokeStyle = i % 2 ? 'rgba(255,255,255,.28)' : 'rgba(255,40,40,.75)'; g.lineWidth = i % 2 ? 1 : 1.5
      g.beginPath(); v ? (g.moveTo(m, q), g.lineTo(c.width, q)) : (g.moveTo(q, m), g.lineTo(q, c.height)); g.stroke()
      if (i % 2 === 0) { g.fillStyle = '#fff'; g.fillText(String(i * 5), v ? 17 : Math.min(c.width - 14, q), v ? Math.min(c.height - 9, q) : 17) }
    }
    return c.toDataURL('image/jpeg', 0.9)
  }, url(f))
if (!existsSync(F) || (opt('photo') && json(F, {}).photo !== given)) {
  writeFileSync(DIR + 'grid.jpg', bytes(await gridOf(given)))
  writeFileSync(F, JSON.stringify({ photo: given, height: 0, heightFrom: '', subject: [0, 0, 0, 0], parts: [{ name: '', is: '', where: [0, 0, 0, 0], madeOf: '' }] }, null, 1))
  await end(`OPEN ${DIR}grid.jpg: the photograph with numbers, 0 to 100 from left to right and from top to bottom.
Seen from above, or something in front of the object? Then take another photograph now: ${again} --photo=...
Fill in ${F}:
  height       of the whole object in METRES, and heightFrom: where you know it from (npm run size, the maker, a thing beside it)
  subject      [left, top, width, height] of the whole object, read off the grid, a little too large rather than too small
  parts        2 to 12 parts, the largest first. For each:
    name, madeOf   two words: "yellow plastic", "glazed ceramic", "brushed steel", "oak wood"
    where          [left, top, width, height] of this part alone
    is             one of:
${Object.entries(IS).map(([k, t]) => `                   ${k.padEnd(8)}${t}`).join('\n')}
    more, only when needed:
      outline: [[x,y],...]  soft, flat: 5 to 24 places along its WHOLE edge, one after the other all round, also where another part hides it. The line through them becomes smooth.
                            round: 3 to 12 places along ONE side edge, from top to bottom. Use it for every part that something else covers, and for every smooth body of a machine
      round: 1              box: how round its upright edges are, seen from above. 0 = sharp, 1 = half circles
      colour: "#1c1c1c"     only when the photograph does not show the part itself
      hollow: true          round and open at the top (pot, cup, vase)
      depth: 0.5            how deep it is compared with its width (1 = as deep as wide)
      back: 0.3             lies behind (+) or before (-) the middle, in widths of the whole object
      points: [[x,y],...]   tube: 2 to 8 places along its middle;  thick: 2, or [4, 2] from the first to the last place (in % of the picture's width)
      strands: 3, turns: 1  tube: several rods wound round each other (rope, braided trunk). turns = how often ONE strand goes all the way round, count it: a braided trunk 0.5 to 1.5
  for leaves always:
      grows                 "single" = leaves one by one; "fan" = several leaves from ONE point, like a hand; "feather" = small leaves on both sides of a rib, like a palm or a fern
      per                   fan: leaves in one fan. feather: leaves on ONE side of the rib
      form                  ${FORMS.join(', ')} (lance = widest in the first half, drop = widest near the tip)
      show: [{ "from": [x,y], "to": [x,y], "width": 3 }, ...]   1 to 4 leaves that are well visible, nothing in front of them, seen flat, dull, without a bright reflection: from its stalk to its tip, and its width (in % of the picture's width).
                            Size and surface of all leaves come from these. Leaves of different colours: show one of each
      skin: "plain"         one colour. Without it the surface comes out of the photograph
A plant in a pot: the pot (round, hollow), the trunk if one sees it (tube), the leaves. The earth comes by itself.
Then:  ${again}`, 0)
}

// 1b. more sides of the SAME object: then its depth is measured, not guessed
const VIEWS = ['side', 'top'], asked = VIEWS.filter((v) => opt(v))
if (asked.length) {
  const o = json(F), t = []
  for (const v of asked) {
    const f = relative(process.cwd(), opt(v)).replaceAll('\\', '/'), n = f.match(/^refs\/(\d\d)\.jpg$/)
    if (!existsSync(f)) await end(`${f} does not exist`)
    if (n) requirePhoto(n[1])
    writeFileSync(`${DIR}grid-${v}.jpg`, bytes(await gridOf(f)))
    o.views = { ...o.views, [v]: { photo: f, subject: [0, 0, 0, 0], middle: 0, ...(v === 'side' ? { from: 'right' } : {}) } }
    t.push(v === 'side' ? `OPEN ${DIR}grid-side.jpg. In "views"."side":
  subject   [left, top, width, height] of the whole object there: top = its highest place, top + height = where it stands
  middle    x of the line that halves the object there (left half = mirrored right half)
  from      "right" when it is seen from the right end of ${DIR}grid.jpg, "left" from the left end` : `OPEN ${DIR}grid-top.jpg. In "views"."top":
  subject   [left, top, width, height] of the whole object there. It must lie as in ${DIR}grid.jpg: the same end on the left, its front below. Otherwise turn the picture first
  middle    y of the line that halves the object there`)
  }
  saveJson(F, o)
  await end(`${t.join('\n')}
Then give every part that you can see there, in "parts" of ${F}:
${asked.map((v) => `  "${v}": [[x,y],...]   4 to 24 places all round its edge in grid-${v}.jpg, also where something covers it. For a tube: the places of its "points", in the same order`).join('\n')}
It must be the same model of the object, seen straight, not from an angle. "depth" and "back" of these parts are no longer used.
A part that only this view shows: add it, with its "outline" where it lies hidden in grid.jpg, and "colour": "#1c1c1c".
Then:  ${again}`, 0)
}

// 2. is the form complete?
const O = json(F), bad = [], okBox = (w) => Array.isArray(w) && w.length === 4 && w.every((v) => Number.isFinite(v) && v >= 0 && v <= 100) && w[2] > 0.5 && w[3] > 0.5 && w[0] + w[2] <= 101 && w[1] + w[3] <= 101
if (!(O.height > 0.005 && O.height < 60)) bad.push('"height" in metres is missing')
else if (String(O.heightFrom ?? '').length < 6) bad.push('"heightFrom": where do you know the height from?')
if (!okBox(O.subject)) bad.push('"subject" must be [left, top, width, height] in %')
if (!O.parts?.length) bad.push('no parts')
for (const [i, p] of (O.parts ?? []).entries()) {
  const n = `part ${i + 1}${p.name ? ` "${p.name}"` : ''}: `
  if (!p.name) bad.push(n + 'needs a name')
  else p.name = String(p.name).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `part_${i + 1}` // the engine knows only simple names
  if (!IS[p.is]) bad.push(n + `"is" must be one of ${Object.keys(IS).join(', ')}`)
  if (p.outline) {
    const ok = Array.isArray(p.outline) && p.outline.length >= (p.is === 'round' ? 3 : 5) && p.outline.every((q) => Array.isArray(q) && q.length === 2 && q.every((v) => v >= 0 && v <= 100))
    if (!ok || !['round', 'soft', 'flat'].includes(p.is)) bad.push(n + '"outline": only for round (3 or more places along ONE edge, from top to bottom), soft and flat (5 or more places all round), each [x,y] in %')
    else if (p.is !== 'round') { const xs = p.outline.map((q) => q[0]), ys = p.outline.map((q) => q[1]); p.where = [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)] }
  }
  if (!okBox(p.where) && p.is !== 'tube') bad.push(n + '"where" must be [left, top, width, height] in %')
  if (String(p.madeOf ?? '').length < 3) bad.push(n + '"madeOf" is missing')
  if (p.is === 'tube' && !(p.points?.length >= 2 && [p.thick].flat().every((v) => v > 0))) bad.push(n + 'a tube needs "points" and "thick"')
  if (p.is === 'soft' && !p.outline && /enamel|lacquer|steel|metal|chrome|alumin|plastic|glass|polish/i.test(p.madeOf ?? '')) bad.push(n + 'a smooth body needs its "outline": 8 to 24 places [x,y] along its WHOLE edge, one after the other all round, read off the grid. Cut out of the photograph it becomes lumpy')
  if (p.is === 'leaves') {
    if (!FORMS.includes(p.form)) bad.push(n + `"form" must be one of ${FORMS.join(', ')}`)
    if (!GROWS.includes(p.grows)) bad.push(n + `"grows" must be one of ${GROWS.join(', ')}`)
    if (p.grows !== 'single' && !(p.per >= 2 && p.per <= 40)) bad.push(n + '"per" is missing: how many leaves')
    if (!p.show?.length || p.show.some((s) => !(s.from?.length === 2 && s.to?.length === 2 && s.width > 0.05) || Math.hypot(s.from[0] - s.to[0], s.from[1] - s.to[1]) < 0.4)) bad.push(n + '"show" needs 1 to 4 leaves: { from: [x,y], to: [x,y], width }')
  }
}
if (new Set((O.parts ?? []).map((p) => p.name)).size < (O.parts ?? []).length) bad.push('two parts have the same name')
for (const v of VIEWS) {
  const V = O.views?.[v], used = (O.parts ?? []).filter((p) => p[v])
  if (!V) { if (used.length) bad.push(`"${v}" of part "${used[0].name}": there is no such photograph yet: ${again} --${v}=refs/NN.jpg`); continue }
  if (!existsSync(V.photo ?? '')) bad.push(`"views"."${v}": the photograph does not exist`)
  if (!okBox(V.subject)) bad.push(`"views"."${v}": "subject" must be [left, top, width, height] in %`)
  if (!(V.middle > 0 && V.middle < 100)) bad.push(`"views"."${v}": "middle" is missing`)
  if (!used.length) bad.push(`"views"."${v}": no part has "${v}": [[x,y],...] yet`)
  for (const p of used) {
    if (p.is === 'soft' && !p.outline) bad.push(`part "${p.name}": with "${v}" it also needs its "outline" in grid.jpg`)
    if (p.is === 'leaves') bad.push(`part "${p.name}": leaves need no "${v}"`)
    else if (!Array.isArray(p[v]) || !p[v].every((q) => q?.length === 2 && q.every((n) => n >= 0 && n <= 100)) || (p.is === 'tube' ? p[v].length !== p.points?.length : p[v].length < 4)) bad.push(`part "${p.name}": "${v}" needs ${p.is === 'tube' ? 'as many places as "points"' : '4 or more places [x,y] all round its edge'}`)
  }
}
if (bad.length) await end(`${bad.map((t) => 'FAIL  ' + t).join('\n')}\nCorrect ${F} (places: ${DIR}grid.jpg), then ${again}`)

// 3. cut out of the photograph: outline, colours, a surface without the light of the photograph
const N = 720
const cut = await page.evaluate(async ([src, box, parts, N]) => {
  const p = await createImageBitmap(await (await fetch(src)).blob()), k = N / Math.max(p.width, p.height), w = Math.round(p.width * k), h = Math.round(p.height * k), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true })
  g.imageSmoothingQuality = 'high'; g.drawImage(p, 0, 0, w, h)
  const im = g.getImageData(0, 0, w, h), d = im.data, n = w * h, B = [(box[0] / 100) * w, (box[1] / 100) * h, ((box[0] + box[2]) / 100) * w, ((box[1] + box[3]) / 100) * h], within = (x, y, q = 0) => x >= B[0] - q && x < B[2] + q && y >= B[1] - q && y < B[3] + q
  let back = new Uint8Array(n), how = 'plain'
  // a quiet background: everything that hangs together with the border and changes softly
  {
    // the background is what the edge of the WHOLE photograph shows, row by row (wall above, table below); neighbours of the object are not background, only outside
    const todo = [], med = (v) => v.sort((a, b) => a - b)[v.length >> 1], rowOf = [], side = Math.max(4, Math.round(w * 0.035))
    let rough = 0
    for (let y = 0; y < h; y++) { const c = [0, 1, 2].map((e) => { const v = []; for (let x = 0; x < side; x++) v.push(d[(y * w + x) * 4 + e], d[(y * w + w - 1 - x) * 4 + e]); return med(v) }); rowOf.push(c); for (const x of [1, side, w - 2, w - 1 - side]) if (Math.hypot(...c.map((v, e) => v - d[(y * w + x) * 4 + e])) > 34) rough++ }
    if (rough / h / 4 > 0.2) how = 'busy'
    const off = (i) => { const c = rowOf[(i / w) | 0]; return Math.abs(d[i * 4] - c[0]) + Math.abs(d[i * 4 + 1] - c[1]) + Math.abs(d[i * 4 + 2] - c[2]) }, seen = (i, q) => { let a = 0; for (let e = 0; e < 3; e++) a += Math.abs(d[i * 4 + e] - d[q * 4 + e]); return a < 15 && off(i) < 80 }
    if (how === 'plain') {
      for (let y = 0; y < h; y++) for (const x of [0, w - 1]) if (off(y * w + x) < 60) (back[y * w + x] = 1), todo.push(y * w + x)
      while (todo.length) { const q = todo.pop(), x = q % w; for (const v of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if (v >= 0 && v < n && !back[v] && seen(v, q)) (back[v] = 1), todo.push(v) }
      for (let i = 0; i < n; i++) if (!back[i] && off(i) < 26) back[i] = 1 // gaps between leaves
    }
    for (let i = 0; i < n; i++) if (!within(i % w, (i / w) | 0)) back[i] = 1
  }
  // what lies outside of every part and is only a little darker than what surrounds the object is its shadow
  const mine = new Uint8Array(n)
  for (const q of parts) if (q.where) for (let y = Math.max(0, Math.floor(((q.where[1] - 1.5) / 100) * h)); y < Math.min(h, ((q.where[1] + q.where[3] + 1) / 100) * h); y++) for (let x = Math.max(0, Math.floor(((q.where[0] - 1.5) / 100) * w)); x < Math.min(w, ((q.where[0] + q.where[2] + 1.5) / 100) * w); x++) mine[y * w + x] = 1
  if (how === 'plain') for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (back[i] || mine[i]) continue; const a = y * w + Math.max(0, Math.floor(B[0]) - 3), z = y * w + Math.min(w - 1, Math.ceil(B[2]) + 3), m = Math.min(...[a, z].map((o) => Math.abs(d[i * 4] - d[o * 4]) + Math.abs(d[i * 4 + 1] - d[o * 4 + 1]) + Math.abs(d[i * 4 + 2] - d[o * 4 + 2]))); if (m < 110) back[i] = 1 }
  let part = 0
  for (let i = 0; i < n; i++) if (!back[i]) part++
  // a busy one: which colours are typical inside the parts, which outside the subject? Repeated, each point decided with its neighbours
  if (how === 'busy' || part < n * 0.01) {
    how = 'busy'
    const bin = (i) => ((d[i * 4] >> 4) << 8) | ((d[i * 4 + 1] >> 4) << 4) | (d[i * 4 + 2] >> 4), inPart = new Uint8Array(n)
    for (const q of parts) if (q.where) for (let y = Math.floor((q.where[1] / 100) * h); y < Math.min(h, ((q.where[1] + q.where[3]) / 100) * h); y++) for (let x = Math.floor((q.where[0] / 100) * w); x < Math.min(w, ((q.where[0] + q.where[2]) / 100) * w); x++) inPart[y * w + x] = 1
    for (const q of parts) if (q.points) for (let j = 1; j < q.points.length; j++) for (let t = 0; t <= 60; t++) { const X = ((q.points[j - 1][0] + ((q.points[j][0] - q.points[j - 1][0]) * t) / 60) / 100) * w, Y = ((q.points[j - 1][1] + ((q.points[j][1] - q.points[j - 1][1]) * t) / 60) / 100) * h, R = (Math.max(...[q.thick].flat()) / 200) * w * 1.3; for (let y = Math.max(0, Math.floor(Y - R)); y < Math.min(h, Y + R); y++) for (let x = Math.max(0, Math.floor(X - R)); x < Math.min(w, X + R); x++) inPart[y * w + x] = 1 }
    let fg = new Float32Array(n)
    for (let i = 0; i < n; i++) fg[i] = inPart[i] ? 0.75 : 0.02
    for (let turn = 0; turn < 6; turn++) {
      const H = [new Float32Array(4096), new Float32Array(4096)], S = [1e-6, 1e-6]
      for (let i = 0; i < n; i++) { const q = bin(i); H[0][q] += fg[i]; H[1][q] += 1 - fg[i]; S[0] += fg[i]; S[1] += 1 - fg[i] }
      const soft = H.map((T) => { const o = new Float32Array(4096); for (let r = 0; r < 16; r++) for (let q = 0; q < 16; q++) for (let e = 0; e < 16; e++) { let s = 0; for (const [a, z, v, W] of [[0, 0, 0, 3], [1, 0, 0, 1], [-1, 0, 0, 1], [0, 1, 0, 1], [0, -1, 0, 1], [0, 0, 1, 1], [0, 0, -1, 1]]) { const R = r + a, G = q + z, E = e + v; if (R >= 0 && R < 16 && G >= 0 && G < 16 && E >= 0 && E < 16) s += W * T[(R << 8) | (G << 4) | E] } o[(r << 8) | (q << 4) | e] = s } return o })
      const pr = new Float32Array(n)
      for (let i = 0; i < n; i++) { const q = bin(i), a = soft[0][q] / S[0], z = soft[1][q] / S[1]; pr[i] = inPart[i] ? a / (a + z + 1e-9) : 0.02 }
      const R = 3, I = new Float64Array((w + 1) * (h + 1))
      for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += pr[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s } }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.max(0, x - R), z = Math.min(w, x + R + 1), t = Math.max(0, y - R), u = Math.min(h, y + R + 1); fg[y * w + x] = 0.35 * pr[y * w + x] + (0.65 * (I[u * (w + 1) + z] - I[t * (w + 1) + z] - I[u * (w + 1) + a] + I[t * (w + 1) + a])) / ((z - a) * (u - t)) }
    }
    for (let i = 0; i < n; i++) back[i] = fg[i] > 0.5 ? 0 : 1
    for (let k = 0; k < 2; k++) { const o = back.slice(); for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { let s = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) s += o[(y + j) * w + x + i]; back[y * w + x] = s > 12 ? 1 : 0 } }
  }
  // turned things (pot, vase): both sides have an edge at the same distance from the axis. That is found even when white stands before white
  const turned = {}
  for (const q of parts) if (q.is === 'round' && !q.outline) {
    const a = Math.max(1, Math.round((q.where[0] / 100) * w)), z = Math.min(w - 2, Math.round(((q.where[0] + q.where[2]) / 100) * w)), t = Math.max(0, Math.round((q.where[1] / 100) * h)), u = Math.min(h, Math.round(((q.where[1] + q.where[3]) / 100) * h)), top = Math.ceil(((z - a) / 2) * 1.12), I = (x, y) => (Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))) * 4
    const step = (x, y) => { let v = 0; for (let e = 0; e < 3; e++) { let m = 0; for (const j of [-1, 0, 1]) m += d[I(x + 2, y + j) + e] + d[I(x + 1, y + j) + e] - d[I(x - 1, y + j) + e] - d[I(x - 2, y + j) + e]; v += Math.abs(m) } return Math.min(90, v / 6) }
    let best = null
    for (let s = -3; s <= 3; s++) {
      const axis = Math.round((a + z) / 2) + s * Math.max(1, Math.round((z - a) / 90)), H = u - t, cost = [], from = []
      for (let y = 0; y < H; y++) {
        const c = new Float32Array(top + 1).fill(1e9), f = new Int16Array(top + 1)
        for (let r = 2; r <= top; r++) {
          const l = step(axis - r, t + y), k = step(axis + r, t + y), gain = Math.min(l, k) * 1.5 + (l + k) * 0.25
          if (!y) { c[r] = -gain; continue }
          for (let o = Math.max(2, r - 9); o <= Math.min(top, r + 9); o++) { const v = cost[y - 1][o] + Math.abs(o - r) * (y < H * 0.12 || y > H * 0.86 ? 1.6 : how === 'busy' ? 14 : 5); if (v < c[r]) (c[r] = v), (f[r] = o) }
          c[r] -= gain
        }
        cost.push(c); from.push(f)
      }
      let r = 2; for (let i = 2; i <= top; i++) if (cost[H - 1][i] < cost[H - 1][r]) r = i
      if (!best || cost[H - 1][r] < best.cost) { const R = []; const v = cost[H - 1][r]; for (let y = H - 1; y >= 0; y--) { R[y] = r; r = from[y][r] } best = { cost: v, axis, R } }
    }
    turned[q.name] = { axis: best.axis, t, R: best.R }
    // the outline belongs to the object; what lies beside it in the box does not, unless another part is there
    const other = parts.filter((o) => o !== q && o.where).map((o) => [(o.where[0] / 100) * w, (o.where[1] / 100) * h, ((o.where[0] + o.where[2]) / 100) * w, ((o.where[1] + o.where[3]) / 100) * h])
    best.R.forEach((r, i) => { const y = t + i; for (let x = Math.max(0, a - 12); x < Math.min(w, z + 12); x++) if (Math.abs(x + 0.5 - best.axis) <= r) back[y * w + x] = 0; else if (!other.some((o) => x >= o[0] && x < o[2] && y >= o[1] && y < o[3])) back[y * w + x] = 1 })
    for (let y = u; y < h; y++) for (let x = Math.max(0, a - 12); x < Math.min(w, z + 12); x++) if (!other.some((o) => x >= o[0] && x < o[2] && y >= o[1] && y < o[3])) back[y * w + x] = 1
  }
  // a trunk or a leg is solid
  for (const q of parts) if (q.is === 'tube' && Math.min(...[q.thick].flat()) > 1.5) for (let j = 1; j < q.points.length; j++) for (let s = 0; s <= 200; s++) { const [e, f] = [q.points[j - 1], q.points[j]], X = ((e[0] + ((f[0] - e[0]) * s) / 200) / 100) * w, Y = ((e[1] + ((f[1] - e[1]) * s) / 200) / 100) * h, r = (Math.min(...[q.thick].flat()) / 200) * w * 0.8; for (let y = Math.floor(Y - 1); y <= Y + 1; y++) for (let x = Math.ceil(X - r); x <= X + r; x++) if (x >= 0 && x < w && y >= 0 && y < h) back[y * w + x] = 0 }
  // only pieces that matter; small holes inside belong to it
  const lab = new Int32Array(n), size = [0]
  for (let i = 0; i < n; i++) if (!lab[i]) { const v = size.length, kind = back[i], q = [i]; let s = 0; lab[i] = v; while (q.length) { const a = q.pop(), x = a % w; s++; for (const o of [x ? a - 1 : -1, x < w - 1 ? a + 1 : -1, a - w, a + w]) if (o >= 0 && o < n && !lab[o] && back[o] === kind) (lab[o] = v), q.push(o) } size.push(s) }
  let main = 1
  for (let i = 0; i < n; i++) if (!back[i] && size[lab[i]] > size[main]) main = lab[i]
  for (let i = 0; i < n; i++) if (!back[i] && size[lab[i]] < size[main] * 0.004) back[i] = 1
  for (let i = 0; i < n; i++) if (back[i] && size[lab[i]] < n * (how === 'busy' ? 0.0012 : 0.00005)) back[i] = 0
  let [x0, x1, y0, y1, count] = [w, 0, h, 0, 0]
  for (let i = 0; i < n; i++) if (!back[i]) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); count++ }
  const show = new ImageData(new Uint8ClampedArray(d), w, h)
  for (let i = 0; i < n; i++) if (back[i]) (show.data[i * 4] = 255), (show.data[i * 4 + 1] = 60), (show.data[i * 4 + 2] = 220)
  g.putImageData(show, 0, 0)
  const check = c.toDataURL('image/jpeg', 0.9)
  let m = ''
  for (let i = 0; i < n; i++) m += back[i] ? '0' : '1'
  // pixels as text: base64 of raw RGB
  let raw = ''
  for (let i = 0; i < n; i++) raw += String.fromCharCode(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])
  return { turned, w, h, mask: m, rgb: btoa(raw), how, check, x0, x1: x1 + 1, y0, y1: y1 + 1, share: count / ((B[2] - B[0]) * (B[3] - B[1])), touches: x0 <= 1 || y0 <= 1 || x1 >= w - 2 || y1 >= h - 2 }
}, [url(given), O.subject, O.parts, N])
writeFileSync(DIR + 'cut.jpg', bytes(cut.check))
/** a smooth line through the places that were pointed at */
const curve = (P, closed) => P.flatMap((_, i) => {
  if (!closed && i === P.length - 1) return [P[i]]
  const g = (k) => (closed ? P[(k + P.length) % P.length] : P[Math.max(0, Math.min(P.length - 1, k))]), [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]
  // an edge that turns sharply stays sharp: the tangent becomes shorter there
  const bend = (o, p, q) => { const u = [p[0] - o[0], p[1] - o[1]], v = [q[0] - p[0], q[1] - p[1]], k = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v) || 1); return k > 0.35 ? 0.5 : k > 0 ? 0.25 : 0.05 }, L = Math.hypot(c[0] - b[0], c[1] - b[1]), way = (o, q, k) => { const m = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1; return [((q[0] - o[0]) / m) * L * 2 * k, ((q[1] - o[1]) / m) * L * 2 * k] }
  const t0 = way(a, c, bend(a, b, c)), t1 = way(b, d, bend(b, c, d))
  return Array.from({ length: 12 }, (_, j) => { const t = j / 12, t2 = t * t, t3 = t2 * t; return [0, 1].map((e) => (2 * t3 - 3 * t2 + 1) * b[e] + (t3 - 2 * t2 + t) * t0[e] + (3 * t2 - 2 * t3) * c[e] + (t3 - t2) * t1[e]) })
})
const { w, h } = cut, M = Uint8Array.from(cut.mask, (c) => +c), RGB = Buffer.from(cut.rgb, 'base64')
if (!(cut.share > 0.04) || cut.share > 0.985) await end(`FAIL  the object could not be cut out of its background. OPEN ${DIR}cut.jpg (pink = background).
Another photograph with a quiet background helps most. Find a reviewed detail photograph or model the approved design with CAD.`)

// 4. measure and build. Metres per pixel come from the height of the outline
// a pot with a plant: where trunk or leaves hide its rim the outline jumps to them; the wall simply goes on
const leafyPot = O.parts.some((p) => p.is === 'leaves')
if (leafyPot) for (const p of O.parts) if (p.is === 'round' && p.hollow) { const r = cut.turned[p.name].R, n = r.length, k = Math.floor(n * 0.42); for (let i = k; i >= 0; i--) if (r[i] < r[i + 1] - Math.max(2, r[k] * 0.025)) r[i] = Math.max(2, r[i + 1] - Math.max(0, Math.min(r[k] * 0.01, r[Math.min(n - 1, i + 6)] - r[i + 1]) / 5)) }
// seen a little from above? The rim of an open round part is an ellipse then; its height tells the angle
const rim = O.parts.find((p) => p.is === 'round' && p.hollow), turn = rim && cut.turned[rim.name], sin = (() => {
  if (O.above !== undefined) return Math.sin((Math.max(0, Math.min(60, O.above)) * Math.PI) / 180)
  if (!turn) return 0
  // half way to the side the inside (earth, inner wall) ends at the front rim; the back rim is the top of the box
  const n = turn.R.length, full = [...turn.R].slice(Math.floor(n * 0.05), Math.floor(n * 0.14) + 2).sort((a, b) => b - a)[2], C = (x, y) => [0, 1, 2].map((e) => RGB[((y | 0) * w + (x | 0)) * 3 + e]), ends = [-0.62, -0.5, 0.5, 0.62].map((f) => {
    const x = turn.axis + f * full, body = [0.4, 0.5, 0.6].map((g) => C(x, turn.t + n * g)).reduce((p, q) => p.map((v, e) => v + q[e] / 3), [0, 0, 0])
    let last = 0
    for (let i = 0; i < n * 0.36; i++) if (Math.hypot(...C(x, turn.t + i).map((v, e) => v - body[e])) > 42) last = i
    return last / (1 + Math.sqrt(1 - f * f)) / full
  }).sort((a, b) => a - b)
  return ends[1] < 0.02 || ends[1] > 0.4 ? 0.13 : ends[1]
})()
if (turn) { const n = turn.R.length, e = [...turn.R].slice(Math.floor(n * 0.05), Math.floor(n * 0.14) + 2).sort((a, b) => b - a)[2], two = Math.min(Math.floor(n * 0.3), Math.ceil(e * sin * 1.3)), at = Math.max(...turn.R.slice(two, two + 4)); for (let i = Math.floor(e * sin * 0.4); i < two; i++) turn.R[i] = Math.max(turn.R[i], Math.min(at, turn.R[i] * 1.6)) }
if (turn) { const f = (R) => { let i = 0; while (i < R.length * 0.3 && R[i] * sin > i) i++; return i }, a = f(turn.R), z = f([...turn.R].reverse()); turn.t += a; turn.low = z; turn.R = turn.R.slice(a, turn.R.length - z) }
const ground = turn && cut.y1 - (turn.t + turn.R.length + turn.low) < 6 ? turn.t + turn.R.length : cut.y1
const mm = (O.height * 1000) / (cut.y1 - cut.y0), mid = (cut.x0 + cut.x1) / 2, X = (x) => (x - mid) * mm, Y = (y) => (ground - y) * mm, px = (q) => [(q[0] / 100) * w, (q[1] / 100) * h, ((q[0] + q[2]) / 100) * w, ((q[1] + q[3]) / 100) * h].map((v, i) => Math.max(0, Math.min(i % 2 ? h : w, Math.round(v)))),
  at = (x, y) => x >= 0 && x < w && y >= 0 && y < h && M[(y | 0) * w + (x | 0)] === 1, lin = (v) => (v / 255) ** 2.2, median = (a) => a.sort((p, q) => p - q)[a.length >> 1], W = (cut.x1 - cut.x0) * mm, notes = []
const leafy = O.parts.find((p) => p.is === 'leaves')
/** The colours of a part: only its own points, not those of a part that lies on it. */
const points = (p) => {
  const o = [], [a, t, z, u] = p.is === 'tube' ? [0, 0, w, h] : px(p.where), on = O.parts.filter((q) => q !== p && q.where && q.where[2] * q.where[3] < (p.where?.[2] ?? 0) * (p.where?.[3] ?? 0)).map((q) => px(q.where)), path = p.is === 'tube' && p.points.map((q) => [(q[0] / 100) * w, (q[1] / 100) * h]), R = ([p.thick].flat().reduce((a, b) => a + b, 0) / [p.thick].flat().length / 200) * w * 0.8
  for (let y = t; y < u; y += 2) for (let x = a; x < z; x += 2) {
    if (!at(x, y) || on.some((q) => x >= q[0] && x < q[2] && y >= q[1] && y < q[3])) continue
    if (path && !path.some((q, i) => { if (!i) return false; const e = path[i - 1], L = Math.hypot(q[0] - e[0], q[1] - e[1]) || 1, k = Math.max(0, Math.min(1, ((x - e[0]) * (q[0] - e[0]) + (y - e[1]) * (q[1] - e[1])) / L / L)); return Math.hypot(x - e[0] - k * (q[0] - e[0]), y - e[1] - k * (q[1] - e[1])) < R })) continue
    const i = (y * w + x) * 3
    o.push([RGB[i], RGB[i + 1], RGB[i + 2]])
  }
  return o.sort((q, r) => q[0] * 0.3 + q[1] * 0.6 + q[2] * 0.1 - (r[0] * 0.3 + r[1] * 0.6 + r[2] * 0.1))
}
const tone = (P, a, z) => { const s = P.slice(Math.floor(P.length * a), Math.max(Math.floor(P.length * a) + 1, Math.floor(P.length * z))); return s.length ? [0, 1, 2].map((e) => s.reduce((q, c) => q + c[e], 0) / s.length) : [128, 128, 128] }
const scene = { version: 1, parts: {}, materials: { one: { color: [0.5, 0.5, 0.5], metal: 0, rough: 0.5 } }, camera: { eye: [0, O.height * 500, O.height * 6000], target: [0, O.height * 500, 0], fov: 12 } }, info = {}, rods = []
// the other views in the measure of the first: [height or place along the width, depth], in mm
const seen = {}
for (const v of VIEWS) if (O.views?.[v]) {
  const V = O.views[v], [A, B] = await page.evaluate(async (u) => { const p = await createImageBitmap(await (await fetch(u)).blob()); return [p.width, p.height] }, url(V.photo)), [l, t, wd, hg] = V.subject
  const k = v === 'side' ? (O.height * 1000) / ((hg / 100) * B) : W / ((wd / 100) * A), sign = V.from === 'left' ? 1 : -1
  seen[v] = v === 'side' ? ([x, y]) => [((t + hg - y) / 100) * B * k, ((x - V.middle) / 100) * A * k * sign] : ([x, y]) => [((x - l) / 100) * A * k - W / 2, ((y - V.middle) / 100) * B * k]
}
/** from where to where a part reaches in depth, at each height (side) or each place along the width (top) */
const reach = (p, v) => {
  if (!p[v] || !seen[v] || p.is === 'tube') return null
  const L = curve(p[v], true).map(seen[v]), lo = Math.min(...L.map((q) => q[0])), hi = Math.max(...L.map((q) => q[0])), zs = L.map((q) => q[1])
  return { lo, hi, near: Math.max(...zs), far: Math.min(...zs), at: (a) => { const c = Math.max(lo + (hi - lo) * 0.004, Math.min(hi - (hi - lo) * 0.004, a)), z = []; L.forEach((q, i) => { const o = L[(i + 1) % L.length]; if (q[0] > c !== o[0] > c) z.push(q[1] + ((o[1] - q[1]) * (c - q[0])) / (o[0] - q[0])) }); return z.length ? [Math.min(...z), Math.max(...z)] : [0, 0] } }
}
/** the two ends of an outline on the line where coordinate e has the value c */
const across = (L, e, c) => { let a = Infinity, z = -Infinity; L.forEach((q, i) => { const o = L[(i + 1) % L.length]; if (q[e] > c !== o[e] > c) { const v = q[1 - e] + ((o[1 - e] - q[1 - e]) * (c - q[e])) / (o[e] - q[e]); a = Math.min(a, v); z = Math.max(z, v) } }); return a > z ? null : [a, z] }
/** A smooth body straight out of its outlines from two or three sides: rings along its length (seen from above too) or along its height. Metres. */
const body = (p) => {
  const L = curve(p.outline, true).map((q) => [X((q[0] / 100) * w), Y((q[1] / 100) * h)]), side = reach(p, 'side'), top = reach(p, 'top'), e = top ? 0 : 1, lo = Math.min(...L.map((q) => q[e])), hi = Math.max(...L.map((q) => q[e])), N = 72, M = 40, pos = [], idx = [], ease = (t) => (1 - Math.cos(Math.PI * t)) / 2, wide = side && Math.max(...Array.from({ length: 41 }, (_, i) => { const [a, z] = side.at(side.lo + ((side.hi - side.lo) * i) / 40); return z - a })), long = top && Math.max(...Array.from({ length: 41 }, (_, i) => { const [a, z] = top.at(top.lo + ((top.hi - top.lo) * i) / 40); return z - a }))
  let last = null
  for (let i = 0; i <= N; i++) {
    const t = 0.002 + 0.996 * ease(i / N), c = lo + (hi - lo) * t, [a, z] = across(L, e, c) ?? last; last = [a, z]
    for (let j = 0; j < M; j++) {
      const f = (2 * Math.PI * j) / M, pow = (v, k) => Math.sign(v) * Math.abs(v) ** k
      if (e) { // a ring at one height: between an ellipse and a rectangle
        const [n, m] = side.at(side.lo + (side.hi - side.lo) * t); pos.push(((a + z) / 2 + ((z - a) / 2) * pow(Math.cos(f), 0.85)) / 1000, c / 1000, ((n + m) / 2 + ((m - n) / 2) * pow(Math.sin(f), 0.85)) / 1000)
      } else { // a slice across the length: its form comes from the side view, its size from both others
        const [n, m] = top.at(top.lo + (top.hi - top.lo) * t), v = (1 - Math.cos(f)) / 2, left = Math.sin(f) >= 0 ? 1 : -1, y = a + (z - a) * v
        let half
        if (side) { const [q, o] = side.at(side.lo + (side.hi - side.lo) * v); half = ((o - q) / 2) * ((m - n) / long) } else half = ((m - n) / 2) * Math.abs(pow(Math.sin(f), 0.85))
        const flat = side && (j === 0 || j === M / 2) ? 0 : left, mid = side ? (side.near + side.far) / 2 : (n + m) / 2
        pos.push(c / 1000, y / 1000, (mid + flat * half) / 1000)
      }
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + ((j + 1) % M), c = a + M, d = b + M; e ? idx.push(a, c, b, b, c, d) : idx.push(a, c, b, b, c, d) }
  for (const i of [0, N]) { const m = [0, 0, 0]; for (let j = 0; j < M; j++) for (let k = 0; k < 3; k++) m[k] += pos[(i * M + j) * 3 + k] / M; const o = pos.length / 3; pos.push(...m); for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + ((j + 1) % M); i ? idx.push(a, o, b) : idx.push(a, b, o) } }
  // the outside must look outwards
  let vol = 0; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => pos.slice(idx[i + k] * 3, idx[i + k] * 3 + 3)); vol += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]) }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]
  return { ...smooth(pos, idx, 3), idx }
}
for (const p of O.parts) {
  const made = MADE.find(([r]) => r.test(p.madeOf)) ?? [0, 0, 0.55], P = points(p)
  info[p.name] = { p, P, metal: made[1], rough: made[2] }
  if (p.is === 'leaves') continue
  const views = VIEWS.map((v) => reach(p, v)).filter(Boolean), back = views.length ? (views[0].near + views[0].far) / 2 : (p.back ?? 0) * W * -1
  if (p.is === 'tube') {
    const [r0, r1] = [p.thick, p.thick].flat().length === 2 && !Array.isArray(p.thick) ? [p.thick, p.thick] : p.thick, k = (w * mm) / 200000, S = { pos: [], nor: [], uv: [], idx: [] }, most = 0.35 * p.points.reduce((s, q, i, l) => s + (i ? Math.hypot(((q[0] - l[i - 1][0]) / 100) * w, ((q[1] - l[i - 1][1]) / 100) * h) : 0), 0) / ((Math.max(...[p.thick].flat()) / 100) * w)
    if (p.strands > 1 && (p.turns ?? 1) > most) notes.push(`"${p.name}": ${p.turns} turns would be a screw, strands of this thickness wind ${most.toFixed(1)} times at most; that is used`)
    rod(S, p.points.map((q) => [X((q[0] / 100) * w) / 1000, Math.max(0, Y((q[1] / 100) * h) / 1000), (p.side && seen.side ? seen.side(p.side[p.points.indexOf(q)])[1] : p.top && seen.top ? seen.top(p.top[p.points.indexOf(q)])[1] : back) / 1000]), r0 * k, (r1 ?? r0) * k, { sides: 18, strands: p.strands ?? 1, turns: Math.min(p.turns ?? 1, most), smooth: 10 })
    rods.push({ name: p.name, ...S }); continue
  }
  let [a, t, z, u] = px(p.where)
  const rows = []
  const loop = p.outline && p.is !== 'round' ? curve(p.outline, true).map((q) => [(q[0] / 100) * w, (q[1] / 100) * h]) : null
  if (loop) [a, t, z, u] = [Math.floor(Math.min(...loop.map((q) => q[0]))), Math.floor(Math.min(...loop.map((q) => q[1]))), Math.ceil(Math.max(...loop.map((q) => q[0]))), Math.ceil(Math.max(...loop.map((q) => q[1])))]
  if (p.outline && p.is === 'round') {
    const l = curve(p.outline, false).map((q) => [(q[0] / 100) * w, (q[1] / 100) * h]).sort((q, o) => q[1] - o[1]), axis = ((p.where[0] + p.where[2] / 2) / 100) * w, y0 = Math.round(l[0][1]), n = Math.max(4, Math.round(l.at(-1)[1]) - y0)
    cut.turned[p.name] = { axis, t: y0, R: Array.from({ length: n }, (_, i) => { const y = y0 + i, k = Math.max(1, l.findIndex((q) => q[1] >= y)), [q, o] = [l[k - 1], l[k] ?? l.at(-1)]; return Math.abs(q[0] + (o[0] - q[0]) * Math.max(0, Math.min(1, (y - q[1]) / (o[1] - q[1] || 1))) - axis) }) }
  }
  const inside = (x, y) => { let v = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const [p0, p1] = [loop[i], loop[j]]; if (p0[1] > y !== p1[1] > y && x < ((p1[0] - p0[0]) * (y - p0[1])) / (p1[1] - p0[1]) + p0[0]) v = !v } return v }
  const others = ['soft', 'flat'].includes(p.is) ? O.parts.filter((q) => q !== p && q.where).map((q) => [px(q.where), tone(points(q), 0.3, 0.8)]) : [], own = others.length && tone(P, 0.2, 0.75), away = (i, c) => Math.hypot(RGB[i] - c[0], RGB[i + 1] - c[1], RGB[i + 2] - c[2]),
    mineAt = loop ? inside : (x, y) => at(x, y) && !others.some(([s, c]) => x >= s[0] && x < s[2] && y >= s[1] && y < s[3] && away(((y | 0) * w + (x | 0)) * 3, c) < away(((y | 0) * w + (x | 0)) * 3, own))
  for (let y = t; y < u; y++) { let l = -1, r = -1; for (let x = a; x < z; x++) if (mineAt(x, y)) { if (l < 0) l = x; r = x + 1 } if (l >= 0) rows.push([y, l, r]) }
  if (rows.length < 4) { bad.push(`part "${p.name}": nothing of the object lies in its "where"`); continue }
  t = rows[0][0]; u = rows.at(-1)[0] + 1
  const T = cut.turned[p.name]
  if (T) { t = T.t; u = T.t + T.R.length; rows.length = 0; T.R.forEach((r, i) => rows.push([t + i, T.axis - r, T.axis + r])) }
  const free = T ? 1 : rows.filter((q) => q[1] > a + 1 || q[2] < z - 1).length / rows.length, full = [Math.min(...rows.map((q) => q[1])), Math.max(...rows.map((q) => q[2]))]
  info[p.name].box = [full[0], t, full[1], u]
  if (p.is === 'round') {
    // leaves that hang over a pot hide its edge: the wider half counts
    const axis = median(rows.map((q) => (q[1] + q[2]) / 2)), lv = Math.min(40, Math.max(8, Math.round(rows.length / 3))), prof = [], half = rows.map((q) => (q[2] - q[1]) / 2)
    // the outline comes in whole points: a median and a soft mean take the steps out
    const calm = half.map((_, i) => median(half.slice(Math.max(0, i - 2), i + 3))), wide = Math.max(1.6, rows.length * (cut.how === 'busy' ? 0.035 : 0.014)), soft = calm.map((_, i) => { let s = 0, m = 0; const n = Math.min(Math.ceil(wide * 2.5), i, calm.length - 1 - i); for (let k = -n; k <= n; k++) { const g = Math.exp(-((k / wide) ** 2) / 2); s += calm[i + k] * g; m += g } return s / m })
    for (let i = 0; i < lv; i++) { const k = (i / (lv - 1)) * (rows.length - 1), j = Math.min(rows.length - 2, Math.floor(k)); prof.push([Math.max(0.3, (soft[j] + (soft[j + 1] - soft[j]) * (k - j)) * mm), Y(rows[0][0] + ((rows.at(-1)[0] + 1 - rows[0][0]) * i) / (lv - 1))]) }
    prof.reverse()
    // hull = the outline without any dent. Small dents are errors of measurement, a waist is not; the foot of a pot has none
    { const H = []; for (const q of prof) { while (H.length > 1 && (H.at(-1)[0] - H.at(-2)[0]) * (q[1] - H.at(-2)[1]) <= (q[0] - H.at(-2)[0]) * (H.at(-1)[1] - H.at(-2)[1])) H.pop(); H.push(q) }
      const big = Math.max(...prof.map((q) => q[0])), y0 = prof[0][1], y1 = prof.at(-1)[1]
      for (const q of prof) { const i = Math.max(1, H.findIndex((e) => e[1] >= q[1])), [a, z] = [H[i - 1], H[i]], r = a[0] + ((z[0] - a[0]) * (q[1] - a[1])) / (z[1] - a[1] || 1); const d = Math.max(0, r - q[0]) / big, low = p.hollow && leafy && q[1] < y0 + (y1 - y0) * 0.2, k = low ? 1 : Math.max(0, Math.min(1, ((cut.how === 'busy' ? 0.09 : 0.03) - d) / 0.02)); if (d < 0.14) q[0] += (r - q[0]) * k } }
    if (p.hollow && leafy) for (let i = Math.max(1, prof.length - 3); i < prof.length; i++) if (prof[i][1] > prof[0][1] + (prof.at(-1)[1] - prof[0][1]) * 0.7 && Math.abs(prof[i][0] / prof[i - 1][0] - 1) > 0.02) prof[i][0] = prof[i - 1][0]
    // a spike in the outline is a leaf or a neighbour, not the pot
    for (let i = 1; i < prof.length - 1; i++) { const q = (prof[i - 1][0] + prof[i + 1][0]) / 2; if (prof[i][0] > q * 1.12 && Math.abs(prof[i - 1][0] - prof[i + 1][0]) < q * 0.1) prof[i][0] = q }
    const y0 = prof[0][1], top = prof.at(-1), wall = Math.max(1.5, top[0] * 0.07), line = prof.map((q) => [q[0], q[1] - y0])
    if (p.hollow) { const deep = [...prof].reverse().filter((q) => q[1] < top[1] - wall && q[1] > y0 + (top[1] - y0) * 0.12).map((q) => [Math.max(0.3, q[0] - wall), q[1] - y0]); line.push([Math.max(0.3, top[0] - wall), top[1] - y0 - 0.01], ...deep, [0, (deep.at(-1)?.[1] ?? wall) - 0.01]) } else line.push([0, top[1] - y0])
    line.unshift([0, 0])
    scene.parts[p.name] = { shape: 'lathe', smooth: true, sides: 64, material: 'one', profile: line, pos: [X(axis), y0, back] }
    info[p.name].axis = [axis, X(axis), back]
    if (free < 0.3) notes.push(`"${p.name}": its outline is not visible in the photograph (it lies on something), so only its box was used`)
    if (p.hollow && leafy) { const lie = top[1] - (top[1] - y0) * 0.09, k = Math.max(1, prof.findIndex((q) => q[1] >= lie)), [g0, g1] = [prof[k - 1], prof[k]], e = [g0[0] + ((g1[0] - g0[0]) * (lie - g0[1])) / (g1[1] - g0[1] || 1), lie], r = Math.max(1, e[0] - wall * 0.9); scene.parts['earth'] = { shape: 'lathe', smooth: true, sides: 40, material: 'one', profile: [[0, 0], [r, 0], [r, 2], [r * 0.5, 2 + r * 0.05], [0, 2 + r * 0.07]], pos: [X(axis), e[1] - 2, back] }; info.earth = { p: { name: 'earth', skin: 'plain' }, colour: [0.035, 0.024, 0.016], metal: 0, rough: 0.95 }; info[p.name].top = [X(axis), e[1], back, r] }
  } else {
    const wide = (full[1] - full[0]) * mm, high = (u - t) * mm, guess = wide * (p.depth ?? (p.is === 'flat' ? 0.06 : p.is === 'soft' ? 0.8 : 0.6)), deep = views.length ? Math.max(0.5, views[0].near - views[0].far) : guess, pos = [X((full[0] + full[1]) / 2), Y((t + u) / 2), back]
    if (p.is === 'box') scene.parts[p.name] = { shape: 'box', material: 'one', size: [wide, high, deep], corner: Math.min(wide, deep) * (p.round > 0 ? Math.min(1, p.round) * 0.495 : 0.06), bevel: Math.min(wide, deep, high) * 0.02, pos }
    else { const q = Math.min(1, 150 / Math.max(full[1] - full[0], u - t)), nx = Math.max(4, Math.round((full[1] - full[0]) * q)), ny = Math.max(4, Math.round((u - t) * q)); scene.parts[p.name] = { shape: p.is === 'soft' ? 'inflate' : 'hull', material: 'one', size: [wide, high, deep], resolution: 88, front: Array.from({ length: ny }, (_, y) => Array.from({ length: nx }, (_, x) => (mineAt(full[0] + (x + 0.5) / q, t + (y + 0.5) / q) ? 1 : 0)).join('')), pos: [pos[0], Y(u), pos[2]] } }
  }
}
if (bad.length) await end(bad.map((t) => 'FAIL  ' + t).join('\n') + `\nOPEN ${DIR}cut.jpg and ${DIR}grid.jpg, correct ${F}, then ${again}`)
const run = ++st.runs, tmp = resolve(DIR, `work-${run}`), solids = []
rmSync(tmp, { recursive: true, force: true }); rmSync(resolve(DIR, `work-${run - 1}`), { recursive: true, force: true }); mkdirSync(tmp, { recursive: true })
if (Object.keys(scene.parts).length) {
  saveJson(tmp + '/scene.json', scene)
  try { prisma('export', tmp + '/scene.json', '--out', tmp + '/shape.glb') } catch (e) { keep(); await end(`FAIL  Prisma cannot build this: ${e.message}\nThe name of the part stands in the message. Correct it in ${F}, then ${again}`) }
  solids.push(...readGlb(readFileSync(tmp + '/shape.glb')))
}
const scale = (() => { let hi = 0; for (const s of solids) for (let i = 1; i < s.pos.length; i += 3) hi = Math.max(hi, s.pos[i]); return hi > O.height * 5 ? 0.001 : 1 })()

/** The surface of a part out of the photograph: its rows pulled straight, light and shadow of the photograph taken out as far as possible. */
const skin = async ([a, t, z, u], how, mid, open) => bytes(await page.evaluate(async ([rgb, mask, w, h, a, t, z, u, how, mid, open, sin]) => {
  const raw = atob(rgb), off = (x, y) => { const i = ((y | 0) * w + (x | 0)) * 3; return Math.abs(raw.charCodeAt(i) - mid[0]) + Math.abs(raw.charCodeAt(i + 1) - mid[1]) + Math.abs(raw.charCodeAt(i + 2) - mid[2]) }; let top = t
  // one looks into an open pot from a little above: the first rows show its inside, the surface begins below
  if (open) { for (let y = t; y < t + (u - t) * 0.07; y++) { let n = 0; for (let k = -6; k <= 6; k++) if (off((a + z) / 2 + (k / 6) * (z - a) * 0.36, y) > 95) n++; if (n > 1) top = y + 3 } }
  const A = Math.min(1024, Math.max(128, (z - a) * 2)), B = Math.min(1024, Math.max(128, (u - t) * 2)), c = Object.assign(document.createElement('canvas'), { width: A, height: B }), g = c.getContext('2d'), im = g.createImageData(A, B), d = im.data
  for (let y = 0; y < B; y++) {
    const sy = Math.max(top + 0.5, t + ((y + 0.5) / B) * (u - t)); let l = -1, r = -1
    for (let x = a; x < z; x++) if (mask[(sy | 0) * w + x] === '1') { if (l < 0) l = x; r = x + 1 }
    if (l < 0 || r - l < 3) (l = a), (r = z)
    const c0 = (l + r) / 2, hw = ((r - l) / 2) * 0.96
    for (let x = 0; x < A; x++) {
      // round: x is the angle, and beyond 62 degrees the surface runs back, because the edge of a photograph shows nothing usable
      let sx, low = sy
      if (how === 'round') { let f = (((x + 0.5) / A) * 2 - 1) * Math.PI; const q = 1.08; f = Math.abs((((f + q) % (4 * q)) + 4 * q) % (4 * q) - 2 * q) - q; sx = c0 + Math.sin(f) * hw } else { sx = a + ((x + 0.5) / A) * (z - a); sx = Math.max(l + 2, Math.min(r - 3, sx)) }
      const X = Math.max(0, Math.min(w - 2, sx - 0.5)), Y = Math.max(0, Math.min(h - 2, sy + (how === 'round' ? Math.min(hw * sin * 0.85 * Math.sqrt(Math.max(0, 1 - ((sx - c0) / (hw || 1)) ** 2)), u + hw * sin * 0.7 - 5 - sy) : 0) - 0.5)), i = X | 0, j = Y | 0, p = X - i, q = Y - j, o = (y * A + x) * 4
      for (let e = 0; e < 3; e++) { const v = (m, n) => raw.charCodeAt((n * w + m) * 3 + e); d[o + e] = (v(i, j) * (1 - p) + v(i + 1, j) * p) * (1 - q) + (v(i, j + 1) * (1 - p) + v(i + 1, j + 1) * p) * q }
      d[o + 3] = 255
    }
  }
  // a thing of one colour: what is far from it is a leaf before it, its shadow or the floor
  { let far = 0; const o = (i) => Math.abs(d[i] - mid[0]) + Math.abs(d[i + 1] - mid[1]) + Math.abs(d[i + 2] - mid[2]); for (let i = 0; i < d.length; i += 4) if (o(i) > 110) far++; if (far < (d.length / 4) * 0.22) for (let i = 0; i < d.length; i += 4) { const v = o(i), k = Math.max(0, Math.min(1, (v - 60) / 50)); if (k) for (let e = 0; e < 3; e++) d[i + e] += (mid[e] - d[i + e]) * k } }
  // even out the slow change of brightness: that was the lamp of the photographer
  const k = 16, s = new Float32Array(k * k), n = new Float32Array(k * k); let all = 0
  for (let y = 0; y < B; y++) for (let x = 0; x < A; x++) { const o = (y * A + x) * 4, v = 0.3 * d[o] + 0.6 * d[o + 1] + 0.1 * d[o + 2], q = ((y * k) / B | 0) * k + ((x * k) / A | 0); s[q] += v; n[q]++; all += v }
  all /= A * B
  const f = s.map((v, i) => v / n[i]), get = (x, y) => { let v = 0, W = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = Math.max(0, Math.min(k - 1, x + i)), Y = Math.max(0, Math.min(k - 1, y + j)); v += f[Y * k + X]; W++ } return v / W }, G = Array.from({ length: k * k }, (_, i) => get(i % k, (i / k) | 0))
  for (let y = 0; y < B; y++) for (let x = 0; x < A; x++) { const X = Math.max(0, Math.min(k - 1.001, ((x + 0.5) * k) / A - 0.5)), Y = Math.max(0, Math.min(k - 1.001, ((y + 0.5) * k) / B - 0.5)), i = X | 0, j = Y | 0, p = X - i, q = Y - j, L = (G[j * k + i] * (1 - p) + G[j * k + i + 1] * p) * (1 - q) + (G[(j + 1) * k + i] * (1 - p) + G[(j + 1) * k + i + 1] * p) * q, m = Math.max(0.6, Math.min(1.7, (all / Math.max(8, L)) ** 0.75)), o = (y * A + x) * 4; for (let e = 0; e < 3; e++) d[o + e] = Math.min(250, d[o + e] * m) }
  g.putImageData(im, 0, 0)
  return c.toDataURL('image/jpeg', 0.9)
}, [cut.rgb, cut.mask, w, h, a, t, z, u, how, mid, open, sin]))
const off = [] // shown leaves with too little leaf under them
/** Surface of leaves and bark. Nobody points so exactly that a copy of the photograph would be clean (other leaves, gaps, the pot get in).
 *  So only colours and their pattern come from the photograph, what does not belong is thrown out, ribs and grain are painted. */
const strip = async (show, form, whole) => {
  const wall = whole ? [] : O.parts.filter((p) => p.is !== 'leaves' && p.where).map((p) => [...px(p.where), ...tone(info[p.name].P, 0.3, 0.8)])
  const o = await page.evaluate(async ([src, mask, w, h, show, prof, whole, wall]) => {
    const p = await createImageBitmap(await (await fetch(src)).blob()), k = Math.min(1, 2400 / Math.max(p.width, p.height)), W = Math.round(p.width * k), H = Math.round(p.height * k), s = new OffscreenCanvas(W, H), q = s.getContext('2d', { willReadFrequently: true }); q.drawImage(p, 0, 0, W, H)
    const D = q.getImageData(0, 0, W, H).data, med = (v) => v.sort((a, b) => a - b)[v.length >> 1], NX = 5, NY = 9, out = []
    let seed = 7; const r = () => ((seed = (seed * 48271) % 2147483647), seed / 2147483647)
    const good = (X, Y) => { const x = ((X / W) * w) | 0, y = ((Y / H) * h) | 0; if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) return null; for (const i of [0, -1, 1, -w, w]) if (mask[y * w + x + i] !== '1') return null; const o = ((Y | 0) * W + (X | 0)) * 4, c = [D[o], D[o + 1], D[o + 2]]; return wall.some((b) => x >= b[0] && x < b[2] && y >= b[1] && y < b[3] && Math.hypot(c[0] - b[4], c[1] - b[5], c[2] - b[6]) < 60) ? null : c }
    for (const l of show) {
      const a = [(l.from[0] / 100) * W, (l.from[1] / 100) * H], b = [(l.to[0] / 100) * W, (l.to[1] / 100) * H], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], hw = (l.width / 200) * W, cells = Array.from({ length: NX * NY }, () => []), all = []
      let hit = 0, n = 0
      for (let i = 0; i < 90; i++) for (let j = 0; j < 25; j++) { const t = (i + 0.5) / 90, e = ((j + 0.5) / 25) * 2 - 1, f = Math.max(0.1, prof[Math.round(t * 50)]) * 0.85, c = good(a[0] + d[0] * L * t - d[1] * hw * e * f, a[1] + d[1] * L * t + d[0] * hw * e * f); n++; if (!c) continue; hit++; all.push(c); cells[Math.min(NY - 1, (t * NY) | 0) * NX + Math.min(NX - 1, (((e + 1) / 2) * NX) | 0)].push(c) }
      if (all.length < 30) { out.push({ part: 0 }); continue }
      // shine and deep shadow are light, not colour
      const lum = (c) => 0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2], S = all.map(lum).sort((x, y) => x - y), lo = S[(S.length * 0.15) | 0], hi = S[(S.length * 0.88) | 0], keep = (v) => { const u = v.filter((c) => lum(c) >= lo && lum(c) <= hi); return u.length > 3 ? u : v }, middle = (v) => [0, 1, 2].map((e) => med(v.map((c) => c[e]))), base = middle(keep(all)), rg = all.map((c) => (c[0] - c[1]) / (lum(c) + 20)).sort((x, y) => x - y), spread = rg[(rg.length * 0.9) | 0] - rg[(rg.length * 0.1) | 0], motley = Math.max(0, Math.min(1, (spread - 0.2) / 0.1))
      // two colours in one leaf (pink and green): kept apart, only their border is taken over; a mean of both would be mud
      if (!whole && motley > 0.5) { const f = (c) => (c[0] - c[1]) / (lum(c) + 20), cut = (rg[(rg.length * 0.1) | 0] + rg[(rg.length * 0.9) | 0]) / 2, A = all.filter((c) => f(c) <= cut), Z = all.filter((c) => f(c) > cut), bright = (v) => { const u = [...v].sort((x, y) => lum(x) - lum(y)); return middle(u.slice((u.length * 0.35) | 0)) }; if (Math.min(A.length, Z.length) > all.length * 0.1) { out.push({ part: hit / n, base, two: [bright(A), bright(Z)], grid: cells.map((v) => (v.length > 2 ? v.filter((c) => f(c) > cut).length / v.length : Z.length / all.length)) }); continue } }
      out.push({ part: hit / n, base, motley, grid: cells.map((v) => (v.length > 4 ? middle(keep(v)) : null)).map((c) => (c ?? base).map((v, e) => base[e] + (v - base[e]) * (whole ? 0.45 : 0.16 + 0.84 * motley))) })
    }
    const bad = out.map((o) => (o.part < 0.55 ? 1 : 0)); let use = out.filter((o) => o.part >= 0.55); if (!use.length) use = out.filter((o) => o.base); if (!use.length) return { pic: null, bad }
    // a colour that no other shown leaf has and that is half hidden is an error of pointing
    const A = 256, B = 512, copies = whole ? [1] : use.length > 2 ? [1, 0.76] : [1, 0.82, 0.66, 1.16], c = Object.assign(document.createElement('canvas'), { width: A * use.length * copies.length, height: B }), g = c.getContext('2d'), tones = []
    const lat = Array.from({ length: 33 * 65 }, r), noise = (x, y) => { x = ((x % 32) + 32) % 32; y = ((y % 64) + 64) % 64; const i = x | 0, j = y | 0, u = x - i, v = y - j, a = u * u * (3 - 2 * u), z = v * v * (3 - 2 * v), G = (m, n) => lat[n * 33 + m]; return (G(i, j) * (1 - a) + G(i + 1, j) * a) * (1 - z) + (G(i, j + 1) * (1 - a) + G(i + 1, j + 1) * a) * z - 0.5 }
    use.forEach((l, n) => copies.forEach((m, k) => {
      const im = g.createImageData(A, B), sum = [0, 0, 0], sh = n * 7.3 + k * 3.1
      for (let y = 0; y < B; y++) for (let x = 0; x < A; x++) {
        const t = 1 - (y + 0.5) / B, e = ((x + 0.5) / A) * 2 - 1, z = whole ? 0.25 : l.two ? 0.9 : 1.3 * l.motley + 0.3, gx = Math.max(0, Math.min(NX - 1.001, ((e + 1) / 2) * NX - 0.5 + z * (noise(x / 22 + sh, y / 30) + 0.5 * noise(x / 7, y / 9 + sh)))), gy = Math.max(0, Math.min(NY - 1.001, t * NY - 0.5 + z * (noise(x / 26, y / 24 + sh) + 0.5 * noise(x / 8 + sh, y / 8)))), i = gx | 0, j = gy | 0, sharp = (v) => { const s = 0.5 - 0.32 * (l.motley ?? 0); return Math.max(0, Math.min(1, (v - 0.5) / (2 * s) + 0.5)) }, u = sharp(gx - i), v = sharp(gy - j), G = (a, b, q) => l.grid[b * NX + a][q]
        let f = m * (1 + 0.1 * noise(x / 5, y / 6 + sh) + 0.06 * noise(x / 1.7, y / 1.9))
        if (whole) f *= 1 + 0.34 * noise(x / 5 + sh, y / 60) + 0.18 * noise(x / 2.2, y / 26)
        else {
          // ribs: the middle one light, side ribs bend to the tip; between them the surface bulges
          const rib = Math.exp(-((e / 0.035) ** 2)), wave = Math.abs((((t * 9 - Math.abs(e) * 1.5 - (e > 0 ? 0.45 : 0)) % 1) + 1) % 1 - 0.5) * 2
          f *= 1 + 0.26 * rib + 0.1 * Math.max(0, 1 - (1 - wave) * 9) * (1 - Math.abs(e)) - 0.05 * wave * (1 - Math.abs(e)) + (e > 0 ? 0.03 : -0.03) - 0.1 * Math.max(0, 0.12 - t) * 8
        }
        const o = (y * A + x) * 4
        let two = null; if (l.two) { const at = (a, b) => l.grid[b * NX + a], a = gx - i, b = gy - j, z = (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b + 0.42 * noise(x / 13 + sh, y / 24) + 0.22 * noise(x / 4, y / 7 + sh), s = Math.max(0, Math.min(1, (z - 0.44) / 0.12)); two = l.two[0].map((v, q) => v + (l.two[1][q] - v) * s) }
        for (let q = 0; q < 3; q++) { const val = Math.min(250, (two ? two[q] : (G(i, j, q) * (1 - u) + G(i + 1, j, q) * u) * (1 - v) + (G(i, j + 1, q) * (1 - u) + G(i + 1, j + 1, q) * u) * v) * f); im.data[o + q] = val; sum[q] += val }
        im.data[o + 3] = 255
      }
      tones.push(sum.map((v) => v / A / B)); g.putImageData(im, tones.length * A - A, 0)
    }))
    return { pic: c.toDataURL('image/jpeg', 0.92), bad, tones }
  }, [url(given), cut.mask, w, h, show, Array.from({ length: 51 }, (_, i) => form(Math.min(0.99, Math.max(0.01, i / 50)))), whole, wall])
  if (!whole) { const n = o.bad.map((v, i) => (v ? i + 1 : 0)).filter(Boolean); if (n.length === show.length) off.push(...n); else if (n.length) notes.push(`leaf ${n.join(' and ')} of "show" is hidden by others or beside the leaf; it is not used`) }
  return { pic: o.pic && bytes(o.pic), tones: o.tones }
}
const parts = []
/** Clean metal has the colour of the metal; what the photograph shows on it is the room around it, a black stripe for instance. */
const metalTone = (c, p) => { if (/black|dark|old|rust|patina|burnt|gun/i.test(p.madeOf)) return c; const l = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1, grey = /steel|iron|alumin|chrome|silver|tin|metal/i.test(p.madeOf), k = Math.max(1, 0.55 / Math.max(l, 0.01)); return c.map((v) => Math.min(0.95, grey ? 0.8 * Math.max(l, 0.55) + 0.2 * Math.min(1, v * k) : v * k)) }
/** The engine builds soft bodies out of small cells, which leaves waves. The surface is drawn smooth without becoming smaller (Taubin). */
const smooth = (pos, idx, turns = 30) => {
  const key = new Map(), of = [], P = []
  for (let i = 0; i < pos.length; i += 3) { const k = [0, 1, 2].map((e) => Math.round(pos[i + e] * 2e5)).join(); if (!key.has(k)) { key.set(k, P.length); P.push([pos[i], pos[i + 1], pos[i + 2]]) } of.push(key.get(k)) }
  const near = P.map(() => new Set())
  for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = of[idx[i + k]], b = of[idx[i + ((k + 1) % 3)]]; if (a !== b) near[a].add(b), near[b].add(a) }
  let Q = P
  for (let t = 0; t < turns * 2; t++) { const f = t % 2 ? -0.52 : 0.5; Q = Q.map((p, i) => { const n = near[i]; if (!n.size) return p; const m = [0, 0, 0]; for (const j of n) for (let e = 0; e < 3; e++) m[e] += Q[j][e] / n.size; return p.map((v, e) => v + (m[e] - v) * f) }) }
  const N = Q.map(() => [0, 0, 0])
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => of[idx[i + k]]), u = Q[b].map((v, e) => v - Q[a][e]), v = Q[c].map((q, e) => q - Q[a][e]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const k of [a, b, c]) for (let e = 0; e < 3; e++) N[k][e] += n[e] }
  return { pos: of.flatMap((i) => Q[i]), nor: of.flatMap((i) => { const l = Math.hypot(...N[i]) || 1; return N[i].map((v) => v / l) }) }
}
for (const s of rods) { const q = info[s.name], p = q.p; parts.push({ ...s, mat: { color: q.metal ? metalTone(tone(q.P, 0.3, 0.8).map(lin), p) : tone(q.P, 0.3, 0.8).map(lin), metal: q.metal, rough: q.rough } }); if (!q.metal && p.skin !== 'plain' && q.P.length > 150) { const o = parts.at(-1); const g = await strip([{ from: p.points[0], to: p.points.at(-1), width: Math.min(...[p.thick].flat()) * 0.9 }], () => 1, true); if (g.pic) (o.mat.pic = g.pic), (o.mat.color = [1, 1, 1]) } }
for (const s of solids) {
  const n = (O.parts.find((p) => s.name === p.name) ?? O.parts.filter((p) => s.name.startsWith(p.name)).sort((a, b) => b.name.length - a.name.length)[0])?.name ?? (s.name.startsWith('earth') ? 'earth' : O.parts[0].name), q = info[n], p = q.p, o = { name: n, pos: s.pos.map((v) => v * scale), nor: s.nor, idx: s.idx }
  if (p.is === 'soft') Object.assign(o, p.outline && VIEWS.some((v) => p[v]) ? body(p) : smooth(o.pos, o.idx))
  if (/^#[0-9a-f]{6}$/i.test(p.colour ?? '')) q.colour = [1, 3, 5].map((i) => lin(parseInt(p.colour.slice(i, i + 2), 16)))
  const mean = q.colour ?? tone(q.P, 0.35, 0.85).map(lin), flat = q.metal && !q.colour ? metalTone(mean, p) : mean, use = (!q.metal || /old|worn|brush|rust|patina|hammer|dirty/i.test(p.madeOf)) && p.skin !== 'plain' && ['round', 'soft', 'flat', 'box'].includes(p.is) && q.P.length > 400
  o.mat = { color: flat, metal: q.metal, rough: q.rough }
  if (use) {
    const [a, t, z, u] = q.box, y0 = Y(u) / 1000, y1 = Y(t) / 1000, x0 = X(a) / 1000, x1 = X(z) / 1000
    o.uv = []
    for (let i = 0; i < o.pos.length; i += 3) o.uv.push(p.is === 'round' ? Math.atan2(o.pos[i] - q.axis[1] / 1000, o.pos[i + 2] - q.axis[2] / 1000) / (2 * Math.PI) + 0.5 : (o.pos[i] - x0) / (x1 - x0), 1 - (o.pos[i + 1] - y0) / (y1 - y0))
    // the seam at the back: a triangle must not run over the whole picture
    if (p.is === 'round') for (let i = 0; i < o.idx.length; i += 3) { const us = [0, 1, 2].map((k) => o.uv[o.idx[i + k] * 2]); if (Math.max(...us) - Math.min(...us) > 0.5) for (let k = 0; k < 3; k++) if (us[k] < 0.5) { const v = o.idx[i + k]; o.pos.push(...o.pos.slice(v * 3, v * 3 + 3)); o.nor.push(...o.nor.slice(v * 3, v * 3 + 3)); o.uv.push(us[k] + 1, o.uv[v * 2 + 1]); o.idx[i + k] = o.pos.length / 3 - 1 } }
    for (let i = 0; i < o.uv.length; i++) o.uv[i] = Math.max(0.002, Math.min(0.998, o.uv[i]))
    o.mat = { ...o.mat, color: [1, 1, 1], pic: await skin(q.box, p.is, tone(q.P, 0.25, 0.75), !!p.hollow) }
  }
  parts.push(o)
}
if (leafy) {
  const q = info[leafy.name], [a, t, z, u] = px(leafy.where), pot = Object.values(info).find((i) => i.top), solid = O.parts.filter((p) => p !== leafy && p.where).map((p) => info[p.name].box), P = q.P,
    // leaves are where the plant is and no other part; a leaf before the pot differs from the pot in colour
    potTone = pot && tone(pot.P, 0.3, 0.8), leafTone = tone(P, 0.3, 0.8), dist = (i, c) => Math.hypot(RGB[i] - c[0], RGB[i + 1] - c[1], RGB[i + 2] - c[2]),
    here = (x, y) => x >= a && x < z && y >= t && y < u && at(x, y) && !solid.some((s) => x >= s[0] && x < s[2] && y >= s[1] && y < s[3] && !(potTone && dist(((y | 0) * w + (x | 0)) * 3, leafTone) < dist(((y | 0) * w + (x | 0)) * 3, potTone)))
  const B = [1e9, -1e9, 1e9, -1e9]
  for (let y = t; y < u; y++) for (let x = a; x < z; x++) if (here(x, y)) { B[0] = Math.min(B[0], x); B[1] = Math.max(B[1], x + 1); B[2] = Math.min(B[2], y); B[3] = Math.max(B[3], y + 1) }
  const show = leafy.show.slice(0, 4), size = show.map((s) => [Math.hypot(((s.to[0] - s.from[0]) / 100) * w, ((s.to[1] - s.from[1]) / 100) * h) * mm / 1000, ((s.width / 100) * w * mm) / 1000]).sort((p, q) => q[0] - p[0]), L = size[0][0], Wd = size.filter((s) => s[0] > L * 0.7).reduce((a, s, _, l) => a + s[1] / s[0] / l.length, 0) * L,
    // where do the stems begin? On top of a trunk, else in the pot
    trunk = O.parts.filter((p) => ['tube', 'soft'].includes(p.is)).map((p) => [p, p.points ? [...p.points].sort((e, f) => e[1] - f[1])[0] : [p.where[0] + p.where[2] / 2, p.where[1] + 1]]).find(([, e]) => (e[0] / 100) * w > a && (e[0] / 100) * w < z && (e[1] / 100) * h > t - 4 && (e[1] / 100) * h < u + h * 0.03), foot = trunk ? [X((trunk[1][0] / 100) * w) / 1000, Y((trunk[1][1] / 100) * h) / 1000, 0] : pot ? pot.top.slice(0, 3).map((v) => v / 1000) : [X((B[0] + B[1]) / 2) / 1000, Y(B[3]) / 1000, 0]
  const { pic, tones } = await strip(show, FORM[leafy.form])
  if (!pic) await end(`FAIL  "show": no leaf of the photograph lies at any of these places. Read them off ${DIR}grid.jpg again (OPEN it), then ${again}`)
  const G = grow({ tilt: sin, inside: (x, y) => here((x * 1000) / mm + mid, ground - (y * 1000) / mm), box: [X(B[0]) / 1000, X(B[1]) / 1000, Y(B[3]) / 1000, Y(B[2]) / 1000], foot, spread: trunk ? L * 0.06 : pot ? (pot.top[3] / 1000) * 0.4 : L * 0.4, length: L * (leafy.grows === 'single' ? 1 : 1.04), width: Wd, form: leafy.form, grows: leafy.grows, per: leafy.per, droop: leafy.droop ?? 0.35, stem: Math.max(0.0008, O.height * 0.0035), tones, most: leafy.most ?? 1500,
    colour: (x, y) => { const q = Math.round((x * 1000) / mm + mid), v = Math.round(ground - (y * 1000) / mm); if (!at(q, v)) return null; const i = (v * w + q) * 3; return [RGB[i], RGB[i + 1], RGB[i + 2]] } })
  writeFileSync(DIR + 'leaf.jpg', pic)
  info.count = G.count
  const green = tone(P, 0.35, 0.6).map(lin)
  parts.push({ name: 'leaves', ...G.leaves, mat: { color: [1, 1, 1], metal: 0, rough: /gloss|shin/i.test(leafy.madeOf) ? 0.28 : 0.46, both: true, pic } }, { name: 'stems', ...G.stems, mat: { color: /wood|bark/i.test(leafy.madeOf) ? [0.13, 0.085, 0.05] : green.map((v, e) => v * [1.1, 0.9, 0.7][e]), metal: 0, rough: 0.7 } })
  if (G.count < 6) notes.push('hardly any leaf found a place: is "where" of the leaves right?')
}
const glb = writeGlb(parts)
writeFileSync(DIR + 'model.glb', glb)
writeFileSync(tmp + '/model.glb', glb)
const tris = parts.reduce((s, p) => s + p.idx.length / 3, 0)

// does everything hold together? A part that touches nothing floats
const loose = []
if (parts.length > 1) {
  const cell = O.height * 0.025, sets = parts.map((p) => { const s = new Set(); for (let i = 0; i < p.idx.length; i += 3) { const v = [0, 1, 2].map((k) => p.idx[i + k] * 3), n = Math.min(12, 1 + Math.ceil(Math.max(...[0, 1, 2].map((k) => Math.hypot(p.pos[v[k]] - p.pos[v[(k + 1) % 3]], p.pos[v[k] + 1] - p.pos[v[(k + 1) % 3] + 1], p.pos[v[k] + 2] - p.pos[v[(k + 1) % 3] + 2]))) / cell)); for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) { const c = n - a - b; s.add([0, 1, 2].map((e) => Math.floor((p.pos[v[0] + e] * a + p.pos[v[1] + e] * b + p.pos[v[2] + e] * c) / n / cell)).join()) } } return s }),
    touch = (a, b) => { const [s, l] = a.size < b.size ? [a, b] : [b, a]; for (const k of s) { const [x, y, z] = k.split(',').map(Number); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let m = -1; m < 2; m++) if (l.has(`${x + i},${y + j},${z + m}`)) return true } return false },
    low = parts.map((p) => { let m = 1e9; for (let i = 1; i < p.pos.length; i += 3) m = Math.min(m, p.pos[i]); return m }), held = new Set([low.indexOf(Math.min(...low))])
  for (let more = true; more; ) { more = false; parts.forEach((_, i) => { if (!held.has(i) && [...held].some((j) => touch(sets[i], sets[j]))) (held.add(i), (more = true)) }) }
  parts.forEach((p, i) => { if (!held.has(i)) loose.push(p.name) })
}

// 5. compare, same place and size: outline, colours, detail
const R = await page.evaluate(async ([P, W, H, cutMask, rgb, dist, leafy]) => {
  // a plain painter with depth and simple soft light is enough to compare outline and colours, and it is the same on every computer
  const Z = new Float32Array(W * H).fill(1e9), out = new Uint8ClampedArray(W * H * 4), who = new Uint8Array(W * H), srgb = (v) => 255 * Math.max(0, Math.min(1, v)) ** (1 / 2.2)
  for (const p of P) {
    let tex = null
    if (p.pic) { const m = await createImageBitmap(await (await fetch(p.pic)).blob()), c = new OffscreenCanvas(m.width, m.height), g = c.getContext('2d'); g.drawImage(m, 0, 0); tex = { w: m.width, h: m.height, d: g.getImageData(0, 0, m.width, m.height).data } }
    const S = []
    const cos = Math.sqrt(1 - p.sin ** 2); for (let i = 0; i < p.pos.length; i += 3) { const [a, b, c] = [p.pos[i], p.pos[i + 1], p.pos[i + 2]], z = c * cos + b * p.sin, y = b - c * p.sin, q = dist / (dist - c); S.push(W / 2 + (a - p.cx) * p.k * q, p.y0 - (p.cy + (y - p.cy) * q) * p.k, -z) }
    for (let i = 0; i < p.idx.length; i += 3) {
      const [a, b, c] = [p.idx[i], p.idx[i + 1], p.idx[i + 2]], [ax, ay, az, bx, by, bz, cx, cy, cz] = [a, b, c].flatMap((v) => [S[v * 3], S[v * 3 + 1], S[v * 3 + 2]]), A = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      if (Math.abs(A) < 1e-9) continue
      for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); y <= Math.min(H - 1, Math.max(ay, by, cy) - 0.5); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)); x <= Math.min(W - 1, Math.max(ax, bx, cx) - 0.5); x++) {
        const X = x + 0.5, Y = y + 0.5, u = ((X - ax) * (cy - ay) - (Y - ay) * (cx - ax)) / A, v = ((bx - ax) * (Y - ay) - (by - ay) * (X - ax)) / A, s = 1 - u - v
        if (u < 0 || v < 0 || s < 0) continue
        const z = s * az + u * bz + v * cz, o = y * W + x
        if (z >= Z[o]) continue
        Z[o] = z; who[o] = p.shiny ? 2 : 1
        let n = [0, 1, 2].map((e) => s * p.nor[a * 3 + e] + u * p.nor[b * 3 + e] + v * p.nor[c * 3 + e])
        if (n[2] < 0 && p.both) n = n.map((q) => -q)
        const l = 0.6 + 0.34 * Math.max(0, n[0] * -0.35 + n[1] * 0.65 + n[2] * 0.67) + 0.2 * Math.max(0, n[2])
        let col = p.color.map(srgb)
        if (tex) { const U = s * p.uv[a * 2] + u * p.uv[b * 2] + v * p.uv[c * 2], V = s * p.uv[a * 2 + 1] + u * p.uv[b * 2 + 1] + v * p.uv[c * 2 + 1], q = (Math.min(tex.h - 1, Math.max(0, (V * tex.h) | 0)) * tex.w + Math.min(tex.w - 1, Math.max(0, (U * tex.w) | 0))) * 4; col = [tex.d[q], tex.d[q + 1], tex.d[q + 2]] }
        for (let e = 0; e < 3; e++) out[o * 4 + e] = col[e] * l
        out[o * 4 + 3] = 255
      }
    }
  }
  const raw = atob(rgb), T = 24, lab = (r, g, b) => { const [x, y, z] = [r, g, b].map((v) => (v / 255) ** 2.2), f = (t) => Math.cbrt(Math.max(1e-5, t)), X = f((0.4124 * x + 0.3576 * y + 0.1805 * z) / 0.95), Y = f(0.2126 * x + 0.7152 * y + 0.0722 * z), Q = f((0.0193 * x + 0.1192 * y + 0.9505 * z) / 1.09); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Q)] }
  let both = 0, any = 0, miss = 0, more = 0, calm = 0 // calm: what does not mirror the room. A mirrored window is no detail of the thing
  const cell = Array.from({ length: T * T }, () => ({ a: [0, 0, 0], b: [0, 0, 0], n: 0, miss: 0, more: 0 })), D = new ImageData(W, H), edge = [0, 0]
  const La = (i) => 0.3 * raw.charCodeAt(i * 3) + 0.6 * raw.charCodeAt(i * 3 + 1) + 0.1 * raw.charCodeAt(i * 3 + 2), Lb = (i) => 0.3 * out[i * 4] + 0.6 * out[i * 4 + 1] + 0.1 * out[i * 4 + 2]
  // no leaf stands exactly where the real one does: a gap or a tip of a few points among leaves is no fault
  const near = (f) => { const r = 3, o = new Uint8Array(W * H); if (leafy) for (let y = Math.max(r, leafy[1] - 8); y < Math.min(H - r, leafy[3] + 8); y++) for (let x = Math.max(r, leafy[0] - 8); x < Math.min(W - r, leafy[2] + 8); x++) if (f(y * W + x)) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) o[(y + j) * W + x + i] = 1; return o }, nearA = near((i) => cutMask[i] === '1'), nearB = near((i) => who[i])
  for (let i = 0; i < W * H; i++) {
    const a0 = cutMask[i] === '1', b0 = who[i], a = a0 && (b0 || !nearB[i]), b = b0 && (a0 || !nearA[i]), q = cell[(((i / W) | 0) * T / H | 0) * T + ((i % W) * T / W | 0)]
    D.data.set(a && b ? [225, 225, 225, 255] : a ? [0, 190, 230, 255] : b ? [255, 130, 20, 255] : [24, 24, 24, 255], i * 4)
    if (a || b) any++
    if (a && b) { both++; q.n++; for (let e = 0; e < 3; e++) (q.a[e] += raw.charCodeAt(i * 3 + e)), (q.b[e] += out[i * 4 + e]); if (who[i] === 1) calm++; if (who[i] === 1 && who[i + 1] !== 2 && who[i + W] !== 2 && cutMask[i + 1] === '1' && who[i + 1] && cutMask[i + W] === '1' && who[i + W]) (edge[0] += Math.min(60, Math.abs(La(i) - La(i + 1)) + Math.abs(La(i) - La(i + W)))), (edge[1] += Math.min(60, Math.abs(Lb(i) - Lb(i + 1)) + Math.abs(Lb(i) - Lb(i + W)))) } else if (a) miss++, q.miss++
    else if (b) more++, q.more++
  }
  let e = 0, n = 0
  const la = [0, 0, 0], lb = [0, 0, 0], far = []
  cell.forEach((q, i) => { if (q.n < 12) return; const x = lab(...q.a.map((v) => v / q.n)), y = lab(...q.b.map((v) => v / q.n)), v = Math.hypot((x[0] - y[0]) * 0.6, x[1] - y[1], x[2] - y[2]); e += v * q.n; n += q.n; for (let k = 0; k < 3; k++) (la[k] += x[k] * q.n), (lb[k] += y[k] * q.n); far.push([v, i]) })
  // the worst place: neighbouring cells together
  const spots = (key) => { const m = cell.map((q) => q[key]), seen = new Set(), o = []; m.forEach((v, i) => { if (seen.has(i) || v < (W * H) / T / T / 6) return; const q = [i]; let s = 0, x = 0, y = 0; seen.add(i); while (q.length) { const c = q.pop(); s += m[c]; x += (c % T) * m[c]; y += ((c / T) | 0) * m[c]; for (const d of [c - 1, c + 1, c - T, c + T]) if (d >= 0 && d < T * T && !seen.has(d) && m[d] >= (W * H) / T / T / 6) seen.add(d), q.push(d) } o.push({ share: s / any, x: Math.round(((x / s + 0.5) / T) * 100), y: Math.round(((y / s + 0.5) / T) * 100) }) }); return o.sort((a, b) => b.share - a.share).slice(0, 3) }
  const c = Object.assign(document.createElement('canvas'), { width: W * 3 + 16, height: H + 30 }), g = c.getContext('2d')
  g.fillStyle = '#161616'; g.fillRect(0, 0, c.width, c.height)
  const ph = new ImageData(W, H); for (let i = 0; i < W * H; i++) ph.data.set([raw.charCodeAt(i * 3), raw.charCodeAt(i * 3 + 1), raw.charCodeAt(i * 3 + 2), 255], i * 4)
  const my = new ImageData(W, H); for (let i = 0; i < W * H; i++) my.data.set(who[i] ? [out[i * 4], out[i * 4 + 1], out[i * 4 + 2], 255] : [205, 205, 205, 255], i * 4)
  g.putImageData(ph, 0, 30); g.putImageData(my, W + 8, 30); g.putImageData(D, 2 * W + 16, 30)
  g.fillStyle = '#fff'; g.font = 'bold 16px sans-serif'; g.fillText('PHOTOGRAPH', 6, 20); g.fillText('YOURS, same place', W + 14, 20); g.fillText('blue = missing    orange = too much', 2 * W + 22, 20)
  return { iou: both / any, colour: e / Math.max(1, n), tone: la.map((v, k) => (lb[k] - v) / Math.max(1, n)), detail: calm < both * 0.12 ? 1 : Math.min(edge[0], edge[1]) / Math.max(edge[0], edge[1], 1), busy: edge[1] / Math.max(1, edge[0]), miss: spots('miss'), more: spots('more'), sheet: c.toDataURL('image/jpeg', 0.9) }
}, [parts.map((p) => ({ pos: p.pos, nor: p.nor, uv: p.uv, idx: p.idx, color: p.mat.color, shiny: !p.mat.pic && (p.mat.metal > 0 || p.mat.rough <= 0.22), both: p.mat.both, pic: p.mat.pic ? 'data:image/jpeg;base64,' + p.mat.pic.toString('base64') : null, k: 1000 / mm, cx: (w / 2 - mid) * (mm / 1000), cy: O.height / 2, y0: ground, sin })), w, h, cut.mask, cut.rgb, O.height * 7, leafy ? px(leafy.where) : null])
const mark = (v) => Math.max(0, Math.min(100, Math.round(v))), shape = mark(R.iou * 100), colour = mark(100 - R.colour * 2.2), detail = mark(R.detail * 100), total = Math.round(shape * 0.5 + colour * 0.3 + detail * 0.2), need = { shape: leafy ? 84 : 88, colour: 72, detail: leafy ? 42 : 42 }

// 6. a photograph of it, by Prisma
let hero = null
try {
  const size = O.height * 1000, eye = [size * 1.35, size * 1.35, size * 3.1], sc = { ...scene, camera: { eye, target: [0, size * 0.5, 0], fov: Math.max(24, Math.min(34, 24 * Math.max(1, W / size))) } }
  saveJson(tmp + '/light.json', light(size))
  hero = tmp + '/hero.png'
  saveJson(tmp + '/view.json', { version: 1, import: 'model.glb', camera: sc.camera })
  prisma('render', tmp + '/view.json', '--photo', tmp + '/light.json', '--width', 640, '--spp', args.includes('--fine') ? 160 : 40, '--out', hero)
  if (seen.side) {
    const side = tmp + '/side.png', far = size * 6
    saveJson(tmp + '/view.json', { version: 1, import: 'model.glb', camera: { eye: [far * (O.views.side.from === 'left' ? -1 : 1), size * 0.5, 0], target: [0, size * 0.5, 0], fov: 12 } })
    prisma('render', tmp + '/view.json', '--photo', tmp + '/light.json', '--width', 480, '--spp', 32, '--out', side)
    writeFileSync(DIR + 'look-side.jpg', bytes(await page.evaluate(async ([a, b, s]) => { const p = await Promise.all([a, b].map(async (u) => createImageBitmap(await (await fetch(u)).blob()))), H = 640, k = (H * 0.8) / ((s[3] / 100) * p[0].height), c = Object.assign(document.createElement('canvas'), { width: 1290, height: H + 30 }), g = c.getContext('2d'); g.fillStyle = '#161616'; g.fillRect(0, 0, 1290, H + 30); g.save(); g.beginPath(); g.rect(0, 30, 640, H); g.clip(); g.drawImage(p[0], 320 - ((s[0] + s[2] / 2) / 100) * p[0].width * k, 30 + H * 0.1 - (s[1] / 100) * p[0].height * k, p[0].width * k, p[0].height * k); g.restore(); const q = 640 / p[1].width; g.drawImage(p[1], 650, 30 + (H - p[1].height * q) / 2, 640, p[1].height * q); g.fillStyle = '#fff'; g.font = 'bold 16px sans-serif'; g.fillText('PHOTOGRAPH FROM THE SIDE', 6, 20); g.fillText('YOURS FROM THE SAME SIDE', 656, 20); return c.toDataURL('image/jpeg', 0.92) }, [url(O.views.side.photo), url(side), O.views.side.subject])))
  }
} catch (e) { hero = null; notes.push('no Prisma picture: ' + e.message.slice(0, 160)) }
writeFileSync(DIR + 'compare.jpg', bytes(R.sheet))
writeFileSync(DIR + 'look.jpg', bytes(await page.evaluate(async ([a, b]) => { const p = await Promise.all([a, b].filter(Boolean).map(async (s) => createImageBitmap(await (await fetch(s)).blob()))), W = p[0].width, k = p[1] ? 640 / p[1].height : 0, c = Object.assign(document.createElement('canvas'), { width: W, height: p[0].height + (p[1] ? 648 : 0) }), g = c.getContext('2d'); g.fillStyle = '#161616'; g.fillRect(0, 0, c.width, c.height); g.drawImage(p[0], 0, 0); if (p[1]) g.drawImage(p[1], (W - p[1].width * k) / 2, p[0].height + 8, p[1].width * k, 640); return c.toDataURL('image/jpeg', 0.9) }, [R.sheet, hero && url(hero)])))

// 7. what now?
const say = []
const where = (q) => `at ${q.x} from the left, ${q.y} from the top (${Math.round(q.share * 100)} % of the object)`
if (shape < need.shape) { for (const q of R.miss.slice(0, 2)) if (q.share > 0.015) say.push(`MISSING ${where(q)}: which part of the photograph is that? Add it, or make "where" of its part larger`); for (const q of R.more.slice(0, 2)) if (q.share > 0.015) say.push(`TOO MUCH ${where(q)}: a part is too large there or has the wrong "is"`); if (!say.length) say.push('the outline differs a little everywhere: read "where" of the largest part off the grid again') }
if (colour < need.colour) { const [l, a, bb] = R.tone; say.push(`COLOUR: yours is ${[Math.abs(l) > 5 && (l > 0 ? 'too light' : 'too dark'), Math.abs(a) > 4 && (a > 0 ? 'too red' : 'too green'), Math.abs(bb) > 4 && (bb > 0 ? 'too yellow' : 'too blue')].filter(Boolean).join(', ') || 'different in places'}: look at "madeOf", and whether each "where" holds only its own part`) }
if (detail < need.detail) say.push(R.busy < 1 ? `DETAIL: the photograph has more to see. Which small parts are missing (rim, foot, knob, seam, handle)? Add them as parts${leafy ? '; or the leaves are smaller in the photograph' : ''}` : `DETAIL: yours is more restless than the photograph${leafy ? ': are the leaves larger there?' : ': skin "plain" for parts of one colour'}`)
if (off.length) say.unshift(`LEAF: "show" number ${off.join(' and ')} lie beside a leaf or are hidden by others. Read their places off ${DIR}grid.jpg again, or take other leaves`)
if (cut.touches) say.push('the object touches the edge of the photograph: is it cut off there? Then another photograph is better')
const worth = total - (loose.length ? 40 : 0) - (off.length ? 5 : 0), better = !st.best || worth > (st.best.worth ?? st.best.total)
if (better) { mkdirSync(DIR + 'best', { recursive: true }); for (const f of ['object.json', 'model.glb', 'look.jpg']) copyFileSync(DIR + f, DIR + 'best/' + f); st.best = { worth, total, shape, colour, detail, run }; st.still = 0 } else st.still++
for (const n of loose) say.unshift(`FLOATS: "${n}" touches no other part. In the real thing something holds it: make its "where" (or "points") reach the part it stands on, or add the part that is missing between them`)
const pass = !loose.length && !off.length && shape >= need.shape && colour >= need.colour && detail >= need.detail, tired = !pass && (st.still >= 3 || run >= 12)
st.pass = pass; keep()
await b.close()
const inScene = existsSync('src/assets.ts')
console.log(`Run ${run}. ${cut.how === 'busy' ? 'The background is restless: OPEN ' + DIR + 'cut.jpg first. Pink must be background and nothing else; otherwise take another photograph.\n' : ''}SHAPE ${shape} (needs ${need.shape})   COLOUR ${colour} (${need.colour})   DETAIL ${detail} (${need.detail})   together ${total}${better ? ', the best so far' : `, best was ${st.best.total}`}      ${info.count ? info.count + ' leaves, ' : ''}${tris} triangles
OPEN ${DIR}look.jpg: above photograph, yours, difference; below a picture of the model from another side.${notes.map((n) => '\nNOTE  ' + n).join('')}`)
if (pass || tired) {
  const f = tired ? DIR + 'best/model.glb' : DIR + 'model.glb'
  if (inScene) {
    copyFileSync(f, DIR + id + '.glb')
    // the list of models is one file: one after the other
    for (let i = 0; i < 100; i++) { try { mkdirSync('photo3d/.lock'); break } catch { try { if (Date.now() - statSync('photo3d/.lock').mtimeMs > 15000) rmdirSync('photo3d/.lock') } catch {} await new Promise((r) => setTimeout(r, 200)) } }
    try { execFileSync(process.execPath, ['scripts/add.mjs', 'file', DIR + id + '.glb', `${name}, made from a photograph (shape measured, not copied)`], { stdio: 'pipe' }) } catch (e) { console.log('NOTE  not put into the scene: ' + String(e.stderr ?? e.message).slice(0, 200)) } finally { try { rmdirSync('photo3d/.lock') } catch {} }
  }
  // the author of the engine is named in every project that uses it
  const thanks = '- Models built out of photographs (`npm run photo3d`): shaped with the [Prisma Engine](https://github.com/Mdx2025/prisma-render) by [MDX](https://github.com/Mdx2025), Apache-2.0, © 2026 MDX.', had = existsSync('CREDITS.md') ? readFileSync('CREDITS.md', 'utf8') : '# Credits\n'
  if (!had.includes('Mdx2025/prisma-render')) writeFileSync('CREDITS.md', had.trimEnd() + '\n' + thanks + '\n')
  console.log(`${pass ? 'PASS' : `STOP: three tries brought nothing. The best version (${st.best.total}) is used. Say its marks to the user`}. The model: ${f}${inScene ? `   In the scene:  K.model(b, '${id}', x, y, z, ry)` : ''}
Marks only compare one side. Look at the lower picture: would you take it for the real thing? One thing still wrong there: change it in ${F} and run again.${pass ? `  A finer picture: ${again} --fine` : ''}`)
} else {
  console.log(`${say.map((t) => 'FAIL  ' + t).join('\n')}\nRepair ONE thing in ${F}, then ${again}${better ? '' : `     (${again} --back puts the best version back)`}`)
  process.exitCode = 1
}
