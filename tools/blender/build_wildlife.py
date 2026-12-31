"""The peaceful animals: echo deer, glass swallow, dragonfly, sea turtle, ray and whale. Sculpted from distance fields like Undertow.
y = up, front = -z, metres, each animal in one piece and at rest; the game bends it (src/render/wildlife.ts). Vertex colour: r = pale, g = inner light, b = hollows,
a = deer: floating splinters of the antlers, bird: legs, dragonfly: wings, turtle: flippers.
usage: build_wildlife.py raw.glb ; then node tools/undertow_pack.mjs raw.glb assets/models/wildlife.glb"""
import math, numpy as np
import build_undertow as U
from build_undertow import noise, smin, smax, L, ell, cap, chain, curve, part, sym
U.PARTS.clear(); ls = np.linspace; zero = lambda d: np.zeros_like(d); edge = lambda d, w: np.exp(-(np.maximum(d, 0) / w) ** 2); on = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1)
def leaf(p, pts, w, thin, side): return chain(p, pts, w, .01, (side, thin))

# ---- the echo deer: long legs, a long neck, and antlers that broke long ago. The splinters never fell down: they still float where they were
@part('deer', (-.44, -.02, -1.20), (.44, 2.32, .95), .0085, 5200)
def deer(p):
    s = sym(p); x, y, z = s
    d = ell(p, (0, .885, -.27), (.150, .225, .30)); d = smin(d, ell(p, (0, .895, .06), (.142, .175, .34)), .09); d = smin(d, ell(p, (0, .935, .30), (.115, .130, .26)), .09); d = smin(d, ell(p, (0, .945, .46), (.130, .165, .22)), .09); d = smin(d, chain(p, [(0, 1.06, -.36), (0, 1.045, -.05), (0, 1.055, .30), (0, 1.03, .56)], [.05, .042, .045, .04], .05), .06)
    d = smin(d, ell(s, (.085, .86, -.36), (.075, .19, .13)), .05); d = smin(d, ell(s, (.085, .83, .46), (.080, .21, .155)), .06)                                        # shoulder and thigh
    neck = chain(p, curve([(0, .98, -.46), (0, 1.17, -.62), (0, 1.36, -.72), (0, 1.52, -.775)], 7), [.135, .112, .092, .078, .069, .064, .062], .05, ((1, 0, 0), 1.22)); d = smin(d, neck, .09)
    h = ell(p, (0, 1.565, -.835), (.066, .074, .105)); h = smin(h, cap(p, (0, 1.548, -.90), (0, 1.488, -1.085), .049, .030), .035); h = smin(h, ell(p, (0, 1.480, -1.080), (.031, .027, .034)), .015); h = smin(h, cap(p, (0, 1.505, -.86), (0, 1.468, -1.045), .034, .019), .02)
    brow = cap(s, (.040, 1.602, -.895), (.050, 1.600, -.835), .016, .014); h = smin(h, brow, .02); d = smin(d, h, .035)
    eye = ell(s, (.056, 1.577, -.893), (.016, .0185, .020)); d = smax(d, -ell(s, (.063, 1.577, -.893), (.016, .021, .024)), .010); nos = ell(s, (.017, 1.488, -1.108), (.008, .007, .010)); d = smax(d, -nos, .006); d = smax(d, -cap(s, (.004, 1.466, -1.095), (.030, 1.476, -1.030), .003, .002), .004)
    ear = leaf(s, curve([(.045, 1.610, -.795), (.105, 1.665, -.765), (.165, 1.700, -.745), (.215, 1.712, -.735)], 8), [.017, .031, .040, .043, .039, .029, .015, .002], 3.6, (.25, -.5, .85)); cup = leaf(s, curve([(.075, 1.640, -.790), (.125, 1.680, -.772), (.185, 1.705, -.752)], 6), [.010, .022, .026, .022, .012, .001], 3., (.25, -.5, .85)); ear = smax(ear, -cup, .006); d = smin(d, ear, .012)
    # legs: long and dry, with real knees, hocks and split hooves
    f = chain(s, [(.092, .86, -.35), (.092, .665, -.285), (.090, .52, -.315), (.088, .395, -.340)], [.075, .056, .036, .031], .03); f = smin(f, ell(s, (.088, .390, -.347), (.030, .042, .031)), .015); f = smin(f, chain(s, [(.088, .37, -.340), (.088, .24, -.332), (.088, .115, -.325)], [.0245, .0195, .0225], .012), .012); f = smin(f, cap(s, (.088, .110, -.325), (.088, .050, -.352), .0225, .019), .012)
    b = chain(s, [(.092, .90, .46), (.098, .685, .375), (.092, .55, .490), (.088, .435, .590)], [.110, .072, .043, .027], .04); b = smin(b, cap(s, (.088, .440, .600), (.088, .395, .585), .027, .029), .015); b = smin(b, chain(s, [(.088, .39, .580), (.088, .25, .548), (.088, .115, .520)], [.0265, .0205, .0230], .012), .012); b = smin(b, cap(s, (.088, .110, .520), (.088, .050, .490), .0230, .019), .012)
    hoof = np.minimum(cap(s, (.088, .046, -.352), (.088, .012, -.374), .021, .027), cap(s, (.088, .046, .490), (.088, .012, .468), .021, .027)); hoof = smax(hoof, -y, .004);
    d = smin(smin(d, f, .035), b, .04); d = smin(d, hoof, .008)
    tail = chain(p, curve([(0, 1.0, .66), (0, .97, .76), (0, .86, .82), (0, .76, .82)], 6), [.030, .036, .036, .031, .020, .004], .02, ((1, 0, 0), 1.3)); d = smin(d, tail, .03)
    fur = noise(p, 26.) * .0035 + np.abs(noise((p[0] * 1.4, p[1] * .7, p[2] * .8), 34., 1)) * .003; soft = 1 - on(.08, .02, np.minimum(np.abs(eye), .1)) * 1.; d = d - fur * on(.42, .7, y) * soft
    # a fallen line of light down the neck and the back, and spots like stars
    spine = edge(np.abs(p[0]), .010) * on(.95, 1.02, y + .10 * (z < -.4)) * (z > -.76) * (z < .62) * (np.sin(z * 58 + y * 40) > -.25) * (y > np.interp(z, [-.8, -.45, 0, .7], [1.45, 1.02, .98, .98])); q = noise((p[0] * .8, p[1], p[2]), 27., 1); spots = on(.30, .36, q) * on(.80, .92, y) * on(-.50, -.30, z) * (y < 1.12)
    belly = on(.80, .70, y) * on(.0, .03, .12 - np.abs(p[0])) * (np.abs(z) < .5) * (y > .6); pale = np.clip(belly * .8 + edge(tail, .008) * (z > .775) + edge(cup, .012) * .7 + on(-1.03, -1.07, z) * .55 + on(.20, .10, y) * .25, 0, 1)
    ant = np.full_like(d, 9.)                                                                                                                                               # the splinters, twice seven, around the shape of antlers
    for k, (a0, a1, w) in enumerate((((.060, 1.690, -.80), (.085, 1.775, -.770), .017), ((.100, 1.815, -.755), (.150, 1.900, -.715), .017), ((.168, 1.930, -.70), (.212, 2.020, -.68), .016), ((.222, 2.055, -.675), (.232, 2.165, -.70), .013), ((.085, 1.825, -.80), (.092, 1.905, -.885), .012), ((.195, 1.945, -.745), (.225, 2.010, -.835), .011), ((.250, 1.985, -.63), (.315, 2.055, -.57), .011))):
        ant = np.minimum(ant, leaf(s, curve([a0, tuple((np.array(a0) + a1) / 2 + np.array([.006, 0, -.004])), a1], 5), [.002, w * .9, w, w * .62, .001], 1.7, (.7, -.5, .3 + .1 * k)))
    d = np.minimum(d, eye); lit = np.maximum(np.where(eye <= d + .002, .55, 0), np.maximum(spine * .9, spots * .75)); a = ant < d; d = np.minimum(d, ant)
    return d, np.where(a, .9, pale), np.where(a, .85 * edge(ant, .003) + .1, lit), np.where(a, 1., 0)

