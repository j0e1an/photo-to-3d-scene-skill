// The sides of ONE thing: front, side, back, top. A photograph mostly shows one side; the others are made from it, so that nothing is built by guessing.
// npm run views -- "wall clock"                             makes the sides that are missing
// npm run views -- "wall clock" --side=07:62,10,71,24       this piece of photograph 07 is its real side (also --front= --back= --top=)
// npm run views -- "wall clock" --front=item                its picture already shows it exactly from the front
// npm run views -- "wall clock" --only=back                 makes this one again
// npm run views -- "wall clock" --skip="hangs flat on the wall, only the front is ever seen"
// A real photograph of a side always wins. Made sides are marked GENERATED: they are a likely answer, not a fact. They never go into the scene.
import { requirePhoto, role, cropSource, trackCrop } from './evidence.mjs'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'
import { findServer, run, upload } from './comfy.mjs'
import { SIDES, itemPicture, lookOf, rows, sidePicture, slug } from './items.mjs'
import { record, result } from './status.mjs'

const words = process.argv.slice(2),
  arg = (k) => words.find((w) => w.startsWith(`--${k}=`))?.slice(k.length + 3),
  name = words.find((w) => !w.startsWith('--')),
  stop = (m) => {
    console.error('STOP: ' + m)
    process.exit(1)
  }
if (!name) stop('npm run views -- "<name as in BRIEF.md>"')
const row = rows().find((r) => r[0] === name),
  id = slug(name),
  known = result('views')?.names ?? {},
  main = itemPicture(name)
if (!row) stop(`no row in BRIEF.md with the name "${name}". The names there: ${rows().map((r) => r[0]).join(', ')}`)
const skip = arg('skip')
if (skip !== undefined) {
  if (skip.length < 15) stop('--skip= needs the reason: why does no visitor ever see its other sides?')
  record('views', true, { names: { ...known, [name]: 'skip: ' + skip } })
  console.log(`${name}: only the side in its picture is built with care. Reason: ${skip}`)
  process.exit(0)
}
if (!main) stop(`"${name}" has no picture yet: npm run item -- "${name}" first`)
mkdirSync(`refs/items/${id}`, { recursive: true })
mkdirSync('refs/items/mine', { recursive: true })
const b = await launch(),
  page = await b.newPage(),
  /** cuts box (in %) out of a picture; mark = red band that says GENERATED */
  cut = async (bytes, [l, t, r, u], mark) => {
    const d = await page.evaluate(
      async ([src, l, t, r, u, mark]) => {
        const p = await createImageBitmap(await (await fetch(src)).blob()),
          w = (p.width * (r - l)) / 100,
          h = (p.height * (u - t)) / 100,
          k = Math.min(3, 800 / Math.max(w, h)),
          c = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) + (mark ? 24 : 0) }),
          g = c.getContext('2d')
        g.fillStyle = '#b3261e'
        g.fillRect(0, 0, c.width, c.height)
        g.drawImage(p, (p.width * l) / 100, (p.height * t) / 100, w, h, 0, 0, w * k, h * k)
        g.fillStyle = '#fff'
        g.font = 'bold 15px sans-serif'
        if (mark) g.fillText('GENERATED', 8, c.height - 7)
        return c.toDataURL('image/jpeg', 0.9)
      },
      ['data:application/octet-stream;base64,' + bytes.toString('base64'), l, t, r, u, mark],
    )
    return Buffer.from(d.split(',')[1], 'base64')
  }
for (const side of SIDES) {
  const at = arg(side)
  if (!at) continue
  const [ref, box] = at.split(':'),
    from = ref === 'item' ? main : `refs/${ref}.jpg`,
    v = (box ?? '0,0,100,100').split(',').map(Number)
  if (ref !== 'item') requirePhoto(ref)
  if (!existsSync(from) || v.length !== 4 || v.some((n) => !(n >= 0 && n <= 100)) || v[2] - v[0] < 2 || v[3] - v[1] < 2) stop(`--${side}=07:left,top,right,bottom   a photograph in refs/, in % from the left and the top. --${side}=item if the picture of the thing already shows exactly this side`)
  const source = ref === 'item' ? cropSource(main) : ref
  const invented = !source || role(source) === 'target' // a painted picture is never called real
  if (invented) rmSync(`refs/items/${id}/${side}-real.jpg`, { force: true })
  writeFileSync(`refs/items/${id}/${side}${invented ? '' : '-real'}.jpg`, await cut(readFileSync(from), v, invented))
  if (!invented) trackCrop(`refs/items/${id}/${side}-real.jpg`, source)
  console.log(`${side}: from ${from}${invented ? ' (invented)' : ''}`)
}
const HOW = {
    front: 'exactly from the front',
    side: 'exactly in profile, the camera at the left of it, so that its front points to the right edge of the picture',
    back: 'from behind: only its rear is visible, as it really is for this kind of thing. Pots, tubs, bottles, cloth, bowls and simple furniture are as plain behind as in front; only electric machines have a technical rear. Do not invent panels, vents, screws or labels',
    top: 'from directly above, looking straight down on it',
  },
  only = arg('only')?.split(','),
  mine = (k) => ['png', 'jpg', 'jpeg', 'webp'].map((e) => `refs/items/mine/${id}-${k}.${e}`).find(existsSync),
  todo = SIDES.filter((s) => !sidePicture(name, s)?.endsWith('-real.jpg') && (only ? only.includes(s) : !sidePicture(name, s))),
  look = lookOf(name),
  same = `It is this: ${name}. Parts: ${row[4]}. Real size ${row[1]} m (width x height x depth). ${look ? `Its approved look: ${look}. Where the picture has other colours or another number of parts, the approved look is right. ` : ''}Keep the same object: same shape, proportions, number of parts, materials and colours in all four pictures. The number of parts seen from above is the same as from the front. Leave out everything that does not belong to it. Plain light grey background, soft even light, almost no perspective, the whole object visible, no words added.`,
  sheetAsk = `Turnaround sheet of the object in this picture: a grid of four equal pictures, two by two, all in the same scale. Top left ${HOW.front}. Top right ${HOW.side}. Bottom left ${HOW.back}. Bottom right ${HOW.top}. ${same}`,
  keep = async (side, bytes, box = [0, 0, 100, 100]) => writeFileSync(`refs/items/${id}/${side}.jpg`, await cut(bytes, box, true)),
  QUARTER = { front: [0, 0, 50, 50], side: [50, 0, 100, 50], back: [0, 50, 50, 100], top: [50, 50, 100, 100] }
