"""The hero's armor, our own design: layered plates of dark plasma steel and pale ceramic over the liquid metal, with seams, bolts, slats, pistons, spine, thrusters and a helmet.
Every plate is drawn flat on a map of the body part it covers (metres around, metres along) and then laid over a smoothed hull of the body, so it fits and never cuts into him. Edges are bevelled; the finest lines come from the picture assets/tex armor_n (tools/build_panels.py), for which every plate gets its place.
usage: build_armor.py <hero.glb with the body> <out.glb>     takes off the old armor first. Material names are what src/render/suit.ts looks for."""
import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector, Matrix; from mathutils.bvhtree import BVHTree; from mathutils.geometry import delaunay_2d_cdt
src, out = sys.argv[1:3]; OLD = {'armor2.fine', 'helm.fine', 'armor3.fine', 'armor', 'armor2', 'armor3', 'glow', 'core', 'helm', 'visor', 'helmglow', 'helm2', 'helm3'}
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); D = bpy.data; arm = [o for o in D.objects if o.type == 'ARMATURE'][0]; arm.data.pose_position = 'REST'; H = D.objects['Hero']
for o in list(D.objects):
    if o.name.startswith('Icosphere'): D.objects.remove(o)
names = [m.name for m in H.data.materials]; me = H.data; co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
BODY = BVHTree.FromPolygons([Vector(c) for c in co], [tuple(p.vertices) for p in me.polygons if names[p.material_index] in ('suit', 'MI_Superhero_Male')])
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if names[f.material_index] in OLD], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(me); bm.free()
MAT = {}
def mat(n, c, r, m, e=0):
    q = D.materials.get(n) or D.materials.new(n); q.use_nodes = True; b = q.node_tree.nodes.get('Principled BSDF')
    if b: b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = m; b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = e
    MAT[n] = q
mat('armor', (.045, .052, .066), .42, .85); mat('armor2', (.50, .53, .56), .36, .35); mat('armor3', (.42, .115, .022), .40, .55); mat('glow', (.1, .6, 1), .3, 0, 4); mat('core', (.1, .5, 1), .2, 0, 3); mat('helm', (.045, .052, .066), .42, .85); mat('helm2', (.50, .53, .56), .36, .35); mat('helm3', (.42, .115, .022), .40, .55); mat('visor', (.01, .03, .08), .08, .6); mat('helmglow', (.1, .6, 1), .3, 0, 4)
def fine(m): q = MAT[m[:-5]].copy(); q.name = m; return q      # bolts: phones leave them out
un = lambda v: np.asarray(v, float) / (np.linalg.norm(v) + 1e-12); rng = np.random.default_rng(11); PIECES = []; DENSE = .32      # metres that the picture of seams covers
def blur(R, n, wrap):
    for _ in range(n):
        a = np.roll(R, 1, 1) + np.roll(R, -1, 1) if wrap else np.concatenate([R[:, :1], R[:, :-1]], 1) + np.concatenate([R[:, 1:], R[:, -1:]], 1); b = np.concatenate([R[:1], R[:-1]]) + np.concatenate([R[1:], R[-1:]]); R = (R * 2 + a + b) / 6
    return R
class Limb:
    """a map around a line: a = metres around (0 = the side `front`, + towards `side`), b = metres along"""
    def __init__(s, A, B, front, side, R0, reach, soft=14, ext=(0, 0)):
        s.A, s.B = np.array(A, float), np.array(B, float); s.T = un(s.B - s.A); s.L = np.linalg.norm(s.B - s.A); s.f = un(np.array(front, float) - s.T * np.dot(front, s.T)); s.o = np.cross(s.T, s.f); s.o *= np.sign(np.dot(s.o, side)); s.R0 = R0; s.n, s.m = 24, 48; s.b0, s.b1 = -ext[0], s.L + ext[1]; R = np.full((s.n, s.m), np.nan)
        for i in range(s.n):
            c = s.A + s.T * (s.b0 + (s.b1 - s.b0) * i / (s.n - 1))
            for j in range(s.m):
                t = j / s.m * 2 * math.pi; d = s.f * math.cos(t) + s.o * math.sin(t); h = BODY.ray_cast(Vector(c + d * reach), Vector(-d), reach)
                if h[0] is not None: R[i, j] = reach - h[3]
        ok = np.nanmedian(R); R = np.where(np.isnan(R), ok, R); S = blur(R, soft, True)
        for _ in range(3): S = blur(np.maximum(S, R + .001), 5, True)
        s.R = S
    def at(s, a, b, h): 
        t = a / s.R0; x = (t / (2 * math.pi) * s.m) % s.m; y = min(s.n - 1.001, max(0, (b - s.b0) / (s.b1 - s.b0) * (s.n - 1))); i, j = int(y), int(x) % s.m; u, v = y - i, x - int(x); R = s.R; k = (j + 1) % s.m; r = (R[i, j] * (1 - v) + R[i, k] * v) * (1 - u) + (R[i + 1, j] * (1 - v) + R[i + 1, k] * v) * u; d = s.f * math.cos(t) + s.o * math.sin(t); return s.A + s.T * b + d * (r + h), d
class Ball:
    """a map around a point, seen from outside along `d`: a to the side, b up. Radii are felt from the body, or given as an ellipsoid"""
    def __init__(s, c, d, up, R0, reach=.2, size=None, soft=10, side=None):
        s.c = np.array(c, float); s.d = un(d); s.u = un(np.array(up, float) - s.d * np.dot(up, s.d)); s.s = np.cross(s.u, s.d); s.R0 = R0; s.size = size
        if side is not None and np.dot(s.s, side) < 0: s.s = -s.s
        if size is None:
            n = 25; R = np.full((n, n), np.nan); s.n = n; s.w = R0 * 1.9
            for i in range(n):
                for j in range(n):
                    q = s.dir((j / (n - 1) * 2 - 1) * s.w, (i / (n - 1) * 2 - 1) * s.w); h = BODY.ray_cast(Vector(s.c + q * reach), Vector(-q), reach)
                    if h[0] is not None: R[i, j] = reach - h[3]
            R = np.where(np.isnan(R), np.nanmedian(R), R); S = blur(R, soft, False)
            for _ in range(3): S = blur(np.maximum(S, R + .001), 4, False)
            s.R = S
    def dir(s, a, b): r = math.hypot(a, b); t = r / s.R0; return s.d if r < 1e-9 else s.d * math.cos(t) + (s.s * a + s.u * b) / r * math.sin(t)
    def at(s, a, b, h):
        q = s.dir(a, b)
        if s.size is not None: r = 1 / math.sqrt(sum((q[i] / s.size[i]) ** 2 for i in range(3))); n = un(q / np.array(s.size) ** 2); return s.c + q * r + n * h, n
        n = s.n; x = min(n - 1.001, max(0, (a / s.w + 1) / 2 * (n - 1))); y = min(n - 1.001, max(0, (b / s.w + 1) / 2 * (n - 1))); i, j = int(y), int(x); u, v = y - i, x - j; R = s.R; r = (R[i, j] * (1 - v) + R[i, j + 1] * v) * (1 - u) + (R[i + 1, j] * (1 - v) + R[i + 1, j + 1] * v) * u; return s.c + q * (r + h), q
