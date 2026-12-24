// The long memory. Claude can only read so much at once, so the transcript it sees is
// a moving window. Everything older stays here in full: searchable, summarised in
// chapters, and brought back into view when the story touches it again.
import { Parser } from './protocol.js';
import { slim } from './artist.js';
import { join } from './body.js';

const cut = (v, n) => String(v ?? '').slice(0, n);
const bytes = (() => { const known = new WeakMap(), enc = new TextEncoder(), n = (s) => enc.encode(s).length; return (m) => { if (typeof m === 'string') return n(m); if (!known.has(m)) known.set(m, n(m.content)); return known.get(m); }; })();

/* ---------- reading a stored reply back as plain text ---------- */
// shown: what was on the player's screen. hidden: the writer's own notes, never for the player.
// rows: the same screen piece by piece, each with what it opens, for the transcript.
export function read(reply, chat = '', watching = '') {
  const shown = [], hidden = [], rows = []; let pic = null, pics = {}, docs = {}; let line = null, who = chat, node = '';
  const say = (...x) => { const t = x.filter(Boolean).join('\n'); shown.push(t); rows.push({ text: t }); }, link = (open, ...x) => { say(...x); rows[rows.length - 1].open = open; };
  const p = new Parser((i) => {
    if (i.type === 'line') line = ''; else if (i.type === 'text') line = (line ?? '') + i.text; else if (i.type === 'newline') { if (!/^```\w*$/.test((line ?? '').trim())) { shown.push(line ?? ''); rows.push({ text: line ?? '' }); } line = null; }
    else if (i.type === 'msg') say(/^[A-Z][\w.'’ -]{0,40}: /.test(i.text) || !who ? i.text : `${who}: ${i.text}`);
    else if (i.type === 'do') {
      const o = i.value && typeof i.value === 'object' ? i.value : {}, j = (...x) => x.filter((y) => (typeof y === 'string' && y.trim()) || typeof y === 'number').map((y, n, all) => (n < all.length - 1 ? String(y).trim().replace(/(?<!\.)\.$/, '') : String(y))).join('. ').replace(/([!?…]|\.\.\.)\. /g, '$1 ');
      if (i.name === 'chat') { who = o.end ? '' : cut(o.name, 40); if (who) link({ to: 'person', id: who }, '', `[Chat with ${j(who, o.role)}]`); }
      else if (i.name === 'doc') { docs[String(cut(o.title || 'Document', 60)).toLowerCase()] = o; link({ kind: 'document', data: o, title: cut(o.title || 'Document', 60), about: [o.ref, o.date].filter((x) => typeof x === 'string' && x).join(', ') }, '', `[Document: ${j(o.title, o.ref, o.date)}]`); say(cut(o.body, 20000), j(o.note), ''); }
      else if (i.name === 'figure') link({ kind: 'drawing', data: o, title: cut(o.title || 'Drawing', 60), about: j(o.caption) }, `[Drawing: ${j(o.title, o.caption)}]`);
      else if (i.name === 'feed') link(pics[String(o.title || o.cam || o.scene).toLowerCase()] = pic = { kind: 'camera', data: { ...o }, title: cut(o.title || o.cam || o.scene, 60), about: j(o.caption) }, `[Picture: ${j(o.title || o.cam, o.caption, ...(Array.isArray(o.osd) ? o.osd : []))}]`);
      else if (i.name === 'update') { // a picture that changed: the link shows it as it became
        const { on, add, ...up } = o; if (o.photo) { const d = docs[String(on).toLowerCase()]; if (d) d.photo = o.photo; return; } const was = on ? pics[String(on).toLowerCase()] : pic; if (was) { if (Array.isArray(add)) up.things = join(up.things || was.data.things, add); Object.assign(was.data, up); if (o.caption) was.about = j(o.caption); }
        else if (o.caption) link({ kind: 'camera', place: cut(on || watching, 60), up: { ...up, ...(add ? { add } : {}) }, title: cut(on || watching || 'The picture', 60), about: j(o.caption) }, `[Picture: ${j(o.caption)}]`);
      }
      else if (i.name === 'evidence') link({ to: 'clue', id: cut(o.id, 50) }, `[Clue: ${j(o.title, o.detail)}]`);
      else if (i.name === 'person') link({ to: 'person', id: cut(o.name, 40) }, `[${j(o.name, o.role, o.mood, o.about)}]`);
      else if (i.name === 'item') link({ to: 'thing', id: cut(o.name, 50) }, `[${o.gone ? 'No longer held' : 'Now held'}: ${j(o.name, o.text, o.about, o.does, o.gone)}]`);
      else if (i.name === 'affliction') say(`[${o.gone ? 'Free of' : 'Afflicted by'}: ${j(o.name, o.does)}]`);
      else if (i.name === 'killed') say(`[You killed ${j(o.who, o.how)}]`);
      else if (i.name === 'battle' && o.foe) say(`[A fight begins: ${j(o.robot, o.foe)}]`);
      else if (i.name === 'gain') say(`[${o.gone ? 'No longer works' : 'Gained'}: ${j(o.name, o.does, o.limit, o.gone)}]`);
      else if (i.name === 'death') say(`[The player died: ${j(o.how)}]`);
      else if (i.name === 'checkpoint') say(`[Checkpoint: ${j(o.name)}]`);
      else if (i.name === 'lifecell') say('[Found a life cell]');
      else if (i.name === 'ending') say(`[The end: ${j(o.title, o.text)}]`);
      else if (i.name === 'lore' && o.name) hidden.push(`Invented: ${j(o.name, o.is, o.fits, o.next, o.done)}`);
      else if (i.name === 'state') { node = cut(o.node, 60); if (o.goal) say(`[Goal: ${j(o.goal)}]`); if (o.notes) hidden.push(j(o.notes)); if (o.place) hidden.push(j(o.place)); }
    }
  });
  p.push(String(reply).endsWith('\n') ? String(reply) : `${reply}\n`); p.end();
  return { shown: shown.join('\n').replace(/\n{3,}/g, '\n\n').trim(), hidden: hidden.join('\n').trim(), chat: who, node, rows };
}
export const watched = (content) => { const m = /an @@update changes ("(?:[^"\\]|\\.)*")/.exec(content) || /on the monitor now: \{[^\n]*?"title":("(?:[^"\\]|\\.)*")/.exec(content); try { return m ? JSON.parse(m[1]) : ''; } catch { return ''; } };
export const typed = (content) => /<player>([\s\S]*)<\/player>/.exec(content)?.[1] || '';

/* ---------- the index ---------- */
const STOP = new Set('a an and are as at be been but by can did do does for from get go had has have he her him his how i if in into is it its just let like me my no not of on or our out she so than that the their them then there they this to too up us was we were what when where which who why will with would you your yes ok okay please tell show see look open about again back now one some any all here more'.split(' '));
const stem = (w) => (w.length < 4 || /\d/.test(w) ? w : w.replace(/ies$/, 'y').replace(/(?<=..[^aeious])(?:ing|ed)$/, '').replace(/(?<=[^s])s$/, '').replace(/(?<=...)e$/, ''));
export function terms(text) {
  const out = []; for (const w of String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []) {
    if (/[\u3040-\u30ff\u3400-\u9fff]/.test(w)) { for (let i = 0; i < Math.max(1, w.length - 1); i++) out.push(w.slice(i, i + 2)); continue; } // no spaces between words
    if ((w.length > 1 || /\d/.test(w)) && !STOP.has(w)) out.push(stem(w));
  } return out;
}
function split(text, max = 1100) { // passages: whole paragraphs where they fit, whole lines where they do not
  const out = []; let now = ''; const push = () => { if (now.trim()) out.push(now.trim()); now = ''; };
  for (const para of text.split(/\n\s*\n/)) { if (now.length + para.length > max) push(); if (para.length <= max) { now += `${now ? '\n\n' : ''}${para}`; if (now.length > max * 0.7) push(); continue; }
    for (const l of para.split('\n')) for (let i = 0; i < Math.max(1, l.length); i += max) { const bit = l.slice(i, i + max); if (now.length + bit.length > max) push(); now += `${now ? '\n' : ''}${bit}`; } }
  push(); return out;
}
const shelves = new WeakMap(); // game -> its index, extended as turns are added
export function shelf(game) {
  let a = shelves.get(game); if (!a) shelves.set(game, a = { turns: [], pass: [], post: new Map(), words: 0, chat: '', node: 'Area 51 / Home', events: 0 });
  const add = (n, node, text, secret) => { for (const t of split(text)) { const id = a.pass.length, count = new Map(), w = terms(t); w.forEach((x) => count.set(x, (count.get(x) || 0) + 1)); a.pass.push({ n, node, text: t, secret, len: w.length }); a.words += w.length; count.forEach((tf, x) => { let l = a.post.get(x); if (!l) a.post.set(x, l = []); l.push([id, tf]); }); } };
  for (let i = a.turns.length * 2; i + 1 < game.log.length; i += 2) {
    const n = i / 2 + 1, you = typed(game.log[i].content), chat = a.chat, r = read(game.log[i + 1].content, chat); a.chat = r.chat; a.node = r.node || a.node;
    a.turns.push({ n, node: a.node, you, chat, shown: r.shown, hidden: r.hidden }); add(n, a.node, `> ${you}\n${r.shown}`, false); if (r.hidden) add(n, a.node, r.hidden, true);
  }
  for (const list = game.events || []; a.events < list.length; a.events++) { const e = list[a.events], n = Math.floor(e.after / 2), t = a.turns[n - 1], text = cut(e.text, 1200).replace(/^(>>|<<|!!|~~) /gm, ''); if (t) { t.shown += `\n${text}`; t.after = `${t.after || ''}\n${text}`; add(n, t.node, text, false); } }
  return a;
}

// Best passages for some words. query is [[text, weight], ...]; the first entry is the question itself.
export function search(game, query, { to = Infinity, shown = false, limit = 9, chars = 11000 } = {}) {
  const a = shelf(game), N = a.pass.length; if (!N) return []; const avg = a.words / N || 1, want = new Map(), score = new Map(), hits = new Map();
  query.forEach(([text, w], i) => { for (const x of new Set(terms(text))) if (!want.has(x)) want.set(x, [w, i === 0]); }); const main = [...want.values()].filter((v) => v[1]).length;
  for (const [x, [w, own]] of want) { const l = a.post.get(x); if (!l) continue; const idf = Math.log(1 + (N - l.length + 0.5) / (l.length + 0.5));
    for (const [id, tf] of l) { const p = a.pass[id]; if (p.n > to || (shown && p.secret)) continue; score.set(id, (score.get(id) || 0) + w * idf * (tf * 2.2) / (tf + 1.2 * (0.5 + 0.5 * p.len / avg))); if (own) hits.set(id, (hits.get(id) || 0) + 1); } }
  const best = [...score].map(([id, s]) => [id, s * (0.5 + (main ? (hits.get(id) || 0) / main : 0.5))]).sort((x, y) => y[1] - x[1]), out = [], per = {}; let room = chars;
  for (const [id, s] of best) { if (out.length >= limit || s < best[0][1] * 0.2) break; const p = a.pass[id]; if ((per[p.n] || 0) >= 2 || p.text.length > room) continue; per[p.n] = (per[p.n] || 0) + 1; room -= p.text.length; out.push({ ...p, id, score: s }); }
  return out;
}
const quote = (list) => [...list].sort((a, b) => a.id - b.id).map((p) => `[turn ${p.n}, ${p.node}${p.secret ? ', your own note' : ''}] ${p.text}`).join('\n---\n');

// From a growing list, keep what fits: whatever the moment is about, then the newest.
export function pick(list, text, about, chars) {
  const want = new Set(terms(about)), rows = list.map((x, i) => { const t = text(x); return { i, t, s: terms(t).filter((w) => want.has(w)).length * 2 + i / list.length }; }).sort((a, b) => b.s - a.s), out = []; let room = chars;
  for (const r of rows) { if (r.t.length > room) continue; room -= r.t.length + 3; out.push(r); } return out.sort((a, b) => a.i - b.i).map((r) => r.t);
}

/* ---------- chapters ---------- */
// Twelve turns make a chapter, five chapters fold into one, and so on, so the story so
// far stays short however long the game. The turns themselves are never thrown away.
const SPAN = 12, FOLD = 5;
export function chapterDue(game) {
  const all = game.chapters || [], open = all.filter((c) => !c.folded);
  for (let level = 0; level <= Math.max(0, ...open.map((c) => c.level)); level++) { const l = open.filter((c) => c.level === level); if (l.length > FOLD) return { level: level + 1, from: l[0].from, to: l[FOLD - 1].to, fold: l.slice(0, FOLD) }; }
  const turns = Math.floor(game.log.length / 2), last = Math.max(1, ...all.filter((c) => !c.level).map((c) => c.to));
  return turns - last >= SPAN + 4 ? { level: 0, from: last + 1, to: last + SPAN } : null;
}
export function chapterBrief(game, job) {
  if (job.fold) return `Condense these ${FOLD} chapters into one.\n\n${job.fold.map((c) => `TURNS ${c.from} TO ${c.to}\nSTORY: ${c.story}\nHIDDEN: ${c.hidden || 'none'}`).join('\n\n')}`;
  const before = (game.chapters || []).filter((c) => !c.level).slice(-1)[0];
  return `${before ? `THE CHAPTER BEFORE, for continuity only\n${before.story}\n\n` : ''}Write the chapter for these turns.\n\n${shelf(game).turns.slice(job.from - 1, job.to).map((t) => `TURN ${t.n}, ${t.node}\nPLAYER TYPED: ${t.you}\nON SCREEN:\n${cut(t.shown, 7000)}${t.hidden ? `\nWRITER'S PRIVATE NOTE: ${cut(t.hidden, 1500)}` : ''}`).join('\n\n')}`;
}
export function addChapter(game, job, text) {
  const m = /STORY:\s*([\s\S]*?)(?:\n\s*HIDDEN:\s*([\s\S]*))?$/.exec(text.trim()), story = cut(m?.[1].trim(), 2400); if (!story) return false;
  game.chapters ??= []; const same = (c) => job.fold.some((f) => f.from === c.from && f.level === c.level); if (job.fold) game.chapters.forEach((c) => { if (same(c)) c.folded = true; });
  game.chapters.push({ level: job.level, from: job.from, to: job.to, story, hidden: cut(m[2]?.trim(), 1200) }); return true;
}
export function story(game, chars = 18000, secret = true) { // the chapters now in force, oldest first
  const open = (game.chapters || []).filter((c) => !c.folded).sort((a, b) => a.from - b.from), full = (c) => `Turns ${c.from} to ${c.to}: ${c.story}${secret && c.hidden && !/^none\.?$/i.test(c.hidden) ? `\n(Known only to you: ${c.hidden})` : ''}`;
  let over = open.reduce((n, c) => n + full(c).length, 0) - chars; return open.map((c) => { const t = full(c); if (over <= 0) return t; const s = `Turns ${c.from} to ${c.to}: ${cut(c.story, 700)}`; over -= t.length - s.length; return s; }).join('\n\n');
}

/* ---------- what is sent ---------- */
export function memory(game, about, to) {
  const b = game.book || { people: [], items: [], files: [] }, s = game.state, t = [], part = (h, x) => { if (x && x.length) t.push(`${h}\n${Array.isArray(x) ? x.join('\n') : x}`); };
  const scene = [game.chat?.name, s.node, game.feed?.title, s.goal].filter(Boolean).join(' '), near = `${about} ${scene}`;
  part('THE STORY SO FAR', story(game)); part('WHAT THE PLAYER KNOWS', s.known); if (s.open?.length) part('UNANSWERED', s.open.join(' / '));
  part('CLUES', pick(game.evidence, (e) => `${e.id} = ${e.title}: ${cut(e.detail, 300)}`, near, 4500));
  part('PEOPLE', pick(b.people, (p) => `${p.name} (${p.role}${p.mood ? `, ${p.mood}` : ''}): ${p.about || p.lines.slice(-2).map((l) => cut(l.text, 150)).join(' / ')}`, near, 3500));
  part('THINGS', pick(b.items, (i) => `${i.name}${i.gone ? ` [${i.gone}]` : ''}: ${[i.text, i.about, i.does].filter(Boolean).join(' ')}`, near, 2500));
  part('PLACES', pick(game.atlas || [], (p) => `${p.name} (${p.node})${p.about ? `: ${cut(p.about, 160)}` : ''}`, near, 2200)); part('FILES READ', pick(b.files, (f) => f.title, near, 1500).join('; '));
  part('FROM THE ARCHIVE, word for word, closest to this moment', quote(search(game, [[about, 1], [scene, 0.35]], { to })));
  return `<memory>\nTurns 2 to ${to} are no longer in the transcript above. Everything here happened and still holds.\n\n${t.join('\n\n')}\n</memory>\n`;
}
export function found(game, words) { // the answer to @@lookup
  const hits = search(game, [[cut(words, 300), 1]], { limit: 12, chars: 14000 });
  return `<memory>\nThe archive was searched for: ${cut(words, 300).replace(/[<>]/g, '')}\n${hits.length ? quote(hits) : 'Nothing matches. It has not come up in this game before.'}\nThe search is done. Write the reply to the player now.\n</memory>\n`;
}
// The messages for one turn: the first turn (it holds the hidden truth), then as many of the
// latest turns as fit, then the long memory if anything was left out, then the new command.
const MEMORY = 42000;
export function compose(game, content, { room, keep }, extra = '') {
  const log = game.log.map(slim), sum = (from) => { let n = 0; for (let i = from; i < log.length; i++) n += bytes(log[i]); return n; }, own = bytes(content) + bytes(extra);
  if (sum(0) + own <= room) { game.from = 0; return [...log, { role: 'user', content: extra + content }]; }
  const head = log.slice(0, 2), space = room - MEMORY - own - bytes(head[0]) - bytes(head[1]); let from = Math.max(2, game.from || 2), n = sum(from); const drop = () => { n -= bytes(log[from]) + bytes(log[from + 1]); from += 2; };
  if (n > space) while (n > space * keep && log.length - from > 6) drop(); game.from = from;
  const mem = memory(game, typed(content), from / 2), fixed = room - own - bytes(mem) - bytes(head[0]) - bytes(head[1]); while (n > fixed && log.length - from > 2) drop();
  return [...head, ...log.slice(from), { role: 'user', content: mem + extra + content }];
}

/* ---------- the whole game as text ---------- */
export const turnText = (t) => `### ${t.n}. ${t.node}\n\n> ${t.you}\n\n${t.shown}\n`;
export const transcript = (game) => `# Omega System\n\n${game.title ? `${game.title}\n\n` : ''}${shelf(game).turns.map(turnText).join('\n')}`;
