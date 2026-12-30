// Battle tanks in every look: toy boxes, plain model, camouflaged and weathered. Modelled in code, front is -Z, metres.
import * as THREE from 'three';
import { clamp, smooth } from './noise.js';
import { T, L } from './flight.js';
import { TANKS, tankIndex } from './sites.js';
import { ENEMIES } from './script.js';
import { worldMat } from './shared.js';

const SIZE = 3.6, V = () => new THREE.Vector3();
// where a tank stands at time t; the ones under attack are still driving until they are hit
export function tankAt(k, t, out) {
  const q = TANKS[k], d = q.drive * clamp(t - q.stop, -9, 0);
  return out.set(q.x - Math.sin(q.yaw) * d, q.y, q.z - Math.cos(q.yaw) * d);
}
for (const q of TANKS) q.stop = Infinity;
for (const e of ENEMIES) if (e.tank) { e.k = tankIndex(e.tank); TANKS[e.k].stop = e.kill; }

function build() {
  const P = [], M = [];
  const tri = (a, b, c, m) => { P.push(...a, ...b, ...c); M.push(m, m, m); };
  const face = (pts, m) => { for (let i = 1; i < pts.length - 1; i++) tri(pts[0], pts[i], pts[i + 1], m); };
  // solid between two outlines with the same number of points; `A` is the one the outside normal points away from
  const skin = (A, B, m) => { face([...A].reverse(), m); face(B, m); A.forEach((a, i) => { const j = (i + 1) % A.length; tri(a, A[j], B[j], m); tri(a, B[j], B[i], m); }); };
  const prism = (zy, x0, x1, m) => skin(zy.map(([z, y]) => [x0, y, z]), zy.map(([z, y]) => [x1, y, z]), m); // zy counter-clockwise seen from +X
  const slab = (lo, hi, y0, y1, m) => skin(lo.map(([x, z]) => [x, y0, z]), hi.map(([x, z]) => [x, y1, z]), m); // outlines counter-clockwise seen from above
  const box = (w, h, d, x, y, z, m) => prism([[z + d / 2, y - h / 2], [z - d / 2, y - h / 2], [z - d / 2, y + h / 2], [z + d / 2, y + h / 2]], x - w / 2, x + w / 2, m);
  const geo = (g, m) => { g = g.toNonIndexed(); const a = g.attributes.position.array; for (let i = 0; i < a.length; i++) P.push(a[i]); for (let i = 0; i < a.length / 3; i++) M.push(m); };
  const done = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.splice(0), 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(M.splice(0), 1)); g.computeVertexNormals(); return g; };
  const cyl = (r0, r1, len, seg = 14) => new THREE.CylinderGeometry(r0, r1, len, seg);

  // hull
  prism([[3.35, 0.62], [-3.0, 0.62], [-3.65, 1.0], [-2.1, 1.46], [3.3, 1.5], [3.5, 1.15]], -1.12, 1.12, 0);
  prism([[3.35, 1.12], [-3.2, 1.12], [-3.3, 1.2], [-2.1, 1.46], [3.3, 1.5]], -1.82, 1.82, 0);
  for (const s of [-1, 1]) {
    const loop = []; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI; loop.push([2.95 + Math.cos(a) * 0.5, 0.56 + Math.sin(a) * 0.5]); } for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 + (i / 8) * Math.PI; loop.push([-2.95 + Math.cos(a) * 0.5, 0.6 + Math.sin(a) * 0.5]); }
    prism(loop.reverse(), s * 1.46 - 0.3, s * 1.46 + 0.3, 1);
    for (let i = 0; i < 7; i++) geo(cyl(0.36, 0.36, 0.1).rotateZ(Math.PI / 2).translate(s * 1.79, 0.4, -2.45 + i * 0.82), 2);
    for (let i = 0; i < 5; i++) box(0.07, 0.52, 1.22, s * 1.86, 0.95, -2.5 + i * 1.27, 0); // skirts
    box(0.42, 0.2, 0.2, s * 1.35, 1.36, -3.0, 3); // lamps
    box(0.5, 0.26, 1.5, s * 1.45, 1.62, 1.9, 0);
  }
  for (let i = 0; i < 5; i++) box(1.7, 0.05, 0.12, 0, 1.53, 1.9 + i * 0.27, 2);
  box(1.0, 0.09, 0.7, 0, 1.45, -1.9, 0);
  const hull = done();

  // turret, pivot at its ring
  const lo = [[-0.55, -1.75], [-1.45, -0.85], [-1.5, 0.9], [-1.1, 1.75], [1.1, 1.75], [1.5, 0.9], [1.45, -0.85], [0.55, -1.75]];
  slab(lo, lo.map(([x, z]) => [x * 0.78, z * 0.78 + 0.12]), 0, 0.72, 0);
  geo(cyl(0.36, 0.4, 0.2).translate(0.5, 0.8, 0.25), 0); geo(cyl(0.3, 0.32, 0.12).translate(-0.5, 0.78, 0.2), 0);
  box(0.13, 0.13, 1.15, 0.5, 1.05, -0.35, 2); box(0.34, 0.3, 0.34, -0.62, 0.86, -0.5, 2);
  box(2.1, 0.42, 0.55, 0, 0.36, 1.9, 2); for (const s of [-1, 1]) { geo(cyl(0.012, 0.02, 2.4, 5).translate(s * 0.85, 1.85, 1.1), 2); for (let i = 0; i < 3; i++) geo(cyl(0.07, 0.07, 0.34, 7).rotateX(-0.7).translate(s * (1.12 + i * 0.13), 0.55, -0.72 + i * 0.16), 2); }
  const turret = done();

  box(0.72, 0.5, 0.55, 0, 0, -0.1, 0); geo(cyl(0.12, 0.15, 3.9).rotateX(Math.PI / 2).translate(0, 0, -2.2), 0); geo(cyl(0.19, 0.19, 0.6).rotateX(Math.PI / 2).translate(0, 0, -2.5), 2); geo(cyl(0.18, 0.18, 0.42).rotateX(Math.PI / 2).translate(0, 0, -4.1), 2);
  return { hull, turret, gun: done() };
}

