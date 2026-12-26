// npm run bake [-- --dirs=256 --lights=72]   Path-traces both lighting moods into public/bake/*.bin
import { createServer } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'
import { STAMP, stamp } from './stamp.mjs'
const source = stamp()
const arg = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')))
const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null }, optimizeDeps: { include: ['three', 'three/tsl', 'three-mesh-bvh', 'three/addons/postprocessing/Pass.js'] } }); await server.listen()
const browser = await launch(); let failed = false
try {
  const page = await browser.newPage(); page.on('console', m => console.log('[bake]', m.text())); page.on('pageerror', e => { failed = true; console.error('[bake]', e.message) })
  page.setDefaultTimeout(0); await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/scripts/bake.html?${new URLSearchParams(arg)}`)
  // goto resolves once the module has run. Polling here would starve: the tracer leaves no animation frames.
  const out = await page.evaluate(() => window.baked); if (out?.length !== 2) throw new Error('bake returned nothing'); mkdirSync('public/bake', { recursive: true })
  writeFileSync(STAMP, source)
  for (const [i, n] of ['active', 'night'].entries()) { const b = Buffer.from(out[i], 'base64'); writeFileSync(`public/bake/${n}.bin`, b); console.log(`public/bake/${n}.bin ${(b.length / 1e6).toFixed(1)} MB`) }
} catch (e) { failed = true; console.error(e.message) } finally { await browser.close(); await server.close() }
process.exit(failed ? 1 : 0)
