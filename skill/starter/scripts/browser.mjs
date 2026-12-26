// Shared launcher. Uses Playwright's Chromium when installed, else the system one. GPU=1 keeps hardware acceleration.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
export const launch = (webgpu = false) => {
  const soft = !process.env.GPU,
    exe =
      process.env.CHROME ??
      (existsSync(chromium.executablePath()) ? undefined : ['/usr/bin/chromium', '/usr/bin/google-chrome'].find(existsSync))
  return chromium.launch({
    executablePath: exe,
    args: [
      '--no-sandbox',
      '--ignore-gpu-blocklist',
      '--disable-gpu-watchdog',
      ...(webgpu
        ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan', ...(soft ? ['--use-webgpu-adapter=swiftshader'] : [])]
        : []),
      ...(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),
    ],
  })
}
