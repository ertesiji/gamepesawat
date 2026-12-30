// Everything that burns, smokes, splashes or flies, drawn from what the simulation reports.
// The looks (fire, water, sparks) are the ones from v2; here they come from pools so they can happen anywhere, any time.
import * as THREE from 'three';
import { rng, clamp, smooth } from '../noise.js';
import { basis } from '../flight.js';
import { U, worldMat } from '../shared.js';
import { PUFF_F, premul, BB, instanced, blastKit, fireMat, sparkMat } from '../fx.js';
import { splashKit } from '../splash.js';
import { makeTanks } from '../tanks.js';
import { makeDrone } from '../jet.js';

const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), FW = new THREE.Vector3(0, 0, 1), a = V(), b = V(), z = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = V(), _c = new THREE.Color();
const GONE = 'gl_Position=vec4(2.,2.,2.,1.); return;';

// Ring buffer of particles on the GPU: write once at birth, the shader moves them. Only new ones are uploaded.
function ring(n, spec, mat, mesh, order) {
  const g = instanced(n, Object.fromEntries(Object.entries(spec).map(([k, s]) => [k, [new Float32Array(n * s).fill(k === 'aA' ? -99 : 0), s]]))), at = Object.keys(spec).map((k) => g.attributes[k]), o = mesh(g, mat); o.renderOrder = order; at.forEach((x) => x.setUsage(THREE.DynamicDrawUsage)); let i = 0, from = 0, fresh = 0;
  return { o, mat, put(...v) { at.forEach((x, k) => x.array.set(v[k], i * x.itemSize)); i = (i + 1) % n; fresh++; },
    flush() { if (!fresh) return; const m = Math.min(fresh, n), end = from + m; for (const x of at) { if (m === n) x.clearUpdateRanges(); else { x.addUpdateRange(from * x.itemSize, (Math.min(end, n) - from) * x.itemSize); if (end > n) x.addUpdateRange(0, (end - n) * x.itemSize); } x.needsUpdate = true; } from = i; fresh = 0; },
    shift(dz) { const p = g.attributes.aP; for (let k = 2; k < p.array.length; k += 3) p.array[k] += dz; p.clearUpdateRanges(); p.needsUpdate = true; }, clear() { const x = g.attributes.aA; x.array.fill(-99); x.clearUpdateRanges(); x.needsUpdate = true; } };
}

