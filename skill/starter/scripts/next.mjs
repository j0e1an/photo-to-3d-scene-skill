// npm run next   Says what to do now, and only that. It reads the files and test results, so finished steps are recognised by themselves.
import { LOCK, matched as currentMatch, checkedPanel, checkedRoute, locked, lockedStamp, roomStamp } from './gates.mjs'
import { decision } from './decision.mjs'
import { layoutFirst, role, usable } from './evidence.mjs'
import { existsSync, readFileSync, readdirSync, copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { record, result } from './status.mjs'
import { changedTools } from './tools.mjs'
import { helper } from './helpers.mjs'
import { needText } from './facts.mjs'
import { cadId } from './cad-start.mjs'
import { bySculta, flat as thinThing, itemPicture, mainThings, missingSides, slug, thorough } from './items.mjs'

const read = f => (existsSync(f) ? readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : ''), blanks = t => (t.match(/___/g) ?? []).length
let lead = '' // set as soon as the main picture is painted
/** where a helper with an empty memory helps in the nine steps */
const freshEyes = title => helper() === 'none' ? '' : /^3 of 9/.test(title) ? '\n\nFRESH EYES: npm run fresh -- facts   A helper who does not know your list counts what the photographs show. Add what you missed.' : /^6 of 9.*(make|improve) ONE/.test(title) ? '\n\nFRESH EYES: npm run fresh -- build "<name>" <photograph> --with=cad   lets a new helper build this one thing.' : /^6 of 9: judge/.test(title) ? '\n\nFRESH EYES: npm run fresh -- object "<name>" <picture of the model> <photograph>   Another helper judges it, not you.' : /^8 of 9: (compare|turn|the main)/.test(title) ? '\n\nFRESH EYES: after npm run try, before you write down anything:  npm run fresh -- room   A stranger names the 8 worst faults. Repair these first.' : /^9 of 9/.test(title) ? '\n\nFRESH EYES: npm run fresh -- final   What the first visitor says goes into your report.' : ''
const say = (title, text) => { console.log(`\nSTEP ${title}\n${lead}\n${text.trim()}${freshEyes(title)}\n\nWhen this is done, run "npm run next" again. Do not start with a later step. This command is your only list: keep none of your own, also after your memory was summarized.`); process.exit(0) }
const candidates = existsSync('refs') ? readdirSync('refs').filter(f => /^\d+\.jpg$/.test(f)) : []
const photos = candidates.filter(f => usable(f.slice(0, -4)))
const scenes = photos.filter(f => usable(f.slice(0, -4), true)).map(f => f.slice(0, -4))
const guide = 'the skill folder, references/'
const calm = thorough()   // the slow way, only when the user wants it

// the normal way for rooms has its own short guide
if (!existsSync('IMPROVE.md') && /^- Start[^\n]*: *assets\b/im.test(read('CHOICE.md'))) { await import('./next-assets.mjs'); process.exit(0) }

// 0 ---------------------------------------------------------------- a test that was changed proves nothing
const told0 = read('REVIEW.md').split('\n').filter(l => /^TOOL CHANGED:/.test(l)).join('\n'), touched = (changedTools() ?? []).filter(f => !told0.includes(f.split('/').pop()))
if (touched.length) say('0: a test tool was changed', `
These tools are not the original ones: ${touched.join(', ')}
A failing test is repaired in the scene, not in the test. No waiver, exception or accepted deviation: only the user can accept a failure, and they are told about it in the final message.
Copy the originals back from the skill folder, starter/scripts/. Your own tests belong in scripts/check.mjs.
Only if a tool really has a bug on this computer: keep the repair, and write one line into REVIEW.md that the user will see in the report:
  TOOL CHANGED: <file>: <what was broken, and what you changed>`)

// a finished scene that is improved (scripts/improve-project.sh of the skill): nothing is built again, every step works on what is there
const better = existsSync('IMPROVE.md')
// an improvement leaves alone what the user did not name: only "Made anew" is built again, and places stay unless the user wants them changed
const wish = w => (better ? read('IMPROVE.md').split('\n').find(l => l.startsWith('- ' + w))?.replace(/^- [^:]*:(.*?\):)? */, '').replace(/^.*(?:none|words): */, '').trim() : undefined), anew = wish('Made anew')
const stays = n => anew !== undefined && !anew.toLowerCase().includes(n.toLowerCase())

// 1 ---------------------------------------------------------------- does the starter work here?
if (better && !result('draft') && !result('capture')) say('1 of 9: see the scene as it is now', `
This scene exists already. You IMPROVE it: do not start from zero, do not empty src/scene.ts, do not make a second project.
Run:  npx tsc --noEmit     Lines about your own files are small changes for the new engine: repair them.
Then: npm run try -- <all shot numbers>     (SHOTS in src/config.ts, timeout of 10 minutes)
OPEN every picture in shots/. It must look as before or better. Black or missing things: ${guide}debugging.md.`)
if (!result('draft')?.ok && !result('capture')?.ok) say('1 of 9: see that the tools work', `
Run:  npm run try -- 01
Open shots/01-hero-day.png. It must show a plain bright room with a cabinet, a hanging sign and a door on the right.
If it does not, read ${guide}debugging.md before anything else.`)

// 2 ---------------------------------------------------------------- photographs, chosen by the user
const choice = read('CHOICE.md'), answer = n => (choice.split('\n').filter(l => l.startsWith('- ') && !/^- (Pace|Start|Shapes|Wishes)/.test(l))[n] ?? '').replace(/^.*?: /, '').trim(), open_ = n => !answer(n) || answer(n).includes('___')
const ask = `Use your tool for asking questions if you have one. If not, write the question as your message and END YOUR TURN: wait for the answer.
If the question tool fails, or says that nobody can answer, that is a message from a program and not from the user: write the question as your message and END YOUR TURN.
Only if the user has said that they cannot answer in their own request or message (for example "I am away, work on your own"), do not wait: write  NOT ASKED, because the user said: "<their words>"`
if (better && result('draft') && !existsSync('status/kept')) {
  // the pictures of today are the measure for everything that follows
  mkdirSync('status/kept', { recursive: true })
  for (const f of readdirSync('shots').filter(f => /^\d+.*\.png$/.test(f))) copyFileSync('shots/' + f, 'status/kept/' + f)
  for (const f of ['config.ts', 'match.ts']) if (existsSync('src/' + f)) copyFileSync('src/' + f, 'status/kept/' + f)
}
if (better && read('IMPROVE.md').includes('___')) say('2 of 9: ask the user what is wrong with the scene', `
Show the user the pictures of the scene as it is now: ${process.cwd()}/shots/ . Ask in one message:
  "This is the scene as it is now. What looks wrong, false or missing to you? What must stay as it is?"
${ask}
Write the answer into IMPROVE.md and fill in its other lines from it. It leads all later steps: what the user named is improved first. Praise counts too: what they like stays as it is. "Better textures, light, details" means: Made anew: none.`)
if (open_(0)) say('2 of 9, part A: ask the user for photographs', `
Ask the user, in their language, all in one message:
  "Before I build, I want to get the look right. Do you have photographs of the place you have in mind? Put them into ${process.cwd()}/refs/mine/ or attach them here.
   If not: is there a real place, brand, city or style it should look like? <For every thing in their wish that exists in several kinds, name the kinds: "chairs: folding chairs, fixed seats, or benches that pull out from the wall?"> Otherwise I will search for photographs and show them to you first.
   I will ask you two more times: which photograph, and whether my plan is right. Then I build it to the end. If you want to check every step instead, say: thorough."
${ask}
Write the answer into CHOICE.md (and  thorough  behind Pace, only if they asked for it;  sculta  behind Shapes, if they want Sculta). "Start" stays  layout , also when they gave a picture: the layout then follows it by eye. Write  photo  there only if they ask for an EXACT copy of one photograph. Save attached pictures into refs/mine/, then run  npm run refs`)
const pending = candidates.filter(f => role(f.slice(0, -4)) === 'unreviewed')
if (pending.length) say('2 of 9: check the sources before choosing', `
OPEN refs/sources.txt and inspect these originals individually: ${pending.join(', ')}.
Run npm run evidence -- 01=scene 02=detail 03=concept   (replace examples with your IDs).
scene = original photograph of a place. detail = photograph useful only for an object or material.
concept = generated, edited, rendered, drawn or uncertain. Inspect the source page if in doubt. User uploads also need classification.
For the main view compare the top two originals on era, visible floor and verticals, unobstructed landmarks, perspective and exposure. Check the source page. A high search rank does not establish authenticity. A generated picture stays a concept. A label you set by mistake can be set again. Run npm run refs to refresh the sheet.
For an old project with a generated main view, choose the original, refit its camera and rebuild affected crops and comparisons.`)
const personal = existsSync('refs/mine') && readdirSync('refs/mine').some(f => !f.startsWith('.') && !f.startsWith('edit-'))
const real = photos.filter(f => role(f.slice(0, -4)) !== 'target')
if (layoutFirst && (!scenes.length || real.length < (personal ? 1 : 4) || !existsSync('refs/sheet.jpg'))) say('2 of 9, part B: collect photographs as reference', `
${real.length} reviewed photographs; ${personal ? 1 : 4} or more are needed, one of them a whole room or place (scene). The picture of the user leads if there is one: npm run refs
You design the place yourself. The photographs show you what you may not know: how such a room is furnished, what each thing looks like and is made of, how the light falls.
  npm run refs -- "<place> interior"      then for things you could not draw from memory:  npm run refs -- "<object>" --must=<object>
Two or three searches are enough. Drawings, renders and AI pictures are not photographs: mark them concept. A wrong label can be corrected with the same command.`)
if (!layoutFirst && (!scenes.length || real.length < (personal ? 1 : 6) || !existsSync('refs/sheet.jpg'))) say('2 of 9, part B: collect original photographs', `
${photos.length} reviewed photos. For uploads run npm run refs first. A user original leads.
For words, find at least six useful photographs including a wide scene. Search separately for missing details by trade name:
npm run refs -- "<place> wide view" then separately npm run refs -- "<object> detail <place>" --must=<object>
No original available? Ask for one or permission to research a real analogue. Preserve a supplied concept as the design brief.
Keep different buildings separate. An example of a fitting cannot establish where it stood in this room.`)
const wishes = choice.split('\n').find(l => l.startsWith('- Wishes'))?.replace(/^.*?\): /, '').trim()
const kept = wishes?.split(';').map(w => w.trim()).filter(Boolean) ?? []
const shown = w => [...w.matchAll(/\(([\d,\s]+)\)/g)].flatMap(m => m[1].split(',').map(id => id.trim()))
const unsupported = kept.filter(w => !w.includes('=') || (!shown(w).length && !w.endsWith('[DESIGN]')) || shown(w).some(id => !photos.includes(id + '.jpg')))
if (wishes !== undefined && (wishes.includes('___') || !kept.length || unsupported.length)) say('2 of 9, part B: is everything the user asked for in the photographs?', `
${kept.length && !wishes.includes('___') ? 'Not shown by any photograph yet: ' + unsupported.join('; ') + '\n' : ''}Read the message of the user again, word by word. Every thing and every property in it is a wish, also "on both sides", "old", "at night".
Open the photographs singly and fill in the line "Wishes" in CHOICE.md, one wish after the other, separated by ;   like this:
   chairs on both sides = retractable bleachers (04, 11); indoor court = school gymnasium (04, 07)
Only cite reviewed photographs where you SEE the feature. Search separately for missing details.
For an unobserved requirement use e.g. retractable seating = both long walls [DESIGN]. It remains mandatory.
Never edit a photo to satisfy this check. Optional generated concepts stay in refs/concepts/.`)
if (open_(1) || open_(2) || open_(3) || open_(4)) say('2 of 9, part C: let the user choose', `
${layoutFirst ? 'The photograph you choose now gives only STYLE, materials and light. The room itself is designed in step 4, and the main picture is painted from it.\n' : ''}Scene candidates: ${scenes.join(", ")}. Only these can be the main photo. Identify details separately.
Show the user the picture ${process.cwd()}/refs/sheet.jpg (attach it or give this path), and ask in one message:
  "Are these the look you want? Tell me the numbers that are right, the ONE that comes closest, and what you would like different."
Add in two sentences what you understood: brightness, mood, how full, how new or worn.
${ask}
If they say these are wrong, exclude the rejected numbers from the confirmed set, search again with their words and ask again.
Then fill in the rest of CHOICE.md with their words, and keep rejected photographs out of the plan. If the user was not asked, choose the numbers yourself and write "my own choice" behind them.`)
const main = answer(3).match(/\d\d/)?.[0]
if (!scenes.includes(main)) say('2 of 9: choose an original', `Main photograph must be a reviewed scene: ${scenes.join(', ')}. Keep any generated target as design intent only.`)
const painted = role(main) === 'target'
if (painted) lead = `\n(refs/${main}.jpg is the GENERATED picture of your own layout. Where this text says "the photograph" for the whole room, it means this picture. For single things and materials the real photographs lead: ${real.map(f => f.slice(0, 2)).slice(0, 12).join(', ')}.)\n`
const without = kept.filter(w => w.endsWith('[DESIGN]') || !shown(w).includes(main))
const changes = without.length ? 'Required changes beyond the main photo: ' + without.join('; ') : ''

