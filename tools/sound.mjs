// Builds the soundtrack of v2-quality-check (music + war effects, no narration) from the same script that drives the picture.
// Everything is synthesised here, no samples. Run "npm run sound:quality-check" after changing times in src/v2/script.js. Needs ffmpeg.
import { build } from 'esbuild';
import { execFileSync as run, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SR, Bus, SVF, clamp, lerp, db, make, reverb, limiter } from './sound/dsp.mjs';
import * as fx from './sound/sfx.mjs';
import { makeMusic } from './sound/music.mjs';
const narrate = () => []; // this package has no narration

const here = (p) => fileURLToPath(new URL(p, import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'jetsnd-')), swap = here('../src/v2'), PAD = 0.5; // PAD: spare sound around the loop, so it repeats without a gap
const VOL = { sfx: 0.8, music: 0.74, engine: 0.17, voice: 1 }, UNDER = { music: 0.34, sfx: 0.3 }, LUFS = -14, FREE = true;

// ---------- read the show
await build({ stdin: { resolveDir: here('../src'), contents: "export * from './script.js'; export * from './clock.js'; export { speed, pos, cameraPose } from './flight.js'; export { enemyPos } from './fx.js'; export { PerspectiveCamera } from 'three';" }, bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'show.mjs'), logLevel: 'error',
  plugins: [{ name: 'v2', setup(b) { b.onResolve({ filter: /^\.\/(script|overlay|voice|fonts)\.js$/ }, (a) => { const p = join(swap, basename(a.path)); return { path: existsSync(p) ? p : join(dirname(a.importer), a.path) }; }); } }] });
const S = await import(pathToFileURL(join(dir, 'show.mjs'))), { T, WALL, wall, rate, ENEMIES, MISSILES, GUNS, STRAFES, SLOW, warp } = S, WIPES = FREE ? [] : S.WIPES, CAPTIONS = FREE ? [] : S.CAPTIONS;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const toyAmt = (t) => { t = ((t % T) + T) % T; let k = 0; for (const [a, b, from, to] of WIPES) { const u = smooth(a, b, t); if (to === 0) k += u; if (from === 0) k -= u; } return clamp(k); }, toy = (t) => toyAmt(t) > 0.5;
const cam = new S.PerspectiveCamera(62, 9 / 16, 2, 20000);
const where = (i, t) => { const p = S.enemyPos(i, t); S.cameraPose(t, cam, 0); cam.updateProjectionMatrix(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); const d = p.distanceTo(cam.position); p.project(cam); return { pan: clamp(p.x * 0.65, -0.8, 0.8), g: clamp((210 / d) ** 0.7, 0.45, 1.15) }; };
const burn = (t) => FREE ? 0.95 : clamp(smooth(warp(20.6), warp(21.6), t) * 0.72 + smooth(warp(22.5), warp(25), t) * 0.4 + (t < warp(2.9) ? 0.95 : 0) - smooth(warp(29.5), warp(32.5), t) * 0.15);

