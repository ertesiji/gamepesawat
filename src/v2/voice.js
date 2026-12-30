// Musik + efek suara v2. Dibuat oleh tools/sound.mjs dari naskah yang sama (npm run sound). Browser baru boleh bersuara setelah ada klik.
import data from './sound.m4a';
import { T } from '../flight.js';
import { WALL, wall, unwall } from '../clock.js';
const PAD = 0.5; // spare sound before and after the loop, so it repeats without a gap
export function makeVoice() {
  let ctx = null, buf = null, src = null, out = null, t0 = 0, on = false;
  const stop = () => { if (src) { src.stop(); src.disconnect(); src = null; } };
  return {
    get on() { return on; },
    async enable() {
      if (!ctx) { ctx = new AudioContext(); buf = await ctx.decodeAudioData(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)); out = ctx.createGain(); out.connect(ctx.destination); }
      await ctx.resume(); stop(); on = true;
    },
    disable() { on = false; stop(); },
    jump: stop, // after a seek: sync() starts the sound again at the new place
    follow(t) { // the sound is the master clock: glide towards it, or snap when far off
      if (!on || !src) return t;
      const s = unwall((((ctx.currentTime - t0) % WALL) + WALL) % WALL); let d = s - t; if (d > T / 2) d -= T; if (d < -T / 2) d += T;
      return Math.abs(d) > 0.12 ? s : (((t + d * 0.08) % T) + T) % T;
    },
    sync(t, playing) {
      if (!on || !playing) { stop(); return; } if (src) return;
      src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = PAD; src.loopEnd = PAD + WALL; src.connect(out); const w = wall(t), at = ctx.currentTime + 0.02; src.start(at, PAD + w); t0 = at - w;
    },
  };
}
