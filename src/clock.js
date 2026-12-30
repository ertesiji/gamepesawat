// Demo clock: t = seconds in the script, wall = seconds on the viewer's watch (longer where SLOW is active).
import { T, SLOW } from './script.js';
import { smooth } from './noise.js';
export const rate = (t) => { let k = 1; for (const [a, b, c, d, r] of SLOW) k = Math.min(k, 1 - (1 - r) * smooth(a, b, t) * (1 - smooth(c, d, t))); return k; }; // slow motion: how fast the clock runs
const HZ = 400, W = new Float64Array(Math.round(T * HZ) + 1);
for (let i = 1; i < W.length; i++) W[i] = W[i - 1] + 1 / HZ / rate((i - 0.5) / HZ);
export const WALL = W[W.length - 1]; // length of one loop on the watch
export const wall = (t) => { const x = Math.min(Math.max(t, 0), T) * HZ, i = Math.min(W.length - 2, Math.floor(x)); return W[i] + (W[i + 1] - W[i]) * (x - i); };
export const unwall = (w) => { let a = 0, b = W.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (W[m] <= w) a = m; else b = m; } return (a + (w - W[a]) / (W[b] - W[a])) / HZ; };
