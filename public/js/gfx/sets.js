// sets.js — the big shapes that give every scene its own silhouette: firs, basalt, the sea and its lighthouse, cave walls, vines.
import { THREE, COMMON } from './util.js';
import { hsh, vn, ss, reliefY } from './relief.js';
import { withAO, merge } from './world.js';

const TAU = 6.283185;
/** Collects vertices; `ao` darkens what sits deep inside a plant. */
class Shape {
  constructor() {
    this.P = [];
    this.N = [];
    this.U = [];
    this.A = [];
    this.I = [];
  }
  v(p, n, u, a = 1) {
    const l = Math.hypot(...n) || 1;
    this.P.push(...p);
    this.N.push(n[0] / l, n[1] / l, n[2] / l);
    this.U.push(...u);
    this.A.push(a);
    return this.A.length - 1;
  }
  /** Join two rows of vertex numbers with quads. */
  join(a, b) {
    for (let i = 0; i < a.length - 1; i++) this.I.push(a[i], a[i + 1], b[i], a[i + 1], b[i + 1], b[i]);
  }
  /** A round limb along `at(t)`. */
  tube(at, r, n, seg, uv) {
    let last = null;
    for (let j = 0; j <= seg; j++) {
      const t = j / seg,
        c = at(t),
        e = at(Math.min(1, t + 0.02)),
        b = at(Math.max(0, t - 0.02)),
        f = new THREE.Vector3(e[0] - b[0], e[1] - b[1], e[2] - b[2]).normalize(),
        s = new THREE.Vector3()
          .crossVectors(f, Math.abs(f.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0))
          .normalize(),
        q = new THREE.Vector3().crossVectors(s, f),
        R = r(t),
        row = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * TAU,
          x = Math.cos(a),
          y = Math.sin(a),
          d = [s.x * x + q.x * y, s.y * x + q.y * y, s.z * x + q.z * y];
        row.push(this.v([c[0] + d[0] * R, c[1] + d[1] * R, c[2] + d[2] * R], d, uv(i / n, t)));
      }
      if (last) this.join(row, last);
      last = row;
    }
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.setAttribute('ao', new THREE.Float32BufferAttribute(this.A, 1));
    g.setIndex(this.I);
    return g;
  }
}

/** A young fir, 3.4 m tall. Every bough is a pair of cards that droop under their own weight. */
export function fir(fine) {
  const S = new Shape(),
    H = 3.4,
    T = fine ? 11 : 8,
    B = fine ? 7 : 5,
    bark = (u) => [0.004 + u * 0.016, 0.965];
  S.tube(
    (t) => [0, H * t * 0.97, 0],
    (t) => 0.075 * (1 - t) + 0.01,
    6,
    3,
    bark,
  );
  for (let i = 0; i < T; i++) {
    const f = i / (T - 1),
      y = 0.28 + (H - 0.62) * f ** 0.94,
      R = 1.24 * (1 - f) ** 0.8 + 0.17;
    for (let b = 0; b < B; b++) {
      const a = ((b + i * 0.5 + 0.35 * hsh(i, b, 3)) / B) * TAU,
        len = R * (0.84 + 0.32 * hsh(i, b, 4)),
        o = [Math.cos(a), 0, Math.sin(a)],
        sag = 0.36 + 0.3 * (1 - f) + 0.12 * hsh(i, b, 5);
      for (const roll of fine ? [-0.52, 0.52] : [0.12]) {
        const s = [-o[2] * Math.cos(roll), Math.sin(roll), o[0] * Math.cos(roll)],
          w = len * 0.5;
        let last = null;
        for (let k = 0; k <= 3; k++) {
          const t = k / 3,
            c = [o[0] * len * t, y + len * (0.2 * t - sag * t * t), o[2] * len * t],
            n = [o[0] * 0.5 + s[0] * -roll * 0.5, 0.85, o[2] * 0.5 + s[2] * -roll * 0.5],
            ao = (0.42 + 0.58 * t) * (0.55 + 0.45 * hsh(i, b, 9)) * (0.8 + 0.2 * f),
            row = [-1, 1].map((q) =>
              S.v([c[0] + s[0] * w * q, c[1] + s[1] * w * q, c[2] + s[2] * w * q], n, [0.25 + 0.215 * q, 0.985 - 0.955 * t], ao),
            );
          if (last) S.join(last, row);
          last = row;
        }
      }
    }
  }
  for (const a of [0.3, 1.87]) {
    const s = [Math.cos(a), 0, Math.sin(a)],
      rows = [0, 1].map((t) =>
        [-1, 1].map((q) =>
          S.v([s[0] * 0.23 * q, H - 0.52 + 0.62 * t, s[2] * 0.23 * q], [0, 1, 0.2], [0.25 + 0.215 * q, 0.985 - 0.955 * t], 0.9),
        ),
      );
    S.join(rows[0], rows[1]);
  }
  return S.done();
}

