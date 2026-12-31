"""The instruments of the island music and the paper it is written on: Ins plays one recorded instrument in tune, Piece holds the layers of a piece."""
import os, sys, numpy as np
from functools import lru_cache
from scipy.signal import butter, fftconvolve, sosfilt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from inst import Kit, SR
SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/snd'; VS, VC = Kit(SRC + '/VSCO-2-CE'), Kit(SRC + '/VCSL')
# ---------- instruments: every recording is brought to the same loudness and exactly into tune
def flt(x, lp=None, hp=None, o=2):
    if lp: x = sosfilt(butter(o, lp, 'low', fs=SR, output='sos'), x, axis=0)
    if hp: x = sosfilt(butter(o, hp, 'high', fs=SR, output='sos'), x, axis=0)
    return x
def raw(kit, path, sec=11):
    """a recording, not kept a second time in the memory"""
    return kit.wav.__wrapped__(kit, path)[:int(sec * SR)]
class Ins:
    def __init__(s, kit, folder, layer='.', octave=12, top=127): s.kit, s.folder, s.layer, s.oct, s.top = kit, folder, layer, octave, top
    @lru_cache(None)
    def one(s, k, i):
        x = raw(s.kit, s.kit.notes(s.folder, s.layer, 0)[k][i]); y = x[int(.12 * SR):int(1.1 * SR)].mean(1); X = np.abs(np.fft.rfft(y * np.hanning(len(y)), 1 << 18)); f = np.fft.rfftfreq(1 << 18, 1 / SR); w = 440 * 2 ** ((k + s.oct - 69) / 12)
        off = []
        for h in (1, 2, 3):
            m = (f > w * h * .965) & (f < w * h * 1.035); j = np.argmax(X * m); off.append((X[j], 12 * np.log2(f[j] / (w * h))))
        c = max(off)[1]; return (x / (np.sqrt((x[:int(1.5 * SR)] ** 2).mean()) * 8 + 1e-9)).astype(np.float32), c if abs(c) < .5 else 0
    def n(s, midi, dur, atk=0, rel=.4, rr=0, swell=0, cents=0):
        """one note; `swell` 0..1 = how much it grows and fades instead of standing still"""
        while midi > s.top: midi -= 12
        D = s.kit.notes(s.folder, s.layer, 0); m = midi - s.oct; k = min(D, key=lambda q: abs(q - m) + (.1 if q > m else 0)); x, c = s.one(k, rr % len(D[k])); r = 2 ** ((m - k - c + cents / 100) / 12); N = min(int((dur + rel) * SR), int((len(x) - 2) / r)); t = np.arange(N) * r; y = np.stack([np.interp(t, np.arange(len(x)), x[:, a]) for a in (0, 1)], 1); e = np.ones(N)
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
