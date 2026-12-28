// Real size [width, height, depth] of a downloaded model, read from its glTF file as K.model() places it.
import { readFileSync } from 'node:fs'
import { Box3, Matrix4, Quaternion, Vector3 } from 'three'
const known = new Map()
export function modelSize(file) {
  if (known.has(file)) return known.get(file)
  const raw = readFileSync('public/' + file), g = JSON.parse(raw.subarray(0, 4).toString() === 'glTF' ? raw.subarray(20, 20 + raw.readUInt32LE(12)) : raw), box = new Box3()
  const walk = (i, up) => {
    const n = g.nodes[i], m = new Matrix4()
    if (n.matrix) m.fromArray(n.matrix)
    else m.compose(new Vector3(...(n.translation ?? [0, 0, 0])), new Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new Vector3(...(n.scale ?? [1, 1, 1])))
    m.premultiply(up)
    for (const p of g.meshes?.[n.mesh]?.primitives ?? []) {
      const a = g.accessors[p.attributes.POSITION]
      if (a.min) box.union(new Box3(new Vector3(...a.min), new Vector3(...a.max)).applyMatrix4(m))
    }
    for (const c of n.children ?? []) walk(c, m)
  }
  for (const i of g.scenes[g.scene ?? 0].nodes) walk(i, new Matrix4())
  const s = box.getSize(new Vector3()).toArray()
  known.set(file, s)
  return s
}
