import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CACHE_DIR = path.join(ROOT, 'cache');
export const OUTPUT_DIR = process.env.MCVIDEO_OUTPUT || path.join(ROOT, 'output');

for (const d of [CACHE_DIR, OUTPUT_DIR, path.join(CACHE_DIR, 'tts'), path.join(CACHE_DIR, 'pack')]) fs.mkdirSync(d, { recursive: true });
