"""Everything small that grows and lies around on the islands: ferns, bushes, flowers, mushrooms, logs, stumps, reeds, driftwood, shells, bones, ice, thorns, dead trees.
Every thing is made in four steps of detail: 0 for right in front of the eyes, 3 for a few big leaves far away. Leaves are not thinned out like a mesh: a step takes every n-th leaf and makes it wider, so the plant keeps its size, its outline and its colour.
Solid things are sculpted from distance fields and reduced by Blender. src/render/wild.ts cuts all of it into small bundles of triangles and picks the step for each thing in every moment.
y = up, metres. Colour = light it gives back (linear), colour alpha = how far the wind takes it; uv.x = how much light comes through (leaves), uv.y = how rough.
usage: build_wild.py raw.glb [names,with,commas]"""
import sys, math, numpy as np, bpy, bmesh
from mathutils import Vector; from mathutils.bvhtree import BVHTree
import build_undertow as U
from build_undertow import smin, smax, L, ell, cap, chain
noise = lambda p, f, k=0: U.noise(tuple(c + k * 7.31 for c in p), f, k % 2)
from nets import marching_cubes
THINGS = {}; EVERY = [1, 3, 9, 30]; rnd = None
def thing(name): return lambda f: THINGS.__setitem__(name, f) or f
on = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1); mixc = lambda a, b, t: np.asarray(a) * (1 - np.asarray(t)) + np.asarray(b) * np.asarray(t)
class Soup:
    def __init__(s): s.P, s.N, s.C, s.U, s.F, s.n = [], [], [], [], [], 0
    def add(s, P, N, C, Uv, F):
        P = np.asarray(P, float); k = len(P); s.P.append(P); s.N.append(np.broadcast_to(np.asarray(N, float), (k, 3)).copy()); s.C.append(np.broadcast_to(np.asarray(C, float), (k, 4)).copy()); s.U.append(np.broadcast_to(np.asarray(Uv, float), (k, 2)).copy()); s.F.append(np.asarray(F, int).reshape(-1, 3) + s.n); s.n += k
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9); UP = np.array([0., 1, 0])
def arc(o, yaw, rise, length, droop, n, twist=0.):
    """a stem that leaves the ground at an angle and bows under its own weight"""
    t = np.linspace(0, 1, n); d = np.array([math.cos(yaw), 0, math.sin(yaw)]); a = rise - droop * t; ds = length / max(1, n - 1); x = np.concatenate([[0], np.cumsum(np.cos((a[1:] + a[:-1]) / 2)) * ds]); y = np.concatenate([[0], np.cumsum(np.sin((a[1:] + a[:-1]) / 2)) * ds]); return np.asarray(o) + np.outer(x, d) + np.outer(y, UP) + np.outer(np.sin(t * 3) * twist * length, [-d[2], 0, d[0]])
def blade(s, pts, width, lo, hi, flex=(0, 1), soft=.8, rough=.7, fold=.25, side=None, shape=None, out=None, tip=.04):
    """a leaf along a line: three points wide near the eye (with its fold), two farther away"""
    pts = np.asarray(pts, float); n = len(pts); t = np.linspace(0, 1, n); T = unit(np.gradient(pts, axis=0)); S = unit(np.cross(T, UP) if side is None else np.cross(T, np.cross(side, T)) if False else np.broadcast_to(side, T.shape)); N = unit(np.cross(S, T)); N *= np.where(N[:, 1:2] < 0, -1, 1)
    w = width * ((np.sin(np.pi * np.clip(t * .86 + .10, 0, 1)) ** .8) if shape is None else shape(t)); w = np.maximum(w, width * tip * (1 - t)); C = mixc(lo, hi, t[:, None]); fl = flex[0] + (flex[1] - flex[0]) * t; c4 = np.column_stack([C, fl])
    if out is not None: N = unit(N + np.asarray(out) * 1.1)
    if fold: P = np.stack([pts - S * w[:, None] + N * (w * fold)[:, None], pts, pts + S * w[:, None] + N * (w * fold)[:, None]], 1).reshape(-1, 3); nn = np.stack([unit(N + S * fold), N, unit(N - S * fold)], 1).reshape(-1, 3); cc = np.stack([c4, c4 * [.82, .86, .8, 1], c4], 1).reshape(-1, 4); k = 3
    else: P = np.stack([pts - S * w[:, None], pts + S * w[:, None]], 1).reshape(-1, 3); nn = np.repeat(N, 2, 0); cc = np.repeat(c4, 2, 0); k = 2
    F = []; 
    for i in range(n - 1):
        for j in range(k - 1): a = i * k + j; F += [[a, a + 1, a + k], [a + 1, a + k + 1, a + k]]
    s.add(P, nn, cc, [soft, rough], F)
def leaf(s, o, d, n, length, width, col, flex, soft=.85, rough=.62, seg=2, tipc=None, cup=.18):
    """one small leaf: a diamond (seg 1) or with a bent middle (seg 2)"""
    d = unit(np.asarray(d, float)); n = unit(np.asarray(n, float) - d * np.dot(n, d)); b = np.cross(d, n); o = np.asarray(o, float); tc = col if tipc is None else tipc
    if seg == 1: P = [o, o + d * length * .45 - b * width / 2, o + d * length, o + d * length * .45 + b * width / 2]; F = [[0, 1, 2], [0, 2, 3]]; C = [col, col, tc, col]
    else: m = o + d * length * .42 - n * length * cup * .5; P = [o, m - b * width / 2 + n * width * .16, o + d * length * .42, m + b * width / 2 + n * width * .16, o + d * length * .78 - b * width * .34, o + d * length * .78 + b * width * .34, o + d * length - n * length * cup]; F = [[0, 1, 2], [0, 2, 3], [1, 4, 2], [2, 5, 3], [2, 4, 5], [4, 6, 5]]; C = [np.multiply(col, .8), col, np.multiply(col, .85), col, tc, tc, tc]
    s.add(P, n, [[*c, flex] for c in C], [soft, rough], F)
def tube(s, pts, r, col, sides, flex=(0, 0), soft=0., rough=.85, end=True):
    pts = np.asarray(pts, float); n = len(pts); r = np.broadcast_to(np.asarray(r, float), n); T = unit(np.gradient(pts, axis=0)); ref = np.array([1., 0, 0]) if abs(T[0][0]) < .8 else np.array([0, 0, 1.]); A = unit(np.cross(T, ref)); B = np.cross(T, A); t = np.linspace(0, 1, n); a = np.arange(sides) / sides * 2 * np.pi
    R = np.cos(a)[None, :, None] * A[:, None] + np.sin(a)[None, :, None] * B[:, None]; P = (pts[:, None] + R * r[:, None, None]).reshape(-1, 3); col = np.broadcast_to(np.asarray(col, float), (n, 3)); C = np.repeat(np.column_stack([col, flex[0] + (flex[1] - flex[0]) * t]), sides, 0); F = []
    for i in range(n - 1):
        for j in range(sides): a0, b0 = i * sides + j, i * sides + (j + 1) % sides; F += [[a0, a0 + sides, b0], [b0, a0 + sides, b0 + sides]]
    if end and r[-1] > .004: F += [[(n - 1) * sides, (n - 1) * sides + j + 1, (n - 1) * sides + j] for j in range(1, sides - 1)]
    s.add(P, R.reshape(-1, 3), C, [soft, rough], F)
