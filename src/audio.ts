import { settings } from './settings';
import { Music } from './music'; import { pack, type Pack } from './files';
/** All sounds are recordings, layered in tools/sound/build_bank.py and packed by tools/pack_sound.mjs. This file places them in the world:
 *  direction, distance, echo, five buses and a limiter. The same code renders film sound offline (`at` = film time). */
type P3 = { x: number; y: number; z: number }; type Bus = 'weapon' | 'boss' | 'world' | 'ui';
type Opt = { g?: number; r?: number; p?: P3 | null; pan?: number; bus?: Bus; wet?: number; at?: number; dur?: number; duck?: number; i?: number; lp?: number; big?: boolean; dry?: boolean };
/** spoken lines against everything else */ const VOICE = 2.7;
/** dB between the buses */
const LEVEL: Record<Bus, number> = { weapon: .27, boss: .52, world: .5, ui: .5 };
/** One sound: the seconds of its loop (0 = none) and its recordings, which take turns: where they lie in which file */ type Src = { l: number; at: [number, number][]; from: string; p: Pack };
/** the files that hold the sounds of a guardian. They are decoded when he is near, because a blow must be heard in the moment it lands */ const SETS: Record<string, string[]> = { colossus: ['both', 'nine'], undertow: ['both', 'tow'] };
const weight = (L: AudioBuffer[]) => L.reduce((n, b) => n + b.length * b.numberOfChannels * 4, 0);
/** Nuvok's melody, in half tones. He knows one note at the start and gets one more from every guardian. */
export const TUNE = [0, 7, 3, 5, 2, 10, 8, 12];
/** the sounds of Undertow: name in the bank and how it is played */
const HER: Record<string, [string, object]> = { towroar: ['u_roar', { g: 1.15, wet: .5, duck: 9 }], song: ['u_song', { wet: .5, duck: 4 }], rain: ['u_rain', { g: 1.2, duck: 6 }], blade: ['u_blade', { duck: 2 }], burst: ['u_burst', { duck: 4 }], drop: ['u_drop', {}], rise: ['u_song', { r: .75, g: 1, duck: 5 }], shard: ['u_shard', { g: .8, wet: .15 }], pearl: ['u_pearl', { g: 1.2, wet: .4, duck: 9 }], mirror: ['u_mirror', { duck: 6 }], dark: ['u_dark', { g: 1.5, duck: 2 }], wallrise: ['u_wall', { duck: 6 }], skyrise: ['u_skyrise', { bus: 'boss', big: false, p: undefined, duck: 14 }], skyfall: ['u_skyfall', { p: undefined, big: false, g: 1.2, duck: 18 }], skybreak: ['u_skybreak', { p: undefined, big: false, g: 1.1, duck: 12 }], gold: ['u_gold', { p: undefined, big: false, g: .8 }], towdie: ['u_die', { g: 1.1, wet: .5, duck: 10 }] };
export class Sound {
  c: BaseAudioContext | null = null; out!: GainNode; at: number | null = null; music: Music | null = null;
  private bus = {} as Record<Bus, GainNode>; private mus!: GainNode; private mouth!: GainNode; private back: GainNode[] = []; private wetB!: GainNode; private lid!: BiquadFilterNode; private lidM!: BiquadFilterNode; private down = false; /** under water: how deep, how near the next bubbles are */ sink = 0; ventAt = 99; private valley!: GainNode; private hall!: GainNode; private buf = new Map<string, AudioBuffer[]>(); private raw = new Map<string, Src>(); private files = new Map<string, Promise<void>>(); private coming = new Map<string, Promise<void>>(); /** when each sound was heard last */ private used = new Map<string, number>(); private tick = 0; private last = new Map<string, number>(); private beds = new Map<string, { g: GainNode; f: BiquadFilterNode; s: AudioBufferSourceNode }>(); private ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0 }; private birdT = 3;
  /** Decoded sound is thirty times larger than its file. This many bytes may stay in memory; what nobody has heard for the longest time goes first and is decoded again when it is needed. */ room = ['low', 'phone', 'lite'].includes(settings.quality) ? 80e6 : 260e6; size = 0; /** the guardian who is near */ private stage = '';
  get now() { return this.at ?? this.c!.currentTime; }
  start() {
    if (this.c) { (this.c as AudioContext).resume(); return; } try { this.c = new AudioContext(['low', 'phone'].includes(settings.quality) ? { sampleRate: 32000, latencyHint: 'interactive' } : { latencyHint: 'interactive' }); } catch { return; } this.build(); this.load().catch(e => console.warn('sound', e));
  }
  /** wires buses, echoes and limiter on any audio context */
  build(c = this.c!) {
    this.c = c; const G = (v: number, to?: AudioNode) => { const g = c.createGain(); g.gain.value = v; to && g.connect(to); return g; };
    this.out = G(settings.volume, c.destination); const clip = c.createWaveShaper(), cv = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 1.5, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .7 ? a : .7 + .18 * Math.tanh((a - .7) / .18)); } clip.curve = cv; clip.connect(this.out);
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -7; lim.knee.value = 5; lim.ratio.value = 14; lim.attack.value = .002; lim.release.value = .14; lim.connect(G(1 / 1.5, clip)); const mix = G(.42, lim), sea = this.lid = c.createBiquadFilter(), high = this.lidM = c.createBiquadFilter(); for (const f of [sea, high]) { f.type = 'lowpass'; f.frequency.value = 21000; f.Q.value = .3; const g = G(1, mix); this.back.push(g); f.connect(g); }
    for (const b in LEVEL) this.bus[b as Bus] = G(LEVEL[b as Bus], b === 'ui' ? mix : sea); this.mus = G(1, high); this.wetB = G(.5, mix); this.mouth = G(VOICE * settings.voices, mix); this.valley = G(1); this.hall = G(1);
    // two echoes: open valley (single far reflections, then a dark tail) and the iron yard of the boss
    const ir = (len: number, taps: [number, number][], tail: number, dark: number, dec: number) => { const n = Math.round(len * c.sampleRate), b = c.createBuffer(2, n, c.sampleRate); let z = 11; for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let l = 0; for (let i = 0; i < n; i++) { z = (z * 48271) % 2147483647; const t = i / n; l += (z / 1073741823 - 1 - l) * dark * (1 - t * .7); d[i] = l * tail * Math.min(1, i / (c.sampleRate * .03)) * Math.exp(-dec * t); } for (const [t, v] of taps) { const o = Math.round((t + ch * .011) * c.sampleRate), w = Math.round(.03 * c.sampleRate); let m = 0; for (let i = 0; i < w && o + i < n; i++) { z = (z * 48271) % 2147483647; m += (z / 1073741823 - 1 - m) * .3; d[o + i] += m * v * (1 - i / w); } } } const r = c.createConvolver(); r.normalize = true; r.buffer = b; return r; };
    this.valley.connect(ir(3.2, [[.19, .8], [.43, .5], [.78, .34], [1.3, .2]], .5, .22, 5)).connect(G(.5, mix)); this.hall.connect(ir(1.7, [[.03, .7], [.071, .55], [.12, .4]], .9, .5, 5)).connect(G(.55, mix)); this.music = new Music(c, this.mus, this);
  }
  /** fetches a file of sounds; nothing in it is decoded yet */
  bring(n: string): Promise<void> { let p = this.files.get(n); if (!p) { p = pack(`sound/${n}.pk`).then(P => { for (const k in P.list) this.raw.set(k, { ...P.list[k], from: n, p: P }); }); this.files.set(n, p); p.catch(() => this.files.delete(n)); } return p; }
  /** the sounds of the first minute are decoded at once, all others when they are heard for the first time */
  async load() { await this.bring('near'); await this.set(['near']); }
  /** decodes whole files, all sounds side by side */ private set(files: string[]) { return Promise.all([...this.raw].filter(([, s]) => files.includes(s.from)).map(([n]) => this.get(n))); }
  /** all other files, one after the other, while the game already runs */
  async rest() { for (const n of ['near', 'world', 'nuvok', 'both', 'nine', 'tow']) await this.bring(n).catch(() => { /* asked for again when it is needed */ }); for (const w in SETS) await this.music?.bring?.(w).catch(() => {}); }
  /** for films: everything, decoded */ async all() { this.room = Infinity; await this.rest(); await Promise.all([...this.raw.keys()].map(n => this.get(n))); for (const w in SETS) await this.music!.all(w); }
  /** decodes one sound */
  get(n: string): Promise<void> {
    const s = this.raw.get(n), was = this.coming.get(n); if (was || !s || this.buf.has(n)) return was ?? Promise.resolve();
    const p = (async () => { try { const L = await Promise.all(s.at.map(([a, l]) => this.c!.decodeAudioData(s.p.of(a, l)))); this.buf.set(n, L); this.size += weight(L); this.used.set(n, ++this.tick); this.trim(n); } catch (e) { console.warn('sound', n, e); /* a broken one stays silent */ this.raw.delete(n); } this.coming.delete(n); })(); this.coming.set(n, p); return p;
  }
  private trim(but: string) {
    if (this.size <= this.room) return; const stay = ['near', ...SETS[this.stage] ?? []], L = [...this.buf.keys()].filter(n => n !== but && !this.beds.has(n) && !stay.includes(this.raw.get(n)!.from)).sort((a, b) => this.used.get(a)! - this.used.get(b)!);
    for (const n of L) { this.size -= weight(this.buf.get(n)!); this.buf.delete(n); if (this.size <= this.room) return; }
  }
  /** a guardian is near ('' = nobody): all of his sounds are decoded before the fight */
  async near(who: string) { if (!this.c || this.stage === who) return; this.stage = who; if (!who) return; try { for (const f of SETS[who]) await this.bring(f); if (this.stage === who) await this.set(SETS[who]); } catch { /* no connection: once more in a moment */ setTimeout(() => { if (this.stage === who) this.stage = ''; }, 3000); } }
  volume() { if (this.c) { this.out.gain.value = settings.volume; this.mouth.gain.value = VOICE * settings.voices; } }
  // ---- spoken lines: one file for each language, made by tools/voice
  private tongue = ''; private book: Pack | null = null; private said = new Map<string, AudioBuffer>(); private open: { s: AudioBufferSourceNode; v: GainNode }[] = []; private turn = 0;
  /** loads the lines of one language */
  async speak(lang: string) { if (this.tongue === lang) return; this.tongue = lang; this.book = null; this.said.clear(); this.asked.clear(); try { const P = await pack(`sound/${lang}.pk`); if (this.tongue === lang) this.book = P; } catch { if (this.tongue === lang) this.tongue = ''; /* the game works without voices too, the subtitles stay */ } }
  /** how many seconds a line takes, 0 when it is not there */ lasts(id: string) { return this.book?.list[id]?.s ?? 0; }
  /** true when the line is decoded, or being decoded */ knows(id: string) { return this.said.has(id) || this.asked.has(id); } private asked = new Set<string>();
  /** decodes a line, so that it can start at once */
  async learn(id: string) { const b = this.book, l = b?.list[id]; if (!b || !l || !this.c || this.said.has(id)) return; this.asked.add(id); const x = await this.c.decodeAudioData(b.of(l.at[0][0], l.at[0][1])); if (this.book === b) this.said.set(id, x); }
  /** gives the memory of lines back that are not needed any more */
  forget(which: RegExp) { for (const id of [...this.asked]) if (which.test(id)) { this.asked.delete(id); this.said.delete(id); } }
  /** a line, from a place in the world or (without p) from the hero. Everything else steps back while somebody speaks. */
  voice(id: string, o: { p?: P3 | null; who?: string } = {}) {
    const c = this.c, l = this.book?.list[id]; if (!c || !l || !settings.voices) return; const b = this.said.get(id); if (!b) { const n = this.turn, asked = performance.now(); this.learn(id).then(() => { /* too late is worse than never */ if (n === this.turn && this.said.has(id) && performance.now() - asked < 1200) this.voice(id, o); }, () => { /* a broken line stays silent */ }); return; }
    const t = this.now, ghost = o.who === 'ghost'; let g = ghost ? .8 : o.who === 'human' ? .8 : 1, pan = 0, far = 0; if (o.p) { const dx = o.p.x - this.ear.x, dz = o.p.z - this.ear.z, d = Math.hypot(dx, o.p.y - this.ear.y, dz); pan = d > .5 ? (dx * this.ear.rx + dz * this.ear.rz) / d * .5 * Math.min(1, d / 8) : 0; far = Math.min(1, d / 120); /* a story has to be heard: far voices get softer, never lost */ g *= 1 - .45 * far; }
    const s = c.createBufferSource(), v = c.createGain(), q = c.createStereoPanner(); s.buffer = b; v.gain.value = g; q.pan.value = Math.max(-1, Math.min(1, pan)); s.connect(v).connect(q); q.connect(this.mouth); if (o.p) { const w = c.createGain(); w.gain.value = (.16 + .3 * far) * settings.voices; q.connect(w); w.connect(this.inHall ? this.hall : this.valley); }
    s.start(t); const e = { s, v }; this.open.push(e); s.onended = () => { this.open = this.open.filter(x => x !== e); };
    if (!ghost) this.back.forEach((f, i) => { const m = f.gain; m.cancelScheduledValues(t); m.setTargetAtTime(i ? .36 : .5, t, .06); m.setTargetAtTime(1, t + l.s, .3); });
  }
  /** whoever is speaking stops */
  hush(fade = .12) { this.turn++; if (!this.c) return; const t = this.now; for (const { s, v } of this.open) { v.gain.setTargetAtTime(0, t, fade / 3); try { s.stop(t + fade * 2); } catch { /* already over */ } } this.open = []; for (const f of this.back) { f.gain.cancelScheduledValues(t); f.gain.setTargetAtTime(1, t, .2); } }
  listen(p: P3, yaw: number) { Object.assign(this.ear, { x: p.x, y: p.y, z: p.z, rx: Math.cos(yaw), rz: -Math.sin(yaw) }); }
  play(name: string, o: Opt = {}) {
    const c = this.c, src = this.raw.get(name); if (!c || !src) return; const B = this.buf.get(name); if (!B) { const asked = performance.now(); if (this.at === null) void this.get(name).then(() => { /* a moment late is fine, later is worse than never */ if (this.buf.has(name) && performance.now() - asked < 180) this.play(name, o); }); return; } this.used.set(name, ++this.tick);
    let i = o.i ?? Math.floor(Math.random() * B.length); if (o.i === undefined && B.length > 1 && i === this.last.get(name)) i = (i + 1) % B.length; this.last.set(name, i); const b = B[i % B.length], loop = src.l;
    let g = o.g ?? 1, pan = o.pan ?? 0, lp = o.lp ?? 0, t = this.now + (o.at ?? 0), far = 0; if (o.p) { const dx = o.p.x - this.ear.x, dy = o.p.y - this.ear.y, dz = o.p.z - this.ear.z, d = Math.hypot(dx, dy, dz), ref = o.big ? 26 : 9; g *= ref / (ref + Math.max(0, d - ref * .35) * (o.big ? .7 : .9)); const side = d > .5 ? (dx * this.ear.rx + dz * this.ear.rz) / d : 0, front = d > .5 ? (dx * this.ear.rz - dz * this.ear.rx) / d : 1; pan = side * (o.big ? .42 : .68) * Math.min(1, d / 6); far = Math.min(1, d / 160); lp = Math.min(lp || 2e4, 19000 / (1 + (d / (o.big ? 70 : 38)) ** 1.6)) * (front < -.2 ? .62 : 1); if (d > 40) t += Math.min(.5, (d - 40) / 340); if (g < .004) return; }
    const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = (o.r ?? 1) * (.975 + Math.random() * .05); const v = c.createGain(); v.gain.value = g; let n: AudioNode = s; if (lp && lp < 15000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(300, lp); f.Q.value = .4; n.connect(f); n = f; } n.connect(v); const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); v.connect(p); p.connect(o.dry ? this.wetB : this.bus[o.bus ?? 'world']);
    const wet = (o.wet ?? .12) * (1 + far * 1.6); if (wet > 0) { const w = c.createGain(); w.gain.value = wet; p.connect(w); w.connect(this.inHall ? this.hall : this.valley); }
    if (loop) { s.loop = true; s.loopStart = .2; s.loopEnd = .2 + loop; const D = o.dur ?? 1; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .04); v.gain.setValueAtTime(g, t + D); v.gain.linearRampToValueAtTime(0, t + D + .18); s.start(t, .2 + Math.random() * loop * .5); s.stop(t + D + .2); } else if (o.dur) { v.gain.setValueAtTime(g, t + o.dur); v.gain.linearRampToValueAtTime(0, t + o.dur + .12); s.start(t); s.stop(t + o.dur + .14); } else s.start(t);
    if (o.duck) { const m = this.mus.gain, k = 10 ** (-o.duck / 20); m.cancelScheduledValues(t); m.setTargetAtTime(k, t, .012); m.setTargetAtTime(1, t + .12 + o.duck * .03, .22); }
  }
  inHall = false;
  /** steady background: fades one loop to a volume */
  private bed(n: string, g: number, rate = 1, lp = 0, wet = 0, dry = false) {
    const c = this.c!, t = this.now; let b = this.beds.get(n); if (!b) { if (g < .003) return; const B = this.buf.get(n); if (!B) { void this.get(n); return; } this.used.set(n, ++this.tick); const s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(); s.buffer = B[0]; s.loop = true; s.loopStart = .2; s.loopEnd = .2 + this.raw.get(n)!.l; f.type = 'lowpass'; f.frequency.value = lp || 20000; v.gain.value = 0; s.connect(f).connect(v); v.connect(dry ? this.wetB : this.bus.world); if (wet) { const w = c.createGain(); w.gain.value = wet; v.connect(w).connect(this.valley); } s.start(t, .2 + Math.random()); b = { g: v, f, s }; this.beds.set(n, b); }
    b.g.gain.setTargetAtTime(g, t, .12); b.s.playbackRate.setTargetAtTime(rate, t, .1); if (lp) b.f.frequency.setTargetAtTime(lp, t, .15); if (g < .001 && b.g.gain.value < .0015) { try { b.s.stop(t + .5); } catch { /* already stopped */ } this.beds.delete(n); }
  }
  // ---- what the game calls ----
  /** k: how far the great star was charged */
  shot(kind: string, hand: number, k = 1) { const pan = hand ? .22 : -.22; if (kind === 'third') this.play('shot3', { pan, bus: 'weapon', wet: .1 }); else if (kind === 'fan') this.play('shot3', { pan: pan * 2, r: 1.18, bus: 'weapon', wet: .16, duck: 1.5, g: 1.7 }); else if (kind === 'charge') this.play('charged', { bus: 'weapon', wet: .3, r: 1.22 - .22 * k, duck: 4 + 4 * k, g: .9 + 1.0 * k }); else if (kind === 'bounce') this.play('bounce', { pan, bus: 'weapon', wet: .16, duck: 1.5 }); else this.play('shot', { pan, bus: 'weapon', wet: .2, duck: 3, g: 1.65 }); }
  /** the claws spring open; the great star is full */
  charging() { this.play('chargeup', { bus: 'weapon', wet: .1, g: 1.1 }); } full() { this.play('ready', { bus: 'weapon', wet: .2, duck: 3, g: 1.3 }); }
  hit(target: boolean, p?: P3, great = 0) { if (great) this.play('starburst', { p, big: true, bus: 'boss', wet: .3, r: 1.2 - .2 * great, duck: 5 + 5 * great, g: .55 + .75 * great }); if (target) this.play('hitmark', { bus: 'weapon', wet: 0, g: great ? 1.5 : 1 }); else if (!great) this.play('hitworld', { p, bus: 'world' }); }
  blast(p: number) { this.play('charged', { g: .7 + p * .5, r: 1.1 - p * .25, bus: 'weapon', wet: .35, duck: 6 }); this.play('boom', { g: .3 + p * .6, bus: 'weapon' }); }
  break(p?: P3) { this.play('splinter', { p }); } drone(p?: P3) { this.play('dronedown', { p, big: true, wet: .3, duck: 2 }); }
  jump(n: number) { this.play(n ? 'flip' : 'jump', { g: 1 + n * .1, r: 1 + n * .05 }); if (this.suited) this.play('stepsuit', { g: .7 }); }
  land(v: number) { const k = Math.min(1, v / 22); this.play('land', { g: .5 + k * .7 }); if (v > 10) this.play('landhard', { g: .4 + k * .7, wet: .2 }); if (this.suited && v > 5) this.play('stepsuit', { g: 1.3, r: .8 }); }
  suited = false;
  step(kind: 'snow' | 'wet' | 'rock' | 'grass', speed = 6) { const g = .62 + Math.min(.6, speed * .045); this.play('step' + kind, { g, pan: Math.random() * .2 - .1, wet: .05 }); if (this.suited) this.play('stepsuit', { g: g * .8, wet: .02 }); }
  /** the leg cuts the air, or it hits */
  kick(h: boolean, kind = 'snap') { const big = kind === 'spin' || kind === 'fly' || kind === 'stomp' || kind === 'axe'; if (!h) { this.play('flip', { g: big ? 1 : .8, r: kind === 'round' ? 1.12 : kind === 'stomp' ? .8 : .95 }); if (big && this.suited) this.play('stepsuit', { g: .8, r: 1.2 }); return; } this.play('kick', { bus: 'weapon', duck: big ? 3.5 : 2, g: big ? 1.25 : 1, r: big ? .86 : 1.02 }); if (big) this.play('landhard', { bus: 'weapon', g: .55, r: 1.35 }); }
  /** both feet on the ground out of the air */ pound(suit: boolean) { this.play('landhard', { g: suit ? 1.3 : .8, r: suit ? .85 : 1, wet: .25, duck: suit ? 3 : 0 }); if (suit) { this.play('step', { bus: 'weapon', g: .75, r: 1.45, wet: .2 }); this.play('kick', { bus: 'weapon', g: .7, r: .7 }); } }
  wings(open: boolean) { this.play(open ? 'wingsout' : 'wingsin', { wet: .2 }); } whoosh(on: boolean) { this.play('flip', { g: .85, r: on ? 1.05 : .95 }); } view(on: boolean) { this.play('switch', { bus: 'ui', r: on ? 1.05 : .92 }); }
  overheat() { this.play('overheat', { bus: 'weapon', wet: .15 }); } dry() { this.play('dry', { bus: 'weapon', wet: 0 }); } splash(v: number, p?: P3) { this.play('splash', { p, g: Math.min(1.4, .4 + v * .08) }); }
  thud(v: number, p?: P3) { if (v > 1.7) this.play('slam', { p, big: true, bus: 'boss', wet: .35, g: Math.min(1.25, .6 + v * .28), duck: 5 }); this.play('step', { p, big: true, bus: 'boss', wet: .22, g: Math.min(1.3, .55 + v * .45), duck: v > .8 ? 2.5 : 1 }); }
  roar(p?: P3) { this.play('roar', { p, big: true, bus: 'boss', wet: .5, g: 1.2, duck: 9 }); }
  cue(id: string, s: number, p?: P3) {
    const B = { p, big: true, bus: 'boss' as Bus, wet: .25 }; if (id === 'charge') { this.play('warn', { ...B, duck: 4 }); s > 2.4 ? this.play('novacharge', { ...B, r: 2.6 / s, dur: s, duck: 6 }) : this.play('beamcharge', { ...B, r: 2.0 / s, dur: s, duck: 5 }); } else if (id === 'beam') { this.play('beamstart', { ...B, duck: 7 }); this.play('beam', { ...B, dur: s, duck: 5 }); this.play('beam', { ...B, dur: s, r: .5, g: .6 }); }
    else if (id === 'hush' || id === 'name') this.play(id, { bus: 'boss', i: s, wet: .2, g: id === 'name' ? 1.15 : 1, duck: id === 'name' ? 9 : 15 });
    else if (HER[id]) { const [n, o] = HER[id]; this.play(n, { ...B, wet: .3, ...o, ...(id === 'drop' ? { g: Math.min(1, .3 + s * .1) } : {}) }); }
    else if (id === 'servo') { this.play('servo', { ...B, duck: 3 }); this.play('swing', { ...B, at: .35, g: .8 }); } else if (id === 'rocket') this.play('rocket', { ...B, g: .8 }); else if (id === 'salvo') this.play('salvo', { ...B, duck: 3 }); else if (id === 'magnet') this.play('magnet', { ...B, duck: 5 }); else if (id === 'throw') this.play('sawthrow', { ...B, g: .9, duck: 1.5 }); else if (id === 'bloom') this.play('bloom', { ...B, duck: 2, g: 1.9 }); else if (id === 'bell') this.play('bell', { ...B, wet: .6, r: 2 ** ([0, 1, 3, 7, 8, 10, 11, 12][s] / 12), duck: 4 }); else if (id === 'doom') { this.play('doomrise', { bus: 'boss', wet: .4, duck: 16 }); this.play('doom', { bus: 'boss', wet: .15, at: 3.3, duck: 16 }); } else if (id === 'doomfire') this.play('doomfire', { bus: 'boss', wet: .5, g: 1.2, duck: 20 }); else if (id === 'doomfail') this.play('doomfail', { ...B, wet: .4, duck: 8 }); else if (id === 'nova') { this.play('nova', { ...B, g: 1.3, wet: .5, duck: 14 }); }
  }
  /** one sound by name: missiles, shield, saws */
  /** the volcano. The light is there at once, the sound comes "late" seconds after it, dull and from its direction */
  erupt(p: P3, power: number, late: number) { void this.get('erupt').then(() => { const dx = p.x - this.ear.x, dz = p.z - this.ear.z, d = Math.hypot(dx, dz) || 1; this.play('erupt', { at: late, pan: (dx * this.ear.rx + dz * this.ear.rz) / d * .6, g: Math.min(1.5, 2300 / (d + 500)) * (.55 + .45 * power), r: 1.08 - power * .14, lp: 900 + 9e5 / (d + 120), wet: .35, duck: 1.5 }); }); }
  /** the wild ones */
  foe(id: string, s: number, p: P3) { this.play('f_' + id, { p, g: s, bus: 'boss', wet: .22, big: id === 'spot' || id === 'howl', duck: id === 'spot' || id === 'howl' ? 3 : id === 'land' ? 1 : 0 }); }
  sfx(n: string, p?: P3 | null, g = 1, r = 1, i?: number) { const own = !p; this.play(n, { p, g, r, i, big: !own, bus: own ? 'weapon' : 'boss', wet: n === 'mpop' ? .12 : .22, duck: n === 'parry' ? 6 : n === 'fall' || n === 'sunout' ? 5 : 0 }); }
  /** the first seconds on the beach: his heart, his breath, water and sand, everything first dull as if through water */
  dawn(id: string, p?: P3) {
    if (!this.c) return; const me = { bus: 'weapon' as Bus, wet: .04 }; if (id === 'dull') { const t = this.now; for (const [f, to] of [[this.lid, 480], [this.lidM, 700]] as const) { f.frequency.cancelScheduledValues(t); f.frequency.setValueAtTime(to, t); f.frequency.setValueAtTime(to, t + 1.9); f.frequency.exponentialRampToValueAtTime(Math.min(21000, this.c.sampleRate / 2), t + 3.4); } }
    else if (id === 'heart') this.play('d_heart', { bus: 'ui', wet: 0 }); else if (id === 'wave') this.play('d_wave', { p, wet: .1 }); else if (id === 'step') this.step('wet', 2); else if (id === 'drop' || id === 'gone') this.play('b_drop', { g: id === 'drop' ? .30 : .42, r: id === 'drop' ? 1.5 : 2.1, wet: .3 }); else if (id.startsWith('cough')) this.play('d_cough', { ...me, i: +id[5] }); else this.play('d_' + id, me);
  }
  /** sounds of the hero under water; they are not dulled again by the water filter */ dive(n: 'plunge' | 'emerge' | 'stroke' | 'jetburst' | 'breathe', g = 1) { this.play(n, { g, dry: true, wet: 0, bus: 'weapon' }); }
  boom(r: number, p?: P3) { const big = r > 3.4; this.play(big ? 'bigboom' : 'boom', { p, big: true, bus: 'boss', wet: .32, g: Math.min(1.25, .5 + r * .16), duck: big ? 6 : 3, r: 1.12 - Math.min(.2, r * .03) }); const d = p ? Math.hypot(p.x - this.ear.x, p.z - this.ear.z) : 0; if (d > 60) this.play('farboom', { p, big: true, bus: 'boss', wet: .4 }); }
  clank(level: number, p?: P3) { if (level === 2) this.play('crit', { p, big: true, bus: 'weapon', wet: .2, duck: 2 }); else if (level === 1) this.play('armor', { p, big: true, bus: 'weapon' }); else this.play('ping', { p, big: true, bus: 'weapon', g: .8 }); }
  collapse(p?: P3) { this.play('collapse', { p, big: true, bus: 'boss', wet: .4, g: 1.2, duck: 8 }); }
  hurt() { this.play('hurt', { bus: 'weapon', wet: .1, duck: 6 }); } die() { this.play('die', { bus: 'ui', wet: .3, duck: 14 }); } dash() { this.play('dash', { bus: 'weapon', wet: .15, duck: 2 }); } win() { this.play('win', { bus: 'ui', wet: .3 }); } ui(i?: number) { this.play('ui', { bus: 'ui', wet: 0, i }); } rewind() { this.play('timejump', { bus: 'ui', wet: .3, duck: 10 }); }
  checkpoint() { this.play('checkpoint', { bus: 'ui', wet: .2 }); }
  /** the buddy speaks only in sounds */
  buddy(mood: string, d = 0, p?: P3) { if (mood === 'note' || mood === 'deep') this.play(mood, { bus: 'ui', wet: .5, r: 2 ** (TUNE[d % 8] / 12), duck: mood === 'deep' ? 6 : 3 }); else if (mood === 'suit') this.play('suitup', { bus: 'ui', wet: .2 }); else if (mood === 'drop') this.play('b_drop', { r: 2 ** ([0, 2, 4, 7, 9][d % 5] / 12) * (d % 10 > 4 ? 2 : 1), wet: .4 }); else this.play('b_' + mood, { g: 1 / (1 + d * .02), lp: d > 20 ? 9000 / (1 + d * .02) : 0, p, wet: .3 + Math.min(.6, d * .01), bus: 'ui' }); }
  /** every frame: wind, water, birds, slide, charge */
  update(w: { speed: number; high: number; fall: number; sea: number; river: number; forest: number; slide: number; ride?: number; cut?: number; charge: number; boss: number; swarm?: number; saw?: number; wet?: boolean; dt: number }) {
    if (!this.c || !this.raw.size) return; const wetNow = this.sink > 0; if (wetNow !== this.down) { this.down = wetNow; const t = this.now; this.lid.frequency.setTargetAtTime(wetNow ? 620 : 21000, t, wetNow ? .03 : .06); this.lidM.frequency.setTargetAtTime(wetNow ? 1500 : 21000, t, .05); }
    this.bed('sunk', wetNow ? .9 + Math.min(.5, this.sink / 60) : 0, 1 - Math.min(.25, this.sink / 200), 0, 0, true); this.bed('vent', wetNow ? Math.max(0, 1 - this.ventAt / 22) ** 2 : 0, 1, 0, 0, true); const q = (1 - w.boss * .75) * (wetNow ? .25 : 1); this.bed('wind', (.35 + w.high * .5) * q, .95 + w.high * .2, 900 + w.high * 3000 + w.speed * 120); this.bed('gust', Math.min(1.1, Math.max(0, w.speed - 8) * .065), .85 + w.speed * .018, 700 + w.speed * 260); this.bed('waterfall', w.wet ? Math.max(w.fall, w.boss * .55) : w.fall * 1.1, 1, 1200 + w.fall * 9000); this.bed('river', w.river * q * .9, 1, 9000); this.bed('sea', w.sea * q, 1, 1500 + w.sea * 9000, .1); this.bed('forest', w.forest * q * .7, 1, 0, .15);
    this.bed('ride', (w.ride ?? 0) * (.75 + (w.cut ?? 0) * .3), .72 + (w.ride ?? 0) * .4, 0, .04); this.bed('spray', (w.cut ?? 0) * .9, .9 + (w.cut ?? 0) * .25, 0, .05);
    this.bed('slide', w.slide * 1.2, .8 + w.slide * .5); this.bed('chargeloop', w.charge > 0 ? .35 + w.charge * .75 : 0, .62 + w.charge * 1.15 + (w.charge >= 1 ? .04 * Math.sin(this.now * 21) : 0)); this.bed('swarm', (w.swarm ?? 0) * (w.wet ? .7 : 1.5), (w.wet ? 1.5 : .85) + (w.swarm ?? 0) * .35, 0, .15); this.bed('sawloop', (w.saw ?? 0) ** 2 * 1.3, .9 + (w.saw ?? 0) * .3, 0, .15); this.bed('machine', w.wet ? 0 : w.boss * .9, .9 + w.boss * .15, 0, .2);
    if ((this.birdT -= w.dt) < 0) { this.birdT = 3 + Math.random() * 9; if (!wetNow && w.forest > .15 && w.boss < .2) this.play('bird', { g: w.forest * (.4 + Math.random() * .6), pan: Math.random() * 1.6 - .8, r: .9 + Math.random() * .2, wet: .5 }); }
  }
}
