// All generators share the same local frame. Front points toward the viewer or playing area.
export function repeat(count, pitch, place) {
  if (!Number.isInteger(count) || count < 1 || count > 10000 || !Number.isFinite(pitch) || pitch <= 0)
    throw Error('Use 1..10000 repeats and a positive pitch in metres')
  for (let i=0; i<count; i++) place((i-(count-1)/2)*pitch,i)
}
export function terraces(box, spec, seating = true, detailed = false) {
  const { front, width, rows, rowDepth, rowRise, aisles=0, seatWidth=0.52, aisleWidth=1.1 } = spec
  if (!['+x','-x','+z','-z'].includes(front) || ![width,rowDepth,rowRise,seatWidth,aisleWidth].every(v => Number.isFinite(v) && v>0) ||
      !Number.isInteger(aisles) || aisles<0 || !Number.isInteger(rows) || rows<1 || rows>500)
    throw Error('Specify front (+x,-x,+z,-z), positive width, rowDepth, rowRise, integer rows and aisles')
  const alongX = front.endsWith('x'), dir = front.startsWith('+') ? 1 : -1
  const span = (width-aisles*aisleWidth)/(aisles+1)
  if (seating && (span < seatWidth || rows*width/seatWidth > 50000)) throw Error('Check seat counts, width and aisle clearances')
  const put = (w,h,d,x,y,z,color) => alongX ? box(d,h,w,color,dir*z,y,x) : box(w,h,d,color,x,y,dir*z)
  repeat(rows,rowDepth,(offset,i) => {
    const z = -offset, y = (i+1)*rowRise
    put(width,y,rowDepth,0,0,z,0x928d85)
    if (!seating) return
    repeat(aisles+1,span+aisleWidth,x => {
      const count = detailed ? Math.floor(span/seatWidth) : 1
      repeat(count,span/count,dx => {
        const w = span/count*0.94, d = Math.min(0.46,rowDepth*0.68)
        put(w,0.09,d,x+dx,y+0.39,z,0xb99066)
        put(w,0.42,0.065,x+dx,y+0.44,z-d/2,0xb99066)
        put(Math.min(0.16,w),0.39,0.14,x+dx,y,z,0x494744)
      })
    })
  })
}

export function bay(box, { width, height, depth, count, axis='x', thickness=0.04, color=0x8a7760 }) {
  if (!['x','y'].includes(axis) || ![width,height,depth,thickness].every(n=>Number.isFinite(n)&&n>0)
    || !Number.isInteger(count) || count<1 || count>500 || Math.min(width,height)<=2*thickness ||
    (axis==='x'?width:height) <= (count+1)*thickness) throw Error('Check bay dimensions, count and thickness')
  const t=thickness
  // Uprights for railings or horizontal boards for shelving. One board per boundary.
  if (axis==='x') {
    for (const y of [0,height-t]) box(width,t,depth,color,0,y,0)
    repeat(count+1,(width-t)/count,x=>box(t,height-2*t,depth,color,x,t,0))
  } else {
    for (const x of [-(width-t)/2,(width-t)/2]) box(t,height,depth,color,x,0,0)
    repeat(count+1,(height-t)/count,y=>box(width-2*t,t,depth,color,0,y+(height-t)/2,0))
  }
}
