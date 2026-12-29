"""The Stalker: a hunter with four running legs and two folded scythes. Sculpted from distance fields like Undertow.
y = up, front = -z, metres; every part hangs in its own joint. Vertex colour: r = pale armour, g = inner light, b = hollows.
usage: build_stalker.py out.glb [preview.png] [voxel scale]"""
import math, numpy as np
import build_undertow as U
from build_undertow import noise, smin, smax, L, ell, cap, chain, curve, part, sym
U.PARTS.clear(); ls = np.linspace
def skin(p): a = noise(p, 9.); return np.sqrt(np.abs(a)) - .4 + .3 * noise(p, 22., 1)
zero = lambda d: np.zeros_like(d)
edge = lambda d, w: np.exp(-(np.maximum(d, 0) / w) ** 2)
def plate(p, c, r, turn=0.):
    """a pointed scute with a keel: diamond outline, flat sides that meet in a ridge"""
    q = [p[i] - c[i] for i in range(3)]; co, si = math.cos(turn), math.sin(turn); q = [q[0], q[1] * co + q[2] * si, q[2] * co - q[1] * si]; a = [np.abs(q[i]) / r[i] for i in range(3)]
    k = (a[0] ** 1.15 + a[1] ** 1.15 + a[2] ** 1.15) ** (1 / 1.15); return (k - 1) * min(r) * .72
def blade(p, pts, w, thick, side=(1, 0, 0)):
    """a sharp crystal blade along points: wide in one direction, thin in the other"""
    return chain(p, pts, w, .02, (side, thick))

@part('torso', (-1.15, -1.0, -1.25), (1.15, 2.1, 1.75), .027, 12000)
def torso(p):
    s = sym(p); x, y, z = s; d = ell(p, (0, .0, -.30), (.52, .62, .72)); d = smin(d, ell(p, (0, .08, .55), (.38, .42, .75)), .35); d = smin(d, ell(s, (.42, .20, -.52), (.24, .42, .36)), .16)
    d = smin(d, chain(s, curve([(.18, .52, -.85), (.26, .60, -.2), (.18, .46, .6), (.10, .40, 1.2)], 8), ls(.16, .10, 8), .06), .12)          # muscles along the spine
    # ribs: thin bars that show through the skin
    q = ((z + .35 * y + 5) / .19 % 1 - .5) * .19; on = np.interp(z, [-.35, -.15, .75, .95], [0, 1, 1, 0]) * np.interp(np.abs(y + .08), [.30, .44], [1, 0]); d -= .030 * np.exp(-(q / .038) ** 2) * on
    neck = cap(p, (0, .28, -.75), (0, .42, -1.15), .30, .24); d = smin(d, neck, .2)
    # armour: overlapping plates on the shoulders and down the spine
    pl = np.full_like(d, 9.)
    for k in range(5): c = plate(s, (.44 + .10 * math.sin(k * .75), .56 - k * .19, -.52 + k * .07), (.30 - .02 * k, .22, .50 - .05 * k), .35 - .1 * k); pl = np.minimum(pl, c)
    for k in range(6): zz = -.72 + k * .36; c = plate(p, (0, .50 - .018 * k * k + .05, zz), (.36 - .02 * k, .20, .34), .22); pl = np.minimum(pl, c)
    cut = smax(pl, -(d + .02), .02); d = smin(d, cut, .025); arm = edge(cut, .018)
    # nine blades on the back, longest in the middle, each with light inside
    b = np.full_like(d, 9.)
    for k in range(5):
        zz = -.62 + k * .40; ln = [.62, 1.02, 1.22, .92, .55][k]; b = np.minimum(b, blade(p, curve([(0, .52 - .02 * k, zz), (0, .60 + ln * .55, zz + ln * .22), (0, .55 + ln, zz + ln * .72)], 7), [.17, .16, .14, .11, .08, .045, .008], 3.6))
    for k in range(4):
        zz = -.45 + k * .38; ln = [.55, .78, .72, .45][k]; b = np.minimum(b, blade(s, curve([(.17, .46, zz), (.36 + ln * .22, .55 + ln * .5, zz + ln * .25), (.42 + ln * .34, .5 + ln * .85, zz + ln * .75)], 6), [.12, .115, .095, .07, .04, .006], 3.4, (.86, -.5, 0)))
    d = smin(d, b, .035); light = edge(b, .012) * np.interp(y, [.62, .95], [0, 1]); slit = np.abs(noise(p, 2.1, 1)); vein = np.exp(-(slit / .012) ** 2) * (1 - arm) * np.interp(y, [-.2, .3], [0, 1]) * (light < .1); d += vein * .012 - noise(p, 5.) * .018 - skin(p) * .016 * (1 - arm)
    return d, np.clip(arm + .25 * light, 0, 1), np.clip(light + vein * .55, 0, 1), zero(d)

