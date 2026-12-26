// Every dimension is in metres. y = 0 is the platform finish level; -z is north.
import { uniform } from 'three/tsl'
import { Vector3 } from 'three'

export const EDGE = 4.25          // platform edge |x|
export const PSD_X = 3.98         // centreline of the platform screen doors
export const TRACK = 5.73         // track centreline |x|
export const WALL = 8.25          // face of the tiled outer wall
export const HALF = 55.5          // station box half length (headwall face)
export const TUNNEL_END = 130
export const SLAB = 4.5           // soffit of the ceiling slab (inside a coffer)
export const RIB = 3.98           // soffit of ordinary ribs
export const GIRDER = 3.86        // soffit of the 8 m girders
export const RAIL_TOP = -1.1
export const BED = -1.36
export const BAY = 4              // coffer pitch
export const COLUMNS = [-48, -40, -32, -24, -16, 8, 16, 24, 32, 40, 48]

// Vertical circulation: starts on the platform at z = 0 and climbs north (-z).
export const RISERS = 33
export const RISE = 0.16
export const TREAD = 0.36
export const B1F = RISERS * RISE  // 5.28 m
export const LANDING_AT = 17      // riser index after which the landing begins
export const LANDING_LEN = 1.3
export const STAIR_END = -((RISERS - 1) * TREAD + LANDING_LEN)
export const OPEN = { x0: -2.02, x1: 2.02, z0: STAIR_END, z1: -0.9 }
export const STAIR = { x0: -1.86, x1: 0.12 }
export const ESC = { x: 1.06, half: 0.5, z0: -0.9, slope: Math.tan(Math.PI / 6) }
export const HALL = { x: 7.2, z0: -26, z1: 1.6, h: 2.95 }

export const CAR = 18
export const CARS = 6
export const TRAIN = CAR * CARS
export const DOOR_PITCH = 6

// Irradiance probe lattice (platform cavern, track troughs, stairwell and concourse).
export const GRID = { nx: 28, ny: 17, nz: 191, pitch: 0.6, origin: new Vector3(-8.1, -1.25, -57) }

export type Fixture = 'main' | 'alt' | 'hall' | 'emergency' | 'sodium' | 'ad' | 'led' | 'sign' | 'vend' | 'exit' | 'cab'
// Output of each lighting group: [21:42 active service, 00:38 power-save], linear RGB multipliers.
export const LEVELS: Record<Fixture, [number[], number[]]> = {
  main:      [[1, 1, 1],            [0.17, 0.205, 0.225]],
  alt:       [[1, 1, 1],            [0, 0, 0]],
  hall:      [[1, 1, 1],            [0.62, 0.58, 0.52]],
  emergency: [[0.3, 0.3, 0.3],      [9.5, 8.6, 7.2]],
  sodium:    [[0.9, 0.9, 0.9],      [3.6, 3.4, 3.2]],
  ad:        [[1, 1, 1],            [0.42, 0.42, 0.44]],
  led:       [[1, 1, 1],            [0.85, 0.85, 0.85]],
  sign:      [[0.64, 0.64, 0.64],   [0.55, 0.55, 0.55]],
  vend:      [[1, 1, 1],            [0.8, 0.8, 0.8]],
  exit:      [[1, 1, 1],            [1, 1, 1]],
  cab:       [[1, 1, 1],            [1, 1, 1]],
}

export const nightMix = uniform(0)
export const timeU = uniform(0)
// Two trains: nose position along z, head/tail lamp level, saloon light level.
export const trainU = [0, 1].map(() => ({ nose: uniform(9999), head: uniform(0), cabin: uniform(0) }))

export interface View { name: string; pos: [number, number, number]; look: [number, number, number]; fov?: number }
export const VIEWS: Record<string, View> = {
  hero:     { name: 'Platform',         pos: [2.55, 1.6, 20.5],  look: [0.15, 1.72, 0] },
  tunnel:   { name: 'Train & tunnel',   pos: [-2.0, 1.6, -37],   look: [-4.6, 1.35, -52] },
  stairs:   { name: 'Escalator & B1F',  pos: [-0.75, 1.6, 6.7],  look: [0.12, 2.5, -4] },
  vending:  { name: 'Vending machines', pos: [2.15, 1.5, 15.2],  look: [-0.5, 1.12, 12.1] },
  overview: { name: 'Symmetry',         pos: [0, 2.05, 47.35],   look: [0, 1.72, 0] },
  concourse:{ name: 'B1F concourse',    pos: [-3.6, B1F + 1.6, -1], look: [0.6, B1F + 1.2, -20] },
}
export const VIEW_KEYS = ['hero', 'tunnel', 'stairs', 'vending', 'overview']

export function rng(seed: number) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
