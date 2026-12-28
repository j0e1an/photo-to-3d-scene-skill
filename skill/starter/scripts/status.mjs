// Every tool records its result here, together with a fingerprint of the scene, so that `npm run next` and `npm run report` use facts.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { stamp } from './stamp.mjs'
/** fingerprint of all that one sees in a picture: the scene, the drawn things, the materials */
export const look = () => createHash('sha256').update(stamp()).update(['rough.mjs', 'src/skins.json'].map((f) => (existsSync(f) ? readFileSync(f, 'utf8') : '')).join('|')).digest('hex').slice(0, 16)
const file = (name) => `status/${name}.json`
export function record(name, ok, data = {}) {
  mkdirSync('status', { recursive: true })
  writeFileSync(file(name), JSON.stringify({ ok, stamp: stamp(), time: new Date().toISOString(), ...data }, null, 1))
}
/** null when never run. fresh = the scene has not changed since. */
export function result(name) {
  if (!existsSync(file(name))) return null
  const r = JSON.parse(readFileSync(file(name), 'utf8'))
  return { ...r, fresh: r.stamp === stamp() }
}
