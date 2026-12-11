// Prozedurale 16x16-Pixeltexturen im Blockspiel-Stil (eigene Pixelkunst, keine Spieldateien).
// Optional lassen sich Texturen aus einem eigenen Resourcepack / Client-Jar laden (siehe loadPack).
import * as THREE from 'three';
import { rngFor } from './rng.js';

const T = 16;

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade([r, g, b], f) {
  return `rgb(${Math.max(0, Math.min(255, r * f)) | 0},${Math.max(0, Math.min(255, g * f)) | 0},${Math.max(0, Math.min(255, b * f)) | 0})`;
}

function tile() {
  const c = document.createElement('canvas');
  c.width = c.height = T;
  return c;
}

function noiseFill(ctx, rnd, hex, spread = 0.18, x0 = 0, y0 = 0, w = T, h = T) {
  const rgb = hexToRgb(hex);
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      ctx.fillStyle = shade(rgb, 1 - spread + rnd() * spread * 2);
      ctx.fillRect(x, y, 1, 1);
    }
}
function px(ctx, x, y, col) {
  ctx.fillStyle = col;
  ctx.fillRect(x, y, 1, 1);
}
function speckles(ctx, rnd, hex, count, f = 1) {
  const rgb = hexToRgb(hex);
  for (let i = 0; i < count; i++) px(ctx, (rnd() * T) | 0, (rnd() * T) | 0, shade(rgb, f * (0.9 + rnd() * 0.2)));
}
function ore(ctx, rnd, hex) {
  noiseFill(ctx, rnd, '#7f7f7f', 0.12);
  const rgb = hexToRgb(hex);
  for (let i = 0; i < 5; i++) {
    const cx = 2 + ((rnd() * 12) | 0), cy = 2 + ((rnd() * 12) | 0);
    for (let k = 0; k < 4; k++) px(ctx, cx + ((rnd() * 2) | 0), cy + ((rnd() * 2) | 0), shade(rgb, 0.85 + rnd() * 0.3));
  }
}

