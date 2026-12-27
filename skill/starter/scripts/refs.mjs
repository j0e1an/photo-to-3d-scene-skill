// npm run refs -- "tiled swimming hall interior" "public bath Budapest"
// npm run refs -- "gymnasium bleachers" "basketball gym bleachers" --must=bleachers      photographs that name this come first, and the word is never given up
// npm run refs -- --to=07 "--add=retractable bleachers pulled out along both long walls"      puts what the user asked for into a photograph (image generator); --like=03 = a photograph that shows how it looks
// Finds real photographs on Wikimedia Commons and Openverse, saves up to 6 per search into refs/, and makes refs/sheet.jpg with a number on each.
// Photographs from the USER come first: put them (jpg, png, webp) into refs/mine/ and run "npm run refs" without a search.
// With a SearXNG server (SEARXNG_URL) the whole web is searched as well: much better for unusual wishes.
// They are for STUDY. Do not use them inside the scene (licences differ; see refs/sources.txt).
import { role, requirePhoto } from './evidence.mjs'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { extname } from 'node:path'
import { launch } from './browser.mjs'

const searches = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const headers = { 'User-Agent': 'reference-fetcher/1.0' }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const given = existsSync('refs/mine') ? readdirSync('refs/mine').filter((f) => !f.startsWith('.') && !f.startsWith('edit-')) : []
if (!searches.length && !existsSync('refs')) {
  console.error('Give one to four searches in quotes, for example: npm run refs -- "hotel lobby interior" "hotel reception desk"')
  process.exit(1)
}
mkdirSync('refs', { recursive: true })
const sources = existsSync('refs/sources.txt') ? readFileSync('refs/sources.txt', 'utf8') : ''
let log = sources,
  count = Math.max(0, ...readdirSync('refs').filter((f) => /^\d+\.jpg$/.test(f)).map((f) => +f.slice(0, 2)), ...[...sources.matchAll(/^(\d+)\.jpg/gm)].map((m) => +m[1])) // numbers are never used twice

// Two free collections, no account: Wikimedia Commons, and Openverse (openly licensed photographs, most of them from Flickr)
const must = (process.argv.find((a) => a.startsWith('--must='))?.slice(7) ?? '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean)
let shop
/** png and webp from the web become jpg like the others */
const toJpeg = async (bytes) => {
  shop ??= await launch().then(async (b) => ({ b, p: await b.newPage() }))
  const s = await shop.p.evaluate(async (src) => { const i = await createImageBitmap(await (await fetch(src)).blob()), k = Math.min(1, 1600 / i.width), c = Object.assign(document.createElement('canvas'), { width: i.width * k, height: i.height * k }); if (i.width < 900) return null; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.92) }, `data:image/${bytes[0] === 0x89 ? 'png' : 'webp'};base64,${bytes.toString('base64')}`).catch(() => null)
  return s && Buffer.from(s.split(',')[1], 'base64')
}
const closed = new Set() // Openverse allows only some searches a day without an account
const ask = async (url) => {
  let why = ''
  const host = new URL(url).host
  if (closed.has(host)) return { error: 'its limit for today is reached' }
  for (let i = 0; i < 4; i++) {
    // the server often says "too busy": that is not the same as "nothing found"
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(15000) }).catch((e) => ((why = e.message), null))
    if (r?.ok) return r.json()
    if (r) why = `status ${r.status}`
    if (r && r.status < 429) break
    if (+r?.headers.get('retry-after') > 60) {
      closed.add(host)
      console.log(`(${host}: its limit for today is reached; going on without it)`)
      return { error: 'its limit for today is reached' }
    }
    await wait(Math.min(20, +r?.headers.get('retry-after') || 3 * (i + 1)) * 1000)
  }
  return { error: why }
}
const commons = async (words) => {
    const a = await ask('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '30', gsrsearch: `${words} filemime:image/jpeg filew:>1199`, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1280' }))
    if (a.error) return { error: a.error.info ?? a.error, list: [] }
    return {
      list: Object.values(a.query?.pages ?? {})
        .sort((p, q) => p.index - q.index)
        .flatMap(({ title, imageinfo: [m] = [] }) => (m?.mime === 'image/jpeg' && m.width >= 1200 && m.width >= m.height ? [{ id: title, url: m.thumburl, licence: m.extmetadata?.LicenseShortName?.value ?? 'licence unknown', text: `${title} ${m.extmetadata?.ImageDescription?.value ?? ''} ${m.extmetadata?.Categories?.value ?? ''}` }] : [])),
    }
  },
  openverse = async (words) => {
    const a = await ask('https://api.openverse.org/v1/images/?' + new URLSearchParams({ q: words, page_size: '20', category: 'photograph' }))
    if (a.error) return { error: a.error, list: [] }
    return {
      list: (a.results ?? []).flatMap((m) => (m.source !== 'wikimedia' && m.width >= 1000 && m.width >= m.height && /^https:/.test(m.url) ? [{ id: `${m.title ?? 'photo'} ${m.foreign_landing_url}`.replace(/[|\n]/g, ' '), url: m.url, licence: `CC ${m.license} ${m.license_version ?? ''}`.trim(), text: `${m.title} ${(m.tags ?? []).map((t) => t.name).join(' ')}` }] : [])),
    }
  }
