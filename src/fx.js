// Enemies, missiles, explosions, tracers. Particles are stateless: position = f(birth, seed, now) on the GPU.
import * as THREE from 'three';
import { rng, clamp, smooth, lerp } from './noise.js';
import { T, L, pos, dir, jetPose, basis, roll } from './flight.js';
import { ENEMIES, MISSILES, GUNS } from './script.js';
import { U, worldMat } from './shared.js';
import { makeDrone } from './jet.js';
import { toyEnemy } from './toy.js';
import { makeTanks, tankAt } from './tanks.js';
import { makeSplash } from './splash.js';

const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _r = V(), _d = V(), _p = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = V(), _c = new THREE.Color();
// Events near the loop seam: shift time by one loop and space by one world length.
const local = (t, a, end) => (t >= a && t <= end ? [t, 0] : t + T >= a && t + T <= end ? [t + T, L] : null);

export function enemyPos(i, t, out = V()) {
  const e = ENEMIES[i]; if (e.tank) { tankAt(e.k, t, out); out.y += 5; return out; }
  const u = clamp((t - e.a) / (e.kill - e.a)), far = lerp(e.far0, e.far1, smooth(0, 1, u));
  const tt = t + far / 215; pos(tt, out); dir(tt, _d); _r.crossVectors(_d, UP).normalize();
  const w = 1 - smooth(0.65, 1, u), k = i * 1.7, enter = (1 - smooth(0, 0.22, u)) * 130 * (i & 1 ? -1 : 1);
  return out.addScaledVector(_r, e.x + w * 34 * Math.sin(t * 1.5 + k) + enter).addScaledVector(UP, e.y + w * 15 * Math.sin(t * 2.2 + k * 2) + (1 - smooth(0, 0.3, u)) * 24);
}
const hp = V(), hq = new THREE.Quaternion();
function missilePos(m, t, out) {
  const u = clamp((t - m.a) / (m.hit - m.a)), s = m.side, w = u ** 1.75;
  jetPose(t, hp, hq); out.set(s * 4.2, -0.9, -1).applyQuaternion(hq).add(hp); enemyPos(m.target, t, _p); out.lerp(_p, w);
  _r.crossVectors(dir(t, _d), UP).normalize(); const b = Math.sin(Math.PI * Math.min(1, u * 1.02)), k = ENEMIES[m.target].tank ? 3.4 : m.wide || 1; // swing wide in a dive, so the jet does not fly through its own smoke
  return out.addScaledVector(_r, s * 11 * k * b).addScaledVector(UP, -5.5 * k * b * (1 - u) + Math.sin(u * 17) * 1.3 * b);
}

export const PUFF_F = /* glsl */ `
varying vec2 vQ; varying vec4 vS; varying float vA, vHeat, vVis, vDark; varying vec3 vP;
uniform vec3 uSunV;
vec3 fire(float h){ return vec3(2.7,.47,.035)*pow(h,1.6)+vec3(1.9,1.5,.5)*pow(h,7.); }
void main(){
  float r2=dot(vQ,vQ); if(r2>1.) discard;
  vec3 q=vec3(vQ*.13+vS.xy, vS.z+uTime*.05);
  vec4 n=texture(uNoise,q), n2=texture(uNoise,q*2.7+.31);
  float shape=n.r*.62+n2.g*.38;
  float d=(1.-r2)*1.25-(1.-shape)*1.12;
  float a=smoothstep(0.,.32,d)*vA; if(a<.004) discard;
  float s2=texture(uNoise,q+vec3(uSunV.xy*.032,0.)).r*.62+texture(uNoise,(q+vec3(uSunV.xy*.012,0.))*2.7+.31).g*.38;
  float sh=sat(.52+dot(vQ,uSunV.xy)*.42+(shape-s2)*1.9);
  vec3 alb=mix(vec3(.40,.385,.37),vec3(.032,.026,.023),vDark);
  float thru=pow(sat(dot(normalize(vP-uCam),uSunDir)),3.)*(1.-sat(d))*.9;
  vec3 c=alb*(uSunCol*vVis*(sh*.42+thru)+uSkyAmb*(.85+vQ.y*.3));
  float h=sat(vHeat*(.12+shape*1.5)-.25*r2);
  c=aerial(c,vP)*a+fire(h)*a*step(.001,vHeat);
  gl_FragColor=vec4(c,a*mix(1.,.9,sat(vHeat*1.4)));
}`;
export const premul = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
export const BB = /* glsl */ `
vec4 board(vec3 w, float size, float rot){ vec4 v=viewMatrix*vec4(w,1.); float c=cos(rot),s=sin(rot); v.xy+=mat2(c,s,-s,c)*position.xy*size; return projectionMatrix*v; }
float nearFade(vec3 w, float s){ return smoothstep(3.,16.+s*.8,length(w-uCam)); }`;
export function instanced(n, attrs) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, [arr, s]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(arr), s));
  g.instanceCount = n; return g;
}

