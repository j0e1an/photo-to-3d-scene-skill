// GPU path tracer for the irradiance lattice. Runs in a page; scripts/bake.mjs drives it and saves the result.
//
// Every texel is one path. Columns 0..DIRS-1 leave the probe along a golden spiral and bounce diffusely up to
// four times; the remaining columns sample the area lights straight from the probe. Light sampling uses
// resampled importance sampling with one real BVH shadow ray per estimate. Both moods share the same paths.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { BVHShaderGLSL, FloatVertexAttributeTexture, MeshBVH, MeshBVHUniformStruct, SAH } from 'three-mesh-bvh'
import { buildMoving, buildStatic } from '../src/scene'
import { loadPrintAssets } from '../src/prints'
import { GRID, LEVELS, bakeCell } from '../src/config'
import type { Builder, Bucket } from '../src/engine/kit'

const Q = new URLSearchParams(location.search), DIRS = +(Q.get('dirs') ?? 256), LIGHT = +(Q.get('lights') ?? 72), ROWS = 96
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)

function canvasMean(c: HTMLCanvasElement) {
  const t = document.createElement('canvas'); t.width = t.height = 24; const g = t.getContext('2d', { willReadFrequently: true })!; g.drawImage(c, 0, 0, 24, 24)
  const d = g.getImageData(0, 0, 24, 24).data, o = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) o[k] += lin(d[i + k] / 255) / 576; return o
}

function flatten(st: Builder) {
  const pos: number[] = [], alb: number[] = [], day: number[] = [], night: number[] = [], v = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3()
  const add = (b: Bucket, m?: THREE.Matrix4) => {
    const s = b.surf; if (s.kind === 'glass') return
    const mean = s.canvas ? canvasMean(s.canvas) : s.kind === 'brushed' ? [0.72, 0.72, 0.72] : [1, 1, 1], [ld, ln] = LEVELS[s.fixture ?? 'sign']
    for (let i = 0; i < b.idx.length; i += 3) {
      const p: number[] = []
      for (let k = 0; k < 3; k++) { const j = b.idx[i + k] * 3; v.set(b.pos[j], b.pos[j + 1], b.pos[j + 2]); if (m) v.applyMatrix4(m); p.push(v.x, v.y, v.z) }
      const a = b.idx[i], gain = b.gain[a], area = e1.set(p[3] - p[0], p[4] - p[1], p[5] - p[2]).cross(e2.set(p[6] - p[0], p[7] - p[1], p[8] - p[2])).length() / 2
      if (area < (gain > 0 ? 1e-6 : 6e-5)) continue // bolts and wire do not move light at this scale
      const metal = s.kind === 'paint' ? b.uv[a * 2 + 1] : s.metal, c = [0, 1, 2].map(k => Math.min(0.86, b.col[a * 3 + k] * mean[k]) * (1 - 0.35 * metal))
      const em = gain > 0 && !s.nee ? c.map(x => x * gain) : [0, 0, 0]
      pos.push(...p); for (let k = 0; k < 3; k++) { alb.push(c[0], c[1], c[2], 1); day.push(em[0] * ld[0], em[1] * ld[1], em[2] * ld[2], 1); night.push(em[0] * ln[0], em[1] * ln[1], em[2] * ln[2], 1) }
    }
  }
  for (const b of st.buckets.values()) add(b)
  for (const v of buildMoving()) if (v.bake) for (const b of v.b.buckets.values()) add(b) // in their rest pose
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const tex = (a: number[]) => { const t = new FloatVertexAttributeTexture(); t.updateFrom(new THREE.Float32BufferAttribute(a, 4)); return t }
  const bvh = new MeshBVHUniformStruct(); bvh.updateFrom(new MeshBVH(g, { strategy: SAH, targetLeafSize: 6 } as never))
  return { bvh, alb: tex(alb), day: tex(day), night: tex(night), tris: pos.length / 9 }
}

