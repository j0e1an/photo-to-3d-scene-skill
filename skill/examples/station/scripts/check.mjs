// npm run check   Drives the production build: movement, collision, escalator, train/door sync, keyboard, audio.
import { preview } from 'vite'
import { launch } from './browser.mjs'
const server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 0 } }),
  browser = await launch(),
  page = await browser.newPage({ viewport: { width: 320, height: 180 } }),
  errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (r) => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()))
let failed = 0
const ok = (name, pass, detail = '') => {
  if (!pass) failed++
  console.log(`${pass ? 'ok  ' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`)
}
await page.goto(`${server.resolvedUrls.local[0]}?backend=webgl&pr=0.5&perf`)
await page.waitForFunction(() => window.station?.frames >= 2, null, { timeout: 150000 })
const r = await page.evaluate(() => {
  const s = window.station,
    w = s.walker
  s.renderer.setAnimationLoop(null)
  const key = (t, code) => dispatchEvent(new KeyboardEvent(t, { code, key: code }))
  const go = (x, y, z, yaw, codes, sec) => {
    w.view(y > 4 ? 'concourse' : 'hero')
    w.pos.set(x, 0, z)
    w.yaw = yaw
    codes.forEach((c) => key('keydown', c))
    let top = 0
    for (let t = 0; t < sec; t += 1 / 60) {
      w.update(1 / 60)
      top = Math.max(top, s.cam.position.y)
    }
    codes.forEach((c) => key('keyup', c))
    return { x: w.pos.x, y: s.cam.position.y, z: w.pos.z, top }
  }
  const o = {}
  o.stairs = go(-0.87, 0, 1.2, 0, ['KeyW'], 14)
  o.down = go(-0.87, 5, -14, Math.PI, ['KeyW'], 14)
  o.ride = go(1.06, 0, 0.9, 0, ['KeyW'], 1.2)
  for (let t = 0; t < 30; t += 1 / 60) w.update(1 / 60)
  o.ride = { y: s.cam.position.y, z: w.pos.z }
  o.edge = go(2.5, 0, 20.5, -Math.PI / 2, ['KeyW', 'ShiftLeft'], 5)
  o.column = go(0, 0, 26.5, 0, ['KeyW'], 5)
  o.end = go(2.2, 0, 50, Math.PI, ['KeyW', 'ShiftLeft'], 6)
  o.void = go(-3.5, 5, -6, -Math.PI / 2, ['KeyW'], 5)
  o.crouch = go(2.5, 0, 20.5, 0, ['KeyC'], 2)
  // one full timetable: doors only open while stationary, train and screen doors move together
  const T = s.timetable
  let bad = 0,
    opened = [0, 0],
    jump = 0,
    last = null,
    away = [0, 0]
  for (let t = 0; t < 400; t += 0.05) {
    T.update(t)
    T.state.forEach((a, i) => {
      if (a.doors > 0 && (a.speed > 0 || Math.abs(T.cars[i].position.z) > 0.001)) bad++
      if (a.doors > 0.99) opened[i]++
      if (a.phase === 'away') away[i]++
    })
    const v = T.state.map((a) => a.speed)
    if (last)
      v.forEach((q, i) => {
        if (T.state[i].phase === 'arriving' && last.p[i] === 'arriving') jump = Math.max(jump, Math.abs(q - last.v[i]) / 0.05)
      })
    last = { v, p: T.state.map((a) => a.phase) }
  }
  Object.assign(o, { bad, opened, jump, away })
  const gl = document.getElementById('perf')
  key('keydown', 'KeyP')
  o.perf = !gl.hidden
  const m = document.getElementById('mood').textContent
  key('keydown', 'KeyT')
  o.mood = [m, document.getElementById('mood').textContent]
  return o
})
ok('stairs reach B1F', Math.abs(r.stairs.y - 6.88) < 0.08, `eye ${r.stairs.y.toFixed(2)} m`)
ok('stairs lead back to the platform', Math.abs(r.down.y - 1.6) < 0.08 && r.down.z > 0, `eye ${r.down.y.toFixed(2)} m`)
ok('escalator carries a standing rider to B1F', r.ride.y > 6.7, `eye ${r.ride.y.toFixed(2)} m at z ${r.ride.z.toFixed(1)}`)
ok('screen doors stop the walker', r.edge.x < 3.75 && r.edge.x > 3.4, `x ${r.edge.x.toFixed(2)}`)
ok('columns are solid', r.column.z > 24.4, `z ${r.column.z.toFixed(2)}`)
ok('platform end is closed', r.end.z < 54.6 && r.end.z > 54, `z ${r.end.z.toFixed(2)}`)
ok('parapet guards the stairwell', r.void.x < -2.3 && r.void.y > 6, `x ${r.void.x.toFixed(2)}`)
ok('crouch lowers the eye', r.crouch.y < 1.1)
ok('doors open only when stopped', r.bad === 0 && r.opened.every((n) => n > 100))
ok('braking is smooth', r.jump < 1.2, `${r.jump.toFixed(2)} m/s²`)
ok(
  'tracks are clear between trains',
  r.away.every((n) => n > 100),
)
ok('P opens the performance panel', r.perf)
ok('T switches the mood', r.mood[0] === '21:42' && r.mood[1] === '00:38')
await page.evaluate(() => window.station.resume())
await page.mouse.click(160, 60)
const n = await page.evaluate(() => window.station.frames)
await page.waitForFunction((k) => window.station.frames > k + 3, n, { timeout: 60000 })
ok('audio starts and rendering continues without errors', errors.length === 0, errors.slice(0, 2).join(' | '))
await browser.close()
process.exit(failed ? 1 : 0)
