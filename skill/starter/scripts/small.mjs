// The small things that make a place lived in: ready to use, true to size, placed by themselves (npm run room).
//   { "name": "water glasses", "kit": "small", "what": "glass", "on": "counter", "count": 6 }      spread along the thing they stand on
//   { "name": "ramen", "kit": "small", "what": "noodle soup", "on": "counter", "each": "bar stool" }   one before every seat
// Used by scripts/kits.mjs (drawing) and scripts/room.mjs (sizes, places, counting). x to the right, z towards you, y = up from the foot.
const CHINA = { roughness: 0.18 }, METAL = { metalness: 0.85, roughness: 0.3 }, GLASS = { transparent: true, opacity: 0.28, roughness: 0.04 }, WOOD = { roughness: 0.55 }
/** the same chance every time */
export const dice = (n) => () => ((n = (n * 16807 + 11) % 2147483647) % 10007) / 10007
const bowl = (k, r, h, c, x, y, z) => k.lathe([[0, 0], [r * 0.45, 0], [r * 0.46, h * 0.1], [r * 0.82, h * 0.48], [r, h], [r * 0.95, h], [r * 0.76, h * 0.5], [r * 0.38, h * 0.17], [0, h * 0.15]], c, x, y, z, CHINA),
  plate = (k, r, c, x, y, z) => k.lathe([[0, 0], [r * 0.6, 0], [r, 0.022], [r * 0.985, 0.026], [r * 0.6, 0.007], [0, 0.006]], c, x, y, z, CHINA),
  egg = (k, x, y, z) => { k.ball(0.02, '#f3ead8', x, y, z, { roughness: 0.4 }, 0.55); k.ball(0.011, '#e58a1f', x, y + 0.006, z, { roughness: 0.25 }, 0.7) },
  strands = (k, r, y, x, z, n, c, d) => { for (let i = 0; i < n; i++) { const a = d() * 6.28, q = r * (0.25 + 0.5 * d()), p = []; for (let j = 0; j <= 7; j++) { const u = a + j * (0.55 + 0.25 * d()), s = q * (0.75 + 0.4 * d()); p.push([x + Math.cos(u) * s, y + 0.004 * d() + 0.003 * i * 0.3, z + Math.sin(u) * s]) } k.tube(p, 0.0022, c, { roughness: 0.45 }) } },
  sticks = (k, n, r, h, y, c, x, z, d, thick = 0.0032) => { for (let i = 0; i < n; i++) { const a = d() * 6.28, q = r * Math.sqrt(d()) * 0.7; k.bar([x + Math.cos(a) * q * 0.5, y, z + Math.sin(a) * q * 0.5], [x + Math.cos(a) * q * 1.5, h * (0.92 + 0.08 * d()), z + Math.sin(a) * q * 1.5], thick, c, WOOD) } },
  bottle = (k, r, h, c, cap, x, y, z, o) => { k.lathe([[0, 0], [r, 0], [r, h * 0.58], [r * 0.85, h * 0.68], [r * 0.36, h * 0.8], [r * 0.34, h * 0.93], [0, h * 0.93]], c, x, y, z, o); k.cyl(r * 0.42, h * 0.08, cap, x, y + h * 0.92, z, { roughness: 0.4 }) },
  handle = (k, x, y, z, w, h, c, o) => k.tube([[x, y + h, z], [x + w, y + h * 0.95, z], [x + w, y + h * 0.15, z], [x, y, z]], 0.007, c, o)
