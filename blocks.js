// Block registry and procedurally painted texture atlas (8x8 tiles of 16px).
const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, LOG: 5, LEAVES: 6, PLANKS: 7, BRICK: 8, GLASS: 9,
  COBBLE: 10, GRAVEL: 11, SNOW: 12, EMBER: 13, BASALT: 14, LUMEN: 15, MAGMA: 16, ASH: 17,
  NIGHTGLASS: 18, PEARL: 19, DEEPSTONE: 20, SUNORE: 21, PORTAL: 22,
  CLAYRED: 23, CLAYBLUE: 24, CLAYYELLOW: 25, CLAYWHITE: 26,
};

const ATLAS_N = 8, TILE = 16;
const BLOCKS = [null];
function defBlock(id, name, top, side, bottom, extra) {
  BLOCKS[id] = Object.assign({ name, top, side, bottom }, extra || {});
}
defBlock(B.GRASS, 'Grass', 0, 1, 2);
defBlock(B.DIRT, 'Dirt', 2, 2, 2);
defBlock(B.STONE, 'Stone', 3, 3, 3);
defBlock(B.SAND, 'Sand', 4, 4, 4);
defBlock(B.LOG, 'Log', 6, 5, 6);
defBlock(B.LEAVES, 'Leaves', 7, 7, 7, { t: true });
defBlock(B.PLANKS, 'Planks', 8, 8, 8);
defBlock(B.BRICK, 'Brick', 9, 9, 9);
defBlock(B.GLASS, 'Glass', 10, 10, 10, { t: true });
defBlock(B.COBBLE, 'Cobble', 11, 11, 11);
defBlock(B.GRAVEL, 'Gravel', 12, 12, 12);
defBlock(B.SNOW, 'Snow', 13, 13, 13);
defBlock(B.EMBER, 'Emberstone', 14, 14, 14);
defBlock(B.BASALT, 'Basalt', 15, 15, 15);
defBlock(B.LUMEN, 'Lumen', 16, 16, 16, { glow: true });
defBlock(B.MAGMA, 'Magmastone', 17, 17, 17, { glow: true });
defBlock(B.ASH, 'Ashsand', 18, 18, 18);
defBlock(B.NIGHTGLASS, 'Nightglass', 19, 19, 19);
defBlock(B.PEARL, 'Pearlstone', 20, 20, 20);
defBlock(B.DEEPSTONE, 'Deepstone', 21, 21, 21, { unbreakable: true, noplace: true });
defBlock(B.SUNORE, 'Sun Ore', 22, 22, 22);
defBlock(B.PORTAL, 'Gate', 23, 23, 23, { t: true, noplace: true });
defBlock(B.CLAYRED, 'Red Clay', 24, 24, 24);
defBlock(B.CLAYBLUE, 'Blue Clay', 25, 25, 25);
defBlock(B.CLAYYELLOW, 'Yellow Clay', 26, 26, 26);
defBlock(B.CLAYWHITE, 'White Clay', 27, 27, 27);

