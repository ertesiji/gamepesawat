// Builds the sounds of v3: one file with every effect behind each other (a "sprite"), and one loop of war music.
// Same synthesiser as v2, no samples. Run "npm run sound:v3" after changing something here; the game plays them live from src/v3/sound.js.
import { execFileSync as run, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SR, SVF, clamp, db, reverb, limiter } from './sound/dsp.mjs';
import * as fx from './sound/sfx.mjs';
import { makeMusic } from './sound/music.mjs';

const here = (p) => fileURLToPath(new URL(p, import.meta.url)), GAP = 0.12, MUSIC = 57.6, PAD = 0.5;
const canyon = { pre: 0.03, dark: 3000, taps: [[0.27, 0.5], [0.46, 0.32], [0.71, 0.18]] };
const echo = (x, amt, sec = 1.9) => { const n = x.length + Math.round(sec * SR), dry = new Float32Array(n); dry.set(x); const w = reverb(dry, sec, canyon), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = (dry[i] + w[i] * amt) * clamp((n - i) / (0.3 * SR)); return o; };
const tone = (x) => { const lo = new SVF(115), hi = new SVF(2600), mid = new SVF(900, 0.6); return x.map((v) => v - lo.run(v).lp * 0.4 + hi.run(v).hp * 0.75 + mid.run(v).bp * 0.3); }; // same colour as v2: less sub, more bite
const level = (x, peak) => { const m = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0); return x.map((v) => (v * peak) / m); };

// name: [sound, peak level]. Several takes of a sound are picked at random.
const flat = 4, LIST = {
  boom1: [echo(fx.explosion(1), 0.5), 0.95], boom2: [echo(fx.explosion(1.25), 0.5), 0.95], boom3: [echo(fx.explosion(0.8), 0.45), 0.9],
  splash: [echo(fx.splash(1), 0.35), 0.95], drip1: [fx.bulletSplash(), 0.5], drip2: [fx.bulletSplash(), 0.5], drip3: [fx.bulletSplash(), 0.5],
  rocket: [echo(fx.missile(1.3), 0.25), 0.8], foe: [echo(fx.missile(1.8), 0.45), 0.7], cannon: [echo(fx.cannon(0.4), 0.25, 1.2), 0.8], egun: [echo(fx.enemyGun(0.55), 0.4, 1.2), 0.7],
  flares: [echo(fx.flares(), 0.25, 1.2), 0.85], hit: [echo(fx.metalHit(), 0.3), 0.95], plink1: [fx.plink(), 0.6], plink2: [fx.plink(), 0.6], fall: [fx.falling(1.9), 0.7],
  pass1: [fx.whoosh(0.75, 420, 4200, 0.42), 0.8], pass2: [fx.whoosh(0.9, 300, 3000, 0.45), 0.8], under: [fx.whoosh(1.3, 130, 900, 0.55), 0.85], drop: [fx.drop(2.6), 0.9],
  lock: [fx.beep(1480, 0.045), 0.5], locked: [fx.beep(1960, 0.13), 0.5], warn: [fx.warn(), 0.6], rise: [fx.rise(), 0.6], ok: [fx.confirm(), 0.5], no: [fx.beep(330, 0.12), 0.5],
  engine: [fx.engine(flat, () => 860, () => 0.8), 0.8, 'loop'],
};
const parts = [], map = {}; let at = GAP;
for (const [name, [x, peak, loop]] of Object.entries(LIST)) { let y = level(tone(x), peak); if (loop) { const k = Math.round(0.1 * SR), z = new Float32Array(y.length + 2 * k); for (let i = 0; i < z.length; i++) z[i] = y[(i - k + y.length) % y.length]; map[name] = [+(at + 0.1).toFixed(4), +(y.length / SR).toFixed(4), 1]; y = z; } else map[name] = [+at.toFixed(4), +(y.length / SR).toFixed(4)]; parts.push([Math.round(at * SR), y]); at += y.length / SR + GAP; } // loops carry a little of their own end and start on both sides
const all = new Float32Array(Math.ceil(at * SR)); for (const [o, y] of parts) all.set(y, o);
const pcm = (...ch) => { const n = ch[0].length, o = Buffer.alloc(n * ch.length * 4); for (let i = 0; i < n; i++) ch.forEach((c, k) => o.writeFloatLE(c[i], (i * ch.length + k) * 4)); return o; };
const save = (file, rate, ...ch) => run('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', String(ch.length), '-i', '-', '-c:a', 'aac', '-b:a', rate, here('../src/v3/' + file)], { input: pcm(...ch), maxBuffer: 1e9 });
save('sfx.m4a', '96k', all);

// music: fight, speed, climax, fight again; loops without a seam
const mus = makeMusic(MUSIC, [['fight', 0], ['speed', MUSIC / 4], ['climax', MUSIC / 2], ['speed', (MUSIC * 3) / 4]]), hall = { pre: 0.02, dark: 4200 }, wl = reverb(mus.sL, 2, { ...hall, seed: 3 }), wr = reverb(mus.sR, 2, { ...hall, seed: 4 }), N = mus.n;
let L = tone(mus.L.map((v, i) => v + wl[i] * 0.75)), Rr = tone(mus.R.map((v, i) => v + wr[i] * 0.75));
const lufs = (a, b) => { const o = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], { input: pcm(a, b), maxBuffer: 1e9 }).stderr.toString(); return +o.slice(o.lastIndexOf('Summary')).match(/I:\s+(-?[\d.]+)/)[1]; };
for (let k = 0; k < 3; k++) { const g = db(-15 - lufs(L, Rr)); L = L.map((v) => v * g); Rr = Rr.map((v) => v * g); limiter(L, Rr, db(-2)); }
const P = Math.round(PAD * SR), wrap = (x) => { const o = new Float32Array(N + 2 * P); for (let i = 0; i < o.length; i++) o[i] = x[(i - P + N) % N]; return o; };
save('music.m4a', '128k', wrap(L), wrap(Rr));
writeFileSync(here('../src/v3/sfx.json'), JSON.stringify({ sprite: map, music: [PAD, +(N / SR).toFixed(5)] }) + '\n');
console.log('effects', Object.keys(map).length, at.toFixed(1) + ' s', '| music', (N / SR).toFixed(2) + ' s', lufs(L, Rr), 'LUFS');
