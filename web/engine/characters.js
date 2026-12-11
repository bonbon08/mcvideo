// Blockige Figuren (Menschen + Tiere) mit Pixeltexturen, Gesichtsausdrücken und Lippenbewegung.
import * as THREE from 'three';
import { rngFor } from './rng.js';
import { hexToRgb, shade } from './textures.js';

export const PX = 1.8 / 32; // ein Figuren-Pixel in Blöcken

export const PRESETS = {
  forscher: { skin: '#c99068', hair: '#4a2f1b', hair_style: 'short', shirt: '#6f8f3a', pants: '#5a4a3a', shoes: '#3b3b3b', eyes: '#3c6fd0' },
  baumeisterin: { skin: '#e0ac86', hair: '#b5652b', hair_style: 'long', shirt: '#5c9e3f', pants: '#6b4a2b', shoes: '#3b2a1a', eyes: '#2e8b57' },
  oma: { skin: '#e6b994', hair: '#d9d9d9', hair_style: 'bob', shirt: '#8e4f8f', pants: '#4f3f5f', shoes: '#2b2b2b', eyes: '#5a7fa0', accessory: 'glasses' },
  opa: { skin: '#d9a07a', hair: '#bdbdbd', hair_style: 'short', shirt: '#6f5a3a', pants: '#3f3f3f', shoes: '#2b2b2b', eyes: '#4a6a8a', accessory: 'beard' },
  kind: { skin: '#a86f4a', hair: '#1f1a17', hair_style: 'short', shirt: '#e0b02f', pants: '#2f5fa0', shoes: '#d0d0d0', eyes: '#3a2a1a', small: true },
  ritterin: { skin: '#f0c8a8', hair: '#e8d27a', hair_style: 'long', shirt: '#b0b8c0', pants: '#808890', shoes: '#505860', eyes: '#3a7ad0', accessory: 'helmet' },
  haendler: { skin: '#b98060', hair: '#2a1e15', hair_style: 'bald', shirt: '#a03a2f', pants: '#2f2f4f', shoes: '#3b2a1a', eyes: '#3a2a1a', accessory: 'beard' },
  koenig: { skin: '#e6b994', hair: '#6a4a2a', hair_style: 'short', shirt: '#7a1f3f', pants: '#2a2a5a', shoes: '#1a1a1a', eyes: '#3c6fd0', accessory: 'crown' },
  bauer: { skin: '#d49a72', hair: '#7a5a3a', hair_style: 'cap', cap: '#c8a040', shirt: '#9a7a4a', pants: '#3f5f8f', shoes: '#3b2a1a', eyes: '#4a6a3a' },
  forscherin: { skin: '#8d5a3c', hair: '#1a1210', hair_style: 'bob', shirt: '#d06a3a', pants: '#2f3f2f', shoes: '#2b2b2b', eyes: '#3a2a1a' },
  zauberer: { skin: '#e6b994', hair: '#e8e8e8', hair_style: 'long', shirt: '#2f3f8f', pants: '#2f3f8f', shoes: '#1a1a3a', eyes: '#6a8ad0', accessory: 'beard' },
};

export const ANIMALS = ['pig', 'sheep', 'cow', 'chicken', 'dog', 'cat'];
export const ITEMS = ['sword', 'pickaxe', 'axe', 'shovel', 'torch', 'apple', 'bread', 'book', 'flower', 'diamond', 'map', 'fishing_rod', 'bucket', 'cake'];
export const EMOTIONS = ['neutral', 'happy', 'sad', 'surprised', 'angry', 'worried', 'thinking', 'sleepy'];

function canvasTex(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  paint(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function fillNoise(ctx, rnd, hex, x, y, w, h, spread = 0.08) {
  const rgb = hexToRgb(hex);
  for (let j = y; j < y + h; j++)
    for (let i = x; i < x + w; i++) {
      ctx.fillStyle = shade(rgb, 1 - spread + rnd() * spread * 2);
      ctx.fillRect(i, j, 1, 1);
    }
}
const P = (ctx, x, y, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, 1, 1); };

function mat(tex) {
  return new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5 });
}

