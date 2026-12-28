import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

test('only reviewed originals can anchor reconstruction', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'scene-evidence-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  const path = f => join(cwd, f)
  const run = (script, ...args) => {
    const r = spawnSync(process.execPath, [fileURLToPath(new URL('../starter/scripts/' + script + '.mjs', import.meta.url)), ...args], { cwd, encoding: 'utf8' })
    return { code: r.status, text: r.stdout + r.stderr }
  }
  const ok = (...args) => {
    const r = run(...args)
    assert.equal(r.code, 0, r.text)
    return r.text
  }
  for (const dir of ['refs/mine', 'status', 'src']) mkdirSync(path(dir), { recursive: true })
  const jpg = new URL('../references/shots/station-01-hero-active.jpg', import.meta.url)
  copyFileSync(jpg, path('refs/mine/input.jpg'))
  ok('refs')
  writeFileSync(path('status/draft.json'), JSON.stringify({ ok: true }))
  copyFileSync(new URL('../starter/REFERENCE.md', import.meta.url), path('REFERENCE.md'))
  const choice = readFileSync(new URL('../starter/CHOICE.md', import.meta.url), 'utf8').replace(/(- Start.*: )assets$/m, '$1layout').replace('___', 'pool = pool (01); extra door = west [DESIGN]').replace('___', 'use mine').replace('___','yes').replace('___','01').replace('___','01').replace('___','door')
  writeFileSync(path('CHOICE.md'), choice)
  assert.match(ok('next'), /check the sources/)
  assert.match(run('match', 'grid').text, /unreviewed/)
  ok('evidence','01=scene')
  assert.match(ok('next'), /Required changes beyond the main photo: extra door/)
  writeFileSync(path('BRIEF.md'), '## Objects\n| chair | 1 | floor | 01 | legs | open |\n')
  ok('item','chair','--crop=01:0,0,50,50')
  assert.ok(existsSync(path('refs/items/chair.jpg.source.json')))
  ok('views','chair','--front=item','--side=01','--back=01','--top=01')
  assert.ok(existsSync(path('refs/items/chair/front-real.jpg.source.json')))
  ok('match', 'grid')
  ok('match', 'grid', '--zoom=30,60')
  assert.ok(existsSync(path('shots/match/01-zoom-30-60.jpg')))
  assert.notEqual(run('match','grid','--zoom=12,110').code, 0)
  assert.ok(existsSync(path('shots/match/grid.jpg')))
  copyFileSync(jpg, path('refs/mine/edit-01.jpg'))
  ok('refs','--to=01','--add=door')
  assert.equal(existsSync(path('refs/02.jpg')), false)
  assert.equal(readdirSync(path('refs/concepts')).length, 2)
  copyFileSync(jpg, path('refs/02.jpg'))
  writeFileSync(path('refs/sources.txt'), '02.jpg | GENERATED from 01: door | not a real photograph\n', { flag: 'a' })
  assert.notEqual(run('evidence','02=scene').code, 0)
  writeFileSync(path('CHOICE.md'), choice.replace('(one number): 01', '(one number): 02'))
  assert.match(ok('next'), /choose an original/)
  assert.match(run('match','grid').text, /is concept/)
  assert.match(run('item','chair','--crop=02:0,0,50,50').text, /is concept/)
  ok('evidence', '01=detail')
  writeFileSync(path('CHOICE.md'), choice)
  assert.match(run('match','grid').text, /is detail/)
  writeFileSync(path('refs/01.jpg'), 'replaced')
  assert.match(run('photo3d','chair','--photo=refs/items/chair.jpg').text, /unverified/)
  assert.match(run('match','grid').text, /unreviewed/)
})
