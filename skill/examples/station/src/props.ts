// Furniture, machines, signs and small equipment. Each item has a finished back.
import * as THREE from 'three'
import { HALF, PSD_X, SLAB, GIRDER, WALL, COLUMNS } from './config'
import { Builder, S, poly, print } from './kit'
import { M, glow } from './shell'
import { P } from './art'

const Q = Math.PI / 2
export interface Obstacle {
  x0: number
  x1: number
  z0: number
  z1: number
}
export const VENDING_Z = 12.05

export function buildProps(b: Builder, solid: Obstacle[]) {
  const hit = (x: number, z: number, w: number, d: number) =>
    solid.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 })
  for (const z of COLUMNS) hit(0, z, 0.78, 0.78)

  // vending machines on the column line, facing the northbound edge; bins alongside
  const kinds: [string, string, string, string, number][] = [
    ['清涼茶房', 'TEA & SOFT DRINKS', '#295f7d', '#e7e5dc', 0],
    ['CAFÉ BOSCO', 'COFFEE / HOT & COLD', '#96322a', '#efe6d6', 1],
  ]
  kinds.forEach((k, i) => vending(b, 0.02, VENDING_Z - 0.53 + i * 1.06, Q, k))
  hit(0.02, VENDING_Z, 0.8, 2.15)
  bins(b, 0.02, 13.85, Q)
  hit(0.02, 13.85, 0.5, 1.05)
  kinds.forEach((k, i) => vending(b, -0.02, -28 + 0.53 - i * 1.06, -Q, [k[0], k[1], k[2], k[3], 2 - i]))
  hit(0, -28, 0.8, 2.15)
  bins(b, -0.02, -29.8, -Q)
  hit(0, -29.8, 0.5, 1.05)

  for (const z of [19.9, 28.2, 36, 44, -20, -36, -44]) {
    for (const s of [-1, 1]) bench(b, s * 0.12, z, s * Q, 4)
    hit(0, z, 1.35, 2.2)
  }

  infoBoard(b, 0, 32 - 1.5)
  hit(0, 30.5, 0.2, 1.7)
  infoBoard(b, 0, -33.8)
  hit(0, -33.8, 0.2, 1.7)

  // hanging signs across the platform; the reverse face is a separate print turned 180 degrees
  for (const z of [26, -20.6, -38, 42]) hang(b, 0, 2.92, z, 2.6, 0.82, P.nameBoard(false), P.nameBoard(true), 0.92)
  for (const z of [14.2, 33.5, -24, -46])
    for (const s of [-1, 1])
      hang(b, s * 2.1, 2.82, z, 1.9, 0.396, P.platformSign(s < 0 ? 1 : 2, s > 0), P.platformSign(s < 0 ? 1 : 2, s < 0), 0.9)
  for (const z of [10.2, 38, -30, -50.5])
    for (const s of [-1, 1])
      hang(b, s * 2.15, 2.78, z, 1.72, 0.437, P.ledBoard(s < 0 ? 1 : 2), P.ledBoard(s < 0 ? 1 : 2), 2.4, 'led')
  hang(b, 0.1, 3.18, 1.0, 2.7, 0.56, P.exitSign('up'), P.exitSign('up'), 0.95)
  hang(b, 0, 2.92, -15.0, 2.6, 0.54, P.exitSign('left'), P.exitSign('up'), 0.95)
  hang(b, 0, 2.95, 29.2, 2.3, 0.478, P.exitSign('up'), P.exitSign('up'), 0.95)
  for (const z of [22.4, -18.4]) clock(b, 1.1, 2.85, z)

  // cameras, loudspeakers and driver monitors
  for (let z = -52; z <= 52; z += 16)
    for (const s of [-1, 1]) {
      b.rod(M.white, [s * 1.7, SLAB, z + 1.4], [s * 1.7, 3.62, z + 1.4], 0.014, 8)
      b.rod(M.white, [s * 1.7, 3.62, z + 1.4], [s * 1.7, 3.56, z + 1.4], 0.075, 24)
      b.geo(
        S(0x14181a, 0.08),
        new THREE.SphereGeometry(0.06, 20, 10, 0, Math.PI * 2, Q, Q),
        new THREE.Matrix4().setPosition(s * 1.7, 3.56, z + 1.4),
      )
      b.at(s * 2.98, 3.62, z + 6, 0, () => {
        b.box(M.white, 0, 0, 0, 0.16, 0.13, 0.24, 0.01)
        b.panel(print(P.cabinet('#5c6263', 0, 256, 256)), 0, 0, 0.121, 0.13, 0.1)
        b.rod(M.steelDark, [0, 0.06, 0], [0, 0.2, 0], 0.01, 6)
      })
    }
  for (const [s, z, ry] of [
    [-1, -52.6, 0],
    [1, 52.6, Math.PI],
  ] as const)
    b.at(s * 3.55, 0, z, ry, () => {
      b.rod(M.steelDark, [0, 0, 0], [0, 2.3, 0], 0.035, 14)
      b.box(M.steelDark, 0, 0.008, 0, 0.22, 0.016, 0.22)
      for (const [i, x] of [-0.24, 0.24].entries()) {
        b.box(M.rubber, x, 2.16, 0.05, 0.46, 0.32, 0.09, 0.008)
        b.panel(print(P.monitor(i + (s > 0 ? 3 : 1)), 0.15, 0.85, 'led'), x, 2.16, 0.0965, 0.42, 0.262)
        b.box(M.rubber, x, 2.34, 0.13, 0.46, 0.012, 0.16, 0.002)
      }
      b.tube(
        M.cable,
        [
          [0.24, 2.05, 0],
          [0.16, 1.9, -0.03],
          [0.05, 1.86, -0.04],
          [0.04, 1.6, -0.03],
        ],
        0.008,
        20,
        6,
      )
    })

  // hydrant cabinet, AED and extinguishers on the column faces
  b.at(0, 0, 16 + 0.4, 0, () => {
    b.box(M.enamel, 0, 0.92, 0.1, 0.66, 1.1, 0.2, 0.01)
    b.panel(print(P.hydrant()), 0, 0.92, 0.2015, 0.64, 1.07)
    b.rod(glow(0xc93a2a, 2.0, 'exit'), [0, 1.56, 0.08], [0, 1.56, 0.14], 0.05, 20, 0.035)
    b.box(M.enamel, 0, 1.56, 0.04, 0.16, 0.16, 0.08, 0.01)
  })
  b.at(0, 0, 8 + 0.38, 0, () => {
    b.box(M.white, 0, 1.3, 0.11, 0.42, 0.56, 0.22, 0.012)
    b.panel(print(P.aed()), 0, 1.3, 0.2215, 0.4, 0.533)
  })
  for (const z of [24, 40, -24, -40]) extinguisher(b, 0.0, z - 0.62)

  wallFurniture(b)
}

