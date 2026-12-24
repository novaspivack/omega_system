// Vector displays drawn on a 2D canvas: tracking plots, spectra, charts, maps.
import { LAND } from './land.js';
import { clip } from './protocol.js';

const INK = '#cdd6c6', DIM = 'rgba(205,214,198,.64)', FAINT = 'rgba(205,214,198,.14)', RED = '#ff5136', AMB = '#e2a94f', BLU = '#a5b6ff';
const num = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v, n = 60) => clip(v, n);
const rnd = (n) => { const x = Math.sin(n * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
const statusInk = (s) => ({ breach: RED, event: RED, locked: AMB, dark: DIM }[s] || INK);
const text = (g, s, x, y, c = INK, size = 12, align = 'left') => { g.fillStyle = c; g.font = `${size}px "IBM Plex Mono", Menlo, monospace`; g.textAlign = align; g.fillText(s, x, y); };
const line = (g, pts, c, w = 1, dash) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.setLineDash([]); };
function fit(g, s, w, size = 12) { g.font = `${size}px "IBM Plex Mono", Menlo, monospace`; if (g.measureText(s).width <= w) return s; while (s.length > 1 && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }

function fleet(g, W, H, t, f, m) {
  const n = Math.min(400, Math.max(3, num(f.contacts, 60))), au = Math.max(0.05, num(f.distance_au, 30));
  const cx = W * 0.36, cy = H * 0.56, yaw = 0.5 + m[0] * 0.7 + t * 0.012, tilt = 0.42 + m[1] * 0.2;
  const S = Math.min(W * 0.56, H * 0.95), R = (a) => S * 0.98 * Math.pow(Math.min(a, 60) / 60, 0.42);
  const P = (x, y, z) => { const a = x * Math.cos(yaw) - z * Math.sin(yaw), b = x * Math.sin(yaw) + z * Math.cos(yaw); return [cx + a, cy + b * tilt - y]; };
  const planets = [['', .39, 88], ['', .72, 225], ['EARTH', 1, 365], ['MARS', 1.52, 687], ['JUPITER', 5.2, 4333], ['SATURN', 9.6, 10759], ['URANUS', 19.2, 30687], ['NEPTUNE', 30, 60190]];
  for (const [name, a, d] of planets) {
    const r = R(a), pts = []; for (let i = 0; i <= 72; i++) { const q = i / 72 * Math.PI * 2; pts.push(P(Math.cos(q) * r, 0, Math.sin(q) * r)); }
    line(g, pts, name === 'EARTH' ? 'rgba(165,182,255,.6)' : FAINT);
    const q = a * 7 + t * 6 / Math.sqrt(d), [x, y] = P(Math.cos(q) * r, 0, Math.sin(q) * r); g.fillStyle = name === 'EARTH' ? BLU : INK; g.beginPath(); g.arc(x, y, name === 'EARTH' ? 3.4 : 2.2, 0, 7); g.fill();
    if (name) text(g, name, x + 7, y + 4, name === 'EARTH' ? BLU : DIM, 11);
  }
  g.fillStyle = '#fff3d8'; g.beginPath(); g.arc(cx, cy, 3, 0, 7); g.fill();
  const dir = -0.55, dist = R(au), inc = 0.24, pulse = 0.55 + 0.45 * Math.sin(t * 3);
  const at = (d, s, h) => P(Math.cos(dir + s) * d, d * inc + h, Math.sin(dir + s) * d);
  line(g, [at(dist, 0, 0), at(R(1), 0.04, -R(1) * inc)], 'rgba(255,81,54,.55)', 1, [4, 5]);
  for (let i = 0; i < n; i++) {
    const a = rnd(i) - .5, b = rnd(i + 500) - .5, c = Math.pow(rnd(i + 900), .7), d = dist + c * S * .2 + 6, sp = .05 + .26 * c;
    const [x, y] = at(d, a * sp, b * S * sp * .8); const big = i < 3; g.fillStyle = big ? RED : `rgba(255,${110 + 60 * rnd(i)},90,${.35 + .5 * rnd(i + Math.floor(t * 3))})`;
    if (big) { g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 4, y + 4); g.lineTo(x - 4, y + 4); g.fill(); } else g.fillRect(x, y, 1.8, 1.8);
  }
  const [hx, hy] = at(dist, 0, 0); g.strokeStyle = `rgba(255,81,54,${pulse})`; g.lineWidth = 1; g.strokeRect(hx - 9, hy - 9, 18, 18);
  const x0 = W - 14; let y = 26;
  const row = (k, v, c = INK) => { text(g, k, x0, y, DIM, 11, 'right'); text(g, v, x0, y + 17, c, 15, 'right'); y += 40; };
  row('contacts', String(n), RED); row('range', `${(au - t * 0.00001).toFixed(5)} AU`); if (f.velocity) row('velocity', str(f.velocity, 18));
  const eta = Date.parse(f.eta); if (Number.isFinite(eta)) { const s = Math.max(0, (eta - Date.now()) / 1000); row('arrival', `${Math.floor(s / 86400)}d ${String(Math.floor(s / 3600) % 24).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(Math.floor(s) % 60).padStart(2, '0')}`, RED); } else if (f.eta) row('arrival', str(f.eta, 22), RED);
  arr(f.objects).slice(0, 5).forEach((o, i) => { const yy = H - 16 - (Math.min(5, arr(f.objects).length) - 1 - i) * 17; text(g, fit(g, `${str(o?.name, 24)}  ${str(o?.note, 40)}`, W * .6), 14, yy, i ? DIM : INK, 12); });
}

function signal(g, W, H, t, f) {
  const N = 150, rows = 56, top = H * .43, ch = (H - top - 12) / rows, cw = (W - 28) / N, kind = str(f.pattern) || 'pulse';
  const on = (tt) => {
    if (kind === 'binary') return rnd(Math.floor(tt * 5)) > .5 ? 1 : .08;
    if (kind === 'primes') { const k = Math.floor(tt * 4) % 78; let s = 0; for (const p of [2, 3, 5, 7, 11, 13]) { if (k >= s && k < s + p * 2) return (k - s) % 2 ? .05 : 1; s += p * 2 - 1 + 1; } return .05; }
    if (kind === 'voice') return .25 + .75 * Math.abs(Math.sin(tt * 3.1) * Math.sin(tt * 1.27 + 1)) * (Math.sin(tt * .5) > -.6 ? 1 : .1);
    if (kind === 'chorus') return .5 + .5 * Math.sin(tt * .8);
    return Math.pow(Math.max(0, Math.sin(tt * 2.4)), 8);
  };
  const amp = (x, tt) => { let a = .07 * rnd(x * 3 + Math.floor(tt * 12) * 17); const e = on(tt);
    const hump = (c, w) => Math.exp(-(((x - c) / w) ** 2));
    if (kind === 'voice') for (let k = 1; k < 7; k++) a += e * hump(.1 + k * (.11 + .015 * Math.sin(tt * 1.9)), .012) * (1 - k * .11);
    else if (kind === 'chorus') for (let k = 0; k < 6; k++) a += hump(.2 + k * .12 + .03 * Math.sin(tt * (.3 + k * .13) + k), .009) * (.4 + .5 * Math.sin(tt * .6 + k));
    else { a += e * hump(.5 + .03 * Math.sin(tt * .2), .011); a += e * .35 * hump(.68, .008) + e * .35 * hump(.32, .008); } return Math.max(0, a); };
  const tq = Math.floor(t * 9) / 9;
  for (let r = 0; r < rows; r++) for (let i = 0; i < N; i++) { const a = amp(i / N, tq - r / 9); if (a < .05) continue; g.fillStyle = `rgba(${a > .5 ? '255,214,170' : '165,182,255'},${Math.min(1, a * 1.15)})`; g.fillRect(14 + i * cw, top + r * ch, cw + .6, ch + .6); }
  const pts = []; for (let i = 0; i <= 260; i++) { const tt = t - (260 - i) * .012; pts.push([14 + i / 260 * (W - 28), H * .25 + on(tt) * Math.sin(tt * 60) * H * .12 + (rnd(i + Math.floor(t * 20)) - .5) * 4]); }
  line(g, [[14, H * .25], [W - 14, H * .25]], FAINT); line(g, pts, INK, 1.3); text(g, str(f.freq || '1420.405 MHz', 30), 14, 26, INK, 15); text(g, `pattern: ${kind}`, W - 14, 26, DIM, 12, 'right');
}

function chart(g, W, H, t, f, m, age) {
  const series = arr(f.series).slice(0, 4).map((s) => ({ name: str(s?.name, 28), p: arr(s?.points).map(Number).filter(Number.isFinite).slice(0, 200) })).filter((s) => s.p.length > 1);
  if (!series.length) { text(g, 'NO DATA', W / 2, H / 2, DIM, 14, 'center'); return; }
  const all = series.flatMap((s) => s.p); let lo = Math.min(...all), hi = Math.max(...all); if (hi === lo) { hi += 1; lo -= 1; } const pad = (hi - lo) * .1; lo = lo >= 0 ? Math.max(0, lo - pad) : lo - pad; hi += pad;
  const n = Math.max(...series.map((s) => s.p.length)), x0 = 62, x1 = W - 18, y0 = H - 44, y1 = 46, X = (i) => x0 + (x1 - x0) * i / (n - 1), Y = (v) => y0 - (y0 - y1) * (v - lo) / (hi - lo);
  for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; line(g, [[x0, Y(v)], [x1, Y(v)]], FAINT); text(g, Math.abs(v) >= 1000 ? v.toFixed(0) : v.toPrecision(3).replace(/\.0+$/, ''), x0 - 8, Y(v) + 4, DIM, 11, 'right'); }
  text(g, str(f.y, 30), 14, 22, DIM, 12); text(g, str(f.x, 30), x1, H - 14, DIM, 12, 'right');
  const mk = num(f.mark, -1); if (mk >= 0 && mk < n) { line(g, [[X(mk), y1 - 6], [X(mk), y0]], RED, 1, [3, 4]); const right = X(mk) > W * .6; text(g, str(f.markLabel, 34), X(mk) + (right ? -7 : 7), y1 + 4, RED, 12, right ? 'right' : 'left'); }
  const cols = [INK, AMB, BLU, RED], prog = Math.min(1, age / 2.2);
  series.forEach((s, k) => { const end = (s.p.length - 1) * prog, pts = []; for (let i = 0; i <= Math.floor(end); i++) pts.push([X(i), Y(s.p[i])]); const i = Math.floor(end), r = end - i; if (r > 0 && i + 1 < s.p.length) pts.push([X(end), Y(s.p[i] + (s.p[i + 1] - s.p[i]) * r)]); line(g, pts, cols[k], 1.8); const [lx, ly] = pts[pts.length - 1]; g.fillStyle = cols[k]; g.beginPath(); g.arc(lx, ly, 3, 0, 7); g.fill(); });
  let lx = x0; series.forEach((s, k) => { g.fillStyle = cols[k]; g.fillRect(lx, H - 24, 10, 3); text(g, s.name, lx + 15, H - 18, INK, 11); lx += 30 + g.measureText(s.name).width; });
}

