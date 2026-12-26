// The picture of a single thing, and the rows of the table in BRIEF.md. Used by studio, item, plan and next.
import { existsSync, readFileSync } from 'node:fs'
export const slug = (name) => name.toLowerCase().normalize('NFKD').replace(/[^\p{L}\d]+/gu, '-').replace(/^-|-$/g, '')
export const itemPicture = (name) => [`refs/items/${slug(name)}.jpg`].find(existsSync) ?? null
/** [name, size, stands on, photograph, parts, judgement] of each object in BRIEF.md */
export const rows = () =>
  (existsSync('BRIEF.md') ? readFileSync('BRIEF.md', 'utf8') : '')
    .split('## Objects')[1]
    ?.split('\n')
    .filter((l) => /^\|/.test(l) && !/^\|\s*(-|Object )/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
    .filter((r) => r.length >= 6 && !r[0].includes('___')) ?? []
