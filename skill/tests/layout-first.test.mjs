import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { eligible } from '../starter/scripts/reference-search.mjs'

const evidence = new URL('../starter/scripts/evidence.mjs', import.meta.url).href
test('a picture painted over the own layout may lead, other generated pictures may not', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'scene-layout-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  mkdirSync(join(cwd, 'refs'))
  for (const id of ['01', '02', '03']) writeFileSync(join(cwd, `refs/${id}.jpg`), id)
  const sha = createHash('sha256').update('02').digest('hex')
  writeFileSync(join(cwd, 'refs/sources.txt'), `02.jpg | PAINTED over the own layout | sha256: ${sha}\n03.jpg | GENERATED from 01: door\n`)
  const roles = () => JSON.parse(spawnSync(process.execPath, ['--input-type=module', '-e', `import {role,usable} from ${JSON.stringify(evidence)}; console.log(JSON.stringify(['01','02','03'].map(i=>[role(i),usable(i,true)])))`], { cwd, encoding: 'utf8' }).stdout)
  const label = a => spawnSync(process.execPath, [new URL(evidence).pathname, a], { cwd, encoding: 'utf8' }).status
  writeFileSync(join(cwd, 'CHOICE.md'), '- Start (layout = a; photo = b): layout\n')
  assert.equal(label('01=concept'), 0)
  assert.equal(label('01=scene'), 0) // a mistake can be corrected
  assert.notEqual(label('03=scene'), 0)
  assert.deepEqual(roles(), [['scene', true], ['target', true], ['concept', false]])
  writeFileSync(join(cwd, 'CHOICE.md'), '- Start (layout = a; photo = b): photo\n')
  assert.equal(roles()[1][1], false)
  writeFileSync(join(cwd, 'refs/02.jpg'), 'changed')
  assert.equal(roles()[1][0], 'concept')
})
test('pictures whose address says AI are not taken as photographs', () => {
  const p = url => eligible({ url, id: '', text: url })
  for (const u of ['x.com/premium-ai-image/room.jpg', 'x.com/room-genrative-ai.jpg', 'x.com/room_generative_ai.jpg']) assert.equal(p('https://' + u), false, u)
  assert.equal(p('https://images.unsplash.com/photo-1-fair-image.jpg'), true)
})
test('the approved layout is locked while the room is built; notes may change, places may not', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'scene-lock-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  const gates = new URL('../starter/scripts/gates.mjs', import.meta.url).href, panel = new URL('../starter/scripts/panel.mjs', import.meta.url).pathname
  const plan = { style: 'x', room: { x: [-2, 2], z: [-2, 2], h: 2.5 }, camera: { pos: [0, 1.5, 1.5], look: [0, 1, 0], fov: 50 }, things: [{ name: 'sofa', size: [2, 0.8, 0.9], at: [0, 0, -1], colour: '#888888' }] }
  const save = (p) => writeFileSync(join(cwd, 'panel.json'), JSON.stringify(p)), read = () => JSON.parse(readFileSync(join(cwd, 'panel.json'), 'utf8'))
  const stamp = () => spawnSync(process.execPath, ['--input-type=module', '-e', `import {roomStamp} from ${JSON.stringify(gates)}; process.stdout.write(roomStamp())`], { cwd, encoding: 'utf8' }).stdout
  const run = (...a) => spawnSync(process.execPath, [panel, ...a], { cwd, encoding: 'utf8' }).stderr
  mkdirSync(join(cwd, 'status/locked'), { recursive: true })
  writeFileSync(join(cwd, 'CHOICE.md'), '- Start (layout = a; photo = b): layout\n')
  writeFileSync(join(cwd, 'rough.mjs'), 'export default {}')
  save(plan)
  const first = stamp()
  assert.equal(first.length, 64)
  for (const f of ['panel.json', 'rough.mjs']) writeFileSync(join(cwd, 'status/locked', f), readFileSync(join(cwd, f)))
  writeFileSync(join(cwd, 'status/locked/stamp'), first)
  save({ ...plan, style: 'other words', things: [{ ...plan.things[0], look: 'grey linen', changed: 'why' }] })
  assert.equal(stamp(), first)
  assert.doesNotMatch(run(), /layout is locked/)
  writeFileSync(join(cwd, 'rough.mjs'), 'export default { sofa: 1 }') // a repaired shape
  assert.equal(stamp(), first)
  assert.doesNotMatch(run(), /layout is locked/)
  save({ ...plan, things: [{ ...plan.things[0], at: [0.5, 0, -1] }] })
  assert.notEqual(stamp(), first)
  assert.match(run(), /layout is locked/)
  writeFileSync(join(cwd, 'CHOICE.md'), '- Start (layout = a; photo = b): layout\n- Layout change: "I am not available for questions, make every design choice yourself"\n')
  assert.match(run(), /layout is locked/)
  run('--back')
  assert.equal(read().things[0].at[0], 0)
  assert.match(readFileSync(join(cwd, 'rough.mjs'), 'utf8'), /sofa: 1/)
  save({ ...plan, things: [{ ...plan.things[0], at: [0.5, 0, -1] }] })
  writeFileSync(join(cwd, 'CHOICE.md'), '- Start (layout = a; photo = b): layout\n- Layout change: "please put the sofa half a metre to the right"\n')
  assert.doesNotMatch(run(), /layout is locked/)
})
