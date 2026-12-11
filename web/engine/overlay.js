// 2D-Ebene über dem Bild: Untertitel, Titelkarte, Kapiteltexte, Überblendungen.
// Bewusst ruhig: keine Wort-für-Wort-Popups, keine Emojis, keine Blitz-Effekte.
import { clamp, smoothstep } from './rng.js';

const FONT = '"DejaVu Sans", "Noto Sans", sans-serif';

function wrap(ctx, text, maxW) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function outlinedText(ctx, text, x, y, size, fill, weight = 'bold', italic = false) {
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, size * 0.16);
  ctx.strokeStyle = 'rgba(0,0,0,0.78)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

export function drawOverlay(ctx, TL, t, sc, lt) {
  const W = TL.width, H = TL.height;
  const vertical = H > W;
  const base = Math.min(W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Untertitel
  if (TL.subtitles !== false) {
    const cap = sc.captions.find((c) => lt >= c.start && lt < c.end);
    if (cap) {
      const a = smoothstep(cap.start, cap.start + 0.12, lt) * (1 - smoothstep(cap.end - 0.12, cap.end, lt));
      ctx.globalAlpha = a;
      const size = Math.round(base * (vertical ? 0.054 : 0.046));
      ctx.font = `${cap.narrator ? 'italic ' : ''}bold ${size}px ${FONT}`;
      const lines = wrap(ctx, cap.text, W * (vertical ? 0.84 : 0.72));
      const lh = size * 1.25;
      const bottom = vertical ? H * 0.76 : H * 0.9;
      let y = bottom - (lines.length - 1) * lh;
      if (cap.name && TL.speaker_names !== false) {
        outlinedText(ctx, cap.name, W / 2, y - lh * 1.0, Math.round(size * 0.62), cap.color || '#ffd75e');
      }
      for (const l of lines) {
        outlinedText(ctx, l, W / 2, y, size, cap.narrator ? '#fff4d6' : '#ffffff', 'bold', !!cap.narrator);
        y += lh;
      }
      ctx.globalAlpha = 1;
    }
  }

  // Kapitel-/Ortstext oben
  if (sc.chapter) {
    const dur = 3.2;
    const a = smoothstep(0.4, 1.0, lt) * (1 - smoothstep(dur - 0.6, dur, lt));
    if (a > 0) {
      ctx.globalAlpha = a;
      const size = Math.round(base * 0.042);
      outlinedText(ctx, sc.chapter, W / 2, vertical ? H * 0.14 : H * 0.12, size, '#ffffff', '600', true);
      ctx.globalAlpha = 1;
    }
  }

  // Titelkarte über der ersten Szene
  if (TL.titleCard && t < TL.titleCard.duration) {
    const d = TL.titleCard.duration;
    const a = smoothstep(0.6, 1.4, t) * (1 - smoothstep(d - 0.8, d, t));
    if (a > 0) {
      ctx.globalAlpha = a * 0.45;
      const g = ctx.createLinearGradient(0, H * 0.3, 0, H * 0.55);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, H * 0.3, W, H * 0.25);
      ctx.globalAlpha = a;
      const size = Math.round(base * (vertical ? 0.085 : 0.075));
      ctx.font = `bold ${size}px ${FONT}`;
      const lines = wrap(ctx, TL.titleCard.text, W * 0.86);
      let y = H * 0.425 - ((lines.length - 1) * size * 1.15) / 2;
      for (const l of lines) { outlinedText(ctx, l, W / 2, y, size, '#ffffff'); y += size * 1.15; }
      if (TL.titleCard.sub) outlinedText(ctx, TL.titleCard.sub, W / 2, y + size * 0.15, Math.round(size * 0.42), '#f0e6c8', '600', true);
      ctx.globalAlpha = 1;
    }
  }

  // Überblendungen
  let black = 0;
  const isFirst = sc === TL.scenes[0];
  const isLast = sc === TL.scenes[TL.scenes.length - 1];
  const scDur = sc.end - sc.start;
  const fin = isFirst ? 1.0 : sc.transition === 'cut' ? 0 : 0.45;
  const fout = isLast ? 1.2 : TL.scenes[TL.scenes.indexOf(sc) + 1]?.transition === 'cut' ? 0 : 0.45;
  if (fin > 0) black = Math.max(black, 1 - clamp(lt / fin, 0, 1));
  if (fout > 0) black = Math.max(black, clamp((lt - (scDur - fout)) / fout, 0, 1));
  if (TL.endCard && t >= TL.endCard.start) black = 1;
  if (black > 0) {
    ctx.fillStyle = `rgba(0,0,0,${black})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (TL.endCard && t >= TL.endCard.start) {
    const et = t - TL.endCard.start, d = TL.endCard.end - TL.endCard.start;
    const a = smoothstep(0.3, 1.0, et) * (1 - smoothstep(d - 0.8, d, et));
    ctx.globalAlpha = a;
    const size = Math.round(base * 0.06);
    ctx.font = `bold ${size}px ${FONT}`;
    const lines = wrap(ctx, TL.endCard.text, W * 0.8);
    let y = H / 2 - ((lines.length - 1) * size * 1.2) / 2;
    for (const l of lines) { outlinedText(ctx, l, W / 2, y, size, '#ffffff'); y += size * 1.2; }
    ctx.globalAlpha = 1;
  }
}
