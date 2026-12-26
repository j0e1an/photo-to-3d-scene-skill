// Real-time lights that sit on top of the baked GI, plus the reflection capture.
import * as THREE from 'three'
import { CubeRenderTarget, PMREMGenerator, type WebGPURenderer } from 'three/webgpu'
import { abs, fract, mix, normalWorldGeometry, positionWorld, smoothstep, vec3, float, mod, floor } from 'three/tsl'
import { B1F, HALF, nightMix } from './config'
import { envU, probeMean } from './materials'

export class Lighting {
  private cube: CubeRenderTarget
  private cam: THREE.CubeCamera
  private pmrem: THREE.RenderTarget
  private gen: PMREMGenerator
  private key: THREE.DirectionalLight
  private spill: THREE.SpotLight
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
    this.cam = new THREE.CubeCamera(0.1, 160, this.cube as never)
    this.cam.position.copy(envU.pos)

    // the luminaire rows as one long soft-shadowed key; it follows the bays that are actually lit
    const key = (this.key = new THREE.DirectionalLight(0xffffff, 1))
    key.position.set(1.5, 14, 0)
    key.target.position.set(0, 0, 0)
    key.castShadow = true
    key.shadow.mapSize.set(4096, 1024)
    Object.assign(key.shadow.camera, { left: -HALF, right: HALF, top: 8.6, bottom: -8.6, near: 14 - 3.34, far: 17 })
    key.shadow.radius = 5
    key.shadow.bias = -0.0006
    key.shadow.normalBias = 0.03
    key.shadow.autoUpdate = false
    key.shadow.needsUpdate = true
    const p = positionWorld,
      alt = mod(floor(p.z.div(4)), 2),
      bay = smoothstep(0.02, 0.3, fract(p.z.div(4))).mul(smoothstep(0.98, 0.7, fract(p.z.div(4))))
    const inside = smoothstep(HALF, HALF - 1.5, abs(p.z))
      .mul(smoothstep(3.7, 3.2, p.y))
      .mul(smoothstep(6.4, 4.4, abs(p.x)).mul(0.65).add(0.35))
    ;(key as never as { colorNode: unknown }).colorNode = mix(
      vec3(0.44, 0.44, 0.42),
      vec3(0.17, 0.19, 0.2)
        .mul(mix(1.0, 0.12, alt))
        .mul(bay.mul(0.6).add(0.4)),
      nightMix,
    )
      .mul(inside)
      .mul(smoothstep(float(0.2), float(0.6), normalWorldGeometry.y)) // walls get theirs from the probes
    // warm light falling down the stairwell from B1F
    const s = (this.spill = new THREE.SpotLight(0xffe0b6, 60, 17, 0.62, 0.7, 1.6))
    s.position.set(0, B1F + 2.9, -8.4)
    s.target.position.set(0, 0, 0.4)
    s.castShadow = true
    s.shadow.mapSize.set(1024, 1024)
    s.shadow.radius = 4
    s.shadow.bias = -0.0008
    s.shadow.normalBias = 0.02
    s.shadow.camera.near = 0.4
    s.shadow.autoUpdate = false
    s.shadow.needsUpdate = true
    scene.add(key, key.target, s, s.target)
    this.mood(0)
  }
  mood(n: number) {
    nightMix.value = n
    this.spill.intensity = THREE.MathUtils.lerp(46, 26, n)
    this.fog.color.setRGB(0.046, 0.047, 0.046).lerp(new THREE.Color(0.011, 0.012, 0.0135), n)
    this.fog.density = 0.0045 + 0.001 * n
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
