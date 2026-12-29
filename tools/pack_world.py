"""Packs the world map (height map + land types) into one small file for the game: public/world/map.json
layout after un-gzip: int16 heights (1/16 m, difference to the left neighbour), uint8 land type, uint8 lake number (0 = sea level)"""
import numpy as np, gzip, base64, json, sys
from PIL import Image
from scipy import ndimage as nd
W = '/mnt/project-files/world/'; N = 1024
h = np.asarray(Image.open(W + 'heightmap-2048-16bit.png')).astype(np.float64) / 65535 * 2940 - 900
t = np.asarray(Image.open(W + 'terrain-types-2048.png'))
hs = nd.gaussian_filter(h, .8).reshape(N, 2, N, 2).mean((1, 3)); ts = t[::2, ::2]
lab, n = nd.label(t == 3); lakes = []; lake = np.zeros((N, N), np.uint8)
for k in range(1, n + 1):
    m = lab == k; a = int(m.sum()); 
    if a < 60: continue
    ring = nd.binary_dilation(m, iterations=2) & ~m; lo = np.percentile(h[m], 99); lv = min([270, 370, 480], key=lambda v: abs(v - lo)); c = nd.center_of_mass(m)
    lakes.append(dict(level=lv, area_m2=round(a * 5.859 ** 2), x=round((c[1] + .5) * 5.859), z=round((c[0] + .5) * 5.859), depth=round(lv - h[m].min(), 1), rim=round(float(h[ring].min()), 1)))
    lake[nd.binary_dilation(m, iterations=9)[::2, ::2]] = len(lakes)
print(json.dumps(lakes))
q = np.clip(np.round(hs * 16), -32768, 32767).astype(np.int32); d = np.diff(q, axis=1, prepend=0).astype(np.int16)
b = d.view(np.uint8).reshape(-1, 2); raw = b[:, 0].tobytes() + b[:, 1].tobytes() + ts.tobytes() + lake.tobytes()
z = gzip.compress(raw, 9); open('public/world/map.json', 'w').write(json.dumps(dict(n=N, size=12000, lakes=lakes, b=base64.b64encode(z).decode()))); print(len(raw), len(z))
