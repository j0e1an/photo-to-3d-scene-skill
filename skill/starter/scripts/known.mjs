// FACTS.md: what the real place is like. Written in step 2, read by npm run next and npm run room.
import { existsSync, readFileSync } from 'node:fs'
export const FORM = `# What the real place is like
Every fact with its source: [S3] = refs/facts.txt, [04] = photograph refs/04.jpg, [user] = the user said it. The user is always right. Separate several things with ;

- Real example: ___
- The part I build: ___
- Always there: ___
- Never there: ___
- Unmistakable: ___
- How I build that: ___
- Measured: ___
- Real boards: ___
- Counted: ___
`
const text = () => (existsSync('FACTS.md') ? readFileSync('FACTS.md', 'utf8') : '')
export const fact = (k) => { const v = (text().split('\n').find((l) => l.replace(/\*/g, '').startsWith('- ' + k)) ?? '').replace(/\*/g, '').replace(/^[^:]*: */, '').trim(); return v.includes('___') ? '' : v }
export const items = (k) => fact(k).split(';').map((s) => s.trim()).filter(Boolean)
/** what npm run measure found: { photographs, things: { '11 gate': {...} }, floorless } */
export function measured() {
  let all = {}
  try { all = JSON.parse(readFileSync('refs/measure/measured.json', 'utf8')) } catch {}
  const good = Object.entries(all).filter(([, v]) => !v.error)
  return { photos: good.map(([n]) => n), ceilings: good.flatMap(([n, v]) => (v.ceiling ? [[n, v.ceiling]] : [])), things: Object.fromEntries(good.flatMap(([n, v]) => (v.things ?? []).filter((t) => !t.error).map((t) => [`${n} ${t.name}`, t]))) }
}
const words = (s) => (s.toLowerCase().replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').match(/[\p{L}\d]+/gu) ?? []).filter((w) => !/^(the|a|an|of|on|in|at|no|any|and|or|with|level|floor|platform|concourse|lobby)$/.test(w)).map((w) => (w.length > 3 ? w.replace(/(?<!s)s$/, '') : w)),
  LOWER = /^ *(below|platform|lower)[^:]{0,20}: */i, UPPER = /^ *(here|above|upper|concourse|lobby)[^:]{0,20}: */i
/** Does FACTS.md say that this thing is never there? "below: vending machines" counts only on the floor below. */
export function never(t, lv) {
  const machine = t.kit === 'machines' && !/ticket|octopus|fare|top.?up|add.?value|atm|cash|售票|增值|八達通/i.test([t.name, t.text].join(' ')),
    has = new Set(words([t.name, t.kit, t.text ?? '', machine ? 'vending machine' : ''].flat().join(' ')))
  return items('Never there').find((s) => {
    if ((LOWER.test(s) && !lv) || (UPPER.test(s) && lv)) return false
    const w = words(s.replace(LOWER, '').replace(UPPER, ''))
    return w.length > 0 && w.length < 6 && w.every((x) => has.has(x))
  })
}
/** "counter [16]: 6 glasses, 5 chopstick holders; shelf [16]: 20 bowls" -> [{ place, things: [[6, 'glasses'], ...] }] */
export const counted = () => items('Counted').flatMap((s) => {
  const m = /^([^:]+):(.+)$/.exec(s)
  return m ? [{ place: m[1].replace(/\[[^\]]*\]/g, '').trim(), source: /\[\d\d/.test(s), things: [...m[2].replace(/\[[^\]]*\]|\([^)]*\)/g, '').matchAll(/(\d+)\s*x?\s+([^,\d]+)/g)].map((q) => [+q[1], q[2].trim()]) }] : []
})
