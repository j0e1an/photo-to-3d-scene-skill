// THE SCENE. What you see here is a SAMPLE ROOM that shows how the parts are used. It is NOT your scene:
// replace everything between SAMPLE START and SAMPLE END. `npm run next` looks for these words.
// main.ts, the baker and the walker need these exports: Obstacle, Moving, buildStatic, buildMoving, animate, floorAt, doorOpen.
import * as THREE from 'three'
import { DOOR, ROOM } from './config'
import { Builder, S, print } from './engine/kit'
import { P } from './engine/art' // always P.name(), never prints.name()
import * as K from './build' // ceilings, lamps, walls, glass, pipes, signs
import { movers, runMoves } from './engine/motion' // what moves: src/moves.ts

/** Box the visitor cannot walk through. y = its floor level (default 0). */
export interface Obstacle {
  x0: number
  x1: number
  z0: number
  z1: number
  y?: number
}
/** Geometry that moves at run time. bake: include it, in its rest pose, when light is baked. */
export interface Moving {
  name: string
  b: Builder
  bake: boolean
  shadow?: boolean // throws a shadow while it moves
}

const { x: W, z: L, h: H } = ROOM,
  Q = Math.PI / 2,
  d = DOOR.w / 2

// SAMPLE START
const floor = S(0xc2bfb6, 0.26, 0, { kind: 'floor' })

export function buildStatic() {
  const b = new Builder(),
    solid: Obstacle[] = []
  room(b)
  behindTheOpenings(b)
  K.cabinet(b, -1.2, -L, 0, { ceiling: H, solid })
  K.hangSign(b, 0.6, 2.3, -1.2, 0, 1.5, H, P.hangingSign('right'), P.hangingSign('left'))
  K.framed(b, -W, 1.5, -1, Q, 1.4, P.poster('fuji'))
  K.placeAll(b, solid) // everything in src/layout.ts. KEEP THIS LINE
  return { b, solid }
}
function room(b: Builder) {
  b.span(floor, -W, W, -0.05, 0, -L, L, 0)
  K.wall(b, 'x', -L, -W, W, H, -1)
  K.wall(b, 'x', L, -W, W, H, 1)
  K.wall(b, 'z', -W, -L, L, H, -1)
  // real openings: a door and a window
  K.wall(b, 'z', W, -L, L, H, 1, K.C.plaster, [
    { from: DOOR.z - d, to: DOOR.z + d, h: DOOR.h },
    { from: 2.2, to: 4.6, h: 2.2, sill: 0.8 },
  ])
  K.glazing(b, 'z', W + 0.1, 2.2, 4.6, 0.8, 2.2)
  K.panelCeiling(b, -W, W, -L, L, H)
  for (const [i, x] of [-2, 0, 2].entries()) K.lightLine(b, x, -L + 0.5, L - 0.5, H, i & 1 ? 'main' : 'alt')
  for (const z of [-3, 3]) K.downlight(b, -1, z, H, 'emergency', 0xffb765)
  b.span(K.C.brushed, W - 0.09, W + 0.01, DOOR.h, DOOR.h + 0.16, DOOR.z - 2 * d, DOOR.z + 2 * d, 0.006) // sliding gear cover
  for (const s of [-1, 1]) b.span(K.C.steel, W - 0.02, W + 0.22, 0, DOOR.h, DOOR.z + s * d - 0.03, DOOR.z + s * d + 0.03, 0.004)
  b.box(K.C.white, W - 0.05, DOOR.h + 0.32, DOOR.z, 0.08, 0.2, 0.54, 0.006)
  b.panel(print(P.exitLamp(), 0.3, 1.2, 'exit'), W - 0.0915, DOOR.h + 0.32, DOOR.z, 0.5, 0.17, -Q)
}
/** Something real behind every opening, with light of another colour. */
function behindTheOpenings(b: Builder) {
  const a = W + 0.2,
    c = 6.6
  b.span(S(0xb3a690, 0.35, 0, { kind: 'floor' }), W, c, -0.05, 0, -2, L, 0)
  K.panelCeiling(b, a, c, -2, L, 2.6)
  K.wall(b, 'z', c, -2, L, 2.6, 1, S(0x7d8a86, 0.7))
  K.wall(b, 'x', -2, a, c, 2.6, -1)
  K.wall(b, 'x', L, a, c, 2.6, 1)
  for (const z of [-0.8, 1.6, 4]) K.downlight(b, 5.4, z, 2.6, 'main')
  K.framed(b, c, 1.5, 0, -Q, 1.4, P.poster('city'), { gain: 0.85 })
}
// SAMPLE END

// ---------------------------------------------------------------- moving parts: automatic sliding door in the +x wall
export function buildMoving(): Moving[] {
  const doors = [-1, 1].map((s) => {
    const b = new Builder(),
      w = DOOR.travel + 0.03,
      c = (s * w) / 2,
      h = DOOR.h - 0.03,
      x = W + 0.1
    // both leaves carry the same name: together they are one object. Its front looks into the room (-x)
    b.object('sliding door', x, 0, DOOR.z + c, -Math.PI / 2, () => {
      for (const e of [-1, 1]) b.box(K.C.steel, e * (w / 2 - 0.025), h / 2 + 0.01, 0, 0.05, h, 0.04, 0.003)
      b.box(K.C.steel, 0, h - 0.02, 0, w, 0.06, 0.04, 0.003)
      b.box(K.C.steel, 0, 0.07, 0, w, 0.12, 0.04, 0.003)
      b.box(K.C.glass, 0, h / 2, 0, w - 0.1, h - 0.16, 0.01, 0)
      b.box(S(0xe0dfd8, 0.5), 0, 1.25, 0.007, w - 0.12, 0.05, 0.002, 0) // safety stripe: people must see the glass
      b.rod(K.C.steel, [-s * (w / 2 - 0.09), 0.9, 0.05], [-s * (w / 2 - 0.09), 1.3, 0.05], 0.012) // handle
    })
    return { name: s < 0 ? 'doorA' : 'doorB', b, bake: true }
  })
  return [...doors, ...movers()]
}
const ease = (x: number) => {
  x = Math.min(1, Math.max(0, x))
  return x * x * x * (x * (x * 6 - 15) + 10)
}
let open = 0
/** Called every frame. `held` is true for photographs: use a fixed pose. Returns the name of a sound event, or null. */
export function animate(
  t: number,
  dt: number,
  parts: Record<string, THREE.Object3D>,
  eye: THREE.Vector3,
  held: boolean,
): string | null {
  const sound = runMoves(t, dt, parts, eye, held)
  const near = Math.hypot(eye.x - W, eye.z - DOOR.z) < 2.2,
    was = open
  open = held ? 0.8 : Math.min(1, Math.max(0, open + (near ? dt : -dt) / 1.1))
  parts.doorA.position.z = -ease(open) * DOOR.travel
  parts.doorB.position.z = ease(open) * DOOR.travel
  return was === 0 && open > 0 && !held ? 'chime' : sound
}
export const doorOpen = () => open

/** Floor height at (x, z) for someone whose feet are at height y, or null where there is no floor. Return stair and ramp heights here. */
export function floorAt(x: number, z: number, _y: number): number | null {
  if (Math.abs(x) <= W && Math.abs(z) <= L) return 0
  if (x > W - 0.1 && x < W + 0.3 && Math.abs(z - DOOR.z) < d - 0.03) return open > 0.6 ? 0 : null // the doorway
  if (x >= W + 0.2 && x <= 6.6 && z >= -2 && z <= L) return 0 // the lobby
  return null
}
