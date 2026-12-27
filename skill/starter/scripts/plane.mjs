import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { requirePhoto } from './evidence.mjs'
import { launch } from './browser.mjs'

// Map the four unit-square vertices to a convex image quadrilateral.
export function rectangle(corners) {
  if (!Array.isArray(corners) || corners.length !== 4 || corners.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)))
    throw Error('Supply four finite [x,y] pairs around the perimeter')
  const sub = (a,b) => [a[0]-b[0],a[1]-b[1]]
  const cross = (a,b) => a[0]*b[1]-a[1]*b[0]
  const edges = corners.map((p,i) => sub(corners[(i+1)%4],p))
  const turns = edges.map((v,i) => cross(v,edges[(i+1)%4]))
  const tol = Math.max(...edges.map(v => Math.hypot(...v))) ** 2 * 1e-6
  if (!turns.every(t => t * Math.sign(turns[0]) > tol))
    throw Error('Corners must form a convex perimeter. Check for crossed, repeated or collinear corners.')
  const [a,b,c,d] = corners, e = sub(b,c), f = sub(d,c), r = sub(sub(a,b),sub(d,c))
  const g = cross(r,f)/cross(e,f), h = cross(e,r)/cross(e,f)
  return (u,v) => {
    const w = 1 + g*u + h*v
    if (!Number.isFinite(w) || w < 1e-8) throw Error('Point at or beyond the horizon')
    return a.map((x,i) => (x + ((1+g)*b[i]-x)*u + ((1+h)*d[i]-x)*v)/w)
  }
}

export function landmarks({size, corners, marks}, width, height) {
  if (!Array.isArray(size) || size.length !== 2 || !size.every(v => Number.isFinite(v) && v > 0)) throw Error('size must be [width, length] in metres')
  const project = rectangle(corners)
  if (corners.some(([x,y]) => x<0 || y<0 || x>width || y>height)) throw Error('Use pixels from the original image')
  const [w,l] = size
  const anchors = [[-w/2,l/2],[w/2,l/2],[w/2,-l/2],[-w/2,-l/2]].map(([x,z],i) => ['corner '+(i+1),x,z])
  return [...anchors,...(marks ?? [])].map(([name,x,z],i) => {
    if (typeof name !== 'string' || !name.trim() || ![x,z].every(Number.isFinite)) throw Error('marks must be [name,x,z] in metres')
    const [px,py] = project(x/w+0.5,0.5-z/l)
    if (px<0 || py<0 || px>width || py>height) throw Error(name + ' lies outside the photo')
    return {name, x: +(100*px/width).toFixed(3), y: +(100*py/height).toFixed(3), at:[x,0,z], source:i<4?'input':'prediction'}
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const main = readFileSync('CHOICE.md','utf8').match(/^- Main photograph.*?: .*?(\d\d)/m)?.[1]
  requirePhoto(main,true)
  const spec = JSON.parse(readFileSync('plane.json','utf8'))
  if (spec.photo !== main) throw Error('plane.json photo must match the reviewed main photo '+main)
  const browser = await launch()
  try {
    const page = await browser.newPage()
    const [w,h] = await page.evaluate(async url => {
      const img = new Image()
      img.src = url
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      canvas.getContext('2d').drawImage(img,0,0)
      document.body.append(canvas)
      return [img.width,img.height]
    }, 'data:image/jpeg;base64,'+readFileSync('refs/'+main+'.jpg').toString('base64'))
    const points = landmarks(spec,w,h)
    const png = await page.evaluate(points => {
      const c = document.querySelector('canvas'), ctx = c.getContext('2d')
      ctx.lineWidth = 2
      ctx.font = 'bold 16px sans-serif'
      points.forEach(({x,y},i) => {
        const a=x*c.width/100, b=y*c.height/100
        ctx.strokeStyle = i<4?'#00ffff':'#ffdf00'
        ctx.beginPath()
        ctx.arc(a,b,7,0,Math.PI*2)
        ctx.stroke()
        ctx.fillStyle = '#101418'
        ctx.fillRect(a-12,b-31,24,19)
        ctx.fillStyle = ctx.strokeStyle
        ctx.fillText(String(i+1),a-9,b-16)
      })
      return c.toDataURL().split(',')[1]
    }, points)
    mkdirSync('shots/match',{recursive:true})
    writeFileSync('shots/match/plane.png',Buffer.from(png,'base64'))
    writeFileSync('shots/match/plane.json',JSON.stringify({photo:main,width:w,height:h,points},null,2))
    console.log('Open shots/match/plane.png and plane.json. Cyan inputs, yellow predictions. Check each against the original. Only visible, independently checked marks belong in match.json. Add high and wide landmarks separately. Run npm run match.')
  } finally { await browser.close() }
}
