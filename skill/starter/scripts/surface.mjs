// npm run surface                  Makes a floor or wall material for every line of surfaces.json that has none yet.
// npm run surface -- --only=id     Makes it again (another attempt)
// The picture is generated WITHOUT joints: K.scan(id, { joint }) cuts them, so tiles keep their exact size and never repeat.
// Source of the picture, the first that exists: art/mine/<id>.png, then a ComfyUI server (see paint.mjs). Without both it prints the prompts.
// From the picture it makes three files that belong together: colour (even light, no edges), height as a normal map, and roughness.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { readAssets, writeAssets } from './asset-list.mjs'
import { launch } from './browser.mjs'
import { findServer, note, picture } from './comfy.mjs'
import { record } from './status.mjs'

const stop = (m) => {
  console.error('STOP: ' + m)
  process.exit(1)
}
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',')
if (!existsSync('surfaces.json'))
  stop(`Write surfaces.json first, one line for each material that "npm run find -- texture <word>" does not have:
[
  { "id": "terrazzo_grey", "look": "polished grey terrazzo with small white and black marble chips", "size": 1.2, "rough": 0.3, "relief": 0.1 }
]
size = how many metres the picture covers. rough: 0.1 polished, 0.3 satin, 0.6 matt, 0.9 raw. relief: 0 smooth, 0.3 plaster, 1 rough stone.`)
let list
try {
  list = JSON.parse(readFileSync('surfaces.json', 'utf8'))
} catch (e) {
  stop('surfaces.json is not valid JSON: ' + e.message)
}
const wrong = list.filter((d) => !/^[a-z0-9_]+$/.test(d.id ?? '') || (d.look ?? '').length < 10 || !(d.size > 0.1 && d.size < 12))
if (wrong.length) stop('These lines need id (small letters, digits, _), look (what it is, its colours) and size in metres:\n' + wrong.map((d) => '  ' + JSON.stringify(d)).join('\n'))
const ask = (d) =>
  `Material texture photographed straight from above, flat, filling the whole image from edge to edge: ${d.look}. It shows a piece ${d.size} metres wide, so the details are small. Just ONE continuous surface, absolutely NO tile divisions, no joints, no grout, no edges, no pattern of squares. Flat uniform diffuse light, no shine, no shadows, no vignette. The same everywhere, no single large feature that catches the eye.`
const A = readAssets(),
  todo = list.filter((d) => (only ? only.includes(d.id) : !A.TEXTURES[d.id] || !existsSync(`public/tex/${d.id}_diff.jpg`))),
  mine = (id) => ['png', 'jpg', 'jpeg', 'webp'].map((e) => `art/mine/${id}.${e}`).find(existsSync),
  server = todo.some((d) => !mine(d.id)) ? await findServer() : null
mkdirSync('public/tex', { recursive: true })
mkdirSync('art/mine', { recursive: true })
const failed = []
if (todo.length) {
  const b = await launch(),
    page = await b.newPage()
  for (const d of todo) {
    const file = mine(d.id)
    if (!file && !server?.painter) {
      failed.push(d.id)
      console.log(`No image server. Make this picture (1024x1024) with your own tool, Gemini or ChatGPT, and save it as art/mine/${d.id}.png, or put the address of a ComfyUI server into ${note}:\n   ${ask(d)}\n`)
      continue
    }
    try {
      const seed = only ? Math.floor(Math.random() * 1e9) : parseInt(createHash('sha256').update(d.id).digest('hex').slice(0, 7), 16),
        pic = file ? readFileSync(file) : await picture(server, ask(d), 1024, 1024, seed)
      const out = await page.evaluate(work, [pic.toString('base64'), d.rough ?? 0.5, d.relief ?? 0.3])
      for (const [k, v] of Object.entries(out)) writeFileSync(`public/tex/${d.id}_${k}.jpg`, Buffer.from(v.split(',')[1], 'base64'))
      A.TEXTURES[d.id] = { name: d.look, size: [d.size, d.size], own: true }
      writeAssets(A)
      console.log(`${d.id}  ready. OPEN public/tex/${d.id}_diff.jpg: no lines, no shine, nothing that catches the eye?`)
    } catch (e) {
      failed.push(d.id)
      console.log(`FAIL  ${d.id}: ${e.message.slice(0, 300)}`)
    }
  }
  await b.close()
}
console.log(`In the scene:  K.scan('<id>', { floor: true, joint: { w: 0.6, h: 0.6, gap: 0.003, color: 0x4a4844 } })   shift: 0.5 = every second row moved by half (bricks, planks)`)
record('surface', !failed.length, { made: Object.keys(A.TEXTURES).filter((k) => A.TEXTURES[k].own) })
process.exit(failed.length ? 1 : 0)