// 3 ---------------------------------------------------------------- what is in them
const reference = read('REFERENCE.md'), observations = reference.split('\n').filter(line => !line.startsWith('Fill in every')).join('\n'), cited = new Set([...observations.matchAll(/\b(\d\d)\b(?=[^\n(]*\))/g)].map(m => m[1]).filter(n => photos.includes(n + '.jpg')))
const rejected = [...observations.matchAll(/\((\d\d(?:,\s*\d\d)*)\)/g)].flatMap(m => m[1].split(/,\s*/)).filter(id => !usable(id))
if (rejected.length) say('3 of 9: correct citations', `Remove unsupported citations: ${rejected.join(', ')}. Mark unobserved facts UNKNOWN or DESIGN. Cite only reviewed originals.`)
if (blanks(reference)) say('3 of 9: write down what you see', `
${changes}
Record DESIGN separately from observations. Mark hidden areas UNKNOWN and describe how to check them.
Fill in REFERENCE.md (${blanks(reference)} blanks left). Keep the photographs open while you write.
Name the photograph numbers behind each answer. The starter room is NOT a model for your scene: the photographs are, first of all refs/${main}.jpg, and the wishes in CHOICE.md.`)
if (cited.size < Math.min(3, photos.length)) say('3 of 9: write down what you see', `
REFERENCE.md names only ${cited.size} photograph(s) from refs/. Behind every answer write the numbers where you see it, like (02, 07). Open them again if you are not sure.`)

// 4 ---------------------------------------------------------------- plan
const brief = read('BRIEF.md'), [plan, table = ''] = brief.split('## Objects')
const rows = table.split('\n').filter(l => /^\|/.test(l) && !/^\|\s*(-|Object )/.test(l)).map(l => l.split('|').slice(1, -1).map(c => c.trim())).filter(r => r.length >= 6)
const looked = result('find'), kinds = new Set((looked?.searches ?? []).map(s => s.split(':')[0]))
if (!looked?.offline && ((looked?.searches.length ?? 0) < (calm ? 6 : 3) || !kinds.has('model') || !kinds.has('texture'))) say('4 of 9, part A: look what can be downloaded', `
Scanned textures and models look more real than anything built from boxes. "npm run find" searches four free collections at once (${looked?.searches.length ?? 0} of at least ${calm ? 6 : 3} searches done).
Go through refs/${main}.jpg and REFERENCE.md and search for the general things you see: seats, tables, plants, lamps, clocks, bins, crates, tools, food, floor and wall materials.
  npm run find -- model "stool" "wall clock" "potted plant" "crate"
  npm run find -- texture "wood floor" "plaster"
  npm run find -- sky "city night"          only if one sees outdoors
OPEN downloads/sheet.jpg after each. Take a thing only if it looks like the one in the photograph: same kind, age and style. An antique chair in a new office is worse than a simple one you build.
Special things (machines, shop fittings, local products, signs) are not there: build those yourself.
  npm run add -- model <id> <id>            npm run add -- texture <id>`)
