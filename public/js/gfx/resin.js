// resin.js — amber that bled out of a living pine: a milky crust at the wound, runs like candle wax, clear drops at their tips.
import { THREE, COMMON } from './util.js';

const hsh = (x, y, s) => {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
const vn = (x, s) => {
  const i = Math.floor(x),
    a = x - i,
    u = a * a * (3 - 2 * a);
  return hsh(i, 1, s) * (1 - u) + hsh(i + 1, 1, s) * u;
};
const nrm = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** Collects triangles. x = [place along the log, 4, thickness, how freely this point hangs], uv = [flow, id + crust*4]. */
export class Drops {
  constructor() {
    this.P = [];
    this.N = [];
    this.U = [];
    this.X = [];
    this.I = [];
  }
  vert(p, n, u, x) {
    this.P.push(...p);
    this.N.push(...n);
    this.U.push(...u);
    this.X.push(...x);
    return this.P.length / 3 - 1;
  }
  /** A run of resin: `at(t)` gives { p, n, s } — a point, the way out of the bark, and the way across the run. */
  run(at, len, wide, seed, { nu = 8, nv = 20, tip = 1.9, hang = () => 0, s = 0 } = {}) {
    const rd = Math.min(len * 0.45, wide * (0.8 + tip) * 0.98),
      c = 1 - rd / len,
      base = this.P.length / 3;
    const body = (t) =>
        wide *
        Math.max(
          0.01,
          (0.62 + 0.55 * vn(t * len * 21 + seed * 3.1, seed)) * (1 - 0.3 * t) +
            0.55 * Math.exp(-((t / 0.14) ** 2)) +
            tip * Math.exp(-(((t - c) / ((rd / len) * 1.15)) ** 2)),
        ),
      full = body(c),
      size = (t) => (t > c ? full * Math.sqrt(Math.max(0, 1 - ((t - c) / (1 - c)) ** 2)) : body(t));
    const cap = Math.max(4, Math.round(nv * 0.3)),
      T = [];
    for (let j = 0; j < nv - cap; j++) T.push((1 - (1 - j / (nv - cap)) ** 1.5) * c);
    for (let j = 0; j <= cap; j++) T.push(c + (1 - c) * Math.sin((j / cap) * 1.5708));
    for (let j = 0; j <= nv; j++) {
      const t = T[j],
        o = at(t),
        w = size(t) * Math.min(1, 0.12 + (t * len) / (wide * 2.4)),
        dw = (size(Math.min(1, t + 0.012)) - size(Math.max(0, t - 0.012))) / (0.024 * len),
        h = hang(t),
        f = [o.n[1] * o.s[2] - o.n[2] * o.s[1], o.n[2] * o.s[0] - o.n[0] * o.s[2], o.n[0] * o.s[1] - o.n[1] * o.s[0]],
        g = f[1] > 0 ? 1 : -1;
      for (let i = 0; i <= nu; i++) {
        const a = (i / nu) * 6.283185,
          ca = Math.cos(a),
          sa = Math.sin(a),
          k = 0.74 + 0.26 * h,
          lift = (w * 0.34 + 0.003) * (1 - h),
          n = nrm([0, 1, 2].map((q) => o.s[q] * ca + (o.n[q] * sa) / k + f[q] * g * Math.max(-2.5, Math.min(2.5, dw)) * 0.9));
        this.vert(
          [0, 1, 2].map((q) => o.p[q] + o.s[q] * ca * w + o.n[q] * (sa * w * k + lift)),
          n,
          [t * len * 6, seed % 1],
          [s || o.p[0], 4, Math.min(1, w / 0.06), h * t + 0.001],
        );
      }
    }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const q = base + j * (nu + 1) + i,
          w = nu + 1;
        this.I.push(q, q + 1, q + w, q + 1, q + w + 1, q + w);
      }
  }
  /** A bead or a lump of dried crust sitting on the bark. */
  bead(p, n, r, { crust = 0, flat = 0.8, nu = 8, nv = 4, seed = 0, s = 0 } = {}) {
    n = nrm(n);
    const t = Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0],
      B = nrm([n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]),
      T = [B[1] * n[2] - B[2] * n[1], B[2] * n[0] - B[0] * n[2], B[0] * n[1] - B[1] * n[0]],
      base = this.P.length / 3;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const a = (i / nu) * 6.283185,
          e = (j / nv) * 1.5708,
          l = 1 + (0.1 + 0.3 * crust) * (hsh(i % nu, j, seed) - 0.5) * (j < nv ? 1 : 0),
          c = Math.cos(e) * r * l,
          h = Math.sin(e) * r * flat * l - r * 0.16;
        this.vert(
          [0, 1, 2].map((q) => p[q] + (T[q] * Math.cos(a) + B[q] * Math.sin(a)) * c + n[q] * h),
          nrm([0, 1, 2].map((q) => (T[q] * Math.cos(a) + B[q] * Math.sin(a)) * Math.cos(e) * flat + n[q] * Math.sin(e))),
          [a, ((seed * 0.37) % 1) + crust * 4],
          [s || p[0], 4, Math.min(1, r / 0.05) * (0.35 + 0.65 * Math.sin(e)), 0],
        );
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const q = base + j * (nu + 1) + i,
          w = nu + 1;
        this.I.push(q, q + w, q + 1, q + 1, q + w, q + w + 1);
      }
  }
  /** Triangles must face outward whichever way the surface was walked. */
  finish() {
    const { P, N, I } = this;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3,
        b = I[i + 1] * 3,
        c = I[i + 2] * 3,
        ux = P[b] - P[a],
        uy = P[b + 1] - P[a + 1],
        uz = P[b + 2] - P[a + 2],
        vx = P[c] - P[a],
        vy = P[c + 1] - P[a + 1],
        vz = P[c + 2] - P[a + 2];
      if (
        (uy * vz - uz * vy) * (N[a] + N[b]) +
          (uz * vx - ux * vz) * (N[a + 1] + N[b + 1]) +
          (ux * vy - uy * vx) * (N[a + 2] + N[b + 2]) <
        0
      ) {
        const t = I[i + 1];
        I[i + 1] = I[i + 2];
        I[i + 2] = t;
      }
    }
    return this;
  }
}

