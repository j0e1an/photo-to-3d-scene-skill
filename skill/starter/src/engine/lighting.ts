// Real-time lights that sit on top of the baked GI, plus the reflection capture.
import * as THREE from 'three'
import { CubeRenderTarget, MeshBasicNodeMaterial, PMREMGenerator, type WebGPURenderer } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { float, mix, normalWorldGeometry, positionWorld, smoothstep, vec3 } from 'three/tsl'
import { ENV, FOG, KEY, LIGHT } from '../config'
import { dayU, nightMix } from './state'
import { FRAMES, sunBetween } from './sun'
import { envU, probeMean } from './materials'
import { lightmap } from './lightmap'
import { lampsLive } from './lamps'

export class Lighting {
  private cube: CubeRenderTarget
  private cam: THREE.CubeCamera
  private pmrem: THREE.RenderTarget
  private gen: PMREMGenerator
  private key: THREE.DirectionalLight
  private sun: THREE.DirectionalLight | null = null
  private skyU = { dir: TSL.uniform(new THREE.Vector3()), zenith: TSL.uniform(new THREE.Vector3()), horizon: TSL.uniform(new THREE.Vector3()), glow: TSL.uniform(new THREE.Vector3()), sun: TSL.uniform(new THREE.Vector3()) }
  private fog = new THREE.FogExp2(0x000000, 0.0045)

