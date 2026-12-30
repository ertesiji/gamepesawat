// Which look is on screen. A new choice sweeps in from the left, like the transitions in v2, also while the video is paused.
import { LEVELS, START, HIGH } from './script.js';
import { pos } from '../flight.js';
const SEC = 0.8;
export function makeGrade(qs) {
  const ok = (n) => Number.isInteger(n) && !!LEVELS[n], ask = qs.has('level') ? +qs.get('level') : START, still = qs.has('t'), heard = [];
  let to = ok(ask) ? ask : START, from = to, t0 = 0, busy = false, forced = null;
  return {
    lift: [-pos(HIGH[0]).z, -pos(HIGH[1]).z, HIGH[2]],
    get level() { return to; }, get busy() { return busy; }, onChange(f) { heard.push(f); },
    set(n) { if (!ok(n) || n === to) return; from = to; to = n; t0 = performance.now(); busy = !still; for (const f of heard) f(n); },
    now() {
      if (forced !== null) return { left: forced, right: forced, x: 1 };
      const k = busy ? (performance.now() - t0) / (SEC * 1000) : 1; if (k >= 1) { busy = false; return { left: to, right: to, x: 1 }; }
      return { left: to, right: from, x: k * k * (3 - 2 * k) };
    },
    warm(draw) { for (let n = 0; n < LEVELS.length; n++) { forced = n; draw(); } forced = null; }, // compile every look before the first click
  };
}
