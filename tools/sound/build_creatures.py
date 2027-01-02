"""Builds assets/sound/creatures.json: the voices of the wild ones. Nothing is recorded: a throat is a row of pulses that never come quite evenly, sent through a few hollows that open and close; the rest is noise, struck ice, sand and sparks.
usage: python3 tools/sound/build_creatures.py [folder for listening files]"""
import base64, json, os, subprocess, sys, tempfile
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100; R = np.random.default_rng(41)
T = lambda d: np.arange(int(SR * d)) / SR
def flt(x, lp=None, hp=None, o=2):
    if lp: x = sosfilt(butter(o, min(lp, SR * .45), 'low', fs=SR, output='sos'), x)
    if hp: x = sosfilt(butter(o, hp, 'high', fs=SR, output='sos'), x)
    return x
def line(d, pts): """a curve through (share of the time, value)"""; t = np.linspace(0, 1, int(SR * d)); k = np.array(pts, float); return np.interp(t, k[:, 0], k[:, 1])
def noise(d): return R.standard_normal(int(SR * d))
def wander(d, hz): n = int(SR * d); k = max(3, int(d * hz) + 2); return np.interp(np.linspace(0, k - 1, n), np.arange(k), R.standard_normal(k))
def hollow(x, f, q, step=256):
    """one hollow of the throat; f may move while it sounds"""
    f = np.broadcast_to(np.asarray(f, float), x.shape); y = np.zeros_like(x); z1 = z2 = 0.; 
    for i in range(0, len(x), step):
        w = 2 * np.pi * f[i] / SR; a = np.sin(w) / (2 * q); b = np.array([a, 0, -a]) / (1 + a); c = np.array([1, -2 * np.cos(w) / (1 + a), (1 - a) / (1 + a)]); s = np.array([[b[0], b[1], b[2], 1, c[1], c[2]]]); y[i:i + step], zi = sosfilt(s, x[i:i + step], zi=np.array([[z1, z2]])); z1, z2 = zi[0]
    return y
def throat(d, f0, holes, rough=.3, growl=0, breath=.25, drive=2., env=None):
    """f0: pitch as points; holes: [(points or number, sharpness, loudness)]; rough: how uneven the pulses are; growl: how strongly it rattles, and how fast"""
    n = int(SR * d); f = line(d, f0) * (1 + rough * .10 * wander(d, 38) + rough * .05 * wander(d, 9)); ph = np.cumsum(f) / SR; s = ph % 1; x = np.where(s < .6, np.sin(np.pi * s / .6) ** 2, 0); x = np.diff(x, prepend=0) * SR / 2000; x += .5 * np.diff(np.where((ph / 2) % 1 < .3, 1., 0), prepend=0) * rough
    if growl: g, hz = growl; x *= 1 - g * (.5 + .5 * np.sin(2 * np.pi * np.cumsum(hz * (1 + .25 * wander(d, 12))) / SR))
    b = noise(d) * breath * (.35 + np.abs(np.sin(np.pi * ph))); x = x + b; y = np.zeros(n)
    for h, q, g in holes: y += g * hollow(x, line(d, h) if isinstance(h, list) else h, q)
    y = np.tanh(y / (np.abs(y).max() + 1e-9) * drive); return y * (line(d, env) if env else 1)
