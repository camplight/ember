// wood.js — logs with scanned bark, a matched splintered seam, and halves that really fall apart.
import { Shader, THREE, COMMON, defines, texture, assetUrl } from './util.js';
import { bedY } from './bed.js';
import { onLog, AMBER } from './resin.js';
import * as L from '../sim/land.js';
import { seamOf, landed, LAND_SECONDS } from '../sim/survival.js';

const HALF = L.LOG_HALF,
  R0 = L.LOG_RADIUS;
/* deterministic value noise for shapes */
const hsh = (x, y, s) => {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
const vn = (x, y, s) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = x - i,
    b = y - j,
    u = a * a * (3 - 2 * a),
    v = b * b * (3 - 2 * b);
  return (hsh(i, j, s) * (1 - u) + hsh(i + 1, j, s) * u) * (1 - v) + (hsh(i, j + 1, s) * (1 - u) + hsh(i + 1, j + 1, s) * u) * v;
};

async function heights(name) {
  const r = await fetch(assetUrl(name)),
    img = await createImageBitmap(await r.blob()),
    c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, 256, 256);
  const d = x.getImageData(0, 0, 256, 256).data,
    o = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) o[i] = d[i * 4] / 255;
  return o;
}

/** Fracture surface: how far along the axis the break sits at (y, z). Shared by both halves. */
const seamAt = (y, z, s) => {
  const k = 9.5;
  return (
    (vn(y * k + 40, z * k + 40, s) - 0.5) * 0.19 +
    (vn(y * 34 + 9, z * 34 + 9, s + 1) - 0.5) * 0.085 +
    Math.max(0, vn(y * 21 + 3, z * 21 + 7, s + 2) - 0.68) *
      0.42 *
      (hsh(Math.floor(y * 21 + 3), Math.floor(z * 21 + 7), s + 3) > 0.5 ? 1 : -1)
  );
};

