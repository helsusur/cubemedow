// Block + item registry and procedurally painted texture atlas (8x8 tiles of 16px).
const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, LOG: 5, LEAVES: 6, PLANKS: 7, BRICK: 8, GLASS: 9,
  COBBLE: 10, GRAVEL: 11, SNOW: 12, EMBER: 13, BASALT: 14, LUMEN: 15, MAGMA: 16, ASH: 17,
  NIGHTGLASS: 18, PEARL: 19, DEEPSTONE: 20, SUNORE: 21, PORTAL: 22,
  CLAYRED: 23, CLAYBLUE: 24, CLAYYELLOW: 25, CLAYWHITE: 26,
  WATER: 27, LAVA: 28, CACTUS: 29, GEMORE: 30, FURNACE: 31, TORCH: 32,
  CROP0: 33, CROP1: 34, CROP2: 35, FLOWER: 36, TALLGRASS: 37, FLAME: 38,
  WIRE0: 39, WIRE1: 40, LEVER0: 41, LEVER1: 42, LAMP0: 43, LAMP1: 44, THATCH: 45,
};
// Items (not placeable as blocks) use ids >= 100.
const I = { BLADE: 100, BREAD: 101, SEEDS: 102, MEAT: 103, RAWMEAT: 104 };
const ITEMS = {
  100: { name: 'Ember Blade', damage: 6 },
  101: { name: 'Bread', food: 6 },
  102: { name: 'Seeds' },
  103: { name: 'Roast Meat', food: 9 },
  104: { name: 'Raw Meat', food: 2 },
};

