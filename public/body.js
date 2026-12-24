// A body that can take any position. The game master says where the hands, feet, hips, chest and
// head are, in the person's own space ([to their right, up, forward], metres, for a grown person),
// or simply what a hand touches; elbows and knees are worked out here. No list of gestures exists.
const n3 = (v, d) => (Array.isArray(v) ? d.map((x, i) => (Number.isFinite(+v[i]) && v[i] !== null ? Math.max(-3, Math.min(4, +v[i])) : x)) : [...d]);
const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k), sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0), len = (a) => Math.hypot(...a), unit = (a, d = [0, 1, 0]) => { const l = len(a); return l > 1e-5 ? a.map((x) => x / l) : d; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const square = (v, to, d) => { const p = add(v, to, -dot(v, to)); return len(p) > 0.12 ? unit(p) : unit(add(d, to, -dot(d, to)), [1, 0, 0]); }; // v, made perpendicular to "to"
const round = (a) => a.map((x) => Math.round(x * 1000) / 1000);
export const PARTS = ['hips', 'chest', 'head', 'right_hand', 'left_hand', 'right_foot', 'left_foot'];
const REACH = 0.56, LEG = 0.87;

// Where the middle joint of an arm or a leg goes, and the end, if it was out of reach.
function bend(a, b, l1, l2, pole) {
  let d = sub(b, a), l = len(d); const far = (l1 + l2) * 0.995; if (l > far) { d = d.map((x) => (x * far) / l); l = far; b = add(a, d); } if (l < 0.08) { b = add(a, unit(d, [0, -1, 0]), 0.08); d = sub(b, a); l = 0.08; }
  const u = unit(d), k = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(l1 * l1 - k * k, 0)); return [add(add(a, u, k), square(pole, u, [0, 0.3, 1]), h), b];
}
// One position of the whole body: all joints, filled in and within reach.
export function joints(body) {
  const b = body && typeof body === 'object' ? body : {}, hips = n3(b.hips, [0, 0.94, 0]), chest0 = n3(b.chest, add(hips, [0, 0.49, 0])), up = unit(sub(chest0, hips)), chest = add(hips, up, Math.max(0.36, Math.min(0.52, len(sub(chest0, hips))))), front = square(n3(b.front, [0, 0, 1]), up, [0, 1, 0]), R = cross(up, front);
  const head0 = n3(b.head, add(chest, unit(add(up, [0, 1, 0], 0.7)), 0.25)), nk = unit(sub(head0, chest), up), head = add(chest, nk, Math.max(0.2, Math.min(0.27, len(sub(head0, chest))))), face = unit(n3(b.face, front), front), hr = unit(cross(Math.abs(dot(nk, face)) > 0.9 ? add(up, front, -0.6) : nk, face), R), hu = cross(face, hr), o = { hips, chest, head, hr, hu, face };
  for (const [s, k] of [['right', 1], ['left', -1]]) {
    const sh = add(add(chest, R, 0.2 * k), up, -0.03), out = R.map((x) => x * k), hand = n3(b[`${s}_hand`], add(add(sh, up, -0.53), add(out.map((x) => x * 0.05), front, 0.07))), el = Array.isArray(b[`${s}_elbow`]) ? sub(n3(b[`${s}_elbow`], sh), sh) : add(add(out.map((x) => x * 0.75), up, -0.75), front, -0.55), [e, h] = bend(sh, hand, 0.29, 0.27, el);
    const hp = add(hips, R, 0.095 * k), ft = add(n3(b[`${s}_foot`], [hp[0] * 1.05, 0, hp[2]]), [0, 0.09, 0]), [kn, an] = bend(hp, ft, 0.44, 0.43, Array.isArray(b[`${s}_knee`]) ? sub(n3(b[`${s}_knee`], hp), hp) : add(add(front, out, 0.18), up, 0.05));
    const shin = unit(sub(an, kn), [0, -1, 0]), flat = square([front[0], 0, front[2]], [0, 1, 0], [0, 0, 1]), toe = Array.isArray(b[`${s}_toes`]) ? unit(n3(b[`${s}_toes`], flat)) : Math.abs(shin[1]) < 0.35 && kn[1] < 0.25 ? shin : square(flat, shin, flat), sole = square([0, -1, 0], toe, shin);
    Object.assign(o, { [`${s}_shoulder`]: sh, [`${s}_elbow`]: e, [`${s}_hand`]: h, [`${s}_hip`]: hp, [`${s}_knee`]: kn, [`${s}_foot`]: an, [`${s}_heel`]: add(add(an, sole, 0.045), toe, -0.03), [`${s}_toe`]: add(add(an, sole, 0.055), toe, 0.155) });
  }
  return o;
}
export const frames = (t) => (Array.isArray(t.body) ? t.body : [t.body]).filter((b) => b && typeof b === 'object').slice(0, 6);
export const posed = (t) => !!(t && t.body && frames(t).length);
export const solve = (t) => frames(t).map((b, i, all) => joints(i ? { ...all[0], ...b } : b)); // later positions only say what changes
export const LOOKS = { grey: [1.35, 0.55, 1.45], tall: [2.2, 0.72, 1.02], hybrid: [1.45, 0.75, 1.16], mantid: [1.95, 0.5, 1.1], luminous: [1.9, 0.62, 1.1], shadow: [1.9, 0.7, 1] }; // height, thickness, head
export function measure(t, js) { const all = js.flatMap((j) => Object.entries(j).filter(([k]) => !/^(hr|hu|face)$/.test(k)).map(([, v]) => v)), m = (i) => Math.max(...all.map((p) => Math.abs(p[i]))), top = Math.max(...all.map((p) => p[1])) + 0.16, low = Math.min(0, ...all.map((p) => p[1])), w = 2 * Math.max(m(0), m(2), -low * 1.4) + 0.4; return [w, Math.max(top, 0.3), w]; }

