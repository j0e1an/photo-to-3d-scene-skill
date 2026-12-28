// Boot order, frame loop and input. Rarely needs editing: scene content belongs in scene.ts.
import { beside } from './engine/beside'
import * as THREE from 'three'
import { ClippingGroup, WebGPURenderer } from 'three/webgpu'
import { rough } from './engine/rough'
import { openings, shiftLens } from './engine/view'
import { LENS, ENV, LIGHT, MOODS, ROOMS, SHOTS, VIEWS, type View } from './config'
import { animate, buildMoving, buildStatic, doorOpen } from './scene'
import { OBJECTS } from './objects'
import { Builder, S, plan, studio } from './engine/kit'
import { loadPrintAssets } from './engine/draw'
import { Atlas, batch, swarms } from './engine/batch'
import { Torch } from './engine/torch'
import { showWater } from './engine/water'
import { FRAMES } from './engine/sun'
import { loadProbes, loadScans, makeMaterial } from './engine/materials'
import { Lighting } from './engine/lighting'
import { Optics } from './engine/optics'
import { Walker } from './engine/walker'
import { Audio } from './engine/audio'
import { timeU } from './engine/state'
import { Perf, fail, finishLoading, progress, report, setMoodLabel } from './engine/hud'

const q = new URLSearchParams(location.search)
const breathe = () => new Promise<void>((r) => setTimeout(r)) // lets the loading bar paint

/** One object alone on a grey sweep, in even light: npm run studio. It comes from OBJECTS (src/objects.ts) or, if it is not there, out of the scene. */
function stage(name: string) {
  const at = new THREE.Vector3(ENV.pos.x, 0, ENV.pos.z)
  studio.to.makeTranslation(at)
  let b = new Builder()
  if (name.startsWith('simple:')) b.object(name, 0, 0, 0, 0, () => rough(b, name.slice(7), [0.3, 0.3, 0.3]))
  else if (OBJECTS[name]) b.object(name, 0, 0, 0, 0, () => OBJECTS[name](b))
  else {
    b = buildStatic().b
    if (!studio.kept)
      for (const m of ((studio.leaves = true), buildMoving())) {
        for (const [k, v] of m.b.buckets) b.buckets.set(m.name + k, v)
        b.swarms.push(...m.b.swarms)
        for (const o of m.b.objects.filter((o) => o.name === name)) {
          const same = b.objects.find((p) => p.name === name)
          if (same) (same.box.union(o.box), (same.parts += o.parts))
          else b.objects.push(o)
        }
      }
  }
  if (!studio.kept) throw new Error(`there is no object "${name}" in src/objects.ts or in the scene`)
  const o = (b.objects = b.objects.filter((o) => o.name === name).slice(0, 1))[0],
    r = Math.max(1.2, o.box.getSize(new THREE.Vector3()).length() * 2.4),
    grey = S(0xa9a9a6, 0.75),
    y = Math.min(0, o.box.min.y)
  studio.on = true
  b.span(grey, at.x - r * 2, at.x + r * 2, y - 0.05, y, at.z - r * 2, at.z + r * 2, 0)
  // an even, slightly shining sweep on all four sides and a large soft lamp above: something to mirror in glass and metal
  const wall = S(0x8f8f8d, 1, 0, { gain: 0.42, fixture: 'main' }),
    e = r * 2
  for (const s of [-1, 1]) {
    b.span(wall, at.x - e, at.x + e, y, y + e * 1.5, at.z + s * e, at.z + s * (e + 0.05), 0)
    b.span(wall, at.x + s * e, at.x + s * (e + 0.05), y, y + e * 1.5, at.z - e, at.z + e, 0)
  }
  b.span(S(0xf4f2ee, 1, 0, { gain: 1.1, fixture: 'main' }), at.x - e, at.x + e, y + e * 1.5, y + e * 1.5 + 0.05, at.z - e, at.z + e, 0)
  studio.on = false
  return { b, solid: [] }
}

