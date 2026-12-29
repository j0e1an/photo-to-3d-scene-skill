// Drawing tools shared by src/prints.ts and stock.ts. Photographs named in config PHOTOS are loaded from public/photo/<name>.jpg.
import { loadAssets } from './models'
import jp500 from '@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-500-normal.woff2?url'
import jp700 from '@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-700-normal.woff2?url'
import la500 from '@fontsource/noto-sans-jp/files/noto-sans-jp-latin-500-normal.woff2?url'
import la700 from '@fontsource/noto-sans-jp/files/noto-sans-jp-latin-700-normal.woff2?url'
import boku from '@fontsource/yuji-boku/files/yuji-boku-japanese-400-normal.woff2?url'
import { rng } from './state'
import { PHOTOS } from '../config'

export type G = CanvasRenderingContext2D
export type Canvas = HTMLCanvasElement
const photo: Record<string, HTMLImageElement> = {}
const F = (px: number, w = 700) => `${w} ${px}px Lat, Jp, sans-serif`
export const INK = '#1d2124',
  ACCENT = '#3f6a6e',
  PAPER = '#e9e8e2'

export async function loadPrintAssets() {
  const face = (fam: string, url: string, weight: string) =>
    new FontFace(fam, `url(${url})`, { weight }).load().then((f) => {
      document.fonts.add(f)
    })
  await Promise.all([
    loadAssets(),
    face('Jp', jp500, '500'),
    face('Jp', jp700, '700'),
    face('Lat', la500, '500'),
    face('Lat', la700, '700'),
    face('Boku', boku, '400'),
    ...PHOTOS.map(
      (k) =>
        new Promise<void>((ok, no) => {
          const i = new Image()
          i.onload = () => {
            photo[k] = i
            ok()
          }
          i.onerror = () => no(new Error('photo ' + k))
          i.src = `${import.meta.env.BASE_URL}photo/${k}.jpg`
        }),
    ),
  ])
}

export function mk(w: number, h: number, draw: (g: G, w: number, h: number) => void): Canvas {
  const c = document.createElement('canvas')
  c.width = Math.round(w)
  c.height = Math.round(h)
  const g = c.getContext('2d')!
  g.textBaseline = 'middle'
  draw(g, c.width, c.height)
  return c
}
export function text(
  g: G,
  s: string,
  x: number,
  y: number,
  px: number,
  color = INK,
  weight = 700,
  align: CanvasTextAlign = 'left',
  maxW?: number,
) {
  g.font = F(px, weight)
  g.fillStyle = color
  g.textAlign = align
  g.fillText(s, x, y, maxW)
}
export const fill = (g: G, c: string | CanvasGradient, x: number, y: number, w: number, h: number) => {
  g.fillStyle = c
  g.fillRect(x, y, w, h)
}
export function rr(g: G, c: string, x: number, y: number, w: number, h: number, r: number) {
  g.fillStyle = c
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fill()
}
export function cover(g: G, k: string, x: number, y: number, w: number, h: number, fx = 0.5, fy = 0.5) {
  const i = photo[k],
    s = Math.max(w / i.width, h / i.height),
    sw = w / s,
    sh = h / s
  g.drawImage(i, (i.width - sw) * fx, (i.height - sh) * fy, sw, sh, x, y, w, h)
}

/** Paper fibre and a soft sheen: no print is ever a perfectly flat colour. */
export function paper(g: G, w: number, h: number, seed = 1, amount = 1) {
  const r = rng(seed)
  for (let i = 0; i < w * h * 0.0022; i++) {
    g.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${0.05 * amount})` : `rgba(30,24,14,${0.045 * amount})`
    g.lineWidth = 0.6
    const x = r() * w,
      y = r() * h,
      a = r() * 6.28,
      l = 2 + r() * 7
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
  const s = g.createLinearGradient(0, 0, w, h)
  s.addColorStop(0, `rgba(255,255,255,${0.06 * amount})`)
  s.addColorStop(0.45, 'rgba(255,255,255,0)')
  s.addColorStop(1, `rgba(20,18,30,${0.09 * amount})`)
  fill(g, s, 0, 0, w, h)
}
/** Drips, oil specks, hand marks and scratches for painted cabinets and doors. */
export function weather(g: G, w: number, h: number, variant: number, amount = 1) {
  const r = rng(7001 + variant * 97)
  const foot = g.createLinearGradient(0, h * 0.72, 0, h)
  foot.addColorStop(0, 'rgba(58,48,36,0)')
  foot.addColorStop(1, `rgba(58,48,36,${0.3 * amount})`)
  fill(g, foot, 0, h * 0.72, w, h * 0.28)
  for (let i = 0; i < 16; i++) {
    const x = r() * w,
      y = r() * h * 0.45,
      l = h * (0.06 + r() * 0.35),
      d = g.createLinearGradient(0, y, 0, y + l)
    d.addColorStop(0, `rgba(70,56,38,${(0.05 + r() * 0.1) * amount})`)
    d.addColorStop(1, 'rgba(70,56,38,0)')
    fill(g, d, x, y, 1 + r() * 3.5, l)
  }
  for (let i = 0; i < 230; i++) {
    g.fillStyle = `rgba(34,28,22,${r() * 0.22 * amount})`
    g.beginPath()
    g.arc(r() * w, h * (1 - r() * r()), 0.4 + r() * 1.7, 0, 7)
    g.fill()
  }
  for (let i = 0; i < 34; i++) {
    g.strokeStyle = r() > 0.45 ? `rgba(255,255,255,${0.2 * r() * amount})` : `rgba(26,24,22,${0.24 * r() * amount})`
    g.lineWidth = 0.5 + r() * 0.8
    const x = r() * w,
      y = h * (0.3 + r() * 0.7),
      a = (r() - 0.5) * 1.1
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * w * r() * 0.3, y + Math.sin(a) * w * r() * 0.3)
    g.stroke()
  }
  for (let i = 0; i < 5; i++) {
    const x = r() * w,
      y = h * (0.3 + r() * 0.4),
      q = w * (0.06 + r() * 0.14),
      s = g.createRadialGradient(x, y, 0, x, y, q)
    s.addColorStop(0, `rgba(74,60,44,${0.09 * amount})`)
    s.addColorStop(1, 'rgba(74,60,44,0)')
    fill(g, s, x - q, y - q, q * 2, q * 2)
  }
}
export function arrow(g: G, x: number, y: number, s: number, rot: number, col = INK) {
  g.save()
  g.translate(x, y)
  g.rotate(rot)
  g.strokeStyle = col
  g.lineWidth = s * 0.17
  g.lineJoin = 'miter'
  g.beginPath()
  g.moveTo(-s * 0.48, 0)
  g.lineTo(s * 0.4, 0)
  g.moveTo(s * 0.02, -s * 0.42)
  g.lineTo(s * 0.44, 0)
  g.lineTo(s * 0.02, s * 0.42)
  g.stroke()
  g.restore()
}

export function brushed() {
  const make = (lo: number, hi: number) =>
    mk(512, 512, (g, w, h) => {
      const r = rng(88)
      fill(g, `rgb(${hi - 14},${hi - 13},${hi - 12})`, 0, 0, w, h)
      for (let i = 0; i < 5200; i++) {
        const v = Math.floor(lo + r() * (hi - lo))
        g.fillStyle = `rgba(${v},${v},${v},0.22)`
        g.fillRect(r() * w - 100, r() * h, 60 + r() * 420, 0.5 + r() * 0.9)
      }
    })
  return { map: make(150, 214), bump: make(40, 220) }
}
