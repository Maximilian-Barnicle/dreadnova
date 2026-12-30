"""Builds assets/sound/bank.json: every effect is layered from CC0 recordings (sources: CREDITS.md).
usage: python3 tools/sound/build_bank.py <folder with the cloned sample packs> [name ...]"""
import sys, os, json, base64, subprocess, numpy as np
from functools import lru_cache
from concurrent.futures import ProcessPoolExecutor
from scipy.signal import butter, sosfilt, fftconvolve
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from inst import Kit
SR = 48000
SRC = sys.argv[1]; ONLY = sys.argv[2:]
FILES = {}
for a, dirs, f in os.walk(SRC):
    dirs[:] = [d for d in dirs if d not in ('.git', '__MACOSX')]
    for x in f:
        if x.lower().endswith(('.wav', '.ogg', '.flac', '.mp3')) and not x.startswith('.'): FILES.setdefault(x, os.path.join(a, x))
USED = set()

@lru_cache(None)
def raw(name):
    USED.add(name); p = subprocess.run(['ffmpeg', '-v', 'error', '-i', FILES[name], '-t', '60', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    x = np.frombuffer(p, np.float32).reshape(-1, 2).astype(np.float64); return x / (np.abs(x).max() + 1e-9)
def S(name, pitch=1, at=0, dur=None, gain=1, lp=None, hp=None, fade=.02, atk=0, trim=True, drive=0, pow=0):
    """one layer: a recording, cut, re-pitched, filtered and shaped"""
    x = raw(name)
    if trim and not at:
        k = np.argmax(np.abs(x).max(1) > .06); x = x[max(0, k - 60):]
    x = x[int(at * SR):]
    if dur: x = x[:int(dur * pitch * SR) + 2]
    if pitch != 1:
        n = int(len(x) / pitch); t = np.arange(n) * pitch
        if pitch > 1: x = flt(x, lp=20000 / pitch)
        x = np.stack([np.interp(t, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
    x = flt(x, lp, hp); x = x / (np.abs(x).max() + 1e-9)
    if drive: x = np.tanh(x * drive) / np.tanh(drive)
    n = len(x); e = np.ones(n); f = min(n, int(fade * SR)); e[n - f:] *= np.linspace(1, 0, f) ** 1.5
    if atk: a = min(n, int(atk * SR)); e[:a] *= np.linspace(0, 1, a) ** 2
    if pow: e *= np.linspace(1, 0, n) ** pow
    return x * e[:, None] * gain
def flt(x, lp=None, hp=None, o=2):
    if lp: x = sosfilt(butter(o, min(lp, SR * .49), 'low', fs=SR, output='sos'), x, axis=0)
    if hp: x = sosfilt(butter(o, hp, 'high', fs=SR, output='sos'), x, axis=0)
    return x
def st(x, pan=0): return np.stack([x * min(1, 1 - pan), x * min(1, 1 + pan)], 1)
def T(f0, f1, dur, gain=1, curve=5, kind='sin', decay=4, atk=.001, pan=0, drive=0):
    """a pure sweep, only for sub bass and plasma colour"""
    t = np.arange(int(dur * SR)) / SR; f = f1 + (f0 - f1) * np.exp(-curve * t / dur); p = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(p) if kind == 'sin' else sum(np.sin(p * k) / k for k in range(1, 9)) * .6
    if drive: y = np.tanh(y * drive)
    y *= np.exp(-decay * t / dur) * np.minimum(1, t / atk) * np.minimum(1, (dur - t) / .01); return st(y * gain, pan)
def N(dur, gain=1, lp=None, hp=None, decay=4, atk=.001, seed=1):
    r = np.random.default_rng(seed); n = int(dur * SR); t = np.arange(n) / SR; x = flt(r.standard_normal((n, 2)), lp, hp); x /= np.abs(x).max()
    return x * (np.exp(-decay * t / dur) * np.minimum(1, t / atk) * np.minimum(1, (dur - t) / .02))[:, None] * gain
def M(*parts):
    """mix (offset seconds, layer) pairs"""
    n = max(int(o * SR) + len(x) for o, x in parts); y = np.zeros((n, 2))
    for o, x in parts: i = int(o * SR); y[i:i + len(x)] += x
    return y
def sat(x, d): return np.tanh(x * d) / np.tanh(d)
def room(x, dur=1.2, wet=.25, lp=3500, hp=150, seed=3, pre=.012):
    """a natural tail: decaying noise as impulse"""
    r = np.random.default_rng(seed); n = int(dur * SR); t = np.arange(n) / SR; ir = flt(r.standard_normal((n, 2)) * np.exp(-6.2 * t / dur)[:, None], lp, hp); ir /= np.sqrt((ir ** 2).sum(0)).mean()
    w = np.stack([fftconvolve(x[:, c], ir[:, c]) for c in (0, 1)], 1); return M((0, x), (pre, w * wet))
def loop(x, length, xf=.6):
    """seamless loop: crossfade the end over the start"""
    n, f = int(length * SR), int(xf * SR); x = x[:n + f]; assert len(x) >= n + f, len(x) / SR; w = np.linspace(0, 1, f)[:, None]; y = x[:n].copy(); y[:f] = x[:f] * np.sqrt(w) + x[n:n + f] * np.sqrt(1 - w); return y
def eq(x, f, g, q=1.0):
    """bell filter, g in dB"""
    from scipy.signal import lfilter
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; a = np.sin(w) / (2 * q); b = [1 + a * A, -2 * np.cos(w), 1 - a * A]; c = [1 + a / A, -2 * np.cos(w), 1 - a / A]; return lfilter(np.array(b) / c[0], np.array(c) / c[0], x, axis=0)

def air(x, g, f=1800):
    """lift everything above f by g dB: the crack and grit that lets a sound cut through music"""
    return x + flt(x, None, f, 1) * (10 ** (g / 20) - 1)

AIR = {'erupt': 8, 'name': 7, 'hush': 6, 'wingsout': 11, 'wingsin': 10, 'u_burst': 13, 'u_blade': 10, 'u_wall': 13, 'u_skyrise': 15, 'u_skyfall': 13, 'u_roar': 10, 'u_skybreak': 6, 'u_drop': 8, 'shot': 8, 'charged': 9, 'starburst': 11, 'ready': 4, 'chargeup': 6, 'boom': 12, 'bigboom': 12, 'slam': 12, 'step': 12, 'nova': 11, 'dronedown': 7, 'roar': 11, 'collapse': 8, 'swing': 9, 'rocket': 5, 'warn': 9, 'servo': 9, 'hurt': 9, 'die': 5, 'landhard': 4, 'land': 4, 'stepsnow': 9, 'stepsuit': 10, 'flip': 9, 'jump': 10, 'timejump': 9, 'novacharge': 10, 'beam': 5, 'beamstart': 5, 'salvo': 7, 'block': 7, 'guardon': 6, 'throwback': 7, 'magnet': 11, 'bloom': 5, 'sawthrow': 10, 'u_rain': 15, 'u_dark': 13, 'doomfire': 10, 'f_land': 9, 'f_leap': 5, 'f_growl': 7, 'f_spot': 6, 'f_die': 5, 'f_home': 5, 'doomrise': 8, 'doom': 5, 'mpop': 8, 'fall': 8, 'waterfall': 8, 'wind': 0}
R = {}
def snd(name, db, n=1, stereo=False, kind='one', length=0):
    def d(fn): R[name] = (fn, db, n, stereo, kind, length); return fn
    return d

# ---------- the Twin Novas: small stars, no guns. Plasma tones for the voice, recordings for the bite ----------
def pz(f0, f1, dur, gain=1, curve=6, decay=4, ratio=1.41, idx=2.4, det=.012, atk=.001, drive=1.4, trem=0):
    """plasma: two voices that rub against each other, left and right, bright at first and darker while they fall"""
    t = np.arange(int(dur * SR)) / SR; e = np.exp(-decay * t / dur) * np.minimum(1, t / atk) * np.minimum(1, (dur - t) / .02) * (1 + (.6 * np.sin(2 * np.pi * trem * t) if trem else 0)); y = []
    for s in (-1, 1): p = 2 * np.pi * np.cumsum((f1 + (f0 - f1) * np.exp(-curve * t / dur)) * (1 + s * det)) / SR; y.append(np.tanh(np.sin(p + idx * np.exp(-3 * t / dur) * np.sin(p * ratio)) * drive))
    return np.stack(y, 1) * e[:, None] * gain
def ting(f, dur, gain): return M(*[(0, T(f * k, f * k * .998, dur / (1 + n * .5), gain / (1 + n), 1, decay=6, pan=[-.3, .3, 0][n])) for n, k in enumerate((1, 2.76, 5.4))])
@snd('shot', -9, 4, True)
def _(i):
    p = [1, .94, 1.06, .89][i]
    x = M((0, S('clink2.wav', 1.5 * p, dur=.05, gain=.30, hp=2500, fade=.03)), (0, pz(2100 * p, 230 * p, .20, .70, 7, 4.5, 1.41, 2.6)), (.002, pz(820 * p, 92 * p, .30, .62, 6, 4, .5, 2.2)), (0, T(240, 50, .22, .85, 7, drive=1.7)),
          (.002, S(f'laserLarge_00{i}.ogg', 1.3 * p, dur=.36, gain=.40, hp=280, fade=.28)), (0, S(['bang_05.ogg', 'bang_02.ogg', 'cannon_05.ogg', 'cannon_03.ogg'][i], p, dur=.20, gain=.42, lp=4200, fade=.15)), (.015, S('blg_energy_field_07.wav', 1.8 * p, dur=.26, gain=.28, fade=.18)), (0, ting(1480 * p, .5, .10)))
    return room(sat(x, 1.6), 1.0, .17, 4600, 240, i)
@snd('shot3', -15, 4)
def _(i): p = [1.05, .97, 1.12, 1][i]; return M((0, pz(2300 * p, 420 * p, .15, .6, 7, 4.5, 1.41, 2)), (0, S(f'laserSmall_00{i}.ogg', p, dur=.22, gain=.4, fade=.1, lp=7000)), (0, S(['shot_01.ogg', 'shot_02.ogg', 'shot_03.ogg', 'shot_01.ogg'][i], 1.25, dur=.10, gain=.35, fade=.07)), (0, T(280, 95, .10, .55)), (0, ting(1970 * p, .3, .07)))
# the great star leaves: a blow, the two voices fall deep down, and it hums away into the distance
@snd('charged', -7, 2, True)
def _(i):
    p = [1, .93][i]
    x = M((0, S('cannon_fire_0.ogg', 1.1 * p, dur=1.3, gain=.85, fade=.8)), (0, pz(1700 * p, 64 * p, .85, .80, 6, 3, 1.5, 3.6)), (0, pz(520 * p, 41 * p, 1.2, .72, 5, 2.6, .5, 2.4)), (0, S('laserLarge_000.ogg', .72 * p, gain=.55, drive=3, fade=.3)), (.01, S('space laser.wav', 1.3 * p, dur=1.7, gain=.36, hp=250, fade=1.2)),
          (0, T(240, 30, .95, .95, 6, drive=2)), (.02, S('crackleelectricityloop.wav', 1.2 * p, dur=1.0, gain=.30, hp=1400, fade=.9, trim=False)), (.10, pz(340 * p, 120 * p, 1.5, .26, 1.6, 2.6, 1.01, 1.4, .02, .08, trem=19)), (0, ting(740 * p, 1.1, .16)))
    return room(sat(x, 1.7), 1.9, .24, 3600, 150, i)
# it arrives: for .085 s it pulls everything in, then it bursts (render/fx.ts, nova)
@snd('starburst', -6, 2, True)
def _(i):
    p = [1, .92][i]; o = .085
    x = M((0, rv(N(o, .7, 7000, 350, 3, seed=5 + i))), (0, rv(pz(900, 120, o, .5, 5, 3))), (o, bang(i, 1.02 * p, 1.05)), (o, pz(2300 * p, 52 * p, .70, .72, 7, 3.4, 1.5, 4)), (o, S('cannon_hit_cannon_0.ogg', .8 * p, dur=1.1, gain=.55, fade=.8)), (o, S('bfh1_glass_breaking_04.ogg', .72 * p, dur=1.0, gain=.30, hp=500, fade=.6)), (o, T(190, 25, 1.25, 1, 6, drive=2.1)),
          (o + .03, S('crackleelectricityloop.wav', .9 * p, dur=1.5, gain=.34, hp=900, fade=1.3, trim=False)), (o + .02, pz(260 * p, 60 * p, 1.6, .32, 2.2, 2.4, .5, 2, .02, .05, trem=13)), (o, ting(587 * p, 1.6, .15)))
    return room(sat(x, 1.8), 2.4, .24, 2900, 100, i)
# full: the claws lock around the star
@snd('ready', -12, 1, True)
def _(i): return room(M((0, S('metal_interaction2.wav', 1.7, dur=.10, gain=.55, fade=.06)), (.045, S('bfh1_metal_hit_05.ogg', 1.25, dur=.20, gain=.7, fade=.14)), (.045, S('cast iron clangs - Marker #12.wav', 1.9, dur=.5, gain=.30, hp=700, fade=.4)), (.05, T(150, 62, .28, .6, 5, drive=1.5)), (.05, S('glock_medium_C6.wav', 1.122, dur=1.0, gain=.34, fade=.7)), (.11, S('glock_medium_G6.wav', 1.122, dur=.9, gain=.22, fade=.7)), (.05, S('forceField_002.ogg', 1.3, dur=.5, gain=.28, fade=.3))), 1.1, .22, 6500, 300, 4)
# the claws spring open and begin to turn
@snd('chargeup', -14, 2)
def _(i): p = [1, 1.08][i]; return M((0, S('metal_interaction2.wav', 1.35 * p, dur=.12, gain=.5, fade=.07)), (.02, S('metal_button_press1.wav', 1.2 * p, gain=.45)), (.02, rv(pz(1150 * p, 190 * p, .34, .55, 4, 2.4, 1.41, 2))), (.05, S('blg_energy_field_12.wav', 1.4 * p, dur=.5, gain=.40, atk=.08, fade=.3)))
# it is pitched up while the star grows, so the ticking claws get faster by themselves
@snd('chargeloop', -19, 1, False, 'loop', 2.0)
def _(i):
    n = int(2.6 * SR); t = np.arange(n) / SR; hum = st(np.tanh((np.sin(2 * np.pi * 110 * t) + .7 * np.sin(2 * np.pi * 165.5 * t) + .5 * np.sin(2 * np.pi * 220.5 * t + 2.2 * np.sin(2 * np.pi * 110 * t)) + .3 * np.sin(2 * np.pi * 440.5 * t)) * .9) * (.75 + .25 * np.sin(2 * np.pi * 8 * t)))
    return loop(M((0, hum * .50), (0, S('charge.wav', 1.6, dur=2.6, gain=.45, hp=120, trim=False)), (0, S('laserbeam.wav', .8, dur=2.6, gain=.30, lp=5000, trim=False)), (0, S('crackleelectricityloop.wav', 1, dur=2.6, gain=.22, hp=1200, trim=False)), *[(k / 16, S('clink2.wav', [1.5, 1.3, 1.4][k % 3], dur=.05, gain=.20, hp=1500, fade=.03)) for k in range(41)]), 2.0, .5)
@snd('bounce', -11, 3)
def _(i): p = [1, 1.09, .94][i]; return M((0, S('laserRetro_00%d.ogg' % i, .7 * p, dur=.4, gain=.55, fade=.2)), (0, S('bang_07.ogg', 1.2 * p, dur=.25, gain=.7, fade=.18)), (.01, S('blg_energy_field_07.wav', 1.5 * p, dur=.35, gain=.4, fade=.2)), (0, T(120, 260, .16, .5)))
@snd('overheat', -13, 1, True)
def _(i): return M((0, S('powerdown.wav', 1.25, dur=1.3, gain=.6, fade=.5)), (0, S('launch.wav', 1.5, at=1.0, dur=1.6, gain=.55, hp=1400, fade=1.4, trim=False)), (.02, S('metal_button_press1.wav', .8, gain=.7)), (.9, S('metal_interaction2.wav', 1, gain=.45)))
@snd('dry', -18, 2)
def _(i): return M((0, S(f'metal_button_press{i+1}.wav', 1.2, dur=.2, gain=.8, fade=.1)), (.01, S('clink2.wav', .8, gain=.2)))
@snd('hitmark', -15, 3)
def _(i): return M((0, S(['clink1_0.wav', 'clink2.wav', 'clink3.wav'][i], 1.25, dur=.12, gain=.6, fade=.08)), (0, S(['bfh1_hit_08.ogg', 'bfh1_metal_hit_04.ogg', 'bfh1_metal_hit_05.ogg'][i], 1, dur=.14, gain=.8, fade=.08)))
@snd('hitworld', -19, 4)
def _(i): return M((0, S(['bfh1_rock_hit_01.ogg', 'bfh1_rock_falling_02.ogg', 'bfh1_rock_breaking_01.ogg', 'bfh1_rock_falling_08.ogg'][i], .9, dur=.3, gain=.8, fade=.2)), (0, S('spark.wav', .7, dur=.12, gain=.2)), (0, S('bang_08.ogg', 1.6, dur=.12, gain=.4, fade=.08)))
@snd('ping', -17, 5)
def _(i): return M((0, S(f'cast iron clangs - Marker #{[3, 7, 12, 19, 27][i]}.wav', [1.2, 1.05, 1.35, .95, 1.15][i], dur=.45, gain=.6, hp=500, fade=.35)), (0, S('shot_02.ogg', 1.3, dur=.07, gain=.5, hp=1500)))
@snd('armor', -13, 4)
def _(i): return M((0, S(f'dull_metal_collision_0{i+2}_44k_32bit_stereo.wav', .95, dur=.4, gain=.8, fade=.25)), (0, S(f'bfh1_metal_hit_0{i+2}.ogg', .8, dur=.3, gain=.6, fade=.2)), (0, S('spark.wav', 1, gain=.3)))
@snd('crit', -10, 3, True)
def _(i): return room(M((0, S(['impactcrunch01.mp3.flac', 'impactcrunch03.mp3.flac', 'impactcrunch04.mp3.flac'][i], 1.05, dur=.6, gain=.8, fade=.3)), (0, S(f'cast iron clangs - Marker #{[5, 15, 24][i]}.wav', .75, dur=.7, gain=.6, fade=.5)), (0, S('bfh1_glass_breaking_04.ogg', 1.1, dur=.5, gain=.4, fade=.3)), (0, S('bang_04.ogg', .9, dur=.35, gain=.8, fade=.25)), (0, T(200, 60, .18, .6))), .7, .15, 5000, 300, i)
# ---------- explosions ----------
def bang(i, low, big):
    a, b, c = [('Chunky Explosion.mp3', 'cannon_hit_0.ogg', 'explosionCrunch_000.ogg'), ('explosion1_0.ogg', 'cannon_fire_0.ogg', 'explosionCrunch_002.ogg'), ('mechanical_explosion.wav', 'cannon_hit_0.ogg', 'explosionCrunch_003.ogg'), ('fw_04.ogg', 'cannon_04.ogg', 'explosionCrunch_004.ogg')][i % 4]
    return M((0, S(['cannon_01.ogg', 'bang_06.ogg', 'cannon_02.ogg', 'bang_01.ogg'][i % 4], .9, dur=.5, gain=.9, fade=.3)), (.005, S(a, low, dur=2.2 * big, gain=.8, fade=1.4 * big)), (.01, S(b, low * .9, dur=2.4 * big, gain=.65, fade=1.6 * big)), (0, S(c, low * .9, gain=.55, fade=.4)),
             (0, S('Black Powder.wav', .6, dur=.3, hp=1500, gain=.4, fade=.2)), (0, T(130, 28, .9 * big, .85, 6, drive=1.8)), (.14, S(f'bfh1_falling_0{[1, 4, 5, 7][i % 4]}.ogg', .7, gain=.3, fade=.6)), (.32, S(f'bfh1_rock_falling_0{[1, 3, 9, 5][i % 4]}.ogg', .75, gain=.2, fade=.4)))
@snd('boom', -8, 4, True)
def _(i): return room(sat(bang(i, 1, 1), 2.0), 1.6, .18, 2600, 90, i)
@snd('bigboom', -6, 3, True)
def _(i): return room(sat(M((0, bang(i, .72, 1.5)), (0, S('explosion1.wav', .7, gain=.8, fade=.5)), (.05, S('NenadSimic - Muffled Distant Explosion.wav', .9, dur=3, gain=.6, fade=2)), (.4, S('bfh1_metal_falling_01.ogg', .6, gain=.3)), (.75, S('bfh1_metal_falling_02.ogg', .55, gain=.22))), 2.4), 2.6, .22, 2200, 70, i)
@snd('farboom', -13, 2, True)
def _(i): return M((0, S('NenadSimic - Muffled Distant Explosion.wav', .85 + .2 * i, dur=4, gain=.8, fade=2.5)), (.02, S('explosion_somewhere_far.mp3', .9 + .15 * i, gain=.6, fade=1)))
@snd('dronedown', -11, 2, True)
def _(i): return M((0, bang(2 + i, 1.25, .7)), (.05, S('powerdown.wav', 1.6, gain=.45, dur=1, fade=.5)), (.1, S('crackleelectricityloop.wav', 1, gain=.3)))
@snd('splinter', -13, 3)
def _(i): return M((0, S(f'bfh1_wood_breaking_0{i+1}.ogg', .8, gain=.7)), (0, S(['35', 'bfh1_breaking_01.ogg', 'bfh1_breaking_02.ogg'][i] if i else 'bfh1_breaking_03.ogg', .85, gain=.8)), (0, S(['bfh1_wood_hit_01.ogg', 'bfh1_wood_hit_02.ogg', 'bfh1_wood_hit_03.ogg'][i], .85, gain=.9)), (.07, S('bfh1_wood_falling_0%d.ogg' % (i % 2 + 1), .9, gain=.4)), (.16, S('bfh1_wood_falling_01.ogg', 1.2, gain=.3)))
@snd('rocket', -14, 3, True)
def _(i): p = [1, 1.12, .92][i]; return M((0, S('launch.wav', 1.4 * p, at=1.85, dur=1.4, gain=.6, atk=.03, fade=1.1, trim=False)), (0, S('fw_02.ogg', .7 * p, dur=.9, gain=.45, fade=.5)), (0, S('rocket_01.ogg', 1.3 * p, dur=1.2, gain=.7, fade=.7)), (0, S('cannon_04.ogg', 1.2 * p, dur=.25, gain=.7, fade=.15)))
# ---------- Colossus Nine ----------
@snd('step', -8, 4, True)
def _(i):
    p = [.82, .9, .76, .86][i]
    x = M((0, S('stomp.flac', p, gain=.9, drive=1.5, fade=.2)), (0, S('cannon_hit_0.ogg', p * 1.1, dur=1.1, gain=.6, fade=.8, hp=60)), (0, S(f'dull_metal_collision_{[3, 6, 9, 12][i]:02d}_44k_32bit_stereo.wav', p * .62, gain=.85, fade=.3)), (.015, S(['Anvil', 'cast iron clangs - Marker #10.wav', 'cast iron clangs - Marker #22.wav', 'cast iron clangs - Marker #30.wav'][i] if i else 'cast iron clangs - Marker #1.wav', .34 * p / .8, dur=.9, gain=.42, fade=.7)),
          (.03, S('impactcrunch05.mp3.flac', .7, at=.3, gain=.35)), (.05, S('gravel.ogg', .7, gain=.42)), (.1, S(f'bfh1_rock_falling_0{[1, 3, 9, 1][i]}.ogg', .6, gain=.25, fade=.4)), (0, T(95, 34, .5, .7, 5, drive=1.5)))
    return room(eq(sat(x, 2), 420, 3, .7), 1.2, .15, 2600, 120, i)
@snd('slam', -6, 3, True)
def _(i):
    x = M((0, S('cannon_hit_cannon_0.ogg', .72 + i * .06, dur=2.4, gain=.9, fade=1.4)), (0, S('cannon_hit_0.ogg', .8, dur=2.2, gain=.8, fade=1.4)), (0, S(f'dull_metal_collision_{[1, 7, 13][i]:02d}_44k_32bit_stereo.wav', .45, gain=.9, fade=.5)), (0, S('explosion1.wav', .8, gain=.75, fade=.5)), (0, S(['impactcrunch01.mp3.flac', 'impactcrunch03.mp3.flac', 'impactcrunch05.mp3.flac'][i], .62, gain=.6)), (.12, S('bfh1_rock_breaking_01.ogg', .5, gain=.42)), (.3, S('bfh1_rock_falling_09.ogg', .5, gain=.3)), (.55, S('bfh1_rock_falling_03.ogg', .55, gain=.22)), (0, T(110, 26, 1.1, .9, 6, drive=2)))
    return room(sat(x, 2.2), 2.0, .2, 2400, 90, i)
@snd('servo', -15, 4, True)
def _(i): return M((0, S('fan_interval.wav', [.7, .9, .6, .8][i], at=.3, dur=.9, gain=.6, atk=.12, fade=.25, trim=False)), (0, S(f'blg_a_robo_0{[1, 3, 5, 6][i]}.wav', [.55, .6, .5, .65][i], gain=.55, atk=.03, fade=.15)), (0, S(f'dull_metal_collision_{[4, 8, 11, 14][i]:02d}_44k_32bit_stereo.wav', .7, dur=.5, gain=.55, fade=.3)), (.72, S(f'dull_metal_collision_{[5, 10, 2, 7][i]:02d}_44k_32bit_stereo.wav', .85, dur=.4, gain=.4, fade=.2)), (.05, S('launch.wav', 2, at=.4, dur=.5, gain=.16, hp=2500, atk=.05, fade=.4, trim=False)))
def horn(f, dur, p): return S(f, p, dur=dur, drive=3.5, atk=.08, fade=dur * .5)
@snd('roar', -5, 3, True)
def _(i):
    p = [1, .92, 1.06][i]; tb = [x for x in sorted(FILES) if 'tuba' in x.lower() and 'sus' in x.lower() and x.endswith('.wav')]; tr = [x for x in sorted(FILES) if 'trombone' in x.lower() and 'sus' in x.lower() and x.endswith('.wav')]
    x = M((0, S('monster_roar.wav', .92 * p, dur=4.2, gain=1, drive=2.5, fade=2)), (0, S('monster_roar.wav', .61 * p, dur=4.4, gain=.7, drive=2, fade=2)), (0, S('steamboat_engine.wav', 1.7 * p, dur=3.2, gain=.4, drive=2, atk=.2, fade=1.8, trim=False)))
    if tb and tr:
        x = M((0, x), (.02, horn(tb[0], 3.4, .75 * p) * .55), (.02, horn(tb[0], 3.4, .795 * p) * .5), (.05, horn(tr[0], 3.2, .5 * p) * .5), (.05, horn(tr[0], 3.0, .75 * p) * .42), (.08, horn(tr[0], 3.0, 1.06 * p) * .3))
    x = M((0, x), (0, S(f'rapid_clangs_01_44k_32bit_stereo.wav', .45, dur=2.5, gain=.28, fade=1.5)), (.1, S('chargestart.wav', .7, dur=2.6, gain=.18, hp=900, fade=1.5)), (0, T(70, 30, 2.6, .55, 2, decay=2, atk=.1, drive=2)))
    return room(eq(sat(x, 1.8), 900, 3, .6), 3.0, .3, 3000, 110, i)
@snd('beamcharge', -11, 1, True)
def _(i):
    n = 2.0; x = M((0, S('doomsday_laser_cannon_short.wav', 1, dur=2.0, gain=.7, atk=.6, fade=.03, trim=False)), (0, S('ROBOTIC_Transformation_Sweep_03_Up_stereo.wav', 1.1, dur=2.0, gain=.55, atk=.4, fade=.03)), (0, S('blg_beam_02.wav', .24, at=.47, dur=2.0, gain=.75, atk=.6, fade=.03)), (.6, S('crackleelectricityloop.wav', .7, gain=.18)), (1.1, S('crackleelectricityloop.wav', .9, gain=.25)), (1.5, S('crackleelectricityloop.wav', 1.1, gain=.35)))
    t = np.arange(int(n * SR)) / SR; f = 70 * 14 ** (t / n); y = np.sin(2 * np.pi * np.cumsum(f) / SR + 2.2 * np.sin(2 * np.pi * np.cumsum(f * 1.503) / SR)) * (t / n) ** 1.6 * .4; return M((0, x[:int(n * SR)]), (0, st(y)))
@snd('beam', -7, 1, True, 'loop', 2.0)
def _(i): return loop(sat(M((0, S('Beam.ogg', .5, dur=2.6, gain=.55, trim=False)), (0, S('Beam.ogg', .755, dur=2.6, gain=.45, trim=False)), (0, S('laserbeam.wav', .7, dur=2.6, gain=.42, trim=False)), (0, S('thrusterFire_000.ogg', .9, dur=2.6, gain=.75, trim=False)), (0, S('spaceEngineLow_002.ogg', .8, dur=2.6, gain=.6, trim=False)), (0, S('electricity' if 0 else 'snaploop.wav', .8, dur=2.6, gain=.22, trim=False))), 2.4), 2.0, .5)
@snd('beamstart', -6, 1, True)
def _(i): return room(sat(M((0, S('space laser.wav', .85, dur=2.6, gain=.7, fade=1.8)), (0, S('laserLarge_000.ogg', .45, gain=.9, drive=3)), (0, S('22 Magnum.wav', .5, dur=.4, gain=.6, hp=700, fade=.3)), (0, S('cannon_fire_0.ogg', .8, dur=1.8, gain=.8, fade=1)), (0, T(260, 30, .9, .8, 6, drive=2))), 2), 2, .2, 3000, 100)
@snd('nova', -4, 1, True)
def _(i): return room(sat(M((0, bang(0, .5, 2.4)), (0, S('Chunky Explosion.mp3', .5, gain=.9, fade=3)), (0, S('doomsday_laser_cannon_short.wav', .7, at=1.95, dur=2, gain=.8, fade=1)), (0, S('space laser.wav', .5, dur=5, gain=.5, fade=4)), (.1, S('cannon_hit_wall_0.ogg', .6, dur=3.5, gain=.5, fade=2)), (0, T(180, 20, 3, 1, 6, drive=2))), 2.4), 4, .3, 2400, 60)
@snd('novacharge', -10, 1, True)
def _(i): return M((0, S('warp engine engage_0.wav', 1.6, dur=2.6, gain=.8, atk=.4, fade=.05, trim=False)), (0, S('charge.wav', 1.3, dur=2.6, gain=.45, atk=1, fade=.05, trim=False)), (0, S('blg_beam_02.wav', .19, at=.47, dur=2.6, gain=.6, atk=1, fade=.05)))
@snd('warn', -8, 2, True)
def _(i): return room(M((0, S('Anvil' if 0 else 'blg_warning_alarm_02.wav', .5 + i * .08, gain=.6, drive=2, fade=.2)), (0, S('cast iron clangs - Marker #14.wav', .5, dur=.9, gain=.6, fade=.6)), (0, S('dull_metal_collision_05_44k_32bit_stereo.wav', .8, gain=.7))), 1, .2, 4000, 300)
@snd('swing', -12, 3, True)
def _(i): p = [.42, .5, .36][i]; return M((0, S(f'swosh-{[3, 12, 27][i]:02d}.flac', p, gain=.9, fade=.2)), (.02, S(f'swish-{[1, 5, 9][i]}.wav', p * .9, gain=.6, fade=.2)), (0, S('blg_alien_starship_flyby_04.wav', .8, dur=1.2, gain=.55, fade=.5, atk=.1)))
@snd('machine', -20, 1, True, 'loop', 5.0)
def _(i): return loop(M((0, S('steamboat_engine.wav', .8, dur=5.8, gain=.8, trim=False)), (0, S('loop_machine_02.ogg', .5, dur=5.8, gain=.35, trim=False)), (0, S('spaceEngineLow_002.ogg', .6, dur=5.8, gain=.4, trim=False))), 5.0, .8)
@snd('collapse', -5, 1, True)
def _(i): return room(sat(M((0, S('powerdown.wav', .42, gain=.7, fade=1)), (0, S('MachinePowerOff.ogg', .5, gain=.4)), (.3, S('cannon_hit_cannon_0.ogg', .6, gain=.7, fade=1)), (.9, bang(1, .7, 1.4) * .9), (1.7, bang(2, .6, 1.6)), (2.5, S('cannon_hit_wall_0.ogg', .6, gain=.7)), (2.6, S('dull_metal_collision_01_44k_32bit_stereo.wav', .35, gain=.8)), (3.1, S('bfh1_metal_falling_01.ogg', .5, gain=.4)), (3.5, S('bfh1_metal_falling_02.ogg', .6, gain=.35)), (4.0, S('bfh1_metal_falling_01.ogg', .7, gain=.25))), 1.8), 2.6, .22, 2600, 80)
# ---------- movement ----------
@snd('stepgrass', -24, 5)
def _(i): return M((0, S(['Fantozzi-SandL1.flac', 'Fantozzi-SandR1.flac', 'Fantozzi-SandL3.flac', 'Fantozzi-SandR2.flac', 'Fantozzi-SandR3.flac'][i], .8, gain=.5, lp=5200, fade=.1)), (0, S(f'leaves0{i % 2 + 1}.ogg', 1 + i * .04, gain=.5, fade=.1)), (0, S(f'0{i % 3 + 3}-footstep.ogg', .9, gain=.6)))
@snd('steprock', -22, 5)
def _(i): return M((0, S(['Fantozzi-StoneL1.flac', 'Fantozzi-StoneR1.flac', 'Fantozzi-StoneL2.flac', 'Fantozzi-StoneR2.flac', 'Fantozzi-StoneL3.flac'][i], .92, gain=.8, lp=7000, fade=.1)), (0, S(f'0{i % 3 + 4}-footstep.ogg', 1, gain=.5)))
@snd('stepsnow', -23, 5)
def _(i): return S(f'Corsica_S-Walking_on_snow_covered_gravel_{[1, 4, 8, 12, 16][i]:02d}.flac', .95, dur=.42, gain=.9, fade=.12, lp=8000)
@snd('stepwet', -22, 4)
def _(i): return M((0, S(['water_splash-05.flac', 'water_splash-04.flac', 'water_splash-05.flac', 'water_splash-04.flac'][i], [.55, .6, .65, .5][i], dur=.35, gain=.7, fade=.2, lp=6500)), (0, S('mud02.ogg', .8 + .08 * i, gain=.5)))
@snd('stepsuit', -27, 4)
def _(i): return S(f'metal_steps_{[2, 7, 13, 19][i]:02d}.wav', .95, dur=.35, gain=.8, hp=300, lp=6000, fade=.15)
@snd('land', -15, 3)
def _(i): return M((0, S('qubodupImpactStone.flac', .8 + .06 * i, gain=.8)), (0, S(['Fantozzi-SandR3.flac', 'Fantozzi-SandL1.flac', 'Fantozzi-SandR1.flac'][i], .6, gain=.6, lp=5000)), (.01, S(f'step_lth{[1, 2, 4][i]}.ogg', .8, gain=.4)))
@snd('landhard', -11, 2, True)
def _(i): return M((0, S('stomp.flac', 1.2, gain=.8, fade=.2)), (0, S('qubodupImpactStone.flac', .65, gain=.8)), (0, S(f'dull_metal_collision_0{i+3}_44k_32bit_stereo.wav', 1, dur=.4, gain=.4, fade=.3)), (.03, S('gravel.ogg', .85, gain=.6)), (.08, S('bfh1_rock_falling_01.ogg', .8, gain=.25)))
@snd('jump', -20, 4)
def _(i): return M((0, S(f'swish-{[2, 6, 8, 11][i]}.wav', .8, gain=.6, fade=.1)), (0, S(f'step_cloth{i+1}.ogg', .95, gain=.8)), (0, S(f'step_lth{[1, 2, 4, 1][i]}.ogg', 1, gain=.4)))
@snd('flip', -17, 4, True)
def _(i): return M((0, S(f'swosh-{[5, 14, 22, 31][i]:02d}.flac', .7, gain=.8, fade=.15)), (.16, S(f'swosh-{[8, 17, 25, 35][i]:02d}.flac', .8, gain=.5, fade=.15)), (.02, S(f'step_cloth{i+1}.ogg', .8, gain=.45)))
@snd('kick', -12, 3)
def _(i): return M((0, S('qubodupImpactMeat02.flac', .9 + .07 * i, gain=.8)), (0, S('qubodupImpactMetal.flac', .8, gain=.5)), (0, S(f'swish-{i+1}.wav', .9, gain=.3)), (0, T(160, 55, .15, .6)))
@snd('dash', -10, 2, True)
def _(i): return M((0, S('launch.wav', 1.9, at=1.3, dur=.7, gain=.7, fade=.6, trim=False)), (0, S('blg_alien_starship_flyby_08.wav', 1.5, dur=.7, gain=.7, fade=.4)), (0, S('cannon_04.ogg', 1.1, dur=.35, gain=.7, fade=.25)), (.02, S('swosh-19.flac', .5, gain=.6)), (0, T(80, 240, .25, .4, 3)))
@snd('wingsout', -11, 2, True)
def _(i):
    p = [1, 1.07][i]; ticks = [(.05 + k * .045, S(f'metal_button_press{k % 2 + 1}.wav', 1.25 + .09 * k, gain=.34)) for k in range(6)]
    return room(M((0, S('swosh-19.flac', .55 * p, gain=.7)), (0, drop((240 * p, 520 * p, 1150 * p), .45, .55)), (.03, S('step_cloth2.ogg', .5, gain=.9)), (.14, S('wind woosh loop.ogg', 1.3 * p, dur=.9, gain=.8, atk=.12, fade=.6, trim=False)), (.24, S('step_cloth4.ogg', .42, gain=1.1)), (.24, T(150, 62, .3, .7)), (.2, gl(76 + 2 * i, 1.2, .18)), *ticks), .9, .22, 6500, 60)
@snd('wingsin', -16, 2, True)
def _(i): return room(M((0, S('step_cloth3.ogg', .6 + .08 * i, gain=.9)), (0, S(f'swosh-{[14, 22][i]}.flac', .8, gain=.6)), (.05, drop((900, 420, 210), .3, .5)), (.12, S('metal_button_press1.wav', .9, gain=.4))), .7, .2, 6000, 90)
@snd('slide', -20, 1, False, 'loop', 1.6)
def _(i):
    p = [(k * .16, S(f'Fantozzi-{["SandL1", "SandR1", "SandL2", "SandR3", "SandL3", "StoneR2"][k % 6]}.flac', .7 + .05 * (k % 3), dur=.4, gain=.7, atk=.1, fade=.2, lp=6000)) for k in range(16)]; return loop(M(*p)[int(.2 * SR):], 1.6, .4)
@snd('ride', -17, 1, True, 'loop', 9.0)
def _(i): return loop(M((0, S('park_ambience_river.wav', 1.55, at=20, dur=10.2, gain=.9, hp=300, trim=False)), (0, S('launch.wav', .75, at=2.0, dur=10.2, gain=.40, hp=700, trim=False)), (0, S('blg_energy_field_05.wav', .62, dur=10.2, gain=.16, lp=900, trim=False))), 9, 1.2)
@snd('spray', -17, 1, True, 'loop', 6.0)
def _(i): return loop(M((0, S('park_ambience_river.wav', 2.3, at=8, dur=7.2, gain=.8, hp=900, trim=False)), (0, S('launch.wav', 1.4, at=2.0, dur=7.2, gain=.5, hp=1800, trim=False))), 6, 1.0)
@snd('switch', -14, 2, True)
def _(i): return M((0, S('metal_interaction2.wav', 1.1 - i * .15, gain=.6)), (0, S(f'swosh-{[21, 9][i]:02d}.flac', .8, gain=.6)), (.06, S(f'blg_a_robo_0{[4, 7][i]}.wav', 1.5, dur=.3, gain=.35, fade=.15)), (.2, S('metal_button_press2.wav', 1.1, gain=.4)))
@snd('suitup', -9, 1, True)
def _(i):
    p = [(.1 + k * .27, S(f'dull_metal_collision_{k % 13 + 1:02d}_44k_32bit_stereo.wav', 1.1 + .03 * k, dur=.35, gain=.45, fade=.25)) for k in range(10)] + [(.12 + k * .27, S(f'metal_button_press{k % 2 + 1}.wav', 1, gain=.4)) for k in range(10)]
    return room(M((0, S('ROBOTIC_Transformation_Sweep_03_Up_stereo.wav', 1, gain=.8, fade=.3)), (.2, S('shipyard.select.wav', 1.4, gain=.3)), (2.7, S('blg_energy_field_05.wav', 1, gain=.6)), (2.9, S('powerup.wav', .8, gain=.6, fade=.6)), (2.9, S('cannon_fire_0.ogg', .9, dur=1.3, gain=.5, fade=.9)), *p), 1.6, .18, 4500, 200)
@snd('hurt', -8, 2, True)
def _(i): return M((0, S('qubodupImpactMeat01.flac', .7, gain=.6)), (0, S('stomp.flac', 1.1 - .1 * i, gain=.9, drive=2)), (0, S('shieldhit.wav', .9, gain=.6, fade=.5)), (0, S('crackleelectricityloop.wav', 1, gain=.35, dur=.35, fade=.3)), (0, S('dull_metal_collision_06_44k_32bit_stereo.wav', .8, gain=.5)))
@snd('die', -8, 1, True)
def _(i): return room(M((0, S('powerdown.wav', .6, gain=.8, fade=1)), (0, S('stomp.flac', .7, gain=.8, drive=2)), (.05, S('deathboom.wav', 1, at=.3, dur=3, gain=.8, fade=2))), 2, .2, 1800, 80)
@snd('splash', -14, 3, True)
def _(i): return M((0, S('water_splash-01.flac', [.6, .7, .5][i], gain=.8, fade=.3)), (0, S('water_splash-04.flac', [.45, .5, .4][i], dur=.8, gain=.7, fade=.5)), (0, S('wave_03_cc0-18363__jasinski__alkaibeach.flac', 1.3, dur=1.2, gain=.3, fade=.9)), (0, T(130, 55, .22, .5)))
# ---------- the island ----------
@snd('wind', -20, 1, True, 'loop', 14.0)
def _(i): return loop(M((0, S('wind1.wav', 1, at=5, dur=15.6, gain=.7, trim=False, lp=2500)), (0, S('wind5.wav', .6, at=5, dur=15.6, gain=.7, trim=False, lp=1200))), 14, 1.5)
@snd('gust', -18, 1, True, 'loop', 5.0)
def _(i): return loop(M((0, S('wind woosh loop.ogg', 1, dur=5.9, gain=.7, trim=False)), (0, S('park_ambience_wind.wav', 1, at=26, dur=5.9, gain=.35, hp=60, trim=False))), 5.0, .8)
@snd('waterfall', -16, 1, True, 'loop', 9.0)
def _(i): return loop(M((0, S('park_ambience_river.wav', .62, at=8, dur=10.2, gain=.6, trim=False)), (0, S('park_ambience_river.wav', .33, at=20, dur=10.2, gain=.6, trim=False)), (0, S('launch.wav', .28, at=2.0, dur=10.2, gain=.35, lp=1500, trim=False))), 9, 1.2)
@snd('river', -20, 1, True, 'loop', 9.0)
def _(i): return loop(S('park_ambience_river.wav', 1, at=30, dur=10.2, trim=False), 9, 1.2)
@snd('forest', -24, 1, True, 'loop', 16.0)
def _(i): return loop(S('amb_morning.wav', 1, at=12, dur=17.6, trim=False, hp=200), 16, 1.6)
@snd('bird', -24, 6)
def _(i): return S(f'Forest Birds {[1, 3, 5, 7, 9, 10][i]}.wav', 1, dur=2.4, gain=.8, fade=.5, hp=700)
@snd('sea', -20, 1, True, 'loop', 12.0)
def _(i):
    L = ['wave_01_cc0-18363__jasinski__alkaibeach.flac', 'wave_04_cc0-18363__jasinski__alkaibeach.flac', 'wave_02_cc0-11505__transitking__wavesound.flac', 'wave_02_cc0-18363__jasinski__alkaibeach.flac', 'wave_03_cc0-11505__transitking__wavesound.flac']
    return loop(M(*[(k * 1.7, S(L[k % 5], .7, gain=.8, atk=.6, fade=1.5)) for k in range(9)])[SR:], 12, 1.4)
# ---------- under water ----------
@snd('sunk', -19, 1, True, 'loop', 11.0)
def _(i): return loop(M((0, S('blg_background_water_pipes_01.wav', .5, dur=12.4, gain=.5, lp=700, trim=False)) if raw('blg_background_water_pipes_01.wav').shape[0] > SR * 6.4 else (0, N(12.4, .4, 400, None, 0, .1, 4)), (0, S('park_ambience_river.wav', .30, at=8, dur=12.4, gain=.7, lp=420, trim=False)), (0, S('launch.wav', .22, at=2.0, dur=12.4, gain=.35, lp=240, trim=False)), *[(1.1 + k * 2.6, S('bubble_0%d.ogg' % (k % 3 + 1), .45 + .07 * k, gain=.16, lp=1600)) for k in range(4)]), 11, 1.3)
@snd('vent', -20, 1, False, 'loop', 6.0)
def _(i): return loop(M(*[(k * 3.4, S('loop_bubbles_1.ogg', .85, dur=4.4, gain=.7, atk=.5, fade=.9, trim=False)) for k in range(3)], *[(k * 5.2, S('loop_bubbles_02.ogg', .7, dur=6.4, gain=.6, atk=.7, fade=1, trim=False)) for k in range(2)])[SR:], 6, 1)
@snd('plunge', -11, 2, True)
def _(i): return room(M((0, S(['splash_01.ogg', 'splash_05.ogg'][i], .62, gain=.7, fade=.4)), (0, S('water_splash-01.flac', .42, gain=.8, fade=.5, lp=3000)), (.10, S('loop_bubbles_1.ogg', 1.1, dur=1.5, gain=.8, atk=.05, fade=1.1, trim=False)), (.05, T(120, 38, .7, .8)), (.2, bub(22, .9, 40 + i, .35))), 1.2, .25, 1400, 60)
@snd('emerge', -12, 2, True)
def _(i): return M((0, S(['splash_04.ogg', 'splash_01.ogg'][i], .9, gain=.8, fade=.4)), (.02, S('water_splash-04.flac', .8, gain=.7, fade=.3)), (.12, S('loop_rain.ogg', 1.1, at=1 + i, dur=1.2, gain=.35, atk=.08, fade=1.0, trim=False)))
@snd('stroke', -23, 4, True)
def _(i): return M((0, S('water_splash-0%d.flac' % [1, 4, 5, 2][i], [.34, .40, .33, .37][i], dur=.75, gain=.7, atk=.10, fade=.5, lp=900)), (.1, bub(5, .4, 60 + i, .16)))
@snd('jetburst', -11, 2, True)
def _(i): return room(M((0, S('swosh-19.flac', .5, gain=.6, lp=1800)), (0, S('loop_bubbles_1.ogg', 1.5, at=.4 + i, dur=.9, gain=.9, fade=.7, trim=False)), (0, T(210, 46, .4, .8)), (0, S('launch.wav', 1.2, dur=.6, gain=.5, lp=1200, fade=.4))), .9, .2, 1500, 60)
@snd('breathe', -18, 2, True)
def _(i): return M((0, bub(18, .5, 80 + i, .4)), (0, S('loop_bubbles_02.ogg', 1.3, at=1 + i, dur=.7, gain=.5, atk=.05, fade=.4, trim=False)), (.05, S('breath.ogg', .9, dur=.8, gain=.35, lp=2600, fade=.3)))
# ---------- waking up on the beach: first inside his own head, then outside ----------
@snd('d_heart', -15)
def _(i): th = lambda f, g: M((0, T(f, f * .5, .17, g * .55, 5, decay=3.4, atk=.006)), (0, T(f * 2.3, f * 1.3, .15, g * .85, 5, decay=3.6, atk=.005)), (0, T(f * 4.6, f * 2.5, .12, g * .5, 5, decay=4, atk=.004)), (.003, N(.09, g * .30, 1100, 260, 5, .004, 3))); return M((0, th(86, 1)), (.25, th(70, .68)))
@snd('d_wave', -21, 2, True)
def _(i): return M((0, S(['wave_02_cc0-18363__jasinski__alkaibeach.flac', 'wave_03_cc0-18363__jasinski__alkaibeach.flac'][i], .80, dur=2.8, gain=.8, atk=.8, fade=1.6, trim=False)), (.55, S('water_splash-04.flac', .42, dur=.9, gain=.22, atk=.12, fade=.6, lp=5200)), (.9, S('loop_rain.ogg', .7, at=1 + i, dur=1.7, gain=.10, atk=.4, fade=1.2, hp=900, trim=False)))
@snd('d_breath', -19)
def _(i): return M((0, S('breath.ogg', .92, gain=.9, hp=180, atk=.03, fade=.2)), (.05, S('cloth2.ogg', .7, gain=.14, lp=3000)))
@snd('d_claw', -20, 1, True)
def _(i): return M(*[(k * .045, st(S(n, .62 + .07 * k, gain=.5, lp=7500, hp=260, atk=.05, fade=.14).mean(1), .1)) for k, n in enumerate(['Fantozzi-SandL1.flac', 'Fantozzi-SandR1.flac', 'Fantozzi-SandL3.flac', 'Fantozzi-SandR2.flac'])], (.10, S('gravel.ogg', 1.5, dur=.35, gain=.25, hp=700, atk=.05, fade=.2)))
@snd('d_cough', -14, 3)
def _(i): return M((0, S(['cough_01.ogg', 'cough_02.ogg', 'cough_03.ogg'][i], [.95, .97, .94][i], gain=.9, hp=110, fade=.05)), (0, S('cloth%d.ogg' % (i + 1), .85, gain=.12)))
@snd('d_push', -20, 1, True)
def _(i): return M((0, S('cloth1.ogg', .72, gain=.5)), (.04, S('Fantozzi-SandR3.flac', .55, gain=.6, lp=6000, atk=.03, fade=.15)), (.12, S('water_splash-04.flac', .62, dur=1.2, gain=.35, atk=.08, fade=.8, lp=6000)), (.45, S('Fantozzi-SandL3.flac', .7, gain=.35, lp=6000, fade=.12)), (.5, S('loop_rain.ogg', 1.2, at=2, dur=.9, gain=.12, atk=.1, fade=.7, hp=700, trim=False)))
@snd('d_shake', -18, 1, True)
def _(i): return M(*[(k * .135, st(S('cloth%d.ogg' % (k % 4 + 1), 1.35 - .05 * k, dur=.16, gain=.5 - .06 * k, fade=.08).mean(1), [-.3, .3][k % 2])) for k in range(6)], (.05, S('loop_rain.ogg', 1.4, at=1, dur=.9, gain=.45, atk=.06, fade=.6, hp=500, trim=False)), (.02, S('swish-6.wav', 1.1, gain=.12)), (.27, S('swish-2.wav', 1.2, gain=.10)))
# ---------- Undertow: whale song, water and glass; much of it runs backwards ----------
def rv(x): return x[::-1].copy()
def whale(f, dur, gain=1, bend=.5, seed=1, buzz=.25):
    """a gliding call through a huge throat: a rough tone, its octave and two resonances"""
    n = int(dur * SR); t = np.arange(n) / SR; r = np.random.default_rng(seed); k = np.interp(t / dur, np.linspace(0, 1, 7), 1 + bend * np.array([-.5, .1, .55, .3, .6, 0, -.7]) * r.uniform(.7, 1.2, 7)); fr = f * k * (1 + .012 * np.sin(2 * np.pi * 5.3 * t) * (t / dur)); ph = 2 * np.pi * np.cumsum(fr) / SR
    x = np.sin(ph) + .55 * np.sin(2 * ph + .4) + .32 * np.sin(3 * ph + 1) + .2 * np.sin(4.02 * ph) + .12 * np.sin(6.01 * ph); x *= 1 + buzz * np.sign(np.sin(2 * np.pi * np.cumsum(23 + 14 * k) / SR)) * np.sin(np.pi * t / dur); x = np.tanh(x * 1.5); e = np.sin(np.pi * np.minimum(1, t / dur)) ** .6; return st(x * e * gain * .5)
@snd('u_roar', -5, 2, True)
def _(i):
    p = [1, .9][i]; x = M((0, whale(96 * p, 3.6, 1, .5, i)), (.05, whale(193 * p, 3.2, .7, .7, 4 + i)), (.1, whale(612 * p, 2.4, .30, .8, 8 + i, .1)), (.25, S('roar_0%d.ogg' % (i + 1), .55, dur=3, gain=.9, drive=2, fade=1.4)), (0, S('monster_roar.wav', .5 * p, dur=3.6, gain=.6, drive=2, fade=1.6)), (0, S('waterflow.mp3', .6, dur=3.4, gain=.35, atk=.4, fade=1.6, trim=False)), (0, T(62, 34, 2.8, .6, 2, decay=2, atk=.1, drive=2)))
    return room(eq(sat(x, 1.7), 1100, 3, .6), 3.6, .38, 3600, 70, i)
# ---------- the Stalker: animal throats, dry blades, stone claws ----------
@snd('f_spot', -6, 2, True)
def _(i):
    p = [1, .88][i]; x = M((0, S(f'roar_0{i + 2}.ogg', .72 * p, dur=2.4, gain=1, drive=2.5, fade=1)), (.03, S('scream_01.ogg', .55 * p, dur=2.0, gain=.45, drive=2, fade=1)), (0, whale(240 * p, 1.9, .35, .8, 31 + i, .5)), (0, S('monster_roar.wav', .95 * p, dur=2.2, gain=.6, drive=2, fade=1)), (0, S('fan_interval.wav', 1.6, at=.3, dur=.5, gain=.18, atk=.05, fade=.3, trim=False)))
    return room(eq(sat(x, 1.8), 2300, 4, .7), 2.2, .28, 4200, 90, i)
@snd('f_growl', -13, 3)
def _(i): return room(M((0, S(['monster_02.ogg', 'monster_05.ogg', 'troll_02.ogg'][i], [.62, .55, .7][i], dur=1.8, gain=1, drive=2, fade=.6)), (.1, S('snore.ogg', .6, dur=1.4, gain=.35, atk=.1, fade=.5, trim=False))), 1, .14, 3500, 90, i)
@snd('f_windup', -9, 3)
def _(i): return room(M((0, S(['monster_04.ogg', 'monster_07.ogg', 'roar_01.ogg'][i], [1.05, .95, 1.2][i], dur=.6, gain=.7, drive=2, fade=.2)), (0, S('rapid_clangs_01_44k_32bit_stereo.wav', 1.3, dur=.5, gain=.3, hp=1500, fade=.3)), (0, T(260, 1300, .5, .30, -2.4, decay=.2, atk=.25, drive=2)), (0, T(268, 1360, .5, .22, -2.4, decay=.2, atk=.25, drive=2))), .7, .16, 5500, 200, i)
@snd('f_leap', -9, 2)
def _(i): return room(M((0, S(f'swosh-{[7, 14][i]:02d}.flac', .55, gain=1)), (0, S(['scream_02.ogg', 'roar_03.ogg'][i], [.9, 1.15][i], dur=.9, gain=.7, drive=2, fade=.4)), (0, S('explosion1_0.ogg', 1.6, dur=.3, gain=.3, lp=900, fade=.2))), .9, .16, 5000, 120, i)
@snd('f_land', -7, 2, True)
def _(i): return room(M((0, S(['cannon_03.ogg', 'cannon_05.ogg'][i], .62, dur=.5, gain=.8, lp=2400, fade=.35)), (0, T(120, 34, .4, .9, 6, drive=2)), (.01, S('Black Powder.wav', .7, at=.3, dur=.5, gain=.22, hp=900, fade=.4)), (.02, S(['hurt_03.ogg', 'grunt_04.ogg'][i], .7, dur=.5, gain=.3, fade=.2))), .8, .15, 3500, 70, i)
@snd('f_slash', -8, 3, True)
def _(i): return room(M((0, S(f'swosh-{[3, 12, 7][i]:02d}.flac', [.95, .85, .75][i], gain=1)), (.03, S(f'dull_metal_collision_{[4, 8, 11][i]:02d}_44k_32bit_stereo.wav', 2.1, dur=.6, gain=.30, hp=2200, fade=.5)), (0, S(['monster_04.ogg', 'grunt_05.ogg', 'roar_03.ogg'][i], 1.1, dur=.45, gain=.45, drive=2, fade=.2))), .9, .18, 6500, 180, i)
@snd('f_howl', -6, 1, True)
def _(i): return room(eq(sat(M((0, whale(330, 2.1, .8, .9, 41, .35)), (.03, whale(498, 1.9, .4, .9, 42, .3)), (0, S('scream_01.ogg', .75, dur=2, gain=.6, drive=2, fade=.9)), (0, S('roar_02.ogg', .6, dur=2.2, gain=.6, drive=2, fade=1))), 1.6), 1900, 4, .7), 2.8, .36, 4600, 120)
@snd('f_volley', -8, 1, True)
def _(i): return room(M(*[(k * .035, S(f'dull_metal_collision_{[5, 10, 2, 7][k % 4]:02d}_44k_32bit_stereo.wav', 1.6 + k * .12, dur=.35, gain=.30, hp=900, fade=.25)) for k in range(9)], (0, S('launch.wav', 1.3, dur=1.0, gain=.7, fade=.6)), (0, S('laserLarge_002.ogg', .8, dur=.8, gain=.35, fade=.5))), 1.6, .25, 5200, 150)
@snd('f_mark', -13, 2)
def _(i): return room(M((0, T(2600 + 300 * i, 700, .74, .35, 1.6, decay=-.6, atk=.2)), (0, T(2610 + 300 * i, 690, .74, .25, 1.6, decay=-.6, atk=.2)), (0, S('fan_interval.wav', 2.1, at=.3, dur=.7, gain=.4, hp=1500, atk=.4, fade=.05, trim=False))), .5, .15, 6000, 400, i)
@snd('f_blade', -8, 4)
def _(i): return room(M((0, S(f'dull_metal_collision_{[4, 8, 11, 14][i]:02d}_44k_32bit_stereo.wav', [1.5, 1.35, 1.65, 1.45][i], dur=.7, gain=.6, fade=.5)), (0, S('Unkown.wav', .8, dur=.15, gain=.5, fade=.1)), (0, T(180, 50, .2, .6, 6, drive=2)), (.02, S('Black Powder.wav', 1, at=.3, dur=.35, gain=.25, hp=1200, fade=.3))), .8, .16, 5500, 120, i)
@snd('f_home', -11, 2)
def _(i): return room(M((0, S(f'swosh-{[14, 3][i]:02d}.flac', .7, gain=.8)), (0, S('laserLarge_000.ogg', .9, dur=.5, gain=.3, atk=.1, fade=.3)), (0, T(300, 1500, .5, .25, -2, decay=.4, atk=.2))), .6, .16, 6000, 250, i)
@snd('f_stun', -7, 2, True)
def _(i): return room(M((0, S(['hurt_02.ogg', 'hurt_05.ogg'][i], .62, dur=1.3, gain=1, drive=2, fade=.6)), (0, S('dull_metal_collision_02_44k_32bit_stereo.wav', 1.2, dur=.8, gain=.55, fade=.6)), (.05, T(900, 240, .8, .25, 3, atk=.01))), 1.2, .2, 4800, 120, i)
@snd('f_die', -7, 2, True)
def _(i): return room(sat(M((0, S(['scream_02.ogg', 'monster_06.ogg'][i], .55, dur=2.2, gain=1, drive=2, fade=1.2)), (0, whale(210 - 30 * i, 2.0, .5, -.7, 51 + i, .4)), (.2, S('Black Powder.wav', .6, at=.35, dur=1.6, gain=.3, hp=1500, fade=1.3)), *[(.15 + k * .11, S(f'dull_metal_collision_{[4, 8, 11, 14, 5, 10][k]:02d}_44k_32bit_stereo.wav', 1.9 + k * .15, dur=.5, gain=.16, hp=1500, fade=.4)) for k in range(6)]), 1.4), 2.2, .3, 4500, 100, i)
@snd('u_song', -10, 2, True)
def _(i): return room(M((0, whale([310, 262][i], 2.6, .8, .55, 11 + i, .06)), (.5, whale([466, 392][i], 2.1, .4, .6, 14 + i, .04)), (.2, rv(gl(76, 2.0, .35)))), 3.8, .6, 5000, 120)
@snd('u_rain', -11, 1, True)
def _(i): return room(M((0, rv(S('loop_rain.ogg', .8, at=1, dur=6.5, gain=.8, atk=2.5, fade=.6, trim=False))), (0, whale(140, 1.8, .7, .6, 21)), *[(.5 + k * .16, rv(drop((420 + 60 * (k * 7 % 9), 620 + 60 * (k * 7 % 9)), .35, .3))) for k in range(34)]), 2.6, .35, 7000, 90)
@snd('u_blade', -8, 4, True)
def _(i): p = [1, 1.1, .9, 1.04][i]; return room(M((0, rv(S('wave_0%d_cc0-18363__jasinski__alkaibeach.flac' % (i % 4 + 1), 1.8 * p, dur=.7, gain=.7, fade=.3))), (.12, S(f'swosh-{[5, 14, 22, 31][i]:02d}.flac', .6 * p, gain=.9)), (.2, S('water_splash-0%d.flac' % [1, 4, 5, 2][i], .55 * p, gain=.8, dur=1.2, fade=.8)), (.18, T(170, 48, .5, .6))), 1.4, .25, 5000, 70)
@snd('u_burst', -5, 3, True)
def _(i): p = [1, .9, 1.08][i]; return room(sat(M((0, S('splash_%02d.ogg' % [1, 5, 9][i], .5 * p, gain=.9, fade=.6)), (0, S('water_splash-01.flac', .33 * p, gain=.9, fade=1)), (.05, S('water_splash-04.flac', .42 * p, gain=.7, fade=.9)), (0, S('wave_03_cc0-18363__jasinski__alkaibeach.flac', .7 * p, dur=3, gain=.6, fade=2)), (0, T(95, 32, 1.1, 1.0, decay=3, drive=1.5)), (.35, S('loop_rain.ogg', .8, at=1 + i, dur=2.2, gain=.4, atk=.3, fade=1.7, trim=False))), 1.4), 2.4, .3, 3600, 60, i)
@snd('u_drop', -15, 3, True)
def _(i): return room(M((0, S('splash_%02d.ogg' % [4, 7, 11][i], .7, gain=.8, fade=.3)), (0, T(210, 80, .2, .4))), 1.2, .2, 5000, 100)
@snd('u_shard', -14, 4)
def _(i): return room(M((0, S(f'bfh1_glass_breaking_0{i + 1}.ogg', 1.35, dur=.5, gain=.8, hp=700, fade=.3)), (0, drop((900 + 170 * i, 1800), .25, .4)), (0, T(320, 120, .09, .4))), .8, .2, 8000, 300)
@snd('u_pearl', -5, 1, True)
def _(i): return room(sat(M((0, S('bfh1_glass_breaking_05.ogg', .55, gain=1, fade=.6)), (.03, S('bfh1_glass_breaking_02.ogg', .8, gain=.7, fade=.5)), (.1, S('bfh1_glass_falling_02.ogg', .7, gain=.6, fade=.6)), (0, gl(88, 2.4, .6)), (0, gl(83, 2.4, .4)), (0, T(140, 36, 1.0, 1)), (.05, whale(420, 1.7, .7, -.7, 31, .2))), 1.5), 2.6, .4, 7000, 70)
@snd('u_mirror', -8, 1, True)
def _(i): z = M((0, gl(81, 2, .5)), (.12, gl(80, 2, .5)), (.24, gl(76, 2, .5)), (.3, whale(233, 1.6, .4, .3, 41, .1))); return room(M((0, rv(z)), (1.9, z * .8)), 3, .5, 6000, 120)
@snd('u_dark', -13, 3)
def _(i): return room(M((0, rv(S(['laserSmall_000.ogg', 'laserSmall_001.ogg', 'laserSmall_002.ogg'][i], .6, dur=.3, gain=.7))), (.12, S('water_splash-04.flac', 1.2, dur=.25, gain=.5, fade=.2)), (.1, T(240, 90, .15, .5))), .8, .2, 4000, 90)
@snd('u_wall', -6, 1, True)
def _(i): return room(sat(M((0, S('wave_01_cc0-18363__jasinski__alkaibeach.flac', .5, dur=5.5, gain=1, atk=.6, fade=2.6)), (.2, S('waterflow.mp3', .5, dur=5.5, gain=.6, atk=1, fade=2.5, trim=False)), (0, whale(74, 3.0, .7, .5, 51)), (0, T(40, 58, 3.5, .7, 1, decay=1, atk=1, drive=1.5))), 1.3), 2.6, .3, 3500, 50)
@snd('u_skyrise', -4, 1, True)
def _(i): return room(sat(M((0, rv(S('wave_02_cc0-18363__jasinski__alkaibeach.flac', .42, dur=5.4, gain=1, fade=3.5))), (0, S('waterflow.mp3', .42, dur=6, gain=.7, atk=2.5, fade=1.6, trim=False)), (.2, whale(58, 4.6, .9, .7, 61)), (.8, whale(233, 3.6, .5, .9, 62, .1)), (0, T(30, 92, 5, .8, 1, decay=.4, atk=2, drive=2)), (3.0, rv(S('explosion1.wav', .5, gain=.6, fade=1)))), 1.4), 4, .4, 3000, 45)
@snd('u_skyfall', -3, 1, True)
def _(i): return room(sat(M((0, bang(0, .5, 1.6) * .8), (0, S('water_splash-01.flac', .22, gain=1, fade=2)), (.05, S('splash_01.ogg', .3, gain=.9, fade=1.4)), (0, S('wave_03_cc0-18363__jasinski__alkaibeach.flac', .4, dur=6, gain=1, fade=3)), (0, T(70, 24, 2.6, 1.2, decay=2, drive=2)), (.4, S('loop_rain.ogg', .6, at=1, dur=5, gain=.6, atk=.4, fade=3, trim=False))), 1.8), 4, .4, 2800, 45)
@snd('u_skybreak', -5, 1, True)
def _(i): return room(sat(M((0, rv(gl(83, .7, .8))), (.55, S('bfh1_glass_breaking_06.ogg', .5, gain=.9, fade=.6)), (.55, S('water_splash-01.flac', .3, gain=1, fade=1.4)), (.55, T(150, 34, 1.4, 1)), (.6, gl(88, 3, .5)), (.72, gl(92, 3, .5)), (.84, gl(95, 3, .5)), (1.0, S('loop_rain.ogg', .9, at=2, dur=4, gain=.5, atk=.6, fade=3, trim=False)), (.6, whale(330, 2.4, .7, -.9, 71, .2))), 1.4), 3.6, .45, 7000, 60)
@snd('u_gold', -9, 1, True)
def _(i): return room(M((0, gl(88, 1.4, .8)), (0, gl(95, 1.4, .5)), (0, drop((1050, 1062), .6, .4))), 1.6, .35, 9000, 300)
@snd('u_die', -5, 1, True)
def _(i): return room(M((0, whale(196, 4.6, 1, -.8, 81, .15)), (.6, whale(294, 4.0, .6, -.7, 82, .08)), (1.4, whale(98, 4.4, .8, -.6, 83, .2)), (0, S('wave_02_cc0-18363__jasinski__alkaibeach.flac', .6, dur=6, gain=.5, fade=3)), (2.4, gl(76, 3, .4)), (2.9, gl(83, 3, .35)), (3.4, gl(88, 3, .3))), 4.5, .55, 5000, 50)
# ---------- interface ----------
@snd('ui', -22, 3)
def _(i): return M((0, S(f'metal_button_press{i % 2 + 1}.wav', 1.5, dur=.12, gain=.6, fade=.08)), (0, S(f'clink{i+1}.wav' if i else 'clink1_0.wav', 1.1, gain=.25)))
@snd('timejump', -9, 1, True)
def _(i): x = M((0, S('warp engine engage_0.wav', 2.2, dur=3, gain=.8, fade=1)), (.3, S('space laser.wav', .9, dur=2.5, gain=.4, fade=1.5))); return M((0, x[::-1][-int(1.2 * SR):] * np.linspace(0, 1, min(len(x), int(1.2 * SR)))[:, None]), (1.15, x))

# ---------- real instruments ----------
VS, VC = Kit(SRC + '/VSCO-2-CE'), Kit(SRC + '/VCSL')
def hp(m, d=2.5, g=1): return VS.note('Strings/Harp', '_m', 0, m, d, rel=.8) * g
def gl(m, d=2.5, g=1): return VS.note('Percussion/Glock', 'med', 1, m, d, rel=.8) * g
@snd('checkpoint', -17, 1, True)
def _(i): return room(M(*[(k * .075, hp(n, 2.2, .7)) for k, n in enumerate([50, 57, 62, 66, 69, 74])], (.36, gl(86, 2, .35)), (.45, gl(90, 2, .22)), (0, VS.note('Strings/Cello Section/susvib', 'v1', 1, 50, 2.2, atk=.4, rel=1.2) * .35), (0, VS.note('Strings/Violin Section/susVib', 'v1', 1, 66, 2.2, atk=.5, rel=1.2) * .3)), 2.2, .3, 6000, 200)
@snd('win', -11, 1, True)
def _(i):
    B = lambda f, l, n, d, g: VS.note(f, l, 1, n, d, rel=.9, atk=.02) * g; P = []
    for t, d, ch in [(0, .42, (50, 57, 62)), (.45, .22, (50, 57, 62)), (.68, 1.0, (53, 60, 65)), (1.75, 4.2, (50, 57, 62, 66))]:
        P += [(t, B('Brass/Trumpet/sus', 'v3', ch[-1] + 12, d, .5)), (t, B('Brass/F Horn/sus', 'v3', ch[1], d, .6)), (t, B('Brass/F Horn/sus', 'v3', ch[2], d, .55)), (t, B('Brass/Tenor Trombone/sus', 'v2', ch[0], d, .6)), (t, B('Brass/Tuba/sus', 'v2', ch[0] - 12, d, .6))]
    tm = VS.root + '/Percussion/Timpani/'; T1 = VS.wav(tm + 'Timpani2_Hit_v4_rr1_Sum.wav'); P += [(t, T1[:int(2.5 * SR)] * .7) for t in (0, .45, .68, 1.75)] + [(1.75, VC.wav(VC.root + '/Idiophones/Struck Idiophones/Clash Cymbals 2/cymbal_crash2_fff1.wav')[:4 * SR] * .55), (.25, VC.wav(VC.root + '/Idiophones/Struck Idiophones/Suspended Cymbal 1/susCymb1_cresc_1.5s.wav')[:int(1.55 * SR)] * .5)]
    return room(M(*P), 2.8, .3, 5000, 120)
# the buddy: liquid metal has no mouth, so he speaks in glassy bends, bubbles and small ringing metal
def drop(f, d, g=1, seed=0):
    r = np.random.default_rng(seed); t = np.arange(int(d * SR)) / SR; k = np.linspace(0, 1, len(t)); fr = np.interp(k, np.linspace(0, 1, len(f)), f) * (1 + .012 * np.sin(2 * np.pi * 7.5 * t)); ph = 2 * np.pi * np.cumsum(fr) / SR; e = np.minimum(1, t / .012) * np.minimum(1, (d - t) / (d * .45)) ** 1.4
    y = np.sin(ph + 1.5 * e * np.exp(-3 * k) * np.sin(2.76 * ph)) + .28 * np.sin(2.01 * ph) + .13 * np.sin(5.4 * ph) * np.exp(-6 * k); return st(y * e * g, r.uniform(-.3, .3))
def bub(n, span, seed, g=.35):
    r = np.random.default_rng(seed); P = []
    for _ in range(n): d = r.uniform(.03, .09); f = r.uniform(380, 1500); t = np.arange(int(d * SR)) / SR; P.append((r.uniform(0, span), st(np.sin(2 * np.pi * f * (t + 6 * t * t)) * np.exp(-4 * t / d) * np.minimum(1, t / .002) * r.uniform(.3, 1) * g, r.uniform(-.6, .6))))
    return M(*P)
# ---------- the swarm, the shield and the final blow ----------
@snd('salvo', -9, 2, True)
def _(i):
    P = [(k * .036 + .006 * (k % 3), S(['rocket_01.ogg', 'fw_02.ogg', 'cannon_04.ogg'][k % 3], [1.5, .9, 1.6][k % 3] * (1 + .05 * ((k * 7 + i) % 5 - 2)), dur=.5, gain=.5 - .012 * k, fade=.35)) for k in range(16)]
    return room(sat(M((0, S('metal_interaction2.wav', .6, gain=.6)), *P, (.05, S('launch.wav', 1.3 + .1 * i, at=1.7, dur=1.5, gain=.6, atk=.05, fade=1.1, trim=False))), 1.5), 1.4, .2, 5000, 180, i)
@snd('swarm', -17, 1, True, 'loop', 3.0)
def _(i): return loop(M((0, S('thrusterFire_000.ogg', 1.5, dur=3.7, gain=.5, trim=False, hp=300)), (0, S('launch.wav', 1.8, at=1.0, dur=1.9, gain=.45, trim=False, hp=500)), (1.7, S('launch.wav', 1.65, at=1.2, dur=2.1, gain=.45, atk=.2, trim=False, hp=500)), (0, S('spaceEngineLow_002.ogg', 1.9, dur=2.5, gain=.35, trim=False)), (2.0, S('spaceEngineLow_002.ogg', 1.8, dur=1.8, gain=.35, atk=.4, trim=False))), 3.0, .6)
@snd('mpop', -13, 5)
def _(i): return M((0, S(f'explosionCrunch_00{i % 5}.ogg', 1.5 + .08 * i, dur=.45, gain=.7, fade=.3)), (0, S(['bang_05.ogg', 'bang_07.ogg', 'bang_08.ogg', 'bang_02.ogg', 'bang_04.ogg'][i], 1.35, dur=.22, gain=.7, fade=.15)), (0, T(220, 60, .16, .5)))
@snd('guardon', -13, 2, True)
def _(i): return room(M((0, drop((240, 520, 480), .34, .6, i)), (0, bub(14, .22, 30 + i, .5)), (0, S('water_splash-04.flac', .75 + .1 * i, dur=.35, gain=.5, fade=.25)), (.02, S('blg_energy_field_07.wav', .9, dur=.5, gain=.5, fade=.35)), (.05, S('metal_button_press1.wav', .6, gain=.35))), .9, .2, 6000, 200, i)
@snd('block', -12, 5, True)
def _(i): return M((0, S('water_splash-05.flac', [.42, .5, .46, .54, .38][i], dur=.3, gain=.6, fade=.2, lp=5000)), (0, S(f'dull_metal_collision_0{i + 2}_44k_32bit_stereo.wav', 1.25, dur=.28, gain=.55, fade=.2)), (0, S('shieldhit.wav', 1.2 + .1 * i, dur=.35, gain=.55, fade=.25)), (0, T(180 + 15 * i, 70, .16, .6)), (.02, drop((330 + 40 * i, 250), .2, .25, i)))
@snd('parry', -7, 2, True)
def _(i):
    r = [1, .94][i]; ring = M(*[(0, st(np.sin(2 * np.pi * f * r * np.arange(int(1.8 * SR)) / SR) * np.exp(-d * np.arange(int(1.8 * SR)) / SR) * g)) for f, d, g in ((1175, 2.6, .5), (1762, 3.4, .32), (2637, 4.6, .24), (3951, 7, .16), (588, 3, .3))])
    return room(M((0, S(f'cast iron clangs - Marker #{[7, 19][i]}.wav', 1.5, dur=.7, gain=.8, fade=.5)), (0, ring * .6), (0, S('22 Magnum.wav', 1.1, dur=.2, hp=1200, gain=.6, fade=.15)), (0, S('space laser.wav', 1.8, dur=.9, gain=.4, fade=.7)), (0, T(160, 40, .4, .8, 6, drive=2)), (.02, S('swosh-19.flac', .7, gain=.5))), 1.8, .3, 8000, 200, i)
@snd('guardbreak', -8, 1, True)
def _(i): return room(M((0, S('bfh1_glass_breaking_04.ogg', .7, gain=.8, fade=.3)), (0, S('water_splash-01.flac', .7, gain=.8, fade=.3)), (0, S('powerdown.wav', 1.3, dur=1.1, gain=.5, fade=.6)), (0, S('cannon_04.ogg', .8, dur=.4, gain=.7, fade=.3)), (.05, drop((700, 420, 210), .7, .5, 2))), 1.2, .25, 5000, 150)
@snd('throwback', -8, 2, True)
def _(i): return room(M((0, S('swosh-19.flac', .55, gain=.8)), (0, S('launch.wav', 1.7, at=1.4, dur=.9, gain=.6, fade=.7, trim=False)), (0, drop((300, 700, 1500), .4, .5, i)), (0, S('cannon_04.ogg', .95, dur=.4, gain=.8, fade=.3)), (.02, S('blg_alien_starship_flyby_08.wav', 1.3 - .1 * i, dur=.9, gain=.7, fade=.5))), 1.2, .22, 5000, 150, i)
@snd('sawthrow', -9, 2, True)
def _(i): return room(M((0, S(f'swosh-{[3, 12][i]:02d}.flac', .45, gain=.8)), (0, S('rapid_clangs_01_44k_32bit_stereo.wav', 1.6, dur=.9, gain=.4, fade=.6)), (.05, S('spark.wav', .5, gain=.6)), (0, S('laserbeam.wav', 1.4, dur=.9, gain=.45, atk=.05, fade=.6, trim=False))), 1, .2, 5000, 200, i)
@snd('sawloop', -14, 1, True, 'loop', 1.5)
def _(i): return loop(M((0, S('rapid_clangs_01_44k_32bit_stereo.wav', 1.9, dur=1.2, gain=.35, atk=.05, trim=False)), (1.0, S('rapid_clangs_01_44k_32bit_stereo.wav', 1.8, dur=1.2, gain=.35, atk=.1, trim=False)), (0, S('fan_interval.wav', 1.8, at=.3, dur=1.0, gain=.6, trim=False)), (.9, S('fan_interval.wav', 1.8, at=.3, dur=1.2, gain=.6, atk=.1, trim=False)), (0, S('snaploop.wav', 1.4, dur=2.1, gain=.35, trim=False))), 1.5, .4)
@snd('sawhit', -10, 3, True)
def _(i): return room(M((0, S(f'cast iron clangs - Marker #{[4, 11, 26][i]}.wav', 1.1, dur=.6, gain=.7, fade=.4)), (0, S('spark.wav', .8, gain=.7)), (0, S('impactcrunch03.mp3.flac', 1.2, dur=.3, gain=.6, fade=.2))), 1, .2, 5000, 250, i)
@snd('magnet', -8, 1, True)
def _(i): return room(M((0, S('blg_beam_02.wav', .22, at=.47, dur=2.4, gain=.8, atk=.4, fade=.5)), (0, S('spaceEngineLow_002.ogg', .5, dur=2.6, gain=.7, atk=.3, fade=.8, trim=False)), (.3, S('bfh1_metal_falling_01.ogg', .7, gain=.4)), (.7, S('bfh1_metal_falling_02.ogg', .8, gain=.45)), (1.2, S('rapid_clangs_01_44k_32bit_stereo.wav', .7, dur=1.4, gain=.35, fade=.8)), (.1, S('crackleelectricityloop.wav', .8, gain=.35)), (0, T(48, 90, 2.4, .5, 2, decay=1.5, atk=.2, drive=1.5))), 1.6, .25, 3500, 100)
@snd('bloom', -12, 3, True)
def _(i): p = [1, 1.12, .9][i]; return M((0, S('blg_energy_field_05.wav', .8 * p, dur=.8, gain=.6, fade=.5)), (0, S('laserLarge_002.ogg', .6 * p, dur=.6, gain=.5, fade=.4)), (0, S('thrusterFire_000.ogg', 1.2 * p, dur=.5, gain=.4, atk=.04, fade=.3)), (0, T(140 * p, 50, .4, .5)))
@snd('bell', -8, 1, True)
def _(i):
    t = np.arange(int(4.5 * SR)) / SR; b = sum(np.sin(2 * np.pi * 98 * r * t + p) * np.exp(-d * t) * g for r, d, g, p in ((.5, .5, .5, 0), (1, .7, .7, 1), (1.19, .9, .45, 2), (1.5, 1.1, .35, 0), (2, 1.0, .5, 1), (2.74, 1.9, .3, 0), (3.76, 2.8, .22, 2), (5.4, 4.2, .15, 1)))
    return room(M((0, st(b * np.minimum(1, t / .002) * .6)), (0, S('cast iron clangs - Marker #1.wav', .45, dur=1.6, gain=.5, fade=1.2)), (0, S('cannon_hit_0.ogg', .6, dur=1, gain=.4, fade=.7))), 4, .4, 3000, 60)
@snd('doom', -7, 1, True)
def _(i):
    n = 9.4; t = np.arange(int(n * SR)) / SR; k = t / n; f = 55 * 2 ** (k * 2.6); ph = 2 * np.pi * np.cumsum(f) / SR; y = sum(np.sin(ph * r + 1.4 * k * np.sin(ph * r * .501)) * g for r, g in ((1, .5), (1.498, .3), (2.01, .25), (2.99, .16))) * (.06 + k ** 1.8) * .5
    beats, x = [], 0
    while x < n: beats.append((x, S('stomp.flac', .55, dur=.6, gain=.55 + .4 * x / n, drive=2, fade=.3))); x += max(.22, .95 * (1 - x / n) ** .6)
    x = M((0, st(y)), (0, S('warp engine engage_0.wav', .42, dur=9.2, gain=.7, atk=3, fade=.05, trim=False)), (3, S('doomsday_laser_cannon_short.wav', .32, dur=6.2, gain=.6, atk=2, fade=.05, trim=False)), (7.4, S('beam' if 0 else 'charge.wav', 1.3, dur=1.9, gain=.4, atk=.8, fade=.04, trim=False)), *beats)
    return room(sat(x[:int(n * SR)], 1.5), 1.2, .18, 4000, 80)
@snd('doomfire', -3, 1, True)
def _(i): return room(sat(M((0, bang(2, .42, 2.8)), (0, S('Chunky Explosion.mp3', .42, gain=1, fade=3)), (0, S('doomsday_laser_cannon_short.wav', .5, at=1.95, dur=3, gain=.9, fade=1.5)), (0, S('space laser.wav', .38, dur=6, gain=.6, fade=5)), (.02, S('NenadSimic - Muffled Distant Explosion.wav', .5, dur=6, gain=.9, fade=4)), (.5, S('bfh1_metal_falling_01.ogg', .4, gain=.4)), (0, T(150, 18, 4.5, 1, 5, drive=2.5))), 2.6), 5, .35, 2200, 50)
@snd('doomrise', -7, 1, True)
def _(i): return room(M((0, S('monster_roar.wav', .42, dur=4, gain=.7, drive=2, atk=.5, fade=2)), (0, S('warp engine engage_0.wav', .8, dur=3.4, gain=.6, atk=.6, fade=1, trim=False)), (0, S('susCymb1_cresc_1.5s.wav', .7, gain=.5, fade=.3)), (1.9, S('cannon_hit_wall_0.ogg', .45, gain=.8, fade=1.5))), 3, .35, 3000, 80)
@snd('sunout', -7, 3, True)
def _(i): return room(M((0, S('bfh1_glass_breaking_04.ogg', [.8, .9, 1.05][i], gain=.7, fade=.3)), (0, bang(i, 1.3, .6) * .7), (0, S('powerdown.wav', 1.2 + .15 * i, dur=1.4, gain=.5, fade=.9)), (0, gl([78, 81, 86][i], 2, .5)), (0, hp([54, 57, 62][i], 2, .6))), 1.8, .3, 6000, 150, i)
@snd('doomfail', -6, 1, True)
def _(i): return room(M((0, S('powerdown.wav', .5, gain=.8, fade=1.2)), (0, S('space laser.wav', .6, dur=3, gain=.4, fade=2)), (.05, S('bfh1_glass_breaking_04.ogg', .5, gain=.7, fade=.4)), (.1, bang(1, .8, 1.2) * .7), (.5, S('MachinePowerOff.ogg', .6, gain=.6))), 2.4, .3, 3500, 90)
@snd('fall', -6, 1, True)
def _(i): return room(M((0, S('bfh1_glass_breaking_04.ogg', .6, gain=.6, fade=.3)), (0, S('impactcrunch03.mp3.flac', .6, gain=.9, fade=.4)), (0, S('cast iron clangs - Marker #24.wav', .5, dur=1.6, gain=.8, fade=1.2)), (.02, S('powerdown.wav', .8, dur=1.6, gain=.6, fade=1)), (0, T(160, 30, .8, .8, 6, drive=2))), 1.8, .25, 4000, 120)

SAY = {'far': [(0, (620, 800, 780), .5), (.5, (780, 700, 560), .7)], 'call': [(0, (520, 880), .24), (.24, (860, 690), .18), (.5, (690, 760, 1240), .38)], 'curious': [(0, (410, 450, 660), .3), (.36, (640, 600), .12), (.52, (600, 700, 1290), .4)], 'happy': [(0, (700, 870), .13), (.12, (880, 1040), .13), (.24, (1050, 1200), .13), (.4, (930, 1270), .15), (.54, (1300, 1620, 1580), .3)], 'think': [(0, (520, 505, 515), .6), (.75, (388, 400, 392), .6)], 'yes': [(0, (870, 1330), .17), (.18, (1310, 1780, 1760), .34)]}
for _m, _q in SAY.items():
    def _f(i, q=_q, m=_m): return room(M(*[(t, drop([x * (1 + .06 * i) for x in f], d, .8, i * 9 + k)) for k, (t, f, d) in enumerate(q)], (0, bub(7 + 2 * len(q), q[-1][0] + .4, len(m) + i)), (q[-1][0], gl(84 + i, 1.2, .12))), 1.1, .3, 6000, 300)
    snd('b_' + _m, -17, 2, True)(_f)
@snd('note', -14, 1, True)
def _(i): return room(M((0, drop((580, 587, 587), 1.5, .5)), (0, gl(86, 2.6, .35)), (0, hp(74, 2.6, .55)), (.05, VS.note('Strings/Violin Section/susVib', 'v1', 1, 74, 1.8, atk=.35, rel=1.2) * .4), (0, bub(4, .2, 3, .3))), 3, .45, 7000, 200)
@snd('deep', -8, 1, True)
def _(i):
    B = lambda f, l, n, d, g: VS.note(f, l, 1, n, d, rel=1.2, atk=.12) * g
    return room(M((0, B('Brass/Tuba/sus', 'v2', 38, 2.2, .8)), (0, B('Brass/Tenor Trombone/sus', 'v2', 50, 2.2, .5)), (0, B('Brass/F Horn/sus', 'v3', 62, 2.0, .35)), (0, S('cast iron clangs - Marker #1.wav', .5, dur=1.6, gain=.3, fade=1.2)), (0, S('steamboat_engine.wav', .9, dur=2.4, gain=.18, atk=.4, fade=1, trim=False)), (.3, gl(74, 2.4, .2))), 3.4, .4, 3500, 60)
@snd('b_drop', -19, 1, True)
def _(i): return room(M((0, drop((510, 523), .5, .6)), (0, gl(84, 1.6, .5)), (0, bub(3, .1, 5, .5))), 1.4, .3, 7000, 300)
@snd('b_dive', -14, 1, True)
def _(i): return room(M((0, drop((300, 900, 2300), .75, .5)), (0, bub(26, .7, 8, .6)), (.1, S('swosh-19.flac', .6, gain=.4)), (.55, S('water_splash-04.flac', .5, dur=.5, gain=.4, fade=.4))), 1, .25, 6000, 200)

# ---------- the scenes in which a guardian wakes: the world holds its breath, then the name lands. 0 = the iron giant, 1 = Undertow ----------
def swell(x, dur, gain=1): n = int(dur * SR); y = rv(x[:n]) if len(x) >= n else np.concatenate([np.zeros((n - len(x), 2)), rv(x)]); y[-240:] *= np.linspace(1, 0, 240)[:, None]; return y * gain
@snd('hush', -13, 2, True)
def _(i):
    if i == 0: return M((0, T(92, 30, 1.1, .6, 5, decay=3)), (0, S('stomp.flac', .55, gain=.5, lp=1600, fade=.3)), (.15, swell(S('gong_scrape_mf.wav', .62, dur=2.8, gain=.8, fade=1.6), 2.8)), (.4, swell(S('cast iron clangs - Marker #14.wav', .42, dur=2.5, gain=.55, hp=200, fade=1.2), 2.5)), (.9, S('metal_interaction2.wav', .42, gain=.22, atk=.35, fade=.4)), (2.0, S('MachinePowerOff.ogg', .8, dur=.9, gain=.22, atk=.5, fade=.05)))
    return M((0, T(70, 27, 1.4, .6, 5, decay=3)), (0, S('water_splash-01.flac', .30, dur=1.4, gain=.5, lp=1200, fade=1)), (.2, swell(S('gong_2_f.wav', .5, dur=3.5, gain=.75, hp=90, fade=2.4), 3.5)), (.6, swell(whale(196, 2.6, .6, .5, 4), 3.1)), (1.2, S('loop_bubbles_1.ogg', .55, dur=2.4, gain=.32, atk=1.2, fade=.08, trim=False)), (2.4, swell(S('wave_03_cc0-18363__jasinski__alkaibeach.flac', .8, at=1, dur=1.3, gain=.5, fade=1), 1.3)))
@snd('name', -8, 2, True)
def _(i):
    if i == 0: return room(sat(M((0, S('gong_fff.wav', .60, dur=4.2, gain=.75, fade=2.6)), (0, S('cannon_hit_cannon_0.ogg', .55, gain=.8, fade=.8)), (0, S('cast iron clangs - Marker #14.wav', .55, dur=2.2, gain=.7, hp=160, fade=1.4)), (0, S('22 Magnum.wav', .5, dur=.4, gain=.5, hp=900, fade=.3)), (0, T(120, 33, 1.6, 1.0, 6, decay=3)), (.13, S('dull_metal_collision_03_44k_32bit_stereo.wav', .5, dur=1.2, gain=.55, fade=.8)), (.13, T(80, 28, 1.4, .6, 5, decay=3))), 1.7), 2.6, .3, 2600, 90, 5)
    return room(sat(M((0, S('gong_2_f.wav', .52, dur=4.6, gain=.8, fade=3)), (0, S('water_splash-01.flac', .46, gain=.7, fade=.6)), (0, S('water_splash-05.flac', .7, dur=.6, gain=.5, hp=700, fade=.4)), (0, whale(132, 2.8, .8, -.45, 7, .4)), (0, T(96, 27, 2.0, 1.1, 6, decay=3)), (.1, gl(79, 2.4, .20)), (.16, gl(74, 2.6, .16))), 1.4), 3.0, .35, 3000, 80, 6)
# the burning mountain, two kilometres away: a dull crack, then it rolls through the valleys. A phone has no bass, so the roll carries grit
@snd('erupt', -11, 1, True)
def _(i):
    roll = lambda o, d, g, lp, sd: (o, N(d, g, lp, 150, 2.6, .18, sd) * (1 + .55 * np.sin(np.arange(int(d * SR)) / SR * (7.1 + sd) + sd) * np.sin(np.arange(int(d * SR)) / SR * 2.3 + sd))[:, None])
    x = room(sat(M((0, S('explosion_somewhere_far.mp3', .8, gain=.9, lp=3200, fade=1.6)), (.03, S('NenadSimic - Muffled Distant Explosion.wav', .62, dur=4.5, gain=.7, hp=70, fade=3)), (0, S('Chunky Explosion.mp3', .42, gain=.6, lp=2200, hp=120, fade=2)), (.02, T(74, 28, 2.2, .5, 4, decay=2.5)), roll(.25, 5.0, .55, 700, 2), roll(.8, 4.2, .34, 1700, 5), (1.1, S('explosion_somewhere_far.mp3', .55, gain=.5, lp=1600, hp=120, fade=2)), (.7, S('bfh1_rock_falling_08.ogg', .42, gain=.3, lp=2400, fade=.8)), (1.9, S('bfh1_rock_falling_02.ogg', .38, gain=.24, lp=2000, fade=.8))), 1.6), 3.6, .42, 1900, 160, 8)
    x = eq(x, 480, 8, .5); n = int(8.6 * SR); x = x[:n]; x[-2 * SR:] *= np.linspace(1, 0, 2 * SR)[:, None] ** 1.6; return x

def make(job):
    name, i = job; fn, db, n, stereo, kind, length = R[name]; x = fn(i); x = x - x.mean(0)
    if AIR.get(name): x = air(x, AIR[name])
    x = flt(x, None, 28 if kind == 'one' else 35)
    # level: the loudest 80 ms (one-shots) or the mean (loops) is set to `db`, then a soft ceiling keeps peaks under -1 dB
    p = (x ** 2).mean(1); w = min(len(p), int(.08 * SR)); r = np.sqrt(np.convolve(p, np.ones(w) / w, 'valid').max() if kind == 'one' else p.mean()); x *= 10 ** (db / 20) / (r + 1e-9)
    c = .89; a = np.abs(x); x = np.where(a > .6 * c, np.sign(x) * (.6 * c + .4 * c * np.tanh((a - .6 * c) / (.4 * c))), x)
    if kind == 'one':
        e = np.where(np.abs(x).max(1) > .0006)[0]; x = x[:e[-1] + 1]; f = min(len(x), 960); x[-f:] *= np.linspace(1, 0, f)[:, None]
    else: x = np.concatenate([x[-SR // 4:], x, x[:SR // 4]])
    if not stereo: x = np.repeat(x.mean(1, keepdims=True), 2, 1)
    d = f'/tmp/bank'; os.makedirs(d, exist_ok=True); w = f'{d}/{name}_{i}.wav'; m = f'{d}/{name}_{i}.mp3'; ch = '2' if stereo else '1'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_s24le', w], input=x.astype(np.float32).tobytes(), check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-ac', ch, '-c:a', 'libmp3lame', '-b:a', '96k' if stereo else '64k', m], check=True)
    S2 = np.abs(np.fft.rfft(x.mean(1))) ** 2; fr = np.fft.rfftfreq(len(x), 1 / SR); b = [S2[(fr >= lo) & (fr < hi)].sum() / S2.sum() * 100 for lo, hi in ((0, 80), (80, 200), (200, 2000), (2000, 6000), (6000, 24000))]
    return name, i, len(x) / SR, float(np.abs(x).max()), b, sorted(USED)
if __name__ == '__main__':
    jobs = [(k, i) for k in R if not ONLY or k in ONLY for i in range(R[k][2])]; used = set()
    with ProcessPoolExecutor(4) as ex:
        for name, i, s, pk, b, u in ex.map(make, jobs): used |= set(u); print(f'{name}{i} {s:.2f}s pk{pk:.2f} ' + '/'.join(f'{v:.0f}' for v in b))
    out = {k: {'l': R[k][5] if R[k][4] == 'loop' else 0, 'd': [base64.b64encode(open(f'/tmp/bank/{k}_{i}.mp3', 'rb').read()).decode() for i in range(R[k][2])]} for k in R if os.path.exists(f'/tmp/bank/{k}_0.mp3')}
    os.makedirs('assets/sound', exist_ok=True); json.dump(out, open('assets/sound/bank.json', 'w'), separators=(',', ':'))
    if not ONLY: open('/tmp/bank/used.txt', 'w').write('\n'.join(sorted(FILES[u][len(SRC) + 1:] for u in used)))
    print('bank', os.path.getsize('assets/sound/bank.json') // 1024, 'KB')