// the camera of the main photograph: without it, "similar" means nothing
const match = result('match'), matched = currentMatch(main)
if (!layoutFirst && !matched) say('4 of 9, part B: measure the main photograph', `
Your room must be THIS place, not one of the same kind. So find out where the photographer stood and how large things are.
For a measured rectangle on the ground, read the four-corner instructions in SKILL.md and run node scripts/plane.mjs first. If plane.json exists, reuse it and inspect shots/match/plane.png. Do not write a custom camera solver. Only use independently checked visible marks. Include separate high landmarks.
1. npm run match -- grid     OPEN shots/match/grid.jpg: refs/${main}.jpg with a ruler in %.
2. Choose 10 to 14 fixed points in it that you can also place in your room: where walls meet the floor or ceiling, corners of shelves, counters, door frames, lamps. Near and far, left and right, at least 3 on the floor and 2 high up. No people, no loose things.
3. Give each its place in the photograph (x, y in %) and in your room in metres (x, height, z). The view goes towards -z. Start from things of known size: door 2.1 m, floor tile 0.3 to 0.6 m, table 0.72 m, counter 0.9 to 1.1 m, a person 1.6 to 1.7 m.
   npm run match -- grid --zoom=30,60    saves shots/match/${main}-zoom-30-60.jpg. Repeat for each landmark and open each named crop.
   The ground is height 0, a kerb 0.15. Never change a height only to make the numbers fit: change the distance.
4. Write them into match.json. For every point specify basis (official, manufacturer, measured, estimated), source and region (e.g. west balcony). People and generated pictures cannot anchor the fit. Run npm run dimensions, npm run regions and npm run match. First it shows every point enlarged in shots/match/clicks.jpg: look at EACH one, move it exactly onto its thing and write what lies under the cross. This decides everything that follows: one point on the wrong net post turns the whole camera.
5. Run it again: it finds the camera on which most points agree and names the others. Correct those (first the circle, then the size) and repeat until it says PASS, NEAR ENOUGH or ROUGH with no regional failure. Moving points about only to make it less strict makes the scene wrong.
${match?.tries >= 12 ? 'MANY TRIES ALREADY. This photograph is hard to measure. If the user did not ask for an exact copy, write  layout  behind Start in CHOICE.md: then it gives the style only and nothing has to be measured.\n' : ''}Use at least 60% of the image width and 45% of its height across all measured points. When improving a fixed layout, preserve its positions and measure against them. If the landmarks cluster on one plane, use independently supported features outside it. Do not write your own camera file, relax coverage or continue to approval without the official match. Report a blocker if the photograph lacks sufficient evidence.
The photograph was chosen because it shows what the user wants. NEVER change to another one because this one is hard to measure.
${match && !match.ok ? 'The last run did not pass. Run npm run regions. Largest errors: ' + match.errors.filter(e => e[1] > 5).map(e => `${e[0]} (${e[1]}%)`).join(', ') : ''}`)
if (blanks(plan)) say('4 of 9, part C: where, when, what, who, how', `
Fill in the upper part of BRIEF.md (${blanks(plan)} blanks left). Write whole sentences: they become pictures in the next part, and every later decision is taken from them.`)
const panel = result('panel')
if (lockedStamp() && !locked()) say('back to the approved layout', `
You changed places, sizes or colours in panel.json. They are approved and painted, and the room is built after them: changing them now would mean to paint and build again.
Run:  npm run panel -- --back     Then make the change you wanted in the ROOM: shapes in rough.mjs (that is allowed), models/ and src/objects.ts, small things in src/layout.ts, colours and patterns with npm run materials.`)
if (layoutFirst && !(checkedPanel() && matched)) {
  if (!checkedPanel() || !existsSync('refs/invented/main.png')) say('4 of 9, part B: design the whole place in 3D', `
${panel?.faults?.length ? 'Not yet: ' + panel.faults.join(' / ') : ''}
You decide the room. Nothing is measured in a photograph: design it from what the photographs taught you, from the wishes in CHOICE.md, and from real sizes.
Look at the finished example first: ${guide.replace(/references\/$/, '')}examples/bathroom/panel.json and rough.mjs
1. panel.json (npm run panel without the file shows its form): the room and its 10 to 25 most important things, in metres. "main" = the style photograph ${painted ? 'as it was' : main}. EVERY WISH IS A THING IN IT: ${kept.map(w => w.split('=')[0].trim()).join('; ')}. ${personal ? 'The user gave a picture: same walls, same things, same sides, judged by eye.' : ''}
   SIZES ARE LOOKED UP, NEVER GUESSED:  npm run size -- sofa armchair table lamp
   Doors, windows, lamps and what makes the place lived in belong to it too. A row of equal things is ONE line. Lines on a floor and outdoors the buildings are things as well.
   LEAVE WAYS: a visitor walks in and up to the sofa, the chairs, the table, the shelf and the door, 0.6 m wide or more, not only one gap in front of the camera. npm run panel checks it NOW, because later the large things must stay where the painted picture shows them.
   "camera": the corner from which one sees most of it, at eye height. "differs": "own design", or what differs from the picture of the user.
2. rough.mjs: 3 to 20 simple shapes for each thing, so that everybody recognizes it at once: folds in a curtain (k.cloth), leaves on a plant (k.leaves). Padded things are never boxes: k.sofa, k.armchair, k.soft, k.pillow, each with its own form (arms, legs, back), so that two chairs do not look the same. The picture is painted over these shapes, so a plain box becomes nonsense.
   Repeats and slopes: references/architecture.md in the skill (k.bay, k.repeat, k.stairFlight, k.stadiumStand).
3. npm run panel     (seconds) OPEN refs/invented/sheet.jpg and use.jpg. Then  npm run space  : is every gap one that somebody uses? Correct and repeat until you would live there.`)
  say('4 of 9, part C: paint the main picture over the layout', `
Run:  npm run panel -- --paint     (about 2 minutes, long timeout)
OPEN refs/invented/painted.jpg: left your layout, right the picture. Same things at the same places, and the look the user wants?
A thing became something else: its shape in rough.mjs is not recognizable; improve it and paint again. Only the look is wrong: change "style" or "look" in panel.json and paint again.
It writes the number of the picture into CHOICE.md by itself. --use=NN goes back to an earlier picture of the same layout.`)
}
if (!checkedPanel()) say('4 of 9, part D: see the whole scene before building it', `
${panel?.faults?.length ? 'BLOCKED: ' + panel.faults.join(' / ') : ''}
For repeats and sloping structures read references/architecture.md in the skill. Use k.stadiumStand, k.stairFlight, k.bay or k.repeat. Run npm run orientation.
Make a simple 3D model of the whole place and show it from four sides. All views come from this one model, so they cannot contradict each other. Never paint views one by one from words: each becomes a different place.
${changes}
Put each required change in panel.json differs and BRIEF.md. Model it at full quality. Mark inferred placement guess: true.
Look at the finished example first: ${guide.replace(/references\/$/, '')}examples/bathroom/panel.json and rough.mjs
1. panel.json (npm run panel without the file shows its form): the room and the 6 to 25 most important things with size and place in metres, the same metres as match.json. Each thing once. SIZES ARE LOOKED UP, NEVER GUESSED:  npm run size -- "<maker and model>"  for everything that has a name (train, car, machine, building),  npm run size -- door chair counter  for everyday things; the rest is measured in the photograph beside them. Have you a web search tool (web_search, read_page)? Use it for official dimensions and rules: sports fields, vehicles, platforms, stairs, furniture of a brand. What refs/${main}.jpg shows is taken from it; the rest gets "guess": true.
   LINES AND FIELDS ON THE FLOOR are things too (a court, parking bays, a crossing): one line in panel.json, 0.01 high, size looked up, and what stands on them is placed after them (a hoop over the middle of its painted area, not beside it).
   OUTDOORS THE BUILDINGS ARE THE THINGS: every building of the street is one line, standing on the ground, with its real width, depth and height (storeys x 3.5 m), and the row is closed: no gap that shows nothing. A screen or billboard hangs ON a building, never in the air: its building comes first. In rough.mjs they may be plain volumes with rows of windows; later K.facade makes them real.
   A ROW OF EQUAL THINGS (seats, posts, lamps, taxis) is ONE line, as long as the row, not one line for each piece.
2. "differs": go through the photograph again. Is every LARGE thing of it in your list, with its full length? Never replace or leave out a large thing (a bathtub, a counter, a stair) unless the user said so. In doubt ask now. SOMETHING WAS REPLACED? Then everything that served the old thing moves with the new one: mirror, lamp, shelf, tap, chair. What the photograph shows keeps its place; the NEW thing gets the place and the size that fit to it. Fitted furniture fills its niche from wall to wall or up to the next thing; it does not end with a gap in the middle of nowhere.
3. rough.mjs: 3 to 20 simple shapes for each thing, so that everybody recognizes it at once. A curtain needs folds and a rail, a shower needs rail, head, hose and tap. Plain boxes are not accepted: nobody can judge them, and image models turn them into nonsense.
4. npm run panel     (seconds) OPEN refs/invented/check.jpg. LEFT must show the subject from the measured camera. RIGHT is the original with outlines. Check visibility before comparing outlines. Inspect refs/invented/visibility.json. OPEN shots/inspect/panel.jpg and panel-edges.png. Compare each region independently. If blocked run npm run repair and address the first cause. OPEN refs/invented/sheet.jpg: right walls, right sizes, everything recognizable, nothing twice? Then  npm run space  : it lists how much space is between each thing and its neighbours. Read every line: would you leave exactly this gap? A gap is closed, or somebody or something uses it. OPEN refs/invented/use.jpg: the same room through the eyes of those who use it. Would you hang it so at home? Repeat until all is right.
5. npm run panel -- --real     (about 4 minutes, long timeout; only if there is an image server or tool) makes the same four views with real materials: refs/invented/mood.jpg. Something wrong there comes from a bad shape in rough.mjs: improve the shape, not the words.
The real photographs stay the measure; an invented picture is never shown as the real place.`)
const regionalReview = read('REVIEW.md').split('## Regional review')[1]?.split(/^## /m)[0] ?? ''
const incomplete = panel.metrics.filter(m => !regionalReview.split('\n').some(line =>
  line.toLowerCase().startsWith('- '+m.name+':') && line.length>40 && !line.includes('___')))
if (!layoutFirst && incomplete.length) say('4 of 9: review individual regions before approval', `
OPEN shots/inspect/panel.jpg first, then panel-edges.png in the same folder. Review the original on the left and actual model on the right independently of the scores.
Write ## Regional review in REVIEW.md. Missing: ${incomplete.map(m=>m.name).join(', ')}.
One line per region, for example - left: <visible subject, model difference, correction or uncertainty>.
No reliable calibration points in: ${match.regional.filter(g=>g.state==='UNVERIFIED').map(g=>g.name).join(', ') || 'none'}. Verify visually and disclose uncertainty. Do not make up dimensions.
If the visible structure is wrong, repair the geometry, run npm run panel again and refresh these notes. See references/architecture.md.`)
const planDecision = decision('plan', locked())
if (planDecision.state === 'revise') say('4 of 9: revise the plan', `Requested changes: ${planDecision.words}. Fix panel.json or rough.mjs, rerun npm run panel and show the revised views. Do not proceed on a rejection.`)
if (open_(7) || planDecision.state === 'pending') say('4 of 9, part D: show the panel to the user', `
${layoutFirst ? `Show the user ${process.cwd()}/refs/invented/painted.jpg (the layout and the GENERATED picture made from it) and` : 'Open shots/inspect/panel.jpg and note mismatches first, especially regions with no reliable landmarks. Show the user'} ${process.cwd()}/refs/invented/sheet.jpg (the plan), use.jpg beside it if available (what the people in the room see) and, if you made it, mood.jpg beside it (the same with real materials). Say what differs from the photograph and which places are guessed. Ask in one message:
  "This is how I imagine the whole place, seen from four sides. Is everything on the right wall? What is wrong or missing? What moves in it?" Name the things whose place you only guessed.
${ask}
Write the answer into its line in CHOICE.md. Run npm run decide -- plan approved "exact answer" only for explicit approval. Use revise for requested changes or delegated with the explicit instruction to work independently. Never treat silence as consent.`)
const mainOnes = mainThings(rows), isMain = r => calm || mainOnes.has(r[0])
const thin = rows.filter(r => r.slice(0, 5).some(c => !c || c.includes('___')) || r[4].split(/[,;]/).length < (calm || mainOnes.has(r[0]) ? 8 : 1))
if (rows.length < (calm ? 12 : 6) || thin.length) say('4 of 9, part E: list every thing in the scene', `
Go through refs/${main}.jpg and refs/invented/sheet.jpg from left to right, near to far, floor to ceiling, and fill the table in BRIEF.md: one row for each kind of thing, also the small ones and those that move. It has ${rows.length} rows (${calm ? 12 : 6} or more are needed).
refs/invented/objects.txt has these rows ready from your panel: copy them, correct them, add what is missing.
Label hidden parts INFERRED and requested changes DESIGN. Do not invent observations to meet a parts count.
Small things come first, then what carries them (goods before the shelf, cups before the counter).
${thin.length ? `These rows are not complete, or name too few parts (${calm ? '8' : '8 for the largest things'}, separated by commas): ${thin.map(r => r[0]).slice(0, 8).join(', ')}` : ''}
The sizes in match.json are measured: use them. Other sizes: ${guide}realism.md. Leave the LAST column as ___ for now.`)
const pictures = (part, list) => {
const faceless = list.filter(r => !itemPicture(r[0]))
if (faceless.length) say(`${part}: one picture for each ${calm ? 'thing' : 'large thing'}`, `
Start with a clear original. Generated crops and sides suggest designs only. Never infer dimensions, hidden hardware or materials from them. Missing: ${faceless.map(r => r[0]).join(', ')}
Best is a piece of a real photograph:   npm run item -- "${faceless[0][0]}" --crop=${main}:left,top,right,bottom     (in %, the ruler is in shots/match/grid.jpg)
Not in a photograph, or there in another colour or shape than the user approved: cut it out of the approved panel, refs/invented/mood.png (2 x 2 pictures in one, so 0 to 50 % is the left half):   npm run item -- "${faceless[0][0]}" --crop=mood:left,top,right,bottom
What neither shows clearly:       npm run item -- "${faceless[0][0]}"      paints it from its row in BRIEF.md. All that are left:  npm run item -- --all
OPEN each one: is it the right kind, age and shape?`)
const sided = result('views')?.names ?? {}, sideless = list.filter(r => (calm || !thinThing(r)) && !sided[r[0]]?.startsWith('skip') && missingSides(r[0]).length)
if (sideless.length) say(`${part}: the sides of the ${calm ? 'things' : 'large things'} (${sideless.length} left)`, `
One picture shows one side. Whoever builds after it guesses the rest, and guessed things look cheap. So ${calm ? 'each thing' : 'each thing that fills the view'} gets four pictures: front, side, back, top. The next one: ${sideless[0][0]}   (missing: ${missingSides(sideless[0][0]).join(', ')})
1. OPEN ${itemPicture(sideless[0][0])} and count what is real already. Look through reviewed originals in refs/ for its other sides, those of the user first.
   Another photograph shows a side:   npm run views -- "${sideless[0][0]}" --side=07:left,top,right,bottom     (also --front= --back= --top=)
   Its picture is exactly the front:  npm run views -- "${sideless[0][0]}" --front=item
2. The same command proposes unseen sides as GENERATED designs, from the available picture (about 2 minutes each; use a long timeout). Without an image server it prints the prompt for Gemini or ChatGPT.
3. OPEN refs/items/${slug(sideless[0][0])}/sheet.jpg. The same object in all: same colours as in the approved panel, same number of parts, nothing invented on the back? If not:  npm run views -- "${sideless[0][0]}" --only=<side>
Only for things without other sides (signs, posters, lamps in the ceiling), for goods made with K.goods, and for things you download:  npm run views -- "${sideless[0][0]}" --skip="<why>"
Still to do: ${sideless.map(r => r[0]).join(', ')}`)
}
if (calm) pictures('4 of 9, part F', rows)
if (calm && open_(8)) say('4 of 9, part F: show the things to the user', `
Show the user ${process.cwd()}/refs/items/sheet.jpg and say plainly which sides are real and which are generated. Ask in one message:
  "I will build each thing after these pictures. Which ones are wrong? Do you have a photograph of a side that is only generated here?"
${ask}
Write the answer into its line in CHOICE.md (last line; if an older project has none, add:  - Shown the pictures of the single things (refs/items/sheet.jpg). The user's answer, word for word: ___ ). Pictures they reject are made again; their photographs go into refs/mine/, then  npm run refs  and  npm run views -- "<name>" --back=<number>`)
const printed = part => {
// pictures for everything printed
let art = []
try { art = JSON.parse(read('art.json') || '[]') } catch { say(`${part}: pictures for everything that is printed`, 'art.json is not valid JSON. Repair it, then run  npm run paint') }
const counted = +(plan.split('\n').find(l => l.startsWith('- Printed and packed things'))?.replace(/^.*?: /, '').match(/\d+/)?.[0] ?? 0), need = counted < 3 ? 0 : Math.min(40, Math.max(calm ? 6 : 3, Math.round(counted * 0.6))), painted = result('paint')
if (need && (art.length < need || !painted || (!painted.ok && !painted.prompts))) say(`${part}: pictures for everything that is printed`, `
Real places are full of designed things: packets, labels, magazines, posters, menus, notices, screens. One flat colour with one word on it looks like a toy.
Write art.json, one line for each DIFFERENT thing you see in the photographs. You counted ${counted}; ${need} or more lines are needed, there are ${art.length}. A shop, library, bar or pharmacy needs 30 to 40.
  { "id": "chips_salt", "form": "bag", "text": "<name in the language of the place>", "look": "<what is on it, which colours>" }
Forms: bag, cup, can, bottle, carton, wrap, tray, book, poster, banner, picture. Use the forms you SEE most in the photograph, in the same proportions: many soft bags there means many bags here.
Invented names, no real brands. Then run (long timeout, about 15 s a picture):  npm run paint
OPEN art/sheet.jpg.
Things you see and could not download: first  npm run photo3d  from a photograph of them. Irregular solid ones that fail there (fried food, pastry, soft toys): lines with  "form": "solid", "look": "one ...", "height": 0.05   and then  npm run sculpt  (see "Models made from a picture" in ${guide}engine-guide.md).
The pictures come from ComfyUI if there is a server. If not, the command prints the prompts for Gemini (Nano Banana), ChatGPT or any image tool you or the user have.
Important signs with exact wording: draw the text yourself in src/prints.ts, painted letters are often wrong.`)
}
if (calm) printed('4 of 9, part G')

// from here on the room is built after the approved layout
if (layoutFirst && checkedPanel() && !lockedStamp()) {
  mkdirSync(LOCK, { recursive: true })
  for (const f of ['panel.json', 'rough.mjs']) if (existsSync(f)) copyFileSync(f, `${LOCK}/${f}`)
  writeFileSync(LOCK + '/stamp', roomStamp())
  // the places are known already: nobody types them again
  const rowsReady = read('refs/invented/layout.txt'), file = read('src/layout.ts')
  if (rowsReady.trim() && !/^\s*\{ *name:/m.test(file)) {
    writeFileSync('src/layout.ts', file.replace(/(export const LAYOUT: Place\[\] = \[\n)/, (m) => m + rowsReady.trimEnd() + '\n'))
    console.log('src/layout.ts is written: every thing of the approved layout stands at its place. Do not type it again; only add what is missing.')
  }
}

// 5 ---------------------------------------------------------------- empty building with light
const scene = readdirSync('src').filter(f => f.endsWith('.ts')).map(f => read('src/' + f)).join('\n'), review = read('REVIEW.md'), walk = result('walkaround')
const holes = 'Run "npm run walkaround". It must say PASS: no holes. The numbers of parts are only for reading.'
const layout = read('src/layout.ts'), places = [...layout.matchAll(/^\s*\{ *name: *(['"`])(.+?)\1.*$/gm)].map(m => ({ name: m[2], ready: /ready: *true/.test(m[0]), x: +(m[0].match(/\bx: *(-?[\d.]+)/)?.[1] ?? 0), z: +(m[0].match(/\bz: *(-?[\d.]+)/)?.[1] ?? 0) }))
const inScene = n => new RegExp(`b\\.object\\((['"\`])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\1`).test(scene), homeless = rows.filter(r => !places.some(p => p.name === r[0]) && !(better && (inScene(r[0]) || stays(r[0]))))
if (homeless.length) say('5 of 9, part A: the construction plan', `
Decide where every thing stands BEFORE building any of it. Write one line for each in src/layout.ts: place (x, z), height of its foot (y), turn (ry), size, ready: false.
Missing: ${homeless.map(r => r[0]).join(', ')}
The approved things of the panel are in src/layout.ts already: leave their lines as they are and add only what is missing. Architecture (ceiling, skirting, cornice) needs no line here and no row in BRIEF.md: it is built in src/scene.ts. The measured points in match.json say where the large things are. A thing that repeats gets one line for each place, all with the same name.
First correct GRID and ENV in src/config.ts, because the plan uses them: the edges of the room in the metres of match.json and panel.json. Do not move the room to put 0 in its middle. Then run  npm run plan  and OPEN shots/plan.jpg.`)
if (!checkedRoute()) say('5 of 9, part A: the construction plan', `
Mark each visitor destination walkTo: true. Keep the measured first VIEWS camera. If needed put a separate walkable entry first in VIEW_KEYS. Model real openings with separate solid sections. Never set through: true on solid obstacles.
Run:  npm run plan     ${result('plan') ? 'The last run found: ' + result('plan').bad.slice(0, 6).join('; ') : ''}
It finds things that overlap, float or cannot be carried. Correct src/layout.ts until it passes, and OPEN shots/plan.jpg: same sides and distances as in refs/${main}.jpg, fronts (red points) turned to the people?`)
const motion = plan.split('\n').find(l => l.startsWith('- What moves'))?.replace(/^- What moves( \([^)]*\))?(, or the word nothing)?: */, '') ?? '', still = /^\W*(nothing|none|no)\b/i.test(motion)
if (!still && !/^\s*\{ *name:/m.test(read('src/moves.ts'))) say('5 of 9, part B: how things move', `
You wrote: ${motion.slice(0, 300)}
Decide for each moving thing how it works physically, and write one line in src/moves.ts: which way, how fast, how quickly it speeds up and brakes, where and how long it stops, what starts it.
Real values: automatic door 0.5 m/s, lift 1.6, tram 11, train entering a station 14 (it brakes with 1 m/s2), ceiling fan 120 rpm. Its place in src/layout.ts is where it rests. A door with two leaves is two things, each with its own line.
Run:  npm run plan     It draws the way and fails if something stands in it. Nothing moves at all: write "nothing" behind "What moves" in BRIEF.md.`)
if (/SAMPLE (START|END)/.test(read('src/scene.ts'))) say(calm ? '5 of 9, part C: the empty building with grey blocks' : '5 of 9, part C: the whole room, with simple things', `
Read ${guide}engine-guide.md. Then:
a) src/config.ts: sizes, GRID, ENV, REFLECTORS, KEY.cut, VIEWS and SHOTS. The first view brings its picture with it: give it NO ref of its own. Other views may name a photograph that shows something similar, ref: '07'.
   The first view must stay  { name: '...', ...MATCH }  : that is the measured camera of refs/${main}.jpg. If the photographer stood behind a wall or in a doorway, leave it so: the picture is cut open there by itself, and visitors start inside.
b) src/scene.ts: remove everything between SAMPLE START and SAMPLE END, and both lines, but keep K.placeAll(b, solid). Build ONLY floor, walls, ceiling, openings and what lies behind them, ${calm ? 'in plain colours' : 'with the materials you found'}, and simple rows of lamps. In buildMoving() leave  return movers()  .
   Walls, floor and ceiling fill most of every picture: get them right first. Colours of "room" in panel.json, joints and panels as in the photograph, a surface without dark smudges.
   A hole in a wall has exactly the edges of its window or door in src/layout.ts (from, to, sill, h). Behind it stands something real and lit, never a black void; behind a door that opens, a plain lit wall 1 m away is enough. Do not enlarge ENV for it.
   K.placeAll puts the simple model from rough.mjs at every place of your plan by itself (a grey block if there is none). ${calm ? 'Textures come in step 7, the' : 'The'} final light comes in step 8.
   What you wrote under "Special light and matter" is switched on now, because it decides the light: ${guide}light-and-water.md.
c) npm run try -- 01     and open the picture.
   Can you see the whole room? Is there a gap round a window, a black hole, a door in front of the camera? Repair that before anything else.
d) npm run match -- scene     Something must stand at every measured point. Correct src/layout.ts until it passes.
e) ${holes}`)
// an improved scene: what the plan names is now a grey block; its old builder must go, or people bump into things that are not there
const old = better ? (result('blockout')?.old ?? places.map(p => p.name).filter((n, i, a) => a.indexOf(n) === i && inScene(n))).filter(n => !stays(n)) : []
if (old.length) say('5 of 9, part C: clear the old things out', `
What stands in src/layout.ts is no longer drawn from the old code: a grey block marks its place, and it comes back when the new object is ready. That is right, do not repair the picture.
Take the old calls out of buildStatic() and buildMoving() (also the solid.push that belongs to them, and small loose things that stood on them): ${old.join(', ')}
Keep the old functions in their files only if you want to improve them; then call them from src/objects.ts. Leave floor, walls, ceiling, openings, lamps with b.light, and  K.placeAll(b, solid)  at the end of buildStatic().
Run:  npx tsc --noEmit     npm run try -- 01     npm run match -- scene     (it says what is still built twice)
OPEN shots/01-*.png: an empty building with grey blocks, lit by its lamps.`)
if (better && !/\.\.\.MATCH/.test(read('src/config.ts'))) say('5 of 9: take the measured camera', `
In src/config.ts the first entry of VIEWS becomes  { name: '...', ...MATCH }  : the measured camera of refs/${main}.jpg. If it lies outside GRID or the walkable floor, make those larger.
Then npm run try -- 01  and open the picture beside the photograph.`)
if (!/\.\.\.MATCH/.test(read('src/config.ts'))) say('5 of 9: the first view has lost its camera', `In src/config.ts the first entry of VIEWS must be  { name: '...', ...MATCH }  . It is the measured camera of refs/${main}.jpg; look at other things with other views.`)
const ownRef = read('src/config.ts').match(/\.\.\.MATCH\s*,[^}\n]*\bref: *['"](\d\d)['"]/)?.[1]
if (ownRef && ownRef !== main) say('5 of 9: the first view is compared with the wrong picture', `In src/config.ts the first view has  ref: '${ownRef}'  behind  ...MATCH . Take it out: MATCH already names refs/${main}.jpg, the picture this camera belongs to. Then  npm run try -- 01  and  npm run compare.`)
if (!result('blockout')?.ok) say('5 of 9: put the large things where they stand in the photograph', `
Run:  npm run match -- scene     (after npm run try -- 01)
${result('blockout') ? 'Not there yet: ' + result('blockout').bad.join(', ') : ''}
${better ? 'Move and resize the things that are there until it passes, and take away what the photograph does not have. A large thing that is missing altogether gets a line in src/layout.ts.' : 'Correct places and sizes in src/layout.ts until it passes.'} Then open shots/01-*.png beside refs/${main}.jpg.`)
const steps = result('walk')
if (!steps?.ok) say('5 of 9: walk through it', `
Run:  npm run walk     It sends the real visitor through your room: away from the start, and up to every piece of furniture and every door.
${steps ? 'The last run found: ' + steps.bad.slice(0, 5).join('; ') + '\nOpen the way in src/layout.ts, src/scene.ts (solid.push) or floorAt(). Never set through: true on something solid. Large things of the approved layout stay where they are: small ones move first.' : 'A picture can look right while nobody can take a step in it.'}`)
if (!walk || (walk.share > 0.002 && !review.includes('## Surfaces'))) say('5 of 9: close the holes', holes)
if (!result('stands')?.ok) say('5 of 9: does everything stand on something?', `
Run:  npm run stands     It finds pieces of the finished scene that touch nothing, and cameras that stand inside something.
Build what carries them in the photograph (pole, rod, bracket, beam), or move them to it. ${result('stands') ? 'It failed last time.' : ''}`)
// the picture that is compared with the main photograph
const hero = () => Object.entries(result('compare')?.notes ?? {}).find(([k, v]) => v.ref === main && !k.includes('night')), dark = (hero()?.[1].say ?? []).filter(s => /DARK|MUCH BLACK/.test(s))
if (!result('compare') || blanks(review.split('## Round')[0])) say(better ? '5 of 9: compare the scene as it is with the photograph' : '5 of 9: compare the empty building with the real one', better ? `
Run:  npm run try -- <all shot numbers>   and then   npm run compare
OPEN the pictures in shots/compare/. Real is LEFT, yours is RIGHT. Correct brightness, ceiling, lamps, wall and floor colour now: every object is judged in this light.
Then write the ten clearest differences into REVIEW.md, the largest first. Look at the THINGS: which are plain boxes, bare print or the wrong shape beside the real ones?` : `
Run:  npm run try -- <all shot numbers>   and then   npm run compare
OPEN the pictures in shots/compare/. Real is LEFT, yours is RIGHT. Compare ceiling, lamps, brightness, wall and floor colour. TOO EMPTY is normal now; TOO DARK is not.
The edges of the blocks must lie where the edges of the real things lie. Correct building, blocks and lamps until they agree. Then answer the question under "Empty room" in REVIEW.md.`)
if (dark.length && !review.includes('## Round')) say('5 of 9: the light is not the light of the photograph', `
${hero()[0]}: ${dark.join('\n')}
More rows of lamps, stronger b.light, paler walls and ceiling: do it now, every object is judged in this light. Then npm run try -- 01 and npm run compare.`)
if (calm && open_(5)) say('5 of 9: show the layout to the user', `
Show the user ${process.cwd()}/shots/plan.jpg and ${process.cwd()}/shots/compare/${hero()?.[0] ?? '01-hero-day'}.jpg, and how to walk around in it (npm run lan, then the address with port 5191); key M shows the reference picture of each place beside it, a click on it stands there). Ask in one message:
  "${better ? 'This is the layout beside your photograph, before I improve the single things.' : 'This is the construction plan, and the layout in grey blocks beside your photograph.'} Is the size, the arrangement and the light right? What looks wrong?"
${ask}
Write the answer into its line in CHOICE.md, and repair what they named before you go on.`)

const textures = title => {
// a street or a view: far things are there, and soft like in the photograph
const deep = Math.max(0, ...places.map(p => Math.hypot(p.x ?? 0, p.z ?? 0))), lensLine = read('src/config.ts').match(/LENS = \{[^}]*\}/)?.[0] ?? ''
if (deep > 60 && /blur: 0[ ,}]/.test(lensLine) && !review.includes('- lens:')) say(`${title}: the distance`, `
Your scene reaches ${Math.round(deep)} m. Read "Streets, views and distance" in ${guide}engine-guide.md and set LENS and FOG in src/config.ts: focus on the main thing in front, blur about 0.004, far about ${Math.max(600, Math.ceil(deep * 3 / 100) * 100)}.
Far things stay BUILT. The lens and the haze make them soft; leaving them out, or a blurred picture in their place, is wrong as soon as somebody walks.
OPEN shots/01 after npm run try -- 01: near things sharp, far things soft but clearly there, and no black gap or bare edge of the world between them.
Is everything sharp in your photograph? Then write in REVIEW.md:  - lens: all sharp in photograph NN`)
// the machine does the work: the AI only says what each surface is made of
const mat = result('materials')
if (existsSync('scripts/materials.mjs') && !mat?.ok) say(`${title}: what is it made of?`, `
The shapes and places are right; now the plain colours become real materials. Most of what makes a picture look real comes from this step.
Run:  npm run materials     It lists every large surface that is still paint, the largest first, in materials.json.
OPEN refs/${main}.jpg and close photographs. Fill in "is" for each: two words for the real material, "clay court", "brushed concrete", "oak", "wool carpet". Only what is really smooth paint or plastic there: "paint".
Billboards, posters, signs, screens and shop windows have no material, they have a PICTURE: "screen: perfume advertisement, face of a woman, magenta and gold" (glows), "poster: ..." (does not). Also "glass", "steel". Boards with different pictures need different colours in the code.
Run it again: it searches Poly Haven and ambientCG, colours the best material like the approved surface and puts it on. You do not edit src/ for this.
OPEN downloads/materials.jpg and choose better ones with --pick; then  npm run try -- 01  and OPEN the picture: right material, right size of the pattern?${mat ? `\nStill open: ${mat.open} surface(s).` : ''}`)
const painted = (mat?.paint ?? []).reduce((t, p) => t + p[1], 0), allArea = (() => { try { return JSON.parse(read('materials.json')).reduce((t, m) => t + m.m2, 0) } catch { return 0 } })()
if (mat && allArea && painted / allArea > 0.7 && !review.includes('- paint:')) say(`${title}: nearly everything is "paint"`, `
You called ${Math.round(100 * painted / allArea)} % of the large surfaces plain paint. Real places are hardly ever like that: plaster has grain, concrete has pores, plastic seats have a skin, floors are worn.
OPEN the closest photograph of each of these again: ${mat.paint.slice(0, 5).map(p => p[0].replace('|', ' ')).join(', ')}. Correct "is" in materials.json and run npm run materials.
Really all smooth paint? Then write in REVIEW.md:  - paint: <surface> (<photograph>), <surface> (<photograph>)`)
const skin = review.split('## Surfaces')[1]?.split(/^## /m)[0] ?? '', bare = ['floor', 'walls', 'ceiling', 'largest object'].filter(s => !skin.split('\n').some(l => l.toLowerCase().startsWith('- ' + s + ':') && l.length > 50 && !l.includes('___')))
if (bare.length) say(title, `
Nothing may stay a flat colour that is not one in the photograph.
Go through floor, walls, ceiling, skirting, door frames, the largest object, wood, metal, fabric:
  npm run find -- texture "..."   and   npm run add -- texture <id>   ->  K.scan('<id>', { tint, scale }), with { floor: true } for floors
  nothing suitable: npm run surface makes one; exact joints with K.scan(..., { joint })     dirt and wear where the photographs have them: K.wear
Run  npm run try -- 01  after each one and OPEN it: right size of the pattern, right colour, no visible repeats?
Then write in REVIEW.md, under the heading "## Surfaces", one line each:  - floor: <material used> | <what differed from the photograph, what you changed>
Missing: ${bare.join(', ')}`)
}
if (!calm && !better) {
  textures('5 of 9: real surfaces for the room')
  if (!result('version1')) {
    record('version1', true)
    say('5 of 9: the first complete version', `
The whole room stands: real surfaces, its light, and a simple model of every thing. From now on it only gets better, and it can be shown at any time.
Run:  npm run try -- 01     and OPEN it beside refs/${main}.jpg. Then  npm run lan  in the background.
Tell the user in two sentences that they can already walk through it (the address that it prints), and that the details come next, the largest things first. DO NOT WAIT for an answer: go on. If they write something, that comes first.`)
  }
}

// the strict judge: numbers, no opinions. It guards every pass
const thing = n => { try { return JSON.parse(read('panel.json')).things.find(t => t.name.toLowerCase() === n.toLowerCase()) } catch { return null } }
const strict = !better && existsSync('panel.json') && existsSync('rough.mjs')
const sculta = bySculta(), ext = sculta ? 'sculta' : 'cad.mjs', run = sculta ? 'npm run sculta' : 'npm run cad'
const judged = title => {
  if (!strict) return
  const j = result('judge')
  if (!j?.fresh) say(`${title}: let the judge look at it`, `
Run:  npm run try -- 01     then     npm run judge
It measures your room against the approved one and against what real things are like (hollows, mirrors, glass, round shapes, holes in walls, black places, wrong colours). It names each fault, the worst first.
OPEN shots/judge/faults.jpg if there are faults. Then npm run next.`)
  if (!j.ok && (j.still ?? 0) < 2) say(`${title}: repair what the judge found (${j.points} of 100 points)`, `
${j.faults.slice(0, 4).map((f, i) => `${i + 1}. ${f.kind.toUpperCase()}: ${f.thing}\n   ${f.text}`).join('\n')}${j.faults.length > 4 ? `\n(${j.faults.length - 4} more: npm run judge shows them)` : ''}

Repair ALL of these in one go, THEN take one picture: a picture costs more time than a repair. Find the cause in the files, not in the test:
  shape, hollow, mirror, glass, too square -> ${sculta ? 'models/<name>.sculta , npm run sculta -- <name>     (npm run sculta -- --help-language shows the words)' : 'models/<name>.cad.mjs , npm run cad -- <name>     (npm run cad shows the words)'}
  place -> src/layout.ts     hole in the wall, black hole, building -> src/scene.ts     colour -> the lamps and walls first
Then:  npm run try -- 01     npm run judge
Worse than before?  npm run judge -- --back   puts the best state back. Two tries without more points: npm run next goes on by itself, do not try a third time. Nothing helps for one thing: ready: false in src/layout.ts, the approved simple model is better than a wrong one.
Only if a real photograph shows that the judge is wrong: write  ON PURPOSE: <photograph and why>  into the last column of the row of this thing in BRIEF.md. The user reads that in the report.`)
}
/** asked once at each of these points; the final test asks again */
const gate = (key, title) => { if (!strict || result(key)) return; judged(title); record(key, true) }
if (strict && /Your scene is being prepared/.test(read('index.html'))) say('6 of 9: the sign of the starter', `
The page that everybody sees while the scene loads still says "Your scene is being prepared". Write the name of YOUR scene into index.html: <title>, <h1> (its name) and <p> (place or subtitle), and look whether src/prints.ts still prints it on a sign.`)
if (!calm && strict) {
  if (sculta && !result('sculta-start')) {
    const things = JSON.parse(read('panel.json')).things, code = read('src/objects.ts'), big = t => t.size.slice().sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a * b),
      left = things.filter(t => !existsSync(`models/${cadId(t.name)}.sculta`) && !code.includes(`'${t.name}':`) && !code.includes(`"${t.name}":`)).sort((a, b) => big(b) - big(a)), now = left.slice(0, 3)
    if (now.length) say(`6 of 9: exact shapes with Sculta, the largest first (${left.length} left)`, `
The user wants the objects made with Sculta. Read once: "Models built with Sculta" in ${guide}engine-guide.md, and  npm run sculta -- --help-language
Now make these ${now.length}:
${now.map(t => `  - ${t.name}: ${t.size.join(' x ')} m (x, height, z); ${t.look ?? ''}\n    models/${cadId(t.name)}.sculta , then  npm run sculta -- ${cadId(t.name)} , in src/objects.ts:  '${t.name}': (b) => { K.model(b, '${cadId(t.name)}', 0, 0, 0) }${needText(t) ? '\n    ' + needText(t) : ''}`).join('\n')}
Draw each one AS IT STANDS IN THE ROOM, with exactly this size: Sculta x = x of the room, Sculta z = height, Sculta -y = z of the room (towards the photographer). Its foot at height 0, its middle at 0,0. Then its line in src/layout.ts needs no ry: only  ready: true.
Outline first, from the simple model in rough.mjs and the photograph; then round-overs, then joints, screws, handles. Something made of many equal pieces (chairs in rows, slats): draw ONE, repeat it in src/objects.ts with K.model in a loop.
OPEN shots/sculta/<name>.png each time. Large parts of the building itself (roof beams, stairs, railings) can be made the same way.
A hint above names a word with c. ? That is the other tool; in Sculta: c.turn = revolve, c.sweep = tube, c.vessel and .cut = difference, c.plate = extrude2d of a fillet2d.
Not for Sculta: cloth, leaves, food (npm run find, or K.simple), things that a collection has. Give those their own line in src/objects.ts.
After these:  npx tsc --noEmit     npm run plan     npm run try -- 01     and OPEN the picture.`)
    record('sculta-start', true)
  }
  if (!sculta && !result('cad-start')) say('6 of 9: exact shapes for everything, by one command', `
Run:  npm run cad -- --start     (10 to 60 seconds; the first time it fetches the CAD kernel, 50 MB)
It turns ALL approved simple models into exact ones: same size and place, but with round-overs, real hollows, mirrors and glass. It writes models/<name>.cad.mjs, enters them in src/objects.ts and sets them to ready.
Do NOT write these shapes by hand with b.box: this is quicker and better. What it names under LEFT AS THEY ARE keeps its simple model for now.
Then:  npx tsc --noEmit     npm run try -- 01     and OPEN the picture.`)
  gate('gate-start', '6 of 9')
}

// 6 ---------------------------------------------------------------- one object at a time
const made = result('studio')?.objects ?? {}, has = n => Object.keys(made).find(k => k.toLowerCase() === n.toLowerCase())
if (better) for (const r of rows) if (stays(r[0])) { made[has(r[0]) ?? r[0]] = { file: '', stamps: ['before', 'kept'] }; r[5] = !r[5] || r[5].includes('___') ? 'stays as it was' : r[5] }
const written = rows.filter(r => isMain(r) && has(r[0]) && r[5] && !r[5].includes('___')), known = result('judged')?.names
if (known) {
  const fresh = written.filter(r => !known.includes(r[0]))
  if (fresh.length > 1) say('6 of 9: judged too many at once', `
You wrote ${fresh.length} judgements in one go: ${fresh.map(r => r[0]).join(', ')}. That is guessing, not looking.
Put ___ back into the last column of all of them except "${fresh[0][0]}".`)
}
const hollow = written.find(r => r[5].length < 60 || /no change|looks good|looks correct|none needed/i.test(r[5]) || (made[has(r[0])].stamps?.length ?? 2) < 2)
if (hollow) say(`6 of 9: judge again: ${hollow[0]}`, `
${(made[has(hollow[0])].stamps?.length ?? 2) < 2 ? 'This object was photographed only once, so nothing was repaired after looking.' : 'The judgement does not say what differs from the photograph.'} A first version is never like the photograph.
OPEN ${made[has(hollow[0])].file} (left: how it should look). Compare outline, colours, how full it is, print, small parts. Repair the three clearest differences,
run  npm run studio -- "${hollow[0]}"  , look again, and write in its row what differed and what you repaired.
Bolts and boxes added only to raise the number of parts do not count: add what the photograph shows.`)
record('judged', true, { names: written.map(r => r[0]) })
if (calm && written.length && open_(6)) say('6 of 9: show the first finished object to the user', `
Show the user ${process.cwd()}/${made[has(written[0][0])].file} (left: the real one or the picture you build after). Ask in one message:
  "This is the first finished object. Everything else will be built like this. Does it look like the real one? What is wrong or missing?"
${ask}
Write the answer into its line in CHOICE.md, and repair what they named before you go on.`)
const face = r => (r[1].match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a * b, 1)
/** made by npm run cad -- --start, or by hand in the same way */
const drawn = n => existsSync(`models/${cadId(n)}.${ext}`)
/** finished in the studio, but the simple model still stands in the room */
const waitingNow = () => [...new Set(places.filter(p => !p.ready).map(p => p.name))].filter(n => { const r = rows.find(r => r[0] === n); return r && has(n) && (!isMain(r) || (r[5] && !r[5].includes('___'))) })
const intoRoom = () => { const now = waitingNow(); if (now.length) say(`6 of 9: into the room: ${now.join(', ')}`, `
In src/layout.ts, for every line of ${now.length > 1 ? 'these' : 'this'}: ready: true. Built on K.simple it keeps place and size, without ry. Built with its front to +z instead: also give ry, the way its front looks (0 = towards +z, Math.PI / 2 = +x, Math.PI = -z, -Math.PI / 2 = -x), and the size seen from its front.
Run:  npm run plan     npm run try -- 01     and OPEN the picture. It replaces the simple model: same place, same size, right way round, and does the room look BETTER than before? If not, set it back to ready: false and improve it first.`) }
if (!calm) {
  const wrong = rows.find(r => has(r[0]) && made[has(r[0])].off?.length && !/ON PURPOSE:/.test(r[5]))
  if (wrong) say(`6 of 9: not the approved thing: ${wrong[0]}`, `
${made[has(wrong[0])].off.join('\n')}
The user approved the simple model. Begin again from ${drawn(wrong[0]) ? (sculta ? `models/${cadId(wrong[0])}.sculta and the shapes in rough.mjs` : `the exact model: delete models/${cadId(wrong[0])}.cad.mjs, run  npm run cad -- --start "${wrong[0]}"`) : `K.simple(b, '${wrong[0]}')  in src/objects.ts`}  and add details to it, then  npm run studio -- "${wrong[0]}"  .
Only if the approved model itself is wrong, shown by a photograph: write  ON PURPOSE: <why>  into the last column of its row in BRIEF.md.`)
  intoRoom()
  rows.sort((a, b) => face(b) - face(a)) // what fills the view comes first
  const next = rows.find(r => isMain(r) && (r[5].includes('___') || !r[5] || !has(r[0])))
  if (next) pictures('6 of 9, pass 1', [next])
  else if (rows.some(r => !has(r[0]))) printed('6 of 9, pass 2')
}
const index = rows.findIndex(r => isMain(r) && (r[5].includes('___') || !r[5] || !has(r[0])))
if (index >= 0) {
  const r = rows[index], name = r[0], done = has(name), nth = `${rows.filter((q, i) => i <= index && isMain(q)).length} of ${rows.filter(isMain).length}`
  const how = `   - plants, pots, vases, bottles, bowls, dishes, lamps, kettles, fruit, figures -> npm run photo3d -- "<name>" --photo=<photograph of it>  : FIRST choice whenever a photograph shows the thing whole. You read places off a grid, the tool measures, builds, compares and gives marks; 10 s a try. Several at once: name them all, then npm run photo3d -- --all ; can you start subagents, give each ONE object ("Objects out of a photograph" in ${guide}engine-guide.md)
   - furniture, frames, baskets, crates, clocks, and plants without a good photograph -> look for a scan: npm run find -- model "..." , npm run add , K.model. A scanned chair beats every chair of bevelled boxes. Take it when shape and kind agree with the photograph; correct its size and tint
   - fronts of buildings, shops, streets -> K.facade ("Fronts of buildings" in ${guide}engine-guide.md): real windows with rooms behind them, shop fronts, billboards. Never a box with window pictures
   - no fitting scan: things with a clear shape (furniture, fittings, taps, vessels, lamps, machines) -> npm run cad: write models/<name>.cad.mjs, exact shapes in plain JavaScript; npm run cad shows the words
   - goods, packets, bottles, books -> K.goods / K.stock with the pictures of npm run paint ("Goods" in ${guide}engine-guide.md)
   - people (visitors, staff, a crowd on seats) -> npm run people -- sit 8 stand 2 , K.crowd or K.model; never build people from boxes
   - the same thing hundreds of times (seats, leaves, bottles) -> build ONE well, b.many(name, places, make); far ones are drawn lighter by themselves, do not make a second simple version
   - irregular solid things (fried food, pastry) that photo3d does not get right -> npm run sculpt makes a model from a picture
   - machines, taps, handles, lamps, furniture with round-overs or bends -> Sculta: write models/<name>.sculta , npm run sculta -- <name> , K.model ("Models built with Sculta" in ${guide}engine-guide.md)
   - the same things, if you write three.js better than Sculta -> a THREE.Group and K.three ("From a picture to three.js code" in ${guide}realism.md)
   - shelves, frames, boxes, signs -> built from parts in code; read "How to build an object" in ${guide}realism.md the first time`
  if (!done) say(`6 of 9${calm ? '' : ', pass 1'}: ${better && inScene(name) ? 'improve' : 'make'} ONE object (${nth}): ${name}`, `
Forget the room. Only this thing counts now. Can you start a subagent (or your own program once more from the shell)? Let it build this ONE thing, and a second one, who knows nothing of the first, judge its picture beside the photograph ("Each model by a helper with fresh eyes" in SKILL.md).${calm || better ? '' : drawn(name) ? `\nIt exists already as exact shapes: models/${cadId(name)}.${ext}. OPEN that file. Everything in it has the right size, place and direction (${sculta ? 'x right, z up, -y towards the photographer' : 'x right, y up, z towards the photographer'}). You only ADD to it and change single lines.\n${thing(name) ? needText(thing(name)) : ''}` : `\nSTART FROM THE APPROVED SIMPLE MODEL and only add to it:   '${name}': (b) => { K.simple(b, '${name}', { '#colour of a piece': better material }); /* details */ }\n${thing(name) ? needText(thing(name)) : ''}`}
1. OPEN ${missingSides(name).length < 4 ? `refs/items/${slug(name)}/sheet.jpg (all its sides)` : itemPicture(name)}. Size ${r[1]} m. Parts: ${r[4]}
${!calm && !better && drawn(name) ? `2. Compare the picture with the file and add the FIVE clearest things that are missing, each as a part with a name: joints and gaps (3 mm), edges and profiles, handles, hinges, screws, seals, feet, buttons, seams. Measure in the picture: a part that is a tenth of the height there is a tenth of the height here.
${sculta ? '   tube = everything bent, revolve = everything round, extrude2d of a fillet2d = every plate and box with soft corners.   The words: npm run sculta -- --help-language' : '   c.sweep = everything bent, c.turn = everything round, c.bowl + .cut = every hollow, c.formula = everything one can calculate, .round = no edge stays sharp.   The words: npm run cad'}
   Wood, stone, fabric with a pattern, prints, labels: in src/objects.ts on top of it (b.panel, K.scan).
3. ${run} -- ${cadId(name)}` : `2. Choose how to make it:
${how}
3. `}${!calm && !better && drawn(name) ? '' : better && inScene(name) ? `It exists: grep -rn "b.object('${name}'" src . Improve its function there, or make it new in src/objects.ts under the same name; then take the old call out of the scene and give it a line in src/layout.ts. Keep what is right.` : `Write it in src/objects.ts (large ones in a file of their own, src/<name>.ts):  '${name}': (b) => { ... }   at the origin, foot at y = 0, front to +z.`}
   An object may use smaller ones that are finished: call their functions inside b.at(x, y, z, ry, () => ...).
4. npm run studio -- "${name}"     (half a minute, no room and no light needed)
   OPEN the picture it names: left the model, right yours.${strict ? `
5. npm run judge -- "${name}"     It must say PASS.` : ''}`)
  say(`6 of 9: judge this object (${nth}): ${name}`, `
OPEN ${made[has(name)].file}. Left is how it should look, right is yours.${better ? ' What the user named in IMPROVE.md comes first.' : ''}
Name the three clearest differences: outline and proportions, how full, surface, print, small parts. Repair them, run  npm run studio -- "${name}"  and look again. Go on until it could be taken for the real thing.
If it does not get better after three tries, choose another way to make it:
${how}
Then replace ___ in the last column of its row in BRIEF.md with what differed and what you repaired. "Looks good" is not an answer.`)
}
// placing
const quickStep = () => {
const quick = rows.filter(r => !isMain(r) && !has(r[0])).slice(0, 6)
if (quick.length) say(`6 of 9, pass 2: the small things together (${rows.filter(r => !isMain(r) && !has(r[0])).length} left)`, `
The large things are done; these are small in the view. Build all of these now, in one go, in src/objects.ts:  '<name>': (b) => { ... }   at the origin, foot at y = 0.
${quick.map(r => `  - ${r[0]}: ${r[1]} m; ${r[4]}${itemPicture(r[0]) ? '; picture ' + itemPicture(r[0]) : ''}`).join('\n')}
${quick.some(r => drawn(r[0])) ? 'These exist already as exact shapes in models/<name>.' + ext + ': change those files (' + run + ' -- <name>), and only where the picture shows more.' : "Start each with  K.simple(b, '<name>', { '#colour of a piece': better material })  : the approved model, already in the right size, place and direction."} Then add what the picture shows: rounded edges, the right material, one joint or screw where the real one has it. Things that a collection has: npm run find -- model "..." and K.model. Goods and bottles: K.goods. How to: "How to build an object" in ${guide}realism.md.
Then photograph them all with ONE command:  npm run studio -- ${quick.map(r => `"${r[0]}"`).join(' ')}
OPEN the pictures. Is each one better than its simple model at the bottom of the picture? If not, take the added parts away again. Repair only what one would notice from two steps away, then go on. No written judgement is needed for these.`)
}
if (!calm) { if (!rows.some(r => isMain(r) && !has(r[0]))) gate('gate-large', '6 of 9, after the large things'); quickStep(); gate('gate-small', '6 of 9, after the small things') }
const waiting = [...new Set(places.filter(p => !p.ready).map(p => p.name))], placed = [...new Set(places.filter(p => p.ready).map(p => p.name))], before = result('placed')?.names, drafted = result('draft')
if (calm && before) {
  const fresh = placed.filter(n => !before.includes(n))
  if (fresh.length > 1) say('6 of 9: placed too many at once', `You set ${fresh.join(', ')} to ready together. If something is wrong, you cannot see which one it was. Set all but "${fresh[0]}" back to ready: false.`)
  if (fresh.length && !drafted?.fresh) say(`6 of 9: look at ${fresh[0]} in the room`, `Run:  npm run try -- 01     OPEN the picture. Right place, right size beside its neighbours, right way round, standing on what carries it? Correct src/layout.ts.`)
}
record('placed', true, { names: placed })
if (waiting.length) {
  const order = result('plan')?.order ?? [], next = order.find(n => waiting.includes(n)) ?? waiting[0]
  say(`6 of 9: put the finished objects into the scene, one by one: ${next} (${waiting.length} left)`, `
In src/layout.ts set  ready: true  for "${next}" only (all lines with this name). Correct its size there to the real one that the studio printed.
Run:  npm run plan     then     npm run try -- 01     and OPEN the picture.
Does it stand where the photograph has it, at the right size beside its neighbours, the right way round? Correct its line, not the object.
The order comes from the plan: what stands on the floor, then what stands on it, then walls, then ceiling.`)
}

// 7 ---------------------------------------------------------------- surfaces, then behaviour
const grey = readdirSync('src').filter(f => f.endsWith('.ts') && f !== 'build.ts').flatMap(f => read('src/' + f).split('\n')).filter(l => /K\.grey\(/.test(l.replace(/\/\/.*/, ''))).length
if (grey) say('6 of 9: grey blocks are left', `${grey} line(s) in src/ still use K.grey. Each stands for a real thing: build that thing (add a row in BRIEF.md) and remove the block.`)
if (calm || better) textures('7 of 9, part A: textures everywhere')
const check = result('check')
if (!check || !check.ok || (calm && !check.fresh)) say('7 of 9, part B: movement', `
Walk through src/moves.ts: does each thing start, speed up, brake and stop as a real one does? Can one walk through the open door, and not through the closed one?
Write one test in scripts/check.mjs for every wall type, door and moving thing, and one for each feature the user named that does something (see "Tests" in ${guide}engine-guide.md).
Run:  npm run build     then     npm run check
${check && !check.ok ? 'The last run FAILED. Do not change a test only to make it pass: first find out who is right, the test or the scene.' : ''}`)

// 8 ---------------------------------------------------------------- atmosphere, then rounds of comparing whole views
const air = review.split('## Atmosphere')[1]?.split(/^## /m)[0] ?? '', flat = ['lamps', 'brightness', 'reflections', 'second mood', 'bounce', 'motion', 'walk', 'requirements'].filter(s => !air.split('\n').some(l => l.toLowerCase().startsWith('- ' + s + ':') && l.length > 45 && !l.includes('___')))
if (flat.length) say('8 of 9, part A: atmosphere', `
Read ${guide}walkthrough.md. Inspect the actual running scene. Record the view IDs, observed behavior and fixes for each check. Explicitly report anything you could not test.
Until now the light was only good enough to work in. Now make it the light of refs/${main}.jpg.
- lamps: number, rows, colour and strength as in the photograph; light in cases, signs and screens; shadows under things (LIGHT.fine where many small things stand)
- brightness: how bright are the ceiling, the floor and the darkest corner beside those in the photograph?
- reflections: which surfaces mirror the lamps (REFLECTORS, roughness, glass, water)?
- second mood: what stays on, what goes off? A shop that is open at night is as bright as by day
- bounce: trace a direct patch to its opening or fixture. Inspect adjacent shade for indirect light, occlusion and leaks. Fix geometry and rebake.
- motion: inspect two separated views and a close grazing angle. Check parallax, reflected objects, roughness, wet versus dry response where applicable. No painted highlights.
- walk: traverse the route both ways. Inspect backs, collisions, stairs, contacts, shadow stability and frame pacing on the target device.
- requirements: ${changes || 'Check all CHOICE.md wishes.'} Cite the shot or interaction that demonstrates each. Keep approved changes even where comparison differs.
Use real scene geometry and physical materials. Do not replace a requested effect with a decal, static backdrop, ambient fill or a lower quality fallback. If blocked, report it and seek a decision.
Change ONE thing at a time, npm run try -- 01, npm run compare, OPEN it. See ${guide}light-and-water.md.
Then write in REVIEW.md, under the heading "## Atmosphere", one line each:  - lamps: <what differed, what you changed>
Missing: ${flat.join(', ')}`)
// texture and light are measured against the photograph, surface by surface; after five tries what is left goes into the report
const polish = result('finish')
const checkKept = (title, when) => { if (!better || !existsSync('status/kept') || result(when)?.said) return
  const k = result('kept'), part = review.split('## Still there')[1]?.split(/^## /m)[0] ?? '', seen = Object.entries(k?.lost ?? {}).filter(([, v]) => v.places).map(([s]) => s), unsaid = seen.filter(s => !part.split('\n').some(l => l.includes(s) && l.length > s.length + 25))
  if (!k?.fresh || unsaid.length) say(`${title}: is everything still there?`, `
Improving must not lose anything. Run:  npm run try -- <all shot numbers>     npm run kept
OPEN shots/kept/<shot>.jpg. LEFT is the scene before you began, with everything red that is gone; RIGHT is now. Then look at both once more as a stranger: which one would you rather show? If it is LEFT, say why, and repair that first.
Bring back every thing that is gone or buried. Then write in REVIEW.md, under the heading "## Still there", one line for each shot:  - <shot>: <what was red, and what you brought back or why it is only a shadow>
${unsaid.length ? 'Missing: ' + unsaid.join(', ') : ''}`)
  record(when, true, { said: true }) }
if (polish) checkKept('8 of 9, part B', 'kept-light')
if (existsSync('panel.json') && read('src/config.ts').includes('ref:') && (!polish || !polish.fresh || (!polish.ok && Math.min(polish.texture ?? 0, polish.detail ?? 0, polish.light ?? 0) < 85 && (polish.rounds ?? 0) < (calm ? 24 : 9) && !((polish.rounds ?? 0) >= (calm ? 5 : 3) && (polish.stuck ?? 0) >= (calm ? 3 : 2))))) say(`8 of 9, part B: texture, detail and light, surface by surface${polish ? ` (TEXTURE ${polish.texture}, DETAIL ${polish.detail}, LIGHT ${polish.light} of 100)` : ''}`, `
Run:  npm run try -- 01     npm run judge        The judge gives marks for shape, TEXTURE, DETAIL and LIGHT, measured against the photograph. The lowest mark is your next work.
OPEN shots/finish/sheet.jpg. Each row is one surface: LEFT in the photograph, RIGHT yours, equally enlarged.
- LEFT must show that surface and nothing else. If not, point at it in the photograph that shows it best, also a close one:  npm run finish -- "--photo=<surface>:<photograph>:left,top,width,height"  (in %)
- Say for each row what it IS on the left (brushed clay, oiled oak, painted steel), then whether the right one is the same material. A pattern that looks alive but is another material is wrong: cracked mud is not a clay court.
- Light first (BURNT OUT, FLAT, HARD), because it changes all colours. Then the largest surface.
- DETAIL: OPEN shots/finish/detail.jpg, the emptiest places beside the photograph. Name what is missing there and build it.
Repair the first THREE OR FOUR faults together (they are different surfaces), then the two commands once. Fewer points?  npm run finish -- --back  puts the best looking state back. Never add coloured blocks, lines or clutter to raise a number: only what has the colour and the place of something in the photograph counts. This step ends when all marks reach 85, or when ${calm ? 'three' : 'two'} rounds in a row bring nothing: then do not go on by yourself, run npm run next. ${polish?.faults?.length ? 'Open: ' + polish.faults.slice(0, 5).join('; ') : ''}`)
// it goes on with the best state, not with the last one
if (existsSync('status/best-look') && polish?.fresh && !polish.ok && (polish.points ?? 0) < (polish.best ?? 0) - 2) say('8 of 9, part B: take the best state', `
The rounds are over. The room had ${polish.best} points and has ${polish.points} now.
Run:  npm run finish -- --back     npm run try -- 01     npm run judge     It leads on from there; no more repairs of texture and light.`)
// the scene's own picture between two real photographs; its faults are closed by new pictures, not by words
const line = result('lineup'), lineups = calm ? 2 : 1
if (existsSync('scripts/lineup.mjs') && existsSync('panel.json') && (line?.rounds ?? 0) < lineups && !((line?.tries ?? 0) >= 30)) {
  say(`8 of 9, part C: which picture is yours?${line?.score ? ` (${line.score} of 10)` : ''}`, `
Run:  npm run lineup     Your picture stands between two real photographs. Do what it says: find yours, give 1 to 10, name three things that give it away.
Repair them one after the other. A fault is closed only when a NEW picture shows it: npm run try -- <shot>, npm run lineup, OPEN before and after.
${line?.open?.length ? 'Open: ' + line.open.slice(0, 6).join('; ') : ''}`)
}
const lazy = /no change|no geometry change|left for|check (it )?later|intended|acceptable|good enough|none needed|already (added|fixed|done|repaired)|fixed: *(-|n\/a)?\s*$/i
const repairs = t => t.split('\n').filter(l => /^\s*[-*\d]/.test(l) && /(fixed|repaired):/i.test(l) && !lazy.test(l) && !l.includes('___') && l.length > 70)
// the same repair told twice counts once: compare the words after "fixed:" of each line with those of all earlier rounds
const words = l => new Set((l.split(/(?:fixed|repaired):/i)[1] ?? '').toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? []), same = (a, b) => { const x = words(a), y = words(b), n = [...x].filter(w => y.has(w)).length; return n >= 5 && n / Math.min(x.size, y.size) > 0.45 }
const rounds = review.split(/^## Round/m).slice(1), told = rounds.map((t, i) => repairs(t).filter(l => rounds.slice(0, i).some(e => repairs(e).some(o => same(l, o)))))
const twice = told.findIndex(t => t.length)
if (twice >= 0) say('8 of 9: repairs written twice', `
Round ${twice + 1} in REVIEW.md repeats repairs of an earlier round:
${told[twice].slice(0, 5).map(l => '  ' + l.trim().slice(0, 150)).join('\n')}
Look at shots/compare/ again and replace these lines by differences that are still there, and repair those.`)
const full = rounds.filter(t => repairs(t).length >= 5).length, log = result('rounds'), seen = log?.seen ?? []
if (rounds.length > full) say('8 of 9: this round is not complete', `
Round ${rounds.findIndex(t => repairs(t).length < 5) + 1} in REVIEW.md has ${repairs(rounds.find(t => repairs(t).length < 5)).length} real repairs; 5 are needed. A line counts when it says what differs from the photograph AND what you changed:
  - <shot>: <difference> -> fixed: <what you did>
Lines such as "no change needed", "left for later", "intended" do not count. If the measurements are fine, look with your eyes: run  npm run compare  and answer its questions a) to f).`)
if (full > seen.length + 1) say('8 of 9: too many rounds at once', `
You wrote ${full - seen.length} rounds in one go. A round is: look, repair, photograph again, look again. Remove all but the first new one and run "npm run next" again.`)
if (full > seen.length) {
  const cmp = result('compare')
  if (!cmp?.fresh) say('8 of 9: look at your repairs', `
You wrote round ${full}, but there is no comparison of the repaired scene yet.
Run:  npm run try -- <all shot numbers>   then   npm run compare   and OPEN the pictures: did the repairs work?`)
  if (seen.includes(cmp.stamp)) say('8 of 9: nothing was changed', `Round ${full} names repairs, but src/ is the same as before. Make the repairs first.`)
  seen.push(cmp.stamp); record('rounds', true, { seen })
}
// far emptier than the photograph after three rounds: up to two more
const far = Object.entries(result('compare')?.notes ?? {}).filter(([, v]) => v.mine && v.mine.busy < v.real.busy * 0.7).map(([k]) => k)
const least = calm ? 3 : (line?.rounds ?? 0) > 0 ? 0 : 1 // a finished line-up counts as the first round
if (full < least || !walk.ok || (far.length && full < least + 2 && !result('capture')?.fresh)) say(`8 of 9: compare whole views, round ${full + 1}`, `
1. npm run try -- <all shot numbers>    npm run compare    npm run walkaround     (one after the other, with a timeout of 10 minutes)
2. OPEN every picture in shots/compare/ and answer the questions a) to f) that compare prints.
3. Repair the 5 worst differences. The largest surfaces and the things nearest to the camera first. Not only what the scripts mention.
4. In REVIEW.md add "## Round ${full + 1}" with 5 or more lines, worst first:  - <shot>: <difference from the photograph> -> fixed: <what you did>
5. npm run try and npm run compare again, look whether it worked, then npm run next.
Never solve a problem by turning a camera away from it.${full >= least && !walk.ok ? '\nThe rounds are written, but walkaround still finds holes: close them.' : ''}${full >= least && far.length ? `\nThe rounds are written, but these are still much emptier than their photographs: ${far.join(', ')}. Build the missing THINGS that compare points to.` : ''}`)

// the pictures nobody planned: a visitor turns round, looks at the feet, steps up to the wall
const around = result('around'), turned = around ? around.shots.filter(s => s !== 'main') : [], part = review.split('## Around')[1]?.split(/^## /m)[0] ?? '', unsaid = turned.filter(s => !part.split('\n').some(l => l.trim().toLowerCase().startsWith('- ' + s + ':') && l.length > 60 && !lazy.test(l) && !l.includes('___')))
if (!around || unsaid.length) say('8 of 9: turn round', `
The main view is what you worked on. Now look where you did not:  npm run around     (timeout of 10 minutes)
OPEN shots/around/sheet.jpg and then every picture in shots/around/ singly. Each must be as convincing as "main": as full, as detailed, as well lit.
Look for bare walls, empty floor, blurred or stretched surfaces up close, things that float or end in the air, a back side nobody built.
Repair the worst, run npm run try -- 01 and npm run around again. Then write in REVIEW.md, under the heading "## Around", one line for each picture:
  - back: <what was worse than in the main view> -> fixed: <what you did>
${unsaid.length ? 'Still missing or too vague: ' + unsaid.join(', ') : ''}`)
record('turned', true, { stamps: [...new Set([...(result('turned')?.stamps ?? []), around.stamp])] })
if (calm && result('turned').stamps.length < 2) say('8 of 9: turn round once more', 'You wrote what you repaired, but there is no second set of pictures. Run:  npm run around   , OPEN shots/around/sheet.jpg and see whether it worked.')

// the main view decides: no end while the measurements say that it is clearly another picture
const [shot, h] = hero() ?? [], left = (h?.say ?? []).filter(s => /TOO/.test(s))
if (!shot) say('8 of 9: the main view is missing', `No day photograph of the first view is compared with refs/${main}.jpg. SHOTS in src/config.ts needs one, then npm run try and npm run compare.`)
const viewDecision = decision('view')
if (left.length && viewDecision.state === 'revise') say('8 of 9: revise the main view', `Requested changes: ${viewDecision.words}. Repair them, rerender, run npm run compare and show the result again.`)
if (left.length && viewDecision.state === 'pending') {
  if (full < (calm ? 7 : 3)) say(`8 of 9: the main view does not look like the photograph yet, round ${full + 1}`, `
shots/compare/${shot}.jpg:
  ${left.join('\n  ')}
Do another round for this view only: name the 5 largest differences, repair them, npm run try -- ${shot.slice(0, 2)}, npm run compare, and write "## Round ${full + 1}" in REVIEW.md with 5 lines as before.
Fine lines and dots on things that are already there do not help. Missing THINGS, wrong shapes, pale pictures and weak light do.`)
  say('8 of 9: ask the user about the main view', `
After ${full} rounds these differences are left in shots/compare/${shot}.jpg:
  ${left.join('\n  ')}
Show the user the picture and say this openly. Ask: "Shall I go on improving this view, or do you accept it as it is?"
${ask}
Then write one line into REVIEW.md:  MAIN VIEW: <the user's words, or NOT ASKED and why>. It is printed in the report. Run npm run decide -- view approved "exact answer" for acceptance, revise for more work, delegated only for explicit delegation.`)
}

// 9 ---------------------------------------------------------------- final
checkKept('8 of 9, before the final test', 'kept-end')
const final = result('final')
if (final?.fresh && !final.done && Object.keys(final.known ?? {}).length) say('9 of 9: unresolved checks', `
INCOMPLETE: ${Object.keys(final.known).join(', ')}. Inspect the corresponding status/*.log files. Repair the cause and rerun npm run verify. If blocked, run npm run report and state the missing effect and blocker. Do not retry unchanged input or claim completion.`)
if (!final?.done || !final.fresh) say('9 of 9: final test at full quality', `
${final ? `Not finished: round ${final.rounds} ended with faults.` : 'Not done yet.'}
Run:  npm run verify     (use a timeout of 30 minutes or run it in the background)
Something fails: repair ONLY that, everything in one go, and start it again; it reuses checks only for unchanged inputs. Faults that stay after its last round end the test as KNOWN FAULTS, not as a pass: then stop and tell the user.
No improvements now, no other changes: each one starts new tests. When it says PASS, open shots/inspect/final.jpg, final-edges.png and the views in shots/ and shots/around/. Compare each region before claiming completion.`)
const left9 = Object.keys(final.known ?? {})
console.log(`
${left9.length ? 'ENDED WITH KNOWN FAULTS: ' + left9.join(', ') + '. Not a pass: name them to the user first.\n' : ''}ALL STEPS DONE. Run "npm run report" and tell the user (also: the picture in the corner of the page is the reference, key M makes it large, a click on it stands there), copying these results and not writing them from memory:
how to start it, the controls, what was tested, what still differs from the photographs (from your last round), what was not tested.
${better ? 'Show the user the pictures shots/kept/*.jpg (before and after) and say openly what is worse than before.\n' : ''}A failed line stays in the message as failed. Do not explain it away and do not change a test for it.
This message is the end of the work: write it now. No further review, plan or test suite from another skill. If you change src/ anyway, the final test has to be run again.`)
