// Small things that place themselves, full shelves, and the count out of the photographs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SMALL, pieces, sameKind, shelfPlan } from '../starter/scripts/small.mjs'
const starter = new URL('../starter/', import.meta.url).pathname
const room = () => ({ style: 'small noodle bar', size: [6, 2.7, 5], floor: { is: 'tiles', colour: '#554433' }, walls: { is: 'paint', colour: '#aa8866' }, ceiling: { is: 'paint', colour: '#eeeeee' }, openings: [{ kind: 'window', wall: 'front', at: 0, width: 2, sill: 0.8, top: 2.1 }, { kind: 'door', wall: 'right', at: 1.6, width: 0.9, top: 2.1 }],
  things: [{ name: 'counter', size: [4, 0.95, 0.7], at: [0, -0.4] }, { name: 'bar stool', size: [0.36, 0.6, 0.36], at: [[-1.4, 0.3], [-0.5, 0.3], [0.4, 0.3], [1.3, 0.3]] }, { name: 'worktop', size: [3, 0.9, 0.6], against: 'back', at: 0, reach: 'no' },
    { name: 'wall rack', kit: 'shelf', fill: ['stack of bowls', 'jar', 'canister'], boards: 2, size: [1.6, 0.8, 0.3], against: 'back', at: 0.6, y: 1.3 }, { name: 'ladles', kit: 'rail', size: [1, 0.4, 0.12], against: 'back', at: -1, y: 1.4 }, { name: 'menu papers', kit: 'papers', text: ['醤油ラーメン 850円', '味噌ラーメン 900円', '餃子 400円'], size: [0.6, 0.6, 0.02], against: 'left', at: 0, y: 1.3 }] })
const run = (t, change, facts) => {
  const cwd = mkdtempSync(join(tmpdir(), 'small-')), r = room(); t.after(() => rmSync(cwd, { recursive: true })); change?.(r); mkdirSync(join(cwd, 'src'))
  for (const f of ['assets.ts', 'layout.ts', 'scene.ts']) cpSync(starter + 'src/' + f, join(cwd, 'src', f))
  writeFileSync(join(cwd, 'rough.mjs'), "export default { 'counter': () => {}, 'bar stool': () => {}, 'worktop': () => {} }"); writeFileSync(join(cwd, 'room.json'), JSON.stringify(r)); if (facts) writeFileSync(join(cwd, 'FACTS.md'), facts)
  const p = spawnSync(process.execPath, [starter + 'scripts/room.mjs', '--check'], { cwd, encoding: 'utf8' }); return p.stdout + p.stderr
}
const small = (what, o) => ({ name: what, kit: 'small', what, on: 'counter', ...o })
test('small things find their place, one before every seat or spread along the counter', (t) => {
  assert.match(run(t, (r) => r.things.push(small('noodle soup', { each: 'bar stool' }), small('glass', { each: 'bar stool' }), small('chopstick holder', { count: 3 }), small('sauce bottle', { count: 3 }), small('shaker', { count: 4 }))), /PASS  27 things/)
  assert.match(run(t, (r) => r.things.push(small('tray', { count: 40 }))), /has room for \d+ of 40/)
  assert.match(run(t, (r) => r.things.push(small('spaceship', { count: 1 }))), /is not ready\. There are: noodle soup/)
  assert.match(run(t, (r) => r.things.push(small('glass', { on: 'bridge' }))), /there is no "bridge" to stand on/)
})
test('what was counted in the photograph must be there', (t) => {
  const facts = '- Counted: counter [16]: 4 glasses, 3 chopstick holders; shelf [16]: 14 bowls, 2 jars; wall [17]: 3 menu papers\n'
  assert.match(run(t, null, facts), /TOO EMPTY.*counter: 4 glasses, you have 0/)
  assert.match(run(t, (r) => r.things.push(small('glass', { each: 'bar stool' }), small('chopstick holder', { count: 3 })), facts), /PASS/)
})
test('words, stacks and shelves', () => {
  assert.ok(sameKind('stack of bowls', 'white bowls') && sameKind('water glasses', 'glass') && !sameKind('glass door', 'glasses') && !sameKind('jar', 'bowls'))
  assert.equal(pieces('stack of bowls', 'bowls'), 7); assert.equal(pieces('stack of bowls', 'stacks of bowls'), 1)
  const W = 1.6, p = shelfPlan([W, 1.1, 0.35], { boards: 3 })
  assert.ok(p.things.length > 15 && p.things.every(([f, x]) => Math.abs(x) + SMALL[f][0] / 2 <= W / 2 + 1e-6))
})
