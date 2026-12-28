// What is that thing in the picture? Three questions, answered with data instead of guesses.
//   npm run debug -- --view=hero --pixel=820,250;60,650     which surfaces lie under these 1920x1080 pixels (nearest first)
//   npm run debug -- --view=hero --buffers                  writes shots/debug/*.png: main (raw render), ao, ssr, comp (combined)
//   npm run debug -- --view=hero --lights=820,250           linear RGB there with each real-time light off in turn
//   npm run debug -- --spot="spot 1.2,1.6,..."               the place a visitor reported with key R: writes shots/debug/spot.png; works with all the others
// Add --night for the night mood.
import { mkdirSync, writeFileSync } from 'node:fs'
import { args, open } from './harness.mjs'
const h = await open({ query: 'freeze&clean&pr=1', width: 1920, height: 1080 }),
  { page } = h,
  points = (s) => s.split(';').map((p) => p.split(',').map(Number))
await h.frames(1)
if (!args.spot) await page.evaluate(
  ([v, n]) => {
    window.app.set(v ?? Object.keys(window.app.views)[0], n)
    window.app.resume()
  },
  [args.view, !!args.night],
)
if (args.spot) {
  const n = args.spot.replace(/^spot\s*/, '').split(',').map(Number)
  if (n.length < 5 || n.some((v) => !Number.isFinite(v))) throw new Error('--spot needs the text from the .txt file: spot x,y,z,yaw,pitch,mood,sun')
  await page.evaluate(([x, y, z, yaw, pitch, mood, sun]) => {
    const c = Math.cos(pitch)
    window.app.set({ name: 'spot', pos: [x, y, z], look: [x - Math.sin(yaw) * c, y + Math.sin(pitch), z - Math.cos(yaw) * c] }, !!mood)
    if (sun) window.app.sun(sun)
    window.app.resume()
  }, n)
}
await h.frames(args.spot ? 6 : 2)
await page.evaluate(() => window.app.pause())
if (args.spot) {
  mkdirSync('shots/debug', { recursive: true })
  writeFileSync('shots/debug/spot.png', await page.screenshot({ timeout: 120000 }))
  console.log('shots/debug/spot.png')
}
if (args.pixel)
  console.log(
    await page.evaluate((pts) => {
      const { scene, cam, THREE } = window.app,
        lines = []
      cam.clearViewOffset()
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      scene.updateMatrixWorld(true)
      for (const [px, py] of pts) {
        const ray = new THREE.Raycaster()
        ray.layers.enableAll()
        ray.setFromCamera(new THREE.Vector2(px / 960 - 1, 1 - py / 540), cam)
        const hits = []
        scene.traverse((m) => {
          if (m.isMesh && m.visible) {
            const s = m.material.side
            m.material.side = THREE.DoubleSide
            ray.intersectObject(m, false, hits)
            m.material.side = s
          }
        })
        lines.push(`pixel ${px},${py}`)
        hits
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 5)
          .forEach((i) => {
            const c = i.object.geometry.attributes.color,
              k = i.face.a
            lines.push(
              `   ${i.distance.toFixed(2)} m  ${i.object.name.split('|').slice(0, 2).join(' ').padEnd(18)} at (${i.point
                .toArray()
                .map((v) => v.toFixed(3))
                .join(', ')})  colour ${c ? new THREE.Color(c.getX(k), c.getY(k), c.getZ(k)).getHexString() : '-'}`,
            )
          })
      }
      return lines.join('\n')
    }, points(args.pixel)),
  )
const half = `const hf = v => { const e = (v >> 10) & 31, f = v & 1023; return e === 31 ? 1e4 : e ? 2 ** (e - 15) * (1 + f / 1024) : 2 ** -14 * f / 1024 };`
if (args.buffers) {
  mkdirSync('shots/debug', { recursive: true })
  for (const k of ['main', 'ao', 'ssr', 'comp']) {
    const url =
      await page.evaluate(`(async () => { ${half} const a = window.app, t = a.optics.rt['${k}'], w = t.width, h = t.height, d = await a.renderer.readRenderTargetPixelsAsync(t, 0, 0, w, h), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'), im = g.createImageData(w, h)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4, j = (y * w + x) * 4; for (let q = 0; q < 3; q++) im.data[j + q] = 255 * Math.min(1, ${k === 'ao' ? 'hf(d[i])' : k === 'ssr' ? 'hf(d[i + q]) * hf(d[i + 3]) * 3' : 'hf(d[i + q])'}) ** (1 / 2.2); im.data[j + 3] = 255 }
      g.putImageData(im, 0, 0); return c.toDataURL('image/png') })()`)
    writeFileSync(`shots/debug/${k}.png`, Buffer.from(url.split(',')[1], 'base64'))
    console.log(`shots/debug/${k}.png`)
  }
}
if (args.lights)
  console.log(
    await page.evaluate(`(async () => { ${half} const a = window.app, pts = ${JSON.stringify(points(args.lights))}, L = [], out = []
  // mean of 8 jittered frames and 9x9 pixels: a single pixel of textured floor varies more than most lights do
  const read = async () => { const sum = pts.map(() => [0, 0, 0]); for (let f = 0; f < 8; f++) { a.optics.render(false); const t = a.optics.rt.main, d = await a.renderer.readRenderTargetPixelsAsync(t, 0, 0, t.width, t.height); pts.forEach(([x, y], n) => { for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) for (let k = 0; k < 3; k++) sum[n][k] += hf(d[((t.height - 1 - y - j) * t.width + x + i) * 4 + k]) / 648 }) } return sum.map(v => v.map(q => q.toFixed(3)).join(' ')).join('   |   ') }
  out.push('all lights on          ' + await read()); a.scene.traverse(o => { if (o.isLight) L.push(o) })
  for (const l of L) { l.visible = false; out.push((l.type + ' off').padEnd(23) + await read()); l.visible = true }
  out.push('Little change = the light comes from the baked probes, reflections or the surface itself (npm run lint:probes).'); return out.join('\\n') })()`),
  )
await h.finish()