class Flat:
    """a flat map: origin, right, up"""
    def __init__(s, c, r, u): s.c, s.s, s.u = np.array(c, float), un(r), un(u); s.n = np.cross(s.s, s.u)
    def at(s, a, b, h): return s.c + s.s * a + s.u * b + s.n * h, s.n
def area(P): return sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P))) / 2
def shrink(P, k):
    n = len(P); Q = []
    for i in range(n):
        a, b, c = (np.array(P[j % n], float) for j in (i - 1, i, i + 1)); u, v = un(b - a), un(c - b); nu, nv = np.array([-u[1], u[0]]), np.array([-v[1], v[0]]); m = un(nu + nv); Q.append(tuple(b + m * k / max(.45, np.dot(m, nu))))
    return Q
def rounded(P, r):
    if not r: return P
    Q = []; n = len(P)
    for i in range(n):
        a, b, c = (np.array(P[j % n], float) for j in (i - 1, i, i + 1)); k = min(r, np.linalg.norm(a - b) * .42, np.linalg.norm(c - b) * .42); Q += [tuple(b + un(a - b) * k), tuple(b + un(c - b) * k)]
    return Q
def cut(P, step):
    Q = []
    for i in range(len(P)): a, b = np.array(P[i], float), np.array(P[(i + 1) % len(P)], float); k = max(1, int(math.ceil(np.linalg.norm(b - a) / step))); Q += [tuple(a + (b - a) * j / k) for j in range(k)]
    return Q
def piece(V, F, UV, m, w, sharp=32): PIECES.append((np.array(V), F, np.array(UV), m, w, sharp))
def plate(ch, P, h0, h1, m, w, bevel=.003, corner=.004, step=.026, crown=0., ridge=0., hole=None, tilt=0., flip=False):
    """a plate with an outline P, from h0 to h1 above the hull. crown lifts its middle, ridge folds it along a = its middle, tilt lifts its lower edge over the next one"""
    if flip: P = [(-a, b) for a, b in P]
    if area(P) < 0: P = P[::-1]
    P = rounded(P, corner); O = cut(P, step); I = cut(shrink(P, bevel), step) if False else shrink(O, bevel); A = np.array(O); mid = (A.min(0) + A.max(0)) / 2; half = (A.max(0) - A.min(0)) / 2 + 1e-9; n = len(O); off = rng.random(2)
    def lift(a, b): x, y = (a - mid[0]) / half[0], (b - mid[1]) / half[1]; return crown * max(0, 1 - x * x) * max(0, 1 - y * y) + ridge * (1 - min(1, abs(x))) - tilt * y
    V, UV = [], []
    def put(a, b, h): V.append(ch.at(a, b, h)[0]); UV.append((a / DENSE + off[0], b / DENSE + off[1])); return len(V) - 1
    r0 = [put(a, b, h0 + lift(a, b) * .4) for a, b in O]; r1 = [put(a, b, h1 - bevel * .9 + lift(a, b)) for a, b in O]; F = []
    G = [I]; xs = np.arange(A[:, 0].min() + step * .5, A[:, 0].max(), step); ys = np.arange(A[:, 1].min() + step * .5, A[:, 1].max(), step); inside = []
    if ridge: xs = np.unique(np.concatenate([xs, [mid[0]]]))
    def inn(p, Q):
        c = False
        for i in range(len(Q)):
            (x0, y0), (x1, y1) = Q[i - 1], Q[i]
            if (y0 > p[1]) != (y1 > p[1]) and p[0] < (x1 - x0) * (p[1] - y0) / (y1 - y0) + x0: c = not c
        return c
    S = shrink(O, bevel + step * .30)
    inside = [(x, y) for x in xs for y in ys if inn((x, y), S) and (hole is None or not inn((x, y), shrink(hole, -step * .2)))]
    pts = [Vector(p) for p in I] + [Vector(p) for p in inside]; edges = [(i, (i + 1) % n) for i in range(n)]; hn = 0
    if hole is not None: hole = hole if area(hole) > 0 else hole[::-1]; HO = cut(hole, step * .7); hn = len(HO); base = len(pts); pts += [Vector(p) for p in HO]; edges += [(base + i, base + (i + 1) % hn) for i in range(hn)]
    vc, _, fc, *_ = delaunay_2d_cdt(pts, edges, [list(range(n))], 1 if hole is None else 0, 1e-6); idx = [put(p[0], p[1], h1 + lift(p[0], p[1])) for p in vc]
    for f in fc:
        g = [(vc[i][0], vc[i][1]) for i in f]; c = np.mean(g, 0)
        if hole is not None and (inn(c, hole) or not inn(c, I)): continue
        f = [idx[i] for i in f]; F.append(f if area(g) > 0 else f[::-1])
    r2 = idx[:n]
    for i in range(n): j = (i + 1) % n; F += [[r0[i], r0[j], r1[j], r1[i]], [r1[i], r1[j], r2[j], r2[i]]]
    if hn: k = idx[base:base + hn]; lo = [put(p[0], p[1], h0) for p in HO]; F += [[k[i], lo[i], lo[(i + 1) % hn], k[(i + 1) % hn]][::-1] for i in range(hn)]
    if isinstance(ch, (Limb, Ball)):      # which way is out? depends on the handedness of the map
        a, b = mid; p, q, r = ch.at(a, b, 0)[0], ch.at(a + .004, b, 0)[0], ch.at(a, b + .004, 0)[0]
        if np.dot(np.cross(q - p, r - p), ch.at(a, b, 0)[1]) < 0: F = [f[::-1] for f in F]
    piece(V, F, UV, m, w)
def sym(P): return [(a, b) for a, b in P] + [(-a, b) for a, b in reversed(P) if abs(a) > 1e-6]
grown = lambda P, k=1.24: [(a * k, b * k) for a, b in sym(P)]
def quad(a0, b0, a1, b1, sl=0., se=None): se = sl if se is None else se; return [(a0, b0), (a1, b0 + sl), (a1, b1 + se), (a0, b1)]
def bar(p, q, w): p, q = np.array(p, float), np.array(q, float); d = un(q - p); n = np.array([-d[1], d[0]]) * w / 2; return [tuple(p - n), tuple(q - n), tuple(q + n), tuple(p + n)]
def groove(ch, p, q, w, h, m, w8, k=.0022, flip=False):
    """a light that lies in its own frame"""
    plate(ch, bar(p, q, w + .007), h - .003, h + .0012, 'helm' if m.startswith('helm') else 'armor', w8, .0015, .002, flip=flip); plate(ch, bar(p, q, w), h - .001, h + k, m, w8, .0008, .0012, flip=flip)
