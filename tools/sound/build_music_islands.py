"""The music between the fights: wide, lonely, beautiful, with a secret. Six pieces for six kinds of places, all from one small tune of eight bars.
Its secret is the raised fourth note of the scale: by day it shines, in danger it is the wrong note in the dark. Every piece has three layers
that the game brings in and takes away: ground (long chords), song (the tune), air (bells, glass, single drops).
usage: python3 tools/sound/build_music_islands.py <folder with VSCO-2-CE and VCSL> [pieces]   ->  assets/sound/islands/*.json (and /tmp/islands/*.wav to listen to)"""
import base64, json, os, subprocess, sys, numpy as np
from concurrent.futures import ProcessPoolExecutor
from scipy.ndimage import maximum_filter1d, minimum_filter1d
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from islands_kit import *; import islands_kit as K; from orchestra import peaks, coast, danger
OUT = 'assets/sound/islands'
# ---------- the six pieces
def lakes():
    P = Piece(63, 36, 62, 'lydian'); plan = [(0, 0, 4, 1)] + [(4 + i, i, 1, 1) for i in range(8)] + [(12, 0, 2, 1), (14, 3, 2, 1), (16, 1, 2, 1)] + [(18 + i, i, 1, 1.12) for i in range(8)] + [(26, 5, 2, 1), (28, 6, 2, .95), (30, 7, 6, .8)]
    for b, c, n, v in plan: P.pad(b, CHORDS[c], n, .36 * v, atk=1.1 if n == 1 else 2.2, rel=2)
    for b, c, n, v in plan:
        for k in range(n):
            if 2 <= b + k < 32: arp(P, b + k, CHORDS[c], .20 * v, shape=(0, 2, 3, 4, 5, 4, 3, 2) if (b + k) % 2 else (0, 1, 3, 4, 3, 1, 2, 3))
    P.tune('song', 4, FLUTE, .42, 0, -.12); P.tune('song', 18, SOLO, .34, 0, .15, atk=.14); P.tune('song', 18, CLAR, .22, -1, -.2); P.tune('song', 26, FLUTE, .24, 1, -.2, (0, 6)); P.tune('song', 28, OBOE, .22, 0, .2, (3, 6))
    drops(P, (0, 5), (4, 8, 3), PIANO, .22, 1); drops(P, (11, 18), (4, 1, 8, 6, 3), PIANO, .26, 1, every=2.5); drops(P, (26, 35), (8, 4, 3, 1), PIANO, .22, 1); drops(P, (2, 34), (4, 7, 8, 11), GLOCK, .05, 1, every=7); return P, (4.5, .45, 5200)
def night():
    P = Piece(54, 32, 62, 'dorian'); plan = [(0, 0, 4), (4, 3, 2), (6, 0, 2), (8, 5, 2), (10, 6, 2), (12, 0, 2), (14, 3, 2), (16, 4, 2), (18, 5, 2), (20, 6, 2), (22, 0, 4), (26, 3, 2), (28, 7, 4)]
    for b, c, n in plan: P.pad(b, CHORDS[c], n, .27, ((CTB, -2, 1, 0), (CEL, -1, 1, .3), (VLA, -1, .8, -.25)), 2.4, 3)
    for b, c, n in plan:
        for k in range(n):
            if b + k >= 2 and (b + k) % 4 != 3: arp(P, b + k, CHORDS[c], .15, KAL, (0, 2, 4, 3), -1 + 1, 1, 3, p=.4)
    P.tune('song', 6, CLAR, .36, 0, -.1, (0, 12), 1.5, atk=.16); P.tune('song', 18, TENOR, .30, 0, .2, (12, 23), 1.25, atk=.1); P.tune('song', 27, VIBE, .22, 0, 0, (0, 6), 1.5, rel=2)
    drops(P, (1, 32), (4, 8, 9, 6, 2), CHIME, .17, 1, every=5, d=7); [P.put('air', b * 4, BOWED.n(P.m(n, 1), 9, 2.5, 4, i, .7), .16, (-.5, .5)[i % 2]) for i, (b, n) in enumerate([(3, 4), (8, 1), (14, 5), (19, 2), (25, 4)])]; return P, (6, .55, 3800)
