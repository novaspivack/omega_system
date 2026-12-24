// Taking the wheel. The player steers a robot, vehicle or craft inside a composed
// scene with the arrow keys or the pad; nothing here waits for the story engine.
// The position is kept in feed.camera, so the game master sees where they stopped.
import { adrift, eye, footprints, floorAt, orbs, topAt, within } from './build.js';
import { enterAir, fly, nearby, bearing, raised, stands, SAID } from './air.js';
export { SAID };

const word = (v) => String(v ?? '').toLowerCase(), aloft = (f) => !!f.flight && !f.inside && !(f.flight.fix && stands(f)); // moving through the air over a place, not standing at its edge
export function mode(feed) {
  if (!feed || feed.scene !== 'build' || feed.recorded) return null;
  const d = word(feed.drive); if (d === 'false' || d === 'none') return null; if (aloft(feed)) return 'fly';
  if (/fly|air|space|hover/.test(d)) return 'fly'; if (/swim|dive|sea|water/.test(d)) return 'swim'; if (d) return feed.underwater ? 'swim' : 'ground';
  const from = word(feed.from); return /robot|rover/.test(from) ? 'ground' : /drone/.test(from) || (/cockpit|probe|helmet/.test(from) && adrift(feed)) ? 'fly' : null;
}
const SPEED = { ground: 2.4, fly: 9, swim: 5 };
const REACH = 90;
// A way through is a thing whose own name says so ("the blast door", "hatch 6", "gate to the lab"), never somebody
// or something that only has the letters in it (Marchetti, a door handle, the gate guard).
const WAY = /(?:^|[\s-])(?:\w*doors?|(?:door|gate|arch|hatch|hall)ways?|hatch(?:es)?|portals?|gates?|arch(?:es)?|stairs|stair(?:case|well)s?|ladders?|airlocks?|tunnels?|openings?)(?:\s+(?:\d+|[a-z]|[a-z]?-?\d+[a-z]?))?$/;
export const way = (name, alive) => !alive && WAY.test(word(name).split(/\s+(?:to|of|in|into|on|at|with|from|behind|marked|under|over|between|leading|that|by)\s|[,(:]/)[0].trim());
// How a thing is spoken of: a person's own name takes no "the", and nothing takes two.
export const called = (n) => { const s = String(n?.label || n?.name || '').trim(); return /^(the|a|an|my|your|his|her|their|its|our|some|two|three|four)\s/i.test(s) || (n?.alive && /^\p{Lu}/u.test(s) && !/^\p{Lu}{2,}$/u.test(s) && !/^(Guard|Scientist|Technician|Doctor|Soldier|Officer|Pilot|Nurse|Engineer|Child|Civilian)$/.test(s)) || (n?.alive && /\s\p{Lu}/u.test(s)) || /['’]s\s|\s(\d+|[A-Z]|[A-Z]?-?\d+[A-Z]?)$/.test(s) ? s : `the ${s}`; };

// Holding a key: a tap is a small, exact move; held on, it gathers speed until it goes twice as fast. That counts for
// everything that can be steered, ahead, back, up and down. Turning stays even, so that one can still aim.
const TAP = 0.4, GATHER = 1.4, TOP = 2, holds = new WeakMap();
export function rush(feed, keys, dt) {
  const h = holds.get(keys) || {}; holds.set(keys, h); let most = 1; const k = { side: keys.side };
  for (const x of ['ahead', 'rise']) { const way = Math.sign(keys[x]); if (h[x]?.way !== way) h[x] = { way, t: 0 }; else if (way) h[x].t += Math.min(dt, 0.12); const q = Math.max(0, Math.min(1, (h[x].t - TAP) / GATHER)), by = 1 + (TOP - 1) * q * q * (3 - 2 * q); k[x] = keys[x] * by; if (way) most = Math.max(most, by); }
  if (most === 1) return step(feed, k, dt); const a = step(feed, k, dt / 2), b = step(feed, k, dt / 2); return a || b; // in two short moves, so that nothing is ever jumped over
}
// keys: {ahead, side, rise}: which way, and how hard (1 is the usual speed). Returns true if the view changed.
// A robot on the ground stands on whatever is under it: it climbs stairs and ramps, comes down when it leaves an
// edge, and can lift off, hover and land. Where its feet are is kept in the camera, next to where its eye is.
const STEP = 0.4;
// Drifting about in the open air: slower near things, and never through them.
function float(feed, keys, dt) {
  const a = feed.flight; if (!a.fix) return fly(feed, keys, dt); const was = { ...a }, gaps = () => { const p = eye(feed).at; return footprints(feed).map((b) => gapTo(b, p)); }, g0 = gaps(), out = fly(feed, keys, dt, Math.min(...g0, a.y));
  const rise = raised(feed, a.x, a.z) + 3; if (a.y < rise) { if (rise - a.y > 6 && raised(feed, was.x, was.z) + 3 <= a.y) { a.x = was.x; a.z = was.z; } else a.y = Math.max(a.y, Math.min(rise, was.y)); }
  const hit = () => gaps().some((g, i) => g < 1.2 && g < g0[i]); if (hit()) { const y = a.y; a.y = was.y; if (hit()) { a.x = was.x; a.z = was.z; a.y = y; if (hit()) a.y = was.y; } } return out;
}
function stance(feed, e) {
  const c = feed.camera || {}; if (c.live && Number.isFinite(c.feet)) return { feet: c.feet, tall: c.tall, hover: !!c.hover, v: c.v || 0 };
  const f = floorAt(feed, e.at, e.at[1] - 0.25), t = f === null ? 99 : e.at[1] - f; return t <= 2.4 ? { feet: f, tall: Math.max(0.3, t), hover: false, v: 0 } : { feet: e.at[1] - 0.9, tall: 0.9, hover: true, v: 0 };
}
export function step(feed, keys, dt) {
  const kind = mode(feed), still = !(keys.ahead || keys.side || keys.rise); if (!kind || (still && !(kind === 'ground' && feed.camera?.live && feed.camera.fall))) return false; if (aloft(feed)) return still ? false : float(feed, keys, dt); if (kind === 'fly' && adrift(feed)) return still ? false : sail(feed, keys, dt);
  const hard = Math.max(1, Math.abs(keys.ahead)), lifts = 2.6 * Math.max(1, Math.abs(keys.rise)), e = eye(feed), dx = e.to[0] - e.at[0], dz = e.to[2] - e.at[2], flat = Math.hypot(dx, dz) || 0.001, legs = kind === 'ground' ? stance(feed, e) : null;
  let slope = Math.max(-0.35, Math.min(0.35, (e.to[1] - e.at[1]) / Math.hypot(flat, e.to[1] - e.at[1])));
  const yaw = Math.atan2(dx, dz) + keys.side * dt * 1.15, v = (Number(feed.speed) > 0 ? Math.min(40, +feed.speed) : SPEED[kind]) * dt * keys.ahead;
  const from = [...e.at], at = [from[0] + Math.sin(yaw) * v, from[1], from[2] + Math.cos(yaw) * v], roof = feed.inside ? (Array.isArray(feed.inside.size) ? +feed.inside.size[1] || 3.2 : 3.2) * 0.9 : 120;
  if (!legs) at[1] = Math.max(0.6, Math.min(120, at[1] + keys.rise * dt * SPEED[kind] * 0.6));
  else if (keys.rise > 0) { const up = Math.min(roof - legs.tall, legs.feet + dt * lifts), head = up + legs.tall; if (!footprints(feed).some((b) => b.high && !b.climb && b.low + 0.1 > legs.feet + legs.tall * 0.8 && b.low < head && b.top > head && inside(b, at, 0.1))) legs.feet = Math.max(legs.feet, up); legs.hover = true; legs.v = 0; }
  else if (keys.rise < 0) { legs.feet -= dt * lifts; legs.v = 0; }
  const low = legs ? legs.feet : at[1] - 0.4, solid = footprints(feed).filter((b) => b.high && b.low < (legs ? legs.feet + legs.tall : at[1]) && b.high > low + (legs ? STEP : 0) && !(b.flat && b.low < low)), hit = (p) => solid.find((b) => inside(b, p, 0.45) && (!legs || topAt(b, p) > low + STEP));
  let bump = null; if (v && !hit(from)) { bump = hit(at); if (bump) { if (!hit([at[0], at[1], from[2]])) at[2] = from[2]; else if (!hit([from[0], at[1], at[2]])) at[0] = from[0]; else { at[0] = from[0]; at[2] = from[2]; } } }
  const far = Math.hypot(at[0], at[2]); let edge = false; if (!feed.inside && far > REACH) { at[0] *= REACH / far; at[2] *= REACH / far; edge = true; }
  let fall = false; if (legs) {
    const f = floorAt(feed, at, (keys.rise < 0 ? low + dt * lifts : low) + STEP);
    if (f === null) legs.hover = true; else if (legs.feet <= f) { legs.feet = legs.hover || keys.rise < 0 ? f : Math.min(f, legs.feet + dt * 3.2 * hard); legs.v = 0; if (keys.rise <= 0) legs.hover = false; } else if (!legs.hover) { legs.v = Math.min(8, legs.v + dt * 7); legs.feet = Math.max(f, legs.feet - legs.v * dt); }
    fall = !legs.hover && f !== null && Math.abs(legs.feet - f) > 0.005; at[1] = legs.feet + legs.tall;
  }
  if (legs && keys.rise) { const f = floorAt(feed, at, legs.feet + 0.05), up = f === null ? 0 : legs.feet - f; slope += (-Math.min(0.35, Math.max(0, up - 1) * 0.06) - slope) * Math.min(1, dt * 1.5); } // the higher it hovers, the more it looks down
  const look = (p) => [p[0] + Math.sin(yaw) * 10, p[1] + slope * 10, p[2] + Math.cos(yaw) * 10];
  feed.camera = { zoom: e.zoom > 1.7 && v > 0 ? e.zoom + (1.6 - e.zoom) * Math.min(1, dt * 0.8) : e.zoom, at, look: look(at), move: 'still', live: true };
  const kept = eye(feed).at; if (feed.inside && v && Math.hypot(kept[0] - at[0], kept[2] - at[2]) > 0.02) edge = true;
  const n = (x) => Math.round(x * 10000) / 10000, r = (p) => p.map(n); feed.camera.at = r(kept); feed.camera.look = r(look(kept)); feed.camera.edge = edge; feed.camera.bump = bump ? bump.name : undefined;
  if (legs) Object.assign(feed.camera, { feet: n(legs.feet), tall: n(legs.tall), hover: legs.hover, ...(fall ? { fall, v: n(legs.v) } : {}) });
  return true;
}
/* ---------- out in space ---------- */
// Up and down lead away from and towards whatever is mainly in view, be it a world, a rock, a station or a ship; the
// arrows turn and go where one looks. The nearer something is, the slower one goes, so nothing is ever run into.
const HULL = 1.012; // as low over a world as the picture goes: the storyteller takes it from there
const size3 = (v) => Math.hypot(...v), turn3 = (v) => { const l = size3(v) || 1; return v.map((x) => x / l); }, dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add3 = (a, b, k) => a.map((x, i) => x + b[i] * k);
const gapTo = (b, p) => { const [x, z] = within(b, p); return Math.hypot(Math.max(0, Math.abs(x) - b.w / 2), Math.max(0, b.low - p[1], p[1] - b.top), Math.max(0, Math.abs(z) - b.d / 2)); };
// Whoever sits at the controls goes wherever the craft goes, and is no part of the view.
const aboard = (feed) => (t) => /cockpit|porthole/.test(word(feed.from)) && /sit/.test(word(t?.pose)) && Array.isArray(t.at) && Math.hypot(...t.at) < 4;
function around(feed, at) { return footprints(feed).filter((b) => !aboard(feed)(b.of)).map((b) => { const v = [b.at[0] - at[0], (b.low + b.top) / 2 - at[1], b.at[2] - at[2]], d = size3(v) || 0.01; return { b, name: b.name, label: b.label, alive: b.alive, dir: v.map((x) => x / d), r: Math.asin(Math.min(0.99, Math.max(b.w, b.top - b.low, b.d) / 2 / d)), gap: gapTo(b, at) }; }); }
// What the view is mainly of: large and in front counts most.
export function subject(feed) {
  if (!adrift(feed)) return null; const e = eye(feed), look = turn3(e.to.map((x, i) => x - e.at[i])); let best = null;
  for (const o of [...orbs(feed), ...around(feed, e.at)]) { const off = Math.max(0, Math.acos(Math.max(-1, Math.min(1, dot3(look, o.dir)))) - o.r), w = o.r * (off < 0.9 ? 1 : 0.15) * (/sun|star|galaxy/.test(o.kind) ? 0.1 : 1); if (o.dist !== Infinity && (!best || w > best.w)) best = { ...o, w }; }
  return best;
}
function sail(feed, keys, dt) {
  if (!feed.camera?.live && Array.isArray(feed.things) && feed.things.some(aboard(feed))) feed.things = feed.things.filter((t) => !aboard(feed)(t));
  const e = eye(feed), list = orbs(feed), main = subject(feed), near = around(feed, e.at).sort((a, b) => a.gap - b.gap); let look = turn3(e.to.map((x, i) => x - e.at[i])), at = [...e.at], edge = '';
  if (keys.side) { const a = keys.side * dt * 0.9, c = Math.cos(a), s = Math.sin(a); look = [look[0] * c + look[2] * s, look[1], look[2] * c - look[0] * s]; }
  const pace = (gap) => Math.max(1.5, Math.min(60, gap * 0.45)), low = Math.min(...list.map((o) => o.dist - o.girth)), glide = (dir, d) => { for (const o of list) { if (o.dist === Infinity) continue; const v = add3(o.dir.map((x) => x * o.dist), dir, -d), l = Math.max(size3(v), o.girth * HULL); o.dir = turn3(v); if (l <= o.girth * HULL * 1.0001) edge = o.name; o.dist = l; } };
  const go = (dir, d) => { const to = add3(at, dir, d); if (!near.some((o) => { const g = gapTo(o.b, to); return g < 2 && g < o.gap; })) at = to; };
  if (keys.ahead) { const dir = look.map((x) => x * Math.sign(keys.ahead)), hard = dt * Math.abs(keys.ahead), front = near.find((o) => dot3(dir, o.dir) > 0.5); go(dir, hard * pace(front ? front.gap : near[0] ? near[0].gap + 20 : 40)); if (!(front && front.gap < 200) && low < Infinity) glide(dir, low * 0.35 * hard); }
  if (keys.rise && main) {
    if (main.b) go(main.dir, -keys.rise * dt * pace(main.gap + 3)); else { const o = list.find((x) => x.name === main.name && x.kind === main.kind && x.dist === main.dist), alt = o.dist - o.girth; glide(o.dir, -alt * (Math.exp(keys.rise * dt * 0.55) - 1)); go(o.dir, -keys.rise * dt * 5); }
    const now = main.b ? main : list.find((x) => x.name === main.name && x.kind === main.kind), off = Math.acos(Math.max(-1, Math.min(1, dot3(look, now.dir)))), r = main.b ? now.r : Math.asin(Math.min(0.9999, now.girth / now.dist)), most = Math.max(r * 0.75, 0.05); // keep it in the picture as it shrinks
    if (off > most) look = turn3(add3(look, now.dir, Math.min(1, ((off - most) / off) * dt * 3)));
  } else if (keys.rise) at[1] += keys.rise * dt * 9;
  if (edge && keys.rise < 0 && main && main.name === edge && !main.b && enterAir(feed)) return true; // and down through the air, over the place it came from
  look[1] = Math.max(-0.97, Math.min(0.97, look[1])); look = turn3(look); const far = size3(at); if (far > 380) at = at.map((x) => (x * 380) / far);
  const r = (v, k = 1e4) => v.map((x) => Math.round(x * k) / k); feed.camera = { zoom: e.zoom, at: r(at), look: r(add3(at, look, 10)), move: 'still', live: true, edge: !!edge, ...(edge ? { down: edge } : {}), ...(list.length ? { orbs: list.map((o) => (o.dist === Infinity ? [...o.dir, 0] : r([...o.dir, o.dist], 1e6))), orbsOf: list[0].key } : {}) };
  return true;
}
// How far it is to what is in view, in words. An altitude the picture itself states is taken at its word.
export function distance(feed) {
  const o = subject(feed); if (!o) return ''; const say = (km) => `${(km < 1000 ? Math.round(km) : km < 1e6 ? Math.round(km / 100) * 100 : Math.round(km / 1e5) * 1e5).toLocaleString('en-US')} km`;
  if (o.b) return `${Math.max(1, Math.round(o.gap))} m from ${called(o)}`; const told = (Array.isArray(feed.osd) ? feed.osd : []).map((x) => String(x).match(SAID)).find(Boolean), alt = o.dist - o.girth;
  if (told) return `${say((Number(told[1].replace(/[,\s]/g, '')) * alt) / Math.max(o.start - o.girth, 1e-6))} above ${title(o)}`;
  return /earth|moon/.test(o.kind) ? `${say(alt * 6371)} above ${title(o)}` : '';
}
export const title = (o) => (/^\p{Lu}/u.test(o.name) ? o.name : `the ${o.name}`);

// How far a robot is off whatever is under it.
export function lift(feed) { const c = feed?.camera; if (!c?.live || !c.hover) return 0; const f = floorAt(feed, c.at, c.feet + 0.05); return f === null ? 0 : Math.max(0, c.feet - f); }
function inside(b, p, pad) { const [x, z] = within(b, p); return Math.abs(x) < b.w / 2 + pad && Math.abs(z) < b.d / 2 + pad; }

// What the machine is facing and close to: {name, metres, way}
export function near(feed) {
  if (aloft(feed) && !feed.flight.fix) { const n = nearby(feed); return n && n.metres < 1500 ? n : null; }
  if (mode(feed) === 'fly' && adrift(feed)) { const e = eye(feed), look = turn3(e.to.map((x, i) => x - e.at[i])), o = around(feed, e.at).filter((x) => x.gap < 30 && dot3(look, x.dir) > 0.7).sort((a, b) => a.gap - b.gap)[0]; return o ? { name: o.name, label: o.label, alive: o.alive, metres: Math.round(o.gap * 10) / 10, way: way(o.name, o.alive), room: o.b.room } : null; }
  const e = eye(feed), yaw = Math.atan2(e.to[0] - e.at[0], e.to[2] - e.at[2]); let best = null;
  for (const b of footprints(feed)) {
    if (b.flat || b.top < e.at[1] - 2.5) continue; const x = b.at[0] - e.at[0], z = b.at[2] - e.at[2], m = Math.max(0, Math.hypot(x, z) - Math.min(b.w, b.d) / 2); let a = Math.abs(Math.atan2(x, z) - yaw); if (a > Math.PI) a = 2 * Math.PI - a;
    if (m < 3.2 && a < 0.75 && b.low < e.at[1] + 2 && (!best || m < best.metres)) best = { name: b.name, label: b.label, alive: b.alive, metres: Math.round(m * 10) / 10, way: way(b.name, b.alive), room: b.room };
  }
  return best;
}
export const heading = (feed) => { if (aloft(feed)) return bearing(feed); const e = eye(feed); return (Math.round((Math.atan2(e.to[0] - e.at[0], e.to[2] - e.at[2]) * 180) / Math.PI) + 360) % 360; };
export function report(feed) {
  if (feed?.flight) { const a = feed.flight, n = nearby(feed); return `${a.live ? 'the player has been flying the craft themselves: it' : 'the craft'} is now ${Math.round(a.y)} m up, heading ${bearing(feed)} degrees${n ? `, ${n.metres < 700 ? 'over' : `${Math.round(n.metres / 100) / 10} km from`} ${n.name}` : ''}. Carry on from there. While they order nothing new of the craft, leave "below" out. When they order it to dive, climb, slow down or go to a landmark, that happens now: give the whole "below" again with the new "height", "speed" or "at", and "between":true to fly between the towers`; }
  if (!feed?.camera?.live) return '';
  const n = near(feed), c = feed.camera; if (mode(feed) === 'fly' && adrift(feed)) { const d = distance(feed), o = subject(feed); return `the player has been steering ${feed.cam || 'the craft'} themselves in space: it is now ${d || `at [${c.at.map((x) => Math.round(x))}]`}, heading ${heading(feed)} degrees${o && !o.b ? `; ${title(o)} is ${Math.round((o.r * 360) / Math.PI)} degrees wide in the view` : ''}${c.down ? `, as low over ${c.down} as this picture goes: the next step down is into its air, seen with "below", or onto its ground` : ''}. Carry on from exactly there, and draw everything at that distance`; }
  return `the player has been steering ${feed.cam || 'the machine'} themselves: it is now at [${c.at.map((x) => Math.round(x * 10) / 10)}] heading ${heading(feed)} degrees${n ? `, ${n.metres} m from ${called(n)}` : ''}${lift(feed) > 0.3 ? `, hovering ${Math.round(lift(feed) * 10) / 10} m up` : ''}${c.edge ? ', at the edge of what this scene shows' : ''}. Carry on from exactly there`;
}

// The machine is under way: it drives itself across the place until it reaches what it was
// heading for, meets something, or the player takes the wheel.
const trips = new WeakMap();
export const restart = (feed) => { trips.delete(feed); };
export function cruise(feed, keys, dt) {
  if (!feed?.auto || keys.ahead || keys.side || keys.rise) { if (feed?.auto && trips.has(feed)) trips.get(feed).over = true; else if (feed?.auto) trips.set(feed, { over: true }); return false; }
  let t = trips.get(feed); const e = eye(feed), yaw = Math.atan2(e.to[0] - e.at[0], e.to[2] - e.at[2]); if (!t) { t = { gone: 0, v: 0, far: Math.min(60, feed.auto.metres || (feed.inside ? 60 : 26)) }; trips.set(feed, t); } if (t.over) return false;
  const want = word(feed.goal), ahead = footprints(feed).filter((b) => !b.flat).map((b) => { const x = b.at[0] - e.at[0], z = b.at[2] - e.at[2]; let a = Math.atan2(x, z) - yaw; if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return { b, a, m: Math.hypot(x, z) - Math.max(b.w, b.d) / 2 }; });
  const said = new RegExp(`\\b(${word(`${feed.caption || ''}`).split(/[^a-z0-9]+/).filter((x) => x.length > 3).join('|') || '-'})\\b`), goal = (want && ahead.find((q) => q.b.name === want || q.b.name.includes(want) || want.includes(q.b.name))) || (t.name ? ahead.find((q) => q.b.name === t.name) : ahead.filter((q) => Math.abs(q.a) < 0.6 && q.m > 3 && said.test(q.b.name)).sort((p, q) => p.m * (1 + 2 * Math.abs(p.a)) - q.m * (1 + 2 * Math.abs(q.a)))[0]); if (goal) t.name = goal.b.name;
  const left = goal ? goal.m - 2.8 : t.far - t.gone, side0 = (q) => Math.sin(q.a) * (q.m + Math.max(q.b.w, q.b.d) / 2), blockers = ahead.filter((q) => q.b !== goal?.b && !q.b.climb && q.b.high > e.at[1] - 0.6 && q.b.low < e.at[1] && q.b.w > 0.05 && Math.abs(q.a) < 1.2 && Math.abs(side0(q)) < q.b.w / 2 + 0.75), close = blockers.find((q) => q.m < 0.6 && Math.abs(side0(q)) < q.b.w / 2 + 0.3), dodge = blockers.filter((q) => q.m < 5).sort((p, q) => p.m - q.m)[0]; if (left < 0.05 || close || t.gone > 90) { t.over = true; return false; }
  t.v = Math.min(feed.auto.speed, t.v + dt * 1.2, 0.25 + left * 0.8); const side = dodge ? (side0(dodge) > 0 ? -0.45 : 0.45) : goal && goal.m > 1 ? Math.max(-0.5, Math.min(0.5, goal.a * 1.2)) : 0, base = Number(feed.speed) > 0 ? Math.min(40, +feed.speed) : SPEED[mode(feed)] || 2.4;
  const was = [...e.at]; step(feed, { ahead: t.v / base, side, rise: 0 }, dt); const got = Math.hypot(feed.camera.at[0] - was[0], feed.camera.at[2] - was[2]); t.gone += t.v * dt; t.stuck = got < t.v * dt * 0.15 && t.v > 0.2 ? (t.stuck || 0) + dt : 0; if (feed.camera.edge || t.stuck > 0.5) t.over = true;
  return true;
}
export const underWay = (feed) => !!(feed?.auto && !trips.get(feed)?.over);
