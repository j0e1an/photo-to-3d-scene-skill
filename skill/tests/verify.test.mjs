import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

test('repeating a failed check cannot earn a pass and edited inputs invalidate passes', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'scene-verify-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  mkdirSync(join(cwd,'src'))
  const verify = fileURLToPath(new URL('../starter/scripts/verify.mjs', import.meta.url))
  const shim = join(cwd,'simulate.mjs')
  writeFileSync(shim, `
import cp from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
cp.spawnSync = (bin,args) => {
  const failed = args[2] === process.env.FAIL_TEST
  return { status: failed ? 1 : 0, stdout: failed ? 'FAIL' : '', stderr: '' }
}
syncBuiltinESMExports()
`)
  const run = fail => spawnSync(process.execPath, ['--import','./simulate.mjs',verify], { cwd, encoding:'utf8', env:{...process.env, FAIL_TEST:fail} })
  const final = () => JSON.parse(readFileSync(join(cwd,'status/final.json')))
  for (let i = 0; i < 3; i++) {
    assert.equal(run('flicker').status,1)
    assert.equal(final().ok, false)
    assert.equal(final().done, i === 2) // it ends after the last round, but never as a pass
  }
  assert.ok(final().known.flicker)
  assert.equal(run('').status,0)
  assert.equal(final().done,true)
  writeFileSync(join(cwd,'src/test.ts'),'changed')
  assert.equal(run('check').status,1)
  writeFileSync(join(cwd,'src/test.ts'),'changed again')
  assert.equal(run('lint:probes').status,1)
  assert.equal(final().done,false)
})
