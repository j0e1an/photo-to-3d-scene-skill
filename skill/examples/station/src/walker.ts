// First-person movement on real surfaces: platform, stairs, moving escalator, concourse.
import * as THREE from 'three'
import { B1F, HALL, HALF, OPEN, STAIR, STAIR_END, ESC, VIEWS, VIEW_KEYS, type View } from './config'
import { escY, stairY } from './ascent'
import type { Obstacle } from './props'

const EYE = 1.6,
  CROUCH = 1.05,
  R = 0.24
export class Walker {
  pos = new THREE.Vector3()
  yaw = 0
  pitch = 0
  speed = 0
  moved = false
  stride = 0
  onStep: (up: boolean) => void = () => {}
  private keys = new Set<string>()
  private eye = EYE
  private vel = new THREE.Vector2()
  private floorY = 0
  private touch = new THREE.Vector2()
  private escRun = 0
  constructor(
    private cam: THREE.PerspectiveCamera,
    private el: HTMLElement,
    private solid: Obstacle[],
  ) {
    this.bind()
    this.view('hero')
  }

  view(name: string) {
    const v: View = VIEWS[name] ?? VIEWS.hero,
      d = new THREE.Vector3(...v.look).sub(new THREE.Vector3(...v.pos))
    this.pos.set(v.pos[0], 0, v.pos[2])
    this.floorY = v.pos[1] > 4 ? B1F : 0
    this.eye = v.pos[1] - this.floorY
    this.free = this.eye
    this.yaw = Math.atan2(-d.x, -d.z)
    this.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z))
    this.vel.set(0, 0)
    this.moved = true
    this.apply()
  }
  private free = 0
  private bind() {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLSelectElement
    addEventListener('keydown', (e) => {
      if (typing(e)) return
      this.keys.add(e.code)
      const i = +e.key - 1
      if (i >= 0 && i < VIEW_KEYS.length) this.view(VIEW_KEYS[i])
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    })
    addEventListener('keyup', (e) => this.keys.delete(e.code))
    addEventListener('blur', () => this.keys.clear())
    const look = (dx: number, dy: number, k = 0.0021) => {
      this.yaw -= dx * k
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * k))
      this.moved = true
    }
    let drag = -1,
      lx = 0,
      ly = 0,
      stick = -1,
      sx = 0,
      sy = 0
    this.el.addEventListener('dblclick', () => {
      void (this.el.requestPointerLock?.() as unknown as Promise<void> | undefined)?.catch?.(() => {})
    })
    this.el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.4 && stick < 0) {
        stick = e.pointerId
        sx = e.clientX
        sy = e.clientY
      } else if (drag < 0) {
        drag = e.pointerId
        lx = e.clientX
        ly = e.clientY
      }
      try {
        this.el.setPointerCapture(e.pointerId)
      } catch {
        /* synthetic pointers cannot be captured */
      }
    })
    this.el.addEventListener('pointermove', (e) => {
      if (document.pointerLockElement === this.el) return look(e.movementX, e.movementY)
      if (e.pointerId === stick)
        this.touch.set(Math.max(-1, Math.min(1, (e.clientX - sx) / 60)), Math.max(-1, Math.min(1, (e.clientY - sy) / 60)))
      else if (e.pointerId === drag) {
        look(e.clientX - lx, e.clientY - ly, 0.0032)
        lx = e.clientX
        ly = e.clientY
      }
    })
    const up = (e: PointerEvent) => {
      if (e.pointerId === stick) {
        stick = -1
        this.touch.set(0, 0)
      }
      if (e.pointerId === drag) drag = -1
    }
    this.el.addEventListener('pointerup', up)
    this.el.addEventListener('pointercancel', up)
  }
  /** Height of the floor reachable from the current level, or null where one cannot stand. */
  private ground(x: number, z: number): number | null {
    const y = this.floorY,
      onStair = x > STAIR.x0 + R && x < STAIR.x1 - R,
      onEsc = Math.abs(x - ESC.x) < 0.5 - 0.12
    if (z < 0.5 && z > STAIR_END - 0.05) {
      if (onStair && Math.abs(stairY(z) - y) < 0.5) return stairY(z)
      if (onEsc && Math.abs(escY(z) - y) < 0.6) return escY(z)
    }
    if (y > B1F - 0.6) {
      if (Math.abs(x) > HALL.x - R || z < HALL.z0 + R || z > HALL.z1 - R) return null
      if (Math.abs(x) < 2.2 + R && z < OPEN.z1 + 0.1 + R && z > STAIR_END - 0.05) return null
      if (Math.abs(z + 19) < 0.85 + R) {
        const g = (((x + 3.0) % 1.1) + 1.1) % 1.1
        if (x < -3.0 || x > 2.5 || g < 0.12 + 0.2 || g > 1.1 - 0.12 - 0.2) return null
      }
      return B1F
    }
    if (y > 0.6) return null
    if (Math.abs(x) > 3.86 - R || Math.abs(z) > HALF - 0.8 - R) return null
    if (
      x > -2.0 - R &&
      x < 1.9 + R &&
      z < 0.86 + (x > 0.13 ? R : 0) &&
      z > STAIR_END - 0.12 - R &&
      !(z > 0.24 && (onStair || onEsc))
    )
      return null
    for (const o of this.solid) if (x > o.x0 - R && x < o.x1 + R && z > o.z0 - R && z < o.z1 + R) return null
    return 0
  }
  update(dt: number) {
    const k = this.keys,
      d = (a: string[], b: string[]) => +a.some((x) => k.has(x)) - +b.some((x) => k.has(x))
    const f = d(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']) - this.touch.y,
      r = d(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) + this.touch.x,
      len = Math.max(1, Math.hypot(f, r))
    const crouch = k.has('KeyC') || k.has('ControlLeft'),
      top = crouch ? 0.9 : k.has('ShiftLeft') || k.has('ShiftRight') ? 3.6 : 1.5
    const tx = ((r * Math.cos(this.yaw) - f * Math.sin(this.yaw)) / len) * top,
      tz = ((-r * Math.sin(this.yaw) - f * Math.cos(this.yaw)) / len) * top,
      a = 1 - Math.exp(-dt * 9)
    this.vel.x += (tx - this.vel.x) * a
    this.vel.y += (tz - this.vel.y) * a
    if (this.vel.length() < 0.004) this.vel.set(0, 0)
    const active = f || r
    if (active) this.free = 0
    // riders are carried north and up at 0.5 m/s
    const riding =
      Math.abs(this.pos.x - ESC.x) < 0.45 &&
      this.pos.z < -0.35 &&
      this.pos.z > STAIR_END + 1.2 &&
      Math.abs(escY(this.pos.z) - this.floorY) < 0.7
    const px = this.pos.x,
      pz = this.pos.z,
      n = Math.max(1, Math.ceil((this.vel.length() * dt) / 0.08))
    for (let i = 0; i < n; i++) {
      const nx = this.pos.x + (this.vel.x * dt) / n
      let g = this.ground(nx, this.pos.z)
      if (g !== null) {
        this.pos.x = nx
        this.floorY = g
      }
      const nz = this.pos.z + ((this.vel.y - (riding ? 0.5 : 0)) * dt) / n
      g = this.ground(this.pos.x, nz)
      if (g !== null) {
        this.pos.z = nz
        this.floorY = g
      }
    }
    void this.escRun
    this.speed = Math.hypot(this.vel.x, this.vel.y)
    const want = crouch ? CROUCH : this.free || EYE
    this.eye += (want - this.eye) * (1 - Math.exp(-dt * 8))
    if (this.speed > 0.15) {
      const b = this.stride
      this.stride += (this.speed * dt) / 0.72
      if (Math.floor(b) !== Math.floor(this.stride)) this.onStep(this.floorY > 4)
    }
    if (px !== this.pos.x || pz !== this.pos.z) this.moved = true
    this.apply(dt)
  }
  private smooth = -1
  private apply(dt = 0) {
    this.smooth =
      this.smooth < 0 || !dt || Math.abs(this.floorY - this.smooth) > 1
        ? this.floorY
        : this.smooth + (this.floorY - this.smooth) * (1 - Math.exp(-dt * 12))
    const bob = this.speed > 0.15 ? Math.sin(this.stride * Math.PI * 2) * 0.011 : 0
    this.cam.position.set(this.pos.x, this.smooth + this.eye + bob, this.pos.z)
    this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
  }
  /** True once if the camera moved since the last call. */
  consume() {
    const m = this.moved
    this.moved = false
    return m || this.speed > 0.05
  }
}
