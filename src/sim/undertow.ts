import { World, V3, v3, DT, rot } from './world';
import { MIRROR } from './terrain';
import { TEMPLE, blocks } from './level';
import { wrap } from './player';
import type { Player } from './player';
import { Colossus, Attack, Chain, Kit } from './boss';
import { Coil, JOINTS, NECK } from './coil'; import type { Side } from './heavy';
import { ROAR_T, RAIN_T, SHOAL_T, MOW_T, BITE_T, SECOND_T, WALLS_T, SKY_T, TORN, SNAP_T, SWEEP_T, DRINK_T, FALL_T, DEATH_T, WAKE_T } from './towkeys';
export { JOINTS, NECK };

const W = MIRROR, clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, span = (t: number, a: number, b: number) => ease((t - a) / (b - a)), R = Math.random;
const add = (a: V3, b: V3, k = 1) => v3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k), sub = (a: V3, b: V3) => v3(a.x - b.x, a.y - b.y, a.z - b.z), len = (a: V3) => Math.hypot(a.x, a.y, a.z), nrm = (a: V3) => { const l = len(a) || 1; return v3(a.x / l, a.y / l, a.z / l); };
export const TOW_PARTS = ['head', 'core', 'torso', 'pearl0', 'pearl1', 'pearl2', 'n0', 'n1', 'n2', 'n3', 'n4', 'handR', 'handL'] as const;
const BOX: Kit['box'] = { head: [1.3, 1.2, 3.0, 0, .4, -1.6], core: [1, 1.3, .8, 0, 0, 0], pearl0: [.72, .72, .72, 0, 0, 0], pearl1: [.72, .72, .72, 0, 0, 0], pearl2: [.72, .72, .72, 0, 0, 0], n0: [2.5, 1.8, 2.3, 0, 0, .3], n1: [1.9, 1.6, 1.8, 0, 0, .25], n2: [1.3, 1.7, 1.2, 0, 0, .3], n3: [1.1, 1.7, 1.0, 0, 0, .3], n4: [.95, 1.7, .9, 0, 0, .25], handR: [1.3, 2.2, .8, 0, -1.6, 0], handL: [1.3, 2.2, .8, 0, -1.6, 0] };
/** a crescent of water that runs over the lake; a wall of water with holes to jump through */
export interface Blade { x: number; z: number; dx: number; dz: number; sp: number; w: number; h: number; t: number; hit: boolean }
export interface Wall { d: number; dx: number; dz: number; sp: number; t: number; hit: boolean; holes: { s: number; y: number; r: number }[] }
export interface Frame { p: V3; yaw: number; fire: boolean; k: number }
type Tow = Undertow;
/** she stands between the stepping stones and the ring of columns */ const RAD = 20.6;
/** what her hands can hold on to: the broken shafts around the altar and the columns behind her */
export const STONES = blocks.filter(b => b.kind === 'temple' && (b.w === 2.9 || b.w === 5.2) && b.y + b.h / 2 > MIRROR && Math.hypot(b.x - TEMPLE.x, b.z - TEMPLE.z) < 30).map(b => ({ x: b.x, y: b.y + b.h / 2, z: b.z, r: b.w / 2 }));