// one shared set of particles for every explosion (also used by the game in v3)
const NC = 16;
export function blastKit(R) {
  const fireball = (() => {
    const A = [], D = [], S = []; const add = (birth, life, size, dark, v) => { A.push(birth, life, size, dark); D.push(...v); S.push(R(), R(), R(), R()); };
    const rd = (k) => { const a = R() * 6.283, z = R() * 2 - 1, q = Math.sqrt(1 - z * z); return [Math.cos(a) * q * k, z * k * 0.85 + 4, Math.sin(a) * q * k]; };
    for (let i = 0; i < 46; i++) add(0.05 + R() * 0.45, 2.6 + R() * 1.6, 12 + R() * 11, 1, rd(26 + R() * 44));
    for (let i = 0; i < 74; i++) add(R() * 0.16, 0.75 + R() * 0.75, 8 + R() * 10, 0, rd(12 + R() * 66));
    for (let d = 0; d < 4; d++) { const v = rd(105 + R() * 45); v[1] = Math.abs(v[1]) * 0.7; for (let i = 0; i < 34; i++) add(0.05 + i * 0.034, 1.5, 2.2 + i * 0.05, 2 + i * 0.001, v); }
    return instanced(S.length / 4, { aA: [A, 4], aD: [D, 3], aR: [S, 4] });
  })();
  const sparks = (() => { const A = [], n = 620; for (let i = 0; i < n; i++) { const a = R() * 6.283, z = R() * 2 - 1, q = Math.sqrt(1 - z * z), k = 45 + R() ** 2 * 230; A.push(Math.cos(a) * q * k, z * k, Math.sin(a) * q * k, 0.5 + R() * 1.5); } return instanced(n, { aV: [A, 4] }); })();
  const chunkG = (() => { const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position, h = new Map(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(); if (!h.has(k)) h.set(k, 0.4 + R() * 0.9); const s = h.get(k); p.setXYZ(i, p.getX(i) * s * 1.6, p.getY(i) * s * 0.4, p.getZ(i) * s); } g.computeVertexNormals(); return g; })();
  const chunkV = Array.from({ length: NC }, () => ({ v: new THREE.Vector3(R() - 0.5, R() * 0.9 - 0.25, R() - 0.5).normalize().multiplyScalar(40 + R() * 75), s: 0.9 + R() * 2.3, ax: new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), w: 5 + R() * 9 }));
  return { fireball, sparks, chunkG, chunkV };
}
export const fireMat = (uni, sized) => worldMat({ ...premul, uniforms: uni, // sized: uK also scales the puffs, for small blasts
      vertexShader: BB + /* glsl */ `attribute vec4 aA,aR; attribute vec3 aD; uniform float uAge;${sized ? ' uniform float uK;' : ''} varying vec2 vQ; varying vec4 vS; varying float vA,vHeat,vVis,vDark; varying vec3 vP;
        void main(){ float a=uAge-aA.x, k=a/aA.y; if(a<0.||k>1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vec3 o; float s; bool tr=aA.w>1.5;
          if(tr){ float b=aA.x; o=aD*(1.-exp(-1.3*b))/1.3+vec3(0.,-9.*b*b+2.*a,0.); s=aA.z*(.7+1.9*(1.-exp(-a*2.2))); vHeat=1.1*exp(-a*3.6); vDark=.8; }
          else { o=aD*(1.-exp(-2.7*a))/2.7+vec3(0.,2.6*a*a,0.); s=aA.z*(.35+.95*(1.-exp(-a*3.4)));
            vHeat=aA.w>.5?.7*exp(-a*3.4):1.15*exp(-a*a*1.7); vDark=aA.w>.5?.98:.88; }${sized ? ' s*=uK;' : ''}
          vec3 w=(modelMatrix*vec4(o,1.)).xyz; vQ=position.xy; vS=aR; vP=w; vVis=sunVis(w);
          vA=(1.-smoothstep(.45,1.,k))*smoothstep(0.,.05,a)*nearFade(w,s); gl_Position=board(w,s,aR.w*6.28+a*.5*(aR.x-.5)); }`, fragmentShader: PUFF_F });
