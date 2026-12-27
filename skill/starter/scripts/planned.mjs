// What was changed in the approved plan (panel.json) since the judge first saw it.
/** [{ name, what, why }]; why = the reason written in panel.json, or '' */
export function planChanges(old, now) {
  const out = [], f = (v) => v.map((x) => +(+x).toFixed(2)).join(' x '), left = [...now.things]
  const take = (test) => { const i = left.findIndex(test); return i < 0 ? null : left.splice(i, 1)[0] }
  const pairs = old.things.map((t) => [t, take((q) => q.name === t.name && q.at.every((v, i) => Math.abs(v - t.at[i]) < 0.02)) ]),
    size = (t) => Math.max(...t.size)
  for (const p of pairs) p[1] ??= take((q) => q.name === p[0].name)
  // another name for the same thing at the same place is no change of the plan
  for (const p of pairs) p[1] ??= take((q) => Math.hypot(...q.at.map((v, i) => v - p[0].at[i])) < Math.max(0.1, size(p[0]) * 0.1) && q.size.every((v, i) => Math.abs(v - p[0].size[i]) < Math.max(0.05, p[0].size[i] * 0.15)))
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(String(c).slice(i, i + 2), 16))
  for (const [t, q] of pairs) {
    if (!q) { out.push({ name: t.name, what: 'was taken out of the plan', why: now.removed?.[t.name] ?? '' }); continue }
    const what = []
    if (q.size.some((v, i) => Math.abs(v - t.size[i]) > Math.max(0.03, t.size[i] * 0.05))) what.push(`size ${f(t.size)} -> ${f(q.size)} m`)
    if (Math.hypot(...q.at.map((v, i) => v - t.at[i])) > Math.max(0.05, size(t) * 0.05)) what.push(`place ${f(t.at)} -> ${f(q.at)}`)
    if (/^#[0-9a-f]{6}$/i.test(t.colour ?? '') && /^#[0-9a-f]{6}$/i.test(q.colour ?? '') && Math.hypot(...rgb(t.colour).map((v, i) => v - rgb(q.colour)[i])) > 40) what.push(`colour ${t.colour} -> ${q.colour}`)
    if (what.length) out.push({ name: q.name, what: what.join(', '), why: q.changed ?? '' })
  }
  const room = (r) => (r?.x ? [r.x[1] - r.x[0], r.h, r.z[1] - r.z[0]] : null), a = room(old.room), b = room(now.room)
  if (a && b && a.some((v, i) => Math.abs(v - b[i]) > v * 0.03)) out.push({ name: 'the room', what: `size ${f(a)} -> ${f(b)} m`, why: now.room.changed ?? '' })
  return out
}