def room(x, d=.9, wet=.22, lp=2600): """what the land gives back"""; t = T(d); h = R.standard_normal(len(t)) * np.exp(-t * 6 / d); h = flt(h, lp, 120); y = fftconvolve(np.concatenate([x, np.zeros(len(t))]), h / np.sqrt((h ** 2).sum())); m = np.zeros(len(y)); m[:len(x)] = x; return m + y * wet
def mixdown(*p): n = max(int(a * SR) + len(x) for a, x in p); y = np.zeros(n); [y.__setitem__(slice(int(a * SR), int(a * SR) + len(x)), y[int(a * SR):int(a * SR) + len(x)] + x) for a, x in p]; return y
def whoosh(d, f0, f1, q=1.4, a=.35): x = hollow(noise(d), line(d, [(0, f0), (a, f1), (1, f0 * .7)]), q); return x / np.abs(x).max() * line(d, [(0, 0), (a, 1), (1, 0)]) ** 1.6
def thud(f, d, low=.35): t = T(d); return np.sin(2 * np.pi * np.cumsum(f * (low + (1 - low) * np.exp(-t * 26))) / SR) * np.exp(-t * 7 / d)
def debris(d, n, lp, hp, k=3.): y = np.zeros(int(SR * d)); [(lambda i, g: y.__setitem__(slice(i, i + 700), y[i:i + 700] + g * R.standard_normal(len(y[i:i + 700])) * np.exp(-np.arange(len(y[i:i + 700])) / (20 + 160 * R.random()))))(int(len(y) * R.random() ** k), R.random()) for _ in range(n)]; return flt(y, lp, hp)
def sand(d, lp=5200, hp=500): x = flt(noise(d), lp, hp); return x / np.abs(x).max()
def ice(d, n, lo=1100, hi=5600):
    y = np.zeros(int(SR * d) + SR)
    for _ in range(n): i = int(SR * d * R.random() ** 2.4); q = .03 + .16 * R.random(); t = T(q); f = lo + (hi - lo) * R.random() ** 1.5; y[i:i + len(t)] += (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.76 * t)) * np.exp(-t * 7 / q) * (.3 + .7 * R.random())
    return y[:int(SR * (d + .15))] / (np.abs(y).max() + 1e-9)
def zap(d, hz, hard=1.): t = T(d); g = np.sign(np.sin(2 * np.pi * np.cumsum(hz * (1 + .4 * wander(d, 50))) / SR)) * (R.random(len(t)) < .8) + .5 * R.standard_normal(len(t)); return flt(g, 7500, 500) * (np.abs(wander(d, 45)) ** hard)
def buzz(d, pts, env): f = line(d, pts) * (1 + .015 * wander(d, 20)); p = np.cumsum(f) / SR; x = 2 * (p % 1) - 1 + .7 * (2 * ((p * 1.006) % 1) - 1) + .4 * np.sign(np.sin(2 * np.pi * p * .5)); return (hollow(x, 620, 2.2) + .8 * hollow(x, 1900, 3) + .5 * hollow(x, 3900, 4)) * line(d, env)
def deep(x): """heard under water"""; return flt(x, 1300, 60)

