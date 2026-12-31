"""The kit for base camps: 16 things that people made from what fell from the sky and what the islands gave them. Sculpted from distance fields like Undertow, so that every edge is worn and every sheet is bent.
y = up, front = -z, metres, each part stands with its foot at the origin. A part is one mesh for each material: NAME.metal, NAME.wood, NAME.cloth, NAME.stone, NAME.rope, NAME.glass.
Vertex colour: r = worn edge, g = own light or (cloth) how freely it moves in the wind, b = hollows, a = a second colour (paint, patch, rust, soot)
usage: build_camp.py raw.glb ; then node tools/undertow_pack.mjs raw.glb assets/models/camp.glb"""
import math, numpy as np
import build_undertow as U
from build_undertow import noise, smin, smax, L, ell, cap, chain, curve, sym
U.PARTS.clear(); ls = np.linspace; zero = lambda d: np.zeros_like(d); edge = lambda d, w: np.exp(-(np.maximum(d, 0) / w) ** 2); on = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1)
def part(name, lo, hi, vox, tris):
    def d(f): U.PARTS[name] = (f, lo, hi, vox * U.Q, tris); return f
    return d
def at(p, c, ry=0., rx=0., rz=0.):
    """the point in the measure of a thing that stands at c and is turned"""
    x, y, z = [p[i] - c[i] for i in range(3)]
    if ry: s, k = math.sin(ry), math.cos(ry); x, z = x * k - z * s, x * s + z * k
    if rx: s, k = math.sin(rx), math.cos(rx); y, z = y * k + z * s, z * k - y * s
    if rz: s, k = math.sin(rz), math.cos(rz); x, y = x * k + y * s, y * k - x * s
    return x, y, z
def box(p, r, e=.01):
    """a box with round edges; the second value says how near a point is to an edge"""
    q = [np.abs(p[i]) - r[i] + e for i in range(3)]; o = L(*[np.maximum(c, 0) for c in q]) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - e; s = np.sort(np.stack(q), 0); return o, np.exp(-(np.maximum(-s[1], 0) / (e * 1.1 + .004)) ** 2)
def tube(p, r, h, e=.01): q = L(p[0], p[2]) - r + e; w = np.abs(p[1]) - h + e; return L(np.maximum(q, 0), np.maximum(w, 0)) + np.minimum(np.maximum(q, w), 0) - e
def ring(p, r, t): return L(L(p[0], p[2]) - r, p[1]) - t
def join(*l):
    """several boxes with their edges: the nearest one counts"""
    d, w = l[0]
    for a, b in l[1:]: w = np.where(a < d, b, w); d = np.minimum(d, a)
    return d, w
dent = lambda p, s=3., a=.012: noise(p, s) * a; grit = lambda p: noise(p, 30., 1); wood = lambda p, ax=0: noise([c * (3. if i == ax else 34.) for i, c in enumerate(p)], 1., 1)
def worn(w, p, k=.6): return np.clip(w * (1.1 + k * noise(p, 14., 1) * 1.6), 0, 1)

# ---- the sail: a torn wing cover, hung up as a roof. It sags between its corners
@part('sail.cloth', (-2.75, 1.15, -2.15), (2.75, 3.05, 2.15), .021, 2600)
def sail(p):
    x, y, z = p; u, v = x / 2.55, z / 1.95; r = np.maximum(np.abs(u), np.abs(v)); h = 2.62 - .62 * on(-1, 1, v) - .20 * u * u * (1 - .3 * v) - .34 * (1 - u ** 2) * (1 - v ** 2) + .16 * (u * v) * np.sign(u); h += .030 * np.sin(x * 5.2 + z * 2) * (1 - v * v) + .022 * np.sin(z * 7 - x * 3.1) * on(.2, 1, r) + .02 * noise(p, 2.2)
    ex = 2.52 - .24 * (1 - v * v) - .05 * np.abs(noise(p, 6.)) * 3; ez = 1.92 - .20 * (1 - u * u) - .05 * np.abs(noise(p, 6., 1)) * 3; hole = L((x - 1.25) / 1.0, (z - .75) / .55) - .22 - .09 * noise(p, 7.); d = np.maximum(np.abs(y - h) - .014, np.maximum(np.maximum(np.abs(x) - ex, np.abs(z) - ez), -hole)) * .8
    seam = np.maximum(np.exp(-((x + .82) / .025) ** 2), np.exp(-((x - .84) / .025) ** 2)); d -= .010 * seam; patch = np.maximum(np.abs(x + 1.5) - .36, np.abs(z + .55) - .30) + .03 * noise(p, 5.); d -= .009 * on(.01, -.01, patch); hem = on(.10, .0, np.minimum(np.minimum(ex - np.abs(x), ez - np.abs(z)), hole)); return d, np.clip(hem * .8 + seam * .4, 0, 1), np.clip(.25 + .75 * (1 - np.maximum(u * u, v * v)), 0, 1) * .5, np.clip(on(.01, -.01, patch) + .8 * np.exp(-((z - .1 * np.sin(x)) / .22) ** 2) * (np.abs(x) < .8), 0, 1)
