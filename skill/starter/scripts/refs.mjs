// npm run refs -- "tiled swimming hall interior" "public bath Budapest"
// npm run refs -- "gymnasium bleachers" "basketball gym bleachers" --must=bleachers      photographs that name this come first, and the word is never given up
// npm run refs -- --to=07 "--add=retractable bleachers pulled out along both long walls"      puts what the user asked for into a photograph (image generator); --like=03 = a photograph that shows how it looks
// npm run refs -- --place="Mong Kok Station"      photographs of ONE real place, sorted by its parts (hall, platforms, stairs ...), from Wikimedia Commons: they fit together, so one can measure them (npm run measure)
// npm run refs -- --plan=<address of a map or floor plan, pdf or picture>      becomes refs/plan.jpg
// Searches SearXNG images, specialist web sources, then Commons and Openverse, saves up to 6 per search into refs/, and makes refs/sheet.jpg with a number on each.
// Photographs from the USER come first: put them (jpg, png, webp) into refs/mine/ and run "npm run refs" without a search.
// With a SearXNG server (SEARXNG_URL) the whole web is searched as well: much better for unusual wishes.
// They are for STUDY. Do not use them inside the scene (licences differ; see refs/sources.txt).
import { collect, eligible, score } from './reference-search.mjs'
import { role, requirePhoto } from './evidence.mjs'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { extname } from 'node:path'
import { launch } from './browser.mjs'

