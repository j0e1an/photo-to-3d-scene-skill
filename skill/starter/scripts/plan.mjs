// npm run plan     The construction plan: shots/plan.jpg, the scene from above and from the front, true to scale, and the order of building.
// Reads src/layout.ts (what stands where) and src/moves.ts (what moves). Finds things that overlap, float, cannot be reached, or are hit by something that moves.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { rows } from './items.mjs'
import { sense } from './sense.mjs'
import { routeStamp } from './gates.mjs'
import { record } from './status.mjs'

const vite = await createServer({ logLevel: 'error', server: { middlewareMode: true, ws: false, hmr: false, watch: null }, appType: 'custom' })
const { LAYOUT } = await vite.ssrLoadModule('/src/layout.ts'),
  { MOVES } = await vite.ssrLoadModule('/src/moves.ts'),
  { ROOM, VIEWS, ENV, VIEW_KEYS } = await vite.ssrLoadModule('/src/config.ts')
const { stepIn } = await vite.ssrLoadModule('/src/engine/view.ts')
const { footprint, pose, seconds } = await vite.ssrLoadModule('/src/engine/pose.ts')
await vite.close()
if (!LAYOUT.length) {
  console.error('STOP: src/layout.ts is empty. Write one line for every thing in the table of BRIEF.md.')
  process.exit(1)
}
const bad = [],
  hint = [],
  H = ROOM.h ?? ENV.hi.y,
  R = { x0: ENV.lo.x, x1: ENV.hi.x, z0: ENV.lo.z, z1: ENV.hi.z },
  moving = (n) => MOVES.find((m) => m.name === n),
  B = LAYOUT.map((p, i) => ({ ...footprint(p), i, p, y0: p.y ?? 0, y1: (p.y ?? 0) + p.size[1] })),
  label = (b) => `${b.i + 1} ${b.p.name}`,
  over = (a, b, g = 0.02) => a.x0 < b.x1 - g && a.x1 > b.x0 + g && a.z0 < b.z1 - g && a.z1 > b.z0 + g,
  tall = (a, b, g = 0.02) => a.y0 < b.y1 - g && a.y1 > b.y0 + g,
  square = (p) => Math.abs(Math.sin(2 * (p.ry ?? 0))) < 0.05

// a curtain hangs inside the rim of a tub, fruit lies in a crate: "with": "crate", "how": "in" in panel.json
const wish = existsSync('panel.json') ? JSON.parse(readFileSync('panel.json', 'utf8')).things : [],
  lies = (a, b) => (/curtain/i.test(a.p.name) && /tub|shower (tray|pan)/i.test(b.p.name) && a.y0 > b.y0 + 0.05) || wish.some((t) => t.name === a.p.name && t.how === 'in' && t.with === b.p.name)
// ---------------------------------------------------------------- mistakes
for (const p of LAYOUT) {
  if (!p.size?.every((v) => v > 0)) bad.push(`${p.name}: size must be [width, height, depth] in metres`)
  if (p.size?.some((v) => v > 60)) hint.push(`${p.name} is ${Math.max(...p.size)} m large. Metres, not centimetres?`)
}
for (const [i, a] of B.entries())
  for (const b of B.slice(i + 1))
    if (over(a, b) && tall(a, b) && !lies(a, b) && !lies(b, a) && square(a.p) && square(b.p) && !(moving(a.p.name)?.kind === 'drive') && !(moving(b.p.name)?.kind === 'drive')) bad.push(`${label(a)} and ${label(b)} stand in each other`)
for (const b of B) {
  if (moving(b.p.name)?.kind === 'drive') continue
  if (b.y1 > H + 0.02 && b.x0 > R.x0 && b.x1 < R.x1 && b.z0 > R.z0 && b.z1 < R.z1) bad.push(`${label(b)} is higher than the ceiling (${b.y1.toFixed(2)} m, ceiling ${H} m)`)
  if (b.y0 > 0.03) {
    // it must be carried: by a thing below, a wall or the ceiling
    const below = B.some((o) => o !== b && over(o, b, 0) && b.y0 > o.y0 - 0.01 && b.y0 < o.y1 + 0.04),
      wall = b.x0 < R.x0 + 0.12 || b.x1 > R.x1 - 0.12 || b.z0 < R.z0 + 0.12 || b.z1 > R.z1 - 0.12,
      top = b.y1 > H - 0.06
    if (!below && !wall && !top) bad.push(`${label(b)} floats: its foot is ${b.y0.toFixed(2)} m up, and there is nothing under it, no wall behind it, and it does not reach the ceiling. Hanging things: include the rods up to the ceiling in the size`)
  }
}
const missing = rows().map((r) => r[0]).filter((n) => !LAYOUT.some((p) => p.name === n))
if (missing.length) bad.push(`in BRIEF.md, but without a line in src/layout.ts: ${missing.join(', ')}`)