// ---------- effects on the script clock, so slow motion can stretch them like film
const W = new Bus(T), log = [];
for (const [i, e] of ENEMIES.entries()) {
  const { pan, g } = where(i, e.kill - 0.02);
  if (toy(e.kill)) W.add(fx.chipBoom(e.tank ? 0.9 : 0.75), e.kill, 0.8, pan * 0.6); else W.add(fx.explosion(e.tank ? 1.25 : 1), e.kill, 0.95 * g * (e.crash ? 0.85 : 1), pan, 0.5);
  log.push(['ledakan', e.kill]);
  if (e.crash) { const c = e.crash, hit = e.kill + c.fall, p = clamp(c.x / 80, -0.7, 0.7); W.add(fx.falling(c.fall), e.kill, 0.62, pan, 0.35, p); W.add(fx.splash(c.size || 1), hit, 1.15 * (c.size || 1), p, 0.45, p * 1.2); W.add(fx.explosion(0.8), hit, 0.45, p, 0.4); log.push(['jatuh ke air', hit]); }
}
for (const m of MISSILES) { const p = where(m.target, m.hit - 0.05).pan; if (toy(m.a)) W.add(fx.chipShot(0.5), m.a, 0.5, m.side * 0.3); else W.add(fx.missile(Math.max(1.2, m.hit - m.a)), m.a, 0.62, m.side * 0.5, 0.25, p); }
for (const g of GUNS) if (toy(g.a)) W.add(fx.chipGun(g.b - g.a), g.a, 0.45); else if (g.from === undefined) W.add(fx.cannon(g.b - g.a), g.a, 0.62, 0.05, 0.3); else W.add(fx.enemyGun(g.b - g.a), g.a, 0.3, where(g.from, g.a).pan, 0.4);
for (const s of STRAFES) { W.add(fx.enemyGun(s.b - s.a), s.a - 0.1, 0.34, s.x0 / 90, 0.4, s.x1 / 90); const n = Math.round((s.b - s.a) / 0.055); for (let i = 0; i < n; i += 2) { const u = i / (n - 1); W.add(fx.bulletSplash(), lerp(s.a, s.b, u), 0.34 * (0.7 + 0.5 * u), lerp(s.x0, s.x1, u) / 50, 0.2); } }
W.add(fx.whoosh(1.3, 130, 900, 0.55), S.BRIDGE - 0.68, 0.7, 0, 0.5); // under the bridge
W.add(fx.whoosh(4.4, 180, 700, 0.5), warp(18.4), 0.32, -0.4, 0.4, 0.4); // through the clouds
const en = new Bus(T), roar = fx.engine(T, S.speed, burn); for (let i = 0; i < roar.length; i++) roar[i] *= 1 - toyAmt(i / SR); en.add(roar, 0, 1, 0, 0.12);
{ let p = 0; en.add(make(T, (t) => { const k = toyAmt(t); if (!k) return 0; p += (62 + 5 * Math.sin(t * 9)) / SR; return fx.sq(p) * k * 0.16 * (0.7 + 0.3 * fx.sq(t * 11)); }), 0, 1); }

function toWall(x) { const n = Math.round(WALL * SR), m = x.length, o = new Float32Array(n); let t = 0; for (let i = 0; i < n; i++) { const f = t * SR, j = Math.floor(f), u = f - j, a = x[(j - 1 + m) % m], b = x[j % m], c = x[(j + 1) % m], d = x[(j + 2) % m]; o[i] = b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a))); t += rate(t) / SR; } return o; }
const sfx = new Bus(WALL); for (const k of ['L', 'R', 'sL', 'sR']) { const a = toWall(W[k]), b = toWall(en[k]); for (let i = 0; i < sfx.n; i++) sfx[k][i] = a[i] * VOL.sfx + b[i] * VOL.engine; }
const loud = Float32Array.from(sfx.L, (v, i) => Math.max(Math.abs(v), Math.abs(sfx.R[i])));

// ---------- effects on the viewer's clock
const add = (x, t, ...r) => sfx.add(x, wall(t), ...r);
for (const [a, b, , to] of WIPES) { if (to === 0) { [74, 69, 65, 62, 57].forEach((m, i) => add(fx.chipBlip(m), a + i * 0.09, 0.42, -0.5 + i * 0.25)); } else { add(fx.whoosh(b - a, 260, 3600, 0.6), a, 0.34, -0.8, 0.3, 0.8); add(fx.drop(1.1, 74, 34), a + 0.1, 0.4, 0, 0.2); } }
for (const c of CAPTIONS) if (c.prompt) { const a0 = c.a + 1.8, n = c.prompt.length; for (let i = 0; i < n; i += 3) add(fx.key(), a0 + i / 34, 0.16 + 0.06 * Math.sin(i * 7), 0.15); add(fx.confirm(), a0 + n / 34 + 0.05, 0.11, 0.25, 0.2); }
{ const c = CAPTIONS.find((q) => q.head.includes('~')); if (c) for (let i = 0; i < 24; i += 2) add(fx.key(), c.a + 0.3 + i * 0.034, 0.2, -0.1); }
for (const m of MISSILES) { const t0 = m.a - 0.55; for (let i = 0; i < 6; i++) add(toy(m.a) ? fx.chipBlip(81, 0.04) : fx.beep(1480, 0.045), t0 + 0.5 * (1 - (1 - i / 6) ** 1.4), toy(m.a) ? 0.14 : 0.085, 0.1); } // lock-on
for (const [a, b, c, d] of SLOW) { add(fx.whoosh(1.1, 3000, 240, 0.12), a - 0.05, 0.4, 0, 0.5); add(fx.drop(3.2, 92, 21), b, 0.95, 0, 0.25); add(fx.whoosh(wall(d) - wall(c) + 0.5, 240, 5200, 0.86), c, 0.62, 0.7, 0.3, -0.2); // the spray goes past the camera
  const hp = new SVF(2800, 0.7); add(make(2.2, (t) => hp.run(Math.random() * 2 - 1).hp * clamp(t * 12) * Math.exp(-t * 1.9) * 0.5), d - 0.1, 0.3, 0.2, 0.3); }

