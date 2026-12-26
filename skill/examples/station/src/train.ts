// Six-car set. Origin: middle of the train, floor level, nose towards -z.
import * as THREE from 'three'
import { CAR, CARS, DOOR_PITCH, RAIL_TOP } from './config'
import { Builder, S, print, roundRect, poly, type Surf } from './kit'
import { M, glow } from './shell'
import { P } from './art'

const RED = S(0x9f2a20, 0.17),
  REDSH = S(0x8f251c, 0.3),
  WHITE = S(0xd6d4cb, 0.25),
  SILL = -0.16,
  EAVE = 1.98,
  HW = 1.4
const IN = (c: number, r = 0.5, m = 0, gain = 0): Surf => ({
  kind: 'interior',
  color: c,
  rough: r,
  metal: m,
  gain,
  fixture: gain ? 'cab' : undefined,
})
const LEAF = 0.66,
  NOSE = 0.78
const roof = () => [
  [HW, EAVE],
  [1.385, 2.08],
  [1.32, 2.19],
  [1.18, 2.28],
  [0.9, 2.345],
  [0.45, 2.38],
  [0, 2.39],
]

export interface Service {
  dest: string
  next: string
  set: number
}
export const SERVICES: Service[] = [
  { dest: '荻窪', next: '次は 新宿', set: 140 },
  { dest: '池袋', next: '次は 新宿御苑前', set: 127 },
]
let run: Service = SERVICES[0]

export function buildTrain(b: Builder, service = SERVICES[0]) {
  run = service
  for (let c = 0; c < CARS; c++) b.at(0, 0, (c - (CARS - 1) / 2) * CAR, 0, () => car(b, c, c === 0 ? -1 : c === CARS - 1 ? 1 : 0))
}