// the judge looks for every thing of the panel under its name: better to notice a different name now than after building
const unnamed = [...new Set(wish.map((t) => t.name))].filter((n) => !LAYOUT.some((p) => p.name === n))
if (unnamed.length) bad.push(`in panel.json, but without a line of the same name in src/layout.ts: ${unnamed.join(', ')}. Use the names of panel.json in src/layout.ts, src/objects.ts and BRIEF.md; do not rename the panel`)

// would somebody who uses it hang and place it so?
if (existsSync('panel.json')) {
  const P = JSON.parse(readFileSync('panel.json', 'utf8')),
    q = (p) => (Math.abs(Math.sin(p.ry ?? 0)) > 0.7 ? [p.size[2], p.size[1], p.size[0]] : p.size)
  for (const f of sense(LAYOUT.map((p) => ({ ...(P.things.find((t) => t.name.toLowerCase() === p.name.toLowerCase()) ?? {}), name: p.name, size: q(p), at: [p.x, p.y ?? 0, p.z] })), P.room)) bad.push(`${f.thing}: ${f.text}`)
}
// the room must be the approved one: a hall added behind the photographer hides the whole main picture
const room = existsSync('panel.json') && JSON.parse(readFileSync('panel.json', 'utf8')).room
if (room?.x && room?.z) {
  const cam = Object.values(VIEWS)[0].pos,
    beyond = (x0, x1, z0, z1) => cam[0] < x0 || cam[0] > x1 || cam[2] < z0 || cam[2] > z1,
    off = [['ENV.lo.x', R.x0, room.x[0]], ['ENV.hi.x', R.x1, room.x[1]], ['ENV.lo.z', R.z0, room.z[0]], ['ENV.hi.z', R.z1, room.z[1]]].filter(([, a, b]) => Math.abs(a - b) > 0.25),
    text = off.map(([n, a, b]) => `${n} is ${a}, the approved room ends at ${b}`).join('; ')
  if (off.length && beyond(...room.x, ...room.z) && !beyond(R.x0, R.x1, R.z0, R.z1)) bad.push(`the main camera stands behind the wall of the approved room, but ENV reaches around it, so the wall is not cut open and hides the picture: ${text}. Take the approved edges`)
  else if (off.length) hint.push(`the room is not the approved one of panel.json: ${text}`)
}

