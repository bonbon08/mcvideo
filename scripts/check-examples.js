// Prüft alle Beispielskripte (schneller Selbsttest ohne Rendern): npm test
import fs from 'node:fs';
import path from 'node:path';
import { compile } from '../src/compile.js';

const dir = new URL('../examples/', import.meta.url).pathname;
let failed = 0;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  try {
    const tl = compile(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
    console.log(`ok   ${f} – ${tl.scenes.length} Szenen, ~${Math.round(tl.duration)} s`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${f} – ${e.message}`);
  }
}
process.exit(failed ? 1 : 0);
