// Where a photograph of refs/ comes from, and may it be shown? (refs/sources.txt)
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '')
/** { title, licence, free } ; free = an open licence (Wikimedia Commons, Openverse) or the user's own picture */
export function sourceOfPhoto(id) {
  const l = read('refs/sources.txt').split('\n').find((l) => l.startsWith(id + '.jpg')) ?? '', [, title = '', licence = 'unknown'] = l.split('|').map((s) => s.trim())
  return { title, licence, free: /\bCC\b|CC0|public domain|\bPD\b|FAL|user|own picture|refs\/mine/i.test(licence + ' ' + title) && !/unknown|\bNC\b|\bND\b/i.test(licence) }
}
export function creditPhoto(id, how) {
  const s = sourceOfPhoto(id), line = `- Photograph ${id}: ${s.title || 'refs/' + id + '.jpg'}, licence: ${s.licence}; ${how}.`, t = read('CREDITS.md')
  if (!t.includes(line)) writeFileSync('CREDITS.md', (t.trimEnd() + '\n' + line + '\n').trimStart())
}