def turned(c, ax, prof, m, w, n=16, ref=(1, .03, .02), cap=True, uvk=1.):
    """a turned part: prof = [(along, radius)]"""
    c, ax = np.array(c, float), un(ax); A = un(np.cross(ax, ref)); B = np.cross(ax, A); V, F, UV = [], [], []; o = rng.random(2)
    for i, (z, r) in enumerate(prof):
        for j in range(n): t = j / n * 2 * math.pi; V.append(c + ax * z + (A * math.cos(t) + B * math.sin(t)) * r); UV.append((t * .03 / DENSE + o[0], sum(math.hypot(prof[k + 1][0] - prof[k][0], prof[k + 1][1] - prof[k][1]) for k in range(i)) / DENSE + o[1]))
    for i in range(len(prof) - 1):
        for j in range(n): k = (j + 1) % n; F.append([i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j])
    if cap: F += [list(range(n))[::-1], [(len(prof) - 1) * n + j for j in range(n)]]
    piece(V, F, UV, m, w, 38)
def bolt(ch, a, b, h, w, r=.0042, m='armor2', flip=False): a = -a if flip else a; p, n = ch.at(a, b, h); m += '.fine'; turned(p, n, [(-.002, r), (.0012, r), (.0019, r * .8), (.0019, r * .5), (.0008, r * .42)], m, w, 6)
def hose(pts, r, m, w, n=7, rib=0.):
    P = np.array(pts, float); k = len(P) * 5; t = np.linspace(0, 1, k); T0 = np.linspace(0, 1, len(P)); Q = np.stack([np.interp(t, T0, P[:, i]) for i in range(3)], 1)
    for _ in range(6): Q[1:-1] = (Q[:-2] + Q[1:-1] * 2 + Q[2:]) / 4
    T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; A = np.array([un(np.cross(d, (.3, .2, .9) if abs(d[2]) < .9 else (1, 0, 0))) for d in T]); B = np.cross(T, A); V, F, UV = [], [], []
    for i in range(k):
        for j in range(n): a = j / n * 2 * math.pi; V.append(Q[i] + (A[i] * math.cos(a) + B[i] * math.sin(a)) * r * (1 + rib * (i % 2))); UV.append((j / n * .1, i * .01 / DENSE))
    for i in range(k - 1):
        for j in range(n): e = (j + 1) % n; F.append([i * n + j, i * n + e, (i + 1) * n + e, (i + 1) * n + j])
    piece(V, F + [list(range(n))[::-1], [(k - 1) * n + j for j in range(n)]], UV, m, w, 60)
def slats(ch, a0, a1, b0, b1, n, h, m, w, sl=0., flip=False):
    """cooling slats in a dark frame"""
    plate(ch, quad(a0 - .004, b0 - .004, a1 + .004, b1 + .004, sl), h - .004, h + .0005, 'armor' if not m.startswith('helm') else 'helm', w, .0015, .002, flip=flip); d = (b1 - b0) / n
    for i in range(n): plate(ch, quad(a0, b0 + d * i + d * .18, a1, b0 + d * i + d * .78, sl), h, h + .0042, m, w, .0012, .001, .03, tilt=.0012, flip=flip)

# ======== maps of the body (left side; the right one is its mirror image)
S3, S2, S1, PV = {'spine_03': 1}, {'spine_02': 1}, {'spine_01': 1}, {'pelvis': 1}; CH = {'spine_03': .7, 'spine_02': .3}
front = Limb((0, .015, .95), (0, .015, 1.52), (0, -1, 0), (1, 0, 0), .14, .30, 18); back = Limb((0, .015, .95), (0, .015, 1.52), (0, 1, 0), (1, 0, 0), .14, .30, 18); hips = Limb((0, .03, .80), (0, .03, 1.06), (0, -1, 0), (1, 0, 0), .15, .30, 16)
# ---- chest: a dark shell, pale breast plates that leave room for the heart, and a collar
ring = [(.066 * math.cos(t), .385 + .066 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 9)[:-1] + math.pi / 8]; heart = front.at(0, .385, 0)
plate(front, sym([(0, .262), (.085, .270), (.150, .292), (.232, .330), (.232, .455), (.196, .505), (.120, .545), (.050, .530), (0, .515)]), .002, .011, 'armor', S3, .004, .008, .03)
for f in (False, True):
    plate(front, [(.040, .508), (.118, .528), (.178, .488), (.205, .440), (.196, .372), (.150, .330), (.088, .318), (.072, .345), (.083, .385), (.072, .425), (.040, .450), (.014, .457), (.014, .495)], .010, .023, 'armor2', S3, .0045, .006, .024, crown=.006, flip=f)
    plate(front, [(.100, .512), (.120, .517), (.176, .476), (.196, .432), (.184, .428), (.165, .466)], .024, .0285, 'armor3', S3, .002, .003, flip=f); groove(front, (.092, .332), (.188, .380), .0055, .0265, 'glow', S3, flip=f)
    plate(front, [(.098, .440), (.150, .452), (.160, .420), (.146, .392), (.106, .398)], .025, .0315, 'armor', S3, .0025, .004, crown=.002, flip=f); slats(front, .112, .146, .405, .437, 3, .0325, 'armor2', S3, .003, f)
    for a, b in ((.030, .472), (.060, .507), (.188, .400), (.104, .335)): bolt(front, a, b, .0265, S3, flip=f)
    plate(front, [(.026, .302), (.090, .296), (.140, .308), (.112, .322), (.080, .312), (.052, .322)], .010, .019, 'armor', S3, .003, .003, flip=f)
plate(front, ring, .010, .026, 'armor', S3, .005, 0, .03, hole=[(.040 * math.cos(t), .385 + .040 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 17)[:-1]])
p, n = front.at(0, .385, .012); turned(p, n, [(0, .0475), (.014, .0475), (.0175, .044), (.0175, .0385), (.010, .036), (.006, .0355)], 'armor2', S3, 28, cap=False); turned(p, n, [(.002, .0355), (.0095, .034), (.0135, .026), (.0155, .014), (.016, .001)], 'core', S3, 24, cap=False)
for k in range(8): t = k / 8 * 2 * math.pi + math.pi / 8; bolt(front, .0565 * math.cos(t), .385 + .0565 * math.sin(t), .0265, S3, .0034)
for k in (1, 3, 5, 7): t = k / 4 * math.pi; plate(front, [(math.cos(t + s) * r, .385 + math.sin(t + s) * r) for s, r in ((-.13, .0535), (-.05, .074), (.05, .074), (.13, .0535))], .0265, .0305, 'armor3', S3, .0015, .001)
# ---- belly: bands like the tail of a crayfish, each over the one below; slats at the sides
for i, (b0, b1, w0, w1) in enumerate([(.212, .268, .096, .104), (.164, .220, .088, .096), (.116, .172, .082, .088), (.070, .124, .074, .082)]):
    w = [CH, S2, {'spine_02': .5, 'spine_01': .5}, S1][i]; plate(front, sym([(0, b0 - .006), (w0 * .62, b0), (w0, b0 + .014), (w1, b1 - .008), (w1 * .7, b1), (0, b1)]), .002, .013, 'armor', w, .0035, .003, .024, tilt=.0035); plate(front, sym([(0, b0 + .002), (.026, b0 + .005), (.034, b0 + .018), (.030, b1 - .012), (0, b1 - .010)]), .013, .020, 'armor2', w, .003, .003, .024, tilt=.003, ridge=.003)
    for f in (False, True):
        plate(front, [(w0 * .50, b0 + .012), (w0 * .88, b0 + .020), (w1 * .86, b1 - .015), (w1 * .52, b1 - .012)], .0135, .0175, 'armor', w, .002, .003, tilt=.0025, flip=f); bolt(front, w0 * .93, b0 + .026, .0135, w, .0036, flip=f)
        plate(front, [(w0 + .014, b0 + .010), (.158 - i * .004, b0 + .032), (.170 - i * .005, b1 + .014), (w1 + .014, b1 - .006)], .002, .012, ['armor2', 'armor', 'armor2', 'armor'][i], w, .003, .004, .024, tilt=.003, flip=f)
        if i in (1, 2): groove(front, (w0 + .030, b0 + .028), (.148, b0 + .044), .004, .0135, 'glow', w, flip=f)
