"""Undertow, the guardian of the Mirror Lakes: sculpted from distance fields, so every form flows into the next one like wet muscle.
y = up, front = -z, metres. Parts: neck (straight, bent later in the game), head, jaw, arm, fore, hand (right side), heart.
Vertex colour: r = pale bone, g = inner light, b = hollows, a = thin fin. usage: build_undertow.py out.glb [preview.png] [voxel scale]"""
import sys, os, json, math, numpy as np
try: from skimage.measure import marching_cubes
except ImportError: from nets import marching_cubes
from scipy.ndimage import gaussian_filter, map_coordinates
out = sys.argv[1]; prev = sys.argv[2] if len(sys.argv) > 2 else None; Q = float(sys.argv[3]) if len(sys.argv) > 3 else 1.
rng = np.random.default_rng(5); NV = [gaussian_filter(rng.standard_normal((48, 48, 48)), 1.0, mode='wrap') for _ in range(2)]; NV = [n / np.abs(n).max() for n in NV]
def noise(p, s, k=0): q = [(c * s) % 48 for c in p]; return map_coordinates(NV[k], q, order=1, mode='grid-wrap')
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
L = lambda *v: np.sqrt(sum(x * x for x in v))
def ell(p, c, r): x, y, z = [(p[i] - c[i]) / r[i] for i in range(3)]; k = L(x, y, z); g = L(x / r[0], y / r[1], z / r[2]) + 1e-6; return k * (k - 1) / g
def cap(p, a, b, ra, rb, flat=None):
    """thick line with two radii; flat = (axis vector, factor) squeezes it along one direction"""
    a, b = np.array(a, float), np.array(b, float); d = b - a; q = [p[i] - a[i] for i in range(3)]; h = np.clip((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d @ d), 0, 1); e = [q[i] - d[i] * h for i in range(3)]
    if flat: n, f = np.array(flat[0], float), flat[1]; n /= np.linalg.norm(n); s = e[0] * n[0] + e[1] * n[1] + e[2] * n[2]; e = [e[i] + n[i] * s * (f - 1) for i in range(3)]; return (L(*e) - (ra + (rb - ra) * h)) / max(1, f * .55)
    return L(*e) - (ra + (rb - ra) * h)
def chain(p, pts, rs, k=.15, flat=None):
    d = None
    for i in range(len(pts) - 1): c = cap(p, pts[i], pts[i + 1], rs[i], rs[i + 1], flat); d = c if d is None else smin(d, c, k)
    return d
def curve(pts, n=8):
    P = np.array(pts, float); t = np.linspace(0, len(P) - 1, n); o = []
    for u in t:
        i = min(int(u), len(P) - 2); f = u - i; a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]; o.append(b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))))
    return o
PARTS = {}; SHEETS = {}; REACH = {}      # REACH: how far a part looks for its own hollows, 1 = .12, .3 and .7 metres
def sheet(k, A, B): SHEETS[k] = (np.array(A, float), np.array(B, float))      # skin between two spines, added as real triangles afterwards
def part(name, lo, hi, vox, tris):
    def d(f): PARTS[name] = (f, lo, hi, vox * Q, tris); return f
    return d

