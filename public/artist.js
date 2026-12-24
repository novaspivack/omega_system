// The words come first. The storyteller only writes; when the last word is there, a second
// call to Claude, which has read nothing but the finished words, draws the picture from them.
// Here: which pictures a reply asks for, what the artist is told, and what it answered.
import { PICTURE_GUIDE } from './gm-prompt.js';
import { asWritten, spread } from './body.js';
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

// A reply ends with one long line of notes for the page. When that line starts, the words are finished.
export function wordsDone(raw) { const i = String(raw || '').search(/^@@state\b/m); return i < 0 ? '' : raw.slice(0, i); }

export const DRAW_PROMPT = `You are the artist of a serious science-fiction game played in a terminal. The player reads text on the left and watches a monitor on the right. A storyteller has just finished writing. You get the finished words, and you draw the picture that belongs beside them. The rule: whatever the words say can be seen at that place is in the picture, the way they say it; nothing else is, and nothing in the picture contradicts them. Anything they can describe can be drawn out of the parts below; nothing is too strange, and nobody has to have thought of it before.

Work like this:
1. Read all the words. If things change on the way, draw how they are at the end. Leave out other places, the past, plans, thoughts, sounds, and whatever the words say cannot be seen.
2. "seen": write down, in a few words each, everything the words say can be seen there: each person and creature with what their hands, faces and feet are doing and what they wear or lack, every object and where it lies, how many of each, the light, colours, materials, movement, the size of the place. Add what "show" asks for.
3. Set the camera so that the one thing the words are about fills between a third and two thirds of the picture's height, seen from the side that shows what it is doing, with everybody who matters in the frame. Small scenes need a near camera: 2 to 3 m from a person with a dog, less for something in a hand. Nothing big stands in front of the subject.
   Then hold every entry against ONE REAL PLACE in the guide: is it truly here, on this side of the wall or the glass, in front of this camera, now? If not, strike it, even if "show", "controls" or an earlier picture names it.
   The player can turn and look the whole way round, straight up and straight down. What the words place behind, beside, above or under them goes there, and the place goes on in every direction: outdoors ground to the horizon, or "below" when they are high over it (BELOW WITHOUT A CRAFT in the guide), never an empty sky on every side with a few pieces hanging in it.
4. Build every entry of "seen" that is left, where it really is, and let the place work (PLACES WORK in the guide): follow every stair, ramp and ladder from its foot to its top, find the door of every building and the way up to every platform, and make sure there is a way onward. People and creatures who touch each other really touch: work out where the hand, the paw or the rail is, in metres. Light it so that the subject is the brightest thing after the lamps.
   OUT OF A CRAFT ("from" is cockpit or porthole, and there is no "inside"): draw only what is outside the glass, far away. The page has already drawn the frame and the dials. The cabin, its seats, desk and lamps, anybody aboard, and whoever speaks to the player over a link, from a cell or in a chat, are NOT in the picture, even if the words or "controls" name them. Out there, whatever is nearer than 15 m (30 m with "below") is taken for part of the cabin and left out, unless it is really at the glass and has "outside":true. With "below", "things" fly along with the craft: only what is in the air beside it belongs there, each with "outside":true; streets, traffic, crowds, roofs and lights on the ground are drawn and moved by the page: leave them out, and "things" may well be []. From orbit, a "sky" with an "earth" body draws oceans, clouds, the city lights of the night side and the bright rim by itself: never build lights, coasts or a horizon out of things. A city the words name down there is that body's "city".
5. Add two or three small, true things of your own that this very spot would have (none in a view out of a craft). Never anything the player would have to be told about.
6. "caption" comes last: one plain sentence that says only what you have really drawn.

Answer with ONE JSON object and nothing else, on as few lines as you like, valid JSON.
For a new picture: {"seen":["..."],"inside":{...},"ground":"...","lamps":[...],"camera":{...},"things":[...],"caption":"..."} with whatever other fields of the guide it needs. Keep this order: "seen", then the place, the light and the camera, then "things", then "caption". In "things" the most important comes first: what the main figures stand, sit or lie on, then whoever or whatever the words are about, then what they touch, hold or look at, then the others the words name, and your own additions last. Whatever is made of several shapes is ONE entry with "of": {"name":"the dog","at":[0.4,0,4.2],"turn":0,"of":[its parts]}, so a horse with its legs, tail and bridle is one entry. Never leave a part of something for a later entry. The limit of 30 counts every part too, and whatever comes after the 30th is not drawn at all, so plan for 20 to 28: many parts for the one or two subjects everybody looks at, one or two for everything else, "repeat" for rows. The player is waiting: write compactly, no spaces or line breaks between fields, two decimals at most, no field that only repeats its usual value, "seen" in under 60 words, and aim for 4000 characters in all. Do not repeat "title", "cam", "osd" or "controls": the storyteller has set them. If they gave "from", "below", "drive", "travel", "goal", "sound" or "echo", those stand; build the thing named in "goal" under exactly that name.
For a change to a picture that is open: {"seen":["what is different"],"update":{...}}, holding only the fields that change. "add":[...] puts new things in; "things":[...] replaces the whole list, so use it when something moves, changes or goes, and repeat every thing that stays, unchanged. "inside", "sky", "fog", "lamps" and "camera" replace the old value as a whole. Keep the same room, colours and people.
If you are given the description of this very place from an earlier visit, keep it: same room, materials, colours, furniture and people, and change only what the words have changed.

How pictures are described:
${PICTURE_GUIDE}`;

