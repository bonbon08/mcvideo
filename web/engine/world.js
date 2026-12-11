// Voxelwelt: Speicher, Gelände-Generierung pro Set und Mesh-Bau mit Ambient Occlusion.
import * as THREE from 'three';
import { BLOCK_ID, BLOCK_BY_ID } from './textures.js';
import { fbm, rngFor, hashStr, valueNoise } from './rng.js';
import { placeStructure, STRUCTURES } from './structures.js';

export const W = 80, H = 56, D = 80;
export const CX = 40, CZ = 40;

export class World {
  constructor() {
    this.data = new Uint8Array(W * H * D);
    this.stageY = 20;
    this.groups = []; // aufbaubare Strukturen: {id, blocks:[{x,y,z,b}], hidden}
  }
  inside(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < D;
  }
  get(x, y, z) {
    if (!this.inside(x, y, z)) return 0;
    return this.data[x + W * (z + D * y)];
  }
  set(x, y, z, b) {
    if (!this.inside(x, y, z)) return;
    this.data[x + W * (z + D * y)] = typeof b === 'string' ? BLOCK_ID[b] ?? 0 : b;
  }
  fill(x0, y0, z0, x1, y1, z1, b) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++)
        for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, z, b);
  }
  isSolid(x, y, z) {
    const b = BLOCK_BY_ID[this.get(x, y, z)];
    return !!b && (b.kind === 'solid' || b.kind === 'cutout' || b.kind === 'emissive');
  }
  blocksView(x, y, z) {
    const b = BLOCK_BY_ID[this.get(x, y, z)];
    return !!b && b.kind !== 'water' && b.kind !== 'cross';
  }
  isOpaque(x, y, z) {
    const b = BLOCK_BY_ID[this.get(x, y, z)];
    return !!b && (b.kind === 'solid' || b.kind === 'emissive');
  }
  // Boden unter (x,z): erste begehbare Stelle (2 Blöcke frei) ab knapp unter Bühnenhöhe
  groundAt(x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    const y0 = Math.max(1, this.stageY - 6);
    if (!this.isSolid(xi, y0 - 1, zi)) {
      for (let y = y0 - 1; y > 0; y--) if (this.isSolid(xi, y - 1, zi)) return y;
      return this.stageY;
    }
    for (let y = y0; y < H - 2; y++) {
      if (this.isSolid(xi, y - 1, zi) && !this.isSolid(xi, y, zi) && !this.isSolid(xi, y + 1, zi)) return y;
    }
    return this.stageY;
  }
  topAt(x, z) {
    for (let y = H - 1; y > 0; y--) if (this.isSolid(x, y, z)) return y;
    return 0;
  }
}

// ---------- Sets (Drehorte) ----------

const SETS = {
  plains: { surface: 'grass', amp: 5, scale: 0.035, trees: 0.012, treeKinds: ['oak', 'oak', 'birch'], flowers: 0.06, grass: 0.12 },
  forest: { surface: 'grass', amp: 6, scale: 0.04, trees: 0.06, treeKinds: ['oak', 'birch', 'oak', 'spruce'], flowers: 0.03, grass: 0.18 },
  village: { surface: 'grass', amp: 3, scale: 0.03, trees: 0.008, treeKinds: ['oak', 'birch'], flowers: 0.05, grass: 0.08, village: true },
  beach: { surface: 'sand', amp: 3, scale: 0.03, trees: 0.004, treeKinds: ['oak'], flowers: 0, grass: 0.02, water: 'south' },
  lake: { surface: 'grass', amp: 4, scale: 0.035, trees: 0.015, treeKinds: ['oak', 'birch'], flowers: 0.05, grass: 0.12, water: 'lake' },
  mountains: { surface: 'grass', amp: 22, scale: 0.03, trees: 0.01, treeKinds: ['spruce'], flowers: 0.01, grass: 0.06, snowLine: 34, rocky: true },
  snow: { surface: 'snowy_grass', amp: 5, scale: 0.035, trees: 0.02, treeKinds: ['spruce'], flowers: 0, grass: 0, snowy: true },
  desert: { surface: 'sand', amp: 4, scale: 0.03, trees: 0, treeKinds: [], flowers: 0, grass: 0, cactus: 0.008 },
  flat: { surface: 'grass', amp: 0, scale: 0.03, trees: 0, treeKinds: [], flowers: 0, grass: 0 },
  cave: { indoor: true },
  interior: { indoor: true },
};
export const SET_NAMES = Object.keys(SETS);
export const isIndoor = (set) => !!SETS[set]?.indoor;

