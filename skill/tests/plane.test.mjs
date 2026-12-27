import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rectangle, landmarks } from '../starter/scripts/plane.mjs'

test('perspective projection recovers independent interior landmarks', () => {
  const actual = (u,v) => [(10+200*u+20*v)/(1+0.4*u+0.5*v),(300-250*v)/(1+0.4*u+0.5*v)]
  const project = rectangle([[0,0],[1,0],[1,1],[0,1]].map(p => actual(...p)))
  for (const [u,v] of [[0.5,0.5],[0.8,0.1],[0.2,0.9]]) {
    const expected = actual(u,v)
    project(u,v).forEach((x,i) => assert.ok(Math.abs(expected[i]-x) < 1e-8))
  }
})
test('affine marks use centered metres and top-down image percentages', () => {
  const points = landmarks({size:[10,20], corners:[[0,500],[1000,500],[1000,0],[0,0]], marks:[['mark',-2.5,5]]},1000,500)
  assert.deepEqual(points[4], {name:'mark',x:25,y:75,at:[-2.5,0,5],source:'prediction'})
  assert.equal(points[0].source,'input')
})
test('reject crossed, degenerate and off-photo measurements', () => {
  assert.throws(() => rectangle([[0,0],[1,1],[0,1],[1,0]]))
  assert.throws(() => rectangle([[0,0],[1,0],[2,0],[3,0]]))
  assert.throws(() => landmarks({size:[1,1],corners:[[0,0],[10,0],[10,10],[0,10]],marks:[['lost',2,2]]},10,10))
})