function facility(g, W, H, t, f, m, age, hits) {
  const L = arr(f.levels).slice(0, 14); if (!L.length) return; const top = 46, gap = Math.min(64, (H - top - 14) / L.length), here = num(f.here, -1);
  line(g, [[0, top - 12], [W, top - 12]], DIM); for (let i = 0; i < W; i += 14) line(g, [[i, top - 12], [i - 7, top - 5]], FAINT); text(g, 'SURFACE', 14, top - 20, DIM, 11);
  const sx = 40; g.strokeStyle = DIM; g.strokeRect(sx - 9, top - 12, 18, gap * L.length + 6);
  L.forEach((l, i) => { const y = top + i * gap, c = statusInk(l?.status), h = Math.max(16, gap - 10), w = Math.min(W - 80, W * (.52 + .4 * rnd(i + 3))); const fl = l?.status === 'breach' ? .4 + .6 * Math.abs(Math.sin(t * 4)) : 1; g.globalAlpha = fl; g.strokeStyle = c; g.setLineDash(l?.status === 'dark' ? [3, 4] : []); g.strokeRect(62, y, w, h); g.setLineDash([]); line(g, [[sx + 9, y + h / 2], [62, y + h / 2]], c);
    const two = h > 34; text(g, fit(g, str(l?.name, 50), w - 90, 13), 72, y + (two ? 16 : h / 2 + 4), c, 13); text(g, str(l?.status || 'open', 10), 62 + w - 9, y + (two ? 16 : h / 2 + 4), c, 11, 'right'); if (two && l?.note) text(g, fit(g, str(l.note, 90), w - 20, 11), 72, y + 32, DIM, 11); g.globalAlpha = 1;
    if (i === here) { g.fillStyle = AMB; g.beginPath(); g.arc(sx, y + h / 2, 4 + Math.sin(t * 4), 0, 7); g.fill(); }
    hits.push({ x: 62, y, w, h, cmd: `access ${str(l?.name, 50)}` }); });
}

