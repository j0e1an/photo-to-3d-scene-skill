// The picture of ONE thing, to build it after: refs/items/<name>.jpg
// npm run item -- "wall clock" --crop=07:62,10,71,24     cuts it out of photograph 07 (left, top, right, bottom in %). Best: it is real
// npm run item -- "wall clock"                           paints it from its row in BRIEF.md, when no photograph shows it clearly
// npm run item -- "wall clock" --crop=mood:20,5,30,14   cuts it out of the approved realistic panel (refs/invented/mood.png): right colours and shape for things no photograph shows
// npm run item -- --all                                  paints everything that has no picture yet
// These pictures are only to look at. They are never put into the scene.
import { requirePhoto, role, trackCrop } from './evidence.mjs'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'
import { findServer, picture } from './comfy.mjs'
import { itemPicture, lookOf, rows, slug } from './items.mjs'

const words = process.argv.slice(2),
  crop = words.find((w) => w.startsWith('--crop='))?.slice(7),
  table = rows(),
  names = words.includes('--all') ? table.map((r) => r[0]).filter((n) => !itemPicture(n)) : words.filter((w) => !w.startsWith('--')),
  stop = (m) => {
    console.error('STOP: ' + m)
    process.exit(1)
  }
if (!names.length && !words.includes('--all')) stop('npm run item -- "<name as in BRIEF.md>" [--crop=07:left,top,right,bottom]')
const strange = names.filter((n) => !table.some((r) => r[0] === n))
if (strange.length) stop(`no row in BRIEF.md with this name: ${strange.join(', ')}. The names there: ${table.map((r) => r[0]).join(', ')}`)
mkdirSync('refs/items/mine', { recursive: true })
const b = await launch(),
  page = await b.newPage(),
  save = async (name, bytes, type, box, mark) => {
    const d = await page.evaluate(
      async ([src, box, mark]) => {
        const p = await createImageBitmap(await (await fetch(src)).blob()),
          [l, t, r, u] = (box ?? [0, 0, 100, 100]).map((v) => v / 100),
          w = p.width * (r - l),
          h = p.height * (u - t),
          k = Math.min(3, 900 / Math.max(w, h)),
          c = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) + (mark ? 26 : 0) }),
          g = c.getContext('2d')
        g.fillStyle = '#b3261e'
        g.fillRect(0, 0, c.width, c.height)
        g.drawImage(p, p.width * l, p.height * t, w, h, 0, 0, w * k, h * k)
        g.fillStyle = '#fff'
        g.font = 'bold 16px sans-serif'
        if (mark) g.fillText('INVENTED', 8, c.height - 8)
        return c.toDataURL('image/jpeg', 0.9)
      },
      [`data:image/${type};base64,${bytes.toString('base64')}`, box, mark],
    )
    writeFileSync(`refs/items/${slug(name)}.jpg`, Buffer.from(d.split(',')[1], 'base64'))
    rmSync(`refs/items/${slug(name)}.jpg.source.json`, { force: true })
    if (mark) writeFileSync(`refs/items/${slug(name)}.invented`, 'no photograph of the place shows it like this\n')
    else rmSync(`refs/items/${slug(name)}.invented`, { force: true })
    console.log(`refs/items/${slug(name)}.jpg   ${mark ? 'invented' : 'from the photograph'}`)
  }
let bad = 0
if (crop) {
  const [ref, box] = crop.split(':'),
    v = (box ?? '').split(',').map(Number),
    mood = ref === 'mood',
    from = mood ? 'refs/invented/mood.png' : `refs/${ref}.jpg`
  if (!mood) requirePhoto(ref)
  if (names.length !== 1 || !existsSync(from) || v.length !== 4 || v.some((n) => !(n >= 0 && n <= 100)) || v[2] - v[0] < 2 || v[3] - v[1] < 2) stop('--crop=07:left,top,right,bottom   with a photograph in refs/, in % from the left and the top. npm run match -- grid shows the main photograph with a ruler')
  await save(names[0], readFileSync(from), mood ? 'png' : 'jpeg', v, mood || role(ref) === 'target')
  if (!mood) trackCrop(itemPicture(names[0]), ref)
} else {
  const style = existsSync('panel.json') ? (JSON.parse(readFileSync('panel.json', 'utf8')).style ?? '') : '',
    server = await findServer()
  for (const name of names) {
    const r = table.find((r) => r[0] === name),
      ask = `Realistic product photograph of one single object, complete, seen from the front at a slight angle, standing alone on a plain light grey background, soft even light, sharp: ${name}. ${lookOf(name) ? `Its approved look: ${lookOf(name)}. ` : ''}It consists of: ${r[4]}. Real size about ${r[1]} m. It comes from this place: ${style}`,
      mine = ['png', 'jpg', 'jpeg', 'webp'].map((e) => `refs/items/mine/${slug(name)}.${e}`).find(existsSync)
    if (!mine && !server?.painter) {
      bad++
      console.log(`No image server. Crop it out of a photograph (--crop), or make refs/items/mine/${slug(name)}.png (1024x1024) with your own image tool, Gemini or ChatGPT:\n   ${ask}`)
      continue
    }
    try {
      await save(name, mine ? readFileSync(mine) : await picture(server, ask, 1024, 1024, Math.floor(Math.random() * 1e9)), mine?.endsWith('g') && !mine.endsWith('png') ? 'jpeg' : 'png', null, true)
    } catch (e) {
      bad++
      console.log(`FAIL  ${name}: ${e.message.slice(0, 200)}`)
    }
  }
}
await b.close()
console.log('OPEN the picture(s). Is it the thing in the photograph: same kind, age, shape, colours? If not, crop another place or correct its row in BRIEF.md and run this again.')
process.exit(bad ? 1 : 0)