# ---- the neck: a chest with a cage of ribs, long muscles, belly plates, a comb of webbed spines
def nr(y): return np.interp(y, [-3, 0, 2.5, 5, 7.5, 10, 14, 18, 21, 22.5], [2.0, 2.45, 2.75, 2.5, 1.85, 1.42, 1.18, 1.02, .92, .80])
@part('neck', (-4.4, -3, -4.2), (4.4, 23, 6.4), .085, 26000)
def neck(p):
    x, y, z = p; r = nr(y); a = np.arctan2(x, -z); w = r * (1 + .16 * np.cos(2 * a) * np.interp(y, [0, 7, 11], [-1, -.6, 0])); d = (L(x, z * .96) - w) * .8
    # two long muscles down each side, twisting slowly
    tw = a + y * .035; d -= .13 * np.exp(-((np.abs(tw) - 1.0) / .28) ** 2) * r * .8 + .10 * np.exp(-((np.abs(tw) - 1.9) / .3) ** 2) * r * .8
    # belly plates that overlap downwards
    f = (y / .62) % 1; belly = np.exp(-(a / .62) ** 4) * np.interp(y, [6.4, 7.6], [0, 1]); d -= belly * (.05 + .13 * f * f) * r * .8
    # ribs: curved bars that stand out of the chest, open in front around the heart
    ry = y + .55 * np.abs(a) - 1.0; q = ((ry / .95) % 1 - .5) * .95; on = np.interp(y, [.4, 1.2, 5.6, 6.6], [0, 1, 1, 0]) * np.interp(np.abs(a), [.42, .62, 2.3, 2.7], [0, 1, 1, 0]); rib = L(q, (L(x, z) - w * 1.02) * .8) - .20 * on; d = smin(d, np.where(on > .05, rib, 9), .16)
    hollow = ell(p, (0, 3.6, -2.75), (1.25, 1.75, 1.35)); d = smax(d, -hollow, .28); rim = np.abs(hollow) - .10; bone = np.exp(-(np.maximum(rim, 0) / .12) ** 2) + on * np.exp(-(np.maximum(rib, 0) / .07) ** 2)
    # gills: slanted cuts with light inside
    g = np.full_like(d, 9.)
    for k in range(5): c = cap((np.abs(x), y, z), (.86, 17.9 - k * .62, -.62), (1.12, 17.45 - k * .62, .42), .085, .085); g = np.minimum(g, c)
    d = smax(d, -g, .07); light = np.exp(-(np.maximum(g, 0) / .10) ** 2)
    # sockets for the three pearls that hold her in the mirror
    for (sx, sy) in ((.0, 8.9), (.0, 12.6), (.0, 16.2)): R = float(nr(sy)); s = L(x - sx, y - sy, z + R * 1.05); d = smin(d, np.abs(s - .62) - .10, .12); d = smax(d, -(s - .60), .06); bone += np.exp(-((s - .66) / .10) ** 2)
    # the comb: long curved spines with skin between them
    prevt = None; fin = np.zeros_like(d); sp = np.full_like(d, 9.)
    for k in range(14):
        yy = .8 + k * 1.52; R = float(nr(yy)); ln = np.interp(k, [0, 3, 7, 13], [1.5, 2.6, 2.2, 1.0]); pts = curve([(0, yy, R * .7), (0, yy + ln * .35, R * .7 + ln * .75), (0, yy + ln * 1.05, R * .7 + ln * 1.05)], 6); sp = np.minimum(sp, chain(p, pts, np.linspace(.17, .025, 6), .05))
        if prevt is not None: sheet(k, prevt, pts)
        prevt = pts
    bone += np.exp(-(np.maximum(sp, 0) / .05) ** 2) * np.interp(z, [r.min(), 5], [0, 1]) * .8; d = smin(d, sp, .14); d += noise(p, 1.4) * .10 + noise(p, 4.1, 1) * .035
    return d, np.clip(bone, 0, 1), light, fin

