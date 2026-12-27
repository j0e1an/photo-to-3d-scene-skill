import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { launch } from './browser.mjs'
import { compareRegions } from './pixels.mjs'
import { zones } from './calibration.mjs'
import { requirePhoto } from './evidence.mjs'

export async function inspect(id, render, stage, existingPage) {
  requirePhoto(id,true)
  const dir='shots/inspect'
  mkdirSync(dir,{recursive:true})
  const url = f => 'data:image/'+(f.endsWith('.png')?'png':'jpeg')+';base64,'+readFileSync(f).toString('base64')
  if (!existsSync(render)) throw Error('Missing '+render+'. Run npm run panel or capture the main view first.')
  const original=url('refs/'+id+'.jpg'), image=url(render)
  const browser = existingPage ? null : await launch()
  try {
    const page = existingPage ?? await browser.newPage()
    const {metrics,jpeg,overlay}=await page.evaluate(compareRegions,{original,render:image,zones})
    writeFileSync(dir+'/'+stage+'-edges.png',Buffer.from(overlay,'base64'))
    writeFileSync(dir+'/'+stage+'.jpg',Buffer.from(jpeg,'base64'))
    writeFileSync(dir+'/'+stage+'.json',JSON.stringify({id,render,metrics},null,2))
    console.log('OPEN '+dir+'/'+stage+'.jpg. Compare shape, direction, repeats and visible openings. Metrics are evidence for review, not object recognition.')
    return metrics
  } finally { await browser?.close() }
}
