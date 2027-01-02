"""The wild ones of the islands: goat, hare, crab, strider, tortoise, boar, hound, maw, burrower, wasp, eel, jelly. Sculpted from distance fields like the deer, every one in one piece and at rest; its bones are in src/render/rigs.ts.
y = up, front = -z, metres. Vertex colour: r = the pale colour of its kind (belly, horn, bone, moss), g = inner light, b = hollows, a = thin skin (fins, wings, the bell of the jelly).
usage: build_creatures.py raw.glb [-] [voxel scale] [names,with,commas] ; node tools/undertow_pack.mjs raw.glb assets/models/creatures.glb ; look at them with look_creatures.py"""
import sys, numpy as np
import build_undertow as U
from build_undertow import noise, smin, smax, L, ell, cap, chain, curve, sym
U.PARTS.clear(); ls = np.linspace; on = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1); edge = lambda d, w: np.exp(-(np.maximum(d, 0) / w) ** 2); mn = lambda *a: np.minimum.reduce(a)
def leaf(p, pts, w, thin, side): return chain(p, pts, w, .01, (side, thin))
def part(name, lo, hi, vox, tris, reach): U.REACH[name] = reach; return U.part(name, lo, hi, vox, tris)
def shag(p, f, k=0): x, y, z = p; return np.abs(noise((x, y * .28, z * .8), f, k))                       # long hair that hangs down
def out(d, pale, lit, thin=None): return d, np.clip(pale, 0, 1), np.clip(lit, 0, 1), np.zeros_like(d) if thin is None else thin
def legs(s, fr, hi, rf, rh, k=.03):
    """a front and a hind leg along their joints; the radii belong to the joints"""
    return chain(s, fr, rf, k), chain(s, hi, rh, k)

