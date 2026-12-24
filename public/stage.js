// The picture and the words must agree. Before a place is drawn, this makes sure that
// everyone its caption mentions is there, life-size, not hidden and large enough to see.
// It also works out what the player has clicked on.
import { eye, extent, resolve, ROLES, now } from './build.js';
import { mode } from './drive.js';
import { aloft, sighted } from './air.js';

const word = (v) => String(v ?? '').toLowerCase(), last = (v) => word(v).split(/[^a-z]+/).filter(Boolean).pop() || '', clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const biggest = (s) => (Array.isArray(s) ? Math.max(...s.map((x) => Number(x) || 0)) : Number(s) || 0);
const WHO = [
  [/^(child|children|kid|kids|boy|boys|girl|girls|toddler|infant|baby|teenager|schoolboy|schoolgirl|daughter|son)$/, 'child'], [/^(guards?|soldiers?|marines?|troopers?|sentry|sentries|policem[ae]n|policewoman)$/, 'guard'],
  [/^(scientists?|doctors?|nurses?|medics?|researchers?|surgeons?|technicians?|analysts?|biologist|physicist|archaeologist|translator|professor)$/, 'scientist'], [/^(engineers?|workers?|mechanics?|miners?|welders?|drivers?|laborers?|labourers?|cyborg|android)$/, 'worker'],
  [/^(cooks?|chefs?|bakers?)$/, 'cook'], [/^(officers?|captain|pilots?|general|colonel|admiral|commander|major|lieutenant|sergeant)$/, 'officer'], [/^(cleaners?|janitor|sailors?|crewm[ae]n|crew|helmsman|operators?)$/, 'cleaner'],
  [/^(suits?|agents?|director|banker|senator|president|businessm[ae]n|lawyer)$/, 'suit'], [/^(priests?|chaplain|monks?|nuns?|healers?)$/, 'robe'], [/^(prisoners?|inmates?|patients?|captives?)$/, 'prisoner'],
  [/^(m[ae]n|wom[ae]n|persons?|people|humans?|lady|gentleman|civilians?|somebody|someone|stranger|visitors?|mother|father|sister|brother|elder|figures?|passengers?|volunteers?)$/, 'civilian'],
];
export const roleOf = (v) => { const w = last(v); return w ? (WHO.find(([re]) => re.test(w)) || [])[1] || '' : ''; };
const ALIEN = /^(aliens?|beings?|greys?|grays?|mantids?|mantis|nordics?|hybrids?|occupant|entity|entities)$/, ANIMAL = /^(creatures?|animals?|beasts?|dogs?|horses?|cattle|cows?)$/;
const LIVING = new Set(['person', 'astronaut', 'being', 'beast', 'crawler', 'strider', 'serpent', 'tentacle', 'jelly', 'ray', 'whale', 'swarm', 'unfolder', 'flock']);
const human = (t) => /^(person|astronaut)$/.test(resolve(t.shape));

