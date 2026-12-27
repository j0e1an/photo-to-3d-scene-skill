// Runs in the browser against the rough model, with every group visible.
export function auditView(T, camera, groups, points) {
  camera.updateMatrixWorld(true)
  const ray = new T.Raycaster()
  const hits = () => ray.intersectObjects(groups, true).find(hit => {
    let node = hit.object
    while (node) {
      if (!node.visible) return false
      node = node.parent
    }
    const material = Array.isArray(hit.object.material) ? hit.object.material[hit.face?.materialIndex] : hit.object.material
    return material?.visible !== false && !(material?.transparent && material.opacity < 0.5)
  })
  const owner = hit => {
    let node = hit.object
    while (node.parent && !groups.includes(node)) node = node.parent
    return node.name || 'unnamed geometry'
  }
  const blocked = [], counts = new Map(), distances = []
  for (const p of points) {
    const vector = new T.Vector3(...p.at).sub(camera.position)
    const distance = vector.length()
    distances.push(distance)
    // Sample around an edge so a single coincident triangle cannot reject a corner.
    const tolerance = Math.max(0.25, 0.04 * distance)
    if (distance <= tolerance) continue
    ray.near = camera.near
    ray.far = distance - tolerance
    const obstructions = []
    for (const [x,y] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
      const offset = new T.Vector3(x,y,0).applyQuaternion(camera.quaternion).multiplyScalar(0.05)
      ray.set(camera.position, vector.clone().add(offset).normalize())
      const hit = hits()
      if (!hit) break
      obstructions.push(hit)
    }
    if (obstructions.length === 5) blocked.push({ name:p.name, by:owner(obstructions[0]), metresEarly:+(distance-obstructions[0].distance).toFixed(2) })
  }
  const median = distances.sort((a,b) => a-b)[Math.floor(distances.length/2)] || 0
  ray.far = Math.max(0.45, median * 0.25)
  for (let i=0; i<16; i++) for (let j=0; j<9; j++) {
    ray.setFromCamera(new T.Vector2((i+0.5)/8-1, (j+0.5)/4.5-1), camera)
    const hit = hits()
    if (hit) counts.set(owner(hit), (counts.get(owner(hit)) || 0)+1)
  }
  const [dominant, tiles] = [...counts].sort((a,b) => b[1]-a[1])[0] || [null,0]
  return { blocked, total: points.length, dominant, tiles }
}

// A large nearby object is legitimate if the landmarks and image still agree.
export function viewFaults(audit, mismatch) {
  const faults = []
  if (audit.blocked.length > 0.2 * audit.total)
    faults.push(audit.blocked.length + '/' + audit.total + ' landmarks blocked: ' + audit.blocked.slice(0,5).map(b => b.name + ' behind ' + b.by + ' by ' + b.metresEarly + ' m').join(', '))
  if (audit.tiles >= 72 && (audit.blocked.length || mismatch >= 0.3))
    faults.push(audit.dominant + ' fills ' + Math.round(100*audit.tiles/144) + '% of the near view. Check for a solid mass in front of the lens.')
  return faults
}
