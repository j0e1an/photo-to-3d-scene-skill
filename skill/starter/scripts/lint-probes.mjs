// npm run lint:probes   Finds bad cells in the baked light: size mismatch, NaN, black moods, moods that do not differ. Run after EVERY bake.
import { readFileSync, readdirSync } from 'node:fs'
import { record } from './status.mjs'
import { createServer } from 'vite'
const vite = await createServer({
    logLevel: 'error',
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    appType: 'custom',
  }),
  { GRID, LIGHT } = await vite.ssrLoadModule('/src/config.ts'),
  sunny = !!LIGHT?.sun
await vite.close()
const { nx, ny, nz } = GRID
let failed = false
const hf = (v) => {
    const s = v & 32768 ? -1 : 1,
      e = (v >> 10) & 31,
      f = v & 1023
    return e === 31 ? NaN : s * (e ? 2 ** (e - 15) * (1 + f / 1024) : (2 ** -14 * f) / 1024)
  },
  mean = {}
for (const m of ['active', 'night']) {
  const raw = readFileSync(`public/bake/${m}.bin`),
    d = new Uint16Array(raw.buffer, raw.byteOffset, raw.length >> 1)
  let sum = 0,
    bad = 0
  if (d.length !== nx * ny * nz * 24) {
    console.log(`FAIL  ${m}: file does not match GRID, bake again`)
    failed = true
    continue
  }
  for (let i = 0; i < d.length; i++)
    if (i % 4 !== 3) {
      const v = hf(d[i])
      if (Number.isFinite(v)) sum += v
      else bad++
    }
  mean[m] = sum / (d.length * 0.75)
  const wrong = bad || (!sunny && !(mean[m] > 0.001))
  if (wrong) failed = true
  console.log(`${wrong ? 'FAIL' : 'ok  '}  ${m}: mean ${mean[m].toFixed(3)}, ${bad} non-finite values`)
}
if (sunny) {
  for (const f of readdirSync('public/bake').filter((f) => f.startsWith('sun'))) {
    const raw = readFileSync('public/bake/' + f), d = new Uint16Array(raw.buffer, raw.byteOffset, raw.length >> 1)
    let sum = 0, bad = 0
    for (let i = 0; i < d.length; i++) if (i % 4 !== 3) Number.isFinite(hf(d[i])) ? (sum += hf(d[i])) : bad++
    if (bad || !(sum > 0)) failed = true
    console.log(`${bad || !(sum > 0) ? 'FAIL' : 'ok  '}  ${f}: mean ${(sum / d.length / 0.75).toFixed(3)}${sum > 0 ? '' : ': no daylight comes in. Is there an opening?'}`)
  }
} else if (mean.night > mean.active * 0.8) {
  console.log(
    `FAIL  the second mood is not clearly darker than the first: ${(mean.night / mean.active).toFixed(2)} of its light, at most 0.80. Lower the second value of the strongest LEVELS`,
  )
  failed = true
}
record('light', !failed)
process.exit(failed ? 1 : 0)
