// util.js — asset loading and the GLSL every surface shares.
import * as THREE from '../../vendor/three.module.min.js';
export { THREE };

const base = new URL('../../assets/', import.meta.url).href;
export const assetUrl = (n) => base + n;

/** Load an image off the main thread where possible. */
async function bitmap(name) {
  const r = await fetch(assetUrl(name));
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const blob = await r.blob();
  if (self.createImageBitmap) {
    try {
      return await createImageBitmap(blob, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    } catch {
      /* older Safari: options unsupported */
    }
  }
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  await img.decode();
  return img;
}
const cache = new Map();
export function texture(
  name,
  { srgb = false, repeat = true, mips = true, aniso = 4, red = false, clampY = false, filter = null } = {},
) {
  if (cache.has(name)) return cache.get(name);
  const p = bitmap(name).then((img) => {
    const t = new THREE.Texture(img);
    t.flipY = false;
    t.premultiplyAlpha = false;
    t.unpackAlignment = 1;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.wrapT = repeat && !clampY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.generateMipmaps = mips;
    t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = mips ? aniso : 1;
    if (red) t.format = THREE.RedFormat;
    t.needsUpdate = true;
    return t;
  });
  cache.set(name, p);
  return p;
}
export function drop(name) {
  const p = cache.get(name);
  if (p) {
    cache.delete(name);
    p.then((t) => {
      t.image?.close?.();
      t.dispose();
    }).catch(() => {});
  }
}
/** Binary data travels as base64 inside JSON, because some hosts refuse unknown file types. */
export async function packed(name) {
  const r = await fetch(assetUrl(name));
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const j = await r.json(),
    s = atob(j.b),
    u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return { bin: u.buffer, m: j.m };
}

/** Packed prop meshes: quantised position + baked occlusion, normal, uv. */
export async function props() {
  const { bin, m: man } = await packed('props.json'),
    out = {};
  for (const [k, m] of Object.entries(man)) {
    const g = new THREE.BufferGeometry(),
      p = new Uint16Array(bin, m.p, m.v * 4),
      P = new Float32Array(m.v * 3),
      A = new Float32Array(m.v),
      r = new Int8Array(bin, m.r, m.v * 4),
      N = new Float32Array(m.v * 3),
      t = new Uint16Array(bin, m.t, m.v * 2),
      U = new Float32Array(m.v * 2);
    for (let i = 0; i < m.v; i++) {
      for (let j = 0; j < 3; j++) {
        P[i * 3 + j] = (p[i * 4 + j] / 65535) * m.s + m.o[j];
        N[i * 3 + j] = r[i * 4 + j] / 127;
      }
      A[i] = p[i * 4 + 3] / 65535;
      U[i * 2] = (t[i * 2] / 65535) * m.u[2] + m.u[0];
      U[i * 2 + 1] = 1 - ((t[i * 2 + 1] / 65535) * m.u[2] + m.u[1]);
    }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    g.setAttribute('ao', new THREE.BufferAttribute(A, 1));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, m.i, m.n), 1));
    g.computeBoundingSphere();
    g.userData.dims = m.d;
    out[k] = g;
  }
  return out;
}

/* ---------- maths that is defined everywhere ---------- */
// GLSL leaves pow() of a negative, smoothstep() with swapped edges and normalize() of nothing undefined. Desktop chips forgive
// it, many phone chips answer NaN, and one NaN pixel grows into a black square as soon as the lens blurs it. So every shader in
// the game is built through Shader, which swaps those calls for versions with a real answer for every input.
const SAFE = /* glsl */ `
precision highp float;
precision highp int;
float sq(float x) { return x*x; }
float s_pow(float x,float y) { return pow(max(x,1e-6),y); }
vec2 s_pow(vec2 x,vec2 y) { return pow(max(x,vec2(1e-6)),y); }
vec3 s_pow(vec3 x,vec3 y) { return pow(max(x,vec3(1e-6)),y); }
float s_step(float a,float b,float x) {
  float d=b-a;
  d=abs(d)<1e-6?1e-6:d;
  float t=clamp((x-a)/d,0.,1.);
  return t*t*(3.-2.*t);
}
vec2 s_norm(vec2 v) { return v*inversesqrt(max(dot(v,v),1e-12)); }
vec3 s_norm(vec3 v) { return v*inversesqrt(max(dot(v,v),1e-12)); }
float s_sqrt(float x) { return sqrt(max(x,0.)); }
float s_atan(float y,float x) { return atan(y,abs(x)+abs(y)<1e-8?1e-8:x); }
float s_asin(float x) { return asin(clamp(x,-1.,1.)); }
float s_fin(float x) { return x>=0.?(x<80.?x:80.):0.; }
vec3 clean(vec3 c) { return vec3(s_fin(c.r),s_fin(c.g),s_fin(c.b)); }
vec4 clean(vec4 c) { return vec4(clean(c.rgb),c.a>=0.?(c.a<=1.?c.a:1.):0.); }
`,
  SWAP = { pow: 's_pow', smoothstep: 's_step', normalize: 's_norm', sqrt: 's_sqrt', atan: 's_atan', asin: 's_asin' },
  done = new Map();
