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