// A SearXNG server of the user asks Google, Bing, Flickr and others at once. Its address: SEARXNG_URL, or the file ~/.config/photoreal/searxng-url . It must allow format=json (settings.yml, search: formats).
const note = homedir() + '/.config/photoreal/searxng-url',
  searx = (process.env.SEARXNG_URL || (existsSync(note) ? readFileSync(note, 'utf8') : '')).trim().replace(/\/(search)?$/, '')
const web = async (words) => {
  if (!searx) return { list: [] }
  const a = await ask(`${searx}/search?` + new URLSearchParams({ q: words, categories: 'images', format: 'json' }))
  if (a.error) return (console.log(`(SearXNG did not answer: ${a.error}${/403/.test(a.error) ? '; allow json under search: formats in its settings.yml' : ''})`), { error: a.error, list: [] })
  return {
    list: (a.results ?? []).flatMap((m) => {
      const [w, h] = (String(m.resolution ?? '').match(/\d+/g) ?? []).map(Number)
      if (!/^https?:/.test(m.img_src ?? '') || /\.(svg|gif)(\?|$)/i.test(m.img_src) || /alamy|shutterstock|istock|gettyimages|dreamstime|depositphotos|123rf|adobe/i.test(m.img_src + m.url) || (w && (w < 1000 || w < h))) return []
      return [{ id: `${m.title ?? 'photo'} ${m.url}`.replace(/[|\n]/g, ' '), url: m.img_src, licence: 'licence unknown, only to look at', text: `${m.title} ${m.content ?? ''} ${m.url}` }]
    }),
  }
}
const shows = (p, w) => p.text.toLowerCase().includes(w.replace(/s$/, ''))
for (const search of searches) {
  // a web search understands a whole sentence; the two collections need every word in the description of the photograph
  let [a, b, c] = await Promise.all([commons(search), openverse(search), web(search)])
  if (a.error && b.error && !c.list.length) {
    console.log(`"${search}": THE SERVERS DID NOT ANSWER (${String(a.error).slice(0, 60)}). Run the same search again in a minute.`)
    continue
  }
  // all words must be in the description of a photograph: a sentence finds nothing. One word less at a time, and it is SAID which one was given up
  let words = search.split(/\s+/)
  const lost = []
  while (!c.list.length && a.list.length + b.list.length < 4 && words.length > 1) {
    const small = words.findIndex((w) => /^(with|the|a|an|of|in|on|at|and|along|both|for|from|to|inside|side|sides)$/i.test(w)),
      k = small >= 0 ? small : words.findLastIndex((w) => !must.some((m) => m.includes(w.toLowerCase())))
    if (k < 0) break
    const [gone] = words.splice(k, 1)
    if (small >= 0) continue
    lost.push(gone)
    await wait(400)
    ;[a, b] = await Promise.all([commons(words.join(' ')), openverse(words.join(' '))])
  }
  // first those whose own description names what the user asked for, then in turns from both collections
  const both = Array.from({ length: 30 }, (_, i) => [c.list[i], c.list[i + 30], a.list[i], b.list[i]]).flat().filter(Boolean).sort((p, q) => must.filter((w) => shows(q, w)).length - must.filter((w) => shows(p, w)).length)
  let taken = 0
  const fresh = both.filter((p, i) => !log.includes(p.id) && both.findIndex((q) => q.id === p.id) === i).slice(0, 18)
  while (taken < 6 && fresh.length) {
    const got = await Promise.all(
      fresh.splice(0, Math.min(3, 6 - taken)).map(async (p) => {
        const r = await fetch(p.url, { headers, signal: AbortSignal.timeout(12000) }).catch(() => null)
        const bytes = r?.ok && /jpe?g|png|webp/.test(r.headers.get('content-type') ?? '') ? await r.arrayBuffer().catch(() => null) : null
        return bytes && bytes.byteLength > 30000 && bytes.byteLength < 12e6 ? [p, Buffer.from(bytes)] : null
      }),
    )
    for (let [p, bytes] of got.filter(Boolean)) {
      if (bytes[0] !== 0xff && !(bytes = await toJpeg(bytes))) continue
      const name = String(++count).padStart(2, '0') + '.jpg'
      writeFileSync('refs/' + name, bytes)
      log += `${name} | ${p.id} | ${p.licence} | search: ${search}\n`
      taken++
    }
    writeFileSync('refs/sources.txt', log)
    await wait(400)
  }
  console.log(`"${search}": ${taken} new photographs${lost.length ? `. NOTHING WAS FOUND WITH ALL WORDS; given up: ${lost.join(', ')}. These photographs do probably NOT show that` : ''}${taken ? '' : '. Use other words'}`)
}
await shop?.b.close()
// a photograph of the right place, but what the user asked for is not in it: put it in with the image generator
const add = process.argv.find((a) => a.startsWith('--add='))?.slice(6)
if (add) {
  const base = process.argv.find((a) => a.startsWith('--to='))?.slice(5, 7)
  const like = process.argv.find((a) => a.startsWith('--like='))?.slice(7, 9)
  if (!existsSync(`refs/${base}.jpg`) || (like && !existsSync(`refs/${like}.jpg`))) (console.error('Say into which photograph:  npm run refs -- --to=07 "--add=<what, where, how many, colour>"'), process.exit(1))
  requirePhoto(base, true)
  if (like) requirePhoto(like)
  const text = `Edit <Picture 1>, a real photograph. Keep the camera, the room, its walls, floor, ceiling and light exactly as they are. Add: ${add}.${like ? ' <Picture 2> shows how these things look and are built: take only them from it, not its room, its light or its age.' : ''} Where it stands, it replaces what was there. Real photograph, right perspective, right size, right shadows.`,
    mine = ['png', 'jpg'].map((e) => `refs/mine/edit-${base}.${e}`).find((f) => existsSync(f)),
    b = await launch(),
    p = await b.newPage(),
    turn = (bytes, w, type) => p.evaluate(async ([src, w, type]) => { const i = await createImageBitmap(await (await fetch(src)).blob()), k = Math.min(1, w / i.width), c = Object.assign(document.createElement('canvas'), { width: Math.round(i.width * k), height: Math.round(i.height * k) }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return [c.toDataURL(type, 0.92).split(',')[1], c.width, c.height] }, ['data:image/jpeg;base64,' + bytes.toString('base64'), w, type])
  let made = mine && readFileSync(mine)
  const { findServer, run, upload } = await import('./comfy.mjs'),
    server = made ? null : await findServer()
  if (server?.turner) {
    const [png, w, h] = await turn(readFileSync(`refs/${base}.jpg`), 1600, 'image/png'), k = Math.sqrt(4.1e6 / (w * h)), r = (v) => Math.round((v * k) / 32) * 32
    console.log('Making it: about 2 minutes, use a long timeout.')
    made = await run(server.url, server.turner.graph(like ? [await upload(server.url, Buffer.from(png, 'base64'), 'reference_edit.png'), await upload(server.url, Buffer.from((await turn(readFileSync(`refs/${like}.jpg`), 1600, 'image/png'))[0], 'base64'), 'reference_like.png')] : await upload(server.url, Buffer.from(png, 'base64'), 'reference_edit.png'), text, Math.floor(Math.random() * 1e9), r(w), r(h))).catch((e) => (console.log('FAIL  ' + e.message.slice(0, 200)), null))
  }
  if (!made) {
    console.log(`No image server that can change a picture. With your own image tool (Gemini Nano Banana, ChatGPT images): attach ${process.cwd()}/refs/${base}.jpg ${like ? `and as the second one refs/${like}.jpg ` : ''}, use this prompt, save the result as refs/mine/edit-${base}.png and run this again:\n   ${text.replace('<Picture 1>', 'the attached picture').replace('<Picture 2>', 'The second picture')}`)
    process.exit(1)
  }
  const dir = 'refs/concepts'
  mkdirSync(dir, { recursive: true })
  const path = `${dir}/GENERATED-from-${base}-${Date.now()}`
  const jpeg = await p.evaluate(async data => {
    const img = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + data)).blob())
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height + 42 })
    const g = c.getContext('2d')
    g.fillStyle = '#891c12'
    g.fillRect(0, 0, c.width, 42)
    g.fillStyle = 'white'
    g.font = 'bold 22px sans-serif'
    g.fillText('GENERATED CONCEPT / DESIGN ONLY', 6, 29, c.width - 12)
    g.drawImage(img, 0, 42)
    return c.toDataURL('image/jpeg', 0.93).split(',')[1]
  }, (await turn(made, 1600, 'image/jpeg'))[0])
  writeFileSync(path + '.jpg', Buffer.from(jpeg, 'base64'))
  writeFileSync(path + '.json', JSON.stringify({ role: 'concept', base, like, add, prompt: text }, null, 2))
  await b.close()
  console.log(path + '.jpg GENERATED. Design only. Keep the original camera and measurements. Record the requested change in CHOICE.md.')
  process.exit(0)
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
  .filter((f) => /^\d\d\.jpg$/.test(f) && role(f.slice(0, 2)) !== 'concept')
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
    for (const [i, [name, data, kind]] of list.entries()) {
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
      g.fillStyle = '#252730'
      g.fillRect(x + 240, y + 3, 200, 40)
      g.fillStyle = '#fff'
      g.font = 'bold 22px sans-serif'
      g.fillText(kind.toUpperCase(), x + 250, y + 31)
      if (mine.includes(name)) { g.fillStyle = '#1d6b45'; g.fillRect(x + 66, y + 3, 168, 40); g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.fillText('USER INPUT', x + 74, y + 31) }
    }
    return canvas.toDataURL('image/jpeg', 0.85)
  },
  [files.map((f) => [f, readFileSync('refs/' + f).toString('base64'), role(f.slice(0, 2))]), [...log.matchAll(/^(\d+\.jpg) \| user:/gm)].map((m) => m[1])],
)
await browser.close()
writeFileSync('refs/sheet.jpg', Buffer.from(sheet.split(',')[1], 'base64'))
console.log(
  `${files.length} candidates. Check sources and inspect for renders or edits before classifying. NOW OPEN refs/sheet.jpg AND LOOK AT IT. Delete the files that show something else, run "npm run refs" again to renew the sheet, then show it to the user.`,
)
