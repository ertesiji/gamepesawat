// All textures are generated on the GPU at start-up; nothing is loaded from disk.
import * as THREE from 'three';
import { U, SUN, blit, fsMat } from './shared.js';

const HASH = /* glsl */ `
precision highp float; precision highp sampler3D;
varying vec2 vUv;
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h3(vec3 p, float per){ ivec3 i=ivec3(mod(p,per)); return vec3(pcg(uvec3(i)+uvec3(per*7.)))/4294967295.; }
float worley(vec3 p, float per){
  p*=per; vec3 i=floor(p), f=p-i; float d=1.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 o=vec3(x,y,z); vec3 r=o+h3(i+o,per)-f; d=min(d,dot(r,r)); }
  return 1.-sqrt(d);
}
float perlin(vec3 p, float per){
  p*=per; vec3 i=floor(p), f=p-i, w=f*f*f*(f*(f*6.-15.)+10.); float r=0.;
  for(int k=0;k<8;k++){ vec3 o=vec3(k&1,(k>>1)&1,(k>>2)&1);
    vec3 g=h3(i+o,per)*2.-1.; vec3 m=mix(1.-w,w,o); r+=dot(g,f-o)*m.x*m.y*m.z; }
  return r;
}
float fbm(vec3 p, float per){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*perlin(p,per); per*=2.; a*=.5; } return s; }
`;

