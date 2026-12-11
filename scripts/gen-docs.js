// Erzeugt docs/SCRIPT_FORMAT.md aus derselben Referenz, die der MCP-Server ausliefert: node scripts/gen-docs.js
import fs from 'node:fs';
import { guideText } from '../src/guide.js';

fs.writeFileSync(new URL('../docs/SCRIPT_FORMAT.md', import.meta.url), `<!-- automatisch erzeugt mit: node scripts/gen-docs.js -->\n\n${guideText().replace(/^## Aufbau\n\{/m, '## Aufbau\n\n```jsonc\n{').replace(/\n## Figur \(cast\)/, '\n```\n\n## Figur (cast)')}`);
console.log('docs/SCRIPT_FORMAT.md geschrieben');
