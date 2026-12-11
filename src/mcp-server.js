#!/usr/bin/env node
// MCP-Server: lässt Claude (oder einen anderen MCP-Client) Blockwelt-Kurzfilme schreiben, prüfen, ansehen und rendern.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { compile } from './compile.js';
import { guideText } from './guide.js';
import { previewFrames, renderVideo, shotTimes } from './pipeline.js';
import { CACHE_DIR, OUTPUT_DIR } from './paths.js';

const server = new McpServer({ name: 'mcvideo', version: '1.0.0' });

const text = (t) => ({ content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 2) }] });
const errorText = (e) => ({ content: [{ type: 'text', text: 'Fehler: ' + (e?.message || String(e)) }], isError: true });

function loadScript(args) {
  if (args.script) return typeof args.script === 'string' ? JSON.parse(args.script) : args.script;
  if (args.script_path) return JSON.parse(fs.readFileSync(path.resolve(args.script_path), 'utf8'));
  throw new Error('Gib "script" (JSON-Objekt) oder "script_path" an.');
}

const scriptArgs = {
  script: z.any().optional().describe('Das Story-Skript als JSON-Objekt (Format: siehe get_guide).'),
  script_path: z.string().optional().describe('Alternativ: Pfad zu einer Skript-JSON-Datei.'),
};

server.registerTool('get_guide', {
  title: 'Anleitung & Skriptformat',
  description: 'Liefert die vollständige Referenz für Story-Skripte (Sets, Figuren, Aktionen, Kameras, Blöcke, Stilregeln). Vor dem ersten Skript immer lesen.',
  inputSchema: {},
}, async () => text(guideText()));

server.registerTool('validate_script', {
  title: 'Skript prüfen',
  description: 'Prüft ein Skript und gibt geschätzte Länge, Szenen und Kameraeinstellungen zurück (ohne zu rendern).',
  inputSchema: scriptArgs,
}, async (args) => {
  try {
    const script = loadScript(args);
    const tl = compile(script, { quality: 'preview' });
    return text({
      ok: true,
      estimated_duration_s: Math.round(tl.duration),
      scenes: tl.scenes.map((s, i) => ({ scene: i + 1, set: s.set, time: s.time, duration_s: +(s.end - s.start).toFixed(1), shots: s.shots.map((sh) => sh.shot + (sh.on ? ` on ${[].concat(sh.on).join('+')}` : '')) })),
      warnings: tl.warnings,
    });
  } catch (e) {
    return errorText(e);
  }
});

