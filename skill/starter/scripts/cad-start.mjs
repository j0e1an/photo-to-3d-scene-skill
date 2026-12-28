// npm run cad -- --start              Turns ALL approved simple models (rough.mjs) into exact CAD models: models/<name>.cad.mjs, same sizes and places, with round-overs,
// npm run cad -- --start "mirror"     real hollows and real mirrors, and enters them in src/objects.ts. Then only details have to be added. Only these, if you name them.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { factOf, needText } from './facts.mjs'
import { slug } from './items.mjs'
import { record as note } from './status.mjs'

export const cadId = (name) => slug(name).replace(/[^a-z0-9]+/g, '_').replace(/^(\d)/, 'm$1') || 'model'
const n = (v) => +(+v).toFixed(4) || 0,
  at = (x, y, z) => (n(x) || n(y) || n(z) ? `.at(${n(x)}, ${n(y)}, ${n(z)})` : ''),
  hexOf = (c) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : typeof c === 'string' && /^#[0-9a-f]{3}$/i.test(c) ? '#' + [...c.slice(1)].map((q) => q + q).join('') : typeof c === 'string' ? c : c?.isColor ? '#' + c.getHexString() : '#cccccc').toLowerCase(),
  look = (o = {}) => `{ rough: ${n(o.metalness > 0.4 ? Math.min(o.roughness ?? 0.3, 0.2) : (o.roughness ?? 0.45))}, metal: ${o.metalness > 0.4 ? 1 : 0}${o.transparent || o.opacity < 1 ? ', glass: true' : ''}${o.emissive ? `, glow: ${n((o.emissiveIntensity ?? 1) * 1.5)}` : ''} }`

/** Runs the function of rough.mjs with a kit that writes down what is asked for instead of drawing it. */
function listen(make) {
  const pieces = [],
    stay = []
  const known = {
    box: (w, h, d, c, x = 0, y = 0, z = 0, o) => pieces.push({ t: 'box', w, h, d, c: hexOf(c), x, y, z, o }),
    cyl: (r, h, c, x = 0, y = 0, z = 0, o, top = r) => pieces.push({ t: 'cyl', r, h, c: hexOf(c), x, y, z, o, top }),
    bar: (a, b, r, c, o) => pieces.push({ t: 'sweep', p: [a, b], r, c: hexOf(c), o }),
    tube: (p, r, c, o) => pieces.push({ t: 'sweep', p, r, c: hexOf(c), o }),
    ball: (r, c, x = 0, y = 0, z = 0, o, flat = 1) => pieces.push({ t: 'ball', r, c: hexOf(c), x, y, z, o, flat }),
    lathe: (p, c, x = 0, y = 0, z = 0, o) => pieces.push({ t: 'turn', p, c: hexOf(c), x, y, z, o }),
    vessel: (w, h, d, c, rim = 0.06, deep = h * 0.8, x = 0, y = 0, z = 0, o = { roughness: 0.15 }) => pieces.push({ t: 'vessel', w, h, d, c: hexOf(c), rim, deep, x, y, z, o }),
    cloth: (w, h, c) => stay.push(hexOf(c)),
    leaves: (w, h, d, c) => stay.push(hexOf(c)),
    // padded things keep their stuffed shape: the kernel would make hard blocks of them
    soft: (w, h, d, c) => stay.push(hexOf(c)),
    pillow: (w, h, c) => stay.push(hexOf(c)),
    sofa: (w, h, d, c, o = {}) => stay.push(...[c, o.cushions ?? c, o.legs === undefined ? '#5a4030' : o.legs].filter(Boolean).map(hexOf)),
    armchair: (...a) => known.sofa(...a),
  }
  let own = false // it uses three.js directly: that cannot be written down
  const dummy = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : dummy()), set: () => ((own = true), true), apply: dummy, construct: dummy })
  // the return values have places and turns of their own: a model that changes them stays as it is
  make(new Proxy(known, { get: (o, k) => (k === 'chrome' ? { metalness: 0.6, roughness: 0.25 } : o[k] ? (...a) => (o[k](...a), dummy()) : ((own = true), dummy())) }))
  return { pieces, stay, own }
}

