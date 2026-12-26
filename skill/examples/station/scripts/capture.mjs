// npm run capture [-- --only=01,05 --size=1920x1080 --backend=webgpu --out=shots --frames=12]
// Serves the production build, waits for TRAA to converge, saves the fixed views and fails on any error or 4xx/5xx.
import { preview } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'
const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')))
const SHOTS = [
  ['01-hero-active', 'view=hero&train=stop,approach'],
  ['02-train-doors-tunnel', 'view=tunnel&train=stop,clear'],
  ['03-escalator-b1f', 'view=stairs&train=clear,stop'],
  ['04-vending-closeup', 'view=vending&train=stop,clear'],
  ['05-hero-late-night', 'view=hero&mood=night&train=clear,approach'],
  ['06-wide-overview', 'view=overview&train=stop,stop'],
  ['07-concourse', 'view=concourse&train=clear'],
].filter((s) => (arg.only ? arg.only.split(',').some((o) => s[0].startsWith(o)) : s[0] < '07'))
const [width, height] = (arg.size ?? '1920x1080').split('x').map(Number),
  frames = +(arg.frames ?? 12),
  out = arg.out ?? 'shots',
  gpu = arg.backend === 'webgpu',
  problems = []
mkdirSync(out, { recursive: true })
const server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 0 } }),
  base = server.resolvedUrls.local[0],
  browser = await launch(gpu)
let page,
  name = 'load'
const bad = (m) => {
  problems.push(`${name}: ${m}`)
  console.error('  !', name, m)
}
const open = async (query) => {
  page = await browser.newPage({ viewport: { width, height } })
  page.on('console', (m) => {
    if (m.type() === 'error') bad('console: ' + m.text().slice(0, 1500))
    else if (arg.verbose) console.log('   ', m.type(), m.text().slice(0, 400))
  })
  page.on('pageerror', (e) => bad('pageerror: ' + (e.stack ?? e.message).slice(0, 1500)))
  page.on('requestfailed', (r) => bad('request failed: ' + r.url()))
  page.on('response', (r) => {
    if (r.status() >= 400) bad(`HTTP ${r.status()} ${r.url()}`)
  })
  await page.goto(`${base}?${query}&freeze&clean&pr=1${gpu ? '' : '&backend=webgl'}`)
}
// The first view loads the page from its URL; the others reuse it, which saves rebuilding the station each time.
const shoot = async ([n, query]) => {
  name = n
  const t = Date.now(),
    q = new URLSearchParams(query)
  try {
    if (!page) await open(query)
    else
      await page.evaluate(
        ([v, h, m]) => {
          window.station.set(v, h, m)
          window.station.resume()
        },
        [q.get('view'), q.get('train').split(','), q.get('mood') === 'night'],
      )
    await page.waitForFunction(
      (n) => (window.station && window.station.frames >= n) || document.getElementById('step')?.textContent.startsWith('起動'),
      frames,
      { timeout: 240000, polling: 200 },
    )
    const info = await page.evaluate(() => {
      const s = window.station
      if (!s) throw new Error(document.getElementById('step').textContent)
      s.renderer.setAnimationLoop(null)
      return {
        webgpu: !!s.renderer.backend.isWebGPUBackend,
        calls: s.renderer.info.render.drawCalls,
        tris: s.renderer.info.render.triangles,
      }
    })
    await page.evaluate(() => {
      document.getElementById('load')?.remove()
    }) // headless software Vulkan never presents a WebGPU canvas, so that backend is read back from the film pass
    const url = gpu
      ? await page.evaluate(async () => {
          const o = window.station.optics,
            d = await o.snapshot(),
            c = Object.assign(document.createElement('canvas'), { width: o.w, height: o.h })
          c.getContext('2d').putImageData(new ImageData(d, o.w, o.h), 0, 0)
          return c.toDataURL('image/png')
        })
      : null
    const png = url ? Buffer.from(url.split(',')[1], 'base64') : await page.screenshot({ timeout: 120000 })
    writeFileSync(`${out}/${name}.png`, png)
    const sd = await page.evaluate(async (b) => {
      const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + b)).blob()),
        c = new OffscreenCanvas(96, 54),
        g = c.getContext('2d')
      g.drawImage(i, 0, 0, 96, 54)
      const d = g.getImageData(0, 0, 96, 54).data
      let s = 0,
        q = 0,
        n = 0
      for (let k = 0; k < d.length; k += 4) {
        const v = d[k + 1]
        s += v
        q += v * v
        n++
      }
      return Math.sqrt(q / n - (s / n) ** 2)
    }, png.toString('base64'))
    if (sd < 12) bad(`image is blank or nearly uniform (sd ${sd.toFixed(1)})`)
    if (gpu && !info.webgpu) bad('expected the WebGPU backend')
    console.log(
      `${name}  ${((Date.now() - t) / 1000).toFixed(0)} s  ${info.webgpu ? 'WebGPU' : 'WebGL2'}  ${info.calls} draws  ${(info.tris / 1e6).toFixed(2)} M tris`,
    )
  } catch (e) {
    bad(e.message.slice(0, 600))
  }
}
for (const s of SHOTS) await shoot(s)
await browser.close()
await new Promise((r) => server.httpServer.close(r))
console.log(
  problems.length ? `FAILED with ${problems.length} problem(s)` : 'PASS: no console errors, page errors or failed requests',
)
process.exit(problems.length ? 1 : 0)
