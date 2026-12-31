import type { Sound } from './audio'; import { pack, type Pack } from './files'; import { landAt, mapData, waterAt, OX, OZ, SEA } from './sim/terrain';
/** The music between the fights (tools/sound/build_music_islands.py): six pieces for six kinds of places, all from one small tune. A piece has three layers, and they come and go.
 *  High mountains, coast and danger are for a full orchestra and have a fourth one, `power`: short strings, drums, short brass. The faster he is, the more of it is heard.
 *  It is not there all the time: after a few minutes only the wind and the birds are left for a while. It gives way to every guardian before he wakes. */
export const PIECES = ['lakes', 'night', 'peaks', 'coast', 'deep', 'danger'] as const; export type PieceName = typeof PIECES[number]; const LAYERS = ['ground', 'song', 'air', 'power'] as const; type Layer = typeof LAYERS[number];
type Head = { at: [number, number][]; l: number; slice: number; over: number };
/** how loud each layer is during one pass: the first time everything, later one of them stays away */ const TURNS: Record<Layer, number>[] = [{ ground: 1, song: 1, air: 1, power: 1 }, { ground: 1, song: .12, air: 1.4, power: .9 }, { ground: .5, song: 1, air: 1.2, power: .6 }, { ground: 1, song: 1, air: .3, power: 1 }];
/** loudness of all pieces, so that they are as loud as the calm parts of the fight music */ const LOUD = .85;
export interface Whereabouts { x: number; y: number; z: number; under: boolean; /** 0 = day, 1 = night */ night: number; /** a guardian who is not beaten yet, how far away */ foe: number; /** how fast he is, 0 = stands, 1 = flies */ drive?: number }

/** the height of the plain map. The exact ground with all its small bumps costs twenty times more, and music does not need it */ const high = (x: number, z: number) => { const { n, h } = mapData(), i = Math.floor((x + OX) / 12000 * n), j = Math.floor((z + OZ) / 12000 * n); return i < 0 || j < 0 || i >= n || j >= n ? SEA - 50 : h[j * n + i]; };
/** Which piece belongs to a place. What is rarer goes first. */
export function placeOf(w: Whereabouts): PieceName {
  if (w.under) return 'deep'; const L = landAt(w.x, w.z); if (w.foe < 330 || L.lava + L.ash > .45) return 'danger'; const h = Math.max(high(w.x, w.z), w.y) - SEA; if (L.snow > .4 || h > 620 && L.rock + L.snow > .4 || h > 900) return 'peaks';
  let sea = 0; for (let i = 0; i < 16; i++) { const r = i % 2 ? 150 : 60, x = w.x + Math.cos(i * .785) * r, z = w.z + Math.sin(i * .785) * r; if (high(x, z) < SEA - .5 && waterAt(x, z) <= SEA + .5) sea++; } if (sea > 4) return 'coast'; return w.night > .5 ? 'night' : 'lakes';
}

type Playing = { k: PieceName; P: Pack; t: number; g: GainNode; lay: Partial<Record<Layer, GainNode>>; next: number; done: number; nodes: AudioBufferSourceNode[]; pass: number; turn: number };
export class Score {
  /** the piece that sounds, '' in the silence */ piece: PieceName | '' = ''; /** where he is, after he has been there for a while */ place: PieceName = 'lakes'; /** seconds of silence left */ silence = 9; /** switched off for tests and films */ mute = false; loud = 1;
  private now: Playing | null = null; private seen: PieceName = 'lakes'; private stay = 0; private wait = 0; private calm = true; private turn = 0; private last = new Map<PieceName, number>(); private coming = ''; private bus: GainNode; /** follows how fast he is, slowly */ private push = .5; private put = 0;
  constructor(private c: BaseAudioContext, to: AudioNode, private snd: Sound) { this.bus = c.createGain(); this.bus.gain.value = LOUD; this.bus.connect(to); /* it goes on while the menu is open */ if (typeof window !== 'undefined' && c instanceof AudioContext) setInterval(() => this.feed(), 1000); }
  private jobs = new Set<Promise<unknown>>(); private job(p: Promise<unknown>) { this.jobs.add(p); void p.finally(() => this.jobs.delete(p)); } /** for tests and films: everything that was asked for is unpacked */ async idle() { while (this.jobs.size) await Promise.all([...this.jobs]); }
  /** he hears the music of the deep: then the water does not swallow so much of it */ get deep() { return this.now?.k === 'deep'; }

