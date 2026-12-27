# Backdrop for Festival Camp, 2560x512, 7.11 px per degree, horizon at y = 412. Colours are stored as square roots of linear light.
import sys, math, random, numpy as np, cv2
import cairocffi as cairo
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]; DAWN = 'dawn' in sys.argv[3:]; W, H, PX, HZ = 2560, 512, 2560 / 360, 58 / 72 * 512; R = random.Random(11); N = np.random.default_rng(11)
old = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255; old = old * old
el = 58 - np.arange(H, dtype=np.float32)[:, None] / H * 72; az = (np.arange(W, dtype=np.float32)[None] / W - .5) * 360
def mix(a, b, t): t = np.clip(t, 0, 1)[..., None]; return np.array(a, np.float32) * (1 - t) + np.array(b, np.float32) * t
sky = mix((.056, .026, .062), (.022, .017, .052), (np.clip(el, 0, 60) / 34) ** .75)
def glow(a0, e0, sa, se, col): d = (az - a0 + 180) % 360 - 180; return np.exp(-(d / sa) ** 2 - ((el - e0) / se) ** 2)[..., None] * np.array(col, np.float32)
if DAWN:
    d0 = np.abs((az - 3 + 180) % 360 - 180); kk = np.exp(-(d0 / 66) ** 2)[..., None]; rampc = lambda st: np.stack([np.interp(np.broadcast_to(el, (H, W)), [q[0] for q in st], [q[1][c] for q in st]) for c in range(3)], -1).astype(np.float32)
    sky = rampc([(-14, (.7, .4, .2)), (0, (1.0, .60, .30)), (5, (1.0, .62, .42)), (10, (.92, .56, .53)), (16, (.66, .50, .64)), (25, (.40, .44, .70)), (58, (.17, .28, .56))]) * kk + rampc([(-14, (.3, .26, .3)), (0, (.62, .48, .56)), (7, (.70, .50, .60)), (16, (.54, .46, .64)), (30, (.32, .38, .62)), (58, (.13, .22, .48))]) * (1 - kk)
    wisp = cv2.GaussianBlur(N.random((H, W)).astype(np.float32), (0, 0), sigmaX=70, sigmaY=4); wisp = (wisp - wisp.mean()) / wisp.std(); wisp = np.clip((wisp - .4) / 1.8, 0, 1)[..., None] * np.exp(-((el - 13) / 9.) ** 2)[..., None]; sky = sky * .92 + wisp * (np.array([1.0, .56, .40], np.float32) * kk + np.array([.60, .42, .52], np.float32) * (1 - kk)) * .34
lin = np.broadcast_to(sky, (H, W, 3)).copy()
if not DAWN: lin += glow(4, -1, 46, 11, (.105, .038, .050)) + glow(-74, 0, 30, 14, (.060, .012, .080)) + glow(128, 0, 34, 10, (.080, .036, .022)) + glow(-150, 0, 40, 8, (.040, .018, .040))
# stars and the Milky Way come from the photograph
hp = np.clip(old - cv2.GaussianBlur(old, (0, 0), 3) , 0, 1); keep = np.clip((el - 8) / 10, 0, 1)[..., None] * (0 if DAWN else 1); lin += hp * keep * 1.5
mw = cv2.GaussianBlur(old, (0, 0), 6); lin += np.clip(mw - np.median(mw, axis=1, keepdims=True), 0, 1) * keep * .55
# stage beams
cv = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); c = cairo.Context(cv); X = lambda a: (a / 360 + .5) * W; Y = lambda e: HZ - e * PX
beam = np.zeros((H, W, 3), np.float32)
for a0, a1, wd, col in [(-80, -98, 5, (.10, .02, .16)), (-78, -86, 4, (.02, .10, .16)), (-73, -70, 4, (.16, .04, .10)), (-69, -55, 5, (.03, .08, .17)), (-66, -44, 4, (.12, .03, .14))]:
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [np.array([[X(a0) - 3, Y(3)], [X(a0) + 3, Y(3)], [X(a1) + wd * PX, Y(44)], [X(a1) - wd * PX, Y(44)]], np.int32)], 255, cv2.LINE_AA); m = cv2.GaussianBlur(m, (0, 0), 5).astype(np.float32) / 255; beam += (m * np.exp(-np.clip(el, 0, 60) / 17) * np.clip((43 - el) / 26, 0, 1))[..., None] * np.array(col, np.float32)
lin += beam * (0 if DAWN else 1)
def layer(draw, blur=0, pad=96):      # drawn a little wider than the picture; what sticks out on one side comes back in on the other
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W + 2 * pad, H); k = cairo.Context(s); k.translate(pad, 0); draw(k); a = np.frombuffer(s.get_data(), np.uint8).reshape(H, W + 2 * pad, 4).astype(np.float32) / 255; m = a[:, pad:pad + W].copy()
    for to, out in [(slice(W - pad, W), a[:, :pad]), (slice(0, pad), a[:, pad + W:])]: m[:, to] = m[:, to] * (1 - out[..., 3:]) + out
    return cv2.GaussianBlur(m, (0, 0), blur) if blur else m
def over(a, b): return a * (1 - b[..., 3:]) + b[..., [2, 1, 0]]
# rows of trees: every crown is a cloud of small round clumps
def trees(k, base, lo, hi, step, col):
    k.set_source_rgba(*col, 1); k.rectangle(0, Y(base), W, H); k.fill(); a = -180.
    while a < 180:
        h = lo + (hi - lo) * R.random() ** 1.4; w = h * R.uniform(.42, .62); x = X(a); k.rectangle(x - .5, Y(base + h * .5), 1.4, h * PX * .5); k.fill()
        for i in range(int(26 + h * 5)):
            t = R.random(); y = base + h * (.26 + .74 * t); sp = w * math.sin(math.pi * min(1, .16 + t * .84)) ** .7; k.arc(x + R.uniform(-1, 1) * sp * PX, Y(y), PX * h * R.uniform(.03, .085), 0, 7); k.fill()
        a += step * R.uniform(.5, 1.5)
