// Downloaded assets: loads what `npm run add` saved, before the scene is built. Models go through the Builder like
// everything else, so they get baked light, throw baked shadows and appear in the tests.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { ART, MODELS, SKIES, TEXTURES } from '../assets'
import { arts, type Builder, S, type Surf, print } from './kit'
import { ready } from './light'

const base = import.meta.env.BASE_URL
interface Piece {
  part: string
  geo: THREE.BufferGeometry
  surf: Surf
}
const models = new Map<string, Piece[]>(),
  skies = new Map<string, HTMLCanvasElement>(),
  means = new Map<string, number[]>()
const image = async (src: string) => createImageBitmap(await (await fetch(src)).blob())
function paper(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d', { willReadFrequently: true })!] as const
}
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
function mean(pic: CanvasImageSource) {
  const [, g] = paper(16, 16)
  g.drawImage(pic, 0, 0, 16, 16)
  const d = g.getImageData(0, 0, 16, 16).data,
    o = [0, 0, 0]
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) o[k] += d[i + k] / 255 / 256
  return o
}
/** Linear mean colour of a downloaded texture, for the baker. */
export const textureMean = (id: string) => means.get(id) ?? [0.5, 0.5, 0.5]

async function loadModel(id: string) {
  const info = MODELS[id],
    gltf = await new GLTFLoader().loadAsync(base + info.file),
    out: Piece[] = [],
    canvases = new Map<string, HTMLCanvasElement>()
  gltf.scene.updateMatrixWorld(true)
  const whole = new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3())
  const todo: THREE.Mesh[] = []
  gltf.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) todo.push(o as THREE.Mesh)
  })
  for (const mesh of todo) {
    let top: THREE.Object3D = mesh
    while (top.parent && top.parent !== gltf.scene) top = top.parent
    const m = mesh.material as THREE.MeshPhysicalMaterial,
      geo = new THREE.BufferGeometry()
    // plain floats: files may store packed integers, which the builder would read wrongly
    for (const k of ['position', 'normal', 'uv']) {
      const a = mesh.geometry.attributes[k]
      if (!a) continue
      const n = a.itemSize,
        f = new Float32Array(a.count * n)
      for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) f[i * n + j] = a.getComponent(i, j)
      geo.setAttribute(k, new THREE.BufferAttribute(f, n))
    }
    geo.setIndex(mesh.geometry.index ? Array.from(mesh.geometry.index.array) : null)
    if (!geo.attributes.normal) geo.computeVertexNormals()
    geo.applyMatrix4(mesh.matrixWorld)
    let rough = m.roughness ?? 0.6,
      metal = m.metalness ?? 0
    const orm = m.roughnessMap?.image as CanvasImageSource | undefined
    if (orm) {
      const [, r, k] = mean(orm)
      rough *= r
      metal *= k
    }
    const exact = info.own || info.file.startsWith('made/') // drawn with exact values (npm run cad, Sculta)
    if (exact) metal = metal > 0.5 ? 1 : 0 // made with exact values: a mirror stays a mirror
    else {
      rough = Math.min(1, Math.max(0.1, Math.round(rough * 10) / 10)) // few steps, so that parts can be drawn together
      metal = metal > 0.5 ? 0.9 : 0
    }
    const colour = m.color.getHex()
    let surf: Surf
    if (m.transmission > 0 || (m.transparent && !m.map)) surf = S(colour, 0.05, 0, { kind: 'glass', opacity: 0.12 })
    else if (m.map && geo.attributes.uv) {
      const uv = geo.attributes.uv as THREE.BufferAttribute
      let [u0, u1, v0, v1] = [1e9, -1e9, 1e9, -1e9]
      for (let i = 0; i < uv.count; i++) {
        u0 = Math.min(u0, uv.getX(i))
        u1 = Math.max(u1, uv.getX(i))
        v0 = Math.min(v0, uv.getY(i))
        v1 = Math.max(v1, uv.getY(i))
      }
      // the shared picture sheet cannot repeat: a texture that repeats is drawn several times
      const ou = Math.floor(u0 + 1e-3),
        ov = Math.floor(v0 + 1e-3),
        nu = Math.min(4, Math.max(1, Math.ceil(u1 - 1e-3) - ou)),
        nv = Math.min(4, Math.max(1, Math.ceil(v1 - 1e-3) - ov))
      const pic = m.map.image as ImageBitmap,
        alpha = info.alpha?.[m.name],
        cut = !!alpha || m.alphaTest > 0 || m.transparent
      const px = Math.min(pic.width, Math.max(whole.x, whole.y, whole.z) < 0.35 ? 512 : 1024),
        cell = Math.min(px, Math.floor(2048 / Math.max(nu, nv))),
        key = [m.map.uuid, nu, nv, cell, alpha ?? ''].join('|')
      let c = canvases.get(key)
      if (!c) {
        const [one, g1] = paper(cell, cell)
        g1.drawImage(pic, 0, 0, cell, cell)
        if (alpha) {
          const [, ga] = paper(cell, cell)
          ga.drawImage(await image(base + alpha), 0, 0, cell, cell)
          const a = ga.getImageData(0, 0, cell, cell).data,
            d = g1.getImageData(0, 0, cell, cell)
          for (let i = 0; i < a.length; i += 4) d.data[i + 3] = a[i]
          g1.putImageData(d, 0, 0)
        }
        const [all, g] = paper(cell * nu, cell * nv)
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) g.drawImage(one, i * cell, j * cell)
        canvases.set(key, (c = all))
      }
      for (let i = 0; i < uv.count; i++)
        uv.setXY(i, Math.min(1, Math.max(0, (uv.getX(i) - ou) / nu)), 1 - Math.min(1, Math.max(0, (uv.getY(i) - ov) / nv)))
      surf = { ...print(c, rough), color: colour, metal, cut }
    } else surf = S(colour, rough, metal, exact && m.emissive && Math.max(m.emissive.r, m.emissive.g, m.emissive.b) > 0 ? { gain: m.emissiveIntensity, fixture: 'main' } : {})
    out.push({ part: top.name || mesh.name, geo, surf: { ...surf, model: true, made: exact } })
  }
  models.set(id, out)
}

