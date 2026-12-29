// npm run room              room.json (+ rough.mjs) -> the finished, textured, walkable room and a picture of it. The short way: everything stands in ONE file.
// npm run room -- --check   only checks the plan (1 s)
// It works out heights, walls and turns, checks that nothing overlaps and everybody can walk, writes src/room.ts, src/layout.ts (and once src/config.ts, src/scene.ts),
// puts the materials on (npm run materials) and photographs view 01 (npm run try -- 01).
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { readAssets } from './asset-list.mjs'
import { counted, fact, items, measured, never } from './known.mjs'
import { SMALL, pieces, sameKind, shelfPlan } from './small.mjs'
import { loose, readMap } from './mapped.mjs'
import { KITS, LEAF, PARTS, doorsOf, lanes } from './kits.mjs'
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
A floor of large stones in mixed tones (stations, halls, old houses):  "floor": { "is": "terrazzo", "tile": [0.6, 0.6], "tones": ["#d9b98c", "#c98f62", "#e3cda6"] }   the colours out of the photograph: npm run tones -- 10=300,640,900,960
Smooth walls of a home are "paint"; "plaster" is rough. Light woods: colour #c9a77a, oak #b08a5e, walnut #6b4a32.
The room: x to the right, z towards you, 0,0 = its middle. back = the wall far ahead (-z), front = behind you (+z), left (-x), right (+x).
openings  kind: window, door, glass door. at = middle along its wall. The sun shines through the first window.
lamps     "evening" = off by day: only the windows light the room, deep natural shadows (needs large windows). Left out: on by day too.
when      "night" = this place is wished at night: dark outside in every picture, only lamps give light. Left out: day, and evening with the key T
signature the ONE thing by which everybody knows this place (its wall, its artwork) says "signature": true ; see FACTS.md
things    model  = a downloaded thing (npm run add); its real size is known: give no size. "height": 0.9 only to correct it.
          no model = a function with the SAME name in rough.mjs draws it. size = [along x, height, along z] as it stands in the room.
          at     = [x, z] of its middle; several places: a list of them. against a wall: one number, the place along that wall (a kit: also several, [-6, 0, 6])
          against = "back" | "front" | "left" | "right" or two of them for a corner: it stands at that wall and looks into the room
          turn   = degrees, only for models: 0 = its front looks towards you (+z), 90 = to the right, 180 = to the back wall, -90 = to the left
          on     = the thing it stands on     y = height of its foot (things on the wall)     hangs = its top is at the ceiling;  "drop": 0.3 = that much lower, on a rod
          up     = with "on": height of the board it stands on, for a shelf with several boards or a counter with a tap     holds = one model is a whole stack: "holds": 9 plates     lining = true for panels, tiles or pipes on a wall: other things may stand before them
          is     = only without a model: what it is made of, words for the whole thing or { "#colour": "words" } for each colour; "paint" = smooth lacquer
          reach  = "no" when nobody has to walk up to it
camera    not needed: chosen by itself. Another one: "camera": { "pos": [x, 1.5, z], "look": [x, 1, z], "fov": 50 }   50 = as in a magazine; more than 58 looks like a computer game
views     your own cameras for the other pictures, to lay them beside photographs (npm run like):  "views": { "below": { "at": [x, z], "look": [x, z], "eye": 1.5, "lookAt": 1.4, "fov": 75, "level": "below" } }
          names: hero (01) other side gates down below belowother up. Stand where the photographer stood: distances to walls and columns from refs/measure/NN.jpg, eye = the camera height, fov = the angle printed there
          "photo": "22" = the photograph refs/22.jpg was taken from there: then npm run like lays both side by side, and the visitor sees this photograph in the corner of the page as soon as he comes near
photos    more photographs for that corner, without a picture of your own:  "photos": [{ "photo": "24", "at": [x, z], "look": [x, z], "level": "below" }]   for every part of the room one
map       "map": "gates" = this thing (also one of "joins") is the one with this name in map.json; it is compared; "but": "the box lies over a guest" = the number is wrong, for this reason with its place on the official map (npm run map)
measured  "measured": "07 gate" = this thing has the size that npm run measure found; it is compared
kit       a finished piece instead of a model, nothing to draw:  { "name": "exit sign", "kit": "sign", "text": ["出口 A", "Exit A"], "arrow": "left", "size": [2.4, 0.4, 0.12], "at": [0, 3], "hangs": true, "drop": 0.5 }
          size of a KIT = [how wide its front is, how high, how deep], the same at every wall: a shop 4 m wide is [4, 2.6, 1.4] at the back wall and at the left wall
          "face" = "front" | "back" | "left" | "right": where its front looks (against a wall: by itself)
          a poster hangs: "against" a wall (with "y"), flat on a column or on the front of a counter or machine ("at" its surface, "y", "face"), or "hangs": true. Free on the floor only as a stand with two sides: "both": true
${Object.entries(KITS).map(([k, v]) => '          ' + k.padEnd(15) + v).join('\n')}
people    "people": { "here": 8, "below": 10 }   visitors who stand about and wait, placed by itself. Make them once:  npm run people -- stand 8     (nobody: 0)
moves     { "slide": [0.9, 0, 0], "when": "near" }   opens when somebody comes, or with "when": "<name of a train>" ;  { "spin": 20 } turns about itself
lights    "strips" = rows of long lamps: stations, shops, offices, halls     "downlights": 0 to 2 = how strong
A SECOND FLOOR BELOW (station, cellar, mall). Things on it say  "level": "below" ; their heights begin at its floor.
"below":  { "height": 3.6, "slab": 0.8, "floor": { "is": "granite", "colour": "#8d8a86" }, "walls": { ... }, "ceiling": { "is": "paint", "colour": "#d8c9b0", "slats": true } }     slats = bars with dark gaps, also for the ceiling above;  same width and length as above
"joins":  [ { "kind": "escalator", "at": [-1.4, 2], "to": "back", "width": 1, "runs": "down" }, { "kind": "escalator", "at": [0, 2], "to": "back", "width": 1, "runs": "up" }, { "kind": "stairs", "at": [2, 2], "to": "back", "width": 2 } ]
          at = [x, z] of the UPPER end, "to" = the way it goes down. The opening in the floor and its glass come by themselves. 4.4 m down needs 7.6 m of length, and 1.6 m before both ends
"pits":   [ { "at": [-8, 0], "size": [4, 40], "deep": 1.1, "rails": true, "tunnel": true } ]     hollows in the lowest floor: tracks, a pool. tunnel = it goes on behind the end walls (its length must be the length of the room)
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
if (!(Array.isArray(r.size) && r.size.length === 3 && r.size.every((v) => num(v) && v > 1.5 && v <= 48))) stop('"size" must be [width, height, length] in metres\n' + form)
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
// ---------------------------------------------------------------- the floor below
const B = r.below ?? null, slab = B?.slab ?? 0.8, lowH = B?.height ?? 3.6, D = B ? lowH + slab : 0, FACE = { front: 0, right: 90, back: 180, left: -90 }, SIDE = 0.16,
  baseOf = (lv) => (lv ? -D : 0), topOf = (lv) => (lv ? -D + lowH : H)
if (!B && (r.joins?.length || r.things?.some((t) => t.level === 'below'))) bad.push('"joins" and "level": "below" need a floor below: "below": { "height": 3.6, ... }')
if (B && !(lowH >= 2.4 && slab >= 0.3 && D < 9)) bad.push('below: height 2.4 or more, slab 0.3 or more')
if (B && !r.joins?.length) bad.push('nobody gets to the floor below: add "joins" (stairs or escalators)')
const flights = B ? (r.joins ?? []).flatMap((j, i) => {
  const n = `joins ${i + 1} (${j.kind})`, d = j.to === 'front' ? 1 : -1, w = j.width ?? (j.kind === 'stairs' ? 1.8 : 1), run = D / Math.tan(Math.PI / 6)
  if (!['stairs', 'escalator'].includes(j.kind) || !Array.isArray(j.at) || !j.at.every(num) || !['back', 'front'].includes(j.to)) { bad.push(`${n}: needs "kind": "stairs" or "escalator", "at": [x, z] of its upper end, "to": "back" or "front"`); return [] }
  if (w < 0.9) bad.push(`${n}: "width" is 0.9 or more`)
  return [{ kind: j.kind, x: j.at[0], z0: j.at[1], z1: j.at[1] + d * run, w, runs: j.kind === 'stairs' ? 'still' : j.runs ?? (i % 2 ? 'up' : 'down'), d, n, map: j.map }]
}) : []
{ // one must get up AND down
  const e = flights.filter((f) => f.kind === 'escalator')
  if (e.length > 1 && new Set(e.map((f) => f.runs)).size === 1) bad.push(`all ${e.length} escalators run ${e[0].runs}: nobody gets ${e[0].runs === 'down' ? 'up' : 'down'} on them. Side by side one says "runs": "down" and the other "runs": "up"`)
}
// flights side by side share one opening
const groups = []
for (const f of flights) {
  const g = groups.find((g) => g.some((o) => o.d === f.d && Math.abs(o.z0 - f.z0) <= 3 && Math.abs(o.x - f.x) - (o.w + f.w) / 2 < 1.4))
  if (g) { const by = g[0].z0 - f.z0; f.z0 += by; f.z1 += by; g.push(f) } else groups.push([f])
}
const holes = groups.map((g) => ({ x0: Math.min(...g.map((f) => f.x - f.w / 2)) - SIDE, x1: Math.max(...g.map((f) => f.x + f.w / 2)) + SIDE, z0: Math.min(g[0].z0, g[0].z1), z1: Math.max(g[0].z0, g[0].z1) }))
for (const f of flights) {
  if (Math.min(f.z0, f.z1) < -L + 1.6 || Math.max(f.z0, f.z1) > L - 1.6 || Math.abs(f.x) + f.w / 2 > W - 0.3) bad.push(`${f.n} does not fit: it reaches from z ${f.z0.toFixed(1)} (above) to z ${f.z1.toFixed(1)} (below); the room from ${-L + 1.6} to ${L - 1.6} with the landings`)
  for (const o of flights) if (o !== f && flights.indexOf(o) > flights.indexOf(f) && Math.abs(o.x - f.x) < (o.w + f.w) / 2 + 2 * SIDE - 0.01 && Math.min(Math.max(o.z0, o.z1), Math.max(f.z0, f.z1)) > Math.max(Math.min(o.z0, o.z1), Math.min(f.z0, f.z1))) bad.push(`${f.n} and ${o.n} stand in each other: ${((o.w + f.w) / 2 + 2 * SIDE).toFixed(2)} m between their middles or more`)
}
const longest = Math.max(0, ...(r.things ?? []).filter((t) => t.kit === 'train').map((t) => Math.max(...(t.size ?? [0])))),
  pits = B ? (r.pits ?? []).map((q, i) => {
    if (!(Array.isArray(q.at) && Array.isArray(q.size) && [...q.at, ...q.size].every(num))) { bad.push(`pits ${i + 1}: needs "at": [x, z] and "size": [along x, along z]`); return { x0: 0, x1: 0, z0: 0, z1: 0, deep: 1, tunnel: 0, rails: false } }
    const o = { x0: Math.max(-W, q.at[0] - q.size[0] / 2), x1: Math.min(W, q.at[0] + q.size[0] / 2), z0: Math.max(-L, q.at[1] - q.size[1] / 2), z1: Math.min(L, q.at[1] + q.size[1] / 2), deep: q.deep ?? 1.1, tunnel: q.tunnel ? longest + 8 : 0, rails: !!q.rails }
    for (const h of holes) if (Math.min(o.x1, h.x1) - Math.max(o.x0, h.x0) > 0 && Math.min(o.z1, h.z1) - Math.max(o.z0, h.z0) > 0) bad.push(`pits ${i + 1} lies under the stairs`)
    return o
  }) : []
