import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { never, fact, items, FORM } from '../starter/scripts/known.mjs'
const here = process.cwd()
function facts(text) { const d = mkdtempSync(join(tmpdir(), 'facts-')); process.chdir(d); writeFileSync('FACTS.md', text) }
test('things that the real place never has are refused, on the right floor only', () => {
  facts('- **Never there:** below: vending machines [user]; newspaper machines [user]; carpets [S1]\n- Unmistakable: red tiles [S2]\n')
  assert.ok(never({ name: 'news row', kit: 'machines', text: ['報刊', 'News'] }, 1))
  assert.ok(never({ name: 'news machines', kit: 'machines', text: ['Newspaper'] }, 0))
  assert.equal(never({ name: 'snack row', kit: 'machines', text: ['Snacks'] }, 0), undefined)
  assert.equal(never({ name: 'ticket machines', kit: 'machines', text: ['Tickets'] }, 1), undefined)
  assert.equal(never({ name: 'bench', model: 'bench' }, 1), undefined)
  assert.equal(fact('Unmistakable'), 'red tiles [S2]'); assert.equal(items('Never there').length, 3)
  facts(FORM); assert.equal(fact('Unmistakable'), ''); process.chdir(here)
})
test('only public places have to be looked up', () => {
  const src = readFileSync(new URL('../starter/scripts/next-assets.mjs', import.meta.url), 'utf8'), r = eval(src.match(/const PUBLIC = (\/.*\/i)\.test/)[1])
  for (const s of ['Hong Kong MTR station with two floors', 'a Japanese classroom', 'ramen restaurant', 'the lobby of a hotel']) assert.ok(r.test(s), s)
  for (const s of ['modern kitchen with a breakfast bar', 'bedroom with a platform bed', 'kitchen with a coffee station', 'garage workshop', 'cozy living room']) assert.ok(!r.test(s), s)
})