const ATLAS_N = 8, TILE = 16;
const BLOCKS = [null];
function defBlock(id, name, top, side, bottom, extra) {
  BLOCKS[id] = Object.assign({ name, top, side, bottom, hard: 0.6 }, extra || {});
}
defBlock(B.GRASS, 'Grass', 0, 1, 2, { hard: 0.5 });
defBlock(B.DIRT, 'Dirt', 2, 2, 2, { hard: 0.4 });
defBlock(B.STONE, 'Stone', 3, 3, 3, { hard: 1.5 });
defBlock(B.SAND, 'Sand', 4, 4, 4, { hard: 0.4 });
defBlock(B.LOG, 'Log', 6, 5, 6, { hard: 1.0 });
defBlock(B.LEAVES, 'Leaves', 7, 7, 7, { t: true, hard: 0.15 });
defBlock(B.PLANKS, 'Planks', 8, 8, 8, { hard: 0.8 });
defBlock(B.BRICK, 'Brick', 9, 9, 9, { hard: 1.4 });
defBlock(B.GLASS, 'Glass', 10, 10, 10, { t: true, hard: 0.3 });
defBlock(B.COBBLE, 'Cobble', 11, 11, 11, { hard: 1.5 });
defBlock(B.GRAVEL, 'Gravel', 12, 12, 12, { hard: 0.5 });
defBlock(B.SNOW, 'Snow', 13, 13, 13, { hard: 0.3 });
defBlock(B.EMBER, 'Emberstone', 14, 14, 14, { hard: 1.2 });
defBlock(B.BASALT, 'Basalt', 15, 15, 15, { hard: 1.8 });
defBlock(B.LUMEN, 'Lumen', 16, 16, 16, { glow: true, light: 0.9, hard: 0.5 });
defBlock(B.MAGMA, 'Magmastone', 17, 17, 17, { glow: true, light: 0.7, hard: 1.2 });
defBlock(B.ASH, 'Ashsand', 18, 18, 18, { hard: 0.4 });
defBlock(B.NIGHTGLASS, 'Nightglass', 19, 19, 19, { hard: 2.0 });
defBlock(B.PEARL, 'Pearlstone', 20, 20, 20, { hard: 1.2 });
defBlock(B.DEEPSTONE, 'Deepstone', 21, 21, 21, { unbreakable: true, noplace: true });
defBlock(B.SUNORE, 'Sun Ore', 22, 22, 22, { hard: 2.2 });
defBlock(B.PORTAL, 'Gate', 23, 23, 23, { t: true, nosolid: true, noplace: true });
defBlock(B.CLAYRED, 'Red Clay', 24, 24, 24);
defBlock(B.CLAYBLUE, 'Blue Clay', 25, 25, 25);
defBlock(B.CLAYYELLOW, 'Yellow Clay', 26, 26, 26);
defBlock(B.CLAYWHITE, 'White Clay', 27, 27, 27);
defBlock(B.WATER, 'Water', 28, 28, 28, { t: true, nosolid: true, liquid: true, noplace: true });
defBlock(B.LAVA, 'Lava', 29, 29, 29, { glow: true, light: 0.9, nosolid: true, liquid: true, damage: 2, noplace: true });
defBlock(B.CACTUS, 'Cactus', 31, 30, 31, { hard: 0.5 });
defBlock(B.GEMORE, 'Skygem Ore', 32, 32, 32, { hard: 2.6 });
defBlock(B.FURNACE, 'Furnace', 34, 33, 34, { hard: 1.6 });
defBlock(B.TORCH, 'Torch', 35, 35, 35, { cross: true, t: true, nosolid: true, glow: true, light: 1.0, hard: 0 });
defBlock(B.CROP0, 'Sprout', 36, 36, 36, { cross: true, t: true, nosolid: true, hard: 0, noplace: true });
defBlock(B.CROP1, 'Young Crop', 37, 37, 37, { cross: true, t: true, nosolid: true, hard: 0, noplace: true });
defBlock(B.CROP2, 'Ripe Crop', 38, 38, 38, { cross: true, t: true, nosolid: true, hard: 0, noplace: true });
defBlock(B.FLOWER, 'Flower', 39, 39, 39, { cross: true, t: true, nosolid: true, hard: 0 });
defBlock(B.TALLGRASS, 'Tall Grass', 40, 40, 40, { cross: true, t: true, nosolid: true, hard: 0, noplace: true });
defBlock(B.FLAME, 'Flame', 41, 41, 41, { cross: true, t: true, nosolid: true, glow: true, light: 0.9, damage: 1, hard: 0 });
defBlock(B.WIRE0, 'Spark Conduit', 42, 42, 42, { hard: 0.5 });
defBlock(B.WIRE1, 'Spark Conduit', 43, 43, 43, { glow: true, light: 0.5, hard: 0.5, noplace: true });
defBlock(B.LEVER0, 'Lever', 44, 44, 44, { hard: 0.5 });
defBlock(B.LEVER1, 'Lever', 45, 45, 45, { hard: 0.5, noplace: true });
defBlock(B.LAMP0, 'Lamp', 46, 46, 46, { hard: 0.5 });
defBlock(B.LAMP1, 'Lamp', 47, 47, 47, { glow: true, light: 1.0, hard: 0.5, noplace: true });
defBlock(B.THATCH, 'Thatch', 48, 48, 48, { hard: 0.4 });

const LIGHT = new Float32Array(256);
BLOCKS.forEach((d, id) => { if (d && d.light) LIGHT[id] = d.light; });

function isSolid(id) { if (id === B.AIR) return false; const d = BLOCKS[id]; return !(d && d.nosolid); }
function isOpaque(id) { if (id === B.AIR) return false; const d = BLOCKS[id]; return !!d && !d.t; }
function isLiquid(id) { const d = BLOCKS[id]; return !!d && !!d.liquid; }
function isReplaceable(id) { return id === B.AIR || id === B.TALLGRASS || isLiquid(id) || id === B.FLAME; }
function itemName(id) { return id >= 100 ? (ITEMS[id] ? ITEMS[id].name : '?') : (BLOCKS[id] ? BLOCKS[id].name : '?'); }
function validSlotId(id) { return id >= 100 ? !!ITEMS[id] : !!(BLOCKS[id] && !BLOCKS[id].noplace); }

