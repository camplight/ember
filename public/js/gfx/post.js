// post.js — the camera's lens and film: heat shimmer, bokeh, bloom, tone curve, grade, grain.
import { HAZE, Shader, THREE } from './util.js';

const TRI =
  'precision highp float; in vec3 position; out vec2 uv; void main(){ uv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const HEAD = `
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 o;
uniform vec2 uRes, uNF;
uniform vec4 uLens;
uniform float uTime;
float lin(float d) { return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
float coc(float z) {
  float d=z-uLens.x, a=max(0.,abs(d)-uLens.y);
  return sign(d)*min(a*uLens.z/max(z*.30,.6),uLens.w);
}
float luma(vec3 c) { return dot(c,vec3(.2126,.7152,.0722)); }
`;

const PRE =
  HEAD +
  `
uniform sampler2D tA, tDepth;
uniform vec2 uPx;
void main() {
  vec2 h=uPx*.5;
  vec3 a=clean(texture(tA,uv+vec2(-h.x,-h.y)).rgb),b=clean(texture(tA,uv+vec2(h.x,-h.y)).rgb),
      c=clean(texture(tA,uv+vec2(-h.x,h.y)).rgb),d=clean(texture(tA,uv+h).rgb);
  float wa=1./(1.+luma(a)),wb=1./(1.+luma(b)),wc=1./(1.+luma(c)),wd=1./(1.+luma(d));
  vec3 k=(a*wa+b*wb+c*wc+d*wd)/(wa+wb+wc+wd);
  float z=min(min(lin(texture(tDepth,uv-h).r),lin(texture(tDepth,uv+h).r)),
      min(lin(texture(tDepth,uv+vec2(h.x,-h.y)).r),lin(texture(tDepth,uv+vec2(-h.x,h.y)).r)));
  o=vec4(min(k,vec3(60.)),coc(z));
}
`;
// single-gather bokeh, golden-angle spiral
const DOF =
  HEAD +
  `
uniform sampler2D tD;
uniform vec2 uPx;
uniform float uStep;
void main() {
  vec4 c=texture(tD,uv);
  float H=1./uPx.y, cs=abs(c.a)*H, mx=uLens.w*H;
  vec3 col=c.rgb;
  float tot=1., nearMax=0., r=uStep, a=h0(gl_FragCoord.xy)*6.283;
  for(int i=0;i<TAPS;i++) {
    if(r>mx) break;
    vec2 t=uv+vec2(cos(a),sin(a))*uPx*r;
    vec4 s=texture(tD,t);
    float ss=abs(s.a)*H;
    if(s.a>c.a) ss=min(ss,cs*2.);
    float m=smoothstep(r-.6,r+.6,ss);
    col+=mix(col/tot,s.rgb,m);
    if(s.a<0.) nearMax=max(nearMax,m*ss);
    tot+=1.;
    a+=2.39996323;
    r+=uStep/r;
  }
  o=vec4(col/tot,max(cs,nearMax));
}
`.replace('void main()', 'float h0(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }\nvoid main()');
const SOFT =
  HEAD +
  `
uniform sampler2D tD;
uniform vec2 uPx;
void main() {
  vec4 c=texture(tD,uv);
  float H=1./uPx.y, r=min(abs(c.a)*H,mix(2.,6.,.5));
  vec3 k=c.rgb*2.;
  float w=2.;
  for(int i=0;i<8;i++) {
    float a=float(i)*.7854;
    vec4 s=texture(tD,uv+vec2(cos(a),sin(a))*uPx*r);
    float m=s.a<c.a-.004?.25:1.;
    k+=s.rgb*m;
    w+=m;
  }
  o=vec4(k/w,abs(c.a)*H);
}
`;
const RESOLVE =
  HEAD +
  `
uniform sampler2D tA, tD, tF, tDepth, tNoise, tTitle, tVol;
uniform vec2 uVR;
uniform float uVolOn;
uniform vec4 uTR;
uniform float uTitle, uBurnIn;
vec3 emb(float x) {
  x=clamp(x,0.,3.2);
  float i=x*x*(.55+.95*x), h=min(x,1.38), g=h*h;
  return vec3(1.,.105+.40*g,.010+.20*g*g)*i;
}
uniform vec2 uPx;
uniform float uHaze, uAA, uHasDof;
vec3 aa(vec2 p) {
  vec3 m=clean(texture(tA,p).rgb);
  if(uAA<.5) return m;
  vec2 q=uPx*.5;
  vec3 a=clean(texture(tA,p-q).rgb),b=clean(texture(tA,p+vec2(q.x,-q.y)).rgb),c=clean(texture(tA,p+vec2(-q.x,q.y)).rgb),
      d=clean(texture(tA,p+q).rgb);
  float la=luma(a),lb=luma(b),lc=luma(c),ld=luma(d),lm=luma(m);
  la/=1.+la;
  lb/=1.+lb;
  lc/=1.+lc;
  ld/=1.+ld;
  lm/=1.+lm;
  float mn=min(lm,min(min(la,lb),min(lc,ld))), mx=max(lm,max(max(la,lb),max(lc,ld)));
  if(mx-mn<max(.02,mx*.12)) return m;
  vec2 dir=vec2(-((la+lb)-(lc+ld)),((la+lc)-(lb+ld)));
  float rc=1./(min(abs(dir.x),abs(dir.y))+max((la+lb+lc+ld)*.03,.004));
  dir=clamp(dir*rc,-6.,6.)*uPx;
  vec3 r1=.5*(clean(texture(tA,p-dir*.167).rgb)+clean(texture(tA,p+dir*.167).rgb)), r2=r1*.5
      +.25*(clean(texture(tA,p-dir*.5).rgb)+clean(texture(tA,p+dir*.5).rgb));
  float l2=luma(r2);
  l2/=1.+l2;
  return (l2<mn||l2>mx)?r1:r2;
}
void main() {
  // hot air bends what is behind and above a flame
  float hz=0.;
  for(int i=1;i<=3;i++) hz+=min(s_fin(texture(tF,uv-vec2(0.,float(i)*.05)).r),2.)*(.5-.12*float(i));
  hz=min(hz,1.);
  vec2 nz=texture(tNoise,vec2(uv.x*2.2*uRes.x/uRes.y,uv.y*2.2-uTime*.42)).rg-.5+.5
      *(texture(tNoise,vec2(uv.x*6.*uRes.x/uRes.y,uv.y*5.-uTime*.9)).gr-.5);
  float z0=lin(texture(tDepth,uv).r);
  vec2 d=nz*vec2(.014,.010)*(hz+uHaze)*uHazeOn(z0);
  vec2 p=uv+d;
  vec3 s=aa(p);
  float z=lin(texture(tDepth,p).r), k=coc(z);
  vec4 b=texture(tD,p);
  b=vec4(clean(b.rgb),b.a>=0.?min(b.a,99.):0.);
  float H=1./(2.*uPx.y), m=uHasDof*smoothstep(.55,1.9,max(abs(k)*H,b.a));
  s=mix(s,b.rgb,m);
  if(uVolOn>.5) { vec4 a=air(p,z); s=s*a.a+a.rgb; }
  vec4 f=clean(texture(tF,uv+d*.25));
  s=s*(1.-f.a)+f.rgb;
  if(uTitle>.001) {
    vec2 q=(uv+nz*vec2(.0035,.0025)-uTR.xy)/uTR.zw, g=(q-.5)*vec2(1./1.22,1./1.7)+.5;
    if(g.x>0.&&g.x<1.&&g.y>0.&&g.y<1.) {
      vec2 m=texture(tTitle,vec2(g.x,1.-g.y)).rg;
      float asp=uTR.z*uRes.x/(uTR.w*uRes.y);
      vec2 w=q*vec2(asp,1.);
      float n1=texture(tNoise,w*.55).r, n2=texture(tNoise,w*2.1+vec2(0.,-uTime*.012)).g, n=n1*.55+n2*.45, sweep=q.x*.55+n*.62,
          r=uBurnIn*1.45;
      float rev=smoothstep(sweep-.03,sweep+.03,r), front=exp(-sq((r-sweep)/.055));
      float rim=m.r*(1.-smoothstep(.46,.80,m.g)), live=.62+.55*texture(tNoise,w*.8+vec2(uTime*.030,-uTime*.05)).g;
      vec3 ash=mix(vec3(.52,.44,.36),vec3(1.05,.95,.80),smoothstep(.25,.75,n2*.7+.3*q.y))*.80;
      float crack=smoothstep(.055,.0,abs(n1-.52+.05*sin(uTime*.2)))*smoothstep(.4,.7,n2);
      vec3 t=ash*(1.-rim*.75)*(1.-crack*.8)+emb(rim*live*1.12+crack*.95*live)*3.0+emb(front*1.25)*5.;
      s=mix(s,t,m.r*rev*uTitle);
      s+=emb(smoothstep(.02,.62,m.g)*(1.-m.r)*.62*live)*.95*rev*uTitle+emb(front*m.g*1.1)*2.2*uTitle;
    }
  }
  o=vec4(clean(s),1.);
}
`.replace(
    'vec3 aa(',
    'float uHazeOn(float z){ return smoothstep(.5,2.2,z); }\nvec4 air(vec2 p, float z){ z=min(z,26.); vec2 q=p*uVR-.5, i=floor(q), f=q-i; vec4 k=vec4(0.); float w=0.; for(int y=0;y<2;y++) for(int x=0;x<2;x++){ vec2 c=(i+vec2(x,y)+.5)/uVR; float zc=min(lin(texture(tDepth,c).r),26.), b=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)/(.03+abs(zc-z)/z)+1e-4; vec4 v=clean(texture(tVol,c)); float g=min(z/zc,1.25); g*=g; float t=pow(max(v.a,.004),g); v=vec4(v.rgb*(1.-t)/max(1.-v.a,.004),t); k+=v*b; w+=b; } return k/w; }\nvec3 aa(',
  );
// air you can see: ground mist, moon shafts and smoke haze, marched through the frame at a quarter of its size
const VOL =
  HEAD +
  `
float sat_(float x) { return clamp(x,0.,1.); }
uniform sampler2D tDepth, tNoise;
uniform vec3 uCam, uR, uU, uF, uDrift, uMoonD, uMoonC, uSky, uFog, uFogS, uEmber;
uniform vec4 uAir, uPlume;
uniform float uHeat, uBedR, uFlash, uWet, uShade;
uniform vec4 uFl[NF];
uniform vec3 uFlC[NF];
${HAZE}void main() {
  vec2 nd=uv*2.-1.;
  vec3 dir=uF+uR*nd.x+uU*nd.y;
  float l=max(length(dir),1e-3);
  vec3 rd=dir/l;
  float tm=min(lin(texture(tDepth,uv).r)*l,uAir.w),
      j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uTime*7.31);
  float T=1.;
  vec3 S=vec3(0.);
  vec3 sa=normalize(cross(uMoonD,vec3(0.,1.,0.))), sb=cross(sa,uMoonD);
  float mu=dot(rd,uMoonD), ph=.22+.95*pow(max(0.,mu*.5+.5),5.);
  vec3 amb=haze(rd)*mix(5.5,1.8,uShade)+uSky*.30, moon=uMoonC*(1.+uFlash*9.)*ph*mix(1.,.50,uShade);
  for(int i=0;i<STEPS;i++) {
    float a=(float(i)+j)/float(STEPS), t=.35+(tm-.35)*a*a, dt=(tm-.35)*2.*a/float(STEPS);
    if(dt<=0.) break;
    vec3 p=uCam+rd*t;
    float r=length(p.xz), h=max(p.y,0.);
    vec2 w=uDrift.xz*.35+vec2(uTime*.045,uTime*.018);
    float n=texture(tNoise,(p.xz-w)*.055+h*.03).r*.95+(texture(tNoise,(p.xz-w*1.7)*.15+vec2(-h*.22,h*.10)).g-.5)*.55;
    float d=uAir.x*exp(-h*uAir.z)*smoothstep(.30,.74,n)*mix(.16,1.,smoothstep(uBedR-.4,uBedR+2.6,r))+uAir.x*.036;
    if(uPlume.x>.01&&h<9.) {
      vec2 c=p.xz-uPlume.yz*(h+h*h*.10);
      float w2=.50+uBedR*.14+h*.40,
          k=exp(-dot(c,c)/(w2*w2))*smoothstep(.55-.4*sat_(uPlume.x),1.9-1.0*sat_(uPlume.x),h)*exp(-h*.13);
      if(k>.01) {
        float up=h*.55-uTime*.55, m=texture(tNoise,vec2(c.x+c.y*.6,up)*.21).r*.62
            +texture(tNoise,vec2(c.y-c.x*.5,up*1.6)*.47+.37).g*.46;
        d+=uPlume.x*k*smoothstep(.40,.72,m);
      }
    }
    vec2 q=vec2(dot(p,sa),dot(p,sb));
    float sh=smoothstep(.40,.60,texture(tNoise,q*.055+vec2(.13+uTime*.0012,.4)).r*.62+texture(tNoise,q*.21+.3).g*.38);
    vec3 L=amb+moon*mix(.55,sh*3.2,uAir.y);
    L+=uEmber*uHeat*.42*exp(-max(0.,r-uBedR)*.42-h*.75);
    for(int k=0;k<min(NF,4);k++) {
      if(uFl[k].w<=0.) continue;
      vec3 e=uFl[k].xyz-p;
      L+=uFlC[k]*min(uFl[k].w,4.)*.15/(dot(e,e)+.75);
    }
    float ex=exp(-d*dt);
    S+=T*L*(1.-ex);
    T*=ex;
  }
  o=clean(vec4(S,T));
}
`;
const VBLUR =
  HEAD +
  `
