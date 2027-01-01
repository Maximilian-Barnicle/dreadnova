"""The battle music of Colossus Nine: writes notes, plays them with recorded orchestra and percussion plus modelled guitars.
usage: python3 tools/sound/build_music.py <folder with VSCO-2-CE, VCSL and the effect packs>   ->  assets/sound/colossus/*.mp3 as json"""
import sys, os, json, base64, subprocess, numpy as np
from functools import lru_cache
from concurrent.futures import ProcessPoolExecutor
from scipy.signal import butter, sosfilt, lfilter, fftconvolve
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from inst import Kit
SR = 48000; SRC = sys.argv[1]; VS, VC = Kit(SRC + '/VSCO-2-CE'), Kit(SRC + '/VCSL'); BPM = int(os.environ.get('BPM', 146)); S16 = 60 / BPM / 4; BAR = 16 * S16
def flt(x, lp=None, hp=None, o=2):
    if lp: x = sosfilt(butter(o, lp, 'low', fs=SR, output='sos'), x, axis=0)
    if hp: x = sosfilt(butter(o, hp, 'high', fs=SR, output='sos'), x, axis=0)
    return x
def eq(x, f, g, q=1.0):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; a = np.sin(w) / (2 * q); b = [1 + a * A, -2 * np.cos(w), 1 - a * A]; c = [1 + a / A, -2 * np.cos(w), 1 - a / A]; return lfilter(np.array(b) / c[0], np.array(c) / c[0], x, axis=0)
def pan(x, p): return x * np.array([min(1, 1 - p), min(1, 1 + p)])
class Track:
    def __init__(s, bars, tail=3.0): s.y = np.zeros((int((bars * BAR + tail) * SR), 2))
    def add(s, t, x, g=1, p=0):
        i = int(t * SR)
        if i < 0: x = x[-i:]; i = 0
        x = x[:len(s.y) - i]; s.y[i:i + len(x)] += pan(x, p) * g if p else x * g
def verb(x, dur, wet, lp, hp=180, seed=5, pre=.018):
    r = np.random.default_rng(seed); n = int(dur * SR); t = np.arange(n) / SR; ir = flt(r.standard_normal((n, 2)) * np.exp(-6.5 * t / dur)[:, None], lp, hp); ir /= np.sqrt((ir ** 2).sum(0)).mean(); d = int(pre * SR)
    w = np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in (0, 1)], 1); y = x.copy(); y[d:] += w[:len(x) - d] * wet; return y
# ---------- guitars: plucked string model, then amp and speaker ----------
@lru_cache(None)
def string(midi, dur, mute, seed):
    r = np.random.default_rng(seed * 1000 + midi); f = 440 * 2 ** ((midi - 69) / 12) * (1 + r.uniform(-.0012, .0012)); n = int((dur + .02) * SR); P = SR / f - 1.0; N = int(P); fr = P - N
    ex = np.zeros(n); m = N + 1; burst = r.uniform(-1, 1, m); burst = lfilter([1], [1, -.35], burst); ex[:m] = burst[:len(ex[:m])]; k = int(P * .13); ex[k:] -= .85 * ex[:-k]
    g = (.955 if mute else .9965) ** (110 / f) if mute else .9965; w = .62 if mute else .86; a = np.zeros(N + 3); a[0] = 1; b0 = np.convolve([1 - fr, fr], [w, 1 - w]); a[N:N + 3] = -g * b0; y = lfilter([1], a, ex); return y / (np.abs(y).max() + 1e-9)
def amp(x, drive, side):
    x = flt(x, None, 110, 1); x = eq(x, 750, 5, .7); x = np.tanh(x * drive + .15) - np.tanh(.15); x = flt(x, 7000, 60, 1); x = np.tanh(x * 2.6); x = flt(x, 5600, 78, 3); x = eq(x, 118, 4.5, 1.2); x = eq(x, 420, -4, .8); x = eq(x, 1700 if side < 0 else 2150, 4, .9); return x
RIFF = {  # x = palm mute, R = ringing chord on the root, number = ringing chord that many semitones higher, . = hold
    'a': ['R.xxR.xx1.xxR.xx', 'R.xxR.xx3.1.xxxx'], 'a2': ['R.xxxxR.xx1.xxR.', 'xxR.xx3...1...xx'], 'b': ['RxxRxxRxxxR.3.1.', 'RxxRxxRxxx1.xxxx'], 'c': ['R.....R.....R.xx', 'R.....R...R.3.1.'], 'h': ['R.......1...R...', 'R.......xxxx3.1.'], 'g': ['RxxxRxxx1xxxRxxx', 'RxxxRxxx3xxx1xxx'], '-': ['R...............', '................']}
def notes(bars, prog, riffs):
    """yields (time, midi, length in 16ths, muted)"""
    for b in range(bars):
        R = RIFF[riffs[b]][b % 2]
        if riffs[b] == ' ': continue
        for s, ch in enumerate(R):
            if ch == '.': continue
            n = 1
            while s + n < 16 and R[s + n] == '.': n += 1
            yield b * 16 + s, prog[b] + (0 if ch in 'xR' else int(ch)), n, ch == 'x'