@part('sail.rope', (-3.3, -.05, -2.9), (3.3, 2.75, 2.9), .019, 1500)
def sailrope(p):
    d = np.full_like(p[0], 9.)
    for x, z, y in ((2.45, -1.86, 2.60), (-2.45, -1.86, 2.56), (2.45, 1.86, 1.98), (-2.45, 1.86, 2.0)): s, t = np.sign(x), np.sign(z); d = np.minimum(d, cap(p, (x, y - .16, z), (x + s * .62, .03, z + t * .82), .012, .012)); d = np.minimum(d, L(*[p[i] - (x, y - .15, z)[i] for i in range(3)]) - .035); d = np.minimum(d, cap(p, (x + s * .60, .16, z + t * .80), (x + s * .66, -.05, z + t * .86), .022, .014))
    return d + .003 * np.sin((p[0] + p[1] * 1.3 + p[2]) * 150), zero(d), zero(d), zero(d)
# ---- a mast: a peeled trunk, tied up with rope
@part('mast.wood', (-.16, -.1, -.16), (.16, 2.95, .16), .0085, 700)
def mast(p):
    x, y, z = p; d = cap(p, (0, -.1, 0), (.02 * 1, 2.85, -.01), .062, .044) + .006 * wood(p, 1) + .010 * noise((x, y * 1., z), 3.); knot = np.minimum(ell(p, (.05, 1.1, .02), (.035, .05, .03)), ell(p, (-.045, 1.9, .02), (.03, .045, .03))); return smin(d, knot, .02), edge(np.abs(y - 2.85), .05), zero(d), on(.35, .0, y) * .7
@part('mast.rope', (-.14, .3, -.14), (.14, 2.75, .14), .0072, 700)
def mastrope(p):
    x, y, z = p; d = np.full_like(x, 9.); R = L(x, z); a = np.arctan2(z, x)
    for y0, n, r in ((2.50, 6, .060), (.62, 4, .070)): t = (y - y0) / .021; k = np.clip(np.round(t - a / (2 * math.pi)), 0, n) + a / (2 * math.pi); d = np.minimum(d, L(R - r, (t - k) * .021) - .011)
    d = np.minimum(d, chain(p, curve([(.06, 2.50, .02), (.085, 2.36, .04), (.075, 2.20, .03)], 6), [.010] * 6, .004)); return d + .002 * np.sin(a * 9 + y * 260), zero(d), zero(d), zero(d)

# ---- a wall made of a piece of the hull: bent, ribbed, torn at the top, and still with its paint
@part('wreck.metal', (-1.62, -.08, -.62), (1.62, 2.42, .62), .0145, 3200)
def wreck(p):
    x, y, z = p; bend = .34 * (x / 1.5) ** 2 - .10 * np.sin(y * 1.2) + .10; Z = z - bend + .035 * noise(p, 1.7) + .012 * noise(p, 5.); top = 2.18 - .28 * np.abs(noise((x, x * 0, x * 0), 2.6)) * 3 - .12 * x - .20 * on(.5, 1.5, np.abs(x)) + .05 * noise(p, 9.); side = 1.50 - .09 * np.abs(noise((y * 0, y, y * 0), 3.1)) * 3
    d = np.maximum(np.abs(Z) - .022, np.maximum(y - top, np.maximum(np.abs(x) - side, -y - .06))); pan = np.minimum(np.abs(((x + 5.) % .98) - .49), np.abs(((y + .3) % .86) - .43)); pan = np.minimum(np.abs(np.abs(((x + 5.49) % .98) - .49)), np.abs(np.abs(((y + .73) % .86) - .43))); d += .013 * np.exp(-(pan / .011) ** 2)
    rib = np.full_like(d, 9.)
    for xx in (-1.05, -.35, .35, 1.05): rib = np.minimum(rib, np.maximum(np.maximum(np.abs(x - xx) - .032, np.abs(Z - .07) - .065), np.maximum(y - top + .16, -y - .05)))
    for yy in (.42, 1.30): rib = np.minimum(rib, np.maximum(np.maximum(np.abs(y - yy) - .026, np.abs(Z - .055) - .05), np.maximum(np.abs(x) - side + .1, y - top + .1)))
    d = smin(d, rib, .012); bolt = L(((x + 5.) % .245) - .1225, np.minimum(np.abs(((y + .73) % .86) - .43 - .05), np.abs(((y + .73) % .86) - .43 + .05)) * 1., (Z + .026)) - .014; bolt = np.maximum(bolt, np.maximum(y - top + .06, np.abs(x) - side + .06)); d = np.minimum(d, bolt); win = np.maximum(L((x - .70) / .24, (y - 1.42) / .30) - 1, -1.) * .24; d = np.maximum(d, -win); fr = np.maximum(np.abs(win) - .030, np.abs(Z) - .045); d = np.minimum(d, fr)
    rim = np.clip(np.maximum(on(.07, .0, top - y), on(.06, .0, side - np.abs(x))) + edge(np.abs(win), .02) * .6 + np.exp(-(pan / .02) ** 2) * .35, 0, 1); stripe = (np.abs(y - 1.0 - .16 * x) < .17) * 1.; return d, worn(rim, p), zero(d), np.clip(stripe * on(-.25, .15, noise(p, 6.) + .25), 0, 1) * (Z < .0)