function plantTree(world, x, y, z, kind, rnd) {
  const log = kind === 'birch' ? 'birch_log' : kind === 'spruce' ? 'spruce_log' : 'oak_log';
  const leaves = kind === 'birch' ? 'birch_leaves' : kind === 'spruce' ? 'spruce_leaves' : 'oak_leaves';
  if (kind === 'spruce') {
    const h = 6 + ((rnd() * 4) | 0);
    for (let i = 0; i < h; i++) world.set(x, y + i, z, log);
    let r = 0;
    for (let ly = y + h; ly >= y + 2; ly--) {
      const rr = Math.min(3, r);
      for (let dx = -rr; dx <= rr; dx++)
        for (let dz = -rr; dz <= rr; dz++) {
          if (Math.abs(dx) + Math.abs(dz) > rr + (rr > 1 ? 1 : 0)) continue;
          if (world.get(x + dx, ly, z + dz) === 0) world.set(x + dx, ly, z + dz, leaves);
        }
      r = (r + 1) % 4 === 0 ? 1 : r + 1;
    }
    world.set(x, y + h, z, leaves);
    world.set(x, y + h + 1, z, leaves);
    return;
  }
  const h = 4 + ((rnd() * 3) | 0);
  for (let i = 0; i < h; i++) world.set(x, y + i, z, log);
  for (let ly = y + h - 2; ly <= y + h + 1; ly++) {
    const r = ly >= y + h ? 1 : 2;
    for (let dx = -r; dx <= r; dx++)
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r && (rnd() < 0.6 || ly >= y + h)) continue;
        if (world.get(x + dx, ly, z + dz) === 0) world.set(x + dx, ly, z + dz, leaves);
      }
  }
}

