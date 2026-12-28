// npm run like      all views that have a "photo" in room.json;   npm run like -- 01=07 06=10      Lays your picture (shots/01-...) beside a photograph of the real place (refs/07.jpg): shots/like/01-07.jpg
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'
import { look, record, result } from './status.mjs'
const cams = Object.keys(result('cameras')?.views ?? {}), mine = existsSync('room.json') ? JSON.parse(readFileSync('room.json', 'utf8')).views ?? {} : {},
  given = process.argv.slice(2).map((a) => a.match(/^(\d\d)=(\d\d)$/)?.slice(1)).filter(Boolean),
  pairs = given.length ? given : cams.flatMap((k, i) => (mine[k]?.photo ? [[`0${i + 1}`, String(mine[k].photo)]] : [])), stop = (t) => { console.error('STOP: ' + t); process.exit(1) }
if (!pairs.length) stop('No view in room.json has a "photo". Which ones?  npm run like -- 01=07 06=10     your picture = photograph in refs/')
const shots = existsSync('shots') ? readdirSync('shots') : [], b = await launch(), p = await b.newPage(), now = look(), of = result('shots')?.of ?? {},
  old = pairs.map(([s]) => s).filter((s) => { const f = shots.find((f) => f.startsWith(s + '-') && f.endsWith('.png')); return f && of[f.slice(0, -4)] !== now })
if (old.length) { await b.close(); stop(`the room was changed after these pictures were taken: ${[...new Set(old)].join(', ')}. First  npm run try -- ${[...new Set(old)].join(' ')}   then again`) }
mkdirSync('shots/like', { recursive: true })
for (const [s, r] of pairs) {
  const mine = shots.find((f) => f.startsWith(s + '-') && f.endsWith('.png'))
  if (!mine || !existsSync(`refs/${r}.jpg`)) stop(`${mine ? `refs/${r}.jpg` : `shots/${s}-...png`} does not exist`)
  const jpg = await p.evaluate(async (list) => {
    const pics = await Promise.all(list.map(async ([src]) => createImageBitmap(await (await fetch(src)).blob()))), h = 760, w = pics.map((i) => Math.min(1500, Math.round((i.width / i.height) * h))), c = Object.assign(document.createElement('canvas'), { width: w[0] + w[1] + 12, height: h + 40 }), g = c.getContext('2d')
    g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.font = 'bold 24px sans-serif'
    pics.forEach((i, n) => { const x = n ? w[0] + 12 : 0, k = Math.max(w[n] / i.width, h / i.height); g.save(); g.beginPath(); g.rect(x, 40, w[n], h); g.clip(); g.drawImage(i, x + (w[n] - i.width * k) / 2, 40 + (h - i.height * k) / 2, i.width * k, i.height * k); g.restore(); g.fillText(list[n][1], x + 10, 29) })
    return c.toDataURL('image/jpeg', 0.88).split(',')[1]
  }, [[`data:image/jpeg;base64,${readFileSync(`refs/${r}.jpg`).toString('base64')}`, `REAL (${r})`], [`data:image/png;base64,${readFileSync('shots/' + mine).toString('base64')}`, `YOURS (${s})`]])
  writeFileSync(`shots/like/${s}-${r}.jpg`, Buffer.from(jpg, 'base64'))
  console.log(`OPEN shots/like/${s}-${r}.jpg`)
}
await b.close()
const all = { ...result('like')?.made, ...Object.fromEntries(pairs.map((q) => [q.join('-'), now])) }
record('like', true, { made: all, pairs: Object.values(all).filter((v) => v === now).length })
console.log('Left the real place, right yours. Do not be kind. What are the 5 largest differences? Order and distance of things, their size and shape, colours, ceiling, floor, light, what is missing, what is too much. Repair these, then compare again.')
