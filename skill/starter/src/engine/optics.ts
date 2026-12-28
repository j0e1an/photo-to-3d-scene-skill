// Linear-HDR film pipeline. Order: scene -> linear Z -> AO + floor reflections -> composite -> TRAA
// -> shutter -> lens blur -> dust -> bloom -> print (tone curve, OETF, grain).
//
// Coordinates: QuadMesh uv() has v = 0 at the TOP on both backends, and TSL's texture() flips render-target
// lookups on WebGL2, so every pass here works in one top-down uv space. What still differs is clip depth
// (-1..1 on WebGL2, 0..1 on WebGPU), which only the linear-Z pass has to know about.
import * as THREE from 'three'
import { NodeMaterial, QuadMesh, RenderTarget, type WebGPURenderer } from 'three/webgpu'
import * as TSL from 'three/tsl'
import { LENS, LIGHT, REFLECTORS } from '../config'
import { nightMix, timeU } from './state'
import { shiftOf } from './view'
import { probeLight } from './materials'
import { torchBeam } from './torch'

const {
  Break,
  Fn,
  If,
  Loop,
  abs,
  clamp,
  cos,
  cross,
  dot,
  exp,
  float,
  floor,
  fract,
  instanceIndex,
  luminance,
  max,
  min,
  mix,
  mod,
  mrt,
  normalize,
  output,
  positionGeometry,
  pow,
  reflect,
  sRGBTransferOETF,
  screenUV,
  select,
  sin,
  smoothstep,
  sqrt,
  step,
  texture,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
  velocity,
  length,
} = TSL
/* eslint-disable @typescript-eslint/no-explicit-any */
type N = any
const HALTON = Array.from({ length: 8 }, (_, i) => {
  const h = (b: number) => {
    let f = 1,
      r = 0,
      k = i + 1
    while (k) {
      f /= b
      r += f * (k % b)
      k = Math.floor(k / b)
    }
    return r - 0.5
  }
  return [h(2), h(3)]
})

export class Optics {
  w = 1
  h = 1
  frame = 0
  private still = 0
  private scene2 = new THREE.Scene()
  private rt: Record<string, RenderTarget> = {}
  private U = {
    px: uniform(new THREE.Vector2()),
    up: uniform(0),
      tan: uniform(new THREE.Vector2()),
    invP: uniform(new THREE.Matrix4()),
    proj: uniform(new THREE.Matrix4()),
    cam: uniform(new THREE.Matrix4()),
    view: uniform(new THREE.Matrix4()),
    jit: uniform(new THREE.Vector2()),
    seed: uniform(0),
    blend: uniform(1),
    src: uniform(new THREE.Vector2()),
    pr: uniform(1),
    eye: uniform(1), // how fast the eye adapts; 1 = at once
  }
  private quads: Record<string, QuadMesh> = {}
  private hist: N
  private bsrc: N
  private seen: N
  private expo: N
  /** Set for a display with extended range: how much brighter than paper white the lamps may become. */
  static peak = 1
  private bhi: N
  private mrtNode = mrt({ output, velocity })
  private plain = new THREE.Matrix4()

