// Sets the game's version number everywhere it appears, and starts its entry in CHANGELOG.md.
//   node tools/version.mjs 1.1.0
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), next = process.argv[2] || '';
if (!/^\d+\.\d+\.\d+$/.test(next)) { console.error('Give the new version, for example: node tools/version.mjs 1.1.0'); process.exit(1); }
const file = (f) => path.join(root, f), old = JSON.parse(await readFile(file('package.json'), 'utf8')).version;
const swap = async (f, a, b, most = Infinity) => { const t = await readFile(file(f), 'utf8'), n = t.split(a).length - 1; if (!n) throw new Error(`${f}: "${a}" not found`); let k = 0; await writeFile(file(f), t.replaceAll(a, (m) => (k++ < most ? b : m))); };
await swap('package.json', `"version": "${old}"`, `"version": "${next}"`, 1);
await swap('package-lock.json', `"version": "${old}"`, `"version": "${next}"`, 2); // the project itself, never a dependency
await swap('public/index.html', `Game version ${old}`, `Game version ${next}`);
{ const t = await readFile(file('public/index.html'), 'utf8'), d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; await writeFile(file('public/index.html'), t.replace(/data-date="[\d-]+"/g, `data-date="${day}"`)); } // when this version was made
await swap('README.md', `**Version ${old}**`, `**Version ${next}**`);
const log = await readFile(file('CHANGELOG.md'), 'utf8'); if (!log.includes(`\n## ${next}\n`)) await writeFile(file('CHANGELOG.md'), log.replace(/\n## /, `\n## ${next}\n\n- (say what changed)\n\n## `));
console.log(`${old} -> ${next}. Now write its entry in CHANGELOG.md.`);
