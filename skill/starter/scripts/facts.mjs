// WHAT REAL THINGS ARE LIKE, as numbers that npm run judge can measure. The first line whose words occur in the name or look of a thing counts.
// need:  bowl   = metres of water that would stand in it (seen from above); a drawn hollow holds none, a vessel of loose boards leaks
//        niche  = metres one can reach into it from one of its sides (open shelf, oven, fridge)
//        round  = share of its surface that is neither level nor upright nor square: 0 = only boxes
//        mirror = share of its surface that reflects like a mirror    metal = share that is metal    glass = share that is glass
//        pieces = parts it is assembled from          glow = it gives light
// tip: how to build that. A thing of your own: "need": { ... } in its line in panel.json; "need": {} switches this off for a thing that really is otherwise.
export const FACTS = [
  // sanitary
  [/tap|faucet|mixer|shower ?head|shower rail|hand ?shower|\bshower\b(?! (curtain|tray|pan|door))/, { round: 0.35, metal: 0.5, pieces: 4 }, 'npm run cad: c.tap, or c.sweep with bends for spout, hose and rail, c.turn for the shower head, a lever, round plates at the wall, c.chrome'],
  [/shower tray|shower pan/, { bowl: 0.015, round: 0.01, pieces: 3 }, 'a rim, a floor that falls to the drain, the drain'],
  [/bath ?tub|\btub\b/, { bowl: 0.25, round: 0.12, pieces: 4 }, 'one c.vessel (npm run cad) with rounded inside and a broad rim, never four boards; overflow, drain, seal at the wall'],
  [/wash ?basin|\bsink\b|\bbasin\b/, { bowl: 0.07, round: 0.03, pieces: 6 }, 'a real hollow, not a grey plate: npm run cad -- --start cuts it (c.bowl) and hangs a basin into the top; drain at the bottom, overflow, a seam round the rim'],
  [/toilet(?! ?(paper|roll|brush))|\bwc\b/, { bowl: 0.06, round: 0.3, pieces: 5 }, 'npm run cad: c.superoval, c.loft and c.bowl for bowl, seat and lid; cistern with rounded edges, flush button'],
  [/grab bar|hand ?rail|towel (bar|rail)|railing/, { round: 0.35, pieces: 3 }, 'npm run cad: c.handle, or c.sweep with bent ends; round plates at the wall'],
  [/drain|grating/, { pieces: 6 }, 'a frame and single bars with dark gaps between them'],
  // reflecting, transparent
  [/mirror/, { mirror: 0.2, pieces: 3 }, 'glass = S(0xf2f6f6, 0.04, 1), one flat sheet in front; a thin frame or polished edge; only ONE mirror'],
  [/window(?! ?sill)/, { glass: 0.15, pieces: 6 }, 'frame, sashes in two tracks (one in front of the other), glass, handle, rubber line round the glass'],
  [/(glass|sliding|entrance|shop) door|shower door|show ?case|display case|\bvitrine\b/, { glass: 0.2, pieces: 6 }, 'frame, glass, handle, track or hinges'],
  [/\bdoor\b/, { pieces: 5 }, 'frame round the opening, leaf with a gap of 3 mm, handle with plate, hinges'],
  // furniture
  [/book ?shel|shelf unit|shelving|\brack\b|gondola|open shel/, { niche: 0.15, pieces: 8 }, 'back, sides and boards with room between them; things on them up to the front edge'],
  [/fridge|refrigerator|cooler|oven|microwave|fireplace|dish ?washer|washing machine/, { pieces: 8 }, 'body, door with a gap, handle, feet, display or knobs, a real hollow behind glass'],
  [/cabinet|cupboard|wardrobe|drawer|dresser|\bchest\b|vanity|locker/, { pieces: 7 }, 'plinth set back, body, single doors with gaps of 3 mm, handles, top that stands over'],
  [/arm ?chair|sofa|couch|cushion|pillow|mattress|\bbed\b/, { round: 0.25, pieces: 5 }, 'soft things have no sharp edge: rounded boxes, bulging cushions, a seam'],
  [/chair|stool|bench/, { round: 0.08, pieces: 6 }, 'legs, rails between the legs, seat, back; edges rounded'],
  [/table|desk|counter/, { pieces: 5 }, 'top with an edge, legs set in, frame under the top'],
  // soft
  [/(towel|cloth|blanket)s? (on|over) |shelf with|rack with/, { pieces: 3 }, 'cloth that lies folded: soft thick edges (edge = almost half the height), each layer a little shifted'],
  [/curtain|drape|\bcloth\b|towel|blanket|flag/, { round: 0.25, pieces: 2 }, 'cloth has folds: PlaneGeometry with many segments, moved by sines of different length; hem, rings or a pole'],
  [/plant|fern|tree|bush|flower|bonsai|\bivy\b/, { round: 0.3, pieces: 25 }, 'npm run find -- model "plant"; or many single bent leaves with b.many, two or three greens, stems, earth in the pot'],
  [/basket|\bcage\b|\bwire\b/, { round: 0.3, pieces: 15 }, 'single wires, b.rod with r = 0.0015 to 0.003'],
  // small round things
  [/bottle|\bcup\b|\bmug\b|vase|\bbowl\b|glass(es)?\b|\bjar\b|\bpot\b|\bpan\b|kettle|bucket|\bbin\b/, { round: 0.3, pieces: 3 }, 'c.turn (npm run cad) with 6 or more points: foot, belly, shoulder, neck, lip; cap; label'],
  [/clock/, { round: 0.03, pieces: 6 }, 'round case, face as a print, two hands, glass'],
  // lamps, technology
  [/lamp|lantern|light(?!ing)|chandelier|\bneon\b/, { glow: true, pieces: 3 }, 'shade or housing, the bright part with gain, a cable or bracket'],
  [/monitor|screen|television|\btv\b|laptop|vending|kiosk|ticket machine|\batm\b/, { pieces: 6 }, 'housing with rounded edges, bezel, screen set back 2 mm with a print, foot, buttons, cable'],
  [/\bcar\b|\bbus\b|train|tram|truck|bicycle|motorbike|scooter/, { round: 0.15, pieces: 25 }, 'npm run find -- model; windows, doors with joints, lamps, wheels, print'],
]
export const factOf = (thing) => {
  if (thing.need) return { need: thing.need, tip: thing.tip ?? '' }
  // the name says what it is; the look only helps when the name says nothing
  for (const text of [thing.name, thing.look ?? '']) {
    const all = FACTS.filter(([re]) => re.test(text.toLowerCase()))
    if (!all.length) continue
    // a washbasin cabinet is both: the first line gives the shape, the highest number of pieces counts
    return { need: { ...all[0][1], pieces: Math.max(...all.map((f) => f[1].pieces ?? 0)) }, tip: all.slice(0, 2).map((f) => f[2]).join('. ') }
  }
  return { need: {}, tip: '' }
}
/** One line for the instructions: what the judge is going to measure. */
export const needText = (thing) => {
  const { need: n, tip } = factOf(thing),
    pc = (v) => `${Math.round(v * 100)} %`,
    say = []
  if (n.bowl) say.push(`a hollow in which water would stand ${Math.round(n.bowl * 100)} cm deep`)
  if (n.niche) say.push(`open spaces ${Math.round(n.niche * 100)} cm deep`)
  if (n.round) say.push(`at least ${pc(n.round)} of its surface round or bent`)
  if (n.mirror) say.push(`a mirror (metal 1, rough below 0.1) on ${pc(n.mirror)} of its surface`)
  if (n.metal) say.push(`${pc(n.metal)} of it metal`)
  if (n.glass) say.push(`${pc(n.glass)} of it glass (K.glazing or kind 'glass')`)
  if (n.glow) say.push('a part that gives light')
  if (n.pieces) say.push(`${n.pieces} parts or more`)
  return say.length ? `The judge measures: ${say.join('; ')}.${tip ? `\nHow: ${tip}.` : ''}` : ''
}
