// The sun and a clear sky as plain numbers: the baker, the real-time light and the visible sky all use these, so they always agree.
import * as THREE from 'three'
import { LIGHT } from '../config'

const mixN = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t),
  ease = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
export interface SunState {
  dir: THREE.Vector3 // towards the sun
  sun: number[] // irradiance on a surface that faces it
  zenith: number[] // radiance of the sky
  horizon: number[]
  glow: number[] // brightening round the sun
}
/** az: 0 = -z, 90 = +x, 180 = +z, 270 = -x. el: height above the horizon, in degrees. */
export function sunAt(az: number, el: number): SunState {
  const a = (az * Math.PI) / 180,
    e = (el * Math.PI) / 180,
    k = LIGHT.sun?.strength ?? 8,
    day = ease(-8, 16, el),
    up = ease(-3, 4, el),
    red = Math.exp(-Math.max(el, 0) / 9)
  const sky = (LIGHT.sun?.sky ?? 1) * k * 0.09
  return {
    dir: new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)),
    sun: mixN([1, 0.95, 0.87], [1, 0.5, 0.2], red).map((v) => v * k * up * (0.35 + 0.65 * ease(0, 30, el))),
    zenith: mixN([0.012, 0.018, 0.045], [0.36, 0.62, 1.15], day).map((v) => v * sky),
    horizon: mixN([0.03, 0.035, 0.06], mixN([0.95, 1.05, 1.15], [1.5, 0.8, 0.45], red), day).map((v) => v * sky),
    glow: mixN([0.9, 0.85, 0.75], [1.6, 0.75, 0.3], red).map((v) => v * sky * up),
  }
}
export const FRAMES = LIGHT.sun ? LIGHT.sun.path.length : 0
/** t from 0 to FRAMES - 1 along LIGHT.sun.path. */
export function sunBetween(t: number): SunState {
  const p = LIGHT.sun!.path,
    i = Math.min(p.length - 1, Math.max(0, Math.floor(t))),
    j = Math.min(p.length - 1, i + 1),
    f = Math.min(1, Math.max(0, t - i))
  const turn = ((((p[j][0] - p[i][0]) % 360) + 540) % 360) - 180
  return sunAt(p[i][0] + turn * f, p[i][1] + (p[j][1] - p[i][1]) * f)
}
/** One box of baked light: the room itself, and the small boxes of LIGHT.fine. */
export interface Grid {
  nx: number
  ny: number
  nz: number
  pitch: number
  origin: THREE.Vector3
}
export const fineGrids = (): Grid[] =>
  LIGHT.fine.map((f) => {
    const n = [0, 1, 2].map((k) => Math.max(2, Math.ceil((f.hi[k] - f.lo[k]) / f.pitch) + 1))
    if (n[0] * n[1] * n[2] > 90000) throw new Error(`LIGHT.fine: this box has ${n[0] * n[1] * n[2]} points, at most 90000. Make it smaller or its pitch larger`)
    return { nx: n[0], ny: n[1], nz: n[2], pitch: f.pitch, origin: new THREE.Vector3(...f.lo) }
  })
