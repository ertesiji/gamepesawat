// Fjord: height function, terrain mesh, forest, water, sky dome, bridge.
import * as THREE from 'three';
import { noise2, rng, clamp, smooth, lerp } from './noise.js';
import { L, L0, K, center, halfW, pos, course, gapAt } from './flight.js';
import { U, SUN, worldMat } from './shared.js';
import { CLIFF, GLINT, AUTO_FALLS, BRIDGE, GAP, warp } from './script.js';
import { PADS, flatten, onPad } from './sites.js';

const n = (x, z, cell) => {
  const p = Math.round(L0 / cell); if (!GAP) return noise2(x / cell, (z / L) * p, p);
  const a = noise2(x / cell, (course(z) / L0) * p, p), [m, , q] = gapAt(z); return m ? lerp(a, noise2(x / cell + 37, -q / cell, 4096), m) : a; // fresh terrain in the extra stretch
};
const ridge = (x, z, cell) => 1 - Math.abs(n(x, z, cell)) * 1.55;
const cliffAmt = (z, s) => (z = course(z), s < 0)
  ? clamp(0.72 + 0.5 * Math.sin(CLIFF[0] * K * z + 0.4) + 0.2 * Math.sin(CLIFF[1] * K * z))
  : clamp(0.1 + 0.6 * Math.sin(CLIFF[2] * K * z + 2.2) + 0.25 * Math.sin(CLIFF[3] * K * z));

// Low right bank where the camera should see sun on the water: the fast run and the opening shot.
const OPEN = [[24.2, 29.5], [30.8, 35.6]].map(([a, b]) => [pos(warp(a)).z, pos(warp(b)).z]);
function open(z) {
  let m = 0;
  for (const [a, b] of OPEN) for (const k of [-2, -1, 0, 1, 2]) { const q = z + k * L; m = Math.max(m, smooth(a + 350, a, q) * smooth(b - 900, b - 500, q)); }
  return m;
}
export function height(x, z) {
  const d = x - center(z), s = d < 0 ? -1 : 1, e = Math.abs(d) - halfW(z);
  if (e < 0) return Math.max(-14, e * 0.4);
  const cl = cliffAmt(z, s);
  const big = n(x + 900, z, 600), mid = n(x, z + 300, 200);
  const flute = ridge(x * 0.6, z, 75) * 0.6 + ridge(x * 0.6 + 50, z, 36) * 0.3 + ridge(x, z, 18) * 0.12;
  const ew = e + cl * (flute * 46 - 34) + mid * 26;
  const top = 285 + 130 * big + 60 * mid;
  let h = Math.min(e, 26) * 0.16;
  h += cl * top * (0.52 * smooth(10, 62, ew) + 0.2 * smooth(74, 112, ew) + 0.28 * smooth(118, 205, ew));
  const hill = (s < 0 ? 470 : 380) * (1 - Math.exp(-Math.max(0, e - 12) / (s < 0 ? 620 : 760))) * (0.95 + 0.9 * big);
  h += hill * (1 - cl * 0.45);
  const far = smooth(320, 2500, e);
  const m = 0.60 * ridge(x, z, 1200) + 0.27 * ridge(x + 77, z, 480) + 0.09 * ridge(x, z + 31, 200) + 0.035 * ridge(x, z, 90);
  h += far * (s < 0 ? 1080 : 980) * Math.pow(clamp(m, 0, 1.2), 2.1);
  if (s > 0) h *= 1 - 0.72 * open(z) * (1 - smooth(700, 2000, e));
  const rough = smooth(15, 160, e);
  h += rough * (n(x, z, 150) * 34 + ridge(x, z, 72) * 20 + n(x, z, 36) * 8 + n(x, z, 18) * 3.4);
  return flatten(x, z, h);
}