# ---- the head: a long narrow skull with a pale mask, four eyes, a crown of drowned coral
def sym(p): return (np.abs(p[0]), p[1], p[2])
@part('head', (-4.4, -1.8, -6.2), (4.4, 5.6, 5.4), .052, 24000)
def head(p):
    s = sym(p); x, y, z = s; d = ell(p, (0, .35, -.1), (1.15, 1.05, 1.6)); d = smin(d, ell(p, (0, .15, -2.2), (.78, .62, 2.3)), .55); d = smin(d, ell(p, (0, .05, -4.1), (.52, .42, 1.25)), .4)
    brow = chain(s, curve([(.25, .55, -3.4), (.72, .95, -1.9), (1.12, 1.05, -.6), (1.35, 1.0, .8)], 8), np.linspace(.12, .30, 8), .1); cheek = chain(s, curve([(.45, -.15, -3.6), (.95, -.25, -1.6), (1.28, -.05, .1), (1.0, .2, 1.4)], 8), [.10, .16, .22, .27, .30, .28, .24, .18], .1); d = smin(smin(d, brow, .22), cheek, .25)
    ridge = chain(p, curve([(0, .45, -4.9), (0, .78, -3), (0, 1.32, -1), (0, 1.35, 1)], 8), np.linspace(.07, .2, 8), .1); d = smin(d, ridge, .2)
    e1, e2 = L(x - .93, y - .42, z + 1.25) - .40, L(x - .70, y - .30, z + 2.35) - .25; d = smax(smax(d, -e1, .10), -e2, .08); nos = cap(s, (.22, .30, -5.0), (.34, .42, -4.4), .07, .10); d = smax(d, -nos, .06)
    eye = np.minimum(L(x - .86, y - .40, z + 1.20) - .27, L(x - .64, y - .29, z + 2.31) - .165); mouth = ell(p, (0, -.62, -2.6), (.72, .42, 3.0)); d = smax(d, -mouth, .12)
    mask = np.clip(1.15 - np.maximum(0, z - .2) * .9 - np.maximum(0, -y - .1) * 1.6, 0, 1); d += np.where(mask > .1, noise(p, 2.2) * .03, noise(p, 2.2) * .10)
    cr = np.abs(noise(p, 1.05, 1)); crack = np.exp(-(cr / .018) ** 2) * mask * (z > -4.4); d += crack * .045
    # teeth hang from the upper jaw, needle thin
    t = np.full_like(d, 9.)
    for k in range(13): zz = -5.05 + k * .29; xx = np.interp(zz, [-5.2, -4.2, -2.4, -1.4], [.20, .42, .62, .78]); ln = (.75 if k in (1, 4) else .34 + .16 * math.sin(k * 2.3)) ; t = np.minimum(t, cap(s, (xx, -.18, zz), (xx * 1.03, -.22 - ln, zz + .06), .075, .012))
    d = smin(d, t, .05)
    # crown: six horns that branch like coral
    c = np.full_like(d, 9.); root = [((.45, 1.15, .3), (.9, 2.6, 1.2), (.75, 4.4, 1.9), (1.05, 5.3, 2.3)), ((.95, .95, .5), (2.0, 1.9, 1.7), (2.7, 3.2, 2.9), (2.6, 4.2, 3.9)), ((1.15, .35, .8), (2.2, .6, 2.3), (3.2, 1.2, 3.6), (3.9, 2.1, 4.6))]
    for h, q in enumerate(root):
        pts = curve(q, 9); rs = np.linspace(.27 - .03 * h, .035, 9); c = np.minimum(c, chain(s, pts, rs, .05))
        for k, (dx, dy, dz, l) in ((3, (.55, .5, -.45, 1.2)), (5, (-.35, .8, .5, 1.1)), (6, (.6, .3, .6, .8))): a = pts[k]; n = np.array((dx, dy, dz)); n /= np.linalg.norm(n); c = np.minimum(c, chain(s, curve([a, a + n * l * .5 + np.array((0, .08, 0)), a + n * l + np.array((0, .35, 0))], 5), np.linspace(rs[k] * .75, .022, 5), .04))
    d = smin(d, c + noise(p, 3.4, 1) * .05, .20)
    # frills behind the cheeks
    f = np.full_like(d, 9.); pp = None
    for k in range(5): a = -.75 + k * .38; tip = (1.0 + 1.75 * math.cos(a), .15 + 1.9 * math.sin(a) - .25, 2.1 + .35 * k * .3); st = (.95, .15 + .5 * math.sin(a), .75); f = np.minimum(f, chain(s, curve([st, tuple((np.array(st) + tip) / 2 + np.array((.1, 0, -.15))), tip], 5), np.linspace(.10, .02, 5), .04)); fp = curve([st, tuple((np.array(st) + tip) / 2 + np.array((.1, 0, -.15))), tip], 6); (sheet((k, 1), pp, fp), sheet((k, -1), [q * (-1, 1, 1) for q in pp], [q * (-1, 1, 1) for q in fp])) if pp is not None else None; pp = fp
    fin = np.zeros_like(d); d = smin(d, f, .10); d = np.minimum(d, eye); light = np.where(eye <= d + .012, 1., 0) + .0
    bone = np.clip(mask * (1 - crack * .8) + np.exp(-(np.maximum(t, 0) / .03) ** 2) + np.exp(-(np.maximum(c, 0) / .05) ** 2) * .8, 0, 1) * (1 - light); return d, bone, np.clip(light + crack * .35, 0, 1), fin

