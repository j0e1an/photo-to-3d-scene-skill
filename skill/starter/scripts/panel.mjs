// npm run panel -- --blocks       fast, no image server: the scene as plain blocks, from the main photograph's camera and from four sides
// npm run panel                   the same, then all four sides in ONE picture made realistic: refs/invented/sheet.jpg
// Reads panel.json: one list of things with their places in metres. All views come from this one list, so they show ONE place.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { findServer, run, upload } from './comfy.mjs'
import { record } from './status.mjs'

const form = `{
  "style": "small pharmacy in a side street of Lisbon, winter evening, cool white tube lamps, white wall tiles, grey stone floor, about 15 years old, clean",
  "main": "07",
  "room": { "x": [-2, 2], "z": [-3, 3], "h": 2.8 },
  "things": [
    { "name": "counter", "look": "pale green wooden counter with a glass front", "colour": "#b9cdb4", "size": [2.4, 1.0, 0.6], "at": [-0.5, 0, -1.6] },
    { "name": "wall clock", "look": "round white clock with a black rim", "colour": "#f2f2f2", "size": [0.3, 0.3, 0.05], "at": [0.4, 2.1, -2.97], "guess": true }
  ]
}
room    the same metres as match.json; the main photograph looks towards -z. Wall z[0] is in front of the photographer, z[1] behind, x[0] left, x[1] right.
size    [along x, height, along z] as it stands in the room.   at = [middle x, height of its FOOT above the floor, middle z]
A window or door in a wall is a thin block (0.05) in front of that wall. A curtain or sliding door that is open: only the part that is there, a gathered curtain is 0.2 to 0.3 wide. Leave out things thinner than 5 cm (curtain rails, wires); name them in the look of the thing they belong to.
colour  the REAL colour of the thing, never a signal colour: the image model keeps it.   guess = no photograph shows where it is`,
  stop = (m) => {
    console.error(`STOP: ${m}\n\nThe form of panel.json:\n${form}`)
    process.exit(1)
  }
if (!existsSync('panel.json')) stop('write panel.json first.')
let p
try {
  p = JSON.parse(readFileSync('panel.json', 'utf8'))
} catch (e) {
  stop('panel.json is not valid JSON: ' + e.message)
}
if (p.views && !p.room) stop('this panel.json has the old form ("views"). It painted every view alone, and each became a different place. Write it again with "room" and "things".')
if ((p.style ?? '').length < 60) stop('"style" is too short: place, time, light, floor, walls, colours, age')
const main = String(p.main ?? ''),
  photo = `refs/${main}.jpg`
if (!/^\d\d$/.test(main) || !existsSync(photo)) stop('"main" must be the number of the main photograph in refs/, like "07"')
const num = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite),
  R = p.room ?? {}
if (!num(R.x, 2) || !num(R.z, 2) || !(R.h > 0) || R.x[0] >= R.x[1] || R.z[0] >= R.z[1]) stop('"room" needs x: [left, right], z: [front, behind] and h, in metres, the smaller number first')
const T = p.things ?? [],
  bad = []
if (T.length < 6) stop(`${T.length} things; write the 6 to 25 largest and most important ones, also the doors and windows`)
for (const t of T) {
  const n = t.name ?? '(no name)'
  if (!t.name || (t.look ?? '').length < 8) bad.push(`${n}: needs "name" and "look" (what it is, material, colour)`)
  if (!/^#[0-9a-f]{6}$/i.test(t.colour ?? '')) bad.push(`${n}: "colour" must be like #b9cdb4`)
  if (!num(t.size, 3) || !t.size.every((v) => v > 0) || !num(t.at, 3)) {
    bad.push(`${n}: "size" and "at" need three numbers in metres`)
    continue
  }
  const [w, h, d] = t.size, [x, y, z] = t.at, e = 0.06
  if (x - w / 2 < R.x[0] - e || x + w / 2 > R.x[1] + e || z - d / 2 < R.z[0] - e || z + d / 2 > R.z[1] + e || y < -e || y + h > R.h + e) bad.push(`${n} stands outside the room`)
  const wall = Math.min(x - w / 2 - R.x[0], R.x[1] - x - w / 2, z - d / 2 - R.z[0], R.z[1] - z - d / 2) < 0.12,
    carried = T.some((o) => o !== t && num(o.at, 3) && num(o.size, 3) && Math.abs(o.at[0] - x) < (o.size[0] + w) / 2 && Math.abs(o.at[2] - z) < (o.size[2] + d) / 2 && Math.abs(o.at[1] + o.size[1] - y) < 0.06)
  if (y > 0.06 && !wall && !carried && y + h < R.h - 0.08) bad.push(`${n} floats: no wall behind it, nothing under it, and it does not reach the ceiling`)
}
for (const [i, a] of T.entries())
  for (const b of T.slice(i + 1))
    if (num(a.at, 3) && num(b.at, 3) && num(a.size, 3) && num(b.size, 3)) {
      const over = (k, ka) => (a.size[k] + b.size[k]) / 2 - Math.abs(a.at[ka] - b.at[ka]), up = Math.min(a.at[1] + a.size[1], b.at[1] + b.size[1]) - Math.max(a.at[1], b.at[1])
      if (Math.min(over(0, 0), over(2, 2), up) > 0.05) bad.push(`${a.name} and ${b.name} stand in each other`)
    }
if (bad.length) stop('correct these in panel.json:\n  ' + bad.join('\n  '))

mkdirSync('refs/invented/mine', { recursive: true })
writeFileSync('refs/invented/blank.html', '<!doctype html><script type="module">import * as T from "three"; window.T = T</script>')
const vite = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false, watch: null } })
await vite.listen()
const cam = await vite.ssrLoadModule('/src/match.ts').then((m) => m.MATCH),
  b = await launch(),
  page = await b.newPage(),
  data = (f) => 'data:image/jpeg;base64,' + readFileSync(f).toString('base64'),
  save = (f, d) => writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'))
