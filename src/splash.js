// Jets that crash into the river: burning fall, water column, crown, droplets, foam, bullet splashes, toy version.
// Like every other effect, all of it is a pure function of time.
import * as THREE from 'three';
import { rng, clamp, smooth, lerp } from './noise.js';
import { T, L, pos, dir, basis } from './flight.js';
import { ENEMIES, STRAFES } from './script.js';
import { U, worldMat } from './shared.js';

const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), G = 17;
const right = (t) => V().crossVectors(dir(t), UP).normalize();
function ahead(t, far) { const z = pos(t).z - far; let q = t + far / 250; for (let i = 0; i < 8; i++) q += (pos(q).z - z) / 250; return q; } // when the jet itself gets there

const WATER_F = /* glsl */ `
varying vec2 vQ; varying vec4 vS; varying float vA, vVis, vHot; varying vec3 vP; uniform vec3 uSunV;
void main(){
  float r2=dot(vQ,vQ); if(r2>1.) discard;
  vec3 q=vec3(vQ.x*.10+vS.x,vQ.y*.17+vS.y,vS.z+uTime*.09);
  float n=texture(uNoise,q).r*.5+texture(uNoise,q*2.9+.2).g*.3+texture(uNoise,q*7.3+.6).g*.2;
  float d=(1.-r2)*1.3-(1.-n)*1.2, a=smoothstep(0.,.36,d)*vA; if(a<.004) discard;
  float sh=sat(.5+dot(vQ,uSunV.xy)*.45+(n-.5)*1.3), thru=pow(sat(dot(normalize(vP-uCam),uSunDir)),4.)*(1.-sat(d)*.75);
  vec3 c=vec3(.60,.70,.78)*(uSunCol*vVis*(sh*sh*.17+thru*.30)+uSkyAmb*(.62+vQ.y*.3))*mix(.42,1.18,smoothstep(.28,.66,n))*mix(.55,1.15,vS.w);
  c+=vec3(3.4,1.05,.16)*vHot*(.35+n);
  gl_FragColor=vec4(aerial(c,vP)*a,a);
}`;

