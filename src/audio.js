// Tonspur: Stimmen + ruhige, prozedural erzeugte Musik + Umgebungsgeräusche + Schritte.
// Keine Meme-Sounds, keine Bass-Drops – alles leise und unaufdringlich.
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mulberry32, hashStr } from '../web/engine/rng.js';

const run = promisify(execFile);
export const SR = 44100;

const MOODS = {
  calm: { bpm: 66, prog: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67]], scale: [60, 62, 64, 67, 69, 72, 74, 76], density: 0.5 },
  warm: { bpm: 80, prog: [[55, 59, 62, 67], [50, 54, 57, 62], [52, 55, 59, 64], [48, 52, 55, 60]], scale: [67, 69, 71, 74, 76, 79, 81], density: 0.6 },
  mysterious: { bpm: 58, prog: [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]], scale: [69, 71, 72, 76, 77, 81], density: 0.3 },
  adventurous: { bpm: 96, prog: [[50, 54, 57, 62], [47, 50, 54, 59], [43, 47, 50, 55], [45, 49, 52, 57]], scale: [62, 64, 66, 69, 71, 74, 76, 78], density: 0.7 },
  sad: { bpm: 56, prog: [[50, 53, 57, 62], [46, 50, 53, 58], [53, 57, 60, 65], [48, 52, 55, 60]], scale: [62, 64, 65, 69, 70, 72, 74], density: 0.4 },
  night: { bpm: 54, prog: [[52, 55, 59, 64], [48, 52, 55, 60], [55, 59, 62, 67], [50, 54, 57, 62]], scale: [64, 67, 69, 71, 74, 76], density: 0.35 },
};

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

function addPiano(L, R, t0, midi, vel, pan, len = 2.6) {
  const f = mtof(midi);
  const i0 = Math.floor(t0 * SR), n = Math.floor(len * SR);
  const harm = [[1, 1, 2.2], [2, 0.42, 3.5], [3, 0.2, 5], [4, 0.1, 7]];
  const gl = vel * Math.cos((pan + 1) * Math.PI / 4), gr = vel * Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < n; i++) {
    const idx = i0 + i;
    if (idx < 0 || idx >= L.length) continue;
    const t = i / SR;
    const att = Math.min(1, t / 0.006);
    let v = 0;
    for (const [h, a, d] of harm) v += Math.sin(2 * Math.PI * f * h * t * (1 + 0.0004 * h)) * a * Math.exp(-t * d);
    v *= att * (1 - Math.max(0, (t - (len - 0.3)) / 0.3));
    L[idx] += v * gl;
    R[idx] += v * gr;
  }
}

function addPad(L, R, t0, t1, midis, amp) {
  const i0 = Math.max(0, Math.floor(t0 * SR)), i1 = Math.min(L.length, Math.floor(t1 * SR));
  const att = 1.6, rel = 1.8;
  for (const m of midis) {
    const f = mtof(m);
    for (let i = i0; i < i1; i++) {
      const t = i / SR - t0;
      const env = Math.min(1, t / att, (t1 - t0 - t) / rel);
      if (env <= 0) continue;
      const v = (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2 * t + 0.3)) * amp * env;
      const w = Math.sin(2 * Math.PI * f * 1.004 * t) * amp * env * 0.6;
      L[i] += v + w * 0.3;
      R[i] += v * 0.7 + w;
    }
  }
}

function reverb(L, R, mix = 0.28) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491];
  const outL = new Float32Array(L.length), outR = new Float32Array(R.length);
  for (const [src, out, off] of [[L, outL, 0], [R, outR, 23]]) {
    for (const d0 of combs) {
      const d = d0 + off;
      const buf = new Float32Array(d);
      let p = 0, lp = 0;
      for (let i = 0; i < src.length; i++) {
        const y = buf[p];
        lp = y * 0.6 + lp * 0.4;
        buf[p] = src[i] + lp * 0.8;
        out[i] += y / combs.length;
        p = (p + 1) % d;
      }
    }
  }
  for (let i = 0; i < L.length; i++) {
    L[i] = L[i] * (1 - mix) + outL[i] * mix * 2.2;
    R[i] = R[i] * (1 - mix) + outR[i] * mix * 2.2;
  }
}

