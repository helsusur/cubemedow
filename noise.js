// Seeded value noise (2D and 3D) with fractal layering.
class Noise {
  constructor(seed) { this.seed = seed | 0; }
  h(x, y) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(this.seed, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    n ^= n >>> 16;
    return (n >>> 0) / 4294967295;
  }
  h3(x, y, z) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) + Math.imul(this.seed, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    n ^= n >>> 16;
    return (n >>> 0) / 4294967295;
  }
  n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = this.h(xi, yi), b = this.h(xi + 1, yi), c = this.h(xi, yi + 1), d = this.h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  n3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const l = (a, b, t) => a + (b - a) * t;
    const x00 = l(this.h3(xi, yi, zi), this.h3(xi + 1, yi, zi), u);
    const x10 = l(this.h3(xi, yi + 1, zi), this.h3(xi + 1, yi + 1, zi), u);
    const x01 = l(this.h3(xi, yi, zi + 1), this.h3(xi + 1, yi, zi + 1), u);
    const x11 = l(this.h3(xi, yi + 1, zi + 1), this.h3(xi + 1, yi + 1, zi + 1), u);
    return l(l(x00, x10, v), l(x01, x11, v), w);
  }
  fbm(x, y, octaves) {
    let sum = 0, amp = 1, freq = 1, total = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.n2(x * freq, y * freq) * amp;
      total += amp; amp *= 0.5; freq *= 2;
    }
    return sum / total;
  }
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h | 0;
}