// What breaking a block gives.
function dropFor(id) {
  switch (id) {
    case B.GRASS: return [[B.DIRT, 1]];
    case B.STONE: return [[B.COBBLE, 1]];
    case B.LEAVES: return Math.random() < 0.15 ? [[I.SEEDS, 1]] : [];
    case B.TALLGRASS: return Math.random() < 0.3 ? [[I.SEEDS, 1]] : [];
    case B.CROP0: case B.CROP1: return [[I.SEEDS, 1]];
    case B.CROP2: return [[I.BREAD, 1], [I.SEEDS, 1 + (Math.random() < 0.5 ? 1 : 0)]];
    case B.WIRE1: return [[B.WIRE0, 1]];
    case B.LEVER1: return [[B.LEVER0, 1]];
    case B.LAMP1: return [[B.LAMP0, 1]];
    case B.LAVA: case B.WATER: case B.PORTAL: case B.FLAME: case B.DEEPSTONE: return [];
    default: return [[id, 1]];
  }
}

// Crafting recipes: [output id, count, [[input id, count], ...]]
const RECIPES = [
  [B.PLANKS, 4, [[B.LOG, 1]]],
  [B.TORCH, 4, [[B.PLANKS, 1]]],
  [B.FURNACE, 1, [[B.COBBLE, 8]]],
  [I.BLADE, 1, [[B.PLANKS, 2], [B.COBBLE, 3]]],
  [I.BREAD, 1, [[I.SEEDS, 3]]],
  [B.WIRE0, 3, [[B.SUNORE, 1]]],
  [B.LEVER0, 1, [[B.PLANKS, 1], [B.COBBLE, 1]]],
  [B.LAMP0, 1, [[B.GLASS, 1], [B.SUNORE, 1]]],
  [B.BRICK, 2, [[B.CLAYRED, 1], [B.COBBLE, 1]]],
  [B.NIGHTGLASS, 2, [[B.GEMORE, 1], [B.COBBLE, 2]]],
];
// Furnace: held item -> result (needs a Log or Planks as fuel in survival)
const SMELT = {};
SMELT[B.SAND] = B.GLASS; SMELT[B.COBBLE] = B.STONE; SMELT[B.DIRT] = B.CLAYRED; SMELT[I.RAWMEAT] = I.MEAT; SMELT[B.GRAVEL] = B.SAND;

function drawItemIcon(g, id, s) {
  const u = s / 16, r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x * u, y * u, w * u, h * u); };
  if (id === I.BLADE) {
    for (let i = 0; i < 9; i++) { r(5 + i, 10 - i, 2, 2, i % 2 ? '#e8eef5' : '#c7d2de'); }
    r(3, 9, 5, 2, '#b8742a'); r(2, 11, 3, 3, '#6b4423'); r(10, 2, 3, 2, '#9b5d2e');
  } else if (id === I.BREAD) {
    r(3, 6, 10, 6, '#b97a3a'); r(4, 5, 8, 2, '#d99a55'); r(4, 11, 8, 2, '#8a5524'); r(6, 7, 1, 2, '#e8b878'); r(9, 8, 1, 2, '#e8b878');
  } else if (id === I.SEEDS) {
    [[4,5],[8,4],[11,7],[6,9],[9,11],[4,12]].forEach(([x, y]) => { r(x, y, 2, 2, '#7bb04a'); r(x, y, 1, 1, '#d8e08a'); });
  } else if (id === I.MEAT || id === I.RAWMEAT) {
    const c = id === I.MEAT ? ['#a4582a', '#7a3b18'] : ['#d8727a', '#a8444e'];
    r(4, 4, 8, 7, c[0]); r(3, 6, 10, 4, c[0]); r(5, 9, 6, 3, c[1]); r(11, 10, 3, 2, '#f2ead8'); r(13, 11, 2, 3, '#f2ead8');
  }
}