const F = (x) => { const s = String(Math.round((+x || 0) * 1e4) / 1e4), f = /[.e]/.test(s) ? s : `${s}.`; return f[0] === '-' ? `(${f})` : f; }, V = (a) => `vec3(${F(-a[0])},${F(a[1])},${F(-a[2])})`; // people face -z in the shader, so right and forward turn round
const SENT = ['hips', 'chest', 'head', 'hr', 'hu', 'face', ...['right', 'left'].flatMap((s) => ['shoulder', 'elbow', 'hand', 'hip', 'knee', 'foot', 'heel', 'toe'].map((k) => `${s}_${k}`))];
// Is a hand doing something of its own (holding, pointing, touching), or just hanging there?
export function occupied(t, js, s) { return (t.held || []).includes(s) || frames(t).some((b) => b[`${s}_hand`] && !Array.isArray(b[`${s}_hand`])) || js.some((j) => { const h = j[`${s}_hand`]; return h[1] > j.hips[1] + 0.14 || Math.abs(h[0]) > 0.55 || h[0] * (s === 'right' ? 1 : -1) < -0.02; }); }
// Only somebody upright can walk: not who crawls, sits, kneels or lies.
export const upright = (js) => js.every((j) => j.hips[1] > 0.74 && j.hips[1] < 1.1 && j.chest[1] - j.hips[1] > 0.36);
// Shader text for one body. Parts: 11 top, 21 sleeves, 12 legs, 13 skin, 14 hair, 15 hat, 18 and 19 shoes (right, left), 22 hands, 2 eyes.
export function figure(id, t, js, { thin = 1, big = 1, hat = 0, bald = 0, gait = '', each = false } = {}) {
  const name = Object.fromEntries(SENT.map((k, i) => [k, js.length > 1 || gait ? `j${id}x${i}` : V(js[0][k])])), J = (k) => name[k], r = (x) => F(x * thin); let decl = '', set = '';
  if (js.length > 1) { const beat = Math.max(0.12, Math.min(20, +t.beat || 0.8)), n = js.length; decl = `vec3 ${SENT.map((_, i) => `j${id}x${i}`).join(',')};`; set = `{float a=mod(uT/${F(beat)},${F(n)});${js.map((_, i) => `float s${i}=smoothstep(${F(i)},${F(i + 1)},a);`).join('')}${SENT.map((k, i) => `j${id}x${i}=${V(js[0][k])}${js.map((j, m) => { const d = sub(js[(m + 1) % n][k], j[k]); return len(d) > 1e-4 ? `+${V(d)}*s${m}` : ''; }).join('')};`).join('')}}`; }
  if (gait) { // legs and free arms take steps; what the hands are busy with stays as it was described
    decl ||= `vec3 ${SENT.map((_, i) => `j${id}x${i}`).join(',')};`; set ||= SENT.map((k, i) => `j${id}x${i}=${V(js[0][k])};`).join(''); const low = js[0].hips[1] - 0.94, busy = ['right', 'left'].filter((s) => occupied(t, js, s));
    set += `{${gait}float o=gDip(.85,gSt)${low ? `+${F(low)}` : ''};${SENT.filter((k) => !/^(hr|hu|face)$|knee|foot|heel|toe/.test(k)).map((k) => `${J(k)}.y-=o;`).join('')}${['right', 'left'].map((s, i) => `gLeg(${J(`${s}_hip`)},gPh${i ? '+.5' : ''},${['knee', 'foot', 'heel', 'toe'].map((k) => J(`${s}_${k}`)).join(',')});${busy.includes(s) ? '' : `gArm(${J(`${s}_shoulder`)},gPh${i ? '+.5' : ''},${J(`${s}_elbow`)},${J(`${s}_hand`)});`}`).join('')}}`;
  }
  const inner = each ? set : ''; if (each) set = '';
  const side = (s, shoe) => `r=mn(r,smin(limb(p,${J(`${s}_hip`)},${J(`${s}_knee`)},${r(0.082)},${r(0.055)}),limb(p,${J(`${s}_knee`)},${J(`${s}_foot`)},${r(0.053)},${r(0.043)}),.02),12.);r=mn(r,smin(cap(p,${J(`${s}_heel`)},${J(`${s}_toe`)},${r(0.046)}),length(p-${J(`${s}_foot`)})-${r(0.05)},.03),${shoe}.);
 r=mn(r,min(limb(p,${J(`${s}_shoulder`)},${J(`${s}_elbow`)},${r(0.054)},${r(0.042)}),limb(p,${J(`${s}_elbow`)},mix(${J(`${s}_elbow`)},${J(`${s}_hand`)},.84),${r(0.041)},${r(0.034)})),21.);r=mn(r,cap(p,mix(${J(`${s}_elbow`)},${J(`${s}_hand`)},.9),mix(${J(`${s}_elbow`)},${J(`${s}_hand`)},1.12),${r(0.036)}),22.);`;
  const hd = `vec3 e=p-${J('head')},h=vec3(dot(e,${J('hr')}),dot(e,${J('hu')}),dot(e,${J('face')}))/${F(big)};`, alien = thin < 1;
  return { decl, set, src: `vec2 b${id}(vec3 p){${inner}p.y+=.004*sin(uT*1.3+${F(id)});vec2 r=vec2(9.,0.);
 float to=min(cap(p,mix(${J('chest')},${J('right_shoulder')},.55),mix(${J('hips')},${J('right_hip')},.7),${r(0.108)}),cap(p,mix(${J('chest')},${J('left_shoulder')},.55),mix(${J('hips')},${J('left_hip')},.7),${r(0.108)}));to=smin(to,cap(p,${J('right_shoulder')},${J('left_shoulder')},${r(0.066)}),.07);to=smin(to,cap(p,mix(${J('chest')},${J('hips')},.12),mix(${J('chest')},${J('hips')},.95),${r(0.112)}),.05);to=smin(to,cap(p,${J('right_hip')},${J('left_hip')},${r(0.098)}),.06);r=mn(r,to,11.);
 ${side('right', 18)}${side('left', 19)}
 ${hd}float d=smin(ell(h,vec3(.078,.115,.095))*${F(big)},cap(p,mix(${J('chest')},${J('head')},.1),mix(${J('chest')},${J('head')},.7),${r(0.046)}),.04);d=smin(d,(length(h-vec3(0,-.012,.098))-.011)*${F(big)},.02);r=mn(r,d,13.);
 ${alien || bald ? '' : `r=mn(r,max(ell(h-vec3(0,.025,-.012),vec3(.09,.115,.105)),h.z-.035-max(0.,.035+h.y)*.55)*${F(big)},14.);`}${hat ? 'r=mn(r,cyl(h-vec3(0,.1,-.005),.108,.032)-.012,15.);r=mn(r,max(cyl(h-vec3(0,.07,.06),.105,.006),.06-h.z),14.);' : ''}
 r=mn(r,ell(vec3(abs(h.x),h.yz)-vec3(${alien ? '.036,.0,.078' : '.031,.012,.088'}),vec3(${alien ? '.027,.018,.02' : '.0095,.0065,.008'}))*${F(big)},2.);
 return r;}` };
}

