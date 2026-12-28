// npm run report   Prints what was really measured. Copy it into your final message; do not write numbers from memory.
import { role } from './evidence.mjs'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { result } from './status.mjs'
import { changedTools } from './tools.mjs'
// The final result is usable only on the scene it tested.
const finalDone = (() => { const r = result('final'); return r?.done && r.fresh ? r : null })()
const camera = result('match')
for (const g of camera?.regional ?? []) if (g.state !== 'PASS') console.log('Camera region '+g.name+': '+g.state+' ('+g.count+' points)')
for (const m of result('inspection')?.metrics ?? []) if (m.state !== 'CHECK VISUALLY') console.log('Review final '+m.name+': '+m.state)
if (camera?.near) console.log('APPROXIMATE camera fit. Inspect shots/match/points.jpg and report residual errors: ' + JSON.stringify(camera.errors))
const unresolved = Object.keys(result('final')?.known ?? {})
if (unresolved.length) console.log('INCOMPLETE: unresolved checks ' + unresolved.join(', '))
const names = {
  ...(existsSync('panel.json') ? { match: 'Camera fit', panel: 'Model visibility', inspection: 'Regional image comparison', plan: 'Visitor access', blockout: 'Built landmarks' } : {}),
  bake: 'Light baked',
  light: 'Light data',
  check: 'Walking and controls',
  ...(existsSync('panel.json') && !existsSync('IMPROVE.md') ? { judge: 'The strict judge' } : {}),
  walk: 'Visitor can walk everywhere',
  walkaround: 'No holes',
  stands: 'Nothing floats',
  objects: 'Objects photographed',
  flicker: 'Nothing shimmers',
  around: 'Looked all round',
  capture: 'Photographs 1920x1080',
  compare: 'Similar to references',
  webgpu: 'WebGPU photograph',
}
for (const [k, label] of Object.entries(names)) {
  const r = result(k)
  console.log(
    `${label.padEnd(26)} ${!r ? 'NOT RUN' : (r.ok ? 'passed' : finalDone?.known?.[k] ? 'KNOWN FAULT, not repaired' : 'FAILED') + (r.fresh || finalDone ? '' : ', but the scene was changed afterwards: NOT VALID ANY MORE') + (k === 'bake' && !r.full ? ' (draft quality only)' : '')}`,
  )
}
const J = existsSync('panel.json') && result('judge')
if (J) console.log(`Judge: ${J.points} of 100 points.${J.faults?.length ? ' Still wrong: ' + J.faults.slice(0, 6).map((f) => `${f.thing} (${f.kind})`).join('; ') : ''}`)
const polish = result('finish')
if (polish) console.log(`Beside the photograph: TEXTURE ${polish.texture ?? '-'}, DETAIL ${polish.detail ?? '-'}, LIGHT ${polish.light ?? '-'} of 100 (best together ${polish.best}).${polish.faults?.length ? ' Still differs: ' + polish.faults.slice(0, 6).join('; ') : ''}`)
const moved = result('approved')?.moved ?? []
if (moved.length) console.log(`THE APPROVED PLAN WAS CHANGED while building. Tell the user:\n${moved.slice(0, 12).map((m) => `  ${m.name}: ${m.what}   reason: ${m.why || 'NONE GIVEN'}`).join('\n')}`)
if (existsSync('BRIEF.md')) for (const l of readFileSync('BRIEF.md', 'utf8').split('\n').filter((l) => l.startsWith('|') && l.includes('ON PURPOSE:'))) console.log(`Judge overruled: ${l.split('|')[1].trim()}: ${l.split('ON PURPOSE:')[1].replace(/\|\s*$/, '').trim()}`)
const choice = existsSync('CHOICE.md') ? readFileSync('CHOICE.md', 'utf8').split('\n').filter((l) => l.startsWith('- ')) : []
if (choice.some((l) => l.includes('___'))) console.log('Asked the user             NOT YET about: ' + choice.filter((l) => l.includes('___')).map((l) => l.slice(2).split(/[:.,(]/)[0].trim()).join('; '))
else console.log(choice.some((l) => l.includes('NOT ASKED')) || !choice.length ? 'Reference photographs       CHOSEN WITHOUT THE USER. Say this first, and ask whether the look is right.' : 'Reference photographs       confirmed by the user, as written in CHOICE.md')
if (existsSync('refs')) {
  const ids = readdirSync('refs').filter(f => /^\d\d\.jpg$/.test(f)).map(f => f.slice(0, 2))
  console.log('Source review (classification only): ' + ids.map(id => id + '=' + role(id)).join(', '))
  const main = choice.find(l => l.startsWith('- Main photograph'))?.split(': ').pop()?.match(/\d\d/)?.[0]
  if (role(main) === 'target') console.log('THE MAIN PICTURE IS GENERATED: it was painted over the own 3D layout (refs/' + main + '.jpg). It shows no real place. Say so.')
  else if (role(main) !== 'scene') console.log('FAILED: main photograph missing or unreviewed. Repeat source review and comparison.')
  if (existsSync('refs/concepts')) console.log('Generated design studies in refs/concepts/ are excluded from measurement.')
}
const issues = existsSync('REVIEW.md') && readFileSync('REVIEW.md', 'utf8').split('\n').filter(l => /\b(UNTESTED|FAILED)\b/.test(l))
if (issues?.length) console.log(issues.join('\n'))
const m = existsSync('REVIEW.md') && readFileSync('REVIEW.md', 'utf8').match(/^MAIN VIEW:.*$/m)
if (m) console.log('THE MAIN VIEW STILL DIFFERS CLEARLY FROM THE PHOTOGRAPH. ' + m[0])
const changed = changedTools()
if (changed?.length) {
  console.log(`TEST TOOLS WERE CHANGED: ${changed.join(', ')}. Tell the user: their results above count only as far as this change is right.`)
  if (existsSync('REVIEW.md')) console.log(readFileSync('REVIEW.md', 'utf8').split('\n').filter((l) => l.startsWith('TOOL CHANGED:')).join('\n'))
}
if (existsSync('panel.json')) {
  const p = JSON.parse(readFileSync('panel.json', 'utf8')),
    guess = (p.things ?? []).filter((t) => t.guess).map((t) => t.name)
  if (guess.length || p.views?.some((v) => !v.photo)) console.log(`Some sides are INVENTED, because no photograph shows them. Name them in the message.${guess.length ? ' Places that were only guessed: ' + guess.join(', ') : ''}`)
}
if (/^export const LIGHT\b.*hdr: true/m.test(readFileSync('src/config.ts', 'utf8'))) console.log('Extended brightness (HDR) is on; it was not looked at on such a display.')
console.log('Not tested by these scripts: speed on a real graphics card, touch control, how the sound is heard.')
