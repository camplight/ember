# The same summits at sunrise: only the high snow is in the sun, the valleys and the sea of cloud are still blue.
import numpy as np, math, time
from numba import njit, prange
from peaks import H, cloud, vn
@njit(parallel=True, fastmath=True)
def render(W, Hh, e0, e1, out):
    a0 = -51. * math.pi / 180; al = 9. * math.pi / 180; Lx = math.sin(a0) * math.cos(al); Ly = math.sin(al); Lz = -math.cos(a0) * math.cos(al)
    for py in prange(Hh):
        for px in range(W):
            r = g = b = 0.
            for sub in range(4):
                az = ((px + (sub % 2) * .5 + .25) / W) * 2 * math.pi; el = e1 + (e0 - e1) * ((py + (sub // 2) * .5 + .25) / Hh)
                dx = math.sin(az) * math.cos(el); dz = -math.cos(az) * math.cos(el); dy = math.sin(el); t = 3.; hit = False; cy = 1.35
                while t < 60.:
                    x = dx * t; z = dz * t; y = cy + dy * t
                    if y > 9. and dy > 0: break
                    hh = H(x, z, 7 if t < 25 else 5)
                    if y < hh: hit = True; break
                    t += max(.02, min(.6, (y - hh) * .35 + .004 * t))
                # sky: blue above, a rose band opposite the sun with the earth's shadow under it, gold around the sun
                ed = max(0., el * 180 / math.pi); toward = .5 + .5 * math.cos(az - a0); w = toward ** 3
                up = 1 - math.exp(-ed / 17.); sr = .62 + (.13 - .62) * up; sg = .52 + (.27 - .52) * up; sb = .62 + (.56 - .62) * up
                band = math.exp(-((ed - 9.) / 6.) ** 2); sr += .26 * band; sg += .08 * band; sb += .06 * band; shade = math.exp(-(ed / 4.) ** 2) * (1 - w); sr -= .20 * shade; sg -= .13 * shade; sb -= .04 * shade
                gl = w * math.exp(-ed / 11.); sr += .42 * gl; sg += .20 * gl; sb -= .16 * gl; md = max(0., dx * Lx + dy * Ly + dz * Lz); k = .9 * md ** 60 + .25 * md ** 12; sr += k; sg += k * .72; sb += k * .38
                cr, cg, cb = sr, sg, sb; tc = 1e9
                if dy < -.004: tc = (cy + .12) / -dy
                if hit and t < tc:
                    for q in range(5):
                        tm = t - .03; y = cy + dy * tm
                        if y < H(dx * tm, dz * tm, 8): t = tm
                    x = dx * t; z = dz * t; e = .012 + .0012 * t; hc = H(x, z, 9); nx = hc - H(x + e, z, 9); nz = hc - H(x, z + e, 9); ny = e; l = 1 / math.sqrt(nx * nx + ny * ny + nz * nz); nx *= l; ny *= l; nz *= l
                    dif = max(0., nx * Lx + ny * Ly + nz * Lz); sh = 1.; s = .05
                    while s < 9.:
                        yy = hc + Ly * s; q2 = (yy - H(x + Lx * s, z + Lz * s, 5)) / s
                        if q2 < 0: sh = 0.; break
                        sh = min(sh, 11 * q2); s += .12 + s * .13
                    snow = min(1., max(0., (ny - .36) * 4.6 + (vn(x * 5, z * 5) - .5) * .8)); rock = .16 + .16 * vn(x * 23, z * 23); alb = rock * (1 - snow) + .88 * snow; sun = min(1., dif * 1.35) * sh; low = min(1., max(0., (hc + .15) / 1.15)); low = low * low * (3 - 2 * low); sun *= .10 + .90 * low; hi = min(1., max(0., (hc + .6) * .42)); amb = .5 + .5 * ny
                    lr = alb * (sun * 1.95 + .085 * amb); lg = alb * (sun * (.42 + .22 * hi) + .140 * amb); lb = alb * (sun * (.13 + .15 * hi) + .34 * amb)
                    f = 1 - math.exp(-t * .009); fr = .50 + .34 * w; fg = .40 + .16 * w; fb = .62 - .10 * w; cr = lr * (1 - f) + fr * f; cg = lg * (1 - f) + fg * f; cb = lb * (1 - f) + fb * f
                elif tc < 1e8:
                    x = dx * tc; z = dz * tc; n = cloud(x * .5 + 1, z * .5); n2 = cloud(x * .5 + 1 + Lx * .22, z * .5 + Lz * .22); lit = min(1., max(0., .34 + (n - n2) * 4.6 + (n - .45) * 1.1))
                    lr = .24 + .78 * lit; lg = .29 + .42 * lit; lb = .46 + .28 * lit; f = 1 - math.exp(-tc * .030); fr = .60 + .30 * w; fg = .50 + .12 * w; fb = .64 - .10 * w; cr = lr * (1 - f) + fr * f; cg = lg * (1 - f) + fg * f; cb = lb * (1 - f) + fb * f
                r += cr; g += cg; b += cb
            out[py, px, 0] = r * .25; out[py, px, 1] = g * .25; out[py, px, 2] = b * .25
if __name__ == '__main__':
    W, Hh = 3072, 614; o = np.zeros((Hh, W, 3), np.float32); t = time.time(); render(W, Hh, math.radians(-14), math.radians(58), o); np.save('peaks_dawn.npy', o); print('peaks', round(time.time() - t), 's')
