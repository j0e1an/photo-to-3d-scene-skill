// npm run judge                The strict judge: measures the scene against what the user approved and against what real things are like, names every fault, the worst first.
// npm run judge -- "mirror"    Only these things, without the room (10 s)
// npm run judge -- --back      Puts src/ back to the best state it has seen
// Then it runs npm run finish by itself: TEXTURE, DETAIL and LIGHT, each of 100, measured against the photograph.
// It needs no eyes and no taste, so it cannot be talked round. PASS does not mean beautiful: look at the pictures too.
import { vague } from './gates.mjs'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { factOf } from './facts.mjs'
import { sense } from './sense.mjs'
import { planChanges } from './planned.mjs'
import { record, result } from './status.mjs'

const args = process.argv.slice(2),
  only = args.filter((a) => !a.startsWith('--')),
  BEST = 'status/best',
  STAIN = 2.6, // clean surfaces measure 1 to 2.2

  mine = () => readdirSync('src').filter((f) => f.endsWith('.ts') || f === 'skins.json')
if (args.includes('--back')) {
  if (!existsSync(BEST)) (console.error('STOP: there is no best state yet.'), process.exit(1))
  mkdirSync('status/before-back', { recursive: true })
  for (const f of mine()) cpSync('src/' + f, 'status/before-back/' + f)
  for (const f of readdirSync(BEST)) cpSync(`${BEST}/${f}`, 'src/' + f)
  console.log(`src/ is again the best state (${result('judge')?.best} points). What it was before lies in status/before-back/. Next: npm run try -- 01`)
  process.exit(0)
}
if (!existsSync('panel.json')) {
  console.error('STOP: the judge compares with the approved panel.json and rough.mjs; there is none yet. npm run next leads there.')
  process.exit(1)
}
const panel = JSON.parse(readFileSync('panel.json', 'utf8')),
  things = panel.things.map((t) => ({ name: t.name, size: t.size, at: t.at, need: factOf(t).need })),
  print = createHash('sha256').update(JSON.stringify([panel.room, panel.things.map((t) => [t.name, t.size, t.at])]) + (existsSync('rough.mjs') ? readFileSync('rough.mjs', 'utf8') : '')).digest('hex')

const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false } })
await server.listen()
const browser = await launch(),
  page = await browser.newPage(),
  broken = []
page.on('pageerror', (e) => broken.push(e.message))
await page.goto(server.resolvedUrls.local[0] + 'scripts/detail.html')
let out
for (let go = 1; !out; go++)
  try {
    out = await page.evaluate(
      async ([panel, only]) => {
        const load = (p) => import(/* @vite-ignore */ p)
        return (await load('/scripts/judge.ts')).judge(panel, only)
      },
      [{ room: panel.room?.x ? panel.room : undefined, things }, only],
    )
  } catch (e) {
    // at its first start the server is still preparing its parts and reloads the page
    if (go < 4 && /dynamically imported|context was destroyed|navigat|Outdated/i.test(String(e.message))) {
      await new Promise((f) => setTimeout(f, 1500))
      await page.goto(server.resolvedUrls.local[0] + 'scripts/detail.html')
      continue
    }
    console.error('STOP: the scene does not build: ' + String(e.message).split('\n')[0])
    process.exit(1)
  }
if (out.map && !only.length) writeFileSync('status/map.json', JSON.stringify(out.map)) // which surface is where: for npm run finish
const faults = out.faults,
  { SHOTS, VIEWS } = await server.ssrLoadModule('/src/config.ts'),
  { LAYOUT } = await server.ssrLoadModule('/src/layout.ts')
// does it make sense to somebody who uses the room? Also the approved plan can be wrong here
const quarter = (p) => (Math.abs(Math.sin(p.ry ?? 0)) > 0.7 ? [p.size[2], p.size[1], p.size[0]] : p.size)
for (const f of sense(LAYOUT.map((p) => ({ ...(panel.things.find((t) => t.name.toLowerCase() === p.name.toLowerCase()) ?? {}), name: p.name, size: quarter(p), at: [p.x, p.y ?? 0, p.z] })), panel.room))
  if (!only.length || only.some((o) => o.toLowerCase() === f.thing.toLowerCase())) {
    const p = LAYOUT.find((q) => q.name === f.thing),
      [w, h, d] = quarter(p)
    faults.push({ ...f, how: 3.4, text: f.text + '. Move it in panel.json AND src/layout.ts and tell the user', at: [p.x, (p.y ?? 0) + h / 2, p.z], box: [p.x - w / 2, p.y ?? 0, p.z - d / 2, p.x + w / 2, (p.y ?? 0) + h, p.z + d / 2] })
  }

