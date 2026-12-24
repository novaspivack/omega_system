// The notebook. It fills itself in while the player explores: places, people,
// files, things, clues and a timeline, all of it reopenable. It has its own AI,
// which is given only what the player has found, so it can reason but never spoil.
import { shelf, search as grep, story, pick, read, watched } from './archive.js';
import { join } from './body.js';

export const blankBook = () => ({ files: [], people: [], items: [], log: [], asks: [], notes: '', fresh: 0 });
const cut = (v, n) => String(v ?? '').slice(0, n);
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
export const area = (node) => cut(String(node || 'Area 51').split('/')[0].trim() || 'Area 51', 40);

/* ---------- collecting ---------- */
export function record(game, kind, text, ref, when = Date.now()) {
  const b = (game.book ??= blankBook()), last = b.log[b.log.length - 1];
  if (last && last.kind === kind && last.ref === ref && last.turn === game.turn) return;
  b.log.push({ at: when, turn: game.turn, node: null, kind, text: cut(text, 120), ref }); if (b.log.length > 6000) b.log.shift(); b.fresh += 1;
}
export function keepFile(game, kind, data, title, when) {
  const b = (game.book ??= blankBook()), { photoData, recorded, ...d } = data; let raw = JSON.stringify(d); if (raw.length > 24000) return;
  const old = b.files.find((f) => same(f.title, title) && f.kind === kind); if (old) { old.data = d; old.turn = game.turn; return; }
  const f = { id: `f${game.turn}-${b.files.length}`, kind, title: cut(title, 90), data: d, turn: game.turn, at: when ?? Date.now(), node: null }; b.files.push(f); if (b.files.length > 1500) b.files.shift();
  record(game, 'file', f.title, `file:${f.id}`, when);
}
export function meet(game, o, when) { // from a chat or a @@person line
  const b = (game.book ??= blankBook()); if (!o.name) return null; let p = b.people.find((x) => same(x.name, o.name));
  if (!p) { p = { name: cut(o.name, 40), role: '', about: '', mood: '', turn: game.turn, at: when ?? Date.now(), node: null, lines: [] }; b.people.push(p); record(game, 'person', p.name, `person:${p.name}`, when); }
  for (const [k, n] of [['role', 60], ['about', 260], ['mood', 40], ['voice', 20], ['kind', 40]]) if (o[k]) p[k] = cut(o[k], n); return p;
}
export function said(game, name, text, me) { const p = meet(game, { name }); if (!p) return; p.lines.push({ me: me ? 1 : 0, text: cut(text, 400), turn: game.turn }); if (p.lines.length > 400) p.lines.shift(); }
export const KINDS = [['access', 'Passwords and keys'], ['paper', 'Papers'], ['device', 'Devices'], ['tech', 'Technologies'], ['cell', 'Life cells'], ['odd', 'Unexplained'], ['other', 'Other things']];
const KIND = [['access', /pass(word|code|phrase)?|code|key|badge|card|token|combination|address|login/i], ['paper', /paper|note|letter|document|map|photo|page|book|drawing|ticket|diary|file/i], ['tech', /tech|alien|weapon|artefact|artifact/i], ['device', /device|tool|machine|lamp|light|torch|radio|gun|laser|battery|instrument|lens/i], ['odd', /odd|curio|unexplained|unknown|strange/i]];
export const kindOf = (o) => { const k = String(o.kind || '').toLowerCase(); return KINDS.some(([x]) => x === k) ? k : (KIND.find(([, re]) => re.test(k)) || KIND.find(([, re]) => re.test(`${o.name || ''}`)) || ['other'])[0]; };
export function holdItem(game, o, when) {
  const b = (game.book ??= blankBook()); if (!o.name) return; let i = b.items.find((x) => same(x.name, o.name));
  if (!i) { if (o.gone) return; i = { name: cut(o.name, 50), about: '', turn: game.turn, at: when ?? Date.now(), node: null }; b.items.push(i); record(game, 'thing', i.name, `thing:${i.name}`, when); }
  if (o.about) i.about = cut(o.about, 260); for (const [k, n] of [['text', 400], ['does', 300], ['limit', 200]]) if (o[k]) i[k] = cut(o[k], n); if (o.kind || !i.kind) i.kind = kindOf({ ...i, ...o }); i.gone = o.gone ? cut(typeof o.gone === 'string' ? o.gone : 'no longer with you', 80) : '';
}
export function gain(game, o, when) { // a technology, a piece of knowledge or an ability that works from now on
  const l = (game.powers ??= []); let p = l.find((x) => same(x.name, o.name)); if (!p) { if (o.gone || !o.does) return; p = { name: cut(o.name, 60), kind: 'knowledge', does: '', limit: '', from: '', gone: '', turn: game.turn, at: when ?? Date.now(), node: null }; if (l.filter((x) => !x.gone).length >= 24) return; l.push(p); record(game, 'gain', p.name, 'thing:', when); }
  for (const [k, n] of [['kind', 20], ['does', 300], ['limit', 200], ['from', 80]]) if (o[k]) p[k] = cut(o[k], n); p.gone = o.gone ? cut(typeof o.gone === 'string' ? o.gone : 'it no longer works', 80) : '';
}
export function afflict(game, o, when) { // an illness, a madness, or something that has got into their sight
  const l = (game.ills ??= []), i = l.findIndex((x) => same(x.name, o.name)); if (!o.name) return; if (o.gone) { if (i >= 0) { record(game, 'cured', l[i].name, '', when); l.splice(i, 1); } return; }
  const kind = /ill|sick|poison|fever/i.test(o.kind) ? 'ill' : /mad|insane/i.test(o.kind) ? 'mad' : 'sight', x = i >= 0 ? l[i] : { name: cut(o.name, 50), turn: game.turn, marks: [] }; x.kind = o.kind || i < 0 ? kind : x.kind; x.strength = Math.min(3, Math.max(1, Math.round(Number(o.strength)) || x.strength || 1));
  for (const [k, n] of [['does', 300], ['until', 200]]) if (o[k]) x[k] = cut(o[k], n); if (i < 0) { if (l.length >= 3) l.shift(); l.push(x); record(game, 'ill', x.name, '', when); }
}
export function settle(game) { // the place is known only once the reply is complete
  const b = game.book; if (!b) return; for (const x of [...b.log, ...b.files, ...b.people, ...b.items, ...(game.powers || []), ...game.evidence]) if (!x.node) x.node = game.state.node;
}

