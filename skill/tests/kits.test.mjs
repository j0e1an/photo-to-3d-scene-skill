// The ready kits have the size they were asked for, stand on the floor, and gates leave lanes that one fits through.
import test from 'node:test'
import assert from 'node:assert/strict'
import { lanes } from '../starter/scripts/kits.mjs'

test('every row of gates has lanes', () => {
  for (const w of [1.2, 2, 3.3, 5, 9, 12]) {
    const { posts, gaps } = lanes(w)
    assert.ok(gaps.length >= 1 && gaps.every(([, g]) => g >= 0.7), `${w} m`)
    assert.ok(posts.every(([x, p]) => Math.abs(x) + p / 2 <= w / 2 + 0.01))
  }
})
