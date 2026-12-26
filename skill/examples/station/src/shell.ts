// The station box: platform, track troughs, tiled outer walls, coffered ceiling, luminaires, tunnels.
import * as THREE from 'three'
import {
  BAY,
  BED,
  COLUMNS,
  EDGE,
  GIRDER,
  HALF,
  OPEN,
  RAIL_TOP,
  RIB,
  SLAB,
  TRACK,
  TUNNEL_END,
  WALL,
  B1F,
  type Fixture,
} from './config'
import { Builder, S, poly, print, roundRect, type Surf } from './kit'
import { P } from './art'

export const M = {
  floor: S(0xb7b3a8, 0.3, 0, { kind: 'floor' }),
  floorEdge: S(0x8f8d86, 0.45, 0, { kind: 'floor' }),
  tactile: S(0xd6a126, 0.62, 0, { kind: 'tactile' }),
  tile: S(0xdedbd0, 0.22, 0, { kind: 'walltile' }),
  tileRed: S(0xb9382a, 0.24, 0, { kind: 'walltile' }),
  ceiling: S(0xdad9d2, 0.85, 0, { kind: 'concrete' }),
  concrete: S(0x8f8b81, 0.88, 0, { kind: 'concrete' }),
  tunnel: S(0x5a5650, 0.92, 0, { kind: 'concrete' }),
  bed: S(0x5f5b54, 0.85, 0, { kind: 'bed' }),
  enamel: S(0xd6d8d1, 0.34),
  enamelRed: S(0xb9382a, 0.34),
  white: S(0xcfd0ca, 0.42),
  rubber: S(0x1b2122, 0.72),
  dark: S(0x2b3134, 0.55),
  grey: S(0x7c8080, 0.5),
  duct: S(0xa9aca8, 0.42, 0.75),
  steel: S(0xb4b6b4, 0.3, 0.88),
  steelDark: S(0x6c6e6d, 0.42, 0.82),
  rail: S(0x9a958d, 0.24, 0.9),
  rust: S(0x5a4033, 0.86),
  cable: S(0x24282a, 0.66),
  yellow: S(0xcf9c24, 0.5),
  brushed: S(0xc6c7c4, 0.34, 0.86, { kind: 'brushed' }),
  glass: S(0x9fb2ad, 0.05, 0, { kind: 'glass', opacity: 0.1 }),
  glassDark: S(0x27322f, 0.05, 0, { kind: 'glass', opacity: 0.34 }),
}
export const glow = (color: number, gain: number, fixture: Fixture, nee = false): Surf => S(color, 0.5, 0, { gain, fixture, nee })

const inOpening = (z: number, pad = 0) => z > OPEN.z0 - pad && z < OPEN.z1 + pad

export function buildShell(b: Builder) {
  platform(b)
  tracks(b)
  walls(b)
  ceiling(b)
  luminaires(b)
  columns(b)
  services(b)
  for (const e of [1, -1]) headwall(b, e)
  tunnels(b)
}

function platform(b: Builder) {
  const L = HALF
  b.span(M.floor, -3.29, 3.29, -0.05, 0, -L, L, 0)
  for (const s of [-1, 1]) {
    const X = (a: number, c: number) => [Math.min(s * a, s * c), Math.max(s * a, s * c)] as const
    b.span(M.tactile, ...X(3.29, 3.59), -0.05, 0.0012, -L, L, 0)
    b.span(M.floorEdge, ...X(3.59, 4.15), -0.05, 0, -L, L, 0)
    b.span(M.rubber, ...X(4.15, EDGE), -0.06, 0.003, -L, L, 0.006)
    b.span(M.concrete, ...X(3.3, EDGE - 0.02), -0.3, -0.05, -L, L, 0.004)
    b.span(M.concrete, ...X(3.3, 3.62), BED - 0.1, -0.3, -L, L, 0)
    for (let z = -L + 1; z < L; z += 3) b.span(M.concrete, ...X(3.6, 3.95), BED - 0.1, -0.3, z - 0.14, z + 0.14, 0)
    b.span(M.yellow, ...X(EDGE - 0.022, EDGE - 0.018), -0.17, -0.1, -L, L, 0)
    // conduit run under the coping
    for (const [dy, r] of [
      [-0.42, 0.03],
      [-0.52, 0.022],
      [-0.6, 0.022],
    ])
      b.rod(M.cable, [s * 3.68, dy, -L], [s * 3.68, dy, L], r, 6)
  }
}

