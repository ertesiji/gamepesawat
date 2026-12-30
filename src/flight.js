// Autopilot. Every pose is a pure function of time, so wipes, seeking and looping always line up.
import * as THREE from 'three';
import { clamp, lerp, smooth } from './noise.js';

import { T, L, GAP, RIVER, WIDTH, DIVE, warp } from './script.js';
export { T, L };
export const L0 = L - (GAP ? GAP.add : 0), K = (Math.PI * 2) / L0; // L0: length of the course without the extra stretch
export const gapAt = (z) => { const q = (((-z) % L) + L) % L; return [smooth(GAP.at, GAP.at + 180, q) * (1 - smooth(GAP.at + GAP.len - 180, GAP.at + GAP.len, q)), smooth(GAP.at, GAP.at + GAP.len, q), q]; };
export const course = (z) => { if (!GAP) return z; const [, s, q] = gapAt(z); return GAP.add * s - q; }; // place on the original course; almost stands still in the extra stretch
const waves = (list, z) => { z = course(z); return list.reduce((s, [a, n, p]) => s + a * Math.sin(n * K * z + p), 0); };
export const center = (z) => waves(RIVER, z);
export const halfW = (z) => 190 + waves(WIDTH, z);

// [time, value]
const SPEED = [[0, 846], [1.5, 806], [3, 755], [4.5, 729], [6, 720], [9, 710], [11, 692], [12.5, 677], [15, 671], [16.5, 666], [17.5, 689], [19, 746], [20, 797], [21, 839], [22, 866], [23.5, 896], [25, 914], [26, 919], [27, 915], [28, 894], [29, 870], [30, 860], [32, 850]];
const ALT = [[0, 105], [2, 88], [4, 92], [6, 90], [9, 98], [11, 118], [12.6, 200], [14, 400], [15.5, 560], [17.2, 610], [18.6, 560], [20, 390], [21.5, 235], [23, 135], [24.2, 66], [25.5, 42], [26.6, 36], [27.6, 48], [29, 92], [31, 135]];
const LAT = [[0, -20], [2, 0], [4, 25], [6, -20], [8, -45], [10, -60], [12, -30], [13.2, 90], [14.6, 300], [16, 510], [17.4, 590], [18.8, 430], [20.2, 170], [21.5, 10], [23, -40], [25, 0], [27, 20], [29, -10], [31, -40]];
const ROLL = [[0, 0.16], [1.5, 0.1], [3, -0.12], [4.5, -0.2], [5.5, 0.2], [7, -0.12], [9, 0.16], [10.5, 0.2], [11.6, 0.62], [12.5, 0.6], [13.3, 0.3], [15, 0.0], [17, -0.05], [19, -0.1], [20.4, 0.25], [22, 0.1], [24, 0.2], [26, 0], [28, 0.1], [29.2, -0.3], [31, 0.1]];
const DIST = [[0, 25], [3, 27], [7, 27], [10, 25], [11.8, 19.5], [13, 21], [15, 26], [18, 28], [20, 29], [23, 27], [26, 25], [29, 25], [31, 26]];

const HZ = 120, N = T * HZ;
const mod = (a, n) => ((a % n) + n) % n;
function table(list, blur, name) {
  let keys = list.map(([t, v]) => [warp(t), v]);
  if (DIVE?.[name]) keys = [...keys.filter(([t]) => (t < DIVE.from || t > DIVE.to) && !(t > DIVE[name + 'From'] && t < DIVE[name + 'To']) && !(name === 'lat' && t > DIVE.from)), ...DIVE[name]].sort((a, b) => a[0] - b[0]);
  let a = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const t = i / HZ;
    let k = keys.length - 1;
    while (k > 0 && keys[k][0] > t) k--;
    const A = keys[k], B = k + 1 < keys.length ? keys[k + 1] : [keys[0][0] + T, keys[0][1]];
    a[i] = lerp(A[1], B[1], smooth(0, 1, (t - A[0]) / (B[0] - A[0])) * 0.5 + ((t - A[0]) / (B[0] - A[0])) * 0.5);
  }
  return blurT(a, blur);
}
function blurT(a, seconds) { // three box passes ~ gaussian, wraps around the loop
  const w = Math.max(1, Math.round((seconds * HZ) / 2));
  for (let p = 0; p < 3; p++) {
    const o = new Float64Array(N);
    let s = 0;
    for (let j = -w; j <= w; j++) s += a[mod(j, N)];
    for (let i = 0; i < N; i++) { o[i] = s / (2 * w + 1); s += a[mod(i + w + 1, N)] - a[mod(i - w, N)]; }
    a = o;
  }
  return a;
}
const at = (a, t) => { // Catmull-Rom lookup
  const x = mod(t, T) * HZ, i = Math.floor(x), f = x - i;
  const p0 = a[mod(i - 1, N)], p1 = a[i % N], p2 = a[(i + 1) % N], p3 = a[(i + 2) % N];
  return p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
};