export function makeGameFx(world, sim) {
  const scene = new THREE.Scene(), place = new THREE.Group(), R = rng(99), rnd = (x, y) => x + (y - x) * R(); world.add(place);
  const uSunV = { value: V() }, uNow = { value: 0 }, mesh = (g, m, parent = scene) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; parent.add(o); return o; };
  const { fireball, sparks, chunkG, chunkV } = blastKit(R), NC = chunkV.length, water = splashKit(rng(311), { premul, BB, instanced });

  const smoke = ring(9000, { aA: 4, aP: 3, aV: 4, aR: 4 }, worldMat({ ...premul, uniforms: { uNow, uSunV }, fragmentShader: PUFF_F, // aA: birth, life, size, growth; aV.w: 0 white missile smoke .. 1 black fire smoke
    vertexShader: BB + /* glsl */ `attribute vec4 aA,aV,aR; attribute vec3 aP; uniform float uNow; varying vec2 vQ; varying vec4 vS; varying float vA,vHeat,vVis,vDark; varying vec3 vP;
      void main(){ float a=uNow-aA.x, k=a/aA.y; if(a<0.||k>1.){ ${GONE} } float d=aV.w;
        vec3 w=aP+aV.xyz*(1.-exp(-1.6*a))/1.6+(aR.xyz-.5)*(1.+aA.w*.9*(1.-exp(-a*1.5)))+vec3(0.,(.5+1.7*d)*a,0.); float s=(.75+aR.w*.4)*(aA.z+aA.w*(1.-exp(-a*2.1)));
        vQ=position.xy; vS=aR; vP=w; vHeat=exp(-a*mix(26.,4.4,d))*1.25; vDark=d*.94; vVis=sunVis(w); vA=smoothstep(1.,.25,k)*nearFade(w,s)*.95; gl_Position=board(w,s,aR.w*6.28+a*.3*(aR.x-.5)); }` }), mesh, 1);
  const drip = ring(3600, { aA: 4, aD: 3, aP: 3, aR: 4 }, water.dripMat({ uNow, uSunV }), mesh, 2);
  const puff = (t, life, size, grow, p, v, dark) => smoke.put([t, life, size, grow], [p.x, p.y, p.z], [v.x, v.y, v.z, dark], [R(), R(), R(), R()]);
  const drips = (p, n, v, w, t = sim.t) => { for (let k = 0; k < n; k++) { const an = R() * 6.283, h = R() * w; drip.put([t + R() * 0.05, 0.9 + R() * 0.5, 1.3 + R() * 1.3, 0], [Math.cos(an) * h, v * (0.35 + 0.65 * R()), Math.sin(an) * h], [p.x, 0, p.z], [R(), R(), R(), R()]); } };

  // ---------- explosions and splashes: fixed pools, the oldest is reused
  const booms = Array.from({ length: 12 }, () => { const uni = { uAge: { value: 0 }, uSunV, uRel: { value: V() }, uK: { value: 1 } }, f = mesh(fireball, fireMat(uni, true)), sp = mesh(sparks, sparkMat(uni)), ch = new THREE.InstancedMesh(chunkG, new THREE.MeshStandardMaterial({ color: '#121110', roughness: 0.8 }), NC); f.renderOrder = 3; sp.renderOrder = 4; ch.frustumCulled = false; place.add(ch); return { uni, f, sp, ch, t0: -99, p: V(), v: V(), size: 1 }; });
  const waves = Array.from({ length: 5 }, () => { const uni = { uAge: { value: 0 }, uK: { value: 1 }, uRel: { value: V() }, uSunV }, parts = [mesh(water.foamG, water.foamMat(uni)), mesh(fireball, fireMat(uni, true)), mesh(water.column, water.waterMat(uni)), mesh(water.drops, water.dropMat(uni))]; parts.forEach((o, i) => { o.renderOrder = [0, 2, 3, 4][i]; }); return { uni, parts, t0: -99, p: V(), size: 1 }; });
  const oldest = (l) => l.reduce((x, y) => (y.t0 < x.t0 ? y : x));
  const boom = (p, v, size) => { const o = oldest(booms); o.t0 = sim.t; o.p.copy(p); o.v.copy(v); o.size = size; };
  const splash = (p, size, hot) => { const o = oldest(waves); o.t0 = sim.t; o.p.copy(p); o.size = size; o.hot = hot; };

  // ---------- glows (one draw call) and tracers
  const NG = 160, glowG = instanced(NG, { aG: [new Float32Array(NG * 4), 4], aC: [new Float32Array(NG * 3), 3] }), G4 = glowG.attributes.aG, G3 = glowG.attributes.aC; let ng = 0;
  const glows = mesh(glowG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 aG; attribute vec3 aC; varying vec2 v; varying vec3 c; void main(){ v=position.xy; c=aC; vec4 p=viewMatrix*vec4(aG.xyz,1.); p.xy+=position.xy*aG.w*.5; gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec2 v; varying vec3 c; void main(){ float r=length(v); if(r>1.) discard; gl_FragColor=vec4(c*pow(1.-r,3.),1.); }' })); glows.renderOrder = 6;
  const glow = (p, size, r, g, bl) => { if (ng >= NG) return; G4.setXYZW(ng, p.x, p.y, p.z, size); G3.setXYZ(ng++, r, g, bl); };
  const NB = 180, tracers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), NB); tracers.frustumCulled = false; tracers.setColorAt(0, _c.set(1, 1, 1)); scene.add(tracers);

  // ---------- things that fly
  const rocketG = (() => { const g = new THREE.Group(), M = (c, r = 0.5) => new THREE.MeshStandardMaterial({ color: c, roughness: r }), add = (geo, m, y = 0) => { const o = new THREE.Mesh(geo, m); o.position.z = y; g.add(o); }; add(new THREE.CylinderGeometry(0.3, 0.3, 4.6, 12).rotateX(Math.PI / 2), M('#d9d8d2')); add(new THREE.ConeGeometry(0.3, 1.1, 12).rotateX(-Math.PI / 2), M('#c0241a'), -2.85); add(new THREE.CylinderGeometry(0.315, 0.315, 0.5, 12).rotateX(Math.PI / 2), M('#c0241a'), -0.9); for (const r of [0, Math.PI / 2]) { add(new THREE.BoxGeometry(1.7, 0.07, 0.9).rotateZ(r + 0.785), M('#3a3b3d'), 1.8); add(new THREE.BoxGeometry(1.1, 0.06, 0.5).rotateZ(r + 0.785), M('#3a3b3d'), -1.6); } return g; })();
  const pool = (n, make) => { const all = Array.from({ length: n }, () => { const m = make(); m.visible = false; place.add(m); return { m, o: null }; }); return { all, of(o) { let e = all.find((x) => x.o === o) || all.find((x) => !x.o); if (e) e.o = o; return e?.m; }, sweep(live) { for (const e of all) { if (e.o && !live.has(e.o)) e.o = null; e.m.visible = !!e.o; } } }; };
  const rockets = pool(18, () => rocketG.clone()), jets = pool(9, makeDrone), tanks = makeTanks(place, new THREE.Group()), live = new Set();
  const trail = (o, p, step, fn) => { if (!o._e) { o._e = p.clone(); o._t = sim.t; return; } const d = o._e.distanceTo(p); if (d < step) return; const n = Math.min(24, Math.floor(d / step)); for (let i = 1; i <= n; i++) { const k = i / n; fn(a.lerpVectors(o._e, p, k), o._t + (sim.t - o._t) * k); } o._e.copy(p); o._t = sim.t; }; // evenly spaced puffs along the path flown since the last frame
  sim.onShift.push((dz) => { smoke.shift(dz); drip.shift(dz); for (const o of [...booms, ...waves]) o.p.z += dz; for (const o of [...sim.missiles, ...sim.wrecks, ...sim.hot, ...sim.drones, jetTrail]) if (o._e) o._e.z += dz; });
  const jetTrail = {}; let wet = 0, spray = 0;

  return {
    scene, get wet() { return wet; },
    clear() { smoke.clear(); drip.clear(); for (const o of [...booms, ...waves]) o.t0 = -99; wet = 0; jetTrail._e = null; },
    handle(e) {
      if (e.k === 'boom') { boom(e.p, e.v, e.size); if (e.ground) for (let i = 0; i < 16; i++) puff(sim.t + i * 0.09, 3.4, 2.4, 10, a.set(e.p.x + rnd(-3, 3), e.p.y, e.p.z + rnd(-3, 3)), b.set(rnd(-4, 4), rnd(8, 22), rnd(-4, 4)), 1); }
      if (e.k === 'splash') splash(e.p, e.size, e.hot); if (e.k === 'drip') drips(e.p, 11, rnd(15, 23), 2.6); if (e.k === 'dust') for (let i = 0; i < 2; i++) puff(sim.t, 1.1, 0.8, 4, e.p, b.set(rnd(-3, 3), rnd(3, 8), rnd(-3, 3)), 0.12);
      if (e.k === 'crash') for (let i = 0; i < 14; i++) puff(sim.t, 1.6, 1.4, 6, a.copy(e.p).add(b.set(rnd(-5, 5), rnd(-3, 1), rnd(-4, 4))), b.set(rnd(-14, 14), rnd(2, 20), rnd(-60, -20)), 0.35);
    },
    update(cam, jet, burn, dt) {
      const t = sim.t; ng = 0; uNow.value = t; uSunV.value.copy(U.uSunDir.value).transformDirection(cam.matrixWorldInverse); tanks.update(t, cam, sim.p);
      for (const o of booms) {
        const age = t - o.t0, on = age >= 0 && age < 4.2, u = o.uni; o.f.visible = o.ch.visible = on; o.sp.visible = on && age < 2; if (!on) continue; const c = a.copy(o.p).addScaledVector(o.v, (1 - Math.exp(-1.15 * age)) / 1.15); if (c.y < 2) c.y = 2;
        u.uAge.value = age; u.uK.value = 0.3 + 0.7 * o.size; o.f.position.copy(c); o.sp.position.copy(c); o.f.scale.setScalar(o.size); o.sp.scale.setScalar(Math.sqrt(o.size)); u.uRel.value.copy(o.v).multiplyScalar(Math.exp(-1.15 * age)).sub(sim.v); if (age < 0.5) { const g = Math.exp(-age * 9) * 1.5; glow(c, 150 * o.size, g * 1.2, g * 0.62, g * 0.25); }
        for (let k = 0; k < NC; k++) { const q = chunkV[k]; z.copy(q.v).multiplyScalar((o.size * (1 - Math.exp(-0.8 * age))) / 0.8).add(c); z.y -= 8 * age * age; _m.compose(z, _q.setFromAxisAngle(q.ax, q.w * age), _s.setScalar(q.s * o.size * (z.distanceTo(cam.position) < 16 ? 0 : 1))); o.ch.setMatrixAt(k, _m); } o.ch.instanceMatrix.needsUpdate = true;
      }
      let soak = 0;
      for (const o of waves) {
        const age = t - o.t0, on = age >= 0 && age < 5.2; o.parts.forEach((p, i) => { p.visible = on && (i !== 1 || (o.hot && age < 3)); if (on) p.position.set(o.p.x, i === 1 ? 5 : 0.4, o.p.z); }); if (!on) continue; const k = o.size, u = o.uni; u.uAge.value = age; u.uK.value = k; o.parts[0].scale.set(130 * k, 1, 130 * k); o.parts[1].scale.setScalar(0.62 * k); o.parts[2].scale.setScalar(k); o.parts[3].scale.setScalar(k); u.uRel.value.copy(sim.v).negate();
        if (age < 0.7 && o.hot) { const g = 1.5 * Math.exp(-age * 6); glow(a.copy(o.p).setY(26 * k), 95 * k, g * 1.2, g * 0.55, g * 0.18); }
        const h = Math.hypot(cam.position.x - o.p.x, cam.position.z - o.p.z); if (h < 46 * k && age < 3.2 && cam.position.y < 105 * k) soak = Math.max(soak, 0.46 * (1 - age / 4));
      }
      wet = Math.max(soak, wet * Math.exp(-dt * 0.9)); if (wet < 0.03) wet = 0; // drops on the lens

      live.clear();
      for (const m of sim.missiles) {
        live.add(m); const r = rockets.of(m); if (!r) continue; r.position.copy(m.p); basis(m.dir, 0, r.quaternion); r.scale.setScalar(m.own ? 0.8 : 1.35);
        z.copy(m.dir).multiplyScalar(-2.6).add(m.p); trail(m, z, 2.3, (p, bt) => puff(bt, m.own ? 2.6 : 3, 0.55, m.own ? 4.2 : 4.6, p, b.set(0, 0, 0), m.lost ? 0.25 : 0)); const d = m.p.distanceTo(cam.position), k = m.own ? 1 : 1.25; glow(z, (3.5 + d * 0.055) * k, 2.4 * k, (m.own ? 1.15 : 0.85) * k, (m.own ? 0.4 : 0.22) * k);
      }
      rockets.sweep(live); live.clear();
      for (const o of sim.drones) { live.add(o); const m = jets.of(o); if (!m) continue; m.position.copy(o.p); basis(o.dir, o.roll, m.quaternion); if (o.hp < 60) trail(o, o.p, 4, (p, bt) => puff(bt, 1.6, 0.9, 4, p, b.set(0, 0, 0), 0.8)); }
      for (const w of sim.wrecks) { live.add(w.drone); const m = jets.of(w.drone); if (!m) continue; m.position.copy(w.p); basis(w.dir, 0, m.quaternion); m.quaternion.multiply(_q2.setFromAxisAngle(FW, w.roll)); trail(w, w.p, 2.6, (p, bt) => puff(bt, 3.6, 2, 6.5, p, b.set(0, 0, 0), 1)); glow(w.p, 26 + 5 * Math.sin(t * 41), 1.5, 0.62, 0.16); }
      jets.sweep(live);

      for (const h of sim.hot) { // flares: white-hot core, orange halo, thin smoke
        const age = t - h.t0, left = clamp((h.end - t) * 2.2), fl = 0.82 + 0.18 * Math.sin(t * 70 + h.seed * 40), k = left * fl * smooth(0, 0.05, age), d = h.p.distanceTo(cam.position), near = smooth(6, 20, d); glow(h.p, (1.7 + d * 0.02) * (0.7 + 0.5 * left), 8 * k * near, 6.6 * k * near, 4.4 * k * near); glow(h.p, 7.5 + d * 0.045, 0.95 * k * near, 0.4 * k * near, 0.1 * k * near);
        if (age < 1.5) trail(h, h.p, 1.05, (p, bt) => puff(bt, 0.85, 0.42, 1.5, p, b.set(0, -2, 0), 0.02));
      }
      let n = 0, fire = false; for (const s of sim.shots) { if (n >= NB) break; z.copy(s.v); if (s.own) z.addScaledVector(sim.v, -0.35); basis(z.normalize(), 0, _q); _m.compose(s.p, _q, _s.set(s.own ? 0.34 : 0.4, s.own ? 0.34 : 0.4, s.own ? 9 : 10)); tracers.setMatrixAt(n, _m); tracers.setColorAt(n++, s.own ? _c.setRGB(9, 5.5, 1.8) : _c.setRGB(9, 0.8, 0.4)); if (s.own && t - s.t0 < 0.03) fire = true; }
      tracers.count = n; tracers.visible = n > 0; tracers.instanceMatrix.needsUpdate = true; tracers.instanceColor.needsUpdate = true;
      if (fire) glow(jet.localToWorld(a.set(0.7, 0.3, -9.6)), 3.4 + 1.6 * Math.sin(t * 190), 2.2, 1.2, 0.4);
      if (jet.visible) {
        for (const s of [-1, 1]) glow(jet.localToWorld(a.set(s * 1.55, -0.1, 8.8)), 4.6 + Math.sin(t * 90 + s) * 0.3, 0.8 * burn, 0.34 * burn, 0.1 * burn);
        const hurt = sim.mode === 'fall' ? 1 : sim.mode === 'play' ? smooth(55, 15, sim.hp) : 0; if (hurt > 0.02) { trail(jetTrail, jet.localToWorld(b.set(1.2, 0.2, 7)), 2.2, (p, bt) => puff(bt, 1.1 + hurt * 1.6, 0.5 + hurt, 2.5 + hurt * 4, p, z.set(0, 0, 0), 0.55 + 0.45 * hurt)); if (sim.mode === 'fall') glow(sim.p, Math.min(24, 6 + sim.p.y) + 4 * Math.sin(t * 43), 1.4, 0.55, 0.14); } else jetTrail._e = null;
        if (sim.p.y < 30 && Math.abs(sim.d) < 260 && dt) { spray += dt * 420 * smooth(30, 11, sim.p.y); const lo = a.set(0, 0, 0); while (spray > 1) { spray--; const s = R() < 0.5 ? -1 : 1, bk = R() * sim.fwd * dt; lo.copy(sim.p).add(b.set(s * rnd(0.3, 3.5), 0, bk - rnd(0, 9))); drip.put([t - R() * 0.02, 0.5 + R() * 0.55, 0.9 + R() * 1.7, 0], [sim.v.x * 0.7 + s * rnd(5, 24), rnd(3, 13), -sim.fwd * rnd(0.62, 0.8)], [lo.x, 0, lo.z], [R(), R(), R(), R()]); } } // jet wash lifts the water when flying low
      }
      G4.needsUpdate = G3.needsUpdate = true; glowG.instanceCount = ng; smoke.flush(); drip.flush();
    },
    warm(on) { for (const o of booms.slice(0, 1)) o.t0 = on ? sim.t - 0.3 : -99; for (const o of waves.slice(0, 1)) { o.t0 = on ? sim.t - 0.4 : -99; o.hot = true; o.p.copy(sim.p).setZ(sim.p.z - 200).setY(0); } booms[0].p.copy(sim.p).setZ(sim.p.z - 200); for (const e of [rockets.all[0], jets.all[0]]) e.m.visible = on; },
  };
}
