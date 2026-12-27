// The simple model of a thing (rough.mjs, approved with the panel) stands in the room until the finished one in src/objects.ts takes its place.
import * as THREE from 'three'
import { type Builder, S } from './kit'
import { three } from './models'

type Make = (k: unknown) => void
const shapes = Object.values(import.meta.glob('../../rough.mjs', { eager: true, import: 'default' }))[0] as Record<string, Make> | undefined,
  kit = Object.values(import.meta.glob('../../scripts/rough-kit.mjs', { eager: true, import: 'kit' }))[0] as ((g: THREE.Group) => unknown) | undefined,
  list = Object.values(import.meta.glob('../../panel.json', { eager: true, import: 'default' }))[0] as { things?: { name: string; shape?: string }[] } | undefined
/** At the origin, foot at y = 0, in the directions of the ROOM: call it without a turn. A plain block when rough.mjs does not have it. */
export function rough(b: Builder, name: string, [w, h, d]: [number, number, number]) {
  const make = shapes?.[list?.things?.find((t) => t.name === name)?.shape ?? name]
  if (!make || !kit) return b.box(S(0xb9b7b0, 0.7), 0, h / 2, 0, w, h, d, 0.004)
  const g = new THREE.Group()
  make(kit(g))
  three(b, g)
}
export const hasRough = (name: string) => !!shapes?.[list?.things?.find((t) => t.name === name)?.shape ?? name]
