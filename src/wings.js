// Moving wings: ailerons, flaps, leading edges, tailplanes and rudders that follow how the jet is flown,
// plus wing bend, wingtip vapour, lights and nozzle petals. Everything is a pure function of time.
import * as THREE from 'three';
import { clamp, smooth, lerp } from './noise.js';
import { T, pos, dir, roll, speed, jetPose } from './flight.js';
import { U, worldMat } from './shared.js';

const V = () => new THREE.Vector3();
const WING = { r: { le: -1.8, te: 3.6 }, t: { le: 2.05, te: 3.95 }, from: [2.2, 0.1], to: [6.75, 0.02], thick: 0.15 };
const STAB = { r: { le: 4.3, te: 7.5 }, t: { le: 7.1, te: 8.35 }, from: [2.2, -0.12], to: [5.2, -0.3], thick: 0.09 };
const FIN = { r: { le: 2.7, te: 6.1 }, t: { le: 5.3, te: 6.9 }, from: [2.12, 0.35], to: [3.0, 3.95], thick: 0.1 };

function point(W, s, c, sg = 0) { // s: root to tip, c: leading to trailing edge, sg: +1 upper, -1 lower skin
  const dx = W.to[0] - W.from[0], dy = W.to[1] - W.from[1], l = Math.hypot(dx, dy), y = W.thick * lerp(1, 0.35, s) * 2.6 * Math.sqrt(c) * (1 - c) * sg;
  return [lerp(W.from[0], W.to[0], s) - (dy / l) * y, lerp(W.from[1], W.to[1], s) + (dx / l) * y, lerp(lerp(W.r.le, W.t.le, s), lerp(W.r.te, W.t.te, s), c)];
}
// One closed piece of a surface, so the cut edges are solid when it moves. Returns [skin, edges].
function piece(W, s0, s1, c0, c1) {
  const ns = 8, nc = 7, P = [], ix = [], E = [], S = (i) => lerp(s0, s1, i / ns), C = (j) => lerp(c0, c1, (j / nc) ** (c0 ? 1 : 1.5)), tri = (...p) => p.forEach((q) => E.push(...q));
  for (const sg of [1, -1]) for (let i = 0; i <= ns; i++) for (let j = 0; j <= nc; j++) P.push(...point(W, S(i), C(j), sg));
  const row = nc + 1, half = (ns + 1) * row;
  for (let i = 0; i < ns; i++) for (let j = 0; j < nc; j++) { const a = i * row + j, b = a + row, c = a + half, d = c + row; ix.push(a, a + 1, b, a + 1, b + 1, b, c, d, c + 1, c + 1, d, d + 1); }
  for (let i = 0; i < ns; i++) for (const [c, k] of [[c1, 1], [c0, 0]]) { const a = point(W, S(i), c, 1), b = point(W, S(i + 1), c, 1), d = point(W, S(i), c, -1), e = point(W, S(i + 1), c, -1); if (k) { tri(a, d, b); tri(d, e, b); } else { tri(a, b, d); tri(d, b, e); } }
  for (let j = 0; j < nc; j++) for (const [s, k] of [[s1, 1], [s0, 0]]) { const a = point(W, s, C(j), 1), b = point(W, s, C(j + 1), 1), d = point(W, s, C(j), -1), e = point(W, s, C(j + 1), -1); if (k) { tri(a, b, d); tri(b, e, d); } else { tri(a, d, b); tri(b, d, e); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals();
  const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(E, 3)); h.computeVertexNormals();
  return [g, h];
}

// --- what the pilot is doing at time t
const wave = (t, n, p) => Math.sin((t / T) * Math.PI * 2 * n + p); // n whole cycles per loop, so the seam is invisible
const _a = V(), _b = V(), _c = V(), _q = new THREE.Quaternion(), _p = V();
const climb = (t) => Math.asin(clamp(dir(t, _a).y, -1, 1));
function load(t) { // lift in g, along the jet's own up axis
  pos(t - 0.12, _a); pos(t, _b); pos(t + 0.12, _c); _c.add(_a).addScaledVector(_b, -2).multiplyScalar(1 / 0.0144); _c.y += 9.8;
  jetPose(t, _p, _q); return _c.dot(_a.set(0, 1, 0).applyQuaternion(_q)) / 9.8;
}
export function controls(t) {
  const rr = (roll(t + 0.2) - roll(t + 0.04)) / 0.16, pr = (climb(t + 0.2) - climb(t + 0.04)) / 0.16, n = load(t), fast = smooth(690, 910, speed(t));
  const j = 0.026 * wave(t, 83, 0) + 0.02 * wave(t, 151, 2) + 0.012 * wave(t, 367, 1), k = 0.022 * wave(t, 97, 1) + 0.016 * wave(t, 211, 4); // small constant corrections
  return {
    n, fast, ail: clamp(rr * 0.62 + j * 1.5, -0.44, 0.44), stab: clamp(pr * 0.62 + k, -0.3, 0.3), rud: clamp(rr * 0.2 + roll(t) * 0.12 + 0.018 * wave(t, 127, 3), -0.3, 0.3),
    lef: clamp(0.05 + Math.max(0, n - 1) * 0.06 + k * 0.7, 0, 0.42), flap: clamp(0.03 + Math.max(0, n - 1.5) * 0.035, 0, 0.24),
    bend: clamp((n - 1) * 0.062, -0.16, 0.5) + (0.012 + 0.02 * fast) * (wave(t, 463, 0) + 0.6 * wave(t, 739, 1)),
  };
}

export function makeWings({ root, scene, merge, planarTop, mirror, tailUV, mats, finMats }) {
  const uBend = { value: 0 }, uPetal = { value: 0 }, body = [], fins = [], moving = [];
  const bend = (m) => { m.onBeforeCompile = (s) => { s.uniforms.uBend = uBend; s.vertexShader = 'attribute float aX; uniform float uBend;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += uBend*pow(clamp((aX-2.2)/4.55,0.,1.),1.7);'); }; m.customProgramCacheKey = () => 'bend'; };
  for (const k of ['plain', 'pbr']) { bend(mats[k][0]); bend(mats[k][1]); }
  const span = (g, on = true) => { const p = g.attributes.position, a = new Float32Array(p.count); if (on) for (let i = 0; i < p.count; i++) a[i] = Math.abs(p.getX(i)); g.setAttribute('aX', new THREE.BufferAttribute(a, 1)); return g; };
  const finish = (parts, s, fin) => { let g = merge(parts.map((q) => planarTop(q.index ? q.toNonIndexed() : q))); if (s < 0) g = mirror(g); return fin ? tailUV(g) : planarTop(g); };
  const mesh = (g, list, parent) => { const o = new THREE.Mesh(g); o.castShadow = o.receiveShadow = true; parent.add(o); list.push(o); return o; };
  const fixed = (W, cuts, fin) => { for (const s of [-1, 1]) mesh(span(finish(cuts.flatMap((c) => piece(W, ...c)), s, fin), !fin), fin ? fins : body, root); };
  const hinged = (name, W, cut, c, fin) => { for (const s of [-1, 1]) {
    const g = span(finish(piece(W, ...cut), s, fin), W === WING), p = V().fromArray(point(W, cut[0], c)), ax = V().fromArray(point(W, cut[1], c)).sub(p).normalize();
    if (s < 0) { p.x *= -1; ax.x *= -1; if (!fin) ax.negate(); }
    g.translate(-p.x, -p.y, -p.z); const h = new THREE.Group(); h.position.copy(p); root.add(h); mesh(g, fin ? fins : body, h); moving.push({ name, s, h, ax });
  } };
  fixed(WING, [[0, 0.1, 0, 0.735], [0.1, 1, 0.165, 0.735], [0, 0.03, 0.735, 1], [0.975, 1, 0.735, 1]]);
  hinged('lef', WING, [0.105, 0.995, 0, 0.155], 0.155); hinged('flap', WING, [0.035, 0.55, 0.748, 1], 0.75); hinged('ail', WING, [0.565, 0.97, 0.748, 1], 0.75);
  hinged('stab', STAB, [0, 1, 0, 1], 0.55); fixed(FIN, [[0, 1, 0, 0.67], [0, 0.07, 0.67, 1], [0.9, 1, 0.67, 1]], true); hinged('rud', FIN, [0.08, 0.89, 0.683, 1], 0.685, true);

  // lights: red left, green right, white strobes on the fins
  const lamps = [[-6.8, 0.1, 2.0, [6, 0.25, 0.15]], [6.8, 0.1, 2.0, [0.2, 5, 0.9]], [-3.02, 4.0, 6.6, [7, 7, 8]], [3.02, 4.0, 6.6, [7, 7, 8]]].map(([x, y, z, c], i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(i < 2 ? 0.1 : 0.07, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff' })); m.position.set(x, y, z); root.add(m); return { m, y, c, i };
  });

  // vapour that forms over the wing when the jet pulls hard
  const uLoad = { value: 0 }, vapMat = worldMat({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uLoad },
    vertexShader: /* glsl */ `varying vec2 v; varying vec3 vP; void main(){ v=uv*2.-1.; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `varying vec2 v; varying vec3 vP; uniform float uLoad; void main(){
      float n=texture(uNoise,vec3(v.x*.32,v.y*.22+uTime*2.3,uTime*.31)).r*.6+texture(uNoise,vec3(v.x*.8,v.y*.5+uTime*4.1,.4)).g*.4;
      float e=(1.-v.x*v.x)*smoothstep(-1.,-.35,-v.y)*smoothstep(1.,.7,-v.y*-1.+0.)*(1.-smoothstep(.55,1.,abs(v.y)));
      float a=sat(e*1.5-(1.-n)*1.05)*uLoad*.75; if(a<.004) discard; gl_FragColor=vec4(uSunCol*.17*sunVis(vP)+uSkyAmb*.95,a); }` });
  const vap = new THREE.Group(); root.add(vap);
  for (const s of [-1, 1]) for (const [y, k] of [[0.5, 1], [0.85, 0.75]]) { const g = new THREE.PlaneGeometry(4.6 * k, 5.4 * k, 6, 6).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, -0.05 * p.getX(i) ** 2); const m = new THREE.Mesh(g, vapMat); m.position.set(s * 3.3, y, 0.7); m.renderOrder = 5; vap.add(m); }

  // two thin trails from the wingtips
  const N = 40, trailG = new THREE.BufferGeometry(), tp = new Float32Array(N * 4 * 3), ta = new Float32Array(N * 4 * 3), ti = [];
  for (let k = 0; k < 2; k++) for (let i = 0; i < N - 1; i++) { const a = (k * N + i) * 2; ti.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  trailG.setAttribute('position', new THREE.BufferAttribute(tp, 3)); trailG.setAttribute('aA', new THREE.BufferAttribute(ta, 3)); trailG.setIndex(ti);
  const trail = new THREE.Mesh(trailG, worldMat({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec3 aA; varying vec3 v; varying vec3 vP; void main(){ v=aA; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `varying vec3 v; varying vec3 vP; void main(){ float e=1.-v.x*v.x; float a=e*e*v.y*(.55+.9*texture(uNoise,vP*.045).r); if(a<.004) discard; gl_FragColor=vec4(uSunCol*.2*sunVis(vP)+uSkyAmb*1.05,sat(a)); }` }));
  trail.frustumCulled = false; trail.renderOrder = 6; scene.add(trail);
  const q = new THREE.Quaternion(), p = V(), side = V(), f = V(), view = V(), tip = V();

  return {
    uPetal,
    paint(k) { for (const o of body) o.material = mats[k][0]; for (const o of fins) o.material = finMats(k); },
    stage(s) { trail.visible = vap.visible = s >= 3; },
    move(t, cam) {
      const c = controls(t); uBend.value = c.bend; uLoad.value = smooth(3.2, 6.5, c.n);
      for (const { name, s, h, ax } of moving) { // about the span axis: negative lifts the trailing edge
        const a = name === 'ail' ? -s * c.ail + c.flap * 0.4 : name === 'flap' ? c.flap - s * c.ail * 0.35 : name === 'lef' ? -c.lef : name === 'stab' ? -c.stab - s * c.ail * 0.3 : c.rud;
        h.quaternion.setFromAxisAngle(ax, a);
      }
      const beat = (t * 53) / T % 1, on = beat < 0.07 || (beat > 0.16 && beat < 0.23); // double flash
      for (const { m, y, c: col, i } of lamps) { const g = i < 2 ? 0.8 + 0.2 * wave(t, 53, 0) : on ? 1.5 : 0.004; m.material.color.setRGB(col[0] * g, col[1] * g, col[2] * g); if (i < 2) m.position.y = y + c.bend; }
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1), age = u * u * 0.85, e = t - age; jetPose(e, p, q); dir(e, f); const g = load(e), str = (0.14 * smooth(700, 900, speed(e)) + 0.75 * smooth(2.2, 5.5, g)) * (1 - u) ** 1.4 * smooth(0, 0.03, u);
        for (let k = 0; k < 2; k++) {
          tip.set(k ? 6.85 : -6.85, 0.05 + c.bend, 4.1).applyQuaternion(q).add(p); view.subVectors(cam.position, tip); side.crossVectors(f, view).normalize(); const w = 0.05 + age * 0.55, o = (k * N + i) * 2, fade = str * smooth(3, 9, view.length());
          for (const d of [0, 1]) { const r = (o + d) * 3, x = d ? w : -w; tp[r] = tip.x + side.x * x; tp[r + 1] = tip.y + side.y * x; tp[r + 2] = tip.z + side.z * x; ta[r] = d ? 1 : -1; ta[r + 1] = fade; }
        }
      }
      trailG.attributes.position.needsUpdate = trailG.attributes.aA.needsUpdate = true;
    },
    petals(m) { m.onBeforeCompile = (s) => { s.uniforms.uPetal = uPetal; s.vertexShader = 'uniform float uPetal;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec2 c=vec2(sign(position.x)*1.55,-.1); transformed.xy=c+(transformed.xy-c)*(1.+uPetal*smoothstep(6.4,8.,position.z)); }'); }; },
  };
}
