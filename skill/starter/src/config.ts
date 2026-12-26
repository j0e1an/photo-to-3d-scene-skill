// EDIT THIS FILE FIRST. Every shared number lives here, in metres. y = 0 is the main floor. The long axis of the scene must run along z.
import { Vector3 } from 'three'

export const ROOM = { x: 5, z: 16, soffit: 3.6, beam: 3.2 } // half width, half length, ceiling slab underside, beam underside
export const BAY = 4                                        // ceiling beam pitch; one luminaire per bay
export const COLUMNS = [-12, -4, 4, 12]                     // column centres along z
export const DOOR = { z: 0, w: 1.9, h: 2.15, travel: 0.93 } // automatic sliding door in the +x wall

/** Irradiance probe lattice. Must enclose every walkable volume plus one cell. Changing it requires a re-bake. */
export const GRID = { nx: 23, ny: 8, nz: 55, pitch: 0.6, origin: new Vector3(-5.1, -0.35, -16.2) }
/** Skip lattice cells that are solid rock (return false) to save bake time in L-shaped or multi-storey scenes. */
export const bakeCell = (_x: number, _y: number, _z: number) => true

// Lighting groups. [day mood, night mood], linear RGB multipliers on each group's emission. 0 = switched off for real.
export type Fixture = 'main' | 'alt' | 'emergency' | 'sign' | 'ad' | 'exit'
export const LEVELS: Record<Fixture, [number[], number[]]> = {
  main:      [[1, 1, 1],          [0.2, 0.24, 0.265]],
  alt:       [[1, 1, 1],          [0, 0, 0]],
  emergency: [[0.3, 0.3, 0.3],    [8, 7.2, 6]],
  sign:      [[0.64, 0.64, 0.64], [0.55, 0.55, 0.55]],
  ad:        [[1, 1, 1],          [0.42, 0.42, 0.44]],
  exit:      [[1, 1, 1],          [1, 1, 1]],
}
export const MOODS = ['21:42', '00:38'] // label of each mood

/** Horizontal polished surfaces that get screen-space reflections. */
export const REFLECTORS = [{ y: 0, x0: -ROOM.x, x1: 7.8, z0: -ROOM.z, z1: ROOM.z }]
/** Where the reflection cube is captured (eye height, open floor) and the box its reflections are projected on. */
export const ENV = { pos: new Vector3(1.8, 1.7, 5), lo: new Vector3(-ROOM.x, 0, -ROOM.z), hi: new Vector3(ROOM.x, ROOM.soffit, ROOM.z) }
/** The one real-time shadow light: stands in for the ceiling luminaires. `cut` = height above which nothing casts (must be below beams and lamps). */
export const KEY = { cut: 3.0, day: [0.44, 0.44, 0.42], night: [0.15, 0.16, 0.165] }
export const FOG = { day: [0.046, 0.047, 0.046, 0.0045], night: [0.011, 0.012, 0.0135, 0.0055] } // r, g, b, density
export const FOOT_LANE = 2.0 // |x| of the line people walk along: polished there, duller elsewhere

export interface View { name: string; pos: [number, number, number]; look: [number, number, number] }
export const VIEWS: Record<string, View> = {
  hero:   { name: 'Hall',     pos: [2.3, 1.6, 10.9],  look: [-0.3, 1.5, -2] },
  door:   { name: 'Door',     pos: [1.2, 1.6, 4.6],   look: [5, 1.25, 0] },
  bench:  { name: 'Bench',    pos: [-1.5, 1.45, 5.4], look: [-4.8, 0.8, 1.6] },
  wide:   { name: 'Symmetry', pos: [0, 2.0, 15.2],    look: [0, 1.6, 0] },
}
export const VIEW_KEYS = Object.keys(VIEWS)
/** Fixed photographs taken by `npm run capture`: [file name, view, night]. Keep a day and a night shot from the same place. */
export const SHOTS: [string, string, boolean][] = [['01-hero-day', 'hero', false], ['02-door', 'door', false], ['03-bench', 'bench', false], ['04-hero-night', 'hero', true], ['05-wide', 'wide', false]]