export const railShape = () =>
  poly([
    [-0.068, 0],
    [0.068, 0],
    [0.068, 0.012],
    [0.012, 0.03],
    [0.009, 0.115],
    [0.034, 0.126],
    [0.034, 0.152],
    [0.027, 0.16],
    [-0.027, 0.16],
    [-0.034, 0.152],
    [-0.034, 0.126],
    [-0.009, 0.115],
    [-0.012, 0.03],
    [-0.068, 0.012],
  ])

function tracks(b: Builder) {
  const T = TUNNEL_END
  for (const s of [-1, 1]) {
    const x = s * TRACK,
      X = (a: number, c: number) => [Math.min(s * a, s * c), Math.max(s * a, s * c)] as const
    // slab track with a central drain
    b.span(M.bed, ...X(3.3, TRACK - 0.3), BED - 0.2, BED, -T, T, 0)
    b.span(M.bed, ...X(TRACK + 0.3, WALL + 0.2), BED - 0.2, BED, -T, T, 0)
    b.span(M.bed, x - 0.3, x + 0.3, BED - 0.24, BED - 0.12, -T, T, 0)
    for (const k of [-1, 1]) {
      const rx = x + k * 0.7525
      b.at(rx, RAIL_TOP - 0.16, 0, 0, () => b.profileXY(M.rust, railShape(), -T, T, 1))
      b.span(M.rail, rx - 0.0275, rx + 0.0275, RAIL_TOP - 0.004, RAIL_TOP + 0.0008, -T, T, 0) // wheel-polished running band
      for (let z = -78; z < 78; z += 0.75) {
        b.span(M.concrete, rx - 0.24, rx + 0.24, BED - 0.01, RAIL_TOP - 0.175, z - 0.13, z + 0.13, 0)
        b.span(M.rubber, rx - 0.1, rx + 0.1, RAIL_TOP - 0.175, RAIL_TOP - 0.158, z - 0.09, z + 0.09, 0)
        for (const q of [-1, 1]) {
          b.span(M.rust, rx + q * 0.1 - 0.035, rx + q * 0.1 + 0.035, RAIL_TOP - 0.175, RAIL_TOP - 0.125, z - 0.04, z + 0.04, 0)
          if (Math.abs(z) < 56) b.bolt(M.steelDark, rx + q * 0.1, RAIL_TOP - 0.125, z, 0.017, 0.03)
        }
      }
    }
    // third rail with protective cover on the wall side
    const tx = s * (TRACK + 1.46)
    b.span(M.steelDark, tx - 0.04, tx + 0.04, -1.02, -0.92, -T, T, 0)
    b.span(S(0x9c8a5c, 0.7), tx - 0.1, tx + 0.1, -0.85, -0.82, -T, T, 0)
    b.span(S(0x9c8a5c, 0.7), ...X(TRACK + 1.55, TRACK + 1.58), -1.0, -0.82, -T, T, 0)
    for (let z = -78; z < 78; z += 3) {
      b.span(S(0x6a3a2a, 0.35), tx - 0.05, tx + 0.05, BED, -1.02, z - 0.05, z + 0.05)
      b.span(M.steelDark, tx + s * 0.1 - 0.02, tx + s * 0.1 + 0.02, BED, -0.83, z - 0.03, z + 0.03, 0)
    }
    // ATC loop cable and drain grates
    b.rod(M.cable, [x + 0.42, BED + 0.014, -80], [x + 0.42, BED + 0.014, 80], 0.014, 5)
    b.rod(M.cable, [x - 0.42, BED + 0.014, -80], [x - 0.42, BED + 0.014, 80], 0.014, 5)
  }
}

