"""The music between the fights: wide, lonely, beautiful, with a secret. Six pieces for six kinds of places, all from one small tune of eight bars.
Its secret is the raised fourth note of the scale: by day it shines, in danger it is the wrong note in the dark. Every piece has three layers
that the game brings in and takes away: ground (long chords), song (the tune), air (bells, glass, single drops).
usage: python3 tools/sound/build_music_islands.py <folder with VSCO-2-CE and VCSL> [pieces]   ->  assets/sound/islands/*.json (and /tmp/islands/*.wav to listen to)"""
import base64, json, os, subprocess, sys, numpy as np
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from scipy.signal import butter, fftconvolve, sosfilt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from inst import Kit, SR
SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/snd'; VS, VC = Kit(SRC + '/VSCO-2-CE'), Kit(SRC + '/VCSL'); OUT = 'assets/sound/islands'
# ---------- instruments: every recording is brought to the same loudness and exactly into tune
def flt(x, lp=None, hp=None, o=2):
    if lp: x = sosfilt(butter(o, lp, 'low', fs=SR, output='sos'), x, axis=0)
    if hp: x = sosfilt(butter(o, hp, 'high', fs=SR, output='sos'), x, axis=0)
    return x
class Ins:
    def __init__(s, kit, folder, layer='.', octave=12, top=127): s.kit, s.folder, s.layer, s.oct, s.top = kit, folder, layer, octave, top
    @lru_cache(None)
    def one(s, k, i):
        x = s.kit.wav(s.kit.notes(s.folder, s.layer, 0)[k][i]); y = x[int(.12 * SR):int(1.1 * SR)].mean(1); X = np.abs(np.fft.rfft(y * np.hanning(len(y)), 1 << 18)); f = np.fft.rfftfreq(1 << 18, 1 / SR); w = 440 * 2 ** ((k + s.oct - 69) / 12)
        off = []
        for h in (1, 2, 3):
            m = (f > w * h * .965) & (f < w * h * 1.035); j = np.argmax(X * m); off.append((X[j], 12 * np.log2(f[j] / (w * h))))
        c = max(off)[1]; return x / (np.sqrt((x[:int(1.5 * SR)] ** 2).mean()) * 8 + 1e-9), c if abs(c) < .5 else 0
    def n(s, midi, dur, atk=0, rel=.4, rr=0, swell=0):
        """one note; `swell` 0..1 = how much it grows and fades instead of standing still"""
        while midi > s.top: midi -= 12
        D = s.kit.notes(s.folder, s.layer, 0); m = midi - s.oct; k = min(D, key=lambda q: abs(q - m) + (.1 if q > m else 0)); x, c = s.one(k, rr % len(D[k])); r = 2 ** ((m - k - c) / 12); N = min(int((dur + rel) * SR), int((len(x) - 2) / r)); t = np.arange(N) * r; y = np.stack([np.interp(t, np.arange(len(x)), x[:, a]) for a in (0, 1)], 1); e = np.ones(N)
        if atk: a = min(N, int(atk * SR)); e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2
        b = min(N, int(rel * SR)); e[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
        if swell: e *= 1 - swell + swell * np.sin(np.linspace(0, np.pi, N)) ** .8
        return y * e[:, None]
I = 'Idiophones/Struck Idiophones/'; Z = 'Chordophones/Zithers/'; R = 'Aerophones/Edge-blown Aerophones/'
VLN, VLA, CEL, CTB = Ins(VS, 'Strings/Violin Section/susVib', 'v1'), Ins(VS, 'Strings/Viola Section/susvib', 'v1'), Ins(VS, 'Strings/Cello Section/susvib', 'v1'), Ins(VS, 'Strings/Solo Contrabass/SusVib', 'v1'); SOLO = Ins(VS, 'Strings/Solo Violin/Arco Vib', '_p', 0); TREM = Ins(VS, 'Strings/Violin Section/Trem', 'v1')
HARP, FLUTE, OBOE, CLAR, HORN = Ins(VS, 'Strings/Harp', '_m[pf]', 0), Ins(VS, 'Woodwinds/Flute/susvib', 'v1'), Ins(VS, 'Woodwinds/Oboe/Vib', 'v1'), Ins(VS, 'Woodwinds/Clarinet/susLong', 'v1'), Ins(VS, 'Brass/F Horn/sus', 'v[12]')
PIANO, CHIME, VIBE, BOWED, GLASS, KAL, PSAL, TENOR, BASSREC = Ins(VC, Z + 'Grand Piano, Steinway B/Sus', 'vl2', 0), Ins(VC, I + 'Hand Chimes'), Ins(VC, I + 'Vibraphone/Soft Mallets', 'v1'), Ins(VC, I + 'Vibraphone/Bowed'), Ins(VC, 'Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow', top=80), Ins(VC, 'Idiophones/Plucked Idiophones/Kalimba, Kenya', top=82), Ins(VC, Z + 'Psaltery, Bowed and Plucked/LongBow'), Ins(VC, R + 'Baroque Tenor Recorder/SusVib'), Ins(VC, R + 'Baroque Bass Recorder/SusVib')
GLOCK, MARIM, PIZZ = Ins(VS, 'Percussion/Glock'), Ins(VS, 'Percussion/Marimba'), Ins(VS, 'Strings/Cello Section/pizzT')
# ---------- the tune: steps of the scale (0 = home, 7 = an octave higher) and beats
TUNE = [(-3, 1), (0, 1), (1, 2), (4, 1.5), (3, .5), (1, 2), (-3, 1), (0, 1), (1, 2), (2, 1), (1, 1), (-2, 2), (-2, 1), (1, 1), (2, 2), (6, 1.5), (5, .5), (4, 2), (3, 1), (2, 1), (1, 1), (-1, 1), (0, 4)]
CHORDS = [(0, 2, 4, 6), (0, 1, 3, 5), (0, 2, 4, 6), (-2, 0, 2, 4), (-1, 1, 3, 5), (-5, -1, 2, 4), (-6, -2, 0, 3), (0, 1, 4, 7)]
SCALE = {'lydian': (0, 2, 4, 6, 7, 9, 11), 'ionian': (0, 2, 4, 5, 7, 9, 11), 'mixolydian': (0, 2, 4, 5, 7, 9, 10), 'dorian': (0, 2, 3, 5, 7, 9, 10), 'aeolian': (0, 2, 3, 5, 7, 8, 10), 'dark': (0, 1, 3, 6, 7, 8, 10)}
class Piece:
    def __init__(s, bpm, bars, home, scale, beats=4):
        s.B = 60 / bpm; s.beats, s.bars, s.home, s.sc = beats, bars, home, SCALE[scale]; s.len = bars * beats * s.B; s.L = {k: np.zeros((int((s.len + 14) * SR), 2)) for k in ('ground', 'song', 'air')}; s.r = np.random.default_rng(int(bpm * 7 + home))
    def m(s, step, up=0): return s.home + s.sc[step % 7] + 12 * (step // 7 + up)
    def put(s, layer, beat, x, g=1, p=0, loose=.012):
        """a sound at a beat; `p` = from the left (-1) to the right (1)"""
        y = s.L[layer]; i = max(0, int((beat * s.B + s.r.uniform(0, loose)) * SR)); x = x[:len(y) - i]; y[i:i + len(x)] += x * g * np.array([min(1, 1 - p), min(1, 1 + p)])
    def tune(s, layer, bar, ins, g, up=0, p=0, notes=None, slow=1, legato=1.02, atk=.09, rel=.5, swell=.35, turn=0):
        """the tune, or a part of it (`notes` = from, to), `slow` times as long, upside down with `turn`"""
        t = bar * s.beats
        for i, (n, l) in enumerate(TUNE if notes is None else TUNE[notes[0]:notes[1]]):
            d = l * slow * s.B; s.put(layer, t, ins.n(s.m(-n if turn else n, up), d * legato, min(atk, d * .4), rel, i, swell), g * (1 + .16 * min(3, l * slow) / 3) * s.r.uniform(.93, 1), p, .02); t += l * slow
        return t / s.beats
    def pad(s, bar, chord, bars, g, voices=((CTB, -2, 1.1, 0), (CEL, -1, 1, .3), (VLA, 0, .8, -.25), (VLN, 0, .55, .1)), atk=1.6, rel=2.6):
        """a chord of strings: the lowest note doubled below, each group takes the next notes"""
        c = [s.m(n) for n in chord]; root = s.home + s.sc[chord[0] % 7] + 12 * (chord[0] // 7)
        for j, (ins, up, v, p) in enumerate(voices):
            for a in ([root] if ins is CTB else [c[0], c[2]] if ins is CEL else c[1:3] if ins is VLA else c[2:]):
                q = a + 12 * up
                while ins is CTB and q < 28: q += 12
                T = bars * s.beats * s.B; k = max(1, int(np.ceil(T / 7.5)))
                for z in range(k): s.put('ground', bar * s.beats + z * bars * s.beats / k, ins.n(q, T / k + .3, atk, rel, z + j, .3), g * v * s.r.uniform(.9, 1), p + (.18 if a == c[-1] else 0), .05)
    def soft(s, layer, dur, wet, lp, hp=170, seed=5, pre=.03):
        """a very large room"""
        x = s.L[layer]; r = np.random.default_rng(seed); n = int(dur * SR); t = np.arange(n) / SR; ir = r.standard_normal((n, 2)) * np.exp(-6.2 * t / dur)[:, None] * np.minimum(1, t / .06)[:, None]; ir = flt(ir, lp, hp); ir /= np.sqrt((ir ** 2).sum(0)).mean(); d = int(pre * SR); w = np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in (0, 1)], 1); y = x.copy(); y[d:] += w[:len(x) - d] * wet; s.L[layer] = y
def back(x): return x[::-1]
def arp(P, bar, chord, g, ins=HARP, shape=(0, 1, 2, 3, 4, 3, 2, 1), up=0, step=.5, d=2.6, layer='ground', p=.3):
    c = [P.m(n, up) for n in chord]; c += [c[0] + 12, c[1] + 12, c[2] + 12]
    for i, k in enumerate(shape): P.put(layer, bar * P.beats + i * step, ins.n(c[k], d, 0, .9, i), g * (1 if i == 0 else .72) * P.r.uniform(.85, 1), p - i % 5 * p * .4)
def drops(P, bars, steps, ins, g, up=1, layer='air', every=3, d=5, wide=.7):
    """single notes far apart, never on the same beat"""
    for i, b in enumerate(np.arange(bars[0] * P.beats, bars[1] * P.beats, every)): P.put(layer, b + P.r.choice([0, .5, 1, 1.5]), ins.n(P.m(steps[i % len(steps)], up), d, 0, 1.2, i), g * P.r.uniform(.55, 1), P.r.uniform(-wide, wide))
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
def peaks():
    P = Piece(50, 28, 64, 'aeolian'); plan = [(0, 0, 4), (4, 0, 2), (6, 3, 2), (8, 5, 2), (10, 6, 2), (12, 7, 4), (16, 3, 2), (18, 4, 2), (20, 5, 2), (22, 6, 2), (24, 7, 4)]
    for b, c, n in plan: q = CHORDS[c]; P.pad(b, (q[0], q[0] + 4, q[2], q[3]) if b < 16 else q, n, .33, ((CTB, -2, 1.2, 0), (CEL, -1, 1.1, .3), (VLN, 1, .3, -.3)), 2.8, 3.4)
    for b, n in ((1, 4), (5, 8), (11, 7), (17, 8), (23, 4)): P.put('ground', b * 4, TREM.n(P.m(n, 1), 7, 3, 3, b, .8), .10, .4)
    P.tune('song', 4, HORN, .46, -1, -.15, (0, 6), 1, atk=.12, rel=1); P.tune('song', 6.5, HORN, .13, -1, .6, (0, 6), 1, atk=.2, rel=1); P.tune('song', 10, HORN, .42, -1, -.15, (6, 12), 1, atk=.12, rel=1); P.tune('song', 12.5, HORN, .11, -1, .6, (6, 12), 1, atk=.2, rel=1); P.tune('song', 16, HORN, .50, -1, -.1, (12, 23), 1, atk=.1, rel=1); P.tune('song', 16, VLN, .30, 0, .2, (12, 23), 1, atk=.2)
    [P.put('air', b * 4, GLASS.n(P.m(n, 1), 8, 2.5, 4, i, .6), .13, (-.6, .6, 0)[i % 3]) for i, (b, n) in enumerate([(2, 4), (5, 7), (9, 8), (13, 4), (14, 11), (19, 6), (24, 7), (25, 4)])]; drops(P, (12, 17), (11, 8, 7), GLOCK, .05, 1, every=3); drops(P, (24, 28), (4, 8, 7), CHIME, .12, 1, every=4); return P, (7.5, .7, 4600)
def coast():
    P = Piece(74, 60, 67, 'mixolydian', 3); T = [(-3, 1), (0, 1), (1, 4), (4, 2), (3, 1), (1, 3), (-3, 1), (0, 1), (1, 4), (2, 2), (1, 1), (-2, 3), (-2, 1), (1, 1), (2, 4), (6, 2), (5, 1), (4, 3), (3, 1), (2, 1), (1, 1), (-1, 3), (0, 6)]; global TUNE; old, TUNE = TUNE, T
    seq = [0, 0, 6, 0] + [0, 1, 0, 3, 4, 5, 6, 7] + [3, 0] + [0, 1, 0, 3, 4, 5, 6, 7] + [5, 6, 0, 7]; plan = [(i * 2.31, c) for i, c in enumerate(seq)]; plan = [(min(58, round(b)), c) for b, c in plan]
    for i, (b, c) in enumerate(plan): n = (plan[i + 1][0] if i + 1 < len(plan) else 60) - b; P.pad(b, CHORDS[c], n, .34, atk=1.8, rel=2.4)
    for i, (b, c) in enumerate(plan):
        n = (plan[i + 1][0] if i + 1 < len(plan) else 58) - b
        for k in range(n): arp(P, b + k, CHORDS[c], .21 * (1 - .25 * (k % 2)), shape=(0, 1, 2, 3, 4, 5) if (b + k) % 2 == 0 else (6, 5, 4, 3, 2, 1), step=.5, d=2.2, p=.5)
    P.tune('song', 9, OBOE, .32, 0, .12, atk=.08); P.tune('song', 32, SOLO, .33, 0, -.12, atk=.12); P.tune('song', 32, FLUTE, .16, 1, .25); TUNE = old
    [P.put('air', b * 3, HARP.n(P.m(n, 1), 4, 0, 1.5, b), .13, (b % 5 - 2) * .3) for b, n in ((4, 11), (6, 9), (25, 8), (27, 11), (29, 9), (54, 8), (56, 11), (58, 14))]
    [P.put('air', b * 3, GLASS.n(P.m(n, 1), 8, 3, 4, b, .7), .10, .5 - b % 2) for b, n in ((2, 4), (18, 5), (26, 2), (44, 4), (55, 7))]; return P, (4.2, .42, 5600)
def deep():
    P = Piece(48, 26, 66, 'lydian'); plan = [(0, 0, 4), (4, 1, 4), (8, 0, 3), (11, 3, 3), (14, 4, 3), (17, 5, 3), (20, 6, 2), (22, 7, 4)]
    for b, c, n in plan: P.pad(b, CHORDS[c], n, .30, ((CTB, -2, 1.2, 0), (CEL, -2, .8, .3), (VLA, -1, .55, -.3)), 3, 4)
    for b, c, n in plan:
        for i, a in enumerate(CHORDS[c][1:4]): P.put('ground', (b + i * n / 4) * 4, BOWED.n(P.m(a), 10, 3.5, 4.5, i, .7), .19, (i - 1) * .5)
    P.tune('song', 4, CHIME, .30, 0, -.2, (0, 6), 2, rel=3, atk=0, swell=0); P.tune('song', 9, BASSREC, .30, -1, .2, (6, 12), 1.5, atk=.25, rel=1.2); P.tune('song', 14, CHIME, .30, 0, -.1, (12, 18), 1.5, rel=3, atk=0, swell=0); P.tune('song', 18, GLASS, .22, 0, .2, (18, 23), 2, atk=.9, rel=2.5)
    for i, (b, n) in enumerate(((1, 4), (3, 8), (6, 6), (8, 3), (10, 9), (13, 4), (16, 8), (19, 3), (21, 7), (23, 4))): x = back(PIANO.n(P.m(n, 1), 3.2, 0, .3, i)); P.put('air', b * 4, x, .17, (i % 3 - 1) * .7); P.put('air', b * 4 + 3.2 / P.B, PIANO.n(P.m(n, 1), 4, 0, 1.5, i), .10, (1 - i % 3) * .7)
    return P, (8, .85, 3000)
def danger():
    P = Piece(58, 32, 60, 'dark'); plan = [(0, (0, 4), 8), (8, (0, 3), 4), (12, (0, 4), 4), (16, (1, 4), 4), (20, (0, 3), 4), (24, (0, 4), 8)]
    for b, c, n in plan:
        for z in range(0, n, 2):
            for a, ins, up, v, p in ((c[0], CTB, -2, 1, 0), (c[0], CEL, -2, .7, .25), (c[1], CEL, -1, .4, -.25)): P.put('ground', (b + z) * 4, ins.n(P.m(a, up), 2 * 4 * P.B + .5, 2, 3, z + b, .45), .32 * v, p)
    for b in range(2, 31): P.put('ground', b * 4, PIZZ.n(P.m(0, -2), 1.2, 0, .5, b), .16 * (.5 + .5 * (b % 2 == 0)), 0); P.put('ground', b * 4 + 1.5, PIZZ.n(P.m(0, -2), 1.0, 0, .5, b + 1), .08, 0)
    P.tune('song', 5, CLAR, .30, -1, -.2, (0, 6), 1.5, atk=.2, rel=1); P.tune('song', 12, BASSREC, .28, -1, .25, (6, 12), 1.5, atk=.2, rel=1); P.tune('song', 18, CEL, .30, -1, 0, (12, 18), 1.5, atk=.25, rel=1); P.tune('song', 25, CLAR, .24, -1, -.2, (0, 3), 2, atk=.2, rel=1.5)
    [P.put('air', b * 4, PSAL.n(P.m(n, 1), 6, 2.2, 3, i, .8), .11, (-.7, .7, 0)[i % 3]) for i, (b, n) in enumerate(((3, 3), (7, 1), (10, 3), (15, 4), (17, 1), (22, 3), (27, 1), (29, 0)))]; [P.put('air', b * 4 + 2, back(PIANO.n(P.m(n, 0), 2.4, 0, .2, b)), .13, (b % 3 - 1) * .5) for b, n in ((4, 1), (9, 3), (14, 1), (19, 4), (24, 3), (30, 1))]; return P, (5.5, .5, 3600)
PIECES = {'lakes': lakes, 'night': night, 'peaks': peaks, 'coast': coast, 'deep': deep, 'danger': danger}
# ---------- mixing and files: slices of ten seconds that overlap a little, so that a phone never has to unpack a whole piece
SLICE, OVER, RATE = 10, .2, {'ground': '48k', 'song': '56k', 'air': '40k'}; LOUD = .050
def mp3(x): return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-ar', '32000', '-c:a', 'libmp3lame', '-q:a', x[1], '-f', 'mp3', '-'], input=x[0].astype(np.float32).tobytes(), capture_output=True, check=True).stdout
def heard(x):
    """how loud something is where the ear listens for tunes, in pieces of a third of a second"""
    y = x.mean(1); n = 16384; f = np.fft.rfftfreq(n, 1 / SR); b = (f > 300) & (f < 5000); w = np.hanning(n); return np.array([(np.abs(np.fft.rfft(y[i:i + n] * w)) ** 2)[b].sum() for i in range(0, len(y) - n, n // 2)]) + 1e-9
def balance(L, song=3.5, air=-7):
    """the tune stands a little above the chords, the air far behind both; measured only where each of them plays"""
    g = heard(L['ground']); s = heard(L['song']); on = s > s.max() * .02; k = 10 ** ((song - np.median(10 * np.log10(s[on] / g[on]))) / 20); L['song'] *= k; s *= k * k
    a = heard(L['air']); on = a > a.max() * .02; L['air'] *= 10 ** ((air - np.median(10 * np.log10(a[on] / (g + s)[on]))) / 20)
def make(k):
    P, room = PIECES[k](); os.makedirs('/tmp/islands', exist_ok=True); os.makedirs(OUT, exist_ok=True); out = {}
    for l in P.L: P.soft(l, room[0], room[1] * (1.25 if l == 'air' else 1), room[2] * (1.4 if l == 'air' else 1)); P.L[l] = flt(P.L[l], None, 34)
    balance(P.L, 2 if k in ('deep', 'danger') else 3.5, -5 if k == 'deep' else -7); full = sum(P.L.values()); n = int(P.len * SR); g = LOUD * (.8 if k == 'danger' else 1) / np.sqrt((full[:n] ** 2).mean()); full *= g; peak = np.abs(full).max()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_s24le', f'/tmp/islands/{k}.wav'], input=full.astype(np.float32).tobytes(), check=True); size = 0
    for l, y in P.L.items():
        y = y * g; np.save(f'/tmp/islands/{k}_{l}.npy', y.astype(np.float32)); d = []
        for i in range(int(np.ceil(len(y) / SR / SLICE))): a = int((i * SLICE - OVER) * SR); b = int(((i + 1) * SLICE + OVER) * SR); x = y[max(0, a):b]; x = np.pad(x, ((max(0, -a), max(0, b - a - len(x) - max(0, -a))), (0, 0))); q = mp3((x, RATE[l])); size += len(q); d.append(base64.b64encode(q).decode())
        out[l] = {'d': d, 'l': round(P.len, 4), 'slice': SLICE, 'over': OVER}
    json.dump(out, open(f'{OUT}/{k}.json', 'w')); return f'{k:7s} {P.len:6.1f} s  peak {peak:.2f}  ' + '  '.join(f'{l} {20 * np.log10(np.sqrt((y[:n] ** 2).mean()) * g + 1e-9):.0f} dB' for l, y in P.L.items()) + f'  {size / 1e6:.1f} MB'
if __name__ == '__main__':
    with ProcessPoolExecutor(3) as ex:
        for r in ex.map(make, sys.argv[2:] or list(PIECES)): print(r, flush=True)
