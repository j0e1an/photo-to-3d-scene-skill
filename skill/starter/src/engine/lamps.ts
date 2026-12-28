// The lamps of a room as what they are: each shines from its own place, in its own beam, and throws its own shadows.
// The bake (scripts/bake.ts) leaves this straight light out and keeps what comes back from walls, floor and furniture.
import * as THREE from 'three'
import type { WebGPURenderer } from 'three/webgpu'
import { NodeMaterial } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { LEVELS } from '../config'
import type { AreaLight, Builder } from './kit'
import { nightMix } from './state'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any
/** More small lamps than this and all of them stay in the baked light, with one overhead light for the shadows (a hall, a station). */
const MOST = 25
/** Straight light within this angle to the lamp's axis is drawn live; between the two cosines the bake takes over. */
export const EDGE = [0.34, 0.5]
const SPREAD = 71, NEAR = 0.03, FAR = 14, TAN = Math.tan((SPREAD * Math.PI) / 180)

/** The lamps that are drawn live. The bake and the scene both ask here, so they agree. */
export function liveLamps(b: Builder): AreaLight[] {
  if (b.indoors.isEmpty()) return []
  const small = b.lights.filter((l) => l.u.length() < 0.16 && l.v.length() < 0.16)
  return small.length <= MOST ? small : []
}
const axisOf = (l: AreaLight) => (l.ball ? new THREE.Vector3(0, -1, 0) : l.n)

/** ?lamps=only shows nothing but the straight light of the lamps: to check their shadows */
export const lampsOnly = typeof location !== 'undefined' && new URLSearchParams(location.search).get('lamps') === 'only'
let baked = false
let lamps: AreaLight[] = []
let sheet: THREE.RenderTarget | null = null
let table: N = null
const proj: N = TSL.uniform(new THREE.Vector3(1, 1, 0))
export const lampsLive = () => lamps.length > 0

/** Older bakes hold the straight light of the lamps themselves: then nothing is added here. */
export async function loadLamps() {
  const r = await fetch(`${import.meta.env.BASE_URL}bake/lamps.json`)
  baked = r.ok && !r.headers.get('content-type')?.includes('html') && (await r.json()).live > 0
}
/** Before the materials are made. */
export function setLamps(b: Builder) {
  lamps = baked ? liveLamps(b) : []
  if (!lamps.length) return
  const side = Math.ceil(Math.sqrt(lamps.length)),
    tile = Math.floor(4096 / side)
  sheet = new THREE.RenderTarget(side * tile, side * tile, { depthBuffer: true })
  sheet.depthTexture = new THREE.DepthTexture(side * tile, side * tile, THREE.FloatType)
  sheet.depthTexture.minFilter = sheet.depthTexture.magFilter = THREE.NearestFilter
  sheet.texture.name = 'lamp shadows'
  table = TSL.uniformArray(
    lamps.flatMap((l) => {
      const a = axisOf(l), m = turn(a), x = new THREE.Vector3().setFromMatrixColumn(m, 0), y = new THREE.Vector3().setFromMatrixColumn(m, 1),
        [d, n] = LEVELS[l.fixture], size = 4 * l.u.length() * l.v.length() * (l.beam ? (l.beam + 2) / 2 : 1) / Math.PI,
        c = (k: number[]) => l.rad.map((r, i) => r * k[i] * size) as [number, number, number]
      return [new THREE.Vector4(...l.c.toArray(), Math.max(l.u.length(), l.v.length())), new THREE.Vector4(...x.toArray(), l.beam ?? 0), new THREE.Vector4(...y.toArray(), l.ball ? 1 : 0), new THREE.Vector4(...a.toArray(), 0), new THREE.Vector4(...c(d), 0), new THREE.Vector4(...c(n), 0)]
    }),
    'vec4',
  )
}
/** A camera that looks along the axis of the lamp. */
const turn = (a: THREE.Vector3) => new THREE.Matrix4().lookAt(new THREE.Vector3(), a, Math.abs(a.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0))

/** What each lamp sees. The lamps and the room stand still, so once is enough. */
export function drawLampShadows(renderer: WebGPURenderer, scene: THREE.Scene) {
  if (!sheet) return
  const side = Math.ceil(Math.sqrt(lamps.length)), tile = sheet.width / side,
    cam = new THREE.PerspectiveCamera(2 * SPREAD, 1, NEAR, FAR),
    m = new NodeMaterial(),
    hidden: THREE.Object3D[] = [],
    was = { over: scene.overrideMaterial, back: scene.background, target: renderer.getRenderTarget(), auto: renderer.autoClear }
  Object.assign(m, { isShadowPassMaterial: true, name: 'lamp shadow' })
  m.colorNode = TSL.vec4(0, 0, 0, 1)
  scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !o.castShadow && o.visible) (hidden.push(o), (o.visible = false))
  })
  scene.overrideMaterial = m
  scene.background = null
  sheet.scissorTest = true
  sheet.viewport.set(0, 0, sheet.width, sheet.height)
  sheet.scissor.copy(sheet.viewport)
  renderer.setRenderTarget(sheet)
  renderer.clear()
  renderer.autoClear = false
  lamps.forEach((l, i) => {
    cam.position.copy(l.c)
    cam.quaternion.setFromRotationMatrix(turn(axisOf(l)))
    cam.near = l.ball ? l.u.length() + 0.01 : NEAR // a glowing ball does not stand in its own light
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld(true)
    sheet!.viewport.set((i % side) * tile, Math.floor(i / side) * tile, tile, tile)
    sheet!.scissor.copy(sheet!.viewport)
    renderer.render(scene, cam)
    const e = cam.projectionMatrix.elements
    ;(table.array[i * 6 + 3] as THREE.Vector4).w = e[14]
    ;(table.array[i * 6 + 4] as THREE.Vector4).w = e[10]
  })
  proj.value.set(cam.coordinateSystem === THREE.WebGPUCoordinateSystem ? 1 : 2, cam.coordinateSystem === THREE.WebGPUCoordinateSystem ? 0 : 1, 0)
  renderer.autoClear = was.auto
  renderer.setRenderTarget(was.target)
  scene.overrideMaterial = was.over
  scene.background = was.back
  hidden.forEach((o) => (o.visible = true))
  m.dispose()
}

