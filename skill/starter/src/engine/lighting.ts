// Real-time lights that sit on top of the baked GI, plus the reflection capture.
import * as THREE from 'three'
import { CubeRenderTarget, PMREMGenerator, type WebGPURenderer } from 'three/webgpu'
import { float, mix, normalWorldGeometry, positionWorld, smoothstep, vec3 } from 'three/tsl'
import { ENV, FOG, KEY } from '../config'
import { nightMix } from './state'
import { envU, probeMean } from './materials'

export class Lighting {
  private cube: CubeRenderTarget
  private cam: THREE.CubeCamera
  private pmrem: THREE.RenderTarget
  private gen: PMREMGenerator
  private key: THREE.DirectionalLight
  private fog = new THREE.FogExp2(0x000000, 0.0045)

  constructor(private renderer: WebGPURenderer, private scene: THREE.Scene) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
    scene.fog = this.fog; scene.background = new THREE.Color(0x020203)
    this.gen = new PMREMGenerator(renderer as never)
    this.pmrem = this.gen.fromScene(new THREE.Scene(), 0, 0.1, 10, { size: 256 } as never) as never
    envU.tex = this.pmrem.texture; scene.environment = this.pmrem.texture; scene.environmentIntensity = 0.9
    this.cube = new CubeRenderTarget(384, { type: THREE.HalfFloatType, generateMipmaps: false })
    this.cam = new THREE.CubeCamera(0.1, 200, this.cube as never); this.cam.position.copy(envU.pos)

    // all ceiling luminaires as one overhead light: gives contact shadows the 0.6 m probes cannot resolve
    const H = 14, w = Math.max(-ENV.lo.x, ENV.hi.x) + 0.4, l = Math.max(-ENV.lo.z, ENV.hi.z) + 0.5
    const key = this.key = new THREE.DirectionalLight(0xffffff, 1)
    key.position.set(1.5, H, 0); key.target.position.set(0, 0, 0); key.castShadow = true
    key.shadow.mapSize.set(4096, 1024); Object.assign(key.shadow.camera, { left: -l, right: l, top: w, bottom: -w, near: H - KEY.cut, far: H + 3 })
    key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; key.shadow.autoUpdate = false; key.shadow.needsUpdate = true
    // floor-facing surfaces only: walls already receive this light from the probes
    ;(key as never as { colorNode: unknown }).colorNode = mix(vec3(KEY.day[0], KEY.day[1], KEY.day[2]), vec3(KEY.night[0], KEY.night[1], KEY.night[2]), nightMix)
      .mul(smoothstep(KEY.cut + 0.2, KEY.cut - 0.3, positionWorld.y)).mul(smoothstep(float(0.2), float(0.6), normalWorldGeometry.y))
    scene.add(key, key.target)
    this.mood(0)
  }
  mood(n: number) {
    nightMix.value = n; const a = FOG.day, b = FOG.night
    this.fog.color.setRGB(a[0], a[1], a[2]).lerp(new THREE.Color(b[0], b[1], b[2]), n); this.fog.density = a[3] + (b[3] - a[3]) * n
  }
  /** Renders the lit scene to a cube and filters it; the result feeds specular only. */
  capture(night: number, hide: THREE.Object3D[]) {
    const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false })
    for (let i = 0; i < 2; i++) { // second pass picks up reflections of reflections
      this.cam.update(this.renderer as never, this.scene)
      this.gen.fromCubemap(this.cube.texture, this.pmrem as never)
      envU.avg.value.copy(probeMean(night))
    }
    hide.forEach((o, i) => { o.visible = vis[i] })
  }
}
