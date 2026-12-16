// World data, terrain generation, edits and chunk meshing.
const CS = 16;      // chunk width/depth
const WH = 64;      // world height

function chunkKey(cx, cz) { return (cx + 32768) * 65536 + (cz + 32768); }
function columnHash(x, z, seed) {
  let n = Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ Math.imul(seed, 83492791);
  n = Math.imul(n ^ (n >>> 15), 2246822519); n ^= n >>> 13;
  return (n >>> 0) / 4294967295;
}

// Face table: neighbour offset, shade, tile slot, and quad corners (BL, BR, TR, TL as seen from outside).
const FACES = [
  { d: [1, 0, 0],  shade: 0.80, tile: 'side',   v: [[1,0,1],[1,0,0],[1,1,0],[1,1,1]] },
  { d: [-1, 0, 0], shade: 0.80, tile: 'side',   v: [[0,0,0],[0,0,1],[0,1,1],[0,1,0]] },
  { d: [0, 1, 0],  shade: 1.00, tile: 'top',    v: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]] },
  { d: [0, -1, 0], shade: 0.50, tile: 'bottom', v: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]] },
  { d: [0, 0, 1],  shade: 0.65, tile: 'side',   v: [[0,0,1],[1,0,1],[1,1,1],[0,1,1]] },
  { d: [0, 0, -1], shade: 0.65, tile: 'side',   v: [[1,0,0],[0,0,0],[0,1,0],[1,1,0]] },
];

class World {
  constructor(seed) {
    this.seed = seed | 0;
    this.noise = new Noise(this.seed);
    this.chunks = new Map();   // numeric key -> Uint8Array
    this.edits = {};           // "cx,cz" -> { index: blockId }  (persisted)
  }

  getChunk(cx, cz) {
    const k = chunkKey(cx, cz);
    let c = this.chunks.get(k);
    if (!c) { c = this.generate(cx, cz); this.chunks.set(k, c); }
    return c;
  }

  getBlock(x, y, z) {
    if (y < 0) return B.STONE;
    if (y >= WH) return B.AIR;
    return this.getChunk(x >> 4, z >> 4)[((y * CS) + (z & 15)) * CS + (x & 15)];
  }

  heightAt(wx, wz) {
    const base = this.noise.fbm(wx * 0.006, wz * 0.006, 4);
    const detail = this.noise.fbm(wx * 0.03 + 500, wz * 0.03 + 500, 2);
    return Math.max(4, Math.min(WH - 14, Math.floor(10 + base * 32 + detail * 6)));
  }

  surfaceY(wx, wz) {
    for (let y = WH - 1; y >= 0; y--) if (this.getBlock(wx, y, wz) !== B.AIR) return y;
    return 0;
  }

  generate(cx, cz) {
    const data = new Uint8Array(CS * WH * CS);
    let maxY = 0;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x, wz = cz * CS + z;
      const h = this.heightAt(wx, wz);
      const beach = h <= 19;
      for (let y = 0; y <= h; y++) {
        let id;
        if (y === h) id = beach ? B.SAND : B.GRASS;
        else if (y >= h - 3) id = beach ? B.SAND : B.DIRT;
        else id = B.STONE;
        data[((y * CS) + z) * CS + x] = id;
      }
      if (h > maxY) maxY = h;
      // trees (kept away from chunk edges so they never cross a chunk boundary)
      if (!beach && x >= 2 && x <= CS - 3 && z >= 2 && z <= CS - 3 && columnHash(wx, wz, this.seed) < 0.012) {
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
    // apply persisted player edits
    const ed = this.edits[cx + ',' + cz];
    if (ed) for (const idx in ed) { data[idx] = ed[idx]; const y = (idx / (CS * CS)) | 0; if (y > maxY) maxY = y; }
    data.maxY = maxY;
    return data;
  }

  // Returns the chunk coords that need remeshing.
  setBlock(x, y, z, id) {
    if (y < 0 || y >= WH) return [];
    const cx = x >> 4, cz = z >> 4, lx = x & 15, lz = z & 15;
    const data = this.getChunk(cx, cz);
    const idx = ((y * CS) + lz) * CS + lx;
    data[idx] = id;
    if (y > data.maxY) data.maxY = y;
    const ek = cx + ',' + cz;
    (this.edits[ek] || (this.edits[ek] = {}))[idx] = id;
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
    const e = 0.002;
    for (let y = 0; y <= Math.min(WH - 1, data.maxY); y++) {
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const id = data[((y * CS) + z) * CS + x];
        if (id === 0) continue;
        const def = BLOCKS[id];
        for (let f = 0; f < 6; f++) {
          const F = FACES[f];
          const nx = x + F.d[0], ny = y + F.d[1], nz = z + F.d[2];
          let n;
          if (nx >= 0 && nx < CS && nz >= 0 && nz < CS && ny >= 0 && ny < WH) n = data[((ny * CS) + nz) * CS + nx];
          else n = this.getBlock(ox + nx, ny, oz + nz);
          if (!(n === 0 || (BLOCKS[n].t && n !== id))) continue;
          const tile = def[F.tile];
          const u0 = (tile % 4) / 4 + e, v0 = 1 - (((tile / 4) | 0) + 1) / 4 + e, sz = 0.25 - 2 * e;
          const base = pos.length / 3;
          for (let i = 0; i < 4; i++) {
            const c = F.v[i];
            pos.push(x + c[0], y + c[1], z + c[2]);
            col.push(F.shade, F.shade, F.shade);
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