const painters = {
  grass_top(ctx, r) {
    noiseFill(ctx, r, '#5f9e3c', 0.16);
    speckles(ctx, r, '#4c8530', 20);
  },
  dirt(ctx, r) {
    noiseFill(ctx, r, '#86603f', 0.14);
    speckles(ctx, r, '#6b4a30', 18);
    speckles(ctx, r, '#9a7552', 10);
  },
  grass_side(ctx, r) {
    painters.dirt(ctx, r);
    const g = hexToRgb('#5f9e3c');
    for (let x = 0; x < T; x++) {
      const d = 2 + ((r() * 3) | 0);
      for (let y = 0; y < d; y++) px(ctx, x, y, shade(g, 0.85 + r() * 0.3));
    }
  },
  snow_side(ctx, r) {
    painters.dirt(ctx, r);
    const g = hexToRgb('#f4f8fb');
    for (let x = 0; x < T; x++) {
      const d = 3 + ((r() * 3) | 0);
      for (let y = 0; y < d; y++) px(ctx, x, y, shade(g, 0.92 + r() * 0.08));
    }
  },
  snow(ctx, r) {
    noiseFill(ctx, r, '#f1f6fa', 0.04);
  },
  stone(ctx, r) {
    noiseFill(ctx, r, '#7e7e7e', 0.1);
    const d = hexToRgb('#6a6a6a');
    for (let i = 0; i < 7; i++) {
      const y = (r() * T) | 0, x = (r() * T) | 0, len = 2 + ((r() * 4) | 0);
      for (let k = 0; k < len; k++) px(ctx, (x + k) % T, y, shade(d, 0.95 + r() * 0.1));
    }
  },
  cobblestone(ctx, r) {
    // grobe Steine per Voronoi
    const seeds = [];
    for (let i = 0; i < 9; i++) seeds.push([r() * T, r() * T, 0.8 + r() * 0.35]);
    const base = hexToRgb('#7a7a7a');
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        let best = 1e9, second = 1e9, bi = 0;
        for (let i = 0; i < seeds.length; i++) {
          for (const ox of [-T, 0, T]) for (const oy of [-T, 0, T]) {
            const dx = x + 0.5 - seeds[i][0] - ox, dy = y + 0.5 - seeds[i][1] - oy;
            const d = dx * dx + dy * dy;
            if (d < best) { second = best; best = d; bi = i; } else if (d < second) second = d;
          }
        }
        const edge = Math.sqrt(second) - Math.sqrt(best) < 1.1;
        px(ctx, x, y, shade(base, edge ? 0.55 : seeds[bi][2] * (0.92 + r() * 0.16)));
      }
  },
  mossy_cobblestone(ctx, r) {
    painters.cobblestone(ctx, r);
    speckles(ctx, r, '#56813a', 40);
  },
  sand(ctx, r) {
    noiseFill(ctx, r, '#dccf90', 0.07);
    speckles(ctx, r, '#c9b979', 14);
  },
  gravel(ctx, r) {
    noiseFill(ctx, r, '#857f7c', 0.12);
    speckles(ctx, r, '#5e5a58', 25);
    speckles(ctx, r, '#a59e99', 20);
  },
  dirt_path(ctx, r) {
    noiseFill(ctx, r, '#9a7e4c', 0.1);
    speckles(ctx, r, '#836a3c', 20);
  },
  log_side(ctx, r, bark = '#6a5233', dark = '#4f3c24') {
    const b = hexToRgb(bark), d = hexToRgb(dark);
    for (let x = 0; x < T; x++) {
      const stripe = r() < 0.3;
      for (let y = 0; y < T; y++) px(ctx, x, y, shade(stripe ? d : b, 0.88 + r() * 0.2));
    }
  },
  log_top(ctx, r, ring = '#b8935c', bark = '#6a5233') {
    const c = hexToRgb(ring), b = hexToRgb(bark);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const edge = x === 0 || y === 0 || x === T - 1 || y === T - 1;
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        const ringF = (Math.round(d) % 2) ? 0.85 : 1.0;
        px(ctx, x, y, edge ? shade(b, 0.9 + r() * 0.2) : shade(c, ringF * (0.94 + r() * 0.1)));
      }
  },
  birch_side(ctx, r) {
    noiseFill(ctx, r, '#dcd8cc', 0.05);
    const k = hexToRgb('#2e2b26');
    for (let i = 0; i < 6; i++) {
      const y = (r() * T) | 0, x = (r() * T) | 0, len = 2 + ((r() * 3) | 0);
      for (let j = 0; j < len; j++) px(ctx, (x + j) % T, y, shade(k, 1));
    }
  },
  planks(ctx, r, hex = '#a3834f') {
    const b = hexToRgb(hex);
    for (let y = 0; y < T; y++) {
      const board = (y / 4) | 0;
      const seam = (board * 7 + 3) % T;
      for (let x = 0; x < T; x++) {
        let f = 0.93 + r() * 0.12;
        if (y % 4 === 3) f = 0.7;
        if (x === seam && y % 4 !== 3) f = 0.75;
        px(ctx, x, y, shade(b, f));
      }
    }
  },
  leaves(ctx, r, hex = '#4f8f2f') {
    const b = hexToRgb(hex);
    ctx.clearRect(0, 0, T, T);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        if (r() < 0.14) continue;
        px(ctx, x, y, shade(b, 0.7 + r() * 0.45));
      }
  },
  glass(ctx, r) {
    ctx.clearRect(0, 0, T, T);
    const e = 'rgba(220,240,250,0.95)';
    for (let i = 0; i < T; i++) { px(ctx, i, 0, e); px(ctx, i, T - 1, e); px(ctx, 0, i, e); px(ctx, T - 1, i, e); }
    for (let i = 0; i < 4; i++) px(ctx, 3 + i, 6 - i, 'rgba(255,255,255,0.9)');
    for (let i = 0; i < 3; i++) px(ctx, 9 + i, 12 - i, 'rgba(255,255,255,0.8)');
  },
  bricks(ctx, r) {
    const b = hexToRgb('#99513f'), m = hexToRgb('#b9ad9f');
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const row = (y / 4) | 0;
        const off = row % 2 ? 4 : 0;
        const mortar = y % 4 === 3 || (x + off) % 8 === 7;
        px(ctx, x, y, mortar ? shade(m, 0.9 + r() * 0.15) : shade(b, 0.85 + r() * 0.25));
      }
  },
  stone_bricks(ctx, r) {
    const b = hexToRgb('#7b7b7b');
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const row = (y / 8) | 0;
        const off = row % 2 ? 8 : 0;
        const mortar = y % 8 === 7 || (x + off) % 16 === 15;
        px(ctx, x, y, mortar ? shade(b, 0.6) : shade(b, 0.9 + r() * 0.18));
      }
  },
  water(ctx, r) {
    noiseFill(ctx, r, '#3d6fd8', 0.08);
    const l = hexToRgb('#6b98ee');
    for (let i = 0; i < 6; i++) {
      const y = (r() * T) | 0, x = (r() * T) | 0;
      for (let k = 0; k < 4; k++) px(ctx, (x + k) % T, y, shade(l, 1));
    }
  },
  lava(ctx, r) {
    noiseFill(ctx, r, '#d9570f', 0.15);
    speckles(ctx, r, '#ffb02e', 40);
    speckles(ctx, r, '#a8300a', 15);
  },
  glowstone(ctx, r) {
    noiseFill(ctx, r, '#c99a50', 0.2);
    speckles(ctx, r, '#ffe7a3', 35);
    speckles(ctx, r, '#8a5f2a', 12);
  },
  wool(ctx, r, hex) {
    noiseFill(ctx, r, hex, 0.07);
    const b = hexToRgb(hex);
    for (let i = 0; i < 18; i++) px(ctx, (r() * T) | 0, (r() * T) | 0, shade(b, 0.85));
  },
  bookshelf(ctx, r) {
    painters.planks(ctx, r);
    const cols = ['#7a2f2a', '#2f4f7a', '#3f6b35', '#8a6a2a', '#5a3a6a', '#2a6a6a'];
    for (const y0 of [1, 9]) {
      let x = 1;
      while (x < 15) {
        const w = 1 + ((r() * 2) | 0), h = 5 + ((r() * 2) | 0);
        const c = hexToRgb(cols[(r() * cols.length) | 0]);
        for (let dx = 0; dx < w && x + dx < 15; dx++)
          for (let dy = 0; dy < h; dy++) px(ctx, x + dx, y0 + (6 - h) + dy, shade(c, 0.85 + r() * 0.2));
        x += w;
      }
    }
  },
  table_top(ctx, r) {
    painters.planks(ctx, r, '#9b7444');
    ctx.fillStyle = 'rgba(60,40,20,0.6)';
    for (let i = 1; i < 15; i += 5) { ctx.fillRect(i, 1, 1, 14); ctx.fillRect(1, i, 14, 1); }
  },
  table_side(ctx, r) {
    painters.planks(ctx, r, '#9b7444');
    ctx.fillStyle = '#5b3f22';
    ctx.fillRect(3, 4, 2, 6);
    ctx.fillStyle = '#8f8f8f';
    ctx.fillRect(9, 3, 4, 2);
    ctx.fillRect(10, 5, 2, 6);
  },
  cactus_side(ctx, r) {
    noiseFill(ctx, r, '#3d7d2b', 0.1);
    for (let y = 0; y < T; y++) for (const x of [0, 15]) px(ctx, x, y, '#2a5a1d');
    for (let i = 0; i < 8; i++) px(ctx, 2 + ((r() * 12) | 0), (r() * T) | 0, '#d8d8a0');
  },
  cactus_top(ctx, r) {
    noiseFill(ctx, r, '#4f9038', 0.1);
  },
  coal_ore(ctx, r) { ore(ctx, r, '#2b2b2b'); },
  iron_ore(ctx, r) { ore(ctx, r, '#d8af93'); },
  gold_ore(ctx, r) { ore(ctx, r, '#f5d63d'); },
  diamond_ore(ctx, r) { ore(ctx, r, '#5decf5'); },
  emerald_ore(ctx, r) { ore(ctx, r, '#3ddc6a'); },
  metal(ctx, r, hex) {
    noiseFill(ctx, r, hex, 0.05);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, 0, T, 1); ctx.fillRect(0, 0, 1, T);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, T - 1, T, 1); ctx.fillRect(T - 1, 0, 1, T);
  },
  hay_side(ctx, r) {
    noiseFill(ctx, r, '#c9a83a', 0.12);
    for (const y of [3, 12]) for (let x = 0; x < T; x++) px(ctx, x, y, '#8a3a2a');
  },
  hay_top(ctx, r) { noiseFill(ctx, r, '#c9a83a', 0.15); },
  pumpkin_side(ctx, r) {
    noiseFill(ctx, r, '#d98a1f', 0.08);
    for (const x of [3, 7, 11]) for (let y = 0; y < T; y++) px(ctx, x, y, '#b56a12');
  },
  pumpkin_top(ctx, r) {
    noiseFill(ctx, r, '#d98a1f', 0.08);
    ctx.fillStyle = '#5b7a2a';
    ctx.fillRect(7, 6, 2, 3);
  },
  // Kreuz-Pflanzen (transparent)
  tall_grass(ctx, r) {
    ctx.clearRect(0, 0, T, T);
    const g = hexToRgb('#5e9c3a');
    for (let i = 0; i < 7; i++) {
      let x = 1 + ((r() * 14) | 0);
      const h = 5 + ((r() * 9) | 0);
      for (let y = 0; y < h; y++) {
        px(ctx, x, T - 1 - y, shade(g, 0.75 + r() * 0.4));
        if (r() < 0.2) x += r() < 0.5 ? -1 : 1;
        x = Math.max(0, Math.min(T - 1, x));
      }
    }
  },
  flower(ctx, r, petal, center) {
    ctx.clearRect(0, 0, T, T);
    const s = hexToRgb('#3f7f26');
    for (let y = 7; y < T; y++) px(ctx, 7 + (y > 11 ? 1 : 0), y, shade(s, 0.9 + r() * 0.2));
    px(ctx, 6, 11, shade(s, 1)); px(ctx, 9, 10, shade(s, 1));
    const p = hexToRgb(petal);
    for (const [dx, dy] of [[0, -2], [-2, 0], [2, 0], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [-1, 0], [1, 0], [0, 1]])
      px(ctx, 7 + dx, 5 + dy, shade(p, 0.85 + r() * 0.25));
    px(ctx, 7, 5, center);
  },
  wheat(ctx, r) {
    ctx.clearRect(0, 0, T, T);
    const g = hexToRgb('#c9b03f');
    for (const x of [2, 5, 8, 11, 14]) {
      for (let y = 4; y < T; y++) px(ctx, x, y, shade(y < 8 ? g : hexToRgb('#7f9a35'), 0.85 + r() * 0.3));
    }
  },
  fire(ctx, r) {
    ctx.clearRect(0, 0, T, T);
    for (let x = 1; x < 15; x++) {
      const h = 6 + ((Math.sin(x * 1.7) * 0.5 + 0.5) * 8) | 0;
      for (let y = 0; y < h; y++) {
        const k = y / h;
        px(ctx, x, T - 1 - y, k < 0.4 ? '#ffe680' : k < 0.75 ? '#ffa41c' : '#e3501b');
      }
    }
  },
  torch(ctx, r) {
    ctx.clearRect(0, 0, T, T);
    for (let y = 6; y < T; y++) { px(ctx, 7, y, '#6b4f2a'); px(ctx, 8, y, '#5a4022'); }
    px(ctx, 7, 5, '#ffd84a'); px(ctx, 8, 5, '#ffb52e'); px(ctx, 7, 4, '#fff0a0'); px(ctx, 8, 4, '#ffd84a');
  },
  lantern(ctx, r) {
    noiseFill(ctx, r, '#3a3a40', 0.1);
    ctx.fillStyle = '#ffd36b';
    ctx.fillRect(4, 4, 8, 8);
    ctx.fillStyle = '#fff2bf';
    ctx.fillRect(6, 6, 4, 4);
  },
  obsidian(ctx, r) {
    noiseFill(ctx, r, '#1a1326', 0.25);
    speckles(ctx, r, '#3d2a5c', 14);
  },
  ice(ctx, r) {
    noiseFill(ctx, r, '#9cc3f5', 0.05);
    for (let i = 0; i < 4; i++) px(ctx, 3 + i * 3, 3 + i * 2, '#e8f4ff');
  },
  farmland(ctx, r) {
    noiseFill(ctx, r, '#5b3c21', 0.1);
    for (let y = 1; y < T; y += 3) for (let x = 0; x < T; x++) px(ctx, x, y, '#46301a');
  },
};

