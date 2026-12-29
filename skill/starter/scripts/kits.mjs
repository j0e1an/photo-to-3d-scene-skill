// Finished pieces that no collection has and that are hard to draw: in room.json a thing says  "kit": "sign"  and its options. No drawing needed.
// Used by npm run room (which parts, what one cannot walk through) and by the scene (src/engine/rough.ts draws them with scripts/rough-kit.mjs).
// Every kit is drawn with its front to +z in W (along its front) x H x D, foot at y = 0; "face" turns it.
import { SMALL, dice, drawSmall, shelfPlan } from './small.mjs'
export const KITS = {
  small: `{ "what": "glass", "count": 6 }  or  { "what": "noodle soup", "each": "bar stool" }   small things that make a place lived in, "on" a counter, table or worktop. No "size" and no "at": they get their real size and stand by themselves, spread along it ("count") or one before every seat ("each"). "colour" if you like. Food: "art": "<id>" of a line in art.json with "form": "dish" lays a real looking picture of the food into the bowl or plate. what: ${Object.keys(SMALL).join(', ')}`,
  shelf: '{ "fill": ["stack of bowls", "jar", "canister"], "boards": 3, "colour": "#b9bcc0" }   shelf FULL of small things (the words of "small"), at a wall with "y", or as a rack on the floor with "legs": true',
  rail: '{ "colour": "#b9bcc0" }   bar at a wall with ladles, strainers and pans hanging on it, its width is filled; "size": [1.4, 0.4, 0.12]',
  papers: '{ "text": ["醤油ラーメン 850円", "Tonkotsu 900"], "colour": "#f1e8cf", "ink": "#1c1a18" }   row of paper menus or notes at a wall, one for each text; Japanese and Chinese from top to bottom; "size" = the whole row, "against" a wall or the front of a counter ("on" is not needed)',
  sign: '{ "text": ["出口 A", "Exit A"], "arrow": "left|right|up|down", "badge": "A", "colour": "#1c1e20", "ink": "#ffffff", "both": true, "back": { "text": ["往月台", "To platforms"], "arrow": "down" } }   lit sign, hanging ("hangs", "drop") or at a wall. A hanging sign is ONE board with two sides: "back" = what people read who come from the other side (false = blank). Never two signs for the two directions',
  picture: '{ "art": "<id of art.json>" }  or  { "text": ["headline", "second line", "more"], "colour": "#c8372d", "ink": "#ffffff" } , "glow": true = light box or screen; "letters": "brush" = written by hand with a brush (shop names in Japan and China), "wood": true = grain of a wooden board   poster, map, screen, notice.  A real notice board or directory is SET ANEW: { "text": ["出口指南", "Exit directory"], "arrow": "up", "rows": [["A", "快富街", "Fife Street"], ["", "弼街", "Bute Street"], ["B", "工業貿易署大樓", "Trade and Industry Tower"]], "colour": "#eef0ee", "head": "#17233f", "badgeColour": "#17233f", "from": "26" } = the words that photograph 26 shows, up to 24 rows; "" = no badge',
  mosaic: '{ "colour": "#b3262e", "accents": ["#8f1d25", "#d8574a"], "tile": 0.025, "text": ["中環", "Central"], "letters": "brush" (or "plain", as printed), "ink": "#f4efe4", "every": 12 }   wall of small glazed tiles, "against" a wall; text = the name in huge brushed letters on it; or "art": "<id of art.json, form mural>" = that picture laid in tiles',
  gates: '{ "colour": "#1b2548" (edges and top), "metal": "#e9e6dc" (sides), "reader": "#7a3f9a", "pad": "#e9c02f", "flap": "#a3283c" }   row of ticket or security gates with open lanes; its width is filled with lanes by itself',
  railing: '{ "metal": "#b4b7b9" }   glass railing, closes what gates leave open',
  machines: '{ "count": 5, "text": ["售票機", "Tickets"], "colour": "#23406e" }   row of machines with screens: tickets, cash, drinks',
  shop: '{ "text": ["餅店", "Bakery"], "colour": "#2e6b46", "closed": false }   shop front with sign, lit inside, shelves full of goods (depth 1.2 or more); closed = roller shutter',
  booth: '{ "text": ["客務中心", "Customer Service"], "colour": "#1d3f78" }   service counter with glass, sign, screens',
  column: '{ "colour": "#e8e4d6", "mosaic": true (small tiles in this colour, "tile": 0.025; its "text" stands smooth on the tiles, "ink": "#f6f3ea", "textAt": 1.75 = height of its middle), "text": ["中環", "Central"] }   column up to the ceiling with a band of text',
  marking: '{ "form": "hatch" (crossed lines: keep free) | "lines" (stripes along its depth: queues) | "arrow" (points to its back) | "area" (one colour) | "ribs" (raised guiding path for the blind, 4 bars along its longer side), "colour": "#e8792b", "line": 0.06, "gap": 0.35 }   FLAT paint on the floor, one walks over it: size [wide, 0.01, long], no height. Never draw it with boxes',
  train: '{ "doors": 6, "colour": "#d9dcde", "stripe": "#c8372d" }   train along z in a pit; it comes, opens its doors and leaves',
  'platform doors': '{ "with": "train", "text": ["中環", "Central"], "colour": "#c8372d" }   glass doors along the edge of the platform; they open with the train',
}
const steel = { metalness: 0.85, roughness: 0.32 }, glass = { transparent: true, opacity: 0.14, roughness: 0.05 }, lit = (g = 1.2) => ({ emissive: '#ffffff', emissiveIntensity: g })
/** how a row of gates divides its width: pedestals (middle, width) and lanes (middle, width) */
export function lanes(W) {
  const post = 0.2, lane = 0.72, n = Math.max(1, Math.floor((W - post + 0.001) / (lane + post))), clear = (W - post * (n + 1)) / n
  return { posts: Array.from({ length: n + 1 }, (_, i) => [-W / 2 + post / 2 + i * (clear + post), post]), gaps: Array.from({ length: n }, (_, i) => [-W / 2 + post + clear / 2 + i * (clear + post), clear]) }
}
/** middles of the doors of a train of this length */
export const doorsOf = (length, n) => Array.from({ length: n }, (_, i) => -length / 2 + (length / n) * (i + 0.5))
/** the pieces a kit consists of: some of them move */
export const PARTS = { train: ['body', 'a', 'b'], 'platform doors': ['frame', 'a', 'b'] }
export const DOOR = 1.4, LEAF = 0.7

