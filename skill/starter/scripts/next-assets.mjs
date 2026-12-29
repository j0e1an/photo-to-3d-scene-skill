// The short way ("Start: assets" in CHOICE.md, the normal one): finished things are searched first and put straight into the room; only what does not exist is drawn.
// Seven steps. npm run next prints the one that is due.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { readAssets } from './asset-list.mjs'
import { readMap } from './mapped.mjs'
import { FORM, counted, fact, items, measured } from './known.mjs'
import { answer, command, helper, real, ROLES, rounds as roundsDone } from './helpers.mjs'
import { look, result } from './status.mjs'
import { changedTools } from './tools.mjs'

const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : ''), choice = read('CHOICE.md'),
  line = (k) => (choice.split('\n').find((l) => l.startsWith('- ' + k)) ?? '').replace(/^.*?: /, '').trim(), open = (k) => !line(k) || line(k).includes('___'),
  say = (step, text) => {
    console.log(`\nSTEP ${step}\n${text.trim()}\n\nWhen this is done, run "npm run next" again. This command is your only list. The whole room should take about 20 minutes: do not write long plans.`)
    process.exit(0)
  }
const told = read('REVIEW.md').split('\n').filter((l) => /^TOOL CHANGED:/.test(l)).join('\n'), touched = (changedTools() ?? []).filter((f) => !told.includes(f.split('/').pop()))
if (touched.length) say('0: a tool was changed', `These tools are not the original ones: ${touched.join(', ')}. Copy the originals back from the skill folder, starter/scripts/.
Only if a tool really has a bug on this computer: keep the repair and write a line into REVIEW.md:  TOOL CHANGED: <file>: <what was broken, and what you changed>`)

if (open('Asked for own photographs')) say('1 of 7: a picture from the user', `
Did the user give a picture? Save it into refs/mine/ and OPEN it: the room follows it by eye.
No picture: ask once, in their language: "Do you have a picture of a room you like? Otherwise I choose the look myself."  Then END YOUR TURN and wait.
Only if they said already that they have none, or that they cannot answer: do not ask.
Write their words into CHOICE.md, line "Asked for own photographs", and fill in the line "Wishes": every thing and property they named, separated by ;`)
if (open('Wishes')) say('1 of 7: the wishes', `Fill in the line "Wishes" in CHOICE.md: every thing and every property the user named, separated by ;   Each one must be in the room at the end.`)

const who = helper(), eyes = who === 'none' ? null : (k) => answer(k), said = (k, n = 1800) => { const t = eyes?.(k)?.text; return t ? (t.length > n ? t.slice(0, n) + ' ... (all of it: fresh/' + k + '.txt)' : t) : '' }
if (!who || (who !== 'none' && who !== 'subagent' && !command(who))) say('1 of 7: who looks with fresh eyes?', `
Whoever has worked on a room for an hour no longer sees its faults. In several steps a helper with an EMPTY memory looks at the pictures; it takes 20 seconds. Fill in the line "- Helper: " in CHOICE.md (add it if it is missing):
  subagent                               you have a tool that starts a subagent
  pi --provider <yours> --model <yours>  you are Pi, or another program that can be started from the shell: pi, claude, codex, gemini, opencode. Your own provider and model
  none                                   neither is possible. Then you look yourself, as if a stranger had made it${who ? `\nNow it says "${who}": that cannot be started.` : ''}`)

const own = existsSync('refs/mine') && readdirSync('refs/mine').some((f) => !f.startsWith('.'))
if (!own && !existsSync('refs/sheet.jpg')) say('2 of 7: see how such a room looks', `
Run ONE search:  npm run refs -- "<kind and style of the room> interior"      and OPEN refs/sheet.jpg.
Choose the picture you like best as an example for style, colours, materials and WHICH THINGS such a room has. Nothing is measured or copied from it.`)