// ---------------------------------------------------------------- colours and stains, in the photograph of the main view
const shot = SHOTS.find(([, v, night]) => v === Object.keys(VIEWS)[0] && !night)?.[0],
  file = `shots/${shot}.png`,
  newest = Math.max(...mine().map((f) => statSync('src/' + f).mtimeMs))
let old = false
if (!only.length && existsSync(file) && out.map) {
  old = statSync(file).mtimeMs < newest
  const want = Object.fromEntries(panel.things.map((t) => [t.name, t.colour])),
    R = panel.room ?? {}
  const seen = await page.evaluate(
    async ([src, map]) => {
      const p = await createImageBitmap(await (await fetch(src)).blob()),
        { w, h } = map,
        c = new OffscreenCanvas(w * 4, h * 4),
        g = c.getContext('2d', { willReadFrequently: true })
      // the shot has the same upright angle of view; its middle part is what the rays saw
      const k = Math.min(p.width / p.height, w / h),
        cw = p.height * k
      g.drawImage(p, (p.width - cw) / 2, 0, cw, p.height, 0, 0, w * 4, h * 4)
      const d = g.getImageData(0, 0, w * 4, h * 4).data,
        lab = (r, G, b) => {
          const l = [r, G, b].map((v) => ((v /= 255), v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)),
            f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116),
            X = f((0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.95047),
            Y = f(0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]),
            Z = f((0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.08883)
          return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]
        },
        cell = []
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const s = [0, 0, 0]
          for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) for (let q = 0; q < 3; q++) s[q] += d[((y * 4 + v) * w * 4 + x * 4 + u) * 4 + q] / 16
          cell.push(lab(...s))
        }
      // grain: brick, wood, tiles differ from pixel to pixel; plain paint does not
      const lum = (x, y) => 0.3 * d[(y * w * 4 + x) * 4] + 0.6 * d[(y * w * 4 + x) * 4 + 1] + 0.1 * d[(y * w * 4 + x) * 4 + 2],
        fine = (k) => { const x = (k % w) * 4, y = Math.floor(k / w) * 4; let s = 0; for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) s += Math.abs(lum(x + u, y + v) - lum(x + u + 1, y + v)) + Math.abs(lum(x + u, y + v) - lum(x + u, y + v + 1)); return s / 32 }
      const key = (k) => map.who[k] || map.surface[k],
        groups = {}
      for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < w - 1; x++) {
          const k = y * w + x,
            n = key(k)
          if (n && n !== 'cut' && [1, -1, w, -w].every((q) => key(k + q) === n)) (groups[n] ??= []).push(k)
        }
      const mid = (a) => a.sort((p, q) => p - q)[a.length >> 1]
      return Object.fromEntries(
        Object.entries(groups)
          .filter(([, l]) => l.length >= 30)
          .map(([n, l]) => {
            // stains: a point differs from BOTH its neighbours 5 cells away; an even fall of light does not do that
            const set = new Set(l),
              bumps = []
            for (const k of l) for (const s of [5, 5 * w]) if (set.has(k - s) && set.has(k + s)) bumps.push(Math.abs(cell[k][0] - (cell[k - s][0] + cell[k + s][0]) / 2))
            bumps.sort((a, b) => a - b)
            return [n, { lab: [0, 1, 2].map((q) => mid(l.map((k) => cell[k][q]))), n: l.length, grain: l.reduce((s, k) => s + fine(k), 0) / l.length, stain: bumps.length > 60 ? bumps[Math.floor(bumps.length * 0.7)] : 0 }]
          }),
      )
    },
    [`data:image/png;base64,${readFileSync(file).toString('base64')}`, out.map],
  )
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)),
    lab = ([r, g, b]) => {
      const l = [r, g, b].map((v) => ((v /= 255), v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)),
        f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116),
        X = f((0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.95047),
        Y = f(0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]),
        Z = f((0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.08883)
      return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]
    }
  if (args.includes('--numbers')) for (const [n, s] of Object.entries(seen)) console.log(`   ${n}: ${s.lab.map((v) => v.toFixed(0))} stain ${s.stain.toFixed(2)} grain ${s.grain.toFixed(2)} (${s.n})`)
  const surface = (n) => (/^wall/.test(n) ? R.wall : n === 'floor' ? R.floor : n === 'ceiling' ? R.ceiling : null),
    say = { tint: [], stain: [], bare: [] },
    // the quick light of npm run try has spots of its own: only the full light may be judged for stains
    fullLight = !!result('bake')?.full && result('bake')?.fresh,
    was = result('grain')?.most ?? {}
  let total = 0,
    warm = 0
  for (const [n, s] of Object.entries(seen)) {
    const c = surface(n) ?? want[n],
      room = !!surface(n)
    if (!/^#[0-9a-f]{6}$/i.test(c ?? '') || (!room && (s.n < 150 || /window|glass|mirror|lamp|light|screen|chrome|steel|metal/i.test(`${n} ${panel.things.find((t) => t.name === n)?.look ?? ''}`)))) continue
    const w = lab(hex(c)),
      d = [s.lab[1] - w[1], s.lab[2] - w[2]],
      far = Math.hypot(...d)
    if (room) (total += s.n), (warm += d[1] * s.n)
    // a many-coloured thing has no single colour: only the large surfaces and plain things are held to it
    if (far > (room ? 12 : 16)) say.tint.push([n, far, `too ${Math.abs(d[1]) > Math.abs(d[0]) ? (d[1] > 0 ? 'yellow' : 'blue') : d[0] > 0 ? 'red' : 'green'}, approved ${c}`, s.n])
    // a wall or floor that had its bricks or boards and lost them: a scene does not get better by taking its materials away
    if (room && !/^ceiling/.test(n)) {
      if (was[n] > 1.2 && s.grain < was[n] * 0.45) say.bare.push(n)
      was[n] = Math.max(was[n] ?? 0, s.grain)
    }
    if (room && fullLight && s.stain > STAIN) say.stain.push([n, s.stain])
  }
  if (say.tint.length) {
    const all = total && Math.abs(warm / total) > 6
    say.tint.sort((a, b) => b[3] - a[3])
    faults.push({ thing: say.tint.map((t) => t[0]).slice(0, 5).join(', '), kind: 'wrong colour', how: 2.2 + say.tint[0][1] / 50, text: say.tint.slice(0, 5).map((t) => `${t[0]} ${t[2]}`).join('; ') + (all ? '. Everything has the same tint: it is the lamps (the third number of b.light, LEVELS, the colour of the downlights) or a tinted wall that colours all light. Walls first' : '. Change color or tint of its material') })
  }
  if (say.stain.length) faults.push({ thing: say.stain.map((t) => t[0]).join(', '), kind: 'stained', how: 1.8, text: 'large smudges or spots of light on a surface that is even in the photograph. FIRST look for the cause in this order: K.wear on it (less of it), lamps too close to it or too small, a scan with large dark patches (another scan OF THE SAME MATERIAL). Never replace brick, wood or tiles by plain paint' })
  if (say.bare.length) faults.push({ thing: say.bare.join(', '), kind: 'material lost', how: 3.6, text: 'it had a real material (brick, boards, tiles) and is almost plain now. Put the scan back: src/scene.ts, or npm run judge -- --back' })
  if (!only.length) record('grain', true, { most: was })
}