# ---- the glass swallow: narrow wings, a split tail, wing tips you can nearly look through
@part('bird', (-.66, -.17, -.30), (.66, .13, .44), .0052, 1500)
def bird(p):
    s = sym(p); x, y, z = s; d = chain(p, curve([(0, .010, -.235), (0, .022, -.170), (0, .004, -.06), (0, -.004, .07), (0, .004, .19)], 9), [.020, .036, .040, .046, .053, .050, .040, .026, .012], .02); d = smin(d, cap(p, (0, .006, -.235), (0, -.004, -.292), .012, .0025), .006)
    arm = curve([(.02, .018, -.075), (.17, .040, -.115), (.33, .034, -.055), (.50, .020, .055), (.635, .008, .170)], 14); lead = chain(s, arm, ls(.0125, .0035, 14), .004)
    # the wing is a thin blade behind its front edge
    ax = np.array([q[0] for q in arm]); az = np.array([q[2] for q in arm]); ay = np.array([q[1] for q in arm]); f = np.interp(x, ax, az); up = np.interp(x, ax, ay); deep = np.interp(x, [.0, .06, .2, .33, .5, .60, .64], [.135, .145, .135, .120, .085, .040, .0]); u = (z - f) / np.maximum(deep, 1e-3); fan = .010 * np.abs(((x * 34 + u * 1.2) % 1) - .5) * on(.10, .2, x)
    wing = np.maximum(np.abs(y - up + .018 * np.clip(u, 0, 1) ** 2) - np.interp(u, [0, .25, 1], [.0075, .0065, .0040]), np.maximum((u - 1) * deep + fan, np.maximum(-(u) * deep, x - .632))); d = smin(d, np.minimum(lead, wing), .010)
    t = leaf(s, curve([(.004, .004, .16), (.026, .004, .27), (.060, .002, .42)], 7), [.012, .021, .024, .021, .015, .008, .002], 4., (0, 1, 0)); d = smin(d, t, .008); leg = cap(s, (.020, -.040, .02), (.022, -.140, .012), .005, .0036); leg = np.minimum(leg, cap(s, (.022, -.142, .012), (.024, -.146, -.026), .0036, .003)); a = leg < d; d = np.minimum(d, leg)
    eye = ell(s, (.024, .028, -.205), (.008, .008, .008)); d = np.minimum(d, eye); under = on(.004, -.010, y - .006); tip = on(.36, .60, x)
    return d, np.clip(under * .95 * (x < .1) + under * .45 + on(-.215, -.24, z) * .0 + .25 * tip, 0, 1) * ~a, np.clip(tip * .55 + on(.27, .40, z) * .45 + np.where(eye <= d + .001, .4, 0), 0, 1) * ~a, np.where(a, 1., 0)

