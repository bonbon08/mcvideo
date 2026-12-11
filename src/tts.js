// Sprachausgabe: edge-tts (natürliche Neural-Stimmen, braucht Internet) mit espeak-ng als Offline-Notlösung.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { ROOT, CACHE_DIR } from './paths.js';

const run = promisify(execFile);
const EDGE = process.env.MCVIDEO_EDGE_TTS || path.join(ROOT, '.venv', 'bin', 'edge-tts');
const CB_PY = process.env.MCVIDEO_CHATTERBOX_PY || path.join(ROOT, '.venv-cb', 'bin', 'python');
const CB_WORKER = path.join(ROOT, 'src', 'chatterbox_worker.py');

// Wie ausdrucksstark Chatterbox spricht, je nach Emotion des Satzes
const EXAGGERATION = { neutral: 0.5, happy: 0.62, sad: 0.45, surprised: 0.75, angry: 0.75, worried: 0.55, thinking: 0.42, sleepy: 0.32 };
const REF_TEXT = {
  de: 'Guten Morgen. Ich erzähle dir heute eine kleine Geschichte, und ich hoffe, sie gefällt dir. Hör einfach gut zu.',
  en: 'Good morning. Today I would like to tell you a little story, and I hope you will enjoy it. Just listen closely.',
};

export const VOICES = {
  de: {
    narrator: 'de-DE-FlorianMultilingualNeural',
    m: ['de-DE-ConradNeural', 'de-DE-KillianNeural', 'de-AT-JonasNeural', 'de-CH-JanNeural'],
    f: ['de-DE-KatjaNeural', 'de-DE-AmalaNeural', 'de-DE-SeraphinaMultilingualNeural', 'de-AT-IngridNeural', 'de-CH-LeniNeural'],
  },
  en: {
    narrator: 'en-US-BrianMultilingualNeural',
    m: ['en-US-AndrewNeural', 'en-US-GuyNeural', 'en-GB-RyanNeural', 'en-US-ChristopherNeural'],
    f: ['en-US-EmmaNeural', 'en-US-JennyNeural', 'en-GB-SoniaNeural', 'en-US-AriaNeural'],
  },
};

// Weist jeder Figur eine Stimme zu (feste Zuordnung, damit Figuren über Szenen gleich klingen)
export function assignVoices(cast, script) {
  const lang = VOICES[script.language] ? script.language : 'de';
  const pools = { m: [...VOICES[lang].m], f: [...VOICES[lang].f] };
  const used = new Set();
  const out = {};
  let reuse = 0;
  for (const [id, c] of Object.entries(cast)) {
    if (c.type !== 'human') continue;
    if (c.voice) { out[id] = c.voice; used.add(c.voice); continue; }
    const g = c.gender === 'f' || c.gender === 'w' ? 'f' : c.gender === 'm' ? 'm' : Object.keys(out).length % 2 ? 'f' : 'm';
    let v = pools[g].find((x) => !used.has(x));
    if (!v) {
      // Stimmen sind aufgebraucht: wiederverwenden, aber mit deutlich anderer Tonhöhe
      v = pools[g][reuse % pools[g].length];
      if (!c.pitch) c.pitch = ['-14Hz', '+12Hz', '-24Hz', '+22Hz'][Math.floor(reuse / pools[g].length) % 4];
      reuse++;
    }
    used.add(v);
    out[id] = v;
  }
  out.__narrator = script.narrator?.voice || VOICES[lang].narrator;
  return out;
}

function hash(...parts) {
  return crypto.createHash('sha1').update(parts.join('\u0000')).digest('hex').slice(0, 16);
}

async function toWav(src, dst) {
  await run('ffmpeg', ['-loglevel', 'error', '-y', '-i', src, '-ac', '1', '-ar', '44100', '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse', dst]);
}

