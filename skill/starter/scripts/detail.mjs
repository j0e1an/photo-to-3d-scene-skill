// npm run detail   Is there enough in each view? Counts the modelled parts the camera can see (walls are not considered), without rendering.
// The targets are what the finished station in examples/station measures. An empty room scores low however good its light is.
import { createServer } from 'vite'
import { launch } from './browser.mjs'
const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } }); await server.listen()
const browser = await launch(), page = await browser.newPage(); page.on('pageerror', e => console.error('page error:', e.message))
await page.goto(server.resolvedUrls.local[0] + 'scripts/detail.html')
const rows = await page.evaluate(async () => {
  const load = p => import(/* @vite-ignore */ p), T = await load('/node_modules/three/build/three.module.js'), { VIEWS } = await load('/src/config.ts'), { loadPrintAssets } = await load('/src/prints.ts')
  await loadPrintAssets(); const m = await load(window.MODEL ?? '/src/scene.ts'), parts = [...m.buildStatic().b.parts]; if (!window.MODEL) for (const x of m.buildMoving()) parts.push(...x.b.parts)
  return Object.entries(VIEWS).map(([name, v]) => {
    const cam = new T.PerspectiveCamera(54, 16 / 9, 0.06, 260); cam.position.set(...v.pos); cam.lookAt(...v.look); cam.updateMatrixWorld()
    const f = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), see = parts.map(p => ({ ...p, d: Math.hypot(p.c.x - v.pos[0], p.c.y - v.pos[1], p.c.z - v.pos[2]) })).filter(p => p.d < 20 && f.containsPoint(p.c))
    return { name, near: see.filter(p => p.d < 8).length, all: see.length, small: see.filter(p => p.d < 8 && p.r < 0.05).length, prints: new Set(see.filter(p => p.print).map(p => p.print)).size, colours: new Set(see.map(p => p.color)).size }
  })
})
await browser.close(); await server.close()
const need = { near: 200, all: 1200, small: 90, prints: 15, colours: 34 }; let short = 0
console.log(`${'view'.padEnd(12)}${['parts<8m', 'parts<20m', 'small<8m', 'prints', 'colours'].map(s => s.padStart(11)).join('')}`)
for (const r of rows) { const low = Object.keys(need).filter(k => r[k] < need[k]); if (low.length) short++; console.log(r.name.padEnd(12) + Object.keys(need).map(k => (r[k] + (r[k] < need[k] ? '*' : ' ')).padStart(11)).join('')) }
console.log(`target      ${Object.values(need).map(v => String(v).padStart(10) + ' ').join('')}\n${short ? `${short} view(s) below target in the columns marked *: add detail there (references/realism.md, "Layers of detail").` : 'PASS'}`)
process.exit(short ? 1 : 0)
