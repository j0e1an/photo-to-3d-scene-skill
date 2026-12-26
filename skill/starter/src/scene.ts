// THE SCENE. Replace the contents of this file (split it into modules once it passes ~300 lines); leave src/engine alone.
// main.ts, the baker and the walker need exactly these exports: Obstacle, Moving, buildStatic, buildMoving, animate, floorAt.
import * as THREE from 'three'
import { BAY, COLUMNS, DOOR, ROOM, type Fixture } from './config'
import { Builder, S, poly, print, roundRect, type Surf } from './engine/kit'
import { P } from './engine/art' // always P.x(), never prints.x(): P caches, so repeated signs share one atlas slot

/** Box the visitor cannot walk through. y = its floor level (default 0). */
export interface Obstacle { x0: number; x1: number; z0: number; z1: number; y?: number }
/** Geometry that moves at run time. bake: include it, in its rest pose, when light is baked. */
export interface Moving { name: string; b: Builder; bake: boolean }

const { x: W, z: L, soffit: H, beam: BEAM } = ROOM, Q = Math.PI / 2

// ---------------------------------------------------------------- palette: photographed values, never pure white/black/primaries
const M = {
  floor: S(0xb7b3a8, 0.3, 0, { kind: 'floor' }),
  tactile: S(0xd6a126, 0.62, 0, { kind: 'tactile' }),
  tile: S(0xdedbd0, 0.22, 0, { kind: 'walltile' }), tileBand: S(0x3f6a6e, 0.24, 0, { kind: 'walltile' }),
  ceiling: S(0xdad9d2, 0.85, 0, { kind: 'concrete' }), concrete: S(0x8f8b81, 0.88, 0, { kind: 'concrete' }),
  enamel: S(0xd6d8d1, 0.34), white: S(0xcfd0ca, 0.42), rubber: S(0x1b2122, 0.72), dark: S(0x2b3134, 0.55),
  steel: S(0xb4b6b4, 0.3, 0.88), steelDark: S(0x6c6e6d, 0.42, 0.82), duct: S(0xa9aca8, 0.42, 0.75), pipe: S(0x9c3226, 0.42), cable: S(0x24282a, 0.66),
  brushed: S(0xc6c7c4, 0.34, 0.86, { kind: 'brushed' }),
  glass: S(0x9fb2ad, 0.05, 0, { kind: 'glass', opacity: 0.1 }),
}
/** Emissive surface. nee = true when the same lamp is ALSO registered with b.light(): do that for every lamp, however small. */
const glow = (color: number, gain: number, fixture: Fixture, nee = false): Surf => S(color, 0.5, 0, { gain, fixture, nee })

export function buildStatic() {
  const b = new Builder(), solid: Obstacle[] = []
  shell(b); ceiling(b); luminaires(b); columns(b, solid); services(b); vestibule(b); furniture(b, solid); signs(b)
  return { b, solid }
}

// ---------------------------------------------------------------- architecture
function shell(b: Builder) {
  b.span(M.floor, -W, W, -0.05, 0, -L, L, 0)
  const wall = (x0: number, x1: number, z0: number, z1: number, y0 = 0) => { // tile, coloured band, tile, painted top
    b.span(M.tile, x0, x1, y0, 2.4, z0, z1, 0); b.span(M.tileBand, x0, x1, 2.4, 2.6, z0, z1, 0); b.span(M.ceiling, x0, x1, 2.6, H + 0.1, z0, z1, 0)
    if (y0 === 0) b.span(M.rubber, x0 - 0.012, x1 + 0.012, 0, 0.1, z0 - 0.012, z1 + 0.012, 0.004) // skirting
  }
  wall(-W - 0.2, -W, -L, L); wall(-W - 0.2, W + 0.2, -L - 0.2, -L); wall(-W - 0.2, W + 0.2, L, L + 0.2)
  // the +x wall has a REAL opening for the door: two lengths plus a head piece, never a door picture on a solid wall
  const d = DOOR.w / 2
  wall(W, W + 0.2, -L, DOOR.z - d); wall(W, W + 0.2, DOOR.z + d, L); wall(W, W + 0.2, DOOR.z - d, DOOR.z + d, DOOR.h)
  for (const s of [-1, 1]) b.span(M.steel, W - 0.02, W + 0.22, 0, DOOR.h, DOOR.z + s * d - 0.03, DOOR.z + s * d + 0.03, 0.004)
  b.span(M.brushed, W - 0.09, W + 0.02, DOOR.h, DOOR.h + 0.16, DOOR.z - 2 * d, DOOR.z + 2 * d, 0.006) // sliding gear cover
  // guiding path to the door, lifted 1.2 mm so it never z-fights with the floor
  b.span(M.tactile, 0.6, W - 0.6, -0.02, 0.0012, DOOR.z - 0.15, DOOR.z + 0.15, 0)
}

