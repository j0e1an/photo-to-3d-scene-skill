import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'

const source = fileURLToPath(new URL('../starter/', import.meta.url))
if (!process.argv[2]) throw Error('Supply a new project directory')
const dest = resolve(process.argv[2])
if ((dest + '/').replaceAll('\\', '/').toLowerCase().startsWith(source.replaceAll('\\', '/').toLowerCase()))
  throw Error('Create the project outside the starter directory')
const skip = new Set(['node_modules', 'dist', 'status', 'shots', 'refs', 'downloads'])
const files = readdirSync(source).filter(f => !skip.has(f))
for (const f of files) if (existsSync(join(dest, f))) throw Error('Would overwrite ' + join(dest, f))
mkdirSync(dest, { recursive: true })
for (const f of files) cpSync(join(source, f), join(dest, f), { recursive: true, errorOnExist: true, force: false })
process.chdir(dest)
function run(program, ...args) {
  const r = spawnSync(program, args, { stdio: 'inherit', shell: process.platform === 'win32' && program === 'npm' })
  if (r.error) throw r.error
  if (r.status !== 0) process.exit(r.status ?? 1)
}
run(process.execPath, 'scripts/tools.mjs', '--save')
run('npm', 'ci', '--no-audit', '--no-fund')
const load = createRequire(join(dest, 'package.json'))
if (![process.env.CHROME, load('playwright').chromium.executablePath(), '/usr/bin/chromium', '/usr/bin/google-chrome'].some(p => p && existsSync(p)))
  run(process.execPath, join(load.resolve('playwright/package.json'), '..', 'cli.js'), 'install', 'chromium')
run('npm', 'run', 'assets')
console.log('READY. Change directory to ' + dest + ' and run npm run next')
