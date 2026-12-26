// Assembles every builder: one static, the rest move at run time.
import * as THREE from 'three'
import { Builder } from './kit'
import { buildShell } from './shell'
import { buildAscent, buildStep, stepPose, STEP_COUNT } from './ascent'
import { buildGates, buildLeaves } from './gates'
import { buildProps, type Obstacle } from './props'
import { buildTrain, buildTrainLeaves, SERVICES } from './train'

export function buildStatic() {
  const b = new Builder(),
    solid: Obstacle[] = []
  buildShell(b)
  buildAscent(b)
  buildGates(b)
  buildProps(b, solid)
  return { b, solid }
}
export const LEAVES = [-1, 1].flatMap((side) => [-1, 1].map((dir) => ({ side, dir })))
export function buildMoving() {
  const make = (fn: (b: Builder) => void) => {
    const b = new Builder()
    fn(b)
    return b
  }
  return {
    leaves: LEAVES.map((l) => ({ ...l, b: make((b) => buildLeaves(b, l.side, l.dir)) })),
    step: make(buildStep),
    trains: SERVICES.map((s) =>
      make((b) => {
        buildTrain(b, s)
        buildTrainLeaves(b, -1, -1)
        buildTrainLeaves(b, -1, 1)
      }),
    ),
    trainLeaves: [-1, 1].map((dir) => ({ dir, b: make((b) => buildTrainLeaves(b, 1, dir)) })),
  }
}
export const stepMatrix = (i: number, travel: number) => new THREE.Matrix4().setPosition(...stepPose(i, travel))
export { STEP_COUNT }
