// npm run compare   Puts each photograph next to the real one named by `ref` in config VIEWS: shots/compare/<shot>.jpg
// and measures the differences. LEFT = real, RIGHT = yours.
import { requirePhoto } from './evidence.mjs'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { record } from './status.mjs'

const vite = await createServer({
  logLevel: 'error',
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: 'custom',
})
const { SHOTS, VIEWS } = await vite.ssrLoadModule('/src/config.ts')
await vite.close()
const pairs = [],
  missing = []
for (const [shot, view] of SHOTS) {
  const ref = VIEWS[view]?.ref
  if (ref && existsSync(`refs/${ref}.jpg`)) requirePhoto(ref, true)
  if (!ref || !existsSync(`refs/${ref}.jpg`)) missing.push(view)
  else if (existsSync(`shots/${shot}.png`)) pairs.push([shot, ref, !!VIEWS[view].fov])
}
if (missing.length)
  console.log(
    `FAIL  these views have no reference photograph: ${[...new Set(missing)].join(', ')}. Add ref: '07' (a file in refs/) to each in src/config.ts`,
  )
if (!pairs.length) {
  console.log('Nothing to compare. Run "npm run capture" first.')
  process.exit(1)
}
mkdirSync('shots/compare', { recursive: true })
const browser = await launch(),
  page = await browser.newPage(),
  notes = {}