function walls(b: Builder) {
  for (const s of [-1, 1]) {
    const X = (a: number, c: number) => [Math.min(s * a, s * c), Math.max(s * a, s * c)] as const
    b.span(M.concrete, ...X(WALL + 0.015, WALL + 0.4), BED - 0.2, -0.12, -HALF, HALF, 0)
    b.span(M.tile, ...X(WALL, WALL + 0.4), -0.12, 2.6, -HALF, HALF, 0)
    b.span(M.tileRed, ...X(WALL - 0.004, WALL + 0.4), 2.6, 2.86, -HALF, HALF, 0)
    b.span(M.tile, ...X(WALL, WALL + 0.4), 2.86, 3.62, -HALF, HALF, 0)
    b.span(M.ceiling, ...X(WALL - 0.02, WALL + 0.4), 3.62, SLAB + 0.1, -HALF, HALF, 0)
    b.span(M.steelDark, ...X(WALL - 0.02, WALL + 0.02), -0.15, -0.11, -HALF, HALF, 0.004)
    for (let z = -48; z <= 48; z += 8) b.span(M.concrete, ...X(WALL - 0.13, WALL + 0.1), BED, 3.86, z - 0.24, z + 0.24, 0.012)
    // trackside cable racks: loops sag between brackets
    for (let z = -HALF + 0.5; z < HALF; z += 2) {
      b.span(M.steelDark, ...X(WALL - 0.2, WALL + 0.02), -0.98, -0.95, z - 0.02, z + 0.02, 0)
      b.span(M.steelDark, ...X(WALL - 0.16, WALL - 0.13), -0.98, -0.28, z - 0.02, z + 0.02, 0)
      for (let i = 0; i < 4; i++)
        b.span(M.steelDark, ...X(WALL - 0.24, WALL - 0.13), -0.9 + i * 0.17, -0.885 + i * 0.17, z - 0.015, z + 0.015, 0)
    }
    for (let i = 0; i < 4; i++) {
      const pts: number[][] = [],
        r = 0.024 - i * 0.003
      for (let z = -HALF + 0.5; z < HALF; z += 1) {
        const mid = Math.round(z + HALF - 0.5) % 2
        pts.push([s * (WALL - 0.19), -0.86 + i * 0.17 - (mid ? 0.035 + 0.02 * b.rand() : 0), z])
      }
      b.tube(i === 1 ? S(0x5a3028, 0.6) : M.cable, pts, r, pts.length * 3, 6)
    }
  }
}

function ceiling(b: Builder) {
  const W = WALL + 0.4,
    Y1 = SLAB + 0.32
  // slab, cut around the stair opening
  b.span(M.ceiling, -W, W, SLAB, Y1, -HALF, OPEN.z0, 0)
  b.span(M.ceiling, -W, W, SLAB, Y1, OPEN.z1, HALF, 0)
  b.span(M.ceiling, -W, OPEN.x0, SLAB, Y1, OPEN.z0, OPEN.z1, 0)
  b.span(M.ceiling, OPEN.x1, W, SLAB, Y1, OPEN.z0, OPEN.z1, 0)
  for (let z = -HALF + 3.5; z < HALF; z += BAY) {
    const k = Math.round(z),
      big = k % 8 === 0,
      y = big ? GIRDER : RIB,
      h = big ? 0.3 : 0.17
    const seg = inOpening(k, h)
      ? [
          [-W, OPEN.x0],
          [OPEN.x1, W],
        ]
      : [[-W, W]]
    for (const [x0, x1] of seg) b.span(M.ceiling, x0, x1, y, SLAB + 0.02, k - h, k + h, 0.02)
  }
  for (const [x, w] of [
    [0, 0.26],
    [4.45, 0.2],
    [-4.45, 0.2],
    [7.95, 0.3],
    [-7.95, 0.3],
  ]) {
    if (x === 0) {
      b.span(M.ceiling, -w, w, RIB + 0.012, SLAB + 0.02, -HALF, OPEN.z0 - 0.2, 0.02)
      b.span(M.ceiling, -w, w, RIB + 0.012, SLAB + 0.02, OPEN.z1 + 0.2, HALF, 0.02)
    } else b.span(M.ceiling, x - w, x + w, RIB + 0.012, SLAB + 0.02, -HALF, HALF, 0.02)
  }
  // trimmer beams and shaft lining around the opening, up to B1F level
  const z0 = OPEN.z0,
    z1 = OPEN.z1,
    lining = S(0xd3d3cb, 0.4)
  for (const s of [-1, 1]) {
    const x0 = Math.min(s * 2.02, s * 2.2),
      x1 = Math.max(s * 2.02, s * 2.2)
    b.span(M.ceiling, x0, x1, GIRDER, B1F - 0.02, z0 - 0.2, z1 + 0.2, 0.01)
    for (let z = z0; z < z1 - 0.1; z += (z1 - z0) / 7)
      b.span(
        lining,
        s > 0 ? 2.0 : -2.02,
        s > 0 ? 2.02 : -2.0,
        GIRDER + 0.03,
        B1F - 0.06,
        z + 0.006,
        z + (z1 - z0) / 7 - 0.006,
        0.002,
      )
  }
  b.span(M.ceiling, -2.2, 2.2, GIRDER, B1F - 0.02, z1, z1 + 0.22, 0.01)
  b.span(M.ceiling, -2.2, 2.2, 3.6, B1F - 0.05, z0 - 0.3, z0, 0.01)
  b.span(M.steel, -2.02, 2.02, GIRDER - 0.012, GIRDER + 0.06, z1 - 0.012, z1, 0.003)
}