/** Resin on a log that lies on its side. It has already begun to run again: down the flanks, then off them in strings. */
export function onLog(rich, { radius, line, end, side, seed, fine }) {
  const D = new Drops(),
    r = (i, k) => hsh(i * 17 + k, seed + (side > 0 ? 500 : 0), 71 + k),
    nu = fine ? 9 : 6,
    nv = fine ? 24 : 13;
  const skin = (s, a, lift = 0) => {
      const [cy, cz] = line(s),
        q = radius(s, a) + lift;
      return [s, cy + Math.cos(a) * q, cz + Math.sin(a) * q];
    },
    OFF = 1.72;
  const wound = (i, s0, face, runs) => {
    const a0 = face * (0.3 + 0.5 * r(i, 1)),
      n0 = [0, Math.cos(a0), Math.sin(a0)];
    const wideW = 0.045 * runs + 0.02,
      lumps = Math.round(runs * (fine ? 3.4 : 2.2));
    for (let k = 0; k < lumps; k++) {
      const u = ((k + 0.5) / lumps) * 2 - 1,
        s = s0 + u * wideW + (r(i * 11 + k, 2) - 0.5) * 0.02,
        a = a0 + face * ((r(i * 11 + k, 3) - 0.45) * 0.17);
      if (Math.abs(s) < 0.05 || Math.abs(s) > 1.22) continue;
      D.bead(skin(s, a, -0.003), [0, Math.cos(a), Math.sin(a)], (0.017 + 0.021 * r(i * 11 + k, 4)) * (1 - 0.35 * u * u), {
        crust: r(i * 11 + k, 5) < 0.66 ? 1 : 0,
        flat: 0.74,
        nu: fine ? 9 : 6,
        nv: fine ? 4 : 3,
        seed: i * 31 + k,
      });
    }
    for (let k = 0; k < runs; k++) {
      const s1 = s0 + (((k + 0.5) / runs) * 2 - 1) * wideW * 0.86 + (r(i * 9 + k, 7) - 0.5) * 0.03;
      if (Math.abs(s1) < 0.06 || Math.abs(s1) > 1.2) continue;
      const st = a0 + face * 0.1 * (r(i * 9 + k, 8) - 0.3),
        big = r(i * 9 + k, 9),
        len = 0.07 + 0.4 * big ** 1.4,
        wide = 0.0095 + 0.0095 * r(i * 9 + k, 10),
        sway = (r(i * 9 + k, 11) - 0.5) * 0.1;
      const R = 0.25,
        off = Math.max(0.02, (OFF - Math.abs(st)) * R);
      D.run(
        (t) => {
          const d = t * len,
            s = s1 + sway * Math.sin(t * 2.6 + k) * t,
            a = face * (Math.abs(st) + Math.min(d, off) / R),
            p = skin(s, a),
            fall = Math.max(0, d - off),
            n = [0, Math.cos(a), Math.sin(a)];
          p[1] -= fall;
          const k2 = Math.min(1, fall / 0.03);
          return { p, n: nrm([0, n[1] * (1 - k2), n[2] * (1 - k2) + face * k2]), s: [1, 0, 0] };
        },
        len,
        wide,
        i * 41 + k * 7 + 3 + r(i, k),
        { nu, nv, tip: 1.55 + 0.9 * r(i * 9 + k, 12), hang: (t) => Math.max(0, Math.min(1, (t * len - off + 0.02) / 0.04)) },
      );
    }
  };
  if (rich) {
    const n = fine ? 5 : 4;
    for (let i = 0; i < n; i++)
      wound(i, side * (0.17 + ((i + 0.15 + 0.7 * r(i, 20)) / n) * 0.98), i % 2 ? 1 : -1, 3 + Math.floor(r(i, 21) * 3.4));
  }
  // loose beads along the bark, and drops that weep from the cut end just under the bark
  for (let i = 0; i < (rich ? 14 : 5); i++) {
    const s = side * (0.14 + 1.02 * r(i, 30)),
      a = i * 2.39996 + r(i, 31);
    D.bead(skin(s, a, -0.002), [0, Math.cos(a), Math.sin(a)], 0.006 + 0.012 * r(i, 32) ** 2, { nu: 7, nv: 3, seed: i });
  }
  for (let i = 0; i < (rich ? 11 : 4); i++) {
    const a = (i / (rich ? 11 : 4) + 0.05 * r(i, 40)) * 6.283185,
      q = 0.7 + 0.16 * r(i, 41),
      s = end(a, q) + side * 0.002,
      [cy, cz] = line(s),
      R = radius(s, a) * q,
      p = [s, cy + Math.cos(a) * R, cz + Math.sin(a) * R];
    if (rich && r(i, 42) < 0.62) {
      const len = 0.05 + 0.13 * r(i, 43),
        low = Math.cos(a) * R + len * 0 > -0.12 ? len : len * 0.4;
      D.run(
        (t) => ({ p: [p[0], p[1] - t * low, p[2]], n: [side, 0, 0], s: [0, 0, 1] }),
        low,
        0.006 + 0.006 * r(i, 44),
        i * 13 + 5.3,
        { nu, nv: Math.round(nv * 0.6), tip: 1.8, s },
      );
    } else D.bead(p, [side, 0, 0], 0.007 + 0.011 * r(i, 45) ** 2, { nu: 7, nv: 3, seed: 40 + i });
  }
  return D.finish();
}