# ---- a lantern: glass in a cage, a handle, a flame that never burns out
@part('lantern.metal', (-.14, -.01, -.14), (.14, .46, .14), .0046, 1100)
def lantern(p):
    x, y, z = p; d = tube(at(p, (0, .028, 0)), .092, .028, .010); d = np.minimum(d, tube(at(p, (0, .065, 0)), .070, .014, .006)); d = np.minimum(d, tube(at(p, (0, .275, 0)), .074, .012, .006)); hat = np.maximum(L(x, z) - np.interp(y, [.285, .300, .345, .352], [.098, .088, .034, .034]), np.abs(y - .320) - .034) * .8; d = np.minimum(d, hat); a = np.arctan2(z, x); R = L(x, z)
    k = np.round(a / (math.pi / 2)) * math.pi / 2; d = np.minimum(d, np.maximum(L(x - np.cos(k) * .082, z - np.sin(k) * .082) - .0055, np.abs(y - .17) - .115)); d = np.minimum(d, ring(at(p, (0, .170, 0)), .083, .0050)); d = np.minimum(d, np.maximum(L(L(x, y - .345) - .062, z) - .0052, .335 - y)); d = np.minimum(d, tube(at(p, (0, .357, 0)), .016, .010, .004)); return d + dent(p, 20., .0012), worn(np.clip(edge(np.abs(R - .092), .010) + edge(np.abs(R - .098), .008), 0, 1), p), zero(d), on(.0, .4, noise(p, 16.)) * .8
@part('lantern.glass', (-.075, .06, -.075), (.075, .28, .075), .0046, 260)
def lanternglass(p): d = tube(at(p, (0, .170, 0)), .060 + .006 * np.cos((p[1] - .17) * 14), .098, .02); return d, zero(d), np.ones_like(d) * np.exp(-((p[1] - .13) / .07) ** 2), zero(d)

# ---- a box of boards with metal corners
def crate(p, w, h, dd, lid=True):
    x, y, z = p; q = at(p, (0, h / 2, 0)); d = np.full_like(x, 9.); e = zero(d); n = 4; hh = h / n
    for k in range(n): b = box((q[0] + .004 * math.sin(k * 5), y - hh * (k + .5), z + .003 * math.cos(k * 3)), (w / 2, hh / 2 - .004, dd / 2), .007); d, e = join((d, e), b)
    m = 4; ww = w / m
    for k in range(m): b = box((x + w / 2 - ww * (k + .5), y - h - .012, z + .006 * math.sin(k * 4)), (ww / 2 - .003, .013, dd / 2 + .010), .006); d, e = join((d, e), b)
    for s in (-1, 1): d, e = join((d, e), box((x - s * (w / 2 - .05), y - h / 2, np.abs(z) - dd / 2 - .009), (.038, h / 2 - .006, .011), .005))
    return d, e
@part('crate.wood', (-.44, -.02, -.36), (.44, .64, .36), .0088, 1100)
def cratewood(p): d, e = crate(p, .78, .56, .58); g = wood(p, 0); return d + .0045 * g, worn(e, p), zero(d), np.clip(on(.0, .5, noise(p, 4.)) * .6 + on(.10, .0, p[1]) * .7 + (np.abs(L(p[0] + .02, p[1] - .30) - .13) < .016) * (p[2] < -.25) * 1., 0, 1)
@part('crate.metal', (-.45, -.02, -.37), (.45, .64, .37), .0088, 700)
def cratemetal(p):
    x, y, z = np.abs(p[0]), p[1], np.abs(p[2]); d = np.full_like(x, 9.); e = zero(d)
    for h in (.05, .53): c = np.maximum(np.maximum(np.minimum(np.minimum(np.abs(x - .398), np.abs(z - .312)), np.abs(y - (-.0 if h < .1 else .588))) - .0055, L(np.maximum(.392 - x, 0), np.maximum(np.abs(y - h) - .02, 0), np.maximum(.30 - z, 0)) - .095), np.maximum(np.maximum(x - .404, z - .318), y - .594)); d = np.minimum(d, c)
    d = np.minimum(d, tube((np.abs(x - .30), (z - .325) * 1., y - .30), .010, .02, .003) if False else np.full_like(d, 9.)); h = np.maximum(L(L(p[0], (y - .40) * 1.6) - .10, z - .335) - .010, y - .42); d = np.minimum(d, h); return d, worn(np.ones_like(d) * .5, p), zero(d), on(-.1, .3, noise(p, 12.))