await browser.close()
await server.close()

// ---------------------------------------------------------------- what the person decided stays decided
const brief = existsSync('BRIEF.md') ? readFileSync('BRIEF.md', 'utf8') : '',
  excuse = (f) => brief.split('\n').find((l) => l.startsWith('|') && l.split('|')[1].trim().toLowerCase() === f.thing.toLowerCase() && /ON PURPOSE:/.test(l)),
  waved = faults.filter((f) => excuse(f)),
  // a towel in a sports hall: nobody measures its folds. Its place counts, its exact shape does not
  roomLong = panel.room?.x ? Math.max(panel.room.x[1] - panel.room.x[0], panel.room.z[1] - panel.room.z[0]) : 0,
  tiny = (f) => {
    const t = things.find((q) => q.name === f.thing)
    return !only.length && t && !t.key && roomLong && Math.max(...t.size) < roomLong * 0.045 && /shape|extra|outline|simple|square|round|hollow|pieces/i.test(f.kind)
  },
  small = faults.filter((f) => !excuse(f) && tiny(f)),
  list = faults.filter((f) => !excuse(f) && !tiny(f)).sort((a, b) => b.how - a.how),
  before = result('judge'),
  // the plan as it was when the judge first saw it stays the measure: moving the goal is not a repair
  plan0 = result('approved')?.plan ?? { room: panel.room, things: panel.things.map((t) => ({ name: t.name, size: t.size, at: t.at, colour: t.colour })) },
  moved = planChanges(plan0, panel),
  silent = moved.filter((m) => !m.why || vague(m.why))
