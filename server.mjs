// OMEGA: local server. Serves the page and runs the story through the Claude API.
//   voice   - fast model, streams every reply the player sees
//   planner - stronger model, plans ahead in the background
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { GM_PROMPT, PLANNER_PROMPT, NOTEBOOK_PROMPT, CHRONICLE_PROMPT } from './public/gm-prompt.js';
import { PICTURE_PROMPT } from './public/proof.js';
import { drawTalk } from './public/artist.js';

const PORT = Number(process.env.PORT || 4927);
const VOICE = { model: process.env.OMEGA_VOICE_MODEL || 'claude-sonnet-5-6', effort: process.env.OMEGA_VOICE_EFFORT || 'low' };
const PLANNER = { model: process.env.OMEGA_PLANNER_MODEL || 'claude-opus-5-6', effort: process.env.OMEGA_PLANNER_EFFORT || 'medium' };

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, 'public');
const SAVES = path.join(here, 'sessions');
await fs.mkdir(SAVES, { recursive: true });

let client = null;
try { client = new Anthropic(); } catch { /* reported to the page when a turn is attempted */ }

const validId = (id) => typeof id === 'string' && /^[0-9a-f]{24}$/.test(id);

const common = ({ model, effort }) => ({
  model,
  output_config: { effort },
  // If a safety classifier declines a turn, the API retries it on another model.
  betas: ['server-side-fallback-2026-07-01'],
  fallbacks: 'default',
});

function describe(err) {
  if (!client || err instanceof Anthropic.AuthenticationError || /api ?key|auth(entication|Token)|credential/i.test(err?.message || '')) return { code: 'auth' };
  if (err instanceof Anthropic.RateLimitError) return { code: 'rate_limited' };
  if (err instanceof Anthropic.APIError) return { code: /credit balance/i.test(err.message) ? 'credits' : 'upstream', detail: `${err.status ?? ''} ${err.message}`.trim().slice(0, 300) };
  return { code: 'upstream', detail: String(err?.message || err).slice(0, 300) };
}

async function readBody(req, most = 2_000_000) {
  let size = 0; const parts = [];
  for await (const c of req) { size += c.length; if (size > most) throw new Error('too large'); parts.push(c); }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };

async function turn(req, res) {
  // The page keeps the game and sends what this turn needs: see compose() in public/archive.js.
  const { messages: sent } = await readBody(req);
  if (!Array.isArray(sent) || !sent.length || !sent.every((m) => /^(user|assistant)$/.test(m?.role) && typeof m.content === 'string' && m.content.trim())) return json(res, 400, { code: 'bad_request' });
  if (!client) return json(res, 401, { code: 'auth' });
  // The last stored reply stays the same from turn to turn, so the prompt cache ends there.
  const messages = sent.map(({ role, content }, i) => ({ role, content: i === sent.length - 2 ? [{ type: 'text', text: content, cache_control: { type: 'ephemeral' } }] : content }));
  const line = (o) => { if (!res.writableEnded) res.write(JSON.stringify(o) + '\n'); };
  let stream;
  res.on('close', () => { if (!res.writableEnded) stream?.abort(); });
  try {
    res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    const t0 = Date.now(); let first = 0;
    stream = client.beta.messages.stream({
      ...common(VOICE),
      max_tokens: 16000,
      system: [{ type: 'text', text: GM_PROMPT, cache_control: { type: 'ephemeral', ttl: '1h' } }],
      messages,
    });
    stream.on('text', (d) => { first ||= Date.now() - t0; line({ d }); });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === 'refusal') line({ error: { code: 'refused' } });
    else line({ done: true });
    const u = msg.usage;
    console.log(`voice   ${msg.model}  first text ${first}ms, total ${Date.now() - t0}ms  in ${u.input_tokens} + cached ${u.cache_read_input_tokens ?? 0}, out ${u.output_tokens}`);
  } catch (err) {
    if (!(err instanceof Anthropic.APIUserAbortError)) { const e = describe(err); console.error('voice failed:', e.code, e.detail || ''); line({ error: e }); }
  } finally { res.end(); }
}

async function plan(req, res, who = PLANNER, system = PLANNER_PROMPT, live = false) { // live: the answer goes out as it is written, one JSON line for each piece
  const { brief, images } = await readBody(req);
  if (typeof brief !== 'string' || !brief.trim() || (images && !(Array.isArray(images) && images.length < 3 && images.every((x) => typeof x === 'string')))) return json(res, 400, { code: 'bad_request' });
  if (!client) return json(res, 401, { code: 'auth' });
  const line = (o) => { if (!res.writableEnded) res.write(JSON.stringify(o) + '\n'); };
  try {
    const t0 = Date.now();
    const stream = client.beta.messages.stream({
      ...common(who), max_tokens: 16000, ...(system ? { system } : {}), messages: live ? drawTalk(brief) : [{ role: 'user', content: images?.length ? [...images.map((data) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })), { type: 'text', text: brief }] : brief }],
    });
    if (live) { res.on('close', () => { if (!res.writableEnded) stream.abort(); }); stream.on('text', (d) => { if (!res.headersSent) res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); line({ d }); }); }
    const msg = await stream.finalMessage(), text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    console.log(`planner ${msg.model}  ${Date.now() - t0}ms  in ${msg.usage.input_tokens}, out ${msg.usage.output_tokens}`);
    const no = msg.stop_reason === 'refusal' || !text;
    if (live && res.headersSent) { line(no ? { error: { code: 'refused' } } : { done: true }); return res.end(); }
    if (no) return json(res, 502, { code: 'refused' });
    json(res, 200, { text });
  } catch (err) {
    if (err instanceof Anthropic.APIUserAbortError) return res.end();
    const e = describe(err); if (res.headersSent) { console.error('artist failed:', e.code, e.detail || ''); line({ error: e }); return res.end(); }
    console.error('planner failed:', e.code, e.detail || ''); json(res, 502, e); }
}