function toyTank() { // same angry little face as the toy planes
  const g = new THREE.Group(), top = new THREE.Group(), L_ = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true }), B = (c) => new THREE.MeshBasicMaterial({ color: c });
  const box = (p, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); p.add(o); return o; };
  const R = L_('#d8402a'), D = L_('#8d2318'), K = L_('#3a4152'), W = B('#ffffff'), I = B('#15151a');
  box(g, 6.4, 2.6, 11, R, 0, 3.4, 0); for (const s of [-1, 1]) { box(g, 2.2, 3.2, 12.4, K, s * 3.7, 1.7, 0); for (let i = -1; i < 2; i++) box(g, 0.3, 1.5, 1.5, L_('#8b93a3'), s * 4.85, 1.7, i * 3.6); }
  box(top, 5.2, 2.6, 5.6, R, 0, 1.3, 0.4); box(top, 2.2, 0.7, 2.2, D, 0, 2.9, 1);
  const gun = new THREE.Group(); box(gun, 1, 1, 7.4, K, 0, 0, -5.4); box(gun, 1.5, 1.5, 1.3, D, 0, 0, -9); gun.position.set(0, 1.2, 0); top.add(gun);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.CircleGeometry(0.95, 16).rotateY(Math.PI), W); e.position.set(s * 1.65, 1.5, -2.45); const p = new THREE.Mesh(new THREE.CircleGeometry(0.42, 12).rotateY(Math.PI), I); p.position.set(s * 1.45, 1.35, -2.5); const b = box(top, 1.9, 0.45, 0.2, I, s * 1.65, 2.4, -2.55); b.rotation.z = s * 0.42; top.add(e, p); }
  top.position.y = 4.7; g.add(top); g.scale.setScalar(SIZE / 2); return { g, top, gun };
}

