// npm run final     The last test of the short way: build, does everything stand on something, can one walk everywhere, no holes, full light, all pictures at full size.
import { spawn } from 'node:child_process'
import { record } from './status.mjs'
const run = (name, ...a) => new Promise((done) => {
  const t = Date.now(), p = spawn(process.execPath, a, { stdio: ['ignore', 'pipe', 'pipe'] })
  let text = ''
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => (text += d))
  p.on('close', (code) => {
    const lines = text.split('\n').filter((l) => /^(FAIL|STOP|ok |  ! |      )|page error/.test(l)).slice(0, 14)
    console.log(`== ${name}: ${code ? 'FAILED' : 'ok'}  ${((Date.now() - t) / 1000).toFixed(0)} s${code ? '\n' + (lines.length ? lines : text.split('\n').slice(-12)).join('\n') : ''}`)
    done(!code)
  })
})
const good = await Promise.all([run('everything is carried', 'scripts/stands.mjs'), run('one can walk to everything', 'scripts/walk.mjs'), run('no holes', 'scripts/walkaround.mjs')])
if (good.every(Boolean)) {
  good.push(await run('full light', 'scripts/bake.mjs'))
  if (good[3]) good.push(await run('types', 'node_modules/typescript/bin/tsc', '--noEmit'), await run('build', 'node_modules/vite/bin/vite.js', 'build'))
  if (good.every(Boolean)) good.push(await run('pictures', 'scripts/capture.mjs'))
}
const ok = good.length === 7 && good.every(Boolean)
record('final', ok, {})
console.log(ok ? 'PASS   OPEN all pictures in shots/ a last time.' : 'FAILED  Correct it in room.json or rough.mjs, npm run room, then again.')
process.exit(ok ? 0 : 1)
