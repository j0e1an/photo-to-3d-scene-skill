// Puts the first camera exactly where the photographer of the main photograph stood, and checks that your room has its things in the same places.
// npm run match -- grid                   shots/match/grid.jpg: the photograph with a ruler, to read positions in %
// npm run match -- grid --zoom=20,40      a quarter of the photograph round that place, larger, with finer lines
// npm run match                           first shows every point enlarged (shots/match/clicks.jpg): is it on its thing? Then it reads match.json, finds the camera, writes src/match.ts, draws shots/match/points.jpg
// npm run match -- scene                  after a build: is something standing at each point?
import { dimensions, regions } from './calibration.mjs'
import { cameraStamp, matched } from './gates.mjs'
import { layoutFirst, requirePhoto } from './evidence.mjs'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'
import { agree, leaning, project } from './fit.mjs'
import { record, result } from './status.mjs'

const stop = (m) => {
    console.error('STOP: ' + m)
    process.exit(1)
  },
  mode = process.argv[2] ?? 'fit',
  zoom = process.argv.find((a) => a.startsWith('--zoom='))?.slice(7).split(',').map(Number),
  choice = existsSync('CHOICE.md') ? readFileSync('CHOICE.md', 'utf8') : '',
  main = choice.split('\n').find((l) => l.startsWith('- Main photograph'))?.replace(/^.*?: /, '').match(/\d\d/)?.[0]
if (!main || !existsSync(`refs/${main}.jpg`)) stop('CHOICE.md does not name a main photograph that exists in refs/.')
requirePhoto(main, true)
mkdirSync('shots/match', { recursive: true })

/** How strongly the upright edges of the photograph lean together: tells a tilted camera from a shifted lens. */
async function uprights() {
  const b = await launch(),
    page = await b.newPage(),
    r = await page.evaluate(async ([src, f]) => {
      const p = await createImageBitmap(await (await fetch(src)).blob()), w = 1000, h = Math.round((w * p.height) / p.width), g = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })
      g.imageSmoothingQuality = 'high'
      g.drawImage(p, 0, 0, w, h)
      return (0, eval)(`(${f})`)(g.getImageData(0, 0, w, h).data, w, h)
    }, [`data:image/jpeg;base64,${readFileSync(`refs/${main}.jpg`).toString('base64')}`, leaning.toString()])
  await b.close()
  return r
}
/** Draws on the photograph in a browser and saves the picture. */
async function draw(file, marks, sticks = []) {
  const b = await launch(),
    page = await b.newPage()
  const r = await page.evaluate(async ([src, zoom, marks, sticks]) => {
    const p = await createImageBitmap(await (await fetch(src)).blob()),
      part = zoom ? 0.3 : 1,
      x0 = zoom ? Math.min(1 - part, Math.max(0, zoom[0] / 100 - part / 2)) : 0,
      y0 = zoom ? Math.min(1 - part, Math.max(0, zoom[1] / 100 - part / 2)) : 0,
      k = 1400 / (p.width * part),
      c = Object.assign(document.createElement('canvas'), { width: 1400, height: Math.round(p.height * part * k) }),
      g = c.getContext('2d')
    g.drawImage(p, p.width * x0, p.height * y0, p.width * part, p.height * part, 0, 0, c.width, c.height)
    const X = (v) => ((v / 100 - x0) / part) * c.width, Y = (v) => ((v / 100 - y0) / part) * c.height
    const word = (t, x, y, col) => {
      g.font = 'bold 20px sans-serif'
      g.lineWidth = 5
      g.strokeStyle = '#000'
      g.strokeText(t, x, y)
      g.fillStyle = col
      g.fillText(t, x, y)
    }
    if (!marks) {
      const small = zoom ? 1 : 5, big = zoom ? 5 : 10
      for (let v = 0; v <= 100; v += small) {
        const strong = v % big === 0
        g.strokeStyle = strong ? 'rgba(255,230,0,.85)' : 'rgba(255,255,255,.35)'
        g.lineWidth = strong ? 1.6 : 1
        g.beginPath()
        g.moveTo(X(v), 0)
        g.lineTo(X(v), c.height)
        g.moveTo(0, Y(v))
        g.lineTo(c.width, Y(v))
        g.stroke()
        if (strong) {
          for (const y of [20, c.height / 2, c.height - 8]) word('x' + v, X(v) + 3, y, '#ffe600')
          for (const x of [4, c.width * 0.47, c.width - 48]) word('y' + v, x, Y(v) - 4, '#7fe8ff')
        }
      }
    } else
      for (const [i, m] of marks.entries()) {
        g.lineWidth = 3
        g.strokeStyle = '#3cff5a'
        g.beginPath()
        g.arc(X(m.x), Y(m.y), 9, 0, 7)
        g.stroke()
        if (m.seen) {
          g.strokeStyle = '#ff3030'
          g.beginPath()
          g.moveTo(X(m.x), Y(m.y))
          g.lineTo(X(m.seen[0]), Y(m.seen[1]))
          g.moveTo(X(m.seen[0]) - 8, Y(m.seen[1]) - 8)
          g.lineTo(X(m.seen[0]) + 8, Y(m.seen[1]) + 8)
          g.moveTo(X(m.seen[0]) + 8, Y(m.seen[1]) - 8)
          g.lineTo(X(m.seen[0]) - 8, Y(m.seen[1]) + 8)
          g.stroke()
        }
        word(String(i + 1), X(m.x) + 12, Y(m.y) - 8, '#3cff5a')
      }
    for (const s of sticks) {
      g.strokeStyle = '#ff40ff'
      g.lineWidth = 4
      g.beginPath()
      g.moveTo(X(s.a[0]), Y(s.a[1]))
      g.lineTo(X(s.b[0]), Y(s.b[1]))
      g.stroke()
      if (Y(s.a[1]) - Y(s.b[1]) > 14) word(s.text, X(s.b[0]) - 14, Y(s.b[1]) - 6, '#ff9cff')
    }
    return { url: c.toDataURL('image/jpeg', 0.9), aspect: p.width / p.height }
  }, [`data:image/jpeg;base64,${readFileSync(`refs/${main}.jpg`).toString('base64')}`, zoom, marks, sticks])
  await b.close()
  writeFileSync(file, Buffer.from(r.url.split(',')[1], 'base64'))
  return r.aspect
}