def hound_bark(p=1., d=.34): return throat(d, [(0, 190 * p), (.18, 330 * p), (1, 120 * p)], [([(0, 500), (.25, 950), (1, 420)], 3, 1), ([(0, 1400), (.3, 2100), (1, 1200)], 4, .7), (3300, 4, .35)], .8, (.5, 62), .5, 3.5, [(0, 0), (.05, 1), (.5, .6), (1, 0)])
S = {
    'hound_spot': (-15, lambda: room(mixdown((0, hound_bark(1)), (.30, hound_bark(1.12)), (.62, throat(1.25, [(0, 210), (.2, 400), (.6, 430), (1, 250)], [([(0, 420), (.3, 760), (1, 380)], 5, 1), (1500, 5, .35), (2600, 5, .18)], .35, (.25, 40), .18, 2.2, [(0, 0), (.1, 1), (.65, .8), (1, 0)]) * .75)), 1.3, .30)),
    'hound_growl': (-21, lambda: throat(.95, [(0, 84), (.5, 96), (1, 74)], [(330, 3, 1), (820, 4, .6), (2100, 4, .28)], .9, (.75, 27), .5, 2.6, [(0, 0), (.15, 1), (.75, .8), (1, 0)])),
    'hound_windup': (-18, lambda: throat(.52, [(0, 92), (1, 170)], [([(0, 380), (1, 900)], 3, 1), (1900, 4, .7), (3600, 4, .35)], 1, (.7, 34), .7, 3.2, [(0, 0), (.6, .8), (.92, 1), (1, 0)])),
    'hound_leap': (-17, lambda: mixdown((0, hound_bark(1.25, .42)), (.02, whoosh(.42, 380, 1500) * .5))),
    'hound_bite': (-17, lambda: mixdown((0, flt(noise(.03), 6000, 900) * np.exp(-T(.03) * 130) * 1.1), (0, thud(170, .12) * .7), (.02, hound_bark(.9, .22) * .5))),
    'hound_land': (-22, lambda: mixdown((0, thud(110, .16)), (.01, debris(.4, 60, 5200, 700) * .6))),
    'hound_die': (-16, lambda: room(mixdown((0, throat(.9, [(0, 520), (.12, 640), (.4, 360), (1, 130)], [([(0, 900), (1, 420)], 4, 1), (2200, 5, .5)], .5, (.3, 45), .4, 2.4, [(0, 0), (.04, 1), (.35, .6), (1, 0)])), (.35, debris(.9, 130, 4200, 500, 1.6) * .35)), .9, .2)),
    'maw_howl': (-11, lambda: room(throat(2.3, [(0, 58), (.14, 96), (.5, 88), (1, 44)], [([(0, 260), (.18, 620), (.6, 540), (1, 240)], 2.6, 1), ([(0, 900), (.2, 1350), (1, 800)], 3, .65), (2500, 3.5, .33), (110, 2, .8)], 1.1, (.62, 31), .75, 4.2, [(0, 0), (.08, .9), (.2, 1), (.6, .85), (1, 0)]), 2.2, .34, 1900)),
    'maw_spot': (-20, lambda: throat(.9, [(0, 62), (1, 50)], [(240, 3, 1), (700, 4, .5), (1900, 4, .3)], 1, (.8, 21), .9, 2.4, [(0, 0), (.3, 1), (1, 0)])),
    'maw_growl': (-17, lambda: throat(1.15, [(0, 52), (.5, 66), (1, 50)], [(230, 3, 1), (640, 3.5, .6), (1800, 4, .3), (95, 2, .7)], 1.1, (.8, 23), .7, 3, [(0, 0), (.2, 1), (.7, .8), (1, 0)])),
    'maw_windup': (-17, lambda: throat(.75, [(0, 50), (1, 92)], [([(0, 250), (1, 560)], 3, 1), (1300, 3, .6), (110, 2, .6)], 1, (.7, 28), 1., 3, [(0, 0), (.7, 1), (1, .2)])),
    'maw_leap': (-13, lambda: room(throat(.95, [(0, 78), (.2, 118), (1, 62)], [([(0, 420), (.2, 760), (1, 330)], 2.6, 1), (1500, 3, .6), (2700, 3, .3)], 1.1, (.6, 33), .7, 4, [(0, 0), (.06, 1), (.6, .8), (1, 0)]), 1.2, .25)),
    'maw_slash': (-16, lambda: mixdown((0, whoosh(.38, 160, 700, 1.1)), (.10, whoosh(.26, 900, 3600, 2) * .5), (.05, throat(.3, [(0, 90), (1, 60)], [(480, 3, 1), (1300, 3, .5)], 1, (.5, 30), .6, 3, [(0, 0), (.1, 1), (1, 0)]) * .5))),
    'maw_slam': (-9, lambda: room(mixdown((0, thud(74, .9) * 1.3), (0, thud(150, .3) * .7), (.005, flt(noise(.18), 2600) * np.exp(-T(.18) * 28) * .9), (.02, ice(.9, 70) * .42), (.05, debris(1.3, 220, 5200, 400, 2) * .5)), 2, .3, 1800)),
    'maw_stuck': (-18, lambda: mixdown((0, throat(.9, [(0, 84), (.4, 60), (1, 70)], [(360, 3, 1), (980, 3, .5)], 1, (.6, 26), .8, 2.6, [(0, 0), (.1, 1), (.5, .5), (.8, .9), (1, 0)])), (.1, ice(.8, 22, 1800, 6400) * .25))),
    'maw_land': (-16, lambda: room(mixdown((0, thud(82, .4)), (.01, sand(.5, 3800, 350) * np.exp(-T(.5) * 6) * .5)), .8, .2)),
    'maw_crash': (-10, lambda: room(mixdown((0, thud(66, .8) * 1.2), (0, flt(noise(.3), 3200) * np.exp(-T(.3) * 16)), (.03, debris(1.5, 260, 4600, 250, 1.8) * .8), (.1, ice(.9, 40) * .3)), 1.8, .28)),
    'maw_die': (-11, lambda: room(mixdown((0, throat(2.4, [(0, 104), (.1, 120), (.5, 62), (1, 34)], [([(0, 720), (.5, 420), (1, 190)], 2.6, 1), ([(0, 1500), (1, 600)], 3, .55), (100, 2, .8)], 1.2, (.7, 24), .9, 3.6, [(0, 0), (.05, 1), (.5, .6), (1, 0)])), (1.5, thud(58, .9)), (1.5, ice(1, 60) * .35)), 2.2, .32, 1800)),
    'burrower_spot': (-15, lambda: room(mixdown((0, flt(noise(1.5), 130, 28, 3) * line(1.5, [(0, 0), (.5, 1), (1, 0)]) * 3), (.1, sand(1.4, 2600, 260) * line(1.4, [(0, 0), (.5, .5), (1, 0)]) ** 1.5)), 1.1, .25)),
    'burrower_furrow': (-31, lambda: sand(.24, 4200, 500) * line(.24, [(0, 0), (.3, 1), (1, 0)]) ** 2),
    'burrower_mark': (-13, lambda: mixdown((0, flt(noise(.85), 95, 24, 3) * line(.85, [(0, .1), (.8, 1), (1, .6)]) * 4), (0, sand(.85, 3600, 400) * line(.85, [(0, .05), (.9, .6), (1, .1)]) ** 1.4), (0, throat(.8, [(0, 40), (1, 70)], [(170, 3, 1), (420, 3, .5)], 1, (.8, 19), .4, 2, [(0, 0), (.8, 1), (1, .3)]) * .5))),
    'burrower_burst': (-9, lambda: room(mixdown((0, thud(88, .6) * 1.1), (0, sand(1.1, 7000, 260) * np.exp(-T(1.1) * 4.2)), (.03, throat(1.0, [(0, 240), (.15, 560), (.5, 420), (1, 180)], [([(0, 800), (.2, 1700), (1, 700)], 3, 1), (3100, 4, .7), (420, 3, .5)], .9, (.55, 52), .6, 3.6, [(0, 0), (.06, 1), (.5, .7), (1, 0)]) * .75), (.1, debris(1.3, 180, 6500, 900, 1.6) * .4)), 1.5, .26)),
    'burrower_land': (-13, lambda: room(mixdown((0, thud(96, .45)), (0, sand(.9, 5600, 300) * np.exp(-T(.9) * 5))), 1, .2)),
    'burrower_stuck': (-17, lambda: mixdown(*[(.05 + .085 * i + .03 * R.random(), flt(noise(.03), 7000, 1400) * np.exp(-T(.03) * 150) * (.5 + .5 * R.random())) for i in range(13)], (0, throat(1.2, [(0, 190), (.3, 140), (.7, 210), (1, 120)], [(700, 4, 1), (1900, 4, .5)], .9, (.7, 37), .5, 2.4, [(0, 0), (.1, .8), (1, 0)]) * .55))),
    'burrower_dig': (-17, lambda: sand(1.2, 4600, 300) * (.55 + .45 * np.sin(2 * np.pi * 7.5 * T(1.2))) * line(1.2, [(0, 0), (.15, 1), (1, 0)])),
    'burrower_die': (-12, lambda: room(mixdown((0, throat(1.7, [(0, 480), (.15, 590), (.5, 260), (1, 70)], [([(0, 1500), (1, 400)], 3, 1), (2800, 4, .5)], 1, (.6, 41), .7, 3.2, [(0, 0), (.04, 1), (.5, .6), (1, 0)])), (.9, sand(1.2, 4200, 260) * np.exp(-T(1.2) * 3) * .6)), 1.4, .26)),
    'wasp_spot': (-20, lambda: buzz(.9, [(0, 120), (.4, 205), (1, 178)], [(0, 0), (.3, 1), (.8, .8), (1, 0)])),
    'wasp_windup': (-19, lambda: mixdown((0, buzz(.62, [(0, 170), (1, 390)], [(0, .2), (.9, 1), (1, .3)])), (0, np.sin(2 * np.pi * np.cumsum(line(.62, [(0, 1100), (1, 2600)])) / SR) * line(.62, [(0, 0), (1, .3)])))),
    'wasp_leap': (-18, lambda: mixdown((0, buzz(.5, [(0, 420), (.3, 360), (1, 170)], [(0, 1), (1, 0)])), (0, whoosh(.4, 900, 4200, 2, .2) * .8))),
    'wasp_stuck': (-20, lambda: mixdown((0, flt(noise(.05), 5000, 500) * np.exp(-T(.05) * 90)), *[(.08 + i * .17, buzz(.11, [(0, 150), (1, 260)], [(0, 0), (.3, 1), (1, 0)])) for i in range(6)])),
    'wasp_die': (-18, lambda: mixdown((0, buzz(.7, [(0, 300), (.3, 210), (1, 60)], [(0, 1), (.5, .6), (1, 0)])), (.05, ice(.5, 26, 2400, 7200) * .5))),
    'eel_spot': (-17, lambda: room(deep(throat(1.6, [(0, 70), (.35, 128), (1, 58)], [([(0, 240), (.4, 560), (1, 260)], 5, 1), (980, 5, .3)], .4, (.35, 17), .2, 2, [(0, 0), (.25, 1), (1, 0)])), 1.8, .5, 900)),
    'eel_windup': (-19, lambda: deep(mixdown((0, throat(.62, [(0, 80), (1, 190)], [(420, 4, 1), (1100, 4, .6)], .7, (.5, 26), .4, 2.4, [(0, 0), (.8, 1), (1, 0)])), (.1, zap(.5, 120) * line(.5, [(0, 0), (1, .5)]))))),
    'eel_leap': (-17, lambda: deep(mixdown((0, whoosh(.7, 180, 900, 1, .25) * 1.2), *[(.05 + .5 * R.random(), np.sin(2 * np.pi * np.cumsum(line(.07, [(0, 420 + 500 * R.random()), (1, 1300)])) / SR) * line(.07, [(0, 0), (.3, .35), (1, 0)])) for _ in range(12)]))),
    'eel_charge': (-16, lambda: mixdown((0, zap(1.5, 100, 1.6) * line(1.5, [(0, .08), (1, 1)]) ** 1.3), (0, np.sin(2 * np.pi * np.cumsum(line(1.5, [(0, 110), (1, 880)])) / SR) * line(1.5, [(0, .05), (1, .35)])))),
    'eel_zap': (-10, lambda: room(mixdown((0, zap(.55, 100, .6) * np.exp(-T(.55) * 5) * 1.3), (0, thud(140, .5)), (.02, flt(noise(.25), 9000, 1500) * np.exp(-T(.25) * 20) * .8)), 1.1, .3)),
    'eel_die': (-16, lambda: room(deep(throat(1.5, [(0, 260), (.3, 170), (1, 48)], [([(0, 900), (1, 260)], 4, 1), (1500, 4, .4)], .7, (.4, 21), .4, 2.4, [(0, 0), (.05, 1), (1, 0)])), 1.5, .4, 900)),
    'boar_spot': (-22, lambda: throat(.32, [(0, 110), (1, 84)], [(420, 3, 1), (1250, 3.5, .7), (2600, 4, .4)], 1, (.85, 36), 1.1, 2.8, [(0, 0), (.2, 1), (1, 0)])),
    'boar_growl': (-18, lambda: mixdown(*[(a, throat(d, [(0, 96 * p), (.5, 118 * p), (1, 80 * p)], [(380, 3, 1), (1100, 3, .7), (2400, 4, .4)], 1, (.9, 33), 1.1, 3, [(0, 0), (.25, 1), (1, 0)])) for a, d, p in ((0, .30, 1), (.36, .24, 1.1), (.68, .42, .92))])),
    'boar_windup': (-17, lambda: throat(.62, [(0, 120), (1, 330)], [([(0, 500), (1, 1300)], 3, 1), (2300, 4, .6)], 1, (.7, 42), .8, 3, [(0, 0), (.8, 1), (1, 0)])),
    'boar_leap': (-14, lambda: room(throat(.75, [(0, 330), (.2, 620), (1, 260)], [([(0, 900), (.3, 1600), (1, 800)], 3, 1), (2900, 4, .7), (420, 3, .4)], .8, (.5, 58), .5, 3.4, [(0, 0), (.08, 1), (.6, .7), (1, 0)]), .8, .2)),
    'boar_land': (-20, lambda: mixdown((0, thud(104, .22)), (.01, debris(.6, 110, 4200, 420) * .8))),
    'boar_crash': (-12, lambda: room(mixdown((0, thud(92, .5)), (0, flt(noise(.2), 3000) * np.exp(-T(.2) * 20)), (.02, debris(1.1, 190, 3800, 300, 1.8))), 1, .2)),
    'boar_squeal': (-15, lambda: room(throat(.95, [(0, 420), (.15, 980), (.4, 760), (.6, 1040), (1, 420)], [([(0, 1200), (.3, 2100), (1, 1100)], 3, 1), (3600, 4, .6)], .6, (.35, 64), .35, 3, [(0, 0), (.06, 1), (.7, .8), (1, 0)]), .8, .2)),
    'boar_die': (-15, lambda: room(throat(1.2, [(0, 760), (.12, 900), (.45, 300), (1, 74)], [([(0, 1800), (1, 420)], 3, 1), (2900, 4, .5)], .9, (.6, 40), .6, 3, [(0, 0), (.05, 1), (.5, .6), (1, 0)]), 1, .22)),
    'f_spot': (-15, lambda: room(throat(1.3, [(0, 130), (.2, 270), (.7, 210), (1, 90)], [([(0, 600), (.3, 1250), (1, 500)], 4, 1), (2500, 5, .7), (4100, 5, .3)], .9, (.7, 47), .55, 3, [(0, 0), (.1, 1), (.6, .7), (1, 0)]), 1.4, .3)),
    'f_growl': (-20, lambda: throat(1., [(0, 70), (.5, 88), (1, 64)], [(300, 3, 1), (1100, 4, .6), (2700, 5, .35)], 1, (.85, 24), .6, 2.6, [(0, 0), (.2, 1), (1, 0)])),
    'f_windup': (-18, lambda: throat(.5, [(0, 100), (1, 230)], [([(0, 500), (1, 1500)], 4, 1), (2900, 5, .6)], 1, (.7, 51), .6, 3, [(0, 0), (.8, 1), (1, 0)])),
    'f_leap': (-16, lambda: mixdown((0, throat(.5, [(0, 300), (.2, 420), (1, 180)], [(1100, 3, 1), (2600, 4, .7)], .9, (.5, 60), .5, 3, [(0, 0), (.08, 1), (1, 0)])), (0, whoosh(.5, 260, 1300) * .7))),
    'f_land': (-16, lambda: room(mixdown((0, thud(92, .35)), (.005, debris(.7, 130, 5200, 500))), .8, .2)),
    'f_slash': (-17, lambda: mixdown((0, whoosh(.3, 900, 4600, 2.2, .3)), (.04, ice(.25, 9, 2600, 7000) * .4))),
    'f_howl': (-13, lambda: room(throat(1.7, [(0, 160), (.25, 430), (.6, 400), (1, 170)], [([(0, 600), (.3, 1000), (1, 500)], 6, 1), (2100, 6, .5), (3300, 6, .25)], .5, (.4, 33), .3, 2.6, [(0, 0), (.15, 1), (.7, .8), (1, 0)]), 2, .4)),
    'f_volley': (-15, lambda: mixdown(*[(i * .045, whoosh(.22, 700 + 90 * i, 3000 + 200 * i, 2.5, .2) * .6) for i in range(9)], (0, ice(.4, 24, 1800, 6000) * .4))),
    'f_mark': (-27, lambda: np.sin(2 * np.pi * np.cumsum(line(.35, [(0, 1900), (1, 1100)])) / SR) * line(.35, [(0, 0), (.1, 1), (1, 0)]) ** 2),
    'f_blade': (-18, lambda: mixdown((0, thud(240, .12) * .7), (0, flt(noise(.05), 8000, 1200) * np.exp(-T(.05) * 90)), (.005, ice(.3, 8, 2200, 5200) * .7))),
    'f_home': (-21, lambda: whoosh(.55, 1400, 4800, 3, .7)),
    'f_stun': (-15, lambda: room(mixdown((0, throat(.8, [(0, 360), (.3, 200), (1, 110)], [(900, 3, 1), (2200, 4, .6)], 1, (.6, 39), .6, 3, [(0, 0), (.05, 1), (1, 0)])), (0, ice(.5, 20) * .5)), .9, .2)),
    'f_die': (-13, lambda: room(throat(1.8, [(0, 380), (.12, 460), (.5, 190), (1, 58)], [([(0, 1500), (1, 380)], 3, 1), (2600, 4, .6), (4000, 5, .3)], 1, (.7, 36), .7, 3.2, [(0, 0), (.04, 1), (.5, .6), (1, 0)]), 1.6, .3)),
    'goat_call': (-20, lambda: room(throat(.85, [(0, 260), (.1, 310), (.8, 285), (1, 240)], [(760, 5, 1), (1750, 6, .7), (2900, 6, .35)], .25, (.75, 9.5), .2, 1.8, [(0, 0), (.1, 1), (.75, .75), (1, 0)]), 1.1, .25)),
    'strider_call': (-20, lambda: room(mixdown(*[(a, throat(d, [(0, 420 * p), (.3, 640 * p), (1, 560 * p)], [(1150, 7, 1), (2350, 7, .5)], .15, (.55, 24), .1, 1.6, [(0, 0), (.15, 1), (.7, .8), (1, 0)])) for a, d, p in ((0, .34, 1), (.42, .7, 1.16))]), 1.6, .4)),
    'tortoise_call': (-18, lambda: room(throat(2.1, [(0, 38), (.4, 54), (1, 36)], [(140, 4, 1), (330, 4, .6), (820, 5, .2)], .4, (.3, 11), .25, 1.8, [(0, 0), (.3, 1), (1, 0)]), 1.6, .3, 900)),
    'crab_call': (-27, lambda: mixdown(*[(i * .07 + .02 * R.random(), flt(noise(.02), 8000, 2200) * np.exp(-T(.02) * 260)) for i in range(5)])),
    'deer_call': (-21, lambda: room(throat(.9, [(0, 520), (.25, 760), (1, 610)], [(1300, 8, 1), (2600, 8, .4)], .1, (.15, 6), .15, 1.4, [(0, 0), (.25, 1), (1, 0)]), 2, .5)),
}
def level(x, db):
    """loudness where the sound is, not over its silence"""
    x = flt(x, None, 25); n = 2048; e = np.array([np.sqrt((x[i:i + n] ** 2).mean()) for i in range(0, max(1, len(x) - n), n // 2)]); loud = np.sqrt((np.sort(e)[-max(1, len(e) // 3):] ** 2).mean()); x = x * 10 ** (db / 20) / (loud + 1e-9); k = np.abs(x).max(); x = np.tanh(x / .9 * 1.0) * .9 if k > .9 else x; f = int(SR * .006); x[:f] *= np.linspace(0, 1, f); i = np.nonzero(np.abs(x) > .006)[0]; x = x[:min(len(x), (i[-1] if len(i) else 0) + SR // 20)]; x[-f * 6:] *= np.linspace(1, 0, f * 6); return x
def mp3(x, name, keep): m = f'{keep}/{name}.mp3'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '32000', '-c:a', 'libmp3lame', '-q:a', '7', m], input=x.astype(np.float32).tobytes(), check=True); return base64.b64encode(open(m, 'rb').read()).decode()
if __name__ == '__main__':
    keep = sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp(); os.makedirs(keep, exist_ok=True); out = {}; size = 0
    for name, (db, f) in S.items():
        d = []
        for v in range(1 if name.startswith(('maw', 'f_die', 'tort')) else 2): x = level(f(), db); d.append(mp3(x, f'{name}{v}', keep))
        out[name] = {'l': 0, 'd': d}; size += sum(len(q) for q in d); print(f'{name:16} {len(x) / SR:.2f} s  loudest {np.abs(x).max():.2f}  middle {np.sqrt((x ** 2).mean()):.3f}', 'NOT A NUMBER' if not np.isfinite(x).all() else '')
    json.dump(out, open('assets/sound/creatures.json', 'w'), separators=(',', ':')); print(len(out), 'sounds,', size * 3 // 4096, 'KB')
