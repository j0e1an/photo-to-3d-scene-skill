// npm run lineup   YOUR picture stands between two REAL photographs, without names: shots/lineup/<shot>.jpg
// Say in lineup.json which one is yours, how real it looks (1 to 10) and the three things that give it away, each with its place.
// The same command checks the answers and keeps the fault book: a fault is closed only when its place has CHANGED in a new picture.
// The list of faults follows the "hard eye" list of github.com/Serion89/gamedev (MIT License, (c) 2026 Sahil Bhatt).
import { role } from './evidence.mjs'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { launch } from './browser.mjs'
import { record, result } from './status.mjs'

export const KINDS = {
  'wrong shape': 'the outline or the proportions are not those of the real thing -> build it from the photograph again',
  'boxes': 'made of plain blocks, sharp edges, no small parts -> a scanned model (npm run find -- model), or bevels, joints, frames, handles',
  'plastic': 'the same shine everywhere -> a scan with its own roughness, npm run materials',
  'wrong material': 'looks like another material than in the photographs -> say what it is, npm run materials',
  'tiling': 'the same stain or knot twice in the view -> other scale, a second material',
  'flat light': 'no soft shadow where things touch, no bright and dark side -> fewer and stronger lamps, dark corners are allowed',
  'black hole': 'shapes in the dark cannot be read -> paler walls or more light that comes back from them, no extra lamp',
  'burnt out': 'a white patch without a pattern -> less light there, more around it',
  'colour cast': 'what should be white is orange, blue or green -> paler wall and lamp colour',
  'floating': 'stands above or in the floor, no dark line below it -> set it on the surface',
  'wrong size': 'too large or too small beside a person or a door (door 2.1 m, table 0.75, seat 0.45) -> correct it',
  'empty': 'nothing where the photographs are full -> name the things in the photograph and build them',
  'too neat': 'all in one line, one height, one distance, nothing in use -> turn, lean, open, leave something behind',
  'too clean': 'no trace of rain, hands or feet -> K.wear below sills, at the foot of walls, at hand height',
  'blank end': 'the view stops at a bare wall, a black hole or an empty box of a building -> K.facade, a door, a lamp, something in front of it',
  'people': 'stiff, equal or badly made -> npm run people, or fewer of them, farther away',
}
const vite = await createServer({ logLevel: 'error', server: { middlewareMode: true, ws: false, hmr: false, watch: null }, appType: 'custom' }),
  { SHOTS, VIEWS } = await vite.ssrLoadModule('/src/config.ts')
await vite.close()
const DIR = 'shots/lineup/', BOOK = 'shots/lineup/book/', FILE = 'lineup.json',
  read = (f, other) => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch (e) { if (existsSync(f)) { console.log(`FAIL  ${f} cannot be read: ${e.message}`); process.exit(1) } return other } }
mkdirSync(BOOK, { recursive: true })
const url = (f) => `data:image/${f.endsWith('png') ? 'png' : 'jpeg'};base64,${readFileSync(f).toString('base64')}`

// real photographs only: a painted main picture would compare paint with paint
const choice = existsSync('CHOICE.md') ? readFileSync('CHOICE.md', 'utf8') : '',
  line = choice.match(/^- Main photograph.*$/m)?.[0] ?? '',
  painted = /GENERATED/i.test(line) ? line.match(/(\d\d)/)?.[1] : null,
  origin = line.match(/GENERATED[^0-9]*(\d\d)\b/i)?.[1],
  only = process.argv.find((a) => a.startsWith('--with='))?.slice(7).split(',').filter((r) => existsSync(`refs/${r}.jpg`)),
  named = [...new Set([origin, ...Object.values(VIEWS).map((v) => v.ref), ...(choice.match(/\b\d\d\b/g) ?? [])])],
  rest = existsSync('refs') ? readdirSync('refs').filter((f) => /^\d\d\.jpg$/.test(f)).map((f) => f.slice(0, 2)) : [],
  real = (only?.length ? only : [...new Set([...named, ...rest])]).filter((r) => role(r) === 'scene' && r !== painted && existsSync(`refs/${r}.jpg`))
if (!real.length) {
  console.log('FAIL  no real photograph in refs/. Run: npm run refs -- "<the place>"')
  process.exit(1)
}
const shots = SHOTS.filter(([s, , night]) => !night && existsSync(`shots/${s}.png`)).slice(0, 3).map(([s]) => s)
if (!shots.length) {
  console.log('FAIL  no photographs in shots/. Run: npm run try -- 01')
  process.exit(1)
}
const old = result('lineup') ?? { views: {}, book: [], scores: [] }, book = old.book ?? [], scores = old.scores ?? [], answers = read(FILE, {}), faults = [],
  browser = await launch(), page = await browser.newPage()