/** Every point enlarged, a cross on it, a ruler of 1 % round it. A point beside its thing turns the whole camera, and in the small picture nobody sees it. */
async function clicks(marks) {
  const b = await launch(), page = await b.newPage()
  const url = await page.evaluate(async ([src, marks]) => {
    const p = await createImageBitmap(await (await fetch(src)).blob()), S = 400, T = 34, cols = 4, W = 9, H = (W * p.width) / p.height,
      c = Object.assign(document.createElement('canvas'), { width: cols * (S + 8), height: Math.ceil(marks.length / cols) * (S + T + 8) }), g = c.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'
    marks.forEach((m, i) => {
      const ox = (i % cols) * (S + 8), oy = Math.floor(i / cols) * (S + T + 8) + T, X = (v) => ox + ((v - m.x) / W + 0.5) * S, Y = (v) => oy + ((v - m.y) / H + 0.5) * S
      g.save(); g.beginPath(); g.rect(ox, oy, S, S); g.fillStyle = '#888'; g.fill(); g.clip()
      g.drawImage(p, X(0), Y(0), X(100) - X(0), Y(100) - Y(0))
      g.font = 'bold 15px sans-serif'; g.lineWidth = 1
      const label = (s, x, y, col) => { g.lineWidth = 4; g.strokeStyle = '#000'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); g.lineWidth = 1 }
      for (let v = Math.ceil(m.x - W / 2); v < m.x + W / 2; v++) { g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(X(v), oy); g.lineTo(X(v), oy + S); g.stroke(); if (v % 2 === 0) label('x' + v, X(v) + 2, oy + 15, '#ffe600') }
      for (let v = Math.ceil(m.y - H / 2); v < m.y + H / 2; v++) { g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(ox, Y(v)); g.lineTo(ox + S, Y(v)); g.stroke(); if (v % 2 === 0) label('y' + v, ox + 2, Y(v) - 2, '#7fe8ff') }
      g.lineWidth = 2.5; g.strokeStyle = '#3cff5a'; g.beginPath()
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(ox + S / 2 + u * 7, oy + S / 2 + v * 7); g.lineTo(ox + S / 2 + u * 34, oy + S / 2 + v * 34) }
      g.stroke(); g.restore()
      g.fillStyle = '#111'; g.font = 'bold 17px sans-serif'; g.fillText(`${i + 1}  ${m.name}`.slice(0, 46), ox + 4, oy - 10)
    })
    return c.toDataURL('image/jpeg', 0.9)
  }, [`data:image/jpeg;base64,${readFileSync(`refs/${main}.jpg`).toString('base64')}`, marks])
  await b.close()
  writeFileSync('shots/match/clicks.jpg', Buffer.from(url.split(',')[1], 'base64'))
}

