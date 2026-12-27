// Fronts of buildings from a kit: walls with real openings, windows with frame, glass and a room behind, sills, belts, cornice, shop front with sign,
// billboards, roof edge, and dirt where rain and feet leave it. Plain boxes as buildings are the first thing that gives a street away.
import type { Fixture } from '../config'
import { S, print, type Builder, type Surf } from './kit'
import { mk, type G } from './draw'
import { art, scan } from './models'
import { wear } from '../build'

export interface Front {
  /** width of the front, height without the shop floor (metres) */
  w: number
  h: number
  /** how far back the building goes. The other three sides are closed walls with small windows */
  depth?: number
  /** brick: single windows in a wall. glass: curtain wall of a tower. stone: tall windows between piers. concrete: bands of windows */
  style?: 'brick' | 'glass' | 'stone' | 'concrete'
  colour?: number
  trim?: number
  /** a downloaded wall scan (npm run find -- texture brick) */
  scan?: string
  scale?: number
  /** size of one storey and distance between windows */
  storey?: number
  bay?: number
  /** share of rooms with light, 0..1 (default 0.45) and how bright */
  lit?: number
  glow?: number
  /** ground floor with display windows. sign: painted picture (art.json, form banner) or plain words */
  shop?: { h?: number; sign?: string; colour?: number; ink?: string; glow?: number; awning?: number; doors?: number }
  /** billboards and screens before the wall. x = middle, y = foot above the ground, art = picture from art.json; frame of steel and lamps come with it. blade = stands out from the wall like a sign */
  boards?: { x: number; y: number; w: number; h: number; art: string; glow?: number; lamps?: boolean; blade?: boolean }[]
  dirt?: number
  seed?: number
}
const LAMP: Fixture = 'sign'
/** A box that stands on y (b.box takes its middle). */
const box = (b: Builder, s: Surf, x: number, y: number, z: number, w: number, h: number, d: number, bevel = 0.004) => b.box(s, x, y + h / 2, z, w, h, d, bevel)
const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`

/** One room as one sees it through a window: back wall, side walls, ceiling, floor in perspective, and what stands there. */
function room(g: G, w: number, h: number, kind: number, r: () => number) {
  const office = kind % 3 === 0, hue = office ? 45 + r() * 20 : 24 + r() * 22, l = 62 + r() * 18, s = office ? 10 : 24,
    x0 = w * 0.2, x1 = w * 0.8, y0 = h * 0.2, y1 = h * 0.74,
    quad = (c: string | CanvasGradient, p: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill() }
  quad(hsl(hue, s, l * 0.92), [0, 0, w, 0, x1, y0, x0, y0])
  quad(hsl(hue, s, l * 0.62), [0, 0, x0, y0, x0, y1, 0, h])
  quad(hsl(hue, s, l * 0.7), [w, 0, x1, y0, x1, y1, w, h])
  quad(hsl(office ? 210 : 26, office ? 6 : 32, 26 + r() * 10), [0, h, w, h, x1, y1, x0, y1])
  const back = g.createLinearGradient(0, y0, 0, y1)
  back.addColorStop(0, hsl(hue, s, l)); back.addColorStop(1, hsl(hue, s, l * 0.72))
  quad(back, [x0, y0, x1, y0, x1, y1, x0, y1])
  if (office) {
    for (let i = 0; i < 3; i++) quad('#fffdf2', [w * (0.3 + i * 0.16), h * 0.05, w * (0.38 + i * 0.16), h * 0.05, w * (0.4 + i * 0.12), h * 0.15, w * (0.35 + i * 0.12), h * 0.15])
    g.fillStyle = hsl(30, 14, 38); g.fillRect(x0 + w * 0.04, y1 - h * 0.2, w * 0.2, h * 0.2)
    g.fillStyle = hsl(210, 8, 30); g.fillRect(w * 0.36, h * 0.66, w * 0.42, h * 0.035); g.fillRect(w * 0.4, h * 0.69, w * 0.02, h * 0.16); g.fillRect(w * 0.73, h * 0.69, w * 0.02, h * 0.16)
    g.fillStyle = '#161a20'; g.fillRect(w * 0.44, h * 0.53, w * 0.13, h * 0.1); g.fillRect(w * 0.61, h * 0.54, w * 0.12, h * 0.09)
    g.fillStyle = '#8fb3d8'; g.fillRect(w * 0.45, h * 0.54, w * 0.11, h * 0.075)
  } else {
    // picture, lamp, shelf or sofa, plant
    g.fillStyle = hsl(r() * 360, 30, 34); g.fillRect(w * (0.3 + r() * 0.2), h * 0.32, w * 0.16, h * 0.13)
    g.fillStyle = hsl(r() * 360, 24, 30); g.fillRect(x0 + w * 0.02, h * 0.58, w * 0.34, h * 0.14); g.fillRect(x0 + w * 0.02, h * 0.52, w * 0.34, h * 0.07)
    if (r() < 0.6) { g.fillStyle = hsl(28, 30, 24); g.fillRect(w * 0.64, h * 0.34, w * 0.13, h * 0.4); for (let i = 0; i < 24; i++) { g.fillStyle = hsl(r() * 360, 38, 30 + r() * 30); g.fillRect(w * (0.65 + (i % 6) * 0.019), h * (0.36 + Math.floor(i / 6) * 0.095), w * 0.014, h * 0.075) } }
    const lx = w * (0.52 + r() * 0.08), glow = g.createRadialGradient(lx, h * 0.46, 0, lx, h * 0.46, h * 0.36)
    glow.addColorStop(0, 'rgba(255,226,160,.95)'); glow.addColorStop(0.18, 'rgba(255,205,130,.4)'); glow.addColorStop(1, 'rgba(255,190,110,0)')
    g.fillStyle = glow; g.fillRect(0, 0, w, h)
    g.fillStyle = '#fff0c8'; g.fillRect(lx - w * 0.035, h * 0.42, w * 0.07, h * 0.07)
  }
  // what hangs in the window itself
  const hang = Math.floor(r() * 4)
  if (hang === 0) { const d = h * (0.15 + r() * 0.5); g.fillStyle = hsl(40, 16, 74); g.fillRect(0, 0, w, d); g.fillStyle = 'rgba(0,0,0,.14)'; for (let y = 4; y < d; y += h / 40) g.fillRect(0, y, w, h / 130) }
  if (hang === 1) for (const side of [0, 1]) for (let i = 0; i < 9; i++) { g.fillStyle = hsl(hue, 22, 50 + 18 * Math.sin(i * 2.1)); const q = w * 0.024; g.fillRect(side ? w - (i + 1) * q : i * q, 0, q + 1, h) }
}
/** Inside of a shop, seen through its window: lamps in the ceiling, shelves with goods in few colours, a counter, people out of focus. */
function hall(g: G, w: number, h: number, r: () => number) {
  const top = h * 0.26, foot = h * 0.74, warm = 30 + r() * 14, wall = g.createLinearGradient(0, top, 0, foot)
  wall.addColorStop(0, hsl(warm, 26, 62)); wall.addColorStop(1, hsl(warm, 28, 34))
  g.fillStyle = wall; g.fillRect(0, 0, w, h)
  const lid = g.createLinearGradient(0, 0, 0, top)
  lid.addColorStop(0, hsl(warm, 12, 34)); lid.addColorStop(1, hsl(warm, 18, 58))
  g.fillStyle = lid; g.fillRect(0, 0, w, top)
  const base = g.createLinearGradient(0, foot, 0, h)
  base.addColorStop(0, hsl(26, 22, 34)); base.addColorStop(1, hsl(26, 20, 16))
  g.fillStyle = base; g.fillRect(0, foot, w, h)
  // shelves: groups of equal things, two or three quiet colours in one shop
  const hues = [warm - 12, r() * 360, r() * 360]
  for (let sx = w * 0.02; sx < w * 0.95; sx += w * 0.16) {
    if (r() < 0.2) { g.fillStyle = hsl(hues[1], 20, 26); g.fillRect(sx + w * 0.03, top + h * 0.08, w * 0.09, h * 0.2); continue }
    g.fillStyle = hsl(24, 30, 18); g.fillRect(sx, top + h * 0.03, w * 0.145, foot - top - h * 0.03)
    for (let k = 0; k < 5; k++) {
      const y = top + h * 0.045 + k * h * 0.088, c = g.createLinearGradient(0, y, 0, y + h * 0.075)
      c.addColorStop(0, hsl(warm, 40, 58)); c.addColorStop(1, hsl(warm, 30, 26))
      g.fillStyle = c; g.fillRect(sx + w * 0.004, y, w * 0.137, h * 0.076)
      for (let x = sx + w * 0.006; x < sx + w * 0.135; ) {
        const hue = hues[Math.floor(r() * 3)], q = w * (0.004 + r() * 0.007), t = h * (0.03 + r() * 0.035), n = 2 + Math.floor(r() * 5), s = 12 + r() * 30, l = 22 + r() * 38
        for (let i = 0; i < n && x < sx + w * 0.135; i++, x += q + 1) { g.fillStyle = hsl(hue, s, l + r() * 5); g.fillRect(x, y + h * 0.076 - t, q, t) }
        x += w * 0.003
      }
    }
  }
  for (let k = 0; k < 3; k++) for (let i = 0; i < 9; i++) {
    const s = 1 - k * 0.2, x = w / 2 + (i - 4) * w * 0.13 * s, y = h * (0.05 + 0.075 * k), q = h * 0.05 * s, c = g.createRadialGradient(x, y, 0, x, y, q)
    c.addColorStop(0, '#fffaf0'); c.addColorStop(0.22, '#ffeccb'); c.addColorStop(0.3, 'rgba(255,220,170,.35)'); c.addColorStop(1, 'rgba(255,210,150,0)')
    g.fillStyle = c; g.fillRect(x - q, y - q, 2 * q, 2 * q)
  }
  g.fillStyle = hsl(24, 26, 24); g.fillRect(w * 0.56, h * 0.62, w * 0.26, h * 0.2); g.fillStyle = hsl(30, 20, 52); g.fillRect(w * 0.555, h * 0.605, w * 0.27, h * 0.018)
  g.save()
  g.filter = `blur(${h / 170}px)`
  for (let i = 0; i < 7; i++) {
    const x = w * (0.05 + r() * 0.9), t = h * (0.45 + r() * 0.03), q = h * 0.05, coat = hsl(r() * 360, 12, 5 + r() * 9), side = (r() - 0.5) * q * 0.3
    g.fillStyle = coat
    g.beginPath(); g.moveTo(x - q * 0.3, t + q * 0.7); g.bezierCurveTo(x - q * 1.1, t + q * 0.9, x - q, t + q * 2.4, x - q * 0.85, t + q * 4); g.lineTo(x + q * 0.85, t + q * 4); g.bezierCurveTo(x + q, t + q * 2.4, x + q * 1.1, t + q * 0.9, x + q * 0.3, t + q * 0.7); g.fill()
    g.fillStyle = hsl(220, 14, 6)
    for (const e of [-1, 1]) g.fillRect(x + e * q * 0.38 - q * 0.3 + side, t + q * 3.8, q * 0.6, q * 4.2)
    g.fillStyle = hsl(24, 30, 18 + r() * 18); g.beginPath(); g.ellipse(x, t, q * 0.4, q * 0.52, 0, 0, 7); g.fill()
    g.fillStyle = hsl(24, 26, 9 + r() * 14); g.beginPath(); g.ellipse(x + side * 0.4, t - q * 0.18, q * 0.46, q * 0.44, 0, 0, 7); g.fill()
  }
  g.restore()
}
const cache = new Map<string, HTMLCanvasElement>()
const dice = (seed: number) => { let s = (seed * 2654435761) >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9), ((s ^ (s >>> 13)) >>> 0) / 4294967296) }
const once = (key: string, w: number, h: number, draw: (g: G, w: number, h: number) => void) => { let c = cache.get(key); if (!c) cache.set(key, (c = mk(w, h, draw))); return c }
const roomPic = (k: number) => once('room' + k, 192, 256, (g, w, h) => room(g, w, h, k, dice(k + 11)))
const hallPic = (k: number) => once('hall' + k, 1024, 512, (g, w, h) => hall(g, w, h, dice(k + 71)))
const words = (t: string, back: string, ink: string, w: number, h: number) => once(`sign${t}${back}${ink}${w}`, w, h, (g) => {
  g.fillStyle = back; g.fillRect(0, 0, w, h)
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'
  let px = h * 0.62
  do g.font = `700 ${(px *= 0.95)}px Georgia, serif`
  while (g.measureText(t).width > w * 0.9)
  g.fillText(t, w / 2, h * 0.53)
})
/** Mean colour of a picture, linear: a red screen throws red light. */
const means = new Map<HTMLCanvasElement, number[]>()
function mean(c: HTMLCanvasElement) {
  let m = means.get(c)
  if (m) return m
  const d = mk(24, 24, (g) => g.drawImage(c, 0, 0, 24, 24)).getContext('2d')!.getImageData(0, 0, 24, 24).data
  m = [0, 0, 0]
  for (let i = 0; i < d.length; i++) if (i % 4 < 3) m[i % 4] += (d[i] / 255) ** 2.2 / 576
  means.set(c, m)
  return m
}
/** A picture that is a lamp: the panel, and the light it throws on the street. */
function shine(b: Builder, pic: HTMLCanvasElement, rough: number, gain: number, x: number, y: number, z: number, w: number, h: number) {
  b.panel({ ...print(pic, rough, gain, LAMP), nee: true }, x, y, z, w, h)
  b.light([x, y, z + 0.03], [w / 2, 0, 0], [0, h / 2, 0], [0, 0, 1], mean(pic).map((v) => v * gain), LAMP)
}
const css = (c: number) => '#' + c.toString(16).padStart(6, '0')
const shade = (c: number, k: number) => [16, 8, 0].reduce((o, s) => o | (Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * k))) << s), 0)

/**
 * A whole building front. It stands with its foot at y = 0 and looks to +z; its middle is at x. Turn it with ry, like every object:
 * facade(b, -14, -40, Math.PI / 2, { w: 24, h: 60, style: 'glass', shop: { sign: 'GREENGAGE' }, boards: [{ x: 0, y: 12, w: 10, h: 16, art: 'perfume' }] })
 */
export function facade(b: Builder, x: number, z: number, ry: number, o: Front) {
  const r = dice(o.seed ?? Math.round(Math.abs(x * 7 + z * 13)) + 3), style = o.style ?? 'brick', glassy = style === 'glass',
    colour = o.colour ?? { brick: 0x8a4a38, glass: 0x2e3a44, stone: 0xb9ab92, concrete: 0x9a968c }[style],
    trimC = o.trim ?? { brick: 0xc9bea6, glass: 0x55606a, stone: 0xcabfa8, concrete: 0x3c4144 }[style],
    tone = () => 0.92 + r() * 0.16,
    wall = (k = 1): Surf => (o.scan ? scan(o.scan, { tint: shade(colour, k), scale: o.scale ?? 1 }) : S(colour, glassy ? 0.35 : 0.88)),
    trim = S(trimC, glassy ? 0.35 : 0.7, glassy ? 0.6 : 0), dark = S(0x23272a, 0.45, 0.5), pane = S(0x8fa6b0, 0.04, 0, { kind: 'glass', opacity: glassy ? 0.3 : 0.16 }),
    shopH = o.shop ? (o.shop.h ?? 4.6) : 0, H = shopH + o.h, D = o.depth ?? 12,
    storey = o.storey ?? (glassy ? 3.7 : 3.4), bay = o.bay ?? { brick: 2.6, glass: 1.6, stone: 3.0, concrete: 3.2 }[style],
    floors = Math.max(1, Math.round(o.h / storey)), cols = Math.max(1, Math.round(o.w / bay)), sh = o.h / floors, cw = o.w / cols,
    ww = cw * { brick: 0.46, glass: 0.95, stone: 0.62, concrete: 0.92 }[style], wh = sh * { brick: 0.56, glass: 0.9, stone: 0.7, concrete: 0.5 }[style],
    foot = (sh - wh) * (glassy ? 0.9 : 0.55), deep = glassy ? 0.06 : 0.22, lit = o.lit ?? 0.45, glow = o.glow ?? 0.9, dirt = o.dirt ?? 0.5
  b.at(x, 0, z, ry, () => {
    // the closed body behind the front, so that nobody looks through the building
    const back = 1.3
    b.span(wall(0.94), -o.w / 2, o.w / 2, 0, H, -D, -back, 0)
    for (const s of [-1, 1]) b.span(wall(tone()), s < 0 ? -o.w / 2 : o.w / 2 - 0.3, s < 0 ? -o.w / 2 + 0.3 : o.w / 2, 0, H, -back, -deep, 0)
    // piers and the bands between the storeys leave real openings
    const pier = (cw - ww) / 2
    if (pier > 0.02) for (let i = 0; i <= cols; i++) { const c = -o.w / 2 + i * cw, a = i === 0 ? c : c - pier, e = i === cols ? c : c + pier; b.span(wall(tone()), a, e, shopH, H, -deep - 0.1, style === 'stone' ? 0.1 : 0, 0) }
    for (let f = 0; f <= floors; f++) { const y0 = f === 0 ? shopH : shopH + (f - 1) * sh + foot + wh, y1 = f === floors ? H : shopH + f * sh + foot; if (y1 - y0 > 0.01) b.span(wall(tone()), -o.w / 2, o.w / 2, y0, y1, -deep - 0.1, -0.004, 0) }
    // windows: frame and glass once, repeated; rooms behind them, no two neighbours alike
    const spots: { x: number; y: number; z: number }[] = []
    let last = -1
    for (let f = 0; f < floors; f++) {
      const night = r() < 0.16 // a dark storey
      for (let i = 0; i < cols; i++) {
        const cx = -o.w / 2 + (i + 0.5) * cw, cy = shopH + f * sh + foot
        spots.push({ x: cx, y: cy, z: -deep })
        let k = Math.floor(r() * 12)
        if (glassy || style === 'concrete') k = k - (k % 3) // offices
        if (k === last) k = (k + 3) % 12
        last = k
        const on = !night && r() < lit, pic = roomPic(k)
        b.panel(on ? print(pic, 0.8, glow * (0.6 + r() * 0.7), LAMP) : { ...print(pic, 0.8), color: 0x40464e }, cx, cy + wh / 2, -deep - (glassy ? 0.5 : 0.75), ww * 1.25, wh * 1.2)
      }
    }
    b.many('window ' + style, spots, (q) => {
      const t = glassy ? 0.035 : 0.05, mid = style === 'brick' ? [0.5] : []
      box(q, trim, -ww / 2 + t / 2, 0, 0, t, wh, 0.08, 0.004)
      box(q, trim, ww / 2 - t / 2, 0, 0, t, wh, 0.08, 0.004)
      box(q, trim, 0, 0, 0, ww, t, 0.08, 0.004)
      box(q, trim, 0, wh - t, 0, ww, t, 0.08, 0.004)
      for (const m of mid) box(q, trim, 0, wh * m - 0.025, 0.012, ww, 0.05, 0.07, 0.004)
      if (style === 'stone' || style === 'concrete') for (const s of style === 'stone' ? [0] : [-ww / 6, ww / 6]) box(q, trim, s, 0, 0, 0.045, wh, 0.07, 0.004)
      q.panel(pane, 0, wh / 2, -0.012, ww - t, wh - t)
      if (style === 'brick' || style === 'stone') {
        box(q, S(trimC, 0.8), 0, -0.1, deep + 0.02, ww + 0.22, 0.1, deep * 0.9, 0.008) // sill
        box(q, S(trimC, 0.8), 0, wh, deep - 0.02, ww + 0.2, 0.2, 0.1, 0.008) // lintel
      }
    })
    // rain leaves dark runs below the sills
    if (dirt > 0 && !glassy) for (const s of spots) if (r() < dirt * 0.5) wear(b, 'streak', s.x + (r() - 0.5) * ww * 0.8, s.y - 0.1 - foot * 0.45, style === 'stone' ? 0.003 : 0.002, 0.25 + r() * 0.4, foot * 0.85, { strength: 0.2 + (dirt * 0.4 * Math.ceil(r() * 3)) / 3 }) // three strengths, so that they are drawn together
    if (dirt > 0 && !o.shop) wear(b, 'stain', 0, 0.35, 0.004, o.w, 0.7, { strength: 0.3 + dirt * 0.3 })
    // top
    if (glassy) b.span(trim, -o.w / 2 - 0.05, o.w / 2 + 0.05, H - 0.1, H + 0.9, -0.3, 0.06, 0.01)
    else {
      b.span(S(trimC, 0.8), -o.w / 2 - 0.12, o.w / 2 + 0.12, H - 0.7, H - 0.45, -0.2, 0.16, 0.012)
      b.span(S(trimC, 0.8), -o.w / 2 - 0.35, o.w / 2 + 0.35, H - 0.12, H + 0.14, -0.2, 0.5, 0.02)
      const n = Math.max(2, Math.round(o.w / 0.8))
      b.many('cornice block', Array.from({ length: n }, (_, i) => ({ x: -o.w / 2 + ((i + 0.5) * o.w) / n, y: H - 0.42, z: 0.18 })), (q) => box(q, S(trimC, 0.8), 0, 0, 0, 0.16, 0.3, 0.34, 0.01))
      b.span(wall(0.96), -o.w / 2, o.w / 2, H, H + 0.8, -0.35, -0.05, 0)
      if (floors > 3) b.span(S(trimC, 0.8), -o.w / 2 - 0.06, o.w / 2 + 0.06, shopH + sh * 2 - 0.12, shopH + sh * 2 + 0.06, -0.1, style === 'stone' ? 0.2 : 0.1, 0.01)
      // what collects on walls: air conditioners, a rain pipe
      const ac = spots.filter(() => r() < 0.07)
      if (style === 'brick' && ac.length) b.many('air conditioner', ac.map((s) => ({ x: s.x, y: s.y + 0.02, z: 0.1 })), (q) => { box(q, S(0xb7b3a4, 0.6), 0, 0, 0, 0.62, 0.42, 0.55, 0.02); for (let i = 0; i < 7; i++) box(q, S(0x6f6d66, 0.6), 0, 0.06 + i * 0.047, 0.276, 0.54, 0.014, 0.01, 0) })
      if (style !== 'concrete') { const px = -o.w / 2 + 0.12; b.rod(S(0x5c625f, 0.6), [px, shopH, 0.12], [px, H - 0.5, 0.12], 0.055, 8); for (let y = shopH + 1; y < H - 1; y += 3) box(b, dark, px, y, 0.07, 0.16, 0.05, 0.14, 0.004) }
    }
    if (o.shop) shop(b, o, shopH, r)
    for (const q of o.boards ?? []) board(b, q)
  })
}
function shop(b: Builder, o: Front, h: number, r: () => number) {
  const s = o.shop!, c = s.colour ?? [0x1f3a2f, 0x232528, 0x5a1f22, 0x20304a][Math.floor(r() * 4)], frame = S(c, 0.4), sign = Math.min(1.1, h * 0.24), glass = S(0xa9bcc0, 0.04, 0, { kind: 'glass', opacity: 0.1 }),
    n = Math.max(1, Math.round(o.w / 3.2)), pw = o.w / n, doors = new Set(Array.from({ length: s.doors ?? Math.max(1, Math.round(o.w / 14)) }, (_, i, a = s.doors ?? Math.max(1, Math.round(o.w / 14))) => Math.floor(((i + 0.5) * n) / a))), top = h - sign - 0.15
  const back = hallPic(Math.floor(r() * 5)), parts = Math.max(1, Math.round(o.w / 8))
  for (let i = 0; i < parts; i++) shine(b, back, 0.8, s.glow ?? 1.4, -o.w / 2 + ((i + 0.5) * o.w) / parts, h / 2, -1.28, o.w / parts, h)
  b.span(S(0x6d675d, 0.6), -o.w / 2, o.w / 2, 0.0, 0.04, -1.28, 0, 0)
  // lamps above the goods, and the light of the sign lamps on sign and wall
  b.light([0, top - 0.1, -0.6], [o.w / 2 - 0.2, 0, 0], [0, 0, 0.12], [0, -1, 0], [9, 7.4, 5.2], LAMP)
  b.light([0, h + 0.12, 0.62], [o.w / 2, 0, 0], [0, 0.05, -0.05], [0, -0.707, -0.707], [7, 5.4, 3.4], LAMP)
  for (let i = 0; i <= n; i++) box(b, frame, -o.w / 2 + i * pw + (i === 0 ? 0.09 : i === n ? -0.09 : 0), 0, -0.06, 0.18, top, 0.2, 0.01)
  b.span(frame, -o.w / 2, o.w / 2, top - 0.02, top + 0.14, -0.2, 0.08, 0.01)
  for (let i = 0; i < n; i++) {
    const m = -o.w / 2 + (i + 0.5) * pw
    if (doors.has(i)) {
      for (const k of [-1, 1]) {
        const dx = m + (k * (pw - 0.18)) / 4, dw = (pw - 0.18) / 2 - 0.02
        for (const e of [-1, 1]) box(b, frame, dx + e * (dw / 2 - 0.04), 0.02, -0.12, 0.08, 2.3, 0.05, 0.004)
        box(b, frame, dx, 0.02, -0.12, dw, 0.22, 0.05, 0.004)
        box(b, frame, dx, 2.24, -0.12, dw, 0.08, 0.05, 0.004)
        b.panel(glass, dx, 1.26, -0.12, dw - 0.16, 2.0)
        b.rod(S(0xb9b6ac, 0.3, 0.85), [m + k * 0.09, 0.85, -0.05], [m + k * 0.09, 1.35, -0.05], 0.014, 8)
      }
      b.panel(glass, m, (2.36 + top) / 2, -0.12, pw - 0.18, top - 2.36)
    } else {
      box(b, frame, m, 0, -0.08, pw - 0.18, 0.5, 0.14, 0.01) // stall riser
      b.panel(glass, m, (0.5 + top) / 2, -0.1, pw - 0.18, top - 0.5)
      box(b, S(0x4a4038, 0.7), m, 0.44, -0.5, pw - 0.2, 0.05, 0.75, 0.004)
      for (let k = 0; k < 5; k++) { const gw = 0.18 + r() * 0.3; box(b, S([0x8c2f2a, 0xd0c3a0, 0x2f4f66, 0x6d7a45, 0xc58a35, 0x3a3a3e][Math.floor(r() * 6)], 0.6), m + ((k - 2) * (pw - 0.7)) / 5, 0.49, -0.45 - r() * 0.2, gw, 0.2 + r() * 0.7, gw * 0.8, 0.012) }
    }
  }
  b.span(frame, -o.w / 2, o.w / 2, h - sign - 0.02, h - 0.03, -0.1, 0.14, 0.01)
  if (s.sign) {
    const pic = /^[a-z0-9_-]+$/.test(s.sign) ? art(s.sign) : words(s.sign, css(c), s.ink ?? '#f3ead2', 1536, 160), w = Math.min(o.w * 0.92, /^[a-z0-9_-]+$/.test(s.sign) ? sign * 0.9 * 2.75 : o.w * 0.92)
    b.panel(print(pic, 0.5, s.glow ? s.glow * 0.8 : 0.8, LAMP), 0, h - sign / 2 - 0.02, 0.146, w, Math.min(sign * 0.9, w / (1536 / 160)) || sign * 0.9)
  }
  const lamps = Math.max(2, Math.round(o.w / 2.5))
  b.many('sign lamp', Array.from({ length: lamps }, (_, i) => ({ x: -o.w / 2 + ((i + 0.5) * o.w) / lamps, y: h, z: 0.1 })), (q) => { q.tube(S(0x202425, 0.4, 0.6), [[0, 0, 0], [0, 0.22, 0.1], [0, 0.26, 0.36], [0, 0.14, 0.46]], 0.014, 14, 6); q.rod(S(0x202425, 0.4, 0.6), [0, 0.14, 0.46], [0, 0.04, 0.44], 0.03, 12, 0.1); q.disc(S(0xffe2b0, 0.5, 0, { gain: 2.9, fixture: LAMP }), 0, 0.045, 0.44, 0.085, 0, Math.PI / 2, 14) })
  if (s.awning) {
    const stripes = 2 * Math.round(o.w / 0.5), sw = o.w / stripes, d = 1.2
    for (let i = 0; i < stripes; i++) { const cs = S(i % 2 ? 0xd9d2c0 : s.awning, 0.9), ax = -o.w / 2 + (i + 0.5) * sw; b.at(ax, top + 0.05, 0.1, 0, () => { box(b, cs, 0, -0.02, d / 2, sw, 0.02, d + 0.15, 0) }, 0.5); box(b, cs, ax, top - 0.78, 0.1 + d * 0.92, sw, 0.22, 0.015, 0) }
  }
  wear(b, 'scuff', 0, 0.12, 0.05, o.w, 0.24, { strength: 0.4 })
}
/** One billboard or screen: picture, frame, steel behind it, lamps in front. Foot at y, looks to +z. */
function board(b: Builder, q: NonNullable<Front['boards']>[number]) {
  const steel = S(0x2a2e31, 0.5, 0.6), pic = art(q.art), t = Math.max(0.08, Math.min(q.w, q.h) * 0.015),
    face = (w: number) => {
      shine(b, pic, 0.35, q.glow ?? 1.8, 0, q.h / 2, 0.012, w, q.h)
      box(b, steel, 0, -t, -0.06, w + 2 * t, t, 0.2, 0.01)
      box(b, steel, 0, q.h, -0.06, w + 2 * t, t, 0.2, 0.01)
      for (const s of [-1, 1]) box(b, steel, s * (w / 2 + t / 2), 0, -0.06, t, q.h, 0.2, 0.01)
    }
  if (q.blade) {
    for (const s of [1, -1]) b.at(q.x + s * 0.16, q.y, 0.45 + q.w / 2, (s * Math.PI) / 2, () => face(q.w))
    for (const y of [q.h * 0.15, q.h * 0.85]) box(b, steel, q.x, q.y + y, 0.22, 0.12, 0.12, 0.5, 0.004)
    return
  }
  b.at(q.x, q.y, 0.55, 0, () => {
    box(b, steel, 0, 0, -0.1, q.w, q.h, 0.12, 0)
    face(q.w)
    for (let i = 0, n = Math.max(2, Math.round(q.w / 3)); i < n; i++) for (const y of [q.h * 0.12, q.h * 0.88]) box(b, steel, -q.w / 2 + ((i + 0.5) * q.w) / n, y, -0.36, 0.09, 0.09, 0.44, 0)
    if (q.lamps) {
      const n = Math.max(2, Math.round(q.w / 1.8))
      b.many('billboard lamp', Array.from({ length: n }, (_, i) => ({ x: -q.w / 2 + ((i + 0.5) * q.w) / n, y: -0.25, z: 0 })), (k) => { k.rod(steel, [0, 0, 0], [0, -0.1, 1.1], 0.03, 6); box(k, steel, 0, -0.16, 1.12, 0.34, 0.16, 0.2, 0.01); k.panel(S(0xfff0d0, 0.5, 0, { gain: 2.9, fixture: LAMP }), 0, 0.005, 1.1, 0.28, 0.14, 0, -Math.PI / 2) })
    }
  })
}
