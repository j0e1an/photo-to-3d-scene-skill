import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collect, eligible, score } from '../starter/scripts/reference-search.mjs'

const image = (id, text = 'stadium') => ({ id, text, url: 'https://example.org/' + id })
const download = async p => ({ bytes: Buffer.from(p.id), width: 1700, height: 1000 })

test('six downloads stop the search before secondary providers', async () => {
  const first = async () => ({ list: Array.from({length: 6}, (_, i) => image(String(i))) })
  const files = await collect('stadium', [], [['images',first],['web',() => assert.fail()]],download)
  assert.equal(files.length,6)
  assert.ok(files.every(f => f.provider === 'images'))
})
test('failed, duplicate, generated, undersized and portrait images trigger ordered fallback', async () => {
  const calls = []
  const providers = [
    ['images',[image('bad'),image('low'),image('a'),image('duplicate'),image('portrait'),image('fake','3D rendering')]],
    ['web',[]],['commons',[image('b')]],['openverse',[image('c')]]
  ].map(([name,list]) => [name,async () => { calls.push(name); return { list } }])
  const files = await collect('stadium wide view',[],providers,async p => {
    if (p.id === 'bad') return null
    if (p.id === 'low') return {width:500,height:400}
    if (p.id === 'duplicate') return download(image('a'))
    if (p.id === 'portrait') return {width:1500,height:2200}
    return download(p)
  })
  assert.deepEqual(calls,['images','web','commons','openverse'])
  assert.deepEqual(files.map(f => f.id),['a','b','c'])
})
test('metadata, framing, exposure and subject guide provisional rank', () => {
  const wide = image('1','stadium wide overview')
  const detail = image('2','stadium close-up')
  assert.ok(score(wide,'stadium') > score(detail,'stadium'))
  assert.ok(score(wide,'stadium detail') < score(detail,'stadium detail'))
  assert.ok(score(wide,'stadium') > score({...wide,clipped:0.6},'stadium'))
  assert.ok(score(wide,'stadium') < score({...wide,width:2200,height:1300},'stadium'))
  assert.ok(score(detail,'stadium',['close-up']) > score(wide,'stadium',['close-up']))
  assert.equal(eligible(image('3','AI-generated picture')),false)
})
