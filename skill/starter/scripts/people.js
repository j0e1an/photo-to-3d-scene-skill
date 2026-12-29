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
/** Bends a frozen person into something one does with the hands. All numbers in centimetres from the hip: [to the own side, up, ahead]. */
function posed(o, p, hold) {
  const bone = {}, V = (b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld)
  o.traverse((m) => m.isBone && (bone[m.name.replace(/^Bip01_/, '')] = m))
  const turn = (b, q) => { // a turn in the directions of the room
    if (!b) return
    const w = b.getWorldQuaternion(new THREE.Quaternion()), up = b.parent.getWorldQuaternion(new THREE.Quaternion())
    b.quaternion.copy(up.invert().multiply(q).multiply(w))
    b.updateMatrixWorld(true)
  }
  const tilt = (names, deg) => { for (const n of names) turn(bone[n], new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(deg / names.length))) }
  tilt(['Spine', 'Spine1', 'Spine2'], p.lean ?? 0)
  tilt(['Neck', 'Head'], p.nod ?? 0)
  const hip = V(bone.Pelvis), hands = {}
  for (const s of ['R', 'L']) {
    const goal = p[s], up = bone[s + '_UpperArm'], low = bone[s + '_Forearm'], hand = bone[s + '_Hand']
    if (!goal || !up || !low || !hand) continue
    const a = V(up), b = V(low), c = V(hand), own = Math.sign(a.x - hip.x) || 1, l1 = a.distanceTo(b), l2 = b.distanceTo(c), t = new THREE.Vector3(hip.x + own * goal[0], hip.y + goal[1], hip.z + goal[2]), way = t.clone().sub(a), d = Math.min(way.length(), (l1 + l2) * 0.985)
    way.normalize(); t.copy(a).addScaledVector(way, d)
    // the elbow hangs down and a little outwards
    const pole = new THREE.Vector3(own * (p.elbow ?? 0.45), -1, -0.25); pole.addScaledVector(way, -pole.dot(way)).normalize()
    const cos = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), e = a.clone().addScaledVector(way, l1 * cos).addScaledVector(pole, l1 * Math.sqrt(1 - cos * cos))
    turn(up, new THREE.Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), e.clone().sub(a).normalize()))
    const b2 = V(low)
    turn(low, new THREE.Quaternion().setFromUnitVectors(V(hand).sub(b2).normalize(), t.clone().sub(b2).normalize()))
    // the palm looks where it should, the fingers close a little
    const palm = p['palm' + s]
    if (palm && bone[s + '_Finger1'] && bone[s + '_Finger4']) {
      const h = V(hand), axis = h.clone().sub(b2).normalize(), now = V(bone[s + '_Finger1']).sub(h).cross(V(bone[s + '_Finger4']).sub(h)).multiplyScalar(-own), want = new THREE.Vector3(own * palm[0], palm[1], palm[2])
      for (const q of [now, want]) q.addScaledVector(axis, -q.dot(axis)).normalize()
      const angle = Math.atan2(now.clone().cross(want).dot(axis), now.dot(want))
      turn(low, new THREE.Quaternion().setFromAxisAngle(axis, angle * 0.5)); turn(hand, new THREE.Quaternion().setFromAxisAngle(axis, angle * 0.5))
      const close = THREE.MathUtils.degToRad(p['close' + s] ?? 22), side = axis.clone().cross(want).normalize()
      for (const f of ['1', '2', '3', '4']) for (const j of ['', '1', '2']) turn(bone[s + '_Finger' + f + j], new THREE.Quaternion().setFromAxisAngle(side, close))
    }
    hands[s] = { at: V(hand), out: V(hand).sub(b2).normalize(), own }
  }
  const things = [], rod = (a, b, r, colour, flat = 1) => things.push({ a, b, r, colour, flat })
  const R = hands.R
  if (R && hold === 'chopsticks') { const from = R.at.clone().addScaledVector(R.out, 9), dir = new THREE.Vector3(-R.own * 0.35, p.R[1] > 40 ? -0.25 : -0.75, 0.55).normalize(); for (const k of [-1, 1]) { const q = from.clone(); q.x += k * 0.5; rod(q.clone().addScaledVector(dir, -7), q.clone().addScaledVector(dir, 15).add(new THREE.Vector3(-k * 0.3, 0, 0)), 0.35, '#2a1a14') } }
  if (R && hold === 'phone') { const m = R.at.clone().addScaledVector(R.out, 9); rod(m.clone().add(new THREE.Vector3(0, -6, 3)), m.clone().add(new THREE.Vector3(0, 7, 6)), 3.6, '#15171a', 0.12) }
  return things
}
window.freeze = async ({ model, tex, move, at, sit, pose, hold }) => {
  const o = fbx.parse(await bytes(model), ''), clip = fbx.parse(await bytes(move), '').animations[0]
  // only turns of the joints: lengths belong to the person, not to the one who was recorded
  clip.tracks = clip.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name === 'Bip01.position')
  const mix = new THREE.AnimationMixer(o)
  mix.clipAction(clip).play()
  mix.setTime(clip.duration * at)
  o.updateMatrixWorld(true)
  const things = pose ? posed(o, pose, hold) : []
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
    if (all[i + 1] > hip.y / 100 - 0.2 && Math.hypot(all[i] - hip.x / 100, all[i + 2] - hip.z / 100) < 0.12) seat = Math.min(seat, all[i + 1])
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
  for (const q of things) {
    const L = q.a.distanceTo(q.b), g = (q.flat < 1 ? new THREE.BoxGeometry(q.r * 2, L, q.r * 2 * q.flat) : new THREE.CylinderGeometry(q.r, q.r, L, 8)).toNonIndexed()
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.b.clone().sub(q.a).normalize())).translate((q.a.x + q.b.x) / 2, (q.a.y + q.b.y) / 2, (q.a.z + q.b.z) / 2)
    const c = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }), x = c.getContext('2d'); x.fillStyle = q.colour; x.fillRect(0, 0, 8, 8)
    parts.push({ cut: false, prop: true, pos: b64(Float32Array.from(g.attributes.position.array, (w, i) => w / 100 - zero[i % 3])), nor: b64(new Float32Array(g.attributes.normal.array)), uv: b64(new Float32Array(g.attributes.uv.array)), pic: c.toDataURL('image/jpeg', 0.95) })
  }
  return { parts, size: hi.map((q, k) => q - lo[k]) }
}
