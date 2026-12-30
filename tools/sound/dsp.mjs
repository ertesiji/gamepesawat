// Small synth toolbox: noise, filters, circular stereo buses, reverb, limiter. No samples, everything is generated.
export const SR = 44100, TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
export const db = (x) => 10 ** (x / 20), hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const R = rng(2024), white = () => R() * 2 - 1;
export class SVF { // state variable filter, safe to sweep
  constructor(f = 1000, q = 0.707) { this.a = 0; this.b = 0; this.n = 0; this.set(f, q); }
  set(f, q = this.q) { this.q = q; this.g = Math.tan(Math.PI * clamp(f, 10, SR * 0.45) / SR); this.k = 1 / q; this.d = 1 / (1 + this.g * (this.g + this.k)); return this; }
  run(x) { const v3 = x - this.b, v1 = this.d * (this.a + this.g * v3), v2 = this.b + this.g * v1; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.bp = v1 * this.k; this.lp = v2; this.hp = x - this.k * v1 - v2; return this; }
}
export const make = (sec, fn) => { const n = Math.round(sec * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = fn(i / SR, i); return o; };
export const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
export const fade = (t, len, r = 0.02) => clamp((len - t) / r); // no click at the end of a sound
export class Saw { constructor(f, ph = R()) { this.p = ph; this.f = f; } run(m = 1) { const d = (this.f * m) / SR; let p = (this.p += d); if (p >= 1) p = this.p -= 1; let v = 2 * p - 1; if (p < d) { const x = p / d; v -= x + x - x * x - 1; } else if (p > 1 - d) { const x = (p - 1) / d; v -= x * x + x + x + 1; } return v; } }
export class Bus {
  constructor(sec) { this.n = Math.round(sec * SR); for (const k of ['L', 'R', 'sL', 'sR']) this[k] = new Float32Array(this.n); }
  add(x, t, gain = 1, pan = 0, send = 0, pan1 = pan) { // wraps around the loop, so tails cross the seam
    const n = this.n; let j = ((Math.round(t * SR) % n) + n) % n; const len = x.length;
    for (let i = 0; i < len; i++) { const a = ((clamp(lerp(pan, pan1, i / len), -1, 1) + 1) * Math.PI) / 4, l = x[i] * gain * Math.cos(a) * 1.414, r = x[i] * gain * Math.sin(a) * 1.414; this.L[j] += l; this.R[j] += r; this.sL[j] += l * send; this.sR[j] += r * send; if (++j === n) j = 0; }
  }
}
function fft(re, im, inv) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let s = 2; s <= n; s <<= 1) { const h = s >> 1, a = ((inv ? 1 : -1) * TAU) / s, wr = new Float64Array(h), wi = new Float64Array(h); for (let k = 0; k < h; k++) { wr[k] = Math.cos(a * k); wi[k] = Math.sin(a * k); }
    for (let i = 0; i < n; i += s) for (let k = 0; k < h; k++) { const p = i + k, q = p + h, xr = re[q] * wr[k] - im[q] * wi[k], xi = re[q] * wi[k] + im[q] * wr[k]; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; } }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
export function reverb(x, sec, { pre = 0.02, dark = 3500, seed = 1, taps = [] } = {}) { // convolution with a decaying noise tail, circular
  const r = rng(seed), m = Math.round((sec + pre) * SR), N = 1 << 18, B = N - m, ir = new Float64Array(N), ii = new Float64Array(N), f = new SVF(dark), p = Math.round(pre * SR); let e = 0;
  for (let i = p; i < m; i++) { const t = (i - p) / SR; if (i % 64 === 0) f.set(lerp(dark, 500, clamp(t / sec))); ir[i] = f.run(r() * 2 - 1).lp * Math.exp((-6.2 * t) / sec) * clamp(t / 0.012); }
  for (const [t, g] of taps) for (let i = 0; i < 900; i++) ir[Math.round(t * SR) + i] += (r() * 2 - 1) * g * Math.exp(-i / 220); // echoes from the cliffs
  for (let i = 0; i < m; i++) e += ir[i] * ir[i]; e = 1 / Math.sqrt(e); for (let i = 0; i < m; i++) ir[i] *= e; fft(ir, ii);
  const n = x.length, o = new Float32Array(n);
  for (let s = 0; s < n; s += B) { const re = new Float64Array(N), im = new Float64Array(N), c = Math.min(B, n - s); for (let i = 0; i < c; i++) re[i] = x[s + i]; fft(re, im); for (let i = 0; i < N; i++) { const a = re[i] * ir[i] - im[i] * ii[i]; im[i] = re[i] * ii[i] + im[i] * ir[i]; re[i] = a; } fft(re, im, true); for (let i = 0; i < c + m; i++) o[(s + i) % n] += re[i]; }
  return o;
}
export function limiter(L, Rr, ceil = 0.84, look = 0.004, rel = 0.12) { // look-ahead, run twice around the loop so it has no seam
  const n = L.length, k = Math.round(look * SR), g = new Float32Array(n), c = Math.exp(-1 / (rel * SR)); let v = 1;
  const need = new Float32Array(n); for (let i = 0; i < n; i++) need[i] = Math.min(1, ceil / Math.max(1e-9, Math.abs(L[i]), Math.abs(Rr[i])));
  const low = new Float32Array(n), q = []; for (let i = 0; i < n + k; i++) { const j = i % n; while (q.length && need[q[q.length - 1] % n] >= need[j]) q.pop(); q.push(i); if (q[0] <= i - k) q.shift(); if (i >= k - 1) low[(i - k + 1) % n] = need[q[0] % n]; }
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { v = Math.min(low[i], 1 - (1 - v) * c); g[i] = v; }
  const w = Math.round(k / 2); let s = 0; for (let j = -w; j <= 0; j++) s += g[(j + n) % n]; // smooth the attack
  for (let i = 0; i < n; i++) { const a = Math.min(g[i], s / (w + 1)); s += g[(i + 1) % n] - g[(i - w + n) % n]; L[i] = clamp(L[i] * a, -ceil, ceil); Rr[i] = clamp(Rr[i] * a, -ceil, ceil); }
}
