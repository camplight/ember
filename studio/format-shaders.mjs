// node studio/format-shaders.mjs public/js/gfx/*.js : lays out the GLSL inside template literals, one statement per line.
// It refuses to write a file if a single token of the shader would change.
import fs from 'node:fs';
const WIDE = 128, looksGLSL = (s) => /\b(void\s+main|gl_Position|gl_FragCoord|uniform\s+(sampler2D|float|vec[234]|mat[34]|int)|(float|vec[234])\s+\w+\s*\()/.test(s);
/** End index of a balanced ${…} starting at i (which points at '$'). */
function holeEnd(s, i) { let d = 0, q = null; for (let k = i + 1; k < s.length; k++) { const c = s[k]; if (q) { if (c === '\\') k++; else if (q === '`' && c === '$' && s[k + 1] === '{') k = holeEnd(s, k) - 1; else if (c === q) q = null; continue; } if (c === "'" || c === '"' || c === '`') q = c; else if (c === '{') d++; else if (c === '}') { if (--d === 0) return k + 1; } } throw new Error('unbalanced hole'); }
const toks = (s) => { const out = []; let i = 0; while (i < s.length) { const c = s[i]; if (c === '$' && s[i + 1] === '{') { const e = holeEnd(s, i); out.push({ k: 'hole', v: s.slice(i, e) }); i = e; } else if (c === '/' && s[i + 1] === '/') { let e = s.indexOf('\n', i); if (e < 0) e = s.length; out.push({ k: 'line', v: s.slice(i, e).trimEnd() }); i = e; } else if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i) + 2; out.push({ k: 'block', v: s.slice(i, e) }); i = e; } else if (c === '#' && /(^|\n)[ \t]*$/.test(s.slice(0, i))) { let e = s.indexOf('\n', i); if (e < 0) e = s.length; out.push({ k: 'pre', v: s.slice(i, e).trimEnd() }); i = e; } else if (/\s/.test(c)) { let e = i; while (e < s.length && /\s/.test(s[e])) e++; out.push({ k: 'ws', v: s.slice(i, e) }); i = e; } else { const m = /^(?:\d+\.?\d*(?:[eE][-+]?\d+)?[fuFU]?|\.\d+(?:[eE][-+]?\d+)?[fF]?|[A-Za-z_]\w*|<<=|>>=|[-+*\/%<>=!&|^]=|&&|\|\||\^\^|\+\+|--|<<|>>|[\s\S])/.exec(s.slice(i, i + 80)); out.push({ k: 't', v: m[0] }); i += m[0].length; } } return out; };
const sig = (s) => toks(s).filter((t) => t.k !== 'ws').map((t) => t.v);
/** Break one long statement at the shallowest commas or operators. */
function wrap(text, pad) {
  if (pad.length + text.length <= WIDE) return [pad + text]; const T = toks(text), pts = []; let d = 0, at = 0;
  T.forEach((t, i) => { const p = T[i - 1], prev = p?.k === 'ws' ? T[i - 2] : p; if (t.k === 't' && /^[)\]]$/.test(t.v)) d--; if (t.k === 't' && i && /^(\+|-|\*|\/|\?|:|&&|\|\|)$/.test(t.v) && prev && !/^[-+*\/%<>=!&|^?:,(\[]|=$|return$/.test(prev.v)) pts.push({ at, d: d * 2 + 1 + (/[*\/]/.test(t.v) ? 1 : 0) }); if (t.k === 't' && t.v === ',') pts.push({ at: at + 1, d: d * 2 }); if (t.k === 't' && /^[(\[]$/.test(t.v)) d++; at += t.v.length; });
  const out = []; let from = 0, ind = pad; while (ind.length + text.length - from > WIDE) { const room = from + WIDE - ind.length, can = pts.filter((p) => p.at > from + 24 && p.at <= room); if (!can.length) break; const low = Math.min(...can.map((p) => p.d)), best = can.filter((p) => p.d <= low + 1).pop(); out.push(ind + text.slice(from, best.at).trim()); from = best.at; while (text[from] === ' ') from++; ind = pad + '    '; }
  out.push(ind + text.slice(from).trim()); return out;
}
function layout(src) {
  const T = toks(src), root = { items: [] }, stack = [root]; let cur = '', par = 0; const top = () => stack[stack.length - 1], flush = (end = '') => { const s = cur.trim(); if (s || end) top().items.push({ s: s + end }); cur = ''; };
  for (const t of T) {
    if (t.k === 'ws') { if (par === 0 && cur.trim() === '' && (t.v.match(/\n/g) || []).length > 1) top().items.push({ gap: true }); else if (cur && !cur.endsWith(' ')) cur += ' '; }
    else if (t.k === 'line') { if (cur.trim()) { cur += t.v; flush(); top().items[top().items.length - 1].raw = true; } else { const last = top().items[top().items.length - 1]; top().items.push({ s: t.v, raw: true }); } }
    else if (t.k === 'pre') { flush(); top().items.push({ s: t.v, raw: true, pre: true }); }
    else if (t.v === '(' || t.v === '[') { par++; cur += t.v; } else if (t.v === ')' || t.v === ']') { par--; cur += t.v; }
    else if (t.v === ';' && par === 0) flush(';');
    else if (t.v === '{' && par === 0) { const n = { head: cur.trim(), items: [], tail: '' }; cur = ''; top().items.push(n); stack.push(n); }
    else if (t.v === '}' && par === 0) { flush(); stack.pop(); }
    else if (t.k === 'hole' && par === 0 && cur.trim() === '' && !/^\$\{\s*[\w.]+(\.toFixed\(\d\))?\s*\}$/.test(t.v)) top().items.push({ s: t.v });
    else cur += t.v;
  } flush();
  const one = (n) => { if (n.gap || n.raw) return null; if (n.s !== undefined) return n.s; const b = n.items.map(one); if (b.some((x) => x === null)) return null; return `${n.head}${n.head ? ' ' : ''}{ ${b.join(' ')}${b.length ? ' ' : ''}}`; };
  const out = [], emit = (n, pad) => {
    if (n.gap) { if (out.length && out[out.length - 1] !== '') out.push(''); return; } if (n.pre) { out.push(n.s); return; } if (n.s !== undefined) { if (n.raw) out.push(pad + n.s); else out.push(...wrap(n.s, pad)); return; }
    const s = one(n), small = s !== null && pad.length + s.length <= 118 && n.items.length <= 2 && !n.items.some((x) => x.head !== undefined); if (small) { out.push(pad + s); return; }
    const h = wrap(`${n.head}${n.head ? ' ' : ''}{`, pad); out.push(...h); n.items.forEach((x) => emit(x, pad + '  ')); out.push(pad + '}');
  }; root.items.forEach((x) => emit(x, '')); return out;
}
/** Walk the JS, find template literals that hold GLSL, and lay each out. */
function file(js) {
  let out = '', i = 0, q = null, n = 0; while (i < js.length) { const c = js[i]; if (c === '/' && js[i + 1] === '/') { const e = js.indexOf('\n', i); out += js.slice(i, e); i = e; continue; } if (c === '/' && js[i + 1] === '*') { const e = js.indexOf('*/', i) + 2; out += js.slice(i, e); i = e; continue; }
    if (c === "'" || c === '"') { let k = i + 1; while (js[k] !== c) { if (js[k] === '\\') k++; k++; } out += js.slice(i, k + 1); i = k + 1; continue; }
    if (c === '`') { let k = i + 1; while (js[k] !== '`') { if (js[k] === '\\') k++; else if (js[k] === '$' && js[k + 1] === '{') { k = holeEnd(js, k); continue; } k++; } const body = js.slice(i + 1, k); if (looksGLSL(body) && body.length > 130) { const L = layout(body), t = '\n' + L.join('\n') + '\n', a = sig(body), b = sig(t); if (a.length !== b.length || a.some((v, x) => v !== b[x])) { const x = a.findIndex((v, y) => v !== b[y]); throw new Error(`tokens changed near: ${a.slice(x - 4, x + 6).join(' ')}  |  ${b.slice(x - 4, x + 6).join(' ')}`); } out += '`' + t + '`'; n++; } else out += '`' + body + '`'; i = k + 1; continue; }
    if (c === '/' && /[(,=:[!&|?{};\n]\s*$/.test(out.slice(-20))) { let k = i + 1, cls = false; while (js[k] !== '/' || cls) { if (js[k] === '\\') k++; else if (js[k] === '[') cls = true; else if (js[k] === ']') cls = false; k++; } out += js.slice(i, k + 1); i = k + 1; continue; }
    out += c; i++; } return [out, n];
}
for (const f of process.argv.slice(2)) { const s = fs.readFileSync(f, 'utf8'), [t, n] = file(s); if (n && t !== s) fs.writeFileSync(f, t); console.log(f.split('/').pop(), n, 'shaders,', t.split('\n').length, 'lines, longest', Math.max(...t.split('\n').map((l) => l.length))); }
