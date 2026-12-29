// npm run stands     Looks at the finished geometry itself, not at the plan:
//  FLOATS: pieces that touch nothing: lamps without a pole, signs without a wall, roofs without posts.
//  BURIED: flat things (lines on the floor, signs, mats) that lie in or behind the surface they belong on, so that nobody sees them.
//  STUCK CAMERA: views of src/config.ts whose camera stands inside or right in front of something.
//  PERSON: somebody stands before the camera or inside a counter.
//  BLANK: signs and screens that glow and show nothing. NOT HUNG: pictures that were made and are nowhere.
// A thing that really hangs free (a balloon, a bird, a thrown ball): give it "floats": "why" in panel.json, or in its line of src/layout.ts.
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { record } from './status.mjs'

const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
const browser = await launch(),
  page = await browser.newPage()
page.on('pageerror', (e) => console.error('page error:', e.message))
await page.goto(server.resolvedUrls.local[0] + 'scripts/detail.html')
let out
for (let go = 1; !out; go++)
  try {
    out = await page.evaluate(async () => {
      const load = (p) => import(/* @vite-ignore */ p)
      return (await load('/scripts/stands.ts')).stands()
    })
  } catch (e) {
    if (go < 4 && /dynamically imported|context was destroyed|navigat|Outdated/i.test(String(e.message))) {
      await new Promise((f) => setTimeout(f, 1500))
      await page.goto(server.resolvedUrls.local[0] + 'scripts/detail.html')
      continue
    }
    console.error('STOP: the scene does not build: ' + String(e.message).split('\n')[0])
    process.exit(1)
  }
await browser.close()
await server.close()

const free = new Set(existsSync('panel.json') ? JSON.parse(readFileSync('panel.json', 'utf8')).things.filter((t) => t.floats).map((t) => t.name) : []),
  bad = out.floats.filter((f) => !free.has(f.name) && !f.free),
  p = (v) => `(${v.map((x) => x.toFixed(1)).join(', ')})`
for (const f of bad.slice(0, 12))
  console.log(`FAIL  FLOATS: ${f.name || 'something built in src/scene.ts'}: ${f.count > 1 ? f.count + ' pieces touch' : 'a piece touches'} nothing. ${f.count > 1 ? 'One is' : 'It is'} ${f.size.map((v) => v.toFixed(2)).join(' x ')} m, at ${p(f.at)}, ${f.gap ? `${f.gap.toFixed(2)} m from the nearest solid thing` : 'far from everything'}.`)
if (bad.length) console.log('      What carries it in the photograph? Build that (pole, rod, bracket, beam, wall), or move it to what carries it.')
for (const f of out.buried.slice(0, 8)) console.log(`FAIL  BURIED: ${f.name}: ${Math.round(f.part * 100)} % of it lies in or under another surface, for example at ${p(f.at)}. One does not see it, or it flickers. Lift it to 3 to 7 mm in FRONT of that surface. Is the same thing built there twice (once in src/scene.ts or its functions, once in src/layout.ts)? Then take one away, and OPEN the picture: the other one must still be seen.`)
for (const c of out.cameras) console.log(`FAIL  STUCK CAMERA: view "${c.name}" at ${p(c.at)} ${c.why}. Move it to a place where a visitor can stand, about 1.6 m above the floor there.`)
for (const f of out.crowded.slice(0, 8)) console.log(`FAIL  PERSON: the person at ${p(f.at)} ${f.why}. Move the person (src/scene.ts, or "people" in room.json)`)
for (const f of out.empty) console.log(`FAIL  BLANK: ${f.name} glows (${f.area.toFixed(1)} m2) and shows nothing. A sign or screen has writing or a picture: "kit": "sign" or "picture" (room.json, or kit and opts in src/layout.ts), or k.picture(k.write(['...', '...'], w, h), w, h, x, y, z, { glow: 0.75 }) in rough.mjs`)
if (out.unhung.length) console.log(`FAIL  NOT HUNG: these pictures were made and nobody sees them: ${out.unhung.join(', ')}. Hang them ("kit": "picture", "art": "<id>") or take them out of art.json and src/assets.ts`)
const ok = !bad.length && !out.crowded.length && !out.cameras.length && !out.buried.length && !out.empty.length && !out.unhung.length
console.log(ok ? `PASS  everything is carried by something, ${out.views} cameras stand free` : 'FAILED')
record('stands', ok, { floats: bad.length, buried: out.buried.map((f) => f.name), cameras: out.cameras.length, people: out.crowded.length, blank: out.empty.map((f) => f.name), unhung: out.unhung })
process.exit(ok ? 0 : 1)
