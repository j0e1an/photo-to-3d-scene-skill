// npm run kept      For improving a finished scene: is everything still there that one could see before? Compares every shot with the picture taken before the first change.
// Narrow things (lines, rails, letters, posts, small objects) that were there and have nothing in their place now are red in shots/kept/<shot>.jpg.
// Edges of shadows, more light, other colours and new textures are not marked: only what is GONE.
// npm run kept -- --start    keeps the pictures of the present state (npm run next does it once, before the first change)
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { record } from './status.mjs'

const DIR = 'status/kept'
if (process.argv.includes('--start')) {
  mkdirSync(DIR, { recursive: true })
  for (const f of readdirSync('shots').filter((f) => /^\d+.*\.png$/.test(f))) copyFileSync('shots/' + f, `${DIR}/${f}`)
  for (const f of ['config.ts', 'match.ts']) if (existsSync('src/' + f)) copyFileSync('src/' + f, `${DIR}/${f}`)
  console.log(`The pictures before the first change are kept in ${DIR}/`)
  process.exit(0)
}
if (!existsSync(DIR)) (console.error('STOP: no pictures of the state before. npm run try -- <all shots> , then npm run kept -- --start , before the first change.'), process.exit(1))
const vite = await createServer({ logLevel: 'silent', server: { middlewareMode: true, ws: false, hmr: false, watch: null }, appType: 'custom' })
const now = await vite.ssrLoadModule('/src/config.ts'), was = await vite.ssrLoadModule(`/${DIR}/config.ts`).catch(() => now)
await vite.close()
const eye = (c, name) => { const s = c.SHOTS.find((s) => s[0] === name), v = s && c.VIEWS[s[1]]; return v ? JSON.stringify([v.pos, v.look, v.fov ?? 0, s[2]]) : '' },
  shots = readdirSync(DIR).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)).filter((s) => existsSync(`shots/${s}.png`)),
  moved = shots.filter((s) => eye(now, s) !== eye(was, s)), list = shots.filter((s) => !moved.includes(s))
if (moved.length) console.log(`note  not compared, because the camera was moved: ${moved.join(', ')}`)
if (!list.length) (console.log('FAIL  no view has its old camera. Give the views of the scene their old cameras back: ' + DIR + '/config.ts'), record('kept', false, { lost: {} }), process.exit(1))
const browser = await launch(), page = await browser.newPage(), url = (f) => `data:image/png;base64,${readFileSync(f).toString('base64')}`
mkdirSync('shots/kept', { recursive: true })
const lost = {}
let bad = 0
for (const s of list) {
  const r = await page.evaluate(async ([a, b]) => {
    const W = 960, H = 540, load = async (u) => {
      const c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true })
      g.imageSmoothingQuality = 'high'; g.drawImage(await createImageBitmap(await (await fetch(u)).blob()), 0, 0, W, H)
      const d = g.getImageData(0, 0, W, H).data, L = new Float32Array(W * H), S = new Float32Array(W * H)
      for (let i = 0; i < L.length; i++) L[i] = Math.log(12 + 0.3 * d[i * 4] + 0.6 * d[i * 4 + 1] + 0.1 * d[i * 4 + 2]) // logarithm: half the light changes nothing
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; S[i] = 0 }
      // narrow: lighter (or darker) than BOTH sides. A shadow or a step of colour is not
      for (let y = 5; y < H - 5; y++) for (let x = 5; x < W - 5; x++) { const i = y * W + x; for (const [u, v] of [[4, 0], [0, 4], [3, 3], [3, -3]]) { const p = L[i] - L[i + v * W + u], q = L[i] - L[i - v * W - u]; if (p * q > 0) { const m = Math.sign(p) * Math.min(Math.abs(p), Math.abs(q)); if (Math.abs(m) > Math.abs(S[i])) S[i] = m } } }
      return { c, S }
    }, A = await load(a), B = await load(b), out = new OffscreenCanvas(W * 2 + 10, H), g = out.getContext('2d'), n = new Float32Array(144), gone = new Float32Array(144), red = []
    for (let y = 5; y < H - 5; y++) for (let x = 5; x < W - 5; x++) {
      const i = y * W + x
      if (Math.abs(A.S[i]) < 0.1) continue
      let there = false
      for (let v = -4; v <= 4 && !there; v++) for (let u = -4; u <= 4; u++) { const j = i + v * W + u; if (B.S[j] * A.S[i] > 0 && Math.abs(B.S[j]) > Math.min(0.12, Math.abs(A.S[i]) * 0.4)) { there = true; break } }
      const t = Math.floor((y * 9) / H) * 16 + Math.floor((x * 16) / W)
      n[t]++
      if (!there) (gone[t]++, red.push(i))
    }
    g.drawImage(A.c, 0, 0); g.drawImage(B.c, W + 10, 0); g.fillStyle = '#f00'
    for (const i of red) g.fillRect((i % W) - 1, Math.floor(i / W) - 1, 2, 2)
    const all = n.reduce((t, v) => t + v, 0), tiles = [...gone].map((v, t) => ({ t, v, part: v / Math.max(1, n[t]) })).filter((q) => q.v > 25 && q.part > 0.3).sort((p, q) => q.v - p.v)
    g.font = 'bold 22px sans-serif'; g.lineWidth = 3
    tiles.slice(0, 5).forEach((q, k) => { for (const o of [0, W + 10]) { const x = o + (q.t % 16) * 60, y = Math.floor(q.t / 16) * 60; g.strokeStyle = '#ff0'; g.strokeRect(x, y, 60, 60); g.fillStyle = '#ff0'; g.fillText('ABCDE'[k], x + 4, y + 22) } })
    const u8 = new Uint8Array(await (await out.convertToBlob({ type: 'image/jpeg', quality: 0.9 })).arrayBuffer())
    let str = ''
    for (let i = 0; i < u8.length; i += 32768) str += String.fromCharCode(...u8.subarray(i, i + 32768))
    return { share: red.length / Math.max(1, all), tiles: tiles.slice(0, 5).map((q) => ({ x: Math.round(((q.t % 16) + 0.5) * 6.25), y: Math.round((Math.floor(q.t / 16) + 0.5) * 11.1), part: q.part })), jpg: btoa(str) }
  }, [url(`${DIR}/${s}.png`), url(`shots/${s}.png`)])
  writeFileSync(`shots/kept/${s}.jpg`, Buffer.from(r.jpg, 'base64'))
  lost[s] = { share: +r.share.toFixed(3), places: r.tiles.length }
  if (r.tiles.length) bad++
  console.log(`${r.tiles.length ? 'LOOK' : 'ok  '}  ${s}: ${Math.round(r.share * 100)} % of the narrow things of before are gone${r.tiles.length ? '. Most at ' + r.tiles.map((q, k) => `${'ABCDE'[k]} (${q.x} % from the left, ${q.y} % from the top)`).join(', ') : ''}`)
}
await browser.close()
if (bad) console.log(`\nOPEN shots/kept/<shot>.jpg for each LOOK: LEFT before with everything red that is gone, RIGHT now. What THING was red: a line, a sign, a rail, a person, or only a shadow?\nA thing that was right before and is gone or buried now is a FAULT, however good the rest looks: bring it back first.`)
record('kept', true, { lost })
