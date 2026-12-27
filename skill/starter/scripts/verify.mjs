// npm run verify   Everything at full quality, one line per step, full output in status/<step>.log. Takes several minutes: run it in the background or with a long timeout.
// The short tests come first: if one fails, the long photographs are not taken. Steps that passed on exactly these files are not repeated.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { result } from './status.mjs'
mkdirSync('status', { recursive: true })
const hash = createHash('sha256')
for (const dir of ['src', 'scripts', 'refs'])
  if (existsSync(dir))
    for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => `${f.parentPath}/${f.name}`)
      .sort())
      hash.update(f).update(readFileSync(f))
const now = hash.digest('hex'),
  memory = 'status/verified.json',
  passed = existsSync(memory) ? JSON.parse(readFileSync(memory, 'utf8')) : {}
let failed = 0
for (const [name, args] of [
  ['bake', ['bake']],
  ['light', ['lint:probes']],
  ['build', ['build']],
  ['check', ['check']],
  ...(existsSync('panel.json') && existsSync('rough.mjs') && !existsSync('IMPROVE.md') ? [['judge', ['judge']]] : []),
  ['walkaround', ['walkaround']],
  ['stands', ['stands']],
  ['objects', ['objects']],
  ['flicker', ['flicker']],
  ['around', ['around']],
  ['capture', ['capture']],
  ['compare', ['compare']],
  ['webgpu', ['capture', '--', '--backend=webgpu', '--size=1280x720', '--only=01']],
]) {
  if (failed && name === 'capture') {
    console.log('STOP  Repair the failed step(s) first. The long photographs are not taken before that.')
    break
  }
  const last = result(name)
  // draft tools may have overwritten a result since: then the step is done again
  if (passed[name] === now && (name === 'build' || (last?.ok && last.fresh && (name !== 'bake' || last.full)))) {
    console.log(`ok    ${name}  already passed on these files`)
    continue
  }
  const t = Date.now(),
    r = spawnSync('npm', ['run', '-s', ...args], { encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 1 << 28 }),
    out = r.stdout + r.stderr
  writeFileSync(`status/${name}.log`, out)
  console.log(`${r.status === 0 ? 'ok  ' : 'FAIL'}  ${name}  ${((Date.now() - t) / 1000).toFixed(0)} s`)
  if (r.status === 0) {
    // a new bake makes everything after it out of date
    if (name === 'bake') for (const k in passed) delete passed[k]
    passed[name] = now
    writeFileSync(memory, JSON.stringify(passed))
  } else {
    failed++
    console.log(
      out
        .split('\n')
        .filter((l) => /FAIL|!|TOO|emptiest|rror/.test(l))
        .slice(0, 12)
        .map((l) => '        ' + l.trim().slice(0, 240))
        .join('\n'),
    )
    if (['bake', 'build'].includes(name)) break
  }
}
console.log(failed ? `FAILED: ${failed} step(s). Complete output is in status/*.log` : 'PASS')
process.exit(failed ? 1 : 0)
