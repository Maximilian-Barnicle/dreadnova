"""Speaks every line of src/lines.json in English and German and writes assets/sound/voice/en.json and de.json.
usage: python3 tools/voice/build_voices.py <model folder> [--lang en,de] [--check <whisper folder>] [--keep <folder for wav files>] [--takes <tries for each line>] [line id or character ...]
needs: pip install sherpa-onnx numpy scipy, and ffmpeg. Model: Supertonic 3 (Supertone, OpenRAIL-M) in the sherpa-onnx form:
https://huggingface.co/Supertone/supertonic-3, converted by the sherpa-onnx project (its release "tts-models"). The folder has to hold duration_predictor, text_encoder, vector_estimator, vocoder (.onnx), tts.json, unicode_indexer.bin, voice.bin.
With names only those lines are made again, everything else in the two files stays."""
import sys, os, re, json, base64, struct, subprocess, difflib, tempfile, unicodedata, numpy as np
from concurrent.futures import ProcessPoolExecutor
from scipy.signal import butter, sosfilt, fftconvolve, lfilter, stft, istft, resample_poly
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); SR = 44100; OUT = ROOT + '/assets/sound/voice'
F1, F2, F3, F4, F5, M1, M2, M3, M4, M5 = range(10)

# ---------- who speaks: a mix of preset voices (so nobody sounds like a voice from the shelf), speed, and what happens to the voice afterwards ----------
CAST = {
    'nine':  dict(mix={M2: .55, M5: .45}, speed=1.0, fx='colossus', takes=5),
    'tow':   dict(mix={F5: .6, F3: .4}, speed=.86, fx='water', takes=4),
    'four':  dict(mix={F5: .5, F1: .5}, speed=.90, fx='kind', takes=4),
    'human': dict(mix={M1: .5, M4: .5}, speed=1.04, fx='human', takes=4),
    'one':   dict(mix={M3: 1}, speed=.9, fx='ghost', takes=5), 'two': dict(mix={F2: 1}, speed=.9, fx='ghost', takes=5), 'three': dict(mix={M4: 1}, speed=.9, fx='ghost', takes=5),
    'five':  dict(mix={M2: 1}, speed=.9, fx='ghost', takes=5), 'six': dict(mix={F4: 1}, speed=.9, fx='ghost', takes=5), 'seven': dict(mix={M2: .5, M4: .5}, speed=.9, fx='ghost', takes=5), 'eight': dict(mix={F3: .5, M5: .5}, speed=.9, fx='ghost', takes=5),
}
# lines that need another speed than the character usually has
SPEED = {'n_bow1': .88, 'n_bow2': .9, 'n_bow3': .84, 'n_sleep': .82, 'n_doom': 1.12, 'n_wake': .95, 'u_bow1': .8, 'u_bow2': .82, 'u_bow3': .82, 'h_wait': 1.2, 'h_glide': 1.12, 'h_air': 1.08, 'h_shoot': 1.18, 'h_did': 1.0, 'h_built': .94, 'h_c1t': 1.12, 'h_c1u': 1.12, 'h_c2t': 1.12}
# lines that have to be acted: other words than the subtitle where the voice needs them (a laugh, a gasp, a pause), how high the best take is (+1 the liveliest, -1 the calmest), and how much louder or softer it is than the others (dB)
ACT = {
    'h_seen':  dict(up=1), 'h_down': dict(up=1),
    'h_did':   dict(up=1, en='Haha! Was that really me?', de='Haha! War das wirklich ich?'),
    'h_shoot': dict(up=1, en='Hey!! They are shooting at me!!', de='Hey!! Die schießen auf mich!!'),
    'h_built': dict(up=-1, db=-3, en='Who built all this? ... And where did they go?', de='Wer hat das alles gebaut? ... Und wo sind sie hin?'),
}
# ---------- tools ----------
def flt(x, lp=None, hp=None, o=2):
    if lp: x = sosfilt(butter(o, lp, 'low', fs=SR, output='sos'), x)
    if hp: x = sosfilt(butter(o, hp, 'high', fs=SR, output='sos'), x)
    return x
