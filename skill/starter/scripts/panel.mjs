// npm run panel              A simple 3D model of the whole place, seen from four sides: refs/invented/sheet.jpg. The user approves THIS. Fast, no image server.
// npm run panel -- --real    afterwards, if wanted: an image model gives these four views real materials: refs/invented/mood.jpg. Only a mood; it decides nothing.
// npm run panel -- --paint   only with "Start: layout" in CHOICE.md: paints the main view of the layout as a photograph. It becomes the main picture, refs/NN.jpg. --use=NN goes back to an earlier one.
// Reads panel.json (what stands where, in metres) and rough.mjs (a simple, recognizable shape for each thing). All views come from one model, so they show ONE place.
import { LOCK, cameraStamp, layoutStamp, locked, lockedStamp, panelStamp, matched, vague } from './gates.mjs'
import { inspect } from './inspection.mjs'
import { viewFaults } from './visibility.mjs'
import { layoutFirst, requirePhoto, role } from './evidence.mjs'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { findServer, run, upload } from './comfy.mjs'
import { people, sense } from './sense.mjs'
import { oddSizes } from './sizes.mjs'
import { sideCams } from './cams.mjs'
import { ways } from './ways.mjs'
import { record, result } from './status.mjs'

const KEPT = 0.25 // least part of the layout's edges that a painting must keep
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
camera  only with "Start: layout": { "pos": [1.6, 1.5, 2.8], "look": [-0.4, 1.0, -2], "fov": 50 }  = where the photographer of the main picture stands, in the room, on free floor. Choose the corner from which one sees most.
differs which LARGE things of the main photograph are left out or replaced, and who decided it. Nobody decided: ask the user first, or keep them.
for     who uses it, and from where. Think of that person before you give it a place: a mirror belongs over the middle of the basin, a tap over it, a switch beside the door.
"with": "counter", "how": "centred" | "above" | "on" | "in" | "beside" = it belongs to another thing; that is checked, and it moves when the other one moves
"gap": [["counter", 0.9, 1.4]] = the space between this thing and another, least and most, from edge to edge. Usual ones:  npm run space -- sofa table
room    the same metres as match.json; the main photograph looks towards -z. Wall z[0] is in front of the photographer, z[1] behind, x[0] left, x[1] right.
size    [along x, height, along z] as it stands in the room.   at = [middle x, height of its FOOT above the floor, middle z]
A window or door in a wall is a thin block (0.05) in front of that wall. A curtain or sliding door that is open: only the part that is there, a gathered curtain is 0.2 to 0.3 wide. Leave out things thinner than 5 cm (curtain rails, wires); name them in the look of the thing they belong to.
colour  the REAL colour of the thing.   guess = no photograph shows where it is
"reach": "no, staff only" = a visitor need not be able to walk up to it. Everything else that people use must be reachable; ways are 0.6 m wide or more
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
PADDED THINGS ARE NEVER BOXES (the picture is painted over these shapes: a hard box becomes a hard box): k.sofa  k.armchair  k.soft (seat, mattress, pouf)  k.pillow
Also: k.cyl  k.tube  k.ball  k.lathe  k.cloth (curtains)  k.vessel (bathtub, sink, crate)  k.leaves  - see scripts/rough-kit.mjs`,
  stop = (m) => {
    console.error(`STOP: ${m}\n\nThe form of panel.json:\n${form}\n\n${shapes}`)
    process.exit(1)
  }
// the approved layout is locked while the room is built: changing it again and again costs a new picture each time
if (process.argv.includes('--back')) {
  if (!lockedStamp()) (console.error('STOP: no layout is locked yet.'), process.exit(1))
  copyFileSync(`${LOCK}/panel.json`, 'panel.json') // repaired shapes in rough.mjs stay
  console.log('panel.json is the approved one again. Now repair the ROOM (src/, models/), not the plan.')
}
if (locked()) {
  // painting or checking again would only put the finished approval in doubt
  console.log('The layout is approved, painted and locked. Nothing is painted again. A repaired shape in rough.mjs shows in the room:  npm run try -- 01     Go on with npm run next.')
  process.exit(0)
}
if (lockedStamp()) {
  const words = existsSync('CHOICE.md') ? (readFileSync('CHOICE.md', 'utf8').match(/^- Layout change[^:\n]*: *(.+)$/m)?.[1] ?? '').trim() : ''
  if (words.length < 12 || vague(words)) (console.error('STOP: the approved layout is locked, because its picture is painted and the room is being built after it. Places, sizes and colours in panel.json stay; shapes in rough.mjs may be repaired.\n  npm run panel -- --back     brings the approved one back. Then repair the room: src/layout.ts, src/objects.ts, models/, materials.\nOnly the user can order another layout. Then write their words into CHOICE.md:  - Layout change: "<what they want changed>"   ("decide yourself" is no such order)'), process.exit(1))
  rmSync(LOCK, { recursive: true, force: true })
  writeFileSync('CHOICE.md', readFileSync('CHOICE.md', 'utf8').replace(/^- Layout change/m, '- Layout changed'))
  console.log('The user ordered another layout: it is open again. Paint it anew when it is right.')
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
if (layoutFirst && role(main) !== 'scene') stop('"main" must stay the number of the real photograph that gives the style, not a painted picture')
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
if (layoutFirst) {
  const c = p.camera ?? {}
  if (!num(c.pos, 3) || !num(c.look, 3) || !(c.fov >= 30 && c.fov <= 75)) bad.push('"camera" is missing: { "pos": [x, eye height, z], "look": [x, y, z], "fov": 50 }   (fov 30 to 75)')
  else {
    const [x, y, z] = c.pos
    if (x < R.x[0] + 0.1 || x > R.x[1] - 0.1 || z < R.z[0] + 0.1 || z > R.z[1] - 0.1 || y < 0.5 || y > R.h - 0.1) bad.push('the camera must stand inside the room')
    const inside = T.find((t) => num(t.at, 3) && num(t.size, 3) && Math.abs(x - t.at[0]) < t.size[0] / 2 + 0.15 && Math.abs(z - t.at[2]) < t.size[2] / 2 + 0.15 && y > t.at[1] - 0.1 && y < t.at[1] + t.size[1] + 0.1)
    if (inside) bad.push(`the camera stands in ${inside.name}`)
    // BEFORE anything is painted: can a visitor walk here? Later the furniture must not move any more. A little more room than needed, for what is added later
    if (!bad.length) {
      const go = ways(T.map((t) => ({ name: t.name, x0: t.at[0] - t.size[0] / 2, x1: t.at[0] + t.size[0] / 2, z0: t.at[2] - t.size[2] / 2, z1: t.at[2] + t.size[2] / 2, y0: t.at[1], y1: t.at[1] + t.size[1], must: /^no\b/i.test(t.reach ?? '') ? false : undefined, open: /\bdoor\b/i.test(t.name) })), { x0: R.x[0], x1: R.x[1], z0: R.z[0], z1: R.z[1] }, [x, z], 0.02)
      bad.push(...go.bad.map((f) => `NOT WALKABLE: ${f}`))
      if (go.bad.length) bad.push('One cannot come to a thing on purpose (behind a counter, on the tracks)? "reach": "no, <why>" in its line')
      else console.log(`Walkable: a visitor reaches ${go.reached.toFixed(1)} m2 and everything one uses`)
    }
  }
}
if (bad.length) stop('correct these in panel.json:\n  ' + bad.join('\n  '))

mkdirSync('refs/invented/mine', { recursive: true })
writeFileSync('refs/invented/blank.html', '<!doctype html><script type="module">import * as T from "three"; window.T = T</script>')
const vite = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false, watch: null } })
await vite.listen()
const cam = layoutFirst ? p.camera : await vite.ssrLoadModule('/src/match.ts').then((m) => m.MATCH),
  b = await launch(),
  page = await b.newPage(),
  data = (f) => 'data:image/jpeg;base64,' + readFileSync(f).toString('base64'),
  save = (f, d) => writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'))
await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/refs/invented/blank.html`)
await page.waitForFunction(() => window.T)
const made = await page.evaluate(
  async ({ R, things, cam, src, folk, four, landmarks, own3d }) => {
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
      if (/\b(sofa|couch|armchair|easy chair|lounge chair|pouf|ottoman|bean ?bag|cushion|pillow|mattress|bed)\b/i.test(t.name) && !/\b(table|lamp|frame|runner|tray|shelf|side)\b/i.test(t.name)) {
        let padded = false
        g.traverse((m) => (padded ||= m.isMesh && !['BoxGeometry', 'CylinderGeometry'].includes(m.geometry.type)))
        if (!padded) wrong.push(`${t.name}: a padded thing made of hard boxes. The picture is painted over it and the room is measured against that picture. Use k.sofa, k.armchair, k.soft or k.pillow`)
      }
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
    const m = await createImageBitmap(await (await fetch(src)).blob()), w = 900, h = own3d ? 600 : Math.round((900 * m.height) / m.width), c = new T.PerspectiveCamera(cam.fov ?? 54, w / h, 0.05, 4000)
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
    // the own layout: which things does the main view show, and where? These places are what the finished room is checked against
    const spots = []
    let big = null
    if (own3d) {
      const ray = new T.Raycaster(), seen = new Map(), groups = solid.map(([g]) => g)
      for (let i = 0; i < 96; i++) for (let j = 0; j < 64; j++) {
        const x = (i + 0.5) / 96, y = (j + 0.5) / 64
        ray.setFromCamera(new T.Vector2(x * 2 - 1, 1 - y * 2), c)
        const hit = ray.intersectObjects([...groups, shell], true)[0]
        if (!hit) continue
        let top = hit.object
        while (top.parent !== sc) top = top.parent
        const name = top === shell ? (hit.point.y < 0.02 ? 'floor' : hit.point.y > R.h - 0.02 ? 'ceiling' : 'wall') : top.name
        if (!seen.has(name)) seen.set(name, [])
        seen.get(name).push({ x: x * 100, y: y * 100, at: hit.point.toArray().map((v) => +v.toFixed(3)) })
      }
      for (const [name, list] of seen) {
        const mx = list.reduce((s, p) => s + p.x, 0) / list.length, my = list.reduce((s, p) => s + p.y, 0) / list.length
        const mid = list.reduce((a, p) => (Math.hypot(p.x - mx, p.y - my) < Math.hypot(a.x - mx, a.y - my) ? p : a))
        spots.push({ name, x: +mid.x.toFixed(2), y: +mid.y.toFixed(2), at: mid.at, share: list.length / 6144 })
      }
      r.setSize(1536, 1024)
      r.render(sc, c)
      big = r.domElement.toDataURL('image/png')
      r.setSize(w, h)
      r.render(sc, c)
    }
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
    return { spots, big, audit, mismatch, slopes, hero, empty: empty.length, black: black.length, blocks: out.toDataURL('image/png'), check: o.toDataURL('image/jpeg', 0.9), hid, use }
  },
  { R, things: T, cam, own3d: layoutFirst, landmarks: !layoutFirst && existsSync('match.json') ? JSON.parse(readFileSync('match.json','utf8')).points : [], src: data(photo), folk: people(T, R), four: sideCams(R, T) },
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
const metrics = layoutFirst ? [] : await inspect(main,'refs/invented/hero.png','panel',page)
const faults = viewFaults(made.audit, layoutFirst ? 0 : made.mismatch), hard = []
if (layoutFirst) {
  const unseen = T.filter((t) => !made.spots.some((s) => s.name === t.name)).map((t) => t.name)
  if (T.length - unseen.length < Math.max(4, T.length * 0.4)) hard.push(`the main view shows only ${T.length - unseen.length} of ${T.length} things. Move "camera" so that it sees the most important ones. Not seen: ${unseen.join(', ')}`)
  else if (unseen.length) console.log(`Not in the main view (fine if they are behind the camera): ${unseen.join(', ')}`)
}
for (const row of made.slopes) if (row.state !== 'PASS') hard.push(row.name+' '+row.state+': low side should face '+row.front+'. Inspect the slope with npm run orientation.')
for (const m of metrics) if (m.state === 'MISSING STRUCTURE') faults.push(m.name+': major detail collapse. Inspect the paired region in shots/inspect/panel.jpg.')
if (!layoutFirst && !matched(main)) hard.push('Missing or stale official camera fit. Run npm run match. A diagnostic render or custom solver does not validate the camera.')
const evidence = { slopes: made.slopes, metrics, hiddenInSideViews: made.hid, audit: made.audit, mismatch: made.mismatch, faults: [...hard, ...faults] }
writeFileSync('refs/invented/visibility.json', JSON.stringify(evidence,null,2))
const dark = !layoutFirst && (made.black >= 6 || made.empty > 0)
// a difference in the picture is repaired three times (each time with a changed plan), then it goes on and the user is told
const before = result('panel-dark'), plan3d = layoutStamp(), soft = dark || faults.length > 0,
  tries = soft ? (before?.tries ?? 0) + (before?.plan === plan3d ? 0 : 1) : 0
record('panel-dark', !soft, { tiles: made.black, empty: made.empty, tries, plan: plan3d })
if (soft && tries > 3 && !hard.length) console.log(`GOING ON after ${tries - 1} repairs. TELL THE USER what still differs: ${[...faults, ...(dark ? [`${Math.round(((made.black + made.empty) / 144) * 100)} % of the picture is black or bare in the model`] : [])].join('; ')}`)
else if (soft || hard.length) {
  record('panel', false, { ...evidence, dark })
  await b.close()
  await vite.close()
  if (hard.length || faults.length) {
    console.error('FAIL: ' + [...hard, ...faults].join('\n') + '\nOpen refs/invented/check.jpg and visibility.json. Repair occluding geometry at the measured viewpoint. Keep the camera and collisions intact.')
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
  async ({ photo, check, views, main, hidden, own3d }) => {
    const get = async (d) => createImageBitmap(await (await fetch(d)).blob()), a = await get(photo), k = await get(check), m = await get(views),
      S = 620, c = Object.assign(document.createElement('canvas'), { width: 3 * S, height: 2 * (S + 30) }), g = c.getContext('2d'), names = ['ahead', 'right', 'behind', 'left']
    g.fillStyle = '#222'
    g.fillRect(0, 0, c.width, c.height)
    g.font = 'bold 18px sans-serif'
    const word = (t, x, y, col) => { g.fillStyle = col; g.fillText(t, x + 8, y + 21) }
    const f = Math.min((S - 6) / a.width, S / a.height)
    g.drawImage(a, 0, 30, a.width * f, a.height * f)
    word(own3d ? `real photograph ${main}: only for style and materials` : `real photograph ${main}`, 0, 0, '#fff')
    const q = Math.min((S - 6) / (k.width / 2 - 5), S / k.height)
    g.drawImage(k, 0, 0, k.width / 2 - 5, k.height, 0, S + 60, (k.width / 2 - 5) * q, k.height * q)
    word(own3d ? 'the layout: main view' : 'actual model from the measured camera', 0, S + 30, '#fff')
    names.forEach((n, i) => {
      const x = (1 + (i % 2)) * S, y = (i >> 1) * (S + 30)
      g.drawImage(m, ((i % 2) * m.width) / 2, ((i >> 1) * m.height) / 2, m.width / 2, m.height / 2, x, y + 30, S - 6, S)
      const omitted = hidden.filter(([,side]) => side === n).length
      word(`${n}   simple model${omitted ? ' (cutaway: ' + omitted + ' hidden)' : ''}`, x, y, '#ffd28a')
    })
    return c.toDataURL('image/jpeg', 0.9)
  },
  { photo: data(photo), check: data('refs/invented/check.jpg'), views: data('refs/invented/views.png'), main, hidden: made.hid, own3d: layoutFirst },
)
save('refs/invented/sheet.jpg', sheet)
if (layoutFirst) await ownLayout()
const guess = T.filter((t) => t.guess).map((t) => t.name)
if (layoutFirst) console.log(`refs/invented/sheet.jpg    OPEN IT: the main view and the four sides of your layout. Would you live there? Everything recognizable, right sizes, nothing in the way?`)
else console.log(`refs/invented/check.jpg    OPEN IT: left the model from the camera of the photograph, right refs/${main}.jpg with red outlines. Each outline must lie on its thing. If not, correct "at" and "size".
refs/invented/sheet.jpg    OPEN IT: the four sides. Is each thing on the right wall, does everybody recognize it, does it look like the one in the photograph? Correct and repeat; it takes seconds.
Different from the photograph, tell the user: ${p.differs}${guess.length ? `\nPlaces that are only guessed, tell the user: ${guess.join(', ')}` : ''}`)
if (layoutFirst || !process.argv.includes('--real')) await end(true, { model: true })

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

// ---------------------------------------------------------------- "Start: layout": the main view of the own layout becomes a photograph
/** The camera is ours, so nothing is measured. The picture is painted over the layout: same camera, same places. It may lead the scene, and it is always called generated. */
async function ownLayout() {
  const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : ''), sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex'),
    lines = () => read('refs/sources.txt').split('\n').filter((l) => /^\d\d\.jpg \| PAINTED/.test(l) && l.includes('layout: ' + plan3d)),
    wanted = process.argv.find((a) => a.startsWith('--use='))?.slice(6)
  save('refs/invented/main.png', made.big)
  let id = lines().at(-1)?.slice(0, 2)
  if (wanted) {
    if (!lines().some((l) => l.startsWith(wanted + '.jpg'))) stop(`refs/${wanted}.jpg was not painted over the layout as it is now`)
    id = wanted
  }
  if (process.argv.includes('--paint')) {
    if (lines().length >= 2) stop(`this layout was painted ${lines().length} times already. Take the best one (--use=${lines().map((l) => l.slice(0, 2)).join(' or --use=')}) and go on: another try costs minutes and brings the same`)
    const words = `<Picture 1> is a simple 3D model of a room. Turn it into a real photograph of this room. Keep the camera, the walls and every thing, its shape, place and size exactly as in <Picture 1>; add nothing large, remove nothing, move nothing. Replace the plastic look by reality: real materials, seams, folds, reflections, contact shadows, light that comes from the windows and lamps, small traces of use. The things: ${T.filter((t) => made.spots.some((s) => s.name === t.name)).map((t) => t.look).join('; ')}. The place: ${p.style}. Take only materials, colours and light from <Picture 2>, not its layout. No people, no words.`,
      own = ['png', 'jpg', 'jpeg', 'webp'].map((e) => `refs/invented/mine/main.${e}`).find(existsSync), server = own ? null : await findServer()
    let pic = own ? readFileSync(own) : null
    if (!own && server?.turner) {
      const small = await page.evaluate(async (d) => {
        const m = await createImageBitmap(await (await fetch(d)).blob()), k = Math.min(1, 1536 / Math.max(m.width, m.height)), c = Object.assign(document.createElement('canvas'), { width: m.width * k, height: m.height * k })
        c.getContext('2d').drawImage(m, 0, 0, c.width, c.height)
        return c.toDataURL('image/png')
      }, data(photo)), name = 'main_' + Date.now()
      pic = await upload(server.url, readFileSync('refs/invented/main.png'), name + '_1.png')
        .then(async (one) => run(server.url, server.turner.graph([one, await upload(server.url, Buffer.from(small.split(',')[1], 'base64'), name + '_2.png')], words, Math.floor(Math.random() * 1e9), 2496, 1664)))
        .catch((e) => (console.log('FAIL  ' + e.message.slice(0, 300)), null))
    }
    if (!pic) {
      console.log(`No picture yet. Give refs/invented/main.png and refs/${main}.jpg, in this order, to Gemini (Nano Banana) or ChatGPT, or let the user do it. Save the answer as refs/invented/mine/main.png and run this again:\n   ${words}`)
      return end(false, { model: true, faults: ['the main picture is not painted yet'] })
    }
    const got = await page.evaluate(async ([a, b]) => {
      const load = async (s) => createImageBitmap(await (await fetch(s)).blob()), A = await load(a), B = await load(b), W = 288, H = 192,
        cv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
        edges = (im) => {
          const g = cv(W, H).getContext('2d')
          g.imageSmoothingQuality = 'high'
          g.drawImage(im, 0, 0, W, H)
          const d = g.getImageData(0, 0, W, H).data, l = Array.from({ length: W * H }, (_, i) => 0.3 * d[i * 4] + 0.6 * d[i * 4 + 1] + 0.1 * d[i * 4 + 2]), s = new Float32Array(W * H)
          for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) s[y * W + x] = Math.hypot(l[y * W + x + 1] - l[y * W + x - 1], l[(y + 1) * W + x] - l[(y - 1) * W + x])
          return s
        }, ea = edges(A), eb = edges(B), cut = [...eb].sort((x, y) => y - x)[Math.floor(W * H * 0.12)], near = new Uint8Array(W * H)
      for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (eb[y * W + x] > cut) for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) near[(y + v) * W + x + u] = 1
      // how many edges of the layout lie on an edge of the painting, against the same edges moved aside (= chance)
      const share = (dx, dy) => { let n = 0, k = 0; for (let y = 20; y < H - 20; y++) for (let x = 20; x < W - 20; x++) if (ea[y * W + x] > 24) (n++, (k += near[(y + dy) * W + x + dx])); return n ? k / n : 0 }
      const hit = share(0, 0), chance = [[14, 0], [-14, 0], [0, 14], [0, -14]].reduce((s, [x, y]) => s + share(x, y), 0) / 4
      const c = cv(B.width, B.height)
      c.getContext('2d').drawImage(B, 0, 0)
      const o = cv(1810, 632), q = o.getContext('2d')
      q.fillStyle = '#b3261e'
      q.fillRect(0, 0, o.width, o.height)
      q.drawImage(A, 0, 32, 900, 600)
      q.drawImage(B, 910, 32, 900, 600)
      q.fillStyle = '#fff'
      q.font = 'bold 18px sans-serif'
      q.fillText('your layout', 8, 22)
      q.fillText('GENERATED: painted over it. No real place', 918, 22)
      return { hit, chance, aspect: B.width / B.height, jpeg: c.toDataURL('image/jpeg', 0.94), pair: o.toDataURL('image/jpeg', 0.9) }
    }, ['data:image/png;base64,' + readFileSync('refs/invented/main.png').toString('base64'), 'data:application/octet-stream;base64,' + pic.toString('base64')])
    save('refs/invented/painted.jpg', got.pair)
    const same = (got.hit - got.chance) / (1 - got.chance)
    console.log(`Layout kept: ${Math.round(same * 100)} % (the edges of your things found again in the painting, chance taken off).`)
    if (Math.abs(got.aspect - 1.5) > 0.06 || same < KEPT) {
      console.log(`FAIL  the painting does not follow the layout. OPEN refs/invented/painted.jpg: what was moved or invented? Shapes that nobody recognizes are painted as something else: improve them in rough.mjs. Then run it again.`)
      return end(false, { model: true, faults: ['the painting does not follow the layout'] })
    }
    id = String(Math.max(0, ...readdirSync('refs').map((f) => +(f.match(/^(\d\d)\.jpg$/)?.[1] ?? 0))) + 1).padStart(2, '0')
    save(`refs/${id}.jpg`, got.jpeg)
    writeFileSync('refs/sources.txt', read('refs/sources.txt').trimEnd() + `\n${id}.jpg | PAINTED over the own layout, style from ${main} | GENERATED, not a photograph | layout: ${plan3d} | sha256: ${sha(`refs/${id}.jpg`)}\n`)
  }
  if (id) writeFileSync('CHOICE.md', read('CHOICE.md').replace(/^(- Main photograph.*?: ).*$/m, (_, a) => `${a}${id} GENERATED over the own layout, style from ${main}`))
  const view = { pos: p.camera.pos, look: p.camera.look, fov: p.camera.fov, ref: id ?? main }
  writeFileSync('src/match.ts', `// Written by \`npm run panel\`: the camera that was chosen in panel.json. Do not edit by hand, use it for the first entry of VIEWS.\nimport type { View } from './config'\nexport const MATCH: Omit<View, 'name'> = ${JSON.stringify(view)}\n`)
  writeFileSync('match.json', JSON.stringify({ points: made.spots.map(({ share, ...s }) => ({ ...s, basis: 'measured', source: 'own layout, panel.json' })) }, null, 1))
  record('match', !!id, { layout: true, photo: view.ref, view, regional: [], errors: made.spots.map((s) => [s.name, 0]), signature: cameraStamp(view.ref) })
  if (id) console.log(`refs/${id}.jpg             the main picture, GENERATED over your layout. OPEN refs/invented/painted.jpg: left the layout, right the picture. Same things at the same places? Is it the look the user wants?`)
  else console.log('Layout good? Then  npm run panel -- --paint  (about 2 minutes, long timeout) makes the main picture out of it.')
}
