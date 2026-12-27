import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

test('refs CLI searches specialist domains and logs each fallback source', t => {
  const cwd = mkdtempSync(join(tmpdir(),'refs-provider-'))
  t.after(() => rmSync(cwd,{ recursive:true, force:true }))
  const fixture = fileURLToPath(new URL('../references/shots/station-01-hero-active.jpg',import.meta.url))
  writeFileSync(join(cwd,'mock.mjs'), `
import { readFileSync, appendFileSync } from 'node:fs'
const jpeg = readFileSync(process.env.FIXTURE)
globalThis.fetch = async url => {
  const u = new URL(url)
  const q = u.searchParams.get('q')
  if (u.hostname === 'images.test') return new Response(Buffer.concat([jpeg,Buffer.from(u.pathname)]),{headers:{'Content-Type':'image/jpeg'}})
  appendFileSync('calls',u.hostname + ' ' + (q||'') + '\\n')
  if (u.hostname === 'search.test') {
    if (u.searchParams.get('categories') === 'general') return Response.json({results:[{title:'stadium architecture',url:'https://architect.test/project'}]})
    if (q.startsWith('site:architect.test ')) return Response.json({results:[{title:'stadium',url:'https://architect.test/project',img_src:'https://images.test/one'}]})
    return Response.json({results:[]})
  }
  if (u.hostname === 'commons.wikimedia.org') return Response.json({query:{pages:{1:{title:'File:Stadium.jpg',imageinfo:[{mime:'image/jpeg',width:2000,height:1100,thumburl:'https://images.test/two'}]}}}})
  if (u.hostname === 'api.openverse.org') return Response.json({results:[{title:'stadium',source:'flickr',width:1700,height:1200,url:'https://images.test/three',license:'BY'}]})
  throw Error('unexpected request')
}
`)
  const tool = fileURLToPath(new URL('../starter/scripts/refs.mjs',import.meta.url))
  const run = spawnSync(process.execPath,['--import','./mock.mjs',tool,'stadium'],{
    cwd, encoding:'utf8', env:{...process.env,SEARXNG_URL:'https://search.test',FIXTURE:fixture},timeout:30000
  })
  assert.equal(run.status,0,run.stderr)
  assert.deepEqual(readFileSync(join(cwd,'calls'),'utf8').trim().split('\n').map(s => s.trim()),
    ['search.test stadium','search.test stadium architectural photography','search.test site:architect.test stadium','commons.wikimedia.org','api.openverse.org stadium'])
  const sources = readFileSync(join(cwd,'refs/sources.txt'),'utf8')
  for (const provider of ['SearXNG web','Wikimedia Commons','Openverse']) assert.ok(sources.includes('provider: '+provider))
})