if (!B && r.pits?.length) bad.push('"pits" need a floor below')
// ---------------------------------------------------------------- things
const rough = existsSync('rough.mjs') ? readFileSync('rough.mjs', 'utf8') : '', drawn = (n) => new RegExp(`(^|[\\s{,])(['"\`]?)${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\2\\s*(:|\\()`, 'm').test(rough),
  T = [], turnAt = { back: 0, front: 180, left: 90, right: -90 }
const LATER = [], MOVING = [], needs = 4 * W * L > 150 ? 14 : 6
if ((r.things ?? []).length < needs) bad.push(`only ${(r.things ?? []).length} things: a room that somebody lives in has 12 or more, a hall 14 or more`)
for (const t of r.things ?? []) {
  const n = t.name
  if (!n) { bad.push('a thing without a name'); continue }
  const walls = [t.against ?? []].flat()
  if (walls.some((w) => !sides.includes(w))) { bad.push(`${n}: against is back, front, left or right`); continue }
  // things that hang on a wall: without a height they would stand on the floor
  if (walls.length && t.y === undefined && !t.on && !t.hangs && (t.size?.[1] ?? 1) < 1.7 && /\b(black|white|chalk|green|notice|bulletin|pin|cork|score|writing)\s?boards?\b|\b(clock|poster|painting|picture|framed|wall art|calendar|timetable|wall lamp|sconce|loudspeaker)\b/i.test(n) && !/\b(stand|easel|cabinet|table|alarm|floor|grandfather)\b/i.test(n)) { bad.push(`${n}: hangs on the wall but has no "y", it would stand on the floor. "y" = height of its lower edge: a writing board 0.9, a picture 1.3, a clock 2.2. Writing on a board belongs onto this board, not beside or above it`); continue }
  let own, foot, turn = 0, blocks = null, opts = null
  const lv = t.level === 'below' ? 1 : 0
  if (t.level && t.level !== 'below') bad.push(`${n}: "level" is "below", or left out`)
  if (/\b(ticket|fare|security|entry) ?(gates?|barriers?)\b|\bturnstiles?\b/i.test(n) && t.kit !== 'gates' && !/sign|poster/i.test(n)) { bad.push(`${n}: one must be able to walk THROUGH them. Take "kit": "gates", it makes the lanes`); continue }
  if (!t.model && !t.kit && /\b(sign|poster|billboard|notice|advert\w*|banner|timetable|route map|system map|screen)s?$/i.test(n)) { bad.push(`${n}: a drawn block has no writing. Take "kit": "sign" or "kit": "picture" with "text": ["...", "..."]`); continue }
  if (t.kit) {
    if (t.kit === 'small') {
      if (!SMALL[t.what]) { bad.push(`${n}: "what": "${t.what}" is not ready. There are: ${Object.keys(SMALL).join(', ')}. Something else: draw it in rough.mjs`); continue }
      if (!t.on) { bad.push(`${n}: "on": "<the counter, table, worktop it stands on>"`); continue }
      const s = SMALL[t.what]; t.size = [s[0], s[1], s[2]]; t.reach = 'no'
    }
    if (t.kit === 'shelf') { const no = (t.fill ?? []).filter((f) => !SMALL[f]); if (no.length) { bad.push(`${n}: "fill" knows no ${no.join(', ')}. There are: ${Object.keys(SMALL).join(', ')}`); continue } t.reach ??= 'no' }
    if (t.kit === 'rail') t.reach ??= 'no'
    if (t.kit === 'papers' && !(Array.isArray(t.text) && t.text.length)) { bad.push(`${n}: papers need "text": ["one for each sheet", "..."]`); continue }
    if (!KITS[t.kit]) { bad.push(`${n}: there is no kit "${t.kit}". There are: ${Object.keys(KITS).join(', ')}`); continue }
    if (/^(sign|picture|machines|shop|booth)$/.test(t.kit) && !t.art && !(Array.isArray(t.text) && t.text.some((s) => String(s).trim()))) { bad.push(`${n}: a ${t.kit} without writing is a blank board. "text": ["...", "..."]`); continue }
    if (t.kit === 'mosaic' && !walls.length) { bad.push(`${n}: tiles need a wall: "against": "left"`); continue }
    if (t.kit === 'platform doors') {
      // everything follows from its train
      const v = r.things.find((q) => q.name === t.with && q.kit === 'train'), pit = v && pits.find((p) => v.at?.[0] > p.x0 && v.at[0] < p.x1)
      if (!v || !pit) { bad.push(`${n}: "with" must be the name of a train that stands in a pit`); continue }
      const s = Math.abs(pit.x0) < Math.abs(pit.x1) ? -1 : 1, z0 = Math.max(-L, pit.z0), z1 = Math.min(L, pit.z1), high = Math.min(t.size?.[1] ?? 2.7, lowH)
      t.size = [0.2, high, z1 - z0]; t.at = [(s < 0 ? pit.x0 : pit.x1) + s * 0.13, (z0 + z1) / 2]; t.level = 'below'; t.face = s < 0 ? 'left' : 'right'
      t.doorsAt = doorsOf(v.size[2], v.doors ?? 6).map((z) => (z + (v.at[1] ?? 0) - t.at[1]) * (s < 0 ? 1 : -1))
    }
    if (!(Array.isArray(t.size) && t.size.length === 3 && t.size.every((v) => v > 0))) { bad.push(`${n}: a kit needs "size": [along x, height, along z]`); continue }
    // the size of a kit is told along its front. A thing whose first number is its depth was meant the other way round
    const across = t.kit !== 'column' && t.size[0] < t.size[2] && !(t.kit === 'gates' && t.size[0] >= 1.1 && t.size[2] <= 2.2)
    if (t.kit === 'train' && !across) t.size = [t.size[2], t.size[1], t.size[0]]
    if (t.kit === 'train') {
      if (t.size[1] < 3.5) { hint.push(`${n}: ${t.size[1]} m is too low to stand in, 3.6 m is taken (from the rails)`); t.size[1] = 3.6 }
      const pit = pits.find((p) => t.at?.[0] > p.x0 && t.at[0] < p.x1)
      if (!pit) { bad.push(`${n}: a train stands in a pit: "level": "below", "pits": [{ "rails": true, "tunnel": true, ... }] and "at": [the x of the pit, 0]`); continue }
      if (t.size[2] > 2 * L - 1) { bad.push(`${n}: longer than the platform (${(2 * L).toFixed(0)} m)`); continue }
      if (!pit.rails || !pit.tunnel) bad.push(`${n}: its pit needs "rails": true and "tunnel": true, and the length of the room`)
      if (pit.x1 - pit.x0 < t.size[0] + 0.3) bad.push(`${n}: wider than its pit`)
      const s = Math.abs(pit.x0) < Math.abs(pit.x1) ? -1 : 1
      t.face = s < 0 ? 'left' : 'right'; t.y = -pit.deep + 0.15; t.level = 'below'; t.reach = 'no'
      // it stops close to the edge
      t.at = [(s < 0 ? pit.x0 : pit.x1) - s * (t.size[0] / 2 + 0.07), t.at[1] ?? 0]
    }
    turn = FACE[t.face] ?? (walls.length ? turnAt[walls[0]] : across ? 90 : 0)
    if (t.face && !(t.face in FACE)) bad.push(`${n}: face is front, back, left or right`)
    const side = Math.abs(turn) === 90
    own = across || t.kit === 'train' ? [t.size[2], t.size[1], t.size[0]] : t.size
    foot = side ? [own[2], own[1], own[0]] : own
    const { count: _c, each: _ea, name: _n, kit: _k, at: _a, size: _s, face: _f, level: _l, against: _g, on: _o, y: _y, hangs: _h, drop: _d, is: _i, reach: _r, signature: _q, measured: _m, but: _bu, up: _u, holds: _ho, lining: _li, map: _p, with: _w, doorsAt, every: _e, stay: _t, ...rest } = t
    opts = { ...rest, ...(doorsAt ? { at: doorsAt } : {}), ...(t.hangs ? { hung: t.drop ?? 0.001, both: t.both ?? true } : {}) }
    if (t.kit === 'gates') {
      if (own[0] < 1.1) { bad.push(`${n}: ${own[0]} m along its front is too short for one lane (1.2 m)`); continue }
      if (own[2] < 1.2) { bad.push(`${n}: only ${own[2]} m deep. Real ticket gates are 1.4 to 1.8 m deep: "size": [${own[0]}, 1, 1.6]`); continue }
      blocks = lanes(own[0]).posts.map(([x, w]) => (side ? [-own[2] / 2, own[2] / 2, x - w / 2, x + w / 2] : [x - w / 2, x + w / 2, -own[2] / 2, own[2] / 2]))
    }
    if (t.kit === 'platform doors') {
      // between the doors one cannot pass
      const s = turn > 0 ? -1 : 1, cuts = [-own[0] / 2, ...doorsAt.slice().sort((a, b) => a - b).flatMap((x) => [x - 0.74, x + 0.74]), own[0] / 2]
      blocks = cuts.flatMap((a, i) => (i % 2 ? [] : [[-own[2] / 2, own[2] / 2, Math.min(s * a, s * cuts[i + 1]), Math.max(s * a, s * cuts[i + 1])]]))
    }
  } else if (t.model) {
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
    if (t.turn !== undefined) bad.push(`${n}: "turn" is only for models. Draw it in rough.mjs as it stands in the room (k.cabinets, k.sofa: face)`)
    own = foot = t.size
  }
  if (t.kit === 'small' && t.at === undefined) { LATER.push({ t, name: n, own, foot, turn, lv: t.level === 'below' ? 1 : 0, opts }); continue }
  const places = Array.isArray(t.at) && (Array.isArray(t.at[0]) || (walls.length === 1 && t.at.every(num) && (t.kit || t.at.length > 2))) ? t.at : [t.at ?? 0]
  for (const at of places) {
    let [x, z] = Array.isArray(at) ? at : [at, at]
    if (!num(x) || !num(z ?? 0)) { bad.push(`${n}: "at" must be [x, z], or one number along the wall`); continue }
    for (const w of walls) {
      if (w === 'back') z = -L + foot[2] / 2 + 0.004
      if (w === 'front') z = L - foot[2] / 2 - 0.004
      if (w === 'left') x = -W + foot[0] / 2 + 0.004
      if (w === 'right') x = W - foot[0] / 2 - 0.004
    }
    T.push({ t, name: n, own, foot, turn, x, z, lv: t.level === 'below' ? 1 : 0, y: baseOf(t.level === 'below') + (t.y ?? 0), blocks, opts })
  }
}
const box = (q) => ({ x0: q.x - q.foot[0] / 2, x1: q.x + q.foot[0] / 2, z0: q.z - q.foot[2] / 2, z1: q.z + q.foot[2] / 2, y0: q.y, y1: q.y + q.foot[1] }),
  over = (a, b, g) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > g && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > g
