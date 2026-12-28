import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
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
