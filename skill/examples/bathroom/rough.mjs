// Simple shapes for a small Japanese bathroom: enough that everybody recognizes each thing, no more. Used by npm run panel.
const white = '#f6f5f1', steel = '#c8ccd0', wire = '#b4b8ba', wood = '#b8733a', ivory = '#e8dcbc'
export default {
  bathtub: (k) => {
    k.vessel(0.78, 0.53, 2.2, white, 0.09, 0.42)
    k.box(0.004, 0.02, 2.2, '#cfcdc6', -0.391, 0.04)
    k.cyl(0.028, 0.006, '#9a9da0', 0, 0.115, -0.6, k.chrome)
  },
  shower: (k) => {
    k.bar([0, 0.55, -0.075], [0, 1.24, -0.075], 0.011, steel, k.chrome) // rail
    for (const y of [0.57, 1.22]) k.bar([0, y, -0.125], [0, y, -0.075], 0.014, steel, k.chrome)
    k.box(0.04, 0.05, 0.05, steel, 0, 1.1, -0.06, k.chrome)
    k.bar([0, 1.07, -0.05], [0, 1.25, 0.04], 0.012, steel, k.chrome) // hand shower
    k.bar([0, 1.26, 0.035], [0, 1.235, 0.065], 0.05, steel, k.chrome)
    k.tube([[0, 1.07, -0.05], [0.06, 0.7, -0.01], [0.13, 0.25, 0], [0.05, 0.02, -0.01], [0, 0.26, -0.06]], 0.008, steel, k.chrome)
    k.bar([-0.13, 0.3, -0.06], [0.13, 0.3, -0.06], 0.022, steel, k.chrome) // one mixer
    for (const x of [-0.155, 0.155]) k.bar([x - 0.02, 0.3, -0.06], [x + 0.02, 0.3, -0.06], 0.027, '#aeb2b6', k.chrome)
  },
  'shower curtain': (k) => {
    k.bar([0, 1.51, -1.1], [0, 1.51, 1.1], 0.011, wire, k.chrome) // rail from wall to wall
    k.bar([0, 1.51, 0.2], [0, 1.76, 0.2], 0.006, wire, k.chrome)
    k.cloth(0.32, 1.48, '#fbfaf5', 0, 0, -0.92, 'z', 0.035)
  },
  'washbasin cabinet': (k) => {
    k.box(1.54, 0.05, 0.44, '#55565a', 0, 0, -0.02)
    k.box(1.54, 0.71, 0.48, white, 0, 0.05, -0.01)
    k.box(1.58, 0.045, 0.52, wood, 0, 0.76)
    for (const x of [-0.385, 0, 0.385]) k.box(0.004, 0.68, 0.004, '#9b9b96', x, 0.06, 0.231) // gaps between the doors
    for (const x of [-0.58, -0.19, 0.19, 0.58]) k.box(0.15, 0.012, 0.02, '#9a9da0', x, 0.68, 0.24, k.chrome)
    k.box(0.5, 0.01, 0.34, '#ffffff', 0, 0.8, 0.04)
    k.box(0.44, 0.002, 0.28, '#d3d7d9', 0, 0.8095, 0.04) // the hollow, only drawn
    k.cyl(0.02, 0.003, '#666666', 0, 0.811, 0.04)
  },
  'washbasin tap': (k) => {
    k.cyl(0.018, 0.13, steel, 0, 0, -0.06, k.chrome)
    k.tube([[0, 0.12, -0.06], [0, 0.14, 0], [0, 0.11, 0.08]], 0.012, steel, k.chrome)
    k.box(0.02, 0.012, 0.07, steel, 0, 0.15, -0.055, k.chrome)
  },
  mirror: (k) => {
    k.box(0.47, 1.12, 0.03, '#8f9396', 0, 0, -0.005)
    k.box(0.45, 1.1, 0.004, '#b9c8ce', 0, 0.01, 0.012, { metalness: 0.5, roughness: 0.15 })
    for (const x of [-0.075, 0.075]) k.box(0.003, 1.1, 0.003, '#5d6163', x, 0.01, 0.015) // three folding parts
  },
  'wall lamp': (k) => {
    k.box(0.3, 0.09, 0.085, '#fff3d8', 0, 0, 0.007, { emissive: '#ffe2b0', emissiveIntensity: 0.9 })
    k.box(0.2, 0.06, 0.02, '#d8d8d6', 0, 0.015, -0.04)
  },
  'wire baskets with bottles': (k) => {
    for (const y of [0, 0.27, 0.54]) {
      for (const h of [0.003, 0.055]) {
        for (const z of [-0.055, 0.055]) k.bar([-0.14, y + h, z], [0.14, y + h, z], 0.003, wire, k.chrome)
        for (const x of [-0.14, 0.14]) k.bar([x, y + h, -0.055], [x, y + h, 0.055], 0.003, wire, k.chrome)
      }
      for (let i = 0; i < 9; i++) k.bar([-0.12 + i * 0.03, y + 0.003, -0.055], [-0.12 + i * 0.03, y + 0.003, 0.055], 0.0015, wire, k.chrome)
    }
    for (const [i, c] of ['#5a3416', '#2a211c', '#c07a1c'].entries()) {
      k.cyl(0.03, 0.14, c, -0.08 + i * 0.08, 0.545)
      k.cyl(0.01, 0.04, '#181818', -0.08 + i * 0.08, 0.685)
      k.box(0.012, 0.01, 0.045, '#181818', -0.08 + i * 0.08, 0.72, 0.015)
    }
  },
  'shelf with folded towel': (k) => {
    k.box(0.3, 0.012, 0.15, wire, 0, 0, 0, k.chrome)
    for (const y of [0.012, 0.036]) k.box(0.26, 0.022, 0.13, '#ffffff', 0, y, 0, { roughness: 1 })
  },
  window: (k) => {
    k.box(0.02, 0.87, 0.8, '#eef6fa', 0.01, 0, 0, { emissive: '#e8f2f8', emissiveIntensity: 0.6 })
    for (const y of [0, 0.83]) k.box(0.05, 0.04, 0.8, '#8d8f91', 0, y)
    for (const z of [-0.38, 0, 0.38]) k.box(0.05, 0.87, 0.04, '#8d8f91', 0, 0, z)
    k.box(0.02, 0.06, 0.015, '#3a3a3a', -0.02, 0.4, 0.02)
  },
  'window sill': (k) => {
    k.box(0.14, 0.02, 0.82, white)
    k.box(0.006, 0.03, 0.82, '#e2e0da', -0.067, -0.01)
  },
  'potted plant': (k) => {
    k.cyl(0.045, 0.1, '#f8f8f6', 0, 0, 0, undefined, 0.055)
    k.cyl(0.048, 0.004, '#4a3828', 0, 0.098)
    k.leaves(0.15, 0.22, 0.26, '#5c9a42', 0, 0.09)
  },
  'grab bar window wall': (k) => {
    k.tube([[0.03, 0.02, -0.16], [-0.02, 0.02, -0.14], [-0.02, 0.02, 0.14], [0.03, 0.02, 0.16]], 0.016, ivory)
    for (const z of [-0.16, 0.16]) k.bar([0.024, 0.02, z], [0.034, 0.02, z], 0.026, ivory)
  },
  'grab bar left wall': (k) => {
    k.tube([[-0.03, 0.02, -0.16], [0.02, 0.02, -0.14], [0.02, 0.02, 0.14], [-0.03, 0.02, 0.16]], 0.016, ivory)
    for (const z of [-0.16, 0.16]) k.bar([-0.034, 0.02, z], [-0.024, 0.02, z], 0.026, ivory)
  },
  'sliding door': (k) => {
    k.box(0.86, 2.04, 0.03, '#e9e6de', 0, 0, 0.005)
    k.box(0.68, 1.82, 0.034, '#dccfb4', 0, 0.11, 0, { emissive: '#ffdfae', emissiveIntensity: 0.25 }) // frosted glass, light behind
    k.box(0.02, 0.22, 0.02, '#8a8d90', 0.37, 0.9, -0.018, k.chrome)
  },
  'floor drain': (k) => {
    k.box(0.2, 0.004, 0.2, '#9ea2a4')
    k.box(0.17, 0.005, 0.17, '#7d8184')
    for (let i = 0; i < 6; i++) k.box(0.13, 0.006, 0.008, '#4c4f51', 0, 0, -0.06 + i * 0.024)
  },
}