# ---- a strongbox from the ship
@part('strongbox.metal', (-.52, -.02, -.34), (.52, .50, .36), .0088, 1800)
def strongbox(p):
    x, y, z = p; d, e = box(at(p, (0, .175, 0)), (.46, .165, .28), .035); lid, e2 = box(at(p, (0, .385, 0)), (.475, .075, .295), .045); d, e = join((d, e), (lid, e2)); d = smax(d, -(np.abs(y - .312) - .007 + (L(x / .47, z / .29) < .96) * 9), .004)
    for xx in (-.26, .26): a = np.maximum(np.abs(x - xx) - .055, box(at(p, (0, .23, 0)), (.60, .245, .312), .05)[0]); a = np.maximum(a, -box(at(p, (0, .23, 0)), (.56, .222, .290), .05)[0]); d, e = join((d, e), (a, edge(np.abs(np.abs(x - xx) - .055), .012)))
    for xx in (-.26, .26): d, e = join((d, e), box(at(p, (xx, .315, -.318)), (.034, .055, .016), .008))
    h = np.maximum(L(L(y - .24, (z) * .9) - .085, np.abs(x) - .478) - .012, np.where(np.abs(x) > .4, -9, 9)); d, e = join((d, e), (h, zero(d) + .5)); foot = np.minimum(d, 9); lamp = L(x, (y - .39), z + .300) - .018; g = lamp < d; d = np.minimum(foot, lamp); num = (np.abs(x + .02) < .10) * (np.abs(y - .17) < .055) * (z < -.2); return d + dent(p, 4., .006), worn(e, p), np.where(g, 1., 0), np.clip(num * on(-.3, .1, noise(p, 20.)) + on(.12, .0, y) * .6, 0, 1)
# ---- a rain barrel: a cut tank, full to the brim
@part('barrel.metal', (-.36, -.02, -.36), (.36, .96, .36), .0088, 1100)
def barrel(p):
    x, y, z = p; R = L(x, z); r = .295 + .012 * np.exp(-((y - .30) / .022) ** 2) + .012 * np.exp(-((y - .62) / .022) ** 2) - .020 * np.exp(-((y - .45) ** 2 + (np.arctan2(z, x) - 1.) ** 2) / .06); d = np.maximum(R - r, np.abs(y - .455) - .455) * .9; d = np.maximum(d, -np.maximum(R - r + .012, .10 - y)); d = np.minimum(d, ring(at(p, (0, .905, 0)), .295, .014)); d = np.minimum(d, ring(at(p, (0, .015, 0)), .290, .014)); return d + dent(p, 5., .005), worn(np.clip(edge(np.abs(y - .905), .02) + edge(np.abs(y - .30), .016) + edge(np.abs(y - .62), .016), 0, 1) * .8, p), zero(d), np.clip(on(.0, .35, noise(p, 5.) + .45 * on(.35, .0, y)) + (np.abs(y - .46) < .09) * .35, 0, 1)
@part('barrel.glass', (-.30, .76, -.30), (.30, .84, .30), .012, 60)
def barrelwater(p): d = np.maximum(L(p[0], p[2]) - .285, np.abs(p[1] - .80) - .014); return d, zero(d), zero(d), np.ones_like(d)

# ---- the workbench: thick boards, a vice, tools that somebody will need again tomorrow
@part('bench.wood', (-.98, -.02, -.44), (.98, 1.42, .46), .0118, 2000)
def bench(p):
    x, y, z = p; d = np.full_like(x, 9.); e = zero(d)
    for k in range(4): d, e = join((d, e), box((x + .012 * math.sin(k * 7), y - .83 + .003 * k, z + .285 - k * .19), (.90 - .02 * (k % 2), .028, .092), .009))
    for sx in (-1, 1):
        for sz in (-1, 1): d, e = join((d, e), box(at(p, (sx * .78, .40, sz * .27), rz=sx * -.04), (.045, .405, .045), .009))
        d, e = join((d, e), box((x - sx * .78, y - .30, z), (.024, .05, .27), .007))
    d, e = join((d, e), box((x, y - .27, z - .02), (.80, .016, .25), .006)); d, e = join((d, e), box((x, y - 1.12, z - .40), (.88, .235, .013), .006))
    for k in (-1, 1): d, e = join((d, e), box((x - k * .80, y - .98, z - .375), (.034, .40, .02), .006))
    d, e = join((d, e), box(at(p, (-.34, .915, -.06), ry=.4), (.13, .045, .09), .006)); return d + .005 * wood(p, 0) * (y > .7) + .004 * wood(p, 1) * (y <= .7), worn(e, p), zero(d), np.clip(on(.05, .4, noise(p, 5.)) * .8 + (y > .84) * (y < .9) * on(.35, .1, L(x - .35, z)) * .8, 0, 1)