let left = []
for (const s of todo) {
  const f = mine(s) ?? mine('sides')
  if (f) await keep(s, readFileSync(f), mine(s) ? undefined : QUARTER[s])
  else left.push(s)
}
let failed = ''
if (left.length) {
  const server = await findServer()
  if (server?.turner) {
    console.log(`Making ${left.join(', ')} from ${main} with ${server.turner.name}. Several minutes on a slow computer: use a long timeout.`)
    try {
      const png = await cut(readFileSync(main), [0, 0, 100, 100], false),
        image = await upload(server.url, png, `sides_${id}.png`)
      const seed = Math.floor(Math.random() * 1e9)
      // always all four in one picture, even when one is needed: asked for the back alone, the model tends to show the front again
      const all = await run(server.url, server.turner.graph(image, sheetAsk.replace('this picture', '<Picture 1>'), seed))
      for (const s of left) await keep(s, all, QUARTER[s])
      left = []
    } catch (e) {
      failed = e.message.slice(0, 300)
    }
  }
}
if (left.length)
  console.log(`${failed ? 'FAIL  ' + failed : 'No image server that can turn a thing answered.'}
Make them with your own image tool (Gemini Nano Banana, ChatGPT images), or let the user do it there. ATTACH the picture ${process.cwd()}/${main} and use this prompt, then save the square result as refs/items/mine/${id}-sides.png and run this again:
   ${sheetAsk}
One side alone (ask for all four and cut it out, single sides often come out wrong): save it as refs/items/mine/${id}-<front|side|back|top>.png. Does the user have a photograph of that side? Better: put it into refs/mine/, run  npm run refs  and use --back=<number>.`)
// ---------------------------------------------------------------- one sheet for this thing, one for all
const load = (f) => 'data:image/jpeg;base64,' + readFileSync(f).toString('base64'),
  line = (n) => [[`${n} ${itemPicture(n) && role(cropSource(itemPicture(n)) ?? "") === "scene" ? "(photo)" : "(design)"}`, itemPicture(n)], ...SIDES.map((s) => [`${s}${sidePicture(n, s)?.endsWith('-real.jpg') ? ': photo' : sidePicture(n, s) ? ': GENERATED' : ''}`, sidePicture(n, s)])],
  names = { ...known, [name]: SIDES.filter((s) => sidePicture(name, s)).map((s) => s + (sidePicture(name, s).endsWith('-real.jpg') ? ' real' : ' generated')).join(', ') },
  draw = async (list, file, W) => {
    const jpg = await page.evaluate(
      async ([list, W]) => {
        const H = W + 24,
          c = Object.assign(document.createElement('canvas'), { width: 5 * W, height: list.length * H }),
          g = c.getContext('2d')
        g.fillStyle = '#222'
        g.fillRect(0, 0, c.width, c.height)
        g.font = 'bold 14px sans-serif'
        for (const [j, row] of list.entries())
          for (const [i, [t, src]] of row.entries()) {
            g.fillStyle = '#fff'
            g.fillText(t + (src ? '' : ': missing'), i * W + 6, j * H + 17, W - 10)
            if (!src) continue
            const m = await createImageBitmap(await (await fetch(src)).blob()),
              k = Math.min((W - 6) / m.width, (H - 28) / m.height)
            g.drawImage(m, i * W + (W - m.width * k) / 2, j * H + 24, m.width * k, m.height * k)
          }
        return c.toDataURL('image/jpeg', 0.88)
      },
      [list.map((r) => r.map(([t, f]) => [t, f && load(f)])), W],
    )
    writeFileSync(file, Buffer.from(jpg.split(',')[1], 'base64'))
  }
await draw([line(name)], `refs/items/${id}/sheet.jpg`, 400)
await draw(rows().filter((r) => itemPicture(r[0])).map((r) => line(r[0])), 'refs/items/sheet.jpg', 240)
await b.close()
record('views', !left.length, { names })
console.log(`${name}: ${names[name] || 'no sides yet'}\nOPEN refs/items/${id}/sheet.jpg. Is it the same object in every picture: same proportions, same number of parts? Is "side" really a side and "back" really the back? If one is wrong:  npm run views -- "${name}" --only=<side>   . What the photograph shows is right, whatever a generated picture says.`)
process.exit(left.length ? 1 : 0)
