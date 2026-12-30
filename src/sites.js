// Tank positions: flat pads cut into the terrain beside the flight path. A version without SITES gets none.
import { L, pos, center, halfW } from './flight.js';
import { clamp } from './noise.js';
import { SITES } from './script.js';

export const PADS = SITES.map((s) => { const z = s.z ?? pos(s.t).z; return { ...s, z, x: center(z) + s.side * (halfW(z) + s.e) }; });
const wrap = (d) => d - Math.floor(d / L + 0.5) * L;
const near = (p, x, z) => Math.hypot(x - p.x, wrap(z - p.z)) / p.r;
export function flatten(x, z, h) { // level inside the pad, blending back to the natural slope at twice its radius
  for (const p of PADS) { const d = near(p, x, z); if (d < 2) { const k = clamp(2 - d), s = k * k * (3 - 2 * k); h += (p.y - h) * s; } }
  return h;
}
// no trees on the pad, nor in the strip in front of it that would hide the tanks from the approaching jet
export const HILLS = PADS.filter((p) => p.mesa); // pads high on a cliff that also need a hill in the toy world
export const onHill = (x, z, w) => HILLS.some((p) => { const d = wrap(z - p.z); return Math.hypot(x - p.x, d) < w + p.r * 1.5 || (d > 0 && d < 420 + w && Math.abs(x - p.x) < w + p.r); });
export const onPad = (x, z, m = 1.12) => PADS.some((p) => { const d = wrap(z - p.z); return near(p, x, z) < m || (p.clear && d > 0 && d < p.clear && Math.abs(x - p.x) < p.r * 1.15); });
export const TANKS = PADS.flatMap((p, site) => p.tanks.map(([dx, dz, yaw, drive = 0], i) => ({ site, i, toy: p.toy !== false, mesa: !!p.mesa, x: p.x + dx, y: p.y, z: p.z + dz, yaw, drive })));
export const tankIndex = ([site, i]) => TANKS.findIndex((k) => k.site === site && k.i === i);
