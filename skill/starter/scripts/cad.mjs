// npm run cad -- washbasin      Builds models/washbasin.cad.mjs into an exact 3D model: round-overs, hollows, bends and curves from formulas (2 to 5 s, no graphics card)
// npm run cad -- --start         All approved simple models of the panel as exact models, to begin with
// npm run cad                   The words on one page, with an example
// The kernel is OpenCASCADE (LGPL-2.1) through replicad (MIT). They are fetched into this project at the first use and only run here: the finished scene contains nothing of them.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readAssets, writeAssets } from './asset-list.mjs'
import { record } from './status.mjs'

const id = process.argv[2]?.replace(/^models[\\/]/, '').replace(/\.cad\.mjs$/, '')
if (!id) {
  console.log(`models/<name>.cad.mjs     (name: small letters, digits, _)     METRES. x right, y UP, z towards you. Foot at y = 0, middle at x = z = 0.

export default (c) => {
  // a white basin let into an oak top
  const hollow = c.bowl(0.42, 0.3, 0.13, { corner: 0.08, top: 0.045 })
  c.part('top', c.block(0.92, 0.045, 0.52, { corner: 0.008 }).cut(hollow).round(0.004, 'top'), '#b8733a', { rough: 0.5 })
  c.part('basin', c.block(0.45, 0.15, 0.33, { corner: 0.09 }).at(0, -0.107, 0).cut(c.bowl(0.41, 0.29, 0.125, { corner: 0.08, top: 0.043 })), '#ffffff', c.enamel)
  c.part('drain', c.cyl(0.022, 0.004, { edge: 0.001 }).at(0, -0.082, 0), '#c8ccd0', c.chrome)
}

Shapes      c.block(w, h, d, { corner, edge })   c.cyl(r, h, { top, edge })   c.ball(r)   c.egg(a, b, c)   c.ring(R, r)
Turned      c.turn([[radius, height], ...], { smooth, wall })          bottle, vase, lamp, knob, cup (wall = hollow)
Bent        c.sweep([[x, y, z], ...], r, { bend, wall })               pipe, tap, handle, frame, hose
Outline     c.plate([[x, y], ...], thickness, { round })               side of a chair, bracket, sign
Formula     c.formula(t => [x, z], height)   c.superoval(w, d, h, n)   anything one can calculate, t = 0..1
Changing    c.loft([[height, w, d, corner], ...])                      housings, seats, lamp shades, cars
Hollow      c.bowl(w, d, deep, { corner, slope, floor, top })          cut it out of a block: sink, tub, tray
Change      .at(x, y, z)  .turn('x', degrees)  .cut(a, b)  .join(a)  .both(a)  .round(r, 'all' | 'top' | 'bottom' | 'upright')  .bevel(r)  .hollow(wall, 'top' | 'front')
Finished    c.part('tub', c.vessel({ w, h, d, rim, deep }), colour, c.enamel)     c.tap({ h, reach, r })     c.handle({ length, stand, r, colour, look })
Material    { rough, metal } or  c.chrome  c.steel  c.enamel ;  { glass: true } ;  { glow: 1.5 } shines (add b.light for real light in the room)

Then:  npm run cad -- <name>     and in src/objects.ts   K.model(b, '<name>', 0, 0, 0)`)
  process.exit(0)
}
if (!existsSync('node_modules/replicad') || !existsSync('node_modules/replicad-opencascadejs')) {
  console.log('Fetching the CAD kernel (50 MB, only once) ...')
  const r = spawnSync('npm', ['install', '--save-dev', '--ignore-scripts', '--no-audit', '--no-fund', 'replicad@1.2.2', 'replicad-opencascadejs@1.2.1'], { encoding: 'utf8', shell: process.platform === 'win32', timeout: 280000 })
  if (r.status) (record('cad-start', false, { offline: true }), console.error(`STOP: it could not be fetched. Build it in three.js code instead (K.three).\n${(r.stderr ?? '').split('\n').slice(0, 4).join('\n')}`), process.exit(1))
}
if (process.argv[2] === '--start') {
  const { startModels } = await import('./cad-start.mjs')
  await startModels(process.argv.slice(3))
  process.exit(0)
}
if (!/^[a-z0-9_]+$/.test(id) || !existsSync(`models/${id}.cad.mjs`)) {
  console.error(`STOP: write models/<name>.cad.mjs first (name: small letters, digits, _). "npm run cad" alone shows the words and an example.`)
  process.exit(1)
}
const { cad, meshes, notes } = await import('./cad-kit.mjs'),
  t0 = Date.now()