# ---- the ridge goat: a heavy coat, a beard, and horns that grew like stone, one ring for every winter
@part('goat', (-.40, -.02, -1.02), (.40, 1.86, .72), .0095, 4200, .55)
def goat(p):
    s = sym(p); x, y, z = s; d = ell(p, (0, .80, .02), (.185, .215, .42)); d = smin(d, ell(p, (0, .785, -.24), (.175, .245, .235)), .08); d = smin(d, ell(p, (0, .815, .33), (.170, .205, .215)), .08); d = smin(d, ell(s, (.085, .80, -.30), (.080, .20, .125)), .05); d = smin(d, ell(s, (.085, .76, .36), (.080, .20, .140)), .05)
    d = smin(d, chain(p, curve([(0, .90, -.34), (0, 1.08, -.48), (0, 1.22, -.55), (0, 1.29, -.60)], 7), [.160, .145, .126, .108, .096, .088, .080], .05), .08); hair = on(.34, .62, y) * on(1.30, 1.14, y); low = np.exp(-((y - .62) / .13) ** 2)
    d -= hair * (shag(p, 30) * .045 + shag(p, 61, 1) * .020) * (1 + low * 1.1) + low * .030 * on(.24, .12, x)                                                  # the coat: long strands, longest under the belly
    h = ell(p, (0, 1.325, -.655), (.072, .080, .105)); h = smin(h, cap(p, (0, 1.305, -.70), (0, 1.225, -.865), .057, .037), .035); h = smin(h, ell(p, (0, 1.212, -.872), (.034, .030, .034)), .015); h = smin(h, cap(s, (.040, 1.365, -.700), (.055, 1.360, -.640), .019, .016), .02)
    eye = ell(s, (.063, 1.338, -.700), (.013, .015, .018)); h = smax(h, -ell(s, (.070, 1.338, -.700), (.014, .018, .023)), .008); h = smax(h, -ell(s, (.016, 1.222, -.903), (.007, .006, .010)), .005); h = smax(h, -cap(s, (.0, 1.196, -.895), (.030, 1.205, -.825), .003, .002), .004); d = smin(d, h, .035)
    ear = leaf(s, curve([(.060, 1.365, -.600), (.125, 1.385, -.575), (.190, 1.360, -.560)], 6), [.014, .028, .033, .028, .016, .002], 3.2, (.1, .9, -.4)); d = smin(d, ear, .012); beard = leaf(p, curve([(0, 1.185, -.815), (0, 1.08, -.800), (0, .955, -.745)], 7), [.030, .036, .034, .030, .022, .013, .002], 1.7, (1, 0, 0)) - shag(p, 70) * .012; d = smin(d, beard, .02)
    # horns: a long arc, back and outwards, with a ring for every winter and old light in the grooves
    arc = curve([(.042, 1.385, -.625), (.066, 1.575, -.600), (.105, 1.725, -.470), (.155, 1.770, -.280), (.205, 1.690, -.110), (.240, 1.560, -.040)], 16); horn = chain(s, arc, ls(1, 0, 16) ** .75 * .043 + .005, .01, ((1, 0, .15), 1.25)); an = np.arctan2(y - 1.50, -(z + .32)); ring = np.sin(an * 34); horn -= .0055 * ring * on(.0, .3, np.abs(horn - .0) * 0 + 1); d = smin(d, horn, .012)
    f, b = legs(s, [(.100, .84, -.30), (.108, .62, -.275), (.100, .430, -.315), (.098, .26, -.318), (.098, .110, -.325)], [(.100, .86, .33), (.120, .640, .255), (.108, .52, .370), (.104, .400, .465), (.102, .26, .440), (.102, .110, .415)], [.085, .066, .040, .027, .031], [.110, .082, .050, .036, .028, .031])
    f = smin(f, ell(s, (.100, .425, -.325), (.034, .044, .034)), .012); hoof = mn(cap(s, (.088, .062, -.338), (.086, .020, -.368), .026, .031), cap(s, (.114, .062, -.335), (.118, .020, -.362), .026, .031), cap(s, (.090, .062, .402), (.088, .020, .372), .026, .031), cap(s, (.116, .062, .405), (.120, .020, .378), .026, .031)); hoof = smax(hoof, -y, .004); d = smin(smin(d, f, .03), b, .035); d = smin(d, hoof, .01)
    d = smin(d, leaf(p, curve([(0, .96, .50), (0, 1.03, .585), (0, 1.01, .655)], 5), [.030, .042, .040, .024, .002], 1.8, (0, 1, .4)) - shag(p, 60) * .01, .02); isH = edge(horn, .006); d = np.minimum(d, eye)
    return out(d, np.maximum(isH * .85, np.maximum(low * .55 * (y < .75), edge(beard, .01) * .8)) + on(.20, .10, y) * 0 + on(-.80, -.86, z) * .5 * (y < 1.3), np.maximum(isH * on(-.55, -.95, ring) * .9, np.where(eye <= d + .002, .55, 0)))

