// npm run fresh -- room                                     strict strangers look at the pictures of the room (every round)
// npm run fresh -- facts                                    somebody counts what the photographs show, without knowing your list
// npm run fresh -- build "sewing machine" refs/55.jpg       a helper builds this ONE model      (--with=sculta | cad | photo3d, --size="0.35 x 0.21 x 0.18 m")
// npm run fresh -- object "sewing machine" shots/sculta/sewing_machine.png refs/55.jpg      another one judges it
// npm run fresh -- plan | construct | place | light          one helper for each part of the work on the room, in this order, never two at once
// npm run fresh -- final                                    a first visitor, before the user sees it
// npm run fresh -- watch                                    for people: shows live, in a terminal of its own, what the helpers are doing
// Who helps stands in CHOICE.md, line "Helper". A command is started from here; for "subagent" you hand over the task.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { answer, ask, command, helper, key, KNOWN, real, ROLES, rounds } from './helpers.mjs'
import { look, result } from './status.mjs'

const stop = (t) => { console.error('STOP: ' + t); process.exit(1) }, args = process.argv.slice(2), flag = (n) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3), [kind, ...rest] = args.filter((a) => !a.startsWith('--')),
  pics = rest.filter((a) => /\.(jpe?g|png|webp)$/i.test(a)), name = rest.find((a) => !pics.includes(a))
const LIVE = 'fresh/live.log'
if (kind === 'watch') {
  console.log('Waiting for helpers. Everything they do appears here (stop: Ctrl+C).\n')
  let at = 0
  for (;;) {
    const size = existsSync(LIVE) ? statSync(LIVE).size : 0
    if (size < at) at = 0
    if (size > at) { process.stdout.write(readFileSync(LIVE).subarray(at, size)); at = size }
    await new Promise((r) => setTimeout(r, 400))
  }
}
if (process.env.FRESH_HELPER) stop('You are a helper yourself. Do your task alone, without another helper.')
if (!['room', 'facts', 'build', 'object', 'final', ...Object.keys(ROLES)].includes(kind)) stop('Which one?  facts | plan | construct | place | light | room | build "<name>" <photo> | object "<name>" <picture> <photo> | final')
for (const p of pics) if (!existsSync(p)) stop(`${p} does not exist`)
const who = helper(), cmd = command(who)
if (!who) stop('Fill in the line "Helper" in CHOICE.md first: subagent, or a command, or none (npm run next explains it)')
if (who === 'none') stop('CHOICE.md says that there is no helper. Look yourself: open only the picture and the photograph, as if a stranger had made it.')
if (who !== 'subagent' && !cmd) stop(`"${who}" in CHOICE.md, line "Helper", cannot be started. Write  subagent , none , or one of ${KNOWN.join(', ')} with plain options, for example:  pi --provider <yours> --model <yours>`)

/** pictures of the room as it is now */
const views = () => {
  const of = result('shots')?.of ?? {}, now = look(), all = existsSync('shots') ? readdirSync('shots').filter((f) => /^\d\d-.*\.png$/.test(f)).sort() : [], good = all.filter((f) => of[f.slice(0, -4)] === now)
  if (!good.length) stop(all.length ? 'the room was changed after its pictures were taken. First  npm run try -- 01 02 03 04' : 'no pictures yet: npm run room , then  npm run try -- 01 02 03 04')
  return good.slice(0, 5).map((f) => 'shots/' + f)
}
const list = (a, from) => a.map((p, i) => `  picture ${from + i}: ${p}`).join('\n'),
  STRICT = `You see this for the first time. You do not know who made it or how hard it was. Do not be kind and do not praise. Name only what you really see, with the number of the picture and the place in it. Not sure? Say so.`
