// npm run room              room.json (+ rough.mjs) -> the finished, textured, walkable room and a picture of it. The short way: everything stands in ONE file.
// npm run room -- --check   only checks the plan (1 s)
// It works out heights, walls and turns, checks that nothing overlaps and everybody can walk, writes src/room.ts, src/layout.ts (and once src/config.ts, src/scene.ts),
// puts the materials on (npm run materials) and photographs view 01 (npm run try -- 01).
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { readAssets } from './asset-list.mjs'
import { modelSize } from './model-size.mjs'
import { record } from './status.mjs'
import { ways } from './ways.mjs'

const form = `{
  "style": "modern family kitchen in a new house, bright morning",
  "size": [4.4, 2.6, 5.2],                          width (left to right), height, length (back to front), in metres
  "floor":   { "is": "oak wood floor", "colour": "#b08a5e" },     is = what it is MADE OF: a scanned material is found by these words
  "walls":   { "is": "paint", "colour": "#eeebe4", "back": { "is": "white ceramic tiles", "colour": "#e6e6e2" } },
  "ceiling": { "is": "paint", "colour": "#f7f6f3" },
  "openings": [
    { "kind": "window", "wall": "left", "at": -0.4, "width": 1.8, "sill": 1.0, "top": 2.2 },
    { "kind": "door", "wall": "right", "at": 1.6, "width": 0.9, "top": 2.1, "is": "oak veneer", "colour": "#b58f63" }
  ],
  "things": [
    { "name": "dining table", "model": "abo_B07XXXX", "at": [0.6, 1.2], "turn": 90 },
    { "name": "bar stool", "model": "abo_B07YYYY", "at": [[-0.5, 0.4], [0.2, 0.4]], "turn": 180 },
    { "name": "base cabinets", "size": [3.6, 0.92, 0.62], "against": "back", "at": 0, "is": { "#e9e7e1": "paint", "#efeeea": "white marble" } },
    { "name": "coffee maker", "model": "coffee_x", "on": "base cabinets", "at": [-1.2, -2.3] },
    { "name": "pendant lamp", "model": "abo_B07ZZZZ", "at": [0, 0], "hangs": true }
  ]
}
Smooth walls of a home are "paint"; "plaster" is rough. Light woods: colour #c9a77a, oak #b08a5e, walnut #6b4a32.
The room: x to the right, z towards you, 0,0 = its middle. back = the wall far ahead (-z), front = behind you (+z), left (-x), right (+x).
openings  kind: window, door, glass door. at = middle along its wall. The sun shines through the first window.
lamps     "evening" = off by day: only the windows light the room, deep natural shadows (needs large windows). Left out: on by day too.
things    model  = a downloaded thing (npm run add); its real size is known: give no size. "height": 0.9 only to correct it.
          no model = a function with the SAME name in rough.mjs draws it. size = [along x, height, along z] as it stands in the room.
          at     = [x, z] of its middle; several places: a list of them. against a wall: one number, the place along that wall
          against = "back" | "front" | "left" | "right" or two of them for a corner: it stands at that wall and looks into the room
          turn   = degrees, only for models: 0 = its front looks towards you (+z), 90 = to the right, 180 = to the back wall, -90 = to the left
          on     = the thing it stands on     y = height of its foot (things on the wall)     hangs = its top is at the ceiling;  "drop": 0.3 = that much lower, on a rod
          is     = only without a model: what it is made of, words for the whole thing or { "#colour": "words" } for each colour; "paint" = smooth lacquer
          reach  = "no" when nobody has to walk up to it
camera    not needed: chosen by itself. Another one: "camera": { "pos": [x, 1.5, z], "look": [x, 1, z], "fov": 50 }   50 = as in a magazine; more than 58 looks like a computer game
outside   the photograph seen through the windows: "outside": "<id>" from npm run find -- sky "city" ; without the line a garden`,
  stop = (m) => {
    record('room', false, { why: m })
    console.error('STOP: ' + m)
    process.exit(1)
  }
