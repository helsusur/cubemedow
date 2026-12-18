// World data, terrain generation (two dimensions), edits, lighting and chunk meshing.
const CS = 16;      // chunk width/depth
const WH = 64;      // world height
const SEA = 18;     // sea level
const LIGHT_R = 7;  // block light radius

function chunkKey(cx, cz) { return (cx + 32768) * 65536 + (cz + 32768); }
function columnHash(x, z, seed) {
  let n = Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ Math.imul(seed, 83492791);
  n = Math.imul(n ^ (n >>> 15), 2246822519); n ^= n >>> 13;
  return (n >>> 0) / 4294967295;
}
function recordEdit(edits, x, y, z, id) {
  const k = (x >> 4) + ',' + (z >> 4);
  (edits[k] || (edits[k] = {}))[((y * CS) + (z & 15)) * CS + (x & 15)] = id;
}

const FACES = [
  { d: [1, 0, 0],  shade: 0.80, tile: 'side',   v: [[1,0,1],[1,0,0],[1,1,0],[1,1,1]] },
  { d: [-1, 0, 0], shade: 0.80, tile: 'side',   v: [[0,0,0],[0,0,1],[0,1,1],[0,1,0]] },
  { d: [0, 1, 0],  shade: 1.00, tile: 'top',    v: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]] },
  { d: [0, -1, 0], shade: 0.50, tile: 'bottom', v: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]] },
  { d: [0, 0, 1],  shade: 0.65, tile: 'side',   v: [[0,0,1],[1,0,1],[1,1,1],[0,1,1]] },
  { d: [0, 0, -1], shade: 0.65, tile: 'side',   v: [[1,0,0],[0,0,0],[0,1,0],[1,1,0]] },
];
const CROSS_QUADS = [[[0,0,0],[1,0,1],[1,1,1],[0,1,0]], [[1,0,0],[0,0,1],[0,1,1],[1,1,0]]];

class World {
  // dim 0 = Meadow (overworld), dim 1 = Emberdeep. `edits` is shared by reference with the save data.
  constructor(seed, dim, edits) {
    this.seed = seed | 0;
    this.dim = dim | 0;
    this.noise = new Noise(this.dim ? (this.seed ^ 0x5bd1e995) : this.seed);
    this.chunks = new Map();
    this.edits = edits || {};
    this.pendingVillagers = [];
  }

  getChunk(cx, cz) {
    const k = chunkKey(cx, cz);
    let c = this.chunks.get(k);
    if (!c) { c = this.generate(cx, cz); this.chunks.set(k, c); }
    return c;
  }

  getBlock(x, y, z) {
    if (y < 0) return B.DEEPSTONE;
    if (y >= WH) return this.dim === 1 ? B.DEEPSTONE : B.AIR;
    return this.getChunk(x >> 4, z >> 4)[((y * CS) + (z & 15)) * CS + (x & 15)];
  }

  // ----- terrain functions -----
  biomeAt(wx, wz) {
    const t = this.noise.fbm(wx * 0.0035 + 2000, wz * 0.0035 + 2000, 3);
    const m = this.noise.fbm(wx * 0.004 + 4000, wz * 0.004 + 4000, 3);
    if (t > 0.6 && m < 0.5) return 1;   // desert
    if (t < 0.37) return 2;              // tundra
    if (m > 0.57) return 3;              // forest
    return 0;                            // plains
  }

  heightAt(wx, wz) {
    const base = this.noise.fbm(wx * 0.006, wz * 0.006, 4);
    const detail = this.noise.fbm(wx * 0.03 + 500, wz * 0.03 + 500, 2);
    const bb = (base - 0.5) * 2.3 + 0.5;
    let h = Math.floor(10 + bb * 32 + detail * 6);
    const r = Math.abs(this.noise.fbm(wx * 0.007 + 8000, wz * 0.007 + 8000, 3) - 0.5);   // rivers follow the 0.5 contour
    if (r < 0.008) h = Math.min(h, SEA - 2);
    else if (r < 0.022) h = Math.min(h, Math.floor((SEA - 2) + (r - 0.008) / 0.014 * (h - (SEA - 2))));
    return Math.max(4, Math.min(WH - 14, h));
  }

