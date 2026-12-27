// npm run around [-- --only=back,feet --night]
// A visitor turns round. This takes the pictures you did not plan: from the main view to the left, behind and to the right, down at the feet, up,
// close to the nearest wall and thing, and from the far end of the room. The cameras are chosen here, so you cannot flatter yourself.
// Writes shots/around/<name>.png and shots/around/sheet.jpg, main view first. The question for every picture: is it as convincing as the first one?
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { args, open } from './harness.mjs'
import { record } from './status.mjs'

const h = await open({ query: 'freeze&clean&pr=1', width: 896, height: 512 }),
  { page } = h
mkdirSync('shots/around', { recursive: true })
await h.frames(1)
const list = await page.evaluate(async () => {
  const { scene, views, THREE, walker } = window.app,
    v = Object.values(views)[0],
    meshes = []
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && !/^(glass|water|decal|sky dome)/.test(o.name)) meshes.push(o)
  })
  const eye = new THREE.Vector3(...v.pos),
    f = new THREE.Vector3(...v.look).sub(eye).setY(0).normalize(),
    turn = (d, a) => d.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a),
    ray = new THREE.Raycaster(),
    hit = (from, dir) => {
      ray.set(from, dir)
      ray.far = 60
      return ray.intersectObjects(meshes, false)[0]
    }
  const shot = (name, from, to) => ({ name, pos: from.toArray(), look: to.toArray() }),
    at = (from, dir, y = -0.12) => from.clone().add(dir).setY(from.y + y)
  const out = [
    { name: 'main', pos: v.pos, look: v.look, fov: v.fov, shift: v.shift },
    shot('left', eye, at(eye, turn(f, Math.PI / 2))),
    shot('back', eye, at(eye, turn(f, Math.PI))),
    shot('right', eye, at(eye, turn(f, -Math.PI / 2))),
    shot('feet', eye, eye.clone().addScaledVector(f, 0.75).setY(eye.y - 1.6)),
    shot('up', eye, eye.clone().addScaledVector(f, 1).setY(eye.y + 1.1)),
  ]
  // walk on in eight directions as far as one really can
  const walk = (dir) => {
    const p = eye.clone()
    for (let d = 0.2; d < 40; d += 0.2) {
      const q = eye.clone().addScaledVector(dir, d)
      if (walker.ground(q.x, q.z) === null) break
      p.copy(q)
    }
    return p
  }
  walker.view(v)
  const ends = Array.from({ length: 8 }, (_, i) => turn(f, (i * Math.PI) / 4)).map((d) => ({ d, p: walk(d) }))
  const near = ends
    .map(({ d, p }) => ({ d, p, h: hit(p, d) }))
    .filter((e) => e.h && e.h.distance < 3)
    .sort((a, b) => a.h.distance - b.h.distance)
  if (near[0]) out.push(shot('close', near[0].p, near[0].h.point))
  if (near[1]) out.push(shot('close low', near[1].p, near[1].h.point.clone().setY(near[1].p.y - 1.25)))
  const last = ends.sort((a, b) => b.p.distanceTo(eye) - a.p.distanceTo(eye))[0]
  if (last.p.distanceTo(eye) > 1) out.push(shot('far end', last.p, at(last.p, last.d.clone().negate())))
  return out
})
await page.evaluate((n) => (window.app.pause(), window.app.set(Object.keys(window.app.views)[0], n)), !!args.night)
const shots = []
for (const o of list) {
  if (args.only && !args.only.split(',').includes(o.name)) continue
  await page.evaluate((o) => (window.app.look(o), window.app.resume()), o)
  await h.frames(5)
  await page.evaluate(() => (window.app.pause(), document.getElementById('load')?.remove()))
  const file = `shots/around/${o.name.replace(' ', '-')}.png`,
    png = await page.screenshot({ timeout: 120000 })
  writeFileSync(file, png)
  shots.push([o.name, file])
  console.log(`${file}   from (${o.pos.map((v) => v.toFixed(1)).join(', ')})`)
}
const sheet = await page.evaluate(
  async (items) => {
    const w = 560, hh = 320, c = Object.assign(document.createElement('canvas'), { width: w * 3, height: Math.ceil(items.length / 3) * (hh + 22) }), g = c.getContext('2d')
    g.fillStyle = '#222'
    g.fillRect(0, 0, c.width, c.height)
    g.font = '15px sans-serif'
    g.fillStyle = '#fff'
    for (const [i, [name, src]] of items.entries()) {
      const x = (i % 3) * w, y = Math.floor(i / 3) * (hh + 22)
      g.drawImage(await createImageBitmap(await (await fetch(src)).blob()), x, y + 22, w - 4, hh)
      g.fillText(name, x + 6, y + 16)
    }
    return c.toDataURL('image/jpeg', 0.9)
  },
  shots.map(([n, f]) => [n, 'data:image/png;base64,' + readFileSync(f).toString('base64')]),
)
writeFileSync('shots/around/sheet.jpg', Buffer.from(sheet.split(',')[1], 'base64'))
console.log(`NOW OPEN shots/around/sheet.jpg, then each picture. Compare each one with "main": bare walls, empty floor, blurred or stretched surfaces, things that end in the air?`)
if (!args.only) record('around', !h.problems.length, { shots: shots.map((s) => s[0]) })
await h.finish()