// Blockdefinitionen: Name -> Texturen + Render-Art
// kind: solid | cutout | water | cross | emissive | emissive_cross | torch
export const BLOCKS = {
  air: null,
  grass: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' },
  dirt: { all: 'dirt' },
  snowy_grass: { top: 'snow', side: 'snow_side', bottom: 'dirt' },
  snow: { all: 'snow' },
  stone: { all: 'stone' },
  cobblestone: { all: 'cobblestone' },
  mossy_cobblestone: { all: 'mossy_cobblestone' },
  sand: { all: 'sand' },
  gravel: { all: 'gravel' },
  path: { top: 'dirt_path', side: 'dirt', bottom: 'dirt' },
  oak_log: { top: 'oak_log_top', side: 'oak_log' },
  birch_log: { top: 'birch_log_top', side: 'birch_log' },
  spruce_log: { top: 'spruce_log_top', side: 'spruce_log' },
  oak_planks: { all: 'oak_planks' },
  spruce_planks: { all: 'spruce_planks' },
  birch_planks: { all: 'birch_planks' },
  oak_leaves: { all: 'oak_leaves', kind: 'cutout' },
  birch_leaves: { all: 'birch_leaves', kind: 'cutout' },
  spruce_leaves: { all: 'spruce_leaves', kind: 'cutout' },
  glass: { all: 'glass', kind: 'cutout' },
  bricks: { all: 'bricks' },
  stone_bricks: { all: 'stone_bricks' },
  water: { all: 'water', kind: 'water' },
  lava: { all: 'lava', kind: 'emissive', light: '#ff7a1a' },
  glowstone: { all: 'glowstone', kind: 'emissive', light: '#ffd98a' },
  lantern: { all: 'lantern', kind: 'emissive', light: '#ffc66b' },
  white_wool: { all: 'white_wool' },
  red_wool: { all: 'red_wool' },
  blue_wool: { all: 'blue_wool' },
  yellow_wool: { all: 'yellow_wool' },
  green_wool: { all: 'green_wool' },
  black_wool: { all: 'black_wool' },
  orange_wool: { all: 'orange_wool' },
  purple_wool: { all: 'purple_wool' },
  pink_wool: { all: 'pink_wool' },
  bookshelf: { top: 'oak_planks', side: 'bookshelf' },
  workbench: { top: 'table_top', side: 'table_side', bottom: 'oak_planks' },
  cactus: { top: 'cactus_top', side: 'cactus_side' },
  coal_ore: { all: 'coal_ore' },
  iron_ore: { all: 'iron_ore' },
  gold_ore: { all: 'gold_ore' },
  diamond_ore: { all: 'diamond_ore' },
  emerald_ore: { all: 'emerald_ore' },
  iron_block: { all: 'iron_block' },
  gold_block: { all: 'gold_block' },
  diamond_block: { all: 'diamond_block' },
  hay: { top: 'hay_top', side: 'hay_side' },
  pumpkin: { top: 'pumpkin_top', side: 'pumpkin_side' },
  obsidian: { all: 'obsidian' },
  ice: { all: 'ice' },
  farmland: { top: 'farmland', side: 'dirt' },
  tall_grass: { all: 'tall_grass', kind: 'cross' },
  red_flower: { all: 'red_flower', kind: 'cross' },
  yellow_flower: { all: 'yellow_flower', kind: 'cross' },
  blue_flower: { all: 'blue_flower', kind: 'cross' },
  white_flower: { all: 'white_flower', kind: 'cross' },
  wheat: { all: 'wheat', kind: 'cross' },
  fire: { all: 'fire', kind: 'emissive_cross', light: '#ff9a3a' },
  torch: { all: 'torch', kind: 'torch', light: '#ffc66b' },
};

