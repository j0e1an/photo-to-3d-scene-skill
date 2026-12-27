// The Prisma engine (github.com/Mdx2025/prisma-render, Apache-2.0): shapes and photoreal pictures on the processor, no graphics card, no Blender.
// It is fetched once in a fixed version and built once (1 to 2 minutes) into a folder of the user, never into the project.
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const VERSION = '0120ca410642b7a448cd37db126dc7c11bc44dc4',
  HOME = join(homedir(), '.cache', 'photoreal', 'prisma-' + VERSION.slice(0, 8)),
  WORKER = join(HOME, 'build', 'studio'),
  win = process.platform === 'win32',
  works = (c, a = ['--version']) => { try { return spawnSync(c, a, { timeout: 60000 }).status === 0 } catch { return false } }
export const python = () => ['python3', 'python', 'py'].find((c) => works(c, ['-c', 'import sys; sys.exit(sys.version_info < (3, 9))']))
/** null when ready, else what is missing */
export function setup(say = console.log) {
  if (existsSync(WORKER)) return null
  if (!python()) return 'Python 3.9 or newer is missing. Ask the user to install it (python.org).'
  if (!works('git')) return 'git is missing. Ask the user to install it (git-scm.com).'
  // a compiler that is there, else the portable one (zig) through uv: nothing is installed in the system
  const c = !win && !process.env.PHOTO3D_ZIG && works('c++') ? ['c++', '-march=native'] : works('uv') ? ['uv', 'tool', 'run', '--from', 'ziglang==0.17.1', 'python-zig', 'c++', '-fexperimental-library'] : works('zig', ['version']) ? ['zig', 'c++', '-fexperimental-library'] : null
  if (!c) return win ? 'a compiler is missing. Ask the user whether you may install uv (docs.astral.sh/uv); it brings a portable one.' : 'a C++ compiler is missing. Ask the user to install one (Linux: build-essential, macOS: xcode-select --install), or uv.'
  try {
    if (!existsSync(join(HOME, 'studio', 'main.cpp'))) {
      say('Fetching the Prisma engine, once ...')
      mkdirSync(HOME, { recursive: true })
      const g = (...a) => execFileSync('git', a, { cwd: HOME, stdio: 'pipe' })
      g('init', '-q'); g('fetch', '-q', '--depth', '1', 'https://github.com/Mdx2025/prisma-render.git', VERSION); g('checkout', '-q', 'FETCH_HEAD')
    }
    say('Building it, once, 1 to 2 minutes ...')
    mkdirSync(join(HOME, 'build'), { recursive: true })
    const here = fileURLToPath(new URL('./prisma/', import.meta.url)), out = join(HOME, 'build', win ? 'new.exe' : 'new')
    execFileSync(c[0], [...c.slice(1), '-std=c++20', '-O3', '-ffp-contract=off', '-fno-math-errno', ...(win ? ['-I' + here] : ['-pthread']), '-Iinclude', 'studio/main.cpp', ...(win ? [join(here, 'binary.cpp')] : []), '-o', out, ...(process.platform === 'linux' && c[0] === 'c++' ? ['-ldl'] : [])], { cwd: HOME, stdio: 'pipe', timeout: 900000 })
    copyFileSync(out, WORKER) // the Python part looks for this name on every system
    return null
  } catch (e) {
    return `the engine could not be built: ${String(e.stderr ?? e.message).split('\n').filter((l) => /error|fatal/i.test(l)).slice(0, 3).join(' | ').slice(0, 500) || e.message.slice(0, 300)}`
  }
}
/** Runs one Prisma command; throws with its own message. Paths must be absolute. */
export function prisma(...a) {
  const r = spawnSync(python(), [join(HOME, 'studio', 'cli.py'), ...a.map(String)], { cwd: HOME, encoding: 'utf8', timeout: 900000, maxBuffer: 1 << 26 })
  const last = r.stdout?.trim().split('\n').at(-1) ?? ''
  let j = null
  try { j = JSON.parse(last) } catch {}
  if (r.status !== 0 || j?.ok === false) throw new Error(j?.error ?? (r.stderr || last || 'Prisma stopped').slice(-400))
  return j
}
/** The studio light of Prisma, scaled to an object of this size (mm). */
export function light(size, ev = 0.2) {
  const d = JSON.parse(readFileSync(join(HOME, 'examples/studio/tabletop.json'), 'utf8')), k = size / 106
  for (const l of d.lights) {
    l.pos = [l.pos[0] * k, l.pos[1] * k, l.pos[2] * k]
    l.target = [0, size / 2, 0]
    l.size = l.size.map((v) => v * k)
  }
  delete d.marble
  return { ...d, ev, blue_noise: true, detail: true, textures: {}, floor: [0.8, 0.8, 0.79], floor_rough: 0.8, floor_radius: 500 * k, sweep: { angle: 25, start: 115 * k, radius: 150 * k } }
}
export const saveJson = (f, d) => writeFileSync(f, JSON.stringify(d))
