// Gesamter Ablauf: Skript -> Stimmen -> Zeitleiste -> Tonspur -> Bilder -> MP4
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { compile, collectLines } from './compile.js';
import { synthesizeAll } from './tts.js';
import { buildSoundtrack } from './audio.js';
import { openRenderer } from './renderer.js';
import { CACHE_DIR, OUTPUT_DIR } from './paths.js';

function slug(s) {
  return (s || 'video').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'video';
}

// Texturen aus eigenem Resourcepack / Minecraft-Client-Jar (nur lokal, für den eigenen Gebrauch)
export function preparePack(p) {
  if (!p) return null;
  const src = path.resolve(p.replace(/^~/, os.homedir()));
  if (!fs.existsSync(src)) throw new Error(`texture_pack nicht gefunden: ${src}`);
  const h = crypto.createHash('sha1').update(src + fs.statSync(src).mtimeMs).digest('hex').slice(0, 12);
  const dest = path.join(CACHE_DIR, 'pack', h, 'block');
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
    if (fs.statSync(src).isDirectory()) {
      const dir = [path.join(src, 'assets/minecraft/textures/block'), path.join(src, 'textures/block'), src].find((d) => fs.existsSync(d));
      for (const f of fs.readdirSync(dir)) if (f.endsWith('.png')) fs.copyFileSync(path.join(dir, f), path.join(dest, f));
    } else {
      execFileSync('unzip', ['-o', '-j', '-q', src, 'assets/minecraft/textures/block/*', '-d', dest]);
    }
  }
  const n = fs.readdirSync(dest).length;
  if (!n) throw new Error('Im texture_pack wurden keine Block-Texturen gefunden (assets/minecraft/textures/block).');
  return `/pack/${h}`;
}

export async function previewFrames(script, { at = [], quality = 'preview' } = {}) {
  const packUrl = preparePack(script.texture_pack);
  const tl = compile(script, { quality, packUrl });
  const r = await openRenderer(tl);
  try {
    const frames = [];
    for (const t of at) frames.push(await r.frame(Math.min(Math.max(0, t), tl.duration - 0.01), { format: 'jpeg', quality: 0.85 }));
    return { frames, timeline: tl };
  } finally {
    await r.close();
  }
}

// Zeitpunkte: Mitte jeder Kameraeinstellung (für Kontaktbögen)
export function shotTimes(tl) {
  const out = [];
  tl.scenes.forEach((sc, si) => sc.shots.forEach((sh, k) => out.push({ t: sc.start + (sh.start + sh.end) / 2, scene: si + 1, shot: k + 1, type: sh.shot })));
  return out;
}

export async function renderVideo(script, { quality = 'hd', name, onProgress = () => {}, signal, tts: ttsEngine } = {}) {
  const warnings = [];
  const step = (phase, p, extra) => onProgress({ phase, progress: p, ...extra });
  step('stimmen', 0);
  const { lines, cast } = collectLines(script);
  // Vorab prüfen, damit Fehler im Skript sofort auffallen
  compile(script, { quality });
  const fps = script.fps || (quality === 'draft' ? 24 : 30);
  const tts = await synthesizeAll(lines, cast, script, { fps, engine: ttsEngine, onProgress: (p) => step('stimmen', p) });
  warnings.push(...tts.warnings);
  const packUrl = preparePack(script.texture_pack);
  const tl = compile(script, { audio: tts.map, quality, packUrl });
  warnings.push(...tl.warnings);

  const base = `${slug(name || script.title)}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`;
  const outMp4 = path.join(OUTPUT_DIR, base + '.mp4');
  const workDir = path.join(CACHE_DIR, 'work', base);
  fs.mkdirSync(workDir, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT_DIR, base + '.json'), JSON.stringify(script, null, 2));

  step('ton', 0);
  const wav = path.join(workDir, 'audio.wav');
  await buildSoundtrack(tl, script, wav);

  step('bilder', 0);
  const r = await openRenderer(tl);
  const total = Math.ceil(tl.duration * tl.fps);
  const ff = spawn('ffmpeg', [
    '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(tl.fps), '-c:v', 'mjpeg', '-i', '-',
    '-i', wav,
    '-c:v', 'libx264', '-preset', quality === 'draft' ? 'veryfast' : 'medium', '-crf', quality === 'draft' ? '24' : '18',
    '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', outMp4,
  ], { stdio: ['pipe', 'ignore', 'pipe'] });
  let ffErr = '';
  ff.stderr.on('data', (d) => (ffErr += d));
  const ffDone = new Promise((res) => ff.on('close', res));
  const t0 = Date.now();
  try {
    for (let f = 0; f < total; f++) {
      if (signal?.aborted) throw new Error('abgebrochen');
      const buf = await r.frame(f / tl.fps, { quality: quality === 'draft' ? 0.85 : 0.93 });
      if (!ff.stdin.write(buf)) await new Promise((res) => ff.stdin.once('drain', res));
      if (f % 15 === 0) {
        const el = (Date.now() - t0) / 1000;
        step('bilder', f / total, { frame: f, frames: total, eta_s: Math.round((el / Math.max(1, f)) * (total - f)) });
      }
    }
  } finally {
    ff.stdin.end();
    await r.close();
  }
  const code = await ffDone;
  if (code !== 0) throw new Error('ffmpeg-Fehler: ' + ffErr.slice(-800));
  const pageErrors = r.logs.filter((l) => l.startsWith('PAGEERROR'));
  if (pageErrors.length) warnings.push(...pageErrors.slice(0, 5));
  fs.rmSync(workDir, { recursive: true, force: true });
  step('fertig', 1);
  return {
    video: outMp4,
    script: path.join(OUTPUT_DIR, base + '.json'),
    duration_s: Math.round(tl.duration * 10) / 10,
    resolution: `${tl.width}x${tl.height}`,
    fps: tl.fps,
    tts_engine: tts.engine,
    voices: tts.voices,
    warnings,
    render_time_s: Math.round((Date.now() - t0) / 1000),
  };
}