@part('bench.metal', (-.95, .22, -.46), (.95, 1.40, .42), .0072, 2200)
def benchmetal(p):
    x, y, z = p; d = np.full_like(x, 9.); e = zero(d) + .4
    v = at(p, (.62, .90, -.30)); d, e = join((d, e), box((v[0], v[1] - .02, v[2] - .03), (.055, .05, .045), .010), box((v[0], v[1] - .055, v[2] + .055), (.062, .028, .014), .006), box((v[0], v[1] - .055, v[2] + .010), (.062, .028, .012), .006), (cap(v, (0, .0, .10), (0, .0, -.14), .012, .012), zero(d) + .6), (cap(v, (-.09, .0, -.135), (.09, .0, -.135), .007, .007), zero(d) + .8), box((v[0], v[1] + .035, v[2]), (.07, .012, .075), .006))
    w = at(p, (-.55, 1.16, .380)); d, e = join((d, e), (np.minimum(cap(w, (0, -.12, 0), (0, .09, 0), .011, .009), np.maximum(L(w[0], w[1] - .125, w[2] * 1.5) - .032, -(L(w[0], w[1] - .145) - .014))), zero(d) + .8)); s = at(p, (-.33, 1.14, .380), rz=.12); d, e = join((d, e), (np.minimum(np.maximum(np.maximum(np.abs(s[0] + .02 * s[1]) - np.interp(s[1], [-.16, .15], [.02, .062]), np.abs(s[1] + .0) - .16), np.abs(s[2]) - .004), 9.), zero(d) + .7)); h = at(p, (-.10, 1.20, .380)); d, e = join((d, e), box(h, (.062, .021, .021), .006))
    t = at(p, (.18, .875, .02), ry=.7); d, e = join((d, e), (cap(t, (-.10, 0, 0), (.09, 0, 0), .0075, .006), zero(d) + .7), (np.maximum(L(t[0] - .11, t[2]) - .022, np.abs(t[1]) - .006), zero(d) + .7)); g = at(p, (.30, .915, .12)); a = np.arctan2(g[2], g[0]); d, e = join((d, e), (np.maximum(np.maximum(L(g[0], g[2]) - .066 - .008 * (np.cos(a * 12) > 0), np.abs(g[1] + .04) - .013), -(L(g[0], g[2]) - .020)), zero(d) + .6)); can = at(p, (-.70, .925, .20)); d, e = join((d, e), (np.maximum(tube(can, .040, .062, .005), -tube((can[0], can[1] - .02, can[2]), .034, .06, .003)), edge(np.abs(can[1] - .06), .008)))
    for k in range(4): d, e = join((d, e), (cap(can, (.008 * k - .012, -.03, .006 * k - .01), (.035 * math.cos(k * 1.9), .12 + .02 * k, .035 * math.sin(k * 1.9)), .0045, .0042), zero(d) + .5))
    b = at(p, (-.45, .345, -.02)); d, e = join((d, e), box(b, (.16, .062, .12), .012), box(at(p, (.28, .335, .02), ry=.25), (.20, .055, .13), .02)); lamp = L(*at(p, (.42, .385, -.10))) - .013; q = lamp < d; d = np.minimum(d, lamp); return d, worn(e, p), np.where(q, 1., 0), on(.0, .4, noise(p, 9.))
@part('bench.rope', (-.30, .85, -.30), (.30, 1.36, .42), .0082, 500)
def benchrope(p):                                                  # handles, a coil of cable on a nail, a rag
    h = cap(at(p, (-.10, 1.20, .380)), (0, -.02, 0), (0, -.22, 0), .013, .016); c = at(p, (.20, 1.12, .372)); r = np.minimum(np.minimum(L(L(c[0], c[1] * .92) - .100, c[2]) - .011, L(L(c[0] - .008, c[1] * .95) - .088, c[2] - .016) - .011), L(L(c[0] + .006, c[1]) - .110, c[2] - .014) - .010); d = np.minimum(h, r); return d, zero(d), zero(d), on(-.04, .02, p[0]) * 1.

# ---- the hearth: stones that somebody chose, burnt logs, three rods and a pot
RS = np.random.default_rng(11); STONES = [(math.cos(a) * r, math.sin(a) * r, s, a) for a, r, s in ((k * 2 * math.pi / 11 + RS.uniform(-.09, .09), .56 + RS.uniform(-.03, .04), RS.uniform(.115, .165)) for k in range(11))]
@part('hearth.stone', (-.82, -.10, -.82), (.82, .30, .82), .0135, 2400)
def hearth(p):
    x, y, z = p; d = np.full_like(x, 9.)
    for k, (a, b, s, t) in enumerate(STONES): q = at(p, (a, s * .42, b), ry=-t); d = np.minimum(d, ell(q, (0, 0, 0), (s * .82, s * (.66 + .16 * math.sin(k * 3)), s * 1.18)) - .030 * noise((q[0] + k, q[1], q[2]), 7.) - .008 * noise((q[0] + k, q[1], q[2]), 21., 1))
    ash = np.maximum(ell(p, (0, -.03, 0), (.50, .085, .50)) + .020 * noise(p, 9.), -y - .05); a = ash < d; return np.minimum(d, ash), np.where(a, .9, on(.10, .22, y) * .5), zero(d), np.where(a, .35, on(.60, .42, L(x, z)) * .95)