let land;
function globe(g, W, H, t, f, m) {
  if (!land) { const b = Uint8Array.from(atob(LAND), (c) => c.charCodeAt(0)); land = []; for (let y = 0; y < 90; y++) for (let x = 0; x < 180; x += y < 12 || y > 77 ? 3 : 1) { const i = y * 180 + x; if (b[i >> 3] >> (i & 7) & 1) land.push([89 - y * 2, -179 + x * 2]); } }
  const R = Math.min(W * .4, H * .43), cx = W * .5, cy = H * .5, sites = arr(f.sites).slice(0, 14), first = sites[0], lon0 = num(first?.lon, -100) - 14 + m[0] * 80 + Math.sin(t * .07) * 25, tilt = (num(first?.lat, 20) * .5 - m[1] * 40) * Math.PI / 180;
  const P = (la, lo, r = 1) => { const a = la * Math.PI / 180, o = (lo - lon0) * Math.PI / 180; const x = Math.cos(a) * Math.sin(o), y = Math.sin(a), z = Math.cos(a) * Math.cos(o); return [cx + x * R * r, cy - (y * Math.cos(tilt) - z * Math.sin(tilt)) * R * r, y * Math.sin(tilt) + z * Math.cos(tilt)]; };
  g.strokeStyle = DIM; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
  for (const [la, lo] of land) { const [x, y, z] = P(la, lo); if (z > 0) { g.fillStyle = `rgba(205,214,198,${.12 + z * .5})`; g.fillRect(x, y, 1.8, 1.8); } }
  arr(f.arcs).slice(0, 20).forEach((a) => { const p = sites[a?.[0]], q = sites[a?.[1]]; if (!p || !q) return; const pts = []; for (let i = 0; i <= 30; i++) { const k = i / 30; let d = num(q.lon, 0) - num(p.lon, 0); if (d > 180) d -= 360; if (d < -180) d += 360; const w = P(num(p.lat, 0) + (num(q.lat, 0) - num(p.lat, 0)) * k, num(p.lon, 0) + d * k, 1 + .22 * Math.sin(k * Math.PI)); if (w[2] > -.15) pts.push(w); } if (pts.length > 1) line(g, pts, AMB, 1, [2, 4]); });
  const used = []; sites.forEach((s, i) => { const [x, y, z] = P(num(s?.lat, 0), num(s?.lon, 0)); if (z < 0) return; const c = statusInk(s?.status); g.fillStyle = c; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); const k = (t * .6 + i * .3) % 1; g.globalAlpha = 1 - k; g.strokeStyle = c; g.beginPath(); g.arc(x, y, 3 + k * 15, 0, 7); g.stroke(); g.globalAlpha = 1; let ly = y + 4; while (used.some((u) => Math.abs(u[1] - ly) < 14 && Math.abs(u[0] - x) < 150)) ly += 14; used.push([x, ly]); const left = x > W * .66; text(g, str(s?.name, 34), x + (left ? -10 : 10), ly, c, 12, left ? 'right' : 'left'); });
}