def deep():
    P = Piece(48, 26, 66, 'lydian'); plan = [(0, 0, 4), (4, 1, 4), (8, 0, 3), (11, 3, 3), (14, 4, 3), (17, 5, 3), (20, 6, 2), (22, 7, 4)]
    for b, c, n in plan: P.pad(b, CHORDS[c], n, .30, ((CTB, -2, 1.2, 0), (CEL, -2, .8, .3), (VLA, -1, .55, -.3)), 3, 4)
    for b, c, n in plan:
        for i, a in enumerate(CHORDS[c][1:4]): P.put('ground', (b + i * n / 4) * 4, BOWED.n(P.m(a), 10, 3.5, 4.5, i, .7), .19, (i - 1) * .5)
    P.tune('song', 4, CHIME, .30, 0, -.2, (0, 6), 2, rel=3, atk=0, swell=0); P.tune('song', 9, BASSREC, .30, -1, .2, (6, 12), 1.5, atk=.25, rel=1.2); P.tune('song', 14, CHIME, .30, 0, -.1, (12, 18), 1.5, rel=3, atk=0, swell=0); P.tune('song', 18, GLASS, .22, 0, .2, (18, 23), 2, atk=.9, rel=2.5)
    for i, (b, n) in enumerate(((1, 4), (3, 8), (6, 6), (8, 3), (10, 9), (13, 4), (16, 8), (19, 3), (21, 7), (23, 4))): x = back(PIANO.n(P.m(n, 1), 3.2, 0, .3, i)); P.put('air', b * 4, x, .17, (i % 3 - 1) * .7); P.put('air', b * 4 + 3.2 / P.B, PIANO.n(P.m(n, 1), 4, 0, 1.5, i), .10, (1 - i % 3) * .7)
    return P, (8, .85, 3000)
