// Shared launcher. Uses Playwright's Chromium when installed, else the system one.
// The graphics card is used when there is one (asked once, remembered in status/graphics.json). GPU=0 = always the processor, GPU=1 = ask again.
import { chromium } from 'playwright'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const FILE = 'status/graphics.json',
  own = () => existsSync(chromium.executablePath()),
  places = ['/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ...[process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap((d) => [`${d}\\Google\\Chrome\\Application\\chrome.exe`, `${d}\\Microsoft\\Edge\\Application\\msedge.exe`])],
  exe = () => process.env.CHROME ?? (own() ? undefined : places.find(existsSync)),
  start = (soft, webgpu) =>
    chromium.launch({
      // the small headless shell knows no graphics card; the whole browser does
      ...(exe() ? { executablePath: exe() } : soft ? {} : { channel: 'chromium' }),
      args: [
        '--no-sandbox',
        '--ignore-gpu-blocklist',
        '--disable-gpu-watchdog',
        ...(webgpu ? ['--enable-unsafe-webgpu', ...(process.platform === 'linux' ? ['--enable-features=Vulkan'] : []), ...(soft ? ['--use-webgpu-adapter=swiftshader'] : [])] : []),
        ...(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu', ...({ win32: ['--use-angle=d3d11'], darwin: ['--use-angle=metal'] }[process.platform] ?? [])]),
      ],
    })
const isSoft = (name) => !name || /swiftshader|llvmpipe|softpipe|software|basic render|svga3d/i.test(name)
let known
/** true when a real graphics card draws */
export async function graphics() {
  if (known !== undefined) return known
  if (process.env.GPU === '0') return (known = false)
  if (process.env.GPU !== '1' && existsSync(FILE)) return (known = JSON.parse(readFileSync(FILE, 'utf8')).card)
  let name = '', b
  try {
    b = await start(false, false)
    const p = await b.newPage()
    name = await p.evaluate(() => {
      const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info')
      return g ? String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : ''
    })
  } catch {
    name = ''
  }
  await b?.close().catch(() => {})
  known = !isSoft(name)
  mkdirSync('status', { recursive: true })
  writeFileSync(FILE, JSON.stringify({ card: known, name }))
  console.log(known ? `Pictures are drawn by the graphics card: ${name}` : 'No graphics card can be used here: the processor draws the pictures, which is slow. Repair several things for each picture.')
  return known
}
export const launch = async (webgpu = false) => start(!(await graphics()), webgpu)