uniform sampler2D tA, tDepth;
uniform vec2 uPx;
void main() {
  float z=lin(texture(tDepth,uv).r);
  z=min(z,26.);
  vec4 k=vec4(0.);
  float w=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
    vec2 c=uv+vec2(x,y)*uPx;
    float b=1./(.10+abs(min(lin(texture(tDepth,c).r),26.)-z)/z);
    k+=clean(texture(tA,c))*b;
    w+=b;
  }
  o=k/w;
}
`;
// health check: how much of the raw picture is not a number
const SICK =
  HEAD +
  `
uniform sampler2D tA, tF, tV;
float bad(vec3 c) { return (c.r>=0.&&c.r<1e6&&c.g>=0.&&c.g<1e6&&c.b>=0.&&c.b<1e6)?0.:1.; }
void main() {
  float b=0.;
  for(int y=0;y<4;y++) for(int x=0;x<4;x++) {
    vec2 p=uv+(vec2(x,y)-1.5)/64.;
    b+=max(bad(texture(tA,p).rgb),bad(texture(tF,p).rgb));
  }
  o=vec4(b/16.,luma(clean(texture(tV,uv).rgb)),0.,1.);
}
`;
const STREAK =
  HEAD +
  `
uniform sampler2D tA;
uniform vec2 uPx;
uniform float uStep, uCut;
void main() {
  vec3 c=vec3(0.);
  float w=0.;
  for(int i=-7;i<=7;i++) {
    float f=float(i), k=exp(-abs(f)*.30);
    vec3 s=texture(tA,uv+vec2(f*uStep*uPx.x,0.)).rgb;
    if(uCut>0.) {
      float l=max(s.r,max(s.g,s.b));
      s*=max(0.,l-uCut)/max(l,1e-3);
      s=min(s,vec3(9.));
    }
    c+=s*k;
    w+=k;
  }
  o=vec4(c/w,1.);
}
`;
const DOWN0 =
  HEAD +
  `
