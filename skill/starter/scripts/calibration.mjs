// Evidence affects camera estimation, never the reported geometric residual.
export const weights = Object.freeze({ official:1, manufacturer:1, measured:0.8, estimated:0.4, human:0.2, generated:0 })
export function confidence(p) {
  const key = p.basis ?? 'estimated'
  if (!Object.hasOwn(weights,key)) throw Error('Unknown basis for '+p.name+': '+key)
  return weights[key]
}
export function dimensions(points) {
  const problems = []
  const names = new Set()
  for (const p of points) {
    if (names.has(p.name)) problems.push('Duplicate landmark: '+p.name)
    names.add(p.name)
    if (p.x < 0 || p.y < 0 || p.x > 100 || p.y > 100) problems.push(p.name+': coordinates must be percentages')
    if (!confidence(p)) problems.push(p.name+': generated imagery cannot supply measurements')
    if (confidence(p) > 0.4 && !p.source?.trim()) problems.push(p.name+': cite the dimension source or mark estimated')
    if (p.basis === 'human' || /\b(?:person|people|worker|staff man|spectator|pedestrian|player)\b.*\b(?:foot|feet|head|eyes)\b/i.test(p.name))
      problems.push(p.name+': use people only as scale checks outside the fit. Replace with a fixed feature.')
    for (const q of points) {
      if (q === p) break
      if (Math.hypot(...p.at.map((v,i) => v-q.at[i])) < 0.001 && Math.hypot(p.x-q.x,p.y-q.y) > 1)
        problems.push(p.name+' and '+q.name+' assign different pixels to one 3D point')
    }
  }
  return problems
}
export const zones = [
  ['overhead',0,0,100,33], ['left',0,20,33,85], ['background',33,20,67,60],
  ['right',67,20,100,85], ['floor',0,60,100,100]
]
export function regions(points) {
  const groups = new Map(zones.map(([name,x,y,r,b]) => [name,points.filter(p => p.x>=x && p.x<=r && p.y>=y && p.y<=b)]))
  for (const p of points) if (p.region) {
    const key = 'structure: '+p.region
    if (!groups.has(key)) groups.set(key,[])
    groups.get(key).push(p)
  }
  return [...groups].map(([name,list]) => {
    const errors = list.map(p => p.error).filter(Number.isFinite).sort((a,b) => a-b)
    const n = errors.length, inliers = errors.filter(e => e < 2.5).length
    const median = n ? (errors[Math.floor(n/2)] + errors[Math.floor((n-1)/2)])/2 : null
    const failed = n >= 2 && (median > 3 || inliers < n/2) || errors.some(e => e > 10)
    return { name, count:list.length, inliers, median, worst:errors.at(-1) ?? null,
      state:failed ? 'FAIL' : n < 2 ? 'UNVERIFIED' : 'PASS',
      repair:list.filter(p => p.error >= 2.5).sort((a,b) => b.error-a.error).map(p => p.name) }
  })
}