@part('hearth.wood', (-.46, -.02, -.46), (.46, .40, .46), .0095, 900)
def logs(p):
    d = np.full_like(p[0], 9.); e = zero(d)
    for k in range(5): a = k * 1.257 + .3; c = cap(p, (math.cos(a) * .38, .05, math.sin(a) * .38), (math.cos(a) * -.02, .20 + .03 * math.sin(k), math.sin(a) * -.02), .044, .038); d = np.minimum(d, c + .010 * noise((p[0] * 2 + k, p[1] * 2, p[2] * 2), 9.) + .006 * np.abs(noise(p, 26., 1)))
    c = L(p[0], p[2]); glow = on(.26, .06, c) * on(-.35, .25, noise(p, 15., 1)); return d, zero(d), np.clip(glow, 0, 1), on(.36, .18, c)
@part('hearth.metal', (-.78, -.02, -.78), (.78, 1.42, .78), .0105, 1600)
def pot(p):
    x, y, z = p; d = np.full_like(x, 9.)
    for k in range(3): a = k * 2.094 + .55; d = np.minimum(d, cap(p, (math.cos(a) * .70, -.02, math.sin(a) * .70), (math.cos(a) * -.05, 1.38, math.sin(a) * -.05), .014, .013))
    d = np.minimum(d, L(x, y - 1.26, z) - .032); d = np.minimum(d, cap(p, (0, 1.24, 0), (0, .84, 0), .006, .006) + .004 * np.sin(y * 120)); q = at(p, (0, .60, 0)); R = L(q[0], q[2]); b = ell(q, (0, 0, 0), (.185, .165, .185)); b = np.maximum(b, q[1] - .07); b = np.maximum(b, -np.maximum(ell(q, (0, .0, 0), (.170, .150, .170)), -.12 - q[1])); b = np.minimum(b, ring((q[0], q[1] - .072, q[2]), .172, .011)); b = np.minimum(b, np.maximum(L(L(q[0], q[1] - .06) - .176, q[2]) - .006, .06 - q[1])); d = np.minimum(d, b); return d, worn(np.clip(edge(np.abs(q[1] - .072), .016) * (R < .3), 0, 1), p) * .8, zero(d), np.clip(on(.72, .45, y) + .2, 0, 1) * (R < .3)
# ---- a log to sit on, with a place worn smooth
@part('seat.wood', (-.92, -.04, -.27), (.92, .47, .27), .0125, 1100)
def seat(p):
    x, y, z = p; R = L(y - .21, z); a = np.arctan2(y - .21, z); d = np.maximum(R - .205 + .013 * np.abs(noise((x * .35, a * .9, x * 0), 7.)) * 2.4 + .02 * noise(p, 2.), np.abs(x) - .85 + .012 * noise(p, 16.)); d = smax(d, y - .385 - .010 * noise(p, 4.), .02); end = on(.80, .85, np.abs(x)); d += .003 * np.sin(R * 260) * end; top = on(.36, .385, y); return d, np.clip(top * .95 + end * .75, 0, 1), zero(d), on(.14, .0, y) * .8 * (1 - end)
# ---- a bed on the ground: a mat, a rolled blanket, a cover thrown back
@part('bed.cloth', (-.46, -.02, -1.02), (.46, .36, 1.02), .0118, 1900)
def bed(p):
    x, y, z = p; m = np.maximum(np.maximum(np.abs(x) - .37, np.abs(z) - .95), np.abs(y - .035 - .010 * noise(p, 4.)) - .030) - .010; r = L(y - .125, z + .80) - .105 - .010 * np.sin(np.arctan2(y - .125, z + .80) * 3 + 1.) ; r = np.maximum(r, np.abs(x) - .33 + .02 * noise(p, 6.)); h = .085 + .050 * np.abs(np.sin(z * 5.5 + 2.2 * x + 1.6 * noise(p, 1.6))) * on(-.3, .3, z) + .035 * noise(p, 3.); c = np.maximum(np.maximum(np.abs(y - h) - .013, np.abs(x + .04 * np.sin(z * 4)) - .41 - .02 * noise(p, 4.)), np.maximum(-.22 - z + .10 * x + .06 * noise(p, 3.), z - .97)); d = np.minimum(np.minimum(m, r), c); w = np.where(c < np.minimum(m, r), 1., np.where(r < m, .45, 0)); return d, np.clip(edge(np.abs(np.abs(x) - .40), .02) * (w > .9) * .7, 0, 1), zero(d), w
@part('bed.rope', (-.36, -.01, -.95), (.36, .28, -.66), .0075, 260)
def bedrope(p): d = np.minimum(*[L(L(p[1] - .125, p[2] + .80) - .112, p[0] - s * .20) - .010 for s in (-1, 1)]); return d, zero(d), zero(d), zero(d)

