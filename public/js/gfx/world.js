// world.js — what surrounds the fire. Ten sets, each with its own light, ground, planting and weather.
import { HAZE, Shader, THREE, COMMON, defines, texture, drop, plain } from './util.js';
import { dayLight, sunDir } from './day.js';
import { bedY } from './bed.js';
import { AMBER, onTrunk } from './resin.js';
import {
  fir,
  broad,
  maple,
  deadwood,
  vines,
  column,
  causeway,
  BASALT_FS,
  sea,
  lighthouse,
  TOWER_FS,
  beams,
  BEAM_VS,
  BEAM_FS,
  STACKS,
  boat,
  wheel,
  WHEEL_VS,
  WHEEL_FS,
  cavern,
  caveR,
  caveY,
  dripstone,
} from './sets.js';
import { Birds } from './birds.js';
import * as L from '../sim/land.js';
import { hsh, vn, ss, reliefY, DISC, WHEEL, LAMP } from './relief.js';

const V3 = (a) => new THREE.Vector3(...a);

// Everything art-directed lives here. Colours are linear light.
export const LOOK = {
  pine: {
    air: [0.028, 1.0, 1.15],
    sky: 1.15,
    exp: 1.02,
    fog: [0.01, 0.03, 0.034],
    fogD: 0.0302,
    amb: [0.052, 0.108, 0.123],
    gnd: [0.018, 0.028, 0.021],
    moonD: [-0.42, 0.62, -0.66],
    moon: [0.25, 0.48, 0.53],
    mist: 0.12,
    lift: [-0.004, 0.004, 0.008],
    gain: [1.03, 1, 0.97],
    sat: 1.06,
    tint: [0.62, 0.6, 0.4],
    tile: 3.6,
    rock: ['rockA', 15, [0.55, 0.6, 0.52], 1],
    grass: [1, 0.74, [0.34, 0.27, 0.095], [0.13, 0.2, 0.055]],
    fern: 9,
    firs: [11, [1.35, 1.35, 1.15], 0],
    props: ['stump', 'fallen'],
    dapple: 0.8,
    disc: DISC.pine,
    hero: {
      firs: [
        [-3.3, -9.2, 1.0],
        [3.5, -11.6, 1.25],
        [-5.8, -13, 1.3],
      ],
      trees: [
        [2.5, -14, 0.9],
        [-2.0, -16, 1.0],
      ],
      fern: [
        [-1.9, -5.6, 1.0],
        [2.3, -5.9, 1.15],
      ],
      rocks: [[1.0, -6.7, 1.1]],
    },
    flies: 0.8,
    trees: [9, [0.3, 0.27, 0.25]],
  },
  snow: {
    air: [0.036, 0.35, 1.0],
    sky: 1.25,
    exp: 0.98,
    fog: [0.03, 0.055, 0.105],
    fogD: 0.0333,
    amb: [0.105, 0.166, 0.289],
    gnd: [0.052, 0.079, 0.131],
    moonD: [0.35, 0.66, -0.62],
    moon: [0.27, 0.41, 0.66],
    mist: 0.14,
    lift: [-0.006, 0, 0.014],
    gain: [1.02, 1, 1],
    sat: 1.0,
    tint: [0.8, 0.88, 1.0],
    tile: 4.2,
    rock: ['rockA', 11, [0.5, 0.53, 0.6], 2],
    grass: [0.12, 0.62, [0.3, 0.25, 0.16], [0.4, 0.38, 0.32]],
    firs: [15, [0.62, 0.8, 0.74], 2],
    props: ['fallen'],
    dapple: 0.4,
    hero: {
      firs: [
        [-3.4, -9.4, 1.1],
        [3.3, -10.8, 1.25],
        [-1.5, -14.5, 1.2],
      ],
    },
    snowfall: 0.55,
    trees: [7, [0.22, 0.21, 0.24]],
  },
  stone: {
    air: [0.02, 0.55, 1.1],
    sky: 1.45,
    exp: 1.12,
    fog: [0.012, 0.022, 0.03],
    fogD: 0.019,
    amb: [0.085, 0.15, 0.165],
    gnd: [0.021, 0.019, 0.032],
    moonD: [-0.2, 0.8, -0.55],
    moon: [0.11, 0.36, 0.26],
    mist: 0.05,
    lift: [0, 0.001, 0.01],
    gain: [1.04, 1, 0.98],
    sat: 1.06,
    tint: [0.95, 0.95, 1.05],
    tile: 4.6,
    rock: ['rockB', 9, [0.26, 0.26, 0.3], 0],
    columns: 1,
    aurora: 1,
  },
  dunes: {
    air: [0.029, 0.35, 0.7],
    sky: 1.02,
    exp: 1.02,
    fog: [0.088, 0.034, 0.04],
    fogD: 0.0197,
    amb: [0.112, 0.066, 0.118],
    gnd: [0.066, 0.028, 0.03],
    moonD: [-0.46, 0.3, -0.84],
    moon: [0.68, 0.275, 0.155],
    mist: 0.12,
    lift: [0.006, -0.002, 0.004],
    gain: [1.02, 0.99, 0.98],
    sat: 1.05,
    tint: [1.0, 0.66, 0.5],
    tile: 5.0,
    rock: ['rockC', 8, [0.85, 0.52, 0.4], 3],
    grass: [0.07, 0.8, [0.42, 0.27, 0.12], [0.36, 0.22, 0.1]],
    dead: [0.36, 0.27, 0.23],
    disc: DISC.dunes,
    hero: {
      dead: [
        [-2.6, -8.4, 1.05],
        [4.6, -12.5, 1.25],
        [8.6, 3.4, 1.2],
        [-8.8, 5.2, 1.1],
        [6.2, 9.6, 1.3],
      ],
    },
  },
  coast: {
    air: [0.026, 0.45, 1.1],
    sky: 1.8,
    exp: 1.06,
    fog: [0.022, 0.036, 0.044],
    fogD: 0.027,
    amb: [0.074, 0.108, 0.126],
    gnd: [0.021, 0.028, 0.032],
    moonD: [-0.1, 0.36, -0.93],
    moon: [0.192, 0.264, 0.288],
    mist: 0.17,
    lift: [-0.004, 0.002, 0.006],
    gain: [1.02, 1, 0.99],
    sat: 0.95,
    tint: [0.55, 0.58, 0.6],
    tile: 3.4,
    rock: ['rockD', 16, [0.24, 0.26, 0.28], 0],
    wet: 0.85,
    water: 1,
    props: ['fallen'],
    grass: [0.1, 0.85, [0.24, 0.26, 0.14], [0.2, 0.24, 0.14]],
    bolts: 1,
    beacon: LAMP,
    boats: [
      [-4.4, 7.6, 0.45, 0.42, 1.25],
      [7.6, 4.6, 2.2, -0.35, 1.1],
    ],
    disc: DISC.coast,
    hero: { rocks: STACKS },
  },
  cave: {
    air: [0.044, 1.0, 0.45],
    sky: 0.58,
    exp: 1.08,
    fog: [0.01, 0.018, 0.034],
    fogD: 0.0302,
    amb: [0.038, 0.077, 0.123],
    gnd: [0.035, 0.025, 0.063],
    moonD: [0.0, 0.55, -0.83],
    moon: [0.08, 0.192, 0.272],
    mist: 0.11,
    lift: [0, 0.001, 0.012],
    gain: [1.03, 1, 1],
    sat: 1.08,
    tint: [0.34, 0.36, 0.44],
    tile: 3.2,
    rock: ['rockB', 10, [0.3, 0.31, 0.38], 0],
    crystals: 8,
    cavern: 1,
    wet: 0.55,
    hero: {
      crystals: [
        [-2.5, -6.6, 0.95],
        [3.0, -7.8, 1.35],
      ],
      stal: [
        [1.5, -9.2, 1.5],
        [-1.6, -10.6, 2.0],
      ],
    },
  },
  autumn: {
    air: [0.031, 1.0, 1.0],
    sky: 1.05,
    exp: 0.98,
    fog: [0.06, 0.026, 0.022],
    fogD: 0.0278,
    amb: [0.116, 0.067, 0.077],
    gnd: [0.052, 0.025, 0.014],
    moonD: [0.03, 0.22, -0.97],
    moon: [0.55, 0.22, 0.085],
    mist: 0.13,
    lift: [0.006, -0.001, 0.004],
    gain: [1.02, 0.99, 0.97],
    sat: 1.08,
    tint: [0.95, 0.72, 0.56],
    tile: 2.9,
    rock: ['rockA', 9, [0.5, 0.42, 0.36], 1],
    grass: [0.6, 0.62, [0.4, 0.24, 0.07], [0.3, 0.23, 0.07]],
    fern: 4,
    props: ['stump', 'fallen'],
    leaves: 260,
    leaffall: 1,
    maples: 14,
    dapple: 0.45,
    disc: DISC.autumn,
    hero: {
      maples: [
        [-3.2, -9.0, 1.05],
        [3.7, -11, 1.25],
        [-2.0, -14, 1.3],
      ],
      fern: [[2.2, -5.8, 0.9]],
    },
    trees: [9, [0.26, 0.2, 0.17]],
  },
  jungle: {
    air: [0.02, 1.0, 0.9],
    sky: 1.05,
    exp: 1.05,
    fog: [0.012, 0.036, 0.026],
    fogD: 0.027,
    amb: [0.056, 0.12, 0.09],
    gnd: [0.018, 0.04, 0.022],
    moonD: [-0.34, 0.72, -0.6],
    moon: [0.3, 0.64, 0.43],
    mist: 0.16,
    lift: [-0.004, 0.003, 0.003],
    gain: [1.02, 1, 0.96],
    sat: 1.1,
    tint: [0.52, 0.62, 0.44],
    tile: 2.8,
    rock: ['rockA', 10, [0.34, 0.44, 0.3], 1],
    grass: [0.7, 0.8, [0.07, 0.17, 0.045], [0.12, 0.26, 0.06]],
    fern: 26,
    wet: 0.7,
    shrooms: 14,
    broad: 15,
    vines: 1,
    props: ['fallen'],
    dapple: 0.8,
    hero: {
      broad: [
        [-2.7, -6.0, 1.0],
        [2.9, -6.9, 1.15],
        [0.9, -9.4, 1.0],
      ],
      fallen: [
        [-0.4, -7.6, 0.2, 1.1],
        [6.4, -3.6, -0.75, 1.15],
      ],
      shrooms: [
        [-1.3, -6.6, 0.44],
        [1.4, -6.1, 0.34],
      ],
      trees: [
        [-3.4, -12.5, 1.1],
        [3.9, -13.5, 1.0],
      ],
    },
    flies: 0.5,
    trees: [8, [0.18, 0.22, 0.16]],
  },
  peak: {
    air: [0.029, 0.25, 0.9],
    sky: 1.3,
    exp: 1.02,
    fog: [0.026, 0.042, 0.08],
    fogD: 0.0206,
    amb: [0.088, 0.133, 0.228],
    gnd: [0.035, 0.045, 0.07],
    moonD: [-0.57, 0.42, 0.71],
    moon: [0.272, 0.368, 0.528],
    mist: 0.08,
    lift: [-0.003, 0, 0.012],
    gain: [1.03, 1, 0.99],
    sat: 1.0,
    tint: [0.46, 0.48, 0.54],
    tile: 3.8,
    rock: ['rockD', 20, [0.42, 0.44, 0.5], 2],
    snowfall: 0.16,
    flags: 1,
    cairns: 1,
    hero: { cairns: [[2.2, -6.9]], rocks: [[-2.5, -7.4, 1.6]] },
  },
  camp: {
    air: [0.039, 0.15, 1.0],
    sky: 1.25,
    exp: 1.0,
    fog: [0.04, 0.02, 0.046],
    fogD: 0.0302,
    amb: [0.088, 0.063, 0.116],
    gnd: [0.035, 0.028, 0.025],
    moonD: [0.2, 0.7, -0.6],
    moon: [0.128, 0.096, 0.2],
    mist: 0.14,
    lift: [0.003, -0.001, 0.01],
    gain: [1.02, 1, 0.98],
    sat: 1.08,
    tint: [0.62, 0.6, 0.42],
    tile: 3.2,
    rock: ['rockA', 6, [0.5, 0.46, 0.42], 0],
    grass: [0.6, 0.4, [0.2, 0.23, 0.07], [0.14, 0.2, 0.06]],
    tents: 8,
    bulbs: 1,
    wheel: WHEEL,
    seats: 1,
    props: ['boot', 'lantern'],
    hero: {
      lantern: [
        [-2.0, -5.5, 0.6, 0.9],
        [5.55, -2.75, 0.5, 0.9],
      ],
    },
  },
};

let ID = 'pine';
const NIGHT = { light: 0, alt: -3.5, arc: -0.25, up: false, part: 'night' };
/** Ground height anywhere, including the bed. */
export function groundY(x, z) {
  const r = Math.hypot(x, z),
    b = bedY(x, z),
    far = outerY(x, z, r);
  return r < 3.5 ? b : r > 4.05 ? far : b + (far - b) * ss(3.5, 4.05, r);
}
const outerY = (x, z, r) => reliefY(ID, x, z, r);

/** Small coloured lights that belong to a set: crystals, mushrooms, tent doors. Summed per vertex. */
const NG = 26,
  GLOWS = /* glsl */ `
uniform vec4 uGl[${NG}];
uniform vec3 uGc[${NG}];
vec3 glows(vec3 p, vec3 n) {
  vec3 c=vec3(0.);
  for(int i=0;i<${NG};i++) {
    if(uGl[i].w<=0.) break;
    vec3 d=uGl[i].xyz-p;
    float q=dot(d,d);
    c+=uGc[i]*uGl[i].w*max(0.,dot(n,d)*inversesqrt(q+1e-4)+.22)/(q+.30+.35*uGl[i].w);
  }
  return c;
}
`;
const LAND = 34,
  STEEP = 2.4; // metres covered by the land map, and the steepest slope it can hold