/** Called by loadPrintAssets(), so that the viewer, the baker and the tests all have the assets before the scene is built. */
export async function loadAssets() {
  await Promise.all([
    ready,
    ...Object.keys(MODELS).map(loadModel),
    ...Object.keys(TEXTURES).map(async (id) =>
      means.set(id, await image(`${base}tex/${id}_diff.jpg`).then((i) => {
        const [, g] = paper(24, 24)
        g.drawImage(i, 0, 0, 24, 24)
        const d = g.getImageData(0, 0, 24, 24).data, o = [0, 0, 0]
        for (let k = 0; k < d.length; k++) if (k % 4 < 3) o[k % 4] += lin(d[k] / 255) / 576
        return o
      })),
    ),
    ...Object.keys(ART).map(async (id) => {
      const i = await image(`${base}art/${id}.jpg`),
        [c, g] = paper(i.width, i.height)
      g.drawImage(i, 0, 0)
      arts.set(id, c)
    }),
    ...Object.keys(SKIES).map(async (id) => {
      const i = await image(`${base}photo/${id}.jpg`),
        [c, g] = paper(i.width, i.height)
      g.drawImage(i, 0, 0)
      skies.set(id, c)
    }),
  ])
}

/** A picture made with `npm run paint`: use it as print(art('id'), roughness). */
export function art(id: string) {
  const c = arts.get(id)
  if (!c) throw new Error(`picture "${id}" is not in src/assets.ts. Add a line to art.json and run: npm run paint`)
  return c
}
export interface Placed {
  /** Real height in metres. Leave it out when the size printed by `npm run add` is right. */
  height?: number
  width?: number
  /** Colour multiplied with the picture, to match the photograph. 0xffffff = unchanged. */
  tint?: number
  /** Only this thing out of a file that holds several (names are printed by `npm run add`). */
  part?: string
  /** Give the solid list and people cannot walk through it. */
  solid?: { x0: number; x1: number; z0: number; z1: number }[]
}
/** Where people were placed, for npm run stands */
export const PEOPLE: { x: number; y: number; z: number; sits: boolean }[] = []
const placed = (b: Builder, x: number, y: number, z: number, sits: boolean) => {
  const v = new THREE.Vector3(x, y, z).applyMatrix4(b.top)
  PEOPLE.push({ x: v.x, y: v.y, z: v.z, sits })
}
let crowding = false
/** Puts a downloaded model with the middle of its foot at (x, y, z), turned by ry. Returns its size in metres. */
export function model(b: Builder, id: string, x: number, y: number, z: number, ry = 0, o: Placed = {}) {
  const all = models.get(id)
  if (!all) throw new Error(`model "${id}" is not in src/assets.ts. Run: npm run add -- model ${id}`)
  if (id.startsWith('person_') && !crowding) placed(b, x, y, z, id.startsWith('person_sit_'))
  const names = [...new Set(all.map((p) => p.part))],
    list = o.part ? all.filter((p) => p.part === o.part) : all
  if (!list.length) throw new Error(`model "${id}" has no part "${o.part}". It has: ${names.join(', ')}`)
  const box = new THREE.Box3()
  for (const p of list) box.union(new THREE.Box3().setFromBufferAttribute(p.geo.attributes.position as THREE.BufferAttribute))
  const size = box.getSize(new THREE.Vector3()),
    mid = box.getCenter(new THREE.Vector3()),
    k = o.height ? o.height / size.y : o.width ? o.width / size.x : 1
  // a model of npm run cad was drawn round its own zero point, which stays: a basin hangs below it
  const m = new THREE.Matrix4().makeScale(k, k, k)
  if (!MODELS[id].own) m.multiply(new THREE.Matrix4().makeTranslation(-mid.x, -box.min.y, -mid.z))
  b.at(x, y, z, ry, () => {
    for (const p of list) b.geo(o.tint === undefined ? p.surf : { ...p.surf, color: o.tint }, p.geo, m)
    if (o.solid) {
      const f = new THREE.Box3()
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) f.expandByPoint(new THREE.Vector3((sx * size.x * k) / 2, 0, (sz * size.z * k) / 2).applyMatrix4(b.top))
      o.solid.push({ x0: f.min.x, x1: f.max.x, z0: f.min.z, z1: f.max.z })
    }
  })
  return size.multiplyScalar(k)
}

