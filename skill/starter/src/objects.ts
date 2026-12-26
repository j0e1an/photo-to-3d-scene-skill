// THE OBJECTS, one function each. Build every object at the origin: foot at y = 0, front to +z, real size in metres.
// npm run studio -- "<name>"   shows one alone in even light. It gets into the scene through src/layout.ts, when it is good.
import type { Builder } from './engine/kit'

export const OBJECTS: Record<string, (b: Builder) => void> = {
  // 'wall clock': (b) => { ... },
}