// ---- raster of height + sun-shadow height, used on CPU and GPU
const FX = 520, FZ = Math.round(L / 10), WX = 5200;
const H = new Float32Array(FX * FZ), S = new Float32Array(FX * FZ);
function sample(a, x, z) {
  const u = clamp((x / WX + 0.5) * FX - 0.5, 0, FX - 1.001), vz = (z / L) * FZ - 0.5;
  const i = Math.floor(u), j0 = Math.floor(vz), fu = u - i, fv = vz - j0;
  const j = ((j0 % FZ) + FZ) % FZ, k = (j + 1) % FZ;
  return lerp(lerp(a[j * FX + i], a[j * FX + i + 1], fu), lerp(a[k * FX + i], a[k * FX + i + 1], fu), fv);
}
export const shadowAt = (p) => smooth(-14, 22, p.y - sample(S, p.x, p.z));

function bakeField() {
  for (let j = 0; j < FZ; j++) for (let i = 0; i < FX; i++) H[j * FX + i] = height(((i + 0.5) / FX - 0.5) * WX, ((j + 0.5) / FZ) * L);
  const hx = SUN.x / Math.hypot(SUN.x, SUN.z), hz = SUN.z / Math.hypot(SUN.x, SUN.z), tan = SUN.y / Math.hypot(SUN.x, SUN.z);
  for (let j = 0; j < FZ; j++) for (let i = 0; i < FX; i++) {
    const x = ((i + 0.5) / FX - 0.5) * WX, z = ((j + 0.5) / FZ) * L;
    let m = -50, d = 16, st = 14;
    while (d < 3200) {
      const px = x + hx * d; if (Math.abs(px) > WX / 2) break;
      m = Math.max(m, sample(H, px, z + hz * d) - d * tan); d += st; st *= 1.055;
    }
    S[j * FX + i] = m;
  }
  const half = new Uint16Array(FX * FZ * 2), hf = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < FX * FZ; i++) { half[i * 2] = hf(H[i]); half[i * 2 + 1] = hf(S[i]); }
  const t = new THREE.DataTexture(half, FX, FZ, THREE.RGFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  U.uField.value = t;
}

