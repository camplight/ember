// sparks.js — sparks, pulse streaks, rain, snow and blown sand. All drawn after the lens blur, with their own bokeh.
import { Shader, THREE } from './util.js';

const LENS = /* glsl */ `
uniform vec4 uLens;
/* focus distance, clear range, blur per metre (ndc height), max blur */ uniform float uAspect;
uniform vec2 uRes, uNF;
uniform sampler2D tDepth;
float coc(float z) { float d=abs(z-uLens.x)-uLens.y; return clamp(d*uLens.z/max(z*.30,.6),0.,uLens.w); }
float lin(float d) { return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
`;
const SPARK_VS = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 position;
in vec4 iA, iB, iC;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime;
uniform vec3 uGust;
${LENS} out vec2 vQ;
out vec3 vC;
out float vZ, vL, vR;
vec3 at(float t) {
  float k=iC.w<.5?.75:(iC.w<1.5?1.25:5.2);
  vec3 p=iA.xyz+iB.xyz*(1.-exp(-k*t))/k;
  float s=iC.z*40.;
  if(iC.w<.5) {
    p+=vec3(sin(t*2.1+s)+.5*sin(t*5.3+s*2.),0.,cos(t*1.7+s*1.3)+.5*cos(t*4.7+s))*.10*t;
    p.y+=.42*t+.10*t*t;
    p.xz+=uGust.xz*t*t*.55;
  }
  else if(iC.w<1.5) {
    p.y-=2.6*t*t;
    p.xz+=uGust.xz*t*t*.3;
    p.y=max(p.y,.16+.02*sin(s));
  }
  return p;
}
void main() {
  float t=uTime-iA.w;
  vQ=position.xy;
  if(t<0.||t>iB.w||iB.w<=0.) {
    gl_Position=vec4(2.,2.,2.,1.);
    vC=vec3(0.);
    vZ=1.;
    vL=0.;
    vR=1.;
    return;
  }
  float u=t/iB.w;
  vec4 e1=viewMatrix*vec4(at(t),1.), e0=viewMatrix*vec4(at(max(0.,t-(iC.w>1.5?.050:.026))),1.);
  vZ=-e1.z;
  vec4 c1=projectionMatrix*e1, c0=projectionMatrix*e0;
  vec2 a=c1.xy/c1.w, b=c0.xy/c0.w;
  a.x*=uAspect;
  b.x*=uAspect;
  float px=projectionMatrix[1][1]*iC.x/max(vZ,.05), bl=coc(vZ), w=max(px,bl)+.75/uRes.y;
  vec2 d=a-b;
  float l=length(d);
  vec2 dir=l>1e-5?d/l:vec2(0.,1.), nx=vec2(-dir.y,dir.x);
  vL=l/w;
  vR=w/(px+.75/uRes.y);
  vec2 q=mix(b,a,position.y*.5+.5)+dir*position.y*w+nx*position.x*w;
  q.x/=uAspect;
  gl_Position=vec4(q*c1.w,c1.z,c1.w);
  float tw=iC.w<.5?.65+.35*sin(uTime*(9.+iC.z*14.)+iC.z*50.):1.;
  float h=iC.y*(1.-u*u)*tw;
  vC=mix(vec3(1.,.16,.02),vec3(1.,.62,.26),clamp(h*.75-.1,0.,1.))*h*h*6.5/(1.+pow(vR-1.,1.55)*.55);
  vC*=smoothstep(.30,1.25,vZ);
}
`;
const SPARK_FS = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vQ;
in vec3 vC;
in float vZ, vL, vR;
out vec4 o;
${LENS} void main() {
  float y=vQ.y*(1.+vL*.5), yy=max(0.,abs(y)-vL*.5), r=length(vec2(vQ.x,yy));
  float soft=mix(smoothstep(1.,.15,r),smoothstep(1.,.86,r)*(.72+.4*smoothstep(.5,.95,r)),clamp((vR-1.6)*.6,0.,1.));
  if(soft<=0.) discard;
  float s=lin(texture(tDepth,gl_FragCoord.xy/uRes).r);
  o=clean(vec4(vC*soft*smoothstep(-.05,.08,s-vZ),0.));
}
`;

