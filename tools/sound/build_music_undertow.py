"""The battle music of Undertow. Nothing in it only runs forwards: strings, harp and drums also play backwards, and her melody is the same from both ends.
A choir without words is sung by a small voice model (a vocal cord wave through five vowel filters), everything else are recorded instruments.
usage: BPM=138 python3 tools/sound/build_music_undertow.py <folder with VSCO-2-CE, VCSL and the effect packs> [sections]   ->  public/sound/undertow/*.json"""
import os, sys; os.environ['BPM'] = '138'
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import build_music as m; from build_music import *
m.OUT = 'public/sound/undertow'
VOW = {'ah': [(730, 90, 1), (1090, 110, .5), (2440, 170, .28), (3400, 250, .2), (4500, 300, .1)], 'oo': [(330, 70, 1), (870, 90, .32), (2240, 170, .08), (3200, 250, .04), (4300, 300, .02)], 'oh': [(500, 80, 1), (900, 100, .5), (2400, 170, .15), (3300, 250, .1), (4400, 300, .05)]}
@lru_cache(None)
def sing(midi, dur, vow='ah', n=5, seed=1):
    """a small choir on one note"""
    N = int((dur + .5) * SR); t = np.arange(N) / SR; out = np.zeros((N, 2)); r = np.random.default_rng(seed * 100 + midi)
    for v in range(n):
        f0 = 440 * 2 ** ((midi - 69 + r.uniform(-.13, .13)) / 12); on = r.uniform(0, .05); wob = np.interp(t, np.arange(0, dur + 1.5, .25), r.normal(0, .0022, int((dur + 1.5) / .25) + 1)[:len(np.arange(0, dur + 1.5, .25))]); vib = .0065 * np.minimum(1, np.maximum(0, t - .25) * 2.2) * np.sin(2 * np.pi * r.uniform(4.9, 5.7) * t + r.uniform(0, 6)); scoop = -.022 * np.exp(-t * 11); ph = np.cumsum(f0 * (1 + vib + wob + scoop)) / SR + r.uniform()
        p = ph % 1; g = np.where(p < .6, 3 * (p / .6) ** 2 - 2 * (p / .6) ** 3, 0) + np.where(p >= .6, np.maximum(0, 1 - ((p - .6) / .16) ** 2), 0); x = np.diff(g, prepend=g[0]) * SR / f0 / 8 + r.standard_normal(N) * .035 * (.4 + g); y = np.zeros(N); sh = r.uniform(.97, 1.05) * (1.12 if midi > 60 else .94)
        for f, b, a in VOW[vow]: R = np.exp(-np.pi * b / SR); w = 2 * np.pi * min(f * sh, 9000) / SR; y += a * lfilter([(1 - R * R) * .5], [1, -2 * R * np.cos(w), R * R], x)
        e = np.minimum(1, np.maximum(0, t - on) / .11) ** 1.5 * np.clip((dur + .32 - t) / .38, 0, 1); out += pan((y * e)[:, None].repeat(2, 1), r.uniform(-.7, .7))
    return out / (np.sqrt((out ** 2).mean()) * 6 + 1e-9)
def choir(T, t, notes, d, g, vow='ah'):
    for i, n in enumerate(notes): T.add(t, sing(n, round(d, 3), vow, 5, i + 1), g)