function genTerrain(world, set, seed, occupied, vegetation = 'normal') {
  const veg = { none: 0, sparse: 0.3, normal: 1, dense: 2 }[vegetation] ?? 1;
  const cfg = { ...SETS[set] };
  cfg.trees *= veg; cfg.flowers *= Math.min(1, veg); cfg.grass *= Math.min(1, veg); if (cfg.cactus) cfg.cactus *= veg;
  const rnd = rngFor('terrain', seed);
  const base = 18;
  const heights = new Int16Array(W * D);
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++) {
      const dist = Math.hypot(x - CX, z - CZ);
      let n = fbm(x * cfg.scale, z * cfg.scale, seed, 4);
      let h = base + (n - 0.5) * 2 * cfg.amp;
      if (cfg.rocky) h = base + Math.pow(n, 1.6) * cfg.amp * 1.6 * Math.min(1, dist / 30);
      // Bühne in der Mitte flach halten
      const flat = Math.min(1, Math.max(0, (dist - 9) / 10));
      h = base + (h - base) * flat;
      if (cfg.water === 'south') h -= Math.max(0, (z - CZ - 8) * 0.35);
      if (cfg.water === 'lake') {
        const lx = CX + 16, lz = CZ - 10;
        const ld = Math.hypot(x - lx, z - lz) + (valueNoise(x * 0.2, z * 0.2, seed) - 0.5) * 6;
        if (ld < 12) h -= (12 - ld) * 0.5;
      }
      heights[x + z * W] = Math.round(h);
    }
  world.stageY = heights[CX + CZ * W] + 1;
  const waterLevel = base - 1;
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++) {
      const h = heights[x + z * W];
      for (let y = 0; y <= h; y++) {
        let b = 'stone';
        if (y >= h - 3) b = cfg.surface === 'sand' ? 'sand' : 'dirt';
        if (y === h) {
          b = cfg.surface;
          if (cfg.rocky && h > base + 6) b = 'stone';
          if (cfg.snowLine && h >= cfg.snowLine) b = 'snowy_grass';
          if (cfg.water && h < waterLevel + 1 && cfg.surface !== 'sand') b = 'sand';
        }
        if (y === 0) b = 'obsidian';
        world.set(x, y, z, b);
      }
      if (cfg.water) for (let y = h + 1; y <= waterLevel; y++) world.set(x, y, z, 'water');
    }
  // Pflanzen & Bäume
  const plantRnd = rngFor('plants', seed);
  for (let z = 2; z < D - 2; z++)
    for (let x = 2; x < W - 2; x++) {
      const h = heights[x + z * W];
      const top = BLOCK_BY_ID[world.get(x, h, z)]?.name;
      if (world.get(x, h + 1, z) !== 0) continue;
      const dist = Math.hypot(x - CX, z - CZ);
      if (occupied(x, z)) continue;
      const r = plantRnd();
      if (top === 'grass' || top === 'snowy_grass') {
        if (dist > 7 && r < cfg.trees && !occupied(x, z, 3)) {
          const kind = cfg.treeKinds[(plantRnd() * cfg.treeKinds.length) | 0];
          plantTree(world, x, h + 1, z, kind, plantRnd);
          continue;
        }
        if (top === 'grass') {
          const r2 = plantRnd();
          if (r2 < cfg.flowers * (dist < 6 ? 0.3 : 1)) {
            const f = ['red_flower', 'yellow_flower', 'blue_flower', 'white_flower'][(plantRnd() * 4) | 0];
            world.set(x, h + 1, z, f);
          } else if (r2 < cfg.flowers + cfg.grass * (dist < 5 ? 0.2 : 1)) world.set(x, h + 1, z, 'tall_grass');
        }
      }
      if (top === 'sand' && cfg.cactus && r < cfg.cactus && dist > 6) {
        const ch = 1 + ((plantRnd() * 3) | 0);
        for (let i = 1; i <= ch; i++) world.set(x, h + i, z, 'cactus');
      }
    }
}

function genCave(world, seed) {
  const rnd = rngFor('cave', seed);
  world.fill(0, 0, 0, W - 1, 40, D - 1, 'stone');
  world.stageY = 16;
  // Raum + Tunnel freiräumen
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++)
      for (let y = 10; y < 36; y++) {
        const n = (valueNoise(x * 0.15, z * 0.15 + y * 0.1, seed) - 0.5) * 4;
        const room = ((x - CX) / 13) ** 2 + ((z - CZ) / 11) ** 2 + ((y - 19) / 6.5) ** 2 < 1 + n * 0.08;
        const tunnel = Math.abs(z - CZ - Math.sin(x * 0.12) * 3) < 2.6 + n * 0.4 && y >= 16 && y < 21 + n;
        if ((room || tunnel) && y >= 16) world.set(x, y, z, 0);
      }
  for (let z = 0; z < D; z++)
    for (let x = 0; x < W; x++)
      for (let y = 2; y < 40; y++) {
        if (world.get(x, y, z) !== BLOCK_ID.stone) continue;
        const r = rnd();
        if (r < 0.012) world.set(x, y, z, 'coal_ore');
        else if (r < 0.017) world.set(x, y, z, 'iron_ore');
        else if (r < 0.0185) world.set(x, y, z, 'gold_ore');
        else if (r < 0.0192) world.set(x, y, z, 'diamond_ore');
        else if (r < 0.04) world.set(x, y, z, 'cobblestone');
        else if (r < 0.05) world.set(x, y, z, 'gravel');
      }
  // Fackeln an den Wänden (auf dem Boden neben Wänden)
  let placed = 0;
  for (let i = 0; i < 400 && placed < 7; i++) {
    const x = CX - 12 + ((rnd() * 24) | 0), z = CZ - 10 + ((rnd() * 20) | 0);
    const y = world.groundAt(x, z);
    if (world.get(x, y, z) !== 0) continue;
    const nearWall = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => world.isSolid(x + dx, y, z + dz));
    if (nearWall && Math.hypot(x - CX, z - CZ) > 4) { world.set(x, y, z, 'torch'); placed++; }
  }
  // kleiner Lavasee am Rand
  const lx = CX + 9, lz = CZ + 5;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -1; dz <= 1; dz++) world.set(lx + dx, 15, lz + dz, 'lava');
}

