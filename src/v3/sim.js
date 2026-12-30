// The rules of the game: flying, enemies, missiles, flares, damage, score. Nothing here draws or makes sound;
// it moves things and lists what happened in `events`, which the effects, sound and HUD react to.
import * as THREE from 'three';
import { L, T as T0, pos as route, center, halfW } from '../flight.js'; // T0: tanks.js counts laps in script time
import { height } from '../world.js';
import { clamp, lerp, smooth, rng } from '../noise.js';
import { TANKS } from '../sites.js';
import { GAME as G, BRIDGE } from './script.js';
import * as pilot from './pilot.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), c = V();
const slope = (z) => (center(z - 6) - center(z + 6)) / 12; // how far the river moves right per metre flown
const zBridge = route(BRIDGE).z, DECK = [84, 98];
const turnTo = (dir, want, max) => { const k = clamp(dir.dot(want), -1, 1), ang = Math.acos(k); if (ang <= max || ang < 1e-4) return dir.copy(want); c.copy(want).addScaledVector(dir, -k); if (c.lengthSq() < 1e-8) c.set(dir.y, -dir.x, 0.01); return dir.multiplyScalar(Math.cos(max)).addScaledVector(c.normalize(), Math.sin(max)).normalize(); };

export function makeSim(seed = (Math.random() * 1e9) | 0) {
  const R = rng(seed), rnd = (x, y) => x + (y - x) * R(), S = { input: { x: 0, y: 0 }, weaponMode: 1, weaponTrigger: false, events: [], onShift: [], t: 0, mode: 'idle' }, say = (k, o = {}) => S.events.push({ k, ...o });
  const vPrev = V(), acc = V(), dir = V(0, 0, -1);

  function reset(z = -60, d = 0, y = 100) {
    Object.assign(S, { hp: G.hp, score: 0, wave: 0, left: 0, flares: G.flares, refill: 0, flareWait: 0, kills: { jet: 0, tank: 0 }, dodged: 0, shield: 0, d, vd: 0, fwd: G.speed, sx: 0, sy: 0, roll: 0, rr: 0, low: 0, p: V(center(z) + d, y, z), v: V(slope(z) * G.speed, 0, -G.speed), drones: [], missiles: [], shots: [], hot: [], wrecks: [], target: null, lockK: 0, reload: 0, burst: 0, shotAt: 0, nextSpawn: 0, breakTill: 0, nextFoeMissile: 0, threat: null, gone: false, overAt: 0, lap: 0, salvo: null, danger: 0, cmd: 0, side: 1, began: S.t });
    S.tanks = TANKS.map((q, k) => ({ kind: 'tank', k, q, p: V(q.x, q.y + 5, q.z), v: V(), hp: 100, off: 0, dead: false, fireAt: 0, shots: 0 })); for (const t of S.tanks) { t.q.stop = Infinity; place(t); }
    vPrev.copy(S.v); acc.set(0, 0, 0); pilot.restart(S.t, S.p, S.v);
  }
  const place = (t) => { t.off = t.q.z - S.p.z > 420 ? -L : 0; t.p.z = t.q.z + t.off; }; // a tank that has been passed waits one lap ahead
  const revive = (t) => { t.dead = false; t.hp = 100; t.q.stop = Infinity; t.fireAt = 0; t.shots = 0; };
  const level = () => Math.min(Math.max(0, S.wave - 1), 9);

  // ---------- the player's jet
  function fly(dt) {
    const { p, v } = S, live = S.mode === 'play' || S.mode === 'idle', ix = live ? clamp(S.input.x, -1, 1) : 0, iy = live ? clamp(S.input.y, -1, 1) : 0, ease = 1 - Math.exp(-dt * 11);
    S.sx += (ix - S.sx) * ease; S.sy += (iy - S.sy) * ease; vPrev.copy(v);
    if (S.mode === 'fall') { S.fall += dt; S.fwd = Math.max(120, S.fwd - 42 * dt); v.y -= 46 * dt; S.vd *= Math.exp(-dt * 0.8); S.rr += (5.5 - S.rr) * dt * 1.6; S.roll += S.rr * dt; }
    else if (S.mode === 'over') { const past = S.t - S.overAt; S.fwd += ((past < 2.4 ? 12 : 95) - S.fwd) * dt * (past < 2.4 ? 5 : 0.7); v.y += ((past < 2.4 ? 0 : (78 - p.y) * 0.5) - v.y) * dt * 1.5; S.vd += (-S.d * 0.25 - S.vd) * dt; S.roll = S.rr = 0; }
    else {
      const w = halfW(p.z), s = Math.sign(S.d) || 1, out = Math.abs(S.d), lim = w + 150; let hm = -14, h0 = 0;
      for (const k of [0.12, 0.35, 0.6, 0.9]) { const z = p.z - S.fwd * k, h = height(center(z) + S.d + S.vd * k * 0.8, z); hm = Math.max(hm, h); if (k < 0.4) h0 = Math.max(h0, h); }
      const wall = hm > 7 ? smooth(44, 4, p.y - hm) : 0; // the valley side is close: help the player turn away
      let tv = S.sx * G.side, ty = S.sy > 0 ? S.sy * G.up : S.sy * G.down;
      if (tv * s > 0) tv = s * Math.min(Math.abs(tv), Math.max(0, (lim - out) * 1.6)); if (out > lim) tv -= s * (out - lim) * 1.4;
      const touch = smooth(20, 3, p.y - height(center(p.z - 30) + S.d + s * 14, p.z - 30)); // wing almost on the rock
      if (out > w * 0.55) tv -= s * (wall * 112 + touch * 95); ty += wall * 84 + touch * 40;
      ty = Math.min(ty, (G.ceil - p.y) * 1.2); ty = Math.max(ty, -(p.y - Math.max(G.floor, h0 + 14)) * 1.9);
      S.vd += clamp((tv - S.vd) * 4.6, -G.sideAcc, G.sideAcc) * dt; v.y += clamp((ty - v.y) * 4.6, -G.vertAcc, G.vertAcc) * dt; S.low = wall;
      const sl = slope(p.z), spd = G.speed - v.y * 0.17 + 9 * Math.sin(S.t * 0.31), want = Math.sqrt(Math.max(9e3, spd * spd - v.y * v.y - S.vd * S.vd)) / Math.sqrt(1 + sl * sl); S.fwd += (want - S.fwd) * Math.min(1, dt * 3);
      const curve = (slope(p.z - 40) - slope(p.z + 40)) / 80 * S.fwd * S.fwd, tilt = clamp(S.sx * 1.02 + (S.vd / G.side) * 0.16 + curve * 0.0085, -1.22, 1.22);
      S.rr += ((tilt - S.roll) * 78 - S.rr * 14.5) * dt; S.roll += S.rr * dt; S.cmd = clamp((tilt - S.roll) * 6, -4, 4);
    }
    const z0 = p.z; p.z -= S.fwd * dt; S.d += S.vd * dt; p.y += v.y * dt; p.x = center(p.z) + S.d; v.set(slope(p.z) * S.fwd + S.vd, v.y, -S.fwd); dir.copy(v).normalize();
    acc.lerp(a.subVectors(v, vPrev).divideScalar(dt), 1 - Math.exp(-dt * 24)); S.t += dt; pilot.record(S.t, p, v, acc, S.roll, S.mode === 'play' || S.mode === 'idle' ? S.cmd || 0 : S.rr, S.sx * 0.1, S.sy * 0.07);
    const g = height(p.x, p.z);
    if (S.mode === 'fall') { if (p.y < Math.max(g, 0) + 2) { const wet = g < 1; a.set(p.x, Math.max(g, 0), p.z); if (wet) say('splash', { p: a.clone(), size: 1.25, hot: true }); say('boom', { p: a.clone().setY(a.y + 6), v: V(0, 8, -40), size: 1.15, who: 'me' }); p.y = Math.max(g, 0) + 6; v.y = 0; S.gone = true; S.mode = 'over'; S.overAt = S.t; S.vd = 0; say('over'); } return; }
    if (S.mode === 'over') { p.y = Math.max(p.y, g + 6); return; }
    const near = Math.abs(p.z - zBridge) < 7, crossed = z0 > zBridge && p.z <= zBridge, wb = halfW(zBridge) + 6;
    if (p.y < g + 2.5 && g > 0.5) { crash(g); p.y = Math.max(p.y, g + 4); v.y = Math.max(v.y, 40); } else if (near && ((p.y > DECK[0] && p.y < DECK[1] && Math.abs(S.d) < wb + 130) || (Math.abs(Math.abs(S.d) - wb) < 7 && p.y < 180))) crash(-1);
    if (crossed && S.mode === 'play' && p.y < DECK[0] && Math.abs(S.d) < wb) { S.score += G.score.bridge; say('bridge'); }
  }
  function crash(g) { if (S.t < S.shield) return; say('crash', { p: S.p.clone() }); if (g >= 0) { S.p.y = Math.max(S.p.y, g + 6); S.v.y = 78; S.vd = -Math.sign(S.d) * 85; } else S.v.y = S.p.y < 91 ? -40 : 50; S.shield = S.t + 2; hurt(G.crashHit, 'crash', false); }
  function hurt(n, by, shielded = true) {
    if (S.mode !== 'play' || (shielded && S.t < S.shield)) return; S.hp -= n; say('hit', { n, by }); if (n > 10) S.shield = Math.max(S.shield, S.t + 0.7);
    if (S.hp <= 0) { S.hp = 0; S.mode = 'fall'; S.fall = 0; S.v.y = Math.max(S.v.y, 12); S.target = null; S.threat = null; say('boom', { p: S.p.clone(), v: S.v.clone().multiplyScalar(0.3), size: 0.3, who: 'me' }); say('die'); }
  }

  // ---------- enemies
  function startWave(n) { S.wave = n; S.left = Math.min(1 + n, 8); S.nextSpawn = S.t + 1.2; S.breakTill = 0; say('wave', { n }); }
  function spawn() {
    const d = rnd(-0.7, 0.7) * halfW(S.p.z), first = S.wave === 1 && S.left === 2;
    S.drones.push({ kind: 'jet', hp: 100, far: 1500, hold: rnd(290, 370), d: d + (d > 0 ? 160 : -160), y: S.p.y + rnd(120, 200), vd: 0, vy: 0, vf: 0, td: d, ty: S.p.y, again: 0, ph: rnd(0, 6), born: S.t, gunAt: 0, burst: 0, rockets: first ? 1 : 1 + (R() < 0.25 + level() * 0.08), next: 0, leaveAt: S.t + rnd(24, 30), p: V(), v: V(), dir: V(0, 0, -1), roll: 0 }); S.left--; S.nextSpawn = S.t + rnd(2.5, 5) - level() * 0.2;
  }
  const flying = () => S.missiles.filter((m) => !m.own && !m.lost && !m.decoy).length, cap = () => Math.min(1 + Math.ceil(level() / 2), 4);
  function foeRocket(from, p, v, up) {
    if (S.t < S.nextFoeMissile || flying() >= cap()) return false; S.nextFoeMissile = S.t + Math.max(1.15, G.foeGap - level() * 0.28) * rnd(0.85, 1.2);
    const m = { own: false, p: p.clone(), v: v.clone(), dir: v.clone().normalize(), s: Math.max(60, v.length() * 0.45), t0: S.t, end: S.t + 9, lost: false, decoy: null, from }; if (up) m.dir.set(m.dir.x * 0.3, 1, m.dir.z * 0.3 + 0.35).normalize(); S.missiles.push(m); say('launch', { m }); return true;
  }
  function drones(dt) {
    for (const o of S.drones) {
      const leave = S.t > o.leaveAt || S.mode !== 'play', rel = S.p.y; if (S.t > o.again) { o.again = S.t + rnd(2.4, 4.4); const w = halfW(S.p.z - o.far) - 36; o.td = clamp(lerp(rnd(-w, w), S.d, 0.15), -w, w); o.ty = clamp(rel + rnd(-45, 60), 34, 430); if (Math.abs(S.p.z - o.far - zBridge) < 700) o.ty = o.ty < 95 ? 52 : Math.max(o.ty, 150); }
      const hold = leave ? 2600 : o.back ? 1080 : o.hold; o.vf += (clamp((hold - o.far) * 0.8, -185, leave ? 260 : 165) - o.vf) * Math.min(1, dt * 1.6); o.far += o.vf * dt;
      o.vd += (clamp((o.td - o.d) * 0.95, -75, 75) + 26 * Math.cos(S.t * 1.5 + o.ph) - o.vd) * Math.min(1, dt * 2.6); o.d += o.vd * dt; o.vy += (clamp(((leave ? 620 : o.ty) - o.y) * 0.8, -60, 60) + 15 * Math.cos(S.t * 2.1 + o.ph * 2) - o.vy) * Math.min(1, dt * 2.6); o.y += o.vy * dt;
      const z = S.p.z - o.far; a.set(center(z) + o.d, Math.max(o.y, height(center(z) + o.d, z) + 22), z); o.y = a.y; if (o.v.lengthSq()) b.subVectors(a, o.p).divideScalar(dt); else b.copy(S.v); o.v.lerp(b, o.v.lengthSq() ? 0.25 : 1); o.p.copy(a);
      o.dir.set(slope(z) * 225 + o.vd, o.vy, -225).normalize(); o.roll += (clamp((o.td - o.d) * 0.012 - o.vd * 0.004 + 0.25 * Math.sin(S.t * 1.5 + o.ph), -1.2, 1.2) - o.roll) * Math.min(1, dt * 4);
      if (o.far > 2300 && leave) o.away = true; if (leave) continue;
      // far away: fire a missile, then close in for a gun fight; now and then pull ahead and do it again
      if (o.rockets > 0 && o.far > 780 && o.far < 1220 && S.p.y > 0) { a.copy(o.v).setY(o.v.y - 25); if (foeRocket(o, b.copy(o.p).setY(o.p.y - 3), a, false)) { o.rockets--; o.back = false; o.next = S.t + rnd(8, 12); } }
      if (o.back && S.t > o.next + 9) o.back = false; else if (!o.back && o.next && S.t > o.next && o.far < 420) { o.back = true; o.next = S.t; o.rockets = 1; }
      if (!o.back && o.far < 470 && o.far > 120) { if (!o.gunAt) o.gunAt = S.t + rnd(0.8, 2); if (S.t > o.gunAt) { o.burst = S.t + rnd(0.4, 0.7); o.gunAt = S.t + rnd(2.6, 4) - level() * 0.12; say('egun', { p: o.p.clone(), sec: o.burst - S.t }); } }
      if (S.t < o.burst && S.t > (o.shotAt || 0)) { o.shotAt = S.t + 0.075; const tt = o.far / 430; a.copy(S.p).addScaledVector(S.v, tt).addScaledVector(o.v, -tt).sub(o.p); a.x += rnd(-9, 9); a.y += rnd(-8, 7); a.normalize().multiplyScalar(430).add(o.v); S.shots.push({ own: false, p: o.p.clone(), v: a.clone(), t0: S.t, end: S.t + 1.5 }); }
    }
    S.drones = S.drones.filter((o) => !o.dead && !o.away);
    for (const t of S.tanks) {
      const was = t.off; place(t); if (was === 0 && t.off < 0) revive(t); if (t.dead || S.mode !== 'play') continue; const far = S.p.z - t.p.z; if (far < 420 || far > 1250 || S.t - S.began < 14 || t.shots >= 1) continue;
      if (!t.fireAt) t.fireAt = S.t + rnd(0, 1.3); if (S.t > t.fireAt) { a.subVectors(S.p, t.p).normalize().multiplyScalar(150); if (foeRocket(t, b.copy(t.p).setY(t.p.y + 6), a, true)) t.shots++; else t.fireAt = S.t + 0.5; }
    }
  }
  function kill(o) {
    if (o.dead) return; o.dead = true; if (S.target === o) { S.target = null; S.lockK = 0; } const n = G.score[o.kind]; S.score += n; S.kills[o.kind]++; say('kill', { what: o.kind, n, p: o.p.clone() });
    if (o.kind === 'tank') { o.q.stop = S.t + (o.off ? -T0 : 0); say('boom', { p: o.p.clone(), v: V(), size: 1.25, ground: true }); return; }
    say('boom', { p: o.p.clone(), v: o.v.clone().multiplyScalar(0.72), size: 1 }); if (R() < 0.75) S.wrecks.push({ p: o.p.clone(), v: o.v.clone().multiplyScalar(0.8), t0: S.t, spin: rnd(4, 8) * (R() < 0.5 ? -1 : 1), roll: o.roll, dir: o.dir.clone(), drone: o });
  }

  // ---------- our weapons: whatever is in front of the nose gets locked, then shot
  function weapons(dt) {
    let best = null, score = 9; const cone = Math.cos((G.lockCone * Math.PI) / 180);
    for (const o of [...S.drones, ...S.tanks]) { if (o.dead) continue; a.subVectors(o.p, S.p); const d = a.length(); if (d > (o.kind === 'tank' ? G.lockRange : G.lockJet) || d < 70 || a.z > 0) continue; const k = a.divideScalar(d).dot(dir), wide = o === S.target ? 0.012 : 0, lim = cone - wide - (o.kind === 'tank' ? 0.022 : 0); if (k < lim) continue; const v = (1 - k) * 30 + d / 2500 - (o === S.target ? 0.35 : 0); if (v < score) { score = v; best = o; } }
    if (best !== S.target) { S.target = best; S.lockK = 0; } S.reload -= dt;
    if (!best) return; const before = S.lockK; S.lockK = Math.min(1, S.lockK + dt / G.lockTime); if (before < 1 && S.lockK === 1) say('lock');
    a.subVectors(best.p, S.p); const d = a.length(), ang = (Math.acos(clamp(a.divideScalar(d).dot(dir), -1, 1)) * 180) / Math.PI;
    if (S.weaponTrigger && [4,5].includes(S.weaponMode) && S.lockK === 1 && S.reload <= 0 && !S.missiles.some((m) => m.own && m.target === best)) { S.reload = S.weaponMode === 5 ? G.reload * 0.62 : G.reload; S.side = -(S.side || 1); pilot.jetPose(S.t, b, quat); const m = { own: true, side: S.side, target: best, p: V(S.side * 4.2, -0.9, -1).applyQuaternion(quat).add(b), v: S.v.clone(), dir: dir.clone(), s: 265, t0: S.t, end: S.t + 4 }; m.dir.addScaledVector(V(S.side * 0.16, -0.05, 0), 1).normalize(); S.missiles.push(m); say('own', { m }); }
    if (S.weaponTrigger && [1,2,3].includes(S.weaponMode) && ang < G.gunCone && d < G.gunRange && S.t > S.burst + (S.weaponMode === 2 ? 0.16 : S.weaponMode === 3 ? 0.8 : 0.35)) { S.burst = S.t + (S.weaponMode === 2 ? 0.26 : S.weaponMode === 3 ? 0.18 : 0.42); say('gun'); }
    if (S.t < S.burst && S.t > S.shotAt) { S.shotAt = S.t + (S.weaponMode === 2 ? 0.027 : S.weaponMode === 3 ? 0.16 : 0.055); const tt = d / 900; pilot.jetPose(S.t, b, quat); b.add(V(0.7, 0.3, -9).applyQuaternion(quat)); a.copy(best.p).addScaledVector(best.v, tt).addScaledVector(S.v, -tt).sub(b); const e = d * 0.013; a.x += rnd(-e, e); a.y += rnd(-e, e); S.shots.push({ own: true, damage: S.weaponMode === 2 ? 5 : S.weaponMode === 3 ? 34 : G.gunDamage, p: b.clone(), v: a.normalize().multiplyScalar(S.weaponMode === 3 ? 1250 : 900).add(S.v).clone(), t0: S.t, end: S.t + 0.95 }); }
  }
  const quat = new THREE.Quaternion();
  function flare() {
    if (S.mode !== 'play' || S.t < S.flareWait) return; if (S.flares < 1) { say('empty'); S.flareWait = S.t + 0.3; return; } S.flares--; S.flareWait = S.t + 0.45; S.salvo = { n: 12, at: S.t, i: 0 }; say('flare');
    for (const m of S.missiles) if (!m.own && !m.lost && !m.decoy && m.p.distanceTo(S.p) < G.flareReach) { m.decoy = true; m.pop = S.t + rnd(0.9, 1.5); m.far = m.p.distanceTo(S.p); say('decoy', { m }); }
  }
  function flares(dt) {
    if (S.flares < G.flares) { S.refill += dt / G.flareBack; if (S.refill >= 1) { S.refill = 0; S.flares++; say('refill'); } } else S.refill = 0;
    const q = S.salvo; while (q && q.i < q.n && S.t >= q.at + q.i * 0.035) { const s = q.i & 1 ? 1 : -1, r = Math.floor(q.i / 2) / (q.n / 2 - 1); pilot.jetPose(S.t, b, quat); a.set(s * lerp(56, 20, r), lerp(20, -20, r), 0).applyQuaternion(quat); a.y += 9; S.hot.push({ p: b.clone().add(V(s * 1.4, -0.8, 5).applyQuaternion(quat)), v: a.clone().addScaledVector(S.v, 0.98), t0: S.t, end: S.t + G.flareLife * rnd(0.8, 1.1), seed: R() }); q.i++; }
    for (const h of S.hot) { h.v.multiplyScalar(Math.exp(-dt * 0.24)); h.v.y -= 15 * dt; h.p.addScaledVector(h.v, dt); if (h.p.y < 1) h.end = 0; } S.hot = S.hot.filter((h) => S.t < h.end);
  }

  // ---------- everything in the air
  function missiles(dt) {
    let threat = null, fade = 1 - Math.exp(-dt * 3);
    for (const m of S.missiles) {
      const age = S.t - m.t0; let aim = null, turn;
      if (m.own) { m.s = Math.min(560, m.s + 420 * dt); if (m.target.dead) { m.end = Math.min(m.end, S.t + 0.25); } else { const d = m.p.distanceTo(m.target.p), tt = d / m.s; aim = a.copy(m.target.p).addScaledVector(m.target.v, tt); } turn = age < 0.18 ? 0.4 : 7; }
      else {
        m.s = Math.min(G.foeSpeed + level() * 7, m.s + 230 * dt); const d = m.p.distanceTo(S.p);
        if (m.decoy) { let near = null, q = 1e9; for (const h of S.hot) { const e = h.p.distanceTo(m.p); if (e < q) { q = e; near = h; } } if (near) { m.aim = (m.aim || V()).copy(near.p); } if (m.aim) aim = a.copy(m.aim).add(b.set(Math.sign(m.aim.x - S.p.x) * 46, -10, 0)); turn = 1.15; if (S.t > m.pop || q < 26 || d < 75) { m.dead = true; S.dodged++; S.score += G.score.dodge; say('boom', { p: m.p.clone(), v: m.v.clone().multiplyScalar(0.3), size: 0.6, who: 'decoy' }); continue; } }
        else if (!m.lost) {
          const closing = Math.max(80, b.subVectors(m.v, S.v).dot(a.subVectors(S.p, m.p).normalize())), tt = Math.min(2.4, d / closing); aim = a.copy(S.p).addScaledVector(S.v, tt); turn = age < 0.9 ? 4.5 * (1 - smooth(0.6, 0.9, age)) + 0.5 : (G.foeTurn + level() * 5) / m.s;
          if (d < 9.5) { m.dead = true; say('boom', { p: m.p.clone().lerp(S.p, 0.5), v: S.v.clone().multiplyScalar(0.25), size: 0.2, who: 'me' }); hurt(G.missileHit, 'missile'); continue; }
          if (age > 0.9 && b.subVectors(S.p, m.p).dot(b.clone().copy(m.v).sub(S.v)) < 0) { m.lost = true; m.end = S.t + rnd(0.5, 1.1); if (S.mode === 'play') { S.dodged++; S.score += G.score.dodge; say('near', { d }); } }
          else if (S.mode === 'play' && (!threat || tt < threat.eta)) threat = { m, eta: tt, d };
        } else m.dir.y -= 0.25 * dt;
      }
      if (aim) turnTo(m.dir, b.subVectors(aim, m.p).normalize(), turn * dt); m.v.copy(m.dir).multiplyScalar(m.s); if (!m.own && age < 0.5) m.v.lerp(b.copy(S.v).multiplyScalar(0.5), 0.6 * (1 - age / 0.5)); m.p.addScaledVector(m.v, dt);
      if (m.own && !m.target.dead && m.p.distanceTo(m.target.p) < 16) { m.dead = true; hitFoe(m.target, m.damage || 100); continue; }
      const h = age > 0.35 ? height(m.p.x, m.p.z) : -99; if (m.p.y < h && h > 0.5) { m.dead = true; say('boom', { p: m.p.clone(), v: V(0, 6, 0), size: 0.6, ground: true }); } else if (m.p.y < 0.5) { m.dead = true; say('splash', { p: m.p.clone().setY(0), size: 0.62, hot: true }); } else if (S.t > m.end) { m.dead = true; if (!m.own || m.target.dead) say('boom', { p: m.p.clone(), v: m.v.clone().multiplyScalar(0.3), size: 0.45, who: 'spent' }); }
    }
    S.missiles = S.missiles.filter((m) => !m.dead); S.threat = threat; S.danger = lerp(S.danger || 0, threat ? 1 - smooth(0.3, 2.6, threat.eta) : 0, fade);
  }
  function hitFoe(o, n) { if (o.dead) return; o.hp -= n; if (o.hp <= 0) kill(o); }
  function shots(dt) {
    for (const s of S.shots) {
      s.p.addScaledVector(s.v, dt); if (S.t > s.end) { s.dead = true; continue; }
      if (s.own) { for (const o of S.target ? [S.target] : S.drones) if (!o.dead && o.p.distanceTo(s.p) < (o.kind === 'tank' ? 13 : 11)) { s.dead = true; say('spark', { p: s.p.clone() }); hitFoe(o, s.damage || G.gunDamage); break; } }
      else if (s.p.distanceTo(S.p) < 5.2) { s.dead = true; hurt(G.bulletHit, 'gun'); }
      if (s.p.y < 0.3) { s.dead = true; say('drip', { p: s.p.clone().setY(0) }); } else if (s.p.y < 300 && height(s.p.x, s.p.z) > s.p.y) { s.dead = true; if (s.own) say('dust', { p: s.p.clone() }); }
    }
    S.shots = S.shots.filter((s) => !s.dead);
    for (const w of S.wrecks) { w.v.y -= 44 * dt; w.v.multiplyScalar(Math.exp(-dt * 0.12)); w.p.addScaledVector(w.v, dt); w.dir.copy(w.v).normalize(); w.roll += w.spin * dt; const h = height(w.p.x, w.p.z); if (h > 1 && w.p.y < h) { w.dead = true; say('boom', { p: w.p.clone(), v: V(0, 6, 0), size: 0.85, ground: true }); } else if (w.p.y < 1) { w.dead = true; say('splash', { p: w.p.clone().setY(0), size: 1, hot: true }); } } S.wrecks = S.wrecks.filter((w) => !w.dead);
  }

  function step(dt) {
    fly(dt); if (S.mode !== 'idle') { drones(dt); if (S.mode === 'play') { weapons(dt); flares(dt); } else flares(dt); missiles(dt); shots(dt); } else for (const t of S.tanks) { const was = t.off; place(t); if (was === 0 && t.off < 0) revive(t); }
    if (S.mode === 'play') {
      if (S.left > 0 && S.t > S.nextSpawn && S.drones.length < Math.min(1 + Math.ceil(level() / 2), 4)) spawn();
      if (S.wave && !S.left && !S.drones.length) { if (!S.breakTill) { S.breakTill = S.t + 2.6; S.score += G.score.wave; S.hp = Math.min(G.hp, S.hp + G.heal); say('clear'); } else if (S.t > S.breakTill) startWave(S.wave + 1); }
    }
    if (S.p.z < -L) { // one lap done: move everything back by one world length
      for (const o of [S.p, ...S.drones.map((x) => x.p), ...S.missiles.map((x) => x.p), ...S.missiles.map((x) => x.aim).filter(Boolean), ...S.shots.map((x) => x.p), ...S.hot.map((x) => x.p), ...S.wrecks.map((x) => x.p)]) o.z += L;
      for (const e of S.events) { if (e.p) e.p.z += L; } for (const t of S.tanks) { if (!t.off) revive(t); else if (t.dead) t.q.stop += T0; place(t); } S.lap++; pilot.shift(L); for (const f of S.onShift) f(L);
    }
  }
  reset();
  return Object.assign(S, { step, flare, reset, dir, setWeapon(n) { S.weaponMode = Math.max(1, Math.min(5, n | 0)); S.reload = 0; S.burst = 0; S.weaponTrigger = false; S.lockK = 0; S.target = null; }, fireWeapon() { if (S.mode === 'play') weapons(0.016); }, setWeaponTrigger(on) { S.weaponTrigger = !!on; }, begin() { reset(S.p.z, S.mode === 'over' ? 0 : S.d, clamp(S.p.y, 70, 160)); S.mode = 'play'; S.began = S.t; S.events.length = 0; startWave(1); S.nextSpawn = S.t + 2.6; }, update(dt) { const n = Math.max(1, Math.ceil(dt * 92)); for (let i = 0; i < n; i++) step(dt / n); } });
}
