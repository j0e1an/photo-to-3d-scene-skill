// THE OBJECTS, one function each. Build every object at the origin: foot at y = 0, real size in metres.
// Best start: K.simple(b, '<name>', { '#colour': better material }), the approved simple model, in the directions of the room; then add details. Otherwise: front to +z.
// npm run studio -- "<name>"   shows one alone in even light. It gets into the scene through src/layout.ts, when it is good.
import type { Builder } from './engine/kit'
// import * as K from './build'       K.model, K.goods, K.three, K.scan ...
// import * as THREE from 'three'     shapes of your own

export const OBJECTS: Record<string, (b: Builder) => void> = {
  // 'wall clock': (b) => { K.simple(b, 'wall clock'); b.rod(...); ... },
}