// Box mit Pivot: geometry wird so verschoben, dass der Pivot am Ursprung liegt
function part(w, h, d, mats, pivot) {
  const g = new THREE.BoxGeometry(w * PX, h * PX, d * PX);
  g.translate(pivot[0] * PX, pivot[1] * PX, pivot[2] * PX);
  const m = new THREE.Mesh(g, mats);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Materialien in BoxGeometry-Reihenfolge: +x(links der Figur von vorn gesehen rechts), -x, +y, -y, +z(vorn), -z(hinten)
function boxMats(w, h, d, painters, rnd) {
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  return painters.map((p, i) => mat(canvasTex(dims[i][0], dims[i][1], (ctx, cw, ch) => p(ctx, cw, ch, rnd))));
}

// ---------- Menschen ----------

function drawFace(ctx, look, state, rnd) {
  const skin = look.skin, hair = look.hair;
  fillNoise(ctx, rngFor('skin', skin), skin, 0, 0, 8, 8, 0.04);
  const hs = look.hair_style || 'short';
  const hr = rngFor('hair', hair);
  if (hs === 'cap') {
    fillNoise(ctx, hr, look.cap || '#c8a040', 0, 0, 8, 2, 0.05);
  } else if (hs !== 'bald') {
    fillNoise(ctx, hr, hair, 0, 0, 8, 1, 0.08);
    if (hs === 'short') { P(ctx, 0, 1, hair); P(ctx, 7, 1, hair); P(ctx, 1, 1, hair); P(ctx, 5, 1, hair); P(ctx, 6, 1, hair); }
    if (hs === 'long' || hs === 'bob') {
      fillNoise(ctx, hr, hair, 0, 1, 8, 1, 0.08);
      for (let y = 2; y < (hs === 'long' ? 8 : 6); y++) { P(ctx, 0, y, hair); P(ctx, 7, y, hair); }
    }
  }
  const emo = state.emotion || 'neutral';
  const dark = '#2a1712', white = '#f4f4f4', iris = look.eyes || '#3c6fd0';
  const brow = hs === 'bald' ? shade(hexToRgb(skin), 0.6) : shade(hexToRgb(hair), 0.8);
  // Augen
  if (state.blink || emo === 'sleepy') {
    const lid = shade(hexToRgb(skin), 0.7);
    P(ctx, 1, 4, lid); P(ctx, 2, 4, lid); P(ctx, 5, 4, lid); P(ctx, 6, 4, lid);
  } else {
    P(ctx, 1, 4, white); P(ctx, 2, 4, iris); P(ctx, 5, 4, iris); P(ctx, 6, 4, white);
    if (emo === 'surprised') { P(ctx, 1, 3, white); P(ctx, 2, 3, white); P(ctx, 5, 3, white); P(ctx, 6, 3, white); }
  }
  // Augenbrauen
  if (emo === 'angry') { P(ctx, 1, 2, brow); P(ctx, 2, 3, brow); P(ctx, 5, 3, brow); P(ctx, 6, 2, brow); }
  else if (emo === 'sad' || emo === 'worried') { P(ctx, 2, 2, brow); P(ctx, 1, 3, brow); P(ctx, 5, 2, brow); P(ctx, 6, 3, brow); }
  else if (emo === 'surprised') { P(ctx, 1, 2, brow); P(ctx, 2, 2, brow); P(ctx, 5, 2, brow); P(ctx, 6, 2, brow); }
  else if (emo === 'thinking') { P(ctx, 1, 2, brow); P(ctx, 2, 2, brow); P(ctx, 5, 3, brow); P(ctx, 6, 3, brow); }
  else if (hs !== 'long' && hs !== 'bob') { P(ctx, 1, 3, brow); P(ctx, 2, 3, brow); P(ctx, 5, 3, brow); P(ctx, 6, 3, brow); }
  // Nase
  const nose = shade(hexToRgb(skin), 0.85);
  P(ctx, 3, 5, nose); P(ctx, 4, 5, nose);
  // Bart
  if (look.accessory === 'beard') {
    const b = look.beard || hair;
    for (let x = 1; x < 7; x++) P(ctx, x, 7, b);
    P(ctx, 1, 6, b); P(ctx, 6, 6, b); P(ctx, 2, 6, b); P(ctx, 5, 6, b);
  }
  // Mund
  const m = state.mouth || 0;
  const lip = '#7a3a32', inner = '#4a1a16';
  if (m >= 2) { P(ctx, 2, 6, inner); P(ctx, 3, 6, inner); P(ctx, 4, 6, inner); P(ctx, 5, 6, inner); P(ctx, 3, 7, '#b04a4a'); P(ctx, 4, 7, '#b04a4a'); }
  else if (m === 1) { P(ctx, 3, 6, inner); P(ctx, 4, 6, inner); P(ctx, 3, 7, '#9a3a3a'); P(ctx, 4, 7, inner); }
  else if (emo === 'happy') { P(ctx, 2, 5, lip); P(ctx, 5, 5, lip); P(ctx, 3, 6, lip); P(ctx, 4, 6, lip); }
  else if (emo === 'sad') { P(ctx, 3, 6, lip); P(ctx, 4, 6, lip); P(ctx, 2, 7, lip); P(ctx, 5, 7, lip); }
  else if (emo === 'surprised') { P(ctx, 3, 6, inner); P(ctx, 4, 6, inner); P(ctx, 3, 7, inner); P(ctx, 4, 7, inner); }
  else if (emo === 'angry') { P(ctx, 2, 6, lip); P(ctx, 3, 6, lip); P(ctx, 4, 6, lip); P(ctx, 5, 6, lip); }
  else if (emo === 'worried') { P(ctx, 3, 6, lip); P(ctx, 4, 7, lip); P(ctx, 5, 6, lip); }
  else { P(ctx, 3, 6, lip); P(ctx, 4, 6, lip); }
  if (look.accessory === 'glasses') {
    const g = '#1e1e1e';
    P(ctx, 0, 4, g); P(ctx, 3, 4, g); P(ctx, 4, 4, g); P(ctx, 7, 4, g);
    for (const x of [1, 2, 5, 6]) P(ctx, x, 3, g);
  }
  if (look.accessory === 'helmet') { fillNoise(ctx, rngFor('helm'), '#a8b0b8', 0, 0, 8, 2, 0.05); P(ctx, 0, 2, '#a8b0b8'); P(ctx, 7, 2, '#a8b0b8'); }
  if (look.accessory === 'crown') { for (const x of [0, 2, 4, 6]) P(ctx, x, 0, '#f2c230'); P(ctx, 1, 0, '#f2c230'); P(ctx, 5, 0, '#f2c230'); }
}

function headSidePainter(look, back = false) {
  return (ctx, w, h, rnd) => {
    const hs = look.hair_style || 'short';
    fillNoise(ctx, rnd, look.skin, 0, 0, w, h, 0.04);
    const helmet = look.accessory === 'helmet';
    const capCol = hs === 'cap' ? look.cap || '#c8a040' : null;
    if (helmet) { fillNoise(ctx, rnd, '#a8b0b8', 0, 0, w, back ? 8 : 4, 0.05); return; }
    if (hs === 'bald') return;
    let rows = hs === 'long' ? 8 : hs === 'bob' ? 6 : 3;
    if (back) rows = hs === 'long' ? 8 : hs === 'bob' ? 7 : 6;
    fillNoise(ctx, rnd, look.hair, 0, 0, w, rows, 0.08);
    if (!back && hs === 'short') for (let x = 2; x < w; x++) if (rnd() < 0.5) P(ctx, x, 3, look.hair);
    if (capCol) fillNoise(ctx, rnd, capCol, 0, 0, w, 2, 0.05);
    if (!back && look.accessory === 'beard') fillNoise(ctx, rnd, look.hair, 0, 6, 3, 2, 0.08);
  };
}

function humanMaterials(look, rnd) {
  const L = look;
  const top = (ctx, w, h, r) => {
    const col = L.accessory === 'helmet' ? '#a8b0b8' : L.hair_style === 'bald' ? L.skin : L.hair_style === 'cap' ? L.cap || '#c8a040' : L.hair;
    fillNoise(ctx, r, col, 0, 0, w, h, 0.08);
    if (L.accessory === 'crown') { for (let i = 0; i < w; i++) { P(ctx, i, 0, '#f2c230'); P(ctx, i, h - 1, '#f2c230'); P(ctx, 0, i, '#f2c230'); P(ctx, w - 1, i, '#f2c230'); } }
  };
  const skinOnly = (ctx, w, h, r) => fillNoise(ctx, r, L.skin, 0, 0, w, h, 0.04);
  const shirt = (ctx, w, h, r) => {
    fillNoise(ctx, r, L.shirt, 0, 0, w, h, 0.06);
    if (L.shirt_style === 'stripes') for (let y = 1; y < h; y += 3) fillNoise(ctx, r, L.shirt2 || '#f0f0f0', 0, y, w, 1, 0.04);
    fillNoise(ctx, r, shade(hexToRgb(L.pants), 0.75), 0, h - 1, w, 1, 0.04);
  };
  const shirtFront = (ctx, w, h, r) => {
    shirt(ctx, w, h, r);
    fillNoise(ctx, r, L.skin, 3, 0, 2, 1, 0.03); // Kragen
    if (L.shirt_style === 'jacket') { fillNoise(ctx, r, L.shirt2 || '#e8e8e8', 3, 0, 2, h - 1, 0.04); }
    if (L.shirt_style === 'overall') { fillNoise(ctx, r, L.pants, 1, 5, 6, h - 5, 0.05); P(ctx, 2, 4, L.pants); P(ctx, 5, 4, L.pants); }
  };
  const arm = (ctx, w, h, r) => {
    fillNoise(ctx, r, L.shirt, 0, 0, w, L.long_sleeves ? h - 3 : 5, 0.06);
    fillNoise(ctx, r, L.skin, 0, L.long_sleeves ? h - 3 : 5, w, h - (L.long_sleeves ? h - 3 : 5), 0.04);
  };
  const armEnd = (ctx, w, h, r) => fillNoise(ctx, r, L.skin, 0, 0, w, h, 0.04);
  const armTop = (ctx, w, h, r) => fillNoise(ctx, r, L.shirt, 0, 0, w, h, 0.06);
  const leg = (ctx, w, h, r) => {
    fillNoise(ctx, r, L.pants, 0, 0, w, h - 3, 0.06);
    fillNoise(ctx, r, L.shoes || '#333333', 0, h - 3, w, 3, 0.06);
  };
  const legTop = (ctx, w, h, r) => fillNoise(ctx, r, L.pants, 0, 0, w, h, 0.06);
  const shoe = (ctx, w, h, r) => fillNoise(ctx, r, L.shoes || '#333333', 0, 0, w, h, 0.06);
  return {
    head: boxMats(8, 8, 8, [headSidePainter(L), headSidePainter(L), top, skinOnly, (ctx) => drawFace(ctx, L, {}, rnd), headSidePainter(L, true)], rnd),
    body: boxMats(8, 12, 4, [shirt, shirt, armTop, legTop, shirtFront, shirt], rnd),
    arm: boxMats(4, 12, 4, [arm, arm, armTop, armEnd, arm, arm], rnd),
    leg: boxMats(4, 12, 4, [leg, leg, legTop, shoe, leg, leg], rnd),
  };
}

function itemTexture(name) {
  return canvasTex(16, 16, (ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    const handle = (x0, y0, x1, y1) => { for (let i = 0; i <= Math.abs(x1 - x0); i++) { const x = x0 + Math.sign(x1 - x0) * i, y = y0 + Math.sign(y1 - y0) * i; P(ctx, x, y, '#6b4a26'); P(ctx, x + 1, y, '#4a3218'); } };
    const line = (pts, col) => pts.forEach(([x, y]) => P(ctx, x, y, col));
    switch (name) {
      case 'sword':
        for (let i = 0; i < 9; i++) { P(ctx, 5 + i, 10 - i, '#e6e6e6'); P(ctx, 6 + i, 10 - i, '#9a9a9a'); P(ctx, 5 + i, 9 - i, '#c8c8c8'); }
        line([[3, 9], [4, 10], [5, 11], [6, 12]], '#4a3a2a');
        handle(2, 13, 4, 11);
        break;
      case 'pickaxe':
        handle(3, 13, 10, 6);
        line([[5, 3], [6, 2], [7, 2], [8, 2], [9, 2], [10, 3], [11, 3], [12, 4], [12, 5], [13, 6], [13, 7], [13, 8], [14, 9], [9, 3], [11, 4], [12, 6]], '#a0a0a0');
        break;
      case 'axe':
        handle(3, 13, 10, 6);
        line([[9, 2], [10, 2], [11, 3], [12, 3], [12, 4], [13, 5], [10, 3], [11, 4], [10, 4], [9, 3], [8, 3], [11, 5], [12, 5]], '#a0a0a0');
        break;
      case 'shovel':
        handle(3, 13, 9, 7);
        line([[10, 4], [11, 4], [12, 5], [11, 5], [10, 5], [11, 6], [12, 6], [10, 6], [11, 3]], '#a0a0a0');
        break;
      case 'torch':
        for (let y = 5; y < 15; y++) { P(ctx, 7, y, '#6b4a26'); P(ctx, 8, y, '#4a3218'); }
        line([[7, 3], [8, 3], [7, 4], [8, 4]], '#ffd84a'); line([[7, 2], [8, 2]], '#fff0a0');
        break;
      case 'apple':
        for (let y = 5; y < 13; y++) for (let x = 4; x < 12; x++) if ((x - 7.5) ** 2 + (y - 8.8) ** 2 < 15) P(ctx, x, y, y < 7 && x < 7 ? '#ff6a5a' : '#c8201a');
        line([[8, 3], [8, 4], [9, 3]], '#5a3a1a'); line([[9, 2], [10, 2]], '#3f8f2a');
        break;
      case 'bread':
        for (let x = 2; x < 14; x++) for (let y = 7; y < 11; y++) P(ctx, x, y, y === 7 ? '#e0a050' : '#b8762a');
        break;
      case 'book':
        for (let x = 3; x < 13; x++) for (let y = 3; y < 13; y++) P(ctx, x, y, x === 3 ? '#4a2a10' : '#7a3a1a');
        for (let y = 4; y < 12; y++) P(ctx, 12, y, '#f0e8d0');
        line([[6, 6], [7, 6], [8, 6], [9, 6]], '#d0a040');
        break;
      case 'flower':
        for (let y = 7; y < 15; y++) P(ctx, 8, y, '#3f7f26');
        for (const [x, y] of [[8, 3], [7, 4], [9, 4], [8, 5], [7, 3], [9, 3], [7, 5], [9, 5]]) P(ctx, x, y, '#e0303a');
        P(ctx, 8, 4, '#f0d040');
        break;
      case 'diamond':
        for (let y = 4; y < 13; y++) for (let x = 3; x < 13; x++) {
          const d = Math.abs(x - 7.5) + Math.abs(y - 8);
          if (d < 4.6) P(ctx, x, y, d < 2 ? '#d8ffff' : '#4ad8e0');
        }
        break;
      case 'map':
        for (let x = 2; x < 14; x++) for (let y = 3; y < 13; y++) P(ctx, x, y, '#e8dcb0');
        line([[4, 5], [5, 6], [6, 6], [7, 7], [8, 9], [9, 9], [10, 10]], '#8a3a2a');
        line([[10, 5], [11, 5], [10, 6]], '#3a8a3a');
        break;
      case 'fishing_rod':
        for (let i = 0; i < 12; i++) P(ctx, 2 + i, 14 - i, '#6b4a26');
        for (let y = 3; y < 12; y++) P(ctx, 14, y, '#d0d0d0');
        break;
      case 'bucket':
        for (let x = 4; x < 12; x++) for (let y = 6; y < 13; y++) P(ctx, x, y, y === 6 ? '#6a6a6a' : '#b8b8b8');
        line([[5, 4], [6, 3], [9, 3], [10, 4]], '#8a8a8a');
        break;
      case 'cake':
        for (let x = 2; x < 14; x++) for (let y = 7; y < 13; y++) P(ctx, x, y, y < 9 ? '#f4f4f4' : '#c8803a');
        line([[4, 7], [8, 7], [11, 7]], '#d02020');
        break;
    }
  });
}

function buildHuman(spec) {
  const look = { ...(PRESETS[spec.preset] || PRESETS.forscher), ...(spec.look || {}) };
  const rnd = rngFor('char', JSON.stringify(look));
  const mats = humanMaterials(look, rnd);
  const root = new THREE.Group();
  const scale = look.scale ?? (look.small ? 0.78 : 1);
  const inner = new THREE.Group();
  inner.scale.setScalar(scale);
  root.add(inner);
  const body = new THREE.Group();
  inner.add(body);
  const torso = part(8, 12, 4, mats.body, [0, 6, 0]);
  const hips = new THREE.Group(); hips.position.y = 12 * PX; body.add(hips);
  torso.position.y = 0; hips.add(torso);
  const head = new THREE.Group(); head.position.y = 12 * PX; hips.add(head);
  head.add(part(8, 8, 8, mats.head, [0, 4, 0]));
  const armR = new THREE.Group(); armR.position.set(-6 * PX, 10 * PX, 0); hips.add(armR);
  armR.add(part(4, 12, 4, mats.arm, [0, -4, 0]));
  const armL = new THREE.Group(); armL.position.set(6 * PX, 10 * PX, 0); hips.add(armL);
  armL.add(part(4, 12, 4, mats.arm, [0, -4, 0]));
  const legR = new THREE.Group(); legR.position.set(-2 * PX, 12 * PX, 0); body.add(legR);
  legR.add(part(4, 12, 4, mats.leg, [0, -6, 0]));
  const legL = new THREE.Group(); legL.position.set(2 * PX, 12 * PX, 0); body.add(legL);
  legL.add(part(4, 12, 4, mats.leg, [0, -6, 0]));
  // Gegenstand in der rechten Hand
  const itemHolder = new THREE.Group();
  itemHolder.position.set(0, -9 * PX, 2 * PX);
  armR.add(itemHolder);
  const items = {};
  const faceMat = mats.head[4];
  const faceCache = new Map();
  let faceKey = '';
  return {
    kind: 'human',
    root, parts: { body, hips, head, armR, armL, legR, legL },
    height: 1.8 * scale, eye: 1.62 * scale, scale,
    look,
    setFace(state) {
      const key = `${state.emotion}|${state.mouth}|${state.blink ? 1 : 0}`;
      if (key === faceKey) return;
      faceKey = key;
      if (!faceCache.has(key)) faceCache.set(key, canvasTex(8, 8, (ctx) => drawFace(ctx, look, state, rnd)));
      faceMat.map = faceCache.get(key);
      faceMat.needsUpdate = true;
    },
    setItem(name) {
      for (const k in items) items[k].visible = k === name;
      if (name && !items[name] && ITEMS.includes(name)) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshLambertMaterial({ map: itemTexture(name), alphaTest: 0.5, side: THREE.DoubleSide }));
        m.rotation.set(0, Math.PI / 2, Math.PI * 0.25 + Math.PI);
        m.rotation.order = 'YXZ';
        m.position.set(0, 0.0, 0.18);
        m.castShadow = true;
        items[name] = m;
        itemHolder.add(m);
      }
    },
  };
}

