// Hand torch (key F): a real-time spot light with shadow, plus one bounce. A few rays are traced from the lamp on the processor;
// every place they hit becomes a small light source for the shader. Walls in the way are not tested for the bounce, so it only reaches 6 m.
import * as THREE from 'three'
import * as TSL from 'three/tsl'

const { clamp, dot, float, length, max, normalize, smoothstep, uniform, uniformArray, vec3 } = TSL
/* eslint-disable @typescript-eslint/no-explicit-any */
type N = any
const RAYS = 7,
  POWER = 55, // candela
  ANGLE = 0.4
const at = Array.from({ length: RAYS }, () => new THREE.Vector4()),
  facing = Array.from({ length: RAYS }, () => new THREE.Vector4()),
  flux = Array.from({ length: RAYS }, () => new THREE.Vector4())
const atU: N = uniformArray(at as never),
  facingU: N = uniformArray(facing as never),
  fluxU: N = uniformArray(flux as never)
export const torchU = { pos: uniform(new THREE.Vector3()), dir: uniform(new THREE.Vector3(0, 0, -1)), on: uniform(0) }

/** Irradiance at p from the bounce. */
export function torchLight(p: N, n: N): N {
  let e: N = vec3(0)
  for (let i = 0; i < RAYS; i++) {
    const d: N = atU.element(i).xyz.sub(p),
      r: N = length(d),
      l: N = d.div(max(r, 0.05))
    e = e.add(
      fluxU
        .element(i)
        .xyz.mul(clamp(dot(n, l).mul(0.85).add(0.15), 0, 1))
        .mul(clamp(dot(facingU.element(i).xyz, l.negate()), 0, 1))
        .mul(smoothstep(6, 3, r))
        .div(r.mul(r).add(0.25).mul(Math.PI)),
    )
  }
  return e
}
/** Brightness of the air in the beam, for the dust. */
export function torchBeam(p: N): N {
  const d: N = p.sub(torchU.pos),
    r: N = max(length(d), 0.3)
  return smoothstep(Math.cos(ANGLE), Math.cos(ANGLE * 0.5), dot(normalize(d), torchU.dir)).mul(torchU.on).mul(POWER).div(r.mul(r)).mul(float(0.02))
}

export class Torch {
  on = false
  private lamp = new THREE.SpotLight(0xfff0dc, 0, 16, ANGLE, 0.55, 2)
  private tree: { raycastFirst: (r: THREE.Ray, side: THREE.Side) => { point: THREE.Vector3; faceIndex?: number | null; face?: { normal: THREE.Vector3 } | null } | null } | null = null
  private colours: number[] = []
  constructor(
    private scene: THREE.Scene,
    private cam: THREE.PerspectiveCamera,
    private room: THREE.Object3D,
  ) {
    this.lamp.castShadow = true
    this.lamp.shadow.mapSize.set(1024, 1024)
    this.lamp.shadow.bias = -0.0008
    this.lamp.shadow.normalBias = 0.02
    this.lamp.shadow.camera.near = 0.15
    scene.add(this.lamp, this.lamp.target)
  }
  async toggle(to = !this.on) {
    if (to && !this.tree) await this.build()
    this.on = to
  }
  /** Search tree over everything larger than a few centimetres. */
  private async build() {
    const { MeshBVH } = await import('three-mesh-bvh'),
      pos: number[] = [],
      a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      c = new THREE.Vector3()
    this.room.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh || ['glass', 'water', 'decal'].includes((m.material as THREE.Material).userData.kind) || !m.castShadow) return
      const p = m.geometry.attributes.position,
        k = m.geometry.attributes.color,
        ix = m.geometry.index!,
        dim = (m.material as THREE.Material).userData.kind === 'print' ? 0.55 : 1
      for (let i = 0; i < ix.count; i += 3) {
        a.fromBufferAttribute(p, ix.getX(i))
        b.fromBufferAttribute(p, ix.getX(i + 1))
        c.fromBufferAttribute(p, ix.getX(i + 2))
        if (Math.max(a.distanceToSquared(b), b.distanceToSquared(c)) < 0.0016) continue
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
        this.colours.push(k.getX(ix.getX(i)) * dim, k.getY(ix.getX(i)) * dim, k.getZ(ix.getX(i)) * dim)
      }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    this.tree = new MeshBVH(g, { indirect: true } as never) as never
  }
  update() {
    const l = this.lamp,
      on = this.on && this.tree ? 1 : 0
    l.intensity = on * POWER
    torchU.on.value = on
    if (!on) return void flux.forEach((f) => f.set(0, 0, 0, 0))
    const q = this.cam.quaternion,
      dir = new THREE.Vector3(0, 0, -1).applyQuaternion(q),
      x = new THREE.Vector3(1, 0, 0).applyQuaternion(q),
      y = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
    l.position.copy(this.cam.position).addScaledVector(x, 0.16).addScaledVector(y, -0.2)
    l.target.position.copy(this.cam.position).addScaledVector(dir, 6)
    l.target.updateMatrixWorld()
    dir.copy(l.target.position).sub(l.position).normalize()
    torchU.pos.value.copy(l.position)
    torchU.dir.value.copy(dir)
    const each = (POWER * 2 * Math.PI * (1 - Math.cos(ANGLE * 0.75))) / RAYS,
      ray = new THREE.Ray(l.position.clone(), new THREE.Vector3())
    for (let i = 0; i < RAYS; i++) {
      const s = i ? Math.tan(ANGLE * 0.55) : 0,
        w = (i / (RAYS - 1)) * Math.PI * 2
      ray.direction.copy(dir).addScaledVector(x, Math.cos(w) * s).addScaledVector(y, Math.sin(w) * s).normalize()
      const h = this.tree!.raycastFirst(ray, THREE.DoubleSide)
      if (!h || h.faceIndex == null) {
        flux[i].multiplyScalar(0.7)
        continue
      }
      const nn = h.face!.normal.clone()
      if (nn.dot(ray.direction) > 0) nn.negate()
      const f = h.faceIndex * 3
      // glide, so that the light does not jump when a ray crosses an edge
      at[i].lerp(new THREE.Vector4(h.point.x + nn.x * 0.05, h.point.y + nn.y * 0.05, h.point.z + nn.z * 0.05, 0), 0.35)
      facing[i].lerp(new THREE.Vector4(nn.x, nn.y, nn.z, 0), 0.35)
      flux[i].lerp(new THREE.Vector4(this.colours[f] * each, this.colours[f + 1] * each * 0.94, this.colours[f + 2] * each * 0.86, 0), 0.35)
    }
  }
}