/** The same on a standing trunk (radius 0.42–0.62 m, 13 m tall): long runs below broken twigs. */
export function onTrunk(at, fine) {
  const D = new Drops(),
    r = (i, k) => hsh(i * 23 + k, 9, 171 + k);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const y0 = 1.0 + 4.6 * ((i * 0.618034) % 1),
      a0 = i * 2.39996 + r(i, 1);
    for (let k = 0; k < (fine ? 15 : 7); k++) {
      const y = y0 + (r(i * 19 + k, 2) - 0.42) * 0.2,
        a = a0 + (r(i * 19 + k, 3) - 0.5) * 0.46,
        o = at(y, a);
      D.bead(o.p, o.n, 0.02 + 0.042 * r(i * 19 + k, 4) ** 1.6, {
        crust: r(i * 19 + k, 5) < 0.74 ? 1 : 0,
        flat: 0.62,
        nu: fine ? 9 : 6,
        nv: fine ? 4 : 3,
        seed: i * 19 + k,
      });
    }
    for (let k = 0; k < 3 + Math.floor(r(i, 6) * 3); k++) {
      const a = a0 + (k - 1.8) * 0.085,
        len = 0.35 + 1.15 * r(i * 9 + k, 7) ** 1.3;
      D.run(
        (t) => {
          const o = at(y0 - t * len, a + 0.05 * Math.sin(t * 3 + k));
          return { p: o.p, n: o.n, s: nrm([-Math.sin(a), 0, Math.cos(a)]) };
        },
        len,
        0.013 + 0.014 * r(i * 9 + k, 8),
        i * 17 + k * 3 + 0.4,
        { nu: fine ? 7 : 5, nv: fine ? 14 : 8, tip: 1.7 },
      );
    }
  }
  return D.finish();
}