export const sparkMat = (uni) => worldMat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: uni,
      vertexShader: /* glsl */ `attribute vec4 aV; uniform float uAge; uniform vec3 uRel; varying float vI; varying vec2 vQ;
        vec3 at(float a){ return aV.xyz*(1.-exp(-1.5*a))/1.5+vec3(0.,-7.*a*a,0.); }
        void main(){ float a=uAge, k=a/aV.w; if(k>1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vec3 w=(modelMatrix*vec4(at(a),1.)).xyz, w2=(modelMatrix*vec4(at(max(0.,a-.022)),1.)).xyz-uRel*.016;
          vec4 A=viewMatrix*vec4(w,1.), B=viewMatrix*vec4(w2,1.); if(B.z>-3.){ gl_Position=vec4(2.,2.,2.,1.); return; } vec3 t=normalize(B.xyz-A.xyz), s=normalize(cross(t,A.xyz)); float x=position.y*.5+.5;
          vec3 p=mix(A.xyz,B.xyz,x)+s*position.x*(.10+.0011*-A.z); vQ=position.xy; vI=(1.-k)*(1.-k)*(.55+.45*fract(aV.w*91.7)); gl_Position=projectionMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */ `varying float vI; varying vec2 vQ; void main(){ float e=(1.-abs(vQ.x))*(1.-abs(vQ.y)*.8); gl_FragColor=vec4(mix(vec3(6.,1.6,.25),vec3(8.,5.2,2.2),vI)*vI*e,1.); }` });

export function makeFx(world, toy, clear = 0) { // clear: metres in front of the lens kept free of the blocky smoke of the simple looks
  const scene = new THREE.Scene(), place = new THREE.Group(), toyG = new THREE.Group(), R = rng(99);
  world.add(place); toy.add(toyG);
  const uSunV = { value: V() }, items = [];
  const mesh = (g, m, parent = scene) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; parent.add(o); return o; };

  // ---------- missile trails
  const N = 260;
  const trails = MISSILES.map((m, mi) => {
    const end = m.hit, samples = [], B = [], P = [], S = [];
    for (let i = 0; i < N; i++) { const t = m.a + ((i + 0.5) / N) * (end - m.a); samples.push([t, missilePos(m, t, V())]); }
    for (let i = N - 1; i >= 0; i--) { const [t, p] = samples[i]; B.push(t); P.push(p.x, p.y, p.z); S.push(R(), R(), R(), R()); }
    const mat = worldMat({ ...premul, uniforms: { uNow: { value: 0 }, uSunV },
      vertexShader: BB + /* glsl */ `attribute float aB; attribute vec3 aP; attribute vec4 aR; uniform float uNow; varying vec2 vQ; varying vec4 vS; varying float vA,vHeat,vVis,vDark; varying vec3 vP;
        void main(){ float a=uNow-aB; if(a<0.||a>3.2){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vec3 w=aP+(aR.xyz-.5)*(1.+3.4*(1.-exp(-a*1.5)))+vec3(0.,.5*a,0.); w=(modelMatrix*vec4(w,1.)).xyz; float s=(.75+aR.w*.35)*(.55+4.6*(1.-exp(-a*2.1)));
          vQ=position.xy; vS=aR; vP=w; vHeat=exp(-a*26.)*1.3; vDark=0.; vVis=sunVis(w); vA=smoothstep(3.2,.8,a)*nearFade(w,s)*.95; gl_Position=board(w,s,aR.w*6.28+a*.25*(aR.x-.5)); }`,
      fragmentShader: PUFF_F });
    const o = mesh(instanced(N, { aB: [B, 1], aP: [P, 3], aR: [S, 4] }), mat); o.renderOrder = 1;
    const cubes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#b9bcc0', flatShading: true }), 44); cubes.frustumCulled = false; place.add(cubes);
    const tc = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#fff3d8', flatShading: true }), 44); tc.frustumCulled = false; toyG.add(tc);
    const rocket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c9c9c6', roughness: 0.6 })); place.add(rocket);
    const tr = new THREE.Group(); { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 4.2, 8).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#d8402a', flatShading: true })), f = new THREE.Mesh(new THREE.CircleGeometry(0.7, 8), new THREE.MeshBasicMaterial({ color: '#ffc531' })); f.position.z = 2.15; const w = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.8, 8).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true })); w.position.z = -0.6; tr.add(b, f, w); } toyG.add(tr);
    return { m, mat, o, cubes, tc, rocket, tr, samples };
  });

  // ---------- explosions (one shared set of particles, one mesh per event)
  const { fireball, sparks, chunkG, chunkV } = blastKit(R);
  const star = (n, r1, r2, c, z) => { const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = (i / n) * Math.PI, r = i & 1 ? r2 : r1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: c, fog: false })); m.position.z = z; return m; };

  const booms = ENEMIES.map((e, i) => {
    const uni = { uAge: { value: 0 }, uSunV, uRel: { value: V() }, uK: { value: 1 } };
    const fm = fireMat(uni);
    const f = mesh(fireball, fm); f.renderOrder = 3;
    const sp = mesh(sparks, sparkMat(uni)); sp.renderOrder = 4;
    const ch = new THREE.InstancedMesh(chunkG, new THREE.MeshStandardMaterial({ color: '#121110', roughness: 0.8 }), NC); ch.frustumCulled = false; place.add(ch);
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#ff6a1a', emissive: '#e04e08', flatShading: true })); place.add(ball);
    const st = new THREE.Group(); st.add(star(12, 1, 0.62, '#ee7a1c', 0), star(12, 0.78, 0.48, '#ffc531', 0.02), star(10, 0.42, 0.24, '#fff6dc', 0.04)); toyG.add(st);
    const bits = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1.5), new THREE.MeshLambertMaterial({ color: '#d8402a', flatShading: true }), NC); bits.frustumCulled = false; toyG.add(bits);
    const p0 = enemyPos(i, e.kill), v0 = enemyPos(i, e.kill + 0.001).sub(enemyPos(i, e.kill - 0.05)).divideScalar(0.051).multiplyScalar(0.72);
    const drone = e.tank ? new THREE.Group() : makeDrone(), te = e.tank ? new THREE.Group() : toyEnemy(); place.add(drone); toyG.add(te);
    return { e, i, uni, f, sp, ch, ball, st, bits, p0, v0, drone, te };
  });

  // ---------- glow sprites + tracers
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(0.18, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const glow = () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.renderOrder = 6; scene.add(s); return s; };
  trails.forEach((t) => (t.glow = glow())); booms.forEach((b) => (b.glow = glow()));
  const muzzle = glow(), nozz = [glow(), glow()];
  const NB = 40, bar = new THREE.BoxGeometry(1, 1, 1);
  const tracer = (parent, mat) => { const m = new THREE.InstancedMesh(bar, mat, NB); m.frustumCulled = false; m.setColorAt(0, _c.set(1, 1, 1)); parent.add(m); return m; };
  const tHot = tracer(scene, new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })), tPlain = tracer(place, new THREE.MeshBasicMaterial()), tToy = tracer(toyG, new THREE.MeshBasicMaterial({ fog: false }));

  const z = V(), a = V(), b = V(), tanks = makeTanks(place, toyG), splash = makeSplash({ scene, plainG: clear ? place : null, toyG, mesh, instanced, premul, BB, PUFF_F, uSunV, fireball, fireMat, booms, glow, local });
  function cubes(im, tr, t, off, size, cam) {
    let n = 0; for (let i = 3; i < N && n < 44; i += 6) { const [bt, p] = tr.samples[i], age = t - bt; if (age < 0 || age > 1.5) continue; if (clear && z.copy(p).setZ(p.z + off).distanceTo(cam.position) < clear) continue; const s = size * (0.75 + age * 0.9) * (1 - smooth(1.1, 1.5, age)); _m.compose(z.copy(p).setZ(p.z + off), _q.setFromAxisAngle(UP, bt * 9), _s.setScalar(s)); im.setMatrixAt(n++, _m); }
    im.count = n; im.instanceMatrix.needsUpdate = true; im.visible = n > 0;
  }
  let burn = 0;
  return {
    scene,
    // near explosions shake the camera
    shake(t) { let s = 0; for (const b of booms) { const l = local(t, b.e.kill, b.e.kill + 1.4); if (l) s += Math.exp(-(l[0] - b.e.kill) * 2.6); } return Math.min(1.4, s + splash.shake(t)); },
    wet: splash.wet,
    target(t) { // enemy the reticle follows
      let best = null; for (const { e, i } of booms) { const l = local(t, e.a + 0.35, e.kill); if (l && (!best || e.kill + (l[1] ? -T : 0) < best.k)) { const p = enemyPos(i, l[0]); p.z += l[1]; best = { p, k: e.kill + (l[1] ? -T : 0), age: l[0] - e.a - 0.35, left: e.kill - l[0] }; } } return best;
    },
    update(t, cam, jet, burnNow) {
      burn = burnNow;
      tanks.update(t, cam, jet.position);
      uSunV.value.copy(U.uSunDir.value).transformDirection(cam.matrixWorldInverse);
      for (const b of booms) {
        const { e, i } = b, alive = local(t, e.a, e.kill), dead = local(t, e.kill, e.kill + 4.2);
        b.drone.visible = b.te.visible = !!alive;
        if (alive && !e.tank) {
          const [tt, off] = alive; enemyPos(i, tt, a); enemyPos(i, tt + 0.08, z).sub(a).normalize(); const acc = enemyPos(i, tt + 0.25, V()).add(enemyPos(i, tt - 0.25, V())).addScaledVector(a, -2);
          _r.crossVectors(z, UP).normalize(); basis(z, clamp(acc.dot(_r) * 0.16, -1.25, 1.25), b.drone.quaternion); a.z += off; b.drone.position.copy(a); b.te.position.copy(a); b.te.quaternion.copy(b.drone.quaternion);
        }
        const age = dead ? dead[0] - e.kill : -1, on = age >= 0; b.f.visible = b.sp.visible = b.ch.visible = b.bits.visible = on; const slow = e.tank ? 1.7 : 1, big = e.tank ? 1.55 : 1, ta = age / slow; b.ball.visible = on && ta < 0.62; b.st.visible = on && ta < 0.42; b.glow.visible = on && age < 0.5; // toy blasts on the ground are bigger and linger
        if (!on) continue;
        const o = a.copy(b.p0).addScaledVector(b.v0, (1 - Math.exp(-1.15 * age)) / 1.15); o.z += dead[1];
        b.uni.uAge.value = age; b.f.position.copy(o); b.sp.position.copy(o); b.sp.visible = age < 2;
        z.copy(b.v0).multiplyScalar(Math.exp(-1.15 * age)); dir(t, _d).multiplyScalar((L / T)); b.uni.uRel.value.subVectors(z, _d);
        b.ball.position.copy(o); b.ball.scale.setScalar(24 * big * (1 - Math.exp(-ta * 7)) * (1 - smooth(0.45, 0.62, ta))); b.ball.rotation.set(age, age * 2, 0);
        b.st.position.copy(o); b.st.quaternion.copy(cam.quaternion); b.st.rotateZ(age * 1.2); b.st.scale.setScalar(34 * big * (1 - Math.exp(-ta * 12)) * (1 - smooth(0.32, 0.42, ta)));
        b.glow.position.copy(o); b.glow.scale.setScalar(150); const g = Math.exp(-age * 9) * 1.5; b.glow.material.color.setRGB(g * 1.2, g * 0.62, g * 0.25);
        for (let k = 0; k < NC; k++) { const c = chunkV[k]; z.copy(c.v).multiplyScalar((1 - Math.exp(-0.8 * age)) / 0.8).add(o); z.y -= 8 * age * age; _m.compose(z, _q.setFromAxisAngle(c.ax, c.w * age), _s.setScalar(c.s * (z.distanceTo(cam.position) < 16 ? 0 : 1))); b.ch.setMatrixAt(k, _m); b.bits.setMatrixAt(k, _m); }
        b.ch.instanceMatrix.needsUpdate = b.bits.instanceMatrix.needsUpdate = true;
      }
      splash.update(t);
      for (const tr of trails) {
        const l = local(t, tr.m.a, tr.m.hit + 3.2), fly = l && l[0] < tr.m.hit; tr.o.visible = !!l; tr.rocket.visible = tr.tr.visible = tr.glow.visible = !!fly; tr.cubes.visible = tr.tc.visible = false; if (!l) continue;
        tr.mat.uniforms.uNow.value = l[0]; tr.o.position.z = l[1]; cubes(tr.cubes, tr, l[0], l[1], 1.35, cam); cubes(tr.tc, tr, l[0], l[1], 1.7, cam);
        if (fly) { missilePos(tr.m, l[0], a); missilePos(tr.m, l[0] + 0.02, b); z.subVectors(b, a).normalize(); a.z += l[1]; basis(z, 0, tr.rocket.quaternion); tr.rocket.position.copy(a); tr.tr.position.copy(a); tr.tr.quaternion.copy(tr.rocket.quaternion); tr.glow.position.copy(a).addScaledVector(z, -2); const d = a.distanceTo(cam.position); tr.glow.scale.setScalar(3.5 + d * 0.055); tr.glow.material.color.setRGB(2.4, 1.15, 0.4); }
      }
      let n = 0, flash = 0;
      for (const g of GUNS) for (let bt = g.a; bt < g.b; bt += 0.07) {
        const hot = g.from === undefined, fl = hot ? 0.3 : 0.42, l = local(t, bt, bt + fl); if (!l || n >= NB) continue; const u = (l[0] - bt) / fl;
        if (hot) { jetPose(bt, hp, hq); a.set(0.7, 0.3, -9).applyQuaternion(hq).add(hp); enemyPos(g.target, bt + fl, b); if (u < 0.2) flash = 1; }
        else { enemyPos(g.from, bt, a); pos(bt + fl, b); b.x += 9 * Math.sin(bt * 31) + 10; b.y += 7 * Math.cos(bt * 23) + 5; }
        z.subVectors(b, a).normalize(); a.lerp(b, u); a.z += l[1]; basis(z, 0, _q); _m.compose(a, _q, _s.set(hot ? 0.34 : 0.3, hot ? 0.34 : 0.3, hot ? 8 : 10));
        for (const m of [tHot, tPlain, tToy]) m.setMatrixAt(n, _m); tHot.setColorAt(n, hot ? _c.setRGB(9, 5.5, 1.8) : _c.setRGB(8, 0.7, 0.4)); tPlain.setColorAt(n, _c.set(hot ? '#ffd24a' : '#ff5a4a')); tToy.setColorAt(n, _c.set(hot ? '#ffc531' : '#ff5a4a')); n++;
      }
      for (const m of [tHot, tPlain, tToy]) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
      muzzle.visible = flash > 0; muzzle.position.set(0.7, 0.3, -9.6); jet.localToWorld(muzzle.position); muzzle.scale.setScalar(3.4 + 1.6 * Math.sin(t * 190)); muzzle.material.color.setRGB(2.2, 1.2, 0.4);
      nozz.forEach((s, k) => { s.visible = burn > 0.02; s.position.set(k ? 1.55 : -1.55, -0.1, 8.8); jet.localToWorld(s.position); s.scale.setScalar(4.6 + Math.sin(t * 90 + k) * 0.3); s.material.color.setRGB(0.8 * burn, 0.34 * burn, 0.1 * burn); });
    },
    setStage(s) { splash.setStage(s); for (const b of booms) { b.ball.material.visible = s < 5; } for (const t of trails) t.cubes.material.visible = s < 5; tPlain.material.visible = s < 5; booms.forEach((b) => (b.ch.material.visible = s >= 5)); },
  };
}
