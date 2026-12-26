import * as THREE from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { timeU, VIEWS } from './config'
import { Atlas, batch } from './batch'
import { buildMoving, buildStatic, stepMatrix, STEP_COUNT } from './model'
import { loadPrintAssets } from './prints'
import { P } from './art'
import { envU, loadProbes, loadScans, makeMaterial } from './materials'
import { Lighting } from './lighting'
import { Optics } from './optics'
import { Trains, type Hold } from './trains'
import { Walker } from './walker'
import { Audio } from './audio'
import { Perf, fail, finishLoading, progress, setMoodLabel as label } from './hud'

const q = new URLSearchParams(location.search)
const breathe = () => new Promise<void>((r) => setTimeout(r))

async function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!
  const renderer = new WebGPURenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    forceWebGL: q.get('backend') === 'webgl' || !('gpu' in navigator),
  })
  progress(0.04, '始発の準備中', 'Preparing the first train')
  await renderer.init()
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping // the film pass owns both

  let n = 0
  await Promise.all([
    loadPrintAssets(),
    loadProbes(),
    loadScans(() => progress(0.06 + 0.24 * (++n / 15), '資材を搬入中', 'Bringing in materials')),
  ])
  progress(0.34, '駅を組み立て中', 'Building the station')
  await breathe()
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(56, 1, 0.06, 260),
    atlas = new Atlas(4096),
    make = makeMaterial
  const { b, solid } = buildStatic()
  const station = batch(b, atlas, make)
  scene.add(station)
  await breathe()
  progress(0.55, '車両を組成中', 'Coupling the cars')
  await breathe()
  const mv = buildMoving()
  const gates = mv.leaves.map((l) => {
    const o = batch(l.b, atlas, make)
    scene.add(o)
    return { side: l.side, dir: l.dir, o }
  })
  const bodies = mv.trains.map((b) => batch(b, atlas, make)),
    doors = mv.trainLeaves.map((l) => ({ dir: l.dir, o: batch(l.b, atlas, make) }))
  const share = (g: THREE.Object3D) => g.clone(true) // door leaves are identical on both sets
  const trains = [0, 1].map((i) => {
    const g = new THREE.Group(),
      l = doors.map((d) => ({ dir: d.dir, o: i ? share(d.o) : d.o }))
    g.add(bodies[i], ...l.map((x) => x.o))
    scene.add(g)
    return { g, l }
  })
  for (const t of trains)
    t.g.traverse((o) => {
      o.castShadow = false
    })
  const steps = batch(mv.step, atlas, make).children.map((m) => {
    const s = m as THREE.Mesh,
      i = new THREE.InstancedMesh(s.geometry, s.material, STEP_COUNT)
    i.frustumCulled = false
    i.receiveShadow = true
    scene.add(i)
    return i
  })
  const moveSteps = (t: number) => {
    for (let i = 0; i < STEP_COUNT; i++) {
      const m = stepMatrix(i, t * 0.5)
      for (const s of steps) s.setMatrixAt(i, m)
    }
    for (const s of steps) s.instanceMatrix.needsUpdate = true
  }

  const hold = (i: number): Hold => {
    const v = (q.get('train') ?? 'auto').split(',')
    return (['stop', 'approach', 'clear'].includes(v[i] ?? v[0]) ? (v[i] ?? v[0]) : 'auto') as Hold
  }
  const timetable = new Trains(
    trains.map((t) => t.g),
    trains.map((t) => t.l),
    gates,
    [hold(0), hold(1)],
  )
  const walker = new Walker(cam, canvas, solid),
    audio = new Audio()
  walker.onStep = (up) => audio.step(up)
  walker.view(q.get('view') && VIEWS[q.get('view')!] ? q.get('view')! : 'hero')

  progress(0.7, '照明を点灯中', 'Switching on the lights')
  await breathe()
  let target = q.get('mood') === 'night' ? 1 : 0,
    night = target,
    captured = target
  // departure boards, clocks and platform monitors all tell the time of the current mood
  const late = (on: boolean): [HTMLCanvasElement, HTMLCanvasElement][] => [
    ...([1, 2] as const).map(
      (n) => [P.ledBoard(n), on ? P.ledBoard(n, true) : P.ledBoard(n)] as [HTMLCanvasElement, HTMLCanvasElement],
    ),
    ...[1, 2, 3, 4].map((n) => [P.monitor(n), on ? P.monitor(n, true) : P.monitor(n)] as [HTMLCanvasElement, HTMLCanvasElement]),
    [P.clockFace(21, 42), on ? P.clockFace(0, 38) : P.clockFace(21, 42)],
  ]
  let shown = false
  const setMoodLabel = (on: boolean) => {
    label(on)
    if (on !== shown) {
      shown = on
      for (const [cell, art] of late(on)) atlas.repaint(cell, art)
    }
  }
  moveSteps(0)
  timetable.update(0)
  const light = new Lighting(renderer, scene),
    hide = trains.map((t) => t.g)
  light.mood(night)
  light.capture(night, hide)
  setMoodLabel(night > 0.5)
  const optics = new Optics(renderer, scene, cam)
  progress(0.9, '現像の準備中', 'Loading the film')
  await breathe()

  const mood = () => {
    target = 1 - target
    setMoodLabel(target > 0.5)
  }
  const layout = () => {
    const w = innerWidth,
      h = innerHeight
    cam.aspect = w / h
    cam.fov = cam.aspect < 1 ? 68 : 54
    cam.updateProjectionMatrix()
    const auto = Math.min(devicePixelRatio, 1.5, Math.sqrt(2.6e6 / (w * h)))
    optics.resize(w, h, perf.ratio || +(q.get('pr') ?? 0) || auto)
  }
  const perf: Perf = new Perf(
    renderer,
    () => `${optics.w} × ${optics.h}`,
    () => layout(),
  )
  addEventListener('resize', layout)
  layout()
  document.getElementById('b-mood')!.onclick = mood
  document.getElementById('b-perf')!.onclick = () => perf.toggle()
  document.getElementById('b-sound')!.onclick = (e) => {
    audio.start()
    const m = audio.toggle()
    ;(e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(!m))
    ;(e.currentTarget as HTMLElement).textContent = m ? '音 Off' : '音 On'
  }
  addEventListener('keydown', (e) => {
    if (e.repeat) return
    if (e.code === 'KeyT') mood()
    if (e.code === 'KeyP') perf.toggle()
    if (e.code === 'KeyH') document.body.classList.toggle('clean')
  })
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => audio.start(), { once: true })
  if (q.has('clean')) document.body.classList.add('clean')

  const frozen = q.has('freeze')
  let t = 0,
    last = performance.now(),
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
    }
    if (night === target && captured !== target) {
      captured = target
      light.capture(night, hide)
    }
    timetable.update(t)
    moveSteps(t)
    audio.update(timetable.state, { x: cam.position.x, y: cam.position.y, z: cam.position.z, yaw: walker.yaw }, night)
    optics.render(walker.consume())
    perf.tick()
    rendered++
  }
  frame()
  progress(1, '発車します', 'Departing')
  finishLoading()
  Object.assign(window, {
    station: {
      renderer,
      scene,
      cam,
      optics,
      walker,
      timetable,
      get frames() {
        return rendered
      },
      info: () => renderer.info.render,
      resume: () => renderer.setAnimationLoop(frame),
      /** Jumps to a fixed state; used by scripts/capture.mjs. */
      set(view: string, holds: Hold[], nightNow: boolean) {
        walker.view(view)
        timetable.hold = [holds[0], holds[1] ?? holds[0]]
        target = night = captured = nightNow ? 1 : 0
        light.mood(night)
        timetable.update(t)
        light.capture(night, hide)
        setMoodLabel(nightNow)
        optics.reset()
        rendered = 0
      },
    },
  })
  renderer.setAnimationLoop(frame)
  void envU
}
start().catch((e) => {
  console.error(e)
  fail(e)
})
