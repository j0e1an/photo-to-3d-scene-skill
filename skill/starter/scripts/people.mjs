// npm run people -- sit 6 stand 2 clap 2 cheer 1        People with photographed faces and clothes, frozen in natural postures.
//   sit_eat = eating with chopsticks at a table or counter, sit_desk = hands on the table, stand_work = hands busy on a worktop (cooks, staff), stand_phone = looking at a telephone (queues)
//   --table=0.33   height of the table above the seat, for sit_eat and sit_desk
//   --as=sports   only these: adult business sports police security medical chef construction delivery pilot fire party   (default: adult)
//   --who=Male_Adult_09,Business_Male_03   exactly these. What they wear: references/people.jpg. Choose clothes that fit the season, the country and the place
// Source: Microsoft Rocketbox (MIT licence). Two thirds of the pictures and motions are shared, so the second call is faster.
// Then in the scene:   K.crowd(b, 'visitors', places, 'sit')   or one of them:   K.model(b, 'person_sit_01', x, seatTop, z, ry)
// Standing people: y = the floor. Sitting people: y = the TOP OF THE SEAT, x and z = where they sit; their feet hang about 0.45 m below.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'
import { createServer } from 'vite'
import { readAssets, writeAssets } from './asset-list.mjs'
import { launch } from './browser.mjs'
import { get, write } from './convert.mjs'
import { record } from './status.mjs'

const RAW = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/',
  CACHE = 'node_modules/.cache/people/',
  MOVES = {
    sit: ['sit_chair_breathe_01', 'sit_chair_idle_look_around', 'sit_chair_idle_touch_face'],
    stand: ['idle_breathe_01', 'idle_look_around_01'],
    clap: ['claphands_01'],
    cheer: ['cheer_03'],
    // with something to do: [own side, up, ahead] of the hands in cm from the hip. They count as sitting or standing people (person_sit_eat_01)
    sit_eat: ['sit_chair_breathe_01', 'sit_chair_idle_look_around'],
    sit_desk: ['sit_chair_breathe_01'],
    stand_work: ['idle_breathe_01'],
    stand_phone: ['idle_breathe_01'],
  },
  // table = its height above the seat, --table=0.33 (bar counter with stool); a dining table over a chair 0.29
  T = +(process.argv.find((a) => a.startsWith('--table='))?.slice(8) ?? 0.31) * 100 - 9,
  HOLD = { palmR: [-0.6, -0.8, 0], closeR: 30, palmL: [-1, 0.1, 0], closeL: 18 }, DOWN = { palmR: [-0.3, -1, 0], palmL: [-0.3, -1, 0], closeR: 16, closeL: 16 },
  POSES = {
    sit_eat: [
      { hold: 'chopsticks', lean: 24, nod: 16, R: [5, T + 10, 42], L: [13, T + 5, 44], ...HOLD },
      { hold: 'chopsticks', lean: 30, nod: 8, R: [5, T + 16, 40], L: [12, T + 5, 44], elbow: 0.7, ...HOLD },
      { hold: 'chopsticks', lean: 16, nod: 26, R: [8, T + 9, 42], L: [17, T + 4, 38], ...HOLD, palmL: [-0.2, -1, 0], closeL: 8 },
    ],
    sit_desk: [{ lean: 14, nod: 20, R: [13, T + 4, 38], L: [13, T + 4, 38], ...DOWN, closeR: 6, closeL: 6 }, { lean: 20, nod: 8, R: [6, T + 6, 34], L: [6, T + 8, 36], elbow: 1 }],
    stand_work: [{ lean: 12, nod: 24, R: [12, 10, 42], L: [15, 9, 40], ...DOWN }, { lean: 16, nod: 14, R: [20, 18, 48], L: [10, 8, 38], ...DOWN }],
    stand_phone: [{ lean: 2, nod: 28, R: [6, 32, 26], L: [9, 24, 24] }, { hold: 'phone', lean: 3, nod: 24, R: [9, 30, 27] }],
  },
  n = (a, k) => Array.from({ length: k }, (_, i) => `${a}_${String(i + 1).padStart(2, '0')}`),
  mix = (a, b) => a.flatMap((v, i) => (b[i] ? [v, b[i]] : [v])),
  prof = (k, f, m) => mix(n(`Professions/${k}_Female`, f), n(`Professions/${k}_Male`, m)),
  WHO = {
    adult: mix(n('Adults/Female_Adult', 17), n('Adults/Male_Adult', 17)),
    business: prof('Business', 4, 7), sports: prof('Sports', 2, 4), police: prof('Police', 1, 7), security: prof('Security', 1, 1), medical: prof('Medical', 3, 5),
    chef: prof('Chef', 1, 0), construction: prof('Construction', 1, 8), pilot: prof('Pilot', 2, 3), fire: prof('Fire', 3, 7), delivery: ['Professions/Delivery_Male_01'], party: n('Adults/Female_Party', 2),
  }