/* ---------- what the caption says is there ---------- */
const NOUN = `(?:${WHO.map(([re]) => re.source.slice(2, -2)).join('|')}|${ALIEN.source.slice(2, -2)}|${ANIMAL.source.slice(2, -2)})`;
const SAID = new RegExp(`(?:\\b(a|an|the|one|two|three|four|several|some|your)\\s+((?:[a-z-]+\\s+){0,3}?))?\\b(${NOUN})\\b(?=\\s*(?:[,.;:!?]|$|\\b(?:is|are|sits?|sitting|seated|stands?|standing|waits?|waiting|lies|lying|walks?|walking|looks?|looking|watch\\w*|holds?|holding|leans?|leaning|sleep\\w*|asleep|kneels?|kneeling|works?|working|at|in|on|by|with|behind|beside|near|facing|faces|under|between|against|alone|has|have|who|turns?|turned|raises?|carr\\w+|runs?|running|crouch\\w*|stares?|staring|reads?|reading|writ\\w+|draws?|drawing|points?|pointing|and)\\b))`, 'gi');
const COUNT = { two: 2, three: 3, four: 3, several: 3, some: 2 };
export function mentions(text) {
  const s = String(text || ''), out = []; if (!s) return out;
  for (const m of s.matchAll(SAID)) {
    const before = s.slice(Math.max(0, m.index - 34), m.index).toLowerCase(), after = s.slice(m.index + m[0].length).split(/[.;]/)[0].toLowerCase(), noun = m[3].toLowerCase(), gap = word(m[2]);
    if (!m[1] && !/^(someone|somebody|people|men|women|children|guards|soldiers)$/.test(noun)) continue;
    if (/\b(no|not|without|of|for|from|by|like|than|until|where|once|expects?|belongs? to|if)\s*(any\s*)?$/.test(before) || /\b(of|no|not|missing|absent|empty|dead)\s/.test(gap)) continue;
    if (/^[^,]{0,30}\b(behind you|out of (view|frame|sight|shot)|off camera|off-camera|unseen|has gone|have gone|is gone|are gone|has left|was here|used to|not here|not there|is missing)\b/.test(after)) continue;
    const near = `${gap} ${after.slice(0, 60)}`, role = roleOf(noun), kind = role === 'child' ? 'child' : role ? 'human' : ALIEN.test(noun) ? 'alien' : 'animal';
    const pose = /\b(sit|sits|sat|sitting|seated)\b/.test(near) ? 'sit' : /\b(lies|lying|asleep|sleep\w*)\b/.test(near) ? 'down' : /\b(raises?|waves?|waving|hand up)\b/.test(near) ? 'raise' : /\b(holds?|holding|carr\w+)\b/.test(near) ? 'carry' : /\b(walks?|walking|runs?|running)\b/.test(near) ? 'walk' : /\b(stands?|standing|stood|gets? up|got up)\b/.test(near) ? 'stand' : '';
    out.push({ kind, noun, role, pose, count: COUNT[word(m[1])] || (/(men|women|children|people|s)$/.test(noun) && !/^(mantis)$/.test(noun) ? 2 : 1), table: /\b(table|desk|bench|console)\b/.test(near) });
  }
  return out;
}

/* ---------- seeing ---------- */
const FLAT = 1.6; // the picture is this much wider than it is high
function lensOf(e) { // axes of a view
  const w = e.to.map((x, i) => x - e.at[i]), l = Math.hypot(...w) || 1, f = w.map((x) => x / l), h = Math.hypot(f[0], f[2]) || 0.001, s = [f[2] / h, 0, -f[0] / h], v = [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]]; return { f, s, v };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function project(e, p) { const { f, s, v } = lensOf(e), d = p.map((x, i) => x - e.at[i]), z = dot(d, f); return z < 0.1 ? null : { x: (dot(d, s) * e.zoom) / z, y: (dot(d, v) * e.zoom) / z, z }; }