export function generateMusic(mood, seconds, seed) {
  const M = MOODS[mood] || MOODS.calm;
  const n = Math.ceil(seconds * SR);
  const L = new Float32Array(n), R = new Float32Array(n);
  const rnd = mulberry32(seed);
  const beat = 60 / M.bpm;
  const chordLen = beat * 8;
  let mi = Math.floor(M.scale.length / 2);
  for (let c = 0, t = 0; t < seconds; c++, t += chordLen) {
    const chord = M.prog[c % M.prog.length];
    addPad(L, R, t, t + chordLen + 1.2, chord.map((m) => m - 12), 0.016);
    addPad(L, R, t, t + chordLen + 1.0, [chord[0] - 24], 0.03);
    for (let b = 0; b < 8; b++) {
      const bt = t + b * beat;
      if (bt > seconds - 1) break;
      if (rnd() < M.density) {
        mi = Math.max(0, Math.min(M.scale.length - 1, mi + Math.round((rnd() - 0.5) * 3.2)));
        let note = M.scale[mi];
        // auf Zählzeit 1 lieber einen Akkordton
        if (b === 0) note = chord[Math.floor(rnd() * chord.length)] + 12;
        addPiano(L, R, bt + (rnd() - 0.5) * 0.02, note, 0.05 + rnd() * 0.035, (rnd() - 0.5) * 0.6);
        if (rnd() < M.density * 0.3) addPiano(L, R, bt + beat / 2, M.scale[Math.max(0, mi - 1)], 0.035, (rnd() - 0.5) * 0.6);
      }
    }
  }
  reverb(L, R, 0.32);
  return { L, R };
}

function noiseGen(seed) {
  const r = mulberry32(seed);
  let brown = 0;
  return {
    white: () => r() * 2 - 1,
    brown: () => { brown = (brown + (r() * 2 - 1) * 0.02) * 0.998; return brown * 3.5; },
    r,
  };
}