/* ---------- what its AI is told: only what the player has seen ---------- */
export function askBrief(game, question) {
  const b = game.book || blankBook(), s = game.state, out = [], add = (h, list) => { if (list.length) out.push(`${h}\n${list.join('\n')}`); };
  out.push(`WHERE THEY ARE\n${s.node}. Current goal: ${s.goal || 'none'}. Clearance ${s.clearance} of 9. Trace ${s.trace}%.${game.chat ? ` Talking to ${game.chat.name}.` : ''}`);
  if (s.known) out.push(`WHAT THEY KNOW\n${s.known}`); add('STILL UNANSWERED', (s.open || []).map((x) => `- ${x}`));
  const near = `${question} ${s.node}`, turns = shelf(game).turns, from = Math.max(0, turns.length - 8), so = story(game, 14000, false);
  if (so) out.push(`THE STORY SO FAR\n${so}`); add('CLUES', pick(game.evidence, (e) => `- [[${e.title}]] (${e.node || 'unknown place'}): ${e.detail}${e.links?.length ? ` Linked to: ${e.links.map((l) => game.evidence.find((x) => x.id === l)?.title).filter(Boolean).join(', ')}.` : ''}`, near, 14000));
  add('PEOPLE AND BEINGS', pick(b.people, (p) => `- [[${p.name}]], ${p.role || 'role unknown'}${p.mood ? `, ${p.mood}` : ''}. ${p.about} ${p.lines.slice(-6).map((l) => `${l.me ? 'You' : p.name}: "${cut(l.text, 180)}"`).join(' ')}`, near, 14000));
  add('THINGS THEY HOLD', pick(b.items, (i) => `- [[${i.name}]]${i.gone ? ` (${i.gone})` : ''}: ${[i.text && `it reads "${i.text}"`, i.about, i.does, i.limit].filter(Boolean).join(' ')}`, near, 6000));
  add('WHAT THEY HAVE GAINED, which works from now on', (game.powers || []).filter((p) => !p.gone).map((p) => `- ${p.name} (${p.kind}, from ${p.from || p.node}): ${p.does} ${p.limit}`)); if (game.life) out.push(`RESPAWNS LEFT: ${game.life.left}. Last checkpoint: ${game.life.at.name}. When none are left, death means waking in the medical bay with three new ones.`);
  add('WHAT IS WRONG WITH THE PLAYER', (game.ills || []).map((x) => `- ${x.name}: ${x.does || ''}`));
  add('WHOM THE PLAYER HAS KILLED', (game.deeds || []).map((x) => `- ${x.who}: ${x.how}`));
  add('PLACES SEEN', pick(game.atlas || [], (p) => `- [[${p.name}]] in ${p.node}${p.caption ? `: ${p.caption}` : ''}`, near, 7000));
  add('FILES', pick(b.files, (f) => `- [[${f.title}]] (${f.kind}${f.data.date ? `, dated ${f.data.date}` : ''}): ${cut(String(f.kind === 'document' ? f.data.body : f.data.caption || '').replace(/\s+/g, ' '), 700)}`, near, 20000));
  add('FROM EARLIER IN THE SESSION, word for word, closest to the question', grep(game, [[question, 1]], { to: from, shown: true, limit: 10, chars: 11000 }).map((p) => `[turn ${p.n}, ${p.node}] ${p.text}`));
  if (b.notes.trim()) out.push(`THEIR OWN NOTES\n${cut(b.notes, 3000)}`);
  const recent = turns.slice(from).map((t) => `THEY TYPED: ${t.you}\n${t.shown}`).join('\n').slice(-14000);
  if (recent) out.push(`THE SCREEN LATELY\n${recent}`);
  const talk = b.asks.slice(-6).map((a) => `Q: ${a.q}\nA: ${a.a}`).join('\n'); if (talk) out.push(`EARLIER QUESTIONS TO YOU\n${talk}`);
  return `${cut(out.join('\n\n'), 120000)}\n\nQUESTION\n${cut(question, 600)}`;
}