def slow(x, k):
    """plays it slower by k: lower, and with a bigger throat"""
    n = int(len(x) / k); return np.interp(np.arange(n) * k, np.arange(len(x)), x)
def env(x, ms=18): return np.sqrt(np.maximum(0, sosfilt(butter(1, 1000 / ms / 6.28, 'low', fs=SR, output='sos'), x * x)))
def octave(x, k=.5):
    """the same words k times as low, same length (phase vocoder)"""
    N, H = 2048, 256; _, _, Z = stft(x, SR, nperseg=N, noverlap=N - H); st = int(round(1 / k)); A, P = np.abs(Z), np.angle(Z); f = np.arange(Z.shape[0]); dp = np.diff(P, axis=1, prepend=P[:, :1]); w = 2 * np.pi * f * H / N
    d = (dp - w[:, None] + np.pi) % (2 * np.pi) - np.pi + w[:, None]; B, D = np.zeros_like(A), np.zeros_like(d)
    for i in range(Z.shape[0] // st): B[i] = A[i * st:(i + 1) * st].max(0) if st > 1 else A[i]; D[i] = d[i * st] * k
    _, y = istft(B * np.exp(1j * np.cumsum(D, axis=1)), SR, nperseg=N, noverlap=N - H); return np.pad(y, (0, max(0, len(x) - len(y))))[:len(x)]
def breath(x, seed=1):
    """the same words as a whisper: keeps the shape of every sound, throws the tone away"""
    N = 1024; _, _, Z = stft(x, SR, nperseg=N, noverlap=N * 3 // 4); r = np.random.default_rng(seed); A = np.abs(Z); k = 9; S = np.stack([np.convolve(A[:, i], np.ones(k) / k, 'same') for i in range(A.shape[1])], 1); _, y = istft(S * np.exp(1j * r.uniform(0, 2 * np.pi, Z.shape)), SR, nperseg=N, noverlap=N * 3 // 4); return flt(np.pad(y, (0, max(0, len(x) - len(y))))[:len(x)], None, 900)
def ring(x, modes, q):
    """a body of metal around the voice: every mode rings when the voice hits it"""
    y = np.zeros_like(x)
    for f, g in modes: w = 2 * np.pi * f / SR; r = np.exp(-np.pi * f / q / SR); y += g * lfilter([1 - r], [1, -2 * r * np.cos(w), r * r], x) * 2
    return y
def comb(x, ms, fb, lp):
    d = int(ms * SR / 1000); a = np.zeros(d + 2); a[0] = 1; k = lp; a[d] = -fb * (1 - k); a[d + 1] = -fb * k; return lfilter([1], a, x)
def room(x, dur, wet, lp, hp=140, seed=3, pre=.0):
    r = np.random.default_rng(seed); n = int(dur * SR); t = np.arange(n) / SR; ir = flt(r.standard_normal(n) * np.exp(-6.2 * t / dur), lp, hp); ir /= np.sqrt((ir ** 2).sum()); w = fftconvolve(x, ir) * wet; o = int(pre * SR); y = np.zeros(len(x) + n + o); y[:len(x)] += x; y[o:o + len(w)] += w; return y
def sway(x, ms, depth, hz, ph=0):
    """a second singer: a delay that breathes"""
    n = np.arange(len(x)); d = (ms + depth * np.sin(2 * np.pi * hz * n / SR + ph)) * SR / 1000; return np.interp(n - d, n, x, left=0)
def norm(x): return x / (np.abs(x).max() + 1e-9)

# ---------- what each throat is made of ----------
def colossus(x, id):
    """tons of iron: a slowed voice, the same words an octave below, a body that rings, and grit"""
    x = norm(slow(x, .82)); e = env(x); low = norm(octave(x)); body = norm(ring(x, [(131, 1), (207, .9), (311, .8), (466, .6), (702, .5), (1180, .35), (1890, .25)], 26)); pipe = norm(comb(flt(x, 4200, 160), 8.7, .62, .35) + .7 * comb(flt(x, 3600, 200), 11.9, .55, .4))
    grit = np.tanh(flt(x, 3400, 180) * 5) * .5; rumble = flt(np.random.default_rng(5).standard_normal(len(x)), 95, 32, 2); rumble = norm(rumble) * norm(env(x, 60)); clear = flt(x, None, 1500, 1)
    y = .95 * x + .46 * flt(low, 520) + .22 * body + .17 * pipe + .15 * grit + .17 * rumble + .95 * clear; y = np.tanh(y * .9) / np.tanh(.9)
    if id == 'n_bow3': y *= np.interp(np.arange(len(y)) / len(y), [0, .45, 1], [1, 1, .55]); y = slow_end(y)
    return room(y, .8, .13, 2600, 90, 7)
def slow_end(x):
    """the current runs out: the last third gets slower and deeper"""
    n = len(x); u = np.arange(int(n * 1.13)) / n; k = np.where(u < .6, 1, 1 - .42 * np.clip((u - .6) / .55, 0, 1) ** 1.3); p = np.cumsum(k); p = p[p < n - 1]; return np.interp(p, np.arange(n), x)
def water(x, id):
    """she speaks out of a lake: a sung voice, its whisper, two reflections of it, and a wave that comes before the first word"""
    x = norm(slow(x, .95)); w = norm(breath(x, 4)); t = np.arange(len(x)) / SR; wob = 1 + .13 * np.sin(2 * np.pi * 4.7 * t + 1) * np.sin(2 * np.pi * .9 * t)
    mid = (.82 * x + .30 * w) * wob; L = .34 * sway(x, 17, 2.6, .55) + .16 * sway(w, 31, 3, .4); R = .34 * sway(x, 23, 3.1, .47, 2) + .16 * sway(w, 26, 3, .43, 1); pre = int(.34 * SR); out = []
    for ch, (s, sd) in enumerate(((L, 11), (R, 12))):
        y = np.concatenate([np.zeros(pre), mid + s]); r = room(np.concatenate([np.zeros(pre), (x[:int(.5 * SR)] * .8 + w[:int(.5 * SR)])[::-1]]), 1.0, 1, 4200, 260, sd); rv = r[pre + int(.5 * SR):][:int(.42 * SR)][::-1]; k = np.zeros_like(y); n = min(len(rv), pre + int(.08 * SR)); k[pre + int(.08 * SR) - n:pre + int(.08 * SR)] = rv[-n:] * np.linspace(0, 1, n) ** 1.6
        out.append(room(y + .55 * k / (np.abs(k).max() + 1e-9), 2.0, .34, 3600, 220, sd, .02))
    return np.stack(out, 1)
def kind(x, id):
    """Number Four: the gentlest of the nine, warm, with only a little metal left"""
    x = norm(slow(x, .93)); g = norm(ring(x, [(523, 1), (784, .8), (1046, .6), (1568, .45)], 60)); return np.stack([room(.9 * x + .16 * g + .18 * sway(x, 19 + 6 * c, 2, .5, c), 1.8, .30, 4200, 240, 21 + c, .015) for c in (0, 1)], 1)
def ghost(x, id):
    """the other seven: hollow, far away, half whisper"""
    x = norm(slow(x, .84)); w = norm(breath(x, 9)); b = norm(ring(x, [(174, 1), (262, .9), (392, .8), (588, .6), (880, .4)], 40)); y = .72 * x + .34 * w + .34 * b + .2 * norm(comb(flt(x, 3800, 220), 7.3, .6, .4)); return room(flt(y, 5200, 130), 1.7, .42, 3000, 170, 31)
def human(x, id):
    x = flt(norm(x), None, 85); e = env(x, 30); return room(x * (e + .05) ** -.28, .28, .05, 5200, 240, 41)
FX = dict(colossus=colossus, water=water, kind=kind, ghost=ghost, human=human)

# ---------- speaking ----------
def lines():
    d = json.load(open(ROOT + '/src/lines.json', encoding='utf8')); src = open(ROOT + '/src/i18n.ts', encoding='utf8').read(); q = r"'((?:[^'\\]|\\.)*)'"
    for v in d.values():
        if 'key' in v: m = re.search(r'\b' + v['key'] + r': \[' + q + ', ' + q + r'\]', src); v['en'], v['de'] = m[1], m[2]
    return d
def styles(model):
    """writes one voice file that holds the mixed voice of every character"""
    b = open(model + '/voice.bin', 'rb').read(); h = struct.unpack('<6q', b[:48]); a = np.frombuffer(b[48:], '<f4'); n1 = h[1] * h[2]; A, B = a[:h[0] * n1].reshape(h[0], n1), a[h[0] * n1:].reshape(h[3], -1); P, Q = [], []
    for c in CAST.values(): P.append(sum(A[i] * k for i, k in c['mix'].items())); Q.append(sum(B[i] * k for i, k in c['mix'].items()))
    f = tempfile.mkstemp('.bin')[1]; open(f, 'wb').write(struct.pack('<6q', len(CAST), h[1], h[2], len(CAST), h[4], h[5]) + np.array(P, '<f4').tobytes() + np.array(Q, '<f4').tobytes()); return f
def start(model, voice, whisper):
    global TTS, EAR; import sherpa_onnx as s; m = model + '/'
    TTS = s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(supertonic=s.OfflineTtsSupertonicModelConfig(duration_predictor=m + 'duration_predictor.onnx', text_encoder=m + 'text_encoder.onnx', vector_estimator=m + 'vector_estimator.onnx', vocoder=m + 'vocoder.onnx', tts_json=m + 'tts.json', unicode_indexer=m + 'unicode_indexer.bin', voice_style=voice), num_threads=1)))
    EAR = {l: s.OfflineRecognizer.from_whisper(encoder=whisper + '/base-encoder.int8.onnx', decoder=whisper + '/base-decoder.int8.onnx', tokens=whisper + '/base-tokens.txt', language=l, task='transcribe', num_threads=1) for l in ('en', 'de')} if whisper else None