/** UNDERTOW. She stands in the lake and you do not see her: only the water shows her. Break her pearls and she falls out of the reflection. */
export class Undertow extends Colossus {
  /** place around the temple, how deep she has sunk 0..1, how solid she is 0..1 */ th = 0; sink = 1; solid = 0; seen = 0; radius = RAD; /** a blow is coming: over 1 = right now, then it fades */ tell = 0; /** neck, head, arms and hands */ long: Coil = new Coil(this); frames: { x: number; y: number; z: number; w: number }[] = [];
  pearl = [1, 1, 1]; pearlMax = 1; rain: { t: number; k: number; dry: { x: number; z: number; r: number }[] } | null = null; blades: Blade[] = []; walls: Wall[] = []; bites: { x: number; y: number; z: number; r: number; t: number; T: number; /** she will hit one of the outer stones, and her teeth stay in it */ gold?: boolean }[] = []; geysers: { x: number; z: number; on: number; r: number }[] = [];
  hist: Frame[] = []; clone: { i: number; t: number; cd: number; hit: number; p: V3; yaw: number; k: number } | null = null; tick = 0; sky: { h: number; t: number; T: number; ring: number; gold: boolean; way: string; fall: number; heart: V3 } | null = null; made = false; fired = false;
  constructor(w: World, me: Player) { super(w, me, KIT); this.made = true; this.reset(1); }
  get gy() { return W; }
  get spine() { return this.long.P; }
  get jaw() { return clamp(this.long.get('jaw'), -.05, 1.15); }
  /** a hand comes down on water or stone */
  touch(_s: Side, p: V3, stone: boolean) { if (!this.active || this.state === 'dead' && this.t > 9) return; if (stone) this.w.emit({ t: 'thud', p: { ...p }, v: .3 }); else this.splash(v3(p.x, W, p.z), this.long.rate > 12 ? 1.9 : 1.0); }
  stone(x: number, z: number) { let b: V3 | null = null, m = 9; for (const s of STONES) { const d = Math.hypot(s.x - x, s.z - z); if (d < 1.5 + s.r && d < m && Math.hypot(this.me.p.x - s.x, this.me.p.z - s.z) > 3.4 + s.r) { m = d; const l = Math.max(0, d - s.r * .5) / (d || 1); b = v3(x + (s.x - x) * l, s.y, z + (s.z - z) * l); } } return b; }
  get dist() { return Math.hypot(this.me.p.x - this.p.x, this.me.p.z - this.p.z); }
  targets() { const o: V3[] = []; if (this.pose.open > .5) o.push(this.parts.core.p); if (this.sink < .6) { for (let i = 0; i < 3; i++) if (this.pearl[i] > 0) o.push(this.parts['pearl' + i].p); o.push(this.parts.head.p); } return o; }
  reset(rank = this.rank) {
    if (!this.made) return; this.rank = clamp(rank, 1, 5); this.state = 'sleep'; this.t = 0; this.phase = 0; this.max = this.hp = 12000 * (1 + .25 * (this.rank - 1)); this.pearlMax = 900 * (1 + .25 * (this.rank - 1)); this.pearl = [1, 1, 1].map(() => this.pearlMax); this.marks = []; this.rings = []; this.beams = []; this.atk = null; this.cools = {}; this.last = ''; this.away = 0; this.poise = 1; this.next = null; this.free = null; this.chain = []; this.bag = []; this.lead = ''; this.rose = false; this.endFinal(); this.swarm?.clear(); this.calm();
    this.pose.open = 0; this.sink = 1; this.solid = 0; this.seen = 0; this.th = -.6; this.radius = RAD; this.place(); this.long.eye = add(this.me.p, v3(0, 1, 0)); this.long.reset(); this.solve();
    for (const n in this.bodies) { const x = this.bodies[n]; x.c.setEnabled(true); x.b.setTranslation(this.parts[n].p, true); }
  }
  /** everything she has thrown is gone */
  private calm() { this.rain = null; this.blades = []; this.walls = []; this.bites = []; this.geysers = []; this.clone = null; this.foes = []; this.sky = null; }
  private place() { this.p = v3(TEMPLE.x + Math.cos(this.th) * this.radius, W, TEMPLE.z + Math.sin(this.th) * this.radius); }
  protected clear() { this.atk = null; this.beams = []; this.rain = null; this.clone = null; this.foes = []; this.bites = []; }
  protected endFinal() { this.final = null; this.sky = null; this.geysers = []; this.suns = []; this.ghosts = []; }
  hit(part: string, dmg: number, at: V3) {
    if (this.state === 'sleep') { this.wake(); return 0; } if (this.state === 'dead' || this.state === 'gone' || this.state === 'wake') return 0; const n = part.startsWith('pearl') ? +part[5] : -1; let k = .16, level = 0;
    if (part === 'core' && this.pose.open > .5) { k = this.free ? 4 : 2.3; level = 2; } else if (part === 'head') { k = this.free ? 2 : this.pose.open > .5 ? 1.2 : .8; level = 1; } else if (n >= 0 && this.pearl[n] > 0) { k = 1; level = 2; }
    this.long.flinch(at, nrm(sub(at, v3(this.me.p.x, this.me.p.y + 1.4, this.me.p.z))), clamp(dmg * (level ? 1 : .55) / 150, level ? .12 : .04, 1), part);
    this.seen = Math.min(1, this.seen + (level ? .5 : .25)); const d = dmg * k; this.parts[part].hit = level ? 1 : .35; if (level) this.hurtT = .12; this.hp -= d; this.gild(part, dmg);
    if (n >= 0 && this.pearl[n] > 0) { this.pearl[n] -= dmg; if (this.pearl[n] <= 0) { this.w.emit({ t: 'bossbreak', p: { ...at } }); if (!this.final) this.stagger('R', 'knee'); } }
    if (level) this.shake(d / 7600); this.phases(); return level;
  }
  wound(d: number, at: V3) { if (this.state === 'fight' || this.state === 'stagger' || this.state === 'hot') this.long.flinch(at, nrm(sub(this.parts.n2.p, at)), clamp(d / 260, .12, 1), 'neck'); super.wound(d, at); }
  /** a charged shot into her head while the ring is gold splits the falling lake */
  private gild(part: string, dmg: number) { const s = this.sky; if (s && s.gold && !s.way && part === 'head' && dmg > 90) { s.way = 'clash'; } }
  protected stagger(s: 'R' | 'L', why: 'bar' | 'wall' | 'parry' | 'knee' = 'bar') { this.state = 'stagger'; this.t = 0; this.mem = { s, quick: why === 'parry' }; this.clear(); this.still(); this.free = { t: 0, T: why === 'parry' ? 4.1 : 6.5, why }; }
  protected still() { super.still(); this.walls = []; this.blades = []; }
  protected breath = 'drink';
  /** her head lies on the stones or at the water: that is where one can kick her */ reach(o: V3) { const h = this.parts.head.p; return Math.hypot(h.x - o.x, h.z - o.z) < 5 && Math.abs(h.y - o.y) < 4.5; }
  protected die() { super.die(); this.calm(); }
  protected phases() { super.phases(); }
  begin(a: Attack) { super.begin(a); this.tell = 1.7; }
  say(id: string, s = 1, p = this.parts.head.p) { this.tell = Math.max(this.tell, 1.5); this.w.emit({ t: 'bosscue', id, s, p: { ...p } }); }
  get eye2() { return add(this.parts.head.p, rot(this.parts.head.q, v3(0, 1.2, -4))); }
  splash(p: V3, r: number, big = false) { this.w.emit({ t: 'water', p: { ...p }, r, big }); }
  blade(from: number, off: number, sp: number, h = 1.65) { const a = from, dx = -Math.cos(a), dz = -Math.sin(a), me = this.me.p; this.blades.push({ x: me.x - dx * 46 - dz * off, z: me.z - dz * 46 + dx * off, dx, dz, sp, w: 5.5, h, t: 0, hit: false }); }
  /** height of the player's feet over the lake */
  get up() { return this.me.p.y - W; }

