// War sound effects. Each function returns one mono sound; sound.mjs places it on the timeline.
import { SR, TAU, SVF, Saw, make, env, fade, white, R, clamp, lerp, hz } from './dsp.mjs';
const sweep = (f) => { let p = 0; return (t) => (p += (TAU * f(t)) / SR); };

export function explosion(size = 1) {
  const len = 2.6 + size * 1.4, ph = sweep((t) => 27 + 78 * Math.exp(-t * 9)), lp = new SVF(3000, 0.6), lp2 = new SVF(170), hp = new SVF(1400), cr = new SVF(3200, 1.6); let am = 0, grain = 0;
  return make(len, (t, i) => {
    if (i % 16 === 0) lp.set(110 + 4200 * Math.exp(-t * 6.5 / size)); if (R() < 26 * Math.exp(-t * 1.6) / SR) { grain = 0.5 + R() * 0.5; cr.set(1500 + R() * 4500); } grain *= 0.9975; am += (white() - am) * 0.0009;
    const crack = hp.run(white()).hp * Math.exp(-t * 48) * 0.9, sub = Math.sin(ph(t)) * env(t, 0.004, 0.42 * size) * 1.25, body = lp.run(white()).lp * env(t, 0.003, 0.5 * size) * 2.6, tail = lp2.run(white()).lp * env(t, 0.12, 0.95 * size) * (2.4 + am * 46);
    return Math.tanh((crack + sub + body + tail * 0.8) * 1.5) * 0.9 * fade(t, len, 0.5) + cr.run(white()).bp * grain * 0.13;
  });
}
export function missile(sec) { // ignition, then the motor flies away
  const len = Math.max(1.1, sec), bp = new SVF(600, 0.9), lp = new SVF(260), ph = sweep((t) => 45 + 120 * Math.exp(-t * 22));
  return make(len, (t, i) => { if (i % 16 === 0) bp.set(520 + 2300 * Math.exp(-((t - 0.16) ** 2) / 0.02) + 700 * Math.exp(-t * 2)); const w = white(), e = env(t, 0.025, 0.5); return Math.tanh((bp.run(w).bp * e * 1.7 + lp.run(w).lp * e * 1.6 + Math.sin(ph(t)) * Math.exp(-t * 14) * 0.9) * 1.3) * fade(t, len, 0.3); });
}
export function cannon(sec) { // our rotary gun: one long burr
  const len = sec + 0.35, rate = 58, bp = new SVF(1500, 0.8), lp = new SVF(420), wh = new Saw(410); let k = -1, e = 0, j = 1;
  return make(len, (t) => { const s = Math.floor(t * rate); if (s !== k && t < sec) { k = s; e = 1; j = 0.75 + R() * 0.4; } e *= 0.9973; const w = white(); return Math.tanh((bp.run(w).bp * e * e * 1.5 + lp.run(w).lp * e * 2.6 + Math.sin(TAU * rate * t) * e * 0.5) * j * 2) * 0.8 * fade(t, len, 0.3) + wh.run() * 0.012 * clamp(t * 12) * clamp((len - t) * 4); });
}
export function enemyGun(sec) {
  const len = sec + 0.3, lp = new SVF(900, 0.8), ph = 0; let k = -1, a = 0;
  return make(len, (t) => { const s = Math.floor(t * 13); if (s !== k && t < sec) { k = s; a = t; } const u = t - a; return Math.tanh((lp.run(white()).lp * Math.exp(-u * 38) * 2.2 + Math.sin(TAU * (70 * u + 6 * (1 - Math.exp(-u * 40)))) * Math.exp(-u * 26)) * 1.4) * 0.8 * fade(t, len, 0.2); });
}
export function bulletSplash() { // one round hitting the water
  const f = 260 + R() * 160, bp = new SVF(1300 + R() * 1400, 0.7), hp = new SVF(2600); return make(0.42, (t) => { const w = white(); return Math.sin(TAU * f * t * Math.exp(-t * 16)) * Math.exp(-t * 42) * 0.8 + bp.run(w).bp * env(t, 0.003, 0.05) * 1.1 + hp.run(w).hp * env(t, 0.03, 0.1) * 0.22; });
}
export function falling(sec) { // burning wreck screaming down
  const s = [1, 1.006, 1.51].map((m) => new Saw(m)), bp = new SVF(900, 2.2), lp = new SVF(380);
  return make(sec, (t, i) => { const u = t / sec, f = lerp(880, 250, u ** 1.4) * (1 + 0.025 * Math.sin(t * 38 * (1 + u))), v = s.reduce((a, o) => a + o.run(f), 0) * 0.2; if (i % 16 === 0) bp.set(f * 2.1); return (bp.run(v).bp * 0.75 + lp.run(white()).lp * 1.1 * (0.7 + 0.3 * Math.sin(t * 61))) * (0.12 + 0.88 * u ** 1.5) * clamp(t * 6) * fade(t, sec, 0.03); });
}
export function splash(size = 1) { // the river blows up: slam, rising wall of water, then it rains back down
  const len = 4.2, ph = sweep((t) => 30 + 62 * Math.exp(-t * 7)), lp = new SVF(900, 0.6), bp = new SVF(500, 0.8), hp = new SVF(3400), dr = new SVF(2000, 2); let g = 0;
  return make(len, (t, i) => {
    if (i % 16 === 0) { lp.set(500 + 5200 * clamp(t / 0.28) * Math.exp(-Math.max(0, t - 0.28) * 1.3)); bp.set(320 + 500 * Math.exp(-t * 3)); } if (R() < (clamp((t - 0.7) / 0.6) * Math.exp(-Math.max(0, t - 1.5) * 0.9) * 90) / SR) { g = 0.4 + R() * 0.6; dr.set(900 + R() * 3600); } g *= 0.996;
    const w = white(), slam = Math.tanh(Math.sin(ph(t)) * env(t, 0.004, 0.42) * 2) * 0.9, wall = lp.run(w).lp * env(t, 0.07, 0.75) * 1.7 + bp.run(w).bp * env(t, 0.02, 0.4) * 1.5, rain = hp.run(w).hp * clamp((t - 0.35) / 0.9) * Math.exp(-Math.max(0, t - 1.2) * 1.15) * 0.34;
    return Math.tanh((slam + wall) * 1.15) * (0.75 + 0.25 * size) * fade(t, len, 0.8) + rain * fade(t, len, 0.8) + dr.run(white()).bp * g * 0.2;
  });
}
export function whoosh(sec = 0.9, lo = 350, hi = 3200, peak = 0.5) { const bp = new SVF(lo, 1.1), lp = new SVF(lo); return make(sec, (t, i) => { const u = t / sec, e = u < peak ? (u / peak) ** 2 : ((1 - u) / (1 - peak)) ** 1.6; if (i % 16 === 0) { bp.set(lo * (hi / lo) ** (u < peak ? u / peak : 1 - 0.7 * (u - peak) / (1 - peak))); } const w = white(); return (bp.run(w).bp * 1.2 + lp.run(w).lp * 0.8) * e; }); }
export function drop(sec = 2.6, a = 88, b = 22) { const ph = sweep((t) => b + (a - b) * Math.exp((-t * 3.2) / sec)); return make(sec, (t) => Math.tanh(Math.sin(ph(t)) * 1.8) * env(t, 0.01, sec * 0.45) * fade(t, sec, 0.4)); }
export const beep = (f, sec = 0.05) => make(sec, (t) => (Math.sin(TAU * f * t) + 0.25 * Math.sin(TAU * f * 2 * t)) * clamp(t * 700) * fade(t, sec, 0.012));
export const key = () => { const bp = new SVF(1700 + R() * 1500, 1.4), f = 170 + R() * 60; return make(0.05, (t) => bp.run(white()).bp * Math.exp(-t * 210) + Math.sin(TAU * f * t) * Math.exp(-t * 120) * 0.35); };
export const confirm = () => make(0.4, (t) => (Math.sin(TAU * 880 * t) * Math.exp(-t * 16) + (t > 0.08 ? Math.sin(TAU * 1318.5 * (t - 0.08)) * Math.exp(-(t - 0.08) * 11) : 0)) * clamp(t * 400) * fade(t, 0.4, 0.05));

