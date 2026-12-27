// A graphics driver with no mercy: everything GLSL leaves undefined comes back as NaN, the way some phone chips do it.
// window.__strict = 'pow' | 'all'
(() => {
  const mode = window.__strict;
  if (!mode) return;
  const P = WebGL2RenderingContext.prototype,
    src = P.shaderSource;
  const one = (n, body) =>
    `float ${n}(float x){ ${body} } vec2 ${n}(vec2 v){ return vec2(${n}(v.x),${n}(v.y)); } vec3 ${n}(vec3 v){ return vec3(${n}(v.x),${n}(v.y),${n}(v.z)); } vec4 ${n}(vec4 v){ return vec4(${n}(v.x),${n}(v.y),${n}(v.z),${n}(v.w)); }\n`;
  const lib =
    `float zNaN(){ return uintBitsToFloat(0x7fc00000u); }
float zpow(float x,float y){ return (x<0.||(x==0.&&y<=0.))?zNaN():pow(x,y); } vec2 zpow(vec2 a,vec2 b){ return vec2(zpow(a.x,b.x),zpow(a.y,b.y)); } vec3 zpow(vec3 a,vec3 b){ return vec3(zpow(a.x,b.x),zpow(a.y,b.y),zpow(a.z,b.z)); }
float zsmoothstep(float a,float b,float x){ return a>=b?zNaN():smoothstep(a,b,x); } vec3 zsmoothstep(vec3 a,vec3 b,vec3 x){ return vec3(zsmoothstep(a.x,b.x,x.x),zsmoothstep(a.y,b.y,x.y),zsmoothstep(a.z,b.z,x.z)); }
vec2 znormalize(vec2 v){ return dot(v,v)==0.?vec2(zNaN()):normalize(v); } vec3 znormalize(vec3 v){ return dot(v,v)==0.?vec3(zNaN()):normalize(v); }
float zatan(float y,float x){ return (x==0.&&y==0.)?zNaN():atan(y,x); }
` +
    one('zsqrt', 'return x<0.?zNaN():sqrt(x);') +
    one('zinversesqrt', 'return x<=0.?zNaN():inversesqrt(x);') +
    one('zasin', 'return abs(x)>1.?zNaN():asin(x);') +
    one('zlog', 'return x<=0.?zNaN():log(x);');
  P.shaderSource = function (sh, s) {
    const names = mode === 'pow' ? ['pow'] : ['pow', 'smoothstep', 'normalize', 'atan', 'sqrt', 'inversesqrt', 'asin', 'log'];
    let t = s;
    for (const n of names) t = t.replace(new RegExp(`\\b${n}\\(`, 'g'), `z${n}(`);
    const m = t.match(/^\s*#version[^\n]*\n/);
    const head = m ? m[0] : '';
    t = t.slice(head.length);
    return src.call(this, sh, head + 'precision highp float; precision highp int;\n' + lib + t);
  };
})();