# ---- a dragonfly, larger than at home
@part('dragonfly', (-.145, -.030, -.060), (.145, .034, .175), .00155, 900)
def dragonfly(p):
    s = sym(p); x, y, z = s; d = ell(p, (0, .004, -.004), (.0105, .0125, .020)); d = smin(d, cap(p, (0, .004, .012), (0, .003, .150), .0052, .0036), .006) + .0007 * np.sin(z * 520) * (z > .02); d = smin(d, ell(p, (0, .004, -.030), (.009, .009, .008)), .003); eye = ell(s, (.0085, .006, -.034), (.0075, .0082, .0082)); d = np.minimum(d, eye); w = np.full_like(d, 9.)
    for z0, z1, ln, wd in ((-.010, -.026, .132, .0125), (.006, .026, .122, .0155)): u = np.clip(x / ln, 0, 1); mid = z0 + (z1 - z0) * u; half = wd * np.interp(u, [0, .12, .55, .85, 1], [.25, .55, 1, .85, .30]); w = np.minimum(w, np.maximum(np.maximum(np.abs(y - .012 - .003 * u) - .0013, np.abs(z - mid) - half * np.sqrt(np.clip(1 - np.clip((x - ln + .016) / .016, 0, 1) ** 2, 0, 1))), x - ln))
    a = w < d; d = np.minimum(d, w); vein = np.abs(np.sin(x * 210)) < .12; return d, np.where(a, .5, 0), np.where(a, on(.100, .112, x) * on(.122, .116, x) * .8 + .12 * vein, np.where(eye <= d + .0005, .5, (np.sin(z * 130) > .55) * (z > .02) * .7)), np.where(a, 1., 0)

