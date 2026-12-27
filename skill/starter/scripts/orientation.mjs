import * as T from 'three'
import { kit } from './rough-kit.mjs'

// Sample built surfaces, not the declared bounding-box dimensions.
export function orientation(things, rough, room) {
  const centre = [(room.x[0]+room.x[1])/2,(room.z[0]+room.z[1])/2]
  const rows = []
  for (const t of things) {
    const stand = t.kind === 'stadiumStand' || /\b(bleachers|grandstands?|seating tiers?|(?:near|far|left|right|east|west|north|south) stand)\b/i.test(t.name)
    if (!stand && t.kind !== 'stairs') continue
    const make = rough[t.shape ?? t.name]
    if (!make) throw Error('Missing shape for '+t.name)
    const group = new T.Group()
    make(kit(group))
    group.updateMatrixWorld(true)
    const target = t.faces ?? (stand ? centre : null)
    if (!target || !Array.isArray(target) || target.length !== 2 || !target.every(Number.isFinite))
      throw Error(t.name+': specify faces: [worldX,worldZ] at the low end')
    const dx = target[0]-t.at[0], dz = target[1]-t.at[2]
    if (!dx && !dz) throw Error(t.name+': faces must identify the low end away from the centre of this section')
    const alongX = Math.abs(dx)>Math.abs(dz), dir = Math.sign(alongX?dx:dz)
    const [w,h,d] = t.size, heights = []
    const ray = new T.Raycaster()
    for (let i=0;i<11;i++) {
      const across = []
      for (const f of [-0.37,-0.17,0,0.17,0.37]) {
        const z = dir*(0.45-i*0.09)
        ray.set(new T.Vector3((alongX?z:f)*w,h+1,(alongX?f:z)*d),new T.Vector3(0,-1,0))
        const hit = ray.intersectObject(group,true)[0]
        if (hit) across.push(hit.point.y)
      }
      if (across.length) heights.push(across.sort((a,b)=>a-b)[Math.floor(across.length/2)])
    }
    const mean = a => a.reduce((s,v)=>s+v,0)/a.length
    const rise = heights.length<5 ? null : mean(heights.slice(-3))-mean(heights.slice(0,3))
    rows.push({name:t.name, front:(dir>0?'+':'-')+(alongX?'x':'z'), rise, state:rise===null?'UNVERIFIED':rise< -0.15*h?'REVERSED':rise<0.1*h?'FLAT':'PASS'})
  }
  return rows
}
