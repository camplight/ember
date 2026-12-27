// birds.js — who wakes with the sun: a loose flock over the trees, gulls round the lighthouse, geese on their way south.
import { Shader, THREE, HAZE } from './util.js';
const hash = (i, k) => {
    const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return s - Math.floor(s);
  },
  ease = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
const MOST = 13;
/** count, wing span in metres, wing beat in radians a second, seconds to cross, seconds between two flights, distance, circle (0 = crosses the sky) */
const KIND = [
  null,
  { n: 13, span: 0.95, beat: 9.5, cross: 17, every: 31, far: 34, ring: 0 },
  { n: 7, span: 1.55, beat: 4.6, cross: 1e9, every: 1e9, far: 27, ring: 6.5 },
  { n: 11, span: 1.8, beat: 5.4, cross: 23, every: 38, far: 38, ring: 0 },
];
const VS = /* glsl */ `
precision highp float;
in vec3 position;
in vec4 iB;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime, uBeat, uSpan, uRing;
uniform vec3 uAt;
uniform vec2 uGo;
out vec3 vP;
void main() {
  float ph=uTime*uBeat*(.92+.16*iB.w)+iB.w*41., glide=smoothstep(.10,.75,sin(uTime*.42+iB.w*23.)), a=abs(position.x),
      f=mix(sin(ph),.30,glide), g=mix(sin(ph-1.1),-.05,glide);
  vec2 fw=uGo;
  vec3 at=uAt;
  if(uRing>0.) {
    float s=fract(iB.w*5.)<.3?-1.:1., w=s*uTime*(.26+.12*iB.w)+iB.w*6.2832, r=uRing*(.5+.7*fract(iB.w*7.));
    at+=vec3(cos(w)*r,iB.y+sin(uTime*.5+iB.w*9.)*.7,sin(w)*r*.7);
    fw=normalize(vec2(-sin(w),cos(w)*.7))*s;
  }
  else at+=vec3(-uGo.y*iB.x+uGo.x*iB.z,iB.y+sin(uTime*.9+iB.w*17.)*.24,uGo.x*iB.x+uGo.y*iB.z);
  vec2 rt=vec2(-fw.y,fw.x);
  vec3 q=vec3(position.x*(1.-.13*abs(f)),position.y+min(a,.5)*f*.85+max(0.,a-.5)*(f*.35+g)*1.1,position.z)*uSpan*.5*(.85
      +.3*fract(iB.w*3.7));
  vP=at+vec3(rt.x*q.x+fw.x*q.z,q.y,rt.y*q.x+fw.y*q.z);
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}
`;
const FS = /* glsl */ `
precision highp float;
in vec3 vP;
out vec4 o;
uniform vec3 cameraPosition, uMoonD, uFog, uFogS;
uniform float uShade, uK;
${HAZE}void main() { o=vec4(mix(vec3(.020,.017,.022),haze(normalize(vP-cameraPosition)),.24),uK); }
`;

export class Birds {
  constructor(U) {
    const P = [],
      tri = (...p) => P.push(...p.flat()),
      g = (this.geo = new THREE.InstancedBufferGeometry());
    for (const s of [1, -1]) {
      const a = [0, 0, 0.24],
        b = [0.5 * s, 0, 0.3],
        c = [0.5 * s, 0, -0.02],
        d = [0, 0, -0.2],
        e = [s, 0, -0.04];
      tri(a, b, c);
      tri(a, c, d);
      tri(b, e, c);
    }
    tri([0, 0, 0.62], [0, 0.075, 0.05], [0, -0.085, 0.1]);
    tri([0, 0.075, 0.05], [0, 0, -0.58], [0, -0.085, 0.1]);
    tri([0, 0, -0.2], [0.12, 0, -0.6], [-0.12, 0, -0.6]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
    g.setAttribute('iB', this.place);
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.u = {
      uBeat: { value: 8 },
      uSpan: { value: 1 },
      uRing: { value: 0 },
      uAt: { value: new THREE.Vector3() },
      uGo: { value: new THREE.Vector2(1, 0) },
      uK: { value: 0 },
    };
    this.U = U;
    this.kind = 0;
    this.mesh = new THREE.Mesh(g, this.material());
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 9;
  }
  material() {
    return new Shader({
      vertexShader: VS,
      fragmentShader: FS,
      uniforms: { ...this.U, ...this.u },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }
  form(kind) {
    this.kind = kind;
    const k = KIND[kind],
      a = this.place.array;
    if (!k) return;
    for (let i = 0; i < k.n; i++) {
      const side = i % 2 ? 1 : -1,
        row = Math.ceil(i / 2);
      a.set(
        kind === 3
          ? [side * row * 1.55 + (hash(i, 1) - 0.5) * 0.3, row * 0.1, -row * 1.7 + (hash(i, 2) - 0.5) * 0.4, hash(i, 3)]
          : [(hash(i, 1) - 0.5) * 5, (hash(i, 2) - 0.5) * 3.2, (hash(i, 4) - 0.5) * 11, hash(i, 3)],
        i * 4,
      );
    }
    this.place.needsUpdate = true;
    this.geo.instanceCount = k.n;
    this.u.uBeat.value = k.beat;
    this.u.uSpan.value = k.span;
    this.u.uRing.value = k.ring;
  }
  /** `kind` and `k` come from the light of the hour, `az` is the sun's compass angle in degrees. */
  update(t, kind, k, az) {
    if (kind !== this.kind) this.form(kind);
    const q = KIND[kind];
    if (!q || k < 0.01) {
      this.mesh.visible = false;
      return;
    }
    const c = Math.floor(t / q.every),
      u = t - c * q.every,
      way = c % 2 ? -1 : 1,
      a = ((q.ring ? 5 : az + (hash(c, 5) - 0.5) * 14) * Math.PI) / 180,
      up = q.ring ? 6.2 : q.far * Math.tan(((4.6 + 4.2 * hash(c, 6)) * Math.PI) / 180) + 1.6,
      s = q.ring ? 0 : (u - q.cross / 2) * 6.6 * way;
    this.mesh.visible = u < q.cross;
    if (!this.mesh.visible) return;
    this.u.uAt.value.set(Math.sin(a) * q.far + Math.cos(a) * s, up, -Math.cos(a) * q.far + Math.sin(a) * s);
    this.u.uGo.value.set(Math.cos(a) * way, Math.sin(a) * way);
    this.u.uK.value = 0.86 * k * (q.ring ? 1 : ease(0, 1.4, u) * ease(q.cross, q.cross - 1.4, u));
  }
}