function terrain(group) {
  const es = [-14, -6, 0]; let e = 0, st = 5;
  while (e < 5200) { e += st; es.push(e); if (e > 230) st = Math.min(58, st * 1.045); }
  const pads = PADS.length ? { uPads: { value: PADS.map((p) => new THREE.Vector3(p.x, p.z, p.r)) } } : {};
  const cols = es.length, CH = Math.round(L / 600), per = 50, rows = CH * per;
  const mat = worldMat({
    uniforms: pads,
    vertexShader: /* glsl */ `
      varying vec3 vP, vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP, vN; uniform vec4 uFalls[7];${PADS.length ? ` uniform vec3 uPads[${PADS.length}];` : ''}
      vec4 tri(float s, vec3 w){ vec3 q=vP/s; return texture(uRock,q.zy)*w.x+texture(uRock,q.xz)*w.y+texture(uRock,q.xy)*w.z; }
      void main(){
        vec3 N=normalize(vN); float dist=length(vP-uCam);
        float e=abs(vP.x-riverX(vP.z))-riverW(vP.z);
        float side=sign(vP.x-riverX(vP.z));
        vec3 alb; vec3 n=N; float slope=N.y;
        vec4 t0=vec4(.5), t1=vec4(.5), t2=vec4(.5);
        vec3 w=pow(abs(N),vec3(4.)); w/=w.x+w.y+w.z;
        t0=tri(300.,w);
        if(uPBR>.5){
          t1=tri(72.,w); t2=tri(19.,w);
          float f1=1., f2=exp(-dist/900.);
          vec3 q1=vP/72., q2=vP/19., q0=vP/300.;
          #define TN(sw,q) (texture(uRock,q.sw).xy*2.-1.)
          vec2 ax=TN(zy,q0)*.8+TN(zy,q1)*f1+TN(zy,q2)*f2*.9, ay=TN(xz,q0)*.8+TN(xz,q1)*f1+TN(xz,q2)*f2*.9, az=TN(xy,q0)*.8+TN(xy,q1)*f1+TN(xy,q2)*f2*.9;
          float k=mix(1.05,.5,smoothstep(.55,.85,slope));
          n=normalize(N+k*(vec3(0.,ax.y,ax.x)*w.x+vec3(ay.x,0.,ay.y)*w.y+vec3(az.x,az.y,0.)*w.z));
        }
        float hgt=t0.b*.3+t1.b*.4+t2.b*.3;
        float br=(t0.a-.5);
        if(uPBR<.5){
          vec3 rock=mix(vec3(.17,.17,.175),vec3(.27,.265,.26),smoothstep(.3,.6,t0.b));
          vec3 grass=mix(vec3(.06,.13,.03),vec3(.11,.2,.045),smoothstep(.35,.6,t0.a));
          alb=mix(rock,grass,smoothstep(.6,.72,slope));
          float sn=smoothstep(560.,680.,vP.y+br*160.)*smoothstep(.45,.6,slope);
          alb=mix(alb,vec3(.62,.66,.7),sn);
          alb=mix(alb,vec3(.5,.42,.27),(1.-smoothstep(1.8,4.2,vP.y))*smoothstep(.6,.8,slope));
        } else {
          float strata=texture(uRock,vec2(vP.x*.0012+vP.z*.0009,vP.y/46.)).b;
          vec3 rock=mix(vec3(.052,.048,.045),vec3(.29,.265,.235),sat(hgt*1.5-.28+(strata-.5)*.5));
          rock*=mix(vec3(1.),vec3(1.16,.98,.8),sat(br*2.+.4));
          vec3 forest=mix(vec3(.014,.026,.01),vec3(.048,.066,.018),sat(t1.b*1.4-.3+br));
          forest=mix(forest,vec3(.10,.085,.02),smoothstep(.62,.8,t0.a)*.5);
          float veg=smoothstep(.52,.72,slope+(t1.b-.5)*.35)*(1.-smoothstep(560.,760.,vP.y+br*200.));
          alb=mix(rock,forest,veg);
          float sn=smoothstep(470.,760.,vP.y+br*320.+(t1.b-.5)*160.)*smoothstep(.36,.62,slope+(t2.b-.5)*.45+(t1.b-.5)*.3);
          alb=mix(alb,vec3(.74,.78,.84),sn); n=normalize(mix(n,N,sn*.45));
          float wet=1.-smoothstep(.5,3.4,vP.y+(t2.b-.5)*2.);
          alb=mix(alb,vec3(.33,.27,.18)*(.6+.6*t2.b),(1.-smoothstep(2.2,5.,vP.y))*smoothstep(.55,.8,slope));
          alb*=1.-.55*wet;
          alb*=mix(.42,1.12,smoothstep(.12,.62,hgt)); // cavity occlusion
        }
        float fall=0.;
        for(int i=0;i<7;i++){ vec4 f=uFalls[i]; if(f.y!=side) continue;
          float dz=vP.z-f.x; dz-=floor(dz/${L}.+.5)*${L}.; dz+=sin(vP.y*.03+f.x)*4.+ (t0.b-.5)*14.;
          float ww=f.z*(1.+.8*smoothstep(260.,0.,vP.y)*.6);
          fall=max(fall,(1.-smoothstep(ww*.5,ww,abs(dz)))*step(e,f.w)*step(3.,e)*smoothstep(1.,14.,vP.y)); }
        if(fall>0.){
          float st=uPBR>.5?texture(uWave,vec2(vP.z/26.,vP.y/170.+uTime*.7)).b*.8+texture(uWave,vec2(vP.z/9.,vP.y/90.+uTime*1.2)).b*.5:.7;
          alb=mix(alb,vec3(.8,.86,.9)*(.55+.6*st),fall*(uPBR>.5?smoothstep(.25,.6,st+fall*.3):1.)); n=normalize(mix(n,N+vec3(0.,.5,0.),fall)); }
${PADS.length ? `
        float dirt=0.; // bare, driven-over ground where the tanks stand
        for(int i=0;i<${PADS.length};i++){ vec2 q=vP.xz-uPads[i].xy; q.y-=floor(q.y/${L}.+.5)*${L}.; dirt=max(dirt,1.-smoothstep(.72,1.22,length(q)/uPads[i].z+(t0.b-.5)*.5+(t1.b-.5)*.35)); }
        dirt*=smoothstep(.72,.9,slope)*smoothstep(1.,3.5,vP.y);
        alb=mix(alb,uPBR>.5?mix(vec3(.10,.072,.045),vec3(.27,.20,.125),sat(t2.b*1.5-.2)):vec3(.40,.33,.21),dirt*.92);` : ''}
        float vis=sunVis(vP+N*4.);
        vec3 c=light(vP,n,alb,vis);
        c+=alb*uSunCol*vis*.10*max(dot(N,normalize(vec3(-uSunDir.x,.15,-uSunDir.z))),0.)*uAtmo; // bounce
        gl_FragColor=vec4(aerial(c,vP),1.);
      }`,
  });
  for (const s of [-1, 1]) {
    // positions with one wrap row each side, so chunk seams share exact normals
    const P = new Float32Array((rows + 3) * cols * 3);
    for (let r = -1; r <= rows + 1; r++) {
      const z = (r / rows) * L, c = center(z), w = halfW(z);
      for (let i = 0; i < cols; i++) {
        const o = ((r + 1) * cols + i) * 3, x = c + s * (w + es[i]);
        P[o] = x; P[o + 1] = height(x, z); P[o + 2] = z;
      }
    }
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    const v = (o, r, i) => o.fromArray(P, ((r + 1) * cols + i) * 3), t = new THREE.Vector3();
    for (let c = 0; c < CH; c++) {
      const pa = new Float32Array((per + 1) * cols * 3), na = new Float32Array(pa.length), ix = [];
      for (let j = 0; j <= per; j++) for (let i = 0; i < cols; i++) {
        const r = c * per + j, o = (j * cols + i) * 3;
        v(t, r, i).toArray(pa, o);
        v(a, r, Math.min(cols - 1, i + 1)).sub(v(t, r, Math.max(0, i - 1)));
        v(b, r + 1, i).sub(v(t, r - 1, i));
        t.crossVectors(b, a).multiplyScalar(s).normalize(); if (t.y < 0) t.negate(); t.toArray(na, o);
        if (j < per && i < cols - 1) { const q = j * cols + i; if (s > 0) ix.push(q, q + cols, q + 1, q + 1, q + cols, q + cols + 1); else ix.push(q, q + 1, q + cols, q + 1, q + cols + 1, q + cols); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pa, 3)); g.setAttribute('normal', new THREE.BufferAttribute(na, 3));
      g.setIndex(ix); g.computeBoundingSphere();
      for (const k of [0, -1, -2]) { const m = new THREE.Mesh(g, mat); m.position.z = k * L; group.add(m); }
    }
  }
}