/** How much a place of the picture changed, 0..255, and both cut-outs side by side. */
const cut = (before, after, where) =>
  page.evaluate(async ([a, b, [l, t, w, h]]) => {
    const p = await Promise.all([a, b].map(async (s) => createImageBitmap(await (await fetch(s)).blob()))),
      c = Object.assign(document.createElement('canvas'), { width: 1204, height: 600 }), g = c.getContext('2d', { willReadFrequently: true }), d = []
    p.forEach((q, i) => {
      const s = [(l / 100) * q.width, (t / 100) * q.height, (w / 100) * q.width, (h / 100) * q.height], k = Math.min(600 / s[2], 600 / s[3]), x = i * 604
      g.drawImage(q, ...s, x, 0, s[2] * k, s[3] * k)
      const m = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d')
      m.imageSmoothingQuality = 'high'
      m.drawImage(q, ...s, 0, 0, 32, 32)
      d.push(m.getImageData(0, 0, 32, 32).data)
    })
    let e = 0
    for (let i = 0; i < d[0].length; i++) if (i % 4 < 3) e += Math.abs(d[0][i] - d[1][i])
    return { change: e / 3072, jpg: c.toDataURL('image/jpeg', 0.88) }
  }, [url(before), url(after), where])

// 1. the answers to the last line-up
const mark = result('finish'), low = mark ? Math.min(mark.texture ?? 100, mark.detail ?? 100, mark.light ?? 100) : 100,
  most = Math.min(10, Math.max(3, Math.ceil(low / 10) + 2))
let answered = false
for (const [shot, v] of Object.entries(old.views ?? {})) {
  if (v.done) continue
  const a = answers[shot], bad = (t) => faults.push(`${shot}: ${t}`)
  if (!a || !a.mine) { bad('no answer yet'); continue }
  if (String(a.mine).trim().toUpperCase() !== v.mine) { bad(`"mine" is wrong: OPEN ${DIR}${shot}.jpg again and look closely`); continue }
  if (!(a.score >= 1 && a.score <= 10)) { bad('"score" must be 1 to 10'); continue }
  if (a.score > most) { bad(`score ${a.score} is too kind: the lowest measured mark is ${low} of 100, so ${most} at most`); continue }
  const gives = (a.gives ?? []).filter((g) => g.what)
  const wrong = gives.map((g, i) => (!KINDS[g.kind] ? `gives ${i + 1}: "kind" must be one of the list` : g.what.length < 25 ? `gives ${i + 1}: say WHICH thing and what the real photographs show there instead` : !(Array.isArray(g.where) && g.where.length === 4 && g.where.every((n) => n >= 0 && n <= 100) && g.where[2] >= 2 && g.where[3] >= 2 && g.where[0] + g.where[2] <= 101 && g.where[1] + g.where[3] <= 101) ? `gives ${i + 1}: "where" is [left, top, width, height] in % of YOUR picture` : g.where[2] * g.where[3] > 6000 ? `gives ${i + 1}: "where" is nearly the whole picture; point at the place` : '')).filter(Boolean)
  if (wrong.length) { wrong.forEach(bad); continue }
  if (gives.length < 3) { bad('name three things that give it away'); continue }
  if (new Set(gives.map((g) => g.where.join())).size < 3) { bad('three different places, please'); continue }
  v.done = answered = true
  scores.push({ shot, score: a.score })
  for (const g of gives.slice(0, 3)) {
    const n = Math.max(0, ...book.map((b) => b.n)) + 1, before = `${BOOK}${n}-before.png`
    copyFileSync(v.file, before)
    book.push({ n, shot, kind: g.kind, what: g.what, where: g.where, before, open: true })
  }
}
// 2. the fault book: closed only by a new picture
for (const f of book.filter((f) => f.open)) {
  const now = `shots/${f.shot}.png`
  if (!existsSync(now)) continue
  const { change, jpg } = await cut(f.before, now, f.where)
  f.change = +change.toFixed(1)
  if (change < 5) continue
  f.sheet = `${BOOK}${f.n}.jpg`
  writeFileSync(f.sheet, Buffer.from(jpg.split(',')[1], 'base64'))
  const word = String(answers.book?.[f.n] ?? '')
  if (/^better\b.{15,}/i.test(word)) (f.open = false), (f.closed = word)
}
const open = book.filter((f) => f.open), waiting = Object.values(old.views ?? {}).some((v) => !v.done)
let views = old.views ?? {}
// 3. a new line-up when nothing is open
if (!open.length && !waiting) {
  views = {}
  const fresh = { book: answers.book ?? {} }
  for (const [i, shot] of shots.entries()) {
    const two = [real[(i * 2 + (scores.length ? 1 : 0)) % real.length], real[(i * 2 + 1 + (scores.length ? 1 : 0)) % real.length]], place = Math.floor(Math.random() * 3), list = [...new Set(two)].map((r) => `refs/${r}.jpg`)
    list.splice(Math.min(place, list.length), 0, `shots/${shot}.png`)
    const jpg = await page.evaluate(async (all) => {
      const c = Object.assign(document.createElement('canvas'), { width: all.length * 804 - 4, height: 560 }), g = c.getContext('2d')
      for (const [i, s] of all.entries()) {
        const p = await createImageBitmap(await (await fetch(s)).blob()), k = Math.max(800 / p.width, 560 / p.height)
        g.imageSmoothingQuality = 'high'
        g.save(); g.beginPath(); g.rect(i * 804, 0, 800, 560); g.clip()
        g.drawImage(p, i * 804 + (800 - p.width * k) / 2, (560 - p.height * k) / 2, p.width * k, p.height * k)
        g.restore()
        g.fillStyle = '#000'; g.fillRect(i * 804, 0, 44, 44); g.fillStyle = '#fff'; g.font = 'bold 32px sans-serif'; g.fillText('ABC'[i], i * 804 + 10, 34)
      }
      return c.toDataURL('image/jpeg', 0.9)
    }, list.map(url))
    writeFileSync(`${DIR}${shot}.jpg`, Buffer.from(jpg.split(',')[1], 'base64'))
    const file = `${DIR}${shot}-then.png`
    copyFileSync(`shots/${shot}.png`, file)
    views[shot] = { mine: 'ABC'[list.indexOf(`shots/${shot}.png`)], file, done: false }
    fresh[shot] = { mine: '', score: 0, gives: [1, 2, 3].map(() => ({ kind: '', what: '', where: [0, 0, 0, 0] })) }
  }
  writeFileSync(FILE, JSON.stringify(fresh, null, 1))
}
await browser.close()
const rounds = (old.rounds ?? 0) + (book.length && !open.length && !waiting ? 1 : 0), last = Object.values(Object.fromEntries(scores.map((s) => [s.shot, s.score]))), score = last.length ? Math.min(...last) : null
record('lineup', !open.length && rounds > 0, { views, book, scores, rounds, score, tries: (old.tries ?? 0) + 1, open: open.map((f) => `${f.shot}: ${f.kind}: ${f.what}`) })