function halfGeometry(kind, H, seed, side, seg) {
  const nT = seg,
    nS = Math.round(seg * 0.72),
    P = [],
    N = [],
    U = [],
    X = [],
    I = [],
    hollow = kind === 'hollow';
  const bump = kind === 'pine' || kind === 'resin' ? 0.052 : kind === 'wet' ? 0.04 : 0.046,
    tile = 1.571;
  const line = (s) => [(vn(s * 0.8 + 5, 1, seed) - 0.5) * 0.1, (vn(s * 0.8 + 5, 9, seed) - 0.5) * 0.09];
  const radius = (s, a) => {
    const c = Math.cos(a),
      d = Math.sin(a);
    let r =
      R0 * (0.985 - ((0.05 * s) / HALF) * (seed % 2 ? 1 : -1)) +
      (vn(s * 1.6 + 20, c * 1.1 + 20, seed + 4) + vn(s * 1.6 + 60, d * 1.1 + 20, seed + 5) - 1) * 0.045;
    const u = (((a / 6.283185) % 1) + 1) % 1,
      v = (((s / tile) % 1) + 1) % 1;
    r += (H[((v * 255) | 0) * 256 + ((u * 255) | 0)] - 0.5) * bump;
    const ks = (hsh(1, 1, seed) - 0.5) * 1.5,
      ka = hsh(2, 1, seed) * 6.28,
      q = Math.hypot((s - ks) / 0.13, Math.atan2(Math.sin(a - ka), Math.cos(a - ka)) / 0.55);
    r += 0.05 * Math.exp(-q * q);
    return r;
  };
  const at = (s, a, rr = 1) => {
    const [cy, cz] = line(s),
      r = radius(s, a) * rr;
    return [s, cy + Math.cos(a) * r, cz + Math.sin(a) * r];
  };
  const grid = (nu, nv, f, wrap, flip) => {
    // f(u,v) -> {p,uv,x}
    const o = P.length / 3,
      pts = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const q = f(i / nu, j / nv);
        pts.push(q.p);
        P.push(...q.p);
        U.push(...q.uv);
        X.push(...q.x);
      }
    const g = (i, j) => pts[j * (nu + 1) + i];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const a = i === 0 ? (wrap ? g(nu - 1, j) : g(0, j)) : g(i - 1, j),
          b = i === nu ? (wrap ? g(1, j) : g(nu, j)) : g(i + 1, j),
          c = g(i, Math.max(0, j - 1)),
          d = g(i, Math.min(nv, j + 1));
        const ux = b[0] - a[0],
          uy = b[1] - a[1],
          uz = b[2] - a[2],
          vx = d[0] - c[0],
          vy = d[1] - c[1],
          vz = d[2] - c[2];
        let x = uy * vz - uz * vy,
          y = uz * vx - ux * vz,
          z = ux * vy - uy * vx;
        const l = (Math.hypot(x, y, z) || 1) * (flip ? -1 : 1);
        N.push(x / l, y / l, z / l);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const q = o + j * (nu + 1) + i,
          w = nu + 1;
        flip ? I.push(q, q + w, q + 1, q + 1, q + w, q + w + 1) : I.push(q, q + 1, q + w, q + 1, q + w + 1, q + w);
      }
  };
  const S = (a) => {
      const [cy, cz] = line(0),
        r = radius(0, a);
      return seamAt(cy + Math.cos(a) * r, cz + Math.sin(a) * r, seed);
    },
    cut = side * (HALF - 0.02),
    lean = hsh(5, 5, seed + (side > 0 ? 9 : 0)) * 6.28,
    end = (a, k = 1) =>
      cut + side * k * (0.022 * Math.cos(a - lean) + (vn(Math.cos(a) * 3 + 8, Math.sin(a) * 3 + 8, seed + 7) - 0.5) * 0.03 * k); // a saw cut: one plane, a little off square, frayed at the rim
  // bark, from the outer end to the seam (denser near the seam)
  grid(
    nT,
    nS,
    (u, v) => {
      const a = u * 6.283185,
        k = 1 - (1 - v) ** 1.35,
        j = S(a),
        s = end(a) + (j - end(a)) * k;
      return { p: at(s, a), uv: [u, s / tile], x: [s, 0, 1, j] };
    },
    true,
    side > 0,
  );
  // broken face
  grid(
    nT,
    9,
    (u, v) => {
      const a = u * 6.283185,
        rr = 1 - v,
        [cy, cz] = line(0),
        r = radius(0, a) * rr,
        y = cy + Math.cos(a) * r,
        z = cz + Math.sin(a) * r,
        j = seamAt(y, z, seed);
      return { p: [j, y, z], uv: [y * 2, z * 2], x: [j, 1, rr, j] };
    },
    true,
    side > 0,
  );
  // outer end: solid rings, or a hollow mouth with an inner wall
  const inner = hollow ? 0.6 : 0;
  grid(
    nT,
    7,
    (u, v) => {
      const a = u * 6.283185,
        rr = 1 - v * (1 - inner),
        s = end(a, rr) + side * 0.006 * (vn(Math.cos(a) * rr * 9 + 30, Math.sin(a) * rr * 9 + 30, seed + 8) - 0.5),
        [cy, cz] = line(s),
        r = radius(s, a) * rr;
      return { p: [s, cy + Math.cos(a) * r, cz + Math.sin(a) * r], uv: [Math.cos(a) * rr, Math.sin(a) * rr], x: [s, 2, rr, 9] };
    },
    true,
    side < 0,
  );
  if (hollow)
    grid(
      nT,
      8,
      (u, v) => {
        const a = u * 6.283185,
          s = end(a, 0.6) - side * v * 0.98,
          rr = 0.6 * (1 - 0.45 * v * v) + 0.05 * Math.sin(a * 3 + s * 5),
          [cy, cz] = line(s),
          r = R0 * rr;
        return { p: [s, cy + Math.cos(a) * r, cz + Math.sin(a) * r], uv: [u, s / tile], x: [s, 3, v, 9] };
      },
      true,
      side < 0,
    );
  if (kind === 'resin' || kind === 'pine') {
    const D = onLog(kind === 'resin', { radius, line, end, side, seed, fine: seg > 30 }),
      o = P.length / 3;
    for (const [to, from] of [
      [P, D.P],
      [N, D.N],
      [U, D.U],
      [X, D.X],
    ])
      for (const v of from) to.push(v);
    for (const i of D.I) I.push(o + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('aux', new THREE.Float32BufferAttribute(X, 4));
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
}

const FRAG =
  COMMON +
  AMBER +
  /* glsl */ `
in vec3 vP, vN, vT;
in vec2 vUv;
in vec4 vX;
out vec4 o;
uniform vec3 cameraPosition;
uniform sampler2D tBark, tBarkN;
uniform float uBurn, uSeam, uKind, uIce, uHot, uDis, uSkip, uHint, uAgeL, uStage, uRisk;
uniform vec3 uTint;
void main() {
  float s=vX.x, cap=vX.y, rho=vX.z, sj=vX.w;
  vec3 v=normalize(cameraPosition-vP), N=normalize(vN), T=normalize(vT-N*dot(vT,N)), B=cross(T,N);
  bool side=cap<.5;
  float n1=texture(tNoise,vec2(s*.42,vUv.x*1.0)+uKind*.17).r, n2=texture(tNoise,vec2(s*1.7,vUv.x*3.0)+.3).g;
  bool sawn=cap>1.5&&cap<2.5;
  if(sawn&&uIce>0.) { n1=texture(tNoise,vUv*.42+uKind*.17+.11).r; n2=texture(tNoise,vUv*1.9+.3).g; }
  if(uDis>0.) { float k=n1*.55+n2*.55; if(k<uDis*1.12) discard; }
  if(cap>3.5) {
    // resin: clear and still while it is cold, then it shines, seethes and burns away
    float th=rho, crust=step(3.5,vUv.y), id=fract(vUv.y), reach=.10+uBurn*1.05,
        hot=smoothstep(reach,reach*.30,abs(s-uSeam)+(n1-.5)*.14)*smoothstep(.02,.45,uBurn),
        g=texture(tNoise,vec2(vUv.x*.35+id,s*1.9)).g;
    hot=max(hot,sat(uHot));
    float k_=id+s*.7+dot(N,vec3(.09,.05,.07)), flow=texture(tNoise,vec2(vUv.x*.20-uTime*.10,k_)).g,
        bub=hot*smoothstep(.60,.70,texture(tNoise,vec2(vUv.x*.55-uTime*.22,k_*3.1)).g);
    vec3 n=normalize(N+(vec3(g,n2,flow)-.5)*(.10+.28*crust+.42*hot)+N*0.);
    vec3 c=amber(vP,n,v,th,crust,hot,g,uSkip);
    float puls=.82+.18*sin(uTime*11.+s*23.)*sin(uTime*7.3+id*20.), warn=smoothstep(.50,.62,uBurn)*uRisk;
    float e=hot*(.30+.42*uBurn)*(.70+.60*flow)+bub*.42;
    e*=mix(1.,puls,hot);
    e+=warn*hot*(.22+.20*sin(uTime*21.+id*30.));
    c+=ember(e)*vec3(1.,.80,.50)*2.3;
    c=mix(c,vec3(.020,.012,.008)+ember(e*.55)*1.4,hot*smoothstep(.86,1.,uBurn)*smoothstep(.62,.40,flow)*.75);
    c=mix(c,vec3(.50,.58,.68)*(uSky*1.6+uMoonC),uIce*.55);
    if(uDis>0.) c+=ember(smoothstep(.13,.0,n1*.55+n2*.55-uDis*1.12)*1.0)*1.6;
    o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
    return;
  }
  vec3 alb, nt=vec3(0.,0.,1.);
  float rough=.86, f0=.03;
  if(side) { alb=texture(tBark,vUv).rgb*uTint; nt=nrm(texture(tBarkN,vUv).rgb); }
  else if(cap<1.5) {
    float g=texture(tNoise,vec2(rho*1.4,vUv.x*.9+vUv.y*.7)).g;
    alb=mix(vec3(.50,.27,.10),vec3(.70,.45,.20),g)*(.75+.35*n2);
  }
  else if(cap<2.5) {
    float rr=length(vUv), an=atan(vUv.y,vUv.x), t=rr*8.5+(texture(tNoise,vUv*.33+uKind*.21).r-.5)*3.4
        +(texture(tNoise,vUv*1.3).g-.5)*.5, f=fract(t), late=smoothstep(.15,.90,f)*smoothstep(1.,.93,f),
        sw=mix(.45,1.,texture(tNoise,vec2(floor(t)*.137,.3)).g);
    alb=mix(vec3(.46,.29,.145),vec3(.22,.115,.050),late*sw)*(.78+.5*texture(tNoise,vUv*vec2(6.,.8)).g);
    float ck=smoothstep(.030,.0,abs(texture(tNoise,vec2(an*.36+uKind*.3,rr*.10+.2)).g-.5))*smoothstep(.12,.55,rr);
    alb*=1.-.75*ck;
    alb*=mix(.55,1.,smoothstep(.0,.10,rr));
    alb*=mix(.30,1.,smoothstep(1.,.88,rho)*.6+.4);
  }
  else { alb=vec3(.075,.046,.028)*(.6+.8*n2); }
  // char spreads out from the place that is being heated
  float reach=.10+uBurn*1.05, d=abs(s-uSeam)+(n1-.5)*.30+(n2-.5)*.10,
      ch=smoothstep(reach,reach*.42,d)*smoothstep(.01,.16,uBurn);
  float old=smoothstep(.62,.0,abs(vP.y-.16))*.35*smoothstep(-.2,-.7,N.y);
  ch=max(ch,old*step(cap,.5));
  vec3 cr=texture(tChar,side?vec2(s*.92,vUv.x*1.45):vUv*1.6).rgb;
  float crack=cr.b;
  if(side||cap<1.5) {
    alb=mix(alb,vec3(.017,.0155,.016)*(.7+.9*n2),ch);
    vec3 cn=nrm(vec3(cr.r,cr.g,.5));
    cn.z=sqrt(max(.05,1.-dot(cn.xy,cn.xy)));
    nt=normalize(mix(nt,cn,ch*.9));
    alb=mix(alb,vec3(.20,.19,.185),ch*smoothstep(.55,.9,n1)*smoothstep(.2,.9,N.y)*.5);
  }
  if(uKind==1.) {
    float w=1.-ch*.9;
    alb*=mix(1.,.46,w);
    rough=mix(rough,.30+.24*n2,w);
    f0=mix(f0,.050,w);
  }
  // wet oak
  float amber=0.;
  if(uKind==3.&&side) {
    float dr=smoothstep(.62,.80,texture(tNoise,vec2(vUv.x*2.2,s*.16+.1)).g*.7+n1*.45);
    amber=dr*(1.-ch*.7)*.55;
    alb=mix(alb,alb*vec3(1.05,.55,.20)+vec3(.045,.014,.001),amber*1.5);
    rough=mix(rough,.22,amber*1.4);
    f0=mix(f0,.06,amber);
    nt=normalize(mix(nt,vec3(0,0,1),amber*.6));
  }
  // resin
  float up=N.y*.5+.5;
  vec3 n=normalize(N*nt.z+(side?B*nt.x-T*nt.y:T*0.+B*nt.x*.4)*(side?1.05:.5));
  float ice=uIce*smoothstep(.30,.62,n1*.55+n2*.25+up*.42-(1.-uIce)*.35+(sawn?(rho-.80)*.75:0.));
  if(ice>0.) {
    alb=mix(alb,vec3(.66,.76,.88)*(.8+.3*n2),ice*.94);
    rough=mix(rough,.36,ice);
    f0=mix(f0,.05,ice);
    n=normalize(mix(n,N,ice*.45));
  }
  float wetr=uWet*(1.-ch)*step(cap,1.5);
  alb*=1.-wetr*.35;
  rough=mix(rough,.34,wetr*.8);
  Surf S=Surf(alb,rough,f0,cap>2.5?mix(.8,.15,rho):1.,.10+amber*.5,uSkip);
  vec3 c=lit(vP,n,v,S);
  // embers inside the cracks, and the fracture line itself
  float br=mix(.34,1.22,smoothstep(.28,.70,texture(tNoise,vec2(s*.62+uTime*.030,vUv.x*1.3-uTime*.022)).g))*(.90
      +.10*sin(uTime*6.+n1*30.)), glow=ch*crack*(.30+.95*uBurn)*br;
  float ln=side?exp(-sq((s-sj)/(.007+.022*uBurn))):0.;
  glow=max(glow,ln*smoothstep(.06,.9,uBurn)*1.15*br*(uKind==1.&&uStage<.5?.4:1.));
  float under=smoothstep(-.25,-.85,N.y)*sat(1.2-vP.y*1.6)*uHeat;
  glow=max(glow,under*(.18+.5*crack)*(1.-uIce)*smoothstep(.3,2.2,uAgeL)*.8);
  if(cap>.5&&cap<1.5) glow=max(glow,uHot*(.55+.75*n2)*(1.15-.35*rho));
  c+=ember(glow)*3.4;
  // the place to stand: a slow ember ring on the bark
  if(uHint>0.&&side) {
    float q=abs(s-uSeam)+(n2-.5)*.10, pul=.60+.40*sin(uTime*3.0), nr=exp(-sq(q/.17)), rg=nr*smoothstep(.10,.75,crack+.35*n2*nr);
    c+=(ember(rg*1.05*pul)*3.2+vec3(1.,.36,.08)*nr*.10*pul)*uHint*(1.-uBurn*.6);
    if(uIce>0.) c+=vec3(.25,.55,1.)*rg*.5*uHint*pul;
  }
  if(uDis>0.) { float k=n1*.55+n2*.55; c+=ember(smoothstep(.13,.0,k-uDis*1.12)*1.02)*1.9; }
  c+=vec3(.5,.7,1.)*pow(h21(floor(vUv*420.)),60.)*ice*.8*sat(dot(n,v));
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`;
const VS = /* glsl */ `
precision highp float;
in vec3 position, normal;
in vec2 uv;
in vec4 aux;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform float uBurn, uSeam, uTime;
out vec3 vP, vN, vT;
out vec2 vUv;
out vec4 vX;
void main() {
  vec4 w=modelMatrix*vec4(position,1.);
  if(aux.y>3.5) {
    float reach=.10+uBurn*1.05, hot=smoothstep(reach,reach*.30,abs(aux.x-uSeam))*smoothstep(.02,.45,uBurn), run=.5
        +.5*sin(uTime*.9+uv.y*40.);
    w.y-=hot*aux.w*aux.w*(.05+.13*run*uBurn);
    w.xyz-=mat3(modelMatrix)*normal*hot*aux.z*(.004+.010*uBurn)*(1.-aux.w*.6);
    w.xyz+=mat3(modelMatrix)*normal*hot*aux.z*.0032*sin(uTime*8.+aux.x*70.+uv.x*9.);
  }
  vP=w.xyz;
  mat3 m=mat3(modelMatrix);
  vN=m*normal;
  vT=m*vec3(1.,0.,0.);
  vUv=uv;
  vX=aux;
  gl_Position=projectionMatrix*viewMatrix*w;
}
`;

const KIND = { pine: 0, wet: 1, hollow: 2, resin: 3 },
  TINT = { pine: [0.86, 0.72, 0.62], wet: [0.72, 0.74, 0.66], hollow: [1.02, 0.95, 0.84], resin: [0.94, 0.72, 0.55] };

export class Pile {
  constructor(scene, U, q) {
    this.scene = scene;
    this.U = U;
    this.q = q;
    this.logs = new Map();
    this.debris = [];
    this.seenBreaks = new Set();
    this.first = true;
    this.onLand = null;
    this.onBreak = null;
    this.caps = [];
    this.group = new THREE.Group();
    scene.add(this.group);
  }
  async load() {
    const names = { pine: 'pine', wet: 'wet', hollow: 'hollow', resin: 'pine' },
      seg = this.q.name === 'low' ? 26 : this.q.name === 'mid' ? 40 : 52;
    this.kit = {};
    await Promise.all(
      Object.entries(names).map(async ([k, n]) => {
        const [d, m, h] = await Promise.all([
          texture(`b_${n}.webp`, { srgb: true, aniso: this.q.aniso }),
          texture(`b_${n}_n.webp`, { aniso: this.q.aniso }),
          heights(`b_${n}_h.webp`),
        ]);
        const seed = 11 + KIND[k] * 7;
        this.kit[k] = { d, m, a: halfGeometry(k, h, seed, -1, seg), b: halfGeometry(k, h, seed, 1, seg) };
      }),
    );
  }
  material(kind) {
    const k = this.kit[kind],
      T = TINT[kind];
    return new Shader({
      defines: defines(this.q),
      vertexShader: VS,
      fragmentShader: FRAG,
      uniforms: {
        ...this.U,
        tBark: { value: k.d },
        tBarkN: { value: k.m },
        uBurn: { value: 0 },
        uSeam: { value: 0 },
        uKind: { value: KIND[kind] },
        uIce: { value: 0 },
        uHot: { value: 0 },
        uDis: { value: 0 },
        uSkip: { value: -1 },
        uHint: { value: 0 },
        uAgeL: { value: 9 },
        uStage: { value: 0 },
        uRisk: { value: 0 },
        uTint: { value: new THREE.Vector3(...T) },
      },
    });
  }
  add(l, t) {
    const s = L.SLOTS[l.slot],
      k = this.kit[l.wood] || this.kit.pine,
      m = this.material(l.wood),
      g = new THREE.Group(),
      a = new THREE.Mesh(k.a, m),
      b = new THREE.Mesh(k.b, m);
    a.frustumCulled = b.frustumCulled = false;
    g.add(a, b);
    this.group.add(g);
    const o = {
      id: l.id,
      slot: l.slot,
      x: s.x,
      z: s.z,
      yaw: s.yaw,
      ax: Math.cos(s.yaw),
      az: -Math.sin(s.yaw),
      y: 0,
      vy: 0,
      tilt: 0,
      vt: 0,
      roll: l.wood === 'resin' ? (hsh(l.id, 3, 5) - 0.5) * 0.5 : hsh(l.id, 3, 5) * 6.28,
      vr: 0,
      g,
      m,
      born: l.at,
      log: l,
      thud: false,
      burn: l.burn,
      ice: l.frost,
      hint: 0,
      cross: [],
    };
    // Where it crosses older wood it rests on that wood.
    for (const p of this.logs.values()) {
      const det = o.ax * p.az - o.az * p.ax;
      if (Math.abs(det) < 0.05) continue;
      const dx = p.x - o.x,
        dz = p.z - o.z,
        u = (dx * p.az - dz * p.ax) / det,
        v = (dx * o.az - dz * o.ax) / det;
      if (Math.abs(u) < HALF * 0.98 && Math.abs(v) < HALF * 0.98) o.cross.push({ id: p.id, u, v });
    }
    let base = 0;
    for (const u of [-1, -0.5, 0, 0.5, 1]) base = Math.max(base, bedY(o.x + o.ax * u, o.z + o.az * u) + R0 * 0.9);
    for (const c of o.cross) {
      const p = this.logs.get(c.id);
      if (p) base = Math.max(base, p.y + Math.sin(p.tilt) * c.v + R0 * 1.85);
    }
    const age = t - l.at;
    o.base = base;
    o.y = base + (age < LAND_SECONDS ? 6.6 * (LAND_SECONDS ** 2 - Math.max(0, age) ** 2) + 0.05 : 0.02);
    o.vy = age < LAND_SECONDS ? -13.2 * Math.max(0, age) : 0;
    o.tilt = age < 1 ? (hsh(l.id, 1, 9) - 0.5) * 0.35 : 0;
    o.thud = age > 1;
    this.logs.set(l.id, o);
    return o;
  }
  /** Follow the shared state: add arrivals, break what broke, forget the rest. */
  sync(f, t, clear) {
    const live = new Set(f.logs.map((l) => l.id));
    for (const l of [...f.logs].sort((a, b) => a.at - b.at)) {
      const o = this.logs.get(l.id);
      if (o) o.log = l;
      else this.add(l, t);
    }
    for (const b of f.breaks)
      if (!this.seenBreaks.has(b.id)) {
        this.seenBreaks.add(b.id);
        const o = this.logs.get(b.id),
          age = t - b.t;
        if (o) {
          if (age < clear) this.shatter(o, b, clear);
          this.remove(o);
        } else if (age < clear * 0.6 && !this.first) {
          const k = this.add({ id: b.id, slot: b.slot, wood: b.wood, at: t - 5, burn: 1, frost: 0, stage: 1, side: 1 }, t);
          this.shatter(k, b, clear);
          this.remove(k);
        }
      }
    for (const o of [...this.logs.values()]) if (!live.has(o.id)) this.remove(o);
    if (this.first) {
      for (let i = 0; i < 160; i++) this.physics(1 / 90, true);
      this.first = false;
    }
    if (this.seenBreaks.size > 80) this.seenBreaks = new Set([...this.seenBreaks].slice(-40));
  }
  reset() {
    for (const o of [...this.logs.values()]) this.remove(o);
    for (const d of this.debris) this.drop(d);
    this.debris = [];
    this.seenBreaks.clear();
    this.first = true;
  }
  remove(o) {
    this.logs.delete(o.id);
    this.group.remove(o.g);
    o.m.dispose();
  }
  drop(d) {
    this.group.remove(d.mesh);
    d.mesh.material.dispose();
  }
  shatter(o, b, clear) {
    const k = this.kit[b.wood] || this.kit.pine,
      q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
    o.g.updateMatrixWorld(true);
    o.g.getWorldQuaternion(q0);
    const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(q0),
      sd = b.seed;
    for (const side of [-1, 1]) {
      const m = this.material(b.wood),
        mesh = new THREE.Mesh(side < 0 ? k.a : k.b, m);
      mesh.frustumCulled = false;
      m.uniforms.uBurn.value = 1;
      m.uniforms.uHot.value = 1.2;
      m.uniforms.uSeam.value = 0;
      this.group.add(mesh);
      const c = new THREE.Vector3(o.x, o.y, o.z).addScaledVector(ax, side * HALF * 0.5),
        r = (i) => hsh(sd, i + side * 3, 77) - 0.5,
        perp = new THREE.Vector3(-ax.z, 0, ax.x).normalize();
      this.debris.push({
        mesh,
        m,
        side,
        p: c,
        v: ax
          .clone()
          .multiplyScalar(side * (1.0 + r(1) * 0.7))
          .add(new THREE.Vector3(r(2) * 0.9, 1.75 + r(3) * 0.8, r(4) * 0.9)),
        q: q0.clone(),
        w: perp
          .clone()
          .multiplyScalar(-side * (3.1 + r(5) * 2.4))
          .addScaledVector(ax, r(6) * 5)
          .add(new THREE.Vector3(0, r(7) * 2.4, 0)),
        age: 0,
        life: clear,
        hit: false,
      });
    }
    this.onBreak?.(o, b);
  }
  physics(dt, quiet) {
    const G = 13.2;
    for (const o of this.logs.values()) {
      o.vy -= G * dt;
      o.y += o.vy * dt;
      o.tilt += o.vt * dt;
      o.vt *= Math.exp(-dt * 1.6);
      let rest = false,
        best = 0;
      const hit = (u, h) => {
        const y = o.y + Math.sin(o.tilt) * u,
          pen = h - y;
        if (pen <= 0) return;
        const v = o.vy + o.vt * u,
          k = 1 + (u * u) / 0.55;
        best = Math.max(best, -v);
        if (v < 0) {
          const e = v < -1.2 ? 0.2 : 0,
            j = (-(1 + e) * v) / k;
          o.vy += j;
          o.vt += (j * u) / 0.55;
        }
        o.y += (pen * 0.55) / k;
        o.tilt += (pen * 0.55 * u) / 0.55 / k;
        rest = true;
      };
      for (const u of [-1.12, -0.6, 0, 0.6, 1.12]) hit(u, bedY(o.x + o.ax * u, o.z + o.az * u) + R0 * 0.88);
      for (const c of o.cross) {
        const p = this.logs.get(c.id);
        if (p) hit(c.u, p.y + Math.sin(p.tilt) * c.v + R0 * 1.86);
      }
      if (rest) {
        o.vy *= 1 - Math.min(1, dt * 5);
        o.vt *= 1 - Math.min(1, dt * 7);
        if (!o.thud && best > 1.5) {
          o.thud = true;
          o.vr = (hsh(o.id, 9, 2) - 0.5) * 1.6;
          if (!quiet) this.onLand?.(o, best);
        } else if (o.thud && best > 1.6 && !quiet) this.onLand?.(o, best * 0.5);
      }
      o.tilt = Math.max(-0.42, Math.min(0.42, o.tilt));
      o.roll += o.vr * dt;
      o.vr *= Math.exp(-dt * 3.2);
    }
    const r = new THREE.Vector3(),
      t = new THREE.Vector3(),
      n = new THREE.Vector3(),
      im = new THREE.Vector3(),
      dq = new THREE.Quaternion();
    for (const d of this.debris) {
      d.v.y -= G * 0.82 * dt;
      d.p.addScaledVector(d.v, dt);
      const wl = d.w.length();
      if (wl > 1e-4) {
        dq.setFromAxisAngle(t.copy(d.w).divideScalar(wl), wl * dt);
        d.q.premultiply(dq).normalize();
      }
      for (const lx of [-0.5, 0, 0.5]) {
        r.set(lx, 0, 0).applyQuaternion(d.q);
        const x = d.p.x + r.x,
          y = d.p.y + r.y,
          z = d.p.z + r.z;
        let h = bedY(x, z);
        const ey = h + R0 * 0.86 - y;
        if (ey <= 0) continue;
        n.set(bedY(x - 0.12, z) - bedY(x + 0.12, z), 0.24, bedY(x, z - 0.12) - bedY(x, z + 0.12)).normalize();
        r.y -= R0 * 0.86;
        t.crossVectors(d.w, r).add(d.v);
        const vn_ = t.dot(n);
        d.p.y += ey * 0.5;
        if (vn_ < 0) {
          if (!d.hit && vn_ < -1.2) {
            d.hit = true;
            if (!quiet) this.onLand?.({ x, z, y }, 1.6);
          }
          const inv = 1 + (r.lengthSq() / 0.17) * 0.55,
            jn = (-(1 + (vn_ < -1 ? 0.24 : 0)) * vn_) / inv;
          im.copy(n).multiplyScalar(jn);
          t.addScaledVector(n, -vn_);
          const tl = t.length();
          if (tl > 1e-4) im.addScaledVector(t, -Math.min(0.62 * jn, tl / inv) / tl);
          d.v.add(im);
          d.w.addScaledVector(r.clone().cross(im), 1 / 0.17);
        }
      }
      d.v.multiplyScalar(Math.exp(-dt * 0.35));
      d.w.multiplyScalar(Math.exp(-dt * 1.1));
    }
  }
  update(dt, f, t, hintId, flames = []) {
    this.acc = Math.min(0.1, (this.acc || 0) + dt);
    while (this.acc > 1 / 90) {
      this.physics(1 / 90, false);
      this.acc -= 1 / 90;
    }
    const caps = this.caps;
    caps.length = 0;
    const e = new THREE.Euler(),
      qy = new THREE.Quaternion(),
      qz = new THREE.Quaternion(),
      qx = new THREE.Quaternion();
    for (const o of this.logs.values()) {
      const l = o.log,
        U = o.m.uniforms;
      o.burn += (Math.min(1, l.burn) - o.burn) * Math.min(1, dt * 9);
      o.ice += ((l.frost > 0 ? 0.35 + 0.65 * l.frost : 0) - o.ice) * Math.min(1, dt * 7);
      o.g.position.set(o.x, o.y, o.z);
      qy.setFromEuler(e.set(0, o.yaw, 0));
      qz.setFromEuler(e.set(0, 0, o.tilt));
      qx.setFromEuler(e.set(o.roll, 0, 0));
      o.g.quaternion.copy(qy).multiply(qz).multiply(qx);
      const s = seamOf(l),
        c = L.SLOTS[l.slot],
        along = (s.x - c.x) * o.ax + (s.z - c.z) * o.az;
      if (o.seam === undefined) o.seam = along;
      o.seam += (along - o.seam) * Math.min(1, dt * 8);
      U.uBurn.value = o.burn;
      U.uSeam.value = o.seam;
      U.uIce.value = o.ice < 0.02 ? 0 : o.ice;
      U.uAgeL.value = t - l.at;
      U.uStage.value = l.stage;
      o.hint += ((landed(f, l) ? (l.id === hintId ? 1 : 0.45) : 0) - o.hint) * Math.min(1, dt * 5);
      U.uHint.value = o.hint;
      U.uSkip.value = caps.length;
      if (l.wood === 'resin') {
        let r = 0;
        if (l.burn > 0.45 && l.frost <= 0)
          for (const p of flames) if (p.fan && p.out == null && Math.hypot(p.x - s.x, p.z - s.z) < 0.55) r = 1;
        o.risk = (o.risk || 0) + (r - (o.risk || 0)) * Math.min(1, dt * (r ? 4 : 2.2));
        U.uRisk.value = o.risk;
      }
      const ct = Math.cos(o.tilt),
        st = Math.sin(o.tilt);
      caps.push([
        o.x - o.ax * ct * HALF * 0.95,
        o.y - st * HALF * 0.95,
        o.z - o.az * ct * HALF * 0.95,
        R0 * 0.94,
        o.x + o.ax * ct * HALF * 0.95,
        o.y + st * HALF * 0.95,
        o.z + o.az * ct * HALF * 0.95,
        1,
      ]);
    }
    const v = new THREE.Vector3();
    for (const d of [...this.debris]) {
      d.age += dt;
      const U = d.m.uniforms,
        off = -d.side * HALF * 0.5;
      U.uHot.value = 1.25 * Math.exp(-d.age * 0.8);
      U.uDis.value = Math.max(0, (d.age - d.life + 1.15) / 1.15);
      U.uSkip.value = caps.length;
      if (d.age >= d.life) {
        this.drop(d);
        this.debris.splice(this.debris.indexOf(d), 1);
        continue;
      }
      v.set(off, 0, 0).applyQuaternion(d.q);
      d.mesh.position.copy(d.p).add(v);
      d.mesh.quaternion.copy(d.q);
      v.set(0.55, 0, 0).applyQuaternion(d.q);
      caps.push([d.p.x - v.x, d.p.y - v.y, d.p.z - v.z, R0 * 0.92, d.p.x + v.x, d.p.y + v.y, d.p.z + v.z, 1 - U.uDis.value]);
    }
  }
  /** Height of the wood surface under a point, or -1. */
  /** Top of the pile here. A log still in the air holds nothing up yet. */
  topY(x, z) {
    let y = -1;
    for (const o of this.logs.values()) {
      if (!o.thud && o.y > o.base + 0.1) continue;
      const dx = x - o.x,
        dz = z - o.z,
        u = dx * o.ax + dz * o.az,
        d = Math.abs(-dx * o.az + dz * o.ax);
      if (Math.abs(u) > HALF || d > R0 * 0.98) continue;
      y = Math.max(y, o.y + Math.sin(o.tilt) * u + Math.sqrt(R0 * R0 - d * d) * 0.94);
    }
    return y;
  }
}
