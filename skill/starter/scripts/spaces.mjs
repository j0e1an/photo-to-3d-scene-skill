// How much space belongs between two things?
// npm run space                       measures the plan (panel.json): every thing to its neighbours and to the walls
// npm run space -- sofa "coffee table"   the usual distances of these things, from the table below
// The plan is refused when a distance of the table is wrong (npm run panel, npm run plan, npm run judge). A distance of your own: "gap": [["counter", 0.9, 1.4]] in panel.json
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const BASIN = /wash ?basin(?! ?(tap|mixer|faucet))|vanity|\bsink\b(?! ?(tap|mixer))/,
  TABLE = /\btable\b(?! ?(lamp|cloth|ware|top))|\bdesk\b(?! ?(lamp|chair))/,
  TOILET = /toilet(?! ?(paper|roll|brush|door|sign))/,
  FITTED = /vanity|wash ?basin cabinet|kitchen (unit|cabinet|counter)|base (unit|cabinet)|work ?top|built-in|fitted/,
  TUB = /bath ?tub/,
  DOOR = /\bdoor\b(?! ?(handle|knob|mat|frame|bell|closer|stop))/,
  SHELF = /(book|shop|store|super ?market)? ?shel(f|ves)\b|gondola|\brack\b/
/** [from, to, how, least, most, why]   metres, from edge to edge
 *  beside: over the floor, to the nearest one    above: from the top of the second to the foot of the first    rows: between things of the same kind that face each other */
export const SPACES = [
  [/mirror(?! ?(lamp|light|ball))/, BASIN, 'above', 0.03, 0.45, 'the mirror begins just over the tap, or the face is not in it'],
  [/wall lamp|mirror (lamp|light)/, /mirror(?! ?(lamp|light|ball))/, 'above', -0.05, 0.4, 'it lights the face before the mirror'],
  [/hood/, /\bstove\b|\bhob\b|cooker(?! hood)|cook ?top/, 'above', 0.55, 0.9, 'lower it burns, higher it catches no steam'],
  [/wall cabinet|wall unit|upper cabinet/, /work ?top|counter|kitchen unit|base (unit|cabinet)/, 'above', 0.4, 0.75, 'one works under it'],
  [/pendant|hanging lamp|chandelier/, TABLE, 'above', 0.5, 1.3, 'it lights the table and nobody hits it with the head'],
  [/picture|painting|poster/, /sofa|couch/, 'above', 0.08, 0.6, 'it belongs to the sofa, and no head touches it'],
  [/grab bar/, TUB, 'above', 0.05, 0.75, 'the hand of somebody in the tub reaches it'],
  [/coffee table|low table/, /sofa|couch/, 'beside', 0.22, 0.6, 'legs fit between, and the cup is in reach'],
  [/television|\btv\b(?! ?(stand|cabinet|unit))/, /sofa|couch/, 'beside', 1.3, 5, 'eyes need this distance'],
  [/night ?stand|bedside table/, /\bbed\b/, 'beside', 0, 0.25, 'one reaches it lying'],
  [/wardrobe|chest of drawers|dresser/, /\bbed\b/, 'beside', 0.55, 99, 'one stands before it with an open door'],
  [/kitchen island|\bisland\b/, /kitchen (unit|counter|cabinet)|work ?top|\bstove\b|fridge|\bsink\b(?! ?tap)/, 'beside', 0.85, 1.6, 'one works between them and opens the oven'],
  [/bar stool|counter stool/, /bar counter|\bbar\b$|counter(?! ?(stool|top))|island/, 'beside', 0, 0.8, 'one sits on it at the counter'],
  [/(office|desk|dining|kitchen) chair/, TABLE, 'beside', 0, 1, 'one sits on it at the table'],
  [/toilet (paper|roll)|paper holder/, TOILET, 'beside', 0, 0.7, 'one reaches it sitting'],
  [TOILET, BASIN, 'beside', 0.18, 99, 'elbows and knees need it'],
  [TOILET, TUB, 'beside', 0.18, 99, 'elbows and knees need it'],
  [/towel (bar|rail|ring|holder)|hand dryer|soap dispenser/, BASIN, 'beside', 0, 1.6, 'wet hands do not walk through the room'],
  [/light switch/, DOOR, 'beside', 0, 0.45, 'the hand finds it when one comes in'],
  [/door ?mat/, DOOR, 'beside', 0, 0.4, 'one wipes the shoes there'],
  [/\bstove\b|\bhob\b/, /kitchen sink/, 'beside', 0.25, 3, 'a pot stands between them'],
  [SHELF, SHELF, 'rows', 0.8, 99, 'two people pass each other in the aisle; 1.2 to 1.5 in a shop'],
  [/\bpew/, /\bpew/, 'rows', 0.28, 0.8, 'knees fit between, and one can walk in'],
  [/bench|vending machine|kiosk|column|pillar/, /platform edge/, 'beside', 0.8, 99, 'people walk between it and the train'],
  [/\bcar\b(?! ?park)|parked car/, /\bcar\b(?! ?park)|parked car/, 'rows', 0.45, 99, 'its door can be opened'],
]
const cm = (v) => `${Math.round(v * 100)} cm`,
  low = (t) => t.name.toLowerCase(),
  top = (t) => t.at[1] + t.size[1],
  lo = (t, a) => t.at[a] - t.size[a] / 2,
  hi = (t, a) => t.at[a] + t.size[a] / 2,
  apart = (t, u, a) => Math.max(lo(t, a) - hi(u, a), lo(u, a) - hi(t, a)),
  gap = (t, u) => Math.hypot(Math.max(0, apart(t, u, 0)), Math.max(0, apart(t, u, 2))),
  range = (a, b) => (b >= 99 ? `at least ${cm(a)}` : a <= 0 ? `at most ${cm(b)}` : `${cm(a)} to ${cm(b)}`)