function car(b: Builder, n: number, end: number) {
  const zA = -CAR / 2 + (end < 0 ? NOSE : 0.18),
    zB = CAR / 2 - (end > 0 ? NOSE : 0.18)
  const rr = roof(),
    top = poly([
      ...rr,
      ...rr
        .slice(0, -1)
        .reverse()
        .map((p) => [-p[0], p[1]]),
      [-1.33, EAVE],
      ...rr
        .slice(1)
        .reverse()
        .map((p) => [-(p[0] - 0.06), p[1] - 0.06])
        .reverse()
        .filter((_, i) => i < 6),
      [0, 2.32],
      ...rr
        .slice(1, -1)
        .reverse()
        .map((p) => [p[0] - 0.06, p[1] - 0.06]),
      [1.33, EAVE],
    ])
  b.profileXY(RED, top, zA, zB)
  b.span(S(0x5a5d5c, 0.7), -1.02, 1.02, 2.33, 2.372, zA + 0.3, zB - 0.3, 0.01)
  for (const z of [-4.3, 4.3]) {
    b.box(S(0x8b8e8c, 0.5), 0, 2.42, z, 1.7, 0.12, 2.6, 0.03)
    for (let i = 0; i < 12; i++) b.box(M.dark, 0, 2.482, z - 1.1 + i * 0.2, 1.3, 0.006, 0.09, 0)
  }
  const doors = [-1, 0, 1].map((k) => k * DOOR_PITCH)
  for (const s of [-1, 1]) {
    // side skin with true openings, outer then inner leaf
    const mk = (y0: number, y1: number, hole: number, cut = 0) => {
      const sh = poly([
        [zA + cut, y0],
        [zB - cut, y0],
        [zB - cut, y1],
        [zA + cut, y1],
      ])
      for (const z of doors) sh.holes.push(roundRect(LEAF * 2 + hole, 1.9 + hole, 0.05, z, 0.93, THREE.Path))
      const win = (z: number, w: number) => sh.holes.push(roundRect(w + hole, 0.92 + hole, 0.09, z, 1.27, THREE.Path))
      win(-3, 3.1)
      win(3, 3.1)
      if (end >= 0) win(-7.95, 1.0)
      if (end <= 0) win(7.95, 1.0)
      return sh
    }
    b.profileZY(RED, mk(SILL, EAVE, 0), s > 0 ? HW - 0.045 : -HW, s > 0 ? HW : -HW + 0.045)
    b.profileZY(
      IN(0xcac9c0),
      mk(-0.06, EAVE + 0.02, 0.03, 0.09),
      s > 0 ? HW - 0.075 : -HW + 0.06,
      s > 0 ? HW - 0.06 : -HW + 0.075,
    )
    b.span(REDSH, s > 0 ? HW - 0.04 : -HW + 0.01, s > 0 ? HW - 0.01 : -HW + 0.04, SILL - 0.36, SILL, zA + 0.3, zB - 0.3, 0.01)
    for (const [z, w] of [[-3, 3.1], [3, 3.1], ...(end >= 0 ? [[-7.95, 1]] : []), ...(end <= 0 ? [[7.95, 1]] : [])]) {
      b.box(M.glassDark, s * (HW - 0.022), 1.27, z, 0.006, 0.9, w - 0.02, 0)
      const fr = roundRect(w, 0.92, 0.09, z, 1.27)
      fr.holes.push(roundRect(w - 0.05, 0.87, 0.07, z, 1.27, THREE.Path))
      b.profileZY(M.rubber, fr, s > 0 ? HW - 0.04 : -HW - 0.002, s > 0 ? HW + 0.002 : -HW + 0.04)
      if (w > 2) b.box(M.steelDark, s * (HW - 0.022), 1.27, z, 0.03, 0.9, 0.05, 0.004)
    }
    // white band with the line's sine wave, broken at the doors
    for (const [z0, z1] of [
      [zA, -6.8],
      [-5.2, -0.8],
      [0.8, 5.2],
      [6.8, zB],
    ]) {
      b.span(WHITE, s > 0 ? HW : -HW - 0.0015, s > 0 ? HW + 0.0015 : -HW, 0.34, 0.6, z0, z1, 0)
      const N = Math.max(8, Math.round((z1 - z0) * 14)),
        a: number[][] = [],
        d: number[][] = []
      for (let i = 0; i <= N; i++) {
        const z = z0 + ((z1 - z0) * i) / N,
          y = 0.47 + Math.sin(z * 2.1) * 0.075
        a.push([z, y + 0.016])
        d.push([z, y - 0.016])
      }
      b.profileZY(
        S(0x24282a, 0.3),
        poly([...a, ...d.reverse()]),
        s > 0 ? HW + 0.0015 : -HW - 0.0025,
        s > 0 ? HW + 0.0025 : -HW - 0.0015,
      )
    }
    b.panel(print(P.trainLed(run.dest, '各停'), 0.2, 2.0, 'led'), s * (HW + 0.004), 1.885, 1.9, 0.62, 0.126, (s * Math.PI) / 2)
    b.panel(print(P.carNumber(`2${n}${run.set % 100}`), 0.3), s * (HW + 0.003), 0.16, 4.2, 0.4, 0.09, (s * Math.PI) / 2)
    for (const z of doors) {
      b.box(M.steel, s * (HW - 0.05), -0.012, z, 0.14, 0.024, LEAF * 2, 0.003)
      b.box(M.dark, s * (HW - 0.02), 1.915, z, 0.06, 0.05, 1.5, 0.006)
      b.disc(glow(0xd8532e, 1.4, 'cab'), s * (HW + 0.003), 1.93, z + 0.95, 0.028, (s * Math.PI) / 2, 0, 16)
    }
  }
  interior(b, n, doors, zA, zB, end)
  if (end) nose(b, end)
  else void 0
  for (const e of [-1, 1]) if (e !== end) gangway(b, e)
  running(b)
}

