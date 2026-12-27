// npm run size -- "Tokyo Metro 2000 series"      The real dimensions of a named thing (train, car, building, product), from Wikipedia. No account.
// npm run size -- door chair counter              The usual sizes of everyday things, from the table below
// Never invent a size: look here, then measure in the photograph beside something whose size is known.
import { pathToFileURL } from 'node:url'
const AGENT = { 'User-Agent': 'walkable-scene-size-lookup/1.0' }
/** what, height [least, most], longest horizontal side [least, most], the usual one in words. Metres. The first line that fits counts. */
export const SIZES = [
  [/(sliding|room|entrance|front|glass|shop|toilet|bathroom|interior)? ?\bdoor\b(?! ?(handle|knob|mat|frame|bell|closer|stop))/, [1.8, 3], [0.55, 4], 'door leaf 2.0 to 2.1 high, 0.7 to 0.9 wide, 0.04 thick; handle at 1.0 to 1.05; automatic double door 1.8 wide'],
  [/window ?sill/, [0.01, 0.12], [0.3, 6], 'sill 0.02 to 0.04 thick, 0.1 to 0.3 deep, 0.85 to 1.0 above the floor'],
  [/bath ?tub/, [0.35, 0.75], [1, 2.4], 'bathtub 1.5 to 1.8 long, 0.7 to 0.8 wide, rim 0.5 to 0.6 high, 0.4 deep inside; Japanese ones shorter and deeper'],
  [/wash ?basin(?! ?(tap|mixer|faucet))|vanity|bathroom sink/, [0.1, 1], [0.35, 2], 'rim of a washbasin 0.8 to 0.88 above the floor; basin 0.4 to 0.6 wide, 0.12 to 0.18 deep'],
  [/toilet(?! ?(paper|roll|brush|door))/, [0.35, 1.1], [0.35, 0.85], 'toilet seat 0.40 to 0.43 high, 0.37 wide, 0.65 to 0.75 deep; cistern up to 0.8 to 1.0'],
  [/bar stool/, [0.6, 1.15], [0.3, 0.6], 'bar stool: seat 0.65 to 0.78 high'],
  [/arm ?chair/, [0.65, 1.2], [0.6, 1.1], 'armchair: seat 0.40 high, 0.8 wide, 0.85 deep, back 0.8 to 1.0'],
  [/\bchair/, [0.7, 1.3], [0.38, 0.75], 'chair: seat 0.45 high, 0.45 wide, back 0.8 to 0.95'],
  [/sofa|couch/, [0.6, 1.1], [1.2, 3.5], 'sofa: seat 0.42 high, 0.9 deep, two seats 1.6, three seats 2.1 wide'],
  [/coffee table|low table/, [0.25, 0.55], [0.4, 1.6], 'coffee table 0.4 to 0.45 high'],
  [/desk|dining table|\btable\b(?! ?(lamp|cloth|ware))/, [0.6, 1.15], [0.45, 4], 'table and desk 0.72 to 0.76 high, 0.8 deep; 0.6 of width for each person'],
  [/bar counter|\bbar\b$/, [0.95, 1.25], [0.8, 12], 'bar counter 1.05 to 1.15 high'],
  [/counter|kitchen unit|worktop/, [0.75, 1.3], [0.5, 12], 'counter and worktop 0.85 to 0.95 high, 0.6 deep; shop counter 0.95 to 1.05'],
  [/\bbed\b/, [0.25, 1.6], [1.8, 2.3], 'mattress 2.0 long, 0.9, 1.4 or 1.6 wide, its top 0.45 to 0.6 high'],
  [/wardrobe/, [1.7, 2.6], [0.6, 4], 'wardrobe 2.0 to 2.4 high, 0.6 deep'],
  [/book ?shel|book ?case/, [0.6, 2.8], [0.3, 6], 'bookshelf 1.8 to 2.1 high, 0.28 to 0.35 deep, boards 0.02 thick, 0.3 apart'],
  [/refrigerator|fridge/, [0.5, 2.2], [0.45, 2.6], 'household fridge 1.7 to 1.85 high, 0.6 wide, 0.65 deep; shop cooler 2.0 high, 0.7 to 0.8 deep'],
  [/vending machine/, [1.6, 2.05], [0.6, 1.35], 'vending machine 1.83 high, 1.0 to 1.2 wide, 0.7 deep'],
  [/washing machine|dish ?washer/, [0.75, 1.1], [0.4, 0.75], 'washing machine 0.85 high, 0.6 wide, 0.6 deep'],
  [/grab bar|towel (bar|rail)/, [0.02, 1.3], [0.02, 1.3], 'grab bar: tube 0.03 to 0.035 thick, 0.05 from the wall, 0.3 to 0.6 long'],
  [/basketball (court|field|lines|markings)|court (lines|markings|floor)/, [0, 0.1], [20, 32], 'basketball court 28 x 15 (school 25.6 x 15.2); painted area 4.9 wide, 5.8 deep from the end line, its middle line = middle of the hoop; three-point arc 6.75 (school 6.0) from the hoop; centre circle 3.6 wide; lines 0.05 wide'],
  [/basketball (hoop|stand|goal|backboard)|\bhoop\b|backboard/, [0.6, 4.6], [0.5, 4.5], 'hoop: rim 3.05 above the floor, 0.45 wide, its middle 1.575 inside the end line and on the long middle line of the court; backboard 1.8 x 1.05, its lower edge 2.9 above the floor'],
  [/bleacher|telescopic seating|retractable seating|grandstand/, [0.4, 12], [1.5, 60], 'pull-out bleachers: each row 0.25 to 0.3 higher and 0.6 to 0.75 deeper than the one before, bench 0.25 to 0.3 deep and 0.43 above its foot board; pushed in: 0.9 to 1.2 deep, as high as the last row; aisle 1.2 wide every 6 to 9 m'],
  [/bicycle/, [0.8, 1.25], [1.3, 2], 'bicycle 1.75 long, 1.05 high, wheels 0.66 to 0.7'],
  [/street ?lamp|lamp ?post/, [2.5, 14], [0.1, 4], 'lamp post 4 to 5 high in a park, 8 to 10 on a road'],
  [/traffic light/, [0.6, 6], [0.2, 6], 'three lamps of 0.2 or 0.3, their foot 2.1 above the pavement'],
  [/bottle(?!s)/, [0.08, 0.5], [0.03, 0.2], '0.5 l bottle 0.21 high, 0.065 wide; wine 0.30 high, 0.075 wide; pump bottle 0.18 to 0.2 high'],
  [/\b(coffee|tea|paper) cup\b|\bmug\b/, [0.05, 0.2], [0.05, 0.2], 'mug 0.095 high, 0.08 wide; paper cup 0.09 to 0.15 high'],
  [/\bcar\b(?! ?(park|d))/, [1.2, 2.1], [2.8, 5.5], 'small car 3.4 to 4.0 long, saloon 4.7, 1.8 wide, 1.45 high'],
  [/\bbus\b/, [2.5, 4.5], [5, 19], 'town bus 10.5 to 12 long, 2.5 wide, 3.0 high'],
  [/(train|metro|subway|railway|tram) ?car|\btrain\b|\btram\b/, [2, 4.8], [2, 260], 'metro car 16 to 20 long, 2.5 to 2.9 wide, 3.5 to 3.7 high; platform 0.95 to 1.1 above the rail; doors 1.3 wide, 1.85 high'],
]
export const usual = (text) => SIZES.find(([re]) => re.test(text.toLowerCase()))
/** Sizes nobody would build. A thing says so itself with  "sizeFrom": "where the size comes from"  in panel.json. */
export function oddSizes(things) {
  const out = []
  for (const t of things) {
    const u = usual(t.name)
    if (!u || t.sizeFrom || !Array.isArray(t.size)) continue
    const [w, h, d] = t.size,
      long = Math.max(w, d)
    if (h < u[1][0] || h > u[1][1]) out.push(`${t.name}: ${h} m high; usual: ${u[3]}`)
    else if (long < u[2][0] || long > u[2][1]) out.push(`${t.name}: ${long} m on its long side; usual: ${u[3]}`)
  }
  return out
}

