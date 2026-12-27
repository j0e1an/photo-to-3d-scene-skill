// Reads and writes simple .glb files: triangles, one material per part, pictures as jpg or png.
export function readGlb(b) {
  const n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), out = [],
    read = (i) => {
      const a = j.accessors[i], v = j.bufferViews[a.bufferView], w = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType], o = new T(a.count * w), s = v.byteStride ?? w * T.BYTES_PER_ELEMENT, at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
      for (let k = 0; k < a.count; k++) o.set(new T(bin.buffer.slice(bin.byteOffset + at + k * s, bin.byteOffset + at + k * s + w * T.BYTES_PER_ELEMENT)), k * w)
      return o
    },
    mul = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + (i % 4)] * b[(i >> 2) * 4 + k], 0)),
    own = (d) => {
      if (d.matrix) return d.matrix
      const [x, y, z, w] = d.rotation ?? [0, 0, 0, 1], [a, b, c] = d.scale ?? [1, 1, 1], t = d.translation ?? [0, 0, 0]
      return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, ...t, 1]
    },
    walk = (i, up, name) => {
      const d = j.nodes[i], m = mul(up, own(d)), as = d.name ?? name
      if (d.mesh !== undefined) for (const p of j.meshes[d.mesh].primitives) {
        const P = read(p.attributes.POSITION), N = p.attributes.NORMAL === undefined ? null : read(p.attributes.NORMAL), pos = [], nor = []
        for (let k = 0; k < P.length; k += 3) {
          for (let r = 0; r < 3; r++) pos.push(m[r] * P[k] + m[4 + r] * P[k + 1] + m[8 + r] * P[k + 2] + m[12 + r])
          if (N) { const q = [0, 1, 2].map((r) => m[r] * N[k] + m[4 + r] * N[k + 1] + m[8 + r] * N[k + 2]), l = Math.hypot(...q) || 1; nor.push(...q.map((v) => v / l)) }
        }
        out.push({ name: as, pos, nor, idx: p.indices === undefined ? [...Array(pos.length / 3).keys()] : [...read(p.indices)] })
      }
      for (const c of d.children ?? []) walk(c, m, as)
    }
  for (const i of j.scenes[j.scene ?? 0].nodes) walk(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], '')
  return out
}
/** parts: { name, pos, nor, uv?, idx, mat: { color, metal, rough, both?, pic? (Buffer), mime? } } in metres */
export function writeGlb(parts) {
  const bufs = [], views = [], acc = [], images = [], textures = [], materials = [], meshes = [], nodes = [], pics = new Map()
  let at = 0
  const put = (b, target) => { const pad = (4 - (b.length % 4)) % 4; bufs.push(b, Buffer.alloc(pad)); views.push({ buffer: 0, byteOffset: at, byteLength: b.length, ...(target ? { target } : {}) }); at += b.length + pad; return views.length - 1 },
    num = (a, type, w, T, target) => {
      const d = T.from(a), lo = Array(w).fill(1e9), hi = Array(w).fill(-1e9)
      if (type === 'VEC3') for (let i = 0; i < d.length; i++) (lo[i % w] = Math.min(lo[i % w], d[i])), (hi[i % w] = Math.max(hi[i % w], d[i]))
      acc.push({ bufferView: put(Buffer.from(d.buffer), target), componentType: T === Float32Array ? 5126 : 5125, count: d.length / w, type, ...(type === 'VEC3' ? { min: lo, max: hi } : {}) })
      return acc.length - 1
    }
  for (const p of parts) {
    const m = p.mat
    let tex
    if (m.pic) {
      if (!pics.has(m.pic)) { images.push({ bufferView: put(m.pic), mimeType: m.mime ?? 'image/jpeg' }); textures.push({ source: images.length - 1, sampler: 0 }); pics.set(m.pic, textures.length - 1) }
      tex = { index: pics.get(m.pic) }
    }
    materials.push({ name: p.name, doubleSided: !!m.both, pbrMetallicRoughness: { baseColorFactor: [...m.color, 1], metallicFactor: m.metal, roughnessFactor: m.rough, ...(tex ? { baseColorTexture: tex } : {}) } })
    meshes.push({ name: p.name, primitives: [{ attributes: { POSITION: num(p.pos, 'VEC3', 3, Float32Array, 34962), NORMAL: num(p.nor, 'VEC3', 3, Float32Array, 34962), ...(p.uv ? { TEXCOORD_0: num(p.uv, 'VEC2', 2, Float32Array, 34962) } : {}) }, indices: num(p.idx, 'SCALAR', 1, Uint32Array, 34963), material: materials.length - 1 }] })
    nodes.push({ name: p.name, mesh: meshes.length - 1 })
  }
  const bin = Buffer.concat(bufs), j = { asset: { version: '2.0', generator: 'photo3d' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials, accessors: acc, bufferViews: views, buffers: [{ byteLength: bin.length }], ...(images.length ? { images, textures, samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }] } : {}) }
  let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc((4 - (t.length % 4)) % 4, 32)])
  const h = Buffer.alloc(20), c = Buffer.alloc(8)
  h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + t.length + bin.length, 8); h.writeUInt32LE(t.length, 12); h.write('JSON', 16)
  c.writeUInt32LE(bin.length, 0); c.write('BIN\0', 4, 'latin1')
  return Buffer.concat([h, t, c, bin])
}
