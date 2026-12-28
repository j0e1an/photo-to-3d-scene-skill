// Turns builder buckets into a handful of meshes: prints are MaxRects-packed into 4K atlases
// (4 px extruded border), untextured paints carry roughness/metalness in their UVs.
import { lightGeometry } from './light'
import * as THREE from 'three'
import { LIGHT } from '../config'
import type { Bucket, Builder, Surf } from './kit'
import { WATER_LAYER } from './water'
import { lightmap } from './lightmap'

const PAD = 4
type Rect = { x: number; y: number; w: number; h: number }
export interface Page {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  free: Rect[]
  tex?: THREE.CanvasTexture
}
interface Slot extends Rect {
  page: Page
}

export class Atlas {
  pages: Page[] = []
  slots = new Map<HTMLCanvasElement, Slot>()
  constructor(public size = 4096) {}

  add(canvases: HTMLCanvasElement[]) {
    const todo = [...new Set(canvases)]
      .filter((c) => !this.slots.has(c))
      .sort((a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height))
    for (const c of todo) {
      const w = c.width + PAD * 2,
        h = c.height + PAD * 2
      if (w > this.size || h > this.size) throw new Error(`print too large for atlas: ${c.width}x${c.height}`)
      let hit = this.find(w, h)
      if (!hit) {
        this.pages.push(this.newPage())
        hit = this.find(w, h)!
      }
      this.place(hit.page, { x: hit.x, y: hit.y, w, h })
      this.slots.set(c, { page: hit.page, x: hit.x + PAD, y: hit.y + PAD, w: c.width, h: c.height })
      this.blit(hit.page.ctx, c, hit.x + PAD, hit.y + PAD)
    }
  }
  private newPage(): Page {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = this.size
    return { canvas, ctx: canvas.getContext('2d')!, free: [{ x: 0, y: 0, w: this.size, h: this.size }] }
  }
  // best short side fit
  private find(w: number, h: number) {
    let best: { page: Page; x: number; y: number; s: number } | null = null
    for (const page of this.pages)
      for (const f of page.free) {
        if (f.w < w || f.h < h) continue
        const s = Math.min(f.w - w, f.h - h)
        if (!best || s < best.s) best = { page, x: f.x, y: f.y, s }
      }
    return best
  }
  private place(page: Page, r: Rect) {
    const out: Rect[] = []
    for (const f of page.free) {
      if (r.x >= f.x + f.w || r.x + r.w <= f.x || r.y >= f.y + f.h || r.y + r.h <= f.y) {
        out.push(f)
        continue
      }
      if (r.x > f.x) out.push({ ...f, w: r.x - f.x })
      if (r.x + r.w < f.x + f.w) out.push({ ...f, x: r.x + r.w, w: f.x + f.w - r.x - r.w })
      if (r.y > f.y) out.push({ ...f, h: r.y - f.y })
      if (r.y + r.h < f.y + f.h) out.push({ ...f, y: r.y + r.h, h: f.y + f.h - r.y - r.h })
    }
    const inside = (a: Rect, b: Rect) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h
    page.free = out.filter((a, i) => !out.some((b, j) => i !== j && inside(a, b) && (j < i || !inside(b, a))))
  }
  private blit(g: CanvasRenderingContext2D, c: HTMLCanvasElement, x: number, y: number) {
    const w = c.width,
      h = c.height,
      p = PAD
    for (const [sx, sw, dx, dw] of [
      [0, 1, x - p, p],
      [w - 1, 1, x + w, p],
      [0, w, x, w],
    ])
      for (const [sy, sh, dy, dh] of [
        [0, 1, y - p, p],
        [h - 1, 1, y + h, p],
        [0, h, y, h],
      ])
        g.drawImage(c, sx, sy, sw, sh, dx, dy, dw, dh)
  }
  /** Paints `art` over the cell that `original` was packed into, so every surface using it changes at once. */
  repaint(original: HTMLCanvasElement, art: HTMLCanvasElement) {
    const s = this.slots.get(original)
    if (!s) throw new Error('repaint: print was never packed')
    this.blit(s.page.ctx, art, s.x, s.y)
    if (s.page.tex) s.page.tex.needsUpdate = true
  }
  texture(page: Page) {
    if (!page.tex) {
      page.tex = new THREE.CanvasTexture(page.canvas)
      page.tex.colorSpace = THREE.SRGBColorSpace
      page.tex.anisotropy = 8
    }
    return page.tex
  }
}

export type MakeMaterial = (surf: Surf, map: THREE.Texture | null) => THREE.Material

