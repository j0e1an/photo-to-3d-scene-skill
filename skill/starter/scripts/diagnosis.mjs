import { readFileSync,existsSync } from 'node:fs'
import { createServer } from 'vite'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { confidence, dimensions, regions } from './calibration.mjs'
import { inspect } from './inspection.mjs'
import { orientation } from './orientation.mjs'
import { record, result } from './status.mjs'

const mode = process.argv[2]
const load = f => JSON.parse(readFileSync(f,'utf8'))
const main = readFileSync('CHOICE.md','utf8').match(/^- Main photograph.*?: .*?(\d\d)/m)?.[1]
let failed = false
function problem(message) {
  console.log('REPAIR  '+message)
  failed = true
}
if (['regions','dimensions','repair'].includes(mode)) {
  const {points}=load('match.json')
  const last=result('match')
  const current=last?.photo===main && last.points===JSON.stringify(points)
  const errors=current?last.errors:[]
  for (const fault of dimensions(points)) problem(fault)
  if (mode==='dimensions') console.table(points.map(p=>({name:p.name,metres:p.at.join(', '),basis:p.basis??'estimated',weight:confidence(p),source:p.source??''})))
  if (mode!=='dimensions') {
    if (!current) console.log('No current residuals. Run npm run match after reviewing coverage.')
    for (const g of regions(points.map((p,i)=>({...p,error:errors[i]?.[1]})))) {
      console.log(g.name,g.state,'points',g.count,'within tolerance',g.inliers,'worst',g.worst??'-')
      if(g.state==='FAIL') problem('Check '+g.name+' dimensions and the original pixels at '+g.repair.slice(0,3).join(', '))
    }
  }
}
if (mode==='orientation' || (mode==='repair' && existsSync('rough.mjs') && existsSync('panel.json'))) {
  const {room,things}=load('panel.json')
  const rough=(await import(pathToFileURL(resolve('rough.mjs')).href)).default
  const rows=orientation(things,rough,room)
  console.table(rows)
  for(const r of rows) if(r.state!=='PASS') problem(r.name+' must rise away from its low end ('+r.front+'). Check faces and row direction.')
}
if (['inspect','silhouette','repeat','repair'].includes(mode)) {
  const final=process.argv.includes('--final')
  let file='refs/invented/hero.png'
  if(final) {
    const vite=await createServer({logLevel:'error',server:{middlewareMode:true,hmr:false,watch:null}})
    try {
      const {SHOTS,VIEWS}=await vite.ssrLoadModule('/src/config.ts')
      const shot=SHOTS.find(([,key,night])=>!night && VIEWS[key]?.ref===main)
      if (!shot) throw Error('No daytime shot of the main photograph')
      file='shots/'+shot[0]+'.png'
    } finally { await vite.close() }
  }
  if(mode!=='repair' || existsSync(file)) {
    const metrics=await inspect(main,file,final?'final':'panel')
    if(mode==='silhouette') console.log('OPEN shots/inspect/'+(final?'final':'panel')+'-edges.png to compare aligned contours.')
    for (const m of metrics) {
      if(mode==='repeat') console.log(m.name,'row / column peaks, original then model',...[m.original,m.model].map(s=>[s.rows.length,s.columns.length]))
      else console.log(m.name,m.state,'edge overlap',m.overlap?.toFixed(2)??'n/a','colour distance',Math.round(m.colors))
      if(m.state==='MISSING STRUCTURE') problem(m.name+': inspect missing silhouettes, reversed surfaces and repeated details.')
    }
    if(final) record('inspection',!failed,{metrics})
  }
}
if(failed) process.exitCode=1