// An alien screen. A symbol is drawn from its id alone, so it looks the same every
// time it appears and the player can learn to read it.
function glyph(g, id, cx, cy, s, c, w = 1.6) {
  let h = 2166136261; for (const ch of str(id, 12).toUpperCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; const r = (k) => rnd((h % 9973) + k * 13.7);
  g.save(); g.translate(cx, cy); g.strokeStyle = c; g.fillStyle = c; g.lineWidth = w; g.lineCap = 'round';
  const a0 = r(1) * 6.28; g.beginPath(); g.arc(0, 0, s * .5, a0, a0 + 2.2 + r(2) * 3.6); g.stroke();
  if (r(3) > .4) { g.beginPath(); g.arc(0, 0, s * .28, a0 + 2, a0 + 3.6 + r(4) * 3.4); g.stroke(); }
  for (let i = 0; i < 2 + Math.floor(r(5) * 3); i++) { const a = Math.floor(r(6 + i) * 8) * Math.PI / 4, p = r(12 + i) > .5 ? .5 : .28, q = r(18 + i) > .5 ? .74 : 0; g.beginPath(); g.moveTo(Math.cos(a) * s * p, Math.sin(a) * s * p); g.lineTo(Math.cos(a) * s * q, Math.sin(a) * s * q); g.stroke(); if (r(24 + i) > .55) { g.beginPath(); g.arc(Math.cos(a) * s * .74, Math.sin(a) * s * .74, w * 1.5, 0, 7); g.fill(); } }
  g.restore();
}
function alien(g, W, H, t, f, m, age, hits) {
  const c = /^#[0-9a-f]{6}$/i.test(f.color) ? f.color : '#8fe3d0', dead = f.state === 'dead', wake = f.state === 'waking', syms = arr(f.symbols).slice(0, 12), msg = arr(f.message).slice(0, 8), know = (id) => str(syms.find((x) => str(x?.id) === str(id))?.meaning, 18);
  text(g, fit(g, str(f.title || 'ALIEN SCREEN'), W - 40), 20, 28, DIM, 13);
  const flick = (i) => (dead ? .22 : wake ? .35 + .65 * (rnd(Math.floor(t * 5) + i) > .35) : .88 + .12 * Math.sin(t * 1.6 + i));
  let y = 46;
  if (msg.length) { const cw = Math.min(104, (W - 40) / msg.length), s = Math.min(44, cw * .5); msg.forEach((id, i) => { const x = 20 + cw * (i + .5), k = know(id); g.globalAlpha = flick(i) * Math.min(1, Math.max(0, age * 2 - i * .5)); glyph(g, id, x, y + 48, s, c, 2.2); g.globalAlpha = 1; text(g, fit(g, k || '?', cw - 4, 13), x, y + 104, k ? INK : AMB, 13, 'center'); }); y += 128; line(g, [[20, y], [W - 20, y]], FAINT); y += 12; }
  const n = Math.max(1, syms.length), cols = Math.max(3, Math.min(4, Math.floor(W / 120))), cw = (W - 40) / cols, rows = Math.ceil(n / cols), ch = Math.min(118, (H - y - 12) / rows), s = Math.min(34, ch * .36);
  syms.forEach((q, i) => { const x = 20 + (i % cols) * cw, yy = y + Math.floor(i / cols) * ch, id = str(q?.id, 12), k = str(q?.meaning, 30); g.globalAlpha = flick(i + 9); glyph(g, id, x + cw / 2, yy + ch * .4, s, c); g.globalAlpha = 1; text(g, fit(g, `${id}  ${k || 'unknown'}`, cw - 6, 13), x + cw / 2, yy + ch - 10, k ? INK : DIM, 13, 'center'); hits.push({ x, y: yy, w: cw, h: ch, cmd: `examine symbol ${id}` }); });
}

const DRAW = { fleet, signal, chart, facility, globe, alien };
export const VECTOR_SCENES = new Set(Object.keys(DRAW));

export function drawVector(canvas, feed, t, mouse, age) {
  const r = Math.min(2, window.devicePixelRatio || 1), W = canvas.clientWidth, H = canvas.clientHeight; if (!W) return [];
  if (canvas.width !== Math.round(W * r) || canvas.height !== Math.round(H * r)) { canvas.width = Math.round(W * r); canvas.height = Math.round(H * r); }
  const g = canvas.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = '#080a09'; g.fillRect(0, 0, W, H); const hits = [];
  try { DRAW[feed.scene](g, W, H, t, feed, mouse, age, hits); } catch (e) { console.warn('feed', feed.scene, e); }
  return hits;
}