# ---- the frost hare: mostly ears and hind legs
@part('hare', (-.20, -.01, -.40), (.20, .74, .32), .0042, 1700, .22)
def hare(p):
    s = sym(p); x, y, z = s; d = ell(p, (0, .205, .075), (.088, .112, .150)); d = smin(d, ell(p, (0, .195, -.075), (.068, .088, .115)), .05); d = smin(d, chain(p, [(0, .235, -.13), (0, .300, -.185)], [.055, .045], .02), .04); th = ell(s, (.072, .165, .115), (.042, .098, .098)); d = smin(d, th, .025)
    d -= on(.06, .14, y) * on(.33, .26, y) * shag((x, y * 2.2, z), 95) * .014; h = ell(p, (0, .330, -.215), (.041, .047, .062)); h = smin(h, ell(p, (0, .315, -.262), (.027, .027, .036)), .018); h = smin(h, ell(s, (.020, .312, -.250), (.022, .020, .026)), .012); eye = ell(s, (.037, .345, -.232), (.010, .0125, .0125)); h = smax(h, -ell(s, (.042, .345, -.232), (.010, .016, .017)), .006); d = smin(d, h, .025)
    ear = leaf(s, curve([(.018, .366, -.195), (.032, .455, -.170), (.052, .565, -.125), (.064, .690, -.055)], 10), [.013, .021, .027, .031, .033, .032, .028, .021, .012, .001], 3.3, (.75, .10, -.65)); cup = leaf(s, curve([(.026, .410, -.196), (.046, .530, -.155), (.062, .655, -.090)], 7), [.006, .015, .020, .021, .018, .011, .001], 2.6, (.75, .1, -.65)); ear = smax(ear, -cup, .004); d = smin(d, ear, .012)
    f = chain(s, [(.045, .185, -.100), (.046, .115, -.085), (.044, .060, -.110), (.044, .014, -.128)], [.034, .021, .014, .0135], .015); f = smin(f, ell(s, (.044, .012, -.142), (.016, .013, .026)), .01); b = chain(s, [(.078, .125, .030), (.078, .085, .130), (.074, .050, .190)], [.040, .026, .016], .02); b = smin(b, chain(s, [(.074, .040, .195), (.074, .018, .110), (.074, .016, .045)], [.017, .016, .017], .012), .012); d = smin(smin(d, f, .015), b, .02); d = smax(d, -y, .003)
    tail = ell(p, (0, .245, .235), (.036, .040, .040)) - shag(p, 120, 1) * .008; d = smin(d, tail, .012); d = np.minimum(d, eye); tip = on(.60, .67, y)
    return out(d, on(.13, .08, y) * .7 + edge(tail, .006) + on(-.255, -.285, z) * .4 + edge(cup, .01) * .7, np.maximum(tip * .8, np.maximum(edge(cup, .004) * on(.45, .62, y) * .7, np.where(eye <= d + .001, .5, 0))))

# ---- the lantern crab: one claw far too large, and on its back whatever the sea left there
@part('crab', (-.86, -.01, -.78), (.86, .46, .50), .0088, 3200, .32)
def crab(p):
    s = sym(p); x, y, z = s; shell = ell(p, (0, .175, .02), (.275, .100, .205)); shell = smax(shell, -(y - .095), .03); rim = .016 * np.maximum(0, np.sin(np.arctan2(z - .02, x) * 13)) * on(.20, .13, np.abs(y - .15) + .09); d = shell - rim - np.maximum(0, noise((p[0], y, p[2]), 21.)) * .022 * (y > .16)
    d = smin(d, ell(p, (0, .125, -.02), (.20, .065, .155)), .03); st = np.full_like(d, 9.)                                                                                                    # crystals that grew on the shell
    for a, r, h, q in ((-.9, .07, .15, .026), (.5, .05, .20, .030), (2.1, .09, .13, .024), (3.6, .12, .10, .020), (5.1, .11, .12, .022)): cx, cz = np.cos(a) * r, .05 + np.sin(a) * r; st = np.minimum(st, cap(p, (cx, .22, cz), (cx * 2.0, .24 + h * .8, cz + (cz - .05) * .9), q, .003))
    d = smin(d, st, .008); eye = chain(s, [(.062, .195, -.155), (.072, .285, -.190)], [.011, .009], .005); ball = ell(s, (.073, .298, -.193), (.020, .022, .020)); d = smin(d, eye, .01); d = np.minimum(d, ball)
    for k in range(3):
        a, b, c = (.215, .145, -.055 + .085 * k), (.420, .275, -.105 + .135 * k), (.560 - .02 * k, .135, -.150 + .185 * k); e = (.655 - .03 * k, .004, -.185 + .225 * k); l = smin(cap(s, a, b, .030, .027, ((0, .3, 1), 1.25)), cap(s, b, c, .027, .018, ((0, .3, 1), 1.25)), .012); l = smin(l, cap(s, c, e, .017, .004), .01); d = smin(d, l, .015)
    # the claws: the right one is the lantern
    R = (p[0], y, z); S = (-p[0], y, z)
    for q, g in ((R, 1.), (S, .60)): arm = chain(q, [(.185, .150, -.130), (.345, .190, -.235), (.300, .190, -.235 - .17 * g)], [.030, .036, .040], .015); palm = ell(q, (.285, .195, -.300 - .15 * g), (.085 * g, .078 * g, .135 * g)); fing = chain(q, curve([(.240 + .02 * (1 - g), .195, -.33 - .20 * g), (.225 + .03 * (1 - g), .225, -.33 - .33 * g), (.285, .215, -.33 - .44 * g)], 5), np.array([.045, .040, .032, .020, .004]) * g, .01); th = chain(q, curve([(.335, .165, -.33 - .22 * g), (.365, .160, -.33 - .33 * g), (.315, .175, -.33 - .41 * g)], 5), np.array([.032, .030, .024, .015, .003]) * g, .01); d = smin(d, smin(smin(arm, palm, .02), np.minimum(fing, th), .012), .015)
    big = (p[0] > 0) * on(-.34, -.42, z); lit = np.maximum(edge(st, .006) * on(.24, .33, y), big * np.exp(-((noise(p, 16., 1)) / .05) ** 2) * .8); return out(d, on(.13, .07, y) * .8 * (x < .3) + on(.10, .02, y) * .6 + on(-.52, -.66, z) * .8, np.maximum(lit, np.where(ball <= d + .001, .6, 0)))

