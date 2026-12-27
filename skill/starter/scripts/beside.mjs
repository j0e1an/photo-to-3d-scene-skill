// Runs before every build: public/beside/ = the reference pictures with their cameras, for the mini map in the corner of the page (key M).
// The main photograph (camera of npm run match) and the four views of npm run panel (with real materials if they were made, else the simple model).
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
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
if (photo && existsSync(photo)) {
  // a main picture that was painted from a photograph is not a photograph: say so, and show the real one too
  const line = existsSync('CHOICE.md') ? (readFileSync('CHOICE.md', 'utf8').match(/^- Main photograph.*$/m)?.[0] ?? '') : '',
    made = /GENERATED/i.test(line), from = line.match(/GENERATED[^0-9]*(\d\d)\b/i)?.[1],
    at = { pos: cam.pos, look: cam.look, fov: cam.fov, shift: cam.shift }
  spots.push({ name: made ? 'main picture' : 'main photo', kind: made ? 'generated' : 'photo', file: put(photo, 'main.jpg'), aspect: shape(photo), ...at })
  if (made && from && from !== ref && existsSync(`refs/${from}.jpg`)) spots.push({ name: 'real original', kind: 'source', file: put(`refs/${from}.jpg`, 'real.jpg'), aspect: shape(`refs/${from}.jpg`), ...at })
}
let plan = null
try { plan = JSON.parse(readFileSync('panel.json', 'utf8')) } catch {}
if (plan?.room && plan.things?.every((t) => t.at && t.size)) {
  const real = existsSync('refs/invented/mood.jpg'), pic = real ? 'refs/invented/mood.jpg' : 'refs/invented/views.png'
  if (existsSync(pic)) {
    const file = put(pic, real ? 'views.jpg' : 'views.png')
    // mood.jpg has a red line of text below the pictures
    sideCams(plan.room, plan.things).forEach((c, i) => spots.push({ ...c, kind: real ? 'generated' : 'model', file, part: [i % 2, i >> 1], tall: real ? 1440 / 1400 : 1, aspect: 1 }))
  }
}
const text = JSON.stringify({ spots, room: plan?.room && { x: plan.room.x, z: plan.room.z }, things: plan?.room ? plan.things.filter((t) => t.at && t.size).map((t) => [t.at[0], t.at[2], t.size[0], t.size[2], t.colour ?? '#888888']) : [] })
if (spots.length && (!existsSync(out + 'list.json') || readFileSync(out + 'list.json', 'utf8') !== text)) writeFileSync(out + 'list.json', text)