function vending(b: Builder, x: number, z: number, ry: number, [name, sub, bg, fg, v]: [string, string, string, string, number]) {
  b.at(x, 0, z, ry, () => {
    const w = 1.0,
      h = 1.83,
      d = 0.74,
      f = d / 2,
      body = S(0xc6c8c3, 0.35),
      y0 = 0.86,
      y1 = 1.62,
      bay = 0.17
    // carcass around a real display recess
    b.span(body, -w / 2, w / 2, 0.08, y0, -f, f - 0.03, 0.01)
    b.span(body, -w / 2, w / 2, y1, h, -f, f - 0.03, 0.01)
    b.span(body, -w / 2, w / 2, y0, y1, -f, f - bay, 0)
    for (const s of [-1, 1]) {
      b.span(body, Math.min(s * 0.5, s * 0.455), Math.max(s * 0.5, s * 0.455), y0, y1, f - bay, f, 0.004)
      b.panel(print(P.cabinet('#bfc2bd', (v + (s > 0 ? 1 : 0)) % 3), 0.4), s * 0.5012, 0.955, 0, d - 0.02, h - 0.12, s * Q)
    }
    b.span(M.rubber, -0.48, 0.48, 0, 0.08, -f + 0.03, f - 0.06)
    for (const i of [-1, 1]) b.box(M.steelDark, i * 0.44, 0.012, f - 0.03, 0.1, 0.024, 0.08, 0.004)
    b.panel(print(P.vendHeader(name, sub, bg, fg), 0.3, 1.5, 'vend'), 0, 1.727, f - 0.0285, 0.95, 0.158)
    b.panel(print(P.vendPanel(bg, v), 0.35), 0, 0.53, f - 0.0285, 0.98, 0.64)
    // illuminated interior, shelves and bottles
    b.panel(S(0xdedfd8, 0.6, 0, { gain: 0.85, fixture: 'vend' }), 0, (y0 + y1) / 2, f - bay + 0.002, 0.91, y1 - y0)
    b.rod(glow(0xf6fbff, 8, 'vend'), [-0.42, y1 - 0.018, f - 0.035], [0.42, y1 - 0.018, f - 0.035], 0.008, 8)
    b.box(M.white, 0, y1 - 0.004, f - 0.03, 0.9, 0.012, 0.03, 0)
    const pal = [
      ['#2f6b46', '#cfd9a4', '緑茶'],
      ['#7a4a22', '#dcc692', '麦茶'],
      ['#2d6fa0', '#dfe7ea', '天然水'],
      ['#b5402c', '#eed9b8', 'コーヒー'],
      ['#c98a24', '#f0e2bd', 'レモン'],
      ['#3b3f46', '#c4a05e', '微糖'],
    ]
    const liquid = [0x7d8a3a, 0x6b3a18, 0xb9c8cc, 0x2a1a12, 0xc99a34, 0x231a16]
    for (let r = 0; r < 3; r++) {
      const y = y0 + 0.012 + r * 0.25
      b.span(M.white, -0.455, 0.455, y - 0.008, y, f - bay, f - 0.03, 0.002)
      b.panel(
        print(
          P.priceStrip([130, 160, 160, 140, 120, 150, 170, 130].map((p, i) => p + ((r * 3 + i) % 3) * 10)),
          0.3,
          0.45,
          'vend',
        ),
        0,
        y - 0.022,
        f - 0.026,
        0.9,
        0.034,
      )
      for (let i = 0; i < 8; i++) {
        const c = (i + r * 2 + v) % 6,
          can = r === 2 && i > 3
        b.at(-0.39 + i * 0.1115, y, f - 0.085, b.rand() * 0.8 - 0.4, () =>
          bottle(b, liquid[c], P.bottleLabel(pal[c][0], pal[c][1], pal[c][2]), can),
        )
        b.box(
          i % 5 === 3 ? S(0x9a2b20, 0.3, 0, { gain: 0.5, fixture: 'vend' }) : S(0xc9d0cc, 0.3, 0, { gain: 0.4, fixture: 'vend' }),
          -0.39 + i * 0.1115,
          y - 0.033 + 0.0,
          f - 0.02,
          0.05,
          0.009,
          0.006,
          0,
        )
      }
    }
    b.box(M.glass, 0, (y0 + y1) / 2, f - 0.012, 0.92, y1 - y0 - 0.005, 0.005, 0)
    // delivery flap, coin tray, lock
    b.box(M.rubber, -0.14, 0.24, f - 0.03, 0.52, 0.17, 0.025, 0.008)
    b.geo(
      S(0x3a4042, 0.25),
      new THREE.BoxGeometry(0.48, 0.14, 0.008),
      new THREE.Matrix4().makeRotationX(-0.12).setPosition(-0.14, 0.24, f - 0.012),
    )
    b.box(M.steel, 0.32, 0.3, f - 0.02, 0.13, 0.09, 0.03, 0.01)
    b.rod(M.steel, [0.455, 0.98, f - 0.005], [0.455, 0.98, f + 0.006], 0.016, 14)
    // louvred service back
    b.panel(print(P.louvre('#a7aba6', v % 3), 0.45), 0, 0.96, -f - 0.0015, 0.98, 1.72, Math.PI)
    b.tube(
      M.cable,
      [
        [0.4, 0.16, -f],
        [0.42, 0.06, -f - 0.05],
        [0.3, 0.012, -f - 0.05],
        [0.0, 0.012, -f - 0.04],
      ],
      0.007,
      20,
      6,
    )
  })
}
const bottlePts = [
  [0, 0],
  [0.029, 0],
  [0.032, 0.006],
  [0.032, 0.05],
  [0.03, 0.058],
  [0.032, 0.066],
  [0.032, 0.128],
  [0.026, 0.15],
  [0.0135, 0.172],
  [0.0125, 0.182],
  [0.0125, 0.185],
].map((p) => new THREE.Vector2(p[0], p[1]))
const canPts = [
  [0, 0.002],
  [0.024, 0],
  [0.0265, 0.008],
  [0.0265, 0.098],
  [0.0225, 0.107],
  [0.021, 0.106],
  [0, 0.104],
].map((p) => new THREE.Vector2(p[0], p[1]))
const botGeo = new THREE.LatheGeometry(bottlePts, 14),
  canGeo = new THREE.LatheGeometry(canPts, 14)
