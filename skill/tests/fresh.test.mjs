// The one who leads and the helpers with an empty memory: tasks, answers, and the guide that waits for them.
import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const starter = new URL('../starter/', import.meta.url).pathname
const project = (t, who, fake) => {
  const d = mkdtempSync(join(tmpdir(), 'fresh-')); t.after(() => rmSync(d, { recursive: true, force: true }))
  for (const f of ['src', 'scripts', 'package.json', 'CHOICE.md']) cpSync(starter + f, join(d, f), { recursive: true })
  mkdirSync(join(d, 'refs/mine'), { recursive: true }); writeFileSync(join(d, 'refs/mine/a.jpg'), 'x'); writeFileSync(join(d, 'refs/07.jpg'), 'x')
  let c = readFileSync(join(d, 'CHOICE.md'), 'utf8'); const set = (k, v) => { c = c.replace(new RegExp(`^(- ${k}.*: )___$`, 'm'), (_, a) => a + v) }
  set('Asked for own photographs', 'yes, this one'); set('Wishes', 'a small kitchen; a round table'); if (who) set('Helper', who); writeFileSync(join(d, 'CHOICE.md'), c)
  if (fake) { mkdirSync(join(d, 'bin')); writeFileSync(join(d, 'bin/pi'), '#!/bin/sh\n' + fake); chmodSync(join(d, 'bin/pi'), 0o755) }
  const run = (s, ...a) => { const p = spawnSync(process.execPath, ['scripts/' + s, ...a], { cwd: d, encoding: 'utf8', env: { ...process.env, PATH: join(d, 'bin') + ':' + process.env.PATH } }); return p.stdout + p.stderr }
  return { d, run }
}
/** what Pi prints with --mode json */
const says = (t) => `cat <<'X'\n{"type":"tool_execution_start","toolName":"bash","args":{"command":"npm run room"}}\n${JSON.stringify({ type: 'message_end', message: { role: 'assistant', content: [{ type: 'text', text: t }] } })}\nX`
const LONG = 'picture 1, left: the arm is missing, it must reach to the needle. '.repeat(4)
test('the guide asks who helps, then sends the photographs to somebody who counts', (t) => {
  assert.match(project(t).run('next.mjs'), /who looks with fresh eyes/)
  assert.match(project(t, 'rm -rf x; pi').run('next.mjs'), /cannot be started/)
  assert.match(project(t, 'subagent').run('next.mjs'), /fresh eyes count/)
  assert.doesNotMatch(project(t, 'none').run('next.mjs'), /FRESH EYES|fresh eyes|npm run fresh/)
})
test('a subagent gets a task; only its answer lets the guide go on', (t) => {
  const { d, run } = project(t, 'subagent')
  assert.match(run('fresh.mjs', 'facts'), /START A SUBAGENT/); assert.match(readFileSync(join(d, 'fresh/facts.md'), 'utf8'), /refs\/mine\/a\.jpg/)
  assert.match(run('next.mjs'), /fresh eyes count/)
  writeFileSync(join(d, 'fresh/facts.txt'), LONG); assert.match(run('next.mjs'), /STEP 3 of 7/)
  run('fresh.mjs', 'facts'); assert.ok(!existsSync(join(d, 'fresh/facts.txt')), 'an old answer does not count for a new question')
})
test('a command is started, judges get no tools and the pictures, builders get tools', { skip: process.platform === 'win32' }, (t) => {
  const { d, run } = project(t, 'pi --provider p --model m-1', `echo "$@" > args.txt\n${says(LONG + 'Mark: 3 of 10')}`)
  assert.match(run('fresh.mjs', 'object', 'sewing machine', 'refs/07.jpg', 'refs/mine/a.jpg'), /Mark: 3 of 10[\s\S]*NEW helper/)
  assert.match(readFileSync(join(d, 'args.txt'), 'utf8'), /--provider p --model m-1 -p --mode json --no-session -ns -nt @fresh\/object-sewing-machine\.md @refs\/07\.jpg @refs\/mine\/a\.jpg/)
  assert.match(readFileSync(join(d, 'fresh/live.log'), 'utf8'), /HELPER: object-sewing-machine[\s\S]*bash: npm run room[\s\S]*finished after/, 'people can watch')
  run('fresh.mjs', 'build', 'sewing machine', 'refs/07.jpg', '--with=sculta')
  assert.doesNotMatch(readFileSync(join(d, 'args.txt'), 'utf8'), /-nt/)
  assert.match(readFileSync(join(d, 'fresh/build-sewing-machine.md'), 'utf8'), /models\/sewing_machine\.sculta[\s\S]*stranger found these faults[\s\S]*the arm is missing/)
})
test('who changes a file that is not its part is named; a silent helper is no answer', { skip: process.platform === 'win32' }, (t) => {
  const a = project(t, 'pi', `echo x >> src/scene.ts; echo '{}' > room.json; ${says(LONG)}`)
  const said = a.run('fresh.mjs', 'plan'); assert.match(said, /also changed src\/scene\.ts/); assert.doesNotMatch(said, /changed[^\n]*room\.json/)
  const b = project(t, 'pi', 'echo no'); assert.match(b.run('fresh.mjs', 'plan'), /gave no answer/); assert.ok(!existsSync(join(b.d, 'fresh/plan.txt')))
})
test('helpers start no helpers', (t) => {
  const { d } = project(t, 'subagent'), p = spawnSync(process.execPath, ['scripts/fresh.mjs', 'facts'], { cwd: d, encoding: 'utf8', env: { ...process.env, FRESH_HELPER: '1' } }); assert.match(p.stderr, /You are a helper yourself/)
})
test('the guides a helper reads are inside of the project and up to date', () => {
  for (const f of ['light-and-water.md', 'engine-guide.md']) assert.equal(readFileSync(starter + 'guides/' + f, 'utf8'), readFileSync(new URL('../references/' + f, import.meta.url), 'utf8'), `copy references/${f} to starter/guides/`)
})
test('a helper that hangs is ended, with everything it started', { skip: process.platform === 'win32' }, (t) => {
  const { d } = project(t, 'pi', 'echo "{}"; exec sleep 60'), t0 = Date.now()
  const p = spawnSync(process.execPath, ['scripts/fresh.mjs', 'light'], { cwd: d, encoding: 'utf8', env: { ...process.env, FRESH_QUIET: '2', PATH: join(d, 'bin') + ':' + process.env.PATH } })
  assert.match(p.stdout + p.stderr, /start the same helper again[\s\S]*no answer in time/); assert.ok(Date.now() - t0 < 20000)
})