# ---- back: shoulder blades, a spine of vertebrae, and the pack with its two thrusters
plate(back, sym([(0, .250), (.090, .256), (.190, .300), (.214, .380), (.205, .470), (.130, .540), (0, .535)]), .002, .011, 'armor', S3, .004, .008, .032)
for f in (False, True):
    plate(back, [(.105, .505), (.150, .512), (.194, .455), (.200, .372), (.170, .318), (.126, .330), (.118, .420)], .010, .022, 'armor2', S3, .004, .006, .026, crown=.005, flip=f); plate(back, [(.140, .490), (.152, .492), (.186, .444), (.176, .438)], .024, .028, 'armor3', S3, .0018, .002, flip=f); slats(back, .140, .178, .345, .395, 4, .0245, 'armor', S3, .004, f)
    for i in range(3): b0 = .070 + i * .060; w = [S1, S2, CH][i]; plate(back, [(.030, b0), (.105, b0 + .012), (.150, b0 + .030), (.150, b0 + .064), (.100, b0 + .060), (.030, b0 + .052)], .002, .012, 'armor', w, .003, .004, .026, tilt=.003, flip=f); plate(back, [(.060, b0 + .018), (.098, b0 + .024), (.098, b0 + .046), (.060, b0 + .040)], .012, .0165, 'armor2', w, .002, .003, flip=f)
for i in range(5): b0 = .050 + i * .046; w = [S1, S1, S2, S2, CH][i]; plate(back, sym([(0, b0 - .004), (.020, b0 + .006), (.024, b0 + .030), (.012, b0 + .046), (0, b0 + .048)]), .004, .021, 'armor2', w, .004, .002, .02, ridge=.007, tilt=.003); plate(back, bar((-.005, b0 + .023), (.005, b0 + .023), .007), .020, .0305, 'glow' if i % 2 else 'armor', w, .0015, .001)
pack = Flat((0, .158, 1.325), (-1, 0, 0), (0, 0, 1))
plate(pack, sym([(0, -.135), (.040, -.128), (.058, -.090), (.062, .080), (.046, .108), (0, .114)]), -.030, .028, 'armor', S3, .007, .006, .05, ridge=.008); plate(pack, sym([(0, -.108), (.026, -.100), (.036, -.070), (.036, .060), (.024, .086), (0, .090)]), .028, .040, 'armor2', S3, .004, .004, .05, ridge=.006); plate(pack, sym([(0, .020), (.016, .026), (.016, .060), (0, .070)]), .0405, .049, 'armor3', S3, .003, .002, .05); groove(pack, (0, -.075), (0, .005), .009, .0445, 'glow', S3)
for s in (-1, 1):
    for i in range(3): plate(pack, [(s * .044, -.085 + i * .05), (s * .056, -.080 + i * .05), (s * .056, -.052 + i * .05), (s * .044, -.047 + i * .05)], .027, .034, 'armor', S3, .0025, .002)
    c = (s * .104, .168, 1.395); turned(c, (0, .10, -1), [(-.006, .018), (0, .030), (.012, .037), (.050, .0395), (.054, .0365), (.060, .0365), (.064, .0405), (.130, .0405), (.134, .037), (.140, .037), (.144, .0395), (.186, .035), (.200, .031)], 'armor', S3, 20); turned(c, (0, .10, -1), [(.066, .0418), (.072, .0428), (.120, .0428), (.126, .0418)], 'armor2', S3, 20, cap=False)
    turned(c, (0, .10, -1), [(.196, .033), (.208, .0375), (.236, .0395), (.240, .0375), (.226, .030), (.212, .022)], 'armor2', S3, 20, cap=False); turned(c, (0, .10, -1), [(.214, .0325), (.222, .022), (.216, .002)], 'glow', S3, 16, cap=False)
    fin = Flat((s * .146, .172, 1.345), (0, 1, 0), (0, 0, 1)); q = [(-.030, -.030), (.030, -.085), (.052, -.092), (.040, .010), (-.004, .078), (-.030, .070)]; plate(fin, q, -.004, .005, 'armor2', S3, .0025, .003, .05); plate(fin, q[::-1], -.005, -.004, 'armor2', S3, .0008, .003, .05); plate(fin, [(.020, -.060), (.040, -.078), (.032, .004), (.012, .030)], .005, .008, 'armor3', S3, .0015, .002, .05)
    hose([(s * .060, .175, 1.40), (s * .075, .150, 1.455), (s * .105, .090, 1.487), (s * .118, .030, 1.478)], .0085, 'armor', S3, 8, .16); hose([(s * .050, .165, 1.205), (s * .085, .150, 1.16), (s * .125, .105, 1.13), (s * .145, .040, 1.145)], .0075, 'armor', S3, 8, .16)
# ---- belt and hips
for f in (False, True):
    plate(hips, [(.000, .196), (.250, .206), (.250, .246), (.000, .238)], .004, .015, 'armor', PV, .003, .002, .03, flip=f); H2 = Limb((0, .03, .80), (0, .03, 1.06), (0, 1, 0), (1, 0, 0), .15, .30, 16) if not f else H2; plate(H2, [(.000, .200), (.232, .206), (.232, .246), (.000, .242)], .004, .015, 'armor', PV, .003, .002, .03, flip=f)
    for a0, k in ((.070, 'armor2'), (.112, 'armor'), (.166, 'armor2')): plate(hips, quad(a0, .196, a0 + .034, .243), .015, .034, k, PV, .005, .004, .03, flip=f); plate(hips, quad(a0 + .003, .224, a0 + .031, .241), .034, .0385, 'armor', PV, .0018, .002, .03, flip=f); bolt(hips, a0 + .017, .212, .034, PV, .0038, 'armor3', f)
    for a0 in (.060, .130): plate(H2, quad(a0, .198, a0 + .050, .244), .015, .030, 'armor', PV, .004, .004, .03, flip=f); slats(H2, a0 + .010, a0 + .040, .206, .236, 3, .0305, 'armor2', PV, 0, f)