/** A rainforest plant: broad leaves that rise and arch over. */
export function broad(fine) {
  const S = new Shape(),
    L = fine ? 8 : 6;
  for (let i = 0; i < L; i++) {
    const a = i * 2.39996 + 0.4 * hsh(i, 1, 6),
      len = 1.05 + 0.75 * hsh(i, 2, 6),
      o = [Math.cos(a), 0, Math.sin(a)],
      s = [-o[2], 0, o[0]],
      w = len * 0.25,
      lift = 0.75 + 0.5 * hsh(i, 3, 6),
      at = (t) => {
        const q = 0.16 + 0.84 * t;
        return [o[0] * len * 0.86 * q, len * (lift * 1.35 * q - lift * 1.05 * q * q) + 0.05, o[2] * len * 0.86 * q];
      };
    S.tube(
      (t) => {
        const c = at(-0.19 + 0.21 * t);
        return c;
      },
      () => 0.014,
      4,
      2,
      () => [0.75, 0.6],
    );
    let last = null;
    const n = fine ? 7 : 4;
    for (let k = 0; k <= n; k++) {
      const t = k / n,
        c = at(t),
        e = at(Math.min(1, t + 0.05)),
        b = at(Math.max(0, t - 0.05)),
        f = [e[0] - b[0], e[1] - b[1], e[2] - b[2]],
        up = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]],
        ul = Math.hypot(...up) || 1,
        row = [-1, 0, 1].map((q) =>
          S.v(
            [0, 1, 2].map((j) => c[j] + s[j] * w * q + (up[j] / ul) * (q ? 0.1 * len * 0.5 : 0) * (up[1] > 0 ? 1 : -1)),
            [0, 1, 2].map((j) => (up[j] / ul) * (up[1] > 0 ? 1 : -1) - s[j] * q * 0.45),
            [0.75 + 0.178 * q, 0.965 - 0.94 * t],
            0.35 + 0.65 * t,
          ),
        );
      if (last) S.join(last, row);
      last = row;
    }
  }
  return S.done();
}

/** A young maple in its last week of colour. `wood` gives the slim trunk and boughs; otherwise the leaves, whose `ao` holds the shade of colour (thirds) and the light (within a third). */
export function maple(wood, fine) {
  const S = new Shape(),
    H = 3.2,
    N = 13,
    stem = (t) => [0.13 * Math.sin(t * 4.2) * t, H * t - 0.1, 0.11 * Math.cos(t * 3.1) * t],
    bough = (i) => {
      const t0 = 0.26 + (0.7 * i) / (N - 1),
        a = i * 2.39996 + hsh(i, 1, 51),
        len = (1.22 - 0.95 * (t0 - 0.26)) * (0.72 + 0.5 * hsh(i, 2, 51)),
        o = stem(t0);
      return (t) => [o[0] + Math.cos(a) * len * t, o[1] + len * (0.66 * t - 0.22 * t * t), o[2] + Math.sin(a) * len * t];
    };
  if (wood) {
    const uv = (u, t) => [u * 0.25, t * 2.2];
    S.tube(stem, (t) => 0.05 * (1 - 0.82 * t), 7, 7, uv);
    for (let i = 0; i < N; i++) S.tube(bough(i), (t) => 0.017 * (1 - 0.8 * t), 4, 4, uv);
    return S.done();
  }
  const m = fine ? 34 : 17;
  for (let i = 0; i < N; i++) {
    const at = bough(i);
    for (let k = 0; k < m; k++) {
      const j = i * m + k,
        t = 0.22 + 0.86 * hsh(j, 1, 52) ** 0.75,
        p = at(t),
        w = 0.13 + 0.2 * t,
        c = [p[0] + (hsh(j, 2, 52) - 0.5) * 2 * w, p[1] + (hsh(j, 3, 52) - 0.62) * 1.5 * w, p[2] + (hsh(j, 4, 52) - 0.5) * 2 * w],
        d = (fine ? 0.06 : 0.08) + 0.042 * hsh(j, 5, 52),
        n0 = new THREE.Vector3(
          (hsh(j, 6, 52) - 0.5) * 1.5 + c[0] * 0.4,
          0.75,
          (hsh(j, 7, 52) - 0.5) * 1.5 + c[2] * 0.4,
        ).normalize(),
        t0 = new THREE.Vector3(hsh(j, 8, 52) - 0.5, 0.1, hsh(j, 9, 52) - 0.5).cross(n0).normalize(),
        b0 = new THREE.Vector3().crossVectors(n0, t0),
        r = Math.hypot(c[0], c[2]),
        lightIn = Math.min(0.98, 0.25 + 0.75 * Math.min(1, r / 0.75) * (0.55 + (0.45 * c[1]) / H)),
        hue = Math.min(2, Math.floor((hsh(i, 10, 52) * 0.55 + hsh(j, 11, 52) * 0.45) * 3)),
        code = (hue + lightIn) / 3;
      const q = [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([x, z]) =>
        S.v(
          [c[0] + (t0.x * x + b0.x * z) * d, c[1] + (t0.y * x + b0.y * z) * d, c[2] + (t0.z * x + b0.z * z) * d],
          [n0.x, n0.y, n0.z],
          [0.5 + 0.5 * x, 0.5 + 0.5 * z],
          code,
        ),
      );
      S.join([q[0], q[1]], [q[2], q[3]]);
    }
  }
  return S.done();
}

