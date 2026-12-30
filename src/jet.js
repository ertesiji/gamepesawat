// The hero jet and the enemy drones, modelled in code.  Forward is -Z.
import * as THREE from 'three';
import { rng, lerp } from './noise.js';
import { JET } from './script.js';
import { makeWings } from './wings.js';

function merge(list) {
  const p = [], n = [], u = [];
  for (let g of list) { g = g.index ? g.toNonIndexed() : g; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); u.push(...g.attributes.uv.array); }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  return o;
}
function planarTop(g) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 16 + 0.5; uv[i * 2 + 1] = 1 - (p.getZ(i) + 11) / 20; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
// sections: [z, y, halfW, halfH, squareness]
function loft(sec, x0 = 0, seg = 28, sub = 5) {
  const P = [], ix = [], rows = [];
  for (let i = 0; i < sec.length - 1; i++) for (let k = 0; k < sub; k++) {
    const t = k / sub, a = sec[Math.max(0, i - 1)], b = sec[i], c = sec[i + 1], d = sec[Math.min(sec.length - 1, i + 2)];
    rows.push(b.map((_, j) => b[j] + 0.5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + t * (3 * (b[j] - c[j]) + d[j] - a[j])))));
  }
  rows.push(sec[sec.length - 1]);
  for (const [z, y, w, h, e] of rows) for (let s = 0; s < seg; s++) {
    const a = (s / seg) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), pw = 2 / e;
    P.push(x0 + Math.sign(c) * Math.abs(c) ** pw * Math.max(w, 0.01), y + Math.sign(q) * Math.abs(q) ** pw * Math.max(h, 0.01), z);
  }
  for (let r = 0; r < rows.length - 1; r++) for (let s = 0; s < seg; s++) { const a = r * seg + s, b = r * seg + ((s + 1) % seg), c = a + seg, d = b + seg; ix.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals();
  return planarTop(g);
}
// Flying surface between a root and a tip chord. r/t = {le, te} in z; from/to = span end points [x,y]
function surface(r, t, from, to, thick, seg = 10) {
  const P = [], ix = [], ch = 12, dx = to[0] - from[0], dy = to[1] - from[1], len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len;
  for (let i = 0; i <= seg; i++) {
    const s = i / seg, le = lerp(r.le, t.le, s), te = lerp(r.te, t.te, s), cx = lerp(from[0], to[0], s), cy = lerp(from[1], to[1], s), th = thick * lerp(1, 0.35, s);
    for (const sg of [1, -1]) for (let j = 0; j <= ch; j++) { const c = (j / ch) ** 1.4, y = th * 2.6 * Math.sqrt(c) * (1 - c) * sg; P.push(cx + nx * y, cy + ny * y, lerp(le, te, c)); }
  }
  const row = (ch + 1) * 2;
  for (let i = 0; i < seg; i++) for (let j = 0; j < ch; j++) { const a = i * row + j, b = a + row; ix.push(a, a + 1, b, a + 1, b + 1, b); const c = a + ch + 1, d = c + row; ix.push(c, d, c + 1, c + 1, d, d + 1); }
  const e = seg * row; for (let j = 0; j < ch; j++) ix.push(e + j, e + j + 1, e + ch + 1 + j, e + j + 1, e + ch + 2 + j, e + ch + 1 + j);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals();
  return planarTop(g);
}
const mirror = (g) => {
  const m = g.index ? g.clone().toNonIndexed() : g.clone(); m.scale(-1, 1, 1);
  for (const k of ['position', 'normal', 'uv']) { const a = m.attributes[k], s = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < s; c++) { const x = a.array[(i + 1) * s + c]; a.array[(i + 1) * s + c] = a.array[(i + 2) * s + c]; a.array[(i + 2) * s + c] = x; } }
  return m;
};
const both = (g) => [g, planarTop(mirror(g))];