NUM = {'1': ('one', 'eins'), '2': ('two', 'zwei'), '3': ('three', 'drei'), '4': ('four', 'vier'), '5': ('five', 'fünf'), '6': ('six', 'sechs'), '7': ('seven', 'sieben'), '8': ('eight', 'acht'), '9': ('nine', 'neun'), '100': ('a hundred', 'hundert')}
def plain(t, lang): t = re.sub(r'\d+(st|nd|rd|th)?', lambda m: NUM.get(re.sub(r'\D', '', m[0]), (m[0],) * 2)[lang == 'de'] + (m[1] or '' if lang == 'en' else ''), t.lower()); return re.sub(r'[^a-zäöüß]+', ' ', t).strip()
def hear(x, lang):
    if x.ndim > 1: x = x.mean(1)
    y = resample_poly(x, 160, 441).astype(np.float32); y = np.concatenate([np.zeros(4800, np.float32), y / (np.abs(y).max() + 1e-9) * .8, np.zeros(9600, np.float32)]); st = EAR[lang].create_stream(); st.accept_waveform(16000, y); EAR[lang].decode_stream(st); return st.result.text.strip()
def like(a, b): return max(difflib.SequenceMatcher(None, x.replace(' ', ''), b.replace(' ', '')).ratio() for x in (a, re.sub(r'\bneun\b', 'neunten', a)))
def trim(x, db=-48, pad=.012):
    a = np.abs(x) if x.ndim == 1 else np.abs(x).max(1); w = np.where(a > a.max() * 10 ** (db / 20))[0]; p = int(pad * SR); return x[max(0, w[0] - p):w[-1] + p]