plate(hips, sym([(0, .186), (.030, .192), (.044, .212), (.038, .250), (0, .258)]), .014, .030, 'armor2', PV, .005, .003, .03, ridge=.006); plate(hips, sym([(0, .206), (.016, .214), (.016, .232), (0, .240)]), .0335, .040, 'glow', PV, .002, .002, .03)
plate(hips, sym([(0, .050), (.022, .062), (.050, .130), (.062, .190), (0, .192)]), .004, .018, 'armor', PV, .004, .004, .03, ridge=.004); plate(hips, sym([(0, .080), (.016, .096), (.034, .150), (.036, .178), (0, .180)]), .019, .026, 'armor2', PV, .003, .003, .03, ridge=.004); plate(H2, sym([(0, .070), (.040, .090), (.074, .150), (.080, .192), (0, .196)]), .004, .016, 'armor', PV, .004, .004, .03)

LEFT = len(PIECES)      # from here on everything is made once and mirrored
# ---- thighs: a hanging skirt of two scales, a front plate, straps behind
TH, CA = {'thigh_l': 1}, {'calf_l': 1}; th = Limb((.114, .036, .955), (.114, .036, .545), (0, -1, 0), (1, 0, 0), .085, .135, 16)
plate(th, [(-.072, .085), (-.030, .060), (.050, .070), (.066, .120), (.058, .250), (.026, .322), (-.030, .322), (-.068, .250)], .003, .015, 'armor', TH, .004, .007, .028, crown=.004); plate(th, [(-.046, .110), (.022, .094), (.036, .130), (.030, .228), (.006, .292), (-.024, .292), (-.050, .222)], .015, .025, 'armor2', TH, .004, .006, .028, crown=.004, ridge=.004)
plate(th, [(-.030, .250), (.014, .250), (.004, .282), (-.020, .282)], .0285, .0325, 'armor3', TH, .0018, .002); groove(th, (-.040, .140), (-.040, .215), .0045, .0275, 'glow', TH)
plate(th, [(.072, .012), (.170, .000), (.196, .050), (.184, .128), (.130, .158), (.078, .130)], .010, .024, 'armor2', {'thigh_l': .7, 'pelvis': .3}, .0045, .007, .028, crown=.005); plate(th, [(.078, .120), (.180, .110), (.188, .190), (.160, .250), (.108, .262), (.074, .200)], .003, .016, 'armor', TH, .004, .006, .028, tilt=-.003)
plate(th, [(.092, .016), (.158, .010), (.172, .028), (.096, .036)], .0255, .030, 'armor3', {'thigh_l': .7, 'pelvis': .3}, .0018, .003); slats(th, .112, .158, .056, .112, 4, .0285, 'armor', {'thigh_l': .7, 'pelvis': .3}, -.004)
plate(th, [(.106, .158), (.160, .152), (.162, .214), (.146, .238), (.110, .242)], .0165, .036, 'armor', TH, .006, .005, .03); plate(th, [(.114, .168), (.152, .164), (.154, .200), (.114, .204)], .036, .041, 'armor2', TH, .0025, .003); groove(th, (.120, .222), (.148, .218), .005, .0375, 'glow', TH)
for a, b in ((-.056, .150), (-.056, .235), (.050, .140), (.172, .060), (.090, .060), (.090, .170), (.176, .180)): bolt(th, a, b, .0155 if abs(a) < .06 or b > .15 else .0265, TH)
for b in (.150, .225): plate(th, quad(-.270, b, -.076, b + .020), .003, .010, 'armor', TH, .002, .001, .03); plate(th, quad(.190, b + .004, .268, b + .016), .003, .009, 'armor', TH, .002, .001, .03); plate(th, quad(-.190, b - .006, -.160, b + .026), .009, .016, 'armor2', TH, .0025, .003)
plate(th, [(.196, .050), (.338, .050), (.330, .120), (.290, .142), (.244, .142), (.204, .120)], .003, .014, 'armor', {'thigh_l': .8, 'pelvis': .2}, .004, .007, .028, crown=.005); plate(th, [(.226, .066), (.308, .066), (.300, .104), (.267, .116), (.234, .104)], .015, .022, 'armor2', {'thigh_l': .8, 'pelvis': .2}, .003, .004, .028, crown=.003); plate(th, [(.222, .262), (.312, .262), (.300, .330), (.267, .344), (.234, .330)], .003, .013, 'armor', TH, .004, .006, .028, crown=.004)
# ---- knees: three scales, one over the other
kn = Ball((.114, .030, .545), (0, -1, .05), (0, 0, 1), .062, .13, side=(1, 0, 0)); K = {'calf_l': .6, 'thigh_l': .4}
plate(kn, sym([(0, .070), (.034, .060), (.052, .030), (.040, .016), (0, .018)]), .006, .017, 'armor', {'thigh_l': .75, 'calf_l': .25}, .0035, .004, .022, tilt=.003); plate(kn, sym([(0, -.072), (.030, -.062), (.050, -.034), (.040, -.014), (0, -.016)]), .006, .017, 'armor', CA, .0035, .004, .022)
plate(kn, sym([(0, .040), (.032, .030), (.047, .002), (.034, -.030), (0, -.042)]), .012, .030, 'armor2', K, .005, .003, .02, crown=.005, ridge=.006); plate(kn, sym([(0, .020), (.014, .008), (.014, -.010), (0, -.022)]), .039, .0435, 'armor3', K, .002, .001); [bolt(kn, a, 0, .034, K, .004) for a in (-.032, .032)]
# ---- shins: a long keel in front, side shells, pistons and slats behind
ca = Limb((.114, .037, .505), (.114, .086, .095), (0, -1, 0), (1, 0, 0), .065, .12, 16, (.01, .02))
plate(ca, sym([(0, .010), (.030, .022), (.046, .060), (.040, .220), (.024, .330), (0, .345)]), .004, .020, 'armor2', CA, .005, .005, .028, ridge=.009, crown=.002); plate(ca, sym([(0, .050), (.014, .066), (.016, .180), (.006, .230), (0, .234)]), .0265, .031, 'armor', CA, .002, .002, .03, ridge=.004); plate(ca, sym([(0, .262), (.012, .270), (.008, .306), (0, .314)]), .027, .031, 'armor3', CA, .0015, .001, .03, ridge=.004)
for s in (1, -1):
    plate(ca, [(s * .050, .034), (s * .100, .020), (s * .132, .060), (s * .122, .200), (s * .092, .310), (s * .040, .338), (s * .034, .326), (s * .052, .200)], .003, .014, 'armor', CA, .004, .006, .028, crown=.004); groove(ca, (s * .061, .075), (s * .054, .235), .005, .0145, 'glow', CA); plate(ca, [(s * .080, .060), (s * .112, .070), (s * .108, .170), (s * .080, .215)], .0155, .022, 'armor2' if s > 0 else 'armor', CA, .003, .004, .028); slats(ca, s * .086, s * .104, .100, .160, 4, .023, 'armor', CA)
    for b in (.045, .250, .300): bolt(ca, s * (.108 if b < .1 else .076), b, .0165, CA)
    p0, p1 = ca.at(s * .158, .050, .012)[0], ca.at(s * .150, .320, .016)[0]; d = p1 - p0; l = np.linalg.norm(d); turned(p0, d, [(-.008, .007), (0, .0105), (l * .52, .0105), (l * .54, .008), (l * .54, .0055), (l, .0055), (l + .004, .009), (l + .014, .009)], 'armor2', CA, 10)