if (mode === 'grid') {
  if (zoom && (zoom.length !== 2 || zoom.some(n => !Number.isFinite(n) || n < 0 || n > 100))) stop('Use --zoom=30,60 with two percentages between 0 and 100.')
  const f = zoom ? 'shots/match/zoom.jpg' : 'shots/match/grid.jpg'
  await draw(f)
  const named = zoom ? `shots/match/${main}-zoom-${zoom.join('-')}.jpg` : f
  if (zoom) copyFileSync(f, named)
  console.log(`OPEN ${named}. x counts from the left, y from the top, both in %.`)
  process.exit(0)
}
const form = `{ "points": [
  { "name": "left shelf, front top corner towards us", "x": 23, "y": 61, "at": [-1.2, 1.4, 2.0] },
  { "name": "back wall meets floor, right corner", "x": 81, "y": 48, "at": [3.1, 0, -4.8] }
] }`
if (!existsSync('match.json')) stop(`Write match.json first. x, y = place in the photograph in %, at = the same point in your room in metres (x, height, z):\n${form}`)
let points
try {
  points = JSON.parse(readFileSync('match.json', 'utf8')).points
} catch (e) {
  stop('match.json is not valid JSON: ' + e.message)
}
const wrong = (points ?? []).findIndex((p) => !p.name || ![p.x, p.y, ...(p.at ?? [])].every(Number.isFinite) || p.at?.length !== 3)
if (!points || wrong >= 0) stop(`point ${wrong + 1} in match.json is not complete. Form:\n${form}`)