await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/refs/invented/blank.html`)
await page.waitForFunction(() => window.T)
const made = await page.evaluate(
  async ({ R, things, cam, src }) => {
    const T = window.T, N = 1024, W = R.x[1] - R.x[0], D = R.z[1] - R.z[0], cx = (R.x[0] + R.x[1]) / 2, cz = (R.z[0] + R.z[1]) / 2,
      r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), sc = new T.Scene(), line = new T.LineBasicMaterial({ color: 0x333333 }), edges = new T.Scene(), solid = [], hid = []
    sc.add(new T.HemisphereLight(0xffffff, 0x999999, 2.4))
    const sun = new T.DirectionalLight(0xffffff, 1)
    sun.position.set(1, 3, 2)
    sc.add(sun)
    const box = (s, at, c, side) => {
      const g = new T.BoxGeometry(...s), m = new T.Mesh(g, new T.MeshLambertMaterial({ color: c, side }))
      m.position.set(at[0], at[1] + s[1] / 2, at[2])
      sc.add(m)
      const e = new T.LineSegments(new T.EdgesGeometry(g), line)
      e.position.copy(m.position)
      sc.add(e)
      if (side === T.FrontSide) solid.push([m, e])
      const f = new T.LineSegments(e.geometry, new T.LineBasicMaterial({ color: 0xff2020 }))
      f.position.copy(m.position)
      edges.add(f)
    }
    box([W, R.h, D], [cx, 0, cz], '#d4d4d4', T.BackSide)
    for (const t of things) box(t.size, t.at, t.colour, T.FrontSide)
    // the four sides
    r.setSize(N, N)
    const out = Object.assign(document.createElement('canvas'), { width: 2 * N, height: 2 * N }), g = out.getContext('2d'), e = 0.12, eye = Math.min(1.5, R.h * 0.66)
    // steps back as far as the wall, but not into a thing that stands there
    const inThing = (x, z) => things.some((t) => Math.abs(x - t.at[0]) < t.size[0] / 2 + 0.1 && Math.abs(z - t.at[2]) < t.size[2] / 2 + 0.1 && t.at[1] < eye + 0.1 && t.at[1] + t.size[1] > eye - 0.1)
    const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]]
    for (const [i, [dx, dz]] of sides.entries()) {
      const L = (dx ? W : D) / 2 - e, B = (dx ? D : W) / 2 - 0.25
      let best = [cx - dx * L, cz - dz * L]
      search: for (let back = L; back > -L * 0.5; back -= 0.1) for (const s of [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75]) {
        const x = cx - dx * back + dz * s * B, z = cz - dz * back + dx * s * B
        if (!inThing(x, z)) { best = [x, z]; break search }
      }
      const c = new T.PerspectiveCamera(80, 1, 0.08, 400)
      c.position.set(best[0], eye, best[1])
      c.lookAt(best[0] + dx * 5, eye - 0.5, best[1] + dz * 5)
      // a thing right before the camera that covers most of the view is left out of this view, or nothing of the wall is seen
      c.updateMatrixWorld()
      const ray = new T.Raycaster(), hits = new Map()
      for (let u = 0; u < 20; u++) for (let v = 0; v < 20; v++) {
        ray.setFromCamera(new T.Vector2((u + 0.5) / 10 - 1, (v + 0.5) / 10 - 1), c)
        const h = ray.intersectObjects(solid.map((s) => s[0]))[0]
        if (h && h.distance < 0.6 * (dx ? W : D)) hits.set(h.object, (hits.get(h.object) ?? 0) + 1 / 400)
      }
      const gone = solid.filter(([m]) => hits.get(m) > 0.4)
      for (const s of gone) {
        s.forEach((o) => (o.visible = false))
        hid.push([things[solid.indexOf(s)].name, ['ahead', 'right', 'behind', 'left'][i]])
      }
      r.render(sc, c)
      for (const s of gone) s.forEach((o) => (o.visible = true))
      g.drawImage(r.domElement, (i % 2) * N, (i >> 1) * N)
    }
    // the photograph with the outlines of the blocks, from its measured camera
    const m = await createImageBitmap(await (await fetch(src)).blob()), w = 900, h = Math.round((900 * m.height) / m.width), c = new T.PerspectiveCamera(cam.fov ?? 54, w / h, 0.05, 400)
    c.position.set(...cam.pos)
    c.lookAt(...cam.look)
    r.setSize(w, h)
    const o = Object.assign(document.createElement('canvas'), { width: 2 * w + 10, height: h }), q = o.getContext('2d')
    r.render(sc, c)
    q.drawImage(r.domElement, 0, 0)
    q.drawImage(m, w + 10, 0, w, h)
    r.setClearColor(0, 0)
    const r2 = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
    r2.setSize(w, h)
    r2.render(edges, c)
    q.drawImage(r2.domElement, w + 10, 0)
    q.font = 'bold 15px sans-serif'
    q.textAlign = 'center'
    c.updateMatrixWorld()
    for (const t of things) {
      const v = new T.Vector3(t.at[0], t.at[1] + t.size[1] / 2, t.at[2]).project(c)
      if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue
      const x = w + 10 + ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h
      q.lineWidth = 4
      q.strokeStyle = '#000'
      q.strokeText(t.name, x, y)
      q.fillStyle = '#ffe600'
      q.fillText(t.name, x, y)
    }
    return { blocks: out.toDataURL('image/png'), check: o.toDataURL('image/jpeg', 0.9), hid }
  },
  { R, things: T, cam, src: data(photo) },
)
save('refs/invented/blocks.png', made.blocks)
save('refs/invented/check.jpg', made.check)
// the same places as lines for the construction plan
writeFileSync(
  'refs/invented/layout.txt',
  T.map((t) => `  { name: ${JSON.stringify(t.name)}, x: ${t.at[0]}, z: ${t.at[2]}${t.at[1] ? `, y: ${t.at[1]}` : ''}, size: [${t.size.join(', ')}], ready: false },`).join('\n') + '\n',
)
console.log(`refs/invented/check.jpg    OPEN IT: left the blocks, right refs/${main}.jpg with the same blocks as red outlines. Each outline must lie on its thing. If not, correct "at" and "size".
refs/invented/blocks.png   OPEN IT: the four sides (ahead, right / behind, left). Each thing on the right wall?`)
for (const [n, v] of made.hid) console.log(`HINT  ${n} covers most of the view "${v}", so it is left out there. Is it really so large? A curtain or sliding door that is open is a narrow block (a gathered curtain is 0.2 to 0.3 m wide), not the whole way it can move.`)
const end = async (ok, data) => {
  await b.close()
  await vite.close()
  record('panel', ok, { views: ['main', 'ahead', 'right', 'behind', 'left'], ...data })
  process.exit(ok ? 0 : 1)
}
if (process.argv.includes('--blocks')) {
  console.log('Both right? Then:  npm run panel     (2 to 5 minutes, use a long timeout)')
  await b.close()
  await vite.close()
  process.exit(0)
}

// ---------------------------------------------------------------- blocks become real things, all four sides in one picture
const where = (t) => {
    const [w, h, d] = t.size, [x, y, z] = t.at, near = [[z - d / 2 - R.z[0], 'on the wall ahead'], [R.x[1] - x - w / 2, 'on the right wall'], [R.z[1] - z - d / 2, 'on the wall behind'], [x - w / 2 - R.x[0], 'on the left wall']].sort((a, b) => a[0] - b[0])[0]
    const shape = h < 0.15 * Math.max(w, d) ? 'flat' : h > 2 * Math.max(w, d) ? 'tall narrow' : h < 0.5 * Math.max(w, d) ? 'low wide' : ''
    return `${shape} block ${near[0] < 0.25 ? near[1] : 'free in the room'}${y > 0.3 ? `, ${y.toFixed(1)} m up` : ''}`.trim()
  },
  ask = `<Picture 1> is a drawing of plain blocks: four views of ONE room, two by two, from four camera positions. Top left looks ahead, top right looks to the right wall, bottom left looks to the wall behind, bottom right looks to the left wall. Turn it into four realistic photographs, two by two, of this one room. Keep the camera, the walls and the exact place and size of every block in each of the four pictures. Each block is only a stand-in for the size and place of a real thing; replace it completely by that thing: ${T.map((t) => `${where(t)} = ${t.look}`).join('; ')}. Nothing else is added; where there is no block, the wall is bare; a thing without a block in a picture is not seen in that picture. Never copy <Picture 2> as one of the four pictures. A block that is bigger than its thing disappears; behind the thing is bare wall, never a slab, plate or board. A thing that is seen in two pictures looks the same in both. The place: ${p.style}. Materials, colours and light are those of <Picture 2>, a photograph of the place; its arrangement does not count. Realistic, no people, no words.`,
  own = ['png', 'jpg', 'jpeg', 'webp'].map((e) => `refs/invented/mine/panel.${e}`).find(existsSync),
  server = own ? null : await findServer()
let pic = own ? readFileSync(own) : null
if (!own && server?.turner) {
  const jpg = await page.evaluate(async (d) => {
    const m = await createImageBitmap(await (await fetch(d)).blob()), k = Math.min(1, 1536 / Math.max(m.width, m.height)), c = Object.assign(document.createElement('canvas'), { width: m.width * k, height: m.height * k })
    c.getContext('2d').drawImage(m, 0, 0, c.width, c.height)
    return c.toDataURL('image/png')
  }, data(photo))
  const name = 'panel_' + Date.now(),
    one = await upload(server.url, readFileSync('refs/invented/blocks.png'), name + '_1.png'),
    two = await upload(server.url, Buffer.from(jpg.split(',')[1], 'base64'), name + '_2.png')
  pic = await run(server.url, server.turner.graph([one, two], ask, Math.floor(Math.random() * 1e9))).catch((e) => (console.log('FAIL  ' + e.message.slice(0, 300)), null))
  if (!pic) await end(false)
}
if (!pic)
  console.log(`No image server with a model for this answered. Give refs/invented/blocks.png and refs/${main}.jpg, in this order, to Gemini (Nano Banana) or ChatGPT, or let the user do it, save the answer as refs/invented/mine/panel.png, then run this again:
   ${ask}
