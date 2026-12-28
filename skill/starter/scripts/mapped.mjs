// map.json: which part of the official map (refs/plan.jpg) is built, and where the things stand on it. Written in step 2, compared by npm run room.
import { existsSync, readFileSync } from 'node:fs'
import { apply, inverse, square, wrongQuad } from './quad.mjs'
export const MAP = 'map.json', FLOORS = ['here', 'below']
export const MAPFORM = `{
  "levels": ["concourse: gates, shops, exits", "platforms 1 and 3", "platforms 2 and 4"],      ALL floors of the real place, from the top
  "size": [26, 44],                                    width and length in metres of the part you build: the size of the room (at most 48)
  "here":  { "level": 1, "part": [[540, 560], [640, 520], [660, 600], [555, 640]],             the part on the map: its four corners, numbers from the grid of refs/plan-grid.jpg
             "things": { "gates": [590, 575], "stairs down": [610, 560], "shops": [560, 600], "customer service": [640, 585], "tickets": [570, 590] } },
  "below": { "level": 2, "part": [[...], [...], [...], [...]], "things": { "platform 3": [600, 700], "platform 1": [640, 760] } },
  "left out": { "platforms 2 and 4": "a third floor cannot be built", "lift": "why" }
}
part      left far, right far, right near, left near: as somebody sees it who stands in the room and looks to its back wall (clockwise on the map). Its long side = the length of the room.
          A slanted map is no problem: the corners of the SAME part on the floor below lie straight under the ones above.
things    5 or more above and 2 or more below: gates, ways down (their UPPER end), shops, counters, ticket machines, toilets, exits, lifts; below: each platform edge or track.
          Take ALL that the map shows inside of the part.`
/** width / height of a jpg, null without it */
export function shapeOf(f) {
  if (!existsSync(f)) return null
  const b = readFileSync(f)
  for (let i = 2; i < b.length - 9; ) {
    if (b[i] !== 0xff) { i++; continue }
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return b.readUInt16BE(i + 7) / b.readUInt16BE(i + 5)
    i += 2 + b.readUInt16BE(i + 2)
  }
  return null
}
/** how many times longer than wide the frame is on the map, as drawn. aspect: width / height of the map */
export function longer(part, aspect) {
  const d = (a, b) => Math.hypot((a[0] - b[0]) * aspect, a[1] - b[1]), [a, b, c, e] = part
  return (d(a, e) + d(b, c)) / Math.max(1e-6, d(a, b) + d(e, c))
}
/** { map, wrong: [...], floors: { here: { 'gates': [x, z] } }, size, left } ; null without the file */
export function readMap() {
  if (!existsSync(MAP)) return null
  let map
  const wrong = [], floors = {}
  try { map = JSON.parse(readFileSync(MAP, 'utf8')) } catch (e) { return { map: {}, wrong: ['map.json is not valid JSON: ' + e.message], floors, left: {} } }
  const [w, l] = Array.isArray(map.size) ? map.size : [], left = map['left out'] ?? {}, levels = Array.isArray(map.levels) ? map.levels.map(String) : [], built = []
  if (!(w > 2 && l > 2 && w <= 48 && l <= 48)) wrong.push('"size": [width, length] of the part in metres, at most 48')
  if (!levels.length) wrong.push('"levels": all floors of the real place, from the top')
  for (const f of FLOORS) {
    const o = map[f]
    if (!o) { if (f === 'here') wrong.push('"here" is missing: the upper floor that you build'); continue }
    const q = wrongQuad(o.part), n = Object.keys(o.things ?? {}).length, least = f === 'here' ? 5 : 2
    if (q) wrong.push(`${f}.part: ${q}`)
    if (!(o.level >= 1 && o.level <= levels.length)) wrong.push(`${f}.level: the number of the floor in "levels", 1 = the first`)
    else built.push(o.level)
    if (n < least) wrong.push(`${f}.things: ${n} of ${least} or more`)
    if (q || !(w > 0)) continue
    // a map may be drawn slanted (then one side looks shorter), but not squeezed several times
    const shape = shapeOf('refs/plan.jpg'), drawn = shape && l > 0 ? longer(o.part, shape) : null, off = drawn ? drawn / (l / w) : 1
    if (off > 2.5 || off < 0.4) wrong.push(`${f}.part: on the map this frame is ${drawn.toFixed(1)} times as long as wide, your room (${w} x ${l} m) ${(l / w).toFixed(1)} times. ${off > 1 ? 'The frame is only a narrow strip: make it as wide as the whole hall or platform with its tracks, or take a shorter piece' : 'The frame is too short: take a longer piece of the building'}. Compare with a thing of known length: one carriage of a train is about 23 m`)
    const back = inverse(square(o.part))
    floors[f] = {}
    for (const [name, p] of Object.entries(o.things ?? {})) {
      if (!(Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) { wrong.push(`${f}.things "${name}": needs [x, y] from the grid`); continue }
      const [u, v] = apply(back, p)
      if (u < -0.12 || u > 1.12 || v < -0.12 || v > 1.12) { wrong.push(`${f}.things "${name}" lies outside of the part (${Math.round(u * 100)} % across, ${Math.round(v * 100)} % along). Wrong corners, or it does not belong to the part`); continue }
      floors[f][name] = [+((Math.min(1, Math.max(0, u)) - 0.5) * w).toFixed(1), +((Math.min(1, Math.max(0, v)) - 0.5) * l).toFixed(1)]
    }
  }
  levels.forEach((n, i) => { if (!built.includes(i + 1) && !Object.keys(left).some((k) => n.toLowerCase().includes(k.toLowerCase()) || k.toLowerCase().includes(n.split(':')[0].toLowerCase()))) wrong.push(`the floor "${n}" is not built: say so in "left out": { "${n.split(':')[0]}": "why" }`) })
  return { map, wrong, floors, size: [w, l], left }
}
/** how far a thing may stand from its place on the map: maps are drawn roughly */
export const loose = ([w, l]) => [Math.max(2, w * 0.15), Math.max(3, l * 0.1)]
