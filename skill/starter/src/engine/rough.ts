// The simple model of a thing (rough.mjs, approved with the panel) stands in the room until the finished one in src/objects.ts takes its place.
import * as THREE from 'three'
import { arts, type Builder, S, studio, type Surf } from './kit'
import type { Place } from '../layout'
import { KITS, drawKit } from '../../scripts/kits.mjs'
import { three } from './models'

/** A missing number in a shape gives points that are nowhere. Say which piece it is, before anything else breaks on it. */
function whole(g: THREE.Group, name: string, where: string) {
  g.updateMatrixWorld(true)
  let n = 0
  g.traverse((x) => {
    const m = x as THREE.Mesh
    if (!m.isMesh) return
    n++
    const p = m.geometry.attributes.position?.array ?? []
    let ok = m.matrixWorld.elements.every(Number.isFinite)
    for (let i = 0; ok && i < p.length; i++) ok = Number.isFinite(p[i])
    if (!ok) throw new Error(`"${name}" (${where}): piece ${n} (${m.geometry.type}, colour #${(m.material as THREE.MeshStandardMaterial).color?.getHexString()}) has a size or place that is not a number. A number is missing in its line, stands at the wrong position, or comes from an undefined name`)
  })
}
type Make = (k: unknown, size?: [number, number, number]) => void
const shapes = Object.values(import.meta.glob('../../rough.mjs', { eager: true, import: 'default' }))[0] as Record<string, Make> | undefined,
  kit = Object.values(import.meta.glob('../../scripts/rough-kit.mjs', { eager: true, import: 'kit' }))[0] as ((g: THREE.Group) => unknown) | undefined,
  list = Object.values(import.meta.glob('../../panel.json', { eager: true, import: 'default' }))[0] as { things?: { name: string; shape?: string }[] } | undefined
/** At the origin, foot at y = 0, in the directions of the ROOM: call it without a turn. A plain block when rough.mjs does not have it. */
export function rough(b: Builder, name: string, [w, h, d]: [number, number, number]) {
  const make = shapes?.[list?.things?.find((t) => t.name === name)?.shape ?? name]
  if (!make || !kit) return b.box(S(0xb9b7b0, 0.7), 0, h / 2, 0, w, h, d, 0.004)
  const g = new THREE.Group()
  make(kit(g), [w, h, d])
  whole(g, name, 'rough.mjs')
  three(b, g)
}
/**
 * The approved simple model as the START of a finished thing: K.simple(b, 'bathtub'), then add details on top of it. Directions of the room, no turn needed.
 * surfaces: better materials for its colours, { '#b8733a': K.scan('oak') }. null leaves the pieces of this colour out, so that you can build them better.
 */
export function simple(b: Builder, name: string, surfaces: Record<string, Surf | null> = {}) {
  const make = shapes?.[list?.things?.find((t) => t.name === name)?.shape ?? name]
  if (!make || !kit) throw new Error(`K.simple: rough.mjs has no "${name}"`)
  const g = new THREE.Group(),
    by = new Map(Object.entries(surfaces).map(([c, s]) => [new THREE.Color(c).getHex(), s])),
    met = new Set<number>()
  make(kit(g))
  // how much of the approved surface is still there: the studio refuses a thing that threw most of it away
  let all = 0,
    kept = 0
  g.updateMatrixWorld(true)
  g.traverse((x) => {
    const m = x as THREE.Mesh
    if (!m.isMesh) return
    const p = m.geometry.index ? m.geometry.toNonIndexed().attributes.position : m.geometry.attributes.position,
      v = [0, 1, 2].map(() => new THREE.Vector3())
    let area = 0
    for (let i = 0; i < p.count; i += 3) {
      v.forEach((q, j) => q.fromBufferAttribute(p, i + j).applyMatrix4(m.matrixWorld))
      area += v[1].sub(v[0]).cross(v[2].sub(v[0])).length() / 2
    }
    all += area
    if (by.get((m.material as THREE.MeshStandardMaterial).color.getHex()) !== null) kept += area
  })
  if (studio.on) studio.share = Math.max(studio.share, kept / (all || 1))
  three(b, g, { surf: (c) => (met.add(c), by.get(c)) })
  for (const c of by.keys()) if (!met.has(c)) throw new Error(`K.simple: "${name}" has no piece in #${c.toString(16).padStart(6, '0')}. It has: ${[...met].map((c) => '#' + c.toString(16).padStart(6, '0')).join(', ')}`)
}
export const hasRough = (name: string) => !!shapes?.[list?.things?.find((t) => t.name === name)?.shape ?? name]

export const isKit = (name?: string) => !!name && name in KITS
/** A finished piece (scripts/kits.mjs): sign, gates, train ... Its size is given along its front. */
export function kitPiece(b: Builder, p: Place) {
  if (!kit) return
  const g = new THREE.Group(),
    id = p.opts?.art as string | undefined
  if (id && !arts.has(id)) throw new Error(`${p.name}: picture "${id}" does not exist. Write it into art.json and run: npm run paint`)
  drawKit(kit(g), p.kit!, p.size, p.opts ?? {}, p.part ?? '', id ? arts.get(id) : null)
  whole(g, p.name, `kit ${p.kit}`)
  three(b, g)
}