// Where a line from a towards b first meets a box, as a share of the way; Infinity if it misses.
function meets(box, a, b, pad = 0) {
  const c = Math.cos(box.yaw), n = Math.sin(box.yaw), to = (p) => { const x = p[0] - box.at[0], z = p[2] - box.at[2]; return [c * x - n * z, p[1] - box.at[1], n * x + c * z]; }, p = to(a), q = to(b), lo = [-box.w / 2 - pad, -pad, -box.d / 2 - pad], hi = [box.w / 2 + pad, box.h + pad, box.d / 2 + pad]; let t0 = 0, t1 = 1e9;
  for (let i = 0; i < 3; i++) { const d = q[i] - p[i]; if (Math.abs(d) < 1e-6) { if (p[i] < lo[i] || p[i] > hi[i]) return Infinity; continue; } let u = (lo[i] - p[i]) / d, w = (hi[i] - p[i]) / d; if (u > w) [u, w] = [w, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, w); if (t0 > t1) return Infinity; } return t0;
}
const things = (f) => (Array.isArray(f.things) ? f.things : []).filter((t) => t && typeof t === 'object');
const boxes = (f, but) => things(f).filter((t) => t !== but).map((t) => ({ t, ...extent(t) })).filter((b) => b.w);
const blocks = (b) => !LIVING.has(b.is) && !b.t.cut && !/glass|water|light/.test(word(b.t.mat)) && !/^(ring|arch|frame|portal|ribs|tube|tower|tree|plant|window|city|island|dome)$/.test(b.is) && !b.t.scatter && !b.t.repeat && b.w < 30;
function seen(e, all, at, h) { // how much of a figure is in plain view: head, chest, knees
  const { s } = lensOf(e); let n = 0; for (const [y, x] of [[0.9, 0], [0.62, -0.17], [0.62, 0.17], [0.3, 0]]) { const p = [at[0] + s[0] * x, at[1] + h * y, at[2] + s[2] * x]; if (!all.some((b) => meets(b, e.at, p, -0.02) < 0.985)) n++; } return n / 4;
}
function free(f, all, at) { const s = f.inside && (Array.isArray(f.inside.size) ? f.inside.size : [7, 3.2, 12]); if (s && (Math.abs(at[0]) > s[0] / 2 - 0.45 || at[2] > s[2] - 0.5 || at[2] < 0.8)) return false; return !all.some((b) => b.h > 0.25 && b.at[1] < at[1] + 1.2 && meets({ ...b, at: [b.at[0], 0, b.at[2]], h: 4 }, [at[0], 1, at[2]], [at[0], 1.01, at[2]], 0.22) === 0); }
function spot(f, e, all, h, from, who) { // a clear place to stand, in view, close to where they were meant to be
  const others = boxes(f, who).filter((b) => LIVING.has(b.is) && b.w < 6), { f: w, s } = lensOf(e), l = Math.hypot(w[0], w[2]) || 1, a = [w[0] / l, w[2] / l], list = []; if (from) for (const r of [0.6, 1, 1.5, 2.1]) for (let i = 0; i < 8; i++) list.push([from[0] + Math.cos(i * 0.785) * r, from[1] < 0.8 ? 0 : from[1], from[2] - Math.sin(i * 0.785) * r]);
  for (const d of [4.2, 5.2, 3.4, 6.5, 8]) for (const x of [0.5, -0.8, 1.6, -1.9, 2.6]) list.push([e.at[0] + a[0] * d + s[0] * x, 0, e.at[2] + a[1] * d + s[2] * x]);
  return list.find((p) => { const q = project(e, [p[0], p[1] + h * 0.7, p[2]]); return q && Math.abs(q.x) < FLAT * 0.86 && Math.abs(q.y) < 0.92 && !others.some((o) => Math.hypot(o.at[0] - p[0], o.at[2] - p[2]) < 0.4 + Math.max(o.w, o.d) / 2) && free(f, all, p) && seen(e, all, p, h) > 0.7; });
}

