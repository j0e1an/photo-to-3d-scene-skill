// Independent pixel pass. No object labels, scene geometry or model judgements enter the comparison.
export async function compareRegions({original,render,zones}) {
  const bitmap = async url => createImageBitmap(await (await fetch(url)).blob())
  const images = await Promise.all([bitmap(original),bitmap(render)])
  const canvas = (w,h) => Object.assign(document.createElement('canvas'),{width:w,height:h})
  const sheet = canvas(1000, zones.length*282), g = sheet.getContext('2d')
  g.fillStyle='#15202a'
  g.fillRect(0,0,sheet.width,sheet.height)
  const overlay=canvas(768,zones.length*288), pen=overlay.getContext('2d')
  pen.fillStyle='#10151c'
  pen.fillRect(0,0,overlay.width,overlay.height)
  const metrics = []
  for (const [i,[name,x,y,r,b]] of zones.entries()) {
    const top = i*282
    g.font='bold 16px sans-serif'
    g.fillStyle='#fff'
    g.fillText(name+'   /   original',10,top+20)
    g.fillText('model',510,top+20)
    const stats = images.map((im,j) => {
      const rect = [im.width*x/100,im.height*y/100,im.width*(r-x)/100,im.height*(b-y)/100]
      const k = Math.min(486/rect[2],226/rect[3])
      g.drawImage(im,...rect,10+j*500,top+26,rect[2]*k,rect[3]*k)
      const w=192,h=128, ctx=canvas(w,h).getContext('2d')
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(im,...rect,0,0,w,h)
      const d=ctx.getImageData(0,0,w,h).data
      const gray=[], rgb=[0,0,0], directions=[0,0,0,0], edges=[], rows=Array(h).fill(0), cols=Array(w).fill(0)
      for (let p=0;p<d.length;p+=4) {
        gray.push(0.299*d[p]+0.587*d[p+1]+0.114*d[p+2])
        for (let c=0;c<3;c++) rgb[c]+=d[p+c]/(w*h)
      }
      for (let v=1;v<h-1;v++) for(let u=1;u<w-1;u++) {
        const p=v*w+u, dx=gray[p+1]-gray[p-1], dy=gray[p+w]-gray[p-w]
        if (Math.hypot(dx,dy)<28) continue
        edges.push(p)
        directions[(Math.round(Math.atan2(dy,dx)*4/Math.PI)+4)%4]++
        if (Math.abs(dy)>Math.abs(dx)) rows[v]++
        else cols[u]++
      }
      // Runs of peaks in the edge projection suggest rows or columns to count visually.
      const peaks = (a,n) => a.flatMap((v,j) => v>0.18*n && v>a[j-1] && v>=a[j+1] ? [j] : [])
      return {density:edges.length/(w*h),rgb:rgb.map(Math.round),directions,rows:peaks(rows,w),columns:peaks(cols,h),edges}
    })
    const [a,m]=stats
    const mask = new Uint8Array(192*128)
    for (const p of m.edges) for (let dy=-2;dy<=2;dy++) for(let dx=-2;dx<=2;dx++)
      if (p%192+dx>=0 && p%192+dx<192) mask[p+dy*192+dx]=1
    const overlap=a.edges.length ? a.edges.filter(p=>mask[p]).length/a.edges.length : null
    const y0=i*288
    pen.font='bold 16px sans-serif'
    pen.fillStyle='white'
    pen.fillText(name+'    orange: reference     cyan: model     white: within 2 samples',10,y0+20)
    for (const p of m.edges) {
      pen.fillStyle='#33dbee'
      pen.fillRect((p%192)*4,y0+26+Math.floor(p/192)*2,4,2)
    }
    for (const p of a.edges) {
      pen.fillStyle=mask[p]?'white':'#ff9b38'
      pen.fillRect((p%192)*4,y0+26+Math.floor(p/192)*2,4,2)
    }
    const colors=Math.hypot(...a.rgb.map((v,i)=>v-m.rgb[i]))
    const severe=a.density>0.12 && m.density<a.density*0.12 && overlap<0.22
    const review=severe || (overlap!==null && overlap<0.4) || colors>75
    const state=severe?'MISSING STRUCTURE':review?'REVIEW':'CHECK VISUALLY'
    const stamp = t => Math.round(100*t)+'%'
    g.fillStyle=severe?'#ff956e':'#c6dcec'
    g.fillText(state+'    edges '+stamp(a.density)+' vs '+stamp(m.density)+'    overlap '+(overlap===null?'n/a':stamp(overlap))+'    row peaks '+a.rows.length+' vs '+m.rows.length,10,top+274)
    delete a.edges
    delete m.edges
    metrics.push({name,state,overlap,colors,original:a,model:m})
  }
  return {metrics,overlay:overlay.toDataURL('image/png').split(',')[1],jpeg:sheet.toDataURL('image/jpeg',0.93).split(',')[1]}
}
