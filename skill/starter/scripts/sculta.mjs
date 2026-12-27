// npm run sculta -- espresso      Builds models/espresso.sculta into a 3D model with exact edges, round-overs and drilled holes (1 to 3 s)
// npm run sculta -- --help-language [topic]      The language on one page. Topics: patterns, curves, deform, scene, stdlib, limits
// For made things that boxes and cylinders cannot show well: machines, handles, taps, lamps, tools, gears, furniture with round-overs.
// Sculta is a free program of its own (GPL-3.0, https://github.com/wrong-nebula/sculta). npx fetches it at the first use; it is not part of this project.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { readAssets, writeAssets } from './asset-list.mjs'
import { record } from './status.mjs'

const TOOL = ['-y', 'sculta-3d@0.5.1'],
  MOST = 120000,
  args = process.argv.slice(2),
  sculta = (more, input) => {
    const r = spawnSync('npx', [...TOOL, ...more], { input, encoding: 'utf8', timeout: 110000, maxBuffer: 2e7, shell: process.platform === 'win32' })
    if (r.error) return { ok: false, text: `Sculta did not start (${r.error.message}). The first use needs internet. Without it build it in three.js code (K.three).` }
    return { ok: r.status === 0, text: `${r.stdout}${r.stderr}`.split('\n').filter((l) => l.trim() && !/^npm (notice|warn)/i.test(l)).join('\n') }
  }
if (args[0] === '--help-language') {
  const r = sculta(['spec', ...(/^[a-z]+$/.test(args[1] ?? '') ? ['--topic', args[1]] : [])])
  console.log(r.text)
  process.exit(r.ok ? 0 : 1)
}
const ids = args.map((a) => a.replace(/^models\//, '').replace(/\.sculta$/, ''))
if (!ids.length || ids.some((i) => !/^[a-z0-9_]+$/.test(i) || !existsSync(`models/${i}.sculta`))) {
  console.error('STOP: write models/<name>.sculta first (name: small letters, digits, _), then  npm run sculta -- <name>\nMetres, z is up, the FRONT looks to -y, the foot stands at z = 0. Every part gets its own | mat(...).\nThe language on one page:  npm run sculta -- --help-language')
  process.exit(1)
}
const A = readAssets()
let failed = false
mkdirSync('shots/sculta', { recursive: true })
mkdirSync('public/made', { recursive: true })
for (const id of ids) {
  const tmp = `shots/sculta/${id}.glb`,
    out = `public/made/${id}.glb`
  rmSync(tmp, { force: true })
  const r = sculta(['eval', '--strict', '--critique', '--profile', 'visual', '--scene', '--out', tmp, '--render', `shots/sculta/${id}.png`, '--view', 'quad', '--size', '1024'], readFileSync(`models/${id}.sculta`, 'utf8'))
  console.log(r.text.split('\n').filter((l) => !/^\s+tags:|^diff:/.test(l)).join('\n'))
  if (!r.ok || !existsSync(tmp)) {
    failed = true
    console.log(`FAIL  ${id}: correct the line it names in models/${id}.sculta. The model from before, if any, was kept.`)
    continue
  }
  const { tris, size, foot } = measure(readFileSync(tmp))
  if (tris > MOST || Math.max(...size) > 60) {
    failed = true
    console.log(tris > MOST ? `FAIL  ${id}: ${tris} triangles, at most ${MOST}. Use a smaller segs= on the round parts.` : `FAIL  ${id} is ${size.map((v) => v.toFixed(1)).join(' x ')} m. Sculta counts in metres; for millimetres write  units("mm")  in the first line.`)
    continue
  }
  renameSync(tmp, out)
  A.MODELS[id] = { name: `${id}, built with Sculta from models/${id}.sculta`, file: `made/${id}.glb` }
  writeAssets(A)
  console.log(`${id}  ${size.map((v) => v.toFixed(2)).join(' x ')} m (wide, high, deep), ${tris} triangles${Math.abs(foot) > 0.005 ? `\nNOTE  its lowest point is at ${foot.toFixed(2)} m, not at 0. Right only for things that hang.` : ''}
   in src/objects.ts:   K.model(b, '${id}', 0, 0, 0)     one part alone: { part: '<name>' }
NOW OPEN shots/sculta/${id}.png beside the picture of the thing. Then add prints, lamps and dirt in code, and look with  npm run studio -- "<object>".`)
}
record('sculta', !failed, { made: ids })
process.exit(failed ? 1 : 0)

/** Triangles, size in metres (wide, high, deep) and lowest point of a .glb, with the place of every part taken into account. */
function measure(glb) {
  const j = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12))),
    lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9]
  let tris = 0
  const times = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + (i % 4)] * b[(i >> 2) * 4 + k], 0)),
    own = (n) => {
      if (n.matrix) return n.matrix
      const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [a, b, c] = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0]
      return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, ...t, 1]
    },
    walk = (i, up) => {
      const n = j.nodes[i], m = times(up, own(n))
      for (const p of n.mesh === undefined ? [] : j.meshes[n.mesh].primitives) {
        const a = j.accessors[p.attributes.POSITION]
        tris += (p.indices === undefined ? a.count : j.accessors[p.indices].count) / 3
        for (let c = 0; c < 8; c++) {
          const v = [0, 1, 2].map((k) => ((c >> k) & 1 ? a.max[k] : a.min[k]))
          for (let k = 0; k < 3; k++) {
            const q = m[k] * v[0] + m[k + 4] * v[1] + m[k + 8] * v[2] + m[k + 12]
            lo[k] = Math.min(lo[k], q)
            hi[k] = Math.max(hi[k], q)
          }
        }
      }
      for (const c of n.children ?? []) walk(c, m)
    }
  for (const i of j.scenes[j.scene ?? 0].nodes) walk(i, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  return { tris, size: hi.map((v, k) => v - lo[k]), foot: lo[1] }
}