@part('jaw', (-1.6, -1.7, -5.8), (1.6, .8, 1.2), .046, 6000)
def jaw(p):
    s = sym(p); x, y, z = s; d = chain(s, curve([(.95, .1, .5), (.98, -.25, -.9), (.62, -.42, -2.9), (.10, -.38, -4.9)], 9), [.26, .28, .27, .25, .23, .21, .2, .19, .17], .1); d = smin(d, ell(p, (0, -.45, -2.6), (.62, .16, 2.3)), .2); d = smin(d, chain(p, [(0, -.5, -4.8), (0, -.95, -5.0)], [.15, .03], .1), .12); t = np.full_like(d, 9.)
    for k in range(12): zz = -4.75 + k * .30; xx = np.interp(zz, [-5, -4, -2.9, -.9], [.16, .36, .60, .92]); ln = .70 if k in (0, 3) else .30 + .14 * math.sin(k * 1.9 + 1); t = np.minimum(t, cap(s, (xx, -.28, zz), (xx * 1.04, -.18 + ln, zz + .05), .07, .012))
    d = smin(d, t, .05); d += noise(p, 2.4) * .05; return d, np.clip(np.exp(-(np.maximum(t, 0) / .03) ** 2) + np.interp(z, [-4.6, -2.5], [.9, 0]), 0, 1), np.zeros_like(d), np.zeros_like(d)

# ---- the arms: too long, with hands that could close around a tower. Each part hangs along its own -y
@part('arm', (-1.5, -7.6, -1.5), (1.6, 1.2, 2.6), .062, 6000)
def arm(p):
    x, y, z = p; d = chain(p, curve([(0, 0, 0), (.1, -2, .1), (0, -4.6, -.05), (0, -6.6, 0)], 8), [.95, .98, .82, .66, .55, .50, .50, .56], .03); d = smin(d, chain(p, [(.1, -.8, .5), (.0, -3.4, .45)], [.42, .2], .2), .3)
    for a in (0, 1.6, 3.5, 5): d = smin(d, chain(p, [(math.cos(a) * .55, -1, math.sin(a) * .5), (math.cos(a + .8) * .38, -5.8, math.sin(a + .8) * .36)], [.24, .15], .1), .12)
    sp = chain(p, curve([(0, -6.3, .4), (0, -6.6, 1.2), (0, -6.1, 2.2)], 6), np.linspace(.24, .03, 6), .05); sheet(0, curve([(0, -1.2, .6), (0, -3.4, .5), (0, -6.2, .4)], 6), curve([(0, -1.25, .75), (0, -4.2, .95), (0, -6.12, 2.1)], 6)); bone = np.exp(-(np.maximum(sp, 0) / .05) ** 2); d = smin(d, sp, .12); d += noise(p, .55) * .10 + noise(p, 3.6, 1) * .025; return d, bone, np.zeros_like(d), np.zeros_like(d)