/** Runs in the page: evens out the light, closes the edges, derives height and roughness. */
async function work([b64, rough, relief]) {
  const n = 1024,
    m = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob())
  const canvas = () => Object.assign(document.createElement('canvas'), { width: n, height: n }),
    c = canvas(),
    g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(m, 0, 0, n, n)
  const src = g.getImageData(0, 0, n, n).data
  // 1. seamless: mix with itself moved by half; the seams of one lie in the middle of the other. Dividing by the spread keeps the contrast.
  const w = (x) => {
      const t = Math.min(1, Math.max(0, (Math.min(x, n - x) / n - 0.06) / 0.18))
      return t * t * (3 - 2 * t)
    },
    mean = [0, 0, 0]
  for (let i = 0; i < src.length; i += 4) for (let k = 0; k < 3; k++) mean[k] += src[i + k] / (n * n)
  let px = Float32Array.from({ length: n * n * 3 }, (_, i) => src[Math.floor(i / 3) * 4 + (i % 3)])
  // first left and right, then top and bottom: both at once leaves seams in the middle of the edges
  for (const across of [true, false]) {
    const to = new Float32Array(px.length)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const a = w(across ? x : y),
          i = (y * n + x) * 3,
          j = across ? (y * n + ((x + n / 2) % n)) * 3 : (((y + n / 2) % n) * n + x) * 3,
          s = Math.sqrt(a * a + (1 - a) * (1 - a))
        for (let k = 0; k < 3; k++) to[i + k] = mean[k] + (a * (px[i + k] - mean[k]) + (1 - a) * (px[j + k] - mean[k])) / s
      }
    px = to
  }
  // 2. even light: take out everything slower than a sixteenth of the picture
  const q = 16,
    slow = new Float32Array(q * q * 3)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 3; k++) slow[(((y * q) / n) | 0) * q * 3 + (((x * q) / n) | 0) * 3 + k] += px[(y * n + x) * 3 + k] / ((n / q) * (n / q))
  const at = (x, y, k) => slow[(((y + q) % q) * q + ((x + q) % q)) * 3 + k]
  const lum = new Float32Array(n * n)
  const col = g.createImageData(n, n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x / n) * q - 0.5,
        v = (y / n) * q - 0.5,
        i = Math.floor(u),
        j = Math.floor(v),
        a = u - i,
        b = v - j,
        o = y * n + x
      for (let k = 0; k < 3; k++) {
        const s = (at(i, j, k) * (1 - a) + at(i + 1, j, k) * a) * (1 - b) + (at(i, j + 1, k) * (1 - a) + at(i + 1, j + 1, k) * a) * b
        const p = Math.min(255, Math.max(0, px[o * 3 + k] - (s - mean[k]) * 0.8))
        col.data[o * 4 + k] = p
        lum[o] += p * [0.3, 0.59, 0.11][k]
      }
      col.data[o * 4 + 3] = 255
    }
  g.putImageData(col, 0, 0)
  const diff = c.toDataURL('image/jpeg', 0.92)
  let avg = 0
  for (const v of lum) avg += v / lum.length
  const nor = g.createImageData(n, n),
    rgh = g.createImageData(n, n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const o = y * n + x,
        L = (dx, dy) => lum[((y + dy + n) % n) * n + ((x + dx + n) % n)]
      const sx = ((L(1, 0) - L(-1, 0)) * 2 + L(1, 1) - L(-1, 1) + L(1, -1) - L(-1, -1)) / 8,
        sy = ((L(0, 1) - L(0, -1)) * 2 + L(1, 1) - L(1, -1) + L(-1, 1) - L(-1, -1)) / 8,
        a = (-sx / 26) * relief,
        b = (sy / 26) * relief,
        l = Math.hypot(a, b, 1)
      nor.data.set([(a / l) * 127.5 + 127.5, (b / l) * 127.5 + 127.5, (1 / l) * 127.5 + 127.5, 255], o * 4)
      const r = 255 * Math.min(1, Math.max(0.04, rough - ((lum[o] - avg) / 255) * 0.35))
      rgh.data.set([r, r, r, 255], o * 4)
    }
  g.putImageData(nor, 0, 0)
  const normal = c.toDataURL('image/jpeg', 0.92)
  g.putImageData(rgh, 0, 0)
  return { diff, nor: normal, rough: c.toDataURL('image/jpeg', 0.9) }
}