export function safe(src) {
  let t = done.get(src);
  if (!t) {
    t = SAFE + src.replace(/\b(pow|smoothstep|normalize|sqrt|atan|asin)\(/g, (m, k) => SWAP[k] + '(');
    done.set(src, t);
  }
  return t;
}
export class Shader extends THREE.RawShaderMaterial {
  constructor(o) {
    super({ glslVersion: THREE.GLSL3, ...o, vertexShader: safe(o.vertexShader), fragmentShader: safe(o.fragmentShader) });
  }
}

/* ---------- shared lighting ---------- */
export const QUALITY = {
  high: {
    name: 'high',
    NF: 8,
    NS: 2,
    NC: 10,
    bed: 256,
    dof: 34,
    grass: 7600,
    sparks: 1100,
    scale: 1.0,
    maxPixels: 2.6e6,
    msaa: 4,
    aniso: 8,
    steps: 14,
  },
  mid: {
    name: 'mid',
    NF: 6,
    NS: 1,
    NC: 8,
    bed: 208,
    dof: 22,
    grass: 4200,
    sparks: 700,
    scale: 1.0,
    maxPixels: 1.5e6,
    msaa: 0,
    aniso: 4,
    steps: 11,
  },
  low: {
    name: 'low',
    NF: 4,
    NS: 1,
    NC: 6,
    bed: 144,
    dof: 0,
    grass: 1500,
    sparks: 320,
    scale: 0.8,
    maxPixels: 0.62e6,
    msaa: 0,
    aniso: 2,
    steps: 0,
  },
};
/** One white or black pixel, for samplers that have nothing to show yet. */
export const plain = (v) => {
  const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
};
export function sharedUniforms(q) {
  const arr = (n, f) => Array.from({ length: n }, f);
  return {
    uTime: { value: 0 },
    uHeat: { value: 0.84 },
    uAsh: { value: 0 },
    uBedR: { value: 3.12 },
    uDrift: { value: new THREE.Vector3() },
    uPix: { value: 0.002 },
    uMe: { value: new THREE.Vector3(0, 0, -99) },
    uRain: { value: 0 },
    uGust: { value: new THREE.Vector3() },
    uWet: { value: 0 },
    uFrost: { value: 0 },
    uFl: { value: arr(q.NF, () => new THREE.Vector4(0, -9, 0, 0)) },
    uFlC: { value: arr(q.NF, () => new THREE.Vector3(1, 0.42, 0.12)) },
    uCapA: { value: arr(q.NC, () => new THREE.Vector4(0, -50, 0, 0.01)) },
    uCapB: { value: arr(q.NC, () => new THREE.Vector4(1, -50, 0, 0)) },
    uRing: { value: arr(3, () => new THREE.Vector4(0, 0, 9, 0)) },
    uMoonD: { value: new THREE.Vector3(-0.4, 0.7, -0.5).normalize() },
    uMoonC: { value: new THREE.Color(0.1, 0.16, 0.2) },
    uSky: { value: new THREE.Color(0.02, 0.04, 0.05) },
    uGnd: { value: new THREE.Color(0.01, 0.012, 0.01) },
    uFog: { value: new THREE.Color(0.02, 0.05, 0.06) },
    uFogS: { value: new THREE.Color(0.02, 0.05, 0.06) },
    uFogD: { value: 0.06 },
    uEmber: { value: new THREE.Color(1.0, 0.315, 0.082) },
    uFlash: { value: 0 },
    uRim: { value: 1 },
    tNoise: { value: null },
    tChar: { value: null },
    tSun: { value: plain(255) },
    uShade: { value: 0 },
    uTall: { value: 2.4 },
  };
}
export const defines = (q) => ({ NF: q.NF, NS: q.NS, NC: q.NC });

/** Haze lit from behind: warm towards the low sun, cool everywhere else. At night both colours are the same. */
export const HAZE = 'vec3 haze(vec3 d){ float s=max(dot(d,uMoonD),0.); s*=s; s*=s; return mix(uFog,uFogS,uShade*s*s); }\n';
export const COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform float uTime, uHeat, uAsh, uBedR, uWet, uRain, uFrost, uFogD, uFlash, uRim;
uniform vec3 uDrift, uGust, uMoonD, uMoonC, uSky, uGnd, uFog, uFogS, uEmber;
uniform vec4 uFl[NF];
uniform vec3 uFlC[NF];
uniform vec4 uCapA[NC];
uniform vec4 uCapB[NC];
uniform vec4 uRing[3];
uniform sampler2D tNoise, tChar, tSun;
uniform float uShade, uTall;
// tSun: what the low sun reaches, baked per scene
float sat(float x) { return clamp(x,0.,1.); }
vec3 sat3(vec3 x) { return clamp(x,0.,1.); }
float h11(float p) {
  p=fract(p*.1031);
  p*=p+33.33;
  p*=p+p;
  return fract(p);
}
float h21(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
// glowing carbon: deep red, orange, then yellow-white
vec3 ember(float x) {
  x=clamp(x,0.,3.2);
  float i=x*x*(.55+.95*x), h=min(x,1.38), g=h*h;
  return vec3(1.,.105+.40*g,.010+.20*g*g)*i;
}
float capShadow(vec3 ro, vec3 rd, float tmax, vec3 a, vec3 b, float r, float k) {
  vec3 ba=b-a, oa=ro-a;
  float oad=dot(oa,rd), dba=dot(rd,ba), baba=dot(ba,ba), oaba=dot(oa,ba), den=max(baba-dba*dba,1e-4);
  float t=max((-oad*baba+dba*oaba)/den,1e-3), h=clamp((oaba-oad*dba)/den,0.,1.);
  if(t>tmax) return 1.;
  float d=length(a+ba*h-(ro+rd*t))-r;
  float s=clamp(k*d/t+.5,0.,1.);
  return s*s*(3.-2.*s);
}
float capAO(vec3 p, vec3 n, vec3 a, vec3 b, float r) {
  vec3 ba=b-a, pa=p-a;
  float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-5),0.,1.);
  vec3 d=pa-h*ba;
  float l=length(d);
  float o=max(0.,dot(-d,n))*r*r/(l*l*l+1e-4);
  return 1.-sat(o);
}
float fireShadow(vec3 p, vec3 L, float d, float skip) {
  float s=1.;
  if(dot(p.xz,p.xz)>42.) return s;
  for(int i=0;i<NC;i++) {
    if(uCapB[i].w<=0.||float(i)==skip) continue;
    s=min(s,mix(1.,capShadow(p,L,d-.12,uCapA[i].xyz,uCapB[i].xyz,uCapA[i].w,1.0+d*.55),uCapB[i].w));
  }
  return s;
}
float contactAO(vec3 p, vec3 n, float skip) {
  float s=1.;
  if(dot(p.xz,p.xz)>30.) return s;
  for(int i=0;i<NC;i++) {
    if(uCapB[i].w<=0.||float(i)==skip) continue;
    s*=mix(1.,capAO(p,n,uCapA[i].xyz,uCapB[i].xyz,uCapA[i].w),uCapB[i].w);
  }
  return s;
}
vec3 bedLight(vec3 p, vec3 n) {
  float r=length(p.xz), h=max(p.y-.12,0.), in_=smoothstep(uBedR+.15,uBedR-.55,r);
  vec2 dir=-p.xz/max(r,1e-3);
  float side=max(0.,dot(n,normalize(vec3(dir.x,-.28,dir.y)))), d=max(0.,r-uBedR);
  float e=in_*((.5-.5*n.y)*1.05/(1.+h*.85)+.055/(1.+h))+(1.-in_)*(side*1.05+.12*max(0.,.6+.4*n.y))/(1.+d*d*.085+d*.34+h*h*.10);
  return uEmber*e;
}
float gRim=1.;
// how strongly back light catches the edges
float gSun=1.;
// how much moon or low sun reaches this point: the ground reads it from its baked map
// the whole fire as one soft lamp above the bed: it warms trunks, leaves, drifts and walls out to the edge of the clearing
vec3 hearth(vec3 p, vec3 n, float wrap) {
  vec3 L=vec3(0.,1.25,0.)-p;
  float q=dot(L,L);
  return vec3(1.,.47,.175)*uEmber.r*uHeat*sat((dot(n,L)*inversesqrt(q+1e-4)+wrap)/(1.+wrap))*17./(q+22.);
}
// moonlight falls everywhere the baked map allows; the sun is also stopped by trees, rocks and the logs themselves
float direct(vec3 p, vec3 n, float skip) {
  float s=gSun;
  if(uShade<.5) return s;
  float r2=dot(p.xz,p.xz);
  s*=mix(1.,texture(tSun,p.xz/34.+.5).r,sat((uTall-p.y)/(uTall*.7))*smoothstep(270.,210.,r2));
  if(r2<24.&&s>.02) for(int i=0;i<NC;i++) {
    if(uCapB[i].w<=0.||float(i)==skip) continue;
    s=min(s,mix(1.,capShadow(p+n*.02,uMoonD,4.5,uCapA[i].xyz,uCapB[i].xyz,uCapA[i].w,5.),uCapB[i].w));
  }
  return s;
}
struct Surf {
  vec3 alb;
  float rough;
  float f0;
  float ao;
  float wrap;
  float skip;
}
;
vec3 lit(vec3 p, vec3 n, vec3 v, Surf s) {
  float ao=s.ao*mix(1.,contactAO(p,n,s.skip),.85), sun_=direct(p,n,s.skip);
  vec3 c=s.alb*ao*(mix(uGnd,uSky,n.y*.5+.5)+uMoonC*sun_*sat(dot(n,uMoonD)*.92+.08)*(1.+uFlash*9.)+uSky*uFlash*7.);
  c+=s.alb*bedLight(p,n)*mix(1.,ao,.5);
  float a2=s.rough*s.rough;
  a2*=a2;
  vec3 hm=normalize(uMoonD+v);
  float nm=sat(dot(n,hm)), dm=min(a2/(3.1416*sq(nm*nm*(a2-1.)+1.)+1e-7),4e3);
  c+=uMoonC*sun_*s.f0*dm*.35*sat(dot(n,uMoonD))*(1.+uFlash*6.)*ao;
  float rm=1.-sat(dot(n,v));
  rm*=rm*rm;
  c+=uMoonC*sun_*rm*sat(.45-.75*dot(v,uMoonD))*(.14+s.alb*1.6)*ao*uRim*gRim*(1.+uFlash*5.);
  // back light catches the edges
  for(int i=0;i<NF;i++) {
    float w=uFl[i].w;
    if(w<=0.) continue;
    vec3 L=uFl[i].xyz-p;
    float d2=max(dot(L,L),1e-4), d=sqrt(d2);
    L/=d;
    float nl=dot(n,L);
    float df=sat((nl+s.wrap)/(1.+s.wrap));
    if(df<=0.) continue;
    float at=w/(d2+.16);
    if(i<NS) at*=fireShadow(p+n*.012,L,d,s.skip);
    vec3 h=normalize(L+v);
    float nh=sat(dot(n,h)), D=min(a2/(3.1416*sq(nh*nh*(a2-1.)+1.)+1e-7),4e3), F=s.f0+(1.-s.f0)*pow(1.-sat(dot(h,v)),5.);
    c+=uFlC[i]*ao*(at*s.alb*df+min(at,2.2)*min(F*D*.25,2.4)*sat(nl));
  }
  return c;
}
${HAZE}vec3 fogged(vec3 c, vec3 p, vec3 cam) {
  float d=length(p-cam);
  float f=1.-exp(-pow(d*uFogD,1.55));
  f*=mix(1.,.55,sat(p.y*.12));
  vec3 g=haze((p-cam)/max(d,1e-3))*(1.+uFlash*2.5)+uEmber*.045*uHeat*exp(-max(0.,length(p.xz)-uBedR)*.28);
  return mix(c,g,sat(f));
}
vec3 nrm(vec3 t) { return vec3(t.xy*2.-1.,max(.05,t.z*2.-1.)); }
`;
/** Vertex prelude for ordinary meshes. */
export const VERT = /* glsl */ `
in vec3 position;
in vec3 normal;
in vec2 uv;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform vec3 cameraPosition;
out vec3 vP, vN;
out vec2 vUv;
`;