const searches = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const headers = { 'User-Agent': 'reference-fetcher/1.0' }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const given = existsSync('refs/mine') ? readdirSync('refs/mine').filter((f) => !f.startsWith('.') && !f.startsWith('edit-')) : []
const place = process.argv.find((a) => a.startsWith('--place='))?.slice(8).trim(), planFrom = process.argv.find((a) => a.startsWith('--plan='))?.slice(7)
if (!searches.length && !place && !planFrom && !existsSync('refs')) {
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
async function download(p) {
  const r = await fetch(p.url, { headers, signal: AbortSignal.timeout(10000) }).catch(() => null)
  if (!r?.ok || !/^image\/(?:jpe?g|png|webp)/i.test(r.headers.get('content-type') ?? '') || Number(r.headers.get('content-length')) >= 12e6) return null
  const raw = await r.arrayBuffer().catch(() => null)
  if (!raw || raw.byteLength < 30000 || raw.byteLength >= 12e6) return null
  shop ??= launch().then(async b => ({ b, p: await b.newPage() }))
  const { p: page } = await shop
  const bytes = Buffer.from(raw)
  const result = await page.evaluate(async src => {
    const i = await createImageBitmap(await (await fetch(src)).blob())
    const { width, height } = i
    if (width < 1000 || height < 500) return null
    const sample = new OffscreenCanvas(80,60).getContext('2d')
    sample.drawImage(i,0,0,80,60)
    const pixels = sample.getImageData(0,0,80,60).data
    let extremes = 0
    for (let j=0; j<pixels.length; j+=4) {
      const luma = pixels[j]*0.2126 + pixels[j+1]*0.7152 + pixels[j+2]*0.0722
      if (luma < 12 || luma > 248) extremes++
    }
    const clipped = extremes / (80*60)
    if (src.startsWith('data:image/jpeg;')) return { width, height, clipped }
    const k = Math.min(1, 2400 / width)
    const c = Object.assign(document.createElement('canvas'), { width: width*k, height: height*k })
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height)
    return { width, height, clipped, jpeg: c.toDataURL('image/jpeg', 0.94).split(',')[1] }
  }, 'data:' + r.headers.get('content-type').split(';')[0].toLowerCase() + ';base64,' + bytes.toString('base64')).catch(() => null)
  return result && { width: result.width, height: result.height, clipped: result.clipped, bytes: result.jpeg ? Buffer.from(result.jpeg,'base64') : bytes }
}
const closed = new Set() // Openverse allows only some searches a day without an account
const ask = async (url) => {
  let why = ''
  const host = new URL(url).host
  if (closed.has(host)) return { error: 'its limit for today is reached' }
  for (let i = 0; i < 4; i++) {
    // the server often says "too busy": that is not the same as "nothing found"
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(15000) }).catch((e) => ((why = e.message), null))
    if (r?.ok) return r.json().catch(() => ({ error: 'invalid JSON response' }))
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
function candidates(results) {
  return results.map(m => {
    const [width,height] = (String(m.resolution ?? '').match(/\d+/g) ?? []).map(Number)
    return { id: [m.title || 'photo', m.url].join(' '), url: m.img_src, page: m.url, width, height,
      licence: 'licence unknown, only to look at', text: [m.title, m.content, m.url].join(' '), engine: m.engine }
  })
}
async function searxSearch(q, categories) {
  const data = await ask(searx + '/search?' + new URLSearchParams({ q, categories, format: 'json' }))
  const results = Array.isArray(data.results) ? data.results : []
  const error = data.error || (!results.length && data.unresponsive_engines?.map(e => e.join(': ')).join(', '))
  return { list: candidates(results), error }
}
const images = q => searxSearch(q,'images')
async function specialist(q) {
  const terms = /\b(detail|texture|fixture|product)\b/i.test(q) ? 'manufacturer detail photograph' : 'architectural photography'
  const pages = await searxSearch(q + ' ' + terms,'general')
  const list = pages.list.filter(eligible)
  const hosts = new Set()
  for (const p of pages.list.sort((a,b) => score(b,q,must)-score(a,q,must))) {
    if (!URL.canParse(p.page) || !eligible({ ...p, url: p.page })) continue
    const host = new URL(p.page).hostname
    if (!host || hosts.has(host) || !/^[a-z0-9.-]+$/i.test(host)) continue
    hosts.add(host)
    const scoped = await images('site:' + host + ' ' + q)
    list.push(...scoped.list.filter(item => {
      const page = item.page
      return URL.canParse(page) && new URL(page).hostname === host
    }))
    if (hosts.size >= 3 || list.length >= 9) break
  }
  return { list, error: pages.error }
}
const clean = value => String(value).replace(/[|\r\n]/g,' ')
const seen = new Set([...sources.matchAll(/sha256: ([a-f0-9]{64})/g)].map(m => m[1]))
const providers = [
  ...(searx ? [['SearXNG images', images], ['SearXNG web', specialist]] : []),
  ['Wikimedia Commons', commons], ['Openverse', openverse]
].map(([label,fn]) => [label, async q => {
  const result = await fn(q)
  return { ...result, list: result.list.filter(p => !log.includes('| ' + clean(p.id) + ' |')) }
}])
if (searches.length && !searx) console.log('SearXNG is not configured. Set SEARXNG_URL or ' + note + '. Using fallback collections.')
for (const search of searches) {
  let selected = await collect(search,must,providers,download,seen)
  const words = search.split(/\s+/)
  // Relax the collection query only after all exact providers have been tried.
  while (!selected.length && words.length > 1) {
    const k = words.findLastIndex(w => !must.some(m => m.includes(w.toLowerCase())))
    if (k < 0) break
    console.log('No usable matches. Dropping term: ' + words.splice(k,1)[0])
    selected = await collect(words.join(' '),must,providers.slice(-2),download,seen)
  }
  for (const p of selected) {
    if (count >= 99) throw Error('All two-digit reference numbers are in use.')
    const name = String(++count).padStart(2,'0') + '.jpg'
    writeFileSync('refs/' + name,p.bytes)
    log += name + ' | ' + [p.id,p.licence,'search: '+search,'provider: '+p.provider,'engine: '+(p.engine || p.provider),'original: '+p.width+'x'+p.height,'image: '+p.url,'sha256: '+p.hash].map(clean).join(' | ') + '\n'
    writeFileSync('refs/sources.txt',log)
  }
  console.log(search + ': ' + selected.length + ' new candidates. Inspect original images and source pages before review.')
}
// all photographs of one real place: its category on Wikimedia Commons and the parts of it
if (place) {
  const wiki = (o) => ask('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', ...o })),
    norm = (t) => t.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim(), want = norm(place),
    found = (await wiki({ list: 'search', srnamespace: '14', srlimit: '20', srsearch: place })).query?.search?.map((s) => s.title) ?? [],
    main = found.map((t) => t.replace('Category:', '')).filter((t) => norm(t).includes(want)).sort((a, b) => a.length - b.length)[0]
  if (!main) console.log(`Commons has no category for "${place}". Use its full English name with its kind ("... Station"), or search:  npm run refs -- "${place} interior" --must=${place.split(' ')[0].toLowerCase()}`)
  else {
    const subs = (await wiki({ list: 'categorymembers', cmtitle: 'Category:' + main, cmtype: 'subcat', cmlimit: '100' })).query?.categorymembers?.map((m) => m.title.replace('Category:', '')) ?? [],
      rank = (t) => [/panorama/i, /interior|inside|hall|concourse|lobby/i, /platform/i, /fare|gate|ticket/i, /escalator|stair|lift/i, /passage|corridor/i, /shop|artwork|art\b|mural/i].findIndex((r) => r.test(t.replace(main, ''))),
      parts = subs.filter((t) => !/\b(in|of) \d{4}|\d{4} in|by year|exterior|entrance|exits|map|logo|midnight|construction|train.* at|people/i.test(t) && rank(t) >= 0).sort((a, b) => rank(a) - rank(b)).slice(0, 7), taken = new Set()
    console.log(`${main}: ${parts.map((t) => t.replace(main, '').trim()).join(', ') || 'no parts'}`)
    for (const part of [...parts, main]) {
      const a = await wiki({ generator: 'categorymembers', gcmtitle: 'Category:' + part, gcmtype: 'file', gcmlimit: '100', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '2000' }), pano = /panorama/i.test(part),
        year = (t) => Math.max(0, ...(t.match(/\b20[0-4]\d\b/g) ?? []).map(Number)), series = (t) => norm(t).replace(/\d+/g, '').slice(0, 60),
        list = Object.values(a.query?.pages ?? {}).filter((p) => p.imageinfo?.[0]?.mime === 'image/jpeg' && p.imageinfo[0].width >= 1200 && !/notice|poster|sign(?!al)|table|map|close.?up|escalator plate/i.test(p.title.replace(main, ''))).sort((p, q) => year(q.title) - year(p.title))
      // different series first: ten pictures of one corner teach less than five of five corners
      const seenSeries = new Map(), order = list.map((p) => { const s = series(p.title), n = seenSeries.get(s) ?? 0; seenSeries.set(s, n + 1); return [n, p] }).sort((x, y) => x[0] - y[0]).map((x) => x[1])
      let n = 0
      for (const p of order) {
        if (n >= (pano ? 3 : part === main ? 4 : 5) || count >= 99) break
        const m = p.imageinfo[0]
        if (taken.has(p.title) || log.includes(`| ${clean(p.title)} |`)) continue
        taken.add(p.title)
        const f = await download({ url: m.thumburl ?? m.url })
        if (!f || f.clipped > 0.35) continue
        const name = String(++count).padStart(2, '0') + '.jpg'
        writeFileSync('refs/' + name, f.bytes)
        log += name + ' | ' + [p.title, m.extmetadata?.LicenseShortName?.value ?? 'licence unknown', 'place: ' + place, 'part: ' + part.replace(main, '').trim(), 'provider: Wikimedia Commons', 'original: ' + m.width + 'x' + m.height, 'image: ' + m.url].map(clean).join(' | ') + '\n'
        writeFileSync('refs/sources.txt', log)
        console.log(`  ${name}  ${(part.replace(main, '').trim() || 'other').padEnd(14)} ${p.title.slice(5, 95)}`)
        n++
        await wait(300)
      }
    }
  }
}
if (planFrom) {
  const { spawnSync } = await import('node:child_process'), raw = /^https?:/.test(planFrom) ? Buffer.from(await (await fetch(planFrom, { headers, signal: AbortSignal.timeout(30000) })).arrayBuffer()) : readFileSync(planFrom)
  if (raw.subarray(0, 5).toString() === '%PDF-') {
    writeFileSync('refs/plan.pdf', raw)
    const r = spawnSync('uv', ['run', '-q', '--no-project', '--with', 'pypdfium2', '--with', 'pillow', 'python', '-c', "import pypdfium2 as p; d=p.PdfDocument('refs/plan.pdf')[0]; s=1900/max(d.get_size()); d.render(scale=s).to_pil().convert('RGB').save('refs/plan.jpg',quality=92)"], { encoding: 'utf8' })
    console.log(r.status === 0 ? 'OPEN refs/plan.jpg: the map. It says what lies where; write it into FACTS.md.' : `The pdf is in refs/plan.pdf but could not be made a picture (${(r.stderr || 'uv is missing').trim().split('\n').at(-1).slice(0, 160)}).`)
  } else if (/^(\xff\xd8|\x89PNG|RIFF)/.test(raw.subarray(0, 4).toString('latin1'))) { writeFileSync('refs/plan.jpg', raw); console.log('OPEN refs/plan.jpg: the map.') } else console.log('That address is neither a pdf nor a picture.')
}
if (shop) await (await shop).b.close()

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
  `${files.length} candidates. Check sources and inspect for renders or edits before classifying. NOW OPEN refs/sheet.jpg AND LOOK AT IT. Preserve originals. Review with npm run evidence, refresh with npm run refs and follow npm run next.`,
)
