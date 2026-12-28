// npm run add -- model wall_clock metal_stool_02     npm run add -- texture oak_veneer_01     npm run add -- sky <id>
// npm run add -- file /path/to/chair.glb "Name, author, licence"      a model from the user
// npm run add -- remove <id>
// Downloads into public/, lists it in src/assets.ts and CREDITS.md, and prints how to use it.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { KINDS, credit as creditLine, fetchAsset, sourceOf } from './sources.mjs'
import { readAssets, writeAssets } from './asset-list.mjs'
const [kind, ...ids] = process.argv.slice(2)
if ((!KINDS.includes(kind) && !['file', 'remove'].includes(kind)) || !ids.length) {
  console.error('Usage: npm run add -- model|texture|sky <id> [<id> ...]     (ids come from "npm run find")')
  process.exit(1)
}
const A = readAssets(),
  credit = (line) => {
    const t = readFileSync('CREDITS.md', 'utf8')
    if (!t.includes(line)) writeFileSync('CREDITS.md', t.trimEnd() + '\n' + line + '\n')
  }
let failed = false
if (kind === 'remove') {
  for (const id of ids) {
    if (!/^[\w-]+$/.test(id)) continue
    for (const l of [A.MODELS, A.TEXTURES, A.SKIES]) delete l[id]
    rmSync(`public/models/${id}`, { recursive: true, force: true })
    console.log(`${id} removed. Remove it from src/ and CREDITS.md too.`)
  }
} else if (kind === 'file') {
  const [path, about] = ids
  if (!existsSync(path) || !/\.glb$/i.test(path) || !about) {
    console.error('Give one .glb file and, in quotes, its name, author and licence. Ask the user if you do not know the licence.')
    process.exit(1)
  }
  const id = basename(path).replace(/\.glb$/i, '').replace(/[^\w-]+/g, '_')
  mkdirSync(`public/models/${id}`, { recursive: true })
  copyFileSync(path, `public/models/${id}/${id}.glb`)
  A.MODELS[id] = { file: `models/${id}/${id}.glb`, name: about }
  credit(`- Model ${id}: ${about}.`)
  console.log(`${id}  ->  K.model(b, '${id}', x, 0, z, ry, { height: <real height in m>, solid })`)
} else {
  // four at a time
  const queue = [...ids]
  await Promise.all([1, 2, 3, 4].map(async () => { for (let id; (id = queue.shift()); ) {
    try {
      const place = sourceOf(id),
        v = place.kinds.includes(kind) && /^[\w-]+$/.test(id) && ((await place.list(kind, id.slice(place.prefix.length))).find((x) => x.id === id) ?? (await place.list(kind, id.slice(place.prefix.length).replace(/\d+\w*$/, ''))).find((x) => x.id === id))
      if (!v) throw new Error(`"${id}" does not exist. Copy the id exactly from "npm run find -- ${kind} ...".`)
      if (v.tris > 120000) throw new Error(`${id} has ${v.tris} triangles, more than a browser scene can afford (120000). Choose another.`)
      const got = await fetchAsset(kind, id)
      if (kind === 'model') {
        if (got.tris > 120000) throw new Error(`${id} has ${got.tris} triangles, too many. Choose another.`)
        A.MODELS[id] = { name: v.title, file: got.file, ...(got.alpha ? { alpha: got.alpha } : {}) }
        const size = v.size ?? got.size,
          data = JSON.parse(readFileSync('public/' + got.file, 'utf8')),
          names = data.scenes[data.scene ?? 0].nodes.map((n) => data.nodes[n].name ?? '')
        console.log(
          `${id}  ${size ? size.map((n) => n.toFixed(2)).join(' x ') + ' m (wide, high, deep)' : ''}\n   K.model(b, '${id}', x, 0, z, ry, { solid })     inside b.object('name', x, 0, z, ry, () => K.model(b, '${id}', 0, 0, 0))`,
        )
        if (names.length > 1)
          console.log(
            names.every((n) => /_([a-z]|\d+)$/.test(n))
              ? `   The file holds ${names.length} separate things in a row. Use ONE each time, for example { part: '${names[0]}' }: ${names.join(', ')}`
              : `   Pieces: ${names.join(', ')} (all are used, unless you name one with { part: '...' })`,
          )
      } else if (kind === 'texture') {
        A.TEXTURES[id] = { name: v.title, size: v.size ?? [2, 2] }
        console.log(
          `${id}  covers ${A.TEXTURES[id].size.join(' x ')} m${v.size ? '' : ' (a guess: compare with the photograph and correct it with { scale })'}\n   const surface = K.scan('${id}')     floors: K.scan('${id}', { floor: true })     other colour: { tint: 0xd8d2c2 }`,
        )
      } else {
        A.SKIES[id] = { name: v.title }
        console.log(`${id}\n   K.sky(b, '${id}', { gain: 1, turn: 0 })     once, in buildStatic(). Brightness of the second mood: LEVELS.sky`)
      }
      credit(creditLine(id, kind, v.title))
    } catch (e) {
      console.log('FAIL  ' + e.message)
      failed = true
    }
  } }))
}
writeAssets(A)
const n = Object.keys(A.MODELS).length
if (n > 40) console.log(`Note: ${n} models. Each needs memory and loading time; keep those that are seen.`)
process.exit(failed ? 1 : 0)
