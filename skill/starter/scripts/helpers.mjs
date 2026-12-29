// Helpers with fresh eyes: who has worked on something for an hour no longer sees its faults. npm run fresh asks them, npm run next waits for their answers.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '')
export const KNOWN = ['pi', 'claude', 'codex', 'gemini', 'opencode']
/** The line "Helper" in CHOICE.md: 'subagent', 'none', a command that starts such a program, or '' while nobody has filled it in */
export const helper = () => { const v = (read('CHOICE.md').split('\n').find((l) => l.startsWith('- Helper')) ?? '').replace(/^.*?: /, '').replace(/`/g, '').trim(); return !v || v.includes('___') || v.startsWith('- Helper') ? '' : v }
/** the words of a command, or null: only known programs, plain words, no shell signs */
export const command = (v) => { const w = v.split(/\s+/); return KNOWN.includes(w[0]) && w.every((x) => /^[\w.:/=@-]+$/.test(x)) ? w : null }
/** finished rounds in POLISH.md */
export const rounds = () => read('POLISH.md').replace(/\n+(?![-*#\s]*\**Round \d)/gi, ' ').split('\n').filter((l) => /^[-*#\s]*\**Round \d/i.test(l) && !l.includes('___') && l.length > 90)
export const key = (kind, name) => (name ? `${kind}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}` : kind)
const asked = () => JSON.parse(read('status/fresh.json') || '{}')
export function ask(k, text, data) {
  mkdirSync('fresh', { recursive: true }); mkdirSync('status', { recursive: true })
  writeFileSync(`fresh/${k}.md`, text)
  writeFileSync('status/fresh.json', JSON.stringify({ ...asked(), [k]: { ...data, time: Date.now() } }, null, 1))
}
/** { text, ...what it was asked for } when a helper has answered since it was asked, else null */
export function answer(k) {
  const q = asked()[k], f = `fresh/${k}.txt`
  if (!q || !existsSync(f) || statSync(f).mtimeMs < q.time - 1500) return null
  const text = readFileSync(f, 'utf8').trim()
  return text.length < 120 ? null : { ...q, text }
}
/** the photographs of the real place, or the picture the user gave */
export const real = () => {
  const mine = existsSync('refs/mine') ? readdirSync('refs/mine').filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).map((f) => 'refs/mine/' + f) : []
  if (mine.length) return mine.slice(0, 4)
  const ids = [...new Set([...(read('FACTS.md').match(/^\W*Counted.*$/m)?.[0] ?? '').matchAll(/\[(\d\d)\]/g), ...read('CHOICE.md').split('\n').filter((l) => /^- (Main photograph|Confirmed photographs)/.test(l)).reverse().flatMap((l) => [...l.replace(/^.*?: /, '').matchAll(/\b(\d\d)\b/g)])].map((m) => m[1]))]
  return ids.map((n) => `refs/${n}.jpg`).filter((f) => existsSync(f)).slice(0, 4)
}
/** the team for the room itself. One after the other: they share room.json */
export const ROLES = {
  plan: {
    who: 'PLANNER', files: ['room.json'],
    task: `Write room.json (its form: npm run room without the file): size, height, walls, openings, camera and views, and the LARGE things: furniture, counters, machines, partitions. Use finished models (src/assets.ts) and ready kits first. As small and as full as the real place; ways of 0.8 m or more, but not wider than in the photographs: a narrow bar stays narrow (count: seat 0.45 m, person 0.5 m, ledge or counter for one bowl 0.35 to 0.45 m deep), a low ceiling low; no empty floor the photographs do not show; layers from front to back; the camera where the photographer stood. Every wish of the user has its place. No small things, no lamps.
Things without a model or kit get a "size" and a clear name: the construction draws them.`,
    done: 'node scripts/room.mjs --check   complains only about missing functions in rough.mjs, missing small things (TOO EMPTY) or bare places. Everything else is repaired.',
  },
  construct: {
    who: 'CONSTRUCTION', files: ['rough.mjs', 'room.json'],
    task: `Draw in rough.mjs every thing of room.json that has neither model nor kit (words: scripts/rough-kit.mjs; k.cabinets, k.soft, k.tube, k.lathe ...), with edges, joints, handles and feet, in its real size. In room.json change only what things and surfaces are MADE OF ("is", "colour" of floor, walls, ceiling, things). Move nothing, add nothing.`,
    done: 'node scripts/room.mjs --check   no longer names a missing function; only small things may still be missing.',
  },
  place: {
    who: 'one for PLACEMENT AND SMALL THINGS', files: ['room.json'],
    task: `Check place and direction of every thing: fronts face the people who use them, chairs stand at tables, nothing blocks a way or a door. Then fill the room as full as the photographs show: small things on every surface ("kit": "small", "shelf", "rail", "papers", "on"), signs and pictures on the walls, people if the place has some (npm run people without anything shows how; as "things" with "on": the seat, or "people"). People face what they do: staff behind a counter look at the guests or at their work, guests at the counter. Nobody nearer than 1.5 m before the camera, nobody covers the sign or what makes this place recognizable, no two of the same person side by side. In groups and a little untidy, not in rows. Do not change walls, materials, lamps or files in src. The picture may still be dark: the one for light comes after you.`,
    done: 'npm run room   says PASS (it builds and takes a picture, 1 to 2 minutes). OPEN shots/01-hero-day.png and repair what lies, hangs or faces wrong.',
  },
  light: {
    who: 'one for LIGHT', files: ['room.json', 'src/scene.ts', 'src/config.ts'],
    task: `Only light: in room.json "when", "lamps", "downlights", "outside" and lamps among the things; in src/scene.ts, function ownPieces, K.downlight and K.lightPanel; in src/config.ts only LEVELS (LEVELS.sign = how strongly signs glow: 0.2 to 0.4 for a painted board, 1 for a lit box) and KEY. How it works: the skill folder, references/light-and-water.md. Every light has a lamp one can see. Take number, place and warmth of the lamps from the photographs; often two kinds: warm over people, cool over work. Something is brightest and catches the eye, corners are darker, nothing is burnt out or black. A sign that must be read needs a lamp of its own. Move nothing, change no material.`,
    done: 'npm run room   says PASS. OPEN shots/01-hero-day.png beside the photograph: brightness, warmth, shadows.',
  },
}
