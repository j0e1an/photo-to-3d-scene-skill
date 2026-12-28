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
export const panelStamp = () => digest(['panel.json','rough.mjs','src/match.ts','match.json','refs/invented/check.jpg','refs/invented/sheet.jpg','refs/invented/hero.png'])
export const routeStamp = () => digest(['src/config.ts','src/layout.ts','src/moves.ts','src/match.ts'])
/** the layout that a painted main picture belongs to */
export const layoutStamp = () => digest(['panel.json','rough.mjs'])
export function matched(id) {
  const match = result('match')
  if (layoutFirst) return !!(usable(id,true) && match?.ok && match.layout && match.photo === id && match.signature === cameraStamp(id))
  return usable(id,true) && match?.ok && match.regional?.length && (match.rough || !match.regional.some(g => g.state === 'FAIL')) && match.view && match.photo === id && !!match.signature && match.signature === cameraStamp(id)
}
export function checkedPanel() {
  const panel = result('panel')
  return panel?.ok && (layoutFirst || panel.metrics?.length) && panel.model && !!panel.signature && panel.signature === panelStamp()
}
export function checkedRoute() {
  const plan = result('plan')
  return plan?.ok && !!plan.signature && plan.signature === routeStamp()
}