@part('fore', (-1.4, -8.4, -1.4), (1.4, 1.0, 2.8), .060, 6000)
def fore(p):
    x, y, z = p; d = chain(p, curve([(0, 0, 0), (0, -1.8, .15), (0, -4.6, .05), (0, -7.5, 0)], 8), [.60, .74, .74, .60, .48, .40, .38, .46], .03)
    for a in (.3, 2.2, 4.1): d = smin(d, chain(p, [(math.cos(a) * .42, -.8, math.sin(a) * .42), (math.cos(a + .6) * .26, -6.9, math.sin(a + .6) * .26)], [.21, .12], .1), .10)
    f = np.full_like(d, 9.); sp = np.full_like(d, 9.); pr = None
    for k in range(5): yy = -.6 - k * 1.35; ln = [1.2, 2.2, 2.3, 1.7, .9][k]; pts = curve([(0, yy, .4), (0, yy + .15, .4 + ln * .55), (0, yy + .75, .4 + ln)], 5); sp = np.minimum(sp, chain(p, pts, np.linspace(.12, .02, 5), .04)); sheet(k, pr, pts) if pr is not None else None; pr = pts
    d = smin(d, sp, .1); d += noise(p, .6) * .09 + noise(p, 3.6, 1) * .025; return d, np.exp(-(np.maximum(sp, 0) / .04) ** 2) * .8, np.zeros_like(d), np.zeros_like(d)
@part('hand', (-3.4, -5.6, -2.6), (3.6, .9, 1.6), .055, 9000)
def hand(p):
    x, y, z = p; d = ell(p, (0, -.9, 0), (1.0, 1.25, .48)); d = smin(d, cap(p, (0, .2, 0), (0, -.8, 0), .46, .6), .3); f = np.full_like(d, 9.); cl = np.full_like(d, 9.); pr = None
    for k, (dx, ln) in enumerate(((-.95, 3.3), (-.32, 4.1), (.34, 4.0), (.98, 3.2))):
        b = np.array((dx * .85, -1.5 - .25 * (1 - abs(dx)), 0)); j1 = b + np.array((dx * .42, -ln * .36, -.12)); j2 = j1 + np.array((dx * .30, -ln * .30, -.42)); j3 = j2 + np.array((dx * .10, -ln * .22, -.62)); d = smin(d, chain(p, [b, j1, j2, j3], [.30, .235, .20, .15], .06), .13)
        for j, r in ((b, .32), (j1, .275), (j2, .225)): d = smin(d, L(x - j[0], y - j[1], z - j[2]) - r, .08)
        cl = np.minimum(cl, chain(p, curve([j3, j3 + np.array((0, -.45, -.22)), j3 + np.array((0, -.85, -.75))], 5), np.linspace(.15, .015, 5), .03))
        fp = curve([b * .85, j1, j2], 6); sheet(k, pr, fp) if pr is not None else None; pr = fp
    th = [np.array((.75, -.6, -.1)), np.array((1.75, -1.3, -.55)), np.array((2.2, -2.1, -1.2))]; d = smin(d, chain(p, th, [.36, .26, .17], .06), .15); cl = np.minimum(cl, chain(p, curve([th[2], th[2] + np.array((.1, -.5, -.3)), th[2] + np.array((0, -.8, -.8))], 5), np.linspace(.17, .015, 5), .03))
    fin = np.zeros_like(d); d = smin(d, cl, .06); d += noise(p, 2.4) * .05 + noise(p, 6, 1) * .02; return d, np.exp(-(np.maximum(cl, 0) / .04) ** 2), np.zeros_like(d), fin
@part('heart', (-1.4, -1.9, -1.4), (1.4, 1.9, 1.4), .05, 3000)
def heart(p):
    x, y, z = p; d = ell(p, (0, 0, 0), (.82, 1.15, .78)); a = np.arctan2(z, x); d -= .10 * np.abs(np.sin(a * 2.5 + y * 1.6)); 
    for k in range(6): t = k * 1.05; d = smin(d, chain(p, curve([(math.cos(t) * .5, .8 * (-1) ** k, math.sin(t) * .5), (math.cos(t) * .95, 1.25 * (-1) ** k, math.sin(t) * .8), (math.cos(t + .4) * 1.05, 1.75 * (-1) ** k, math.sin(t + .4) * 1.1)], 5), np.linspace(.22, .10, 5), .1), .18)
    return d, np.zeros_like(d), np.ones_like(d), np.zeros_like(d)