if (Object.values(views).some((v) => !v.done)) {
  if (faults.length && waiting) for (const f of faults) console.log('FAIL  ' + f)
  console.log(`
OPEN each of these. Two pictures in each are real photographs, one is yours:
${Object.keys(views).map((s) => '  ' + DIR + s + '.jpg').join('\n')}
Look as somebody who WANTS to find the false one. Then fill in ${FILE}, for each picture:
  mine    A, B or C
  score   1 = plain blocks   3 = an old computer game   5 = a good game   7 = one has to look twice   9 = nobody would notice
  gives   the THREE things that give it away, the worst first: "kind" (a word of the list below), "what" (which thing, and what the real photographs show there), "where" [left, top, width, height] in % of YOUR picture
Kinds:
${Object.entries(KINDS).map(([k, t]) => `  ${k.padEnd(15)}${t}`).join('\n')}
Then run  npm run lineup  again.`)
  process.exitCode = faults.length && waiting ? 1 : 0
} else if (open.length) {
  console.log(`${answered ? `Scores: ${last.join(', ')} of 10. ` : ''}FAULT BOOK, ${open.length} open. Repair the first one, npm run try -- <shot>, npm run lineup.`)
  for (const f of open) console.log(`  ${f.n}. ${f.shot}  ${f.kind}: ${f.what}\n     try: ${KINDS[f.kind].split('-> ')[1]}\n     ${f.sheet && f.change >= 5 ? `it CHANGED. OPEN ${f.sheet} (left before, right now). Better? Write into ${FILE}:  "book": { "${f.n}": "better: <what one sees now>" }   Not better: repair it again` : `NOT CHANGED in the picture yet (${f.change ?? 0} of 255; a repair one can see has 5 or more)`}`)
  process.exitCode = 1
}
