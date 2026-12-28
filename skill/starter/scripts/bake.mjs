// npm run bake [-- --dirs=256 --lights=72]   Path-traces both lighting moods into public/bake/*.bin
// Flat surfaces get light pictures of their own: --texel=0.04 (metres per pixel) --rays=256 --surfaces=0 (without them)
import { createServer } from 'vite'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'
import { STAMP, stamp } from './stamp.mjs'
import { record } from './status.mjs'
const source = stamp()
const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')))
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  optimizeDeps: { include: ['three', 'three/tsl', 'three-mesh-bvh', 'three/addons/postprocessing/Pass.js'] },
})
await server.listen()
const browser = await launch()
let failed = false
try {
  const page = await browser.newPage()
  page.on('console', (m) => console.log('[bake]', m.text()))
  page.on('pageerror', (e) => {
    failed = true
    console.error('[bake]', e.message)
  })
  page.setDefaultTimeout(0)
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/scripts/bake.html?${new URLSearchParams(arg)}`)
  // goto resolves once the module has run. Polling here would starve: the tracer leaves no animation frames.
  const out = await page.evaluate(() => window.baked)
  if (!out?.active) throw new Error('bake returned nothing')
  rmSync('public/bake', { recursive: true, force: true }) // boxes and sun positions of an earlier version
  mkdirSync('public/bake', { recursive: true })
  writeFileSync(STAMP, source)
  for (const [n, data] of Object.entries(out)) {
    const b = Buffer.from(data, 'base64')
    const file = n.includes('.') ? n : n + '.bin'
    writeFileSync(`public/bake/${file}`, b)
    console.log(`public/bake/${file} ${(b.length / 1e6).toFixed(1)} MB`)
  }
} catch (e) {
  failed = true
  console.error(e.message)
} finally {
  await browser.close()
  await server.close()
}
record('bake', !failed, { full: !arg.dirs || +arg.dirs >= 256 })
process.exit(failed ? 1 : 0)