  isCave(wx, y, wz) {
    const n = this.noise;
    const a = n.n3(wx * 0.045, y * 0.07, wz * 0.045), b = n.n3(wx * 0.045 + 100, y * 0.07 + 50, wz * 0.045 + 100);
    if (Math.abs(a - 0.5) < 0.07 && Math.abs(b - 0.5) < 0.07) return true;
    return y < 28 && n.n3(wx * 0.03 + 300, y * 0.05, wz * 0.03 + 300) > 0.78;
  }

  // y a player can stand at (feet) for a column, or -1 when the column is water/lava/solid-to-the-top.
  findStand(wx, wz) {
    if (this.dim === 0) {
      for (let y = WH - 1; y >= 0; y--) {
        const id = this.getBlock(wx, y, wz);
        if (isLiquid(id)) return -1;
        if (isSolid(id) && id !== B.LEAVES) return y + 1;
      }
      return -1;
    }
    for (let y = WH - 3; y >= 1; y--) {
      if (isSolid(this.getBlock(wx, y, wz)) && !isSolid(this.getBlock(wx, y + 1, wz)) && !isLiquid(this.getBlock(wx, y + 1, wz)) && !isSolid(this.getBlock(wx, y + 2, wz))) return y + 1;
      if (isLiquid(this.getBlock(wx, y, wz)) && isSolid(this.getBlock(wx, y - 1, wz))) return -1;
    }
    return -1;
  }

  // Spiral outwards to the nearest column that is safe to stand in.
  findStandNear(wx, wz) {
    for (let r = 0; r <= 64; r += 2) {
      for (let a = 0; a < (r === 0 ? 1 : 8); a++) {
        const ang = a / 8 * Math.PI * 2;
        const x = Math.floor(wx + Math.cos(ang) * r), z = Math.floor(wz + Math.sin(ang) * r);
        const y = this.findStand(x, z);
        if (y >= 0) return { x, y, z };
      }
    }
    return { x: Math.floor(wx), y: 40, z: Math.floor(wz) };
  }