lin = over(lin, layer(lambda k: trees(k, 1.5, 3.0, 6.5, 2.6, (.30, .22, .27) if DAWN else (.018, .010, .024)), .8))
if DAWN: lin = lin * (1 - .30 * np.exp(-((el - 2.5) / 3.) ** 2)[..., None]) + np.array([.95, .60, .40], np.float32) * kk * .30 * np.exp(-((el - 2.5) / 3.) ** 2)[..., None]
else: lin += glow(4, 1, 40, 3.2, (.045, .017, .022)) + glow(-74, 1, 24, 4, (.026, .006, .032)) + glow(128, 1, 30, 3, (.035, .016, .010))
lin = over(lin, layer(lambda k: trees(k, .7, 2.4, 9.5, 7.5, (.105, .078, .085) if DAWN else (.006, .004, .010)), .6))
# tents and stalls lit from inside, all the way round
def tents(k):
    for i in range(44):
        a = -180 + i * 8.2 + R.uniform(-2, 2); w = R.uniform(1.5, 3.1); h = w * R.uniform(.62, .85); x, y = X(a), Y(-.25); warm = R.choice([(.62, .33, .13), (.55, .26, .12), (.60, .40, .20), (.45, .16, .14), (.34, .30, .36)]); q = R.uniform(.28, .8)
        if DAWN: q = q * .35 + .52; warm = tuple(.55 * v + .45 * w for v, w in zip(warm, (.80, .62, .58)))
        g = cairo.LinearGradient(0, y, 0, y - h * PX); g.add_color_stop_rgb(0, *[v * q for v in warm]); g.add_color_stop_rgb(.55, *[v * q * (.92 if DAWN else .42) for v in warm]); g.add_color_stop_rgb(1, *[v * q * (1.1 if DAWN else .10) for v in warm]); k.set_source(g)
        k.move_to(x - w * PX, y); k.curve_to(x - w * PX * .9, y - h * PX * .45, x - w * PX * .35, y - h * PX * .62, x, y - h * PX); k.curve_to(x + w * PX * .35, y - h * PX * .62, x + w * PX * .9, y - h * PX * .45, x + w * PX, y); k.close_path(); k.fill()
        k.set_source_rgba(*((.22, .16, .16, 1) if DAWN else (min(1, warm[0] * q * 2.0), warm[1] * q * 2.1, warm[2] * q * 1.9, 1))); k.move_to(x - w * PX * .2, y); k.line_to(x, y - h * PX * .52); k.line_to(x + w * PX * .2, y); k.close_path(); k.fill()
lin = over(lin, layer(tents, .7))
# people between the tents, seen against the light
def people(k):
    k.set_source_rgba(*((.10, .07, .08, 1) if DAWN else (.007, .005, .010, 1)))
    for i in range(70):
        a = R.uniform(-180, 180); h = R.uniform(1.0, 1.75); x, y = X(a), Y(-.5); s = h * PX; k.arc(x, y - s * .90, s * .10, 0, 7); k.fill(); k.move_to(x - s * .15, y - s * .74); k.line_to(x + s * .15, y - s * .74); k.line_to(x + s * .10, y); k.line_to(x - s * .10, y); k.close_path(); k.fill()
lin = over(lin, layer(people, .5))
# strings of bulbs and lamp posts
pts = np.zeros((H, W, 3), np.float32)
def dot(a, e, col, k=1.): x, y = int(X(a)) % W, int(Y(e)); pts[max(0, y):y + 1, x] += np.array(col, np.float32) * k
for i in range(34):
    a = -180 + i * 10.6; b = a + R.uniform(8, 15); e0, e1 = R.uniform(2.0, 5.2), R.uniform(2.0, 5.2); n = int((b - a) * 1.3)
    for j in range(n + 1): t = j / n; dot(a + (b - a) * t, e0 + (e1 - e0) * t - 1.3 * 4 * t * (1 - t), R.choice([(2.4, 1.2, .42), (2.6, 1.0, .30), (1.9, 1.3, .7)]), R.uniform(.7, 1.3))
for i in range(60): dot(R.uniform(-180, 180), R.uniform(.2, 2.8), R.choice([(3.2, 1.5, .5), (2.8, .8, .3), (.7, 1.3, 2.4), (2.4, .5, 1.6)]), R.uniform(.5, 1.6))
pts *= .05 if DAWN else 1
lin += cv2.GaussianBlur(pts, (0, 0), .8) * 1.5 + cv2.GaussianBlur(pts, (0, 0), 3.5) * 1.4 + cv2.GaussianBlur(pts, (0, 0), 14) * 1.6
g = np.clip((-.2 - el) / 2.5, 0, 1)[..., None]; lin = lin * (1 - g) + np.array((.27, .25, .15) if DAWN else (.012, .009, .012), np.float32) * g
s = 24; pad = np.concatenate([lin[:, -s:], lin, lin[:, :s]], 1); t = np.linspace(0, 1, s)[None, :, None]; lin[:, :s] = pad[:, W + s:W + 2 * s] * 0 + lin[:, :s]            # the picture already wraps
lin += N.normal(0, .0011, lin.shape).astype(np.float32); out = Image.fromarray((np.sqrt(np.clip(lin, 0, 1)) * 255 + .5).astype(np.uint8)); out.save(dst, quality=90, method=6); out.resize((1800, 360)).save('/tmp/zz.png')