// small things find their own place: along the thing they stand on, or before every seat
for (const [k, s] of LATER.entries()) {
  const hosts = T.filter((o) => o.name === s.t.on && o.lv === s.lv), put = (x, z, turn, i) => { const side = Math.abs(turn) === 90, q = { ...s, turn, foot: side ? [s.own[2], s.own[1], s.own[0]] : s.own, x, z, y: 0, blocks: null, opts: { ...s.opts, seed: i * 7 + k * 13 + 1 } }; return q }
  if (!hosts.length) { bad.push(`${s.name}: there is no "${s.t.on}" to stand on`); continue }
  const fits = (q, h) => { const b = box(q), o = box(h); return b.x0 > o.x0 + 0.01 && b.x1 < o.x1 - 0.01 && b.z0 > o.z0 + 0.01 && b.z1 < o.z1 - 0.01 && !T.some((p) => p.t.on === s.t.on && p.lv === s.lv && over(box(p), b, -0.012)) }
  let missed = 0, i = 0
  if (s.t.each) {
    const seats = T.filter((o) => o.name === s.t.each && o.lv === s.lv)
    if (!seats.length) { bad.push(`${s.name}: "each": there is no "${s.t.each}"`); continue }
    for (const c of seats) {
      const far = (h) => { const b = box(h); return Math.hypot(Math.max(b.x0 - c.x, 0, c.x - b.x1), Math.max(b.z0 - c.z, 0, c.z - b.z1)) }, h = hosts.slice().sort((a, b) => far(a) - far(b))[0], b = box(h)
      if (far(h) > 0.6) continue // this seat belongs to another table
      const alongX = c.z > b.z1 - 0.05 || c.z < b.z0 + 0.05, dir = alongX ? (c.z > h.z ? 1 : -1) : c.x > h.x ? 1 : -1, turn = alongX ? (dir > 0 ? 0 : 180) : dir > 0 ? 90 : -90
      let ok = null
      for (const inn of [0.05, 0.1, 0.16, 0.24, 0.32]) { for (const e of [0, 0.14, -0.14, 0.2, -0.2, 0.27, -0.27]) { const d = s.own[2] / 2 + inn, q = put(alongX ? c.x + e : (dir > 0 ? b.x1 : b.x0) - dir * d, alongX ? (dir > 0 ? b.z1 : b.z0) - dir * d : c.z + e, turn, i); if (fits(q, h)) { ok = q; break } } if (ok) break }
      if (ok) { T.push(ok); i++ } else missed++
    }
    if (missed || !i) bad.push(`${s.name}: no room on "${s.t.on}" before ${missed || seats.length} of ${seats.length} "${s.t.each}". Take fewer things there, or a deeper table`)
  } else {
    const n = Math.max(1, Math.min(60, s.t.count ?? 1)), long = hosts.map((h) => Math.max(h.foot[0], h.foot[2])), all = long.reduce((a, b) => a + b, 0)
    for (let c = 0; c < n; c++) {
      // the c-th place along all of them, in the middle of its share, then farther away until something is free
      let u = ((c + 0.5) / n) * all, g = 0; while (u > long[g] && g < hosts.length - 1) u -= long[g++]
      let ok = null
      for (let a = 0; a < 90 && !ok; a++) {
        const h = hosts[g], alongX = h.foot[0] >= h.foot[2], w = alongX ? h.foot[2] : h.foot[0], shift = (a % 2 ? 1 : -1) * Math.ceil(a / 2) * 0.05, side = s.t.each === undefined && h.foot[0] >= 0
        for (const v of [0, -0.22, 0.22, -0.34, 0.34, 0.1, -0.1]) { const l = u - long[g] / 2 + shift + (((c * 5 + k * 3) % 7) - 3) * 0.008, m = v * w, turn = side && alongX ? 0 : 90, q = put(h.x + (alongX ? l : m), h.z + (alongX ? m : l), turn, i); if (fits(q, h)) { ok = q; break } }
      }
      if (ok) { T.push(ok); i++ } else missed++
    }
    if (missed) bad.push(`${s.name}: "${s.t.on}" has room for ${i} of ${n}. Take fewer, or put some on another thing or into a "shelf"`)
  }
}
for (let go = 0; go < 3; go++) for (const q of T) {
  if (q.t.hangs) q.y = topOf(q.lv) - q.foot[1] - (q.t.drop ?? 0)
  if (!q.t.on) continue
  const under = T.filter((o) => o.name === q.t.on && o.lv === q.lv), o = under.find((u) => { const b = box(u); return q.x > b.x0 && q.x < b.x1 && q.z > b.z0 && q.z < b.z1 })
  if (!under.length) { if (!go) bad.push(`${q.name}: there is no "${q.t.on}" to stand on`) }
  else if (!o) { const b = box(under[0]); if (!go) bad.push(`${q.name} at x ${q.x}, z ${q.z.toFixed(2)} is not over "${q.t.on}", which reaches from x ${b.x0.toFixed(2)} to ${b.x1.toFixed(2)}, z ${b.z0.toFixed(2)} to ${b.z1.toFixed(2)}`) }
  else q.y = o.y + (q.t.up ?? o.t.top ?? o.foot[1]) + 0.001
}
const tucks = /\b(stool|chair|bench)\b/i, desk = /\b(table|island|counter|desk|bar|cabinets?|worktop)\b/i, flat = (q) => q.foot[1] <= 0.06
const TINY = /\b(bins?|bags?|backpacks?|suitcases?|shoes?|slippers?|boots?|balls?|toys?|cats?|dogs?|pots?|baskets?|buckets?|boxes|box|crates?|scales?|plants?|lamps?|umbrellas?|cones?|stools?|mats?|heaters?|fans?|extinguishers?|sockets?|bollards?|lights?)\b/i
for (const q of T) {
  const b = box(q), e = 0.02, floor = baseOf(q.lv), top = topOf(q.lv), pit = q.lv && pits.find((p) => q.x > p.x0 && q.x < p.x1 && q.z > p.z0 && q.z < p.z1)
  if (q.t.kit === 'train' || q.t.kit === 'platform doors') continue
  if (q.t.kit === 'picture' && !q.t.hangs && !q.t.on && !((q.t.both && b.y0 - floor < 0.05))) {
    // what carries it? something directly behind its back, as wide and as high as the poster
    const a = (q.turn * Math.PI) / 180, nx = Math.round(Math.sin(a)), nz = Math.round(Math.cos(a)), back = { x0: b.x0 - (nx > 0 ? 0.12 : 0), x1: b.x1 + (nx < 0 ? 0.12 : 0), z0: b.z0 - (nz > 0 ? 0.12 : 0), z1: b.z1 + (nz < 0 ? 0.12 : 0) },
      holds = (o) => nx ? Math.min(back.x1, o.x1) - Math.max(back.x0, o.x0) > 0 && o.z0 < b.z0 + 0.05 && o.z1 > b.z1 - 0.05 : Math.min(back.z1, o.z1) - Math.max(back.z0, o.z0) > 0 && o.x0 < b.x0 + 0.05 && o.x1 > b.x1 - 0.05,
      wallBehind = nx > 0 ? b.x0 + W : nx < 0 ? W - b.x1 : nz > 0 ? b.z0 + L : L - b.z1
    const ok = wallBehind < 0.06 || T.some((o) => { const k = box(o); return o !== q && o.lv === q.lv && o.t.kit !== 'picture' && k.y0 < b.y0 + 0.05 && k.y1 > b.y1 - 0.1 && holds(k) })
      // the side of a flight carries it only as high as the flight is there
      || (q.lv && flights.some((f) => { const z0 = Math.min(f.z0, f.z1), z1 = Math.max(f.z0, f.z1), high = (z) => D * (1 - Math.abs(z - f.z0) / Math.abs(f.z1 - f.z0)) - 0.5; return holds({ x0: f.x - f.w / 2 - SIDE, x1: f.x + f.w / 2 + SIDE, z0, z1 }) && Math.min(high(b.z0), high(b.z1)) > b.y1 - floor }))
    q.held = ok // on a column, the front of a counter, the side of a machine
    if (!ok) bad.push(`${q.name} stands loose in the room and shows its black back. Hang it: "against": "<wall>" with "y": 0.9, flat on a column or on the front of a counter or machine ("at" its surface, "y", "face"), or "hangs": true. As a stand on the floor: "both": true`)
  }
  if (!q.t.on && b.y0 - floor < 0.05 && Math.max(...q.foot) < 0.45 && q.foot[1] > 0.02 && !TINY.test(q.name)) bad.push(`${q.name} lies on the floor. Small things stand on something: "on": "<shelf, counter, table>"`)
  if (!q.lv) for (const h of holes) if (b.y0 < 2 && over(b, { ...h }, -0.05)) bad.push(`${q.name} stands over the opening for the stairs (x ${h.x0.toFixed(1)} to ${h.x1.toFixed(1)}, z ${h.z0.toFixed(1)} to ${h.z1.toFixed(1)})`)
  if (q.lv) for (const f of flights) if (over(b, { x0: f.x - f.w / 2 - SIDE, x1: f.x + f.w / 2 + SIDE, z0: Math.min(f.z0, f.z1), z1: Math.max(f.z0, f.z1) }, -0.02)) bad.push(`${q.name} stands in the ${f.kind} (x ${(f.x - f.w / 2).toFixed(1)} to ${(f.x + f.w / 2).toFixed(1)}, z ${Math.min(f.z0, f.z1).toFixed(1)} to ${Math.max(f.z0, f.z1).toFixed(1)})`)
  if (pit && q.t.kit !== 'mosaic' && b.y0 - floor > -0.3 && b.y0 - floor < 0.3) bad.push(`${q.name} stands over the pit at x ${pit.x0} to ${pit.x1}`)
  if (b.x0 < -W - e || b.x1 > W + e || b.z0 < -L - e || b.z1 > L + e) bad.push(`${q.name} stands through a wall: it reaches x ${b.x0.toFixed(2)} to ${b.x1.toFixed(2)}, z ${b.z0.toFixed(2)} to ${b.z1.toFixed(2)}; the room x ${-W} to ${W}, z ${-L} to ${L}`)
  if (b.y1 > top + e) bad.push(`${q.name} reaches ${(b.y1 - floor).toFixed(2)} m high, the room ${(top - floor).toFixed(2)}`)
  const wall = Math.min(b.x0 + W, W - b.x1, b.z0 + L, L - b.z1) < 0.06
  if (b.y0 - floor > 0.05 && !q.t.on && !wall && !q.held && b.y1 < top - 0.03 && !q.t.drop) bad.push(`${q.name} floats at ${(b.y0 - floor).toFixed(2)} m: "on" a thing, "against" a wall, or "hangs": true`)
  // what hangs lower than a door over free floor hits the visitor's head and stops him; over a table or counter it may
  const low = b.y0 - floor
  if (low < 2 && low > 0.3 && !q.t.on && !wall && !/curtain|blind|noren|banner|swing|punch/i.test(q.name)) {
    const under = T.filter((o) => o !== q && !!o.lv === !!q.lv && !o.t.hangs).map(box).filter((c) => c.y0 - floor < 0.3 && c.y1 - floor > 0.3)
    let n = 0, open = 0
    for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) { const x = b.x0 + ((b.x1 - b.x0) * (i + 0.5)) / 10, z = b.z0 + ((b.z1 - b.z0) * (j + 0.5)) / 4; n++; if (!under.some((c) => x > c.x0 - 0.15 && x < c.x1 + 0.15 && z > c.z0 - 0.15 && z < c.z1 + 0.15)) open++ }
    if (open / n > 0.35) bad.push(`${q.name} hangs in the way: its lower edge is ${low.toFixed(2)} m above free floor, people hit their heads and cannot walk there. 2.0 m or more: smaller "drop", lower board, against a wall, or over a counter`)
  }
  if (q.lv) continue
  for (const o of openings) {
    const side = o.wall === 'back' || o.wall === 'front', u0 = side ? b.x0 : b.z0, u1 = side ? b.x1 : b.z1,
      far = { back: b.z0 + L, front: L - b.z1, left: b.x0 + W, right: W - b.x1 }[o.wall], cover = Math.min(u1, o.at + o.width / 2) - Math.max(u0, o.at - o.width / 2)
    if (o.kind !== 'window' && cover > 0.03 && far < 0.75 && b.y0 < 1.9 && !flat(q)) bad.push(`${q.name} stands in the way of the ${o.kind} in the ${o.wall} wall`)
    if (o.kind === 'window' && cover > 0.1 && far < 0.3 && b.y1 > o.sill + 0.02 && b.y0 < o.top - 0.05 && !q.t.on && !/curtain|blind|shade/i.test(q.name)) bad.push(`${q.name} covers the window in the ${o.wall} wall (sill ${o.sill} m, it reaches ${b.y0.toFixed(2)} to ${b.y1.toFixed(2)} m). Move one of them, or raise the sill`)
  }
}
for (const [i, a] of T.entries()) for (const b of T.slice(i + 1)) {
  const p = box(a), q = box(b)
  for (const [o, m] of [[a, p], [b, q]]) if (o.t.model && o.t.top) m.y1 = m.y0 + o.t.top // above its board there is only a tap or a rail
  if ((a.t.lining && a.t.against && Math.min(a.foot[0], a.foot[2]) < 0.1) || (b.t.lining && b.t.against && Math.min(b.foot[0], b.foot[2]) < 0.1)) continue // panels, tiles, pipes: things stand before them
  if (a.t.kit === 'mosaic' || b.t.kit === 'mosaic') continue // tiles lie behind whatever hangs or stands at the wall
  if (Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0) < 0.015 || flat(a) || flat(b) || a.t.on === b.name || b.t.on === a.name) continue
  // a stool pushed under a counter: its box is mostly air, what lies on the counter is not in its way
  if ((tucks.test(a.name) && b.t.on && desk.test(b.t.on)) || (tucks.test(b.name) && a.t.on && desk.test(a.t.on))) continue
  // a chair may be pushed under a table
  const g = (tucks.test(a.name) && desk.test(b.name)) || (tucks.test(b.name) && desk.test(a.name)) ? 0.36 : 0.025
  if (over(p, q, g)) bad.push(`${a.name} (x ${a.x.toFixed(2)}, z ${a.z.toFixed(2)}) and ${b.name} (x ${b.x.toFixed(2)}, z ${b.z.toFixed(2)}) stand in each other`)
}
// the sizes of the real place, and what stands wrong
{
  const M = measured(), names = Object.keys(M.things), linked = T.filter((q) => q.t.measured)
  for (const q of linked) {
    const m = M.things[q.t.measured]
    if (!m) { bad.push(`${q.name}: "measured": "${q.t.measured}" is not in refs/measure/measured.json. There are: ${names.join(', ')}`); continue }
    const h = q.own?.[1], w = q.t.kit === 'gates' ? null : q.own?.[0], off = (a, b) => a && b && Math.max(a / b, b / a) > 1.3
    // a box in a photograph is often drawn over a guest or half hidden: a good reason beats the number
    const why = typeof q.t.but === 'string' && q.t.but.length >= 20, or = '. If the box in refs/measure lies beside the thing or something stands before it, the number is wrong, not your room: say so with "but": "what is wrong with the box"'
    if (why) { console.log(`  ${q.name}: not as measured, because ${q.t.but}`); continue }
    if (off(h, m.height) && !m.foot) bad.push(`${q.name} is ${h.toFixed(2)} m high, in the photograph it is ${m.height} m${or}`)
    if (off(w, m.width) && off(q.own?.[2], m.width)) bad.push(`${q.name} is ${w.toFixed(2)} m wide, in the photograph one sees ${m.width} m${or}`)
  }
  if (names.length >= 5 && linked.length < 5) bad.push(`only ${linked.length} things say "measured": 5 or more are needed, so that the room has the sizes of the real place. Measured are: ${names.slice(0, 16).join(', ')}`)
  const c = M.ceilings.map((v) => v[1])
  if (c.length >= 2 && !c.some((v) => Math.abs(v - H) < 0.45)) bad.push(`the ceiling is ${H} m high; measured were ${M.ceilings.map(([n, v]) => `${v} m [${n}]`).join(', ')}`)
  if (B && c.length >= 2 && !c.some((v) => Math.abs(v - lowH) < 0.45)) bad.push(`the ceiling below is ${lowH} m high; measured were ${M.ceilings.map(([n, v]) => `${v} m [${n}]`).join(', ')}`)
  // the way to and from stairs is free, and nothing is there again and again
  for (const f of flights) for (const q of T) {
    const lv = !!q.lv, z = lv ? f.z1 : f.z0, d = lv ? f.d : -f.d, b = box(q), base = lv ? -D : 0
    if (q.t.hangs || q.t.kit === 'mosaic' || b.y0 - base > 2 || b.y1 - base < 0.25) continue
    const a = z + d * 0.1, e = z + d * 2.6
    if (b.x1 > f.x - f.w / 2 && b.x0 < f.x + f.w / 2 && b.z1 > Math.min(a, e) && b.z0 < Math.max(a, e)) bad.push(`${q.name} stands in the way at the ${lv ? 'lower' : 'upper'} end of ${f.n}: 2.6 m must stay free`)
  }
  const same = new Map(); for (const q of T) if (q.t.kit === 'machines') { const k = [q.t.text].flat().join(' '); same.set(k, [...(same.get(k) ?? []), q.name]) }
  for (const [k, l] of same) if (l.length > 2) bad.push(`${l.length} times the same machines "${k}" (${l.join(', ')}): two groups at most, or what the real place has`)
  for (const q of T) if (/\b(back ?pack|rucksack|hand ?bag|suitcase|luggage)\b/i.test([q.name, q.t.model].join(' ').replace(/_/g, ' ')) && !q.t.on && !q.t.hangs && !T.some((o) => o !== q && /bench|seat|chair|counter/i.test([o.name, o.t.model].join(' ')) && o.lv === q.lv && Math.hypot(o.x - q.x, o.z - q.z) < 1)) bad.push(`${q.name} lies alone on the floor: nobody leaves that. Put it "on" a bench, or take it out`)
}
// the official map: does everything stand where it really stands?
const M = readMap()
if (M) {
  for (const w of M.wrong) bad.push(`map.json: ${w}`)
  if (M.size?.[0] && (Math.abs(M.size[0] - 2 * W) > 0.15 * M.size[0] || Math.abs(M.size[1] - 2 * L) > 0.15 * M.size[1])) bad.push(`the room is ${2 * W} x ${2 * L} m, the part on the map ("size" in map.json) ${M.size.join(' x ')} m: they must be the same`)
  const [ex, ez] = loose([2 * W, 2 * L]), all = [...T.map((q) => ({ name: q.name, map: q.t.map, x: q.x, z: q.z, lv: q.lv, train: q.t.kit === 'train' })), ...flights.map((f) => ({ name: f.n, map: f.map, x: f.x, z: f.z0, lv: 0 }))]
  for (const q of all) if (q.map && !['here', 'below'].some((f) => M.floors[f]?.[q.map])) bad.push(`${q.name}: "map": "${q.map}" is not in map.json. There are: ${['here', 'below'].flatMap((f) => Object.keys(M.floors[f] ?? {})).join(', ')}`)
  for (const [lv, f] of ['here', 'below'].entries()) for (const [n, [x, z]] of Object.entries(M.floors[f] ?? {})) {
    const l = all.filter((q) => q.map === n && q.lv === lv)
    if (!l.length) { if (!Object.keys(M.left).some((k) => k.toLowerCase() === n.toLowerCase())) bad.push(`MAP: "${n}" (${f}, x ${x}, z ${z}) is on the official map but not in the room. Build it there and write "map": "${n}" at it${lv ? ' and "level": "below"' : ''}, or name it with the reason in "left out" of map.json`); continue }
    const at = [l.reduce((s, q) => s + q.x, 0) / l.length, l.reduce((s, q) => s + q.z, 0) / l.length], long = l.some((q) => q.train) || /\b(platform|track|月台)/i.test(n), dx = at[0] - x, dz = long ? 0 : at[1] - z
    if (Math.abs(dx) > ex || Math.abs(dz) > ez) bad.push(`MAP: ${[...new Set(l.map((q) => q.name))].join(', ')} at x ${at[0].toFixed(1)}, z ${at[1].toFixed(1)}; on the official map "${n}" is at x ${x}, z ${z}. Move it ${[Math.abs(dx) > ex ? `${Math.abs(dx).toFixed(1)} m to the ${dx > 0 ? 'left' : 'right'}` : '', Math.abs(dz) > ez ? `${Math.abs(dz).toFixed(1)} m to the ${dz > 0 ? 'back' : 'front'}` : ''].filter(Boolean).join(' and ')} (see refs/map-room.jpg)`)
  }
}
// the real boards: read in the photographs, set anew
if (fact('Real boards') && !/^none\b/i.test(fact('Real boards'))) for (const t of items('Real boards')) {
  const ids = [...t.matchAll(/\[(\d\d)\]/g)].map((m) => m[1])
  if (!ids.length) bad.push(`FACTS.md, Real boards: "${t}" needs the number of its photograph, like [26]`)
  else if (!T.some((q) => ids.includes(String(q.t.from)))) bad.push(`"${t}": read its words in refs/${ids[0]}.jpg and set it anew: "kit": "picture", "text": [headline, second language], "rows": [["A", "快富街", "Fife Street"], ...], "from": "${ids[0]}"   (a mural: "kit": "mosaic" with "art", also "from")`)
}
for (const q of T) if (q.t.rows !== undefined && !(Array.isArray(q.t.rows) && q.t.rows.length && q.t.rows.length <= 24)) bad.push(`${q.name}: "rows": 1 to 24 lines [badge or "", first language, second language]`)
// hanging signs: one board has two sides
{
  const signs = T.filter((q) => q.t.kit === 'sign' && q.t.hangs), say = (q) => [q.t.text].flat().join(' / ')
  for (const q of signs) {
    const b = q.t.back, ok = b === undefined || b === false || (b && typeof b === 'object' && [b.text ?? []].flat().some((s) => String(s).trim()))
    if (!ok) bad.push(`${q.name}: "back" is { "text": ["...", "..."], "arrow": "down" } or false`)
    if (b === undefined && q.t.both !== false && ['up', 'down'].includes(q.t.arrow)) bad.push(`${q.name} ("${say(q)}", arrow ${q.t.arrow}): who comes from the other side reads the same words there, and they are wrong for them. Write "back": { "text": [...], "arrow": ... } = what the other side of THIS sign says (front "To platforms", back "Exit"), or "back": false`)
  }
  // at stairs and escalators: "up" faces those who are about to go up, "down" those who are about to go down
  for (const q of signs) if (Math.abs(q.turn) !== 90) {
    const n = Math.round(Math.cos((q.turn * Math.PI) / 180)), sides = [['front', q.t.arrow, q.t.text, n], ...(q.t.both === false || q.t.back === false ? [] : [['back', q.t.back ? q.t.back.arrow : q.t.arrow, q.t.back ? q.t.back.text : q.t.text, -n]])]
    if (q.lv) for (const [side, arrow] of sides) if (arrow === 'down') bad.push(`${q.name}: its ${side} points down, but there is no floor below this one. Name the platform or line there with "left" or "right", or "back": false`)
    const f = flights.find((f) => Math.abs(f.x - q.x) < f.w / 2 + 2.5 && Math.abs((q.lv ? f.z1 : f.z0) - q.z) < 4)
    if (!f) continue
    const want = q.lv ? 'up' : 'down', to = q.lv ? f.d : -f.d
    for (const [side, arrow, text, m] of sides) if (arrow === want && m !== to) bad.push(`${q.name}: "${[text].flat().join(' / ')}" (${want}) is on the ${side}, and there only those read it who come off the ${f.kind}. Whoever wants to go ${want} stands on the other side: exchange front and back`)
  }
  // the two languages say the same
  for (const q of T.filter((q) => q.t.kit === 'sign')) for (const text of [q.t.text, q.t.back?.text]) {
    const s = [text ?? []].flat().join(' ')
    if (/escalator/i.test(s) && /升降機|電梯|电梯|直梯/.test(s) && !/扶手|自動|自动/.test(s)) bad.push(`${q.name}: "${s}" says lift in Chinese and escalator in English. Escalator = 扶手電梯, lift = 升降機`)
    if (/\b(lift|elevator)\b/i.test(s) && /扶手電梯|扶手电梯|自動梯/.test(s) && !/escalator/i.test(s)) bad.push(`${q.name}: "${s}" says escalator in Chinese and lift in English. Escalator = 扶手電梯, lift = 升降機`)
  }
  for (const [i, a] of signs.entries()) for (const c of signs.slice(i + 1)) {
    if (a.lv !== c.lv || Math.abs(Math.sin(((a.turn - c.turn) * Math.PI) / 180)) > 0.1) continue
    const s = Math.abs(a.turn) === 90, across = Math.abs(s ? a.z - c.z : a.x - c.x) - (a.own[0] + c.own[0]) / 2, along = Math.abs(s ? a.x - c.x : a.z - c.z)
    if (along < 3 && across < 0) bad.push(`${a.name} and ${c.name} hang behind each other (${along.toFixed(1)} m): that is ONE sign with two sides. Keep one: "${say(a)}" in front, "back": { "text": ${JSON.stringify([c.t.text].flat())} }`)
    else if (along < 0.6 && across < 1.5) bad.push(`${a.name} and ${c.name} hang side by side (${Math.max(0, across).toFixed(1)} m between them). Are they for people who come from two directions? Then it is ONE sign: "${say(a)}" in front, "${say(c)}" as its "back". Otherwise one wider board`)
  }
}
// as full as the real place: what was counted in the photographs is there too
{
  const have = (kind) => T.reduce((s, q) => s + (q.t.kit === 'shelf' ? shelfPlan(q.own, q.opts).things.reduce((m, [f]) => m + (sameKind(f, kind) ? pieces(f, kind) : 0), 0) : q.t.kit === 'papers' && /paper|menu|note|sheet|strip|poster/i.test(kind) ? q.t.text.length : sameKind(`${q.t.kit === 'small' ? q.t.what : ''} ${q.name}`, kind) ? q.t.holds ?? pieces(q.t.what ?? q.name, kind) : 0), 0) + (/people|guest|customer|visitor|passenger|person|staff|cook/i.test(kind) ? 999 : 0)
  const less = counted().flatMap((g) => g.things.map(([n, kind]) => ({ place: g.place, n, kind, got: have(kind) }))).filter((q) => q.got < Math.ceil(q.n * 0.7)).sort((a, b) => b.n - b.got - (a.n - a.got))
  if (less.length) bad.push(`TOO EMPTY, the photograph shows more: ${less.slice(0, 10).map((q) => `${q.place}: ${q.n} ${q.kind}, you have ${q.got}`).join(' | ')}. The quick way: "kit": "small" with "count" or "each", "kit": "shelf" with "fill", "rail", "papers"; they stand by themselves. Another word for the same thing? Use the same word in FACTS.md and in "name"`)
}
// what the real place never has, and what everybody knows it by (FACTS.md)
for (const q of T) { const no = never(q.t, q.lv); if (no) bad.push(`${q.name}: FACTS.md says that such a place never has "${no}". Take it out, or put there what the real place has`) }
if (fact('Unmistakable') && !T.some((q) => q.t.signature)) bad.push(`what makes this place unmistakable is missing: ${fact('Unmistakable').slice(0, 200)}. Build it (tiles, a huge name, an artwork in tiles: "kit": "mosaic"; walls in their real colour) and write "signature": true at that thing`)
const paving = (o, n) => {
  if (!o?.tones && !o?.tile) return {}
  const tile = o.tile ?? [0.6, 0.6], tones = o.tones ?? []
  if (!(Array.isArray(tile) && tile.length === 2 && tile.every((v) => v >= 0.1 && v <= 3)) || !Array.isArray(tones) || tones.length > 6 || !tones.every((c) => HEX.test(c))) { bad.push(`${n}: "tile": [0.6, 0.6] (0.1 to 3 m) and "tones": 2 to 6 colours like "#d9b98c"`); return {} }
  return { stones: { tile, tones: tones.map((c) => c.toLowerCase()), ...(HEX.test(o.joint ?? '') ? { joint: o.joint } : {}), ...(o.shift ? { shift: o.shift } : {}) } }
}, STONES = [paving(r.floor, 'floor'), paving(B?.floor, 'below.floor')]
for (const q of T) if (q.t.kit === 'marking' && (q.t.hangs || q.t.against || q.t.on)) bad.push(`${q.name}: a marking lies on the floor: only "at": [x, z]`)
// ---------------------------------------------------------------- can one walk, and from where does one see most?
const boxesOf = (lv) => T.filter((q) => q.lv === lv && q.t.kit !== 'train').flatMap((q) => {
    const b = box(q), up = baseOf(lv), must = /^no\b/i.test(q.t.reach ?? '') || tucks.test(q.name) || q.t.kit === 'platform doors' ? false : undefined
    return (q.blocks ?? [null]).map((k) => ({ ...b, ...(k ? { x0: q.x + k[0], x1: q.x + k[1], z0: q.z + k[2], z1: q.z + k[3] } : {}), y0: b.y0 - up, y1: b.y1 - up, name: q.name, must }))
  }),
  R = { x0: -W, x1: W, z0: -L, z1: L }, door = openings.find((o) => o.kind !== 'window'),
  start = !door || !num(door.at) ? [0, 0] : { back: [door.at, -L + 0.5], front: [door.at, L - 0.5], left: [-W + 0.5, door.at], right: [W - 0.5, door.at] }[door.wall] ?? [0, 0],
  shut = (list, name) => list.map((h) => ({ ...h, name, must: false, y0: 0, y1: 1.1 })),
  boxes = [boxesOf(0).concat(shut(holes, 'the opening for the stairs'))],
  go = ways(boxes[0], R, start, 0.02), gos = [go],
  at = (w, x, z) => w.free[Math.min(w.nz - 1, Math.max(0, Math.floor((z + L) / w.g))) * w.nx + Math.min(w.nx - 1, Math.max(0, Math.floor((x + W) / w.g)))] === 2
