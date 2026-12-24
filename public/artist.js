// The words come first. The storyteller only writes; when the reply is finished, a second
// call to Claude, which has read nothing but the finished words, draws the picture from them.
// Here: which pictures a reply asks for, what the artist is told, and what it answered.
import { PICTURE_GUIDE } from './gm-prompt.js';
import { asWritten } from './body.js';
import { KEYS, prose, readProof } from './proof.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const cut = (v, n) => String(v ?? '').slice(0, n);
const parse = (s) => { try { const o = JSON.parse(s); return isObj(o) ? o : null; } catch { return null; } };
const line = /^@@(feed|update|doc)\s+(\{.*\})\s*$/;

// A picture that has been asked for in words and not drawn yet.
export const bare = (f) => isObj(f) && f.scene === 'build' && !(Array.isArray(f.things) && f.things.length) && !f.inside && !f.sky && !f.below && !f.flight;

// Every picture one reply asks for: {kind: 'feed' | 'change' | 'photo', title, ask}.
// known(scene) says whether a ready-made scene of that name exists.
export function commissions(raw, known = () => false, open = '') {
  const out = [], same = (a, b) => cut(a, 60).toLowerCase() === cut(b, 60).toLowerCase(); let last = open;
  for (const l of String(raw || '').split('\n')) {
    const m = line.exec(l), o = m && parse(m[2]); if (!o) continue;
    if (m[1] === 'feed') { if (!known(o.scene)) o.scene = 'build'; last = cut(o.title || o.cam || o.scene, 60); if (bare(o)) out.push({ kind: 'feed', title: last, ask: o }); }
    else if (m[1] === 'doc') { const p = o.photo; if (isObj(p) && !known(p.scene)) p.scene = 'build'; if (bare(p)) out.push({ kind: 'photo', title: cut(o.title || 'Document', 60), ask: p }); }
    else if (o.change) { const t = cut(o.on || last, 60), was = out.find((x) => x.kind !== 'photo' && same(x.title, t)); if (was) was.ask.change = [was.ask.change, cut(o.change, 400)].filter(Boolean).join(' Then: '); else if (t) out.push({ kind: 'change', title: t, ask: { change: cut(o.change, 400) } }); }
  }
  return out;
}

export const DRAW_PROMPT = `You are the artist of a serious science-fiction game played in a terminal. The player reads text on the left and watches a monitor on the right. A storyteller has just finished writing. You get the finished words, and you draw the picture that belongs beside them. The rule: whatever the words say can be seen at that place is in the picture, the way they say it, and nothing in the picture contradicts them. Anything they can describe can be drawn out of the parts below; nothing is too strange, and nobody has to have thought of it before.

Work like this:
1. Read all the words. If things change on the way, draw how they are at the end. Leave out other places, the past, plans, thoughts, sounds, and whatever the words say cannot be seen.
2. "seen": write down, in a few words each, everything the words say can be seen there: each person and creature with what their hands, faces and feet are doing and what they wear or lack, every object and where it lies, how many of each, the light, colours, materials, movement, the size of the place. Add what "show" asks for.
3. Set the camera so that the one thing the words are about fills between a third and two thirds of the picture's height, seen from the side that shows what it is doing, with everybody who matters in the frame. Small scenes need a near camera: 2 to 3 m from a person with a dog, less for something in a hand. Nothing big stands in front of the subject.
4. Build every entry of "seen". People and creatures who touch each other really touch: work out where the hand, the paw or the rail is, in metres. Light it so that the subject is the brightest thing after the lamps.
5. Add two or three small, true things of your own that such a place would have. Never anything the player would have to be told about.
6. "caption" comes last: one plain sentence that says only what you have really drawn.

Answer with ONE JSON object and nothing else, on as few lines as you like, valid JSON.
For a new picture: {"seen":["..."],"inside":{...},"ground":"...","lamps":[...],"camera":{...},"things":[...],"caption":"..."} with whatever other fields of the guide it needs. Do not repeat "title", "cam", "osd" or "controls": the storyteller has set them. If they gave "from", "below", "drive", "travel", "goal", "sound" or "echo", those stand; build the thing named in "goal" under exactly that name.
For a change to a picture that is open: {"seen":["what is different"],"update":{...}}, holding only the fields that change. "add":[...] puts new things in; "things":[...] replaces the whole list, so use it when something moves, changes or goes, and repeat every thing that stays, unchanged. "inside", "sky", "fog", "lamps" and "camera" replace the old value as a whole. Keep the same room, colours and people.
If you are given the description of this place from an earlier visit, keep it: same room, materials, colours, furniture and people, and change only what the words have changed.

How pictures are described:
${PICTURE_GUIDE}`;

const plain = (f) => { const { frame, told, went, auto, flight, photoData, pending, seen, ...o } = f || {}; if (Array.isArray(o.things)) o.things = asWritten(o.things); return o; };

