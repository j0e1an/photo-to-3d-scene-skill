// npm run map      Turns the official map (refs/plan.jpg) into places in the room.
//   1. without map.json: refs/plan-grid.jpg, the map with a grid (0 to 1000), and the form of map.json
//   2. with map.json: refs/map-room.jpg, your part seen straight from above with a grid in metres, and where each thing stands: x, z for room.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'
import { FLOORS, MAP, MAPFORM, readMap } from './mapped.mjs'
import { straighten } from './quad.mjs'
import { record } from './status.mjs'
const stop = (t) => { record('map', false, { why: t }); console.error('STOP: ' + t); process.exit(1) }
if (!existsSync('refs/plan.jpg')) stop('refs/plan.jpg is missing. The official map or floor plan of the place:  npm run refs -- --plan=<address of a pdf or picture>   (or save it there yourself)')
const src = 'data:image/jpeg;base64,' + readFileSync('refs/plan.jpg').toString('base64'), b = await launch(), p = await b.newPage(), M = readMap()
/** the map with its grid, the parts and the points */
const grid = await p.evaluate(async ([src, parts]) => {
  const i = await createImageBitmap(await (await fetch(src)).blob()), k = 1800 / Math.max(i.width, i.height), W = Math.round(i.width * k), H = Math.round(i.height * k), c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'), X = (v) => (v * W) / 1000, Y = (v) => (v * H) / 1000
  g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, W, H)
  for (let v = 50; v < 1000; v += 50) {
    g.strokeStyle = v % 100 ? 'rgba(255,0,90,.16)' : 'rgba(255,0,90,.5)'; g.lineWidth = 1
    g.beginPath(); g.moveTo(X(v), 0); g.lineTo(X(v), H); g.moveTo(0, Y(v)); g.lineTo(W, Y(v)); g.stroke()
    if (v % 100) continue
    g.font = 'bold 17px sans-serif'
    for (const [t, x, y] of [[v, X(v) + 3, 17], [v, X(v) + 3, H - 5], [v, 3, Y(v) - 4], [v, W - 36, Y(v) - 4]]) { g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(x - 2, y - 15, 34, 18); g.fillStyle = '#c00040'; g.fillText(t, x, y) }
  }
  parts.forEach(({ part, things }, n) => {
    g.strokeStyle = g.fillStyle = ['#d00000', '#0050d0'][n]; g.lineWidth = 4
    g.beginPath(); part.forEach(([x, y], j) => g[j ? 'lineTo' : 'moveTo'](X(x), Y(y))); g.closePath(); g.stroke()
    g.font = 'bold 18px sans-serif'
    for (const [name, [x, y]] of Object.entries(things)) { g.beginPath(); g.arc(X(x), Y(y), 6, 0, 7); g.fill(); g.fillText(name, X(x) + 9, Y(y) - 6) }
  })
  return c.toDataURL('image/jpeg', 0.9).split(',')[1]
}, [src, M ? FLOORS.filter((f) => M.floors[f]).map((f) => ({ part: M.map[f].part, things: Object.fromEntries(Object.entries(M.map[f].things ?? {}).filter(([n]) => M.floors[f][n])) })) : []])
writeFileSync('refs/plan-grid.jpg', Buffer.from(grid, 'base64'))
if (!M) {
  await b.close()
  console.log(`OPEN refs/plan-grid.jpg: the map with a grid, 0 to 1000 across and down.\nChoose the part you build, then write ${MAP}:\n${MAPFORM}\nThen again:  npm run map`)
  process.exit(0)
}
const pics = []
for (const f of FLOORS.filter((f) => M.floors[f] && M.size)) {
  const [w, l] = M.size, k = Math.min(900 / w, 1100 / l)
  pics.push({ name: f, w, l, k, pic: await straighten(p, src, M.map[f].part, Math.round(w * k), Math.round(l * k)), things: M.floors[f] })
}
if (pics.length) {
  const sheet = await p.evaluate(async (pics) => {
    const pad = 46, c = Object.assign(document.createElement('canvas'), { width: pics.reduce((s, q) => s + q.w * q.k + 2 * pad, 0), height: Math.max(...pics.map((q) => q.l * q.k)) + 2 * pad }), g = c.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
    let x0 = pad
    for (const q of pics) {
      const W = q.w * q.k, H = q.l * q.k, X = (x) => x0 + (x + q.w / 2) * q.k, Z = (z) => pad + (z + q.l / 2) * q.k
      g.drawImage(await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + q.pic)).blob()), x0, pad)
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x0, pad, W, H)
      g.font = '13px sans-serif'; g.lineWidth = 1; g.strokeStyle = 'rgba(0,0,0,.28)'; g.fillStyle = '#333'
      for (let x = Math.ceil(-q.w / 10) * 5; x <= q.w / 2; x += 5) { g.beginPath(); g.moveTo(X(x), pad); g.lineTo(X(x), pad + H); g.stroke(); g.fillText('x ' + x, X(x) - 10, pad + H + 16) }
      for (let z = Math.ceil(-q.l / 10) * 5; z <= q.l / 2; z += 5) { g.beginPath(); g.moveTo(x0, Z(z)); g.lineTo(x0 + W, Z(z)); g.stroke(); g.fillText('z ' + z, x0 - 40, Z(z) + 4) }
      g.font = 'bold 17px sans-serif'; g.fillText(`${q.name}: back wall`, x0, pad - 12)
      for (const [n, [x, z]] of Object.entries(q.things)) { g.fillStyle = '#d00000'; g.beginPath(); g.arc(X(x), Z(z), 6, 0, 7); g.fill(); g.fillText(n, Math.min(X(x) + 9, x0 + W - g.measureText(n).width), Z(z) - 6) }
      x0 += W + 2 * pad
    }
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]
  }, pics)
  writeFileSync('refs/map-room.jpg', Buffer.from(sheet, 'base64'))
}
await b.close()
for (const f of FLOORS) for (const [n, [x, z]] of Object.entries(M.floors[f] ?? {})) console.log(`${f.padEnd(6)} ${n.padEnd(28)} x ${x}, z ${z}`)
if (M.wrong.length) stop(`correct these in map.json:\n  ${M.wrong.join('\n  ')}`)
record('map', true)
console.log(`OPEN refs/plan-grid.jpg (is every point on its thing, does the frame lie on the part you want?) and refs/map-room.jpg (your part from above, in metres).
In room.json every one of these things says  "map": "<name>"  (stairs and escalators in "joins" too), and stands there; npm run room compares. The room has the size ${M.size.join(' x ')} m.`)
