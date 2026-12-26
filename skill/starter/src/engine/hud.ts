// Loading sign, help strip and performance panel.
import type { WebGPURenderer } from 'three/webgpu'
import { MOODS } from '../config'
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
export const progress = (v: number, what: string) => {
  $('bar').style.transform = `scaleX(${v})`
  $('step').textContent = what
}
export const finishLoading = () => {
  document.body.classList.add('ready')
  setTimeout(() => document.getElementById('load')?.remove(), 900)
}
export const fail = (e: unknown) => {
  $('step').textContent = `Could not start: ${e instanceof Error ? e.message : e}`
}
export const setMoodLabel = (night: boolean) => {
  $('mood').textContent = MOODS[+night]
}

export class Perf {
  open = false
  ratio = 0
  private t: number[] = []
  private last = performance.now()
  private acc = 0
  constructor(
    private r: WebGPURenderer,
    private size: () => string,
    changed: () => void,
  ) {
    $<HTMLSelectElement>('ratio').addEventListener('change', (e) => {
      this.ratio = +(e.target as HTMLSelectElement).value
      ;(e.target as HTMLElement).blur()
      changed()
    })
    $('backend').textContent = (r.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2'
  }
  toggle() {
    this.open = !this.open
    $('perf').hidden = !this.open
  }
  /** Smoothed frame time in ms. */
  tick() {
    const n = performance.now(),
      d = n - this.last
    this.last = n
    if (d < 1000) this.t.push(d)
    if (this.t.length > 120) this.t.shift()
    const avg = this.t.reduce((a, b) => a + b, 0) / Math.max(1, this.t.length)
    if (this.open && (this.acc += d) > 250) {
      this.acc = 0
      const c = $<HTMLCanvasElement>('spark'),
        g = c.getContext('2d')!,
        i = this.r.info.render
      $('fps').textContent = (1000 / avg).toFixed(0)
      $('ms').textContent = `${avg.toFixed(1)} ms`
      $('calls').textContent = `${i.drawCalls}`
      $('tris').textContent = `${(i.triangles / 1e6).toFixed(2)} M`
      $('size').textContent = this.size()
      g.clearRect(0, 0, c.width, c.height)
      g.strokeStyle = '#4a5356'
      g.beginPath()
      for (const f of [30, 60]) {
        const y = c.height - (f / 120) * c.height
        g.moveTo(0, y)
        g.lineTo(c.width, y)
      }
      g.stroke()
      g.strokeStyle = '#d9a52a'
      g.lineWidth = 1.5
      g.beginPath()
      this.t.forEach((v, k) => {
        const y = c.height - Math.min(1, 1000 / v / 120) * c.height
        if (k) g.lineTo((k * c.width) / 120, y)
        else g.moveTo(0, y)
      })
      g.stroke()
    }
    return avg
  }
}

/**
 * Key R: "look at this spot". Saves the picture and the exact place as two files, and copies the place as text.
 * npm run debug -- --spot="<that text>" goes there and shows what the visitor saw.
 */
export async function report(
  canvas: HTMLCanvasElement,
  draw: () => void,
  cam: { position: { toArray(): number[] } },
  w: { yaw: number; pitch: number },
  night: number,
  sun: number,
) {
  const spot = [...cam.position.toArray(), w.yaw, w.pitch].map((v) => v.toFixed(3)).join(',') + `,${night},${sun.toFixed(2)}`,
    name = 'spot-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  draw() // the canvas is only readable directly after drawing
  const url = canvas.toDataURL('image/png')
  const save = (href: string, file: string) => Object.assign(document.createElement('a'), { href, download: file }).click()
  save(url, name + '.png')
  save('data:text/plain,' + encodeURIComponent(`spot ${spot}\n${innerWidth}x${innerHeight}\nWhat is wrong here: `), name + '.txt')
  await navigator.clipboard?.writeText(`spot ${spot}`).catch(() => {})
  const note = Object.assign(document.createElement('div'), { textContent: `Spot saved: ${name}.png and .txt` })
  note.style.cssText = 'position:fixed;left:50%;top:18px;transform:translateX(-50%);padding:9px 14px;background:#101213e0;border-radius:3px;z-index:4'
  document.body.append(note)
  setTimeout(() => note.remove(), 3500)
}