export function spaces(things, room) {
  const T = things.filter((t) => t.size && t.at),
    out = [],
    say = (t, text) => out.push({ thing: t.name, kind: 'wrong distance', text })
  for (const [from, to, how, a, b, why] of SPACES)
    for (const t of T.filter((q) => from.test(low(q)))) {
      let list = T.filter((u) => u !== t && to.test(low(u)))
      if (how === 'above') list = list.filter((u) => apart(t, u, 0) < 0 && apart(t, u, 2) < 0.12 || (apart(t, u, 2) < 0 && apart(t, u, 0) < 0.12))
      if (how === 'rows') {
        // each pair once; they face each other when they lie side by side along their long direction
        const l = t.size[0] > t.size[2] ? 0 : 2
        list = list.filter((u) => T.indexOf(u) > T.indexOf(t) && -apart(t, u, l) > 0.3 * Math.min(t.size[l], u.size[l]) && t.at[1] < 0.4 && u.at[1] < 0.4 && apart(t, u, 2 - l) > 0.06)
      }
      const measure = (u) => (how === 'above' ? t.at[1] - top(u) : how === 'rows' ? apart(t, u, t.size[0] > t.size[2] ? 2 : 0) : gap(t, u)),
        u = list.sort((p, q) => Math.abs(measure(p)) - Math.abs(measure(q)))[0]
      if (!u) continue
      const v = measure(u)
      if (v < a - 0.005 || v > b + 0.005) say(t, `${cm(v)} ${how === 'above' ? 'above' : 'from'} "${u.name}"; right is ${range(a, b)}: ${why}`)
    }
  // the plan's own distances
  for (const t of T)
    for (const [name, a, b] of Array.isArray(t.gap) ? t.gap : []) {
      const u = T.find((q) => low(q) === String(name).toLowerCase())
      if (!u) say(t, `"gap" names "${name}", which is not in the plan`)
      else if (gap(t, u) < a - 0.005 || gap(t, u) > (b ?? 99) + 0.005) say(t, `${cm(gap(t, u))} from "${u.name}"; the plan itself says ${range(a, b ?? 99)}`)
    }
  // a gap beside fitted furniture is closed, or somebody or something uses it
  if (room?.x && room?.z)
    for (const t of T.filter((q) => FITTED.test(low(q)) && q.at[1] < 0.4)) {
      const l = t.size[0] >= t.size[2] ? 0 : 2,
        n = 2 - l,
        R = [room.x, , room.z],
        same = T.filter((u) => u !== t && u.at[1] < 0.4 && u.size[1] > 0.3 && !DOOR.test(low(u)) && !/curtain/.test(low(u)) && apart(t, u, n) < -0.1)
      if (Math.min(lo(t, n) - R[n][0], R[n][1] - hi(t, n)) > 0.3) continue // free in the room: an island
      for (const s of [-1, 1]) {
        const next = same.filter((u) => (s < 0 ? hi(u, l) <= lo(t, l) + 0.02 : lo(u, l) >= hi(t, l) - 0.02)).sort((p, q) => apart(t, p, l) - apart(t, q, l))[0],
          v = next ? apart(t, next, l) : s < 0 ? lo(t, l) - R[l][0] : R[l][1] - hi(t, l)
        // does a door open into the gap?
        const e = s < 0 ? [lo(t, l) - v, lo(t, l)] : [hi(t, l), hi(t, l) + v],
          way = T.some((u) => DOOR.test(low(u)) && Math.min(hi(u, l), e[1]) - Math.max(lo(u, l), e[0]) > 0.2 && apart(t, u, n) < 0.3)
        if (v > 0.04 && v < 0.75 && !way) say(t, `a useless gap of ${cm(v)} between it and ${next ? `"${next.name}"` : 'the wall'}: too wide for a joint, too narrow to stand in, and nothing is in it. Make it longer until it touches, or put into the gap what really stands there`)
      }
    }
  return out
}

