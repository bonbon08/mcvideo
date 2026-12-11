// Fertige Bauwerke. Jede Funktion ruft put(dx, dy, dz, block) relativ zum Ankerpunkt auf (dy=0 = Boden).

const STYLES = {
  oak: { wall: 'oak_planks', frame: 'oak_log', roof: 'spruce_planks', floor: 'oak_planks' },
  stone: { wall: 'cobblestone', frame: 'oak_log', roof: 'spruce_planks', floor: 'stone_bricks' },
  brick: { wall: 'bricks', frame: 'stone_bricks', roof: 'spruce_planks', floor: 'oak_planks' },
  birch: { wall: 'birch_planks', frame: 'birch_log', roof: 'oak_planks', floor: 'birch_planks' },
};

export const STRUCTURES = {
  house: { size: [9, 7], desc: 'Kleines Haus mit Satteldach, Tür (Richtung +z bei rot 0), Fenstern. style: oak|stone|brick|birch' },
  tower: { size: [7, 7], desc: 'Steinturm mit Zinnen, ca. 12 Blöcke hoch' },
  well: { size: [5, 5], desc: 'Dorfbrunnen mit Wasser und Dach' },
  farm: { size: [9, 7], desc: 'Weizenfeld mit Wasserrinne und Zaun aus Holzstämmen' },
  campfire: { size: [3, 3], desc: 'Lagerfeuer mit Sitzstämmen (leuchtet nachts)' },
  lamp: { desc: 'Laternenpfahl' },
  tree: { desc: 'Einzelner Baum. kind: oak|birch|spruce' },
  big_tree: { size: [7, 7], desc: 'Großer alter Baum' },
  tent: { size: [5, 5], desc: 'Zelt aus Wolle. color: red|blue|yellow|green|white' },
  bridge: { desc: 'Holzbrücke entlang x. length (Standard 9)' },
  portal_frame: { size: [4, 1], desc: 'Dunkler Steinrahmen (Tor), innen leer' },
  statue: { size: [3, 3], desc: 'Kleine Goldstatue auf Sockel' },
  ruins: { size: [9, 9], desc: 'Bemooste Ruinenmauern' },
  pond: { size: [7, 7], desc: 'Kleiner Teich' },
  table: { desc: 'Werkbank/Tisch-Block' },
  chest_pile: { desc: 'Ein paar Kisten/Heuballen als Deko' },
  pillar: { desc: 'Säule, height (Standard 4), block' },
  wall: { desc: 'Mauer entlang x, length/height/block' },
};

