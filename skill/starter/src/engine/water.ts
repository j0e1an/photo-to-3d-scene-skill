// Water: a mirrored second picture of the room (planar reflection), ripples, and colour that deepens with the length of the way through it.
import * as THREE from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import * as TSL from 'three/tsl'
import type { Surf } from './kit'
import { timeU } from './state'

const { attribute, cameraPosition, clamp, dot, exp, float, length, max, normalize, positionWorld, pow, reflector, smoothstep, texture, vec2, vec3 } = TSL
/* eslint-disable @typescript-eslint/no-explicit-any */
type N = any

/** Water lies on its own layer: mirrors and the reflection cube do not see it. */
export const WATER_LAYER = 1
const mirrors: N[] = []
let depthCopy: THREE.DepthTexture | null = null
/** Call once with the visitor's camera. */
export function showWater(cam: THREE.PerspectiveCamera) {
  cam.layers.enable(WATER_LAYER)
  for (const m of mirrors) m.getVirtualCamera(cam).layers.disable(WATER_LAYER)
}
export function waterMaterial(s: Surf, noise: THREE.Texture, light: (p: N, n: N) => N): THREE.Material {
  const { depth, ripple, level, puddle } = s.water!,
    m = new MeshBasicNodeMaterial() as N,
    p: N = positionWorld
  const target = new THREE.Object3D()
  target.position.set(0, level, 0)
  target.rotation.x = -Math.PI / 2 // its z axis points up
  target.updateMatrixWorld()
  // slopes of two layers of small waves that drift across each other
  const wave = (scale: number, vx: number, vz: number): N =>
    (texture(noise, p.xz.mul(scale).add(vec2(timeU.mul(vx), timeU.mul(vz)))) as N).rg.sub(0.5)
  const slope: N = wave(0.21, 0.011, 0.007).add(wave(0.67, -0.017, 0.013).mul(0.6)).mul(ripple * 0.16).toVar()
  const n: N = normalize(vec3(slope.x, 1, slope.y)),
    away: N = cameraPosition.sub(p),
    dist: N = length(away),
    v: N = away.div(dist),
    nv: N = clamp(dot(n, v), 0.02, 1).toVar()
  const mirror: N = reflector({ target, resolutionScale: 0.5, bounces: false } as never)
  mirrors.push(mirror.reflector)
  mirror.uvNode = mirror.uvNode.add(slope.mul(clamp(float(1.6).div(dist), 0.05, 0.6)))
  const F: N = pow(nv.oneMinus(), 5).mul(0.98).add(0.02),
    full: N = float(depth).div(max(nv, 0.25))
  let path: N = full
  if (!puddle) {
    // the real way through the water, so that it is clear at the edge and round things that float
    depthCopy ??= new THREE.DepthTexture(1, 1, THREE.FloatType)
    const z: N = (TSL.viewportDepthTexture as N)(TSL.screenUV, null, depthCopy).r,
      behind: N = TSL.perspectiveDepthToViewZ(z, TSL.cameraNear, TSL.cameraFar).negate(),
      here: N = TSL.positionView.z.negate()
    path = clamp(behind.sub(here), 0, 30).mul(dist.div(max(here, 0.05)))
  }
  const through: N = exp(path.mul(-(s.water!.murk ?? 0.8))),
    body: N = attribute('color', 'vec3').mul(light(p, vec3(0, 1, 0)))
  const a: N = F.add(F.oneMinus().mul(through.oneMinus())).toVar()
  let cover: N = a
  if (puddle) {
    // an uneven film: deep in the middle, broken at the edge
    const uv: N = TSL.uv().sub(0.5).mul(2),
      edge: N = (texture(noise, p.xz.mul(0.35)) as N).r.sub(0.5).mul(1.5)
    cover = a.add(0.16).mul(smoothstep(0.95, 0.6, length(uv).add(edge)))
  }
  m.colorNode = min3(mirror.rgb.mul(F).add(body.mul(F.oneMinus()).mul(through.oneMinus())).div(max(a, 0.02)))
  m.opacityNode = cover
  m.transparent = true
  m.depthWrite = false
  m.customProgramCacheKey = () => `water|${depth}|${ripple}|${level}|${!!puddle}|${s.water!.murk ?? ''}`
  return m
}
const min3 = (c: N): N => TSL.min(c, vec3(40))

/** Lets a part made by buildMoving() float: call it from animate(). seed: any number, different for each thing. */
export function bob(o: THREE.Object3D, t: number, seed = 0, size = 1) {
  const f = (k: number) => Math.sin(t * k + seed * 2.4)
  o.position.y = (f(1.3) * 0.012 + f(0.7) * 0.01) * size
  o.position.x = f(0.21) * 0.05 * size
  o.position.z = f(0.17) * 0.05 * size
  o.rotation.set(f(1.1) * 0.03 * size, f(0.11) * 0.12, f(0.9) * 0.035 * size)
}
