// Downloads the CC0 scans and photographs used by the scene. Safe to re-run: existing files are kept.
import { mkdirSync, existsSync, writeFileSync, statSync } from 'node:fs'

const TEX = [
  ['granite_tile', '2k'],
  ['concrete_wall_008', '2k'],
  ['concrete_wall_006', '1k'],
  ['concrete_floor_02', '1k'],
  ['long_white_tiles', '1k'],
]
const MAPS = { diff: 'diff', nor: 'nor_gl', rough: 'rough' }
const PHOTOS = {
  fuji: 'View of Mount Fuji from Lake Ashi.jpg',
  ramen: 'Bowl of shio ramen with pork.jpg',
  temple: 'Enko-ji, Kyoto - Enkoji7735.jpg',
  city: 'Roppongi at night seen from Shibuya Stream.jpg',
  shinjuku: 'Shinjuku - Shinjuku258.jpg',
  whisky: 'Whiskey (Lagavulin 16) im Centrale in Tübingen.jpg',
  takao: 'Takao, Kyoto, Part II - TakaoKyoto6142.jpg',
}
const headers = { 'User-Agent': 'asset-fetcher/1.0' }
mkdirSync('public/tex', { recursive: true })
mkdirSync('public/photo', { recursive: true })
async function get(url, out) {
  if (existsSync(out)) return
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, { headers })
    if (r.ok && r.headers.get('content-type')?.startsWith('image')) {
      writeFileSync(out, Buffer.from(await r.arrayBuffer()))
      return console.log(out, statSync(out).size)
    }
    console.log('retry', r.status, out)
    await new Promise((s) => setTimeout(s, 4000 * (i + 1)))
  }
  throw new Error('failed: ' + url)
}
await Promise.all(
  TEX.flatMap(([n, res]) =>
    Object.entries(MAPS).map(([k, f]) =>
      get(`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/${res}/${n}/${n}_${f}_${res}.jpg`, `public/tex/${n}_${k}.jpg`),
    ),
  ),
)
for (const [k, title] of Object.entries(PHOTOS)) {
  await get(`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(title)}?width=960`, `public/photo/${k}.jpg`)
  await new Promise((s) => setTimeout(s, 1500))
}
