// Saved games. Each game is kept apart, with every turn in full. On claude.ai they live in
// this browser's own database; with the local server they are plain files in sessions/.
import { newGame } from './director.js';
import { blankBook } from './notebook.js';
import { shelf, turnText } from './archive.js';

const about = (g) => ({ id: g.id, title: g.title || '', goal: g.state.goal, node: g.state.node, turns: Math.floor(g.log.length / 2), started: g.started, at: Date.now(), over: !!g.over });
const head = (g) => ({ ...g, log: undefined });
const pairs = (g, from) => { const out = []; for (let i = from * 2; i + 1 < g.log.length; i += 2) out.push({ u: g.log[i].content, a: g.log[i + 1].content }); return out; };
// Turns are written once and never changed; corrections made to a picture afterwards are kept beside them and put back here.
const whole = (h, turns) => { if (!h || !turns.length) return null; const log = turns.flatMap((t) => [{ role: 'user', content: t.u }, { role: 'assistant', content: t.a }]); for (const f of Array.isArray(h.fixes) ? h.fixes : []) { const m = log[f?.at]; if (m?.role === 'assistant' && typeof f.line === 'string' && !m.content.includes(f.line)) m.content = `${m.content.replace(/\s+$/, '')}\n${f.line}\n`; } return { ...h, log }; };

/* ---------- where they are kept ---------- */
const done = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function browser() {
  const o = indexedDB.open('omega', 1); o.onupgradeneeded = () => { const d = o.result; d.createObjectStore('list', { keyPath: 'id' }); d.createObjectStore('heads', { keyPath: 'id' }); d.createObjectStore('turns', { keyPath: ['id', 'n'] }); };
  const db = await Promise.race([done(o), new Promise((_, no) => setTimeout(() => no(new Error('too slow')), 4000))]), span = (id) => IDBKeyRange.bound([id, 0], [id, Infinity]); db.onversionchange = () => db.close();
  const write = (f) => new Promise((ok, no) => { const t = db.transaction(['list', 'heads', 'turns'], 'readwrite'); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('not saved')); f((n) => t.objectStore(n)); });
  return {
    kind: 'browser', list: () => done(db.transaction('list').objectStore('list').getAll()),
    async load(id) { const t = db.transaction(['heads', 'turns']); const [h, l] = await Promise.all([done(t.objectStore('heads').get(id)), done(t.objectStore('turns').getAll(span(id)))]); return whole(h, l); },
    async put(g, from) { await write((s) => { s('list').put(about(g)); s('heads').put(JSON.parse(JSON.stringify(head(g)))); pairs(g, from).forEach((t, i) => s('turns').put({ id: g.id, n: from + i + 1, ...t })); }); return Math.floor(g.log.length / 2); },
    remove: (id) => write((s) => { s('list').delete(id); s('heads').delete(id); s('turns').delete(span(id)); }),
  };
}
async function files() {
  const call = async (path, method = 'GET', body) => { const r = await fetch(`/api/games${path}`, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) }); const o = await r.json().catch(() => null); if (!o || (!r.ok && r.status !== 409)) throw new Error(`games: ${r.status}`); return o; };
  if (!Array.isArray(await call(''))) throw new Error('no local server');
  return {
    kind: 'files', list: () => call(''), async load(id) { const o = await call(`/${id}`); return whole(o.head, o.turns); }, remove: (id) => call(`/${id}`, 'DELETE'),
    async put(g, from) { const text = shelf(g).turns, send = (n) => call(`/${g.id}`, 'POST', { about: about(g), head: head(g), from: n, turns: pairs(g, n).map((t, i) => ({ ...t, text: turnText(text[n + i]) })) }); let r = await send(from); if (r.have !== undefined) r = await send(r.have); return Math.floor(g.log.length / 2); },
  };
}
function nowhere() { const m = new Map(); return { kind: 'none', list: async () => [...m.values()].map((g) => about(g)), load: async (id) => m.get(id) || null, put: async (g) => { m.set(g.id, g); return 0; }, remove: async (id) => void m.delete(id) }; }