// the toy look sounds like a cheap 8-bit game
const sq = (p, w = 0.5) => (p % 1 < w ? 1 : -1), bits = (x, n = 7) => Math.round(x * n) / n;
export function chipBoom(sec = 0.75) { let v = 0, c = 0; return make(sec, (t) => { c += lerp(9000, 500, clamp(t / sec) ** 0.6) / SR; if (c >= 1) { c -= 1; v = R() > 0.5 ? 1 : -1; } return v * bits(Math.max(0, 1 - t / sec) ** 1.3) * 0.8; }); }
export function chipShot(sec = 0.5) { let p = 0; return make(sec, (t) => { p += lerp(1500, 180, (t / sec) ** 0.5) / SR; return sq(p, 0.25) * bits(1 - t / sec) * 0.6; }); }
export function chipGun(sec) { let p = 0; return make(sec, (t) => { const u = (t * 14) % 1; p += lerp(900, 240, u) / SR; return sq(p) * bits(1 - u) * 0.5; }); }
export const chipBlip = (m, sec = 0.09) => { let p = 0; return make(sec, (t) => { p += hz(m) / SR; return sq(p, 0.5) * bits(1 - (0.6 * t) / sec) * 0.5 * fade(t, sec, 0.004); }); };

export function engine(sec, speedAt, burnAt) { // roar, afterburner crackle and turbine whine; one extra second is folded in so the loop has no seam
  const x = SR, n = Math.round(sec * SR), o = new Float32Array(n + x), lp = new SVF(420, 0.6), bp = new SVF(120, 1.1), hi = new SVF(1800, 0.7), ck = new SVF(700, 0.8); let p = 0, p2 = 0, s = 0, b = 0, br = 0, cr = 0;
  for (let i = 0; i < n + x; i++) {
    const t = (i / SR) % sec; if (i % 64 === 0) { s = clamp((speedAt(t) - 640) / 290); b = burnAt(t); lp.set(300 + 420 * s + 260 * b); bp.set(82 + 40 * s); hi.set(1500 + 1300 * s); p2 = 1500 + 900 * s; }
    const w = white(); br = br * 0.996 + w * 0.06; if (R() < (60 * b) / SR) cr = 0.6 + R() * 0.8; cr *= 0.994; p += (TAU * p2) / SR;
    o[i] = Math.tanh(lp.run(w).lp * (0.7 + 0.5 * b) + bp.run(br).bp * 1.6 + ck.run(white()).lp * cr * 0.9 * b) * 0.7 + hi.run(w).bp * 0.07 + (Math.sin(p) + 0.5 * Math.sin(p * 1.503)) * 0.008;
  }
  for (let i = 0; i < x; i++) { const k = i / x; o[i] = o[i] * Math.sqrt(k) + o[n + i] * Math.sqrt(1 - k); } return o.subarray(0, n);
}
export { sq, bits };