@part('hips', (-.85, -.85, -.55), (.85, .95, 1.15), .027, 6000)
def hips(p):
    s = sym(p); x, y, z = s; d = ell(p, (0, .05, .10), (.34, .37, .55)); d = smin(d, ell(s, (.26, -.02, .45), (.27, .40, .40)), .16); d = smin(d, cap(p, (0, .16, .6), (0, .18, 1.0), .22, .15), .14); pl = np.full_like(d, 9.)
    for k in range(4): c = plate(s, (.30, .32 - k * .15, .30 + k * .08), (.26, .18, .42 - .04 * k), .3); pl = np.minimum(pl, c)
    for k in range(4): pl = np.minimum(pl, plate(p, (0, .34 - .02 * k, -.15 + k * .33), (.28 - .02 * k, .16, .32), .22))
    cut = smax(pl, -(d + .02), .02); d = smin(d, cut, .025); b = np.full_like(d, 9.)
    for k in range(3): ln = [.62, .48, .30][k]; b = np.minimum(b, blade(p, curve([(0, .36, .0 + k * .32), (0, .42 + ln * .5, .1 + k * .32 + ln * .25), (0, .36 + ln, .1 + k * .32 + ln * .8)], 6), [.13, .12, .10, .07, .04, .006], 3.4))
    d = smin(d, b, .03); l = edge(b, .012) * np.interp(y, [.45, .65], [0, 1]); d -= noise(p, 5.) * .018 + skin(p) * .015 * (1 - edge(cut, .018)); return d, edge(cut, .018), l, zero(d)

@part('head', (-.75, -.45, -1.65), (.75, 1.0, 1.35), .019, 12000)
def head(p):
    s = sym(p); x, y, z = s; d = ell(p, (0, .10, -.18), (.25, .23, .40)); d = smin(d, ell(p, (0, .04, -.70), (.165, .135, .62)), .14); d = smin(d, cap(p, (0, .02, -1.0), (0, -.03, -1.38), .11, .055), .06)
    brow = chain(s, curve([(.07, .13, -1.15), (.18, .20, -.70), (.29, .25, -.25), (.33, .30, .15)], 8), ls(.030, .070, 8), .03, ((.8, -.7, 0), 1.7)); cheek = chain(s, curve([(.10, -.03, -1.1), (.23, -.05, -.5), (.31, .0, -.02), (.25, .06, .3)], 8), [.03, .045, .06, .08, .09, .09, .08, .05], .03, ((.9, .5, 0), 1.6)); d = smin(d, np.minimum(brow, cheek), .035); d += .010 * np.abs(np.sin(z * 21 + y * 14)) * (y > .02) * (z < -.1)
    # crest: seven swept-back crystal horns
    c = np.full_like(d, 9.)
    for x0, y0, x1, y1, z1, w in ((0, .27, 0, .62, .95, .10), (.13, .25, .28, .62, 1.10, .085), (.24, .17, .52, .42, 1.02, .075), (.28, .05, .62, .12, .78, .06)): c = np.minimum(c, blade(s, curve([(x0, y0, -.05), ((x0 + x1) / 2 * 1.05, (y0 + y1) / 2 + .06, z1 * .45), (x1, y1, z1)], 8), w * np.array([1.0, 1.1, 1.05, .92, .74, .52, .28, .04]), 2.4, (.8, -.6, 0) if x0 else (1, 0, 0)))
    # four slanted eyes a side of the skull would be four too many: two each, set deep under the brow
    sock = np.minimum(chain(s, [(.155, .115, -.80), (.215, .150, -.58)], [.040, .055], .02), chain(s, [(.235, .165, -.42), (.275, .20, -.24)], [.030, .042], .02)); d = smax(d, -sock, .025); eye = np.minimum(chain(s, [(.140, .108, -.79), (.195, .140, -.59)], [.030, .042], .02), chain(s, [(.215, .155, -.41), (.255, .188, -.25)], [.022, .032], .02))
    mouth = ell(p, (0, -.16, -.75), (.17, .11, .72)); d = smax(d, -mouth, .03); nos = cap(s, (.035, .03, -1.36), (.06, .06, -1.22), .014, .02); d = smax(d, -nos, .015); t = np.full_like(d, 9.)
    for k in range(11): zz = -1.36 + k * .092; xx = np.interp(zz, [-1.4, -1.1, -.6, -.4], [.035, .085, .155, .175]); ln = .27 if k in (1, 3) else .13 + .05 * math.sin(k * 2.3); t = np.minimum(t, cap(s, (xx, -.05, zz), (xx * 1.02, -.07 - ln, zz + .03), .021, .003))
    d = smin(d, t, .012); mask = np.clip(1.2 - np.maximum(0, z - .05) * 2.4 - np.maximum(0, -y - .02) * 5, 0, 1); d = smin(d, c, .03); cr = np.exp(-(np.abs(noise(p, 2.4, 1)) / .015) ** 2) * mask; d += cr * .010 - noise(p, 9.) * .006; d = np.minimum(d, eye); light = np.where(eye <= d + .006, 1., 0); horn = edge(c, .012) * np.interp(z, [.15, .6], [0, 1])
    return d, np.clip(mask + edge(t, .012), 0, 1) * (1 - light), np.clip(light + horn * .8 + cr * .4, 0, 1), zero(d)