async function edgeTTS(text, voice, { rate, pitch }, out) {
  const tmp = out.replace(/\.wav$/, '.mp3');
  const args = ['--voice', voice, `--rate=${rate || '+0%'}`, `--pitch=${pitch || '+0Hz'}`, '--text', text, '--write-media', tmp];
  await run(EDGE, args, { timeout: 60000 });
  await toWav(tmp, out);
  fs.rmSync(tmp, { force: true });
}

async function espeakTTS(text, voiceIdx, lang, { rate, pitch }, out) {
  const variants = ['m3', 'f2', 'm1', 'f4', 'm7', 'f1'];
  const v = voiceIdx < 0 ? `${lang}+m2` : `${lang}+${variants[voiceIdx % variants.length]}`;
  const speed = 150 + (parseInt(rate) || 0);
  const tmp = out.replace(/\.wav$/, '.raw.wav');
  await run('espeak-ng', ['-v', v, '-s', String(speed), '-p', String(50 + (parseInt(pitch) || 0) / 2), '-w', tmp, text]);
  await toWav(tmp, out);
  fs.rmSync(tmp, { force: true });
}

async function probeDuration(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  return parseFloat(stdout.trim());
}

// Lautstärke-Hüllkurve für Lippenbewegung (Werte 0..1 pro Videobild)
export async function envelope(file, fps) {
  const { stdout } = await run('ffmpeg', ['-loglevel', 'error', '-i', file, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { encoding: 'buffer', maxBuffer: 1 << 28 });
  const samples = new Int16Array(stdout.buffer, stdout.byteOffset, stdout.length >> 1);
  const per = Math.round(8000 / fps);
  const rms = [];
  for (let i = 0; i < samples.length; i += per) {
    let s = 0;
    const end = Math.min(samples.length, i + per);
    for (let j = i; j < end; j++) s += samples[j] * samples[j];
    rms.push(Math.sqrt(s / Math.max(1, end - i)));
  }
  const sorted = [...rms].sort((a, b) => a - b);
  const ref = sorted[Math.floor(sorted.length * 0.95)] || 1;
  return rms.map((v) => Math.min(1, v / ref));
}

/**
 * Erzeugt alle Sprachzeilen. lines: [{key, who, text}]
 * Rückgabe: Map key -> {file, duration, env, envFps}
 */
// Chatterbox: klont pro Figur die zugewiesene edge-Stimme (Referenzclip) und spricht mit Emotion.
async function chatterboxPass(lines, cast, script, voices, lang, onProgress) {
  if (!fs.existsSync(CB_PY)) throw new Error('Chatterbox nicht installiert (.venv-cb fehlt, siehe README).');
  const out = new Map();
  const jobs = [];
  for (const line of lines) {
    const c = line.who ? cast[line.who] : null;
    const voice = line.who ? voices[line.who] : voices.__narrator;
    if (!voice) continue;
    const opts = { rate: c?.rate, pitch: c?.pitch };
    const ref = path.join(CACHE_DIR, 'tts', `ref-${hash(voice, opts.rate, opts.pitch, lang)}.wav`);
    if (!fs.existsSync(ref)) await edgeTTS(REF_TEXT[lang] || REF_TEXT.de, voice, opts, ref);
    const ex = line.who ? EXAGGERATION[line.emotion] ?? 0.5 : 0.4;
    const file = path.join(CACHE_DIR, 'tts', `cb-${hash(voice, opts.rate, opts.pitch, ex, line.text)}.wav`);
    out.set(line.key, file);
    if (!fs.existsSync(file)) jobs.push({ text: line.text, lang, ref, exaggeration: ex, cfg: 0.5, out: file.replace(/\.wav$/, '.raw.wav'), final: file });
  }
  if (jobs.length) {
    await new Promise((resolve, reject) => {
      const p = spawn(CB_PY, [CB_WORKER], { stdio: ['pipe', 'pipe', 'pipe'] });
      let err = '', done = 0;
      p.stdout.on('data', (d) => {
        done += String(d).split('\n').filter((l) => l.startsWith('done ')).length;
        onProgress?.(done / jobs.length);
      });
      p.stderr.on('data', (d) => (err = (err + d).slice(-2000)));
      p.on('close', (code) => (code === 0 ? resolve() : reject(new Error('Chatterbox-Fehler: ' + err.slice(-400)))));
      p.stdin.end(JSON.stringify(jobs));
    });
    for (const j of jobs) {
      await toWav(j.out, j.final);
      fs.rmSync(j.out, { force: true });
    }
  }
  return out;
}

/**
 * Erzeugt alle Sprachzeilen. lines: [{key, who, text, emotion}]
 * engine: "edge" (Standard), "chatterbox" (ausdrucksstärker, lokal, langsam) oder "espeak" (offline, robotisch)
 * Rückgabe: Map key -> {file, duration, env, envFps}
 */
export async function synthesizeAll(lines, cast, script, { fps, onProgress, engine } = {}) {
  const voices = assignVoices(cast, script);
  const lang = VOICES[script.language] ? script.language : 'de';
  const preferred = engine || script.tts || process.env.MCVIDEO_TTS || 'edge';
  const map = new Map();
  const warnings = [];
  let edgeBroken = preferred === 'espeak' || !fs.existsSync(EDGE);
  if (preferred !== 'espeak' && !fs.existsSync(EDGE)) warnings.push('edge-tts nicht installiert – nutze espeak-ng (robotisch). Siehe README.');
  let cbFiles = new Map();
  if (preferred === 'chatterbox' && !edgeBroken) {
    try {
      cbFiles = await chatterboxPass(lines, cast, script, voices, lang, (p) => onProgress?.(p * 0.9));
    } catch (e) {
      warnings.push('Chatterbox nicht verfügbar, nutze edge-tts: ' + String(e.message).slice(0, 300));
    }
  }
  const ids = Object.keys(cast);
  let i = 0;
  const used = new Set();
  for (const line of lines) {
    const c = line.who ? cast[line.who] : null;
    const voice = line.who ? voices[line.who] : voices.__narrator;
    const opts = { rate: c?.rate || (line.who ? undefined : script.narrator?.rate || '-5%'), pitch: c?.pitch || (line.who ? undefined : script.narrator?.pitch) };
    if (c && !voice) { warnings.push(`${line.who} (${c.type}) hat keine Stimme – Zeile wird stumm gezeigt.`); }
    let file = cbFiles.get(line.key) && fs.existsSync(cbFiles.get(line.key)) ? cbFiles.get(line.key) : null;
    if (!file && !edgeBroken && voice) {
      file = path.join(CACHE_DIR, 'tts', `edge-${hash(voice, opts.rate, opts.pitch, line.text)}.wav`);
      if (!fs.existsSync(file)) {
        try {
          await edgeTTS(line.text, voice, opts, file);
        } catch (e) {
          edgeBroken = true;
          warnings.push('edge-tts fehlgeschlagen (Internet?), wechsle zu espeak-ng: ' + String(e.message).slice(0, 200));
          file = null;
        }
      }
    }
    if (!file) {
      const idx = line.who ? ids.indexOf(line.who) : -1;
      file = path.join(CACHE_DIR, 'tts', `espeak-${hash(lang, idx, opts.rate, opts.pitch, line.text)}.wav`);
      if (!fs.existsSync(file)) await espeakTTS(line.text, idx, lang, opts, file);
    }
    used.add(path.basename(file).split('-')[0].replace('cb', 'chatterbox'));
    const duration = await probeDuration(file);
    map.set(line.key, { file, duration, env: await envelope(file, fps), envFps: fps });
    onProgress?.(0.9 + (0.1 * ++i) / lines.length);
  }
  return { map, warnings, engine: [...used].join('+') || 'keine Sprache', voices: used.has('espeak') && used.size === 1 ? {} : voices };
}