PIECES = {'lakes': lakes, 'night': night, 'peaks': peaks, 'coast': coast, 'deep': deep, 'danger': danger}
# ---------- mixing and files: slices of ten seconds that overlap a little, so that a phone never has to unpack a whole piece
SLICE, OVER, RATE = 10, .2, {'ground': '7', 'song': '6', 'air': '8', 'power': '6'}; """how the driving layer stands to the rest (dB)""" ; POWER = {'peaks': -2.5, 'coast': -3, 'danger': -1}
def mp3(x): return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-ar', '32000', '-c:a', 'libmp3lame', '-q:a', x[1], '-f', 'mp3', '-'], input=x[0].astype(np.float32).tobytes(), capture_output=True, check=True).stdout
def heard(x):
    """how loud something is where the ear listens for tunes, in pieces of a third of a second"""
    y = x.mean(1); n = 16384; f = np.fft.rfftfreq(n, 1 / SR); b = (f > 300) & (f < 5000); w = np.hanning(n); return np.array([(np.abs(np.fft.rfft(y[i:i + n] * w)) ** 2)[b].sum() for i in range(0, len(y) - n, n // 2)]) + 1e-9
def balance(L, song=3.5, air=-7, power=None):
    """the tune stands a little above the chords, the air far behind both; measured only where each of them plays"""
    g = heard(L['ground']); s = heard(L['song']); on = s > s.max() * .02; k = 10 ** ((song - np.median(10 * np.log10(s[on] / g[on]))) / 20); L['song'] *= k; s *= k * k
    for l, v in (('air', air), ('power', power)):
        if l in L: a = heard(L[l]); on = a > a.max() * (.02 if l == 'air' else .1); L[l] *= 10 ** ((v - np.median(10 * np.log10(a[on] / (g + s)[on]))) / 20)
def tame(x, top):
    """how much everything has to step back for a moment so that no drum is louder than `top`"""
    e = np.abs(x).max(1); w = int(.004 * SR); e = maximum_filter1d(e, 2 * w + 1); g = np.minimum(1, top / (e + 1e-9)); g = minimum_filter1d(g, int(.05 * SR)); return np.convolve(np.pad(g, w * 6, 'edge'), np.hanning(w * 12 + 1) / np.hanning(w * 12 + 1).sum(), 'valid')[:len(x), None]
def longest(x, sec=3): h = int(.25 * SR); p = (x[:len(x) // h * h] ** 2).mean(1).reshape(-1, h).mean(1); n = int(sec / .25); return np.sqrt(np.convolve(p, np.ones(n) / n, 'valid').max())
"""how loud the loudest three seconds are, and how much further the soft places lie below them than they were played (1 = as played)""" ; FULL = {'lakes': .092, 'night': .092, 'deep': .092, 'peaks': .145, 'coast': .145, 'danger': .145}; WIDE = {'lakes': 1.9, 'night': 1.95, 'deep': 1.95, 'peaks': 1.5, 'coast': 1.75, 'danger': 1.2}; STIR = ('peaks', 'coast', 'danger')
def breathe(x, by, low=-10, high=2):
    """soft places softer, loud places louder: slowly, over four seconds, so that one hears the music grow and never a hand at the volume"""
    h = SR // 20; y = flt(x, None, 90); p = (y[:len(y) // h * h] ** 2).mean(1).reshape(-1, h).mean(1); w = np.hanning(80); w /= w.sum(); L = 10 * np.log10(np.convolve(np.pad(p, 40, 'edge'), w, 'same')[40:40 + len(p)] + 1e-9); top = np.percentile(L, 88); g = (by - 1) * (L - top)
    g = np.where(g < 0, low * np.tanh(g / low), np.minimum(g, high)); g = np.convolve(np.pad(g, 40, 'edge'), w, 'same')[40:40 + len(p)]; return 10 ** (np.interp(np.arange(len(x)), np.arange(len(p)) * h + h / 2, g) / 20)[:, None]
def make(k):
    P, room = PIECES[k](); os.makedirs('/tmp/islands', exist_ok=True); os.makedirs(OUT, exist_ok=True); out = {}; big = k in STIR
    for l in P.L: w = {'air': 1.25, 'power': .7}.get(l, 1); P.soft(l, room[0] * (.6 if l == 'power' else 1), room[1] * w, room[2] * (1.4 if l == 'air' else 1)); P.L[l] = flt(P.L[l], None, 34)
    balance(P.L, 2 if k == 'deep' else 3 if big else 3.5, -5 if k == 'deep' else -7, POWER.get(k)); b = breathe(sum(P.L.values()), WIDE[k]); P.L = {l: y * b for l, y in P.L.items()}; full = sum(P.L.values()); n = int(P.len * SR); g = FULL[k] / longest(full[:n])
    if big: t = tame(full * g, .85); full = full * t; P.L = {l: y * t for l, y in P.L.items()}
    full *= g; peak = np.abs(full).max()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_s24le', f'/tmp/islands/{k}.wav'], input=full.astype(np.float32).tobytes(), check=True); size = 0
    for l, y in P.L.items():
        y = y * g; np.save(f'/tmp/islands/{k}_{l}.npy', y.astype(np.float32)); d = []
        for i in range(int(np.ceil(len(y) / SR / SLICE))): a = int((i * SLICE - OVER) * SR); b = int(((i + 1) * SLICE + OVER) * SR); x = y[max(0, a):b]; x = np.pad(x, ((max(0, -a), max(0, b - a - len(x) - max(0, -a))), (0, 0))); q = mp3((x, RATE[l])); size += len(q); d.append(base64.b64encode(q).decode())
        out[l] = {'d': d, 'l': round(P.len, 4), 'slice': SLICE, 'over': OVER}
    json.dump(out, open(f'{OUT}/{k}.json', 'w')); return f'{k:7s} {P.len:6.1f} s  peak {peak:.2f}  ' + '  '.join(f'{l} {20 * np.log10(np.sqrt((y[:n] ** 2).mean()) * g + 1e-9):.0f} dB' for l, y in P.L.items()) + f'  {size / 1e6:.1f} MB'
if __name__ == '__main__':
    with ProcessPoolExecutor(int(os.environ.get("JOBS", 3))) as ex:
        for r in ex.map(make, sys.argv[2:] or list(PIECES)): print(r, flush=True)
