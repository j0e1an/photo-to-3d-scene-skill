// npm run sculpt                 Makes a 3D model for every line of art.json with "form": "solid" that has none yet (about 1.5 minutes each)
// npm run sculpt -- --only=id    Makes it again
// For irregular solid things with a clear front that no collection has: food, figures, soft toys, stones, carvings.
// Not for thin, hollow, transparent, straight-edged or printed things: build those, or use K.goods.
// Works with a ComfyUI server that has a Hunyuan3D 2 model (address: see paint.mjs). The server makes only the shape; the picture is laid on it from the front.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'
import { readAssets, writeAssets } from './asset-list.mjs'
import { launch } from './browser.mjs'
import { files, findServer, picture, run, upload } from './comfy.mjs'
import { putGltf } from './convert.mjs'
import { record } from './status.mjs'

const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(','),
  list = existsSync('art.json') ? JSON.parse(readFileSync('art.json', 'utf8')).filter((d) => d.form === 'solid') : [],
  A = readAssets(),
  todo = list.filter((d) => (only ? only.includes(d.id) : !A.MODELS[d.id] || !existsSync('public/' + A.MODELS[d.id].file)))
const bad = list.filter((d) => !/^[a-z0-9_]+$/.test(d.id ?? '') || (d.look ?? '').length < 12 || !(d.height > 0.005 && d.height < 3))
if (!list.length || bad.length) {
  console.error(`STOP: art.json needs lines like  { "id": "bun", "form": "solid", "look": "one steamed bun, white, soft, pleated top", "height": 0.07 }   height = real height in metres${bad.map((d) => '\n  not complete: ' + JSON.stringify(d)).join('')}`)
  process.exit(1)
}
const server = todo.length ? await findServer() : null,
  shape = server && (await files(server.url, 'ImageOnlyCheckpointLoader', 'ckpt_name')).find((f) => /hunyuan3d/i.test(f))
if (todo.length && !shape) {
  console.log(`No image server with a Hunyuan3D model answered. Look for these things with "npm run find -- model", or build them: ${todo.map((d) => d.id).join(', ')}`)
  process.exit(1)
}
await MeshoptSimplifier.ready
const failed = []
for (const d of todo) {
  const t = Date.now()
  try {
    const mine = ['png', 'jpg', 'jpeg', 'webp'].map((e) => `art/mine/${d.id}.${e}`).find(existsSync),
      pic = mine ? readFileSync(mine) : await picture(server, `Product photograph of ${d.look}. Exactly one object, seen exactly from the front at its own height, the whole object visible with space around it. Plain flat medium grey background, soft even light from all sides, no shadow, no reflection, no text.`, 1024, 1024, only ? Math.floor(Math.random() * 1e9) : 3),
      cut = await cutOut(pic),
      name = await upload(server.url, cut.square, `sculpt_${d.id}.png`)
    const glb = await run(server.url, {
      1: { class_type: 'ImageOnlyCheckpointLoader', inputs: { ckpt_name: shape } },
      2: { class_type: 'LoadImage', inputs: { image: name } },
      3: { class_type: 'CLIPVisionEncode', inputs: { crop: 'center', clip_vision: ['1', 1], image: ['2', 0] } },
      4: { class_type: 'Hunyuan3Dv2Conditioning', inputs: { clip_vision_output: ['3', 0] } },
      5: { class_type: 'EmptyLatentHunyuan3Dv2', inputs: { resolution: 3072, batch_size: 1 } },
      6: { class_type: 'ModelSamplingAuraFlow', inputs: { shift: 1, model: ['1', 0] } },
      7: { class_type: 'KSampler', inputs: { seed: 5, steps: 20, cfg: 8, sampler_name: 'euler', scheduler: 'normal', denoise: 1, model: ['6', 0], positive: ['4', 0], negative: ['4', 1], latent_image: ['5', 0] } },
      8: { class_type: 'VAEDecodeHunyuan3D', inputs: { num_chunks: 8000, octree_resolution: 192, samples: ['7', 0], vae: ['1', 2] } },
      9: { class_type: 'VoxelToMesh', inputs: { algorithm: 'surface net', threshold: 0.6, voxel: ['8', 0] } },
      10: { class_type: 'SaveGLB', inputs: { mesh: ['9', 0], filename_prefix: 'photoreal/' + d.id } },
    })
    const m = model(glb, d.height)
    // public/made is kept with the project: nobody can download these again
    const { file } = putGltf(d.id, m, cut.jpg, 'made')
    mkdirSync('art', { recursive: true })
    A.MODELS[d.id] = { name: d.look, file }
    writeAssets(A)
    writeFileSync(`art/${d.id}.png`, pic) // the picture it was made from: OPEN it when the model looks wrong
    console.log(`${d.id}  ${((Date.now() - t) / 1000).toFixed(0)} s, ${m.tris} triangles, ${m.size.map((v) => v.toFixed(3)).join(' x ')} m\n   K.model(b, '${d.id}', x, y, z, ry)     turn each copy differently, a little (its best side is the front)`)
  } catch (e) {
    failed.push(d.id)
    console.log(`FAIL  ${d.id}: ${e.message.slice(0, 300)}`)
  }
}
record('sculpt', !failed.length, { made: list.map((d) => d.id).filter((i) => !failed.includes(i)) })
console.log('NOW LOOK: npm run studio -- "<object that uses it>". Lumps, a wrong back or smeared sides: try --only=<id>, turn it, or build it yourself.')
process.exit(failed.length ? 1 : 0)