function forest(group) {
  const parts = []; // three stacked cones, six sided
  for (const [y, h, rad] of [[0.08, 0.5, 0.21], [0.33, 0.42, 0.155], [0.6, 0.4, 0.1]]) {
    const g = new THREE.ConeGeometry(rad, h, 6, 1, true).toNonIndexed(); g.translate(0, y + h / 2, 0); parts.push(g);
  }
  const pa = [], na = [];
  for (const g of parts) { pa.push(...g.attributes.position.array); na.push(...g.attributes.normal.array); }
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3)); base.setAttribute('normal', new THREE.Float32BufferAttribute(na, 3));
  const mat = worldMat({
    vertexShader: /* glsl */ `
      attribute vec4 aT; attribute float aS; varying vec3 vP,vN; varying vec3 vC;
      void main(){ float a=aS*6.283; float c=cos(a),s=sin(a); vec3 p=position; p.xz=mat2(c,s,-s,c)*p.xz; vec3 n=normal; n.xz=mat2(c,s,-s,c)*n.xz;
        float yy=position.y; p*=aT.w*vec3(1.+.35*fract(aS*7.),1.,1.+.35*fract(aS*7.)); vec4 w=modelMatrix*vec4(aT.xyz+p,1.); vP=w.xyz; vN=normalize(n+vec3(0.,.35,0.));
        float k=fract(aS*13.7);
        vec3 g=uPBR>.5?mix(vec3(.018,.036,.014),vec3(.05,.075,.022),k):mix(vec3(.02,.075,.025),vec3(.045,.12,.035),k);
        if(fract(aS*31.3)>.88) g=uPBR>.5?vec3(.24,.145,.02):vec3(.2,.17,.03);
        vC=g*mix(.35,1.25,yy); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `varying vec3 vP,vN,vC;
      void main(){ vec3 n=normalize(vN); float vis=sunVis(vP);
        vec3 c=light(vP,n,vC,vis); c+=vC*uSunCol*vis*pow(sat(dot(normalize(vP-uCam),uSunDir)),4.)*.8*uAtmo; // back-lit needles
        gl_FragColor=vec4(aerial(c,vP),1.); }`,
  });
  const r = rng(5), CH = Math.round(L / 300), list = Array.from({ length: CH }, () => []);
  for (let i = 0; i < 230000 * (L / 7200); i++) {
    const z = r() * L, s = r() < 0.45 ? -1 : 1, e = 6 + 2300 * Math.pow(r(), 1.7), x = center(z) + s * (halfW(z) + e);
    const h0 = sample(H, x, z); if (h0 > 600 || h0 < 3 || onPad(x, z)) continue;
    const gx = (sample(H, x + 7, z) - sample(H, x - 7, z)) / 14, gz = (sample(H, x, z + 7) - sample(H, x, z - 7)) / 14;
    if (Math.hypot(gx, gz) > 0.95 + r() * 0.35) continue;
    if (n(x, z, 225) < -0.28 + r() * 0.2) continue;
    if (h0 > 430 + r() * 170) continue;
    const size = (13 + r() * 15) * (h0 > 380 ? 0.75 : 1);
    list[Math.min(CH - 1, Math.floor((z / L) * CH))].push(x, Math.min(h0, height(x, z)) - 1.5, z, size, r());
  }
  let total = 0;
  for (let c = 0; c < CH; c++) {
    const l = list[c], cnt = l.length / 5; total += cnt;
    const T4 = new Float32Array(cnt * 4), T1 = new Float32Array(cnt);
    for (let i = 0; i < cnt; i++) { T4.set(l.slice(i * 5, i * 5 + 4), i * 4); T1[i] = l[i * 5 + 4]; }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal);
    g.setAttribute('aT', new THREE.InstancedBufferAttribute(T4, 4)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(T1, 1));
    g.instanceCount = cnt;
    const zc = ((c + 0.5) / CH) * L;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(center(zc), 250, zc), 2700);
    for (const k of [0, -1, -2]) {
      const m = new THREE.Mesh(g, mat); m.position.z = k * L; m.userData.zc = zc + k * L; group.add(m);
      group.userData.trees.push(m);
    }
  }
  return total;
}

function water(group) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000).rotateX(-Math.PI / 2), worldMat({
    vertexShader: /* glsl */ `varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP;
      vec4 W(float s, vec2 v){ return texture(uWave,(vP.xz+v*uTime)/s); }
      vec4 WR(float s, float an, vec2 v){ float c=cos(an),n=sin(an); vec4 t=texture(uWave,mat2(c,n,-n,c)*(vP.xz+v*uTime)/s); t.xy=(t.xy-.5)*mat2(c,n,-n,c)+.5; return t; }
      void main(){
        vec3 V=normalize(uCam-vP); float dist=length(uCam-vP);
        float e=abs(vP.x-riverX(vP.z))-riverW(vP.z);
        float shallow=smoothstep(-85.,-4.,e);
        if(uPBR<.5){ vec3 c=mix(vec3(.004,.105,.19),vec3(.03,.24,.30),smoothstep(-24.,-6.,e));
          c=mix(c,vec3(.6,.72,.74),smoothstep(-3.5,-1.5,e)*.7); gl_FragColor=vec4(aerial(c,vP),1.); return; }
        vec4 a=W(18.,vec2(2.,3.)), b=WR(61.,.6,vec2(-3.,5.)), c4=WR(283.,-.45,vec2(6.,9.)), d4=WR(1130.,.35,vec2(8.,-6.));
        float f1=exp(-dist/260.), f2=exp(-dist/1100.), f3=exp(-dist/5000.);
        vec2 g=(a.xy-.5)*f1*.55+(b.xy-.5)*f2*.6+(c4.xy-.5)*f3*.5+(d4.xy-.5)*.25;
        float gust=smoothstep(.35,.7,d4.a*.6+c4.a*.4);
        g*=mix(.55,1.15,gust);
        vec3 N=normalize(vec3(-g.x,1.,-g.y));
        float nv=max(dot(N,V),.02); float F=.02+.98*pow(1.-nv,5.); F*=mix(1.,.5,sat(dist/1800.));
        vec3 R=reflect(-V,N); R.y=abs(R.y)+.015; R=normalize(R);
        vec3 refl=skyCol(R)*mix(vec3(1.),vec3(.70,.88,1.12),uAtmo);
        // short march through the height field so cliffs show up in the water
        float hit=0.; float st=26.; vec3 p=vP;
        for(int i=0;i<7;i++){ p+=R*st; st*=1.75; float h=field(p.xz).r; hit=max(hit,smoothstep(-8.,26.,h-p.y)*step(abs(p.x),2550.)); }
        vec3 land=mix(vec3(.035,.045,.045),vec3(.16,.105,.06)*.8,uAtmo*sat(-R.x*2.+.2));
        refl=mix(refl, uAtmo>.5?land:vec3(.045,.06,.06), hit*.85);
        float vis=sunVis(vP);
        vec3 deep=uAtmo>.5?vec3(.003,.022,.040):vec3(.004,.030,.050), shal=vec3(.012,.115,.125);
        vec3 body=mix(deep,shal,shallow*.9+gust*.05)*(uSkyAmb*1.6+uSunCol*vis*.22);
        vec3 c=mix(body,refl,F);
        // sun glitter: roughness widens with distance to stand in for waves smaller than a pixel
        vec3 Hh=normalize(V+uSunDir); float nh=max(dot(N,Hh),0.); float al=mix(.10,.30,sat(dist/1500.)); float a2=al*al;
        float D=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.)); float Fh=.02+.98*pow(1.-max(dot(V,Hh),0.),5.);
        float s1=W(27.,vec2(3.,-2.)).b, s2=WR(149.,1.1,vec2(4.,3.)).b; float spark=mix(.45,2.1,smoothstep(.44,.66,(s1+b.b+s2)/3.)); spark=mix(spark,1.,.8*smoothstep(120.,520.,dist));
        c+=uSunCol*vis*min(D*Fh*.25/max(nv,.12)*${GLINT[0].toFixed(2)},${GLINT[1].toFixed(2)})*spark*(uAtmo>.5?1.15:.10)${GAP ? '*calmSun(vP.z)' : ''};
        // wind lanes and shoreline foam
        vec2 wd=vec2(.45,.89), q=vec2(dot(vP.xz,vec2(wd.y,-wd.x)),dot(vP.xz,wd));
        float ln=texture(uWave,vec2(q.x/34.,q.y/420.+uTime*.004)).a*.6+texture(uWave,vec2(q.x/11.,q.y/150.)).b*.5;
        float foam=smoothstep(.69,.80,ln)*.24*smoothstep(.3,.6,c4.a)*exp(-dist/900.);
        float sh=smoothstep(-15.,-1.,e+(b.b-.5)*20.+sin(uTime*1.2+vP.z*.05)*1.5); foam=max(foam,sh*smoothstep(.4,.7,a.b+sh*.25)*.8);
        c=mix(c,vec3(.72,.78,.8)*(uSkyAmb*1.5+uSunCol*vis*.5),sat(foam));
        gl_FragColor=vec4(aerial(c,vP),1.);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 2; group.add(m);
  group.userData.water = m;
}

