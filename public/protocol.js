// Incremental parser for the game master's output. Text streams character by
// character; directives (@@...) are held until complete.

const BLOCKS = new Set(['doc', 'figure']);
const VOICES = { '## ': 'head', '!! ': 'alarm', '>> ': 'human', '<< ': 'entity', '~~ ': 'dim' };

// Text that is too long for its place ends after a whole word, with a sign that there was more; never in the middle of one.
export function clip(v, n = 200) {
  const s = String(v ?? ''); if (s.length <= n) return s; const cut = s.slice(0, n - 1), at = cut.search(/\s\S*$/); return `${(at > n * 0.5 ? cut.slice(0, at) : cut).replace(/[\s,;:(\-]+$/, '')}…`;
}
const plain = (s) => s.replace(/\*\*(?!\*)/g, ''); // a terminal has no bold

function balanced(s) {
  let depth = 0, str = false, esc = false;
  for (const c of s) {
    if (esc) { esc = false; continue; }
    if (str) { if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
    if (c === '"') str = true;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') depth--;
  }
  return depth <= 0 && !str;
}

export function looseJSON(s) {
  const t = s.trim();
  if (!t) return {};
  try { return JSON.parse(t); } catch { /* try a repair below */ }
  try { return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1).replace(/,\s*([}\]])/g, '$1')); } catch { return null; }
}

export class Parser {
  constructor(emit) { this.emit = emit; this.buf = ''; this.bol = true; this.block = null; this.pending = null; }

  push(delta) { this.buf += delta.replace(/\r/g, ''); this.run(false); }
  end() {
    this.run(true);
    if (this.pending) { this.directive(this.pending); this.pending = null; }
    if (this.block) { this.closeBlock(); }
    if (!this.bol) { this.emit({ type: 'newline' }); this.bol = true; }
  }

  run(final) {
    for (;;) {
      if (!this.buf) return;
      const nl = this.buf.indexOf('\n');
      if (this.block || this.pending) {
        if (nl < 0 && !final) return;
        const line = nl < 0 ? this.buf : this.buf.slice(0, nl);
        this.buf = nl < 0 ? '' : this.buf.slice(nl + 1);
        if (this.block) {
          if (/^@@end\b/.test(line.trim())) this.closeBlock();
          else this.block.body.push(line);
        } else {
          this.pending += ' ' + line;
          if (balanced(this.pending) || this.pending.length > 20000) { const p = this.pending; this.pending = null; this.directive(p); }
        }
        continue;
      }
      if (this.bol) {
        if (this.buf[0] === '`') { // a code fence means nothing here: drop the marks, keep what is between them
          if (nl < 0 && !final && /^`{1,3}\w*\s*$/.test(this.buf)) return; const m = /^```\w*[ \t]*(\n|$)/.exec(this.buf); if (m) { this.buf = this.buf.slice(m[0].length); continue; }
        }
        if (this.buf[0] === '@') {
          if (nl < 0 && !final) return;
          const line = nl < 0 ? this.buf : this.buf.slice(0, nl);
          this.buf = nl < 0 ? '' : this.buf.slice(nl + 1);
          if (!line.startsWith('@@')) { this.emit({ type: 'line', voice: 'sys' }); this.emit({ type: 'text', text: line }); this.emit({ type: 'newline' }); }
          else if (balanced(line)) this.directive(line);
          else this.pending = line;
          continue;
        }
        if (this.buf.length < 3 && nl < 0 && !final) return;
        const voice = VOICES[this.buf.slice(0, 3)];
        if (voice === 'human' || voice === 'entity') { // a chat message: wait for all of it
          if (nl < 0 && !final) return;
          const line = nl < 0 ? this.buf : this.buf.slice(0, nl);
          this.buf = nl < 0 ? '' : this.buf.slice(nl + 1);
          if (line.slice(3).trim()) this.emit({ type: 'msg', voice, text: plain(line.slice(3).trim()) });
          continue;
        }
        this.emit({ type: 'line', voice: voice || 'sys' });
        if (voice) this.buf = this.buf.slice(3);
        this.bol = false;
        continue;
      }
      let chunk = nl < 0 ? this.buf : this.buf.slice(0, nl);
      this.buf = nl < 0 ? '' : this.buf.slice(nl + 1);
      const held = nl < 0 && !final ? /\*+$/.exec(chunk)?.[0] || '' : ''; if (held) { this.buf = held; chunk = chunk.slice(0, -held.length); } // it may be half of a bold mark
      chunk = plain(chunk); if (chunk) this.emit({ type: 'text', text: chunk });
      if (held) return;
      if (nl >= 0) { this.emit({ type: 'newline' }); this.bol = true; }
    }
  }

  directive(raw) {
    const m = raw.trim().match(/^@@([a-z]+)\s*([\s\S]*)$/i);
    if (!m) return;
    const name = m[1].toLowerCase(), arg = m[2].trim();
    if (BLOCKS.has(name)) { this.block = { name, head: looseJSON(arg) || {}, body: [] }; return; }
    const isJSON = arg.startsWith('{');
    const value = isJSON ? looseJSON(arg) : arg;
    if (value === null) { console.warn('unreadable directive', raw.slice(0, 200)); return; }
    if (name !== 'end') this.emit({ type: 'do', name, value });
  }

  closeBlock() {
    const b = this.block; this.block = null;
    this.emit({ type: 'do', name: b.name, value: { ...b.head, body: b.name === 'doc' ? plain(b.body.join('\n')) : b.body.join('\n') } });
  }
}
