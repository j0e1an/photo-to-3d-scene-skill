// Timetable: arrive, brake, dwell with synchronised doors, depart. The two tracks run out of phase.
import * as THREE from 'three'
import { TRACK, TRAIN, trainU } from './config'
import { LEAF_TRAVEL } from './gates'
import { TRAIN_LEAF_TRAVEL } from './train'

const START = 260,
  ACC = 1.0,
  BRAKE = 0.95,
  T_OPEN = 1.6,
  OPEN_FOR = 2.4,
  DWELL = 24,
  V = Math.sqrt(2 * BRAKE * START),
  T_IN = V / BRAKE,
  T_OUT = 24,
  GAP = 18
export const CYCLE = T_IN + DWELL + T_OUT + GAP
export type Hold = 'auto' | 'stop' | 'approach' | 'clear'
export interface TrainState {
  offset: number
  speed: number
  doors: number
  phase: string
  t: number
}

const ease = (x: number) => {
  x = Math.min(1, Math.max(0, x))
  return x * x * x * (x * (x * 6 - 15) + 10)
}
export function evaluate(t: number): TrainState {
  t = ((t % CYCLE) + CYCLE) % CYCLE
  if (t < T_IN) {
    const v = V - BRAKE * t
    return { offset: (v * v) / (2 * BRAKE), speed: v, doors: 0, phase: 'arriving', t }
  }
  t -= T_IN
  if (t < DWELL) {
    const d = ease((t - T_OPEN) / OPEN_FOR) * (1 - ease((t - (DWELL - 5)) / OPEN_FOR))
    return { offset: 0, speed: 0, doors: d, phase: 'dwell', t }
  }
  t -= DWELL
  if (t < T_OUT) return { offset: -0.5 * ACC * t * t, speed: ACC * t, doors: 0, phase: 'departing', t }
  return { offset: 9999, speed: 0, doors: 0, phase: 'away', t: t - T_OUT }
}
const HOLD: Record<Exclude<Hold, 'auto'>, TrainState> = {
  stop: { offset: 0, speed: 0, doors: 1, phase: 'dwell', t: 8 },
  approach: { offset: 40, speed: 9, doors: 0, phase: 'arriving', t: 0 },
  clear: { offset: 9999, speed: 0, doors: 0, phase: 'away', t: 5 },
}

export class Trains {
  state: TrainState[] = []
  /** Seconds added to the shared clock per track; track 0 greets the visitor. */
  private phase = [CYCLE - 3, CYCLE * 0.42]
  constructor(
    public cars: THREE.Object3D[],
    private carLeaves: { dir: number; o: THREE.Object3D }[][],
    private gates: { side: number; dir: number; o: THREE.Object3D }[],
    public hold: Hold[] = ['auto', 'auto'],
  ) {}
  update(time: number) {
    this.state = [0, 1].map((i) => {
      const h = this.hold[i]
      return h === 'auto' ? evaluate(time + this.phase[i]) : HOLD[h]
    })
    this.state.forEach((s, i) => {
      // track 0 (x < 0) runs towards -z, track 1 (x > 0) towards +z
      const d = i ? 1 : -1,
        g = this.cars[i],
        z = -d * s.offset
      const visible = Math.abs(z) < 230
      g.visible = visible
      const sway = visible ? Math.sin(z * 0.21) * Math.min(1, s.speed / 9) * 0.006 : 0
      g.position.set((i ? TRACK : -TRACK) + sway, 0, visible ? z : 900)
      g.rotation.set(0, i ? Math.PI : 0, 0)
      for (const l of this.carLeaves[i]) l.o.position.z = l.dir * s.doors * TRAIN_LEAF_TRAVEL
      for (const l of this.gates)
        if (l.side > 0 === (i === 1))
          l.o.position.z = (l.side > 0 ? 1 : -1) * l.dir * ease(Math.max(0, s.doors * 1.04 - 0.02)) * LEAF_TRAVEL
      const u = trainU[i]
      u.nose.value = visible ? z + (d * TRAIN) / 2 : 9999
      u.head.value = visible ? 1 : 0
      u.cabin.value = visible ? 1 : 0
    })
  }
}