/* ---------- finding things to touch, look at and hold ---------- */
const word = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const OWN = { head: ['head', [0, 0.1, 0.03]], hair: ['head', [0, 0.11, 0]], face: ['head', [0, 0, 0.13]], eyes: ['head', [0, 0.02, 0.13]], mouth: ['head', [0, -0.06, 0.13]], chin: ['head', [0, -0.11, 0.1]], ear: ['head', [0.11, 0, 0]], ears: ['head', [0.11, 0, 0]], neck: ['chest', [0.05, 0.05, 0.09]], throat: ['chest', [0, 0.06, 0.1]], heart: ['chest', [-0.06, -0.16, 0.15]], chest: ['chest', [0.03, -0.16, 0.15]], belly: ['hips', [0.04, 0.2, 0.16]], stomach: ['hips', [0.04, 0.2, 0.16]], back: ['hips', [0.03, 0.12, -0.16]], hip: ['hips', [0.17, 0.05, 0.03]], hips: ['hips', [0.17, 0.05, 0.03]], knee: ['knee', [0, 0.09, 0]], knees: ['knee', [0, 0.09, 0]], foot: ['foot', [0, 0.05, 0.08]], shoulder: ['shoulder', [0, 0.08, 0.02]] };
const yawOf = (t) => ((Number(Array.isArray(t.turn) ? t.turn[0] : t.turn) || 0) * Math.PI) / 180;
export const scaleOf = (t, is) => (is === 'being' ? (Number(t.size) || (LOOKS[t.kind] || LOOKS.grey)[0]) / 1.78 : (/child|kid|boy|girl/.test(word(t.role)) ? 0.66 : 1) * (Number(t.size) >= 0.05 ? Number(t.size) / (/child|kid|boy|girl/.test(word(t.role)) ? 1.2 : 1.8) : 1));
export const outward = (t, p, k = 1) => { const y = yawOf(t), x = -p[0] * k, z = -p[2] * k, at = [0, 1, 2].map((i) => Number(t.at?.[i]) || 0); return [at[0] + x * Math.cos(y) + z * Math.sin(y), at[1] + p[1] * k, at[2] - x * Math.sin(y) + z * Math.cos(y)]; }; // the person's space to the world
const inward = (t, w, k = 1) => { const y = yawOf(t), at = [0, 1, 2].map((i) => Number(t.at?.[i]) || 0), dx = w[0] - at[0], dz = w[2] - at[2]; return [-(dx * Math.cos(y) - dz * Math.sin(y)) / k, (w[1] - at[1]) / k, -(dx * Math.sin(y) + dz * Math.cos(y)) / k]; };
export const named = (list, v, not) => { const w = word(v).replace(/^(the|a|an|his|her|their) /, ''); if (!w) return null; const f = list.filter((t) => t !== not), n = (t) => [t.name, t.role, t.kind, t.shape].map(word); return f.find((t) => n(t).includes(w)) || f.find((t) => n(t).some((x) => x && x.length > 2 && (` ${x} `.includes(` ${w} `) || ` ${w} `.includes(` ${x} `)))) || null; };
function nearest(box, p) { const c = Math.cos(box.yaw), s = Math.sin(box.yaw), x = p[0] - box.at[0], z = p[2] - box.at[2], cl = (v, h) => Math.max(-h, Math.min(h, v)); const u = cl(c * x - s * z, box.w / 2), w = cl(s * x + c * z, box.d / 2); return [box.at[0] + c * u + s * w, Math.max(box.at[1], Math.min(box.at[1] + box.h, p[1])), box.at[2] - s * u + c * w]; }