export function makeTextures(r) {
  // --- 3D cloud / smoke noise
  const S = 128;
  const n3 = new THREE.WebGL3DRenderTarget(S, S, S, { depthBuffer: false });
  Object.assign(n3.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const m3 = fsMat(HASH + /* glsl */ `
    uniform float uZ;
    void main(){ vec3 p=vec3(vUv,uZ);
      float w=worley(p,4.)*.625+worley(p,8.)*.25+worley(p,16.)*.125;
      float pf=clamp(fbm(p,4.)*.9+.5,0.,1.);
      float pw=clamp((pf-(-1.+w))/(1.-(-1.+w)),0.,1.);
      float d=worley(p,8.)*.6+worley(p,16.)*.27+worley(p,32.)*.13;
      gl_FragColor=vec4(clamp((pw-.45)*2.1,0.,1.), d, clamp(fbm(p,2.)*1.1+.5,0.,1.), clamp(fbm(p,12.)*1.2+.5,0.,1.));
    }`, { uZ: { value: 0 } });
  for (let i = 0; i < S; i++) { m3.uniforms.uZ.value = (i + 0.5) / S; blit(r, m3, n3, i); }
  U.uNoise.value = n3.texture;

  const rt2 = (w, h, o = {}) => {
    const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, ...o });
    t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping;
    t.texture.anisotropy = 8;
    return t;
  };
  // --- rock: normal.xy, height, tone
  const rock = rt2(1024, 1024);
  blit(r, fsMat(HASH + /* glsl */ `
    float H(vec2 u){
      vec2 w = u + vec2(fbm(vec3(u,.2),4.), fbm(vec3(u,.7),4.))*.09;
      float rid = 0., a=.5, per=5.;
      for(int i=0;i<5;i++){ rid += a*(1.-abs(perlin(vec3(w,.13*float(i+1)),per))*2.6); per*=2.; a*=.52; }
      float cr = worley(vec3(w,.4),9.);
      return rid*.62 + smoothstep(.2,.75,cr)*.34 + fbm(vec3(u,.9),32.)*.25;
    }
    void main(){ float e=1./1024.; float h=H(vUv), hx=H(vUv+vec2(e,0)), hy=H(vUv+vec2(0,e));
      vec3 n=normalize(vec3((h-hx)*26.,(h-hy)*26.,1.));
      gl_FragColor=vec4(n.xy*.5+.5, clamp(h*.85,0.,1.), clamp(fbm(vec3(vUv,.5),3.)*1.3+.5,0.,1.)); }`), rock);
  U.uRock.value = rock.texture;

  // --- water normals from a directional wave spectrum
  const wave = rt2(1024, 1024);
  blit(r, fsMat(HASH + /* glsl */ `
    void main(){ vec2 g=vec2(0.); float h=0.;
      for(int i=0;i<64;i++){ vec3 q=h3(vec3(float(i),3.,9.),997.);
        float k=2.+pow(q.x,1.7)*52.; float a=(q.y-.5)*2.4+.7;
        vec2 kv=floor(vec2(cos(a),sin(a))*k+.5); float am=1./(6.+pow(length(kv),1.12));
        float ph=dot(kv,vUv)*6.28318+q.z*6.28318; float s=sin(ph);
        g+=kv*cos(ph)*am*(.6+.4*s); h+=s*am; }
      g*=.035; g+=vec2(perlin(vec3(vUv,.3),64.),perlin(vec3(vUv,.8),64.))*.16;
      gl_FragColor=vec4(clamp(g*.5+.5,0.,1.), clamp(h*.5+.5,0.,1.), clamp(fbm(vec3(vUv,.35),6.)+.5,0.,1.)); }`), wave);
  U.uWave.value = wave.texture;

  // --- sky: single-scattering Rayleigh + Mie integrated once into a lookup texture
  const sky = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false });
  sky.texture.wrapS = THREE.RepeatWrapping;
  blit(r, fsMat(/* glsl */ `
    precision highp float; varying vec2 vUv; uniform vec3 uSun;
    #define PI 3.14159265
    const float RE=6360e3, RA=6440e3; const vec3 BR=vec3(5.8,13.5,33.1)*1e-6; const float BM=16e-6;
    float hit(vec3 o, vec3 d, float R){ float b=dot(o,d), c=dot(o,o)-R*R, q=b*b-c; return q<0.?-1.:-b+sqrt(q); }
    void main(){
      float v=(vUv.y-.5)*2.; float el=sign(v)*v*v*PI*.5; el=max(el,.004);
      float az=(vUv.x-.5)*2.*PI; vec3 d=vec3(sin(az)*cos(el), sin(el), -cos(az)*cos(el));
      // light the air with a lower sun than the one that lights the ground: gives the golden horizon
      vec3 s=normalize(vec3(uSun.x, .075, uSun.z));
      vec3 o=vec3(0.,RE+300.,0.); float D=hit(o,d,RA), dt=D/40.; vec3 R=vec3(0.),M=vec3(0.); float oR=0.,oM=0.,oO=0.;
      for(int i=0;i<40;i++){ vec3 p=o+d*(float(i)+.5)*dt; float h=length(p)-RE;
        float dR=exp(-h/8000.)*dt, dM=exp(-h/1400.)*dt; oR+=dR; oM+=dM; float dO=max(0.,1.-abs(h-25000.)/15000.)*dt; oO+=dO;
        float LD=hit(p,s,RA), lt=LD/10., lR=0.,lM=0.,lO=0.;
        for(int j=0;j<10;j++){ float lh=length(p+s*(float(j)+.5)*lt)-RE; lR+=exp(-lh/8000.)*lt; lM+=exp(-lh/1400.)*lt; lO+=max(0.,1.-abs(lh-25000.)/15000.)*lt; }
        vec3 at=exp(-(BR*(oR+lR)+BM*1.1*(oM+lM)*.55+vec3(.65,1.88,.085)*.8e-6*(oO+lO))); R+=dR*at; M+=dM*at; }
      float mu=dot(d,normalize(uSun)), g=.72;
      float pR=3./(16.*PI)*(1.+mu*mu), pM=3./(8.*PI)*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
      vec3 c=(R*BR*pR*1.25+M*BM*pM*.40)*12.;
      c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(1.36,.93,.66),.62*exp(-el*1.7)); // warm the horizon
      c += vec3(.018,.040,.080)*(1.-.5*exp(-el*3.));       // multiple-scatter fill
      gl_FragColor=vec4(c,1.); }`, { uSun: { value: SUN } }), sky);
  U.uSky.value = sky.texture;
  r.setRenderTarget(null);
}