// ---------------------------------------------------------------- pictures with writing
const FONT = '"Noto Sans JP", "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", "Noto Sans CJK TC", Arial, sans-serif', seen = new Map()
/** name standing on tiles: first line large, second line below it, smooth letters as in the real place */
const name2 = (o, w, h) => canvas(JSON.stringify(['name', lines(o), o.ink, o.colour, o.accents, o.tile, w.toFixed(2), h.toFixed(2)]), w * 420, h * 420, (g, W, H) => {
  g.drawImage(tiles({ ...o, text: null }, w, h, 0, null, ''), 0, 0, W, H)
  const [a, b] = lines(o), ink = o.ink ?? '#f6f3ea', y = H * (1 - ((o.textAt ?? 1.75) - 0.16) / h), z = Math.min(420 * 0.34, (W * 0.8) / Math.max(1, [...a].reduce((s, q) => s + (q.codePointAt(0) > 0x2e80 ? 1 : 0.58), 0)))
  fit(g, a, W * 0.08, y - z * 0.5 - (b ? z * 0.3 : 0), W * 0.84, z, ink, 600, 'center')
  if (b) fit(g, b, W * 0.08, y + z * 0.32, W * 0.84, z * 0.44, ink, 700, 'center')
}, 2048)
const BRUSH = 'Boku, "DFKai-SB", "BiauKai", "Kaiti TC", "STKaiti", "KaiTi", ' + FONT
function canvas(key, w, h, draw, most = 1024) {
  if (typeof document === 'undefined') return null
  if (seen.has(key)) return seen.get(key)
  const k = Math.min(1, most / Math.max(w, h)), c = document.createElement('canvas')
  c.width = Math.max(8, Math.round(w * k)); c.height = Math.max(8, Math.round(h * k))
  const g = c.getContext('2d')
  g.scale(c.width / w, c.height / h)
  draw(g, w, h)
  seen.set(key, c)
  return c
}
/** Japanese writing (kana, or characters only Japan writes so) in the Japanese font of the skill: a Chinese font lacks some and mixes a thin one in */
export const japanese = (t) => /[\u3040-\u30ff児駅営気売広図読両対発変浜沢渋辺関帰塩麺焼竜斎桜栄楽続転伝価円]/.test(t)
const fontOf = (t) => (japanese(t) ? 'Lat, Jp, ' : '') + FONT
/** writes a text as large as it fits into a box */
function fit(g, t, x, y, w, h, colour, weight = 700, align = 'left', face = fontOf(t)) {
  let s = h
  g.font = `${weight} ${s}px ${face}`
  s = Math.min(s, (s * w) / Math.max(1, g.measureText(t).width))
  g.font = `${weight} ${s}px ${face}`
  g.fillStyle = colour; g.textAlign = align; g.textBaseline = 'middle'
  g.fillText(t, align === 'center' ? x + w / 2 : align === 'right' ? x + w : x, y + h / 2)
  return Math.min(w, g.measureText(t).width)
}
function arrow(g, x, y, s, to, colour) {
  g.save(); g.translate(x + s / 2, y + s / 2); g.rotate({ right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[to] ?? 0)
  g.strokeStyle = colour; g.lineWidth = s * 0.13; g.lineCap = 'square'; g.lineJoin = 'miter'
  g.beginPath(); g.moveTo(-s * 0.36, 0); g.lineTo(s * 0.3, 0); g.moveTo(s * 0.02, -s * 0.3); g.lineTo(s * 0.33, 0); g.lineTo(s * 0.02, s * 0.3); g.stroke(); g.restore()
}
const lines = (o) => [o.text ?? []].flat().map(String)
/** sign: arrow, badge, first line large, second small below it */
export const signPicture = (o, w, h) => canvas(JSON.stringify(['sign', lines(o), o.arrow, o.badge, o.colour, o.ink, o.middle, (w / h).toFixed(2)]), 256 * (w / h), 256, (g, W, H) => {
  const ink = o.ink ?? '#ffffff', [big, small] = lines(o), m = H * 0.14
  g.fillStyle = o.colour ?? '#1c1e20'; g.fillRect(0, 0, W, H)
  let x0 = m, x1 = W - m
  if (o.arrow) { if (o.arrow === 'right') { arrow(g, x1 - H * 0.72, m, H * 0.72, 'right', ink); x1 -= H * 0.72 + m } else { arrow(g, x0, m, H * 0.72, o.arrow, ink); x0 += H * 0.72 + m } }
  if (o.badge) { const s = H * 0.72, x = o.arrow === 'right' ? x1 - s : x0; g.fillStyle = o.badgeColour ?? '#f2c230'; g.fillRect(x, m, s, s); fit(g, String(o.badge), x + s * 0.1, m + s * 0.1, s * 0.8, s * 0.8, '#17181a', 800, 'center'); if (o.arrow === 'right') x1 -= s + m; else x0 += s + m }
  const align = o.middle ? 'center' : o.arrow === 'right' ? 'right' : 'left'
  if (small) { fit(g, big, x0, H * 0.1, x1 - x0, H * 0.48, ink, 700, align); fit(g, small, x0, H * 0.62, x1 - x0, H * 0.26, ink, 500, align) } else if (big) fit(g, big, x0, H * 0.2, x1 - x0, H * 0.6, ink, 700, align)
})
/** the same sign for those who come from the other side: left is right there */
const turned = (o, W, H) => signPicture({ ...o, arrow: { left: 'right', right: 'left' }[o.arrow] ?? o.arrow }, W, H)
/** directory, notice board, timetable: a dark head and rows with badge, first language large, second small */
export const board = (o, w, h) => canvas(JSON.stringify(['board', lines(o), o.rows, o.arrow, o.colour, o.head, o.ink, o.badgeColour, (w / h).toFixed(2)]), 1000 * Math.sqrt(w / h), 1000 / Math.sqrt(w / h), (g, W, H) => {
  const rows = o.rows.slice(0, 24), [big, small] = lines(o), m = Math.min(W, H) * 0.045, head = big || o.arrow ? Math.min(H * 0.16, W * 0.22) : 0, cols = W > H * 1.5 && rows.length > 5 ? (W > H * 2.6 ? 3 : 2) : 1, per = Math.ceil(rows.length / cols), cw = (W - m * (cols + 1)) / cols, rh = Math.min((H - head - m * 1.6) / per, cw * 0.24), ink = o.ink ?? '#17181a', dark = o.head ?? '#17233f'
  g.fillStyle = o.colour ?? '#eef0ee'; g.fillRect(0, 0, W, H)
  if (head) {
    g.fillStyle = dark; g.fillRect(0, 0, W, head)
    const x = o.arrow ? m + head * 0.8 : m
    if (o.arrow) arrow(g, m, head * 0.15, head * 0.7, o.arrow, '#ffffff')
    if (big) fit(g, big, x, head * (small ? 0.12 : 0.22), W - x - m, head * (small ? 0.46 : 0.56), '#ffffff')
    if (small) fit(g, small, x, head * 0.62, W - x - m, head * 0.24, '#ffffff', 500)
  }
  rows.forEach((r, i) => {
    const [badge, a, b] = Array.isArray(r) ? r.map(String) : ['', String(r)], x = m + Math.floor(i / per) * (cw + m), y = head + m * 0.8 + (i % per) * rh, s = rh * 0.62, tx = x + rh * 0.85
    if (badge) { g.fillStyle = o.badgeColour ?? dark; g.fillRect(x, y + rh * 0.14, s, s); fit(g, badge, x + s * 0.12, y + rh * 0.14 + s * 0.12, s * 0.76, s * 0.76, '#ffffff', 800, 'center') }
    if (a) fit(g, a, tx, y + rh * 0.1, cw - rh * 0.85, rh * (b ? 0.42 : 0.56), ink, 600)
    if (b) fit(g, b, tx, y + rh * 0.58, cw - rh * 0.85, rh * 0.24, ink, 400)
    g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x, y + rh * 0.96, cw, Math.max(1, H * 0.0012))
  })
})
/** one hand written sheet: from top to bottom, a price in figures stays upright at its foot */
const paper = (s, colour, ink, w, h, brush) => canvas(JSON.stringify(['paper', s, colour, ink, brush, (w / h).toFixed(2)]), 300 * Math.sqrt(w / h) + 40, 300 / Math.sqrt(w / h) + 40, (g, W, H) => {
  g.fillStyle = colour; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(90,60,20,.10)'; g.fillRect(0, 0, W, 3); g.fillRect(0, H - 4, W, 4)
  const m = Math.min(W, H) * 0.1, price = /[\d.,]+\s*[円¥元$€£]?\s*$/.exec(s)?.[0] ?? '', name = s.slice(0, s.length - price.length).trim()
  if (H > W * 1.4 && /[\u3040-\u30ff\u3400-\u9fff]/.test(name)) {
    const foot = price ? Math.min(H * 0.14, W * 0.4) : 0, q = [...name.replace(/\s+/g, '')], step = Math.min((H - 2 * m - foot) / q.length, (W - 2 * m) * 1.05), e = step * 0.95
    q.forEach((z, i) => { if (z !== 'ー') return void fit(g, z, (W - e) / 2, m + i * step, e, e, ink, brush ? 400 : 700, 'center', brush ? BRUSH : fontOf(name)); g.fillStyle = ink; g.fillRect(W / 2 - e * 0.05, m + i * step + e * 0.12, e * 0.1, e * 0.76) })
    if (price) fit(g, price.trim(), m * 0.6, H - m * 0.6 - foot, W - m * 1.2, foot, '#b3262e', 700, 'center')
  } else { fit(g, name || s, m, H * 0.16, W - 2 * m, H * (price ? 0.4 : 0.66), ink, 700, 'center'); if (price && name) fit(g, price.trim(), m, H * 0.62, W - 2 * m, H * 0.26, '#b3262e', 700, 'center') }
})
/** the name over a shop, a board like one in a photograph: only writing. Ornaments belong to advertisements */
export const nameBoard = (o, w, h) => !!o.from || lines(o).length === 1 || Math.max(w / h, h / w) > 2.4
function nameplate(g, t, W, H, ink, o = {}) {
  const brush = o.letters === 'brush', type = (s) => (brush ? BRUSH : fontOf(s))
  if (o.wood) { // boards with their grain, darker towards the edge
    const d = dice([...t.join('')].length * 31 + 5), along = W >= H
    for (let i = 0; i < 260; i++) { const u = d() * (along ? H : W), a = 0.02 + d() * 0.07; g.fillStyle = d() > 0.45 ? `rgba(20,8,2,${a})` : `rgba(255,190,120,${a * 0.6})`; const w = 0.6 + d() * 2.4, s = d() * 0.5, l = 0.4 + d() * 0.6; along ? g.fillRect(W * s, u, W * l, w) : g.fillRect(u, H * s, w, H * l) }
    const q = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.62); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.38)'); g.fillStyle = q; g.fillRect(0, 0, W, H)
  }
  const cjk = /^[\u3040-\u30ff\u3400-\u9fff]+$/, m = Math.min(W, H) * 0.12
  if (H > W * 1.6 && cjk.test(t[0] ?? '')) { // written from top to bottom, further lines as columns to the left
    const cols = t.slice(0, 3), cw = (W - 2 * m) / cols.length
    cols.forEach((s, c) => { const q = [...s], step = (H - 2 * m) / q.length, e = Math.min(step, cw * (c ? 0.6 : 1)) * 0.94; q.forEach((z, i) => fit(g, z, W - m - cw * (c + 1) + (cw - e) / 2, m + i * step + (step - e) / 2, e * (brush ? 1.12 : 1), e * (brush ? 1.12 : 1), ink, brush ? 400 : 800, 'center', type(t.join('')))) })
    return
  }
  const sum = t.slice(0, 5).reduce((s, _, i) => s + (i ? 0.45 : 1), 0), unit = (H - 2 * m) / Math.max(1, sum)
  let y = m
  for (const [i, s] of t.slice(0, 5).entries()) { const h = unit * (i ? 0.45 : 1); fit(g, s, m, y + h * 0.06, W - 2 * m, h * (brush ? 1.05 : 0.88), ink, brush ? 400 : i ? 500 : 800, 'center', type(s)); y += h }
}
/** poster made of type and simple shapes; every text gives another one */
export const poster = (o, w, h) => canvas(JSON.stringify(['poster', lines(o), o.colour, o.ink, !!o.from, o.letters, !!o.wood, (w / h).toFixed(2)]), 640 * Math.sqrt(w / h), 640 / Math.sqrt(w / h), (g, W, H) => {
  const t = lines(o), ink = o.ink ?? '#ffffff', n = [...t.join('')].reduce((s, c) => (s * 31 + c.codePointAt(0)) % 9973, 7), m = Math.min(W, H) * 0.08
  g.fillStyle = o.colour ?? '#2b5f8c'; g.fillRect(0, 0, W, H)
  if (nameBoard(o, w, h)) return void nameplate(g, t, W, H, ink, o)
  const wide = W > H, bx = wide ? W * 0.52 : 0, by = wide ? 0 : H * 0.36, bw = W - bx, bh = wide ? H : H * 0.44
  g.save(); g.beginPath(); g.rect(bx, by, bw, bh); g.clip()
  g.globalAlpha = 0.2; g.fillStyle = ink
  if (n % 3 === 0) for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(bx + bw * 0.5, by + bh * (0.95), bh * (0.2 + i * 0.19), 0, 7); g.fill() }
  else if (n % 3 === 1) for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(bx + (bw * i) / 6 - bw * 0.2, by + bh); g.lineTo(bx + (bw * i) / 6 + bw * 0.1, by + bh * (0.15 + 0.1 * ((n + i * 5) % 6))); g.lineTo(bx + (bw * i) / 6 + bw * 0.35, by + bh); g.fill() }
  else for (let i = 0; i < 9; i++) { const u = ((n * (i + 3)) % 97) / 97, v = ((n * (i + 7)) % 89) / 89; g.beginPath(); g.arc(bx + u * bw, by + v * bh, bh * (0.08 + 0.16 * ((n + i) % 3) / 2), 0, 7); g.fill() }
  g.restore()
  const tw = (wide ? W * 0.5 : W) - 2 * m
  if (t[0]) fit(g, t[0], m, m, tw, H * (wide ? 0.3 : 0.15), ink, 800)
  if (t[1]) fit(g, t[1], m, H * (wide ? 0.46 : 0.24), tw, H * (wide ? 0.14 : 0.07), ink, 500)
  t.slice(2, 6).forEach((s, i) => fit(g, s, m, H * (wide ? 0.66 + i * 0.1 : 0.83 + i * 0.045), tw, H * (wide ? 0.07 : 0.035), ink, 400))
})
/** w x h metres of small tiles. art = a picture to be laid in tiles; text = brushed letters over the tiles; n = another chance for the shades */
const tiles = (o, w, h, n, art, text) => canvas(JSON.stringify(['tiles', o.colour, o.accents, o.tile, o.ink, text, art ? o.art : 0, n, w.toFixed(2), h.toFixed(2)]), w * 420, h * 420, (g, W, H) => {
  const cols = Math.max(4, Math.round(w / (o.tile ?? 0.025))), rows = Math.max(4, Math.round(h / (o.tile ?? 0.025))), a = W / cols, b = H / rows, small = document.createElement('canvas')
  small.width = cols; small.height = rows
  const s = small.getContext('2d'); let q = 9 + n * 101
  const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, shades = [o.colour ?? '#3d6f9e', o.colour ?? '#3d6f9e', o.colour ?? '#3d6f9e', ...(o.accents ?? [])]
  if (art) { s.imageSmoothingQuality = 'high'; const k = Math.max(cols / art.width, rows / art.height); s.drawImage(art, (cols - art.width * k) / 2, (rows - art.height * k) / 2, art.width * k, art.height * k) }
  else for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { s.fillStyle = shades[Math.floor(rnd() * shades.length)]; s.fillRect(x, y, 1, 1) }
  g.fillStyle = '#b9b6ae'; g.fillRect(0, 0, W, H) // the joints
  const d = s.getImageData(0, 0, cols, rows).data, j = Math.max(0.8, a * 0.09)
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = (y * cols + x) * 4, f = 0.9 + rnd() * 0.2, c = [0, 1, 2].map((e) => Math.min(255, Math.round(d[i + e] * f)))
    g.fillStyle = `rgb(${c})`; g.fillRect(x * a + j / 2, y * b + j / 2, a - j, b - j)
    g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(x * a + j / 2, y * b + j / 2, a - j, Math.max(0.7, b * 0.1))
  }
  if (text) {
    const [big, small] = text.split('\n'), face = o.letters === 'plain' ? FONT : BRUSH, weight = o.letters === 'plain' ? 600 : 700, ink = o.ink ?? '#f4efe4'
    let z = H * (small ? 0.56 : 0.82); g.font = `${weight} ${z}px ${face}`; z = Math.min(z, (z * W * 0.94) / g.measureText(big).width); g.font = `${weight} ${z}px ${face}`; g.textAlign = 'center'; g.textBaseline = 'middle'
    const y = small ? H * 0.42 : H / 2
    if (o.letters !== 'plain') { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillText(big, W / 2 + z * 0.012, y + z * 0.02) }
    g.fillStyle = ink; g.fillText(big, W / 2, y)
    if (small) fit(g, small, W * 0.06, y + z * 0.56, W * 0.88, Math.min(z * 0.36, H * 0.2), ink, 600, 'center')
  }
}, 2048)
const goods = (i, colour) => canvas('goods' + i + colour, 96, 128, (g, W, H) => {
  g.fillStyle = colour; g.fillRect(0, 0, W, H); g.fillStyle = i % 2 ? '#fbf6e8' : '#ffffff'
  if (i % 3 === 0) g.fillRect(0, H * 0.3, W, H * 0.3); else if (i % 3 === 1) { g.beginPath(); g.arc(W / 2, H * 0.45, W * 0.34, 0, 7); g.fill() } else g.fillRect(W * 0.12, H * 0.1, W * 0.76, H * 0.36)
  g.fillStyle = colour; g.fillRect(W * 0.22, H * 0.38, W * 0.56, H * 0.07); g.fillStyle = '#26221e'; g.fillRect(W * 0.2, H * 0.72, W * 0.6, H * 0.04); g.fillRect(W * 0.2, H * 0.8, W * 0.4, H * 0.03)
})
const SHELF = ['#c8472f', '#e2a53a', '#4f8a5b', '#3f6fa3', '#8a4f7d', '#d9c9a3', '#5b4636', '#d77b8f']
const screen = (t) => canvas('screen' + t, 320, 200, (g, W, H) => {
  g.fillStyle = '#e9eef3'; g.fillRect(0, 0, W, H); g.fillStyle = '#1f4e8c'; g.fillRect(0, 0, W, 34); fit(g, t, 10, 6, W - 20, 22, '#ffffff')
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { g.fillStyle = ['#d5e2ee', '#f1d9a8', '#cfe5d2'][(i + j) % 3]; g.fillRect(12 + i * 102, 46 + j * 50, 92, 40); g.fillStyle = '#33424f'; g.fillRect(20 + i * 102, 60 + j * 50, 50, 5); g.fillRect(20 + i * 102, 70 + j * 50, 32, 4) }
})
const roller = (c) => canvas('roller' + c, 64, 256, (g, W, H) => { for (let i = 0; i < 16; i++) { const q = g.createLinearGradient(0, i * 16, 0, i * 16 + 16); q.addColorStop(0, '#e6e8ea'); q.addColorStop(0.7, '#b9bdc1'); q.addColorStop(1, '#74797d'); g.fillStyle = q; g.fillRect(0, i * 16, W, 16) } })