const SKY_VS = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 position;
in vec4 iS;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime, uKind, uAmt, uFlash;
uniform vec3 uGust, uDrift, uCenter, uMoonC, uSky;
uniform vec4 uFl[4];
${LENS} out vec2 vQ;
out vec4 vC;
out float vZ, vR, vK;
vec3 at(float t) {
  vec3 B=vec3(9.,5.4,9.), W=uDrift-uGust*(uTime-t);
  float g=uKind<.5?2.6:uKind<1.5?2.2:uKind<2.5?7.5:uKind>3.5?2.4:1.1;
  vec3 v=uKind<.5?vec3(0.,-10.5-iS.w*2.,0.): uKind<1.5?vec3(0.,-.62-.5*iS.w,0.): uKind<2.5?vec3(0.,-.10,0.): uKind>3.5?vec3(0.,
      .16+.20*iS.w,0.): vec3(0.,.02,0.);
  vec3 p=iS.xyz*B+v*t+vec3(W.x,0.,W.z)*g;
  if(uKind>.5&&uKind<1.5) p.xz+=vec2(sin(t*.7+iS.w*30.),cos(t*.6+iS.w*20.))*.36;
  else if(uKind>1.5&&uKind<2.5) p.y+=.15*sin(t*2.+iS.w*30.);
  if(uKind>3.5) p+=vec3(sin(t*.9+iS.w*50.)+.4*sin(t*2.3+iS.w*90.),.30*sin(t*1.3+iS.w*60.),cos(t*.8+iS.w*70.)
      +.4*cos(t*2.1+iS.w*40.))*.22;
  else if(uKind>2.5) p+=vec3(sin(t*.31+iS.w*50.),0.,cos(t*.27+iS.w*70.))*.6;
  return p;
}
void main() {
  vQ=position.xy;
  vK=uKind;
  if(iS.w>uAmt) {
    gl_Position=vec4(2.,2.,2.,1.);
    vC=vec4(0.);
    vZ=1.;
    vR=1.;
    return;
  }
  vec3 B=vec3(9.,5.4,9.), o0=uCenter-B*vec3(.5,.0,.5);
  vec3 p=at(uTime), q0=at(uTime-(uKind<.5?.016:uKind>1.5&&uKind<2.5?.030:.004));
  vec3 w=mod(p-o0,B);
  vec3 P=o0+w, Q=P-(p-q0);
  vec4 e1=viewMatrix*vec4(P,1.), e0=viewMatrix*vec4(Q,1.);
  vZ=-e1.z;
  if(vZ<.25) {
    gl_Position=vec4(2.);
    vC=vec4(0.);
    vR=1.;
    return;
  }
  vec4 c1=projectionMatrix*e1, c0=projectionMatrix*e0;
  vec2 a=c1.xy/c1.w, b=c0.xy/max(c0.w,.05);
  a.x*=uAspect;
  b.x*=uAspect;
  float sz=uKind<.5?.0045:uKind<1.5?.016+.014*iS.w:uKind<2.5?.006:uKind>3.5?.0075+.0075*fract(iS.w*37.):.012,
      px=projectionMatrix[1][1]*sz/vZ, bl=coc(vZ), wd=max(px,bl*.8)+.8/uRes.y;
  vec2 d=a-b;
  float l=length(d);
  vec2 dir=l>1e-5?d/l:vec2(0.,1.), nx=vec2(-dir.y,dir.x);
  vR=wd/(px+.8/uRes.y);
  vec2 q=mix(b,a,position.y*.5+.5)+dir*position.y*wd+nx*position.x*wd;
  q.x/=uAspect;
  gl_Position=vec4(q*c1.w,c1.z,c1.w);
  vec3 L=uSky*1.6+uMoonC*1.5+vec3(.5,.6,.7)*uFlash*2.;
  for(int i=0;i<4;i++) {
    if(uFl[i].w<=0.) continue;
    vec3 k=uFl[i].xyz-P;
    L+=vec3(1.,.50,.18)*uFl[i].w/(dot(k,k)+.25)*.42;
  }
  float al=uKind<.5?.34:uKind<1.5?.85:uKind<2.5?.5:.0;
  vec3 C=uKind>1.5&&uKind<2.5?L*vec3(1.,.55,.35):L;
  if(uKind>3.5) {
    float r=length(P.xz), near=smoothstep(5.6,2.0,r)*smoothstep(3.4,.4,P.y);
    C=(L+vec3(1.,.32,.08)*.30*near)*vec3(.62,.60,.58)*(.55+.45*sin(uTime*(3.+iS.w*5.)+iS.w*80.));
    al=.85*near;
  }
  else if(uKind>2.5) {
    float bk=pow(.5+.5*sin(uTime*(.8+iS.w*1.7)+iS.w*90.),6.);
    C=vec3(.75,1.,.28)*bk*1.8;
    al=1.;
  }
  vC=vec4(C*al/(1.+pow(vR-1.,1.4)*.6)*(uKind<.5?smoothstep(.7,2.2,vZ):uKind<2.5?smoothstep(.25,.9,vZ):1.),0.);
}
`;
const SKY_FS = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vQ;
in vec4 vC;
in float vZ, vR, vK;
out vec4 o;
${LENS} void main() {
  float r=vK<.5||(vK>1.5&&vK<2.5)?abs(vQ.x)*(1.+0.*vQ.y)+smoothstep(.6,1.,abs(vQ.y))*.5:length(vQ);
  float s=smoothstep(1.,mix(.1,.8,clamp((vR-1.5)*.6,0.,1.)),r);
  if(s<=0.) discard;
  float d=lin(texture(tDepth,gl_FragCoord.xy/uRes).r);
  o=clean(vec4(vC.rgb*s*smoothstep(-.05,.1,d-vZ),0.));
}
`;