/** A camelthorn that died standing: a short twisted trunk and bare crooked arms. */
export function deadwood(fine) {
  const S = new Shape(),
    grow = (o, d, len, r, depth, seed) => {
      const bend = [hsh(seed, 1, 71) - 0.5, 0, hsh(seed, 2, 71) - 0.5],
        pts = [];
      let p = [...o],
        v = [...d];
      const n = depth ? 5 : 7;
      for (let i = 0; i <= n; i++) {
        pts.push([...p]);
        const k = len / n,
          w = 0.55;
        v = [
          v[0] + (hsh(seed * 9 + i, 3, 71) - 0.5) * w + bend[0] * 0.12,
          v[1] + (hsh(seed * 9 + i, 4, 71) - 0.42) * w * 0.7,
          v[2] + (hsh(seed * 9 + i, 5, 71) - 0.5) * w + bend[2] * 0.12,
        ];
        const l = Math.hypot(...v);
        v = v.map((q) => q / l);
        p = p.map((q, j) => q + v[j] * k);
      }
      const at = (t) => {
          const q = Math.max(0, Math.min(n - 1e-6, t * n)),
            i = Math.floor(q),
            f = q - i;
          return [0, 1, 2].map((j) => pts[i][j] * (1 - f) + pts[i + 1][j] * f);
        },
        end = depth >= 3 ? 0.15 : 0.45;
      S.tube(
        at,
        (t) => r * (1 - (1 - end) * t) * (1 + (depth ? 0 : 0.7 * Math.exp(-t * 9))) * (1 + 0.1 * Math.sin(t * 17 + seed)),
        depth ? (fine ? 5 : 4) : 8,
        depth ? (fine ? 6 : 4) : 9,
        (u, t) => [u * (depth ? 0.3 : 0.8), t * len * 0.8],
      );
      if (depth < 3) {
        const m = depth === 0 ? 4 : 3;
        for (let k = 0; k < m; k++) {
          const t = depth === 0 ? 0.52 + (0.47 * k) / (m - 1) : 0.35 + (0.62 * k) / (m - 1),
            a = seed * 1.7 + k * 2.2,
            e = at(t),
            up = 0.35 + 0.5 * hsh(seed, k, 72);
          grow(
            e,
            [Math.cos(a) * 0.9 + d[0] * 0.3, up, Math.sin(a) * 0.9 + d[2] * 0.3],
            len * (depth === 0 ? 0.62 : 0.55) * (0.75 + 0.5 * hsh(seed, k, 73)),
            r * (depth === 0 ? 0.46 : 0.5),
            depth + 1,
            seed * 4 + k + 1,
          );
        }
      }
    };
  grow([0, 0, 0], [0.1, 1, 0.05], 1.9, 0.17, 0, 1);
  return S.done();
}

/** Lianas slung between unseen branches. The lowest loops hang just inside the frame. */
export function vines(fine) {
  const S = new Shape(),
    n = fine ? 26 : 13;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + 0.7,
      r = 7.4 + 4.4 * hsh(i, 1, 14),
      b = a + (hsh(i, 2, 14) - 0.5) * 0.75,
      q = 7.4 + 4.6 * hsh(i, 3, 14),
      A = [Math.cos(a) * r, 5.4 + 2.0 * hsh(i, 4, 14), Math.sin(a) * r],
      loose = i % 3 === 0,
      low = 2.05 + 1.35 * hsh(i, 6, 14),
      B = loose
        ? [A[0] + (hsh(i, 7, 14) - 0.5) * 0.6, low, A[2] + (hsh(i, 8, 14) - 0.5) * 0.6]
        : [Math.cos(b) * q, 5.2 + 2.0 * hsh(i, 5, 14), Math.sin(b) * q],
      sag = loose ? 0 : (A[1] + B[1]) / 2 - low,
      R = 0.022 + 0.03 * hsh(i, 9, 14),
      wob = hsh(i, 10, 14) * 9;
    S.tube(
      (t) => [
        A[0] + (B[0] - A[0]) * t + Math.sin(t * 7 + wob) * 0.1,
        A[1] + (B[1] - A[1]) * t - sag * 4 * t * (1 - t) + Math.sin(t * 11 + wob) * 0.05,
        A[2] + (B[2] - A[2]) * t + Math.cos(t * 6 + wob) * 0.1,
      ],
      (t) => R * (loose ? 1 - 0.6 * t : 1),
      5,
      fine ? 18 : 11,
      (u, t) => [u * 0.35, t * 5],
    );
  }
  return S.done();
}