/** The backdrop in any direction: the night picture, and the morning one laid over it. */
const PANO = /* glsl */ `
uniform sampler2D tPano, tDawn;
uniform float uPanoK, uDay;
uniform vec3 uDayTint;
float gOpen=1.;
vec3 pano(vec3 d) {
  float az=atan(d.x,-d.z)/6.28318+.5, el=degrees(asin(clamp(d.y,-1.,1.)));
  vec2 p=vec2(az,clamp((58.-el)/72.,.006,.994));
  vec3 c=pow(texture(tPano,p).rgb,vec3(2.))*uPanoK;
  if(uDay>0.) {
    vec3 m=pow(texture(tDawn,p).rgb,vec3(2.));
    gOpen=dot(m,vec3(.2126,.7152,.0722));
    c=mix(c,m*uDayTint,uDay);
  }
  return c;
}
`;
const GROUND_VS = /* glsl */ `
precision highp float;
in vec3 position, normal;
uniform mat4 viewMatrix, projectionMatrix;
${GLOWS} out vec3 vP, vN, vG;
void main() {
  vP=position;
  vN=normal;
  vG=glows(position,normalize(normal));
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}
`;
const GROUND_FS =
  COMMON +
  PANO +
  /* glsl */ `
in vec3 vP, vN, vG;
out vec4 o;
uniform vec3 cameraPosition, uTint;
uniform sampler2D tG, tGN, tBurnt, tLand;
uniform float uTile, uK, uSetWet, uMelt;
uniform vec4 uSlab;
// rings that raindrops leave in standing water
vec2 ripples(vec2 p) {
  vec2 s=vec2(0.);
  for(int k=0;k<2;k++) {
    vec2 q=p*(2.6+1.3*float(k))+float(k)*.37, c=floor(q);
    float h=h21(c+float(k)*31.), a=uTime*(.95+.3*h)+h*9., t=fract(a), g=floor(a);
    vec2 d=fract(q)-.5-(vec2(h21(c+g*1.7),h21(c-g*2.3))-.5)*.42;
    float r=length(d), w=r-t*.40;
    s+=d/max(r,.01)*sin(w*52.)*exp(-sq(w*15.))*sq(1.-t)*step(h,uRain*1.1);
  }
  return s;
}
float gCon=1.;
float lane(vec2 p, float w) { return max(smoothstep(w+.10,w-.10,abs(p.x)),smoothstep(w+.10,w-.10,abs(p.y))); }
void main() {
  vec2 p=vP.xz;
  float r=length(p);
  vec3 v=normalize(cameraPosition-vP);
  vec3 nz=texture(tNoise,p*.23).rgb, nf=texture(tNoise,p*1.1).rgb;
  vec2 q=p/uTile+(nz.rg-.5)*.10, q2=mat2(.8,.6,-.6,.8)*p/(uTile*1.73)+.37;
  float bl=smoothstep(.35,.65,nz.g);
  vec3 a=mix(texture(tG,q).rgb,texture(tG,q2).rgb,bl);
  vec3 t=mix(texture(tGN,q).rgb,texture(tGN,q2).rgb,bl);
  vec3 n0=normalize(vN), nt=nrm(t);
  {
    vec2 lu=p/${LAND.toFixed(1)}+.5;
    vec4 lm=texture(tLand,lu);
    vec2 g=(lm.rg*2.-1.)*${STEEP.toFixed(1)};
    float in_=smoothstep(16.8,14.,r);
    gSun=mix(1.,lm.b,in_*smoothstep(3.3,4.1,r)*(1.-uShade));
    gCon=mix(1.,lm.a,in_);
    n0=normalize(mix(vec3(-g.x,1.,-g.y),n0,smoothstep(14.,16.5,r)));
  }
  float rough=.93, f0=.025, ao=1.;
  vec3 em=vec3(0.);
  a*=uTint;
  float wet=max(uSetWet*(.55+.45*nz.r),uWet*.8), flat_=0.;
  if(uK<.5||uK==6.) {
    float L=lane(p,.53)*smoothstep(3.3,3.8,r)*smoothstep(7.5,5.2,r);
    vec3 moss=vec3(.075,.150,.028)*(.6+1.1*nf.g)*(uK<.5?1.:.85);
    a=mix(a*mix(vec3(1.),vec3(1.25,1.05,.62),smoothstep(6.5,4.,r)),moss,L*.88);
    nt=normalize(mix(nt,vec3((nf.rg-.5)*1.1,1.),L*.7));
    wet=max(wet,L*.35);
  }
  if(uK==1.) {
    float sr=sin(dot(p,vec2(.80,.60))*17.+nz.r*7.+nf.g*2.4);
    nt.xy+=vec2(.80,-.60)*cos(dot(p,vec2(.80,.60))*17.+nz.r*7.+nf.g*2.4)*.20*smoothstep(4.6,6.,r)*smoothstep(15.,8.,r)
        *smoothstep(.35,.7,nz.b+.2*nf.r);
    a*=.95+.05*sr;
    float w=smoothstep(.15,.95,uMelt)*smoothstep(5.4,3.6,r);
    a=mix(a,a*vec3(.40,.46,.56),w*smoothstep(.35,.6,nf.g+w*.3));
    wet=max(wet,w);
    em+=vec3(.7,.85,1.)*pow(h21(floor(p*110.)),90.)*.9*sat(dot(n0,v));
    nt.xy*=1.3;
  }
  float gold=0.;
  if(uK==2.) {
    vec2 ap=abs(p);
    float ax=min(ap.x,ap.y), al=max(ap.x,ap.y), in_=smoothstep(2.0,2.5,al)*smoothstep(4.75,4.45,al);
    float ch=smoothstep(.24,.17,ax)*in_;
    float ln=smoothstep(.030,.012,abs(ax-.235))*in_;
    nt.xy+=vec2(0.);
    nt=normalize(mix(nt,vec3((p.x*p.y>0.?1.:-1.)*sign(p.x)*.0,0.,1.),ch*.7));
    a=mix(a,vec3(.018,.017,.020),ch*.8);
    ao*=1.-ch*.45*smoothstep(.0,.2,ax);
    for(int i=0;i<4;i++) {
      vec2 s=i==0?vec2(4.12,0.):i==1?vec2(0.,4.12):i==2?vec2(-4.12,0.):vec2(0.,-4.12);
      float d=length(p-s);
      float pl=smoothstep(.47,.44,d), rg=smoothstep(.035,.0,abs(d-.40))+smoothstep(.02,.0,abs(d-.30))*.6
          +smoothstep(.02,.0,abs(abs(atan(p.y-s.y,p.x-s.x)*4./3.14159-floor(atan(p.y-s.y,p.x-s.x)*4./3.14159+.5)))*d*.8)
          *smoothstep(.3,.28,d)*smoothstep(.10,.12,d)*.8;
      gold=max(gold,pl*.85);
      ao*=1.-smoothstep(.62,.45,d)*(1.-pl)*.6;
      float on=float(int(uSlab.x+.5)==i)*uSlab.y;
      em+=vec3(1.,.50,.10)*pl*on*(1.1+1.6*rg)*(.85+.15*sin(uTime*6.));
      em+=vec3(1.,.42,.08)*rg*pl*.10*(1.-on);
    }
    gold=max(gold,ln);
    em+=vec3(1.,.48,.10)*ln*(.16+.10*sin(uTime*1.3+al*3.));
  }
  if(uK==3.) {
    float rp=sin((p.x*1.0+p.y*.30)*15.+nz.r*9.+nf.r*1.5);
    nt.xy+=vec2(rp*.36,-rp*.108)*smoothstep(3.8,4.8,r)*smoothstep(26.,7.,r)*smoothstep(.72,.93,n0.y);
    a*=.88+.13*rp*smoothstep(.72,.93,n0.y);
    a*=mix(.80,1.,smoothstep(.70,.95,n0.y));
    em+=vec3(1.,.55,.34)*pow(h21(floor(p*210.)),220.)*.5*smoothstep(1.5,4.,length(cameraPosition-vP));
  }
  if(uK==4.||uK==5.||uK==7.) { flat_=smoothstep(.52,.72,nz.g*.7+nf.r*.4)*uSetWet; }
  if(uK==8.) {
    float s=smoothstep(.42,.60,nz.r*.6+nf.g*.35+n0.y*.12)*smoothstep(3.9,4.8,r);
    a=mix(a,vec3(.60,.68,.80),s);
    nt.xy*=1.-s*.6;
    em+=vec3(.7,.85,1.)*pow(h21(floor(p*110.)),90.)*.7*s;
  }
  // scorched ring where the bed ends
  float bn=smoothstep(4.55,3.70,r+(nz.r-.5)*.9+(nf.g-.5)*.35);
  em+=a*vG;
  vec3 bt=texture(tBurnt,p*.42).rgb;
  a=mix(a,mix(bt*.20,vec3(.13,.125,.12),smoothstep(.55,.8,nf.g)*.6),bn*(uK==2.?.55:.92)*(1.-gold));
  em+=ember(sat(1.05-(r-uBedR)*2.6)*smoothstep(.52,.86,nf.g)*uHeat*.62)*1.1*step(r,uBedR+.6);
  wet*=1.-bn*.7;
  a*=1.-wet*.42;
  rough=mix(rough,.36,wet*.8);
  rough=mix(rough,.05,flat_*wet);
  f0=mix(f0,.04,wet);
  if(gold>0.) {
    a=mix(a,vec3(.42,.235,.050),gold);
    rough=mix(rough,.30,gold);
    f0=mix(f0,.55,gold);
  }
  vec3 T=normalize(vec3(1.,0.,0.)-n0*n0.x), B=cross(n0,T);
  vec3 n=normalize(n0*nt.z+T*nt.x*1.15-B*nt.y*1.15*(-1.));
  n=normalize(mix(n,n0,flat_*wet*.96));
  if(uRain>.02&&flat_*wet>.03&&length(cameraPosition-vP)<11.) {
    vec2 k=ripples(p)*.55*flat_*wet;
    n=normalize(n+vec3(k.x,0.,k.y));
  }
  ao*=uK==1.||uK==8.?mix(1.,gCon,.50):gCon;
  Surf s=Surf(a,rough,f0,ao,uK==1.||uK==8.?.30:.10,-1.);
  vec3 c=lit(vP,n,v,s)+em+a*hearth(vP,n,.02)*gCon*smoothstep(3.6,5.2,r);
  float fr=f0+(1.-f0)*pow(1.-sat(dot(n,v)),5.);
  if(wet>.05) {
    vec3 rd=reflect(-v,n);
    c+=pano(vec3(rd.x,abs(rd.y),rd.z))*fr*wet*mix(.35,1.,flat_)*1.2;
    c+=uEmber*uHeat*fr*wet*flat_*1.4*smoothstep(8.,3.5,r);
  }
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`;

const SKY_FS = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 vD;
out vec4 o;
uniform sampler2D tNoise;
uniform float uAur, uTime, uFlash, uBolt, uHeat;
uniform vec4 uStar, uDisc, uSun, uGlow;
uniform vec2 uVeil;
uniform float uShade;
uniform vec3 uMoonD, uFogS, uFog, uEmber, uDiscC, uSunC, uGlowC;
${PANO}${HAZE}float lum(vec3 c) { return dot(c,vec3(.2126,.7152,.0722)); }
void main() {
  vec3 d=normalize(vD);
  float az=atan(d.x,-d.z)/6.28318+.5, el=degrees(asin(clamp(d.y,-1.,1.)));
  vec3 c=pano(d);
  c*=mix(1.,.45,smoothstep(50.,86.,el));
  if(uAur>0.) {
    float x=(az-.5)*6.2831, a=0.;
    vec3 g=vec3(0.);
    for(int i=0;i<3;i++) {
      float f=float(i);
      float w=3.4+f*4.+5.*(texture(tNoise,vec2(x*.09+f*.31+uTime*.0035,uTime*.0025+f*.2)).r-.5)*2.4+3.2
          *sin(x*(1.1+f*.5)+uTime*.05+f*2.);
      float h=el-w;
      float ray=.35+.95*texture(tNoise,vec2(x*.85+f*.5+uTime*.010,.1+f*.3+h*.0012)).g*texture(tNoise,
          vec2(x*2.6-uTime*.014,.6+f*.2)).g*2.;
      float b=smoothstep(-2.6,3.2,h+1.6*ray)*exp(-max(h,0.)*(.085+.02*f))*ray*smoothstep(2.6,.5,abs(x+.2*f));
      g+=b*mix(vec3(.05,.75,.36),vec3(.42,.12,.62),smoothstep(3.,24.,h))*(.85-.2*f);
    }
    c+=g*uAur*.44*smoothstep(.2,5.5,el);
  }
  if(uDisc.w>0.) {
    vec2 q=vec2((fract(az-uDisc.x+.5)-.5)*360.*cos(radians(el)),el-uDisc.y);
    float r=length(q)/uDisc.w, veil=mix(1.,smoothstep(.02,.30,dot(c,vec3(.33))*3.),uDisc.z), m=texture(tNoise,q*.055+.31).r*.7
        +texture(tNoise,q*.17).g*.3;
    c+=uDiscC*(smoothstep(1.03,.95,r)*(.62+.62*m)*(1.-.30*r*r)+.16*exp(-max(0.,r-1.)*.75)+.050*exp(-max(0.,r-1.)*.16))*veil;
  }
  // first glow along the horizon, then the sun itself, hidden by whatever is dark in the picture
  float open=smoothstep(uVeil.x,uVeil.y,gOpen);
  if(uGlow.w>0.) {
    float dz=(fract(az-uGlow.x+.5)-.5)*360.;
    c+=uGlowC*uGlow.w*exp(-sq(dz/48.))*exp(-max(el,0.)/uGlow.y)*mix(.08,1.,open)*smoothstep(-6.,.8,el);
  }
  if(uSun.w>0.) {
    vec2 q=vec2((fract(az-uSun.x+.5)-.5)*360.*cos(radians(el)),el-uSun.y);
    float r=length(q)/uSun.z,
        bar=smoothstep(.52,.74,texture(tNoise,vec2(q.x*.013+.21,el*.17+.4)).r*.6+texture(tNoise,vec2(q.x*.031,el*.41)).g*.4);
    vec3 body=uSunC*(1.+.55*q.y/uSun.z)*(1.-.30*r*r)*(1.-.62*bar*smoothstep(9.,2.,uSun.y));
    c+=uSun.w*(body*smoothstep(1.03,.95,r)*open*smoothstep(-.4,.05,el)+uSunC
        *(.075*exp(-max(0.,r-1.)*.60)+.010*exp(-max(0.,r-1.)*.17))*mix(.30,1.,open));
  }
  if(uStar.w>0.&&uStar.w<1.) {
    vec2 q=vec2((fract(az-uStar.x+.5)-.5)*360.*cos(radians(el)),el-uStar.y), k=vec2(cos(uStar.z),-abs(sin(uStar.z)));
    float hd=uStar.w*26., a=dot(q,k), b=abs(q.x*k.y-q.y*k.x), tl=(hd-a)/9.;
    c+=vec3(.80,.90,1.)*step(0.,tl)*sq(1.-min(tl,1.))*smoothstep(.16,.0,b)*sin(uStar.w*3.1416)*1.1;
  }
  if(uFlash>0.) {
    float dz=abs(fract(az-uBolt+.5)-.5);
    c+=(vec3(.55,.66,.80)*exp(-dz*dz*60.)*smoothstep(-4.,18.,el)+c*3.)*uFlash;
  }
  c=mix(haze(d)+uEmber*.02*uHeat,c,smoothstep(-13.,-1.,el));
  o=vec4(clean(c),1.);
}
`;

// `duck`: scenery that would stand between the camera and your flame sinks into the ground
const MESH_VS = (inst, duck) => /* glsl */ `
precision highp float;
in vec3 position, normal;
in vec2 uv;
in float ao;
${inst ? 'in mat4 instanceMatrix;' : ''}
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
${duck ? 'uniform vec3 cameraPosition, uMe;' : ''}
${GLOWS} out vec3 vP, vN, vG;
out vec2 vUv;
out float vA;
flat out vec3 vC;
void main() {
  mat4 M=${inst ? 'modelMatrix*instanceMatrix' : 'modelMatrix'};
  vec4 w=M*vec4(position,1.);
  vC=M[3].xyz;
  ${duck ? `vec2 q=vC.xz-cameraPosition.xz, f=uMe.xz-cameraPosition.xz; float L=length(f); if(L>1.){ f/=L; float t=dot(q,f), s=abs(q.x*f.y-q.y*f.x), wd=.62+.30*max(t,0.); w.y-=9.*(1.-max(smoothstep(wd,wd+.7,s),max(smoothstep(L-1.2,L-.4,t),smoothstep(-1.,-2.,t)))); }` : ''}
  vP=w.xyz;
  vN=mat3(M)*normal;
  vG=glows(vP,normalize(vN));
  vUv=uv;
  vA=ao;
  gl_Position=projectionMatrix*viewMatrix*w;
}
`;
const MESH_FS =
  COMMON +
  /* glsl */ `
