# Sunrise backdrops from the same photographs, rolled and cropped exactly like the night ones, so the two can cross-fade.
# python3 dawn.py [scene...]   writes sky-sized webp files (square roots of linear light) and a contact sheet
import cv2, numpy as np, os, sys
import grade as G
from PIL import Image
W, H, E0, E1 = G.W, G.H, G.E0, G.E1; strip, lum, norm, elev, az = G.strip, G.lum, G.norm, G.elev, G.az
OUT = '/home/claude/ember/public/assets/'; rng = np.random.default_rng(5)
V = lambda *a: np.array(a, np.float32)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def ramp(x, stops):
    """Colour ramp over x. stops: [(x, (r, g, b)), ...]"""
    xs = [s[0] for s in stops]; return np.stack([np.interp(x[..., 0], xs, [s[1][k] for s in stops]) for k in range(3)], -1).astype(np.float32)
def off(a0): return np.abs((az() - a0 + 180) % 360 - 180)                                   # degrees away from the sun's side
def sky(a0, toward, away, reach=70):
    """Morning sky: one ramp of colours over height on the sun's side, another opposite."""
    e = np.broadcast_to(elev(), (H, W, 1)); k = np.exp(-(off(a0) / reach) ** 2); return ramp(e, toward) * k + ramp(e, away) * (1 - k)