export function makeTanks(parent, toyParent) {
  if (!TANKS.length) return { update() {} };
  const geo = build();
  const V_ = /* glsl */ `attribute float aM; varying vec3 vP,vN,vO; varying float vM; void main(){ vO=position; vM=aM; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
  const F_ = /* glsl */ `varying vec3 vP,vN,vO; varying float vM; uniform float uAge,uSeed;
    void main(){ vec3 n=normalize(vN), a; float m=floor(vM+.5), gl=0.; vec3 V=normalize(uCam-vP);
      vec3 paint=vec3(.36,.29,.15), dark=vec3(.045,.045,.05), metal=vec3(.12,.12,.12);
      if(uPBR>.5){
        vec3 q=vec3(vO.x,vO.y*.6,vO.z)*.085+uSeed;
        float k=texture(uNoise,q).r, k2=texture(uNoise,q*1.9+.4).r; vec4 g=texture(uRock,vO.zx*.21+vO.y*.17), g2=texture(uRock,vO.zy*.09+uSeed);
        paint=mix(vec3(.46,.35,.18),vec3(.13,.145,.065),smoothstep(.50,.53,k)); paint=mix(paint,vec3(.11,.07,.045),smoothstep(.55,.58,k2));
        paint*=.62+.7*g.b; paint=mix(paint,vec3(.27,.20,.125)*(.6+.7*g2.b),(1.-smoothstep(.5,1.5,vO.y))*.75); // dust thrown up by the tracks
        dark=mix(vec3(.022),vec3(.16,.12,.08),smoothstep(.45,.75,g.b)*.7)*(step(.5,fract(vO.z*5.))*.55+.45); metal=vec3(.10,.095,.09)*(.5+g.b); gl=.35*g.a;
        n=normalize(n+(g.xyz-.5)*.22);
      }
      a=m<.5?paint:m<1.5?dark:m<2.5?metal:vec3(.8,.75,.6);
      float hit=step(0.,uAge); a=mix(a,vec3(.016,.014,.013),hit*.94);
      float ao=.45+.55*smoothstep(.1,1.3,vO.y+step(1.5,abs(vO.x))*.4); if(vM<.5) ao=max(ao,.7);
      float vis=sunVis(vP+vec3(0.,6.,0.)); vec3 c=light(vP,n,a,vis)*ao;
      c+=uSunCol*vis*gl*.35*pow(max(dot(n,normalize(V+uSunDir)),0.),38.)*(1.-hit);
      c+=a*uSunCol*vis*.10*uAtmo;
      if(m>2.5) c+=vec3(9.,7.4,4.6)*(1.-hit)*uAtmo;
      if(hit>.5){ float e=texture(uNoise,vO*.35+vec3(0.,-uTime*.12,0.)).r; c+=vec3(3.4,.75,.09)*smoothstep(.5,.68,e)*(.25+1.6*exp(-uAge*.9)); }
      gl_FragColor=vec4(aerial(c,vP),1.); }`;
  const blobMat = worldMat({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: `varying vec2 v; varying vec3 vP; void main(){ v=uv*2.-1.; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec2 v; varying vec3 vP; void main(){ float r=length(v); float a=(1.-smoothstep(.35,1.,r))*.72*exp(-length(vP-uCam)*.0004); gl_FragColor=vec4(0.,0.,0.,a); }` });
  const blobG = new THREE.PlaneGeometry(6.4, 10.4).rotateX(-Math.PI / 2);
  const list = TANKS.map((q, k) => {
    const mat = worldMat({ vertexShader: V_, fragmentShader: F_, side: THREE.DoubleSide, uniforms: { uAge: { value: -1 }, uSeed: { value: k * 0.37 } } });
    const g = new THREE.Group(), top = new THREE.Group(), hull = new THREE.Mesh(geo.hull, mat), tur = new THREE.Mesh(geo.turret, mat), gun = new THREE.Mesh(geo.gun, mat), blob = new THREE.Mesh(blobG, blobMat);
    gun.position.set(0, 0.34, -1.45); top.add(tur, gun); blob.position.y = 0.12; blob.renderOrder = 1; g.add(hull, top, blob); g.scale.setScalar(SIZE); parent.add(g);
    const toy = q.toy ? toyTank() : null; if (toy) toyParent.add(toy.g);
    return { q, k, g, top, gun, mat, toy };
  });
  const p = V();
  return {
    // muzzle of tank k, for the shots it fires
    update(t, cam, jet) {
      for (const o of list) {
        const { q, k, g, top, gun, toy } = o; let tt = t, off = 0;
        if (q.z - cam.position.z > 420) { tt = t - T; off = -L; } // already flown past: show it one lap ahead, not yet hit
        tankAt(k, tt, p); p.z += off; const ahead = cam.position.z - p.z, show = ahead > -60 && ahead < 3600; g.visible = show; if (toy) toy.g.visible = show && ahead < 3600; if (!show) continue;
        const age = tt - q.stop, hit = age >= 0; o.mat.uniforms.uAge.value = hit ? age : -1; g.position.copy(p); g.rotation.y = q.yaw;
        const dx = jet.x - p.x, dy = jet.y - p.y, dz = jet.z - p.z, flat = Math.hypot(dx, dz), aim = Math.atan2(-dx, -dz) - q.yaw, up = clamp(Math.atan2(dy, flat), -0.05, 0.5);
        if (!hit) { top.position.set(0, 1.5, 0); top.rotation.set(0, aim, 0); gun.rotation.x = up; }
        else { const a = Math.min(age, 2.05), y = 15 * a - 7.3 * a * a; top.position.set(1.9 * a, 1.5 + Math.max(y, -1.25), 1.3 * a); top.rotation.set(a * 2.9, aim + a * 2.2, a * 1.5); gun.rotation.x = 0; } // the turret is blown off
        if (toy) { toy.g.visible = show && !hit; toy.g.position.copy(p); toy.g.position.y = q.mesa ? p.y : 3; toy.g.rotation.y = q.yaw; toy.top.rotation.y = aim; toy.gun.rotation.x = up; }
      }
    },
  };
}