// ---------- extra sounds for the playable version (v3)
export function flares(n = 12, gap = 0.035) { // a string of pops, each followed by burning magnesium
  const len = n * gap + 1.5, hp = new SVF(3200, 0.7), bp = new SVF(1100, 1.2); let k = -1, e = 0, burn = 0;
  return make(len, (t) => { const s = Math.floor(t / gap); if (s !== k && s < n) { k = s; e = 0.75 + R() * 0.4; } e *= 0.9978; burn += ((t < n * gap + 0.3 ? 1 : 0) - burn) * 0.0002; const w = white(); return Math.tanh((bp.run(w).bp * e * e * 2.2 + Math.sin(TAU * 118 * t) * e * e * 0.7) * 1.5) * 0.8 + hp.run(w).hp * burn * (0.16 + 0.12 * R()) * fade(t, len, 0.6); });
}
export function metalHit() { // a missile fragment tears into the airframe
  const f = [212, 347, 521, 893, 1430].map((x) => [x * (0.97 + R() * 0.06), R() * TAU, 5 + R() * 9]), lp = new SVF(1500), ph = sweep((t) => 38 + 95 * Math.exp(-t * 14));
  return make(1.5, (t, i) => { if (i % 16 === 0) lp.set(200 + 5200 * Math.exp(-t * 9)); return Math.tanh((lp.run(white()).lp * env(t, 0.002, 0.24) * 2.6 + Math.sin(ph(t)) * env(t, 0.003, 0.3) * 1.2 + f.reduce((a, [x, p, d]) => a + Math.sin(TAU * x * t + p) * Math.exp(-t * d), 0) * 0.16) * 1.4) * 0.9 * fade(t, 1.5, 0.3); });
}
export const plink = () => { const f = 1500 + R() * 1900, bp = new SVF(f, 3); return make(0.16, (t) => (bp.run(white()).bp * Math.exp(-t * 60) * 1.4 + Math.sin(TAU * f * t) * Math.exp(-t * 38) * 0.4) * fade(t, 0.16, 0.03)); }; // bullet on metal
export const warn = () => make(0.085, (t) => Math.tanh((Math.sin(TAU * 1980 * t) + 0.5 * Math.sin(TAU * 990 * t)) * 1.4) * 0.6 * clamp(t * 500) * fade(t, 0.085, 0.012)); // missile alarm, repeated faster as it gets closer
export const rise = () => make(0.75, (t) => [587.3, 880, 1174.7].reduce((a, f, i) => { const u = t - i * 0.09; return a + (u > 0 ? (Math.sin(TAU * f * u) + 0.3 * Math.sin(TAU * f * 2 * u)) * Math.exp(-u * 6) * clamp(u * 300) : 0); }, 0) * 0.4 * fade(t, 0.75, 0.1)); // wave cleared
