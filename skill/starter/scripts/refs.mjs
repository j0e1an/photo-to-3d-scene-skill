// npm run refs -- "tiled swimming hall interior" "public bath Budapest"
// Finds real photographs on Wikimedia Commons, saves up to 6 per search into refs/, and makes refs/sheet.jpg with a number on each.
// Photographs from the USER come first: put them (jpg, png, webp) into refs/mine/ and run "npm run refs" without a search.
// They are for STUDY. Do not use them inside the scene (licences differ; see refs/sources.txt).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import { launch } from './browser.mjs'

const searches = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const headers = { 'User-Agent': 'reference-fetcher/1.0' }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const given = existsSync('refs/mine') ? readdirSync('refs/mine').filter((f) => !f.startsWith('.')) : []
if (!searches.length && !existsSync('refs')) {
  console.error('Give one to four searches in quotes, for example: npm run refs -- "hotel lobby interior" "hotel reception desk"')
  process.exit(1)
}
mkdirSync('refs', { recursive: true })
const sources = existsSync('refs/sources.txt') ? readFileSync('refs/sources.txt', 'utf8') : ''
let log = sources,
  count = Math.max(0, ...readdirSync('refs').filter((f) => /^\d+\.jpg$/.test(f)).map((f) => +f.slice(0, 2)), ...[...sources.matchAll(/^(\d+)\.jpg/gm)].map((m) => +m[1])) // numbers are never used twice

for (const search of searches) {
  const query = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: '30',
    gsrsearch: `${search} filemime:image/jpeg filew:>1199`,
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '1280',
  })
  let answer = {}
  for (let i = 0; i < 5; i++) {
    // the server often says "too busy": that is not the same as "nothing found"
    answer = await fetch('https://commons.wikimedia.org/w/api.php?' + query, { headers, signal: AbortSignal.timeout(15000) })
      .then(async (r) => {
        if (r.status !== 429) return r.json()
        await wait(Math.min(60, +r.headers.get('retry-after') || 20) * 1000)
        return { error: { info: 'too many requests' } }
      })
      .catch((e) => ({ error: { info: e.message } }))
    if (!answer.error) break
    await wait(2000 * (i + 1))
  }
  if (answer.error) {
    console.log(`"${search}": THE SERVER DID NOT ANSWER (${answer.error.info.slice(0, 80)}). Run the same search again in a minute.`)
    continue
  }
  const pages = Object.values(answer.query?.pages ?? {}).sort((a, b) => a.index - b.index)
  let taken = 0
  for (const page of pages) {
    const info = page.imageinfo?.[0]
    if (
      taken === 6 ||
      !info ||
      info.mime !== 'image/jpeg' ||
      info.width < 1200 ||
      info.width < info.height ||
      log.includes(page.title)
    )
      continue
    const image = await fetch(info.thumburl, { headers })
    if (!image.ok) {
      await wait(1500)
      continue
    }
    const name = String(++count).padStart(2, '0') + '.jpg'
    writeFileSync('refs/' + name, Buffer.from(await image.arrayBuffer()))
    log += `${name} | ${page.title} | ${info.extmetadata?.LicenseShortName?.value ?? 'licence unknown'} | search: ${search}\n`
    taken++
    await wait(700)
  }
  // little found with many words: once more with the first two, usually the name and the place
  const short = search.split(' ').slice(0, 2).join(' ')
  if (taken < 3 && pages.length < 10 && short !== search && !searches.includes(short)) {
    searches.push(short)
    console.log(`"${search}": ${taken} new photographs. Trying "${short}"`)
  } else console.log(`"${search}": ${taken} new photographs${taken ? '' : '. Nothing suitable: use other words'}`)
}
// the user's own pictures: any format the browser can read, turned the right way up, numbered like the others
const added = given.filter((f) => !log.includes(`| user: ${f} |`))
if (added.length) {
  const b = await launch(), p = await b.newPage()
  for (const f of added) {
    const type = { '.png': 'png', '.webp': 'webp', '.gif': 'gif', '.avif': 'avif' }[extname(f).toLowerCase()] ?? 'jpeg'
    const jpg = await p
      .evaluate(async (src) => {
        const i = await createImageBitmap(await (await fetch(src)).blob()), k = Math.min(1, 1600 / Math.max(i.width, i.height))
        const c = Object.assign(document.createElement('canvas'), { width: i.width * k, height: i.height * k })
        c.getContext('2d').drawImage(i, 0, 0, c.width, c.height)
        return c.toDataURL('image/jpeg', 0.92)
      }, `data:image/${type};base64,${readFileSync('refs/mine/' + f).toString('base64')}`)
      .catch(() => null)
    if (!jpg) {
      console.log(`FAIL  refs/mine/${f} cannot be read (iPhone HEIC files cannot). Ask the user for a JPG or PNG.`)
      continue
    }
    const name = String(++count).padStart(2, '0') + '.jpg'
    writeFileSync('refs/' + name, Buffer.from(jpg.split(',')[1], 'base64'))
    log += `${name} | user: ${f} | from the user\n`
    console.log(`refs/${name}  <-  ${f} (from the user)`)
  }
  await b.close()
}
writeFileSync('refs/sources.txt', log)

const files = readdirSync('refs')
  .filter((f) => /^\d+\.jpg$/.test(f))
  .sort()
if (!files.length) {
  console.error('Nothing found. Use simpler English words, or the name of a real place or shop.')
  process.exit(1)
}
const browser = await launch(),
  page = await browser.newPage()
const sheet = await page.evaluate(
  async ([list, mine]) => {
    const across = 3,
      w = 520,
      h = 350
    const canvas = Object.assign(document.createElement('canvas'), {
        width: across * w,
        height: Math.ceil(list.length / across) * h,
      }),
      g = canvas.getContext('2d')
    for (const [i, [name, data]] of list.entries()) {
      const bitmap = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + data)).blob())
      const x = (i % across) * w,
        y = Math.floor(i / across) * h,
        s = Math.min((w - 6) / bitmap.width, (h - 6) / bitmap.height)
      g.drawImage(bitmap, x + 3, y + 3, bitmap.width * s, bitmap.height * s)
      g.fillStyle = '#000'
      g.fillRect(x + 3, y + 3, 62, 40)
      g.fillStyle = '#fff'
      g.font = 'bold 30px sans-serif'
      g.fillText(name.slice(0, 2), x + 14, y + 34)
    if (mine.includes(name)) { g.fillStyle = '#1d6b45'; g.fillRect(x + 66, y + 3, 168, 40); g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.fillText('YOUR PHOTO', x + 74, y + 31) }
    }
    return canvas.toDataURL('image/jpeg', 0.85)
  },
  [files.map((f) => [f, readFileSync('refs/' + f).toString('base64')]), [...log.matchAll(/^(\d+\.jpg) \| user:/gm)].map((m) => m[1])],
)
await browser.close()
writeFileSync('refs/sheet.jpg', Buffer.from(sheet.split(',')[1], 'base64'))
console.log(
  `${files.length} photographs. NOW OPEN refs/sheet.jpg AND LOOK AT IT. Delete the files that show something else, run "npm run refs" again to renew the sheet, then show it to the user.`,
)