/** One six-sided column, top at y = 0. `uv.x` runs across each face so the shader can find its edges. */
export function column() {
  const S = new Shape(),
    R = (1 / Math.sqrt(3)) * 0.985;
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TAU,
      b = ((i + 1.5) / 6) * TAU,
      m = (a + b) / 2,
      n = [Math.cos(m), 0, Math.sin(m)],
      p = [
        [Math.cos(a) * R, Math.sin(a) * R],
        [Math.cos(b) * R, Math.sin(b) * R],
      ],
      rows = [0, -1].map((y) => p.map(([x, z], k) => S.v([x, y, z], n, [k, y])));
    S.join(rows[1], rows[0]);
  }
  const c = S.v([0, 0.012, 0], [0, 1, 0], [0.5, 0]);
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TAU,
      b = ((i + 1.5) / 6) * TAU,
      p = S.v([Math.cos(a) * R, 0, Math.sin(a) * R], [0, 1, 0], [0, 0]),
      q = S.v([Math.cos(b) * R, 0, Math.sin(b) * R], [0, 1, 0], [0, 0]);
    S.I.push(c, q, p);
  }
  return S.done();
}
/** Where the columns stand: stepping stones by the fire, walls behind, and a low gap that leaves the northern sky open. */
export function causeway(space, y0) {
  const list = [],
    n = Math.ceil(13.4 / (space * 0.866));
  for (let v = -n; v <= n; v++)
    for (let u = -n * 2; u <= n * 2; u++) {
      const x = (u + v * 0.5) * space,
        z = v * 0.866 * space,
        r = Math.hypot(x, z);
      if (r < 5.95 || r > 13.4) continue;
      const far = ss(6.8, 11.0, r),
        gate = ss(0.952, 0.992, -z / r),
        cl = vn(x * 0.24 + 7, z * 0.24 + 3, 21),
        hole = vn(x * 0.42 + 2, z * 0.42 + 9, 22),
        k = hsh(u, v, 23);
      if (hole < 0.5 - 0.16 * far) continue;
      const step = Math.floor(k * 3) * 0.13,
        shelf = Math.floor(vn(x * 0.95 + 4, z * 0.95 + 1, 26) * 5) * 0.34;
      let h =
        0.1 +
        0.55 * Math.max(0, hole - 0.5) +
        step * (1 - far) +
        far *
          (0.15 + 10.5 * Math.max(0, cl - 0.36) ** 1.05 + shelf * (0.35 + 1.1 * cl) + step * 1.3) *
          (1 - 0.88 * gate) *
          (1 - 0.45 * ss(0.35, 0.85, -z / r));
      if (gate > 0.5) h = Math.min(h, 0.6);
      list.push({
        x,
        z,
        y: y0(x, z, r) + Math.max(0.07, h),
        sx: space,
        sz: space,
        sy: 7.5,
        rx: (hsh(u, v, 24) - 0.5) * 0.02,
        rz: (hsh(u, v, 25) - 0.5) * 0.02,
      });
    }
  return list;
}
export const BASALT_FS =
  COMMON +
  /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vA;