  /** `off` = a guardian, a scene or a menu has the word */
  update(dt: number, w: Whereabouts, off: boolean) {
    if (off || this.mute) { if (this.now) this.stop(1.6); if (this.calm) { this.calm = false; } this.silence = Math.max(this.silence, 25); return; } this.calm = true;
    if ((this.wait -= dt) <= 1e-6) { this.wait += .5; if (this.wait < 0) this.wait = .5; const p = placeOf(w); if (p === this.seen) this.stay += .5; else { this.seen = p; this.stay = 0; } /* diving is quick, a border on land is not */ const long = p === 'deep' || this.place === 'deep' ? 1.4 : p === 'danger' ? 4 : 8; if (p !== this.place && this.stay >= long) this.move(p); }
    this.silence -= dt; if (!this.now && this.silence <= 0) this.job(this.begin(this.place)); this.feed();
    /* up quickly, down slowly: somebody who stops to look around keeps the drums for a moment */ const to = Math.min(1, w.drive ?? .5); this.push += (to - this.push) * Math.min(1, dt / (to > this.push ? 1.5 : 5)); const n = this.now, g = n?.lay.power; if (n && g && Math.abs(this.force(n) - this.put) > .02) g.gain.setTargetAtTime(this.put = this.force(n), this.snd.now, .4);
  }
  /** loudness of the driving layer */ private force(n: Playing) { return TURNS[n.turn].power * (.5 + .6 * this.push); }
  private move(p: PieceName) { const was = this.place; this.place = p; if (this.now) { this.stop(p === 'deep' || was === 'deep' ? 2 : 6); this.silence = p === 'deep' ? 1.2 : 4; } /* a new kind of place has something to say, if it did not speak a moment ago */ else if (this.snd.now - (this.last.get(p) ?? -1e9) > 200) this.silence = Math.min(this.silence, 6); }

  private async begin(k: PieceName, pass = 0, t = 0, had?: Pack) {
    if (this.coming) return; this.coming = k; let P: Pack; try { P = had ?? await pack(`sound/islands-${k}.pk`); } catch { this.coming = ''; this.silence = 30; return; } this.coming = ''; if (!pass && (this.now || this.place !== k || !this.calm)) return;
    const c = this.c, at = t || this.snd.now + 1, g = c.createGain(), turn = pass ? 1 + this.turn++ % 3 : 0, T = TURNS[turn], lay: Partial<Record<Layer, GainNode>> = {}; g.connect(this.bus); g.gain.value = 1; for (const l of LAYERS) if (P.list[l]) { const n = lay[l] = c.createGain(); n.connect(g); n.gain.value = T[l]; }
    this.now = { k, P, t: at, g, lay, next: 0, done: 0, nodes: [], pass, turn }; if (lay.power) lay.power.gain.value = this.put = this.force(this.now); this.piece = k; this.last.set(k, at); this.feed();
  }
  /** unpacks the next ten seconds shortly before they are needed */
  private feed() {
    const n = this.now; if (!n) return; const H = n.P.list as unknown as Record<Layer, Head>, h = H.ground, t = this.snd.now; if (n.next < h.at.length && t > n.t + n.next * h.slice - 7) { const i = n.next++; for (const l of LAYERS) this.job(this.slice(n, l, i)); }
    if (t > n.t + h.l - 1 && !n.done) { n.done = 1; /* a piece plays once or twice, then nature has the word */ this.last.set(n.k, t); if (n.pass < 1 && this.place === n.k) { this.now = null; void this.begin(n.k, n.pass + 1, n.t + h.l, n.P); } else { this.now = null; this.piece = ''; this.silence = 80 + Math.random() * 90; } this.job(this.rest(n)); }
  }
  /** the last chord may ring out */ private async rest(n: Playing) { const h = (n.P.list as unknown as Record<Layer, Head>).ground; while (n.next < h.at.length) { const i = n.next++; for (const l of LAYERS) await this.slice(n, l, i); } }
  private async slice(n: Playing, l: Layer, i: number) {
    const h = (n.P.list as unknown as Record<Layer, Head>)[l]; const lay = n.lay[l]; if (!h?.at[i] || !lay || n.done > 1) return; let b: AudioBuffer; try { b = await this.c.decodeAudioData(n.P.of(...h.at[i])); } catch { return; } if (n.done > 1) return;
    /* neighbours overlap a little and hold the same sound there, so a straight cross fade cannot be heard */ const o = h.over * 2, at = n.t + i * h.slice - h.over, t = this.snd.now, late = Math.max(0, t + .02 - at), end = h.slice + o; if (late > end - o) return;
    const s = this.c.createBufferSource(), g = this.c.createGain(), a = at + late; s.buffer = b; s.connect(g).connect(lay); if (i || late) { g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(1, a + (late ? .6 : o)); } if (i < h.at.length - 1) { g.gain.setValueAtTime(1, Math.max(a + .61, at + h.slice)); g.gain.linearRampToValueAtTime(0, Math.max(a + .62, at + end)); } s.start(a, late); s.stop(at + end + .05); n.nodes.push(s); s.onended = () => { n.nodes.splice(n.nodes.indexOf(s), 1); g.disconnect(); };
  }
  private stop(fade: number) { const n = this.now; if (!n) return; this.now = null; this.piece = ''; n.done = 2; const t = this.snd.now; n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(n.g.gain.value, t); n.g.gain.linearRampToValueAtTime(0, t + fade); for (const s of n.nodes) try { s.stop(t + fade + .05); } catch { /* already over */ } setTimeout(() => n.g.disconnect(), fade * 1000 + 400); this.last.set(n.k, t); }
}