@part('jaw', (-.42, -.42, -1.45), (.42, .22, .25), .017, 4500)
def jaw(p):
    s = sym(p); x, y, z = s; d = chain(s, curve([(.23, .03, .08), (.24, -.06, -.28), (.15, -.12, -.80), (.03, -.10, -1.26)], 9), [.07, .08, .075, .068, .06, .054, .05, .046, .04], .03); d = smin(d, ell(p, (0, -.13, -.70), (.14, .045, .58)), .05); t = np.full_like(d, 9.)
    for k in range(10): zz = -1.24 + k * .092; xx = np.interp(zz, [-1.3, -1.0, -.4], [.035, .08, .17]); ln = .22 if k in (0, 2) else .11 + .04 * math.sin(k * 1.9 + 1); t = np.minimum(t, cap(s, (xx, -.09, zz), (xx * 1.05, -.07 + ln, zz + .02), .020, .003))
    sp = np.full_like(d, 9.)
    for k in range(3): sp = np.minimum(sp, cap(s, (.20 - k * .045, -.10, -.35 - k * .25), (.25 - k * .05, -.30 + k * .03, -.12 - k * .22), .035, .004))
    d = smin(d, np.minimum(t, sp), .015); d -= noise(p, 9.) * .006; return d, np.clip(edge(t, .01) + np.interp(z, [-1.1, -.4], [1, .2]), 0, 1), zero(d), zero(d)

@part('tail', (-.26, -.26, -.18), (.26, .52, .72), .022, 1800)
def tail(p):
    x, y, z = p; d = cap(p, (0, 0, 0), (0, 0, .56), .155, .125); c = np.minimum(plate(p, (0, .10, .14), (.22, .13, .28), .2), plate(p, (0, .08, .42), (.19, .115, .25), .2)); d = smin(d, c, .02); b = blade(p, curve([(0, .12, .16), (0, .30, .30), (0, .42, .58)], 6), [.085, .08, .065, .045, .025, .004], 3.2); d = smin(d, b, .02); d -= noise(p, 6.) * .012; return d, edge(c, .015), edge(b, .01) * np.interp(y, [.18, .3], [0, 1]), zero(d)
@part('sting', (-.42, -.32, -.18), (.42, .42, 1.55), .022, 2400)
def sting(p):
    s = sym(p); x, y, z = p; d = cap(p, (0, 0, 0), (0, 0, .42), .13, .09); b = blade(p, curve([(0, 0, .30), (0, .10, .85), (0, -.05, 1.45)], 8), [.09, .19, .20, .17, .13, .085, .045, .005], 4.); b = np.minimum(b, blade(s, curve([(.05, 0, .28), (.24, .03, .55), (.30, .0, .95)], 6), [.06, .07, .06, .045, .025, .004], 2.6, (0, 1, 0))); d = smin(d, b, .03); return d, edge(b, .01) * .3, edge(b, .01) * np.interp(z, [.4, .7], [0, 1]), zero(d)

@part('thigh', (-.42, -1.2, -.45), (.42, .35, .48), .022, 3200)
def thigh(p):
    x, y, z = p; d = chain(p, curve([(0, 0, 0), (.02, -.28, .06), (0, -.68, .02), (0, -.95, 0)], 8), [.20, .25, .26, .235, .19, .145, .115, .12], .03); d = smin(d, chain(p, [(.07, -.05, -.12), (.06, -.60, -.10)], [.11, .06], .05), .06); pl = np.full_like(d, 9.)
    for k in range(3): c = plate(p, (.15 - .02 * k, -.06 - k * .22, -.05), (.20 - .02 * k, .30, .28 - .03 * k)); pl = np.minimum(pl, c)
    cut = smax(pl, -(d + .015), .02); d = smin(d, cut, .02); sp = cap(p, (0, -.90, .06), (.01, -.80, .36), .055, .005); d = smin(d, sp, .04); d -= noise(p, 6.) * .014 + skin(p) * .013 * (1 - edge(cut, .015)); return d, np.clip(edge(cut, .015) + edge(sp, .01), 0, 1), zero(d), zero(d)
