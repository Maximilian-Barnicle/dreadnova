"""Simulates hot gas on a 3D grid and writes 8x8 flipbooks: red = heat, green = light on the smoke, blue = how much it covers.
usage: python3 tools/fx/burst.py fire|puff|ring out.png [grid]"""
import sys, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
from scipy.fft import rfftn, irfftn
from PIL import Image
kind, out = sys.argv[1], sys.argv[2]; N = int(sys.argv[3]) if len(sys.argv) > 3 else 128; F = 64; SUB = 2; W = 2; rng = np.random.default_rng({'fire': 4, 'puff': 9, 'ring': 5}[kind])
g = np.stack(np.meshgrid(*[np.arange(N, dtype=np.float32)] * 3, indexing='ij'))   # x right, y up, z to the viewer
kx = np.fft.fftfreq(N)[:, None, None]; ky = np.fft.fftfreq(N)[None, :, None]; kz = np.fft.rfftfreq(N)[None, None, :]; K = [2j * np.pi * k for k in (kx, ky, kz)]; K2 = sum(np.abs(k) ** 2 for k in K); K2[0, 0, 0] = 1
def noise(*scales):
    n = np.zeros((N,) * 3, np.float32)
    for s, a in scales: x = gaussian_filter(rng.standard_normal((N,) * 3).astype(np.float32), s, mode='wrap'); n += a * x / x.std()
    return n
def adv(f, u, dt): return map_coordinates(f, g - dt * u, order=1, mode='nearest', prefilter=False)
def mac(f, u, dt):
    """MacCormack: keeps the fine curls sharp"""
    a = adv(f, u, dt); b = adv(a, u, -dt); c = a + .5 * (f - b); lo = np.minimum(a, f.min()); return np.clip(c, a - .35 * np.abs(a) - .02, a + .35 * np.abs(a) + .02).clip(lo)
def project(u, div=0):
    U = [rfftn(x, workers=2) for x in u]; D = sum(k * x for k, x in zip(K, U)) - rfftn(div * np.ones((N,) * 3, np.float32) if np.isscalar(div) else div, workers=2); P = -D / K2; return np.stack([irfftn(x + 0 - (-k) * (-P) * -1 if False else x - k * P, s=(N,) * 3, workers=2).astype(np.float32) for k, x in zip(K, U)])