/** Straight light of all lamps at p for the normal n (E / pi, like the baked light). flat = the true normal of the surface, without its bumps. */
export function lampLight(p: N, n: N, flat: N): N {
  if (!lamps.length || !sheet) return TSL.vec3(0)
  const { vec2, vec3, float, int, dot, max, min, smoothstep, clamp, If, Loop } = TSL as N,
    side = Math.ceil(Math.sqrt(lamps.length)), map = sheet.depthTexture!, w = sheet.width / side,
    at = (i: N, k: number) => table.element(i.mul(6).add(k))
  return (TSL as N).Fn(() => {
    const sum = vec3(0).toVar(),
      spin = (TSL as N).interleavedGradientNoise((TSL as N).screenCoordinate.xy.add((TSL as N).float((TSL as N).frameId.mod(8)).mul(5.588238))).mul(6.2831853).toVar(),
      q = p.add(flat.mul(0.008)).toVar()
    Loop({ start: int(0), end: int(lamps.length), type: 'int', condition: '<', name: 'lamp' }, ({ lamp }: N) => {
      const a = at(lamp, 0).toVar(), x = at(lamp, 1).toVar(), y = at(lamp, 2).toVar(), z = at(lamp, 3).toVar(), day = at(lamp, 4).toVar(),
        e = a.xyz.sub(q).toVar(), r2 = max(dot(e, e), 0.01).toVar(), l = e.div(r2.sqrt()).toVar(),
        away = max(dot(l, z.xyz).negate(), 0).toVar(),
        // a lamp has a size: a surface that just turns away from its middle still sees its edge
        face = clamp(dot(n, l), 0, 1),
        light = TSL.mix(day.rgb, at(lamp, 5).rgb, nightMix)
          .mul(face.div(r2))
          .mul((TSL as N).select(y.w.greaterThan(0.5), float(1), away.mul((TSL as N).pow(max(away, 1e-3), x.w))))
          .mul(smoothstep(EDGE[0], EDGE[1], away))
          .toVar()
      If(light.g.greaterThan(0.0004), () => {
        const v = e.negate(), deep = dot(v, z.xyz).toVar(),
          mid = vec2(dot(v, x.xyz), dot(v, y.xyz)).div(deep.mul(TAN)).toVar(),
          tile = vec2(lamp.mod(int(side)), lamp.div(int(side))).toVar(),
          plane = dot(v, flat).toVar(),
          // the surface itself, seen from the lamp a little beside p: it must not shade itself
          limit = (o: N): N => {
            const s = mid.add(o).mul(TAN), k = dot(z.xyz.add(x.xyz.mul(s.x)).add(y.xyz.mul(s.y)), flat),
              d = (TSL as N).select(k.lessThan(-0.001), plane.div(min(k, -0.001)), deep.mul(3)).clamp(deep.mul(0.3), deep.mul(3))
            return d.sub(d.mul(0.004).add(0.006))
          },
          // how far the nearest thing on this line is from the lamp
          look = (o: N): N => {
            const c = clamp(mid.add(o), -1, 1), t = clamp(vec2(c.x.mul(0.5).add(0.5), float(0.5).sub(c.y.mul(0.5))), 0.6 / w, 1 - 0.6 / w)
            return z.w.div((TSL as N).texture(map, tile.add(t).div(side)).level(0).r.mul(proj.x).sub(proj.y).add(day.w))
          },
          dot2 = (i: N, m: number, r: N): N => {
            const k = float(i).mul(2.39996323).add(spin)
            return vec2(k.cos(), k.sin()).mul(float(i).add(0.5).div(m).sqrt()).mul(r)
          },
          wide = a.w.div(TAN).toVar(), // the lamp as seen from one metre
          near = float(0).toVar(), hits = float(0).toVar()
        // things that may stand in the way, then a blur that grows with their distance from the shadow: sharp at the foot, soft far away
        Loop({ start: int(0), end: int(12), type: 'int', condition: '<', name: 'i' }, ({ i }: N) => {
          const o = dot2(i, 12, wide.mul(float(4).sub(float(1).div(max(deep, 0.3))).clamp(0.05, 1.2))).toVar(), d = look(o).toVar()
          If(d.lessThan(limit(o)), () => {
            near.addAssign(d)
            hits.addAssign(1)
          })
        })
        If(hits.greaterThan(0), () => {
          const d = near.div(hits),
            blur = max(wide.mul(float(1).div(d).sub(float(1).div(deep))), 1.5 / w).toVar(),
            open = float(0).toVar()
          Loop({ start: int(0), end: int(28), type: 'int', condition: '<', name: 'j' }, ({ j }: N) => {
            const o = dot2(j, 28, min(blur, 0.25)).toVar()
            const m = limit(o)
            open.addAssign(smoothstep(m.sub(0.012), m, look(o)))
          })
          light.mulAssign(open.div(28))
        })
        sum.addAssign(light)
      })
    })
    return sum
  })()
}
