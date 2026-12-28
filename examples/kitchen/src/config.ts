// EDIT THIS FILE FIRST. Every shared number lives here, in metres. y = 0 is the main floor. The long axis of the scene must run along z.
import { Vector3 } from 'three'
import { PLAN, SUN, CAMERAS } from './room' // written by npm run room from room.json

/** Irradiance probe lattice: the room and half a metre around it. */
const PITCH = Math.max(0.35, Math.cbrt((2 * PLAN.x + 1) * (2 * PLAN.z + 1) * (PLAN.h + 0.6) / 6000)),
  cells = (m: number) => Math.ceil(m / PITCH) + 1
export const GRID = { nx: cells(2 * PLAN.x + 0.8), ny: cells(PLAN.h + 0.4), nz: cells(2 * PLAN.z + 0.8), pitch: PITCH, origin: new Vector3(-PLAN.x - 0.4, -0.2, -PLAN.z - 0.4) }
/** Skip lattice cells that are solid rock (return false) to save bake time in L-shaped or multi-storey scenes. */
export const bakeCell = (_x: number, _y: number, _z: number) => true

/**
 * Rooms that are drawn only while they can be seen. Build each one inside b.room('name', () => ...). A room is drawn when the visitor stands in its box
 * or in the box of a room listed in seenFrom. Anything built outside b.room() is always drawn. Leave this empty for one or two rooms.
 */
export const ROOMS: Record<string, { lo: [number, number, number]; hi: [number, number, number]; seenFrom: string[] }> = {}
/** Sound: seconds of echo in a place. The last box that contains the visitor counts. A small carpeted room 0.3, a shop 0.6, a tiled hall 2.3, a cathedral 6. */
export const ECHO: { seconds: number; lo?: [number, number, number]; hi?: [number, number, number] }[] = [{ seconds: 0.7 }]

/** Extra light. Everything here is off until you need it. Explained in references/light-and-water.md */
export interface LightConfig {
  /** Boxes with finer baked light, where many small things stand together (shelves, counters, bar). Pitch 0.15 to 0.25 m. */
  fine: { lo: [number, number, number]; hi: [number, number, number]; pitch: number }[]
  /** Daylight. path = [azimuth, height] in degrees; one entry = the sun stands still, 3 to 6 = it moves. azimuth 0 = -z, 90 = +x. evening: path has two entries, day and evening, and the mood (key T) chooses. */
  sun: null | { path: [number, number][]; strength?: number; sky?: number; seconds?: number; start?: number; evening?: boolean }
  /** Hand torch on key F, with one bounce of light. */
  torch: boolean
  /** The eye adapts: looking at bright windows darkens the picture. Use it with sun or torch. */
  adapt: boolean
  /** Brighter highlights on HDR displays (WebGPU browsers). No effect elsewhere. */
  hdr: boolean
}
/** The whole room once more with a light point every 10 to 15 cm: soft shadows in the corners and under things. */
const FP = Math.max(0.09, Math.cbrt(((2 * PLAN.x + 0.3) * (2 * PLAN.z + 0.3) * (PLAN.h + 0.3)) / 70000)),
  FINE = { lo: [-PLAN.x - 1.5 * FP, -1.5 * FP, -PLAN.z - 1.5 * FP], hi: [PLAN.x + 1.5 * FP, PLAN.h + 1.5 * FP, PLAN.z + 1.5 * FP], pitch: FP } as LightConfig['fine'][number]
export const LIGHT: LightConfig = { fine: [FINE], sun: SUN, torch: false, adapt: true, hdr: false }

// Lighting groups. [day mood, night mood], linear RGB multipliers on each group's emission. 0 = switched off for real.
export type Fixture = 'main' | 'alt' | 'emergency' | 'sign' | 'ad' | 'exit' | 'sky'
export const LEVELS: Record<Fixture, [number[], number[]]> = {
  main: [
    [1, 1, 1],
    [1, 1, 1],
  ],
  alt: [
    [0.7, 0.7, 0.7],
    [1, 1, 1],
  ],
  emergency: [
    [0.3, 0.3, 0.3],
    [8, 7.2, 6],
  ],
  sign: [
    [0.64, 0.64, 0.64],
    [0.55, 0.55, 0.55],
  ],
  ad: [
    [1, 1, 1],
    [0.42, 0.42, 0.44],
  ],
  exit: [
    [1, 1, 1],
    [1, 1, 1],
  ],
  // the surroundings from K.sky(), if you use them
  sky: [
    [1, 1, 1],
    [0.02, 0.028, 0.055],
  ],
}
// The FIRST mood is the normal, bright one, also for a place that is shown at night: a shop at 23:00 has all its lamps on.
export const MOODS = ['10:30', '20:30'] // label of each mood

/** Horizontal polished surfaces that get screen-space reflections. */
export const REFLECTORS = [{ y: 0, x0: -PLAN.x, x1: PLAN.x, z0: -PLAN.z, z1: PLAN.z }]
/** Where the reflection cube is captured (eye height, open floor) and the box its reflections are projected on. */
export const ENV = {
  pos: new Vector3(CAMERAS.middle[0], 1.5, CAMERAS.middle[1]),
  lo: new Vector3(-PLAN.x, 0, -PLAN.z),
  hi: new Vector3(PLAN.x, PLAN.h, PLAN.z),
}
/** The one real-time shadow light: stands in for the ceiling luminaires. `cut` = height above which nothing casts (must be below beams and lamps). */
export const KEY = { cut: 2.2, day: SUN ? [0, 0, 0] : [0.44, 0.44, 0.42], night: [0.2, 0.18, 0.15] }
export const FOG = { day: [0.046, 0.047, 0.046, 0.001], night: [0.011, 0.012, 0.0135, 0.001] } // r, g, b, density
/** The lens. blur = how large a point at the horizon becomes, as a part of the picture height (0 = everything sharp, 0.004 = natural, 0.012 = strong).
 *  focus = metres up to which all is sharp; farther things blur by themselves, more with distance. near: 0.004 would blur what is nearer than focus too (portrait). far = how far one can see, in metres (streets: 1500). */
export const LENS = { focus: 8, blur: 0, far: 260 }

/** Photographs that prints may use with cover(g, name, ...): public/photo/<name>.jpg */
export const PHOTOS = ['fuji', 'city']
export const FOOT_LANE = 0.9 // |x| of the line people walk along: polished there, duller elsewhere

/** pos = where the photographer stands (pos[1] = eye height above the floor), ref = number of the photograph in refs/ to compare with. */
export interface View {
  name: string
  pos: [number, number, number]
  look: [number, number, number]
  ref?: string
  /** Vertical angle of the lens for the photograph (default 54). Walking always uses 54. */
  fov?: number
  /** Lens moved up by this part of half the picture height, so that tall walls stay upright (npm run match measures it). */
  shift?: number
}
export const VIEWS: Record<string, View> = CAMERAS.views
export const VIEW_KEYS = Object.keys(VIEWS)
/** Fixed photographs taken by `npm run capture`: [file name, view, night]. Keep a day and a night shot from the same place. */
export const SHOTS: [string, string, boolean][] = [
  ['01-hero-day', 'hero', false],
  ['02-other-day', 'other', false],
  ['03-side-day', 'side', false],
  ['04-hero-evening', 'hero', true],
]
