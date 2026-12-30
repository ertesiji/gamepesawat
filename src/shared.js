// Shared uniforms + GLSL used by every world shader (light, sky, haze, river shape).
import * as THREE from 'three';
import { L, L0 } from './flight.js';
import { GAP, RIVER, WIDTH } from './script.js';

// nearest noise size that repeats exactly once per world length, so there is no seam
export const snap = (cell) => (L / Math.round(L / cell)).toFixed(5);
const glWaves = (list) => list.map(([a, n, p]) => `${a.toFixed(1)}*sin(${n.toFixed(1)}*K*${GAP ? 'course(z)' : 'z'}+${p.toFixed(2)})`).join('+');

export const SUN = new THREE.Vector3(0.36, 0.265, -0.9).normalize();
export const DAY = new THREE.Vector3(0.35, 0.8, 0.45).normalize();

const u = (value) => ({ value });
export const U = {
  uTime: u(0), uCam: u(new THREE.Vector3()), uSunDir: u(DAY.clone()), uSunCol: u(new THREE.Color()),
  uSkyAmb: u(new THREE.Color()), uGndAmb: u(new THREE.Color()),
  uPBR: u(0), uAtmo: u(0), uClouds: u(0),
  uSky: u(null), uRock: u(null), uWave: u(null), uNoise: u(null), uField: u(null),
  uFalls: u([]),
};

export const COMMON = /* glsl */ `
precision highp float; precision highp sampler3D;
uniform float uTime, uPBR, uAtmo, uClouds;
uniform vec3 uCam, uSunDir, uSunCol, uSkyAmb, uGndAmb;
uniform sampler2D uSky, uRock, uWave, uField;
uniform sampler3D uNoise;
#define PI 3.14159265
const float K = ${((Math.PI * 2) / L0).toFixed(10)};${GAP ? `
float course(float z){ float q=mod(-z,${L}.); return ${GAP.add}.*smoothstep(${GAP.at}.,${GAP.at + GAP.len}.,q)-q; }
float calmSun(float z){ float q=mod(-z,${L}.); return 1.-.6*smoothstep(${GAP.at}.,${GAP.at + 500}.,q)*(1.-smoothstep(${GAP.at + GAP.len - 300}.,${GAP.at + GAP.len + 200}.,q)); }` : ''}
float riverX(float z){ return ${glWaves(RIVER)}; }
float riverW(float z){ return 190.+${glWaves(WIDTH)}; }
float sat(float x){ return clamp(x,0.,1.); }
vec2 skyUV(vec3 d){
  float v = asin(clamp(d.y,-1.,1.))/(PI*.5);
  return vec2(atan(d.x,-d.z)/(2.*PI)+.5, .5+.5*sign(v)*sqrt(abs(v)));
}
vec3 flatSky(vec3 d){
  float h = sat(d.y*1.7+.02);
  return mix(vec3(.30,.43,.50), vec3(.062,.145,.205), pow(h,.55));
}
vec3 skyCol(vec3 d){
  if(uAtmo<.5) return flatSky(d);
  return textureLod(uSky, skyUV(d), 0.).rgb;
}
// field texture: r = terrain height, g = height below which the sun is blocked
vec2 field(vec2 xz){ return texture(uField, vec2(xz.x/5200.+.5, xz.y/${L}.)).rg; }
float cover(vec2 xz){
  float a = texture(uNoise, vec3(xz.x/3600., .37, xz.y/${snap(3600)})).b;
  float b = texture(uNoise, vec3(xz.x/1440.+.3, .71, xz.y/${snap(1440)})).b;
  return a*.65+b*.35;
}
float sunVis(vec3 p){
  if(uAtmo<.5) return 1.;
  float s = field(p.xz).g;
  float v = smoothstep(s-14., s+22., p.y);
  if(uClouds>.5 && p.y<620.){
    vec2 q = p.xz + uSunDir.xz/uSunDir.y*(620.-p.y);
    v *= mix(1., .4, smoothstep(.53,.62,cover(q)));
  }
  return v;
}
// aerial perspective: light lost on the way + sky light gained
vec3 aerial(vec3 c, vec3 p){
  vec3 rd = p-uCam; float d = length(rd); rd/=d;
  if(uAtmo<.5) return mix(c, vec3(.27,.39,.46), (1.-exp(-d*.000085))*.85);
  float h0=uCam.y/650., h1=max(p.y,0.)/650.;
  float dh = h1-h0;
  float avg = abs(dh)<.01 ? exp(-h0) : (exp(-h0)-exp(-h1))/dh;
  vec3 tr = exp(-d*avg*vec3(1.55,1.95,2.7)*.72e-4);
  vec3 fd = normalize(vec3(rd.x, .055+max(rd.y,0.)*.6, rd.z));
  vec3 ins = textureLod(uSky, skyUV(fd), 0.).rgb;
  float mu = dot(rd,uSunDir);
  ins = min(ins, vec3(2.2)) * mix(vec3(.55,.68,.95), vec3(1.), sat(mu*.6+.45));
  return c*tr + ins*(1.-tr)*.8;
}
vec3 light(vec3 p, vec3 n, vec3 alb, float vis){
  float nl = max(dot(n,uSunDir),0.);
  vec3 amb = mix(uGndAmb, uSkyAmb, n.y*.5+.5);
  return alb*(uSunCol*nl*vis + amb);
}
`;

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
quad.frustumCulled = false;
const qs = new THREE.Scene(); qs.add(quad);
const qc = new THREE.Camera();
export const FSV = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export function blit(r, mat, target, layer) {
  quad.material = mat;
  r.setRenderTarget(target, layer);
  r.render(qs, qc);
}
export const fsMat = (fragmentShader, uniforms = {}, extra = {}) => new THREE.ShaderMaterial({
  vertexShader: FSV, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra,
});
export const worldMat = (o) => new THREE.ShaderMaterial({
  ...o, uniforms: { ...U, ...(o.uniforms || {}) },
  vertexShader: COMMON + o.vertexShader, fragmentShader: COMMON + o.fragmentShader,
});