/** Draws one kit. k = the words of rough-kit.mjs in the frame of the thing, art = its picture out of art.json, if it has one */
export function drawKit(k, kit, [W, H, D], o = {}, part = '', art = null) {
  const c = (n, or) => o[n] ?? or
  if (kit === 'sign') {
    const d = Math.max(0.04, D), body = c('colour', '#1c1e20')
    k.box(W, H, d, body, 0, 0, 0, { roughness: 0.5 })
    const pic = signPicture(o, W, H)
    k.picture(pic, W - 0.02, H - 0.02, 0, 0.01, d / 2 + 0.003, { glow: c('glow', 0.75) })
    if (o.back !== false && (o.hung ? o.both !== false : o.both)) k.picture(o.back ? signPicture({ colour: o.colour, ink: o.ink, middle: o.middle, ...o.back }, W, H) : turned(o, W, H), W - 0.02, H - 0.02, 0, 0.01, -d / 2 - 0.003, { glow: c('glow', 0.75), back: true })
    if (o.hung) for (const s of [-1, 1]) k.bar([s * W * 0.36, H - 0.01, 0], [s * W * 0.36, H + o.hung, 0], 0.012, '#8d9194', steel)
  } else if (kit === 'picture') {
    const f = c('frame', '#2a2c2e'), d = Math.max(0.03, D), glow = o.glow ? (o.glow === true ? 0.75 : o.glow) : 0
    k.box(W, H, d, f, 0, 0, 0, { roughness: 0.4 })
    k.picture(art ?? (o.rows?.length ? board(o, W, H) : poster(o, W, H)), W - 0.05, H - 0.05, 0, 0.025, d / 2 + 0.003, { glow })
    if (o.both) k.picture(art ?? (o.rows?.length ? board(o, W, H) : poster(o, W, H)), W - 0.05, H - 0.05, 0, 0.025, -d / 2 - 0.003, { glow, back: true })
    if (o.hung) for (const s of [-1, 1]) k.bar([s * W * 0.36, H - 0.01, 0], [s * W * 0.36, H + o.hung, 0], 0.012, '#8d9194', steel)
  } else if (kit === 'small') {
    drawSmall(k, o.what, 0, 0, 0, { colour: o.colour, dish: art, pic: o.what === 'menu stand' ? poster({ ...o, text: o.text ?? ['おすすめ', 'Today'], colour: o.colour ?? '#efe6d2', ink: o.ink ?? '#7c2f28' }, 0.146, 0.194) : null }, o.seed ?? 1)
  } else if (kit === 'shelf') {
    const { boards, things } = shelfPlan([W, H, D], o), col = c('colour', '#b9bcc0'), m = /^#[4-9a-d][0-9a-f]{5}$/i.test(col) && !o.wood ? steel : { roughness: 0.5 }, t = 0.022
    for (const y of boards) { k.box(W, t, D, col, 0, y, 0, m); k.box(W, 0.035, 0.006, col, 0, y - (y > 0.02 ? 0.012 : 0), D / 2 - 0.003, m) }
    for (const s of [-1, 1]) if (o.legs) for (const e of [-1, 1]) k.box(0.025, H, 0.025, col, s * (W / 2 - 0.0125), 0, e * (D / 2 - 0.0125), m)
      else for (const y of boards) k.bar([s * (W / 2 - 0.12), y, D / 2 - 0.05], [s * (W / 2 - 0.12), Math.max(0, y - 0.14) + (y < 0.14 ? 0 : 0), -D / 2 + 0.01], y < 0.14 ? 0.0005 : 0.006, col, m)
    for (const [f, x, y, z, seed] of things) drawSmall(k, f, x, y, z, f === 'menu stand' ? {} : {}, seed)
  } else if (kit === 'rail') {
    const col = c('colour', '#b9bcc0'), top = H - 0.02, n = Math.max(2, Math.floor((W - 0.1) / 0.13))
    k.bar([-W / 2, top, D / 2 - 0.03], [W / 2, top, D / 2 - 0.03], 0.008, col, steel)
    for (const s of [-1, 1]) k.bar([s * (W / 2 - 0.05), top, D / 2 - 0.03], [s * (W / 2 - 0.05), top, -D / 2], 0.007, col, steel)
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + 0.05 + ((W - 0.1) * (i + 0.5)) / n, z = D / 2 - 0.03, l = Math.min(H - 0.12, 0.24 + 0.05 * ((i * 7) % 3)), y = top - l, kind = (i * 5) % 4, e = kind === 1 ? '#8d5f38' : col, q = kind === 1 ? { roughness: 0.6 } : steel
      k.bar([x, top + 0.008, z], [x, y, z], 0.0055, e, q)
      if (kind === 0) k.ball(0.036, col, x, y - 0.01, z, steel, 0.75)
      else if (kind === 1) k.box(0.05, 0.085, 0.007, e, x, y - 0.08, z, q)
      else if (kind === 2) { k.cyl(0.048, 0.012, col, x, y - 0.03, z, steel); k.cyl(0.045, 0.045, '#8f9498', x, y - 0.075, z, steel, 0.048) }
      else { k.box(0.075, 0.075, 0.004, col, x, y - 0.07, z, steel); for (const g of [-1, 0, 1]) k.box(0.008, 0.05, 0.005, '#4b4e51', x + g * 0.02, y - 0.058, z) }
    }
  } else if (kit === 'papers') {
    const t = lines(o), n = Math.max(1, t.length), w = W / n, col = c('colour', '#f1e8cf')
    t.forEach((s, i) => {
      const x = -W / 2 + w * (i + 0.5), pw = Math.min(w * 0.88, H * 1.5), lean = ((i * 37) % 7 - 3) * 0.004
      k.picture(paper(s, col, c('ink', '#1c1a18'), pw, H * 0.97, o.letters !== 'plain'), pw, H * 0.97, x, 0.01 + lean, -D / 2 + 0.004 + (i % 2) * 0.0015, { rough: 0.85 })
    })
  } else if (kit === 'marking') {
    const form = c('form', 'hatch'), col = c('colour', form === 'ribs' ? '#3a3c3d' : '#e8792b'), t = c('line', 0.06), gap = Math.max(t * 2, c('gap', 0.35)), X = W / 2, Z = D / 2
    // cuts an outline to the rectangle, so that the ends are as straight as masked paint
    const clip = (p) => [[0, 1, X], [0, -1, X], [1, 1, Z], [1, -1, Z]].reduce((q, [k, s, m]) => q.flatMap((a, i) => { const b = q[(i + 1) % q.length], u = m - s * a[k], v = m - s * b[k], x = () => { const f = u / (u - v); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] }; return u >= 0 ? (v >= 0 ? [b] : [x()]) : v >= 0 ? [x(), b] : [] }), p)
    const lay = (p, y) => { const q = clip(p); if (q.length > 2) k.flat(q, col, y) }
    if (form === 'hatch') { const step = gap * Math.SQRT2, w = t * Math.SQRT1_2, R = X + Z; for (const s of [-1, 1]) for (let m = -R + step / 2; m < R; m += step) lay([[m - w - s * Z, -Z], [m + w - s * Z, -Z], [m + w + s * Z, Z], [m - w + s * Z, Z]], s > 0 ? 0.004 : 0.0045) }
    else if (form === 'lines') { const n = Math.max(1, Math.round(W / gap)); for (let i = 0; i <= n; i++) { const x = -X + t / 2 + (i * (W - t)) / n; lay([[x - t / 2, -Z], [x + t / 2, -Z], [x + t / 2, Z], [x - t / 2, Z]]) } }
    else if (form === 'arrow') { const h = Math.min(D * 0.45, X * 1.2), s = X * 0.34; k.flat([[0, -Z], [X, -Z + h], [s, -Z + h], [s, Z], [-s, Z], [-s, -Z + h], [-X, -Z + h]], col) }
    else if (form === 'ribs') { const L = Math.max(W, D), S = Math.min(W, D), n = Math.max(3, Math.round(S / 0.075)); for (let i = 0; i < n; i++) { const v = -S / 2 + (S / n) * (i + 0.5); W > D ? k.box(L, 0.005, 0.034, col, 0, 0, v, { roughness: 0.7 }) : k.box(0.034, 0.005, L, col, v, 0, 0, { roughness: 0.7 }) } }
    else lay([[-X, -Z], [X, -Z], [X, Z], [-X, Z]])
  } else if (kit === 'gates') {
    const { posts, gaps } = lanes(W), m = c('metal', '#e9e6dc'), col = c('colour', '#1b2548'), e = D / 2, r = Math.min(0.55, D * 0.36), low = H * 0.74
    // side view: upright ends, sloping up to the reader, a flat back between them
    const side = (q) => [[-e + q, 0.05 + q], [e - q, 0.05 + q], [e - q, low - q], [e - q - 0.05, low + 0.03 - q], [e - r, H - 0.02 - q], [e - r - 0.07, H - q], [-e + r + 0.07, H - q], [-e + r, H - 0.02 - q], [-e + q + 0.05, low + 0.03 - q], [-e + q, low - q]],
      tilt = Math.atan2(H - 0.05 - low, r - 0.05), reader = c('reader', col)
    posts.forEach(([x, w], i) => {
      k.outline(side(0), w, col, x, { roughness: 0.28, side: 0 })
      for (const s of [-1, 1]) k.outline(side(0.045), 0.006, m, x + s * (w / 2 + 0.001), { roughness: 0.4, side: 0 })
      k.box(w + 0.03, 0.05, D - 0.3, '#8f9396', x, 0, 0, { roughness: 0.35, metalness: 0.8 })
      for (const s of [-1, 1]) {
        // on the slope: the flat reader for cards, above it a small screen
        const slope = (d, h, len, colour, o) => { const a = k.box(w * 0.74, 0.012, len, colour, x, low + 0.03 + Math.sin(tilt) * d - 0.006 + h, s * (e - 0.05 - Math.cos(tilt) * d), o); a.rotation.x = s * tilt; return a }
        slope(0.15, 0.004, 0.17, c('pad', '#e9c02f'), { roughness: 0.35 })
        slope(0.36, 0.004, 0.13, '#0d1726', { roughness: 0.1, emissive: '#2f6fb0', emissiveIntensity: 0.5 })
        k.box(w - 0.02, 0.26, 0.02, reader, x, H * 0.4, s * (e + 0.004), { roughness: 0.4 })
        const open = s > 0 ? i % 3 !== 1 : i % 3 === 1
        k.picture(canvas('gate' + open, 96, 96, (g) => { g.fillStyle = '#0b0d0e'; g.fillRect(0, 0, 96, 96); if (open) arrow(g, 12, 12, 72, 'up', '#48d67a'); else { g.strokeStyle = '#e5483a'; g.lineWidth = 13; g.beginPath(); g.moveTo(24, 24); g.lineTo(72, 72); g.moveTo(72, 24); g.lineTo(24, 72); g.stroke() } }), w * 0.66, w * 0.66, x, H * 0.42, s * (e + 0.0155), { glow: 1.3, back: s < 0 })
      }
    })
    // the flaps stand open, drawn back into the pedestals: only their edge shows
    for (const [x, w] of gaps) for (const s of [-1, 1]) k.outline([[-0.16, H * 0.42], [0.02, H * 0.36], [0.16, H * 0.8], [-0.1, H * 0.84]], 0.02, c('flap', '#a3283c'), x + s * (w / 2 - 0.012), { roughness: 0.35, side: 0 })
  } else if (kit === 'railing') {
    const m = c('metal', '#b4b7b9'), n = Math.max(1, Math.round(W / 1.4))
    k.box(W, 0.1, 0.06, m, 0, 0, 0, steel)
    k.box(W - 0.02, H - 0.14, 0.012, '#cfdcda', 0, 0.09, 0, glass)
    k.bar([-W / 2, H - 0.025, 0], [W / 2, H - 0.025, 0], 0.025, m, steel)
    for (let i = 0; i <= n; i++) k.box(0.035, H - 0.03, 0.035, m, -W / 2 + 0.02 + ((W - 0.04) * i) / n, 0, 0, steel)
  } else if (kit === 'machines') {
    const n = o.count ?? Math.max(1, Math.round(W / 1.1)), w = W / n, col = c('colour', '#23406e'), t = lines(o), head = 0.34
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + w * (i + 0.5), b = w - 0.03, top = H - head
      k.box(b, top, D - 0.05, '#c9cccf', x, 0, -0.025, { roughness: 0.4 })
      k.box(b - 0.1, top - 0.5, 0.02, col, x, 0.42, D / 2 - 0.045, { roughness: 0.4 })
      k.box(b - 0.02, 0.09, D - 0.02, '#2a2c2e', x, 0, -0.01)
      k.picture(screen(t[1] ?? t[0] ?? 'Touch here'), Math.min(0.5, b * 0.6), Math.min(0.32, b * 0.38), x - b * 0.1, Math.min(1.25, top - 0.42), D / 2 - 0.032, { glow: 1 })
      k.box(0.09, 0.05, 0.03, '#3b3f42', x + b * 0.32, 1.32, D / 2 - 0.025); k.box(0.055, 0.006, 0.004, '#48d67a', x + b * 0.32, 1.345, D / 2 - 0.008, { emissive: '#48d67a', emissiveIntensity: 1.5 })
      k.box(0.12, 0.012, 0.03, '#15171a', x + b * 0.32, 1.14, D / 2 - 0.03); k.box(0.1, 0.1, 0.02, '#8f959a', x + b * 0.32, 0.96, D / 2 - 0.03, steel)
      k.box(b * 0.5, 0.16, 0.03, '#17191c', x, 0.66, D / 2 - 0.03, { roughness: 0.2 }); k.box(b * 0.54, 0.02, 0.06, '#aeb3b7', x, 0.64, D / 2 - 0.025, steel)
    }
    k.box(W, head, D, col, 0, H - head, 0, { roughness: 0.45 })
    if (t.length) { const s = Math.max(1, Math.round(W / 4)); for (let i = 0; i < s; i++) k.picture(signPicture({ ...o, colour: col, middle: true, arrow: null }, 2.2, 0.28), Math.min(2.2, W / s - 0.1), 0.28, -W / 2 + (W / s) * (i + 0.5), H - head + 0.03, D / 2 + 0.003, { glow: 0.75 }) }
  } else if (kit === 'shop') {
    const col = c('colour', '#2e6b46'), top = Math.min(0.55, H * 0.2), h = H - top, back = -D / 2
    k.box(W, top, D, col, 0, h, 0, { roughness: 0.5 })
    k.picture(signPicture({ ...o, colour: col, middle: true, arrow: null }, Math.min(W - 0.2, 5), top - 0.06), Math.min(W - 0.2, 5), top - 0.06, 0, h + 0.03, D / 2 + 0.003, { glow: 0.75 })
    for (const s of [-1, 1]) k.box(0.1, h, D, '#d9d6cf', s * (W / 2 - 0.05), 0, 0)
    if (o.closed) { k.box(W - 0.2, h, 0.05, '#c2c6c9', 0, 0, D / 2 - 0.1); const n = Math.max(1, Math.round(W / 1.5)), p = (W - 0.2) / n; for (let i = 0; i < n; i++) k.picture(roller(''), p, h, -W / 2 + 0.1 + p * (i + 0.5), 0, D / 2 - 0.072, {}) ; k.box(W - 0.2, 0.08, 0.07, '#7d8387', 0, 0, D / 2 - 0.1, steel); return }
    k.box(W - 0.2, h, 0.05, '#eee9dd', 0, 0, back + 0.025); k.box(W - 0.2, 0.02, D - 0.05, '#cfc8ba', 0, 0, 0)
    k.box(W - 0.4, 0.03, 0.22, '#fff4dd', 0, h - 0.035, D * 0.1, { emissive: '#ffe9c4', emissiveIntensity: 2.4 })
    const deep = Math.min(0.45, D * 0.4), rows = Math.max(3, Math.floor((h - 0.5) / 0.42)), z = back + 0.06 + deep / 2, n = Math.max(1, Math.round((W - 0.3) / 1.1)), sw = (W - 0.3) / n
    for (let i = 0; i <= n; i++) k.box(0.03, h - 0.35, deep, '#b48a5a', -W / 2 + 0.15 + sw * i, 0.02, z)
    let q = lines(o).join('').length + Math.round(W * 7)
    const fill = (x0, x1, y, zz, high) => { let x = x0; while (x < x1 - 0.08) { q = (q * 73 + 41) % 1009; const w = 0.09 + (q % 5) * 0.02, hh = high * (0.55 + (q % 4) * 0.13), i = q % 8, times = 1 + (q % 3); for (let r = 0; r < times && x + w < x1; r++) { k.packet(goods(i, SHELF[i]), w, hh, 0.12, x + w / 2, y, zz); x += w + 0.012 } x += 0.02 } }
    for (let r = 0; r < rows; r++) { const y = 0.12 + (r * (h - 0.5)) / rows; k.box(W - 0.3, 0.025, deep, '#c79d6b', 0, y, z); for (let i = 0; i < n; i++) fill(-W / 2 + 0.2 + sw * i, -W / 2 + 0.1 + sw * (i + 1), y + 0.025, z + deep / 2 - 0.09, (h - 0.5) / rows - 0.05) }
    // a counter in front, with goods on it; beside it one looks in
    const cw = Math.min(W * 0.55, 2.4), cx = -W / 2 + 0.15 + cw / 2, cz = D / 2 - 0.32
    k.box(cw, 0.88, 0.5, col, cx, 0.02, cz, { roughness: 0.5 }); k.box(cw + 0.04, 0.04, 0.56, '#efe9dc', cx, 0.9, cz, { roughness: 0.25 }); k.box(cw * 0.5, 0.3, 0.4, '#cfdcda', cx - cw * 0.2, 0.94, cz, glass)
    fill(cx - cw * 0.42, cx + cw * 0.02, 0.95, cz + 0.04, 0.2); k.box(0.3, 0.2, 0.04, '#1d2023', cx + cw * 0.34, 1.02, cz); k.box(0.05, 0.1, 0.05, '#1d2023', cx + cw * 0.34, 0.94, cz)
  } else if (kit === 'booth') {
    const col = c('colour', '#1d3f78'), top = 0.42, d = D, s = signPicture({ ...o, colour: col, middle: true, arrow: null }, Math.min(W - 0.1, 3.4), top - 0.06), sw = Math.min(W - 0.1, 3.4)
    k.box(W, 0.86, d, '#d4d6d6', 0, 0, 0, { roughness: 0.45 }); k.box(W + 0.02, 0.09, d + 0.02, '#2b2d30', 0, 0, 0); k.box(W + 0.1, 0.045, d + 0.24, '#e9e6de', 0, 0.86, 0, { roughness: 0.2 })
    k.box(W, 0.2, 0.012, col, 0, 0.5, d / 2 + 0.004)
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.07, H - top - 0.9, 0.07, '#b4b7b9', x * (W / 2 - 0.05), 0.9, z * (d / 2 - 0.05), steel)
    k.box(W, top, d, col, 0, H - top, 0, { roughness: 0.45 })
    for (const z of [1, -1]) { k.picture(s, sw, top - 0.06, 0, H - top + 0.03, z * (d / 2 + 0.003), { glow: 0.75, back: z < 0 }); const n = Math.max(1, Math.round(W / 1.4)), p = (W - 0.16) / n; for (let i = 0; i < n; i++) k.box(p - 0.03, H - top - 1.16, 0.012, '#cfdcda', -W / 2 + 0.08 + p * (i + 0.5), 1.16, z * (d / 2 - 0.05), glass) }
    k.box(W - 0.3, 0.02, 0.2, '#fff8ea', 0, H - top - 0.021, 0, { emissive: '#fff3dc', emissiveIntensity: 2 })
    const n = Math.max(1, Math.round(W / 1.6))
    for (let i = 0; i < n; i++) { const x = -W / 2 + (W / n) * (i + 0.5); k.box(0.46, 0.3, 0.035, '#1b1e21', x, 1.03, 0); k.box(0.06, 0.13, 0.05, '#1b1e21', x, 0.9, -0.01); k.picture(screen('Service'), 0.42, 0.26, x, 1.05, -0.021, { glow: 0.9, back: true }); k.box(0.3, 0.06, 0.24, '#eceae4', x + 0.42, 0.905, 0.02) }
  } else if (kit === 'mosaic') {
    k.box(W, H, Math.max(0.01, D - 0.004), '#8d8a84', 0, 0, -0.002, { roughness: 0.7 })
    const put = (pic, x, w) => k.picture(pic, w, H, x, 0, D / 2 + 0.001, { rough: 0.22 }), name = lines(o)[0], both = lines(o).slice(0, 2).join('\n')
    // plain field: three different pieces in turn, so that no repeat shows
    const field = (x0, x1) => { const m = Math.max(1, Math.round((x1 - x0) / 2.4)), w = (x1 - x0) / m; for (let i = 0; i < m; i++) put(tiles(o, w, H, i % 3, null, ''), x0 + w * (i + 0.5), w) }
    if (art || name) {
      const wide = art ? (W < H * (art.width / art.height) * 1.4 ? W : H * (art.width / art.height)) /* nearly the same shape: cut a little instead of strips at the sides */ : Math.min(W, H * 0.95 * Math.max(1.4, [...name].reduce((s, c) => s + (c.codePointAt(0) > 0x2e80 ? 1 : 0.55), 0))),
        m = Math.max(1, Math.round(W / Math.max(wide, o.every ?? (art ? W : 12)))), p = W / m
      for (let i = 0; i < m; i++) { const x = -W / 2 + p * (i + 0.5); put(art ? tiles(o, wide, H, 0, art, '') : tiles(o, wide, H, 0, null, both), x, wide); if (p - wide > 0.05) { field(x - p / 2, x - wide / 2); field(x + wide / 2, x + p / 2) } }
    } else field(-W / 2, W / 2)
  } else if (kit === 'column') {
    const col = c('colour', '#e8e4d6'), r = Math.min(W, D) / 2, t = lines(o)
    k.box(W, H, D, col, 0, 0, 0, { roughness: 0.35 }); k.box(W + 0.024, 0.16, D + 0.024, '#44474a', 0, 0, 0, steel)
    for (const s of [-1, 1]) for (const q of [-1, 1]) k.box(0.03, H - 0.16, 0.03, '#b4b7b9', s * (W / 2 - 0.006), 0.16, q * (D / 2 - 0.006), steel)
    if (o.mosaic) { const face = (w, h) => (t.length ? name2(o, w, h) : tiles(o, w, h, 0, null, '')); for (const q of [1, -1]) { k.picture(face(W - 0.06, H - 0.16), W - 0.06, H - 0.16, 0, 0.16, q * (D / 2 + 0.002), { back: q < 0, rough: 0.22 }); k.picture(face(D - 0.06, H - 0.16), D - 0.06, H - 0.16, q * (W / 2 + 0.002), 0.16, 0, { turn: q * Math.PI / 2, rough: 0.22 }) } }
    if (t.length && !o.mosaic) { const p = signPicture({ ...o, colour: o.band ?? '#c8372d', middle: true, arrow: null }, W, 0.36); for (const s of [1, -1]) { k.picture(p, W - 0.08, 0.36, 0, 2.05, s * (D / 2 + 0.004), { back: s < 0 }); k.picture(p, D - 0.08, 0.36, s * (W / 2 + 0.004), 2.05, 0, { turn: s * Math.PI / 2 }) } }
    void r
  } else if (kit === 'train') {
    // W = length here: the front of the kit is the side of the train; doors on the +z side open, the others stay closed
    const n = o.doors ?? 6, at = doorsOf(W, n), col = c('colour', '#d9dcde'), stripe = c('stripe', '#c8372d'), f = 0.95, dh = 1.95, top = f + dh, z = D / 2, t = 0.05
    const leaf = (x, s) => { k.box(LEAF, dh, 0.03, col, x, f, s * (z - 0.03), steel); k.box(LEAF - 0.2, 0.85, 0.036, '#1c2a30', x, f + 0.85, s * (z - 0.03), { roughness: 0.05 }) ; k.box(0.02, dh, 0.036, '#1b1d1f', x + (x > 0 ? 0 : 0), f, s * (z - 0.03)) }
    if (part === 'a' || part === 'b') { const e = part === 'a' ? 1 : -1; for (const x of at) { const xx = x + e * LEAF / 2; k.box(LEAF - 0.01, 0.8, 0.03, col, xx, f, z - 0.03, steel); k.box(LEAF - 0.01, 0.25, 0.03, col, xx, f + dh - 0.25, z - 0.03, steel); for (const q of [-1, 1]) k.box(0.12, 0.92, 0.03, col, xx + q * (LEAF / 2 - 0.065), f + 0.79, z - 0.03, steel); k.box(LEAF - 0.22, 0.92, 0.012, '#9fb2ad', xx, f + 0.79, z - 0.03, glass); k.box(0.016, dh, 0.034, '#1b1d1f', x + e * 0.012, f, z - 0.03) } return }
    void leaf
    k.box(W, 0.12, D, '#6b6f72', 0, f - 0.12, 0); k.box(W - 0.1, 0.004, D - 0.12, '#57605f', 0, f + 0.001, 0, { roughness: 0.6 })
    k.box(W, 0.1, D - 0.1, col, 0, H - 0.1, 0, steel); for (const s of [-1, 1]) k.box(W, H - top - 0.05, t, col, 0, top, s * (z - 0.025), steel)
    k.box(W, 0.02, D - 0.14, '#eceeec', 0, top + 0.18, 0); k.box(W - 0.6, 0.02, 0.24, '#ffffff', 0, top + 0.155, 0, { emissive: '#f4f8ff', emissiveIntensity: 2.6 })
    const cuts = [-W / 2, ...at.flatMap((x) => [x - DOOR / 2, x + DOOR / 2]), W / 2]
    for (const s of [-1, 1]) for (let i = 0; i < cuts.length; i += 2) {
      const a = cuts[i], b = cuts[i + 1], w = b - a, x = (a + b) / 2
      if (w < 0.02) continue
      k.box(w, 0.82, t, col, x, f, s * (z - 0.025), steel); k.box(w, 0.16, 0.006, stripe, x, f + 0.5, s * (z + 0.002)); k.box(w, 0.3, t, col, x, top - 0.3, s * (z - 0.025), steel)
      const win = Math.max(0, w - 0.4)
      for (const q of [-1, 1]) k.box((w - win) / 2, 0.83, t, col, x + q * (win / 2 + (w - win) / 4), f + 0.82, s * (z - 0.025), steel)
      if (win > 0.2) { k.box(win, 0.83, 0.012, '#9fb2ad', x, f + 0.82, s * (z - 0.025), glass); k.box(win + 0.04, 0.03, 0.055, '#1b1d1f', x, f + 0.81, s * (z - 0.025)) }
      if (w > 1) { k.soft(w - 0.3, 0.1, 0.42, '#5f8a94', x, f + 0.36, s * (z - 0.3), { round: 0.04, puff: 0.05 }); k.box(w - 0.3, 0.36, 0.34, '#8d9396', x, f, s * (z - 0.26)); k.box(w - 0.3, 0.4, 0.05, '#5f8a94', x, f + 0.48, s * (z - 0.09)) }
    }
    for (const x of at) { for (const q of [-1, 1]) { k.box(LEAF - 0.01, dh, 0.03, col, x + q * LEAF / 2, f, -(z - 0.03), steel); k.box(LEAF - 0.24, 0.85, 0.036, '#26343a', x + q * LEAF / 2, f + 0.82, -(z - 0.03), { roughness: 0.05 }); k.bar([x + q * 0.95, f, 0.35 * q], [x + q * 0.95, top + 0.18, 0.35 * q], 0.018, '#d8dadb', steel) } k.box(DOOR, 0.012, 0.08, '#d6b13a', x, f + 0.001, z - 0.06) }
    for (const s of [-1, 1]) k.bar([-W / 2 + 0.3, top - 0.05, s * 0.75], [W / 2 - 0.3, top - 0.05, s * 0.75], 0.016, '#d8dadb', steel)
    // both ends are cabs
    for (const s of [-1, 1]) { const x = s * (W / 2 - 0.03); k.box(0.06, H - f, D - 0.04, col, x, f, 0, { roughness: 0.4 }); k.box(0.07, 0.95, D - 0.5, '#11181c', x, f + 1.05, 0, { roughness: 0.05 }); k.box(0.07, 0.2, D - 0.3, stripe, x, f + 0.55, 0); for (const q of [-1, 1]) k.box(0.075, 0.1, 0.24, '#ffffff', x, f + 0.32, q * (D / 2 - 0.4), { emissive: '#ffffff', emissiveIntensity: 2.5 }) }
    // running gear down to the rails
    const cars = Math.max(1, Math.round(W / 20))
    for (let i = 0; i < cars; i++) { const x0 = -W / 2 + (W / cars) * (i + 0.5), l = W / cars; k.box(l * 0.42, 0.42, D * 0.7, '#303437', x0, f - 0.56, 0); for (const q of [-1, 1]) { k.box(2.4, 0.3, D * 0.62, '#26292b', x0 + q * l * 0.34, 0.42, 0); k.box(0.4, 0.2, 0.5, '#26292b', x0 + q * l * 0.34, f - 0.3, 0); for (const u of [-0.85, 0.85]) for (const v of [-0.72, 0.72]) k.bar([x0 + q * l * 0.34 + u, 0.42, v - 0.06], [x0 + q * l * 0.34 + u, 0.42, v + 0.06], 0.42, '#3b3f42', { metalness: 0.7, roughness: 0.5 }) } }
  } else if (kit === 'platform doors') {
    const at = o.at ?? doorsOf(W, 6), m = '#b9bdc0', col = c('colour', '#c8372d'), band = Math.min(0.42, H - 2.12), dh = H - band, half = 0.76
    if (part === 'a' || part === 'b') { const e = part === 'a' ? 1 : -1; for (const x of at) { const xx = x + e * half / 2; k.box(half - 0.012, dh - 0.02, 0.012, '#b9cdca', xx, 0.01, -0.035, glass); k.box(half - 0.012, 0.09, 0.028, m, xx, 0.01, -0.035, steel); k.box(half - 0.012, 0.06, 0.028, m, xx, dh - 0.07, -0.035, steel); for (const q of [-1, 1]) k.box(0.04, dh - 0.02, 0.028, m, xx + q * (half / 2 - 0.026), 0.01, -0.035, steel); k.picture(canvas('mark', 96, 96, (g) => { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(48, 48, 46, 0, 7); g.fill(); arrow(g, 22, 22, 52, 'right', '#2d6fb5') }), 0.16, 0.16, xx, 1.36, -0.022, {}) } return }
    k.box(W, band, D, m, 0, dh, 0, steel); k.box(W, 0.02, D, '#7c8184', 0, 0, 0, steel)
    k.box(W, 0.05, 0.006, col, 0, dh + 0.03, D / 2 + 0.002)
    const cuts = [-W / 2, ...at.flatMap((x) => [x - half, x + half]), W / 2]
    for (let i = 0; i < cuts.length; i += 2) {
      const a = cuts[i], b = cuts[i + 1], n = Math.max(1, Math.round((b - a) / 1.5)), p = (b - a) / n
      if (b - a < 0.05) continue
      for (let j = 0; j <= n; j++) k.box(0.06, dh, 0.09, m, Math.min(b - 0.03, Math.max(a + 0.03, a + p * j)), 0, 0.02, steel)
      k.box(b - a, 0.12, 0.06, m, (a + b) / 2, 0, 0.02, steel); k.box(b - a, dh - 0.12, 0.012, '#b9cdca', (a + b) / 2, 0.12, 0.02, glass)
    }
    const t = signPicture({ ...o, colour: '#f4f4f1', ink: '#1d1f21', middle: true, arrow: null }, 1.5, band - 0.14)
    if (lines(o).length) for (const x of at) k.picture(t, 1.5, band - 0.14, x, dh + 0.09, D / 2 + 0.004, { glow: 0.35 })
  } else throw new Error(`there is no kit "${kit}". There are: ${Object.keys(KITS).join(', ')}`)
}
