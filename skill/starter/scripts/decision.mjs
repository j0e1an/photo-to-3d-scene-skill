import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const read = f => existsSync(f) ? readFileSync(f) : Buffer.alloc(0)
const file = stage => 'status/decision-' + stage + '.json'
function fingerprint(stage) {
  const files = stage === 'plan' ? ['panel.json', 'rough.mjs', 'refs/invented/sheet.jpg'] : ['status/compare.json']
  if (stage === 'plan' && existsSync('refs/invented/use.jpg')) files.push('refs/invented/use.jpg')
  const h = createHash('sha256')
  for (const f of files) {
    if (!existsSync(f)) return null
    if (stage === 'view') {
      const { time, ...result } = JSON.parse(read(f))
      h.update(JSON.stringify(result))
    } else h.update(f).update(read(f))
  }
  return h.digest('hex')
}
/** kept = the approved layout is locked: a repaired shape does not ask the user again */
export function decision(stage, kept = false) {
  const record = JSON.parse(read(file(stage)).toString() || 'null')
  return record && (record.hash === fingerprint(stage) || (kept && record.state !== 'revise')) ? record : { state: 'pending' }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [stage, state, ...words] = process.argv.slice(2)
  if (!['plan','view'].includes(stage) || !['approved','revise','delegated'].includes(state) || !words.join(' ').trim())
    throw Error('npm run decide -- plan|view approved|revise|delegated "exact user words"')
  const hash = fingerprint(stage)
  if (!hash || !existsSync('status')) throw Error('Produce the review artifacts first')
  writeFileSync(file(stage), JSON.stringify({ state, hash, words: words.join(' ') }, null, 2))
  console.log('Recorded ' + stage + ' ' + state + '. Run npm run next.')
}
