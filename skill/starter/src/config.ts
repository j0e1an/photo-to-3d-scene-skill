// EDIT THIS FILE FIRST. Every shared number lives here, in metres. y = 0 is the main floor. The long axis of the scene must run along z.
import { Vector3 } from 'three'
import { MATCH } from './match' // the camera of the main photograph, written by npm run match

// Only a shorthand for the sample room. Do NOT move your room so that 0 is its middle: keep the metres of match.json and panel.json,
// and write its real edges into ENV.lo / ENV.hi, REFLECTORS and GRID.
export const ROOM = { x: 4, z: 5.5, h: 2.7 } // half width, half length, ceiling height
export const DOOR = { z: 0, w: 1.9, h: 2.1, travel: 0.93 } // automatic sliding door in the +x wall

/** Irradiance probe lattice. Must enclose every walkable volume plus one cell. Changing it requires a re-bake. */
export const GRID = { nx: 20, ny: 6, nz: 20, pitch: 0.6, origin: new Vector3(-4.2, -0.3, -5.7) }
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
export const LIGHT: LightConfig = { fine: [], sun: null, torch: false, adapt: false, hdr: false }

// Lighting groups. [day mood, night mood], linear RGB multipliers on each group's emission. 0 = switched off for real.
export type Fixture = 'main' | 'alt' | 'emergency' | 'sign' | 'ad' | 'exit' | 'sky'
export const LEVELS: Record<Fixture, [number[], number[]]> = {
  main: [
    [1, 1, 1],
    [0.2, 0.24, 0.265],
  ],
  alt: [
    [1, 1, 1],
    [0, 0, 0],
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
    [0.6, 0.6, 0.65],
  ],
}
// The FIRST mood is the normal, bright one, also for a place that is shown at night: a shop at 23:00 has all its lamps on.
export const MOODS = ['21:42', '00:38'] // label of each mood

/** Horizontal polished surfaces that get screen-space reflections. */
export const REFLECTORS = [{ y: 0, x0: -ROOM.x, x1: 6.6, z0: -ROOM.z, z1: ROOM.z }]
/** Where the reflection cube is captured (eye height, open floor) and the box its reflections are projected on. */
export const ENV = {
  pos: new Vector3(0.9, 1.6, 1.2),
  lo: new Vector3(-ROOM.x, 0, -ROOM.z),
  hi: new Vector3(ROOM.x, ROOM.h, ROOM.z),
}
/** The one real-time shadow light: stands in for the ceiling luminaires. `cut` = height above which nothing casts (must be below beams and lamps). */
export const KEY = { cut: 2.2, day: [0.44, 0.44, 0.42], night: [0.15, 0.16, 0.165] }
export const FOG = { day: [0.046, 0.047, 0.046, 0.0045], night: [0.011, 0.012, 0.0135, 0.0055] } // r, g, b, density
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
export const VIEWS: Record<string, View> = {
  hero: { name: 'Room', ...MATCH }, // always the first view. It may stand behind a wall, as photographers do: the picture is cut open there by itself
  door: { name: 'Door', pos: [-0.6, 1.6, 3.4], look: [4, 1.2, 0] },
}
export const VIEW_KEYS = Object.keys(VIEWS)
/** Fixed photographs taken by `npm run capture`: [file name, view, night]. Keep a day and a night shot from the same place. */
export const SHOTS: [string, string, boolean][] = [
  ['01-hero-day', 'hero', false],
  ['02-door', 'door', false],
  ['03-hero-night', 'hero', true],
]
