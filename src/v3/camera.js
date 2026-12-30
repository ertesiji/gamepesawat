// Chase camera: same framing as v2, but it follows the player with a little lag so every turn is felt.
import * as THREE from 'three';
import { basis } from '../flight.js';
import { height } from '../world.js';
import { clamp, lerp } from '../noise.js';

const V = () => new THREE.Vector3(), f = V(), e = new THREE.Euler(), q = new THREE.Quaternion();
export function makeChase(sim, cam) {
  const past = Array.from({ length: 12 }, () => ({ t: -1, p: V(), q: new THREE.Quaternion() })), pose = { p: V(), q: new THREE.Quaternion() }; let head = 0, yaw = 0, pitch = 0, tilt = 0, sx = 0, sy = 0, jolt = 0, rush = 0;
  function aim(dt) {
    const v = sim.v, s = v.length(), y = Math.atan2(v.x, -v.z), c = Math.asin(clamp(v.y / s, -1, 1)), k = (r) => (dt ? 1 - Math.exp(-dt * r) : 1);
    yaw += (y - yaw) * k(6.4); pitch += (c * 0.62 - pitch) * k(4); tilt += ((sim.mode === 'fall' || sim.mode === 'over' ? 0 : sim.roll * 0.3) - tilt) * k(6);
    sx += (sim.vd * 0.017 - sx) * k(3.2); sy += (v.y * 0.022 - sy) * k(3.2); rush += ((sim.mode === 'fall' || sim.mode === 'over' ? 105 : 0) - rush) * k(1.1); // step back to watch the crash
    const d = 33.5 + rush; f.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    pose.p.set(sim.p.x - f.x * d - sx, sim.p.y - f.y * d + d * 0.295 - sy, sim.p.z - f.z * d); pose.p.y = Math.max(pose.p.y, height(pose.p.x, pose.p.z) + 5, 5);
    f.y -= 0.15; f.normalize(); basis(f, tilt, pose.q); head = (head + 1) % past.length; const h = past[head]; h.t = sim.t; h.p.copy(pose.p); h.q.copy(pose.q);
  }
  sim.onShift.push((dz) => { for (const h of past) h.p.z += dz; pose.p.z += dz; });
  return {
    snap() { aim(0); for (const h of past) { h.t = sim.t; h.p.copy(pose.p); h.q.copy(pose.q); } jolt = 0; },
    kick(n) { jolt = Math.min(1.6, jolt + n); },
    follow(dt) { aim(dt); jolt *= Math.exp(-dt * 2.7); },
    // sets the camera, and `prev` to where it was one shutter time ago (for motion blur); both share the shaking
    set(prev, shutter, fast) {
      const t = sim.t, s = (0.12 + fast * 0.5 + jolt) * 0.0045; e.set(s * (Math.sin(t * 61) + Math.sin(t * 97 + 1)), s * (Math.sin(t * 71 + 2) + Math.sin(t * 113)), s * 1.5 * Math.sin(t * 53)); q.setFromEuler(e);
      cam.position.copy(pose.p); cam.quaternion.copy(pose.q).multiply(q); cam.updateMatrixWorld(true);
      let a = past[head], b = a; for (let i = 1; i < past.length; i++) { const h = past[(head - i + past.length) % past.length]; if (h.t < 0 || h.t >= b.t) break; a = b; b = h; if (h.t <= t - shutter) break; } const k = a.t > b.t ? clamp((t - shutter - b.t) / (a.t - b.t), -2, 1) : 1;
      prev.position.lerpVectors(b.p, a.p, k); prev.quaternion.slerpQuaternions(b.q, a.q, clamp(k)).multiply(q); prev.updateMatrixWorld(true);
    },
  };
}
