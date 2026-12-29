// Shapes with a missing number, notices on furniture, wrong measurements, small colour corrections.
import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const root = new URL('../', import.meta.url).pathname, starter = root + 'starter/', example = root + 'references/examples/ramen-counter/'
const check = (t, change, measured) => {
  const cwd = mkdtempSync(join(tmpdir(), 'lively-')), r = JSON.parse(readFileSync(example + 'room.json', 'utf8')); t.after(() => rmSync(cwd, { recursive: true }))
  mkdirSync(join(cwd, 'src')); change?.(r, (n) => r.things.find((q) => q.name === n))
  if (measured) { mkdirSync(join(cwd, 'refs/measure'), { recursive: true }); writeFileSync(join(cwd, 'refs/measure/measured.json'), JSON.stringify(measured)) } else for (const q of r.things) { delete q.measured; delete q.but }
  for (const f of ['assets.ts', 'layout.ts', 'scene.ts']) cpSync(starter + 'src/' + f, join(cwd, 'src', f))
  writeFileSync(join(cwd, 'rough.mjs'), `export default { ${r.things.filter((q) => !q.kit && !q.model).map((q) => `${JSON.stringify(q.name)}: () => {}`).join(', ')} }`); writeFileSync(join(cwd, 'room.json'), JSON.stringify(r))
  const p = spawnSync(process.execPath, [starter + 'scripts/room.mjs', '--check'], { cwd, encoding: 'utf8' }); return p.stdout + p.stderr
}
test('the finished example passes its own check, notices hang on the front of the counter', (t) => {
  assert.match(check(t), /PASS/)
  assert.match(check(t, (r, q) => { q('ledge notice 1').at = [1.4, 0.4] }), /ledge notice 1 (stands loose|floats)/)
})
test('a wrong measurement is overruled only by a reason', (t) => {
  const m = { 16: { things: [{ name: 'counter front', width: 1.28, height: 0.11, foot: 0 }] } }, only = (but) => (r) => { for (const q of r.things) if (q.name !== 'long counter') { delete q.measured; delete q.but } else but ? (q.but = but) : delete q.but }
  assert.match(check(t, only(), m), /in the photograph it is 0\.11 m\. If the box/)
  assert.match(check(t, only('no'), m), /in the photograph it is 0\.11 m/)
  assert.match(check(t, only('the box lies over a guest, not the counter'), m), /not as measured, because the box/)
})
test('cupboards take a unit without a width, however it is written', { skip: !existsSync(starter + 'node_modules/three') }, async () => {
  const T = await import(createRequire(starter + 'package.json').resolve('three').replace(/three\.cjs$/, 'three.module.js')), { kit } = await import(starter + 'scripts/rough-kit.mjs'), g = new T.Group()
  kit(g).cabinets(3, 0.9, 0.6, { units: [['doors', 0.8], ['drawers', 0.7], ['doors']] }); g.updateMatrixWorld(true)
  let n = 0; g.traverse((m) => { if (m.isMesh) (n++, assert.ok([...m.matrixWorld.elements, ...m.geometry.attributes.position.array].every(Number.isFinite))) }); assert.ok(n > 20)
})
