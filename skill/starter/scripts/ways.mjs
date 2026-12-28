// Where can a visitor walk? One rule for the layout (npm run panel), the plan (npm run plan) and the finished room (npm run walk).
// Pure arithmetic with boxes; it also runs in the browser.
export const BODY = 0.24 // the walker keeps this far away from everything, walls included
export const FLAT = 0.06 // rugs, mats, lines and papers up to this height are walked over
const HEAD = 1.9, // what begins above this is walked under
  REACH = 0.6, // so near one must come to a thing to use it
  USED = /\b(sofas?|couch|(arm)?chairs?|stools?|bench(es)?|beds?|tables?|desks?|doors?|counters?|kiosks?|(wash ?)?basins?|sinks?|toilets?|showers?|bath ?tubs?|stoves?|cookers?|fridges?|refrigerators?|wardrobes?|dressers?|sideboards?|cabinets?|book ?(shelf|shelves|cases?)|pianos?|vending machines?|ticket machines?|turnstiles?|reception|entrance|exit)\b/i,
  // small things that carry the name of a large one, and side tables: one reaches them from the seat
  NOT = /\b(lamps?|lights?|cloth|runner|ware|handles?|knobs?|mats?|frames?|bells?|curtains?|rails?|taps?|mixers?|mirrors?|cushions?|pillows?|covers?|signs?|side ?tables?|end tables?|bedside|night ?stands?|trays?|drains?|paper|legs?)\b/i
export const used = (name) => USED.test(name) && !NOT.test(name)

/**
 * boxes: [{ name, kind, x0, x1, z0, z1, y0, y1, must, open }] kind = its name without a number.  must: true = has to be reached, false = need not, undefined = decided by its name. open = does not stop anybody (a door that opens, through: true)
 * room: { x0, x1, z0, z1 }   start: [x, z]   margin: extra space on top of the body
 */