const DAY: number[] = [15.5, 15.5, 14.8]
function luminaires(b: Builder) {
  const reflector = (f: Fixture) => S(0xdcdcd6, 0.4, 0, { gain: 1.15, fixture: f, nee: true })
  let n = 0
  for (let i = -14; i < 14; i++) {
    const z = i * BAY + 2,
      f: Fixture = i & 1 ? 'alt' : 'main'
    if (Math.abs(z) > HALF - 1.6) continue
    for (const x of [-2.5, 2.5]) {
      // recessed channel, open below, two rows of three exposed 21 mm tubes in sockets
      const y = 4.0
      b.span(M.white, x - 0.17, x + 0.17, y + 0.09, y + 0.11, z - 1.78, z + 1.78, 0.002)
      b.span(reflector(f), x - 0.135, x + 0.135, y + 0.082, y + 0.09, z - 1.76, z + 1.76, 0)
      for (const s of [-1, 1]) {
        b.geo(
          reflector(f),
          new THREE.BoxGeometry(0.004, 0.13, 3.52),
          new THREE.Matrix4().makeRotationZ(-s * 0.32).setPosition(x + s * 0.152, y + 0.03, z),
        )
        b.span(M.white, x + s * 0.18 - 0.008, x + s * 0.18 + 0.008, y - 0.035, y + 0.11, z - 1.78, z + 1.78, 0.002)
        b.span(M.white, x - 0.18, x + 0.18, y - 0.035, y + 0.11, z + s * 1.78 - 0.008, z + s * 1.78 + 0.008, 0.002)
      }
      for (const dx of [-0.062, 0.062])
        for (const k of [-1, 0, 1]) {
          const c = z + k * 1.165,
            weak = n++ % 12 === 7
          b.rod(
            glow(weak ? 0xffe9d2 : 0xfffaf0, weak ? 6.5 : 15 - (n % 5) * 0.5, f, true),
            [x + dx, y + 0.03, c - 0.55],
            [x + dx, y + 0.03, c + 0.55],
            0.0105,
            10,
            0.0105,
            true,
          )
          for (const e of [-1, 1]) {
            b.rod(M.steel, [x + dx, y + 0.03, c + e * 0.55], [x + dx, y + 0.03, c + e * 0.565], 0.0112, 10)
            b.span(
              M.white,
              x + dx - 0.013,
              x + dx + 0.013,
              y + 0.005,
              y + 0.09,
              c + e * 0.572 - 0.007,
              c + e * 0.572 + 0.007,
              0.002,
            )
          }
        }
      for (const e of [-1.2, 1.2]) b.rod(M.steelDark, [x, y + 0.1, z + e], [x, SLAB, z + e], 0.005, 5)
      b.light([x, y - 0.03, z], [0.15, 0, 0], [0, 0, 1.72], [0, -1, 0], DAY, f)
    }
    // wall-wash battens above the tracks
    for (const s of [-1, 1])
      for (const zz of [z - 1, z + 1]) {
        const x = s * 7.5,
          y = 3.86,
          z = zz
        b.span(M.white, x - 0.035, x + 0.035, y, y + 0.05, z - 0.64, z + 0.64, 0.004)
        b.rod(glow(0xfff8ec, 11, f, true), [x, y - 0.022, z - 0.55], [x, y - 0.022, z + 0.55], 0.0125, 10, 0.0125, true)
        for (const e of [-1, 1]) {
          b.span(M.white, x - 0.016, x + 0.016, y - 0.04, y, z + e * 0.572 - 0.012, z + e * 0.572 + 0.012, 0.002)
          b.rod(M.steelDark, [x, y + 0.05, z + e * 0.4], [x, 4.0, z + e * 0.4], 0.006, 5)
        }
        b.light([x, y - 0.03, z], [0.05, 0, 0], [0, 0, 0.58], [s * 0.3, -0.954, 0], [19, 19, 18], f)
      }
  }
  // battery-backed amber emergency lamps on the centre beam
  for (const z of [-52, -44, -36, -28, -20, -14.4, 4, 12, 20, 28, 36, 44, 52]) {
    b.rod(M.white, [0, RIB + 0.012, z], [0, RIB - 0.03, z], 0.1, 24)
    b.rod(glow(0xffb765, 9, 'emergency', true), [0, RIB - 0.03, z], [0, RIB - 0.055, z], 0.08, 24, 0.06)
    b.light([0, RIB - 0.06, z], [0.075, 0, 0], [0, 0, 0.075], [0, -1, 0], [62, 36, 14], 'emergency')
  }
}