function genInterior(world, seed) {
  // Holzhaus-Raum 15x11, Außenwelt als flache Wiese
  world.fill(0, 0, 0, W - 1, 15, D - 1, 'dirt');
  world.fill(0, 16, 0, W - 1, 16, D - 1, 'grass');
  world.stageY = 17;
  const x0 = CX - 7, x1 = CX + 7, z0 = CZ - 5, z1 = CZ + 5, y0 = 16, y1 = 21;
  world.fill(x0, y0, z0, x1, y0, z1, 'oak_planks');
  for (let y = y0 + 1; y < y1; y++)
    for (let x = x0; x <= x1; x++)
      for (let z = z0; z <= z1; z++)
        if (x === x0 || x === x1 || z === z0 || z === z1) {
          const corner = (x === x0 || x === x1) && (z === z0 || z === z1);
          world.set(x, y, z, corner ? 'oak_log' : 'spruce_planks');
        }
  world.fill(x0, y1, z0, x1, y1, z1, 'spruce_planks');
  // Fenster
  for (const x of [CX - 4, CX - 3, CX + 3, CX + 4]) for (const y of [y0 + 2, y0 + 3]) { world.set(x, y, z0, 'glass'); world.set(x, y, z1, 'glass'); }
  for (const z of [CZ - 1, CZ, CZ + 1]) for (const y of [y0 + 2, y0 + 3]) world.set(x1, y, z, 'glass');
  // Tür
  world.set(x0, y0 + 1, CZ, 0); world.set(x0, y0 + 2, CZ, 0);
  // Möbel
  world.fill(x0 + 1, y0 + 1, z0 + 1, x0 + 4, y0 + 3, z0 + 1, 'bookshelf');
  world.set(x1 - 1, y0 + 1, z0 + 1, 'workbench');
  world.set(x1 - 2, y0 + 1, z0 + 1, 'pumpkin');
  world.set(x1 - 1, y0 + 1, z1 - 1, 'red_wool');
  world.set(x1 - 2, y0 + 1, z1 - 1, 'red_wool');
  world.set(x1 - 3, y0 + 1, z1 - 1, 'white_wool');
  world.set(CX + 1, y0 + 1, CZ - 3, 'oak_log');
  world.set(x0 + 1, y0 + 1, z1 - 1, 'lantern');
  world.set(x1 - 1, y0 + 2, CZ - 3, 'torch');
  world.set(CX - 3, y1 - 1, CZ, 'lantern');
  world.set(CX + 3, y1 - 1, CZ, 'lantern');
}

