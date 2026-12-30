// War score in D minor. The beat grid is fitted to the loop, and each part of the story switches layers on and off.
import { SR, TAU, SVF, Saw, Bus, make, env, fade, white, R, clamp, lerp, hz } from './dsp.mjs';
import { sq, bits, whoosh } from './sfx.mjs';

// how loud each layer is in each part of the story
export const MIX = {
  hook:   { drums: 1, snare: 0.6, hat: 0.5, ost: 0.9, bass: 0.9, brass: 0.7, pad: 0.3, choir: 0.5, theme: 0.8 },
  toy:    { chip: 1 },
  geo:    { drums: 0.5, bass: 0.55, hat: 0.35 },
  pbr:    { drums: 0.55, snare: 0.2, bass: 0.65, hat: 0.4, ost: 0.6 },
  sky:    { drums: 0.35, bass: 0.5, ost: 0.4, pad: 0.9, theme: 0.45 },
  calm:   { pad: 0.9, hat: 0.2 },
  cloud:  { drums: 0.5, bass: 0.5, ost: 0.5, pad: 0.8, choir: 0.6, hat: 0.3 },
  fight:  { drums: 1, snare: 0.6, hat: 0.6, ost: 0.95, bass: 0.95, brass: 0.8, pad: 0.2 },
  speed:  { drums: 1, snare: 0.7, hat: 0.7, ost: 1, bass: 1, brass: 0.7, choir: 0.4, theme: 0.7 },
  build:  { drums: 0.7, hat: 0.6, ost: 0.9, bass: 0.8, pad: 0.5, choir: 0.5, roll: 1 },
  slow:   {},
  climax: { drums: 1.05, snare: 0.8, hat: 0.7, ost: 1, bass: 1, brass: 0.9, choir: 0.9, theme: 1 },
  final:  { drums: 1, snare: 0.7, hat: 0.6, ost: 0.95, bass: 0.95, brass: 0.8, choir: 0.7, theme: 0.9 },
};
const ROOT = [38, 34, 41, 36], CH = [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7]]; // Dm Bb F C
const THEME = [[[0, 1.5, 62], [1.5, 0.5, 65], [2, 2, 69]], [[0, 1.5, 70], [1.5, 0.5, 69], [2, 2, 65]], [[0, 1.5, 69], [1.5, 0.5, 67], [2, 1, 65], [3, 1, 72]], [[0, 3, 67], [3, 1, 64]]];
const OST = [0, 0, 7, 0, 12, 0, 7, 0, 't', 0, 7, 0, 12, 0, 7, 't'];