const KEYS = /^(car ?(length|width|height|body)|length|width|height|floor ?height|platform ?height|door|doors|wheel ?(diameter|base|size)|wheel_diameter|dimensions?|size|gauge|track_gauge|diameter|depth|thickness|elevation|roof|top_floor|wheelbase|overall_(length|width|height))/i,
  clean = (s) => {
    let t = s
    // {{convert|18,000|mm|...}} and its relatives
    for (let i = 0; i < 4; i++)
      t = t
        .replace(/\{\{\s*(?:convert|cvt)\s*\|([^{}]*)\}\}/gi, (_, a) => {
          const p = a.split('|').filter((q) => !q.includes('='))
          return /^(to|x|by|and|-|–)$/.test(p[1] ?? '') ? `${p[0]} ${p[1]} ${p[2]} ${p[3] ?? ''}` : `${p[0]} ${p[1] ?? ''}`
        })
        .replace(/\{\{\s*(?:RailGauge|track gauge)\s*\|([^{}|]*)[^{}]*\}\}/gi, 'gauge $1')
        .replace(/\{\{[^{}]*\}\}/g, ' ')
    return t.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '').replace(/<br\s*\/?>/gi, '; ').replace(/<[^>]+>/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'''?/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  }
export async function lookUp(words) {
  const api = async (q, again = 2) => {
      const r = await fetch(`https://en.wikipedia.org/w/api.php?format=json&${new URLSearchParams(q)}`, { headers: AGENT, signal: AbortSignal.timeout(20000) })
      if (r.ok) return r.json()
      if (!again) throw new Error(`status ${r.status}; try again in a minute`)
      await new Promise((f) => setTimeout(f, Math.min(15, +(r.headers.get('retry-after') ?? 4) || 4) * 1000))
      return api(q, again - 1)
    },
    found = (await api({ action: 'query', list: 'search', srsearch: words, srlimit: '4' })).query?.search ?? [],
    out = []
  for (const f of found) {
    const page = Object.values((await api({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: f.title })).query?.pages ?? {})[0],
      text = page?.revisions?.[0]?.slots?.main?.['*'] ?? '',
      lines = []
    for (const m of text.replace(/<!--[\s\S]*?-->/g, '').matchAll(/^\s*\|\s*([\w ]+?)\s*=\s*([\s\S]*?)(?=\n\s*\||\n\}\})/gm)) if (KEYS.test(m[1]) && /\d/.test(m[2])) {
      const v = clean(m[2])
      if (/\d\s*(m|mm|cm|ft|in|metres?|meters?|feet|inch(es)?)\b/i.test(v) || (/\d/.test(v) && /^car|door|gauge/i.test(m[1]))) lines.push(`${m[1].trim().replace(/_/g, ' ')}: ${v.slice(0, 160)}`)
    }
    if (lines.length) out.push({ title: f.title, lines: [...new Set(lines)].slice(0, 14) })
    if (out.length === 2) break
  }
  return out
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  if (!args.length) (console.error('STOP: npm run size -- "<maker and model, or name>"   or   npm run size -- door chair'), process.exit(1))
  let any = false
  for (const a of args) {
    const u = usual(a)
    console.log(`\n${a}`)
    if (u) (any = true), console.log(`   usual (metres): ${u[3]}`)
    // one everyday word says nothing to an encyclopedia
    if (u && !/\d|[A-Z]/.test(a)) continue
    try {
      const r = await lookUp(a)
      for (const p of r) (any = true), console.log(`   Wikipedia, "${p.title}":\n${p.lines.map((l) => '      ' + l).join('\n')}`)
      if (!r.length) console.log('   Wikipedia has no dimensions under these words. Try maker and model, the name of the series, or the English name.')
    } catch (e) {
      console.log(`   Wikipedia did not answer (${e.message}).`)
    }
  }
  console.log(`\nIs that the right article? Convert millimetres to metres, and write where the number comes from: "sizeFrom": "Wikipedia, <title>" in panel.json.
Not found: measure. In the photograph stand things of known size (door 2.0 m, seat 0.45 m, person 1.7 m, tile, brick 0.215 m, A4 0.297 m): how many of them is your thing high and wide, at the same distance from the camera? npm run match gives metres for every point.`)
  process.exit(any ? 0 : 1)
}
