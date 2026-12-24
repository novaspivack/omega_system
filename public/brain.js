// Two ways to reach Claude, one interface:
//   local server -> Claude API (server.mjs)
//   hosted page  -> the viewer's own Claude account
import { GM_PROMPT, PLANNER_PROMPT, NOTEBOOK_PROMPT, CHRONICLE_PROMPT } from './gm-prompt.js';
import { PICTURE_PROMPT } from './proof.js';
import { DRAW_PROMPT } from './artist.js';
import { compose } from './archive.js';

// How much of the transcript goes along each turn, in bytes. A page on claude.ai may send
// 256 KiB in one call, rules included. When it is full, old turns move to the archive.
const HOSTED = { room: 246000 - new TextEncoder().encode(GM_PROMPT).length, keep: 0.85 }, LOCAL = { room: 420000, keep: 0.6 };

const fail = (code, detail) => Object.assign(new Error(code), { code, detail });

async function lines(res, onText) { // an answer that arrives piece by piece
  const reader = res.body.getReader(), dec = new TextDecoder(); let buf = '', done = false;
  for (;;) {
    const r = await reader.read(); if (r.done) break; buf += dec.decode(r.value, { stream: true }); let i;
    while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (m.d) onText(m.d); else if (m.error) throw fail(m.error.code, m.error.detail); else if (m.done) done = true; }
  }
  if (!done) throw fail('upstream');
}

function serverBrain() {
  let ctl = null;
  return {
    stop() { ctl?.abort(); },
    async turn(game, content, onText, extra) {
      ctl = new AbortController(); let res;
      try { res = await fetch('/api/turn', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: compose(game, content, LOCAL, extra) }), signal: ctl.signal }); } catch { throw fail('offline'); }
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw fail(e.code || 'upstream', e.detail); }
      await lines(res, onText);
    },
    async ask(brief, onText) {
      let res; try { res = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ brief }) }); } catch { throw fail('offline'); }
      const o = await res.json().catch(() => ({})); if (!res.ok) throw fail(o.code || 'upstream', o.detail); onText(o.text);
    },
    async chapter(brief) {
      const res = await fetch('/api/chapter', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ brief }) });
      if (!res.ok) throw fail('upstream'); return (await res.json()).text;
    },
    async draw(brief, onText, signal) { // onText: everything written so far
      const res = await fetch('/api/draw', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ brief }), signal }); let text = '';
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw fail(e.code || 'upstream', e.detail); } await lines(res, (d) => { text += d; onText?.(text); }); return text;
    },
    async look(brief, shots) {
      const images = await Promise.all((shots || []).map((b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(b); })));
      const res = await fetch('/api/look', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ brief, images }) }); if (!res.ok) throw fail('upstream'); return (await res.json()).text;
    },
    async plan(brief) {
      const res = await fetch('/api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ brief }) });
      if (!res.ok) throw fail('upstream'); return (await res.json()).text;
    },
  };
}

function hostedBrain() {
  let ctl = null, eye = null; const ready = window.claude.use('sample');
  const get = async () => { const s = await ready; if (!s) throw fail('unavailable'); return s; };
  const wrap = (e) => (e?.code ? fail({ session_expired: 'not_granted', sampling_disabled: 'unavailable', not_declared: 'unavailable', capability_disabled: 'unavailable' }[e.code] || e.code) : fail('upstream'));
  return {
    able: () => ready.then(Boolean, () => false), // false for a visitor who came by a shared link: the game answers only in a copy of their own
    stop() { ctl?.abort(); },
    unlook() { eye?.abort(); }, // the player's own turn comes first
    async turn(game, content, onText, extra) {
      const sample = await get(); ctl = new AbortController();
      try {
        const r = await sample([{ role: 'user', content: GM_PROMPT }, ...compose(game, content, HOSTED, extra)], { cache: false, model: 'claude-sonnet-5-6', modelTier: 'default', effort: 'low', signal: ctl.signal, onText: ({ delta }) => onText(delta) });
        if (r.truncated) console.warn('reply was cut short');
      } catch (e) { throw wrap(e); }
    },
    async ask(brief, onText) { const sample = await get(); try { await sample([{ role: 'user', content: `${NOTEBOOK_PROMPT}\n\n${brief}` }], { cache: false, model: 'claude-sonnet-5-6', modelTier: 'default', effort: 'low', onText: ({ delta }) => onText(delta) }); } catch (e) { throw wrap(e); } },
    async chapter(brief) { const sample = await get(); return (await sample([{ role: 'user', content: `${CHRONICLE_PROMPT}\n\n${brief}` }], { cache: false, fast: false, model: 'claude-sonnet-5-6', modelTier: 'default', effort: 'low' })).text; },
    async draw(brief, onText, signal) { const sample = await get(); try { return (await sample([{ role: 'user', content: `${DRAW_PROMPT}\n\n${brief}` }], { cache: false, fast: false, model: 'claude-sonnet-5-6', modelTier: 'default', effort: 'low', signal, onText: ({ text }) => onText?.(text) })).text; } catch (e) { throw wrap(e); } },
    async look(brief, shots) { const sample = await get(), can = shots?.length && (await Promise.resolve(sample.limits?.()).catch(() => null))?.images; eye = new AbortController(); return (await sample([{ role: 'user', content: `${PICTURE_PROMPT}\n\n${brief}` }], { cache: false, fast: false, model: 'claude-sonnet-5-6', modelTier: 'default', effort: 'low', signal: eye.signal, ...(can ? { images: shots } : {}) })).text; },
    async plan(brief) {
      const sample = await get();
      return (await sample([{ role: 'user', content: `${PLANNER_PROMPT}\n\n${brief}` }], { cache: false, fast: false, model: 'claude-opus-5-6', modelTier: 'complex', effort: 'medium' })).text;
    },
  };
}

export const createBrain = () => (window.claude?.use ? hostedBrain() : serverBrain());
