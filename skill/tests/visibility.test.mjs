import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../starter/node_modules/three/build/three.module.js'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { auditView, viewFaults } from '../starter/scripts/visibility.mjs'

const root = fileURLToPath(new URL('../starter/', import.meta.url))


test('a stand between the camera and the court invalidates otherwise aligned points', () => {
  const c = new T.PerspectiveCamera(60,1,0.05,100)
  const court = Array.from({length:16},(_,i) => ({ name:String(i), at:[i%4-1.5,Math.floor(i/4)-1.5,-15] }))
  const stand = new T.Group()
  stand.name = 'east stand'
  stand.add(new T.Mesh(new T.BoxGeometry(8,8,1),new T.MeshBasicMaterial()))
  stand.position.z = -2
  stand.updateMatrixWorld()
  const blocked = auditView(T,c,[stand],court)
  assert.equal(blocked.blocked.length,16)
  assert.equal(blocked.dominant,'east stand')
  assert.match(viewFaults(blocked,0).join(' '),/16\/16 landmarks blocked/)
  stand.position.z = -18
  stand.updateMatrixWorld()
  assert.deepEqual(viewFaults(auditView(T,c,[stand],court),0),[])
  stand.position.z = -2
  stand.updateMatrixWorld()
  stand.children[0].material.transparent = true
  stand.children[0].material.opacity = 0.15
  assert.deepEqual(viewFaults(auditView(T,c,[stand],court),0),[])
})

test('actual visitor entry must reach the bench through a physical gap', t => {
  const cwd = mkdtempSync(join(root,'test-access-'))
  t.after(() => rmSync(cwd,{recursive:true,force:true}))
  mkdirSync(join(cwd,'src/engine'),{recursive:true})
  for (const f of ['engine/view.ts','engine/pose.ts','moves.ts','match.ts']) cpSync(join(root,'src',f),join(cwd,'src',f))
  writeFileSync(join(cwd,'src/config.ts'), `
    export const ROOM={h:3}, ENV={lo:{x:-3,z:-3},hi:{x:3,z:3,y:3}}
    export const VIEWS={photo:{pos:[0,2,-2],look:[0,0,0]},entry:{pos:[0,1.6,2],look:[0,1,0]}}
    export const VIEW_KEYS=['entry','photo']
  `)
  const run = barriers => {
    const items = [{name:'bench',x:0,z:-2,size:[1,1,0.4]},...barriers]
    writeFileSync(join(cwd,'src/layout.ts'),'export const LAYOUT='+JSON.stringify(items))
    const r = spawnSync(process.execPath,[join(root,'scripts/plan.mjs')],{cwd,encoding:'utf8'})
    return {code:r.status,text:r.stdout+r.stderr}
  }
  const wall = {name:'barrier',x:0,z:0,size:[6,1,0.2]}
  assert.match(run([wall]).text,/nobody can walk up to .*bench/)
  assert.match(run([{...wall,through:true}]).text,/occupies player height/)
  const gap = run([-1.8,1.8].map(x => ({...wall,x,size:[2.4,1,0.2]})))
  assert.equal(gap.code,0,gap.text)
})

test('custom camera and stale evidence cannot pass final verification', t => {
  const cwd = mkdtempSync(join(root,'test-camera-'))
  t.after(() => rmSync(cwd,{recursive:true,force:true}))
  for (const folder of ['status','src','refs/invented']) mkdirSync(join(cwd,folder),{recursive:true})
  const put = (f,body) => writeFileSync(join(cwd,f),body)
  put('CHOICE.md','- Main photograph (one number): 01')
  put('refs/01.jpg','original')
  put('match.json','{"points":[]}')
  put('src/match.ts','custom camera')
  const run = (script,...args) => spawnSync(process.execPath,[join(root,'scripts',script+'.mjs'),...args],{cwd,encoding:'utf8'})
  assert.equal(run('evidence','01=scene').status,0)
  const verify = run('verify')
  assert.equal(verify.status,1)
  assert.match(verify.stderr,/current official match/)
  assert.equal(JSON.parse(readFileSync(join(cwd,'status/final.json'))).done,false)
  const gates = new URL('../starter/scripts/gates.mjs',import.meta.url)
  const check = spawnSync(process.execPath,['--input-type=module','-e',`
    import { matched, cameraStamp } from '${gates.href}'
    import { writeFileSync } from 'node:fs'
    import assert from 'node:assert/strict'
    writeFileSync('status/match.json', JSON.stringify({ ok:true, regional:[{state:'PASS'}], view:{}, photo:'01', signature:cameraStamp('01') }))
    assert.ok(matched('01'))
    writeFileSync('src/match.ts','replaced')
    assert.ok(!matched('01'))
    writeFileSync('src/match.ts','custom camera')
    writeFileSync('match.json','{"points":[{}]}')
    assert.ok(!matched('01'))
  `],{cwd,encoding:'utf8'})
  assert.equal(check.status,0,check.stderr)
})