function columns(b: Builder) {
  const band = P.poleBand(),
    w = 0.72
  for (const z of COLUMNS)
    b.at(0, 0, z, 0, () => {
      const up = (s: Surf, size: number, y0: number, y1: number, r = 0.06) =>
        b.geo(
          s,
          new THREE.ExtrudeGeometry(roundRect(size, size, r), {
            depth: y1 - y0,
            bevelEnabled: true,
            bevelSize: 0.002,
            bevelThickness: 0.002,
            bevelOffset: -0.002,
            bevelSegments: 1,
            curveSegments: 5,
          }),
          new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, y0, 0),
        )
      up(M.dark, w - 0.02, 0, GIRDER + 0.05)
      up(M.rubber, w + 0.03, 0, 0.16, 0.05)
      up(M.steel, w + 0.012, 0.166, 0.185)
      const joints = [0.192, 1.2, 2.44]
      joints.forEach((y, i) => up(M.enamel, w, y, (joints[i + 1] ?? 2.446) - 0.006))
      up(M.enamelRed, w + 0.002, 2.446, 2.63)
      up(M.enamel, w, 2.636, GIRDER - 0.1)
      up(M.ceiling, w + 0.14, GIRDER - 0.1, GIRDER + 0.04, 0.03)
      // footing plate, anchor bolts and nuts
      b.box(M.steelDark, 0, 0.006, 0, 0.94, 0.012, 0.94, 0.003)
      for (const i of [-1, 1])
        for (const j of [-1, 0, 1]) {
          for (const [x, zz] of [
            [i * 0.42, j * 0.36],
            [j * 0.36, i * 0.42],
          ]) {
            b.bolt(M.steel, x, 0.012, zz, 0.018, 0.014)
            b.rod(M.steelDark, [x, 0.02, zz], [x, 0.045, zz], 0.009, 8)
          }
        }
      for (const [ry, dx, dz] of [
        [Math.PI / 2, 0.363, 0],
        [-Math.PI / 2, -0.363, 0],
      ])
        b.panel(print(band, 0.4), dx, 1.62, dz, 0.3, 1.05, ry)
      // clamped conduits on the north face with a junction box
      for (const [i, x] of [-0.2, -0.13, -0.05].entries()) {
        const top = GIRDER + 0.02,
          r = i === 1 ? 0.017 : 0.012
        b.rod(M.steel, [x, i === 2 ? 1.62 : 0.2, -0.36 - r - 0.004], [x, top, -0.36 - r - 0.004], r, 10)
        for (let y = 0.55 + (i === 2 ? 1.3 : 0); y < 3.6; y += 0.95) {
          b.span(M.steelDark, x - r - 0.016, x + r + 0.016, y - 0.011, y + 0.011, -0.366, -0.361, 0)
          b.rod(M.steelDark, [x, y - 0.011, -0.36 - r - 0.004], [x, y + 0.011, -0.36 - r - 0.004], r + 0.003, 10)
          for (const e of [-1, 1]) b.bolt(M.steel, x + e * (r + 0.01), y, -0.366, 0.004, 0.004, [0, 0, -1])
        }
      }
      b.box(M.grey, -0.05, 1.52, -0.4, 0.16, 0.22, 0.08, 0.006)
      for (const i of [-1, 1])
        for (const j of [-1, 1]) b.bolt(M.steel, -0.05 + i * 0.065, 1.52 + j * 0.095, -0.44, 0.006, 0.003, [0, 0, -1])
    })
}

