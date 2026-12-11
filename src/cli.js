#!/usr/bin/env node
// Kommandozeile:
//   node src/cli.js render <skript.json> [--draft] [--name NAME]
//   node src/cli.js preview <skript.json> [--out bild.jpg]   (Kontaktbogen: ein Bild pro Kameraeinstellung)
//   node src/cli.js check <skript.json>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { renderVideo, previewFrames, shotTimes } from './pipeline.js';
import { compile } from './compile.js';
import { closeBrowser } from './renderer.js';
import { CACHE_DIR } from './paths.js';

const [cmd, file, ...rest] = process.argv.slice(2);
const flag = (n) => rest.includes(n);
const opt = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d);

if (!cmd || !file) {
  console.log('Nutzung: node src/cli.js render|preview|check <skript.json> [--draft] [--name NAME] [--tts edge|chatterbox|espeak] [--out DATEI]');
  process.exit(1);
}
const script = JSON.parse(fs.readFileSync(file, 'utf8'));

try {
  if (cmd === 'check') {
    const tl = compile(script);
    console.log(`OK – ${tl.scenes.length} Szenen, ca. ${tl.duration.toFixed(1)} s (geschätzt ohne echte Stimmen)`);
    tl.warnings.forEach((w) => console.log('Hinweis:', w));
  } else if (cmd === 'preview') {
    const shots = shotTimes(compile(script, { quality: 'preview' }));
    const { frames, timeline } = await previewFrames(script, { at: shots.map((s) => s.t) });
    const dir = path.join(CACHE_DIR, 'preview');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    frames.forEach((f, i) => fs.writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}.jpg`), f));
    const out = opt('--out', path.join(path.dirname(file), path.basename(file, '.json') + '-vorschau.jpg'));
    const cols = 6;
    const vertical = timeline.height > timeline.width;
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(dir, '%03d.jpg'), '-vf', `scale=${vertical ? '270:480' : '480:270'},tile=${cols}x${Math.ceil(frames.length / cols)}`, '-frames:v', '1', out]);
    console.log('Kontaktbogen:', out);
  } else if (cmd === 'render') {
    let last = '';
    const res = await renderVideo(script, {
      quality: flag('--draft') ? 'draft' : 'hd',
      name: opt('--name'),
      tts: opt('--tts'),
      onProgress: (p) => {
        const line = `${p.phase} ${Math.round(p.progress * 100)}%${p.eta_s !== undefined ? ` (noch ~${p.eta_s}s)` : ''}`;
        if (line !== last) process.stdout.write('\r' + line.padEnd(40));
        last = line;
      },
    });
    console.log('\n' + JSON.stringify(res, null, 2));
  }
} catch (e) {
  console.error('\nFehler:', e.message);
  process.exitCode = 1;
} finally {
  await closeBrowser();
}