function ceiling(b: Builder) {
  b.span(M.ceiling, -W - 0.2, W + 0.2, H, H + 0.25, -L - 0.2, L + 0.2, 0)
  for (let z = -L + BAY; z < L; z += BAY) b.span(M.ceiling, -W, W, BEAM, H + 0.02, z - 0.17, z + 0.17, 0.02) // cross beams give the light something to model
  for (const x of [-W + 0.2, 0, W - 0.2]) b.span(M.ceiling, x - 0.2, x + 0.2, BEAM + 0.012, H + 0.02, -L, L, 0.02) // 12 mm off the cross beams: coplanar faces flicker
}

function luminaires(b: Builder) {
  let n = 0
  for (let i = 0; i < (2 * L) / BAY; i++) {
    const z = -L + (i + 0.5) * BAY, f: Fixture = i & 1 ? 'alt' : 'main', y = BEAM + 0.02 // every second bay is really switched off at night
    for (const x of [-2.4, 2.4]) {
      b.span(M.white, x - 0.17, x + 0.17, y + 0.09, y + 0.11, z - 1.5, z + 1.5, 0.002)
      b.span(S(0xdcdcd6, 0.4, 0, { gain: 1.15, fixture: f, nee: true }), x - 0.135, x + 0.135, y + 0.082, y + 0.09, z - 1.48, z + 1.48, 0) // lit reflector
      for (const s of [-1, 1]) { b.span(M.white, x + s * 0.17 - 0.006, x + s * 0.17 + 0.006, y - 0.03, y + 0.11, z - 1.5, z + 1.5, 0.002); b.rod(M.steelDark, [x, y + 0.1, z + s], [x, H, z + s], 0.005, 5) }
      for (const dx of [-0.062, 0.062]) for (const k of [-0.72, 0.72]) { // exposed tubes with sockets; about one in twelve is ageing
        const weak = n++ % 12 === 7, c = z + k
        b.rod(glow(weak ? 0xffe9d2 : 0xfffaf0, weak ? 6.5 : 15 - (n % 5) * 0.5, f, true), [x + dx, y + 0.03, c - 0.66], [x + dx, y + 0.03, c + 0.66], 0.0105, 10, 0.0105, true)
        for (const e of [-1, 1]) b.span(M.white, x + dx - 0.013, x + dx + 0.013, y + 0.005, y + 0.09, c + e * 0.672 - 0.008, c + e * 0.672 + 0.008, 0.002)
      }
      // what the baker samples: centre, half-extent vectors, facing, radiance. Sits just below the visible lamp.
      b.light([x, y - 0.034, z], [0.15, 0, 0], [0, 0, 1.46], [0, -1, 0], [15.5, 15.5, 14.8], f)
    }
  }
  for (const z of [-10, -2, 6, 14]) { // battery-backed amber lamps: dim by day, dominant at night
    const y = BEAM + 0.012
    b.rod(M.white, [0, y, z], [0, y - 0.03, z], 0.1, 24); b.rod(glow(0xffb765, 9, 'emergency', true), [0, y - 0.03, z], [0, y - 0.055, z], 0.08, 24, 0.06)
    b.light([0, y - 0.06, z], [0.075, 0, 0], [0, 0, 0.075], [0, -1, 0], [62, 36, 14], 'emergency')
  }
}