bad.push(...go.bad.map((f) => 'NOT WALKABLE: ' + f))
if (flights.length) {
  const under = flights.map((f) => ({ x0: f.x - f.w / 2 - SIDE, x1: f.x + f.w / 2 + SIDE, z0: Math.min(f.z0, f.z1), z1: Math.max(f.z0, f.z1) }))
  boxes.push(boxesOf(1).concat(shut(under, 'the stairs'), shut(pits, 'the pit')))
  gos.push(ways(boxes[1], R, [flights[0].x, flights[0].z1 + flights[0].d * 0.7], 0.02))
  bad.push(...gos[1].bad.map((f) => 'NOT WALKABLE, floor below: ' + f))
  for (const f of flights) for (const [w, z, where] of [[go, f.z0 - f.d * 0.7, 'upper'], [gos[1], f.z1 + f.d * 0.7, 'lower']]) if (!at(w, f.x, z)) bad.push(`NOT WALKABLE: nobody gets to the ${where} end of ${f.n} at x ${f.x}, z ${z.toFixed(1)}`)
}
// gates: every lane is open, and there is no way round them
for (const q of T.filter((q) => q.t.kit === 'gates')) {
  const w = gos[q.lv], side = Math.abs(q.turn) === 90, gaps = lanes(q.own[0]).gaps.map(([m]) => (side ? [q.x, q.z + m] : [q.x + m, q.z])), open = gaps.filter(([x, z]) => at(w, x, z)).length
  const deep = q.own[2] / 2, dir = side ? [1, 0] : [0, 1], shutLanes = gaps.filter(([x, z]) => [-deep - 0.9, -deep - 0.35, 0, deep + 0.35, deep + 0.9].some((d) => !at(w, x + dir[0] * d, z + dir[1] * d))),
    inWay = [...new Set(T.filter((o) => o !== q && o.lv === q.lv && !flat(o) && shutLanes.some(([x, z]) => { const b = box(o), m = 0.55; return b.y0 - baseOf(q.lv) < 1.8 && b.x0 < x + (side ? deep + 1.1 : m) && b.x1 > x - (side ? deep + 1.1 : m) && b.z0 < z + (side ? m : deep + 1.1) && b.z1 > z - (side ? m : deep + 1.1) })).map((o) => o.name))]
  if (shutLanes.length) bad.push(`NOT WALKABLE: ${shutLanes.length} of ${gaps.length} lanes of ${q.name} are blocked (at ${side ? 'z' : 'x'} ${shutLanes.map((g) => g[side ? 1 : 0].toFixed(1)).join(', ')})${inWay.length ? ' by ' + inWay.join(', ') : ''}. Keep 1.2 m free before and behind every lane: move that thing, or make the row shorter and the railing longer`)
  if (open && flights.length && !q.lv) {
    const wall = ways([...boxes[0], { ...box(q), name: q.name, must: false }], R, start, 0.02)
    if (flights.some((f) => at(wall, f.x, f.z0 - f.d * 0.7))) bad.push(`one can walk round ${q.name} to the stairs. Close the line from wall to wall, for example with "kit": "railing" on both sides (they may touch the gates), or make the row longer`)
  }
}
// a hall in which nothing stands looks unfinished
if (!r.open) for (const [lv, w] of gos.entries()) {
  if (4 * W * L < 60) continue
  const near = [...T.filter((q) => q.lv === lv && !flat(q)).map(box), ...(lv ? [] : holes), ...(lv ? flights.map((f) => ({ x0: f.x - f.w / 2, x1: f.x + f.w / 2, z0: Math.min(f.z0, f.z1), z1: Math.max(f.z0, f.z1) })) : [])]
  let n = 0, empty = 0, worst = { d: 0 }
  for (let j = 0; j < w.nz; j += 4) for (let i = 0; i < w.nx; i += 4) {
    if (w.free[j * w.nx + i] !== 2) continue
    const x = -W + (i + 0.5) * w.g, z = -L + (j + 0.5) * w.g, d = Math.min(99, ...near.map((b) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1))))
    n++; if (d > 3) empty++; if (d > worst.d) worst = { d, x, z }
  }
  if (n && empty / n > 0.15) bad.push(`EMPTY: on ${Math.round((100 * empty) / n)} % of the ${lv ? 'lower' : 'upper'} floor nothing stands or hangs within 3 m, most of all round x ${worst.x.toFixed(0)}, z ${worst.z.toFixed(0)}. Such a place has columns, hanging signs, benches, shops, machines, adverts: add them there, or make the room smaller. (Really an open field: "open": true)`)
}
if (r.when !== undefined && !['night', 'day'].includes(r.when)) bad.push('"when": "night" or "day"')
if (!r.when && /\b(at|by) night\b|\bnight(time)?\b|\bmidnight\b/i.test(r.style ?? '')) bad.push('"style" speaks of the night, but the pictures would be taken by day. "when": "night" (or "when": "day", if the day is meant)')
if (r.when === 'night' && r.lamps === 'evening') bad.push('"when": "night" with "lamps": "evening": nothing would give light. Leave "lamps" out')
if ((r.things ?? []).some((t) => ['gates', 'train', 'shop'].includes(t.kit)) && r.people === undefined) bad.push('NOBODY IS HERE: such a place lives by its visitors. "people": { "here": 8, "below": 10 } and once  npm run people -- stand 8     (0 = really nobody, or when the download fails)')
else if (r.people && (r.people.here || r.people.below) && !Object.keys(A.MODELS).some((k) => k.startsWith('person_stand_')) && !process.argv.includes('--check')) bad.push('"people": they are not made yet. Run once:  npm run people -- stand 8')
if (bad.length) {
  if (!r.things?.length) console.log(form)
  stop(`correct these in room.json:\n  ${[...new Set(bad)].join('\n  ')}`)
}
/** the best places for a camera on one floor */
const viewsOf = (lv, first) => {
  const w = gos[lv], up = baseOf(lv), free = []
  for (let j = 0; j < w.nz; j += 3) for (let i = 0; i < w.nx; i += 3) if (w.free[j * w.nx + i] === 2) free.push([-W + (i + 0.5) * w.g, -L + (j + 0.5) * w.g])
  const big = T.filter((q) => !flat(q) && q.lv === lv && q.t.kit !== 'mosaic'), mass = big.map((q) => Math.min(2.2, Math.cbrt(q.foot[0] * q.foot[1] * q.foot[2]))), deg = 180 / Math.PI, large = 4 * W * L > 150,
    // how much of the furniture stands before a camera here, not nearer than 0.9 m, and what blocks the view
    // how much of the picture is hidden behind tall things close by, 0 to 1
    tall = big.map(box).filter((b) => b.y1 - up > 1.5 && b.y0 - up < 1.4).concat(lv ? flights.map((f) => ({ x0: f.x - f.w / 2 - SIDE, x1: f.x + f.w / 2 + SIDE, z0: Math.min(f.z0, f.z1), z1: Math.max(f.z0, f.z1) })) : []),
    hidden = (p, a) => {
      let n = 0
      for (let k = -4; k <= 4; k++) {
        const t = a + (k * 7) / deg, dx = Math.sin(t) || 1e-6, dz = Math.cos(t) || 1e-6
        if (tall.some((b) => { const u = [(b.x0 - p[0]) / dx, (b.x1 - p[0]) / dx].sort((m, o) => m - o), v = [(b.z0 - p[1]) / dz, (b.z1 - p[1]) / dz].sort((m, o) => m - o), near = Math.max(u[0], v[0]); return near <= Math.min(u[1], v[1]) && near > 0 && near < (large ? 3.5 : 1.3) })) n++
      }
      return n / 9
    },
    worth = (p, look) => {
      const a = Math.atan2(look[0] - p[0], look[1] - p[1])
      let s = 0
      big.forEach((q, i) => {
        const dx = q.x - p[0], dz = q.z - p[1], d = Math.hypot(dx, dz), off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - a), Math.cos(Math.atan2(dx, dz) - a))) * deg, b = box(q), near = Math.hypot(Math.max(b.x0 - p[0], 0, p[0] - b.x1), Math.max(b.z0 - p[1], 0, p[1] - b.z1))
        if (off < 38) s += mass[i] * Math.min(1, d / 2.5) * (large ? Math.min(1, 9 / d) : 1)
        if (near < 0.45 + 0.35 * (b.y1 - up) && off < 80 && b.y1 - up > 0.8 && b.y0 - up < 1.6) s -= 3 * (1.3 - near)
      })
      return s - Math.abs(s) * Math.min(1, 1.6 * hidden(p, a))
    },
    aim = (p) => { let best = null; for (let k = 0; k < 16; k++) { const a = (k / 16) * 2 * Math.PI, look = [p[0] + 3 * Math.sin(a), p[1] + 3 * Math.cos(a)], s = worth(p, look); if (!best || s > best.s) best = { p, look, s } } return best },
    some = free.length > 1500 ? free.filter((_, i) => i % Math.ceil(free.length / 1500) === 0) : free,
    seen = some.map(aim).sort((a, b) => b.s - a.s),
    view = (name, q) => ({ name, pos: [+q.p[0].toFixed(2), +(up + 1.5).toFixed(2), +q.p[1].toFixed(2)], look: [+q.look[0].toFixed(2), +(up + (large ? 1.25 : 0.95)).toFixed(2), +q.look[1].toFixed(2)], fov: large ? 56 : 50 }),
    // the camera stays where it was, or one cannot compare two pictures
    was = (() => { try { const s = readFileSync('src/room.ts', 'utf8'), c = JSON.parse(s.match(/^\/\/ camera (.*)$/m)[1]); return !lv && !(r.things ?? []).some((t) => t.kit === 'gates') && c.size === JSON.stringify(r.size) && !first && worth([c.hero.pos[0], c.hero.pos[2]], [c.hero.look[0], c.hero.look[2]]) > seen[0].s * 0.8 && free.some((p) => Math.hypot(p[0] - c.hero.pos[0], p[1] - c.hero.pos[2]) < 0.2) ? c.hero : null } catch { return null } })(),
    hero = first ? { name: 'Room', fov: 50, ...first } : was ?? view(lv ? 'Floor below' : 'Room', seen[0]),
    // the views of room.json count too: the free cameras show something else
    given = Object.values(r.views ?? {}).filter((v) => (v.level === 'below' ? 1 : 0) === lv && Array.isArray(v.at) && Array.isArray(v.look)).map((v) => { const d = Math.hypot(v.look[0] - v.at[0], v.look[1] - v.at[1]) || 1; return { pos: [v.at[0], 0, v.at[1]], look: [v.at[0] + (3 * (v.look[0] - v.at[0])) / d, 0, v.at[1] + (3 * (v.look[1] - v.at[1])) / d] } }),
    apart = (list) => seen.map((q) => ({ ...q, s: q.s * Math.min(1, Math.min(...list.map((v) => Math.hypot(v.pos[0] - q.p[0], v.pos[2] - q.p[1]) + 1.2 * Math.hypot(...[0, 2].map((k, i) => (v.look[k] - v.pos[k]) / 3 - (q.look[i] - q.p[i]) / 3)))) / (large ? 9 : 3.2)) })).sort((a, b) => b.s - a.s)[0],
    other = view(lv ? 'Floor below, other side' : 'Other side', apart([hero, ...given])), side = view('From the side', apart([hero, other, ...given]))
  return { hero, other, side, middle: free.reduce((a, p) => (Math.hypot(...p) < Math.hypot(...a) ? p : a), free[0] ?? [0, 0]) }
}
const upper = viewsOf(0, r.camera ?? null), hero = upper.hero, low = B ? viewsOf(1) : null, f0 = flights[0],
  gate = T.find((q) => q.t.kit === 'gates' && !q.lv),
  views = {
    hero, other: upper.other, side: upper.side,
    ...(gate ? { gates: { name: 'Gates', pos: [+gate.x.toFixed(2), 1.5, 0], look: [+gate.x.toFixed(2), 0.9, +gate.z.toFixed(2)], fov: 56 } } : {}),
    ...(f0 ? { down: { name: 'Down', pos: [f0.x, 1.6, +(f0.z0 - f0.d * 1.1).toFixed(2)], look: [f0.x, +(-D * 0.6).toFixed(2), +(f0.z0 + f0.d * Math.abs(f0.z1 - f0.z0) * 0.75).toFixed(2)], fov: 60 } } : {}),
    ...(low ? { below: low.hero, belowother: low.other, up: { name: 'Up', pos: [f0.x, -D + 1.6, +(f0.z1 + f0.d * 3).toFixed(2)], look: [f0.x, -D * 0.35, +((f0.z0 + f0.z1) / 2).toFixed(2)], fov: 60 } } : {}),
  }