for (const [shot, ref, same] of pairs) {
  const r = await page.evaluate(
    async ([a, b, same]) => {
      const load = async (s) => createImageBitmap(await (await fetch(s)).blob()),
        pics = [await load(a), await load(b)]
      // taken with the camera of the photograph (npm run match): cut both to the part that both show
      if (same) {
        const [p, q] = pics,
          k = Math.min(p.width / p.height, q.width / q.height)
        for (const i of [0, 1]) pics[i] = await createImageBitmap(pics[i], Math.round((pics[i].width - pics[i].height * k) / 2), 0, Math.round(pics[i].height * k), pics[i].height)
      }
      const c = Object.assign(document.createElement('canvas'), { width: 1920, height: 720 }),
        g = c.getContext('2d')
      const stats = pics.map((p, i) => {
        const s = Math.min(956 / p.width, 720 / p.height)
        g.drawImage(p, i * 964, (720 - p.height * s) / 2, p.width * s, p.height * s)
        const q = new OffscreenCanvas(240, 160),
          k = q.getContext('2d'),
          z = Math.max(240 / p.width, 160 / p.height)
        k.drawImage(p, (240 - p.width * z) / 2, (160 - p.height * z) / 2, p.width * z, p.height * z)
        const d = k.getImageData(0, 0, 240, 160).data,
          L = []
        let sat = 0
        for (let j = 0; j < d.length; j += 4) {
          L.push(0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2])
          const m = Math.max(d[j], d[j + 1], d[j + 2])
          sat += m ? (m - Math.min(d[j], d[j + 1], d[j + 2])) / m : 0
        }
        let busy = 0,
          cells = 0
        const zones = Array(9).fill(0)
        for (let y = 0; y < 160; y += 16)
          for (let x = 0; x < 240; x += 16) {
            let e = 0
            for (let v = 1; v < 15; v++)
              for (let u = 1; u < 15; u++) {
                const o = (y + v) * 240 + x + u
                e += Math.abs(L[o] - L[o + 1]) + Math.abs(L[o] - L[o + 240])
              }
            cells++
            if (e / 196 > 9) {
              busy++
              zones[Math.min(2, Math.floor((y / 160) * 3)) * 3 + Math.floor(x / 80)]++
            }
          }
        return {
          light: L.reduce((t, v) => t + v, 0) / L.length,
          dark: (100 * L.filter((v) => v < 45).length) / L.length,
          sat: (100 * sat) / L.length,
          busy: (100 * busy) / cells,
          zones,
          // share of really bright surfaces, and the middle brightness of the upper third (ceiling, upper walls, sky)
          pale: (100 * L.filter((v) => v > 165).length) / L.length,
          top: L.slice(0, 240 * 53).sort((a, b) => a - b)[120 * 53],
        }
      })
      return { url: c.toDataURL('image/jpeg', 0.9), stats }
    },
    [
      `data:image/jpeg;base64,${readFileSync(`refs/${ref}.jpg`).toString('base64')}`,
      `data:image/png;base64,${readFileSync(`shots/${shot}.png`).toString('base64')}`,
      same,
    ],
  )
  writeFileSync(`shots/compare/${shot}.jpg`, Buffer.from(r.url.split(',')[1], 'base64'))
  const [real, mine] = r.stats,
    say = [],
    n = (v) => v.toFixed(0)
  if (!shot.includes('night')) {
    if (mine.light < real.light * 0.85)
      say.push(`TOO DARK (brightness ${n(mine.light)}, real ${n(real.light)}): more or stronger lamps, lighter walls and ceiling`)
    if (mine.light > real.light * 1.35) say.push(`TOO BRIGHT (brightness ${n(mine.light)}, real ${n(real.light)})`)
    if (mine.dark > real.dark + 18) say.push(`TOO MUCH BLACK (${n(mine.dark)}% of the picture, real ${n(real.dark)}%)`)
  }
  if (!shot.includes('night')) {
    if (mine.top < real.top * 0.8 && real.top > 60)
      say.push(
        `UPPER THIRD TOO DARK (${n(mine.top)}, real ${n(real.top)}): ceiling and upper walls are paler and better lit in the photograph`,
      )
    if (mine.pale < real.pale * 0.45 && real.pale > 8)
      say.push(`TOO FEW BRIGHT SURFACES (${n(mine.pale)}% of the picture, real ${n(real.pale)}%): white things look grey here`)
  }
  if (mine.busy < real.busy * 0.8) {
    // name the places, or the number is answered with fine print on things that are already there
    const worst = real.zones
      .map((v, i) => [v - mine.zones[i], i])
      .sort((a, b) => b[0] - a[0])
      .slice(0, 3)
      .filter((z) => z[0] > 1)
      .map((z) => ['upper left', 'upper middle', 'upper right', 'left', 'centre', 'right', 'lower left', 'lower middle', 'lower right'][z[1]])
    say.push(
      `TOO EMPTY (${n(mine.busy)}% of the picture has detail, real ${n(real.busy)}%). Your emptiest parts compared with the photograph: ${worst.join(', ')}. Look there LEFT: which THINGS stand or hang there? Build those`,
    )
  }
  if (mine.sat > real.sat * 1.5 + 5) say.push(`COLOURS TOO STRONG (${n(mine.sat)}, real ${n(real.sat)})`)
  if (mine.sat < real.sat * 0.6 - 3) say.push(`TOO GREY (colour ${n(mine.sat)}, real ${n(real.sat)}): the goods, signs and pictures of the photograph are missing or too pale`)
  notes[shot] = { ref, say, real, mine }
  console.log(
    `${shot}  against refs/${ref}.jpg  ->  shots/compare/${shot}.jpg\n   ${say.length ? say.join('\n   ') : 'no large difference in the measurements (this does NOT mean that it looks like the photograph: open it)'}`,
  )
}
await browser.close()
const bad = missing.length + Object.values(notes).filter((v) => v.say.length).length
console.log(`
Answer these for every picture, with your eyes on LEFT (real) and RIGHT (yours):
  a) Ceiling and walls: same colour and brightness, or are yours grey?
  b) Fullness: how much empty surface is visible between things LEFT, how much RIGHT?
  c) Shapes: which round, soft, sloping or irregular shapes are LEFT, and are they boxes RIGHT?
  d) Print: how large, how varied, how colourful is it LEFT compared with RIGHT?
  e) What is LEFT that is missing RIGHT? Name three things.
  f) Proportions: can you look over the same things LEFT and RIGHT? Are yours too tall, too long, too regular?`)
console.log(
  `NOW OPEN each picture in shots/compare/ and write down the differences you see in REVIEW.md. ${bad ? `${bad} view(s) differ clearly in the measurements.` : ''}`,
)
record('compare', !bad, { notes })
process.exit(bad ? 1 : 0)
