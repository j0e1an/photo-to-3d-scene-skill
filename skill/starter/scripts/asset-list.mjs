// Reads and writes src/assets.ts, the list of downloaded assets.
import { readFileSync, writeFileSync } from 'node:fs'
const F = 'src/assets.ts',
  LISTS = ['MODELS', 'TEXTURES', 'SKIES', 'ART'],
  line = (k) => new RegExp(`^(export const ${k}: [^=]*= )(.*)$`, 'm')
export const readAssets = () => {
  const t = readFileSync(F, 'utf8')
  return Object.fromEntries(LISTS.map((k) => [k, JSON.parse(t.match(line(k))[2])]))
}
export const writeAssets = (a) => {
  let t = readFileSync(F, 'utf8').replace(/(interface ModelInfo \{(?:(?!own)[^}])*?)( \})/, '$1; own?: boolean$2') // files of older projects
  for (const k of LISTS) t = t.replace(line(k), (_, head) => head + JSON.stringify(a[k]))
  writeFileSync(F, t)
}
