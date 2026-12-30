// Stage 0: the "first answer" look. Boxes, cones and flat colour.
import * as THREE from 'three';
import { rng, lerp } from './noise.js';
import { L, center, halfW } from './flight.js';
import { HILLS, onHill, onPad } from './sites.js';
import { JET } from './script.js';

const F = L / 7200; // longer worlds get proportionally more scenery
const M = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...o });
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };

export function toyJet() {
  const g = new THREE.Group(), W = M('#f6f5f0'), O = M(JET ? JET.toy : '#ee7a1c'), B = M('#5fb0e4'), K = M('#3a4152'), Y = new THREE.MeshBasicMaterial({ color: '#dda22e' });
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.7, 9, 4).rotateY(Math.PI / 4).rotateX(-Math.PI / 2), W); nose.scale.set(1.15, 0.62, 1); nose.position.set(0, 0.3, -3); g.add(nose);
  g.add(box(3.6, 1.5, 6, W, 0, 0.2, 2), box(1.5, 1.1, 2.2, B, 0, 1.35, -2.2));
  for (const s of [-1, 1]) {
    const w = new THREE.Group(); w.add(box(6, 0.45, 2.8, W, s * 3.6, 0, 0), box(1.2, 0.5, 2.85, O, s * 5.3, 0, 0)); w.position.set(0, 0.35, 1.2); w.rotation.y = -s * 0.22; w.rotation.z = -s * 0.03; g.add(w);
    const t = box(5, 0.4, 1.9, W, s * 3.2, -0.75, 5); t.rotation.y = -s * 0.16; g.add(t);
    const f = new THREE.Group(); f.add(box(0.55, 2.6, 1.9, W, 0, 1.2, 0), box(0.62, 1.15, 2, O, 0, 2.7, 0)); f.position.set(s * 1.85, 0.6, 3.8); f.rotation.z = -s * 0.36; f.rotation.x = 0.16; g.add(f);
    const e = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 4, 10).rotateX(Math.PI / 2), K); e.position.set(s * 1.2, -0.55, 5.4); g.add(e);
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.8, 10), Y); d.position.set(s * 1.2, -0.55, 7.42); g.add(d);
  }
  if (JET) { // blue stripes, still in boxes
    g.add(box(0.5, 0.12, 6.05, O, 0, 0.96, 2), box(3.7, 0.5, 0.7, O, 0, 0.75, 4.4));
    for (const s of [-1, 1]) { const a = box(6.02, 0.5, 0.45, O, s * 3.45, 0.35, 0.1); a.rotation.y = -s * 0.22; const b = box(1, 0.45, 1.95, O, s * 5.1, -0.75, 5.32); b.rotation.y = -s * 0.16; g.add(a, b); }
  }
  g.scale.setScalar(1.0);
  return g;
}
export function toyEnemy() {
  const g = new THREE.Group(), R = M('#d8402a'), D = M('#8d2318'), W = new THREE.MeshBasicMaterial({ color: '#ffffff' }), K = new THREE.MeshBasicMaterial({ color: '#15151a' });
  g.add(box(5, 4, 5, R), box(15, 0.9, 3, R, 0, 0.4, 0), box(5, 0.7, 2, D, 0, 1.2, 4), box(0.8, 3, 2, D, 0, 3, 3));
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.CircleGeometry(1.15, 16), W); e.position.set(s * 1.2, 0.3, 2.55); const p = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12), K); p.position.set(s * 0.95, 0.1, 2.6); const b = box(2.4, 0.6, 0.2, K, s * 1.25, 1.35, 2.65); b.rotation.z = s * 0.42; g.add(e, p, b); }
  return g;
}