export async function openSaves() {
  let s = null; if (!window.claude?.use) try { s = await files(); } catch { /* not the local server */ }
  if (!s) try { s = await browser(); await s.list(); } catch (e) { console.warn('no saved games here', e); s = nowhere(); }
  const have = new WeakMap(), redo = new WeakMap(), dirty = new Set(); let writing = null, trouble = () => {};
  const flush = async () => { while (dirty.size) { const [g] = dirty; dirty.delete(g); const from = Math.min(have.get(g) || 0, redo.get(g) ?? Infinity); redo.delete(g); try { have.set(g, await s.put(g, from)); trouble(null); } catch (e) { console.warn('save failed', e); trouble(e); } } writing = null; };
  await old(s);
  return {
    amended(g, at) { if (s.kind === 'browser') redo.set(g, Math.min(redo.get(g) ?? Infinity, Math.floor(at / 2))); }, // a stored reply was added to: write that turn again
    kind: s.kind, list: async () => (await s.list()).sort((a, b) => b.at - a.at), remove: (id) => s.remove(id),
    save(g) { if (g?.log.length) { dirty.add(g); writing ||= flush(); } }, settled: () => writing || Promise.resolve(), onTrouble(f) { trouble = f; },
    async load(id) { const g = await s.load(id); if (g) have.set(g, Math.floor(g.log.length / 2)); return g; },
    async add(g) { const ids = (await s.list()).map((x) => x.id); if (ids.includes(g.id)) { g.id = newGame().id; g.title = `${g.title || g.state.goal || 'Game'} (copy)`.slice(0, 80); } have.set(g, await s.put(g, 0)); return g.id; },
  };
}
// Before this version there was one game, in localStorage. Move it over, check it, then let go of the old copy.
async function old(s) {
  try {
    const K = 'omega.save.v1', g = JSON.parse(localStorage.getItem(K)); if (!g?.log?.length || s.kind === 'none') return;
    if (!(await s.list()).some((x) => x.id === g.id)) await s.put(g, 0); const back = await s.load(g.id); if (back?.log.length >= g.log.length - 1) localStorage.removeItem(K);
  } catch (e) { console.warn('old save not moved', e); }
}