// ---------- music follows the story
const slow = SLOW[0], tale = S.CAPTIONS, step = (n) => tale.find((c) => c.step === n).a, last = tale[tale.length - 1].a, toys = S.WIPES.filter((w) => w[3] === 0).map((w) => w[0]);
const parts = [['hook', 0], ['toy', toys[0] + 0.3], ['geo', step('1/6')], ['pbr', step('2/6')], ['sky', step('3/6')], ['calm', tale.find((c) => c.a > step('3/6')).a], ['cloud', step('4/6')], ['fight', step('5/6')], ['speed', step('6/6')], ['build', tale.find((c) => c.a > step('6/6')).a], ['slow', slow[0]], ['climax', slow[3]], ['toy', toys[1] + 0.2], ['final', last - 0.6]].map(([n, t]) => [FREE ? { toy: 'fight', geo: 'fight', pbr: 'fight', sky: 'speed', calm: 'speed' }[n] || n : n, t]).filter(([n], i, a) => !i || a[i - 1][0] !== n).map(([n, t]) => [n, wall(t)]);
const mus = makeMusic(WALL, parts);

// ---------- mix
const N = sfx.n, L = new Float32Array(N), Rr = new Float32Array(N), duck = new Float32Array(N); let e = 0; const up = Math.exp(-1 / (0.004 * SR)), dn = Math.exp(-1 / (0.28 * SR));
for (let p = 0; p < 2; p++) for (let i = 0; i < N; i++) { const x = loud[i]; e = x > e ? x + (e - x) * up : x + (e - x) * dn; duck[i] = 1 - 0.55 * clamp((e - 0.18) / 0.7); } // explosions push the music back for a moment
const canyon = { pre: 0.03, dark: 3000, taps: [[0.27, 0.5], [0.46, 0.32], [0.71, 0.18]] }, hall = { pre: 0.02, dark: 4200 };
const wet = [reverb(sfx.sL, 2.6, { ...canyon, seed: 1 }), reverb(sfx.sR, 2.6, { ...canyon, seed: 2 }), reverb(mus.sL, 2, { ...hall, seed: 3 }), reverb(mus.sR, 2, { ...hall, seed: 4 })];
const tone = (x) => { const lo = new SVF(115), hi = new SVF(2600), mid = new SVF(900, 0.6); for (let i = 0; i < x.length; i++) { const v = x[i]; x[i] = v - lo.run(v).lp * 0.4 + hi.run(v).hp * 0.75 + mid.run(v).bp * 0.3; } }; // less sub, more bite, so it also works on a phone speaker
const stem = (a, b) => { const o = Buffer.alloc((N) * 8); for (let i = 0; i < N; i++) { o.writeFloatLE(a[i], i * 8); o.writeFloatLE(b[i], i * 8 + 4); } return o; };
const sL = new Float32Array(N), sR = new Float32Array(N), mL = new Float32Array(N), mR = new Float32Array(N), hL = new SVF(26), hR = new SVF(26);
for (let i = 0; i < N; i++) { sL[i] = sfx.L[i] + wet[0][i] * 0.7; sR[i] = sfx.R[i] + wet[1][i] * 0.7; mL[i] = (mus.L[i] + wet[2][i] * 0.75) * VOL.music * duck[i]; mR[i] = (mus.R[i] + wet[3][i] * 0.75) * VOL.music * duck[i]; }
for (const x of [sL, sR, mL, mR]) tone(x);
// narration: music and effects step back while the voice speaks, starting just before each line
const says = narrate(CAPTIONS, wall), vo = new Float32Array(N), talk = new Float32Array(N); for (const v of says) { const o = Math.round(v.at * SR); for (let i = 0; i < v.x.length; i++) vo[(o + i) % N] += v.x[i] * VOL.voice; for (let i = -Math.round(0.09 * SR); i < v.x.length; i++) talk[(o + i + N) % N] = 1; }
{ let v = 0; const a = 1 - Math.exp(-1 / (0.035 * SR)), r = 1 - Math.exp(-1 / (0.16 * SR)); for (let p = 0; p < 2; p++) for (let i = 0; i < N; i++) { v += (talk[i] - v) * (talk[i] > v ? a : r); if (p) { const m = 1 - (1 - UNDER.music) * v, s = 1 - (1 - UNDER.sfx) * v; mL[i] *= m; mR[i] *= m; sL[i] *= s; sR[i] *= s; } } }
const measure = (a, b) => { const o = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { input: stem(a, b), maxBuffer: 1e9 }).stderr.toString(), s = o.slice(o.lastIndexOf('Summary')); return { I: +s.match(/I:\s+(-?[\d.]+)/)[1], LRA: +s.match(/LRA:\s+(-?[\d.]+)/)[1], TP: +s.match(/Peak:\s+(-?[\d.]+)/)[1] }; };
const BED = 0.57, bed = process.env.STEMS ? [new Float32Array(N), new Float32Array(N)] : null; // level of music + effects against the voice
const mixDown = (gain) => { for (let i = 0; i < N; i++) { L[i] = Math.tanh((sL[i] + mL[i]) * BED * 0.8) * 1.2; Rr[i] = Math.tanh((sR[i] + mR[i]) * BED * 0.8) * 1.2; } if (bed) { bed[0].set(L); bed[1].set(Rr); } for (let i = 0; i < N; i++) { L[i] = (L[i] + vo[i]) * gain; Rr[i] = (Rr[i] + vo[i]) * gain; } for (let i = 0; i < N; i++) { L[i] = hL.run(L[i]).hp; Rr[i] = hR.run(Rr[i]).hp; } limiter(L, Rr, db(FREE ? -4 : -2.6)); return measure(L, Rr); };
let gain = 1, m; for (let k = 0; k < 4; k++) { m = mixDown(gain); if (Math.abs(m.I - LUFS) < 0.25) break; gain *= db((LUFS - m.I) * 1.15); }
console.log('effects', measure(sL, sR), '\nmusic', measure(mL, mR), '\nmix', m, 'gain', gain.toFixed(2), 'length', WALL.toFixed(3));

const P = Math.round(PAD * SR), out = Buffer.alloc((N + 2 * P) * 8); for (let i = 0; i < N + 2 * P; i++) { const j = (i - P + N) % N; out.writeFloatLE(L[j], i * 8); out.writeFloatLE(Rr[j], i * 8 + 4); }
run('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', '-c:a', 'aac', '-b:a', '160k', here(FREE ? '../src/v2-quality-check/sound.m4a' : '../src/v2/sound.m4a')], { input: out, maxBuffer: 1e9 });
if (process.env.STEMS) { for (const [n, a, b] of [['sfx', sL, sR], ['music', mL, mR], ['mix', L, Rr], ['voice', vo, vo], ['bed', ...bed]]) run('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', join(process.env.STEMS, n + '.wav')], { input: stem(a, b), maxBuffer: 1e9 }); writeFileSync(join(process.env.STEMS, 'events.json'), JSON.stringify({ says: says.map((v) => [v.at, v.x.length / SR]), parts, events: log.map(([n, t]) => [n, t, wall(((t % T) + T) % T)]) })); }
rmSync(dir, { recursive: true });
