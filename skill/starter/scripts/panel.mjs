// npm run panel              A simple 3D model of the whole place, seen from four sides: refs/invented/sheet.jpg. The user approves THIS. Fast, no image server.
// npm run panel -- --real    afterwards, if wanted: an image model gives these four views real materials: refs/invented/mood.jpg. Only a mood; it decides nothing.
// Reads panel.json (what stands where, in metres) and rough.mjs (a simple, recognizable shape for each thing). All views come from one model, so they show ONE place.
import { panelStamp, matched } from './gates.mjs'
import { inspect } from './inspection.mjs'
import { viewFaults } from './visibility.mjs'
import { requirePhoto } from './evidence.mjs'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { findServer, run, upload } from './comfy.mjs'
import { people, sense } from './sense.mjs'
import { oddSizes } from './sizes.mjs'
import { sideCams } from './cams.mjs'
import { record } from './status.mjs'

const form = `{
  "style": "small pharmacy in a side street of Lisbon, winter evening, cool white tube lamps, white wall tiles, grey stone floor, about 15 years old, clean",
  "main": "07",
  "differs": "nothing",
  "room": { "x": [-2, 2], "z": [-3, 3], "h": 2.8, "wall": "#eeeeea", "floor": "#a9a7a2", "ceiling": "#f4f4f2" },
  "things": [
    { "name": "counter", "look": "pale green wooden counter with a glass front", "for": "customers stand before it, the pharmacist behind", "colour": "#b9cdb4", "size": [2.4, 1.0, 0.6], "at": [-0.5, 0, -1.6] },
    { "name": "wall clock", "look": "round white clock with a black rim", "for": "everybody who waits reads it", "colour": "#f2f2f2", "size": [0.3, 0.3, 0.05], "at": [0.4, 2.1, -2.97], "guess": true }
  ]
}
differs which LARGE things of the main photograph are left out or replaced, and who decided it. Nobody decided: ask the user first, or keep them.
for     who uses it, and from where. Think of that person before you give it a place: a mirror belongs over the middle of the basin, a tap over it, a switch beside the door.
"with": "counter", "how": "centred" | "above" | "on" | "in" | "beside" = it belongs to another thing; that is checked, and it moves when the other one moves
"gap": [["counter", 0.9, 1.4]] = the space between this thing and another, least and most, from edge to edge. Usual ones:  npm run space -- sofa table
room    the same metres as match.json; the main photograph looks towards -z. Wall z[0] is in front of the photographer, z[1] behind, x[0] left, x[1] right.
size    [along x, height, along z] as it stands in the room.   at = [middle x, height of its FOOT above the floor, middle z]
A window or door in a wall is a thin block (0.05) in front of that wall. A curtain or sliding door that is open: only the part that is there, a gathered curtain is 0.2 to 0.3 wide. Leave out things thinner than 5 cm (curtain rails, wires); name them in the look of the thing they belong to.
colour  the REAL colour of the thing.   guess = no photograph shows where it is
"key": true = small, but everybody looks at it (a shower, a coffee machine): it gets the same care as the largest things`,
  shapes = `rough.mjs: one function for each thing, 3 to 20 simple shapes, so that everybody recognizes it at once. Whole examples: examples/bathroom in the folder of the skill.
export default {
  counter: (k) => {
    k.box(2.36, 0.94, 0.56, '#b9cdb4')                            // w, h, d, colour, x, height of the underside, z
    k.box(2.4, 0.06, 0.6, '#8a6a48', 0, 0.94, 0)
    for (const x of [-0.8, 0, 0.8]) k.bar([x - 0.06, 0.6, 0.29], [x + 0.06, 0.6, 0.29], 0.008, '#c8ccd0', k.chrome)
  },
  'wall clock': (k) => {
    k.bar([0, 0.15, -0.02], [0, 0.15, 0.02], 0.15, '#222222')
    k.bar([0, 0.15, -0.02], [0, 0.15, 0.024], 0.135, '#fafafa')
  },
}
Also: k.cyl  k.tube  k.ball  k.lathe  k.cloth (curtains)  k.vessel (bathtub, sink, crate)  k.leaves  - see scripts/rough-kit.mjs`,
  stop = (m) => {
    console.error(`STOP: ${m}\n\nThe form of panel.json:\n${form}\n\n${shapes}`)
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
requirePhoto(main, true)
if (!(p.differs ?? '').trim()) stop('"differs" is missing: compare your list with the main photograph. Which large things of it are left out or replaced, and who decided it? "nothing" if all are there')
if (!existsSync('rough.mjs')) stop('write rough.mjs too: a recognizable shape for each thing. Plain boxes are not enough; nobody can judge them')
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
for (const o of oddSizes(T)) bad.push(`${o}. Is it really so? Then say where the size comes from: "sizeFrom": "..."`)
for (const t of T) if ((t.for ?? '').trim().length < 12) bad.push(`${t.name}: "for" is missing: who uses it, standing or sitting where? ("who washes at the basin sees their face")`)
for (const f of T.every((t) => num(t.at, 3) && num(t.size, 3)) ? sense(T, R) : []) bad.push(`${f.thing}: ${f.text}. (Only if a photograph shows it so, or the user wants it: "sense": "photo ${main}: ...")`)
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
  async ({ R, things, cam, src, folk, four, landmarks }) => {
    const T = window.T, { kit } = await import('/scripts/rough-kit.mjs'), rough = (await import('/rough.mjs?' + Date.now())).default, wrong = [], N = 1024, W = R.x[1] - R.x[0], D = R.z[1] - R.z[0], cx = (R.x[0] + R.x[1]) / 2, cz = (R.z[0] + R.z[1]) / 2,
      r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), sc = new T.Scene(), edges = new T.Scene(), solid = [], hid = []
    sc.add(new T.HemisphereLight(0xffffff, 0xf0eeea, 2.5))
    const sun = new T.DirectionalLight(0xffffff, 0.9), far = Math.hypot(W, D, R.h)
    sun.position.set(cx + far * 0.25, far, cz + far * 0.35)
    sun.target.position.set(cx, 0, cz)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.bias = -0.0005
    Object.assign(sun.shadow.camera, { left: -far, right: far, top: far, bottom: -far, far: far * 3 })
    sc.add(sun, sun.target)
    r.shadowMap.enabled = true
    r.toneMapping = T.NeutralToneMapping
    // the room: seen from inside only
    const sideOf = [R.wall, R.wall, R.ceiling, R.floor, R.wall, R.wall].map((c, i) => new T.MeshStandardMaterial({ color: c ?? ['#eeeeea', '#eeeeea', '#f4f4f2', '#a9a7a2', '#eeeeea', '#eeeeea'][i], side: T.BackSide, roughness: 0.8 })),
      shell = new T.Mesh(new T.BoxGeometry(W, R.h, D), sideOf)
    shell.position.set(cx, R.h / 2, cz)
    shell.receiveShadow = true
    sc.add(shell)
    const outline = (s, at) => {
      const f = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(...s)), new T.LineBasicMaterial({ color: 0xff2020 }))
      f.position.set(at[0], at[1] + s[1] / 2, at[2])
      edges.add(f)
    }
    outline([W, R.h, D], [cx, 0, cz])
    for (const t of things) {
      outline(t.size, t.at)
      const g = new T.Group(), make = rough[t.shape ?? t.name]
      if (!make) { wrong.push(`${t.name}: no function in rough.mjs`); continue }
      try { make(kit(g)) } catch (e) { wrong.push(`${t.name}: ${e.message}`); continue }
      g.updateMatrixWorld(true)
      const b = new T.Box3().setFromObject(g), e = 0.04, [w, h, d] = t.size
      if (g.children.length < 2) wrong.push(`${t.name}: only one shape. What makes people recognize it? Add it`)
      if (b.min.x < -w / 2 - e || b.max.x > w / 2 + e || b.min.y < -e || b.max.y > h + e || b.min.z < -d / 2 - e || b.max.z > d / 2 + e) wrong.push(`${t.name}: its shapes reach x ${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)}, y ${b.min.y.toFixed(2)}..${b.max.y.toFixed(2)}, z ${b.min.z.toFixed(2)}..${b.max.z.toFixed(2)}, but its size is ${t.size.join(' x ')}: x and z go from minus half to plus half, y starts at 0`)
      const s = b.getSize(new T.Vector3())
      if (s.x < w * 0.7 - e || s.y < h * 0.7 - e || s.z < d * 0.7 - e) wrong.push(`${t.name}: its shapes are only ${[s.x, s.y, s.z].map((v) => v.toFixed(2)).join(' x ')}, but its size is ${t.size.join(' x ')}. One of them is wrong`)
      g.name = t.name
      g.position.set(...t.at)
      sc.add(g)
      solid.push([g])
    }
    if (wrong.length) return { wrong }
    // the four sides
    r.setSize(N, N)
    const out = Object.assign(document.createElement('canvas'), { width: 2 * N, height: 2 * N }), g = out.getContext('2d')
    const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]]
    for (const [i, [dx, dz]] of sides.entries()) {
      const c = new T.PerspectiveCamera(80, 1, 0.08, 4000)
      c.position.set(...four[i].pos)
      c.lookAt(...four[i].look)
      // a thing right before the camera that covers most of the view is left out of this view, or nothing of the wall is seen
      c.updateMatrixWorld()
      const ray = new T.Raycaster(), hits = new Map()
      for (let u = 0; u < 20; u++) for (let v = 0; v < 20; v++) {
        ray.setFromCamera(new T.Vector2((u + 0.5) / 10 - 1, (v + 0.5) / 10 - 1), c)
        const h = ray.intersectObjects(solid.map((s) => s[0]), true)[0]
        let top = h?.object
        while (top && top.parent !== sc) top = top.parent
        if (h && h.distance < 0.6 * (dx ? W : D)) hits.set(top, (hits.get(top) ?? 0) + 1 / 400)
      }
      const gone = solid.filter(([m]) => hits.get(m) > 0.25)
      for (const s of gone) {
        s.forEach((o) => (o.visible = false))
        hid.push([things[solid.indexOf(s)].name, ['ahead', 'right', 'behind', 'left'][i]])
      }
      r.render(sc, c)
      for (const s of gone) s.forEach((o) => (o.visible = true))
      g.drawImage(r.domElement, (i % 2) * N, (i >> 1) * N)
    }
    // what the people in this room see
    let use = null
    if (folk.length) {
      const M = 640, uc = Object.assign(document.createElement('canvas'), { width: folk.length * M, height: M + 30 }), ug = uc.getContext('2d')
      ug.fillStyle = '#222'
      ug.fillRect(0, 0, uc.width, uc.height)
      ug.font = 'bold 19px sans-serif'
      r.setSize(M, M)
      for (const [i, f] of folk.entries()) {
        const c = new T.PerspectiveCamera(75, 1, 0.05, 4000)
        c.position.set(...f.pos)
        c.lookAt(...f.look)
        r.render(sc, c)
        ug.drawImage(r.domElement, i * M, 30)
        ug.fillStyle = '#ffd27a'
        ug.fillText(f.text, i * M + 6, 21)
      }
      use = uc.toDataURL('image/jpeg', 0.9)
    }
    // the photograph with the outlines of the blocks, from its measured camera
    const m = await createImageBitmap(await (await fetch(src)).blob()), w = 900, h = Math.round((900 * m.height) / m.width), c = new T.PerspectiveCamera(cam.fov ?? 54, w / h, 0.05, 4000)
    c.position.set(...cam.pos)
    c.lookAt(...cam.look)
    if (cam.shift) c.setViewOffset(w, h, 0, -cam.shift * 0.5 * h, w, h)
    r.setSize(w, h)
    const o = Object.assign(document.createElement('canvas'), { width: 2 * w + 10, height: h }), q = o.getContext('2d')
    r.render(sc, c)
    const { auditView } = await import('/scripts/visibility.mjs')
    const { orientation } = await import('/scripts/orientation.mjs')
    const slopes = orientation(things,rough,R)
    const hero = r.domElement.toDataURL('image/png')
    const audit = auditView(T, c, solid.map(([group]) => group), landmarks)
    q.drawImage(r.domElement, 0, 0)
    q.drawImage(m, w + 10, 0, w, h)
    // places that shine in the photograph and are black in the model: something is missing there, or something else stands in front
    const tiles = (x0) => {
      const s = Object.assign(document.createElement('canvas'), { width: 160, height: 90 }), k = s.getContext('2d'), l = new Array(144).fill(0)
      k.imageSmoothingQuality = 'high'
      k.drawImage(o, x0, 0, w, h, 0, 0, 160, 90)
      const d = k.getImageData(0, 0, 160, 90).data
      for (let i = 0; i < 14400; i++) l[Math.floor(i / 1600) * 16 + Math.floor((i % 160) / 10)] += (0.3 * d[i * 4] + 0.6 * d[i * 4 + 1] + 0.1 * d[i * 4 + 2]) / 100
      const row = [...l].sort((a, b) => a - b)
      return l.map((v) => [v, row.indexOf(v) / 143])
    }
    // places that are full of things in the photograph and one bare surface in the model
    const busy = (img, x0, sw, sh) => {
      const s = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }), k = s.getContext('2d'), n = new Array(144).fill(0), sum = new Array(144 * 3).fill(0), sq = new Array(144 * 3).fill(0)
      k.imageSmoothingQuality = 'high'
      k.drawImage(img, x0, 0, sw, sh, 0, 0, 320, 180)
      const d = k.getImageData(0, 0, 320, 180).data
      for (let i = 0; i < 57600; i++) {
        const t = Math.floor(i / 6400) * 16 + Math.floor((i % 320) / 20)
        n[t]++
        for (let q = 0; q < 3; q++) (sum[t * 3 + q] += d[i * 4 + q]), (sq[t * 3 + q] += d[i * 4 + q] ** 2)
      }
      return n.map((m, t) => Math.sqrt([0, 1, 2].reduce((a, q) => a + Math.max(0, sq[t * 3 + q] / m - (sum[t * 3 + q] / m) ** 2), 0)))
    }
    const vo = busy(o, 0, w, h), vr = busy(m, 0, m.width, m.height), flat = vr.map((v, i) => v > 45 && vo[i] < 12), seenT = new Set()
    let empty = []
    for (let i = 0; i < 144; i++) if (flat[i] && !seenT.has(i)) {
      const st = [i], area = []
      seenT.add(i)
      while (st.length) {
        const a = st.pop(), x = a % 16
        area.push(a)
        for (const b of [x < 15 ? a + 1 : -1, x > 0 ? a - 1 : -1, a + 16, a - 16]) if (b >= 0 && b < 144 && flat[b] && !seenT.has(b)) (seenT.add(b), st.push(b))
      }
      if (area.length > empty.length) empty = area
    }
    if (empty.length < 16) empty = []
    const own = tiles(0), real = tiles(w + 10), black = real.map((v, i) => (v[1] > 0.5 && v[0] > 70 && own[i][0] < 50 && own[i][1] < 0.5 ? i : -1)).filter((i) => i >= 0)
    // Compare coarse luminance ordering before drawing any labels or outlines.
    const mismatch = own.reduce((sum,t,i) => sum + Math.abs(t[1]-real[i][1]),0) / own.length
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
    q.lineWidth = 3
    q.strokeStyle = '#00e5ff'
    if (black.length >= 6) for (const i of black) for (const x of [0, w + 10]) q.strokeRect(x + (i % 16) * (w / 16) + 2, Math.floor(i / 16) * (h / 9) + 2, w / 16 - 4, h / 9 - 4)
    q.strokeStyle = '#ff40ff'
    for (const i of empty) for (const x of [0, w + 10]) q.strokeRect(x + (i % 16) * (w / 16) + 5, Math.floor(i / 16) * (h / 9) + 5, w / 16 - 10, h / 9 - 10)
    return { audit, mismatch, slopes, hero, empty: empty.length, black: black.length, blocks: out.toDataURL('image/png'), check: o.toDataURL('image/jpeg', 0.9), hid, use }
  },
  { R, things: T, cam, landmarks: existsSync('match.json') ? JSON.parse(readFileSync('match.json','utf8')).points : [], src: data(photo), folk: people(T, R), four: sideCams(R, T) },
)
if (made.wrong) {
  await b.close()
  await vite.close()
  stop('correct these in rough.mjs or panel.json:\n  ' + made.wrong.join('\n  '))
}
save('refs/invented/views.png', made.blocks)
save('refs/invented/check.jpg', made.check)
if (made.use) {
  save('refs/invented/use.jpg', made.use)
  console.log('OPEN refs/invented/use.jpg too: the room through the eyes of the people who use it. Would YOU hang it so? Is something in the way, out of reach, not where the hand or the eye expects it?')
}
save('refs/invented/hero.png',made.hero)
const metrics = await inspect(main,'refs/invented/hero.png','panel',page)
const faults = viewFaults(made.audit, made.mismatch)
for (const row of made.slopes) if (row.state !== 'PASS') faults.push(row.name+' '+row.state+': low side should face '+row.front+'. Inspect the slope with npm run orientation.')
for (const m of metrics) if (m.state === 'MISSING STRUCTURE') faults.push(m.name+': major detail collapse. Inspect the paired region in shots/inspect/panel.jpg.')
if (!matched(main)) faults.push('Missing or stale official camera fit. Run npm run match. A diagnostic render or custom solver does not validate the camera.')
const evidence = { slopes: made.slopes, metrics, hiddenInSideViews: made.hid, audit: made.audit, mismatch: made.mismatch, faults }
writeFileSync('refs/invented/visibility.json', JSON.stringify(evidence,null,2))
const dark = made.black >= 6 || made.empty > 0
record('panel-dark', !dark, { tiles: made.black, empty: made.empty })
if (dark || faults.length) {
  record('panel', false, { ...evidence, dark })
  await b.close()
  await vite.close()
  if (faults.length) {
    console.error('FAIL: ' + faults.join('\n') + '\nOpen refs/invented/check.jpg and visibility.json. Repair occluding geometry at the measured viewpoint. Keep the camera and collisions intact.')
    process.exit(1)
  }
  if (made.empty) stop(`one area of ${Math.round((made.empty / 144) * 100)} % of the picture is full of things in refs/${main}.jpg and a bare surface in your model. OPEN refs/invented/check.jpg: the pink frames, the same places left and right.
  What stands or hangs there in the photograph? Count it. What people come to see (billboards, shelves, windows, pictures, a stand full of seats) is a thing of its own in panel.json, one for each large one, never "part of the wall".
  Or does the camera look wrong: is the road, the floor, the nearest thing on the left at the same place and as large as on the right? Then npm run match has wrong sizes: OPEN shots/match/points.jpg.`)
  stop(`${Math.round((made.black / 144) * 100)} % of the picture shines in refs/${main}.jpg and is black in your model. OPEN refs/invented/check.jpg: the light blue frames, the same places left and right.
  What is it in the photograph: signs, lit windows, a tower, the bright end of a street? Then one of these is true:
  - it is not in panel.json yet, or its colour in rough.mjs is dark: things that shine get the colour they have in the photograph
  - something of yours stands before it: too wide, too near or at the wrong side. Compare left and right what is in front of what
  The end of a street or hall is often what the picture is about: build it, however far away it is.`)
}
// the same places as lines for the construction plan
writeFileSync(
  'refs/invented/layout.txt',
  T.map((t) => `  { name: ${JSON.stringify(t.name)}, x: ${t.at[0]}, z: ${t.at[2]}${t.at[1] ? `, y: ${t.at[1]}` : ''}, size: [${t.size.join(', ')}], ready: false },`).join('\n') + '\n',
)
// and as rows for the table in BRIEF.md
writeFileSync(
  'refs/invented/objects.txt',
  T.map((t) => `| ${t.name} | ${t.size.join(' x ')} | ${t.at[1] ? 'height ' + t.at[1] + ' m' : 'floor'} | ${t.guess ? 'not in the photograph' : main} | ${t.look} | ___ |`).join('\n') + '\n',
)
for (const [n, v] of made.hid) console.log(`HINT  ${n} covers most of the view "${v}", so it is left out there. Is it really so large? A curtain or sliding door that is open is a narrow block (a gathered curtain is 0.2 to 0.3 m wide), not the whole way it can move.`)
const end = async (ok, data) => {
  await b.close()
  await vite.close()
  record('panel', ok, { ...evidence, signature: panelStamp(), views: ['main', 'ahead', 'right', 'behind', 'left'], ...data })
  process.exit(ok ? 0 : 1)
}
const sheet = await page.evaluate(
  async ({ photo, check, views, main, hidden }) => {
    const get = async (d) => createImageBitmap(await (await fetch(d)).blob()), a = await get(photo), k = await get(check), m = await get(views),
      S = 620, c = Object.assign(document.createElement('canvas'), { width: 3 * S, height: 2 * (S + 30) }), g = c.getContext('2d'), names = ['ahead', 'right', 'behind', 'left']
    g.fillStyle = '#222'
    g.fillRect(0, 0, c.width, c.height)
    g.font = 'bold 18px sans-serif'
    const word = (t, x, y, col) => { g.fillStyle = col; g.fillText(t, x + 8, y + 21) }
    const f = Math.min((S - 6) / a.width, S / a.height)
    g.drawImage(a, 0, 30, a.width * f, a.height * f)
    word(`real photograph ${main}`, 0, 0, '#fff')
    const q = Math.min((S - 6) / (k.width / 2 - 5), S / k.height)
    g.drawImage(k, 0, 0, k.width / 2 - 5, k.height, 0, S + 60, (k.width / 2 - 5) * q, k.height * q)
    word('actual model from the measured camera', 0, S + 30, '#fff')
    names.forEach((n, i) => {
      const x = (1 + (i % 2)) * S, y = (i >> 1) * (S + 30)
      g.drawImage(m, ((i % 2) * m.width) / 2, ((i >> 1) * m.height) / 2, m.width / 2, m.height / 2, x, y + 30, S - 6, S)
      const omitted = hidden.filter(([,side]) => side === n).length
      word(`${n}   simple model${omitted ? ' (cutaway: ' + omitted + ' hidden)' : ''}`, x, y, '#ffd28a')
    })
    return c.toDataURL('image/jpeg', 0.9)
  },
  { photo: data(photo), check: data('refs/invented/check.jpg'), views: data('refs/invented/views.png'), main, hidden: made.hid },
)
save('refs/invented/sheet.jpg', sheet)
const guess = T.filter((t) => t.guess).map((t) => t.name)
console.log(`refs/invented/check.jpg    OPEN IT: left the model from the camera of the photograph, right refs/${main}.jpg with red outlines. Each outline must lie on its thing. If not, correct "at" and "size".
refs/invented/sheet.jpg    OPEN IT: the four sides. Is each thing on the right wall, does everybody recognize it, does it look like the one in the photograph? Correct and repeat; it takes seconds.
Different from the photograph, tell the user: ${p.differs}${guess.length ? `\nPlaces that are only guessed, tell the user: ${guess.join(', ')}` : ''}`)
if (!process.argv.includes('--real')) await end(true, { model: true })

