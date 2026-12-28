// The sizes of the real place (refs/measure/measured.json), own cameras, and things that stand wrong.
import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const starter = new URL('../starter/', import.meta.url).pathname, good = readFileSync(new URL('station.json', import.meta.url), 'utf8')
const check = (change, t, things) => {
  const cwd = mkdtempSync(join(tmpdir(), 'measure-')), r = JSON.parse(good)
  t.after(() => rmSync(cwd, { recursive: true }))
  change?.(r, (n) => r.things.find((q) => q.name === n))
  mkdirSync(join(cwd, 'src'))
  if (things) { mkdirSync(join(cwd, 'refs/measure'), { recursive: true }); writeFileSync(join(cwd, 'refs/measure/measured.json'), JSON.stringify({ '07': { things } })) }
  for (const f of ['assets.ts', 'layout.ts', 'scene.ts']) cpSync(starter + 'src/' + f, join(cwd, 'src', f))
  writeFileSync(join(cwd, 'rough.mjs'), "export default { 'platform bench': () => {}, 'wine bottle': () => {} }")
  writeFileSync(join(cwd, 'room.json'), JSON.stringify(r))
  const p = spawnSync(process.execPath, [starter + 'scripts/room.mjs', '--check'], { cwd, encoding: 'utf8' })
  return p.stdout + p.stderr
}
const gate = (r) => r.things.find((q) => q.kit === 'gates')
test('a thing has the size that was measured', (t) => {
  const h = gate(JSON.parse(good)).size[1]
  assert.match(check((r) => (gate(r).measured = '07 gate'), t, [{ name: 'gate', width: 0.3, height: h }]), /PASS/)
  assert.match(check((r) => (gate(r).measured = '07 gate'), t, [{ name: 'gate', width: 0.3, height: h * 2 }]), /in the photograph it is/)
  assert.match(check((r) => (gate(r).measured = '07 door'), t, [{ name: 'gate', width: 0.3, height: h }]), /is not in refs\/measure/)
  assert.match(check(null, t, ['a', 'b', 'c', 'd', 'e'].map((name) => ({ name, width: 1, height: 1 }))), /only 0 things say "measured"/)
})
test('nothing stands before the stairs, no machine again and again, no lost bag', (t) => {
  const r0 = JSON.parse(good), j = r0.joins[0], d = j.to === 'back' ? -1 : 1
  assert.match(check((r) => r.things.push({ name: 'line board', kit: 'sign', both: true, text: ['x'], size: [1, 1.8, 0.1], at: [j.at[0], j.at[1] - d * 1.4] }), t), /line board stands in the way at the upper end/)
  assert.match(check((r) => { for (let i = 0; i < 3; i++) r.things.push({ name: 'drinks ' + i, kit: 'machines', text: ['Drinks'], size: [2, 2, 0.7], at: [0, 12 + i] }) }, t), /3 times the same machines/)
  assert.match(check((r) => r.things.push({ name: 'blue backpack', kit: 'column', size: [0.5, 0.5, 0.5], at: [3, 9] }), t), /blue backpack lies alone/)
})
test('own cameras for the other pictures', (t) => {
  assert.match(check((r) => (r.views = { below: { at: [2, 5], look: [2, -5], level: 'below' } }), t), /PASS|inside of/)
  assert.match(check((r) => (r.views = { below: { at: [200, 5], look: [2, -5], level: 'below' } }), t), /outside of the room/)
})
