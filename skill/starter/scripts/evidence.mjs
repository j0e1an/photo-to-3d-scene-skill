import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// A review describes intended use. It cannot authenticate a web image.
const file = 'refs/review.json'
const read = path => existsSync(path) ? readFileSync(path, 'utf8') : ''
const reviews = JSON.parse(read(file) || '{}')
const sources = read('refs/sources.txt').split(/\r?\n/)
const oldChoice = read('CHOICE.md').match(/^- Main photograph.*$/m)?.[0] ?? ''
const oldConcept = /GENERATED/i.test(oldChoice) ? oldChoice.match(/\b\d\d\b/)?.[0] : null
// "- Start: layout" in CHOICE.md (the normal way): the own 3D layout comes first and the main picture is painted over it. Without the line (older projects): photo.
export const layoutFirst = /^- Start[^\n]*: *layout\b/im.test(read('CHOICE.md'))
const digest = id => createHash('sha256').update(readFileSync('refs/' + id + '.jpg')).digest('hex')
export function role(id) {
  if (!/^\d{2}$/.test(id) || !existsSync('refs/' + id + '.jpg')) return 'missing'
  // painted over the own layout by npm run panel -- --paint: its geometry is ours, so it may lead the scene. It is never a photograph.
  const painted = sources.findLast(s => s.startsWith(id + '.jpg | PAINTED'))
  if (painted) return painted.endsWith('sha256: ' + digest(id)) ? 'target' : 'concept'
  if (fixed(id)) return 'concept'
  const entry = reviews[id]
  return entry && entry.hash === digest(id) ? entry.role : 'unreviewed'
}
/** made by a generator, as its own source line says: no review can change that */
function fixed(id) {
  return id === oldConcept || sources.some(s => s.startsWith(id + '.jpg | GENERATED') || s.startsWith(id + '.jpg | PAINTED'))
}
export function usable(id, sceneOnly = false) {
  const kind = role(id)
  return kind === 'scene' || (kind === 'target' && layoutFirst) || (!sceneOnly && kind === 'detail')
}
export function requirePhoto(id, sceneOnly = false) {
  if (!usable(id, sceneOnly)) throw Error('Reference ' + id + ' is ' + role(id) + '. Need a reviewed ' +
    (sceneOnly ? 'scene photograph' : 'photograph') + '. Run npm run next. Never promote a concept.')
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  if (!args.length) throw Error('Inspect each original and refs/sources.txt first. Example: npm run evidence -- 01=scene 02=detail 03=concept')
  for (const arg of args) {
    const match = arg.match(/^(\d\d)=(scene|detail|concept)$/)
    if (!match) throw Error('Expected NN=scene, NN=detail or NN=concept')
    const [, id, kind] = match
    if (role(id) === 'missing' || (fixed(id) && kind !== 'concept')) throw Error('Cannot use ' + id + ' as ' + kind + ' (' + role(id) + ')')
    reviews[id] = { role: kind, hash: digest(id) }
  }
  writeFileSync(file, JSON.stringify(reviews, null, 2) + '\n')
  console.log('Reviewed ' + args.join(', ') + '. Run npm run refs to refresh the sheet, then npm run next.')
}

export function trackCrop(path, id) {
  requirePhoto(id)
  writeFileSync(path + '.source.json', JSON.stringify({
    id, original: digest(id), crop: createHash('sha256').update(readFileSync(path)).digest('hex')
  }))
}
export function cropSource(path) {
  const entry = JSON.parse(read(path + '.source.json') || 'null')
  if (!entry || !existsSync(path) || !usable(entry.id) || digest(entry.id) !== entry.original) return null
  return createHash('sha256').update(readFileSync(path)).digest('hex') === entry.crop ? entry.id : null
}
