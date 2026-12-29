// The browser part of npm run people: reads a person and a motion, stops the motion, and gives back the still shape in metres.
import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { TGALoader } from 'three/addons/loaders/TGALoader.js'
const bytes = async (path) => Uint8Array.from(atob(await window.libraryFile(path)), (c) => c.charCodeAt(0)).buffer,
  still = new THREE.LoadingManager()
still.setURLModifier(() => 'data:image/gif;base64,R0lGODlhAQABAAAAACw=') // pictures are read below, only those that are needed
still.addHandler(/./, { setPath() { return this }, load: () => new THREE.Texture() })
const fbx = new FBXLoader(still), b64 = (a) => { const u = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }
const pictures = new Map()
// the surface "f110_A_head" has the picture f110_head_color_a, all others <surface>_color
const pictureOf = (n) => (/^\w+?_[A-Za-z]_(head|body)$/.test(n) ? n.replace(/^(\w+?)_([A-Za-z])_(head|body)$/, (_, a, v, k) => `${a}_${k}_color_${v.toLowerCase()}`) : n + '_color')
async function picture(path, size, cut) {
  if (pictures.has(path)) return pictures.get(path)
  const t = new TGALoader().parse(await bytes(path)), c = Object.assign(document.createElement('canvas'), { width: t.width, height: t.height }), s = Object.assign(document.createElement('canvas'), { width: size, height: size })
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(t.data), t.width, t.height), 0, 0)
  const g = s.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(c, 0, 0, size, size)
  const r = s.toDataURL(cut ? 'image/png' : 'image/jpeg', 0.88)
  pictures.set(path, r)
  return r
}
window.freeze = async ({ model, tex, move, at, sit }) => {
  const o = fbx.parse(await bytes(model), ''), clip = fbx.parse(await bytes(move), '').animations[0]
  // only turns of the joints: lengths belong to the person, not to the one who was recorded
  clip.tracks = clip.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name === 'Bip01.position')
  const mix = new THREE.AnimationMixer(o)
  mix.clipAction(clip).play()
  mix.setTime(clip.duration * at)
  o.updateMatrixWorld(true)
  const v = new THREE.Vector3(), n = new THREE.Vector3(), found = {}, hip = new THREE.Vector3(), skull = new THREE.Vector3()
  o.traverse((m) => m.isBone && m.name === 'Bip01_Pelvis' && hip.setFromMatrixPosition(m.matrixWorld))
  o.traverse((m) => m.isBone && m.name === 'Bip01_Head' && skull.setFromMatrixPosition(m.matrixWorld))
  const meshes = []
  o.traverse((m) => m.isSkinnedMesh && meshes.push(m))
  for (const m of meshes) {
    m.skeleton.update()
    const g = m.geometry, mats = [m.material].flat(), ix = g.index, count = ix ? ix.count : g.attributes.position.count
    for (const s of g.groups.length ? g.groups : [{ start: 0, count, materialIndex: 0 }]) {
      const key = mats[s.materialIndex].name, f = (found[key] ??= { pos: [], uv: [] })
      for (let i = s.start; i < s.start + s.count; i++) {
        const k = ix ? ix.getX(i) : i
        m.getVertexPosition(k, v).applyMatrix4(m.matrixWorld)
        f.pos.push(v.x / 100, v.y / 100, v.z / 100)
        f.uv.push(g.attributes.uv.getX(k), g.attributes.uv.getY(k))
      }
    }
  }
  const all = Object.values(found).flatMap((f) => f.pos), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  let seat = 1e9
  for (let i = 0; i < all.length; i += 3) {
    for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], all[i + k])), (hi[k] = Math.max(hi[k], all[i + k]))
    if (Math.hypot(all[i] - hip.x / 100, all[i + 2] - hip.z / 100) < 0.12) seat = Math.min(seat, all[i + 1])
  }
  const zero = [hip.x / 100, sit ? seat : lo[1], hip.z / 100], parts = []
  for (const [name, f] of Object.entries(found)) {
    const pos = new Float32Array(f.pos.map((q, i) => q - zero[i % 3])), nor = new Float32Array(pos.length), sum = new Map(), at3 = (i) => [pos[i], pos[i + 1], pos[i + 2]].map((q) => Math.round(q * 5000)).join()
    for (let i = 0; i < pos.length; i += 9) {
      const a = new THREE.Vector3().fromArray(pos, i), b = new THREE.Vector3().fromArray(pos, i + 3).sub(a), c = new THREE.Vector3().fromArray(pos, i + 6).sub(a)
      n.crossVectors(b, c)
      for (let j = 0; j < 9; j += 3) { const k = at3(i + j); if (!sum.has(k)) sum.set(k, new THREE.Vector3()); sum.get(k).add(n) }
    }
    const cut = /opacity/i.test(name), head = /head/i.test(name), round = skull.clone().divideScalar(100).sub(v.fromArray(zero))
    round.y += 0.06
    // hair is made of thin strips seen from both sides: lit like the round head below it
    for (let i = 0; i < pos.length; i += 3) (cut ? n.fromArray(pos, i).sub(round) : n.copy(sum.get(at3(i)))).normalize().toArray(nor, i)
    parts.push({ cut, pos: b64(pos), nor: b64(nor), uv: b64(new Float32Array(f.uv)), pic: await picture(`${tex}${pictureOf(name)}.tga`, cut || head ? 512 : 1024, cut) })
  }
  return { parts, size: hi.map((q, k) => q - lo[k]) }
}
