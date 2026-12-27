import { test } from 'node:test'
import assert from 'node:assert/strict'
import { confidence, dimensions, regions } from '../starter/scripts/calibration.mjs'
import { orientation } from '../starter/scripts/orientation.mjs'
import { repeat, bay, terraces } from '../starter/scripts/architecture.mjs'
import { compareRegions } from '../starter/scripts/pixels.mjs'
import { launch } from '../starter/scripts/browser.mjs'
import { fit, project } from '../starter/scripts/fit.mjs'

test('strong floor fit cannot hide a bad balcony or turn missing coverage into a pass',()=>{
  const floor=Array.from({length:15},(_,i)=>({name:'court '+i,x:40+i,y:80,error:0.4}))
  const list=regions([...floor,...[10,12,17].map(x=>({name:'fascia '+x,region:'balcony',x,y:30,error:12}))])
  const state=name=>list.find(r=>r.name===name).state
  assert.equal(state('floor'),'PASS')
  assert.equal(state('left'),'FAIL')
  assert.equal(state('structure: balcony'),'FAIL')
  assert.equal(state('right'),'UNVERIFIED')
})
test('generated anchors, people and unsupported measurements are rejected',()=>{
  assert.equal(confidence({basis:'generated'}),0)
  const p={x:30,y:10,at:[0,0,0],name:'lamp'}
  for (const basis of ['generated','human','official','manufacturer','measured'])
    assert.ok(dimensions([{...p,basis}]).length)
  assert.ok(dimensions([{...p,name:'line staff man on right apron, feet'}]).length)
  assert.deepEqual(dimensions([{...p,basis:'official',source:'plan A'}]),[])
  assert.throws(()=>confidence({basis:'constructor'}))
})
test('an estimated outlier moves the camera less than a verified measurement',()=>{
  const camera={pos:[0,1.55,5],yaw:0,pitch:0,roll:0,fov:48,shift:0}
  const points=[[-2,0,0],[2,0,0],[-2,3,0],[2,3,0],[0,0,1],[1,1,-1],[-1,1,1],[0,2,-1]].map(at=>{
    const [x,y]=project(camera,at,1.6)
    return {at,x,y,basis:'official'}
  })
  const error=basis=>{
    const out={...points[0],basis,x:points[0].x+6}
    const solution=fit([...points,out],1.6,{lo:[-8,0.5,-8],hi:[8,6,8]},6,null,6)
    return solution.points.slice(0,-1).reduce((n,p)=>n+p.error,0)
  }
  assert.ok(error('estimated')<error('official'))
})
test('tier slopes use actual geometry and face the focal point on both axes',()=>{
  const room={x:[-40,40],z:[-40,40]}
  for (const [at,front] of [[[20,0,0],'-x'],[[-20,0,0],'+x'],[[0,0,20],'-z'],[[0,0,-20],'+z']]){
    const things=[{name:'stand',kind:'stadiumStand',at,size:[10,5,10]}]
    const check=direction=>orientation(things,{stand:k=>k.stadiumStand({front:direction,rows:10,width:10,rowDepth:1,rowRise:0.4,aisles:1})},room)[0].state
    assert.equal(check(front),'PASS')
    assert.equal(check((front[0]==='+'?'-':'+')+front[1]),'REVERSED')
  }
})
test('spacing and architectural components preserve envelope and count',()=>{
  const offsets=[]
  repeat(3,2,x=>offsets.push(x))
  assert.deepEqual(offsets,[-2,0,2])
  const boxes=[]
  const put=(...args)=>boxes.push(args)
  bay(put,{width:4,height:2,depth:0.4,count:4,axis:'y'})
  assert.equal(boxes.length,7)
  terraces(put,{front:'-z',rows:5,width:3,rowRise:0.16,rowDepth:0.3},false)
  assert.equal(boxes.length,12)
  assert.throws(()=>repeat(0,2,()=>{}))
})
test('independent image comparison finds missing rows and preserves identical views',async()=>{
  const browser=await launch()
  try {
    const page=await browser.newPage()
    const [flat,rows]=await page.evaluate(()=>{
      const c=Object.assign(document.createElement('canvas'),{width:384,height:256})
      const g=c.getContext('2d')
      g.fillStyle='white'
      g.fillRect(0,0,384,256)
      const flat=c.toDataURL()
      g.fillStyle='black'
      for(let i=0;i<256;i+=16) g.fillRect(0,i,384,6)
      return [flat,c.toDataURL()]
    })
    const compare=render=>page.evaluate(compareRegions,{original:rows,render,zones:[['test',0,0,100,100]]})
    const same=await compare(rows)
    assert.equal(same.metrics[0].overlap,1)
    assert.ok(same.metrics[0].original.rows.length>8)
    assert.equal((await compare(flat)).metrics[0].state,'MISSING STRUCTURE')
  } finally {await browser.close()}
})
