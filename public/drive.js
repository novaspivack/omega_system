// Taking the wheel. The player steers a robot, vehicle or craft inside a composed
// scene with the arrow keys or the pad; nothing here waits for the story engine.
// The position is kept in feed.camera, so the game master sees where they stopped.
import { eye, footprints } from './build.js';
import { fly, nearby, bearing } from './air.js';

const word = (v) => String(v ?? '').toLowerCase();
export function mode(feed) {
  if (!feed || feed.scene !== 'build' || feed.recorded) return null;
  const d = word(feed.drive); if (d === 'false' || d === 'none') return null; if (feed.flight && !feed.inside) return 'fly';
  if (/fly|air|space|hover/.test(d)) return 'fly'; if (/swim|dive|sea|water/.test(d)) return 'swim'; if (d) return feed.underwater ? 'swim' : 'ground';
  const from = word(feed.from); return /robot|rover/.test(from) ? 'ground' : /drone/.test(from) ? 'fly' : null;
}
const SPEED = { ground: 2.4, fly: 9, swim: 5 };
const REACH = 90;
// A way through is a thing whose own name says so ("the blast door", "hatch 6", "gate to the lab"), never somebody
// or something that only has the letters in it (Marchetti, a door handle, the gate guard).
const WAY = /(?:^|[\s-])(?:\w*doors?|(?:door|gate|arch|hatch|hall)ways?|hatch(?:es)?|portals?|gates?|arch(?:es)?|stairs|stair(?:case|well)s?|ladders?|airlocks?|tunnels?|openings?)(?:\s+(?:\d+|[a-z]|[a-z]?-?\d+[a-z]?))?$/;
export const way = (name, alive) => !alive && WAY.test(word(name).split(/\s+(?:to|of|in|into|on|at|with|from|behind|marked|under|over|between|leading|that|by)\s|[,(:]/)[0].trim());
// How a thing is spoken of: a person's own name takes no "the", and nothing takes two.
export const called = (n) => { const s = String(n?.label || n?.name || '').trim(); return /^(the|a|an|my|your|his|her|their|its|our|some|two|three|four)\s/i.test(s) || (n?.alive && /^\p{Lu}/u.test(s) && !/^\p{Lu}{2,}$/u.test(s) && !/^(Guard|Scientist|Technician|Doctor|Soldier|Officer|Pilot|Nurse|Engineer|Child|Civilian)$/.test(s)) || (n?.alive && /\s\p{Lu}/u.test(s)) || /['’]s\s|\s(\d+|[A-Z]|[A-Z]?-?\d+[A-Z]?)$/.test(s) ? s : `the ${s}`; };

// keys: {ahead, side, rise} each -1..1. Returns true if the view changed.
export function step(feed, keys, dt) {
  const kind = mode(feed); if (!kind || !(keys.ahead || keys.side || keys.rise)) return false; if (feed.flight && !feed.inside) return fly(feed, keys, dt);
  const e = eye(feed), dx = e.to[0] - e.at[0], dz = e.to[2] - e.at[2], flat = Math.hypot(dx, dz) || 0.001;
  const slope = Math.max(-0.35, Math.min(0.35, (e.to[1] - e.at[1]) / Math.hypot(flat, e.to[1] - e.at[1])));
  const yaw = Math.atan2(dx, dz) + keys.side * dt * 1.15, v = (Number(feed.speed) > 0 ? Math.min(40, +feed.speed) : SPEED[kind]) * dt * keys.ahead;
  const from = [...e.at], at = [from[0] + Math.sin(yaw) * v, from[1], from[2] + Math.cos(yaw) * v]; if (kind !== 'ground') at[1] = Math.max(0.6, Math.min(120, at[1] + keys.rise * dt * SPEED[kind] * 0.6));
  const solid = footprints(feed).filter((b) => b.low < at[1] && b.high > (kind === 'ground' ? 0.3 : at[1] - 0.4)), hit = (p) => solid.find((b) => inside(b, p, 0.45));
  let bump = null; if (v && !hit(from)) { bump = hit(at); if (bump) { if (!hit([at[0], at[1], from[2]])) at[2] = from[2]; else if (!hit([from[0], at[1], at[2]])) at[0] = from[0]; else { at[0] = from[0]; at[2] = from[2]; } } }
  const far = Math.hypot(at[0], at[2]); let edge = false; if (!feed.inside && far > REACH) { at[0] *= REACH / far; at[2] *= REACH / far; edge = true; }
  const look = (p) => [p[0] + Math.sin(yaw) * 10, p[1] + slope * 10, p[2] + Math.cos(yaw) * 10];
  feed.camera = { zoom: e.zoom > 1.7 && v > 0 ? e.zoom + (1.6 - e.zoom) * Math.min(1, dt * 0.8) : e.zoom, at, look: look(at), move: 'still', live: true };
  const kept = eye(feed).at; if (feed.inside && v && Math.abs(kept[2] - at[2]) > 0.02) edge = true;
  const r = (p) => p.map((x) => Math.round(x * 10000) / 10000); feed.camera.at = r(kept); feed.camera.look = r(look(kept)); feed.camera.edge = edge; feed.camera.bump = bump ? bump.name : undefined;
  return true;
}
function inside(b, p, pad) { const x = p[0] - b.at[0], z = p[2] - b.at[2], c = Math.cos(b.yaw), s = Math.sin(b.yaw); return Math.abs(c * x + s * z) < b.w / 2 + pad && Math.abs(-s * x + c * z) < b.d / 2 + pad; }

// What the machine is facing and close to: {name, metres, way}
export function near(feed) {
  if (feed.flight && !feed.inside) { const n = nearby(feed); return n && n.metres < 1500 ? n : null; }
  const e = eye(feed), yaw = Math.atan2(e.to[0] - e.at[0], e.to[2] - e.at[2]); let best = null;
  for (const b of footprints(feed)) {
    const x = b.at[0] - e.at[0], z = b.at[2] - e.at[2], m = Math.max(0, Math.hypot(x, z) - Math.min(b.w, b.d) / 2); let a = Math.abs(Math.atan2(x, z) - yaw); if (a > Math.PI) a = 2 * Math.PI - a;
    if (m < 3.2 && a < 0.75 && b.low < e.at[1] + 2 && (!best || m < best.metres)) best = { name: b.name, label: b.label, alive: b.alive, metres: Math.round(m * 10) / 10, way: way(b.name, b.alive) };
  }
  return best;
}
export const heading = (feed) => { if (feed.flight && !feed.inside) return bearing(feed); const e = eye(feed); return (Math.round((Math.atan2(e.to[0] - e.at[0], e.to[2] - e.at[2]) * 180) / Math.PI) + 360) % 360; };
export function report(feed) {
  if (feed?.flight) { const a = feed.flight, n = nearby(feed); return `${a.live ? 'the player has been flying the craft themselves: it' : 'the craft'} is now ${Math.round(a.y)} m up, heading ${bearing(feed)} degrees${n ? `, ${n.metres < 700 ? 'over' : `${Math.round(n.metres / 100) / 10} km from`} ${n.name}` : ''}. Carry on from there; keep "below" as it is unless they fly somewhere else`; }
  if (!feed?.camera?.live) return '';
  const n = near(feed), c = feed.camera;
  return `the player has been steering ${feed.cam || 'the machine'} themselves: it is now at [${c.at.map((x) => Math.round(x * 10) / 10)}] heading ${heading(feed)} degrees${n ? `, ${n.metres} m from ${called(n)}` : ''}${c.edge ? ', at the edge of what this scene shows' : ''}. Carry on from exactly there`;
}

// The machine is under way: it drives itself across the place until it reaches what it was
// heading for, meets something, or the player takes the wheel.
const trips = new WeakMap();
export const restart = (feed) => { trips.delete(feed); };
export function cruise(feed, keys, dt) {
  if (!feed?.auto || keys.ahead || keys.side || keys.rise) { if (feed?.auto && trips.has(feed)) trips.get(feed).over = true; else if (feed?.auto) trips.set(feed, { over: true }); return false; }
  let t = trips.get(feed); const e = eye(feed), yaw = Math.atan2(e.to[0] - e.at[0], e.to[2] - e.at[2]); if (!t) { t = { gone: 0, v: 0, far: Math.min(60, feed.auto.metres || (feed.inside ? 60 : 26)) }; trips.set(feed, t); } if (t.over) return false;
  const want = word(feed.goal), ahead = footprints(feed).map((b) => { const x = b.at[0] - e.at[0], z = b.at[2] - e.at[2]; let a = Math.atan2(x, z) - yaw; if (a > Math.PI) a -= 2 * Math.PI; if (a < -Math.PI) a += 2 * Math.PI; return { b, a, m: Math.hypot(x, z) - Math.max(b.w, b.d) / 2 }; });
  const said = new RegExp(`\\b(${word(`${feed.caption || ''}`).split(/[^a-z0-9]+/).filter((x) => x.length > 3).join('|') || '-'})\\b`), goal = (want && ahead.find((q) => q.b.name === want || q.b.name.includes(want) || want.includes(q.b.name))) || (t.name ? ahead.find((q) => q.b.name === t.name) : ahead.filter((q) => Math.abs(q.a) < 0.6 && q.m > 3 && said.test(q.b.name)).sort((p, q) => p.m * (1 + 2 * Math.abs(p.a)) - q.m * (1 + 2 * Math.abs(q.a)))[0]); if (goal) t.name = goal.b.name;
  const left = goal ? goal.m - 2.8 : t.far - t.gone, side0 = (q) => Math.sin(q.a) * (q.m + Math.max(q.b.w, q.b.d) / 2), blockers = ahead.filter((q) => q.b !== goal?.b && q.b.high > 0.3 && q.b.low < 1 && q.b.w > 0.05 && Math.abs(q.a) < 1.2 && Math.abs(side0(q)) < q.b.w / 2 + 0.75), close = blockers.find((q) => q.m < 0.6 && Math.abs(side0(q)) < q.b.w / 2 + 0.3), dodge = blockers.filter((q) => q.m < 5).sort((p, q) => p.m - q.m)[0]; if (left < 0.05 || close || t.gone > 90) { t.over = true; return false; }
  t.v = Math.min(feed.auto.speed, t.v + dt * 1.2, 0.25 + left * 0.8); const side = dodge ? (side0(dodge) > 0 ? -0.45 : 0.45) : goal && goal.m > 1 ? Math.max(-0.5, Math.min(0.5, goal.a * 1.2)) : 0, base = Number(feed.speed) > 0 ? Math.min(40, +feed.speed) : SPEED[mode(feed)] || 2.4;
  const was = [...e.at]; step(feed, { ahead: t.v / base, side, rise: 0 }, dt); const got = Math.hypot(feed.camera.at[0] - was[0], feed.camera.at[2] - was[2]); t.gone += t.v * dt; t.stuck = got < t.v * dt * 0.15 && t.v > 0.2 ? (t.stuck || 0) + dt : 0; if (feed.camera.edge || t.stuck > 0.5) t.over = true;
  return true;
}
export const underWay = (feed) => !!(feed?.auto && !trips.get(feed)?.over);
