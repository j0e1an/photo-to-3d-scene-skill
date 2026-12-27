// npm run panel                   Pictures of the whole scene from several places, before anything is built: refs/invented/sheet.jpg
// npm run panel -- --only=back    makes this one again
// Reads panel.json. A view that a photograph shows is taken from that photograph; the others are painted in the same style and marked INVENTED.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'
import { findServer, picture } from './comfy.mjs'
import { record } from './status.mjs'

const form = `{
  "style": "small pharmacy in a side street of Lisbon, winter evening, cool white tube lamps, white tiles, pale green shelves, about 15 years old, clean",
  "views": [
    { "name": "main", "photo": "07" },
    { "name": "left", "see": "from left to right: drawers with small labels, a scale, a door with a frosted pane" },
    { "name": "back", "see": "the glass entrance from inside, umbrella stand on the left, dark wet street behind the glass" }
  ]
}`,
  stop = (m) => {
    console.error(`STOP: ${m}\n${form}`)
    process.exit(1)
  }
if (!existsSync('panel.json')) stop('write panel.json first. style = the words that are true for EVERY picture: place, time, light, floor, walls, age. views = main, left, back, right, outside, the most important detail:')
let p
try {
  p = JSON.parse(readFileSync('panel.json', 'utf8'))
} catch (e) {
  stop('panel.json is not valid JSON: ' + e.message)
}
const V = p.views ?? [],
  only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',')
if ((p.style ?? '').length < 60) stop('"style" is too short: place, time, light, floor, walls, colours, age')
if (V.length < 5) stop(`${V.length} views; 5 or more are needed: main, left, back, right and one close detail or the outside`)
const wrong = V.filter((v) => !/^[a-z0-9-]+$/.test(v.name ?? '') || (v.photo ? !existsSync(`refs/${v.photo}.jpg`) : (v.see ?? '').length < 40))
if (wrong.length) stop('each view needs a name (small letters) and either "photo" (a number in refs/) or "see" (40 letters or more, from left to right): ' + wrong.map((v) => v.name).join(', '))
mkdirSync('refs/invented/mine', { recursive: true })
const file = (v) => (v.photo ? `refs/${v.photo}.jpg` : `refs/invented/${v.name}.jpg`),
  mine = (v) => ['png', 'jpg', 'jpeg', 'webp'].map((e) => `refs/invented/mine/${v.name}.${e}`).find(existsSync),
  todo = V.filter((v) => !v.photo && (only ? only.includes(v.name) : !existsSync(file(v)))),
  server = todo.some((v) => !mine(v)) ? await findServer() : null,
  b = await launch(),
  page = await b.newPage()
let bad = 0
for (const v of todo) {
  const ask = `Realistic amateur photograph taken at eye height with a normal lens, straight verticals, deep focus. The place: ${p.style}. One sees ${v.see}. In daily use, no people, nothing staged.`
  if (!mine(v) && !server?.painter) {
    bad++
    console.log(`No image server answered. Make refs/invented/mine/${v.name}.png (1216x832) with your own image tool, or let the user make it in Gemini or ChatGPT, then run this again. Without any tool describe the views to the user in words.\n   ${ask}`)
    continue
  }
  const pic = mine(v) ? readFileSync(mine(v)) : await picture(server, ask, 1216, 832, Math.floor(Math.random() * 1e9)).catch((e) => (console.log(`FAIL  ${v.name}: ${e.message.slice(0, 200)}`), bad++, null))
  if (!pic) continue
  const out = await page.evaluate(async (d) => {
    const m = await createImageBitmap(await (await fetch(d)).blob()),
      c = Object.assign(document.createElement('canvas'), { width: m.width, height: m.height + 40 }),
      g = c.getContext('2d')
    g.fillStyle = '#b3261e'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(m, 0, 0)
    g.fillStyle = '#fff'
    g.font = 'bold 22px sans-serif'
    g.fillText('INVENTED: not a photograph of the place', 14, m.height + 28)
    return c.toDataURL('image/jpeg', 0.9)
  }, 'data:image/png;base64,' + pic.toString('base64'))
  writeFileSync(file(v), Buffer.from(out.split(',')[1], 'base64'))
  console.log(file(v))
}
const ready = V.filter((v) => existsSync(file(v)))
if (ready.length) {
  const out = await page.evaluate(async (items) => {
    const W = 620, H = 450, n = Math.min(3, items.length),
      c = Object.assign(document.createElement('canvas'), { width: n * W, height: Math.ceil(items.length / n) * H }), g = c.getContext('2d')
    g.fillStyle = '#222'
    g.fillRect(0, 0, c.width, c.height)
    g.font = 'bold 18px sans-serif'
    g.fillStyle = '#fff'
    for (const [i, [name, src]] of items.entries()) {
      const m = await createImageBitmap(await (await fetch(src)).blob()), k = Math.min((W - 6) / m.width, (H - 32) / m.height), x = (i % n) * W, y = Math.floor(i / n) * H
      g.drawImage(m, x + (W - m.width * k) / 2, y + 28, m.width * k, m.height * k)
      g.fillText(name, x + 8, y + 20)
    }
    return c.toDataURL('image/jpeg', 0.88)
  }, ready.map((v) => [`${v.name}   ${v.photo ? 'real photograph ' + v.photo : 'INVENTED'}`, 'data:image/jpeg;base64,' + readFileSync(file(v)).toString('base64')]))
  writeFileSync('refs/invented/sheet.jpg', Buffer.from(out.split(',')[1], 'base64'))
}
await b.close()
record('panel', !bad && ready.length === V.length, { views: V.map((v) => v.name) })
console.log(`${ready.length} of ${V.length} views. OPEN refs/invented/sheet.jpg. Do all look like ONE place: same floor, walls, lamps, age? If not, make "style" more exact and run  npm run panel -- --only=<name>`)
process.exit(bad ? 1 : 0)