const BULB_VS = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 position;
in vec4 iA, iB;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime, uLamp;
${LENS} out vec2 vQ;
out vec3 vC;
out float vZ, vR;
void main() {
  vQ=position.xy;
  vec4 e=viewMatrix*vec4(iA.xyz,1.);
  vZ=-e.z;
  if(vZ<.2) { gl_Position=vec4(2.); return; }
  vec4 c=projectionMatrix*e;
  float px=projectionMatrix[1][1]*iA.w/vZ, w=max(px,coc(vZ)*1.15)+1./uRes.y;
  vR=w/(px+1./uRes.y);
  float tw=1.-iB.w*(.5+.5*sin(uTime*(2.+fract(iA.x*7.3)*3.)+iA.x*13.+iA.z*7.));
  vC=iB.rgb*tw*uLamp/(1.+pow(vR-1.,1.35)*.34);
  vec2 q=c.xy/c.w+position.xy*w*vec2(1./uAspect,1.);
  gl_Position=vec4(q*c.w,c.z,c.w);
}
`;
const BULB_FS = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vQ;
in vec3 vC;
in float vZ, vR;
out vec4 o;
${LENS} void main() {
  float r=length(vQ);
  if(r>1.) discard;
  float k=clamp((vR-1.4)*.8,0.,1.);
  float s=mix(exp(-r*r*5.),smoothstep(1.,.93,r)*(.62+.38*smoothstep(.45,1.,r)),k);
  float d=lin(texture(tDepth,gl_FragCoord.xy/uRes).r);
  o=clean(vec4(vC*s*smoothstep(-.4,.2,d-vZ),0.));
}
`;

