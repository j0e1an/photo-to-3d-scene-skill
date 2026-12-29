// Reads and writes src/assets.ts, the list of downloaded assets.
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
const F = 'src/assets.ts',
  LISTS = ['MODELS', 'TEXTURES', 'SKIES', 'ART'],
  line = (k) => new RegExp(`^(export const ${k}: [^=]*= )(.*)$`, 'm')
const read = () => {
    const t = readFileSync(F, 'utf8')
    return Object.fromEntries(LISTS.map((k) => [k, JSON.parse(t.match(line(k))[2])]))
  },
  before = new WeakMap()
export const readAssets = () => {
  const a = read()
  before.set(a, structuredClone(a))
  return a
}
/** Several helpers may build at the same time: only what THIS one changed goes into the file as it is now, one after the other. */
export const writeAssets = (a) => {
  const lock = F + '.lock'
  for (const t0 = Date.now(); ; ) {
    try { mkdirSync(lock); break } catch (e) {
      if (e.code !== 'EEXIST' && e.code !== 'EPERM') throw e
      let age = 0
      try { age = Date.now() - statSync(lock).mtimeMs } catch {}
      if (age > 5000) rmSync(lock, { recursive: true, force: true }) // left behind by a program that was stopped
      else if (Date.now() - t0 > 20000) throw new Error(`${lock} does not go away. Delete this folder and try again.`)
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15 + Math.random() * 25)
    }
  }
  try {
    const now = read(), was = before.get(a) ?? {}
    for (const k of LISTS) {
      for (const id of Object.keys(was[k] ?? {})) if (!(id in a[k])) delete now[k][id]
      for (const [id, v] of Object.entries(a[k])) if (JSON.stringify(v) !== JSON.stringify(was[k]?.[id])) now[k][id] = v
    }
    let t = readFileSync(F, 'utf8').replace(/(interface ModelInfo \{(?:(?!own)[^}])*?)( \})/, '$1; own?: boolean$2') // files of older projects
    for (const k of LISTS) t = t.replace(line(k), (_, head) => head + JSON.stringify(now[k]))
    writeFileSync(F + '.new', t)
    renameSync(F + '.new', F)
    before.set(a, structuredClone(a))
  } finally {
    rmSync(lock, { recursive: true, force: true })
  }
}