// ---- livery: returns {map, bump, rough}; plain=true is the untextured "stage 1" paint
function livery(plain, side) {
  const W = side ? 1024 : 2048, Hh = side ? 768 : 2560, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = Hh; return c.getContext('2d'); };
  const c = mk(), b = mk(), r = mk(), R = rng(side ? 9 : 4);
  const X = side ? (z) => ((z - 1.5) / 6.4) * W : (x) => (x / 16 + 0.5) * W, Y = side ? (y) => (1 - y / 4.8) * Hh : (z) => ((z + 11) / 20) * Hh, u = side ? W / 6.4 : W / 16;
  c.fillStyle = plain ? '#dcdedf' : '#c9c7c0'; c.fillRect(0, 0, W, Hh);
  b.fillStyle = '#808080'; b.fillRect(0, 0, W, Hh); r.fillStyle = '#7a7a7a'; r.fillRect(0, 0, W, Hh);
  const orange = JET ? (plain ? JET.plain : JET.blue) : plain ? '#f0672a' : '#d9561f';
  const poly = (ctx, col, pts) => { ctx.fillStyle = col; ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); ctx.fill(); };
  if (!plain) { // mottled panels
    for (let i = 0; i < 420; i++) { const w = (0.4 + R() * 1.5) * u, h = (0.4 + R() * 1.4) * u; c.fillStyle = `rgba(${R() < 0.5 ? '150,150,146' : '232,230,222'},${0.08 + R() * 0.2})`; c.fillRect(R() * W, R() * Hh, w, h); }
  }
  if (side) poly(c, orange, [[1, 3.05], [8.5, 3.05], [8.5, 3.95], [1, 3.95]]);
  else for (const s of [-1, 1]) {
    poly(c, orange, [[s * 5.35, -4], [s * 6.05, -4], [s * 6.05, 9], [s * 5.35, 9]]);
    poly(c, orange, [[s * 4.25, 4.2], [s * 5.2, 4.2], [s * 5.2, 9], [s * 4.25, 9]].map(([x, z]) => [x, z + 1.6]));
  }
  if (JET) { // accent stripes
    const bar = (x0, y0, x1, y1, w, col = orange) => { c.strokeStyle = col; c.lineWidth = w * u; c.beginPath(); c.moveTo(X(x0), Y(y0)); c.lineTo(X(x1), Y(y1)); c.stroke(); };
    if (side) { bar(1, 2.86, 8.5, 2.86, 0.09); bar(1, 2.7, 8.5, 2.7, 0.045); bar(1, 3.5, 8.5, 3.5, 0.1, '#f2f1ec'); bar(2.3, 0.55, 8, 0.95, 0.2); bar(2.3, 0.28, 8, 0.68, 0.06); }
    else for (const s of [-1, 1]) {
      bar(s * 5.18, -4, s * 5.18, 9, 0.11); bar(s * 5.02, -4, s * 5.02, 9, 0.05); bar(s * 5.7, -4, s * 5.7, 9, 0.12, '#f2f1ec'); // wingtip band
      bar(s * 2.1, -1.72, s * 6.8, 2.26, 0.24); bar(s * 2.1, -1.4, s * 6.8, 2.5, 0.06); // leading edge
      bar(s * 0.5, -5.25, s * 2.35, -1.45, 0.2); // along the wing root
      bar(s * 0.34, -8.6, s * 0.34, 7.6, 0.15); bar(s * 0.55, -7, s * 0.55, 7.6, 0.05); // spine
      bar(s * 4.05, 4, s * 4.05, 9, 0.09); bar(s * 2.0, 4.28, s * 5.3, 7.3, 0.16); // tailplane
      for (let k = 0; k < 3; k++) { bar(s * 1.05, 0.55 + k * 0.42, s * 1.55, 0.2 + k * 0.42, 0.13); bar(s * 2.05, 0.55 + k * 0.42, s * 1.55, 0.2 + k * 0.42, 0.13); } // chevrons over the engines
      bar(-0.9, -9.35, 0.9, -9.35, 0.3); bar(-0.9, -9.0, 0.9, -9.0, 0.08); // nose ring
    }
  }
  if (!plain) {
    const line = (x0, y0, x1, y1, w = 0.03, a = 0.75) => { for (const [ctx, col] of [[c, `rgba(38,36,34,${a})`], [b, 'rgba(10,10,10,.95)']]) { ctx.strokeStyle = col; ctx.lineWidth = w * u; ctx.beginPath(); ctx.moveTo(X(x0), Y(y0)); ctx.lineTo(X(x1), Y(y1)); ctx.stroke(); } };
    const hatch = (x, y, w, h) => { line(x, y, x + w, y); line(x + w, y, x + w, y + h); line(x + w, y + h, x, y + h); line(x, y + h, x, y); };
    const text = (s, x, y, size, rot = 0, col = 'rgba(38,38,40,.88)') => { c.save(); c.translate(X(x), Y(y)); c.rotate(rot); c.fillStyle = col; c.font = `700 ${size * u}px "Space Grotesk Variable", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 0, 0); c.restore(); };
    if (side) {
      for (const y of [0.7, 1.5, 2.3, 3.05, 3.95]) line(1, y, 8, y); for (let i = 0; i < 9; i++) line(2 + i * 0.75, 0, 3.4 + i * 0.75, 4.8, 0.022, 0.5);
      line(5.3, 0.3, 6.5, 3.9, 0.06); for (let i = 0; i < 12; i++) hatch(2 + R() * 5, 0.3 + R() * 3, 0.2 + R() * 0.4, 0.16 + R() * 0.3);
      JET ? text(JET.name, 4.72, 1.86, 0.86, 0, JET.blue) : text('07', 4.75, 1.85, 1.15);
    } else {
      for (const s of [-1, 1]) {
        for (const x of [2.3, 3.1, 3.9, 4.7, 5.35, 6.05]) line(s * x, -4, s * x, 9);
        for (let i = 0; i < 7; i++) line(s * 1.9, -1.4 + i * 0.85, s * 6.8, 1.5 + i * 0.5, 0.024, 0.6);
        line(s * 2.2, 3.05, s * 6.6, 3.3, 0.065, 0.9); line(s * 4.3, 2.4, s * 4.3, 4.2, 0.06);
        for (const z of [-3.4, -2.2, -1, 0.2, 1.4, 2.6, 3.8, 5, 6]) line(s * 0.55, z, s * 2.35, z, 0.028, 0.7);
        for (const x of [0.55, 1.05, 2.0]) line(s * x, -5, s * x, 7.4, 0.026, 0.7);
        for (let i = 0; i < 70; i++) hatch(s * (0.5 + R() * 5.4), -4 + R() * 11, 0.14 + R() * 0.55, 0.14 + R() * 0.5);
        for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(28,28,30,.85)'; c.fillRect(X(s * 1.55 - 0.3), Y(-0.6 + k * 0.16), 0.6 * u, 0.07 * u); c.fillRect(X(s * 1.5 - 0.22), Y(3.1 + k * 0.15), 0.44 * u, 0.06 * u); }
        JET ? text(JET.name, s * 3.68, 1.42, 1.08, s * 0.1, JET.blue) : text('07', s * 4.15, 1.5, 1.45, s * 0.12); text('▲', s * 2.7, 0.4, 0.26, 0, 'rgba(190,40,24,.9)'); text('NO STEP', s * 3.4, 2.75, 0.17);
      }
      for (let z = -9; z < 7; z += 0.85) line(-0.95, z, 0.95, z, 0.026, 0.6);
      poly(c, 'rgba(46,46,48,.95)', [[-0.36, -8.7], [0.36, -8.7], [0.6, -7.1], [-0.6, -7.1]]); // anti-glare panel
      poly(c, 'rgba(62,60,58,.9)', [[-0.3, -11], [0.3, -11], [0.42, -9.7], [-0.42, -9.7]]);
    }
    for (let i = 0; i < 1500; i++) { // chips + scratches
      const x = R() * W, y = R() * Hh, l = (0.05 + R() * 0.5) * u; const dark = R() < 0.6;
      c.strokeStyle = dark ? `rgba(60,56,50,${0.2 + R() * 0.4})` : `rgba(248,246,240,${0.3 + R() * 0.4})`; c.lineWidth = 0.6 + R() * 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (R() - 0.5) * l * 0.5, y + l); c.stroke();
      r.fillStyle = `rgba(${dark ? 220 : 60},${dark ? 220 : 60},${dark ? 220 : 60},.25)`; r.fillRect(x - l * 0.1, y, l * 0.4, l);
    }
    for (let i = 0; i < 240; i++) { // streaks blown aft
      const x = R() * W, y = R() * Hh, l = (0.6 + R() * 2) * u, w = (0.03 + R() * 0.12) * u; const g = side ? c.createLinearGradient(x, 0, x + l, 0) : c.createLinearGradient(0, y, 0, y + l);
      g.addColorStop(0, `rgba(52,44,36,${0.15 + R() * 0.3})`); g.addColorStop(1, 'rgba(52,44,36,0)'); c.fillStyle = g; side ? c.fillRect(x, y, l, w) : c.fillRect(x, y, w, l);
    }
    if (!side) for (const s of [-1, 1]) { const g = c.createLinearGradient(0, Y(4.6), 0, Y(6.8)); g.addColorStop(0, 'rgba(40,30,30,0)'); g.addColorStop(0.7, 'rgba(66,46,52,.7)'); g.addColorStop(1, 'rgba(30,26,34,.95)'); c.fillStyle = g; c.fillRect(X(s * 1.55 - 0.95), Y(4.6), 1.9 * u, 2.4 * u); }
  }
  const tx = (ctx, srgb) => { const t = new THREE.CanvasTexture(ctx.canvas); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
  return { map: tx(c, true), bump: tx(b), rough: tx(r) };
}

export function makeJet(scene) {
  const root = new THREE.Group();
  const body = [
    loft([[-10.6, -0.12, 0.02, 0.02, 2], [-9.9, -0.08, 0.2, 0.18, 2], [-8.7, 0, 0.45, 0.42, 2], [-7.2, 0.08, 0.68, 0.62, 2.1], [-5.6, 0.12, 0.8, 0.76, 2.2], [-3.8, 0.14, 0.9, 0.8, 2.4], [-1.5, 0.16, 0.95, 0.72, 2.5], [1, 0.16, 0.85, 0.6, 2.5], [3.5, 0.14, 0.62, 0.48, 2.3], [5.8, 0.08, 0.42, 0.3, 2.2], [7.5, 0.02, 0.26, 0.12, 2.4]]),
    loft([[-3.4, 0.05, 0.9, 0.12, 3], [-2.4, 0.08, 2.1, 0.3, 4], [0, 0.1, 2.35, 0.4, 4], [3, 0.08, 2.3, 0.38, 4], [5.4, 0.02, 2.2, 0.26, 4], [6.5, -0.05, 1.9, 0.1, 4]]),
    ...both(loft([[-3.9, -0.32, 0.6, 0.72, 7], [-3.3, -0.32, 0.68, 0.78, 6], [-1, -0.28, 0.78, 0.84, 5], [2, -0.2, 0.86, 0.86, 3.4], [4.4, -0.12, 0.88, 0.86, 2.5], [6.2, -0.1, 0.8, 0.8, 2]], 1.55)),
    ...both(surface({ le: -5.4, te: 2.8 }, { le: -1.7, te: 3.3 }, [0.55, 0.2], [2.35, 0.1], 0.16)),  // leading-edge extension
    ...(JET ? [] : both(surface({ le: -1.8, te: 3.6 }, { le: 2.05, te: 3.95 }, [2.2, 0.1], [6.75, 0.02], 0.15))), // wing
    ...(JET ? [] : both(surface({ le: 4.3, te: 7.5 }, { le: 7.1, te: 8.35 }, [2.2, -0.12], [5.2, -0.3], 0.09))),  // tailplane
    ...both(loft([[1.6, 0.02, 0.05, 0.05, 2], [2.0, 0.02, 0.1, 0.1, 2], [4.4, 0.02, 0.08, 0.08, 2]], 6.78, 10, 3)),
    ...[-1, 1].flatMap((s) => [3.3, 4.7].map((x) => loft([[-0.6, -0.62, 0.02, 0.02, 2], [-0.2, -0.62, 0.12, 0.12, 2], [2.6, -0.62, 0.12, 0.12, 2], [2.9, -0.62, 0.05, 0.05, 2]], s * x, 10, 3))),
    ...[-1, 1].flatMap((s) => [3.3, 4.7].map((x) => planarTop(new THREE.BoxGeometry(0.09, 0.55, 1.5).translate(s * x, -0.32, 1.7)))),
    ...both(loft([[1.8, 0.42, 0.03, 0.05, 2], [2.6, 0.5, 0.14, 0.2, 2], [5.6, 0.42, 0.13, 0.16, 2], [7.3, 0.2, 0.04, 0.05, 2]], 2.15, 12, 3)), // tail roots
  ];
  const tail = surface({ le: 2.7, te: 6.1 }, { le: 5.3, te: 6.9 }, [2.12, 0.35], [3.0, 3.95], 0.1);
  const tailUV = (tails) => { const p = tails.attributes.position, uv = tails.attributes.uv; const n = tails.attributes.normal; for (let i = 0; i < p.count; i++) { const k = i - (i % 3), u = (p.getZ(i) - 1.5) / 6.4, flip = n.getX(k) + n.getX(k + 1) + n.getX(k + 2) > 0; uv.setXY(i, flip ? 1.016 - u : u, p.getY(i) / 4.8); } return tails; };
  const tails = tailUV(merge(both(tail)));

  const mats = {};
  for (const k of ['plain', 'pbr']) {
    const a = livery(k === 'plain', false), b = livery(k === 'plain', true);
    const mk = (l) => new THREE.MeshStandardMaterial(k === 'plain' ? { map: l.map, roughness: 0.75, metalness: 0, envMapIntensity: 0.5 } : { map: l.map, bumpMap: l.bump, bumpScale: 2.2, roughnessMap: l.rough, roughness: 0.95, metalness: 0.25, envMapIntensity: 0.9 });
    mats[k] = [mk(a), mk(b)];
  }
  const add = (g, m, sh = true) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = sh; root.add(o); return o; };
  const bodyG = merge(body);
  let wings = null;
  if (JET) { // the wing stores and tip rails bend with the wing
    const p = bodyG.attributes.position, a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) a[i] = Math.abs(p.getX(i)) > 3.05 ? Math.abs(p.getX(i)) : 0; bodyG.setAttribute('aX', new THREE.BufferAttribute(a, 1));
    wings = makeWings({ root, scene, merge, planarTop, mirror, tailUV, mats, finMats: (k) => mats[k][1] });
  }
  const mBody = add(bodyG, mats.pbr[0]), mTail = add(tails, mats.pbr[1]); if (JET) mTail.visible = false;

  const glass = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.6 });
  add(loft([[-7.9, 0.52, 0.02, 0.02, 2], [-7.3, 0.6, 0.3, 0.26, 2], [-6.3, 0.72, 0.44, 0.52, 2], [-5.2, 0.78, 0.46, 0.55, 2], [-4.2, 0.74, 0.38, 0.38, 2], [-3.0, 0.7, 0.12, 0.12, 2]], 0, 24), glass);
  const frame = new THREE.MeshStandardMaterial({ color: 0x55544f, roughness: 0.6, metalness: 0.4 });
  for (const [z, r, y] of [[-6.45, 0.5, 0.71], [-5.05, 0.53, 0.79]]) { const t = new THREE.TorusGeometry(r, 0.035, 6, 24, Math.PI); t.scale(0.93, 1.07, 1); t.translate(0, y - 0.02, z); add(t, frame); }

  // nozzles: overlapping petals with heat-tinted metal
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.85, side: THREE.DoubleSide, envMapIntensity: 1.3 }); wings?.petals(metal);
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uHeat: { value: 1 } }, vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 v; uniform float uHeat; void main(){ float r=length(v); float ring=.6+.4*sin(r*24.); vec3 c=mix(vec3(1.,.5,.2),vec3(.9,.16,.03),smoothstep(0.,1.,r)); gl_FragColor=vec4(c*(.35+ring*.75)*uHeat*(1.15-r*.55),1.); }',
  });
  for (const s of [-1, 1]) {
    const N = 22, rows = [[6.05, 0.83, 0.02, 0.06, 0.05], [6.5, 0.84, 0.3, 0.2, 0.17], [7.1, 0.78, 0.36, 0.2, 0.22], [7.7, 0.68, 0.2, 0.17, 0.3], [8.0, 0.62, 0.1, 0.09, 0.12]], P = [], C = [], ix = [];
    for (let i = 0; i < N; i++) for (const [z, rad, cr, cg, cb] of rows) for (const e of [0.04, 0.5, 0.96]) { const a = ((i + e) / N) * Math.PI * 2, q = rad + (e === 0.5 ? 0.03 : -0.02), k = e === 0.5 ? 1.5 : 0.5; P.push(Math.cos(a) * q, Math.sin(a) * q, z); C.push(cr * k, cg * k, cb * k); }
    for (let i = 0; i < N; i++) for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < 2; k++) { const a = (i * rows.length + j) * 3 + k; ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(ix); g.computeVertexNormals(); g.translate(s * 1.55, -0.1, 0); add(g, metal);
    const d = new THREE.CircleGeometry(0.72, 32); d.translate(s * 1.55, -0.1, 7.0); add(d, glowMat, false);
    const inn = new THREE.CylinderGeometry(0.6, 0.72, 1, 24, 1, true); inn.rotateX(Math.PI / 2); inn.translate(s * 1.55, -0.1, 7.48);
    add(inn, new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: 0.8, metalness: 0.4, side: THREE.BackSide, emissive: 0xff4a12, emissiveIntensity: 0.22 }), false);
    const hole = new THREE.PlaneGeometry(1.15, 1.35); hole.rotateY(Math.PI); hole.translate(s * 1.55, -0.32, -3.92); add(hole, new THREE.MeshBasicMaterial({ color: 0x050505 }), false);
  }

  // afterburner plumes
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uPow: { value: 1 } },
    vertexShader: /* glsl */ `uniform float uT,uPow; varying float vL; varying float vF; varying vec3 vO; varying vec3 vVn,vVp;
      void main(){ vec3 p=position; vL=p.z; float w=sin(p.z*9.-uT*70.)*.05+sin(uT*113.+p.z*4.)*.04; p.xy*=1.+w*p.z*2.; p.z*=(4.2+3.6*uPow)*(1.+.06*sin(uT*90.)); vO=p;
      vec4 v=modelViewMatrix*vec4(p,1.); vVp=v.xyz; vVn=normalMatrix*normal; gl_Position=projectionMatrix*v; }`,
    fragmentShader: /* glsl */ `uniform float uT,uPow; varying float vL; varying vec3 vVn,vVp;
      void main(){ float f=abs(dot(normalize(vVn),normalize(vVp))); f=pow(f,1.25);
        float d=.75+.5*pow(.5+.5*sin(vL*30.-.6),3.)*(1.-vL);
        float a=f*pow(1.-vL,1.35)*smoothstep(0.,.03,vL+.02)*d;
        vec3 c=mix(vec3(1.,.80,.52)*2.7,vec3(1.,.27,.05)*1.9,smoothstep(.0,.6,vL)); gl_FragColor=vec4(c*a*uPow,1.); }`,
  });
  const flames = new THREE.Group();
  for (const s of [-1, 1]) for (const [r, k] of [[0.62, 1], [0.38, 0.72]]) {
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(r * (1 + 0.25 * Math.sin(t * 5)) * (1 - t) ** 0.7 + 0.005, t)); }
    const g = new THREE.LatheGeometry(pts, 20); g.rotateX(Math.PI / 2); g.scale(1, 1, k); const m = new THREE.Mesh(g, flameMat); m.position.set(s * 1.55, -0.1, 7.6); flames.add(m);
  }
  root.add(flames);
  return {
    root, move: (t, cam) => wings?.move(t, cam),
    setStage(stage, t, burn) {
      const k = stage >= 2 ? 'pbr' : 'plain'; mBody.material = mats[k][0]; mTail.material = mats[k][1]; if (wings) { wings.paint(k); wings.stage(stage); wings.uPetal.value = -0.13 + 0.3 * (stage >= 5 ? burn : 0.12) + 0.012 * Math.sin(t * 23); }
      flames.visible = stage >= 5 && burn > 0.02; flameMat.uniforms.uT.value = t; flameMat.uniforms.uPow.value = burn;
      glowMat.uniforms.uHeat.value = stage >= 5 ? 1.4 + burn * 2.6 : stage >= 3 ? 1.3 : 0.9;
    },
  };
}

export function makeDrone() { // dark flying wing with twin red exhausts
  const g = new THREE.Group();
  const half = [[0, -5.2], [1.1, -3.6], [8.6, 2.6], [8.9, 3.6], [5.4, 2.7], [3.2, 4.0], [1.5, 2.9], [0, 4.2]], P = [], Yt = (x) => 0.75 * Math.exp(-x * 0.55) + 0.05 + Math.max(0, x - 3) * 0.12;
  for (const s of [-1, 1]) for (let i = 0; i < half.length - 1; i++) {
    const [ax, az] = half[i], [bx, bz] = half[i + 1], ya = Math.max(0, ax - 3) * 0.12, yb = Math.max(0, bx - 3) * 0.12;
    const tri = (y) => { const t = [[s * ax, ya, az], [s * bx, yb, bz], [0, y, 0]]; if ((s > 0) !== y > 0) t.reverse(); P.push(...t.flat()); }; tri(1.0); tri(-0.45);
  }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.computeVertexNormals();
  g.add(new THREE.Mesh(b, new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide })));
  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.5, 0.25) });
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), red); m.position.set(s * 1.5, 0.15, 3.2); g.add(m); }
  g.scale.setScalar(1.35);
  return g;
}