// water particles and materials (also used by the game in v3)
export function splashKit(R, { premul, BB, instanced }) {
  const gone = 'gl_Position=vec4(2.,2.,2.,1.); return;';
  const VAR = 'varying vec2 vQ; varying vec4 vS; varying float vA,vVis,vHot; varying vec3 vP;';

  // ---------- shared particle sets. aA: birth, life, size, kind  aD: velocity
  const column = (() => {
    const A = [], D = [], S = [], add = (b, l, s, k, v) => { A.push(b, l, s, k); D.push(...v); S.push(R(), R(), R(), R()); };
    const ring = (h, y) => { const a = R() * 6.283; return [Math.cos(a) * h, y, Math.sin(a) * h]; };
    for (let i = 0; i < 46; i++) add(0.25 + R() * 0.9, 3.4 + R() * 1.4, 13 + R() * 11, 3, ring(R() * 12, 34 + R() * 62)); // spray that hangs in the air
    for (let i = 0; i < 64; i++) add(R() * 0.25, 3.2 + R() * 1.8, 11 + R() * 11, 2, ring(20 + R() * 34, 4 + R() * 9)); // mist rolling out over the water
    for (let i = 0; i < 120; i++) { const u = R(); add(R() * 0.32, 3 + R() * 0.9, 5 + R() * 5, 0, ring(R() * lerp(15, 5, u), 40 + u * 78)); } // the column
    for (let i = 0; i < 90; i++) add(R() * 0.1, 2.6 + R() * 0.6, 3.5 + R() * 4, 1, ring(30 + R() * 24, 30 + R() * 30)); // the crown
    return instanced(S.length / 4, { aA: [A, 4], aD: [D, 3], aR: [S, 4] });
  })();
  const drops = (() => { const A = [], n = 1300; for (let i = 0; i < n; i++) { const a = R() * 6.283, h = 5 + R() * 44, y = 32 + R() * 82 - h * 0.45; A.push(Math.cos(a) * h, y, Math.sin(a) * h, R()); } return instanced(n, { aV: [A, 4] }); })();
  const waterMat = (uni) => worldMat({ ...premul, uniforms: uni, fragmentShader: WATER_F,
    vertexShader: BB + /* glsl */ `attribute vec4 aA,aR; attribute vec3 aD; uniform float uAge,uK; ${VAR}
      void main(){ float a=uAge-aA.x, k=a/aA.y; if(a<0.||k>1.){ ${gone} }
        float kind=aA.w, dr=kind<1.5?.75:kind<2.5?1.35:.95, g=kind<1.5?${G}.:kind<2.5?1.2:5.;
        vec3 o=aD*(1.-exp(-dr*a))/dr; o.y-=.5*g*a*a; vec3 ve=aD*exp(-dr*a); ve.y-=g*a;
        float s=aA.z*(.38+1.05*(1.-exp(-a*(kind<1.5?1.5:.9)))); vec3 w=(modelMatrix*vec4(o,1.)).xyz; if(w.y<-s*.8){ ${gone} }
        vQ=position.xy; vS=aR; vP=w; vVis=sunVis(w+vec3(0.,6.,0.)); vHot=exp(-uAge*2.6)*exp(-length(o)/24.);
        float al=kind<1.5?1.:kind<2.5?.55:.42; vA=al*smoothstep(0.,.07,a)*(1.-smoothstep(kind<1.5?.62:.35,1.,k))*nearFade(w,s*uK);
        vec4 v=viewMatrix*vec4(w,1.); vec2 ax=mat3(viewMatrix)[0].xy*0.+(viewMatrix*vec4(ve,0.)).xy; float sp=length(ax), st=kind<1.5?sat(sp/34.):0.;
        float rr=aR.w*6.28; ax=normalize(mix(vec2(cos(rr),sin(rr)),ax/max(sp,.01),st)); vec2 p=position.xy*s*uK*vec2(mix(1.,.62,st),1.+.9*st); // stretched along the way it flies
        v.xy+=vec2(ax.y,-ax.x)*p.x+ax*p.y; gl_Position=projectionMatrix*v; }` });
  const dropMat = (uni) => worldMat({ ...premul, side: THREE.DoubleSide, uniforms: uni,
    vertexShader: /* glsl */ `attribute vec4 aV; uniform float uAge,uK; uniform vec3 uRel; varying float vI; varying vec2 vQ; varying vec3 vP;
      vec3 at(float a){ vec3 o=aV.xyz*(1.-exp(-.6*a))/.6; o.y-=${G / 2}*a*a; return o; }
      void main(){ float a=uAge-aV.w*.12; vec3 o=at(max(a,0.)); vec3 w=(modelMatrix*vec4(o,1.)).xyz; if(a<0.||w.y<-.5){ ${gone} } vec3 w2=(modelMatrix*vec4(at(max(0.,a-.03)),1.)).xyz-uRel*.012;
        vec4 A=viewMatrix*vec4(w,1.), B=viewMatrix*vec4(w2,1.); if(A.z>-4.||B.z>-4.){ ${gone} } vec3 t=normalize(B.xyz-A.xyz), s=normalize(cross(t,A.xyz));
        float x=position.y*.5+.5; vec3 p=mix(A.xyz,B.xyz,x)+s*position.x*(.10+.0013*-A.z)*(.6+aV.w); vQ=position.xy; vP=w; vI=smoothstep(3.4,1.6,a)*(.5+.5*fract(aV.w*57.)); gl_Position=projectionMatrix*vec4(p,1.); }`,
    fragmentShader: /* glsl */ `varying float vI; varying vec2 vQ; varying vec3 vP; void main(){ float a=(1.-abs(vQ.x))*(1.-abs(vQ.y)*.7)*vI; vec3 c=vec3(.8,.87,.92)*(uSkyAmb*1.4+uSunCol*sunVis(vP)*(.22+.55*pow(sat(dot(normalize(vP-uCam),uSunDir)),4.))); gl_FragColor=vec4(aerial(c,vP)*a,a); }` });
  const foamG = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const foamMat = (uni) => worldMat({ ...premul, uniforms: uni,
    vertexShader: /* glsl */ `varying vec3 vP; varying vec2 v; void main(){ v=position.xz; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `varying vec3 vP; varying vec2 v; uniform float uAge; void main(){ float r=length(v)*130.; if(r>130.) discard;
      float n=texture(uWave,vP.xz/31.).b*.55+texture(uWave,vP.xz/11.+.3).a*.45, w1=112.*(1.-exp(-uAge*.75)), w2=72.*(1.-exp(-uAge*.7));
      float ring=exp(-pow((r-w1)/(3.+uAge*2.2),2.))*exp(-uAge*.75)+.7*exp(-pow((r-w2)/(3.+uAge*2.),2.))*exp(-uAge*.7);
      float R0=58.*(1.-exp(-uAge*1.5)), patch_=smoothstep(R0,R0*.35,r+(n-.5)*30.)*exp(-uAge*.16), a=sat(max(patch_*smoothstep(.22+.05*uAge,.52+.05*uAge,n+patch_*.25)*1.1,ring*smoothstep(.2,.6,n+ring*.3)));
      vec3 c=vec3(.7,.78,.82)*(uSkyAmb*1.0+uSunCol*sunVis(vP+vec3(0.,4.,0.))*.2)+vec3(3.,.9,.12)*exp(-uAge*3.)*exp(-r/26.); gl_FragColor=vec4(aerial(c,vP)*a,a); }` });
  const dripMat = (uni) => worldMat({ ...premul, uniforms: uni, fragmentShader: WATER_F,
      vertexShader: BB + /* glsl */ `attribute vec4 aA,aR; attribute vec3 aD,aP; uniform float uNow; ${VAR} void main(){ float a=uNow-aA.x, k=a/aA.y; if(a<0.||k>1.){ ${gone} } vec3 o=aP+aD*a; o.y-=12.*a*a; float s=aA.z*(.5+1.5*k); vec3 w=(modelMatrix*vec4(o,1.)).xyz; if(w.y<-s){ ${gone} }
        vQ=position.xy; vS=aR; vP=w; vVis=sunVis(w+vec3(0.,6.,0.)); vHot=0.; vA=(1.-smoothstep(.5,1.,k))*nearFade(w,s); vec4 v=viewMatrix*vec4(w,1.); v.xy+=position.xy*s*vec2(.75,1.7); gl_Position=projectionMatrix*v; }` });
  return { gone, column, drops, waterMat, dropMat, foamG, foamMat, dripMat };
}

export function makeSplash({ scene, plainG, toyG, mesh, instanced, premul, BB, PUFF_F, uSunV, fireball, fireMat, booms, glow, local }) {
  const R = rng(311), { gone, column, drops, waterMat, dropMat, foamG, foamMat, dripMat } = splashKit(R, { premul, BB, instanced });

  const plain = []; // materials of the simple splash in the looks without particles (only when plainG is given)
  // ---------- one crash per enemy that has "crash"
  const crashes = booms.filter((b) => b.e.crash).map((b) => {
    const { e } = b, c = e.crash, k = c.size || 1, hit = e.kill + c.fall, q = ahead(hit, c.far), p0 = b.p0.clone(), p1 = pos(q).addScaledVector(right(q), c.x); p1.y = 0;
    const path = (t, o) => { const u = clamp((t - e.kill) / c.fall); o.lerpVectors(p0, p1, u); o.y = p0.y * (1 - u ** 1.75); o.x += Math.sin(u * 15) * 3.2 * u * (1 - u) * 4; return o; };
    const uni = { uAge: { value: 0 }, uK: { value: k }, uRel: { value: V() }, uSunV };
    const parts = [mesh(foamG, foamMat(uni)), mesh(fireball, fireMat(uni)), mesh(column, waterMat(uni)), mesh(drops, dropMat(uni))];
    parts[0].scale.set(130 * k, 1, 130 * k); parts[1].scale.setScalar(0.62 * k); parts[2].scale.setScalar(k); parts[3].scale.setScalar(k); parts.forEach((o, i) => { o.renderOrder = [0, 2, 3, 4][i]; });
    // fire and black smoke behind the falling wreck
    const n = 230, B = [], P = [], S = [], o = V(); for (let i = n - 1; i >= 0; i--) { const t = e.kill + ((i + R()) / n) * c.fall; path(t, o); B.push(t); P.push(o.x, o.y, o.z); S.push(R(), R(), R(), R()); }
    const trail = mesh(instanced(n, { aB: [B, 1], aP: [P, 3], aR: [S, 4] }), worldMat({ ...premul, uniforms: { uNow: { value: 0 }, uSunV }, fragmentShader: PUFF_F,
      vertexShader: BB + /* glsl */ `attribute float aB; attribute vec3 aP; attribute vec4 aR; uniform float uNow; varying vec2 vQ; varying vec4 vS; varying float vA,vHeat,vVis,vDark; varying vec3 vP;
        void main(){ float a=uNow-aB; if(a<0.||a>3.6){ ${gone} } vec3 w=aP+(aR.xyz-.5)*(2.+7.*(1.-exp(-a*1.3)))+vec3(0.,2.2*a,0.); w=(modelMatrix*vec4(w,1.)).xyz; float s=(.7+aR.w*.6)*(2.+6.5*(1.-exp(-a*1.7)));
          vQ=position.xy; vS=aR; vP=w; vHeat=exp(-a*4.2)*1.15; vDark=.94; vVis=sunVis(w); vA=smoothstep(3.6,1.1,a)*nearFade(w,s)*.95; gl_Position=board(w,s,aR.w*6.28+a*.6*(aR.x-.5)); }` })); trail.renderOrder = 1;
    // toy version: a ring of flat cones
    const toy = new THREE.Group(), cone = new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0), mats = ['#ffffff', '#bfe4f2', '#7fc4de'].map((x) => new THREE.MeshLambertMaterial({ color: x, flatShading: true }));
    for (let i = 0; i < 15; i++) { const m = new THREE.Mesh(cone, mats[i % 3]), a = i * 2.4, h = i ? 8 + (i % 7) * 3.4 : 0; m.position.set(Math.cos(a) * h, 0, Math.sin(a) * h); m.rotation.set(Math.sin(a) * h * 0.018, 0, -Math.cos(a) * h * 0.018); m.userData = [i ? 7 : 12, i ? 58 - h * 1.35 : 84, i * 0.012]; toy.add(m); } toyG.add(toy);
    const simple = plainG && toy.clone(); if (simple) { const own = new Map(mats.map((m) => [m, Object.assign(m.clone(), { emissive: new THREE.Color('#2b3f49') })])); simple.children.forEach((m, i) => { m.material = own.get(m.material); m.userData = toy.children[i].userData; }); plain.push(...own.values()); plainG.add(simple); }
    return { simple, b, e, hit, p1, path, uni, parts, trail, toy, k, g1: glow(), g2: glow() };
  });

  // ---------- bullets walking over the water
  const strafes = STRAFES.map((s) => {
    const A = [], D = [], P = [], S = [], n = Math.round((s.b - s.a) / 0.055);
    for (let i = 0; i < n; i++) { const u = i / (n - 1), t = lerp(s.a, s.b, u), q = ahead(t, lerp(s.far0, s.far1, u)), p = pos(q).addScaledVector(right(q), lerp(s.x0, s.x1, u) + (R() - 0.5) * 5), v = 15 + R() * 8;
      for (let k = 0; k < 13; k++) { const a = R() * 6.283, h = R() * 2.6, y = v * (0.35 + 0.65 * R()); A.push(t + R() * 0.05, 0.9 + R() * 0.5, 1.3 + R() * 1.3, 0); D.push(Math.cos(a) * h, y, Math.sin(a) * h); P.push(p.x, 0, p.z); S.push(R(), R(), R(), R()); } }
    const mat = dripMat({ uNow: { value: 0 }, uSunV });
    const o = mesh(instanced(S.length / 4, { aA: [A, 4], aD: [D, 3], aP: [P, 3], aR: [S, 4] }), mat); o.renderOrder = 2; return { s, o, mat };
  });

  const a = V(), z = V(), qr = new THREE.Quaternion(), FW = new THREE.Vector3(0, 0, 1);
  return {
    setStage(s) { for (const m of plain) m.visible = s < 5; },
    shake(t) { let s = 0; for (const c of crashes) { const l = local(t, c.hit, c.hit + 2); if (l) s += 1.1 * Math.exp(-(l[0] - c.hit) * 2); } return s; },
    wet(t) { let w = 0; for (const c of crashes) { const at = ahead(c.hit, c.e.crash.far), l = c.e.crash.wet && local(t, at - 0.3, at + 2.6); if (l) w = Math.max(w, c.e.crash.wet * smooth(at - 0.3, at + 0.1, l[0]) * (1 - smooth(at + 0.6, at + 2.6, l[0]))); } return w; }, // drops on the lens
    update(t) {
      for (const c of crashes) {
        const { b, e, k } = c; if (b.f.visible) { b.f.scale.setScalar(0.6); b.uni.uK.value = 1; } const fall = local(t, e.kill, c.hit), l = local(t, e.kill, c.hit + 3.8), wet = local(t, c.hit, c.hit + 5.2);
        c.trail.visible = !!l; if (l) { c.trail.material.uniforms.uNow.value = l[0]; c.trail.position.z = l[1]; }
        c.g1.visible = !!fall; if (fall) {
          c.path(fall[0], a); c.path(fall[0] + 0.03, z).sub(a).normalize(); const age = fall[0] - e.kill; a.z += fall[1];
          for (const m of [b.drone, b.te]) { m.visible = true; m.position.copy(a); basis(z, 0, m.quaternion); m.quaternion.multiply(qr.setFromAxisAngle(FW, age * 5.5 + age * age * 1.5)); }
          c.g1.position.copy(a); c.g1.scale.setScalar(26 + 5 * Math.sin(age * 41)); c.g1.material.color.setRGB(1.5, 0.62, 0.16);
        }
        const on = !!wet, age = on ? wet[0] - c.hit : 0; for (const o of c.parts) { o.visible = on; if (on) o.position.set(c.p1.x, 0.4, c.p1.z + wet[1]); } c.parts[1].visible = on && age < 3; c.parts[1].position.y = 5; c.uni.uAge.value = age;
        dir(t, c.uni.uRel.value).multiplyScalar(-L / T);
        c.g2.visible = on && age < 0.7; if (on) { c.g2.position.set(c.p1.x, 26, c.p1.z + wet[1]); c.g2.scale.setScalar(95 * k); const g = 1.5 * Math.exp(-age * 6); c.g2.material.color.setRGB(g * 1.2, g * 0.55, g * 0.18); }
        for (const ring of [c.toy, c.simple]) if (ring) { ring.visible = on && age < 2.6; if (!ring.visible) continue; ring.position.set(c.p1.x, 0, c.p1.z + wet[1]); for (const m of ring.children) { const [w, h, d] = m.userData, u = clamp((age - d) / 2.3), s = Math.max(0.001, 4 * u * (1 - u)) ** 0.7; m.scale.set(w * k * (0.5 + 0.5 * s), h * k * s, w * k * (0.5 + 0.5 * s)); } }
      }
      for (const s of strafes) { const l = local(t, s.s.a, s.s.b + 1.6); s.o.visible = !!l; if (l) { s.mat.uniforms.uNow.value = l[0]; s.o.position.z = l[1]; } }
    },
  };
}
