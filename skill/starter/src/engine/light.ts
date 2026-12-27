// Lighter versions of things that stand in a scene hundreds of times: far away one draws a tenth of the triangles, with the same surfaces and colours.
import * as THREE from 'three'
// @ts-ignore: this part of three has no types
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js'

export const ready: Promise<void> = MeshoptSimplifier.ready
/** the corner numbers of a simpler shape with about `share` of the triangles; the corners themselves stay */
export function lighter(pos: ArrayLike<number>, idx: ArrayLike<number>, share: number): Uint32Array {
  const p = Float32Array.from(pos),
    all = Uint32Array.from(idx),
    goal = Math.max(12, Math.floor((all.length * share) / 3) * 3)
  if (all.length <= 36) return all
  const [a] = MeshoptSimplifier.simplify(all, p, 3, goal, 0.12, ['Permissive', 'Prune'])
  if (a.length && a.length < goal * 2) return a
  const [c] = MeshoptSimplifier.simplifySloppy(all, p, 3, null, goal, 0.25)
  return c.length ? c : a.length ? a : all
}
export function lightGeometry(g: THREE.BufferGeometry, share: number) {
  const r = new THREE.BufferGeometry()
  for (const k of Object.keys(g.attributes)) r.setAttribute(k, g.attributes[k])
  r.setIndex(new THREE.BufferAttribute(lighter(g.attributes.position.array, g.index!.array, share), 1))
  return r
}