  step() {
    this.t += DT; this.tick++; this.hurtT -= DT; const me = this.me, near = Math.hypot(me.p.x - TEMPLE.x, me.p.z - TEMPLE.z); for (const n of TOW_PARTS) this.parts[n].hit = Math.max(0, this.parts[n].hit - DT * 5); this.seen = Math.max(0, this.seen - DT * .9); this.tell = Math.max(0, this.tell - DT * 1.5);
    // she remembers the last ten seconds of you
    if (this.state === 'fight') { this.hist.push({ p: { ...me.p }, yaw: me.yaw, fire: this.fired, k: this.tick }); if (this.hist.length > 640) this.hist.shift(); } this.fired = false;
    const L = this.long; L.eye = add(me.p, v3(0, 1, 0)); L.free = 1; L.rate = 5.5; L.tremble = L.float = 0; L.mark = null; L.hurt = 1 - this.hp / this.max; L.stand();
    if (this.state === 'sleep') { if (near < (me.grounded ? 16.5 : 9) && !me.dead && me.suit) this.wake(); /* he has to come up on her stones */ if ((this.state as string) === 'sleep') { this.lurk(near, .24); return; } } if (this.state === 'wake' && this.t < 0) { this.lurk(near, 1.5); return; }
    if (this.state === 'gone') return;
    if (this.active && this.state !== 'dead') { this.away = near > this.arena.r + 34 || me.dead > 0 ? this.away + DT : 0; if (this.away > (me.dead > 0 ? 1.7 : 5)) { this.w.emit({ t: 'bossreset' }); this.reset(); return; } }
    this.poise = Math.min(1, this.poise + .012 * DT); let sink = 0, solid = 0, open = 0, turn = .30, fast = 1.9; const to = Math.atan2(me.p.z - TEMPLE.z, me.p.x - TEMPLE.x), at = (T: number) => Math.abs(this.t - T) < DT / 2 + 1e-6, mid = nrm(v3(TEMPLE.x - this.p.x, 0, TEMPLE.z - this.p.z));
    if (this.state === 'wake') {
      // hands first; then only her eyes look over the water; then the lake tears open
      const t = this.t; if (!this.awake) { this.awake = true; this.w.emit({ t: 'bosswake' }); } sink = t < .5 ? 1 : t < 2.5 ? .42 : 0; this.radius = RAD; if (t < .1) this.th = to + Math.PI; solid = span(t, .42, .7) * (1 - span(t, 4.9, 6.2)); L.play(WAKE_T, t); L.free = 0; howl(this, t, 3.62, 5.3); if (at(.6)) this.splash(L.own(v3(7.2, 0, -5)), 2.2); if (at(1.02)) this.splash(L.own(v3(-7.2, 0, -5)), 2.2); if (at(2.62)) this.splash(this.p, 7, true); if (at(3.25)) L.swallow(.5);
      { const k = span(t, 2.85, 3) * (1 - span(t, 3.3, 3.5)); if (k) { /* shakes the water off */ L.more('hz', Math.sin(t * 40) * .5 * k); L.more('hy', Math.sin(t * 40 + 1) * .25 * k); L.more('bend', Math.sin(t * 40 - 1) * .5 * k); } } if (at(3.6)) this.w.emit({ t: 'roar', big: true, p: { ...this.parts.head.p } }); if (t > 6.4) { this.state = 'fight'; this.t = 0; this.wait = this.hush ? 1 : .4; }
    } else if (this.state === 'fight') {
      this.free = null; if (this.rose) { this.rose = false; this.begin(this.kit.roar()); } this.wait -= DT * this.speedUp; for (const k in this.cools) this.cools[k] -= DT; this.radius += (RAD - this.radius) * DT;
      if (this.atk) { this.at += DT * this.speedUp; const c = this.mem as Record<string, any>; c.sink = 0; c.solid = 0; c.turn = c.fast = undefined; this.atk.run(this, this.at, this.at <= DT * this.speedUp + 1e-6); if (this.state === 'fight' && this.atk) { sink = c.sink; solid = c.solid; turn = c.turn ?? turn; fast = c.fast ?? fast; if (this.at > this.atk.dur) { this.clear(); this.endFinal(); this.wait = .5 - this.phase * .12; if (!this.chain.length && this.last !== 'roar' && this.last !== 'sky' && !this.next) this.vent(); else if (this.next) this.wait = 2.4; } } }
      else if (this.next) { if (this.wait <= 0) { const n = this.next; this.next = null; this.begin(n); } }
      else if (this.wait <= 0 && !me.dead) { if (!this.chain.length) this.chain = this.draw(); const id = this.chain.shift(), a = this.list().find(a => a.id === id); if (a) this.begin(a); }
      // she drifts around the temple, always a little to the side of where you look for her
      const want = to + .55 * Math.sin(this.w.time * .13), e = wrap(want - this.th); if (sink < .5) this.drift += (clamp(e * 1.4, -turn, turn) * this.speedUp - this.drift) * Math.min(1, 3 * DT); else this.drift = 0; this.th += this.drift * DT;
    } else if (this.state === 'hot') {
      // the lake has run dry in her: she turns solid, bows to the water and drinks, her heart open in front of you
      const t = this.t, T = this.free!.T, k = span(t, .35, .9) * (1 - span(t, T - 1.1, T - .6)); this.free!.t = t; solid = 1 - span(t, T - .4, T); open = span(t, .2, .5) * (1 - span(t, T - .6, T - .25)); this.radius += (19.6 - this.radius) * 2 * DT; L.play(DRINK_T(T), t); L.free = .2 * (1 - k); L.float = .4 * k; if (k > 0) L.eye = v3(TEMPLE.x, W, TEMPLE.z);
      L.mark = { p: add(v3(TEMPLE.x - mid.x * 9.4, W + 1.15 + .16 * Math.sin(t * 5.6), TEMPLE.z - mid.z * 9.4), v3(-mid.z, 0, mid.x), 3.2), k }; if (t > 1 && t < T - 1.3) { const b = Math.sin(t * 5.6); L.more('jaw', Math.max(0, b) * .18); L.more('h', b * .16); if (at(1.1) || at(2.25) || at(3.4) || at(4.5)) { L.swallow(.5, .6); this.splash(v3(this.parts.head.p.x, W, this.parts.head.p.z), .9); } } if (at(.85)) this.splash(v3(this.parts.head.p.x, W, this.parts.head.p.z), 2.4); if (at(T - 1)) this.say('rise');
      if (t > T) { this.state = 'fight'; this.t = 0; this.wait = .3; }
    } else if (this.state === 'stagger') {
      if (this.free) this.free.t += DT; if (this.mem.quick && this.t > 2.9 && this.t < 5.4) this.t = 5.45;
      // out of the reflection: she turns solid and her head crashes onto the stones; once she tries to get up too early
      const t = this.t, k = span(t, 0, .8) * (1 - span(t, 6.2, 7.4)), hop = t > .74 ? 1.5 * Math.exp(-3.4 * (t - .74)) * Math.abs(Math.sin((t - .74) * 7.5)) : 0, tr = t > 4.5 && t < 5.4 ? Math.sin((t - 4.5) / .9 * Math.PI) : 0, flip = this.mem.s === 'L'; solid = Math.max(k, t < 6 ? 1 : 0); open = k; this.radius += (19.4 - this.radius) * 2 * DT * k; if (this.mem.stone) L.play(DRINK_T(6.3), clamp(t + .6, 0, 7.4)); else L.play(FALL_T, t, flip); L.free = 0; L.float = span(t, .6, .9) * (1 - span(t, 6.0, 6.4)) * (1 - tr); L.eye = v3(TEMPLE.x, W + 1, TEMPLE.z);
      // her teeth sit in an outer stone: the head stays there, and she pulls at it in vain
      const st = this.mem.stone as V3 | undefined, tug = st ? [1.5, 2.9, 4.3].reduce((m, a) => m + (t > a && t < a + .7 ? Math.sin((t - a) / .7 * Math.PI) : 0), 0) : 0; if (st) { /* she swings round the stone while she pulls, so that her neck no longer covers her heart */ const a = Math.atan2(st.z - TEMPLE.z, st.x - TEMPLE.x), e = wrap(this.th - a); this.th += (wrap(a + (e < 0 ? -.62 : .62) - this.th)) * Math.min(1, 4.5 * DT) * (t < 5.9 ? 1 : 0); const dx = st.x - this.p.x, dz = st.z - this.p.z, l = Math.hypot(dx, dz) || 1; L.mark = { p: v3(st.x - dx / l * 2.7, st.y + 1.3 + tug * .25, st.z - dz / l * 2.7), k: 1 - span(t, 5.9, 6.4) }; L.tremble = .2 + tug * .8; if (tug > 0) { L.more('hz', Math.sin(t * 27) * .16 * tug); L.more('bend', Math.sin(t * 27 - .8) * .5 * tug); L.more('h', tug * .9); } if (at(1.75) || at(3.15) || at(4.55)) this.w.emit({ t: 'thud', p: { ...st }, v: .8 }); }
      else L.mark = { p: add(v3(TEMPLE.x - mid.x * 6.4, W + 2.15 + hop + tr * 3.4, TEMPLE.z - mid.z * 6.4), v3(-mid.z, 0, mid.x), flip ? -4.0 : 4.0), k: Math.pow(clamp((t - .34) / .4, 0, 1), 2.2) * (1 - span(t, 6.15, 6.6)) }; if (!st) L.tremble = tr * .9 + .25 * (1 - span(t, .2, .5)); if (t > 1.2 && t < 6) { const b = Math.sin(t * 3.4); L.more('h', b * .28); L.more('jaw', Math.max(0, b) * .16); L.more('hz', b * .03); }
      if (!st) { if (at(.75)) { this.w.emit({ t: 'thud', p: v3(TEMPLE.x - mid.x * 3, W + 1.3, TEMPLE.z - mid.z * 3), v: 2.2 }); this.splash(v3(TEMPLE.x - mid.x * 12, W, TEMPLE.z - mid.z * 12), 6, true); L.whip(8, v3(0, 1, 0), 14, 2.5); L.kick({ h: -3, cR: 6, cL: 6 }); } if (at(1.18)) this.w.emit({ t: 'thud', p: v3(TEMPLE.x - mid.x * 3, W + 1.3, TEMPLE.z - mid.z * 3), v: .8 }); if (at(5.4)) this.w.emit({ t: 'thud', p: v3(TEMPLE.x - mid.x * 3, W + 1.3, TEMPLE.z - mid.z * 3), v: .9 }); } if (t > 7.4) { this.state = 'fight'; this.t = 0; this.wait = .2; }
    } else if (this.state === 'dead') {
      // she lays her head down in front of you, holds the light of her heart out to you, and turns to water
      const t = this.t; solid = 1; open = 1 - span(t, 7, 8); this.radius += (19 - this.radius) * 1.4 * DT; sink = span(t, 9.4, 13); L.play(DEATH_T, t); L.free = 0; L.eye = v3(TEMPLE.x, W + 1, TEMPLE.z); L.float = span(t, 3.6, 4.6) * (1 - sink); L.mark = { p: v3(TEMPLE.x - mid.x * 7 + mid.z * 3.4, W + 2.2 + .22 * Math.sin(t * 1.3) * (1 - span(t, 6, 9)), TEMPLE.z - mid.z * 7 - mid.x * 3.4), k: span(t, 2.7, 4.7) * (1 - span(t, 10.2, 12.4)) }; L.tremble = .5 * span(t, .1, .3) * (1 - span(t, 1, 2)) + .3 * span(t, 5, 5.6) * (1 - span(t, 8, 8.6)); { const b = Math.sin(t * 2.6) * (1 - span(t, 5, 9)); L.more('h', b * .3); L.more('jaw', Math.max(0, b) * .1); }
      if (at(4.65)) { this.w.emit({ t: 'thud', p: v3(TEMPLE.x - mid.x * 3, W + 1.3, TEMPLE.z - mid.z * 3), v: .9 }); L.whip(9, v3(0, 1, 0), 4, 2.5); } if (at(9.6)) this.splash(this.p, 9, true); if (t > 15) { this.state = 'gone'; for (const n in this.bodies) this.bodies[n].c.setEnabled(false); this.w.emit({ t: 'bossgone' }); return; }
    }
    this.place(); this.sink += clamp(sink - this.sink, -DT * 1.6, DT * fast); this.solid += (solid - this.solid) * Math.min(1, 6 * DT); this.pose.open += (open - this.pose.open) * Math.min(1, 6 * DT);
    L.sink = this.sink; L.idle(L.free); L.step(); this.solve(); if (this.active) { this.hazard2(); this.swarm.step(); }
    for (const n in this.bodies) { const q = this.parts[n], b = this.bodies[n].b; b.setNextKinematicTranslation(q.p); b.setNextKinematicRotation(q.q); }
  }
  private drift = 0;
  /** nobody can see her, but the lake shows her: she always stands across from you, watching */
  private lurk(near: number, v: number) { const L = this.long, me = this.me, e = wrap(Math.atan2(me.p.z - TEMPLE.z, me.p.x - TEMPLE.x) + Math.PI - this.th); this.drift += ((near < 120 ? clamp(e * 1.1, -v, v) : .05) - this.drift) * Math.min(1, 2.5 * DT); this.th += this.drift * DT; this.place(); this.sink = L.sink = 0; L.rate = 3.4; L.idle(); L.step(); this.solve(); }
  /** ready to be looked at: she stands, nothing moves any more */
  ready() { this.sink = this.long.sink = 0; this.place(); this.long.eye = add(this.me.p, v3(0, 1, 0)); this.long.reset(); this.solve(); }
  protected solve() {
    if (!this.made) return; const L = this.long, put = (n: string, x: { p: V3; q: any }) => { this.parts[n].p = x.p; this.parts[n].q = x.q; }; this.frames = L.F;
    put('head', { p: { ...L.head }, q: L.hq }); put('core', L.on(3.6, v3(0, 0, -1.9))); put('torso', L.on(3.6, v3(0, -1.6, 0))); put('pearl0', L.on(8.9, v3(0, 0, -1.72))); put('pearl1', L.on(12.6, v3(0, 0, -1.32))); put('pearl2', L.on(16.2, v3(0, 0, -1.16))); [2.2, 5.6, 10.6, 14.4, 18.4].forEach((h, i) => put('n' + i, L.on(h, v3())));
    for (const s of ['R', 'L'] as const) put('hand' + s, { p: { ...L.arm[s].W }, q: L.arm[s].qh });
  }
  private hazard2() {
    const me = this.me, up = this.up, deep = me.under ? W - me.p.y : 0;
    const rn = this.rain; if (rn && rn.k > .5 && !me.under && this.tick % 10 === 0 && !rn.dry.some(d => Math.hypot(me.p.x - d.x, me.p.z - d.z) < d.r)) this.strike(3, v3(me.p.x, W - 1, me.p.z), 'rain');
    for (const b of this.blades) { b.t += DT; b.x += b.dx * b.sp * DT; b.z += b.dz * b.sp * DT; if (b.hit) continue; const x = me.p.x - b.x, z = me.p.z - b.z, al = x * b.dx + z * b.dz, off = Math.abs(x * b.dz - z * b.dx); if (Math.abs(al + off * off * .055) < .75 && off < b.w && up < b.h && deep < 1.6) { b.hit = true; this.strike(14, v3(me.p.x - b.dx, me.p.y, me.p.z - b.dz), 'blade'); } } this.blades = this.blades.filter(b => b.t < 92 / b.sp);
    for (const q of this.walls) { q.t += DT; q.d += q.sp * DT; if (q.hit) continue; const x = me.p.x - TEMPLE.x, z = me.p.z - TEMPLE.z, al = x * q.dx + z * q.dz - q.d, s = -x * q.dz + z * q.dx; if (Math.abs(al) < .7) { q.hit = true; if (deep < 3 && !q.holes.some(h => Math.hypot(s - h.s, me.p.y + .9 - W - h.y) < h.r)) this.strike(26, v3(me.p.x - q.dx * 2, me.p.y + 1, me.p.z - q.dz * 2), 'wall'); else this.w.emit({ t: 'gate', n: 1 }); } } this.walls = this.walls.filter(q => q.d < 60);
    for (const b of this.bites) { b.t += DT; if (b.t >= b.T) { this.w.emit({ t: 'water', p: v3(b.x, Math.max(W, b.y), b.z), r: b.r, big: true }); this.w.emit({ t: 'thud', p: v3(b.x, b.y, b.z), v: 1.9 }); if (Math.hypot(me.p.x - b.x, me.p.z - b.z) < b.r && Math.abs(me.p.y - b.y) < 3.4) this.strike(28, v3(b.x, b.y, b.z), 'bite'); if (b.gold && this.state === 'fight') { this.w.emit({ t: 'pop', p: v3(b.x, b.y + 1, b.z), big: true }); this.hp -= Math.min(this.hp - 1, this.max * .02); this.stun('wall'); this.mem.stone = v3(b.x, b.y, b.z); this.phases(); break; } } } this.bites = this.bites.filter(b => b.t < b.T);
    // the dark copy walks your own path
    const c = this.clone; if (c) { c.t += DT; c.cd -= DT; c.hit -= DT; const f = this.hist[Math.min(this.hist.length - 1, c.i)]; if (f) { c.p = { ...f.p }; c.yaw = f.yaw; if (this.hist.length >= 640) c.i = Math.max(0, c.i); else c.i++; } c.k = Math.min(1, c.t / .6) * (this.foes[0]?.hp > 0 ? 1 : 0); if (this.foes[0]) this.foes[0].p = add(c.p, v3(0, 1.1, 0));
      if (!this.foes[0] || this.foes[0].hp <= 0) { this.w.emit({ t: 'pop', p: add(c.p, v3(0, 1, 0)), big: true }); this.clone = null; this.foes = []; this.shake(.35); }
      else if (c.t > .8) { if (f?.fire && c.cd <= 0) { c.cd = .24; const o = add(c.p, v3(0, 1.4, 0)), d = nrm(sub(add(me.p, v3(0, 1, 0)), o)); this.swarm.orb(add(o, d, .8), v3(d.x * 26, d.y * 26, d.z * 26), 2.6, .20, 6); this.say('dark', 1, o); } if (c.hit <= 0 && Math.hypot(me.p.x - c.p.x, me.p.y - c.p.y, me.p.z - c.p.z) < 1.1) { c.hit = 1; this.strike(16, c.p, 'clone'); } } }
    // shots of the copy that cross her hurt her
    for (const o of this.swarm.orbs) if (o.live && o.free && o.t > .1) for (const n of ['head', 'n4', 'n3', 'n2']) { const q = this.parts[n].p; if (Math.hypot(o.p.x - q.x, o.p.y - q.y, o.p.z - q.z) < 2.4) { o.live = false; this.wound(45, o.p); this.seen = 1; break; } }
    for (const g of this.geysers) if (g.on > .6 && Math.hypot(me.p.x - g.x, me.p.z - g.z) < g.r && up < 6 && !me.dead) { me.under = false; me.state = 'air'; me.grounded = false; me.spin = 0; me.v = v3(me.v.x * .2, 41, me.v.z * .2); me.jumpKind = 'geyser'; (me as any).cut = false; me.p.y = Math.max(me.p.y, W + .4); me.safe = Math.max(me.safe, .4); this.w.emit({ t: 'move', name: 'geyser' }); this.splash(v3(g.x, W, g.z), 3); g.on = .3; }
  }
}
const once = (b: Colossus, k: string, t: number, at: number) => { if (t >= at && !b.mem[k]) { b.mem[k] = 1; return true; } return false; };
const A = (id: string, phase: number, cool: number, dur: number, run: (b: Tow, t: number, first: boolean) => void, rank = 1): Attack => ({ id, rank, phase, min: 0, max: 999, cool, dur, run: run as unknown as Attack['run'] });
/** her whole neck shakes with the voice */
const howl = (b: Tow, t: number, a: number, z: number) => { const k = span(t, a, a + .12) * (1 - span(t, z - .5, z)), L = b.long, q = b.w.time; if (k <= 0) return; L.more('hy', Math.sin(q * 17) * .09 * k); L.more('hz', Math.sin(q * 21.5 + 1) * .15 * k); L.more('bend', Math.sin(q * 13) * .25 * k); L.more('jaw', Math.sin(q * 34) * .07 * k); L.tremble = Math.max(L.tremble, .7 * k); };
const ROAR = A('roar', 0, 0, 3.2, (b, t) => { const k = span(t, .1, .8) * (1 - span(t, 2.5, 3.1)), L = b.long; b.mem.solid = k * .8; L.play(ROAR_T, t); L.free = .1; howl(b, t, .72, 2.4); if (once(b, 'g', t, .28)) L.swallow(.5); if (once(b, 'r', t, .7)) { b.w.emit({ t: 'roar', big: true, p: { ...b.parts.head.p } }); const a = Math.atan2(b.p.z - TEMPLE.z, b.p.x - TEMPLE.x); for (let i = -2; i <= 2; i++) b.blade(a, i * 11.5, 21, 2); } });
/** FINAL BLOW, Drown the Sky: the whole lake rises, hangs over you and falls.
 *  Ways out: leap from a water spout into it and break its heart from inside, or hit her head with a charged shot while the closing ring is gold. */