# ---- a flag that was cut from a parachute, and its pole
@part('flag.wood', (-.10, -.1, -.10), (.10, 4.35, .10), .0085, 420)
def flagpole(p): d = cap(p, (0, -.1, 0), (0, 4.28, 0), .038, .022) + .004 * wood(p, 1); return d, zero(d), zero(d), on(.3, 0, p[1]) * .6
@part('flag.cloth', (.0, 2.55, -.12), (1.72, 4.22, .12), .0125, 1100)
def flag(p):
    x, y, z = p; u = on(.03, 1.6, x); top = 4.16 - .10 * u; low = 2.98 + .28 * u + .07 * np.abs(noise((x, x * 0, x * 0), 6.)) * 2; end = 1.52 + .12 * noise((y * 0, y, y * 0), 5.) * 2 - .22 * np.maximum(0, 1 - np.abs(y - 3.62) / .32); d = np.maximum(np.abs(z - .02 * np.sin(x * 6) * u) - .0105, np.maximum(np.maximum(y - top, low - y), np.maximum(x - end, .02 - x))) * .9; c = L(x - .62, y - 3.60); mark = np.maximum((np.abs(c - .26) < .038) * 1., (c < .10) * 1.) * (1 - (np.abs(x - .62) < .03) * (y > 3.62)); return d, np.clip(on(.06, .0, np.minimum(end - x, np.minimum(top - y, y - low))) * .8, 0, 1), u, mark
@part('flag.rope', (-.06, 2.8, -.06), (.10, 4.25, .06), .0072, 200)
def flagrope(p): d = np.minimum(np.minimum(ring(at(p, (0, 4.10, 0)), .034, .009), ring(at(p, (0, 3.05, 0)), .036, .009)), np.minimum(cap(p, (.03, 4.10, 0), (.05, 4.10, 0), .008, .008), cap(p, (.03, 3.05, 0), (.05, 3.05, 0), .008, .008))); return d, zero(d), zero(d), zero(d)
# ---- a line with small rags, each for somebody
@part('line.cloth', (-2.05, 1.60, -.05), (2.05, 2.55, .05), .0125, 1300)
def rags(p):
    x, y, z = p; h = 2.42 - .34 * (1 - (x / 2) ** 2); k = np.round(x / .36); c = k * .36; n = np.sin(k * 12.9898) * 43758.5; n -= np.floor(n); ln = .24 + .16 * n; w = .085 + .035 * np.sin(k * 3.1); d = np.maximum(np.maximum(np.abs(z) - .0105, np.abs(x - c) - w * np.interp(h - y, [0, .3], [1, .55])), np.maximum(y - h, h - ln - y + .05 * np.abs(noise(p, 14.)))) * .9; d = np.maximum(d, np.abs(x) - 1.92); return d, on(.03, 0, y - h + ln) * .6, on(.0, .36, h - y), np.clip(n * 1.2, 0, 1)
@part('line.rope', (-2.1, 2.0, -.04), (2.1, 2.48, .04), .0095, 420)
def lineropes(p): d = chain(p, [(t * 2, 2.42 - .34 * (1 - t * t), 0) for t in ls(-1, 1, 15)], [.0105] * 15, .004); return d, zero(d), zero(d), zero(d)
# ---- a dish from the ship that still listens
@part('dish.metal', (-.80, -.05, -.80), (.80, 2.75, .85), .0135, 2400)
def dish(p):
    x, y, z = p; d = cap(p, (0, -.05, 0), (0, 2.02, 0), .040, .034); e = zero(d)
    for k in range(3): a = k * 2.094 + .4; d = np.minimum(d, cap(p, (math.cos(a) * .48, -.03, math.sin(a) * .48), (0, .72, 0), .018, .018))
    q = at(p, (0, 2.12, -.02), rx=.62); R = L(q[0], q[1]); s = q[2] + .10 - .34 * R * R; bite = L(q[0] - .56, q[1] - .30) - .20 - .05 * noise(p, 6.); b = np.maximum(np.maximum(np.abs(s) - .012, R - .62), -bite); d = np.minimum(d, b); rib = np.maximum(np.maximum(np.abs(s - .022) - .018, R - .60), np.minimum(np.abs(q[0]), np.abs(q[1])) - .012); d = np.minimum(d, np.maximum(rib, -bite)); d = np.minimum(d, ring((q[0], s, q[1]), .62, .014) if False else np.maximum(L(R - .62, s) - .015, -bite)); arm = np.minimum(cap(q, (0, 0, -.10), (0, 0, -.62), .010, .010), L(q[0], q[1], q[2] + .64) - .040); d = np.minimum(d, arm); lamp = L(q[0], q[1], q[2] + .70) - .024; g = lamp < d; d = np.minimum(d, lamp); d = np.minimum(d, box(at(p, (0, .95, .07)), (.095, .15, .055), .014)[0]); return d + dent(p, 6., .004), worn(np.clip(edge(np.abs(R - .62), .03) + edge(np.abs(bite), .03), 0, 1) * (y > 1.4) * .9, p), np.where(g, 1., 0), np.clip(on(.0, .4, noise(p, 5.)) * .7, 0, 1)
