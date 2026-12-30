// Live sound for v3: every event of the simulation plays a slice of sfx.m4a (made by tools/game-sound.mjs) at the right side and distance,
// over a looping war track and an engine that follows the speed. Browsers only allow sound after a key or click, so it wakes up on Start.
import SFX from './sfx.m4a';
import MUSIC from './music.m4a';
import MAP from './sfx.json';
import { clamp, smooth } from '../noise.js';

const LEVEL = { master: 0.7, music: 0.27, sfx: 1.05, engine: 0.1 };
const DIP = { boom: 0.5, flare: 0.5, hit: 0.35, own: 0.65, launch: 0.6, splash: 0.65, near: 0.65, clear: 0.6, bridge: 0.7, gun: 0.75, egun: 0.75 }; // how far the music steps back for a moment
export function makeSound(sim, cam) {
  let ctx = null, on = true, held = false, fxBuf = null, muBuf = null, want = false, duck = false, song = null, eng = null, beep = 0, room = 1, target = null, live = 0; const N = {}, last = {};
  const open = (file) => new OfflineAudioContext(2, 1, 44100).decodeAudioData(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)); // decoded before the first click, so Start has no wait
  const ready = Promise.all([open(SFX), open(MUSIC)]).then(([a, b]) => { fxBuf = a; muBuf = b; if (ctx) begin(); }).catch((e) => console.warn('sound skipped', e));
  const glide = (param, v, sec = 0.08) => param.setTargetAtTime(v, ctx.currentTime, sec);
  function wire() {
    const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; }, squash = (to, threshold, ratio, knee, release) => { const c = ctx.createDynamicsCompressor(); c.threshold.value = threshold; c.ratio.value = ratio; c.knee.value = knee; c.attack.value = 0.002; c.release.value = release; c.connect(to); return c; };
    N.master = g(on ? LEVEL.master : 0, ctx.destination); const top = squash(N.master, -5, 20, 0, 0.09); N.sfx = g(LEVEL.sfx, squash(top, -12, 3, 8, 0.14)); // effects and music are levelled apart, so the music never swallows a hit
    N.dull = ctx.createBiquadFilter(); N.dull.type = 'lowpass'; N.dull.frequency.value = 18000; N.dull.connect(top); N.music = g(LEVEL.music, N.dull); N.engine = g(0, top);
  }
  function begin() { // engine loop and music, once the files are decoded
    if (!eng) { const [at, len] = MAP.sprite.engine; eng = ctx.createBufferSource(); eng.buffer = fxBuf; eng.loop = true; eng.loopStart = at; eng.loopEnd = at + len; eng.connect(N.engine); eng.start(0, at); }
    if (want) { want = false; if (song) { song.stop(); song.disconnect(); } const [pad, len] = MAP.music; song = ctx.createBufferSource(); song.buffer = muBuf; song.loop = true; song.loopStart = pad; song.loopEnd = pad + len; song.connect(N.music); song.start(ctx.currentTime + 0.03, pad); }
  }
  // one slice of the sprite. `p`: where it happens (none = in the cockpit), `far`: metres at which it is half as loud, `gap`: shortest time between two of the same
  function hit(name, { p, gain = 1, rate = 1, far = 260, gap = 0, wait = 0 } = {}) {
    if (!ctx || !fxBuf || held || !on || live > 28) return; const now = ctx.currentTime, key = name.replace(/\d$/, ''); if (gap && now - (last[key] ?? -9) < gap) return; last[key] = now;
    let vol = gain, side = 0, tone = 20000; if (p) { const dx = p.x - sim.p.x, d = Math.hypot(dx, p.y - sim.p.y, p.z - sim.p.z), m = cam.matrixWorld.elements; side = clamp(((p.x - cam.position.x) * m[0] + (p.y - cam.position.y) * m[1] + (p.z - cam.position.z) * m[2]) / (d + 60), -0.85, 0.85); vol /= 1 + (d / far) ** 1.5; tone = 1100 + 17000 * Math.exp(-d / 420); wait += d / 2600; } // far away: softer, duller, a touch later
    if (vol < 0.012) return; const [at, len] = MAP.sprite[name], s = ctx.createBufferSource(), g = ctx.createGain(), pan = ctx.createStereoPanner(); s.buffer = fxBuf; s.playbackRate.value = rate; g.gain.value = vol; pan.pan.value = side; let end = s;
    if (tone < 15000) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = tone; f.Q.value = 0.4; s.connect(f); end = f; } end.connect(g); g.connect(pan); pan.connect(N.sfx); live++; s.onended = () => { live--; pan.disconnect(); }; s.start(now + wait, at, len);
  }
  const any = (name, n) => name + (1 + Math.floor(Math.random() * n)), vary = (k = 0.08) => 1 + (Math.random() * 2 - 1) * k;
  const PLAY = {
    boom: (e) => { if (e.who === 'me' && e.size < 0.25) return; hit(any('boom', 3), { p: e.p, gain: clamp(0.45 + e.size * 0.6, 0.4, 1.2), rate: vary() * clamp(1.25 - e.size * 0.22, 0.9, 1.2), far: 240 + 160 * e.size }); },
    splash: (e) => hit('splash', { p: e.p, gain: clamp(0.4 + e.size * 0.6, 0.4, 1.15), rate: vary(), far: 330 }),
    drip: (e) => hit(any('drip', 3), { p: e.p, gain: 0.5, rate: vary(0.15), far: 200, gap: 0.05 }), spark: (e) => hit(any('plink', 2), { p: e.p, gain: 0.45, rate: vary(0.2), far: 320, gap: 0.045 }),
    launch: (e) => hit('foe', { p: e.m.p, gain: 1.25, rate: vary(), far: 620 }), own: () => hit('rocket', { gain: 0.75, rate: vary() }), gun: () => hit('cannon', { gain: 0.6, rate: vary(0.04) }), egun: (e) => hit('egun', { p: e.p, gain: 1, rate: vary(), far: 420 }),
    lock: () => hit('locked', { gain: 0.45 }), flare: () => hit('flares', { gain: 0.9, rate: vary(0.05) }), empty: () => hit('no', { gain: 0.7 }), refill: () => hit('lock', { gain: 0.3, rate: 0.7 }), near: () => hit(any('pass', 2), { gain: 1, rate: vary() }),
    hit: (e) => (e.n > 10 ? hit('hit', { gain: 1.15, rate: vary(0.06) }) : hit(any('plink', 2), { gain: 0.95, rate: vary(0.2) * 0.7, gap: 0.04 })), bridge: () => hit('under', { gain: 1 }), clear: () => hit('rise', { gain: 0.6, wait: 0.25 }),
    die: () => { hit('fall', { gain: 0.8 }); duck = true; },
  };
  const wake = () => { if (!ctx) return; if (held || document.hidden) ctx.suspend(); else ctx.resume(); };
  document.addEventListener('visibilitychange', wake);
  return {
    get on() { return on; }, ready, get ctx() { return ctx; },
    unlock() { held = false; if (!ctx) { ctx = new AudioContext({ latencyHint: 'interactive' }); wire(); } wake(); },
    music() { if (!ctx) return; duck = false; want = true; target = null; beep = 0; if (fxBuf) begin(); hit('drop', { gain: 0.6 }); },
    handle(e) { if (sim.mode === 'idle') return; PLAY[e.k]?.(e); const d = DIP[e.k]; if (d && !(e.k === 'hit' && e.n < 10)) { const far = e.p ? Math.min(1, e.p.distanceTo(sim.p) / 900) : 0; room = Math.min(room, d + (1 - d) * far); } },
    update(dt) {
      if (!ctx || !fxBuf) return; const s = sim.v.length() * 3.6, air = sim.mode === 'play' || sim.mode === 'fall';
      if (eng) { glide(eng.playbackRate, clamp(0.78 + (s - 600) / 1100 + 0.09 * sim.sy, 0.65, 1.35) * (sim.mode === 'fall' ? 0.8 : 1)); glide(N.engine.gain, air ? LEVEL.engine * (0.8 + 0.35 * smooth(-20, 70, sim.v.y) + 0.2 * Math.abs(sim.sx)) : 0, air ? 0.12 : 0.5); }
      room += (1 - room) * Math.min(1, dt * 1.7); glide(N.music.gain, LEVEL.music * (duck ? 0.5 : 1) * room, room < 0.95 ? 0.03 : 0.3); glide(N.dull.frequency, duck ? 620 : 18000, duck ? 0.25 : 0.1);
      if (sim.target !== target) { target = sim.target; if (target) hit('lock', { gain: 0.35, gap: 0.3 }); }
      const h = sim.mode === 'play' && sim.threat; beep -= dt; if (h && h.eta < 3.2) { if (beep <= 0) { hit('warn', { gain: 0.35 + 0.3 * smooth(2.5, 0.5, h.eta), rate: h.eta < 0.9 ? 1.15 : 1 }); beep = clamp(h.eta * 0.17, 0.095, 0.5); } } else beep = 0; // the alarm speeds up as the missile gets closer
    },
    hold(paused) { held = paused; wake(); },
    toggle() { on = !on; if (ctx) glide(N.master.gain, on ? LEVEL.master : 0, 0.02); },
  };
}