RIFF[' '] = ['................'] * 2
def guitars(T, bars, prog, riffs, g=1):
    for side in (-1, 1):
        for tk in (0, 1):
            x = np.zeros(len(T.y)); r = np.random.default_rng(40 + side + tk * 7)
            for i, (s, m, n, mute) in enumerate(notes(bars, prog, riffs)):
                d = round(min(n * S16 * (.8 if mute else .97), 1.7), 4); t = s * S16 + r.uniform(0, .006); sd = 3 + side + tk * 5 + (i % 3) * 11
                y = string(m, d, mute, sd) + .8 * string(m + 7, d, mute, sd + 1) + (.55 * string(m + 12, d, mute, sd + 2) if not mute else 0); e = np.ones(len(y)); f = int(.012 * SR); e[-f:] = np.linspace(1, 0, f); k = int(t * SR); y = (y * e)[:len(x) - k]; x[k:k + len(y)] += y * r.uniform(.9, 1) * (.8 if mute else 1)
            T.add(0, np.repeat(amp(x * .55, 13 if tk == 0 else 9, side)[:, None], 2, 1), g * (.36 if tk == 0 else .26), side * (.92 if tk == 0 else .6))
def bass(T, bars, prog, riffs, g=1):
    x = np.zeros(len(T.y))
    for i, (s, m, n, mute) in enumerate(notes(bars, prog, riffs)):
        d = round(min(n * S16 * (.85 if mute else .98), 1.7), 4); y = string(m - 12, d, False, 90 + i % 4); e = np.minimum(1, (len(y) - np.arange(len(y))) / 600); k = int(s * S16 * SR); y = (y * e)[:len(x) - k]; x[k:k + len(y)] += y
        if not mute or s % 4 == 0: T.add(s * S16, VS.note('Strings/Solo Contrabass/Spic', 'v3', 1, m - 12, .4, i), g * .28)
    lo = flt(np.tanh(x * 1.6), 260, 34); gr = flt(np.tanh(x * 7), 2600, 500); T.add(0, np.repeat((lo * .85 + gr * .16)[:, None], 2, 1), g * .5)
# ---------- drums ----------
D = lambda f: VC.root + '/' + f
MB, ID = 'Membranophones/Struck Membranophones/', 'Idiophones/Struck Idiophones/'
def hit(path, dur=None, r=1, lp=None, hp=None, rel=.06):
    x = (VC if path.startswith(VC.root) else VS).wav(path)
    if r != 1: n = int(len(x) / r) - 1; t = np.arange(n) * r; x = np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
    if dur: x = x[:int(dur * SR)].copy(); f = min(len(x), int(rel * SR)); x[-f:] *= np.linspace(1, 0, f)[:, None]
    x = flt(x, lp, hp); return x / (np.abs(x).max() + 1e-9)