export function batch(builder: Builder, atlas: Atlas, make: MakeMaterial): THREE.Group {
  const group = new THREE.Group()
  const list = [...builder.buckets.values()]
  atlas.add(list.flatMap((b) => (b.surf.kind === 'print' && b.surf.canvas ? [b.surf.canvas] : [])))
  // merge prints that share an atlas page, finish and lighting group
  const merged = new Map<string, { surf: Surf; page: Page | null; parts: Bucket[] }>()
  for (const b of list) {
    const slot = b.surf.kind === 'print' ? atlas.slots.get(b.surf.canvas!)! : null
    const key = slot
      ? ['print', atlas.pages.indexOf(slot.page), b.surf.fixture ?? '', b.surf.gain > 0, b.surf.rough, b.surf.metal, !!b.surf.cut, !!b.surf.sky, b.room].join('|')
      : b.key
    let m = merged.get(key)
    if (!m) merged.set(key, (m = { surf: b.surf, page: slot?.page ?? null, parts: [] }))
    m.parts.push(b)
  }
  for (const [key, { surf, page, parts }] of merged) {
    const nv = parts.reduce((s, b) => s + b.pos.length / 3, 0),
      ni = parts.reduce((s, b) => s + b.idx.length, 0)
    const pos = new Float32Array(nv * 3),
      nor = new Float32Array(nv * 3),
      col = new Float32Array(nv * 3)
    const uv = new Float32Array(nv * 2),
      gain = new Float32Array(nv),
      lm = new Float32Array(nv * 2).fill(-1),
      idx = new Uint32Array(ni)
    let v = 0,
      k = 0
    for (const b of parts) {
      pos.set(b.pos, v * 3)
      nor.set(b.nor, v * 3)
      col.set(b.col, v * 3)
      gain.set(b.gain, v)
      if (b.lm) lm.set(b.lm, v * 2)
      const slot = page ? atlas.slots.get(b.surf.canvas!)! : null,
        n = b.pos.length / 3
      for (let i = 0; i < n; i++) {
        let s = b.uv[i * 2],
          t = b.uv[i * 2 + 1]
        if (slot) {
          s = (slot.x + s * slot.w) / atlas.size
          t = 1 - (slot.y + (1 - t) * slot.h) / atlas.size
        }
        uv[(v + i) * 2] = s
        uv[(v + i) * 2 + 1] = t
      }
      for (let i = 0; i < b.idx.length; i++) idx[k++] = b.idx[i] + v
      v += n
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    if (lightmap) g.setAttribute('lm', new THREE.BufferAttribute(lm, 2))
    if (surf.gain > 0) g.setAttribute('emissiveGain', new THREE.BufferAttribute(gain, 1))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    const mat = make(surf, page ? atlas.texture(page) : null)
    mat.userData = { fixture: surf.fixture, kind: surf.kind }
    // with a sun the OUTER side of a wall must stop it too: with the inner side alone, a bright line runs along every corner
    if (LIGHT.sun) mat.shadowSide = THREE.DoubleSide
    const mesh = new THREE.Mesh(g, mat)
    mesh.name = key
    // lamps must stop the sun; the overhead light never sees them
    mesh.castShadow = !surf.sky && surf.kind !== 'water' && surf.kind !== 'decal' && (surf.kind !== 'glass' || !!surf.stain) && (!(surf.gain > 0) || !!LIGHT.sun)
    mesh.userData.room = parts[0].room
    mesh.receiveShadow = true
    if (surf.kind === 'decal') mesh.renderOrder = 1
    if (surf.kind === 'water') {
      mesh.renderOrder = 2
      mesh.layers.set(WATER_LAYER)
    }
    if (surf.kind === 'glass') mesh.renderOrder = 3
    group.add(mesh)
  }
  return group
}

/** Swarms become instanced meshes, cut into cells of 4 m or more so that far and hidden ones cost nothing.
 * Few copies in many cells (the windows of a street) would cost more than they save: then the cells grow. */
export function swarms(builder: Builder, atlas: Atlas, make: MakeMaterial): THREE.Group {
  const all = new THREE.Group(),
    p = new THREE.Vector3()
  for (const s of builder.swarms) {
    const proto = batch(s.b, atlas, make).children as THREE.Mesh[]
    // many and detailed: a lighter version with the same surfaces is drawn from the distance `near` on
    const tris = proto.reduce((n, o) => n + o.geometry.index!.count / 3, 0),
      box = new THREE.Box3()
    for (const o of proto) box.expandByObject(o)
    const near = tris > 150 && tris * s.at.length > 150000 ? Math.max(3, box.getSize(p).length() * 6) : 0,
      kinds = [{ list: proto, near, far: near ? 0 : 1 }]
    if (near) kinds.push({ far: 1, near, list: proto.map((o) => Object.assign(o.clone(), { geometry: lightGeometry(o.geometry, Math.min(0.5, Math.max(0.05, 160 / tris))) })) })
    const cut = (edge: number) => {
      const c = new Map<string, THREE.Matrix4[]>()
      for (const m of s.at) {
        p.setFromMatrixPosition(m)
        const k = [p.x, p.y, p.z].map((v) => Math.floor(v / edge)).join(),
          l = c.get(k)
        if (l) l.push(m)
        else c.set(k, [m])
      }
      return c
    }
    let cells = cut(4)
    for (let e = 8; e <= 64 && cells.size > Math.max(8, s.at.length / 24); e *= 2) cells = cut(e)
    for (const list of cells.values())
      for (const { list: version, near, far } of kinds) for (const o of version) {
        const i = new THREE.InstancedMesh(o.geometry, o.material, list.length)
        list.forEach((m, n) => i.setMatrixAt(n, m))
        i.name = 'many ' + s.name + '|' + o.name
        i.castShadow = o.castShadow
        i.receiveShadow = true
        i.renderOrder = o.renderOrder
        i.computeBoundingSphere()
        i.userData = { room: s.room, far: s.far, at: i.boundingSphere!.center.clone(), r: i.boundingSphere!.radius, from: near && far ? near : 0, to: near && !far ? near : 0 }
        all.add(i)
      }
  }
  return all
}
