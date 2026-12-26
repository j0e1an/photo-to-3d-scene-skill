// YOUR PRINTS: every sign, poster, screen and painted panel of this scene. Each is a canvas; all are packed into one atlas.
// Rules: 500 or more pixels per metre; same proportions as the panel it goes on; end with paper() or weather().
// Use them in scene.ts as P.name(...). Ready-made ones (product packs, price rails, screens) are in engine/stock.ts and also in P.
import { ACCENT, INK, PAPER, arrow, cover, fill, mk, paper, rr, text, weather } from './engine/draw'

export const hangingSign = (dir: 'left' | 'right') =>
  mk(1300, 272, (g, w, h) => {
    fill(g, PAPER, 0, 0, w, h)
    fill(g, ACCENT, 0, 0, w, 18)
    const l = dir === 'left',
      x = l ? 130 : w - 130
    rr(g, ACCENT, x - 90, 50, 180, 180, 14)
    arrow(g, x, 140, 130, l ? Math.PI : 0, '#efeee8')
    text(g, '北ロビー', l ? 270 : w - 270, 112, 104, INK, 700, l ? 'left' : 'right')
    text(g, 'North lobby', l ? 274 : w - 274, 210, 46, INK, 500, l ? 'left' : 'right')
    paper(g, w, h, 11, 0.6)
  })
export const poster = (k: 'fuji' | 'city') =>
  mk(1200, 840, (g, w, h) => {
    cover(g, k, 0, 0, w, h)
    const v = g.createLinearGradient(0, 0, 0, h)
    v.addColorStop(0, 'rgba(10,14,20,.72)')
    v.addColorStop(0.45, 'rgba(10,14,20,0)')
    v.addColorStop(1, 'rgba(10,14,20,.6)')
    fill(g, v, 0, 0, w, h)
    text(g, k === 'fuji' ? '週末、湖へ。' : '灯りの下で。', 70, 120, 108, '#f1ede4')
    text(g, k === 'fuji' ? 'A weekend by the lake' : 'Under the city lights', 74, 212, 40, '#e6e2d8', 500)
    fill(g, PAPER, 0, h - 86, w, 86)
    text(g, k === 'fuji' ? '湖畔フリーきっぷ' : '夜の写真展', 70, h - 42, 42)
    text(g, k === 'fuji' ? '2,800円' : '入場無料', w - 70, h - 42, 42, '#b9382a', 700, 'right')
    paper(g, w, h, k === 'fuji' ? 3 : 4)
  })
/** Painted steel panel; variants 0-2 wear differently. */
export const cabinet = (color: string, variant: number, w = 512, h = 900) =>
  mk(w, h, (g) => {
    fill(g, color, 0, 0, w, h)
    weather(g, w, h, variant)
  })
export const exitLamp = () =>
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