// ---------- Tiere ----------

const ANIMAL_DEF = {
  pig: { body: [10, 8, 16], head: [8, 8, 8], leg: [4, 6, 4], col: '#f0a0a0', head2: '#f0a0a0', legCol: '#e09090', snout: '#e88a8a' },
  sheep: { body: [12, 10, 16], head: [6, 6, 8], leg: [4, 12, 4], col: '#ececec', head2: '#cfc2b0', legCol: '#cfc2b0', wool: true },
  cow: { body: [12, 10, 18], head: [8, 8, 6], leg: [4, 12, 4], col: '#4a3626', head2: '#4a3626', legCol: '#e8e8e8', spots: '#f0f0f0', horns: true },
  chicken: { body: [6, 6, 8], head: [4, 6, 3], leg: [1, 5, 1], col: '#f4f4f4', head2: '#f4f4f4', legCol: '#e0b020', beak: '#e0a020', small: true },
  dog: { body: [6, 6, 12], head: [6, 6, 5], leg: [2, 8, 2], col: '#c8c0b8', head2: '#c8c0b8', legCol: '#c0b8b0', snout: '#8a8078', ears: true, tail: true },
  cat: { body: [4, 5, 12], head: [5, 4, 5], leg: [2, 6, 2], col: '#e0a050', head2: '#e0a050', legCol: '#e8b060', ears: true, tail: true, stripes: '#b8782a' },
};

