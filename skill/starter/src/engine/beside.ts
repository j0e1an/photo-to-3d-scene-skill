// The mini map: the reference picture of the place you look at, in the corner of the page, and a small plan with the spots where the pictures were taken.
// Whoever has never been there can judge the scene with it. Data: public/beside/ (written by scripts/beside.mjs before every build).
interface Spot { name: string; kind: 'photo' | 'generated' | 'model' | 'source'; file: string; part?: [number, number]; tall?: number; aspect: number; pos: [number, number, number]; look: [number, number, number]; fov: number; shift?: number }
interface Data { spots: Spot[]; room?: { x: [number, number]; z: [number, number] }; things?: [number, number, number, number, string, number?][]; low?: number }
interface App { cam: { matrixWorld: { elements: ArrayLike<number> } }; look(v: unknown): void }
const LABEL = { photo: 'REAL PHOTOGRAPH', generated: 'GENERATED PICTURE', source: 'REAL PHOTOGRAPH, about this place', model: 'SIMPLE MODEL of the plan' }
export async function beside(app: App, base = './beside/') {
  const got = await fetch(base + 'list.json').catch(() => null)
  if (!got?.ok || !got.headers.get('content-type')?.includes('json')) return
  const { spots, room, things = [], low = 0 } = (await got.json()) as Data
  if (!spots.length) return
  const css = document.createElement('style')
  css.textContent = `#beside{position:fixed;right:16px;bottom:16px;width:clamp(230px,27vw,460px);z-index:2;background:rgba(16,18,19,.88);border-radius:4px;padding:8px;font:500 13px/1.4 system-ui,sans-serif;color:#dddcd5}#beside.big{width:min(48vw,calc((100vh - 220px)*var(--shape,1.4)))}#beside.off{width:auto}#beside.off>:not(header){display:none}.clean #beside{display:none}
#beside header{display:flex;justify-content:space-between;align-items:center;gap:8px}#beside header button{padding:2px 8px}#beside .pic{position:relative;overflow:hidden;margin:6px 0;cursor:pointer;width:100%;padding:0;border:0;display:block;background:#000}#beside .pic img{position:absolute;max-width:none}
#beside .kind{position:absolute;left:6px;top:6px;padding:1px 6px;font-size:11px;font-weight:700;background:#1f6b3a;color:#fff}#beside .kind.generated{background:#9a5b00}#beside .kind.model{background:#555}
#beside .row{display:flex;gap:8px;align-items:flex-end}#beside canvas{flex:none;background:#0b0c0d;cursor:pointer}#beside .spots{display:flex;flex-wrap:wrap;gap:4px}#beside .spots button{padding:3px 7px;font-size:12px}#beside .spots button.on{background:#d9a52a;color:#111}
@media (max-width:760px){#beside{bottom:auto;top:12px;right:12px;width:46vw;min-width:0}#beside .row{display:none}#keys{display:none}}#tools{max-width:calc(100vw - clamp(230px,27vw,460px) - 64px)!important}`
  document.head.append(css)
  const el = document.createElement('section')
  el.id = 'beside'
  el.setAttribute('aria-label', 'Reference picture')
  el.innerHTML = `<header><span class="say" aria-live="polite"></span><button title="Size: small, large, hidden (M)">M</button></header><button class="pic" title="Stand exactly here"><img alt=""><span class="kind"></span></button><div class="row"><canvas width="120" height="120" title="Plan: click a spot"></canvas><div class="spots"></div></div>`
  document.body.append(el)
  const $ = <T extends HTMLElement>(s: string) => el.querySelector(s) as T,
    img = $<HTMLImageElement>('img'), map = $<HTMLCanvasElement>('canvas'), g = map.getContext('2d')!, pic = $('.pic'), say = $('.say'), kind = $('.kind')
  let at = -1, chosen = -1
  const go = (i: number) => { chosen = i; app.look(spots[i]) }
  const buttons = spots.map((s, i) => {
    const b = document.createElement('button')
    b.textContent = `${i + 1} ${s.name}`
    b.onclick = () => go(i)
    $('.spots').append(b)
    return b
  })
  pic.onclick = () => go(at)
  const size = () => {
    const now = el.classList.contains('big') ? 'off' : el.classList.contains('off') ? '' : 'big'
    el.className = now
  }
  $('header button').onclick = size
  addEventListener('keydown', (e) => { if (!e.repeat && e.code === 'KeyM' && !(e.target instanceof HTMLSelectElement)) size() })
  // the plan: longest side of the place = the whole canvas
  const X = room?.x ?? [Math.min(...spots.map((s) => s.pos[0])) - 3, Math.max(...spots.map((s) => s.pos[0])) + 3],
    Zs = room?.z ?? [Math.min(...spots.map((s) => s.pos[2])) - 3, Math.max(...spots.map((s) => s.pos[2])) + 3],
    k = 110 / Math.max(X[1] - X[0], Zs[1] - Zs[0]), px = (x: number) => 60 + (x - (X[0] + X[1]) / 2) * k, pz = (z: number) => 60 + (z - (Zs[0] + Zs[1]) / 2) * k
  map.onclick = (e) => {
    const r = map.getBoundingClientRect(), d = spots.map((s) => Math.hypot(px(s.pos[0]) - (e.clientX - r.left), pz(s.pos[2]) - (e.clientY - r.top)))
    go(d.indexOf(Math.min(...d)))
  }
  const span = Math.hypot(X[1] - X[0], Zs[1] - Zs[0])
  // large things first, so that they do not cover the small ones; a roof over everything is left out
  const drawn = things.filter((t) => t[2] * t[3] < (X[1] - X[0]) * (Zs[1] - Zs[0]) * 0.5).sort((a, b) => b[2] * b[3] - a[2] * a[3])
  const tick = () => {
    const m = app.cam.matrixWorld.elements, p = [m[12], m[13], m[14]], f = [-m[8], -m[9], -m[10]]
    const off = spots.map((s) => {
      const d = s.look.map((v, i) => v - s.pos[i]), l = Math.hypot(...d), turn = (Math.acos(Math.max(-1, Math.min(1, (d[0] * f[0] + d[1] * f[1] + d[2] * f[2]) / l))) * 180) / Math.PI
      return { turn, far: Math.hypot(p[0] - s.pos[0], p[2] - s.pos[2]), floor: Math.abs(p[1] - s.pos[1]) > 2 }
    })
    const cost = off.map((o) => o.turn / 60 + (o.far / span) * 5 + (o.floor ? 20 : 0)) // the place counts most, then the direction; never a picture of the other floor
    // what was clicked stays until one walks or turns away
    if (chosen >= 0 && (off[chosen].turn > 12 || off[chosen].far > Math.min(1.5, span * 0.05) || off[chosen].floor)) chosen = -1
    const i = chosen >= 0 ? chosen : cost.indexOf(Math.min(...cost)), s = spots[i], o = off[i]
    if (i !== at) {
      at = i
      const [u, v] = s.part ?? [0, 0], n = s.part ? 2 : 1
      pic.style.aspectRatio = String(s.aspect)
      el.style.setProperty('--shape', String(s.aspect))
      Object.assign(img.style, { width: n * 100 + '%', height: n * 100 * (s.tall ?? 1) + '%', left: -u * 100 + '%', top: -v * 100 + '%' })
      img.src = base + s.file
      img.alt = s.name
      kind.textContent = LABEL[s.kind]
      kind.className = 'kind ' + s.kind
      buttons.forEach((b, j) => b.classList.toggle('on', j === i))
    }
    say.textContent = o.turn < 3 && o.far < 0.5 ? 'Same camera as this picture' : o.floor ? 'No picture of this floor. Nearest one:' : o.far > 2.5 ? `Taken ${Math.round(o.far)} m from here. Click to stand there` : 'Taken near here. Click to stand there'
    g.clearRect(0, 0, 120, 120)
    g.strokeStyle = '#777'
    g.strokeRect(px(X[0]), pz(Zs[0]), (X[1] - X[0]) * k, (Zs[1] - Zs[0]) * k)
    const lower = low < 0 && p[1] < low / 2 + 0.8 ? 1 : 0
    for (const [x, z, w, d, c, level] of drawn) if (!low || level === lower) (g.fillStyle = c), g.fillRect(px(x - w / 2), pz(z - d / 2), Math.max(1.5, w * k), Math.max(1.5, d * k))
    spots.forEach((q, j) => { if (low && (q.pos[1] < low / 2 + 0.8 ? 1 : 0) !== lower) return; g.fillStyle = j === i ? '#d9a52a' : '#fff'; g.beginPath(); g.arc(px(q.pos[0]), pz(q.pos[2]), 3.5, 0, 7); g.fill() })
    const a = Math.atan2(f[2], f[0]), cx = px(p[0]), cz = pz(p[2])
    g.fillStyle = 'rgba(80,190,255,.45)'
    g.beginPath(); g.moveTo(cx, cz); g.arc(cx, cz, 24, a - 0.5, a + 0.5); g.fill()
    g.fillStyle = '#50beff'
    g.beginPath(); g.arc(cx, cz, 3, 0, 7); g.fill()
  }
  tick()
  setInterval(tick, 200)
}
