// Memoised view of the print shop, so repeated signs share one canvas (and one atlas slot).
import * as raw from '../prints'
const cache = new Map<string, unknown>()
const memo = <T extends object>(src: T, ns: string): T =>
  new Proxy({} as T, {
    get(_, k: string) {
      const v = (src as Record<string, unknown>)[k]
      if (typeof v === 'object' && v) return memo(v, ns + k + '.')
      if (typeof v !== 'function') return v
      return (...a: unknown[]) => {
        if (a.some((x) => typeof x === 'function')) a.push('fn')
        const key = ns + k + JSON.stringify(a.map((x) => (typeof x === 'function' ? x.toString() : x)))
        if (!cache.has(key)) cache.set(key, (v as (...z: unknown[]) => unknown)(...a.filter((x) => x !== 'fn')))
        return cache.get(key)
      }
    },
  })
export const P = memo({ ...raw } as typeof raw, '')