/** The made thing takes the place of the simple one: it already has the directions of the room, so its line needs no turn. */
function enter(name) {
  const f = 'src/layout.ts'
  writeFileSync(
    f,
    readFileSync(f, 'utf8')
      .split('\n')
      .map((l) => (/^\s*\{/.test(l) && (l.includes(`"${name}"`) || l.includes(`'${name}'`)) ? l.replace(/ready: *false/, 'ready: true').replace(/\bry: *[^,}]+, */, '') : l))
      .join('\n'),
  )
}
export async function startModels(only) {
  if (!existsSync('rough.mjs') || !existsSync('panel.json')) (console.error('STOP: there is no rough.mjs and panel.json yet (npm run next).'), process.exit(1))
  const shapes = (await import(pathToFileURL(resolve('rough.mjs')).href)).default,
    { things, room } = JSON.parse(readFileSync('panel.json', 'utf8')),
    seen = new Set(),
    made = [],
    names = [],
    left = []
  mkdirSync('models', { recursive: true })
  for (const t of things) {
    if (seen.has(t.name) || (only.length && !only.some((o) => o.toLowerCase() === t.name.toLowerCase()))) continue
    seen.add(t.name)
    const id = cadId(t.name),
      file = `models/${id}.cad.mjs`,
      make = shapes[t.shape ?? t.name]
    if (existsSync(file)) {
      left.push(`${t.name}: ${file} exists already and was not touched`)
      continue
    }
    if (!make) (left.push(`${t.name}: not in rough.mjs`))
    if (!make) continue
    const { pieces, stay, own } = listen(make),
      { need } = factOf(t)
    let list = pieces.filter((p) => !stay.includes(p.c))
    if (own || !list.length) {
      left.push(`${t.name}: ${own ? 'its simple model uses three.js directly' : 'cloth, padding, leaves or light'}, stays K.simple. Build on that in src/objects.ts`)
      continue
    }
    const L = [],
      extra = []
    // a hollow that is only drawn: a thin plate in the top. Make it a real one
    let hole = null
    if (need.bowl && !list.some((p) => p.t === 'vessel')) {
      const boxes = list.filter((p) => p.t === 'box'),
        big = Math.max(...boxes.map((p) => p.w * p.d)),
        rim = boxes.filter((p) => p.h <= 0.03 && p.w * p.d < big * 0.7 && p.w * p.d > big * 0.08).sort((a, b) => b.w * b.d - a.w * a.d)[0]
      if (rim) {
        const top = rim.y + rim.h,
          deep = Math.max(need.bowl * 1.6, 0.11)
        hole = { ...rim, top, deep }
        L.push(`  // the hollow: width, depth, how deep, radius of its corners. top = height of its opening`)
        L.push(`  const hollow = c.bowl(${n(rim.w - 0.05)}, ${n(rim.d - 0.05)}, ${n(deep)}, { corner: ${n(Math.min(rim.w, rim.d) * 0.25)}, top: ${n(top)} })${at(rim.x, 0, rim.z)}`)
        L.push(`  const room = c.block(${n(rim.w - 0.012)}, ${n(deep + 0.02)}, ${n(rim.d - 0.012)}, { corner: ${n(Math.min(rim.w, rim.d) * 0.2)} })${at(rim.x, top - deep - 0.015, rim.z)} // what the basin needs in the top and the cabinet`)
        extra.push(`  c.part('basin', c.block(${n(rim.w - 0.014)}, ${n(deep + 0.012)}, ${n(rim.d - 0.014)}, { corner: ${n(Math.min(rim.w, rim.d) * 0.2)} })${at(rim.x, top - deep - 0.013, rim.z)}.cut(hollow), '${rim.c}', c.enamel)`)
        extra.push(`  c.part('drain', c.cyl(0.021, 0.004, { edge: 0.001 })${at(rim.x, top - deep, rim.z)}, '#c8ccd0', c.chrome)`)
        list = list.filter((p) => p === rim || !(p.x !== undefined && Math.abs(p.x - rim.x) < rim.w / 2 && Math.abs((p.z ?? 0) - rim.z) < rim.d / 2 && p.y >= rim.y && (p.h ?? 0) < 0.03 && (p.w ?? p.r * 2) <= rim.w))
      }
    }
    // a pane that was drawn as a bright plate becomes glass with something bright behind it
    if (need.glass)
      for (const p of list.filter((q) => q.t === 'box' && q.o?.emissive)) {
        const thin = p.w < p.d ? 'w' : 'd',
          ax = thin === 'w' ? 'x' : 'z',
          // the side away from the middle of the room is outside
          out = Math.sign(t.at[ax === 'x' ? 0 : 2] - (room ? (room[ax][0] + room[ax][1]) / 2 : 0)) || 1,
          pane = { ...p, [thin]: 0.006, [ax]: (p[ax] ?? 0) - out * Math.max(0, p[thin] / 2 - 0.003), o: { roughness: 0.1, transparent: true } }
        list.push({ ...pane, [ax]: (p[ax] ?? 0) + out * Math.max(0, p[thin] / 2 - 0.004), [thin]: 0.004 , o: p.o })
        list[list.indexOf(p)] = pane
      }
    const front = list.filter((p) => p.t === 'box').sort((a, b) => b.w * b.h - a.w * a.h),
      mirror = need.mirror ? (front.find((p) => p.o?.metalness > 0) ?? front[1] ?? front[0]) : null,
      count = {}
    for (const p of list) {
      const word = { box: 'piece', cyl: 'round', sweep: 'bar', ball: 'ball', turn: 'turned', vessel: 'vessel' }[p.t],
        name = `${p === mirror ? 'mirror' : hole && p.w === hole.w && p.h === hole.h && p.y === hole.y ? 'rim' : word} ${(count[word] = (count[word] ?? 0) + 1)}`,
        cut = hole && p.t === 'box' && p.w > hole.w && Math.abs(p.x - hole.x) < p.w / 2 && Math.abs(p.z - hole.z) < p.d / 2 && p.y + p.h > hole.top - hole.deep - 0.01 ? '.cut(room)' : ''
      let s
      if (p.t === 'box') {
        const m = Math.min(p.w, p.h, p.d),
          soft = /towel|cushion|pillow|mattress|blanket|sofa|\bbed\b/i.test(t.name + ' ' + (t.look ?? '')) && (p.o?.roughness ?? 0) >= 0.9,
          e = p === mirror || m < 0.004 ? 0 : n(soft ? m * 0.45 : Math.min(0.004, m * 0.25)),
          rim = name.startsWith('rim')
        s = `c.block(${n(p.w)}, ${n(p.h)}, ${n(p.d)}${rim ? `, { corner: ${n(Math.min(p.w, p.d) * 0.2)}, edge: ${n(p.h * 0.3)} }` : e ? `, { edge: ${e} }` : ''})${at(p.x, p.y, p.z)}${cut}${rim ? '.cut(hollow)' : ''}`
      } else if (p.t === 'cyl') s = `c.cyl(${n(p.r)}, ${n(p.h)}, { ${p.top !== p.r ? `top: ${n(p.top)}, ` : ''}edge: ${n(Math.min(0.003, p.h * 0.25, p.r * 0.25))} })${at(p.x, p.y, p.z)}`
      else if (p.t === 'sweep') s = `c.sweep([${p.p.map((q) => `[${q.map(n).join(', ')}]`).join(', ')}], ${n(p.r)}${p.p.length > 2 ? `, { bend: ${n(p.r * 3)} }` : ''})`
      else if (p.t === 'ball') s = (p.flat === 1 ? `c.ball(${n(p.r)})` : `c.egg(${n(p.r)}, ${n(p.r * p.flat)}, ${n(p.r)})`) + at(p.x, p.y - p.r * p.flat, p.z)
      else if (p.t === 'turn') s = `c.turn([${p.p.map((q) => `[${q.map(n).join(', ')}]`).join(', ')}])${at(p.x, p.y, p.z)}`
      else s = `c.vessel({ w: ${n(p.w)}, h: ${n(p.h)}, d: ${n(p.d)}, rim: ${n(p.rim)}, deep: ${n(p.deep)}, corner: ${n(Math.min(0.012, p.rim * 0.2))}, inside: ${n((Math.min(p.w, p.d) - 2 * p.rim) * 0.3)} })${at(p.x, p.y, p.z)}`
      L.push(`  c.part('${name}', ${s}, '${p === mirror ? '#f2f6f6' : p.c}', ${p === mirror ? '{ rough: 0.04, metal: 1 }' : look(p.o)})`)
    }
    const want = needText(t)
    writeFileSync(
      file,
      `// ${t.name}: the approved simple model, as exact shapes. Same size and place. Now make it real: add what refs/items/${slug(t.name)}.jpg shows.
// ${(t.look ?? '').replace(/\n/g, ' ')}
${want ? want.split('\n').map((l) => '// ' + l).join('\n') + '\n' : ''}// Words and examples: npm run cad      Build: npm run cad -- ${id}
export default (c) => {
${[...L, ...extra].join('\n')}
}
`,
    )
    const r = spawnSync('node', ['scripts/cad.mjs', id], { encoding: 'utf8', timeout: 90000 }),
      ok = r.status === 0
    if (!ok) {
      left.push(`${t.name}: ${file} is written but does not build yet: ${(r.stderr || r.stdout).split('\n')[0]}`)
      continue
    }
    const src = readFileSync('src/objects.ts', 'utf8'),
      others = [...new Set(pieces.map((p) => p.c))].filter((c) => !stay.includes(c)),
      line = `  '${t.name}': (b) => {\n${stay.length ? `    K.simple(b, '${t.name}', { ${others.map((c) => `'${c}': null`).join(', ')} }) // only its cloth, padding, leaves or light\n` : ''}    K.model(b, '${id}', 0, 0, 0) // models/${id}.cad.mjs\n  },\n`,
      head = src.match(/export const OBJECTS[^\n]*= \{\n/)
    const has = [`'${t.name}':`, `"${t.name}":`, `\n  ${t.name}:`].some((q) => src.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n').includes(q))
    // the starter leaves the import as a comment
    const ready = /^import \* as K /m.test(src) ? src : src.replace(/^(import [^\n]*engine\/kit'[^\n]*\n)/m, "$1import * as K from './build'\n")
    if (head && !has) writeFileSync('src/objects.ts', ready.replace(head[0], head[0] + line))
    names.push(t.name)
    if (!has) enter(t.name)
    made.push(`${t.name}: ${file}${has ? '   (src/objects.ts has one of this name already: put K.model(b, \'' + id + "', 0, 0, 0) into it)" : ''}`)
  }
  note('cad-start', true, { names })
  console.log(made.length ? `MADE, entered in src/objects.ts, and set to ready in src/layout.ts:\n  ${made.join('\n  ')}` : 'Nothing new was made.')
  if (left.length) console.log(`LEFT AS THEY ARE:\n  ${left.join('\n  ')}`)
}