// {"name","at","turn","of":[parts]} is one thing made of several, each measured from its own middle: here it is set in its
// place, and the parts become things like all others. A plain list in the list is taken apart too.
// Something is added to a picture that may be full already (it holds 30). An artist begins with what matters most, so room is
// made at the end of the list, and what a correction brings goes in before that end, where the next one won't push it out.
export function join(old, add) {
  const a = (Array.isArray(old) ? old : []), b = (Array.isArray(add) ? add : []).slice(0, 15), all = [...a, ...b]; if (all.length <= 30) return all;
  const keep = Math.min(a.length, 30 - b.length), front = Math.min(keep, 15); return [...a.slice(0, front), ...b, ...a.slice(front, keep)];
}
export function spread(list) {
  return (Array.isArray(list) ? list : []).flatMap((g) => {
    if (Array.isArray(g)) return spread(g); if (!g || typeof g !== 'object' || !Array.isArray(g.of)) return [g];
    const at = n3(g.at, [0, 0, 0]).map((x, i) => (Number.isFinite(+g.at?.[i]) ? +g.at[i] : x)), y = yawOf(g), k = Number(g.scale) > 0 ? Number(g.scale) : 1, c = Math.cos(y), s = Math.sin(y), deg = (y * 180) / Math.PI, put = (p) => { const [a, b, d] = [0, 1, 2].map((i) => (+p[i] || 0) * k); return [at[0] + c * a + s * d, at[1] + b, at[2] - s * a + c * d].map((x) => Math.round(x * 1000) / 1000); };
    const big = (v) => (k === 1 ? v : Array.isArray(v) ? v.map(big) : Number(v) ? Number(v) * k : v), parts = spread(g.of).filter((t) => t && typeof t === 'object');
    const again = g.repeat && typeof g.repeat === 'object' && !Array.isArray(g.repeat) ? { ...g.repeat, step: Array.isArray(g.repeat.step) ? g.repeat.step : [0, 0, Number(g.repeat.step) || 2] } : null; // a row of something made of parts: every part steps the same way
    return parts.map((t, i) => {
      const o = { ...t }; if (!t.on) { o.at = put(Array.isArray(t.at) ? t.at : [0, 0, 0]); if (Array.isArray(t.to)) o.to = put(t.to); if (deg && !(typeof t.turn === 'string' && !Number.isFinite(+t.turn))) o.turn = Array.isArray(t.turn) ? [(+t.turn[0] || 0) + deg, ...t.turn.slice(1)] : (+t.turn || 0) + deg; }
      if (!i && !t.on && o.at.some((x, n) => x !== at[n])) o.whole = [...at];
      if (deg && t.repeat && Array.isArray(t.repeat.step) && !Array.isArray(t.repeat.count)) { const [a, b, d] = t.repeat.step.map(Number); o.repeat = { ...t.repeat, step: [c * a + s * d, b, -s * a + c * d] }; }
      if (again && !t.on && !t.repeat) o.repeat = again;
      if (k !== 1) { if (t.size !== undefined) o.size = big(t.size); if (t.points) o.points = big(t.points); if (t.deep) o.deep = big(t.deep); }
      if (!i && g.name && !parts.some((x) => word(x.name) === word(g.name))) o.name = g.name; for (const p of ['with', 'move', 'speed', 'range', 'outside']) if (g[p] !== undefined) o[p] ??= g[p]; return o;
    });
  });
}