async function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!
  const extended = LIGHT.hdr && 'gpu' in navigator && q.get('backend') !== 'webgl' && (matchMedia('(dynamic-range: high)').matches || q.has('hdr'))
  const renderer = new WebGPURenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    // brighter than white, on displays that can show it
    ...(extended ? { outputType: THREE.HalfFloatType } : {}),
    forceWebGL: q.get('backend') === 'webgl' || !('gpu' in navigator),
  })
  progress(0.04, 'Starting the renderer')
  await renderer.init()
  if (extended && (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend) Optics.peak = 4
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping // the film pass owns both
  let n = 0
  await Promise.all([
    loadPrintAssets(),
    loadProbes(),
    loadScans(() => progress(0.06 + 0.24 * (++n / 15), 'Bringing in materials')),
  ])
  progress(0.34, 'Building the room')
  await breathe()
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(54, 1, LENS.far > 500 ? 0.1 : 0.06, LENS.far),
    atlas = new Atlas(4096)
  const alone = (studio.only = q.get('studio') ?? '')
  const { b, solid } = alone ? stage(alone) : buildStatic()
  const room = batch(b, atlas, makeMaterial),
    crowd = swarms(b, atlas, makeMaterial)
  const all = new ClippingGroup()
  all.enabled = false
  all.add(room, crowd)
  scene.add(all)
  await breathe()
  const parts: Record<string, THREE.Object3D> = {}
  const objects = [...b.objects]
  const moving = alone ? [] : buildMoving()
  for (const m of moving) {
    for (const o of m.b.objects) {
      // the leaves of one door carry the same name and are one object
      const same = objects.find((p) => p.name === o.name && p.box.clone().expandByScalar(0.15).intersectsBox(o.box))
      if (same) {
        same.box.union(o.box)
        same.parts += o.parts
      } else objects.push(o)
    }
    parts[m.name] = batch(m.b, atlas, makeMaterial)
    parts[m.name].traverse((o) => {
      if (!m.shadow) o.castShadow = false
    })
    all.add(parts[m.name])
  }

  const frozen = q.has('freeze'),
    walker = new Walker(cam, canvas, solid),
    audio = new Audio()
  walker.onStep = () => audio.step()
  if (VIEWS[q.get('view') ?? '']) walker.view(q.get('view')!)
  progress(0.7, 'Switching on the lights')
  await breathe()
  let target = q.get('mood') === 'night' ? 1 : 0,
    night = target,
    captured = target,
    t = 0
  // ?rest (npm run objects): moving parts stay as they were built, for example a closed door
  const rest = () => {
    if (q.has('rest')) for (const p of Object.values(parts)) (p.position.set(0, 0, 0), p.rotation.set(0, 0, 0), (p.visible = true))
  }
  if (!alone) animate(0, 0, parts, cam.position, frozen)
  rest()
  const light = new Lighting(renderer, scene),
    hide = Object.values(parts)
  if (moving.some((m) => m.shadow)) light.liveShadows()
  let sunAt = Math.min(Math.max(0, FRAMES - 1), +(q.get('sun') ?? LIGHT.sun?.start ?? 0)),
    sunSeen = sunAt
  const evening = !!LIGHT.sun?.evening && FRAMES > 1
  if (evening) sunAt = sunSeen = night
  light.day(sunAt)
  light.mood(night)
  // the room may be cut open for a camera behind the wall; mirrors must still see the whole room
  const capture = () => {
    const cut = all.enabled
    all.enabled = false
    light.capture(night, hide)
    all.enabled = cut
  }
  capture()
  setMoodLabel(night > 0.5)
  showWater(cam)
  const torch = LIGHT.torch ? new Torch(scene, cam, room) : null
  // rooms nobody can see into, and things too far away to be seen, are not drawn
  const inside = (k: string) => ROOMS[k] && [cam.position.x, cam.position.y, cam.position.z].every((v, i) => v >= ROOMS[k].lo[i] && v <= ROOMS[k].hi[i])
  const cull = () => {
    const seen: Record<string, boolean> = {}
    for (const k of Object.keys(ROOMS)) seen[k] = inside(k) || ROOMS[k].seenFrom.some(inside)
    for (const o of [...room.children, ...crowd.children]) {
      const u = o.userData
      const d = u.at ? cam.position.distanceTo(u.at) - u.r : 0
      o.visible = (!u.room || (seen[u.room] ?? true)) && (!u.far || d < u.far) && (!u.from || d >= u.from) && (!u.to || d < u.to)
    }
  }
  const optics = new Optics(renderer, scene, cam)
  progress(0.9, 'Loading the film')
  await breathe()

  const mood = () => {
    target = 1 - target
    setMoodLabel(target > 0.5)
  }
  let shift = 0
  let lens = 0 // photographs may use the lens of their reference
  const shoot = (view: string | View) => {
    const v = typeof view === 'string' ? (VIEWS[view] ?? Object.values(VIEWS)[0]) : view
    walker.view(v, true)
    lens = v.fov ?? 0
    shift = v.shift ?? 0
    // the measured camera may stand behind a wall
    all.clippingPlanes = alone ? [] : openings(v)
    all.enabled = all.clippingPlanes.length > 0
  }
  const layout = () => {
    const w = innerWidth,
      h = innerHeight
    cam.aspect = w / h
    cam.fov = lens || (cam.aspect < 1 ? 68 : 54)
    shiftLens(cam, shift, w, h)
    optics.resize(w, h, (perf.ratio < 0 ? devicePixelRatio : perf.ratio) || +(q.get('pr') ?? 0) || Math.min(devicePixelRatio, 1.5, Math.sqrt(2.6e6 / (w * h))))
  }
  const perf: Perf = new Perf(
    renderer,
    () => `${optics.w} × ${optics.h}`,
    () => layout(),
  )
  addEventListener('resize', layout)
  layout()
  const on = (id: string, f: (e: MouseEvent) => void) => {
    document.getElementById(id)!.onclick = f
  }
  on('b-mood', mood)
  on('b-perf', () => perf.toggle())
  on('b-sound', (e) => {
    audio.start()
    const m = audio.toggle(),
      el = e.currentTarget as HTMLElement
    el.setAttribute('aria-pressed', String(!m))
    el.textContent = m ? 'Sound off' : 'Sound on'
  })
  addEventListener('keydown', (e) => {
    if (e.repeat) return
    if (e.code === 'KeyT') mood()
    if (e.code === 'KeyP') perf.toggle()
    if (e.code === 'KeyH') document.body.classList.toggle('clean')
    if (e.code === 'KeyF') void torch?.toggle()
    if (e.code === 'KeyR') void report(renderer.domElement, () => optics.render(false), cam, walker, target, sunAt)
  })
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => audio.start(), { once: true }) // browsers only allow sound after a gesture
  if (q.has('clean')) document.body.classList.add('clean')

  let last = performance.now(),
    rendered = 0
  const frame = () => {
    const now = performance.now(),
      dt = Math.min(0.06, (now - last) / 1000)
    last = now
    if (!frozen) t += dt
    timeU.value = t
    walker.update(frozen ? 0 : dt)
    if (Math.abs(night - target) > 0.0005) {
      night += (target - night) * (1 - Math.exp(-dt * 3.2))
      if (Math.abs(night - target) < 0.004) night = target
      light.mood(night)
      if (evening) light.day((sunAt = sunSeen = night))
    }
    if (night === target && captured !== target) {
      captured = target
      capture()
    }
    if (FRAMES > 1 && !evening && !frozen) {
      // there and back: the path ends where it began only if you wrote it that way
      const k = (t / (LIGHT.sun!.seconds ?? 240)) * (FRAMES - 1) + (LIGHT.sun!.start ?? 0),
        n = FRAMES - 1
      sunAt = n - Math.abs((k % (2 * n)) - n)
      light.day(sunAt)
      if (Math.abs(sunAt - sunSeen) > 0.15) {
        sunSeen = sunAt
        capture()
      }
    }
    torch?.update()
    cull()
    if (!alone && animate(t, frozen ? 0 : dt, parts, cam.position, frozen) === 'chime') audio.chime()
    rest()
    audio.update(night, cam.position)
    optics.adaptation = frozen ? 1 : 1 - Math.exp(-dt * 1.6)
    optics.render(walker.consume())
    perf.tick()
    rendered++
  }
  frame()
  progress(1, 'Ready')
  finishLoading()
  // test hook used by scripts/*.mjs
  Object.assign(window, {
    app: {
      renderer,
      scene,
      cam,
      optics,
      walker,
      parts,
      solid,
      objects,
      /** things of src/layout.ts that the scene still builds itself too */
      get old() {
        return [...plan.old]
      },
      doorOpen,
      shots: SHOTS,
      share: studio.share,
      views: VIEWS,
      moods: MOODS,
      THREE,
      get frames() {
        return rendered
      },
      get night() {
        return target
      },
      step: (dt: number) => {
        t += dt
        walker.update(dt)
        return animate(t, dt, parts, cam.position, false)
      },
      resume: () => renderer.setAnimationLoop(frame),
      pause: () => renderer.setAnimationLoop(null),
      torch,
      /** Moves the camera and keeps the light and reflections as they are: quick. set() also takes the reflections again. */
      look(view: string | View) {
        shoot(view)
        layout()
        cull()
        optics.reset()
        rendered = 0
      },
      sun(at: number) {
        light.day((sunAt = sunSeen = at))
        capture()
        optics.reset()
      },
      set(view: string | View, nightNow: boolean) {
        shoot(view)
        layout()
        target = night = captured = nightNow ? 1 : 0
        light.mood(night)
        if (evening) light.day((sunAt = sunSeen = night))
        if (!alone) animate(t, 0, parts, cam.position, frozen)
        rest()
        for (const o of [...room.children, ...crowd.children]) o.visible = true
        capture()
        setMoodLabel(nightNow)
        optics.reset()
        rendered = 0
      },
    },
  })
  if (!frozen && !alone) void beside((window as unknown as { app: Parameters<typeof beside>[0] }).app)
  renderer.setAnimationLoop(frame)
}
start().catch((e) => {
  console.error(e)
  fail(e)
})