const taiko = (f = 52, v = 1) => { const lp = new SVF(1100, 0.7), sl = new SVF(2600, 0.9); let p = 0; return make(0.9, (t) => { p += (TAU * (f + f * 1.5 * Math.exp(-t * 26))) / SR; const w = white(); return Math.tanh((Math.sin(p) * env(t, 0.002, 0.2) * 1.4 + lp.run(w).lp * Math.exp(-t * 30) * 1.5 + sl.run(w).bp * Math.exp(-t * 85) * 0.7) * (0.8 + v)) * 0.8 * fade(t, 0.9, 0.1); }); };
const snare = (v) => { const bp = new SVF(2100, 0.6), hp = new SVF(900); return make(0.24, (t) => { const w = white(); return (hp.run(bp.run(w).bp).hp * Math.exp(-t * 21) * 1.3 + Math.sin(TAU * 196 * t) * Math.exp(-t * 34) * 0.45) * v; }); };
const hat = (v, open) => { const hp = new SVF(7200, 0.8); return make(open ? 0.16 : 0.05, (t) => hp.run(white()).hp * Math.exp(-t * (open ? 24 : 90)) * v); };
const strings = (m, len) => { const o = [-9, 0, 8].map((c) => new Saw(hz(m + c / 100))), lp = new SVF(2000, 0.9), hp = new SVF(150); return make(len + 0.09, (t, i) => { if (i % 16 === 0) lp.set(600 + 2700 * Math.exp(-t * 15)); return hp.run(lp.run(o.reduce((a, s) => a + s.run(), 0) * 0.33 + white() * 0.05 * Math.exp(-t * 40)).lp).hp * clamp(t / 0.006) * Math.exp(-t * 5.5) * fade(t, len + 0.09, 0.05); }); };
const brass = (m, len, bright = 1) => { const o = [-12, -4, 5, 11].map((c) => new Saw(hz(m + c / 100))), lp = new SVF(600, 0.9); return make(len + 0.22, (t, i) => { const e = clamp(t / 0.07) * (0.62 + 0.38 * Math.exp(-t * 3)); if (i % 16 === 0) lp.set(260 + bright * 2300 * e); const vib = 1 + 0.0035 * Math.sin(TAU * 5.2 * t) * clamp(t * 2 - 0.5); return Math.tanh(lp.run(o.reduce((a, s) => a + s.run(vib), 0) * 0.3).lp * 1.7) * clamp(t / 0.035) * fade(t, len + 0.22, 0.2) * 0.8; }); };
const braam = (m, len = 2.6) => { const o = [-14, 0, 9, 1190, 1207].map((c) => new Saw(hz(m + c / 100))), lp = new SVF(300, 1.1), f1 = new SVF(520, 3); return make(len, (t, i) => { const e = clamp(t / 0.09) * Math.exp(-Math.max(0, t - 0.25) * 1.25); if (i % 16 === 0) lp.set(140 + 1900 * e); const x = Math.tanh(o.reduce((a, s) => a + s.run(), 0) * 0.55); const y = lp.run(x).lp; return Math.tanh((y + f1.run(y).bp * 0.6) * 1.8) * clamp(t / 0.03) * (0.25 + 0.75 * e) * fade(t, len, 0.7); }); };
const bassN = (m, len) => { const s = new Saw(hz(m)), lp = new SVF(300, 1); let p = 0; return make(len, (t, i) => { p += (TAU * hz(m)) / SR; if (i % 16 === 0) lp.set(140 + 700 * Math.exp(-t * 16)); return Math.tanh((lp.run(s.run()).lp * 0.8 + Math.sin(p) * 0.8) * 1.3) * clamp(t / 0.005) * fade(t, len, 0.03) * 0.7; }); };
const pad = (m, len, d) => { const o = [-11 - d, 3 + d, 12].map((c) => new Saw(hz(m + c / 100))), lp = new SVF(700, 0.7); return make(len + 1.2, (t, i) => { if (i % 32 === 0) lp.set(560 + 420 * Math.sin((Math.PI * t) / len)); return lp.run(o.reduce((a, s) => a + s.run(), 0) * 0.3).lp * clamp(t / 0.6) * fade(t, len + 1.2, 1.2); }); };
const choir = (m, len, d) => { const o = [-13 + d, 6 - d].map((c) => new Saw(hz(m + c / 100))), F = [[650, 6, 1], [1080, 7, 0.55], [2650, 9, 0.22]].map(([f, q, g]) => [new SVF(f, q), g]); return make(len + 0.7, (t) => { const x = o.reduce((a, s) => a + s.run(1 + 0.004 * Math.sin(TAU * 4.8 * t + d)), 0) * 0.5 + white() * 0.04; return F.reduce((a, [f, g]) => a + f.run(x).bp * g, 0) * clamp(t / 0.22) * fade(t, len + 0.7, 0.65); }); };
const chipLead = (m, len) => { let p = 0; return make(len, (t) => { p += (hz(m) * (1 + 0.006 * Math.sin(TAU * 6 * t))) / SR; return sq(p, 0.25) * bits(clamp(1 - (0.55 * t) / len)) * fade(t, len, 0.012) * 0.4; }); };
const chipBass = (m, len) => { let p = 0; return make(len, (t) => { p = (p + hz(m) / SR) % 1; return bits(1 - 4 * Math.abs(p - 0.5), 8) * fade(t, len, 0.01) * 0.7; }); };