// "turn" may be the name of whatever they turn to; and nobody looks at something through the back of their head.
export function turnTo(list, extent, together = true) {
  const way = (t, b) => { const at = extent({ ...t, turn: 0 }).at, x = b.at[0] - at[0], z = b.at[2] - at[2]; return Math.hypot(x, z) > 0.05 ? Math.round((Math.atan2(-x, -z) * 180) / Math.PI) : null; }, off = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
  const set = (t, a) => { t.turn = Array.isArray(t.turn) ? [a, t.turn[1] || 0, t.turn[2] || 0] : a; };
  for (const t of list) { if (t.on) continue; const raw = Array.isArray(t.turn) ? t.turn[0] : t.turn; if (typeof raw === 'string' && !Number.isFinite(+raw)) t.toward = raw; if (t.toward) { const it = named(list, t.toward, t), b = it && extent(it), a = b?.w ? way(t, b) : null; if (a !== null) set(t, a); else if (typeof raw === 'string') set(t, 0); } }
  for (const t of list) { if (t.on || t.toward || !posed(t) || t.repeat || t.turn === undefined || frames(t)[0].front) continue; const look = frames(t)[0].face, to = typeof look === 'string' ? look : look?.to, it = to && named(list, to, t), b = it && extent(it), a = b?.w ? way(t, b) : null, y = Number(Array.isArray(t.turn) ? t.turn[0] : t.turn) || 0; if (a !== null && off(a, y) > 100) set(t, a); }
  if (together) for (const a of list) for (const b of list) { if (a === b || !posed(a) || !posed(b) || a.repeat || b.repeat || a.on || b.on || frames(a)[0].front || frames(b)[0].front) continue; const p = extent(a), q = extent(b), d = Math.hypot(p.at[0] - q.at[0], p.at[2] - q.at[2]); if (d > 1.3 || d < 0.1) continue; const ya = Number(Array.isArray(a.turn) ? a.turn[0] : a.turn) || 0, yb = Number(Array.isArray(b.turn) ? b.turn[0] : b.turn) || 0, wa = way(a, q), wb = way(b, p); if (off(ya, wa) > 135 && off(yb, wb) > 135) { set(a, wa); set(b, wb); } } // two people doing something together, turned the wrong way round
}