const PUBLIC = /(?<!(coffee|cooking|work|docking|charging|drinks|tea)[ -]?)\bstations?\b|\b(metro|subway|mtr|airport|terminal|mall|shops?|stores?|supermarket|hotel lobby|lobby|concourse|school|classroom|hospital|temple|shrine|church|museum|library|restaurant|caf[eé]|pub|gym|gymnasium|office|theat(re|er)|cinema|hotel|bank)\b|駅|站/i.test(line('Wishes'))
if (PUBLIC) {
  if (!existsSync('FACTS.md')) writeFileSync('FACTS.md', FORM)
  const shot = measured(), many = Object.keys(shot.things).length, cannot = /not possible/i.test(fact('Measured')), sources = existsSync('refs/sources.txt') ? readFileSync('refs/sources.txt', 'utf8') : '', together = (sources.match(/\| place: /g) ?? []).length
  const lack = [...['Real example', 'The part I build', 'Always there', 'Never there', 'Unmistakable', 'How I build that', ...(existsSync('refs/measure/measured.json') ? ['Real boards'] : [])].filter((k) => !fact(k)), ...(fact('Always there') && items('Always there').length < 6 ? ['Always there: 6 things or more'] : []), ...(fact('Never there') && items('Never there').length < 3 ? ['Never there: 3 things or more'] : []), ...(fact('Unmistakable') && !/\[(S?\d+|user)/i.test(fact('Unmistakable')) ? ['Unmistakable: its source, [S3] or [04]'] : [])]
  const C = counted(), kinds = C.reduce((s, g) => s + g.things.length, 0)
  if (!/not possible/i.test(fact('Counted')) && fact('Always there')) {
    if (!fact('Counted')) lack.push('Counted')
    else if (C.length < 3 || kinds < 10) lack.push(`Counted: 3 places and 10 kinds of things or more, each with its number (so far ${C.length} and ${kinds}). Form:  counter [16]: 6 glasses, 5 chopstick holders; shelf [16]: 20 bowls, 4 jars`)
    else if (C.some((g) => !g.source)) lack.push('Counted: the number of the photograph behind each place, [16]')
  }
  if (lack.length || !existsSync('refs/facts.txt')) say('2 of 7: look up ONE real place', `
People know this kind of place. What it does not have in reality looks wrong at once, and what makes it unmistakable must be there. Do not write from memory: look it up.
1. Choose ONE real example (the user named one? that one). All photographs must show THIS place: pictures of different places do not fit together, one cannot learn from them what stands where.
   npm run refs -- --place="<its full English name with its kind, e.g. Mong Kok Station>"        brings photographs of this one place, sorted by its parts. OPEN refs/sheet.jpg, then the ones without a crowd one by one   (${together} so far)
   Its floor plan or official map (stations, malls, museums publish one: "<name> station layout pdf"):  npm run refs -- --plan=<address>        OPEN refs/plan.jpg   ${existsSync('refs/plan.jpg') ? '(done)' : ''}
   npm run learn -- "<name> wall design art" "<name> interior what is where" "<name> typical equipment signs"        reads web pages, writes refs/facts.txt
2. Fill in FACTS.md:
   Real example      its name, and why this one
   The part I build  a real place is often larger than 48 m: say which part of it (from where to where on the map), and what lies left, right, before and behind it
   Always there      6 things or more, with their floor
   Never there       3 things or more that somebody might invent but that do not exist there. For one floor only:  below: vending machines
                     npm run room refuses these. What the user said about it comes first, marked [user]
   Unmistakable      the feature by which people know THIS place: colour and material of its walls, huge lettering, an artwork. Say what one sees: colours, shapes, size, where it is
   How I build that  tiles, a huge name, a picture laid in tiles: "kit": "mosaic", columns with "mosaic": true (npm run room shows the form); ceilings of bars: "slats": true. An artwork: describe what you SEE in the photograph (shapes, colours, order) as "look" of a line in art.json, form "mural", npm run paint, then "kit": "mosaic", "art": "<id>"
   Real boards       maps, notice boards, directories and artworks that a photograph of this place shows well: name [26]; name [30]. You READ them there and make them anew: "kit": "picture" with "text" and "rows" and "from": "26"; artworks as "look" in art.json. Nothing is ever cut out of a photograph and put into the scene. No photograph shows one: none, and why
   Counted           how FULL the place is. OPEN the photographs large and count what stands, lies and hangs there, place by place, also the small things and the papers at the walls:
                     counter [16]: 6 glasses, 5 chopstick holders, 3 jars; kitchen shelf [16]: 20 bowls, 8 plates; wall [17]: 9 menu papers     (3 places, 10 kinds or more; one simple word for each thing)
                     npm run room refuses a room that has much less. Glasses, bowls, bottles, jars, pots, papers ... are ready and place themselves: "kit": "small", "shelf", "rail", "papers"
Names on signs (lines, directions, exits) must be true for the real example: look them up too.
Missing: ${lack.join(' | ') || 'npm run learn was never used'}`)
  if (!cannot && (shot.photos.length < 4 || many < 8 || !fact('Measured'))) say('2 of 7: measure the real place', `
Do not guess where things stand and how large they are: the photographs know it. One photograph gives a plan from above in metres.
1. Choose 4 to 6 photographs from refs/ of the part you build: the floor visible, few people, straight along the room. For both floors, if there are two.
   npm run measure -- 07 10 11 14        the first time it fetches the tool (some minutes, long timeout). OPEN every refs/measure/NN.jpg: left the photograph with a grid, right the plan, 1 square = 1 m
2. Then the things in them, one photograph at a time, a TIGHT box round each thing (left,top,right,bottom, numbers from the grid; nothing else in the box):
   npm run measure -- 07 "gate=420,540,465,900" "hanging sign=250,120,585,220" "column=..." "bench=..." "ticket machine=..."
   A camera height far from 1.5 m means that the sizes of this photograph are wrong: take another one.
3. FACTS.md, line "Measured": the ceiling of each floor, the width of the platform or hall, size and DISTANCE of columns, gates, benches, signs, how high signs hang, what stands next to what, each with the number of its photograph [07].
Not possible here (no uv, no network): write "not possible: <why>" there, and estimate from a door (2.1 m) or a step (0.17 m).
So far: ${shot.photos.length} photographs of 4, ${many} things of 8${fact('Measured') ? '' : ', the line "Measured" is empty'}.`)
}
if (PUBLIC && !/not possible/i.test(fact('Map'))) {
  const M = readMap(), done = result('map')
  if (!M || M.wrong.length || !done?.ok) say('2 of 7: the official map, before anything is built', `
Photographs show what stands before the camera, not how the parts of the place are joined. Only the map knows that.
${existsSync('refs/plan.jpg') ? '' : `First its official map or floor plan:  npm run learn -- "<name> station layout map pdf"  or the website of the operator, then  npm run refs -- --plan=<address>
`}1. npm run map        OPEN refs/plan-grid.jpg: the map with a grid. How many floors has the place, what is on each?
2. Write map.json (npm run map shows its form): the part you build with its four corners, and EVERY gate, stair, escalator, shop, counter and platform the map shows inside of it. The floors and things you do not build go into "left out", with the reason.
3. npm run map        OPEN refs/map-room.jpg: it gives x and z in metres for room.json. npm run room compares them.
There really is no map (three searches): write into FACTS.md  - Map: not possible: <what you searched>${M?.wrong.length ? '\nStill wrong: ' + M.wrong.join(' | ') : ''}`)
}
if (eyes && real().length && !eyes('facts')) say('2 of 7: fresh eyes count', `
Run:  npm run fresh -- facts      A helper who does not know your list looks at the photographs (${real().join(', ')}) and says what is there and how many.
Then compare: what it saw and you did not belongs into ${PUBLIC ? 'FACTS.md, line "Counted" or "Always there"' : 'the list of things of step 3'}. You disagree? OPEN the photograph again, the photograph decides.`)
const HALL = /station|metro|subway|mtr|airport|terminal|mall|shop|store|hall|lobby|concourse|platform|two (floors|levels|storeys)|駅|站/i.test(line('Wishes')), found = result('find'), A = readAssets(), models = Object.keys(A.MODELS).length
if (!found?.offline && ((found?.searches ?? []).filter((s) => s.startsWith('model')).length < (HALL ? 6 : 10) || models < (HALL ? 2 : 5))) say('3 of 7: take finished things', `${HALL ? '\nA station, shop or hall: signs, posters, screens, ticket gates and machines, shop fronts, service counters, railings, columns, trains, platform doors, stairs and escalators are READY ("kit" in room.json, step 4). Do not search or draw those. Search here only for the rest: benches, bins, plants, extinguishers, clocks, trolleys, vending machines. Visitors: run once  npm run people -- stand 8  and write "people": { "here": 8, "below": 10 } into room.json, they are placed by themselves.\n' : ''}
${said('facts') ? 'What fresh eyes saw in the photographs is in fresh/facts.txt: use it for the list.\n' : ''}List the 12 to 25 things of this room: the large ones, the lamps, and what makes it lived in (plants, bowls, books, kitchen things, pictures). Search ALL of them, several in one command:
  npm run find -- model "bar stool" "dining table" "pendant light" "plant" "bowl" "kettle"      (one or two common words each; ${(found?.searches ?? []).filter((s) => s.startsWith('model')).length} searches so far, 10 or more are needed)
OPEN downloads/sheet.jpg after each command. Take what fits together in ONE style and age; nothing worn or antique in a modern room. The size is printed: does it fit?
  npm run add -- model <id> <id> <id>        all at once; ${models} so far
The order for EVERY thing:  1. a finished model (find)   2. no model, but photographs of it exist: build it out of ONE photograph (photo3d), a few minutes   3. only then draw it (step 4).
photo3d is for plants (always a large one), vases, pots, bowls, bottles, lamps, kettles, fruit, figures: everything round, grown or soft, and kitchen machines with a smooth body (stand mixer, coffee maker): give each body its "outline", then it becomes smooth. Not for cabinets, shelves and chairs, those are straight boards: draw them.
Machines and other things that are not round: one photograph does not show how deep they are. Search a second one of the SAME model, straight from its end ("<maker and model> front view", "... dimensions drawing"), and give it with  npm run photo3d -- "<name>" --side=refs/NN.jpg  (from above: --top=refs/NN.jpg). None found: one is enough.
  npm run refs -- "rubber plant in pot white background"      OPEN refs/sheet.jpg, choose a photograph with the WHOLE thing from the side on a quiet background, for example 07
  npm run evidence -- 07=detail      then   npm run photo3d -- "rubber plant" --photo=refs/07.jpg      and do what it says until PASS. Its model has the id  rubber_plant
Several things: name them all in one photo3d command, then  npm run photo3d -- --all
${eyes ? `A thing that has to be BUILT (machine, instrument, vehicle, furniture without a scan): one new helper for each, it sees nothing but this thing:  npm run fresh -- build "<name>" refs/NN.jpg --with=cad   (or sculta, photo3d; long timeout)
  Then another one judges it:  npm run fresh -- object "<name>" <picture of the model> refs/NN.jpg      and a new builder repairs it, up to three times, as long as the mark rises.
` : ''}Nothing fitting for another thing after two words? You draw it in step 4. Fitted cabinets, wardrobes, sinks, ovens, fridges, taps, hoods: do not search long, rough.mjs has them ready.`)

const plan = read('room.json'), shapes = read('rough.mjs'), digest = createHash('sha256').update(plan).update(shapes).digest('hex'), room = result('room')
const part = eyes && !(room?.ok && room.digest === digest) && !roundsDone().length ? Object.keys(ROLES).find((k) => !eyes(k)) : null
if (part) say(`4 of 7: the room, by a team (${Object.keys(ROLES).indexOf(part) + 1} of 4: ${part})`, `
You LEAD now: you do not draw or place anything yourself. One helper after the other, because they share room.json:  plan, construct, place, light.
Run:  npm run fresh -- ${part}      (up to 25 minutes, long timeout)
Then read its answer (fresh/${part}.txt), run  node scripts/room.mjs --check  and compare with the wishes: ${line('Wishes')}
${part === 'plan' ? '' : `The one before said:\n${said(Object.keys(ROLES)[Object.keys(ROLES).indexOf(part) - 1], 900)}\n`}Something wrong in its part? Run the same command again. A thing that must be built as a model of its own: npm run fresh -- build "<name>" refs/NN.jpg`)
if (!room?.ok || room.digest !== digest) say('4 of 7: the room, in one file', `
${room && !room.ok ? 'The last run said: ' + String(room.why ?? '').slice(0, 900) + '\n' : ''}1. room.json: size, floor, walls, openings and ALL things. Its form:  npm run room  (without the file).
   Finished models by their id; they know their size. "against", "on" and "hangs" work out the places: do not calculate them.
   Ready kits, nothing to draw: signs and posters with writing, screens, ticket gates, machines, shops, counters, railings, columns, trains, platform doors: "kit": "...". Everything with writing on it is a kit.
   Two floors: "below", "joins" (stairs, moving escalators), "pits" (tracks). The form shows an example of each. Never draw stairs or gates yourself.
   Size of a kit: [how wide its front is, height, depth], at every wall the same.
${counted().length ? `   COUNTED in the photographs, all of it must be there: ${counted().map((g) => g.place + ': ' + g.things.map(([n, k]) => `${n} ${k}`).join(', ')).join(' | ')}\n` : ''}   Small things in great number are ready and place themselves:  { "name": "water glasses", "kit": "small", "what": "glass", "on": "counter", "count": 6 }  or  "each": "bar stool" = one before every seat;  "kit": "shelf" with "fill" = a full shelf;  "rail" = hanging ladles and pans;  "papers" = a row of paper menus.
   A hall is filled: columns, hanging signs, benches, shops, adverts on every wall. The check refuses large empty places and small things that lie on the floor.
   Leave ways of 0.8 m or more. Every wish: ${line('Wishes')}
${Object.keys(measured().things).length ? `   MEASURED in the photographs: ${Object.entries(measured().things).slice(0, 24).map(([n, t]) => `${n} ${t.width ? `${t.width} x` : `(seen along its face, ${t.along} long)`} ${t.height} m`).join(' | ')}\n   Give each such thing its real size and  "measured": "<number and name>"  (npm run room compares). Put things side by side, in the order and at the distances of refs/measure/NN.jpg.\n   One view like each photograph: "views" in room.json with "photo": "22", see the form. Then npm run like lays your picture beside the real one, and the visitor sees the photograph of the place where he stands.\n` : ''}${readMap() ? `   THE MAP: ${Object.entries(readMap().floors).map(([f, t]) => f + ': ' + Object.entries(t).map(([n, [x, z]]) => `${n} x ${x} z ${z}`).join(', ')).join(' | ')}\n   Each of these stands there and says  "map": "<name>" . Place these FIRST, everything else afterwards round them.\n` : ''}   Say for every surface what it is MADE OF ("is"): floor, doors, worktops, fronts. Real materials make the room; "paint" only for smooth lacquer and walls.
2. rough.mjs: only the things without a model.  export default { 'base cabinets': (k, [w, h, d]) => k.cabinets(w, h, d, { units: ['drawers', ['sink', 0.8], ['dishwasher', 0.6], ['hob', 0.6], 'doors'], front: '#dfe3dc', top: '#efeeea' }) }
   Ready: k.cabinets (kitchens, islands, wardrobes, washstands; also tall ones: 'fridge', 'oven'), k.hood, k.tap, k.sofa, k.armchair, k.soft, k.pillow, k.cloth (curtains), k.vessel (bath, basin), and k.box k.cyl k.bar k.tube k.lathe. All words: scripts/rough-kit.mjs
   k.cabinets makes the sink with its basin and tap, the hob and the oven itself: choose its colours, do not rebuild them. A lamp glows with { emissive: '#ffe9c8', emissiveIntensity: 1.5 }.
   This is all you need: do not read the engine files.
   A finished model beats a drawn thing. Do not draw what step 3 could find.
3. npm run room     checks the plan, builds, puts on the materials and takes the picture. Correct until it says PASS.`)

const polish = read('POLISH.md'), rounds = roundsDone()
const like = result('like'), likeNow = Object.values(like?.made ?? {}).filter((v) => v === look()).length
if (rounds.length < 3) {
  if (!polish) writeFileSync('POLISH.md', '# What I saw in the pictures and changed\n\n- Round 1. Wrong or empty: ___ Changed: ___\n- Round 2. Wrong or empty: ___ Changed: ___\n- Round 3. Wrong or empty: ___ Changed: ___\n')
  const n = rounds.length + 1
  const sign = JSON.parse(plan).things?.find((t) => t.signature && !t.model && !t.kit && !t.count && !eyes?.(`build-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`))
  if (eyes && n === 1 && sign) say(`5 of 7: first the thing everybody knows this place by: ${sign.name}`, `
It is only a rough drawing yet, and everybody looks at it. Let ONE helper build it as a model of its own:
  npm run fresh -- build "${sign.name}" ${real()[0] ?? 'refs/NN.jpg'} --with=sculta --size="${(sign.size ?? []).join(' x ')} m"      (the photograph that shows it best; or --with=photo3d when it stands free in the photograph)
Another helper judges it:  npm run fresh -- object "${sign.name}" <picture of the model> <photograph>
Then put its "model" into room.json instead of the drawing.`)
  const many = '01 02 03 04' + (/"below"/.test(plan) ? ' 05 06 07 08' : '')
  if (eyes && eyes('room')?.round !== n) say(`5 of 7: fresh eyes, round ${n} of 3`, `
Do not look for faults yourself yet: you know what everything is meant to be.
1. npm run try -- ${many}      new pictures of the room as it is now
2. npm run fresh -- room      a helper who has never seen it names the 8 worst faults and gives a mark`)
  say(`5 of 7: look and improve, round ${n} of 3`, `
${eyes ? `FRESH EYES said:\n${said('room')}\n\nCheck each fault in the picture it names. Not true: say why in POLISH.md. True: give it to the one whose part it is, one after the other; each gets this list by itself:\n  npm run fresh -- construct   (shapes, materials)     npm run fresh -- place   (place, direction, missing things)     npm run fresh -- light     npm run fresh -- build "<name>" refs/NN.jpg   (one bad thing)\nA fault of one line you repair yourself. Then look yourself:\n` : ''}${n === 1 ? 'OPEN shots/01-hero-day.png' : 'Run:  npm run try -- 01 02 03 04' + (/"below"/.test(plan) ? ' 05 06 07 08' : '') + '     and OPEN all these pictures in shots/'} as a strict stranger would. Look for ALL of these, then change everything in one go:
${existsSync('refs/measure/measured.json') ? '  - FIRST lay your pictures beside photographs of the real place that show the same part:  npm run like     (all views with a "photo"; or -- 01=07 06=10)  and OPEN shots/like/*.jpg. Write down the 5 largest differences (what stands where, sizes, colours, ceiling, floor, missing things) and repair them\n' : ''}  - a thing that looks wrong: turned to the wrong side, too large, through another one, a plain box${n === 1 ? '   (a model shows its back? "turn" by 180)' : ''}
  - a drawn plant, fruit or cushion: it looks like a toy. Take a scanned one (npm run find) or build it out of a photograph (npm run photo3d, step 3)
  - a surface that looks false: wrong material, too large pattern, too dark, plastic. OPEN downloads/materials.jpg:  npm run materials -- --pick 3=B   or  --scale 3=0.5
${fact('Unmistakable') ? `  - does everybody recognize it at once? ${fact('Unmistakable').slice(0, 260)}  Compare with the photograph of it, side by side: colour, size, place\n  - one of these that you do not see: ${fact('Always there').slice(0, 300)}\n  - something that a real place of this kind does not have, or a sign whose line, direction or exit is not true (refs/facts.txt)\n` : ''}  - a sign or screen that is empty, or whose writing is wrong, cut off or mirrored
  - an empty place: bare worktops, bare walls, an empty corner, no plant, nothing on the table. People live here: add things (npm run find, "on": "...")
  - colours that do not belong together (quiet materials and ONE accent colour that comes back two or three times), light that is too dark or yellow ("downlights": 0 to 2), or a sunny room whose lamps wash out all shadows ("lamps": "evening")
  - a wish that one does not see: ${line('Wishes')}
Correct room.json / rough.mjs, npm run room. Then write into POLISH.md, line "Round ${n}", in plain words what was wrong and what you changed.`)
}
if (existsSync('refs/measure/measured.json') && likeNow < 4) say('5 of 7: beside the real place', `\n${likeNow} comparisons are still true, 4 are needed: the room was changed since the others were made. Views of both floors, each with its "photo" in room.json: the visitor sees them too.\nnpm run try -- <their numbers>, then lay at least 4 of your pictures beside photographs of the same part of the real place:  npm run like -- 01=07 06=10 02=14     OPEN shots/like/*.jpg, repair the largest differences, write them into POLISH.md.`)
const final = result('final')
if (!final?.ok || !final.fresh) say('6 of 7: the last test', `${final && !final.ok ? 'The last run failed.\n' : ''}Run:  npm run final     (1 to 3 minutes, long timeout). Correct what fails, then again.`)
if (eyes && eyes('final')?.look !== look()) say('6 of 7: the first visitor', `
Run:  npm run try -- 01 02 03 04    and    npm run fresh -- final
A helper sees the finished room for the first time. Do not change the room any more, unless something is really broken: what it says goes into your report.`)
console.log(`
ALL STEPS DONE
STEP 7 of 7: tell the user, in their language and in short sentences:
  - how to walk in it:  npm run dev  in ${process.cwd()}  and the address it prints (W A S D and the mouse; key T = evening)
  - show shots/01-hero-day.png and the others
  - which things are finished models, which were built out of photographs (with Prisma by MDX, github.com/Mdx2025/prisma-render) and which you drew yourself. CREDITS.md must stay with the project
  - which floors and parts of the real place are left out (map.json), and that the picture in the corner of the page (key M) shows the real photograph of the place where one stands
  - honestly: what is not good yet${said('final') ? `. Not your own opinion, but what the first visitor said, with the mark:\n${said('final', 1500)}` : ''}`)