  constructor(
    private renderer: WebGPURenderer,
    private scene: THREE.Scene,
  ) {
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    scene.fog = this.fog
    scene.background = new THREE.Color(0x020203)
    this.gen = new PMREMGenerator(renderer as never)
    this.pmrem = this.gen.fromScene(new THREE.Scene(), 0, 0.1, 10, { size: 256 } as never) as never
    envU.tex = this.pmrem.texture
    scene.environment = this.pmrem.texture
    scene.environmentIntensity = 0.9
    this.cube = new CubeRenderTarget(384, { type: THREE.HalfFloatType, generateMipmaps: false })
    this.cam = new THREE.CubeCamera(0.1, 200, this.cube as never)
    this.cam.position.copy(envU.pos)

    // all ceiling luminaires as one overhead light: gives contact shadows the 0.6 m probes cannot resolve
    const H = 14,
      w = Math.max(-ENV.lo.x, ENV.hi.x) + 0.4,
      l = Math.max(-ENV.lo.z, ENV.hi.z) + 0.5
    const key = (this.key = new THREE.DirectionalLight(0xffffff, 1))
    key.position.set(1.5, H, 0)
    key.target.position.set(0, 0, 0)
    key.castShadow = true
    key.shadow.mapSize.set(4096, 1024)
    Object.assign(key.shadow.camera, { left: -l, right: l, top: w, bottom: -w, near: H - KEY.cut, far: H + 3 })
    key.shadow.radius = 5
    key.shadow.bias = -0.0006
    key.shadow.normalBias = 0.03
    key.shadow.autoUpdate = false
    key.shadow.needsUpdate = true
    // floor-facing surfaces only: walls already receive this light from the probes
    ;(key as never as { colorNode: unknown }).colorNode = mix(
      vec3(KEY.day[0], KEY.day[1], KEY.day[2]),
      vec3(KEY.night[0], KEY.night[1], KEY.night[2]),
      nightMix,
    )
      .mul(smoothstep(KEY.cut + 0.2, KEY.cut - 0.3, positionWorld.y))
      .mul(smoothstep(float(0.2), float(0.6), normalWorldGeometry.y))
      .mul(lightmap ? TSL.select(TSL.attribute('lm', 'vec2').x.lessThan(0), 1, 0) : 1) // light pictures hold these shadows already
    if (!lampsLive()) scene.add(key, key.target) // real lamps throw their own shadows
    if (LIGHT.sun) this.daylight()
    this.mood(0)
  }
  /** Parts that move and throw a shadow: draw the shadow picture again in every frame. */
  liveShadows() {
    this.key.shadow.autoUpdate = true
  }
  private daylight() {
    const lo = ENV.lo,
      hi = ENV.hi,
      r = Math.hypot(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z) / 2 + 3,
      s = (this.sun = new THREE.DirectionalLight(0xffffff, 1))
    s.castShadow = true
    s.shadow.mapSize.set(4096, 4096)
    Object.assign(s.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 48 + r })
    s.shadow.radius = 3
    s.shadow.bias = -0.00008
    s.shadow.normalBias = 0.012
    s.shadow.autoUpdate = false
    s.target.position.set((lo.x + hi.x) / 2, 0, (lo.z + hi.z) / 2)
    this.renderer.shadowMap.transmitted = true // coloured glass colours the sun
    this.scene.add(s, s.target)
    // the sky itself: the same formula as in scripts/bake.ts
    const m = new MeshBasicNodeMaterial(),
      U = this.skyU,
      d = TSL.normalize(TSL.positionWorld.sub(TSL.cameraPosition)),
      a = TSL.max(TSL.dot(d, U.dir), 0),
      up = TSL.max(d.y, 0)
    m.side = THREE.BackSide
    m.depthWrite = false
    m.fog = false
    m.colorNode = TSL.select(d.y.lessThan(0), U.horizon.mul(0.22), TSL.mix(U.horizon, U.zenith, TSL.pow(up, 0.42)).add(U.glow.mul(TSL.pow(a, 6).mul(0.35).add(TSL.pow(a, 40).mul(0.9))))).add(
      U.sun.mul(TSL.smoothstep(0.99996, 0.99999, a).mul(60)),
    )
    const dome = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 24), m)
    dome.name = 'sky dome'
    dome.renderOrder = -1
    dome.frustumCulled = false
    this.scene.add(dome)
  }
  private shadowAt = -9
  /** t: place on LIGHT.sun.path. */
  day(t: number) {
    if (!this.sun) return
    const s = sunBetween(t),
      U = this.skyU,
      V = (v: number[]) => new THREE.Vector3(v[0], v[1], v[2])
    dayU.value = Math.min(FRAMES - 1, Math.max(0, t))
    this.sun.position.copy(this.sun.target.position).addScaledVector(s.dir, 45)
    this.sun.color.setRGB(s.sun[0], s.sun[1], s.sun[2])
    U.dir.value.copy(s.dir)
    U.sun.value.copy(V(s.sun))
    U.zenith.value.copy(V(s.zenith))
    U.horizon.value.copy(V(s.horizon))
    U.glow.value.copy(V(s.glow))
    if (Math.abs(t - this.shadowAt) > 0.002) {
      this.shadowAt = t
      this.sun.shadow.needsUpdate = true
    }
  }
  mood(n: number) {
    nightMix.value = n
    const a = FOG.day,
      b = FOG.night
    this.fog.color.setRGB(a[0], a[1], a[2]).lerp(new THREE.Color(b[0], b[1], b[2]), n)
    this.fog.density = a[3] + (b[3] - a[3]) * n
  }
  private low = false
  /** Two floors: reflections of the one the visitor is on. true = it changed, take them again. */
  storey(y: number) {
    const e = (ENV as { below?: { pos: THREE.Vector3; lo: THREE.Vector3; hi: THREE.Vector3 } | null }).below
    if (!e || y < e.hi.y === this.low) return false
    this.low = !this.low
    const r = this.low ? e : ENV
    envU.at.value.copy(r.pos)
    envU.lo.value.copy(r.lo)
    envU.hi.value.copy(r.hi)
    this.cam.position.copy(r.pos)
    return true
  }
  /** Renders the lit scene to a cube and filters it; the result feeds specular only. */
  capture(night: number, hide: THREE.Object3D[]) {
    const vis = hide.map((o) => o.visible)
    hide.forEach((o) => {
      o.visible = false
    })
    for (let i = 0; i < 2; i++) {
      // second pass picks up reflections of reflections
      this.cam.update(this.renderer as never, this.scene)
      this.gen.fromCubemap(this.cube.texture, this.pmrem as never)
      envU.avg.value.copy(probeMean(night))
    }
    hide.forEach((o, i) => {
      o.visible = vis[i]
    })
  }
}
