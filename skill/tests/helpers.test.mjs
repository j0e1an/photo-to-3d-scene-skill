// Several helpers build models at the same time: nobody erases what another one has registered.
import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const starter = new URL('../starter/', import.meta.url).pathname
const place = (t) => { const cwd = mkdtempSync(join(tmpdir(), 'helpers-')); t.after(() => rmSync(cwd, { recursive: true })); mkdirSync(join(cwd, 'src')); cpSync(starter + 'src/assets.ts', join(cwd, 'src/assets.ts')); return cwd }
const run = (cwd, code) => new Promise((ok, no) => { let e = ''; const p = spawn(process.execPath, ['--input-type=module', '-e', `import { readAssets, writeAssets } from ${JSON.stringify(starter + 'scripts/asset-list.mjs')}; const wait = (ms) => new Promise((r) => setTimeout(r, ms)); ${code}`], { cwd }); p.stderr.on('data', (d) => (e += d)); p.on('close', (c) => (c ? no(new Error(e)) : ok())) })
const models = (cwd) => JSON.parse(readFileSync(join(cwd, 'src/assets.ts'), 'utf8').match(/^export const MODELS: [^=]*= (.*)$/m)[1])
test('twelve helpers at once, all their models are in the list', async (t) => {
  const cwd = place(t), had = Object.keys(models(cwd)).length
  await Promise.all(Array.from({ length: 12 }, (_, i) => run(cwd, `const A = readAssets(); await wait(400); A.MODELS.thing_${i} = { name: 'x', file: 'made/thing_${i}.glb' }; writeAssets(A)`)))
  const m = models(cwd); for (let i = 0; i < 12; i++) assert.ok(m['thing_' + i], 'thing_' + i)
  assert.equal(Object.keys(m).length, had + 12); assert.ok(!existsSync(join(cwd, 'src/assets.ts.lock')))
})
test('taking one away and changing one touch nothing else; a lock left behind does not stop the work', async (t) => {
  const cwd = place(t); await run(cwd, `const A = readAssets(); for (const k of ['a', 'b', 'c']) A.MODELS[k] = { name: k, file: k }; writeAssets(A)`)
  mkdirSync(join(cwd, 'src/assets.ts.lock')); utimesSync(join(cwd, 'src/assets.ts.lock'), 1, 1)
  await run(cwd, `const A = readAssets(), B = readAssets(); delete A.MODELS.a; B.MODELS.b.name = 'new'; writeAssets(A); writeAssets(B)`)
  const m = models(cwd); assert.ok(!m.a); assert.equal(m.b.name, 'new'); assert.equal(m.c.name, 'c')
})