# ---- a sea turtle with a shell like cracked stone
@part('turtle', (-.98, -.24, -.86), (.98, .36, .72), .0115, 3000)
def turtle(p):
    s = sym(p); x, y, z = s; r = L(p[0] / .40, (p[2] - .02) / .52); top = ell(p, (0, -.02, .02), (.40, .285, .52)); low = ell(p, (0, .0, .02), (.36, .115, .48)); shell = smax(top, -(y + .035), .02); d = smin(shell, low, .02)
    # scutes: a row in the middle and one on each side, with deep seams between
    pts = [(0, -.34), (0, -.12), (0, .10), (0, .31), (.20, -.25), (.24, -.02), (.23, .20), (.13, .40), (.10, -.45)]; D = np.sort(np.stack([np.hypot(x - a, (z - b) * 1.1) for a, b in pts]), 0); seam = D[1] - D[0]; g = np.exp(-(seam / .016) ** 2) * (y > .0); d += g * .013 - on(.0, .10, seam) * .012 * (y > .02); rim = np.abs(r - .97) < .10
    h = ell(p, (0, .015, -.60), (.085, .078, .115)); h = smin(h, cap(p, (0, .005, -.36), (0, .012, -.55), .075, .062), .05); h = smin(h, ell(p, (0, -.005, -.695), (.040, .040, .040)), .03); eye = ell(s, (.068, .035, -.640), (.018, .020, .022)); d = smin(d, h, .03)
    ff = leaf(s, curve([(.26, -.02, -.33), (.48, -.03, -.47), (.72, -.05, -.36), (.92, -.075, -.08)], 9), [.075, .085, .095, .098, .092, .080, .060, .036, .008], 3.6, (0, 1, .12)); bf = leaf(s, curve([(.20, -.03, .36), (.33, -.05, .50), (.44, -.07, .64)], 6), [.06, .075, .080, .068, .045, .010], 3.2, (0, 1, 0)); fin = np.minimum(ff, bf); d = smin(d, fin, .03); d = smin(d, cap(p, (0, -.02, .5), (0, -.03, .62), .03, .004), .02); d = np.minimum(d, eye)
    q = np.abs(noise(p, 14., 1)); net = np.exp(-(q / .05) ** 2); skin = edge(np.minimum(h, fin), .02); return d - noise(p, 20.) * .003, np.clip(skin * net * .8 + on(-.03, -.07, y) * .85 + rim * .06 * (y > -.02), 0, 1), np.clip(g * (y > .03) * .75 + np.where(eye <= d + .002, .3, 0), 0, 1), np.where(np.minimum(ff, bf) < .02, on(.24, .46, x) + on(.30, .5, z) * (x < .5), 0).clip(0, 1)

# ---- a ray, three metres from tip to tip, with a line of light along its edge
@part('ray', (-1.62, -.20, -.95), (1.62, .24, 2.05), .0185, 2200)
def ray(p):
    s = sym(p); x, y, z = s; u = np.clip(x / 1.55, 0, 1); f = np.interp(u, [0, .12, .35, .7, 1], [-.62, -.60, -.40, -.02, .42]); b = np.interp(u, [0, .10, .35, .7, 1], [.72, .62, .50, .44, .47]); mid = (f + b) / 2; half = np.maximum((b - f) / 2, .01); v = (z - mid) / half
    thick = .135 * np.exp(-(x / .30) ** 2) + .042 * (1 - u) ** .8 + .006; d = np.maximum((np.abs(y - .05 * u ** 2) - thick * np.sqrt(np.clip(1 - v ** 2, 0, 1))) * .8, np.maximum((np.abs(v) - 1) * half * .7, x - 1.55)); d = smin(d, ell(p, (0, .02, -.18), (.24, .135, .50)), .06)
    horn = leaf(s, curve([(.17, -.01, -.55), (.21, -.02, -.72), (.17, -.04, -.88)], 5), [.055, .055, .045, .030, .006], 1.9, (1, 0, 0)); d = smin(d, horn, .03); d = smin(d, chain(p, [(0, .03, .55), (0, .03, 1.1), (0, .02, 2.0)], [.038, .018, .005], .02), .04); d = smin(d, leaf(p, curve([(0, .05, .55), (0, .14, .66), (0, .17, .78)], 4), [.05, .045, .03, .005], 3., (1, 0, 0)), .02); eye = ell(s, (.215, .025, -.52), (.022, .026, .03)); d = np.minimum(d, eye); gill = np.zeros_like(d)
    for k in range(5): gill = np.maximum(gill, np.exp(-((z + .30 - k * .085 + .12 * x) / .014) ** 2) * on(.09, .11, x) * on(.27, .24, x) * (y < 0))
    rim = on(.90, .985, np.abs(v)) * on(.16, .3, u); spot = on(.44, .50, noise(p, 5., 1)) * (y > .02); return d + gill * .01, np.clip((y < .005) * .95 + spot * .5, 0, 1), np.clip(rim * .7 * (y > -.02) + spot * .55 + np.where(eye <= d + .003, .3, 0), 0, 1), zero(d)