in vec3 vP, vN, vG;
in vec2 vUv;
in float vA;
out vec4 o;
uniform vec3 cameraPosition, uTint, uEm;
uniform sampler2D tM, tMN;
uniform float uCover, uRough, uF0, uCut, uBump, uSkipC, uWarm;
void main() {
  vec4 a=texture(tM,vUv);
  if(uCut>0.&&a.a<uCut) discard;
  if(uCut>0.) gRim=.35;
  vec3 v=normalize(cameraPosition-vP), N=normalize(vN);
  if(!gl_FrontFacing&&uCut>0.) N=-N;
  vec3 n=N;
  float rough=uRough, f0=uF0;
  vec3 alb=a.rgb*uTint;
  if(uBump>0.) {
    vec3 q1=dFdx(vP),q2=dFdy(vP);
    vec2 s1=dFdx(vUv),s2=dFdy(vUv);
    vec3 T=q1*s2.y-q2*s1.y, B=q2*s1.x-q1*s2.x;
    float m=inversesqrt(max(dot(T,T),dot(B,B))+1e-12);
    vec3 t=nrm(texture(tMN,vUv).rgb);
    n=normalize(T*m*t.x*uBump-B*m*t.y*uBump+N*t.z);
  }
  float k=texture(tNoise,vP.xz*.55).g;
  if(uCover>.5) {
    float up=n.y*.7+N.y*.35+(k-.5)*.7;
    up=uCover>1.5&&uCover<2.5&&uCut<=0.?smoothstep(.02,.42,up):smoothstep(.35,.75,up);
    vec3 cv=uCover<1.5?vec3(.055,.105,.022)*(.6+k):uCover<2.5?vec3(.68,.76,.88):vec3(.42,.17,.08);
    if(uCut>0.) up*=smoothstep(.34,.60,texture(tNoise,vUv*vec2(2.3,1.7)+vP.xz*.21).g*.62+k*.22+a.a*.16)*.94;
    alb=mix(alb,cv,up*(uCover<1.5?.75:.95));
    rough=mix(rough,uCover<2.5&&uCover>1.5?.6:.95,up);
  }
  float w=uWet*step(uCut,0.);
  alb*=1.-w*.4;
  rough=mix(rough,.28,w*.8);
  f0=mix(f0,.05,w);
  Surf s=Surf(alb,rough,f0,mix(.35,1.,vA),uCut>0.?.55:.10,uSkipC);
  vec3 c=lit(vP,n,v,s)+uEm*a.rgb+alb*(vG+hearth(vP,n,uCut>0.?.75:.12)*uWarm)*mix(.35,1.,vA);
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`;

const FLAG_VS = /* glsl */ `
precision highp float;
in vec3 position, normal;
in vec2 uv;
in float ao;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform float uTime;
uniform vec3 uGust;
out vec3 vP, vN, vG;
out vec2 vUv;
out float vA;
void main() {
  vG=vec3(0.);
  vec3 p=position;
  float k=1.-ao, f=uTime*(2.1+uGust.y*5.)+p.x*1.9, a=.05+.16*uGust.y;
  float w=sin(f)*a+sin(f*1.73+p.x*3.)*a*.5;
  p.z+=k*(w+.10)+k*uGust.z*.30;
  p.y+=k*abs(w)*.35+k*uGust.y*.16+(1.-k)*.0;
  p.x+=k*uGust.x*.30+k*sin(f*.6)*.03;
  vec4 q=modelMatrix*vec4(p,1.);
  vP=q.xyz;
  vN=normalize(normal+vec3(cos(f)*a*3.*k,.0,.0));
  vUv=uv;
  vA=1.;
  gl_Position=projectionMatrix*viewMatrix*q;
}
`;

// resin on the standing pines
const SAP_FS =
  COMMON +
  AMBER +
  /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vA;
out vec4 o;
uniform vec3 cameraPosition;
void main() {
  vec3 v=normalize(cameraPosition-vP), n=normalize(vN);
  float crust=step(3.5,vUv.y), g=texture(tNoise,vec2(vUv.x*.35+fract(vUv.y),vP.y*.8)).g, g2=texture(tNoise,vP.xy*1.7).r;
  n=normalize(n+(vec3(g,g2,g)-.5)*(.12+.30*crust));
  vec3 c=amber(vP,n,v,vA,crust,0.,g,-1.);
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`;
// leaves on their way down: they rock, tumble and ride every gust
const FALL_VS = /* glsl */ `
precision highp float;
in vec3 position, normal;
in vec2 uv;
in float ao;
in vec4 iS;
uniform mat4 viewMatrix, projectionMatrix;
uniform vec3 cameraPosition, uDrift, uGust;
uniform float uTime;
out vec3 vP, vN;
out vec2 vUv;
out float vA;
void main() {
  float t=uTime, k=iS.w, f=t*(1.1+k)+k*50.;
  vec3 B=vec3(15.,6.2,15.);
  vec3 b=iS.xyz*B+vec3(t*.16+uDrift.x*3.1,-t*(.42+.40*k),t*.09+uDrift.z*3.1);
  b=mod(b,B)-B*vec3(.5,0.,.5);
  b.y-=.35;
  b.x+=sin(f)*.45;
  b.z+=cos(f*.8+k*9.)*.35;
  b.y+=abs(sin(f))*.12;
  float a=sin(f)*1.05+uGust.y*sin(f*3.1)*.8, c=f*.55+k*20., s=(.135+.070*fract(k*17.))*step(1.1,length(b-cameraPosition));
  mat3 X=mat3(1.,0.,0.,0.,cos(a),sin(a),0.,-sin(a),cos(a)), Y=mat3(cos(c),0.,-sin(c),0.,1.,0.,sin(c),0.,cos(c)), M=Y*X;
  vP=b+M*(position*s);
  vN=M*normal;
  vUv=uv;
  vA=(floor(fract(k*29.)*2.999)+.95)/3.;
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}
`;
const FALL_FS =
  COMMON +
  /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vA;
out vec4 o;
uniform vec3 cameraPosition;
uniform sampler2D tM;
void main() {
  vec4 a=texture(tM,vUv);
  if(a.a<.5) discard;
  vec3 v=normalize(cameraPosition-vP), n=normalize(vN);
  if(!gl_FrontFacing) n=-n;
  float g=dot(a.rgb,vec3(.5,.35,.15)), hue=floor(vA*2.999), sh=.25+.75*fract(vA*2.999);
  vec3 alb=mix(a.rgb*vec3(.95,1.15,.9),g*(hue<.5?vec3(1.9,1.15,.20):hue<1.5?vec3(1.8,.66,.13):vec3(1.25,.42,.17)),.82)*1.5*sh;
  gRim=.3;
  vec3 c=lit(vP,n,v,Surf(alb,.55,.04,1.,.45,-1.))+alb*hearth(vP,n,.8)+alb*uMoonC*(.35+1.6*pow(sat(dot(-v,uMoonD)*.5+.5),4.));
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`; // the low sun shines through them

const GRASS_VS = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 position;
in vec4 iG, iH;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime, uBedR, uFogD, uHeat, uFlash, uPix;
uniform vec3 uGust, uDrift, uMoonD, uMoonC, uSky, uGnd, uFog, uFogS, uEmber, uA, uB, cameraPosition;
uniform vec4 uFl[NF], uRing[3];
uniform sampler2D tNoise, tLand, tSun;
uniform float uShade;
${HAZE}${GLOWS} out vec3 vC;
void main() {
  float h=position.y, H=iH.x;
  vec3 b=iG.xyz;
  float a=iG.w;
  vec2 dir=vec2(cos(a),sin(a));
  float w=textureLod(tNoise,b.xz*.05-uDrift.xz*.11+uTime*.012,0.).r-.35;
  vec2 bend=dir*iH.y*h*h+(uGust.xz*1.35*(.45+w)+vec2(.10,.06)*(w-.1))*h*h*H*1.5;
  for(int i=0;i<3;i++) {
    vec4 k=uRing[i];
    if(k.z<.8) {
      vec2 e=b.xz-k.xy;
      float l=length(e);
      bend+=e/max(l,.05)*k.w*exp(-sq((l-k.z*3.4)*3.))*(1.-k.z/.8)*.5*h;
    }
  }
  for(int i=0;i<NF;i++) {
    if(uFl[i].w<=0.) continue;
    vec2 e=b.xz-uFl[i].xz;
    float l=length(e);
    bend+=e/max(l,.05)*exp(-l*l*6.)*.22*h;
  }
  vec3 p=b+vec3(bend.x,h*H*(1.-.35*min(1.,dot(bend,bend)/(H*H+.01))),bend.y);
  vec3 to=normalize(cameraPosition-p);
  vec3 sd=normalize(vec3(-dir.y,0.,dir.x)+cross(to,vec3(0.,1.,0.))*.8);
  float thin=iH.z*(1.-h*.86), px=length(cameraPosition-p)*uPix, cov=min(1.,thin/max(px*.85,1e-5));
  p+=sd*position.x*max(thin,px*.62);
  vec3 alb=mix(uA,uB,iH.w)*(.42+.75*h);
  vec3 n=normalize(vec3(bend.x*.5,1.,bend.y*.5)+to*.45);
  vec2 lu=b.xz/${LAND.toFixed(1)}+.5;
  float sun=mix(textureLod(tLand,lu,0.).b,textureLod(tSun,lu,0.).r,uShade);
  vec3 c=alb*(mix(uGnd,uSky,.8)*(.35+.65*h)+uMoonC*sun*(1.+uFlash*8.)
      *(.25+.55*max(0.,dot(n,uMoonD))+.45*pow(max(0.,dot(-to,uMoonD)),3.)*h));
  float r=length(p.xz), d0=max(0.,r-uBedR);
  c+=alb*uEmber*.75/(1.+d0*d0*.34+d0*.75)*(.35+.65*h);
  for(int i=0;i<NF;i++) {
    if(uFl[i].w<=0.) continue;
    vec3 l=uFl[i].xyz-p;
    float d2=dot(l,l);
    l/=sqrt(d2);
    c+=alb*vec3(1.,.52,.18)*uFl[i].w/(d2+.16)*(.45+.4*max(0.,dot(n,l))+.55*pow(max(0.,dot(-to,l)),2.)*h)*(.3+.7*h);
  }
  c+=alb*glows(p,vec3(0.,1.,0.))*(.4+.6*h);
  float D=length(p-cameraPosition), f=1.-exp(-pow(D*uFogD,1.55));
  vC=mix(c,haze(-to)*(1.+uFlash*2.5)+uEmber*.045*uHeat*exp(-d0*.28),max(f,(1.-cov)*.72));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;

const GRASS_FS = 'precision highp float; in vec3 vC; out vec4 o; void main(){ o=vec4(clean(vC),1.); }';
const GLASS_FS =
  COMMON +
  PANO +
  /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vA;
out vec4 o;
uniform vec3 cameraPosition, uTint, uEm;
uniform float uCover, uRough, uF0, uCut, uBump, uSkipC, uLamp;
void main() {
  vec3 v=normalize(cameraPosition-vP), n=normalize(vN);
  float fr=.05+.95*pow(1.-sat(dot(n,v)),4.);
  vec3 rf=refract(-v,n,.72), rl=reflect(-v,n);
  float vein=texture(tNoise,vUv*vec2(1.5,.6)+vA).g, core=pow(sat(dot(n,v)),1.5);
  float fc=.38+.85*abs(dot(n,normalize(vec3(.55,.25,.8))));
  vec3 c=uTint*(uEm*uLamp*(.35+1.1*core*vein+.6*vA))*fc*fc;
  c+=pano(rl)*fr*1.6;
  float fz=smoothstep(.35,.8,texture(tNoise,vUv*1.7+vA*.3).r*.7+.3*vein);
  Surf s=Surf(uTint*mix(.10,.34,fz),mix(.10,.45,fz),.09,1.,.6,uSkipC);
  c+=lit(vP,n,v,s)*.9;
  for(int i=0;i<NF;i++) {
    if(uFl[i].w<=0.) continue;
    vec3 l=uFl[i].xyz-vP;
    float d2=dot(l,l);
    l/=sqrt(d2);
    c+=uFlC[i]*uTint*uFl[i].w/(d2+.3)*(pow(sat(dot(rf,l)),5.)*2.6+pow(sat(dot(-v,l)*.5+.5),3.)*.16);
  }
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`;

// quartz: light pools at the root, veils hang inside, every edge is bevelled and the fire shows through
const CRYSTAL_FS =
  COMMON +
  PANO +
  /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vA;
out vec4 o;
uniform vec3 cameraPosition, uTint, uEm;
uniform float uSkipC, uLamp;
void main() {
  vec3 v=normalize(cameraPosition-vP), n=normalize(vN);
  float nv=sat(dot(n,v)), fr=.05+.95*pow(1.-nv,5.);
  vec3 rf=refract(-v,n,.66), rl=reflect(-v,n), q=vP+rf*(.16+.22*nv);
  float h=sat(vA);
  float veil=texture(tNoise,vec2(q.x*.9+q.z*.7,q.y*.42)).g, frost=texture(tNoise,vec2(q.z*2.1-q.x*1.3,q.y*1.5+.3)).g,
      streak=texture(tNoise,vec2(vUv.x*4.,vP.y*.10)).g, body=smoothstep(.30,.80,veil*.62+frost*.38), face=.45
      +.85*sq(dot(n,normalize(vec3(.55,.25,.8)))*.5+.5);
  vec3 c=uEm*uLamp*(mix(1.55,.22,smoothstep(0.,.95,h))*(.22+1.25*body)*face+.10*streak)+uTint*uTint*.03;
  c+=pano(rf)*mix(vec3(1.),uTint,.75)*.9+pano(rl)*fr*1.7;
  float e=abs(fract(vUv.x*6.)-.5)*2., w=fwidth(vUv.x*6.)*2.5+.05, edge=smoothstep(1.-w,1.,e);
  c+=(uEm*uLamp*1.1+uSky*.6+uMoonC*.7)*edge*(.30+.55*h);
  c+=lit(vP,n,v,Surf(uTint*mix(.05,.22,frost*(1.-h)),mix(.08,.30,frost),.09,1.,.5,uSkipC))*.9;
  for(int i=0;i<NF;i++) {
    if(uFl[i].w<=0.) continue;
    vec3 l=uFl[i].xyz-vP;
    float d2=dot(l,l);
    l/=sqrt(d2);
    c+=uFlC[i]*uFl[i].w/(d2+.3)*(mix(vec3(1.),uTint,.6)*pow(sat(dot(rf,l)),7.)*3.4+uTint*pow(sat(dot(-v,l)*.5+.5),3.)*.14);
  }
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`;

const WATER_VS = /* glsl */ `
precision highp float;
in vec3 position;
in float ao;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime;
out vec3 vP;
out float vF, vD;
void main() {
  vec3 p=position;
  float t=uTime, deep=smoothstep(.0,1.6,ao), w=sin(p.z*.72-t*1.15+sin(p.x*.23)*1.4), sw=max(0.,sin(t*.8))*.055
      +.012*sin(t*1.9+p.x*.6);
  float y=-.20+sw+deep*(.24*w+.12*sin(p.x*.61+p.z*.4+t*.9)+.05*sin(p.x*1.7-p.z*1.1+t*1.6));
  p.y+=y;
  vF=w*deep;
  vD=ao+y+.20;
  vP=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
const WATER_FS =
  COMMON +
  PANO +
  /* glsl */ `
in vec3 vP;
in float vF, vD;
out vec4 o;
uniform vec3 cameraPosition;
void main() {
  vec3 v=normalize(cameraPosition-vP);
  vec2 p=vP.xz;
  vec2 a=texture(tNoise,p*.22+vec2(uTime*.018,uTime*.035)).rg-.5, b=texture(tNoise,p*.61+vec2(-uTime*.03,uTime*.055)).rg-.5;
  vec2 e=texture(tNoise,p*1.9+vec2(uTime*.05,-uTime*.04)).rg-.5;
  float far=smoothstep(5.,40.,length(vP-cameraPosition));
  vec3 n=normalize(vec3((a.x+b.x*.7)*mix(.32,.16,far)+e.x*.24,1.,(a.y+b.y*.7)*mix(.52,.34,far)+e.y*.26+vF*.14));
  float fr=.03+.97*pow(1.-sat(dot(n,v)),5.), d=max(vD,0.);
  vec3 rl=reflect(-v,n);
  rl.y=abs(rl.y)+.02;
  vec3 c=mix(vec3(.030,.026,.022),vec3(.004,.012,.014),smoothstep(.0,.45,d))+uSky*vec3(.03,.070,.085)+pano(rl)*fr*mix(1.05,.62,
      uDay);
  for(int i=0;i<NF;i++) {
    if(uFl[i].w<=0.) continue;
    vec3 l=normalize(uFl[i].xyz-vP);
    c+=uFlC[i]*uFl[i].w*pow(sat(dot(rl,l)),90.)*1.6;
  }
  { float m=sat(dot(rl,uMoonD)); c+=uMoonC*(pow(m,260.)*4.2+pow(m,28.)*.16)*(1.+uFlash*3.); }
  // foam: whitecaps far out, breakers that march in, lace along the real edge of the beach
  float n1=texture(tNoise,p*.9+uTime*.04).g, n2=texture(tNoise,p*2.6-uTime*.06).g,
      cap=smoothstep(.62,.95,vF*.5+.5+b.x*.9)*.50*smoothstep(1.0,2.2,d);
  float s=d*5.2+uTime*.42+n1*1.5+p.x*.05,
      br=pow(1.-abs(fract(s)*2.-1.),7.)*smoothstep(1.35,.25,d)*smoothstep(.30,.62,n1*.6+n2*.5),
      lace=smoothstep(.20,.015,d+(n1-.5)*.13)*smoothstep(.28,.66,n2+.30*smoothstep(.10,.0,d)),
      veil=smoothstep(.45,.80,n1*.7+n2*.45)*smoothstep(.9,.15,d)*.16;
  float fm=sat(cap+br*.85+lace*.95+veil);
  vec3 fc=vec3(.42,.47,.50)*(uSky*mix(1.9,1.15,uShade)+uMoonC*mix(1.5,.30,uShade)*(1.+uFlash*7.))+vec3(.42,.47,.5)*bedLight(vP,
      vec3(0.,.3,.95));
  for(int i=0;i<NF;i++) { vec3 l=uFl[i].xyz-vP; fc+=uFlC[i]*max(uFl[i].w,0.)*.35/(dot(l,l)+.5); }
  c=mix(c,fc,fm);
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`;

const TENT_FS =
  COMMON +
  /* glsl */ `
in vec3 vP, vN;
in vec2 vUv;
in float vA;
out vec4 o;
uniform vec3 cameraPosition, uTint, uEm;
uniform sampler2D tM, tMN;
uniform float uCover,uRough,uF0,uCut,uBump,uSkipC,uLamp;
void main() {
  vec3 v=normalize(cameraPosition-vP), n=normalize(vN);
  if(!gl_FrontFacing) n=-n;
  float u=vUv.x*10., seam=smoothstep(.05,.0,abs(fract(u+.5)-.5)), du=abs(vUv.x-.5+.5*step(.5,vUv.x)*0.);
  float dx=min(vUv.x,1.-vUv.x)*7.6, door=smoothstep(.10,.0,dx-max(0.,.52-vUv.y)*1.05)*step(vUv.y,.52),
      edge=smoothstep(.06,.0,abs(dx-max(0.,.52-vUv.y)*1.05))*step(vUv.y,.54);
  float w=texture(tNoise,vUv*vec2(3.,1.)).g;
  float inner=mix(.95,.22,smoothstep(.0,.85,vUv.y))*(.75+.4*w)*(.55+.45*sat(dot(n,v)));
  vec3 cloth=uTint*.75+.12;
  vec3 c=lit(vP,n,v,Surf(cloth*.5,.9,.02,1.,.4,-1.));
  c+=cloth*uEm*uLamp*inner*(1.-seam*.55)*.62+cloth*(uMoonC*sat(-dot(n,uMoonD)*.8+.1)*.30)*uShade;
  c=mix(c,uEm*uLamp*vec3(1.,.78,.5)*(1.5+.6*w)*smoothstep(-.1,.5,vUv.y+.35)+uSky*.05,door);
  c*=1.-edge*.5;
  c+=uTint*step(.30,vUv.y)*step(vUv.y,.345)*.10;
  o=vec4(clean(fogged(c,vP,cameraPosition)),1.);
}
`;

export class World {
  constructor(scene, U, q, kit) {
    this.U = U;
    this.q = q;
    this.kit = kit;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.set = null;
    this.id = null;
    this.bulbs = [];
    this.scene = scene;
    this.flash = 0;
    this.nextBolt = 4;
    this.P = {
      tPano: { value: null },
      uPanoK: { value: 1 },
      uAur: { value: 0 },
      uBolt: { value: 0.5 },
      uStar: { value: new THREE.Vector4() },
      uDisc: { value: new THREE.Vector4() },
      uDiscC: { value: new THREE.Vector3() },
      tDawn: { value: (this.dark = plain(0)) },
      uDay: { value: 0 },
      uDayTint: { value: V3([1, 1, 1]) },
      uGlow: { value: new THREE.Vector4() },
      uGlowC: { value: new THREE.Vector3() },
      uSun: { value: new THREE.Vector4() },
      uSunC: { value: new THREE.Vector3() },
      uVeil: { value: new THREE.Vector2(0.1, 0.4) },
      uLamp: { value: 1 },
      uK: { value: 1 },
      uGl: { value: Array.from({ length: NG }, () => new THREE.Vector4()) },
      uGc: { value: Array.from({ length: NG }, () => new THREE.Vector3()) },
      uTurn: { value: 0 },
      uHead: { value: new THREE.Vector3() },
    };
    this.nextStar = 14;
    const g = new THREE.SphereGeometry(70, 48, 32),
      m = new Shader({
        vertexShader:
          'precision highp float; in vec3 position; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 cameraPosition; out vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+vec3(cameraPosition.x*.9,cameraPosition.y,cameraPosition.z*.9),1.); gl_Position=p.xyww*vec4(1.,1.,.99999,1.); }',
        fragmentShader: SKY_FS,
        uniforms: {
          ...U,
          tPano: this.P.tPano,
          uPanoK: this.P.uPanoK,
          tDawn: this.P.tDawn,
          uDay: this.P.uDay,
          uDayTint: this.P.uDayTint,
          uGlow: this.P.uGlow,
          uGlowC: this.P.uGlowC,
          uSun: this.P.uSun,
          uSunC: this.P.uSunC,
          uVeil: this.P.uVeil,
          uAur: this.P.uAur,
          uBolt: this.P.uBolt,
          uStar: this.P.uStar,
          uDisc: this.P.uDisc,
          uDiscC: this.P.uDiscC,
        },
        side: THREE.BackSide,
        depthWrite: false,
      });
    this.sky = new THREE.Mesh(g, m);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 9;
    scene.add(this.sky);
    this.birds = new Birds(U);
    scene.add(this.birds.mesh);
  }
  static files(id) {
    return [`sky_${id}.webp`, `dawn_${id}.webp`, `g_${id}.webp`, `g_${id}_n.webp`];
  }
  /** The morning backdrop. Only fetched for a fire that is about to see it. */
  dawn(id) {
    return texture(`dawn_${id}.webp`, { mips: false, clampY: true });
  }
  textures(id) {
    return Promise.all([
      texture(`sky_${id}.webp`, { mips: false, clampY: true }),
      texture(`g_${id}.webp`, { srgb: true, aniso: this.q.aniso }),
      texture(`g_${id}_n.webp`, { aniso: this.q.aniso }),
      texture('g_burnt.webp', { srgb: true }),
    ]);
  }
  mat(fs, vs, u, o = {}) {
    return new Shader({
      defines: defines(this.q),
      vertexShader: vs,
      fragmentShader: fs,
      uniforms: {
        ...this.U,
        tPano: this.P.tPano,
        uPanoK: this.P.uPanoK,
        tDawn: this.P.tDawn,
        uDay: this.P.uDay,
        uDayTint: this.P.uDayTint,
        uLamp: this.P.uLamp,
        uGl: this.P.uGl,
        uGc: this.P.uGc,
        ...u,
      },
      ...o,
    });
  }
  surface({
    map,
    nrm,
    tint = [1, 1, 1],
    cover = 0,
    rough = 0.85,
    f0 = 0.03,
    cut = 0,
    bump = 1,
    em = [0, 0, 0],
    inst = false,
    glass = false,
    tent = false,
    crystal: gem = false,
    duck = false,
    warm = 1,
  }) {
    return this.mat(
      gem ? CRYSTAL_FS : glass ? GLASS_FS : tent ? TENT_FS : MESH_FS,
      MESH_VS(inst, duck),
      {
        tM: { value: map || this.white() },
        tMN: { value: nrm || null },
        uTint: { value: V3(tint) },
        uEm: { value: V3(em) },
        uCover: { value: cover },
        uRough: { value: rough },
        uF0: { value: f0 },
        uCut: { value: cut },
        uBump: { value: nrm ? bump : 0 },
        uSkipC: { value: -1 },
        uWarm: { value: warm },
      },
      { side: cut || tent ? THREE.DoubleSide : THREE.FrontSide },
    );
  }
  white() {
    if (!this._w) {
      this._w = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
      this._w.needsUpdate = true;
    }
    return this._w;
  }
  many(geo, mat, list) {
    const m = new THREE.InstancedMesh(geo, mat, list.length),
      M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler();
    list.forEach((l, i) => {
      M.compose(
        new THREE.Vector3(l.x, l.y, l.z),
        q.setFromEuler(e.set(l.rx || 0, l.ry || 0, l.rz || 0)),
        new THREE.Vector3(l.sx ?? l.s, l.sy ?? l.s, l.sz ?? l.s),
      );
      m.setMatrixAt(i, M);
    });
    m.frustumCulled = false;
    return m;
  }

  /** Dress a scene. Everything is built off-screen, then swapped in one frame. */
  async build(id, sky = NIGHT) {
    const job = (this.job = (this.job || 0) + 1);
    const look = LOOK[id],
      [back, gd, gn, burnt] = await this.textures(id),
      wants = [],
      pool = [],
      casts = [],
      kit = this.kit,
      G = new THREE.Group(),
      rnd = (i, s = 1) => hsh(i, s, 91 + id.length * 7 + id.charCodeAt(0));
    const T = (n, o) => texture(n, { srgb: true, ...o }),
      N = (n) => texture(n);
    const outerY = (x, z, r) => reliefY(id, x, z, r),
      rest = breather();
    // Lowest ground under a footprint of radius `q`: heavy things sink into a slope instead of hanging over it.
    const seat = (x, z, q) => {
      let y = 1e9;
      for (let i = 0; i < 6; i++) {
        const a = i * 1.0472,
          u = x + Math.cos(a) * q,
          v = z + Math.sin(a) * q;
        y = Math.min(y, outerY(u, v, Math.hypot(u, v)));
      }
      return y;
    };
    // ground
    const low = this.q.name === 'low',
      na = low ? 96 : 176,
      radii = [];
    for (let r = 3.12; r < 34; r += low ? 0.11 + (r - 3.1) * 0.066 : 0.09 + (r - 3.1) * 0.05) radii.push(r);
    const P = [],
      I = [],
      H = [];
    for (const r of radii) {
      await rest();
      for (let i = 0; i <= na; i++) {
        const a = (i / na) * 6.283185,
          x = Math.cos(a) * r,
          z = Math.sin(a) * r,
          y = r < 3.9 ? 0.048 : outerY(x, z, r);
        P.push(x, y, z);
        const e = 0.05;
        H.push(outerY(x - e, z, r) - outerY(x + e, z, r), 2 * e, outerY(x, z - e, r) - outerY(x, z + e, r));
      }
    }
    for (let j = 0; j < radii.length - 1; j++)
      for (let i = 0; i < na; i++) {
        const o = j * (na + 1) + i;
        I.push(o, o + 1, o + na + 1, o + 1, o + na + 2, o + na + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(H, 3));
    g.setIndex(I);
    const kinds = ['pine', 'snow', 'stone', 'dunes', 'coast', 'cave', 'autumn', 'jungle', 'peak', 'camp'];
    this.slab = { value: new THREE.Vector4(-1, 0, 0, 0) };
    this.melt = { value: 0 };
    const gm = this.mat(GROUND_FS, GROUND_VS, {
      tG: { value: gd },
      tGN: { value: gn },
      tBurnt: { value: burnt },
      uTint: { value: V3(look.tint) },
      uTile: { value: look.tile },
      tLand: { value: null },
      uK: { value: kinds.indexOf(id) },
      uSetWet: { value: look.wet || 0 },
      uMelt: this.melt,
      uSlab: this.slab,
      uRim: { value: { dunes: 0.1, autumn: 0.3, snow: 0.7 }[id] ?? 0.45 },
    });
    const gr = new THREE.Mesh(g, gm);
    gr.frustumCulled = false;
    gr.userData.land = true;
    G.add(gr);
    const ring = (i, r0, r1, s) => {
      const a = (i + rnd(i, s) * 0.8) * 2.399963,
        r = r0 + (r1 - r0) * rnd(i, s + 1);
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, r, a };
    };
    // Keep the view to the hero side open: big things stand to the sides and behind.
    const open = (x, z) => z < -2 && Math.abs(x) < -z * 0.42;
    // Where one kind of thing stands: first the few placed by hand to frame the opening view, then a loose ring around the fire.
    const spots = (kind, n, r0, r1, seed, skip) => {
      const out = (look.hero?.[kind] || []).map(([x, z, s], j) => ({ x, z, s, r: Math.hypot(x, z), i: 400 + j }));
      for (let i = 0, k = 0; k < n && i < 200; i++) {
        const p = ring(i, r0, r1, seed);
        if (skip?.(p) || out.some((o) => o.s && Math.hypot(o.x - p.x, o.z - p.z) < 1.1)) continue;
        p.i = i;
        out.push(p);
        k++;
      }
      return out;
    };
    // rocks
    const [rk, rn, rt, rc] = look.rock,
      list = [];
    for (const p of spots('rocks', rn, 5.55, 12, 3, (p) => id === 'coast' && p.z < -4 && p.r > 6)) {
      const i = p.i,
        s =
          p.s || (0.6 + 1.7 * rnd(i, 5) ** 2) * (p.r > 8 ? 1.6 : 1) * (open(p.x, p.z) ? 0.72 : 1.1) * (id === 'snow' ? 1.35 : 1);
      casts.push([p.x, p.z, s * 0.46, s * 0.62]);
      list.push({
        x: p.x,
        z: p.z,
        y:
          p.s && id === 'coast'
            ? -0.4
            : Math.min(outerY(p.x, p.z, p.r) - s * (id === 'snow' ? 0.05 : 0.14), seat(p.x, p.z, s * 0.34) + s * 0.02),
        s,
        sy: p.s && id === 'coast' ? s * 1.5 : s,
        ry: rnd(i, 6) * 6.28,
        rx: (rnd(i, 7) - 0.5) * 0.5,
        rz: (rnd(i, 8) - 0.5) * 0.5,
      });
    }
    const [ra, rb] = await Promise.all([T(`p_${rk}.webp`), N(`p_${rk}_n.webp`)]);
    G.add(
      this.many(
        kit[rk],
        this.surface({
          map: ra,
          nrm: rb,
          tint: rt.map((v) => v * 1.25),
          cover: rc,
          inst: true,
          duck: true,
          rough: 0.82,
          bump: 1,
        }),
        list,
      ),
    );
    // trunks close enough for parallax and rim light
    if (look.trees) {
      const [n, tt] = look.trees,
        [ba, bb] = await Promise.all([T('b_trunk.webp'), N('b_trunk_n.webp')]),
        tg = trunk(),
        tl = [];
      for (const p of spots('trees', n, 8.5, 17, 13, (p) => open(p.x, p.z))) {
        const i = p.i,
          s = p.s || 0.75 + rnd(i, 15) * 0.75;
        casts.push([p.x, p.z, s * 0.62, 12]);
        tl.push({
          x: p.x,
          z: p.z,
          y: outerY(p.x, p.z, p.r) - 0.25,
          sx: s,
          sz: s,
          sy: 1.25,
          ry: rnd(i, 16) * 6.28,
          rx: (rnd(i, 17) - 0.5) * 0.1,
          rz: (rnd(i, 18) - 0.5) * 0.1,
        });
      }
      G.add(
        this.many(
          tg,
          this.surface({
            map: ba,
            nrm: bb,
            tint: tt.map((v) => v * 2.6),
            inst: true,
            duck: true,
            rough: 0.95,
            cover: id === 'snow' ? 2 : 0,
          }),
          tl,
        ),
      );
      if (id === 'pine' || id === 'snow') {
        const D = onTrunk(trunkAt, this.q.name !== 'low'),
          sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.Float32BufferAttribute(D.P, 3));
        sg.setAttribute('normal', new THREE.Float32BufferAttribute(D.N, 3));
        sg.setAttribute('uv', new THREE.Float32BufferAttribute(D.U, 2));
        sg.setAttribute(
          'ao',
          new THREE.Float32BufferAttribute(
            D.X.filter((_, i) => i % 4 === 2),
            1,
          ),
        );
        sg.setIndex(D.I);
        G.add(this.many(sg, this.mat(SAP_FS, MESH_VS(true, true), {}), tl));
      }
    }
    if (look.firs) {
      const [n, tint, snow] = look.firs,
        ft = await T('p_sprig.webp', { repeat: false }),
        fl = [];
      for (const p of spots('firs', low ? Math.ceil(n * 0.7) : n, 6.9, 15.5, 73, (p) => open(p.x, p.z))) {
        const i = p.i,
          s = p.s || 0.55 + 0.85 * rnd(i, 75) ** 1.4 + (p.r - 7) * 0.035;
        casts.push([p.x, p.z, s * 0.85, s * 3.2, 1]);
        fl.push({
          x: p.x,
          z: p.z,
          y: outerY(p.x, p.z, p.r) - 0.1,
          s,
          sy: s * (0.92 + 0.25 * rnd(i, 76)),
          ry: rnd(i, 77) * 6.28,
          rx: (rnd(i, 78) - 0.5) * 0.07,
          rz: (rnd(i, 79) - 0.5) * 0.07,
        });
      }
      G.add(
        this.many(
          fir(true),
          this.surface({ map: ft, cut: 0.38, tint, cover: snow, inst: true, duck: true, bump: 0, rough: 0.78 }),
          fl,
        ),
      );
    }
    if (look.broad) {
      const ft = await T('p_sprig.webp', { repeat: false }),
        bl = [];
      for (const p of spots(
        'broad',
        low ? Math.ceil(look.broad * 0.7) : look.broad,
        5.7,
        10.5,
        83,
        (p) => open(p.x, p.z) && p.r < 7.5,
      )) {
        const i = p.i,
          s = p.s || 0.72 + 0.75 * rnd(i, 85) + (p.r - 6) * 0.05;
        casts.push([p.x, p.z, s * 0.75, s * 1.1, 1]);
        bl.push({ x: p.x, z: p.z, y: outerY(p.x, p.z, p.r) - 0.06, s, ry: rnd(i, 87) * 6.28 });
      }
      G.add(
        this.many(
          broad(!low),
          this.surface({
            map: ft,
            cut: 0.45,
            tint: [1.0, 1.2, 0.8],
            inst: true,
            duck: true,
            bump: 0,
            rough: 0.3,
            f0: 0.06,
            warm: 1.5,
          }),
          bl,
        ),
      );
    }
    if (look.dead) {
      const [ba, bb] = await Promise.all([T('b_trunk.webp'), N('b_trunk_n.webp')]),
        dl = [];
      for (const p of spots('dead', 0, 0, 0, 0)) {
        const i = p.i,
          s = p.s;
        casts.push([p.x, p.z, s * 0.22, s * 2.6], [p.x, p.z, s * 0.9, s * 2.6, 1]);
        dl.push({
          x: p.x,
          z: p.z,
          y: outerY(p.x, p.z, p.r) - 0.12,
          s,
          ry: rnd(i, 57) * 6.28,
          rx: (rnd(i, 58) - 0.5) * 0.1,
          rz: (rnd(i, 59) - 0.5) * 0.1,
        });
      }
      G.add(
        this.many(deadwood(!low), this.surface({ map: ba, nrm: bb, tint: look.dead, inst: true, duck: true, rough: 0.92 }), dl),
      );
    }
    if (look.vines) {
      const [ba, bb] = await Promise.all([T('b_trunk.webp'), N('b_trunk_n.webp')]),
        m = new THREE.Mesh(vines(!low), this.surface({ map: ba, nrm: bb, tint: [0.42, 0.56, 0.3], rough: 0.9, cover: 1 }));
      m.frustumCulled = false;
      G.add(m);
    }
    if (look.maples) {
      const [lt, ba, bb] = await Promise.all([T('p_leaf.webp', { repeat: false }), T('b_trunk.webp'), N('b_trunk_n.webp')]),
        ml = [];
      for (const p of spots('maples', low ? Math.ceil(look.maples * 0.7) : look.maples, 6.5, 13.5, 93, (p) => open(p.x, p.z))) {
        const i = p.i,
          s = p.s || 0.8 + 0.6 * rnd(i, 95) + (p.r - 6.5) * 0.03;
        casts.push([p.x, p.z, s * 0.95, s * 2.6, 1]);
        ml.push({
          x: p.x,
          z: p.z,
          y: outerY(p.x, p.z, p.r) - 0.04,
          s,
          sy: s * (0.92 + 0.22 * rnd(i, 96)),
          ry: rnd(i, 97) * 6.28,
          rx: (rnd(i, 98) - 0.5) * 0.12,
          rz: (rnd(i, 99) - 0.5) * 0.12,
        });
      }
      G.add(
        this.many(
          maple(true, !low),
          this.surface({ map: ba, nrm: bb, tint: [0.62, 0.5, 0.42], inst: true, duck: true, rough: 0.9 }),
          ml,
        ),
        this.many(
          maple(false, !low),
          this.mat(FALL_FS, MESH_VS(true, true), { tM: { value: lt } }, { side: THREE.DoubleSide }),
          ml,
        ),
      );
    }
    if (look.fern) {
      const ft = await T('p_fern.webp', { repeat: false }),
        fl = [];
      for (const p of spots('fern', look.fern, 5.35, 9.5, 23)) {
        const i = p.i,
          s = p.s || (0.8 + rnd(i, 25) * 1.0) * (open(p.x, p.z) ? 0.75 : 1.15);
        casts.push([p.x, p.z, s * 0.34, s * 0.4, 1]);
        fl.push({ x: p.x, z: p.z, y: outerY(p.x, p.z, p.r) - 0.03, s, ry: rnd(i, 26) * 6.28, rx: (rnd(i, 27) - 0.5) * 0.3 });
      }
      G.add(
        this.many(
          kit.fern,
          this.surface({
            map: ft,
            cut: 0.42,
            tint: id === 'autumn' ? [1.5, 0.85, 0.35] : [1.0, 1.25, 0.75],
            inst: true,
            duck: true,
            bump: 0,
            rough: 0.7,
          }),
          fl,
        ),
      );
    }
    for (const p of look.props || []) {
      const at =
        look.hero?.[p] ||
        {
          stump: [[-6.6, -3.2, 0.6, 1]],
          fallen: id === 'coast' ? [[5.2, 3.9, 2.5, 0.95]] : [[6.4, -3.6, -0.75, 1.15]],
          boot: [[-5.75, -2.7, 0.9, 1]],
          lantern: [[5.55, -2.75, 0.5, 0.9]],
        }[p];
      const [a, b] = await Promise.all([T(`p_${p}.webp`), N(`p_${p}_n.webp`).catch(() => null)]);
      for (const [x, z, ry, s] of at) {
        casts.push([x, z, p === 'fallen' ? 0.55 * s : 0.42 * s, 0.6 * s]);
        const m = new THREE.Mesh(
          kit[p],
          this.surface({
            duck: true,
            map: a,
            nrm: b,
            cover: p === 'boot' || p === 'lantern' ? 0 : id === 'snow' ? 2 : 1,
            tint: p === 'fallen' ? [1.5, 1.4, 1.3] : [1.2, 1.2, 1.2],
            rough: p === 'boot' ? 0.35 : 0.85,
            f0: p === 'boot' ? 0.05 : 0.03,
          }),
        );
        m.position.set(x, outerY(x, z, Math.hypot(x, z)) - (p === 'fallen' ? 0.05 : 0.02), z);
        m.rotation.y = ry;
        if (p === 'fallen') {
          const cx = Math.cos(ry) * s * 1.2,
            cz = -Math.sin(ry) * s * 1.2,
            h = (q) => outerY(x + cx * q, z + cz * q, Math.hypot(x + cx * q, z + cz * q)),
            a = h(1),
            b = h(-1);
          m.rotation.order = 'YXZ';
          m.rotation.z = Math.atan2(a - b, s * 2.4);
          m.position.y = (a + b) / 2 - 0.08;
        }
        m.scale.setScalar(s);
        m.frustumCulled = false;
        G.add(m);
        if (p === 'lantern') pool.push([x, m.position.y + 0.6 * s, z, 0.9, [1.3, 0.6, 0.2]]);
        if (p === 'lantern') wants.push({ x, y: m.position.y + 0.55 * s, z, s: 0.1, c: [6, 2.6, 0.8], tw: 0.1 });
      }
    }
    if (look.columns) {
      const m = this.mat(BASALT_FS, MESH_VS(true, true), {
        tM: { value: gd },
        tMN: { value: gn },
        uTint: { value: V3([0.21, 0.21, 0.245]) },
      });
      const cw = causeway(low ? 0.88 : this.q.name === 'mid' ? 0.68 : 0.56, outerY);
      G.add(this.many(column(), m, cw));
      for (const c of cw) casts.push([c.x, c.z, c.sx * 0.46, 0]);
    }
    if (look.cavern) {
      const wall = new THREE.Mesh(
        cavern(!low),
        this.surface({ map: gd, nrm: gn, tint: [1.25, 1.35, 1.75], rough: 0.5, f0: 0.05, bump: 1.4, warm: 2.4 }),
      );
      wall.frustumCulled = false;
      G.add(wall);
      const up = [],
        down = [];
      for (const p of spots('stal', low ? 26 : 44, 6.5, 12.6, 101)) {
        const i = p.i,
          h = p.s || (0.35 + 1.9 * rnd(i, 103) ** 2) * (open(p.x, p.z) ? 0.5 : 1) * (0.6 + 0.07 * p.r);
        casts.push([p.x, p.z, 0.2 * (0.7 + h * 0.75), h]);
        up.push({
          x: p.x,
          z: p.z,
          y: outerY(p.x, p.z, p.r) - 0.08,
          sx: 0.7 + h * 0.75,
          sz: 0.7 + h * 0.75,
          sy: h,
          ry: rnd(i, 104) * 6.28,
          rx: (rnd(i, 105) - 0.5) * 0.12,
          rz: (rnd(i, 106) - 0.5) * 0.12,
        });
      }
      for (let i = 0; i < (low ? 24 : 46); i++) {
        const p = ring(i, 7.2, 12.8, 111),
          tip = 2.15 + 1.9 * rnd(i, 113) - 0.05 * (p.r - 7),
          len = 2.2 + 2.6 * rnd(i, 114);
        down.push({
          x: p.x,
          z: p.z,
          y: tip + len,
          sx: 1.0 + len * 0.55,
          sz: 1.0 + len * 0.55,
          sy: len,
          ry: rnd(i, 115) * 6.28,
          rx: Math.PI,
        });
      }
      for (const [x, z, k] of [
        [-8.6, 4.4, 1.15],
        [7.4, 7.0, 1.3],
        [-3.4, 10.2, 1.0],
        [10.2, -1.6, 1.1],
        [-10.4, -2.6, 1.25],
      ]) {
        const y = outerY(x, z, Math.hypot(x, z));
        casts.push([x, z, 0.55 * k, 6]);
        up.push({ x, z, y: y - 0.2, sx: 3.1 * k, sz: 3.1 * k, sy: 3.6, ry: x * 3 });
        down.push({ x, z, y: 1.7 + 5.2, sx: 3.4 * k, sz: 3.4 * k, sy: 5.2, ry: z * 3, rx: Math.PI });
      }
      const ds = dripstone(),
        dm = this.surface({
          map: gd,
          nrm: gn,
          tint: [1.0, 1.05, 1.3],
          rough: 0.34,
          f0: 0.05,
          inst: true,
          duck: true,
          bump: 1.2,
          warm: 1.8,
        });
      G.add(
        this.many(ds, dm, up),
        this.many(
          ds,
          this.surface({ map: gd, nrm: gn, tint: [1.1, 1.2, 1.5], rough: 0.34, f0: 0.05, inst: true, bump: 1.2, warm: 2.4 }),
          down,
        ),
      );
    }
    if (look.crystals) {
      const cg = crystal(),
        kinds = [
          [
            [0.2, 0.85, 1.0],
            [0.1, 0.55, 0.75],
          ],
          [
            [0.62, 0.36, 1.0],
            [0.36, 0.14, 0.8],
          ],
        ];
      kinds.forEach(([tint, em], gi) => {
        const cl = [];
        for (let q = 0; q < look.crystals + (look.hero?.crystals?.length || 0) / 2; q++) {
          const h = look.hero?.crystals?.[q * 2 + gi],
            i = q,
            p = h ? { x: h[0], z: h[1], r: Math.hypot(h[0], h[1]) } : ring(i * 2 + gi, 5.8, 9.8, 43 + gi),
            big = h ? h[2] : (0.75 + 1.15 * rnd(i * 5 + gi, 45)) * (open(p.x, p.z) ? 0.55 : 1),
            gy = outerY(p.x, p.z, p.r);
          casts.push([p.x, p.z, 0.34 * big, big]);
          for (let k = 0; k < (low ? 5 : 8); k++) {
            const a = k * 2.4 + rnd(i * 7 + k, 46),
              lean = k ? 0.3 + 0.62 * rnd(i * 7 + k, 47) : 0.1 * rnd(i, 47),
              h = big * (k ? 0.3 + 0.5 * rnd(i * 5 + k, 48) : 1),
              d = k ? 0.1 + 0.16 * big * rnd(i + k, 49) : 0;
            cl.push({
              x: p.x + Math.cos(a) * d,
              z: p.z + Math.sin(a) * d,
              y: gy - 0.14,
              sx: h * 0.27 + 0.05,
              sz: h * 0.27 + 0.05,
              sy: h,
              ry: -a,
              rz: -lean,
            });
          }
          wants.push({ x: p.x, y: gy + big * 0.5, z: p.z, s: 0.05, c: em.map((v) => v * 3), tw: 0.5 });
          pool.push([p.x, gy + 0.55 * big, p.z, 1.5 * big, em]);
        }
        for (let i = 0; i < (low ? 3 : 5); i++) {
          const a = -Math.PI / 2 + 0.95 + ((6.2832 - 1.9) * (i * 2 + gi + 0.6 * rnd(i, 131 + gi))) / (low ? 6 : 10),
            t = 0.16 + 0.36 * rnd(i, 133 + gi),
            y = caveY(t),
            R = caveR(a, t) - 0.05,
            big = 1.0 + 0.9 * rnd(i, 135 + gi);
          for (let k = 0; k < 7; k++) {
            const da = (rnd(i * 5 + k, 137 + gi) - 0.5) * 1.0,
              lean = 1.05 + 0.8 * (rnd(i * 5 + k, 139 + gi) - 0.5),
              h = big * (k ? 0.4 + 0.45 * rnd(i * 5 + k, 141) : 1);
            cl.push({
              x: Math.cos(a) * R - Math.sin(a) * (rnd(i * 5 + k, 145) - 0.5) * 0.6,
              y: y + (rnd(i * 5 + k, 143) - 0.5) * 0.6,
              z: Math.sin(a) * R + Math.cos(a) * (rnd(i * 5 + k, 145) - 0.5) * 0.6,
              sx: h * 0.27 + 0.05,
              sz: h * 0.27 + 0.05,
              sy: h,
              ry: -(a + Math.PI + da),
              rz: -lean,
            });
          }
          wants.push({ x: Math.cos(a) * (R - 0.4), y, z: Math.sin(a) * (R - 0.4), s: 0.045, c: em.map((v) => v * 2.4), tw: 0.6 });
          pool.push([Math.cos(a) * (R - 1.1), y + 0.1, Math.sin(a) * (R - 1.1), 3.2 * big, em]);
        }
        G.add(this.many(cg, this.surface({ tint, em: em.map((v) => v * 0.95), crystal: true, inst: true, duck: true }), cl));
      });
    }
    if (look.shrooms) {
      const mg = shroom(),
        ml = [];
      for (const p of spots('shrooms', look.shrooms, 5.2, 7.4, 53)) {
        const i = p.i,
          s = p.s || 0.22 + 0.3 * rnd(i, 55);
        for (let k = 0; k < 3; k++) {
          const x = p.x + (rnd(i * 3 + k, 56) - 0.5) * 0.5,
            z = p.z + (rnd(i * 3 + k, 57) - 0.5) * 0.5;
          ml.push({
            x,
            z,
            y: outerY(x, z, Math.hypot(x, z)) - 0.02,
            s: s * (1 - k * 0.22),
            ry: k,
            rx: (rnd(i + k, 58) - 0.5) * 0.4,
          });
        }
        wants.push({ x: p.x, y: outerY(p.x, p.z, p.r) + s * 0.6, z: p.z, s: 0.035, c: [0.25, 1.6, 1.1], tw: 0.35 });
        pool.push([p.x, outerY(p.x, p.z, p.r) + s * 1.0, p.z, 0.34 * s + 0.05, [0.12, 0.95, 0.7]]);
      }
      G.add(
        this.many(mg, this.surface({ tint: [0.3, 0.95, 0.8], em: [0.1, 0.75, 0.55], glass: true, inst: true, duck: true }), ml),
      );
    }
    if (look.leaves) {
      const lt = await T('p_leaf.webp', { repeat: false }),
        lg = leafGeo(),
        ll = [];
      for (let i = 0; i < look.leaves; i++) {
        const p = ring(i, 4.1, 9, 63),
          s = 0.17 + rnd(i, 65) * 0.16;
        ll.push({
          x: p.x,
          z: p.z,
          y: outerY(p.x, p.z, p.r) + 0.02 + rnd(i, 66) * 0.03,
          s,
          ry: rnd(i, 67) * 6.28,
          rx: (rnd(i, 68) - 0.5) * 0.7,
          rz: (rnd(i, 69) - 0.5) * 0.7,
        });
      }
      G.add(this.many(lg, this.surface({ map: lt, cut: 0.5, inst: true, rough: 0.7, tint: [1, 0.9, 0.8] }), ll));
    }
    if (look.leaffall) {
      const lt = await T('p_leaf.webp', { repeat: false }),
        base = leafGeo(),
        fg = new THREE.InstancedBufferGeometry(),
        n = this.q.name === 'low' ? 44 : 110,
        a = new Float32Array(n * 4);
      for (const k of ['position', 'normal', 'uv', 'ao']) fg.setAttribute(k, base.attributes[k]);
      fg.setIndex(base.index);
      for (let i = 0; i < a.length; i++) a[i] = rnd(i, 72);
      fg.setAttribute('iS', new THREE.InstancedBufferAttribute(a, 4));
      fg.instanceCount = n;
      fg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
      const m = new THREE.Mesh(fg, this.mat(FALL_FS, FALL_VS, { tM: { value: lt } }, { side: THREE.DoubleSide }));
      m.frustumCulled = false;
      m.userData.live = true;
      G.add(m);
    }
    if (look.tents) {
      const tg = tent(),
        cs = [
          [0.95, 0.62, 0.4],
          [0.8, 0.74, 0.58],
          [0.92, 0.5, 0.34],
          [0.7, 0.74, 0.66],
          [0.95, 0.7, 0.42],
        ],
        spots = [
          [-9.2, -9.5, 0.75],
          [-4.0, -14.5, 0.3],
          [4.8, -13.4, -0.38],
          [11.2, -10.0, -0.8],
          [13, 1, -1.5],
          [-8.2, 11.4, 2.52],
          [4.6, 13.8, -2.82],
          [-13.6, 2.6, 1.76],
        ];
      spots.slice(0, look.tents).forEach(([x, z, ry], i) => {
        const m = new THREE.Mesh(tg, this.surface({ tint: cs[i % 5], em: [1.35, 0.8, 0.36], tent: true }));
        m.position.set(x, outerY(x, z, Math.hypot(x, z)) - 0.05, z);
        m.rotation.y = ry;
        m.scale.setScalar(2.5 + rnd(i, 71) * 0.7);
        m.frustumCulled = false;
        G.add(m);
        const R = m.scale.x * 1.25;
        casts.push([x, z, m.scale.x * 0.95, m.scale.x * 0.8]);
        pool.push([x + Math.sin(ry) * R, 0.75, z + Math.cos(ry) * R, 1.9, [1.2, 0.62, 0.24]]);
      });
    }
    if (look.bulbs) {
      const line = (a, b, n, sag) => {
        for (let i = 0; i <= n; i++) {
          const t = i / n,
            c = [
              [7, 3.2, 0.9],
              [6, 1.0, 0.5],
              [1.2, 3.2, 4.4],
              [6.5, 4.0, 1.4],
              [2.0, 4.2, 1.2],
            ][i % 5];
          wants.push({
            x: a[0] + (b[0] - a[0]) * t,
            y: a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
            z: a[2] + (b[2] - a[2]) * t,
            s: 0.055,
            c,
            tw: 0.18,
          });
        }
      };
      line([-11, 3.9, -7], [-0.8, 4.3, -9.0], 15, 0.95);
      line([-0.8, 4.3, -9.0], [10.0, 3.8, -7.4], 16, 1.05);
      line([-13, 3.6, -1], [-11, 3.9, -7], 8, 0.5);
      line([10.0, 3.8, -7.4], [13.0, 3.6, 0], 9, 0.6);
      line([-13, 3.6, -1], [-9.4, 3.8, 7.6], 10, 0.7);
      line([-9.4, 3.8, 7.6], [0.8, 4.2, 10.2], 14, 0.95);
      line([0.8, 4.2, 10.2], [10.4, 3.8, 7.0], 13, 0.95);
      line([10.4, 3.8, 7.0], [13.0, 3.6, 0], 9, 0.6);
      const [ba, bb] = await Promise.all([T('b_trunk.webp'), N('b_trunk_n.webp')]),
        pg = withAO(new THREE.CylinderGeometry(0.045, 0.07, 1, 8, 1, true).translate(0, 0.5, 0)),
        pl = [
          [-11, 3.9, -7],
          [-0.8, 4.3, -9.0],
          [10.0, 3.8, -7.4],
          [-13, 3.6, -1],
          [13.0, 3.6, 0],
          [-9.4, 3.8, 7.6],
          [0.8, 4.2, 10.2],
          [10.4, 3.8, 7.0],
        ].map(([x, h, z]) => {
          casts.push([x, z, 0.12, h]);
          return {
            x,
            z,
            y: outerY(x, z, Math.hypot(x, z)) - 0.2,
            s: 1,
            sy: h + 0.25,
            rx: Math.sin(x) * 0.03,
            rz: Math.cos(z) * 0.03,
          };
        });
      G.add(this.many(pg, this.surface({ map: ba, nrm: bb, tint: [0.7, 0.6, 0.52], inst: true, duck: true, rough: 0.9 }), pl));
    }
    if (look.seats) {
      const [a, b] = await Promise.all([T('p_stump.webp'), N('p_stump_n.webp')]),
        sl = [
          [-7.7, 2.9, 1.0],
          [7.9, 2.2, 1.12],
          [2.9, -7.6, 0.95],
          [3.4, 8.6, 1.05],
        ].map(([x, z, s], i) => {
          casts.push([x, z, s * 0.95, s * 0.9]);
          return { x, z, y: outerY(x, z, Math.hypot(x, z)) - 0.04, s, ry: i * 1.9 };
        });
      G.add(
        this.many(kit.stump, this.surface({ map: a, nrm: b, tint: [1.2, 1.15, 1.1], inst: true, duck: true, rough: 0.88 }), sl),
      );
    }
    if (look.wheel) {
      const m = new THREE.Mesh(
        wheel(),
        this.mat(
          WHEEL_FS,
          WHEEL_VS,
          { uHub: { value: new THREE.Vector4(...look.wheel) } },
          {
            transparent: true,
            depthWrite: false,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneMinusSrcAlphaFactor,
            side: THREE.DoubleSide,
          },
        ),
      );
      m.frustumCulled = false;
      m.renderOrder = 11;
      m.userData.live = true;
      G.add(m);
    }
    if (look.flags) {
      const fg = pennants();
      const m = new THREE.Mesh(
        fg,
        this.mat(
          MESH_FS,
          FLAG_VS,
          this.surface({ tint: [0.92, 0.92, 0.92], cut: 0.01, bump: 0, map: flagTex(), rough: 0.9 }).uniforms,
          { side: THREE.DoubleSide },
        ),
      );
      m.position.set(0, 1.35, 0);
      m.frustumCulled = false;
      G.add(m);
      this.flagMesh = m;
    }
    if (look.water) {
      const m = new THREE.Mesh(sea(!low), this.mat(WATER_FS, WATER_VS, {}));
      m.userData.land = true;
      m.frustumCulled = false;
      G.add(m);
    }
    this.beam = null;
    if (look.beacon) {
      const [x, y0, z] = look.beacon,
        base = y0 - 3.55,
        stones = [
          [0, 0, 5.2, 0.3],
          [1.9, 0.6, 3.4, 1.9],
          [-1.8, 0.5, 3.0, 4.0],
          [3.5, 1.4, 1.9, 2.2],
          [-3.3, 1.2, 1.7, 5.3],
        ].map(([a, c, k, ry]) => ({ x: x + a, z: z + c, y: -0.75, s: k, ry }));
      G.add(
        this.many(
          kit[rk],
          this.surface({ map: ra, nrm: rb, tint: rt.map((v) => v * 0.9), inst: true, rough: 0.6, bump: 1 }),
          stones,
        ),
      );
      const tw = new THREE.Mesh(lighthouse(), this.mat(TOWER_FS, MESH_VS(false, false), {}));
      tw.position.set(x, base, z);
      tw.frustumCulled = false;
      G.add(tw);
      this.P.uHead.value.set(x, base + 3.55, z);
      wants.push({ x, y: base + 3.55, z, s: 0.16, c: [9, 6.2, 3.0], tw: 0.0 });
      const bm = (this.beam = new THREE.Mesh(
        beams(),
        this.mat(
          BEAM_FS,
          BEAM_VS,
          { uHead: this.P.uHead, uTurn: this.P.uTurn },
          {
            transparent: true,
            depthWrite: false,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneFactor,
            side: THREE.DoubleSide,
          },
        ),
      ));
      bm.frustumCulled = false;
      bm.renderOrder = 12;
      bm.userData.live = true;
      G.add(bm);
    }
    if (look.boats) {
      const [ba, bb] = await Promise.all([T('b_trunk.webp'), N('b_trunk_n.webp')]),
        m = this.surface({ map: ba, nrm: bb, tint: [0.62, 0.74, 0.8], inst: true, duck: true, rough: 0.7, bump: 0.6 });
      m.side = THREE.DoubleSide;
      G.add(
        this.many(
          boat(),
          m,
          look.boats.map(([x, z, ry, roll, s]) => {
            casts.push(
              [x, z, 1.05 * s, 0.7 * s],
              [x + Math.cos(ry) * s, z - Math.sin(ry) * s, 0.7 * s, 0],
              [x - Math.cos(ry) * s, z + Math.sin(ry) * s, 0.7 * s, 0],
            );
            return { x, z, y: outerY(x, z, Math.hypot(x, z)) + 0.02, s, ry, rx: roll };
          }),
        ),
      );
    }
    if (look.cairns) {
      const cl = [];
      [...(look.hero?.cairns || []), [-6.3, -4.4], [6.9, -2.6], [-7.2, 2.4], [5.2, 5.0]].forEach(([x, z], i) => {
        let y = outerY(x, z, Math.hypot(x, z)) - 0.1;
        casts.push([x, z, 0.52, 1.6]);
        for (let k = 0; k < 6 - (i % 2); k++) {
          const s = (1.35 - k * 0.19) * (0.9 + 0.2 * rnd(i * 9 + k, 121));
          cl.push({
            x: x + (rnd(i * 9 + k, 122) - 0.5) * 0.07 * k,
            z: z + (rnd(i * 9 + k, 123) - 0.5) * 0.07 * k,
            y,
            s,
            sy: s * 0.95,
            ry: rnd(i * 9 + k, 124) * 6.28,
            rx: (rnd(i * 9 + k, 125) - 0.5) * 0.14,
            rz: (rnd(i * 9 + k, 126) - 0.5) * 0.14,
          });
          y += s * 0.95 * 0.27;
        }
      });
      G.add(
        this.many(
          kit[rk],
          this.surface({
            map: ra,
            nrm: rb,
            tint: rt.map((v) => v * 1.25),
            cover: 2,
            inst: true,
            duck: true,
            rough: 0.82,
            bump: 1,
          }),
          cl,
        ),
      );
    }
    const plan = await survey(id, low ? 168 : this.q.name === 'mid' ? 232 : 288, casts, rest);
    this.land = plan.land(await plan.shade(look.moonD, look.dapple || 0));
    gm.uniforms.tLand.value = this.land;
    const early = sky.light > 0 ? await this.dawn(id).catch(() => null) : null,
      sunS = early && sky.light > 0.3 ? plan.single(await plan.shade(sunDir(id, sky), look.dapple || 0)) : null;
    if (look.grass) this.grass(G, look, id, rnd, outerY);
    if (job !== this.job) {
      G.traverse((o) => {
        o.material?.dispose();
        if (o.geometry && !Object.values(kit).includes(o.geometry)) o.geometry.dispose();
      });
      return null;
    } // a newer scene was asked for meanwhile
    ID = id;
    this.look = look;
    this.id = id;
    const old = this.set,
      was = this.setId;
    this.set = G;
    this.setId = id;
    this.root.add(G);
    if (old) {
      this.root.remove(old);
      old.traverse((o) => {
        if (o.material) o.material.dispose();
        if (o.geometry && !Object.values(kit).includes(o.geometry)) o.geometry.dispose();
      });
      if (was && was !== id) for (const f of World.files(was)) drop(f);
    }
    pool.sort((a, b) => Math.hypot(a[0], a[2]) - Math.hypot(b[0], b[2]));
    for (let i = 0; i < NG; i++) {
      const q = pool[i],
        g = this.P.uGl.value[i];
      if (q) {
        g.set(q[0], q[1], q[2], q[3]);
        this.P.uGc.value[i].set(...q[4]);
      } else g.set(0, -99, 0, 0);
    }
    this.oldLand?.dispose();
    this.oldLand = this.land;
    this.P.tPano.value = back;
    this.bulbs = wants;
    this.plan = plan;
    this.poolW = pool.slice(0, NG).map((q) => q[3]);
    this.asked = !!early;
    this.ready = early ? 1 : 0;
    this.got = !!early;
    this.P.tDawn.value = early || this.dark;
    this.sunny(sunS);
    this.lit = -1;
    this.daylight(sky, 0);
    return this;
  }
  grass(G, look, id, rnd, outerY) {
    const [dens, hgt, A, B] = look.grass,
      n = Math.round(this.q.grass * dens),
      seg = this.q.name === 'low' ? 2 : 4,
      p = [],
      ix = [];
    for (let k = 0; k <= seg; k++) {
      p.push(-1, k / seg, 0, 1, k / seg, 0);
      if (k < seg) {
        const o = k * 2;
        ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    const a = new Float32Array(n * 4),
      b = new Float32Array(n * 4);
    let c = 0;
    for (let i = 0; c < n && i < n * 6; i++) {
      const r = 4.0 + 5.6 * rnd(i, 81) ** 1.5,
        an = rnd(i, 82) * 6.283185,
        x = Math.cos(an) * r,
        z = Math.sin(an) * r,
        cl = vn(x * 1.5 + 30, z * 1.5 + 30, 83),
        lane = L.hasDryGround(id) && L.onLane(x, z) && r < 6;
      if (cl < (lane ? 0.2 : 0.4) || r < 4.05 + vn(x * 2, z * 2, 85) * 0.55) continue;
      const h = hgt * (lane ? 0.36 : 1) * (0.55 + 0.8 * rnd(i, 84)) * (0.6 + cl * 0.7) * (z > 3 && r < 7 ? 0.55 : 1);
      a.set([x, outerY(x, z, r) - 0.015, z, rnd(i, 86) * 6.28], c * 4);
      b.set([h, h * (0.25 + 0.55 * rnd(i, 87)), 0.015 + 0.013 * rnd(i, 88), lane ? 1.12 : rnd(i, 89) ** 2], c * 4);
      c++;
    }
    g.setAttribute('iG', new THREE.InstancedBufferAttribute(a, 4));
    g.setAttribute('iH', new THREE.InstancedBufferAttribute(b, 4));
    g.instanceCount = c;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    const m = new THREE.Mesh(
      g,
      new Shader({
        defines: defines(this.q),
        vertexShader: GRASS_VS,
        fragmentShader: GRASS_FS,
        uniforms: {
          ...this.U,
          uGl: this.P.uGl,
          uGc: this.P.uGc,
          tLand: { value: this.land },
          uA: { value: V3(A) },
          uB: { value: V3(B) },
        },
        side: THREE.DoubleSide,
      }),
    );
    m.frustumCulled = false;
    G.add(m);
  }
  /** One of every surface shader, so a new scene never has to stop and compile. */
  samples() {
    const e = {},
      m = [
        this.birds.material(),
        this.mat(GROUND_FS, GROUND_VS, e),
        this.mat(WATER_FS, WATER_VS, e),
        this.mat(MESH_FS, FLAG_VS, e),
        this.mat(FALL_FS, FALL_VS, e),
        this.mat(FALL_FS, MESH_VS(true, true), e),
        this.mat(SAP_FS, MESH_VS(true, true), e),
        this.mat(BASALT_FS, MESH_VS(true, true), e),
        this.mat(TOWER_FS, MESH_VS(false, false), e),
        this.mat(BEAM_FS, BEAM_VS, e),
        this.mat(WHEEL_FS, WHEEL_VS, e),
        new Shader({ defines: defines(this.q), vertexShader: GRASS_VS, fragmentShader: GRASS_FS, uniforms: this.U }),
      ];
    for (const [inst, duck, k] of [
      [false, false, ''],
      [false, false, 'glass'],
      [false, false, 'tent'],
      [false, true, ''],
      [true, false, ''],
      [true, true, ''],
      [true, true, 'glass'],
      [true, true, 'crystal'],
    ])
      m.push(this.surface({ inst, duck, [k]: true }));
    return m;
  }
  /** Swap the low sun's shade map. Without one the sun reaches everything. */
  sunny(t) {
    this.sunTex?.dispose();
    this.sunTex = t;
    this.U.tSun.value = t || (this._open ||= plain(255));
    this.U.uTall.value = this.id === 'cave' ? 9 : 2.4;
    this.shaded = !!t;
  }
  /** Bring in the morning while there is still time: first the picture, then where the shadows will lie. */
  async wake(s) {
    if (this.asked) return;
    this.asked = true;
    const job = this.job,
      id = this.id;
    try {
      const t = await this.dawn(id);
      if (job !== this.job) return;
      this.P.tDawn.value = t;
      this.got = true;
    } catch {
      /* the night simply lasts here */
    }
  }
  async cast(s) {
    if (this.casting) return;
    this.casting = true;
    const job = this.job,
      id = this.id;
    try {
      const S = await this.plan.shade(sunDir(id, s), LOOK[id].dapple || 0);
      if (job === this.job) this.sunny(this.plan.single(S));
    } finally {
      this.casting = false;
    }
  }
  /** Set every light for this moment of the night or morning. `s` is skyAt(age). */
  daylight(s, rain) {
    const l = this.look,
      U = this.U,
      P = this.P,
      d = (this.now = dayLight(this.id, l, s, rain, this.ready || 0)),
      disc = l.disc;
    U.uMoonD.value.set(...d.dir).normalize();
    U.uMoonC.value.setRGB(...d.lit);
    U.uSky.value.setRGB(...d.amb);
    U.uGnd.value.setRGB(...d.gnd);
    U.uFog.value.setRGB(...d.fog);
    U.uFogS.value.setRGB(...d.fogS);
    U.uFogD.value = d.fogD;
    U.uShade.value = d.shade;
    P.uPanoK.value = l.sky * 0.62;
    P.uDay.value = d.day;
    P.uDayTint.value.set(...d.tint);
    P.uGlow.value.set(d.glow[0] / 360 + 0.5, d.glow[1], 0, d.glow[2]);
    P.uGlowC.value.set(...d.glowC);
    P.uSun.value.set(d.sun[0] / 360 + 0.5, d.sun[1], d.sun[2], d.sun[3]);
    P.uSunC.value.set(...d.sunC);
    P.uVeil.value.set(...d.veil);
    P.uAur.value = (l.aurora || 0) * d.stars;
    P.uLamp.value = d.lamps;
    if (disc) {
      P.uDisc.value.set(disc[0] / 360 + 0.5, disc[1] + d.disc[0], disc[2], d.disc[1] > 0.01 ? disc[3] : 0);
      P.uDiscC.value.set(...disc[4]).multiplyScalar(d.disc[1]);
    } else P.uDisc.value.w = 0;
    if (this.lit !== d.lamps) {
      this.lit = d.lamps;
      this.poolW.forEach((w, i) => {
        P.uGl.value[i].w = w * d.lamps;
      });
    }
  }
  update(dt, t, storm, sky = NIGHT, soon = sky, rain = 0) {
    if (soon.light > 0) this.wake(soon);
    if (this.got && this.ready < 1) this.ready = Math.min(1, this.ready + dt * 0.7);
    if (this.got && !this.shaded && soon.light > 0.4) this.cast(soon);
    this.daylight(sky, rain);
    {
      const v = this.P.uStar.value;
      if (v.w > 0) {
        v.w += dt * 1.15;
        if (v.w >= 1) v.w = 0;
      } else if ((this.nextStar -= dt) < 0) {
        this.nextStar = 16 + Math.random() * 30;
        if (this.now.stars > 0.9 && ['stone', 'dunes', 'peak', 'camp'].includes(this.id))
          v.set(
            0.34 + Math.random() * 0.32,
            8 + Math.random() * 11,
            (Math.random() < 0.5 ? 0.35 : Math.PI - 0.35) + (Math.random() - 0.5) * 0.4,
            0.001,
          );
      }
    }
    if (this.look?.bolts) {
      this.nextBolt -= dt * (storm ? 1.6 : 0.6);
      if (this.nextBolt <= 0) {
        this.nextBolt = 5 + Math.random() * 9;
        this.flash = 1;
        this.P.uBolt.value = 0.3 + Math.random() * 0.4;
        this.onBolt?.();
      }
    }
    this.flash = Math.max(0, this.flash - dt * 2.4);
    const f = this.flash;
    this.U.uFlash.value = f > 0 ? f * f * (0.6 + 0.4 * Math.sin(f * 40)) * (1 - 0.85 * this.now.w) : 0; // lightning pales by day
    this.birds.update(t, this.now.flock, storm ? 0 : this.now.birds, this.now.sun[0]);
    this.P.uTurn.value = t * 0.55;
    if (this.flagMesh && this.id === 'peak') this.flagMesh.rotation.z = Math.sin(t * 0.7) * 0.01;
  }
}
const withAO = (g, v = 1) => {
  g.setAttribute('ao', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1));
  return g;
};
/** A pine that has lost its lower branches: flared roots, a slight lean, snapped stubs and thin dead limbs. */
const trunkR = (y, a) => (0.62 - (0.2 * y) / 13) * (1 + 0.9 * Math.exp(-y * 1.5) * (0.6 + 0.6 * Math.abs(Math.sin(a * 2.5)))),
  trunkX = (y) => Math.sin(y * 0.5) * 0.12;
const trunkAt = (y, a) => {
  const r = trunkR(y, a) * 0.985;
  return { p: [Math.cos(a) * r + trunkX(y), y, Math.sin(a) * r], n: [Math.cos(a), 0.05, Math.sin(a)] };
};
function trunk() {
  const g = new THREE.CylinderGeometry(1, 1, 13, 20, 14, true),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 6.5,
      a = Math.atan2(p.getZ(i), p.getX(i)),
      r = trunkR(y, a);
    p.setXYZ(i, Math.cos(a) * r + trunkX(y), y, Math.sin(a) * r);
  }
  g.computeVertexNormals();
  const u = g.attributes.uv;
  for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 2, u.getY(i) * 7);
  const list = [g.toNonIndexed()],
    limb = (o, d, len, r0, droop, seed, twigs) => {
      const N = 6,
        R = 5,
        P = [],
        U = [],
        I = [],
        at = (t) => {
          const w = Math.sin(t * 5 + seed) * 0.05 * len * t;
          return [
            o[0] + d[0] * len * t - d[2] * w,
            o[1] + d[1] * len * t - droop * len * t * t,
            o[2] + d[2] * len * t + d[0] * w,
          ];
        };
      for (let j = 0; j <= N; j++) {
        const t = j / N,
          c = at(t),
          e = at(Math.min(1, t + 0.05)),
          b = at(Math.max(0, t - 0.05)),
          f = new THREE.Vector3(e[0] - b[0], e[1] - b[1], e[2] - b[2]).normalize(),
          s = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(),
          q = new THREE.Vector3().crossVectors(s, f),
          r = r0 * (1 - 0.86 * t) * (1 + 0.25 * Math.sin(j * 2.3 + seed));
        for (let i = 0; i <= R; i++) {
          const a = (i / R) * 6.283185,
            x = Math.cos(a) * r,
            y = Math.sin(a) * r;
          P.push(c[0] + s.x * x + q.x * y, c[1] + s.y * x + q.y * y, c[2] + s.z * x + q.z * y);
          U.push((i / R) * 0.3, t * len * 0.7);
        }
      }
      for (let j = 0; j < N; j++)
        for (let i = 0; i < R; i++) {
          const k = j * (R + 1) + i;
          I.push(k, k + R + 1, k + 1, k + 1, k + R + 1, k + R + 2);
        }
      const b = new THREE.BufferGeometry();
      b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      b.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      b.setIndex(I);
      b.computeVertexNormals();
      list.push(b.toNonIndexed());
      for (let k = 0; k < twigs; k++) {
        const t = 0.35 + 0.5 * hsh(k, seed, 5),
          a = (k % 2 ? 1 : -1) * (0.6 + 0.5 * hsh(k, seed, 6)),
          c = Math.cos(a),
          s = Math.sin(a);
        limb(
          at(t),
          [d[0] * c - d[2] * s, d[1] - 0.1, d[0] * s + d[2] * c],
          len * (0.3 + 0.25 * hsh(k, seed, 7)),
          r0 * 0.42,
          droop * 0.8,
          seed + k * 3 + 1,
          0,
        );
      }
    };
  for (let i = 0; i < 15; i++) {
    const y = 1.5 + 0.56 * i + 0.4 * hsh(i, 1, 4),
      a = i * 2.39996 + hsh(i, 2, 4),
      o = trunkAt(y, a),
      stub = i < 9 && hsh(i, 3, 4) < 0.45,
      len = stub ? 0.16 + 0.22 * hsh(i, 4, 4) : 0.7 + 1.5 * hsh(i, 5, 4) * Math.min(1, y / 4);
    limb(
      [o.p[0] * 0.92, y, o.p[2] * 0.92],
      [Math.cos(a), stub ? 0.1 : 0.16 + 0.2 * hsh(i, 6, 4), Math.sin(a)],
      len,
      stub ? 0.05 : 0.036 + 0.014 * hsh(i, 7, 4),
      stub ? 0 : 0.42,
      i * 5 + 2,
      stub ? 0 : 3,
    );
  }
  return withAO(merge(list));
}
/** Hands the thread back every few milliseconds, so a new scene never makes the fire stutter. */
function breather() {
  let t0 = performance.now();
  return () => {
    if (performance.now() - t0 < 6) return undefined;
    return new Promise((r) => {
      setTimeout(() => {
        t0 = performance.now();
        r();
      }, 0);
    });
  };
}
/**
 * The land on a small grid. `land(shade)` packs slopes (so light follows every ridge even where the mesh is coarse), a shade map and the dark where things touch
 * the ground into one texture. `shade(sun)` finds what dunes, trees and rocks keep from a low light, `single(shade)` packs that alone.
 */
async function survey(id, n, casts, rest) {
  const w = n + 2,
    H = new Float32Array(w * w),
    A = new Float32Array(n * n).fill(1),
    st = LAND / n,
    gx = (v) => (v + LAND / 2) / st;
  for (let j = 0; j < w; j++) {
    if (j % 8 === 0) await rest();
    for (let i = 0; i < w; i++) {
      const x = (i - 0.5) * st - LAND / 2,
        z = (j - 0.5) * st - LAND / 2,
        r = Math.hypot(x, z);
      H[j * w + i] = r < 3.6 ? 0.055 : reliefY(id, x, z, r);
    }
  }
  const span = (a, b, pad) => [
    Math.max(0, Math.floor(gx(Math.min(a, b) - pad))),
    Math.min(n - 1, Math.ceil(gx(Math.max(a, b) + pad))),
  ];
  for (const [x, z, r, , leafy] of casts) {
    await rest();
    const [i0, i1] = span(x, x, r * 2.2 + 0.2),
      [j0, j1] = span(z, z, r * 2.2 + 0.2);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const c =
          Math.max(0, Math.hypot((i + 0.5) * st - LAND / 2 - x, (j + 0.5) * st - LAND / 2 - z) - r * 0.55) / (r * 0.62 + 0.05);
        A[j * n + i] *= 1 - (leafy ? 0.55 : 0.78) * Math.exp(-c * c);
      }
  }
  const tex = (d, one) => {
    const t = one ? new THREE.DataTexture(d, n, n, THREE.RedFormat) : new THREE.DataTexture(d, n, n);
    t.unpackAlignment = 1;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  return {
    async shade(sun, dapple) {
      const S = new Float32Array(n * n).fill(1),
        L = Math.hypot(sun[0], sun[2]) || 1,
        ux = sun[0] / L,
        uz = sun[2] / L,
        tan = sun[1] / L,
        low = tan < 0.25;
      if (tan < 0.95)
        for (let j = 0; j < n; j++) {
          if (j % 8 === 0) await rest();
          for (let i = 0; i < n; i++) {
            const o = (j + 1) * w + i + 1,
              h0 = H[o] + 0.03;
            let k = 1;
            for (let s = 0.45; s < (low ? 14 : 8); s *= 1.28) {
              const q = Math.round(i + 1 + (ux * s) / st),
                y = Math.round(j + 1 + (uz * s) / st);
              if (q < 0 || y < 0 || q >= w || y >= w) break;
              const over = H[y * w + q] - h0 - s * tan;
              if (over > 0) {
                k = Math.min(k, 1 - Math.min(1, over / (0.05 + 0.05 * s)));
                if (k <= 0) break;
              }
            }
            S[j * n + i] = k;
          }
        }
      // light through a canopy: round pools from a high moon, long bars from a low sun
      if (dapple)
        for (let j = 0; j < n; j++) {
          if (j % 8 === 0) await rest();
          for (let i = 0; i < n; i++) {
            const x = i * st,
              z = j * st,
              a = low ? (x * ux + z * uz) * 0.2 + 60 : x,
              b = low ? (z * ux - x * uz) * 1.5 + 60 : z;
            S[j * n + i] *=
              1 -
              dapple *
                (1 -
                  ss(
                    low ? 0.36 : 0.44,
                    low ? 0.56 : 0.6,
                    vn(a * 0.42, b * 0.42, 61) * 0.55 +
                      vn(a * 1.15 + 5, b * 1.15, 62) * 0.32 +
                      vn(a * 2.9, b * 2.9 + 3, 63) * 0.13,
                  ));
          }
        }
      if (id === 'cave' && low)
        for (let j = 0; j < n; j++)
          for (let i = 0; i < n; i++) {
            const x = (i + 0.5) * st - LAND / 2,
              z = (j + 0.5) * st - LAND / 2,
              v = z * ux - x * uz + 0.35 * Math.sin((x * ux + z * uz) * 0.6);
            S[j * n + i] *= 1 - ss(1.7, 2.9, Math.abs(v - 0.2));
          } // only what comes in through the mouth
      for (const [x, z, r, h, leafy] of casts) {
        if (!(h > 0)) continue;
        await rest();
        const len = Math.min(low ? 11 : 7.5, h / Math.max(tan, 0.08)),
          ex = -ux * len,
          ez = -uz * len,
          pad = r * 1.9 + 0.2,
          [i0, i1] = span(x, x + ex, pad),
          [j0, j1] = span(z, z + ez, pad);
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const px = (i + 0.5) * st - LAND / 2 - x,
              pz = (j + 0.5) * st - LAND / 2 - z,
              t = Math.max(0, Math.min(1, -(px * ux + pz * uz) / len)),
              e = Math.hypot(px + ux * len * t, pz + uz * len * t),
              R = leafy ? r * (1.02 - 0.92 * t) : r * (1 - 0.35 * t),
              soft = 0.1 + 0.3 * t;
            S[j * n + i] *= 1 - (leafy ? 0.8 : 0.94) * (1 - 0.35 * t) * (1 - ss(R - soft * 0.4, R + soft, e));
          }
      }
      return S;
    },
    land(S) {
      const d = new Uint8Array(n * n * 4),
        q = (v) => Math.max(0, Math.min(255, Math.round(((v / STEEP) * 0.5 + 0.5) * 255)));
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const o = (j + 1) * w + i + 1,
            m = j * n + i,
            k = m * 4;
          d[k] = q((H[o + 1] - H[o - 1]) / (2 * st));
          d[k + 1] = q((H[o + w] - H[o - w]) / (2 * st));
          d[k + 2] = S[m] * 255;
          d[k + 3] = 40 + A[m] * 215;
        }
      return tex(d);
    },
    single(S) {
      const d = new Uint8Array(n * n);
      for (let i = 0; i < d.length; i++) d[i] = S[i] * 255;
      return tex(d, true);
    },
  };
}
function crystal() {
  const g = new THREE.CylinderGeometry(0.42, 0.5, 0.78, 6, 1, true),
    c = new THREE.CylinderGeometry(0, 0.42, 0.34, 6, 1, true);
  g.translate(0, 0.39, 0);
  c.translate(0, 0.95, 0);
  const m = merge([g.toNonIndexed(), c.toNonIndexed()], true),
    p = m.attributes.position,
    a = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) a[i] = p.getY(i) / 1.12;
  m.setAttribute('ao', new THREE.BufferAttribute(a, 1));
  return m;
}
function shroom() {
  const cap = new THREE.SphereGeometry(0.42, 18, 8, 0, 6.283, 0, 1.7);
  cap.scale(1, 0.72, 1);
  cap.translate(0, 0.72, 0);
  const st = new THREE.CylinderGeometry(0.07, 0.11, 0.8, 8, 1, true);
  st.translate(0, 0.38, 0);
  return withAO(merge([cap.toNonIndexed(), st.toNonIndexed()], false), 0.6);
}
export function leafGeo(right = false) {
  const g = new THREE.PlaneGeometry(1, 1, 6, 6);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position,
    u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    p.setY(i, 0.55 * x * x + 0.3 * z * z + 0.1 * Math.sin(x * 7) * z);
    u.setXY(i, (right ? 0.5 : 0) + (1 - u.getX(i)) * 0.5, 1 - u.getY(i));
  }
  g.computeVertexNormals();
  return withAO(g);
}
function tent() {
  const seg = 48,
    prof = [
      [1.0, 0],
      [0.985, 0.16],
      [0.96, 0.33],
      [0.93, 0.36],
      [0.72, 0.52],
      [0.5, 0.7],
      [0.29, 0.9],
      [0.12, 1.12],
      [0.03, 1.27],
      [0.0, 1.29],
    ],
    P = [],
    U = [],
    I = [];
  prof.forEach(([r, y], j) => {
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * 6.283185,
        sc = 1 - (y > 0.34 && y < 1.2 ? 0.045 * Math.abs(Math.sin(a * 5)) : 0),
        k = r * sc;
      P.push(Math.sin(a) * k, y - (y > 0.34 && y < 1.2 ? 0.02 * Math.abs(Math.sin(a * 5)) : 0), Math.cos(a) * k);
      U.push(i / seg, y / 1.29);
    }
  });
  for (let j = 0; j < prof.length - 1; j++)
    for (let i = 0; i < seg; i++) {
      const o = j * (seg + 1) + i;
      I.push(o, o + 1, o + seg + 1, o + 1, o + seg + 2, o + seg + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return withAO(g);
}
function pennants() {
  // `ao` carries how far a point hangs below the cord
  const P = [],
    U = [],
    A = [],
    I = [];
  let c = 0;
  const quad = (pts, uv, hang) => {
    pts.forEach((p, i) => {
      P.push(...p);
      U.push(...uv[i]);
      A.push(1 - hang[i]);
    });
  };
  for (const [a, b, n] of [
    [[-13, 2.7, -6], [2, 1.3, -9.4], 21],
    [[2, 1.3, -9.4], [13, 3.5, -5], 17],
    [[-9, 4.6, -9], [9.5, 4.2, -8.4], 24],
  ]) {
    const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 3.0 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < n * 2; i++) {
      const p = at(i / (n * 2)),
        q = at((i + 1) / (n * 2));
      quad(
        [
          [p[0], p[1] + 0.012, p[2]],
          [q[0], q[1] + 0.012, q[2]],
          [q[0], q[1] - 0.012, q[2]],
          [p[0], p[1] - 0.012, p[2]],
        ],
        [
          [0.99, 0.02],
          [0.99, 0.02],
          [0.99, 0.02],
          [0.99, 0.02],
        ],
        [0, 0, 0, 0],
      );
      I.push(c, c + 1, c + 2, c, c + 2, c + 3);
      c += 4;
    }
    for (let i = 0; i < n; i++) {
      const w = 0.4 / n,
        t = (i + 0.5) / n,
        h = 0.34 + 0.1 * hsh(i, 3, 9),
        col = i % 5,
        seg = 4;
      for (let k = 0; k <= seg; k++) {
        const v = k / seg;
        for (const s of [-1, 1]) {
          const p = at(t + s * w * (1 - 0.1 * v));
          P.push(p[0] + v * (hsh(i, 5, 9) - 0.5) * 0.08, p[1] - v * h, p[2]);
          U.push((col + (s < 0 ? 0.06 : 0.94)) / 5, 0.06 + 0.88 * v);
          A.push(1 - v);
        }
        if (k < seg) {
          const o = c + k * 2;
          I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
        }
      }
      c += (seg + 1) * 2;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('ao', new THREE.Float32BufferAttribute(A, 1));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
/** Five cloths, each with a faint block print and a hem. */
function flagTex() {
  const W = 320,
    H = 64,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    cols = ['#2f5fa8', '#d9d6cb', '#a8352f', '#2f7d4a', '#cf9f3a'];
  cols.forEach((k, i) => {
    g.fillStyle = k;
    g.fillRect(i * 64, 0, 64, H);
    g.fillStyle = 'rgba(20,14,10,.34)';
    for (let y = 12; y < 54; y += 6)
      for (let x = 8; x < 56; x += 3) if (hsh(x + i * 91, y, 4) > 0.42) g.fillRect(i * 64 + x, y, 2, 3);
    g.strokeStyle = 'rgba(20,14,10,.30)';
    g.lineWidth = 2;
    g.strokeRect(i * 64 + 5, 7, 54, 50);
    g.fillStyle = 'rgba(0,0,0,.28)';
    g.fillRect(i * 64, 0, 64, 4);
  });
  g.fillStyle = '#17120e';
  g.fillRect(W - 4, 0, 4, 3);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function merge(list, flat) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const P = new Float32Array(n * 3),
    N = new Float32Array(n * 3),
    U = new Float32Array(n * 2);
  let o = 0;
  for (const g of list) {
    P.set(g.attributes.position.array, o * 3);
    N.set(g.attributes.normal.array, o * 3);
    U.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (flat) g.computeVertexNormals();
  return g;
}
export { withAO };
