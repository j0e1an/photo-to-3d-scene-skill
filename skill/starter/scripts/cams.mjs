/** The four cameras of the panel, one for each side: they step back as far as the wall, but not into a thing that stands there. Used by panel.mjs and beside.mjs. */
export function sideCams(R, things) {
  const W = R.x[1] - R.x[0], D = R.z[1] - R.z[0], cx = (R.x[0] + R.x[1]) / 2, cz = (R.z[0] + R.z[1]) / 2, e = 0.12, eye = Math.min(1.5, R.h * 0.66),
    inThing = (x, z) => things.some((t) => Math.abs(x - t.at[0]) < t.size[0] / 2 + 0.1 && Math.abs(z - t.at[2]) < t.size[2] / 2 + 0.1 && t.at[1] < eye + 0.1 && t.at[1] + t.size[1] > eye - 0.1)
  return [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dz], i) => {
    const L = (dx ? W : D) / 2 - e, B = (dx ? D : W) / 2 - 0.25
    let best = [cx - dx * L, cz - dz * L]
    search: for (let back = L; back > -L * 0.5; back -= 0.1) for (const s of [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75]) {
      const x = cx - dx * back + dz * s * B, z = cz - dz * back + dx * s * B
      if (!inThing(x, z)) { best = [x, z]; break search }
    }
    return { name: ['ahead', 'right', 'behind', 'left'][i], pos: [best[0], eye, best[1]], look: [best[0] + dx * 5, eye - 0.5, best[1] + dz * 5], fov: 80 }
  })
}
