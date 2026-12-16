// Seeded 2D value noise with fractal layering.
class Noise {
  constructor(seed) { this.seed = seed | 0; }
  h(x, y) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(this.seed, 1442695041);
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
