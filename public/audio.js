// All sound is synthesised here; there are no recordings. Nothing plays until the
// player connects. A place is a set of layers (wind, insects, far machinery...)
// in a space with its own echo; everything else is a short effect on top.
let ac, master, dry, wet, verb, noiseBuf, muted = false, bed = null, motorG = null, wanted = null;
const rnd = (a, b) => a + Math.random() * (b - a), one = (a) => a[Math.floor(Math.random() * a.length)];

export function startAudio() {
  if (ac) { ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.8; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; master.connect(lim).connect(ac.destination);
  dry = ac.createGain(); dry.connect(master); verb = ac.createConvolver(); wet = ac.createGain(); wet.gain.value = 0; dry.connect(verb); verb.connect(wet).connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  setPlace(wanted);
}
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ac.currentTime, 0.05); if (m) silence(); }

/* ---------- building blocks ---------- */
function panned(dest, pan) { if (!pan || !ac.createStereoPanner) return dest; const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(dest); setTimeout(() => p.disconnect(), 12000); return p; }
function tone(type, f, at, len, vol, to, dest = dry, o = {}) {
  const s = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at, a = o.attack ?? Math.min(0.03, len / 4); s.type = type; s.frequency.setValueAtTime(f, t); if (to) s.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + len);
  if (o.vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg).connect(s.frequency); l.start(t); l.stop(t + len + 0.05); }
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + len); let head = s; if (o.lp) { const q = ac.createBiquadFilter(); q.type = o.bp ? 'bandpass' : 'lowpass'; q.frequency.value = o.lp; q.Q.value = o.bp || 1; s.connect(q); head = q; } head.connect(g).connect(panned(dest, o.pan)); s.start(t); s.stop(t + len + 0.05);
}
function noise(at, len, vol, freq, q = 1, type = 'bandpass', to, dest = dry, o = {}) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + at; s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + len); f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.attack ?? Math.min(0.05, len / 3))); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f).connect(g).connect(panned(dest, o.pan)); s.start(t, Math.random() * 3); s.stop(t + len + 0.05);
}

