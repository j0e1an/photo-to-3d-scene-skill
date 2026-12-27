// Talks to a ComfyUI image server on this computer or in the local network. Used by paint.mjs and sculpt.mjs.
// Address, the first that answers: the environment variable COMFYUI_URL, the file ~/.config/photoreal/comfyui-url, http://127.0.0.1:8188
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'

export const note = homedir() + '/.config/photoreal/comfyui-url',
  servers = () => [process.env.COMFYUI_URL, existsSync(note) ? readFileSync(note, 'utf8') : '', 'http://127.0.0.1:8188'].map((s) => (s ?? '').trim().replace(/\/$/, '')).filter(Boolean)
const json = async (url, body) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000), ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) }),
    t = await r.text()
  if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 300)}`)
  return JSON.parse(t)
}
export const files = async (url, node, field) => {
  const v = (await json(`${url}/object_info/${node}`).catch(() => ({})))[node]?.input?.required?.[field]
  return Array.isArray(v?.[0]) ? v[0] : (v?.[1]?.options ?? [])
}
/** Finds a model on the server that this script knows how to use. */
async function painter(url) {
  const [unets, clips, vaes] = await Promise.all([files(url, 'UNETLoader', 'unet_name'), files(url, 'CLIPLoader', 'clip_name'), files(url, 'VAELoader', 'vae_name')]),
    pick = (l, re) => l.find((f) => re.test(f)),
    vae = pick(vaes, /qwen_image_vae/i)
  const own = existsSync('comfy-workflow.json') && readFileSync('comfy-workflow.json', 'utf8')
  if (own) return { name: 'comfy-workflow.json', graph: (p, w, h, seed) => JSON.parse(own.replaceAll('"%PROMPT%"', () => JSON.stringify(p)).replaceAll('"%WIDTH%"', w).replaceAll('"%HEIGHT%"', h).replaceAll('"%SEED%"', seed)) }
  for (const [unet, clip, type, steps, cfg] of [
    [pick(unets, /krea2.*turbo/i), pick(clips, /qwen3vl_4b/i), 'krea2', 8, 1],
    [pick(unets, /qwen_image(?!_edit)/i), pick(clips, /qwen_2\.5_vl_7b/i), 'qwen_image', 20, 4],
  ])
    if (unet && clip && vae)
      return {
        name: unet,
        graph: (text, width, height, seed) => ({
          1: { class_type: 'UNETLoader', inputs: { unet_name: unet, weight_dtype: 'default' } },
          2: { class_type: 'CLIPLoader', inputs: { clip_name: clip, type, device: 'default' } },
          3: { class_type: 'VAELoader', inputs: { vae_name: vae } },
          4: { class_type: 'CLIPTextEncode', inputs: { text, clip: ['2', 0] } },
          5: { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['4', 0] } },
          6: { class_type: 'EmptySD3LatentImage', inputs: { width, height, batch_size: 1 } },
          7: { class_type: 'KSampler', inputs: { seed, steps, cfg, sampler_name: 'euler', scheduler: 'simple', denoise: 1, model: ['1', 0], positive: ['4', 0], negative: ['5', 0], latent_image: ['6', 0] } },
          8: { class_type: 'VAEDecode', inputs: { samples: ['7', 0], vae: ['3', 0] } },
          9: { class_type: 'PreviewImage', inputs: { images: ['8', 0] } }, // a preview: nothing is left in the output folder of the server
        }),
      }
  return null
}
/** Finds a model that shows the thing in a picture from another side. FLUX Kontext is left out on purpose: tested, it does not turn things or invents others. */
async function turner(url) {
  const [unets, clips, vaes] = await Promise.all([files(url, 'UNETLoader', 'unet_name'), files(url, 'CLIPLoader', 'clip_name'), files(url, 'VAELoader', 'vae_name')]),
    unet = unets.find((f) => /minimax_h3_image/i.test(f)),
    clip = clips.find((f) => /minimax_h3/i.test(f)),
    vae = vaes.find((f) => /minimax_h3_image/i.test(f))
  if (!unet || !clip || !vae) return null
  return {
    name: unet,
    /** image: one uploaded name, or several; the prompt calls them <Picture 1>, <Picture 2> */
    graph: (image, prompt, seed, width = 2048, height = 2048) => ({
      1: { class_type: 'UNETLoader', inputs: { unet_name: unet, weight_dtype: 'default' } },
      2: { class_type: 'CLIPLoader', inputs: { clip_name: clip, type: 'minimax', device: 'default' } },
      3: { class_type: 'VAELoader', inputs: { vae_name: vae } },
      ...Object.fromEntries([image].flat().map((name, i) => [20 + i, { class_type: 'LoadImage', inputs: { image: name } }])),
      // 4 megapixels is the smallest size that this model does well
      5: { class_type: 'MiniMaxH3ImageConditioning', inputs: { clip: ['2', 0], vae: ['3', 0], prompt, width, height, ...Object.fromEntries([image].flat().map((_, i) => ['images.image_' + i, [String(20 + i), 0]])) } },
      6: { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['5', 0] } },
      7: { class_type: 'KSampler', inputs: { seed, steps: 6, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1, model: ['1', 0], positive: ['5', 0], negative: ['6', 0], latent_image: ['5', 1] } },
      8: { class_type: 'VAEDecode', inputs: { samples: ['7', 0], vae: ['3', 0] } },
      9: { class_type: 'PreviewImage', inputs: { images: ['8', 0] } },
    }),
  }
}
/** { url, painter, turner } of the first server that answers. painter (words to picture) and turner (picture to picture) are null when it has no such model that is known here. */
export async function findServer() {
  // newer servers want /api in front of every address, very old ones do not know it
  for (const url of servers().flatMap((u) => [u.replace(/\/$/, '') + '/api', u])) {
    const how = await json(url + '/system_stats').then(() => painter(url), () => undefined)
    if (how !== undefined) return { url, painter: how, turner: await turner(url).catch(() => null) }
  }
  return null
}
/** Runs a workflow and returns the first file it makes. */
export async function run(url, graph) {
  let { prompt_id: id } = await json(url + '/prompt', { prompt: graph }),
    told = false, lost = 0, gone = 0, again = false
  for (let end = Date.now() + 900000, round = 0; Date.now() < end; await new Promise((r) => setTimeout(r, 1000)), round++) {
    // waiting behind the work of others is not a failure: the time counts only from its own turn
    if (round % 10 === 5) {
      const q = await json(url + '/queue').catch(() => null),
        waits = q?.queue_pending?.some((x) => x[1] === id)
      if (waits) end = Date.now() + 900000
      // a server that was started again has forgotten its work: neither waiting, nor running, nor done, three times in a row
      if (q) {
        const known = waits || q.queue_running?.some((x) => x[1] === id) || (await json(`${url}/history/${id}`).then((h) => !!h[id], () => true))
        gone = known ? 0 : gone + 1
        if (gone === 3) {
          if (again) throw new Error('the image server lost the work twice (was it started again?)')
          again = true
          gone = 0
          console.log('The image server was started again and lost the work. Sent once more.')
          id = (await json(url + '/prompt', { prompt: graph })).prompt_id
          end = Date.now() + 900000
        }
      }
      if (waits && !told) (told = true), console.log(`The image server is busy with other work (${q.queue_running.length + q.queue_pending.length} jobs). Waiting for its turn; do not start it twice.`)
    }
    // a short break of the network does not stop the work on the server: keep asking for 5 minutes
    const all = await json(`${url}/history/${id}`).catch((e) => ((lost ||= Date.now()), Date.now() - lost > 300000 ? Promise.reject(new Error(`no contact with the image server for 5 minutes (${e.message}). The work may still be finished there: ${id}`)) : null))
    if (!all) continue
    lost = 0
    const h = all[id]
    if (!h) continue
    const f = Object.values(h.outputs ?? {}).flatMap((o) => Object.values(o)).flat().find((x) => x?.filename)
    if (!f) throw new Error(h.status?.messages?.find((m) => m[0] === 'execution_error')?.[1]?.exception_message ?? 'the server made nothing')
    const get = () => fetch(`${url}/view?${new URLSearchParams({ filename: f.filename, subfolder: f.subfolder ?? '', type: f.type })}`, { signal: AbortSignal.timeout(60000) }),
      r = await get().catch(() => new Promise((ok) => setTimeout(ok, 5000)).then(get))
    if (!r.ok) throw new Error(`the server did not give the file: ${r.status}`)
    return Buffer.from(await r.arrayBuffer())
  }
  throw new Error('nothing after 15 minutes')
}
export async function picture(server, text, w, h, seed) {
  if (!server?.painter) throw new Error('the server has no picture model that is known here')
  return run(server.url, server.painter.graph(text, w, h, seed))
}
export async function upload(url, png, name) {
  const f = new FormData()
  f.set('image', new Blob([png], { type: 'image/png' }), name)
  f.set('overwrite', 'true')
  const r = await fetch(url + '/upload/image', { method: 'POST', body: f, signal: AbortSignal.timeout(30000) })
  if (!r.ok) throw new Error('the server did not take the picture: ' + r.status)
  return (await r.json()).name
}