if (gate) {
  // from the side of the entrance, as far back as one can stand
  const side = Math.abs(gate.turn) === 90, s = side ? Math.sign(start[0] - gate.x) || 1 : Math.sign(start[1] - gate.z) || 1
  for (let d = 6; d > 1.5; d -= 0.5) { const p = side ? [gate.x + s * d, gate.z] : [gate.x, gate.z + s * d]; if (at(go, ...p) || d < 2.1) { views.gates.pos = [+p[0].toFixed(2), 1.5, +p[1].toFixed(2)]; break } }
}
// the gates are what one recognizes a station by: the first picture
if (gate && !r.camera) { const g = views.gates; views.gates = { ...views.hero, name: 'Hall' }; views.hero = { ...g, name: 'Room' } }
if (f0 && low && !at(gos[1], f0.x, f0.z1 + f0.d * 3)) delete views.up
/** how much of a picture (16:9) things close to the camera hide. Its lowest third does not count: a counter or table may begin there */
function hiddenBy(lv, p, look, fov, eye = 1.5, lookAt = 1.3) {
  const up = baseOf(lv), a = Math.atan2(look[0] - p[0], look[1] - p[1]), wide = Math.atan((Math.tan((fov * Math.PI) / 360) * 16) / 9), names = new Map(), N = 41,
    tall = T.filter((q) => q.lv === lv && !['mosaic', 'picture'].includes(q.t.kit)).map((q) => ({ ...box(q), n: q.name })).filter((b) => b.y1 - up > 0.9)
      .concat(lv ? flights.map((f) => ({ n: 'the ' + f.kind, x0: f.x - f.w / 2 - SIDE, x1: f.x + f.w / 2 + SIDE, z0: Math.min(f.z0, f.z1), z1: Math.max(f.z0, f.z1), f })) : [])
      .concat([{ n: 'the left wall', x0: -W - 1, x1: -W, z0: -L, z1: L }, { n: 'the right wall', x0: W, x1: W + 1, z0: -L, z1: L }, { n: 'the back wall', x0: -W, x1: W, z0: -L - 1, z1: -L }, { n: 'the front wall', x0: -W, x1: W, z0: L, z1: L + 1 }])
  const high = Math.tan((fov * Math.PI) / 360), pitch = Math.atan2(lookAt - eye, Math.hypot(look[0] - p[0], look[1] - p[1])), ROWS = 9
  let n = 0
  for (let k = 0; k < N; k++) for (let j = 0; j < ROWS; j++) {
    const rise = Math.tan(pitch + Math.atan(high * (1 - (j / (ROWS - 1)) * 1.33)))
    const s = (k / (N - 1)) * 2 - 1, t = a + Math.atan(s * Math.tan(wide)), dx = Math.sin(t) || 1e-6, dz = Math.cos(t) || 1e-6
    let hit = null
    for (const b of tall) { const u = [(b.x0 - p[0]) / dx, (b.x1 - p[0]) / dx].sort((m, o) => m - o), w = [(b.z0 - p[1]) / dz, (b.z1 - p[1]) / dz].sort((m, o) => m - o)
      let near = Math.max(u[0], w[0], 0)
      // stairs are low at their foot: only where they are higher than the eyes they hide something
      if (b.f) while (near < Math.min(u[1], w[1]) && D * (1 - Math.abs(p[1] + dz * near - b.f.z0) / Math.abs(b.f.z1 - b.f.z0)) < 1.7) near += 0.1
      // does the ray pass above or below it?
      if (b.y1 !== undefined) { const y = up + eye + rise * near; if (y > b.y1 || y < b.y0) continue }
      if (near <= Math.min(u[1], w[1]) && Math.min(u[1], w[1]) > 0 && near < (4 * W * L > 150 ? 2.5 : 1) && (!hit || near < hit.near)) hit = { near, n: b.n } }
    if (hit) { n++; names.set(hit.n, (names.get(hit.n) ?? 0) + 1) }
  }
  return { part: n / N / ROWS, names: [...names].sort((x, y) => y[1] - x[1]).slice(0, 2).map(([m]) => m) }
}
for (const p of r.photos ?? []) if (!existsSync(`refs/${p.photo}.jpg`) || ![p.at, p.look].every((q) => Array.isArray(q) && q.length === 2 && q.every(num))) stop(`photos: needs "photo": "24" (refs/24.jpg), "at": [x, z] and "look": [x, z]: ${JSON.stringify(p)}`)
const covered = []
for (const [k, v] of Object.entries(r.views ?? {})) {
  const lv = v.level === 'below' && B, up = lv ? -D : 0, was = views[k] ?? views.hero
  if (![v.at, v.look].every((q) => Array.isArray(q) && q.length === 2 && q.every(num))) { stop(`views "${k}": needs "at": [x, z] and "look": [x, z]`) }
  if (Math.abs(v.at[0]) > W - 0.15 || Math.abs(v.at[1]) > L - 0.15) stop(`views "${k}": the camera stands outside of the room`)
  const inside = T.find((q) => !!q.lv === !!lv && q.t.kit !== 'mosaic' && (([b, h]) => v.at[0] > b.x0 && v.at[0] < b.x1 && v.at[1] > b.z0 && v.at[1] < b.z1 && b.y0 - h < (v.eye ?? 1.5) && b.y1 - h > (v.eye ?? 1.5))([box(q), up]))
  if (inside) stop(`views "${k}": the camera stands inside of ${inside.name}`)
  const own0 = v.photo !== undefined && !existsSync(`refs/${v.photo}.jpg`) && `views "${k}": refs/${v.photo}.jpg does not exist ("photo": "22")`
  if (own0) stop(own0)
  // is the picture hidden behind something close by?
  const lens = Math.min(80, v.fov ?? 60), cover = hiddenBy(lv ? 1 : 0, v.at, v.look, lens, v.eye, v.lookAt)
  if (cover.part > 0.3) {
    let best = null
    for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) { const p = [+(v.at[0] + i * 0.5).toFixed(1), +(v.at[1] + j * 0.5).toFixed(1)], far = Math.hypot(i, j) * 0.5; if (!at(gos[lv ? 1 : 0], ...p) || (best && far >= best.far)) continue; if (hiddenBy(lv ? 1 : 0, p, v.look, lens, v.eye, v.lookAt).part < 0.12) best = { p, far } }
    covered.push(`views "${k}": ${Math.round(cover.part * 100)} % of the picture is hidden behind ${cover.names.join(', ')} close to the camera. ${best ? `Free is "at": [${best.p.join(', ')}] with the same "look"` : 'Stand somewhere else, or look another way'}`)
  }
  const own = { name: was.name, pos: [v.at[0], +(up + (v.eye ?? 1.5)).toFixed(2), v.at[1]], look: [v.look[0], +(up + (v.lookAt ?? 1.3)).toFixed(2), v.look[1]], fov: Math.min(80, v.fov ?? 60) }
  views[k] = own
  if (k === 'hero') Object.assign(hero, own)
}
if (covered.length) stop(`correct these in room.json:\n  ${covered.join('\n  ')}`)
if (process.argv.includes('--check')) { record('roomcheck', true); console.log(`PASS  ${T.length} things, one walks over ${gos.map((g) => g.reached.toFixed(1)).join(' + ')} m2. Camera at ${hero.pos.join(', ')}`); process.exit(0) }
// ---------------------------------------------------------------- write
// the view out of the windows: a panorama photograph, fetched once
const outside = r.outside === false || !openings.some((o) => o.kind !== 'door') ? null : r.outside ?? 'suburban_garden'
if (outside && !readAssets().SKIES?.[outside]) {
  const p = spawnSync(process.execPath, ['scripts/add.mjs', 'sky', outside], { encoding: 'utf8' })
  if (p.status) stop(`the view "${outside}" was not found. npm run find -- sky "garden", then "outside": "<id>"  (or false)`)
}
const lamp = r.downlights === false ? 0 : num(r.downlights) ? r.downlights : r.things.some((t) => t.hangs) ? 0.7 : 1, // a lamp that hangs over the table is the main light
  win = openings.find((o) => o.kind !== 'door'),
  sun = win ? { path: [r.when === 'night' ? [300, -5] : [{ back: 28, front: 208, left: 298, right: 118 }[win.wall] % 360, r.sunHeight ?? 34], [300, -5]], evening: true, strength: 5, sky: 4, ...(r.lamps === 'evening' ? { lamps: false } : {}) } : null,
  wallCol = Object.fromEntries(sides.map((s) => [s, col(r.walls?.[s], col(r.walls, '#eeebe4'))])),
  plan = { x: W, z: L, h: H, floor: col(r.floor, '#b08a5e'), ...STONES[0], ceiling: col(r.ceiling, '#f7f6f3'), ...(r.ceiling?.slats ? { slats: true } : {}), trim: HEX.test(r.trim ?? '') ? r.trim : '#f3f2ee', outside, walls: wallCol, openings, downlights: lamp, ...(r.lights === 'strips' ? { strips: true } : {}),
    ...(B ? { levels: { depth: D, h: lowH, flights: flights.map(({ d, n, map: _map, ...f }) => f), holes, pits }, below: { floor: col(B.floor, '#8d8a86'), ...STONES[1], ceiling: col(B.ceiling, '#dfe0df'), ...(B.ceiling?.slats ? { slats: true } : {}), walls: Object.fromEntries(sides.map((s) => [s, col(B.walls?.[s], col(B.walls, '#e4e2dc'))])), pit: col(B.pit, '#6b6966') } } : {}) }
