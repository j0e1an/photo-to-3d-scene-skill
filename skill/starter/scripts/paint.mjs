// npm run paint                    Makes a picture for every line of art.json that has none yet: packets, labels, posters, food.
// npm run paint -- --only=id,id    Makes these again (another attempt)
// A photograph is a reference, never a picture in the scene: lines with "photo" are refused.
// Where the pictures come from, the first that exists:
//   1. art/mine/<id>.png (or jpg, webp), made with your own image tool or given by the user
//   2. a ComfyUI server: the environment variable COMFYUI_URL, or the file ~/.config/photoreal/comfyui-url, or this computer (port 8188)
// Without both it prints the finished prompts, so that you can use another image tool, or draw the art in src/prints.ts.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { readAssets, writeAssets } from './asset-list.mjs'
import { launch } from './browser.mjs'
import { findServer, note, picture } from './comfy.mjs'
import { shrink } from './convert.mjs'
import { FORMS } from './forms.mjs'
import { record } from './status.mjs'

const stop = (m) => {
  console.error('STOP: ' + m)
  process.exit(1)
}
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(','),
  example = `[
  { "id": "chips_salt", "form": "bag", "text": "<name in the language of the place>", "look": "thin salted potato chips, orange and red" },
  { "id": "tea_green", "form": "bottle", "text": "<name>", "look": "green tea leaves, white and fresh green" }
]`
if (!existsSync('art.json')) stop(`Write the file art.json first, one line for each different thing you see in the photographs:\n${example}\nForms: ${Object.keys(FORMS).join(', ')}`)
let list
try {
  list = JSON.parse(readFileSync('art.json', 'utf8')).filter((d) => d.form !== 'solid') // those are for npm run sculpt
} catch (e) {
  stop(`art.json is not valid JSON: ${e.message}`)
}
const pasted = list.filter((d) => d.photo || d.corners)
if (pasted.length) stop(`${pasted.map((d) => d.id).join(', ')}: a photograph is there to LOOK at. No part of it is pasted into the scene: it would bring its slant, blur, light and the people before it. Make it anew:
  - a sign, notice board, directory, timetable: "kit": "sign", or "kit": "picture" with "text" and "rows", with the words you read in the photograph ("from": "26")
  - an advertisement, map, artwork: a line with "form" and "look" (describe what one sees: shapes, colours, order), then npm run paint
  - the name of a shop: "text" of the kit "shop"`)
const wrong = list.filter((d) => (!/^[a-z0-9_]+$/.test(d.id ?? '') || !FORMS[d.form] || (d.look ?? '').length < 12))
if (wrong.length) stop(`These lines need an id (small letters, digits, _), a form (${Object.keys(FORMS).join(', ')}) and a "look" that says what is on it and in which colours:\n${wrong.map((d) => '  ' + JSON.stringify(d)).join('\n')}`)
const twice = list.filter((d, i) => list.findIndex((e) => e.id === d.id) < i)
if (twice.length) stop('the same id is used twice: ' + twice.map((d) => d.id).join(', '))

const A = readAssets(),
  mine = (id) => ['png', 'jpg', 'jpeg', 'webp'].map((e) => `art/mine/${id}.${e}`).find(existsSync),
  todo = list.filter((d) => (only ? only.includes(d.id) : !A.ART[d.id] || !existsSync(`public/art/${d.id}.jpg`)))
mkdirSync('public/art', { recursive: true })
mkdirSync('art/mine', { recursive: true })
async function keep(d, pic) {
  const f = FORMS[d.form],
    [jpg] = await shrink([pic], f.w, f.h)
  writeFileSync(`public/art/${d.id}.jpg`, jpg)
  A.ART[d.id] = { form: d.form, w: f.w, h: f.h, v: createHash('sha256').update(jpg).digest('hex').slice(0, 8) }
  writeAssets(A)
}

async function paint(d) {
  const f = FORMS[d.form]
  return picture(server, f.ask(d), f.w, f.h, only ? Math.floor(Math.random() * 1e9) : parseInt(createHash('sha256').update(d.id).digest('hex').slice(0, 7), 16))
}

