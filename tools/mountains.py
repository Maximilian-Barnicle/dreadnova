"""Gives the mountains of the world their shape: rain runs down the slopes, joins into streams and cuts valleys between sharp ridges; steep faces crumble until they hold.
Reads the plain height map, writes the new one (same format) that tools/pack_world.py packs. Lakes, beaches, camps, arenas and the whole first region where people play stay as they are.
usage: python3 tools/mountains.py folder-of-the-world out.png [steps [force]]"""
import json, math, sys
import numpy as np
from numba import njit
from PIL import Image
from scipy import ndimage as nd

W, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2]; STEPS = int(sys.argv[3]) if len(sys.argv) > 3 else 24; FORCE = float(sys.argv[4]) if len(sys.argv) > 4 else .16
h = np.asarray(Image.open(W + 'heightmap-2048-16bit.png')).astype(np.float64) / 65535 * 2940 - 900; t = np.asarray(Image.open(W + 'terrain-types-2048.png')); info = json.load(open(W + 'world.json'))
N = h.shape[0]; PX = 12000 / N; zz, xx = np.mgrid[0:N, 0:N] * PX + PX / 2
sm = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (b - a), 0, 1))
rng = np.random.default_rng(9)
def noise(cell, seed):
    r = np.random.default_rng(seed); n = int(N * PX / cell) + 4; g = r.standard_normal((n, n)); c = np.stack([zz / cell + 1, xx / cell + 1]); return nd.map_coordinates(g, c, order=3, mode='nearest')

# ---- where the rain may work: high and steep land, never near water or places where something stands
slope = np.hypot(*np.gradient(nd.gaussian_filter(h, 6), PX)); land = h > 12
kind = nd.gaussian_filter(np.isin(t, (7, 8, 10, 11)).astype(float), 9); m = np.maximum(sm(.30, .52, slope), sm(.35, .8, kind) * sm(.10, .24, slope)) * sm(30, 120, h)
sea = nd.distance_transform_edt(~np.isin(t, (0, 1, 2, 12))) * PX; lake = nd.distance_transform_edt(t != 3) * PX; m *= sm(60, 300, sea) * sm(70, 260, lake)
spots = [(r['camp'], 210) for r in info['regions'].values()] + [(s, 150) for r in info['regions'].values() for s in r['boss']['spots']]
for s, r in spots: m *= sm(r, r + 190, np.hypot(xx - s['x_m'], zz - s['z_m']))
box = lambda x0, z0, x1, z1: np.hypot(np.maximum(np.maximum(x0 - xx, xx - x1), 0), np.maximum(np.maximum(z0 - zz, zz - z1), 0))
m *= sm(0, 1, np.minimum(1, box(7560, 5680, 9120, 6910) / np.where(zz > 6910, 210, 420))); m = nd.gaussian_filter(m, 9) * sm(0, .03, m); m[m < .004] = 0

@njit(cache=True)
def fill(z, fixed):
    """water never gets stuck: every hollow is filled up to its lowest rim (priority flood), a tiny slope leads out"""
    n = z.shape[0]; out = z.copy(); done = np.zeros((n, n), np.uint8); hv = np.empty(n * n + 8, np.float64); hi = np.empty(n * n + 8, np.int32); size = 0
    for j in range(n):
        for i in range(n):
            if fixed[j, i] or i == 0 or j == 0 or i == n - 1 or j == n - 1:
                done[j, i] = 1; v = out[j, i]; k = size; size += 1
                while k > 0:
                    q = (k - 1) >> 1
                    if hv[q] <= v: break
                    hv[k] = hv[q]; hi[k] = hi[q]; k = q
                hv[k] = v; hi[k] = j * n + i
    while size > 0:
        v0 = hv[0]; o = hi[0]; size -= 1; v = hv[size]; w = hi[size]; k = 0
        while True:
            c = 2 * k + 1
            if c >= size: break
            if c + 1 < size and hv[c + 1] < hv[c]: c += 1
            if hv[c] >= v: break
            hv[k] = hv[c]; hi[k] = hi[c]; k = c
        hv[k] = v; hi[k] = w
        j0 = o // n; i0 = o % n
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                j = j0 + dj; i = i0 + di
                if j < 0 or i < 0 or j >= n or i >= n or done[j, i]: continue
                done[j, i] = 1; e = out[j, i]; low = v0 + 1e-4
                if e < low: e = low
                out[j, i] = e; k = size; size += 1
                while k > 0:
                    q = (k - 1) >> 1
                    if hv[q] <= e: break
                    hv[k] = hv[q]; hi[k] = hi[q]; k = q
                hv[k] = e; hi[k] = j * n + i
    return out