def level(x, db=-17):
    """the loudest 300 ms of every line are equally loud; a soft ceiling keeps the peaks under -1 dB"""
    m = x if x.ndim == 1 else x.mean(1); p = m * m; w = min(len(p), int(.3 * SR)); c = np.cumsum(np.concatenate([[0], p])); x = x * 10 ** (db / 20) / np.sqrt(((c[w:] - c[:-w]) / w).max() + 1e-12); a = np.abs(x); return np.where(a > .55, np.sign(x) * (.55 + .34 * np.tanh((a - .55) / .34)), x)
def pitch(x):
    """how high somebody speaks: the middle of all voiced moments in Hz"""
    x = flt(x, 900, 70); n = int(.08 * SR); top = np.sqrt((x * x).mean()) * .5; P = []
    for i in range(0, len(x) - n, SR // 100):
        w = x[i:i + n] - x[i:i + n].mean()
        if np.sqrt((w * w).mean()) > top: c = np.fft.irfft(np.abs(np.fft.rfft(w * np.hanning(n), 8192)) ** 2); lo = SR // 330; k = lo + c[lo:SR // 75].argmax(); P += [SR / k] if c[k] > .45 * c[0] else []
    return float(np.median(P)) if P else 0.
def spoken(y):
    """seconds until the last word is over; the echo after it does not count"""
    e = env(y if y.ndim == 1 else y.mean(1), 40); return round((np.where(e > e.max() * .07)[0][-1] + 1) / SR, 2)
def make(job):
    import sherpa_onnx as s
    id, who, text, lang, keep, takes = job; c = CAST[who]; act = ACT.get(id, {}); best = None; top = None
    for k in range(takes or (9 if act else c['takes'])):
        g = s.GenerationConfig(); g.sid = list(CAST).index(who); g.speed = SPEED.get(id, c['speed']); g.num_steps = 24; g.extra = {'lang': lang}; x = trim(np.array(TTS.generate(act.get(lang, text), g).samples, np.float64), -42)
        y = trim(FX[c['fx']](x, id), -50); f = min(len(y), int(.03 * SR)); y[-f:] = (y[-f:].T * np.linspace(1, 0, f)).T; y = level(y) * 10 ** (act.get('db', 0) / 20)
        if not EAR: best = (1, 1, y, '', ''); break
        raw, h = hear(x, lang), hear(y, lang); q, q2 = like(plain(raw, lang), plain(text, lang)), like(plain(h, lang), plain(text, lang))
        if act and min(q, q2) > .93:
            f = pitch(x); f = act['up'] * f if f < 205 else 205 - f  # higher than that he would sound like somebody else
            if top is None or f > top: top = f; best = (q, q2, y, raw, h)
        elif top is None and (not best or min(q, q2) + .1 * q2 > min(best[:2]) + .1 * best[1]): best = (q, q2, y, raw, h)
        if not act and min(q, q2) > .97: break
    q, q2, y, raw, h = best; ch = 1 if y.ndim == 1 else 2
    w = (keep or tempfile.gettempdir()) + f'/{lang}_{id}'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-c:a', 'pcm_s16le', w + '.wav'], input=y.astype(np.float32).tobytes(), check=True); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w + '.wav', '-c:a', 'libmp3lame', '-b:a', '112k' if ch == 2 else '72k', w + '.mp3'], check=True)
    return id, lang, spoken(y), base64.b64encode(open(w + '.mp3', 'rb').read()).decode(), q, raw, q2, h
if __name__ == '__main__':
    a = sys.argv[1:]; opt = lambda n, d=None: (a.pop(a.index(n) + 1), a.remove(n))[0] if n in a else d; langs, ear, keep, takes = opt('--lang', 'en,de').split(','), opt('--check'), opt('--keep'), int(opt('--takes', 0)); model, only = a[0], a[1:]; L = lines(); voice = styles(model); os.makedirs(OUT, exist_ok=True); keep and os.makedirs(keep, exist_ok=True)
    jobs = [(i, v['who'], v[l], l, keep, takes) for l in langs for i, v in L.items() if not only or i in only or v['who'] in only]; done = {l: json.load(open(f'{OUT}/{l}.json')) if only and os.path.exists(f'{OUT}/{l}.json') else {} for l in langs}
    with ProcessPoolExecutor(os.cpu_count(), initializer=start, initargs=(model, voice, ear)) as ex:
        for id, l, sec, d, q, raw, q2, h in ex.map(make, jobs): done[l][id] = {'s': sec, 'd': d}; print(f"{'ok ' if min(q, q2) > .85 else 'LOOK'} {l} {id:9} {sec:5.2f}s clean {q:.2f} finished {q2:.2f} {h if q2 < .97 else ''}{'  | clean: ' + raw if q < .97 else ''}", flush=True)
    for l in langs: json.dump({i: done[l][i] for i in L if i in done[l]}, open(f'{OUT}/{l}.json', 'w'), separators=(',', ':')); print(l, len(done[l]), 'lines', round(sum(x['s'] for x in done[l].values())), 's', os.path.getsize(f'{OUT}/{l}.json') // 1024, 'KB')
    os.unlink(voice)