if (!only.length) record('approved', true, { plan: plan0, moved })
if (!only.length && silent.length) list.unshift({ thing: silent[0].name, kind: 'plan changed', how: 6, text: `the approved plan was changed to fit the scene: ${silent.slice(0, 6).map((m) => `${m.name}: ${m.what}`).join('; ')}. Put the old values back and repair the SCENE. Only if a photograph or the user shows that the plan was wrong, write it at this thing in panel.json:  "changed": "photo 03: the barrier is 1.2 m high"  or  "changed": "user: <their words about THIS thing>" ("decide yourself" does not count). Every change is shown in the report` })

// ---------------------------------------------------------------- pictures: the approved simple room beside yours, the fault in a frame
if (!only.length && existsSync(file) && list.length) {
  mkdirSync('shots/judge', { recursive: true })
  const { launch: again } = await import('./browser.mjs'),
    b = await again(),
    p = await b.newPage()
  const jpg = await p.evaluate(
    async ([src, main, list]) => {
      const pic = await createImageBitmap(await (await fetch(src)).blob()),
        c = Object.assign(document.createElement('canvas'), { width: pic.width, height: pic.height }),
        g = c.getContext('2d')
      g.drawImage(pic, 0, 0)
      const sub = (a, b) => a.map((v, i) => v - b[i]),
        dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0),
        cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
        unit = (a) => a.map((v) => v / Math.hypot(...a)),
        f = unit(sub(main.look, main.pos)),
        r = unit(cross(f, [0, 1, 0])),
        u = cross(r, f),
        k = pic.height / 2 / Math.tan((main.fov * Math.PI) / 360),
        at = (q) => {
          const d = sub(q, main.pos),
            z = dot(d, f)
          return z > 0.05 ? [pic.width / 2 + (dot(d, r) / z) * k, pic.height / 2 - (dot(d, u) / z) * k + ((main.shift ?? 0) * pic.height) / 2] : null
        }
      g.lineWidth = 3
      g.font = 'bold 22px sans-serif'
      list.forEach((l, i) => {
        const pts = (l.box ? [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [l.box[q & 1 ? 3 : 0], l.box[q & 2 ? 4 : 1], l.box[q & 4 ? 5 : 2]]) : l.at ? [l.at] : []).map(at).filter(Boolean)
        if (!pts.length) return
        let [x0, y0, x1, y1] = [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))]
        if (!l.box) (x0 -= 40), (x1 += 40), (y0 -= 40), (y1 += 40)
        g.strokeStyle = '#ff2020'
        g.strokeRect(x0, y0, x1 - x0, y1 - y0)
        g.fillStyle = '#ff2020'
        const X = Math.min(Math.max(0, x0), pic.width - 34),
          Y = Math.min(Math.max(0, y0), pic.height - 28)
        g.fillRect(X, Y, 34, 28)
        g.fillStyle = '#fff'
        g.fillText(String(i + 1), X + 8, Y + 22)
      })
      return c.toDataURL('image/jpeg', 0.9)
    },
    [`data:image/png;base64,${readFileSync(file).toString('base64')}`, out.main, list.slice(0, 12).map((f) => ({ at: f.at, box: f.box }))],
  )
  writeFileSync('shots/judge/faults.jpg', Buffer.from(jpg.split(',')[1], 'base64'))
  await b.close()
}

