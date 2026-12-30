"""Packs the world map (height map + land types) into one small file for the game: public/world/map.dn
layout after un-gzip: length of the list (uint32), the list, heights in 1/16 m as the difference to (left + upper - upper left) in zigzag, low bytes and high bytes, uint8 land type, uint8 lake number (0 = sea level)"""
import numpy as np, gzip, json, struct, sys
from PIL import Image
from scipy import ndimage as nd
W = '/mnt/project-files/world/'; N = 1024      # usage: python3 tools/pack_world.py mountains.png (from tools/mountains.py)
h = np.asarray(Image.open(W + 'heightmap-2048-16bit.png')).astype(np.float64) / 65535 * 2940 - 900
t = np.asarray(Image.open(W + 'terrain-types-2048.png'))
hs = nd.gaussian_filter(np.asarray(Image.open(sys.argv[1])).astype(np.float64), .45) / 65535 * 2940 - 900; ts = t[::2, ::2].copy(); ts[np.asarray(Image.open(sys.argv[1] + '.lava.png')) > 110] = 11
lab, n = nd.label(t == 3); lakes = []; lake = np.zeros((N, N), np.uint8)
for k in range(1, n + 1):
    m = lab == k; a = int(m.sum()); 
    if a < 60: continue
    ring = nd.binary_dilation(m, iterations=2) & ~m; lo = np.percentile(h[m], 99); lv = min([270, 370, 480], key=lambda v: abs(v - lo)); c = nd.center_of_mass(m)
    lakes.append(dict(level=lv, area_m2=round(a * 5.859 ** 2), x=round((c[1] + .5) * 5.859), z=round((c[0] + .5) * 5.859), depth=round(lv - h[m].min(), 1), rim=round(float(h[ring].min()), 1)))
    lake[nd.binary_dilation(m, iterations=9)[::2, ::2]] = len(lakes)
print(json.dumps(lakes))
q = np.clip(np.round(hs * 16), -32768, 32767).astype(np.int32); p = np.zeros_like(q); p[0, 1:] = q[0, :-1]; p[1:, 0] = q[:-1, 0]; p[1:, 1:] = q[1:, :-1] + q[:-1, 1:] - q[:-1, :-1]
r = ((q - p) + 32768) % 65536 - 32768; z = np.where(r >= 0, 2 * r, -2 * r - 1).astype(np.uint16); head = json.dumps(dict(n=N, size=12000, lakes=lakes), separators=(',', ':')).encode()
raw = struct.pack('<I', len(head)) + head + (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes() + ts.tobytes() + lake.tobytes()
z = gzip.compress(raw, 9, mtime=0); open('public/world/map.dn', 'wb').write(z); print(len(raw), len(z))