function services(b: Builder) {
  for (const s of [-1, 1]) {
    // rectangular HVAC duct slung below the girders
    const x = s * 3.32
    for (let z = -HALF + 0.3; z < HALF - 1; z += 1.5) {
      b.span(M.duct, x - 0.25, x + 0.25, 3.44, 3.76, z + 0.012, z + 1.488, 0.004)
      b.span(M.steelDark, x - 0.272, x + 0.272, 3.418, 3.782, z - 0.012, z + 0.012, 0.002)
      b.rod(M.steelDark, [x - 0.29, 3.4, z + 0.75], [x - 0.29, SLAB, z + 0.75], 0.005, 5)
      b.rod(M.steelDark, [x + 0.29, 3.4, z + 0.75], [x + 0.29, SLAB, z + 0.75], 0.005, 5)
      b.span(M.steelDark, x - 0.31, x + 0.31, 3.4, 3.436, z + 0.73, z + 0.77, 0)
      if (Math.round((z + HALF) / 1.5) % 4 === 2) {
        b.span(M.white, x - 0.2, x + 0.2, 3.415, 3.44, z + 0.35, z + 1.15, 0.003)
        for (let i = 0; i < 9; i++)
          b.span(M.dark, x - 0.17, x + 0.17, 3.411, 3.416, z + 0.39 + i * 0.085, z + 0.43 + i * 0.085, 0)
      }
    }
    // ladder tray with cables over the track, and drops to the battens
    const tx = s * 6.35
    for (const e of [-0.2, 0.2]) b.span(M.duct, tx + e - 0.008, tx + e + 0.008, 3.66, 3.74, -HALF, HALF, 0)
    for (let z = -HALF; z < HALF; z += 0.4) b.span(M.duct, tx - 0.2, tx + 0.2, 3.665, 3.68, z - 0.012, z + 0.012, 0)
    for (let z = -HALF + 1; z < HALF; z += 2)
      for (const e of [-0.22, 0.22]) b.rod(M.steelDark, [tx + e, 3.65, z], [tx + e, SLAB, z], 0.005, 4)
    for (const [i, o] of [-0.14, -0.09, -0.03, 0.05, 0.12].entries()) {
      const pts: number[][] = []
      for (let z = -HALF; z <= HALF; z += 1.6) pts.push([tx + o + (b.rand() - 0.5) * 0.03, 3.7 + (b.rand() - 0.5) * 0.008, z])
      b.tube(i === 3 ? S(0x7d7f7c, 0.6) : M.cable, pts, 0.013 + (i % 3) * 0.004, pts.length * 3, 6)
    }
    for (let z = -50; z <= 50; z += 8)
      b.tube(
        M.cable,
        [
          [tx + s * 0.14, 3.7, z + 0.3],
          [tx + s * 0.5, 3.6, z + 0.12],
          [tx + s * 0.85, 3.63, z],
          [s * 7.5, 3.88, z - 0.05],
        ],
        0.007,
        20,
        6,
      )
    for (let z = -46; z <= 50; z += 16)
      b.tube(
        M.cable,
        [
          [s * 3.03, 3.9, z],
          [s * 2.9, 3.72, z + 0.25],
          [s * 2.72, 3.86, z + 0.5],
          [s * 2.66, 4.1, z + 0.6],
        ],
        0.006,
        20,
        6,
      )
    // sprinkler main with couplings and drops
    const red = S(0x9a3428, 0.45),
      a = OPEN.z1 + 0.62,
      c = OPEN.z0 - 0.7 // the main steps outboard to pass the stair void
    b.rod(red, [s * 1.35, 4.2, a], [s * 1.35, 4.2, HALF], 0.035, 12)
    b.rod(red, [s * 1.35, 4.2, -HALF], [s * 1.35, 4.2, c], 0.035, 12)
    b.rod(red, [s * 2.95, 4.2, c], [s * 2.95, 4.2, a], 0.035, 12)
    for (const z of [a, c]) {
      b.rod(red, [s * 1.35, 4.2, z], [s * 2.95, 4.2, z], 0.035, 12)
      for (const x of [1.35, 2.95])
        b.geo(red, new THREE.SphereGeometry(0.046, 14, 10), new THREE.Matrix4().setPosition(s * x, 4.2, z))
    }
    for (let z = -53.5; z < HALF; z += 4)
      if (!inOpening(z, 1)) {
        b.rod(S(0x9a3428, 0.45), [s * 1.35, 4.2, z], [s * 1.35, 3.98, z], 0.013, 8)
        b.rod(M.steel, [s * 1.35, 3.98, z], [s * 1.35, 3.94, z], 0.012, 8)
        b.rod(M.steel, [s * 1.35, 3.94, z], [s * 1.35, 3.936, z], 0.024, 12)
        b.rod(S(0x8a2f24, 0.5), [s * 1.35, 4.2, z + 1.8], [s * 1.35, 4.2, z + 1.9], 0.043, 12)
      }
  }
}