if (!existsSync('room.json')) stop('write room.json first. Its form:\n' + form)
let r
try { r = JSON.parse(readFileSync('room.json', 'utf8')) } catch (e) { stop('room.json is not valid JSON: ' + e.message) }
const bad = [], hint = [], A = readAssets(), num = (v) => Number.isFinite(v), HEX = /^#[0-9a-f]{6}$/i
if (!(Array.isArray(r.size) && r.size.length === 3 && r.size.every((v) => num(v) && v > 1.5 && v < 40))) stop('"size" must be [width, height, length] in metres\n' + form)
const W = r.size[0] / 2, H = r.size[1], L = r.size[2] / 2, sides = ['back', 'front', 'left', 'right'],
  col = (o, or) => (HEX.test(o?.colour ?? '') ? o.colour.toLowerCase() : or), half = (s) => (s === 'left' || s === 'right' ? L : W)
// ---------------------------------------------------------------- openings
const openings = (r.openings ?? []).map((o, i) => {
  const n = `opening ${i + 1} (${o.kind})`, sill = o.kind === 'window' ? o.sill ?? 0.9 : 0, top = o.top ?? (o.kind === 'window' ? 2.2 : 2.1)
  if (!['window', 'door', 'glass door'].includes(o.kind)) bad.push(`${n}: kind is window, door or glass door`)
  if (!sides.includes(o.wall)) bad.push(`${n}: wall is back, front, left or right`)
  if (!num(o.at) || !(o.width > 0.4)) bad.push(`${n}: needs "at" and "width"`)
  else if (Math.abs(o.at) + o.width / 2 > half(o.wall) - 0.1) bad.push(`${n} reaches past the end of its wall (from ${-half(o.wall)} to ${half(o.wall)})`)
  if (top > H - 0.08) bad.push(`${n} is higher than the room`)
  return { kind: o.kind, wall: o.wall, at: o.at, width: o.width, sill, top, colour: col(o, '#f1efe9'), frame: HEX.test(o.frame ?? '') ? o.frame : '#f4f3ef' }
})
for (const [i, a] of openings.entries()) for (const b of openings.slice(i + 1)) if (a.wall === b.wall && Math.abs(a.at - b.at) < (a.width + b.width) / 2 + 0.15) bad.push(`two openings of the ${a.wall} wall overlap`)
if (!openings.some((o) => o.kind !== 'window')) bad.push('the room has no door')
// ---------------------------------------------------------------- things
const rough = existsSync('rough.mjs') ? readFileSync('rough.mjs', 'utf8') : '', drawn = (n) => new RegExp(`(^|[\\s{,])(['"\`]?)${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\2\\s*(:|\\()`, 'm').test(rough),
  T = [], turnAt = { back: 0, front: 180, left: 90, right: -90 }