# ---- a whale, sixteen metres, old as the drowned city: ridges of stone on its back, slow lines of light on its sides
@part('whale', (-5.3, -2.0, -8.3), (5.3, 2.2, 8.6), .074, 7000)
def whale(p):
    s = sym(p); x, y, z = s; Z = [-7.9, -7.2, -5.6, -3.6, -1.0, 1.8, 4.4, 6.3, 7.3]; sm = lambda R: np.interp(z, ls(-8.1, 8.0, 90), np.convolve(np.pad(np.interp(ls(-8.1, 8.0, 90), [-8.1, *Z, 8.0], R), 4, 'edge'), np.ones(9) / 9, 'valid')); rx = sm([.03, .30, .85, 1.35, 1.62, 1.72, 1.45, .85, .36, .18, .04]); ry = sm([.03, .20, .62, 1.12, 1.45, 1.55, 1.30, .85, .52, .30, .05]); cy = np.interp(z, Z, [-.12, -.08, -.02, -.04, -.06, .0, .08, .10, .10]); q = L(p[0] / rx, (y - cy) / ry); d = np.maximum((q - 1) * np.minimum(rx, ry) * .8, np.maximum(-8.05 - z, z - 7.95))
    d = smin(d, chain(p, [(0, .40, -7.4), (0, 1.02, -4.6), (0, 1.40, -1.5)], [.12, .16, .1], .1), .25); groove = np.abs(((np.arctan2(p[0], -(y - cy)) * 11) % 1) - .5) * 2; d += .055 * on(.55, .0, groove) * on(-.05, -.35, (y - cy) / ry) * on(1.2, -.4, z) * on(-7.8, -7.2, z)                    # folds of the throat
    jaw = np.exp(-((y - np.interp(z, [-7.8, -6., -4.3, -3.7], [-.02, .22, .10, -.45])) / .055) ** 2) * (z < -3.7); d += jaw * .07; eye = ell(s, (1.40, -.38, -3.85), (.10, .11, .15)); d = smax(d, -ell(s, (1.47, -.36, -3.85), (.12, .15, .22)), .05); d = np.minimum(d, eye)
    fin = leaf(s, curve([(1.35, -.75, -2.6), (2.6, -1.05, -1.8), (3.9, -1.25, -.5), (4.9, -1.30, 1.0)], 10), [.52, .58, .60, .58, .54, .48, .42, .33, .22, .05], 3.4, (.1, 1, 0)); fin += .07 * np.maximum(0, np.sin(x * 5.2)) * (z < np.interp(x, [1.3, 4.9], [-2.6, .8])); d = smin(d, fin, .25)
    fluke = leaf(s, curve([(.05, .10, 7.0), (.95, .13, 7.35), (2.0, .16, 7.95), (2.75, .18, 8.45)], 8), [.34, .46, .50, .46, .38, .28, .16, .03], 3.8, (0, 1, 0)); d = smin(d, fluke, .15); back = np.full_like(d, 9.)
    for k in range(9): zz = 1.3 + k * .60; back = np.minimum(back, leaf(p, curve([(0, np.interp(zz, Z, [.1, .5, 1.05, 1.4, 1.48, 1.28, .92, .60, .4]) - .1, zz - .25), (0, np.interp(zz, Z, [.1, .5, 1.05, 1.4, 1.48, 1.28, .92, .60, .4]) + .30 - .02 * k, zz + .22)], 4), [.26, .22, .14, .02], 1.9, (1, 0, 0)))
    d = smin(d, back, .10); st = edge(np.abs(y - cy - .30 * np.sin(z * .8) - .1), .035) * (z > -3.2) * (z < 6.4) * (x > .3) * (np.sin(z * 7.) > -.4); dots = on(.46, .52, noise(p, 1.5, 1)) * (z < -3.9) * (y > .1); rock = on(.20, .34, noise(p, 1.9)) * (y > .5)
    return d - noise(p, 1.3) * .03 - rock * .03, np.clip(on(-.30, -.55, (y - cy) / ry) * .85 + rock * .4 + edge(back, .05) * .35, 0, 1), np.clip(st * .8 + dots * .7 + np.where(eye <= d + .01, .3, 0), 0, 1), zero(d)
if __name__ == '__main__': U.run()
