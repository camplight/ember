// bed.js — the coal bed: real charcoal relief, light path-traced up through the gaps, heat that breathes.
import { Shader, THREE, COMMON, defines, texture, packed } from './util.js';

export const EXT = 8.4; // metres covered by the baked maps
const HN = 257;
let H = null,
  S = null; // raw and smoothed heights
export async function loadBed() {
  const raw = new Uint8Array((await packed('bed_h.json')).bin);
  H = new Float32Array(HN * HN);
  for (let i = 0; i < H.length; i++) H[i] = (raw[i] / 255) * 0.6;
  S = Float32Array.from(H);
  const t = new Float32Array(H.length);
  for (let k = 0; k < 3; k++) {
    // three box passes: what a rolling log or a flame's foot feels
    const R = 4;
    for (let y = 0; y < HN; y++)
      for (let x = 0; x < HN; x++) {
        let s = 0,
          n = 0;
        for (let i = -R; i <= R; i++) {
          const q = x + i;
          if (q >= 0 && q < HN) {
            s += S[y * HN + q];
            n++;
          }
        }
        t[y * HN + x] = s / n;
      }
    for (let x = 0; x < HN; x++)
      for (let y = 0; y < HN; y++) {
        let s = 0,
          n = 0;
        for (let i = -R; i <= R; i++) {
          const q = y + i;
          if (q >= 0 && q < HN) {
            s += t[q * HN + x];
            n++;
          }
        }
        S[y * HN + x] = s / n;
      }
  }
}
const pick = (F, x, z) => {
  const u = (x / EXT + 0.5) * (HN - 1),
    v = (z / EXT + 0.5) * (HN - 1);
  if (u < 0 || v < 0 || u >= HN - 1 || v >= HN - 1) return 0.05;
  const i = u | 0,
    j = v | 0,
    a = u - i,
    b = v - j,
    q = j * HN + i;
  return (F[q] * (1 - a) + F[q + 1] * a) * (1 - b) + (F[q + HN] * (1 - a) + F[q + HN + 1] * a) * b;
};
/** Smoothed ground height that every object rests on. */
export const bedY = (x, z) => (S ? pick(S, x, z) : 0.2);
export const coalY = (x, z) => (H ? pick(H, x, z) : 0.2);