// ---------------------------------------------------------------- only with --real: the same four views with real materials
const ask = `<Picture 1> is a simple 3D model of ONE place, seen from four camera positions, two by two. Turn it into four real photographs of this place, two by two. Keep every camera, wall and thing, its shape, place and size exactly as in <Picture 1>; add nothing, remove nothing, move nothing. Only replace the plastic look by reality: real materials, joints, reflections, contact shadows, small traces of use. The things: ${T.map((t) => t.look).join('; ')}. The place: ${p.style}. Take only materials and light from <Picture 2>, not its layout. No people, no words.`,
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
    one = await upload(server.url, readFileSync('refs/invented/views.png'), name + '_1.png'),
    two = await upload(server.url, Buffer.from(jpg.split(',')[1], 'base64'), name + '_2.png')
  pic = await run(server.url, server.turner.graph([one, two], ask, Math.floor(Math.random() * 1e9))).catch((e) => (console.log('FAIL  ' + e.message.slice(0, 300)), null))
  if (!pic) await end(true, { model: true })
}
if (!pic)
  console.log(`No image server with a model for this answered. Give refs/invented/views.png and refs/${main}.jpg, in this order, to Gemini (Nano Banana) or ChatGPT, or let the user do it, save the answer as refs/invented/mine/panel.png, then run this again:
   ${ask}
It is not needed: the user approves refs/invented/sheet.jpg. Never paint the views one by one from words: each becomes a different place.`)
if (pic) {
  writeFileSync('refs/invented/mood.png', pic)
  const mood = await page.evaluate(async (d) => {
    const m = await createImageBitmap(await (await fetch(d)).blob()), c = Object.assign(document.createElement('canvas'), { width: 1400, height: 1440 }), g = c.getContext('2d')
    g.fillStyle = '#b3261e'
    g.fillRect(0, 0, 1400, 1440)
    g.drawImage(m, 0, 0, 1400, 1400)
    g.fillStyle = '#fff'
    g.font = 'bold 22px sans-serif'
    g.fillText('INVENTED: only for the mood. Places, shapes and numbers of things come from sheet.jpg', 14, 1428)
    return c.toDataURL('image/jpeg', 0.9)
  }, 'data:image/png;base64,' + pic.toString('base64'))
  save('refs/invented/mood.jpg', mood)
  console.log('refs/invented/mood.jpg     Only for materials and mood. Where it differs from sheet.jpg, sheet.jpg is right.')
}
await end(true, { model: true, real: !!pic, black: made.black })
