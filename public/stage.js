// The picture and the words must agree. Before a place is drawn, this makes sure that
// everyone its caption mentions is there, life-size, not hidden and large enough to see.
// It also works out what the player has clicked on.
import { frames, joints, named, outward, posed, scaleOf, settleBodies, turnTo, upright } from './body.js';
import { behind, copies, echoes, eye, extent, floorAt, resolve, ROLES, now, within } from './build.js';
import { mode } from './drive.js';
import { aloft, sighted } from './air.js';

const word = (v) => String(v ?? '').toLowerCase(), last = (v) => word(v).split(/[^a-z]+/).filter(Boolean).pop() || '', clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const biggest = (s) => (Array.isArray(s) ? Math.max(...s.map((x) => Number(x) || 0)) : Number(s) || 0);
const WHO = [
  [/^(child|children|kid|kids|boy|boys|girl|girls|toddler|infant|baby|teenager|schoolboy|schoolgirl|daughter|son)$/, 'child'], [/^(guards?|soldiers?|marines?|troopers?|sentry|sentries|policem[ae]n|policewoman)$/, 'guard'],
  [/^(scientists?|doctors?|nurses?|medics?|researchers?|surgeons?|technicians?|analysts?|biologist|physicist|archaeologist|translator|professor)$/, 'scientist'], [/^(engineers?|workers?|mechanics?|miners?|welders?|drivers?|laborers?|labourers?|cyborg|android)$/, 'worker'],
  [/^(cooks?|chefs?|bakers?)$/, 'cook'], [/^(officers?|captain|pilots?|general|colonel|admiral|commander|major|lieutenant|sergeant)$/, 'officer'], [/^(cleaners?|janitor|sailors?|crewm[ae]n|crew|helmsman|operators?)$/, 'cleaner'],
  [/^(suits?|agents?|director|banker|senator|president|businessm[ae]n|lawyer)$/, 'suit'], [/^(priests?|chaplain|monks?|nuns?|healers?)$/, 'robe'], [/^(prisoners?|inmates?|patients?|captives?)$/, 'prisoner'],
  [/^(m[ae]n|wom[ae]n|persons?|people|humans?|lady|gentleman|civilians?|somebody|someone|stranger|visitors?|mother|father|sister|brother|elder|figures?|passengers?|volunteers?|members?|delegates?|jurors?|spectators?|guests?|listeners?|dancers?|singers?|villagers?|students?|workers)$/, 'civilian'],
];
export const roleOf = (v) => { const w = last(v); return w ? (WHO.find(([re]) => re.test(w)) || [])[1] || '' : ''; };
const ALIEN = /^(aliens?|beings?|greys?|grays?|mantids?|mantis|nordics?|hybrids?|occupant|entity|entities)$/, ANIMAL = /^(creatures?|animals?|beasts?|dogs?|horses?|cattle|cows?)$/;
const LIVING = new Set(['person', 'astronaut', 'being', 'beast', 'crawler', 'strider', 'serpent', 'tentacle', 'jelly', 'ray', 'whale', 'swarm', 'unfolder', 'flock']);
const human = (t) => /^(person|astronaut)$/.test(resolve(t.shape));

/* ---------- what the caption says is there ---------- */
const NOUN = `(?:${WHO.map(([re]) => re.source.slice(2, -2)).join('|')}|${ALIEN.source.slice(2, -2)}|${ANIMAL.source.slice(2, -2)})`;
const UNITS = 'x x x x x five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), NUMBER = `${UNITS.slice(5).join('|')}|twenty|thirty|forty|fifty|sixty|(?:a |two )?dozen|\\d{1,3}`; // from five up they are a group, and stand or sit in rows
const SAID = new RegExp(`(?:\\b(a|an|the|one|two|three|four|several|some|your|${NUMBER})\\s+((?:[a-z-]+\\s+){0,3}?))?\\b(${NOUN})\\b(?=\\s*(?:[,.;:!?]|$|\\b(?:is|are|sits?|sitting|seated|stands?|standing|waits?|waiting|lies|lying|walks?|walking|looks?|looking|watch\\w*|holds?|holding|leans?|leaning|sleep\\w*|asleep|kneels?|kneeling|works?|working|at|in|on|by|with|behind|beside|near|facing|faces|under|between|against|alone|has|have|who|turns?|turned|raises?|carr\\w+|runs?|running|crouch\\w*|stares?|staring|reads?|reading|eats?|eating|dines?|dining|gather(?:ed|s)?|crowd|queues?|queue(?:ing|d)|votes?|voting|argu\\w+|listen\\w*|pray\\w*|play\\w*|sing\\w*|sew\\w*|line|fill|surround|writ\\w+|draws?|drawing|points?|pointing|and)\\b))`, 'gi');
const BARE = new RegExp(`\\b(${NUMBER})\\s+(?:more\\s+|others\\s+|(?:\\w+\\s+)?(?:staff|crew|diners|troops|recruits|personnel|clerks|voters|cadets)\\s+|of (?:them|the \\w+)\\s+)?(?=(?:are\\s+)?(?:sit|sits|sitting|seated|stand|stands|standing|wait|waiting|eat|eating|kneel|kneeling|queue|queueing|vote|voting|watch|watching|listen|listening)\\b|(?:at|around|round|along|behind|either side of|on (?:each|either) side of) (?:the|a|an|one|two|both|long|side|each|their) (?:\\w+ ){0,3}(?:tables?|bench(?:es)?|desks?|bar|counter)\\b|in (?:a|the|two|three|their) (?:\\w+ )?(?:line|lines|row|rows|queue|pews|seats|stalls|dock)\\b)`, 'gi');
const BODY = /\b(?:a|the|an|its|full)\s+(?:\w+\s+)?(jury|choir|audience|congregation|platoon|squad|queue|crowd)\s+(?=(?:sits?|stands?|waits?|fills?|watch\w*|listens?|faces|is|are|of|in|on|at|along)\b)/gi;
const COUNT = { two: 2, three: 3, four: 3, several: 3, some: 2 }, TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60 };
const many = (w) => (/^\d+$/.test(w) ? Math.min(60, +w) : TENS[w] || Math.max(0, UNITS.indexOf(w)) || (/dozen/.test(w) ? 12 : 0));
export function mentions(text) {
  const s = String(text || ''), out = []; if (!s) return out;
  for (const m of s.matchAll(SAID)) {
    const before = s.slice(Math.max(0, m.index - 34), m.index).toLowerCase(), after = s.slice(m.index + m[0].length).split(/[.;]/)[0].toLowerCase(), noun = m[3].toLowerCase(), gap = word(m[2]);
    if (!m[1] && !/^(someone|somebody|people|men|women|children|guards|soldiers)$/.test(noun)) continue;
    if (/\b(no|not|without|of|for|from|by|like|than|until|where|once|expects?|belongs? to|if)\s*(any\s*)?$/.test(before) || /\b(of|no|not|missing|absent|empty|dead)\s/.test(gap)) continue;
    if (/^[^,]{0,30}\b(behind you|out of (view|frame|sight|shot)|off camera|off-camera|unseen|has gone|have gone|is gone|are gone|has left|was here|used to|not here|not there|is missing)\b/.test(after)) continue;
    const near = `${gap} ${after.slice(0, 60)}`, role = roleOf(noun), kind = role === 'child' ? 'child' : role ? 'human' : ALIEN.test(noun) ? 'alien' : 'animal';
    const pose = /\b(sit|sits|sat|sitting|seated|eats?|eating|din(e|es|ing)|vot(e|es|ing))\b/.test(near) ? 'sit' : /\b(lies|lying|asleep|sleep\w*)\b/.test(near) ? 'down' : /\b(raises?|waves?|waving|hand up)\b/.test(near) ? 'raise' : /\b(tray|plates?|dishes)\b/.test(near) && /\b(holds?|holding|carr\w+)\b/.test(near) ? 'carry' : /\b(walks?|walking|runs?|running)\b/.test(near) ? 'walk' : /\b(stands?|standing|stood|gets? up|got up)\b/.test(near) ? 'stand' : '';
    out.push({ kind, noun, role, pose, count: COUNT[word(m[1])] || many(word(m[1])) || (/(men|women|children|people|s)$/.test(noun) && !/^(mantis)$/.test(noun) ? 2 : 1), table: /\b(table|desk|bench|console)\b/.test(near) });
  }
  for (const m of s.matchAll(BARE)) { // "Twelve at the long table": a number of people with no word for them
    const n = many(word(m[1])), after = s.slice(m.index).split(/[.;]/)[0].toLowerCase(), before = s.slice(Math.max(0, m.index - 20), m.index).toLowerCase(); if (n < 5 || out.some((o) => o.count === n) || /\b(level|cell|cam|camera|hangar|gate|room|page|at|of|no|not|until|before|after|the last)\s*$/.test(before)) continue;
    out.push({ kind: 'human', noun: 'people', role: /troops|recruits|cadets/i.test(m[0]) ? 'guard' : 'civilian', pose: /\b(sit\w*|sat|seated|table|eat\w*|seats?|bench\w*|pews?|stalls|vot\w+)\b/.test(after) ? 'sit' : /\bwalk\w*\b/.test(after) ? 'walk' : 'stand', count: n, table: /\btables?\b/.test(after) });
  }
  if (!out.some((o) => o.count > 4)) for (const m of s.matchAll(BODY)) { const after = s.slice(m.index).split(/[.;]/)[0].toLowerCase(), k = m[1].toLowerCase(); if (/\b(no|empty|absent|missing|gone|without)\b/.test(s.slice(Math.max(0, m.index - 24), m.index + m[0].length + 24).toLowerCase())) continue; out.push({ kind: 'human', noun: k, role: /platoon|squad/.test(k) ? 'guard' : 'civilian', pose: /platoon|squad|choir|queue/.test(k) && !/\bsit/.test(after) ? 'stand' : 'sit', count: { jury: 12, choir: 16, queue: 8, squad: 8, platoon: 24 }[k] || 30, table: false }); break; }
  return out;
}