@njit(cache=True)
def rain(z, fixed, px, seed):
    """where every point sends its water, how much runs through it, and an order from the sea upwards"""
    n = z.shape[0]; N = n * n; rec = np.empty(N, np.int32); dist = np.ones(N); np.random.seed(seed)
    for j in range(n):
        for i in range(n):
            o = j * n + i; rec[o] = o
            if fixed[j, i]: continue
            best = 0.
            for dj in (-1, 0, 1):
                for di in (-1, 0, 1):
                    a = j + dj; b = i + di
                    if (di == 0 and dj == 0) or a < 0 or b < 0 or a >= n or b >= n: continue
                    d = px * (1.41421356 if di and dj else 1.); s = (z[j, i] - z[a, b]) / d * (.72 + .56 * np.random.random())
                    if s > best: best = s; rec[o] = a * n + b; dist[o] = d
    count = np.zeros(N + 1, np.int32)
    for o in range(N): count[rec[o] + 1] += 1
    for o in range(N): count[o + 1] += count[o]
    give = np.empty(N, np.int32); at = count[:-1].copy()
    for o in range(N): give[at[rec[o]]] = o; at[rec[o]] += 1
    order = np.empty(N, np.int32); k = 0; stack = np.empty(N, np.int32)
    for o in range(N):
        if rec[o] != o: continue
        stack[0] = o; s = 1
        while s:
            s -= 1; p = stack[s]; order[k] = p; k += 1
            for q in range(count[p], count[p + 1]):
                if give[q] != p: stack[s] = give[q]; s += 1
    area = np.full(N, px * px)
    for q in range(k - 1, -1, -1):
        o = order[q]
        if rec[o] != o: area[rec[o]] += area[o]
    return rec, dist, order[:k], area

@njit(cache=True)
def cut(z, rec, dist, order, area, K, m):
    """streams cut down: the more water and the steeper, the faster (solved from the sea upwards, so big steps stay stable)"""
    f = z.ravel()
    for o in order:
        r = rec[o]
        if r == o: continue
        k = K.ravel()[o] * area[o] ** m / dist[o]; v = (f[o] + k * f[r]) / (1 + k)
        if v < f[o]: f[o] = v

@njit(cache=True)
def crumble(z, mask, talus, px, times):
    """faces that are steeper than the stone can hold slide down onto the slopes below, shared out among all lower neighbours"""
    n = z.shape[0]; d = np.zeros_like(z)
    for _ in range(times):
        d[:] = 0
        for j in range(1, n - 1):
            for i in range(1, n - 1):
                if mask[j, i] <= 0: continue
                total = 0.; most = 0.
                for dj in (-1, 0, 1):
                    for di in (-1, 0, 1):
                        if di == 0 and dj == 0: continue
                        e = z[j, i] - z[j + dj, i + di] - talus[j, i] * px * (1.41421356 if di and dj else 1.)
                        if e > 0: total += e; most = max(most, e)
                if total <= 0: continue
                k = most * .42 * mask[j, i] / total; d[j, i] -= k * total
                for dj in (-1, 0, 1):
                    for di in (-1, 0, 1):
                        if di == 0 and dj == 0: continue
                        e = z[j, i] - z[j + dj, i + di] - talus[j, i] * px * (1.41421356 if di and dj else 1.)
                        if e > 0: d[j + dj, i + di] += e * k
        z += d
    return z