// Whoever can't reach with an arm alone bends or leans towards it, unless the chest was placed on purpose.
function lean(plain, p, b) {
  let j = joints(plain); if (!/hand/.test(p) || Array.isArray(b.chest) || Array.isArray(b.front)) return j; const s = p.split('_')[0];
  for (let i = 0; i < 6; i++) { const gap = sub(plain[p], j[`${s}_shoulder`]), over = len(gap) - REACH * 0.97; if (over < 0.01 || over > 1) break; const down = Math.min(over, 0.4); plain.hips = add(plain.hips || j.hips, [0, gap[1] < -0.3 ? -down * 0.12 : 0, gap[1] < -0.3 ? -down * 0.25 : 0]); plain.chest = add(j.chest, unit(gap), over * 1.3); j = joints(plain); } return j;
}

// Works out every body and everything somebody holds. list: the things of one picture; extent: how big each is.
export function settleBodies(list, extent, kindOf, fixed, together) {
  turnTo(list, extent, together);
  for (const t of list) {
    if (!posed(t)) { delete t.joints; continue; } const k = scaleOf(t, kindOf(t)), goal = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : typeof v === 'string' ? { to: v } : null), first = frames(t)[0]; let shifted = false;
    const aim = ['face', 'right_hand', 'left_hand'].map((p) => goal(first[p])).find((g) => g && named(list, g.to, t)); if (aim && t.turn === undefined) { const b = extent(named(list, aim.to, t)), at = extent(t).at, q = nearest(b, [at[0], 1.3, at[2]]); if (Math.hypot(q[0] - at[0], q[2] - at[2]) > 0.05) t.turn = Math.round((Math.atan2(-(q[0] - at[0]), -(q[2] - at[2])) * 180) / Math.PI); }
    const real = frames(t).map((raw, i, all) => {
      const b = { ...(i ? all[0] : {}), ...raw }, plain = Object.fromEntries(Object.entries(b).filter(([, v]) => Array.isArray(v))); let j = joints(plain);
      for (const p of ['right_hand', 'left_hand', 'right_foot', 'left_foot', 'face']) {
        const g = goal(b[p]); if (!g) continue; const s = p.split('_')[0], m = s === 'left' ? -1 : 1, off = n3(g.at, [0, 0, 0]), w = word(g.to).replace(/^(the|his|her|their|own|my) /, '').replace(/^(right|left) /, ''), other = /^(right|left) hand$/.test(word(g.to)) ? word(g.to).replace(' ', '_') : '';
        if (p !== 'face' && (OWN[w] || other)) { const [base, d] = other ? [other, [0, 0.02, 0.05]] : OWN[w], q = j[/knee|foot|shoulder/.test(base) ? `${s}_${base}` : base]; const fr = j.face, hr = j.hr, hu = j.hu; plain[p] = base === 'head' ? add(add(add(q, hr, d[0] * m), hu, d[1]), fr, d[2]) : add(q, [d[0] * m, d[1], d[2]]); plain[p] = add(plain[p], off); j = joints(plain); continue; }
        const it = named(list, g.to, t); if (!it) continue; const box = extent(it); if (!box.w) continue;
        if (p === 'face') { const q = inward(t, [box.at[0], box.at[1] + box.h * (/person|being|astronaut/.test(box.is) ? 0.92 : 0.5), box.at[2]], k); plain.face = unit(sub(q, j.head), [0, 0, 1]); j = joints(plain); continue; }
        const place = OWN[word(g.part).replace(/^(right|left) /, '')] || (/hand$/.test(word(g.part)) && ['hand', [0, 0.02, 0.03]]); if (place && kindOf(it) !== undefined && /^(person|being|astronaut)$/.test(box.is)) { // a part of somebody else
          const o = it.joints?.[0] || joints(posed(it) ? Object.fromEntries(Object.entries(frames(it)[0]).filter(([, v]) => Array.isArray(v))) : standing(it)), side = /^left/.test(word(g.part)) ? 'left' : 'right', [base, d] = place, q = o[/knee|foot|shoulder|hand/.test(base) ? `${side}_${base}` : base], up = unit(sub(o.chest, o.hips)), fr = square(o.face, up, [0, 0, 1]), at = base === 'head' ? add(add(add(q, o.hr, d[0]), o.hu, d[1]), o.face, d[2]) : add(add(add(q, up, d[1]), Array.isArray(frames(it)[0]?.front) ? unit(frames(it)[0].front) : fr, d[2]), cross(up, fr), d[0]);
          plain[p] = add(inward(t, outward(it, at, scaleOf(it, kindOf(it))), k), off); j = lean(plain, p, b); continue;
        }
        if (p !== 'face' && len(off) > 0.35 && !/^(person|being|astronaut)$/.test(box.is)) { const y = yawOf(it), c = Math.cos(y), s2 = Math.sin(y), o = it.whole || box.at; plain[p] = inward(t, [o[0] + c * off[0] + s2 * off[2], o[1] + off[1], o[2] - s2 * off[0] + c * off[2]], k); j = lean(plain, p, b); continue; } // too far for a nudge: a place on the thing itself, measured from its base
        const foot = /foot/.test(p), root = j[`${s}_${foot ? 'hip' : 'shoulder'}`], from = outward(t, root, k); if (!foot && Number.isFinite(+g.height)) from[1] = box.at[1] + +g.height; let q = nearest(box, from); const gap = (Number.isFinite(+g.gap) ? +g.gap : 0) + 0.05 * k, dir = unit(sub(from, q), [0, 0, -1]); q = add(add(q, dir, gap), off); // just at the surface, on this side of it
        const a = outward(t, root, k), short = Math.hypot(...sub(q, a)) - (foot ? LEG : REACH) * k * 0.93; if (short > 0 && !shifted && !fixed && !t.repeat && !t.move) { const h = [q[0] - a[0], 0, q[2] - a[2]], l = len(h); if (l > 0.2) { t.at = add([0, 1, 2].map((n) => Number(t.at?.[n]) || 0), h, Math.min(short / l + 0.02, 0.97)).map((x) => Math.round(x * 100) / 100); shifted = true; } } // step closer, if it is out of reach
        plain[p] = inward(t, q, k); j = lean(plain, p, b);
      }
      return j;
    }); t.joints = real.map((j) => Object.fromEntries(Object.entries(j).map(([a, v]) => [a, round(v)])));
  }
  for (const t of list) delete t.held;
  for (const t of list) { // what is held, worn or fixed to somebody goes where they go
    if (!t.on || typeof t.on !== 'string') continue; const who = named(list, t.on, t); if (!who || who.on) continue; if (!t.placed || String(t.placed) !== String(t.at)) t.rel = Array.isArray(t.at) ? n3(t.at, [0, 0, 0]) : [0, 0, 0]; t.spun ??= t.turn ?? 0;
    const is = kindOf(who), alive = /^(person|being|astronaut)$/.test(is), j = alive ? (who.joints || solve({ body: standing(who) }))[0] : null, w = word(t.part).replace(/ /g, '_'), hold = alive && (/left/.test(w) ? 'left' : !w || /hand|arm|wrist|finger/.test(w) ? 'right' : ''), base = j ? j[w] || j[w.replace(/s$/, '')] || j[`right_${w}`] || j[w ? 'chest' : 'right_hand'] : [0, extent(who).h, 0], k = j ? scaleOf(who, is) : 1, b = extent(t);
    t.at = outward(who, add(base, [0, 1, 2].map((i) => t.rel[i]), 1), k); if (j && !t.rel.some(Boolean)) t.at[1] -= b.h * (/hand|^$/.test(w) ? 0.5 : 0); t.at = t.at.map((x) => Math.round(x * 100) / 100); t.placed = [...t.at]; const own = Array.isArray(t.spun) ? t.spun : [Number(t.spun) || 0, 0, 0]; t.turn = [own[0] + (yawOf(who) * 180) / Math.PI, own[1] || 0, own[2] || 0]; if (who.move) t.move = who.move; if (hold) (who.held ||= []).push(hold);
  }
}
// The ready-made poses, said the same way, for whoever holds something while standing in one of them.
export function standing(t) { const p = word(t.pose); return /sit|seat/.test(p) ? { hips: [0, 0.52, 0], right_foot: [0.11, 0, 0.44], left_foot: [-0.11, 0, 0.44], right_hand: [0.13, 0.62, 0.3], left_hand: [-0.13, 0.62, 0.3] } : /raise|wave/.test(p) ? { left_hand: [-0.26, 1.5, 0.42] } : /carry/.test(p) ? { right_hand: [0.2, 1.08, 0.34], left_hand: [-0.2, 1.08, 0.34] } : {}; }
export function asWritten(list) { return (Array.isArray(list) ? list : []).map((t) => { if (!t || typeof t !== 'object') return t; const { joints: j, rel, placed, spun, toward, whole, held, ride, ...o } = t; if (toward) o.turn = Array.isArray(o.turn) ? [toward, o.turn[1], o.turn[2]] : toward; if (rel) { o.at = rel; o.turn = spun; } return o; }); } // the description without what the page worked out
