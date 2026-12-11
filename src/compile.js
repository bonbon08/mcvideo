// Wandelt ein Story-Skript (JSON) in eine exakte Zeitleiste für den Renderer um.
import { PRESETS, ANIMALS, ITEMS, EMOTIONS } from '../web/engine/characters.js';
import { SET_NAMES } from '../web/engine/world.js';
import { STRUCTURES } from '../web/engine/structures.js';
import { BLOCK_NAMES } from '../web/engine/textures.js';

export const FORMATS = {
  vertical: [1080, 1920],
  horizontal: [1920, 1080],
  square: [1080, 1080],
};
export const SHOTS = ['establishing', 'aerial', 'wide', 'two_shot', 'medium', 'closeup', 'over_shoulder', 'follow', 'tracking', 'front_tracking', 'pov', 'low_angle', 'orbit', 'crane', 'dolly_in', 'custom'];
export const GESTURES = {
  wave: 1.8, point: 1.6, nod: 1.0, shake: 1.1, jump: 0.7, celebrate: 1.8, swing: 1.6, mine: 2.0, chop: 2.0, think: 2.2,
  shrug: 1.3, bow: 1.4, clap: 1.6, eat: 1.8, dance: 3.0, look_around: 2.4, look_down: 1.6, look_up: 1.6, hug: 1.8,
  cry: 2.0, give: 1.4, offer: 1.4, place: 1.6,
};
export const ACTIONS = ['walk', 'run', 'turn', 'face', 'sit', 'stand', 'lie', 'sleep', 'emote', 'hold', 'appear', 'disappear', 'look_at', 'teleport', 'build', ...Object.keys(GESTURES)];
export const TIMES = ['day', 'morning', 'sunset', 'evening', 'night', 'noon'];
export const WEATHER = ['clear', 'rain', 'snow'];
export const MOODS = ['calm', 'warm', 'mysterious', 'adventurous', 'sad', 'night', 'none'];

const NAME_COLORS = ['#ffd75e', '#8fd3ff', '#ff9e9e', '#a8f0a0', '#e0b0ff', '#ffc38a', '#9ef0e8'];

const deg = (d) => (d * Math.PI) / 180;

export class ScriptError extends Error {}

function fail(msg) {
  throw new ScriptError(msg);
}

export function normalizeCast(script) {
  const cast = {};
  let i = 0;
  for (const [id, c0] of Object.entries(script.cast || {})) {
    const c = typeof c0 === 'string' ? { preset: c0 } : { ...c0 };
    const type = c.type || (ANIMALS.includes(c.preset) ? c.preset : 'human');
    if (type !== 'human' && !ANIMALS.includes(type)) fail(`Figur "${id}": unbekannter type "${type}". Erlaubt: human, ${ANIMALS.join(', ')}`);
    if (type === 'human' && c.preset && !PRESETS[c.preset]) fail(`Figur "${id}": unbekanntes preset "${c.preset}". Erlaubt: ${Object.keys(PRESETS).join(', ')}`);
    cast[id] = {
      id,
      type,
      name: c.name || id.charAt(0).toUpperCase() + id.slice(1),
      preset: c.preset || (type === 'human' ? Object.keys(PRESETS)[i % Object.keys(PRESETS).length] : undefined),
      look: c.look || {},
      voice: c.voice,
      gender: c.gender,
      pitch: c.pitch,
      rate: c.rate,
      color: c.color || NAME_COLORS[i % NAME_COLORS.length],
    };
    i++;
  }
  return cast;
}

function resolvePoint(target, pos, cast) {
  if (Array.isArray(target)) return [target[0], target[1]];
  if (typeof target === 'string') {
    if (!pos[target]) fail(`Ziel "${target}" ist in dieser Szene nicht vorhanden.`);
    return [pos[target].x, pos[target].z];
  }
  return null;
}

function yawTo(from, to) {
  return Math.atan2(to[0] - from[0], to[1] - from[1]);
}

function estimateSpeech(text, rate = 0) {
  const words = text.trim().split(/\s+/).length;
  const punct = (text.match(/[.,!?;:…]/g) || []).length;
  return Math.max(0.9, (words * 0.37 + punct * 0.12) / (1 + rate / 100));
}