def some(n, d): return [i for i in range(n) if i % EVERY[d] == 0], math.sqrt(min(n, EVERY[d])) if n > EVERY[d] else math.sqrt(n)
def solid(s, f, lo, hi, vox, tris, colour, d, rough=.88, flex=0., rays=20):
    """sculpts a distance field, reduces it in Blender to this step of detail, darkens the hollows and paints it. colour(P, N, a) gives the colours"""
    tris = int(tris * [1, .34, .11, .035][d]); ax = [np.arange(l, h + vox, vox, dtype=np.float32) for l, h in zip(lo, hi)]; g = np.meshgrid(*ax, indexing='ij'); D = f(tuple(g)); V, F, *_ = marching_cubes(D, 0.); V = V * vox + np.array([a[0] for a in ax]); me = bpy.data.meshes.new('q'); me.from_pydata(V.tolist(), [], F.tolist()); me.validate(); ob = bpy.data.objects.new('q', me); bpy.context.scene.collection.objects.link(ob)
    if len(F) > tris: m = ob.modifiers.new('less', 'DECIMATE'); m.ratio = tris / len(F); m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); m2 = ev.to_mesh(); m2.calc_loop_triangles(); n = len(m2.vertices); P = np.empty(n * 3); m2.vertices.foreach_get('co', P); P = P.reshape(-1, 3); T = np.empty(len(m2.loop_triangles) * 3, int); m2.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3); ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    e = vox * .9; G = lambda q: f(tuple(q[:, i].astype(np.float32) for i in range(3))); N = unit(np.stack([G(P + np.eye(3)[i] * e) - G(P - np.eye(3)[i] * e) for i in range(3)], 1)); # the finest form says where the light falls, also on the coarse steps
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); flip = (fn * N[T].sum(1)).sum(1) < 0; T[flip] = T[flip][:, ::-1]
    size = np.linalg.norm(np.ptp(P, axis=0)); a = np.ones(n); r0 = np.random.default_rng(3); q = unit(r0.normal(size=(rays, 3)))
    a = np.zeros(n)
    for v in q:
        w = unit(np.where((N @ v)[:, None] < 0, -v, v) + N * .3)
        for h in (.03, .08, .18): a += np.minimum(0, G(P + w * (size * h)) - size * h * .25) / (size * h)
    a = np.clip(1 + a / rays * .75, .25, 1); C = np.broadcast_to(colour(P, N, a), (n, 3)) * a[:, None]; s.add(P, N, np.column_stack([C, np.full(n, flex)]), [0, rough], T)
nz = lambda P, f, k=0: noise((P[:, 0].astype(np.float32), P[:, 1].astype(np.float32), P[:, 2].astype(np.float32)), f, k)
GREEN = lambda v, k=1.: np.array([.055 + .10 * v, .115 + .12 * v, .022 + .018 * v]) * k
BARK, MOSS = np.array([.10, .072, .050]), np.array([.060, .105, .020])

# ---- plants
def fern(s, d, n, size, col, rise=1.15):
    for i in range(n):
        a = i * 2.4 + rnd.random() * .5; l = size * (.72 + .5 * rnd.random()); k = [13, 7, 4, 3][d]; up = rise + .25 * rnd.random() - .1; p = arc((math.cos(a) * .03, 0, math.sin(a) * .03), a, up, l, 1.5 + .5 * rnd.random(), k, .08); v = rnd.random(); lo, hi = col(v) * .55, col(v) * 1.2
        if d == 3 and i % 3: continue
        if d >= 2: blade(s, p, l * (.17 if d == 2 else .30), lo, hi, (0, .7), .8, .7, 0 if d == 3 else .25); continue
        tube(s, p, np.linspace(.007, .002, k) * (size + .3), mixc(lo, [.11, .09, .03], .4), 3, (0, .6)); m = [22, 11][d]; t = np.linspace(.12, .985, m); q = np.stack([np.interp(t, np.linspace(0, 1, k), p[:, j]) for j in range(3)], 1); T = unit(np.gradient(q, axis=0)); S = unit(np.cross(T, UP)); N = unit(np.cross(S, T)); N *= np.where(N[:, 1:] [:, :1] < 0, -1, 1)
        for j in range(m):
            w = l * .25 * math.sin(math.pi * min(1, t[j] * .93 + .07) ** .75) + .012
            for sg in (-1, 1): leaf(s, q[j], S[j] * sg + T[j] * .55 + N[j] * .05, N[j], w, w * [.30, .55][d], mixc(lo, hi, .35 + .5 * t[j]), .7 * t[j] + .1, .9, .7, 2 if d == 0 and w > .07 else 1, mixc(lo, hi, .9))
