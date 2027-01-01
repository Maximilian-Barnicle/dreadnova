import type { Sound } from './audio'; import { pack, type Pack } from './files';
/** The battle music of the guardians, played by tools/sound/build_music*.py on recorded instruments. Every phase has its own
 *  long piece; changes happen on the next bar line, so the beat never breaks. */
export type Mood = 'off' | 'sleep' | 'wake' | 'p0' | 'p1' | 'p2' | 'end'; type Part = 'sleep' | 'wake' | 'a' | 'b' | 'c' | 'end';
const PART: Record<Mood, Part | ''> = { off: '', sleep: 'sleep', wake: 'wake', p0: 'a', p1: 'b', p2: 'c', end: 'end' }, GAIN: Record<Part, number> = { sleep: .9, wake: 1.15, a: 1.2, b: 1.2, c: 1.2, end: 1.25 };
/** what may come after a part. It is decoded meanwhile, and everything else is forgotten: one minute of music takes 17 MB */ const NEXT: Record<Part, Part[]> = { sleep: ['wake', 'a'], wake: ['a'], a: ['b', 'end'], b: ['c', 'end'], c: ['end'], end: [] }, ALL = Object.keys(NEXT) as Part[];
type Piece = { b: AudioBuffer; l: number; bar: number }; type Pieces = Partial<Record<Part, Piece>>;
/** seconds from waking up to the first beat of the fight */ const WAKE = 4.5;
export class Music {
  mood: Mood = 'off'; private part: Part | '' = ''; private buf: Pieces = {}; private who = ''; private files = new Map<string, Promise<Pack>>(); private coming = new Map<string, Promise<Piece>>(); /** films only */ private full: Record<string, Pieces> = {}; private now: { s: AudioBufferSourceNode; g: GainNode; t: number; bar: number; end: number } | null = null; private bus: GainNode;
  constructor(private c: BaseAudioContext, to: AudioNode, private snd: Sound) { this.bus = c.createGain(); this.bus.gain.value = 1; this.bus.connect(to); }
  /** fetches the music of a guardian; nothing is decoded yet */
  bring(who: string): Promise<Pack> { let p = this.files.get(who); if (!p) { p = pack(`sound/${who}.pk`); this.files.set(who, p); p.catch(() => this.files.delete(who)); } return p; }
  private async piece(P: Pack, k: Part): Promise<Piece> { const e = P.list[k]; return { b: await this.c.decodeAudioData(P.of(e.at[0][0], e.at[0][1])), l: e.l, bar: e.bar }; }
  /** whose music it is */
  load(who = 'colossus') { if (this.who === who) return; this.who = who; this.buf = this.full[who] ?? {}; this.part = ''; this.again(); }
  /** for films: every part, decoded */ async all(who: string) { const P = await this.bring(who), L: Pieces = {}; for (const k of ALL) L[k] = await this.piece(P, k); this.full[who] = L; }
  private again() { const m = this.mood; this.mood = 'off'; this.set(m); }
  /** decodes a part and what may follow it, and forgets the rest */
  private async ready(p: Part) {
    const who = this.who, want = [p, ...NEXT[p]]; if (this.full[who]) return; for (const k of ALL) if (!want.includes(k)) delete this.buf[k];
    try { const P = await this.bring(who); for (const k of want) { if (this.who !== who) return; if (this.buf[k]) continue; const id = who + k; let x = this.coming.get(id); if (!x) { this.coming.set(id, x = this.piece(P, k)); const over = () => this.coming.delete(id); x.then(over, over); } const y = await x; if (this.who === who && this.mood !== 'off' && !this.buf[k]) { this.buf[k] = y; if (PART[this.mood] === k) this.again(); } } } catch (e) { console.warn('music', who, e); }
  }
  private stop(at: number, fade: number) { const n = this.now; if (!n) return; n.g.gain.cancelScheduledValues(at); n.g.gain.setValueAtTime(GAIN[this.part as Part] ?? 1, at); n.g.gain.linearRampToValueAtTime(0, at + fade); try { n.s.stop(at + fade + .05); } catch { /* already over */ } this.now = null; }
  set(mood: Mood) {
    if (mood === this.mood) return; this.mood = mood; const P = PART[mood], t = this.snd.now + .02; if (P === this.part && this.now) return; if (!P) { this.stop(t, 1.6); this.part = ''; if (!this.full[this.who]) this.buf = {}; return; } const B = this.buf[P]; void this.ready(P); if (!B) return;
    let at = t; const n = this.now; if (n && P !== 'wake' && P !== 'end' && this.part !== 'sleep') { if (n.end) at = Math.max(t, n.end); else if (n.bar) { const k = (t - n.t) / n.bar; at = n.t + Math.ceil(k + .02) * n.bar; } }
    if (n && this.part === 'wake') { this.now = null; } else this.stop(at, P === 'wake' ? .5 : .05);
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = B.b; g.gain.value = GAIN[P]; s.connect(g).connect(this.bus); let off = 0; if (B.l) { s.loop = true; s.loopStart = .25; s.loopEnd = .25 + B.l; off = .25; } if (P === 'sleep') { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(GAIN[P], at + 3); }
    s.start(at, off); this.now = { s, g, t: at, bar: B.l ? B.bar : 0, end: P === 'wake' ? at + WAKE : 0 }; this.part = P;
  }
}