c = N / 2; X, Y, Z = (g[0] - c) / N, (g[1] - N * (.30 if kind != 'ring' else .16)) / N, (g[2] - c) / N; R = np.sqrt(X * X + Y * Y + Z * Z); nz = noise((N / 26, 1), (N / 50, .6), (N / 100, .35))
if kind == 'fire': r0 = .085; T = np.clip((r0 + .024 * nz - R) / .02, 0, 1) * 1.0; S = T * .25
elif kind == 'puff': r0 = .10; T = np.clip((r0 + .03 * nz - R) / .03, 0, 1); S = T.copy(); T = T * .25
else: r0 = .16; Q = np.sqrt((np.hypot(X, Z) - r0) ** 2 + Y * Y); T = np.clip((.045 + .02 * nz - Q) / .025, 0, 1); S = T.copy(); T = T * .12
S0 = S.sum(); u = np.stack([noise((N / 20, 1), (N / 45, .7)) for _ in range(3)]) * (.55 if kind == 'fire' else .4) * (np.clip(1 - R * 3.2, 0, 1) ** .5); u = project(u); u *= N / 128; frames = []
if kind == 'ring': h = np.hypot(X, Z) + 1e-4; pw = np.exp(-(Y / .07) ** 2) * np.exp(-((h - .16) / .12) ** 2); u[0] += X / h * pw * 3.2 * N / 128; u[2] += Z / h * pw * 3.2 * N / 128
edge = np.minimum.reduce([X + .5, .5 - X, Z + .5, .5 - Z, g[1] / N + (.5 if kind != 'ring' else 0), 1 - g[1] / N]); damp = np.clip(edge / .05, 0, 1)
for f in range(F):
    for s in range(SUB):
        t = (f + s / SUB) / F; push = {'fire': 9.0 * np.exp(-t * 34) + .35 * np.exp(-t * 7), 'puff': 3.4 * np.exp(-t * 26) + .1 * np.exp(-t * 5), 'ring': 1.2 * np.exp(-t * 20)}[kind]; dt = 1.0
        div = np.where((T + S) > .02, np.minimum(1, (T + S) * 1.3), 0) * push * .055
        w = np.stack([np.gradient(u[2], axis=1) - np.gradient(u[1], axis=2), np.gradient(u[0], axis=2) - np.gradient(u[2], axis=0), np.gradient(u[1], axis=0) - np.gradient(u[0], axis=1)]); m = np.sqrt((w ** 2).sum(0)); G = np.stack(np.gradient(m)); G /= np.sqrt((G ** 2).sum(0)) + 1e-5; vc = {'fire': .34, 'puff': .26, 'ring': .26}[kind]
        u += vc * np.stack([G[1] * w[2] - G[2] * w[1], G[2] * w[0] - G[0] * w[2], G[0] * w[1] - G[1] * w[0]]) * dt; u[1] += (T * {'fire': .062, 'puff': .02, 'ring': .012}[kind] - S * .003) * N / 128
        if kind == 'ring': u[1] = np.where(g[1] < N * .13, np.maximum(u[1], 0), u[1])
        u = project(u * damp * .992, div); u0 = u; u = np.stack([adv(u[i], u0, dt) for i in range(3)]); T2 = mac(T, u0, dt); S2 = mac(S, u0, dt)
        if kind == 'fire': cool = .012 + .05 * (1 - np.clip(T2, 0, 1)) ** 2; lost = np.minimum(T2, cool); T = (T2 - lost).clip(0); S = (S2 + lost * .95).clip(0, 3) * .993
        else: T = T2 * .97; S = S2.clip(0, 3) * .994
    # orthographic picture: light from the upper right, seen along z
    k = 13.0 / N * (128 / N) * (N / 128) ** 1 * 1.0 * {'fire': 1.1, 'puff': 1.0, 'ring': 1.0}[kind]; dens = S * k * 1.5 + T * k * .6
    sh = np.exp(-np.cumsum(dens[:, ::-1], 1)[:, ::-1] * .55) * .75 + .25 * np.exp(-np.cumsum(dens[::-1], 0)[::-1] * .55); tr = np.exp(-(np.cumsum(dens[:, :, ::-1], 2)[:, :, ::-1])); a = dens * tr
    cov = 1 - np.exp(-dens.sum(2)); lit = (a * sh).sum(2) / (a.sum(2) + 1e-4); heat = (np.clip(T, 0, 1.2) ** 1.5 * np.exp(-(np.cumsum(S[:, :, ::-1], 2)[:, :, ::-1]) * k * 1.1) * k * 2.1).sum(2); heat = 1 - np.exp(-heat)
    vg = np.clip(np.minimum.reduce([X[:, :, 0] + .5, .5 - X[:, :, 0], g[1][:, :, 0] / N, 1 - g[1][:, :, 0] / N]) / .06, 0, 1); vg = vg * vg * (3 - 2 * vg); fr = np.stack([heat * vg, lit, cov * vg], -1); frames.append(np.rot90(fr)); 
    if f % 8 == 0: print(kind, f, 'cov %.2f heat %.2f maxu %.1f' % (cov.max(), heat.max(), np.abs(u).max()), flush=True)
C = 256; img = np.zeros((8 * C, 8 * C, 3), np.float32)
for i, fr in enumerate(frames): img[i // 8 * C:(i // 8 + 1) * C, i % 8 * C:(i % 8 + 1) * C] = np.stack([zoom(fr[..., q], C / N, order=2) for q in range(3)], -1)[:C, :C]
Image.fromarray((img.clip(0, 1) * 255).astype(np.uint8)).save(out); print('saved', out)