/** what: [width, height, depth, colour, how it is drawn (k, x, y, z, colour, chance)], sizes in metres */
export const SMALL = {
  'noodle soup': [0.21, 0.1, 0.21, '#1f2a3a', (k, x, y, z, c, d) => {
    bowl(k, 0.105, 0.085, c, x, y, z); k.cyl(0.088, 0.003, '#a9672b', x, y + 0.062, z, { roughness: 0.08 }); strands(k, 0.085, y + 0.067, x, z, 5, '#ecd596', d)
    for (const s of [0, 1]) k.cyl(0.027, 0.006, s ? '#b98063' : '#a96d52', x - 0.03 + s * 0.022, y + 0.068 + s * 0.005, z + 0.032 - s * 0.012, { roughness: 0.5 })
    egg(k, x + 0.038, y + 0.07, z + 0.028); k.box(0.045, 0.055, 0.0016, '#17231a', x + 0.012, y + 0.058, z - 0.066, { roughness: 0.6 })
    for (let i = 0; i < 9; i++) k.cyl(0.0045, 0.004, i % 3 ? '#7fae4c' : '#c9dc9a', x - 0.045 + d() * 0.04, y + 0.07, z - 0.035 + d() * 0.035)
  }],
  noodles: [0.24, 0.07, 0.24, '#f0ede5', (k, x, y, z, c, d) => { bowl(k, 0.12, 0.045, c, x, y, z); k.ball(0.07, '#e9d08d', x, y + 0.03, z, { roughness: 0.5 }, 0.32); strands(k, 0.1, y + 0.045, x, z, 7, '#efdba3', d) }],
  'rice bowl': [0.12, 0.08, 0.12, '#2f4a66', (k, x, y, z, c) => { bowl(k, 0.06, 0.06, c, x, y, z); k.ball(0.05, '#f6f4ec', x, y + 0.05, z, { roughness: 0.8 }, 0.5) }],
  'plate of food': [0.24, 0.06, 0.24, '#f0ede5', (k, x, y, z, c, d) => { plate(k, 0.12, c, x, y, z); for (let i = 0; i < 5; i++) k.ball(0.022, ['#b8722c', '#c98a3c', '#a65f26'][i % 3], x - 0.045 + (i % 3) * 0.042, y + 0.02, z - 0.02 + Math.floor(i / 3) * 0.045, { roughness: 0.6 }, 0.65); for (let i = 0; i < 6; i++) k.ball(0.014, i % 2 ? '#5d8f3a' : '#7dab4c', x + 0.03 + d() * 0.04, y + 0.016, z - 0.07 + d() * 0.03, { roughness: 0.7 }, 0.6) }],
  bowl: [0.15, 0.07, 0.15, '#efece4', (k, x, y, z, c) => bowl(k, 0.075, 0.07, c, x, y, z)],
  plate: [0.22, 0.026, 0.22, '#efece4', (k, x, y, z, c) => plate(k, 0.11, c, x, y, z)],
  'stack of bowls': [0.19, 0.27, 0.19, '#efece4', (k, x, y, z, c, d) => { for (let i = 0; i < 7; i++) bowl(k, 0.092, 0.078, c, x + (d() - 0.5) * 0.004, y + i * 0.032, z + (d() - 0.5) * 0.004) }],
  'stack of plates': [0.22, 0.13, 0.22, '#efece4', (k, x, y, z, c, d) => { for (let i = 0; i < 10; i++) plate(k, 0.108, c, x + (d() - 0.5) * 0.004, y + i * 0.0105, z) }],
  cup: [0.075, 0.085, 0.075, '#7a5a42', (k, x, y, z, c) => { k.lathe([[0, 0], [0.03, 0], [0.036, 0.085], [0.032, 0.085], [0.027, 0.008], [0, 0.008]], c, x, y, z, CHINA) }],
  mug: [0.115, 0.095, 0.085, '#e6e2d8', (k, x, y, z, c) => { k.lathe([[0, 0], [0.038, 0], [0.041, 0.095], [0.036, 0.095], [0.034, 0.008], [0, 0.008]], c, x - 0.012, y, z, CHINA); handle(k, x + 0.026, y + 0.018, z, 0.03, 0.055, c, CHINA); k.cyl(0.035, 0.002, '#3b2315', x - 0.012, y + 0.075, z, { roughness: 0.1 }) }],
  glass: [0.07, 0.1, 0.07, '#dfeaea', (k, x, y, z, c) => { k.lathe([[0, 0], [0.028, 0], [0.034, 0.1], [0.032, 0.1], [0.026, 0.008], [0, 0.008]], c, x, y, z, GLASS); k.cyl(0.027, 0.058, '#cfe0e2', x, y + 0.009, z, { ...GLASS, opacity: 0.22 }, 0.03) }],
  'stack of glasses': [0.075, 0.27, 0.075, '#dfeaea', (k, x, y, z, c) => { for (let i = 0; i < 6; i++) k.lathe([[0.028, 0], [0.034, 0.1], [0.032, 0.1], [0.026, 0.004]], c, x, y + i * 0.033, z, GLASS) }],
  bottle: [0.075, 0.27, 0.075, '#4a2c14', (k, x, y, z, c) => { bottle(k, 0.035, 0.27, c, '#c9a53a', x, y, z, { roughness: 0.08 }); k.cyl(0.0358, 0.08, '#e9e0c8', x, y + 0.05, z, { roughness: 0.7 }) }],
  'sauce bottle': [0.06, 0.16, 0.06, '#24140c', (k, x, y, z, c) => { bottle(k, 0.027, 0.16, c, '#b3262e', x, y, z, { roughness: 0.08 }); k.cyl(0.0278, 0.045, '#e4d6b0', x, y + 0.025, z, { roughness: 0.7 }) }],
  shaker: [0.05, 0.1, 0.05, '#b4482a', (k, x, y, z, c) => { k.cyl(0.021, 0.062, c, x, y, z, { roughness: 0.5 }); k.cyl(0.022, 0.03, '#dfe3e2', x, y + 0.058, z, { ...GLASS, opacity: 0.4 }); k.cyl(0.023, 0.016, '#26262a', x, y + 0.084, z, { roughness: 0.4 }) }],
  jar: [0.11, 0.16, 0.11, '#8d3a22', (k, x, y, z, c) => { k.cyl(0.046, 0.1, c, x, y + 0.004, z, { roughness: 0.6 }); k.lathe([[0, 0], [0.05, 0], [0.052, 0.12], [0.042, 0.135], [0.042, 0.14]], '#dfe8e6', x, y, z, GLASS); k.cyl(0.045, 0.022, '#c8c4b8', x, y + 0.138, z, METAL) }],
  canister: [0.13, 0.18, 0.13, '#b9bcc0', (k, x, y, z, c) => { k.cyl(0.062, 0.155, c, x, y, z, METAL); k.cyl(0.064, 0.02, '#a5a8ac', x, y + 0.153, z, METAL); k.cyl(0.012, 0.01, '#26262a', x, y + 0.17, z) }],
  pitcher: [0.19, 0.25, 0.13, '#c4c7ca', (k, x, y, z, c) => { k.lathe([[0, 0], [0.06, 0], [0.062, 0.02], [0.055, 0.17], [0.045, 0.21], [0.05, 0.225], [0.03, 0.24], [0, 0.243]], c, x - 0.02, y, z, METAL); handle(k, x + 0.033, y + 0.045, z, 0.055, 0.15, '#1f1f22', { roughness: 0.4 }); k.bar([x - 0.06, y + 0.19, z], [x - 0.09, y + 0.222, z], 0.011, c, METAL); k.cyl(0.014, 0.014, '#1f1f22', x - 0.02, y + 0.238, z) }],
  kettle: [0.25, 0.22, 0.19, '#b9bcc0', (k, x, y, z, c) => { k.lathe([[0, 0], [0.085, 0], [0.092, 0.03], [0.082, 0.09], [0.045, 0.125], [0, 0.13]], c, x, y, z, METAL); k.tube([[x + 0.07, y + 0.05, z], [x + 0.105, y + 0.085, z], [x + 0.122, y + 0.12, z]], 0.011, c, METAL); k.tube([[x - 0.06, y + 0.11, z], [x - 0.05, y + 0.195, z], [x + 0.045, y + 0.2, z], [x + 0.06, y + 0.11, z]], 0.007, '#2a2320', WOOD); k.ball(0.012, '#2a2320', x, y + 0.138, z) }],
  pot: [0.42, 0.34, 0.36, '#b9bcc0', (k, x, y, z, c) => { k.lathe([[0, 0], [0.17, 0], [0.175, 0.01], [0.175, 0.31], [0.182, 0.315], [0.17, 0.315], [0.168, 0.02], [0, 0.02]], c, x, y, z, METAL); k.cyl(0.168, 0.004, '#c79a5e', x, y + 0.26, z, { roughness: 0.12 }); for (const s of [-1, 1]) k.tube([[x + s * 0.175, y + 0.25, z - 0.045], [x + s * 0.205, y + 0.255, z - 0.035], [x + s * 0.205, y + 0.255, z + 0.035], [x + s * 0.175, y + 0.25, z + 0.045]], 0.007, c, METAL); k.bar([x + 0.06, y + 0.1, z], [x + 0.15, y + 0.335, z + 0.05], 0.006, c, METAL) }],
  saucepan: [0.36, 0.13, 0.2, '#b9bcc0', (k, x, y, z, c) => { k.lathe([[0, 0], [0.09, 0], [0.095, 0.11], [0.09, 0.11], [0.086, 0.01], [0, 0.01]], c, x - 0.08, y, z, METAL); k.bar([x + 0.012, y + 0.09, z], [x + 0.17, y + 0.115, z], 0.01, '#5a3d26', WOOD) }],
  pan: [0.44, 0.07, 0.26, '#2a2a2c', (k, x, y, z, c) => { k.lathe([[0, 0], [0.1, 0], [0.128, 0.045], [0.122, 0.045], [0.096, 0.006], [0, 0.006]], c, x - 0.09, y, z, { metalness: 0.4, roughness: 0.45 }); k.bar([x + 0.034, y + 0.04, z], [x + 0.21, y + 0.06, z], 0.01, '#1c1c1e') }],
  'rice cooker': [0.4, 0.34, 0.38, '#eceae4', (k, x, y, z, c) => { k.soft(0.36, 0.25, 0.36, c, x, y, z, { round: 0.1, puff: 0.05 }); k.lathe([[0, 0], [0.165, 0], [0.16, 0.035], [0.1, 0.07], [0, 0.078]], c, x, y + 0.24, z, { roughness: 0.25 }); k.tube([[x - 0.15, y + 0.24, z], [x - 0.12, y + 0.325, z], [x + 0.12, y + 0.325, z], [x + 0.15, y + 0.24, z]], 0.013, c, { roughness: 0.3 }); k.box(0.12, 0.07, 0.01, '#3c4144', x, y + 0.08, z + 0.178) }],
  'chopstick holder': [0.09, 0.235, 0.09, '#4a2d18', (k, x, y, z, c, d) => { k.lathe([[0, 0], [0.038, 0], [0.04, 0.13], [0.035, 0.13], [0.033, 0.01], [0, 0.01]], c, x, y, z, WOOD); sticks(k, 16, 0.03, y + 0.232, y + 0.012, d() > 0.5 ? '#c9a06a' : '#1f1a18', x, z, d) }],
  utensils: [0.16, 0.34, 0.16, '#d9d4c8', (k, x, y, z, c, d) => { k.lathe([[0, 0], [0.056, 0], [0.06, 0.15], [0.054, 0.15], [0.05, 0.01], [0, 0.01]], c, x, y, z, CHINA); for (let i = 0; i < 6; i++) { const a = i * 1.05 + d() * 0.4, e = [x + Math.cos(a) * 0.055, y + 0.27 + d() * 0.045, z + Math.sin(a) * 0.055], w = i % 2; k.bar([x + Math.cos(a) * 0.015, y + 0.02, z + Math.sin(a) * 0.015], e, 0.005, w ? '#a9794a' : '#b9bcc0', w ? WOOD : METAL); k.ball(0.022, w ? '#a9794a' : '#b9bcc0', ...e, w ? WOOD : METAL, 1.1) } }],
  napkins: [0.13, 0.12, 0.09, '#1f1f22', (k, x, y, z, c) => { k.box(0.125, 0.09, 0.085, c, x, y, z, { roughness: 0.4 }); k.box(0.105, 0.03, 0.05, '#f7f6f2', x, y + 0.085, z, { roughness: 0.9 }) }],
  'cutlery holder': [0.11, 0.22, 0.11, '#b9bcc0', (k, x, y, z, c, d) => { k.lathe([[0, 0], [0.045, 0], [0.048, 0.12], [0.043, 0.12], [0.041, 0.01], [0, 0.01]], c, x, y, z, METAL); sticks(k, 10, 0.034, y + 0.205, y + 0.012, '#c6c9cc', x, z, d, 0.004) }],
  towel: [0.24, 0.035, 0.16, '#6d4632', (k, x, y, z, c) => { k.soft(0.23, 0.022, 0.15, c, x, y, z, { round: 0.01, puff: 0.2 }); k.soft(0.15, 0.016, 0.13, c, x + 0.02, y + 0.018, z + 0.006, { round: 0.008, puff: 0.25 }) }],
  tray: [0.36, 0.03, 0.26, '#2a1712', (k, x, y, z, c) => { k.box(0.36, 0.008, 0.26, c, x, y, z, { roughness: 0.25 }); for (const s of [-1, 1]) { k.box(0.36, 0.024, 0.01, c, x, y + 0.004, z + s * 0.125, { roughness: 0.25 }); k.box(0.01, 0.024, 0.24, c, x + s * 0.175, y + 0.004, z, { roughness: 0.25 }) } }],
  'cutting board': [0.4, 0.09, 0.26, '#c9a26c', (k, x, y, z, c) => { k.box(0.4, 0.03, 0.26, c, x, y, z, WOOD); k.box(0.19, 0.0025, 0.045, '#c9ccd0', x - 0.02, y + 0.031, z + 0.05, METAL); k.box(0.11, 0.02, 0.024, '#22201f', x + 0.13, y + 0.03, z + 0.05); for (let i = 0; i < 5; i++) k.cyl(0.024, 0.006, '#b98063', x - 0.12 + i * 0.03, y + 0.031 + i * 0.002, z - 0.05) }],
  box: [0.32, 0.22, 0.24, '#b48a5a', (k, x, y, z, c) => { k.box(0.32, 0.215, 0.24, c, x, y, z, { roughness: 0.85 }); k.box(0.322, 0.002, 0.05, '#cdb48a', x, y + 0.215, z, { roughness: 0.4 }) }],
  basket: [0.3, 0.16, 0.22, '#a98050', (k, x, y, z, c) => { for (let i = 0; i < 6; i++) { const w = 0.26 + i * 0.007, e = 0.18 + i * 0.007; for (const s of [-1, 1]) { k.bar([x - w / 2, y + 0.014 + i * 0.026, z + s * e / 2], [x + w / 2, y + 0.014 + i * 0.026, z + s * e / 2], 0.0125, c, { roughness: 0.8 }); k.bar([x + s * w / 2, y + 0.014 + i * 0.026, z - e / 2], [x + s * w / 2, y + 0.014 + i * 0.026, z + e / 2], 0.0125, c, { roughness: 0.8 }) } } k.box(0.26, 0.01, 0.18, c, x, y, z) }],
  books: [0.24, 0.14, 0.18, '#7a3b32', (k, x, y, z, c, d) => { const cs = [c, '#2f4a5f', '#d8cdb4', '#51634a', '#22252b']; let u = y; for (let i = 0; i < 5; i++) { const h = 0.018 + d() * 0.012, w = 0.2 + d() * 0.03; k.box(w, h, 0.15, cs[i], x + (d() - 0.5) * 0.015, u, z, { roughness: 0.6 }); k.box(w - 0.008, h - 0.006, 0.151, '#efe9da', x, u + 0.003, z + 0.002, { roughness: 0.9 }); u += h } }],
  candle: [0.08, 0.1, 0.08, '#efe6d0', (k, x, y, z, c) => { k.cyl(0.035, 0.078, c, x, y, z, { roughness: 0.6 }); k.cyl(0.0015, 0.012, '#2a2320', x, y + 0.078, z) }],
  'menu stand': [0.16, 0.22, 0.08, '#efe6d2', (k, x, y, z, c, d, o) => { k.box(0.16, 0.02, 0.07, '#3a2618', x, y, z, WOOD); k.box(0.15, 0.2, 0.006, c, x, y + 0.016, z, { roughness: 0.5 }); if (o.pic) for (const back of [false, true]) k.picture(o.pic, 0.146, 0.194, x, y + 0.019, z + (back ? -0.0045 : 0.0045), { back }) }],
}
const words = (s) => (String(s).toLowerCase().match(/[\p{L}]+/gu) ?? []).filter((w) => !/^(the|a|an|of|on|in|at|with|and|or|small|large|big|white|black|brown|red|blue|full)$/.test(w)).map((w) => (w.length > 3 ? w.replace(/(ss|sh|ch|x)es$/, '$1').replace(/([^s])s$/, '$1') : w))
/** Is this thing one of that kind? "bowls" is also found in "stack of bowls", "glass" not in "glass door" */
export const sameKind = (thing, kind) => { const a = words(thing), b = words(kind); return b.length > 0 && b.every((w) => a.includes(w)) && !(a.includes('door') && !b.includes('door')) }
/** pieces of one drawn thing: a stack counts as what one sees in it */
export const pieces = (what, kind) => (/stack/.test(what) && !/stack/.test(String(kind)) ? { 'stack of bowls': 7, 'stack of plates': 10, 'stack of glasses': 6 }[what] ?? 1 : what === 'books' && !/stack/.test(String(kind)) ? 5 : 1)
/** Shelf: what stands on which board, from left to right. boards = heights of the boards, things = [what, x, y, z, seed] */
export function shelfPlan([W, H, D], o = {}) {
  const fill = (o.fill ?? ['stack of bowls', 'jar', 'canister', 'stack of plates', 'box']).filter((f) => SMALL[f]), n = Math.max(1, o.boards ?? Math.max(1, Math.round(H / 0.38))), step = H / n, things = [], boards = []
  let q = 0
  for (let i = 0; i < n; i++) {
    const y = i * step + (o.legs ? 0.08 * (i === 0) : 0), room = step - 0.05 - (i === 0 && o.legs ? 0.08 : 0), d = dice(i * 77 + 5)
    boards.push(y)
    for (let x = -W / 2 + 0.05, miss = 0; miss < fill.length; ) {
      const f = fill[q % fill.length], [w, h, e] = SMALL[f]
      if (h > room || x + w > W / 2 - 0.04 || e > D + 0.06) { miss++; q++; continue }
      // small things stand two deep; two or three of a kind side by side
      const deep = e * 2 + 0.02 < D ? 2 : 1, same = Math.min(w > 0.25 ? 1 : 2 + Math.floor(d() * 2), Math.floor((W / 2 - 0.04 - x) / (w + 0.012)))
      for (let s = 0; s < Math.max(1, same); s++) for (let k = 0; k < deep; k++) things.push([f, x + w / 2 + s * (w + 0.012), y + 0.025, deep > 1 ? (k ? -1 : 1) * (e / 2 + 0.006) : 0, things.length + 3])
      x += Math.max(1, same) * (w + 0.012) + 0.015 + d() * 0.05; q++; miss = 0
    }
  }
  return { boards, things, step }
}
export function drawSmall(k, what, x, y, z, o = {}, seed = 1) {
  const s = SMALL[what]
  s[4](k, x, y, z, o.colour ?? s[3], dice(seed * 101 + 7), o)
}