function isSolid(id) { return id !== B.AIR && id !== B.PORTAL; }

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
  const noisy = (t, base, v) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = (rnd() - 0.5) * v; put(t, x, y, base[0] + d, base[1] + d, base[2] + d);
    }
  };
  const speckle = (t, n, r, gg, b) => { for (let i = 0; i < n; i++) put(t, (rnd() * 16) | 0, (rnd() * 16) | 0, r, gg, b); };

  noisy(0, [88, 152, 62], 26);                                   // 0 grass top
  noisy(1, [124, 88, 58], 22);                                   // 1 grass side
  for (let x = 0; x < 16; x++) {
    const depth = 3 + ((rnd() * 3) | 0);
    for (let y = 0; y < depth; y++) { const d = (rnd() - 0.5) * 24; put(1, x, y, 88 + d, 152 + d, 62 + d); }
  }
  noisy(2, [124, 88, 58], 24);                                   // 2 dirt
  noisy(3, [128, 130, 136], 20); speckle(3, 26, 96, 98, 104);    // 3 stone
  noisy(4, [221, 206, 150], 16);                                 // 4 sand
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 5 log side
    const stripe = [0, 10, -6, 6][x % 4] + (rnd() - 0.5) * 12;
    put(5, x, y, 104 + stripe, 78 + stripe, 48 + stripe);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 6 log top
    const dist = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    const ring = Math.floor(Math.hypot(x - 7.5, y - 7.5)) % 2, d = (rnd() - 0.5) * 10;
    if (dist > 5.5) put(6, x, y, 96 + d, 72 + d, 44 + d);
    else put(6, x, y, (ring ? 176 : 156) + d, (ring ? 142 : 124) + d, (ring ? 90 : 78) + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 7 leaves
    if (rnd() < 0.14) { clear(7, x, y); continue; }
    const d = (rnd() - 0.5) * 50; put(7, x, y, 48 + d, 118 + d, 42 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 8 planks
    const board = (y / 4) | 0, d = (rnd() - 0.5) * 14 + (board % 2 ? 6 : 0);
    if (y % 4 === 3) put(8, x, y, 120, 90, 52); else put(8, x, y, 176 + d, 138 + d, 86 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 9 brick
    const row = (y / 4) | 0, mortar = (y % 4 === 3) || (x % 8 === (row % 2 ? 3 : 7));
    const d = (rnd() - 0.5) * 22;
    if (mortar) put(9, x, y, 190 + d / 2, 186 + d / 2, 178 + d / 2); else put(9, x, y, 156 + d, 72 + d, 60 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 10 glass
    const edge = x === 0 || y === 0 || x === 15 || y === 15;
    const shine = (x === y && x > 2 && x < 8) || (x === y + 1 && x > 3 && x < 7);
    if (edge) put(10, x, y, 200, 232, 245); else if (shine) put(10, x, y, 235, 248, 255); else clear(10, x, y);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 11 cobble
    const row = (y / 5) | 0, off = (row % 2) * 2, gx = Math.floor((x + off) / 5);
    const cell = ((gx * 7 + row * 13) % 5) * 8 - 16, d = (rnd() - 0.5) * 16;
    const edge = ((x + off) % 5 === 0) || (y % 5 === 0);
    if (edge) put(11, x, y, 84 + d, 84 + d, 88 + d); else put(11, x, y, 128 + cell + d, 128 + cell + d, 132 + cell + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 12 gravel
    const k = rnd(), sh = k < 0.3 ? 90 : k < 0.7 ? 130 : 165, d = (rnd() - 0.5) * 20;
    put(12, x, y, sh + d, sh - 4 + d, sh - 10 + d);
  }
  noisy(13, [240, 244, 250], 10); speckle(13, 12, 205, 220, 240); // 13 snow
  noisy(14, [118, 44, 44], 26); speckle(14, 40, 66, 18, 24); speckle(14, 14, 170, 70, 50); // 14 emberstone
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 15 basalt
    const col = (x % 4 === 0) ? -14 : 0, d = (rnd() - 0.5) * 14;
    put(15, x, y, 52 + col + d, 52 + col + d, 62 + col + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 16 lumen (glow)
    const inner = (x % 8 > 0 && x % 8 < 7 && y % 8 > 0 && y % 8 < 7), d = (rnd() - 0.5) * 18;
    if (inner) put(16, x, y, 255, 238 + d, 168 + d); else put(16, x, y, 226 + d, 160 + d, 64 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 17 magmastone (glow)
    const v = Math.sin(x * 0.9 + 1) + Math.sin(y * 0.8) + Math.sin((x + y) * 0.55), d = (rnd() - 0.5) * 20;
    if (v > 1.15) put(17, x, y, 255, 120 + rnd() * 90, 20 + d); else put(17, x, y, 62 + d, 26 + d / 2, 20 + d / 2);
  }
  noisy(18, [108, 100, 96], 22); speckle(18, 20, 150, 142, 136); // 18 ashsand
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 19 nightglass
    const streak = ((x + y) % 9 < 2) ? 26 : 0, d = (rnd() - 0.5) * 10;
    put(19, x, y, 24 + streak + d, 14 + streak * 0.4 + d, 44 + streak * 2 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 20 pearlstone
    const line = (x % 8 === 0 || y % 8 === 0) ? -24 : 0, d = (rnd() - 0.5) * 8;
    put(20, x, y, 236 + line + d, 233 + line + d, 224 + line + d);
  }
  noisy(21, [40, 40, 46], 26); speckle(21, 24, 24, 24, 28);      // 21 deepstone
  noisy(22, [128, 130, 136], 20);                                // 22 sun ore
  for (let i = 0; i < 7; i++) {
    const ox = 1 + ((rnd() * 13) | 0), oy = 1 + ((rnd() * 13) | 0);
    for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) put(22, ox + dx, oy + dy, 236 - rnd() * 30, 196 - rnd() * 30, 58);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // 23 gate (portal)
    if (rnd() < 0.16) { clear(23, x, y); continue; }
    const v = Math.sin(x * 0.7 + y * 0.35) + Math.cos(y * 0.8 - x * 0.25);
    put(23, x, y, 120 + v * 40, 40 + v * 14, 200 + v * 30);
  }
  noisy(24, [176, 70, 56], 12);                                  // 24-27 clays
  noisy(25, [60, 90, 170], 12);
  noisy(26, [224, 180, 56], 12);
  noisy(27, [232, 230, 226], 10);
  return c;
}
