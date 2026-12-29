// npm run find -- model "wall clock" "stool" "plant"      npm run find -- texture "wood floor"      npm run find -- sky "city night"
// Searches the free collections in sources.mjs and makes downloads/sheet.jpg with a picture of every hit. Look at it before you choose.
import { mkdirSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'
import { get } from './convert.mjs'
import { KINDS, SOURCES } from './sources.mjs'
import { record, result } from './status.mjs'
const [kind, ...searches] = process.argv.slice(2)
if (!KINDS.includes(kind) || !searches.length) {
  console.error('Usage: npm run find -- model "wall clock" "stool"      kinds: model, texture, sky. One or two English words per search.')
  process.exit(1)
}
const LIMIT = 60000,
  hits = new Map(),
  per = Math.max(4, Math.floor(24 / searches.length)),
  places = SOURCES.filter((s) => s.kinds.includes(kind)),
  silent = new Set(),
  lists = await Promise.all(
    places.map((s) =>
      Promise.all(searches.map((q) => s.list(kind, q))).catch((e) => {
        silent.add(s.name)
        console.log(`${s.name} does not answer now (${e.message.slice(0, 70)}). The other places are still searched.`)
        return null
      }),
    ),
  )
if (silent.size === places.length) {
  // no internet: the plan may go on, everything is then built by hand
  record('find', false, { searches: result('find')?.searches ?? [], offline: true })
  console.log('No place can be reached. Try once more in a minute. If it stays so, build everything yourself and tell the user.')
  process.exit(1)
}
const has = (t, w) => new RegExp(`\\b${w.replace(/[^\p{L}\d]/gu, '')}`, 'u').test(t)
for (const [q, search] of searches.entries()) {
  const words = search.toLowerCase().split(/\s+/).map((w) => w.replace(/(?<=\w{3})s$/, ''))
  let total = 0
  const best = lists.map((l) => {
    const found = (l?.[q] ?? [])
      .filter((v) => v.tris <= LIMIT)
      .map((v) => {
        const name = `${v.id} ${v.title}`.toLowerCase().replace(/_/g, ' '),
          scores = words.map((w) => (has(name, w) ? 5 : has(v.tags.toLowerCase(), w) ? 3 : has(v.text.toLowerCase(), w) ? 1 : 0))
        return { v, ok: scores.every(Boolean), s: scores.reduce((a, b) => a + b, 0) }
      })
      .filter((r) => r.ok)
      .sort((a, b) => b.s - a.s || b.v.rank - a.v.rank)
    total += found.length
    return found
  })
  // take turns, so that one large collection does not hide the others
  let taken = 0
  for (let i = 0; taken < per && best.some((l) => l[i]); i++) for (const l of best) if (l[i] && taken < per && !hits.has(l[i].v.id)) (hits.set(l[i].v.id, l[i].v), taken++)
  console.log(`"${search}": ${total} found${total ? '' : '. Nothing: try one simpler word, or build it yourself'}`)
}
const list = [...hits]
for (const [id, v] of list)
  console.log(
    `  ${id.padEnd(36)} ${v.size ? v.size.map((n) => n.toFixed(2)).join(' x ') + ' m' : kind === 'sky' ? '' : 'size: see after add'}  ${v.tris ? `${Math.ceil(v.tris / 1000)}k triangles  ` : ''}${v.about}${/^(abo|gso)_/.test(id) ? `  "${v.title.slice(0, 60)}"` : ''}`,
  )
if (kind === 'sky' && list.length) console.log('  (each shows a REAL place: houses, cars and signs of another country are seen at once through a window or in the street. None fits? Take one without houses, or "outside": false and build the fronts across the road)')
if (kind === 'model' && list.length) console.log('  (sizes: wide x high x deep)')
record('find', true, { searches: [...new Set([...(result('find')?.searches ?? []), ...searches.map((s) => `${kind}: ${s}`)])] })
if (!list.length) process.exit(0)
const pics = await Promise.all(list.map(async ([id, v]) => [id, (await get(v.thumb, 2).catch(() => Buffer.alloc(0))).toString('base64')])),
  browser = await launch(),
  page = await browser.newPage()
const sheet = await page.evaluate(async (list) => {
  const w = 300, h = 290, across = Math.min(6, list.length),
    c = Object.assign(document.createElement('canvas'), { width: across * w, height: Math.ceil(list.length / across) * h }),
    g = c.getContext('2d')
  g.fillStyle = '#e8e8e4'
  g.fillRect(0, 0, c.width, c.height)
  for (const [i, [id, data]] of list.entries()) {
    const x = (i % across) * w, y = Math.floor(i / across) * h
    const p = data && (await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob()).catch(() => null))
    if (p) { const s = Math.min(290 / p.width, 250 / p.height); g.drawImage(p, x + (w - p.width * s) / 2, y + 4, p.width * s, p.height * s) }
    g.fillStyle = '#111'
    g.font = '17px sans-serif'
    g.fillText(id, x + 8, y + 277, w - 16)
  }
  return c.toDataURL('image/jpeg', 0.88)
}, pics)
await browser.close()
mkdirSync('downloads', { recursive: true })
writeFileSync('downloads/sheet.jpg', Buffer.from(sheet.split(',')[1], 'base64'))
console.log(`NOW OPEN downloads/sheet.jpg and hold it against your photographs. Take only what looks like the thing in the photograph (age, style, colour).
Then:  npm run add -- ${kind} <id> [<id> ...]`)
