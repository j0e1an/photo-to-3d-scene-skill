// First-person movement. Where one can stand is decided by scene.ts floorAt() plus the solid boxes.
import * as THREE from 'three'
import { VIEWS, VIEW_KEYS, type View } from '../config'
import { stepIn } from './view'
import { floorAt, type Obstacle } from '../scene'
import { carry } from './levels'

/** Does this box stand in the way of somebody whose feet are at the height y? */
export const blocks = (o: Obstacle, y: number) => (o.h === undefined ? Math.abs((o.y ?? 0) - y) < 2 : (o.y ?? 0) < y + 1.7 && (o.y ?? 0) + o.h > y + 0.08)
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
  private keys = new Set<string>()
  private eye = EYE
  private vel = new THREE.Vector2()
  private floorY = 0
  private touch = new THREE.Vector2()
  constructor(
    private cam: THREE.PerspectiveCamera,
    private el: HTMLElement,
    private solid: Obstacle[],
  ) {
    this.bind()
    this.view(VIEW_KEYS[0])
  }

  /** exact = for a photograph: also outside the room */
  view(name: string | View, exact = false) {
    const v: View = typeof name === 'string' ? (VIEWS[name] ?? VIEWS[VIEW_KEYS[0]]) : name,
      d = new THREE.Vector3(...v.look).sub(new THREE.Vector3(...v.pos))
    let [x, z] = exact || floorAt(v.pos[0], v.pos[2], v.pos[1] - EYE) !== null ? [v.pos[0], v.pos[2]] : stepIn(v)
    this.floorY = floorAt(x, z, v.pos[1] - EYE) ?? 0
    // the camera stood against a wall or over a table: a visitor who starts there could never move. Begin at the nearest free place
    if (!exact && this.ground(x, z) === null)
      search: for (let r = 0.05; r <= 1.5; r += 0.05)
        for (let i = 0, n = Math.ceil(r * 60); i < n; i++) {
          const u = x + r * Math.cos((i / n) * 2 * Math.PI),
            w = z + r * Math.sin((i / n) * 2 * Math.PI)
          if (this.ground(u, w) === null) continue
          x = u
          z = w
          break search
        }
    this.pos.set(x, 0, z)
    this.floorY = floorAt(x, z, this.floorY) ?? 0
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
    const y = floorAt(x, z, this.floorY)
    if (y === null || Math.abs(y - this.floorY) > 0.6) return null
    for (const [dx, dz] of [
      [R, 0],
      [-R, 0],
      [0, R],
      [0, -R],
    ])
      if (floorAt(x + dx, z + dz, this.floorY) === null) return null
    for (const o of this.solid)
      if (blocks(o, y) && x > o.x0 - R && x < o.x1 + R && z > o.z0 - R && z < o.z1 + R) return null
    return y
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
      const nz = this.pos.z + (this.vel.y * dt) / n
      g = this.ground(this.pos.x, nz)
      if (g !== null) {
        this.pos.z = nz
        this.floorY = g
      }
    }
    // a moving stair takes the visitor along
    const ride = carry(this.pos.x, this.pos.z, this.floorY) * dt
    if (ride) {
      const g = this.ground(this.pos.x, this.pos.z + ride)
      if (g !== null) {
        this.pos.z += ride
        this.floorY = g
      }
    }
    this.speed = Math.hypot(this.vel.x, this.vel.y)
    const want = crouch ? CROUCH : this.free || EYE
    this.eye += (want - this.eye) * (1 - Math.exp(-dt * 8))
    if (this.speed > 0.15) {
      this.stride += (this.speed * dt) / 0.72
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