function makeAtlas() {
  const c = document.createElement('canvas');
  c.width = c.height = ATLAS_N * TILE;
  const g = c.getContext('2d');
  let s = 20260101;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const cl = (v) => Math.max(0, Math.min(255, v | 0));
  const put = (t, x, y, r, gg, b) => {
    g.fillStyle = `rgb(${cl(r)},${cl(gg)},${cl(b)})`;
    g.fillRect((t % ATLAS_N) * TILE + x, Math.floor(t / ATLAS_N) * TILE + y, 1, 1);
  };
  const clear = (t, x, y) => g.clearRect((t % ATLAS_N) * TILE + x, Math.floor(t / ATLAS_N) * TILE + y, 1, 1);
  const wipe = (t) => g.clearRect((t % ATLAS_N) * TILE, Math.floor(t / ATLAS_N) * TILE, TILE, TILE);
  const noisy = (t, base, v) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = (rnd() - 0.5) * v; put(t, x, y, base[0] + d, base[1] + d, base[2] + d);
    }
  };
  const speckle = (t, n, r, gg, b) => { for (let i = 0; i < n; i++) put(t, (rnd() * 16) | 0, (rnd() * 16) | 0, r, gg, b); };
  const rect = (t, x0, y0, w, h, r, gg, b) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(t, x, y, r, gg, b); };

  noisy(0, [88, 152, 62], 26);
  noisy(1, [124, 88, 58], 22);
  for (let x = 0; x < 16; x++) {
    const depth = 3 + ((rnd() * 3) | 0);
    for (let y = 0; y < depth; y++) { const d = (rnd() - 0.5) * 24; put(1, x, y, 88 + d, 152 + d, 62 + d); }
  }
  noisy(2, [124, 88, 58], 24);
  noisy(3, [128, 130, 136], 20); speckle(3, 26, 96, 98, 104);
  noisy(4, [221, 206, 150], 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const stripe = [0, 10, -6, 6][x % 4] + (rnd() - 0.5) * 12;
    put(5, x, y, 104 + stripe, 78 + stripe, 48 + stripe);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const dist = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    const ring = Math.floor(Math.hypot(x - 7.5, y - 7.5)) % 2, d = (rnd() - 0.5) * 10;
    if (dist > 5.5) put(6, x, y, 96 + d, 72 + d, 44 + d);
    else put(6, x, y, (ring ? 176 : 156) + d, (ring ? 142 : 124) + d, (ring ? 90 : 78) + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (rnd() < 0.14) { clear(7, x, y); continue; }
    const d = (rnd() - 0.5) * 50; put(7, x, y, 48 + d, 118 + d, 42 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const board = (y / 4) | 0, d = (rnd() - 0.5) * 14 + (board % 2 ? 6 : 0);
    if (y % 4 === 3) put(8, x, y, 120, 90, 52); else put(8, x, y, 176 + d, 138 + d, 86 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const row = (y / 4) | 0, mortar = (y % 4 === 3) || (x % 8 === (row % 2 ? 3 : 7));
    const d = (rnd() - 0.5) * 22;
    if (mortar) put(9, x, y, 190 + d / 2, 186 + d / 2, 178 + d / 2); else put(9, x, y, 156 + d, 72 + d, 60 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const edge = x === 0 || y === 0 || x === 15 || y === 15;
    const shine = (x === y && x > 2 && x < 8) || (x === y + 1 && x > 3 && x < 7);
    if (edge) put(10, x, y, 200, 232, 245); else if (shine) put(10, x, y, 235, 248, 255); else clear(10, x, y);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const row = (y / 5) | 0, off = (row % 2) * 2, gx = Math.floor((x + off) / 5);
    const cell = ((gx * 7 + row * 13) % 5) * 8 - 16, d = (rnd() - 0.5) * 16;
    const edge = ((x + off) % 5 === 0) || (y % 5 === 0);
    if (edge) put(11, x, y, 84 + d, 84 + d, 88 + d); else put(11, x, y, 128 + cell + d, 128 + cell + d, 132 + cell + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const k = rnd(), sh = k < 0.3 ? 90 : k < 0.7 ? 130 : 165, d = (rnd() - 0.5) * 20;
    put(12, x, y, sh + d, sh - 4 + d, sh - 10 + d);
  }
  noisy(13, [240, 244, 250], 10); speckle(13, 12, 205, 220, 240);
  noisy(14, [118, 44, 44], 26); speckle(14, 40, 66, 18, 24); speckle(14, 14, 170, 70, 50);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const col = (x % 4 === 0) ? -14 : 0, d = (rnd() - 0.5) * 14;
    put(15, x, y, 52 + col + d, 52 + col + d, 62 + col + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const inner = (x % 8 > 0 && x % 8 < 7 && y % 8 > 0 && y % 8 < 7), d = (rnd() - 0.5) * 18;
    if (inner) put(16, x, y, 255, 238 + d, 168 + d); else put(16, x, y, 226 + d, 160 + d, 64 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const v = Math.sin(x * 0.9 + 1) + Math.sin(y * 0.8) + Math.sin((x + y) * 0.55), d = (rnd() - 0.5) * 20;
    if (v > 1.15) put(17, x, y, 255, 120 + rnd() * 90, 20 + d); else put(17, x, y, 62 + d, 26 + d / 2, 20 + d / 2);
  }
  noisy(18, [108, 100, 96], 22); speckle(18, 20, 150, 142, 136);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const streak = ((x + y) % 9 < 2) ? 26 : 0, d = (rnd() - 0.5) * 10;
    put(19, x, y, 24 + streak + d, 14 + streak * 0.4 + d, 44 + streak * 2 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const line = (x % 8 === 0 || y % 8 === 0) ? -24 : 0, d = (rnd() - 0.5) * 8;
    put(20, x, y, 236 + line + d, 233 + line + d, 224 + line + d);
  }
  noisy(21, [40, 40, 46], 26); speckle(21, 24, 24, 24, 28);
  noisy(22, [128, 130, 136], 20);
  for (let i = 0; i < 7; i++) {
    const ox = 1 + ((rnd() * 13) | 0), oy = 1 + ((rnd() * 13) | 0);
    for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) put(22, ox + dx, oy + dy, 236 - rnd() * 30, 196 - rnd() * 30, 58);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (rnd() < 0.16) { clear(23, x, y); continue; }
    const v = Math.sin(x * 0.7 + y * 0.35) + Math.cos(y * 0.8 - x * 0.25);
    put(23, x, y, 120 + v * 40, 40 + v * 14, 200 + v * 30);
  }
  noisy(24, [176, 70, 56], 12); noisy(25, [60, 90, 170], 12); noisy(26, [224, 180, 56], 12); noisy(27, [232, 230, 226], 10);
  // 28 water, 29 lava
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const w = Math.sin(x * 0.6 + y * 0.3) * 8 + (rnd() - 0.5) * 8; put(28, x, y, 50 + w, 110 + w, 200 + w);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const v = Math.sin(x * 0.7 + y * 0.5) + Math.sin(y * 0.9 - x * 0.2); put(29, x, y, 235 + v * 10, 90 + v * 30 + rnd() * 20, 18);
  }
  // 30 cactus side, 31 cactus top
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const d = (rnd() - 0.5) * 14, rib = (x % 5 === 2) ? -22 : 0; put(30, x, y, 56 + rib + d, 128 + rib + d, 58 + rib + d);
    put(31, x, y, 70 + d, 140 + d, 70 + d);
  }
  speckle(30, 14, 230, 230, 200); rect(31, 2, 2, 12, 12, 52, 118, 54);
  // 32 gem ore
  noisy(32, [128, 130, 136], 20);
  for (let i = 0; i < 6; i++) {
    const ox = 1 + ((rnd() * 12) | 0), oy = 1 + ((rnd() * 12) | 0);
    for (let dx = 0; dx < 3; dx++) for (let dy = 0; dy < 2; dy++) put(32, ox + dx, oy + dy, 70 + rnd() * 30, 220 - rnd() * 30, 230 - rnd() * 20);
  }
  // 33 furnace side, 34 furnace top
  noisy(33, [112, 114, 120], 16);
  rect(33, 4, 6, 8, 6, 28, 28, 32); rect(33, 5, 7, 6, 4, 230, 120, 30); rect(33, 6, 8, 4, 2, 255, 210, 90); rect(33, 4, 3, 8, 1, 70, 70, 76);
  noisy(34, [108, 110, 116], 16); rect(34, 4, 4, 8, 8, 40, 40, 46);
  // 35 torch (transparent bg)
  wipe(35); rect(35, 7, 6, 2, 9, 110, 78, 44); rect(35, 6, 3, 4, 3, 255, 170, 40); rect(35, 7, 2, 2, 1, 255, 235, 140); rect(35, 7, 4, 2, 2, 255, 240, 170);
  // 36-38 crops, 39 flower, 40 tallgrass, 41 flame (transparent bg)
  [36, 37, 38].forEach((t, k) => {
    wipe(t);
    const hgt = [4, 9, 13][k];
    for (const cx of [3, 7, 11]) {
      for (let y = 0; y < hgt; y++) put(t, cx, 15 - y, 70 + k * 14, 150 + k * 6, 50);
      if (k === 2) { put(t, cx - 1, 15 - hgt, 220, 190, 70); put(t, cx, 15 - hgt, 235, 205, 90); put(t, cx + 1, 15 - hgt, 220, 190, 70); put(t, cx, 14 - hgt, 235, 205, 90); }
      else if (k === 1) { put(t, cx - 1, 15 - hgt + 2, 80, 170, 60); put(t, cx + 1, 15 - hgt + 3, 80, 170, 60); }
    }
  });
  wipe(39); for (let y = 8; y < 16; y++) put(39, 8, y, 60, 140, 50);
  [[8, 6, 230, 70, 90], [7, 7, 230, 70, 90], [9, 7, 230, 70, 90], [8, 8, 230, 70, 90], [8, 7, 250, 220, 80], [4, 11, 240, 220, 90], [4, 10, 230, 120, 200], [3, 11, 230, 120, 200], [5, 11, 230, 120, 200], [4, 12, 230, 120, 200]]
    .forEach(([x, y, r, gg, b]) => put(39, x, y, r, gg, b));
  for (let y = 12; y < 16; y++) put(39, 4, y, 60, 140, 50);
  wipe(40); for (const cx of [3, 6, 9, 12]) for (let y = 0; y < 7 + (cx % 5); y++) put(40, cx + (y > 5 ? 1 : 0), 15 - y, 80 + rnd() * 30, 160 + rnd() * 30, 56);
  wipe(41);
  for (let y = 0; y < 14; y++) for (let x = 0; x < 16; x++) {
    const half = Math.max(0, 6 - y * 0.45 + Math.sin(y * 0.9) * 1.2);
    if (Math.abs(x - 7.5) < half) { const k = y / 14; put(41, x, 15 - y, 255, 230 - k * 130, 60 - k * 40); }
  }
  // 42/43 conduit off/on, 44/45 lever off/on, 46/47 lamp off/on, 48 thatch
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const d = (rnd() - 0.5) * 10;
    put(42, x, y, 70 + d, 74 + d, 86 + d); put(43, x, y, 90 + d, 80 + d, 120 + d);
    put(44, x, y, 112 + d, 114 + d, 120 + d); put(45, x, y, 112 + d, 114 + d, 120 + d);
    put(46, x, y, 120 + d, 100 + d, 70 + d); put(47, x, y, 255, 236 + d, 150 + d);
    put(48, x, y, 196 + d, 166 + d, 70 + d + ((x + y * 2) % 4 === 0 ? -30 : 0));
  }
  rect(42, 6, 0, 4, 16, 50, 52, 64); rect(42, 0, 6, 16, 4, 50, 52, 64);
  rect(43, 6, 0, 4, 16, 190, 130, 255); rect(43, 0, 6, 16, 4, 190, 130, 255);
  rect(44, 7, 9, 2, 6, 60, 60, 66); rect(44, 6, 4, 2, 6, 180, 60, 60); rect(44, 5, 3, 4, 2, 200, 80, 80);
  rect(45, 7, 9, 2, 6, 60, 60, 66); rect(45, 9, 4, 2, 6, 80, 200, 90); rect(45, 8, 3, 4, 2, 110, 230, 120);
  rect(46, 3, 3, 10, 10, 90, 76, 52); rect(46, 4, 4, 8, 8, 150, 130, 90);
  rect(47, 3, 3, 10, 10, 255, 255, 200);
  return c;
}