# ---- first the great valleys on a coarse grid, then the side valleys and gullies on a fine one
high = np.clip(nd.gaussian_filter(h, 3.2), 0, 2200); plain = nd.gaussian_filter(h, 4.); a = None
def at(x, n): f = N // n; return x.reshape(n, f, n, f).mean((1, 3)) if f > 1 else x
def up(x, n): k = x.shape[0]; c = (np.arange(n) + .5) * k / n - .5; return nd.map_coordinates(x, np.meshgrid(c, c, indexing='ij'), order=3, mode='nearest')
hard = np.exp(.60 * noise(900, 5) + .35 * noise(260, 6)); talus = np.clip(1.30 + .30 * noise(420, 7) + .45 * sm(500, 1300, high), .80, 2.3)
for n, steps, K, M, rough in ((256, STEPS, FORCE * 2.6, .66, ((1700, 1.0, 1), (820, .9, 2), (400, .5, 3))), (512, STEPS // 2 + 4, FORCE * 1.5, .58, ((300, .22, 11), (130, .16, 4))), (1024, STEPS // 3 + 2, FORCE * .8, .5, ((130, .07, 8), (60, .06, 9), (28, .035, 10)))):
    px = 12000 / n; mm = at(m, n); amp = at(30 + .14 * high, n) * mm; hh = at(h, n)
    a = (hh + mm * (at(plain, n) - hh) if a is None else np.where(mm > 0, up(a, n), hh)) + amp * sum(k * at(noise(c, seed), n) for c, k, seed in rough); fixed = mm <= 0; Ks = K * 3e5 ** (.5 - M) * at(hard, n) * mm ** 2; tl = at(talus, n); deep = at(plain, n) - mm * (50 + .34 * at(high, n)) if n == 256 else a - 80 * mm
    for s in range(steps):
        if s % 2 == 0: a = np.where(fixed, a, fill(a, fixed))
        rec, dist, order, area = rain(a, fixed, px, s); cut(a, rec, dist, order, area, Ks, M); a = np.maximum(a, deep); a = crumble(a, mm, tl, px, 3)
        if s % 6 == 0 or s == steps - 1: print(n, s, round(float((hh - a)[mm > .5].mean()), 1), 'm cut on average', flush=True)
    # ridges keep their height: what the rain took from the whole mountain is given back, the valleys stay
    if n == 256: lost = nd.gaussian_filter((hh - a) * mm, 8) / np.maximum(nd.gaussian_filter(mm, 8), .05); a = a + mm * np.clip(lost, 0, 500) * .95
a = hh + sm(0, .25, mm) * (a - hh)
# no needles: thin towers are cut down to what stands around them, big ones are lowered a little, sharp ridges stay
a = np.where(mm > 0, np.minimum(a, nd.median_filter(a, 5) + 26), a); g = nd.gaussian_filter(a, 9); d = a - g; a = np.where((d > 95) & (mm > 0), g + 95 + (d - 95) * .3, a)
# lava: out of the crater of the volcano, over the rim and down the valleys
cx, cz = info['regions']['ember_rim']['boss']['spots'][0]['x_m'] / px, info['regions']['ember_rim']['boss']['spots'][0]['z_m'] / px; lava = np.zeros((n, n)); GZ, GX = np.gradient(nd.gaussian_filter(a, 1.2))
look = lambda g, x, z: float(nd.map_coordinates(g, [[z], [x]], order=1)[0])
for q, wide in ((-2.55, 1.5), (-2.05, 1.1), (-1.35, 1.2), (.3, 1.2), (1.5, 1.3), (2.75, 1.1)):
    r = max(range(14, 34), key=lambda r: a[int(cz + math.sin(q) * r), int(cx + math.cos(q) * r)]); x, z = cx + math.cos(q) * (r + 2), cz + math.sin(q) * (r + 2); vx, vz = math.cos(q), math.sin(q)
    way = [(cx + math.cos(q) * k, cz + math.sin(q) * k) for k in np.arange(12, r + 2, .5)]
    for s in range(420):
        gx, gz = look(GX, x, z), look(GZ, x, z); l = math.hypot(gx, gz) + 1e-6; vx, vz = vx * .45 - gx / l * .55, vz * .45 - gz / l * .55; k = math.hypot(vx, vz) + 1e-6; vx /= k; vz /= k; x += vx * .5; z += vz * .5; way.append((x, z))
        if a[int(z), int(x)] < 60 or l < .25: break
    for k, (x, z) in enumerate(way):
        w = wide * (1 - .55 * k / len(way)); j0, i0 = int(z), int(x)
        for jj in range(j0 - 2, j0 + 3):
            for ii in range(i0 - 2, i0 + 3): lava[jj, ii] = max(lava[jj, ii], min(1, max(0, w + .5 - math.hypot(ii + .5 - x, jj + .5 - z))))
    print('lava', round(q, 2), 'runs', round(len(way) * .5 * px), 'm')
Image.fromarray((lava * 255).astype(np.uint8)).save(OUT + '.lava.png')
np.save(OUT + '.npy', a.astype(np.float32)); np.save(OUT + '.area.npy', np.log2(area.reshape(n, n)).astype(np.float32)); np.save(OUT + '.mask.npy', mm.astype(np.float32))
Image.fromarray(np.clip(np.round((a + 900) / 2940 * 65535), 0, 65535).astype(np.uint16)).save(OUT); print('highest', round(a.max()), 'before', round(h.max()))
