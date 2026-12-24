import { aloft } from './air.js';
import { mode, rush, near, heading, cruise, restart, underWay, called, lift, distance, SAID } from './drive.js';
import { newGame, composeTurn, composeBrief, planDue, bootText, remember, recall, newLife, die, MOST, engage, exchange, disengage, invent } from './director.js';
import { Parser, clip as str } from './protocol.js';
import { SceneGL, GL_SCENES, photograph } from './scenes.js';
import { pointed, outline, FAR } from './stage.js';
import { settled, prose, proofBrief, readProof } from './proof.js';
import { Signal } from './signal.js';
import { join } from './body.js';
import { bare, commissions, drawBrief, readDraw, wordsDone } from './artist.js';
import { drawVector, VECTOR_SCENES } from './vectors.js';
import { startAudio, setMuted, play, setPlace, speak, silence, motor, notes, utter } from './audio.js';
import { createNotebook, blankBook, keepFile, meet, said, holdItem, gain, afflict, record, settle } from './notebook.js';
import { createBrain } from './brain.js';
import { found, chapterDue, chapterBrief, addChapter, transcript } from './archive.js';
import { openSaves, toFile, fromFile, fileName } from './saves.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const brain = createBrain();
let game = null, busy = false, turning = false, token = 0;
const saves = await openSaves(); // every game, every turn, kept apart
const save = () => { if (game && !turning) saves.save(game); };

/* ---------- printer: a queue of characters and directives ---------- */
const out = $('out'), term = $('term');
const queue = []; let cur = null, curVoice = 'sys', hold = 0, credit = 0, last = 0, instant = false, hurry = false, idle = [], tickN = 0;
const pinned = () => term.scrollHeight - term.scrollTop - term.clientHeight < 140;
const toEnd = () => { term.scrollTop = term.scrollHeight; }; addEventListener('resize', toEnd);

