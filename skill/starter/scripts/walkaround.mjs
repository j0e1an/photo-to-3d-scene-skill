// npm run walkaround   Stands on every spot of the floor, looks in all directions, and finds two things no photograph shows you:
//  HOLES: directions in which there is nothing at all (a missing wall, a gap, a panel seen from behind). They render black.
//  and says how many parts one sees from a typical spot. That is only for reading: how full a place must be is decided by its photograph (npm run compare).
// The spots are chosen by this script, so moving your cameras changes nothing.
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { record } from './status.mjs'

const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
const browser = await launch(),
  page = await browser.newPage()
page.on('pageerror', (e) => console.error('page error:', e.message))
await page.goto(server.resolvedUrls.local[0] + 'scripts/detail.html')
const out = await page.evaluate(async () => {
  const load = (p) => import(/* @vite-ignore */ p)
  const { walkaround } = await load('/scripts/walkaround.ts')
  return walkaround()
})
await browser.close()
await server.close()

const { spots, holes, share, median } = out
console.log(`${spots} standing spots checked`)
let ok = spots > 0
if (!spots) console.log('FAIL  no spot to stand on: check floorAt() and GRID')
if (share > 0.002) {
  ok = false
  console.log(
    `FAIL  HOLES: ${(share * 100).toFixed(1)}% of all directions hit nothing. Those parts of the picture are black. Worst places:`,
  )
  for (const h of holes)
    console.log(`        standing at (${h.x}, ${h.z}) looking ${h.side}: ${h.count} rays escape past (${h.at.join(', ')})`)
  console.log(
    '      Build what is missing there: a wall, a ceiling, the far side of the street, or a dark sky surface for outdoor scenes.',
  )
} else console.log('ok    no holes')
const words = {
    parts: 'parts within 12 m',
    small: 'small parts (under 5 cm) within 6 m',
    prints: 'different prints',
    colours: 'different colours',
  }
console.log(`For reading, no limit: from a typical spot one sees ${Object.keys(words).map((k) => `${median[k]} ${words[k]}`).join(', ')}.\nA packed station has 692, 51, 11 and 31; a clean hall or a sports court has far fewer, and that is right. Add only what the photographs show, never things to raise a number.`)
console.log(ok ? 'PASS' : 'FAILED')
record('walkaround', ok, { share, median, spots })
process.exit(ok ? 0 : 1)