// Baut eine komplette Welt aus der Szenenbeschreibung
export function buildWorld(scene) {
  const world = new World();
  const set = SETS[scene.set] ? scene.set : 'plains';
  const seed = scene.seed ?? hashStr(scene.set || 'plains');
  const footprints = [];
  const occupied = (x, z, pad = 1) =>
    footprints.some((f) => x >= f.x0 - pad && x <= f.x1 + pad && z >= f.z0 - pad && z <= f.z1 + pad);

  // Fußabdrücke vorab, damit keine Bäume in Häusern wachsen
  const builds = [...(scene.build || [])];
  if (SETS[set].village && !scene.no_auto_village) {
    const auto = [
      { structure: 'house', at: [-11, -9], rot: 0 },
      { structure: 'house', at: [10, -10], rot: 0, style: 'stone' },
      { structure: 'house', at: [-12, 10], rot: 2, style: 'brick' },
      { structure: 'well', at: [0, -6] },
      { structure: 'farm', at: [11, 9] },
      { structure: 'lamp', at: [-4, 4] },
      { structure: 'lamp', at: [5, -3] },
    ];
    for (const a of auto) if (!builds.some((b) => Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]) < 7)) builds.push({ ...a, auto: true });
  }
  for (const b of builds) {
    const st = STRUCTURES[b.structure];
    if (st?.size) {
      const [sx, sz] = b.rot % 2 ? [st.size[1], st.size[0]] : st.size;
      const x = CX + Math.round(b.at[0]), z = CZ + Math.round(b.at[1]);
      footprints.push({ x0: x - (sx >> 1), x1: x + (sx >> 1), z0: z - (sz >> 1), z1: z + (sz >> 1) });
    }
  }
  if (SETS[set].village) footprints.push({ x0: CX - 2, x1: CX + 2, z0: CZ - 30, z1: CZ + 30 });

  if (set === 'cave') genCave(world, seed);
  else if (set === 'interior') genInterior(world, seed);
  else genTerrain(world, set, seed, occupied, scene.vegetation);

  if (SETS[set].village) {
    // Wege durchs Dorf
    for (let i = -30; i <= 30; i++)
      for (let w = -1; w <= 1; w++) {
        for (const [x, z] of [[CX + w, CZ + i], [CX + i, CZ + w]]) {
          const y = world.topAt(x, z);
          const nm = BLOCK_BY_ID[world.get(x, y, z)]?.name;
          if (nm === 'tall_grass' || nm?.endsWith('flower')) { world.set(x, y, z, 0); }
          const y2 = world.topAt(x, z);
          if (BLOCK_BY_ID[world.get(x, y2, z)]?.name === 'grass') world.set(x, y2, z, 'path');
        }
      }
  }

  for (const b of builds) placeBuild(world, b);
  return world;
}