export const BLOCK_NAMES = Object.keys(BLOCKS).filter((k) => BLOCKS[k]);
export const BLOCK_ID = {};
export const BLOCK_BY_ID = [];
Object.keys(BLOCKS).forEach((k, i) => {
  BLOCK_ID[k] = i;
  BLOCK_BY_ID[i] = BLOCKS[k] ? { name: k, kind: 'solid', ...BLOCKS[k] } : null;
});

const TEX_RECIPES = {
  grass_top: (c, r) => painters.grass_top(c, r),
  grass_side: (c, r) => painters.grass_side(c, r),
  dirt: (c, r) => painters.dirt(c, r),
  snow: (c, r) => painters.snow(c, r),
  snow_side: (c, r) => painters.snow_side(c, r),
  stone: (c, r) => painters.stone(c, r),
  cobblestone: (c, r) => painters.cobblestone(c, r),
  mossy_cobblestone: (c, r) => painters.mossy_cobblestone(c, r),
  sand: (c, r) => painters.sand(c, r),
  gravel: (c, r) => painters.gravel(c, r),
  dirt_path: (c, r) => painters.dirt_path(c, r),
  oak_log: (c, r) => painters.log_side(c, r),
  oak_log_top: (c, r) => painters.log_top(c, r),
  birch_log: (c, r) => painters.birch_side(c, r),
  birch_log_top: (c, r) => painters.log_top(c, r, '#d4c08a', '#dcd8cc'),
  spruce_log: (c, r) => painters.log_side(c, r, '#3e2b18', '#2c1e10'),
  spruce_log_top: (c, r) => painters.log_top(c, r, '#8a6a3c', '#3e2b18'),
  oak_planks: (c, r) => painters.planks(c, r),
  spruce_planks: (c, r) => painters.planks(c, r, '#6e5131'),
  birch_planks: (c, r) => painters.planks(c, r, '#c8b77a'),
  oak_leaves: (c, r) => painters.leaves(c, r),
  birch_leaves: (c, r) => painters.leaves(c, r, '#7aa34f'),
  spruce_leaves: (c, r) => painters.leaves(c, r, '#3c6a3c'),
  glass: (c, r) => painters.glass(c, r),
  bricks: (c, r) => painters.bricks(c, r),
  stone_bricks: (c, r) => painters.stone_bricks(c, r),
  water: (c, r) => painters.water(c, r),
  lava: (c, r) => painters.lava(c, r),
  glowstone: (c, r) => painters.glowstone(c, r),
  lantern: (c, r) => painters.lantern(c, r),
  white_wool: (c, r) => painters.wool(c, r, '#e9ecec'),
  red_wool: (c, r) => painters.wool(c, r, '#a12722'),
  blue_wool: (c, r) => painters.wool(c, r, '#35399d'),
  yellow_wool: (c, r) => painters.wool(c, r, '#f8c627'),
  green_wool: (c, r) => painters.wool(c, r, '#546d1b'),
  black_wool: (c, r) => painters.wool(c, r, '#191a1f'),
  orange_wool: (c, r) => painters.wool(c, r, '#f07613'),
  purple_wool: (c, r) => painters.wool(c, r, '#7a2aad'),
  pink_wool: (c, r) => painters.wool(c, r, '#ee8dac'),
  bookshelf: (c, r) => painters.bookshelf(c, r),
  table_top: (c, r) => painters.table_top(c, r),
  table_side: (c, r) => painters.table_side(c, r),
  cactus_side: (c, r) => painters.cactus_side(c, r),
  cactus_top: (c, r) => painters.cactus_top(c, r),
  coal_ore: (c, r) => painters.coal_ore(c, r),
  iron_ore: (c, r) => painters.iron_ore(c, r),
  gold_ore: (c, r) => painters.gold_ore(c, r),
  diamond_ore: (c, r) => painters.diamond_ore(c, r),
  emerald_ore: (c, r) => painters.emerald_ore(c, r),
  iron_block: (c, r) => painters.metal(c, r, '#d8d8d8'),
  gold_block: (c, r) => painters.metal(c, r, '#f6d03f'),
  diamond_block: (c, r) => painters.metal(c, r, '#62ede4'),
  hay_side: (c, r) => painters.hay_side(c, r),
  hay_top: (c, r) => painters.hay_top(c, r),
  pumpkin_side: (c, r) => painters.pumpkin_side(c, r),
  pumpkin_top: (c, r) => painters.pumpkin_top(c, r),
  obsidian: (c, r) => painters.obsidian(c, r),
  ice: (c, r) => painters.ice(c, r),
  farmland: (c, r) => painters.farmland(c, r),
  tall_grass: (c, r) => painters.tall_grass(c, r),
  red_flower: (c, r) => painters.flower(c, r, '#d0302a', '#3a1a10'),
  yellow_flower: (c, r) => painters.flower(c, r, '#f3d42c', '#c08a10'),
  blue_flower: (c, r) => painters.flower(c, r, '#4a6ee0', '#f0e060'),
  white_flower: (c, r) => painters.flower(c, r, '#f2f2f2', '#f0c020'),
  wheat: (c, r) => painters.wheat(c, r),
  fire: (c, r) => painters.fire(c, r),
  torch: (c, r) => painters.torch(c, r),
};