function columns(b: Builder, solid: Obstacle[]) {
  // extruded rounded square standing on the floor
  const up = (s: Surf, size: number, y0: number, y1: number, r = 0.05) => b.geo(s, new THREE.ExtrudeGeometry(roundRect(size, size, r), { depth: y1 - y0, bevelEnabled: false, curveSegments: 5 }), new THREE.Matrix4().makeRotationX(-Q).setPosition(0, y0, 0))
  for (const z of COLUMNS) b.at(0, 0, z, 0, () => {
    up(M.dark, 0.54, 0, BEAM + 0.05); up(M.rubber, 0.6, 0, 0.14); up(M.steel, 0.585, 0.146, 0.162)
    up(M.enamel, 0.56, 0.168, 1.2); up(M.enamel, 0.56, 1.206, 2.4); up(S(0x3f6a6e, 0.34), 0.562, 2.4, 2.58); up(M.enamel, 0.56, 2.586, BEAM - 0.08); up(M.ceiling, 0.7, BEAM - 0.08, BEAM + 0.05)
    b.box(M.steelDark, 0, 0.006, 0, 0.8, 0.012, 0.8, 0.003) // base plate and anchor bolts
    for (const i of [-1, 1]) for (const j of [-1, 1]) { b.bolt(M.steel, i * 0.35, 0.012, j * 0.35, 0.016, 0.013); b.rod(M.steelDark, [i * 0.35, 0.02, j * 0.35], [i * 0.35, 0.042, j * 0.35], 0.008, 8) }
    for (const x of [-0.1, -0.03]) { b.rod(M.duct, [x, 0.3, -0.297], [x, BEAM, -0.297], 0.012, 8); for (const y of [0.5, 1.5, 2.5]) b.box(M.steelDark, x, y, -0.296, 0.05, 0.02, 0.034, 0.002) } // clamped conduits
    solid.push({ x0: -0.3, x1: 0.3, z0: z - 0.3, z1: z + 0.3 })
  })
}

function services(b: Builder) {
  const x = -3.9, y = BEAM - 0.2
  b.span(M.duct, x - 0.3, x + 0.3, y - 0.17, y + 0.17, -L + 0.3, L - 0.3, 0.006)
  for (let z = -L + 1; z < L; z += 1.5) { b.span(M.steelDark, x - 0.325, x + 0.325, y - 0.195, y - 0.17, z - 0.02, z + 0.02, 0.002); for (const s of [-1, 1]) b.rod(M.steelDark, [x + s * 0.315, y - 0.18, z], [x + s * 0.315, H, z], 0.005, 5) }
  b.rod(M.pipe, [3.7, BEAM - 0.1, -L], [3.7, BEAM - 0.1, L], 0.035, 12)
  for (let z = -L + 2; z < L; z += BAY) { b.rod(M.steelDark, [3.7, BEAM - 0.07, z], [3.7, H, z], 0.006, 5); b.box(M.steelDark, 3.7, BEAM - 0.1, z, 0.085, 0.085, 0.03, 0.004) }
  const pts: number[][] = []; for (let z = -L + 0.2; z < L; z += 1) pts.push([-3.3 + b.rand() * 0.02, BEAM - 0.12 - (Math.round(z) & 1 ? 0.05 + b.rand() * 0.03 : 0), z]) // cables sag between supports
  b.tube(M.cable, pts, 0.014, pts.length * 3, 6)
}