function addAmbience(L, R, kind, t0, t1, seed, time) {
  const i0 = Math.max(0, Math.floor(t0 * SR)), i1 = Math.min(L.length, Math.floor(t1 * SR));
  const N = noiseGen(seed);
  const fade = (i) => Math.min(1, (i - i0) / SR / 1.0, (i1 - i) / SR / 1.0);
  if (kind === 'rain') {
    let lp = 0;
    for (let i = i0; i < i1; i++) {
      lp = lp * 0.6 + N.white() * 0.4;
      const v = lp * 0.05 * fade(i);
      L[i] += v; R[i] += v * (0.8 + 0.2 * Math.sin(i / SR));
    }
    return;
  }
  if (kind === 'cave') {
    let lp = 0;
    for (let i = i0; i < i1; i++) {
      lp = lp * 0.995 + N.brown() * 0.005;
      const v = lp * 0.5 * fade(i);
      L[i] += v; R[i] += v;
    }
    for (let t = t0 + 1 + N.r() * 2; t < t1 - 1; t += 2 + N.r() * 4) {
      const f0 = 1200 + N.r() * 900, pan = N.r() * 2 - 1;
      const s = Math.floor(t * SR);
      for (let k = 0; k < SR * 0.12; k++) {
        const tt = k / SR;
        const v = Math.sin(2 * Math.PI * f0 * tt * (1 - tt * 2.5)) * Math.exp(-tt * 40) * 0.03;
        if (s + k < L.length) { L[s + k] += v * (1 - pan) / 2; R[s + k] += v * (1 + pan) / 2; }
      }
    }
    return;
  }
  if (kind === 'interior') {
    for (let i = i0; i < i1; i++) { const v = N.brown() * 0.006 * fade(i); L[i] += v; R[i] += v; }
    return;
  }
  // draußen: Wind + Vögel (tags) oder Grillen (nachts)
  let lp = 0;
  for (let i = i0; i < i1; i++) {
    lp = lp * 0.97 + N.white() * 0.03;
    const gust = 0.6 + 0.4 * Math.sin(i / SR * 0.31 + seed) * Math.sin(i / SR * 0.17);
    const v = lp * 0.05 * gust * fade(i);
    L[i] += v; R[i] += v * 0.9;
  }
  if (time === 'night') {
    for (let t = t0 + 0.5; t < t1 - 0.5; t += 0.9 + N.r() * 1.4) {
      const s = Math.floor(t * SR), pan = N.r() * 1.6 - 0.8;
      for (let p = 0; p < 3; p++)
        for (let k = 0; k < SR * 0.035; k++) {
          const v = Math.sin(2 * Math.PI * 4600 * k / SR) * Math.sin(Math.PI * k / (SR * 0.035)) * 0.008;
          const idx = s + p * Math.floor(SR * 0.06) + k;
          if (idx < L.length) { L[idx] += v * (1 - pan) / 2; R[idx] += v * (1 + pan) / 2; }
        }
    }
  } else {
    for (let t = t0 + 1 + N.r() * 3; t < t1 - 1; t += 3 + N.r() * 6) {
      const chirps = 2 + Math.floor(N.r() * 3), base = 2600 + N.r() * 1800, pan = N.r() * 1.6 - 0.8;
      for (let c = 0; c < chirps; c++) {
        const s = Math.floor((t + c * 0.13) * SR);
        const len = SR * (0.06 + N.r() * 0.04);
        for (let k = 0; k < len; k++) {
          const tt = k / SR;
          const v = Math.sin(2 * Math.PI * (base + 1400 * tt / (len / SR)) * tt) * Math.sin(Math.PI * k / len) * 0.012;
          if (s + k < L.length) { L[s + k] += v * (1 - pan) / 2; R[s + k] += v * (1 + pan) / 2; }
        }
      }
    }
  }
}

function addStep(L, R, t, amp, seed) {
  const N = noiseGen(seed);
  const s = Math.floor(t * SR), len = Math.floor(SR * 0.07);
  let lp = 0;
  for (let k = 0; k < len; k++) {
    lp = lp * 0.75 + N.white() * 0.25;
    const v = lp * Math.exp(-k / (SR * 0.018)) * amp;
    if (s + k < L.length && s + k >= 0) { L[s + k] += v; R[s + k] += v; }
  }
}

async function readWav(file) {
  const { stdout } = await run('ffmpeg', ['-loglevel', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { encoding: 'buffer', maxBuffer: 1 << 30 });
  return new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length));
}

function writeWav(file, L, R) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}

