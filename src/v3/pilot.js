// The player's recent flight, readable like the autopilot in ../flight.js ("where was the jet at time t?").
// wings.js gets this file instead of ../flight.js in the v3 build, so ailerons, wing bend and vapour follow the player.
import * as THREE from 'three';
import { basis } from '../flight.js';
export { T } from '../flight.js';

const N = 512, F = 14, H = new Float64Array(N * F), O = new Float64Array(F); // ring buffer
// t, position, velocity, acceleration, roll, commanded roll rate, nose offset right, nose offset up
let head = 0, count = 0;
export function record(t, p, v, a, roll, rate, right, up) {
  head = (head + 1) % N; count = Math.min(N, count + 1); const o = head * F;
  H[o] = t; H[o + 1] = p.x; H[o + 2] = p.y; H[o + 3] = p.z; H[o + 4] = v.x; H[o + 5] = v.y; H[o + 6] = v.z; H[o + 7] = a.x; H[o + 8] = a.y; H[o + 9] = a.z; H[o + 10] = roll; H[o + 11] = rate; H[o + 12] = right; H[o + 13] = up;
}
const zero = new THREE.Vector3(), tmp = new THREE.Vector3();
export function restart(t, p, v) { count = 0; for (let i = 160; i >= 0; i--) { const d = i / 100; record(t - d, tmp.copy(p).addScaledVector(v, -d), v, zero, 0, 0, 0, 0); } } // straight flight up to now
export function shift(dz) { for (let i = 0; i < N; i++) H[i * F + 3] += dz; }
function at(t) {
  const n = head * F; if (t >= H[n]) { // a little into the future: keep doing what the stick says now
    const d = t - H[n]; for (let k = 0; k < F; k++) O[k] = H[n + k]; for (let k = 1; k < 4; k++) { O[k] += H[n + k + 3] * d + 0.5 * H[n + k + 6] * d * d; O[k + 3] += H[n + k + 6] * d; } O[10] += O[11] * d; return O;
  }
  let a = 0, b = count - 1; while (b - a > 1) { const m = (a + b) >> 1; if (H[((head - m + N) % N) * F] > t) a = m; else b = m; } // a = newer than t, b = older
  const i = ((head - b + N) % N) * F, j = ((head - a + N) % N) * F, k = Math.min(1, Math.max(0, (t - H[i]) / (H[j] - H[i] || 1))); for (let q = 0; q < F; q++) O[q] = H[i + q] + (H[j + q] - H[i + q]) * k; return O;
}
export const pos = (t, out = new THREE.Vector3()) => { at(t); return out.set(O[1], O[2], O[3]); };
export const dir = (t, out = new THREE.Vector3()) => { at(t); return out.set(O[4], O[5], O[6]).normalize(); };
export const roll = (t) => at(t)[10];
export const speed = (t) => { at(t); return Math.hypot(O[4], O[5], O[6]) * 3.6; }; // km/h
const f = new THREE.Vector3();
export function jetPose(t, p, q) {
  at(t); p.set(O[1] + Math.sin(t * 1.3 + 1) * 0.3, O[2] + Math.sin(t * 2.1) * 0.22, O[3]); const r = O[10];
  f.set(O[4] - O[6] * O[12], O[5], O[6] + O[4] * O[12]).normalize(); f.y += 0.045 + O[13]; f.normalize(); basis(f, r + Math.sin(t * 3.1) * 0.012, q);
}