const plain = (f) => { const { frame, told, went, auto, flight, photoData, pending, seen, ...o } = f || {}; if (Array.isArray(o.things)) o.things = asWritten(o.things); return o; };

// ctx: {words, now (the open picture, for a change), before: [{name, feed}], others: [titles], where}
export function drawBrief(job, ctx) {
  const ask = plain(job.ask), was = (ctx.before || []).map((p) => `<earlier name="${p.name}">${cut(typeof p.feed === 'string' ? p.feed : JSON.stringify(p.feed), 9000)}</earlier>`).join('\n');
  const task = job.kind === 'change' ? `CHANGE THE OPEN PICTURE "${job.title}". What is different now: ${ask.change}\n\nITS DESCRIPTION AS IT STANDS:\n${JSON.stringify(plain(ctx.now)).slice(0, 14000)}`
    : job.kind === 'photo' ? `DRAW THE PHOTOGRAPH printed in the document "${job.title}". The storyteller asks for:\n${JSON.stringify(ask)}`
    : `DRAW THE PICTURE "${job.title}". The storyteller asks for:\n${JSON.stringify(ask)}`;
  return `THE FINISHED WORDS:\n${cut(ctx.words, 7000) || '(none: go by what the storyteller asks for)'}\n\n${ctx.where ? `WHERE THE PLAYER WAS UNTIL NOW: ${ctx.where}\n\n` : ''}${ctx.others?.length ? `OTHER PICTURES OF THE SAME REPLY, drawn separately: ${ctx.others.join('; ')}. Draw only what belongs in yours.\n\n` : ''}${was ? `PLACES THE PLAYER HAS SEEN BEFORE. Only if yours is the same spot, seen from the same side of the walls, keep it as it was. From any other, a room when yours is the view out of it included, take nothing:\n${was}\n\n` : ''}${task}\n\nAnswer with the JSON object only.

The player is looking at an empty monitor until your first character arrives. Do not plan, check or draft anything beforehand: begin the JSON object at once, and do your working out in "seen" and as you write each entry.`;
}
// The guide and one finished example first, then the words. Shown how it is done, Claude starts to write about ten seconds
// sooner than when it gets the guide and the words in one message, and draws just as well (timed on claude.ai).
const EXAMPLE = [String.raw`THE FINISHED WORDS:
Yes. One cat, and it is somewhere it should not be able to get: inside Hangar 6, the one nobody may discuss in the canteen.

A huge concrete hangar with its doors shut and only two work lamps lit. In the middle sits a dull silver disc about ten metres across, resting on three wooden trestles, with an open hatch in its underside. A fat ginger cat with a red collar is curled asleep on the rim of the disc, directly above the hatch, its tail hanging over the edge. Under the trestles are a saucer of water, a folded army blanket and an empty tuna tin. The rim of the disc is glowing a faint soft blue in a patch exactly around the cat, and nowhere else.

The craft's file has read "inert, no response" since 1961. It is wrong. I believe the ship is awake for the cat.

DRAW THE PICTURE "Hangar 6". The storyteller asks for:
{"scene":"build","title":"Hangar 6","from":"cctv","cam":"CAM H6-02","osd":["HANGAR 6","09:40:27","CRAFT STATUS: INERT"],"sound":["purring","hum","drips"],"echo":"hall","controls":["Zoom on the collar","Watch the blue patch","Send in ROVER"]}

Answer with the JSON object only.

The player is looking at an empty monitor until your first character arrives. Do not plan, check or draft anything beforehand: begin the JSON object at once, and do your working out in "seen" and as you write each entry.`, String.raw`{"seen":["huge concrete hangar, doors shut, two work lamps","dull silver disc 10 m on three wooden trestles","open hatch underneath","fat ginger cat, red collar, curled asleep on rim above hatch, tail hanging","water saucer, folded army blanket, empty tuna tin under trestles","soft blue glow on rim only around cat"],"inside":{"shape":"room","size":[24,10,26],"mat":"concrete","color":"#6e6c68"},"ground":"concrete","ambient":0.18,"lamps":[{"at":[-5,4,5],"color":"#ffdca8","power":1.6},{"at":[6,4.5,12],"color":"#ffdca8","power":1.2},{"at":[0,2.7,5.7],"color":"#6ab4ff","power":0.5}],"camera":{"at":[2.4,3.3,0.8],"look":[-0.2,1.7,7],"zoom":1.8,"move":"still"},"things":[{"shape":"lathe","name":"the disc","at":[0,1.4,11],"points":[[0,0],[1.6,0.03],[3.8,0.3],[5,0.6],[4.95,0.75],[3.2,1.1],[1.6,1.35],[0,1.45]],"mat":"metal","color":"#9a9ea2"},{"name":"the cat","at":[0,2.17,6.3],"of":[{"shape":"ball","at":[0.05,0,0],"size":[0.62,0.34,0.44],"mat":"cloth","color":"#c8702a"},{"shape":"ball","at":[-0.22,0.04,-0.12],"size":[0.24,0.21,0.22],"mat":"cloth","color":"#d07a30","blend":0.03},{"shape":"cone","at":[-0.29,0.22,-0.12],"size":[0.07,0.09,0.05],"mat":"cloth","color":"#b05e20"},{"shape":"cone","at":[-0.15,0.22,-0.12],"size":[0.07,0.09,0.05],"mat":"cloth","color":"#b05e20"},{"shape":"path","at":[0,0,0],"points":[[0.3,0.1,0],[0.28,0.07,-0.27],[0.14,-0.08,-0.4],[0.12,-0.34,-0.43],[0.18,-0.5,-0.43]],"size":[0.1,0.09,0.08,0.07,0.05],"mat":"cloth","color":"#c8702a"},{"shape":"path","name":"the red collar","at":[0,0,0],"points":[[-0.29,0.08,-0.19],[-0.2,0.05,-0.22],[-0.11,0.09,-0.19]],"size":0.035,"mat":"painted","color":"#d01c1c"},{"shape":"path","at":[0,0,0],"points":[[-0.29,0.14,-0.23],[-0.25,0.13,-0.235]],"size":0.01,"mat":"obsidian"},{"shape":"path","at":[0,0,0],"points":[[-0.19,0.13,-0.235],[-0.15,0.14,-0.23]],"size":0.01,"mat":"obsidian"}]},{"shape":"ball","name":"blue patch","at":[0,2.06,6.25],"size":[1.4,0.14,0.6],"mat":"light","color":"#5aa0e8","glow":0.6},{"shape":"ball","name":"open hatch","at":[0,1.6,7.3],"size":[1.3,0.12,1.3],"mat":"obsidian"},{"shape":"box","name":"hatch door","at":[0.72,0.75,7.3],"size":[0.08,1,1.1],"mat":"metal","color":"#868b90","turn":[0,0,12]},{"name":"trestle","at":[-2.6,0,9],"of":[{"shape":"box","at":[0,1.5,0],"size":[1.6,0.2,0.3],"mat":"wood"},{"shape":"tube","at":[-0.8,0,0],"to":[-0.55,1.55,0],"size":0.14,"mat":"wood"},{"shape":"tube","at":[0.8,0,0],"to":[0.55,1.55,0],"size":0.14,"mat":"wood"}]},{"name":"trestle","at":[2.6,0,9],"of":[{"shape":"box","at":[0,1.5,0],"size":[1.6,0.2,0.3],"mat":"wood"},{"shape":"tube","at":[-0.8,0,0],"to":[-0.55,1.55,0],"size":0.14,"mat":"wood"},{"shape":"tube","at":[0.8,0,0],"to":[0.55,1.55,0],"size":0.14,"mat":"wood"}]},{"name":"trestle","at":[0,0,14],"of":[{"shape":"box","at":[0,1.5,0],"size":[1.6,0.2,0.3],"mat":"wood"},{"shape":"tube","at":[-0.8,0,0],"to":[-0.55,1.55,0],"size":0.14,"mat":"wood"},{"shape":"tube","at":[0.8,0,0],"to":[0.55,1.55,0],"size":0.14,"mat":"wood"}]},{"shape":"lathe","name":"saucer of water","at":[-0.9,0,6.6],"points":[[0,0],[0.14,0],[0.2,0.06],[0.17,0.06],[0,0.04]],"mat":"painted","color":"#e8e4da"},{"shape":"box","name":"army blanket","at":[0.4,0,7],"size":[1,0.18,0.7],"mat":"cloth","color":"#4e5434","turn":14},{"shape":"cylinder","name":"empty tuna tin","at":[1.35,0,6.3],"size":[0.18,0.08,0.18],"mat":"metal","color":"#b8bcc0"},{"shape":"box","name":"shut hangar doors","at":[-3,0,25.8],"size":[5.9,8,0.2],"mat":"rust","color":"#4a4c4e","repeat":{"count":2,"step":[6,0,0]}},{"shape":"column","name":"work lamp stand","at":[-5.4,0,7],"size":[0.12,2.6,0.12],"mat":"metal"},{"shape":"box","at":[-5.4,2.6,7],"size":[0.5,0.3,0.2],"mat":"light","color":"#ffe2b0","glow":1.4},{"shape":"column","name":"work lamp stand","at":[5.6,0,12],"size":[0.12,2.8,0.12],"mat":"metal"},{"shape":"box","at":[5.6,2.8,12],"size":[0.5,0.3,0.2],"mat":"light","color":"#ffe2b0","glow":1.4},{"shape":"path","name":"power cable","at":[0,0.03,0],"points":[[-5.4,0,7],[-5,0,10],[-7,0,14],[-11,0,16]],"size":0.05,"mat":"obsidian"}],"caption":"A fat ginger cat sleeps on the rim of the silver disc above its open hatch, in the only patch that glows blue."}`];
export const drawTalk = (brief) => [{ role: 'user', content: `${DRAW_PROMPT}\n\n${EXAMPLE[0]}` }, { role: 'assistant', content: EXAMPLE[1] }, { role: 'user', content: `That is how it is done. Next picture, a different place; take nothing over from the last one.\n\n${brief}` }];