def back(T, end, x, g=1, p=0): """a sound played backwards so that it arrives exactly on the beat"""; y = x[::-1]; T.add(end - len(y) / SR, y, g, p)
def harp(n, d=1.2, rr=0): return VS.note('Strings/Harp', '_m?f', 0, n, d, rr, rel=.4)
def piano(n, d=1.5):
    k = min(44, max(0, round((n - 21) / 2 / 2) * 2)); x = VS.wav(f'{VS.root}/Keys/Upright Piano/Player_dyn2_rr1_{k:03d}.wav'); r = 2 ** ((n - 21 - 2 * k) / 12); N = min(int((d + .4) * SR), int((len(x) - 2) / r)); t = np.arange(N) * r; y = np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1); f = min(N, int(.4 * SR)); y[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5; return y
E1, C1, A0, B0, G1, Fs, D1 = 40, 36, 33, 35, 43, 42, 38
P1 = [E1, E1, C1, C1, A0, A0, B0, B0]; P2 = [E1, C1, G1, B0, B0, G1, C1, E1]; P3 = [A0, C1, E1, G1, G1, E1, C1, A0]
HALF = [(0, 71, 12), (12, 72, 4), (16, 76, 8), (24, 74, 4), (28, 71, 4), (32, 72, 12), (44, 69, 4), (48, 66, 8), (56, 67, 8)]
THEME = HALF + [(128 - s - l, n, l) for s, n, l in reversed(HALF)]
HOOK = [(0, 64, 3), (3, 67, 3), (6, 71, 6), (12, 72, 2), (14, 71, 2), (16, 71, 2), (18, 72, 2), (20, 71, 6), (26, 67, 3), (29, 64, 3)]
def tri(root): return {40: (0, 3, 7), 36: (0, 4, 7), 33: (0, 3, 7), 35: (0, 4, 7), 43: (0, 4, 7), 38: (0, 4, 7), 42: (0, 3, 6)}[root]
def arp(T, bars, prog, g, rev=True):
    for b in bars:
        c = tri(prog[b]); up = [c[0], c[1], c[2], 12, 12 + c[1], 12 + c[2], 24, 12 + c[2]]; seq = up + up[::-1]
        for s in range(16):
            n = prog[b] + 24 + seq[s]; t = (b * 16 + s) * S16; x = harp(n, .7, s); T.add(t, x, g * (.9 if s % 4 == 0 else .6), .35 - s * .045)
            if rev and s % 4 == 2: back(T, t + 2 * S16, harp(n + 12, .32), g * .75, -.4)
def spic(T, bars, prog, g, hi=False, acc='x..x..x..x..x.x.'):
    for b in bars:
        c = tri(prog[b])
        for s in range(16):
            a = acc[s] == 'x'; n = prog[b] + 12 + (0 if a else [12, c[2], c[1]][s % 3]); t = (b * 16 + s) * S16; v = 1 if a else .5; T.add(t, VS.note('Strings/Cello Section/spic', 'v2', 1, n, .16, s + b), g * v, -.3); T.add(t, VS.note('Strings/Viola Section/spic', 'v2', 1, n + 12, .16, s + b), g * v * .9, .3)
            if hi: T.add(t, VS.note('Strings/Violin Section/Spic', 'v2', 1, n + 24, .16, s + b), g * v * .7, -.5)
def low(T, bars, prog, g=1, pulse='x..x..x..x..x.x.'):
    x = np.zeros(len(T.y)); 
    for b in bars:
        f = 440 * 2 ** ((prog[b] - 12 - 69) / 12) * (1 if prog[b] > 34 else 1)
        for s in range(16):
            if pulse[s] != 'x': continue
            d = .30; t = np.arange(int(d * SR)) / SR; e = np.exp(-t * 7) * np.minimum(1, t / .004); y = (np.sin(2 * np.pi * f * t) + .5 * np.tanh(3 * np.sin(2 * np.pi * f * 2 * t))) * e; i = int((b * 16 + s) * S16 * SR); y = y[:len(x) - i]; x[i:i + len(y)] += y * (1 if s in (0, 6, 12) else .75)
        T.add(b * BAR, VS.note('Strings/Solo Contrabass/SusNV', 'v3', 1, prog[b] - (12 if prog[b] >= 40 else 0), BAR, atk=.05, rel=.2), g * .35)
    T.add(0, np.repeat(np.tanh(x * 1.2)[:, None], 2, 1), g * .5)
def giants(T, bars, g=1, dense=1, fills=()):
    """huge skin drums in 3+3+3+3+2+2, every strong beat pulled in by a drum played backwards"""
    X = Track(T_bars(T)); r = np.random.default_rng(8)
    for b in bars:
        for s in range(16):
            t = (b * 16 + s) * S16 + r.uniform(0, .004); v = r.uniform(.85, 1)
            if s in (0, 6, 12): X.add(t, dr('big'), .95 * v)
            if s in (0, 3, 6, 9, 12, 14): X.add(t, dr(f'tom{[0, 1, 2][s % 3]}' if s else 'tom2'), .6 * v, (s - 7) * .06)
            if dense > 1 and s % 2 == 1: X.add(t, dr('tom0'), .26 * v, .5 if s % 4 == 1 else -.5)
            if dense > 1 and s in (4, 12): X.add(t, dr('sn' + str(b % 2)), .52 * v)
            if dense > 0 and s in (0, 6, 12): X.add(t, dr('kick'), .8 * v)
            if dense > 2 and s % 4 == 0: X.add(t, dr('hho'), .35 * v, .3)
            if b in fills and s > 7: X.add(t, dr(f'tom{2 - (s - 8) // 3}'), .9 * v, (s - 12) * .15)
        if b % 2 == 1: back(X, (b + 1) * BAR, dr('big')[:int(.9 * SR)], .55, -.3)
        if b % 4 == 0: X.add(b * BAR, dr('crash2'), .55, .3); X.add(b * BAR, dr('timp'), .5)
        if b % 4 == 3: back(X, (b + 1) * BAR, dr('crash')[:int(1.9 * SR)], .5)
    T.add(0, np.tanh(verb(X.y, 1.7, .26, 4800, 120) * 1.2) * .85, g)
def T_bars(T): return int(round((len(T.y) / SR - 3) / BAR))
def strings(T, mel, t0, g, o=0):
    for s, n, l in mel:
        t, d = t0 + s * S16, l * S16 * .98; T.add(t, VS.note('Strings/Violin Section/susVib', 'v2', 1, n + 12 + o, d, atk=.04, rel=.2), g * .55, -.35); T.add(t, VS.note('Strings/Violin Section/susVib', 'v2', 1, n + o, d, atk=.04, rel=.2), g * .5, .1); T.add(t, VS.note('Strings/Cello Section/susvib', 'v3', 1, n - 12 + o, d, atk=.04, rel=.2), g * .4, .35)
def voices(T, mel, t0, g, o=0, vow='ah'):
    for s, n, l in mel: T.add(t0 + s * S16 - .03, sing(n + 12 + o, round(l * S16 * .97, 3), vow, 6, 3), g)
def mirror(T, mel, t0, bars, g, fn):
    """the same line recorded, turned round, and laid under its own second half"""
    X = Track(bars, 0); fn(X, mel, 0, 1); y = X.y[:int(bars * BAR * SR)][::-1]; T.add(t0, y, g)
def chords(T, bars, prog, g, vow='oh', every=2):
    for b in bars:
        if b % every: continue
        c = tri(prog[b]); choir(T, b * BAR, [prog[b] + 12, prog[b] + 12 + c[1], prog[b] + 12 + c[2], prog[b] + 24], every * BAR * .97, g, vow)
def sec_sleep():
    n = 12; T = Track(n, 4)
    for b in range(0, n, 4): pads(T, b * BAR, E1, 4 * BAR, .38); choir(T, (b + 1) * BAR, [52, 59], 2.5 * BAR, .13, 'oo')
    for b, s, k in ((1, 0, 76), (2, 8, 83), (4, 0, 79), (5, 12, 78), (7, 0, 76), (8, 4, 72), (10, 0, 71), (11, 8, 78)): x = piano(k, 2.6); t = (b * 16 + s) * S16; T.add(t, x, .20, .4 - (b % 3) * .4); back(T, t + 8 * S16, piano(k - 12, 1.2), .22, -.3)
    voices(T, HOOK[:4], 3 * BAR, .10, 0, 'oo'); voices(T, HOOK[4:], 9 * BAR - 16 * S16, .10, 0, 'oo'); T.y = verb(T.y, 4.5, .55, 4200); return master(T, .062, n, True)
def sec_wake():
    T = Track(0, 6.8); h = 2.7; back(T, h, dr('crash')[:int(2.6 * SR)], .7); back(T, h, dr('gong')[:int(2.7 * SR)], .7); choir(T, .1, [52, 53, 59], h - .1, .32, 'oo'); trem(T, 0, [64, 65, 71], h, .3)
    for i, k in enumerate((88, 86, 83, 79, 76, 74, 71, 67, 64, 62, 59, 55)): T.add(h - 1.5 + i * .125, harp(k, 1), .35, .5 - i * .09)
    for x, g in (('big', 1.1), ('timp', .7), ('gong', .5), ('kick', .9), ('crash', .55)): T.add(h, dr(x), g)
    choir(T, h, [52, 59, 64, 67, 71], 1.7, .62); stab(T, h, [40, 47, 52], 1.5, .7)
    for i in range(6): T.add(h + 1.8 - (6 - i) * S16, dr('tom' + str(2 - i // 2)), .85, i * .15 - .4)
    T.y = verb(T.y, 2.6, .3, 5000); return master(T, .125)[:int(6.2 * SR)]
def sec_a():
    n = 32; prog = P1 * 2 + P2 + P2; T = Track(n); giants(T, range(0, 8), .8, 0); giants(T, range(8, 32), .9, 1, (15, 23, 31)); low(T, range(0, 32), prog, .85); spic(T, range(4, 32), prog, .34); O = Track(n); arp(O, range(0, 32), prog, .42)
    voices(O, HOOK, 4 * BAR, .30, 0, 'oo'); voices(O, HOOK, 12 * BAR, .34, 0, 'ah'); chords(O, range(8, 16), prog, .13); strings(O, THEME, 16 * BAR, .8); voices(O, THEME, 24 * BAR, .36); strings(O, THEME, 24 * BAR, .75); mirror(O, THEME, 24 * BAR, 8, .22, lambda X, me, t, g: strings(X, me, t, g, -12)); T.add(0, verb(O.y, 2.4, .36, 5600), 1.05); return master(T, .152, n, True)
def sec_b():
    n = 32; prog = P2 + P2 + P3 + P2; T = Track(n); giants(T, range(0, 16), .95, 2, (7, 15)); giants(T, range(16, 20), .7, 0); giants(T, range(20, 32), .95, 2, (23, 31)); low(T, range(0, 32), prog, .95); spic(T, range(0, 32), prog, .42, True); O = Track(n); arp(O, range(0, 32), prog, .34); chords(O, range(0, 16), prog, .17, 'ah'); lead(O, THEME, 0, .8, trb=True); voices(O, THEME, 8 * BAR, .42); lead(O, THEME, 8 * BAR, .7, trb=True)
    for k in range(4): voices(O, HOOK, (16 + 2 * k) * BAR, .34, [0, 3, 5, 7][k] - (12 if k > 1 else 0) + (12 if k > 1 else 0), 'ah' if k % 2 else 'oh')
    strings(O, THEME, 24 * BAR, .9); voices(O, THEME, 24 * BAR, .45); lead(O, THEME, 24 * BAR, .7, horn=True, trb=True); T.add(0, verb(O.y, 2.2, .34, 5600), 1.05); return master(T, .166, n, True)
def sec_c():
    n = 32; prog = P2 + P3 + P2 + P2; T = Track(n); giants(T, range(0, 14), 1, 3, (7,)); giants(T, range(16, 32), 1, 3, (23, 31)); low(T, range(0, 32), prog, 1); guitars(T, n, [p for p in prog], ['c'] * 14 + ['-'] * 2 + ['g'] * 16, .42); spic(T, range(0, 32), prog, .46, True); O = Track(n); arp(O, range(0, 32), prog, .26); chords(O, range(0, 14), prog, .22, 'ah', 1); lead(O, THEME, 0, 1, trb=True, tpt=True); voices(O, THEME, 0, .42)
    for k in range(3): voices(O, HOOK, (8 + 2 * k) * BAR, .46, k * 2, 'ah'); lead(O, [(s, x + k * 2, l) for s, x, l in HOOK], (8 + 2 * k) * BAR, .8, trb=True)
    choir(O, 14 * BAR, [52, 59, 64, 67], 1.9 * BAR, .30, 'oo'); back(O, 16 * BAR, dr('gong')[:int(3.2 * SR)], .8); [back(O, (14 * 16 + 4 * i + 4) * S16, piano(64 + [0, 3, 7, 12, 15, 12, 7, 3][i], .6), .5, (i % 2) - .5) for i in range(8)]
    for a in (16, 24): lead(O, THEME, a * BAR, 1.05, trb=True, tpt=a > 16); voices(O, THEME, a * BAR, .52); strings(O, THEME, a * BAR, .9)
    T.add(0, verb(O.y, 2.2, .36, 5800), 1.1); return master(T, .176, n, True)
def sec_end():
    T = Track(3, 8); choir(T, 0, [52, 55, 59, 64], BAR * .95, .4); choir(T, BAR, [48, 55, 60, 64], BAR * .95, .4); choir(T, 2 * BAR, [52, 59, 64, 68, 71], 6.0, .42, 'ah'); pads(T, 0, E1, BAR, .5); pads(T, BAR, C1, BAR, .5); pads(T, 2 * BAR, E1, 6, .6)
    for i in range(16): T.add(2 * BAR + i * .14, harp(64 + [0, 4, 7, 12][i % 4] + 12 * (i // 4 % 2), 2), .32 * (1 - i * .04), (i % 5 - 2) * .2)
    back(T, 2 * BAR, dr('crash')[:int(1.8 * SR)], .5); T.add(0, dr('big'), .8); T.add(2 * BAR, dr('timp'), .5); T.add(2 * BAR, dr('gong'), .3); T.y = verb(T.y, 4, .45, 5000); return master(T, .105)
m.SECT.clear(); m.SECT.update({'sleep': (sec_sleep, 12), 'wake': (sec_wake, 0), 'a': (sec_a, 32), 'b': (sec_b, 32), 'c': (sec_c, 32), 'end': (sec_end, 0)})
if __name__ == '__main__':
    for k in sys.argv[2:] or list(m.SECT): print(*make(k), flush=True)
