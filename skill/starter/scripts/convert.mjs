// Download and conversion helpers for sources.mjs: retries, a zip reader, smaller pictures, and OBJ / GLB to the light glTF the engine loads.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { launch } from './browser.mjs'
const headers = { 'User-Agent': 'asset-fetcher/1.0' },
  MAX = 2e8
export async function get(url, tries = 4) {
  let why = ''
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(120000) }).catch((e) => ((why = e.cause?.code ?? e.message), null))
    if (r?.ok) {
      if (+r.headers.get('content-length') > MAX) throw new Error('file too large')
      const b = await r.arrayBuffer().catch((e) => ((why = e.message), null))
      if (b) return Buffer.from(b)
    }
    if (r && !r.ok) why = `status ${r.status}`
    if (r?.status === 404) break
    if (i < tries - 1) await new Promise((s) => setTimeout(s, r?.status === 429 ? Math.min(60, +r.headers.get('retry-after') || 20) * 1000 : 1500 * (i + 1)))
  }
  throw new Error(`${why}: ${url.slice(0, 120)}`)
}
/** none = an error means "no more pages" */
export const getJson = async (url, tries = 3, none = false) => {
  try {
    return JSON.parse(await get(url, tries))
  } catch (e) {
    if (none && /404/.test(e.message)) return []
    throw e
  }
}
/** A list that is kept on disk for a week. */
export async function kept(name, load) {
  const f = `node_modules/.cache/list-${name}.json`
  if (existsSync(f) && Date.now() - statSync(f).mtimeMs < 6e8) return JSON.parse(readFileSync(f, 'utf8'))
  const d = await load()
  write(f, JSON.stringify(d))
  return d
}
export function write(f, data) {
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, data)
}
/** { name: () => data } of a zip file in memory. Nothing is written, so names cannot lead outside the project. */
export function unzip(b) {
  let e = b.length - 22
  while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--
  if (e < 0) throw new Error('not a zip file')
  const out = {}
  for (let i = 0, p = b.readUInt32LE(e + 16); i < b.readUInt16LE(e + 10); i++) {
    const how = b.readUInt16LE(p + 10), packed = b.readUInt32LE(p + 20), full = b.readUInt32LE(p + 24),
      n = b.readUInt16LE(p + 28), at = b.readUInt32LE(p + 42), name = b.toString('utf8', p + 46, p + 46 + n)
    out[name] = () => {
      if (full > MAX) throw new Error('file too large')
      const s = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), d = b.subarray(s, s + packed)
      return how === 0 ? d : inflateRawSync(d, { maxOutputLength: MAX })
    }
    p += 46 + n + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32)
  }
  return out
}
/** Any pictures as smaller JPGs: at most `w` wide or high, or exactly w x h. */
export async function shrink(pics, w, h) {
  const b = await launch()
  try {
    const p = await b.newPage(), out = []
    let now
    await p.route('http://local/**', (r) => r.fulfill({ body: now, headers: { 'access-control-allow-origin': '*' } }))
    for (const [i, pic] of pics.entries()) {
      now = pic
      out.push(Buffer.from(await p.evaluate(async ([i, w, h]) => {
        const m = await createImageBitmap(await (await fetch('http://local/' + i)).blob()), k = Math.min(1, w / Math.max(m.width, m.height)),
          c = Object.assign(document.createElement('canvas'), { width: h ? w : Math.round(m.width * k), height: h ?? Math.round(m.height * k) }), g = c.getContext('2d')
        g.imageSmoothingQuality = 'high'
        g.drawImage(m, 0, 0, c.width, c.height)
        return c.toDataURL('image/jpeg', 0.9).split(',')[1]
      }, [i, w, h]), 'base64'))
    }
    return out
  } finally {
    await b.close()
  }
}
/** Scans stand with z up, ours with y up. */
export function readObj(text) {
  const v = [], vt = [], vn = [], pos = [], uv = [], nor = [], idx = [], seen = new Map()
  for (const line of text.split('\n')) {
    const [k, ...a] = line.trim().split(/\s+/)
    if (k === 'v') v.push([+a[0], +a[2], -a[1]])
    else if (k === 'vt') vt.push([+a[0], 1 - a[1]])
    else if (k === 'vn') vn.push([+a[0], +a[2], -a[1]])
    else if (k === 'f') {
      const c = a.map((s) => {
        let i = seen.get(s)
        if (i === undefined) {
          const [p, t, n] = s.split('/').map((x) => +x - 1)
          seen.set(s, (i = pos.length / 3))
          pos.push(...v[p])
          uv.push(...(vt[t] ?? [0, 0]))
          nor.push(...(vn[n] ?? [0, 1, 0]))
        }
        return i
      })
      for (let i = 2; i < c.length; i++) idx.push(c[0], c[i - 1], c[i])
    }
  }
  if (!idx.length) throw new Error('the model file is empty')
  return { pos, uv, nor, idx, smooth: vn.length > 0 }
}
/** One mesh with one picture, as glTF. */
export function putGltf(id, m, jpg, folder = 'models') {
  const parts = [[m.pos, 'VEC3', Float32Array], [m.uv, 'VEC2', Float32Array], [m.nor, 'VEC3', Float32Array], [m.idx, 'SCALAR', Uint32Array]].map(([a, type, T]) => ({ a, type, b: Buffer.from(new T(a).buffer) }))
  let at = 0
  const views = parts.map((p) => { const v = { buffer: 0, byteOffset: at, byteLength: p.b.length }; at += p.b.length; return v })
  const range = (f, k) => m.pos.reduce((o, n, i) => (i % 3 === k ? f(o, n) : o), m.pos[k]),
    min = [0, 1, 2].map((k) => range(Math.min, k)), max = [0, 1, 2].map((k) => range(Math.max, k))
  const j = {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: id, mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1, ...(m.smooth ? { NORMAL: 2 } : {}) }, indices: 3, material: 0 }] }],
    materials: [{ name: id, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.6 } }],
    textures: [{ source: 0 }], images: [{ uri: 'picture.jpg' }], buffers: [{ uri: `${id}.bin`, byteLength: at }], bufferViews: views,
    accessors: parts.map((p, i) => ({ bufferView: i, componentType: i === 3 ? 5125 : 5126, count: p.a.length / { VEC3: 3, VEC2: 2, SCALAR: 1 }[p.type], type: p.type, ...(i ? {} : { min, max }) })),
  }
  const dir = `public/${folder}/${id}`
  write(`${dir}/picture.jpg`, jpg)
  write(`${dir}/${id}.bin`, Buffer.concat(parts.map((p) => p.b)))
  write(`${dir}/${id}.gltf`, JSON.stringify(j))
  return { file: `${folder}/${id}/${id}.gltf`, size: max.map((v, i) => v - min[i]), tris: m.idx.length / 3 }
}
/** A GLB with 4K pictures inside becomes a glTF with small ones; relief maps are left out, the engine does not use them. */
export async function slimGlb(id, b) {
  if (b.toString('latin1', 0, 4) !== 'glTF') throw new Error('not a GLB file')
  const n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = b.subarray(28 + n)
  for (const m of j.materials ?? []) { delete m.normalTexture; delete m.occlusionTexture }
  const used = new Set(), maps = new Set()
  for (const m of j.materials ?? []) for (const [k, t] of Object.entries(m.pbrMetallicRoughness ?? {})) if (/Texture$/.test(k)) { const s = j.textures[t.index].source; used.add(s); if (k !== 'baseColorTexture') maps.add(s) }
  for (const m of j.materials ?? []) if (m.emissiveTexture) used.add(j.textures[m.emissiveTexture.index].source)
  const view = (i) => { const v = j.bufferViews[i]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength) },
    dir = `public/models/${id}`, list = [...used].filter((i) => j.images[i].bufferView !== undefined),
    small = [...(await shrink(list.filter((i) => !maps.has(i)).map((i) => view(j.images[i].bufferView)), 1024)), ...(await shrink(list.filter((i) => maps.has(i)).map((i) => view(j.images[i].bufferView)), 128))],
    order = [...list.filter((i) => !maps.has(i)), ...list.filter((i) => maps.has(i))]
  // textures that are no longer used still need a picture to point to
  const first = order[0]
  const names = new Map(order.map((i, k) => { write(`${dir}/picture${k}.jpg`, small[k]); return [i, k] }))
  const pics = new Set(j.images?.map((i) => i.bufferView)), keep = j.bufferViews.map((_, i) => i).filter((i) => !pics.has(i)), to = new Map(keep.map((o, i) => [o, i]))
  let at = 0
  const chunks = [], views = keep.map((i) => { const d = view(i), pad = (4 - (d.length % 4)) % 4, v = { ...j.bufferViews[i], buffer: 0, byteOffset: at, byteLength: d.length }; chunks.push(d, Buffer.alloc(pad)); at += d.length + pad; return v })
  for (const a of j.accessors) if (a.bufferView !== undefined) a.bufferView = to.get(a.bufferView)
  if (first !== undefined) { for (const t of j.textures) t.source = names.get(t.source) ?? 0; j.images = order.map((_, k) => ({ uri: `picture${k}.jpg` })) }
  j.bufferViews = views
  j.buffers = [{ uri: `${id}.bin`, byteLength: at }]
  write(`${dir}/${id}.bin`, Buffer.concat(chunks))
  write(`${dir}/${id}.gltf`, JSON.stringify(j))
  return { file: `models/${id}/${id}.gltf` }
}