  generate(cx, cz) {
    const data = this.dim === 1 ? this.genEmber(cx, cz) : this.genMeadow(cx, cz);
    let maxY = data.maxY;
    const ed = this.edits[cx + ',' + cz];
    if (ed) for (const idx in ed) { data[idx] = ed[idx]; const y = (idx / (CS * CS)) | 0; if (y > maxY) maxY = y; }
    data.maxY = maxY;
    // sky heightmap + light sources
    data.top = new Uint8Array(CS * CS);
    data.lights = [];
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      for (let y = maxY; y >= 0; y--) { if (isOpaque(data[((y * CS) + z) * CS + x])) { data.top[z * CS + x] = y + 1; break; } }
    }
    for (let y = 0; y <= maxY; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const l = LIGHT[data[((y * CS) + z) * CS + x]];
      if (l) data.lights.push([cx * CS + x, y, cz * CS + z, l]);
    }
    return data;
  }

  // ----- villages -----
  villageFor(cx, cz) {
    const RG = 5, rx = Math.floor(cx / RG), rz = Math.floor(cz / RG);
    if (columnHash(rx, rz, this.seed + 991) > 0.4) return null;
    const ccx = rx * RG + 2, ccz = rz * RG + 2;
    if (Math.abs(cx - ccx) > 1 || Math.abs(cz - ccz) > 1) return null;
    const mx = ccx * CS + 8, mz = ccz * CS + 8;
    if (this.heightAt(mx, mz) <= SEA + 2 || this.biomeAt(mx, mz) === 1) return null;
    return { center: cx === ccx && cz === ccz };
  }

  placeVillage(data, cx, cz, v) {
    const at = (x, y, z) => ((y * CS) + z) * CS + x;
    const set = (x, y, z, id) => { if (x >= 0 && x < CS && z >= 0 && z < CS && y >= 0 && y < WH) data[at(x, y, z)] = id; };
    const hh = columnHash(cx * 7 + 1, cz * 13 + 3, this.seed + 5);
    const kind = v.center ? 'plaza' : hh < 0.55 ? 'house' : hh < 0.82 ? 'farm' : null;
    if (!kind) return 0;
    const y0 = Math.max(SEA + 1, this.heightAt(cx * CS + 8, cz * CS + 8));
    if (y0 + 7 >= WH) return 0;
    const lo = kind === 'house' ? 4 : 3, hi = kind === 'house' ? 10 : 11;
    // foundation + clear air
    for (let z = lo - 1; z <= hi + 1; z++) for (let x = lo - 1; x <= hi + 1; x++) {
      for (let y = y0 - 1; y > 0; y--) { const id = data[at(x, y, z)]; if (id !== B.AIR && !isLiquid(id) && id !== B.CACTUS) break; set(x, y, z, B.COBBLE); }
      set(x, y0 - 1, z, kind === 'farm' ? B.DIRT : B.COBBLE);
      for (let y = y0; y <= y0 + 7; y++) set(x, y, z, B.AIR);
    }
    if (kind === 'house') {
      for (let z = lo; z <= hi; z++) for (let x = lo; x <= hi; x++) {
        const edge = x === lo || x === hi || z === lo || z === hi;
        const corner = (x === lo || x === hi) && (z === lo || z === hi);
        for (let y = y0; y <= y0 + 3; y++) if (edge) set(x, y, z, corner ? B.LOG : B.PLANKS);
        set(x, y0 + 4, z, B.PLANKS);
        if (x > lo && x < hi && z > lo && z < hi) set(x, y0 + 5, z, B.THATCH);
      }
      set(7, y0, lo, B.AIR); set(7, y0 + 1, lo, B.AIR);                        // door
      set(7, y0 + 1, hi, B.GLASS); set(lo, y0 + 1, 7, B.GLASS); set(hi, y0 + 1, 7, B.GLASS);
      set(lo + 1, y0 + 1, lo + 1, B.TORCH);
      if (hh < 0.3) set(hi - 1, y0, hi - 1, B.FURNACE);
      this.pendingVillagers.push([cx * CS + 7.5, y0, cz * CS + 8.5]);
    } else if (kind === 'farm') {
      for (let z = lo; z <= hi; z++) for (let x = lo; x <= hi; x++) {
        if (x === 7) { set(x, y0 - 1, z, B.WATER); continue; }
        const rr = columnHash(cx * 16 + x, cz * 16 + z, this.seed + 17);
        if (rr < 0.88) set(x, y0, z, rr < 0.3 ? B.CROP0 : rr < 0.6 ? B.CROP1 : B.CROP2);
      }
      set(lo, y0, lo, B.TORCH); set(hi, y0, hi, B.TORCH); set(lo, y0, hi, B.TORCH); set(hi, y0, lo, B.TORCH);
      this.pendingVillagers.push([cx * CS + 8.5, y0, cz * CS + 2.5]);
    } else {
      for (let z = 3; z <= 12; z++) for (let x = 3; x <= 12; x++) set(x, y0 - 1, z, B.COBBLE);
      for (let z = 6; z <= 9; z++) for (let x = 6; x <= 9; x++) {
        const ring = x === 6 || x === 9 || z === 6 || z === 9;
        if (ring) { set(x, y0, z, B.COBBLE); set(x, y0 + 1, z, B.COBBLE); } else set(x, y0 - 1, z, B.WATER);
      }
      set(3, y0, 3, B.TORCH); set(12, y0, 3, B.TORCH); set(3, y0, 12, B.TORCH); set(12, y0, 12, B.TORCH);
      this.pendingVillagers.push([cx * CS + 4.5, y0, cz * CS + 4.5], [cx * CS + 11.5, y0, cz * CS + 11.5]);
    }
    return y0 + 6;
  }

  genMeadow(cx, cz) {
    const data = new Uint8Array(CS * WH * CS);
    const at = (x, y, z) => ((y * CS) + z) * CS + x;
    let maxY = SEA;
    const village = this.villageFor(cx, cz);
    const heights = new Int16Array(CS * CS);
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x, wz = cz * CS + z;
      const h = this.heightAt(wx, wz);
      heights[z * CS + x] = h;
      const bio = this.biomeAt(wx, wz);
      const beach = h <= SEA + 1;
      const desert = bio === 1 && !beach, snowy = (bio === 2 || h >= 40) && !beach;
      const gravelPatch = !beach && !snowy && !desert && this.noise.fbm(wx * 0.07 + 900, wz * 0.07 + 900, 2) > 0.64;
      for (let y = 0; y <= h; y++) {
        let id;
        if (y === 0) id = B.DEEPSTONE;
        else if (y === h) id = beach || desert ? B.SAND : snowy ? B.SNOW : gravelPatch ? B.GRAVEL : B.GRASS;
        else if (y >= h - 3) id = beach || desert ? B.SAND : snowy ? B.STONE : gravelPatch ? B.GRAVEL : B.DIRT;
        else {
          id = B.STONE;
          const r = columnHash(wx + y * 131, wz + y * 17, this.seed + 7);
          if (y < 14 && r < 0.006) id = B.GEMORE; else if (y < 30 && r > 0.988) id = B.SUNORE;
        }
        data[at(x, y, z)] = id;
      }
      for (let y = h + 1; y <= SEA; y++) data[at(x, y, z)] = B.WATER;
      const limit = h <= SEA + 2 ? h - 4 : h;
      for (let y = 3; y <= limit; y++) if (this.isCave(wx, y, wz)) data[at(x, y, z)] = y <= 5 ? B.LAVA : B.AIR;
      if (h > maxY) maxY = h;
    }
    // surface decorations (skipped inside villages)
    if (!village) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x, wz = cz * CS + z, h = heights[z * CS + x];
      const top = data[at(x, h, z)];
      if (data[at(x, h + 1, z)] !== B.AIR) continue;
      const bio = this.biomeAt(wx, wz), rr = columnHash(wx, wz, this.seed);
      if (top === B.SAND && bio === 1 && h > SEA + 1) {
        if (rr < 0.006) { const ch = 1 + ((columnHash(wx + 2, wz + 8, this.seed) * 3) | 0); for (let k = 1; k <= ch; k++) data[at(x, h + k, z)] = B.CACTUS; maxY = Math.max(maxY, h + ch); }
        continue;
      }
      if (top !== B.GRASS && top !== B.SNOW) continue;
      const treeP = bio === 3 ? 0.045 : bio === 2 ? 0.004 : 0.009;
      if (x >= 2 && x <= CS - 3 && z >= 2 && z <= CS - 3 && rr < treeP && h < 40) {
        const th = 4 + ((columnHash(wx + 7, wz + 3, this.seed) * 2) | 0);
        for (let y = 1; y <= th; y++) data[at(x, h + y, z)] = B.LOG;
        for (let dy = th - 2; dy <= th + 1; dy++) {
          const r = dy >= th ? 1 : 2;
          for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) === r && Math.abs(dz) === r && (dy > th || columnHash(wx + dx, wz + dz + dy, this.seed) < 0.5)) continue;
            if (data[at(x + dx, h + dy, z + dz)] === B.AIR) data[at(x + dx, h + dy, z + dz)] = B.LEAVES;
          }
        }
        maxY = Math.max(maxY, h + th + 1);
      } else if (top === B.GRASS) {
        if (rr > 0.985) data[at(x, h + 1, z)] = B.FLOWER;
        else if (rr > 0.9) data[at(x, h + 1, z)] = B.TALLGRASS;
        if (rr > 0.9) maxY = Math.max(maxY, h + 1);
      }
    }
    if (village) maxY = Math.max(maxY, this.placeVillage(data, cx, cz, village));
    data.maxY = maxY;
    return data;
  }

  // Emberdeep: a closed cavern world with lava lakes, glowing rock and hanging stalactites.
  genEmber(cx, cz) {
    const data = new Uint8Array(CS * WH * CS);
    const at = (x, y, z) => ((y * CS) + z) * CS + x;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x, wz = cz * CS + z;
      const f = this.noise.fbm(wx * 0.02, wz * 0.02, 4);
      const floorH = Math.floor(16 + f * 18);
      const ceilH = Math.floor(54 - this.noise.fbm(wx * 0.015 + 300, wz * 0.015 + 300, 3) * 10);
      const patch = this.noise.fbm(wx * 0.05 + 700, wz * 0.05 + 700, 2);
      for (let y = 0; y <= floorH; y++) {
        let id;
        if (y === 0) id = B.DEEPSTONE;
        else if (y === floorH) id = patch > 0.6 ? B.ASH : columnHash(wx, wz, this.seed + 3) < 0.03 ? B.MAGMA : B.EMBER;
        else if (y >= floorH - 5) id = B.EMBER;
        else id = B.BASALT;
        data[at(x, y, z)] = id;
      }
      for (let y = floorH + 1; y <= 21; y++) data[at(x, y, z)] = B.LAVA;
      for (let y = ceilH; y < WH; y++) data[at(x, y, z)] = y >= WH - 2 ? B.DEEPSTONE : B.BASALT;
      const h1 = columnHash(wx, wz, this.seed);
      if (h1 < 0.03) {
        const len = 2 + ((columnHash(wx + 5, wz + 9, this.seed) * 5) | 0);
        for (let k = 1; k <= len; k++) data[at(x, ceilH - k, z)] = (k === len && h1 < 0.012) ? B.LUMEN : B.BASALT;
      }
      const h2 = columnHash(wx + 11, wz + 5, this.seed);
      if (h2 < 0.004) for (let y = Math.max(floorH, 21) + 1; y < ceilH; y++) data[at(x, y, z)] = B.BASALT;
      else if (h2 > 0.994 && floorH > 21 && floorH + 1 < ceilH) data[at(x, floorH + 1, z)] = B.LUMEN;
      if (columnHash(wx + 3, wz + 9, this.seed) < 0.004) data[at(x, ceilH, z)] = B.LUMEN;
    }
    data.maxY = WH - 1;
    return data;
  }

  // Returns the chunk coords that need remeshing.
  setBlock(x, y, z, id) {
    if (y < 0 || y >= WH) return [];
    const cx = x >> 4, cz = z >> 4, lx = x & 15, lz = z & 15;
    const data = this.getChunk(cx, cz);
    const idx = ((y * CS) + lz) * CS + lx;
    const old = data[idx];
    data[idx] = id;
    if (y > data.maxY) data.maxY = y;
    recordEdit(this.edits, x, y, z, id);
    // sky heightmap
    const ti = lz * CS + lx;
    if (isOpaque(id)) { if (y + 1 > data.top[ti]) data.top[ti] = y + 1; }
    else if (y + 1 === data.top[ti]) { let t = 0; for (let yy = y - 1; yy >= 0; yy--) if (isOpaque(data[((yy * CS) + lz) * CS + lx])) { t = yy + 1; break; } data.top[ti] = t; }
    // light sources
    const lightChanged = LIGHT[old] !== LIGHT[id];
    if (lightChanged) {
      const L = data.lights;
      for (let i = L.length - 1; i >= 0; i--) if (L[i][0] === x && L[i][1] === y && L[i][2] === z) L.splice(i, 1);
      if (LIGHT[id]) L.push([x, y, z, LIGHT[id]]);
    }
    const dirty = [[cx, cz]];
    if (lightChanged) { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (dx || dz) dirty.push([cx + dx, cz + dz]); }
    else {
      if (lx === 0) dirty.push([cx - 1, cz]);
      if (lx === CS - 1) dirty.push([cx + 1, cz]);
      if (lz === 0) dirty.push([cx, cz - 1]);
      if (lz === CS - 1) dirty.push([cx, cz + 1]);
    }
    return dirty;
  }

  // ----- lighting helpers -----
  topAt(wx, wz) { return this.getChunk(wx >> 4, wz >> 4).top[(wz & 15) * CS + (wx & 15)]; }
  skyAt(wx, wy, wz) {
    if (this.dim === 1) return 0.85;
    const t = this.topAt(wx, wz);
    if (wy >= t) return 1;
    return 0.2 + 0.8 * Math.max(0, 1 - (t - wy) / 7);
  }
  lightsNear(cx, cz) {
    const out = [], x0 = cx * CS - LIGHT_R, x1 = cx * CS + CS + LIGHT_R, z0 = cz * CS - LIGHT_R, z1 = cz * CS + CS + LIGHT_R;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      for (const L of this.getChunk(cx + dx, cz + dz).lights) if (L[0] >= x0 && L[0] <= x1 && L[2] >= z0 && L[2] <= z1) out.push(L);
    }
    return out;
  }
  blockLight(wx, wy, wz, lights) {
    let s = 0;
    for (let i = 0; i < lights.length; i++) {
      const L = lights[i], dx = wx - L[0], dy = wy - L[1], dz = wz - L[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < LIGHT_R * LIGHT_R) s += L[3] * (1 - Math.sqrt(d2) / LIGHT_R);
    }
    return Math.min(1.15, s);
  }

  // Builds {solid, water} geometries. Attributes: position, color (sky*shade), aLight (warm block light), uv.
  buildGeometry(cx, cz) {
    const data = this.getChunk(cx, cz);
    const lights = this.lightsNear(cx, cz);
    const mk = () => ({ pos: [], col: [], lit: [], uv: [], idx: [] });
    const S = mk(), Wt = mk();
    const ox = cx * CS, oz = cz * CS;
    const e = 0.001, N = ATLAS_N;
    const emit = (T, verts, tile, sky, lt, glow, shade, both) => {
      const u0 = (tile % N) / N + e, v0 = 1 - (Math.floor(tile / N) + 1) / N + e, sz = 1 / N - 2 * e;
      const base = T.pos.length / 3;
      const c = glow ? shade : shade * sky;
      const l = lt * (0.6 + 0.4 * shade) + 0.05 * shade + (glow ? 0.5 * shade : 0);
      for (const v of verts) { T.pos.push(v[0], v[1], v[2]); T.col.push(c, c, c); T.lit.push(l, l * 0.82, l * 0.55); }
      T.uv.push(u0, v0, u0 + sz, v0, u0 + sz, v0 + sz, u0, v0 + sz);
      T.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      if (both) T.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    };
    for (let y = 0; y <= Math.min(WH - 1, data.maxY); y++) {
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const id = data[((y * CS) + z) * CS + x];
        if (id === 0) continue;
        const def = BLOCKS[id];
        if (!def) continue;
        const wx = ox + x, wz = oz + z;
        if (def.cross) {
          const sky = this.skyAt(wx, y, wz), lt = this.blockLight(wx, y, wz, lights);
          for (const q of CROSS_QUADS) emit(S, q.map((c) => [x + c[0], y + c[1], z + c[2]]), def.side, sky, lt, def.glow, 1, true);
          continue;
        }
        const isWater = id === B.WATER;
        const T = isWater ? Wt : S;
        const waterTop = isWater && this.getBlock(wx, y + 1, wz) !== B.WATER;
        for (let f = 0; f < 6; f++) {
          const F = FACES[f];
          const nx = x + F.d[0], ny = y + F.d[1], nz = z + F.d[2];
          let n;
          if (nx >= 0 && nx < CS && nz >= 0 && nz < CS && ny >= 0 && ny < WH) n = data[((ny * CS) + nz) * CS + nx];
          else n = this.getBlock(ox + nx, ny, oz + nz);
          const nd = BLOCKS[n];
          if (!(n === 0 || (nd && nd.t && n !== id))) continue;
          const sky = this.skyAt(ox + nx, ny, oz + nz), lt = this.blockLight(ox + nx, ny, oz + nz, lights);
          const verts = F.v.map((c) => [x + c[0], y + c[1] - (waterTop && c[1] === 1 ? 0.12 : 0), z + c[2]]);
          emit(T, verts, def[F.tile], sky, lt, def.glow, F.shade, false);
        }
      }
    }
    const geo = (T) => {
      if (!T.pos.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(T.pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(T.col, 3));
      g.setAttribute('aLight', new THREE.Float32BufferAttribute(T.lit, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(T.uv, 2));
      g.setIndex(T.idx);
      g.computeBoundingSphere();
      return g;
    };
    return { solid: geo(S), water: geo(Wt) };
  }
}