cb = Limb((.114, .037, .505), (.114, .086, .095), (0, 1, 0), (1, 0, 0), .065, .12, 16, (.01, .02)); plate(cb, sym([(0, .030), (.036, .044), (.052, .090), (.044, .180), (.022, .240), (0, .246)]), .003, .016, 'armor', CA, .004, .005, .028, crown=.006); slats(cb, -.022, .022, .075, .165, 5, .0225, 'armor2', CA)
for b0 in (.262, .300): plate(cb, quad(-.100, b0, .100, b0 + .022), .002, .009, 'armor', CA, .002, .001, .03)
plate(ca, quad(-.203, .346, .203, .366), .003, .012, 'armor', CA, .002, .001, .03); plate(ca, quad(-.203, .371, .203, .386), .003, .010, 'armor2', {'foot_l': .6, 'calf_l': .4}, .002, .001, .03)
# ---- boots: a sole with a heel, scales over the instep, a pale toe cap, discs at the ankles
FO, BA = {'foot_l': 1}, {'ball_l': 1}; sole = Flat((.114, 0, 0), (1, 0, 0), (0, 1, 0)); S0 = [(-.032, .128), (.032, .128), (.044, .095), (.040, .030), (.052, -.040), (.056, -.095), (.046, -.150), (.018, -.186), (-.016, -.186), (-.040, -.150), (-.048, -.095), (-.044, -.040), (-.038, .030), (-.042, .095)]
plate(sole, [p for p in S0 if p[1] > -.06] + [(.052, -.058), (-.046, -.058)][:0], -.002, .030, 'armor', FO, .005, .006, .04); plate(sole, [(-.046, -.052), (.054, -.052)] + [p for p in S0 if p[1] < -.06], -.002, .026, 'armor', BA, .005, .006, .04)
for y, w, z in ((.112, .040, FO), (.070, .046, FO), (.020, .044, FO), (-.075, .058, BA), (-.115, .055, BA), (-.150, .046, BA)): plate(sole, quad(-w, y - .011, w + .004, y + .011), .004, .020, 'armor2', z, .003, .003, .05)
fo = Limb((.114, .105, .058), (.114, -.125, .040), (0, 0, 1), (1, 0, 0), .050, .12, 12)
for i, (b0, b1, w) in enumerate([(.070, .118, .066), (.108, .156, .064), (.146, .194, .066)]): plate(fo, sym([(0, b0), (w * .8, b0 + .006), (w, b0 + .020), (w * .92, b1), (0, b1 + .006)]), .003, .014, ['armor', 'armor2', 'armor'][i], FO, .0035, .004, .024, tilt=-.003)
to = Ball((.114, -.105, .032), (0, -.55, .83), (0, .83, .55), .055, .12, soft=8, side=(1, 0, 0)); plate(to, sym([(0, .030), (.046, .026), (.064, -.010), (.058, -.052), (.030, -.078), (0, -.084)]), .004, .018, 'armor2', BA, .005, .007, .022, crown=.003); plate(to, sym([(0, .008), (.022, .004), (.026, -.026), (0, -.040)]), .0215, .026, 'armor', BA, .0025, .003, .022); [bolt(to, a, -.044, .0185, BA) for a in (-.040, .040)]
he = Ball((.114, .085, .055), (0, 1, .1), (0, 0, 1), .050, .12, soft=8, side=(1, 0, 0)); plate(he, sym([(0, .042), (.040, .034), (.056, .004), (.048, -.030), (0, -.034)]), .003, .016, 'armor2', FO, .005, .006, .022, crown=.004); plate(he, sym([(0, .024), (.014, .016), (.012, -.012), (0, -.020)]), .0215, .027, 'armor3', FO, .002, .002)
for s in (1, -1): p = ca.at(s * .100, .392, .006); q = np.array([s * 1., .06, .0]); c = np.array([.114 + s * .040, .088, .098]); turned(c, q, [(0, .030), (.010, .030), (.014, .026), (.014, .020), (.011, .019)], 'armor', FO, 20, cap=False); turned(c, q, [(.010, .020), (.012, .019), (.012, .013)], 'glow', FO, 18, cap=False); turned(c, q, [(.006, .0135), (.016, .013), (.019, .009), (.019, .001)], 'armor2', FO, 12, cap=False)
# ---- shoulders: three scales of a wing case, the top one with a fin
UA, LA = {'upperarm_l': 1}, {'lowerarm_l': 1}; sh = Ball((.205, .062, 1.448), (.60, -.05, .80), (-.80, 0, .60), .100, .22, soft=12, side=(0, -1, 0)); W1, W2 = {'upperarm_l': .45, 'clavicle_l': .55}, {'upperarm_l': .75, 'clavicle_l': .25}
plate(sh, grown([(0, .088), (.050, .078), (.092, .036), (.098, -.010), (.060, -.034), (0, -.042)]), .012 + .005, .030 + .005, 'armor2', W1, .006, .010, .026, crown=.010, tilt=.004); plate(sh, grown([(0, -.026), (.062, -.018), (.100, -.002), (.096, -.046), (.056, -.072), (0, -.080)]), .006 + .005, .021 + .005, 'armor', W2, .005, .008, .026, crown=.006, tilt=.005); plate(sh, grown([(0, -.066), (.052, -.058), (.086, -.040), (.078, -.086), (.042, -.108), (0, -.114)]), .002 + .005, .013 + .005, 'armor', UA, .004, .007, .026, crown=.004, tilt=.004)
plate(sh, grown([(0, .070), (.040, .062), (.064, .040), (.056, .034), (.036, .050), (0, .056)]), .040 + .005, .046 + .005, 'armor3', W1, .002, .002); groove(sh, (-.064, .008), (.064, .008), .007, .0465, 'glow', W1); plate(sh, grown([(0, .040), (.026, .034), (.034, .020), (.0, .016)]), .0425 + .005, .049 + .005, 'armor', W1, .0025, .003); plate(sh, grown([(0, -.014), (.030, -.010), (.036, -.024), (0, -.032)]), .040 + .005, .0445 + .005, 'armor', W1, .002, .002)
for a, b, h, w in ((.074, .030, .036, W1), (-.074, .030, .036, W1), (.072, -.014, .0345, W1), (-.072, -.014, .0345, W1), (.070, -.050, .0255, W2), (-.070, -.050, .0255, W2), (.030, -.096, .017, UA), (-.030, -.096, .017, UA)): bolt(sh, a * 1.24, b * 1.24, h + .005, w)
# ---- upper arm and elbow
ua = Limb((.262, .067, 1.456), (.455, .073, 1.456), (0, 0, 1), (0, -1, 0), .050, .10, 14); plate(ua, [(.020, .060), (.074, .050), (.094, .090), (.086, .150), (.040, .166), (.012, .140)], .003, .013, 'armor', UA, .0035, .005, .024, crown=.004); plate(ua, [(.034, .080), (.070, .074), (.076, .120), (.040, .140)], .0165, .022, 'armor2', UA, .0025, .004, .024); plate(ua, [(-.020, .066), (-.086, .056), (-.104, .096), (-.090, .150), (-.030, .160)], .003, .013, 'armor', UA, .0035, .005, .024, crown=.004); slats(ua, -.084, -.052, .084, .128, 3, .017, 'armor2', UA)
for b in (.040, .168): plate(ua, quad(-.157, b, .157, b + .014), .002, .008, 'armor', UA, .002, .001, .026)
el = Ball((.463, .074, 1.456), (-.05, 1, 0), (0, 0, 1), .046, .10, soft=8); plate(el, [(.040 * math.cos(t) * 1.15, .040 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 7)[:-1]], .004, .017, 'armor', {'upperarm_l': .5, 'lowerarm_l': .5}, .004, .003, .02, crown=.004); plate(el, [(.022 * math.cos(t) * 1.15, .022 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 7)[:-1]], .0205, .027, 'armor2', {'upperarm_l': .5, 'lowerarm_l': .5}, .003, .002, .02)
# ---- gauntlets: a shell around the arm, two rails with light between them, a fin, a cuff
fa = Limb((.492, .073, 1.456), (.700, .065, 1.456), (0, 0, 1), (0, -1, 0), .046, .09, 14)
plate(fa, [(-.120, .012), (-.060, .000), (.060, .000), (.120, .012), (.118, .150), (.070, .176), (-.070, .176), (-.118, .150)], .003, .015, 'armor', LA, .004, .008, .026); plate(fa, sym([(0, .006), (.034, .012), (.046, .044), (.038, .130), (.022, .166), (0, .170)]), .015, .027, 'armor2', LA, .005, .005, .026, crown=.003)
for s in (1, -1): plate(fa, [(s * .009, .026), (s * .021, .020), (s * .021, .150), (s * .009, .144)], .029, .040, 'armor', LA, .003, .002, .03); plate(fa, [(s * .054, .030), (s * .088, .024), (s * .092, .100), (s * .060, .142)], .0155, .023, 'armor2' if s < 0 else 'armor', LA, .003, .004, .026, crown=.002); [bolt(fa, s * .100, b, .0155, LA) for b in (.030, .085, .135)]
plate(fa, bar((0, .030), (0, .140), .010), .029, .0335, 'glow', LA, .001, .002, .03); plate(fa, sym([(0, .146), (.016, .150), (.014, .164), (0, .168)]), .029, .036, 'armor3', LA, .002, .001); slats(fa, .062, .084, .045, .095, 4, .0245, 'armor2', LA); plate(fa, [(-.0885, .040), (-.066, .040), (-.066, .060), (-.0885, .060)], .025, .0285, 'armor3', LA, .0015, .002); groove(fa, (-.080, .072), (-.072, .118), .0045, .0245, 'glow', LA)
fl = Flat((.590, .065, 1.456), (1, 0, 0), (0, 0, 1)); blade = Flat((.600, .128, 1.462), (1, 0, 0), (0, 1, 0)); plate(blade, [(-.080, -.020), (.050, -.020), (.030, .014), (-.060, .050), (-.084, .046)], -.005, .005, 'armor2', LA, .003, .004, .05); plate(blade, [(-.080, -.020), (-.084, .046), (-.060, .050), (.030, .014), (.050, -.020)], -.006, -.005, 'armor2', LA, .0008, .004, .05); plate(blade, [(-.062, .020), (.010, .004), (-.050, .038)], .005, .008, 'armor3', LA, .0015, .002, .05)
for b in (.180, .194): plate(fa, quad(-.1445, b, .1445, b + .011), .003, .011, 'armor2' if b < .19 else 'armor', LA, .002, .001, .024)
# ---- hands: a plate on the back, scales on every finger
HA = {'hand_l': 1}; hb = Ball((.742, .066, 1.440), (.08, -.02, 1), (1, 0, 0), .040, .09, soft=6, side=(0, -1, 0)); plate(hb, [(-.034, -.032), (.034, -.032), (.040, .006), (.030, .034), (-.030, .034), (-.040, .006)], .002, .010, 'armor', HA, .003, .004, .016); plate(hb, [(-.018, -.022), (.018, -.022), (.022, .004), (0, .022), (-.022, .004)], .0105, .016, 'armor2', HA, .0025, .002, .016); plate(hb, [(-.006, -.008), (.006, -.008), (.006, .006), (-.006, .006)], .0165, .019, 'glow', HA, .001, .001)
for fn in ('index', 'middle', 'ring', 'pinky', 'thumb'):
    for k in (1, 2, 3):
        b = arm.data.bones.get(f'{fn}_0{k}_l')
        if not b: continue
        h, t = np.array(b.head_local), np.array(b.tail_local); d = t - h; l = np.linalg.norm(d); l = l if l > .008 else .016; up = np.array([0, 0, 1.]) if fn != 'thumb' else un(np.cross(d, (0, 0, 1)) * .4 + np.array([0, 0, 1])); sd = un(np.cross(up, un(d))); un_ = un(np.cross(un(d), sd)); hit = BODY.ray_cast(Vector(h + d * .5 + un_ * .04), Vector(-un_), .05); z = .04 - hit[3] if hit[0] is not None else .008; w = [.0078, .0082, .0078, .0068, .0088][('index', 'middle', 'ring', 'pinky', 'thumb').index(fn)] * (1.05 - .06 * k); fb = Flat(h + d * .5, un(d), sd); fb.n = un_; plate(fb, [(-l * .40, -w), (l * .34, -w), (l * .42, 0), (l * .34, w), (-l * .40, w)], z - .001, z + .0038, 'armor2' if k == 1 else 'armor', {b.name: 1}, .0014, .0015, .02, ridge=.0012)