const SKYT = SKY_T(13.2);
const SKY = A('sky', 2, 60, 20, (b, t, first) => {
  const T0 = 3.2, T1 = T0 + 10, F = b.final, me = b.me; if (first) { b.swarm.scatter(); (b as any).endFinal(); b.walls = []; b.blades = []; b.say('skyrise'); const a0 = Math.atan2(me.p.z - TEMPLE.z, me.p.x - TEMPLE.x); for (const k of [-1, 1]) { const a = (Math.floor(a0 / (Math.PI / 3)) + .5 + (k > 0 ? 3 : 0)) * Math.PI / 3; b.geysers.push({ x: TEMPLE.x + Math.cos(a) * 9, z: TEMPLE.z + Math.sin(a) * 9, on: 0, r: 2.3 }); } b.final = { t: 0, T: T1, x: b.geysers[0].x, z: b.geysers[0].z, fire: 0, gap: 0 }; b.sky = { h: 52, t: 0, T: T1, ring: 1, gold: false, way: '', fall: 0, heart: v3(TEMPLE.x, W + 50, TEMPLE.z) }; b.w.emit({ t: 'final', step: 'start', way: 'sky' }); me.safe = Math.max(me.safe, T0 + .4); return; }
  const s = b.sky; if (!F || !s) return; F.t = t; s.t = t; const k = span(t, .6, 3), fall = clamp((t - T0) / (T1 - T0), 0, 1); b.mem.solid = .55; b.mem.turn = .1; const L = b.long; if (F.fire && b.mem.why) { L.play(TORN, t - F.fire); L.free = 0; L.tremble = .6 * Math.exp(-(t - F.fire) * 2); } else { L.play(SKYT, t); L.free = .25; L.tremble = Math.max(span(t, .8, 1.5) * (1 - span(t, 2.6, 3)), F.fire ? 0 : span(t, 3, 4) * (.35 + .65 * fall)); if (once(b, 'gulp', t, 2.6)) L.swallow(.8); // the lake presses her down, step by step
    if (!F.fire && t > T0 + 1.2) { const c = ((t - T0 - 1.2) % 2.9) / 2.9; if (c < .16) L.more('h', -1.1 * Math.sin(c / .16 * Math.PI)); if (c > .72 && t < T1 - 1) { L.more('jaw', .35); L.shift('H', 0, -1.6, -2.2); } } }
  if (!F.fire) { s.h = 47 * k - 9 * fall - 14 * fall * fall; for (const g of b.geysers) g.on = Math.min(1, Math.max(g.on, 0) + (t > T0 + .5 ? DT * 1.2 : 0)); const c = ((t - T0 - 1.2) % 2.9) / 2.9; s.ring = t > T0 + 1.2 ? 1 - c : 1; s.gold = t > T0 + 1.2 && c > .80; if (s.gold && once(b, 'g' + ((t - T0 - 1.2) / 2.9 | 0), t, 0)) b.say('gold'); }
  s.heart = v3(me.p.x, W + s.h + 3, me.p.z); if (!s.way && t > T0 && me.p.y > W + s.h - 2.4) s.way = 'heart';
  if (s.way && !F.fire) { F.fire = t; b.mem.why = s.way; b.w.emit({ t: 'final', step: 'safe', way: s.way }); b.say('skybreak', 1, v3(me.p.x, W + 20, me.p.z)); me.safe = Math.max(me.safe, 2.5); }
  if (!F.fire && t >= T1) { F.fire = t; b.w.emit({ t: 'final', step: 'fire', way: 'sky' }); b.say('skyfall', 1, v3(me.p.x, W + 12, me.p.z)); me.safe = 0; const r = b.strike(1000, v3(me.p.x + (b.p.x - me.p.x) * .05, me.p.y + 12, me.p.z + (b.p.z - me.p.z) * .05), 'sky'); let way: string = r === 'parry' ? 'parry' : r === 'block' && !me.dead ? 'shield' : ''; if (!way && r !== 'hurt') { me.dashT = 0; me.state = 'air'; b.strike(1000, v3(me.p.x, me.p.y + 12, me.p.z + .1), 'sky'); } b.mem.why = way; b.w.emit({ t: 'final', step: way ? 'safe' : 'fail', way }); }
  if (F.fire) { s.fall = (t - F.fire) / 1.4; for (const g of b.geysers) g.on = Math.max(0, g.on - DT * 2); if (t > F.fire + 1.5) { const won = b.mem.why; (b as any).endFinal(); if (won && !me.dead) { if (won === 'parry' || won === 'heart') b.wound(b.max * .08, b.parts.head.p); if (b.state === 'fight') { b.w.emit({ t: 'bossfall' }); (b as any).stagger('R'); } } else if (b.atk) b.at = b.atk.dur; } }
});
/** n bites: she sinks, comes up beside you, and her head falls like a tower. After the last one she is stuck for a moment. Whoever stands on an outer stone lures her teeth into it. */
const bites = (b: Tow, t: number, n: number) => { const P = 2.6; let i = Math.min(n - 1, Math.max(0, (t - .2) / P | 0)); const u = t - .2 - i * P, me = b.me, stuck = i === n - 1 && u > 2, L = b.long, free = i === n - 1 && u > 3.44; L.play(n > 1 ? BITE_T : SNAP_T, t); L.free = 0; if (u < .75 && t < n * P) { b.mem.sink = u > .27 ? 1 : 0; b.mem.fast = 3.4; if (u > .5) { const a = Math.atan2(me.p.z - TEMPLE.z, me.p.x - TEMPLE.x); b.th = a + (i % 2 ? .5 : -.5); b.radius = Math.max(18, Math.hypot(me.p.x - TEMPLE.x, me.p.z - TEMPLE.z) + 9); } } if (once(b, 'up' + i, t, .2 + i * P + .8)) { b.splash(b.p, 6, true); b.say('rise'); }
    if (u > .75 && u < 1.75) { b.mem.solid = .35; const q = b.w.time * 5; if (u > 1.1) { L.shift('H', Math.sin(q) * 1.1, 0, 0); L.more('hz', Math.sin(q + .8) * .14); L.more('bend', -Math.sin(q) * .3); } } if (once(b, 'g' + i, t, .2 + i * P + 1.3)) { L.swallow(.4, .7); b.tell = 1.7; } if (once(b, 'm' + i, t, .2 + i * P + 1.05)) { const e = .45; b.mem.x = me.p.x + me.v.x * e; b.mem.z = me.p.z + me.v.z * e; b.mem.y = Math.max(me.p.y, W - 1); const s = STONES.find(s => s.r < 2 && Math.hypot(s.x - b.mem.x, s.z - b.mem.z) < s.r + 1.5); if (s) { b.mem.x = s.x; b.mem.z = s.z; b.mem.y = s.y; } b.bites.push({ x: b.mem.x, y: b.mem.y, z: b.mem.z, r: 3.3, t: 0, T: .95 / b.speedUp, gold: !!s }); }
    if (u > 1.72 && b.mem.x !== undefined) { // the neck straightens like a whip; her teeth meet at 2.0; then she tears at the stone
      const e = clamp((u - 1.74 + .5 / L.rate) / .25, 0, 1), dx = b.mem.x - b.p.x, dz = b.mem.z - b.p.z, l = Math.hypot(dx, dz) || 1, hop = u > 2 ? .9 * Math.exp(-7 * (u - 2)) * Math.abs(Math.sin((u - 2) * 11)) : 0, back = 2.9; L.mark = { p: v3(b.mem.x - dx / l * back, b.mem.y + 1.35 + hop, b.mem.z - dz / l * back), k: free ? 0 : Math.pow(e, 2.4) }; L.eye = v3(b.mem.x, b.mem.y + .9, b.mem.z); b.mem.solid = .5;
      if (once(b, 's' + i, t, .2 + i * P + 1.76)) { L.whip(6, v3(dx / l, .35, dz / l), 13, 2.2); b.mem.tug = 0; } if (once(b, 'e' + i, t, .2 + i * P + 2.0)) { L.whip(9, v3(0, 1, 0), 9, 2.4); L.nod(0, 4, 3); L.kick({ h: -3, cR: 8, cL: 8 }); }
      const tear = span(u, 2.1, 2.2) * (1 - span(u, 2.45, 2.6)) + (stuck && !free ? span(u, 2.6, 2.75) * (1 - span(u, 3.3, 3.4)) * .7 : 0); if (tear > 0) { L.more('hy', Math.sin(u * 27) * .22 * tear); L.more('hz', Math.sin(u * 27 + 1.2) * .34 * tear); L.more('bend', Math.sin(u * 27 - .8) * .5 * tear); L.tremble = .5 * tear; } }
    if (stuck) { b.mem.solid = 1; b.mem.turn = 0; if (once(b, 'f', t, .2 + i * P + 3.46)) { b.splash(b.mem.x === undefined ? b.p : v3(b.mem.x, Math.max(W, b.mem.y), b.mem.z), 2.2); L.whip(10, v3(0, 1, 0), 10); } } if (t > n * 2.6 + 1.5) b.radius = RAD + 1; };
