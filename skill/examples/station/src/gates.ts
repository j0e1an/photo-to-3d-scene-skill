// Half-height platform screen doors, one 6 m module per train door.
import { DOOR_PITCH, HALF, PSD_X } from './config'
import { Builder, S, print } from './kit'
import { M, glow } from './shell'
import { P } from './art'

export const DOORS = Array.from({ length: 18 }, (_, i) => -51 + i * DOOR_PITCH)
const H = 1.3

export function buildGates(b: Builder) {
  for (const s of [-1, 1])
    DOORS.forEach((z, k) =>
      b.at(s * PSD_X, 0, z, s > 0 ? 0 : Math.PI, () => {
        for (const e of [-1, 1]) {
          const c = e * 1.585,
            v = (k * 2 + (e > 0 ? 1 : 0) + (s > 0 ? 1 : 0)) % 3
          // door pocket cabinet
          b.box(M.enamel, 0, 0.1 + (H - 0.16) / 2, c, 0.2, H - 0.16, 1.15, 0.012)
          b.panel(
            print(P.psdFascia(`${Math.floor(k / 3) + 1}-${(k % 3) + 1}`, v), 0.36),
            -0.1012,
            0.68,
            c,
            1.1,
            1.1,
            -Math.PI / 2,
          )
          b.panel(print(P.cabinet('#b3b7b2', v, 512, 512), 0.42), 0.1012, 0.68, c, 1.1, 1.1, Math.PI / 2)
          b.box(M.dark, 0.0, H - 0.035, c, 0.225, 0.05, 1.17, 0.014)
          b.box(M.rubber, 0, 0.05, c, 0.215, 0.1, 1.16, 0.008)
          b.box(glow(0x57c98a, 1.7, 'led'), -0.114, H - 0.035, c - e * 0.4, 0.004, 0.018, 0.16, 0)
          for (const q of [-0.5, 0.5]) {
            b.box(M.steelDark, -0.135, 0.006, c + q, 0.06, 0.012, 0.09, 0.002)
            b.bolt(M.steel, -0.14, 0.012, c + q, 0.012, 0.01)
          }
          b.box(M.dark, -0.11, 0.98, c - e * 0.53, 0.03, 0.12, 0.05, 0.008)
          b.box(S(0x5b1712, 0.15), -0.126, 0.98, c - e * 0.53, 0.004, 0.05, 0.025, 0)
          // fixed glazed bay out to the module joint
          const g0 = 2.17,
            w = 0.83,
            gc = e * (g0 + w / 2)
          b.box(M.enamel, 0, 0.17, gc, 0.12, 0.2, w, 0.006)
          b.box(M.enamel, 0, 1.17, gc, 0.12, 0.09, w, 0.01)
          b.box(M.enamelRed, -0.0615, 1.17, gc, 0.002, 0.05, w, 0)
          b.box(M.rubber, 0, 0.035, gc, 0.13, 0.07, w, 0.004)
          b.box(M.glass, 0, 0.7, gc, 0.01, 0.86, w - 0.03, 0)
          b.box(M.steel, 0, 0.7, e * 2.985, 0.05, 0.86, 0.03, 0.003)
        }
        // threshold plate between the pockets
        b.box(M.steelDark, 0, 0.003, 0, 0.2, 0.006, 2.02, 0.001)
        for (let i = 0; i < 5; i++) b.box(M.steel, -0.07 + i * 0.035, 0.0065, 0, 0.012, 0.004, 2.0, 0)
        // tactile pad, boarding marks and queue sticker on the platform side
        b.span(M.tactile, -0.69, -0.39, 0.0005, 0.0028, -0.75, 0.75, 0)
        if (k % 2 === 0) b.panel(print(P.floorQueue(), 0.55), -1.02, 0.0016, 1.45, 0.62, 0.354, -Math.PI / 2, -Math.PI / 2)
        for (const q of [-0.62, 0, 0.62]) b.box(S(0xbfbeb6, 0.6), -1.2, 0.0008, q, 0.34, 0.0016, 0.05, 0)
      }),
    )
  // end returns that close the line of doors
  for (const s of [-1, 1])
    for (const e of [-1, 1])
      b.span(
        M.enamel,
        s * PSD_X - 0.06,
        s * PSD_X + 0.06,
        0,
        1.2,
        Math.min(e * 54.02, e * (HALF - 0.75)),
        Math.max(e * 54.02, e * (HALF - 0.75)),
        0.006,
      )
}

/** Door leaves of one side that slide towards `dir` (local z) when opening. */
export function buildLeaves(b: Builder, side: number, dir: number) {
  for (const z of DOORS)
    b.at(side * PSD_X, 0, z, side > 0 ? 0 : Math.PI, () => {
      const c = dir * 0.5,
        w = 0.985
      b.box(M.enamel, 0, 0.17, c, 0.045, 0.3, w, 0.005)
      b.box(M.enamel, 0, 1.13, c, 0.045, 0.11, w, 0.005)
      b.box(M.enamelRed, -0.0232, 1.13, c, 0.002, 0.05, w, 0)
      for (const q of [-1, 1]) b.box(M.enamel, 0, 0.7, c + q * (w / 2 - 0.03), 0.045, 0.8, 0.06, 0.005)
      b.box(M.yellow, -0.0235, 0.7, dir * 0.03, 0.002, 1.0, 0.03, 0)
      b.box(M.rubber, 0, 0.65, dir * 0.006, 0.05, 1.26, 0.013, 0.003)
      b.box(M.glass, 0, 0.7, c, 0.008, 0.78, w - 0.12, 0)
      b.panel(print(P.psdGlass(), 0.4), -0.0062, 0.9, c + dir * 0.28, 0.17, 0.17, -Math.PI / 2)
    })
}
export const LEAF_TRAVEL = 0.985