@thing('fern')
def _(s, d): fern(s, d, 11, .95, lambda v: GREEN(.25 + .5 * v) * [.9, 1.1, .9])
@thing('fernlet')
def _(s, d): fern(s, d, 7, .48, lambda v: GREEN(.5 + .5 * v), .95)
@thing('fernred')
def _(s, d): fern(s, d, 9, .78, lambda v: np.array([.26 + .12 * v, .125 + .05 * v, .030]), 1.0)
def shrub(s, d, n, R, H, col, size, berry=None, stems=7, wood=BARK, flat=.8):
    for i in range([stems, stems // 2, 2, 0][d]): a = i * 2.4; tube(s, arc((0, 0, 0), a, 1.2, H * .9, .7, [5, 4, 3, 2][d]), np.linspace(.016, .004, [5, 4, 3, 2][d]) * H * 1.3, wood, [5, 4, 3, 3][d], (0, .4))
    L0 = []
    for i in range(n): y = 1 - (i + .5) / n * 1.35; r = math.sqrt(max(0, 1 - y * y)); a = i * 2.39996 + rnd.random() * .5; u = np.array([math.cos(a) * r, y, math.sin(a) * r]); k = .62 + .42 * rnd.random() ** .6; lump = 1 + .22 * math.sin(a * 3 + y * 4); L0.append((u, k * lump, rnd.random(), rnd.random(), rnd.random()))
    ids, _g = some(n, d); big = math.sqrt(n / max(1, len(ids))) * [1, .92, .84, .80][d]
    for i in ids:
        u, k, v, w, z = L0[i]; p = np.array([u[0] * R * k, H * .52 + u[1] * H * .5 * k, u[2] * R * k]); dd = unit(u * .9 + np.array([v - .5, .25 + w * .5, z - .5]) * 1.1); shade = .38 + .62 * on(.45, 1.0, k) * (.62 + .38 * on(0, H, p[1])); c = col(v) * shade; leaf(s, p, dd, unit(u + UP * .6), size * big * (.8 + .5 * w), size * big * flat * (.8 + .3 * z), c, .25 + .5 * p[1] / H, .8, .6, 2 if d == 0 else 1, c * 1.25)
        if berry is not None and d < 2 and i % 9 == 0: solid_ball(s, p + u * size * .5, .021, berry, 4 if d else 5, .5)
def solid_ball(s, c, r, col, k, flex=0., soft=.25, rough=.35):
    P, F = [], []; m = max(2, k // 2 + 1); P.append([0, 1, 0]); 
    for i in range(1, m): 
        for j in range(k): a, b = i / m * math.pi, j / k * 2 * math.pi; P.append([math.sin(a) * math.cos(b), math.cos(a), math.sin(a) * math.sin(b)])
    P.append([0, -1, 0]); e = len(P) - 1
    for j in range(k): F += [[0, 1 + (j + 1) % k, 1 + j], [e, e - k + j, e - k + (j + 1) % k]]
    for i in range(m - 2):
        for j in range(k): a, b = 1 + i * k + j, 1 + i * k + (j + 1) % k; F += [[a, b, a + k], [b, b + k, a + k]]
    P = np.array(P); s.add(np.asarray(c) + P * r, P, [*col, flex], [soft, rough], F)
@thing('bush')
def _(s, d): shrub(s, d, 460, .78, 1.15, lambda v: GREEN(.15 + .6 * v, .9), .105)
@thing('berries')
def _(s, d): shrub(s, d, 330, .55, .72, lambda v: GREEN(.1 + .35 * v, .85), .075, (.42, .018, .022), flat=.6)
@thing('bramble')
def _(s, d):
    for i in range([14, 9, 5, 3][d]): a = i * 2.4; k = [9, 6, 4, 3][d]; p = arc((math.cos(a) * .1, 0, math.sin(a) * .1), a, 1.0 + .3 * rnd.random(), .9 + .6 * rnd.random(), 2.1, k, .15); tube(s, p, np.linspace(.011, .003, k) * [1, 1.2, 1.7, 2.6][d], (.15, .085, .05), [4, 3, 3, 3][d], (0, .35))
    shrub(s, d, 150, .95, .62, lambda v: mixc([.16, .17, .05], [.28, .10, .04], on(.5, 1, v)), .075, stems=0)
def flower(s, d, n, h, head, leafc, spread=.22, leaves=10):
    for i in range(n):
        if d == 3 and i % 3 or d == 2 and i % 2: continue
        a = i * 2.4; r = spread * math.sqrt((i + .5) / n); H = h * (.72 + .5 * rnd.random()); k = [5, 4, 3, 2][d]; p = arc((math.cos(a) * r, 0, math.sin(a) * r), a, 1.5, H, .22, k, .05); tube(s, p, np.linspace(.007, .004, k) * [1, 1.2, 1.8, 3][d], leafc * .8, 3, (0, .9), .4); head(s, d, p[-1], unit(p[-1] - p[-2]), i)
    ids = range(leaves) if d == 0 else range(0, leaves, [1, 2, 3, 4][d])
    for i in ids: a = i * 2.4 + 1; l = h * (.35 + .25 * rnd.random()); blade(s, arc((math.cos(a) * .04, 0, math.sin(a) * .04), a, .9, l, 1.1, [5, 4, 3, 3][d]), l * .09 * [1, 1.3, 1.6, 2.2][d], leafc * .5, leafc * 1.2, (0, .5), fold=.25 if d < 2 else 0)
@thing('lupine')
def _(s, d):
    def head(s, d, o, t, i):
        n = [34, 14, 6, 2][d]; c0 = [(.13, .07, .48), (.30, .08, .42), (.12, .12, .55)][i % 3]
        for j in range(n): f = (j + .5) / n; a = j * 2.4; w = (.052 * (1 - f) ** .6 + .012) * math.sqrt(34 / n) ** .9; u = np.array([math.cos(a), .35, math.sin(a)]); leaf(s, o + UP * (f * .30 - .05), u, UP, w, w * .9, mixc(c0, (.70, .60, .78), .15 + .5 * f * rnd.random()), .9, .7, .6, 1)
    flower(s, d, 7, .58, head, GREEN(.4))
@thing('daisies')
def _(s, d):
    def head(s, d, o, t, i):
        n = [13, 7, 4, 3][d]; R = .036 + .012 * rnd.random()
        for j in range(n): a = j / n * 6.283; u = np.array([math.cos(a), .12, math.sin(a)]); leaf(s, o, u, UP, R, R * [.42, .75, 1.3, 1.7][d], (.80, .80, .76), 1, .5, .6, 1)
        if d < 2: solid_ball(s, o + UP * .004, .014, (.72, .42, .03), [6, 4][d], 1)
    flower(s, d, 12, .36, head, GREEN(.6), .26)
@thing('poppies')
def _(s, d):
    def head(s, d, o, t, i):
        n = [6, 5, 4, 3][d]
        for j in range(n): a = j / n * 6.283 + i; u = np.array([math.cos(a), .75, math.sin(a)]); leaf(s, o - UP * .008, u, np.array([-math.cos(a), .9, -math.sin(a)]), .062, .070 * [1, 1.15, 1.4, 1.7][d], (.66, .085, .020), 1, .9, .55, 2 if d == 0 else 1, (.80, .16, .03), -.1)
        if d < 2: solid_ball(s, o + UP * .012, .011, (.03, .035, .03), 4, 1)
    flower(s, d, 9, .46, head, GREEN(.5) * [1, 1, 1.3], .30)
@thing('thistle')
def _(s, d):
    def head(s, d, o, t, i):
        if d < 3: solid_ball(s, o, .026, (.10, .15, .07), [7, 5, 4][d], .9, .2, .8)
        for j in range([16, 8, 4, 2][d]): a = j * 2.4; u = np.array([math.cos(a) * .5, 1, math.sin(a) * .5]); leaf(s, o + UP * .01, u, np.array([math.cos(a), .2, math.sin(a)]), .060, .014 * [1, 1.5, 3, 5][d], (.34, .09, .42), .9, .6, .7, 1, (.52, .22, .58))
    flower(s, d, 5, .82, head, np.array([.10, .15, .085]), .16, 14)
@thing('dock')
def _(s, d):
    for i in range([12, 9, 6, 3][d]): a = i * 2.4; l = .42 + .34 * rnd.random(); v = rnd.random(); c = GREEN(.2 + .5 * v); blade(s, arc((math.cos(a) * .03, 0, math.sin(a) * .03), a, 1.0 + .25 * rnd.random(), l, 1.5, [8, 5, 4, 3][d]), l * .24 * [1, 1.1, 1.3, 1.7][d], c * .5, c * 1.1, (0, .45), .75, .5, .3 if d < 2 else 0, shape=lambda t: np.clip(.12 + on(.12, .5, t) * .9 - on(.55, 1, t) ** 1.6, .02, 1))
def sward(s, d, n, h, lo, hi, seeds=None, r=.17, w=.0075):
    ids, _g = some(n, d); k = [6, 5, 3, 2][d]; wide = math.sqrt(EVERY[d]) * [1, 1.05, 1.0, .95][d]
    R0 = [(rnd.random(), rnd.random(), rnd.random()) for _ in range(n)]
    for i in ids: u, v, q = R0[i]; a = i * 2.4; rr = r * math.sqrt((i + .5) / n); blade(s, arc((math.cos(a) * rr, 0, math.sin(a) * rr), a + u - .5, 1.5 - .25 * v, h * (.6 + .55 * q), .5 + 1.0 * u, k), w * wide * (.7 + .6 * v), lo, mixc(hi, lo, .3 * u), (0, 1), .8, .7, 0, shape=lambda t: 1 - t ** 2 * .95)
    for i in range(seeds or 0):
        if i % [1, 2, 3, 6][d]: continue
        a = i * 2.4 + .7; H = h * (1.15 + .4 * rnd.random()); p = arc((math.cos(a) * r * .5, 0, math.sin(a) * r * .5), a, 1.48, H, .45, [6, 4, 3, 3][d]); tube(s, p, .0032 * [1, 1.5, 2.2, 3.5][d], hi * .9, 3, (0, 1), .4)
        for j in range([18, 7, 3, 1][d]): f = j / [18, 7, 3, 1][d]; o = mixc(p[-2], p[-1], .2 + .8 * f); b = j * 2.4; u = np.array([math.cos(b) * .6, 1.1, math.sin(b) * .6]); z = [1, 1.5, 2.3, 4][d]; leaf(s, o, u, np.array([math.cos(b), .1, math.sin(b)]), .034 * z ** .6, .009 * z, mixc(hi, (.52, .40, .20), .7), 1, .7, .8, 1)
@thing('tallgrass')
def _(s, d): sward(s, d, 70, .78, np.array([.055, .085, .018]), np.array([.34, .33, .10]), 9)
@thing('drygrass')
def _(s, d): sward(s, d, 60, .62, np.array([.16, .11, .045]), np.array([.56, .42, .19]), 7)
@thing('beachgrass')
def _(s, d): sward(s, d, 64, .88, np.array([.10, .12, .045]), np.array([.42, .46, .24]), 4, .15, .0062)
@thing('reeds')
def _(s, d):
    sward(s, d, 46, 1.55, np.array([.06, .085, .022]), np.array([.26, .33, .09]), None, .30, .013)
    for i in range([6, 5, 3, 1][d]): a = i * 2.4; H = 1.35 + .5 * rnd.random(); k = [5, 4, 3, 2][d]; p = arc((math.cos(a) * .17, 0, math.sin(a) * .17), a, 1.52, H, .12, k); tube(s, p, .0062 * [1, 1.2, 1.7, 2.6][d], (.17, .21, .07), 3, (0, .9), .3); u = unit(p[-1] - p[-2]); m = [5, 4, 3, 2][d]; t = np.linspace(0, .19, m); tube(s, p[-1] + np.outer(t - .20, u), np.array([.010, .021, .022, .021, .008])[np.linspace(0, 4, m).astype(int)] * [1, 1, 1.2, 1.5][d], (.135, .062, .026), [7, 5, 4, 3][d], (.85, .9), 0, .95)
@thing('lilies')
def _(s, d):
    for i in range(7):
        a = i * 2.4; r = .62 * math.sqrt(i / 7); R = .15 + .11 * rnd.random(); k = [13, 8, 5, 4][d]; c = np.array([math.cos(a) * r, .012 + .004 * i, math.sin(a) * r]); b = a * 1.7; A = b + .22 + np.linspace(0, 2 * np.pi - .44, k); v = rnd.random(); P = np.vstack([c, c + np.stack([np.cos(A) * R, np.full(k, .010) + .012 * np.sin(A * 3 + i), np.sin(A) * R], 1)]); g = GREEN(.3 + .5 * v); C = np.vstack([[*(g * 1.25), 0], [[*(mixc(g, [.20, .09, .04], .25 * (j % 2))), 0] for j in range(k)]]); s.add(P, UP, C, [.5, .28], [[0, j + 1, j] for j in range(1, k)])
    for q in range(2):
        o = np.array([.30 * (1 if q else -.8), .03, .22 * (1 if q else -1)])
        for j in range([16, 9, 5, 3][d]): a = j * 2.4; f = j / 16; u = np.array([math.cos(a), .35 + 1.3 * f, math.sin(a)]); leaf(s, o, u, UP, .11 * (1 - .3 * f), .045 * [1, 1.4, 2, 2.6][d], mixc((.78, .66, .74), (.74, .28, .46), 1 - f), 0, .8, .45, 2 if d == 0 else 1)
        if d < 2: solid_ball(s, o + UP * .045, .018, (.74, .50, .05), 5)
@thing('agave')
def _(s, d):
    n = [24, 18, 10, 6][d]
    for i in range(n): f = i / n; a = i * 2.4; l = .62 - .22 * f; blade(s, arc((math.cos(a) * .05, .02, math.sin(a) * .05), a, .35 + 1.05 * f, l, .28, [6, 4, 3, 3][d]), .052 * [1, 1.1, 1.35, 1.8][d], np.array([.10, .155, .10]), np.array([.24, .31, .20]), (0, .06), .35, .5, .45 if d < 2 else .3, shape=lambda t: (.62 + .5 * np.sin(np.pi * np.clip(t + .15, 0, 1))) * (1 - t ** 3) ** .8)
@thing('spikes')
def _(s, d):
    for c in range(3): 
        o = np.array([[0, 0, 0], [.30, 0, .12], [-.14, 0, .30]][c]); q = [1, .62, .5][c]; k = [12, 8, 6, 4][d]; m = [8, 5, 4, 3][d]; t = np.linspace(0, 1, m); H = .78 * q; ring = np.arange(k) / k * 2 * np.pi; rib = 1 + .13 * np.cos(ring * (k // 2)) if d < 2 else np.ones(k); R = .15 * q * np.sin(np.pi * np.clip(t * .80 + .20, 0, 1)) ** .55; P = np.stack([np.stack([o[0] + np.cos(ring) * r * rib, np.full(k, y * H), o[2] + np.sin(ring) * r * rib], 1) for r, y in zip(R, t)]).reshape(-1, 3); N = np.stack([np.stack([np.cos(ring), np.full(k, (y - .4) * 1.2), np.sin(ring)], 1) for y in t]).reshape(-1, 3); g = mixc([.075, .12, .06], [.16, .21, .09], t[:, None]); C = np.repeat(np.column_stack([g, np.zeros(m)]), k, 0) * np.tile(np.where(np.arange(k) % 2 == 0, 1.15, .7), m)[:, None]; F = []
        for i in range(m - 1):
            for j in range(k): a, b = i * k + j, i * k + (j + 1) % k; F += [[a, a + k, b], [b, a + k, b + k]]
        s.add(P, unit(N), C, [.15, .7], F)
        if d == 0:
            for i in range(1, m - 1):
                for j in range(0, k, 2):
                    for w in (-.5, .5): u = np.array([math.cos(ring[j] + w), .3, math.sin(ring[j] + w)]); leaf(s, P[i * k + j], u, UP, .055 * q, .005, (.62, .52, .36), 0, .3, .6, 1)
        if c == 0:
            for j in range([10, 6, 4, 3][d]): a = j * 2.4; leaf(s, o + UP * H * .99, np.array([math.cos(a) * .7, 1, math.sin(a) * .7]), UP, .075, .034 * [1, 1.3, 1.6, 2][d], (.72, .16, .22), 0, .8, .5, 1, (.84, .40, .30))
# ---- things that lie around
def mushrooms(s, d, n, cap_c, stem_c, H, R, spots=None, dome=.7):
    for i in range(n):
        if d == 3 and i > 2 or d == 2 and i > 4: continue
        a = i * 2.4; r = .20 * math.sqrt(i / n) + (.0 if i == 0 else .05); q = .45 + .65 * rnd.random() if i else 1.1; o = np.array([math.cos(a) * r, 0, math.sin(a) * r]); k = [12, 7, 5, 4][d]; h = H * q; lean = np.array([math.cos(a), 0, math.sin(a)]) * .12 * h; p = np.stack([o, o + lean * .4 + UP * h * .5, o + lean + UP * h]); tube(s, p if d < 2 else p[::2], (np.array([.24, .17, .15]) * R * q * 1.15)[:: 1 if d < 2 else 2], stem_c, [7, 5, 4, 3][d], rough=.7, soft=.2)
        prof = [(0, 1), (.38, .93), (.70, .70), (.93, .34), (1.0, .04), (.80, .02), (.22, .16)] if d == 0 else [(0, 1), (.68, .72), (1, .06), (.3, .12)] if d == 1 else [(0, 1), (1, .05)]; top = o + lean + UP * (h - .05 * R); P, N, C, F = [], [], [], []
        for e, (x, y) in enumerate(prof):
            for j in range(k): b = j / k * 2 * np.pi; w = 1 + .05 * math.sin(b * 3 + i); P.append(top + np.array([math.cos(b) * x * R * q * w, y * R * q * dome, math.sin(b) * x * R * q * w])); under = e >= len(prof) - 2 and d < 2 and e; N.append([math.cos(b) * x * .9, -1 if under and e == len(prof) - 1 else .95 - .5 * x, math.sin(b) * x * .9]); cc = np.asarray(stem_c) * .7 if under and e == len(prof) - 1 else mixc(cap_c, np.asarray(cap_c) * [1.5, 1.45, 1.35], on(.5, 1, x)); cc = np.asarray(spots) if spots is not None and d < 2 and e in (1, 2) and (j + e) % 3 == 0 else cc; C.append([*cc, 0])
        for e in range(len(prof) - 1):
            for j in range(k): a0, b0 = e * k + j, e * k + (j + 1) % k; F += [[a0, b0, a0 + k], [b0, b0 + k, a0 + k]]
        s.add(P, unit(np.array(N, float)), C, [.25, .45], F)
@thing('caps')
def _(s, d): mushrooms(s, d, 9, (.23, .105, .042), (.52, .44, .33), .13, .068)
@thing('redcaps')
def _(s, d): mushrooms(s, d, 6, (.46, .050, .022), (.66, .62, .54), .17, .078, (.78, .74, .64))
@thing('palecaps')
def _(s, d): mushrooms(s, d, 14, (.50, .40, .27), (.56, .50, .40), .085, .040, None, .5)
def bark(x, y, z, r, f=3.0): a = np.arctan2(z, y); return np.abs(noise((x * .55, np.cos(a) * r * 2, np.sin(a) * r * 2), f, 5)) * .05 + noise((x * .5, y * 2.4, z * 2.4), 9, 7) * .012
def wood(moss=.6, snow=0., tone=1.):
    def c(P, N, a): g = nz(P * [.35, 1.6, 1.6], 9, 2); b = mixc(BARK * .7, BARK * 1.7, on(-.5, .6, g)[:, None]) * tone; m = on(.25, .75, N[:, 1] + nz(P, 4, 9) * .55) * moss; w = on(.55, .8, N[:, 1] + nz(P, 5, 4) * .25) * snow; return mixc(mixc(b, MOSS * (1 + .5 * on(-.5, .5, nz(P, 14, 3)))[:, None], m[:, None]), (.78, .84, .93), w[:, None])
    return c
def log(s, d, l, r, moss, hollow=False, snow=0., tone=1.):
    def f(p): x, y, z = p; yy = y - r * .55; rr = r * (1 - .18 * x / l) * (1 + .06 * noise((x, x * 0, x * 0), 2.2, 1)); q = L(yy, z + .05 * np.sin(x * 2.1)) - rr + bark(x, yy, z, r); q = smin(q, cap((x, yy, z), (l * .2, 0, 0), (l * .28, r * 1.1, r * .9), r * .34, r * .20), .05); q = np.maximum(q, np.abs(x + .05 * noise((x * 0, y, z), 9, 3)) - l / 2 - .03 * noise((x * 0, y * 2, z * 2), 9, 8)); q = np.maximum(q, -(L(yy, z) - r * .68)) if hollow else np.maximum(q, -(np.maximum(L(yy, z) - r * .80, -(np.abs(x) - l / 2 + .025)))); return np.maximum(q, -(y + .12)) * .8
    w = wood(moss, snow, tone)
    def c(P, N, a): o = w(P, N, a); e = on(l / 2 - .05, l / 2 - .01, np.abs(P[:, 0])) * (L(P[:, 1] - r * .55, P[:, 2]) < r * .86); ring = .75 + .35 * np.sin(L(P[:, 1] - r * .55, P[:, 2]) * 130); return mixc(o, np.array([.36, .245, .14]) * ring[:, None], e[:, None] * .9)
    solid(s, f, (-l / 2 - .1, -.14, -r * 2.2), (l / 2 + .1, r * 2.3, r * 2.2), .020, 1500, c, d)
@thing('log')
def _(s, d): log(s, d, 2.7, .21, 1.)
@thing('hollowlog')
def _(s, d): log(s, d, 1.9, .27, .7, True)
@thing('stump')
def _(s, d):
    def f(p): x, y, z = p; a = np.arctan2(z, x); r = .25 + .16 * np.exp(-np.maximum(y, 0) * 7) * (1 + .75 * np.cos(a * 5 + .6)) + .018 * np.abs(noise((np.cos(a) * 2, y * .5, np.sin(a) * 2), 3, 2)); q = L(x, z) - r; q = np.maximum(q, y - .42 - .05 * noise((x, x * 0, z), 9, 3) - .10 * x); q = np.maximum(q, -np.maximum(L(x, z) - .20, -(y - .385 - .10 * x))); return np.maximum(q, -(y + .1)) * .75
    w = wood(.9)
    def c(P, N, a): o = w(P, N, a); e = (L(P[:, 0], P[:, 2]) < .215) * on(.5, .8, N[:, 1]); ring = .72 + .4 * np.sin(L(P[:, 0], P[:, 2]) * 150); return mixc(o, np.array([.34, .235, .135]) * ring[:, None], e[:, None])
    solid(s, f, (-.62, -.12, -.62), (.62, .56, .62), .016, 1300, c, d)
    if d < 2: mushrooms_at(s, d)
def mushrooms_at(s, d):
    for i in range(4): a = 1.1 + i * .32; o = np.array([math.cos(a) * .27, .10 + .07 * i, math.sin(a) * .27]); k = [7, 5][d]; A = a + np.linspace(-1.4, 1.4, k); R = .075 - .010 * i; P = np.vstack([o, o + np.stack([np.cos(A) * R, np.full(k, -.012), np.sin(A) * R], 1)]); s.add(P, UP, np.vstack([[.30, .16, .07, 0], np.tile([.60, .42, .24, 0], (k, 1))]), [.2, .6], [[0, j + 1, j] for j in range(1, k)])
@thing('twigs')
def _(s, d):
    for i in range([13, 9, 5, 3][d]): a = i * 2.4; r = .42 * math.sqrt(i / 13); o = np.array([math.cos(a) * r, .012, math.sin(a) * r]); b = rnd.random() * 6.3; l = .25 + .55 * rnd.random(); k = [5, 4, 3, 2][d]; p = arc(o, b, .10, l, .18, k, .12); tube(s, p, np.linspace(.013, .004, k) * [1, 1.1, 1.5, 2.2][d], BARK * (1 + rnd.random()), [5, 4, 3, 3][d]); 
    for i in range([26, 12, 5, 2][d]): a = i * 2.4; r = .5 * math.sqrt((i + .5) / 26); u = np.array([math.cos(a * 3), .1, math.sin(a * 3)]); c = [(.26, .13, .035), (.20, .09, .03), (.30, .20, .06)][i % 3]; leaf(s, (math.cos(a) * r, .014, math.sin(a) * r), u, UP, .07 * [1, 1.3, 2, 3][d], .045 * [1, 1.3, 2, 3][d], c, 0, .3, .8, 1)
def stones(s, d, n, R, col, size, flat=.62, snow=0., shard=0.):
    C0 = []; 
    for i in range(n): a = i * 2.4; r = R * math.sqrt(i / n); q = size * (.35 + .75 * rnd.random() ** 2) if i else size * 1.1; C0.append((math.cos(a) * r, q * .04, math.sin(a) * r, q, rnd.random() * 6.3, unit(rnd.normal(size=(11, 3)) * [1, .8, 1]), .50 + .30 * rnd.random(11)))
    def f(p):      # broken stone: a ball cut by planes, its edges worn a little
        x, y, z = p; D = None
        for cx, cy, cz, q, a, pl, at in C0:
            u, w = (x - cx) * math.cos(a) + (z - cz) * math.sin(a), -(x - cx) * math.sin(a) + (z - cz) * math.cos(a); v = (y - cy) / flat; e = L(u, v, w * 1.2) - q
            for g, h in zip(pl, at): e = smax(e, u * g[0] + v * g[1] + w * g[2] - q * h, q * .022)
            D = e if D is None else np.minimum(D, e)
        return np.maximum((D + .010 * noise((x, y, z), 11, 2) + size * .05 * noise((x, y, z), 2.2 / size, 3) + size * .030 * np.abs(noise((x, y * 1.7, z), 5 / size, 2))) * flat, -(y + .16))
    def c(P, N, a): g = nz(P, 7, 1) * .5 + nz(P, 26, 2) * .5; o = mixc(np.asarray(col) * .55, np.asarray(col) * 1.55, on(-.5, .5, g)[:, None]) * (.82 + .30 * on(-.2, .9, N[:, 1]))[:, None]; return mixc(o, (.78, .84, .93), (on(.45, .75, N[:, 1] + nz(P, 6, 8) * .25) * snow)[:, None])
    b = R + size * 1.3; solid(s, f, (-b, -.20, -b), (b, size * 1.3, b), max(.010, b / 62), 1100, c, d, .86)
@thing('pebbles')
def _(s, d): stones(s, d, 11, .52, (.17, .165, .155), .15)
@thing('snowstones')
def _(s, d): stones(s, d, 6, .60, (.15, .16, .18), .30, .7, 1.)
@thing('redstones')
def _(s, d): stones(s, d, 9, .62, (.27, .115, .055), .24, .8)
@thing('blackstones')
def _(s, d): stones(s, d, 9, .58, (.040, .037, .042), .24, .95)
def crystals(s, d, n, H, col, tip, rough, soft):
    for i in range(n):
        if d == 2 and i % 2 or d == 3 and i % 3: continue
        a = i * 2.4; r = .30 * math.sqrt(i / n); q = (1.1 - .75 * i / n) * (.7 + .5 * rnd.random()); u = unit(np.array([math.cos(a) * .75 * math.sqrt(i / n), 1, math.sin(a) * .75 * math.sqrt(i / n)])); o = np.array([math.cos(a) * r, -.05, math.sin(a) * r]); k = [6, 5, 4, 3][d]; w = .085 * H * q; A = unit(np.cross(u, [.3, .1, 1])); B = np.cross(u, A); top = o + u * H * q; ring = [(math.cos(j / k * 6.283 + i), math.sin(j / k * 6.283 + i) * .75) for j in range(k)]; lo = [o + (A * x + B * y) * w for x, y in ring]; mid = [o + u * H * q * (.66 + .10 * ((j * 2) % 3)) + (A * x + B * y) * w * .86 for j, (x, y) in enumerate(ring)]
        for j in range(k):      # flat sides, each with its own light
            e = (j + 1) % k; P = [lo[j], lo[e], mid[j], mid[e], top]; N = unit(np.cross(P[1] - P[0], P[2] - P[0])); N = N * (1 if np.dot(N, (P[0] + P[1]) / 2 - o) > 0 else -1); t = .80 + .4 * ((j * 7 + i * 3) % 5) / 5; s.add(P, N, [[*np.multiply(col, t * .7), 0]] * 2 + [[*mixc(np.multiply(col, t), tip, .45), 0]] * 2 + [[*tip, 0]], [soft, rough], [[0, 1, 2], [1, 3, 2], [2, 3, 4]])
@thing('ice')
def _(s, d): crystals(s, d, 11, .95, (.26, .46, .62), (.78, .90, .97), .16, .9)
@thing('glass')
def _(s, d): crystals(s, d, 10, .70, (.020, .018, .026), (.10, .085, .11), .14, 0)
def dead(s, d, H, col, snow=0., seed=1, n=9):
    k = [9, 6, 4, 3][d]; t = np.linspace(0, 1, k); p = np.stack([.16 * np.sin(t * 3.2 + seed) * H * .3, t * H - .2, .13 * np.cos(t * 2.6 + seed) * H * .3], 1); p -= p[0] * [1, 0, 1]; r = H * .034 * (1 - t) ** .75 + .012 + .05 * np.exp(-t * 16); g = lambda m: mixc(np.asarray(col) * .6, np.asarray(col) * 1.3, np.linspace(0, 1, m)[:, None]); tube(s, p, r * [1, 1, 1.05, 1.2][d], g(k), [9, 6, 5, 3][d], (0, .05), rough=.9)
    for i in range(n):
        f = .28 + .68 * (i + .5) / n; o = np.array([np.interp(f, t, p[:, j]) for j in range(3)]); a = i * 2.4 + seed; l = H * .42 * (1 - f * .72) * (.7 + .5 * rnd.random()); m = [6, 4, 3, 2][d]; q = arc(o, a, .55 + .5 * rnd.random(), l, -.5 + rnd.random() * .7, m, .2 * (rnd.random() - .5)); rr = np.interp(f, t, r) * .55
        if d == 3 and i % 2: continue
        tube(s, q, np.linspace(rr, .006, m) * [1, 1, 1.15, 1.6][d], g(m), [6, 4, 3, 3][d], (.05, .25), rough=.9)
        for w in range([5, 3, 1, 0][d]): z = .35 + .6 * w / 5; oo = np.array([np.interp(z, np.linspace(0, 1, m), q[:, j]) for j in range(3)]); tube(s, arc(oo, a + (1 if w % 2 else -1) * (.6 + .5 * rnd.random()), .5 * rnd.random() + .2, l * .38 * (1.2 - z), -.3, 3 if d < 2 else 2), np.linspace(rr * .42, .004, 3 if d < 2 else 2) * [1, 1.1, 1.5, 2][d], g(3 if d < 2 else 2), [4, 3, 3, 3][d], (.1, .35), rough=.9)
        if snow and d < 3: w = np.linspace(rr, .010, m) * 1.05; blade(s, q + UP * np.linspace(rr * .7, .006, m)[:, None], float(w[0]), np.array([.74, .81, .92]), np.array([.80, .86, .95]), (.05, .25), .2, .6, .35 if d < 2 else 0, shape=lambda t: 1 - .8 * t)
@thing('deadtree')
def _(s, d): dead(s, d, 5.4, (.20, .165, .13), 0, 1, 11)
@thing('burnttree')
def _(s, d): dead(s, d, 4.3, (.030, .026, .025), 0, 3.3, 7)
@thing('snowtree')
def _(s, d): dead(s, d, 3.4, (.13, .11, .10), 1., 5.1, 12)
@thing('thornbush')
def _(s, d):
    for i in range([26, 15, 7, 4][d]):
        a = i * 2.4; k = [6, 4, 3, 2][d]; l = .45 + .45 * rnd.random(); p = arc((math.cos(a) * .05, 0, math.sin(a) * .05), a, .45 + 1.0 * rnd.random(), l, -.5 + rnd.random(), k, .25 * (rnd.random() - .5)); z = [1, 1.25, 1.9, 2.8][d]; tube(s, p, np.linspace(.012, .003, k) * z, (.27, .17, .10), [4, 3, 3, 3][d], (0, .25), rough=.9)
        for j in range([4, 2, 1, 0][d]): f = .4 + .15 * j; o = np.array([np.interp(f, np.linspace(0, 1, k), p[:, q]) for q in range(3)]); tube(s, arc(o, a + (1.0 if j % 2 else -1.0), .7 * rnd.random(), l * .4, .2, 3 if d == 0 else 2), np.linspace(.006, .002, 3 if d == 0 else 2) * z, (.33, .21, .12), 3, (.2, .4), rough=.9)
@thing('driftwood')
def _(s, d):
    def f(p): x, y, z = p; q = chain(p, [(-1.1, .09, .05), (-.45, .12, -.05), (.3, .10, .04), (1.0, .22, -.10)], [.10, .125, .105, .045], .05); q = smin(q, chain(p, [(-.9, .10, .05), (-1.2, .30, .22), (-1.35, .42, .30)], [.07, .05, .025], .03), .05); q = smin(q, chain(p, [(.25, .12, 0), (.55, .32, .18), (.62, .52, .30)], [.06, .04, .018], .03), .04); q = smin(q, chain(p, [(-.95, .08, 0), (-1.25, .10, -.28)], [.07, .02], .03), .05); return np.maximum((q + np.abs(noise((x * .5, y * 3, z * 3), 5, 2)) * .022) * .8, -(y + .06))
    def c(P, N, a): g = nz(P * [.3, 2.2, 2.2], 9, 4); return mixc([.25, .21, .165], [.56, .50, .42], on(-.5, .5, g)[:, None])
    solid(s, f, (-1.5, -.08, -.42), (1.15, .60, .42), .015, 1300, c, d, .8)
@thing('shells')
def _(s, d):
    for i in range(7):
        a = i * 2.4; r = .42 * math.sqrt(i / 7) + .05; o = np.array([math.cos(a) * r, .018, math.sin(a) * r]); R = .045 + .035 * rnd.random(); k = [11, 7, 4, 3][d]; b = rnd.random() * 6.3; A = b + np.linspace(-1.15, 1.15, k); c = [(.72, .56, .46), (.66, .40, .34), (.76, .70, .60)][i % 3]
        if d == 3 and i % 2: continue
        rim = o + np.stack([np.cos(A) * R * 1.5, -.012 * np.ones(k), np.sin(A) * R * 1.5], 1); mid = o + np.stack([np.cos(A) * R * .85, np.full(k, R * .42) + (.004 * (np.arange(k) % 2) if d == 0 else 0), np.sin(A) * R * .85], 1); F = [[0, 1 + j + 1, 1 + j] for j in range(k - 1)]; 
        for j in range(k - 1): F += [[1 + j, 1 + j + 1, 1 + k + j], [1 + j + 1, 1 + k + j + 1, 1 + k + j]]
        N = np.vstack([[0, 1, 0], np.tile([0, 1, 0], (k, 1)) + np.stack([np.cos(A), np.zeros(k), np.sin(A)], 1) * .3, np.stack([np.cos(A), np.full(k, .7), np.sin(A)], 1)]); C = np.vstack([[*np.multiply(c, .8), 0], [[*np.multiply(c, 1.0 if j % 2 else .84), 0] for j in range(k)], [[*np.multiply(c, 1.12), 0] for j in range(k)]]); s.add(np.vstack([o, mid, rim]), unit(N), C, [.2, .35], F)
    for i in range(2):      # starfish
        o = np.array([.28 - .55 * i, .012, -.25 + .5 * i]); R = .11 + .03 * i; k = 10 if d < 2 else 10; A = np.arange(10) / 10 * 2 * np.pi + i; rr = np.where(np.arange(10) % 2 == 0, R, R * .36); P = np.vstack([o + UP * .030, o + np.stack([np.cos(A) * rr, np.zeros(10), np.sin(A) * rr], 1)]); c = [(.60, .20, .07), (.52, .11, .13)][i]; s.add(P, unit(np.vstack([UP, np.stack([np.cos(A), np.full(10, 1.2), np.sin(A)], 1)])), np.vstack([[*np.multiply(c, 1.25), 0], np.tile([*c, 0], (10, 1))]), [.1, .75], [[0, 1 + (j + 1) % 10, 1 + j] for j in range(10)])
@thing('bones')
def _(s, d):
    B = (.56, .50, .39); k = [7, 5, 4, 3][d]; sp = arc((-.95, .30, 0), 0, .28, 2.0, .62, [14, 9, 5, 4][d]); tube(s, sp, .042 * (1 + .25 * (np.arange(len(sp)) % 2)) * np.linspace(1, .55, len(sp)), np.multiply(B, .9), [7, 5, 4, 3][d], rough=.75)
    for i in range(0, 8, [1, 1, 2, 3][d]):
        for sg in (-1, 1): x = -.62 + i * .165; h = float(np.interp(x, sp[:, 0], sp[:, 1])); R = .40 - .030 * abs(i - 2.5); A = np.linspace(.0, 2.5, k); q = np.stack([np.full(k, x) + .06 * A, h + R * (np.cos(A) - 1) * .95, sg * R * np.sin(A) * .85], 1); tube(s, q, np.linspace(.032, .016, k) * [1, 1.1, 1.3, 2][d], mixc(B, np.multiply(B, 1.2), .5), [5, 4, 3, 3][d], rough=.7)
    def f(p): x, y, z = p; x = x + 1.22; y = y - .22; q = ell((x, y, z), (.02, .02, 0), (.20, .145, .135)); q = smin(q, ell((x, y, z), (-.20, -.03, 0), (.19, .075, .075)), .06); q = smax(q, -ell((x, y, np.abs(z)), (-.055, .035, .115), (.052, .045, .055)), .012); q = smax(q, -ell((x, y, np.abs(z)), (-.35, .0, .03), (.045, .025, .022)), .010); q = smin(q, chain((x, y, np.abs(z)), [(.10, .09, .08), (.16, .24, .22), (.06, .36, .33)], [.040, .027, .009], .01), .02); return q * .8
    solid(s, f, (-1.68, .02, -.42), (-.95, .64, .42), .013, 900, lambda P, N, a: mixc(np.multiply(B, .75), np.multiply(B, 1.25), on(-.5, .5, nz(P, 11, 1))[:, None]), d, .7)
@thing('scrap')
def _(s, d):        # what the machines left behind
    def f(p):
        x, y, z = p; q = None
        for cx, cy, cz, sx, sy, sz, a, b in [(0, .10, 0, .55, .018, .36, .3, .22), (.45, .16, .25, .30, .016, .22, 1.2, -.5), (-.4, .09, .3, .06, .06, .48, .8, .1), (.1, .22, -.25, .05, .05, .40, 2.0, .55)]: u, w, v = (x - cx) * math.cos(a) + (z - cz) * math.sin(a), -(x - cx) * math.sin(a) + (z - cz) * math.cos(a), y - cy; v, u = v * math.cos(b) - u * math.sin(b), v * math.sin(b) + u * math.cos(b); e = np.maximum(np.maximum(np.abs(u) - sx, np.abs(v) - sy), np.abs(w) - sz); q = e if q is None else np.minimum(q, e)
        q = np.minimum(q, np.maximum(np.abs(L(x + .35, y - .12) - .20) - .035, np.abs(z + .32) - .07)); return np.maximum(q - .006 + .008 * noise((x, y, z), 9, 2), -(y + .05))
    solid(s, f, (-.95, -.08, -.85), (.95, .62, .95), .015, 1300, lambda P, N, a: mixc([.15, .15, .155], [.30, .105, .035], on(-.25, .35, nz(P, 5, 3) + nz(P, 17, 4) * .5)[:, None]), d, .55)
@thing('sapling')
def _(s, d):        # a young fir, whole branches of needles
    H = 1.5; tube(s, [(0, -.05, 0), (0, H * .5, 0), (.02, H, 0)][:: 1 if d < 2 else 2], [.032, .020, .006][:: 1 if d < 2 else 2], BARK, [6, 5, 3, 3][d], (0, .2)); n = [62, 34, 16, 7][d]
    for i in range(n):
        f = (i + .5) / n; a = i * 2.4; l = .62 * (1 - f) ** .85 + .07; o = np.array([0, H * (.10 + .88 * f), 0]); c = GREEN(.1 + .3 * rnd.random()) * [.55, .80, .9]; z = math.sqrt(62 / n)
        if d >= 2: blade(s, arc(o, a, .30 + .6 * f, l, .55, 3), l * .20 * z, c * .6, c * 1.5, (.1, .4), .5, .8, .3 if d == 2 else 0); continue
        p = arc(o, a, .30 + .6 * f, l, .55, 4); T = unit(p[-1] - p[0]); S = unit(np.cross(T, UP)); m = [9, 5][d]
        for j in range(m): q = j / m; oo = np.array([np.interp(q, np.linspace(0, 1, 4), p[:, e]) for e in range(3)]); w = l * .34 * (1 - q * .7) + .02; [leaf(s, oo, S * sg + T * 1.1 + UP * .1, UP, w, w * .22 * z, c * (.55 + .5 * q), .1 + .3 * q, .5, .8, 1, c * 1.5) for sg in (-1, 1)]
        leaf(s, p[-2], T, UP, l * .4, l * .08 * z, c, .4, .5, .8, 1, c * 1.7)

def build(out, only):
    global rnd
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    total = [0] * 4
    for name, f in THINGS.items():
        if only and name not in only: continue
        row = []
        for d in range(4):
            rnd = np.random.default_rng(sum(map(ord, name)) * 7); s = Soup(); f(s, d); P, N, C, Uv, F = (np.concatenate(x) for x in (s.P, s.N, s.C, s.U, s.F)); A = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1); F = F[A > 1e-9]; fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); w = (fn * N[F].sum(1)).sum(1) < 0; F[w] = F[w][:, ::-1]; row.append(len(F)); total[d] += len(F)
            me = bpy.data.meshes.new(f'{name}_{d}'); me.from_pydata(np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).tolist(), [], F.tolist()); me.normals_split_custom_set_from_vertices(unit(np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1)).tolist()); ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.clip(C, 0, 1).astype(np.float32).ravel()); uv = me.uv_layers.new(name='UVMap'); li = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', li); q = Uv[li].astype(np.float32).copy(); q[:, 1] = 1 - q[:, 1]; uv.data.foreach_set('uv', q.ravel()); ob = bpy.data.objects.new(f'{name}_{d}', me); bpy.context.scene.collection.objects.link(ob)
        print(f'{name:12s} triangles {row}', flush=True)
    print('all', total); bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_normals=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_materials='NONE', export_yup=True)
if __name__ == '__main__': build(sys.argv[1], sys.argv[2].split(',') if len(sys.argv) > 2 else None)