uniform sampler2D tA;
uniform vec2 uPx;
uniform float uKnee;
vec3 q(vec3 c) {
  c=clean(c);
  float l=max(c.r,max(c.g,c.b));
  float s=clamp(l-uKnee*.5,0.,uKnee);
  s=s*s/(2.*uKnee+1e-4);
  return c*max(s,l-uKnee)/max(l,1e-4);
}
void main() {
  vec3 a=q(texture(tA,uv+uPx*vec2(-1.,-1.)).rgb),b=q(texture(tA,uv+uPx*vec2(1.,-1.)).rgb),
      c=q(texture(tA,uv+uPx*vec2(-1.,1.)).rgb),d=q(texture(tA,uv+uPx).rgb),e=q(texture(tA,uv).rgb);
  float wa=1./(1.+luma(a)),wb=1./(1.+luma(b)),wc=1./(1.+luma(c)),wd=1./(1.+luma(d)),we=1./(1.+luma(e));
  o=vec4((a*wa+b*wb+c*wc+d*wd+e*we)/(wa+wb+wc+wd+we),1.);
}
`;
const DOWN =
  HEAD +
  `
uniform sampler2D tA;
uniform vec2 uPx;
void main() {
  vec3 c=texture(tA,uv).rgb*4.;
  c+=texture(tA,uv+uPx*vec2(-1.,-1.)).rgb+texture(tA,uv+uPx*vec2(1.,-1.)).rgb+texture(tA,uv+uPx*vec2(-1.,1.)).rgb+texture(tA,
      uv+uPx).rgb;
  o=vec4(c/8.,1.);
}
`;
const UP =
  HEAD +
  `