const chosen = process.argv.find((a) => a.startsWith('--who='))?.slice(6).split(',').map((n) => (n.includes('/') ? n : /^(Fe)?male_Adult|Party/i.test(n) ? 'Adults/' + n : 'Professions/' + n))
const args = process.argv.slice(2), as = args.find((a) => a.startsWith('--as='))?.slice(5) ?? 'adult', want = {}
for (const [i, a] of args.entries()) if (MOVES[a]) want[a] = Math.min(12, Math.max(1, +args[i + 1] || 1))
if (!Object.keys(want).length || !WHO[as]) {
  console.log(`Say what they do and how many:  npm run people -- sit 6 stand 2\n  postures: ${Object.keys(MOVES).join(' ')}    --as= ${Object.keys(WHO).join(' ')}`)
  process.exit(1)
}
await MeshoptSimplifier.ready
const coming = {}
/** a file of the library, kept on disk */
async function file(path) {
  const f = CACHE + path.replace(/[^\w.]/g, '_')
  if (!existsSync(f)) await (coming[f] ??= get(RAW + path.split('/').map(encodeURIComponent).join('/'), 6).then((d) => write(f, d)))
  return readFileSync(f)
}
/** the next person is fetched while this one is posed; the names of the pictures follow from the model */
function ahead(q) {
  const name = q.who.split('/')[1]
  file(`Animations/all_animations_max_motextr_static/${/Female/.test(name) ? 'f' : 'm'}_${q.move}.max.fbx`).catch(() => {})
  file(`Avatars/${q.who}/Export/${name}.fbx`)
    .then((d) => Promise.all([...new Set(d.toString('latin1').match(/\w+_(body|head|opacity)_color(_[a-z])?\b/g) ?? [])].map((n) => file(`Avatars/${q.who}/Textures/${n}.tga`))))
    .catch(() => {})
}
const A = readAssets(), list = []
let turn = Object.keys(A.MODELS).filter((k) => k.startsWith('person_')).length
for (const [how, count] of Object.entries(want)) {
  const old = Object.keys(A.MODELS).filter((k) => new RegExp(`^person_${how}_\\d`).test(k)).length
  for (let i = 0; i < count; i++) list.push({ id: `person_${how}_${String(old + i + 1).padStart(2, '0')}`, how, who: chosen ? chosen[i % chosen.length] : WHO[as][turn++ % WHO[as].length], move: MOVES[how][i % MOVES[how].length], at: 0.15 + ((i * 0.37) % 0.7), pose: POSES[how]?.[i % POSES[how].length] })
}
// which pictures belong to a person is written in the model file itself; their names differ from the name of the person
const server = await createServer({ logLevel: 'silent', server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
const browser = await launch(), page = await browser.newPage()
const failed = []
try {
  await page.exposeFunction('libraryFile', async (path) => (await file(path)).toString('base64'))
  page.on('pageerror', (e) => console.error('page error:', e.message))
  await page.goto(server.resolvedUrls.local[0] + 'scripts/people.html')
  await page.waitForFunction(() => window.freeze, null, { timeout: 30000 })
  for (const [k, p] of list.entries()) {
    try {
      for (const q of list.slice(k + 1, k + 3)) ahead(q)
      const name = p.who.split('/')[1], sex = /Female/.test(name) ? 'f' : 'm'
      await Promise.all([file(`Avatars/${p.who}/Export/${name}.fbx`), file(`Animations/all_animations_max_motextr_static/${sex}_${p.move}.max.fbx`)])
      const r = await page.evaluate((q) => window.freeze(q), { model: `Avatars/${p.who}/Export/${name}.fbx`, tex: `Avatars/${p.who}/Textures/`, move: `Animations/all_animations_max_motextr_static/${sex}_${p.move}.max.fbx`, at: p.at, sit: p.how.startsWith('sit'), pose: p.pose, hold: p.pose?.hold ?? (p.how === 'stand_phone' ? 'phone' : '') })
      const { tris, bytes } = save(p.id, r.parts)
      A.MODELS[p.id] = { file: `models/${p.id}/${p.id}.gltf`, name: `${name}, ${p.how}`, own: true }
      writeAssets(A)
      console.log(`${p.id}  ${r.size.map((v) => v.toFixed(2)).join(' x ')} m, ${tris} triangles, ${(bytes / 1024).toFixed(0)} KB   (${name}, ${p.move})`)
    } catch (e) {
      failed.push(p.id)
      console.log(`${p.id}  not made: ${String(e.message).split('\n')[0].slice(0, 160)}`)
    }
  }
} finally {
  await browser.close()
  await server.close()
}
record('people', !failed.length, { made: list.length - failed.length })
console.log(`\nIn the scene:  K.crowd(b, 'visitors', [{ x, y, z, ry }, ...], '${Object.keys(want)[0]}')   sitting: y = top of the seat, standing: y = floor.\nFar ones are drawn lighter by themselves. Leave 10 to 40 % of the seats free, as in the photograph.`)
process.exit(failed.length === list.length ? 1 : 0)

/** glTF with one part per picture, reduced to what one can see */
function save(id, parts) {
  const dir = `public/models/${id}/`, out = [], G = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: id }], meshes: [{ primitives: [] }], materials: [], textures: [], images: [], samplers: [{}], accessors: [], bufferViews: [], buffers: [] }
  mkdirSync(dir, { recursive: true })
  let at = 0, tris = 0, bytes = 0
  const put = (arr, type, more = {}) => {
    const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength)
    G.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: b.length })
    G.accessors.push({ bufferView: G.bufferViews.length - 1, componentType: arr instanceof Uint32Array ? 5125 : 5126, count: arr.length / { VEC3: 3, VEC2: 2, SCALAR: 1 }[type], type, ...more })
    out.push(b); at += b.length
    return G.accessors.length - 1
  }
  for (const [i, p] of parts.entries()) {
    const f = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) },
      [pos, nor, uv] = [f(p.pos), f(p.nor), f(p.uv)], all = Uint32Array.from({ length: pos.length / 3 }, (_, k) => k),
      attr = new Float32Array(pos.length / 3 * 5)
    // equal corners become one, so that the surface can be reduced
    const seen = new Map(), idx = all.map((k) => { const key = [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], uv[k * 2], uv[k * 2 + 1]].map((v) => Math.round(v * 5000)).join(); if (!seen.has(key)) seen.set(key, k); return seen.get(key) })
    for (let k = 0; k < pos.length / 3; k++) attr.set([nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2], uv[k * 2], uv[k * 2 + 1]], k * 5)
    const goal = Math.floor(idx.length / 3 * (p.cut || p.prop ? 1 : 0.45)) * 3,
      ix = p.cut || p.prop ? idx : MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attr, 5, [0.05, 0.05, 0.05, 0.3, 0.3], null, goal, 0.05, ['Permissive'])[0]
    const map = new Map(), P = [], N = [], T = [], I = []
    for (const k of ix) { if (!map.has(k)) { map.set(k, P.length / 3); P.push(...pos.subarray(k * 3, k * 3 + 3)); N.push(...nor.subarray(k * 3, k * 3 + 3)); T.push(uv[k * 2], 1 - uv[k * 2 + 1]) } I.push(map.get(k)) }
    const lo = [0, 1, 2].map((k) => P.reduce((m, v, q) => (q % 3 === k ? Math.min(m, v) : m), 1e9)), hi = [0, 1, 2].map((k) => P.reduce((m, v, q) => (q % 3 === k ? Math.max(m, v) : m), -1e9))
    G.meshes[0].primitives.push({ attributes: { POSITION: put(Float32Array.from(P), 'VEC3', { min: lo, max: hi }), NORMAL: put(Float32Array.from(N), 'VEC3'), TEXCOORD_0: put(Float32Array.from(T), 'VEC2') }, indices: put(Uint32Array.from(I), 'SCALAR'), material: i })
    const ext = p.cut ? 'png' : 'jpg', pic = Buffer.from(p.pic.split(',')[1], 'base64')
    writeFileSync(`${dir}${i}.${ext}`, pic)
    G.images.push({ uri: `${i}.${ext}` }); G.textures.push({ source: i, sampler: 0 })
    G.materials.push({ name: `m${i}`, pbrMetallicRoughness: { baseColorTexture: { index: i }, metallicFactor: 0, roughnessFactor: 0.8 }, ...(p.cut ? { alphaMode: 'MASK', alphaCutoff: 0.5 } : {}) })
    tris += I.length / 3; bytes += pic.length
  }
  G.buffers.push({ uri: id + '.bin', byteLength: at })
  writeFileSync(`${dir}${id}.bin`, Buffer.concat(out)); writeFileSync(`${dir}${id}.gltf`, JSON.stringify(G))
  return { tris, bytes: bytes + at }
}
