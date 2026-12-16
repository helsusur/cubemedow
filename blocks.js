// Block registry and procedurally painted texture atlas (4x4 tiles of 16px).
const B = { AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, LOG: 5, LEAVES: 6, PLANKS: 7, BRICK: 8, GLASS: 9 };

const BLOCKS = [
  null,
  { name: 'Grass',  top: 0, bottom: 2, side: 1 },
  { name: 'Dirt',   top: 2, bottom: 2, side: 2 },
  { name: 'Stone',  top: 3, bottom: 3, side: 3 },
  { name: 'Sand',   top: 4, bottom: 4, side: 4 },
  { name: 'Log',    top: 6, bottom: 6, side: 5 },
  { name: 'Leaves', top: 7, bottom: 7, side: 7, t: true },
  { name: 'Planks', top: 8, bottom: 8, side: 8 },
  { name: 'Brick',  top: 9, bottom: 9, side: 9 },
  { name: 'Glass',  top: 10, bottom: 10, side: 10, t: true },
];

function makeAtlas() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  let s = 20260101;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const col = (r, gg, b) => `rgb(${Math.max(0, Math.min(255, r | 0))},${Math.max(0, Math.min(255, gg | 0))},${Math.max(0, Math.min(255, b | 0))})`;
  const put = (t, x, y, r, gg, b) => { g.fillStyle = col(r, gg, b); g.fillRect((t % 4) * 16 + x, ((t / 4) | 0) * 16 + y, 1, 1); };
  const clear = (t, x, y) => g.clearRect((t % 4) * 16 + x, ((t / 4) | 0) * 16 + y, 1, 1);
  const noisy = (t, base, v) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = (rnd() - 0.5) * v; put(t, x, y, base[0] + d, base[1] + d, base[2] + d);
    }
  };

  noisy(0, [88, 152, 62], 26);                                   // grass top
  noisy(1, [124, 88, 58], 22);                                   // grass side
  for (let x = 0; x < 16; x++) {
    const depth = 3 + ((rnd() * 3) | 0);
    for (let y = 0; y < depth; y++) { const d = (rnd() - 0.5) * 24; put(1, x, y, 88 + d, 152 + d, 62 + d); }
  }
  noisy(2, [124, 88, 58], 24);                                   // dirt
  noisy(3, [128, 130, 136], 20);                                 // stone
  for (let i = 0; i < 26; i++) put(3, (rnd() * 16) | 0, (rnd() * 16) | 0, 96, 98, 104);
  noisy(4, [221, 206, 150], 16);                                 // sand
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // log side
    const stripe = [0, 10, -6, 6][x % 4] + (rnd() - 0.5) * 12;
    put(5, x, y, 104 + stripe, 78 + stripe, 48 + stripe);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // log top
    const dist = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    const bark = dist > 5.5, ring = Math.floor(Math.hypot(x - 7.5, y - 7.5)) % 2;
    const d = (rnd() - 0.5) * 10;
    if (bark) put(6, x, y, 96 + d, 72 + d, 44 + d);
    else put(6, x, y, (ring ? 176 : 156) + d, (ring ? 142 : 124) + d, (ring ? 90 : 78) + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // leaves (with holes)
    if (rnd() < 0.14) { clear(7, x, y); continue; }
    const d = (rnd() - 0.5) * 50; put(7, x, y, 48 + d, 118 + d, 42 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // planks
    const board = (y / 4) | 0, d = (rnd() - 0.5) * 14 + (board % 2 ? 6 : 0);
    if (y % 4 === 3) put(8, x, y, 120, 90, 52);
    else put(8, x, y, 176 + d, 138 + d, 86 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // brick
    const row = (y / 4) | 0, mortar = (y % 4 === 3) || (x % 8 === (row % 2 ? 3 : 7));
    const d = (rnd() - 0.5) * 22;
    if (mortar) put(9, x, y, 190 + d / 2, 186 + d / 2, 178 + d / 2);
    else put(9, x, y, 156 + d, 72 + d, 60 + d);
  }
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {    // glass
    const edge = x === 0 || y === 0 || x === 15 || y === 15;
    const shine = (x === y && x > 2 && x < 8) || (x === y + 1 && x > 3 && x < 7);
    if (edge) put(10, x, y, 200, 232, 245);
    else if (shine) put(10, x, y, 235, 248, 255);
    else clear(10, x, y);
  }
  return c;
}