function emit(item) { queue.push('text' in item ? { ...item, i: 0 } : item); }
function newLine(voice) { cur = el('div', `ln ${voice}`); curVoice = voice; out.append(cur); while (out.childElementCount > 900) out.firstElementChild.remove(); }
function endLine() {
  if (!cur) newLine('sys');
  const s = cur.textContent;
  if (s.startsWith('OUT OF FICTION')) cur.className = 'ln ooc';
  if (curVoice === 'entity' && !instant && s) { decode(cur, s); const p = game.book?.people.find((x) => same(x.name, lastMsg?.who)); utter(p?.voice, lastMsg?.who, s); voiceOver(s); }
  if (curVoice === 'human' && !instant) play('message');
  if (curVoice === 'alarm' && !instant) play('tick');
  cur = null;
}
// Chat. A message is one block under its sender's name. If a reply arrives broken
// over several lines, the pieces are joined, and the voice reads whole messages.
let lastMsg = null, speech = '', speechT = 0;
function voiceOver(s) { speech += `${s} `; clearTimeout(speechT); const go = () => { if (queue.some((q) => q.voice === 'entity') || (cur && curVoice === 'entity')) { speechT = setTimeout(go, 300); return; } speak(speech.trim(), game.chat?.name); speech = ''; }; speechT = setTimeout(go, 1500); }
function hush() { clearTimeout(speechT); speech = ''; silence(); }
const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
function splitName(text) { // some messages still start with "NAME:"
  const m = /^([A-Z][\w.'’-]*(?: [A-Z0-9][\w.'’-]*){0,3})\s*:\s+(.+)$/.exec(text);
  return m && (m[1] === m[1].toUpperCase() || same(m[1], game.chat?.name)) ? [m[1], m[2]] : ['', text];
}
function setChat(o) {
  lastMsg = null;
  if (o.end || !o.name) { if (game.chat) out.append(el('div', 'ln chat-line', `Chat with ${game.chat.name} ended.`)); game.chat = null; }
  else { const c = { name: str(o.name, 40), role: str(o.role, 60) }; if (keeping) meet(game, o, when()); if (!same(c.name, game.chat?.name)) { out.append(el('div', 'ln chat-line', `Chat opened: ${c.name}${c.role ? `, ${c.role}` : ''}`)); if (!instant) play('message'); } game.chat = c; }
  renderState();
}
// However strange a being is, its lines read like sentences: a capital to start each one.
const sentences = (s, on) => s.replace(/\bi\b(?=['’ ,.!?;:]|$)(?!\.[a-z])/g, 'I').replace(on ? /([.!?]["”’)\]]*\s+["“‘([]*)([a-zà-ÿ])/g : /(^["“‘([]*|[.!?]["”’)\]]*\s+["“‘([]*)([a-zà-ÿ])/g, (m, a, b, i, all) => (/\.\.["”’)\]]*\s/.test(all.slice(Math.max(0, i - 1), i + a.length)) ? m : a + b.toUpperCase()));
function say(q) {
  let [name, text] = splitName(q.text); text = text.replace(/^\([^)]{1,60}\)\s*(?=\S)/, '');
  const who = name || lastMsg?.who || game.chat?.name || (q.voice === 'entity' ? 'Translator' : 'Unknown user');
  if (!game.chat) setChat({ name: who });
  const run = lastMsg && same(lastMsg.who, who) && lastMsg.voice === q.voice;
  if (q.voice === 'entity') text = sentences(text, run && !/[.!?…"”')\]]$/.test(lastMsg.text));
  let { box, p } = run ? lastMsg : {};
  if (!run) { box = el('div', `msg ${q.voice}`); box.append(el('b', '', who)); out.append(box); }
  if (run && !/[.!?…"”')\]]$/.test(lastMsg.text)) p.append(' '); else { p = el('p'); box.append(p); }
  if (keeping) said(game, who, text); if (q.voice === 'entity' && game.chat && same(game.chat.name, who)) { game.chat.being = true; renderTalk(); }
  cur = el('span'); curVoice = q.voice; p.append(cur); lastMsg = { who, voice: q.voice, text, box, p };
  queue.unshift({ type: 'text', text, i: 0 }, { type: 'newline' });
}
function decode(node, s) {
  if (calm) return; const G = '⌇⟊⏃⟒⌰⍜⎅⋔⟟☊⎍⏁⋏⍀⊑⌖'; const t0 = performance.now(), ms = 500 + s.length * 22;
  const f = (t) => { const k = (t - t0) / ms * s.length; if (k >= s.length || !node.isConnected) { node.textContent = s; return; } node.textContent = [...s].map((c, i) => (i < k || c === ' ' ? c : G[(i * 7 + Math.floor(t / 55)) % G.length])).join(''); requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
function pump(now) {
  const dt = Math.min(1500, now - last); last = now;
  if (hurry) hold = 0;
  if (queue.length && (now >= hold || instant)) {
    const stick = pinned(); const waiting = queue.reduce((n, q) => n + (q.text ? q.text.length - q.i : 0), 0);
    credit += dt * (0.17 + waiting / 2600) * (hurry ? 12 : 1);
    while (queue.length) {
      const q = queue[0];
      if (q.type === 'text') {
        if (!cur) newLine('sys');
        const n = instant ? q.text.length : Math.floor(credit); if (n < 1) break;
        const piece = q.text.slice(q.i, q.i + n); cur.append(piece); q.i += piece.length; credit -= piece.length;
        if (!instant && ++tickN % 4 === 0) play('tick'); if (q.i < q.text.length) break; queue.shift();
      } else { queue.shift(); if (q.type === 'msg') { say(q); continue; } if (q.type === 'line') { lastMsg = null; newLine(q.voice); } else if (q.type === 'newline') endLine(); else run(q.name, q.value); if (performance.now() < hold && !instant) break; }
    }
    if (!queue.length) credit = 0; if (stick) toEnd();
  }
  if (!queue.length) hurry = false;
  if (!queue.length && idle.length && (now >= hold || instant)) { const w = idle; idle = []; w.forEach((r) => r()); }
  requestAnimationFrame(pump);
}
const drained = () => new Promise((r) => idle.push(r));
const print = (text) => { const p = new Parser(emit); p.push(text.endsWith('\n') ? text : text + '\n'); p.end(); };

/* ---------- directives ---------- */
const known = (s) => GL_SCENES.has(s) || VECTOR_SCENES.has(s); let entry = -1, spoken = '';
function run(name, v) {
  const o = v && typeof v === 'object' ? v : {};
  switch (name) {
    case 'state': return setState(o);
    case 'chat': return setChat(o);
    case 'feed': if (!known(o.scene)) o.scene = 'build'; if (bare(o)) o.pending = true; if (known(o.scene)) openTab({ kind: 'feed', data: o, title: str(o.title || o.cam || o.scene, 60) }); return;
    case 'update': if (o.photo) return reprint(o); return updateFeed(o);
    case 'entry': entry = Number(v); return; // which stored reply is being put back on the screen
    case 'doc': return openTab({ kind: 'doc', data: o, title: str(o.title || 'Document', 60) });
    case 'figure': return openTab({ kind: 'figure', data: o, title: str(o.title || 'Figure', 60) });
    case 'evidence': return addEvidence(o);
    case 'lore': if (keeping) invent(game, o); return; // the writer's own record, never shown
    case 'person': if (keeping && o.name) meet(game, o, when()); renderTalk(); return;
    case 'item': if (o.name) { if (keeping) holdItem(game, o, when()); if (!instant && !o.gone) play('metal'); out.append(noteLine(o.gone ? `- ${str(o.name, 50)}: ${typeof o.gone === 'string' ? str(o.gone, 80) : 'gone'}` : `+ you now have: ${str(o.name, 50)}${o.text ? ` (${str(o.text, 60)})` : ''}`, 'bag')); renderTalk(); badge(); } return;
    case 'checkpoint': if (!keeping || !o.name) return; life().at = { name: str(o.name, 60), node: str(o.node || game.state.node, 60) }; out.append(noteLine(`+ checkpoint: ${str(o.name, 60)}`, 'summary')); renderLife(); return;
    case 'lifecell': { if (!keeping) return; const l = life(); if (l.left < MOST) l.left += 1; l.cells += 1; if (!instant) play('tone'); out.append(noteLine(`+ life cell: you now have ${l.left} respawns`, 'bag:cell')); record(game, 'thing', 'Life cell', '', when()); renderLife(); return; }
    case 'gain': if (o.name) { if (keeping) gain(game, o, when()); if (!instant && !o.gone) play('contact'); out.append(noteLine(o.gone ? `- ${str(o.name, 60)}: no longer works` : `+ you have gained: ${str(o.name, 60)}`, 'bag')); badge(); } return;
    case 'death': return died(o);
    case 'battle': return fought(o);
    case 'affliction': if (!o.name) return; if (keeping) { afflict(game, o, when()); renderHud(true); } out.append(noteLine(o.gone ? `- you are free of: ${str(o.name, 50)}` : `! something is wrong with you: ${str(o.name, 50)}`, 'summary')); if (!instant && !o.gone) { glitch(0.8); play('whisper'); } return;
    case 'hud': if (!keeping) return; { const x = (game.ills || []).filter((i) => i.kind === 'sight').pop(); if (x) { x.marks = (Array.isArray(o.marks) ? o.marks : []).map((m) => (typeof m === 'string' ? { text: m } : m || {})).filter((m) => m.text).slice(0, 6).map((m) => ({ text: str(m.text, 60), x: Number.isFinite(+m.x) ? clamp(+m.x, 0, 1) : Math.random(), y: Number.isFinite(+m.y) ? clamp(+m.y, 0, 1) : Math.random() })); renderHud(true); } } return;
    case 'killed': if (!o.who) return; if (keeping) { const d = { who: str(o.who, 60), kind: str(o.kind || 'being', 20), how: str(o.how, 240), seen: str(o.seen, 200), turn: game.turn, node: game.state.node }; (game.deeds ??= []).push(d); const p = game.book?.people.find((x) => same(x.name, d.who)); if (p) p.mood = 'dead'; if (game.chat && same(game.chat.name, d.who)) game.chat = null; record(game, 'kill', d.who, p ? `person:${p.name}` : '', when()); renderTalk(); } out.append(el('div', 'ln alarm', `You killed ${str(o.who, 60)}.`)); return;
    case 'tones': if (!instant) hold = Math.max(hold, performance.now() + 1000 * notes(o.notes, str(o.voice, 12))); return;
    case 'event': return void (nextEvents.push(o));
    case 'pause': if (!instant) hold = performance.now() + clamp(parseFloat(v) || 600, 100, 3000); return;
    case 'glitch': return glitch(clamp(parseFloat(v) || 0.5, 0, 1));
    case 'sound': if (!instant) play(str(v, 20).trim()); return;
    case 'turn': if (rebuilt) game.turn = Number(v) || game.turn; return;
    case 'watching': claimed = false; if (v) cam = [...tabs].reverse().find((x) => x.kind === 'feed' && x.title === v) || cam; return; // an old turn, as it was
    case 'clear': out.replaceChildren(); return;
    case 'ending': return ending(o);
  }
}
function glitch(g) { if (instant || calm) return; const a = $('app'); a.style.setProperty('--g', g); a.classList.remove('glitch'); void a.offsetWidth; a.classList.add('glitch'); play('static'); setTimeout(() => a.classList.remove('glitch'), 420); }

function setState(o) {
  const s = game.state, was = { ...s };
  for (const [k, hi] of [['clearance', 9], ['trace', 100], ['act', 5]]) if (Number.isFinite(+o[k]) && o[k] !== null) s[k] = clamp(Math.round(+o[k]), k === 'act' ? 1 : 0, hi);
  if (o.prompt) s.prompt = str(o.prompt, 48); if (o.node) s.node = str(o.node, 60); if (o.notes) s.notes = str(o.notes, 1400); if (Number.isFinite(parseInt(o.keys, 10))) s.keys = clamp(parseInt(o.keys, 10), 0, 2); if ('place' in o || (o.node && s.node !== was.node)) s.place = str(o.place || '', 900); if (o.goal) s.goal = str(o.goal, 240); if (o.known) s.known = str(Array.isArray(o.known) ? o.known.join(' ') : o.known, 900); if (Array.isArray(o.open)) s.open = o.open.map((x) => str(x, 240).trim()).filter(Boolean).slice(0, 5); if (Array.isArray(o.next)) s.next = o.next.map((x) => str(x, 240).trim()).filter(Boolean).slice(0, 3);
  if (!instant && s.clearance > was.clearance) play('contact'); if (!instant && s.trace >= 70 && was.trace < 70) play('alarm');
  if (game.cheat && !instant) s.trace = 0; else if (game.hinting && !instant) s.trace = Math.min(s.trace, was.trace);
  if (keeping) { flushPlaces(); if (s.goal && s.goal !== was.goal) record(game, 'goal', s.goal, '', when()); if (s.clearance > was.clearance) record(game, 'clearance', `Clearance raised to ${s.clearance}`, '', when()); settle(game); }
  renderState(); badge();
}
// Where you are. Every step of the path but the last is a way back.
function crumbs(node) {
  const w = $('node'), off = busy || !!game.over || !!game.life?.down, key = `${node}|${off}`; if (w.dataset.key === key) return; w.dataset.key = key; w.title = node; const parts = String(node || '').split(/\s+\/\s+/).filter(Boolean);
  w.replaceChildren(...parts.flatMap((p, i) => { if (i === parts.length - 1) { const s = el('span', 'here', p); s.setAttribute('aria-current', 'location'); return [s]; } const b = el('button', '', p); b.type = 'button'; b.title = `Go back to ${p}`; b.disabled = off; b.onclick = () => submit(`go back to ${p}`); return [b, el('i', '', '/')]; }));
}
function renderState() {
  const s = game.state; crumbs(s.node); $('prompt').textContent = game.chat ? `to ${game.chat.name}>` : s.prompt; $('goal').hidden = !s.goal; $('goal-text').textContent = s.goal || ''; renderNext(); renderTalk();
  $('clearance').hidden = !s.clearance; $('clearance').textContent = `clearance ${s.clearance}`;
  $('trace').hidden = !s.trace; $('trace').querySelector('b').style.width = `${s.trace}%`; $('trace').classList.toggle('hot', s.trace >= 70); $('trace').title = `trace ${s.trace}%`; renderLife(); renderFight(); renderHud(); $('btn-cheat').hidden = !game.cheat; $('g-cheat').textContent = game.cheat ? 'Turn cheat mode off' : 'Cheat mode';
}

// Suggestions. The player can always type something else.
function renderNext() {
// Games saved before 1.7.0 kept only the first 60 characters of a suggestion; the story itself still has all of it.
const entire = (x) => { if (x.length !== 60) return x; const said = String(game.log.findLast?.((m) => m.role === 'assistant')?.content || ''), i = said.indexOf(JSON.stringify(x).slice(0, -1)); try { return i < 0 ? x : JSON.parse(said.slice(i).match(/^"(?:[^"\\]|\\.)*"/)[0]); } catch { return x; } };
  if (game) crumbs(game.state.node);
  const list = [...(game.state.next || [])], w = $('next'); w.hidden = busy || game.over || !!game.life?.down || !list.length;
  w.replaceChildren(...list.map(entire).map((x) => { const b = el('button', '', x); b.type = 'button'; b.onclick = () => submit(x); return b; }));
}
$('dock').addEventListener('click', (e) => { const c = e.target.closest('button')?.dataset.cmd; if (c) submit(c); });

/* ---------- timed events ---------- */
let nextEvents = [], timers = [];
function armEvents() {
  const mine = nextEvents.slice(0, 3); nextEvents = [];
  for (const e of mine) timers.push(setTimeout(() => fire(e), clamp(+e.after || 30, 8, 120) * 1000));
}
function disarm() { timers.forEach(clearTimeout); timers = []; }
function fire(e) {
  if (busy) return;
  if (document.hidden) { timers.push(setTimeout(() => fire(e), 1500)); return; } // wait until someone is watching
  const lines = (Array.isArray(e.lines) ? e.lines : [e.lines]).filter(Boolean).map((x) => str(x, 400)).filter((x) => /^!! /.test(x) || (game.chat && /^(>>|<<) /.test(x) && (!splitName(x.slice(3))[0] || same(splitName(x.slice(3))[0], game.chat.name)))).slice(0, 3); // only the open chat or an alarm may speak up
  if (!lines.length && !e.feed) return;
  print(lines.join('\n')); spoken = lines.join('\n'); if (active) claimed = true; if (e.feed && typeof e.feed === 'object') emit({ type: 'do', name: e.feed.scene ? 'feed' : 'update', value: e.feed });
  game.fired.push({ lines, feed: e.feed }); game.events = [...(game.events || []), { after: game.log.length, text: lines.join('\n') }]; save();
}

/* ---------- monitor ---------- */
const view = $('view'); let tabs = [], active = null, scene3d = null, mouse = [0, 0], raf = 0;
// The monitor stays on the first thing a reply brings. The rest wait in the chat as cards.
let cam = null, claimed = false, opened = []; // cam: the picture an @@update changes
function openTab(tab) {
  tab.at = performance.now(); tab.entry = instant && !turning ? -1 : instant && entry >= 0 ? entry : turning ? game.log.length + 1 : -1; tab.drawing = turning && !instant; if (tab.data.pending && !turning && !instant) { const words = spoken; setTimeout(() => repaint(tab, words)); } keep(tab); let again = false; if (tab.kind === 'feed') { const same = tabs.findIndex((t) => t.kind === 'feed' && t.data.cam && t.data.cam === tab.data.cam); if (same >= 0) { again = tabs[same] === active; tabs.splice(same, 1); } game.sinceFeed = 0; cam = tab; } else game.sinceFeed = Math.min(game.sinceFeed, 1);
  hold7(tab); opened.push(tab); const now = !claimed || again || !active; tab.unseen = !now && !instant; if (now) { claimed = true; show(tab); } else renderTabs(); if (!instant) play(tab.kind === 'feed' ? 'feed' : 'enter'); card(tab);
}
function hold7(tab) { if (!tabs.includes(tab)) tabs.push(tab); if (tabs.length > 7) tabs.splice(tabs.findIndex((t) => t !== active && t !== tab), 1); }
function card(tab) {
  const vec = tab.kind === 'feed' && VECTOR_SCENES.has(tab.data.scene), kind = tab.kind === 'doc' ? 'Document' : tab.kind === 'figure' ? 'Drawing' : vec ? 'Display' : tab.data.recorded ? 'Recording' : 'Camera';
  const b = el('button', `card ${tab.kind === 'figure' ? 'plan' : tab.kind}${tab.unseen ? ' new' : ''}`), pic = el('span', 'card-pic'), tx = el('span', 'card-tx'); b.type = 'button'; pic.setAttribute('aria-hidden', 'true'); tx.append(el('b', '', tab.title), el('span', 'card-kind', kind)); b.append(pic, tx); b.onclick = () => { hold7(tab); show(tab); };
  if (tab.kind === 'doc') { const p = el('span', 'card-page'); p.append(el('b', '', tab.title), el('span', '', String(tab.data.body || '').replace(/[█\s]+/g, ' ').slice(0, 260))); pic.append(p); }
  else if (tab.kind === 'figure') { try { pic.append(figure(tab.data)[0]); } catch { /* the name is enough */ } }
  else { const put = (u) => { const i = el('img'); i.alt = ''; i.src = u; pic.replaceChildren(i); }; tab.pic = put; if (stills.has(tab.title)) put(stills.get(tab.title)); if (vec) { try { const c = el('canvas'); Object.defineProperty(c, 'clientWidth', { value: 560 }); Object.defineProperty(c, 'clientHeight', { value: 350 }); drawVector(c, tab.data, 20, [0, 0], 20); still(tab, c); } catch { /* the name is enough */ } } else if (tab.unseen && !tab.data.pending) snap(tab); }
  tab.card = b; let row = out.lastElementChild; if (!row?.classList.contains('cards')) { row = el('div', 'cards'); out.append(row); } row.append(b);
}
let booth = null, shoots = Promise.resolve(); // little pictures of scenes that have not been on the monitor yet, one at a time
function snap(tab) {
  const mine = token; shoots = shoots.then(async () => { await nap(2200); for (let i = 0; i < 60; i++) { if (mine !== token || tab.shot || !tab.unseen) return; if (!document.hidden) { booth ??= new SceneGL(el('canvas'), 300); const ok = booth.draw(tab.data, 11, [0, 0]); if (ok === false) return; if (ok === true && booth.settled) { still(tab, booth.canvas); return; } } await nap(200); } }).catch(() => {});
}
function reprint(o) { // the photograph in a document has been developed
  const t = [...tabs].reverse().find((x) => x.kind === 'doc' && same(x.title, o.on)); if (!t) return; t.data.photo = o.photo; delete t.data.photoData; keep(t); if (active === t && !instant) show(t);
}
function updateFeed(o, at = null) { // at: a picture that has just been drawn, wherever the player is by now
  const change = o.change; delete o.change; delete o.drawn; const feeds = [...tabs].reverse().filter((x) => x.kind === 'feed'), t = at || (o.on ? feeds.find((x) => same(x.title, o.on) || same(x.data.cam, o.on)) : feeds.includes(cam) ? cam : feeds[0]); delete o.on; if (!t) return; if (change && !turning && !instant && !at && t.data.scene === 'build' && !t.data.pending) { const words = spoken; setTimeout(() => repaint(t, words, change)); } if (Array.isArray(o.add)) { o.things = join(o.things || t.data.things, o.add); delete o.add; } if (o.camera && t.data.camera) o.camera = { ...t.data.camera, live: false, edge: false, ...o.camera }; if ('travel' in o || 'goal' in o) restart(t.data);
  Object.assign(t.data, o); const fresh = t.data.pending && !bare(t.data); if (fresh) { delete t.data.pending; t.at = performance.now(); t.ok = undefined; } aloft(t.data); if (o.below && o.title) { t.title = str(o.title, 60); const b = t.card?.querySelector('.card-tx b'); if (b) b.textContent = t.title; if (active === t) renderTabs(); } t.shot = false; keep(t); if (active === t) { if (fresh) show(t); else { dress(t); game.feed = t.data; setPlace(t.data); } } else if (!claimed && !at) show(t); else if (!instant) { t.unseen = true; t.card?.classList.add('new'); renderTabs(); if (fresh) snap(t); } if (at) { if (fresh && !instant) play('feed'); return; } claimed = true; if (!instant && (o.pose || o.anomaly > .5)) play('static');
}
function renderTabs() {
  $('tabs').replaceChildren(...tabs.map((t) => { const b = el('button', t.unseen ? 'new' : '', t.title); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', t === active); if (t.unseen) b.title = 'Not opened yet'; b.onclick = () => show(t); return b; }));
  $('tabs').querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function show(tab) {
  const stick = pinned(); active = tab; $('monitor').hidden = false; $('stage').classList.add('open');
  if (tab.unseen) { tab.unseen = false; tab.at = performance.now(); } tab.card?.classList.remove('new'); renderTabs();
  view.replaceChildren(); view.scrollTop = 0; tab.ui = null; cancelAnimationFrame(raf);
  if (tab.kind === 'doc') view.append(paper(tab.data)); else if (tab.kind === 'figure') view.append(...figure(tab.data)); else feedView(tab);
  game.feed = tab.kind === 'feed' ? tab.data : { showing: tab.kind, title: tab.title }; setPlace(tab.kind === 'feed' ? tab.data : null); motor(false); if (stick) requestAnimationFrame(toEnd); if (tab.data.pending && !tab.drawing && !turning && !instant) repaint(tab); else if (tab.check && !busy && !instant) { const raw = tab.check; tab.check = ''; proof(raw, tab); }
}
function feedView(tab) {
  aloft(tab.data);
  const vec = VECTOR_SCENES.has(tab.data.scene), scr = el('div', `screen${vec ? ' vec' : ''}`); let cv;
  if (vec) { cv = el('canvas'); cv.onclick = (e) => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, h = (tab.hits || []).find((q) => x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h); if (h) submit(h.cmd); }; }
  else { if (!scene3d || scene3d.dead) scene3d = new SceneGL(el('canvas'), innerWidth < 860 ? 380 : 560); cv = scene3d.canvas; }
  const wait = !!tab.data.pending; if (!vec) cv.style.visibility = wait ? 'hidden' : ''; if (!wait && mode(tab.data)) { scr.tabIndex = 0; scr.classList.add('drive'); scr.setAttribute('aria-label', 'Live camera. Steer with the arrow keys.'); scr.onpointerdown = () => scr.focus({ preventScroll: true }); } scr.append(cv); if (!vec) scr.tabIndex = 0; if (wait) tab.tuning = true; const sig = !vec && tab.tuning ? new Signal(el('canvas'), calm) : null; if (sig) scr.append(sig.canvas); const ui = { scr, tl: el('div', 'osd tl'), tr: el('div', 'osd tr'), bl: el('div', 'osd bl'), under: el('div', 'under'), sig };
  if (!vec) { scr.append(ui.tl, ui.tr, ui.bl); if (tab.data.scene === 'flir') scr.append(el('div', 'hair')); } tab.ui = ui; ui.spot = el('div', 'spotbar'); ui.spot.hidden = true; view.append(scr, ui.spot, ui.under); if (wait) { waits(tab); scr.onclick = () => { if (tab.data.pending === 'failed') repaint(tab); }; } else if (!vec && !scene3d.dead) optics(tab); dress(tab);
  if (!vec && scene3d.dead) { ui.bl.textContent = 'NO CARRIER. This display needs WebGL.'; return; }
  let prev = 0; const loop = (t) => { if (active !== tab) return; raf = requestAnimationFrame(loop); if (document.hidden || t - prev < 30) return; if (wait) { cv.style.visibility = 'hidden'; prev = t; rush(null, keys, 0); hunt(tab, t); clock(ui); return; } const dt = t - prev; prev = t; const age = (t - tab.at) / 1000;
    if (!vec) { const sec = Math.min(dt, 120) / 1000, by = tab.ok === true && age > 0.8 && cruise(tab.data, keys, sec), wheel = !by && (keys.ahead || keys.side || keys.rise) && mode(tab.data) && scene3d.face(tab.data), go = by || rush(tab.data, keys, sec); if (calm && by) for (let i = 0; i < 1500 && cruise(tab.data, keys, 0.05); i++); if (go) steer(tab); if (go !== tab.going) { tab.going = go; motor(go, mode(tab.data) || 'ground'); } }
    if (vec) tab.hits = drawVector(cv, tab.data, age + 20, mouse, age); else { const ok = scene3d.draw(tab.data, age + 11, mouse); if (ui.sig) lock(tab, t, ok === true); ui.under.style.visibility = ui.sig && !ui.locked ? 'hidden' : ''; if (ok === true && age > 2 && scene3d.settled && !tab.data.recorded && !tab.shot && straight()) still(tab, cv); marker(tab); if (ok !== tab.ok) { tab.ok = ok; ui.bl.dataset.wait = ok === 'wait' ? (ui.sig ? 'ACQUIRING PICTURE  SIGNAL 99%' : 'ACQUIRING PICTURE') : ok ? '' : 'NO PICTURE'; } if (dt < 1000) scene3d.pace(dt); clock(ui); } };
  raf = requestAnimationFrame(loop);
}
// Until the picture is there the monitor shows a signal trying to get through. The number is true: how much of the drawing has come.
const share = (tab, t) => { const age = Math.max(0, t - (tab.tuned ||= t)) / 1000, s = tab.got ? 0.3 + 0.65 * Math.min(1, tab.got / 5000) : 0.28 * (1 - Math.exp(-age / 9)); return (tab.level = Math.max(tab.level || 0, s)); };
function hunt(tab, t) { const ui = tab.ui, dead = tab.data.pending === 'failed', s = dead ? 0 : share(tab, t); ui.sig?.draw(t / 1000, s, dead); if (!dead) ui.bl.dataset.wait = `ACQUIRING PICTURE  SIGNAL ${Math.round(s * 100)}%`; }
function lock(tab, t, there) { // the picture comes through at once, out of the static
  const ui = tab.ui; if (!ui.locked && there) ui.locked = t; const k = ui.locked ? (t - ui.locked) / 650 : 0; if (k >= 1) { ui.sig.canvas.remove(); ui.sig = null; tab.tuning = false; tab.tuned = tab.level = tab.got = 0; return; } ui.sig.draw(t / 1000, 1); ui.sig.canvas.style.opacity = (1 - k) ** 1.5;
}
const waits = (tab) => { if (tab.ui) tab.ui.bl.dataset.wait = tab.data.pending === 'failed' ? 'NO PICTURE. CLICK TO TRY AGAIN' : 'ACQUIRING PICTURE'; };
// Looking about. Dragging turns the head, all the way round and right over the top; the wheel, a pinch or the buttons
// zoom; a click says what a thing is. Left alone upside down, the picture rights itself.
const WIDE = 1.6, half = (v) => Math.atan2(Math.sin(v), Math.cos(v)); // the shape of the picture, and an angle by the shorter way
function optics(tab) {
  const { scr } = tab.ui, g = scene3d.goal, L = scene3d.lens, own = tab.data.scene === 'build', touches = new Map(); Object.assign(g, { x: 0, y: 0, k: 1, yaw: 0, pitch: 0, roll: 0 }); Object.assign(L, g); tab.spot = null; let moved = 0, gap = 0, calmly = 0;
  const f0 = () => scene3d.eyeNow?.zoom || 1.6, base = () => scene3d.eyeNow?.pitch || 0;
  const keepIn = () => { g.k = clamp(g.k, 1, own ? 12 : 6); const round = Math.abs(half(g.yaw)) + Math.abs(half(g.pitch)) > 0.03, on = g.k > 1.02 || round; scr.classList.toggle('zoomed', g.k > 1.02); back.hidden = !on; back.textContent = g.k > 1.02 || !round ? 'Whole picture' : 'Look ahead'; };
  const right = () => { // the same view, told the right way up: turned half round, and tilted back
    const b = base(), by = b + g.pitch - half(b + g.pitch); g.pitch -= by; L.pitch -= by; if (Math.abs(b + g.pitch) <= Math.PI / 2 + 1e-6) return;
    const low = b + g.pitch < 0 ? 2 * Math.PI : 0; for (const o of [g, L]) { o.yaw += Math.PI; o.pitch = Math.PI - low - 2 * b - o.pitch; } L.roll += L.roll > 0 ? -Math.PI : Math.PI;
  };
  const rest = () => { clearTimeout(calmly); calmly = setTimeout(() => { if (active === tab && !touches.size) { right(); keepIn(); } }, 1100); };
  const turn = (ax, ay) => { const c = Math.cos(base() + g.pitch); g.yaw += ax / (Math.sign(c || 1) * Math.max(Math.abs(c), 0.35)); g.pitch += ay; keepIn(); rest(); };
  const face = (to) => { right(); const n = Math.round((L.yaw - to.yaw) / (2 * Math.PI)) * 2 * Math.PI; g.yaw = to.yaw + n; g.pitch = to.pitch; keepIn(); }; // by the shortest way
  tab.face = (p) => { const e = scene3d.eyeNow, d = p.map((x, i) => x - e.at[i]), l = Math.hypot(...d) || 1; face({ yaw: Math.atan2(d[0], d[2]) - e.yaw, pitch: Math.asin(d[1] / l) - e.pitch }); };
  const at = (e) => { const b = scr.getBoundingClientRect(); return [((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2]; };
  const zoom = (f, p = [0, 0]) => { const k = clamp(g.k * f, 1, own ? 12 : 6), a = (q, z) => Math.atan(q / (f0() * z)); if (k > g.k) turn(a(p[0] * WIDE, g.k) - a(p[0] * WIDE, k), a(p[1], g.k) - a(p[1], k)); g.k = k; keepIn(); }; // what is under the finger stays under it
  const box = el('div', 'optics'), b = (t, name, f) => { const x = el('button', '', t); x.type = 'button'; x.setAttribute('aria-label', name); x.title = name; x.onclick = f; box.append(x); return x; };
  b('−', 'Zoom out', () => zoom(1 / 1.6)); b('+', 'Zoom in', () => zoom(1.6)); const back = b('Whole picture', 'Show the whole picture', () => { g.k = 1; face({ yaw: 0, pitch: 0 }); }); box.onpointerdown = (e) => e.stopPropagation(); scr.append(box); keepIn(); tab.zoom = zoom; tab.keepIn = keepIn;
  scr.addEventListener('wheel', (e) => { if (e.deltaY > 0 && g.k <= 1.001) return; e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY, -60, 60) * 0.008), at(e)); }, { passive: false });
  scr.addEventListener('pointerdown', (e) => { touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 1) moved = 0; gap = 0; });
  scr.addEventListener('pointermove', (e) => {
    const p = touches.get(e.pointerId); if (!p) return; const r = scr.getBoundingClientRect(), dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2) { const [a, c] = [...touches.values()], d = Math.hypot(a[0] - c[0], a[1] - c[1]); if (gap) zoom(d / gap, at({ clientX: (a[0] + c[0]) / 2, clientY: (a[1] + c[1]) / 2 })); gap = d; return; }
    if (moved > 5) { if (!scr.hasPointerCapture(e.pointerId)) scr.setPointerCapture(e.pointerId); turn((-dx / r.width) * 2 * WIDE / (f0() * g.k), (dy / r.height) * 2 / (f0() * g.k)); }
  });
  const up = (e) => { const one = touches.size === 1 && touches.delete(e.pointerId); touches.delete(e.pointerId); gap = 0; rest(); if (one && e.type === 'pointerup' && moved <= 5) look(tab, at(e)); }; scr.addEventListener('pointerup', up); scr.addEventListener('pointercancel', up);
  scr.addEventListener('dblclick', (e) => zoom(2, at(e)));
  scr.addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; const pan = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); else if (e.key === '0') back.click(); else if (e.key === 'Enter' && e.target === scr) look(tab, [0, 0]); else if (pan && !mode(tab.data)) { turn((pan[0] * 0.3) / g.k, (pan[1] * 0.22) / g.k); } else return; e.preventDefault(); });
}
function look(tab, [mx, my]) { // what did they click on?
  const { ui, data: d } = tab, l = scene3d.lens, x = l.x + mx / l.k, y = l.y + my / l.k, hit = d.scene === 'build' && scene3d.eyeNow ? pointed(d, scene3d.eyeNow, x, y) : null, here = str(d.cam || d.title || d.scene, 40);
  const e = scene3d.eyeNow, there = e && !solid(d) ? FAR(e, x, y, hit?.metres > 0 ? Math.min(hit.metres, 300) : 60) : null, v = there ? there.map((q, i) => q - e.at[i]) : [0, 0, 1], up = Math.asin(v[1] / (Math.hypot(...v) || 1)), side = there ? half(Math.atan2(v[0], v[2]) - e.yaw) : 0;
  const part = !straight() && up > 1 ? 'what is straight above' : !straight() && up < -1 ? 'what is straight below' : Math.abs(side) > 2.2 ? 'what is behind the camera' : Math.abs(side) > 0.95 ? `what is to the ${side < 0 ? 'left' : 'right'}, outside the picture` : `the ${`${y > 0.3 ? 'top' : y < -0.3 ? 'bottom' : ''} ${x < -0.3 ? 'left' : x > 0.3 ? 'right' : ''}`.trim().replace(/^(left|right)$/, '$1 side') || 'middle'} of the picture`, name = hit ? hit.name.replace(/^the /, '') : part, far = hit ? hit.metres : 0;
  const s0 = there ? (Math.hypot(...v) * 0.12) / (e.zoom * l.k) : 0, spot = hit?.box || (there && { at: [there[0], there[1] - s0 / 2, there[2]], w: s0, h: s0, d: s0, yaw: 0 }); tab.spot = { x, y, box: spot }; ui.mark ??= ui.scr.appendChild(el('div', 'mark')); const b = (t, f) => { const q = el('button', '', t); q.type = 'button'; q.onclick = f; return q; };
  ui.spot.replaceChildren(el('span', '', hit ? `${name[0].toUpperCase()}${name.slice(1)}` : name[0].toUpperCase() + name.slice(1)), ...(far ? [el('small', '', far < 1000 ? `${far < 10 ? Math.round(far * 10) / 10 : Math.round(far)} m away` : `${Math.round(far / 100) / 10} km away`)] : []),
    b('Look closer', () => { const g = scene3d.goal, w = hit?.box, now = scene3d.eyeNow, m = w && now && [w.at[0], w.at[1] + w.h / 2, w.at[2]], s = m ? Math.max(w.h, Math.max(w.w, w.d) / WIDE, 0.01) * now.zoom / 2 / Math.max(0.1, Math.hypot(...m.map((q, i) => q - now.at[i]))) : 0; g.k = s ? clamp(0.62 / s, Math.min(12, l.k * 1.3), 12) : clamp(l.k * 2, 1, 12); if (m || there) tab.face(m || there); else tab.keepIn(); }),
    b('Inspect it', () => submit(hit ? `[${here}] inspect the ${name}${far > 12 ? `, ${Math.round(far)} m away` : ''}` : `[${here}] look closely at ${name}`)), b('Close', () => { tab.spot = null; ui.spot.hidden = true; ui.mark.hidden = true; }));
  ui.spot.hidden = false; play('tick');
}
const solid = (d) => d.scene === 'scan'; // a thing on a turntable: it is the thing that turns
const straight = () => { const l = scene3d.lens, g = scene3d.goal; return l.k < 1.05 && g.k < 1.02 && Math.abs(l.yaw) + Math.abs(l.pitch) + Math.abs(l.roll) + Math.abs(g.yaw) + Math.abs(g.pitch) < 0.04; }; // the picture as it was drawn, neither turned nor zoomed
function marker(tab) { // keeps the bracket on the thing while the camera moves
  const m = tab.ui?.mark, s = tab.spot; if (!m) return; if (!s || (s.box && scene3d.eyeNow && !outline(scene3d.eyeNow, s.box))) { m.hidden = true; return; } const l = scene3d.lens, o = s.box && scene3d.eyeNow && outline(scene3d.eyeNow, s.box), q = o || { x: s.x, y: s.y, w: 0.16 / l.k, h: 0.22 / l.k }, px = (q.x - l.x) * l.k, py = (q.y - l.y) * l.k, w = clamp(q.w * l.k, 0.08, 1.9), h = clamp(q.h * l.k, 0.12, 1.9);
  m.hidden = Math.abs(px) > 1.1 || Math.abs(py) > 1.1; m.style.left = `${50 + (px - w / 2) * 50}%`; m.style.top = `${50 - (py + h / 2) * 50}%`; m.style.width = `${w * 50}%`; m.style.height = `${h * 50}%`;
}
function clock(ui) { const d = new Date(), p = (n, k = 2) => String(n).padStart(k, '0'); ui.time.textContent = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}:${p(Math.floor(d.getMilliseconds() / 40))}`; }
function dress(tab) {
  const { ui, data: d } = tab; if (!ui) return; ui.time = el('div'); ui.tl.replaceChildren(el('div', d.scene === 'object' || d.recorded ? '' : 'rec', `${d.recorded ? 'RECORDED  ' : ''}${str(d.cam || (d.scene === 'object' ? 'EVIDENCE PHOTOGRAPH' : 'LIVE'), 30)}`), el('div', '', str(d.title, 60))); ui.tr.replaceChildren(...(d.scene === 'object' ? [] : [ui.time])); ui.bl.replaceChildren(...(Array.isArray(d.osd) ? d.osd : []).slice(0, 5).map((x) => el('div', '', str(x, 60)))); clock(ui);
  ui.under.replaceChildren(); if (d.caption) ui.under.append(el('p', '', str(d.caption, 600)));
  const how = d.pending ? null : mode(d); if (how) { // the wheel
    const pad = el('div', 'pad'), key = (label, name, k, n) => { const b = el('button', '', label); b.type = 'button'; b.setAttribute('aria-label', name); const on = (e) => { e.preventDefault(); keys[k] = n; }, off = () => { if (keys[k] === n) keys[k] = 0; }; b.onpointerdown = on; b.onpointerup = b.onpointerleave = b.onpointercancel = off; b.onkeydown = (e) => { if (/^(Enter| )$/.test(e.key)) on(e); }; b.onkeyup = off; b.oncontextmenu = (e) => e.preventDefault(); return b; };
    pad.append(key('◀', 'turn left', 'side', -1), key('▲', 'ahead', 'ahead', 1), key('▼', 'back', 'ahead', -1), key('▶', 'turn right', 'side', 1)); pad.append(key('up', 'rise', 'rise', 1), key('down', 'sink', 'rise', -1));
    ui.wheel = el('span', 'dim'); ui.act = el('span', 'act'); pad.append(ui.wheel, ui.act); ui.under.append(pad); ui.said = ''; steer(tab, true);
  }
  const c = d.recorded ? [] : Array.isArray(d.controls) ? d.controls.slice(0, 6) : [];
  if (d.recorded && !d.plate) { const w = el('div', 'ctl'), b = el('button', '', 'go back there'); b.onclick = () => submit(`go back to ${d.title || d.cam}`); w.append(b); ui.under.append(w); } if (c.length) { const w = el('div', 'ctl'); for (const x of c) { const b = el('button', '', str(typeof x === 'object' ? x?.label : x, 120)); b.onclick = () => submit(`[${str(d.cam || d.title || d.scene, 40)}] ${b.textContent}`); w.append(b); } ui.under.append(w); }
  ui.under.hidden = !ui.under.childElementCount;
}
const keys = { ahead: 0, side: 0, rise: 0 }, KEY = { ArrowUp: ['ahead', 1], w: ['ahead', 1], ArrowDown: ['ahead', -1], s: ['ahead', -1], ArrowLeft: ['side', -1], a: ['side', -1], ArrowRight: ['side', 1], d: ['side', 1], e: ['rise', 1], q: ['rise', -1] };
view.addEventListener('keydown', (e) => { const k = KEY[e.key]; if (!k || e.metaKey || e.ctrlKey || e.altKey || !mode(active?.data)) return; e.preventDefault(); keys[k[0]] = k[1]; });
addEventListener('keyup', (e) => { const k = KEY[e.key]; if (k && keys[k[0]] === k[1]) keys[k[0]] = 0; }); addEventListener('blur', () => { keys.ahead = keys.side = keys.rise = 0; });
function steer(tab, fresh) { // what the machine is next to, and what can be done about it
  const { ui, data: d } = tab; if (!ui?.act) return; const n = near(d), c = d.camera || {}, go = c.edge && !n && !d.flight, far = c.live ? distance(d) : '', km = far.match(/^([\d,]+) km above/)?.[1], k = `${n?.name}|${go}|${underWay(d)}`; ui.wheel.textContent = underWay(d) ? 'under way: any arrow key takes the wheel' : c.live || d.flight?.live ? `heading ${String(heading(d)).padStart(3, '0')}${d.flight ? `, ${Math.round(d.flight.y / 10) * 10} m up` : lift(d) > 0.3 ? `, ${Math.round(lift(d) * 10) / 10} m up` : ''}${far ? `, ${far}` : ''}` : 'click the picture and steer with the arrow keys'; if (km) for (const x of ui.bl.children) if (SAID.test(x.textContent)) x.textContent = x.textContent.replace(SAID, (m, was) => m.replace(was, km)); if (!fresh && k === ui.said) return; ui.said = k;
  ui.act.replaceChildren(); const add = (t) => { const b = el('button', '', t); b.type = 'button'; b.onclick = () => submit(`[${str(d.cam || d.title, 40)}] ${t}`); ui.act.append(b); };
  if (n) add(d.flight ? `look down at ${n.name}` : n.way ? `${/stairs|stair|ladder/i.test(n.name) ? 'take' : 'go through'} ${called(n)}` : `examine ${called(n)}`); if (n?.room && !n.way) add(`find a way into ${called(n)}`); if (!n && go) add(c.down ? `go down to ${c.down}` : 'keep going this way');
}
view.addEventListener('pointermove', (e) => { const r = view.querySelector('.screen')?.getBoundingClientRect(); if (r) mouse = [clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), clamp(-((e.clientY - r.top) / r.height * 2 - 1), -1, 1)]; });

// Typed tables only make sense unwrapped: shrink the type until the longest line fits.
function fitBody(p) {
  const b = p.querySelector('.body'), long = Math.max(...b.textContent.split('\n').map((l) => l.length)); if (long > 84) return;
  const cs = getComputedStyle(p), w = p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); b.style.fontSize = `${clamp(w / (long * 0.602), 10.5, 15)}px`;
}
function columns() { const s = el('span', '', '0'.repeat(50)); s.style.cssText = 'position:absolute;visibility:hidden'; term.append(s); const c = s.getBoundingClientRect().width / 50; s.remove(); const cs = getComputedStyle(term); return c ? clamp(Math.floor((term.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) / c), 34, 80) : 76; }
function paper(d) {
  const desk = el('div', 'desk'), p = el('article', 'paper'); if (d.classification) p.append(el('div', 'cls', str(d.classification, 80))); if (d.stamp) p.append(el('div', 'stamp', str(d.stamp, 40)));
  const m = el('div', 'meta'); m.append(el('span', '', str(d.ref, 60)), el('span', '', str(d.date, 60))); p.append(m, el('h3', '', str(d.title, 140)));
  if (d.photo && typeof d.photo === 'object' && !known(d.photo.scene)) d.photo.scene = 'build'; if (bare(d.photo)) { if (!d.photo.failed) p.append(el('figure', 'coming', 'photograph still coming through')); } else if (d.photo && typeof d.photo === 'object' && GL_SCENES.has(d.photo.scene)) { const src = d.photoData || (d.photoData = photograph(d.photo)); if (src) { const f = el('figure'), i = el('img'); i.src = src; i.alt = str(d.photo.caption || 'Attached photograph', 100); i.className = 'photo'; i.tabIndex = 0; i.setAttribute('role', 'button'); i.title = 'Look closer'; const big = () => { const t = { kind: 'feed', data: { ...d.photo, cam: 'PHOTOGRAPH', recorded: true, plate: true }, title: str(d.photo.caption || `Photo: ${d.title || ''}`, 60), at: performance.now() }; tabs.push(t); if (tabs.length > 7) tabs.shift(); show(t); }; i.onclick = big; i.onkeydown = (e) => { if (e.key === 'Enter') big(); }; f.append(i); if (d.photo.caption) f.append(el('figcaption', '', str(d.photo.caption, 160))); p.append(f); } }
  p.append(el('div', 'body', String(d.body || '').trim())); if (d.note) p.append(el('div', 'note', str(d.note, 240))); if (d.classification) p.append(el('div', 'cls b', str(d.classification, 80))); desk.append(p); requestAnimationFrame(() => fitBody(p)); return desk;
}

// Drawings come from the model: rebuild them from an allow-list, never insert markup.
const TAGS = new Set(['svg', 'g', 'path', 'line', 'polyline', 'polygon', 'circle', 'ellipse', 'rect', 'text', 'tspan']);
const ATTR = /^(viewBox|d|points|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|dx|dy|width|height|transform|fill|stroke|opacity|(fill|stroke)-opacity|fill-rule|stroke-(width|dasharray|linecap|linejoin)|font-(size|weight|style)|text-anchor|letter-spacing|dominant-baseline)$/;
function figure(d) {
  const on = ['blueprint', 'paper', 'chalkboard', 'screen'].includes(d.on) ? d.on : 'paper', wrap = el('div', `figure on-${on}`), NS = 'http://www.w3.org/2000/svg'; let n = 0;
  const copy = (src) => { if (!TAGS.has(src.localName) || ++n > 400) return null; const e = document.createElementNS(NS, src.localName); for (const a of src.attributes) if (ATTR.test(a.name) && !/url\s*\(|javascript:/i.test(a.value)) e.setAttribute(a.name, a.value); for (const c of src.childNodes) { if (c.nodeType === 3) { if (/^(text|tspan)$/.test(src.localName)) e.append(c.data); } else if (c.nodeType === 1) { const k = copy(c); if (k) e.append(k); } } return e; };
  const raw = String(d.body || ''), a = raw.indexOf('<svg'), b = raw.lastIndexOf('</svg>'); const doc = new DOMParser().parseFromString(a >= 0 ? raw.slice(a, b < 0 ? undefined : b + 6) : '', 'text/html'); const s = doc.querySelector('svg'); const svg = s && copy(s);
  if (svg) { if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', '0 0 400 300'); svg.removeAttribute('width'); svg.removeAttribute('height'); if (!svg.getAttribute('fill')) svg.setAttribute('fill', 'none'); if (!svg.getAttribute('stroke')) svg.setAttribute('stroke', 'currentColor'); svg.querySelectorAll('text').forEach((t) => { if (!t.getAttribute('stroke')) t.setAttribute('stroke', 'none'); if (!t.getAttribute('fill') || t.getAttribute('fill') === 'none') t.setAttribute('fill', 'currentColor'); }); wrap.append(svg); } else wrap.append(el('p', 'dim', 'PLATE UNREADABLE'));
  const u = el('div', 'under'); if (d.caption) u.append(el('p', '', str(d.caption, 600))); return [wrap, u];
}

/* ---------- keeping everything ---------- */
let keeping = true, rebuilt = false, seen = []; const stills = new Map(), when = () => (rebuilt ? 0 : Date.now());
const noteLine = (text, tab) => { const r = el('div', 'ln ref'), b = el('button', '', text); b.type = 'button'; b.onclick = () => nb.open(tab); r.append(b); return r; };
function keep(tab) { // called for whatever reaches the monitor
  if (!keeping || tab.data.recorded || tab.kept === 'again') return; const d = tab.data;
  if (tab.kind !== 'feed') { keepFile(game, tab.kind === 'doc' ? 'document' : 'drawing', d, tab.title, when()); return; }
  if (VECTOR_SCENES.has(d.scene) || d.scene === 'object') keepFile(game, d.scene === 'object' ? 'photograph' : 'screen', d, tab.title, when()); else if (!seen.includes(d)) seen.push(d);
}
function flushPlaces() { const list = seen; seen = []; list.forEach((d, i) => { const e = remember(game, d, i === list.length - 1, when()); if (e?.isNew) { delete e.isNew; record(game, 'place', e.name, `place:${e.name}`, when()); } if (e) e.thumb = stills.get(e.name) || e.thumb; }); }
function still(tab, cv) { tab.shot = true; try { const c = el('canvas'); c.width = 224; c.height = 140; c.getContext('2d').drawImage(cv, 0, 0, 224, 140); const u = c.toDataURL('image/jpeg', 0.62); stills.set(tab.title, u); tab.pic?.(u); const p = (game.atlas || []).find((x) => x.name === tab.title); if (p) p.thumb = u; } catch { /* no still */ } }
function openData(kind, data, title) {
  const k = { document: 'doc', drawing: 'figure' }[kind] || 'feed', d = JSON.parse(JSON.stringify(data)); if (k === 'feed') { if (!GL_SCENES.has(d.scene) && !VECTOR_SCENES.has(d.scene)) d.scene = 'build'; if (VECTOR_SCENES.has(d.scene) || d.scene === 'object') delete d.recorded; if (d.recorded) title += ', recorded'; }
  const again = JSON.stringify(d), old = tabs.find((x) => x.title === title && x.kind === k && (k !== 'feed' || !d.recorded || x.again === again)); if (old) { show(old); return; } const t = { kind: k, data: d, title, at: performance.now(), kept: 'again', again }; hold7(t); show(t); play(k === 'feed' ? 'feed' : 'page');
}
const badge = () => { const n = game?.book?.fresh || 0; $('book-n').hidden = !n; $('book-n').textContent = n; };
const nb = createNotebook({ root: $('book'), el, getGame: () => game, submit: (t) => submit(t), openData, sketch: (d) => figure(d)[0], askAI: (brief, f) => brain.ask(brief, f), save: () => save(), onClose: (on) => { badge(); play('page'); if (!on && matchMedia('(pointer:fine)').matches) $('cmd').focus(); } });
$('btn-book').onclick = () => ($('book').hidden || nb.bag ? nb.open() : nb.close()); $('btn-bag').onclick = $('dock-bag').onclick = () => (nb.bag ? nb.close() : nb.open('bag')); $('btn-know').onclick = () => nb.open('summary'); $('btn-hint').onclick = () => { if (!busy) submit('hint'); }; $('btn-cheat').onclick = () => { if (!busy) cheat(false); }; $('g-cheat').onclick = () => { if (!game || busy) return; $('games').close(); if (game.cheat) cheat(false); else askSure(); };

/* ---------- talking ---------- */
let trayOpen = '', tune = [];
function renderTalk() {
  const c = game?.chat, w = $('talk'); w.hidden = !c || game.over; if (!c) { trayOpen = ''; tune = []; $('talk-tray').hidden = true; return; }
  const p = game.book?.people.find((x) => same(x.name, c.name)); $('talk-who').textContent = `Talking to ${c.name}`; $('talk-role').textContent = [c.role, p?.mood].filter(Boolean).join(', ');
  const b = (t, f, on) => { const x = el('button', '', t); x.type = 'button'; x.onclick = f; if (on != null) x.setAttribute('aria-expanded', on); return x; }, flip = (k) => () => { trayOpen = trayOpen === k ? '' : k; tune = []; renderTalk(); };
  const things = (game.book?.items || []).filter((i) => !i.gone); $('talk-act').replaceChildren(...(c.being ? [b('Gesture', flip('gesture'), trayOpen === 'gesture'), b('Play notes', flip('notes'), trayOpen === 'notes')] : []), ...(things.length ? [b('Give or show', flip('give'), trayOpen === 'give')] : []), b('End chat', () => submit('end chat')));
  const t = $('talk-tray'); t.hidden = !trayOpen; requestAnimationFrame(toEnd); if (!trayOpen) return; const go = (x) => { trayOpen = ''; submit(x); };
  if (trayOpen === 'gesture') t.replaceChildren(...['open an empty hand', 'copy what they do', 'step back and wait', 'come closer slowly', 'dim the lights for them', 'point to the sky'].map((g) => b(g, () => go(`(${g})`))));
  else if (trayOpen === 'give') t.replaceChildren(...things.slice(-12).flatMap((i) => [b(`give the ${i.name}`, () => go(`(offer them the ${i.name})`)), b(`show the ${i.name}`, () => go(`(show them the ${i.name}, without giving it)`))]));
  else { const line = el('span', 'dim', tune.length ? tune.join(' ') : 'low to high'); t.replaceChildren(...[1, 2, 3, 4, 5].map((n) => { const x = b(String(n), () => { notes([n]); if (tune.length < 12) tune.push(n); line.textContent = tune.join(' '); send.disabled = false; }); x.className = 'padnote'; x.setAttribute('aria-label', `note ${n} of 5`); return x; }), line); const send = b('Play it to them', () => { const x = tune.join(' '); tune = []; go(`(play the notes ${x} to them)`); }); send.disabled = !tune.length; t.append(send, b('Clear', () => { tune = []; renderTalk(); })); }
}

function addEvidence(o) {
  if (!o.id || !o.title) return; const e = { id: str(o.id, 50), title: str(o.title, 80), detail: str(o.detail, 400), links: (Array.isArray(o.links) ? o.links : []).map((x) => str(x, 50)) }; const i = game.evidence.findIndex((x) => x.id === e.id);
  if (keeping) { if (i >= 0) Object.assign(e, { turn: game.evidence[i].turn, at: game.evidence[i].at, node: game.evidence[i].node }); else { e.turn = game.turn; e.at = when(); record(game, 'clue', e.title, `clue:${e.id}`, when()); } } if (i >= 0) game.evidence[i] = e; else game.evidence.push(e); if (!instant) play('evidence'); out.append(noteLine(`+ clue: ${e.title}`, 'clues')); badge();
}
const life = () => (game.life ??= newLife());
function renderLife() {
  const l = life(), w = $('lives'); w.hidden = !(l.deaths || l.cells || game.turn > 1); w.replaceChildren(el('span', '', 'respawns '), el('b', '', '◆'.repeat(l.left) || 'none')); w.title = `${l.left} respawns left. Last checkpoint: ${l.at.name}`; w.classList.toggle('hot', l.left < 1);
}
function died(o) { if (game.cheat && !instant && !/\b(die|dying|death|dead|kill me|end it)\b/i.test(history[history.length - 1] || '')) return; // the count and the place are decided here
  const how = str(o.how || 'The link broke with you still inside it.', 300), w = el('div', 'ending death'); w.append(el('h2', '', 'You died'), el('p', '', how)); out.append(w); if (!keeping) return;
  disarm(); nextEvents = []; const d = die(game, how); game.chat = null; disengage(game); renderFight(); game.state.next = []; record(game, 'death', how, '', when()); if (!instant) { glitch(1); play('drop'); }
  w.append(el('p', 'dim', d.bed ? 'You have no respawns left. Something at the base will not let you go.' : `You will wake at your last checkpoint: ${d.name}. ${d.left ? `${d.left} ${d.left === 1 ? 'respawn' : 'respawns'} left after this one.` : 'That was your last respawn.'}`));
  const b = el('button', '', 'Wake up'); b.type = 'button'; b.onclick = () => { if (game.life.down) submit('wake up'); }; w.append(b); renderLife();
}
// What strange technology leaves behind. Illness and madness touch the whole screen; the third kind
// writes on it. Nothing here can be clicked, covers the command line, or flashes.
let hudT = 0, hudKey = '';
function glyph(n) { // a mark in nobody's alphabet, always the same for the same number
  let s = (n * 2654435761) >>> 0; const f = () => { s = Math.imul(s ^ (s >>> 15), 2246822519) >>> 0; return s / 4294967296; }, p = () => `${Math.round(4 + f() * 3) * 4 - 8} ${Math.round(f() * 5) * 4 + 6}`; let d = '';
  for (let i = 0; i < 3 + (n % 3); i++) d += f() < 0.35 ? `M${p()}a${4 + Math.round(f() * 5)} ${4 + Math.round(f() * 5)} 0 1 ${f() < 0.5 ? 1 : 0} 6 5` : `M${p()}L${p()}L${p()}`; const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), q = document.createElementNS('http://www.w3.org/2000/svg', 'path'); g.setAttribute('viewBox', '0 0 32 32'); q.setAttribute('d', d); g.append(q); return g;
}
function renderHud(fresh) {
  const ills = game?.over ? [] : game?.ills || [], w = $('hud'), a = $('app'), top = (k) => Math.max(0, ...ills.filter((x) => x.kind === k).map((x) => x.strength)); a.dataset.ill = top('ill'); a.dataset.mad = top('mad');
  const x = ills.filter((i) => i.kind === 'sight').pop(), key = x ? `${x.name}${x.strength}` : ''; if (!fresh && key === hudKey) return; hudKey = key; clearInterval(hudT); w.hidden = !x; w.replaceChildren(); if (!x) return;
  const spots = [], mark = (m, i) => { const e = el('div', 'hud-mark'); e.append(glyph(i * 7 + x.name.length + game.turn * 3 + 1)); if (m.text) e.append(el('span', '', m.text)); e.style.left = `${4 + m.x * 74}%`; e.style.top = `${15 + m.y * 58}%`; e.style.setProperty('--d', `${(i * 1.7) % 6}s`); w.append(e); spots.push(e); };
  (x.marks || []).forEach(mark); for (let i = 0; i < 3 + x.strength * 4; i++) mark({ text: '', x: Math.random(), y: Math.random() }, i + 9);
  w.append(el('div', 'hud-ring')); w.style.setProperty('--s', 0.35 + 0.2 * x.strength); if (!calm) hudT = setInterval(() => { const e = spots[Math.floor(Math.random() * spots.length)]; if (e && !e.querySelector('span')) { e.style.left = `${4 + Math.random() * 74}%`; e.style.top = `${15 + Math.random() * 58}%`; } }, 2600);
}
// A fight. The page rolls and counts; the writer judges how good the move was.
function fought(o) {
  if (!keeping) return;
  if (o.end) { const b = disengage(game); if (b) { out.append(el('div', 'ln dim', `~~ the fight with ${b.foe} is over`)); renderFight(); } return; }
  if (o.move && game.battle) { const x = exchange(game, String(o.move).toLowerCase()); if (!x) return; const b = x.battle; out.append(el('div', 'ln dim', `~~ ${b.foe}: ${x.hit ? `-${x.hit}` : 'unhurt'}. ${b.robot}: ${x.loss ? `-${x.loss} armour` : 'unhurt'}.${b.strength < 1 ? ` ${b.foe}: beaten.` : ''}${b.armour < 1 ? ` ${b.robot}: destroyed.` : ''}`)); if (!instant && (x.hit || x.loss)) play('metal'); if (b.strength < 1 || b.armour < 1) disengage(game); renderFight(); return; }
  if (o.foe) { engage(game, o); if (!instant) play('alarm'); renderFight(); }
}
function renderFight() {
  const b = game.battle, w = $('fight'); w.hidden = !b || game.over; if (w.hidden) return w.replaceChildren(); const bar = (n, v, m, c) => { const s = el('span', `gauge ${c}`), i = el('i'), u = el('b'); u.style.width = `${100 * clamp(v / m, 0, 1)}%`; i.append(u); s.append(el('span', '', n), i, el('small', '', `${v} of ${m}`)); return s; };
  w.replaceChildren(bar(`${b.robot} armour`, b.armour, b.armourMax, 'us'), bar(b.foe, b.strength, b.strengthMax, 'them'), ...[...b.tools.map((t) => [t, `use the ${t}`]), ['Fall back', 'fall back to safety']].map(([t, c]) => { const x = el('button', '', t); x.type = 'button'; x.onclick = () => submit(c); return x; }));
}
function ending(o) {
  game.over = true; disarm(); nextEvents = []; const w = el('div', 'ending'); w.append(el('h2', '', str(o.title || 'End of session', 100)), el('p', '', str(o.text, 900)), el('p', 'dim', `${game.turn} commands. ${game.evidence.length} clues recovered. The line can be opened again, and it will not be the same line.`)); const b = el('button', '', 'Open a new line'); b.onclick = () => begin(); w.append(b); out.append(w); if (!instant) play('drop');
}

/* ---------- waiting, in fiction ---------- */
let waitT = 0;
let waitNote = '';
function waiting(on) {
  waitNote = '';
  clearInterval(waitT); const w = $('wait'); w.hidden = !on; if (!on) return; const t0 = performance.now(), bars = '▏▎▍▌▋▊▉█'; const words = ['thinking', 'thinking', 'reading index', 'waiting on core', 'something is slow to answer', 'still thinking'];
  const f = () => { const s = (performance.now() - t0) / 1000; w.textContent = `${bars[Math.floor(s * 9) % 8]} ${waitNote || words[Math.min(words.length - 1, Math.floor(s / 3))]}`; }; f(); waitT = setInterval(f, 90); toEnd();
}

const TROUBLE = {
  auth: ['!! NO CREDENTIALS FOR THE STORY ENGINE', '~~ The Claude API needs a sign-in or key. Stop the server, put ANTHROPIC_API_KEY=... in the .env file beside server.mjs, and start it again. Your session is kept.'],
  credits: ['!! CORE HAS NO POWER', '~~ This Claude API account has no credits left. Add some in the Console, then repeat the command.'],
  rate_limited: ['!! LINE SATURATED', '~~ Claude is limiting requests on your account for now, and trying again did not help. Your command is still in the line below: wait a few minutes, then press Enter.'],
  not_granted: ['!! LINE REFUSED', '~~ To play, sign in to Claude and let this page use it. Then reload the page. A free account works too.'],
  refused: ['~~ the system declined to answer that. try another way in.'],
  busy: ['~~ previous command still running.'],
  offline: ['!! CARRIER LOST', '~~ The local server is not answering. Start it, then repeat the command.'],
  unavailable: ['!! NO STORY ENGINE', '~~ This page cannot reach Claude from here. To play, make your own copy of the game: press Duplicate at the top of the page, sign in to Claude, and play in the copy.'],
};

/* ---------- turns ---------- */
const history = []; let hi = 0;
function youSaid(text) { const m = el('div', 'msg me'); m.append(el('b', '', 'You'), el('p', '', text)); return m; }
async function submit(text) {
  text = text.trim(); if (/^(open |show |my )*(the )?(notebook|notes|case ?file|journal|what do i know\??)$/i.test(text)) { $('cmd').value = ''; mirror(); nb.open(/know/i.test(text) ? 'summary' : undefined); return; } if (/^(open |show |my |check )*(the |my )?(possessions|inventory|bag|belongings|what (do i have|am i carrying)\??|things)$/i.test(text)) { $('cmd').value = ''; mirror(); nb.open('bag'); return; } if (text && !busy && game && !game.over && cheating(text)) return; if (!text || busy || !game || game.over) return; const mine = token;
  busy = true; brain.unlook?.(); disarm(); nextEvents = []; instant = true; await drained(); instant = false; hold = 0;
  history.push(text); hi = history.length; play('enter'); $('cmd').value = ''; mirror(); $('ask').classList.add('busy');
  hush(); lastMsg = null; out.append(game.chat ? youSaid(text) : el('div', 'ln you', `${game.state.prompt} ${text}`)); renderNext(); toEnd(); waiting(true);
  const before = JSON.stringify({ ...game, log: undefined }); if (game.chat && !/^end chat$/i.test(text)) said(game, game.chat.name, text, true); trayOpen = ''; renderTalk(); seen = []; claimed = false; opened = []; if (active?.kind === 'feed' && tabs.includes(active)) cam = active; game.watching = cam && tabs.includes(cam) ? cam.title : ''; game.unseen = tabs.filter((t) => t.unseen).map((t) => t.title); const content = composeTurn(game, text, bootText(game), columns()); let raw = '', started = false, told; const turned = new Promise((r) => { told = r; }); const parser = new Parser((i) => { if (!started && !(i.type === 'do')) { started = true; waiting(false); } emit(i); });
  let err = null;
  let art = null, from = '', stop = null; const paint = (words) => { stop?.abort(); stop = new AbortController(); from = words; art = illustrate(words, game.log.length + 1, text, turned, stop.signal); }, asks = (r) => JSON.stringify([prose(r), commissions(r, known, game.watching)]);
  turning = true; try { await reply(content, (d) => { if (mine !== token) return; raw += d; parser.push(d); if (!art && /@@state/.test(raw.slice(-d.length - 9))) { const words = wordsDone(raw); if (words) paint(words); } }); } catch (e) { err = e; console.warn('turn failed', e); }
  if (mine !== token || err) stop?.abort(); if (mine !== token) return; if (!err && raw.trim() && (!art || asks(from) !== asks(raw))) paint(raw); parser.end(); await drained(); if (mine !== token) return; waiting(false); turning = false;
  if (err || !raw.trim()) { const { log, fixes } = game; Object.assign(game, JSON.parse(before)); Object.assign(game, { log, fixes }); told(null); nextEvents = []; print((TROUBLE[err?.code] || ['!! SIGNAL INTERRUPTED', '~~ The reply was cut off. Repeat the command.']).join('\n')); if (err?.detail) print(`~~ ${str(err.detail, 240)}`); seen = []; renderState(); badge(); await drained(); $('cmd').value = text; mirror(); }
  else { game.log.push({ role: 'user', content }, { role: 'assistant', content: raw }); flushPlaces(); settle(game); badge(); armEvents(); opened.forEach((t) => { if (t.kind === 'feed' && t !== active) t.check = raw; }); told(opened); art.then((mineToo) => (mineToo ? null : proof(raw))).then(offstage); }
  busy = false; save(); $('ask').classList.remove('busy'); renderNext(); toEnd(); if (!$('book').hidden) return; if (matchMedia('(pointer:fine)').matches) $('cmd').focus();
}

// Cheat mode is a switch, and it belongs to the player: on after one warning, off at a word.
let sure = null;
const CHEAT = /^\/?(?:please )?(?:(?:turn|switch|go|enter|enable|activate|start|use|begin|stop|exit|leave|end|quit|disable|cancel|toggle)\s+)?(?:(?:on|off|into|out of|the)\s+)*cheat(?:s|ing|\s*mode|\s*codes?)?(?:\s+(?:on|off|please|now))*[.!?]*$/i;
function cheating(text) {
  const say = (s) => { $('cmd').value = ''; mirror(); hush(); out.append(el('div', 'ln you', `${game.state.prompt} ${s}`)); toEnd(); };
  if (CHEAT.test(text)) { say(text); if (/\b(off|stop|exit|leave|end|quit|disable|cancel|out)\b/i.test(text)) { if (game.cheat) cheat(false); else print('~~ Cheat mode is not on.'); } else if (game.cheat) { print('~~ Cheat mode is already on. Type "cheat mode off" to stop.'); ideas(); } else askSure(); return true; }
  if (!sure) return false; const yes = /^(y|yes|yeah|yep|sure|ok|okay|i'?m sure|do it|yes please)\b[\s\S]{0,16}$/i.test(text), no = /^(n|no|nope|never ?mind|cancel)\b[\s\S]{0,16}$/i.test(text); if (!yes && !no) { settleSure(); return false; } say(text); settleSure(); if (yes) cheat(true); else print('~~ Cheat mode stays off.'); return true;
}
function settleSure() { sure?.querySelectorAll('button').forEach((b) => { b.disabled = true; }); sure = null; }
async function askSure() {
  print('!! Are you sure? Spoilers await.'); const mine = token; await drained(); if (mine !== token || !game) return; settleSure(); const w = el('div', 'ln ref sure'), b = (t, on) => { const x = el('button', '', t); x.type = 'button'; x.onclick = () => { settleSure(); if (busy) return; if (on) cheat(true); else print('~~ Cheat mode stays off.'); }; w.append(x); }; b('Yes', true); b('No', false); sure = w; out.append(w); toEnd();
}
const IDEAS = ['Go to the DMT realm', 'Try hacking from the DMT realm into the realm beyond it', 'Fly an alien reproduction vehicle over New York City at night', 'Go to the base in Antarctica', 'Step inside a soldier\'s memory of the night of the Roswell crash', 'Ride the maglev from Groom Lake to the deep base under Denver', 'Stand on the bridge of a Space Force destroyer near the rings of Saturn'];
function ideas() { // things to try, to click: they stay in the text, and "cheat mode" brings them back
  print('Things to try, or ask for anything else:'); const mine = token; drained().then(() => { if (mine !== token || !game) return; for (const x of IDEAS) { const w = el('div', 'ln ref'), b = el('button', '', x); b.type = 'button'; b.onclick = () => { if (!busy) submit(x); }; w.append(b); out.append(w); } toEnd(); });
}
function cheat(on) {
  if (!game || !!game.cheat === on) return; const s = game.state; if (on) { game.cheat = { clearance: s.clearance, trace: s.trace, next: s.next || [] }; s.clearance = 9; s.trace = 0; s.next = ['what is really going on here?', 'list everywhere I can go', 'take me to the deepest level']; print('## CHEAT MODE ON\nClearance 9, and nobody is tracing you. Go anywhere, be anything, do anything at all, however impossible, or ask what is true. The game will make it happen.\n~~ Type "cheat mode off" whenever you want to play on normally.'); ideas(); play('contact'); }
  else { const c = game.cheat; game.cheat = null; s.clearance = c.clearance; s.trace = c.trace; s.next = c.next; print('~~ Cheat mode is off. Your old clearance is back. What you did, found and learned stays.'); }
  renderState(); renderNext(); save(); toEnd();
}

// One reply. If Claude needs something from long ago it asks the archive first, out of
// the player's sight, and then writes the reply with the answer in front of it.
// When Claude asks us to slow down, the turn waits and tries again by itself, and everything
// in the background keeps quiet for a few minutes, so the player comes first.
const pace = { rest: [12, 25], quiet: 0 }, easy = () => Date.now() < pace.quiet, slow = (e) => { if (e?.code === 'rate_limited') pace.quiet = Date.now() + 240000; };
async function reply(content, onText) {
  let extra = '', waits = 0; const mine = token;
  for (let pass = 0; ; pass++) {
    let head = '', asked = '', live = false;
    const take = (d) => { if (asked) return; if (live) return onText(d); head += d; const t = head.trimStart(); if (!t || '@@lookup '.startsWith(t.slice(0, 9))) return; const m = /^@@lookup\s+(.*)\n/.exec(t); if (m) { asked = m[1].trim(); brain.stop(); } else if (!/^@@lookup\s/.test(t)) { live = true; onText(head); } };
    try { await brain.turn(game, content, take, extra); } catch (e) { slow(e); if (!asked) { if (e?.code !== 'rate_limited' || head.trim() || waits >= pace.rest.length) throw e; const until = performance.now() + pace.rest[waits++] * 1000; while (performance.now() < until) { if (mine !== token) throw e; waitNote = `Claude is busy. Trying again in ${Math.ceil((until - performance.now()) / 1000)} s`; await nap(250); } waitNote = ''; if (mine !== token) throw e; pass -= 1; continue; } }
    if (!live && !asked) { asked = /^\s*@@lookup\s+(.+)/.exec(head)?.[1].trim() || ''; if (!asked) { onText(head); return; } } if (!asked) return;
    if (pass >= 2) throw Object.assign(new Error('still looking'), { code: 'upstream' }); extra += found(game, asked);
  }
}

// The picture is compared with the words, and put right where they differ. What is put right
// also goes into the record, so the story engine knows what is really on the monitor.
function amend(tab, up) {
  if (up.camera && (tab.data.auto || tab.data.camera?.live)) delete up.camera; if (!Object.keys(up).length) return false; if (game.log[game.log.length - 1]?.role !== 'assistant') return false; up = { on: tab.title, ...up }; run('update', JSON.parse(JSON.stringify(up))); inscribe(game.log.length - 1, up); flushPlaces(); save(); return true;
}
function inscribe(at, up) { // what a picture became belongs to the reply it came with
  const m = game.log[at]; if (m?.role !== 'assistant') return; const line = `@@update ${JSON.stringify(up)}`; m.content = `${m.content.replace(/\s+$/, '')}\n${line}\n`; game.fixes = [...(game.fixes || []), { at, line }].slice(saves.kind === 'files' ? -800 : -60); saves.amended(game, at);
}

// The words are finished: now the pictures they ask for are drawn, from the words alone.
async function sketch(job, words, others, asked = '', signal) {
  const tab = job.kind === 'photo' ? null : [...tabs].reverse().find((t) => t.kind === 'feed' && same(t.title, job.title)); if (job.kind === 'change' && (!tab || tab.data.scene !== 'build' || tab.data.pending || tab.data.recorded)) return null;
  const atlas = game.atlas || [], here = atlas.filter((p) => same(p.name, job.title) || (job.ask.cam && p.feed.includes(JSON.stringify(job.ask.cam)))), before = job.kind === 'feed' ? [...new Set([...here, ...recall(game, `${job.title} ${asked}`)])].filter((p) => p.feed && !bare(JSON.parse(p.feed))).slice(-2) : [];
  const brief = drawBrief(job, { words, others, before, now: tab?.data, where: [game.state.node, game.state.place].filter(Boolean).join('. ').slice(0, 700) }), mine = token;
  for (let i = 0; i < 3 && mine === token && !signal?.aborted; i++) { const grows = (text) => { if (mine === token && !signal?.aborted) { const t = tab || (job.kind === 'feed' && [...tabs].reverse().find((x) => x.kind === 'feed' && same(x.title, job.title))); if (t) t.got = Math.max(t.got || 0, text.length); } }; try { const up = readDraw(await brain.draw(brief, grows, signal), job); if (up) return up; console.warn('picture could not be read'); } catch (e) { if (signal?.aborted) return null; slow(e); console.warn('picture not drawn', e?.code || e); if (e?.code !== 'rate_limited' && e?.code !== 'upstream') return null; await nap(e.code === 'rate_limited' ? 12000 * (i + 1) : 1500); } } return null;
}
function deliver(job, up, tab, at) {
  if (job.kind === 'photo') { const photo = up ? { ...job.ask, ...up } : { ...job.ask, failed: true }; if (tab) { tab.data.photo = photo; delete tab.data.photoData; keep(tab); if (active === tab) show(tab); } if (up) inscribe(at, { on: job.title, photo }); save(); return; }
  if (tab) tab.drawing = false; if (!up) { if (job.kind === 'feed' && tab) { tab.data.pending = 'failed'; waits(tab); } return; } if (up.camera && job.kind === 'change' && (tab?.data.auto || tab?.data.camera?.live)) delete up.camera;
  if (tab) { seen = []; updateFeed(JSON.parse(JSON.stringify(up)), tab); } else if (job.kind === 'feed') seen = [{ ...job.ask, ...up }]; const list = seen; seen = []; if (keeping) list.forEach((d) => { const e = remember(game, d, false, when()); if (e?.isNew) { delete e.isNew; record(game, 'place', e.name, `place:${e.name}`, when()); } }); if (at >= 0) inscribe(at, { on: job.title, ...up }); save(); badge();
}
async function illustrate(raw, at, asked, turned, signal) { // true if the picture in view was drawn and checked here
  const mine = token, list = brain.draw ? commissions(raw, known, game.watching).slice(0, 4) : [], words = prose(raw), gone = () => mine !== token || signal?.aborted; let did = false;
  await Promise.all(list.map(async (job) => { // all at once
    const others = list.filter((x) => x !== job && x.kind === 'feed').map((x) => x.title), up = job.kind === 'change' && !(await turned) ? null : await sketch(job, words, others, asked, signal), now = await turned; if (gone() || !now) return;
    const kind = job.kind === 'photo' ? 'doc' : 'feed', tab = now.find((t) => t.kind === kind && same(t.title, job.title)) || [...tabs].reverse().find((t) => t.kind === kind && same(t.title, job.title)); deliver(job, up, tab, at); if (up && kind === 'feed' && tab) { if (tab === active && !busy) { did = true; await proof(raw, tab); } else tab.check = raw; }
  })); return did;
}
async function repaint(tab, words = null, change = '') { // a picture that never came, or one that a timed event brings
  if (tab.drawing || !brain.draw || !game) return; const mine = token, at = words === null ? tab.entry : -1; tab.drawing = true; if (tab.data.pending) { tab.data.pending = true; waits(tab); }
  const job = change ? { kind: 'change', title: tab.title, ask: { change } } : { kind: 'feed', title: tab.title, ask: { ...tab.data, pending: undefined } }, up = await sketch(job, words ?? prose(game.log[at]?.content || ''), []); if (mine === token) deliver(job, up, tab, at);
}
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
async function frames(tab) { // two frames a second apart, as the player sees them, or nothing while they are zoomed in or looking elsewhere
  for (let i = 0; i < 24 && !(tab.ok === true && performance.now() - tab.at > 1500); i++) await nap(250); const out = [], shows = () => active === tab && tab.ok === true && scene3d?.settled && !document.hidden && scene3d && straight();
  for (let i = 0; i < 2; i++) { if (i) await nap(900); if (!shows()) return out; const c = el('canvas'); c.width = 768; c.height = 480; c.getContext('2d').drawImage(scene3d.canvas, 0, 0, 768, 480); const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82)); if (b) out.push(b); } return out;
}
const checks = { done: 0, fixed: 0, failed: '' }; // since the page was opened; the Games window shows it
async function proof(raw, tab = active) {
  const others = [...raw.matchAll(/^@@feed\s+(\{.*\})\s*$/gm)].map((x) => { try { const o = JSON.parse(x[1]); return str(o.title || o.cam || o.scene, 60); } catch { return ''; } }).filter((x) => x && x !== tab?.title), words = prose(raw), mine = token, turn = game.turn; if (!tab || tab.kind !== 'feed' || tab.data.pending || tab.data.recorded || !GL_SCENES.has(tab.data.scene) || game.over) return; const here = () => mine === token && turn === game.turn && !busy && active === tab && tabs.includes(tab); const later = () => { if (mine === token && active !== tab && !tab.retried) { tab.retried = true; tab.check = raw; } };
  if (!/^@@(feed|update)\b/m.test(raw) && !(words.length > 60 && !/^@@(doc|figure)\b/m.test(raw))) return;
  try {
    const quick = settled(tab.data, others.length ? '' : words, raw); await nap(0); if (quick && here()) amend(tab, quick); if (!brain.look || easy()) return;
    for (let pass = 0; pass < 2; pass++) { if (pass) await nap(1800); const shots = await frames(tab); if (!here()) return later(); if (pass && !shots.length) return; const got = readProof(await brain.look(proofBrief(tab.data, words, pass > 0, others), shots)); if (!pass) checks.done += 1; if (!got?.update) return; if (!here()) return later(); if (!amend(tab, got.update)) return; if (!pass) checks.fixed += 1; if (got.wrong.length) console.info('picture corrected:', got.wrong.join(' | ')); }
  } catch (e) { slow(e); if (!busy) checks.failed = str(e?.code || 'error', 40); console.warn('picture check skipped', e?.code || e); }
}

let planning = false, writing = false;
async function offstage() { if (easy()) return; await think(); if (!easy()) await chronicle(); } // between turns, one call after the other
async function chronicle() { // turns are folded into chapters well before they leave Claude's view
  const g = game, job = !writing && g && chapterDue(g); if (!job) return; writing = true;
  try { const text = await brain.chapter(chapterBrief(g, job)); if (addChapter(g, job, text || '')) { if (g === game) save(); } } catch (e) { slow(e); console.warn('chapter skipped', e); } writing = false;
}
async function think() { // the showrunner, in the background
  if (planning || !planDue(game)) return; planning = true; const g = game, act = g.state.act, turn = g.turn;
  try { const text = await brain.plan(composeBrief(g)); if (text && g === game) { g.plan = { text: str(text, 9000), turn, act, delivered: false }; save(); } } catch (e) { slow(e); console.warn('plan skipped', e); if (g === game) g.plan = { text: g.plan?.text || '', turn, act, delivered: true }; }
  planning = false;
}

/* ---------- input ---------- */
const cmd = $('cmd');
function mirror() { const v = cmd.value, i = cmd.selectionStart ?? v.length, u = el('u', '', v[i] || '\u00a0'); $('mirror').replaceChildren(v.slice(0, i), u, v.slice(i + 1)); }
cmd.addEventListener('input', () => { mirror(); toEnd(); }); document.addEventListener('selectionchange', () => { if (document.activeElement === cmd) mirror(); });
cmd.addEventListener('keydown', (e) => { if (e.key.length === 1) play('key'); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); hi = clamp(hi + (e.key === 'ArrowUp' ? -1 : 1), 0, history.length); cmd.value = history[hi] || ''; cmd.setSelectionRange(cmd.value.length, cmd.value.length); mirror(); } });
$('ask').addEventListener('submit', (e) => { e.preventDefault(); submit(cmd.value); });
term.addEventListener('click', (e) => { if (!getSelection().toString() && !e.target.closest('button')) cmd.focus({ preventScroll: true }); });
document.addEventListener('keydown', (e) => { if (queue.length && /^(Enter| |Escape)$/.test(e.key) && $('ask').classList.contains('busy')) { hurry = true; e.preventDefault(); }
  if (e.key === 'Escape' && !$('book').hidden) nb.close(); });
let sound = true; $('btn-sound').onclick = () => { sound = !sound; setMuted(!sound); $('btn-sound').textContent = sound ? 'Sound on' : 'Sound off'; $('btn-sound').setAttribute('aria-pressed', sound); };

/* ---------- saved games ---------- */
let mineLock = null;
async function claim(id) { // one tab per game, so two of them never write over each other
  mineLock?.(); mineLock = null; if (!navigator.locks) return true;
  return new Promise((ok) => { navigator.locks.request(`omega-${id}`, { ifAvailable: true }, (l) => { if (!l) return ok(false); return new Promise((r) => { mineLock = r; ok(true); }); }).catch(() => ok(true)); });
}
const gnote = (t) => { $('g-note').textContent = t; };
const HOME = { browser: 'Every turn is kept in this browser. Save a game to a file to have a copy of your own, or to move it to another computer.', files: 'Every turn is kept as a file in the sessions folder, one folder for each game.', none: 'This browser is not letting the page keep games. Save yours to a file before you leave.' };
async function openGame(id) {
  await saves.settled(); if (!(await claim(id))) { if (game) claim(game.id); return gnote('That game is already open in another tab.'); }
  const g = await saves.load(id).catch((e) => console.warn(e)); if (!g) return gnote('That game could not be read.'); $('games').close(); resume(g);
}
let downloads = window.claude?.use ? null : { save: async ({ filename, data }) => { const a = el('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); } };
window.claude?.use?.('downloads').then((d) => { downloads = d; if ($('games').open) listGames(); });
async function give(g, kind) {
  const filename = fileName(g, kind === 'text' ? 'md' : 'json'), data = kind === 'text' ? transcript(g) : toFile(g);
  try { await downloads.save({ filename, data }); gnote(`Saved as ${filename}.`); } catch (e) { console.warn('file', e); if (e?.code !== 'declined') gnote('The file could not be saved here. Try again, or open the page in a browser.'); }
}
const twice = (b, ask, f) => { const t = b.textContent; b.onclick = () => { if (b.dataset.sure) return f(); b.dataset.sure = 1; b.textContent = ask; setTimeout(() => { delete b.dataset.sure; b.textContent = t; }, 4000); }; };
async function listGames() {
  const all = await saves.list().catch(() => []), box = $('g-list'), btn = (t, f, cls) => { const b = el('button', cls, t); b.type = 'button'; b.onclick = f; return b; };
  box.replaceChildren(...all.map((m) => {
    const row = el('article', 'g-row'), open = game?.id === m.id, name = el('input'); name.value = m.title || m.goal || 'Untitled game'; name.maxLength = 80; name.setAttribute('aria-label', 'Name of this game');
    const whole = async () => (open ? game : saves.load(m.id));
    name.onchange = async () => { const g = await whole(); if (!g) return; g.title = name.value.trim(); saves.save(g); gnote('Renamed.'); };
    const acts = el('div', 'g-acts'), del = btn('Delete', null); twice(del, 'Delete for good?', async () => { await saves.remove(m.id); gnote('Deleted.'); listGames(); });
    acts.append(open ? el('span', 'dim', 'playing now') : btn('Resume', () => openGame(m.id), 'main')); if (downloads) acts.append(btn('Save to a file', async () => give(await whole(), 'game')), btn('Save as text', async () => give(await whole(), 'text'))); if (!open) acts.append(del);
    row.append(name, el('p', 'dim', `${m.turns} ${m.turns === 1 ? 'turn' : 'turns'}, ${m.node}, ${new Date(m.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${m.over ? ', ended' : ''}`), acts); return row;
  })); if (!all.length) box.append(el('p', 'dim', 'No saved games yet. A game is kept from its first turn.'));
}
async function showGames() { $('g-checks').textContent = `${checks.done || checks.failed ? ` Pictures checked against the words: ${checks.done}, corrected: ${checks.fixed}.` : ''}${checks.failed ? ` Last check failed: ${checks.failed}.` : ''}`; gnote(HOME[saves.kind]); if (!$('games').open) $('games').showModal(); await saves.settled(); await listGames(); }
$('btn-games').onclick = $('games-open').onclick = showGames; $('g-close').onclick = () => $('games').close();
$('g-new').onclick = () => { if (saves.kind === 'none' && game?.log.length && !$('g-new').dataset.sure) { $('g-new').dataset.sure = 1; return gnote('This game is not being kept here. Save it to a file first, or press New game again to leave it.'); } delete $('g-new').dataset.sure; $('games').close(); begin(); };
$('g-load').onclick = $('load-file').onclick = () => $('g-file').click();
$('g-file').onchange = async () => {
  const f = $('g-file').files[0]; $('g-file').value = ''; if (!f) return; if (!$('games').open) await showGames();
  try { const g = fromFile(await f.text()); await saves.add(g); await listGames(); gnote(`Loaded: ${g.title || g.state.goal || 'a game'}, ${g.log.length / 2} turns. Press Resume to play it.`); } catch (e) { console.warn('load', e); gnote('That file is not a saved Omega game, or it is damaged.'); }
};
saves.onTrouble((e) => { const w = $('unsaved'); w.hidden = !e; });

/* ---------- start ---------- */
function reset() { token++; hush(); lastMsg = null; brain.stop?.(); disarm(); nextEvents = []; queue.length = 0; idle.splice(0).forEach((r) => r()); cur = null; hold = 0; busy = turning = false; planning = false; tabs = []; active = cam = null; claimed = false; opened = []; seen = []; stills.clear(); trayOpen = ''; keeping = true; rebuilt = false; nb.reset(); motor(false); setPlace(null); out.replaceChildren(); waiting(false); view.replaceChildren(); $('monitor').hidden = true; $('stage').classList.remove('open'); $('ask').classList.remove('busy'); }
function enter() { cancelAnimationFrame(coverRaf); $('cover').hidden = true; $('app').hidden = false; startAudio(); }
async function begin() { save(); reset(); game = newGame(); claim(game.id); history.length = 0; busy = true; renderState(); badge(); enter(); $('ask').classList.add('busy'); const mine = token; print(bootText(game)); await drained(); if (mine !== token) return; busy = false; $('ask').classList.remove('busy'); renderNext(); toEnd(); mirror(); cmd.focus(); }
const RECENT = 30; // turns put back on the screen; the notebook holds the rest
async function resume(g) {
  reset(); game = g; turning = true; enter(); g.state.goal ||= 'Pick up where you left off.'; const fresh = !g.book; keeping = rebuilt = fresh; if (fresh) { g.book = blankBook(); g.atlas = []; } (g.atlas || []).forEach((p) => p.thumb && stills.set(p.name, p.thumb)); const turns = g.log.length / 2, first = fresh ? 0 : Math.max(0, g.log.length - RECENT * 2); if (fresh) g.turn = 0; const keep = JSON.parse(JSON.stringify({ state: g.state, ...(fresh ? {} : { evidence: g.evidence }), chat: g.chat || null, sinceFeed: g.sinceFeed, over: g.over })); instant = true; g.chat = null; if (!first) print(bootText(g)); else { print(`~~ The latest ${RECENT} of ${turns} turns.`); const l = el('div', 'ln ref'), b = el('button', '', '[ read everything before this ]'); b.type = 'button'; b.onclick = () => nb.open('record', first / 2); l.append(b); out.append(l); }
  g.log.forEach((m, i) => { if (i < first) return; if (m.role === 'user') { if (fresh) emit({ type: 'do', name: 'turn', value: i / 2 + 1 }); const t = /<player>([\s\S]*)<\/player>/.exec(m.content), w = /an @@update changes ("(?:[^"\\]|\\.)*")/.exec(m.content); let on = ''; try { on = w ? JSON.parse(w[1]) : ''; } catch { /* none */ } emit({ type: 'do', name: 'watching', value: on }); emit({ type: 'do', name: 'entry', value: i + 1 }); emit({ type: 'line', voice: 'you' });  emit({ type: 'text', text: `> ${t ? t[1] : ''}` }); emit({ type: 'newline' }); } else { print(m.content); (g.events || []).filter((e) => e.after === i + 1).forEach((e) => print(e.text)); } });
  const mine = token; await drained(); if (mine !== token) return; instant = false; turning = false; entry = -1; hold = 0; nextEvents = []; Object.assign(game, keep); if (active?.data.pending) setTimeout(() => active?.data.pending && repaint(active)); game.turn = turns; if (fresh) { flushPlaces(); settle(game); game.book.fresh = 0; save(); } keeping = true; rebuilt = false; seen = []; renderState(); badge(); mirror(); toEnd(); cmd.focus(); if (game.life?.down) { const b = el('button', '', 'Wake up'); b.type = 'button'; b.onclick = () => { if (game.life.down) submit('wake up'); }; ([...document.querySelectorAll('.death')].pop() || out).append(b); toEnd(); } else if (!game.over) print(`~~ line restored.${game.state.known ? `\nWhere you were: ${game.state.known}` : ''}`);
}
let coverRaf = 0;
{ // the cover: a live feed, before you are supposed to have one
  // A copy can't look anything up elsewhere, so it asks the original page, which knows the newest version.
  const HOME_PAGE = 'https://claude.ai/artifact/KMMxQcDxSNU92UaYq5ySiC', mineIs = /[\d.]+/.exec(document.querySelector('.version').textContent)[0], num = (v) => v.split('.').reduce((n, x) => n * 1000 + Number(x), 0), note = $('upgrade'), tell = (b, t) => { note.replaceChildren(el('b', '', b), ` ${t}`); note.hidden = false; };
  const from = /^#from-(\d+)-(\d+)-(\d+)$/.exec(location.hash)?.slice(1).join('.'); if (from) { if (num(from) < num(mineIs)) tell(`Your copy is version ${from}. The newest is ${mineIs}.`, 'To get it, press Duplicate at the top of this page, then start a new game in the fresh copy.'); else tell(`Your copy is up to date.`, `Version ${from} is the newest there is.`); }
  document.querySelectorAll('.newer').forEach((a) => {
    a.href = `${HOME_PAGE}#from-${mineIs.replaceAll('.', '-')}`; const made = new Date(`${a.dataset.date}T12:00`); if (Date.now() - made > 14 * 864e5) a.textContent = `This copy is from ${made.toLocaleDateString([], { day: 'numeric', month: 'long' })}. Is there a newer version?`;
    if (!window.claude?.use) a.onclick = async (e) => { e.preventDefault(); $('games').close(); try { const v = JSON.parse(await (await fetch('https://raw.githubusercontent.com/novaspivack/omega_system/main/package.json', { cache: 'no-store' })).text()).version; if (num(v) > num(mineIs)) tell(`Version ${v} is out. This is ${mineIs}.`, 'To get it, stop the server, run "git pull" and "npm install" in the game\'s folder, and start it again.'); else tell('You have the newest version.', `This is ${mineIs}.`); } catch { tell('GitHub could not be reached.', 'Try again when you are online.'); } if ($('cover').hidden) print(`~~ ${note.textContent}`); };
  });
  brain.able?.().then((yes) => { $('visitor').hidden = yes; $('connect').hidden = !yes; });
  $('connect').onclick = () => begin(); const [latest] = await saves.list().catch(() => []); if (latest) { $('resume').hidden = $('games-open').hidden = false; $('resume').onclick = async () => { await openGame(latest.id); if (!game) showGames(); }; }
  const c = $('cover-cv'), gl = new SceneGL(c, 480), pick = [{ scene: 'hangar', craft: 'saucer', crew: 3, light: 'dim', count: 1 }, { scene: 'hangar', craft: 'triangle', crew: 2, light: 'dim', count: 2 }, { scene: 'vista', place: 'moon', structure: 'spires', figure: true }, { scene: 'hangar', craft: 'orb', crew: 4, light: 'dim' }][Math.floor(Math.random() * 4)]; let prev = 0, m = [0, 0];
  addEventListener('pointermove', (e) => { m = [e.clientX / innerWidth * 2 - 1, 0]; }); const loop = (t) => { coverRaf = requestAnimationFrame(loop); if (t - prev < 40) return; const dt = t - prev; prev = t; gl.draw({ ...pick, anomaly: .08 }, t / 1000 + 9, m); if (dt < 1000) gl.pace(dt); if (calm) cancelAnimationFrame(coverRaf); }; if (!gl.dead) coverRaf = requestAnimationFrame(loop);
}
requestAnimationFrame(pump);
if (location.hostname === 'localhost') window.__omega = { print, pace, get game() { return game; }, get feed() { return active?.data; }, get scene() { return scene3d; } }; // for local testing