if ((r.things ?? []).length < 6) bad.push(`only ${(r.things ?? []).length} things: a room that somebody lives in has 12 or more`)
for (const t of r.things ?? []) {
  const n = t.name
  if (!n) { bad.push('a thing without a name'); continue }
  const walls = [t.against ?? []].flat()
  if (walls.some((w) => !sides.includes(w))) { bad.push(`${n}: against is back, front, left or right`); continue }
  // things that hang on a wall: without a height they would stand on the floor
  if (walls.length && t.y === undefined && !t.on && !t.hangs && (t.size?.[1] ?? 1) < 1.7 && /\b(black|white|chalk|green|notice|bulletin|pin|cork|score|writing)\s?boards?\b|\b(clock|poster|painting|picture|framed|wall art|calendar|timetable|wall lamp|sconce|loudspeaker)\b/i.test(n) && !/\b(stand|easel|cabinet|table|alarm|floor|grandfather)\b/i.test(n)) { bad.push(`${n}: hangs on the wall but has no "y", it would stand on the floor. "y" = height of its lower edge: a writing board 0.9, a picture 1.3, a clock 2.2. Writing on a board belongs onto this board, not beside or above it`); continue }
  let own, foot, turn = 0
  if (t.model) {
    if (!A.MODELS[t.model]) { bad.push(`${n}: model "${t.model}" is not downloaded. npm run add -- model ${t.model}`); continue }
    own = modelSize(A.MODELS[t.model].file)
    const k = t.height ? t.height / own[1] : 1
    own = own.map((v) => v * k)
    turn = t.turn ?? (walls.length ? turnAt[walls[0]] : 0)
    const a = (turn * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a))
    foot = [own[0] * c + own[2] * s, own[1], own[0] * s + own[2] * c]
  } else {
    if (!(Array.isArray(t.size) && t.size.length === 3 && t.size.every((v) => v > 0))) { bad.push(`${n}: no model, so it needs "size": [along x, height, along z]`); continue }
    if (/\b(plants?|tree|palm|fern|ficus|monstera|cactus|succulent|flowers?|bouquet|herbs?)\b/i.test(n) && !/\b(stand|shelf|table|box|pot|picture)\b/i.test(n)) bad.push(`${n}: a drawn plant looks like a toy. Build it out of a photograph:  npm run refs -- "${n} white background" , npm run evidence -- NN=detail , npm run photo3d -- "${n}" --photo=refs/NN.jpg , then "model": "<its id>". Or a scanned one: npm run find -- model "potted plant"`)
    else if (!drawn(t.shape ?? n)) bad.push(`${n}: no model and no function '${t.shape ?? n}' in rough.mjs`)
    if (t.turn) bad.push(`${n}: "turn" is only for models. Draw it in rough.mjs as it stands in the room (k.cabinets, k.sofa: face)`)
    own = foot = t.size
  }
  const places = Array.isArray(t.at) && Array.isArray(t.at[0]) ? t.at : [t.at ?? 0]
  for (const at of places) {
    let [x, z] = Array.isArray(at) ? at : [at, at]
    if (!num(x) || !num(z ?? 0)) { bad.push(`${n}: "at" must be [x, z], or one number along the wall`); continue }
    for (const w of walls) {
      if (w === 'back') z = -L + foot[2] / 2 + 0.004
      if (w === 'front') z = L - foot[2] / 2 - 0.004
      if (w === 'left') x = -W + foot[0] / 2 + 0.004
      if (w === 'right') x = W - foot[0] / 2 - 0.004
    }
    T.push({ t, name: n, own, foot, turn, x, z, y: t.y ?? 0 })
  }
}
const box = (q) => ({ x0: q.x - q.foot[0] / 2, x1: q.x + q.foot[0] / 2, z0: q.z - q.foot[2] / 2, z1: q.z + q.foot[2] / 2, y0: q.y, y1: q.y + q.foot[1] }),
  over = (a, b, g) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > g && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > g
