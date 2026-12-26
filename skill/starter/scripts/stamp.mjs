// Fingerprint of the files that decide the baked light, so the other scripts can tell when a bake is out of date.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
export const STAMP = 'public/bake/source.txt'
export const stamp = () => {
  const h = createHash('sha256')
  for (const f of readdirSync('src')
    .filter((f) => f.endsWith('.ts') && f !== 'main.ts')
    .sort())
    h.update(f + readFileSync('src/' + f))
  return h.digest('hex')
}
