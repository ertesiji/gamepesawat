// Renders one "stage" of the look: world → clouds → jet → particles → motion blur → bloom → grade.
import * as THREE from 'three';
import { L, pos, dir } from './flight.js';
import { PUFFS } from './script.js';
import { snap, U, SUN, DAY, COMMON, FSV, blit, fsMat } from './shared.js';

const LOOK = {
  day: { dir: DAY, sun: [1.75, 1.72, 1.62], sky: [0.62, 0.74, 0.86], gnd: [0.22, 0.25, 0.24] },
  dusk: { dir: SUN, sun: [6.4, 3.75, 1.85], sky: [0.27, 0.40, 0.62], gnd: [0.10, 0.10, 0.115] },
};

// hand-placed cumulus beside the flight path: xyz = centre, w = radius
const puffs = PUFFS.map(([t, side, up, r]) => { const p = pos(t), d = dir(t); return new THREE.Vector4(p.x - d.z * side, p.y + up, p.z + d.x * side, r); });

export class Pipeline {
  constructor(renderer, w, h, jetBall, lift) { // lift: optional [from, to, metres], a stretch of the river where the clouds hang higher. jetBall: optional view-space sphere around the jet {value: Vector4}, for flights so low that the ground is as close as the jet
    this.r = renderer;
    this.inv = { value: new THREE.Matrix4() }; this.rep = { value: new THREE.Matrix4() };
    const LOW = lift ? 'base(p.z)' : 'LO';
    const cu = { ...U, uDepth: { value: null }, uInv: this.inv, uPuff: { value: puffs }, uRes: { value: new THREE.Vector2() } };
    this.cloud = fsMat(COMMON + /* glsl */ `
      varying vec2 vUv; uniform sampler2D uDepth; uniform mat4 uInv; uniform vec4 uPuff[${PUFFS.length}]; uniform vec2 uRes;
      const float LO=440., HI=1080.;${lift ? `
      float base(float z){ float q=mod(-z,${L.toFixed(1)}); return LO+${lift[2].toFixed(1)}*smoothstep(${(lift[0] - 700).toFixed(1)},${lift[0].toFixed(1)},q)*(1.-smoothstep(${lift[1].toFixed(1)},${(lift[1] + 700).toFixed(1)},q)); }` : ''}
      float dens(vec3 p, bool fine, float dist){
        float b=0.; for(int i=0;i<${PUFFS.length};i++){ vec3 q=(p-uPuff[i].xyz)/uPuff[i].w; q.y*=q.y<0.?2.4:1.35; b=max(b,1.-dot(q,q)); } 
        if(b>0.){ float n1=texture(uNoise,p/330.).r, w1=texture(uNoise,p/210.).g; b=b*1.25-(1.-n1)*.62-(1.-w1)*.62+.12; if(fine&&b>0.) b-=(1.-texture(uNoise,p/74.).g)*.24; b=max(b,0.); }
        float h=(p.y-${LOW})/(HI-${LOW}); if(h<=0.||h>=1.) return sat(b*4.);
        float cv=cover(p.xz); h-=.16*texture(uNoise,vec3(p.x/600.,.2,p.z/${snap(600)})).b; if(h<=0.) return sat(b*4.); cv=smoothstep(.42,.64,cv);
        float top=mix(.32,1.,cv);
        float g=smoothstep(0.,.10,h)*(1.-smoothstep(top*.45,top,h));
        float n=texture(uNoise,vec3(p.x/720.,p.y*1.2/720.,p.z/${snap(720)})).r;
        float d=n*.78+.22-(1.-cv*g*1.12); if(d<=0.) return sat(b*4.);
        if(fine){ float k=exp(-dist/3200.); vec3 q=p+vec3(uTime*3.*0.,0.,0.); float e=texture(uNoise,vec3(q.x/225.,q.y/225.,q.z/${snap(225)})).g; float e2=texture(uNoise,q/72.).g;
          d-=(1.-e)*.30*(.5+.5*k)+(1.-e2)*.14*k; }
        return sat(max(d*5.,b*4.));
      }
      float hg(float m,float g){ return (1.-g*g)/(4.*PI*pow(1.+g*g-2.*g*m,1.5)); }
      void main(){
        float z=texture(uDepth,vUv).r; vec4 q=uInv*vec4(vUv*2.-1.,z*2.-1.,1.); vec3 wp=q.xyz/q.w; vec3 rd=wp-uCam; float dmax=length(rd); rd/=dmax; if(z>=1.) dmax=1e5;
        float a=(LO-220.-uCam.y)/rd.y, b=(HI-uCam.y)/rd.y; float t0=max(min(a,b),0.), t1=min(min(max(a,b),dmax),9000.);
        if(t1<=t0){ gl_FragColor=vec4(0.); return; }
        float j=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
        const float N=60.; float len=t1-t0; float T=1.; vec3 C=vec3(0.); float md=0., mw=0.;
        float mu=dot(rd,uSunDir);
        vec3 ph=vec3(mix(hg(mu,.72),hg(mu,-.2),.42), mix(hg(mu,.40),hg(mu,-.1),.4), .0796);
        for(float i=0.;i<N;i++){
          float x=(i+j)/N; float t=t0+len*x*(.25+.75*x); float dt=len/N*(.25+1.5*x);
          vec3 p=uCam+rd*t; float d=dens(p,true,t);
          if(d>.003){
            float od=0., s=16.; vec3 lp=p; for(int k=0;k<5;k++){ lp+=uSunDir*s; od+=dens(lp,k<2,t)*s; s*=1.75; }
            float low=1.-smoothstep(${LOW}-20.,${LOW}+90.,p.y); od*=mix(.030,.052,low); float h=(p.y-${LOW})/(HI-${LOW});
            float fld=smoothstep(field(p.xz).g-40.,field(p.xz).g+40.,p.y);
            vec3 L=uSunCol*fld*(exp(-od)*ph.x*2.3+exp(-od*.38)*ph.y*1.5+exp(-od*.11)*ph.z*.95)*(1.-.6*exp(-d*4.))*mix(.92,.50,low);
            vec3 am=mix(uSkyAmb*vec3(.15,.19,.24),uSkyAmb*vec3(.8,.92,1.),smoothstep(-.25,.8,h));
            float ex=exp(-d*.045*dt); vec3 S=L+am; C+=T*S*(1.-ex); md+=t*T*(1.-ex); mw+=T*(1.-ex); T*=ex; if(T<.012){ T=0.; break; }
          }
        }
        float al=1.-T; if(mw>0.){ vec3 p=uCam+rd*(md/mw); vec3 A0=aerial(vec3(0.),p), A1=aerial(vec3(1.),p)-A0; C=C*mix(A1,vec3(1.),.35)+A0*al*.6; }
        gl_FragColor=vec4(C,al);
      }`, cu);
    this.comp = fsMat(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uC,uDepth; uniform vec2 uLo;
      float lin(float z){ return 2.*2.*20000./(20002.-(z*2.-1.)*19998.); }
      void main(){ float d0=lin(texture(uDepth,vUv).r); vec2 b=floor(vUv*uLo-.5); vec4 s=vec4(0.); float w=0.; vec2 f=vUv*uLo-.5-b;
        for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++){ vec2 o=vec2(x,y); vec2 u=(b+o+.5)/uLo; float d=lin(texture(uDepth,u).r); vec2 k=max(vec2(0.),1.-abs(o-f)*.5); float ww=k.x*k.y/(.02+abs(d-d0)/d0); s+=texture(uC,u)*ww; w+=ww; }
        gl_FragColor=s/max(w,1e-5); }`, { uC: { value: null }, uDepth: { value: null }, uLo: { value: new THREE.Vector2() } });
    this.blur = fsMat(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uC,uDepth; uniform mat4 uRep; uniform float uAmt;${jetBall ? ` uniform vec4 uJet; uniform vec2 uTan;
      float near(vec2 u){ float d=80000./(20002.-(texture(uDepth,u).r*2.-1.)*19998.); return step(length(vec3((u*2.-1.)*uTan*d,-d)-uJet.xyz),uJet.w); }` : `
      float near(vec2 u){ return step(texture(uDepth,u).r,.9601); } // jet sits closer than ~50 m`}
      void main(){ vec4 c0=texture(uC,vUv); float z=texture(uDepth,vUv).r; if(uAmt<=0.||${jetBall ? 'near(vUv)>.5' : 'z<.9601'}){ gl_FragColor=c0; return; }
        vec4 p=uRep*vec4(vUv*2.-1.,z*2.-1.,1.); vec2 v=(vUv-(p.xy/p.w*.5+.5))*uAmt; float l=length(v*vec2(.5625,1.)); v*=min(1.,.085/max(l,1e-5));
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 s=c0.rgb; float w=1.;
        for(float i=0.;i<18.;i++){ vec2 u=vUv+v*((i+j)/18.-.5); float k=(1.-near(u))*step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.); s+=min(texture(uC,u).rgb,vec3(14.))*k; w+=k; }
        gl_FragColor=vec4(s/w,1.); }`, { uC: { value: null }, uDepth: { value: null }, uRep: this.rep, uAmt: { value: 0 }, ...(jetBall && { uJet: jetBall, uTan: { value: new THREE.Vector2(Math.tan(0.5411) * 0.5625, Math.tan(0.5411)) } }) }); // 62 degree lens, 9:16
    this.down = fsMat(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uC; uniform vec2 uPx; uniform float uFirst;
      vec3 S(vec2 o){ vec3 c=min(texture(uC,vUv+o*uPx).rgb,vec3(20.)); if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.8,2.4,l); c/=1.+l*.06; } return c; }
      void main(){ gl_FragColor=vec4(S(vec2(0.))*.25+(S(vec2(1.,1.))+S(vec2(-1.,1.))+S(vec2(1.,-1.))+S(vec2(-1.)))*.125+(S(vec2(2.,0.))+S(vec2(-2.,0.))+S(vec2(0.,2.))+S(vec2(0.,-2.)))*.0625,1.); }`, { uC: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.up = fsMat(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uC; uniform vec2 uPx;
      void main(){ vec3 s=texture(uC,vUv).rgb*4.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){ if(x==0&&y==0)continue; s+=texture(uC,vUv+vec2(x,y)*uPx).rgb*((x==0||y==0)?2.:1.); } gl_FragColor=vec4(s/16.*.85,1.); }`, { uC: { value: null }, uPx: { value: new THREE.Vector2() } }, { transparent: true, blending: THREE.AdditiveBlending });
    this.final = fsMat(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uC,uB; uniform float uBloom,uTone,uGrade,uT,uWet;
      vec2 drops(vec2 u, float s, float seed){ vec2 p=u*vec2(9.,16.)*s; float col=floor(p.x); p.y+=uT*(.12+.5*fract(sin(col*17.3+seed)*917.)); vec2 id=floor(p), f=fract(p)-.5; vec4 h=fract(sin(vec4(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3)),dot(id,vec2(419.2,371.9)),dot(id,vec2(97.3,157.1)))+seed)*43758.5453);
        if(h.w>uWet) return vec2(0.); float r=(.10+.24*h.z*h.z)*smoothstep(0.,.35,uWet-h.w+.12); vec2 d=(f-(h.xy-.5)*.5)/r; float l=dot(d,d); return l<1.?-d*sqrt(1.-l)*.055/s:vec2(0.); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 d=vUv-.5, q=vUv; if(uWet>0.) q+=drops(vUv,1.,3.)+drops(vUv,2.1,11.); float ca=uGrade*.0022*dot(d,d)*4.; vec3 c=texture(uC,q).rgb; if(uGrade>0.){ c.r=texture(uC,q+d*ca).r; c.b=texture(uC,q-d*ca).b; }
        c+=texture(uB,q).rgb*uBloom;
        if(uTone>.5){ c=aces(c*mix(.88,.74,uGrade)); }
        c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
        if(uGrade>0.){ float l=dot(c,vec3(.2126,.7152,.0722)); vec3 g=mix(vec3(l),c,1.1); g+=mix(vec3(-.022,.006,.032),vec3(.04,.006,-.035),smoothstep(.15,.7,l)); g=mix(g,g*g*(3.-2.*g),.5); g*=1.-dot(d*vec2(.9,1.),d*vec2(.9,1.))*.75; c=mix(c,g,uGrade); }
        if(uTone>.5) c+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*(.012+.018*uGrade);
        gl_FragColor=vec4(clamp(c,0.,1.),1.); }`, { uC: { value: null }, uB: { value: null }, uBloom: { value: 0 }, uTone: { value: 0 }, uGrade: { value: 0 }, uT: { value: 0 }, uWet: { value: 0 } });
    this.fxaa = fsMat(/* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uC; uniform vec2 uPx;
      float l(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
      void main(){ vec3 m=texture(uC,vUv).rgb; float M=l(m), a=l(texture(uC,vUv+vec2(-1.,-1.)*uPx).rgb), b=l(texture(uC,vUv+vec2(1.,-1.)*uPx).rgb), c=l(texture(uC,vUv+vec2(-1.,1.)*uPx).rgb), d=l(texture(uC,vUv+vec2(1.,1.)*uPx).rgb);
        float mn=min(M,min(min(a,b),min(c,d))), mx=max(M,max(max(a,b),max(c,d))); if(mx-mn<max(.04,mx*.09)){ gl_FragColor=vec4(m,1.); return; }
        vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float r=max((a+b+c+d)*.03125,.0078); g=clamp(g/(min(abs(g.x),abs(g.y))+r),-8.,8.)*uPx;
        vec3 A=.5*(texture(uC,vUv-g/6.).rgb+texture(uC,vUv+g/6.).rgb), B=A*.5+.25*(texture(uC,vUv-g*.5).rgb+texture(uC,vUv+g*.5).rgb); float q=l(B); gl_FragColor=vec4(q<mn||q>mx?A:B,1.); }`, { uC: { value: null }, uPx: { value: new THREE.Vector2() } });
    this.resize(w, h);
  }
  resize(w, h) {
    for (const t of this.all || []) t.dispose();
    this.w = w; this.h = h; const hf = { type: THREE.HalfFloatType, depthBuffer: false };
    this.A = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.B = new THREE.WebGLRenderTarget(w, h, hf); this.C = new THREE.WebGLRenderTarget(w >> 1, h >> 1, hf); this.D = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    this.M = [1, 2, 3, 4, 5, 6].map((i) => new THREE.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), hf));
    this.all = [this.A, this.B, this.C, this.D, ...this.M];
  }
  look(stage) {
    const l = stage >= 3 ? LOOK.dusk : LOOK.day;
    U.uSunDir.value.copy(l.dir); U.uSunCol.value.setRGB(...l.sun); U.uSkyAmb.value.setRGB(...l.sky); U.uGndAmb.value.setRGB(...l.gnd);
    U.uPBR.value = +(stage >= 2); U.uAtmo.value = +(stage >= 3); U.uClouds.value = +(stage >= 4);
    return l;
  }
  // x0..x1: fraction of the frame this look covers during a wipe
  render(stage, s, cam, x0, x1, blurAmt) {
    const { r, A, B, C, D, M, w, h } = this, a = Math.floor(x0 * w), b = Math.ceil(x1 * w); if (b <= a) return;
    for (const t of [A, B, C, D]) { const k = t.width / w; t.scissorTest = true; t.scissor.set(Math.max(0, Math.floor(a * k) - 2), 0, Math.ceil((b - a) * k) + 4, t.height); }
    r.autoClear = false; r.setRenderTarget(A); r.clear();
    if (stage === 0) r.render(s.toy, cam);
    else {
      r.render(s.world, cam);
      if (stage >= 4) {
        const u = this.cloud.uniforms; u.uDepth.value = A.depthTexture; this.inv.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); blit(r, this.cloud, C);
        const c = this.comp.uniforms; c.uC.value = C.texture; c.uDepth.value = A.depthTexture; c.uLo.value.set(C.width, C.height);
        blit(r, this.comp, B); // written to B first: A's depth cannot be sampled while A is bound
        const k = this.copy || (this.copy = fsMat('precision highp float; varying vec2 vUv; uniform sampler2D uC; void main(){ gl_FragColor=texture(uC,vUv); }', { uC: { value: null } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
        k.uniforms.uC.value = B.texture; blit(r, k, A);
      }
      r.setRenderTarget(A); r.render(s.jet, cam); if (stage >= 5) r.render(s.fx, cam);
    }
    let src = A;
    if (stage >= 6 && blurAmt > 0) { const u = this.blur.uniforms; u.uC.value = A.texture; u.uDepth.value = A.depthTexture; u.uAmt.value = blurAmt; blit(r, this.blur, B); src = B; }
    const bloom = [0, 0, 0, 0.1, 0.12, 0.22, 0.3][stage];
    if (bloom) {
      let p = src; for (let i = 0; i < M.length; i++) { const u = this.down.uniforms; u.uC.value = p.texture; u.uPx.value.set(1 / p.width, 1 / p.height); u.uFirst.value = +(i === 0); blit(r, this.down, M[i]); p = M[i]; }
      for (let i = M.length - 1; i > 0; i--) { const u = this.up.uniforms; u.uC.value = M[i].texture; u.uPx.value.set(1 / M[i].width, 1 / M[i].height); blit(r, this.up, M[i - 1]); }
    }
    const f = this.final.uniforms; f.uC.value = src.texture; f.uB.value = M[0].texture; f.uBloom.value = bloom; f.uTone.value = +(stage >= 3); f.uGrade.value = +(stage >= 6); f.uWet.value = stage >= 6 ? this.wet || 0 : 0; f.uT.value = U.uTime.value; blit(r, this.final, D);
    r.setScissorTest(true); r.setScissor(a, 0, b - a, h); this.fxaa.uniforms.uC.value = D.texture; this.fxaa.uniforms.uPx.value.set(1 / w, 1 / h); blit(r, this.fxaa, null);
  }
}