uniform sampler2D tA, tB2;
uniform vec2 uPx;
uniform float uMix;
void main() {
  vec2 h=uPx;
  vec3 c=texture(tA,uv+vec2(-h.x,0.)).rgb*2.+texture(tA,uv+vec2(h.x,0.)).rgb*2.+texture(tA,uv+vec2(0.,h.y)).rgb*2.+texture(tA,
      uv-vec2(0.,h.y)).rgb*2.+texture(tA,uv+h).rgb+texture(tA,uv-h).rgb+texture(tA,uv+vec2(h.x,-h.y)).rgb+texture(tA,
      uv+vec2(-h.x,h.y)).rgb;
  o=vec4(c/12.*uMix+texture(tB2,uv).rgb,1.);
}
`;
const FINAL =
  HEAD +
  `
uniform sampler2D tA, tB2, tS;
uniform float uExp, uBloom, uSat, uVig, uGrain, uCA, uDim, uStreak, uCurve;
uniform vec3 uLift, uGain, uGam;
vec3 aces(vec3 v) {
  v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v;
  vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;
  return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);
}
float hs(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
void main() {
  vec2 c=uv-.5;
  float asp=uRes.x/uRes.y, r2=dot(c*vec2(min(asp,1.6),1.),c*vec2(min(asp,1.6),1.));
  vec2 ca=c*r2*uCA;
  vec3 s=clean(vec3(texture(tA,uv+ca).r,texture(tA,uv).g,texture(tA,uv-ca).b));
  vec3 b=clean(texture(tB2,uv).rgb);
  s+=b*uBloom;
  if(uStreak>0.) {
    vec3 k=clean(texture(tS,uv).rgb);
    s+=(k*vec3(.55,.40,.34)+dot(k,vec3(.33))*vec3(.10,.22,.42))*uStreak;
  }
  s*=uExp;
  s*=1.-uVig*smoothstep(.10,.95,r2*1.55);
  vec3 t=aces(s*1.05);
  // a touch of the raw hue keeps fire orange instead of washing to yellow
  vec3 h=1.-exp(-s*1.12);
  t=mix(t,h,.22);
  t=pow(max(t,0.),vec3(1./2.2));
  t=pow(max(uGain*t+uLift*(1.-t),0.),1./uGam);
  t=mix(t,t*t*(3.-2.*t),uCurve);
  float l=luma(t);
  t=mix(vec3(l),t,uSat);
  float g=hs(gl_FragCoord.xy+fract(uTime)*vec2(311.,173.))-.5;
  t+=g*uGrain*(1.-.6*l);
  o=vec4(mix(t,vec3(luma(t))*vec3(.62,.66,.72)*.55,uDim),1.);
}
`;

export class Post {
  constructor(r, q, U) {
    this.r = r;
    this.q = q;
    this.U = U;
    this.scene = new THREE.Scene();
    this.cam = new THREE.Camera();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.tri = new THREE.Mesh(g);
    this.tri.frustumCulled = false;
    this.scene.add(this.tri);
    this.V = {
      uRes: { value: new THREE.Vector2(1, 1) },
      uNF: { value: new THREE.Vector2(0.08, 80) },
      uLens: { value: new THREE.Vector4(3, 1, 0.01, 0.02) },
      uTime: { value: 0 },
    };
    const mk = (fs, u = {}, d = {}) =>
      new Shader({
        vertexShader: TRI,
        fragmentShader: fs,
        defines: d,
        depthTest: false,
        depthWrite: false,
        uniforms: { ...this.V, uPx: { value: new THREE.Vector2() }, ...u },
      });
    const T = () => ({ value: null });
    this.m = {
      pre: mk(PRE, { tA: T(), tDepth: T() }),
      dof: q.dof ? mk(DOF, { tD: T(), uStep: { value: 1 } }, { TAPS: q.dof }) : mk(SOFT, { tD: T() }),
      res: mk(RESOLVE, {
        tA: T(),
        tD: T(),
        tF: T(),
        tDepth: T(),
        tNoise: T(),
        uHaze: { value: 0.1 },
        uAA: { value: q.msaa ? 0 : 1 },
        uHasDof: { value: 1 },
        tTitle: T(),
        tVol: T(),
        uVR: { value: new THREE.Vector2(1, 1) },
        uVolOn: { value: q.steps ? 1 : 0 },
        uTR: { value: new THREE.Vector4(0, 0, 1, 1) },
        uTitle: { value: 0 },
        uBurnIn: { value: 0 },
      }),
      d0: mk(DOWN0, { tA: T(), uKnee: { value: 0.75 } }),
      dn: mk(DOWN, { tA: T() }),
      up: mk(UP, { tA: T(), tB2: T(), uMix: { value: 0.9 } }),
      vol: q.steps
        ? mk(
            VOL,
            {
              tDepth: T(),
              tNoise: T(),
              uCam: { value: new THREE.Vector3() },
              uR: { value: new THREE.Vector3() },
              uU: { value: new THREE.Vector3() },
              uF: { value: new THREE.Vector3() },
              uAir: { value: new THREE.Vector4(0.1, 0.5, 1.1, 24) },
              uPlume: { value: new THREE.Vector4() },
              uDrift: U.uDrift,
              uMoonD: U.uMoonD,
              uMoonC: U.uMoonC,
              uSky: U.uSky,
              uFog: U.uFog,
              uFogS: U.uFogS,
              uEmber: U.uEmber,
              uHeat: U.uHeat,
              uBedR: U.uBedR,
              uFlash: U.uFlash,
              uWet: U.uWet,
              uShade: U.uShade,
              uFl: U.uFl,
              uFlC: U.uFlC,
            },
            { STEPS: q.steps, NF: q.NF },
          )
        : null,
      sick: mk(SICK, { tA: T(), tF: T(), tV: T() }),
      vb: mk(VBLUR, { tA: T(), tDepth: T() }),
      st: mk(STREAK, { tA: T(), uStep: { value: 1 }, uCut: { value: 0 } }),
      fin: mk(FINAL, {
        tA: T(),
        tB2: T(),
        tS: T(),
        uStreak: { value: 0 },
        uCurve: { value: 0.42 },
        uExp: { value: 1 },
        uBloom: { value: 0.12 },
        uSat: { value: 1 },
        uVig: { value: 0.5 },
        uGrain: { value: 0.035 },
        uCA: { value: 0.012 },
        uDim: { value: 0 },
        uLift: { value: new THREE.Vector3(0, 0, 0) },
        uGain: { value: new THREE.Vector3(1, 1, 1) },
        uGam: { value: new THREE.Vector3(1, 1, 1) },
      }),
    };
    this.t = {};
  }
  size(w, h) {
    for (const k in this.t) {
      const x = this.t[k];
      (Array.isArray(x) ? x : [x]).forEach((t) => {
        t.depthTexture?.dispose();
        t.dispose();
      });
    }
    const o = {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
      },
      rt = (a, b, p = {}) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(a)), Math.max(1, Math.round(b)), { ...o, ...p });
    const A = rt(w, h, { depthBuffer: true, samples: this.q.msaa });
    A.depthTexture = new THREE.DepthTexture(A.width, A.height, THREE.UnsignedIntType);
    A.depthTexture.minFilter = A.depthTexture.magFilter = THREE.NearestFilter;
    const fs = this.q.name === 'high' ? 0.75 : 0.5;
    this.t = {
      A,
      B: rt(w, h),
      F: rt(w * fs, h * fs),
      D0: rt(w / 2, h / 2),
      D1: rt(w / 2, h / 2),
      V: rt(w / 4, h / 4),
      V2: rt(w / 4, h / 4),
      S0: rt(w / 8, h / 8),
      S1: rt(w / 8, h / 8),
      dn: [],
      up: [],
    };
    let a = w / 2,
      b = h / 2;
    for (let i = 0; i < 6 && b > 6; i++) {
      this.t.dn.push(rt(a, b));
      if (i) this.t.up.push(rt(this.t.dn[i - 1].width, this.t.dn[i - 1].height));
      a /= 2;
      b /= 2;
    }
    this.V.uRes.value.set(A.width, A.height);
    this.w = w;
    this.h = h;
  }
  /** Slow chip: give up visible air, lens blur and streaks, keep the fire. */
  trim() {
    this.lean = true;
    this.m.vol = null;
    this.m.res.uniforms.uVolOn.value = 0;
    this.m.res.uniforms.uHasDof.value = 0;
  }
  sick() {
    const t = this.t,
      r = this.r,
      k = (this.probeT ||= new THREE.WebGLRenderTarget(16, 16, {
        depthBuffer: false,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
      })),
      px = (this.probeP ||= new Uint8Array(16 * 16 * 4));
    this.pass(this.m.sick, k, { tA: t.A.texture, tF: t.F.texture, tV: t.B.texture });
    r.readRenderTargetPixels(k, 0, 0, 16, 16, px);
    r.setRenderTarget(null);
    let n = 0;
    for (let i = 0; i < px.length; i += 4) n += px[i];
    return n / 255 / 256;
  }
  pass(m, target, set) {
    for (const k in set) {
      const u = m.uniforms[k];
      if (u.value?.isVector2) u.value.copy(set[k]);
      else u.value = set[k];
    }
    this.tri.material = m;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }
  run({ scene, camera, flames, sparks, noise, out = null }) {
    const r = this.r,
      t = this.t,
      px = (x) => new THREE.Vector2(1 / x.width, 1 / x.height),
      D = t.A.depthTexture;
    r.autoClear = false;
    r.setRenderTarget(t.A);
    r.setClearColor(0x000000, 1);
    r.clear(true, true, false);
    r.render(scene, camera);
    flames.V.tDepth.value = D;
    flames.V.uRes.value.set(t.F.width, t.F.height);
    flames.V.uNF.value.copy(this.V.uNF.value);
    r.setRenderTarget(t.F);
    r.setClearColor(0x000000, 0);
    r.clear(true, false, false);
    r.render(flames.scene, camera);
    if (!this.lean) {
      this.pass(this.m.pre, t.D0, { tA: t.A.texture, tDepth: D, uPx: px(t.A) });
      const mx = this.V.uLens.value.w * t.D0.height;
      if (this.q.dof)
        this.pass(this.m.dof, t.D1, { tD: t.D0.texture, uPx: px(t.D0), uStep: Math.max(0.7, (mx * mx) / (2 * this.q.dof)) });
      else this.pass(this.m.dof, t.D1, { tD: t.D0.texture, uPx: px(t.D0) });
    }
    if (this.m.vol) {
      const e = camera.matrixWorld.elements,
        ty = Math.tan((camera.fov * Math.PI) / 360),
        tx = ty * camera.aspect,
        u = this.m.vol.uniforms;
      u.uCam.value.setFromMatrixPosition(camera.matrixWorld);
      u.uR.value.set(e[0], e[1], e[2]).multiplyScalar(tx);
      u.uU.value.set(e[4], e[5], e[6]).multiplyScalar(ty);
      u.uF.value.set(-e[8], -e[9], -e[10]);
      this.pass(this.m.vol, t.V, { tDepth: D, tNoise: noise });
      this.pass(this.m.vb, t.V2, { tA: t.V.texture, tDepth: D, uPx: px(t.V) });
      this.pass(this.m.vb, t.V, { tA: t.V2.texture, tDepth: D, uPx: px(t.V) });
      this.m.res.uniforms.tVol.value = t.V.texture;
      this.m.res.uniforms.uVR.value.set(t.V.width, t.V.height);
    }
    this.pass(this.m.res, t.B, { tA: t.A.texture, tD: t.D1.texture, tF: t.F.texture, tDepth: D, tNoise: noise, uPx: px(t.A) });
    const S = sparks.V;
    S.tDepth.value = D;
    S.uRes.value.set(t.B.width, t.B.height);
    S.uNF.value.copy(this.V.uNF.value);
    S.uLens.value.copy(this.V.uLens.value);
    S.uAspect.value = t.B.width / t.B.height;
    r.setRenderTarget(t.B);
    r.render(sparks.scene, camera);
    this.pass(this.m.d0, t.dn[0], { tA: t.B.texture, uPx: px(t.B) });
    for (let i = 1; i < t.dn.length; i++) this.pass(this.m.dn, t.dn[i], { tA: t.dn[i - 1].texture, uPx: px(t.dn[i - 1]) });
    let last = t.dn[t.dn.length - 1];
    for (let i = t.dn.length - 2; i >= 0; i--) {
      this.pass(this.m.up, t.up[i], { tA: last.texture, tB2: t.dn[i].texture, uPx: px(last), uMix: 0.92 });
      last = t.up[i];
    }
    if (this.m.fin.uniforms.uStreak.value > 0) {
      const a = t.dn[Math.min(2, t.dn.length - 1)];
      this.pass(this.m.st, t.S0, { tA: a.texture, uPx: px(a), uStep: 1.0, uCut: 1.7 });
      this.pass(this.m.st, t.S1, { tA: t.S0.texture, uPx: px(t.S0), uStep: 5.0, uCut: 0 });
    }
    this.pass(this.m.fin, out, { tA: t.B.texture, tB2: last.texture, tS: t.S1.texture });
  }
}
