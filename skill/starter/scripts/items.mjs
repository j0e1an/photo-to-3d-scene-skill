// The picture of a single thing, and the rows of the table in BRIEF.md. Used by studio, item, plan and next.
import { cropSource } from './evidence.mjs'
import { existsSync, readFileSync } from 'node:fs'
export const slug = (name) => name.toLowerCase().normalize('NFKD').replace(/[^\p{L}\d]+/gu, '-').replace(/^-|-$/g, '')
export const itemPicture = (name) => [`refs/items/${slug(name)}.jpg`].find(existsSync) ?? null
/** the approved look of a thing from panel.json; it counts more than its colour in a photograph or a painted picture */
export const lookOf = (name) => {
  try {
    return JSON.parse(readFileSync('panel.json', 'utf8')).things?.find((t) => t.name.toLowerCase() === name.toLowerCase())?.look ?? ''
  } catch {
    return ''
  }
}
export const SIDES = ['front', 'side', 'back', 'top']
/** The picture of one side: a real photograph of it, else the generated one, else null */
export const sidePicture = (name, side) => [`refs/items/${slug(name)}/${side}-real.jpg`, `refs/items/${slug(name)}/${side}.jpg`].find(f => existsSync(f) && (!f.endsWith('-real.jpg') || cropSource(f))) ?? null
/** "- Shapes: sculta" in CHOICE.md: the user wants the objects made with Sculta instead of npm run cad. */
export const bySculta = () => existsSync('CHOICE.md') && /^- Shapes[^\n]*: *sculta/im.test(readFileSync('CHOICE.md', 'utf8'))
/** Fast is the normal pace. "- Pace: thorough" in CHOICE.md: every thing gets sides, a judgement of its own, and the user is asked more often. */
export const thorough = () => existsSync('CHOICE.md') && /^- Pace[^\n]*: *thorough/im.test(readFileSync('CHOICE.md', 'utf8'))
const dims = (r) => (r[1].match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number)
/** The things that fill the view: the largest third (4 to 8), and those with "key": true in panel.json. They get the care; the rest is built quickly. */
export const mainThings = (list) => {
  let key = []
  try {
    key = JSON.parse(readFileSync('panel.json', 'utf8')).things.filter((t) => t.key).map((t) => t.name.toLowerCase())
  } catch {}
  const face = (r) => dims(r).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a * b, 1),
    big = [...list].sort((a, b) => face(b) - face(a)).slice(0, Math.min(8, Math.max(4, Math.ceil(list.length / 3))))
  return new Set(list.filter((r) => big.includes(r) || key.includes(r[0].toLowerCase())).map((r) => r[0]))
}
/** flat things (door, mirror, curtain, sign) have no sides worth a picture */
export const flat = (r) => dims(r).length === 3 && Math.min(...dims(r)) < 0.15
export const missingSides = (name) => SIDES.filter((s) => !sidePicture(name, s))
/** [name, size, stands on, photograph, parts, judgement] of each object in BRIEF.md */
export const rows = () =>
  (existsSync('BRIEF.md') ? readFileSync('BRIEF.md', 'utf8') : '')
    .split('## Objects')[1]
    ?.split('\n')
    .filter((l) => /^\|/.test(l) && !/^\|\s*(-|Object )/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
    .filter((r) => r.length >= 6 && !r[0].includes('___')) ?? []
