// relief.js — the lie of the land around the fire. Shared by the WebGL set and the CPU renderer.
export const hsh = (x, y, s) => {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
export const vn = (x, y, s) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    a = x - i,
    b = y - j,
    u = a * a * (3 - 2 * a),
    v = b * b * (3 - 2 * b);
  return (hsh(i, j, s) * (1 - u) + hsh(i + 1, j, s) * u) * (1 - v) + (hsh(i, j + 1, s) * (1 - u) + hsh(i + 1, j + 1, s) * u) * v;
};
export const ss = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const HILL = {
  pine: 0.55,
  snow: 0.55,
  stone: 0.45,
  dunes: 0.5,
  coast: 0.6,
  cave: 0.35,
  autumn: 0.6,
  jungle: 0.7,
  peak: 1.0,
  camp: 0.25,
};
/** Wind-built ridges: a long rise on the windward side, a rounded crest, a short steep fall behind it. `w` runs downwind in ridge lengths. */
const ridge = (w, up) => {
  w -= Math.floor(w);
  const q = w < up ? w / up : 1 - (w - up) / (1 - up);
  return w < up ? q * q * (2.2 - 1.2 * q) : q * q * (3 - 2 * q);
};
/** Ground height outside the coal bed, at distance `r` from the middle. */
export function reliefY(id, x, z, r = Math.hypot(x, z)) {
  let h = 0.055 + (vn(x * 1.1 + 40, z * 1.1 + 40, 3) - 0.5) * 0.05 * ss(3.9, 5, r);
  const k = ss(5.4, 13, r);
  h +=
    k *
    HILL[id] *
    (1 - 0.62 * ss(0.35, 0.9, -z / Math.max(r, 1))) *
    ((vn(x * 0.23 + 9, z * 0.23 + 9, 7) - 0.25) * 1.9 + (vn(x * 0.6 + 3, z * 0.6 + 9, 8) - 0.5) * 0.5);
  const ahead = -z / Math.max(r, 1);
  if (id === 'dunes') {
    // long crests lie across the wind, each one swelling and dying out along its length
    const u = x * 0.97 - z * 0.24,
      v = x * 0.24 + z * 0.97,
      bend = 1.5 * Math.sin(v * 0.21 + 0.6) + 2.6 * (vn(v * 0.1 + 7, u * 0.05 + 2, 12) - 0.5),
      a = ridge((u + bend) / 9.5 + 0.18, 0.72),
      b = ridge((u * 0.9 + v * 0.35 + bend * 0.6) / 5.2 + 0.4, 0.7);
    h +=
      ss(5.0, 10.5, r) * (1 - 0.3 * ss(0.5, 0.95, ahead)) * (a * (1.25 + 2.3 * vn(v * 0.13 + 3, u * 0.06 + 8, 15)) + b * 0.34) -
      0.1 * ss(5, 8, r);
  }
  if (id === 'snow') {
    // drifts: soft shoulders by the fire, wind-carved waves with lips behind them
    const u = x * 0.8 + z * 0.6,
      v = z * 0.8 - x * 0.6,
      bend = 1.1 * Math.sin(v * 0.33) + 2.0 * (vn(v * 0.17 + 4, u * 0.09 + 6, 17) - 0.5),
      a = ridge((u + bend) / 6.4 + 0.1, 0.66),
      low = 1 - 0.45 * ss(0.45, 0.95, ahead);
    h +=
      0.34 * ss(4.75, 5.9, r) * (0.7 + 0.6 * vn(x * 0.9 + 4, z * 0.9, 5)) +
      ss(5.2, 8.2, r) * low * (a * (0.55 + 1.15 * vn(v * 0.22 + 9, u * 0.12 + 1, 18)) + 0.26 * ridge((v + bend) / 2.7, 0.6));
  }
  if (id === 'coast')
    h -= ss(4.9, 8.6, r) * ss(-0.1, 0.42, ahead + 0.16 * (vn(x * 0.3 + 8, z * 0.3 + 2, 19) - 0.5)) * (0.46 + 1.1 * ss(6, 14, r));
  if (id === 'peak') h -= ss(9, 20, r) * 4.5;
  return h;
}
/** Low suns and moons: compass angle, height, how much the backdrop hides them, radius (all in degrees) and colour. */
export const DISC = {
  pine: [5, 6.4, 1, 1.7, [0.55, 0.95, 0.95]],
  dunes: [7, 3.4, 0, 2.3, [0.86, 0.25, 0.085]],
  coast: [-7, 7.5, 1, 1.6, [0.8, 1.0, 1.1]],
  autumn: [2, 5.0, 1, 1.7, [1.02, 0.4, 0.1]],
};
/** The festival's big wheel (x, y, z, radius) and the lighthouse lamp (x, y, z). */
export const WHEEL = [1.7, 5.3, -36, 4.5],
  LAMP = [-5.4, 4.27, -25];