Without any such tool show the user the blocks: refs/invented/sheet.jpg has them now. Never paint the views one by one from words: each becomes a different room.`)
const sheet = await page.evaluate(
  async ({ photo, pic, blocks, main }) => {
    const get = async (d) => createImageBitmap(await (await fetch(d)).blob()), a = await get(photo), k = await get(blocks), m = pic ? await get(pic) : k,
      S = 620, c = Object.assign(document.createElement('canvas'), { width: 3 * S, height: 2 * (S + 30) }), g = c.getContext('2d'), names = ['ahead', 'right', 'behind', 'left']
    g.fillStyle = '#222'
    g.fillRect(0, 0, c.width, c.height)
    g.font = 'bold 18px sans-serif'
    const word = (t, x, y, col) => { g.fillStyle = col; g.fillText(t, x + 8, y + 21) }
    const f = Math.min((S - 6) / a.width, S / a.height)
    g.drawImage(a, 0, 30, a.width * f, a.height * f)
    word(`real photograph ${main}`, 0, 0, '#fff')
    g.drawImage(k, 0, S + 60, S - 6, S)
    word('the plan as blocks', 0, S + 30, '#fff')
    names.forEach((n, i) => {
      const x = (1 + (i % 2)) * S, y = (i >> 1) * (S + 30)
      g.drawImage(m, ((i % 2) * m.width) / 2, ((i >> 1) * m.height) / 2, m.width / 2, m.height / 2, x, y + 30, S - 6, S)
      word(`${n}   ${pic ? 'INVENTED: not a photograph' : 'blocks only'}`, x, y, '#ff9d94')
    })
    return c.toDataURL('image/jpeg', 0.9)
  },
  { photo: data(photo), blocks: data('refs/invented/blocks.png'), pic: pic && 'data:image/png;base64,' + pic.toString('base64'), main },
)
save('refs/invented/sheet.jpg', sheet)
const guess = T.filter((t) => t.guess).map((t) => t.name)
console.log(`refs/invented/sheet.jpg    OPEN IT. Compare the four sides with the blocks: the same things on the same walls, no plain block left? Count each thing in each view: nothing twice (taps, bars, towels). "right", "behind" and "left" must show other walls; a view that looks like the photograph again is a failure.
If not, run  npm run panel  again (each run is a new picture), or correct "look" and "colour".${guess.length ? `\nPlaces that are only guessed, tell the user: ${guess.join(', ')}` : ''}`)
await end(true, { realistic: !!pic })
