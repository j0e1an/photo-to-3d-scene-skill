// The catalogue and the downloads of Poly Haven. Everything there is CC0 (free for any use).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { get, getJson, kept, shrink, write } from './convert.mjs'
const KINDS = { model: 'models', texture: 'textures', sky: 'hdris' }
export async function save(url, out) {
  if (existsSync(out)) return
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, await get(url))
}
export const catalogue = (kind) => kept('polyhaven-' + kind, () => getJson(`https://api.polyhaven.com/assets?type=${KINDS[kind]}`))
export const files = async (id) => JSON.parse(await get(`https://api.polyhaven.com/files/${id}`))
/** width, height, depth in metres as they stand in the scene (the catalogue has x, y = depth, z = up, in mm) */
export const size = (v) => {
  const [x, y, z] = v.dimensions.map((n) => n / 1000)
  return [x, z, y]
}

export async function fetchModel(id) {
  const f = await files(id),
    g = f.gltf?.['1k']?.gltf ?? Object.values(f.gltf ?? {})[0]?.gltf
  if (!g) throw new Error(`${id} has no glTF file`)
  const dir = `public/models/${id}`,
    file = `${dir}/${id}.gltf`
  await save(g.url, file)
  const data = JSON.parse(readFileSync(file, 'utf8')),
    normals = new Set((data.materials ?? []).map((m) => data.images?.[data.textures?.[m.normalTexture?.index]?.source]?.uri))
  // relief maps are not used by the engine: leave them out of the file and of the download
  for (const m of data.materials ?? []) delete m.normalTexture
  writeFileSync(file, JSON.stringify(data))
  await Promise.all(
    Object.entries(g.include)
      .filter(([n]) => !normals.has(n) && !n.includes('..') && !n.startsWith('/'))
      .map(([n, v]) => save(v.url, `${dir}/${n}`)),
  )
  // holes between leaves are a separate picture: <material>_alpha
  const alpha = {}
  for (const [k, v] of Object.entries(f)) {
    const url = /alpha|opacity|mask$/i.test(k) && !/^mask/i.test(k) && (v['1k']?.jpg ?? v['1k']?.png)?.url
    if (!url) continue
    const stem = k.replace(/_?(alpha|opacity|mask)$/i, '').toLowerCase()
    for (const m of data.materials ?? [])
      if (!stem || m.name.toLowerCase().includes(stem)) {
        const out = `models/${id}/${k}.${url.split('.').pop()}`
        await save(url, 'public/' + out)
        alpha[m.name] = out
      }
  }
  return { file: `models/${id}/${id}.gltf`, alpha: Object.keys(alpha).length ? alpha : undefined }
}
export async function fetchTexture(id) {
  const f = await files(id),
    pick = (...n) => n.map((k) => f[k]?.['1k']?.jpg?.url).find(Boolean)
  const maps = { diff: pick('Diffuse', 'diff', 'diffuse', 'col_1', 'coll1', 'col1'), nor: pick('nor_gl'), rough: pick('Rough', 'rough') }
  for (const [k, url] of Object.entries(maps)) if (!url) throw new Error(`${id} has no ${k} map: choose another texture`)
  await Promise.all(Object.entries(maps).map(([k, url]) => save(url, `public/tex/${id}_${k}.jpg`)))
}
/** The tone-mapped picture of an HDRI, reduced to what the picture sheet can hold. */
export async function fetchSky(id) {
  const out = `public/photo/${id}.jpg`
  if (existsSync(out)) return
  const f = await files(id)
  if (!f.tonemapped?.url) throw new Error(`${id} has no picture: choose another`)
  write(out, (await shrink([await get(f.tonemapped.url)], 4080, 2040))[0])
}