let M
try {
  const make = (await import(pathToFileURL(resolve(`models/${id}.cad.mjs`)).href)).default
  if (typeof make !== 'function') throw new Error('the file must begin with  export default (c) => { ... }')
  await make(cad)
  M = meshes()
  if (!M.length) throw new Error("nothing was made: every piece needs c.part('name', shape, '#colour')")
} catch (e) {
  // the kernel throws numbers: say where instead
  const line = String(e?.stack ?? '').match(/\.cad\.mjs[^:]*:(\d+)/)?.[1]
  console.error(`FAIL  models/${id}.cad.mjs${line ? ', line ' + line : ''}: ${e?.message ?? `the kernel could not make this shape (${e})`}\nMake that piece simpler: smaller round-over, round BEFORE cut, no two faces exactly on each other (move one by 0.0005). The model from before, if any, was kept.`)
  record('cad', false, { made: [id] })
  process.exit(1)
}
const lo = [0, 1, 2].map((k) => Math.min(...M.map((m) => m.v.reduce((s, v, i) => (i % 3 === k && v < s ? v : s), 1e9)))),
  hi = [0, 1, 2].map((k) => Math.max(...M.map((m) => m.v.reduce((s, v, i) => (i % 3 === k && v > s ? v : s), -1e9)))),
  size = hi.map((v, k) => v - lo[k]),
  tris = M.reduce((s, m) => s + m.i.length / 3, 0)
if (Math.max(...size) > 60 || tris > 150000) {
  console.error(`FAIL  ${id}: ${size.map((v) => v.toFixed(2)).join(' x ')} m, ${tris} triangles. Metres, not millimetres; at most 150000 triangles.`)
  process.exit(1)
}
// ---------------------------------------------------------------- .glb
const bin = [],
  views = [],
  acc = [],
  put = (a, target) => {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength),
      off = bin.reduce((s, q) => s + q.length, 0)
    bin.push(b, Buffer.alloc((4 - (b.length % 4)) % 4))
    views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target })
    return views.length - 1
  },
  linear = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)),
  doc = { asset: { version: '2.0', generator: 'npm run cad' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: acc, bufferViews: views, buffers: [{ byteLength: 0 }] }
for (const m of M) {
  if (!/^#[0-9a-f]{6}$/i.test(m.colour)) (console.error(`FAIL  part "${m.name}": the colour must look like '#c8ccd0'`), process.exit(1))
  const a = acc.length,
    col = (k) => m.v.filter((_, i) => i % 3 === k)
  acc.push({ bufferView: put(m.v, 34962), componentType: 5126, count: m.v.length / 3, type: 'VEC3', min: [0, 1, 2].map((k) => col(k).reduce((p, q) => Math.min(p, q), 1e9)), max: [0, 1, 2].map((k) => col(k).reduce((p, q) => Math.max(p, q), -1e9)) })
  acc.push({ bufferView: put(m.n, 34962), componentType: 5126, count: m.n.length / 3, type: 'VEC3' })
  acc.push({ bufferView: put(m.i, 34963), componentType: 5125, count: m.i.length, type: 'SCALAR' })
  doc.materials.push({ name: m.name, pbrMetallicRoughness: { baseColorFactor: [...linear(m.colour), m.glass ? 0.15 : 1], metallicFactor: m.metal ?? 0, roughnessFactor: m.rough ?? 0.5 }, ...(m.glow ? { emissiveFactor: linear(m.colour), extensions: { KHR_materials_emissive_strength: { emissiveStrength: m.glow } } } : {}), ...(m.glass ? { alphaMode: 'BLEND' } : {}) })
  doc.meshes.push({ name: m.name, primitives: [{ attributes: { POSITION: a, NORMAL: a + 1 }, indices: a + 2, material: doc.materials.length - 1 }] })
  doc.nodes.push({ name: m.name, mesh: doc.meshes.length - 1 })
  doc.scenes[0].nodes.push(doc.nodes.length - 1)
}
if (M.some((m) => m.glow)) doc.extensionsUsed = ['KHR_materials_emissive_strength']
const body = Buffer.concat(bin)
doc.buffers[0].byteLength = body.length
let text = Buffer.from(JSON.stringify(doc))
text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)])
const head = Buffer.alloc(20),
  mid = Buffer.alloc(8)
head.write('glTF', 0)
head.writeUInt32LE(2, 4)
head.writeUInt32LE(28 + text.length + body.length, 8)
head.writeUInt32LE(text.length, 12)
head.writeUInt32LE(0x4e4f534a, 16)
mid.writeUInt32LE(body.length, 0)
mid.writeUInt32LE(0x004e4942, 4)
mkdirSync('public/made', { recursive: true })
writeFileSync(`public/made/${id}.glb`, Buffer.concat([head, text, mid, body]))
const A = readAssets()
A.MODELS[id] = { name: `${id}, built with formulas from models/${id}.cad.mjs`, file: `made/${id}.glb`, own: true }
writeAssets(A)
for (const n of new Set(notes)) console.log(`NOTE  ${n}`)
console.log(`${id}  ${size.map((v) => v.toFixed(3)).join(' x ')} m (wide, high, deep), from y = ${lo[1].toFixed(3)}, ${M.length} parts, ${Math.round(tris)} triangles, ${((Date.now() - t0) / 1000).toFixed(1)} s
   in src/objects.ts:   K.model(b, '${id}', 0, 0, 0)     one part alone: { part: '${M[0].name}' }
Then  npm run studio -- "<object>"  and OPEN the picture, and  npm run judge -- "<object>".`)
record('cad', true, { made: [id] })
process.exit(0)
