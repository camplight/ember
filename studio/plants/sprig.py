# Foliage atlas, 1024x512 with alpha: a fir branch on the left, a broad rainforest leaf on the right. Both grow from the bottom edge upward.
import math, random, sys
import numpy as np, cv2
try: import cairocffi as cairo
except ImportError: import cairo
from PIL import Image
W, H = 1024, 512; K = 2; S = cairo.ImageSurface(cairo.FORMAT_ARGB32, W*K, H*K); c = cairo.Context(S); c.scale(K, K); R = random.Random(5)
def line(x0, y0, x1, y1, w, col): c.set_source_rgba(*col, 1); c.set_line_width(w); c.set_line_cap(cairo.LINE_CAP_ROUND); c.move_to(x0, y0); c.line_to(x1, y1); c.stroke()
def needles(x0, y0, ang, L, size, dens):
    n = int(L * dens)
    for i in range(n):
        t = i / n; x = x0 + math.cos(ang) * L * t; y = y0 + math.sin(ang) * L * t; s = size * (1 - .45 * t) * R.uniform(.75, 1.15)
        for side in (-1, 1):
            a = ang + side * R.uniform(.55, 1.05); g = R.uniform(.62, 1.15); tip = t > .80
            col = (.20*g, .34*g, .20*g) if not tip else (.235*g, .385*g, .215*g); line(x, y, x + math.cos(a) * s, y + math.sin(a) * s, R.uniform(1.5, 2.5), col)
    for k in range(5): a = ang + (k - 2) * .28; line(x0 + math.cos(ang)*L*.97, y0 + math.sin(ang)*L*.97, x0 + math.cos(ang)*(L*.97) + math.cos(a)*size*.7, y0 + math.sin(ang)*(L*.97) + math.sin(a)*size*.7, 2, (.25, .40, .22))
# fir: a stem with side twigs that shorten toward the tip
cx, base, top = 256, 506, 26
twigs = []
for i in range(17):
    t = .05 + i / 17 * .90; L = 208 * (1 - t) ** .72 * R.uniform(.86, 1.08) + 12
    for side in (-1, 1): twigs.append((t + (0 if side < 0 else .024), side, L * R.uniform(.88, 1.06)))
for t, side, L in twigs:
    y = base + (top - base) * t; a = -math.pi / 2 + side * (1.12 - .36 * t); x = cx + math.sin(t * 5) * 3
    line(x, y, x + math.cos(a) * L * .9, y + math.sin(a) * L * .9, 3.0, (.22, .15, .10)); needles(x, y, a, L, 23, .30)
    for q in (.42, .68):
        if L > 90: xx = x + math.cos(a) * L * q; yy = y + math.sin(a) * L * q; needles(xx, yy, a - side * .62, L * .34, 18, .32)
line(cx, base, cx, top + 20, 5.5, (.24, .16, .10)); needles(cx, base - 10, -math.pi / 2, base - top - 14, 24, .30)
c.set_source_rgba(.27, .185, .12, 1); c.rectangle(0, H - 26, 26, 26); c.fill()                      # bark swatch for trunks
# broad leaf
ox = 768
def edge(t): return 178 * math.sin(math.pi * min(1, t * 1.02) ** .62) ** .82 * (1 - .10 * t)
pts = [(t / 60, edge(t / 60)) for t in range(61)]
c.move_to(ox, 500)
for t, w in pts: c.line_to(ox + w * (1 + .02 * math.sin(t * 40)), 492 - 478 * t)
for t, w in reversed(pts): c.line_to(ox - w * (1 + .02 * math.sin(t * 37 + 1)), 492 - 478 * t)
c.close_path(); g = cairo.LinearGradient(ox - 180, 0, ox + 180, 0); g.add_color_stop_rgb(0, .16, .33, .13); g.add_color_stop_rgb(.48, .22, .44, .16); g.add_color_stop_rgb(.52, .12, .27, .10); g.add_color_stop_rgb(1, .18, .38, .14); c.set_source(g); c.fill()
for i in range(30):
    t = .03 + i / 30 * .92; y = 492 - 478 * t
    for side in (-1, 1):
        w = edge(min(1, t + .10)) * 1.02; g = R.uniform(.9, 1.25); c.set_source_rgba(.33*g, .52*g, .24*g, .75); c.set_line_width(1.7); c.move_to(ox, y); c.curve_to(ox + side * w * .4, y - 14, ox + side * w * .8, y - 34, ox + side * w * .98, y - 52); c.stroke()
        c.set_source_rgba(.06, .15, .05, .35); c.set_line_width(5); c.move_to(ox, y + 6); c.curve_to(ox + side * w * .4, y - 8, ox + side * w * .8, y - 28, ox + side * w * .98, y - 46); c.stroke()
line(ox, 505, ox, 20, 6, (.40, .58, .28))
a = np.frombuffer(S.get_data(), np.uint8).reshape(H*K, W*K, 4)[..., [2, 1, 0, 3]].astype(np.float32) / 255; a[..., :3] = np.where(a[..., 3:] > .003, a[..., :3] / np.maximum(a[..., 3:], .003), 0)
# rips where the wind has split the broad leaf along its veins
rr = np.random.default_rng(3); yy, xx = np.mgrid[0:H*K, 0:W*K].astype(np.float32); m = a[..., 3].copy()
for i in range(9):
    side = 1 if i % 2 else -1; t = rr.uniform(.12, .85); y0 = (492 - 478 * t) * K; L = edge(t) * K; f = np.clip(side * (xx - ox * K) / L, 0, 2); yv = y0 - 52 * K * f ** 1.4; wd = np.clip((f - .42) / .58, 0, 1) * rr.uniform(5, 12) * K; m = np.where((np.abs(yy - yv) < wd) & (side * (xx - ox * K) > 0), 0, m)
a[..., 3] = np.where(xx > 512 * K, m, a[..., 3]); a = cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA)
# spread colour into the empty pixels so mipmaps never pick up black
rgb = a[..., :3] * a[..., 3:]; al = a[..., 3].copy(); out = a[..., :3].copy()
for s in (2, 4, 8, 16, 32, 64): b = cv2.GaussianBlur(rgb, (0, 0), s); w = cv2.GaussianBlur(al, (0, 0), s)[..., None]; out = np.where((a[..., 3:] < .02) & (out.sum(-1, keepdims=True) < .02) & (w > 1e-3), b / np.maximum(w, 1e-3), out)
res = np.dstack([np.clip(out, 0, 1), a[..., 3]]); im = Image.fromarray((res * 255 + .5).astype(np.uint8), 'RGBA'); im.save(sys.argv[1] if len(sys.argv) > 1 else '/home/claude/ember/public/assets/p_sprig.webp', quality=88, method=6, exact=True)
bg = Image.new('RGBA', im.size, (90, 100, 104, 255)); bg.alpha_composite(im); bg.convert('RGB').save('/tmp/zz.jpg', quality=90)
