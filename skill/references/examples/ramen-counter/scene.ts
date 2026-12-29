// EXAMPLE. The people in it were made with:
//   npm run people -- sit_eat 9 --table=0.33 --who=Business_Male_03,Female_Adult_12,Male_Adult_11,Business_Male_02,Business_Female_04,Male_Adult_08,Female_Adult_09,Business_Male_01,Female_Adult_08
//   npm run people -- stand_work 4 --who=Chef_Female_01
//   npm run people -- stand_phone 4 --who=Male_Adult_17,Business_Male_01,Male_Adult_04,Business_Female_03
// THE SCENE, short way. The empty room comes from room.json (src/engine/shell.ts), the things from room.json too (src/layout.ts). Do not repeat them here.
// Only what room.json cannot say belongs into ownPieces().
import * as THREE from 'three'
import { Builder } from './engine/kit'
import * as K from './build'
import { movers, runMoves } from './engine/motion'
import { shell } from './engine/shell'
import { escalators, floorOf, runEscalators } from './engine/levels'
import { PLAN } from './room'

/** Box the visitor cannot walk through. y = its floor level (default 0). */
export interface Obstacle {
  x0: number
  x1: number
  z0: number
  z1: number
  y?: number
  h?: number // its height, default 1
}
/** Geometry that moves at run time. bake: include it, in its rest pose, when light is baked. */
export interface Moving {
  name: string
  b: Builder
  bake: boolean
  shadow?: boolean
}
export function buildStatic() {
  const b = new Builder(),
    solid: Obstacle[] = []
  shell(b, PLAN, solid)
  ownPieces(b)
  K.placeAll(b, solid) // everything in src/layout.ts. KEEP THIS LINE
  return { b, solid }
}
/** Extras in code, for example  K.framed(b, x, y, z, ry, width, P.poster('fuji')) . Usually empty. */
function ownPieces(b: Builder) {
  const W = -Math.PI / 2, N = Math.PI, seat = 0.6
  const at = (id: string, x: number, y: number, z: number, ry: number) => K.model(b, 'person_' + id, x, y, z, ry)
  // guests at the long counter, elbow to elbow, eating (photo 16)
  for (const [k, id] of ['05', '02', '04', '08', '07', '03', '09'].entries()) at('sit_eat_' + id, 0.45, seat, 1.5 - k * 0.65, W + [0.05, -0.06, 0, 0.08, -0.05, 0.04, 0][k])
  at('sit_eat_06', -1.25, seat, 3.07, N); at('sit_eat_01', -1.95, seat, 3.07, N - 0.06)
  // the queue along the right wall
  at('stand_phone_04', 1.95, 0, 1.0, W - 0.5); at('stand_phone_02', 2.0, 0, -0.25, W - 0.9); at('stand_phone_03', 1.95, 0, -0.95, W - 0.4); at('stand_phone_01', 2.0, 0, -1.65, W - 0.8)
  // cooks between ledge and steel kitchen: two at the ledge, one at the pots
  at('stand_work_02', -1.12, 0, 0.55, -W - 0.1); at('stand_work_01', -1.42, 0, -1.25, W); at('stand_work_03', -1.1, 0, -0.4, -W + 0.2)
  // warm small lamps over guests and counter, cold panels in the kitchen
  for (const z of [2.9, 1.2, -0.6, -2.4]) K.downlight(b, 0.85, z, 2.4, 'main', 0xffd2a0, 2.2)
  for (const z of [2.0, -0.2, -2.2]) K.downlight(b, 1.95, z, 2.4, 'main', 0xffd2a0, 1.9)
  for (const z of [1.5, 0.2, -1.1, -2.4]) K.downlight(b, -0.12, z, 2.138, 'main', 0xffd2a0, 1.4)
  for (const x of [-2.1, -1.3]) { K.downlight(b, x, 2.75, 2.4, 'main', 0xffd2a0, 1.6); K.downlight(b, x, 1.6, 2.4, 'main', 0xffd2a0, 1.6) }
  for (const z of [0.4, -1.2, -2.9]) K.lightPanel(b, -1.32, z, 2.4, 0.24, 1.2, 'main', 0xd4e6ff, 1.5)
}

export const buildMoving = (): Moving[] => [...movers(), ...escalators(PLAN)]
export function animate(t: number, dt: number, parts: Record<string, THREE.Object3D>, eye: THREE.Vector3, held: boolean): void {
  runMoves(t, dt, parts, eye, held)
  runEscalators(PLAN, held ? 0 : t, parts)
}
export const doorOpen = () => 0
/** Floor height at (x, z), or null where one cannot stand. */
export function floorAt(x: number, z: number, y: number): number | null {
  return floorOf(PLAN, x, z, y)
}
