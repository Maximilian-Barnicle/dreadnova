# plasma.py : the picture all blue plasma is painted from (public/tex/plasma.webp). It repeats without a seam.
# red = thin lightning threads, green = slow clouds, blue = cells like on the sun (distance to the edge between two cells)
# python3 tools/plasma.py out.webp   (same recipe, other random numbers than the picture that is in the game)
import sys
import numpy as np
from PIL import Image
N = 256
def tile(f, seed):   # noise that repeats after N points, f lumps across
    g = np.random.default_rng(seed).random((f, f)); u = np.arange(N) * f / N; i = u.astype(int); t = u - i; t = t * t * (3 - 2 * t); a, b = i % f, (i + 1) % f
    x = lambda r: g[r][:, a] * (1 - t) + g[r][:, b] * t
    return x(a) * (1 - t)[:, None] + x(b) * t[:, None]
def fbm(f, n, seed):
    s = sum(tile(f * 2 ** k, seed + k) * .5 ** k for k in range(n)); return s / sum(.5 ** k for k in range(n))
def warp(m, dx, dy, k):   # push the picture around by two others
    y, x = np.mgrid[0:N, 0:N]; X = x + (dx - .5) * 2 * k; Y = y + (dy - .5) * 2 * k; xi, yi = np.floor(X).astype(int), np.floor(Y).astype(int); fx, fy = X - xi, Y - yi
    g = lambda a, b: m[b % N, a % N]; return (g(xi, yi) * (1 - fx) + g(xi + 1, yi) * fx) * (1 - fy) + (g(xi, yi + 1) * (1 - fx) + g(xi + 1, yi + 1) * fx) * fy
def worley(n, seed):   # distance to the second nearest point minus the nearest
    p = np.random.default_rng(seed).random((n, 2)) * N; y, x = np.mgrid[0:N, 0:N]; d = []
    for ox in (-N, 0, N):
        for oy in (-N, 0, N): d += [np.hypot(x - a - ox, y - b - oy) for a, b in p]
    d = np.sort(np.array(d), axis=0); return d[1] - d[0]
norm = lambda a, lo=1, hi=99: np.clip((a - np.percentile(a, lo)) / (np.percentile(a, hi) - np.percentile(a, lo)), 0, 1)
def threads():
    r = np.zeros((N, N))
    for f, s, p, w in ((4, 11, 9, 1), (7, 23, 12, .7), (12, 37, 14, .4)): r += np.clip(1 - np.abs(warp(fbm(f, 4, s), fbm(4, 3, s + 50), fbm(4, 3, s + 60), 46) * 2 - 1) * 2, 0, 1) ** p * w
    return norm(r)
if __name__ == '__main__':
    im = np.dstack([threads(), norm(warp(fbm(4, 5, 71), fbm(3, 3, 80), fbm(3, 3, 90), 40)), norm(worley(40, 5))])
    Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).save(sys.argv[1], quality=84, method=6)