@lru_cache(None)
def dr(k):
    G = VS.root + '/VSCO 1 Percussion/'
    if k == 'kick':
        x = hit(D(MB + 'Bass Drum 2/bassdrum_hit_ff.wav'), .3, 1.5) * .7; t = np.arange(int(.28 * SR)) / SR; f = 46 + 130 * np.exp(-t * 48); y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 11); x[:len(y)] += y[:, None] * .9; c = hit(D(MB + 'Snare Drum, Modern 3/Snare4_Xstick_v2_rr1_Mid.wav'), .03, .8, hp=1500); x[:len(c)] += c * .55; return np.tanh(x * 1.7)
    if k in ('sn0', 'sn1'):
        i = int(k[2]) + 1; x = hit(D(MB + f'Snare Drum, Modern 2/Snare3M_HitSN_v5_rr{i}_Mid.wav'), .34, .92); y = hit(D(MB + f'Snare Drum, Modern 3/Snare4_rimshot_v4_rr{i}_Mid.wav'), .3, .95); n = min(len(x), len(y)); z = x[:n] + .8 * y[:n]; z = eq(eq(z, 200, 4), 4500, 3); z = np.concatenate([z, np.zeros((int(.35 * SR), 2))]); return np.tanh(verb(z, .5, .5, 6000, 250) * 1.5)
    if k in ('hh0', 'hh1'): return hit(D(ID + f'Hi-Hat Cymbal/HiHat_HitC_v3_rr{int(k[2]) + 1}_Mid.wav'), .09, 1, hp=5000)
    if k == 'hho': return hit(D(ID + 'Hi-Hat Cymbal/HiHat_HitLoose_rr1_Mid.wav'), .3, 1, hp=4000)
    if k == 'crash': return hit(D(ID + 'Clash Cymbals 2/cymbal_crash2_fff1.wav'), 3.2, 1.05, hp=350, rel=2)
    if k == 'crash2': return hit(D(ID + 'Suspended Cymbal 2/susCymb2_hit_fff1.wav'), 2.6, 1, hp=350, rel=1.6)
    if k == 'china': return hit(D(ID + 'Clash Cymbals 1/cymbal_crash1_short1.wav'), .5, .8, hp=500, rel=.3)
    if k in ('anv0', 'anv1', 'anv2'): return hit(D(ID + f'Anvil/Anvil_Hit{int(k[3]) + 1}_v3_rr1_Mid.wav'), .9, .82, hp=350, rel=.5)
    if k in ('brk0', 'brk1'): return hit(D(ID + 'Brake Drum/' + ['BrakeDrum1_Hammer_v3_rr1_Mid.wav', 'BrakeDrum2_Hammer1_v2_rr1_Mid.wav'][int(k[3])]), .5, .8, hp=250, rel=.3)
    if k in ('tom0', 'tom1', 'tom2'): return np.tanh(hit(G + 'drums/other/ethnic/giant/sticks/EthnicLargeSticks_hit_fff_1.wav', .9, [1.7, 1.35, 1.05][int(k[3])], rel=.5) * 1.6)
    if k == 'big': return np.tanh(hit(G + 'drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_ff_1.wav', 1.8, .9, rel=1.2) * 1.8)
    if k == 'gong': return hit(G + 'varMetal/Gong/gong_hit_fff.wav', 7, .8, rel=5)
    if k == 'timp': return hit(VS.root + '/Percussion/Timpani/Timpani2_Hit_v4_rr1_Sum.wav', 1.6, 1, rel=1)
    if k == 'rise': return hit(D(ID + 'Suspended Cymbal 1/susCymb1_cresc_2s.wav'))
    if k == 'steam':
        f = subprocess.run(['find', SRC, '-name', 'launch.wav'], capture_output=True, text=True).stdout.split('\n')[0]; n = int(.35 * SR); x = VS.wav(f)[int(1.2 * SR):int(1.55 * SR)] if f else np.random.default_rng(4).standard_normal((n, 2)) * .22 # without that pack: noise, which is what steam is
        return flt(x, None, 2500) * np.hanning(len(x))[:, None] * 2
    if k == 'stamp':
        f = subprocess.run(['find', SRC, '-name', 'dull_metal_collision_07_44k_32bit_stereo.wav'], capture_output=True, text=True).stdout.split('\n')[0]
        if f: return hit(f, .5, .6, rel=.3)
        x = hit(D(ID + 'Brake Drum/BrakeDrum2_Hammer1_v2_rr1_Mid.wav'), .5, .42, lp=1900, rel=.3); y = hit(G + 'drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_ff_1.wav', .5, 1.5, rel=.3); n = min(len(x), len(y)); return x[:n] * .7 + y[:n] * .5