@part('dish.rope', (-.12, .0, -.02), (.16, 1.95, .20), .0085, 300)
def cable(p): d = chain(p, curve([(0, 1.9, .05), (.06, 1.5, .10), (.02, 1.08, .12), (.09, .60, .13), (.05, .02, .16)], 12), [.011] * 12, .004); return d, zero(d), zero(d), np.ones_like(d)
# ---- jugs and canisters
@part('jugs.metal', (-.40, -.02, -.20), (.14, .50, .22), .0075, 1100)
def cans(p):
    a = at(p, (-.24, .19, .0), ry=.18); d, e = box(a, (.115, .185, .070), .024); d += .006 * np.exp(-(np.abs(np.abs(a[0]) - np.abs(a[1]) * .6) / .012) ** 2) * (np.abs(a[1]) < .13); h = np.minimum(np.minimum(cap(a, (-.055, .185, 0), (-.055, .235, 0), .009, .009), cap(a, (.055, .185, 0), (.055, .235, 0), .009, .009)), cap(a, (-.055, .235, 0), (.055, .235, 0), .011, .011)); d, e = join((d, e), (h, zero(d) + .7), (tube((a[0] - .085, a[1] - .19, a[2]), .020, .022, .005), zero(d) + .6)); b = at(p, (.02, .13, .08), ry=-.5); d, e = join((d, e), box(b, (.085, .125, .055), .02), (tube((b[0] - .05, b[1] - .13, b[2]), .016, .018, .004), zero(d) + .6)); return d + dent(p, 9., .004), worn(e, p), zero(d), np.clip((np.abs(a[1]) < .06) * .9 + on(.1, .4, noise(p, 8.)), 0, 1)
@part('jugs.stone', (.02, -.02, -.24), (.46, .50, .22), .0082, 1100)
def clay(p):
    q = at(p, (.27, .0, -.02)); R = L(q[0], q[2]); r = np.interp(q[1], [0, .05, .16, .27, .34, .37, .42, .44], [.085, .120, .160, .135, .075, .062, .070, .082]); d = np.maximum(R - r, np.abs(q[1] - .22) - .22) * .72; d = np.maximum(d, -np.maximum(R - r + .014, .30 - q[1])); s = np.minimum(np.abs(q[1] - .20), np.abs(q[1] - .255)); c = at(p, (.09, .0, -.16)); Rc = L(c[0], c[2]); cup = np.maximum(np.maximum(Rc - .040 - .008 * np.sin(c[1] * 30), np.abs(c[1] - .05) - .05), -np.maximum(Rc - .032, .016 - c[1])); cup = np.minimum(cup, L(L(c[0] + .045, c[1] - .05) - .024, c[2]) - .006); d = np.minimum(d, cup); return d + .003 * noise(p, 10.) + .0015 * np.sin(q[1] * 330), edge(np.abs(q[1] - .43), .015) * .6, zero(d), np.clip((s < .009) * (R < .3) * 1. + (cup <= d) * .4, 0, 1)
# ---- the board: how many days, and a drawing
@part('board.wood', (-.62, -.05, -.10), (.62, 1.62, .10), .0098, 1100)
def board(p):
    x, y, z = p; d = np.full_like(x, 9.); e = zero(d)
    for s in (-1, 1): d, e = join((d, e), box(at(p, (s * .42, .72, .035), rz=s * .02), (.032, .78, .022), .008))
    for k in range(4): d, e = join((d, e), box(at(p, (.01 * math.sin(k * 3), .80 + k * .185, -.005), rz=.012 * math.sin(k * 5)), (.54 - .02 * (k % 2), .087, .012), .006))
    X = (x + .44) / .036; k = np.floor(X); f = X - k; row = np.floor((1.42 - y) / .125); v = (1.42 - y) / .125 - row; tally = (k >= 0) * (k < 24 - row * 1.) * (row >= 0) * (row < 3) * (np.abs(f - .5) < .20) * (v > .15) * (v < .85) * (k % 6 < 5); slash = (row >= 0) * (row < 3) * (k < 24 - row) * (k >= 0) * (np.abs((X % 6) / 5 - v) < .055) * (v > .1) * (v < .9); cut = np.maximum(tally, slash) * (z < -.0); d += .006 * cut + .004 * wood(p, 0); sun = L(x - .28, y - .89); face = ((np.abs(sun - .060) < .009) | ((sun > .08) * (sun < .115) * (np.abs(np.sin(np.arctan2(y - .89, x - .28) * 4)) > .93)) | (np.abs(y - .80 + .02 * np.sin(x * 28)) < .007) * (x < .05) * (x > -.45)) * (z < 0); return d, np.clip(worn(e, p) + cut * 1., 0, 1), zero(d), np.clip(face * 1. + on(.12, .0, y), 0, 1)
if __name__ == '__main__': U.run()
