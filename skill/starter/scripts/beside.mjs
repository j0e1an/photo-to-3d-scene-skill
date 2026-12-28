// Runs before every build: public/beside/ = the reference pictures with their cameras, for the mini map in the corner of the page (key M).
// The short way (room.json): every photograph that says where it was taken: "photo" in "views", the list "photos", and the pairs of npm run like.
// The main photograph (camera of npm run match) and the four views of npm run panel (with real materials if they were made, else the simple model).
import { role, usable } from './evidence.mjs'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { creditPhoto } from './photos.mjs'
import { result } from './status.mjs'
import { sideCams } from './cams.mjs'
const spots = [], out = 'public/beside/',
  put = (from, name) => {
    mkdirSync(out, { recursive: true })
    if (!existsSync(out + name) || statSync(out + name).mtimeMs < statSync(from).mtimeMs) copyFileSync(from, out + name)
    return name
  }
/** width / height of a jpg */
const shape = (f) => {
  const b = readFileSync(f)
  for (let i = 2; i < b.length - 9; ) {
    if (b[i] !== 0xff) { i++; continue }
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return b.readUInt16BE(i + 7) / b.readUInt16BE(i + 5)
    i += 2 + b.readUInt16BE(i + 2)
  }
  return 1.5
}
const cam = existsSync('src/match.ts') ? JSON.parse(readFileSync('src/match.ts', 'utf8').match(/= (\{.*\})/)?.[1].replace(/(\w+):/g, '"$1":').replace(/""/g, '"').replace(/'/g, '"') ?? 'null') : null,
  ref = cam?.ref ?? (existsSync('CHOICE.md') ? readFileSync('CHOICE.md', 'utf8').match(/^- Main photograph.*?: .*?(\d\d)/m)?.[1] : null),
  photo = cam && ref && `refs/${ref}.jpg`
const short = existsSync('room.json')
if (!short && photo && usable(ref, true)) {
  const at = { pos: cam.pos, look: cam.look, fov: cam.fov, shift: cam.shift }
  const made = role(ref) === 'target'
  spots.push({ name: made ? 'painted picture' : 'main photo', kind: made ? 'generated' : 'photo', file: put(photo, 'main.jpg'), aspect: shape(photo), ...at })
}
let floors = null
if (short) {
  const r = JSON.parse(readFileSync('room.json', 'utf8')), cams = result('cameras')?.views ?? {}, keys = Object.keys(cams), low = r.below ? -((r.below.height ?? 3.6) + (r.below.slab ?? 0.8)) : 0,
    pairs = Object.fromEntries(Object.keys(result('like')?.made ?? {}).map((p) => p.split('-'))),
    add = (id, c, name) => {
      const f = `refs/${id}.jpg`
      if (!/^\d\d$/.test(id ?? '') || !existsSync(f) || spots.some((s) => s.file === `${id}.jpg` && Math.hypot(...s.pos.map((v, i) => v - c.pos[i])) < 1)) return
      spots.push({ name, kind: ['concept', 'target'].includes(role(id)) ? 'generated' : 'photo', file: put(f, `${id}.jpg`), aspect: shape(f), pos: c.pos, look: c.look, fov: c.fov ?? 60 })
      creditPhoto(id, 'shown as reference picture')
    }
  keys.forEach((k, i) => add(String(r.views?.[k]?.photo ?? pairs[`0${i + 1}`] ?? ''), cams[k], cams[k].name))
  for (const p of r.photos ?? []) if (Array.isArray(p.at) && Array.isArray(p.look)) { const y = p.level === 'below' ? low : 0; add(String(p.photo), { pos: [p.at[0], +(y + (p.eye ?? 1.5)).toFixed(2), p.at[1]], look: [p.look[0], +(y + (p.lookAt ?? 1.4)).toFixed(2), p.look[1]], fov: p.fov }, p.name ?? `photo ${p.photo}`) }
  // the things from above, for the small plan
  const all = existsSync('src/layout.ts') ? readFileSync('src/layout.ts', 'utf8').split('\n').flatMap((l) => { try { return /^ *\{"name"/.test(l) ? [JSON.parse(l.trim().replace(/,$/, ''))] : [] } catch { return [] } }) : []
  floors = { room: { x: [-r.size[0] / 2, r.size[0] / 2], z: [-r.size[2] / 2, r.size[2] / 2] }, low, things: all.filter((t) => t.name !== 'visitor' && !t.floats).map((t) => { const s = Math.abs(Math.sin(t.ry ?? 0)) > 0.7; return [t.x, t.z, t.size[s ? 2 : 0], t.size[s ? 0 : 2], '#8b8f92', t.y < low / 2 ? 1 : 0] }) }
}
let plan = null
try { plan = JSON.parse(readFileSync('panel.json', 'utf8')) } catch {}
if (!short && plan?.room && plan.things?.every((t) => t.at && t.size)) {
  const real = existsSync('refs/invented/mood.jpg'), pic = real ? 'refs/invented/mood.jpg' : 'refs/invented/views.png'
  if (existsSync(pic)) {
    const file = put(pic, real ? 'views.jpg' : 'views.png')
    // mood.jpg has a red line of text below the pictures
    sideCams(plan.room, plan.things).forEach((c, i) => spots.push({ ...c, kind: real ? 'generated' : 'model', file, part: [i % 2, i >> 1], tall: real ? 1440 / 1400 : 1, aspect: 1 }))
  }
}
const text = JSON.stringify(floors ? { spots, ...floors } : { spots, room: plan?.room && { x: plan.room.x, z: plan.room.z }, things: plan?.room ? plan.things.filter((t) => t.at && t.size).map((t) => [t.at[0], t.at[2], t.size[0], t.size[2], t.colour ?? '#888888']) : [] })
if (!spots.length) rmSync(out + 'list.json', { force: true })
else if ((!existsSync(out + 'list.json') || readFileSync(out + 'list.json', 'utf8') !== text)) writeFileSync(out + 'list.json', text)