let k = key(kind, name), show = [], text = '', data = { look: look() }, tools = false
if (kind === 'room' || kind === 'final') {
  const mine = views(), photos = real(); show = [...mine, ...photos]
  data = { ...data, round: rounds().length + 1 }
  text = `${STRICT}

${list(mine, 1)}
      = a computer-made room${photos.length ? `\n${list(photos, mine.length + 1)}\n      = photographs of the real place it should look like` : ''}

${kind === 'room' ? `Name the 8 worst faults, the worst first, one line each:  picture, place in it, what is wrong, how it should be.
Look for: ${photos.length ? 'proportions, order and distance of things unlike the photographs; things the photographs show and that are missing; ' : ''}things that float, stand in each other or are turned the wrong way; wrong sizes; plain boxes and toys; false or empty surfaces; wrong, empty or mirrored writing; empty corners; light and colours that no real room has.` : 'You are a visitor who has to pay for this. What would you believe, what not? Name the 5 things that are least real, the worst first, and the 3 best.'}
Last line:  Mark: N of 10   (10 = I take it for a photograph)`
} else if (ROLES[kind]) {
  const r = ROLES[kind], seen = answer('room'), now = seen?.round === rounds().length + 1 && result('room')?.ok ? seen.text : '', shot = existsSync('shots/01-hero-day.png') ? ['shots/01-hero-day.png'] : []
  tools = true; show = [...real(), ...(kind === 'plan' ? [] : shot)]
  text = `You are the ${r.who} of a team that builds a room one can walk through. The others do the rest: do ONLY your part, and do not run npm run next.
Folder: ${process.cwd()}
READ first: ${['CHOICE.md (the wishes of the user)', 'FACTS.md', 'fresh/facts.txt', 'map.json', 'room.json', 'rough.mjs'].filter((f) => existsSync(f.split(' ')[0])).join(', ')}
${show.length ? 'OPEN these pictures:\n' + list(show, 1) + '\n' : ''}You may change ONLY: ${r.files.join(', ')}

YOUR PART
${r.task}${now ? `\n\nThe room exists already. A stranger looked at it and found the faults below. Repair those that belong to YOUR part, the worst first, and leave everything that is right as it is. Name the others at the end.\n${now.slice(0, 3000)}` : ''}

FINISHED when: ${r.done}
At the end say in 5 lines or more: what you did, what is not good yet, and what the next one must know.`
} else if (kind === 'facts') {
  show = pics.length ? pics : real(); if (!show.length) stop('Which photographs?  npm run fresh -- facts refs/07.jpg refs/12.jpg')
  text = `${STRICT}

${list(show, 1)}

These are photographs of a real place. Somebody will build it and needs to know what is there. For each picture:
1. Every kind of thing, large and small, with its NUMBER (count them; "about 20" when they are many), and where: counter, shelf, wall, floor, ceiling.
2. What each large surface is made of, and its colour.
3. The lamps: how many, what kind, warm or cold.
4. What stands before, beside and above what, from the front to the back.
5. The three things without which one would not recognize this place.
Guess nothing. What is hidden or blurred: say so.`
} else if (kind === 'object') {
  if (!name || pics.length < 2) stop('npm run fresh -- object "<name>" <picture of the model> <photograph>'); show = pics
  text = `${STRICT}

  picture 1: ${pics[0]} = a 3D model of: ${name}   (it may show the same model from several sides)
${list(pics.slice(1), 2)}   = the real thing

Name the 6 worst faults, the worst first, one line each: outline, proportions, missing parts, parts that float or touch nothing, parts in the wrong place, colours and materials.
Last line:  Mark: N of 10   (10 = I take it for the real thing)`
} else {
  if (!name || !pics.length) stop('npm run fresh -- build "<name>" <photograph>'); show = pics; tools = true
  const way = flag('with') ?? 'cad', id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''), faults = answer(key('object', name))?.text, SECTION = { sculta: 'Models built with Sculta', cad: 'Exact shapes: npm run cad', photo3d: 'Objects out of a photograph: npm run photo3d' }
  if (!SECTION[way]) stop('--with=sculta , cad or photo3d')
  text = `Build ONE 3D model: ${name}. Nothing else: no room, no other thing, do not run npm run next, do not change files of other things.
Folder: ${process.cwd()}
${list(show, 1)}   = photographs of the real thing. OPEN them.
Size: ${flag('size') ?? 'work it out:  npm run size -- "' + name + '"'}
Way: ${way}. ${way === 'photo3d' ? `npm run photo3d -- "${name}" --photo=${pics[0]}   and do what it says` : `The file is models/${id}.${way === 'cad' ? 'cad.mjs' : 'sculta'} , built with  npm run ${way} -- ${id} .  The words:  npm run ${way}${way === 'sculta' ? ' -- --help-language' : ''}`}   (section "${SECTION[way]}" in guides/engine-guide.md)
1. Write down the parts you see and their sizes as a share of the whole height.
2. FIRST outline and proportions, with few large parts. OPEN the picture the tool makes and compare it with the photograph from the same side. Go on only when the outline agrees.
3. Then the small parts: joints, handles, screws, feet, labels. Every part touches another one.
4. OPEN the picture again. Name the three clearest faults, repair them, look again.${faults ? `\n\nThe model exists already. A stranger found these faults; repair them, the worst first:\n${faults.slice(0, 2500)}` : ''}

At the end say in 5 lines: the file, the size, what is good, what is not good yet, and the path of the picture.`
}
const guard = () => Object.fromEntries(['room.json', 'rough.mjs', 'CHOICE.md', 'FACTS.md', 'POLISH.md', 'map.json', ...readdirSync('src').filter((f) => f.endsWith('.ts')).map((f) => 'src/' + f), ...readdirSync('scripts').map((f) => 'scripts/' + f).filter((f) => /\.(mjs|ts)$/.test(f))].filter((f) => existsSync(f)).map((f) => [f, createHash('sha256').update(readFileSync(f)).digest('hex')])), before = guard()
if (tools) text += `\n\nEverything you need is inside of ${process.cwd()} . Never search the whole disk (no  find / ): it takes an hour.`
if (!tools) text += `\n\nDo not change any file${who === 'subagent' ? `, except your answer: write it into fresh/${k}.txt` : ''}.`
else if (who === 'subagent') text += `\nWrite these lines into fresh/${k}.txt .`
rmSync(`fresh/${k}.txt`, { force: true })
ask(k, text + '\n', data)
if (!cmd) {
  console.log(`START A SUBAGENT now and tell it only this:   "Read ${process.cwd()}/fresh/${k}.md, open the pictures it names, and do what it says."
It must not know what you did or what you think of it. Its answer comes into fresh/${k}.txt .${tools ? '' : ' Do not write this file yourself.'}`)
  process.exit(0)
}
// Pi takes files with @, the others get the task through the standard input and open the pictures themselves
const pi = cmd[0] === 'pi', a = pi ? [...cmd.slice(1), '-p', '--mode', 'json', '--no-session', '-ns', ...(tools ? [] : ['-nt']), `@fresh/${k}.md`, ...show.map((p) => '@' + p)] : cmd[0] === 'codex' ? ['exec', ...cmd.slice(1).filter((x) => x !== 'exec'), ...show.flatMap((p) => ['-i', p]), '-'] : cmd[0] === 'opencode' ? ['run', ...cmd.slice(1).filter((x) => x !== 'run')] : [...cmd.slice(1).filter((x) => x !== '-p'), '-p'],
  odd = a.find((x) => !/^[\w.:/=@ -]+$/.test(x)); if (odd) stop(`"${odd}": a file name with signs that a shell could misunderstand. Rename it: letters, digits, - and _`)
