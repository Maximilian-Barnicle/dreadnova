"""second half of build_facade.py: weathers the front. usage: python3 -I paint_facade.py workdir"""
import numpy as np, sys
from PIL import Image
from scipy import ndimage as nd
W = sys.argv[1]; Z = np.load(W + '/pass.npz'); ids, nor, dep, ao = Z['ids'], Z['nor'], Z['dep'], Z['ao']; N = ids.shape[0]; rng = np.random.default_rng(3)
def noise(f, sx=1., sy=1., p=1.9):
    """noise without seams: random waves around frequency f (per picture), falling off towards fine detail"""
    k = np.fft.fftfreq(N) * N; X, Y = np.meshgrid(k * sx, k * sy); r = np.hypot(X, Y); a = np.where(r < f, 0, (np.maximum(r, 1) / f) ** (-p / 2 - .5)); x = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * a).real; return (x - x.mean()) / x.std()
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
wrap = lambda x, s: nd.gaussian_filter(x, s, mode='wrap')
stone, brass, glass, hole, plate = [(ids == k) for k in range(5)]; s = N / 1024
big, mid, fine, grain = noise(3), noise(9), noise(40), noise(150, p=1.)
# dirt: collects in corners, runs down from every sill and ledge
cav = sm(.95, .35, ao); ledge = np.clip(dep - np.roll(dep, int(5 * s), 0), 0, .4) * 2.5; run = np.zeros((N, N)); acc = np.zeros(N); fall = .5 ** (1 / (150 * s)); st = np.clip(noise(26, 1, .001, .8) * .5 + .55, 0, 1.6)[0]
for _ in range(2):
    for y in range(N): acc = np.maximum(acc * fall, ledge_y) if (ledge_y := np.clip(np.roll(dep, 3, 0)[y] - dep[y], 0, .35) * 3) is not None else acc; run[y] = acc
run = wrap(run * st[None], .8 * s) * (.6 + .25 * mid.clip(-1.5, 2))
c = np.empty((N, N, 3)); base = np.array([.50, .455, .385]); cold = np.array([.36, .355, .335]); warm = np.array([.60, .50, .36]); t = sm(-1.2, 1.4, big + .5 * mid)[..., None]; c[:] = cold * (1 - t) + base * t; c = c * (1 - .35 * sm(.5, 2, fine)[..., None]) + warm * .35 * sm(.5, 2, fine)[..., None]
# every storey a slightly different stone, fine joints between the blocks
yy, xx = np.mgrid[0:N, 0:N] / N; row = np.floor(yy * 32).astype(int); col = np.floor(xx * 16 + .5 * (row % 2)).astype(int) % 16; tone = rng.uniform(.86, 1.10, (32, 16))[row, col]; c *= tone[..., None]
jy = np.abs((yy * 32) % 1 - .5) > .5 - .02; jx = np.abs((xx * 16 + .5 * (row % 2)) % 1 - .5) > .5 - .01; flat = np.abs(nor[..., 2]) > .97; joint = (jy | jx) & stone & flat; c[joint] *= .62
c *= (1 + .10 * grain + .06 * fine)[..., None]
crack = sm(.045, .0, np.abs(noise(5, p=1.5))) * sm(.9, 1.7, noise(3)); c *= (1 - .7 * crack)[..., None]
chip = sm(1.55, 1.75, noise(12) + .9 * sm(.02, .10, np.hypot(nor[..., 0], nor[..., 1])) * .6) * stone; c = c * (1 - .45 * chip[..., None]) + np.array([.62, .57, .49]) * .45 * chip[..., None]
b = np.empty_like(c); g = sm(-.2, 1.0, mid + .7 * fine + 1.2 * cav)[..., None]; b[:] = np.array([.42, .27, .10]) * (1 - g) + np.array([.16, .36, .29]) * g; b *= (1 + .12 * grain)[..., None]; met = brass | plate; c[met] = b[met]
c = c * (1 - np.clip(run * .75, 0, .8)[..., None]) + np.array([.10, .085, .06]) * np.clip(run * .75, 0, .8)[..., None]
c *= (.16 + .84 * ao ** 2.2)[..., None]
gl = np.empty_like(c); gl[:] = [.055, .075, .075]; gl *= (1 + .5 * sm(0, 1.5, mid)[..., None]); gl += (np.array([.20, .19, .16]) * sm(.3, 1.6, noise(7) + .5 * fine)[..., None] * .5); c[glass] = gl[glass]
opening = wrap(hole.astype(float), .6 * s); c[hole] = [.006, .008, .008]
rough = np.where(met, .42 + .25 * g[..., 0], .86); rough[glass] = .16; rough = np.clip(rough + .06 * fine, .08, 1)
n = nor.copy(); hgt = .010 * fine + .014 * mid * .3 + .006 * grain - .05 * crack - .02 * joint - .03 * chip; hgt[glass | hole] = 0; k = N / 18 * .5; n[..., 0] -= (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * k * .15; n[..., 1] += (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * k * .15
n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-9; q = np.clip(np.power(np.clip(c, 0, 1), 1 / 2.2), 0, 1)
im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
im(q).save(W + '/facade_c.png'); im(np.dstack([q, 1 - opening])).save(W + '/facade.webp', quality=86, method=6); im(np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, rough], 2)).save(W + '/facade_n.png'); Image.open(W + '/facade_n.png').save(W + '/facade_n.webp', quality=84, method=6)
for f in ('facade', 'facade_n'): Image.open(f'{W}/{f}.webp').resize((1024, 1024), Image.LANCZOS).save(f'{W}/{f}_s.webp', quality=82, method=6)
print('mean colour', c[stone].mean(0), 'open', hole.mean())
