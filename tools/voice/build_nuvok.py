"""Makes the new sounds of Nuvok (assets/sound/voice/nuvok.json). He has no mouth and never says a word: only glassy bends, bubbles and small ringing metal,
the same recipe as his older sounds in tools/sound/build_bank.py. Everything is calculated, no recording is used.
usage: python3 tools/voice/build_nuvok.py [folder for wav files]"""
import sys, os, json, base64, subprocess, tempfile, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 48000; ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
def st(x, pan=0): return np.stack([x * min(1, 1 - pan), x * min(1, 1 + pan)], 1)
def drop(f, d, g=1, seed=0, shake=0, hz=7.5):
    """one syllable: a tone that bends through the pitches f; shake makes it tremble"""
    r = np.random.default_rng(seed); t = np.arange(int(d * SR)) / SR; k = np.linspace(0, 1, len(t)); fr = np.interp(k, np.linspace(0, 1, len(f)), f) * (1 + (.012 + shake) * np.sin(2 * np.pi * hz * t)); ph = 2 * np.pi * np.cumsum(fr) / SR; e = np.minimum(1, t / .012) * np.minimum(1, (d - t) / (d * .45)) ** 1.4
    y = np.sin(ph + 1.5 * e * np.exp(-3 * k) * np.sin(2.76 * ph)) + .28 * np.sin(2.01 * ph) + .13 * np.sin(5.4 * ph) * np.exp(-6 * k); return st(y * e * g * (1 - shake * 4 * (.5 + .5 * np.sin(2 * np.pi * hz * t + 1))), r.uniform(-.3, .3))
def bub(n, span, seed, g=.35):
    r = np.random.default_rng(seed); P = []
    for _ in range(n): d = r.uniform(.03, .09); f = r.uniform(380, 1500); t = np.arange(int(d * SR)) / SR; P.append((r.uniform(0, span), st(np.sin(2 * np.pi * f * (t + 6 * t * t)) * np.exp(-4 * t / d) * np.minimum(1, t / .002) * r.uniform(.3, 1) * g, r.uniform(-.6, .6))))
    return M(*P)
def bell(f, d=1.4, g=.14):
    t = np.arange(int(d * SR)) / SR; return st(sum(np.sin(2 * np.pi * f * k * t) * np.exp(-q * t) * a for k, q, a in ((1, 3.2, 1), (2.76, 5, .5), (5.4, 9, .25))) * np.minimum(1, t / .002) * g)
def M(*p):
    n = max(int(o * SR) + len(x) for o, x in p); y = np.zeros((n, 2))
    for o, x in p: i = int(o * SR); y[i:i + len(x)] += x
    return y
def room(x, dur=1.1, wet=.3, lp=6000, hp=300, seed=3):
    r = np.random.default_rng(seed); n = int(dur * SR); t = np.arange(n) / SR; ir = r.standard_normal((n, 2)) * np.exp(-6.2 * t / dur)[:, None]
    for f, k in ((lp, 'low'), (hp, 'high')): ir = sosfilt(butter(2, f, k, fs=SR, output='sos'), ir, axis=0)
    ir /= np.sqrt((ir ** 2).sum(0)).mean(); return M((0, x), (.012, np.stack([fftconvolve(x[:, c], ir[:, c]) for c in (0, 1)], 1) * wet))
# (start, pitches, length, trembling)
SAY = {
    'scared': [(0, (520, 470, 500), .34, .10), (.36, (560, 480), .22, .12), (.62, (470, 430, 300), .5, .14)],
    'warn':   [(0, (900, 1500), .12, 0), (.2, (900, 1540), .12, 0), (.4, (920, 1620, 1580), .22, 0)],
    'cheer':  [(0, (780, 990), .1, 0), (.1, (990, 1180), .1, 0), (.21, (1180, 1760, 1980), .34, 0)],
    'ouch':   [(0, (1300, 620), .16, 0), (.17, (640, 420, 330), .55, .04)],
    'sad':    [(0, (560, 520, 430), .7, .02), (.75, (430, 400, 290), .9, .03)],
    'wow':    [(0, (420, 700, 1300, 2100), .75, .01), (.72, (2100, 1900, 2250), .4, .03)],
    'bored':  [(0, (430, 400), .16, 0), (.42, (410, 380), .16, 0), (.95, (480, 520, 980), .34, 0)],
}
DB = {'warn': -15, 'sad': -18, 'bored': -20}
def make(m, i):
    q = SAY[m]; p = 1 + .06 * i; x = M(*[(t, drop([f * p for f in fs], d, .8, i * 9 + k, s, 11 if s > .05 else 7.5)) for k, (t, fs, d, s) in enumerate(q)], (0, bub(7 + 2 * len(q), q[-1][0] + .4, len(m) + i)), (q[-1][0], bell(q[-1][1][-1] * p * .5, 1.3, .12))); x = room(x)
    w = int(.08 * SR); e = np.convolve((x ** 2).mean(1), np.ones(w) / w, 'valid').max(); x = x * 10 ** (DB.get(m, -17) / 20) / np.sqrt(e); n = np.where(np.abs(x).max(1) > .0006)[0][-1]; x = x[:n]; x[-960:] *= np.linspace(1, 0, 960)[:, None]; return x
if __name__ == '__main__':
    keep = sys.argv[1] if len(sys.argv) > 1 else tempfile.gettempdir(); os.makedirs(keep, exist_ok=True); out = {}
    for m in SAY:
        L = []
        for i in range(2):
            x = make(m, i); f = f'{keep}/nuvok_{m}{i}'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', f + '.wav'], input=x.astype(np.float32).tobytes(), check=True); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f + '.wav', '-c:a', 'libmp3lame', '-b:a', '96k', f + '.mp3'], check=True); L.append(base64.b64encode(open(f + '.mp3', 'rb').read()).decode()); print(m, i, f'{len(x) / SR:.2f}s peak {np.abs(x).max():.2f}')
        out['b_' + m] = {'l': 0, 'd': L}
    os.makedirs(ROOT + '/assets/sound/voice', exist_ok=True); json.dump(out, open(ROOT + '/assets/sound/voice/nuvok.json', 'w'), separators=(',', ':')); print(os.path.getsize(ROOT + '/assets/sound/voice/nuvok.json') // 1024, 'KB')