export async function makeBed(q, U, aniso) {
  const [a, b] = await Promise.all([
    texture('bed_a.jpg', { repeat: false, aniso }),
    texture('bed_b.jpg', { repeat: false, aniso }),
  ]);
  const n = q.bed,
    P = new Float32Array((n + 1) * (n + 1) * 3),
    idx = [],
    hs = new Float32Array((n + 1) * (n + 1));
  let k = 0;
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * EXT * 0.965,
        z = (j / n - 0.5) * EXT * 0.965,
        y = pick(H, x, z);
      hs[k / 3] = y;
      P[k++] = x;
      P[k++] = y;
      P[k++] = z;
    }
  // Outer coals slope into the ground instead of ending in a cliff one grid cell wide.
  const cell = (EXT * 0.965) / n,
    reach = Math.round(0.2 / cell),
    low = (q, r) => r > 3.3 && hs[q] < 0.057;
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const o = j * (n + 1) + i,
        r = Math.hypot(P[o * 3], P[o * 3 + 2]);
      if (r < 3.12 || r > 4.2) continue;
      if (low(o, r)) {
        P[o * 3 + 1] = -0.04;
        continue;
      }
      let y = hs[o];
      for (let b = -reach; b <= reach; b++)
        for (let a = -reach; a <= reach; a++) {
          const u = i + a,
            v = j + b;
          if (u < 0 || v < 0 || u > n || v > n) continue;
          const q = v * (n + 1) + u;
          if (low(q, Math.hypot(P[q * 3], P[q * 3 + 2]))) y = Math.min(y, 1.45 * cell * Math.hypot(a, b) - 0.04);
        }
      P[o * 3 + 1] = y;
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const o = j * (n + 1) + i,
        x = (i + 0.5) / n - 0.5,
        z = (j + 0.5) / n - 0.5,
        r = Math.hypot(x, z) * EXT * 0.965;
      if (r > 4.02) continue;
      const m = Math.max(hs[o], hs[o + 1], hs[o + n + 1], hs[o + n + 2]);
      if (r > 3.3 && m < 0.055) continue;
      idx.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6);
  const m = new Shader({
    defines: defines(q),
    uniforms: { ...U, tA: { value: a }, tB: { value: b } },
    vertexShader: /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec4 uRing[3];
uniform float uTime;
out vec3 vP;
out vec2 vUv;
void main() {
  vec3 p=position;
  float r=length(p.xz);
  // a pulse lifts the coals it passes under
  for(int i=0;i<3;i++) {
    vec4 k=uRing[i];
    if(k.z<.8) { float d=length(p.xz-k.xy)-k.z*3.4; p.y+=.055*k.w*exp(-d*d*60.)*(1.-k.z/.8)*smoothstep(.04,.2,p.y); }
  }
  vP=p;
  vUv=p.xz/${EXT.toFixed(2)}+.5;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`,
    fragmentShader:
      COMMON +
      /* glsl */ `
in vec3 vP;
in vec2 vUv;
out vec4 o;
uniform sampler2D tA, tB;
uniform vec3 cameraPosition;
void main() {
  vec3 A=texture(tA,vUv).rgb, B=texture(tB,vUv).rgb;
  vec2 nx=A.rg*2.-1.;
  vec3 n=normalize(vec3(nx.x,sqrt(max(.06,1.-dot(nx,nx))),nx.y));
  float ao=A.b, P=B.r, ash=B.g, id=B.b, r=length(vP.xz);
  vec3 v=normalize(cameraPosition-vP);
  // heat field: team heat, slow breathing, the draft around each flame, and passing pulses
  float br=texture(tNoise,vP.xz*.085+vec2(uTime*.010,-uTime*.007)).r,
      qk=texture(tNoise,vP.xz*.30+vec2(-uTime*.030,uTime*.022)+uDrift.xz*.02).g;
  float T=mix(.10,1.05,pow(sat(uHeat),.75))*(.60+.62*br+.20*(qk-.5));
  T*=1.+uGust.y*.35*(qk*1.6-.4);
  float rim=smoothstep(uBedR+.30,uBedR-.42,r+(br-.5)*.8+(id-.5)*.35);
  T*=rim;
  float stoke=0.;
  for(int i=0;i<NF;i++) { vec2 d=uFl[i].xz-vP.xz; stoke+=min(uFl[i].w,4.)*exp(-dot(d,d)*3.4); }
  T+=min(stoke,3.)*.12*(rim*.85+.15);
  float ring=0.;
  for(int i=0;i<3;i++) {
    vec4 k=uRing[i];
    if(k.z<.8) { float d=length(vP.xz-k.xy)-k.z*3.4; ring+=k.w*exp(-d*d*26.)*(1.-k.z/.8); }
  }
  T+=ring*.75*rim;
  T*=1.-uAsh*.42;
  T-=uWet*.10*(1.-rim*.4);
  float g=sat(P*1.05+(id-.5)*.10);
  float e=pow(g,.95)*T;
  e=max(0.,e-.055)*1.06;
  float cracks=smoothstep(.30,.95,B.r)*.0;
  vec3 glow=ember(e*1.10)*(2.35+1.3*ring+min(stoke,3.)*.14);
  // charcoal under a skin of pale ash
  float an=texture(tNoise,vP.xz*.62).g,
      film=sat(ash*(.80+.75*uAsh)+uAsh*.55*sat(n.y*1.3-.25))*smoothstep(.18,.70,an+.30*id+.30*uAsh);
  film*=1.-uWet*.45;
  vec3 alb=mix(vec3(.022,.021,.022)*(.7+.7*id),vec3(.42,.40,.385)*(.66+.55*id),film*.80);
  alb*=mix(1.,.55,uWet);
  float melt=uFrost*smoothstep(uBedR-.2,uBedR+.5,r)*sat(n.y*1.6-.5);
  alb=mix(alb,vec3(.55,.60,.68),melt*.75);
  float so=texture(tNoise,vP.xz*2.6+vP.y*2.3).g, foot=smoothstep(3.25,3.7,r)*smoothstep(.13,.03,vP.y+(so-.5)*.10);
  alb=mix(alb,mix(vec3(.030,.025,.021),vec3(.105,.092,.080),smoothstep(.35,.75,so))*(.6+.7*an),foot*.9);
  n=normalize(mix(n,normalize(vec3((so-.5)*.9,1.,(an-.5)*.9)),foot*.7));
  ao=mix(ao,.62,foot*.7);
  Surf s=Surf(alb,mix(.78,.34,uWet*sat(n.y)),mix(.03,.06,uWet),ao,.12,-1.);
  vec3 c=lit(vP,n,v,s)+glow;
  c+=ember(T*.55)*alb*1.3*(1.-ao)*rim;
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}