function buildAnimal(spec) {
  const type = spec.type;
  const d = ANIMAL_DEF[type];
  const rnd = rngFor('animal', type, spec.look?.color || '');
  const col = spec.look?.color || d.col;
  const plain = (c) => (ctx, w, h, r) => {
    fillNoise(ctx, r, c, 0, 0, w, h, d.wool ? 0.04 : 0.06);
    if (d.spots) for (let i = 0; i < (w * h) / 10; i++) P(ctx, (r() * w) | 0, (r() * h) | 0, d.spots);
    if (d.stripes) for (let x = 1; x < w; x += 3) for (let y = 0; y < h; y++) P(ctx, x, y, d.stripes);
  };
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const [bw, bh, bd] = d.body, [hw, hh, hd] = d.head, [lw, lh, ld] = d.leg;
  const bodyMats = boxMats(bw, bh, bd, Array(6).fill(plain(col)), rnd);
  const torso = part(bw, bh, bd, bodyMats, [0, 0, 0]);
  torso.position.y = (lh + bh / 2) * PX;
  body.add(torso);
  const face = (ctx, w, h, r) => {
    fillNoise(ctx, r, d.head2, 0, 0, w, h, 0.05);
    const ey = Math.max(1, Math.floor(h / 2) - 1);
    P(ctx, 0, ey, '#f4f4f4'); P(ctx, 1, ey, '#1a1a1a'); P(ctx, w - 2, ey, '#1a1a1a'); P(ctx, w - 1, ey, '#f4f4f4');
    if (d.snout) { const sy = ey + 2; for (let x = (w >> 1) - 2; x < (w >> 1) + 2; x++) for (let y = sy; y < Math.min(h, sy + 2); y++) P(ctx, x, y, d.snout); P(ctx, (w >> 1) - 1, sy, '#6a3a3a'); P(ctx, w >> 1, sy, '#6a3a3a'); }
    if (d.beak) { P(ctx, 1, ey + 2, d.beak); P(ctx, 2, ey + 2, d.beak); P(ctx, 1, ey + 3, '#d02020'); P(ctx, 2, ey + 3, '#d02020'); }
  };
  const headMats = boxMats(hw, hh, hd, [plain(d.head2), plain(d.head2), plain(d.head2), plain(d.head2), face, plain(d.head2)], rnd);
  const head = new THREE.Group();
  head.position.set(0, (lh + bh * 0.75) * PX, (bd / 2) * PX);
  body.add(head);
  const headMesh = part(hw, hh, hd, headMats, [0, hh * 0.15, hd / 2 - 1]);
  head.add(headMesh);
  if (d.horns) {
    for (const s of [-1, 1]) { const h = part(1, 3, 1, mat(canvasTex(1, 1, (c) => P(c, 0, 0, '#e8e0c8'))), [s * (hw / 2 + 0.5), hh * 0.6, hd / 2]); head.add(h); }
  }
  if (d.ears) {
    for (const s of [-1, 1]) head.add(part(2, 2, 1, mat(canvasTex(1, 1, (c) => P(c, 0, 0, d.head2))), [s * (hw / 2 - 1), hh * 0.15 + hh / 2 + 1, hd / 2 - 2]));
  }
  if (d.tail) {
    const tail = new THREE.Group();
    tail.position.set(0, (lh + bh * 0.8) * PX, -(bd / 2) * PX);
    tail.add(part(1.5, 1.5, 6, mat(canvasTex(1, 1, (c) => P(c, 0, 0, col))), [0, 0, -3]));
    tail.rotation.x = -0.6;
    body.add(tail);
  }
  const legMats = boxMats(lw, lh, ld, Array(6).fill(plain(d.legCol)), rnd);
  const legs = [];
  const lx = bw / 2 - lw / 2, lz = bd / 2 - ld / 2 - 1;
  const legPos = type === 'chicken' ? [[-1.5, 0], [1.5, 0]] : [[-lx, lz], [lx, lz], [-lx, -lz], [lx, -lz]];
  for (const [x, z] of legPos) {
    const g = new THREE.Group();
    g.position.set(x * PX, lh * PX, z * PX);
    g.add(part(lw, lh, ld, legMats, [0, -lh / 2, 0]));
    body.add(g);
    legs.push(g);
  }
  const height = (lh + bh + hh * 0.5) * PX;
  return {
    kind: 'animal', type,
    root, parts: { body, head, legs },
    height, eye: (lh + bh * 0.75 + hh * 0.5) * PX, scale: 1,
    look: { name: type },
    setFace() {},
    setItem() {},
  };
}