  constructor(
    private renderer: WebGPURenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
  ) {
    const half = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    } as const
    const mk = (o: object = {}) => new RenderTarget(1, 1, { ...half, ...o } as never)
    const main = new RenderTarget(1, 1, { ...half, depthBuffer: true, count: 2 } as never)
    main.textures[0].name = 'output'
    main.textures[1].name = 'velocity'
    main.textures[1].minFilter = main.textures[1].magFilter = THREE.NearestFilter
    main.depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType)
    const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }
    this.rt = {
      main,
      z: mk({ type: THREE.FloatType, format: THREE.RedFormat, ...nearest }),
      ao: mk(nearest),
      ssr: mk(),
      comp: mk(),
      a: mk(),
      b: mk(),
      clean: mk(),
      sharp: mk(LENS.blur > 0 ? {} : nearest),
      e0: mk(nearest),
      e1: mk(nearest),
    }
    for (let i = 0; i < 5; i++) {
      this.rt['d' + i] = mk()
      this.rt['u' + i] = mk()
    }
    velocity.setProjectionMatrix(this.plain)
    this.build()
    this.dust()
  }

  private build() {
    const { U, rt } = this,
      gl = !(this.renderer.backend as N).isWebGPUBackend
    const T = (k: string, u: N): N => (texture(rt[k].texture, u) as N).level(0)
    const Z = (u: N): N => (texture(rt.z.texture, u) as N).level(0).r
    // half-resolution pixel centres sit on a corner between four depth texels: always snap to one of them
    const snap = (u: N): N => floor(u.div(U.px).add(0.01)).add(0.5).mul(U.px)
    const ign = (p: N): N => fract(fract(dot(p, vec2(0.06711056, 0.00583715))).mul(52.9829189))
    const noise = (off = 0): N => ign(floor(uv().div(U.src)).add(U.seed.mul(5.588238).add(off)))
    const viewPos = (u: N, z: N): N =>
      (vec3(u.x.mul(2).sub(1).mul(U.tan.x), float(1).sub(u.y.mul(2)).add(U.up).mul(U.tan.y), -1) as N).mul(z)
    const project = (p: N): N => {
      const c: N = U.proj.mul(vec4(p, 1))
      return vec2(c.x.div(c.w).mul(0.5).add(0.5), float(0.5).sub(c.y.div(c.w).mul(0.5)))
    }
    const quad = (name: string, node: N) => {
      const m = new NodeMaterial()
      m.depthTest = m.depthWrite = false
      m.fog = false
      m.toneMapped = false
      m.fragmentNode = node
      m.name = name
      this.quads[name] = new QuadMesh(m)
    }

    quad(
      'z',
      Fn(() => {
        const d: N = (texture(rt.main.depthTexture!, uv()) as N).level(0).r,
          c: N = U.invP.mul(vec4(0, 0, gl ? d.mul(2).sub(1) : d, 1))
        return vec4(clamp(c.z.negate().div(c.w), 0.02, 9000), 0, 0, 1)
      })(),
    )

    const normalAt = (u: N, p: N): N => {
      const s = (x: number, y: number): N => {
        const q: N = u.add(vec2(x, y).mul(U.px))
        return viewPos(q, Z(q))
      }
      const r: N = s(1, 0).sub(p).toVar(),
        l: N = p.sub(s(-1, 0)).toVar(),
        d: N = s(0, 1).sub(p).toVar(),
        t: N = p.sub(s(0, -1)).toVar()
      return normalize(cross(select(abs(d.z).lessThan(abs(t.z)), d, t) as N, select(abs(r.z).lessThan(abs(l.z)), r, l) as N))
    }

    // --- horizon AO, half resolution, 18 taps on three rotated directions
    quad(
      'ao',
      Fn(() => {
        const u: N = snap(uv()).toVar(),
          z: N = Z(u).toVar(),
          ao: N = float(1).toVar()
        If(z.lessThan(60), () => {
          const p: N = viewPos(u, z).toVar(),
            n: N = normalAt(u, p).toVar(),
            v: N = normalize(p).negate()
          const R: N = clamp(z.mul(0.075), 0.3, 0.85).toVar(),
            rad: N = clamp(R.div(z).div(U.tan.y).mul(0.5), U.px.y.mul(4), 0.16),
            ph: N = noise().mul(Math.PI / 3),
            j: N = noise(37.7).toVar(),
            occ: N = float(0).toVar()
          for (let k = 0; k < 3; k++) {
            const a: N = ph.add((k * Math.PI) / 3),
              dir: N = vec2(cos(a).mul(U.tan.y.div(U.tan.x)), sin(a))
                .mul(rad)
                .toVar()
            for (const sgn of [1, -1]) {
              const hz: N = float(0).toVar()
              for (let s = 0; s < 3; s++) {
                const t: N = float(s).add(j.mul(0.85).add(0.15)).div(3),
                  q: N = snap(u.add(dir.mul(sgn).mul(t.mul(t).mul(0.92).add(0.08)))).toVar(),
                  d: N = viewPos(q, Z(q)).sub(p).toVar(),
                  l: N = length(d)
                hz.assign(
                  max(
                    hz,
                    dot(n, d)
                      .div(max(l, 1e-4))
                      .sub(0.06)
                      .mul(smoothstep(R, R.mul(0.25), l)),
                  ),
                )
              }
              occ.addAssign(clamp(hz, 0, 1))
            }
          }
          ao.assign(clamp(float(1).sub(occ.div(6).mul(1.35)), 0.12, 1))
          void v
        })
        return vec4(ao, z, 0, 1)
      })(),
    )

    // --- half-resolution reflections on the horizontal surfaces listed in config REFLECTORS
    quad(
      'ssr',
      Fn(() => {
        const u: N = snap(uv()).toVar(),
          z: N = Z(u).toVar(),
          out: N = vec4(0).toVar()
        If(z.lessThan(70), () => {
          const p: N = viewPos(u, z).toVar(),
            w: N = U.cam.mul(vec4(p, 1)).xyz.toVar()
          let on: N = w.y.lessThan(-1e5)
          for (const f of REFLECTORS)
            on = on.or(
              abs(w.y.sub(f.y))
                .lessThan(0.014)
                .and(w.x.greaterThan(f.x0))
                .and(w.x.lessThan(f.x1))
                .and(w.z.greaterThan(f.z0))
                .and(w.z.lessThan(f.z1)),
            )
          If(on, () => {
            const cell: N = floor(w.xz.div(0.4)),
              h: N = fract(sin(dot(cell, vec2(127.1, 311.7))).mul(43758.547)),
              h2: N = fract(sin(dot(cell.add(17.3), vec2(127.1, 311.7))).mul(43758.547))
            const j: N = noise(11.3),
              j2: N = noise(71.9),
              rough: N = float(0.016).add(h2.mul(0.01))
            const nw: N = normalize(
                vec3(
                  h.sub(0.5).mul(0.0022).add(j.sub(0.5).mul(rough)),
                  1,
                  h2.sub(0.5).mul(0.0022).add(j2.sub(0.5).mul(rough).mul(1.6)),
                ),
              ),
              n: N = normalize(U.view.mul(vec4(nw, 0)).xyz)
            const v: N = normalize(p),
              r: N = normalize(reflect(v, n)).toVar(),
              nv: N = clamp(dot(n, v.negate()), 0, 1)
            const F: N = pow(nv.oneMinus(), 5).mul(0.86).add(0.045)
            const k: N = F.mul(h2.mul(-0.22).add(0.98))
            const t: N = float(0.06).toVar(),
              dt: N = float(0.1).toVar(),
              hit: N = float(0).toVar(),
              prev: N = float(0).toVar()
            t.addAssign(j.mul(0.1))
            Loop(28, () => {
              const q: N = p.add(r.mul(t)).toVar()
              If(q.z.greaterThan(-0.05), () => {
                Break()
              })
              const s: N = project(q).toVar()
              If(s.x.lessThan(0).or(s.x.greaterThan(1)).or(s.y.lessThan(0)).or(s.y.greaterThan(1)), () => {
                Break()
              })
              const dz: N = q.z.negate().sub(Z(s))
              If(dz.greaterThan(0.01).and(dz.lessThan(dt.mul(1.4).add(0.18))), () => {
                hit.assign(1)
                Break()
              })
              prev.assign(t)
              dt.mulAssign(1.19)
              t.addAssign(dt)
            })
            If(hit.greaterThan(0.5), () => {
              const lo: N = prev.toVar(),
                hi: N = t.toVar()
              for (let i = 0; i < 4; i++) {
                const m: N = lo.add(hi).mul(0.5).toVar(),
                  q: N = p.add(r.mul(m))
                const deep: N = q.z.negate().greaterThan(Z(project(q)))
                hi.assign(select(deep, m, hi))
                lo.assign(select(deep, lo, m))
              }
              const s: N = project(p.add(r.mul(hi))).toVar(),
                e: N = min(s, s.oneMinus()),
                c: N = T2(rt.main.textures[0], s).rgb
              out.assign(
                vec4(
                  min(c, vec3(9)),
                  k
                    .mul(smoothstep(0, 0.07, e.x))
                    .mul(smoothstep(0, 0.05, e.y))
                    .mul(smoothstep(70, 40, z)),
                ),
              )
            })
          })
        })
        return out
      })(),
    )
    const T2 = (t: THREE.Texture, u: N): N => (texture(t, u) as N).level(0)

    // --- composite: AO is bilaterally upsampled and leaves emitters alone
    quad(
      'comp',
      Fn(() => {
        const u: N = uv().toVar(),
          c: N = T2(rt.main.textures[0], u).rgb.toVar(),
          z: N = Z(u).toVar(),
          hp: N = U.px.mul(2)
        const base: N = floor(u.div(hp).sub(0.5)),
          f: N = u.div(hp).sub(0.5).sub(base),
          s: N = float(0).toVar(),
          wt: N = float(0).toVar(),
          refl: N = vec4(0).toVar()
        for (const [x, y] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ]) {
          const q: N = base.add(vec2(x + 0.5, y + 0.5)).mul(hp),
            a: N = T('ao', q),
            b: N = (x ? f.x : f.x.oneMinus()).mul(y ? f.y : f.y.oneMinus()),
            w: N = b.add(0.02).div(abs(a.g.sub(z)).div(z).mul(60).add(0.02))
          s.addAssign(a.r.mul(w))
          wt.addAssign(w)
        }
        const lum: N = luminance(c),
          ao: N = mix(s.div(wt), 1, smoothstep(0.9, 2.2, lum))
        c.mulAssign(mix(vec3(ao), vec3(1), vec3(0.1, 0.085, 0.07).mul(ao.oneMinus()))) // slight colour bleed keeps creases from going dead black
        for (const [x, y, w] of [
          [0, 0, 0.4],
          [1, 0.6, 0.15],
          [-1, -0.6, 0.15],
          [0.6, -1.4, 0.15],
          [-0.6, 1.4, 0.15],
        ])
          refl.addAssign(T('ssr', u.add(vec2(x, y).mul(hp))).mul(w))
        const own: N = T('ssr', u).a
        c.addAssign(refl.rgb.mul(min(refl.a, own.mul(1.6).add(0.01))).mul(mix(ao, 1, 0.5)))
        return vec4(c, 1)
      })(),
    )

    // --- temporal resolve
    const pack = (c: N): N => c.div(max(c.r, max(c.g, c.b)).add(1)),
      unpack = (c: N): N => c.div(max(float(1).sub(max(c.r, max(c.g, c.b))), 0.004))
    const ycc = (c: N): N => vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))),
      rgb = (c: N): N => vec3(c.x.add(c.y).sub(c.z), c.x.add(c.z), c.x.sub(c.y).sub(c.z))
    this.hist = texture(rt.b.texture, uv())
    const H = (u: N): N => pack(max(this.hist.sample(u).level(0).rgb, vec3(0)))
    quad(
      'traa',
      Fn(() => {
        const u: N = uv().toVar(),
          m1: N = vec3(0).toVar(),
          m2: N = vec3(0).toVar(),
          cur: N = vec3(0).toVar(),
          near: N = float(1e4).toVar(),
          at: N = vec2(0).toVar()
        for (let y = -1; y <= 1; y++)
          for (let x = -1; x <= 1; x++) {
            const o: N = vec2(x, y).mul(U.px),
              c: N = ycc(pack(T('comp', u.add(o)).rgb)).toVar(),
              z: N = Z(u.add(o))
            m1.addAssign(c)
            m2.addAssign(c.mul(c))
            if (!x && !y) cur.assign(c)
            at.assign(select(z.lessThan(near), o, at))
            near.assign(min(near, z))
          }
        const mean: N = m1.div(9),
          sd: N = sqrt(max(m2.div(9).sub(mean.mul(mean)), 0)).mul(1.25)
        const v: N = T2(rt.main.textures[1], u.add(at)).xy,
          prev: N = u.sub(v.mul(vec2(0.5, -0.5))).toVar()
        // 5-tap Catmull-Rom
        const size: N = vec2(1).div(U.px),
          sp: N = prev.mul(size),
          tc: N = floor(sp.sub(0.5)).add(0.5),
          f: N = sp.sub(tc).toVar()
        const w0: N = f.mul(f.mul(f.mul(-0.5).add(1)).sub(0.5)),
          w1: N = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1),
          w2: N = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5)),
          w3: N = f.mul(f).mul(f.mul(0.5).sub(0.5)),
          w12: N = w1.add(w2)
        const t0: N = tc.sub(1).mul(U.px),
          t3: N = tc.add(2).mul(U.px),
          t12: N = tc.add(w2.div(w12)).mul(U.px)
        const k = [w12.x.mul(w0.y), w0.x.mul(w12.y), w12.x.mul(w12.y), w3.x.mul(w12.y), w12.x.mul(w3.y)],
          ks: N = k[0].add(k[1]).add(k[2]).add(k[3]).add(k[4])
        let hc: N = H(vec2(t12.x, t0.y))
          .mul(k[0])
          .add(H(vec2(t0.x, t12.y)).mul(k[1]))
          .add(H(vec2(t12.x, t12.y)).mul(k[2]))
          .add(H(vec2(t3.x, t12.y)).mul(k[3]))
          .add(H(vec2(t12.x, t3.y)).mul(k[4]))
          .div(ks)
        hc = ycc(max(hc, vec3(0)))
        const dl: N = hc.sub(mean),
          un: N = abs(dl).div(max(sd, vec3(1e-4))),
          mx: N = max(un.x, max(un.y, un.z)),
          clipped: N = mean.add(dl.div(max(mx, 1)))
        const off: N = step(0, prev.x).mul(step(prev.x, 1)).mul(step(0, prev.y)).mul(step(prev.y, 1))
        const a: N = max(U.blend, off.oneMinus())
        return vec4(unpack(max(rgb(mix(clipped, cur, a)), vec3(0))), 1)
      })(),
    )

    // --- short shutter: 180 degrees would smear, a photograph is nearer 1/125 s
    const res = (this.resolved = texture(rt.a.texture, uv()) as N)
    quad(
      'shutter',
      Fn(() => {
        const u: N = uv(),
          v: N = T2(rt.main.textures[1], u).xy.mul(vec2(0.5, -0.5)).mul(0.3).toVar(),
          l: N = length(v),
          c: N = vec3(0).toVar()
        v.mulAssign(min(1, float(0.02).div(max(l, 1e-5))))
        for (const k of [-0.5, -0.25, 0, 0.25, 0.5]) c.addAssign(res.sample(u.add(v.mul(k))).level(0).rgb)
        return vec4(c.div(5), 1)
      })(),
    )

    // --- lens: circle of confusion of a thin lens, gathered over a disc. A sharp edge in front does not bleed into the blur behind it
    // Nearer than the focus everything stays sharp, as in a view of a street or hall; LENS.near blurs it too, as in a portrait
    const nearBlur = (LENS as { near?: number }).near ?? 0
    const lensZ = (u: N): N => {
      const off: N = Z(u).sub(LENS.focus).div(max(Z(u), 0.1))
      return max(clamp(off, 0, 1).mul(LENS.blur), clamp(off.negate(), 0, 1.6).mul(nearBlur)).div(U.px.y)
    }
    quad(
      'lens',
      Fn(() => {
        const u: N = uv().toVar(),
          z: N = Z(u).toVar(),
          own: N = lensZ(u).toVar(),
          sum: N = T('sharp', u).rgb.toVar(),
          n: N = float(1).toVar(),
          turn: N = noise(7.1).mul(Math.PI * 2).toVar(),
          reach = float(Math.max(LENS.blur, nearBlur * 1.6)).div(U.px.y)
        Loop({ start: 0, end: 44, type: 'int', condition: '<' } as never, (({ i }: N) => {
          const r: N = sqrt(float(i).add(0.5).div(44)).mul(reach).toVar(),
            a: N = float(i).mul(2.399963).add(turn),
            q: N = u.add(vec2(cos(a), sin(a)).mul(r).mul(U.px)).toVar(),
            size: N = lensZ(q).toVar()
          size.assign(select(Z(q).greaterThan(z), min(size, own.mul(2)), size))
          const c: N = min(T('sharp', q).rgb, vec3(24))
          sum.addAssign(mix(sum.div(n), c, smoothstep(r.sub(0.5), r.add(0.5), size)))
          n.addAssign(1)
        }) as never)
        return vec4(sum.div(n), 1)
      })(),
    )

    // --- bloom pyramid
    const src = (this.bsrc = texture(rt.clean.texture, uv()) as N),
      hi = (this.bhi = texture(rt.d4.texture, uv()) as N)
    const down = (first: boolean): N =>
      Fn(() => {
        const u: N = uv(),
          s = (x: number, y: number): N => {
            const c: N = src.sample(u.add(vec2(x, y).mul(U.src))).level(0).rgb
            if (!first) return c
            const q: N = min(c, vec3(10)),
              l: N = max(q.r, max(q.g, q.b))
            return q.mul(smoothstep(0.8, 1.6, l))
          }
        return vec4(
          s(0, 0)
            .mul(0.25)
            .add(s(-1, -1).add(s(1, -1)).add(s(-1, 1)).add(s(1, 1)).mul(0.125))
            .add(s(-2, 0).add(s(2, 0)).add(s(0, -2)).add(s(0, 2)).mul(0.0625)),
          1,
        )
      })()
    quad('down0', down(true))
    quad('down', down(false))
    quad(
      'up',
      Fn(() => {
        const u: N = uv(),
          s = (x: number, y: number): N => hi.sample(u.add(vec2(x, y).mul(U.src))).level(0).rgb
        return vec4(
          src
            .sample(u)
            .level(0)
            .rgb.add(
              s(0, 0)
                .mul(0.25)
                .add(s(1, 0).add(s(-1, 0)).add(s(0, 1)).add(s(0, -1)).mul(0.125))
                .add(s(1, 1).add(s(-1, 1)).add(s(1, -1)).add(s(-1, -1)).mul(0.0625))
                .mul(0.85),
            ),
          1,
        )
      })(),
    )

    // --- the eye: mean brightness (log) of the picture, more weight in the middle, carried from frame to frame in one pixel
    const seen = (this.seen = texture(rt.e1.texture, uv()) as N),
      expo = (this.expo = texture(rt.e0.texture, uv()) as N)
    quad(
      'eye',
      Fn(() => {
        const s: N = float(0).toVar()
        let w = 0
        for (let y = 0; y < 8; y++)
          for (let x = 0; x < 12; x++) {
            const u = (x + 0.5) / 12,
              v = (y + 0.5) / 8,
              k = Math.exp(-((u - 0.5) ** 2 + (v - 0.5) ** 2) * 3)
            w += k
            s.addAssign(TSL.log(max(luminance(T('clean', vec2(u, v)).rgb), 0.002)).mul(k))
          }
        return vec4(mix(seen.sample(vec2(0.5)).level(0).r, s.div(w), U.eye), 0, 0, 1)
      })(),
    )

    // --- the print
    const curve = (x: N): N => {
      // photographic toe and shoulder (Uchimura parameters)
      const a = 1.02,
        m = 0.22,
        l = 0.36,
        c = 1.2,
        l0 = ((1 - m) * l) / a,
        S0 = m + l0,
        S1 = m + a * l0,
        C2 = a / (1 - S1)
      const w0: N = smoothstep(0, m, x).oneMinus(),
        w2: N = step(m + l0, x),
        w1: N = float(1).sub(w0).sub(w2)
      return pow(x.div(m), vec3(c))
        .mul(m)
        .mul(w0)
        .add(x.sub(m).mul(a).add(m).mul(w1))
        .add(
          float(1)
            .sub(exp(x.sub(S0).mul(-C2)).mul(1 - S1))
            .mul(w2),
        )
    }
    quad(
      'film',
      Fn(() => {
        const c0: N = uv().mul(2).sub(1),
          asp: N = U.tan.x.div(U.tan.y),
          r2: N = dot(c0.mul(vec2(asp, 1)), c0.mul(vec2(asp, 1)))
            .div(asp.mul(asp).add(1))
            .toVar()
        const w: N = c0.mul(float(0.982).add(r2.mul(0.018))),
          u: N = w.mul(0.5).add(0.5),
          ca: N = c0.mul(r2).mul(0.00055)
        const s = (o: N): N => T('clean', u.add(o)).rgb
        const c: N = vec3(s(ca).r, s(vec2(0)).g, s(ca.negate()).b).toVar()
        const soft: N = s(vec2(1, 0).mul(U.px))
          .add(s(vec2(-1, 0).mul(U.px)))
          .add(s(vec2(0, 1).mul(U.px)))
          .add(s(vec2(0, -1).mul(U.px)))
          .mul(0.25)
        c.assign(
          max(
            c.add(
              c
                .sub(soft)
                .mul(clamp(float(1).sub(luminance(c).mul(0.4)), 0, 1))
                .mul(0.22),
            ),
            vec3(0),
          ),
        ) // restores the MTF lost to resampling
        c.addAssign(T('u0', u).rgb.mul(mix(0.036, 0.05, nightMix)))
        c.mulAssign(float(1).sub(r2.mul(r2).mul(0.34)).sub(r2.mul(0.06))) // cos^4-like falloff
        c.mulAssign(mix(1.42, 1.62, nightMix))
        c.mulAssign(mix(vec3(1.012, 1, 0.985), vec3(0.985, 1, 1.02), nightMix))
        // half of the difference to a normally lit room is taken back: dark rooms stay darker than bright ones
        if (LIGHT.adapt) c.mulAssign(clamp(exp(float(Math.log(0.26)).sub(nightMix.mul(LIGHT.sun?.evening ? 1.1 : 0)).sub(expo.sample(vec2(0.5)).level(0).r).mul(0.6)), 0.12, 5))
        const y: N = luminance(c)
        c.assign(mix(c, vec3(y), smoothstep(0.7, 5, y).mul(0.55)))
        const t: N = curve(c).toVar(),
          l: N = luminance(t)
        t.assign(mix(vec3(l), t, mix(0.91, 0.88, nightMix)))
        t.addAssign(vec3(0.0042, 0.0056, 0.0072).mul(smoothstep(0.24, 0, l)))
        if (Optics.peak > 1) t.mulAssign(smoothstep(0.9, 7, y).mul(Optics.peak - 1).add(1)) // lamps and glints leave paper white behind
        const e: N = (sRGBTransferOETF(clamp(t, 0, Optics.peak)) as N).toVar(),
          px: N = floor(uv().div(U.px).div(U.pr)),
          g = (o: number): N => ign(px.add(U.seed.mul(3.37).add(o)))
        const grain: N = g(0).add(g(41.7)).add(g(97.1)).div(3).sub(0.5)
        return vec4(
          e.add(
            grain
              .mul(mix(0.034, 0.05, nightMix))
              .mul(smoothstep(-0.1, 0.25, l))
              .mul(float(1).sub(l.mul(0.75))),
          ),
          1,
        )
      })(),
    )
  }
  private resolved: N

  /** Airborne dust: lit by the baked probes, so it goes dark in shadow with everything else. */
  private dust() {
    const n = 1900,
      g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.instanceCount = n
    const m = new NodeMaterial() as N,
      U = this.U,
      i: N = float(instanceIndex),
      h = (k: number): N => fract(sin(i.mul(k).add(k * 1.7)).mul(43758.547))
    const box = vec3(11, 4.2, 15),
      drift: N = vec3(
        sin(timeU.mul(0.13).add(h(3.1).mul(6))).mul(0.25),
        sin(timeU.mul(0.09).add(h(5.7).mul(6))).mul(0.16),
        timeU.mul(0.05).add(sin(timeU.mul(0.17).add(h(9.2).mul(6))).mul(0.2)),
      )
    const cam: N = U.cam.mul(vec4(0, 0, 0, 1)).xyz,
      w: N = mod(vec3(h(12.98), h(78.23), h(37.71)).mul(box).add(drift).sub(cam), box)
        .sub(box.mul(0.5))
        .add(cam)
    const vp: N = U.view.mul(vec4(w, 1)).xyz,
      d: N = max(vp.z.negate(), 0.05),
      size: N = h(4.4).mul(0.0009).add(0.0005),
      minS: N = d.mul(U.tan.y).mul(U.px.y).mul(1.15),
      s: N = max(size, minS)
    m.vertexNode = U.proj.mul(vec4(vp.add(vec3((positionGeometry as N).xy.mul(s), 0)), 1))
    const q: N = varying((positionGeometry as N).xy),
      vd: N = varying(d),
      dir: N = normalize(w.sub(cam)),
      phase: N = pow(clamp(dir.y.mul(0.5).add(0.5), 0, 1), 3)
        .mul(2.2)
        .add(0.25)
    const glow: N = varying(
      (Fn(() => (LIGHT.torch ? probeLight(w, vec3(0, 1, 0)).add(torchBeam(w)) : probeLight(w, vec3(0, 1, 0))))() as N)
        .mul(phase)
        .mul(size.div(s).pow(2))
        .mul(smoothstep(0.25, 0.9, d))
        .mul(smoothstep(8, 4, d)),
    )
    m.fragmentNode = vec4(
      glow
        .mul(smoothstep(1, 0.1, length(q)))
        .mul(0.75)
        .mul(step(vd, (texture(this.rt.z.texture, screenUV) as N).level(0).r)),
      1,
    )
    m.transparent = true
    m.blending = THREE.AdditiveBlending
    m.depthTest = m.depthWrite = false
    m.fog = false
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false
    this.scene2.add(mesh)
  }

  /** The eye adapts at once in photographs, then stays; while walking it needs a second or two. */
  adaptation = 1
  resize(w: number, h: number, pr: number) {
    this.w = Math.max(8, Math.round(w * pr))
    this.h = Math.max(8, Math.round(h * pr))
    this.U.pr.value = Math.max(1, Math.round(pr))
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(this.w, this.h, false)
    const H = [Math.ceil(this.w / 2), Math.ceil(this.h / 2)]
    for (const k of ['main', 'z', 'comp', 'a', 'b', 'clean', 'sharp']) this.rt[k].setSize(this.w, this.h)
    this.rt.ao.setSize(H[0], H[1])
    this.rt.ssr.setSize(H[0], H[1])
    let x = H[0],
      y = H[1]
    for (let i = 0; i < 5; i++) {
      this.rt['d' + i].setSize(x, y)
      this.rt['u' + i].setSize(x, y)
      x = Math.max(1, x >> 1)
      y = Math.max(1, y >> 1)
    }
    this.U.px.value.set(1 / this.w, 1 / this.h)
    this.reset()
  }
  reset() {
    this.still = 0
  }
  /** Renders the finished film pass off-screen and returns top-down RGBA8 (width must be a multiple of 64). */
  async snapshot() {
    const t = new RenderTarget(this.w, this.h, {
        depthBuffer: false,
        type: THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
      } as never),
      r = this.renderer
    r.setRenderTarget(t)
    this.quads.film.render(r as never)
    r.setRenderTarget(null)
    const d = new Uint8ClampedArray(((await r.readRenderTargetPixelsAsync(t, 0, 0, this.w, this.h)) as Uint8Array).slice()),
      row = this.w * 4
    t.dispose()
    if (!(r.backend as N).isWebGPUBackend)
      for (let y = 0; y < this.h >> 1; y++) {
        const a = d.slice(y * row, y * row + row),
          o = (this.h - 1 - y) * row
        d.copyWithin(y * row, o, o + row)
        d.set(a, o)
      }
    return d
  }

  render(moving: boolean) {
    const { renderer: r, camera: c, U, rt } = this
    this.frame++
    this.still = moving ? Math.min(this.still, 5) + 1 : this.still + 1
    const j = HALTON[this.frame % 8]
    c.clearViewOffset()
    c.updateProjectionMatrix()
    const up = shiftOf(c) * 0.5 * this.h
    if (up) c.setViewOffset(this.w, this.h, 0, -up, this.w, this.h)
    this.plain.copy(c.projectionMatrix)
    U.up.value = this.plain.elements[9]
    U.tan.value.set(1 / this.plain.elements[0], 1 / this.plain.elements[5])
    U.proj.value.copy(this.plain)
    c.setViewOffset(this.w, this.h, j[0], j[1] - up, this.w, this.h)
    c.updateMatrixWorld()
    U.invP.value.copy(c.projectionMatrixInverse)
    U.cam.value.copy(c.matrixWorld)
    U.view.value.copy(c.matrixWorldInverse)
    U.seed.value = this.frame % 64
    U.blend.value = Math.max(moving ? 0.1 : 0.05, 1 / this.still)

    r.setMRT(this.mrtNode)
    r.setRenderTarget(rt.main)
    r.render(this.scene, c)
    r.setMRT(null)
    const pass = (q: string, to: string | null, sw = this.w, sh = this.h) => {
      U.src.value.set(1 / sw, 1 / sh)
      r.setRenderTarget(to ? rt[to] : null)
      this.quads[q].render(r as never)
    }
    pass('z', 'z')
    pass('ao', 'ao', rt.ao.width, rt.ao.height)
    pass('ssr', 'ssr', rt.ssr.width, rt.ssr.height)
    pass('comp', 'comp')
    const now = this.frame & 1 ? 'a' : 'b',
      old = this.frame & 1 ? 'b' : 'a'
    this.hist.value = rt[old].texture
    pass('traa', now)
    this.resolved.value = rt[now].texture
    pass('shutter', LENS.blur > 0 ? 'sharp' : 'clean')
    if (LENS.blur > 0) pass('lens', 'clean')
    const auto = r.autoClear
    r.autoClear = false
    r.setRenderTarget(rt.clean)
    r.render(this.scene2, c)
    r.autoClear = auto
    if (LIGHT.adapt) {
      const to = this.frame & 1 ? 'e0' : 'e1'
      this.seen.value = rt[to === 'e0' ? 'e1' : 'e0'].texture
      U.eye.value = this.still < 3 && this.adaptation === 1 ? 1 : this.adaptation
      pass('eye', to, 1, 1)
      this.expo.value = rt[to].texture
    }
    this.bsrc.value = rt.clean.texture
    pass('down0', 'd0')
    for (let i = 1; i < 5; i++) {
      this.bsrc.value = rt['d' + (i - 1)].texture
      pass('down', 'd' + i, rt['d' + (i - 1)].width, rt['d' + (i - 1)].height)
    }
    this.bhi.value = rt.d4.texture
    for (let i = 3; i >= 0; i--) {
      this.bsrc.value = rt['d' + i].texture
      pass('up', 'u' + i, rt['d' + (i + 1)].width, rt['d' + (i + 1)].height)
      this.bhi.value = rt['u' + i].texture
    }
    pass('film', null)
  }
}
