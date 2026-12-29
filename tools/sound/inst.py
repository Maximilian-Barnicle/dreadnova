"""real instruments (VSCO 2 CE and VCSL, both CC0): picks the nearest recorded note and re-pitches it"""
import os, re, subprocess, numpy as np
from functools import lru_cache
SR = 48000; PC = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
class Kit:
    def __init__(s, root): s.root = root; s.idx = {}
    @lru_cache(None)
    def wav(s, path):
        p = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout; x = np.frombuffer(p, np.float32).reshape(-1, 2).astype(np.float64); pk = np.abs(x).max() + 1e-9; k = np.argmax(np.abs(x).max(1) > .04 * pk); return x[max(0, k - 200):] / pk
    def notes(s, folder, layer, octave):
        key = (folder, layer, octave)
        if key not in s.idx:
            d = {}
            for f in sorted(os.listdir(f'{s.root}/{folder}')):
                m = re.search(r'_([A-G]#?)(\d)[_.]', f)
                if m and f.endswith('.wav') and re.search(layer, f): d.setdefault(PC[m[1]] + 12 * (int(m[2]) + 1 + octave), []).append(f'{s.root}/{folder}/{f}')
            s.idx[key] = d
        return s.idx[key]
    def note(s, folder, layer, octave, midi, dur, rr=0, atk=0, rel=.08):
        d = s.notes(folder, layer, octave); k = min(d, key=lambda n: abs(n - midi) + (.1 if n > midi else 0)); x = s.wav(d[k][rr % len(d[k])]); r = 2 ** ((midi - k) / 12); n = min(int(dur * SR + rel * SR), int((len(x) - 2) / r)); t = np.arange(n) * r; y = np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1); f = min(n, int(rel * SR)); e = np.ones(n); e[n - f:] = np.linspace(1, 0, f) ** 1.5
        if atk: a = min(n, int(atk * SR)); e[:a] *= np.linspace(0, 1, a)
        return y * e[:, None]
def f0(x):
    x = x[int(.15 * SR):int(.65 * SR)].mean(1); X = np.abs(np.fft.rfft(x * np.hanning(len(x)), 1 << 18)); fr = np.fft.rfftfreq(1 << 18, 1 / SR); best = (0, 0)
    for m in np.arange(22, 100, .1):
        f = 440 * 2 ** ((m - 69) / 12); s = sum(X[int(round(f * h / fr[1]))] / h ** .5 for h in range(1, 9) if f * h < 20000) - .6 * sum(X[int(round(f * (h + .5) / fr[1]))] for h in range(0, 5))
        if s > best[0]: best = (s, m)
    return best[1]
if __name__ == '__main__':
    K = Kit('/tmp/snd/VSCO-2-CE')
    for f, l in [('Brass/Tuba/sus', 'v2'), ('Brass/Tenor Trombone/sus', 'v2'), ('Brass/F Horn/sus', 'v3'), ('Brass/Trumpet/sus', 'v3'), ('Strings/Cello Section/susvib', 'v3'), ('Strings/Cello Section/spic', 'v2'), ('Strings/Violin Section/susVib', 'v2'), ('Strings/Violin Section/Trem', 'v2'), ('Strings/Viola Section/spic', 'v2'), ('Strings/Solo Contrabass/SusNV', 'v3'), ('Strings/Harp', '_m?f'), ('Percussion/Glock', 'med')]:
        d = {}
        for g in sorted(os.listdir(f'{K.root}/{f}')):
            m = re.search(r'_([A-G]#?)(\d)[_.]', g)
            if m and re.search(l, g): d[PC[m[1]] + 12 * (int(m[2]) + 1)] = g
        print(f, [(n, round(f0(K.wav(f'{K.root}/{f}/{d[n]}')) - n, 1)) for n in list(sorted(d))[::max(1, len(d) // 5)]])
