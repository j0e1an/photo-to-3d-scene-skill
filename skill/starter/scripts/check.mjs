// npm run check   Drives the production build. Generic tests first; ADD ONE TEST PER FEATURE under "this scene".
import { open } from './harness.mjs'
import { record } from './status.mjs'
const h = await open({ query: 'pr=0.5', width: 320, height: 180 }),
  { page, bad } = h
const tests = []
const ok = (name, pass, detail = '') => {
  tests.push(`${pass ? 'ok' : 'FAIL'} ${name}`)
  console.log(`${pass ? 'ok  ' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`)
  if (!pass) bad('test failed: ' + name)
}
try {
  await h.frames(2)
  const r = await page.evaluate(() => {
    const a = window.app,
      w = a.walker,
      out = {}
    a.pause()
    const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code }))
    // walk from (x, z) facing yaw (0 = -z, PI/2 = -x, -PI/2 = +x, PI = +z) holding keys for some simulated seconds
    const go = (x, z, yaw, codes, sec) => {
      w.view(Object.keys(a.views)[0])
      w.pos.set(x, 0, z)
      w.yaw = yaw
      codes.forEach((c) => key('keydown', c))
      for (let t = 0; t < sec; t += 1 / 60) a.step(1 / 60)
      codes.forEach((c) => key('keyup', c))
      return { x: w.pos.x, y: a.cam.position.y, z: w.pos.z }
    }
    // --- generic
    out.stuck = Object.entries(a.views)
      .filter(([n]) => {
        const free = [0, Math.PI / 2, Math.PI, -Math.PI / 2].some((yaw) => {
          w.view(n)
          const x = w.pos.x,
            z = w.pos.z
          w.yaw = yaw
          key('keydown', 'KeyW')
          for (let t = 0; t < 0.6; t += 1 / 60) a.step(1 / 60)
          key('keyup', 'KeyW')
          return Math.hypot(w.pos.x - x, w.pos.z - z) > 0.3
        })
        return !free
      })
      .map((v) => v[0])
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    out.inside = 0 // random walk: never inside a solid
    w.view(Object.keys(a.views)[0])
    key('keydown', 'KeyW')
    key('keydown', 'ShiftLeft')
    for (let i = 0; i < 9000; i++) {
      if (i % 40 === 0) w.yaw = rnd() * 6.283
      a.step(1 / 60)
      const p = w.pos,
        y = a.cam.position.y - 1.6
      if (a.solid.some((o) => Math.abs((o.y ?? 0) - y) < 1 && p.x > o.x0 && p.x < o.x1 && p.z > o.z0 && p.z < o.z1)) out.inside++
    }
    key('keyup', 'KeyW')
    key('keyup', 'ShiftLeft')
    const v = Object.values(a.views)[0]
    out.eye = go(v.pos[0], v.pos[2], 0, [], 1).y
    out.crouch = go(v.pos[0], v.pos[2], 0, ['KeyC'], 2).y
    key('keydown', 'KeyP')
    out.perf = !document.getElementById('perf').hidden
    const m = document.getElementById('mood').textContent
    key('keydown', 'KeyT')
    out.mood = [m, document.getElementById('mood').textContent, a.night]
    // --- this scene
    out.wall = go(-1, 2, Math.PI / 2, ['KeyW'], 5)
    out.cabinet = go(-1.2, -3, 0, ['KeyW'], 4)
    out.through = go(1, 0, -Math.PI / 2, ['KeyW'], 3)
    out.open = a.doorOpen()
    go(-2, 4, 0, [], 3)
    out.closed = a.doorOpen()
    return out
  })
  ok('every view starts where one can walk', !r.stuck.length, r.stuck.join(', '))
  ok('150 s random run never enters a solid', r.inside === 0, r.inside)
  ok('standing eye height 1.55-1.7 m', r.eye > 1.55 && r.eye < 1.7, r.eye.toFixed(2))
  ok('crouch lowers the eye', r.crouch < 1.15, r.crouch.toFixed(2))
  ok('P opens the performance panel', r.perf)
  ok('T switches the mood', r.mood[0] !== r.mood[1] && r.mood[2] === 1, r.mood.slice(0, 2).join(' > '))
  ok('wall stops the walker', r.wall.x > -3.8 && r.wall.x < -3.6, r.wall.x.toFixed(2))
  ok('cabinet is solid', r.cabinet.z > -5, r.cabinet.z.toFixed(2))
  ok('sliding door opens and lets one through', r.open === 1 && r.through.x > 4.3, r.through.x.toFixed(2))
  ok('door closes behind', r.closed === 0)
  await page.evaluate(() => window.app.resume())
  await page.mouse.click(160, 60)
  await page.waitForFunction((k) => window.app.frames > k, 3 + (await page.evaluate(() => window.app.frames)), { timeout: 60000 })
  ok('sound starts and frames keep coming without errors', !h.problems.some((p) => !p.startsWith('test failed')))
} catch (e) {
  bad(e.message.slice(0, 800))
}
record('check', !h.problems.length, { tests })
await h.finish()