// ---------------------------------------------------------------- what moves
const ways = []
for (const m of MOVES) {
  const b = B.find((b) => b.p.name === m.name)
  if (!b) {
    bad.push(`src/moves.ts: "${m.name}" has no line in src/layout.ts`)
    continue
  }
  const L = m.kind === 'drive' ? m.path.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - m.path[i][0], q[1] - m.path[i][1]), 0) : m.kind === 'slide' ? Math.hypot(...m.by) : m.kind === 'swing' ? Math.abs(m.angle) : 0,
    marks = m.kind === 'drive' ? [0, ...(m.stops ?? []).map((s) => s.at), L] : [0, L],
    time = L ? marks.slice(1).reduce((s, e, i) => s + seconds(e - marks[i], m.speed, m.accel), 0) + (m.stops ?? []).reduce((s, e) => s + e.seconds, 0) : 0,
    steps = m.kind === 'drive' ? Math.min(400, Math.ceil(L / 0.5)) : 24,
    path = [],
    hit = new Set()
  if (m.kind === 'drive' && m.every < time) bad.push(`${m.name}: one journey takes ${time.toFixed(0)} s, but the next starts after ${m.every} s`)
  if (m.stops?.some((s, i) => s.at >= L || (i && s.at <= m.stops[i - 1].at))) bad.push(`${m.name}: the stops must be in order and shorter than the path (${L.toFixed(1)} m)`)
  for (let i = 0; i <= steps; i++) {
    const q = pose(m, b.p, i / steps, m.kind === 'drive' ? (m.first ?? 0) + (time * i) / steps : i / steps)
    if (!q) continue
    const f = footprint(b.p, q),
      box = { ...f, y0: b.y0 + q.y, y1: b.y1 + q.y }
    path.push(f)
    // the turned outline of a swinging or curving thing is smaller than its box: allow for that
    const g = m.kind === 'swing' || Math.abs(Math.sin(2 * q.ry)) > 0.1 ? 0.12 : 0.02
    for (const o of B) if (o !== b && over(box, o, g) && tall(box, o) && !(over(b, o, g) && tall(b, o))) hit.add(label(o))
  }
  if (hit.size) bad.push(`${m.name} hits on its way: ${[...hit].join(', ')}`)
  if (m.kind === 'slide' && (m.speed > 3 || m.speed < 0.1)) hint.push(`${m.name}: ${m.speed} m/s. Automatic doors move with 0.4 to 0.7, lifts with 1 to 2.5`)
  if (m.kind === 'drive' && m.accel > 3) hint.push(`${m.name}: ${m.accel} m/s2 is too sudden. Trains 0.8 to 1.2, cars 1.5 to 2.5`)
  ways.push({ i: b.i, path, text: `${m.name}: ${m.kind}${L ? `, ${L.toFixed(m.kind === 'swing' ? 2 : 1)} ${m.kind === 'swing' ? 'rad' : 'm'} in ${time.toFixed(1)} s` : ''}${m.trigger === 'near' ? `, when somebody comes within ${m.radius ?? 2} m` : ''}` })
}

// ---------------------------------------------------------------- can one walk to everything?
const view = VIEWS[VIEW_KEYS[0]]
const required = b => b.p.walkTo || /\b(bench|kiosk|counter|turnstile|ticket machine|vending machine|reception|entrance|exit|controls?)\b/i.test(b.p.name)
for (const b of B) {
  if (b.p.through && b.y0 < 1.9 && b.y1 > 0.15 && !moving(b.p.name))
    bad.push(label(b) + ' occupies player height but uses through:true. Split the collision footprint around actual openings or raise it above the walking path.')
}
const g = 0.1,
  nx = Math.ceil((R.x1 - R.x0) / g),
  nz = Math.ceil((R.z1 - R.z0) / g),
  shut = (x, z) => B.some((b) => !b.p.through && b.y0 < 1.9 && !moving(b.p.name) && x > b.x0 - 0.24 && x < b.x1 + 0.24 && z > b.z0 - 0.24 && z < b.z1 + 0.24),
  free = new Uint8Array(nx * nz),
  queue = []
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) free[j * nx + i] = shut(R.x0 + (i + 0.5) * g, R.z0 + (j + 0.5) * g) ? 0 : 1
// Use the walker's actual entry point. A free cell elsewhere cannot rescue a blocked spawn.
const [startX,startZ] = stepIn(view)
const start = [Math.floor((startX - R.x0) / g), Math.floor((startZ - R.z0) / g)]
const inside = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz
if (inside(...start) && free[start[1] * nx + start[0]]) {
  queue.push(start)
  free[start[1] * nx + start[0]] = 2
  while (queue.length) {
    const [i, j] = queue.pop()
    for (const [u, v] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (inside(u, v) && free[v * nx + u] === 1) (free[v * nx + u] = 2), queue.push([u, v])
  }
  for (const b of B) {
    if (!required(b) && (b.y0 > 0.4 || b.p.through || moving(b.p.name))) continue
    const c = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2]
    if (!inside(Math.floor((c[0] - R.x0) / g), Math.floor((c[1] - R.z0) / g))) {
      if (required(b)) bad.push(label(b) + ' is outside the walkable bounds')
      continue
    }
    let near = false
    for (let j = Math.floor((b.z0 - R.z0 - 0.6) / g); j <= (b.z1 - R.z0 + 0.6) / g && !near; j++) for (let i = Math.floor((b.x0 - R.x0 - 0.6) / g); i <= (b.x1 - R.x0 + 0.6) / g; i++) if (inside(i, j) && free[j * nx + i] === 2) { near = true; break }
    if (!near) (required(b) ? bad : hint).push(`nobody can walk up to ${label(b)}`)
  }
  const cut = free.filter((v) => v === 1).length * g * g
  if (cut > 1.5) hint.push(`${cut.toFixed(1)} m2 of the floor cannot be reached (dark in the plan)`)
} else bad.push('visitor start is blocked. Give VIEW_KEYS[0] an open entry point. Preserve the measured first VIEWS camera.')

