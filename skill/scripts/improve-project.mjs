// Called by improve-project.sh: node improve-project.mjs <starter> <project> <copy of the project before>
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
// planning = still on paper, nothing built: it simply goes on with newer tools
const [S, P, B] = process.argv.slice(2), read = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n'), planning = /SAMPLE START/.test(read(`${process.argv[3]}/src/scene.ts`)), again = planning || existsSync(`${process.argv[3]}/IMPROVE.md`), put = (f, t) => writeFileSync(`${P}/${f}`, t)

// 1. tools, engine, helpers: new. The scene and its own tests: untouched
for (const f of readdirSync(`${S}/scripts`)) if (f !== 'check.mjs' && f !== 'original.json') cpSync(`${S}/scripts/${f}`, `${P}/scripts/${f}`, { recursive: true })
for (const f of ['imagine.mjs']) rmSync(`${P}/scripts/${f}`, { force: true }) // replaced by panel.mjs
const names = t => new Set([...t.matchAll(/^export (?:const|function|class|interface|type) (\w+)|^  (\w+)(?=[(:])/gm)].map(m => m[1] ?? m[2]))
const lost = existsSync(`${P}/src/build.ts`) ? [...names(read(`${P}/src/build.ts`))].filter(n => !names(read(`${S}/src/build.ts`)).has(n)) : []
rmSync(`${P}/src/engine`, { recursive: true }); cpSync(`${S}/src/engine`, `${P}/src/engine`, { recursive: true })
for (const f of ['src/main.ts', 'src/build.ts', 'tsconfig.json', 'vite.config.ts', 'README.md']) cpSync(`${S}/${f}`, `${P}/${f}`)
for (const f of ['src/assets.ts', 'src/match.ts', 'src/objects.ts', 'src/layout.ts', 'src/moves.ts']) if (!existsSync(`${P}/${f}`)) cpSync(`${S}/${f}`, `${P}/${f}`)
const title = existsSync(`${P}/index.html`) && read(`${P}/index.html`).match(/<title>[^<]*<\/title>/)?.[0], page = read(`${S}/index.html`)
put('index.html', title ? page.replace(/<title>[^<]*<\/title>/, () => title) : page)
const a = JSON.parse(read(`${P}/package.json`)), n = JSON.parse(read(`${S}/package.json`))
for (const k of ['scripts', 'dependencies', 'devDependencies']) n[k] = { ...a[k], ...n[k] }
put('package.json', JSON.stringify({ ...n, name: a.name }, null, 2) + '\n')

// 2. config.ts keeps its values; what it does not know yet is added, switched off
let c = read(`${P}/src/config.ts`)
const fresh = read(`${S}/src/config.ts`)
if (!/from '\.\/match'/.test(c)) c = c.replace(/^import .*\n/m, l => l + "import { MATCH } from './match' // the camera of the main photograph, written by npm run match\n")
// a block = the comment above an export, and the export up to the next blank line, comment or export at the left edge
const blocks = [...fresh.matchAll(/((?:^(?:\/\*\*|\/\/| \*).*\n)*)^export (?:const|interface|type) (\w+)[\s\S]*?(?=^(?:export|\/\*\*|\/\/)|(?![\s\S]))/gm)]
const added = blocks.filter(m => !new RegExp(`^export (?:const|interface|type) ${m[2]}\\b`, 'm').test(c))
for (const m of added) c = c.trimEnd() + '\n\n' + m[0].trim() + '\n'
if (!/\bfov\?:/.test(c)) c = c.replace(/(export interface View \{\n)/, '$1  /** Vertical angle of the lens for the photograph (default 54). Walking always uses 54. */\n  fov?: number\n')
if (!/\bshift\?:/.test(c)) c = c.replace(/(export interface View \{\n)/, '$1  shift?: number\n')
if (!/type Fixture[^\n]*'sky'/.test(c)) c = c.replace(/(export type Fixture = [^\n]*)/, "$1 | 'sky'").replace(/(export const LEVELS[^\n]*\{\n)/, '$1  // the surroundings from K.sky(), if you use them\n  sky: [\n    [1, 1, 1],\n    [0.6, 0.6, 0.65],\n  ],\n')
put('src/config.ts', c)

// the template has no sound any more
put('src/moves.ts', read(`${P}/src/moves.ts`).replace(/,?\s*sound: *(['"])[^'"]*\1/g, '').replace(/^\s*sound\?: string.*\n/m, ''))
// scene.ts: the field that the new main.ts reads, and the calls that bring in layout.ts and moves.ts
let s = read(`${P}/src/scene.ts`)
const todo = []
if (!/placeAll\(/.test(s)) {
  const n = s.replace(/(export function buildStatic\([^]*?\n)(  return \{ b, solid \})/, "$1  K.placeAll(b, solid) // everything in src/layout.ts. KEEP THIS LINE\n$2")
  if (n === s) todo.push('at the end of buildStatic():  K.placeAll(b, solid)')
  s = n
}
if (!/runMoves\(/.test(s)) todo.push("import { movers, runMoves } from './engine/motion'", 'buildMoving() returns  [...what it returns now, ...movers()]', 'animate() begins with  runMoves(t, dt, parts, eye, held)')
if (todo.length) console.log('To use src/layout.ts and src/moves.ts, add to src/scene.ts:\n  ' + todo.join('\n  '))
const moving = s.match(/export (?:interface|type) Moving\b[^{]*\{[^}]*\}/)?.[0]
if (moving && !/\bshadow\?:/.test(moving)) s = s.replace(moving, () => moving.replace(/\n?\}$/, '\n  shadow?: boolean // throws a shadow while it moves\n}'))
put('src/scene.ts', s)

// 3. papers: answers stay, new questions are added at the end of the list
const label = l => l.slice(2).split(':')[0].trim().slice(0, 28), lines = t => t.split('\n').filter(l => l.startsWith('- ') && l.includes('___'))
for (const [f, end] of [['CHOICE.md'], ['REFERENCE.md'], ['BRIEF.md', '## Objects']]) {
  if (!existsSync(`${P}/${f}`)) { cpSync(`${S}/${f}`, `${P}/${f}`); continue }
  const old = read(`${P}/${f}`), have = old.split('\n').filter(l => l.startsWith('- ')).map(label), more = lines(end ? read(`${S}/${f}`).split(end)[0] : read(`${S}/${f}`)).filter(l => !have.includes(label(l)))
  if (!more.length) continue
  const [top, rest] = end && old.includes(end) ? [old.slice(0, old.indexOf(end)), '\n' + old.slice(old.indexOf(end))] : [old, '']
  put(f, top.trimEnd() + '\n' + more.join('\n') + '\n' + rest)
}
// the panel of views is new: an earlier answer about single pictures does not count for it
const oldPanel = existsSync(`${P}/panel.json`) && !JSON.parse(read(`${P}/panel.json`)).room
if (oldPanel && planning) rmSync(`${P}/status/panel.json`, { force: true }) // its views were painted one by one and show different places
if (!existsSync(`${P}/panel.json`) || (oldPanel && planning)) {
  const fresh = read(`${S}/CHOICE.md`).split('\n').find(l => l.startsWith('- Shown what I would put'))
  put('CHOICE.md', read(`${P}/CHOICE.md`).split('\n').map(l => (l.startsWith('- Shown what I would put') ? fresh + (l.includes('___') ? '' : `\n  (earlier, about other pictures: ${l.replace(/^.*?: /, '')})`) : l)).join('\n'))
}
// objects and their judgements stay: npm run next asks again only for those named under "Made anew" in IMPROVE.md
if (!again) put('REVIEW.md', read(`${S}/REVIEW.md`).replace(/## Empty room\n[\s\S]*?(?=\n## |$(?![\s\S]))/, '## Empty room\n- Before the improvement, beside the main photograph: the ten clearest differences, the largest first: ___\n'))
const ignore = existsSync(`${P}/.gitignore`) ? read(`${P}/.gitignore`) : ''
put('.gitignore', ignore.trimEnd() + '\n' + read(`${S}/.gitignore`).split('\n').filter(l => l && !ignore.split('\n').includes(l)).join('\n') + '\n')
if (!again) rmSync(`${P}/status`, { recursive: true, force: true })
if (!again) put('IMPROVE.md', `# Improving a finished scene

This scene is not built again. It is made better, one thing at a time. The state before is in ${B}, for looking things up and for comparing.

- What is wrong or missing in the scene as it is now. The user's answer, word for word: ___
- Made anew: only things whose SHAPE the user called wrong or that they called missing (names as in BRIEF.md, separated by commas), or the word none: ___
- May places, sizes and cameras change? yes or no, from the user's words: ___

What the user did not name is good as it is. It gets better materials, light and small details, and is not built again.
`)
console.log(`Kept: scene.ts, your own files, photographs, plan, scripts/check.mjs.\nNew: engine, src/build.ts, src/main.ts, test tools. Added to config.ts: ${added.map(m => m[2]).join(', ') || 'nothing'}.`)
if (lost.length) console.log(`Your old src/build.ts had things that the new one does not have: ${lost.join(', ')}. If your scene uses them, copy them from ${B}/src/build.ts into a file of your own.`)
