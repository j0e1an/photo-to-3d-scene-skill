// The places assets come from. All are free, need no account and state a licence that allows any use:
//   (no prefix)  Poly Haven                CC0        models, textures, skies
//   acg_         ambientCG                 CC0        textures, skies
//   abo_         Amazon Berkeley Objects   CC BY 4.0  6,400 modern furniture and household models
//   gso_         Google Scanned Objects    CC BY 4.0  1,000 scanned household goods, toys, shoes, packets
// CC BY needs the credit line that `npm run add` writes into CREDITS.md: keep it in what you publish.
import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as PH from './polyhaven.mjs'
import { get, getJson, kept, putGltf, readObj, shrink, slimGlb, unzip, write } from './convert.mjs'

const ACG = 'https://ambientcg.com/',
  ABO = 'https://amazon-berkeley-objects.s3.amazonaws.com/',
  GSO = 'https://fuel.gazebosim.org/1.0/GoogleResearch/models'

const polyhaven = {
  name: 'Poly Haven',
  licence: 'CC0',
  prefix: '',
  kinds: ['model', 'texture', 'sky'],
  page: (id) => `https://polyhaven.com/a/${id}`,
  async list(kind) {
    return Object.entries(await PH.catalogue(kind)).map(([id, v]) => ({
      id,
      title: v.name,
      tags: [...(v.tags ?? []), ...(v.categories ?? []), v.category ?? ''].join(' '),
      text: v.description ?? '',
      size: kind === 'model' ? PH.size(v) : v.dimensions?.slice(0, 2).map((n) => Math.round(n) / 1000),
      tris: v.polycount ?? 0,
      about: kind === 'sky' ? [v.attributes?.time_of_day, v.attributes?.weather, v.attributes?.environment].filter(Boolean).join(', ') : (v.attributes?.condition ?? []).join(', '),
      thumb: v.thumbnail_url,
      rank: v.download_count ?? 0,
    }))
  },
  model: (id) => PH.fetchModel(id),
  texture: (id) => PH.fetchTexture(id),
  sky: (id) => PH.fetchSky(id),
}

const ambientcg = {
  name: 'ambientCG',
  licence: 'CC0',
  prefix: 'acg_',
  kinds: ['texture', 'sky'],
  page: (id) => `https://ambientcg.com/a/${id.slice(4)}`,
  // this server searches by itself
  async list(kind, search) {
    const q = new URLSearchParams({ type: kind === 'sky' ? 'HDRI' : 'Material', q: search, sort: 'Popular', limit: '40', include: 'imageData,dimensionsData,tagData' })
    const d = await getJson(`${ACG}api/v2/full_json?${q}`)
    return d.foundAssets.map((a) => ({
      id: 'acg_' + a.assetId,
      title: a.displayName,
      tags: (a.tags ?? []).join(' '),
      text: search, // it was found by these words
      size: a.dimensionX > 0 ? [a.dimensionX / 100, a.dimensionY / 100] : null,
      tris: 0,
      about: (a.tags ?? []).filter((t) => /^(clean|worn|old|new|dirty|modern|polished|rough|smooth|day|night|overcast|clear)$/.test(t)).join(', '),
      thumb: a.previewImage?.['256-JPG-FFFFFF'],
      rank: a.downloadCount ?? 0,
    }))
  },
  async texture(id) {
    const n = id.slice(4),
      zip = unzip(await get(`${ACG}get?file=${n}_1K-JPG.zip`)),
      pick = (end) => Object.entries(zip).find(([f]) => f.endsWith(end))?.[1]
    for (const [k, end] of Object.entries({ diff: '_Color.jpg', nor: '_NormalGL.jpg', rough: '_Roughness.jpg' })) {
      const data = pick(end)
      if (!data) throw new Error(`${id} has no ${k} map: choose another texture`)
      write(`public/tex/${id}_${k}.jpg`, data())
    }
  },
  async sky(id) {
    const zip = unzip(await get(`${ACG}get?file=${id.slice(4)}_4K.zip`)),
      jpg = Object.entries(zip).find(([f]) => /TONEMAPPED\.jpg$/.test(f))?.[1]
    if (!jpg) throw new Error(`${id} has no picture: choose another`)
    write(`public/photo/${id}.jpg`, (await shrink([jpg()], 4080, 2040))[0])
  },
}

