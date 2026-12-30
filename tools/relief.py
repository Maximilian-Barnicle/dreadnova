"""What can be known about the mountains in advance, so that they look right from any distance: when the sun reaches a place on its way over the sky, how much of the sky it sees, where the water runs down.
Four grey pictures next to each other in one file: public/tex/relief.webp (2048 x 2048), relief_s.webp (1024 x 1024) for weak devices:
  top left: the sun is free from here on (0 = sunrise in the east, 1 = highest point)      top right: until here (0 = sunset in the west, 1 = highest point)
  below left: how much sky                                                                   below right: how much water runs through
usage: python3 tools/relief.py mountains.png (its .area.npy lies next to it)"""
import sys, json, math
import numpy as np
from numba import njit, prange
from PIL import Image
from scipy import ndimage as nd
h = nd.gaussian_filter(np.asarray(Image.open(sys.argv[1])).astype(np.float64), .45) / 65535 * 2940 - 900; h = np.maximum(h, 0); N = h.shape[0]; PX = 12000 / N
# the way of the sun: from the east (+x) to the west through its place in the photographed sky (src/render/sun.ts)
i = json.load(open('public/tex/sky.json')); a = (i['sunU'] - .5) * math.pi * 2 + 2.05; e = (i['sunV'] - .5) * math.pi; S = (math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)); l = math.hypot(S[1], S[2]); UP, SOUTH = S[1] / l, S[2] / l
print('sun now at', round(math.degrees(math.atan2(l, S[0])), 1), 'of 180 degrees; plane', round(UP, 4), round(SOUTH, 4))

@njit(parallel=True, cache=True)
def blocked(h, px, up, south, side, top):
    """largest angle of the sun (0..90 degrees above the horizon on this side) at which a mountain still stands in front of it"""
    n = h.shape[0]; out = np.zeros((n, n))
    for j in prange(n):
        for i in range(n):
            y0 = h[j, i] + 1.5; best = 0.
            d = 1.5
            while d < 420:
                # along the way of the sun the place where its ray meets the ground moves; so look at every angle that could be blocked at this distance
                hit = False
                for q in range(int(best * 45) + 1, 45):
                    f = q / 45 * 1.5707963; c = math.cos(f) * side; s = math.sin(f); hx = c; hz = s * south; hl = math.hypot(hx, hz)
                    if hl < 1e-4: break
                    rise = s * up / hl * d * px
                    if y0 + rise > top: break
                    x = i + hx / hl * d; z = j + hz / hl * d; xi = int(x); zi = int(z)
                    if x < 0 or z < 0 or xi >= n - 1 or zi >= n - 1: continue
                    u = x - xi; v = z - zi; g = (h[zi, xi] * (1 - u) + h[zi, xi + 1] * u) * (1 - v) + (h[zi + 1, xi] * (1 - u) + h[zi + 1, xi + 1] * u) * v
                    if g > y0 + rise: best = q / 45
                d *= 1.07
                d += .5
            out[j, i] = best
    return out

@njit(parallel=True, cache=True)
def sky(h, px):
    n = h.shape[0]; out = np.zeros((n, n))
    for j in prange(n):
        for i in range(n):
            t = 0.
            for k in range(20):
                f = k / 20 * 6.2831853; c = math.cos(f); s = math.sin(f); m = 0.; d = 1.
                while d < 90:
                    x = i + c * d; z = j + s * d; xi = int(x); zi = int(z)
                    if x < 0 or z < 0 or xi >= n - 1 or zi >= n - 1: break
                    u = x - xi; v = z - zi; g = (h[zi, xi] * (1 - u) + h[zi, xi + 1] * u) * (1 - v) + (h[zi + 1, xi] * (1 - u) + h[zi + 1, xi + 1] * u) * v
                    m = max(m, (g - h[j, i]) / (d * px)); d = d * 1.18 + .4
                t += 1 - m / math.sqrt(1 + m * m)
            out[j, i] = t / 20
    return out

top = h.max() + 5; east = nd.gaussian_filter(blocked(h, PX, UP, SOUTH, 1., top), .7); west = nd.gaussian_filter(blocked(h, PX, UP, SOUTH, -1., top), .7); occ = sky(h, PX)
area = np.load(sys.argv[1] + '.area.npy'); land = h > 1; flow = np.clip((area - math.log2(PX * PX) - 2.2) / 9.5, 0, 1) * land; flow = nd.gaussian_filter(flow, .6)
print('shade at the sun of now', round(float((west > (math.pi - math.atan2(l, S[0])) / (math.pi / 2))[land].mean()), 3), 'sky', np.percentile(occ[land], (1, 10, 50, 90)).round(2), 'flow', np.percentile(flow[land], (10, 50, 90, 99)).round(2))
u8 = lambda x: np.clip(np.round(x * 255), 0, 255).astype(np.uint8)
big = np.block([[u8(east), u8(west)], [u8(occ), u8(flow)]]); im = Image.fromarray(big)
im.convert('RGB').save('public/tex/relief.webp', quality=72, method=6); im.resize((1024, 1024), Image.BOX).convert('RGB').save('public/tex/relief_s.webp', quality=76, method=6)
import os; print([os.path.getsize(f'public/tex/relief{k}.webp') for k in ('', '_s')])