// Zuordnung eigener Texturnamen -> Dateinamen in einem echten Resourcepack (assets/minecraft/textures/block/)
// tint: Graustufen-Texturen im Pack werden eingefärbt
const PACK_MAP = {
  grass_top: ['grass_block_top', '#7cbd6b'], grass_side: ['grass_block_side'], dirt: ['dirt'],
  snow: ['snow'], snow_side: ['grass_block_snow'], stone: ['stone'], cobblestone: ['cobblestone'],
  mossy_cobblestone: ['mossy_cobblestone'], sand: ['sand'], gravel: ['gravel'], dirt_path: ['dirt_path_top'],
  oak_log: ['oak_log'], oak_log_top: ['oak_log_top'], birch_log: ['birch_log'], birch_log_top: ['birch_log_top'],
  spruce_log: ['spruce_log'], spruce_log_top: ['spruce_log_top'], oak_planks: ['oak_planks'],
  spruce_planks: ['spruce_planks'], birch_planks: ['birch_planks'], oak_leaves: ['oak_leaves', '#59ae30'],
  birch_leaves: ['birch_leaves', '#80a755'], spruce_leaves: ['spruce_leaves', '#619961'], glass: ['glass'],
  bricks: ['bricks'], stone_bricks: ['stone_bricks'], water: ['water_still', '#3f76e4'], lava: ['lava_still'],
  glowstone: ['glowstone'], lantern: ['glowstone'], white_wool: ['white_wool'], red_wool: ['red_wool'],
  blue_wool: ['blue_wool'], yellow_wool: ['yellow_wool'], green_wool: ['green_wool'], black_wool: ['black_wool'],
  orange_wool: ['orange_wool'], purple_wool: ['purple_wool'], pink_wool: ['pink_wool'], bookshelf: ['bookshelf'],
  table_top: ['crafting_table_top'], table_side: ['crafting_table_front'], cactus_side: ['cactus_side'],
  cactus_top: ['cactus_top'], coal_ore: ['coal_ore'], iron_ore: ['iron_ore'], gold_ore: ['gold_ore'],
  diamond_ore: ['diamond_ore'], emerald_ore: ['emerald_ore'], iron_block: ['iron_block'], gold_block: ['gold_block'],
  diamond_block: ['diamond_block'], hay_side: ['hay_block_side'], hay_top: ['hay_block_top'],
  pumpkin_side: ['pumpkin_side'], pumpkin_top: ['pumpkin_top'], obsidian: ['obsidian'], ice: ['ice'],
  farmland: ['farmland'], tall_grass: ['short_grass', '#7cbd6b', 'grass'], red_flower: ['poppy'],
  yellow_flower: ['dandelion'], blue_flower: ['cornflower'], white_flower: ['oxeye_daisy'], wheat: ['wheat_stage7'],
  fire: ['fire_0'], torch: ['torch'],
};