function interior(b: Builder, n: number, doors: number[], zA: number, zB: number, end: number) {
  const a = end < 0 ? zA + 1.6 : zA + 0.08,
    c = end > 0 ? zB - 1.6 : zB - 0.08
  b.span(IN(0x7d7a73, 0.4), -1.33, 1.33, -0.05, 0, zA, zB, 0)
  b.span(M.dark, -1.33, 1.33, -0.3, -0.05, zA, zB, 0)
  b.span(IN(0xd9d9d3, 0.55), -1.32, 1.32, 2.12, 2.14, zA, zB, 0)
  for (const s of [-1, 1]) {
    for (let z = a + 0.5; z < c - 1; z += 1.5)
      b.span(IN(0xf4f3ea, 0.5, 0, 4.2), s * 0.62 - 0.13, s * 0.62 + 0.13, 2.105, 2.121, z, z + 1.42, 0.002) // luminous ceiling
    b.geo(
      IN(0xcfcfc8),
      new THREE.BoxGeometry(0.34, 0.012, c - a),
      new THREE.Matrix4().makeRotationZ(s * -0.62).setPosition(s * 1.19, 2.04, (a + c) / 2),
    )
    for (const [z, L] of [[-3, 4.1], [3, 4.1], ...(end >= 0 ? [[-7.85, 1.5]] : []), ...(end <= 0 ? [[7.85, 1.5]] : [])]) {
      const moq = IN(0x6e2028, 0.94),
        sh = [
          [1.33, 0.4],
          [0.92, 0.42],
          [0.88, 0.37],
          [0.9, 0.3],
          [1.33, 0.28],
        ].map((p) => [p[0] * s, p[1]])
      b.at(0, 0, 0, 0, () => {
        b.profileXY(moq, poly(sh), z - L / 2, z + L / 2)
        b.profileXY(
          moq,
          poly(
            [
              [1.33, 0.4],
              [1.22, 0.42],
              [1.27, 0.8],
              [1.33, 0.8],
            ].map((p) => [p[0] * s, p[1]]),
          ),
          z - L / 2,
          z + L / 2,
        )
      })
      for (let q = 1; q < L / 0.47; q++)
        b.span(
          IN(0x48161c, 0.9),
          Math.min(s * 0.915, s * 1.3),
          Math.max(s * 0.915, s * 1.3),
          0.4185,
          0.4215,
          z - L / 2 + q * 0.47 - 0.004,
          z - L / 2 + q * 0.47 + 0.004,
          0,
        )
      for (const e of [-1, 1]) {
        b.span(
          IN(0xc4c5bf, 0.4),
          Math.min(s * 0.86, s * 1.33),
          Math.max(s * 0.86, s * 1.33),
          0.25,
          0.86,
          z + e * (L / 2 + 0.02) - 0.015,
          z + e * (L / 2 + 0.02) + 0.015,
          0.006,
        )
        b.box(M.glass, s * 1.095, 1.105, z + e * (L / 2 + 0.02), 0.46, 0.48, 0.01, 0)
        b.rod(
          IN(0xbfc1be, 0.25, 0.85),
          [s * 0.86, 1.355, z + e * (L / 2 + 0.02)],
          [s * 1.33, 1.355, z + e * (L / 2 + 0.02)],
          0.011,
          10,
        )
        b.rod(
          IN(0xbfc1be, 0.25, 0.85),
          [s * 0.84, 0.25, z + e * (L / 2 + 0.02)],
          [s * 0.84, 2.11, z + e * (L / 2 + 0.02)],
          0.016,
          10,
        )
      }
      if (L > 3) b.rod(IN(0xbfc1be, 0.25, 0.85), [s * 0.84, 0.36, z], [s * 0.84, 2.11, z], 0.016, 10)
      // grab rail and triangular hanging straps
      b.rod(IN(0xbfc1be, 0.25, 0.85), [s * 0.78, 1.86, z - L / 2], [s * 0.78, 1.86, z + L / 2], 0.014, 8)
      for (let t = -L / 2 + 0.25; t < L / 2 - 0.1; t += 0.38) {
        b.box(IN(0x3c4144, 0.6), s * 0.78, 1.765, z + t, 0.006, 0.17, 0.026, 0)
        b.at(s * 0.78, 1.62, z + t, 0, () => {
          const T = [
            [0, 0.07],
            [0.062, -0.04],
            [-0.062, -0.04],
          ]
          for (let i = 0; i < 3; i++) {
            const p = T[i],
              q = T[(i + 1) % 3]
            b.rod(IN(0xe3e1d8, 0.35), [0, p[1], p[0]], [0, q[1], q[0]], 0.0065, 6)
          }
        })
      }
      b.rod(IN(0xbfc1be, 0.25, 0.85), [s * 1.12, 1.78, z - L / 2], [s * 1.12, 1.78, z + L / 2], 0.012, 8)
      b.span(
        IN(0xbfc1be, 0.3, 0.7),
        Math.min(s * 1.12, s * 1.33),
        Math.max(s * 1.12, s * 1.33),
        1.755,
        1.765,
        z - L / 2,
        z + L / 2,
        0,
      )
    }
    for (const z of doors)
      b.at(s * 1.335, 1.97, z, (-s * Math.PI) / 2, () => {
        b.box(IN(0x24292b, 0.3), 0, 0, 0.02, 1.0, 0.16, 0.05, 0.006)
        b.panel(print(P.trainLed(run.next, run.next.length > 6 ? '' : 'Next'), 0.2, 1.4, 'led'), -0.02, 0, 0.047, 0.62, 0.126)
      })
  }
  for (let i = 0; i < 5; i++) {
    const z = -6 + i * 3 + 0.7
    b.box(IN(0x55595a, 0.5), 0, 2.09, z, 0.56, 0.02, 0.02, 0)
    for (const r of [0, Math.PI])
      b.at(0, 1.9, z, r, () => b.panel({ ...print(P.strapAd(i + n), 0.5, 0.75, 'cab') }, 0, 0, 0.003, 0.52, 0.36))
  }
  if (end) b.span(IN(0xc4c5bf, 0.45), -1.33, 1.33, 0, 2.12, end < 0 ? a - 0.04 : c, end < 0 ? a : c + 0.04, 0)
}