function bottle(b: Builder, liquid: number, label: HTMLCanvasElement, can: boolean) {
  if (can) {
    b.geo(M.steel, canGeo)
    b.geo(
      print(label, 0.3),
      new THREE.CylinderGeometry(0.0268, 0.0268, 0.086, 16, 1, true),
      new THREE.Matrix4().makeRotationY(Math.PI * 0.5).setPosition(0, 0.053, 0),
    )
    return
  }
  b.geo(S(liquid, 0.12), botGeo)
  b.geo(
    print(label, 0.35),
    new THREE.CylinderGeometry(0.0324, 0.0324, 0.056, 16, 1, true),
    new THREE.Matrix4().makeRotationY(Math.PI * 0.5).setPosition(0, 0.097, 0),
  )
  b.rod(S(0xd9d8d0, 0.4), [0, 0.183, 0], [0, 0.2, 0], 0.0148, 12)
}
function bins(b: Builder, x: number, z: number, ry: number) {
  b.at(x, 0, z, ry, () => {
    ;(['#4d7f94', '#6f8f5a'] as const).forEach((c, i) => {
      const X = -0.25 + i * 0.5
      b.box(S(0xa5a9a5, 0.38, 0.75), X, 0.47, 0, 0.48, 0.86, 0.42, 0.012)
      b.panel(print(P.cabinet('#aeb2ad', i, 400, 720, undefined), 0.4), X, 0.44, 0.2115, 0.45, 0.78)
      b.box(S(i ? 0x6f8f5a : 0x4d7f94, 0.45), X, 0.93, 0, 0.485, 0.07, 0.43, 0.02)
      b.rod(M.rubber, [X, 0.72, 0.2], [X, 0.72, 0.214], 0.075, 28)
      b.rod(M.steel, [X, 0.72, 0.2], [X, 0.72, 0.2135], 0.09, 28)
      b.rod(S(0x0b0d0e, 0.9), [X, 0.72, 0.2], [X, 0.72, 0.2145], 0.068, 28)
      b.box(S(i ? 0x6f8f5a : 0x4d7f94, 0.45), X, 0.55, 0.213, 0.28, 0.09, 0.003, 0)
      void c
    })
    b.box(M.rubber, 0, 0.025, 0, 0.96, 0.05, 0.4, 0.004)
    b.panel(print(P.cabinet('#9da19c', 2, 720, 640), 0.45), 0, 0.46, -0.2115, 0.95, 0.82, Math.PI)
  })
}
const seatShape = () => {
  // moulded shell in side view: z forward, y up
  const top = [
      [0.44, 0.405],
      [0.4, 0.425],
      [0.3, 0.418],
      [0.14, 0.4],
      [0.06, 0.41],
      [0.015, 0.46],
      [-0.02, 0.58],
      [-0.05, 0.72],
      [-0.066, 0.79],
      [-0.06, 0.812],
    ],
    c = new THREE.SplineCurve(top.map((p) => new THREE.Vector2(p[0], p[1]))).getPoints(34)
  const off = c.map((p, i) => {
    const a = c[Math.max(0, i - 1)],
      e = c[Math.min(c.length - 1, i + 1)],
      t = e.clone().sub(a).normalize()
    return new THREE.Vector2(p.x + t.y * -0.016 * -1 * -1, p.y - Math.abs(t.x) * 0.016)
  })
  return new THREE.Shape([...c, ...off.reverse()])
}
function bench(b: Builder, x: number, z: number, ry: number, n: number) {
  const shape = seatShape(),
    col = [0x4a6470, 0x4f6872, 0x486069, 0x7a3a34]
  b.at(x, 0, z, ry, () => {
    const L = n * 0.52
    b.box(M.steelDark, 0, 0.345, 0.17, L - 0.1, 0.06, 0.06, 0.006)
    for (const e of [-1, 1]) {
      const X = e * (L / 2 - 0.38)
      b.span(M.steelDark, X - 0.03, X + 0.03, 0.02, 0.33, 0.14, 0.2, 0.006)
      b.box(M.steelDark, X, 0.012, 0.18, 0.1, 0.024, 0.44, 0.006)
      for (const q of [-0.16, 0.16]) b.bolt(M.steel, X, 0.024, 0.18 + q, 0.011, 0.008)
    }
    for (let i = 0; i < n; i++) {
      const X = (i - (n - 1) / 2) * 0.52
      b.profileZY(S(col[i === 3 ? 3 : i % 3], 0.4), shape, X - 0.225, X + 0.225, 0.006)
      b.box(M.steelDark, X, 0.382, 0.17, 0.2, 0.03, 0.16, 0.004)
      for (const e of [-1, 1]) b.bolt(M.steel, X + e * 0.07, 0.62, -0.012, 0.009, 0.004, [0, 0.2, 0.98])
      if (i < n - 1) {
        b.tube(
          M.steel,
          [
            [X + 0.26, 0.36, 0.17],
            [X + 0.26, 0.5, 0.1],
            [X + 0.26, 0.605, 0.12],
            [X + 0.26, 0.62, 0.2],
            [X + 0.26, 0.615, 0.34],
          ],
          0.012,
          26,
          8,
        )
        b.box(M.rubber, X + 0.26, 0.632, 0.25, 0.045, 0.022, 0.2, 0.009)
      }
    }
  })
}
function infoBoard(b: Builder, x: number, z: number) {
  b.at(x, 0, z, Q, () => {
    for (const e of [-1, 1]) {
      b.box(M.steel, e * 0.8, 1.06, 0, 0.05, 2.1, 0.05, 0.004)
      b.box(M.steelDark, e * 0.8, 0.01, 0, 0.12, 0.02, 0.44, 0.004)
    }
    b.box(M.enamel, 0, 1.34, 0, 1.55, 1.36, 0.07, 0.008)
    b.box(M.enamelRed, 0, 2.06, 0, 1.55, 0.09, 0.075, 0.006)
    for (const ry of [0, Math.PI])
      b.at(0, 0, 0, ry, () => {
        b.panel(print(P.routeMap(), 0.4), -0.3, 1.34, 0.0365, 0.92, 1.087)
        b.panel(print(P.timetable(), 0.4), 0.46, 1.34, 0.0365, 0.56, 0.91)
        b.box(M.glass, 0, 1.34, 0.046, 1.5, 1.3, 0.004, 0)
      })
  })
}
function hang(
  b: Builder,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  front: HTMLCanvasElement,
  back: HTMLCanvasElement,
  gain: number,
  fx: 'sign' | 'led' = 'sign',
) {
  const d = 0.13
  b.box(M.steelDark, x, y, z, w + 0.03, h + 0.03, d, 0.008)
  b.panel(print(front, 0.28, gain, fx), x, y, z + d / 2 + 0.0015, w, h)
  b.panel(print(back, 0.28, gain, fx), x, y, z - d / 2 - 0.0015, w, h, Math.PI)
  for (const e of [-1, 1]) {
    const X = x + e * w * 0.36
    b.rod(M.steelDark, [X, y + h / 2, z], [X, SLAB, z], 0.014, 10)
    b.rod(M.steelDark, [X, y + h / 2, z], [X, y + h / 2 + 0.03, z], 0.032, 14)
  }
  b.tube(
    M.cable,
    [
      [x + w * 0.36 - 0.08, y + h / 2, z],
      [x + w * 0.36 - 0.07, y + h / 2 + 0.16, z + 0.02],
      [x + w * 0.36 - 0.02, y + h / 2 + 0.34, z + 0.01],
      [x + w * 0.36 - 0.016, 4.1, z],
    ],
    0.005,
    18,
    6,
  )
}
function clock(b: Builder, x: number, y: number, z: number) {
  b.at(x, y, z, 0, () => {
    const r = new THREE.Matrix4().makeRotationX(Q)
    b.geo(M.dark, new THREE.CylinderGeometry(0.27, 0.27, 0.1, 48, 1, true), r)
    b.rod(M.steelDark, [0, 0.27, 0], [0, SLAB - y, 0], 0.014, 10)
    for (const s of [0, Math.PI])
      b.at(0, 0, 0, s, () => {
        b.disc(print(P.clockFace(21, 42), 0.3, 0.9, 'sign'), 0, 0, 0.046, 0.255)
        b.geo(M.steel, new THREE.TorusGeometry(0.262, 0.009, 8, 48), new THREE.Matrix4().setPosition(0, 0, 0.05))
      })
  })
}
function extinguisher(b: Builder, x: number, z: number) {
  const red = S(0xa5301f, 0.28)
  b.rod(M.rubber, [x, 0, z], [x, 0.03, z], 0.13, 24)
  b.geo(
    red,
    new THREE.LatheGeometry(
      [
        [0, 0.03],
        [0.07, 0.03],
        [0.075, 0.045],
        [0.075, 0.4],
        [0.06, 0.45],
        [0.025, 0.475],
        [0.02, 0.5],
      ].map((p) => new THREE.Vector2(p[0], p[1])),
      24,
    ),
    new THREE.Matrix4().setPosition(x, 0, z),
  )
  b.box(M.steelDark, x, 0.52, z, 0.03, 0.04, 0.11, 0.005)
  b.box(S(0xd8d6cc, 0.5), x, 0.26, z + 0.0745, 0.08, 0.14, 0.004, 0)
  b.tube(
    M.rubber,
    [
      [x, 0.5, z + 0.03],
      [x + 0.07, 0.48, z + 0.05],
      [x + 0.095, 0.32, z + 0.03],
      [x + 0.09, 0.14, z + 0.02],
    ],
    0.009,
    24,
    8,
  )
}
function wallFurniture(b: Builder) {
  const wide = [P.posters.fuji(), P.posters.manners(), P.posters.whisky(), P.posters.city(), P.posters.takao()],
    tall = [P.posters.ramen(), P.posters.temple(), P.posters.shinjuku()]
  let n = 0
  for (const s of [-1, 1])
    for (let z = -44; z <= 44; z += 8)
      b.at(s * WALL, 0, z, -s * Q, () => {
        const i = n++
        const box = (c: HTMLCanvasElement, x: number, w: number, h: number) => {
          b.box(M.steelDark, x, 1.52, 0.06, w + 0.14, h + 0.14, 0.12, 0.008)
          b.box(M.steel, x, 1.52, 0.115, w + 0.05, h + 0.05, 0.014, 0.003)
          b.panel(print(c, 0.16, 1.25, 'ad'), x, 1.52, 0.1235, w, h)
          for (const e of [-1, 1])
            b.rod(M.cable, [x + e * w * 0.3, 1.52 + h / 2 + 0.07, 0.03], [x + e * w * 0.3, 3.62, 0.03], 0.01, 6)
        }
        if (i % 3 === 2) {
          b.box(M.white, 0, 1.75, 0.04, 1.86, 0.55, 0.08, 0.006)
          b.panel(print(P.wallName(), 0.3, 0.9, 'sign'), 0, 1.75, 0.0815, 1.8, 0.5)
        } else if (i % 3 === 0) box(wide[((i / 3) % 5) | 0], 0, 2.4, 1.4)
        else {
          box(tall[((i / 3) | 0) % 3], -0.75, 1.03, 1.456)
          box(tall[(((i / 3) | 0) + 1) % 3], 0.75, 1.03, 1.456)
        }
      })
  for (const s of [-1, 1])
    for (let z = -38; z <= 42; z += 16)
      b.at(s * WALL, 0, z + 0.9, -s * Q, () => {
        b.box(M.white, 0, 3.12, 0.07, 0.62, 0.24, 0.1, 0.006)
        b.panel(print(P.greenExit(), 0.4, 1.9, 'exit'), 0, 3.12, 0.1215, 0.58, 0.207)
      })
  void poly
  void HALF
  void PSD_X
  void GIRDER
}