for (let go = 0; go < 3; go++) for (const q of T) {
  if (q.t.hangs) q.y = H - q.foot[1] - (q.t.drop ?? 0)
  if (!q.t.on) continue
  const under = T.filter((o) => o.name === q.t.on), o = under.find((u) => { const b = box(u); return q.x > b.x0 && q.x < b.x1 && q.z > b.z0 && q.z < b.z1 })
  if (!under.length) { if (!go) bad.push(`${q.name}: there is no "${q.t.on}" to stand on`) }
  else if (!o) { const b = box(under[0]); if (!go) bad.push(`${q.name} at x ${q.x}, z ${q.z.toFixed(2)} is not over "${q.t.on}", which reaches from x ${b.x0.toFixed(2)} to ${b.x1.toFixed(2)}, z ${b.z0.toFixed(2)} to ${b.z1.toFixed(2)}`) }
  else q.y = o.y + (o.t.top ?? o.foot[1]) + 0.001
}
const tucks = /\b(stool|chair|bench)\b/i, desk = /\b(table|island|counter|desk|bar|cabinets?|worktop)\b/i, flat = (q) => q.foot[1] <= 0.06
for (const q of T) {
  const b = box(q), e = 0.02
  if (b.x0 < -W - e || b.x1 > W + e || b.z0 < -L - e || b.z1 > L + e) bad.push(`${q.name} stands through a wall: it reaches x ${b.x0.toFixed(2)} to ${b.x1.toFixed(2)}, z ${b.z0.toFixed(2)} to ${b.z1.toFixed(2)}; the room x ${-W} to ${W}, z ${-L} to ${L}`)
  if (b.y1 > H + e) bad.push(`${q.name} is ${b.y1.toFixed(2)} m high, the room ${H}`)
  const wall = Math.min(b.x0 + W, W - b.x1, b.z0 + L, L - b.z1) < 0.06
  if (b.y0 > 0.05 && !q.t.on && !wall && b.y1 < H - 0.03 && !q.t.drop) bad.push(`${q.name} floats at ${b.y0.toFixed(2)} m: "on" a thing, "against" a wall, or "hangs": true`)
  for (const o of openings) {
    const side = o.wall === 'back' || o.wall === 'front', u0 = side ? b.x0 : b.z0, u1 = side ? b.x1 : b.z1,
      far = { back: b.z0 + L, front: L - b.z1, left: b.x0 + W, right: W - b.x1 }[o.wall], cover = Math.min(u1, o.at + o.width / 2) - Math.max(u0, o.at - o.width / 2)
    if (o.kind !== 'window' && cover > 0.03 && far < 0.75 && b.y0 < 1.9 && !flat(q)) bad.push(`${q.name} stands in the way of the ${o.kind} in the ${o.wall} wall`)
    if (o.kind === 'window' && cover > 0.1 && far < 0.3 && b.y1 > o.sill + 0.02 && b.y0 < o.top - 0.05 && !q.t.on && !/curtain|blind|shade/i.test(q.name)) bad.push(`${q.name} covers the window in the ${o.wall} wall (sill ${o.sill} m, it reaches ${b.y0.toFixed(2)} to ${b.y1.toFixed(2)} m). Move one of them, or raise the sill`)
  }
}
for (const [i, a] of T.entries()) for (const b of T.slice(i + 1)) {
  const p = box(a), q = box(b)
  if (Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0) < 0.015 || flat(a) || flat(b) || a.t.on === b.name || b.t.on === a.name) continue
  // a stool pushed under a counter: its box is mostly air, what lies on the counter is not in its way
  if ((tucks.test(a.name) && b.t.on && desk.test(b.t.on)) || (tucks.test(b.name) && a.t.on && desk.test(a.t.on))) continue
  // a chair may be pushed under a table
  const g = (tucks.test(a.name) && desk.test(b.name)) || (tucks.test(b.name) && desk.test(a.name)) ? 0.36 : 0.025
  if (over(p, q, g)) bad.push(`${a.name} (x ${a.x.toFixed(2)}, z ${a.z.toFixed(2)}) and ${b.name} (x ${b.x.toFixed(2)}, z ${b.z.toFixed(2)}) stand in each other`)
}
// ---------------------------------------------------------------- can one walk, and from where does one see most?
const boxes = T.map((q) => ({ ...box(q), name: q.name, must: /^no\b/i.test(q.t.reach ?? '') || tucks.test(q.name) ? false : undefined })),
  R = { x0: -W, x1: W, z0: -L, z1: L }, door = openings.find((o) => o.kind !== 'window'),
  start = !door || !num(door.at) ? [0, 0] : { back: [door.at, -L + 0.5], front: [door.at, L - 0.5], left: [-W + 0.5, door.at], right: [W - 0.5, door.at] }[door.wall] ?? [0, 0],
  go = ways(boxes, R, start, 0.02)
