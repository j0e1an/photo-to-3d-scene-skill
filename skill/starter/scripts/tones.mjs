// npm run tones -- 10=300,640,900,960      The colours of a surface in a photograph (box left,top,right,bottom from the grid of refs/measure/10.jpg, 0 to 1000), without its small specks:
// for "tones" of a floor of mixed stones, or for any "colour". Choose a part close to the camera, without people and without the mirror image of a lamp.
import { existsSync, readFileSync } from 'node:fs'
import { launch } from './browser.mjs'
const jobs = process.argv.slice(2).map((a) => a.match(/^(\d\d)=([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/)).filter(Boolean)
if (!jobs.length) { console.error('STOP: npm run tones -- 10=300,640,900,960     photograph = left,top,right,bottom (0 to 1000)'); process.exit(1) }
const b = await launch(), p = await b.newPage()
for (const [, n, ...box] of jobs) {
  if (!existsSync(`refs/${n}.jpg`)) { console.error(`STOP: refs/${n}.jpg does not exist`); await b.close(); process.exit(1) }
  const out = await p.evaluate(async ([src, [l, t, r, d]]) => {
    const i = await createImageBitmap(await (await fetch(src)).blob()), w = ((r - l) * i.width) / 1000, h = ((d - t) * i.height) / 1000, W = 48, H = Math.max(6, Math.round((48 * h) / w)), c = new OffscreenCanvas(W, H), g = c.getContext('2d')
    g.imageSmoothingQuality = 'high'; g.drawImage(i, (l * i.width) / 1000, (t * i.height) / 1000, w, h, 0, 0, W, H)
    const q = g.getImageData(0, 0, W, H).data, P = []
    for (let k = 0; k < q.length; k += 4) P.push([q[k], q[k + 1], q[k + 2]])
    // the brightest tenth is the lamps in the polish
    P.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]); P.length = Math.ceil(P.length * 0.9)
    let C = [0.1, 0.37, 0.63, 0.9].map((f) => P[Math.floor(f * (P.length - 1))].slice()), n = []
    for (let go = 0; go < 20; go++) { const S = C.map(() => [0, 0, 0, 0]); for (const v of P) { let m = 0, e = 1e9; C.forEach((c, j) => { const f = (c[0] - v[0]) ** 2 + (c[1] - v[1]) ** 2 + (c[2] - v[2]) ** 2; if (f < e) (e = f), (m = j) }); v.forEach((x, j) => (S[m][j] += x)); S[m][3]++ } C = S.map((s, j) => (s[3] ? s.slice(0, 3).map((x) => x / s[3]) : C[j])); n = S.map((s) => s[3]) }
    return C.map((c, j) => ({ hex: '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''), part: Math.round((100 * n[j]) / P.length) })).filter((c) => c.part > 4).sort((a, b) => b.part - a.part)
  }, ['data:image/jpeg;base64,' + readFileSync(`refs/${n}.jpg`).toString('base64'), box.map(Number)])
  console.log(`${n}: ${out.map((o) => `${o.hex} (${o.part} %)`).join('  ')}\n   "tones": ${JSON.stringify(out.map((o) => o.hex))}`)
}
await b.close()