// ---------------------------------------------------------------- the verdict
const points = Math.max(0, Math.round(100 - list.reduce((s, f) => s + Math.min(14, f.how * 3.5), 0)))
for (const [i, f] of list.entries()) if (i < 12) console.log(`${String(i + 1).padStart(2)}. ${f.kind.toUpperCase()}: ${f.thing}\n      ${f.text}`)
if (list.length > 12) console.log(`    ... and ${list.length - 12} smaller ones`)
for (const f of waved) console.log(`    (on purpose: ${f.thing}: ${f.kind})`)
if (old) console.log('    The photograph is older than your last change: colours and frames may be out of date. npm run try -- 01, then judge again.')
// how often has the same thing failed in the same way? After three tries the simple model is the better one
const tries = { ...(before?.tries ?? {}) }
const src = createHash('sha256').update(mine().map((f) => readFileSync('src/' + f, 'utf8')).join('')).digest('hex')
if (src !== before?.src) for (const f of list) tries[`${f.thing}|${f.kind}`] = (tries[`${f.thing}|${f.kind}`] ?? 0) + 1
for (const k of Object.keys(tries)) if ((!only.length || only.includes(k.split('|')[0])) && !list.some((f) => `${f.thing}|${f.kind}` === k)) delete tries[k]
const stuck = [...new Set(list.filter((f) => tries[`${f.thing}|${f.kind}`] > 3 && panel.things.some((t) => t.name === f.thing)).map((f) => f.thing))]
if (stuck.length) console.log(`\nAFTER THREE TRIES STILL WRONG: ${stuck.join(', ')}. Another way now: npm run cad (exact shapes from formulas), or npm run find -- model. If that fails too, set it back to ready: false: the approved simple model is better than a wrong detailed one.`)
if (only.length) {
  record('judge-things', !list.length, { things: { ...(result('judge-things')?.things ?? {}), ...Object.fromEntries(only.map((n) => [n, list.filter((f) => f.thing.toLowerCase() === n.toLowerCase()).map((f) => `${f.kind}: ${f.text}`)])) } })
  if (before) record('judge', before.ok && before.fresh, { ...before, tries, ok: undefined, stamp: before.stamp })
  console.log(list.length ? `FAILED: ${list.length}` : `PASS: ${only.join(', ')}`)
  process.exit(list.length ? 1 : 0)
}
// more finished things may cost a few points
const best = before?.best ?? -1
if (points >= best || out.ready > (before?.bestReady ?? 0)) {
  if (points >= best - 5) {
    rmSync(BEST, { recursive: true, force: true })
    mkdirSync(BEST, { recursive: true })
    for (const f of mine()) cpSync('src/' + f, `${BEST}/${f}`)
  }
}
const saved = points >= best - 5 && (points >= best || out.ready > (before?.bestReady ?? 0))
if (small.length) console.log(`\nSmall in this room, costs no points, do not spend time on it: ${[...new Set(small.map((f) => f.thing))].join(', ')}`)
if (existsSync('IMPROVE.md')) console.log('\nThis scene is being improved: shapes and places stay unless the user named them. The list above is only for things under "Made anew". Your work are the marks below.')
console.log(`\n${list.length ? 'FAILED' : 'PASS'}: ${points} of 100 points   (${out.ready} of ${things.length} things with details${before ? `; last time ${before.points}, best ${best}` : ''})${!saved && points < best - 5 ? `\nWORSE THAN BEFORE. If you cannot repair it at once:  npm run judge -- --back   puts the best state back.` : ''}`)
if (list.length) console.log(`Repair number 1 first, then npm run try -- 01 and npm run judge again. OPEN shots/judge/faults.jpg: the numbers stand where the faults are.`)
record('judge', !list.length, { points, best: saved ? points : best, bestReady: saved ? out.ready : before?.bestReady ?? 0, faults: list.slice(0, 20).map((f) => ({ thing: f.thing, kind: f.kind, text: f.text })), tries, src, still: points > best || !before ? 0 : src === before.src ? (before.still ?? 0) : (before.still ?? 0) + 1, approved: before?.approved ?? print })
// shape and space are only the first half: is it also MADE OF something, is there as much to see as in the photograph, is the light right?
if (existsSync('status/map.json')) {
  const { spawnSync } = await import('node:child_process')
  console.log(`\n---- SHAPE AND SPACE ${points} of 100. Now texture, detail and light, beside the photograph:`)
  spawnSync(process.execPath, ['scripts/finish.mjs'], { stdio: 'inherit' })
}
process.exit(list.length ? 1 : 0)
