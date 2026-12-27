// npm run studio -- "wall clock"        One object alone in even light, from four sides, beside its picture: shots/studio/<name>.jpg
// npm run studio -- "wall clock" "crate"   several      npm run studio -- --all   everything in src/objects.ts
// Quick: needs no baked light and no build. The object comes from src/objects.ts, or out of the scene if it is not there.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { spawnSync } from 'node:child_process'
import { launch } from './browser.mjs'
import { stamp } from './stamp.mjs'
import { record, result } from './status.mjs'
import { SIDES, itemPicture, sidePicture, slug } from './items.mjs'

const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''),
  shapes = existsSync('rough.mjs') && existsSync('panel.json') ? readFileSync('rough.mjs', 'utf8') : '',
  approved = (name) => {
    const t = shapes && JSON.parse(readFileSync('panel.json', 'utf8')).things.find((t) => t.name === name)
    return !!t && new RegExp(`(^|[\\s'"{,])${(t.shape ?? name).replace(/[^\w ]/g, '.')}['"]?\\s*:`).test(shapes)
  }
const words = process.argv.slice(2),
  types = spawnSync('npx', ['tsc', '--noEmit'], { encoding: 'utf8', shell: process.platform === 'win32' })
if (types.status) {
  console.error('STOP: repair these first:\n' + types.stdout.split('\n').filter((l) => /error/.test(l)).slice(0, 12).join('\n'))
  process.exit(1)
}
const names = words.includes('--all') ? [...readFileSync('src/objects.ts', 'utf8').matchAll(/^  '?([^':/]+)'?: \(/gm)].map((m) => m[1]) : words.filter((w) => !w.startsWith('--'))
if (!names.length) {
  console.error('STOP: npm run studio -- "<name of an object>"')
  process.exit(1)
}
mkdirSync('shots/studio', { recursive: true })
const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } })
await server.listen()
const browser = await launch(),
  old = result('studio')?.objects ?? {},
  objects = { ...old }
