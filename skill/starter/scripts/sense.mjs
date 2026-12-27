// Does the room make sense to somebody who USES it? Puts a person in front of things: does the face meet the mirror, does the tap reach the basin, can the door be opened?
// Used by npm run panel (before the user approves), npm run plan and npm run judge. Pure arithmetic with places and sizes; it does not know how a thing looks.
const has = (re) => (t) => re.test(t.name.toLowerCase())
const KIND = {
  basin: has(/wash ?basin(?! ?(tap|mixer|faucet))|\bsink\b(?! ?(tap|mixer))|vanity/),
  tap: has(/(?<!shower )\b(tap|faucet)\b|basin mixer/),
  mirror: has(/mirror(?! ?(lamp|light|ball))/),
  wallLamp: has(/wall lamp|mirror (lamp|light)|sconce/),
  shower: has(/\bshower\b(?! ?(curtain|tray|pan|door|screen|bench|mirror|gel))/),
  tray: has(/bath ?tub|shower (tray|pan)|wet area/),
  showerCurtain: has(/shower curtain/),
  curtain: has(/(?<!shower )(curtain|drape|blind)/),
  window: has(/\bwindow\b(?! ?(sill|handle|seat))/),
  door: has(/\bdoor\b(?! ?(handle|knob|mat|frame|bell|closer|stop))/),
  toilet: has(/toilet(?! ?(paper|roll|brush|door|sign))/),
  paper: has(/toilet (paper|roll)|paper holder/),
  hood: has(/(range|cooker|extractor) hood|\bhood\b/),
  stove: has(/\bstove\b|\bhob\b|cooker(?! hood)|cook ?top/),
  table: has(/\btable\b(?! ?(lamp|cloth|ware|top))|\bdesk\b(?! ?(lamp|chair))/),
  counter: has(/bar counter|\bbar\b$|counter(?! ?(stool|top))/),
  stool: has(/bar stool|counter stool/),
  workChair: has(/(office|desk|dining|kitchen) chair/),
  pendant: has(/pendant|hanging lamp|chandelier/),
  tv: has(/television|\btv\b(?! ?(stand|cabinet|unit))/),
  sofa: has(/sofa|couch/),
  opened: has(/cabinet|cupboard|wardrobe|dresser|fridge|refrigerator|oven|dish ?washer|washing machine|vending|locker|\batm\b|ticket machine|book ?shel/),
}
/** [what, from, to, which edge: foot or top, why] heights above the floor at which a hand or an eye needs it */
const REACH = [
  [/door (handle|knob)/, 0.8, 1.2, 'foot', 'a hand opens it'],
  [/light switch/, 0.75, 1.45, 'foot', 'a hand finds it beside the door'],
  [/toilet (paper|roll)|paper holder/, 0.4, 0.95, 'foot', 'one reaches it sitting'],
  [/wash ?basin(?! ?(tap|mixer|faucet))|vanity/, 0.7, 1.0, 'top', 'one washes hands standing'],
  [/towel (bar|rail|ring|holder)/, 0.7, 1.7, 'foot', 'one takes the towel standing'],
  [/coat (hook|rack rail)/, 1.1, 2.0, 'foot', 'coats must not touch the floor'],
  [/soap dispenser|hand dryer/, 0.75, 1.4, 'foot', 'hands go under it'],
  [/intercom|thermostat|card reader|ticket gate reader/, 0.75, 1.6, 'foot', 'a hand uses it standing'],
  [/wall clock/, 1.4, 4.5, 'foot', 'it is read from everywhere'],
]
const cm = (v) => `${Math.round(Math.abs(v) * 100)} cm`