/* ---------- a game as one file ---------- */
export const toFile = (g) => JSON.stringify({ format: 'omega-game', version: 1, saved: new Date().toISOString(), game: g });
export const fileName = (g, ext) => `omega-${(g.title || g.state.goal || 'game').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'game'}-turn-${Math.floor(g.log.length / 2)}.${ext}`;
export function fromFile(text) { // somebody else may have made or edited it: take only what fits
  const o = JSON.parse(text), x = o?.format === 'omega-game' ? o.game : null; if (!x || !Array.isArray(x.log)) throw new Error('not a saved game');
  const S = (v, n = 4000) => (typeof v === 'string' ? v.slice(0, n) : ''), N = (v, a, b, d = a) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d), O = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), L = (v) => (Array.isArray(v) ? v : []), T = (v) => N(v, 0, 9e15, 0), base = newGame(), s = O(x.state), log = [];
  for (let i = 0; i + 1 < x.log.length; i += 2) { const [u, a] = [x.log[i], x.log[i + 1]]; if (u?.role !== 'user' || a?.role !== 'assistant' || !S(u.content, 9e6) || !S(a.content, 9e6)) throw new Error('damaged'); log.push({ role: 'user', content: u.content }, { role: 'assistant', content: a.content }); } if (!log.length) throw new Error('empty');
  const at = (v) => ({ turn: T(v.turn), at: T(v.at), node: S(v.node, 80) || null }), list = (v, f) => L(v).map((y) => f(O(y))).filter(Boolean);
  const g = { ...base, id: /^[0-9a-f]{24}$/.test(x.id) ? x.id : base.id, title: S(x.title, 80), seed: N(x.seed, 0, 2 ** 31), spine: S(x.spine, 20000) || undefined, boot: S(x.boot, 8000) || undefined, started: T(x.started) || Date.now(), turn: log.length / 2, sinceFeed: T(x.sinceFeed), recent: L(x.recent).map((v) => S(v, 200)).slice(0, 4), over: x.over === true, log, cheat: x.cheat && typeof x.cheat === 'object' ? { clearance: N(x.cheat.clearance, 0, 9), trace: N(x.cheat.trace, 0, 100), next: L(x.cheat.next).map((v) => S(v, 60)).filter(Boolean).slice(0, 3) } : null, hints: S(x.hints?.goal) ? { goal: S(x.hints.goal, 120), n: Math.round(N(x.hints.n, 0, 99)), turn: T(x.hints.turn) } : undefined,
    lean: Object.fromEntries(Object.keys(base.lean).map((k) => [k, T(O(x.lean)[k])])), chat: S(x.chat?.name, 40) ? { name: S(x.chat.name, 40), role: S(x.chat.role, 60), being: x.chat.being === true } : null,
    state: { ...base.state, clearance: N(s.clearance, 0, 9), trace: N(s.trace, 0, 100), act: N(s.act, 1, 5), keys: N(s.keys, 0, 2), prompt: S(s.prompt, 48) || 'omega>', node: S(s.node, 60) || base.state.node, goal: S(s.goal, 240), known: S(s.known, 900), place: S(s.place, 900), notes: S(s.notes, 1400), open: L(s.open).map((v) => S(v, 240)).filter(Boolean).slice(0, 5), next: L(s.next).map((v) => S(v, 240)).filter(Boolean).slice(0, 3) },
    life: { left: Math.round(N(x.life?.left, 0, 9, 3)), deaths: T(x.life?.deaths), cells: T(x.life?.cells), at: S(x.life?.at?.name) ? { name: S(x.life.at.name, 60), node: S(x.life.at.node, 60) } : base.life.at, down: S(x.life?.down?.how) ? { how: S(x.life.down.how, 300), bed: x.life.down.bed === true, from: S(x.life.down.from, 60), name: S(x.life.down.name, 60), node: S(x.life.down.node, 60), left: N(x.life.down.left, 0, 9) } : null },
    ills: list(x.ills, (v) => S(v.name) && { name: S(v.name, 50), kind: ['ill', 'mad', 'sight'].includes(v.kind) ? v.kind : 'sight', strength: Math.round(N(v.strength, 1, 3)), does: S(v.does, 300), until: S(v.until, 200), turn: T(v.turn), marks: L(v.marks).map((m) => ({ text: S(m?.text, 60), x: N(m?.x, 0, 1, 0.5), y: N(m?.y, 0, 1, 0.5) })).filter((m) => m.text).slice(0, 6) }).slice(0, 3),
    deeds: list(x.deeds, (v) => S(v.who) && { who: S(v.who, 60), kind: S(v.kind, 20), how: S(v.how, 240), seen: S(v.seen, 200), turn: T(v.turn), node: S(v.node, 60) }),
    battle: S(x.battle?.foe) ? { robot: S(x.battle.robot, 24), foe: S(x.battle.foe, 40), armour: Math.round(N(x.battle.armour, 1, 20, 10)), armourMax: Math.round(N(x.battle.armourMax, 4, 20, 10)), strength: Math.round(N(x.battle.strength, 1, 60, 10)), strengthMax: Math.round(N(x.battle.strengthMax, 2, 60, 10)), tools: L(x.battle.tools).map((v) => S(v, 28)).filter(Boolean).slice(0, 4), round: Math.round(N(x.battle.round, 0, 999)) } : null,
    powers: list(x.powers, (p) => S(p.name) && S(p.does) && { name: S(p.name, 60), kind: S(p.kind, 20), does: S(p.does, 300), limit: S(p.limit, 200), from: S(p.from, 80), gone: S(p.gone, 80), ...at(p) }).slice(0, 100),
    evidence: list(x.evidence, (e) => S(e.id) && S(e.title) && { id: S(e.id, 50), title: S(e.title, 80), detail: S(e.detail, 400), links: L(e.links).map((v) => S(v, 50)), ...at(e) }),
    lore: list(x.lore, (v) => S(v.name) && S(v.is) && { name: S(v.name, 60), kind: S(v.kind, 20) || 'thing', is: S(v.is, 500), fits: S(v.fits, 200), next: S(v.next, 240), done: S(v.done, 160), turn: T(v.turn), last: T(v.last) }).slice(-400),
    atlas: list(x.atlas, (p) => S(p.name) && { name: S(p.name, 60), about: S(p.about, 900), caption: S(p.caption, 200), feed: S(p.feed, 9000), thumb: /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.thumb) ? p.thumb : undefined, ...at(p), node: S(p.node, 80) || 'Area 51' }),
    chapters: list(x.chapters, (c) => S(c.story) && { level: N(c.level, 0, 9), from: T(c.from), to: T(c.to), story: S(c.story, 2400), hidden: S(c.hidden, 1200), folded: c.folded === true }),
    events: list(x.events, (e) => S(e.text) && { after: T(e.after), text: S(e.text) }), plan: S(x.plan?.text) ? { text: S(x.plan.text, 9000), turn: T(x.plan.turn), act: N(x.plan.act, 1, 5), delivered: x.plan.delivered === true } : null };
  if (!x.book) return g; const b = O(x.book), K = new Set(['document', 'drawing', 'photograph', 'screen']);
  g.book = { ...blankBook(), notes: S(b.notes, 6000), files: list(b.files, (f) => K.has(f.kind) && S(f.title) && { id: S(f.id, 40), kind: f.kind, title: S(f.title, 90), data: O(f.data), ...at(f) }), people: list(b.people, (p) => S(p.name) && { name: S(p.name, 40), role: S(p.role, 60), about: S(p.about, 260), mood: S(p.mood, 40), voice: S(p.voice, 20), kind: S(p.kind, 40), lines: list(p.lines, (l) => ({ me: l.me ? 1 : 0, text: S(l.text, 400), turn: T(l.turn) })), ...at(p) }),
    items: list(b.items, (i) => S(i.name) && { name: S(i.name, 50), about: S(i.about, 260), kind: S(i.kind, 20), text: S(i.text, 400), does: S(i.does, 300), limit: S(i.limit, 200), gone: S(i.gone, 80), ...at(i) }), log: list(b.log, (l) => S(l.text) && { kind: S(l.kind, 20), text: S(l.text, 120), ref: S(l.ref, 120), ...at(l) }), asks: list(b.asks, (a) => S(a.q) && { q: S(a.q, 600), a: S(a.a), turn: T(a.turn) }) }; return g;
}