function sky(group) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), worldMat({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: /* glsl */ `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`,
    fragmentShader: /* glsl */ `varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=skyCol(d);
      if(uAtmo>.5){ float m=dot(d,uSunDir); c+=vec3(1.,.78,.5)*(smoothstep(.99984,.99993,m)*24.+pow(sat(m),1400.)*1.6+pow(sat(m),50.)*.22); }
      gl_FragColor=vec4(c,1.); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 10; group.add(m);
}

function bridge(group, tB) {
  const g = new THREE.Group(), p = pos(tB), zb = p.z, c = center(zb), w = halfW(zb), deckY = 92, tw = w + 6, topY = 178;
  const mat = worldMat({
    vertexShader: /* glsl */ `varying vec3 vP,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `varying vec3 vP,vN; void main(){ float t=uPBR>.5?texture(uRock,vP.xy/13.+vP.z/17.).b:.5; vec3 a=vec3(.30,.27,.25)*(.55+.8*t);
      gl_FragColor=vec4(aerial(light(vP,normalize(vN),a,sunVis(vP)),vP),1.); }`,
  });
  const add = (geo, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  add(new THREE.BoxGeometry(tw * 2 + 260, 3, 13), c, deckY, zb);
  for (const s of [-1, 1]) {
    for (const o of [-1, 1]) add(new THREE.BoxGeometry(5, topY + 12, 5), c + s * tw, topY / 2 - 6, zb + o * 7.5);
    for (const y of [topY - 5, deckY + 38, deckY - 8, 40]) add(new THREE.BoxGeometry(4.4, 5, 15), c + s * tw, y, zb);
  }
  const cable = (pts, r) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 5), 0, 0, 0);
  for (const o of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 20; i++) { const u = i / 10 - 1; pts.push(new THREE.Vector3(c + u * tw, deckY + 8 + (topY - deckY - 8) * u * u, zb + o * 6)); }
    cable(pts, 0.7);
    for (const s of [-1, 1]) cable([0, 0.5, 1].map((u) => new THREE.Vector3(c + s * (tw + u * 130), lerp(topY, deckY, u) - 6 * Math.sin(u * Math.PI), zb + o * 6)), 0.7);
    for (let i = 1; i < 30; i++) { const u = i / 15 - 1, y = deckY + 8 + (topY - deckY - 8) * u * u; add(new THREE.BoxGeometry(0.4, y - deckY, 0.4), c + u * tw, (y + deckY) / 2, zb + o * 6); }
  }
  group.add(g); const g2 = g.clone(); g2.position.z = -L; group.add(g2);
}

