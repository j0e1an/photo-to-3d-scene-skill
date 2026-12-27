// Photographers of small rooms stand in the doorway or behind the wall. The measured camera may do that too.
import * as THREE from 'three'
import { ENV, type View } from '../config'

/** Moves the lens up without tilting the camera: view.shift in half picture heights. */
export function shiftLens(c: THREE.PerspectiveCamera, shift = 0, w = 100, h = 100) {
  c.userData.shift = shift
  if (shift) c.setViewOffset(w, h, 0, -shift * 0.5 * h, w, h)
  else c.clearViewOffset()
  c.updateProjectionMatrix()
}
export const shiftOf = (c: THREE.Camera): number => (c.userData.shift as number) ?? 0
export const outside = (v: View) => v.pos[0] < ENV.lo.x || v.pos[0] > ENV.hi.x || v.pos[2] < ENV.lo.z || v.pos[2] > ENV.hi.z
/** For a camera behind a wall: the planes that open the room there, wall, door and skirting included. Empty = it stands inside. */
export function openings(v: View, deep = 0.06) {
  const { lo, hi } = ENV,
    [x, , z] = v.pos,
    cut: THREE.Plane[] = []
  if (x < lo.x) cut.push(new THREE.Plane(new THREE.Vector3(1, 0, 0), -lo.x - deep))
  if (x > hi.x) cut.push(new THREE.Plane(new THREE.Vector3(-1, 0, 0), hi.x - deep))
  if (z < lo.z) cut.push(new THREE.Plane(new THREE.Vector3(0, 0, 1), -lo.z - deep))
  if (z > hi.z) cut.push(new THREE.Plane(new THREE.Vector3(0, 0, -1), hi.z - deep))
  return cut
}
/** Where a visitor starts who chooses such a view: the first free step inside the room. */
export function stepIn(v: View): [number, number] {
  const d = new THREE.Vector2(v.look[0] - v.pos[0], v.look[2] - v.pos[2]).normalize()
  for (let s = 0; s < 30 && outside(v); s += 0.05) {
    const x = v.pos[0] + d.x * s,
      z = v.pos[2] + d.y * s
    if (x > ENV.lo.x + 0.3 && x < ENV.hi.x - 0.3 && z > ENV.lo.z + 0.3 && z < ENV.hi.z - 0.3) return [x, z]
  }
  return [v.pos[0], v.pos[2]]
}