def skins(name):
    V, F, C = [], [], []; o = 0
    for A, B in SHEETS.values():
        n, m = len(A), 7; g = np.empty((n, m, 3))
        for j in range(m): u = j / (m - 1); w = A * (1 - u) + B * u; pull = np.sin(np.pi * u) * .22; w = w - (w - w[0]) * pull * np.linspace(0, 1, n)[:, None] ** 2; g[:, j] = w
        V.append(g.reshape(-1, 3)); C.append(np.stack([np.zeros(n * m), np.zeros(n * m), np.repeat(np.linspace(0, 1, n), m), np.ones(n * m)], 1)); i, j = np.meshgrid(range(n - 1), range(m - 1), indexing='ij'); a = (o + i * m + j).ravel(); F.append(np.concatenate([np.stack([a, a + 1, a + m], 1), np.stack([a + 1, a + m + 1, a + m], 1)])); o += n * m
    if not V: return None
    V, F, C = np.concatenate(V), np.concatenate(F), np.concatenate(C); N = np.zeros_like(V); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for k in range(3): np.add.at(N, F[:, k], fn)
    return V.astype(np.float32), F.astype(np.uint32), (N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)).astype(np.float32), C.astype(np.float32)
def build(name):
    SHEETS.clear(); f, lo, hi, v, tris = PARTS[name]; ax = [np.arange(lo[i], hi[i] + v, v, dtype=np.float32) for i in range(3)]; D = np.empty([len(a) for a in ax], np.float32)
    for i in range(0, len(ax[0]), 24): g = np.meshgrid(ax[0][i:i + 24], ax[1], ax[2], indexing='ij'); D[i:i + 24] = f(g)[0]
    V, F, _, _ = marching_cubes(D, 0); V = V * v + np.array(lo); h = v * .7; S = lambda q: f([c.astype(np.float32) for c in q.T]); G = np.stack([S(V + e)[0] - S(V - e)[0] for e in np.eye(3) * h], 1); G /= np.linalg.norm(G, axis=1, keepdims=True) + 1e-9
    _, b, l, t = S(V); ao = np.clip(sum((S(V + G * k)[0] / k) for k in np.array((.12, .3, .7)) * REACH.get(name, 1.)) / 3, 0, 1); F = F[:, ::-1] if ((np.cross(V[F[:200, 1]] - V[F[:200, 0]], V[F[:200, 2]] - V[F[:200, 0]]) * G[F[:200, 0]]).sum(1).mean() < 0) else F
    return name, V.astype(np.float32), F.astype(np.uint32), G.astype(np.float32), np.stack([b, l, 1 - ao, t], 1).clip(0, 1).astype(np.float32), tris, skins(name)
def run():
    global blob
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(2) as ex: R = list(ex.map(build, PARTS))
    blob = b''; acc = []; views = []; meshes = []; nodes = []
    def put(a, comp, typ, tgt, mm=False):
        global blob; blob += b'\0' * (-len(blob) % 4); views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=tgt)); blob += a.tobytes(); d = dict(bufferView=len(views) - 1, componentType=comp, count=a.size if typ == 'SCALAR' else len(a), type=typ)
        if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        acc.append(d); return len(acc) - 1
    for n, V, F, G, C, t in [q[:6] for q in R] + [(q[0] + '_fin', *q[6], 0) for q in R if q[6]]:
        meshes.append(dict(name=n, primitives=[dict(attributes=dict(POSITION=put(V, 5126, 'VEC3', 34962, True), NORMAL=put(G, 5126, 'VEC3', 34962), COLOR_0=put(C, 5126, 'VEC4', 34962)), indices=put(F.reshape(-1), 5125, 'SCALAR', 34963), material=1 if n.endswith('_fin') else 0)], extras=dict(tris=t))); nodes.append(dict(name=n, mesh=len(meshes) - 1)); print(n, len(V), len(F), '->', t)
    j = json.dumps(dict(asset=dict(version='2.0', generator='build_undertow.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, materials=[dict(name='skin'), dict(name='fin', doubleSided=True)], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])).encode(); j += b' ' * (-len(j) % 4); blob += b'\0' * (-len(blob) % 4)
    import struct; open(out, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + blob); print(os.path.getsize(out) >> 20, 'MB')
if __name__ == '__main__': run()