let failed = 0
for (const name of names) {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } }),
    errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 400)))
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?${new URLSearchParams({ studio: name, freeze: '', clean: '', pr: '1', backend: 'webgl' })}`)
  await page.waitForFunction(() => window.app || document.getElementById('step')?.textContent.includes('Could not start'), null, { timeout: 180000, polling: 200 })
  if (!(await page.evaluate(() => !!window.app))) {
    console.log(`FAIL  ${name}: ${(await page.evaluate(() => document.getElementById('step').textContent)).slice(0, 300)} ${errors[0] ?? ''}`)
    failed++
    await page.close()
    continue
  }
  const o = await page.evaluate(() => {
    const { objects, THREE } = window.app,
      o = objects[0],
      c = o.box.getCenter(new THREE.Vector3()),
      s = o.box.getSize(new THREE.Vector3())
    window.app.pause()
    document.getElementById('load')?.remove()
    return { c: c.toArray(), s: s.toArray(), lo: o.box.min.toArray(), hi: o.box.max.toArray(), parts: o.parts, prints: o.prints, models: o.models, colours: o.colours, mean: o.mean, share: window.app.share }
  })
  const [w, h, d] = o.s,
    // distance at which the whole box fits into a lens of 30 degrees
    fit = (across, up, deep) => (Math.max(up * 1.18, (across * 1.18) / 1.333) / 2) / Math.tan((15 * Math.PI) / 180) + deep / 2,
    from = (turn, up, dist, at = o.c) => ({ name: 'studio', fov: 30, look: at, pos: [at[0] + Math.sin(turn) * Math.cos(up) * dist, at[1] + Math.sin(up) * dist, at[2] + Math.cos(turn) * Math.cos(up) * dist] }),
    round = Math.hypot(w, d),
    near = [o.c[0] - w * 0.12, o.lo[1] + h * 0.6, o.hi[2]],
    views = [
      ['three-quarter', from(0.55, 0.3, fit(round, h + d * 0.3, round * 0.6))],
      ['front', from(0, 0.04, fit(w, h, d))],
      ['side', from(-1.25, 0.16, fit(round, h + d * 0.15, round * 0.6))],
      ['close', from(0.3, 0.12, Math.max(0.22, fit(w, h, 0) * 0.36), near)],
    ],
    turned = SIDES.filter((s) => sidePicture(name, s)),
    same = { front: from(0, 0.02, fit(w, h, d)), side: from(-Math.PI / 2, 0.02, fit(d, h, w)), back: from(Math.PI, 0.02, fit(w, h, d)), top: from(0, 1.56, fit(w, d, h)) },
    pics = []
  for (const v of [...views.map((v) => v[1]), ...turned.map((s) => same[s])]) {
    await page.evaluate((v) => (window.app.look(v), window.app.resume()), v)
    await page.waitForFunction(() => window.app.frames >= 5, null, { timeout: 120000, polling: 100 })
    await page.evaluate(() => window.app.pause())
    pics.push((await page.screenshot({ timeout: 120000 })).toString('base64'))
  }
  // the approved simple model from the same places: the finished thing must be clearly better, and still be the same thing
  let base = null
  const plain = []
  if (approved(name)) {
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?${new URLSearchParams({ studio: 'simple:' + name, freeze: '', clean: '', pr: '1', backend: 'webgl' })}`)
    await page.waitForFunction(() => window.app, null, { timeout: 180000, polling: 200 })
    base = await page.evaluate(() => {
      window.app.pause()
      document.getElementById('load')?.remove()
      const o = window.app.objects[0]
      return { s: o.box.getSize(new window.app.THREE.Vector3()).toArray(), mean: o.mean }
    })
    for (const v of views.slice(0, 3)) {
      await page.evaluate((v) => (window.app.look(v), window.app.resume()), v[1])
      await page.waitForFunction(() => window.app.frames >= 5, null, { timeout: 120000, polling: 100 })
      await page.evaluate(() => window.app.pause())
      plain.push((await page.screenshot({ timeout: 120000 })).toString('base64'))
    }
  }
  const off = []
  // an improved scene is measured against itself (npm run kept), not against a simple model made afterwards
  if (base && !existsSync('IMPROVE.md')) {
    if (o.share < 0.5 && !o.models) off.push(`only ${Math.round(o.share * 100)} % of the approved shape is left; the rest was replaced by something of your own`)
    const seen = (s) => [Math.max(s[0], s[2]), s[1], Math.min(s[0], s[2])], // a thing may be turned
      [A, B] = [seen(o.s), seen(base.s)]
    if (A.some((v, i) => Math.abs(v - B[i]) > Math.max(0.04, B[i] * 0.15))) off.push(`size ${o.s.map((v) => v.toFixed(2)).join(' x ')} m, approved ${base.s.map((v) => v.toFixed(2)).join(' x ')} m`)
    if (Math.hypot(...o.mean.map((v, i) => v - base.mean[i])) > 75 && !o.models) off.push(`colour ${hex(o.mean)}, approved ${hex(base.mean)}`)
  }
  await page.close()
  const like = itemPicture(name),
    sheet = await browser.newPage(),
    file = `shots/studio/${slug(name)}.jpg`
  const jpg = await sheet.evaluate(
    async ([pics, like, title, turned, plain]) => {
      const load = async (s) => createImageBitmap(await (await fetch(s)).blob()),
        c = Object.assign(document.createElement('canvas'), { width: like ? 2000 : 1400, height: 1086 + (turned.length ? 28 + 2 * 380 : 0) + (plain.length ? 28 + 400 : 0) }),
        g = c.getContext('2d'),
        x0 = like ? 600 : 0
      g.fillStyle = '#222'
      g.fillRect(0, 0, c.width, c.height)
      if (like) {
        const p = await load(like),
          k = Math.min(592 / p.width, 1050 / p.height)
        g.drawImage(p, (592 - p.width * k) / 2, 36 + (1050 - p.height * k) / 2, p.width * k, p.height * k)
      }
      for (const [i, s] of pics.slice(0, 4).entries()) g.drawImage(await load('data:image/png;base64,' + s), x0 + (i % 2) * 700, 36 + Math.floor(i / 2) * 525, 696, 522)
      g.fillStyle = '#fff'
      g.font = '18px sans-serif'
      if (like) g.fillText('LIKE THIS', 8, 24)
      g.fillText(title, x0 + 8, 24)
      // the same sides under each other: how it should look, and yours
      for (const [i, [side, src]] of turned.entries()) {
        const W = c.width / turned.length,
          put = async (s, y) => {
            const p = await load(s),
              k = Math.min((W - 6) / p.width, 376 / p.height)
            g.drawImage(p, i * W + (W - p.width * k) / 2, y + (376 - p.height * k) / 2, p.width * k, p.height * k)
          }
        g.fillText(`${side}: above LIKE THIS, below YOURS`, i * W + 8, 1106)
        await put(src, 1114)
        await put('data:image/png;base64,' + pics[4 + i], 1494)
      }
      if (plain.length) {
        const y = c.height - 428
        g.fillStyle = '#ffe600'
        g.fillText('THE APPROVED SIMPLE MODEL. Yours must be the same thing and clearly better. If not, begin again from K.simple.', 8, y + 20)
        for (const [i, s] of plain.entries()) g.drawImage(await load('data:image/png;base64,' + s), i * 536, y + 28, 532, 399)
      }
      return c.toDataURL('image/jpeg', 0.9)
    },
    [pics, like && `data:image/jpeg;base64,${readFileSync(like).toString('base64')}`, `YOURS: ${name}   ${o.s.map((v) => v.toFixed(2)).join(' x ')} m   ${o.parts} parts, ${o.prints} prints`, turned.map((s) => [s, `data:image/jpeg;base64,${readFileSync(sidePicture(name, s)).toString('base64')}`]), plain],
  )
  await sheet.close()
  writeFileSync(file, Buffer.from(jpg.split(',')[1], 'base64'))
  const float = o.lo[1] > 0.02 && existsSync('src/objects.ts') && readFileSync('src/objects.ts', 'utf8').includes(name)
  objects[name] = { name, file, size: o.s.map((v) => +v.toFixed(2)), parts: o.parts, prints: o.prints, models: o.models, colours: o.colours, off, stamps: [...new Set([...(old[name]?.stamps ?? []), stamp()])] }
  console.log(`${name}   ${o.s.map((v) => v.toFixed(2)).join(' x ')} m   ${o.parts} parts, ${o.prints} prints   ${file}`)
  if (off.length) console.log(`      NOT THE APPROVED THING: ${off.join('; ')}. Build on K.simple(b, '${name}') and only add to it`)
  if (float) console.log(`      its lowest point is ${o.lo[1].toFixed(2)} m above 0. Build it with its foot at y = 0; the height goes into src/layout.ts`)
  if (o.lo[1] < -0.02) console.log(`      it reaches ${(-o.lo[1]).toFixed(2)} m below its foot`)
  for (const e of new Set(errors)) (failed++, console.log('  !   ' + e))
}
await browser.close()
await server.close()
record('studio', !failed, { objects })
console.log(failed ? `FAILED: ${failed}` : 'NOW OPEN the picture(s). LEFT is how it should look. Name the three clearest differences: outline, how full, surface, print, small parts. (A flat metal top seen from above mirrors the studio lamp and looks white: that is no fault.)')
process.exit(failed ? 1 : 0)