function placeBuild(world, b) {
  const rnd = rngFor('build', JSON.stringify(b));
  const x = CX + Math.round(b.at?.[0] ?? 0), z = CZ + Math.round(b.at?.[1] ?? 0);
  // y bezieht sich auf die Bühnenhöhe (0 = Bühnenboden)
  if (!b.structure && (b.fill || b.block)) {
    const target = b.hidden ? newGroup(world, b) : null;
    const put = (px, py, pz, bl) => (target ? target.blocks.push({ x: px, y: py, z: pz, b: bl }) : world.set(px, py, pz, bl));
    if (b.fill) {
      const [x0, y0, z0, x1, y1, z1] = b.fill;
      for (let yy = Math.min(y0, y1); yy <= Math.max(y0, y1); yy++)
        for (let zz = Math.min(z0, z1); zz <= Math.max(z0, z1); zz++)
          for (let xx = Math.min(x0, x1); xx <= Math.max(x0, x1); xx++) {
            const edge = xx === x0 || xx === x1 || zz === z0 || zz === z1 || yy === y0 || yy === y1;
            if (b.hollow && !edge) put(CX + xx, world.stageY + yy, CZ + zz, 0);
            else put(CX + xx, world.stageY + yy, CZ + zz, b.block);
          }
    } else {
      const [bx, by, bz] = b.pos || [b.at?.[0] ?? 0, 0, b.at?.[1] ?? 0];
      put(CX + bx, world.stageY + by, CZ + bz, b.block);
    }
    return;
  }
  const st = STRUCTURES[b.structure];
  if (!st) return;
  const ground = b.y !== undefined ? world.stageY + b.y : world.groundAt(x, z);
  const blocks = [];
  placeStructure(b.structure, { ...b, rnd }, (dx, dy, dz, bl) => {
    // Rotation in 90°-Schritten
    let rx = dx, rz = dz;
    const r = ((b.rot || 0) % 4 + 4) % 4;
    if (r === 1) [rx, rz] = [-dz, dx];
    if (r === 2) [rx, rz] = [-dx, -dz];
    if (r === 3) [rx, rz] = [dz, -dx];
    blocks.push({ x: x + rx, y: ground + dy, z: z + rz, b: bl });
  });
  // Fundament + Platz freiräumen
  if (st.size) {
    const xs = blocks.map((p) => p.x), zs = blocks.map((p) => p.z);
    const minx = Math.min(...xs), maxx = Math.max(...xs), minz = Math.min(...zs), maxz = Math.max(...zs);
    for (let xx = minx; xx <= maxx; xx++)
      for (let zz = minz; zz <= maxz; zz++) {
        for (let yy = ground; yy < ground + 14; yy++) world.set(xx, yy, zz, 0);
        for (let yy = ground - 1; yy > ground - 8; yy--) {
          if (world.isOpaque(xx, yy, zz)) break;
          world.set(xx, yy, zz, yy === ground - 1 ? st.floor || 'dirt' : 'dirt');
        }
      }
  }
  if (b.hidden) {
    const g = newGroup(world, b);
    g.blocks.push(...blocks.filter((p) => p.b !== 0 && p.b !== 'air'));
  } else for (const p of blocks) world.set(p.x, p.y, p.z, p.b);
}

function newGroup(world, b) {
  const g = { id: b.id || `build${world.groups.length}`, blocks: [] };
  world.groups.push(g);
  return g;
}

// ---------- Meshing ----------

const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], tex: 'side', shade: 0.8 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], tex: 'side', shade: 0.8 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], tex: 'top', shade: 1.0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], tex: 'bottom', shade: 0.55 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], tex: 'side', shade: 0.9 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], tex: 'side', shade: 0.9 },
];
const AO = [0.42, 0.62, 0.8, 1.0];

function texFor(def, which) {
  if (def.all) return def.all;
  if (which === 'top') return def.top;
  if (which === 'bottom') return def.bottom || def.top;
  return def.side;
}

