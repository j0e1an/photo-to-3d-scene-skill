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
const digest = id => createHash('sha256').update(readFileSync('refs/' + id + '.jpg')).digest('hex')
export function role(id) {
  if (!/^\d{2}$/.test(id) || !existsSync('refs/' + id + '.jpg')) return 'missing'
  if (id === oldConcept || sources.some(s => s.startsWith(id + '.jpg | GENERATED'))) return 'concept'
  const entry = reviews[id]
  return entry && entry.hash === digest(id) ? entry.role : 'unreviewed'
}
export function usable(id, sceneOnly = false) {
  const kind = role(id)
  return kind === 'scene' || (!sceneOnly && kind === 'detail')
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
    if (role(id) === 'missing' || (role(id) === 'concept' && kind !== 'concept')) throw Error('Cannot use ' + id + ' as ' + kind + ' (' + role(id) + ')')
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