// ---------------------------------------------------------------- the order: what carries comes before what is carried
const kind = (b) => (b.y0 < 0.03 ? 0 : b.y1 > H - 0.06 ? 3 : B.some((o) => o !== b && over(o, b, 0) && b.y0 > o.y0 - 0.01 && b.y0 < o.y1 + 0.04) ? 1 : 2),
  title = ['stands on the floor', 'stands on something', 'hangs on a wall', 'hangs from the ceiling'],
  order = [...B].sort((a, b) => kind(a) - kind(b) || (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0))
mkdirSync('shots', { recursive: true })
const b = await launch(),
  page = await b.newPage(),
  jpg = await page.evaluate(
    ({ B, R, H, ways, view, free, nx, nz, g, list }) => {
      const m = 1.6, W = R.x1 - R.x0 + 2 * m, D = R.z1 - R.z0 + 2 * m,
        k = Math.min(1100 / W, 1000 / D, 160),
        w = Math.max(700, W * k), side = (H + 0.7) * k,
        c = Object.assign(document.createElement('canvas'), { width: w + 620, height: Math.max(D * k + side + 60, 60 + list.length * 21 + 120) }), q = c.getContext('2d'),
        X = (x) => (x - R.x0 + m) * k, Z = (z) => 30 + (z - R.z0 + m) * k
      q.fillStyle = '#fff'
      q.fillRect(0, 0, c.width, c.height)
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        q.fillStyle = free[j * nx + i] === 2 ? '#e4f3e4' : free[j * nx + i] === 1 ? '#8a8a8a' : '#f2f2f2'
        q.fillRect(X(R.x0 + i * g), Z(R.z0 + j * g), g * k + 1, g * k + 1)
      }
      q.strokeStyle = '#ccc'
      q.fillStyle = '#666'
      q.font = '12px sans-serif'
      for (let x = Math.ceil(R.x0 - m); x <= R.x1 + m; x++) { q.beginPath(); q.moveTo(X(x), 30); q.lineTo(X(x), 30 + D * k); q.stroke(); q.fillText('x ' + x, X(x) + 2, 26) }
      for (let z = Math.ceil(R.z0 - m); z <= R.z1 + m; z++) { q.beginPath(); q.moveTo(0, Z(z)); q.lineTo(W * k, Z(z)); q.stroke(); q.fillText('z ' + z, 2, Z(z) - 3) }
      q.lineWidth = 5
      q.strokeStyle = '#222'
      q.strokeRect(X(R.x0), Z(R.z0), (R.x1 - R.x0) * k, (R.z1 - R.z0) * k)
      q.lineWidth = 1.5
      for (const v of ways) { q.fillStyle = 'rgba(230,80,30,.07)'; q.strokeStyle = 'rgba(230,80,30,.5)'; for (const f of v.path) q.fillRect(X(f.x0), Z(f.z0), (f.x1 - f.x0) * k, (f.z1 - f.z0) * k); const e = v.path.at(-1); if (e) q.strokeRect(X(e.x0), Z(e.z0), (e.x1 - e.x0) * k, (e.z1 - e.z0) * k) }
      for (const o of [...B].sort((a, b) => a.y0 - b.y0)) {
        const moves = ways.some((v) => v.i === o.i)
        q.save()
        q.translate(X(o.p.x), Z(o.p.z))
        q.rotate(-(o.p.ry ?? 0))
        const u = o.p.size[0] * k, v = o.p.size[2] * k
        q.fillStyle = moves ? 'rgba(230,80,30,.45)' : o.y0 > 0.03 ? 'rgba(250,200,60,.55)' : o.p.ready ? 'rgba(60,150,90,.55)' : 'rgba(70,120,190,.45)'
        q.strokeStyle = '#123'
        q.fillRect(-u / 2, -v / 2, u, v)
        q.strokeRect(-u / 2, -v / 2, u, v)
        q.beginPath() // its front
        q.moveTo(-7, v / 2); q.lineTo(0, v / 2 + 9); q.lineTo(7, v / 2)
        q.fillStyle = '#c00'
        q.fill()
        q.restore()
        q.fillStyle = '#000'
        q.font = 'bold 15px sans-serif'
        q.fillText(o.i + 1, X(o.p.x) - 5, Z(o.p.z) + 5)
      }
      const e = [X(view.pos[0]), Z(view.pos[2])], a = Math.atan2(view.look[2] - view.pos[2], view.look[0] - view.pos[0]) // the first view
      q.strokeStyle = '#c0c'
      for (const s of [-0.6, 0.6]) { q.beginPath(); q.moveTo(...e); q.lineTo(e[0] + Math.cos(a + s) * 90, e[1] + Math.sin(a + s) * 90); q.stroke() }
      q.fillStyle = '#c0c'
      q.fillText('entry view', e[0] + 6, e[1] + 16)
      const y0 = 30 + D * k + side // seen from the front: heights
      q.fillStyle = '#444'
      q.font = '13px sans-serif'
      q.fillText('heights, seen towards -z', 6, y0 - side + 14)
      q.strokeStyle = '#222'
      q.strokeRect(X(R.x0), y0 - H * k, (R.x1 - R.x0) * k, H * k)
      for (const o of [...B].sort((a, b) => a.p.z - b.p.z)) { if (o.x1 < R.x0 - m || o.x0 > R.x1 + m) continue; q.fillStyle = 'rgba(70,120,190,.18)'; q.strokeStyle = '#357'; q.fillRect(X(o.x0), y0 - o.y1 * k, (o.x1 - o.x0) * k, (o.y1 - o.y0) * k); q.strokeRect(X(o.x0), y0 - o.y1 * k, (o.x1 - o.x0) * k, (o.y1 - o.y0) * k); q.fillStyle = '#000'; q.fillText(o.i + 1, X((o.x0 + o.x1) / 2) - 5, y0 - o.y1 * k + 14) }
      q.font = '14px sans-serif'
      for (const [i, l] of list.entries()) { q.fillStyle = l.startsWith('  ') ? '#111' : '#a33'; q.fillText(l, w + 14, 40 + i * 21) }
      return c.toDataURL('image/jpeg', 0.9)
    },
    {
      B, R, H, ways, view: { pos: view.pos, look: view.look }, free: [...free], nx, nz, g,
      list: [
        'ORDER OF BUILDING (blue = grey block, green = ready, yellow = raised, orange = moves)',
        ...order.flatMap((b, i) => {
          const n = (v) => +v.toFixed(2),
            same = order.filter((o) => o.p.name === b.p.name)
          return [
            ...(i && kind(order[i - 1]) === kind(b) ? [] : [title[kind(b)]]),
            ...(same[0] !== b ? [] : [`  ${same.length > 1 ? `${same.slice(0, 6).map((o) => o.i + 1).join(',')}${same.length > 6 ? '...' : ''} ${b.p.name}  (${same.length} times)` : `${label(b)}   x ${n(b.p.x)} z ${n(b.p.z)}`}${b.y0 ? ' y ' + n(b.y0) : ''}   ${b.p.size.map(n).join(' x ')} m${b.p.ready ? '   ready' : ''}`]),
          ]
        }),
        ...(ways.length ? ['moves', ...ways.map((v) => '  ' + v.text)] : []),
      ],
    },
  )
await b.close()
writeFileSync('shots/plan.jpg', Buffer.from(jpg.split(',')[1], 'base64'))
for (const [i, n] of [...new Set(order.map((o) => o.p.name))].entries()) {
  const same = order.filter((o) => o.p.name === n)
  console.log(`${String(i + 1).padStart(2)}. ${n}${same.length > 1 ? `  x${same.length}` : ''}   ${title[kind(same[0])]}${same[0].p.ready ? '   ready' : ''}`)
}
for (const v of ways) console.log('moves  ' + v.text)
for (const m of hint) console.log('look  ' + m)
for (const m of bad) console.log('FAIL  ' + m)
record('plan', !bad.length, { signature: routeStamp(), hint, order: [...new Set(order.map((o) => o.p.name))], bad })
console.log(bad.length ? `FAILED: ${bad.length}. Correct src/layout.ts or src/moves.ts.` : 'PASS')
console.log('OPEN shots/plan.jpg and compare it with the main photograph: same things on the same side, same distances, fronts (red points) turned to where people stand?')
process.exit(bad.length ? 1 : 0)
