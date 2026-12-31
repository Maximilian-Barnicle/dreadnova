"""The three stirring pieces of the islands for a full orchestra: high mountains, coast and sea, danger. The same small tune as everywhere, but it grows.
How it is built (from tutorials about writing for orchestra): the sections come in one after the other, the loudest last, and leave the other way round; one setting in four voices
for everything, the tune doubled an octave above, the bass an octave below; short notes fill the holes between the long ones; before every change all sections play the same fill,
with a run and a cymbal that swells; low, middle and high drums together, every stroke by several players. A fourth layer, `power`, holds what drives: short strings, drums, short brass."""
import glob, os, re; from islands_kit import *; import islands_kit as K
M = 'Membranophones/Struck Membranophones/'; S = 'Strings/'; B = 'Brass/'; W = 'Woodwinds/'
def pitch(x, lo, hi, a=.12, b=1.0):
    y = x[int(a * SR):int(b * SR)].mean(1); X = np.abs(np.fft.rfft(y * np.hanning(len(y)), 1 << 18)); f = np.fft.rfftfreq(1 << 18, 1 / SR); return 69 + 12 * np.log2(f[np.argmax(X * ((f > lo) & (f < hi)))] / 440)
class Short(Ins):
    """short notes: loudness and tuning are taken from the first moment"""
    @lru_cache(None)
    def one(s, k, i):
        x = raw(s.kit, s.kit.notes(s.folder, s.layer, 0)[k][i], 2); y = x[int(.02 * SR):int(.42 * SR)].mean(1); X = np.abs(np.fft.rfft(y * np.hanning(len(y)), 1 << 18)); f = np.fft.rfftfreq(1 << 18, 1 / SR); w = 440 * 2 ** ((k + s.oct - 69) / 12); off = []
        for h in (1, 2, 3, 4): m = (f > w * h * .965) & (f < w * h * 1.035); j = np.argmax(X * m); off.append((X[j], 12 * np.log2(f[j] / (w * h))))
        c = max(off)[1]; return (x / (np.sqrt((x[:int(.22 * SR)] ** 2).mean()) * 6 + 1e-9)).astype(np.float32), c if abs(c) < .5 else 0
class Voice:
    """one voice of the orchestra: recorded softly and loudly, played by several players who stand a little apart in time, pitch and place"""
    def __init__(s, soft, loud, at=-9, players=1, wide=.16, late=.018): s.soft, s.loud, s.at, s.players, s.wide, s.late = soft, loud, at, players, wide, late
V = lambda folder, a, b, **o: Voice(Ins(VS, folder, a), Ins(VS, folder, b), **o); Q = lambda folder, a, b, **o: Voice(Short(VS, folder, a), Short(VS, folder, b), **o)
VIO1, VIO2, VIOLA, CELLO = V(S + 'Violin Section/susVib', 'v1', 'v2'), V(S + 'Violin Section/susVib', 'v1', 'v2'), V(S + 'Viola Section/susvib', 'v1', '.'), V(S + 'Cello Section/susvib', 'v1', 'v3'); BASS = V(S + 'Solo Contrabass/SusVib', 'v1', '.', players=2)
TRV, TRA, TRC = V(S + 'Violin Section/Trem', 'v1', 'v2'), V(S + 'Viola Section/trem', 'v1', 'v2'), V(S + 'Cello Section/trem', 'v1', 'v2')
SPV, SPA, SPC, SPB, PZC, PZV = Q(S + 'Violin Section/Spic', 'v1', 'v2'), Q(S + 'Viola Section/spic', 'v1', 'v2'), Q(S + 'Cello Section/spic', 'v1', 'v2'), Q(S + 'Solo Contrabass/Spic', 'v1', 'v3', players=2), Q(S + 'Cello Section/pizzT', 'v1', '.'), Q(S + 'Violin Section/Pizz', 'v1', '.')
HORNS, HORN1 = V(B + 'F Horn/sus', 'v[12]', 'v3', players=3, at=-8), V(B + 'F Horn/sus', 'v1', 'v2'); TRUMPET, TROMBONE, TUBA = V(B + 'Trumpet/susvib', 'v1', 'v2', players=2, at=-7), V(B + 'Tenor Trombone/sus', 'v[12]', 'v[23]', players=2, at=-6), V(B + 'Tuba/sus', 'v1', 'v2')
HORNs, TPTs, TBNs, TUBs = Q(B + 'F Horn/stac', 'v1', 'v[23]', players=2), Q(B + 'Trumpet/stac', 'v1', 'v[23]', players=2), Q(B + 'Tenor Trombone/stac', 'v[12]', 'v[34]', players=2), Q(B + 'Tuba/stac', 'v1', 'v2')
FL, OB, CL, BN, PIC = V(W + 'Flute/susvib', '.', '.'), V(W + 'Oboe/Vib', '.', '.'), V(W + 'Clarinet/susLong', 'v1', 'v2'), V(W + 'Bassoon/vib', '.', '.'), V(W + 'Piccolo/Sus', '.', '.'); FLs, CLs, PICs, BNs = Q(W + 'Flute/stac', '.', '.'), Q(W + 'Clarinet/stac', '.', '.'), Q(W + 'Piccolo/Stac', '.', '.'), Q(W + 'Bassoon/stac', '.', '.')
XYLO = Q('Percussion/Xylo', '.', '.'); BELL = Voice(Ins(VC, I + 'Tubular Bells 2', 'v2'), Ins(VC, I + 'Tubular Bells 2', 'v4'))
class Drum:
    """a drum or cymbal: groups of recordings from soft to loud, each with the loudness (dB) from which on it is taken"""
    def __init__(s, folder, *levels, g=1, low=None, high=None, cut=5): s.g, s.f, s.low, s.high, s.cut = g, [(d, sorted(f for f in glob.glob(f'{VC.root}/{folder}/*.wav') if re.search(p, os.path.basename(f)))) for d, p in levels], low, high, cut
    @lru_cache(None)
    def wav(s, f): x = raw(VC, f, s.cut); x = flt(x, s.low, s.high) if s.low or s.high else x; x = x / (np.abs(x).max() + 1e-9); e = min(len(x), int(.05 * SR)); x = x.copy(); x[-e:] *= np.linspace(1, 0, e)[:, None]; return x.astype(np.float32)
    def hit(s, db, rr): l = [f for d, f in s.f if db >= d] or [s.f[0][1]]; return s.wav(l[-1][rr % len(l[-1])]) * s.g