/* ---------- the notebook on screen ---------- */
const TABS = [['summary', 'Summary'], ['clues', 'Clues'], ['places', 'Places'], ['people', 'People'], ['files', 'Files'], ['time', 'Timeline'], ['record', 'Transcript'], ['ask', 'Ask']];
const BAG = [['bag', 'Everything'], ...KINDS.map(([k, t]) => [`bag:${k}`, t])], bagged = (k) => /^bag/.test(k);
const ASKS = ['What do I know so far?', 'What should I try next?', 'What does not add up?', 'Who can I trust?'];
export function createNotebook({ root, el, getGame, submit, openData, sketch, askAI, save, onClose }) {
  const $ = (s) => root.querySelector(s), body = $('.nb-body'), nav = $('.nb-tabs'), find = $('.nb-find'), thread = $('.nb-thread'), form = $('.nb-ask form'), input = $('.nb-ask input');
  const PAGE = 10; let tab = 'summary', picks = [], openPerson = '', asking = false, drawn = 0, more = 1, page = -1;
  const book = () => (getGame().book ??= blankBook()), btn = (t, fn, cls) => { const b = el('button', cls || '', t); b.type = 'button'; b.onclick = fn; return b; };
  const clock = (ms) => (ms ? new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');
  const act = (text) => { close(); submit(text); };
  const h = (t) => el('h3', '', t), empty = (t) => el('p', 'nb-empty', t), where = (x) => [x.node, clock(x.at)].filter(Boolean).join(', ');

  function go(ref) { // jump to anything
    const g = getGame(), i = ref.indexOf(':'), kind = ref.slice(0, i), id = ref.slice(i + 1);
    if (kind === 'file') { const f = book().files.find((x) => x.id === id); if (f) { openData(f.kind, f.data, f.title); close(); } }
    else if (kind === 'place') { const p = (g.atlas || []).find((x) => x.name === id); if (p) look(p); } else if (kind === 'clue') { picks = [id]; show('clues'); } else if (kind === 'person') { openPerson = id; show('people'); } else if (kind === 'thing') show('bag');
  }
  function look(p) { try { openData('camera', { ...JSON.parse(p.feed), recorded: true }, p.name); close(); } catch { act(`go back to ${p.name}`); } }
  function resolve(title) {
    const g = getGame(), b = book(), t = title.trim(); const e = g.evidence.find((x) => same(x.title, t)); if (e) return `clue:${e.id}`;
    const p = b.people.find((x) => same(x.name, t)); if (p) return `person:${p.name}`; const f = b.files.find((x) => same(x.title, t)); if (f) return `file:${f.id}`;
    const l = (g.atlas || []).find((x) => same(x.name, t)); if (l) return `place:${l.name}`; const i = b.items.find((x) => same(x.name, t)); return i ? `thing:${i.name}` : '';
  }

  // Long lists show the newest first, a stretch at a time.
  const some = (list, n = 60) => list.slice(-n * more), rest = (list, n = 60) => (list.length > n * more ? [btn(`Show ${Math.min(n, list.length - n * more)} earlier ones`, () => { more += 1; draw(); }, 'nb-more')] : []);
  const VIEWS = {
    summary() {
      const g = getGame(), s = g.state, b = book(), out = [];
      const now = el('div', 'nb-now'); now.append(el('p', '', s.node), el('p', 'dim', s.goal ? `Goal: ${s.goal}` : '')); if (g.life) now.append(el('p', 'dim', `Respawns left: ${g.life.left}. Last checkpoint: ${g.life.at.name}.`)); out.push(h('Where you are'), now);
      if (g.ills?.length) { const w = el('div', 'nb-now'); g.ills.forEach((x) => w.append(el('p', '', x.name), el('p', 'dim', x.does || ''))); out.push(h('What is wrong with you'), w); }
      out.push(h('What you know so far'), s.known ? el('p', 'nb-known', s.known) : empty('Nothing is certain yet. This fills in as you explore.'));
      const ch = (g.chapters || []).filter((c) => !c.level); if (ch.length) { const d = el('details', 'nb-story'); d.append(el('summary', '', `The story so far, in ${ch.length} ${ch.length === 1 ? 'chapter' : 'chapters'}`)); ch.forEach((c) => { const p = el('p', '', c.story); d.append(btn(`Turns ${c.from} to ${c.to}`, () => turnTo(c.from), 'cite'), p); }); out.push(d); }
      if (s.open?.length) { const u = el('div', 'nb-open'); s.open.forEach((x) => u.append(btn(x, () => ask(`What do I have so far on this: ${x}`)))); out.push(h('Still unanswered'), u); }
      if (b.log.length) { const l = el('div', 'nb-list'); [...b.log].slice(-7).reverse().forEach((x) => l.append(entry(x))); out.push(h('Latest'), l); }
      const n = el('textarea'); n.value = b.notes; n.placeholder = 'Theories, names, codes. Anything you want to keep.'; n.setAttribute('aria-label', 'Your own notes'); n.maxLength = 6000; n.oninput = () => { b.notes = n.value; clearTimeout(n.t); n.t = setTimeout(save, 500); }; out.push(h('Your own notes'), n); return out;
    },
    clues() {
      const g = getGame(); if (!g.evidence.length) return [empty('No clues yet. Important discoveries are pinned here, with string between the ones that connect.')];
      const wrap = el('div', 'nb-board'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); wrap.append(svg);
      some(g.evidence, 40).forEach((e, i) => { const c = btn('', () => { picks = picks.includes(e.id) ? picks.filter((x) => x !== e.id) : [...picks, e.id].slice(-2); draw(); }, 'nb-card'); c.dataset.id = e.id; c.style.setProperty('--r', `${((i * 37) % 5 - 2) * 0.45}deg`); c.setAttribute('aria-pressed', picks.includes(e.id)); c.append(el('b', '', e.title), el('span', '', e.detail), el('small', '', where(e))); wrap.append(c); });
      const bar = el('div', 'nb-bar'), T = (id) => g.evidence.find((x) => x.id === id)?.title;
      if (picks.length === 2) bar.append(btn('Cross-reference these two', () => { const [a, b] = picks.map(T); picks = []; act(`cross-reference "${a}" with "${b}"`); }, 'main'), btn('Ask how they connect', () => ask(`How might "${T(picks[0])}" and "${T(picks[1])}" be connected?`)));
      else if (picks.length === 1) bar.append(el('span', '', 'Pick a second clue to cross-reference them.'), btn('Ask about this clue', () => ask(`What does "${T(picks[0])}" tell me?`))); else bar.append(el('span', '', 'Pick one clue to ask about it, or two to cross-reference them.'));
      requestAnimationFrame(() => string(wrap, svg)); return [...rest(g.evidence, 40), wrap, bar];
    },
    places() {
      const every = getGame().atlas || [], all = some(every, 48).reverse(); if (!all.length) return [empty('Every place you see through a camera or a robot is kept here, so you can go back.')];
      const out = []; for (const a of [...new Set(all.map((p) => area(p.node)))]) { const w = el('div', 'nb-grid'); all.filter((p) => area(p.node) === a).forEach((p) => w.append(placeCard(p))); out.push(h(a), w); } return [...out, ...rest(every, 48)];
    },
    people() {
      const every = book().people, all = some(every).reverse(); if (!all.length) return [empty('Everyone you talk to is kept here, with what they said.')];
      return [...all.map((p) => { const c = el('article', 'nb-person'), top = el('div'); top.append(el('b', '', p.name), el('span', 'dim', [p.role, p.mood].filter(Boolean).join(', '))); c.append(top); if (p.about) c.append(el('p', '', p.about)); const last = p.lines.filter((l) => !l.me).slice(-1)[0], on = same(openPerson, p.name);
        if (on && p.lines.length) { const t = el('div', 'nb-talk'); p.lines.forEach((l) => { const q = el('p', l.me ? 'me' : ''); q.append(el('b', '', l.me ? 'You' : p.name), ` ${l.text}`); t.append(q); }); c.append(t); } else if (last) c.append(el('p', 'nb-quote', `“${last.text}”`));
        const r = el('div', 'nb-row'); if (p.lines.length) r.append(btn(on ? 'Close the conversation' : `Read the conversation (${p.lines.length})`, () => { openPerson = on ? '' : p.name; draw(); })); r.append(btn('Contact them', () => act(`talk to ${p.name}`)), btn('Ask about them', () => ask(`What do I know about ${p.name}, and can I trust them?`))); c.append(r); return c; }), ...rest(every)];
    },
    bag(only) { // what the player carries, apart from what they know
      const g = getGame(), all = book().items, won = (g.powers || []).filter((p) => !p.gone).reverse(), out = [], has = (k) => !only || only === k;
      const card = (o, cls, tag, lines, act2) => { const c = el('article', `nb-person ${cls}`), top = el('div'); top.append(el('b', '', o.name), el('span', 'dim', tag)); c.append(top, ...lines.filter(([, t]) => t).map(([k, t]) => el('p', k, t))); if (act2.length) { const w = el('div', 'nb-row'); w.append(...act2.map(([t, f]) => btn(t, f))); c.append(w); } return c; };
      if (has('cell') && g.life && (g.life.cells || !only || only === 'cell')) { const l = g.life; out.push(h('Life cells'), card({ name: `${'◆'.repeat(l.left) || 'No'} ${l.left === 1 ? 'respawn' : 'respawns'} left` }, 'nb-gain', `${l.cells} life ${l.cells === 1 ? 'cell' : 'cells'} found`, [['', `Last checkpoint: ${l.at.name}.`], ['dim', 'Life cells are hidden all over, on Earth and off it. Each one holds one more return.']], [])); }
      if (has('tech') && won.length) out.push(h('What you have gained'), ...won.map((p) => card(p, 'nb-gain', [p.kind, p.from].filter(Boolean).join(', '), [['', p.does], ['dim', p.limit]], [['Use it here', () => act(`use ${p.name}`)]])));
      for (const [k, t] of KINDS) { const every = all.filter((i) => kindOf(i) === k && !i.gone); if (!has(k) || !every.length) continue; out.push(h(k === 'tech' ? 'Technologies you carry' : t), ...some(every).reverse().map((i) => card(i, '', where(i), [['nb-quote', i.text], ['', i.about], ['', i.does], ['dim', i.limit]], [['Examine it', () => act(`examine the ${i.name}`)], ['Use it here', () => act(`use the ${i.name}`)]])), ...rest(every)); }
      const lost = all.filter((i) => i.gone && (!only || kindOf(i) === only)); if (lost.length) { const d = el('details', 'nb-story'); d.append(el('summary', '', `Used, given away or lost (${lost.length})`)); lost.slice(-80).reverse().forEach((i) => d.append(el('p', '', `${i.name}: ${i.gone}`))); out.push(d); }
      return out.length ? out : [empty('Nothing here yet. Whatever you find, take, are given or work out is kept here: passwords, papers, devices, keys, and things nobody can explain.')];
    },
    files() {
      const every = book().files, all = some(every).reverse(); if (!all.length) return [empty('Every document, drawing, scan and screen you open is kept here.')];
      const l = el('div', 'nb-list'); all.forEach((f) => { const b = btn('', () => go(`file:${f.id}`)); b.append(el('b', '', f.title), el('span', 'dim', [f.kind, f.data.ref, f.data.date].filter(Boolean).join(', ')), el('small', '', where(f))); l.append(b); }); return [l, ...rest(every)];
    },
    time() {
      const every = book().log, all = some(every, 120); if (!all.length) return [empty('Everything you do is kept here in order.')]; const out = rest(every, 120); let node = null, l = null;
      for (const x of all) { if (x.node !== node) { node = x.node; l = el('div', 'nb-list line'); out.push(h(node || 'Just now'), l); } l.append(entry(x)); } return out;
    },
    record() { // the whole game, word for word, ten turns to a page
      const all = shelf(getGame()).turns; if (!all.length) return [empty('Everything typed and everything on the screen is kept here, from the first turn to the last.')];
      const last = Math.floor((all.length - 1) / PAGE), p = page < 0 ? last : Math.min(page, last), go2 = (n) => { page = n; draw(); body.scrollTop = 0; }, bar = () => { const r = el('div', 'nb-row nb-pages'); const add = (t, n, off) => { const b = btn(t, () => go2(n)); b.disabled = off; r.append(b); }; add('First', 0, p === 0); add('Earlier', p - 1, p === 0); r.append(el('span', 'dim', `Turns ${p * PAGE + 1} to ${Math.min(all.length, (p + 1) * PAGE)} of ${all.length}`)); add('Later', p + 1, p === last); add('Latest', last, p === last); return r; };
      return [bar(), ...all.slice(p * PAGE, (p + 1) * PAGE).map((t) => { const a = el('article', 'nb-turn'); a.dataset.n = t.n; a.append(el('small', '', `${t.n}. ${t.node}`), el('p', 'nb-q', `> ${t.you}`), ...told(t)); return a; }), bar()];
    },
    ask() { return []; },
  };
  const VERB = { file: 'Opened', place: 'Saw', person: 'Met', clue: 'Clue', thing: 'Got', gain: 'Gained', death: 'Died', kill: 'Killed', ill: 'Afflicted by', cured: 'Free of', goal: 'New goal', clearance: '' };
  function entry(x) { const b = btn('', () => x.ref && go(x.ref)); b.disabled = !x.ref; b.append(el('small', '', clock(x.at)), el('span', '', `${VERB[x.kind] ? `${VERB[x.kind]}: ` : ''}${x.text}`)); return b; }
  function told(t) { // one turn of the transcript, with everything in it that can be opened again
    const log = getGame().log, i = (t.n - 1) * 2, out = []; if (!log[i + 1]) return [el('pre', '', t.shown)]; let text = [];
    const flush = () => { const s = text.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\s+$/g, ''); if (s) out.push(el('pre', '', s)); text = []; };
    for (const x of read(log[i + 1].content, t.chat || '', watched(log[i].content)).rows) {
      const o = x.open, fn = o && opener(o); if (!fn) { text.push(x.text); continue; } flush();
      if (o.to) { out.push(btn(x.text.trim().replace(/^\[|\]$/g, ''), fn, 'nb-link')); continue; }
      const b = btn('', fn, `card ${o.kind === 'document' ? 'doc' : o.kind === 'drawing' ? 'plan' : 'feed'}`), pic = el('span', 'card-pic'), tx = el('span', 'card-tx'), th = o.kind === 'camera' && (getGame().atlas || []).find((p) => same(p.name, o.title))?.thumb; pic.setAttribute('aria-hidden', 'true');
      if (th) { const m = el('img'); m.alt = ''; m.src = th; pic.append(m); } else if (o.kind === 'document') { const p = el('span', 'card-page'); p.append(el('b', '', o.title), el('span', '', String(o.data.body || '').replace(/[█\s]+/g, ' ').slice(0, 260))); pic.append(p); } else if (o.kind === 'drawing') { try { pic.append(sketch(o.data)); } catch { /* the name is enough */ } }
      tx.append(el('b', '', o.title), el('span', 'card-kind', o.kind === 'document' ? `Document${o.about ? `, ${o.about}` : ''}` : o.about || (o.kind === 'drawing' ? 'Drawing' : 'Picture'))); b.append(pic, tx); out.push(b);
    }
    if (t.after) text.push(t.after); flush(); return out;
  }
  function opener(o) {
    const g = getGame(), b = book();
    if (o.to === 'clue') return g.evidence.some((e) => e.id === o.id) && (() => go(`clue:${o.id}`)); if (o.to === 'person') return b.people.some((p) => same(p.name, o.id)) && (() => go(`person:${b.people.find((p) => same(p.name, o.id)).name}`)); if (o.to === 'thing') return b.items.some((i) => same(i.name, o.id)) && (() => go(`thing:${o.id}`));
    if (o.kind !== 'camera') return () => { openData(o.kind, o.data, o.title); close(); };
    let d = o.data; if (!d) { const p = (g.atlas || []).find((x) => same(x.name, o.place)); if (!p) return null; try { const { add, ...up } = o.up; d = { ...JSON.parse(p.feed), ...up }; if (Array.isArray(add)) d.things = join(d.things, add); } catch { return null; } }
    return () => { openData('camera', { ...d, recorded: true }, o.title); close(); };
  }
  function placeCard(p) {
    const c = el('article', 'nb-place'); if (p.thumb) { const i = el('img'); i.src = p.thumb; i.alt = ''; i.onclick = () => look(p); c.append(i); } else c.append(el('div', 'nb-noimg', 'no still kept'));
    c.append(el('b', '', p.name), el('small', '', where(p))); if (p.caption) c.append(el('p', '', p.caption)); const r = el('div', 'nb-row'); r.append(btn('Go back there', () => act(`go back to ${p.name}`)), btn('See the recording', () => look(p))); c.append(r); return c;
  }
  function string(wrap, svg) { // red string between linked clues
    const box = wrap.getBoundingClientRect(), at = {}; wrap.querySelectorAll('.nb-card').forEach((c) => { const r = c.getBoundingClientRect(); at[c.dataset.id] = [r.left - box.left + r.width / 2, r.top - box.top + 9]; }); svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`); svg.replaceChildren();
    const done = new Set(); for (const e of getGame().evidence) for (const l of e.links || []) { const k = [e.id, l].sort().join('|'); if (!at[l] || !at[e.id] || done.has(k)) continue; done.add(k); const [a, b] = [at[e.id], at[l]], p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', `M${a[0]} ${a[1]}Q${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2 + 26} ${b[0]} ${b[1]}`); if (picks.includes(e.id) || picks.includes(l)) p.setAttribute('class', 'on'); svg.append(p); }
  }
  function turnTo(n) { tab = 'record'; page = Math.floor((n - 1) / PAGE); find.value = ''; drawn = ''; draw(); body.querySelector(`[data-n="${n}"]`)?.scrollIntoView(); }
  function search(q) {
    const g = getGame(), b = book(), t = q.toLowerCase(), hit = (...x) => x.some((y) => String(y || '').toLowerCase().includes(t)), l = el('div', 'nb-list'), add = (kind, name, sub, ref) => { const r = btn('', () => go(ref)); r.append(el('b', '', name), el('span', 'dim', kind), el('small', '', cut(sub, 110))); l.append(r); };
    g.evidence.forEach((e) => hit(e.title, e.detail) && add('clue', e.title, e.detail, `clue:${e.id}`)); (g.atlas || []).forEach((p) => hit(p.name, p.node, p.caption) && add('place', p.name, p.caption || p.node, `place:${p.name}`)); b.people.forEach((p) => hit(p.name, p.role, p.about, ...p.lines.map((x) => x.text)) && add('person', p.name, p.role, `person:${p.name}`)); b.items.forEach((i) => hit(i.name, i.about) && add('thing', i.name, i.about, `thing:${i.name}`)); b.files.forEach((f) => hit(f.title, f.data.body, f.data.caption, f.data.ref) && add(f.kind, f.title, f.data.caption || f.data.date, `file:${f.id}`));
    const lines = grep(g, [[q, 1]], { shown: true, limit: 20, chars: 30000 }), r = el('div', 'nb-list'); lines.forEach((p) => { const w = q.toLowerCase().split(/\s+/).filter((x) => x.length > 2), low = p.text.toLowerCase(), i = Math.max(0, Math.min(...w.map((x) => low.indexOf(x)).filter((x) => x >= 0).concat(p.text.length)) - 60), b2 = btn('', () => turnTo(p.n)); b2.append(el('b', '', `Turn ${p.n}`), el('span', 'dim', p.node), el('small', '', p.text.slice(i === p.text.length - 60 ? 0 : i).replace(/\s+/g, ' ').slice(0, 190))); r.append(b2); });
    return l.childElementCount || lines.length ? [...(l.childElementCount ? [l] : []), ...(lines.length ? [h('In the transcript'), r] : [])] : [empty(`Nothing you have found mentions “${q}”.`)];
  }
  function draw() {
    const inBag = bagged(tab), held = book().items.filter((i) => !i.gone); $('h2').textContent = inBag ? 'Possessions' : 'Notebook'; root.setAttribute('aria-label', inBag ? 'Possessions' : 'Notebook');
    const n = { clues: getGame().evidence.length, places: (getGame().atlas || []).length, people: book().people.length, files: book().files.length };
    for (const [k] of KINDS) n[`bag:${k}`] = held.filter((i) => kindOf(i) === k).length; n['bag:tech'] += (getGame().powers || []).filter((p) => !p.gone).length;
    nav.replaceChildren(...(inBag ? [...BAG.filter(([k]) => k === 'bag' || k === 'bag:cell' || k === tab || n[k]), ['ask', 'Ask']] : TABS).map(([k, t]) => { const b = btn(t, () => { find.value = ''; show(k); }, k === 'ask' ? 'only-small' : ''); if (n[k]) b.append(el('i', '', n[k])); b.setAttribute('aria-current', !find.value && k === tab); return b; }));
    root.dataset.tab = tab.replace(':', '-'); const q = find.value.trim(), top = body.scrollTop; body.replaceChildren(...(q ? search(q) : inBag ? VIEWS.bag(tab.slice(4)) : VIEWS[tab]())); body.scrollTop = drawn === tab ? top : 0; drawn = tab;
  }
  function show(k) { if (k !== tab) { more = 1; page = -1; } tab = k; find.value = ''; draw(); }

  /* its own conversation */
  function answer(node, text) {
    node.replaceChildren(); for (const line of text.split('\n').map((x) => x.trim()).filter(Boolean)) {
      const m = /^TRY:\s*(.+)$/.exec(line); if (m) { node.append(btn(m[1].replace(/\[\[|\]\]|^["“]|["”]$/g, ''), () => act(m[1].replace(/\[\[|\]\]|^["“]|["”]$/g, '')), 'try')); continue; }
      const p = el('p'); line.replace(/^[-*]\s+/, '• ').replace(/\*\*/g, '').split(/(\[\[[^\]]+\]\])/).forEach((x) => { const r = /^\[\[([^\]]+)\]\]$/.exec(x); if (!r) return p.append(x); const ref = resolve(r[1]); p.append(ref ? btn(r[1], () => go(ref), 'cite') : r[1]); }); node.append(p);
    }
  }
  function drawThread() {
    const list = book().asks; thread.replaceChildren(...(list.length ? list.flatMap((a) => { const n = el('div', 'nb-a'); answer(n, a.a); return [el('p', 'nb-q', a.q), n]; }) : [el('p', 'dim', 'Ask anything about what you have found. It knows only what is in this notebook, and asking takes no time in the story.')]));
    if (!list.length) { const w = el('div', 'nb-row'); ASKS.forEach((q) => w.append(btn(q, () => ask(q)))); thread.append(w); } thread.scrollTop = thread.scrollHeight;
  }
  async function ask(q) {
    q = q.trim(); if (!q || asking) return; asking = true; const g = getGame(); if (getComputedStyle($('.nb-ask')).display === 'none') show('ask'); if (!book().asks.length) thread.replaceChildren(); input.value = '';
    const n = el('div', 'nb-a'), w = el('p', 'dim', 'Going through your notes...'); n.append(w); thread.append(el('p', 'nb-q', q), n); thread.scrollTop = thread.scrollHeight; let all = '';
    try { await askAI(askBrief(g, q), (d) => { all += d; answer(n, all); thread.scrollTop = thread.scrollHeight; }); if (!all.trim()) throw new Error('empty'); if (g === getGame()) { book().asks.push({ q, a: cut(all, 4000), turn: g.turn }); if (book().asks.length > 40) book().asks.shift(); save(); } } catch (e) { console.warn('notebook', e); n.replaceChildren(el('p', 'dim', e?.code === 'rate_limited' ? 'Claude is limiting requests for now. Try again in a minute.' : 'No answer came back. Try asking again.')); input.value ||= q; }
    asking = false;
  }
  form.onsubmit = (e) => { e.preventDefault(); ask(input.value); }; find.oninput = draw; $('.nb-close').onclick = () => close(); addEventListener('resize', () => { if (!root.hidden && tab === 'clues') draw(); });
  function open(k, turn) { if (!getGame()) return; if (!k && bagged(tab)) k = 'summary'; root.hidden = false; book().fresh = 0; more = 1; page = turn ? Math.floor((turn - 1) / PAGE) : -1; if (k) tab = k; find.value = ''; drawn = ''; draw(); drawThread(); $('.nb-close').focus(); onClose(true); }
  function close() { if (root.hidden) return; root.hidden = true; onClose(false); }
  return { open, close, ask, get bag() { return !root.hidden && bagged(tab); }, reset() { more = 1; page = -1; picks = []; openPerson = ''; tab = 'summary'; root.hidden = true; } };
}