# ---- the tide strider: taller than a man, walks through the shallows as if they were a floor
@part('strider', (-.36, -.01, -1.12), (.36, 2.62, 1.16), .0125, 3400, .8)
def strider(p):
    s = sym(p); x, y, z = s; d = ell(p, (0, 1.36, .06), (.185, .205, .36)); d = smin(d, ell(p, (0, 1.40, -.20), (.135, .165, .20)), .08); wing = ell(s, (.150, 1.41, .12), (.060, .165, .36)); wing -= .012 * np.abs(np.sin((y * 1.0 - z * .55) * 46)) * on(-.1, .1, z); d = smin(d, wing, .02)
    fan = np.full_like(d, 9.)
    for k, (a, w) in enumerate(((.02, .050), (.085, .046), (.150, .040))): fan = np.minimum(fan, leaf(s, curve([(a * .6, 1.43 - .02 * k, .34), (a, 1.42 - .05 * k, .66), (a * 1.3, 1.22 - .08 * k, .92), (a * 1.5, .93 - .05 * k, 1.05)], 8), np.array([.5, .8, 1, 1.05, 1, .8, .5, .05]) * w, 4.2, (.25, 1, .35)))
    d = smin(d, fan, .03); neck = curve([(0, 1.44, -.30), (0, 1.60, -.50), (0, 1.84, -.53), (0, 2.08, -.45), (0, 2.27, -.47), (0, 2.35, -.56)], 12); d = smin(d, chain(p, neck, [.105, .084, .066, .056, .050, .047, .045, .044, .044, .046, .050, .052], .04), .07)
    h = ell(p, (0, 2.385, -.605), (.056, .060, .090)); beak = smin(cap(p, (0, 2.375, -.665), (0, 2.235, -1.06), .031, .0045, ((1, 0, 0), 1.25)), cap(p, (0, 2.350, -.665), (0, 2.228, -1.01), .022, .004), .004); h = smin(h, beak, .022); eye = ell(s, (.050, 2.398, -.630), (.014, .016, .016)); h = smax(h, -ell(s, (.056, 2.398, -.630), (.013, .020, .022)), .008); d = smin(d, h, .025)
    crest = np.full_like(d, 9.)                                                                                                                                                               # splinters that hang in the air behind the head, like the antlers of the deer
    for a0, a1, w in (((.012, 2.455, -.565), (.030, 2.560, -.420), .019), ((.030, 2.415, -.510), (.060, 2.480, -.345), .018), ((.030, 2.350, -.485), (.062, 2.365, -.330), .015)): crest = np.minimum(crest, leaf(s, curve([a0, tuple((np.array(a0) + a1) / 2 + np.array([0, .012, 0])), a1], 5), [.002, w * .9, w, w * .6, .001], 2.6, (1, .1, 0)))
    leg = chain(s, [(.110, 1.30, .100), (.118, 1.06, .060), (.116, .70, .165)], [.088, .050, .026], .04); leg = smin(leg, ell(s, (.116, .700, .167), (.032, .042, .036)), .012); leg = smin(leg, cap(s, (.116, .70, .165), (.114, .075, .035), .020, .018), .01); toe = np.full_like(d, 9.)
    for a in (-.50, 0, .50): toe = np.minimum(toe, chain(s, [(.114, .060, .030), (.114 + np.sin(a) * .11, .030, .030 - np.cos(a) * .11), (.114 + np.sin(a) * .215, .008, .030 - np.cos(a) * .215)], [.018, .0135, .005], .008))
    toe = np.minimum(toe, cap(s, (.114, .055, .04), (.114, .010, .13), .014, .005)); d = smin(d, smin(leg, toe, .012), .035); d -= noise(p, 33) * .004 * on(1.1, 1.25, y) * (y < 1.7); d = np.minimum(np.minimum(d, eye), crest); band = np.exp(-((y - .70) / .05) ** 2) * (edge(leg, .01))
    rib = edge(fan, .004) * on(.55, 1.0, z); return out(d, np.maximum(on(1.33, 1.22, y) * (y > 1.12) * (x < .12) * .8, np.maximum(edge(beak, .004) * .7, on(1.5, 1.9, y) * (y < 2.34) * .6)), np.maximum(np.maximum(edge(crest, .004), rib * .8), np.maximum(band * .7, np.where(eye <= d + .002, .5, 0))), np.where(crest < .004, 1., 0))

