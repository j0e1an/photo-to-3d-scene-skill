// Shared by check, capture and debug: serves dist/, opens the page once, collects every error.
import { preview } from 'vite'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { launch } from './browser.mjs'
import { STAMP, stamp } from './stamp.mjs'
export const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, '').split('=')
    return [k, v.length ? v.join('=') : '1']
  }),
)
const newest = (p) =>
  statSync(p).isDirectory() ? Math.max(0, ...readdirSync(p).map((f) => newest(p + '/' + f))) : statSync(p).mtimeMs
export async function open({ query, width, height, webgpu = false }) {
  const stop = (m) => {
    console.error('STOP: ' + m)
    process.exit(1)
  }
  if (!existsSync('public/bake/night.bin')) stop('no baked light. Run "npm run bake:draft", then "npm run build".')
  if (!existsSync('dist/index.html')) stop('no dist/. Run "npm run build" first.')
  if (Math.max(...['src', 'public', 'index.html'].map(newest)) > statSync('dist/index.html').mtimeMs)
    stop('dist/ is older than src/ or public/ (a bake counts). Run "npm run build" first.')
  if (!existsSync(STAMP) || readFileSync(STAMP, 'utf8') !== stamp())
    console.warn(
      'WARNING: src/ changed after the last bake. If you touched geometry, colours, lamps, GRID or LEVELS, the light in these pictures is wrong: npm run bake:draft && npm run build',
    )
  const server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 0 } }),
    browser = await launch(webgpu),
    problems = []
  const page = await browser.newPage({ viewport: { width, height } }),
    bad = (m) => {
      problems.push(m)
      console.error('  !', m)
    }
  page.on('console', (m) => {
    if (m.type() === 'error') bad('console: ' + m.text().slice(0, 1200))
  })
  page.on('pageerror', (e) => bad('page error: ' + (e.stack ?? e.message).slice(0, 1200)))
  // a picture that the page itself no longer wants (the reference in the corner changes while one walks) is no fault
  page.on('requestfailed', (r) => { if (!(r.resourceType() === 'image' && r.failure()?.errorText === 'net::ERR_ABORTED')) bad('request failed: ' + r.url()) })
  page.on('response', (r) => {
    if (r.status() >= 400) bad(`HTTP ${r.status()} ${r.url()}`)
  })
  await page.goto(`${server.resolvedUrls.local[0]}?${query}${webgpu ? '' : '&backend=webgl'}`)
  const frames = async (n) => {
    await page.waitForFunction(
      (n) => (window.app && window.app.frames >= n) || document.getElementById('step')?.textContent.includes('Could not start'),
      n,
      { timeout: 240000, polling: 200 },
    )
    if (!(await page.evaluate(() => !!window.app)))
      throw new Error(await page.evaluate(() => document.getElementById('step').textContent))
  }
  const finish = async () => {
    await browser.close()
    console.log(problems.length ? `FAILED: ${problems.length} problem(s)` : 'PASS')
    process.exit(problems.length ? 1 : 0)
  }
  return { page, problems, bad, frames, finish }
}