export class Sparks {
  constructor(U, q) {
    this.n = q.sparks;
    this.i = 0;
    this.scene = new THREE.Scene();
    const quad = () => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
      return g;
    };
    const g = quad(),
      at = (n, k) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(n, a);
        this[k] = a;
      };
    at('iA', 'A');
    at('iB', 'B');
    at('iC', 'C');
    g.instanceCount = this.n;
    this.V = {
      uTime: U.uTime,
      uGust: U.uGust,
      uDrift: U.uDrift,
      uFl: U.uFl,
      uSky: U.uSky,
      uMoonC: U.uMoonC,
      uFlash: U.uFlash,
      uLamp: { value: 1 },
      uLens: { value: new THREE.Vector4(3, 1, 0.01, 0.03) },
      uAspect: { value: 1 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uNF: { value: new THREE.Vector2(0.08, 80) },
      tDepth: { value: null },
      uCenter: { value: new THREE.Vector3() },
    };
    const mk = (vs, fs, u) =>
      new Shader({
        vertexShader: vs,
        fragmentShader: fs,
        uniforms: u,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        side: THREE.DoubleSide,
      });
    const m = new THREE.Mesh(g, mk(SPARK_VS, SPARK_FS, this.V));
    m.frustumCulled = false;
    this.scene.add(m);
    this.sky = [0, 1, 2, 3, 4].map((k) => {
      const n = Math.round(q.sparks * [1.5, 1.1, 0.8, 0.1, 0.7][k]),
        h = quad(),
        s = new Float32Array(n * 4);
      for (let i = 0; i < s.length; i++) s[i] = Math.random();
      for (let i = 0; i < n; i++) s[i * 4 + 3] = (i + 0.5) / n;
      h.setAttribute('iS', new THREE.InstancedBufferAttribute(s, 4));
      h.instanceCount = n;
      const u = { ...this.V, uKind: { value: k }, uAmt: { value: 0 } },
        w = new THREE.Mesh(h, mk(SKY_VS, SKY_FS, u));
      w.frustumCulled = false;
      w.visible = false;
      this.scene.add(w);
      return { u, w, a: 0 };
    });
  }
  /** kind 0 floats up, 1 falls, 2 is a short outward streak. */
  emit(x, y, z, vx, vy, vz, { life = 1.4, size = 0.01, heat = 1.1, kind = 0, now = 0, delay = 0 } = {}) {
    const i = this.i;
    this.i = (i + 1) % this.n;
    this.A.array.set([x, y, z, now + delay], i * 4);
    this.B.array.set([vx, vy, vz, life], i * 4);
    this.C.array.set([size, heat, Math.random(), kind], i * 4);
    this.dirty = true;
  }
  bulbMat() {
    return new Shader({
      vertexShader: BULB_VS,
      fragmentShader: BULB_FS,
      uniforms: this.V,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
  }
  /** Fixed points of light: string bulbs, lanterns, glints. */
  bulbs(list) {
    if (this.bulb) {
      this.scene.remove(this.bulb);
      this.bulb.geometry.dispose();
      this.bulb.material.dispose();
      this.bulb = null;
    }
    if (!list.length) return;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [b.x, b.y, b.z, b.s])), 4));
    g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [...b.c, b.tw])), 4));
    g.instanceCount = list.length;
    this.bulb = new THREE.Mesh(g, this.bulbMat());
    this.bulb.frustumCulled = false;
    this.scene.add(this.bulb);
  }
  weather(amounts, dt) {
    this.sky.forEach((s, k) => {
      s.a += ((amounts[k] || 0) - s.a) * Math.min(1, dt * 1.6);
      if (s.a < 0.004 && !amounts[k]) s.a = 0;
      s.u.uAmt.value = s.a;
      s.w.visible = s.a > 0;
    });
  }
  flush() {
    if (this.dirty) {
      this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true;
      this.dirty = false;
    }
  }
}
