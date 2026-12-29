// npm run capture [-- --only=01,04 --size=1280x720 --frames=6 --backend=webgpu --out=shots]
// Photographs every SHOTS entry of src/config.ts and fails on any error, blank image or bad exposure. Defaults: 1920x1080, 12 frames.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { args, open } from './harness.mjs'
import { look, record, result } from './status.mjs'
const [width, height] = (args.size ?? '1920x1080').split('x').map(Number),
  frames = +(args.frames ?? 12),
  gpu = args.backend === 'webgpu',
  out = args.out ?? (gpu ? 'shots/webgpu' : 'shots')
if (gpu && width % 64) {
  console.error('WebGPU read-back needs a width divisible by 64, e.g. 1280x720 or 1920x1080')
  process.exit(1)
}
mkdirSync(out, { recursive: true })
const h = await open({ query: 'freeze&clean&pr=1', width, height, webgpu: gpu }),
  { page, bad } = h,
  stat = {},
  // a place at night ("when": "night"): dark corners are right there
  least = (existsSync('room.json') && /"when"\s*:\s*"night"/.test(readFileSync('room.json', 'utf8'))) || existsSync('src/room.ts') && /export const SUN\b[^\n]*path: \[\[-?\d+,-/.test(readFileSync('src/room.ts', 'utf8')) ? 38 : 70
try {
  await h.frames(1)
  if (gpu && !(await page.evaluate(() => !!window.app.renderer.backend.isWebGPUBackend)))
    bad('expected the WebGPU backend, got WebGL2')
  const names = (await page.evaluate(() => window.app.shots)).map((s) => s[0]),
    unknown = (args.only ?? '').split(',').filter((o) => o && !names.some((n) => n.startsWith(o)))
  if (unknown.length) bad(`no shot is called ${unknown.join(', ')}. There are: ${names.join(', ')}`)
  for (const [name, view, night] of (await page.evaluate(() => window.app.shots)).filter(
    (s) => !args.only || args.only.split(',').some((o) => s[0].startsWith(o)),
  )) {
    const t = Date.now()
    await page.evaluate(
      ([v, n]) => {
        window.app.set(v, n)
        window.app.resume()
      },
      [view, night],
    )
    await h.frames(frames)
    const info = await page.evaluate(() => {
      window.app.pause()
      document.getElementById('load')?.remove()
      const i = window.app.renderer.info.render
      return { calls: i.drawCalls, tris: i.triangles }
    })
    // Headless software Vulkan never presents a WebGPU canvas (screenshots are pure white), so that backend is read back from the film pass.
    const png = gpu
      ? Buffer.from(
          (
            await page.evaluate(async () => {
              const o = window.app.optics,
                d = await o.snapshot(),
                c = Object.assign(document.createElement('canvas'), { width: o.w, height: o.h })
              c.getContext('2d').putImageData(new ImageData(d, o.w, o.h), 0, 0)
              return c.toDataURL('image/png')
            })
          ).split(',')[1],
          'base64',
        )
      : await page.screenshot({ timeout: 120000 })
    writeFileSync(`${out}/${name}.png`, png)
    if (out === 'shots') record('shots', true, { of: { ...result('shots')?.of, [name]: look() } }) // npm run like: is this picture still true?
    const s = (stat[name] = await page.evaluate(async (b) => {
      const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + b)).blob()),
        c = new OffscreenCanvas(480, 270),
        g = c.getContext('2d')
      g.drawImage(i, 0, 0, 480, 270)
      const d = g.getImageData(0, 0, 480, 270).data
      let sum = 0,
        sq = 0,
        white = 0,
        black = 0,
        warm = 0,
        n = d.length / 4
      for (let k = 0; k < d.length; k += 4) {
        const y = 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]
        sum += y
        sq += y * y
        if (Math.min(d[k], d[k + 1], d[k + 2]) > 250) white++
        if (y < 5) black++
        warm += d[k] - d[k + 2]
      }
      return {
        mean: sum / n,
        sd: Math.sqrt(sq / n - (sum / n) ** 2),
        white: (100 * white) / n,
        black: (100 * black) / n,
        warm: warm / n,
      }
    }, png.toString('base64')))
    console.log(
      `${name}  ${((Date.now() - t) / 1000).toFixed(0)} s  ${gpu ? 'WebGPU' : 'WebGL2'}  ${info.calls} draws  ${(info.tris / 1e6).toFixed(2)} M tris  mean ${s.mean.toFixed(0)}  sd ${s.sd.toFixed(0)}  white ${s.white.toFixed(1)}%  black ${s.black.toFixed(1)}%  warmth ${s.warm.toFixed(0)}`,
    )
    if (s.sd < 12) bad(`${name}: blank or nearly uniform`)
    if (s.white > 9) bad(`${name}: ${s.white.toFixed(1)}% of the picture is clipped white; lower emissive gains or exposure`)
    if (s.black > 15) bad(`${name}: ${s.black.toFixed(1)}% is crushed black; light does not reach part of the scene`)
    if (!night && (s.mean < least || s.mean > 205)) bad(`${name}: ${least < 70 ? '' : 'day '}exposure mean ${s.mean.toFixed(0)} is outside ${least}-205`)
  }
  const list = await page.evaluate(() => window.app.shots),
    lampsOff = existsSync('src/room.ts') && /\blamps"?: ?false|export const SUN\b.*= null/.test(readFileSync('src/room.ts', 'utf8')) // windows by day, lamps in the evening: either may be the brighter one. Without windows (SUN = null, underground) day and evening are the same
  for (const [d, v, n] of list)
    if (!n && !lampsOff)
      for (const [e, w, m] of list)
        if (m && v === w && stat[d] && stat[e] && stat[e].mean > stat[d].mean * 0.8)
          least < 70 || bad(`${e} is hardly darker than ${d}: check LEVELS`)
} catch (e) {
  bad(e.message.slice(0, 800))
}
if (!gpu && !args.out)
  record(!args.only && width >= 1920 ? 'capture' : 'draft', !h.problems.length, {
    size: `${width}x${height}`,
    shots: stat,
    problems: h.problems,
  })
else if (gpu) record('webgpu', !h.problems.length, { shots: Object.keys(stat) })
await h.finish()
