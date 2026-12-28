import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const starter = new URL('../starter/', import.meta.url).pathname, script = starter + 'scripts/room.mjs'
const names = ['cabinets', 'table', 'shelf', 'sofa', 'jug', 'bowl', 'lamp']
const base = () => ({
  size: [4.4, 2.6, 5], walls: { colour: '#eeebe4' },
  openings: [{ kind: 'window', wall: 'left', at: 0, width: 1.6, sill: 1, top: 2.2 }, { kind: 'door', wall: 'front', at: 1.4, width: 0.9 }],
  things: [
    { name: 'cabinets', size: [3, 0.92, 0.62], against: 'back', at: 0 },
    { name: 'table', size: [1.4, 0.75, 0.8], at: [0, 0] },
    { name: 'shelf', size: [0.35, 1.8, 1], against: 'right', at: -0.4 },
    { name: 'sofa', size: [1.8, 0.8, 0.9], against: ['front', 'left'] },
    { name: 'jug', size: [0.2, 0.4, 0.2], on: 'cabinets', at: [1, -2.2] },
    { name: 'bowl', size: [0.3, 0.1, 0.3], on: 'table', at: [0, 0] },
    { name: 'lamp', size: [0.4, 0.8, 0.4], at: [0, 0], hangs: true },
  ],
})
const check = (change, t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'room-')), r = base()
  t.after(() => rmSync(cwd, { recursive: true }))
  change?.(r)
  mkdirSync(join(cwd, 'src'))
  for (const f of ['assets.ts', 'layout.ts', 'scene.ts']) cpSync(starter + 'src/' + f, join(cwd, 'src', f))
  writeFileSync(join(cwd, 'rough.mjs'), `export default {\n${names.map((n) => `  ${n}: (k) => {},`).join('\n')}\n}`)
  writeFileSync(join(cwd, 'room.json'), JSON.stringify(r))
  const p = spawnSync(process.execPath, [script, '--check'], { cwd, encoding: 'utf8' })
  return p.stdout + p.stderr
}
const thing = (r, n) => r.things.find((t) => t.name === n)
test('a good room passes', (t) => assert.match(check(null, t), /PASS {2}7 things/))
test('faults of the plan are named', (t) => {
  assert.match(check((r) => (thing(r, 'table').at = [0, -1.9]), t), /cabinets .* and table .* stand in each other/)
  assert.match(check((r) => (thing(r, 'bowl').at = [2, 2]), t), /bowl .* is not over "table"/)
  assert.match(check((r) => (thing(r, 'lamp').hangs = false, (thing(r, 'lamp').y = 1.5)), t), /lamp floats/)
  assert.match(check((r) => (thing(r, 'sofa').against = ['front', 'right']), t), /sofa stands in the way of the door/)
  assert.match(check((r) => (thing(r, 'shelf').against = 'left'), t), /shelf covers the window/)
  assert.match(check((r) => r.openings.pop(), t), /no door/)
  assert.match(check((r) => (thing(r, 'shelf').name = 'blackboard', thing(r, 'blackboard').size[1] = 1.1), t), /blackboard: hangs on the wall but has no "y"/)
  assert.match(check((r) => (thing(r, 'jug').name = 'fig tree'), t), /drawn plant looks like a toy/)
  assert.match(check((r) => (thing(r, 'jug').name = 'kettle'), t), /no model and no function 'kettle'/)
  assert.match(check((r) => (thing(r, 'jug').model = 'abo_none'), t), /is not downloaded/)
})