/** Amber is lit through: light goes in, turns to honey on the way, and leaves from the far side. */
export const AMBER = /* glsl */ `
vec3 amber(vec3 p, vec3 n, vec3 v, float th, float crust, float hot, float grain, float skip) {
  float nv=sat(dot(n,v)), fr=.045+.955*pow(1.-nv,5.), deep=th*mix(.35,1.,nv);
  vec3 T=exp(-vec3(.30,1.55,6.2)*(.18+1.15*deep)), r=reflect(-v,n);
  vec3 c=lit(p,normalize(n+vec3(0.,.15,0.)),v,Surf(vec3(.36,.20,.10),.95,.0,1.,.35,skip))*T*1.15+T
      *(mix(uGnd,uSky,.5)*.16+uMoonC*(1.+uFlash*8.)*.40*pow(sat(.35-.8*dot(n,uMoonD)),2.)+uEmber*uHeat
      *(.10+.95*pow(sat(.32-n.y*.85),1.5))*smoothstep(6.,3.2,length(p.xz)));
  c+=(mix(uGnd,uSky,sat(r.y*.5+.5))*.9+uEmber*uHeat*.60*smoothstep(.15,-.7,r.y)*smoothstep(7.,3.2,length(p.xz)))*fr+uMoonC
      *pow(sat(dot(n,normalize(uMoonD+v))),180.)*4.;
  for(int i=0;i<NF;i++) {
    float w=uFl[i].w;
    if(w<=0.) continue;
    vec3 L=uFl[i].xyz-p;
    float d2=max(dot(L,L),1e-4), d=sqrt(d2);
    L/=d;
    float at=min(w/(d2+.16),9.);
    if(i<1) at*=mix(.30,1.,fireShadow(p+n*.012,L,d,skip));
    float nh=sat(dot(n,normalize(L+v))), far=sat(.30-.95*dot(n,L)), thru=pow(sat(dot(-v,L)*.5+.5),6.);
    c+=uFlC[i]*at*(T*(1.25*far*far*far+.95*thru*(.4+.6*nv))+pow(nh,260.)*5.+pow(nh,30.)*.07);
  }
  if(crust>0.) {
    vec3 k=mix(vec3(.62,.40,.17),vec3(.86,.66,.38),grain);
    c=mix(c,lit(p,n,v,Surf(k,.62,.04,1.,.45,skip)),crust*(1.-hot)*.72);
  }
  return c;
}
`;