const rest = [],
  failed = []
for (const d of todo) {
  const file = mine(d.id)
  if (!file) rest.push(d)
  else {
    await keep(d, readFileSync(file))
    console.log(`${d.id}  from ${file}`)
  }
}
const server = rest.length ? await findServer() : null,
  how = server?.painter
if (server && !how) console.log(`There is an image server, but no model on it that this script knows. Export a workflow in API format as comfy-workflow.json with "%PROMPT%", "%WIDTH%", "%HEIGHT%", "%SEED%" in place of the values.`)
if (how) {
  console.log(`Painting ${rest.length} pictures with ${how.name}. About 15 s to 1 minute each, the first one up to 2 minutes (the model is loaded): wait. If this is stopped, start it again: finished ones are kept.`)
  for (const [i, d] of rest.entries())
    try {
      const t = Date.now()
      await keep(d, await paint(d))
      console.log(`${d.id}  ${((Date.now() - t) / 1000).toFixed(0)} s  (${i + 1} of ${rest.length})`)
    } catch (e) {
      failed.push(d.id)
      console.log(`FAIL  ${d.id}: ${e.message.slice(0, 300)}`)
      if (failed.length > 2 && failed.length === i + 1) break
    }
} else if (rest.length) {
  console.log(`No image server answered. Three ways to go on, best first:
1. You have a tool that makes images (Gemini Nano Banana, ChatGPT images, any other): use the prompts below and save each picture as art/mine/<id>.png in the given size. Then run "npm run paint" again.
2. Ask the user: do they have ComfyUI (put its address into ${note}), or will they paste the prompts below into Gemini or ChatGPT and save the pictures under these names?
3. Draw the pictures in code, in src/prints.ts: one function for each kind of product, with a drawn picture of the contents, three type sizes and badges. A flat colour with one word is not enough.\n`)
  for (const d of rest) console.log(`art/mine/${d.id}.png  ${FORMS[d.form].w}x${FORMS[d.form].h}\n   ${FORMS[d.form].ask(d)}\n`)
}

// ---------------------------------------------------------------- overview
const made = list.filter((d) => existsSync(`public/art/${d.id}.jpg`))
if (made.length) {
  const b = await launch(),
    page = await b.newPage(),
    data = await page.evaluate(async (items) => {
      const across = Math.min(8, items.length), s = 220,
        c = Object.assign(document.createElement('canvas'), { width: across * s, height: Math.ceil(items.length / across) * (s + 22) }), g = c.getContext('2d')
      g.fillStyle = '#777'
      g.fillRect(0, 0, c.width, c.height)
      g.fillStyle = '#fff'
      g.font = '14px sans-serif'
      for (const [i, [name, src]] of items.entries()) {
        const p = await createImageBitmap(await (await fetch(src)).blob()), k = (s - 8) / Math.max(p.width, p.height), x = (i % across) * s, y = Math.floor(i / across) * (s + 22)
        g.drawImage(p, x + (s - p.width * k) / 2, y + (s - p.height * k) / 2, p.width * k, p.height * k)
        g.fillText(name, x + 6, y + s + 14)
      }
      return c.toDataURL('image/jpeg', 0.88)
    }, made.map((d) => [d.id, 'data:image/jpeg;base64,' + readFileSync(`public/art/${d.id}.jpg`).toString('base64')]))
  await b.close()
  writeFileSync('art/sheet.jpg', Buffer.from(data.split(',')[1], 'base64'))
  console.log(`${made.length} of ${list.length} pictures ready. NOW OPEN art/sheet.jpg. Wrong name, wrong kind of thing, or a border round it: npm run paint -- --only=<id>
In the scene:  K.goods(b, '<form>', '<id>', x, y, z)   K.stock(b, [...], shelf)   print(K.art('<id>'), 0.4)   for posters`)
}
record('paint', !failed.length && made.length === list.length, { made: made.map((d) => d.id), server: !!how, prompts: rest.length && !how })
process.exit(failed.length ? 1 : 0)
