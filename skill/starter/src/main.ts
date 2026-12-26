// Boot order, frame loop and input. Rarely needs editing: scene content belongs in scene.ts.
import * as THREE from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { MOODS, SHOTS, VIEWS } from './config'
import { animate, buildMoving, buildStatic, doorOpen } from './scene'
import { loadPrintAssets } from './prints'
import { Atlas, batch } from './engine/batch'
import { loadProbes, loadScans, makeMaterial } from './engine/materials'
import { Lighting } from './engine/lighting'
import { Optics } from './engine/optics'
import { Walker } from './engine/walker'
import { Audio } from './engine/audio'
import { timeU } from './engine/state'
import { Perf, fail, finishLoading, progress, setMoodLabel } from './engine/hud'

const q = new URLSearchParams(location.search)
const breathe = () => new Promise<void>(r => setTimeout(r)) // lets the loading bar paint

async function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!
  const renderer = new WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: q.get('backend') === 'webgl' || !('gpu' in navigator) })
  progress(0.04, 'Starting the renderer'); await renderer.init()
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping // the film pass owns both
  let n = 0; await Promise.all([loadPrintAssets(), loadProbes(), loadScans(() => progress(0.06 + 0.24 * (++n / 15), 'Bringing in materials'))])
  progress(0.34, 'Building the room'); await breathe()
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(54, 1, 0.06, 260), atlas = new Atlas(4096)
  const { b, solid } = buildStatic(); scene.add(batch(b, atlas, makeMaterial)); await breathe()
  const parts: Record<string, THREE.Object3D> = {}
  for (const m of buildMoving()) { parts[m.name] = batch(m.b, atlas, makeMaterial); parts[m.name].traverse(o => { o.castShadow = false }); scene.add(parts[m.name]) }

  const frozen = q.has('freeze'), walker = new Walker(cam, canvas, solid), audio = new Audio()
  walker.onStep = () => audio.step(); if (VIEWS[q.get('view') ?? '']) walker.view(q.get('view')!)
  progress(0.7, 'Switching on the lights'); await breathe()
  let target = q.get('mood') === 'night' ? 1 : 0, night = target, captured = target, t = 0
  animate(0, 0, parts, cam.position, frozen)
  const light = new Lighting(renderer, scene), hide = Object.values(parts); light.mood(night); light.capture(night, hide); setMoodLabel(night > 0.5)
  const optics = new Optics(renderer, scene, cam)
  progress(0.9, 'Loading the film'); await breathe()

  const mood = () => { target = 1 - target; setMoodLabel(target > 0.5) }
  const layout = () => {
    const w = innerWidth, h = innerHeight; cam.aspect = w / h; cam.fov = cam.aspect < 1 ? 68 : 54; cam.updateProjectionMatrix()
    optics.resize(w, h, perf.ratio || +(q.get('pr') ?? 0) || Math.min(devicePixelRatio, 1.5, Math.sqrt(2.6e6 / (w * h))))
  }
  const perf: Perf = new Perf(renderer, () => `${optics.w} × ${optics.h}`, () => layout())
  addEventListener('resize', layout); layout()
  const on = (id: string, f: (e: MouseEvent) => void) => { document.getElementById(id)!.onclick = f }
  on('b-mood', mood); on('b-perf', () => perf.toggle()); on('b-sound', e => { audio.start(); const m = audio.toggle(), el = e.currentTarget as HTMLElement; el.setAttribute('aria-pressed', String(!m)); el.textContent = m ? 'Sound off' : 'Sound on' })
  addEventListener('keydown', e => { if (e.repeat) return; if (e.code === 'KeyT') mood(); if (e.code === 'KeyP') perf.toggle(); if (e.code === 'KeyH') document.body.classList.toggle('clean') })
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => audio.start(), { once: true }) // browsers only allow sound after a gesture
  if (q.has('clean')) document.body.classList.add('clean')

  let last = performance.now(), rendered = 0
  const frame = () => {
    const now = performance.now(), dt = Math.min(0.06, (now - last) / 1000); last = now; if (!frozen) t += dt
    timeU.value = t; walker.update(frozen ? 0 : dt)
    if (Math.abs(night - target) > 0.0005) { night += (target - night) * (1 - Math.exp(-dt * 3.2)); if (Math.abs(night - target) < 0.004) night = target; light.mood(night) }
    if (night === target && captured !== target) { captured = target; light.capture(night, hide) }
    if (animate(t, frozen ? 0 : dt, parts, cam.position, frozen) === 'chime') audio.chime()
    audio.update(night); optics.render(walker.consume()); perf.tick(); rendered++
  }
  frame(); progress(1, 'Ready'); finishLoading()
  // test hook used by scripts/*.mjs
  Object.assign(window, { app: { renderer, scene, cam, optics, walker, parts, solid, doorOpen, shots: SHOTS, views: VIEWS, moods: MOODS, THREE, get frames() { return rendered }, get night() { return target }, step: (dt: number) => { t += dt; walker.update(dt); return animate(t, dt, parts, cam.position, false) }, resume: () => renderer.setAnimationLoop(frame), pause: () => renderer.setAnimationLoop(null),
    set(view: string, nightNow: boolean) { walker.view(view); target = night = captured = nightNow ? 1 : 0; light.mood(night); animate(t, 0, parts, cam.position, frozen); light.capture(night, hide); setMoodLabel(nightNow); optics.reset(); rendered = 0 } } })
  renderer.setAnimationLoop(frame)
}
start().catch(e => { console.error(e); fail(e) })
