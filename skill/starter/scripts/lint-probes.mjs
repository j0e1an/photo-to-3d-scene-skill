// npm run lint:probes   Finds bad cells in the baked light: size mismatch, NaN, black moods, moods that do not differ. Run after EVERY bake.
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'
const vite = await createServer({ logLevel: 'error', server: { middlewareMode: true, ws: false, hmr: false, watch: null }, appType: 'custom' }), { GRID } = await vite.ssrLoadModule('/src/config.ts'); await vite.close()
const { nx, ny, nz } = GRID; let failed = false
const hf = v => { const s = v & 32768 ? -1 : 1, e = (v >> 10) & 31, f = v & 1023; return e === 31 ? NaN : s * (e ? 2 ** (e - 15) * (1 + f / 1024) : 2 ** -14 * f / 1024) }, mean = {}
for (const m of ['active', 'night']) {
  const raw = readFileSync(`public/bake/${m}.bin`), d = new Uint16Array(raw.buffer, raw.byteOffset, raw.length >> 1); let sum = 0, bad = 0
  if (d.length !== nx * ny * nz * 24) { console.log(`FAIL  ${m}: file does not match GRID, bake again`); failed = true; continue }
  for (let i = 0; i < d.length; i++) if (i % 4 !== 3) { const v = hf(d[i]); if (Number.isFinite(v)) sum += v; else bad++ }
  mean[m] = sum / (d.length * 0.75); const wrong = bad || !(mean[m] > 0.001); if (wrong) failed = true
  console.log(`${wrong ? 'FAIL' : 'ok  '}  ${m}: mean ${mean[m].toFixed(3)}, ${bad} non-finite values`)
}
if (mean.night > mean.active * 0.8) { console.log('FAIL  the night mood is not clearly darker than the day'); failed = true }
process.exit(failed ? 1 : 0)