export function ways(boxes, room, start, margin = 0) {
  // fine enough that a gap of 0.6 m is always found; coarser for halls and streets
  const g = (room.x1 - room.x0) * (room.z1 - room.z0) <= 150 ? 0.05 : 0.1,
    nx = Math.max(1, Math.ceil((room.x1 - room.x0) / g - 1e-6)),
    nz = Math.max(1, Math.ceil((room.z1 - room.z0) / g - 1e-6)),
    body = BODY + (g < 0.1 ? margin : 0),
    X = (i) => room.x0 + (i + 0.5) * g,
    Z = (j) => room.z0 + (j + 0.5) * g,
    stops = boxes.filter((b) => !b.open && b.y0 < HEAD && b.y1 > FLAT),
    each = (b, r, f) => {
      for (let j = Math.max(0, Math.ceil((b.z0 - r - room.z0) / g - 0.5)); j < nz && Z(j) < b.z1 + r; j++) for (let i = Math.max(0, Math.ceil((b.x0 - r - room.x0) / g - 0.5)); i < nx && X(i) < b.x1 + r; i++) if (f(j * nx + i)) return true
      return false
    }
  const flood = (without) => {
    const free = new Uint8Array(nx * nz)
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) free[j * nx + i] = X(i) - room.x0 >= BODY && room.x1 - X(i) >= BODY && Z(j) - room.z0 >= BODY && room.z1 - Z(j) >= BODY ? 1 : 0
    for (const b of stops) if (b !== without) each(b, body, (c) => ((free[c] = 0), false))
    // a camera may stand close to a wall or a table: a visitor begins at the free place nearest to it, as the walker does
    let first = -1,
      far = 1
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const d = free[j * nx + i] ? Math.hypot(X(i) - start[0], Z(j) - start[1]) : 9
      if (d < far) (far = d), (first = j * nx + i)
    }
    if (first < 0) return { free, first }
    const queue = [first]
    free[first] = 2
    while (queue.length) {
      const c = queue.pop(),
        i = c % nx
      for (const n of [i + 1 < nx ? c + 1 : -1, i ? c - 1 : -1, c + nx, c - nx]) if (n >= 0 && n < free.length && free[n] === 1) (free[n] = 2), queue.push(n)
    }
    return { free, first }
  }
  const { free, first } = flood(),
    near = (b, f = free) => each(b, REACH, (c) => f[c] === 2),
    here = (b) => (b.x0 + b.x1) / 2 > room.x0 && (b.x0 + b.x1) / 2 < room.x1 && (b.z0 + b.z1) / 2 > room.z0 && (b.z0 + b.z1) / 2 < room.z1,
    count = (v) => free.reduce((s, q) => s + (q === v), 0) * g * g,
    out = { free, nx, nz, g, bad: [], hint: [], reached: count(2), cut: count(1) }
  if (first < 0) {
    out.bad.push('the visitor has no free place to start: within 1 m of the first camera everything is blocked')
    return out
  }
  const lost = []
  for (const b of boxes) {
    if (b.must === false) continue
    if (b.must && !here(b)) out.bad.push(`${b.name} is outside the walkable bounds`)
    if (!here(b) || near(b)) continue
    if (b.must) lost.push(b)
    else if (b.y0 > 0.4) continue
    // of six chairs round a table one is enough
    else if (used(b.kind ?? b.name) && !boxes.some((o) => o !== b && (o.kind ?? o.name) === (b.kind ?? b.name) && near(o))) lost.push(b)
    else if (!b.open && b.y1 > FLAT) out.hint.push(`nobody can walk up to ${b.name}`)
  }
  const small = out.reached < 1 || out.reached < 0.4 * (out.reached + out.cut)
  let opens = []
  if ((lost.length || small) && nx * nz < 70000)
    opens = stops
      .map((s) => ({ s, f: flood(s).free }))
      .map(({ s, f }) => ({ name: s.name, area: f.reduce((n, q) => n + (q === 2), 0) * g * g, all: lost.filter((b) => b !== s && near(b, f)).length }))
      .filter((q) => q.all > 0 || (small && q.area > out.reached + 0.5))
      .sort((p, q) => q.all - p.all || q.area - p.area)
      .slice(0, 3)
  const why = opens.length ? `. The way is closed by: ${opens.map((q) => q.name).join(', or ')}. Move or shrink ${opens.length > 1 ? 'one of them' : 'it'}: a gap people walk through is 0.6 m or more` : ''
  for (const [i, b] of lost.entries()) out.bad.push(`nobody can walk up to ${b.name}${i ? '' : why}`)
  if (small) out.bad.push(`a visitor can reach only ${out.reached.toFixed(1)} m2 of ${(out.reached + out.cut).toFixed(1)} m2 free floor${lost.length ? '' : why}`)
  else if (out.cut > 1.5) out.hint.push(`${out.cut.toFixed(1)} m2 of the floor cannot be reached (dark in the plan)`)
  return out
}

/** Large things that no longer stand where the approved layout has them. things: panel.json; boxes: name, x0.. of src/layout.ts, several of one name belong together */
export function movedAway(things, boxes) {
  const out = []
  for (const t of things) {
    if (t.at[1] > 0.1 || t.size[1] <= FLAT || t.size[0] * t.size[2] < 0.2 || things.some((o) => o !== t && o.name === t.name)) continue
    const same = boxes.filter((b) => b.name.toLowerCase() === t.name.toLowerCase())
    if (!same.length) continue
    const e = (k, f) => f(...same.map((b) => b[k])),
      now = [e('x0', Math.min), e('x1', Math.max), e('z0', Math.min), e('z1', Math.max)],
      was = [t.at[0] - t.size[0] / 2, t.at[0] + t.size[0] / 2, t.at[2] - t.size[2] / 2, t.at[2] + t.size[2] / 2],
      off = Math.max(...now.map((v, i) => Math.abs(v - was[i])))
    if (off > Math.max(0.2, 0.1 * Math.max(t.size[0], t.size[2]))) out.push({ name: t.name, off, text: `${t.name} is not where the approved layout and its painted picture have it (up to ${Math.round(off * 100)} cm off): it belongs to x ${was[0].toFixed(2)}..${was[1].toFixed(2)}, z ${was[2].toFixed(2)}..${was[3].toFixed(2)}` })
  }
  return out
}