export function fitBeats(D, marks) { // tempo whose beats land closest to the cuts in the story
  let best = null; for (let n = 128; n <= 156; n += 4) { const b = D / n, e = marks.reduce((s, m) => s + Math.abs(m / b - Math.round(m / b)) * b, 0) / marks.length; if (!best || e < best.e) best = { n, b, e }; } return best;
}
export function makeMusic(D, parts) { // parts: [name, start on the watch]
  const { n, b, e } = fitBeats(D, parts.map((p) => p[1]).filter((x) => x > 0)), S = b / 4, bus = new Bus(D), P = parts.map(([name, at]) => ({ name, k: Math.round(at / S / 2) * 2 })); // section starts snap to an eighth note
  console.log(`music: ${(60 / b).toFixed(1)} bpm, ${n} beats, cuts are ${(e * 1000).toFixed(0)} ms from a beat on average`);
  const partAt = (k) => { let i = P.length - 1; while (P[i].k > k) i--; return i; }, end = (i) => (i + 1 < P.length ? P[i + 1].k : n * 4), G = (k) => MIX[P[partAt(k)].name];
  const T = (k, h = 0.004) => k * S + (R() - 0.5) * h; // tiny human timing
  for (let k = 0; k < n * 4; k++) {
    const g = G(k), bar = Math.floor(k / 16) % 4, s = k % 16, r = ROOT[bar], ch = CH[bar], left = end(partAt(k)) - k;
    if (g.drums) { const hit = { 0: 1, 3: 0.55, 6: 0.8, 8: 0.45, 10: 0.7, 12: 0.85, 14: 0.4 }[s]; if (hit) bus.add(taiko(s === 0 ? 46 : 52 + (s % 4) * 3, hit), T(k), 0.72 * hit * g.drums, (s % 3) * 0.16 - 0.16, 0.22); if (s % 2 && R() < 0.3) bus.add(taiko(92, 0.3), T(k), 0.16 * g.drums, R() - 0.5, 0.3); }
    if (g.snare && (s === 4 || s === 12 || (bar === 3 && s > 12))) bus.add(snare(1), T(k), 0.42 * g.snare, 0.08, 0.25);
    if (g.snare && g.snare > 0.5 && (s === 7 || s === 9 || s === 15)) bus.add(snare(1), T(k), 0.13 * g.snare, -0.1, 0.2);
    if (g.hat && s % 2 === 0) bus.add(hat(1, s % 8 === 4), T(k), 0.085 * g.hat * (s % 4 ? 0.7 : 1), 0.35, 0.05);
    if (g.ost) { const v = OST[s] === 't' ? ch[1] : OST[s], m = r + 12 + v; bus.add(strings(m, S * 0.85), T(k, 0.006), 0.42 * g.ost * (s % 4 ? 0.75 : 1), -0.35, 0.22); bus.add(strings(m + 12, S * 0.8), T(k, 0.008), 0.22 * g.ost * (s % 4 ? 0.7 : 1), 0.38, 0.25); }
    if (g.bass && s % 2 === 0) bus.add(bassN(r, S * 1.8), k * S, 0.42 * g.bass * (s % 4 ? 0.75 : 1), 0, 0.02);
    if (g.brass && (s === 0 || (s === 6 && bar !== 3) || (s === 12 && bar % 2))) for (const [i, c] of [...ch, 12].entries()) bus.add(brass(r + 12 + c, s ? S * 1.6 : S * 3, 0.9), T(k), 0.17 * g.brass, i * 0.25 - 0.4, 0.35);
    if (s === 0 || k === P[partAt(k)].k) { const len = Math.min(16 - s, left) * S; for (const [i, c] of ch.entries()) { if (g.pad) { bus.add(pad(r + 24 + c, len, 0), k * S, 0.2 * g.pad, -0.6 + i * 0.2, 0.4); bus.add(pad(r + 24 + c, len, 4), k * S, 0.2 * g.pad, 0.6 - i * 0.2, 0.4); } if (g.choir) { bus.add(choir(r + 24 + c, len, 0), k * S, 0.3 * g.choir, -0.5 + i * 0.15, 0.6); bus.add(choir(r + 24 + c, len, 3), k * S, 0.3 * g.choir, 0.5 - i * 0.15, 0.6); } } }
    if (s % 2 === 0) for (const [at, len, m] of THEME[bar]) if (at * 4 === s) { const l = Math.min(len * 4, left) * S; if (g.theme) { bus.add(brass(m, l, 0.75), T(k), 0.34 * g.theme, -0.12, 0.45); bus.add(brass(m - 12, l, 0.6), T(k), 0.26 * g.theme, 0.15, 0.4); } if (g.chip) bus.add(chipLead(m + 12, l * 0.92), k * S, 0.34 * g.chip); }
    if (g.chip) { if (s % 4 === 0) bus.add(chipBass(r + 12, S * 1.7), k * S, 0.4 * g.chip); if (s % 4 === 2) bus.add(chipBass(r + 24, S * 1.2), k * S, 0.3 * g.chip); if (s % 4 === 2) bus.add(hat(1), k * S, 0.09 * g.chip); if (s % 8 === 4) bus.add(snare(0.5), k * S, 0.22 * g.chip); }
    if (g.roll) { const u = 1 - left / (end(partAt(k)) - P[partAt(k)].k); bus.add(snare(1), k * S, 0.34 * u ** 1.5, 0.05, 0.25); if (u > 0.5) bus.add(snare(1), (k + 0.5) * S, 0.3 * u ** 1.5, -0.05, 0.25); }
  }
  for (let i = 0; i < P.length; i++) { // seams between the parts
    const { name, k } = P[i], t = k * S; if (['hook', 'fight', 'speed', 'climax', 'final'].includes(name)) { bus.add(braam(26), t, 0.62, 0, 0.4); bus.add(taiko(38, 1), t, 0.9, 0, 0.5); }
    if (['pbr', 'sky', 'cloud'].includes(name)) bus.add(taiko(40, 0.8), t, 0.6, 0, 0.6);
    if (['geo', 'fight', 'speed', 'climax', 'final', 'hook'].includes(name) && name !== 'climax') { const from = MIX[P[(i + P.length - 1) % P.length].name].chip ? 4 : 8; for (let j = from; j > 0; j--) bus.add(taiko(60 + j * 6, 0.7), t - j * S, 0.5 * (1 - j / (from + 3)), j % 2 ? 0.4 : -0.4, 0.3); }
    if (['fight', 'cloud', 'climax'].includes(name)) bus.add(whoosh(2, 300, 5200, 0.97), t - 1.94, 0.26, -0.3, 0.3, 0.3);
    if (name === 'slow') { const len = (end(i) - k) * S, o = [0, 7].map((c) => new Saw(hz(26 + c))), lp = new SVF(160, 1.2); bus.add(make(len, (u, j) => { if (j % 32 === 0) lp.set(110 + 260 * (u / len) ** 3); return lp.run(o[0].run() + o[1].run() * 0.5).lp * clamp(u / 0.5) * fade(u, len, 0.25) * 0.6; }), t, 0.5, 0, 0.4); // low drone and a heartbeat
      for (let q = k + 4; q < end(i) - 2; q += 8) for (const [d, v] of [[0, 1], [1.7, 0.7]]) bus.add(make(0.35, (u) => Math.sin(TAU * (44 * u + 1.1 * (1 - Math.exp(-u * 30)))) * env(u, 0.006, 0.09)), (q + d) * S, 0.85 * v); }
  }
  return bus;
}