/* ---------- saved games: plain files, one folder each ---------- */
// sessions/<id>/game.json       where things stand
// sessions/<id>/turns.jsonl     every turn in full, one per line, only ever added to
// sessions/<id>/transcript.md   the same as readable text, without the hidden parts: grep it, page through it
const folder = (id) => path.join(SAVES, id), parts = ['turns.jsonl', 'transcript.md', 'game.json', 'game.json.new'];
const turnsOf = async (id) => { const t = await fs.readFile(path.join(folder(id), 'turns.jsonl'), 'utf8').catch(() => ''); return t.split('\n').filter(Boolean).map((l) => JSON.parse(l)); };
const queue = new Map(); // one write at a time for each game
async function games(req, res, id) {
  if (!id && req.method === 'GET') {
    const all = await Promise.all((await fs.readdir(SAVES)).filter(validId).map(async (d) => { try { return JSON.parse(await fs.readFile(path.join(folder(d), 'game.json'), 'utf8')).about; } catch { return null; } }));
    return json(res, 200, all.filter(Boolean));
  }
  if (!validId(id)) return json(res, 400, { code: 'bad_request' });
  if (req.method === 'GET') { try { return json(res, 200, { head: JSON.parse(await fs.readFile(path.join(folder(id), 'game.json'), 'utf8')).head, turns: await turnsOf(id) }); } catch { return json(res, 200, { head: null, turns: [] }); } }
  const work = async () => {
    if (req.method === 'DELETE') { for (const p of parts) await fs.rm(path.join(folder(id), p), { force: true }); await fs.rmdir(folder(id)).catch(() => {}); return json(res, 200, {}); }
    if (!body?.head || !body.about || !Array.isArray(body.turns)) return json(res, 400, { code: 'bad_request' });
    const have = (await turnsOf(id)).length; if (body.from > have) return json(res, 409, { have });
    const fresh = body.turns.slice(have - body.from); await fs.mkdir(folder(id), { recursive: true });
    if (fresh.length) { await fs.appendFile(path.join(folder(id), 'turns.jsonl'), fresh.map(({ u, a }) => `${JSON.stringify({ u, a })}\n`).join('')); await fs.appendFile(path.join(folder(id), 'transcript.md'), fresh.map((t) => `${t.text || ''}\n`).join('')); }
    const f = path.join(folder(id), 'game.json'); await fs.writeFile(`${f}.new`, JSON.stringify({ about: body.about, head: body.head })); await fs.rename(`${f}.new`, f); json(res, 200, { ok: true });
  };
  const body = req.method === 'POST' ? await readBody(req, 200_000_000) : null, next = (queue.get(id) || Promise.resolve()).then(work, work); queue.set(id, next.catch(() => {})); return next;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' };

async function file(url, res) {
  const target = path.normalize(path.join(PUBLIC, url === '/' ? 'index.html' : decodeURIComponent(url)));
  if (!target.startsWith(PUBLIC + path.sep)) return json(res, 404, {});
  try {
    const data = await fs.readFile(target);
    res.writeHead(200, { 'content-type': TYPES[path.extname(target)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  } catch { json(res, 404, {}); }
}

// Loopback only, and only for this page: other sites must not be able to spend your credits.
const hosts = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost').pathname;
    if (!hosts.has(req.headers.host)) return json(res, 403, {});
    const mine = /^\/api\/games(?:\/([^/]*))?$/.exec(url);
    const origin = req.headers.origin;
    if (origin && !hosts.has(origin.replace(/^http:\/\//, ''))) return json(res, 403, {});
    if (mine && req.method === 'GET') return await games(req, res, mine[1]);
    if (req.method === 'POST' || req.method === 'DELETE') {
      if (mine && req.method === 'DELETE') return await games(req, res, mine[1]);
      if (!/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 415, {});
      if (mine) return await games(req, res, mine[1]);
      if (url === '/api/turn') return await turn(req, res);
      if (url === '/api/plan') return await plan(req, res);
      if (url === '/api/ask') return await plan(req, res, VOICE, NOTEBOOK_PROMPT);
      if (url === '/api/draw') return await plan(req, res, VOICE, null, true);
      if (url === '/api/look') return await plan(req, res, VOICE, PICTURE_PROMPT);
      if (url === '/api/chapter') return await plan(req, res, VOICE, CHRONICLE_PROMPT);
      return json(res, 404, {});
    }
    await file(url, res);
  } catch (err) { if (!res.headersSent) json(res, 400, { code: 'bad_request' }); else res.end(); }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`OMEGA SYSTEM 9.2.7  ->  http://localhost:${PORT}`);
  console.log(`voice ${VOICE.model} (${VOICE.effort}), planner ${PLANNER.model} (${PLANNER.effort})`);
});