const win = process.platform === 'win32', t0 = Date.now(), most = (tools ? 25 : 5) * 60000, quiet = (+process.env.FRESH_QUIET || (tools ? 540 : 240)) * 1000
console.log(`A helper with an empty memory looks at it${tools ? ' (it builds: up to 25 minutes, long timeout)' : ' (about 20 seconds to 2 minutes)'} ...`)
const p = spawn(win ? [cmd[0], ...a.map((x) => `"${x}"`)].join(' ') : cmd[0], win ? [] : a, { shell: win, env: { ...process.env, FRESH_HELPER: '1' }, stdio: ['pipe', 'pipe', 'pipe'] })
let out = '', err = '', late = false
// what the helper does goes line by line into fresh/live.log, so that people can watch; only its last words are the answer
mkdirSync('fresh', { recursive: true })
const live = (t) => appendFileSync(LIVE, t + '\n'), clip = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + ' ...' : s }, clockNow = () => new Date().toTimeString().slice(0, 8)
live(`\n===== ${clockNow()}  HELPER: ${k} =====`)
let rest_ = ''
const event = (line) => {
  if (!line.startsWith('{') || line.startsWith('{"type":"message_update"')) return
  let e; try { e = JSON.parse(line) } catch { return }
  if (e.type === 'tool_execution_start') live(`${clockNow()}  ${e.toolName}: ${clip(e.args?.command ?? e.args?.path ?? JSON.stringify(e.args), 220)}`)
  if (e.type === 'tool_execution_end' && e.isError) live(`          failed: ${clip(e.result?.content?.map((c) => c.text ?? '').join(' '), 200)}`)
  if (e.type !== 'message_end' || e.message?.role !== 'assistant') return
  const parts = e.message.content ?? [], text = parts.filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim(), thought = clip(parts.filter((c) => c.type === 'thinking').map((c) => c.thinking).join(' '), 260)
  if (thought) live(`          thinks: ${thought}`)
  if (text) { live(text); out = text }
  if (e.message.errorMessage) err += e.message.errorMessage
}
p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8')
p.stdout.on('data', (d) => { if (!pi) { out += d; live(d.trimEnd()); return } const a = (rest_ + d).split('\n'); rest_ = a.pop(); a.forEach(event) }); p.stderr.on('data', (d) => (err += d)); p.stdin.on('error', () => {}); p.stdin.end(pi ? '' : text)
// Windows: ending the shell alone leaves the helper and its commands running, and this program would wait for them for ever
const end = () => { late = true; if (win) spawn('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); else p.kill(); setTimeout(() => p.emit('close', 1), 5000).unref() }
let heard = Date.now(), done = false; p.stdout.on('data', () => (heard = Date.now()))
const clock = setInterval(() => { if (!late && (Date.now() - t0 > most || (pi && Date.now() - heard > quiet))) { live(`          no sign of life or too long: stopped`); end() } }, 2000)
p.on('error', (e) => stop(`${cmd[0]} did not start (${e.message}). Correct the line "Helper" in CHOICE.md, or write none`))
p.on('close', (code) => {
  if (done) return
  done = true
  clearInterval(clock)
  if (pi && rest_) event(rest_)
  live(`===== ${clockNow()}  ${k} finished after ${Math.round((Date.now() - t0) / 1000)} s =====`)
  if (late && tools) console.log('What it changed up to then stays. Look at the files, then start the same helper again: it goes on from there.')
  if (late || code || out.trim().length < 120) stop(`the helper gave no answer${late ? ' in time' : ` (end code ${code})`}. It said: ${(err + ' ' + out).trim().slice(-600) || 'nothing'}\n${late ? 'It got stuck. Start the same command once more.' : 'Try the command by hand. If it cannot work here, write none behind "Helper" in CHOICE.md.'}`)
  writeFileSync(`fresh/${k}.txt`, out.trim() + '\n')
  // written by the tools themselves (npm run room, cad, find): nobody's fault
  const after = guard(), mine = ROLES[kind]?.files ?? [], strange = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((f) => before[f] !== after[f] && !mine.includes(f) && !/^src\/(?!scene|config|objects)/.test(f))
  if (strange.length) console.log(`\nATTENTION: this helper also changed ${strange.join(', ')}, which was not its part. Look at it before you go on.`)
  console.log(`\n${out.trim()}\n\n${Math.round((Date.now() - t0) / 1000)} s. Kept in fresh/${k}.txt .${ROLES[kind] ? ' Now npm run next.' : kind === 'object' ? ` Repair it with a NEW helper:  npm run fresh -- build "${name}" ${pics[1]}` : tools ? ` Now another one judges it:  npm run fresh -- object "${name}" <its picture> ${pics[0]}` : ''}`)
})
