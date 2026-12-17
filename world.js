// World data, terrain generation (two dimensions), edits and chunk meshing.
const CS = 16;      // chunk width/depth
const WH = 64;      // world height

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

class World {
  // dim 0 = Meadow (overworld), dim 1 = Emberdeep. `edits` is shared by reference with the save data.
  constructor(seed, dim, edits) {
    this.seed = seed | 0;
    this.dim = dim | 0;
    this.noise = new Noise(this.dim ? (this.seed ^ 0x5bd1e995) : this.seed);
    this.chunks = new Map();
    this.edits = edits || {};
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

  heightAt(wx, wz) {
    const base = this.noise.fbm(wx * 0.006, wz * 0.006, 4);
    const detail = this.noise.fbm(wx * 0.03 + 500, wz * 0.03 + 500, 2);
    return Math.max(4, Math.min(WH - 14, Math.floor(10 + base * 32 + detail * 6)));
  }

  // y a player can stand at (feet) for a column.
  findStand(wx, wz) {
    if (this.dim === 0) {
      for (let y = WH - 1; y >= 0; y--) {
        const id = this.getBlock(wx, y, wz);
        if (isSolid(id) && id !== B.LEAVES) return y + 1;
      }
      return 30;
    }
    for (let y = WH - 3; y >= 1; y--) {
      if (isSolid(this.getBlock(wx, y, wz)) && this.getBlock(wx, y + 1, wz) === B.AIR && this.getBlock(wx, y + 2, wz) === B.AIR) return y + 1;
    }
    return 30;
  }

  generate(cx, cz) {
    const data = this.dim === 1 ? this.genEmber(cx, cz) : this.genMeadow(cx, cz);
    let maxY = data.maxY;
    const ed = this.edits[cx + ',' + cz];
    if (ed) for (const idx in ed) { data[idx] = ed[idx]; const y = (idx / (CS * CS)) | 0; if (y > maxY) maxY = y; }
    data.maxY = maxY;
    return data;
  }

  genMeadow(cx, cz) {
    const data = new Uint8Array(CS * WH * CS);
    let maxY = 0;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x, wz = cz * CS + z;
      const h = this.heightAt(wx, wz);
      const beach = h <= 19, snowy = h >= 40;
      const gravelPatch = !beach && !snowy && this.noise.fbm(wx * 0.07 + 900, wz * 0.07 + 900, 2) > 0.64;
      for (let y = 0; y <= h; y++) {
        let id;
        if (y === 0) id = B.DEEPSTONE;
        else if (y === h) id = beach ? B.SAND : snowy ? B.SNOW : gravelPatch ? B.GRAVEL : B.GRASS;
        else if (y >= h - 3) id = beach ? B.SAND : snowy ? B.STONE : gravelPatch ? B.GRAVEL : B.DIRT;
        else { id = B.STONE; if (columnHash(wx + y * 131, wz + y * 17, this.seed + 7) < 0.012) id = B.SUNORE; }
        data[((y * CS) + z) * CS + x] = id;
      }
      if (h > maxY) maxY = h;
      if (!beach && !snowy && x >= 2 && x <= CS - 3 && z >= 2 && z <= CS - 3 && columnHash(wx, wz, this.seed) < 0.012) {
        const th = 4 + ((columnHash(wx + 7, wz + 3, this.seed) * 2) | 0);
        for (let y = 1; y <= th; y++) data[(((h + y) * CS) + z) * CS + x] = B.LOG;
        for (let dy = th - 2; dy <= th + 1; dy++) {
          const r = dy >= th ? 1 : 2;
          for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) === r && Math.abs(dz) === r && (dy > th || columnHash(wx + dx, wz + dz + dy, this.seed) < 0.5)) continue;
            const idx = (((h + dy) * CS) + (z + dz)) * CS + (x + dx);
            if (data[idx] === B.AIR) data[idx] = B.LEAVES;
          }
        }
        maxY = Math.max(maxY, h + th + 1);
      }
    }
    data.maxY = maxY;
    return data;
  }

  // Emberdeep: a closed cavern world with a floor, a ceiling, glowing rock and hanging stalactites.
  genEmber(cx, cz) {
    const data = new Uint8Array(CS * WH * CS);
    const at = (x, y, z) => ((y * CS) + z) * CS + x;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x, wz = cz * CS + z;
      const f = this.noise.fbm(wx * 0.02, wz * 0.02, 4);
      const floorH = Math.floor(16 + f * 18);
      const ceilH = Math.floor(54 - this.noise.fbm(wx * 0.015 + 300, wz * 0.015 + 300, 3) * 10);
      const patch = this.noise.fbm(wx * 0.05 + 700, wz * 0.05 + 700, 2);
      const lake = floorH <= 21;
      for (let y = 0; y <= floorH; y++) {
        let id;
        if (y === 0) id = B.DEEPSTONE;
        else if (y >= floorH - 2) id = lake ? B.MAGMA : patch > 0.6 ? B.ASH : B.EMBER;
        else if (y >= floorH - 5) id = B.EMBER;
        else id = B.BASALT;
        data[at(x, y, z)] = id;
      }
      for (let y = ceilH; y < WH; y++) data[at(x, y, z)] = y >= WH - 2 ? B.DEEPSTONE : B.BASALT;
      const h1 = columnHash(wx, wz, this.seed);
      if (h1 < 0.03) {
        const len = 2 + ((columnHash(wx + 5, wz + 9, this.seed) * 5) | 0);
        for (let k = 1; k <= len; k++) data[at(x, ceilH - k, z)] = (k === len && h1 < 0.012) ? B.LUMEN : B.BASALT;
      }
      const h2 = columnHash(wx + 11, wz + 5, this.seed);
      if (h2 < 0.004) for (let y = floorH + 1; y < ceilH; y++) data[at(x, y, z)] = B.BASALT;
      else if (h2 > 0.994 && floorH + 1 < ceilH) data[at(x, floorH + 1, z)] = B.LUMEN;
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
    data[((y * CS) + lz) * CS + lx] = id;
    if (y > data.maxY) data.maxY = y;
    recordEdit(this.edits, x, y, z, id);
    const dirty = [[cx, cz]];
    if (lx === 0) dirty.push([cx - 1, cz]);
    if (lx === CS - 1) dirty.push([cx + 1, cz]);
    if (lz === 0) dirty.push([cx, cz - 1]);
    if (lz === CS - 1) dirty.push([cx, cz + 1]);
    return dirty;
  }

  buildGeometry(cx, cz) {
    const data = this.getChunk(cx, cz);
    const pos = [], col = [], uv = [], idxs = [];
    const ox = cx * CS, oz = cz * CS;
    const e = 0.001, N = ATLAS_N;
    for (let y = 0; y <= Math.min(WH - 1, data.maxY); y++) {
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const id = data[((y * CS) + z) * CS + x];
        if (id === 0) continue;
        const def = BLOCKS[id];
        if (!def) continue;
        const gl = def.glow ? 2.0 : 1;
        for (let f = 0; f < 6; f++) {
          const F = FACES[f];
          const nx = x + F.d[0], ny = y + F.d[1], nz = z + F.d[2];
          let n;
          if (nx >= 0 && nx < CS && nz >= 0 && nz < CS && ny >= 0 && ny < WH) n = data[((ny * CS) + nz) * CS + nx];
          else n = this.getBlock(ox + nx, ny, oz + nz);
          if (!(n === 0 || (BLOCKS[n] && BLOCKS[n].t && n !== id))) continue;
          const tile = def[F.tile];
          const u0 = (tile % N) / N + e, v0 = 1 - (Math.floor(tile / N) + 1) / N + e, sz = 1 / N - 2 * e;
          const base = pos.length / 3;
          for (let i = 0; i < 4; i++) {
            const c = F.v[i];
            pos.push(x + c[0], y + c[1], z + c[2]);
            col.push(F.shade * gl, F.shade * gl, F.shade * gl);
          }
          uv.push(u0, v0, u0 + sz, v0, u0 + sz, v0 + sz, u0, v0 + sz);
          idxs.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
    if (!pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idxs);
    geo.computeBoundingSphere();
    return geo;
  }
}