/**
 * A crowd of the people made with `npm run people`, mixed so that neighbours differ. how: 'sit' (y = top of the seat), 'stand', 'clap', 'cheer' (y = floor), or several: 'sit clap'.
 * ry: where they look, 0 = +z. Thousands are possible.
 */
export function crowd(b: Builder, name: string, places: { x: number; y: number; z: number; ry?: number }[], how = 'sit') {
  const ids = Object.keys(MODELS).filter((k) => how.split(/\W+/).some((h) => k.startsWith(`person_${h}_`)))
  if (!ids.length) throw new Error(`no people for "${how}". Run: npm run people -- ${how.split(/\W+/)[0]} 6`)
  const groups = ids.map(() => [] as { x: number; y: number; z: number; ry: number; size: number }[])
  let last = -1
  for (const p of places) {
    let k = Math.floor(b.rand() * ids.length)
    if (k === last) k = (k + 1) % ids.length
    last = k
    placed(b, p.x, p.y, p.z, ids[k].startsWith('person_sit_'))
    groups[k].push({ x: p.x, y: p.y, z: p.z, ry: (p.ry ?? 0) + (b.rand() - 0.5) * 0.3, size: 0.96 + b.rand() * 0.07 })
  }
  crowding = true
  ids.forEach((id, k) => b.many(`${name} ${id}`, groups[k], (c) => model(c, id, 0, 0, 0)))
  crowding = false
}

const tiled = new Map<string, HTMLCanvasElement>(),
  canvasIds = new WeakMap<HTMLCanvasElement, string>()
let canvasCount = 0
const idOfCanvas = (c: HTMLCanvasElement) => canvasIds.get(c) ?? (canvasIds.set(c, 'canvas' + ++canvasCount), canvasIds.get(c)!)
/** Has the surface a border? Then one can look behind it. */
function isOpen(g: THREE.BufferGeometry) {
  const p = g.attributes.position,
    ix = g.index!,
    edges = new Map<string, number>(),
    key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e4)).join()
  if (ix.count > 60000) return false
  const k = Array.from({ length: p.count }, (_, i) => key(i))
  for (let i = 0; i < ix.count; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = k[ix.getX(i + j)],
        c = k[ix.getX(i + ((j + 1) % 3))]
      if (a === c) continue
      const e = a < c ? a + '|' + c : c + '|' + a
      edges.set(e, (edges.get(e) ?? 0) + 1)
    }
  return [...edges.values()].some((n) => n === 1)
}
function reversed(g: THREE.BufferGeometry) {
  const r = g.clone(),
    p = r.attributes.position,
    n = r.attributes.normal,
    ix = Array.from(r.index!.array)
  for (let i = 0; i < p.count; i++) {
    const v = [n.getX(i), n.getY(i), n.getZ(i)]
    p.setXYZ(i, p.getX(i) - v[0] * 0.0006, p.getY(i) - v[1] * 0.0006, p.getZ(i) - v[2] * 0.0006)
    n.setXYZ(i, -v[0], -v[1], -v[2])
  }
  for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]
  r.setIndex(ix)
  return r
}
/** Light of a glowing globe with emissiveIntensity 1, whatever its size: the main light of an evening. */
const GLOBE = 0.09