bad.push(...go.bad.map((f) => 'NOT WALKABLE: ' + f))
if (bad.length) {
  if (!r.things?.length) console.log(form)
  stop(`correct these in room.json:\n  ${[...new Set(bad)].join('\n  ')}`)
}
const free = []
for (let j = 0; j < go.nz; j += 3) for (let i = 0; i < go.nx; i += 3) if (go.free[j * go.nx + i] === 2) free.push([-W + (i + 0.5) * go.g, -L + (j + 0.5) * go.g])
const big = T.filter((q) => !flat(q)), mass = big.map((q) => Math.cbrt(q.foot[0] * q.foot[1] * q.foot[2])), sum = mass.reduce((a, b) => a + b, 0),
  mid = [0, 1].map((k) => big.reduce((s, q, i) => s + mass[i] * (k ? q.z : q.x), 0) / sum), deg = 180 / Math.PI,
  // how much of the furniture stands before a camera here, not nearer than 0.9 m, and what blocks the view
  worth = (p, look) => {
    const a = Math.atan2(look[0] - p[0], look[1] - p[1])
    let s = 0
    big.forEach((q, i) => {
      const dx = q.x - p[0], dz = q.z - p[1], d = Math.hypot(dx, dz), off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - a), Math.cos(Math.atan2(dx, dz) - a))) * deg, b = box(q), near = Math.hypot(Math.max(b.x0 - p[0], 0, p[0] - b.x1), Math.max(b.z0 - p[1], 0, p[1] - b.z1))
      if (off < 38) s += mass[i] * Math.min(1, d / 2.5)
      if (near < 0.45 + 0.35 * b.y1 && off < 80 && b.y1 > 0.8 && b.y0 < 1.6) s -= 3 * (1.3 - near)
    })
    return s
  },
  aim = (p) => { let best = null; for (let k = 0; k < 16; k++) { const a = (k / 16) * 2 * Math.PI, look = [p[0] + 3 * Math.sin(a), p[1] + 3 * Math.cos(a)], s = worth(p, look); if (!best || s > best.s) best = { p, look, s } } return best },
  seen = free.map(aim), first = r.camera ?? null
seen.sort((a, b) => b.s - a.s)
const view = (name, q) => ({ name, pos: [+q.p[0].toFixed(2), 1.5, +q.p[1].toFixed(2)], look: [+q.look[0].toFixed(2), 0.95, +q.look[1].toFixed(2)], fov: 50 }),
  // the camera stays where it was, or one cannot compare two pictures
  was = (() => { try { const s = readFileSync('src/room.ts', 'utf8'), c = JSON.parse(s.match(/^\/\/ camera (.*)$/m)[1]); return c.size === JSON.stringify(r.size) && !first && worth([c.hero.pos[0], c.hero.pos[2]], [c.hero.look[0], c.hero.look[2]]) > seen[0].s * 0.6 && free.some((p) => Math.hypot(p[0] - c.hero.pos[0], p[1] - c.hero.pos[2]) < 0.2) ? c.hero : null } catch { return null } })(),
  hero = first ? { name: 'Room', fov: 50, ...first } : was ?? view('Room', seen[0]),
  apart = (list) => seen.map((q) => ({ ...q, s: q.s * Math.min(1, Math.min(...list.map((v) => Math.hypot(v.pos[0] - q.p[0], v.pos[2] - q.p[1]) + 1.2 * Math.hypot(...[0, 2].map((k, i) => (v.look[k] - v.pos[k]) / 3 - (q.look[i] - q.p[i]) / 3)))) / 3.2) })).sort((a, b) => b.s - a.s)[0],
  other = view('Other side', apart([hero])), side = view('From the side', apart([hero, other]))
if (process.argv.includes('--check')) { record('roomcheck', true); console.log(`PASS  ${T.length} things, one walks over ${go.reached.toFixed(1)} m2. Camera at ${hero.pos.join(', ')}`); process.exit(0) }
// ---------------------------------------------------------------- write
// the view out of the windows: a panorama photograph, fetched once
const outside = r.outside === false || !openings.some((o) => o.kind !== 'door') ? null : r.outside ?? 'suburban_garden'
if (outside && !readAssets().SKIES?.[outside]) {
  const p = spawnSync(process.execPath, ['scripts/add.mjs', 'sky', outside], { encoding: 'utf8' })
  if (p.status) stop(`the view "${outside}" was not found. npm run find -- sky "garden", then "outside": "<id>"  (or false)`)
}
const lamp = r.downlights === false ? 0 : num(r.downlights) ? r.downlights : r.things.some((t) => t.hangs) ? 0.7 : 1, // a lamp that hangs over the table is the main light
  win = openings.find((o) => o.kind !== 'door'),
  sun = win ? { path: [[{ back: 28, front: 208, left: 298, right: 118 }[win.wall] % 360, r.sunHeight ?? 34], [300, -5]], evening: true, strength: 5, sky: 4, ...(r.lamps === 'evening' ? { lamps: false } : {}) } : null,
  wallCol = Object.fromEntries(sides.map((s) => [s, col(r.walls?.[s], col(r.walls, '#eeebe4'))])),
  plan = { x: W, z: L, h: H, floor: col(r.floor, '#b08a5e'), ceiling: col(r.ceiling, '#f7f6f3'), trim: HEX.test(r.trim ?? '') ? r.trim : '#f3f2ee', outside, walls: wallCol, openings, downlights: lamp }
