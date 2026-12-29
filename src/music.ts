import type { Sound } from './audio';
/** The battle music of the guardians, played by tools/sound/build_music*.py on recorded instruments. Every phase has its own
 *  long piece; changes happen on the next bar line, so the beat never breaks. */
export type Mood = 'off' | 'sleep' | 'wake' | 'p0' | 'p1' | 'p2' | 'end'; type Part = 'sleep' | 'wake' | 'a' | 'b' | 'c' | 'end';
const PART: Record<Mood, Part | ''> = { off: '', sleep: 'sleep', wake: 'wake', p0: 'a', p1: 'b', p2: 'c', end: 'end' }, GAIN: Record<Part, number> = { sleep: .8, wake: 1, a: .74, b: .74, c: .74, end: 1 };
/** seconds from waking up to the first beat of the fight */ const WAKE = 4.5;
export class Music {
  mood: Mood = 'off'; private part: Part | '' = ''; private buf: Partial<Record<Part, { b: AudioBuffer; l: number; bar: number }>> = {}; private who = ''; private all: Record<string, Partial<Record<Part, { b: AudioBuffer; l: number; bar: number }>>> = {}; private now: { s: AudioBufferSourceNode; g: GainNode; t: number; bar: number; end: number } | null = null; private bus: GainNode;
  constructor(private c: BaseAudioContext, to: AudioNode, private snd: Sound) { this.bus = c.createGain(); this.bus.gain.value = 1; this.bus.connect(to); }
  async load(who = 'colossus') {
    if (this.who === who) return; this.who = who; if (this.all[who]) { this.buf = this.all[who]; this.part = ''; const m = this.mood; this.mood = 'off'; this.set(m); return; } this.part = ''; const B = this.buf = this.all[who] = {} as Partial<Record<Part, { b: AudioBuffer; l: number; bar: number }>>;
    for (const p of ['sleep', 'wake', 'a', 'b', 'c', 'end'] as Part[]) { const j = await (await fetch(`sound/${who}/${p}.json`)).json() as { l: number; bar: number; d: string }, s = atob(j.d), a = new Uint8Array(s.length); for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i); B[p] = { b: await this.c.decodeAudioData(a.buffer), l: j.l, bar: j.bar }; if (this.who === who) { const m = this.mood; this.mood = 'off'; this.set(m); } }
  }
  private stop(at: number, fade: number) { const n = this.now; if (!n) return; n.g.gain.cancelScheduledValues(at); n.g.gain.setValueAtTime(GAIN[this.part as Part] ?? 1, at); n.g.gain.linearRampToValueAtTime(0, at + fade); try { n.s.stop(at + fade + .05); } catch { /* already over */ } this.now = null; }
  set(mood: Mood) {
    if (mood === this.mood) return; this.mood = mood; const P = PART[mood], t = this.snd.now + .02; if (P === this.part && this.now) return; if (!P) { this.stop(t, 1.6); this.part = ''; return; } const B = this.buf[P]; if (!B) return;
    let at = t; const n = this.now; if (n && P !== 'wake' && P !== 'end' && this.part !== 'sleep') { if (n.end) at = Math.max(t, n.end); else if (n.bar) { const k = (t - n.t) / n.bar; at = n.t + Math.ceil(k + .02) * n.bar; } }
    if (n && this.part === 'wake') { this.now = null; } else this.stop(at, P === 'wake' ? .5 : .05);
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = B.b; g.gain.value = GAIN[P]; s.connect(g).connect(this.bus); let off = 0; if (B.l) { s.loop = true; s.loopStart = .25; s.loopEnd = .25 + B.l; off = .25; } if (P === 'sleep') { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(GAIN[P], at + 3); }
    s.start(at, off); this.now = { s, g, t: at, bar: B.l ? B.bar : 0, end: P === 'wake' ? at + WAKE : 0 }; this.part = P;
  }
}
