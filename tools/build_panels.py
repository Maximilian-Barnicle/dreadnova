"""The fine lines of the hero's armor: seams, hatches, slats, bolts, holes, scratches. One picture that repeats every 32 cm, drawn by numbers. red and green = which way the surface leans, blue = how open it lies (dark in the seams), with a slightly different tone for every panel.
usage: build_panels.py <folder for armor_n.webp and armor_n_s.webp>"""
import sys, numpy as np; from scipy.ndimage import gaussian_filter as G; from PIL import Image
N = 1024; rng = np.random.default_rng(21); H = np.zeros((N, N), np.float32); T = np.full((N, N), .88, np.float32); y, x = np.mgrid[0:N, 0:N].astype(np.float32)
box = lambda cx, cy, w, h, r: np.hypot(np.maximum(np.abs((x - cx + N / 2) % N - N / 2) - w + r, 0), np.maximum(np.abs((y - cy + N / 2) % N - N / 2) - h + r, 0)) + np.minimum(np.maximum(np.abs((x - cx + N / 2) % N - N / 2) - w + r, np.abs((y - cy + N / 2) % N - N / 2) - h + r), 0) - r
step = lambda d, w=1.6: np.clip(.5 - d / w, 0, 1); cells = []
def split(x0, y0, w, h, d):
    if d == 0 or (max(w, h) < 190 and rng.random() < .35) or min(w, h) < 70: cells.append((x0, y0, w, h)); return
    k = rng.uniform(.32, .68)
    if w > h * (.8 + .5 * rng.random()): split(x0, y0, w * k, h, d - 1); split(x0 + w * k, y0, w * (1 - k), h, d - 1)
    else: split(x0, y0, w, h * k, d - 1); split(x0, y0 + h * k, w, h * (1 - k), d - 1)
split(37, 53, N, N, 6)
for x0, y0, w, h in cells:
    cx, cy = x0 + w / 2, y0 + h / 2; d = box(cx, cy, w / 2, h / 2, 9); ins = step(d + 2.6, 2.2); H += ins * 1.0 - 1.0 * step(d, .01) + step(d, .01) * 0; T = np.where(d < 0, rng.uniform(.78, 1.0), T); q = rng.random(); m = min(w, h)
    if q < .26 and m > 84:      # a hatch that lies deeper, with a bolt in each corner
        a, b = w / 2 - 17, h / 2 - 17; e = box(cx, cy, a, b, 8); H -= step(np.abs(e) - 1.2, 1.6) * .8; H -= step(e, 2) * .35; T = np.where(e < 0, T * .93, T)
        for sx in (-1, 1):
            for sy in (-1, 1): r = np.hypot((x - cx - sx * (a - 10) + N / 2) % N - N / 2, (y - cy - sy * (b - 10) + N / 2) % N - N / 2); H += step(r - 4.2, 1.6) * .9; H -= step(r - 1.7, 1.2) * .8
    elif q < .44 and m > 64:    # slats
        n = int(rng.integers(3, 7)); a, b = w / 2 - 15, h / 2 - 15
        for i in range(n):
            e = box(cx, y0 + 15 + (i + .5) * (h - 30) / n, a, max(2.2, (h - 30) / n * .22), 2.5) if w >= h else box(x0 + 15 + (i + .5) * (w - 30) / n, cy, max(2.2, (w - 30) / n * .22), b, 2.5); H -= step(e, 2.4) * 1.3; T = np.where(e < 0, T * .55, T)
    elif q < .60:               # a row of small holes or studs
        n = int(rng.integers(3, 8)); s = -1 if rng.random() < .6 else 1
        for i in range(n):
            px, py = (x0 + 14 + (i + .5) * (w - 28) / n, y0 + 13) if w >= h else (x0 + 13, y0 + 14 + (i + .5) * (h - 28) / n); r = np.hypot((x - px + N / 2) % N - N / 2, (y - py + N / 2) % N - N / 2); H += s * step(r - 2.8, 1.8) * .9
    elif q < .74 and m > 50: k = rng.uniform(.25, .75); e = np.abs(((x - cx + N / 2) % N - N / 2) * .7071 + ((y - cy + N / 2) % N - N / 2) * .7071 - (k - .5) * m) - 1.1; H -= step(e, 1.6) * step(d + 4) * .7      # a slanted cut
for _ in range(420):            # scratches
    a = rng.uniform(0, np.pi) * .25 + .2; px, py, l = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(10, 70); u = ((x - px + N / 2) % N - N / 2) * np.cos(a) + ((y - py + N / 2) % N - N / 2) * np.sin(a); v = -((x - px + N / 2) % N - N / 2) * np.sin(a) + ((y - py + N / 2) % N - N / 2) * np.cos(a); H -= np.exp(-(v / .8) ** 2) * (np.abs(u) < l) * rng.uniform(.04, .16)
g = lambda a, s: G(a, s, mode='wrap'); H = g(H, .7); nx, ny = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * .62, (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * .62; l = np.sqrt(nx * nx + ny * ny + 1); cav = np.clip(1 + (H - g(H, 7)) * .95, .12, 1.0) * T
I = np.stack([(-nx / l) * .5 + .5, (ny / l) * .5 + .5, cav], 2); im = Image.fromarray((np.clip(I, 0, 1) * 255 + .5).astype(np.uint8)); im.save(sys.argv[1] + '/armor_n.webp', quality=88, method=6); im.resize((512, 512), Image.LANCZOS).save(sys.argv[1] + '/armor_n_s.webp', quality=82, method=6); print(len(cells), 'panels')