const spd = table(SPEED, 0.5), alt = table(ALT, DIVE ? 0.45 : 0.7, 'alt'), lat = table(LAT, 0.8, 'lat'), rollK = table(ROLL, 0.5, 'roll'), distK = table(DIST, 0.6);
const cum = new Float64Array(N + 1);
for (let i = 0; i < N; i++) cum[i + 1] = cum[i] + spd[i];
const kS = L / cum[N];
function dist(t) {
  const loops = Math.floor(t / T), x = (t - loops * T) * HZ, i = Math.min(N - 1, Math.floor(x));
  return loops * L + (cum[i] + spd[i] * (x - i)) * kS;
}
const cen = blurT(Float64Array.from({ length: N }, (_, i) => center(-dist(i / HZ))), 0.8);

export const speed = (t) => at(spd, t);
export function pos(t, out = new THREE.Vector3()) {
  return out.set(at(cen, t) + at(lat, t), at(alt, t), -dist(t));
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
export function dir(t, out = new THREE.Vector3()) {
  pos(t - 0.06, _a); pos(t + 0.06, _b);
  return out.subVectors(_b, _a).normalize();
}
const bank = blurT(Float64Array.from({ length: N }, (_, i) => {
  const a = dir(i / HZ - 0.1), b = dir(i / HZ + 0.1);
  const turn = Math.atan2(b.x, -b.z) - Math.atan2(a.x, -a.z); // + = right
  return clamp(turn * 5 * 1.25, -0.95, 0.95);
}), 0.45);
export const roll = (t) => clamp(at(bank, t) + at(rollK, t), -1.15, 1.15);

const UP = new THREE.Vector3(0, 1, 0), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
export function basis(f, r, q) {
  _z.copy(f).negate(); _x.crossVectors(UP, _z).normalize(); _y.crossVectors(_z, _x);
  _m.makeBasis(_x, _y, _z);
  return q.setFromRotationMatrix(_m).multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), -r));
}
const _q = new THREE.Quaternion(), _v = new THREE.Vector3();
export function jetPose(t, p, q) {
  pos(t, p); dir(t, _f); _f.y += 0.045; _f.normalize();
  p.y += Math.sin(t * 2.1) * 0.22; p.x += Math.sin(t * 1.3 + 1) * 0.3;
  basis(_f, roll(t) + Math.sin(t * 3.1) * 0.012, q);
}
const _f = new THREE.Vector3(), _f2 = new THREE.Vector3();
export function cameraPose(t, cam, shake, ts = t) { // ts: time used for shake, so blur ignores the shaking
  const d = at(distK, t) * 1.24;
  dir(t - 0.22, _f); dir(t + 0.35, _f2); _f.add(_f2);
  _f.y *= 0.72; _f.normalize();
  pos(t, _v); const px = _v.x, py = _v.y, pz = _v.z;
  cam.position.set(px - _f.x * d, py - _f.y * d + d * 0.295, pz - _f.z * d);
  _f.y -= 0.15; _f.normalize();
  basis(_f, roll(t - 0.15) * 0.3, cam.quaternion);
  if (shake > 0) {
    const s = shake * 0.0045;
    _q.setFromEuler(_e.set(s * (Math.sin(ts * 61) + Math.sin(ts * 97 + 1)), s * (Math.sin(ts * 71 + 2) + Math.sin(ts * 113)), s * 1.5 * Math.sin(ts * 53)));
    cam.quaternion.multiply(_q);
  }
  cam.updateMatrixWorld(true);
}
const _e = new THREE.Euler();