// Reads as much of an answer as has been written: {o: its finished fields, whole, bad: how many parts could not be read}.
// "things" holds those that are finished.
function scan(text) {
  const s = String(text || ''), o = {}; let i = s.indexOf('{'), bad = 0; if (i < 0) return { o, whole: false, bad }; i += 1;
  const gap = () => { while (i < s.length && /[\s,]/.test(s[i])) i += 1; };
  const end = (k) => { // where the value that starts at k ends, or -1
    if (s[k] !== '"' && s[k] !== '{' && s[k] !== '[') { while (k < s.length && !/[\s,\]}]/.test(s[k])) k += 1; return k < s.length ? k : -1; }
    for (let deep = 0, str = false; k < s.length; k++) { const c = s[k]; if (str) { if (c === '\\') k += 1; else if (c === '"') { str = false; if (!deep) return k + 1; } } else if (c === '"') str = true; else if (c === '{' || c === '[') deep += 1; else if ((c === '}' || c === ']') && !--deep) return k + 1; } return -1;
  };
  const read = (a, b) => { try { return JSON.parse(s.slice(a, b)); } catch { bad += 1; return undefined; } };
  for (;;) {
    gap(); if (s[i] === '}') return { o, whole: true, bad }; const e = s[i] === '"' ? end(i) : -1; if (e < 0) break; const key = read(i, e); i = e; while (/[\s:]/.test(s[i] || '')) i += 1; if (i >= s.length || typeof key !== 'string') break;
    if (key === 'things' && s[i] === '[') { o.things = []; i += 1; for (;;) { gap(); if (s[i] === ']') { i += 1; break; } const z = i < s.length ? end(i) : -1; if (z <= i) return { o, whole: false, bad }; const t = read(i, z); if (t !== undefined) o.things.push(t); i = z; } continue; }
    const z = end(i); if (z <= i) break; const v = read(i, z); if (v !== undefined) o[key] = v; i = z;
  }
  return { o, whole: false, bad };
}
// What came back, as fields for the picture, or null when it can't be used.
const OWN = ['title', 'cam', 'osd', 'controls', 'scene']; // the storyteller's
const FIRST = ['from', 'below', 'drive', 'travel', 'goal', 'sound', 'echo', 'speed']; // theirs if given
export function readDraw(text, job) {
  if (job.kind === 'change') { return readProof(text)?.update || null; }
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0 || b <= a) return null; let o = parse(s.slice(a, b + 1)); if (!o) { const p = scan(s); if (p.whole && p.bad < 2) o = p.o; } if (o && isObj(o.update) && !o.things) o = o.update; if (!o) return null;
  const up = fields(o, job);
  if (Array.isArray(up.add)) { up.things = [...(Array.isArray(up.things) ? up.things : []), ...up.add]; delete up.add; } if (up.things !== undefined && !Array.isArray(up.things)) delete up.things; if (up.things) up.things = up.things.filter((t) => isObj(t) || typeof t === 'string');
  if (typeof up.caption !== 'string') delete up.caption; return bare({ scene: 'build', ...up }) ? null : up;
}
function fields(o, job) {
  const up = {}; for (const k of new Set([...KEYS, ...FIRST, 'speed', 'weather', 'scale'])) if (o[k] !== undefined && o[k] !== null) up[k] = o[k];
  for (const k of ['things', 'add']) if (Array.isArray(up[k])) up[k] = spread(up[k]); for (const k of OWN) delete up[k]; for (const k of FIRST) if (job.ask[k] !== undefined) delete up[k]; return up;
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