export function createActor(spec) {
  const type = spec.type || 'human';
  return type === 'human' ? buildHuman(spec) : buildAnimal({ ...spec, type });
}

// Pose anwenden. s = berechneter Zustand (siehe animation in main.js)
export function applyPose(rig, s) {
  rig.root.position.set(s.x, s.y, s.z);
  rig.root.rotation.set(0, s.yaw, 0);
  rig.root.visible = s.visible !== false;
  if (rig.kind === 'animal') {
    const p = rig.parts;
    const swing = Math.sin(s.walkPhase) * 0.7 * s.walkAmt;
    p.legs.forEach((l, i) => (l.rotation.x = (i === 0 || i === 3 ? 1 : -1) * swing));
    p.head.rotation.set(s.headPitch * 0.6 + (s.nod || 0), s.headYaw * 0.6, 0);
    p.body.position.y = s.hop || 0;
    if (s.pose === 'sit' || s.pose === 'lie') { p.body.position.y = -0.2; }
    return;
  }
  const p = rig.parts;
  const walk = Math.sin(s.walkPhase) * s.walkAmt;
  let legR = walk * 0.75, legL = -walk * 0.75;
  let armRx = -walk * 0.6 + s.armRx, armLx = walk * 0.6 + s.armLx;
  let armRz = s.armRz, armLz = s.armLz;
  p.body.position.set(0, s.bodyY, 0);
  p.body.rotation.set(s.bodyPitch || 0, 0, s.bodyRoll || 0);
  p.hips.rotation.set(s.lean || 0, s.torsoYaw || 0, 0);
  if (s.pose === 'sit') {
    legR = legL = -Math.PI / 2 * s.poseAmt;
    p.body.position.y -= 0.6 * s.poseAmt * rig.scale;
  }
  p.legR.rotation.set(legR, 0, 0.02);
  p.legL.rotation.set(legL, 0, -0.02);
  p.armR.rotation.set(armRx, 0, armRz - 0.04);
  p.armL.rotation.set(armLx, 0, armLz + 0.04);
  p.head.rotation.set(s.headPitch, s.headYaw, s.headRoll || 0, 'YXZ');
  if (s.pose === 'lie') {
    rig.root.rotation.set(-Math.PI / 2 * s.poseAmt, s.yaw, 0, 'YXZ');
    rig.root.position.y += 0.25 * s.poseAmt;
  }
  rig.setFace({ emotion: s.emotion, mouth: s.mouth, blink: s.blink || s.pose === 'lie' });
  rig.setItem(s.item);
}
