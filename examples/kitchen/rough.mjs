// Simple, recognizable models for the fitted things of a modern home kitchen.
// Built from rough-kit words; step 5+ will rebuild the biggest ones exactly.
const oak = '#bd9461', oakDark = '#a5804e', marble = '#efeeea', brass = '#c9a24a', black = '#2c2d2e', white = '#f2f0ea'

export default {
  'base cabinets': (k, [w, h, d]) => {
    k.cabinets(w, h, d, {
      units: [['doors', 0.59], ['sink', 1.0], ['hob', 0.62], ['drawers', 0.89], ['doors', 0.8]],
      front: oak, body: oakDark, top: marble, style: 'shaker', handle: 'bar', metal: '#3a3b3d', plinth: '#2e2c29',
    })
  },
  'tall units': (k, [w, h, d]) =>
    k.cabinets(w, h, d, {
      units: [['fridge', 0.76], ['oven', 0.62], ['doors', 0.62], ['drawers', 0.4]],
      front: oak, body: oakDark, top: null, style: 'flat', handle: 'bar', metal: '#b9bbbb', face: '-x', plinth: '#2e2c29',
    }),
  'kitchen island': (k, [w, h, d]) => k.cabinets(w, h, d, { units: ['doors', 'drawers', 'doors'], front: oak, body: oakDark, back: oak, top: marble, metal: '#c9a24a', plinth: '#2e2c29', face: '-z', over: [0.02, 0.3], thick: 0.04 }),
  'range hood': (k, [w, h, d]) => {
    // stacked, centred boxes: reads as a hood from every angle
    k.box(w, 0.1, d, white, 0, 0, 0)
    k.box(w * 0.72, 0.3, d * 0.7, white, 0, 0.1, -0.01)
    k.box(w * 0.42, h - 0.46, d * 0.42, white, 0, 0.4, -0.03)
    k.box(w - 0.08, 0.012, d - 0.06, '#cfd2d3', 0, -0.006, 0, { metalness: 0.6, roughness: 0.4 })
    for (const x of [-0.06, 0, 0.06]) k.box(0.012, 0.008, 0.05, '#2a2b2c', x, 0.1, d / 2 - 0.05)
  },
  // the long brass fixture over the island (like the photograph): rod, bar, two white globes
  'island pendant': (k, [w, h, d]) => {
    k.cyl(0.008, 0.1, '#8f8d86', 0, h - 0.1, 0, {})
    k.bar([-w / 2 + 0.06, h - 0.1, 0], [w / 2 - 0.06, h - 0.1, 0], 0.012, brass, { metalness: 0.85, roughness: 0.3 })
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 0.22)
      k.cyl(0.01, 0.1, brass, x, h - 0.2 - 0.1, 0, { metalness: 0.85, roughness: 0.3 })
      k.ball(0.11, '#fffdf4', x, h - 0.42, 0, { emissive: '#ffefcf', emissiveIntensity: 1.6, roughness: 0.2 }, 1.05)
    }
  },
}