/* ---------- setting the scene ---------- */
const done = new WeakMap();
export function stage(f) {
  if (!f || typeof f !== 'object') return f; aloft(f); const before = done.get(f); if (before && before[0] === f.things && before[1] === f.caption && before[2] === f.inside && before[3] === f.people && before[5] === f.travel && (before[4] === f.camera || f.camera?.live)) return f;
  const clock = { ...now }; now.t = now.s = 0; try { if (f.scene === 'build') { build(f); motion(f); } else if (f.scene === 'room' || f.scene === 'outside') crowd(f); } catch (err) { console.warn('stage', err); } Object.assign(now, clock);
  done.set(f, [f.things, f.caption, f.inside, f.people, f.camera, f.travel]); return f;
}
function crowd(f) {
  const list = (Array.isArray(f.people) ? f.people : []).filter((p) => p && typeof p === 'object').map((p) => ({ ...p, role: p.role in ROLES ? p.role : roleOf(p.role) || 'civilian' }));
  for (const m of mentions(f.caption)) { if (!m.role || list.length > 2) continue; const have = list.filter((p) => (m.kind === 'child') === (p.role === 'child')).length; for (let i = have; i < m.count && list.length < 3; i++) list.push({ role: m.role, pose: !m.pose || m.pose === 'sit' ? 'stand' : m.pose }); }
  if (list.length) f.people = list;
}
function build(f) {
  const list = things(f).map((t) => ({ ...t })), said = mentions(f.caption);
  for (const t of list) {
    const is = resolve(t.shape), w = last(t.shape), r = !is || is === 'person' ? roleOf(t.role) || roleOf(t.kind) || roleOf(w === 'person' || w === 'human' ? t.name : t.shape) : '';
    if (is === 'person' || (!is && (r || t.pose))) { if (!t.name && last(t.role || t.shape) !== 'person') t.name = String(t.role || t.shape); t.shape = 'person'; if (!(word(t.role) in ROLES)) t.role = r || 'civilian'; }
    if (human(t)) { const h = biggest(t.size), kid = word(t.role) === 'child'; if (h && (kid ? h < 0.8 || h > 1.6 : h < 1.5)) delete t.size; } // nobody is a doll: a seated height is not a height
    if (resolve(t.shape) === 'being' && roleOf(t.kind) === 'child') { t.kind = 'hybrid'; t.size ??= 1.2; }
  }
  if (/\b(no one|nobody|room is empty|cell is empty|(has|have|is|are) (gone|left|vanished|disappeared))\b/i.test(f.caption || '')) for (let i = list.length; i--;) if (list[i].added) list.splice(i, 1);
  f.things = list; const e = eye({ ...f, frame: null }), still = f.camera?.path || f.camera?.live;
  for (const m of said) { // anyone who is spoken of and missing walks on
    const all = list.filter((t) => { const is = resolve(t.shape); return m.kind === 'child' ? (is === 'person' && word(t.role) === 'child') || is === 'being' : m.kind === 'human' ? is === 'being' || (human(t) && word(t.role) !== 'child') : LIVING.has(is) && !human(t); }), have = all.length, inTank = m.kind !== 'human' && list.some((t) => t.holds);
    if (have === 1 && m.count === 1 && m.pose && /^(person|being)$/.test(resolve(all[0].shape))) all[0].pose = m.pose; // as the caption has it
    if (have || inTank) continue;
    for (let i = 0; i < m.count && list.length < 30; i++) {
      const t = m.kind === 'alien' ? { shape: 'being', kind: m.noun, pose: m.pose === 'sit' ? 'sit' : m.pose } : m.kind === 'animal' ? { shape: 'beast', kind: m.noun } : { shape: 'person', role: m.role, pose: m.pose, name: m.noun }, h = m.kind === 'child' ? 1.2 : 1.75, all = boxes(f).filter(blocks);
      const desk = m.pose === 'sit' && m.table && !i ? boxes(f).find((b) => /^(table|console)$/.test(b.is)) : null, back = desk && [desk.at[0], 0, desk.at[2] + desk.d / 2 + 0.3], at = (back && seen(e, all, back, h) > 0.35 ? back : null) || spot(f, e, all, h) || [e.at[0] * 0.3 + i * 0.9, 0, e.at[2] + 4.5];
      list.push({ ...t, at, turn: 0, added: true }); f.things = [...list];
    }
  }
  for (const t of list) { // nobody stands inside the furniture or behind it
    const b = extent(t); if (!LIVING.has(b.is) || !/^(person|astronaut|being|beast)$/.test(b.is) || t.move || t.repeat || t.scatter || still || b.h > 4) continue; const p = project(e, [b.at[0], b.at[1] + b.h * 0.6, b.at[2]]); if (!p || p.z > 26) continue;
    const sat = /sit|seat/.test(word(t.pose)), all = boxes(f, t).filter((o) => blocks(o) && !(/^(chair|bed)$/.test(o.is) && Math.hypot(o.at[0] - b.at[0], o.at[2] - b.at[2]) < 0.9)), h = sat ? b.h * 0.78 : b.h; if (/down|lie/.test(word(t.pose)) || seen(e, all, b.at, h) >= 0.38) continue;
    const at = spot(f, e, all, h, b.at, t); if (at) { t.at = at.map((x) => Math.round(x * 100) / 100); if (Math.abs(p.x) < FLAT) t.turn ??= 0; }
  }
  for (const t of [...list]) { // nobody sits on air
    if (!human(t) || !/sit|seat/.test(word(t.pose)) || list.length > 28 || t.move) continue; const b = extent(t);
    if (!list.some((o) => { const x = o !== t && extent(o); return x && x.w && !LIVING.has(x.is) && Math.hypot(x.at[0] - b.at[0], x.at[2] - b.at[2]) < Math.max(0.55, Math.min(x.w, x.d) / 2) && x.h < 1.8; })) list.push({ shape: 'chair', at: [b.at[0], b.at[1], b.at[2] + 0.02], turn: t.turn || 0, size: word(t.role) === 'child' ? 0.8 : 1.2, added: true });
  }
  f.things = list; f.frame = still ? undefined : framing(f, e, said); if (!f.frame) delete f.frame;
}
// What moves, moves through the place. A machine under way drives across the ground; when it keeps pace with
// someone who walks, they take steps and everything that stands still goes by; whoever walks gets somewhere.
const WALKER = /^(person|astronaut|being|beast|crawler|strider)$/, PACE = /\b(walk(s|ing)?|follow(s|ing|ed)?|keep(s|ing)? (pace|up)|alongside|beside (you|the (robot|rover|machine))|match(es|ing)?|escort\w*|chas(es|ing)|hunt(s|ing)|run(s|ning)|trot\w*|march\w*|travell?(s|ing)? with)\b/i;
function motion(f) {
  delete f.auto; const go = Number(f.travel) || 0, how = mode(f), e = eye({ ...f, frame: null }), list = things(f).filter((t) => !t.roadside); for (const t of list) { delete t.slide; delete t.lane; delete t.stride; }
  const moving = go && !f.inside && !/^(none)?$/.test(word(f.ground)), alive = list.filter((t) => WALKER.test(resolve(t.shape)) && !t.scatter), said = PACE.test(`${f.caption || ''} ${(Array.isArray(f.osd) ? f.osd : []).join(' ')}`);
  const pace = moving ? alive.filter((t) => t.with !== false && (t.with || word(t.pose) === 'walk' || /walk|approach|cross/.test(word(t.move)) || said)) : [];
  if (go > 0 && go <= 12 && (how === 'ground' || how === 'swim') && !pace.length) { f.auto = { speed: Math.max(0.6, go) }; }
  for (const t of alive) {
    const is = resolve(t.shape), mv = word(t.move);
    if (moving && !f.auto) { if (pace.includes(t)) { t.stride = true; const y = Number(Array.isArray(t.turn) ? t.turn[0] : t.turn) || 0, off = ((((y - 180) % 360) + 540) % 360) - 180; t.turn = 180 + clamp(off, -22, 22); /* they face the way they are going */ if (/person|astronaut/.test(is)) t.pose = 'walk'; if (/walk|approach|cross|roam/.test(mv)) t.move = 'none'; } continue; }
    if (mv === 'approach') { t.range = clamp(Number(t.range) || 12, 0.5, Math.max(0.5, extent(t).at[2] - e.at[2] - 2.8)); t.stride = true; if (/person|astronaut/.test(is)) t.pose = 'walk'; continue; }
    if (mv === 'cross') { t.move = 'walk'; t.turn = [e.at[0] > extent(t).at[0] ? 270 : 90, 0, 0]; }
    if ((word(t.pose) !== 'walk' && word(t.move) !== 'walk') || (mv && !/^(walk|cross|none)$/.test(mv)) || t.repeat) continue;
    const b = extent(t), turn = Number(Array.isArray(t.turn) ? t.turn[0] : t.turn) || 0, all = boxes(f, t).filter((o) => !o.t.scatter && o.h > 0.25 && o.w < 60 && !/window|city|dome|island/.test(o.is)), size = f.inside && (Array.isArray(f.inside.size) ? f.inside.size : [7, 3.2, 12]), big = Math.max(b.w, b.d) / 2;
    const room = (deg) => { const a = (deg * Math.PI) / 180, d = [-Math.sin(a), -Math.cos(a)], most = Number(t.range) || (big > 1.5 ? 16 : 6); let m = 0; while (m < most) { const p = [b.at[0] + d[0] * (m + 0.25), b.at[2] + d[1] * (m + 0.25)]; if (Math.hypot(p[0] - e.at[0], p[1] - e.at[2]) < 2 + big || (size && (Math.abs(p[0]) > size[0] / 2 * 0.8 - big || p[1] < 0.5 || p[1] > size[2] - 0.6 - big)) || all.some((o) => Math.hypot(o.at[0] - p[0], o.at[2] - p[1]) < big + Math.max(o.w, o.d) / 2 + 0.1)) break; m += 0.25; } return m; };
    let best = turn, far = room(turn); if (far < 1.5) for (const k of [90, -90, 180, 45, -45]) { const m = room(turn + k); if (m > far + 0.4) { best = turn + k; far = m; } }
    if (far < 0.75) { t.move = 'none'; if (/person|astronaut|being/.test(is)) t.pose = 'stand'; continue; }
    t.move = 'walk'; t.range = far; t.stride = true; if (best !== turn) t.turn = best; if (/person|astronaut/.test(is)) t.pose = 'walk';
  }
  if (moving || f.auto) {
    const kin = new Set(pace), ship = (t) => /craft|mothership|plane|ray|flock|jelly|whale|swarm/.test(resolve(t.shape)), machine = how && !/robot|rover/.test(word(f.from));
    if (!f.auto) {
      for (const t of list) { const b = extent(t), near = b.w && Math.hypot(b.at[0] - e.at[0], b.at[2] - e.at[2]) - Math.max(b.w, b.d) / 2; if (t.with || /pass|roam|circle|fly/.test(word(t.move)) || (ship(t) && b.at[1] > 2) || (/^(car|truck|rover|submarine|ship|boat|train)$/.test(b.is) && said) || (b.w && near < (machine || !how ? 1.2 : 0.4))) kin.add(t); }
      for (let i = 0; i < 3; i++) for (const t of list) { // what they carry, ride in or drag along goes with them
        if (kin.has(t) || t.scatter || t.with === false || WALKER.test(resolve(t.shape))) continue; const b = extent(t), a = b.w ? b : { at: [0, 1, 2].map((j) => Number(t.at?.[j]) || 0), w: 0.5, d: 0.5 };
        if ([...kin].some((k) => { const o = extent(k); if (!o.w || o.w > 40 || (o.h < 3 && a.at[1] < 0.2 && a.w > 1)) return false; return Math.abs(o.at[0] - a.at[0]) < (o.w + a.w) / 2 + 0.4 && Math.abs(o.at[2] - a.at[2]) < (o.d + a.d) / 2 + 0.4; })) kin.add(t);
      }
      for (const t of list) if (!kin.has(t)) t.slide = /city|skyline|island|mountain/.test(resolve(t.shape) + word(t.shape)) || (extent(t).at[2] > 60 && Math.abs(go) < 15) ? 'far' : true;
      for (const l of Array.isArray(f.lamps) ? f.lamps : []) if (l && Array.isArray(l.at)) l.slide = l.at[2] > 2.5 && list.some((t) => { const b = t.slide === true && !t.scatter && extent(t); return b && b.w && Math.abs(b.at[0] - l.at[0]) < b.w / 2 + 1 && Math.abs(b.at[2] - l.at[2]) < b.d / 2 + 1; });
    }
    const near = [...kin].map(extent).filter((b) => b.w && b.at[2] < 24 && b.w < 14), lane = [Math.max(-9, Math.min(e.at[0] - 1.1, ...near.map((b) => b.at[0] - b.w / 2 - 0.3))), Math.min(9, Math.max(e.at[0] + 1.1, ...near.map((b) => b.at[0] + b.w / 2 + 0.3)))]; for (const t of list) if (t.slide && t.scatter) t.lane = lane;
    if (!f.inside && !f.underwater && !/water|metal|tile|lava|asphalt|concrete|painted|none/.test(word(f.ground)) && list.length < 29 && !list.some((t) => t.scatter)) for (const [size, count, area] of [[0.4, 90, 46], [1.1, 26, 70]]) list.push({ shape: 'rock', name: 'rocks', size: [size * 1.3, size * 0.7, size], mat: /snow|ice/.test(word(f.ground)) ? 'ice' : /grass|mud/.test(word(f.ground)) ? 'rock' : word(f.ground) === 'sand' ? 'sand' : 'rock', color: /snow|ice/.test(word(f.ground)) ? '#9fb0bc' : f.groundColor || '#6e6350', at: [0, -size * 0.12, 14], scatter: { count, area }, roadside: true, ...(f.auto ? {} : { slide: true, lane }) });
  }
  f.things = list;
}
// Turn and zoom the camera when the people in a place would be out of shot or only a few dots.
function framing(f, e, said) {
  const from = word(f.from); if (/cockpit|porthole|satellite|telescope/.test(from)) return null; const named = said.length > 0, s = f.inside && (Array.isArray(f.inside.size) ? f.inside.size : [7, 3.2, 12]); if (!named && !(s && s[2] <= 40)) return null;
  const who = things(f).filter((t) => /^(person|astronaut|being)$/.test(resolve(t.shape)) && !t.move && !t.repeat && !t.scatter).map((t) => { const b = extent(t), h = /sit|seat/.test(word(t.pose)) ? b.h * 0.78 : b.h, mid = [b.at[0], b.at[1] + h * 0.55, b.at[2]], d = Math.hypot(...mid.map((x, i) => x - e.at[i])); return { h, mid, d, p: project(e, mid) }; }).filter((b) => b.d < 40 && b.h < 4).sort((a, b) => a.d - b.d).slice(0, 4); if (!who.length) return null;
  const a = who[0], inside = who.every((b) => b.p && Math.abs(b.p.x) < FLAT * 0.88 && Math.abs(b.p.y) < 0.85), size = (a.h * e.zoom) / a.d / 2; if (inside && size > 0.25) return null;
  const look = [0, 1, 2].map((i) => who.reduce((n, b) => n + b.mid[i], 0) / who.length), g = { at: e.at, to: look, zoom: 1 }, wide = Math.max(...who.map((b) => { const p = project(g, b.mid); return p ? Math.max(Math.abs(p.x) / (FLAT * 0.78), (Math.abs(p.y) + b.h / 2 / p.z) / 0.86) : 9; }), 0.01);
  return { look: look.map((x) => Math.round(x * 100) / 100), zoom: Math.round(clamp(Math.min((0.36 * 2 * a.d) / a.h, 1 / wide), 0.8, mode(f) ? 2 : named ? 4.6 : 3.6) * 100) / 100 };
}

