// Everything printed, painted or lit from behind: signage, posters, boards, stickers, weathering.
import jp500 from '@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-500-normal.woff2?url'
import jp700 from '@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-700-normal.woff2?url'
import la500 from '@fontsource/noto-sans-jp/files/noto-sans-jp-latin-500-normal.woff2?url'
import la700 from '@fontsource/noto-sans-jp/files/noto-sans-jp-latin-700-normal.woff2?url'
import { rng } from './config'

type G = CanvasRenderingContext2D
export type Canvas = HTMLCanvasElement
const PHOTOS = ['fuji', 'ramen', 'temple', 'city', 'shinjuku', 'whisky', 'takao'] as const
const photo: Record<string, HTMLImageElement> = {}
const F = (px: number, w = 700) => `${w} ${px}px Lat, Jp, sans-serif`
export const INK = '#1d2124',
  CRIMSON = '#c23a2c',
  PAPER = '#e9e8e2'

export async function loadPrintAssets() {
  const face = (fam: string, url: string, weight: string) =>
    new FontFace(fam, `url(${url})`, { weight }).load().then((f) => {
      document.fonts.add(f)
    })
  await Promise.all([
    face('Jp', jp500, '500'),
    face('Jp', jp700, '700'),
    face('Lat', la500, '500'),
    face('Lat', la700, '700'),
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
function text(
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
const fill = (g: G, c: string | CanvasGradient, x: number, y: number, w: number, h: number) => {
  g.fillStyle = c
  g.fillRect(x, y, w, h)
}
function rr(g: G, c: string, x: number, y: number, w: number, h: number, r: number) {
  g.fillStyle = c
  g.beginPath()
  g.roundRect(x, y, w, h, r)
  g.fill()
}
function cover(g: G, k: string, x: number, y: number, w: number, h: number, fx = 0.5, fy = 0.5) {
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
/** Station number: line-colour ring with the letter above the numerals. */
function ring(g: G, x: number, y: number, r: number, num: string, letter = 'M', col = CRIMSON) {
  g.fillStyle = '#f0efea'
  g.beginPath()
  g.arc(x, y, r, 0, 7)
  g.fill()
  g.strokeStyle = col
  g.lineWidth = r * 0.24
  g.beginPath()
  g.arc(x, y, r * 0.88, 0, 7)
  g.stroke()
  text(g, letter, x, y - r * 0.32, r * 0.66, INK, 700, 'center')
  text(g, num, x, y + r * 0.32, r * 0.76, INK, 700, 'center')
}
function arrow(g: G, x: number, y: number, s: number, rot: number, col = INK) {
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

export const nameBoard = (flip: boolean) =>
  mk(1300, 410, (g, w, h) => {
    fill(g, PAPER, 0, 0, w, h)
    fill(g, CRIMSON, 0, h * 0.735, w, h * 0.265)
    ring(g, 165, 150, 92, '09')
    text(g, '新宿三丁目', 300, 118, 118, INK, 700)
    text(g, 'Shinjuku-sanchome', 304, 222, 52, INK, 500)
    text(g, 'しんじゅくさんちょうめ', w - 40, 44, 27, '#4d5254', 500, 'right')
    const l = flip ? ['新宿御苑前', 'Shinjuku-gyoemmae', '10'] : ['新宿', 'Shinjuku', '08'],
      r = flip ? ['新宿', 'Shinjuku', '08'] : ['新宿御苑前', 'Shinjuku-gyoemmae', '10']
    const y = h * 0.868
    arrow(g, 40, y, 42, Math.PI, '#f0ece6')
    ring(g, 108, y, 34, l[2])
    text(g, l[0], 156, y - 13, 36, '#f3efe9')
    text(g, l[1], 157, y + 25, 21, '#f3efe9', 500)
    arrow(g, w - 40, y, 42, 0, '#f0ece6')
    ring(g, w - 108, y, 34, r[2])
    text(g, r[0], w - 156, y - 13, 36, '#f3efe9', 700, 'right')
    text(g, r[1], w - 157, y + 25, 21, '#f3efe9', 500, 'right')
    paper(g, w, h, 11, 0.6)
  })
export const wallName = () =>
  mk(900, 250, (g, w, h) => {
    fill(g, PAPER, 0, 0, w, h)
    fill(g, CRIMSON, 0, h - 30, w, 30)
    ring(g, 110, 108, 72, '09')
    text(g, '新宿三丁目', 212, 84, 88)
    text(g, 'Shinjuku-sanchome', 215, 166, 42, INK, 500)
    paper(g, w, h, 12, 0.7)
  })
export const platformSign = (n: 1 | 2, right: boolean) =>
  mk(1200, 250, (g, w, h) => {
    fill(g, PAPER, 0, 0, w, h)
    fill(g, CRIMSON, 0, 0, w, 16)
    const x0 = right ? w - 210 : 0
    fill(g, '#23282b', x0, 16, 210, h - 16)
    text(g, String(n), x0 + 105, 136, 176, '#efeee8', 700, 'center')
    const x = right ? 40 : 250
    ring(g, x + 48, 78, 42, '09')
    text(g, '丸ノ内線', x + 106, 62, 48)
    text(g, 'Marunouchi Line', x + 108, 104, 25, INK, 500)
    text(g, n === 1 ? '新宿・荻窪・方南町 方面' : '銀座・東京・池袋 方面', x, 168, 58)
    text(g, n === 1 ? 'for Shinjuku, Ogikubo & Honancho' : 'for Ginza, Tokyo & Ikebukuro', x + 2, 219, 30, INK, 500)
    paper(g, w, h, 13 + n, 0.6)
  })
export const exitSign = (dir: 'up' | 'left' | 'right') =>
  mk(1300, 270, (g, w, h) => {
    fill(g, '#dfb021', 0, 0, w, h)
    rr(g, '#23272a', 26, 30, 210, 210, 18)
    arrow(g, 131, 135, 150, dir === 'up' ? -Math.PI / 2 : dir === 'left' ? Math.PI : 0, '#e6b72c')
    text(g, '出口・改札', 275, 100, 104)
    text(g, 'Exit / Ticket gates  B1F', 280, 204, 42, INK, 500)
    fill(g, '#5d4c14', 848, 34, 3, 202)
    text(g, 'のりかえ  Transfer', 880, 58, 32, INK, 500)
    ring(g, 912, 128, 34, '13', 'F', '#8d6a43')
    text(g, '副都心線', 962, 118, 42)
    text(g, 'Fukutoshin Line', 963, 154, 22, INK, 500)
    ring(g, 912, 215, 34, '02', 'S', '#7f9e3a')
    text(g, '都営新宿線', 962, 205, 42)
    text(g, 'Toei Shinjuku Line', 963, 241, 22, INK, 500)
    paper(g, w, h, 17, 0.5)
  })
export const ledBoard = (n: 1 | 2, late = false) =>
  mk(1300, 330, (g, w, h) => {
    fill(g, '#0d0f10', 0, 0, w, h)
    fill(g, '#1a1d1f', 0, 0, w, 62)
    fill(g, CRIMSON, 0, 60, w, 5)
    rr(g, '#dddcd5', 14, 8, 46, 46, 5)
    text(g, String(n), 37, 32, 42, '#16191a', 700, 'center')
    text(g, n === 1 ? '荻窪・方南町方面' : '池袋方面', 80, 32, 36, '#dad9d3', 500)
    text(g, n === 1 ? 'for Ogikubo / Honancho' : 'for Ikebukuro', n === 1 ? 400 : 260, 34, 25, '#a9aaa6', 500)
    const row = (y: number, k: string, kc: string, t: string, d: string, note: string) => {
      text(g, k, 40, y, 54, kc, 500)
      text(g, t, 235, y, 62, '#e39a35', 500)
      text(g, d, 470, y, 62, '#e39a35', 500)
      text(g, note, w - 34, y, 42, '#58b06a', 500, 'right')
    }
    if (n === 1) {
      row(124, '各停', '#58b06a', late ? '00:41' : '21:44', '荻　窪', '6両')
      row(214, '各停', '#58b06a', late ? '00:52' : '21:49', '方南町', '6両')
    } else {
      row(124, '各停', '#58b06a', late ? '00:40' : '21:43', '池　袋', '6両')
      row(214, '各停', '#58b06a', late ? '00:49' : '21:48', '茗荷谷', '6両')
    }
    text(g, '駆け込み乗車は危険ですのでおやめください。', 40, 292, 36, '#cf5a37', 500)
    g.fillStyle = 'rgba(6,7,8,0.42)'
    for (let x = 0; x < w; x += 5) g.fillRect(x, 70, 1.4, h - 70)
    for (let y = 70; y < h; y += 5) g.fillRect(0, y, w, 1.4)
  })
export const greenExit = () =>
  mk(560, 200, (g, w, h) => {
    fill(g, '#1d8a53', 0, 0, w, h)
    fill(g, '#e4efe6', 20, 20, 150, 160)
    // running figure through a doorway
    g.strokeStyle = '#1d8a53'
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.fillStyle = '#1d8a53'
    g.beginPath()
    g.arc(112, 52, 13, 0, 7)
    g.fill()
    g.lineWidth = 17
    g.beginPath()
    g.moveTo(102, 78)
    g.lineTo(88, 114)
    g.lineTo(112, 134)
    g.lineTo(104, 164)
    g.stroke()
    g.beginPath()
    g.moveTo(86, 114)
    g.lineTo(66, 138)
    g.lineTo(40, 136)
    g.stroke()
    g.lineWidth = 10
    g.beginPath()
    g.moveTo(104, 78)
    g.lineTo(130, 94)
    g.lineTo(146, 82)
    g.stroke()
    g.beginPath()
    g.moveTo(98, 76)
    g.lineTo(72, 78)
    g.lineTo(60, 98)
    g.stroke()
    text(g, '非常口', 198, 84, 104, '#e4efe6')
    text(g, 'EMERGENCY EXIT', 202, 160, 34, '#e4efe6', 500)
  })
export const clockFace = (h24: number, m: number) =>
  mk(512, 512, (g) => {
    fill(g, '#e6e6e0', 0, 0, 512, 512)
    g.translate(256, 256)
    for (let i = 0; i < 60; i++) {
      g.save()
      g.rotate((i * Math.PI) / 30)
      fill(g, INK, -(i % 5 ? 2 : 6), -238, i % 5 ? 4 : 12, i % 5 ? 14 : 38)
      g.restore()
    }
    const hand = (a: number, l: number, w: number, c: string, back = 38) => {
      g.save()
      g.rotate(a)
      fill(g, c, -w / 2, -l, w, l + back)
      g.restore()
    }
    hand((((h24 % 12) + m / 60) * Math.PI) / 6, 130, 18, INK)
    hand((m * Math.PI) / 30, 204, 12, INK)
    hand(0.9, 212, 4, CRIMSON, 52)
    g.fillStyle = INK
    g.beginPath()
    g.arc(0, 0, 13, 0, 7)
    g.fill()
  })

// ---------------------------------------------------------------- posters
function vignette(g: G, w: number, h: number, dark = 0.55) {
  const v = g.createRadialGradient(w / 2, h * 0.45, h * 0.2, w / 2, h / 2, Math.max(w, h) * 0.72)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, `rgba(8,8,14,${dark})`)
  fill(g, v, 0, 0, w, h)
}
function vertical(g: G, s: string, x: number, y: number, px: number, c: string, w = 700, gap = 1.08) {
  ;[...s].forEach((ch, i) => text(g, ch, x, y + i * px * gap, px, c, w, 'center'))
}
export const posters = {
  fuji: () =>
    mk(1200, 700, (g, w, h) => {
      cover(g, 'fuji', 0, 0, w, h, 0.5, 0.4)
      vignette(g, w, h, 0.45)
      text(g, '週末、富士へ。', 60, 104, 92, '#f2efe6')
      text(g, 'Two hours from the city, a different sky.', 64, 178, 31, '#f2efe6', 500)
      fill(g, 'rgba(24,44,66,0.86)', 0, h - 92, w, 92)
      text(g, '箱根・芦ノ湖フリーきっぷ', 60, h - 46, 42, '#eee9dc')
      text(g, '2日間  5,700円', w - 60, h - 46, 40, '#e8c56b', 700, 'right')
      paper(g, w, h, 21, 0.8)
    }),
  ramen: () =>
    mk(700, 1000, (g, w, h) => {
      fill(g, '#efe7d5', 0, 0, w, h)
      cover(g, 'ramen', 0, 190, w, 600, 0.6, 0.72)
      const s = g.createLinearGradient(0, 190, 0, 790)
      s.addColorStop(0, 'rgba(239,231,213,0.9)')
      s.addColorStop(0.16, 'rgba(239,231,213,0)')
      s.addColorStop(0.84, 'rgba(40,16,8,0)')
      s.addColorStop(1, 'rgba(40,16,8,0.75)')
      fill(g, s, 0, 190, w, 600)
      fill(g, '#7d2118', 0, 790, w, 210)
      text(g, '塩、澄みわたる。', w / 2, 102, 76, '#3a1d12', 700, 'center')
      text(g, 'SHIO RAMEN — SLOW-SIMMERED 12 HOURS', w / 2, 168, 23, '#6b4a35', 500, 'center')
      text(g, '三丁目 麺処 灯', w / 2, 862, 72, '#f0e4c8', 700, 'center')
      text(g, 'E1出口 徒歩2分　11:00–26:00', w / 2, 942, 34, '#e3cfa2', 500, 'center')
      paper(g, w, h, 22)
    }),
  temple: () =>
    mk(700, 1000, (g, w, h) => {
      cover(g, 'temple', 0, 0, w, h)
      vignette(g, w, h, 0.65)
      fill(g, 'rgba(26,10,12,0.32)', w - 190, 0, 190, h)
      vertical(g, '京都は、', w - 66, 90, 74, '#f5ecdc')
      vertical(g, '燃えている。', w - 146, 200, 74, '#f5ecdc')
      text(g, 'KYOTO', 44, h - 116, 74, '#f5ecdc')
      text(g, '秋の特別拝観  11.1 – 12.7', 46, h - 54, 34, '#ecd9b4', 500)
      paper(g, w, h, 23)
    }),
  city: () =>
    mk(1200, 700, (g, w, h) => {
      cover(g, 'city', 0, 0, w, h, 0.6, 0.5)
      const s = g.createLinearGradient(0, 0, 0, h)
      s.addColorStop(0, 'rgba(8,14,34,0.72)')
      s.addColorStop(0.5, 'rgba(8,14,34,0)')
      s.addColorStop(1, 'rgba(8,10,24,0.7)')
      fill(g, s, 0, 0, w, h)
      text(g, '街の灯りに、帰ろう。', w / 2, 110, 88, '#ece9e2', 700, 'center')
      text(g, 'Homes above the last train home.', w / 2, 184, 33, '#c9cbd2', 500, 'center')
      text(g, '南青山レジデンス', 60, h - 58, 44, '#ece9e2')
      text(g, '第2期 モデルルーム公開中', w - 60, h - 56, 34, '#d9bf86', 500, 'right')
      paper(g, w, h, 24, 0.8)
    }),
  whisky: () =>
    mk(1200, 700, (g, w, h) => {
      cover(g, 'whisky', 0, 0, w, h, 0.5, 0.5)
      vignette(g, w, h, 0.5)
      text(g, '時を、', 90, 190, 112, '#eedfc4')
      text(g, '注ぐ。', 90, 320, 112, '#eedfc4')
      text(g, 'KIYOSATO SINGLE MALT 12', 94, 424, 33, '#d9a860', 500)
      text(g, '20歳未満の飲酒は法律で禁じられています。', 94, h - 44, 23, '#c9bda8', 500)
      paper(g, w, h, 25, 0.8)
    }),
  shinjuku: () =>
    mk(700, 1000, (g, w, h) => {
      cover(g, 'shinjuku', 0, 0, w, h)
      const s = g.createLinearGradient(0, h * 0.5, 0, h)
      s.addColorStop(0, 'rgba(10,8,22,0)')
      s.addColorStop(1, 'rgba(10,8,22,0.92)')
      fill(g, s, 0, 0, w, h)
      text(g, '夜の写真展', 48, h - 236, 98, '#efecf2')
      text(g, 'TOKYO AFTER DARK', 52, h - 150, 46, '#e2647b')
      text(g, '2.14 – 5.6  三丁目ギャラリー B1', 52, h - 82, 32, '#cfcbd8', 500)
      paper(g, w, h, 26)
    }),
  takao: () =>
    mk(1200, 700, (g, w, h) => {
      cover(g, 'takao', 0, 0, w * 0.64, h)
      fill(g, '#efeade', w * 0.64, 0, w * 0.36, h)
      vertical(g, '山歩き', w * 0.93, 110, 92, '#7c2c1c')
      vertical(g, '日帰り', w * 0.83, 240, 68, '#33403a')
      text(g, '秋の山寺ハイク', w * 0.67, 540, 40, '#33403a')
      text(g, '詳しくは駅係員まで', w * 0.67, 596, 27, '#5a645c', 500)
      text(g, 'Autumn day hikes', w * 0.67, 640, 27, '#5a645c', 500)
      paper(g, w, h, 27)
    }),
  manners: () =>
    mk(1200, 700, (g, w, h) => {
      fill(g, '#d9dfda', 0, 0, w, h)
      fill(g, '#2f6f86', 0, 0, w, 150)
      text(g, 'スマホを見ながら歩かない。', w / 2, 78, 76, '#eef0ea', 700, 'center')
      g.strokeStyle = '#2f4650'
      g.lineCap = 'round'
      g.lineJoin = 'round'
      for (const [x, c] of [
        [330, '#2f4650'],
        [800, '#c0503c'],
      ] as const) {
        g.strokeStyle = c
        g.fillStyle = c
        g.lineWidth = 40
        g.beginPath()
        g.arc(x, 256, 42, 0, 7)
        g.fill()
        g.beginPath()
        g.moveTo(x, 330)
        g.lineTo(x - 6, 440)
        g.lineTo(x + 44, 540)
        g.moveTo(x - 6, 440)
        g.lineTo(x - 56, 540)
        g.stroke()
        g.lineWidth = 24
        g.beginPath()
        g.moveTo(x, 336)
        g.lineTo(x + 58, 380)
        g.lineTo(x + 84, 334)
        g.stroke()
        rr(g, '#1f2a30', x + 72, 282, 32, 56, 6)
      }
      text(g, 'Please do not use your phone while walking.', w / 2, 610, 40, '#2f4650', 500, 'center')
      text(g, '駅でのマナーにご協力ください', w / 2, 662, 30, '#5b6c70', 500, 'center')
      paper(g, w, h, 28)
    }),
}
export const routeMap = () =>
  mk(1100, 1300, (g, w, h) => {
    fill(g, '#e7e6df', 0, 0, w, h)
    fill(g, '#262c30', 0, 0, w, 96)
    text(g, '路線図　Subway Map', 36, 50, 48, '#e9e7e0')
    const lines: [string, number[][]][] = [
      [
        '#c23a2c',
        [
          [90, 620],
          [250, 620],
          [340, 700],
          [560, 700],
          [700, 560],
          [760, 420],
          [640, 260],
          [480, 200],
        ],
      ],
      [
        '#d9922d',
        [
          [120, 860],
          [420, 860],
          [620, 700],
          [860, 700],
          [980, 480],
          [980, 260],
        ],
      ],
      [
        '#7f8d94',
        [
          [250, 1120],
          [420, 960],
          [640, 860],
          [900, 420],
          [900, 180],
        ],
      ],
      [
        '#4a93b5',
        [
          [60, 420],
          [300, 480],
          [560, 480],
          [860, 560],
          [1040, 700],
        ],
      ],
      [
        '#3f8a5a',
        [
          [180, 1040],
          [360, 860],
          [620, 560],
          [820, 260],
          [860, 150],
        ],
      ],
      [
        '#8d6a43',
        [
          [340, 180],
          [300, 620],
          [320, 900],
          [240, 1200],
        ],
      ],
      [
        '#7f9e3a',
        [
          [70, 700],
          [340, 690],
          [700, 640],
          [1030, 600],
        ],
      ],
      [
        '#7a6aa6',
        [
          [200, 960],
          [520, 780],
          [800, 780],
          [1020, 860],
        ],
      ],
      [
        '#3b9a93',
        [
          [480, 1160],
          [560, 920],
          [620, 640],
          [520, 330],
          [420, 160],
        ],
      ],
    ]
    for (const [c, p] of lines) {
      g.strokeStyle = c
      g.lineWidth = 13
      g.lineJoin = 'round'
      g.beginPath()
      p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.stroke()
      for (let i = 0; i < p.length - 1; i++)
        for (let t = 0; t < 1; t += 0.25) {
          const x = p[i][0] + (p[i + 1][0] - p[i][0]) * t,
            y = p[i][1] + (p[i + 1][1] - p[i][1]) * t
          g.fillStyle = '#f2f1ea'
          g.strokeStyle = '#2a2f33'
          g.lineWidth = 2.5
          g.beginPath()
          g.arc(x, y, 7.5, 0, 7)
          g.fill()
          g.stroke()
          text(
            g,
            ['本町', '坂上', '三丁目', '御苑', '新橋', '上野', '浅草'][Math.floor(x + y) % 7],
            x + 12,
            y + 14,
            15,
            '#3a4044',
            500,
          )
        }
    }
    rr(g, CRIMSON, 262, 556, 190, 46, 8)
    text(g, '現在地 新宿三丁目', 357, 580, 20, '#f2ede6', 700, 'center')
    paper(g, w, h, 31)
  })
export const timetable = () =>
  mk(800, 1300, (g, w, h) => {
    fill(g, '#e8e7e1', 0, 0, w, h)
    fill(g, CRIMSON, 0, 0, w, 96)
    text(g, '時刻表　Timetable', 30, 50, 46, '#f1ece6')
    const r = rng(5)
    text(g, '平日 Weekdays', 130, 126, 24, INK, 500)
    text(g, '土休日 Holidays', 480, 126, 24, INK, 500)
    for (let i = 0; i < 20; i++) {
      const y = 172 + i * 54
      if (i % 2) fill(g, '#dad9d1', 0, y - 27, w, 54)
      fill(g, '#2b3135', 0, y - 27, 92, 53)
      text(g, String((i + 5) % 24), 46, y, 30, '#efeee8', 700, 'center')
      for (const x0 of [112, 462]) {
        let m = r() * 4
        for (let k = 0; k < 9 && m < 60; k++) {
          text(g, String(Math.floor(m)).padStart(2, '0'), x0 + k * 36, y, 21, '#2b3135', 500)
          m += 4 + r() * 4
        }
      }
    }
    paper(g, w, h, 32)
  })
export const floorQueue = () =>
  mk(420, 240, (g, w, h) => {
    fill(g, '#b04032', 0, 0, w, h)
    text(g, '乗車口', w / 2, 82, 92, '#e9e3d8', 700, 'center')
    text(g, 'Boarding Point', w / 2, 158, 40, '#e9e3d8', 500, 'center')
    text(g, '3列でお並びください', w / 2, 208, 28, '#e9e3d8', 500, 'center')
    weather(g, w, h, 1, 1.4)
  })
export const psdFascia = (n: string, v: number) =>
  mk(560, 640, (g, w, h) => {
    fill(g, '#c9ccc7', 0, 0, w, h)
    fill(g, CRIMSON, 0, 54, w, 62)
    rr(g, '#eceae3', 24, 150, 158, 96, 8)
    text(g, n, 103, 200, 54, INK, 700, 'center')
    rr(g, '#d6ab2a', 206, 150, 330, 96, 8)
    g.fillStyle = INK
    g.beginPath()
    g.moveTo(248, 166)
    g.lineTo(282, 228)
    g.lineTo(214, 228)
    g.fill()
    text(g, '!', 248, 208, 44, '#d6ab2a', 700, 'center')
    text(g, 'ドアにご注意ください', 296, 184, 23, INK, 700)
    text(g, 'Mind the doors', 296, 220, 23, INK, 500)
    g.strokeStyle = 'rgba(40,44,46,0.5)'
    g.lineWidth = 3
    g.strokeRect(30, 292, w - 60, 296)
    for (const [x, y] of [
      [46, 308],
      [w - 46, 308],
      [46, 572],
      [w - 46, 572],
    ]) {
      g.fillStyle = '#7d8280'
      g.beginPath()
      g.arc(x, y, 8, 0, 7)
      g.fill()
    }
    weather(g, w, h, v, 0.85)
  })
/** Painted sheet steel with seams and wear; `v` picks one of the three weathering seeds. */
export const cabinet = (color: string, v: number, w = 512, h = 1024, draw?: (g: G, w: number, h: number) => void) =>
  mk(w, h, (g) => {
    fill(g, color, 0, 0, w, h)
    draw?.(g, w, h)
    weather(g, w, h, v)
    paper(g, w, h, 40 + v, 0.35)
  })
export const louvre = (color: string, v: number) =>
  cabinet(color, v, 560, 1024, (g, w) => {
    for (const y0 of [90, 640]) {
      g.strokeStyle = 'rgba(20,22,24,0.55)'
      g.lineWidth = 3
      g.strokeRect(50, y0 - 24, w - 100, 300)
      for (let i = 0; i < 13; i++) {
        fill(g, 'rgba(12,14,16,0.72)', 76, y0 + i * 20, w - 152, 9)
        fill(g, 'rgba(255,255,255,0.16)', 76, y0 + i * 20 + 9, w - 152, 2)
      }
    }
    rr(g, '#d8d6ce', 176, 440, 208, 120, 6)
    text(g, '点検口', 280, 480, 36, INK, 700, 'center')
    text(g, '100V  15A  60Hz', 280, 526, 20, INK, 500, 'center')
    g.fillStyle = '#33383b'
    g.beginPath()
    g.arc(498, 500, 13, 0, 7)
    g.fill()
  })
export const vendHeader = (name: string, sub: string, bg: string, fg: string) =>
  mk(900, 150, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h)
    s.addColorStop(0, bg)
    s.addColorStop(1, bg)
    fill(g, s, 0, 0, w, h)
    text(g, name, 40, 66, 78, fg)
    text(g, sub, 42, 122, 27, fg, 500)
    paper(g, w, h, 51, 0.5)
  })
export const vendPanel = (color: string, v: number) =>
  mk(900, 700, (g, w, h) => {
    fill(g, color, 0, 0, w, h)
    rr(g, '#d5d4cd', 560, 40, 290, 250, 10)
    text(g, 'お金はこちら', 705, 78, 32, INK, 700, 'center')
    rr(g, '#16191b', 600, 110, 210, 26, 6)
    rr(g, '#16191b', 786, 166, 14, 58, 5)
    rr(g, '#28100c', 600, 166, 150, 60, 6)
    text(g, '1,000', 675, 198, 40, '#e0573a', 500, 'center')
    text(g, 'Coins & notes / IC', 705, 262, 24, INK, 500, 'center')
    rr(g, '#e0dfd8', 60, 60, 420, 200, 12)
    text(g, '交通系IC', 270, 122, 58, '#24566f', 700, 'center')
    text(g, 'タッチしてお支払い', 270, 192, 34, INK, 500, 'center')
    weather(g, w, h, v, 0.9)
  })
export const bottleLabel = (a: string, b: string, t: string) =>
  mk(256, 128, (g, w, h) => {
    fill(g, a, 0, 0, w, h)
    fill(g, b, 0, 78, w, 26)
    text(g, t, 64, 42, 42, '#f1eee6', 700, 'center')
    text(g, t, 192, 42, 42, '#f1eee6', 700, 'center')
  })
export const priceStrip = (p: number[]) =>
  mk(900, 60, (g, w, h) => {
    fill(g, '#dcdbd4', 0, 0, w, h)
    p.forEach((v, i) => {
      const x = ((i + 0.5) * w) / p.length
      rr(g, '#2a5d8a', x - 46, 8, 92, 44, 6)
      text(g, v + '円', x, 31, 26, '#efeee8', 700, 'center')
    })
  })
export const hydrant = () =>
  mk(600, 840, (g, w, h) => {
    fill(g, '#cfd0ca', 0, 0, w, h)
    fill(g, '#b0392b', 0, 0, w, 200)
    text(g, '消火栓', w / 2, 104, 120, '#efeae2', 700, 'center')
    g.strokeStyle = '#62686a'
    g.lineWidth = 4
    g.strokeRect(24, 226, w - 48, h - 250)
    rr(g, '#5a6062', w - 100, 480, 34, 100, 8)
    text(g, 'FIRE HYDRANT', w / 2, 290, 34, INK, 500, 'center')
    weather(g, w, h, 2, 0.8)
  })
export const aed = () =>
  mk(420, 560, (g, w, h) => {
    fill(g, '#dfe0da', 0, 0, w, h)
    fill(g, '#c9562f', 0, 0, w, 190)
    text(g, 'AED', w / 2, 80, 118, '#f1ede4', 700, 'center')
    text(g, '自動体外式除細動器', w / 2, 154, 34, '#f1ede4', 700, 'center')
    rr(g, '#2c3234', 70, 240, 280, 250, 14)
    rr(g, '#c9562f', 110, 290, 200, 150, 12)
    g.fillStyle = '#efe9e0'
    g.font = F(110)
    g.textAlign = 'center'
    g.fillText('♥', w / 2, 366)
    weather(g, w, h, 0, 0.6)
  })
export const doorSign = () =>
  mk(300, 420, (g, w, h) => {
    fill(g, '#dcdcd5', 0, 0, w, h)
    g.strokeStyle = '#b0392b'
    g.lineWidth = 24
    g.beginPath()
    g.arc(150, 130, 84, 0, 7)
    g.moveTo(92, 72)
    g.lineTo(208, 188)
    g.stroke()
    text(g, '立入禁止', 150, 280, 64, '#a53428', 700, 'center')
    text(g, 'STAFF ONLY', 150, 350, 36, INK, 500, 'center')
    weather(g, w, h, 0, 1.2)
  })
export const psdGlass = () =>
  mk(300, 300, (g, w, h) => {
    fill(g, '#d7ae35', 0, 0, w, h)
    g.fillStyle = INK
    g.beginPath()
    g.moveTo(150, 34)
    g.lineTo(262, 214)
    g.lineTo(38, 214)
    g.fill()
    text(g, '指', 150, 156, 76, '#e2bd49', 700, 'center')
    text(g, '戸袋注意', 150, 254, 52, INK, 700, 'center')
  })
export const monitor = (seed: number, late = false) =>
  mk(512, 320, (g, w, h) => {
    const r = rng(seed)
    fill(g, '#1b2124', 0, 0, w, h)
    const s = g.createLinearGradient(0, 0, 0, h)
    s.addColorStop(0, '#59666a')
    s.addColorStop(0.4, '#8e9896')
    s.addColorStop(1, '#4a5355')
    fill(g, s, 6, 6, w - 12, h - 12)
    g.fillStyle = '#a3382b'
    g.beginPath()
    g.moveTo(w, 60)
    g.lineTo(w * 0.62, 130)
    g.lineTo(w * 0.62, 190)
    g.lineTo(w, 300)
    g.fill()
    g.fillStyle = '#c2a03a'
    g.beginPath()
    g.moveTo(w * 0.44, h)
    g.lineTo(w * 0.57, 190)
    g.lineTo(w * 0.585, 190)
    g.lineTo(w * 0.56, h)
    g.fill()
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},0,0.05)`
      g.fillRect(r() * w, r() * h, 2, 2)
    }
    text(g, `CAM ${seed}  ${late ? '00:38' : '21:42'}:07`, 18, 26, 22, '#dfe5df', 500)
  })
export const gateDisplay = (ok: boolean) =>
  mk(256, 160, (g, w, h) => {
    fill(g, '#11161a', 0, 0, w, h)
    if (ok) arrow(g, 128, 80, 110, -Math.PI / 2, '#5fc487')
    else {
      g.strokeStyle = '#d2573f'
      g.lineWidth = 20
      g.beginPath()
      g.moveTo(80, 32)
      g.lineTo(176, 128)
      g.moveTo(176, 32)
      g.lineTo(80, 128)
      g.stroke()
    }
  })
export const gateSign = () =>
  mk(1400, 260, (g, w, h) => {
    fill(g, '#2a3033', 0, 0, w, h)
    text(g, '伊勢丹方面改札', 60, 100, 108, '#e9e7df')
    text(g, 'Ticket Gates — Exits B2–B5, C1–C8', 64, 206, 46, '#c8c8c1', 500)
    rr(g, '#d8a826', w - 250, 50, 200, 160, 14)
    text(g, '出口', w - 150, 106, 76, INK, 700, 'center')
    text(g, 'EXIT', w - 150, 174, 44, INK, 500, 'center')
  })
export const poleBand = () =>
  mk(256, 900, (g, w, h) => {
    fill(g, PAPER, 0, 0, w, h)
    fill(g, CRIMSON, 0, 0, w, 40)
    ring(g, 128, 150, 78, '09')
    vertical(g, '新宿三丁目', 128, 310, 100, INK, 700, 1.06)
    fill(g, CRIMSON, 0, h - 26, w, 26)
    paper(g, w, h, 61, 0.8)
  })

// ---------------------------------------------------------------- rolling stock
export const trainLed = (s: string, e: string) =>
  mk(640, 130, (g, w, h) => {
    fill(g, '#0b0c0d', 0, 0, w, h)
    text(g, s, 26, 68, 88, '#e29a3c', 500)
    text(g, e, w - 24, 72, 38, '#5cb573', 500, 'right')
    g.fillStyle = 'rgba(5,5,6,0.4)'
    for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1.2, h)
    for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1.2)
  })
export const carNumber = (n: string) =>
  mk(400, 90, (g, w, h) => {
    fill(g, '#a92f25', 0, 0, w, h)
    text(g, n, w / 2, 48, 66, '#e6e2da', 700, 'center')
  })
export const strapAd = (i: number) =>
  mk(520, 360, (g, w, h) => {
    const k = (['fuji', 'whisky', 'city', 'takao'] as const)[i % 4]
    cover(g, k, 0, 0, w, h)
    vignette(g, w, h, 0.4)
    fill(g, 'rgba(238,234,224,0.92)', 0, h - 96, w, 96)
    text(g, ['週刊 東京', '沿線のくらし', '冬のセール', '転職相談会'][i % 4], 24, h - 48, 56, INK)
    paper(g, w, h, 70 + i)
  })

/** Brushed stainless: colour streaks plus a matching height map. */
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