const js = (v) => JSON.stringify(v).replace(/"(\w+)":/g, '$1: ')
writeFileSync('src/room.ts', `// Written by npm run room from room.json. Do not edit: change room.json.
// camera ${JSON.stringify({ size: JSON.stringify(r.size), hero })}
import type { RoomPlan } from './engine/shell'
export const PLAN: RoomPlan = ${js(plan)}
export const SUN: { path: [number, number][]; strength?: number; sky?: number; evening?: boolean; lamps?: boolean } | null = ${js(sun)}
export const CAMERAS: { middle: [number, number]; views: Record<string, { name: string; pos: [number, number, number]; look: [number, number, number]; fov?: number }> } = ${js({ middle: free.reduce((a, p) => (Math.hypot(...p) < Math.hypot(...a) ? p : a), free[0] ?? [0, 0]), views: { hero, other, side } })}
`)
const old = readFileSync('src/layout.ts', 'utf8'), f3 = (v) => +v.toFixed(3)
writeFileSync('src/layout.ts', old.slice(0, old.indexOf('export const LAYOUT')) + `// Written by npm run room from room.json. Do not edit: change room.json.\nexport const LAYOUT: Place[] = [\n${T.map((q) => `  ${js({ name: q.name, x: f3(q.x), z: f3(q.z), y: f3(q.y), ry: f3((q.turn * Math.PI) / 180), size: q.own.map(f3), ready: !!q.t.model, ...(q.t.model ? { model: q.t.model } : {}), ...(q.t.shape ? { shape: q.t.shape } : {}), ...(/^no\b/i.test(q.t.reach ?? '') || tucks.test(q.name) ? { walkTo: false } : {}), ...(q.t.hangs ? { floats: 'hangs from the ceiling' } : {}) })},`).join('\n')}\n]\n`)
if (/SAMPLE START/.test(readFileSync('src/scene.ts', 'utf8'))) {
  writeFileSync('src/scene.ts', readFileSync('scripts/start-scene.txt', 'utf8'))
  writeFileSync('src/config.ts', readFileSync('scripts/start-config.txt', 'utf8'))
}
const models = T.filter((q) => q.t.model).length
console.log(`Room written: ${T.length} things, ${models} of them finished models. One walks over ${go.reached.toFixed(1)} m2.`)
const run = (...a) => { const p = spawnSync(process.execPath, a, { encoding: 'utf8' }); return { ok: !p.status, text: (p.stdout + p.stderr).split('\n').filter((l) => l.trim() && !/Permissions-Policy|DEP0190|trace-deprecation/.test(l)) } }
const m = run('scripts/materials.mjs')
if (!m.ok) stop('materials:\n' + m.text.slice(-12).join('\n'))
for (const l of m.text.filter((l) => /^(NOTE|FAIL)|->/.test(l))) console.log(l.slice(0, 170))
const p = run('scripts/try.mjs', '01')
if (!p.ok) stop('the picture:\n' + p.text.slice(-14).join('\n'))
record('room', true, { digest: createHash('sha256').update(readFileSync('room.json')).update(rough).digest('hex'), things: T.length, models, drawn: T.length - models })
console.log(p.text.slice(-3).join('\n') + '\nOPEN shots/01-hero-day.png. Another material for a surface: OPEN downloads/materials.jpg, npm run materials -- --pick 3=B')