/* ---------- places: each layer is [continuous parts, occasional parts] ---------- */
function layer(out, off) { // helpers bound to one layer; everything they start is stopped by off()
  const lfo = (target, rate, depth) => { const l = ac.createOscillator(), g = ac.createGain(); l.frequency.value = rate; g.gain.value = depth; l.connect(g).connect(target); l.start(); off.push(() => l.stop()); };
  return {
    air(type, freq, q, vol, sway = 0, rate = 0.1, drift = 0) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol; s.connect(f).connect(g).connect(out); s.start(0, Math.random() * 3); off.push(() => s.stop()); if (sway) { lfo(g.gain, rate, vol * sway); lfo(g.gain, rate * 0.37, vol * sway * 0.5); } if (drift) lfo(f.frequency, rate * 0.6, freq * drift); },
    osc(type, freq, vol, wob = 0, rate = 0.2, bend = 0) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = freq; g.gain.value = vol; o.connect(g).connect(out); o.start(); off.push(() => o.stop()); if (wob) lfo(g.gain, rate, vol * wob); if (bend) lfo(o.frequency, rate * 0.7, freq * bend); },
    now(min, max, fn) { let t; const go = () => { if (!muted && ac.state === 'running' && !document.hidden) try { fn(rnd(-0.8, 0.8)); } catch { /* ignore */ } t = setTimeout(go, rnd(min, max) * 1000); }; t = setTimeout(go, rnd(0.2, Math.min(max * 0.6, 5)) * 1000); off.push(() => clearTimeout(t)); },
    tone: (type, f, at, len, vol, to, o) => tone(type, f, at, len, vol, to, out, o), noise: (at, len, vol, freq, q, type, to, o) => noise(at, len, vol, freq, q, type, to, out, o),
  };
}
const vowel = [[730, 1090], [530, 1840], [390, 1990], [570, 840], [440, 1020], [300, 870]];
function murmur(L, pan, f0, n, vol) { let t = 0; for (let i = 0; i < n; i++) { const len = rnd(0.09, 0.24), v = one(vowel), f = f0 * rnd(0.88, 1.16); L.tone('sawtooth', f, t, len, vol, f * rnd(0.9, 1.08), { lp: v[0], bp: 5, pan }); L.tone('sawtooth', f, t, len, vol * 0.4, f, { lp: v[1], bp: 8, pan }); t += len + (Math.random() < 0.15 ? 0.25 : 0.02); } }
const LAYERS = {
  hum: (L) => { L.osc('sine', 50, 0.035); L.osc('sine', 100.3, 0.016); L.osc('triangle', 150, 0.004, 0.5, 0.13); },
  vent: (L) => L.air('lowpass', 420, 0.6, 0.05, 0.2, 0.07),
  drone: (L) => { L.osc('sine', 38, 0.09, 0.4, 0.06); L.osc('sine', 57.3, 0.05, 0.6, 0.043); L.osc('triangle', 76.4, 0.012, 0.8, 0.09); },
  wind: (L) => { L.air('bandpass', 420, 0.7, 0.13, 0.6, 0.09, 0.5); L.air('bandpass', 1100, 3, 0.022, 0.9, 0.13, 0.4); },
  gale: (L) => { L.air('bandpass', 560, 0.6, 0.24, 0.6, 0.16, 0.5); L.air('bandpass', 1500, 5, 0.05, 0.9, 0.21, 0.45); },
  rain: (L) => { L.air('highpass', 2600, 0.4, 0.04, 0.2, 0.08); L.air('bandpass', 900, 0.5, 0.05); L.now(0.05, 0.3, (p) => L.noise(0, 0.03, 0.05, rnd(1500, 5000), 6, 'bandpass', 0, { pan: p })); },
  thunder: (L) => L.now(9, 26, (p) => { L.noise(0, rnd(2.5, 5), 0.32, 240, 0.5, 'lowpass', 45, { pan: p, attack: rnd(0.02, 0.5) }); L.tone('sine', 44, 0.1, 2.6, 0.2, 26); }),
  water: (L) => { L.air('lowpass', 520, 0.8, 0.09, 0.7, 0.14, 0.3); L.now(1.2, 4, (p) => L.noise(0, rnd(0.7, 1.6), 0.05, 900, 0.8, 'bandpass', 380, { pan: p, attack: 0.3 })); },
  waterfall: (L) => { L.air('lowpass', 1500, 0.4, 0.13, 0.1, 0.2); L.air('bandpass', 180, 0.6, 0.12); },
  drips: (L) => L.now(0.6, 3.6, (p) => { const f = rnd(700, 1700); L.tone('sine', f, 0, 0.09, 0.08, f * 1.9, { pan: p }); if (Math.random() < 0.4) L.tone('sine', f * 0.8, 0.14, 0.08, 0.04, f * 1.5, { pan: p }); }),
  underwater: (L) => { L.air('lowpass', 210, 1.2, 0.26, 0.4, 0.06, 0.3); L.now(1.5, 6, (p) => { for (let i = 0; i < 5; i++) { const f = rnd(260, 620); L.tone('sine', f, i * rnd(0.05, 0.11), 0.07, 0.03, f * 1.7, { pan: p }); } }); },
  fire: (L) => { L.air('lowpass', 340, 0.7, 0.1, 0.5, 0.4); L.now(0.05, 0.5, (p) => L.noise(0, rnd(0.01, 0.05), rnd(0.03, 0.12), rnd(900, 3500), 3, 'bandpass', 0, { pan: p })); },
  machinery: (L) => { L.osc('sawtooth', 37, 0.012); L.air('bandpass', 260, 2, 0.05, 0.8, 2.1); L.now(2.4, 2.6, () => { L.noise(0, 0.16, 0.09, 420, 3); L.tone('sine', 72, 0, 0.22, 0.12, 48); L.noise(0.9, 0.09, 0.04, 1500, 5); }); },
  engine: (L) => { L.osc('sawtooth', 47, 0.018, 0.3, 7); L.osc('sine', 94, 0.05, 0.2, 5); L.air('lowpass', 320, 0.7, 0.12, 0.15, 0.3); },
  jet: (L) => { L.air('bandpass', 700, 0.5, 0.12, 0.12, 0.2, 0.1); L.osc('sawtooth', 210, 0.003, 0.3, 0.2, 0.02); L.osc('sine', 88, 0.05); },
  rotor: (L) => { L.air('lowpass', 240, 1, 0.24, 1, 11); L.osc('sine', 62, 0.04, 0.8, 11); },
  train: (L) => { L.air('lowpass', 460, 0.8, 0.16, 0.25, 0.4, 0.2); L.osc('sine', 118, 0.03, 0.3, 0.3, 0.03); L.now(0.62, 0.66, () => { L.noise(0, 0.07, 0.06, 620, 3); L.noise(0.14, 0.06, 0.04, 540, 3); }); },
  electric: (L) => { L.osc('sawtooth', 100, 0.007, 0.8, 9); L.now(0.8, 5, (p) => { for (let i = 0; i < 4; i++) L.noise(i * rnd(0.02, 0.06), 0.03, 0.09, rnd(2500, 6000), 2, 'bandpass', 0, { pan: p }); }); },
  static: (L) => { L.air('highpass', 3200, 0.4, 0.014, 0.8, 0.7); L.now(2, 7, () => L.noise(0, rnd(0.1, 0.6), 0.04, 2400, 0.8)); },
  radio: (L) => L.now(4, 13, (p) => { L.noise(0, 0.06, 0.07, 2200, 1.2, 'bandpass', 0, { pan: p }); murmurRadio(L, p); }),
  footsteps: (L) => L.now(6, 17, (p) => { const n = Math.floor(rnd(4, 9)), d = rnd(-0.12, 0.12); for (let i = 0; i < n; i++) { L.noise(i * 0.56, 0.08, 0.06 + 0.05 * Math.sin((i / n) * 3.1), 300, 1.6, 'bandpass', 160, { pan: p + d * i }); L.noise(i * 0.56 + 0.07, 0.03, 0.02, 1700, 2, 'bandpass', 0, { pan: p + d * i }); } }),
  voices: (L) => L.now(4, 11, (p) => murmur(L, p, one([98, 112, 126, 178, 196]), Math.floor(rnd(5, 14)), 0.05)),
  crowd: (L) => { L.air('bandpass', 520, 1.2, 0.05, 0.4, 0.5); L.now(0.4, 1.5, (p) => murmur(L, p, rnd(90, 230), Math.floor(rnd(3, 9)), 0.035)); },
  city: (L) => { L.air('lowpass', 260, 0.7, 0.13, 0.3, 0.07); L.now(5, 15, (p) => L.tone('sawtooth', rnd(150, 320), 0, rnd(1, 2.6), 0.018, rnd(120, 420), { lp: 700, pan: p, attack: 0.5 })); L.now(3, 9, (p) => L.noise(0, 2.6, 0.05, 500, 1, 'bandpass', 220, { pan: p, attack: 1.2 })); },
  bells: (L) => L.now(5, 14, (p) => { const f = one([196, 233, 294, 349]); [1, 2.01, 2.74, 4.1].forEach((m, i) => L.tone('sine', f * m, 0, 4.5 / (i + 1), 0.06 / (i + 1), 0, { pan: p, attack: 0.005 })); }),
  chimes: (L) => L.now(1.4, 6, (p) => { const n = Math.floor(rnd(1, 5)); for (let i = 0; i < n; i++) { const f = one([1047, 1175, 1397, 1568, 1865, 2093]); L.tone('sine', f, i * rnd(0.08, 0.3), 1.8, 0.03, 0, { pan: p, attack: 0.004 }); L.tone('sine', f * 2.76, i * 0.1, 0.7, 0.01, 0, { pan: p, attack: 0.004 }); } }),
  choir: (L) => L.now(3.5, 7, (p) => { const r = one([110, 123.5, 98, 146.8]); [1, 1.5, 2.02, 2.97].forEach((m, i) => { L.tone('sawtooth', r * m, i * 0.4, 6.5, 0.016, r * m * rnd(0.99, 1.02), { lp: one([520, 680, 900]), bp: 3, pan: p * 0.6, attack: 2.4, vib: [4.6, 2] }); }); }),
  singing: (L) => { L.osc('sine', 311, 0.006, 0.9, 0.05, 0.004); L.osc('sine', 466.8, 0.004, 0.9, 0.07, 0.004); L.now(4, 11, (p) => L.tone('sine', one([622, 740, 933]), 0, 5, 0.018, 0, { pan: p, attack: 2, vib: [3, 5] })); },
  heartbeat: (L) => L.now(1.15, 1.2, () => { L.tone('sine', 54, 0, 0.18, 0.22, 38); L.tone('sine', 48, 0.24, 0.2, 0.15, 34); }),
  breathing: (L) => L.now(4.6, 5.4, (p) => { L.noise(0, 1.8, 0.055, 380, 1.4, 'bandpass', 760, { attack: 0.8, pan: p * 0.3 }); L.noise(2.1, 2.2, 0.06, 620, 1.4, 'bandpass', 250, { attack: 0.5, pan: p * 0.3 }); }),
  birds: (L) => L.now(1, 5, (p) => { const b = rnd(1800, 3800), n = Math.floor(rnd(2, 7)); for (let i = 0; i < n; i++) L.tone('sine', b * rnd(0.85, 1.2), i * rnd(0.09, 0.16), 0.09, 0.03, b * rnd(0.7, 1.5), { pan: p }); }),
  insects: (L) => { L.air('bandpass', 4300, 14, 0.05, 1, 13); L.air('bandpass', 5600, 18, 0.03, 1, 7.3); L.now(3, 9, (p) => { for (let i = 0; i < 9; i++) L.noise(i * 0.055, 0.03, 0.03, 6200, 12, 'bandpass', 0, { pan: p }); }); },
  frogs: (L) => L.now(0.7, 3, (p) => { const f = rnd(150, 420), n = Math.floor(rnd(2, 5)); for (let i = 0; i < n; i++) L.tone('sawtooth', f, i * 0.17, 0.12, 0.035, f * 0.72, { lp: f * 3, bp: 4, pan: p }); }),
  calls: (L) => L.now(7, 19, (p) => { const f = rnd(90, 210); L.tone('sawtooth', f, 0, rnd(1.6, 3.2), 0.05, f * rnd(0.5, 1.7), { lp: 620, pan: p, attack: 0.5, vib: [5.5, f * 0.05] }); if (Math.random() < 0.5) L.tone('sawtooth', f * 1.3, rnd(3.5, 5), 1.8, 0.025, f, { lp: 420, pan: -p, attack: 0.5, vib: [5, 7] }); }),
  chitter: (L) => L.now(1.6, 6, (p) => { const n = Math.floor(rnd(5, 18)); for (let i = 0; i < n; i++) L.noise(i * rnd(0.03, 0.055), 0.02, 0.07, rnd(1800, 3400), 9, 'bandpass', 0, { pan: p }); }),
  whales: (L) => L.now(6, 15, (p) => { const f = rnd(120, 340); L.tone('sine', f, 0, 3.4, 0.07, f * rnd(0.55, 1.9), { pan: p, attack: 1, vib: [3, f * 0.03] }); L.tone('sine', f * 2, 0.3, 2.6, 0.02, f * rnd(1.2, 3), { pan: p, attack: 1 }); }),
  wings: (L) => L.now(4, 12, (p) => { for (let i = 0; i < 7; i++) L.noise(i * 0.2, 0.17, 0.09 * Math.sin(((i + 1) / 8) * 3.1), 260, 1, 'bandpass', 130, { pan: p + i * 0.09, attack: 0.07 }); }),
  sonar: (L) => L.now(4.8, 5, () => L.tone('sine', 1180, 0, 2.6, 0.045, 1172, { attack: 0.01 })),
  geiger: (L) => L.now(0.05, 0.9, (p) => L.noise(0, 0.008, 0.12, 2600, 3, 'bandpass', 0, { pan: p * 0.3 })),
  creak: (L) => L.now(5, 16, (p) => { const f = rnd(70, 180); L.tone('sawtooth', f, 0, rnd(0.8, 2.2), 0.035, f * rnd(0.7, 1.5), { lp: 520, bp: 6, pan: p, attack: 0.3, vib: [23, f * 0.12] }); }),
  alarm: (L) => L.now(2.2, 2.3, () => { L.tone('square', 392, 0, 0.5, 0.012, 392, { lp: 700 }); L.tone('square', 311, 0.55, 0.6, 0.012, 311, { lp: 700 }); }),
  portal: (L) => { L.osc('sine', 41, 0.12, 0.5, 0.31, 0.04); L.osc('sawtooth', 82.6, 0.01, 0.7, 0.23, 0.02); L.air('bandpass', 640, 1.4, 0.09, 0.8, 0.27, 0.7); L.now(3, 8, (p) => L.tone('sine', rnd(500, 900), 0, 1.8, 0.03, rnd(120, 260), { pan: p, attack: 0.4 })); },
};
function murmurRadio(L, p) { let t = 0.1; const n = Math.floor(rnd(5, 12)); for (let i = 0; i < n; i++) { const len = rnd(0.07, 0.17), f = rnd(105, 150); L.tone('sawtooth', f, t, len, 0.05, f, { lp: rnd(900, 1900), bp: 6, pan: p }); t += len + 0.03; } L.noise(t, 0.14, 0.07, 2500, 1, 'bandpass', 0, { pan: p }); }
const LEVEL = { clock: 2.5, knocking: 2.5, phone: 2, crying: 3, drone: 0.45, portal: 0.6, vent: 1.7, voices: 7, crowd: 2.2, choir: 7, breathing: 4.5, frogs: 7, chitter: 5, calls: 3, wings: 5, creak: 9, radio: 4, footsteps: 2.6, birds: 2.4, insects: 1.8, geiger: 3, drips: 1.8, electric: 1.8, alarm: 3, whales: 1.6, city: 1.5, sonar: 1.5, bells: 1.3, chimes: 1.4 }; // measured, so that no layer hides another
LAYERS.clock = (L) => L.now(0.98, 1.02, () => { L.noise(0, 0.012, 0.09, 2600, 5); L.noise(0.49, 0.012, 0.06, 1900, 5); });
LAYERS.knocking = (L) => L.now(5, 13, (p) => { const n = Math.floor(rnd(2, 5)); for (let i = 0; i < n; i++) { L.noise(i * 0.34, 0.07, 0.16, 240, 2, 'bandpass', 130, { pan: p }); L.tone('sine', 96, i * 0.34, 0.09, 0.08, 70, { pan: p }); } });
LAYERS.phone = (L) => L.now(5.6, 6, (p) => { for (const k of [0, 0.9]) L.tone('triangle', 740, k, 0.7, 0.03, 740, { pan: p, vib: [19, 60], attack: 0.01 }); });
LAYERS.music = (L) => { const s = [0, 3, 5, 7, 10, 12]; let i = 0; L.now(0.55, 0.62, () => { if (i++ % 8 === 6) return; const f = 262 * 2 ** (s[(i * 5 + (i >> 3) * 2) % 6] / 12); L.tone('triangle', f, 0, 1.3, 0.028, 0, { lp: 1500, attack: 0.01 }); }); L.air('highpass', 3000, 0.4, 0.006, 0.6, 0.4); };
LAYERS.crying = (L) => L.now(2.6, 5, (p) => { for (let i = 0; i < 3; i++) L.tone('triangle', 430 - i * 30, i * 0.5, 0.42, 0.022, 330, { lp: 1200, vib: [7, 14], pan: p, attack: 0.1 }); });
// A steady note that somebody has written down, such as "40 Hz TONE". Kept faint. Small speakers cannot
// play very low notes, so the overtones above them are added softly; the ear fills in the rest.
function note(L, f) {
  if (f < 22) { L.osc('sine', 64, 0.012, 0.9, f, 0.012); L.osc('sine', 128, 0.006, 0.9, f, 0.006); return; } // felt as a throb
  const v = f < 110 ? 0.03 : f < 400 ? 0.014 : f < 1500 ? 0.007 : 0.0032; L.osc('sine', f, v, 0.12, 0.09, v * 0.12); if (f < 220) (f < 60 ? [0.6, 0.62, 0.46, 0.3, 0.2] : [0.42, 0.3, 0.17]).forEach((k, i) => L.osc('sine', f * (i + 2), v * k, 0.12, 0.05 + i * 0.023, v * k * 0.12));
}
// Whatever the screen says can be heard, can be heard; and it stops when the screen says it is off.
const OFF = /\b(off|silent|silenced|muted|stopped|none|no|ended|not|without|disabled|dead)\b/i;
const HEARD = [[/\b(alarm|siren|klaxon)s?\b(?! (panel|button|log|code))/i, 'alarm'], [/\bdrip(s|ping)?\b/i, 'drips'], [/\bheart ?beat\b(?! (count|log))/i, 'heartbeat'], [/\b(ticking|clock ticks)\b/i, 'clock'], [/\bknock(s|ing)\b/i, 'knocking'], [/\b(phone|telephone)( is|'s)? ring(s|ing)\b/i, 'phone'], [/\b(music|a tune|radio is playing|gramophone|music box)\b/i, 'music'], [/\b(singing|sings|choir)\b/i, 'singing'], [/\b(crying|weeping|sobbing)\b/i, 'crying'], [/\b(humming|hums)\b/i, 'hum'], [/\bfootsteps\b/i, 'footsteps'], [/\b(whispering|whispers|voices|chanting)\b/i, 'voices'], [/\bgeiger\b/i, 'geiger'], [/\bsonar (ping|active|on)/i, 'sonar'], [/\b(thunder|storm)\b/i, 'thunder'], [/\bbells? (ring|toll)/i, 'bells'], [/\b(breathing)\b/i, 'breathing'], [/\bstatic\b/i, 'static']];
export function spoken(feed) {
  const out = []; for (const line of [...(Array.isArray(feed?.osd) ? feed.osd : []), ...String(feed?.caption || '').split(/[.;]/)].map(String)) {
    if (OFF.test(line)) continue; const m = /(?:^|[^\d.])(\d{1,5}(?:\.\d+)?)\s?(k?)hz\b/i.exec(line); if (m && !/\b(radio|channel|freq|frequency|carrier|band|sample|refresh|mains|scan rate)\b/i.test(line)) out.push(`tone:${m[1] * (m[2] ? 1000 : 1)}`); for (const [re, n] of HEARD) if (re.test(line)) out.push(n);
  } return out;
}
const NAMES = { ticking: 'clock', telephone: 'phone', ringing: 'phone', knock: 'knocking', piano: 'music', gramophone: 'music', weeping: 'crying', sobbing: 'crying',  ventilation: 'vent', fan: 'vent', mains: 'hum', storm: 'thunder', sea: 'water', ocean: 'water', waves: 'water', river: 'waterfall', stream: 'water', dripping: 'drips', bubbles: 'underwater', flames: 'fire', lava: 'fire', machines: 'machinery', pumps: 'machinery', engines: 'engine', turbine: 'jet', aircraft: 'jet', helicopter: 'rotor', maglev: 'train', sparks: 'electric', steps: 'footsteps', talking: 'voices', whispers: 'voices', market: 'crowd', traffic: 'city', chanting: 'choir', crystals: 'singing', crystal: 'singing', heart: 'heartbeat', breath: 'breathing', crickets: 'insects', creatures: 'calls', animals: 'calls', beast: 'calls', clicking: 'chitter', whale: 'whales', flock: 'wings', metal: 'creak', hull: 'creak', siren: 'alarm', gate: 'portal' };
const known = (n) => { const hz = /(\d+(?:\.\d+)?)/.exec(n); if (hz && /tone|hz|note|whine|signal/i.test(n)) return `tone:${hz[1] * (/khz/i.test(n) ? 1000 : 1)}`; const w = String(n || '').toLowerCase().replace(/[^a-z]/g, ''); return LAYERS[w] ? w : NAMES[w] || Object.keys(LAYERS).find((k) => w.length > 3 && (w.includes(k) || k.includes(w))) || Object.entries(NAMES).find(([k]) => w.length > 3 && w.includes(k))?.[1] || ''; };
const SPACE = { open: [0, 0], none: [0, 0], small: [0.6, 0.16], room: [0.9, 0.2], hall: [2.4, 0.34], cave: [3.6, 0.5], vast: [6, 0.6] }, echoes = {};
function echo(kind) { // an invented room, once
  if (echoes[kind]) return echoes[kind]; const len = SPACE[kind][0], n = Math.floor(ac.sampleRate * len), b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const k = 1 - i / n; y += (Math.random() * 2 - 1 - y) * (0.12 + 0.5 * k); d[i] = y * k * k * k * 1.6; } } return (echoes[kind] = b);
}
const SCENE = { hangar: [['hum', 'vent', 'machinery', 'footsteps'], 'vast'], containment: [['hum', 'vent', 'breathing'], 'room'], portal: [['portal', 'hum'], 'hall'], vista: [['wind', 'drone'], 'open'], fleet: [['drone', 'static'], 'open'], signal: [['static', 'electric'], 'open'], scan: [['hum', 'electric'], 'small'], flir: [['jet', 'radio'], 'open'], ship: [['drone', 'singing', 'creak'], 'cave'], room: [['hum', 'vent', 'footsteps'], 'room'], outside: [['wind', 'insects'], 'open'], object: [['hum'], 'small'], alien: [['drone', 'chimes'], 'hall'] };
export function hear(feed) { // what a place sounds like, when nobody has said
  if (!feed?.scene) return [['hum', 'vent'], 'room']; const given = (Array.isArray(feed.sound) ? feed.sound : typeof feed.sound === 'string' ? feed.sound.split(/,/) : []).map(known).filter(Boolean);
  const quiet = (Array.isArray(feed.osd) ? feed.osd : []).some((x) => /\b(tone|audio|hz|speaker|sound)\b/i.test(x) && OFF.test(x)); if (quiet) for (let i = given.length; i--;) if (given[i].startsWith('tone:')) given.splice(i, 1);
  let [list, room] = SCENE[feed.scene] || [['hum', 'vent'], 'room'];
  if (feed.scene === 'build') {
    const s = JSON.stringify(feed.things || []).toLowerCase(), has = (r) => r.test(s), ins = String(feed.inside?.shape || feed.inside || ''), g = String(feed.ground || ''), v = String(feed.from || ''); list = [];
    if (feed.underwater) list.push('underwater', 'whales'); else if (/cockpit/.test(v)) list.push('jet', 'radio'); else if (feed.travel) list.push(ins ? 'train' : 'wind', 'engine'); else if (ins) list.push(...(/cave/.test(ins) ? ['drips', 'drone'] : /ship/.test(ins) ? ['drone', 'breathing'] : ['hum', 'vent'])); else if (g === 'none') list.push('drone', 'static'); else list.push('wind');
    if (/water|ocean/.test(g) && !feed.underwater) list.push('water'); if (/lava/.test(g + s)) list.push('fire'); if (/rain/.test(feed.air)) list.push('rain'); if (has(/portal|stargate|rift/)) list.push('portal'); if (has(/"city|skyline/)) list.push('city'); if (has(/waterfall/)) list.push('waterfall'); if (has(/flock|"ray"|flyer/)) list.push('wings'); if (has(/beast|strider|serpent/)) list.push('calls'); if (has(/crawler|swarm|insect|spider|larva/)) list.push('insects', 'creak'); if (has(/unfolder|lattice/) || /lattice/.test(JSON.stringify(feed.inside || ''))) list.push('chimes', 'singing'); if (has(/plant|flora|fern|mushroom|tree|reed/)) list.push('insects'); if (has(/crystal/)) list.push('singing'); if (has(/"person|"guard|soldier|worker/)) list.push('footsteps'); if (has(/console|screen/)) list.push('electric');
    room = !ins ? 'open' : /cave|ship|dome/.test(ins) ? 'cave' : (feed.inside?.size?.[0] || 6) > 14 ? 'vast' : (feed.inside?.size?.[0] || 6) > 8 ? 'hall' : 'room';
  }
  const e = String(feed.echo || '').toLowerCase(); return [[...new Set([...spoken(feed), ...(given.length ? given : list)])].slice(0, 7), SPACE[e] ? e : room];
}
export function setPlace(feed) {
  wanted = feed; if (!ac) return; const [list, room] = hear(feed), key = `${list}|${room}`; if (bed?.key === key) return; const t = ac.currentTime;
  if (bed) { const o = bed; o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0.0001, t, 0.5); setTimeout(() => { o.off.forEach((f) => { try { f(); } catch { /* already stopped */ } }); o.g.disconnect(); }, 2600); }
  const g = ac.createGain(), off = []; g.gain.value = 0.0001; g.gain.setTargetAtTime(1, t + 0.15, 0.9); g.connect(dry); list.forEach((n) => { try { const own = ac.createGain(); own.gain.value = LEVEL[n] || 1; own.connect(g); if (n.startsWith('tone:')) note(layer(own, off), Math.min(14000, Math.max(1, +n.slice(5)))); else LAYERS[n](layer(own, off)); } catch { /* ignore */ } });
  bed = { key, g, off }; const [len, amt] = SPACE[room]; wet.gain.setTargetAtTime(0.0001, t, 0.15); if (len) setTimeout(() => { if (bed?.key !== key) return; verb.buffer = echo(room); wet.gain.setTargetAtTime(amt, ac.currentTime, 0.4); }, 500);
}
export function motor(on, kind = 'ground') { // the machine the player is steering
  if (!ac || muted) return; if (!motorG) { const g = ac.createGain(), o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(); g.gain.value = 0.0001; o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 700; o.connect(f); o2.connect(f); f.connect(g).connect(dry); o.start(); o2.start(); motorG = { g, o, o2 }; }
  const t = ac.currentTime, b = { ground: 74, fly: 128, swim: 46 }[kind] || 74; motorG.g.gain.setTargetAtTime(on ? 0.022 : 0.0001, t, on ? 0.08 : 0.18); motorG.o.frequency.setTargetAtTime(on ? b : b * 0.6, t, 0.2); motorG.o2.frequency.setTargetAtTime(on ? b * 1.51 : b * 0.8, t, 0.2);
}

/* ---------- effects ---------- */
const SOUNDS = {
  key: () => noise(0, 0.03, 0.05, 1800 + Math.random() * 1600, 2, 'bandpass', 0, master),
  enter: () => { noise(0, 0.06, 0.09, 900, 1.5, 'bandpass', 0, master); tone('sine', 120, 0, 0.07, 0.08, 0, master); },
  tick: () => tone('square', 1900, 0, 0.008, 0.006, 0, master),
  page: () => { noise(0, 0.16, 0.05, 2600, 0.7, 'bandpass', 1300, master); noise(0.1, 0.1, 0.03, 3600, 0.8, 'bandpass', 0, master); },
  message: () => { tone('sine', 740, 0, 0.12, 0.06); tone('sine', 988, 0.09, 0.2, 0.05); },
  feed: () => { noise(0, 0.35, 0.13, 3000, 0.7, 'bandpass', 500); tone('sine', 60, 0.02, 0.4, 0.2); },
  evidence: () => { tone('triangle', 392, 0, 0.25, 0.06); tone('triangle', 587, 0.1, 0.45, 0.05); },
  alarm: () => { for (let i = 0; i < 4; i++) { tone('sawtooth', 330, i * 0.5, 0.24, 0.05); tone('sawtooth', 247, i * 0.5 + 0.25, 0.24, 0.05); } },
  contact: () => [220, 277, 415, 622].forEach((f, i) => tone('sine', f, i * 0.16, 1.6, 0.05, f * 1.01)),
  door: () => { noise(0, 0.9, 0.2, 180, 1, 'lowpass', 60); tone('sine', 55, 0.65, 0.6, 0.3, 32); },
  lock: () => { noise(0, 0.05, 0.16, 1500, 3); noise(0.12, 0.07, 0.2, 700, 2); tone('sine', 90, 0.12, 0.2, 0.2, 60); },
  drop: () => { tone('sine', 150, 0, 2.4, 0.35, 26); noise(0, 1.2, 0.08, 900, 0.6, 'lowpass', 80); },
  pulse: () => { for (let i = 0; i < 3; i++) { tone('sine', 52, i * 0.95, 0.2, 0.35, 38); tone('sine', 48, i * 0.95 + 0.24, 0.22, 0.25, 34); } },
  static: () => noise(0, 0.8, 0.14, 2600, 0.4),
  breath: () => { noise(0, 1.3, 0.07, 500, 1.2, 'bandpass', 1100); noise(1.5, 1.7, 0.08, 900, 1.2, 'bandpass', 320); },
  tone: () => { tone('sine', 40, 0, 3.4, 0.35); tone('sine', 40.7, 0, 3.4, 0.25); },
  portal: () => { tone('sine', 60, 0, 3, 0.3, 240, dry, { attack: 1.4 }); noise(0, 3, 0.16, 200, 1, 'bandpass', 2400, dry, { attack: 1.8 }); tone('sine', 180, 2.8, 1.6, 0.25, 34); },
  weapon: () => { tone('sawtooth', 1900, 0, 0.7, 0.09, 90); noise(0, 0.5, 0.2, 3000, 0.6, 'bandpass', 200); tone('sine', 70, 0.05, 1.6, 0.35, 28); },
  explosion: () => { noise(0, 3.4, 0.5, 700, 0.4, 'lowpass', 40); tone('sine', 62, 0, 2, 0.45, 22); },
  roar: () => { tone('sawtooth', 96, 0, 2.4, 0.2, 48, dry, { lp: 700, attack: 0.3, vib: [27, 22] }); noise(0.1, 2.2, 0.14, 420, 0.9, 'bandpass', 180, dry, { attack: 0.4 }); },
  chitter: () => { for (let i = 0; i < 16; i++) noise(i * 0.045, 0.022, 0.13, rnd(1700, 3300), 9); },
  whisper: () => { for (let i = 0; i < 9; i++) noise(i * 0.17, rnd(0.1, 0.2), 0.06, rnd(1500, 4200), 3, 'bandpass', 0, dry, { pan: rnd(-0.9, 0.9), attack: 0.05 }); },
  bell: () => [1, 2.01, 2.74, 4.1].forEach((m, i) => tone('sine', 233 * m, 0, 5 / (i + 1), 0.12 / (i + 1), 0, dry, { attack: 0.005 })),
  sonar: () => tone('sine', 1180, 0, 2.6, 0.12, 1172, dry, { attack: 0.01 }),
  launch: () => { noise(0, 5, 0.34, 90, 0.5, 'lowpass', 900, dry, { attack: 2.2 }); tone('sine', 34, 0, 5, 0.35, 58, dry, { attack: 2 }); },
  step: () => { for (let i = 0; i < 4; i++) noise(i * 0.55, 0.09, 0.05 + i * 0.045, 280, 1.5, 'bandpass', 150); },
  metal: () => { [310, 487, 733, 1190].forEach((f, i) => tone('triangle', f, 0, 1.5 / (i + 1), 0.07, f * 0.99, dry, { attack: 0.004 })); noise(0, 0.08, 0.2, 1800, 1); },
  radio: () => { noise(0, 0.12, 0.1, 2300, 1); noise(0.9, 0.16, 0.08, 2500, 1); },
};
export function play(name) { if (ac && !muted && SOUNDS[name]) try { SOUNDS[name](); } catch { /* ignore */ } }

// Notes: how the player and some beings speak without words.
export const PADS = [196, 262, 330, 440, 587];
const TIMBRE = { bell: ['sine', 1.4, 2.76], glass: ['sine', 1.1, 3.01], reed: ['sawtooth', 0.5, 0], horn: ['sawtooth', 0.8, 0], voice: ['triangle', 0.7, 2], pulse: ['square', 0.25, 0] };
export function notes(list, kind = 'voice') {
  if (!ac || muted || !Array.isArray(list)) return 0; const [type, ring, over] = TIMBRE[kind] || TIMBRE.voice; let t = 0.05;
  for (const n of list.slice(0, 24)) { const [f, len] = Array.isArray(n) ? [Number(n[0]), Number(n[1])] : [PADS[Number(n) - 1] || Number(n), 0.4]; const l = Math.min(3, Math.max(0.08, len || 0.4)); if (f >= 30 && f <= 6000) { const o = { lp: type === 'sine' ? 0 : f * 4, attack: type === 'sine' ? 0.01 : 0.05, vib: kind === 'voice' ? [5, f * 0.012] : null }; tone(type, f, t, l + ring, type === 'square' ? 0.03 : 0.09, 0, dry, o); if (over) tone('sine', f * over, t, (l + ring) * 0.6, 0.025, 0, dry, o); } t += l; } return t;
}

// What a being sounds like in its own language, a moment before the translation.
const TONGUE = {
  clicks: (r, i) => noise(i * 0.09, 0.025, 0.12, 1100 + r() * 2600, 10), song: (r, i) => { const f = 300 * Math.pow(2, Math.floor(r() * 9) / 6); tone('sine', f, i * 0.24, 0.5, 0.07, f * (0.8 + r() * 0.5), dry, { attack: 0.08, vib: [6, 9] }); }, hum: (r, i) => { const f = 70 + r() * 60; tone('sawtooth', f, i * 0.32, 0.6, 0.09, f * (0.8 + r() * 0.4), dry, { lp: 420, attack: 0.15 }); },
  whisper: (r, i) => noise(i * 0.13, 0.16, 0.08, 1400 + r() * 3400, 4, 'bandpass', 0, dry, { attack: 0.05, pan: r() * 1.6 - 0.8 }), chord: (r, i) => { const f = 160 + Math.floor(r() * 5) * 40; [1, 1.25, 1.5].forEach((m) => tone('triangle', f * m, i * 0.42, 0.9, 0.035, f * m * 1.01, dry, { attack: 0.2 })); }, rattle: (r, i) => { for (let k = 0; k < 5; k++) noise(i * 0.24 + k * 0.026, 0.02, 0.1, 500 + r() * 900, 7); },
  water: (r, i) => { const f = 260 + r() * 420; tone('sine', f, i * 0.13, 0.1, 0.09, f * (1.4 + r())); }, metal: (r, i) => tone('triangle', 240 + Math.floor(r() * 8) * 97, i * 0.2, 0.7, 0.06, 0, dry, { attack: 0.004 }),
};
export function utter(kind, who, text) {
  if (!ac || muted) return 0; let h = 7; for (const c of String(who)) h = (h * 31 + c.charCodeAt(0)) >>> 0; const names = Object.keys(TONGUE), k = TONGUE[kind] ? kind : names[h % names.length], r = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296); const n = Math.min(14, 4 + Math.floor(String(text).length / 14)); for (let i = 0; i < n; i++) try { TONGUE[k](r, i); } catch { /* ignore */ } return Math.min(2.2, n * 0.17);
}
export function speak(line, who = '') {
  if (muted || !ac || !('speechSynthesis' in window)) return; let h = 0; for (const c of String(who)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  try {
    const u = new SpeechSynthesisUtterance(line.replace(/[█\[\]]/g, ' ')); u.rate = 0.84 + (h % 5) * 0.03; u.pitch = 0.25 + (h % 7) * 0.09; u.volume = 0.85; // strange, but every word clear
    const v = speechSynthesis.getVoices(); u.voice = v.find((x) => /^(daniel|google uk english male|microsoft (ryan|george))/i.test(x.name)) || v.find((x) => /^en/i.test(x.lang) && x.default) || v.find((x) => /^en/i.test(x.lang)) || null; speechSynthesis.speak(u);
  } catch { /* no voices here */ }
}
export function silence() { try { speechSynthesis.cancel(); } catch { /* none */ } }
