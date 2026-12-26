// Were the test tools changed? new-project.sh writes their fingerprints (node scripts/tools.mjs --save). scripts/check.mjs is yours to extend and is not in the list.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const list = 'scripts/original.json',
  print = (f) => createHash('sha256').update(readFileSync(f)).digest('hex')
/** Names of tools that differ from the starter or are missing. null = no fingerprints to compare with. */
export function changedTools() {
  if (!existsSync(list)) return null
  return Object.entries(JSON.parse(readFileSync(list, 'utf8')))
    .filter(([f, h]) => !existsSync(f) || print(f) !== h)
    .map(([f]) => f)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes('--save'))
  writeFileSync(
    list,
    JSON.stringify(
      Object.fromEntries(
        readdirSync('scripts')
          .filter((f) => /\.(mjs|ts|html)$/.test(f) && f !== 'check.mjs')
          .sort()
          .map((f) => [`scripts/${f}`, print(`scripts/${f}`)]),
      ),
      null,
      1,
    ),
  )