RIGHT = len(PIECES)
# ======== the helmet: a closed shell, two cheeks, a brow with a keel, a wide visor, a chin with slats, discs and fins at the ears
HD = {'Head': 1}; C0 = (0, .004, 1.722); SZ = (.092, .118, .128); fc_ = Ball(C0, (0, -1, 0), (0, 0, 1), .105, size=SZ, side=(1, 0, 0)); tp = Ball(C0, (0, .25, 1), (0, -1, .25), .108, size=SZ, side=(1, 0, 0)); bk = Ball(C0, (0, 1, .05), (0, 0, 1), .105, size=SZ, side=(-1, 0, 0))
V, F, UV = [], [], []; n, m = 30, 15
for i in range(m + 1):
    for j in range(n): ph = -math.pi / 2 + .62 + (math.pi - .62) * i / m; t = j / n * 2 * math.pi; q = np.array([math.cos(ph) * math.sin(t), math.cos(ph) * math.cos(t), math.sin(ph)]); r = 1 / math.sqrt(sum((q[k] / SZ[k]) ** 2 for k in range(3))); V.append(np.array(C0) + q * r); UV.append((t * .1 / DENSE, ph * .1 / DENSE))
for i in range(m):
    for j in range(n): k = (j + 1) % n; F.append([i * n + j, (i + 1) * n + j, (i + 1) * n + k, i * n + k])