flat in vec3 vC;
out vec4 o;
uniform vec3 cameraPosition, uTint;
uniform sampler2D tM, tMN;
void main() {
  gRim=.22;
  vec3 v=normalize(cameraPosition-vP), N=normalize(vN);
  float id=h21(floor(vC.xz*41.)), top=step(.7,N.y), fc=h21(floor(N.xz*9.+vC.xz*13.));
  vec3 T=top>.5?vec3(1.,0.,0.):normalize(vec3(-N.z,0.,N.x)), B=top>.5?vec3(0.,0.,1.):vec3(0.,1.,0.);
  float sx=dot(vP,T);
  vec2 q=top>.5?vP.xz*.80+id*3.:vec2(sx*.85+id*7.,vP.y*.50+id*3.);
  vec3 a=texture(tM,q).rgb, t=nrm(texture(tMN,q).rgb);
  a=a*a*3.2+a*.25;
  float streak=texture(tNoise,vec2(sx*.95+id,vP.y*.085)).g, blot=texture(tNoise,vec2(sx,vP.y)*.33+id).r,
      pit=texture(tNoise,vec2(sx,vP.y)*2.7).g;
  float y=(vP.y-vC.y)*(.80+.55*id)+id*9.+.10*sin(sx*7.+id*30.), c=floor(y), f=fract(y)-(.18+.64*h11(c+id*97.)),
      crack=(1.-top)*smoothstep(.040,.004,abs(f))*step(.46,h11(c*3.1+id*41.)),
      below=(1.-top)*smoothstep(.30,.0,f)*step(0.,f)*step(.46,h11(c*3.1+id*41.));
  float wob=(pit-.5)*.10+(blot-.5)*.10, e=(1.-top)*(abs(vUv.x-.5)*2.+wob), gap=smoothstep(.88,1.,e),
      lip=smoothstep(.70,.86,e)*(1.-gap);
  vec3 alb=a*uTint*(.62+.60*id)*(.72+.56*fc)*(.42+1.05*streak)*(.62+.72*blot);
  alb*=(1.-.82*crack)*(1.-.80*gap)*(1.+.75*lip)*(1.-.22*below);
  alb=mix(alb,vec3(.060,.075,.046)*(.45+1.2*blot),top*smoothstep(.30,.62,blot*.6+pit*.45)*.75);
  vec3 n=normalize(N*t.z+(T*t.x+B*t.y)*1.25+T*sign(vUv.x-.5)*lip*.45*(1.-top)+B*crack*sign(f)*.7+T*(pit-.5)*.22);
  float north=sat(dot(n,normalize(vec3(-.12,.55,-.83)))*.62+.38),
      ao=mix(1.,.22,gap)*mix(.28,1.,smoothstep(-.15,1.5,vP.y))*(1.-.40*crack)*mix(.40,1.35,north);
  vec3 k=lit(vP,n,v,Surf(alb,mix(.46,.24,uWet)-.10*pit,.05,ao,.05,-1.));
  float fr=pow(1.-sat(dot(n,v)),4.), R=length(vP.xz);
  k+=(uSky*1.2+uMoonC*.5*north)*fr*.08*ao+(uMoonC*.20+uSky*.12)*lip*(.35+.65*north)*(.5+pit)+uMoonC*top*(.05+.09*blot)
      *(1.+1.2*smoothstep(.42,.50,length(vP.xz-vC.xz)));
  k+=(alb*5.2+fr*.03)*hearth(vP,n,.05)*mix(.3,1.,ao)*(1.-.7*gap);
  o=vec4(clean(fogged(k,vP,cameraPosition)),1.);
}
`;

/** Rocks that stand in the surf: x, z, size. */
export const STACKS = [
  [2.9, -9.4, 1.9],
  [5.6, -12.6, 3.0],
  [-3.9, -10.6, 1.7],
  [-9.5, -9.0, 2.6],
  [10.5, -7.5, 2.2],
];
/** The sea: fine near the shore, coarse far out. `ao` carries how deep the water is, so foam follows the real shoreline. */
export function sea(fine) {
  const nx = fine ? 110 : 64,
    nz = fine ? 84 : 48,
    P = [],
    A = [],
    I = [];
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const a = (i / nx) * 2 - 1,
        t = j / nz,
        x = Math.sign(a) * Math.abs(a) ** 1.7 * 60,
        z = 6.5 - 66 * t ** 1.75;
      P.push(x, 0.06, z);
      let dep = -0.13 - reliefY('coast', x, z);
      if (dep > 0)
        for (const [sx, sz, s] of STACKS) dep = Math.min(dep, 0.02 + Math.max(0, Math.hypot(x - sx, z - sz) - s * 0.4) * 0.55);
      A.push(dep);
    }
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const o = j * (nx + 1) + i;
      if (Math.max(A[o], A[o + 1], A[o + nx + 1], A[o + nx + 2]) > -0.16)
        I.push(o, o + 1, o + nx + 1, o + 1, o + nx + 2, o + nx + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('ao', new THREE.Float32BufferAttribute(A, 1));
  g.setIndex(I);
  return g;
}

/** An old rowing boat, 3.6 m, keel at y = 0. Planks run along `v`. */
export function boat() {
  const S = new Shape(),
    nx = 18,
    na = 10,
    W = (t) => 0.62 * (1 - Math.abs(t) ** 2.4) ** 0.72 * (t < 0 ? 1 : 0.92) + 0.015,
    sheer = (t) => 0.58 + 0.26 * t * t,
    keel = (t) => 0.04 + 0.3 * Math.max(0, Math.abs(t) - 0.55) ** 1.6;
  for (const side of [1, -1]) {
    let last = null;
    for (let i = 0; i <= nx; i++) {
      const t = (i / nx) * 2 - 1,
        row = [];
      for (let j = 0; j <= na; j++) {
        const a = (((j / na) * 2 - 1) * Math.PI) / 2,
          k = side > 0 ? 1 : 0.93,
          step = Math.floor(Math.abs(j - na / 2) / 1.7) * 0.012,
          z = Math.sin(a) * (W(t) * k - step),
          y = keel(t) + (sheer(t) - keel(t)) * (1 - Math.cos(a) ** 0.75) + (side > 0 ? 0 : 0.03);
        row.push(
          S.v(
            [t * 1.8, y, z],
            [t * 0.3 * side, -Math.cos(a) * side, Math.sin(a) * side],
            [(j / na) * 1.4, t * 0.9],
            side > 0 ? 0.9 : 0.3 + 0.6 * Math.abs(Math.sin(a)) ** 2,
          ),
        );
      }
      if (last) side > 0 ? S.join(row, last) : S.join(last, row);
      last = row;
    }
  }
  for (const s of [-1, 1])
    S.tube(
      (t) => {
        const q = t * 1.98 - 0.99;
        return [q * 1.8, sheer(q) + 0.01, s * W(q)];
      },
      () => 0.028,
      5,
      16,
      (u, t) => [u * 0.2, t * 2],
    );
  for (const x of [-0.75, 0.15, 0.95])
    S.tube(
      (t) => [x, 0.42, (t * 2 - 1) * W(x / 1.8) * 0.93],
      () => 0.055,
      4,
      2,
      (u, t) => [u * 0.3, t],
    );
  return S.done();
}

/** A lighthouse on its rock. The lamp sits at y = 3.55 above the base. */
export function lighthouse() {
  const wall = new THREE.LatheGeometry(
      [
        [0.62, -0.6],
        [0.6, 0],
        [0.52, 0.8],
        [0.45, 1.7],
        [0.4, 2.6],
        [0.38, 3.05],
        [0.56, 3.12],
        [0.56, 3.2],
        [0.34, 3.22],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      20,
    ),
    roof = new THREE.LatheGeometry(
      [
        [0.44, 3.86],
        [0.42, 3.92],
        [0.16, 4.16],
        [0.05, 4.22],
        [0.05, 4.36],
        [0, 4.38],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      20,
    ),
    bars = [];
  for (let i = 0; i < 8; i++) {
    const b = new THREE.CylinderGeometry(0.018, 0.018, 0.66, 5),
      a = (i / 8) * TAU;
    b.translate(Math.cos(a) * 0.36, 3.54, Math.sin(a) * 0.36);
    bars.push(b.toNonIndexed());
  }
  return withAO(merge([wall.toNonIndexed(), roof.toNonIndexed(), ...bars]));
}
export const TOWER_FS =
  COMMON +
  /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vA;
flat in vec3 vC;
out vec4 o;
uniform vec3 cameraPosition;
uniform float uLamp;
void main() {
  vec3 v=normalize(cameraPosition-vP), n=normalize(vN);
  if(dot(n,v)<0.) n=-n;
  float y=vP.y-vC.y, band=step(.5,fract(y*.62+.12))*step(y,3.05), k=texture(tNoise,vec2(vUv.x*2.,y*.5)).g;
  vec3 a=mix(vec3(.62,.60,.56),vec3(.36,.050,.035),band)*(.65+.6*k);
  if(y>3.05) a=vec3(.05,.055,.06);
  vec3 c=lit(vP,n,v,Surf(a,.6,.03,1.,.2,-1.))+vec3(1.,.70,.34)*smoothstep(.9,.0,abs(y-3.5))*.30*step(y,3.9)*uLamp;
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`;
/** Two opposite beams, and a glare that swells when one of them sweeps across the lens. */
export function beams() {
  const P = [],
    I = [];
  for (const s of [-1, 1])
    for (const k of [0, 1]) {
      const o = P.length / 3;
      for (let j = 0; j <= 14; j++) for (const e of [-1, 1]) P.push(s * (0.0002 + j / 14), k, e);
      for (let j = 0; j < 14; j++) {
        const a = o + j * 2;
        I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  const o = P.length / 3;
  P.push(9, -1, -1, 9, 1, -1, 9, 1, 1, 9, -1, 1);
  I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  return g;
}
export const BEAM_VS = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 cameraPosition, uHead;
uniform float uTurn;
out vec3 vQ;
out float vK;
void main() {
  vec2 d=vec2(cos(uTurn),sin(uTurn));
  vec3 to=normalize(cameraPosition-uHead);
  if(position.x>5.) {
    float face=abs(dot(d,normalize(to.xz)));
    vK=.10+1.6*pow(face,90.);
    vec3 r=normalize(cross(to,vec3(0.,1.,0.))), u=cross(r,to);
    vec3 p=uHead+(r*position.y+u*position.z)*(1.3+3.4*pow(face,90.));
    vQ=vec3(position.yz,2.);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    return;
  }
  float t=abs(position.x), L=34.;
  vec3 D=vec3(d.x,-.018,d.y)*sign(position.x), c=uHead+D*t*L, w=normalize(cross(D,normalize(cameraPosition-c)));
  vec3 p=c+w*position.z*(.10+t*1.9)*(position.y>.5?1.:.45);
  vQ=vec3(t,position.z,position.y);
  vK=1.;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
export const BEAM_FS = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 vQ;
in float vK;
out vec4 o;
uniform sampler2D tNoise;
uniform float uTime, uTurn, uLamp;
void main() {
  if(vQ.z>1.5) {
    float r=length(vQ.xy);
    float g=exp(-r*r*5.)-.0067;
    if(g<=0.) discard;
    o=clean(vec4(vec3(1.,.80,.50)*g*g*vK*1.5*uLamp,0.));
    return;
  }
  float t=vQ.x, e=1.-vQ.y*vQ.y, n=texture(tNoise,vec2(t*1.4-uTime*.02,vQ.y*.10+uTurn*.12)).g;
  o=clean(vec4(vec3(1.,.84,.58)*e*e*exp(-t*2.6)*smoothstep(0.,.03,t)*smoothstep(1.,.45,t)*(.35+.95*n)*(vQ.z>.5?.16:.24)*uLamp,
      0.));
}
`;

/** The big wheel behind the festival. Bulbs are little cards; struts carry their other end in `uv`. */
export function wheel() {
  const P = [],
    U = [],
    C = [],
    I = [],
    tau = TAU,
    hue = [
      [3.2, 1.3, 0.3],
      [2.6, 0.45, 0.9],
      [0.55, 1.3, 2.6],
      [2.8, 2.0, 0.9],
    ],
    quad = (v) => {
      const o = P.length / 3;
      v.forEach(([p, u, c]) => {
        P.push(...p);
        U.push(...u);
        C.push(...c);
      });
      I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    };
  const strut = (r0, a0, r1, a1, w, c, still) =>
      quad([
        [
          [r0, a0, w],
          [r1, a1],
          [...c, still ? 2 : 1],
        ],
        [
          [r0, a0, -w],
          [r1, a1],
          [...c, still ? 2 : 1],
        ],
        [
          [r1, a1, -w],
          [r0, a0],
          [...c, still ? 2 : 1],
        ],
        [
          [r1, a1, w],
          [r0, a0],
          [...c, still ? 2 : 1],
        ],
      ]),
    bulb = (r, a, size, c, hang) =>
      quad(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([x, y]) => [
          [r, a, size],
          [x, y],
          [...c, hang ? 3 : 0],
        ]),
      );
  const steel = [0.05, 0.036, 0.06];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * tau,
      b = ((i + 1) / 48) * tau;
    strut(1, a, 1, b, 0.008, steel);
    strut(0.9, a, 0.9, b, 0.005, steel);
    if (i % 3 === 0) {
      strut(0.03, a, 1, a, 0.005, steel);
      for (const r of [0.3, 0.52, 0.72])
        bulb(
          r,
          a,
          0.03,
          hue[(i / 3) % 4].map((v) => v * 0.55),
        );
      bulb(
        1.0,
        a,
        0.075,
        [1.0, 0.52, 0.22].map((v) => v * 0.55),
        true,
      );
    }
    bulb(1, a, 0.034, hue[i % 4]);
  }
  strut(0, 0, 1.36, -1.98, 0.014, steel, true);
  strut(0, 0, 1.36, -1.16, 0.014, steel, true);
  bulb(0, 0, 0.1, [2.6, 1.5, 0.8]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 4));
  g.setIndex(I);
  return g;
}
export const WHEEL_VS = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
in vec4 aC;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec4 uHub;
uniform float uTime, uLamp, uDay;
out vec2 vQ;
out vec4 vCol;
vec2 at(float r, float a, float t) { return r*vec2(cos(a+t),sin(a+t)); }
void main() {
  float k=aC.w, t=k>1.5&&k<2.5?0.:uTime*.11;
  vec2 a=at(position.x,position.y,t), o;
  bool steel=k>.5&&k<2.5;
  if(steel) {
    vec2 b=at(uv.x,uv.y,t), d=normalize(b-a);
    o=vec2(-d.y,d.x)*position.z*(1.+.9*uDay);
    vQ=vec2(0.,9.);
  }
  else { o=uv*position.z*(k>2.5?1.:mix(.70,1.,uLamp))+(k>2.5?vec2(0.,-.075):vec2(0.)); vQ=uv; }
  float run=k<.5?.62+.38*sin(position.y*6.-uTime*2.6+position.x*5.):1.;
  vCol=steel?vec4(aC.rgb*(1.-uDay)+vec3(.090,.060,.070)*uDay,.80*uDay)
      :vec4(aC.rgb*run*uLamp+(k>2.5?vec3(.085,.055,.060):vec3(.20,.15,.14))*uDay,(k>2.5?.95:.55)*uDay);
  vec3 p=uHub.xyz+vec3((a+o)*uHub.w,0.);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
export const WHEEL_FS = /* glsl */ `
precision highp float;
in vec2 vQ;
in vec4 vCol;
out vec4 o;
void main() {
  float q=dot(vQ,vQ), g=vQ.y>5.?1.:exp(-q*4.5)-.0111;
  if(g<=0.) discard;
  o=clean(vCol*(vCol.a>.3?clamp(g*2.2,0.,1.):g));
}
`;

/** How far the cave wall stands in direction `a`, at height share `t`. Big bays, then ledges, then rubble. */
export const caveR = (a, t, edge = 1) => {
  const x = Math.cos(a),
    z = Math.sin(a),
    bay = vn(x * 2.6 + 9 + t * 0.8, z * 2.6 + 9 - t, 31) - 0.5,
    ledge = vn(x * 7 + 20, z * 7 + 20 + t * 6, 32) - 0.5,
    rub = vn(x * 19 + 40 + t * 3, z * 19 + 40 - t * 11, 33) - 0.5,
    shelf = Math.sin(t * 19 + bay * 9 + ledge * 5);
  return 13.4 + 3.6 * bay + 1.9 * ledge + 0.6 * rub + 0.24 * shelf + (1 - edge) * 3.2 - 5.2 * Math.max(0, t - 0.25) ** 1.8;
};
export const caveY = (t, edge = 1) => -0.7 + t * 8.6 * (0.35 + 0.65 * edge);
/** Cave walls that lean over the fire, open only toward the light. */
export function cavern(fine) {
  const S = new Shape(),
    na = fine ? 168 : 72,
    nh = fine ? 22 : 9,
    open = 0.62;
  let last = null;
  for (let j = 0; j <= nh; j++) {
    const t = j / nh,
      row = [];
    for (let i = 0; i <= na; i++) {
      const a = -Math.PI / 2 + open + ((TAU - 2 * open) * i) / na,
        edge = Math.min(1, Math.min(i, na - i) / (na * 0.055)),
        y = caveY(t, edge),
        r = caveR(a, t, edge),
        around = (caveR(a - 0.07, t, edge) + caveR(a + 0.07, t, edge) + caveR(a, t - 0.06, edge) + caveR(a, t + 0.06, edge)) / 4,
        cx = Math.cos(a),
        cz = Math.sin(a);
      row.push(
        S.v(
          [cx * r, y, cz * r],
          [-cx, 0.1, -cz],
          [(a * 13.6) / 3.1, y / 3.1],
          Math.max(0.04, Math.min(1, 0.55 + (around - r) * 1.5)) * (0.55 + 0.45 * ss(-0.5, 1.2, y)),
        ),
      );
    }
    if (last) S.join(last, row);
    last = row;
  }
  const g = S.done();
  g.computeVertexNormals();
  const N = g.attributes.normal,
    P = g.attributes.position;
  let s = 0;
  for (let i = 0; i < N.count; i += 7) s += N.getX(i) * -P.getX(i) + N.getZ(i) * -P.getZ(i);
  if (s < 0) {
    const I = g.index.array;
    for (let i = 0; i < I.length; i += 3) {
      const q = I[i + 1];
      I[i + 1] = I[i + 2];
      I[i + 2] = q;
    }
    g.computeVertexNormals();
  }
  return g;
}
/** Dripstone, 1 m long, standing. Turned over it hangs from the roof. */
export function dripstone() {
  const S = new Shape(),
    n = 11,
    m = 9;
  let last = null;
  for (let j = 0; j <= m; j++) {
    const t = j / m,
      row = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU,
        c = Math.cos(a),
        d = Math.sin(a),
        r =
          0.24 *
          ((1 - t) ** 1.25 * 0.92 + 0.055) *
          (1 + 0.2 * Math.sin(t * 21) * (1 - t) + 0.55 * (vn(c * 2 + 5 + t * 2, d * 2 + 5, 41) - 0.5)) *
          (t > 0.99 ? 0.1 : 1);
      row.push(S.v([c * r, t, d * r], [c, 0.35, d], [(i / n) * 0.6, t * 0.42], 0.55 + 0.45 * t));
    }
    if (last) S.join(row, last);
    last = row;
  }
  return S.done();
}
