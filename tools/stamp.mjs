// Stamps a content hash onto every local module URL so browsers fetch new code
// without a hard reload, and writes the same hash to version.json. An open page
// compares its own hash with that file and reloads when a newer one is deployed.
// Run before each commit:  node tools/stamp.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const files = readdirSync('src').filter((f) => f.endsWith('.js')).map((f) => 'src/' + f);
const strip = (s) => s.replace(/(\.js)\?v=[0-9a-f]+/g, '$1');
const src = Object.fromEntries(files.map((f) => [f, strip(readFileSync(f, 'utf8'))]));
const html = strip(readFileSync('index.html', 'utf8'));
const v = createHash('sha1').update(html + files.map((f) => src[f]).join('')).digest('hex').slice(0, 8);

for (const f of files) writeFileSync(f, src[f].replace(/(from '\.\/[\w-]+\.js)'/g, `$1?v=${v}'`));
writeFileSync('index.html', html.replace('src="src/main.js"', `src="src/main.js?v=${v}"`));
writeFileSync('version.json', JSON.stringify({ v }) + '\n');
console.log('stamped', v);
