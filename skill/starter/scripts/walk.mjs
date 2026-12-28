// npm run walk    Sends the real walker through the finished room, with its real floor, walls and doors: does a visitor get away from the start and up to everything one uses?
// npm run plan checks the same with the boxes of src/layout.ts only; it does not know floorAt() and what src/scene.ts builds by hand.
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { record } from './status.mjs'

const things = existsSync('panel.json') ? JSON.parse(readFileSync('panel.json', 'utf8')).things : [],
  notNeeded = things.filter((t) => /^no\b/i.test(t.reach ?? '')).map((t) => t.name.toLowerCase()),
  server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } })
await server.listen()
const browser = await launch(),
  page = await browser.newPage()
page.on('pageerror', (e) => console.error('page error:', e.message))
await page.goto(server.resolvedUrls.local[0] + 'scripts/detail.html')
let out
try {
  out = await page.evaluate(async (no) => (await import(/* @vite-ignore */ '/scripts/walk.ts')).walk(no), notNeeded)
} catch (e) {
  out = { bad: ['the walk could not run: ' + e.message.split('\n')[0]], m2: 0 }
}
await browser.close()
await server.close()
for (const b of out.bad) console.log('FAIL  ' + b)
if (out.bad.length) console.log('What stops the visitor: a thing in src/layout.ts (OPEN shots/plan.jpg), a solid.push() in src/scene.ts, or floorAt() returning null there? Open the way; never set through: true on something solid.')
else console.log(`ok    a visitor walks over ${out.m2.toFixed(0)} m2 and gets to everything one uses`)
console.log(out.bad.length ? 'FAILED' : 'PASS')
record('walk', !out.bad.length, { bad: out.bad, m2: out.m2 })
process.exit(out.bad.length ? 1 : 0)