const ATT: Attack[] = [
  // UPSIDE RAIN: the lake falls into the sky. Three dry places wander over the stones; under water you are safe too, and Nuvok holds a while.
  A('rain', 0, 26, 11, (b, t, first) => { if (first) b.say('rain'); const k = span(t, 1.2, 1.8) * (1 - span(t, 10, 10.6)), q = b.w.time; b.rain = { t, k, dry: [0, 1, 2].map(i => { const r = i ? 13.6 : 2.0, a = i ? i * Math.PI + q * (.20 + b.phase * .03) : q * .9; return { x: TEMPLE.x + Math.cos(a) * r, z: TEMPLE.z + Math.sin(a) * r, r: i ? 3.3 : 2.9 - b.phase * .2 }; }) }; { const L = b.long, s = Math.sin(q * 1.1), c = Math.sin(q * .83 + 1); L.play(RAIN_T, t); L.free = .15 + .75 * span(t, 2, 3) * (1 - span(t, 9.3, 9.7)); L.tremble = Math.max(.8 * span(t, .5, .9) * (1 - span(t, 1.3, 1.5)), .22 * k); if (k > 0) { L.shift('R', s * .9 * k, c * 1.1 * k, c * .8 * k); L.shift('L', s * .9 * k, -c * 1.1 * k, -s * .8 * k); L.more('roll', c * .05 * k); } if (once(b, 'g', t, 1.0)) L.swallow(.6); } if (b.rank >= 3 && once(b, 'x', t, 5)) for (let i = 0; i < 3; i++) b.blade(b.th + i * .5, (R() - .5) * 8, 15); }),
  // GLASS SHOAL: 72 fish of glass leap out of the lake on all sides, each with its own mind
  A('shoal', 0, 20, 8.6, (b, t, first) => { if (first) { b.say('song'); b.mem.i = 0; } const N = 18, P = 1.45, L = b.long; L.play(SHOAL_T, t); L.free = .35; for (let w = 0; w < 4; w++) if (once(b, 'g' + w, t, .82 + w * P)) { L.swallow(.45); b.tell = 1.7; } while (b.mem.i < N * 4 && t > 1.1 + (b.mem.i / N | 0) * P + (b.mem.i % N) * .03) { const i = b.mem.i++, j = i % N, w = i / N | 0, a = b.th + Math.PI * (w % 2) + (j - N / 2) * .13, r = 15 + R() * 5, x = b.me.p.x + Math.cos(a) * r, z = b.me.p.z + Math.sin(a) * r; if (j % 6 === 0) b.splash(v3(x, W, z), 1.6); b.swarm.missile(v3(x, W + .3, z), v3(-Math.cos(a) * .3, 1, -Math.sin(a) * .3), j % 6 === 0 ? 'dive' : j % 3 === 0 ? 'twist' : b.rank >= 2 && w === 3 && j % 2 ? 'ghost' : j % 4 === 1 ? 'flank' : 'hunt', 15.5, b.rank >= 2 && w === 3 ? 1.4 + R() * 1.5 : 0); } }),
  // CRESCENTS: she mows the lake with both hands. Jump over the blades of water, or dive below them.
  A('blades', 0, 14, 8.4, (b, t) => { const n = 5 + b.phase, P = 6.6 / n; b.long.play(MOW_T(n), t); b.long.free = .12; for (let i = 0; i < n; i++) { const T = 1 + i * P, s = i % 2 ? 'R' : 'L'; if (once(b, 't' + i, t, T - .5)) b.tell = 1.7; if (once(b, 'b' + i, t, T)) { const a = b.th + (i % 2 ? 1 : -1) * (.25 + .5 * R()) + (i % 4 === 3 ? Math.PI : 0); b.say('blade', 1, b.parts['hand' + s].p); b.blade(a, (R() - .5) * 3, 17 + b.phase * 2.5); if (b.phase > 0 && i % 3 === 2) b.blade(a + 1.57, 0, 17); } } }),
  // THREE BITES: she sinks, comes up beside you, and her head falls like a tower. After the third she is stuck for a moment.
  A('bite', 0, 15, 9.6, (b, t) => bites(b, t, 3)),
  A('snap', 0, 8, 4.5, (b, t) => bites(b, t, 1)),
  // two crescents right after each other, from both sides
  A('sweep', 0, 7, 4.5, (b, t) => { b.long.play(SWEEP_T, t); b.long.free = .12; for (let i = 0; i < 2; i++) { const T = .95 + i * 1.3; if (once(b, 't' + i, t, T - .5)) b.tell = 1.7; if (once(b, 'b' + i, t, T)) { b.say('blade', 1, b.parts['hand' + (i ? 'R' : 'L')].p); b.blade(b.th + (i ? 1 : -1) * (.5 + .3 * R()), (R() - .5) * 2, 23 + b.phase * 2); } } }),
  // SECOND YOU: your own reflection climbs out and repeats what you did, shots too. Lead its shots into her.
  A('second', 1, 30, 12.5, (b, t, first) => { if (first) b.say('mirror'); { const L = b.long, c = b.clone, q = b.w.time; L.play(SECOND_T, t); L.free = span(t, 2, 3) * (1 - span(t, 11, 11.4)) * .8; const k = span(t, 1.6, 2.6) * (1 - span(t, 11.2, 11.6)); if (k > 0 && c) { /* the threads: her hands go where he goes */ const h = b.hist[Math.min(b.hist.length - 1, c.i + 8)], m = h ? sub(h.p, c.p) : v3(), g = L.own(v3()), r = sub(c.p, g), Y = rot({ x: 0, y: Math.sin(-L.yaw / 2), z: 0, w: Math.cos(-L.yaw / 2) }, r), x = clamp(Y.x * .35, -3, 3), up = clamp((c.p.y - W - 1.4) * .8, 0, 3); L.shift('R', x + Math.sin(q * 7) * .35, up + Math.sin(q * 9.4) * .5 + m.y * 2, 0); L.shift('L', x + Math.sin(q * 6.3 + 2) * .35, up + Math.sin(q * 8.2 + 1) * .5 - m.y * 2, 0); L.more('cR', Math.sin(q * 10) * .22); L.more('cL', Math.sin(q * 9 + 2) * .22); L.more('hz', Math.sin(q * .9) * .2); } for (const [T, s] of [[8, 'R'], [8.25, 'L'], ...(b.rank >= 2 ? [[5, 'L']] as const : [])] as [number, 'R' | 'L'][]) { const u = (t - T + .3) / .6; if (u > 0 && u < 1) L.shift(s, 0, -7.5 * Math.sin(u * Math.PI), -2 * Math.sin(u * Math.PI)); } } if (once(b, 'c', t, .9)) { const back = Math.min(b.hist.length - 1, 170); b.clone = { i: b.hist.length - 1 - back, t: 0, cd: 0, hit: 1, p: { ...b.hist[b.hist.length - 1 - back].p }, yaw: 0, k: 0 }; b.foes = [{ p: { ...b.clone.p }, r: .75, hp: 420 * (1 + .2 * (b.rank - 1)), hit: 0 }]; b.splash(b.clone.p, 2); } if (t > 3 && !b.clone) b.at = 99; if (b.rank >= 2 && once(b, 'b1', t, 5)) b.blade(b.th + .4, 0, 15); if (once(b, 'b2', t, 8)) { b.blade(b.th - .4, 0, 15); b.blade(b.th + .9, 0, 15); } }),
  // THE LAKE STANDS UP: walls of water roll over the temple; only the round holes let you through, or the deep
  A('walls', 1, 24, 9.4, (b, t, first) => { if (first) b.say('wallrise'); const n = 3 + (b.rank > 2 ? 1 : 0); b.long.play(WALLS_T(n), t); b.long.free = .2; for (let i = 0; i < n; i++) if (once(b, 'g' + i, t, .55 + i * (6.2 / n))) { b.long.swallow(.45); b.tell = 1.7; } for (let i = 0; i < n; i++) if (once(b, 'w' + i, t, .9 + i * (6.2 / n))) { const a = b.th + [0, 1.2, -1.2, 2.4][i], dx = -Math.cos(a), dz = -Math.sin(a), x = b.me.p.x - TEMPLE.x, z = b.me.p.z - TEMPLE.z, s0 = -x * dz + z * dx, g = Math.max(1.4, b.up); b.walls.push({ d: -46, dx, dz, sp: 15 + b.phase * 1.5, t: 0, hit: false, holes: [-1, 0, 1].map(k => ({ s: s0 + (s0 > 0 ? -1 : 1) * (2.9 + R() * .7) + k * 9, y: clamp(g + 1.6 + (k ? R() * 1.2 : .4), 2.2, 9), r: 2.7 - b.phase * .15 })) }); } }),
];
/** Her chains, see boss.ts: a long move alone, or two short ones that ask for different answers */
const CHAINS: Chain[] = [
  { p: 0, a: ['snap', 'sweep'] }, { p: 0, a: ['sweep', 'snap'] }, { p: 0, a: ['rain'] }, { p: 0, a: ['shoal'] }, { p: 0, a: ['blades'] }, { p: 0, a: ['bite'] },
  { p: 1, a: ['second'] }, { p: 1, a: ['walls'] }, { p: 1, a: ['sweep', 'bite'] }, { p: 1, a: ['shoal', 'snap'] }, { p: 1, a: ['snap', 'sweep', 'snap'] },
  { p: 2, a: ['walls', 'snap'] }, { p: 2, a: ['second', 'sweep'] }, { p: 2, a: ['rain', 'snap'] }, { p: 2, a: ['shoal', 'sweep'] }, { p: 2, a: ['sweep', 'sweep', 'bite'] },
];
const KIT: Kit = { name: 'UNDERTOW', names: TOW_PARTS, box: BOX, arena: { x: TEMPLE.x, y: W, z: TEMPLE.z, r: 56 }, roar: () => ROAR, doom: () => SKY, attacks: () => ATT, chains: () => CHAINS, long: new Set(['rain', 'shoal', 'blades', 'bite', 'second', 'walls']) };
export const TOW_ATT = [...ATT, SKY];
