// Stamps a content hash onto every local module URL so browsers fetch new code
// without a hard reload, and writes the same hash to version.json next to each
// page. An open game compares its own hash with that file and reloads when a
// newer one is deployed.
//
// Every page is laid out the same way: <dir>/index.html loads <dir>/src/main.js.
// The pages are the collection itself (the site root) and each folder in games/.
// Code shared between pages lives in shared/ and counts towards every hash.
//
// Run from the repo root before each commit:  node tools/stamp.mjs
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const js = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => join(dir, f).replace(/\\/g, '/')) : []);
const strip = (s) => s.replace(/(\.js)\?v=[0-9a-f]+/g, '$1');
const shared = js('shared').map((f) => strip(readFileSync(f, 'utf8'))).join('');

const pages = ['.', ...readdirSync('games').map((g) => 'games/' + g).filter((d) => statSync(d).isDirectory())];

for (const dir of pages) {
  const htmlPath = join(dir, 'index.html');
  if (!existsSync(htmlPath)) continue;
  const files = js(join(dir, 'src'));
  const src = Object.fromEntries(files.map((f) => [f, strip(readFileSync(f, 'utf8'))]));
  const html = strip(readFileSync(htmlPath, 'utf8'));
  const v = createHash('sha1').update(html + files.map((f) => src[f]).join('') + shared).digest('hex').slice(0, 8);

  // relative imports get the hash, except third-party code in vendor/, which never changes under the same name
  for (const f of files) writeFileSync(f, src[f].replace(/(from '\.\.?\/(?![^']*vendor\/)[^']+\.js)'/g, `$1?v=${v}'`));
  writeFileSync(htmlPath, html.replace('src="src/main.js"', `src="src/main.js?v=${v}"`));
  writeFileSync(join(dir, 'version.json'), JSON.stringify({ v }) + '\n');
  console.log('stamped', dir, v);
}