/** Finds the object on its plain background. square = for the shape model, jpg = cut to the object, background filled with its own colours. */
async function cutOut(pic) {
  const b = await launch()
  try {
    const page = await b.newPage(),
      r = await page.evaluate(async (src) => {
        const p = await createImageBitmap(await (await fetch(src)).blob()), n = 768,
          c = Object.assign(document.createElement('canvas'), { width: n, height: n }), g = c.getContext('2d', { willReadFrequently: true })
        g.fillStyle = '#808080'
        g.fillRect(0, 0, n, n)
        const k = n / Math.max(p.width, p.height)
        g.drawImage(p, (n - p.width * k) / 2, (n - p.height * k) / 2, p.width * k, p.height * k)
        const im = g.getImageData(0, 0, n, n), d = im.data, back = new Uint8Array(n * n), todo = []
        // background = connected to the border, changes only softly, and stays near the colour of the border
        const ring0 = [0, 1, 2].map((e) => [...Array(n).keys()].flatMap((i) => [d[i * 4 + e], d[((n - 1) * n + i) * 4 + e], d[i * n * 4 + e], d[(i * n + n - 1) * 4 + e]]).sort((a, b) => a - b)[2 * n]),
          apart = (i, r, gg, bb) => Math.abs(d[i * 4] - r) + Math.abs(d[i * 4 + 1] - gg) + Math.abs(d[i * 4 + 2] - bb),
          seen = (i, r, gg, bb) => apart(i, r, gg, bb) < 16 && apart(i, ...ring0) < 90
        for (let i = 0; i < n; i++) for (const q of [i, (n - 1) * n + i, i * n, i * n + n - 1]) if (!back[q]) (back[q] = 1), todo.push(q)
        while (todo.length) {
          const q = todo.pop(), x = q % n
          for (const w of [x ? q - 1 : -1, x < n - 1 ? q + 1 : -1, q - n, q + n]) if (w >= 0 && w < n * n && !back[w] && seen(w, d[q * 4], d[q * 4 + 1], d[q * 4 + 2])) (back[w] = 1), todo.push(w)
        }
        let [x0, x1, y0, y1, count] = [n, 0, n, 0, 0]
        for (let q = 0; q < n * n; q++) if (!back[q]) {
          const x = q % n, y = (q / n) | 0
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); count++
        }
        if (count < n * n * 0.03 || count > n * n * 0.9) return null
        for (let q = 0; q < n * n; q++) if (back[q]) d[q * 4] = d[q * 4 + 1] = d[q * 4 + 2] = 255
        g.putImageData(im, 0, 0)
        const square = c.toDataURL('image/png')
        // grow the object's colours outwards, so that no background shows at the outline of the model; the outermost 3 pixels are mixed with it
        let edge = []
        for (let q = 0; q < n * n; q++) if (!back[q] && [1, -1, n, -n, 2, -2, 2 * n, -2 * n, 3, -3, 3 * n, -3 * n].some((o) => back[q + o])) edge.push(q)
        for (const q of edge) back[q] = 1
        let ring = []
        for (let q = 0; q < n * n; q++) if (!back[q]) ring.push(q)
        while (ring.length) {
          const next = []
          for (const q of ring) for (const w of [q - 1, q + 1, q - n, q + n]) if (w >= 0 && w < n * n && back[w]) {
            back[w] = 0
            for (let e = 0; e < 3; e++) d[w * 4 + e] = d[q * 4 + e]
            next.push(w)
          }
          ring = next
        }
        g.putImageData(im, 0, 0)
        const o = Object.assign(document.createElement('canvas'), { width: 512, height: 512 })
        o.getContext('2d').drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, 512, 512)
        return { square, jpg: o.toDataURL('image/jpeg', 0.92) }
      }, 'data:image/png;base64,' + pic.toString('base64'))
    if (!r) throw new Error('the object was not found on its background: the picture needs ONE object on a plain light background')
    return { square: Buffer.from(r.square.split(',')[1], 'base64'), jpg: Buffer.from(r.jpg.split(',')[1], 'base64') }
  } finally {
    await b.close()
  }
}
/** Reads the shape, reduces it, gives it its real size and places the picture on it from the front. */
function model(glb, height, target = height < 0.1 ? 2500 : 6000) {
  const n = glb.readUInt32LE(12), j = JSON.parse(glb.subarray(20, 20 + n)), bin = glb.subarray(28 + n), p = j.meshes[0].primitives[0],
    read = (i, T) => {
      const a = j.accessors[i], v = j.bufferViews[a.bufferView], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), size = a.count * (a.type === 'VEC3' ? 3 : 1)
      return new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + size * T.BYTES_PER_ELEMENT))
    },
    P = read(p.attributes.POSITION, Float32Array), I = read(p.indices, j.accessors[p.indices].componentType === 5125 ? Uint32Array : Uint16Array)
  let [ix] = MeshoptSimplifier.simplify(Uint32Array.from(I), P, 3, target * 3, 0.2, ['Prune'])
  // many small holes inside can stop it early: then the coarse method
  if (ix.length > target * 4.5) ix = MeshoptSimplifier.simplifySloppy(Uint32Array.from(ix), P, 3, null, target * 3, 0.2)[0]
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], map = new Map(), pos = [], uv = [], idx = []
  for (const i of ix) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], P[i * 3 + k])), (hi[k] = Math.max(hi[k], P[i * 3 + k]))
  const s = height / (hi[1] - lo[1])
  for (const i of ix) {
    if (!map.has(i)) {
      map.set(i, pos.length / 3)
      const [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]
      pos.push((x - (lo[0] + hi[0]) / 2) * s, (y - lo[1]) * s, (z - (lo[2] + hi[2]) / 2) * s)
      uv.push((x - lo[0]) / (hi[0] - lo[0]), 1 - (y - lo[1]) / (hi[1] - lo[1]))
    }
    idx.push(map.get(i))
  }
  return { pos, uv, nor: [], idx, tris: idx.length / 3, size: hi.map((v, k) => (v - lo[k]) * s) }
}