def glow(a0, e0, sa, se): return np.exp(-(off(a0) / sa) ** 2 - ((elev() - e0) / se) ** 2)
def chroma(a, k): l = lum(a)[..., None]; return np.clip(l + (a - l) * k, 0, None)
def soft(a, k=1.0): return 1 - np.exp(-a * k)
def save(n, a):
    a = cv2.resize(np.clip(a, 0, 1.2).astype(np.float32), (2560, 512), interpolation=cv2.INTER_AREA); a = np.clip(a, 0, 1); im = (np.sqrt(a) * 255 + rng.random(a.shape) * .9).clip(0, 255).astype(np.uint8)
    Image.fromarray(im).save(f'{OUT}dawn_{n}.webp', quality=82, method=6); print(n, os.path.getsize(f'{OUT}dawn_{n}.webp') // 1024, 'KB', 'median', np.round(np.median(a.reshape(-1, 3), 0), 3)); return im
WARM = [(-14, (.42, .24, .14)), (0, (1.0, .60, .30)), (7, (1.0, .66, .40)), (16, (.80, .60, .50)), (30, (.44, .48, .60)), (58, (.17, .29, .52))]
COOL = [(-14, (.20, .18, .24)), (0, (.46, .38, .48)), (7, (.62, .46, .52)), (16, (.46, .42, .56)), (30, (.27, .35, .55)), (58, (.13, .24, .46))]

def pine():        # sun in the mist: gold near it, cool milk away from it, trunks brown against the light
    a = norm(strip('misty_pines', .03), 50, .30); l = lum(a)[..., None]; m = np.clip(l * 1.9, 0, 1.25) ** 1.35
    s = sky(6, [(-14, (.50, .28, .15)), (0, (1.0, .57, .29)), (9, (1.0, .60, .37)), (19, (.86, .60, .52)), (32, (.60, .57, .63)), (58, (.36, .47, .62))], [(-14, (.16, .20, .19)), (0, (.40, .46, .46)), (12, (.46, .52, .54)), (30, (.36, .46, .52)), (58, (.24, .36, .46))], 55)
    c = s * m * .80; wood = chroma(a, 1.7) * V(1.10, .86, .62) * .16; c += wood * (1 - np.clip(m, 0, 1)); c += glow(6, 7, 13, 11) * V(.55, .34, .14) * np.clip(m, 0, 1); return save('pine', c)
def snow():        # rose on the snow, blue in its shade
    a = norm(strip('snowy_forest_path_01', -.12), 50, .26); l = lum(a)[..., None]; blue = np.clip((a[..., 2] - a[..., 0])[..., None] * 2.6 - .10, 0, 1) * ss(-2, 5, elev())
    s = sky(14, [(-14, (.9, .6, .5)), (0, (1.0, .66, .44)), (9, (.96, .66, .54)), (24, (.62, .58, .70)), (58, (.24, .38, .66))], [(-14, (.5, .45, .6)), (0, (.60, .50, .64)), (9, (.60, .54, .70)), (24, (.38, .48, .72)), (58, (.18, .32, .62))], 60)
    k = np.exp(-(off(14) / 75) ** 2); body = soft(chroma(a, .55), 2.1) * (V(.98, .70, .62) * k + V(.52, .60, .84) * (1 - k)) * .82; c = body * (1 - blue) + s * blue * .74 * np.clip(.55 + l * 1.4, 0, 1.15); c += glow(14, 5, 12, 9) * V(.50, .28, .14) * np.clip(l * 2.2, 0, 1); return save('snow', c)
def stone():       # a clear cold sunrise behind black ridges
    a = norm(strip('rogland_clear_night', -.02), 50, .22); b = cv2.GaussianBlur(a, (0, 0), 5); e = elev(); r = b[..., 0] / (b[..., 2] + 1e-4); lb = lum(b); land = np.zeros((H, W), np.float32)
    med = cv2.medianBlur((np.clip(lum(np.minimum(a, .6)), 0, 1) * 255).astype(np.uint8), 9).astype(np.float32) / 255; grad = ss(.155, .10, cv2.GaussianBlur(med, (0, 0), 1.5)); y0 = int((E1 - 21) / (E1 - E0) * H)
    # walk down each column: everything below the first solid dark run is ridge
    for x in range(W):
        col = grad[:, x]; run = 0; top = H
        for y in range(y0, H):
            run = run + 1 if col[y] > .5 else 0
            if run > 7: top = y - 7; break
        land[top:, x] = 1
    land = cv2.GaussianBlur(land, (0, 0), 1.1)[..., None]; s = sky(-3, [(-14, (.7, .36, .16)), (0, (1.0, .52, .20)), (4, (1.0, .57, .30)), (9, (.88, .53, .42)), (15, (.60, .48, .57)), (24, (.32, .41, .63)), (58, (.09, .21, .46))], [(-14, (.2, .2, .3)), (0, (.42, .36, .50)), (6, (.52, .42, .54)), (14, (.40, .40, .58)), (28, (.22, .33, .56)), (58, (.08, .18, .40))], 62)
    streak = cv2.GaussianBlur(rng.random((H, W)).astype(np.float32), (0, 0), sigmaX=90, sigmaY=3.2); streak = (streak - streak.mean()) / streak.std(); cl = ss(.5, 2.0, streak)[..., None] * np.exp(-((e - 9) / 7.) ** 2); k = np.exp(-(off(-3) / 70) ** 2); s = s * .86 + cl * (V(1.0, .46, .22) * k + V(.50, .34, .42) * (1 - k)) * .42
    rock = soft(chroma(a, 1.3), 1.3) * (V(.30, .19, .15) * k + V(.12, .13, .20) * (1 - k)) * .8; c = s * (1 - land) + rock * land; c += glow(-3, 2, 16, 7) * V(.55, .26, .08) * (1 - land); return save('stone', c)
def dunes():       # gold low down, rose above, clear blue overhead
    a = norm(strip('qwantani_dusk_2', .06), 60, .30); l = lum(a)[..., None]; e = elev(); s = sky(7, [(-14, (.7, .42, .22)), (0, (1.0, .56, .24)), (4, (1.0, .58, .33)), (9, (.95, .54, .47)), (15, (.72, .50, .62)), (24, (.40, .45, .70)), (58, (.13, .29, .58))], [(-14, (.32, .24, .28)), (0, (.58, .44, .50)), (6, (.68, .50, .54)), (15, (.52, .47, .60)), (30, (.30, .40, .62)), (58, (.11, .24, .52))], 66)
    d = np.clip(l / cv2.GaussianBlur(l[..., 0], (0, 0), 60)[..., None], .5, 1.5) ** 1.5; land = ss(.8, -.8, e); c = s * .84 * np.minimum(d, 1.12); k = np.exp(-(off(7) / 60) ** 2); far = V(.52, .27, .18) * k + V(.36, .22, .24) * (1 - k); c = c * (1 - land) + (soft(chroma(a, 1.2), 1.5) * V(.78, .46, .30) * .30 + far * .62) * land; c += glow(7, 3, 18, 7) * V(.34, .14, .04); return save('dunes', c)
def coast():       # the storm breaks: gold under the clouds
    a = norm(strip('ingwe_beach_dusk_2', -.19), 50, .24); l = lum(a); e = elev(); low = cv2.GaussianBlur(l, (0, 0), 70); t = np.clip((l / (low + 1e-3) * .5 - .5) * 1.5 + .5, 0, 1)[..., None]; k = np.exp(-(off(9) / 80) ** 2) * ss(17, 1, e)
    hi = V(1.0, .60, .28) * k + V(.60, .60, .80) * (1 - k); mid = V(.74, .34, .20) * k + V(.30, .33, .45) * (1 - k); lo = V(.25, .14, .16) * k + V(.085, .115, .18) * (1 - k); c = np.where(t < .5, lo + (mid - lo) * np.clip(t / .5, 0, 1) ** 1.1, mid + (hi - mid) * np.clip((t - .5) / .5, 0, 1) ** .9); gap = ss(5.5, .6, e) * ss(-1.5, .2, e); c = c * (1 - gap * .75) + (V(1.0, .66, .34) * k + V(.60, .50, .52) * (1 - k)) * gap * .75
    c += glow(9, 3, 15, 6) * V(.60, .32, .10); land = ss(.12, -.12, e); k = np.exp(-(off(9) / 46) ** 2); rip = cv2.GaussianBlur(rng.random((H, W)).astype(np.float32), (0, 0), sigmaX=9, sigmaY=.8); rip = ((rip - rip.mean()) / rip.std())[..., None]
    sea = V(.46, .33, .29) * k + V(.25, .27, .36) * (1 - k); sea = sea * (1 + .10 * rip) + V(.60, .36, .16) * np.exp(-(off(9) / 9) ** 2) * np.clip(rip - .7, 0, 1) * .5; c = c * (1 - land) + sea * land; return save('coast', c * .92)
def cave():        # daylight finds the way in
    a = norm(strip('small_cave', .0536), 45, .20); l = lum(a)[..., None]; hole = cv2.GaussianBlur(np.clip((lum(a) - 1.2) / 1.5, 0, 1), (0, 0), 2)[..., None]; near = cv2.GaussianBlur(hole[..., 0], (0, 0), 90)[..., None] * 2.6
    # the valley outside: two lines of hills in the morning haze
    x = np.arange(W, dtype=np.float32)[None, :, None] / W * 2 * np.pi; line = lambda f, p: sum(np.sin(x * k * f + p * k * 1.7) / k for k in (1, 2, 3, 5, 8, 13)); e = elev()
    out = ramp(np.broadcast_to(e, (H, W, 1)), [(-14, (.80, .44, .20)), (0, (1.0, .60, .30)), (6, (1.0, .66, .40)), (13, (.93, .66, .55)), (24, (.66, .62, .74)), (58, (.40, .52, .78))]); out = out + glow(15, 5, 12, 9) * V(.30, .18, .06)
    for f, p, h, am, col in [(9, 1.3, 2.6, 1.1, (.83, .50, .36)), (7, 4.1, .9, 1.0, (.55, .33, .28))]: m = ss(-.12, .12, h + am * line(f, p) - e); out = out * (1 - m) + V(*col) * (1 + .22 * np.clip((1.5 - e) / 4, 0, 1)) * m
    rock = soft(chroma(np.minimum(a, 1.4), .85), 1.5) * (V(.30, .27, .30) + V(.75, .46, .22) * np.clip(near, 0, 1)); twig = ss(.30, .75, cv2.GaussianBlur(hole[..., 0], (0, 0), 11))[..., None] * (1 - hole); c = rock * (1 - hole) * (1 - .78 * twig) + hole * out
    for x, y, s, col in [(-30, 4, 13, (.02, .15, .19)), (52, 3, 13, (.11, .04, .19)), (140, 5, 16, (.02, .13, .17)), (-130, 7, 16, (.09, .05, .18))]: c += G.disc(x, y, s) * np.array(col) * np.clip(l * 2.2 + .08, 0, 1) * (1 - hole)
    return save('cave', c)
def autumn():      # the photograph was taken at this very hour
    a = norm(strip('autumn_forest_04', .09), 50, .26); l = lum(a)[..., None]; e = elev(); blue = np.clip((a[..., 2] - a[..., 0])[..., None] * 3.0, 0, 1); s = sky(2, [(-14, (.9, .5, .2)), (0, (1.0, .55, .25)), (6, (1.0, .58, .34)), (12, (.93, .57, .49)), (20, (.62, .55, .72)), (58, (.26, .42, .70))], [(-14, (.4, .4, .5)), (0, (.66, .56, .58)), (9, (.60, .56, .66)), (22, (.42, .50, .70)), (58, (.18, .34, .62))], 58)
    k = np.exp(-(off(2) / 80) ** 2); body = soft(chroma(a, 1.35), 1.9) * (V(1.0, .72, .46) * k + V(.72, .62, .60) * (1 - k)) * .78; c = body * (1 - blue * .88) + s * blue * .82; c += glow(2, 5, 13, 9) * V(.60, .36, .14) * np.clip(l * 2.2, 0, 1); return save('autumn', c)
def jungle():      # green glass, gold where the sun gets through
    a = norm(strip('rainforest_trail', .02), 50, .24); l = lum(a)[..., None]; k = np.exp(-(off(-14) / 70) ** 2); open_ = ss(.55, 1.6, l); leaf = soft(chroma(np.minimum(a, 2.4), 1.20), 1.55) * (V(.98, .80, .40) * k + V(.50, .68, .46) * (1 - k)) * .66; s = sky(-14, [(-14, (.6, .6, .3)), (0, (1.0, .84, .52)), (20, (1.0, .88, .62)), (58, (.72, .86, .80))], [(-14, (.3, .5, .4)), (0, (.62, .76, .62)), (20, (.66, .82, .72)), (58, (.56, .76, .78))], 70)
    c = leaf * (1 - open_) + s * open_ * .92; mist = np.exp(-((elev() + 1) / 9.) ** 2) * .30; c = c * (1 - mist) + (V(.86, .74, .44) * k + V(.42, .58, .48) * (1 - k)) * mist * .8; return save('jungle', c)
def peak():
    p = np.load('peaks_dawn.npy'); p = np.roll(p, W // 2, 1); p = np.roll(p, -round(98.015625 / 360 * W), 1); return save('peak', chroma(soft(p, 1.05), 1.30))
if __name__ == '__main__':
    want = sys.argv[1:]; ims = []
    for f in [pine, snow, stone, dunes, coast, cave, autumn, jungle, peak]:
        if want and f.__name__ not in want: continue
        if f is peak and not os.path.exists('peaks_dawn.npy'): continue
        ims.append(cv2.resize(f(), (1900, 380), interpolation=cv2.INTER_AREA))
    Image.fromarray(np.concatenate(ims)).save('/tmp/zz.jpg', quality=88)