class GeoBuilder {
  constructor() {
    this.pos = []; this.nrm = []; this.uv = []; this.col = []; this.idx = [];
  }
  quad(verts, n, uvs, cols, flip) {
    const i = this.pos.length / 3;
    for (let k = 0; k < 4; k++) {
      this.pos.push(...verts[k]);
      this.nrm.push(...n);
      this.uv.push(...uvs[k]);
      this.col.push(cols[k], cols[k], cols[k]);
    }
    if (flip) this.idx.push(i + 1, i + 2, i + 3, i + 1, i + 3, i);
    else this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  build() {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

function faceUVs(uvr) {
  const [u0, v0, u1, v1] = uvr;
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
}

export function meshWorld(world, atlas, materials) {
  const geo = { solid: new GeoBuilder(), cutout: new GeoBuilder(), water: new GeoBuilder(), emissive: new GeoBuilder() };
  const lights = [];
  const occ = (x, y, z) => (world.isOpaque(x, y, z) ? 1 : 0);
  for (let y = 0; y < H; y++)
    for (let z = 0; z < D; z++)
      for (let x = 0; x < W; x++) {
        const id = world.get(x, y, z);
        if (!id) continue;
        const def = BLOCK_BY_ID[id];
        if (def.light) lights.push({ x: x + 0.5, y: y + 0.6, z: z + 0.5, color: def.light, name: def.name });
        if (def.kind === 'cross' || def.kind === 'emissive_cross') {
          crossQuads(def.kind === 'cross' ? geo.cutout : geo.emissive, x, y, z, atlas.uv(def.all), 1);
          continue;
        }
        if (def.kind === 'torch') {
          torchBox(geo.emissive, x, y, z, atlas.uv(def.all));
          continue;
        }
        const target = def.kind === 'water' ? geo.water : def.kind === 'cutout' ? geo.cutout : def.kind === 'emissive' ? geo.emissive : geo.solid;
        for (const f of FACES) {
          const nx = x + f.n[0], ny = y + f.n[1], nz = z + f.n[2];
          const nid = world.get(nx, ny, nz);
          const ndef = BLOCK_BY_ID[nid];
          if (def.kind === 'water') {
            if (ndef && (ndef.kind === 'water' || ndef.kind === 'solid' || ndef.kind === 'emissive')) continue;
          } else if (ndef && (ndef.kind === 'solid' || ndef.kind === 'emissive')) continue;
          else if (ndef && nid === id && def.name === 'glass') continue;
          const uvs = faceUVs(atlas.uv(texFor(def, f.tex)));
          const verts = [], cols = [];
          let aos = [];
          for (const c of f.c) {
            let vy = y + c[1];
            if (def.kind === 'water' && c[1] === 1 && BLOCK_BY_ID[world.get(x, y + 1, z)]?.kind !== 'water') vy -= 0.12;
            verts.push([x + c[0], vy, z + c[2]]);
            if (def.kind === 'emissive' || def.kind === 'water') { aos.push(3); continue; }
            // Ambient Occlusion: zwei Nachbarn + Ecke in der Ebene vor der Fläche
            const axes = [0, 1, 2].filter((a) => f.n[a] === 0);
            const s = axes.map((a) => (c[a] === 1 ? 1 : -1));
            const p = [nx, ny, nz];
            const o1 = [...p], o2 = [...p], o3 = [...p];
            o1[axes[0]] += s[0];
            o2[axes[1]] += s[1];
            o3[axes[0]] += s[0]; o3[axes[1]] += s[1];
            const s1 = occ(...o1), s2 = occ(...o2), cc = occ(...o3);
            aos.push(s1 && s2 ? 0 : 3 - (s1 + s2 + cc));
          }
          for (let k = 0; k < 4; k++) cols.push(AO[aos[k]] * (def.kind === 'emissive' ? 1 : f.shade));
          target.quad(verts, f.n, uvs, cols, aos[0] + aos[2] < aos[1] + aos[3]);
        }
      }
  const group = new THREE.Group();
  for (const [k, g] of Object.entries(geo)) {
    const bg = g.build();
    if (!bg) continue;
    const m = new THREE.Mesh(bg, materials[k]);
    m.castShadow = k !== 'water' && k !== 'emissive';
    m.receiveShadow = true;
    if (k === 'water') m.renderOrder = 2;
    group.add(m);
  }
  return { group, lights };
}

function crossQuads(gb, x, y, z, uvr, shade) {
  const uvs = faceUVs(uvr);
  const a = 0.15, b = 0.85;
  const c = [shade, shade, shade, shade];
  gb.quad([[x + a, y, z + a], [x + b, y, z + b], [x + b, y + 1, z + b], [x + a, y + 1, z + a]], [0.7, 0, -0.7], uvs, c);
  gb.quad([[x + b, y, z + b], [x + a, y, z + a], [x + a, y + 1, z + a], [x + b, y + 1, z + b]], [-0.7, 0, 0.7], uvs, c);
  gb.quad([[x + a, y, z + b], [x + b, y, z + a], [x + b, y + 1, z + a], [x + a, y + 1, z + b]], [0.7, 0, 0.7], uvs, c);
  gb.quad([[x + b, y, z + a], [x + a, y, z + b], [x + a, y + 1, z + b], [x + b, y + 1, z + a]], [-0.7, 0, -0.7], uvs, c);
}

function torchBox(gb, x, y, z, uvr) {
  // dünner Stab (2/16) mit Flamme oben; benutzt den mittleren Streifen der Fackeltextur
  const [u0, v0, u1, v1] = uvr;
  const du = (u1 - u0) / 16, dv = (v1 - v0) / 16;
  const uvs = [[u0 + 7 * du, v0], [u0 + 9 * du, v0], [u0 + 9 * du, v0 + 12 * dv], [u0 + 7 * du, v0 + 12 * dv]];
  const top = [[u0 + 7 * du, v0 + 10 * dv], [u0 + 9 * du, v0 + 10 * dv], [u0 + 9 * du, v0 + 12 * dv], [u0 + 7 * du, v0 + 12 * dv]];
  const s0 = 7 / 16, s1 = 9 / 16, h = 10 / 16;
  const one = [1, 1, 1, 1];
  const X0 = x + s0, X1 = x + s1, Z0 = z + s0, Z1 = z + s1, Y0 = y, Y1 = y + h;
  gb.quad([[X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1]], [1, 0, 0], uvs, one);
  gb.quad([[X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0]], [-1, 0, 0], uvs, one);
  gb.quad([[X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1]], [0, 0, 1], uvs, one);
  gb.quad([[X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0]], [0, 0, -1], uvs, one);
  gb.quad([[X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0]], [0, 1, 0], top, one);
}

// Aufbaubare Gruppen als Instanzen: pro Blocktyp ein InstancedMesh, Anzahl sichtbar = Fortschritt
export function makeBuildGroups(world, atlas, materials) {
  const out = [];
  for (const g of world.groups) {
    // Reihenfolge: von unten nach oben, innerhalb einer Schicht spiralförmig
    const blocks = g.blocks
      .map((b) => ({ ...b, id: typeof b.b === 'string' ? BLOCK_ID[b.b] : b.b }))
      .filter((b) => b.id)
      .sort((a, b) => a.y - b.y || Math.atan2(a.z - CZ, a.x - CX) - Math.atan2(b.z - CZ, b.x - CX));
    const byType = new Map();
    blocks.forEach((b, i) => {
      if (!byType.has(b.id)) byType.set(b.id, []);
      byType.get(b.id).push({ ...b, order: i });
    });
    const meshes = [];
    for (const [id, list] of byType) {
      const def = BLOCK_BY_ID[id];
      const box = blockGeometry(def, atlas);
      const mat = def.kind === 'cutout' || def.kind === 'cross' ? materials.cutout : def.kind === 'emissive' || def.kind === 'emissive_cross' || def.kind === 'torch' ? materials.emissive : def.kind === 'water' ? materials.water : materials.solid;
      const im = new THREE.InstancedMesh(box, mat, list.length);
      const m4 = new THREE.Matrix4();
      list.forEach((b, i) => {
        m4.makeTranslation(b.x + 0.5, b.y + 0.5, b.z + 0.5);
        im.setMatrixAt(i, m4);
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.count = 0;
      meshes.push({ im, orders: list.map((b) => b.order) });
    }
    const group = new THREE.Group();
    meshes.forEach((m) => group.add(m.im));
    out.push({
      id: g.id,
      group,
      total: blocks.length,
      setProgress(p) {
        const n = Math.floor(p * blocks.length + 1e-6);
        for (const m of meshes) {
          let c = 0;
          while (c < m.orders.length && m.orders[c] < n) c++;
          m.im.count = c;
        }
      },
    });
  }
  return out;
}

function blockGeometry(def, atlas) {
  const gb = new GeoBuilder();
  for (const f of FACES) {
    const uvs = faceUVs(atlas.uv(texFor(def, f.tex)));
    const verts = f.c.map((c) => [c[0] - 0.5, c[1] - 0.5, c[2] - 0.5]);
    const s = def.kind === 'emissive' ? 1 : f.shade;
    gb.quad(verts, f.n, uvs, [s, s, s, s]);
  }
  return gb.build();
}