/* ---------- pointing at things ---------- */
const PLAIN = { crawler: 'creature', being: 'figure', person: 'person', unfolder: 'shifting shape', strider: 'giant walking thing', ray: 'flying creature', rover: 'robot', beast: 'animal', craft: 'craft', jelly: 'floating creature', mothership: 'enormous ship', box: 'object', ball: 'round object', cylinder: 'cylinder', cone: 'pointed shape' };
export const nameOf = (t) => { const n = word(t.name || (human(t) && t.role) || (t.kind && !(resolve(t.shape) in { person: 1, plant: 1, city: 1 }) ? (/^(being|craft)$/.test(resolve(t.shape)) ? PLAIN[resolve(t.shape)] : t.kind) : '') || (word(t.shape) in PLAIN ? PLAIN[word(t.shape)] : t.shape)).replace(/[^a-z0-9' -]/g, ' ').trim().slice(0, 40); return n || 'object'; };
// x and y run from -1 to 1 across the whole picture as the camera stands (e, from SceneGL.eyeNow).
export function pointed(f, e, x, y) {
  const { f: w, s, v } = lensOf(e), d = [0, 1, 2].map((i) => x * FLAT * s[i] + y * v[i] + e.zoom * w[i]), l = Math.hypot(...d), far = e.at.map((p, i) => p + d[i] / l); let best = null;
  for (const t of things(f)) {
    const b = extent(t); if (!b.w || t.cut) continue; const reps = t.repeat && typeof t.repeat === 'object' ? Math.min(20, biggest(t.repeat.count) || 5) : 1, st = Array.isArray(t.repeat?.step) ? t.repeat.step.map(Number) : [0, 0, Number(t.repeat?.step) || b.d * 1.6];
    for (let i = 0; i < reps; i++) { const at = b.at.map((p, k) => p + st[k] * i), dist = Math.hypot(...at.map((p, k) => p - e.at[k])), m = meets({ ...b, at }, e.at, far, Math.min(0.02 * dist, 0.6)); if (m === Infinity || (m === 0 && Math.max(b.w, b.d) > 6)) continue; const score = m + Math.min(Math.max(b.w, b.h, b.d), 40) * 0.12; if (!best || score < best.score) best = { score, t, metres: Math.max(0.1, m), box: { ...b, at } }; }
  }
  return best ? { name: nameOf(best.t), metres: best.metres, box: best.box } : surface(f, e, d.map((x) => x / l));
}
function surface(f, e, d) { // nothing there but the place itself
  if (f.flight && !f.inside) { const s = sighted(f, d); if (s) return { ...s, place: true }; }
  const s = f.inside && (Array.isArray(f.inside.size) ? f.inside.size.map(Number) : [7, 3.2, 12]), kind = word(f.inside?.shape || f.inside), out = f.camera?.outside || f.underwater && !s, g = word(f.ground), up = d[1] < -0.001 ? -e.at[1] / d[1] : Infinity;
  if (s && !out && s.every(Number.isFinite)) { const t = [[up, 'floor'], [d[1] > 0.001 ? (s[1] - e.at[1]) / d[1] : Infinity, 'ceiling'], [d[0] < -0.001 ? (-s[0] / 2 - e.at[0]) / d[0] : Infinity, 'left wall'], [d[0] > 0.001 ? (s[0] / 2 - e.at[0]) / d[0] : Infinity, 'right wall'], [d[2] > 0.001 ? (s[2] - e.at[2]) / d[2] : Infinity, /tunnel|tube/.test(kind) ? 'far end' : 'back wall']].filter((x) => x[0] > 0).sort((a, b) => a[0] - b[0])[0]; return t && { name: t[1] === 'ceiling' && /cave/.test(kind) ? 'roof of the cave' : t[1], metres: t[0], place: true }; }
  if (g && g !== 'none' && up < 400) return { name: /water|ocean|sea/.test(g) ? 'water' : /ice|snow/.test(g) ? 'ice' : /sand|salt|dune/.test(g) ? 'sand' : 'ground', metres: up, place: true };
  return { name: g && g !== 'none' && up < Infinity ? 'horizon' : f.underwater ? 'dark water' : f.sky && /space|star/.test(word(f.sky?.kind || f.sky)) || g === 'none' ? 'space beyond' : 'sky', metres: 0, place: true };
}
// Where a box lies in the picture, from -1 to 1: {x, y, w, h}
export function outline(e, b) {
  const c = Math.cos(b.yaw), n = Math.sin(b.yaw), ps = []; for (const i of [-1, 1]) for (const j of [0, 1]) for (const k of [-1, 1]) { const x = (i * b.w) / 2, z = (k * b.d) / 2, p = project(e, [b.at[0] + c * x + n * z, b.at[1] + j * b.h, b.at[2] - n * x + c * z]); if (!p) return null; ps.push([p.x / FLAT, p.y]); }
  const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]), a = Math.min(...xs), z = Math.max(...xs), l = Math.min(...ys), t = Math.max(...ys); return { x: (a + z) / 2, y: (l + t) / 2, w: z - a, h: t - l };
}