function headwall(b: Builder, e: number) {
  const z0 = e > 0 ? HALF : -HALF - 0.6,
    W = WALL + 0.4
  const sh = poly([
    [-W, BED - 0.2],
    [W, BED - 0.2],
    [W, SLAB + 0.3],
    [-W, SLAB + 0.3],
  ])
  const r = 2.42,
    cy = 0.62,
    a = Math.asin((BED - 0.05 - cy) / r)
  for (const s of [-1, 1]) {
    const h = new THREE.Path()
    h.absarc(s * TRACK, cy, r, a, Math.PI - a, false)
    h.closePath()
    sh.holes.push(h)
  }
  b.profileXY(M.concrete, sh, z0, z0 + 0.6, 40)
  const f = e > 0 ? HALF : -HALF,
    d = -e // d points into the station
  for (const s of [-1, 1]) {
    // steel portal collars
    const ring = new THREE.Shape()
    ring.absarc(0, 0, r + 0.09, a, Math.PI - a, false)
    ring.absarc(0, 0, r, Math.PI - a, a, true)
    b.at(s * TRACK, cy, f + (d > 0 ? 0 : -0.05), 0, () => b.profileXY(M.yellow, ring, 0, 0.05, 40))
  }
  b.at(0, 0, f, e > 0 ? Math.PI : 0, () => {
    // plant-room door, ladder, exit sign, louvre and hazard markings on the end wall
    b.span(M.steelDark, -2.12, -1.08, 0, 2.16, 0, 0.05, 0.006)
    b.panel(
      print(
        P.cabinet('#8d948f', 2, 512, 1024, (g, w, h) => {
          g.strokeStyle = 'rgba(30,34,36,.6)'
          g.lineWidth = 4
          g.strokeRect(14, 14, w - 28, h - 28)
          for (let i = 0; i < 9; i++) {
            g.fillStyle = 'rgba(14,16,18,.65)'
            g.fillRect(120, h - 240 + i * 18, w - 240, 8)
          }
        }),
      ),
      -1.6,
      1.07,
      0.053,
      0.92,
      2.06,
    )
    b.panel(print(P.doorSign()), -1.6, 1.5, 0.056, 0.22, 0.31)
    b.rod(M.steel, [-1.26, 1.02, 0.05], [-1.26, 1.02, 0.1], 0.012, 8)
    b.rod(M.steel, [-1.27, 1.02, 0.1], [-1.38, 1.02, 0.1], 0.011, 8)
    for (const x of [0.86, 1.3]) {
      b.rod(M.steel, [x, 0.02, 0.16], [x, 3.7, 0.16], 0.02, 10)
      for (const y of [0.4, 1.5, 2.6, 3.5]) b.rod(M.steel, [x, y, 0], [x, y, 0.16], 0.012, 8)
    }
    for (let y = 0.3; y < 3.6; y += 0.3) b.rod(M.steel, [0.86, y, 0.16], [1.3, y, 0.16], 0.013, 8)
    b.box(M.white, -1.6, 2.48, 0.08, 0.76, 0.29, 0.1, 0.006)
    b.panel(print(P.greenExit(), 0.4, 1.9, 'exit'), -1.6, 2.48, 0.132, 0.72, 0.257)
    b.box(M.dark, 2.35, 2.9, 0.03, 1.1, 0.8, 0.06)
    for (let i = 0; i < 12; i++)
      b.geo(
        M.grey,
        new THREE.BoxGeometry(1.02, 0.05, 0.006),
        new THREE.Matrix4().makeRotationX(0.7).setPosition(2.35, 2.56 + i * 0.062, 0.07),
      )
    b.box(M.grey, 0.2, 1.4, 0.09, 0.5, 0.7, 0.18, 0.008)
    b.panel(print(P.cabinet('#a9ada8', 0, 380, 540)), 0.2, 1.4, 0.183, 0.48, 0.68)
    for (const x of [0.05, 0.16, 0.3]) b.rod(M.steel, [x, 1.75, 0.07], [x, 3.95, 0.07], 0.014, 8)
    for (const s of [-1, 1])
      for (let i = 0; i < 11; i++)
        b.span(i & 1 ? M.rubber : M.yellow, s * 3.12 - 0.05, s * 3.12 + 0.05, 0.1 + i * 0.2, 0.3 + i * 0.2, 0, 0.012, 0)
    // barrier closing the end of the public platform
    for (let x = -3.6; x <= 3.61; x += 1.2) {
      b.rod(M.steel, [x, 0, 0.75], [x, 1.1, 0.75], 0.022, 12)
      b.rod(M.steel, [x, 0, 0.75], [x, 0.012, 0.75], 0.06, 16)
    }
    for (const y of [1.1, 0.62, 0.2]) b.rod(M.steel, [-3.6, y, 0.75], [3.6, y, 0.75], y > 1 ? 0.024 : 0.013, 12)
    b.box(print(P.doorSign()), 0, 0.85, 0.735, 0.01, 0.01, 0.002, 0)
    b.panel(print(P.doorSign()), 0, 0.82, 0.768, 0.3, 0.42)
    b.box(M.white, 0, 0.82, 0.756, 0.31, 0.43, 0.018)
  })
}