/** The opening leads somewhere: a small, warmer lit lobby. Never stop a door or stair at a black wall. */
function vestibule(b: Builder) {
  const x0 = W + 0.2, x1 = 7.8, z = 1.8, h = 2.6, lin = S(0xd9d5ca, 0.6)
  b.span(M.floor, W, x1, -0.05, 0, -z, z, 0); b.span(lin, x0, x1, h, h + 0.1, -z, z, 0)
  b.span(M.tile, x1, x1 + 0.15, 0, h, -z, z, 0); for (const s of [-1, 1]) b.span(M.tile, x0, x1, 0, h, s > 0 ? z : -z - 0.15, s > 0 ? z + 0.15 : -z, 0)
  b.box(M.white, 6.5, h - 0.01, 0, 1.24, 0.02, 1.24, 0.004); b.panel(glow(0xfff0da, 8.5, 'main', true), 6.5, h - 0.021, 0, 1.16, 1.16, 0, Q)
  b.light([6.5, h - 0.03, 0], [0.58, 0, 0], [0, 0, 0.58], [0, -1, 0], [10.5, 9.5, 7.9], 'main')
  b.box(M.dark, x1 - 0.03, 1.45, 0, 0.05, 1.1, 1.5, 0.006); b.panel(print(P.poster('city'), 0.25, 0.85, 'ad'), x1 - 0.056, 1.45, 0, 1.4, 1.0, -Q)
}

// ---------------------------------------------------------------- things people use
function furniture(b: Builder, solid: Obstacle[]) {
  // bench: one curved side profile extruded across each seat, on a steel frame that touches the floor
  const seat = poly([[-0.02, 0.8], [0.015, 0.8], [0.05, 0.6], [0.09, 0.47], [0.16, 0.425], [0.3, 0.42], [0.42, 0.44], [0.455, 0.43], [0.45, 0.41], [0.3, 0.392], [0.15, 0.396], [0.066, 0.45], [0.02, 0.59]])
  for (const z of [1.6, 9.6]) b.at(-W + 0.16, 0, z, Q, () => {
    b.box(M.steelDark, 0, 0.35, 0.2, 2.0, 0.06, 0.06, 0.006)
    for (const x of [-0.7, 0.7]) { b.span(M.steelDark, x - 0.03, x + 0.03, 0.02, 0.33, 0.17, 0.23, 0.006); b.box(M.steelDark, x, 0.012, 0.21, 0.1, 0.024, 0.42, 0.006); for (const q of [-0.16, 0.16]) b.bolt(M.steel, x, 0.024, 0.21 + q, 0.011, 0.008) }
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.52; b.profileZY(S([0x4a6470, 0x4f6872, 0x486069, 0x7a3a34][i], 0.4), seat, x - 0.225, x + 0.225, 0.006); b.box(M.steelDark, x, 0.385, 0.2, 0.2, 0.03, 0.16, 0.004) }
    solid.push({ x0: -W, x1: -W + 0.7, z0: z - 1.1, z1: z + 1.1 })
  })
  // litter bins: three seeds of wear, so neighbours are never clones
  for (const [i, c] of [0x4f8f63, 0x3f7f9f].entries()) b.at(-W + 0.3, 0, 4.4 + i * 0.52, Q, () => {
    b.box(M.white, 0, 0.44, 0, 0.48, 0.82, 0.44, 0.012); b.box(M.rubber, 0, 0.025, 0, 0.44, 0.05, 0.4, 0.004); b.box(S(c, 0.4), 0, 0.88, 0, 0.5, 0.07, 0.46, 0.02)
    b.panel(print(P.cabinet('#c9cac4', i), 0.4), 0, 0.44, 0.2205, 0.44, 0.78); b.disc(M.rubber, 0, 0.62, 0.2215, 0.085); b.geo(M.steelDark, new THREE.TorusGeometry(0.088, 0.008, 8, 36), new THREE.Matrix4().setPosition(0, 0.62, 0.222))
    solid.push({ x0: -W, x1: -W + 0.55, z0: 4.1 + i * 0.52, z1: 4.7 + i * 0.52 })
  })
}

