// npm run measure -- 07 12                                   How large is the real place? Plan from above in metres out of ONE photograph: refs/measure/07.jpg
// npm run measure -- 07 "gate=300,740,430,960" "column=..."    The real size and place of things: a box round each, left,top,right,bottom in thousandths of the picture (0 to 1000).
// Everything goes into refs/measure/measured.json. The photograph must show the floor. One photograph sees only its front side: "depth_seen" is what it shows, not the whole depth.
// The measuring is done by MoGe-2 (github.com/microsoft/MoGe, MIT licence). It is fetched once into a folder of the user: 3 to 8 GB, some minutes. A graphics card is not necessary.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const VERSION = '7ff472ddecc2f05fa2efc5396337b3e0de5f7247', UTILS = 'https://github.com/EasternJournalist/utils3d-moge/archive/62f09d58509485564e24d5d9f6aac9ee9ebc0c37.zip',
  HOME = join(homedir(), '.cache', 'photoreal', 'moge-' + VERSION.slice(0, 8)), PY = join(HOME, 'env', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'), READY = join(HOME, 'ready'),
  stop = (t) => { console.error('STOP: ' + t); process.exit(1) }, run = (c, a, o = {}) => { const r = spawnSync(c, a, { encoding: 'utf8', maxBuffer: 1 << 26, ...o }); if (r.status !== 0) throw new Error((r.stderr || r.error?.message || c).trim().split('\n').slice(-4).join(' | ').slice(-600)); return r.stdout }
const args = process.argv.slice(2), photos = args.filter((a) => /^\d\d$/.test(a)), boxes = args.filter((a) => a.includes('=') && !a.startsWith('--')).map((a) => { const i = a.lastIndexOf('='), b = a.slice(i + 1).split(/[ ,]+/).map(Number); if (b.length !== 4 || b.some((v) => !(v >= 0 && v <= 1000)) || b[0] === b[2] || b[1] === b[3]) stop(`"${a}": write name=left,top,right,bottom, each 0 to 1000`); return { name: a.slice(0, i).trim(), box: b } })
if (!photos.length) stop('Which photograph?  npm run measure -- 07     then with things:  npm run measure -- 07 "gate=300,740,430,960"')
if (boxes.length && photos.length > 1) stop('Things are marked in ONE photograph at a time.')
for (const p of photos) if (!existsSync(`refs/${p}.jpg`)) stop(`refs/${p}.jpg does not exist`)
if (!existsSync(READY)) {
  if (spawnSync('uv', ['--version']).status !== 0) stop('uv is missing. Ask the user whether you may install it (docs.astral.sh/uv). Without it: estimate sizes from things whose size is known (a door 2.1 m, a person 1.7 m, a step 0.17 m).')
  try {
    console.log('Fetching the measuring tool, once: 3 to 8 GB, some minutes. Use a long timeout; if it is stopped, start it again.')
    mkdirSync(HOME, { recursive: true })
    if (!existsSync(join(HOME, 'code', 'moge'))) { mkdirSync(join(HOME, 'code'), { recursive: true }); const g = (...a) => run('git', a, { cwd: join(HOME, 'code') }); g('init', '-q'); g('fetch', '-q', '--depth', '1', 'https://github.com/microsoft/MoGe.git', VERSION); g('checkout', '-q', 'FETCH_HEAD') }
    if (!existsSync(PY)) run('uv', ['venv', '-q', '--python', '3.12', join(HOME, 'env')])
    run('uv', ['pip', 'install', '-q', '--python', PY, '--torch-backend=auto', 'torch', 'torchvision', 'numpy>=2', 'scipy', 'opencv-python-headless', 'huggingface_hub', 'pillow', 'utils3d_moge @ ' + UTILS])
    writeFileSync(READY, VERSION)
  } catch (e) { stop('the measuring tool could not be installed: ' + e.message) }
}
mkdirSync('refs/measure', { recursive: true })
const FILE = 'refs/measure/measured.json', all = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {},
  jobs = photos.map((p) => { const old = (all[p]?.things ?? []).filter((t) => t.box && !boxes.some((b) => b.name === t.name)); return { photo: resolve(`refs/${p}.jpg`), out: resolve(`refs/measure/${p}`), boxes: [...old.map(({ name, box }) => ({ name, box })), ...boxes] } })
let out
try { out = run(PY, [fileURLToPath(new URL('./measure/measure.py', import.meta.url))], { input: JSON.stringify(jobs), env: { ...process.env, PYTHONPATH: join(HOME, 'code'), PYTHONUTF8: '1', HF_HUB_DISABLE_PROGRESS_BARS: '1', HF_HUB_DISABLE_SYMLINKS_WARNING: '1', HF_HUB_DISABLE_TELEMETRY: '1' } }) } catch (e) { stop('measuring failed: ' + e.message) }
out.trim().split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l)).forEach((r, i) => {
  const p = photos[i]; if (!r) return
  all[p] = { ...r, photo: `refs/${p}.jpg` }
  if (r.error) return console.log(`${p}: ${r.error}`)
  console.log(`\n${p}: ceiling ${r.ceiling ?? '?'} m   nearest wall or front: ${r.wall_left ?? '?'} m to the left, ${r.wall_right ?? '?'} m to the right of the camera   (camera ${r.camera_height} m above the floor${r.camera_height > 2.1 || r.camera_height < 1 ? ': unusual for a person, sizes may be wrong by ' + (r.camera_height / 1.55).toFixed(1) + ' times' : ''}, angle ${r.fov})`)
  for (const t of r.things) console.log(t.error ? `  ${t.name}: ${t.error}` : `  ${t.name}: ${t.width ? `${t.width} m wide` : `seen along its face: ${t.along} m long along the way, its other side cannot be known from here`}, ${t.height} m high${t.foot ? `, its foot ${t.foot} m above the floor` : ''}, ${t.depth_seen} m deep as far as one sees it; stands ${t.ahead} m ahead, ${Math.abs(t.right)} m to the ${t.right < 0 ? 'left' : 'right'}`)
  console.log(`  OPEN refs/measure/${p}.jpg: left the photograph with a grid (0 to 1000), right the plan from above, 1 square = 1 m, the red point = the camera`)
})
writeFileSync(FILE, JSON.stringify(all, null, 1))
if (!boxes.length) console.log(`\nNow the things in it:  npm run measure -- ${photos[0]} "column=<left,top,right,bottom>" "gate=..."     (numbers from the grid)`)