function gangway(b: Builder, e: number) {
  const z = e * (CAR / 2 - 0.18),
    out = [
      [-HW, SILL - 0.1],
      [HW, SILL - 0.1],
      ...roof(),
      ...roof()
        .slice(0, -1)
        .reverse()
        .map((p) => [-p[0], p[1]]),
    ],
    sh = poly(out)
  sh.holes.push(roundRect(0.8, 1.85, 0.06, 0, 0.93, THREE.Path))
  b.profileXY(REDSH, sh, Math.min(z + e * 0.004, z - e * 0.07), Math.max(z + e * 0.004, z - e * 0.07))
  const bel = roundRect(1.2, 2.16, 0.1, 0, 0.94)
  bel.holes.push(roundRect(0.86, 1.9, 0.06, 0, 0.93, THREE.Path))
  for (let i = 0; i < 3; i++)
    b.profileXY(S(0x202426, 0.85), bel, z + e * (i * 0.06) + (e < 0 ? -0.045 : 0), z + e * (i * 0.06) + (e < 0 ? 0 : 0.045))
  b.box(M.steelDark, 0, -0.45, z + e * 0.09, 0.2, 0.2, 0.3)
}

function running(b: Builder) {
  for (const z of [-5.9, 5.9]) {
    for (const s of [-1, 1]) {
      b.box(M.dark, s * 0.95, -0.68, z, 0.12, 0.2, 2.7, 0.02)
      b.rod(S(0x33383a, 0.7), [s * 0.95, -0.5, z], [s * 0.95, -0.3, z], 0.2, 18)
    }
    b.box(M.dark, 0, -0.66, z, 1.9, 0.18, 0.4)
    for (const w of [-1.05, 1.05]) {
      b.rod(M.steelDark, [-0.8, RAIL_TOP + 0.43, z + w], [0.8, RAIL_TOP + 0.43, z + w], 0.075, 12)
      for (const s of [-1, 1]) {
        b.rod(S(0x77716a, 0.3, 0.85), [s * 0.71, RAIL_TOP + 0.43, z + w], [s * 0.835, RAIL_TOP + 0.43, z + w], 0.43, 32)
        b.rod(M.steelDark, [s * 0.68, RAIL_TOP + 0.43, z + w], [s * 0.715, RAIL_TOP + 0.43, z + w], 0.458, 32)
        b.box(M.dark, s * 0.97, RAIL_TOP + 0.43, z + w, 0.16, 0.24, 0.26, 0.03)
      }
    }
  }
  for (const [x, z, w, l, h] of [
    [0.75, 0.6, 1.1, 2.6, 0.48],
    [-0.75, -0.8, 1.1, 2.2, 0.42],
    [-0.7, 1.9, 1, 1.4, 0.5],
    [0.7, -2.2, 1.0, 1.6, 0.46],
  ])
    b.box(S(0x4b5051, 0.65), x, -0.32 - h / 2, z, w, h, l, 0.02)
}