export async function buildSoundtrack(timeline, script, outFile) {
  const total = timeline.duration;
  const n = Math.ceil(total * SR);
  const VL = new Float32Array(n), VR = new Float32Array(n);
  const voiceAct = new Float32Array(n);
  // Stimmen
  for (const sc of timeline.scenes) {
    for (const sp of sc.speech) {
      if (!sp.file) continue;
      const data = await readWav(sp.file);
      const s0 = Math.floor((sc.start + sp.start) * SR);
      const c = sp.who ? timeline.cast[sp.who] : null;
      // leichte Stereo-Position je Figur, Erzähler mittig
      const pan = c ? ((Object.keys(timeline.cast).indexOf(sp.who) % 3) - 1) * 0.18 : 0;
      const gl = Math.cos((pan + 1) * Math.PI / 4) * 1.41, gr = Math.sin((pan + 1) * Math.PI / 4) * 1.41;
      for (let i = 0; i < data.length && s0 + i < n; i++) {
        VL[s0 + i] += data[i] * gl * 0.9;
        VR[s0 + i] += data[i] * gr * 0.9;
        voiceAct[s0 + i] = 1;
      }
    }
  }
  // Musik je Stimmungsblock
  const ML = new Float32Array(n), MR = new Float32Array(n);
  const defMood = typeof script.music === 'string' ? script.music : script.music?.mood || 'calm';
  const volume = typeof script.music === 'object' && script.music.volume !== undefined ? script.music.volume : 0.6;
  const blocks = [];
  for (const sc of timeline.scenes) {
    const mood = sc.music || defMood;
    const last = blocks[blocks.length - 1];
    if (last && last.mood === mood) last.end = sc.end;
    else blocks.push({ mood, start: sc.start, end: sc.end });
  }
  blocks.forEach((b, k) => {
    if (b.mood === 'none') return;
    const pre = k > 0 ? 1.5 : 0;
    const len = b.end - b.start + pre + 1.5;
    const { L, R } = generateMusic(b.mood, len, hashStr(b.mood + k + (script.title || '')));
    const s0 = Math.floor((b.start - pre) * SR);
    for (let i = 0; i < L.length; i++) {
      const idx = s0 + i;
      if (idx < 0 || idx >= n) continue;
      const t = i / SR;
      const fin = k > 0 ? Math.min(1, t / 3) : Math.min(1, t / 2);
      const fout = k < blocks.length - 1 ? Math.min(1, (len - t) / 3) : 1;
      ML[idx] += L[i] * fin * fout;
      MR[idx] += R[i] * fin * fout;
    }
  });
  // Ambience
  const AL = new Float32Array(n), AR = new Float32Array(n);
  timeline.scenes.forEach((sc, k) => {
    const kind = sc.ambience || (sc.weather === 'rain' ? 'rain' : sc.set === 'cave' ? 'cave' : sc.set === 'interior' ? 'interior' : 'outdoor');
    if (kind !== 'none') addAmbience(AL, AR, kind, sc.start, sc.end, 77 + k, sc.time);
    // Schritte
    for (const a of sc.actions) {
      if (a.do !== 'walk' && a.do !== 'run') continue;
      const dist = Math.hypot(a.to[0] - a.from[0], a.to[1] - a.from[1]);
      const dur = a.end - a.start;
      if (dist < 0.3 || dur <= 0) continue;
      const step = 1.163 / (dist / dur);
      const animal = timeline.cast[a.who]?.type !== 'human';
      for (let t = a.start + step * 0.5; t < a.end; t += step) addStep(AL, AR, sc.start + t, animal ? 0.05 : a.do === 'run' ? 0.11 : 0.08, hashStr(a.who) + Math.floor(t * 100));
    }
  });
  // Mischen mit Ducking (Musik wird leiser, wenn gesprochen wird)
  const L = new Float32Array(n), R = new Float32Array(n);
  let duck = 0;
  const att = 1 - Math.exp(-1 / (SR * 0.08)), rel = 1 - Math.exp(-1 / (SR * 0.6));
  let peak = 0;
  for (let i = 0; i < n; i++) {
    duck += (voiceAct[i] - duck) * (voiceAct[i] > duck ? att : rel);
    const mg = volume * (1 - 0.55 * duck);
    L[i] = VL[i] + ML[i] * mg + AL[i];
    R[i] = VR[i] + MR[i] * mg + AR[i];
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  // Ausblenden am Ende + Normalisieren
  const fadeN = Math.min(n, SR * 1.5);
  for (let i = 0; i < fadeN; i++) { const g = i / fadeN; L[n - 1 - i] *= g; R[n - 1 - i] *= g; }
  const g = peak > 0 ? Math.min(3, 0.89 / peak) : 1;
  for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; }
  writeWav(outFile, L, R);
  return outFile;
}