/* ---------- seeing ---------- */
const FLAT = 1.6; // the picture is this much wider than it is high
function lensOf(e) { // axes of a view
  const w = e.to.map((x, i) => x - e.at[i]), l = Math.hypot(...w) || 1, f = w.map((x) => x / l); if (e.up) { const u = e.up, s = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]]; return { f, s, v: u }; } const h = Math.hypot(f[0], f[2]) || 0.001, s = [f[2] / h, 0, -f[0] / h], v = [f[1] * s[2] - f[2] * s[1], f[2] * s[0] - f[0] * s[2], f[0] * s[1] - f[1] * s[0]]; return { f, s, v };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function project(e, p) { const { f, s, v } = lensOf(e), d = p.map((x, i) => x - e.at[i]), z = dot(d, f); if (e.round) { const k = Math.hypot(...d), w = (k + z) / 2; return z < 0.1 ? null : { x: (dot(d, s) * e.zoom) / w, y: (dot(d, v) * e.zoom) / w, z }; } return z < 0.1 ? null : { x: (dot(d, s) * e.zoom) / z, y: (dot(d, v) * e.zoom) / z, z }; }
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
  if (!f || typeof f !== 'object') return f; aloft(f); const before = done.get(f); if (before && before[0] === f.things && before[1] === f.caption && before[2] === f.inside && before[3] === f.people && before[5] === f.travel && before[6] === f.lamps && (before[4] === f.camera || f.camera?.live)) return f;
  const clock = { ...now }; now.t = now.s = 0; try { if (f.scene === 'build') { build(f); motion(f); } else if (f.scene === 'room' || f.scene === 'outside') crowd(f); } catch (err) { console.warn('stage', err); } Object.assign(now, clock);
  done.set(f, [f.things, f.caption, f.inside, f.people, f.camera, f.travel, f.lamps]); return f;
}
function crowd(f) {
  const list = (Array.isArray(f.people) ? f.people : []).filter((p) => p && typeof p === 'object').map((p) => ({ ...p, role: p.role in ROLES ? p.role : roleOf(p.role) || 'civilian' }));
  for (const m of mentions(f.caption)) { if (!m.role || list.length > 2) continue; const have = list.filter((p) => (m.kind === 'child') === (p.role === 'child')).length; for (let i = have; i < m.count && list.length < 3; i++) list.push({ role: m.role, pose: !m.pose || m.pose === 'sit' ? 'stand' : m.pose }); }
  if (list.length) f.people = list;
}
// A creature made out of its own shapes is there, though no ready-made one is: one of them bears its name.
const ownShape = (t, noun) => { const n = noun.replace(/s$/, ''); return new RegExp(`\\b${n}s?\\b(?!['’]s? )(?! (basket|bed|bowl|collar|lead|leash|food|toy|house|flap|cage|print|track|hair|picture|photo|statue)s?\\b)`).test(String(t.name || '').toLowerCase()); };
const POSES = { stand: { hips: [0, 0.94, 0] }, walk: { hips: [0, 0.92, 0], right_foot: [0.1, 0, 0.3], left_foot: [-0.1, 0.02, -0.3], right_hand: [0.24, 0.9, -0.16], left_hand: [-0.24, 0.92, 0.24] }, raise: { hips: [0, 0.94, 0], right_hand: [0.3, 1.88, 0.1] }, sit: { hips: [0, 0.5, 0], right_foot: [0.1, 0, 0.44], left_foot: [-0.1, 0, 0.44], right_hand: [0.12, 0.62, 0.34], left_hand: [-0.12, 0.62, 0.34] }, down: { hips: [0, 0.14, 0], chest: [0, 0.14, -0.49], head: [0, 0.16, -0.74], front: [0, 1, 0], right_foot: [0.1, 0.05, 0.8], left_foot: [-0.1, 0.05, 0.8] } };
const SMALL = [[/\b(cat|kitten|rat|mouse|rabbit|squirrel|weasel|stoat|ferret)s?\b/, 0.55], [/\b(dog|puppy|hound|fox|coyote|jackal|badger|lamb|goat|sheep)s?(es)?\b/, 1], [/\b(wolf|wolves|pig|boar|leopard|panther|lynx)s?\b/, 1.3]]; // the ready-made animal has the build of a horse
// Stairs, ramps and ladders lead somewhere: from "at", their foot, up to "to", and always down to what is below them.
function reach(f, list) {
  const three = (v) => (Array.isArray(v) ? [0, 1, 2].map((i) => Number(v[i]) || 0) : null), two = (x) => Math.round(x * 100) / 100, turn = (t) => ((Number(Array.isArray(t.turn) ? t.turn[0] : t.turn) || 0) * Math.PI) / 180;
  for (const t of list) {
    const is = resolve(t.shape); if (/^(stairs|ramp|ladder)$/.test(is) && three(t.to) && !t.repeat) {
      let a = three(t.at) || [0, 0, 8], b = three(t.to); if (a[1] > b[1]) [a, b] = [b, a]; const up = Math.max(0.2, b[1] - a[1]), dx = b[0] - a[0], dz = b[2] - a[2], far = Math.hypot(dx, dz), w = Array.isArray(t.size) ? Number(t.size[0]) || 1.4 : Number(t.size) || (is === 'ladder' ? 0.5 : 1.4);
      if (is === 'ladder') { t.at = [two(b[0]), two(a[1]), two(b[2])]; t.size = [w, two(up), 0.08]; if (far > 0.2) t.turn ??= Math.round((Math.atan2(dx, dz) * 180) / Math.PI); }
      else { const run = Math.max(far, up * (is === 'ramp' ? 2 : 1.1)), u = far > 0.05 ? [dx / far, dz / far] : [0, 1]; t.at = [two(b[0] - (u[0] * run) / 2), two(a[1]), two(b[2] - (u[1] * run) / 2)]; t.size = [w, two(up), two(run)]; t.turn = Math.round((Math.atan2(u[0], u[1]) * 180) / Math.PI); }
      delete t.to;
    }
  }
  const under = (t, p, y) => floorAt({ things: list.filter((o) => o !== t && !/^(stairs|ramp|ladder)$/.test(resolve(o.shape))), ground: f.ground, inside: f.inside }, p, y + 0.15);
  for (const t of list) {
    const is = resolve(t.shape), at = three(t.at); if (!at || t.move || t.on || t.scatter) continue; const y = turn(t);
    if (/^(stairs|ramp|ladder)$/.test(is) && !t.repeat) {
      const b = extent(t); if (!b.w || !b.h) continue; const foot = is === 'ladder' ? at : [at[0] - (Math.sin(y) * b.d) / 2, 0, at[2] - (Math.cos(y) * b.d) / 2], low = under(t, foot, at[1]); if (low === null || at[1] - low < 0.06) continue;
      const k = (at[1] - low + b.h) / b.h, d = is === 'ladder' ? b.d : b.d * k, back = (d - b.d) / 2; t.size = [b.w, two(b.h * k), two(d)]; t.at = [two(at[0] - Math.sin(y) * back), two(low), two(at[2] - Math.cos(y) * back)];
    } else if (t.repeat && typeof t.repeat === 'object' && !Array.isArray(t.repeat.count) && Array.isArray(t.repeat.step) && resolve(t.shape) === 'box') { // a flight made of single steps
      const s = three(t.repeat.step), n = Number(t.repeat.count) || 5, side = Math.hypot(s[0], s[2]), rise = Math.abs(s[1]), b = extent(t); if (!(rise >= 0.08 && rise <= 0.5 && side >= 0.1 && side <= 0.8 && n > 2 && b.h < 0.6)) continue;
      const down = s[1] < 0, foot = down ? at.map((x, i) => x + s[i] * (n - 1)) : at, low = under(t, foot, foot[1]); if (low === null) continue; const more = Math.min(60 - n, Math.floor((foot[1] - low + 0.02) / rise)); if (more < 1) continue;
      t.repeat = { ...t.repeat, count: n + more }; if (!down) t.at = at.map((x, i) => two(x - s[i] * more));
    }
  }
}
// Whoever sits in something is inside all of it: knees, feet, elbows and head on this side of its walls, feet on its floor.
// What they reach through is a real opening (something cut out), or nothing. Returns true if somebody had to move.
const AROUND = /^(chair|bed|table|console|ring|arch|frame|portal|ribs|tower|tree|plant|window|city|island|dome|stairs|ramp|ladder|tube|gate)$/, LIMBS = ['hips', 'chest', 'head', ...['right', 'left'].flatMap((s) => ['shoulder', 'elbow', 'knee', 'foot', 'heel', 'toe'].map((k) => `${s}_${k}`))];
// Do they sit in something big enough to hold them, or between its floor and its sides?
function aboard(list, t) {
  if (!/sit|seat/.test(word(t.pose))) return false; const p = extent(t).at, y = p[1] + 0.5 * scaleOf(t, resolve(t.shape)), solid = list.filter((o) => o !== t && !o.cut && !o.scatter && !o.repeat).map(extent).filter((b) => b.w && !LIVING.has(b.is) && !AROUND.test(b.is)), over = (b) => { const [x, z] = within(b, p); return Math.abs(x) < b.w / 2 && Math.abs(z) < b.d / 2; };
  return solid.some((b) => Math.min(b.w, b.d) >= 1.1 && over(b) && b.at[1] < y + 0.45 && b.at[1] + b.h > y + 0.2) || solid.some((b) => b.h < 0.4 && b.at[1] > 0.15 && Math.abs(b.at[1] + b.h - p[1]) < 0.25 && Math.min(b.w, b.d) >= 1 && over(b));
}
function fitIn(list) {
  let moved = false; const all = list.filter((t) => !t.scatter && !t.repeat).map((t) => ({ t, ...extent(t) })).filter((b) => b.w && !LIVING.has(b.is)), cuts = all.filter((b) => b.t.cut), walls = all.filter((b) => !b.t.cut && !AROUND.test(b.is) && !(Array.isArray(b.t.turn) && Math.abs(Number(b.t.turn[1]) || 0) > 20));
  const open = (p) => cuts.some((c) => { const [x, z] = within(c, p); return Math.abs(x) <= c.w / 2 + 0.02 && Math.abs(z) <= c.d / 2 + 0.02 && p[1] >= c.at[1] - 0.02 && p[1] <= c.at[1] + c.h + 0.02; });
  for (const t of list) {
    const is = resolve(t.shape); if (!/^(person|astronaut|being)$/.test(is) || t.on || !Array.isArray(t.at)) continue; const k = scaleOf(t, is), j0 = t.joints?.[0]; if (!(posed(t) ? j0 && j0.hips[1] < 0.75 && j0.chest[1] - j0.hips[1] > 0.25 : /sit|seat/.test(word(t.pose)))) continue;
    const spots = copies(t), first = spots[0] || t.at, seats = () => (posed(t) ? t.joints : [joints(POSES.sit)]).flatMap((j) => LIMBS.map((n) => outward(t, j[n], k))), was = [...t.at], turned = t.turn, y0 = Number(Array.isArray(t.turn) ? t.turn[0] : t.turn) || 0;
    const step = () => { // how far off they are, as a move
      const base = seats(), hip = base[0], move = [0, 0, 0]; let tight = false;
      const hold = walls.filter((b) => { const [x, z] = within(b, hip); return Math.min(b.w, b.d) >= 1.1 * Math.min(1, k) && Math.abs(x) < b.w / 2 && Math.abs(z) < b.d / 2 && b.at[1] < hip[1] + 0.45 * k && b.at[1] + b.h > hip[1] + 0.2 * k; });
      if (hold.length) { const low = Math.min(...hold.map((b) => b.at[1])), feet = Math.min(...base.map((p) => p[1])); if (feet < low - 0.03 && Math.max(...hold.map((b) => b.at[1] + b.h)) > base[2][1] + low - feet) move[1] = low + 0.06 - feet; }
      const pts = spots.flatMap((s) => base.map((p) => p.map((x, i) => x + s[i] - first[i])));
      for (const b of hold) {
        const c = Math.cos(b.yaw), s = Math.sin(b.yaw), here = pts.filter((p) => p[1] > b.at[1] - 0.05 && p[1] < b.at[1] + b.h + 0.05).map((p) => ({ p, q: within(b, p) })), half = [b.w / 2 - 0.13 * k, b.d / 2 - 0.13 * k];
        const out = here.filter(({ p, q }) => { const over = Math.max(Math.abs(q[0]) / Math.max(half[0], 0.1), Math.abs(q[1]) / Math.max(half[1], 0.1)); return over > 1 && !open(hip.map((x, i) => x + (p[i] - x) / over)) && !open(p); }); if (!out.length) continue;
        const go = [0, 1].map((i) => { const v = here.map(({ q }) => q[i]), a = Math.min(...v), z = Math.max(...v); if (z - a > 2 * half[i]) { tight = true; return -(a + z) / 2; } return a < -half[i] ? -half[i] - a : z > half[i] ? half[i] - z : 0; }); move[0] += c * go[0] + s * go[1]; move[2] += -s * go[0] + c * go[1];
      }
      for (const b of walls) { // a side made of a thin panel: nothing of them goes through to the other side
        if (hold.includes(b) || Math.min(b.w, b.d) > 0.35 || Math.max(b.w, b.d) < 0.9 || b.h < 0.4) continue; const i = b.w < b.d ? 0 : 1, a = within(b, hip), side = Math.sign(a[i]) || 1, wide = i ? b.w : b.d, thick = (i ? b.d : b.w) / 2; let far = 0;
        for (const p of base) { if (p[1] < b.at[1] || p[1] > b.at[1] + b.h || open(p)) continue; const q = within(b, p); if (q[i] * side > 0 || Math.abs(q[1 - i]) > wide / 2) continue; far = Math.max(far, thick + 0.08 * k - q[i] * side); }
        if (far) { const go = [0, 0]; go[i] = side * far; const c = Math.cos(b.yaw), s = Math.sin(b.yaw); move[0] += c * go[0] + s * go[1]; move[2] += -s * go[0] + c * go[1]; }
      }
      return { move, tight, hold };
    };
    let r = step(); if (r.tight && !t.toward) { // too long for it this way round: along it, the nearer of the two ways
      const b = r.hold.sort((a, z) => a.w * a.d - z.w * z.d)[0], along = (b.yaw * 180) / Math.PI + (b.w > b.d ? 90 : 0), off = (a) => Math.abs(((((a - y0) % 360) + 540) % 360) - 180), a = off(along) <= off(along + 180) ? along : along + 180; t.turn = Array.isArray(turned) ? [a, turned[1] || 0, turned[2] || 0] : a; r = step(); }
    for (let i = 0; i < 4 && Math.hypot(...r.move) > 0.015; i++) { t.at = t.at.map((x, n) => (Number(x) || 0) + r.move[n]); r = step(); }
    const by = t.at.map((x, i) => x - (Number(was[i]) || 0)); if (Math.hypot(...by) > 2.5) { t.at = was; t.turn = turned; if (turned === undefined) delete t.turn; continue; } if (Math.hypot(...by) < 0.015 && t.turn === turned) { t.at = was; continue; }
    t.at = t.at.map((x) => Math.round(x * 100) / 100); moved = true;
    for (const o of list) if (o !== t && Array.isArray(o.at) && !o.on && resolve(o.shape) === 'chair' && Math.hypot(o.at[0] - was[0], o.at[2] - was[2]) < 0.6) o.at = o.at.map((x, i) => Math.round(((Number(x) || 0) + by[i]) * 100) / 100); // the seat comes along
  }
  return moved;
}
function build(f) {
  const list = things(f).map((t) => ({ ...t })), said = mentions(f.caption);
  for (const t of list) {
    const is = resolve(t.shape), w = last(t.shape), r = !is || is === 'person' ? roleOf(t.role) || roleOf(t.kind) || roleOf(w === 'person' || w === 'human' ? t.name : t.shape) : '';
    if (is === 'person' || (!is && (r || t.pose))) { if (!t.name && last(t.role || t.shape) !== 'person') t.name = String(t.role || t.shape); t.shape = 'person'; if (!(word(t.role) in ROLES)) t.role = r || 'civilian'; }
    if (resolve(t.shape) === 'table' && !Array.isArray(t.size) && Number(t.size) > 2.6 && !t.repeat && !t.long) t.size = [Number(t.size), 0.9, 1.2];
    if (resolve(t.shape) === 'table' && Array.isArray(t.size) && !t.repeat && !t.long) { // a long table is several set end to end, not one giant
      const [w, h, d] = t.size.map(Number), len = Math.max(w, d), y = Number(Array.isArray(t.turn) ? t.turn[0] : t.turn) || 0, a = ((y + (d > w ? 90 : 0)) * Math.PI) / 180; if (len > 2.6 && len < 40) { const n = Math.round(len / 2.1), at = [0, 1, 2].map((i) => Number(t.at?.[i]) || 0), k = len / n, dir = [Math.cos(a), 0, -Math.sin(a)]; t.long = { is: 'table', at, w, h: h > 0.4 && h < 1.4 ? h : 0.9, d, yaw: (y * Math.PI) / 180 }; t.at = at.map((x, i) => x - (dir[i] * k * (n - 1)) / 2); t.size = k * 1.04; if (d > w) t.turn = y + 90; t.repeat = { count: n, step: dir.map((x) => x * k) }; } }
    if (human(t)) { const h = biggest(t.size), kid = word(t.role) === 'child'; const tiny = /\b(small|smaller|tiny|little|miniature|doll|figurine|model|inch|inches|shrunken|thumb)\b/.test(word(`${t.name || ''} ${t.kind || ''}`)); if (h && !(tiny && h >= 0.05) && (kid ? h < 0.8 || h > 1.6 : h < 1.5)) delete t.size; } // nobody is a doll: a seated height is not a height
    if (t.shape === 'person' && t.wear && typeof t.wear === 'object' && !t.body && !t.move) { const b = POSES[word(t.pose) || 'stand']; if (b) t.body = { ...b }; } // clothes are coloured on a body that is placed joint by joint
    if (resolve(t.shape) === 'beast') { const small = SMALL.find(([w]) => w.test(word(`${t.shape} ${t.kind || ''} ${t.name || ''}`))); if (small) { t.neck ??= 0.02; t.size ??= small[1]; } }
    if (resolve(t.shape) === 'being' && roleOf(t.kind) === 'child') { t.kind = 'hybrid'; t.size ??= 1.2; }
  }
  if (/\b(no one|nobody|room is empty|cell is empty|(has|have|is|are) (gone|left|vanished|disappeared))\b/i.test(f.caption || '')) for (let i = list.length; i--;) if (list[i].added) list.splice(i, 1);
  reach(f, list); turnTo(list, extent, false); f.things = list; const e = eye({ ...f, frame: null }), still = f.camera?.path || f.camera?.live;
  for (const m of said) if (m.count > 4 && m.role && !still) muster(f, list, m, said);
  for (const m of said) { // anyone who is spoken of and missing walks on
    if (m.count > 4 && m.role) continue;
    const all = list.filter((t) => { const is = resolve(t.shape); return m.kind === 'child' ? (is === 'person' && word(t.role) === 'child') || is === 'being' : m.kind === 'human' ? is === 'being' || (human(t) && word(t.role) !== 'child') : LIVING.has(is) && (!human(t) || word(`${t.name} ${t.kind} ${t.role}`).includes(m.noun.replace(/s$/, ''))); }), have = all.length, inTank = m.kind !== 'human' && list.some((t) => t.holds);
    if (have === 1 && m.count === 1 && m.pose && /^(person|being)$/.test(resolve(all[0].shape)) && !posed(all[0]) && (m.pose !== 'stand' || /^(sit|seat|down|lie)$/.test(word(all[0].pose)))) all[0].pose = m.pose; // as the caption has it, but never undoing what was drawn on purpose
    if (have || inTank || (/^(animal|alien)$/.test(m.kind) && list.some((t) => ownShape(t, m.noun)))) continue;
    for (let i = 0; i < m.count && list.length < 30; i++) {
      const t = m.kind === 'alien' ? { shape: 'being', kind: m.noun, pose: m.pose === 'sit' ? 'sit' : m.pose } : m.kind === 'animal' ? { shape: 'beast', kind: m.noun } : { shape: 'person', role: m.role, pose: m.pose, name: m.noun }, h = m.kind === 'child' ? 1.2 : 1.75, all = boxes(f).filter(blocks);
      const desk = m.pose === 'sit' && m.table && !i ? boxes(f).find((b) => /^(table|console)$/.test(b.is)) : null, back = desk && [desk.at[0], 0, desk.at[2] + desk.d / 2 + 0.3], at = (back && seen(e, all, back, h) > 0.35 ? back : null) || spot(f, e, all, h) || [e.at[0] * 0.3 + i * 0.9, 0, e.at[2] + 4.5];
      list.push({ ...t, at, turn: 0, added: true }); f.things = [...list];
    }
  }
  for (const t of list) { // nobody stands inside the furniture or behind it
    const b = extent(t); if (!LIVING.has(b.is) || !/^(person|astronaut|being|beast)$/.test(b.is) || t.move || t.repeat || t.scatter || still || b.h > 4 || t.on || posed(t) || aboard(list, t)) continue; const p = project(e, [b.at[0], b.at[1] + b.h * 0.6, b.at[2]]); if (!p || p.z > 26) continue;
    const sat = /sit|seat/.test(word(t.pose)), all = boxes(f, t).filter((o) => blocks(o) && !(/^(chair|bed)$/.test(o.is) && Math.hypot(o.at[0] - b.at[0], o.at[2] - b.at[2]) < 0.9)), h = sat ? b.h * 0.78 : b.h; if (/down|lie/.test(word(t.pose)) || seen(e, all, b.at, h) >= 0.38) continue;
    const at = spot(f, e, all, h, b.at, t); if (at) { t.at = at.map((x) => Math.round(x * 100) / 100); if (Math.abs(p.x) < FLAT) t.turn ??= 0; }
  }
  for (const t of [...list]) { // nobody sits on air
    if (!human(t) || !/sit|seat/.test(word(t.pose)) || list.length > 28 || t.move) continue; const b = extent(t);
    if (!list.some((o) => { const x = o !== t && extent(o); return x && x.w && !LIVING.has(x.is) && Math.hypot(x.at[0] - b.at[0], x.at[2] - b.at[2]) < Math.max(0.55, Math.min(x.w, x.d) / 2) && x.h < 1.8; })) list.push({ shape: 'chair', ...(t.repeat ? { repeat: t.repeat } : {}), at: [b.at[0], b.at[1], b.at[2] + 0.02], turn: t.turn || 0, size: word(t.role) === 'child' ? 0.8 : 1.2, added: true });
  }
  const settle = () => settleBodies(list, extent, (t) => resolve(t.shape), still, !/\bback to back|backs? (turned|to (each|one))\b/i.test(f.caption || '')); settle(); if (fitIn(list)) settle();
  f.things = list; f.frame = still ? undefined : gather(f, e) || around(f, e) || framing(f, e, said); if (f.frame === 'as is') f.frame = undefined; if (!still) brighten(f); if (!f.frame) delete f.frame;
}
// What moves, moves through the place. A machine under way drives across the ground; when it keeps pace with
// someone who walks, they take steps and everything that stands still goes by; whoever walks gets somewhere.
const WALKER = /^(person|astronaut|being|beast|crawler|strider)$/, PACE = /\b(walk(s|ing)?|follow(s|ing|ed)?|keep(s|ing)? (pace|up)|alongside|beside (you|the (robot|rover|machine))|match(es|ing)?|escort\w*|chas(es|ing)|hunt(s|ing)|run(s|ning)|trot\w*|march\w*|travell?(s|ing)? with)\b/i;
function motion(f) {
  delete f.auto; const go = Number(f.travel) || 0, how = mode(f), e = eye({ ...f, frame: null }), list = things(f).filter((t) => !t.roadside); for (const t of list) { delete t.slide; delete t.lane; delete t.stride; delete t.ride; }
  const moving = go && !f.inside && !/^(none)?$/.test(word(f.ground)), alive = list.filter((t) => WALKER.test(resolve(t.shape)) && !t.scatter), said = PACE.test(`${f.caption || ''} ${(Array.isArray(f.osd) ? f.osd : []).join(' ')}`);
  const pace = moving ? alive.filter((t) => t.with !== false && (t.with || word(t.pose) === 'walk' || /walk|approach|cross/.test(word(t.move)) || said)) : [];
  if (go > 0 && go <= 12 && (how === 'ground' || how === 'swim') && !pace.length) { f.auto = { speed: Math.max(0.6, go) }; }
  for (const t of alive) {
    const is = resolve(t.shape), mv = word(t.move);
    if (moving && !f.auto) { if (pace.includes(t)) { t.stride = true; const y = Number(Array.isArray(t.turn) ? t.turn[0] : t.turn) || 0, off = ((((y - 180) % 360) + 540) % 360) - 180; t.turn = 180 + clamp(off, -22, 22); /* they face the way they are going */ if (/person|astronaut/.test(is)) t.pose = 'walk'; if (/walk|approach|cross|roam/.test(mv)) t.move = 'none'; } continue; }
    if (mv === 'approach') { t.range = clamp(Number(t.range) || 12, 0.5, Math.max(0.5, extent(t).at[2] - e.at[2] - 2.8)); t.stride = true; if (/person|astronaut/.test(is)) t.pose = 'walk'; if (/person|astronaut|being/.test(is)) { const y = Number(Array.isArray(t.turn) ? t.turn[0] : t.turn) || 0, off = (((y % 360) + 540) % 360) - 180; if (Math.abs(off) > 30) t.turn = Array.isArray(t.turn) ? [Math.sign(off) * 20, 0, 0] : Math.sign(off) * 20; } continue; } // nobody comes closer walking backwards
    if (mv === 'cross') { t.move = 'walk'; t.turn = [e.at[0] > extent(t).at[0] ? 270 : 90, 0, 0]; }
    if ((word(t.pose) !== 'walk' && word(t.move) !== 'walk') || (mv && !/^(walk|cross|none)$/.test(mv)) || (t.repeat && !/person|astronaut|being/.test(is))) continue;
    const b = extent(t), turn = Number(Array.isArray(t.turn) ? t.turn[0] : t.turn) || 0, all = boxes(f, t).filter((o) => !o.t.scatter && !(typeof o.t.on === 'string' && named(list, o.t.on, o.t) === t) && o.h > 0.25 && o.w < 60 && !/window|city|dome|island/.test(o.is)), size = f.inside && (Array.isArray(f.inside.size) ? f.inside.size : [7, 3.2, 12]), big = Math.max(b.w, b.d) / 2;
    const spots = t.repeat ? copies(t).slice(0, 60) : [b.at], walls = all.filter((o) => !t.repeat || o.w > 1.5 || o.d > 1.5 || Math.hypot(o.at[0] - e.at[0], o.at[2] - e.at[2]) < 12); // a crowd far away parts round small things
    const roomAt = (deg, from) => { const a = (deg * Math.PI) / 180, d = [-Math.sin(a), -Math.cos(a)], most = Number(t.range) || (big > 1.5 ? 16 : 6); let m = 0; while (m < most) { const p = [from[0] + d[0] * (m + 0.25), from[2] + d[1] * (m + 0.25)]; if (Math.hypot(p[0] - e.at[0], p[1] - e.at[2]) < 2 + big || (size && (Math.abs(p[0]) > size[0] / 2 * 0.8 - big || p[1] < 0.5 || p[1] > size[2] - 0.6 - big)) || walls.some((o) => Math.hypot(o.at[0] - p[0], o.at[2] - p[1]) < big + Math.max(o.w, o.d) / 2 + 0.1)) break; m += 0.25; } return m; }, room = (deg) => Math.min(...spots.map((s) => roomAt(deg, s)));
    let best = turn, far = room(turn); if (far < 1.5) for (const k of [90, -90, 180, 45, -45]) { const m = room(turn + k); if (m > far + 0.4) { best = turn + k; far = m; } }
    if (far < 0.75) { t.move = 'none'; if (/person|astronaut|being/.test(is)) { t.pose = 'stand'; if (t.joints && upright(t.joints)) for (const j of t.joints) { const s = joints({ hips: j.hips }); for (const k of Object.keys(s)) if (/_(knee|foot|heel|toe)$/.test(k)) j[k] = s[k]; } } continue; } // no room to walk: they stand, not frozen in the middle of a step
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
  for (const t of list) { // what somebody carries keeps to them, step by step
    const who = typeof t.on === 'string' && named(list, t.on, t); if (!who || who.on || who.repeat || who.scatter || !/^(person|astronaut|being)$/.test(resolve(who.shape))) continue;
    const goes = who.stride || /^(walk|approach|roam|circle|wander)$/.test(word(who.move)); if (/^(walk|approach|cross|roam|circle|wander|none)$/.test(word(t.move))) delete t.move; if (goes) { t.ride = Object.fromEntries(['shape', 'role', 'kind', 'size', 'at', 'turn', 'pose', 'body', 'joints', 'move', 'speed', 'range', 'stride'].filter((k) => who[k] !== undefined).map((k) => [k, who[k]])); delete t.slide; }
  }
  f.things = list;
}
/* ---------- groups ---------- */
// Everybody in the picture, one by one, whether placed singly or drawn as a row.
export function folk(f) {
  return things(f).filter((t) => /^(person|astronaut|being)$/.test(resolve(t.shape)) && !t.scatter).flatMap((t) => { const b = extent(t), h = /sit|seat/.test(word(t.pose)) ? b.h * 0.78 : b.h, one = !t.repeat; return copies(t).slice(0, 80).map((at) => ({ t, one, at, h, mid: [at[0], at[1] + h * 0.6, at[2]] })); }).filter((b) => b.h < 4);
}
const inShot = (e, b, all) => { const p = project(e, b.mid); return !!p && Math.abs(p.x) < FLAT * 0.94 && Math.abs(p.y) + (b.h * 0.25 * e.zoom) / p.z < 0.95 && (b.h * e.zoom) / p.z > 0.07 && (!all || seen(e, all, b.at, b.h) >= 0.25); };
// Those who can be told apart: in shot, not behind a wall or a table, and not hidden by whoever stands in front of them.
function apart(e, who, walls) {
  const ps = who.map((b) => ({ b, p: inShot(e, b, walls) && project(e, b.mid) })).filter((x) => x.p); return ps.filter(({ b, p }) => { const w = (b.h * 0.13 * e.zoom) / p.z; return !ps.some((o) => o.b !== b && o.p.z < p.z - 0.05 && Math.abs(o.p.x - p.x) < w && Math.abs(o.p.y - p.y) < w * 2.2); }).map((x) => x.b);
}
// How many there are, and how many the camera has in view.
export function census(f) { if (f?.scene !== 'build') return null; const all = folk(f); return { all: all.length, shown: apart(eye(f), all, boxes(f).filter(blocks)).length }; }
// A group the words number and the picture lacks takes its places: along the tables if there are any, or else in rows.
function muster(f, list, m, said) {
  const named = (t) => t.name && /[A-Z]/.test(t.name) && String(f.caption).includes(String(t.name).split(/\s+/).pop()), other = (b) => b.one && said.some((x) => x !== m && x.role && x.role !== m.role && x.role === word(b.t.role)), have = folk(f).filter((b) => !named(b.t) && !other(b) && (m.kind === 'child') === (word(b.t.role) === 'child')).length; const apart = said.reduce((n, x) => n + (x !== m && x.role === m.role && x.count < 5 && x.noun !== m.noun ? x.count : 0), 0); let need = m.count + (have >= apart ? apart : have) - have; if (need < Math.max(1, m.count * 0.15) || list.length > 24) return;
  const s = f.inside && (Array.isArray(f.inside.size) ? f.inside.size : [7, 3.2, 12]), who = { shape: 'person', role: m.role, name: m.noun, added: true }, put = (t) => { list.push(t); f.things = [...list]; }, r = (x) => Math.round(x * 100) / 100;
  const tables = boxes(f).map((b) => (b.t.long ? { ...b, ...b.t.long } : b)).filter((b) => /^(box|table|console)$/.test(b.is) && !b.t.cut && (!b.t.repeat || b.t.long) && b.at[1] < 0.3 && b.h > 0.45 && b.h < 1.5 && Math.max(b.w, b.d) > 2.4 && Math.min(b.w, b.d) < 3.2);
  if (m.pose !== 'walk' && tables.length) {
    const mid = s ? [0, s[2] / 2] : [0, 10], sides = []; for (const b of tables) { const c = Math.cos(b.yaw), n = Math.sin(b.yaw), x = [c, -n], z = [n, c], [along, off, len, deep] = b.w > b.d ? [x, z, b.w, b.d] : [z, x, b.d, b.w];
      for (const k of [1, -1]) { const p = [b.at[0] + off[0] * k * (deep / 2 + 0.5), b.at[2] + off[1] * k * (deep / 2 + 0.5)], fits = !s || (Math.abs(p[0]) < s[0] / 2 - 0.35 && p[1] < s[2] - 0.4 && p[1] > 0.8), taken = folk(f).some((q) => Math.hypot(q.at[0] - p[0], q.at[2] - p[1]) < len / 2 && Math.abs((q.at[0] - p[0]) * off[0] + (q.at[2] - p[1]) * off[1]) < 0.6); if (fits && !taken) sides.push({ p, along, len, face: [-off[0] * k, -off[1] * k], out: Math.hypot(p[0] - mid[0], p[1] - mid[1]) - Math.hypot(b.at[0] - mid[0], b.at[2] - mid[1]) }); } }
    sides.sort((a, b) => b.out - a.out); const room = sides.map((q) => Math.max(1, Math.floor(q.len / 0.75))), use = []; let cap = 0; for (let i = 0; i < sides.length && (cap < need || i < tables.length); i++) { use.push(i); cap += room[i]; }
    let left = need; use.forEach((i, j) => { const q = sides[i], n = Math.min(room[i], Math.ceil(left / (use.length - j))); if (n < 1) return; left -= n; const gap = Math.min(1.5, q.len / n), from = -((n - 1) / 2) * gap; put({ ...who, pose: m.pose || 'sit', turn: Math.round((Math.atan2(-q.face[0], -q.face[1]) * 180) / Math.PI), at: [r(q.p[0] + q.along[0] * from), 0, r(q.p[1] + q.along[1] * from)], ...(n > 1 ? { repeat: { count: n, step: [r(q.along[0] * gap), 0, r(q.along[1] * gap)] } } : {}) }); }); need = left; if (need < 1) return;
  }
  const wide = s ? s[0] - 1.6 : 11, deep = s ? s[2] : 40, most = Math.max(2, Math.floor(wide / 1.05)), even = [1, 2, 3, 4, 5, 6].find((k) => need % k === 0 && need / k <= Math.min(most, 14)), per = even ? need / even : Math.min(need, most), rows = even || Math.min(6, Math.floor(need / per)), left = even ? 0 : Math.min(per, need - per * rows), far = Math.max(3.5, Math.min(deep - (rows + (left ? 1 : 0)) * 1.3 - 0.6, Math.max(6, deep * 0.45)));
  const total = rows + (left > 0 ? 1 : 0), row = (n, k) => put({ ...who, pose: m.pose || 'stand', turn: 0, at: [r((-(n - 1) / 2) * 1.05 + (total > 1 && n === per ? (k % 2 ? 0.26 : -0.26) : 0)), 0, r(far + k * 1.3)], ...(n > 1 ? { repeat: { count: n, step: [1.05, 0, 0] } } : {}) }); // each row stands in the gaps of the one before
  for (let k = 0; k < rows; k++) row(per, k); if (left > 0) row(left, rows);
}
// A group belongs in the picture whole. The camera turns, widens, and if it is fixed to a wall may hang elsewhere, until everybody can be counted.
function gather(f, e) {
  const from = word(f.from); if (/cockpit|porthole|satellite|telescope/.test(from)) return null; const who = folk(f).filter((b) => Math.hypot(...b.mid.map((x, i) => x - e.at[i])) < 60); if (who.length < 5 && !who.some((b) => !b.one)) return null;
  const walls = boxes(f).filter(blocks), value = (g) => apart(g, who, walls).reduce((n, b) => n + (b.one ? 2 : 1), 0), most = who.reduce((n, b) => n + (b.one ? 2 : 1), 0), size = (g) => { const z = who.map((b) => { const p = project(g, b.mid); return p ? (b.h * g.zoom) / p.z : 0; }).sort((a, b) => a - b); return z[z.length >> 1]; };
  if (value(e) >= most * 0.95 && size(e) > 0.3) return 'as is'; // everybody is in view already: do not close in on one of them
  const aim = (at) => { let look = [0, 1, 2].map((i) => who.reduce((n, b) => n + b.mid[i], 0) / who.length), g = { at, to: look, zoom: 1 }, half = [1, 1]; for (let k = 0; k < 4; k++) { const ps = who.map((b) => { const p = project(g, b.mid); return p && { ...p, r: b.h / 2 / p.z }; }).filter(Boolean); if (!ps.length) return null; const x0 = Math.min(...ps.map((p) => p.x - p.r * 0.5)), x1 = Math.max(...ps.map((p) => p.x + p.r * 0.5)), y0 = Math.min(...ps.map((p) => p.y - p.r)), y1 = Math.max(...ps.map((p) => p.y + p.r)), { f: w, s, v } = lensOf(g), d = Math.hypot(...look.map((x, i) => x - at[i])); half = [(x1 - x0) / 2, (y1 - y0) / 2]; look = look.map((_, i) => at[i] + d * (w[i] + ((x0 + x1) / 2) * s[i] + ((y0 + y1) / 2) * v[i])); g = { at, to: look, zoom: 1 }; }
    return { ...g, zoom: clamp(1 / Math.max(half[0] / (FLAT * 0.86), half[1] / 0.82, 0.01), 0.62, mode(f) ? 2 : 3.6) }; };
  const s = f.inside && (Array.isArray(f.inside.size) ? f.inside.size.map(Number) : [7, 3.2, 12]), spots = [e.at]; if (!mode(f) && s && s.every(Number.isFinite)) for (const y of [0.72, 0.9]) for (const x of [0, -0.8, 0.8]) for (const z of [0.3, s[2] - 0.8]) spots.push([(x * s[0]) / 2, Math.min(s[1] * y, 7), z]);
  let best = null; spots.forEach((at, i) => { const g = aim(at); if (!g) return; const v = value(g) / most + Math.min(size(g), 0.4) * 0.5 - (i ? 0.12 : 0) - (i && at[2] > 1 ? 0.08 : 0); if (!best || v > best.v) best = { v, g, i }; }); if (!best || value(best.g) < value(e)) return 'as is';
  const r = (x) => Math.round(x * 100) / 100; return { ...(best.i ? { at: best.g.at.map(r) } : {}), look: best.g.to.map(r), zoom: r(best.g.zoom) };
}
// Nobody the words count on sits in the dark: a row with no lamp near it gets a soft one.
function brighten(f) {
  const rows = things(f).filter((t) => t.repeat && /^(person|astronaut|being)$/.test(resolve(t.shape))); if (!f.inside || !rows.length) return actor(f); const lamps = (Array.isArray(f.lamps) ? f.lamps : []).filter((l) => l && !l.added), s = Array.isArray(f.inside.size) ? f.inside.size : [7, 3.2, 12], e = eye(f);
  for (const t of rows) { const at = copies(t), c = [0, 2].map((i) => at.reduce((n, p) => n + p[i], 0) / at.length); if (lamps.length > 4 || lamps.some((l) => Array.isArray(l.at) && Math.hypot(l.at[0] - c[0], l.at[2] - c[1]) < 4 && (l.power ?? 1) > 0.5)) continue; const d = Math.hypot(e.at[0] - c[0], e.at[2] - c[1]) || 1; lamps.push({ at: [c[0] + ((e.at[0] - c[0]) / d) * 1.2, Math.min(s[1] - 0.4, 3.4), c[1] + ((e.at[2] - c[1]) / d) * 1.2].map((x) => Math.round(x * 100) / 100), color: lamps[0]?.color || '#ffe6c4', power: 1.2, added: true }); }
  if (lamps.length) f.lamps = lamps;
}
// Whoever the picture is about is not a black shape against the light: a weak lamp on the camera's side.
function actor(f) {
  const e = eye(f), t = things(f).filter((x) => x.joints && !x.move).sort((a, b) => Math.hypot(a.at[0] - e.at[0], a.at[2] - e.at[2]) - Math.hypot(b.at[0] - e.at[0], b.at[2] - e.at[2]))[0]; if (!t) return; const lamps = (Array.isArray(f.lamps) ? f.lamps : []).filter((l) => l && !l.added), b = extent(t), d = Math.hypot(e.at[0] - b.at[0], e.at[2] - b.at[2]) || 1, to = [(e.at[0] - b.at[0]) / d, (e.at[2] - b.at[2]) / d];
  if (lamps.length > 4 || lamps.some((l) => { const x = l.at?.[0] - b.at[0], z = l.at?.[2] - b.at[2], r = Math.hypot(x, z) || 1; return r < 5 && (x * to[0] + z * to[1]) / r > 0.45 && (l.power ?? 1) > 0.4; })) { if (lamps.length) f.lamps = lamps; return; }
  const s = f.inside && (Array.isArray(f.inside.size) ? f.inside.size : [7, 3.2, 12]), q = Math.min(1.9, d * 0.7); lamps.push({ at: [b.at[0] + to[0] * q - to[1] * 0.7, Math.min(b.at[1] + b.h + 0.5, s ? s[1] - 0.3 : 99), b.at[2] + to[1] * q + to[0] * 0.7].map((x) => Math.round(x * 100) / 100), color: lamps[0]?.color || '#dfe6f0', power: 0.55, added: true }); f.lamps = lamps;
}
// Turn and zoom the camera when the people in a place would be out of shot or only a few dots.
// What the hands are doing has to be seen: when a back or a wall hides them, the camera stands somewhere better.
function around(f, e) {
  if (/cockpit|porthole|satellite|telescope/.test(word(f.from)) || mode(f)) return null; const all = things(f).filter((t) => t.joints && !t.repeat && !t.scatter && !t.move), near = all.map((t) => [Math.hypot(...extent(t).at.map((x, i) => x - e.at[i])), t]).sort((a, b) => a[0] - b[0]).filter((x) => x[0] < 30), t = near[0]?.[1]; if (!t) return null;
  const walls = boxes(f).filter((b) => blocks(b) && !b.t.on), k = extent(t).h / Math.max(...t.joints.map((j) => j.head[1] + 0.16)), out = (p) => outward(t, p, k), busy = t.joints.flatMap((j, i) => ['right_hand', 'left_hand'].filter((h) => frames(t)[i]?.[h] || frames(t)[0][h]).map((h) => out(j[h]))), core = [out(t.joints[0].hips), out(t.joints[0].chest), out(t.joints[0].head)], mid = core[0].map((x, i) => (x + core[2][i]) / 2);
  const gap = (a, b, c) => { const u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]), s = clamp(dot(u, v) / (dot(u, u) || 1), 0, 1); return s > 0.99 ? 9 : Math.hypot(...v.map((x, i) => x - u[i] * s)); };
  const shown = (at) => busy.filter((h) => core.every((c) => gap(at, h, c) > 0.15) && [0.25, 0.5, 0.75].every((s) => gap(at, h, core[0].map((x, i) => x + (core[1][i] - x) * s)) > 0.15) && !walls.some((b) => meets(b, at, h, -0.02) < 0.94)).length, plain = (at) => seen({ at, to: mid, zoom: 1 }, walls, extent(t).at, Math.max(core[2][1] - extent(t).at[1], 0.4));
  const told = word(f.caption), others = [...near.filter(([d]) => d < near[0][0] + 5).map((x) => extent(x[1])), ...things(f).filter((x) => !x.joints && !x.on && x.name && !x.repeat && !x.scatter && String(x.name).toLowerCase().split(/[^a-z]+/).some((w) => w.length > 2 && !/^(the|and|his|her|old|small)$/.test(w) && new RegExp(`\\b${w}s?\\b`).test(told))).map(extent).filter((b) => b.w && b.w < 5 && b.h < 4 && Math.hypot(b.at[0] - mid[0], b.at[2] - mid[2]) < 7)], aim = (at) => { const look = others.length > 1 ? [0, 1, 2].map((i) => others.reduce((n, b) => n + b.at[i] + (i === 1 ? b.h / 2 : 0), 0) / others.length) : mid, d = Math.hypot(...look.map((x, i) => x - at[i])), tall = Math.max(...others.map((b) => b.h), 1), wide = Math.max(...others.map((b) => Math.hypot(b.at[0] - look[0], b.at[2] - look[2]) + Math.max(0.6, Math.max(b.w, b.d) * 0.6))); const r = (x) => Math.round(x * 100) / 100; return { look: look.map(r), zoom: r(clamp(Math.min((0.62 * 2 * d) / tall, (FLAT * 0.8 * d) / wide), 0.8, 4.6)) }; };
  const yaw = ((Number(Array.isArray(t.turn) ? t.turn[0] : t.turn) || 0) * Math.PI) / 180, back = (at) => { const x = at[0] - mid[0], z = at[2] - mid[2], l = Math.hypot(x, z) || 1; return (x * -Math.sin(yaw) + z * -Math.cos(yaw)) / l < -0.8 ? 0.7 : 0; }; // straight from behind shows little
  const bust = (x) => outward(x, x.joints[0].chest, extent(x).h / Math.max(...x.joints.map((j) => j.head[1] + 0.16))), self = bust(t), pals = near.filter(([, x]) => x !== t).map(([, x]) => bust(x)).filter((p) => Math.hypot(...p.map((x, i) => x - self[i])) < 1.6); // two people close together: neither may hide the other
  const one = (at) => pals.filter((p) => { const far = (q) => Math.hypot(...q.map((x, i) => x - at[i])); return (far(p) > far(self) ? gap(at, p, self) : gap(at, self, p)) < 0.26; }).length;
  if (shown(e.at) >= busy.length && plain(e.at) >= 0.5 && !back(e.at) && !one(e.at)) return aim(e.at); const s = f.inside && (Array.isArray(f.inside.size) ? f.inside.size : [7, 3.2, 12]), a0 = Math.atan2(e.at[0] - mid[0], e.at[2] - mid[2]), hi = Math.max(1.45, core[2][1] * 0.95); let best = null;
  for (const d of [3.2, 2.5, 4.2]) for (const g of [35, -35, 60, -60, 85, -85, 110, -110, 140, -140, 180]) { const at = [mid[0] + Math.sin(a0 + (g * Math.PI) / 180) * d, hi, mid[2] + Math.cos(a0 + (g * Math.PI) / 180) * d]; if (s && (Math.abs(at[0]) > s[0] / 2 - 0.3 || at[2] > s[2] - 0.3 || at[2] < 0.2 || at[1] > s[1] - 0.2)) continue; if (walls.some((b) => meets(b, at, [at[0], at[1] + 0.01, at[2]], 0.25) === 0)) continue; const v = shown(at) * 2 + plain(at) - back(at) - one(at) * 2.5 - Math.abs(g) / 400 - Math.abs(d - 3.2) / 8; if (!best || v > best.v + 1e-6) best = { v, at }; }
  if (!best || best.v <= shown(e.at) * 2 + plain(e.at) - back(e.at) - one(e.at) * 2.5) return aim(e.at); return { at: best.at.map((x) => Math.round(x * 100) / 100), ...aim(best.at) };
}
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
export const FAR = (e, x, y, m) => { const { f, s, v } = lensOf(e), d = f.map((q, i) => x * FLAT * s[i] + y * v[i] + e.zoom * q), l = Math.hypot(...d); return d.map((q, i) => e.at[i] + (q / l) * m); }; // the place m metres away, seen at x, y
export function pointed(f, e, x, y) {
  const { f: w, s, v } = lensOf(e), d = [0, 1, 2].map((i) => x * FLAT * s[i] + y * v[i] + e.zoom * w[i]), l = Math.hypot(...d), far = e.at.map((p, i) => p + d[i] / l); let best = null;
  for (const t of things(f)) {
    const b = extent(t); if (!b.w || t.cut) continue; const reps = t.repeat && typeof t.repeat === 'object' ? Math.min(20, biggest(t.repeat.count) || 5) : 1, st = Array.isArray(t.repeat?.step) ? t.repeat.step.map(Number) : [0, 0, Number(t.repeat?.step) || b.d * 1.6];
    for (let i = 0; i < reps; i++) for (const [at, yaw] of [[b.at.map((p, k) => p + st[k] * i), b.yaw]].flatMap((q) => [q, ...echoes(t, f, q[0]).map(([x, z, side]) => [[x, q[0][1], z], side ? Math.PI / 2 - b.yaw : -b.yaw])])) { const dist = Math.hypot(...at.map((p, k) => p - e.at[k])), m = meets({ ...b, at, yaw }, e.at, far, Math.min(0.02 * dist, 0.6)); if (m === Infinity || (m === 0 && Math.max(b.w, b.d) > 6)) continue; const score = m + Math.min(Math.max(b.w, b.h, b.d), 40) * 0.12; if (!best || score < best.score) best = { score, t, metres: Math.max(0.1, m), box: { ...b, at, yaw } }; }
  }
  return best ? { name: nameOf(best.t), metres: best.metres, box: best.box } : surface(f, e, d.map((x) => x / l));
}
function surface(f, e, d) { // nothing there but the place itself
  if (f.flight && !f.inside) { const s = sighted(f, d); if (s) return { ...s, place: true }; }
  const s = f.inside && (Array.isArray(f.inside.size) ? f.inside.size.map(Number) : [7, 3.2, 12]), kind = word(f.inside?.shape || f.inside), out = f.camera?.outside || f.underwater && !s, g = word(f.ground), up = d[1] < -0.001 ? -e.at[1] / d[1] : Infinity;
  if (s && !out && s.every(Number.isFinite)) { const t = [[up, 'floor'], [d[1] > 0.001 ? (s[1] - e.at[1]) / d[1] : Infinity, 'ceiling'], [d[0] < -0.001 ? (-s[0] / 2 - e.at[0]) / d[0] : Infinity, 'left wall'], [d[0] > 0.001 ? (s[0] / 2 - e.at[0]) / d[0] : Infinity, 'right wall'], [d[2] > 0.001 ? (s[2] - e.at[2]) / d[2] : Infinity, /tunnel|tube/.test(kind) ? 'far end' : 'back wall'], [d[2] < -0.001 ? (-1 - behind(f) - e.at[2]) / d[2] : Infinity, /tunnel|tube|cave/.test(kind) ? 'way back' : 'wall behind']].filter((x) => x[0] > 0).sort((a, b) => a[0] - b[0])[0]; return t && { name: t[1] === 'ceiling' && /cave/.test(kind) ? 'roof of the cave' : t[1], metres: t[0], place: true }; }
  if (g && g !== 'none' && up < 400) return { name: /water|ocean|sea/.test(g) ? 'water' : /ice|snow/.test(g) ? 'ice' : /sand|salt|dune/.test(g) ? 'sand' : 'ground', metres: up, place: true };
  return { name: g && g !== 'none' && up < Infinity ? 'horizon' : f.underwater ? 'dark water' : f.sky && /space|star/.test(word(f.sky?.kind || f.sky)) || g === 'none' ? 'space beyond' : 'sky', metres: 0, place: true };
}
// Where a box lies in the picture, from -1 to 1: {x, y, w, h}
export function outline(e, b) {
  const c = Math.cos(b.yaw), n = Math.sin(b.yaw), ps = []; for (const i of [-1, 1]) for (const j of [0, 1]) for (const k of [-1, 1]) { const x = (i * b.w) / 2, z = (k * b.d) / 2, p = project(e, [b.at[0] + c * x + n * z, b.at[1] + j * b.h, b.at[2] - n * x + c * z]); if (!p) return null; ps.push([p.x / FLAT, p.y]); }
  const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]), a = Math.min(...xs), z = Math.max(...xs), l = Math.min(...ys), t = Math.max(...ys); return { x: (a + z) / 2, y: (l + t) / 2, w: z - a, h: t - l };
}
