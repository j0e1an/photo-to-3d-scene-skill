// npm run try [-- 01 02]   The quick loop in one command: draft bake, build, photograph the given shots at 1280x720. Stops at the first error.
import { spawnSync } from 'node:child_process'
import { result, record } from './status.mjs'
const t0 = Date.now()
const only =
  process.argv
    .slice(2)
    .flatMap((a) => a.replace(/^--only=/, '').split(','))
    .filter((a) => a && !a.startsWith('-'))
    .join(',') || '01'
for (const [name, ...cmd] of [
  ['bake', 'node', 'scripts/bake.mjs', '--dirs=32', '--lights=20', '--texel=0.12', '--rays=24'],
  ['build', 'npm', 'run', '-s', 'build'],
  ['photograph', 'node', 'scripts/capture.mjs', `--only=${only}`, '--size=1280x720', '--frames=8'],
]) {
  const r = spawnSync(cmd[0], cmd.slice(1), { encoding: 'utf8', shell: process.platform === 'win32' && cmd[0] === 'npm' }),
    text = (r.stdout + r.stderr)
      .split('\n')
      .filter((l) => l.trim() && !/vite\]|\d+%|woff2|modules|rendering|gzip|computing|npm notice/.test(l))
  console.log(`== ${name}: ${r.status ? 'FAILED' : 'ok'}\n${(r.status ? text : text.slice(-6)).join('\n')}`)
  if (r.status) process.exit(1)
  if (name === 'bake') {
    // cheap here, expensive to find out in the final test
    const lint = spawnSync('npm', ['run', '-s', 'lint:probes'], { encoding: 'utf8', shell: process.platform === 'win32' })
    if (lint.status) console.log(lint.stdout.split('\n').filter((l) => /FAIL/.test(l)).join('\n') + '\nRepair this in LEVELS (src/config.ts) before the final test.')
  }
}
const book = result('photos') ?? {}, took = (Date.now() - t0) / 1000
record('photos', true, { count: (book.count ?? 0) + 1, seconds: Math.round((book.seconds ?? 0) + took) })
console.log(`Picture ${(book.count ?? 0) + 1}, ${took.toFixed(0)} s; all pictures so far ${Math.round(((book.seconds ?? 0) + took) / 60)} min. Collect several repairs for the next one.\nPhotographed: ${only}. All other pictures in shots/ are older. NOW OPEN the new one(s) and look.`)