function signs(b: Builder) {
  // hung sign: case, two printed faces (the back is ROTATED, never mirrored), rods up to the slab
  for (const z of [5.6, -6]) {
    const y = 2.72, w = 2.2, h = 0.46
    b.box(M.steelDark, 0.9, y, z, w + 0.03, h + 0.03, 0.12, 0.008)
    b.panel(print(P.hangingSign('right'), 0.28, 0.92, 'sign'), 0.9, y, z + 0.0615, w, h); b.panel(print(P.hangingSign('left'), 0.28, 0.92, 'sign'), 0.9, y, z - 0.0615, w, h, Math.PI)
    for (const e of [-1, 1]) b.rod(M.steelDark, [0.9 + e * 0.8, y + h / 2, z], [0.9 + e * 0.8, H, z], 0.013, 10)
  }
  // backlit posters in steel cases on both walls
  for (const [s, z, k] of [[-1, -3, 'fuji'], [-1, -9, 'city'], [1, 5.4, 'fuji'], [1, -6, 'city']] as const) {
    b.box(M.steelDark, s * (W - 0.035), 1.5, z, 0.07, 1.16, 1.62, 0.006)
    b.panel(print(P.poster(k), 0.22, 0.85, 'ad'), s * (W - 0.0715), 1.5, z, 1.5, 1.05, -s * Q)
  }
  b.box(M.white, W - 0.05, DOOR.h + 0.4, DOOR.z, 0.08, 0.2, 0.54, 0.006); b.panel(print(P.exitLamp(), 0.3, 1.5, 'exit'), W - 0.0915, DOOR.h + 0.4, DOOR.z, 0.5, 0.17, -Q)
}

// ---------------------------------------------------------------- moving parts
export function buildMoving(): Moving[] {
  return [-1, 1].map(s => {
    const b = new Builder(), w = DOOR.travel + 0.03, c = (s * w) / 2, h = DOOR.h - 0.03, x = W + 0.1
    for (const e of [-1, 1]) b.box(M.steel, x, h / 2 + 0.01, c + e * (w / 2 - 0.025), 0.04, h, 0.05, 0.003)
    b.box(M.steel, x, h - 0.02, c, 0.04, 0.06, w, 0.003); b.box(M.steel, x, 0.07, c, 0.04, 0.12, w, 0.003); b.box(M.glass, x, h / 2, c, 0.01, h - 0.16, w - 0.1, 0)
    b.box(S(0xe0dfd8, 0.5), x - 0.007, 1.25, c, 0.002, 0.05, w - 0.12, 0) // safety stripe: people must see the glass
    return { name: s < 0 ? 'doorA' : 'doorB', b, bake: true }
  })
}

const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10) }
let open = 0
/** Called every frame. `held` is true for captures: use a fixed pose. Returns the name of a sound event, or null. */
export function animate(_t: number, dt: number, parts: Record<string, THREE.Object3D>, eye: THREE.Vector3, held: boolean): 'chime' | null {
  const near = Math.hypot(eye.x - W, eye.z - DOOR.z) < 2.6, was = open
  open = held ? 0.8 : Math.min(1, Math.max(0, open + (near ? dt : -dt) / 1.1))
  parts.doorA.position.z = -ease(open) * DOOR.travel; parts.doorB.position.z = ease(open) * DOOR.travel
  return was === 0 && open > 0 && !held ? 'chime' : null
}
export const doorOpen = () => open

/** Floor height at (x, z) for someone whose feet are at height y, or null where there is no floor. Return stair and ramp heights here. */
export function floorAt(x: number, z: number, _y: number): number | null {
  if (Math.abs(x) <= W && Math.abs(z) <= L) return 0
  if (x > W - 0.1 && x < W + 0.3 && Math.abs(z - DOOR.z) < DOOR.w / 2 - 0.03) return open > 0.6 ? 0 : null
  if (x >= W + 0.2 && x <= 7.8 && Math.abs(z) <= 1.8) return 0
  return null
}