if (layoutFirst && mode !== 'scene') {
  console.log('Nothing to measure: the camera was chosen in panel.json ("camera"), and npm run panel wrote it. Go on with npm run next.')
  process.exit(0)
}
if (mode === 'scene') {
  if (!matched(main)) stop('Use npm run match on the current photograph and points first. A custom camera file cannot validate a scene.')
  // ---------------------------------------------------------------- does the built room have something at each point?
  const { open } = await import('./harness.mjs'),
    h = await open({ query: 'freeze&rest&clean&pr=1', width: 640, height: 360 })
  await h.frames(1)
  const live = await h.page.evaluate(() => Object.values(window.app.views)[0])
  const expected = result('match').view
  if (!expected || Object.keys(expected).some(key => JSON.stringify(live[key]) !== JSON.stringify(expected[key])) || (live.shift ?? 0) !== (expected.shift ?? 0)) {
    const reason = 'First VIEWS camera differs from the measured MATCH. Restore all camera fields including the lens shift.'
    record('blockout', false, { bad: [reason], old: [] })
    await h.page.context().browser().close()
    stop(reason)
  }
  const seen = await h.page.evaluate((points) => {
    const { scene, THREE, views } = window.app, eye = new THREE.Vector3(...Object.values(views)[0].pos), meshes = []
    window.app.pause()
    scene.updateMatrixWorld(true)
    scene.traverse((o) => o.isMesh && meshes.push(o))
    return points.map((p) => {
      const at = new THREE.Vector3(...p.at), d = at.distanceTo(eye), side = new THREE.Vector3(at.z - eye.z, 0, eye.x - at.x).normalize()
      let best = null
      // a corner is easily missed by one ray: look at the places right beside it too
      for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, -1]]) {
        const dir = at.clone().addScaledVector(side, u * 0.05).add(new THREE.Vector3(0, v * 0.05, 0)).sub(eye).normalize(),
          hit = new THREE.Raycaster(eye, dir, 0.05, d + 30).intersectObjects(meshes, false)[0],
          off = hit ? hit.distance - d : 99
        if (best === null || Math.abs(off) < Math.abs(best)) best = off
      }
      return best
    })
  }, points)
  const old = await h.page.evaluate(() => window.app.old),
    bad = []
  if (old.length) console.log(`look  still built by the old code too: ${old.join(', ')}. Take these calls out`)
  for (const [i, p] of points.entries()) {
    const ok = Math.abs(seen[i]) < 0.3 + 0.03 * Math.hypot(...p.at)
    if (!ok) bad.push(p.name)
    console.log(`${ok ? 'ok  ' : 'FAIL'}  ${i + 1} ${p.name}${ok ? '' : seen[i] < 0 ? `: something stands ${(-seen[i]).toFixed(1)} m in front of it` : seen[i] > 90 ? ': nothing is there' : `: nothing is there, one sees ${seen[i].toFixed(1)} m past it`}`)
  }
  const share = 1 - bad.length / points.length
  record('blockout', share >= 0.8, { bad, old })
  console.log(share >= 0.8 ? 'The things stand where they stand in the photograph.' : 'Move or add the things named above: the room does not have the layout of the photograph yet.')
  if (h.problems.length) console.log(h.problems.join('\n'))
  process.exitCode = share >= 0.8 ? 0 : 1
  setTimeout(() => process.exit(), 300)
  await h.page.context().browser().close()
} else {
  // ---------------------------------------------------------------- where did the photographer stand?
  const range = (k) => Math.max(...points.map(k)) - Math.min(...points.map(k)),
    few = dimensions(points)
  if (points.length < 10) few.push(`${points.length} points; 10 or more are needed`)
  if (range((p) => p.x) < 60 || range((p) => p.y) < 45) few.push('the points lie in one part of the photograph: take some near all four sides')
  if (points.filter((p) => p.at[1] < 0.03).length < 3) few.push('at least 3 points must lie on the floor (height 0): they decide the distances')
  if (points.filter((p) => p.at[1] > 1.9).length < 2) few.push('at least 2 points must lie high up (ceiling, upper wall, door frame)')
  if (range((p) => p.at[2]) + range((p) => p.at[0]) < 4) few.push('take points that are near AND points that are far away')
  // the easy way to make the numbers fit is to lift the ground: then the camera is wrong and everything after it
  const lifted = points.filter((p) => /\b(base|foot|kerb|curb|sidewalk|pavement|asphalt|ground|road|floor)\b/i.test(p.name) && !/\b(top|above|over|upper|sign|lamp)\b/i.test(p.name) && p.at[1] > 0.4)
  if (lifted.length > 1) few.push(`${lifted.length} points lie on the ground by their name, but you gave them a height: ${lifted.slice(0, 6).map((p) => `"${p.name}" ${p.at[1]} m`).join(', ')}. The ground is 0 (a kerb 0.15). Do not bend heights until the numbers fit: correct the DISTANCE (the third number) or x, y in the photograph`)
  if (few.length) stop('match.json:\n  ' + few.join('\n  '))
  // in a room one stands on its floor; in a stadium, a street, a hall one may look down from a stand, a bridge or a window
  const wide = Math.max(range((p) => p.at[0]), range((p) => p.at[2])), out = Math.max(6, wide * 0.9), high = wide < 12 ? 2.6 : Math.min(120, wide * 0.8)
  // ---- is each point on its thing? One looks at every one of them, enlarged, and says what lies there
  const shown = result('clicks')?.at ?? {}, said = (p) => (p.under ?? '').trim(), spot = (p) => `${p.x},${p.y}`
  const fresh = points.filter((p) => shown[p.name]?.spot !== spot(p) || said(p).length < 12 || said(p) === shown[p.name]?.old)
  if (fresh.length) {
    await clicks(points)
    record('clicks', false, { at: Object.fromEntries(points.map((p) => [p.name, shown[p.name]?.spot === spot(p) ? shown[p.name] : { spot: spot(p), old: said(p) }])) })
    console.log(`LOOK FIRST: ${fresh.length} of ${points.length} points were not looked at yet: ${fresh.map((p) => points.indexOf(p) + 1).join(', ')}
OPEN shots/match/clicks.jpg. Each piece is one point, strongly enlarged; the point is in the middle of the green cross.
For each: is the middle EXACTLY on the thing of its name (that corner, that foot, that top edge)? The ruler shows where it really is: correct x, y in match.json. The thing is not in the piece at all? Find it again:  npm run match -- grid --zoom=x,y
Is it the thing you think (left or right one, near or far one, singles or doubles line)? Hidden, or cannot be told? Take another point instead.
Then write into each point what lies under the cross, in your own words:   "under": "white line corner, clay on both sides"
Then  npm run match  again. Points you moved are shown once more.`)
    process.exit(1)
  }
  const aspect = await draw('shots/match/points.jpg', points),
    box = { lo: [0, 1, 2].map((k) => (k === 1 ? 0.5 : Math.min(...points.map((p) => p.at[k])) - out)), hi: [0, 1, 2].map((k) => (k === 1 ? high : Math.max(...points.map((p) => p.at[k])) + out)) },
    lean = await uprights(),
    r = agree(points, aspect, box, lean.sure > 0.5 ? lean : null, 2.5, 9000),
    c = r.camera,
    n = (v) => +v.toFixed(3)
  // measuring sticks as high as a person, standing on the ground of the room: people, cars and doors in the photograph must agree with them
  const ahead = [-Math.sin(c.yaw), -Math.cos(c.yaw)], sticks = []
  for (const [far, side] of [[4, -0.75], [6, 0.7], [9, -0.45], [14, 0.4], [22, -0.2], [35, 0.2], [60, 0]]) {
    const x = c.pos[0] + ahead[0] * far - ahead[1] * far * side, z = c.pos[2] + ahead[1] * far + ahead[0] * far * side,
      [a, b] = [0, 1.7].map((y) => project(c, [x, y, z], aspect))
    if (a && b && [a, b].flat().every(Number.isFinite)) sticks.push({ a, b, text: far + ' m' })
  }
  await draw('shots/match/points.jpg', r.points, sticks)
  const errors = r.points.map((p) => p.error).sort((a, b) => a - b),
    middle = errors[Math.floor(errors.length / 2)],
    most = errors[Math.floor(errors.length * 0.8)],
    now = JSON.stringify(points),
    last = result('match'),
    tries = last?.photo === main ? (last.tries ?? 1) + (last.points !== now ? 1 : 0) : 1,
    worst = r.points.reduce((a, p) => (p.error > a.error ? p : a)),
    // one point far off is a mistake in that point, never the lens
    share = r.agree / points.length,
    // most points agree on one camera: then the others are the wrong ones, and the camera is right
    good = r.agree >= 8 && share >= 0.7,
    lost = !good && worst.error > 15 && tries < 8,
    // a wide lens, a panorama, a tribune: no straight lens fits it exactly. After three honest tries nearly right is right enough
    near = !good && !lost && ((tries >= 4 && middle <= 3 && most <= 6) || (tries >= 9 && middle <= 9)),
    regional = regions(r.points),
    failedRegions = regional.filter(g => g.state === 'FAIL'),
    // after nine honest tries a rough camera is used; the regions that never fitted are named in the report
    rough = near && tries >= 9 && failedRegions.length > 0,
    ok = (good || near) && (!failedRegions.length || rough)
  for (const g of regional) console.log(g.state+' '+g.name+' '+g.inliers+'/'+g.count+' within tolerance. '+g.repair.slice(0,3).join(', '))
  if (rough) console.log('ROUGH CAMERA: after ' + tries + ' tries these regions still do not fit: ' + failedRegions.map(g => g.name).join(', ') + '. Go on, trust sizes there less, and TELL THE USER.')
  else if (failedRegions.length) console.log('BLOCKED: correct the named regions. Check world measurements and occlusion. Keep reliable landmarks fixed. Run npm run regions.')
  for (const [i, p] of r.points.entries()) console.log(`${p.error > 2.5 ? 'OFF ' : 'ok  '}  ${i + 1} ${p.name}: ${p.error.toFixed(1)}% beside its place`)
  const look = [c.pos[0] - Math.sin(c.yaw) * Math.cos(c.pitch) * 4, c.pos[1] + Math.sin(c.pitch) * 4, c.pos[2] - Math.cos(c.yaw) * Math.cos(c.pitch) * 4]
  console.log(`\nThe photographer stood at x ${n(c.pos[0])}, z ${n(c.pos[2])}, eye height ${c.pos[1].toFixed(2)} m, lens ${c.fov.toFixed(0)} degrees high.${c.shift ? ` The upright edges of the photograph show a camera tilted only ${((c.pitch * 180) / Math.PI).toFixed(0)} degrees: the rest is a shifted lens (${(c.shift * 50).toFixed(0)} % of the picture), as for photographs of buildings. The walls will stand as upright as there.` : ''}`)
  const view = { pos: c.pos.map(n), look: look.map(n), fov: +c.fov.toFixed(1), ...(c.shift ? { shift: n(c.shift) } : {}), ref: main }
  if (ok)
    writeFileSync('src/match.ts', `// Written by \`npm run match\`: the camera of refs/${main}.jpg. Do not edit by hand, use it for the first entry of VIEWS.\nimport type { View } from './config'\nexport const MATCH: Omit<View, 'name'> = ${JSON.stringify(view)}\n`)
  record('match', ok, { rough, regional, view, signature: ok ? cameraStamp(main) : null, errors: r.points.map((p) => [p.name, +p.error.toFixed(1)]), camera: c, photo: main, points: now, tries, near })
  console.log(`${r.agree} of ${points.length} points agree on this camera (closer than 2.5 %).`)
  if (!good && share >= 0.55) console.log(`Most points agree, so these are probably the wrong ones: ${r.points.filter((p) => p.error > 2.5).map((p) => `"${p.name}" (should be at x ${p.seen?.[0].toFixed(1)}, y ${p.seen?.[1].toFixed(1)})`).join('; ')}. Look there in the photograph: is the thing there? Then correct x, y. If not, its place in "at" is wrong.`)
  if (c.pos[1] > 2.4) console.log(`The photograph was taken from ${c.pos[1].toFixed(1)} m above the ground: from a stand, a gallery, a window? Build what the photographer stands on.`)
  if (c.pos[1] >= high - 0.05 || [0, 2].some((k) => c.pos[k] <= box.lo[k] + 0.05 || c.pos[k] >= box.hi[k] - 0.05)) console.log('CAREFUL: the camera was stopped at the edge of what is possible. Then sizes or points are wrong, not the photographer.')
  if (lost) console.log(`\nONE POINT IS LOST: "${worst.name}" is ${worst.error.toFixed(0)} % beside its place. That is not the lens, it is a mistake in this one point: the circle is on another thing than the name says, or its distance or height is wrong (a tall sign stands farther away or higher than you think). Correct this one first.`)
  console.log(
    near && ok
      ? `${middle > 3 ? 'ROUGH' : 'NEAR ENOUGH'} after ${tries} tries (${middle.toFixed(1)}% off).${middle > 3 ? ' Say openly in the report that the main view is only roughly the one of the photograph.' : ''} Written to src/match.ts. The lens of this photograph is not straight, or some sizes are guessed: the picture will be similar, not equal. Go on. Do NOT take another photograph because of this.`
      : ok
      ? 'PASS. Written to src/match.ts. Still OPEN shots/match/points.jpg: is each green circle really on the thing that its name says? The pink sticks are 1.7 m high and stand on the ground, 4 to 64 m away: is a person beside one as high as the stick, a car a little lower, a door a little higher? If not, your sizes are wrong, although the numbers agree'
      : `FAIL. OPEN shots/match/points.jpg. Green circle = where you say it is, red cross = where it would be with your sizes.
- A circle beside its thing: correct x, y (npm run match -- grid --zoom=x,y shows the place larger).
- Circles right, crosses wrong: your sizes in "at" are wrong. Things of known size help: door 2.1 m high, floor tile 0.3 to 0.6 m, shelf of a shop 1.2 to 1.6 m high, counter 0.9 to 1.1 m.
- Correct the worst two points, run it again. Do not remove points just because they are off.`,
  )
  process.exit(ok ? 0 : 1)
}
