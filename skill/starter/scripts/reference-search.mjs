import { createHash } from 'node:crypto'

// Retrieval hints only. Review the original and its source before assigning a role.
const detailQuery = q => /\b(details?|close[- ]?up|fixtures?|materials?|textures?|products?|portrait)\b/i.test(q)
const wideQuery = q => !detailQuery(q) && /\b(wide|overview|panorama|full view)\b/i.test(q)
export function score(p, query, must = []) {
  const text = p.text.toLowerCase()
  const terms = [...new Set(query.toLowerCase().split(/[^\p{L}\d]+/u).filter(w => w.length > 1))]
  const required = must.filter(w => text.includes(w.replace(/s$/, ''))).length
  const matches = terms.filter(w => text.includes(w)).length
  const detail = detailQuery(query)
  const wide = /\b(wide|overview|overall|interior|exterior|panorama|architecture|architectural|full view)\b/.test(text)
  const close = /\b(close[- ]?up|detail|macro|portrait)\b/.test(text)
  const obstructed = /\b(obstructed|selfie|crowd shot|collage|fisheye|watermarked)\b/.test(text)
  const ratio = p.width / p.height
  const size = Math.min(4, (p.width || 0) / 700)
  const exposure = p.clipped > 0.35 ? -5 : 0
  return 100 * required + 10 * matches + size + exposure + (ratio >= 1.15 && ratio <= 2.3 ? 2 : 0)
    + (detail ? 5 * close : 5 * wide - 4 * close) - 6 * obstructed
    + (/\b(photograph|photography|photographer|documentary)\b/.test(text) ? 2 : 0)
}

export function eligible(p) {
  if (!/^https?:\/\//i.test(p.url ?? '')) return false
  if (/\.(svg|gif)(\?|$)/i.test(p.url) || /alamy|shutterstock|istock|gettyimages|dreamstime|depositphotos|123rf|adobe|bigstock|vecteezy|freepik|pngtree|stockcake/i.test(p.url + p.id)) return false
  // addresses write it with - or _, and sometimes misspelt
  if (/(?<![a-z])(?:ai[-_ ](?:generated|images?|photos?|art|interiors?)|gen[a-z]*tive[-_ ]ai|genai|stable[-_ ]diffusion)(?![a-z])/i.test(p.text + ' ' + p.url)) return false
  return !/\b(midjourney|3d[- ](?:render|model)|render(?:s|ed|ing|ings)?|visuali[sz]ation|illustration|mockup|floor plan|cgi)\b/i.test(p.text)
}

export async function collect(query, must, providers, download, seen = new Set(), limit = 6) {
  const found = [], tried = new Set()
  for (const [provider, search] of providers) {
    if (found.length >= limit) break
    const result = await search(query)
    const ranked = result.list.filter(p => eligible(p) && !(wideQuery(query) && p.width < p.height)).sort((a,b) => score(b,query,must) - score(a,query,must))
    const before = found.length
    const candidates = ranked.filter(p => {
      if (tried.has(p.url)) return false
      tried.add(p.url)
      return true
    }).slice(0,18)
    while (found.length < limit && candidates.length) {
      const batch = candidates.splice(0,3)
      const files = await Promise.all(batch.map(download))
      for (const [i,file] of files.entries()) {
        if (!file || file.width < 1000 || file.height < 500 || (wideQuery(query) && file.width < file.height)) continue
        const hash = createHash('sha256').update(file.bytes).digest('hex')
        if (seen.has(hash)) continue
        seen.add(hash)
        found.push({ ...batch[i], ...file, provider, hash })
      }
    }
    console.log(provider + ': ' + (found.length-before) + ' usable candidates' + (result.error ? ' (' + String(result.error).slice(0,100) + ')' : ''))
  }
  const chosen = found.sort((a,b) => score(b,query,must) - score(a,query,must)).slice(0,limit)
  for (const p of found) if (!chosen.includes(p)) seen.delete(p.hash)
  return chosen
}
