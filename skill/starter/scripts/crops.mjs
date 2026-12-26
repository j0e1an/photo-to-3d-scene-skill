// npm run crops [-- --shot=01-hero-day]   Cuts each photograph into 100% tiles (640x540) in shots/crops so nothing is judged from a thumbnail.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'
const only = process.argv.find((a) => a.startsWith('--shot='))?.slice(7),
  b = await launch(),
  p = await b.newPage()
mkdirSync('shots/crops', { recursive: true })
for (const f of readdirSync('shots').filter((f) => f.endsWith('.png') && (!only || f.startsWith(only)))) {
  const tiles = await p.evaluate(
    async (s) => {
      const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()),
        o = []
      for (let y = 0; y < i.height; y += 540)
        for (let x = 0; x < i.width; x += 640) {
          const c = Object.assign(document.createElement('canvas'), { width: 640, height: 540 })
          c.getContext('2d').drawImage(i, -x, -y)
          o.push([x, y, c.toDataURL('image/png')])
        }
      return o
    },
    readFileSync('shots/' + f).toString('base64'),
  )
  for (const [x, y, u] of tiles) {
    const n = `shots/crops/${f.slice(0, -4)}_x${x}_y${y}.png`
    writeFileSync(n, Buffer.from(u.split(',')[1], 'base64'))
    console.log(n)
  }
}
await b.close()