export function placeStructure(name, opts, put) {
  const rnd = opts.rnd;
  const S = STYLES[opts.style] || STYLES.oak;
  switch (name) {
    case 'house': {
      const hx = 4, hz = 3, wallH = 4;
      for (let x = -hx; x <= hx; x++)
        for (let z = -hz; z <= hz; z++) {
          put(x, -1, z, S.floor);
          for (let y = 0; y < wallH; y++) {
            const edge = Math.abs(x) === hx || Math.abs(z) === hz;
            const corner = Math.abs(x) === hx && Math.abs(z) === hz;
            if (!edge) { put(x, y, z, 0); continue; }
            let b = corner ? S.frame : S.wall;
            if (!corner && y >= 1 && y <= 2 && ((Math.abs(z) === hz && Math.abs(x) === 2) || (Math.abs(x) === hx && z === 0))) b = 'glass';
            if (z === hz && x === 0 && y <= 1) b = 0; // Tür
            put(x, y, z, b);
          }
        }
      // Satteldach entlang x
      for (let s = 0; s <= hz + 1; s++) {
        const y = wallH + s;
        for (let x = -hx - 1; x <= hx + 1; x++) {
          for (const z of [hz + 1 - s, -(hz + 1 - s)]) put(x, y - 1, z, S.roof);
        }
        if (s <= hz)
          for (const x of [-hx, hx]) for (let z = -(hz - s); z <= hz - s; z++) put(x, y, z, S.wall);
      }
      for (let x = -hx - 1; x <= hx + 1; x++) put(x, wallH + hz, 0, S.roof);
      put(0, 2, hz + 1, 'torch');
      put(-hx + 1, 0, -hz + 1, 'workbench');
      put(hx - 1, 0, -hz + 1, 'bookshelf');
      put(hx - 1, 0, hz - 1, 'red_wool');
      put(0, wallH - 1, 0, 'lantern');
      break;
    }
    case 'tower': {
      const r = 3, h = 11;
      for (let y = -1; y <= h; y++)
        for (let x = -r; x <= r; x++)
          for (let z = -r; z <= r; z++) {
            const edge = Math.abs(x) === r || Math.abs(z) === r;
            if (y === -1 || y === h - 1) put(x, y, z, 'stone_bricks');
            else if (y === h) { if (edge && (x + z) % 2 === 0) put(x, y, z, 'stone_bricks'); }
            else if (edge) put(x, y, z, rnd() < 0.15 ? 'mossy_cobblestone' : 'stone_bricks');
            else put(x, y, z, 0);
          }
      put(0, 0, r, 0); put(0, 1, r, 0);
      for (const y of [4, 7]) { put(r, y, 0, 'glass'); put(-r, y, 0, 'glass'); put(0, y, -r, 'glass'); }
      put(0, h, 0, 'lantern');
      break;
    }
    case 'well': {
      for (let x = -2; x <= 2; x++)
        for (let z = -2; z <= 2; z++) {
          const edge = Math.abs(x) === 2 || Math.abs(z) === 2;
          put(x, -1, z, 'cobblestone');
          put(x, 0, z, edge ? 'cobblestone' : 'water');
        }
      for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { put(x, 1, z, 'oak_log'); put(x, 2, z, 'oak_log'); }
      for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) put(x, 3, z, Math.abs(x) + Math.abs(z) < 3 ? 'spruce_planks' : 'cobblestone');
      put(0, 4, 0, 'spruce_planks');
      break;
    }
    case 'farm': {
      for (let x = -4; x <= 4; x++)
        for (let z = -3; z <= 3; z++) {
          const edge = Math.abs(x) === 4 || Math.abs(z) === 3;
          if (edge) { put(x, -1, z, 'oak_log'); continue; }
          if (x === 0) { put(x, -1, z, 'water'); continue; }
          put(x, -1, z, 'farmland');
          put(x, 0, z, 'wheat');
        }
      put(4, 0, 3, 'hay'); put(4, 1, 3, 'hay'); put(-4, 0, -3, 'pumpkin');
      break;
    }
    case 'campfire': {
      put(0, -1, 0, 'cobblestone');
      put(0, 0, 0, 'fire');
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x, -1, z, 'cobblestone');
      break;
    }
    case 'lamp': {
      put(0, 0, 0, 'cobblestone');
      put(0, 1, 0, 'oak_log');
      put(0, 2, 0, 'oak_log');
      put(0, 3, 0, 'lantern');
      break;
    }
    case 'tree':
    case 'big_tree': {
      const kind = opts.kind || 'oak';
      const big = name === 'big_tree';
      const log = kind === 'birch' ? 'birch_log' : kind === 'spruce' ? 'spruce_log' : 'oak_log';
      const leaves = kind === 'birch' ? 'birch_leaves' : kind === 'spruce' ? 'spruce_leaves' : 'oak_leaves';
      const h = big ? 9 : 5;
      for (let y = 0; y < h; y++) {
        put(0, y, 0, log);
        if (big) { put(1, y, 0, log); put(0, y, 1, log); put(1, y, 1, log); }
      }
      const R = big ? 4 : 2;
      for (let y = h - (big ? 4 : 2); y <= h + 1; y++) {
        const r = y > h ? R - 1 : R;
        for (let x = -r; x <= r + (big ? 1 : 0); x++)
          for (let z = -r; z <= r + (big ? 1 : 0); z++) {
            if (x * x + z * z > r * r + 1 && rnd() < 0.7) continue;
            if (Math.abs(x) <= (big ? 1 : 0) && Math.abs(z) <= (big ? 1 : 0) && y < h) continue;
            put(x, y, z, leaves);
          }
      }
      break;
    }
    case 'tent': {
      const col = (opts.color || 'red') + '_wool';
      for (let s = 0; s < 3; s++)
        for (let z = -2; z <= 2; z++) {
          put(-2 + s, s, z, col);
          put(2 - s, s, z, col);
        }
      for (let z = -2; z <= 2; z++) put(0, 2, z, col);
      put(0, 0, -2, col); put(-1, 0, -2, col); put(1, 0, -2, col); put(0, 1, -2, col);
      break;
    }
    case 'bridge': {
      const len = opts.length || 9;
      for (let x = -(len >> 1); x <= len >> 1; x++) {
        for (let z = -1; z <= 1; z++) put(x, -1, z, 'spruce_planks');
        if (x % 3 === 0) { put(x, 0, -1, 'oak_log'); put(x, 0, 1, 'oak_log'); put(x, 1, -1, 'torch'); }
      }
      break;
    }
    case 'portal_frame': {
      for (let x = -2; x <= 1; x++) for (let y = 0; y <= 4; y++) {
        const edge = x === -2 || x === 1 || y === 0 || y === 4;
        put(x, y, 0, edge ? 'obsidian' : 0);
      }
      break;
    }
    case 'statue': {
      for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) put(x, 0, z, 'stone_bricks');
      put(0, 1, 0, 'gold_block'); put(0, 2, 0, 'gold_block'); put(0, 3, 0, 'gold_block');
      put(-1, 2, 0, 'gold_block'); put(1, 2, 0, 'gold_block');
      break;
    }
    case 'ruins': {
      for (let x = -4; x <= 4; x++)
        for (let z = -4; z <= 4; z++) {
          const edge = Math.abs(x) === 4 || Math.abs(z) === 4;
          put(x, -1, z, rnd() < 0.3 ? 'mossy_cobblestone' : 'stone_bricks');
          if (!edge) continue;
          const h = 1 + ((rnd() * 4) | 0);
          for (let y = 0; y < h; y++) put(x, y, z, rnd() < 0.4 ? 'mossy_cobblestone' : 'cobblestone');
        }
      break;
    }
    case 'pond': {
      for (let x = -3; x <= 3; x++)
        for (let z = -3; z <= 3; z++) {
          const d = x * x + z * z;
          if (d > 10) continue;
          put(x, -1, z, 'water');
          if (d < 5) put(x, -2, z, 'water');
          put(x, -3, z, 'sand');
        }
      break;
    }
    case 'table':
      put(0, 0, 0, 'workbench');
      break;
    case 'chest_pile':
      put(0, 0, 0, 'hay'); put(1, 0, 0, 'pumpkin'); put(0, 1, 0, 'hay'); put(0, 0, 1, 'oak_planks');
      break;
    case 'pillar': {
      const h = opts.height || 4;
      for (let y = 0; y < h; y++) put(0, y, 0, opts.block || 'stone_bricks');
      break;
    }
    case 'wall': {
      const len = opts.length || 7, h = opts.height || 3;
      for (let x = -(len >> 1); x <= len >> 1; x++) for (let y = 0; y < h; y++) put(x, y, 0, opts.block || 'cobblestone');
      break;
    }
  }
}