KICK = {'m': 'x..x..x.x..x..x.', 'd': 'xxxxxxxxxxxxxxxx', 'g': 'x.xxx.xxx.xxx.xx', 'h': 'x.....x...x.....', 'c': 'x.....x.....x.xx', 'i': 'x...x...x...x...', 'r': 'x...x...x...x...', 'R': 'x.x.x.x.x.x.x.x.', '-': 'x...............', ' ': '................'}
def drums(T, bars, style, g=1, fills=(), crashes=(), room=.16):
    r = np.random.default_rng(3); X = Track(bars)
    for b in range(bars):
        st = style[b]; fill = b in fills
        for s in range(16):
            t = (b * 16 + s) * S16 + r.uniform(0, .0025); v = r.uniform(.88, 1)
            if KICK[st][s] == 'x' and not (fill and s > 9): X.add(t, dr('kick'), (.95 if s % 4 == 0 else .72) * v)
            if st in 'mdgc' and s in (4, 12) and not (fill and s == 12): X.add(t, dr(f'sn{b % 2}'), .78 * v)
            if st == 'h' and s == 8: X.add(t, dr('sn0'), .95); X.add(t, dr('stamp'), .5)
            if st in 'mg' and s % 2 == 0: X.add(t, dr(f'hh{s // 2 % 2}'), (.5 if s % 4 else .72) * v, .28)
            if st == 'd' and s % 4 == 0: X.add(t, dr('china'), .5 * v, -.35)
            if st in 'hc' and s % 4 == 0: X.add(t, dr('hho'), .55 * v, .3)
            if st in 'mgi' and s in (2, 10): X.add(t, dr('anv' + str((b + s) % 3)), .26 * v, -.55)
            if st in 'mgdi' and b % 2 and s in (7, 14): X.add(t, dr('brk' + str(s % 2)), .34 * v, .55)
            if st in 'mhi' and s == 14 and b % 2 == 0: X.add(t, dr('steam'), .2, -.7)
            if st == 'i' and s in (0, 6, 12): X.add(t, dr('tom' + str(s // 6)), .55 * v, (s - 6) * .06)
            if st in 'rR' and (st == 'R' or s % 2 == 0): k = b; k -= next(i for i in range(b, -2, -1) if i < 0 or style[i] not in 'rR') + 1; X.add(t, dr(f'sn{s % 2}'), min(.80, .16 + .055 * k + .010 * s) * (1 if s % 4 == 0 else .72) * v, .08) # a roll that grows from bar to bar
            if fill and s > 9: X.add(t, dr('tom' + str((s - 10) // 2)), .85 * v, (s - 12) * .15); s % 2 == 0 and X.add(t, dr('sn1'), .5)
        if b in crashes: X.add(b * BAR, dr('crash'), .95, -.2); X.add(b * BAR, dr('big'), .6); X.add(b * BAR, dr('timp'), .4)
        elif b % 4 == 0 and st in 'mdg': X.add(b * BAR, dr('crash2'), .7, .35)
    y = verb(X.y, .9, room, 5200, 160); T.add(0, np.tanh(y * 1.25) * .8, g)
# ---------- orchestra ----------
def stab(T, t, chord, d, g, low=True):
    for i, n in enumerate(chord): T.add(t, VS.note('Brass/Tenor Trombone/sus', 'v3', 1, n, d, rel=.12), g * .5, (i - 1) * .3)
    if low: T.add(t, VS.note('Brass/Tuba/sus', 'v3', 1, chord[0] - 12, d, rel=.12), g * .6)
def lead(T, mel, t0, g, horn=True, tpt=False, trb=False):
    for s, n, l in mel:
        t, d = t0 + s * S16, l * S16 * .96
        if horn:
            for k, (o, p) in enumerate([(0, -.35), (0, .1), (-12, -.1)]): T.add(t + .004 * k, VS.note('Brass/F Horn/sus', 'v3', 1, n + o, d, atk=.012, rel=.14), g * [.6, .45, .4][k], p)
        if tpt: T.add(t, VS.note('Brass/Trumpet/sus', 'v3', 1, n + 12, d, atk=.01, rel=.1), g * .42, .35)
        if trb: T.add(t, VS.note('Brass/Tenor Trombone/sus', 'v2', 1, n - 12, d, rel=.12), g * .5, .3)
def ost(T, bars, prog, pat, g, hi=False):
    for b in bars:
        for s in range(16):
            n = prog[b] + 24 + pat[s % len(pat)]; v = (1 if s % 4 == 0 else .62); t = (b * 16 + s) * S16; T.add(t, VS.note('Strings/Viola Section/spic', 'v2', 1, n, .16, s + b), g * .5 * v, .3); T.add(t, VS.note('Strings/Cello Section/spic', 'v2', 1, n - 12, .16, s + b), g * .5 * v, -.25)
            if hi: T.add(t, VS.note('Strings/Violin Section/Spic', 'v2', 1, n + 12, .16, s + b), g * .45 * v, -.45)
def trem(T, t, ns, d, g, v='v2'):
    for i, n in enumerate(ns): T.add(t, VS.note('Strings/Violin Section/Trem', v, 1, n, d, atk=.15, rel=.3), g * .5, (i - .5) * .5)
def pads(T, t, n, d, g): T.add(t, VS.note('Strings/Solo Contrabass/SusNV', 'v3', 1, n - 12, d, atk=.2, rel=.4), g * .6); T.add(t, VS.note('Strings/Cello Section/susvib', 'v3', 1, n, d, atk=.15, rel=.4), g * .5)
# ---------- harmony and theme (D phrygian: the flat second is the threat) ----------
D1, Bb, C, Eb, F, Gm = 38, 34, 36, 39, 41, 43
V1, V2, CH, BR = [D1, D1, Bb, Eb, D1, D1, C, Eb], [D1, D1, D1, Eb, D1, D1, Bb, C], [Bb, C, D1, D1, Bb, C, Eb, Eb], [43 - 12 + 12, Gm, Eb, Eb, F, F, Eb, Eb - 6 + 0]
BR = [31 + 12, 31 + 12, 39, 39, 41, 41, 39, 33]
THEME = [(0, 65, 12), (12, 62, 4), (16, 67, 8), (24, 63, 4), (28, 65, 4), (32, 62, 12), (44, 69, 4), (48, 69, 6), (54, 70, 2), (56, 69, 8), (64, 70, 12), (76, 65, 4), (80, 72, 8), (88, 70, 4), (92, 67, 4), (96, 70, 8), (104, 67, 8), (112, 75, 8), (120, 74, 4), (124, 72, 4)]
MOTIF = [(0, 62, 6), (6, 63, 6), (12, 62, 4), (16, 57, 16), (32, 62, 6), (38, 65, 6), (44, 63, 4), (48, 62, 16)]
OST = [0, 12, 7, 12, 13, 12, 7, 3]
# ---------- new turns of the same tunes: moved along the scale, turned over, stretched, answered ----------
SCALE = [2, 3, 5, 7, 9, 10, 0] # D phrygian; the second fight has its own
def steps(n, k, scale=None):
    """k steps along the scale, so a moved tune stays in the key (a foreign note keeps its distance to its neighbour)"""
    S = sorted((scale or SCALE)); o, c = divmod(n, 12); i = max(range(len(S)), key=lambda i: (S[i] <= c, S[i])) if c >= S[0] else -1; low = S[i] if i >= 0 else S[-1] - 12; off = c - low; i += k; return 12 * (o + i // len(S)) + S[i % len(S)] + off
def turn(mel, k, scale=None): return [(s, steps(n, k, scale), l) for s, n, l in mel]
def over(mel, axis, scale=None):
    """upside down: what rose now falls, by the same number of steps"""
    S = sorted((scale or SCALE)); deg = lambda n: (n // 12) * len(S) + sum(x <= n % 12 for x in S) - 1; a = deg(axis); return [(s, steps(axis, a - deg(n), scale), l) for s, n, l in mel]
def slow(mel, f=2): return [(int(s * f), n, int(l * f)) for s, n, l in mel]
def part(mel, a, b, at=0): return [(s - a + at, n, min(l, b - s)) for s, n, l in mel if a <= s < b]
def under(mel, bars, roots, third, last=None):
    """finds the chord for each bar: the one that holds most of the tune, and does not stand still for long"""
    out = []
    for b in range(bars):
        L = [(max(0, min(s + l, b * 16 + 16) - max(s, b * 16)) * (1.5 if s % 16 == 0 else 1), n % 12) for s, n, l in mel if s < b * 16 + 16 and s + l > b * 16]; best = None
        for i, r in enumerate(roots):
            c = {r % 12: 1.05, (r + 7) % 12: 1, (r + third(r)) % 12: 1}; w = sum(d * c.get(n, -.9 if any((n - x) % 12 in (1, 11) for x in c) else 0) for d, n in L) - (1.5 if out and out[-1] == r else 0) - (4 if len(out) > 1 and out[-1] == out[-2] == r else 0) - i * .01
            if best is None or w > best[0]: best = (w, r)
        out.append(best[1])
    if last: out[-1] = last
    return out
ROOTS, MINOR = [38, 34, 36, 39, 43, 41], lambda r: 3 if r % 12 in (2, 7) else 4
def arc(y, points):
    """loud and soft on purpose: dB at bars. Two values at the same bar = a sudden step. `None` = one beat of almost nothing, so that the next bar hits twice as hard"""
    t, v = [], []
    for i, (b, *d) in enumerate(points):
        if d[0] is None: t += [b - .26, b - .24, b - .012, b - .008]; v += [v[-1], -20, -20, d[1]]; continue
        if len(d) > 1: t.append(b - .01); v.append(d[0])
        t.append(b); v.append(d[-1])
    return y * 10 ** (np.interp(np.arange(len(y)) / SR / BAR, t, v) / 20)[:, None]
def loudest(y, sec=3): h = SR // 4; p = (y[:len(y) // h * h] ** 2).mean(1).reshape(-1, h).mean(1); n = min(len(p), int(sec * 4)); return np.sqrt(np.convolve(p, np.ones(n) / n, 'valid').max())
def master(T, loud, bars=None, loop=False, dyn=None):
    """`loud`: with `dyn` it is the loudness of the loudest three seconds, otherwise of the whole piece"""
    y = T.y
    if loop: n = int(round(bars * BAR * SR)); w = y[n:]; y = y[:n].copy(); y[:len(w)] += w
    if dyn: y = arc(y, dyn)
    y = y - y.mean(0); y = flt(y, None, 30); y = eq(y, 62, -2.5, .8); y = y + flt(y, None, 5200, 1) * 1.1; r = loudest(y) if dyn else np.sqrt((y ** 2).mean()); y *= loud / r; env = np.abs(y).max(1); a = np.exp(-1 / (.09 * SR)); k = max(1, int(.004 * SR)); from scipy.ndimage import maximum_filter1d
    pk = maximum_filter1d(env, 2 * k + 1); red = np.minimum(1, .84 / (pk + 1e-9)); red = np.minimum(red, lfilter([1 - a], [1, -a], red, zi=[red[0] * a])[0]); red = np.convolve(red, np.ones(k) / k, 'same'); return np.tanh(y * red[:, None] / .95) * .95
def sec_sleep():
    n = 12; T = Track(n, 4); r = np.random.default_rng(1)
    for b in range(0, n, 4): pads(T, b * BAR, D1, 4 * BAR, .55); trem(T, (b + 2) * BAR, [62, 63], 2 * BAR, .16, 'v1')
    for b in range(n): T.add(b * BAR, dr('big'), .45); T.add((b * 16 + 3) * S16, dr('big'), .25); b % 2 and T.add((b * 16 + 8) * S16, dr('stamp'), .2, -.4); b % 4 == 2 and T.add((b * 16 + 10) * S16, dr('anv1'), .12, .6); b % 3 == 0 and T.add((b * 16 + 12) * S16, dr('steam'), .16, .7)
    g = VS.wav(VS.root + '/VSCO 1 Percussion/varMetal/Gong/gong_scrape_1.wav'); T.add(5 * BAR, g, .25, .3); T.add(10 * BAR, g, .2, -.4); T.y = verb(T.y, 3, .35, 3500); return master(T, .11, n, True, [(0, -6), (2.9, 0), (5, -7), (8, -1), (9.9, 1), (12, -6)]) # it breathes
def sec_wake():
    T = Track(0, 6.6); h = 2.7; roll = hit(D(MB + 'Bass Drum 2/bassdrum_cresc_med.wav')); T.add(h - len(roll) / SR, roll, .8); T.add(h - 2.05, dr('rise'), .55); trem(T, 0, [62, 63, 68], h, .3); pads(T, 0, D1, h, .6)
    for k, t in enumerate((0, .6, 1.2, 1.65, 2.05, 2.3, 2.5)): T.add(t, dr('stamp'), .35 + k * .07); T.add(t, dr('anv0'), .1 + k * .04, .4)
    for x, g in (('big', 1), ('crash', .7), ('gong', .5), ('kick', .9)): T.add(h, dr(x), g)
    stab(T, h, [38, 45, 50, 51], 1.45, 1.1); 
    for i, t in enumerate(np.arange(h + 1.8 - 6 * S16, h + 1.79, S16)): T.add(t, dr('tom' + str(min(2, i // 2))), .8, i * .15 - .4)
    T.y = verb(T.y, 2, .25, 4500); return master(T, .13)[:int(6.2 * SR)]
def sec_a():
    # 8 riff, 8 motif, 8 theme, 8 the theme a third lower (new), 8 the machine holds its breath (new), 8 it winds itself up, 8 theme
    low3 = turn(THEME, -2); T3 = under(low3, 8, ROOTS, MINOR, C); n = 56; prog = V1 * 2 + CH + T3 + [D1, D1, Bb, Bb, C, C, Eb, Eb] + V1 + CH; rf = ['a'] * 8 + ['a2'] * 8 + ['c'] * 8 + ['a2'] * 8 + [' '] * 8 + ['h'] * 8 + ['c'] * 8; st = 'mmmmmmmm' + 'mmmmmmmm' + 'cccccccc' + 'mmmmmmmm' + '    iiii' + 'hhhhiiii' + 'gggggggg'; T = Track(n); guitars(T, n, prog, rf, .8); bass(T, n, prog, rf); drums(T, n, st, 1, (7, 15, 23, 31, 39, 47, 55), (0, 8, 16, 24, 32, 40, 48))
    O = Track(n); lead(O, MOTIF, 8 * BAR, .8); lead(O, MOTIF, 12 * BAR, .8, trb=True); lead(O, THEME, 16 * BAR, 1, trb=True); lead(O, THEME, 48 * BAR, 1, trb=True, tpt=True); ost(O, range(8, 16), prog, OST, .35); ost(O, range(48, 56), prog, OST, .4)
    lead(O, low3, 24 * BAR, 1, trb=True); ost(O, range(24, 32), prog, OST, .38, True); lead(O, part(MOTIF, 0, 32, 96), 24 * BAR, .55, horn=False, tpt=True) # trumpets already call the motif over its end
    for b in range(32, 40): pads(O, b * BAR, prog[b], BAR, .8); trem(O, b * BAR, [prog[b] + 24, prog[b] + 24 + MINOR(prog[b])], BAR, .18 + .05 * (b - 32)); O.add(b * BAR, dr('big'), .55); O.add((b * 16 + 10) * S16, dr('stamp'), .35, -.4); b % 2 and O.add((b * 16 + 12) * S16, dr('steam'), .25, .7)
    lead(O, slow(part(MOTIF, 0, 32)), 32 * BAR, .75); lead(O, slow(part(MOTIF, 32, 64)), 36 * BAR, .85, trb=True); ost(O, range(36, 40), prog, OST, .32); O.add(32 * BAR, dr('gong'), .4)
    for b in range(40, 44): stab(O, b * BAR, [prog[b], prog[b] + 7, prog[b] + 12], BAR * .9, .8)
    for b in range(44, 48): ost(O, [b], prog, OST, .55 + (b - 44) * .1, b > 45)
    O.add(48 * BAR - 2.05, dr('rise'), .5); T.add(0, verb(O.y, 1.6, .3, 5000), 1.05); return master(T, .172, n, True, [(0, 0), (1.9, -1), (2.1, -4), (8, -2, -3.5), (16, -1, 0), (24, 0, -5), (32, -3, -8), (40, -3, -8), (47.7, -.5), (48, None, 2), (56, 2)])
def sec_b():
    # 16 riff with blows of the brass, 8 theme, 8 question and answer (new), 8 break, 8 the motif climbs over itself (new), 8 theme
    ask = part(THEME, 0, 32) + part(over(THEME, 65), 0, 32, 32) + part(turn(THEME, 2), 0, 32, 64) + part(over(turn(THEME, 2), 69), 0, 32, 96); Q = under(ask, 8, ROOTS, MINOR, C); climb = [(k, turn(part(MOTIF, 0, 32), k)) for k in (0, 1, 2, 4)]; K = under(sum([part(c, 0, 32, 32 * i) for i, (_, c) in enumerate(climb)], []), 8, ROOTS, MINOR, C)
    n = 56; prog = V2 * 2 + CH + Q + BR + K + CH; rf = ['b'] * 16 + ['g'] * 8 + ['b'] * 8 + ['h'] * 4 + ['g'] * 4 + ['h'] * 4 + ['g'] * 4 + ['b'] * 8; st = 'mmmmmmmm' + 'gggggggg' + 'dddddddd' + 'gggggggg' + 'hhhhiiii' + 'rrrrRRRR' + 'gggggggg'; T = Track(n); guitars(T, n, prog, rf, .85); bass(T, n, prog, rf); drums(T, n, st, 1, (7, 15, 23, 31, 39, 47, 55), (0, 8, 16, 24, 32, 40, 48))
    O = Track(n); ost(O, range(0, 24), prog, [0, 0, 12, 0, 13, 0, 12, 7], .45, True); lead(O, THEME, 16 * BAR, 1.05, trb=True, tpt=True); lead(O, THEME, 48 * BAR, 1.05, trb=True, tpt=True)
    for b in range(0, 16):
        for s in ((0, 3, 6) if b % 2 == 0 else (0, 10, 12, 14)): stab(O, (b * 16 + s) * S16, [prog[b], prog[b] + 7, prog[b] + 12], S16 * 1.7, .85)
    for k in range(4): lead(O, part(ask, 32 * k, 32 * k + 32), (24 + 2 * k) * BAR, 1.05, horn=k % 2 == 0, tpt=k % 2 == 1, trb=True) # horns ask, trumpets answer
    ost(O, range(24, 32), prog, [0, 0, 12, 0, 13, 0, 12, 7], .42, True)
    for b in range(32, 40): trem(O, b * BAR, [prog[b] + 24, prog[b] + 27 + (prog[b] in (41, 39))], BAR, .5); b % 2 == 0 and stab(O, b * BAR, [prog[b] - 0, prog[b] + 7, prog[b] + 12], 2 * BAR * .9, .75)
    for i, (k, c) in enumerate(climb): lead(O, c, (40 + 2 * i) * BAR, .8 + .07 * i, trb=i > 0, tpt=i > 1); lead(O, [(s + 8, n - 12, l) for s, n, l in c if s < 24], (40 + 2 * i) * BAR, .5, horn=False, trb=True); trem(O, (40 + 2 * i) * BAR, [prog[40 + 2 * i] + 24 + 12 * (i > 1), prog[40 + 2 * i] + 31 + 12 * (i > 1)], 2 * BAR, .2 + .1 * i)
    ost(O, range(40, 48), prog, OST, .5, True); ost(O, range(48, 56), prog, OST, .45, True); O.add(48 * BAR - 2.05, dr('rise'), .6); T.add(0, verb(O.y, 1.6, .3, 5000), 1.05); return master(T, .174, n, True, [(0, 0), (1.9, -1), (2.1, -4), (16, -1.5, 0), (24, 0, -5.5), (26, -5, 0), (28, 0, -4.5), (30, -4, .5), (32, .5, -8), (36, -4, -5), (40, -2, -8), (47.7, 0), (48, None, 1.7), (56, 1.7)]) # the horns ask softly, the trumpets answer with everything
def sec_c():
    # 8 theme, 8 motif, 8 theme, 8 stop and wind up, 8 the theme a third higher (new), 8 blows with holes of silence, then the climb back to the start (new), 8 theme
    up3 = turn(THEME, 2); U = under(up3, 8, ROOTS, MINOR, C); n = 56; stop = [D1, D1, Eb, Eb, Bb, Bb, C, C]; prog = CH + V2 + CH + BR + U + stop + CH; rf = ['g'] * 8 + ['b'] * 8 + ['c'] * 8 + ['-'] * 4 + ['h'] * 4 + ['c'] * 8 + ['h'] * 4 + ['g'] * 4 + ['g'] * 8; st = 'dddddddd' + 'gggggggg' + 'dddddddd' + '    iiii' + 'gggggggg' + '    rrRR' + 'dddddddd'; T = Track(n); guitars(T, n, prog, rf, .85); bass(T, n, prog, rf); drums(T, n, st, 1, (7, 15, 23, 31, 39, 47, 55), (0, 8, 16, 24, 32, 40, 48), .2)
    O = Track(n); lead(O, THEME, 0, 1.1, trb=True, tpt=True); lead(O, MOTIF, 8 * BAR, 1, trb=True); lead(O, MOTIF, 12 * BAR, 1, trb=True, tpt=True); lead(O, THEME, 16 * BAR, 1.1, trb=True, tpt=True); lead(O, THEME, 48 * BAR, 1.15, trb=True, tpt=True); lead(O, up3, 32 * BAR, 1.1, trb=True)
    for r0 in (range(0, 24), range(32, 40), range(44, 56)): ost(O, r0, prog, OST, .5, True)
    for b in [*range(0, 8), *range(32, 40)]: trem(O, b * BAR, [prog[b] + 36, prog[b] + 43], BAR, .4)
    for b in range(24, 28): pads(O, b * BAR, prog[b], BAR, 1); trem(O, b * BAR, [62, 63 if b % 2 else 65], BAR, .5); O.add(b * BAR, dr('big'), .8); O.add((b * 16 + 8) * S16, dr('anv0'), .4, .4); O.add((b * 16 + 11) * S16, dr('stamp'), .4, -.4)
    for b in range(40, 44):
        for s in ((0, 3, 6) if b % 2 == 0 else (0, 6, 12, 14)): stab(O, (b * 16 + s) * S16, [prog[b], prog[b] + 7, prog[b] + 12], S16 * 1.9, 1.05); O.add((b * 16 + s) * S16, dr('kick'), .9); O.add((b * 16 + s) * S16, dr('big'), .55)
        if b % 2: [O.add((b * 16 + 8 + i) * S16, dr('tom' + str(i // 2)), .75, i * .15 - .3) for i in range(4)]
        trem(O, b * BAR, [prog[b] + 36, prog[b] + 36 + MINOR(prog[b])], BAR, .35)
    for i, k in enumerate((0, 2)): lead(O, turn(part(MOTIF, 0, 32), k), (44 + 2 * i) * BAR, 1, trb=True, tpt=i > 0)
    O.add(24 * BAR, dr('gong'), .7); O.add(40 * BAR, dr('gong'), .5); O.add(32 * BAR - 2.05, dr('rise'), .7); O.add(48 * BAR - 2.05, dr('rise'), .7); ost(O, range(28, 32), prog, OST, .7, True); T.add(0, verb(O.y, 1.8, .33, 5000), 1.1); return master(T, .182, n, True, [(0, .5), (8, .5, -5), (16, -2, 0), (24, 0, -7), (28, -5, -7), (31.7, 0), (32, None, .7), (40, .5, -.5), (44, -.5, -8), (47.7, -.5), (48, None, 2), (56, 2)])
def sec_end():
    T = Track(3, 7.5); prog = [Bb, C, D1]; rf = ['-', '-', '-']
    for k, (t, c) in enumerate([(0, [34, 41, 46]), (BAR / 2, [36, 43, 48]), (BAR, [38, 45, 50, 57])]):
        d = BAR / 2 * .92 if k < 2 else 4.5; stab(T, t, c, d, 1); lead(T, [(0, [65, 67, 69][k], d / S16)], t, 1, tpt=True); [T.add(t, dr(x), g) for x, g in (('kick', .9), ('big', .9), ('crash', .6), ('timp', .6))]; k < 2 and [T.add(t + BAR / 4 + i * S16, dr('tom' + str(i % 3)), .7) for i in range(4)]
    T.add(BAR, dr('gong'), .8); pads(T, BAR, D1, 5, .9); g = Track(3, 7.5); guitars(g, 3, [34, 38, 38], ['-', '-', ' '], .8); T.add(0, g.y[:int(BAR * SR)], .4); T.add(BAR, g.y[int(BAR * SR):], .8); T.y = verb(T.y, 3, .35, 4500); return master(T, .12)
OUT = 'assets/sound/colossus'
SECT = {'sleep': (sec_sleep, 12), 'wake': (sec_wake, 0), 'a': (sec_a, 56), 'b': (sec_b, 56), 'c': (sec_c, 56), 'end': (sec_end, 0)}
def make(k):
    f, bars = SECT[k]; y = f(); os.makedirs('/tmp/music', exist_ok=True); L = len(y)
    if bars: y = np.concatenate([y[-SR // 4:], y, y[:SR // 4]])
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_s24le', f'/tmp/music/{k}.wav'], input=y.astype(np.float32).tobytes(), check=True); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'/tmp/music/{k}.wav', '-c:a', 'libmp3lame', '-b:a', '112k', f'/tmp/music/{k}.mp3'], check=True)
    os.makedirs(OUT, exist_ok=True); json.dump({'l': L / SR if bars else 0, 'bar': BAR, 'd': base64.b64encode(open(f'/tmp/music/{k}.mp3', 'rb').read()).decode()}, open(f'{OUT}/{k}.json', 'w')); return k, L / SR, np.sqrt((y ** 2).mean()), np.abs(y).max()
if __name__ == '__main__':
    with ProcessPoolExecutor(4) as ex:
        for r in ex.map(make, sys.argv[2:] or list(SECT)): print(*r)
