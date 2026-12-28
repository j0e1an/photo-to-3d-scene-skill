import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { result } from './status.mjs'
import { layoutFirst, usable } from './evidence.mjs'

function digest(files) {
  const hash = createHash('sha256')
  for (const f of files) {
    if (!existsSync(f)) return null
    hash.update(f).update(readFileSync(f))
  }
  return hash.digest('hex')
}
export const cameraStamp = id => digest(['refs/'+id+'.jpg','match.json','src/match.ts'])
/** what one can SEE of the plan: places, sizes, colours, camera. Reasons, notes and words in panel.json change no picture */
function planned() {
  try {
    const p = JSON.parse(readFileSync('panel.json', 'utf8')), r = p.room ?? {}
    return JSON.stringify([[r.x, r.z, r.h, r.wall, r.floor, r.ceiling], p.camera ?? null, (p.things ?? []).map(t => [t.name, t.shape ?? '', t.size, t.at, t.colour ?? ''])])
  } catch { return null }
}
const seenPlan = more => { const a = planned(), b = digest(more); return a && b && createHash('sha256').update(a).update(b).digest('hex') }
export const panelStamp = () => seenPlan(['rough.mjs','src/match.ts','match.json','refs/invented/check.jpg','refs/invented/sheet.jpg','refs/invented/hero.png'])
export const routeStamp = () => digest(['src/config.ts','src/layout.ts','src/moves.ts','src/match.ts'])
/** the layout that a painted main picture belongs to */
export const layoutStamp = () => seenPlan(['rough.mjs'])
/** what is approved for good: the room, the camera, and the place, size and colour of each thing. NOT its shape in rough.mjs: a table leg may still be repaired */
export const roomStamp = () => seenPlan([])
/** once the room is being built, the approved layout is kept here and does not change any more */
export const LOCK = 'status/locked'
export const lockedStamp = () => (layoutFirst && existsSync(LOCK + '/stamp') ? readFileSync(LOCK + '/stamp', 'utf8') : null)
/** true while the room is built after the approved layout and nobody moved anything in panel.json */
export const locked = () => !!lockedStamp() && lockedStamp() === roomStamp()
/** "I am away, decide yourself" is no wish for a certain change */
export const vague = t => /not available|(i am|i'm) (away|busy)|every (design )?(choice|decision)|(choose|decide|choice|work)[^.;]{0,20}(your ?self|on your own)|on your own|keep going|you decide|up to you|as you like/i.test(t)
export function matched(id) {
  const match = result('match')
  if (layoutFirst) return !!(usable(id,true) && match?.ok && match.layout && match.photo === id && match.signature === cameraStamp(id))
  return usable(id,true) && match?.ok && match.regional?.length && (match.rough || !match.regional.some(g => g.state === 'FAIL')) && match.view && match.photo === id && !!match.signature && match.signature === cameraStamp(id)
}
export function checkedPanel() {
  const panel = result('panel')
  if (locked() && panel?.ok) return true
  return panel?.ok && (layoutFirst || panel.metrics?.length) && panel.model && !!panel.signature && panel.signature === panelStamp()
}
export function checkedRoute() {
  const plan = result('plan')
  return plan?.ok && !!plan.signature && plan.signature === routeStamp()
}