/** Places where somebody stands or sits: a picture from their eyes shows what no rule knows. */
export function people(things, room) {
  const out = []
  if (!room?.x || !room?.z) return out
  const mid = [(room.x[0] + room.x[1]) / 2, (room.z[0] + room.z[1]) / 2]
  for (const [k, who, eye, back, down] of [['basin', 'stands at', 1.58, 0.5, 0.15], ['stove', 'cooks at', 1.6, 0.45, 0.6], ['counter', 'stands at', 1.6, 0.6, 0.3], ['toilet', 'sits on', 1.15, -0.25, 0.1], ['sofa', 'sits on', 1.1, -0.35, 0.1], ['door', 'comes in through', 1.6, -0.1, 0.35]])
    for (const t of things.filter(KIND[k]).slice(0, 1)) {
      const long = t.size[0] > t.size[2] * 1.15 ? 0 : t.size[2] > t.size[0] * 1.15 ? 2 : Math.min(t.at[0] - room.x[0], room.x[1] - t.at[0]) < Math.min(t.at[2] - room.z[0], room.z[1] - t.at[2]) ? 2 : 0,
        n = 2 - long,
        s = t.at[n] < mid[n / 2] ? 1 : -1,
        pos = [...t.at],
        look = [...t.at],
        toWall = back > 0
      pos[1] = eye
      pos[n] = t.at[n] + s * (t.size[n] / 2 + back)
      if (!toWall) pos[n] = t.at[n] + s * Math.max(0.12, t.size[n] / 2 + back)
      look[1] = eye - down
      look[n] = toWall ? t.at[n] - s : t.at[n] + s * 4
      for (const q of [0, 2]) pos[q] = Math.min(room[q ? 'z' : 'x'][1] - 0.1, Math.max(room[q ? 'z' : 'x'][0] + 0.1, pos[q]))
      out.push({ text: `who ${who} "${t.name}" sees this`, pos, look })
    }
  return out.slice(0, 4)
}
/** things: [{ name, size: [w, h, d], at: [x, y, z] }], room: { x: [a, b], z: [a, b], h } */
export function sense(things, room) {
  const out = [],
    T = things.filter((t) => t.size && t.at),
    all = (k) => T.filter(KIND[k]),
    // only a photograph or the user can say that it is right as it is
    say = (t, text) => /photo\w* \d\d|\buser\b/i.test(t.sense ?? '') || out.push({ thing: t.name, kind: 'makes no sense', text }),
    X = room?.x ?? [Math.min(...T.map((t) => t.at[0] - t.size[0] / 2)), Math.max(...T.map((t) => t.at[0] + t.size[0] / 2))],
    Z = room?.z ?? [Math.min(...T.map((t) => t.at[2] - t.size[2] / 2)), Math.max(...T.map((t) => t.at[2] + t.size[2] / 2))],
    /** the wall a thing has its back to: a long thing stands along its wall. a = axis along it, n = axis across, s = direction into the room */
    back = (t, along) => {
      const gaps = [
          { a: 0, n: 2, s: 1, wall: 'behind', gap: t.at[2] - t.size[2] / 2 - Z[0] },
          { a: 0, n: 2, s: -1, wall: 'in front', gap: Z[1] - t.at[2] - t.size[2] / 2 },
          { a: 2, n: 0, s: 1, wall: 'left', gap: t.at[0] - t.size[0] / 2 - X[0] },
          { a: 2, n: 0, s: -1, wall: 'right', gap: X[1] - t.at[0] - t.size[0] / 2 },
        ],
        long = along ?? (t.size[0] > t.size[2] * 1.15 ? 0 : t.size[2] > t.size[0] * 1.15 ? 2 : undefined),
        fit = gaps.filter((g) => long === undefined || g.a === long).sort((p, q) => p.gap - q.gap)[0]
      return fit.gap < 0.3 ? fit : null
    },
    onWall = (t, w) => (w.s > 0 ? t.at[w.n] - t.size[w.n] / 2 - (w.n ? Z[0] : X[0]) : (w.n ? Z[1] : X[1]) - t.at[w.n] - t.size[w.n] / 2) < 0.3,
    off = (t, u, w) => t.at[w.a] - u.at[w.a],
    side = (d, w) => (w.a === 0 ? (d > 0 ? 'right' : 'left') : d > 0 ? 'towards +z' : 'towards -z'),
    over = (t, u, e = 0) => Math.abs(t.at[0] - u.at[0]) < (t.size[0] + u.size[0]) / 2 + e && Math.abs(t.at[2] - u.at[2]) < (t.size[2] + u.size[2]) / 2 + e,
    flat = (t, u) => Math.hypot(Math.max(0, Math.abs(t.at[0] - u.at[0]) - (t.size[0] + u.size[0]) / 2), Math.max(0, Math.abs(t.at[2] - u.at[2]) - (t.size[2] + u.size[2]) / 2)),
    near = (t, list) => list.map((u) => ({ u, d: flat(t, u) })).sort((a, b) => a.d - b.d)[0],
    top = (t) => t.at[1] + t.size[1],
    put = (w, v) => `${w.a === 0 ? 'x' : 'z'} ${v.toFixed(2)}`

  /** the free way along the wall on both sides of u, up to the next thing on the floor or the wall of the room */
  const room4 = (u, w) => {
      let [lo, hi] = w.a === 0 ? X : Z
      for (const o of T) {
        if (o === u || o.at[1] > top(u) - 0.05 || KIND.showerCurtain(o)) continue
        if (Math.abs(o.at[w.n] - u.at[w.n]) > (o.size[w.n] + u.size[w.n]) / 2 - 0.05) continue
        const e0 = o.at[w.a] - o.size[w.a] / 2,
          e1 = o.at[w.a] + o.size[w.a] / 2
        if (e1 <= u.at[w.a] && e1 > lo) lo = e1
        if (e0 >= u.at[w.a] && e0 < hi) hi = e0
      }
      return [lo, hi]
    },
    /** the other way out: not the small thing is in the wrong place, but the large one has the wrong size */
    wider = (u, m, w) => {
      const [lo, hi] = room4(u, w),
        mid = (lo + hi) / 2,
        long = hi - lo
      if (long < u.size[w.a] + 0.1 || long > 3 || Math.abs(m.at[w.a] - mid) > 0.12) return ''
      return ` OR "${u.name}" is too short: from ${put(w, lo)} to ${put(w, hi)} it would be ${long.toFixed(2)} m long, fill the gap beside it, and have its middle at ${put(w, mid)}, where "${m.name}" already is`
    },
    rule = ' Which of the two does the photograph show? That one stays. The invented one changes its place or its SIZE'
  // somebody stands at the basin: the face is above the middle of the basin, 1.5 to 1.7 m up
  for (const b of all('basin')) {
    const w = back(b)
    if (!w) continue
    const mirrors = all('mirror').filter((m) => onWall(m, w) && m.size[w.n] < m.size[w.a] && Math.abs(off(m, b, w)) < b.size[w.a] / 2 + m.size[w.a] / 2 + 0.3),
      taps = all('tap').filter((t) => over(t, b, 0.3)),
      // a wide washstand may have two basins: then the places are where the taps are
      places = b.size[w.a] > 1.15 && taps.length > 1 ? taps.map((t) => t.at[w.a]) : [b.at[w.a]]
    for (const p of places) {
      const m = mirrors.sort((q, r) => Math.abs(q.at[w.a] - p) - Math.abs(r.at[w.a] - p))[0]
      if (m) {
        const d = m.at[w.a] - p,
          wide = m.size[w.a] >= b.size[w.a] * 0.95
        if (Math.abs(d) > 0.06 && !(wide && Math.abs(d) < 0.1) && !(places.length > 1 && Math.abs(d) < m.size[w.a] / 2 - 0.15))
          say(m, `it hangs ${cm(d)} too far ${side(d, w)}: who stands at "${b.name}" does not see their face in the middle of it. Its middle belongs over the basin, at ${put(w, p)}${places.length === 1 ? wider(b, m, w) : ''}.${rule}`)
        if (m.at[1] > 1.45 || top(m) < 1.7) say(m, `it reaches from ${m.at[1].toFixed(2)} to ${top(m).toFixed(2)} m; a standing face is at 1.4 to 1.75 m`)
      }
      for (const t of T)
        if (t !== m && t !== b && !['mirror', 'window', 'wallLamp', 'tap'].some((k) => KIND[k](t)) && onWall(t, w) && t.at[1] < 1.7 && top(t) > 1.3 && Math.abs(t.at[w.a] - p) < t.size[w.a] / 2 + 0.1 && t.at[1] > top(b) - 0.05)
          say(t, `it hangs just where the face of a person at "${b.name}" is${m ? ', and where the mirror belongs' : ''}. Put it beside, not over the middle of the basin.${m ? ' First solve the place of the mirror' : ''}`)
    }
    for (const t of taps) if (places.length === 1 && Math.abs(off(t, b, w)) > 0.12) say(t, `it stands ${cm(off(t, b, w))} beside the middle of "${b.name}": the water must fall into the basin`)
  }
  for (const t of all('tap')) {
    const n = near(t, [...all('basin'), ...all('tray')])
    if (n && n.d > 0.12) say(t, `it is ${cm(n.d)} away from "${n.u.name}": the water would fall on the floor`)
    else if (n && t.at[1] - top(n.u) > 0.45) say(t, `it is ${cm(t.at[1] - top(n.u))} above "${n.u.name}"`)
  }
  for (const l of all('wallLamp')) {
    const m = near(l, all('mirror')),
      w = m && back(m.u, m.u.size[0] > m.u.size[2] ? 0 : 2)
    if (m && w && onWall(l, w) && l.at[1] > top(m.u) - 0.1 && m.d < 0.5 && Math.abs(off(l, m.u, w)) > 0.08) say(l, `it lights a mirror but hangs ${cm(off(l, m.u, w))} beside its middle. It moves with the mirror, to ${put(w, m.u.at[w.a])}`)
  }
  for (const s of all('shower')) {
    const n = near(s, all('tray'))
    if (n && n.d > 0.1) say(s, `the water does not fall into "${n.u.name}", which is ${cm(n.d)} away`)
  }
  for (const c of all('showerCurtain')) {
    const n = near(c, all('tray'))
    if (n && n.d > 0.15) say(c, `it hangs ${cm(n.d)} away from "${n.u.name}" and keeps no water in`)
  }
  for (const c of all('curtain')) {
    const n = near(c, all('window')),
      w = n && back(n.u, n.u.size[0] > n.u.size[2] ? 0 : 2)
    if (w && n.d < 1 && Math.abs(off(c, n.u, w)) > n.u.size[w.a] / 2 + c.size[w.a] / 2) say(c, `it does not reach "${n.u.name}"`)
  }
  for (const h of all('hood')) {
    const n = near(h, all('stove'))
    if (n && Math.hypot(h.at[0] - n.u.at[0], h.at[2] - n.u.at[2]) > 0.25) say(h, `it hangs beside "${n.u.name}", not above it`)
  }
  for (const p of all('pendant')) {
    const n = near(p, [...all('table'), ...all('counter')])
    if (n && n.d < 0.6 && n.d > 0.05) say(p, `it hangs beside "${n.u.name}", not above it`)
  }
  for (const s of all('stool')) {
    const n = near(s, all('counter'))
    if (n && n.d > 0.8) say(s, `it stands ${cm(n.d)} away from "${n.u.name}"`)
  }
  for (const c of all('workChair')) {
    const n = near(c, [...all('table'), ...all('counter')])
    if (n && n.d > 1) say(c, `nobody can sit on it at "${n.u.name}", ${cm(n.d)} away`)
  }
  for (const p of all('paper')) {
    const n = near(p, all('toilet'))
    if (n && n.d > 0.7) say(p, `out of reach: ${cm(n.d)} from "${n.u.name}"`)
  }
  for (const v of all('tv')) {
    const n = near(v, all('sofa')),
      w = back(v)
    if (n && w && Math.abs(off(n.u, v, w)) > 1.2) say(v, `who sits on "${n.u.name}" looks past it: ${cm(off(n.u, v, w))} beside its middle`)
  }
  for (const [re, lo, hi, edge, why] of REACH)
    for (const t of T.filter(has(re))) {
      const y = edge === 'top' ? top(t) : t.at[1]
      if (y < lo || y > hi) say(t, `its ${edge === 'top' ? 'top' : 'place'} is ${y.toFixed(2)} m above the floor; ${lo} to ${hi} m is right, because ${why}`)
    }
  // room to stand in front of what is opened or used
  for (const [k, deep] of [['door', 0.55], ['toilet', 0.4], ['opened', 0.45], ['basin', 0.45]])
    for (const t of all(k)) {
      const w = back(t)
      if (!w || (k !== 'basin' && t.at[1] > 0.4)) continue
      const e = t.at[w.n] + (w.s * t.size[w.n]) / 2,
        [a, b] = w.s > 0 ? [e + 0.02, e + deep] : [e - deep, e - 0.02]
      for (const u of T) {
        if (u === t || u.at[1] > 1.6 || top(u) < 0.25 || KIND.showerCurtain(u) || /chair|stool|curtain|mat\b|rug|carpet/.test(u.name.toLowerCase())) continue
        const along = Math.min(t.at[w.a] + t.size[w.a] / 2, u.at[w.a] + u.size[w.a] / 2) - Math.max(t.at[w.a] - t.size[w.a] / 2, u.at[w.a] - u.size[w.a] / 2),
          across = Math.min(b, u.at[w.n] + u.size[w.n] / 2) - Math.max(a, u.at[w.n] - u.size[w.n] / 2)
        if (along > t.size[w.a] * 0.35 && across > 0.05) say(u, `it stands in the way: nobody can use "${t.name}" with only ${cm(Math.max(0, w.s > 0 ? u.at[w.n] - u.size[w.n] / 2 - e : e - u.at[w.n] - u.size[w.n] / 2))} in front of it`)
      }
    }
  // what the plan itself says: "with": "washbasin cabinet", "how": "centred"
  for (const t of T) {
    if (!t.with) continue
    const u = T.find((q) => q !== t && q.name.toLowerCase() === String(t.with).toLowerCase())
    if (!u) {
      say(t, `"with" names "${t.with}", which is not in the plan`)
      continue
    }
    const w = back(u) ?? { a: 0, n: 2, s: 1 }
    if (t.how === 'centred' && Math.abs(off(t, u, w)) > 0.06) say(t, `it belongs to "${u.name}" and must be centred on it, but is ${cm(off(t, u, w))} too far ${side(off(t, u, w), w)}`)
    if (t.how === 'above' && !(over(t, u) && t.at[1] >= top(u) - 0.05)) say(t, `it must be above "${u.name}"`)
    if (t.how === 'on' && !(over(t, u) && Math.abs(t.at[1] - top(u)) < 0.06)) say(t, `it must stand on "${u.name}", whose top is at ${top(u).toFixed(2)} m`)
    if (t.how === 'beside' && flat(t, u) > 0.6) say(t, `it must be beside "${u.name}", but is ${cm(flat(t, u))} away`)
    if (t.how === 'in' && !(over(t, u) && t.at[1] < top(u) && t.at[1] >= u.at[1])) say(t, `it must be in "${u.name}"`)
    if (t.how && !['centred', 'above', 'on', 'in', 'beside'].includes(t.how)) say(t, `"how" must be centred, above, on, in or beside`)
  }
  const seen = new Set()
  return out.filter((f) => !seen.has(f.thing + f.text) && seen.add(f.thing + f.text))
}