export function makeWorld() {
  const t0 = performance.now();
  const s = new THREE.Scene(), g = new THREE.Group(); s.add(g); g.userData.trees = [];
  bakeField();
  const falls = [];
  const wrap = (z) => ((z % L) + L) % L;
  for (const [t, side, w] of [[0.6, -1, 7], [8.6, -1, 9], [11.8, -1, 8], [13.6, -1, 10], [22.6, -1, 10], [24.6, -1, 7], [31.8, -1, 9]]) {
    let z = pos(warp(t)).z - 420, reach = 330;
    if (AUTO_FALLS) { // steepest wall within 700 m, and stop the water where the wall ends
      const at = (q, e) => height(center(q) + side * (halfW(q) + e), q); let best = -1e9; const z0 = z;
      for (let d = -700; d <= 700; d += 20) { const s = at(z0 + d, 70) + at(z0 + d - 8, 70) * 0.5 + at(z0 + d + 8, 70) * 0.5 - Math.abs(d) * 0.04; if (s > best) { best = s; z = z0 + d; } }
      reach = 40; while (reach < 330 && at(z, reach + 15) - at(z, reach) > 12) reach += 15;
    }
    falls.push(new THREE.Vector4(wrap(z), side, w, reach));
  }
  U.uFalls.value = falls;
  terrain(g);
  const trees = forest(g);
  water(g); sky(g); bridge(g, BRIDGE);
  console.log(`world ready: ${trees} trees, ${(performance.now() - t0).toFixed(0)} ms`);
  return {
    scene: s,
    update(cam) {
      g.userData.water.position.set(cam.position.x, 0, cam.position.z);
      for (const m of g.userData.trees) { const dz = cam.position.z - m.userData.zc; m.visible = dz > -350 && dz < 4200; }
    },
  };
}
