// The picture of a single thing, and the rows of the table in BRIEF.md. Used by studio, item, plan and next.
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
export const sidePicture = (name, side) => [`refs/items/${slug(name)}/${side}-real.jpg`, `refs/items/${slug(name)}/${side}.jpg`].find(existsSync) ?? null
export const missingSides = (name) => SIDES.filter((s) => !sidePicture(name, s))
/** [name, size, stands on, photograph, parts, judgement] of each object in BRIEF.md */
export const rows = () =>
  (existsSync('BRIEF.md') ? readFileSync('BRIEF.md', 'utf8') : '')
    .split('## Objects')[1]
    ?.split('\n')
    .filter((l) => /^\|/.test(l) && !/^\|\s*(-|Object )/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
    .filter((r) => r.length >= 6 && !r[0].includes('___')) ?? []
