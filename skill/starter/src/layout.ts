// THE LAYOUT: what stands where. One line for each thing. npm run plan draws it from above and finds mistakes.
// While `ready` is false the simple model from rough.mjs stands there (or a grey block). Set it to true when the object looks right in the studio,
// and then give ry and size as seen from its front; the simple model needs no ry.
export interface Place {
  name: string // the name in src/objects.ts
  x: number
  z: number
  y?: number // height of its foot, for things on a table or on the wall
  ry?: number // turn: 0 = its front looks to +z, Math.PI / 2 = to +x, Math.PI = to -z, -Math.PI / 2 = to -x
  size: [number, number, number] // width, height, depth, seen from its front
  ready: boolean
  model?: string // a downloaded thing of src/assets.ts stands here as it is, size[1] high
  shape?: string // the function in rough.mjs, when it has another name
  walkTo?: boolean // true: a visitor must get there. false: need not (behind a counter). Left out: decided by its name, furniture and doors must be reachable
  through?: boolean // one can walk through or under it (hanging signs, lamps, mats)
  kit?: string // a finished piece of scripts/kits.mjs, with its options and, if it has several, the part
  opts?: Record<string, unknown>
  part?: string
  blocks?: number[][] // what one cannot walk through, when it is not the whole box: [x0, x1, z0, z1] from its middle
  floats?: string // it hangs free on purpose: why (balloon, bird)
}
export const LAYOUT: Place[] = [
  // { name: 'wall clock', x: 0, z: -4.9, y: 2.1, size: [0.3, 0.3, 0.05], ready: false },
]
