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

/** Classroom schedule poster, A3 portrait on the corridor wall. */
export const schedulePoster = () =>
  mk(700, 990, (g, w, h) => {
    fill(g, '#f4f1e8', 0, 0, w, h)
    fill(g, '#2e6b4f', 0, 0, w, 96)
    text(g, '時間割', 40, 66, 58, '#f7f3ea', 700)
    const rows = ['朝の読書', '数学', '英語', '理科', '昼食', '清掃', 'HR']
    rows.forEach((s, i) => {
      const y = 176 + i * 110
      g.strokeStyle = '#8d8778'
      g.lineWidth = 2
      g.strokeRect(40, y - 70, w - 80, 96)
      text(g, s, 64, y, 46, '#33332e', 500)
    })
    paper(g, w, h, 3)
  })
/** Club recruitment poster, A3 portrait. */
export const clubPoster = () =>
  mk(700, 990, (g, w, h) => {
    fill(g, '#e9e4d6', 0, 0, w, h)
    fill(g, '#b9382a', 60, 70, w - 120, 10)
    text(g, 'バスケ部', w / 2, 190, 78, '#2c3540', 700, 'center')
    text(g, '部員募集', w / 2, 260, 40, '#5a5346', 500, 'center')
    g.fillStyle = '#2c3540'
    g.beginPath()
    g.arc(w / 2, 560, 150, 0, 7)
    g.fill()
    g.strokeStyle = '#e9e4d6'
    g.lineWidth = 8
    g.beginPath()
    g.moveTo(w / 2 - 150, 560)
    g.lineTo(w / 2 + 150, 560)
    g.moveTo(w / 2, 410)
    g.lineTo(w / 2, 710)
    g.stroke()
    fill(g, '#2c3540', 0, h - 150, w, 150)
    text(g, '体育館 16:00〜', w / 2, h - 62, 46, '#efe9dc', 600, 'center')
    paper(g, w, h, 5)
  })
/** Chalk writing for the green board: seating chart, calendar column, practice lines. */
export const chalkBoard = () =>
  mk(1660, 476, (g, w, h) => {
    fill(g, '#2f5d46', 0, 0, w, h)
    g.strokeStyle = 'rgba(238,238,228,.55)'
    g.lineWidth = 2.4
    for (let i = 0; i <= 6; i++) {
      g.beginPath()
      g.moveTo(70 + i * 60, 80)
      g.lineTo(70 + i * 60, 80 + 6 * 46)
      g.stroke()
    }
    for (let j = 0; j <= 6; j++) {
      g.beginPath()
      g.moveTo(70, 80 + j * 46)
      g.lineTo(70 + 360, 80 + j * 46)
      g.stroke()
    }
    g.strokeStyle = 'rgba(238,238,228,.28)'
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const x = 100 + i * 60, y = 103 + j * 46
      g.beginPath()
      g.moveTo(x - 9, y - 6)
      g.lineTo(x + 9, y + 6)
      g.moveTo(x + 9, y - 6)
      g.lineTo(x - 9, y + 6)
      g.stroke()
    }
    text(g, 'そうじ当番'.replace('そうじ当番','清掃'), 500, 120, 52, 'rgba(240,240,230,.72)', 600)
    g.strokeStyle = 'rgba(238,238,228,.4)'
    g.beginPath()
    g.moveTo(470, 150)
    g.lineTo(470, 420)
    g.stroke()
    // English lesson: word = Japanese, chalk list
    const words = [['apple', 'りんご'], ['school', '学校'], ['river', '川'], ['mountain', '山'], ['friend', 'ともだち']]
    words.forEach(([en, ja], i) => {
      const y = 210 + i * 52
      text(g, en, 520, y, 40, 'rgba(240,240,230,.8)', 600)
      text(g, '=', 760, y, 40, 'rgba(240,240,230,.55)', 500, 'center')
      text(g, ja, 810, y, 40, 'rgba(240,240,230,.72)', 500)
    })
    g.strokeStyle = 'rgba(238,238,228,.3)'
    for (let k = 0; k < 4; k++) {
      const x = 1180 + k * 96
      g.beginPath()
      g.moveTo(x, 190)
      g.lineTo(x, 400)
      g.stroke()
    }
    text(g, '英単語', 1250, 150, 48, 'rgba(240,240,230,.66)', 600)
    paper(g, w, h, 9, 0.35)
  })
