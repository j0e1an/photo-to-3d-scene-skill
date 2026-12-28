import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { movedAway, used, ways } from '../starter/scripts/ways.mjs'

const room = { x0: -2, x1: 2, z0: -2, z1: 2 },
  box = (name, x, z, w, d, h = 0.8, more = {}) => ({ name, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0: 0, y1: h, ...more }),
  go = (boxes, start = [0, 1.5]) => ways(boxes, room, start)

test('an open room passes and a rug is no wall', () => {
  assert.deepEqual(go([box('sofa', 0, -1.5, 2, 0.9), box('rug', 0, 0, 3.9, 2, 0.02)]).bad, [])
})
test('furniture behind a barrier fails without any mark, and the barrier is named', () => {
  const r = go([box('sofa', 0, -1.5, 2, 0.9), box('sideboard', 0, 0, 3.9, 0.4)])
  assert.match(r.bad.join(), /walk up to sofa.*closed by: sideboard/)
})
test('a gap beside a wall that is too narrow for a person is no way', () => {
  // 0.4 m between the barrier and the wall: the walker needs 0.48
  assert.match(go([box('sofa', 0, -1.5, 2, 0.9), box('shelf', -0.2, 0, 3.6, 0.4)]).bad.join(), /sofa/)
  assert.deepEqual(go([box('sofa', 0, -1.5, 2, 0.9), box('shelf', -0.35, 0, 3.3, 0.4)]).bad, [])
})
test('a gap of 0.6 m is always wide enough, wherever it lies', () => {
  for (let q = -0.5; q < 0.5; q += 0.013) assert.deepEqual(ways([box('sofa', 0, -1.5, 2, 0.9), { ...box('left', 0, 0, 1, 0.4), x0: -2, x1: q - 0.3 }, { ...box('right', 0, 0, 1, 0.4), x0: q + 0.3, x1: 2 }], room, [0, 1.5], 0.02).bad, [], `gap at ${q}`)
})
test('a visitor who is shut in is noticed even if nothing has a useful name', () => {
  assert.match(go([box('crates', 0, 0.9, 4, 0.3)]).bad.join(), /can reach only/)
})
test('what need not be reached can be named, and what must be can be marked', () => {
  const wall = box('partition', 0, 0, 4, 0.2, 2.5)
  assert.doesNotMatch(ways([wall, box('cabinet', 0, -1.7, 1, 0.4, 1, { must: false })], room, [0, 1.5]).bad.join(), /cabinet/)
  assert.match(ways([wall, box('statue', 0, -1.7, 0.4, 0.4, 1, { must: true })], room, [0, 1.5]).bad.join(), /statue/)
})
test('names', () => {
  for (const n of ['sofa', 'reading armchair', 'coffee table', 'door', 'bookshelf', 'bathtub']) assert.ok(used(n), n)
  for (const n of ['table lamp', 'end table', 'door mat', 'shower curtain', 'rug', 'gallery wall']) assert.ok(!used(n), n)
})
test('large things that left the approved place are found, small ones and equal rows are free', () => {
  const things = [{ name: 'sofa', size: [2, 0.8, 0.9], at: [0, 0, -1.5] }, { name: 'mug', size: [0.1, 0.1, 0.1], at: [1, 0, 1] }, { name: 'chairs', size: [2, 0.9, 0.5], at: [0, 0, 1] }],
    row = [box('chairs', -0.75, 1, 0.5, 0.5), box('chairs', 0.75, 1, 0.5, 0.5)]
  assert.deepEqual(movedAway(things, [box('sofa', 0.1, -1.5, 2, 0.9), box('mug', -1, 1, 0.1, 0.1), ...row]), [])
  assert.deepEqual(movedAway(things, [box('sofa', 0, 0.5, 2, 0.9), ...row]).map((m) => m.name), ['sofa'])
})
test('the finished example is walkable', () => {
  const p = JSON.parse(readFileSync(new URL('../examples/bathroom/panel.json', import.meta.url), 'utf8')),
    boxes = p.things.map((t) => ({ ...box(t.name, t.at[0], t.at[2], t.size[0], t.size[2]), y0: t.at[1], y1: t.at[1] + t.size[1], open: /\bdoor\b/.test(t.name) }))
  assert.deepEqual(ways(boxes, { x0: p.room.x[0], x1: p.room.x[1], z0: p.room.z[0], z1: p.room.z[1] }, [-0.4, -0.4], 0.02).bad, [])
})