/**
 * Every lamp must be known to the light sampler. Two mistakes are easy to make and hard to see:
 *  - a bright surface without b.light(): paths find it only by luck, which leaves glowing smudges on walls and ceilings;
 *  - glow(..., nee = true) without b.light(): the lamp looks lit but gives no light at all.
 */
function auditLamps(st: Builder) {
  const out: string[] = [], c = new THREE.Vector3(), d = new THREE.Vector3()
  const gap = (p: THREE.Vector3) => st.lights.reduce((m, l) => { d.copy(p).sub(l.c); for (const e of [l.u, l.v]) { const h = e.length(), u = e.clone().normalize(), k = d.dot(u); d.addScaledVector(u, -Math.max(-h, Math.min(h, k))) } return Math.min(m, d.length()) }, 1e9)
  for (const b of st.buckets.values()) { if (!(b.surf.gain > 0)) continue
    for (let i = 0; i < b.idx.length; i += 3) {
      if (!b.surf.nee && b.gain[b.idx[i]] < 3) continue // dim panels are found often enough by chance
      c.set(0, 0, 0); for (let k = 0; k < 3; k++) { const j = b.idx[i + k] * 3; c.x += b.pos[j] / 3; c.y += b.pos[j + 1] / 3; c.z += b.pos[j + 2] / 3 }
      if (gap(c) > 0.35) { out.push(`${b.surf.nee ? 'nee = true but no b.light() beside it, so it gives no light' : 'bright lamp without b.light(), so it bakes as random smudges'}: fixture "${b.surf.fixture}", gain ${b.gain[b.idx[i]]}, near (${c.toArray().map(v => v.toFixed(2)).join(', ')})`); break }
    }
  }
  return out
}

