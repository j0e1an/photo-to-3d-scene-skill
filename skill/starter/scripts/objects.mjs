// npm run objects [-- --only=bench,counter --night]
// Takes one photograph of every b.object(...). The script chooses the camera: three-quarter view from the front, filling the frame.
// Then makes shots/objects/sheet.jpg. Look at the sheet AND at each single picture.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { args, open } from './harness.mjs'
import { stamp } from './stamp.mjs'
import { record, result } from './status.mjs'

const h = await open({ query: 'freeze&rest&clean&pr=1', width: 1120, height: 800 }),
  { page } = h
mkdirSync('shots/objects', { recursive: true })
await h.frames(1)
const list = await page.evaluate(() => {
  const { objects, scene, THREE } = window.app,
    seen = new Map()
  scene.updateMatrixWorld(true)
  const meshes = []
  scene.traverse((o) => {
    if (o.isMesh && !o.name.startsWith('glass')) meshes.push(o)
  })
  for (const o of objects) {
    if (seen.has(o.name)) {
      seen.get(o.name).copies++
      continue
    }
    const centre = o.box.getCenter(new THREE.Vector3()),
      size = o.box.getSize(new THREE.Vector3()),
      radius = size.length() / 2
    const far = Math.max(0.7, (radius / Math.sin(0.4)) * 0.86)
    let best = null
    for (const [turn, up] of [0.22, 0.6, 1.1].flatMap((up) => [0.5, -0.5, 0.15, 0.9, -0.9].map((turn) => [turn, up]))) {
      // first direction from which nothing stands in the way
      const dir = o.front
          .clone()
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), turn)
          .setY(up)
          .normalize(),
        ray = new THREE.Raycaster(centre, dir, 0, far),
        inside = o.box.clone().expandByScalar(0.03)
      const wall = ray.intersectObjects(meshes, false).find((i) => !inside.containsPoint(i.point)),
        d = wall ? wall.distance - 0.1 : far
      if (!best || d > best.d + 0.05) best = { d, eye: centre.clone().addScaledVector(dir, d) }
      if (!wall) break
    }
    seen.set(o.name, {
      name: o.name,
      near: best.d < far * 0.55,
      copies: 1,
      parts: o.parts,
      prints: o.prints,
      models: o.models,
      colours: o.colours,
      size: size.toArray().map((v) => +v.toFixed(2)),
      pos: best.eye.toArray(),
      look: centre.toArray(),
    })
  }
  return [...seen.values()]
})
if (!list.length) h.bad("no named objects. Wrap each piece of equipment in b.object('name', x, y, z, ry, () => { ... })")
const wanted = args.only?.split(','),
  shots = [],
  old = result('objects')?.objects ?? {},
  objects = {}
for (const o of list) {
  const slug = o.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    file = `shots/objects/${slug}.png`
  // --new: only what was added or changed since its last picture
  const was = old[o.name]
  if (args.new && was && existsSync(file) && was.parts === o.parts && was.prints === o.prints && was.size?.join() === o.size.join()) { objects[o.name] = was; continue }
  if (wanted && !wanted.some((w) => o.name.includes(w))) {
    if (old[o.name]) objects[o.name] = old[o.name]
    continue
  }
  await page.evaluate(
    ([o, n]) => {
      window.app.set({ name: o.name, pos: o.pos, look: o.look }, n)
      window.app.resume()
    },
    [o, !!args.night],
  )
  await h.frames(6)
  await page.evaluate(() => {
    window.app.pause()
    document.getElementById('load')?.remove()
  })
  writeFileSync(file, await page.screenshot({ timeout: 120000 }))
  shots.push([`${o.name}   ${o.size.join(' x ')} m   ${o.parts} parts, ${o.prints} prints`, file])
  const stamps = [...new Set([...(old[o.name]?.stamps ?? []), stamp()])]
  objects[o.name] = { ...o, file, stamps } // stamps: in how many versions of the scene it was photographed
  if (o.near)
    console.log(
      `      something stands close in front of "${o.name}", so the picture shows only a part of it. Can people really reach it there?`,
    )
  console.log(
    `${o.name.padEnd(26)} ${String(o.parts).padStart(4)} parts  ${String(o.prints).padStart(3)} prints  size x,y,z ${o.size.join(' x ')} m  x${o.copies}  ${file}`,
  )
  // a large thing of a few boxes is a fault; a small simple thing (a plate, a bucket) may be simple
  if (o.parts < 12 && !o.models)
    ((o.parts < 6 && Math.max(...o.size) > 1.2) ? h.bad : (t) => console.log('note  ' + t))(
      `"${o.name}" has only ${o.parts} parts. Look at its reference photograph and add what is really there and missing here (no filler)`,
    )
}
if (shots.length) {
  const sheet = await page.evaluate(
    async (items) => {
      const w = 560,
        th = 430,
        across = Math.min(3, items.length),
        c = Object.assign(document.createElement('canvas'), { width: across * w, height: Math.ceil(items.length / across) * th }),
        g = c.getContext('2d')
      for (const [i, [label, data]] of items.entries()) {
        const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob()),
          x = (i % across) * w,
          y = Math.floor(i / across) * th
        g.drawImage(b, x, y, w - 4, 400)
        g.fillStyle = '#fff'
        g.font = '15px sans-serif'
        g.fillText(label, x + 6, y + 420)
      }
      return c.toDataURL('image/jpeg', 0.88)
    },
    shots.map(([l, f]) => [l, readFileSync(f).toString('base64')]),
  )
  writeFileSync('shots/objects/sheet.jpg', Buffer.from(sheet.split(',')[1], 'base64'))
  console.log('NOW OPEN each picture named above and compare it with its reference photograph.')
}
record('objects', !h.problems.length, { objects })
await h.finish()