// ctx: {words, now (the open picture, for a change), before: [{name, feed}], others: [titles], where}
export function drawBrief(job, ctx) {
  const ask = plain(job.ask), was = (ctx.before || []).map((p) => `<earlier name="${p.name}">${cut(typeof p.feed === 'string' ? p.feed : JSON.stringify(p.feed), 9000)}</earlier>`).join('\n');
  const task = job.kind === 'change' ? `CHANGE THE OPEN PICTURE "${job.title}". What is different now: ${ask.change}\n\nITS DESCRIPTION AS IT STANDS:\n${JSON.stringify(plain(ctx.now)).slice(0, 14000)}`
    : job.kind === 'photo' ? `DRAW THE PHOTOGRAPH printed in the document "${job.title}". The storyteller asks for:\n${JSON.stringify(ask)}`
    : `DRAW THE PICTURE "${job.title}". The storyteller asks for:\n${JSON.stringify(ask)}`;
  return `THE FINISHED WORDS:\n${cut(ctx.words, 7000) || '(none: go by what the storyteller asks for)'}\n\n${ctx.where ? `WHERE THIS IS: ${ctx.where}\n\n` : ''}${ctx.others?.length ? `OTHER PICTURES OF THE SAME REPLY, drawn separately: ${ctx.others.join('; ')}. Draw only what belongs in yours.\n\n` : ''}${was ? `PLACES THE PLAYER HAS SEEN BEFORE. If yours is one of them, keep it as it was:\n${was}\n\n` : ''}${task}\n\nAnswer with the JSON object only.`;
}

// What came back, as fields for the picture, or null when it can't be used.
const OWN = ['title', 'cam', 'osd', 'controls', 'scene']; // the storyteller's
const FIRST = ['from', 'below', 'drive', 'travel', 'goal', 'sound', 'echo', 'speed']; // theirs if given
export function readDraw(text, job) {
  if (job.kind === 'change') { const r = readProof(text); return r?.update || null; }
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0 || b <= a) return null; let o = parse(s.slice(a, b + 1)); if (o && isObj(o.update) && !o.things) o = o.update; if (!o) return null;
  const up = {}; for (const k of new Set([...KEYS, ...FIRST, 'speed', 'weather', 'scale'])) if (o[k] !== undefined && o[k] !== null) up[k] = o[k];
  for (const k of OWN) delete up[k]; for (const k of FIRST) if (job.ask[k] !== undefined) delete up[k];
  if (Array.isArray(up.add)) { up.things = [...(Array.isArray(up.things) ? up.things : []), ...up.add]; delete up.add; } if (up.things !== undefined && !Array.isArray(up.things)) delete up.things; if (up.things) up.things = up.things.filter((t) => isObj(t) || typeof t === 'string');
  if (typeof up.caption !== 'string') delete up.caption; return bare({ scene: 'build', ...up }) ? null : up;
}
export { prose };

/* ---------- what the storyteller is told about a picture ---------- */
// It reads what is in the picture, never how it was made, or it would start to draw again.
const call = (t) => (typeof t === 'string' ? t : `${t.repeat || t.count ? 'several: ' : ''}${cut(t.name || t.role || t.kind || t.shape, 40)}`);
export function drawn(f) {
  const i = isObj(f.inside) ? [f.inside.mat, f.inside.shape].filter(Boolean).join(' ') : typeof f.inside === 'string' ? f.inside : '', names = [...new Set([...(Array.isArray(f.things) ? f.things : []), ...(Array.isArray(f.add) ? f.add : [])].filter(Boolean).map(call))];
  return cut([i, ...names].filter(Boolean).join(', '), 420);
}
const SAID = ['on', 'scene', 'title', 'cam', 'from', 'osd', 'sound', 'echo', 'controls', 'drive', 'travel', 'goal', 'below', 'change', 'caption', 'cannot', 'recorded'];
export function gist(f) {
  if (!isObj(f)) return f; const made = f.things || f.add || f.inside || f.lamps || f.camera || f.sky || f.pending; if (!made || (f.scene && f.scene !== 'build')) return f;
  const o = {}; for (const k of SAID) if (f[k] !== undefined) o[k] = f[k]; const d = f.pending ? 'not yet: it is being drawn from your words' : drawn(f); if (d) o.drawn = d; return o;
}
const lean = new WeakMap();
export function slim(m) { // one stored reply, as the storyteller gets to read it again
  if (m?.role !== 'assistant' || !/^@@(feed|update|doc) /m.test(m.content)) return m; const had = lean.get(m); if (had?.src === m.content) return had.out;
  const text = m.content.split('\n').map((l) => { const x = line.exec(l), o = x && parse(x[2]); if (!o) return l; if (x[1] === 'doc') { if (!isObj(o.photo)) return l; o.photo = gist(o.photo); return `@@doc ${JSON.stringify(o)}`; } if (isObj(o.photo)) return ''; const g = gist(o); return g === o ? l : `@@${x[1]} ${JSON.stringify(g)}`; }).join('\n');
  const out = { role: 'assistant', content: text }; lean.set(m, { src: m.content, out }); return out;
}
