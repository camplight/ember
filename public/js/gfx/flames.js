// flames.js — every guest is the same upright flame, played from a 3D fluid simulation and bent, grown and coloured live.
import { Shader, THREE, texture } from './util.js';

export const MAX_FLAMES = 32,
  MAX_PUFFS = 110;
const FRAMES = 64;
const VS = /* glsl */ `
precision highp float;
in vec3 position;
in vec3 iPos;
in vec4 iBox, iLean, iLook, iMix;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 cameraPosition;
uniform float uTime;
out vec2 vUv;
out vec4 vLook, vMix;
out float vZ, vY;
void main() {
  float h=position.y, x=position.x;
  vec3 to=cameraPosition-iPos;
  vec3 f=normalize(vec3(to.x,0.,to.z)), r=vec3(f.z,0.,-f.x);
  vec3 cu=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vec3 up=normalize(mix(vec3(0.,1.,0.),cu,.42));
  float b=pow(h,1.55), sw=sin(uTime*2.1+iLook.x*9.+h*2.4)*.035*h*iBox.y;
  vec3 p=iPos+r*(x*iBox.x+sw)+up*(h*iBox.y-.045)+vec3(iLean.x,-dot(iLean.xy,iLean.xy)*.22,iLean.y)*b;
  p+=normalize(to)*iBox.z;
  vUv=vec2(x+.5,1.-h);
  vLook=iLook;
  vMix=iMix;
  vec4 e=viewMatrix*vec4(p,1.);
  vZ=-e.z;
  vY=h;
  gl_Position=projectionMatrix*e;
}
`;
export const FIRE = /* glsl */ `
vec3 fire(float I, float gold, float cool) {
  vec3 c=vec3(I*3.05,pow(I,1.46)*1.72,pow(I,2.55)*.92);
  I=min(I,2.4);
  vec3 g=vec3(I*2.45,pow(I,1.25)*1.58,pow(I,1.95)*.82);
  c=mix(c,g,gold);
  return c*mix(vec3(1.),vec3(.92,.60,.42),cool);
}
`;
const FS = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
in vec4 vLook, vMix;
in float vZ, vY;
out vec4 o;
uniform sampler2D tFlame, tMv, tDepth, tNoise;
uniform vec2 uRes, uNF;
uniform float uTime;
${FIRE} float lin(float d) { return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
vec2 cell(float f, vec2 uv) {
  f=mod(f,64.);
  float c=mod(f,8.), r=floor(f/8.);
  return (vec2(c,r)+clamp(uv,vec2(.006,.003),vec2(.994,.997)))/8.;
}
void main() {
  float fr=vLook.x*64.+vMix.x, f0=floor(fr), k=fr-f0;
  vec2 uv=vUv;
  // fine flicker the simulation is too coarse to hold
  float up=1.-uv.y;
  vec2 q=vec2(uv.x*.55+vLook.x,uv.y*.95+uTime*.55);
  uv+=(texture(tNoise,q).rg-.5)*vec2(.055,.030)*smoothstep(.05,.7,up);
  uv.x=(uv.x-.5)*mix(1.,.80,vLook.y)+.5;
  vec2 m0=(texture(tMv,cell(f0,uv)).rg*255.-128.)/127.*24./vec2(160.,416.),
      m1=(texture(tMv,cell(f0+1.,uv)).rg*255.-128.)/127.*24./vec2(160.,416.);
  float a=textureLod(tFlame,cell(f0,uv-m0*k),vMix.z).r, b=textureLod(tFlame,cell(f0+1.,uv+m1*(1.-k)),vMix.z).r;
  float e=mix(a,b,k);
  float I=e*e*1.95*vLook.z;
  I*=smoothstep(.0,.13,up)*mix(1.,.72,smoothstep(.0,.35,up)*(1.-vLook.y));
  I=mix(I,pow(I,.92)*1.02,vLook.y);
  vec3 c=fire(I,vLook.y,vLook.w)*vMix.y;
  c+=vec3(.02,.08,.34)*e*exp(-sq((up-.10)/.045))*(1.-vLook.y)*.34*vMix.y;
  float sz=lin(texture(tDepth,gl_FragCoord.xy/uRes).r), soft=smoothstep(-.10,.20,sz-vZ+.10*(1.-up));
  o=clean(vec4(c*soft,(1.-exp(-I*.85))*soft*.62*vMix.y));
}
`;
const GLOW_FS = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
in vec4 vLook, vMix;
in float vZ, vY;
out vec4 o;
uniform sampler2D tDepth;
uniform vec2 uRes, uNF;
uniform float uMist;
float lin(float d) { return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
void main() {
  vec2 p=vUv*2.-1.;
  float r=length(p*vec2(1.,.92));
  float g=exp(-r*r*3.6)-.0273;
  if(g<=0.) discard;
  float sz=lin(texture(tDepth,gl_FragCoord.xy/uRes).r);
  g*=smoothstep(-.6,.9,sz-vZ);
  vec3 c=mix(vec3(1.,.36,.09),vec3(.95,.56,.22),vLook.y);
  o=clean(vec4(c*g*g*vLook.z*uMist*vMix.y,0.));
}
`;
const PUFF_VS = /* glsl */ `
precision highp float;
in vec3 position;
in vec4 iA, iB, iC;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime;
uniform vec3 uGust;
uniform vec4 uFl[4];
out vec2 vUv;
out float vA, vZ, vS, vD;
out vec3 vL;
void main() {
  float t=(uTime-iA.w)/iB.w;
  vUv=position.xy;
  vS=iC.z;
  vD=iC.w;
  vL=vec3(0.);
  vZ=0.;
  if(t<0.||t>1.||iB.w<=0.) {
    vA=0.;
    gl_Position=vec4(2.);
    return;
  }
  float T=t*iB.w;
  vec3 p=iA.xyz+iB.xyz*(1.-exp(-T*1.1))/1.1+vec3(uGust.x,0.,uGust.z)*T*T*.35;
  p.x+=sin(T*1.3+iC.z*20.)*.10*T;
  float s=iC.x*(.45+1.7*sqrt(t));
  vA=iC.y*smoothstep(0.,.10,t)*pow(1.-t,1.5);
  for(int i=0;i<4;i++) {
    if(uFl[i].w<=0.) continue;
    vec3 d=uFl[i].xyz-p;
    vL+=vec3(1.,.47,.16)*uFl[i].w/(dot(d,d)+.5)*.55;
  }
  vec4 e=viewMatrix*vec4(p,1.);
  float a=iC.z*6.28+T*(iC.z-.5)*1.2;
  mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a));
  e.xy+=r*(position.xy-vec2(0.,.0))*s;
  vZ=-e.z;
  gl_Position=projectionMatrix*e;
}
`;
const PUFF_FS = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
in float vA, vZ, vS, vD;
in vec3 vL;
out vec4 o;
uniform sampler2D tNoise, tDepth;
uniform vec2 uRes, uNF;
uniform vec3 uSky, uMoonC;
float lin(float d) { return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
void main() {
  float r=length(vUv)*2.;
  if(vA<=0.||r>1.) discard;
  vec2 n=texture(tNoise,vUv*.42+vS*7.).rg;
  float d=sat01((1.-r)*1.5)*smoothstep(.22,.80,n.x*.62+n.y*.42+(1.-r)*.30);
  d*=vA;
  float sz=lin(texture(tDepth,gl_FragCoord.xy/uRes).r);
  d*=smoothstep(0.,.45,sz-vZ);
  vec3 c=(uSky*2.4+uMoonC*.9+vL)*(.55+.55*n.y)*(1.-.80*vD);
  o=clean(vec4(c*d*.5,d*mix(.55,.80,vD)));
}
`
  .replace(/sat01\(/g, 'clamp01(')
  .replace('void main()', 'float clamp01(float x){return clamp(x,0.,1.);}\nvoid main()');

const inst = (g, n, size, name) => {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
  a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute(name, a);
  return a;
};
function quad(verts) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts.p, 3));
  g.setIndex(verts.i);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  return g;
}
function strip(n) {
  const p = [],
    i = [];
  for (let k = 0; k <= n; k++) {
    p.push(-0.5, k / n, 0, 0.5, k / n, 0);
    if (k < n) {
      const o = k * 2;
      i.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
  }
  return { p, i };
}

export class Flames {
  constructor(U, q) {
    this.scene = new THREE.Scene();
    this.q = q;
    this.list = [];
    this.g = quad(strip(9));
    this.a = {
      pos: inst(this.g, MAX_FLAMES, 3, 'iPos'),
      box: inst(this.g, MAX_FLAMES, 4, 'iBox'),
      lean: inst(this.g, MAX_FLAMES, 4, 'iLean'),
      look: inst(this.g, MAX_FLAMES, 4, 'iLook'),
      mix: inst(this.g, MAX_FLAMES, 4, 'iMix'),
    };
    this.V = {
      uTime: U.uTime,
      tFlame: { value: null },
      tMv: { value: null },
      tDepth: { value: null },
      tNoise: U.tNoise,
      uRes: { value: new THREE.Vector2(1, 1) },
      uNF: { value: new THREE.Vector2(0.08, 80) },
      uMist: { value: 0.1 },
      uGust: U.uGust,
      uFl: U.uFl,
      uSky: U.uSky,
      uMoonC: U.uMoonC,
    };
    const mk = (vs, fs, o = {}) =>
      new Shader({
        vertexShader: vs,
        fragmentShader: fs,
        uniforms: this.V,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
        side: THREE.DoubleSide,
        ...o,
      });
    this.mesh = new THREE.Mesh(this.g, mk(VS, FS));
    this.glowG = quad(strip(1));
    for (const [k, n] of [
      ['iPos', 'pos'],
      ['iBox', 'box'],
      ['iLean', 'lean'],
      ['iLook', 'look'],
      ['iMix', 'mix'],
    ]) {
      const src = this.a[n];
      this.glowG.setAttribute(
        k,
        new THREE.InstancedBufferAttribute(new Float32Array(src.array.length), src.itemSize).setUsage(THREE.DynamicDrawUsage),
      );
    }
    this.glow = new THREE.Mesh(this.glowG, mk(VS, GLOW_FS));
    const pg = quad({ p: [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], i: [0, 1, 2, 0, 2, 3] });
    this.p = { A: inst(pg, MAX_PUFFS, 4, 'iA'), B: inst(pg, MAX_PUFFS, 4, 'iB'), C: inst(pg, MAX_PUFFS, 4, 'iC') };
    pg.instanceCount = MAX_PUFFS;
    this.pi = 0;
    this.puffs = new THREE.Mesh(pg, mk(PUFF_VS, PUFF_FS));
    for (const m of [this.puffs, this.glow, this.mesh]) {
      m.frustumCulled = false;
    }
    this.puffs.renderOrder = 0;
    this.glow.renderOrder = 1;
    this.mesh.renderOrder = 2;
    this.scene.add(this.puffs, this.glow, this.mesh);
  }
  async load() {
    [this.V.tFlame.value, this.V.tMv.value] = await Promise.all([
      texture('flame.webp', { repeat: false, red: true, aniso: 1 }),
      texture('flame_mv.webp', { repeat: false, mips: false }),
    ]);
  }
  puff(x, y, z, { vx = 0, vy = 0.6, vz = 0, size = 0.5, life = 2.2, alpha = 0.5, dark = 0, now = 0 } = {}) {
    const i = this.pi;
    this.pi = (i + 1) % MAX_PUFFS;
    this.p.A.array.set([x, y, z, now], i * 4);
    this.p.B.array.set([vx, vy, vz, life], i * 4);
    this.p.C.array.set([size, alpha, Math.random(), dark], i * 4);
    this.p.A.needsUpdate = this.p.B.needsUpdate = this.p.C.needsUpdate = true;
  }
  /** flames: [{x,y,z,w,h,lx,lz,phase,frame,gold,power,cool,alpha,blur,glow}] drawn far to near. */
  set(flames, cam) {
    const s = flames
        .map((f) => ({ f, d: (f.x - cam.x) ** 2 + (f.z - cam.z) ** 2 }))
        .sort((a, b) => b.d - a.d)
        .slice(-MAX_FLAMES),
      { pos, box, lean, look, mix } = this.a,
      G = this.glowG.attributes;
    s.forEach(({ f }, i) => {
      pos.array.set([f.x, f.y, f.z], i * 3);
      box.array.set([f.w, f.h, 0, 0], i * 4);
      lean.array.set([f.lx, f.lz, 0, 0], i * 4);
      look.array.set([f.phase, f.gold, f.power, f.cool], i * 4);
      mix.array.set([f.frame, f.alpha, f.blur, 0], i * 4);
      const R = 1.7 + f.h * 1.15;
      G.iPos.array.set([f.x, f.y + f.h * 0.42 - R * 0.5, f.z], i * 3);
      G.iBox.array.set([R, R, 0.25, 0], i * 4);
      G.iLean.array.set([f.lx * 0.3, f.lz * 0.3, 0, 0], i * 4);
      G.iLook.array.set([0, f.gold, f.glow, 0], i * 4);
      G.iMix.array.set([0, f.alpha, 0, 0], i * 4);
    });
    this.g.instanceCount = this.glowG.instanceCount = s.length;
    for (const a of [pos, box, lean, look, mix, ...Object.values(G).filter((a) => a.isInstancedBufferAttribute)])
      a.needsUpdate = true;
  }
}