function tunnels(b: Builder) {
  const r = 2.42,
    cy = 0.62,
    L = TUNNEL_END - HALF - 0.6
  for (const e of [-1, 1])
    for (const s of [-1, 1]) {
      const g = new THREE.CylinderGeometry(r, r, L, 40, 1, true, 0, Math.PI * 2)
      g.rotateX(Math.PI / 2)
      const n = g.attributes.normal
      for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
      const ix = g.index!
      for (let i = 0; i < ix.count; i += 3) {
        const t = ix.getX(i)
        ix.setX(i, ix.getX(i + 1))
        ix.setX(i + 1, t)
      }
      b.geo(M.tunnel, g, new THREE.Matrix4().setPosition(s * TRACK, cy, e * (HALF + 0.6 + L / 2)))
      // segmental lining: a rib every 1.2 m
      const rib = new THREE.Shape()
      rib.absarc(0, 0, r + 0.02, -0.75, Math.PI + 0.75, false)
      rib.absarc(0, 0, r - 0.13, Math.PI + 0.75, -0.75, true)
      for (let k = 0; k < 46; k++) {
        const z = e * (HALF + 1.5 + k * 1.2)
        b.at(s * TRACK, cy, z - 0.11, 0, () => b.profileXY(M.tunnel, rib, 0, 0.22, 26))
      }
      for (const [i, ang] of [0.18, 0.28, 0.38, 2.8, 2.92].entries()) {
        const pts: number[][] = [],
          q = r - 0.2
        for (let k = 0; k <= 32; k++) {
          const a = ang - (k & 1 ? 0.02 : 0)
          pts.push([s * TRACK + Math.cos(a) * q, cy + Math.sin(a) * q, e * (HALF + 0.3 + k * 1.2)])
        }
        b.tube(i === 4 ? S(0x8c8f8c, 0.5) : M.cable, pts, i === 4 ? 0.04 : 0.024, 64, 6)
      }
      // sodium work lamps on alternating sides
      for (let k = 0; k < 6; k++) {
        const z = e * (HALF + 5 + k * 12),
          side = k & 1 ? -1 : 1,
          x = s * TRACK + side * 2.12,
          y = 1.52
        b.box(M.steelDark, x + side * 0.04, y, z, 0.12, 0.16, 0.34, 0.01)
        b.rod(glow(0xff9a3c, 24, 'sodium', k < 1), [x - side * 0.05, y, z - 0.13], [x - side * 0.05, y, z + 0.13], 0.035, 10)
        if (k < 1) b.light([x - side * 0.09, y, z], [0, 0.05, 0], [0, 0, 0.14], [-side, 0, 0], [120, 62, 18], 'sodium')
      }
      b.panel(S(0x050607, 1), s * TRACK, cy, e * (TUNNEL_END - 0.2), 6, 6, e > 0 ? Math.PI : 0)
      // colour-light signal at the platform end
      if (e === (s < 0 ? -1 : 1))
        b.at(s * (TRACK - 1.78), 1.55, e * (HALF + 0.72), e > 0 ? Math.PI : 0, () => {
          b.box(M.rubber, 0, 0, 0.05, 0.22, 0.6, 0.12, 0.01)
          for (const [i, c] of [0x2fae6a, 0x3a3420, 0x3a1512].entries()) {
            b.rod(M.rubber, [0, 0.18 - i * 0.18, 0.1], [0, 0.18 - i * 0.18, 0.2], 0.075, 16, 0.075, true)
            b.disc(i ? S(c, 0.2) : glow(c, 7, 'cab'), 0, 0.18 - i * 0.18, 0.115, 0.062)
          }
        })
    }
}
