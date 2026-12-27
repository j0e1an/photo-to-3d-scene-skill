// npm run flicker      Things that shimmer while one walks: two surfaces in the same place, stripes finer than a pixel, light that jumps.
// Every view is drawn from two places 0.01 mm apart, and once more turned round, with film grain, jitter and time standing still.
// Such a small step must change nothing. Pixels that change are marked red in shots/flicker/<view>.png, and the parts there are named.
import { mkdirSync, writeFileSync } from 'node:fs'
import { args, open } from './harness.mjs'
import { record } from './status.mjs'

const LIMIT = 0.003, // share of the picture that may change: more is seen while walking
  NOTE = 0.0004
const h = await open({ query: 'freeze&clean&pr=1', width: 768, height: 432 }),
  { page, bad } = h
mkdirSync('shots/flicker', { recursive: true })
await h.frames(1)
await page.evaluate(() => (window.app.pause(), document.getElementById('load')?.remove(), window.app.set(Object.keys(window.app.views)[0], false)))
const views = await page.evaluate(() =>
  Object.entries(window.app.views).flatMap(([k, v]) => [
    { ...v, name: k },
    { name: k + '-back', pos: v.pos, look: v.pos.map((p, i) => (i === 1 ? v.look[1] : 2 * p - v.look[i])) },
  ]),
)
const worst = {}
for (const v of views.filter((v) => !args.only || args.only.split(',').includes(v.name))) {
  const r = await page.evaluate(async (v) => {
    const { optics, cam, scene, renderer, THREE } = window.app,
      lum = async () => {
        const t = optics.rt.main,
          d = await renderer.readRenderTargetPixelsAsync(t, 0, 0, t.width, t.height),
          out = new Float32Array(t.width * t.height),
          hf = THREE.DataUtils.fromHalfFloat
        for (let i = 0; i < out.length; i++) out[i] = hf(d[i * 4]) * 0.3 + hf(d[i * 4 + 1]) * 0.59 + hf(d[i * 4 + 2]) * 0.11
        return out
      }
    // only the scene itself, without anti-aliasing: that would hide the fault in a still picture and not while walking
    window.app.look(v)
    const base = cam.position.clone(),
      shot = async (dx) => {
        cam.position.set(base.x + dx, base.y + dx * 0.7, base.z + dx * 0.4)
        optics.frame = 7 // the same jitter every time
        optics.render(true)
        return lum()
      }
    await shot(0)
    const a = await shot(0),
      b = await shot(1e-5),
      w = optics.rt.main.width,
      hh = optics.rt.main.height,
      c = Object.assign(document.createElement('canvas'), { width: w, height: hh }),
      g = c.getContext('2d'),
      im = g.createImageData(w, hh),
      hits = []
    let n = 0
    for (let i = 0; i < a.length; i++) {
      const x = i % w,
        y = hh - 1 - Math.floor(i / w),
        o = (y * w + x) * 4,
        s = 255 * Math.min(1, a[i]) ** (1 / 2.2),
        off = Math.abs(a[i] - b[i]) > 0.02 + 0.12 * Math.max(a[i], b[i])
      if (off) {
        n++
        hits.push([x, y])
      }
      im.data.set(off ? [255, 0, 0, 255] : [s, s, s, 255], o)
    }
    g.putImageData(im, 0, 0)
    // what lies there?
    cam.position.copy(base)
    cam.clearViewOffset()
    cam.updateMatrixWorld()
    const names = {},
      many = Math.min(30, hits.length)
    let twins = 0
    for (let k = 0; k < many; k++) {
      const [x, y] = hits[Math.floor((k * hits.length) / many)],
        ray = new THREE.Raycaster(),
        all = []
      ray.setFromCamera(new THREE.Vector2((2 * (x + 0.5)) / w - 1, 1 - (2 * (y + 0.5)) / hh), cam)
      // patches of dirt, water and glass lie close to other things on purpose
      scene.traverse((m) => m.isMesh && m.visible && !m.isInstancedMesh && !/^(sky dome|decal|water|glass)/.test(m.name) && ray.intersectObject(m, false, all))
      all.sort((p, q) => p.distance - q.distance)
      if (!all[0]) continue
      const p = all[0].point.toArray().map((q) => q.toFixed(2)).join(', '),
        twin = all[1] && all[1].distance - all[0].distance < 0.0005 ? ` and ${all[1].object.name.split('|')[0]} in the SAME place` : ''
      if (twin) twins++
      names[`${all[0].object.name.split('|')[0]}${twin} near (${p})`] = 1
    }
    return { share: n / a.length, twins, names: Object.keys(names).sort((p, q) => +q.includes('SAME') - +p.includes('SAME')).slice(0, 4), png: c.toDataURL('image/png').split(',')[1] }
  }, v)
  worst[v.name] = r.share
  const fail = r.share > LIMIT || (r.twins > 2 && r.share > 0.001) // a few points far away are not worth another round
  console.log(`${fail ? 'FAIL' : r.share > NOTE ? 'note' : 'ok  '}  ${v.name}: ${(r.share * 100).toFixed(3)}% of the pixels change (at most ${LIMIT * 100}%)${r.twins ? `, two surfaces in one place under ${r.twins} of them` : ''}`)
  if (r.share > 0) writeFileSync(`shots/flicker/${v.name}.png`, Buffer.from(r.png, 'base64'))
  if (fail) bad(`${v.name}: look at the red pixels in shots/flicker/${v.name}.png. There: ${r.names.join('; ') || 'nothing solid'}. Same place twice: move one of the two by 2 mm or leave it out.`)
}
if (!args.only) record('flicker', !h.problems.length, { worst })
await h.finish()
