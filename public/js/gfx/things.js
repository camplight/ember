// things.js — pinecones, stray coals, litter, supper and the gloved hand that brings them.
import { THREE, texture, COMMON } from './util.js';
import { groundY, leafGeo, withAO, merge } from './world.js';
import * as L from '../sim/land.js';
import { HANDS, DODGE, bodyKind, IMPACT_RADIUS } from '../sim/events.js';

const RAD = { cone: 0.24, coal: 0.17, bottle: 0.15, ice: 0.2, potato: 0.17, wetleaf: 0.06, dryleaf: 0.06 };
const hsh = (x, s) => {
  let n = Math.imul(x | 0, 374761393) + Math.imul(s | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
const lump = (r, d, rough, seed, flat) => {
  const g = new THREE.IcosahedronGeometry(1, d),
    p = g.attributes.position,
    v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n =
      Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 2.7 + seed * 2) * Math.sin(v.z * 3.3 + seed * 3) +
      0.5 * Math.sin(v.x * 7 + seed * 5) * Math.sin(v.y * 6.1) * Math.sin(v.z * 6.7 + seed);
    const b = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)),
      k = r * (1 + rough * n) * (0.72 + (0.28 / b) * 0.8);
    p.setXYZ(i, v.x * k * 1.15, v.y * k * 0.92, v.z * k);
  }
  if (flat) {
    g.computeVertexNormals();
  } else {
    const m = new Map();
    g.computeVertexNormals();
    const N = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const q = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`,
        e = m.get(q) || [0, 0, 0];
      e[0] += N.getX(i);
      e[1] += N.getY(i);
      e[2] += N.getZ(i);
      m.set(q, e);
    }
    for (let i = 0; i < p.count; i++) {
      const e = m.get(`${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`),
        l = Math.hypot(...e) || 1;
      N.setXYZ(i, e[0] / l, e[1] / l, e[2] / l);
    }
  }
  return withAO(g);
};
const lathe = (pts, seg = 24) =>
  withAO(
    new THREE.LatheGeometry(
      pts.map(([x, y]) => new THREE.Vector2(x, y)),
      seg,
    ),
  );

const COAL_FS =
  COMMON +
  /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vA;
out vec4 o;
uniform vec3 cameraPosition;
uniform float uGlow, uAl, uSkipC;
void main() {
  vec3 v=normalize(cameraPosition-vP), N=normalize(vN);
  vec3 w=abs(N);
  w/=w.x+w.y+w.z;
  vec3 q=vP*0.+vec3(vUv,vA);
  vec3 c1=texture(tChar,vUv*vec2(2.,1.4)).rgb;
  vec3 n=normalize(N+vec3(c1.r-.5,0.,c1.g-.5)*1.1);
  float k=texture(tNoise,vUv*1.3+uTime*.03).g;
  vec3 c=lit(vP,n,v,Surf(mix(vec3(.02),vec3(.22,.21,.20),smoothstep(.5,.9,k)*sat(N.y)),.8,.03,1.,.1,uSkipC));
  c+=ember((c1.b*1.05+.34*(1.-abs(N.y))+.16*k)*uGlow*(.86+.16*sin(uTime*7.+vUv.x*20.)))*4.6;
  o=vec4(clean(fogged(c,vP,cameraPosition))*uAl,1.);
}
`;
const CONE_FS =
  COMMON +
  /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vA;
out vec4 o;
uniform vec3 cameraPosition;
uniform float uGlow, uAl, uSkipC;
void main() {
  vec3 v=normalize(cameraPosition-vP), n=normalize(vN);
  float t=vUv.x, k=vUv.y;
  vec3 a=mix(vec3(.050,.022,.010),vec3(.30,.155,.065),smoothstep(.25,.80,t));
  a=mix(a,vec3(.50,.33,.18),smoothstep(.80,1.,t)*(.55+.5*k));
  a*=.75+.5*k;
  float w=uWet;
  a*=1.-w*.35;
  vec3 c=lit(vP,n,v,Surf(a,mix(.72,.35,w),.035,vA*vA,.16,uSkipC));
  c+=ember(uGlow*smoothstep(.5,1.,t)*(.6+.5*k))*2.4;
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`;
const PAPER_FS =
  COMMON +
  /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vA;
out vec4 o;
uniform vec3 cameraPosition;
uniform float uGlow, uAl;
uniform sampler2D tM;
void main() {
  float n=texture(tNoise,vUv*.8).r*.6+texture(tNoise,vUv*2.7).g*.4;
  float e=n*.75+.30*length(vUv-.5)*0.+.18-uGlow*1.12;
  if(e<0.) discard;
  vec3 v=normalize(cameraPosition-vP), N=normalize(vN);
  if(!gl_FrontFacing) N=-N;
  vec3 a=texture(tM,vUv).rgb*vec3(.74,.68,.56);
  a=mix(vec3(.02),a,smoothstep(.05,.20,e));
  vec3 c=lit(vP,N,v,Surf(a,.9,.02,1.,.6,-1.));
  c+=ember(smoothstep(.055,.0,e)*1.15*step(.01,uGlow))*2.6;
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`;
// drifted sand: ripples, loose grains, coals glowing through where it runs thin, and holes that open as it is fanned away
const SAND_FS =
  COMMON +
  /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vA;
out vec4 o;
uniform vec3 cameraPosition;
uniform float uGlow, uAl, uSkipC;
void main() {
  float k=vUv.y, n1=texture(tNoise,vP.xz*.75).r, n2=texture(tNoise,vP.xz*2.3+vP.y).g, thin=k*1.15+(n1-.5)*.45+(n2-.5)*.38-.10
      -uGlow*1.05;
  if(thin<0.) discard;
  vec3 v=normalize(cameraPosition-vP), N=normalize(vN), T=normalize(cross(N,vec3(.3,.1,1.))), B=cross(N,T);
  float ph=dot(vP.xz,vec2(.86,.50))*46.+n1*9.+n2*2.5, rp=sin(ph)+.35*sin(ph*2.+1.), e=.006;
  vec2 g=vec2(texture(tNoise,vP.xz*6.1+vec2(e,0.)).g,texture(tNoise,vP.xz*6.1+vec2(0.,e)).g)-texture(tNoise,vP.xz*6.1).g;
  vec3 n=normalize(N+T*cos(ph)*.30*smoothstep(.05,.4,k)+(T*g.x+B*g.y)*9.);
  float gr=h21(floor(vP.xz*310.)+floor(vP.y*310.));
  vec3 a=mix(vec3(.30,.115,.052),vec3(.50,.235,.115),smoothstep(-.8,1.2,rp)*.6+n2*.4)*(.72+.5*gr);
  float low=smoothstep(.30,.0,thin);
  vec3 c=lit(vP,n,v,Surf(a,.95,.02,mix(1.,.55,low),.12,uSkipC));
  c+=vec3(1.,.8,.55)*pow(gr,60.)*.5*sat(dot(n,v));
  c=mix(c,c*.55+ember(low*(.62+.5*n2)*uHeat)*1.9,low);
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`;
/* flat marks that hug the ground: impact shadow, target rings, smouldering patches, vents */
const DECAL_VS = `
precision highp float;
in vec3 position;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec2 vQ;
out vec3 vP;
void main() {
  vec4 w=modelMatrix*vec4(position,1.);
  vP=w.xyz;
  vQ=position.xz;
  gl_Position=projectionMatrix*viewMatrix*w;
  gl_Position.z-=.0016*gl_Position.w;
}
`;
const DECAL_FS =
  COMMON +
  /* glsl */ `
in vec2 vQ;
in vec3 vP;
out vec4 o;
uniform float uK, uV, uT;
uniform vec3 uC;
void main() {
  float r=length(vQ), a=atan(vQ.y,vQ.x);
  if(r>1.) discard;
  float n=texture(tNoise,vP.xz*.6).g, n2=texture(tNoise,vP.xz*2.2+uTime*.05).g;
  if(uK<.5) {
    float e=smoothstep(.03,.0,abs(r-.97)), d=smoothstep(1.,.2,r)*(.35+.5*uV), s=smoothstep(.045,.0,abs(r-mix(1.,.06,uV)));
    float ds=step(.5,fract(a*3.8197+uTime*.4));
    o=vec4(uC*(e*ds*1.3+s*2.6),d*.85);
  }
  // incoming impact
  else if(uK<1.5) {
    float g=smoothstep(uV*.9+.12,uV*.9-.05,r+(n-.5)*.5);
    vec3 c=ember(g*(.35+.9*n2)*(.55+.5*sin(uTime*5.+n*9.)*.3))*3.2;
    o=vec4(c,g*.75);
  }
  // smouldering grass
  else if(uK<2.5) {
    float open_=uV, rim=smoothstep(.30,.0,abs(r-.62)), hole=smoothstep(.60,.42,r),
        dust=smoothstep(.1,.75,n+.35-open_*1.0)*smoothstep(1.,.6,r);
    vec3 a1=mix(vec3(.050,.046,.044),vec3(.165,.155,.145),smoothstep(.30,.75,n2*.6+n*.4));
    vec2 dg=vec2(texture(tNoise,vP.xz*2.2+uTime*.05+vec2(.02,0.)).g,texture(tNoise,vP.xz*2.2+uTime*.05+vec2(0.,.02)).g)-n2;
    vec3 dn=normalize(vec3(-dg.x*5.+vQ.x*.35,1.,-dg.y*5.+vQ.y*.35));
    vec3 c=lit(vP,dn,vec3(0.,1.,0.),Surf(a1,.95,.02,1.,.2,-1.))*(rim*.7+dust)
        +ember(hole*(.20+1.1*open_)*(1.-dust*.8)*(.7+.5*n2))*3.4;
    o=vec4(c,max(max(rim*.8,hole*.95),dust)*smoothstep(1.,.85,r));
  }
  // vent
  else {
    float e=smoothstep(.05,.0,abs(r-.90)), pu=.6+.4*sin(uTime*4.);
    o=vec4(uC*(e*pu+.06*smoothstep(1.,.5,r)),0.);
  }
}
`;

export class Things {
  constructor(scene, U, q, kit, world) {
    Object.assign(this, { U, q, kit, world });
    this.root = new THREE.Group();
    scene.add(this.root);
    this.items = new Map();
    this.emitters = [];
  }
  async load() {
    const t = (n, o) => texture(n, o);
    [this.potD, this.potN, this.potatoD, this.potatoN, this.gloveD, this.gloveN, this.leafT, this.char] = await Promise.all([
      t('p_pot.webp', { srgb: true }),
      t('p_pot_n.webp'),
      t('p_potato.webp', { srgb: true }),
      t('p_potato_n.webp'),
      t('p_glove.webp', { srgb: true }),
      t('p_glove_n.webp'),
      t('p_leaf.webp', { srgb: true, repeat: false }),
      t('char.webp', { aniso: this.q.aniso }),
    ]);
    const G = (this.geo = {
      coal: lump(0.185, 3, 0.1, 2.2, false),
      ice: lump(0.25, 2, 0.24, 5.1, true),
      maple: leafGeo(false),
      oak: leafGeo(true),
      disc: disc(),
      mound: mound(),
      paper: paper(),
      drop: lathe(
        [
          [0, 0.62],
          [0.05, 0.5],
          [0.13, 0.34],
          [0.2, 0.18],
          [0.2, 0.04],
          [0.13, -0.07],
          [0, -0.11],
        ],
        20,
      ),
      ...poker(),
    });
    G.bottle = lathe(
      [
        [0, -0.34],
        [0.115, -0.34],
        [0.14, -0.31],
        [0.135, -0.24],
        [0.142, -0.2],
        [0.132, -0.14],
        [0.142, -0.08],
        [0.142, 0.08],
        [0.128, 0.16],
        [0.075, 0.25],
        [0.052, 0.29],
        [0.052, 0.335],
      ],
      26,
    );
    G.cap = lathe(
      [
        [0, 0.4],
        [0.062, 0.4],
        [0.066, 0.385],
        [0.066, 0.325],
        [0, 0.325],
      ],
      18,
    );
    G.label = lathe(
      [
        [0.1445, -0.075],
        [0.1445, 0.075],
      ],
      26,
    );
    G.coffee = lathe(
      [
        [0, 0],
        [0.25, 0],
        [0.27, 0.03],
        [0.265, 0.1],
        [0.2, 0.5],
        [0.19, 0.56],
        [0.2, 0.58],
        [0.2, 0.6],
        [0.1, 0.67],
        [0.035, 0.7],
        [0.035, 0.74],
        [0.06, 0.77],
        [0.035, 0.8],
        [0, 0.805],
      ],
      30,
    );
    const h = new THREE.TorusGeometry(0.17, 0.028, 8, 16, 3.3);
    h.rotateZ(-1.65);
    h.translate(0.24, 0.34, 0);
    const sp = new THREE.CylinderGeometry(0.028, 0.055, 0.3, 10);
    sp.rotateZ(0.75);
    sp.translate(-0.3, 0.36, 0);
    G.coffee2 = withAO(merge([h.toNonIndexed(), sp.toNonIndexed()]));
    G.trivet = trivet();
    this.paperT = newsprint();
  }
  own(fs, u = {}, o = {}) {
    const w = this.world;
    return w.mat(
      fs,
      `
precision highp float;
in vec3 position, normal;
in vec2 uv;
in float ao;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
out vec3 vP, vN;
out vec2 vUv;
out float vA;
void main() {
  vec4 p=modelMatrix*vec4(position,1.);
  vP=p.xyz;
  vN=mat3(modelMatrix)*normal;
  vUv=uv;
  vA=ao;
  gl_Position=projectionMatrix*viewMatrix*p;
}
`,
      { uGlow: { value: 0 }, uAl: { value: 1 }, uSkipC: { value: -1 }, ...u },
      o,
    );
  }
  decal(k, r, c = [1, 0.4, 0.1]) {
    const m = new THREE.Mesh(
      this.geo.disc,
      this.world.mat(
        DECAL_FS,
        DECAL_VS,
        { uK: { value: k }, uV: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Vector3(...c) } },
        {
          transparent: true,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
        },
      ),
    );
    m.scale.set(r, 1, r);
    m.frustumCulled = false;
    m.renderOrder = 3;
    return m;
  }
  make(kind, id) {
    const g = new THREE.Group(),
      W = this.world,
      G = this.geo,
      S = (o) => W.surface(o),
      add = (geo, m) => {
        const x = new THREE.Mesh(geo, m);
        x.frustumCulled = false;
        g.add(x);
        return x;
      },
      it = {
        g,
        kind,
        seed: hsh(id, 7) * 100,
        spin: new THREE.Quaternion().setFromEuler(new THREE.Euler(hsh(id, 1) * 6, hsh(id, 2) * 6, hsh(id, 3) * 6)),
        px: null,
        bob: 0,
      };
    switch (kind) {
      case 'cone':
        it.main = add(this.kit.cone, this.own(CONE_FS));
        break;
      case 'coal':
        it.main = add(G.coal, this.own(COAL_FS, { uGlow: { value: 1 } }));
        it.light = 0.9;
        break;
      case 'ice':
        it.main = add(G.ice, S({ tint: [1.55, 1.8, 1.95], em: [0.05, 0.085, 0.115], glass: true }));
        break;
      case 'potato':
        it.main = add(this.kit.potato, S({ map: this.potatoD, nrm: this.potatoN, rough: 0.6 }));
        break;
      case 'bottle':
        it.main = new THREE.Group();
        g.add(it.main);
        {
          const gm = S({ tint: [0.45, 0.8, 0.62], em: [0.02, 0.05, 0.035], glass: true }),
            a = new THREE.Mesh(G.bottle, gm),
            b = new THREE.Mesh(G.cap, S({ tint: [0.1, 0.28, 0.62], rough: 0.4 })),
            c = new THREE.Mesh(G.label, S({ tint: [0.78, 0.74, 0.62], rough: 0.7, cut: 0.01 }));
          for (const m of [a, b, c]) {
            m.frustumCulled = false;
            it.main.add(m);
          }
          it.glass = gm.uniforms;
        }
        break;
      case 'dryleaf':
      case 'wetleaf': {
        const wet = kind === 'wetleaf',
          x = add(
            wet ? G.oak : G.maple,
            S({
              map: this.leafT,
              cut: 0.5,
              tint: wet ? [0.3, 0.46, 0.22] : [1.15, 1.0, 0.8],
              rough: wet ? 0.18 : 0.75,
              f0: wet ? 0.06 : 0.03,
            }),
          );
        x.scale.setScalar(0.78);
        it.main = x;
        it.leaf = true;
        break;
      }
      case 'sand':
        it.main = add(G.mound, this.own(SAND_FS));
        it.main.scale.set(0.95, 0.5, 0.95);
        break;
      case 'vent':
        it.main = this.decal(2, 0.62);
        g.add(it.main);
        it.main.position.y = 0.03;
        it.rocks = [0, 1, 2, 3, 4, 5].map((i) => {
          const m = add(G.coal, this.own(COAL_FS));
          m.scale.setScalar(0.62 + hsh(i, id) * 0.4);
          m.rotation.set(i, i * 2, i * 3);
          return m;
        });
        break;
      case 'paper':
        it.main = add(G.paper, this.own(PAPER_FS, { tM: { value: this.paperT } }, { side: THREE.DoubleSide }));
        break;
      case 'grill':
        it.main = add(this.kit.pot, S({ map: this.potD, nrm: this.potN, rough: 0.28, f0: 0.05, tint: [1.4, 1.3, 1.2] }));
        it.main.position.y = 0.3;
        add(G.trivet, S({ tint: [0.05, 0.05, 0.055], rough: 0.5, f0: 0.3 }));
        break;
      case 'coffee':
        it.main = new THREE.Group();
        g.add(it.main);
        it.main.position.y = 0.3;
        {
          const m = S({ tint: [0.12, 0.3, 0.52], rough: 0.24, f0: 0.055 });
          for (const q of [G.coffee, G.coffee2]) {
            const x = new THREE.Mesh(q, m);
            x.frustumCulled = false;
            it.main.add(x);
          }
        }
        add(G.trivet, S({ tint: [0.05, 0.05, 0.055], rough: 0.5, f0: 0.3 }));
        break;
      case 'smolder':
        it.main = this.decal(1, 0.75);
        g.add(it.main);
        break;
      default: {
        it.mark = this.decal(0, IMPACT_RADIUS, kind === 'poker' ? [1.4, 0.5, 0.14] : [0.45, 0.85, 1.25]);
        g.add(it.mark);
        if (kind === 'poker') {
          it.main = new THREE.Group();
          g.add(it.main);
          for (const [q, m] of [
            [G.iron, S({ tint: [0.13, 0.125, 0.13], rough: 0.42, f0: 0.4 })],
            [G.tip, S({ tint: [0.35, 0.12, 0.05], em: [3.4, 0.86, 0.13], rough: 0.6 })],
          ]) {
            const x = new THREE.Mesh(q, m);
            x.frustumCulled = false;
            it.main.add(x);
          }
        } else {
          it.main = add(G.drop, S({ tint: [0.55, 0.8, 0.95], em: [0.02, 0.05, 0.07], glass: true }));
          it.main.scale.setScalar(kind === 'splash' ? 1.5 : 1.15);
        }
      }
    }
    if (HANDS.has(kind)) {
      const m = new THREE.Mesh(
        (this.glove ||= oneGlove(this.kit.glove)),
        S({ map: this.gloveD, nrm: this.gloveN, rough: 0.8, tint: [1.2, 1.2, 1.1] }),
      );
      m.frustumCulled = false;
      const arm = new THREE.Mesh(
        (this.sleeve ||= sleeve()),
        S({ map: (this.cloth ||= flannel()), tint: [1, 1, 1], rough: 0.96, bump: 0, cut: 0.01 }),
      );
      arm.frustumCulled = false;
      it.hand = new THREE.Group();
      it.hand.add(m);
      m.rotation.set(0.24, 2.846, 0, 'YXZ');
      m.position.set(0.163, 0.03, 0.04);
      arm.rotation.x = Math.PI / 2 - 0.25;
      arm.position.set(0, 0.79, 3.7);
      it.hand.add(arm);
      it.hand.scale.setScalar(1.05);
      g.add(it.hand);
    }
    g.traverse((o) => {
      const u = o.material?.uniforms?.uSkipC;
      if (u) (it.skips ||= []).push(u);
    });
    this.root.add(g);
    return it;
  }
  drop(it) {
    this.root.remove(it.g);
    it.g.traverse((o) => o.material?.dispose());
  }
  clear() {
    for (const it of this.items.values()) this.drop(it);
    this.items.clear();
  }
  /** list: [{key, id, kind, x, z, task?}] in display space; t is fire time. */
  update(dt, f, t, list, topY, caps, lights) {
    const seen = new Set();
    for (const o of list) {
      seen.add(o.key);
      const kind = o.kind === 'cone' ? 'cone' : bodyKind(o.kind);
      let it = this.items.get(o.key);
      if (!it) {
        it = this.make(kind === 'coal' ? 'coal' : o.kind, o.id);
        this.items.set(o.key, it);
        it.born = t;
      }
      const k = o.task,
        r = RAD[kind] ?? 0,
        gy = Math.max(groundY(o.x, o.z), r && k?.on <= t ? topY(o.x, o.z) : -1);
      it.gy = it.gy === undefined ? gy : it.gy + (gy - it.gy) * Math.min(1, dt * 14);
      let x = o.x,
        z = o.z,
        y = it.gy;
      if (r) {
        const e = k ? Math.max(0, Math.min(1, (t - k.at) / Math.max(0.01, k.on - k.at))) : 1,
          dx = it.px == null ? 0 : x - it.px,
          dz = it.px == null ? 0 : z - it.pz,
          d = Math.hypot(dx, dz);
        it.px = x;
        it.pz = z;
        if (d > 1e-5 && d < 0.5 && !it.leaf) {
          const ax = new THREE.Vector3(dz / d, 0, -dx / d),
            q = new THREE.Quaternion().setFromAxisAngle(ax, d / (r * (kind === 'bottle' ? 0.95 : 1)));
          if (kind === 'bottle') {
            it.yaw = it.yaw ?? hsh(o.id, 4) * 6;
            const want = Math.atan2(-dz, dx) + Math.PI / 2;
            it.yaw += Math.atan2(Math.sin(want - it.yaw), Math.cos(want - it.yaw)) * Math.min(1, d * 6);
            it.rollA = (it.rollA || 0) + d / r;
          } else it.spin.premultiply(q);
        }
        if (e < 1) {
          if (k.fx !== undefined && kind === 'coal') {
            x = k.fx + (o.x - k.fx) * e;
            z = k.fz + (o.z - k.fz) * e;
            y = 0.35 + (it.gy - 0.35) * e + 4 * 1.55 * e * (1 - e);
            it.spin.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0.6, 0.2, 0.7).normalize(), dt * 9));
          } else if (it.leaf) {
            y += (1 - e) * 2.6;
            x += Math.sin(t * 3 + it.seed) * 0.4 * (1 - e);
          } else if (!it.hand) y += 6.6 * (1 - e * e) * 0.5;
          it.air = 1;
        } else if (it.air) {
          it.air = 0;
          it.vy = kind === 'coal' ? 1.5 : 0.8;
          it.land = 1;
        }
        if (it.vy !== undefined) {
          it.bob += it.vy * dt;
          it.vy -= 11 * dt;
          if (it.bob <= 0) {
            it.bob = 0;
            it.vy = Math.abs(it.vy) > 0.6 ? -it.vy * 0.4 : undefined;
          }
        }
        const m = it.main;
        it.g.position.set(x, 0, z);
        m.position.y = y + r * (it.leaf ? 0.5 : 0.96) + it.bob;
        if (kind === 'bottle') {
          m.rotation.set(0, 0, 0);
          m.rotateY(it.yaw ?? hsh(o.id, 4) * 6);
          m.rotateZ(Math.PI / 2);
          m.rotateY(it.rollA || 0);
        } else if (it.leaf)
          m.rotation.set(
            Math.sin(t * 1.3 + it.seed) * 0.08 * (e < 1 ? 5 : 1),
            it.seed + d * 3,
            0.1 + (e < 1 ? Math.sin(t * 4) * 0.6 : 0),
          );
        else m.quaternion.copy(it.spin);
        it.y = m.position.y;
        const R = Math.hypot(x, z),
          age = k && e >= 1 ? Math.max(0, Math.min(1, (t - k.on) / Math.max(1, k.due - k.on))) : 0;
        if (kind === 'bottle') {
          const a = age * age;
          m.scale.set(1 + 0.16 * a, 1 - 0.2 * a, 1 - 0.42 * a);
          m.position.y -= r * 0.4 * a;
          it.fume = Math.max(0, age - 0.28) * 1.3;
          it.sooty = true;
          if (it.glass) it.glass.uTint.value.set(0.45 - 0.33 * a, 0.8 - 0.66 * a, 0.62 - 0.52 * a);
        } else if (kind === 'ice') {
          const w = 1 - 0.46 * age;
          m.scale.set(w * (1 + 0.1 * age), w * (1 - 0.18 * age), w);
          m.position.y -= r * 0.55 * age;
          it.wetness = 0.25 + 0.75 * age;
        } else if (kind === 'potato') {
          const q = 1 - 0.94 * age ** 1.25;
          m.material.uniforms.uTint.value.set(q, q * (1 - 0.12 * age), q * (1 - 0.2 * age));
          m.material.uniforms.uEm.value
            .set(1.0, 0.24, 0.04)
            .multiplyScalar(Math.max(0, age - 0.6) ** 2 * (1.1 + 0.5 * Math.sin(t * 5 + it.seed)));
          it.fume = Math.max(0, age - 0.42) * 1.1;
          it.sooty = age > 0.7;
        } else if (kind === 'wetleaf') {
          m.scale.setScalar(0.78 * (1 - 0.22 * age));
          m.material.uniforms.uTint.value.set(0.3 - 0.12 * age, 0.46 - 0.32 * age, 0.22 - 0.15 * age);
          it.wetness = 0.35 + 0.5 * age;
        }
        if (kind === 'cone') {
          m.material.uniforms.uGlow.value = Math.max(0, 0.55 - (R - f.radius) * 1.4) * f.heat;
        }
        if (kind === 'coal') {
          const danger = k?.p || 0;
          m.material.uniforms.uGlow.value = 0.8 + danger * 0.5 + (o.kind === 'drift' ? -0.1 * Math.max(0, Math.sin(t * 0.8)) : 0);
          lights?.push([x, m.position.y + 0.12, z, 0.3 + danger * 0.5]);
          it.smoke = 1;
        }
        if (e >= 1 && caps && !it.leaf) {
          it.skips?.forEach((u) => {
            u.value = caps.length;
          });
          caps.push([x - 0.02, m.position.y, z, r * 0.95, x + 0.02, m.position.y, z, 0.9]);
        }
      } else {
        it.g.position.set(x, y, z);
        const p = k.p || 0;
        if (it.seenP !== undefined && p > it.seenP + 1e-4 && (o.kind === 'sand' || o.kind === 'vent')) it.stir = 0.22;
        it.seenP = p;
        const e = Math.max(0, Math.min(1, (t - k.at) / Math.max(0.01, k.on - k.at)));
        if (o.kind === 'sand') {
          const s = Math.min(1, (t - k.at) / 0.7),
            h = s * (1 - p * 0.62),
            u = it.main.material.uniforms.uGlow;
          it.main.scale.set(1.0 * (0.7 + 0.3 * s), 0.46 * h, 1.0 * (0.7 + 0.3 * s));
          u.value += (p * 0.92 - u.value) * Math.min(1, dt * 7);
        } else if (o.kind === 'vent') {
          it.main.material.uniforms.uV.value += (p - it.main.material.uniforms.uV.value) * Math.min(1, dt * 8);
          it.rocks.forEach((m, i) => {
            const a = i * 1.047 + it.seed,
              d = 0.5 + (i % 2 ? 0 : -0.26 * (1 - p));
            m.position.set(Math.cos(a) * d, 0.05 + (i % 2 ? 0 : 0.1 * (1 - p)), Math.sin(a) * d);
          });
        } else if (o.kind === 'paper') {
          it.main.position.y = 0.1;
          it.main.rotation.y = it.seed;
          it.main.material.uniforms.uGlow.value += (p * 0.95 - it.main.material.uniforms.uGlow.value) * Math.min(1, dt * 6);
        } else if (o.kind === 'smolder') {
          it.main.position.y = 0.04;
          it.main.material.uniforms.uV.value = e < 1 ? 0 : 0.25 + 0.75 * Math.min(1, (t - k.on) / 13);
          it.smoke = 1;
          if (e < 1) lights?.push([k.fx + (k.x - k.fx) * e, y + 4 * 1.4 * e * (1 - e) + 0.3, k.fz + (k.z - k.fz) * e, 0.3]);
        } else if (o.kind === 'grill' || o.kind === 'coffee') {
          it.main.rotation.y = it.seed;
          const hot = k.h || 0;
          it.main.position.y = 0.3 + (hot > 0.8 ? Math.sin(t * 40) * 0.008 : 0);
          it.steam = hot;
          it.skips?.forEach((u) => {
            u.value = caps.length;
          });
          caps?.push([x - 0.1, y + 0.5, z, 0.33, x + 0.1, y + 0.5, z, 0.9]);
        } else if (DODGE.has(o.kind)) {
          const u = Math.max(0, Math.min(1, (t - k.at) / (k.due - k.at)));
          it.mark.position.y = 0.05;
          it.mark.material.uniforms.uV.value = u;
          const fall = Math.max(0, (u - 0.72) / 0.28);
          if (o.kind === 'poker') this.strike(it, o, t, u, 0, lights);
          else {
            it.main.position.y = 0.3 + (1 - fall ** 2) * 6.2;
            it.main.visible = fall > 0;
          }
        } else if (it.hand) {
          /* placed */
        }
      }
      if (it.hand) {
        // the camper reaches in from the side, past the far edge, so the arm never covers your flame
        const T = t - k.at,
          on = k.on - k.at,
          h = it.hand;
        if (!it.reach) {
          const w = this.yaw || 0,
            rx = Math.cos(w),
            rz = -Math.sin(w),
            a = o.x * rx + o.z * rz >= 0 ? 1 : -1,
            x1 = rx * a * 0.86 - Math.sin(w) * 0.52,
            z1 = rz * a * 0.86 - Math.cos(w) * 0.52;
          it.reach = { x: x1, z: z1, a: Math.atan2(x1, z1) };
          h.rotation.order = 'YXZ';
        }
        const R = it.reach;
        if (o.kind !== 'poker') {
          const inn = Math.min(1, T / Math.max(0.1, on)),
            out = Math.max(0, (T - on - 0.12) / 0.75),
            e = 1 - (1 - inn) ** 3,
            far = 1 - e + out * out,
            hi = o.kind === 'grill' ? 0.6 : o.kind === 'coffee' ? 0.8 : 0;
          h.visible = out < 1.4;
          h.position.set(
            R.x * (0.1 + far * 4.8),
            0.42 + hi + (it.g.position.y ? 0 : it.gy) + far * 1.7 + out * 0.3,
            R.z * (0.1 + far * 4.8),
          );
          h.rotation.set(0.12 - far * 0.16, R.a, 0);
          if (T < on) {
            const m = it.main,
              by = h.position.y - 0.34 - hi + (hi ? 0.22 : 0);
            if (r) {
              it.g.position.x = o.x + h.position.x;
              it.g.position.z = o.z + h.position.z;
              m.position.y = by;
              h.position.x = 0;
              h.position.z = 0;
            } else {
              m.position.x = h.position.x;
              m.position.z = h.position.z;
              m.position.y = Math.max(m.position.y, by);
            }
          } else if (!r && it.main.position) {
            it.main.position.x = 0;
            it.main.position.z = 0;
          }
        }
      }
      it.x = x;
      it.z = z;
      it.task = k;
      it.o = o;
    }
    for (const [k, it] of this.items)
      if (!seen.has(k)) {
        if (it.kind === 'poker' && it.o && (it.gone = (it.gone || 0) + dt) < 0.95) {
          it.mark.visible = false;
          this.strike(it, it.o, t, 1, it.gone, lights);
          continue;
        }
        this.drop(it);
        this.items.delete(k);
      }
  }
  /** Somebody stirs the fire: the poker slides in from the side, hangs over its mark, stabs, and is drawn back out. */
  strike(it, o, t, u, gone, lights) {
    const w = this.yaw || 0,
      rig = it.main,
      h = it.hand,
      P = 0.98;
    if (it.turn === undefined) {
      const rx = Math.cos(w),
        rz = -Math.sin(w),
        a = o.x * rx + o.z * rz >= 0 ? 1 : -1;
      it.turn = Math.atan2(rx * a * 0.94 - Math.sin(w) * 0.34, rz * a * 0.94 - Math.cos(w) * 0.34);
      h.rotation.order = 'YXZ';
    }
    const cl = (x) => Math.max(0, Math.min(1, x)),
      d = new THREE.Vector3(Math.sin(it.turn) * Math.cos(P), Math.sin(P), Math.cos(it.turn) * Math.cos(P)),
      far = (1 - cl(u / 0.2)) ** 2 * 5 + (gone > 0.16 ? (gone - 0.16) ** 2 * 11 : 0),
      s = cl((u - 0.87) / 0.13),
      lift =
        s <= 0
          ? 0.95 + 0.06 * Math.sin(t * 3.1)
          : s < 0.38
            ? 0.95 + 0.28 * Math.sin((s / 0.38) * 1.5708)
            : 1.23 * (1 - ((s - 0.38) / 0.62) ** 2.2) - 0.05;
    rig.position.copy(d).multiplyScalar(far);
    rig.position.y += lift;
    rig.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    h.visible = true;
    h.position.copy(rig.position).addScaledVector(d, 2.4);
    h.rotation.set(-(P - 0.25), it.turn, 0);
    if (far < 1)
      lights?.push([
        it.g.position.x + rig.position.x,
        it.g.position.y + rig.position.y + 0.15,
        it.g.position.z + rig.position.z,
        0.45,
      ]);
  }
}
/** A fire iron standing on its point: shaft, eye, hook, and a tip that has been in the coals. */
function poker() {
  const shaft = new THREE.CylinderGeometry(0.024, 0.026, 2.1, 10),
    eye = new THREE.TorusGeometry(0.075, 0.018, 7, 16),
    hook = new THREE.TorusGeometry(0.085, 0.02, 7, 12, 2.6),
    low = new THREE.CylinderGeometry(0.026, 0.029, 0.3, 10),
    point = new THREE.ConeGeometry(0.029, 0.16, 10);
  shaft.translate(0, 1.49, 0);
  eye.translate(0, 2.6, 0);
  hook.rotateZ(-0.6);
  hook.translate(0.085, 0.4, 0);
  low.translate(0, 0.3, 0);
  point.rotateX(Math.PI);
  point.translate(0, 0.08, 0);
  return {
    iron: withAO(merge([shaft.toNonIndexed(), eye.toNonIndexed(), hook.toNonIndexed()])),
    tip: withAO(merge([low.toNonIndexed(), point.toNonIndexed()])),
  };
}
function disc() {
  const P = [],
    I = [];
  for (let j = 0; j <= 10; j++)
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * 6.283185,
        r = j / 10;
      P.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    }
  for (let j = 0; j < 10; j++)
    for (let i = 0; i < 40; i++) {
      const o = j * 41 + i;
      I.push(o, o + 1, o + 41, o + 1, o + 42, o + 41);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  return g;
}
function mound() {
  const g = new THREE.SphereGeometry(1, 40, 14, 0, 6.283, 0, 1.571),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      n = 0.1 * Math.sin(x * 5 + z * 2) + 0.07 * Math.sin(z * 7 - x * 3);
    p.setXYZ(i, x * (1 + n), Math.pow(Math.max(0, y), 1.35) * (1 + n * 1.5) + 0.025 * Math.sin(x * 17 + z * 6), z * (1 + n));
  }
  g.computeVertexNormals();
  return withAO(g);
}
function paper() {
  const g = new THREE.PlaneGeometry(1.15, 0.92, 26, 20);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      f =
        Math.abs(((((x * 2.6 + 0.5) % 1) + 1) % 1) - 0.5) * 0.2 +
        Math.abs(((((x * 1.4 + z * 2.2 + 0.3) % 1) + 1) % 1) - 0.5) * 0.16 +
        Math.abs(((((z * 3.1 - x * 0.8) % 1) + 1) % 1) - 0.5) * 0.1;
    p.setY(i, f + 0.35 * (x * x + z * z) * 0.5);
  }
  g.computeVertexNormals();
  return withAO(g);
}
/** The scan is a pair lying together. Keep the upper glove and its lining. */
function oneGlove(g) {
  const I = g.index.array,
    P = g.attributes.position.array,
    n = P.length / 3,
    up = Int32Array.from({ length: n }, (_, i) => i),
    top = (a) => {
      while (up[a] !== a) a = up[a] = up[up[a]];
      return a;
    },
    at = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${P[i * 3].toFixed(4)},${P[i * 3 + 1].toFixed(4)},${P[i * 3 + 2].toFixed(4)}`;
    if (at.has(k)) up[top(i)] = top(at.get(k));
    else at.set(k, i);
  }
  for (let i = 0; i < I.length; i += 3) {
    up[top(I[i])] = top(I[i + 1]);
    up[top(I[i + 1])] = top(I[i + 2]);
  }
  const high = new Map();
  for (let i = 0; i < n; i++) {
    const c = top(i);
    high.set(c, Math.max(high.get(c) ?? -9, P[i * 3 + 1]));
  }
  const keep = [];
  for (let i = 0; i < I.length; i += 3) if (high.get(top(I[i])) > 0.1) keep.push(I[i], I[i + 1], I[i + 2]);
  const o = g.clone();
  o.setIndex(keep);
  return o;
}
/** A shirt sleeve: folds that bunch toward the cuff. */
function sleeve() {
  const g = new THREE.CylinderGeometry(0.235, 0.44, 6.4, 40, 72, true),
    p = g.attributes.position,
    u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      a = Math.atan2(z, x),
      t = (3.2 - y) / 3.4,
      cuff = y > 3.02 ? 1.05 - (y > 3.16 ? 0.06 : 0) : 1,
      f =
        0.055 * Math.exp(-t * 1.1) * Math.sin(y * 13 + Math.sin(a * 2 + y * 2) * 1.8) +
        0.03 * Math.sin(a * 3 + y * 3.1) +
        0.016 * Math.sin(a * 5 - y * 7),
      k = cuff + (y > 3.0 ? 0 : f);
    p.setXYZ(i, x * k, y, z * k);
    u.setXY(i, u.getX(i) * 3, u.getY(i) * 8.2);
  }
  g.computeVertexNormals();
  return withAO(g);
}
function flannel() {
  const n = 256,
    c = document.createElement('canvas');
  c.width = c.height = n;
  const x = c.getContext('2d');
  x.fillStyle = '#7d1f16';
  x.fillRect(0, 0, n, n);
  x.fillStyle = 'rgba(14,8,8,.62)';
  for (const q of [0, 128]) {
    x.fillRect(q, 0, 64, n);
    x.fillRect(0, q, n, 64);
  }
  x.fillStyle = 'rgba(214,178,120,.30)';
  for (const q of [94, 222]) {
    x.fillRect(q, 0, 4, n);
    x.fillRect(0, q, n, 4);
  }
  const im = x.getImageData(0, 0, n, n),
    d = im.data;
  for (let i = 0; i < n * n; i++) {
    const w = (((i % n) + ((i / n) | 0)) % 4 < 2 ? 1.1 : 0.88) * (0.88 + 0.24 * Math.random());
    for (let k = 0; k < 3; k++) d[i * 4 + k] *= w;
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function trivet() {
  const l = [];
  const r = new THREE.TorusGeometry(0.3, 0.022, 6, 28);
  r.rotateX(Math.PI / 2);
  r.translate(0, 0.28, 0);
  l.push(r.toNonIndexed());
  for (let i = 0; i < 3; i++) {
    const c = new THREE.CylinderGeometry(0.02, 0.026, 0.42, 7),
      a = i * 2.094;
    c.rotateZ(0.28);
    c.rotateY(-a);
    c.translate(Math.cos(a) * 0.35, 0.09, Math.sin(a) * 0.35);
    l.push(c.toNonIndexed());
  }
  return withAO(merge(l));
}
function newsprint() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 410;
  const x = c.getContext('2d');
  x.fillStyle = '#efe6d2';
  x.fillRect(0, 0, 512, 410);
  x.fillStyle = '#1d1a17';
  x.textAlign = 'center';
  x.font = '700 40px Georgia, serif';
  x.fillText('The Camplight Times', 256, 46);
  x.fillRect(20, 58, 472, 2);
  x.font = '700 23px Georgia, serif';
  x.fillText('ONE FIRE, STILL BURNING', 256, 88);
  x.fillStyle = '#3a342e';
  for (let k = 0; k < 4; k++)
    for (let j = 0; j < 40; j++) {
      if (k === 1 && j < 18) continue;
      x.fillRect(22 + k * 119, 104 + j * 7.4, 104 * (j % 7 === 6 ? 0.55 : 0.94 + 0.06 * Math.sin(j * 7 + k)), 2.6);
    }
  x.fillStyle = '#5b5147';
  x.fillRect(141, 104, 104, 126);
  x.fillStyle = '#e7a14a';
  x.beginPath();
  x.moveTo(193, 118);
  x.quadraticCurveTo(226, 170, 193, 214);
  x.quadraticCurveTo(160, 176, 193, 118);
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  return t;
}
