// Two floors, ready kits and the checks that a hall needs (npm run room -- --check).
import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const starter = new URL('../starter/', import.meta.url).pathname
const good = readFileSync(new URL('station.json', import.meta.url), 'utf8')
const check = (change, t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'station-')), r = JSON.parse(good)
  t.after(() => rmSync(cwd, { recursive: true }))
  change?.(r, (n) => r.things.find((q) => q.name === n))
  mkdirSync(join(cwd, 'src'))
  for (const f of ['assets.ts', 'layout.ts', 'scene.ts']) cpSync(starter + 'src/' + f, join(cwd, 'src', f))
  writeFileSync(join(cwd, 'rough.mjs'), "export default { 'platform bench': () => {}, 'wine bottle': () => {} }")
  writeFileSync(join(cwd, 'room.json'), JSON.stringify(r))
  const p = spawnSync(process.execPath, [starter + 'scripts/room.mjs', '--check'], { cwd, encoding: 'utf8' })
  return p.stdout + p.stderr
}
const drop = (r, ...names) => (r.things = r.things.filter((q) => !names.includes(q.name)))
test('a station with two floors passes', (t) => assert.match(check(null, t), /PASS/))
test('gates: through them, not round them, and never one solid block', (t) => {
  assert.match(check((r) => drop(r, 'railing left'), t), /one can walk round ticket gates/)
  assert.match(check((r, q) => delete q('ticket gates').kit, t), /walk THROUGH them/)
  assert.match(check((r) => r.things.push({ name: 'long counter', kit: 'railing', at: [0, 4.6], size: [21.8, 1.1, 0.06] }), t), /nobody gets/)
})
test('every lane is free, and gates are as deep as real ones', (t) => {
  assert.match(check((r, q) => (q('service centre').at = [-3.4, 4.2]), t), /lanes of ticket gates are blocked .* by service centre/)
  assert.match(check((r, q) => (q('ticket gates').size = [9, 1, 0.5]), t), /Real ticket gates/)
})
test('a poster hangs on something', (t) => {
  const poster = (more) => (r) => r.things.push({ name: 'big poster', kit: 'picture', text: ['A'], size: [2, 2, 0.08], at: [6, 1.5], face: 'front', ...more })
  assert.match(check(poster({}), t), /big poster stands loose/)
  assert.match(check(poster({ both: true }), t), /PASS/)
})
test('the size of a kit is told along its front, the older way still works', (t) => {
  assert.match(check((r, q) => (q('bakery').size = [6, 3.2, 1.6]), t), /PASS/)
  assert.match(check((r, q) => (q('line train west').size = [36, 3.75, 2.9]), t), /PASS/)
})
test('a station has visitors', (t) => assert.match(check((r) => delete r.people, t), /NOBODY IS HERE/))
test('a sign has writing', (t) => {
  assert.match(check((r, q) => delete q('exit sign').text, t), /blank board/)
  assert.match(check((r, q) => delete q('exit sign').kit, t), /has no writing/)
})
test('an empty hall and goods on the floor are refused', (t) => {
  assert.match(check((r) => drop(r, 'hall column', 'advert', 'back advert', 'system map', 'pharmacy'), t), /EMPTY/)
  assert.match(check((r) => r.things.push({ name: 'wine bottle', size: [0.1, 0.3, 0.1], at: [2, 12] }), t), /lies on the floor/)
})
test('stairs need room, a train its pit', (t) => {
  assert.match(check((r) => (r.joins[2].at = [1.2, -14]), t), /does not fit/)
  assert.match(check((r) => (r.pits = []), t), /stands in a pit/)
})