/** every thing with its walls and its nearest neighbours, for reading */
export function measured(things, room) {
  return things.map((t) => {
    const near = things.filter((u) => u !== t).map((u) => ({ u, v: gap(t, u), up: Math.max(t.at[1] - top(u), u.at[1] - top(t)) })).filter((q) => q.v < 2.5).sort((p, q) => p.v + Math.max(0, p.up) - q.v - Math.max(0, q.up)).slice(0, 4),
      walls = room?.x && room?.z ? [['left', lo(t, 0) - room.x[0]], ['right', room.x[1] - hi(t, 0)], ['front', lo(t, 2) - room.z[0]], ['behind', room.z[1] - hi(t, 2)]].map(([n, v]) => `${n} ${cm(v)}`).join(', ') : ''
    return `${t.name}\n    walls: ${walls}\n${near.map(({ u, v, up }) => `    ${u.name}: ${v < 0.005 ? 'touches or overlaps seen from above' : cm(v)}${up > 0.005 ? `, ${cm(up)} ${t.at[1] > u.at[1] ? 'above it' : 'below it'}` : ''}`).join('\n')}`
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const words = process.argv.slice(2)
  if (words.length) {
    const rows = SPACES.filter(([a, b]) => words.some((w) => a.test(w.toLowerCase()) || b.test(w.toLowerCase())))
    const name = (re) => re.source.replace(/\(\?!.*?\)\)?|\\b|\?|\$|\\/g, '').replace(/[()]/g, '').split('|').slice(0, 3).join(' / ')
    for (const [a, b, how, x, y, why] of rows) console.log(`${name(a)}  ${how === 'above' ? 'above' : how === 'rows' ? 'facing' : 'to'}  ${name(b)}:  ${range(x, y)}   (${why})`)
    if (!rows.length) console.log('Not in the table. Measure it in the photograph beside something of known size, and write it into panel.json: "gap": [["<other thing>", least, most]]')
    console.log('Always: a person walks through 60 cm at least, 90 is comfortable, two people need 120; 75 to 90 cm behind a chair somebody gets up from.')
  } else if (existsSync('panel.json')) {
    const p = JSON.parse(readFileSync('panel.json', 'utf8'))
    console.log(measured(p.things, p.room).join('\n'))
    const bad = spaces(p.things, p.room)
    console.log(bad.length ? '\nWRONG:\n' + bad.map((f) => `  ${f.thing}: ${f.text}`).join('\n') : '\nNo distance of the table is wrong. Read the list yourself: would you leave exactly this much space there? Is a gap neither closed nor useful?')
  } else console.log('No panel.json yet. Usual distances:  npm run space -- sofa "coffee table"')
}
