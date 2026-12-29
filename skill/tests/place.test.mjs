// The official map, hidden cameras, floors of mixed stones, markings, real pictures, and the photograph in the corner that follows the visitor.
import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply, inverse, square, wrongQuad } from '../starter/scripts/quad.mjs'
const starter = new URL('../starter/', import.meta.url).pathname, good = readFileSync(new URL('station.json', import.meta.url), 'utf8'), base = JSON.parse(good)
const folder = (t) => { const cwd = mkdtempSync(join(tmpdir(), 'place-')); t.after(() => rmSync(cwd, { recursive: true })); mkdirSync(join(cwd, 'refs')); mkdirSync(join(cwd, 'src')); return cwd }
const node = (cwd, script, ...a) => { const p = spawnSync(process.execPath, [starter + 'scripts/' + script, ...a], { cwd, encoding: 'utf8' }); return p.stdout + p.stderr }
const check = (t, change, files = {}) => {
  const cwd = folder(t), r = JSON.parse(good)
  change?.(r, (n) => r.things.find((q) => q.name === n))
  for (const f of ['assets.ts', 'layout.ts', 'scene.ts']) cpSync(starter + 'src/' + f, join(cwd, 'src', f))
  writeFileSync(join(cwd, 'rough.mjs'), "export default { 'platform bench': () => {}, 'wine bottle': () => {} }")
  writeFileSync(join(cwd, 'room.json'), JSON.stringify(r))
  for (const [f, v] of Object.entries(files)) writeFileSync(join(cwd, f), typeof v === 'string' ? v : JSON.stringify(v))
  return node(cwd, 'room.mjs', '--check')
}
test('a slanted map gives places in metres, a mirrored one is refused', () => {
  const q = [[540, 560], [640, 520], [700, 640], [590, 690]], m = square(q), back = inverse(m)
  q.forEach((p, i) => apply(back, p).forEach((v, k) => assert.ok(Math.abs(v - [[0, 0], [1, 0], [1, 1], [0, 1]][i][k]) < 1e-6)))
  assert.equal(wrongQuad(q), null)
  assert.match(wrongQuad([...q].reverse()), /mirrored/)
  assert.match(wrongQuad([q[0], q[2], q[1], q[3]]), /cross/)
})
// a map seen straight from above: 10 numbers of the grid = 1 metre
const [W, , L] = base.size, at = ([x, z]) => [500 + x * 10, 500 + z * 10], part = [[-W / 2, -L / 2], [W / 2, -L / 2], [W / 2, L / 2], [-W / 2, L / 2]].map(at)
const gate = base.things.find((q) => q.kit === 'gates'), five = base.things.filter((q) => Array.isArray(q.at) && q.at.length === 2 && q.at.every(Number.isFinite) && !q.level && q !== gate && !q.on).slice(0, 3)
const things = { gates: at(gate.at), way: at(base.joins[0].at), ...Object.fromEntries(five.map((q, i) => ['t' + i, at(q.at)])) }
const map = (o = {}) => ({ levels: ['hall', 'platforms'], size: [W, L], here: { level: 1, part, things: { ...things, ...o.here } }, below: { level: 2, part, things: { 'platform 1': at([-W / 2 + 3, 0]), 'platform 2': at([W / 2 - 3, 0]) } }, 'left out': { 'platform 1': 'test', 'platform 2': 'test', ...Object.fromEntries(five.map((q, i) => ['t' + i, 'test'])), ...o.left } })
const link = (r) => { r.things.find((q) => q.kit === 'gates').map = 'gates'; r.joins[0].map = 'way' }
test('everything stands where the official map has it', (t) => {
  assert.match(check(t, link, { 'map.json': map() }), /PASS/)
  assert.match(check(t, null, { 'map.json': map() }), /"gates" .* is on the official map but not in the room/)
  assert.match(check(t, link, { 'map.json': map({ here: { gates: at([gate.at[0], gate.at[1] > 0 ? gate.at[1] - 12 : gate.at[1] + 12]) } }) }), /MAP: .*Move it 12\.0 m to the/)
  assert.match(check(t, link, { 'map.json': { ...map(), levels: ['hall', 'platforms', 'deep platforms'] } }), /deep platforms" is not built/)
  assert.match(check(t, link, { 'map.json': { ...map(), size: [W, L * 0.6] } }), /they must be the same/)
})
test('a camera whose picture is hidden is refused, with a better place', (t) => {
  const j = base.joins[0], d = j.to === 'back' ? -1 : 1, x = Math.max(...base.joins.map((q) => q.at[0] + q.width / 2)) + 0.6
  assert.match(check(t, (r) => (r.views = { below: { at: [x, j.at[1] + d * 3], look: [x - 8, j.at[1] + d * 3.5], level: 'below' } })), /% of the picture is hidden behind/)
  assert.match(check(t, (r) => (r.views = { hero: { at: [0, L / 2 - 1], look: [0, L / 2] } })), /hidden behind the front wall/)
})
test('mixed stones and flat markings', (t) => {
  assert.match(check(t, (r) => (r.floor = { is: 'terrazzo', colour: '#d0b08a', tile: [0.6, 0.6], tones: ['#d9b98c', '#c98f62'] })), /PASS/)
  assert.match(check(t, (r) => (r.floor = { is: 'terrazzo', tile: [0.01, 0.6], tones: ['red'] })), /"tones": 2 to 6 colours/)
  const free = (r) => r.things.push({ name: 'keep free', kit: 'marking', form: 'hatch', size: [1.8, 0.01, 1.6], at: [gate.at[0], gate.at[1] + 2] })
  assert.match(check(t, free), /PASS/) // one walks over it, also right before the gates
})
test('real boards are set anew, a photograph never gets into the scene', (t) => {
  const facts = { 'FACTS.md': '- Real boards: exit directory [26]\n' }, wall = { name: 'exit directory', kit: 'picture', text: ['出口', 'Exits'], rows: [['A', '快富街', 'Fife Street']], from: '26', size: [0.9, 1.6, 0.05], against: 'front', at: 0, y: 0.7 }
  assert.match(check(t, null, facts), /"exit directory \[26\]": read its words in refs\/26.jpg/)
  assert.doesNotMatch(check(t, (r) => r.things.push(wall), facts), /read its words/)
  const cwd = folder(t); mkdirSync(join(cwd, 'src'), { recursive: true }); cpSync(starter + 'src/assets.ts', join(cwd, 'src/assets.ts'))
  writeFileSync(join(cwd, 'art.json'), JSON.stringify([{ id: 'exit_map', photo: '26', corners: [[1, 1], [9, 1], [9, 9], [1, 9]], size: [2, 1] }]))
  assert.match(node(cwd, 'paint.mjs'), /No part of it is pasted into the scene/)
})
test('the corner of the page knows where each photograph was taken', (t) => {
  const cwd = folder(t), r = JSON.parse(good), jpg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 90, 0, 160, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  for (const n of ['10', '22', '24']) writeFileSync(join(cwd, `refs/${n}.jpg`), jpg)
  mkdirSync(join(cwd, 'status')); mkdirSync(join(cwd, 'public'))
  r.views = { hero: { at: [0, 5], look: [0, -5], photo: '10' } }; r.photos = [{ photo: '24', at: [2, 3], look: [2, -9], level: 'below' }]
  writeFileSync(join(cwd, 'room.json'), JSON.stringify(r))
  writeFileSync(join(cwd, 'status/cameras.json'), JSON.stringify({ ok: true, views: { hero: { name: 'Room', pos: [0, 1.5, 5], look: [0, 1.3, -5] }, other: { name: 'Other', pos: [3, 1.5, 5], look: [0, 1.3, -5] } } }))
  writeFileSync(join(cwd, 'status/like.json'), JSON.stringify({ ok: true, made: { '02-22': 'x' } }))
  node(cwd, 'beside.mjs')
  const { spots, low } = JSON.parse(readFileSync(join(cwd, 'public/beside/list.json'), 'utf8'))
  assert.deepEqual(spots.map((s) => s.file), ['10.jpg', '22.jpg', '24.jpg'])
  assert.ok(low < -2 && Math.abs(spots[2].pos[1] - (low + 1.5)) < 0.01)
  assert.ok(existsSync(join(cwd, 'public/beside/24.jpg')) && /Photograph 24/.test(readFileSync(join(cwd, 'CREDITS.md'), 'utf8')))
})
test('a comparison is true only as long as nothing was changed', (t) => {
  const cwd = folder(t)
  writeFileSync(join(cwd, 'src/room.ts'), 'a'); mkdirSync(join(cwd, 'shots')); writeFileSync(join(cwd, 'shots/01-hero-day.png'), 'x'); writeFileSync(join(cwd, 'refs/10.jpg'), 'x')
  assert.match(node(cwd, 'like.mjs', '01=10'), /changed after these pictures were taken: 01/)
})
test('a hanging sign is one board with two sides', (t) => {
  const s = (name, text, at, o = {}) => ({ name, kit: 'sign', text, size: [2, 0.45, 0.12], at, hangs: true, drop: 0.4, ...o }), x = gate.at[0], z = gate.at[1] + (gate.at[1] > 0 ? -6 : 6), with2 = (...l) => check(t, (r) => { r.things = r.things.filter((q) => !(q.kit === 'sign' && q.hangs)); r.things.push(...l) })
  assert.match(with2(s('a', ['To platforms'], [x, z], { arrow: 'down' })), /what the other side of THIS sign says/)
  assert.match(with2(s('a', ['To platforms'], [x, z], { arrow: 'down', back: { text: ['Exit'], arrow: 'up' } })), /PASS/)
  assert.match(with2(s('a', ['Exit'], [x, z]), s('b', ['Trains'], [x, z + 0.5])), /a and b hang behind each other .* ONE sign/)
  assert.match(with2(s('a', ['Exit'], [x, z]), s('b', ['Trains'], [x + 2.5, z])), /a and b hang side by side/)
})
test('at the stairs each side of the sign faces the right people', (t) => {
  const j = base.joins[0], d = j.to === 'back' ? -1 : 1, up = { text: ['To platforms'], arrow: 'down' }, off = { text: ['Exit'] }
  const put = (front, back) => check(t, (r) => { r.things = r.things.filter((q) => !(q.kit === 'sign' && q.hangs)); r.things.push({ name: 'stair sign', kit: 'sign', ...front, back, size: [2, 0.45, 0.12], at: [j.at[0], j.at[1] - d * 1.5], hangs: true, drop: 0.4 }) })
  // the front looks to +z: towards those who walk to -z
  assert.match(d < 0 ? put(up, off) : put(off, up), /PASS/)
  assert.match(d < 0 ? put(off, up) : put(up, off), /exchange front and back/)
  assert.match(check(t, (r) => r.things.push({ name: 'low sign', kit: 'sign', ...up, back: false, level: 'below', size: [2, 0.45, 0.12], at: [0, 0], hangs: true, drop: 0.4 })), /no floor below this one/)
})
test('escalators run up and down, and both languages say the same', (t) => {
  assert.match(check(t, (r) => r.joins.forEach((j) => { if (j.kind === 'escalator') j.runs = 'down' })), /escalators run down: nobody gets up/)
  assert.match(check(t, (r) => { r.things.find((q) => q.kit === 'sign').text = ['升降機', 'Escalator'] }), /says lift in Chinese and escalator in English/)
})
test('a frame on the map that is squeezed several times is refused', async () => {
  const { longer } = await import('../starter/scripts/mapped.mjs')
  // the strip Qwen took for a hall of 26 x 44 m: about 11 times as long as wide; the platform as it is drawn: about 6
  assert.ok(longer([[655, 573], [672, 597], [425, 678], [408, 647]], 1800 / 1273) > 9)
  assert.ok(longer([[851, 593], [907, 664], [361, 884], [316, 777]], 1800 / 1273) < 7.5)
})
test('nothing hangs at head height over free floor', (t) => {
  const j = base.joins[0], free = { name: 'shop board', kit: 'picture', text: ['風雲児'], size: [2, 0.5, 0.1], hangs: true, at: [gate.at[0], gate.at[1] + 2.2] }, H = base.size[1]
  assert.ok(j && H > 2.6)
  assert.match(check(t, (r) => r.things.push({ ...free, drop: H - 0.5 - 1.5 })), /shop board hangs in the way: its lower edge is 1\.50 m/)
  assert.doesNotMatch(check(t, (r) => r.things.push({ ...free, drop: Math.max(0.05, H - 0.5 - 2.3) })), /hangs in the way/)
})
test('a place at night says so', (t) => {
  assert.match(check(t, (r) => (r.style = 'small shop at night, warm lamps')), /"when": "night"/)
  assert.match(check(t, (r) => { r.style = 'small shop at night'; r.when = 'night' }), /PASS/)
  assert.match(check(t, (r) => { r.when = 'night'; r.lamps = 'evening' }), /nothing would give light/)
})
test('a name board carries only the name, Japanese writing its own font', async () => {
  const { nameBoard, japanese } = await import('../starter/scripts/kits.mjs')
  assert.ok(nameBoard({ text: ['風雲児'] }, 2, 0.6) && nameBoard({ text: ['a', 'b'], from: '16' }, 1, 1))
  assert.ok(!nameBoard({ text: ['Summer sale', 'from Monday'] }, 1, 1.4))
  assert.ok(japanese('風雲児') && japanese('ラーメン') && !japanese('旺角站'))
})