@part('shin', (-.28, -1.12, -.30), (.28, .2, .42), .019, 2400)
def shin(p):
    x, y, z = p; d = chain(p, curve([(0, 0, 0), (0, -.25, .05), (0, -.62, .0), (0, -.92, 0)], 8), [.115, .135, .13, .105, .08, .065, .062, .075], .02); c = np.minimum(plate(p, (.0, -.22, -.09), (.16, .40, .13)), plate(p, (0, -.60, -.05), (.11, .30, .10))); pl = smax(c, -(d + .012), .015); d = smin(d, pl, .015); t = chain(p, curve([(0, -.15, .09), (0, -.5, .13), (0, -.9, .05)], 5), [.03, .028, .026, .024, .03], .01); d = smin(d, t, .04); d -= noise(p, 9.) * .008; return d, edge(pl, .015), zero(d), zero(d)
@part('foot', (-.34, -.42, -.72), (.34, .16, .30), .017, 3200)
def foot(p):
    s = sym(p); x, y, z = p; d = chain(p, curve([(0, 0, 0), (0, -.16, -.06), (0, -.26, -.18)], 5), [.075, .07, .07, .075, .08], .02); cl = np.full_like(d, 9.)
    for a, ln in ((0, .30), (.42, .27)): k = (math.sin(a) * ln, -.30, -.18 - math.cos(a) * ln); d = smin(d, chain(s if a else p, [(math.sin(a) * .06, -.26, -.18), ((math.sin(a) * ln * .6), -.23, -.18 - math.cos(a) * ln * .6), k], [.062, .055, .042], .02), .03); cl = np.minimum(cl, blade(s if a else p, curve([k, (k[0] * 1.2, -.29, k[2] - .10), (k[0] * 1.35, -.385, k[2] - .19)], 5), [.042, .040, .030, .018, .002], 1.6))
    cl = np.minimum(cl, blade(p, curve([(0, -.10, .04), (0, -.16, .16), (0, -.30, .22)], 5), [.035, .032, .024, .014, .002], 1.5)); d = smin(d, cl, .012); d -= noise(p, 10.) * .006; return d, edge(cl, .012), zero(d), zero(d)
@part('arm', (-.28, -1.0, -.28), (.28, .22, .36), .019, 2200)
def arm(p):
    d = chain(p, curve([(0, 0, 0), (.01, -.25, .04), (0, -.55, .01), (0, -.78, 0)], 7), [.12, .145, .13, .10, .082, .08, .10], .02); c = np.minimum(plate(p, (.06, -.16, 0), (.17, .30, .20)), plate(p, (.05, -.46, 0), (.13, .27, .15))); pl = smax(c, -(d + .012), .015); d = smin(d, pl, .015); d -= noise(p, 8.) * .009; return d, edge(pl, .014), zero(d), zero(d)
@part('scythe', (-.22, -1.95, -.72), (.22, .32, .36), .017, 4000)
def scythe(p):
    x, y, z = p; d = chain(p, curve([(0, .05, .04), (0, -.22, .05), (0, -.50, .02)], 5), [.10, .105, .09, .075, .06], .02); sp = blade(p, curve([(0, .02, .05), (0, .14, .16), (0, .26, .30)], 5), [.07, .06, .045, .025, .003], 1.8); b = blade(p, curve([(0, -.18, -.02), (0, -.75, .10), (0, -1.35, -.06), (0, -1.85, -.58)], 12), [.07, .12, .155, .17, .172, .165, .15, .128, .10, .068, .035, .003], 5.); serr = .014 * np.abs(((y / .13) % 1) - .5) * (z > .05); d = smin(d, np.minimum(b + serr, sp), .03); g = edge(b, .012); inner = np.clip(np.interp(np.abs(x), [.004, .02], [0, 1]), 0, 1); return d, np.clip(g * .75 + edge(sp, .01), 0, 1) * (1 - g * np.interp(y, [-.9, -.4], [.6, 0])), g * np.interp(y, [-1.0, -.35], [1, 0]) * (1 - .75 * inner), zero(d)
if __name__ == '__main__': U.run()