const js = (v) => JSON.stringify(v).replace(/"(\w+)":/g, '$1: ')
writeFileSync('src/room.ts', `// Written by npm run room from room.json. Do not edit: change room.json.
// camera ${JSON.stringify({ size: JSON.stringify(r.size), hero })}
import type { RoomPlan } from './engine/shell'
export const PLAN: RoomPlan = ${js(plan)}
export const SUN: { path: [number, number][]; strength?: number; sky?: number; evening?: boolean; lamps?: boolean } | null = ${js(sun)}
export const CAMERAS: { middle: [number, number]; below: [number, number]; views: Record<string, { name: string; pos: [number, number, number]; look: [number, number, number]; fov?: number }> } = ${js({ middle: upper.middle, below: low?.middle ?? [0, 0], views })}
`)
record('cameras', true, { views })
const old = readFileSync('src/layout.ts', 'utf8'), f3 = (v) => +v.toFixed(3)
// people: beside what one waits for or uses, the others in small groups, never in the way
const crowd = [], folk = Object.keys(A.MODELS).filter((k) => k.startsWith('person_stand_')), asked = r.people ?? null
if (asked && (asked.here || asked.below) && folk.length) for (const lv of B ? [0, 1] : [0]) {
  const w = gos[lv], up = baseOf(lv), want = Math.min(24, (lv ? asked.below : asked.here) ?? 0), eyes = Object.values(views).filter((v) => Math.abs(v.pos[1] - up - 1.5) < 0.4), got = [], spots = []
  const clear = (x, z, away) => {
      // a circle of floor on which one can walk; away = the direction of the thing the person stands at, there nothing needs to be free
      for (let k = 0; k < 12; k++) { const a = (k / 12) * 2 * Math.PI, dx = Math.sin(a), dz = Math.cos(a); if (away !== undefined && Math.cos(a - away) > 0.1) continue; if (!at(w, x + dx * 0.95, z + dz * 0.95) || !at(w, x + dx * 0.5, z + dz * 0.5)) return false }
      return at(w, x, z) && !got.some((g) => Math.hypot(g.x - x, g.z - z) < 0.62) && !eyes.some((v) => { const dx = x - v.pos[0], dz = z - v.pos[2], d = Math.hypot(dx, dz), a = Math.atan2(v.look[0] - v.pos[0], v.look[2] - v.pos[2]); return d < 1.2 || (d < 3.6 && Math.cos(Math.atan2(dx, dz) - a) > 0.5) })
        && !flights.some((f) => Math.abs(x - f.x) < f.w / 2 + 0.5 && Math.min(Math.abs(z - f.z0), Math.abs(z - f.z1)) < 2.2) && !T.some((g) => g.t.kit === 'gates' && g.lv === lv && over({ x0: x, x1: x, z0: z, z1: z }, { x0: g.x - g.foot[0] / 2 - 2, x1: g.x + g.foot[0] / 2 + 2, z0: g.z - g.foot[2] / 2 - 2, z1: g.z + g.foot[2] / 2 + 2 }, -0.01))
    }, dice = (() => { let s = 7 + lv * 13; return () => (s = (s * 16807) % 2147483647) / 2147483647 })()
  for (const q of T.filter((q) => q.lv === lv && q.blocks !== undefined)) {
    const a = (q.turn * Math.PI) / 180, nx = Math.sin(a), nz = Math.cos(a), ux = Math.cos(a), uz = -Math.sin(a), stand = (u, d, face) => spots.push({ x: q.x + ux * u + nx * (q.own[2] / 2 + d), z: q.z + uz * u + nz * (q.own[2] / 2 + d), ry: a + Math.PI + face, away: a + Math.PI })
    if (q.t.kit === 'platform doors') for (const u of q.opts.at) for (const e of [-1, 1]) stand(u + e * 1.15, 0.95, e * -0.25)
    if (q.t.kit === 'machines') for (let i = 0; i < (q.t.count ?? 3); i += 2) stand(-q.own[0] / 2 + (q.own[0] / (q.t.count ?? 3)) * (i + 0.5), 0.55, 0)
    if ((q.t.kit === 'shop' && !q.t.closed) || q.t.kit === 'booth') { stand(-0.3, 0.6, 0.15); stand(q.own[0] * 0.3, 0.75, -0.3) }
  }
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(dice() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]] }
  for (const s of spots) if (got.length < want * 0.65 && clear(s.x, s.z, s.away)) got.push(s)
  // the others talk in pairs
  for (let k = 0; k < 4000 && got.length < want; k++) {
    const x = (dice() * 2 - 1) * (W - 1), z = (dice() * 2 - 1) * (L - 1), a = dice() * 2 * Math.PI
    if (!clear(x, z)) continue
    if (got.some((g) => Math.hypot(g.x - x, g.z - z) < 2.2)) continue
    const o = { x: x + Math.sin(a) * 0.85, z: z + Math.cos(a) * 0.85 }
    got.push({ x, z, ry: a })
    if (got.length < want && clear(o.x, o.z, a + Math.PI)) got.push({ ...o, ry: a + Math.PI })
  }
  for (const g of got) crowd.push({ ...g, y: up })
}
const visitors = crowd.map((g, i) => { const id = folk[(i * 5 + 2) % folk.length] ?? folk[i % folk.length], s = modelSize(A.MODELS[id].file); return { name: 'visitor', x: +g.x.toFixed(3), z: +g.z.toFixed(3), y: g.y, ry: +(Math.atan2(Math.sin(g.ry), Math.cos(g.ry))).toFixed(3), size: s.map((v) => +v.toFixed(3)), ready: true, model: id, blocks: [[-0.22, 0.22, -0.22, 0.22]], walkTo: false } })
// one thing may consist of several pieces, and some of them move
const secs = (l, v, a) => { const t = Math.min(v / a, Math.sqrt(l / a)); return 2 * t + Math.max(0, l - a * t * t) / (a * t) }, names = {}, rows = T.flatMap((q) => {
  const rad = (q.turn * Math.PI) / 180, moves = q.t.kit === 'train' || q.t.kit === 'platform doors' || q.t.moves
  names[q.name] = (names[q.name] ?? 0) + 1
  const name = moves && names[q.name] > 1 ? `${q.name} ${names[q.name]}` : q.name,
    row = { name, x: f3(q.x), z: f3(q.z), y: f3(q.y), ry: f3(rad), size: q.own.map(f3), ready: !!q.t.model, ...(q.t.model ? { model: q.t.model } : {}), ...(q.t.shape || name !== q.name ? { shape: q.t.shape ?? q.name } : {}), ...(q.t.kit ? { kit: q.t.kit, opts: q.opts } : {}), ...(q.blocks ? { blocks: q.blocks.map((b) => b.map(f3)) } : {}), ...(/^no\b/i.test(q.t.reach ?? '') || tucks.test(q.name) || q.t.kit === 'platform doors' ? { walkTo: false } : {}), ...(q.t.hangs ? { floats: 'hangs from the ceiling' } : {}) }
  if (q.t.moves?.slide) MOVING.push({ name, kind: 'slide', by: q.t.moves.slide, speed: 0.6, accel: 0.9, trigger: 'near', radius: 2.4, hold: 1.5, ...(q.t.moves.when && q.t.moves.when !== 'near' ? { with: q.t.moves.when } : {}) })
  if (q.t.moves?.spin) MOVING.push({ name, kind: 'spin', rpm: q.t.moves.spin })
  if (!PARTS[q.t.kit]) return [row]
  const train = q.t.kit === 'train', s = -Math.sin(rad), leaf = train ? LEAF - 0.03 : 0.72, host = train ? name : q.t.with
  if (train) {
    const to = MOVING.filter((m) => m.kind === 'drive').length % 2 ? -1 : 1, far = L + q.own[0] / 2 + 3, way = far + to * q.z, stay = q.t.stay ?? 16, first = MOVING.some((m) => m.kind === 'drive') ? 28 : 5, on = secs(way, 11, 1.1)
    MOVING.push({ name, kind: 'drive', keeps: true, path: [[f3(q.x), -to * far], [f3(q.x), to * far]], speed: 11, accel: 1.1, every: Math.max(q.t.every ?? 55, Math.ceil(on + stay + secs(2 * far - way, 11, 1.1)) + 4), first, stops: [{ at: f3(way), seconds: stay }], photo: f3(on + stay / 2) })
  }
  return PARTS[q.t.kit].map((part, i) => {
    if (i) MOVING.push({ name: `${name} leaves ${part}`, kind: 'slide', by: [0, 0, f3(s * leaf * (part === 'a' ? 1 : -1))], speed: 0.6, accel: 0.8, trigger: 'near', with: host, ...(train ? { rides: name } : {}), photo: 1 })
    return { ...row, name: i ? `${name} leaves ${part}` : name, part, ...(i ? { through: true, walkTo: false } : {}) }
  })
})
writeFileSync('src/layout.ts', old.slice(0, old.indexOf('export const LAYOUT')) + `// Written by npm run room from room.json. Do not edit: change room.json.\nexport const LAYOUT: Place[] = [\n${rows.concat(visitors).map((q) => `  ${JSON.stringify(q)},`).join('\n')}\n]\n`)
if (existsSync('src/moves.ts')) { const m = readFileSync('src/moves.ts', 'utf8'); if (MOVING.length || /Written by npm run room/.test(m)) writeFileSync('src/moves.ts', m.slice(0, m.indexOf('export const MOVES')).replace(/\/\/ Written by npm run room.*\n/, '') + `// Written by npm run room from room.json. Do not edit: change room.json.\nexport const MOVES: Move[] = [\n${MOVING.map((q) => `  ${JSON.stringify(q)},`).join('\n')}\n]\n`) }
if (/SAMPLE START/.test(readFileSync('src/scene.ts', 'utf8'))) {
  writeFileSync('src/scene.ts', readFileSync('scripts/start-scene.txt', 'utf8'))
  writeFileSync('src/config.ts', readFileSync('scripts/start-config.txt', 'utf8'))
}
const models = T.filter((q) => q.t.model).length, kits = T.filter((q) => q.t.kit).length
console.log(`Room written: ${T.length} things, ${models} of them finished models${kits ? `, ${kits} ready kits` : ''}${visitors.length ? `, ${visitors.length} visitors` : ''}. One walks over ${gos.map((g) => g.reached.toFixed(1)).join(' + ')} m2.`)
const run = (...a) => { const p = spawnSync(process.execPath, a, { encoding: 'utf8' }); return { ok: !p.status, text: (p.stdout + p.stderr).split('\n').filter((l) => l.trim() && !/Permissions-Policy|DEP0190|trace-deprecation/.test(l)) } }
// the photographs and scans every project starts with (npm run assets): without them the page never opens
if (!existsSync('public/photo') || !existsSync('public/tex')) { const a = run('scripts/fetch-assets.mjs'); if (!a.ok) stop('npm run assets:\n' + a.text.slice(-8).join('\n')) }
const m = run('scripts/materials.mjs')
if (!m.ok) stop('materials:\n' + m.text.slice(-12).join('\n'))
for (const l of m.text.filter((l) => /^(NOTE|FAIL)|->/.test(l))) console.log(l.slice(0, 170))
const p = run('scripts/try.mjs', '01')
if (!p.ok) stop('the picture:\n' + p.text.slice(-14).join('\n'))
record('room', true, { digest: createHash('sha256').update(readFileSync('room.json')).update(rough).digest('hex'), things: T.length, models, drawn: T.length - models - kits })
console.log(p.text.slice(-3).join('\n') + '\nOPEN shots/01-hero-day.png. Another material for a surface: OPEN downloads/materials.jpg, npm run materials -- --pick 3=B')
