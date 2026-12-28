// npm run verify   The final test at full quality, one line per step, full output in status/<step>.log. Use a long timeout or run it in the background.
// With identical inputs it repeats only failed checks. Changed inputs require fresh passes (npm run verify -- --all repeats everything).
// Small faults of beauty (few parts, a little shimmer) hold it up for two rounds only, everything else for five. What remains is KNOWN and goes to the user.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { checkedPanel, matched } from './gates.mjs'
import { record } from './status.mjs'

mkdirSync('status', { recursive: true })
const reconstruction = existsSync('panel.json') || existsSync('match.json')
if (reconstruction) {
  const main = existsSync('CHOICE.md') && readFileSync('CHOICE.md','utf8').match(/^- Main photograph.*?: .*?(\d\d)/m)?.[1]
  if (!matched(main) || !checkedPanel()) {
    record('final', false, { done: false, known: { camera: ['Camera or panel missing, failed or stale'] } })
    console.error('INCOMPLETE: run npm run next. Require a current official match and an unobstructed panel before final verification.')
    process.exit(1)
  }
}
const hash = createHash('sha256')
for (const dir of ['src', 'scripts', 'refs', 'models'])
  if (existsSync(dir))
    for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => `${f.parentPath}/${f.name}`)
      .sort())
      hash.update(f).update(readFileSync(f))
for (const file of ['panel.json', 'rough.mjs', 'match.json', 'materials.json', 'finish.json', 'CHOICE.md', 'BRIEF.md', 'package-lock.json'])
  if (existsSync(file)) hash.update(file).update(readFileSync(file))
const now = hash.digest('hex'),
  memory = 'status/verified.json',
  read = () => { try { const s = JSON.parse(readFileSync(memory, 'utf8')); return s.ok ? s : null } catch { return null } }
let s = read()
// a new final test: asked for, or the last one had come to its end and the scene was changed since
if (!s || process.argv.includes('--all') || (s.done && (s.done !== now || Object.keys(s.known ?? {}).length))) s = { rounds: 0, ok: {} }
const again = s.rounds > 0 && !s.done
if (s.done !== now) (s.rounds++, (s.known = {}))
s.known ??= {}
const keep = () => writeFileSync(memory, JSON.stringify(s)),
  SOFT = ['objects', 'flicker', 'stands', 'around', 'compare', 'webgpu'],
  run = (name, args) => {
    const t = Date.now(),
      r = spawnSync('npm', ['run', '-s', ...args], { encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 1 << 28 }),
      out = r.stdout + r.stderr,
      good = r.status === 0
    writeFileSync(`status/${name}.log`, out)
    const known = !good && (SOFT.includes(name) ? s.rounds > 2 : s.rounds > 5 && !['bake', 'build', 'capture'].includes(name))
    console.log(`${good ? 'ok   ' : known ? 'KNOWN' : 'FAIL '} ${name}  ${((Date.now() - t) / 1000).toFixed(0)} s`)
    if (good) s.ok[name] = now
    else {
      const lines = out.split('\n').filter((l) => /FAIL|!|TOO|emptiest|rror/.test(l)).slice(0, 12).map((l) => l.trim().slice(0, 240))
      console.log(lines.map((l) => '        ' + l).join('\n'))
      delete s.ok[name]
      if (known) s.known[name] = lines.slice(0, 4)
    }
    keep()
    return good || known
  },
  end = (failed) => {
    const unresolved = Object.keys(s.known)
    const passed = !failed && !unresolved.length
    // faults that stayed after all rounds end the test, but never as a pass: they go to the user by name
    if (!failed) s.done = now
    keep()
    record('final', passed, { done: !failed, rounds: s.rounds, known: s.known })
    console.log(failed ? `FAILED: ${failed} step(s), round ${s.rounds}. Repair ONLY these, all in one go, then npm run verify again: it repeats only them. Complete output is in status/*.log` : unresolved.length ? `ENDED WITH KNOWN FAULTS (${unresolved.join(', ')}): not a pass. Stop repairing them, go on with npm run next and tell the user.` : 'PASS')
    process.exit(passed ? 0 : 1)
  }
if (s.done === now) { console.log('ok    already tested on exactly these files'); end(0) }
if (again) console.log(`Round ${s.rounds}: what passed before is not repeated.`)
let failed = 0
const first = s.ok.bake !== now
if (first && !run('bake', ['bake'])) end(1)
if (s.ok.build !== now && !run('build', ['build'])) end(1)
for (const [name, args] of [
  ...(reconstruction ? [['plan',['plan']], ['blockout',['match','--','scene']]] : []),
  ['light', ['lint:probes']],
  ['check', ['check']],
  ...(existsSync('panel.json') && existsSync('rough.mjs') && !existsSync('IMPROVE.md') ? [['judge', ['judge']]] : []),
  ['walk', ['walk']],
  ['walkaround', ['walkaround']],
  ['stands', ['stands']],
  ['objects', ['objects', '--', '--new']],
  ['flicker', ['flicker']],
  ['around', ['around']],
]) {
  // Only reuse a successful check on the identical input set.
  if (s.ok[name] === now) { console.log(`ok    ${name}  passed in this final test`); continue }
  if (!run(name, args)) failed++
}
if (failed) end(failed)
// the photographs come last, with light that belongs to exactly this scene
if (s.ok.bake !== now && (!run('bake', ['bake']) || !run('build', ['build']))) end(1)
for (const [name, args] of [
  ['capture', ['capture']],
  ['compare', ['compare']],
  ...(reconstruction ? [['inspection',['inspect','--','--final']]] : []),
  ['webgpu', ['capture', '--', '--backend=webgpu', '--size=1280x720', '--only=01']],
]) if (s.ok[name] !== now && !run(name, args)) failed++
end(failed)
