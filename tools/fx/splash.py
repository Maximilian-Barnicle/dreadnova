"""Throws half a million drops of water into the air and writes an 8x8 flipbook: green = light, blue = how much it covers.
usage: python3 tools/fx/splash.py out.png"""
import sys, numpy as np
from scipy.ndimage import gaussian_filter, zoom
from PIL import Image
rng = np.random.default_rng(7); F, C, H = 64, 256, 512; n = 700_000
def field(shape, s, seed): x = gaussian_filter(np.random.default_rng(seed).standard_normal(shape).astype(np.float32), s, mode='wrap'); return x / x.std()
def pick(f, *u): return f[tuple((np.clip(q, 0, .99999) * s).astype(int) for q, s in zip(u, f.shape))]
# water leaves the surface in sheets that tear into strings: neighbours in angle and time get nearly the same speed
phi = rng.random(n); e = rng.random(n) ** 1.4 * .30; core = rng.random(n) < .55
A = field((512, 128), (9, 4), 1) * .75 + field((512, 128), (2.2, 5), 2) * .6; B = field((512, 128), (3, 4), 3); G = field((512, 128), (2.0, 3.2), 4) + .7 * field((512, 128), (5, 9), 5)
a = pick(A, phi, e / .3); b = pick(B, phi, e / .3); keep = rng.random(n) < 1 / (1 + np.exp(-4.5 * (pick(G, phi, e / .3) - .25)))
phi, e, core, a, b = (q[keep] for q in (phi, e, core, a, b)); n = len(phi); print('drops', n)
T = .46; top = np.where(core, .62 + .17 * a, .34 + .16 * a) * (1 - e * 1.9) * rng.normal(1, .05, n); top = np.clip(top, .03, .93); g = 2 * .80 / T ** 2; vy = np.sqrt(2 * g * top); out = np.where(core,   .20 + .09 * b, .52 + .17 * b) * rng.normal(1, .05, n)
th = phi * 2 * np.pi; ox, oz = np.cos(th), np.sin(th); r0 = np.where(core, .035, .075); wob = rng.normal(0, 1, (3, n)).astype(np.float32); frames = []
size = rng.random(n)
for f in range(F):
    t = (f + .6) / F * 1.12 - e; on = t > 0; t = np.clip(t, 0, None); y = vy * t - .5 * g * t * t; dr = (1 - np.exp(-1.4 * t)) / 1.4; w = t * .035 * (.3 + size); x = (r0 + out * dr) * ox + wob[0] * w; z = (r0 + out * dr) * oz + wob[2] * w; y = y + wob[1] * w * .7; on &= y > 0
    px, py = (x + .5) * H, (1 - y) * H; X, Y, Z = px[on], py[on], z[on]; S = size[on]; tt = t[on]
    def lay(m, s, wt=1.0):
        q = dict(bins=(H, H), range=((0, H), (0, H))); d = np.histogram2d(Y[m], X[m], weights=np.full(m.sum(), wt), **q)[0]; k = np.histogram2d(Y[m], X[m], weights=Z[m] * wt, **q)[0]; return np.stack([gaussian_filter(d, s), gaussian_filter(k, s)])
    fine = S < .72; L = lay(fine, 1.1, 1.25) + lay(~fine, 2.4, 1.0) + lay(S > .9, 12 + 12 * f / F, 1.2); d, zz = L; d = d.astype(np.float32); age = f / F; dens = d * .34
    cov = 1 - np.exp(-dens); soft = gaussian_filter(d, 5); sh = np.exp(-.0045 * (np.cumsum(soft[:, ::-1], 1)[:, ::-1] * .7 + np.cumsum(soft, 0) * .3)); front = np.clip(.5 + zz / (d + 1e-3) * 2.6, 0, 1); gx = np.gradient(gaussian_filter(np.log1p(d), 2.2), axis=1); lit = np.clip((.30 + .55 * front - 1.1 * gx) * (.45 + .55 * sh) + .30 * np.exp(-dens * .6), 0, 1)
    u = (np.arange(H) + .5) / H; vg = np.clip(np.minimum(np.minimum(u, 1 - u)[None, :], u[:, None]) / .05, 0, 1); cov = cov * vg * np.clip((1.06 - age) / .30, 0, 1); frames.append(np.stack([np.zeros_like(cov), lit, cov], -1).reshape(C, 2, C, 2, 3).mean((1, 3)))
img = np.zeros((8 * C, 8 * C, 3), np.float32)
for i, fr in enumerate(frames): img[i // 8 * C:(i // 8 + 1) * C, i % 8 * C:(i % 8 + 1) * C] = fr
Image.fromarray((img.clip(0, 1) * 255).astype(np.uint8)).save(sys.argv[1]); print('saved')
bg = np.array([90, 130, 170.]); v = np.concatenate([np.concatenate([frames[j] for j in (3, 10, 18, 27)], 1), np.concatenate([frames[j] for j in (34, 42, 50, 58)], 1)]); l, c = v[..., 1:2], v[..., 2:3]; Image.fromarray(np.clip(bg * (1 - c) + c * (np.array([60, 120, 140.]) * (1 - l) + 270 * l), 0, 255).astype(np.uint8)).save('/tmp/splash_see.png')