/** Any ordinary three.js model made in code: a Mesh or a Group, front to +z, foot at y = 0, metres. It is placed as it was made.
 *  Its colours, roughness, metal and canvas pictures are kept; its lamps, shaders, relief maps and animations are not. */
export function three(b: Builder, root: THREE.Object3D, o: { height?: number; surf?: (colour: number) => Surf | null | undefined } = {}) {
  root.updateWorldMatrix(false, true)
  const box = new THREE.Box3().setFromObject(root),
    k = o.height ? o.height / (box.max.y - box.min.y) : 1,
    size = new THREE.Matrix4().makeScale(k, k, k)
  root.traverseVisible((x) => {
    const mesh = x as THREE.Mesh
    if (!mesh.isMesh) return
    const mats = [mesh.material].flat() as THREE.MeshPhysicalMaterial[],
      src = mesh.geometry,
      total = src.index?.count ?? src.attributes.position.count,
      groups = Array.isArray(mesh.material) && src.groups.length ? src.groups : [{ start: 0, count: total, materialIndex: 0 }]
    for (const g of groups) {
      const m = mats[g.materialIndex ?? 0]
      if (!m) continue
      if (!m.color) throw new Error(`K.three: "${mesh.name || root.name || 'a mesh'}" uses ${m.type}. Use MeshStandardMaterial or MeshPhysicalMaterial.`)
      const geo = new THREE.BufferGeometry()
      for (const name of ['position', 'normal', 'uv']) {
        const a = src.attributes[name]
        if (!a) continue
        const f = new Float32Array(a.count * a.itemSize)
        for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) f[i * a.itemSize + j] = a.getComponent(i, j)
        geo.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize))
      }
      geo.setIndex(Array.from({ length: Math.min(g.count, total - g.start) }, (_, i) => src.index?.getX(g.start + i) ?? g.start + i))
      if (!geo.attributes.normal) geo.computeVertexNormals()
      const rough = Math.min(1, Math.max(0.1, m.roughness ?? 0.6)),
        metal = (m.metalness ?? 0) > 0.5 ? 0.9 : 0,
        colour = m.color.getHex(),
        pic = m.map?.image as (CanvasImageSource & { width: number; height: number }) | undefined
      let surf: Surf,
        bulb = false
      if (m.transmission > 0 || (m.transparent && m.opacity < 0.9 && !m.map)) surf = S(colour, 0.05, 0, { kind: 'glass', opacity: 0.12 })
      else if (m.map && pic?.width && geo.attributes.uv) {
        const uv = geo.attributes.uv as THREE.BufferAttribute,
          v = new THREE.Vector2()
        m.map.updateMatrix()
        let [u0, u1, v0, v1] = [1e9, -1e9, 1e9, -1e9]
        for (let i = 0; i < uv.count; i++) {
          v.fromBufferAttribute(uv, i).applyMatrix3(m.map.matrix)
          uv.setXY(i, v.x, m.map.flipY ? v.y : 1 - v.y)
          u0 = Math.min(u0, v.x)
          u1 = Math.max(u1, v.x)
          v0 = Math.min(v0, uv.getY(i))
          v1 = Math.max(v1, uv.getY(i))
        }
        // the shared picture sheet cannot repeat: a picture that repeats is drawn several times, at most 6 x 6
        const ou = Math.floor(u0 + 1e-3),
          ov = Math.floor(v0 + 1e-3),
          nu = Math.min(6, Math.max(1, Math.ceil(u1 - 1e-3) - ou)),
          nv = Math.min(6, Math.max(1, Math.ceil(v1 - 1e-3) - ov)),
          s = Math.min(1, 1024 / Math.max(pic.width, pic.height), 2048 / Math.max(nu * pic.width, nv * pic.height)),
          [w, h] = [Math.max(1, Math.round(pic.width * s)), Math.max(1, Math.round(pic.height * s))],
          key = [pic instanceof HTMLCanvasElement ? idOfCanvas(pic) : m.map.uuid, nu, nv].join('|')
        let c = tiled.get(key)
        if (!c) {
          const [all, p] = paper(w * nu, h * nv)
          for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) p.drawImage(pic, i * w, j * h, w, h)
          tiled.set(key, (c = all))
        }
        for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.min(1, Math.max(0, (uv.getX(i) - ou) / nu)), Math.min(1, Math.max(0, (uv.getY(i) - ov) / nv)))
        const shine = m.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0.1 ? Math.min(3, m.emissiveIntensity) : 0 // light box, screen, lit sign
        surf = { ...print(c, rough, shine, shine ? 'sign' : undefined), color: colour, metal, cut: m.alphaTest > 0 || m.transparent }
      } else {
        const e = m.emissive && Math.max(m.emissive.r, m.emissive.g, m.emissive.b) > 0.05 ? m.emissiveIntensity : 0
        // a glowing globe or bulb is a real lamp: it lights the room and throws shadows
        geo.computeBoundingBox()
        const d = geo.boundingBox!.clone().applyMatrix4(size.clone().multiply(mesh.matrixWorld)).getSize(new THREE.Vector3())
        bulb = e > 0 && !(mesh as THREE.InstancedMesh).isInstancedMesh && Math.min(d.x, d.y, d.z) > 0.03 && Math.max(d.x, d.y, d.z) < 0.6 && Math.max(d.x, d.y, d.z) < 1.8 * Math.min(d.x, d.y, d.z)
        surf = S(e > 0 ? m.emissive.getHex() : colour, rough, metal, e > 0 ? { gain: Math.min(3, e), fixture: 'main', nee: bulb } : {})
      }
      const other = o.surf?.(colour)
      if (other === null) continue // left out
      if (other) surf = other
      // the engine draws front faces only: an open sheet (curtain, inside of a tub, leaf) that shall be seen from both sides gets its back
      const back = m.side !== THREE.FrontSide && isOpen(geo) ? reversed(geo) : null
      const many = mesh as THREE.InstancedMesh,
        one = new THREE.Matrix4()
      for (let i = 0; i < (many.isInstancedMesh ? many.count : 1); i++) {
        if (many.isInstancedMesh) many.getMatrixAt(i, one)
        b.geo(surf, geo, size.clone().multiply(mesh.matrixWorld).multiply(one))
        if (back) b.geo(surf, back, size.clone().multiply(mesh.matrixWorld).multiply(one))
        if (bulb && surf.nee) {
          const box = geo.boundingBox!.clone().applyMatrix4(size.clone().multiply(mesh.matrixWorld)), c = box.getCenter(new THREE.Vector3()), v = box.getSize(new THREE.Vector3()),
            r = (v.x + v.y + v.z) / 6, power = (Math.min(3, m.emissiveIntensity) * GLOBE) / (r * r)
          b.light(c.toArray(), [r, 0, 0], [0, 0, r], [0, -1, 0], m.emissive.toArray().map((k) => k * power), 'main', { ball: true })
        }
      }
    }
  })
  return box.getSize(new THREE.Vector3()).multiplyScalar(k)
}

/** A surface from a downloaded texture, in its real size. tint 0xffffff = the colour of the scan. */
export function scan(id: string, o: { tint?: number; scale?: number; floor?: boolean; joint?: Surf['joint'] } = {}): Surf {
  if (!TEXTURES[id]) throw new Error(`texture "${id}" is not in src/assets.ts. Run: npm run add -- texture ${id}`)
  return S(o.tint ?? 0xffffff, 0.5, 0, { kind: 'scan', scan: id, scale: o.scale ?? 1, floor: o.floor, joint: o.joint })
}

/** Surroundings seen through windows or outdoors: a photograph all round, `gain` = its brightness. It also gives soft light. */
export function sky(b: Builder, id: string, o: { gain?: number; turn?: number; radius?: number; y?: number } = {}) {
  const c = skies.get(id)
  if (!c) throw new Error(`sky "${id}" is not in src/assets.ts. Run: npm run add -- sky ${id}`)
  const g = new THREE.SphereGeometry(o.radius ?? 60, 96, 48)
  g.scale(-1, 1, 1)
  b.at(0, o.y ?? 1.6, 0, o.turn ?? 0, () => b.geo({ ...print(c, 1, o.gain ?? 1, 'sky'), sky: true }, g))
}