function loadImage(url) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = url;
  });
}

async function packTile(name, packUrl) {
  const m = PACK_MAP[name];
  if (!m) return null;
  const [file, tint, alt] = m;
  let img = await loadImage(`${packUrl}/${file}.png`);
  if (!img && alt) img = await loadImage(`${packUrl}/${alt}.png`);
  if (!img) return null;
  const c = tile();
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const s = img.width; // animierte Texturen sind vertikale Streifen -> erstes Bild
  ctx.drawImage(img, 0, 0, s, s, 0, 0, T, T);
  if (tint) {
    const d = ctx.getImageData(0, 0, T, T);
    const [tr, tg, tb] = hexToRgb(tint);
    for (let i = 0; i < d.data.length; i += 4) {
      d.data[i] = (d.data[i] * tr) / 255;
      d.data[i + 1] = (d.data[i + 1] * tg) / 255;
      d.data[i + 2] = (d.data[i + 2] * tb) / 255;
    }
    ctx.putImageData(d, 0, 0);
  }
  return c;
}

// Baut den Texturatlas. Gibt {texture, uv(name) -> [u0,v0,u1,v1]} zurück.
export async function buildAtlas(packUrl = null) {
  const names = Object.keys(TEX_RECIPES);
  const cols = 16;
  const rows = Math.ceil(names.length / cols);
  const canvas = document.createElement('canvas');
  canvas.width = cols * T;
  canvas.height = rows * T;
  const ctx = canvas.getContext('2d');
  const index = {};
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    let c = packUrl ? await packTile(name, packUrl) : null;
    if (!c) {
      c = tile();
      TEX_RECIPES[name](c.getContext('2d'), rngFor('tex', name));
    }
    const x = (i % cols) * T, y = ((i / cols) | 0) * T;
    ctx.drawImage(c, x, y);
    index[name] = [x, y];
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  const W = canvas.width, H = canvas.height, e = 0.01;
  const uv = (name) => {
    const p = index[name];
    if (!p) throw new Error('Unbekannte Textur: ' + name);
    return [(p[0] + e) / W, 1 - (p[1] + T - e) / H, (p[0] + T - e) / W, 1 - (p[1] + e) / H];
  };
  return { texture, uv, canvas };
}

// Kleine Pixel-Hilfen für Figuren/Gegenstände
export { hexToRgb, shade, noiseFill, px };