BIG = Drum(M + 'Bass Drum 1', (-99, 'v2'), (-16, 'v3'), (-8, 'v5'), (-2, 'v7'), low=900); BIG2 = Drum(M + 'Bass Drum 2', (-99, 'hit_mp'), (-10, 'hit_mf'), (-4, 'hit_f'), low=1600)
TOMH, TOML = Drum(M + 'Tom 1/Mallet', (-99, 'HitM_v2'), (-10, 'HitM_v3'), (-4, 'HitM_v4')), Drum(M + 'Tom 2/Mallet', (-99, 'HitM_v2'), (-10, 'HitM_v3'), (-4, 'HitM_v4')); STICK = Drum(M + 'Tom 1/Stick', (-99, 'HitS_v2'), (-8, 'HitS_v3'), (-3, 'HitS_v4'), high=300)
SNARE, ROPE = Drum(M + 'Snare Drum, Modern 1', (-99, 'HitSN_v3'), (-12, 'HitSN_v5'), (-6, 'HitSN_v7'), high=160), Drum(M + 'Snare Drum, Rope Tension/Hi', (-99, 'vl1'), (-12, 'vl2'), (-6, 'vl3'), (-2, 'vl4'), high=140)
CRASH, RIDE = Drum(I + 'Clash Cymbals 2', (-99, 'mp'), (-6, '_f1'), (-1, 'fff'), high=250), Drum(I + 'Suspended Cymbal 1', (-99, 'hit_mp'), (-8, 'hit_f1'), high=300); GONG = Drum(I + 'Gong 1', (-99, 'gong_p'), (-14, 'gong_mf'), (-7, 'gong_f\\.'), (-1, 'gong_fff')); TRI, TAMB, ANVIL = Drum(I + 'Triangles', (-99, 'Triangle1_Hit_v1'), (-8, 'Triangle1_Hit_v2')), Drum(I + 'Tambourine 1', (-99, 'Hit_v1'), (-6, 'Hit_v2'), high=500), Drum(I + 'Anvil', (-99, 'Hit1_v1'), (-6, 'Hit1_v2'), high=600)
SWELL = {2: 'susCymb1_cresc_2s', 4: 'susCymb1_cresc_4s', 7: 'susCymb1_cresc_7.5s', 3: 'susCymb2_cresc_4s'}
@lru_cache(None)
def timps():
    """the timpani, each stroke with its real note"""
    out = []
    for f in sorted(glob.glob(f'{VC.root}/{M}Timpani 2/Hit/*rr1_main.wav') + glob.glob(f'{VC.root}/{M}Timpani 2/Hit/*rr2_main.wav')): v = int(re.search(r'_v(\d)_', f)[1]); x = raw(VC, f, 3); x[-9600:] *= np.linspace(1, 0, 9600)[:, None]; out.append((v, pitch(x, 60, 270), (x / (np.abs(x).max() + 1e-9)).astype(np.float32)))
    return out