const amazon = {
  name: 'Amazon Berkeley Objects',
  licence: 'CC BY 4.0',
  prefix: 'abo_',
  kinds: ['model'],
  page: () => 'https://amazon-berkeley-objects.s3.amazonaws.com/index.html',
  by: 'Amazon.com; data set by M. Guillaumin, T. Dideriksen, K. Deng, H. Arora, J. Collins, J. Malik; textures reduced',
  index: () => JSON.parse(gunzipSync(readFileSync('scripts/abo-index.json.gz'))),
  async list() {
    return Object.entries(this.index()).map(([id, [title, type, colour, , pic, w, h, d, k]]) => ({
      id: 'abo_' + id,
      title: title.replace(/^(amazon brand|amazonbasics|amazon basics)\s*[–-]?\s*/i, ''),
      tags: `${type} ${colour} modern clean`,
      text: '',
      size: [w, h, d],
      tris: k * 1000,
      about: `${type}, ${colour}`,
      thumb: `${ABO}images/small/${pic}`,
      rank: 0,
    }))
  },
  async model(id) {
    const row = this.index()[id.slice(4)]
    return slimGlb(id, await get(`${ABO}3dmodels/original/${row[3]}`))
  },
}

const google = {
  name: 'Google Scanned Objects',
  licence: 'CC BY 4.0',
  prefix: 'gso_',
  kinds: ['model'],
  page: (id) => `https://app.gazebosim.org/GoogleResearch/fuel/models/${id.slice(4)}`,
  by: 'Google Research; textures reduced',
  async list() {
    const all = await kept('gso', async () => {
      const out = []
      for (let p = 1; p < 40; p += 4) {
        const pages = await Promise.all([0, 1, 2, 3].map((i) => getJson(`${GSO}?per_page=100&page=${p + i}`, 3, true)))
        for (const v of pages.flat()) if (v?.name && /^[\w-]+$/.test(v.name) && /Attribution 4\.0/.test(v.license_name)) out.push([v.name, (v.description ?? '').slice(0, 160), v.categories ?? [], v.downloads])
        if (pages.some((v) => !v?.length)) break
      }
      if (!out.length) throw new Error('empty answer')
      return out
    })
    return all.map(([n, text, cats, rank]) => ({
      id: 'gso_' + n,
      title: n.replace(/_/g, ' '),
      tags: cats.join(' '),
      text,
      size: null,
      tris: 0,
      about: cats.join(', '),
      thumb: `${GSO}/${n}/tip/files/thumbnails/0.jpg`,
      rank,
    }))
  },
  async model(id) {
    const at = `${GSO}/${id.slice(4)}/tip/files`,
      [obj, png] = await Promise.all([get(`${at}/meshes/model.obj`), get(`${at}/materials/textures/texture.png`)])
    return putGltf(id, readObj(obj.toString('utf8')), (await shrink([png], 1024))[0])
  },
}

export const SOURCES = [polyhaven, ambientcg, amazon, google]
export const KINDS = ['model', 'texture', 'sky']
export const sourceOf = (id) => SOURCES.find((s) => s.prefix && id.startsWith(s.prefix)) ?? polyhaven
export const credit = (id, kind, title) => {
  const s = sourceOf(id)
  return `- ${title} (${kind}), ${s.licence === 'CC0' ? 'CC0' : `[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), ${s.by}`}, [${s.name}](${s.page(id)}).`
}
/** Downloads one asset unless it is already there. Models return { file, alpha? }. */
export async function fetchAsset(kind, id) {
  const s = sourceOf(id)
  if (!s.kinds.includes(kind)) throw new Error(`${s.name} has no ${kind}s`)
  const there = { texture: `public/tex/${id}_rough.jpg`, sky: `public/photo/${id}.jpg`, model: s === polyhaven ? '' : `public/models/${id}/${id}.gltf` }[kind]
  if (there && existsSync(there)) return { file: `models/${id}/${id}.gltf` }
  return s[kind](id)
}