export function makeToyWorld() {
  const s = new THREE.Scene(), r = rng(21);
  s.add(new THREE.HemisphereLight('#eaf6ff', '#caa77c', 1.75)); const d = new THREE.DirectionalLight('#fff3da', 2.1); d.position.set(-0.55, 0.8, 0.35); s.add(d);
  const grp = new THREE.Group(); s.add(grp);
  const ribbon = (a, b, y, col) => {
    for (const sd of [-1, 1]) {
      const P = [], ix = [], n = Math.round(240 * F);
      for (let i = 0; i <= n; i++) { const z = (i / n) * L, c = center(z), w = halfW(z); P.push(c + sd * (w + a), y, z, c + sd * (w + b), y, z); if (i < n) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals();
      const n3 = g.attributes.normal; for (let i = 0; i < n3.count; i++) n3.setXYZ(i, 0, 1, 0);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); rep(m);
    }
  };
  function rep(m) { for (const k of [0, -1, -2]) { const c = m.clone(); c.position.z += k * L; c.frustumCulled = false; grp.add(c); } }
  ribbon(0, 5000, 1, '#dba45f'); ribbon(0, 26, 2, '#efd09a'); ribbon(24, 210, 3, '#7ea65c');

  const inst = (geo, mat, list) => { // list of [x,y,z, sx,sy,sz, ry, color?]
    const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D();
    list.forEach((l, i) => { o.position.set(l[0], l[1], l[2]); o.scale.set(l[3], l[4], l[5]); o.rotation.y = l[6]; o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (l[7]) m.setColorAt(i, new THREE.Color(l[7])); });
    rep(m);
  };
  const mts = [], caps = [], cols = ['#dd9450', '#d3863f', '#e6a562', '#c97d3d'];
  for (let i = 0; i < 250 * F; i++) {
    const z = r() * L, sd = r() < 0.5 ? -1 : 1, e = 200 + r() * r() * 1500, h = 150 + r() * 190 + e * 0.12, w = h * (0.62 + r() * 0.3), x = center(z) + sd * (halfW(z) + e + w * 0.62), ry = r() * 6;
    const col = cols[(r() * 4) | 0]; if (onHill(x, z, w)) continue;
    mts.push([x, h / 2 - 2, z, w, h, w, ry, col]); caps.push([x, h * 0.853 + 0.5, z, w * 0.315, h * 0.31, w * 0.315, ry]);
  }
  inst(new THREE.ConeGeometry(1, 1, 5), M('#ffffff'), mts);
  { // jagged snow line
    const g = new THREE.ConeGeometry(1, 1, 10, 1, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const k = Math.round((Math.atan2(p.getX(i), p.getZ(i)) / (Math.PI * 2)) * 10); if (k & 1) p.setY(i, -0.12), p.setX(i, p.getX(i) * 0.68), p.setZ(i, p.getZ(i) * 0.68); }
    inst(g, M('#fbfbf8', { side: THREE.DoubleSide }), caps);
  }
  for (const p of HILLS) { const a = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 1.12, p.r * 1.75, p.y - 5, 9), M('#d3863f')), b = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 1.16, p.r * 1.12, 5, 9), M('#7ea65c')); a.position.set(p.x, (p.y - 5) / 2, p.z); b.position.set(p.x, p.y - 2.5, p.z); rep(a); rep(b); }
  const tr = [], lf = [];
  for (let i = 0; i < 1500 * F; i++) { const z = r() * L, sd = r() < 0.5 ? -1 : 1, e = 34 + r() * 120, x = center(z) + sd * (halfW(z) + e), k = 0.85 + r() * 0.6, leaf = [x, 21 * k, z, 9.5 * k, 9 * k, 9.5 * k, r() * 3, r() < 0.5 ? '#4f8f45' : '#5b9d4c']; if (onPad(x, z, 1.05)) continue; tr.push([x, 8 * k, z, k, k, k, 0]); lf.push(leaf); }
  inst(new THREE.CylinderGeometry(1.3, 1.6, 16, 6), M('#8a5a34'), tr); inst(new THREE.IcosahedronGeometry(1, 2), M('#ffffff', { flatShading: false }), lf);
  const cl = [];
  for (let i = 0; i < 90 * F; i++) { const z = r() * L, x = center(z) + (r() - 0.5) * 2600, y = 230 + r() * 170, k = 16 + r() * 20; for (let j = 0; j < 4; j++) cl.push([x + (j - 1.5) * k * 1.05, y + (j % 3 ? k * 0.35 : 0), z + (r() - 0.5) * k, k * (j % 3 ? 1.1 : 0.75), k * (j % 3 ? 1 : 0.7), k, 0]); }
  inst(new THREE.IcosahedronGeometry(1, 2), M('#ffffff', { flatShading: false, emissive: '#5d6a70' }), cl);
  // water + hand-drawn wave marks
  const w = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2f86ab' })); s.add(w);
  { const P = [], t = 0.16, pts = [[-1.5, 0], [-0.75, 0.5], [0, 0.05], [0.75, 0.5], [1.5, 0.1]]; for (let i = 0; i < 4; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; P.push(ax, 0, ay, bx, 0, by, ax, 0, ay + t, bx, 0, by, bx, 0, by + t, ax, 0, ay + t); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const wl = [];
    for (let i = 0; i < 1300 * F; i++) { const z = r() * L; wl.push([center(z) + (r() - 0.5) * 2 * (halfW(z) - 25), 0.6, z, 7 + r() * 5, 1, 7 + r() * 4, (r() - 0.5) * 0.5]); }
    inst(g, new THREE.MeshBasicMaterial({ color: '#7fbdd6', side: THREE.DoubleSide }), wl); }
  const hull = [], sail = []; for (let i = 0; i < 26 * F; i++) { const z = r() * L, x = center(z) + (r() - 0.5) * 1.6 * halfW(z), a = r() * 6; hull.push([x, 2, z, 1, 1, 1, a]); sail.push([x, 12, z, 1, 1, 0.25, a]); }
  inst(new THREE.BoxGeometry(5, 4, 13), M('#a4552c'), hull); inst(new THREE.ConeGeometry(6, 16, 4), M('#fff4d6'), sail);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
    fragmentShader: 'varying vec3 d; void main(){ float h=clamp(normalize(d).y,0.,1.); vec3 c=mix(vec3(.30,.50,.56),vec3(.072,.175,.235),smoothstep(0.,.42,h)); gl_FragColor=vec4(c,1.); }' }));
  sky.frustumCulled = false; s.add(sky);
  s.fog = new THREE.Fog(new THREE.Color(0.30, 0.50, 0.56), 1200, 6000);
  return { scene: s, update(c) { w.position.set(c.position.x, 0, c.position.z); } };
}
