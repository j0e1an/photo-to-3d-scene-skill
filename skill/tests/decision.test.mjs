import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

test('revision requests block progress and approval belongs to one plan', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'scene-review-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  const tool = new URL('../starter/scripts/decision.mjs', import.meta.url)
  const run = (...args) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' })
  const state = stage => run('--input-type=module', '-e', "import {decision} from '" + tool.href + "';console.log(decision('" + stage + "').state)").stdout.trim()
  const decide = (...args) => run(fileURLToPath(tool), ...args).status
  assert.equal(decide('plan','approved','yes'), 1)
  for (const dir of ['status','refs/invented']) mkdirSync(join(cwd, dir), { recursive: true })
  for (const f of ['rough.mjs','panel.json','refs/invented/sheet.jpg','refs/invented/use.jpg']) writeFileSync(join(cwd,f), 'a')
  assert.equal(decide('plan','revise','move the door'), 0)
  assert.equal(state('plan'), 'revise')
  writeFileSync(join(cwd,'rough.mjs'), 'b')
  assert.equal(state('plan'), 'pending')
  assert.equal(decide('plan','approved','yes'), 0)
  assert.equal(state('plan'), 'approved')
  writeFileSync(join(cwd,'refs/invented/sheet.jpg'), 'new')
  assert.equal(state('plan'), 'pending')
  writeFileSync(join(cwd,'status/compare.json'), JSON.stringify({ time: 1, notes: { a: 1 } }))
  assert.equal(decide('view','revise','keep improving'), 0)
  writeFileSync(join(cwd,'status/compare.json'), JSON.stringify({ time: 2, notes: { a: 1 } }))
  assert.equal(state('view'), 'revise')
  writeFileSync(join(cwd,'status/compare.json'), JSON.stringify({ time: 3, notes: { a: 2 } }))
  assert.equal(state('view'), 'pending')
  const setup = fileURLToPath(new URL('../scripts/new-project.mjs', import.meta.url))
  writeFileSync(join(cwd,'package.json'), '{}')
  assert.equal(run(setup,cwd).status,1)
  assert.equal(existsSync(join(cwd,'src')),false)
})
