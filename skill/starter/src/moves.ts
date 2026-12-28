// WHAT MOVES, and how. Each line belongs to a thing in src/layout.ts, whose place there is its place at rest (door closed, train at x, z of its line).
// npm run plan draws the way and checks that nothing stands in it. Sizes in metres, seconds; angles in radians.
interface Common {
  name: string // as in src/layout.ts
  photo?: number // state in photographs. slide, swing: 0 = closed, 1 = open. drive, spin: seconds after its start
  shadow?: boolean // throws a moving shadow
}
interface Opens extends Common {
  speed: number // slide: m/s (automatic door 0.5, lift door 0.4). swing: rad/s (door 1.2)
  accel: number // slide: m/s2 (door 0.8). swing: rad/s2 (door 2)
  trigger: 'near' | 'always' // near: when a visitor comes within `radius` of `near`. always: there and back all the time
  radius?: number
  near?: [number, number] // x, z. Default: the thing itself
  hold?: number // seconds it stays open
  with?: string // opens while this thing (a drive) stands at its stop: platform doors, train doors. Then trigger does not count
  rides?: string // goes along with this thing
}
export type Move =
  | (Opens & { kind: 'slide'; by: [number, number, number] }) // moves by x, y, z: doors, lifts, drawers
  | (Opens & { kind: 'swing'; hinge: [number, number]; angle: number }) // turns about an upright axis at x, z
  // follows points [x, z] on the floor with its front (+z) ahead. stops: `at` = metres from the start of the path
  // keeps: it does not turn into the direction of the path
  | (Common & { kind: 'drive'; path: [number, number][]; speed: number; accel: number; every: number; first?: number; keeps?: boolean; stops?: { at: number; seconds: number }[] })
  | (Common & { kind: 'spin'; rpm: number }) // turns all the time about its own upright axis: fans, displays

export const MOVES: Move[] = [
  // { name: 'door left', kind: 'slide', by: [-0.9, 0, 0], speed: 0.5, accel: 0.8, trigger: 'near', near: [0, -5], radius: 2, hold: 1.5, photo: 0.9 },
  // { name: 'train', kind: 'drive', path: [[-4, 90], [-4, -90]], speed: 14, accel: 1, every: 75, stops: [{ at: 90, seconds: 20 }], photo: 20 },
]