function fakeEnvelope(dur, fps) {
  const n = Math.ceil(dur * fps);
  const env = [];
  for (let i = 0; i < n; i++) {
    const t = i / fps;
    env.push(Math.max(0, Math.sin(t * 13) * 0.5 + Math.sin(t * 7.3) * 0.35 + 0.25) * (t < dur - 0.15 ? 1 : 0));
  }
  return env;
}

export function splitCaption(text) {
  const raw = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+/);
  // kurze Sätze zusammenfassen, damit nichts nur kurz aufblitzt
  const parts = [];
  for (const r of raw) {
    if (parts.length && (parts[parts.length - 1].length < 28 || r.length < 18) && parts[parts.length - 1].length + r.length < 80) parts[parts.length - 1] += ' ' + r;
    else parts.push(r);
  }
  const out = [];
  for (const p of parts) {
    if (p.length <= 84) { out.push(p); continue; }
    // lange Sätze an Kommas oder in der Mitte teilen
    let rest = p;
    while (rest.length > 84) {
      let cut = rest.lastIndexOf(', ', 84);
      if (cut < 30) cut = rest.lastIndexOf(' ', 70);
      if (cut < 20) cut = 70;
      out.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

// Liefert alle Sprachzeilen eines Skripts (für TTS vorab)
export function collectLines(script) {
  const cast = normalizeCast(script);
  const lines = [];
  (script.scenes || []).forEach((sc, si) => {
    (sc.beats || []).forEach((b, bi) => {
      if (b.say !== undefined) {
        if (!cast[b.say]) fail(`Szene ${si + 1}, Beat ${bi + 1}: "say": "${b.say}" ist keine Figur im cast.`);
        if (!b.text) fail(`Szene ${si + 1}, Beat ${bi + 1}: "say" braucht "text".`);
        lines.push({ key: `${si}:${bi}`, who: b.say, text: b.text, emotion: b.emotion });
      } else if (b.narrate) lines.push({ key: `${si}:${bi}`, who: null, text: b.narrate });
    });
  });
  return { lines, cast };
}

/**
 * script: Story-Skript
 * audio: Map key -> {duration, env} (echte TTS) oder null für Schätzung (Vorschau)
 */
export function compile(script, { audio = null, quality = 'hd', packUrl = null } = {}) {
  if (!script || typeof script !== 'object') fail('Skript muss ein JSON-Objekt sein.');
  if (!Array.isArray(script.scenes) || !script.scenes.length) fail('Skript braucht mindestens eine Szene in "scenes".');
  const fmt = FORMATS[script.format || 'vertical'];
  if (!fmt) fail(`Unbekanntes format "${script.format}". Erlaubt: ${Object.keys(FORMATS).join(', ')}`);
  const scale = quality === 'draft' ? 0.5 : quality === 'preview' ? 0.5 : 1;
  const width = Math.round((fmt[0] * scale) / 2) * 2, height = Math.round((fmt[1] * scale) / 2) * 2;
  const fps = script.fps || (quality === 'draft' ? 24 : 30);
  const cast = normalizeCast(script);
  const warnings = [];

  const titleCard = script.title && script.title_card !== false ? { text: script.title, sub: script.subtitle || '', duration: 4.6 } : null;

  let globalT = 0;
  const scenes = [];
  script.scenes.forEach((sc0, si) => {
    const where = `Szene ${si + 1}`;
    const set = sc0.set || 'plains';
    if (!SET_NAMES.includes(set)) fail(`${where}: unbekanntes set "${set}". Erlaubt: ${SET_NAMES.join(', ')}`);
    if (sc0.time && !TIMES.includes(sc0.time)) fail(`${where}: unbekannte time "${sc0.time}". Erlaubt: ${TIMES.join(', ')}`);
    for (const b of sc0.build || []) {
      if (b.structure && !STRUCTURES[b.structure]) fail(`${where}: unbekannte structure "${b.structure}". Erlaubt: ${Object.keys(STRUCTURES).join(', ')}`);
      if (b.block && !BLOCK_NAMES.includes(b.block) && b.block !== 'air') fail(`${where}: unbekannter block "${b.block}".`);
      if (!b.at && !b.fill && !b.pos) fail(`${where}: build-Eintrag braucht "at": [x, z] (oder "fill"/"pos").`);
    }
    // Startpositionen
    const pos = {};
    const actorsInit = {};
    const ids = Object.keys(sc0.actors || {});
    for (const id of ids) {
      if (!cast[id]) fail(`${where}: Darsteller "${id}" steht nicht im cast.`);
      const a = sc0.actors[id] || {};
      const at = a.at || [0, 0];
      pos[id] = { x: at[0], z: at[1], yaw: 0 };
    }
    for (const id of ids) {
      const a = sc0.actors[id] || {};
      let yaw = 0;
      if (typeof a.facing === 'number') yaw = deg(a.facing);
      else if (a.facing !== undefined) yaw = yawTo([pos[id].x, pos[id].z], resolvePoint(a.facing, pos, cast));
      else {
        const others = ids.filter((o) => o !== id && cast[o].type === 'human');
        if (others.length) {
          const cx = others.reduce((s, o) => s + pos[o].x, 0) / others.length;
          const cz = others.reduce((s, o) => s + pos[o].z, 0) / others.length;
          yaw = yawTo([pos[id].x, pos[id].z], [cx, cz]);
        }
      }
      pos[id].yaw = yaw;
      actorsInit[id] = {
        x: pos[id].x, z: pos[id].z, yaw,
        visible: a.visible !== false && !a.hidden,
        pose: a.pose || 'stand',
        emotion: a.emotion || 'neutral',
        item: a.item || null,
      };
      if (a.item && !ITEMS.includes(a.item)) fail(`${where}: unbekanntes item "${a.item}". Erlaubt: ${ITEMS.join(', ')}`);
    }

    const actions = [], speech = [], shots = [], captions = [];
    let t = 0;
    let dialogCount = 0;
    let lastSpeaker = null;
    const beats = [...(sc0.beats || [])];
    if (si === 0 && titleCard && script.intro !== false && !(beats[0] && beats[0].camera && !beats[0].say && !beats[0].narrate)) {
      beats.unshift({ wait: titleCard.duration - 0.2, camera: { shot: 'establishing' }, _intro: true });
    }
    if (!beats.length) beats.push({ wait: 3, camera: { shot: 'establishing' } });

    beats.forEach((b, biRaw) => {
      const bi = b._intro ? -1 : sc0.beats.indexOf(b);
      const bwhere = `${where}, Beat ${bi + 1}`;
      const start = t;
      let end = start + (b.wait ?? 0);
      // Sprache
      let spStart = start + (b.speech_delay ?? 0.15);
      let line = null;
      if (b.say !== undefined || b.narrate) {
        const who = b.say ?? null;
        if (who && !ids.includes(who)) fail(`${bwhere}: "${who}" spricht, ist aber nicht in den actors dieser Szene.`);
        const text = b.say !== undefined ? b.text : b.narrate;
        if (!text) fail(`${bwhere}: leerer Text.`);
        const a = audio?.get(`${si}:${bi}`);
        const dur = a ? a.duration : estimateSpeech(text, cast[who]?.rate ? parseInt(cast[who].rate) : 0);
        const env = a ? a.env : fakeEnvelope(dur, fps);
        if (b.emotion) {
          if (!EMOTIONS.includes(b.emotion)) fail(`${bwhere}: unbekannte emotion "${b.emotion}". Erlaubt: ${EMOTIONS.join(', ')}`);
          if (who) actions.push({ who, do: 'emote', emotion: b.emotion, start: start, end: start });
        }
        line = { who, to: b.to || null, text, start: spStart, end: spStart + dur, env, envFps: a?.envFps || fps, key: `${si}:${bi}`, file: a?.file };
        speech.push(line);
        end = Math.max(end, line.end + (b.pause ?? 0.45));
        // Untertitel
        const chunks = splitCaption(text);
        const total = chunks.reduce((s, c) => s + c.length, 0);
        let ct = spStart;
        chunks.forEach((c, k) => {
          const d = (dur * c.length) / total;
          captions.push({ start: ct, end: k === chunks.length - 1 ? ct + d + 0.25 : ct + d, text: c, name: who ? cast[who].name : null, color: who ? cast[who].color : null, narrator: !who });
          ct += d;
        });
      }
      // Aktionen
      const acts = [...(b.actions || []), ...(b.do && typeof b.do !== 'string' ? [].concat(b.do) : [])];
      if (typeof b.do === 'string') acts.push({ who: b.who, do: b.do, ...b });
      for (const a0 of acts) {
        const a = { ...a0 };
        if (!a.who) fail(`${bwhere}: Aktion ohne "who".`);
        if (!ids.includes(a.who) && a.do !== 'build') fail(`${bwhere}: "${a.who}" ist nicht in den actors dieser Szene.`);
        if (!ACTIONS.includes(a.do)) fail(`${bwhere}: unbekannte Aktion "${a.do}". Erlaubt: ${ACTIONS.join(', ')}`);
        const as = start + (a.delay || 0);
        const p = pos[a.who];
        let dur = a.duration;
        const out = { who: a.who, do: a.do, start: as };
        switch (a.do) {
          case 'walk':
          case 'run': {
            let to;
            let endYaw = null;
            if (typeof a.to === 'string') {
              const tp = resolvePoint(a.to, pos, cast);
              const d = Math.hypot(tp[0] - p.x, tp[1] - p.z);
              const stop = a.distance ?? 1.5;
              const k = d > stop ? (d - stop) / d : 0;
              to = [p.x + (tp[0] - p.x) * k, p.z + (tp[1] - p.z) * k];
              endYaw = yawTo(to, tp);
            } else if (Array.isArray(a.to)) to = a.to;
            else fail(`${bwhere}: ${a.do} braucht "to": [x, z] oder eine Figur.`);
            if (a.face !== undefined) endYaw = typeof a.face === 'number' ? deg(a.face) : yawTo(to, resolvePoint(a.face, pos, cast));
            const dist = Math.hypot(to[0] - p.x, to[1] - p.z);
            const speed = a.speed || (a.do === 'run' ? 5.0 : 2.3);
            dur = dur ?? Math.max(0.4, dist / speed);
            Object.assign(out, { from: [p.x, p.z], to, endYaw });
            p.x = to[0]; p.z = to[1];
            p.yaw = endYaw ?? (dist > 0.01 ? yawTo(out.from, to) : p.yaw);
            break;
          }
          case 'turn':
          case 'face': {
            const tgt = a.to ?? a.target;
            const toYaw = typeof tgt === 'number' ? deg(tgt) : yawTo([p.x, p.z], resolvePoint(tgt, pos, cast) || fail(`${bwhere}: turn braucht "to".`));
            dur = dur ?? 0.6;
            Object.assign(out, { fromYaw: p.yaw, toYaw });
            p.yaw = toYaw;
            break;
          }
          case 'emote':
            if (!EMOTIONS.includes(a.emotion)) fail(`${bwhere}: emote braucht "emotion" (${EMOTIONS.join(', ')}).`);
            out.emotion = a.emotion; dur = 0;
            break;
          case 'hold':
            if (a.item && !ITEMS.includes(a.item)) fail(`${bwhere}: unbekanntes item "${a.item}". Erlaubt: ${ITEMS.join(', ')}`);
            out.item = a.item || null; dur = 0;
            break;
          case 'appear':
            if (a.at) { out.at = a.at; p.x = a.at[0]; p.z = a.at[1]; }
            dur = 0;
            break;
          case 'teleport':
            out.at = a.at; p.x = a.at[0]; p.z = a.at[1];
            if (a.facing !== undefined) { out.yaw = typeof a.facing === 'number' ? deg(a.facing) : yawTo(a.at, resolvePoint(a.facing, pos, cast)); p.yaw = out.yaw; }
            dur = 0;
            break;
          case 'disappear': dur = 0; break;
          case 'look_at':
            out.target = a.target ?? a.to ?? null; dur = 0;
            break;
          case 'sit': case 'lie': case 'sleep': case 'stand':
            dur = dur ?? 0.6;
            break;
          case 'build': {
            const target = a.target;
            const bl = (sc0.build || []).find((x) => x.id === target);
            if (!bl) fail(`${bwhere}: build-Ziel "${target}" nicht gefunden. Lege es in "build" mit "id" und "hidden": true an.`);
            if (!bl.hidden) warnings.push(`${bwhere}: build-Ziel "${target}" ist nicht hidden – es ist schon vorher sichtbar.`);
            out.target = target;
            out.at = bl.at;
            dur = dur ?? 5;
            break;
          }
          default:
            dur = dur ?? GESTURES[a.do] ?? 1.5;
            if (a.repeat) dur *= a.repeat;
        }
        out.end = as + dur;
        actions.push(out);
        if (a.wait !== false) end = Math.max(end, out.end + (a.do === 'walk' || a.do === 'run' ? 0.25 : 0.1));
      }
      if (b.duration) end = Math.max(end, start + b.duration);
      if (end <= start) end = start + 1.2;

      // Kamera
      let cam = b.camera;
      if (typeof cam === 'string') cam = cam === 'same' ? { same: true } : { shot: cam };
      if (cam && cam.same && shots.length) {
        shots[shots.length - 1].end = end;
      } else {
        if (!cam || cam.shot === 'auto' || !cam.shot) {
          const auto = autoCamera(b, acts, line, ids, cast, dialogCount, sc0, biRaw, si);
          cam = { ...auto, ...(cam || {}), shot: auto.shot };
        }
        if (!SHOTS.includes(cam.shot)) fail(`${bwhere}: unbekannte Kameraeinstellung "${cam.shot}". Erlaubt: ${SHOTS.join(', ')}`);
        shots.push({ ...cam, start, end });
      }
      if (line?.who) { dialogCount++; lastSpeaker = line.who; }
      t = end;
    });

    const dur = t;
    const hidden_builds = (sc0.build || []).filter((b) => b.hidden && b.id).map((b) => b.id);
    scenes.push({
      start: globalT, end: globalT + dur,
      set, time: sc0.time || 'day', weather: sc0.weather || 'clear', seed: sc0.seed ?? 1000 + si * 17,
      build: (sc0.build || []).map((b, k) => ({ ...b, id: b.id || `build${k}` })),
      no_auto_village: sc0.auto_village === false,
      vegetation: sc0.vegetation || 'normal',
      actors: actorsInit, actions, speech, shots, captions, hidden_builds,
      chapter: sc0.chapter || null, transition: sc0.transition || 'fade',
      music: sc0.music || null, ambience: sc0.ambience || null,
    });
    globalT += dur;
  });

  let endCard = null;
  if (script.end_card) {
    endCard = { start: globalT, end: globalT + 3.5, text: script.end_card };
    scenes[scenes.length - 1].end = globalT + 3.5;
    globalT += 3.5;
  }
  return {
    width, height, fps, duration: globalT, title: script.title || '', titleCard, endCard,
    subtitles: script.subtitles !== false, speaker_names: script.speaker_names !== false,
    cast, scenes, packUrl, warnings,
  };
}

function autoCamera(b, acts, line, ids, cast, dialogCount, sc0, bi, si) {
  const humans = ids.filter((id) => cast[id].type === 'human');
  const sideOf = (id) => (ids.indexOf(id) % 2 ? 'left' : 'right');
  const walker = acts.find((a) => a.do === 'walk' || a.do === 'run');
  const build = acts.find((a) => a.do === 'build');
  if (bi === 0 && !line?.who) return { shot: si === 0 ? 'establishing' : 'wide' };
  if (build) {
    const bl = (sc0.build || []).find((x) => x.id === build.target);
    return { shot: 'orbit', at: bl?.at || [0, 0], dist: 13, height: 6, degrees: 50, look_height: 2.5 };
  }
  if (walker) return { shot: dialogCount % 2 ? 'tracking' : 'follow', on: walker.who };
  if (line?.who) {
    const who = line.who;
    const listener = line.to || humans.find((h) => h !== who);
    if (!listener) return { shot: dialogCount % 2 ? 'medium' : 'closeup', on: who, front: true };
    const pattern = ['over_shoulder', 'closeup', 'medium', 'closeup', 'two_shot'];
    let shot = pattern[dialogCount % pattern.length];
    if (dialogCount === 0) shot = 'two_shot';
    return { shot, on: shot === 'two_shot' ? [who, listener] : who, from: listener, side: sideOf(who) };
  }
  const gest = acts.find((a) => GESTURES[a.do]);
  if (gest) return { shot: 'medium', on: gest.who, front: true };
  return { shot: humans.length >= 2 ? 'two_shot' : 'wide', on: humans.length >= 2 ? humans.slice(0, 2) : undefined };
}