piece(V, F, UV, 'helm', HD, 60)
plate(fc_, sym([(0, .006), (.030, .014), (.086, .020), (.118, .032), (.112, .052), (.060, .050), (.022, .040), (0, .026)])[::1], .002, .0085, 'visor', HD, .003, .004, .020, crown=.003); plate(fc_, sym([(0, -.016), (.034, -.002), (.100, .008), (.130, .026), (.126, .034), (.086, .019), (.030, .012), (0, .004)]), .001, .011, 'helm', HD, .003, .002, .022)
plate(fc_, sym([(0, .032), (.024, .046), (.064, .057), (.116, .060), (.110, .092), (.062, .108), (.020, .112), (0, .116)]), .001, .015, 'helm2', HD, .004, .003, .022, ridge=.009); plate(fc_, sym([(0, .050), (.010, .060), (.008, .104), (0, .110)]), .0235, .028, 'helm3', HD, .0018, .001, .022, ridge=.003); groove(fc_, (.040, .0655), (.096, .0715), .0035, .0155, 'helmglow', HD); groove(fc_, (-.040, .0655), (-.096, .0715), .0035, .0155, 'helmglow', HD)
for f in (False, True):
    plate(fc_, [(.034, -.014), (.096, -.002), (.128, .016), (.132, -.030), (.100, -.066), (.060, -.082), (.044, -.046)], .001, .014, 'helm2', HD, .0045, .005, .022, crown=.005, flip=f); plate(fc_, [(.064, -.026), (.100, -.014), (.104, -.036), (.076, -.058)], .0165, .021, 'helm', HD, .0025, .003, flip=f); slats(fc_, .074, .096, -.042, -.022, 3, .0215, 'helm2', HD, .004, f); bolt(fc_, .116, .002, .0155, HD, flip=f, m='helm')
    plate(tp, [(.014, .070), (.052, .060), (.084, .010), (.080, -.060), (.040, -.100), (.014, -.104)], .001, .012, 'helm', HD, .004, .006, .026, crown=.003, flip=f); plate(tp, [(.026, .040), (.050, .034), (.066, .000), (.060, -.040), (.030, -.060)], .0145, .019, 'helm2', HD, .003, .004, .026, flip=f); plate(bk, [(.016, .050), (.070, .040), (.096, .000), (.080, -.050), (.050, -.074), (.016, -.078)], .001, .013, 'helm', HD, .004, .006, .024, crown=.003, flip=f); slats(bk, .034, .068, -.040, .010, 4, .016, 'helm2', HD, 0, f)
plate(tp, sym([(0, .084), (.008, .070), (.010, -.100), (0, -.120)]), .004, .024, 'helm2', HD, .004, .002, .03, ridge=.006); plate(bk, sym([(0, .060), (.009, .050), (.009, -.060), (0, -.070)]), .004, .020, 'helm2', HD, .004, .002, .03); plate(bk, bar((0, -.040), (0, .030), .005), .019, .0225, 'helmglow', HD, .001, .001, .03)
plate(fc_, sym([(0, -.024), (.030, -.018), (.042, -.050), (.034, -.088), (.014, -.104), (0, -.106)]), .004, .022, 'helm', HD, .005, .004, .020, ridge=.008)
for i in range(4): plate(fc_, sym([(0, -.040 - i * .013), (.022 - i * .002, -.036 - i * .013), (.022 - i * .002, -.043 - i * .013), (0, -.047 - i * .013)]), .029, .034, 'helm2', HD, .0012, .001, .03, ridge=.002)
for s in (1, -1):
    c = np.array([s * .091, .010, 1.716]); q = (s, 0, 0); turned(c, q, [(-.006, .034), (.008, .034), (.013, .029), (.013, .024), (.010, .023)], 'helm2', HD, 22, cap=False); turned(c, q, [(.009, .024), (.011, .023), (.011, .018)], 'helmglow', HD, 20, cap=False); turned(c, q, [(.004, .0185), (.014, .018), (.018, .013), (.018, .001)], 'helm', HD, 16, cap=False)
    fn = Flat((s * .106, .030, 1.742), (0, 1, 0), (0, 0, 1)); Q = [(-.022, -.012), (.022, -.016), (.088, .038), (.118, .078), (.070, .056), (.004, .022), (-.022, .010)]; plate(fn, Q, -.003, .004, 'helm2', HD, .0022, .002, .05); plate(fn, Q[::-1], -.004, -.003, 'helm2', HD, .0008, .002, .05); plate(fn, [(.030, .010), (.078, .044), (.066, .046), (.024, .020)], .004, .0065, 'helm3', HD, .001, .001, .05); plate(fn, [(.030, .010), (.024, .020), (.066, .046), (.078, .044)], -.0065, -.004, 'helm3', HD, .001, .001, .05)

turned((0, .034, 1.520), (0, -.10, 1), [(0, .086), (.010, .089), (.018, .084), (.022, .081), (.032, .081), (.036, .078), (.046, .078), (.050, .076), (.078, .078), (.104, .084)], 'helm', {'neck_01': .6, 'Head': .4}, 30, cap=False)
# ======== mirror, join, hang on the bones
swap = lambda w: {(k[:-2] + '_r' if k.endswith('_l') else k): v for k, v in w.items()}
for V, F, UV, m, w, sh_ in PIECES[LEFT:RIGHT]: PIECES.append((V * [-1, 1, 1], [f[::-1] for f in F], UV * [-1, 1], m, swap(w), sh_))
obs = {}; total = 0
for V, F, UV, m, w, sharp in PIECES: obs.setdefault((m, sharp), []).append((V, F, UV, w))
new = []
for (m, sharp), L in obs.items():
    P = np.concatenate([q[0] for q in L]); F = []; o = 0
    for q in L: F += [tuple(int(i) + o for i in f) for f in q[1]]; o += len(q[0])
    U = np.concatenate([q[2] for q in L]); q = D.meshes.new('a'); q.from_pydata([tuple(p) for p in P], [], F); q.materials.append(MAT[m] if m in MAT else MAT.setdefault(m, fine(m))); uv = q.uv_layers.new(name='UVMap'); li = np.empty(len(q.loops), int); q.loops.foreach_get('vertex_index', li); uv.data.foreach_set('uv', U[li].astype(np.float32).ravel()); ca = q.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.ones(len(P) * 4, np.float32))
    q.polygons.foreach_set('use_smooth', np.ones(len(q.polygons), bool)); q.set_sharp_from_angle(angle=math.radians(sharp)); ob = D.objects.new('armor_' + m, q); bpy.context.collection.objects.link(ob); o = 0
    for v, f, u, w in L:
        for b, k in w.items(): (ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b)).add(list(range(o, o + len(v))), k, 'REPLACE')
        o += len(v)
    new.append(ob); n = sum(len(f) - 2 for f in F); total += n; print(m, sharp, len(L), 'pieces', n, 'triangles')
print('armor', len(PIECES), 'pieces', total, 'triangles')
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in new]; H.select_set(True); bpy.context.view_layer.objects.active = H; bpy.ops.object.join(); H.name = 'Hero'
arm.data.pose_position = 'POSE'; bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_animation_mode='ACTIONS', export_yup=True, export_skins=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_optimize_animation_size=True, export_image_format='AUTO')