function nose(b: Builder, e: number) {
  // the body outline collapses onto a shallow dome, so the shoulder joins the side skin exactly
  const base = [
      [0, SILL - 0.3],
      [0.7, SILL - 0.3],
      [1.22, SILL - 0.28],
      [HW - 0.03, SILL - 0.14],
      [HW, SILL],
      [HW, 0.3],
      [HW, 0.8],
      [HW, 1.3],
      [HW, 1.7],
      ...roof(),
    ],
    outl = [
      ...base,
      ...base
        .slice(1, -1)
        .reverse()
        .map((p) => [-p[0], p[1]]),
    ]
  const cx = 0,
    cy = 0.95,
    z0 = CAR / 2 - NOSE,
    Rg = 18,
    m = outl.length,
    pos: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  const dome = (r: number) => z0 + NOSE * (1 - Math.pow(r, 3.4)) * 0.97 + 0.02 * (1 - r)
  for (let i = 0; i <= Rg; i++) {
    const r = 1 - (i / Rg) ** 1.5
    for (const p of outl) {
      const x = cx + (p[0] - cx) * r,
        y = cy + (p[1] - cy) * r
      pos.push(x, y, dome(r))
      uv.push(x / 2.9 + 0.5, (y + 0.5) / 2.9)
    }
  }
  for (let i = 0; i < Rg; i++)
    for (let j = 0; j < m; j++) {
      const a = i * m + j,
        c = i * m + ((j + 1) % m)
      idx.push(a, c, c + m, a, c + m, a + m)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  const face = P.mk(1024, 1024, (c, w, h) => {
    const X = (x: number) => (x / 2.9 + 0.5) * w,
      Y = (y: number) => h - ((y + 0.5) / 2.9) * h,
      sc = w / 2.9
    c.fillStyle = '#a82c21'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#101416'
    c.beginPath()
    c.roundRect(X(-1.2), Y(2.12), 2.4 * sc, 1.42 * sc, [0.42 * sc, 0.42 * sc, 0.3 * sc, 0.3 * sc])
    c.fill()
    const s = c.createLinearGradient(0, Y(2.1), 0, Y(0.75))
    s.addColorStop(0, 'rgba(120,140,145,.16)')
    s.addColorStop(1, 'rgba(20,26,30,0)')
    c.fillStyle = s
    c.fillRect(X(-1.1), Y(1.75), 2.2 * sc, sc)
    c.strokeStyle = 'rgba(70,78,80,.8)'
    c.lineWidth = 5
    c.strokeRect(X(0.18), Y(2.1), 0.8 * sc, 2.15 * sc)
    c.fillStyle = '#d6d4cb'
    c.beginPath()
    c.moveTo(X(-1.4), Y(0.42))
    c.quadraticCurveTo(X(0), Y(0.2), X(1.4), Y(0.42))
    c.lineTo(X(1.4), Y(0.3))
    c.quadraticCurveTo(X(0), Y(0.06), X(-1.4), Y(0.3))
    c.fill()
    c.font = `500 ${0.13 * sc}px Lat`
    c.fillStyle = '#dedbd2'
    c.textAlign = 'center'
    c.fillText(`20${run.set % 100}`, X(-0.75), Y(0.1))
    P.weather(c, w, h, 1, 0.55)
  })
  b.at(0, 0, 0, e < 0 ? Math.PI : 0, () => {
    b.geo(print(face, 0.16), g)
    const at = (x: number, y: number) => {
      // point on the dome for a given (x, y)
      let lo = 0,
        hi = 1
      for (let k = 0; k < 24; k++) {
        const r = (lo + hi) / 2
        inside(outl, (x - cx) / r + cx, (y - cy) / r + cy) ? (hi = r) : (lo = r)
      }
      return dome(hi)
    }
    b.at(0, 1.93, at(0, 1.93) - 0.02, 0, () => {
      b.box(M.rubber, 0, 0, 0, 0.86, 0.21, 0.08, 0.01)
      b.panel(print(P.trainLed(run.dest, '各停'), 0.2, 2.6, 'led'), 0, 0, 0.0415, 0.82, 0.166)
    })
    for (const s of [-1, 1]) {
      const y = 1.91,
        x = s * 0.78,
        z = at(Math.abs(x), y)
      b.at(x, y, z - 0.02, s * 0.2, () => {
        b.geo(M.rubber, new THREE.BoxGeometry(0.36, 0.19, 0.09))
        b.geo(M.steel, new THREE.TorusGeometry(0.07, 0.008, 8, 28), new THREE.Matrix4().setPosition(s * 0.08, 0, 0.047))
        b.disc(glow(e < 0 ? 0xfff2d8 : 0x3a3a38, e < 0 ? 46 : 0.05, 'cab'), s * 0.08, 0, 0.047, 0.066, 0, 0, 28)
        b.disc(glow(e < 0 ? 0x5a1812 : 0xe0301c, e < 0 ? 0.05 : 7, 'cab'), -s * 0.1, 0, 0.047, 0.045, 0, 0, 24)
      })
    }
    b.tube(
      M.rubber,
      [
        [-0.25, 0.78, at(0.25, 0.78) + 0.03],
        [-0.5, 1.1, at(0.5, 1.1) + 0.035],
        [-0.7, 1.45, at(0.7, 1.45) + 0.035],
      ],
      0.011,
      18,
      6,
    )
    b.box(M.dark, 0, -0.62, z0 + 0.25, 2.2, 0.34, 0.5, 0.06)
    b.box(M.steelDark, 0, -0.42, z0 + 0.62, 0.26, 0.24, 0.36, 0.03)
  })
}
function inside(p: number[][], x: number, y: number) {
  let c = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c
  return c
}

/** Saloon door leaves on side `side` which open towards `dir`. */
export function buildTrainLeaves(b: Builder, side: number, dir: number) {
  for (let c = 0; c < CARS; c++)
    for (const k of [-1, 0, 1])
      b.at(0, 0, (c - (CARS - 1) / 2) * CAR + k * DOOR_PITCH, 0, () => {
        const z = (dir * LEAF) / 2,
          sh = roundRect(LEAF - 0.006, 1.87, 0.02, z, 0.935)
        sh.holes.push(roundRect(0.42, 0.95, 0.07, z, 1.24, THREE.Path))
        const x0 = side > 0 ? HW - 0.052 : -HW + 0.02,
          x1 = side > 0 ? HW - 0.02 : -HW + 0.052
        b.profileZY(RED, sh, side > 0 ? x0 + 0.014 : x0, side > 0 ? x1 : x1 - 0.014)
        b.profileZY(IN(0xcfcec6, 0.35), sh, side > 0 ? x0 : x1 - 0.014, side > 0 ? x0 + 0.014 : x1)
        const fr = roundRect(0.44, 0.97, 0.075, z, 1.24)
        fr.holes.push(roundRect(0.405, 0.935, 0.06, z, 1.24, THREE.Path))
        b.profileZY(M.rubber, fr, x0 - 0.002, x1 + 0.002)
        b.box(M.glassDark, (x0 + x1) / 2, 1.24, z, 0.005, 0.95, 0.42, 0)
        b.box(M.rubber, (x0 + x1) / 2, 0.935, dir * 0.004, 0.034, 1.86, 0.012, 0)
        b.panel(
          print(P.psdGlass(), 0.4),
          side > 0 ? x1 + 0.0015 : x0 - 0.0015,
          0.98,
          z + dir * 0.09,
          0.1,
          0.1,
          (side * Math.PI) / 2,
        )
      })
}
export const TRAIN_LEAF_TRAVEL = 0.63