server.registerTool('preview', {
  title: 'Vorschau-Bilder',
  description: 'Rendert Standbilder (mit geschätztem Timing, ohne Stimmen). Standard: Kontaktbogen mit einem Bild pro Kameraeinstellung. Mit "at" gezielte Zeitpunkte in Sekunden. Nutze das, um Positionen, Licht und Kamera zu prüfen, bevor du renderst.',
  inputSchema: {
    ...scriptArgs,
    at: z.array(z.number()).optional().describe('Zeitpunkte in Sekunden (statt Kontaktbogen).'),
    scene: z.number().optional().describe('Nur diese Szene (1-basiert) im Kontaktbogen.'),
  },
}, async (args) => {
  try {
    const script = loadScript(args);
    const tl0 = compile(script, { quality: 'preview' });
    let marks = args.at?.length ? args.at.map((t) => ({ t })) : shotTimes(tl0);
    if (args.scene && !args.at?.length) marks = marks.filter((m) => m.scene === args.scene);
    marks = marks.slice(0, 36);
    const { frames, timeline } = await previewFrames(script, { at: marks.map((m) => m.t) });
    const dir = path.join(CACHE_DIR, 'preview-mcp');
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    frames.forEach((f, i) => fs.writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}.jpg`), f));
    const vertical = timeline.height > timeline.width;
    const cols = Math.min(vertical ? 6 : 4, frames.length);
    const sheet = path.join(dir, 'sheet.jpg');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', path.join(dir, '%03d.jpg'), '-vf', `scale=${vertical ? '256:456' : '400:226'},tile=${cols}x${Math.ceil(frames.length / cols)}:padding=4`, '-frames:v', '1', '-q:v', '4', sheet]);
    const legend = marks.map((m, i) => `${i + 1}: ${m.t.toFixed(1)}s${m.scene ? ` – Szene ${m.scene}, Einstellung ${m.shot} (${m.type})` : ''}`).join('\n');
    return {
      content: [
        { type: 'image', data: fs.readFileSync(sheet).toString('base64'), mimeType: 'image/jpeg' },
        { type: 'text', text: `Bilder von links nach rechts, oben nach unten:\n${legend}\nGeschätzte Gesamtlänge: ${tl0.duration.toFixed(1)} s` },
      ],
    };
  } catch (e) {
    return errorText(e);
  }
});

const jobs = new Map();
let jobCounter = 0;
let queue = Promise.resolve();

server.registerTool('render_video', {
  title: 'Video rendern',
  description: 'Rendert das fertige MP4 (Stimmen, Musik, Untertitel). Läuft im Hintergrund – gibt eine job_id zurück; Fortschritt mit render_status abfragen. quality "draft" = 540x960/24fps (schnell), "hd" = 1080x1920/30fps.',
  inputSchema: {
    ...scriptArgs,
    quality: z.enum(['draft', 'hd']).optional().describe('Standard: hd'),
    name: z.string().optional().describe('Dateiname (ohne Endung). Standard: aus dem Titel.'),
    tts: z.enum(['edge', 'chatterbox', 'espeak']).optional().describe('Stimm-Engine. edge (Standard, schnell, online), chatterbox (lokal, ausdrucksstärker mit Emotionen, ca. 10x langsamer als Echtzeit auf CPU), espeak (offline-Notlösung).'),
    wait_seconds: z.number().optional().describe('So lange auf das Ergebnis warten (max. 600). Standard 0.'),
  },
}, async (args) => {
  try {
    const script = loadScript(args);
    compile(script, { quality: 'preview' });
    const id = `job${++jobCounter}`;
    const job = { id, status: 'wartet', phase: 'wartet', progress: 0, started: Date.now() };
    jobs.set(id, job);
    // Renderjobs nacheinander abarbeiten
    queue = queue.then(async () => {
      job.status = 'läuft';
      try {
        job.result = await renderVideo(script, {
          quality: args.quality || 'hd',
          name: args.name,
          tts: args.tts,
          onProgress: (p) => Object.assign(job, { phase: p.phase, progress: Math.round(p.progress * 100), eta_s: p.eta_s }),
        });
        job.status = 'fertig';
      } catch (e) {
        job.status = 'fehler';
        job.error = e.message;
      }
    });
    const wait = Math.min(600, args.wait_seconds || 0);
    const until = Date.now() + wait * 1000;
    while (Date.now() < until && (job.status === 'läuft' || job.status === 'wartet')) await new Promise((r) => setTimeout(r, 500));
    return text(jobInfo(job));
  } catch (e) {
    return errorText(e);
  }
});

function jobInfo(job) {
  const { id, status, phase, progress, eta_s, result, error } = job;
  return { job_id: id, status, phase, progress_percent: progress, eta_s, elapsed_s: Math.round((Date.now() - job.started) / 1000), result, error };
}

server.registerTool('render_status', {
  title: 'Renderstatus',
  description: 'Zeigt Fortschritt und Ergebnis eines Renderjobs. Ohne job_id: alle Jobs dieser Sitzung.',
  inputSchema: {
    job_id: z.string().optional(),
    wait_seconds: z.number().optional().describe('Bis zu so vielen Sekunden auf Fertigstellung warten (max. 600).'),
  },
}, async ({ job_id, wait_seconds }) => {
  if (!job_id) return text([...jobs.values()].map(jobInfo));
  const job = jobs.get(job_id);
  if (!job) return errorText(new Error('Unbekannte job_id'));
  const until = Date.now() + Math.min(600, wait_seconds || 0) * 1000;
  while (Date.now() < until && (job.status === 'läuft' || job.status === 'wartet')) await new Promise((r) => setTimeout(r, 500));
  return text(jobInfo(job));
});

server.registerTool('list_videos', {
  title: 'Fertige Videos',
  description: 'Listet die gerenderten Videos im Ausgabeordner (neueste zuerst).',
  inputSchema: {},
}, async () => {
  const files = fs.readdirSync(OUTPUT_DIR).filter((f) => f.endsWith('.mp4'))
    .map((f) => ({ file: path.join(OUTPUT_DIR, f), size_mb: +(fs.statSync(path.join(OUTPUT_DIR, f)).size / 1e6).toFixed(1), modified: fs.statSync(path.join(OUTPUT_DIR, f)).mtime.toISOString() }))
    .sort((a, b) => b.modified.localeCompare(a.modified));
  return text({ output_dir: OUTPUT_DIR, videos: files });
});

await server.connect(new StdioServerTransport());