@lru_cache(None)
def rolls(): return [(int(re.search(r'_v(\d)_', f)[1]), pitch(raw(VC, f), 60, 270), raw(VC, f)) for f in sorted(glob.glob(f'{VC.root}/{M}Timpani 1/Roll/*.wav'))]
def bend(x, r): t = np.arange(int((len(x) - 2) / r)) * r; return np.stack([np.interp(t, np.arange(len(x)), x[:, a]) for a in (0, 1)], 1)
# ---------- harmony: the tune in halves of a bar (a whole bar in three four time), a chord for each; one chord has three notes, steps 0, 2, 4 above its root
ROOTS = {'aeolian': [0, -1, 2, -1, 0, -1, 0, -2, -4, -5, -5, 0, -4, -1, 0, 0], 'mixolydian': [0, -1, 0, -1, 0, -1, 0, 3, 1, 0, -1, 0, 3, -1, 0, 0]}
ROOTS['dark'] = [0, 1, 0, 1, 0, 1, 0, -2, -2, 0, -1, 0, 1, -1, 0, 0]
# the second melody of the horns, a note for each chord
ANSWER = {'aeolian': [2, 3, 4, 6, 7, 6, 4, 5, 7, 6, 4, 7, 5, 6, 7, 7], 'mixolydian': [2, 3, 4, 6, 7, 6, 4, 5, 5, 7, 6, 4, 5, 6, 7, 7]}
TUNE3 = [(-3, 1), (0, 1), (1, 4), (4, 2), (3, 1), (1, 3), (-3, 1), (0, 1), (1, 4), (2, 2), (1, 1), (-2, 3), (-2, 1), (1, 1), (2, 4), (6, 2), (5, 1), (4, 3), (3, 1), (2, 1), (1, 1), (-1, 3), (0, 6)]
class Full(Piece):
    """a piece with a loudness of its own: `curve` = bars and decibels, and everybody follows it in the way they play, and with half of it in loudness: a game has to be heard in the wind too"""
    def __init__(s, bpm, bars, home, scale, beats, curve): super().__init__(bpm, bars, home, scale, beats); s.L['power'] = np.zeros_like(s.L['song']); s.curve = np.array(curve, float).T; s.heard = s.curve * np.array([[1], [.55]]); s.name = scale; s.u = 2 if beats == 4 else 3; s.k = 0
    def db(s, beat): return float(np.interp(beat / s.beats, *s.curve))
    def lay(s, layer, beat, x, g=1, p=0, loose=.008, curve=True):
        if curve: q = np.linspace(0, len(x), 48); e = 10 ** (np.interp((beat + q / SR / s.B) / s.beats, *s.heard) / 20); x = x * np.interp(np.arange(len(x)), q, e)[:, None]
        s.put(layer, beat, x, g, p, loose)
    def play(s, layer, beat, v, midi, beats, g=1, p=0, atk=.03, rel=.25, swell=0, acc=0, db=None):
        """one note of a voice. `acc` = how hard it begins"""
        d = s.db(beat) if db is None else db; ins = v.loud if d > v.at else v.soft
        for i in range(v.players):
            s.k += 1; x = ins.n(midi, beats * s.B, atk, rel, s.k, swell, (i * 2 - v.players + 1) * 5 + s.r.uniform(-2, 2))
            if acc: x = x * (1 + acc * np.exp(-np.arange(len(x)) / SR / .11))[:, None]
            s.lay(layer, beat + (s.r.uniform(.2, 1) * v.late / s.B if i else 0), x, g / v.players ** .6, np.clip(p + (i - (v.players - 1) / 2) * v.wide, -1, 1))
    def fit(s, root, lo, hi):
        """all notes of a chord between two notes"""
        pc = {s.m(root + i) % 12 for i in (0, 2, 4)}; return [n for n in range(lo, hi + 1) if n % 12 in pc]
    def low(s, root, lo): n = s.m(root); return lo + (n - lo) % 12
    # ---- the sections
    def bed(s, t, root, beats, g=1, who='bcavw', atk=.25, rel=.9, swell=.1):
        """long strings: b basses, c cellos, a violas, v violins, w violins high; t as tremolo"""
        T = 't' in who
        if 'b' in who: s.play('ground', t, BASS, s.low(root, 28), beats, .62 * g, 0, atk, rel, swell)
        if 'c' in who: n = s.low(root, 36); s.play('ground', t, TRC if T else CELLO, n, beats, .55 * g, .32, atk, rel, swell); s.play('ground', t, TRC if T else CELLO, min(s.fit(root, n + 5, n + 14), key=lambda q: abs(q - n - 7)), beats, .32 * g, .4, atk, rel, swell)
        if 'a' in who: [s.play('ground', t, TRA if T else VIOLA, n, beats, .36 * g, .12, atk, rel, swell) for n in s.fit(root, 53, 64)[:3]]
        if 'v' in who: [s.play('ground', t, TRV if T else VIO2, n, beats, .30 * g, -.18, atk, rel, swell) for n in s.fit(root, 62, 73)[:3]]
        if 'w' in who: [s.play('ground', t, TRV if T else VIO1, n, beats, .20 * g, -.35, atk, rel, swell) for n in s.fit(root, 74, 86)[-2:]]
    def brass(s, t, root, beats, g=1, who='tuh', atk=.05, acc=.25, swell=0):
        """chords of the brass: t trombones, u tuba, h horns"""
        if 'u' in who: s.play('ground', t, TUBA, s.low(root, 29), beats, .58 * g, .18, atk, .3, swell, acc)
        if 't' in who: [s.play('ground', t, TROMBONE, n, beats, .34 * g, .34, atk, .3, swell, acc) for n in s.fit(root, 45, 58)[:3]]
        if 'h' in who: [s.play('ground', t, HORNS, n, beats, .26 * g, -.3, atk, .3, swell, acc) for n in s.fit(root, 55, 66)[:2]]
    def motor(s, t, root, beats, g=1, who='bcav', step=.5, high=0):
        """short strings that never stand still. The inner voices become running notes, each played twice"""
        n = int(round(beats / step)); a, c = s.low(root, 36), s.fit(root, 53, 68); v = s.fit(root, 65 + high, 82 + high)
        for i in range(n):
            q = t + i * step; f = 1 if i % 4 == 0 else .62 if i % 2 == 0 else .46; f *= s.r.uniform(.88, 1.08)
            if 'b' in who and i % 2 == 0: s.play('power', q, SPB, s.low(root, 28), .3, .60 * g * f, 0, 0, .1)
            if 'c' in who: s.play('power', q, SPC, a + (0, 0, 7, 0, 12, 0, 7, 0)[i % 8] if (a + 7) % 12 in {x % 12 for x in c} else a + 12 * (i % 4 == 2), .3, .52 * g * f, .34, 0, .1)
            if 'a' in who: s.play('power', q, SPA, c[(0, 0, 1, 1, 2, 2, 1, 1)[i % 8] % len(c)], .3, .44 * g * f, .12, 0, .1)
            if 'v' in who: s.play('power', q, SPV, v[(0, 0, 1, 1, 2, 2, 3, 3)[i % 8] % len(v)], .3, .38 * g * f, -.28, 0, .1)
    def sing(s, t, voices, notes=None, slow=1, tune=None, legato=1.0, acc=.25, bars=None):
        """the tune, or a part of it, by several voices: (voice, octaves up, loudness, place)"""
        q = t; A = tune or (TUNE if s.beats == 4 else TUNE3); A = A if notes is None else A[notes[0]:notes[1]]
        for n, l in A:
            for v, up, g, p in voices: s.play('song', q, v, s.m(n, up), l * slow * legato, g * (1 + .10 * min(3, l * slow) / 3), p, .035 if acc else .08, .28 if acc else .5, .12, acc)
            q += l * slow
        return q
    def answer(s, t, voices, frm=0, to=16, g=1):
        for i in range(frm, to): [s.play('song', t + (i - frm) * s.u, v, s.m(ANSWER[s.name][i], up), s.u * .98, a * g, p, .06, .35, .1, .12) for v, up, a, p in voices]
    def drum(s, t, D, g=1, p=0, twice=True, layer='power', db=0):
        """a stroke; the second player is a little later and stands on the other side"""
        s.k += 1; d = s.db(t) + db; s.lay(layer, t, D.hit(d, s.k), g, p)
        if twice: s.lay(layer, t + s.r.uniform(.006, .014) / s.B, D.hit(d, s.k + 1), g * .7, -p + .1)
    def timp(s, t, root, g=1):
        """a stroke of the timpani, exactly in tune"""
        s.k += 1; w = 41 + (s.m(root) - 41) % 12; v = 5 if s.db(t) > -6 else 3 if s.db(t) > -14 else 2; c = sorted((x for x in timps() if x[0] == v), key=lambda x: abs(x[1] - w))[:2]; x = c[s.k % 2]; s.lay('power', t, bend(x[2], 2 ** ((w - x[1]) / 12)), g, -.12)
    def roll(s, t, beats, root, a=-24, b=-2, g=1):
        w = 41 + (s.m(root) - 41) % 12; v = 5 if b > -8 else 3; x = min((q for q in rolls() if q[0] >= v - 1), key=lambda q: abs(q[1] - w)); y = bend(x[2], 2 ** ((w - x[1]) / 12)); n = int(beats * s.B * SR); y = y[int(.1 * SR):]
        while len(y) < n + SR: k = int(.4 * SR); f = np.linspace(0, 1, k)[:, None]; y = np.concatenate([y[:-k], y[-k:] * (1 - f) + y[k:2 * k] * f, y[2 * k:]]) # it goes on as long as it is needed
        y = y[:n + int(.25 * SR)] / (np.abs(y[:n]).max() + 1e-9); e = 10 ** (np.linspace(a, b, len(y)) / 20); e[-int(.22 * SR):] *= np.linspace(1, 0, int(.22 * SR)); s.lay('power', t, y * e[:, None], g, -.12, 0, False)
    def swell(s, t, sec=4, g=1, p=0):
        """a cymbal that grows and is loudest exactly at beat t"""
        x = raw(VC, f'{VC.root}/{I}Suspended Cymbal {SWELL[sec][7]}/{SWELL[sec]}.wav'); x = flt(x, None, 260); e = np.convolve(np.abs(x).max(1), np.ones(2400) / 2400, 'same'); k = int(np.argmax(e)); x = x / np.abs(x).max(); x = x[:k + int(1.6 * SR)].copy(); x[k:] *= np.exp(-np.arange(len(x) - k) / SR / .35)[:, None]; b = t - k / SR / s.B; c = max(0, int(-b * s.B * SR)); s.lay('power', max(0, b), x[c:], g, p, 0, False)
    def run(s, t, beats, top, n, voices, g=1):
        """a quick scale that arrives at beat t on the step `top`"""
        for i in range(n):
            for v, up, a, p in voices: s.play('power', t - beats + i * beats / n, v, s.m(top - n + i, up), beats / n * 1.1, a * g * (.55 + .45 * i / n), p, 0, .07)
    def fill(s, t, pattern, root, g=1, who='sbd', step=.5):
        """before something changes all sections play the same rhythm"""
        g *= .78
        for i, c in enumerate(pattern):
            if c not in 'xX': continue
            q = t + i * step; f = g * (1 if c == 'X' else .72)
            if 'b' in who: [s.play('power', q, v, n, .4, a * f, p, 0, .12, 0, .3) for v, n, a, p in ((TUBs, s.low(root, 29), .5, .2), (TBNs, s.low(root, 41), .42, .34), (HORNs, s.fit(root, 55, 67)[0], .38, -.3), (TPTs, s.fit(root, 64, 76)[-1], .34, .2))]
            if 's' in who: [s.play('power', q, v, n, .3, a * f, p, 0, .1) for v, n, a, p in ((SPB, s.low(root, 28), .6, 0), (SPC, s.low(root, 36), .5, .34), (SPA, s.fit(root, 55, 66)[1], .42, .12), (SPV, s.fit(root, 67, 79)[-1], .40, -.3))]
            if 'd' in who: s.drum(q, TOML if i < len(pattern) / 2 else TOMH, .34 * f, .3); s.drum(q, SNARE, .20 * f, -.1); s.timp(q, root, .34 * f)
    def beat(s, t, bars, big='X...............', toms='', snare='', sticks='', timp='', roots=None, g=1, step=.25):
        """drums from rows of letters: X strong, x normal, . rest"""
        for b in range(bars):
            for D, row, a, p in ((BIG, big, .62, 0), (BIG2, big, .30, .1), (TOML, toms, .36, .35), (TOMH, toms.replace('x', '.') if toms else '', .22, -.35), (SNARE, snare, .20, -.1), (ROPE, snare, .14, .2), (STICK, sticks, .10, -.4), ('t', timp, .44, 0)):
                for i, c in enumerate(row):
                    if c not in 'xXo': continue
                    q = t + b * s.beats + i * step; f = a * g * {'X': 1, 'x': .62, 'o': .34}[c] * s.r.uniform(.9, 1.06)
                    if D == 't': s.timp(q, (roots or [0])[int((b * s.beats + i * step) // s.u) % len(roots or [0])], f)
                    else: s.drum(q, D, f, p, D not in (SNARE, STICK))
    def crash(s, t, g=1): s.drum(t, CRASH, .30 * g, .2, False); s.drum(t, RIDE, .16 * g, -.3, False)
# ---------- the three pieces
LONE = Voice(SOLO, SOLO)
def chords(P, t, n=16, frm=0, g=1, who='bca', brass='', bg=1, join=1, **o):
    """the chords under the tune, strings and brass"""
    R = ROOTS[P.name]
    for i in range(frm, frm + n, join): P.bed(t + (i - frm) * P.u, R[i], P.u * join, g, who, **o); brass and P.brass(t + (i - frm) * P.u, R[i], P.u * join * .96, bg, brass)
def drive(P, t, n=16, frm=0, g=1, who='bcav', step=.5, high=0): [P.motor(t + (i - frm) * P.u, ROOTS[P.name][i], P.u, g, who, step, high) for i in range(frm, frm + n)]
def harp(P, t, root, g=.16, shape=(0, 2, 3, 4, 5, 4, 3, 2), step=.5, layer='air'):
    c = P.fit(root, 48, 90); [P.lay(layer, t + i * step, HARP.n(c[k % len(c)], 2.4, 0, .9, i), g * (1 if i == 0 else .72), .35 - i % 5 * .12) for i, k in enumerate(shape)]
def arrive(P, bar, root, g=1, sec=4, beats=4, steps=12, top=7):
    """into a new part: a cymbal and the timpani grow, the high ones run up to it"""
    t = bar * P.beats; P.swell(t, sec, .24 * g); P.roll(t - beats, beats, root, -20, -4, .40 * g); P.run(t, 1.5 if P.beats == 4 else 2, top, steps, ((SPV, 1, .34, -.3), (FLs, 1, .22, -.1), (CLs, 0, .20, .1), (PICs, 1, .10, .25), (SPA, 0, .30, .15)), g)
def peaks():
    """high mountains: a horn far away, and then the whole orchestra stands on the summit, twice, the second time a step higher"""
    P = Full(84, 56, 64, 'aeolian', 4, [(0, -21), (4, -16), (11, -13), (12, -11), (17, -6), (19.9, -1), (27.8, 0), (28.05, -16), (33, -13), (37, -7), (39.9, 0), (47.9, 0), (49.5, -6), (52, -13), (56, -23)]); b = lambda n: n * 4
    P.bed(0, 0, 16, 1, 'bc', 2.5, 2); P.bed(b(1), 0, 12, .8, 'wt', 3, 2, .6); P.sing(b(1), ((HORN1, -1, .75, -.2),), (0, 3), 1, acc=0); P.sing(b(2) + 2, ((HORN1, -1, .26, .65),), (0, 3), 1, acc=0); P.drum(0, GONG, .30, 0, False)
    chords(P, b(4), who='bca', atk=.5, rel=1.4); P.sing(b(4), ((HORN1, -1, 1, -.2), (HORN1, -1, .4, -.45)), acc=.1); [harp(P, b(4 + i), ROOTS['aeolian'][i * 2]) for i in range(8)]; drive(P, b(8), 8, 8, .55, 'c'); [P.timp(b(i), 0 if i < 10 else -1, .30) for i in (4, 6, 8, 10)]; P.swell(b(12), 4, .10)
    chords(P, b(12), 8, 0, who='bca'); chords(P, b(16), 8, 8, who='bcav', brass='tu', bg=.8); P.sing(b(12), ((VIO1, 0, .80, -.25), (VIOLA, -1, .40, .1), (CL, 0, .36, .15)), (0, 12)); P.sing(b(16), ((VIO1, 1, .55, -.25), (VIO2, 0, .70, -.1), (CL, 0, .34, .15), (FL, 1, .32, .05), (OB, 0, .30, .1)), (12, 23)); P.answer(b(12), ((HORNS, -1, .55, -.35),))
    drive(P, b(12), 8, 0, .75, 'ca'); drive(P, b(16), 8, 8, .85, 'bcav'); P.beat(b(16), 2, 'x.......x.......', '', 'o..o..o.o..o..o.', '', 'x.......o.......', [-4, -5, -5, 0]); P.beat(b(18), 1, 'X.....x.x.......', 'x.....x.x.x.x...', 'x..x..x.x..x..x.', '', 'X.......x.......', [-4, -1]); P.fill(b(19) + 2, 'X.xx', 0, .9); arrive(P, 20, 0, 1)
    top = ((VIO1, 1, .62, -.3), (VIO2, 0, .62, -.12), (TRUMPET, 0, .78, .22), (FL, 1, .30, 0), (PIC, 1, .10, .2), (OB, 0, .26, .1))
    chords(P, b(20), who='bca', brass='tu', g=.9); P.sing(b(20), top + ((HORNS, -1, .80, -.35),), acc=.45); drive(P, b(20), who='bc'); drive(P, b(20), who='av', step=.25, g=.72)
    for i in range(7): P.beat(b(20 + i), 1, 'X.....x.X.....x.', 'X..x..x.X..x.xx.', 'X..x..x.X.x.x.xx', '..x...x...x...x.', 'X.....x.X...x...', ROOTS['aeolian'][i * 2:i * 2 + 2])
    [P.crash(b(i), g) for i, g in ((20, 1), (22, .7), (24, 1), (26, .8))]; P.fill(b(27), 'X.xxX.X.', 0, 1.1); P.crash(b(27) + 3, .8); P.drum(b(20), GONG, .30, 0, False)
    # suddenly alone in the wind
    P.bed(b(28), 0, 12, .9, 'wt', .4, 2, .3); P.bed(b(31), -2, 8, .9, 'wt', 1.2, 2, .3); P.bed(b(28), 0, 12, .8, 'b', .5, 2); P.bed(b(31), -2, 8, .9, 'bc', 1, 1.5); P.bed(b(33), -1, 4, .9, 'bca', 1, 1.5); P.sing(b(28) + 2, ((OB, 0, .95, .15),), (6, 12), 1.25, acc=0); P.sing(b(31), ((FL, 1, .80, -.2), (CL, 0, .45, .2)), (12, 18), 1.25, acc=0); [harp(P, b(28 + i), r, .22, (0, 1, 2, 4, 6, 4, 2, 1)) for i, r in enumerate((0, 0, 0, -2, -2, -1))]; [P.lay('air', b(q), GLOCK.n(P.m(n, 1), 4, 0, 1.2, q), .10, .4 - q % 2 * .8) for q, n in ((29, 8), (30, 11), (32, 9), (33, 8))]
    for i, r in enumerate((0, 0, 2, 3, 4, 6)): t = b(34 + i); w = ('c', 'ca', 'ca', 'bca', 'bcav', 'bcav')[i]; P.motor(t, r, 4, .95, w, .5 if i < 4 else .25); P.bed(t, r, 4, .8, 'bcav' if i > 2 else 'ca', .3, .5); i > 1 and P.brass(t, r, 3.9, .75, 'tuh' if i > 3 else 'tu', .3, 0, .3); P.beat(t, 1, 'x.......x.......' if i < 4 else 'X...x...X...x...', '' if i < 2 else 'x..x..x.x..x..x.', '' if i < 1 else 'o..o..o.o..o..oo' if i < 4 else 'x.xxx.xxx.xxx.xx', '', 'x.......x.......', [r])
    [P.play('song', b(q), v, P.m(n, u), l, g, p, .15, .4, 0, .1) for q, n, l in ((36, 2, 4), (37, 4, 4), (38, 6, 4), (39, 8, 2)) for v, u, g, p in ((HORNS, -1, .8, -.3), (VIO1, 0, .6, -.2))]; P.fill(b(39) + 2, 'XxXx', 6, 1); P.home = 66; arrive(P, 40, 0, 1.15, 7, 8)
    chords(P, b(40), who='bcav', brass='tu'); P.sing(b(40), ((VIO1, 1, .70, -.3), (VIO2, 0, .62, -.12), (TRUMPET, 0, .86, .22), (FL, 1, .30, 0), (PIC, 1, .12, .2), (OB, 0, .26, .1), (CELLO, -1, .55, .3)), acc=.45); P.answer(b(40), ((HORNS, 0, .55, -.35), (HORNS, -1, .55, -.45)), g=1.05); drive(P, b(40), who='bc'); drive(P, b(40), who='av', step=.25, g=.75, high=2)
    for i in range(7): P.beat(b(40 + i), 1, 'X..x..x.X..x..x.', 'X..x..x.X.xx.xx.', 'X.xxx.x.X.xxx.xx', '..x...x...x...xx', 'X..x..x.X...x...', ROOTS['aeolian'][i * 2:i * 2 + 2], 1.05)
    [P.crash(b(i), g) for i, g in ((40, 1.2), (42, .8), (44, 1.1), (46, .9), (48, .8))]; [P.play('song', b(i), BELL, P.m(n), 7, .34, .1, 0, 3) for i, n in ((40, 4), (42, 4), (44, 1), (46, 3), (47, 7))]; P.drum(b(40), GONG, .36, 0, False); P.fill(b(47), 'X.xxX.xx', 0, 1.1)
    P.brass(b(48), -2, 7.5, .9, 'tuh', .1, .3); P.bed(b(48), -2, 8, 1, 'bcav', .1, 1); P.brass(b(50), -1, 7.5, .8, 'tu', .4, 0); P.bed(b(50), -1, 8, 1, 'bca', .6, 1.5); P.bed(b(52), 0, 16, 1, 'bcav', 1.2, 3); P.timp(b(48), -2, .5); P.drum(b(48), BIG, .6); P.sing(b(51), ((HORN1, -1, 1, -.2),), (0, 3), 1.5, acc=0); P.sing(b(53), ((HORN1, -1, .4, .6),), (0, 3), 1.5, acc=0); [harp(P, b(48 + i), (-2, -2, -1, -1, 0, 0)[i], .2) for i in range(6)]
    return P, (4.6, .42, 5200)
def coast():
    """coast and sea: the oboe sees the water, the sails go up, a storm, and home with everything the orchestra has"""
    P = Full(138, 104, 67, 'mixolydian', 3, [(0, -20), (8, -14), (22, -12), (31.9, -4), (32, -5), (47.5, -3), (48.1, -14), (52, -4), (54.5, -12), (57.5, -3), (60, -9), (63.9, 0), (87.9, 0), (90, -5), (96, -13), (104, -23)]); b = lambda n: n * 3; W6 = ((0, 2, 4, 5, 4, 2), (1, 3, 5, 6, 5, 3))
    for i, r in enumerate((0, -1, 0, 3)): P.bed(b(i * 2), r, 6, .9, 'bcav', 1.2, 1.4)
    [harp(P, b(i), (0, -1, 0, 3)[i // 2], .24, W6[i % 2]) for i in range(8)]; P.swell(b(4), 7, .10, -.4); P.swell(b(8), 4, .09, .4); P.sing(b(2), ((HORN1, -1, .8, -.3),), (0, 3), acc=0); P.sing(b(5), ((HORN1, -1, .35, .6),), (0, 3), acc=0)
    R = ROOTS['mixolydian']; P.sing(b(8), ((OB, 0, 1, .12), (CL, -1, .36, -.2)), acc=.1); chords(P, b(8), g=.62, who='ba', atk=.4)
    for i in range(16): c = P.fit(R[i], 60, 74); P.play('power', b(8 + i), PZC, P.low(R[i], 36), .8, .8, .3, 0, .3); [P.play('power', b(8 + i) + q, PZV, n, .6, .34, -.3, 0, .3) for q in (1, 2) for n in c[:2]]; harp(P, b(8 + i), R[i], .17, W6[i % 2]); i % 2 == 0 and P.drum(b(8 + i), TRI, .10, .5, False, 'air')
    [P.run(b(q), 2, n, 6, ((FLs, 1, .34, -.3), (CLs, 0, .2, -.1))) for q, n in ((12, 4), (16, 4), (20, 6), (24, 7))]
    for i, r in enumerate((3, 3, 1, 1, -1, -1, -1, -1)): t = b(24 + i); P.motor(t, r, 3, .9, 'c' if i < 2 else 'ca' if i < 4 else 'bcav'); P.bed(t, r, 3, .8, 'bca' if i < 4 else 'bcav', .15, .5); P.beat(t, 1, 'x...........' if i < 6 else 'X.....x.x...', '' if i < 3 else 'x.....x.x...', '' if i < 2 else 'o..o..o..o..' if i < 5 else 'x..x..x.xxxx', '', 'x.......x...', [r]); i > 3 and P.brass(t, r, 2.9, .7, 'tu', .1, .1)
    [P.play('song', b(q), v, P.m(n, u), l, g, p, .12, .4, 0, .1) for q, n, l in ((24, 3, 6), (26, 5, 6), (28, 6, 6), (30, 8, 3), (31, 10, 2)) for v, u, g, p in ((HORNS, -1, .7, -.3), (VIO2, 0, .5, -.1))]; P.fill(b(31), 'X.XxX.', -1, .9); arrive(P, 32, 0, .95, 4, 6, 10)
    chords(P, b(32), who='bca', brass='tu', bg=.55); P.sing(b(32), ((VIO1, 0, .72, -.3), (VIO1, 1, .42, -.2), (CL, 0, .34, .15), (FL, 1, .34, .05), (OB, 0, .3, .1)), acc=.35); P.answer(b(32), ((HORNS, -1, .62, -.35),)); drive(P, b(32), g=.85, who='cav')
    for i in range(15): P.beat(b(32 + i), 1, ('X...........', 'x.......x...')[i % 2], ('x.....x.x...', 'x...x...x.x.')[i % 2], ('X...x.x.x.x.', 'X...x.x.x.xx')[i % 2], '', 'X.......x...', [R[i]], .72); i % 4 == 0 and P.crash(b(32 + i), .55)
    P.fill(b(47), 'X.XxXx', 0, .9)
    # the storm: waves of sound, the tune lies deep in the brass
    P.sc, P.name = SCALE['aeolian'], 'aeolian'; r = (0, 0, -2, -2, 0, -4, 3, 3, 0, 0, -2, -4, -1, -1)
    for i in range(12): t = b(48 + i); P.bed(t, r[i], 3, 1.05, 'bcavt', .1, .5); P.motor(t, r[i], 3, .85, 'c' if i % 4 in (0,) else 'ca', .5)
    P.sing(b(48), ((TROMBONE, -1, .95, .3), (TUBA, -2, .6, .15), (CELLO, -1, .4, .3)), (0, 9), acc=.35); P.sing(b(56), ((HORNS, -1, 1, -.3), (TRUMPET, -1, .4, .2)), (12, 15), acc=.35); P.sing(b(58), ((TROMBONE, -1, .8, .3),), (0, 3), acc=.3)
    for q, g in ((52, 1), (57.5, 1.1)): t = b(q); P.swell(t, 3, .34 * g); P.roll(t - 9, 9, 0, -26, -3, .5 * g); P.drum(t, GONG, .34 * g, 0, False); P.drum(t, BIG, .75 * g); P.crash(t, .8 * g); P.run(t, 3, 7, 14, ((SPV, 1, .36, -.3), (SPA, 0, .3, .1), (CLs, 0, .2, .2), (PICs, 1, .12, .3))); [P.run(t + 3 + k * .001, 3, 0, 1, ((SPC, -1, .01, 0),)) for k in (0,)]
    for i in range(12): P.beat(b(48 + i), 1, 'x.......o...', 'x..x..x.x.x.' if i % 4 > 1 else 'o.....o.....', '', '', 'x.....o.x...', [r[i]], .8)
    P.bed(b(60), -1, 6, 1, 'bcav', .1, .4); P.brass(b(60), -1, 5.8, .8, 'tuh', .1, .3); P.motor(b(60), -1, 6, 1, 'bcav', .5); P.home, P.sc, P.name = 69, SCALE['mixolydian'], 'mixolydian'; P.bed(b(62), -1, 6, 1, 'bcav', .1, .4); P.brass(b(62), -1, 5.8, .95, 'tuh', .1, .3); P.motor(b(62), -1, 6, 1, 'bcav', .25)
    for i in range(4): P.beat(b(60 + i), 1, 'X.....x.x...', 'X..x..x.x.xx', 'x..x..x.xxxx' if i < 3 else 'xxxxxxxxxxxx', '', 'X.....x.x...', [-1])
    [P.play('song', b(q), v, P.m(n, u), l, g, p, .1, .3, 0, .2) for q, n, l in ((60, 3, 3), (61, 4, 3), (62, 6, 3), (63, 8, 2)) for v, u, g, p in ((HORNS, -1, .9, -.3), (TRUMPET, 0, .6, .2), (VIO1, 1, .5, -.2))]; P.fill(b(63), 'X.XxXx', -1, 1); arrive(P, 64, 0, 1.1, 7, 9)
    for t, n, no in ((b(64), 16, None), (b(80), 8, (12, 23))):
        f = 0 if n == 16 else 8; chords(P, t, n, f, who='bca', brass='tu', bg=.9); P.sing(t, ((VIO1, 1, .66, -.3), (VIO2, 0, .60, -.12), (TRUMPET, 0, .86, .22), (FL, 1, .32, 0), (PIC, 1, .13, .2), (OB, 0, .28, .1)) + (((HORNS, 0, .5, -.3), (HORNS, -1, .6, -.4)) if f else ()), no, acc=.45); f or P.answer(t, ((HORNS, -1, .75, -.4), (HORNS, 0, .36, -.3))); drive(P, t, n, f, who='bcv'); drive(P, t, n, f, .8, 'a', .25)
        for i in range(n - 1): P.beat(t + b(i), 1, ('X.....x.x...', 'X...x...x...')[i % 2], ('X.....x.x.x.', 'X...x...x.xx')[i % 2], ('X...x.xxx.x.', 'X...x.x.xxxx')[i % 2], ('....x.....x.', '....x...x.x.')[i % 2], 'X.....x.x...', [R[f + i]], .95); i % 2 == 0 and P.crash(t + b(i), 1.1 if i % 8 == 0 else .55)
        P.fill(t + b(n - 1), 'X.XxXx', 0, 1)
    [P.play('song', b(i), BELL, P.m(n), 6, .30, .1, 0, 3) for i, n in ((64, 7), (68, 7), (72, 4), (76, 3), (80, 4), (84, 7))]; P.drum(b(64), GONG, .34, 0, False); P.swell(b(80), 4, .22); P.crash(b(88), .9); P.drum(b(88), BIG, .7); P.timp(b(88), 0, .55)
    for i, (r, n) in enumerate(((0, 4), (-1, 4), (3, 2), (0, 6))): t = b((88, 92, 96, 98)[i]); P.bed(t, r, n * 3, 1, 'bcav', .2 if i == 0 else 1, 1.6); i < 2 and P.brass(t, r, n * 3 - .4, .7, 'tuh' if i == 0 else 'tu', .1 if i == 0 else .5, .2 if i == 0 else 0)
    [harp(P, b(90 + i), (0, 0, -1, -1, -1, -1, 3, 3, 0, 0, 0, 0)[i], .24, W6[i % 2]) for i in range(12)]; P.sing(b(92), ((HORN1, -1, 1, -.3),), (0, 3), acc=0); P.sing(b(95), ((OB, 0, .8, .2),), (0, 3), acc=0); P.sing(b(98), ((HORN1, -1, .5, .6),), (0, 3), acc=0); return P, (3.8, .34, 5600)
def danger():
    """danger: a heart under the ground, a sudden blow, silence, and then the machine marches"""
    P = Full(104, 68, 60, 'dark', 4, [(0, -23), (8, -18), (16, -14), (23.9, -3), (24, 1), (24.7, 1), (25.3, -22), (34, -18), (41.9, -2), (42, -1), (57.9, 0), (58.5, -4), (62, -14), (68, -25)]); b = lambda n: n * 4; R = ROOTS['dark']
    def growl(t, bars, g=1, who='c', low=0, step=.5):
        """three, three and two: the running figure around the home note"""
        for i in range(int(bars * 4 / step)):
            k = i % 8; n = P.m((0, 0, 0, 1, 0, 0, 2, 1)[k] + (0 if (i // 16) % 4 != 3 else -1), -2); f = (1 if k in (0, 3, 6) else .5) * P.r.uniform(.9, 1.08) * g; q = t + i * step
            for c, v, up, a, p in (('b', SPB, -12, .62, 0), ('c', SPC, 0, .60, .32), ('a', SPA, 12, .44, .1), ('v', SPV, 24, .36, -.3), ('n', BNs, 0, .30, -.15)):
                if c in who: P.play('power', q, v, n + up if v is not SPB else 28 + (n - 28) % 12, .3, a * f, p, 0, .09)
    def stab(t, g=1, n=(0, 4, 8)): [P.play('power', t, v, P.m(s, u), .5, a * g, p, 0, .12, 0, .4) for v, u, s, a, p in ((TUBs, -2, n[0], .5, .2), (TBNs, -1, n[0], .45, .34), (TBNs, -1, n[1], .36, .4), (HORNs, 0, n[1], .34, -.3), (TPTs, 0, n[2], .34, .2), (TPTs, 0, 7, .26, .3))]
    heart = lambda t, n, g=1: [(P.drum(t + i * 4, BIG, .75 * g, 0), P.drum(t + i * 4 + .75, BIG, .45 * g, 0)) for i in range(n)]
    heart(0, 24); P.drum(0, GONG, .5, 0, False); [P.bed(b(i), 0, 16, 1, 'b' if i < 8 else 'bc', 1.5, 2) for i in (0, 4, 8, 12, 16, 20)]
    [P.play('ground', b(q), TRV, P.m(n, u), l, .5 * g, p, 1, 1.5, .95) for q, l, g in ((2.5, 9, 1), (6, 8, 1.1), (11, 9, .8), (14, 8, 1)) for n, u, p in ((7, 1, -.4), (8, 1, .3))]
    growl(b(8), 8, .8, 'c'); growl(b(16), 8, .9, 'bcan'); P.sing(b(9), ((CL, -1, 1.1, -.2), (BN, -1, .3, .3)), (0, 6), 1.5, acc=0); P.sing(b(16), ((BN, -1, .9, .25), (CL, -1, .8, -.2), (VIOLA, -1, .5, 0)), (6, 12), 1.5, acc=.1); [P.play('air', b(q), LONE, P.m(n, 2), 6, .20, p, 1.6, 1.8, .8) for q, n, p in ((5, 1, .6), (12, 3, -.6), (19, 1, .5))]
    for i in range(8): [P.play('ground', b(20) + i * 2, v, n + i // 2 + (i > 5), 2, .42, p, .12, .2) for v, n, p in ((TRV, 72, -.3), (TRV, 73, .2), (TRA, 60, .1))]
    [stab(b(17 + i) + q, .55) for i in range(0, 6, 2) for q in (0, 1.5, 3)]; [P.beat(b(20 + i), 1, 'X.....x.....x...', 'x.....x.....x.x.', 'o.oo.ooo.oo.ooo.' if i > 1 else '', '', 'x.....x.....x...', [0]) for i in range(4)]; P.roll(b(22), 8, 0, -22, -2, .6); P.swell(b(24), 7, .34); P.fill(b(23) + 2, 'XxXx', 0, 1)
    # the blow, and nothing after it
    stab(b(24), 2.1, (0, 4, 8)); P.brass(b(24), 0, 1.6, 1.2, 'tuh', .02, .8); [P.play('ground', b(24), v, n, 1.5, .5, p, .01, .5, 0, .5) for v, n, p in ((SPC, 36, .3), (CELLO, 37, .3), (VIO1, 85, -.3), (VIO1, 84, -.2), (VIOLA, 61, .1))]; P.drum(b(24), GONG, .55, 0, False, 'power', 6); P.drum(b(24), BIG, .95); P.crash(b(24), 1.2); P.timp(b(24), 0, .7)
    heart(b(27), 7, 1.1); P.bed(b(26), 0, 32, 1, 'b', 2, 2); [P.play('air', b(q), Voice(BOWED, BOWED), P.m(n, 1), 9, .55, p, 1.8, 2.5, .7) for q, n, p in ((26, 1, -.5), (28, 4, .5), (30, 1, -.4), (32, 3, .4))]; P.sing(b(28), ((LONE, 0, .9, -.15),), (0, 3), 2, acc=0); P.sing(b(31), ((CL, -1, 1, .3),), (3, 6), 2, acc=0); [P.lay('air', b(q) + 2, back(PIANO.n(P.m(n, 0), 2.4, 0, .2, q)), 1.0, p) for q, n, p in ((27, 1, .4), (30, 3, -.4), (33, 1, .3))]
    growl(b(34), 2, .9, 'c'); growl(b(36), 3, .9, 'bca'); growl(b(39), 3, 1, 'bcavn'); P.bed(b(34), 0, 16, 1, 'bct', 1, .5); P.bed(b(38), 1, 8, 1, 'bcat', .3, .5); P.bed(b(40), -1, 8, 1, 'bcavt', .3, .3)
    for i in range(8): t = b(34 + i); i > 1 and [stab(t + q, .45 + i * .06, ((0, 4, 8), (0, 4, 8), (1, 3, 8), (-1, 3, 6))[i // 2]) for q in ((0, 1.5, 3) if i % 2 == 0 else (0,))]; P.beat(t, 1, 'x.....x.....x...', 'x.....x.....x.x.' if i > 1 else '', ('', 'o.....o.....o.o.', 'x..x..x.x..x..x.', 'x.xxx.xxx.xxx.xx')[i // 2], '', 'x.....x.....x...', [(0, 0, 0, 0, 1, 1, -1, -1)[i]])
    [P.play('ground', b(38) + i * 2, v, n + i, 2, .40, p, .1, .2) for i in range(8) for v, n, p in ((TRV, 72, -.3), (TRV, 73, .2))]; P.fill(b(41), 'X.xX.xXx', -1, 1); arrive(P, 42, 0, 1, 7, 8, 12, 7)
    for i in range(16): t = b(42 + i); P.bed(t, R[i], 4, 1, 'bcav', .05, .3, 0); P.brass(t, R[i], 3.8, .55, 'h', .05, .3)
    P.sing(b(42), ((TROMBONE, -1, 1.05, .32), (TUBA, -2, .80, .15), (HORNS, 0, .62, -.35), (HORNS, -1, .62, -.4), (BN, -1, .3, .1)), None, 2, acc=.55, legato=.94); growl(b(42), 16, 1, 'bc'); growl(b(42), 16, .8, 'av', 0, .25)
    for i in range(16): t = b(42 + i); i % 2 and [stab(t + q, .8, (R[i], R[i] + 4, R[i] + 8)) for q in (0, 1.5, 3)]; P.beat(t, 1, 'X.....X.....X...', 'X..x..X..x..X.xx', 'X.xx.xX.xx.xX.xx' if i % 4 < 3 else 'X.xxX.xxX.xxXxxx', '....x.......x...', 'X.....X.....X.x.', [R[i]]); i % 4 == 0 and P.crash(t, 1.1); i % 2 == 0 and P.drum(t + 2, ANVIL, .12, .3, False)
    [P.play('song', b(q), v, P.m(n, u), l, g, p, .08, .3, 0, .3) for q, n, l in ((50, 7, 6), (51.5, 8, 2), (52, 7, 6), (53.5, 6, 2), (54, 8, 6), (55.5, 7, 2), (56, 8, 4), (57, 7, 4)) for v, u, g, p in ((TRUMPET, 0, .60, .25), (VIO1, 1, .60, -.3), (PIC, 1, .10, .1))]; [P.play('song', b(q), BELL, P.m(0, 1), 7, .26, 0, 0, 3) for q in (42, 46, 50, 54)]; P.drum(b(42), GONG, .4, 0, False); P.drum(b(50), GONG, .4, 0, False)
    P.drum(b(58), GONG, .6, 0, False, 'power', 4); P.drum(b(58), BIG, .95); P.crash(b(58), 1); stab(b(58), 1.4); P.brass(b(58), 0, 6, 1, 'tuh', .02, .6); P.bed(b(58), 0, 16, 1, 'bct', .1, 1.5); P.bed(b(62), 0, 24, 1, 'b', 1, 3); heart(b(59), 9, 1.1); growl(b(59), 4, .7, 'c'); P.sing(b(62), ((CL, -1, 1.1, -.2),), (0, 3), 2, acc=0); [P.play('ground', b(q), TRV, P.m(n, 1), 8, .5, p, 1, 2, .9) for q, n, p in ((61, 7, -.4), (61, 8, .3), (65, 7, -.3))]; return P, (3.6, .34, 4600)