# ---- the grove bearer: a tortoise that stood still so long that the forest moved onto it
SC = [(0, -.72), (0, -.24), (0, .26), (0, .74), (.50, -.58), (.58, -.08), (.56, .44), (.42, .90), (.26, -1.06), (.90, -.34), (.94, .16), (.84, .64), (.66, -.92), (.20, 1.20)]
@part('tortoise', (-1.42, -.02, -2.45), (1.42, 2.72, 1.85), .0265, 5200, 1.5)
def tortoise(p):
    s = sym(p); x, y, z = s; dome = ell(p, (0, .86, .08), (1.16, 1.02, 1.42)); shell = smax(dome, -(y - .68 - .10 * np.cos(x * 2)), .07); D = np.sort(np.stack([np.hypot(x - a, (z - .08 - b) * .95) for a, b in SC]), 0); gap = D[1] - D[0]; which = np.argmin(np.stack([np.hypot(x - a, (z - .08 - b) * .95) for a, b in SC]), 0); hi = np.array([.16, .10, .20, .12, .04, .12, .02, .10, .03, .0, .06, .01, .0, .02])[which]
    shell += .13 * np.exp(-(gap / .035) ** 2) * (y > .8) - hi * on(.02, .10, gap) * on(.8, 1.1, y) - .02 * np.sin(D[0] * 42) * on(.05, .1, gap); rock = noise(p, 3.1) * .07 + noise(p, 7.3, 1) * .035; shell -= rock * on(.7, 1., y); body = smax(ell(p, (0, .78, .06), (.98, .42, 1.25)), y - .95, .05); d = smin(shell, body, .06)
    neck = chain(p, curve([(0, .78, -1.05), (0, .86, -1.40), (0, 1.00, -1.72)], 6), [.27, .245, .215, .195, .185, .18], .1) + .012 * np.sin((z * 1.0 + y * .35) * 62) * on(-1.0, -1.2, z); h = ell(p, (0, 1.045, -1.92), (.195, .185, .27)); h = smin(h, ell(p, (0, .985, -2.13), (.115, .105, .13)), .07); h = smax(h, -cap(s, (0, .945, -2.27), (.16, .965, -1.95), .012, .008), .015); brow = cap(s, (.11, 1.16, -2.06), (.165, 1.14, -1.90), .045, .035); h = smin(h, brow, .04); eye = ell(s, (.155, 1.075, -2.02), (.036, .038, .042)); h = smax(h, -ell(s, (.175, 1.075, -2.02), (.035, .048, .055)), .02); d = smin(d, smin(neck, h, .09), .10)
    fl = chain(s, [(.70, .78, -.78), (.80, .46, -.86), (.80, .16, -.90)], [.30, .255, .245], .1); bl = chain(s, [(.66, .74, .86), (.76, .44, .96), (.76, .16, .98)], [.30, .25, .235], .1); leg = np.minimum(fl, bl); leg = smin(leg, mn(ell(s, (.80, .09, -.92), (.27, .11, .28)), ell(s, (.76, .09, .96), (.26, .11, .27))), .05); leg += .016 * np.abs(noise(p, 11.)) * 2
    for a in (-.6, 0, .6): leg = smin(leg, mn(ell(s, (.80 + np.sin(a) * .25, .055, -.94 - np.cos(a) * .23), (.055, .05, .07)), ell(s, (.76 + np.sin(a) * .24, .055, .94 - np.cos(a) * .22), (.055, .05, .07))), .02)
    leg = smax(leg, -y, .02); d = smin(d, leg, .09); d = smin(d, chain(p, [(0, .66, 1.25), (0, .48, 1.55), (0, .30, 1.72)], [.13, .08, .02], .05), .08)
    # what lives on it: mushrooms with light under their hats, and a dead little tree
    cap_, stem = np.full_like(d, 9.), np.full_like(d, 9.)
    for mx, my, mz, r in ((.34, 1.86, -.30, .115), (.47, 1.77, -.16, .080), (.24, 1.90, -.10, .060), (-.55, 1.70, .44, .130), (-.41, 1.84, .58, .085), (-.66, 1.56, .62, .065), (.78, 1.42, .62, .095), (-.30, 1.80, -.78, .075)): top = smax(ell(p, (mx, my + r * 1.5, mz), (r, r * .72, r)), -(p[1] - my - r * 1.45), .012); stem = np.minimum(stem, cap(p, (mx * .97, my - .14, mz), (mx, my + r * 1.5, mz), r * .26, r * .18)); cap_ = np.minimum(cap_, top)
    tree = mn(chain(p, curve([(.02, 1.85, .34), (.05, 2.16, .36), (-.06, 2.42, .44), (.04, 2.66, .52)], 8), [.095, .070, .056, .046, .038, .030, .020, .006], .03), chain(p, [(.03, 2.18, .37), (.24, 2.36, .30), (.36, 2.57, .33)], [.045, .028, .005], .02), chain(p, [(-.05, 2.38, .42), (-.26, 2.50, .52), (-.34, 2.66, .50)], [.034, .020, .004], .02), chain(p, [(.24, 2.36, .30), (.40, 2.38, .20)], [.022, .004], .01))
    d = smin(d, tree - np.abs(noise(p, 20)) * .01, .06); d = smin(d, stem, .02); d = np.minimum(np.minimum(d, cap_), eye); moss = on(-.06, .10, noise(p, 2.3, 1) + noise(p, 9.) * .35 + .10) * on(.95, 1.35, y) * (tree > .03) * on(.02, .07, gap) * (cap_ > .01) * (stem > .01); m2 = edge(cap_, .012); under = on(.02, -.02, 0 * y) + 0
    return out(d - moss * np.abs(noise(p, 17., 1)) * .05, moss, np.maximum(m2 * .75 + edge(stem, .01) * .5 * (cap_ > .01), np.maximum(np.exp(-(gap / .028) ** 2) * (y > .95) * (tree > .05) * .35, np.where(eye <= d + .004, .5, 0))))
if __name__ == '__main__':
    import build_creatures_b
    only = sys.argv[4].split(',') if len(sys.argv) > 4 else None
    if only: [U.PARTS.pop(k) for k in list(U.PARTS) if k not in only]
    U.run()