let zs: number[] = []
function lightTable(st: Builder) {
  // sorted along the hall, so a window of indices is a neighbourhood of lights
  st.lights.sort((a, b) => a.c.z - b.c.z); zs = st.lights.map(l => l.c.z); const d = new Float32Array(st.lights.length * 6 * 4)
  st.lights.forEach((l, i) => { const [a, n] = LEVELS[l.fixture]; d.set([...l.c.toArray(), 0, ...l.u.toArray(), 0, ...l.v.toArray(), 4 * l.u.length() * l.v.length(), ...l.n.toArray(), 0, ...l.rad.map((r, k) => r * a[k]), 0, ...l.rad.map((r, k) => r * n[k]), 0], i * 24) })
  const t = new THREE.DataTexture(d, 6, st.lights.length, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t
}

const FRAG = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; precision highp isampler2D;
${BVHShaderGLSL.common_functions}
${BVHShaderGLSL.bvh_struct_definitions}
${BVHShaderGLSL.bvh_ray_functions}
layout(location = 0) out vec4 oDay; layout(location = 1) out vec4 oNight;
uniform BVH bvh; uniform sampler2D tAlb, tDay, tNight, tLight, tProbe; uniform int nLight, nDir, first, HW; uniform vec2 zRange; uniform int zBin[256];
uint st;
float rnd() { st = st * 747796405u + 2891336453u; uint w = ((st >> ((st >> 28u) + 4u)) ^ st) * 277803737u; return float((w >> 22u) ^ w) / 4294967296.0; }
bool hitScene(vec3 o, vec3 d, out uvec4 f, out vec3 n, out float side, out float t) { vec3 b; f = uvec4(0u); n = vec3(0.0); side = 1.0; t = 0.0; return bvhIntersectFirstHit(bvh, o, d, f, n, b, side, t); }
// direct light at p (n = 0 for a probe): RIS over 8 light points, then one shadow ray
void direct(vec3 p, vec3 n, bool surf, out vec3 d, out vec3 g, out vec3 l) {
  float sum = 0.0, ph = 0.0; vec3 fd = vec3(0.0), fg = vec3(0.0), q = p; d = g = vec3(0.0); l = vec3(0.0, 1.0, 0.0);
  int c0 = zBin[clamp(int((p.z - zRange.x) / (zRange.y - zRange.x) * 256.0), 0, 255)], w0 = clamp(c0 - HW, 0, max(0, nLight - 2 * HW - 1)), wn = 2 * HW + 1;
  for (int i = 0; i < 8; i++) {
    int k = rnd() < 0.8 ? w0 + min(int(rnd() * float(wn)), wn - 1) : min(int(rnd() * float(nLight)), nLight - 1);
    float pk = 0.2 / float(nLight) + (k >= w0 && k < w0 + wn ? 0.8 / float(wn) : 0.0);
    vec4 v = texelFetch(tLight, ivec2(2, k), 0); vec3 ln = texelFetch(tLight, ivec2(3, k), 0).xyz;
    vec3 y = texelFetch(tLight, ivec2(0, k), 0).xyz + texelFetch(tLight, ivec2(1, k), 0).xyz * (rnd() * 2.0 - 1.0) + v.xyz * (rnd() * 2.0 - 1.0);
    vec3 e = y - p; float r2 = max(dot(e, e), 0.01); vec3 w = e / sqrt(r2);
    float G = max(-dot(w, ln), 0.0) / r2 * (surf ? max(dot(w, n), 0.0) : 1.0), inv = v.w / (8.0 * pk);
    vec3 a = texelFetch(tLight, ivec2(4, k), 0).rgb * G, b = texelFetch(tLight, ivec2(5, k), 0).rgb * G; float t = dot(a + b * 2.0, vec3(0.3, 0.5, 0.2)), wt = t * inv; sum += wt;
    if (wt > 0.0 && rnd() * sum <= wt) { fd = a; fg = b; ph = t; q = y; }
  }
  if (ph <= 0.0) return;
  vec3 e = q - p; float D = length(e); l = e / D; uvec4 f; vec3 hn; float side, t;
  if (hitScene(p, l, f, hn, side, t) && t < D - 0.05) return; // blocked (tolerance clears the tube and its reflector)
  d = fd * (sum / ph); g = fg * (sum / ph);
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy); int row = first + px.y; st = uint(row) * 9781u + uint(px.x) * 6271u + 26699u; rnd(); rnd();
  ivec2 ts = textureSize(tProbe, 0); vec3 p = texelFetch(tProbe, ivec2(row % ts.x, row / ts.x), 0).xyz;
  if (px.x >= nDir) { // light columns carry the direction (octahedral) in alpha
    vec3 l; direct(p, vec3(0.0), false, oDay.rgb, oNight.rgb, l); l /= abs(l.x) + abs(l.y) + abs(l.z); vec2 o = l.y >= 0.0 ? l.xz : (1.0 - abs(l.zx)) * vec2(l.x >= 0.0 ? 1.0 : -1.0, l.z >= 0.0 ? 1.0 : -1.0); oDay.a = o.x; oNight.a = o.y; return;
  }
  float y = 1.0 - (float(px.x) + 0.5) * 2.0 / float(nDir), a = float(px.x) * 2.39996323; vec3 dir = vec3(cos(a) * sqrt(1.0 - y * y), y, sin(a) * sqrt(1.0 - y * y));
  vec3 thr = vec3(1.0), L = vec3(0.0), N = vec3(0.0); float flag = 1.0;
  for (int b = 0; b < 4; b++) {
    uvec4 f; vec3 n; float side, t; if (!hitScene(p, dir, f, n, side, t)) break;
    if (side < 0.0) { if (b == 0) flag = t < 0.9 ? -1.0 : 0.0; break; }
    p += dir * t + n * 0.002; vec3 alb = texelFetch1D(tAlb, f.x).rgb; L += thr * texelFetch1D(tDay, f.x).rgb; N += thr * texelFetch1D(tNight, f.x).rgb;
    vec3 d, g, l; direct(p, n, true, d, g, l); thr *= alb; L += thr * d * 0.31830989; N += thr * g * 0.31830989;
    float z = rnd() * 2.0 - 1.0, h = rnd() * 6.2831853; dir = normalize(n * 1.0001 + vec3(sqrt(1.0 - z * z) * vec2(cos(h), sin(h)), z));
  }
  oDay = vec4(min(L, vec3(40.0)), flag); oNight = vec4(min(N, vec3(40.0)), flag);
}`

async function bake() {
  const t0 = performance.now(); await loadPrintAssets(); const { b } = buildStatic(), S = flatten(b), { nx, ny, nz, pitch, origin: o } = GRID, total = nx * ny * nz
  console.log(`scene ${S.tris} triangles, ${b.lights.length} area lights, BVH ready in ${((performance.now() - t0) / 1000).toFixed(1)} s`)
  const ids: number[] = [], where: number[] = []
  for (let k = 0; k < total; k++) { const x = o.x + (k % nx) * pitch, y = o.y + (Math.floor(k / nx) % ny) * pitch, z = o.z + Math.floor(k / (nx * ny)) * pitch; if (bakeCell(x, y, z)) { ids.push(k); where.push(x + 0.011, y + 0.013, z + 0.017, 1) } }
  if (!b.lights.length) throw new Error('no area lights: every luminaire needs b.light(...)')
  const zr: [number, number] = [o.z, o.z + (nz - 1) * pitch]
  const wrong = auditLamps(b); if (wrong.length) throw new Error('lamp audit failed\n  ' + wrong.join('\n  '))
  const pw = 1024, ph = Math.ceil(ids.length / pw), pd = new Float32Array(pw * ph * 4); pd.set(where); const tProbe = new THREE.DataTexture(pd, pw, ph, THREE.RGBAFormat, THREE.FloatType); tProbe.needsUpdate = true
  const r = new THREE.WebGLRenderer(), W = DIRS + LIGHT, rt = new THREE.WebGLRenderTarget(W, ROWS, { count: 2, type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: FRAG, depthTest: false, depthWrite: false, uniforms: { bvh: { value: S.bvh }, tAlb: { value: S.alb }, tDay: { value: S.day }, tNight: { value: S.night }, tLight: { value: lightTable(b) }, zBin: { value: Int32Array.from({ length: 256 }, (_, i) => { const z = zr[0] + ((i + 0.5) / 256) * (zr[1] - zr[0]); let k = 0; zs.forEach((v, j) => { if (Math.abs(v - z) < Math.abs(zs[k] - z)) k = j }); return k }) }, tProbe: { value: tProbe }, nLight: { value: b.lights.length }, nDir: { value: DIRS }, HW: { value: Math.min(12, (b.lights.length - 1) >> 1) }, zRange: { value: new THREE.Vector2(...zr) }, first: { value: 0 } } })
  const quad = new FullScreenQuad(m), buf = [0, 1].map(() => new Float32Array(W * ROWS * 4)), E = [0, 1].map(() => new Float32Array(total * 18)), ok = new Uint8Array(total)
  const dir = Array.from({ length: DIRS }, (_, i) => { const y = 1 - ((i + 0.5) * 2) / DIRS, a = i * 2.39996323, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q] }), kd = 4 / DIRS, kl = 1 / (Math.PI * LIGHT)
  for (let at = 0, tick = 0; at < ids.length; at += ROWS) {
    m.uniforms.first.value = at; r.setRenderTarget(rt); quad.render(r); for (const i of [0, 1]) r.readRenderTargetPixels(rt, 0, 0, W, ROWS, buf[i], undefined, i)
    for (let j = 0; j < ROWS && at + j < ids.length; j++) {
      const id = ids[at + j]; let back = 0
      for (let i = 0; i < W; i++) {
        const q = (j * W + i) * 4; let d: number[], k = kd
        if (i < DIRS) { d = dir[i]; if (buf[0][q + 3] < -0.5) back++ } else { const x = buf[0][q + 3], z = buf[1][q + 3], y = 1 - Math.abs(x) - Math.abs(z), c = y < 0 ? [(1 - Math.abs(z)) * (x >= 0 ? 1 : -1), y, (1 - Math.abs(x)) * (z >= 0 ? 1 : -1)] : [x, y, z], l = Math.hypot(c[0], c[1], c[2]) || 1; d = [c[0] / l, c[1] / l, c[2] / l]; k = kl }
        for (let a = 0; a < 3; a++) { const w = Math.abs(d[a]) * k, e = (id * 6 + a * 2 + (d[a] < 0 ? 1 : 0)) * 3; for (const s of [0, 1]) for (let c = 0; c < 3; c++) E[s][e + c] += buf[s][q + c] * w }
      }
      ok[id] = back < DIRS * 0.2 ? 1 : 0
    }
    if (tick++ % 60 === 0) { console.log(`${((at / ids.length) * 100).toFixed(0)}%  ${((performance.now() - t0) / 1000).toFixed(0)} s`); await new Promise(z => setTimeout(z)) }
  }
  if (!E.every(e => e.some(v => v > 0))) throw new Error('a mood baked completely black: check LEVELS and b.light(...)')
  const err = r.getContext().getError(); if (err) throw new Error('GL error ' + err)
  const out = E.map(e => pack(e, ok.slice())); const mean = E.map(e => { let s = 0, n = 0; for (let k = 0; k < total; k++) if (ok[k]) { s += e[k * 18 + 7]; n++ } return (s / n).toFixed(4) })
  console.log(`done in ${((performance.now() - t0) / 1000).toFixed(0)} s, ${ok.reduce((a, v) => a + v, 0)}/${total} open probes, mean up-facing irradiance active ${mean[0]} night ${mean[1]}`)
  return out
}

/** Fills buried probes from their open neighbours, then an edge-stopping 6-neighbour denoise, then half floats. */
function pack(e: Float32Array, ok: Uint8Array) {
  const { nx, ny, nz } = GRID, total = nx * ny * nz, step = [1, -1, nx, -nx, nx * ny, -nx * ny], near = (k: number) => { const x = k % nx, y = Math.floor(k / nx) % ny, z = Math.floor(k / (nx * ny)); return step.map((s, i) => ([x < nx - 1, x > 0, y < ny - 1, y > 0, z < nz - 1, z > 0][i] ? k + s : -1)) }
  const open = ok.slice()
  for (let it = 0; it < 6; it++) { const was = ok.slice(); for (let k = 0; k < total; k++) if (!was[k]) { const n = near(k).filter(j => j >= 0 && was[j]); if (!n.length) continue; for (let c = 0; c < 18; c++) e[k * 18 + c] = n.reduce((a, j) => a + e[j * 18 + c], 0) / n.length; ok[k] = 1 } else void 0 }
  const f = new Float32Array(e.length)
  for (let k = 0; k < total; k++) { const n = near(k); for (let l = 0; l < 6; l++) { const b = k * 18 + l * 3, lum = e[b] + e[b + 1] + e[b + 2]; let w = 1.6, s = [e[b] * w, e[b + 1] * w, e[b + 2] * w]
    for (const j of n) if (j >= 0 && open[j] === open[k]) { const q = j * 18 + l * 3, d = Math.abs(e[q] + e[q + 1] + e[q + 2] - lum) / (lum + 0.02), a = 1 / (1 + (d * 3.2) ** 2); w += a; for (let c = 0; c < 3; c++) s[c] += e[q + c] * a } for (let c = 0; c < 3; c++) f[b + c] = s[c] / w } }
  const h = new Uint16Array(total * 24), one = THREE.DataUtils.toHalfFloat(1)
  for (let k = 0; k < total; k++) { const x = k % nx, row = Math.floor(k / nx); for (let l = 0; l < 6; l++) { const i = (row * nx * 6 + l * nx + x) * 4; for (let c = 0; c < 3; c++) h[i + c] = THREE.DataUtils.toHalfFloat(f[k * 18 + l * 3 + c]); h[i + 3] = one } }
  return new Uint8Array(h.buffer)
}
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) }
Object.assign(window, { baked: bake().then(o => o.map(b64)) })
