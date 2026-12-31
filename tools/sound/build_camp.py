"""Builds assets/sound/camp.json: the fire, the cloth in the wind and the metal of the base camps. Nothing is recorded: all of it is made here from noise and from the tones of a struck plate.
usage: python3 tools/sound/build_camp.py [folder for listening files]"""
import base64, json, os, subprocess, sys, tempfile
import numpy as np
from scipy.signal import butter, sosfilt
SR = 48000; R = np.random.default_rng(12)
def flt(x, lp=None, hp=None, o=2):
    if lp: x = sosfilt(butter(o, lp, 'low', fs=SR, output='sos'), x, axis=0)
    if hp: x = sosfilt(butter(o, hp, 'high', fs=SR, output='sos'), x, axis=0)
    return x
def ring(x, lp=None, hp=None): """filtered as a ring, so that the end meets the beginning"""; n = len(x) // 2; return flt(np.concatenate([x[-n:], x]), lp, hp)[n:]
def slow(n, hz, lo=0, hi=1): """a soft curve that wanders at about hz times a second and ends where it began"""; k = max(3, round(n / SR * hz)); p = R.random(k); t = np.linspace(0, k, n, endpoint=False); i = t.astype(int); f = t - i; f = f * f * (3 - 2 * f); return lo + (hi - lo) * (p[i] * (1 - f) + p[(i + 1) % k] * f)
def put(y, at, x): i = (int(at) + np.arange(len(x))) % len(y); np.add.at(y, i, x)
def norm(x): return x / (np.abs(x).max() + 1e-9)
def crack(size): """wood that splits: a hard edge, then splinters that follow it closely"""; n = int(SR * (.004 + .030 * size)); t = np.arange(n) / SR; f = 700 + 5200 * R.random() * (1.2 - size); x = norm(flt(R.standard_normal(n), min(f * 2.6, 20000), f * .5)) * np.exp(-t * (900 - 700 * size)); return np.outer(x, np.array([1, 1]) + R.uniform(-.55, .55) * np.array([-1, 1]))
def fire(sec):
    n = sec * SR; y = np.zeros((n, 2)); w = R.standard_normal((n, 2))
    y += norm(ring(w, 210, 45)) * (slow(n, 2.2, .35, 1) * slow(n, .5, .6, 1))[:, None] * .34 # the draught of the flames
    y += norm(ring(R.standard_normal((n, 2)), 1500, 320)) * (slow(n, 5, .1, 1) ** 2)[:, None] * .10 # flames that lick
    y += norm(ring(R.standard_normal((n, 2)), 9000, 3800)) * slow(n, 1.3, .1, .6)[:, None] * .022 # hiss of damp wood
    at = 0
    while at < n:
        at += R.exponential(SR / 13) # crackle comes in bursts
        s = R.random() ** 5; put(y, at, crack(s) * (.05 + .55 * s))
        if s > .45:
            for _ in range(R.integers(3, 9)): put(y, at + R.exponential(SR * .035), crack(R.random() * .25) * .16)
    return y
def cloth(sec):
    n = sec * SR; g = slow(n, .55, .15, 1); y = norm(ring(R.standard_normal((n, 2)), 900, 110)) * (g ** 1.5)[:, None] * .20; at = 0
    while True: # each beat: the sheet fills, then snaps
        at += SR * R.uniform(.13, .46) / (.55 + g[int(at) % n]);
        if at >= n: break
        v = g[int(at) % n]; m = int(SR * R.uniform(.05, .13)); t = np.linspace(0, 1, m); e = t ** .35 * np.exp(-t * R.uniform(4, 7)); b = norm(flt(R.standard_normal(m), 500 + 1700 * v * R.random(), 90)) * e; p = R.uniform(-.35, .35); put(y, at, np.outer(b, [1 - p, 1 + p]) * .62 * v ** 1.6)
        if v > .72 and R.random() < .35: k = int(SR * .02); put(y, at + m * .25, np.outer(norm(flt(R.standard_normal(k), 5200, 1100)) * np.exp(-np.linspace(0, 8, k)), [1, 1]) * .16 * v)
    return y
def tick(f0, seed):
    """a loose sheet that touches its frame: the tones of a plate, high ones fade first"""
    r = np.random.default_rng(seed); n = int(SR * .9); t = np.arange(n) / SR; x = np.zeros((n, 2))
    for a, b in [(1, 1), (1.59, .8), (2.14, .5), (2.65, .55), (2.92, .35), (3.6, .3), (4.23, .22), (5.4, .16), (6.8, .10)]:
        f = f0 * a * r.uniform(.985, 1.015); p = r.uniform(-.4, .4); x += np.outer(np.sin(2 * np.pi * f * t + r.random() * 6) * np.exp(-t * (7 + f / 260)) * b, [1 - p, 1 + p])
    k = int(SR * .006); x[:k] += np.outer(norm(flt(r.standard_normal(k), 7000, 900)) * np.exp(-np.linspace(0, 6, k)), [1, 1]) * 1.4; x = norm(x); y = x.copy()
    for d, g in ((.071 + .02 * r.random(), .34), (.127 + .03 * r.random(), .15)): i = int(d * SR); y[i:] += x[:-i] * g # it bounces twice
    return flt(y, 6500, 180)
def pop():
    n = int(SR * .5); y = np.zeros((n, 2)); put(y, 240, crack(1) * .9); put(y, 240, np.outer(np.sin(2 * np.pi * 120 * np.arange(2400) / SR) * np.exp(-np.arange(2400) / 420), [1, 1]) * .5)
    for _ in range(9): put(y, 900 + min(R.exponential(SR * .07), n - 4000), crack(R.random() * .3) * .3)
    return y
def level(x, db, loop):
    p = (x ** 2).mean(1); w = int(.08 * SR); x = x * 10 ** (db / 20) / np.sqrt(p.mean() if loop else np.convolve(p, np.ones(w) / w, 'valid').max()); a = np.abs(x); x = np.where(a > .53, np.sign(x) * (.53 + .36 * np.tanh((a - .53) / .36)), x)
    if loop: return np.concatenate([x[-SR // 4:], x, x[:SR // 4]])
    f = 960; x[-f:] *= np.linspace(1, 0, f)[:, None]; return x
def mp3(x, name, keep):
    m = f'{keep}/{name}.mp3'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', m], input=x.astype(np.float32).tobytes(), check=True); return base64.b64encode(open(m, 'rb').read()).decode()
if __name__ == '__main__':
    keep = sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp(); os.makedirs(keep, exist_ok=True); out = {}
    for name, x, db, loop in [('c_fire', fire(9), -24, 9), ('c_cloth', cloth(8), -25, 8), ('c_tick1', tick(610, 1), -26, 0), ('c_tick2', tick(840, 2), -27, 0), ('c_tick3', tick(455, 5), -26, 0), ('c_pop', pop(), -23, 0)]:
        x = level(x, db, loop); out[name] = {'l': loop, 'd': [mp3(x, name, keep)]}; print(name, f'{len(x) / SR:.2f} s, loudest {np.abs(x).max():.2f}, {len(out[name]["d"][0]) * 3 // 4096} KB')
        if loop: a = x[SR // 4 - 200:SR // 4 + 200]; b = x[SR // 4 + loop * SR - 200:SR // 4 + loop * SR + 200]; print('   the seam differs by', f'{np.abs(a - b).max():.4f}')
    json.dump(out, open('assets/sound/camp.json', 'w'), separators=(',', ':'))
