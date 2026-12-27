# The camp photograph's floodlights are clipped to flat yellow. Turn them into warm lantern light.
import sys, numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
a = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255; a = a * a
l = a @ np.array([.2126, .7152, .0722], np.float32); m = np.clip((l - .012) / .09, 0, 1); m = m * m * (3 - 2 * m)
warm = np.clip((a[..., 0] - 1.35 * a[..., 2]) / (a[..., 0] + 1e-4) * 2, 0, 1); m = (m * warm)[..., None]
b = a * (1 / (1 + 3.2 * l))[..., None] * np.array([1.12, .66, .34], np.float32); a = a * (1 - m) + b * m
Image.fromarray((np.sqrt(np.clip(a, 0, 1)) * 255 + .5).astype(np.uint8)).save(dst, quality=92, method=6)
