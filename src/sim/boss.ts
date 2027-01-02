import RAPIER from '@dimforge/rapier3d-compat';
import { World, V3, v3, DT, G_WORLD, G_BOSS, rot, yq } from './world';
import { surface } from './terrain';
import { ARENA } from './level';
import { wrap } from './player';
import type { Player } from './player';
import { Swarm, Mind } from './swarm';
import { Heavy, Foot, Q, Side, SIDES, add, sub, dot, len, nrm, clamp, span } from './heavy';
import { MORE, type Works } from './ninemore';
import { HOT, SLEEP, WAKE, ROAR_K, SLAM, STOMP, STOMP2, RUSH, STORM, SCRAP, SAWS, BLOOM, LOOM, NOVA, DOOM_K, FALL, DEATH } from './ninekeys';

export interface Beam { a: V3; b: V3; r: number; hot: boolean; id?: number; dmg?: number }
/** one of the eight ghosts of the final blow; its chest light can be shot out when it is marked gold */
export interface Ghost { x: number; z: number; yaw: number; n: number; gold: boolean; on: number }
export interface Sun { p: V3; hp: number; hit: number; ghost: number }
export interface Ring { x: number; z: number; y: number; R: number; v: number; max: number; dmg: number; hit: boolean }
export interface Mark { x: number; z: number; y: number; r: number; t: number; T: number; dmg: number; kind: 'rocket' | 'fist' | 'rush'; w?: number; l?: number; yaw?: number; from?: V3; /** his way ends at a pillar */ gold?: boolean; /** one of very many: little smoke, so that the gaps stay in sight */ light?: boolean }
/** One attack. `run` is called every step with the time since it began; ranks and phases only decide which ones are in the list. */
export interface Attack { id: string; rank: number; phase: number; min: number; max: number; cool: number; dur: number; run(b: Colossus, t: number, first: boolean): void }

function segDist(p1: V3, q1: V3, p2: V3, q2: V3) { const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1) || 1e-6, e = dot(d2, d2) || 1e-6, f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b; let s = den > 1e-6 ? clamp((b * f - c * e) / den, 0, 1) : 0, t = (b * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); } return len(sub(add(p1, d1, s), add(p2, d2, t))); }

export const PARTS = ['pelvis', 'torso', 'head', 'core', 'petal0', 'petal1', 'petal2', 'pod', 'armR', 'armL', 'foreR', 'foreL', 'fistR', 'fistL', 'thighR', 'thighL', 'shinR', 'shinL', 'kneeR', 'kneeL', 'footR', 'footL'] as const;
export type PartName = typeof PARTS[number];
/** half sizes and centre of the box that stops shots */
const BOX: Partial<Record<PartName, [number, number, number, number, number, number]>> = { pelvis: [1.6, .8, 1.0, 0, 0, 0], torso: [2.9, 1.9, 1.05, 0, 1.75, .15], head: [.75, .6, 1.0, 0, .5, -.3], core: [.85, .85, .45, 0, 0, 0], armR: [1.1, 1.6, 1.05, .2, -.7, 0], armL: [1.1, 1.6, 1.05, -.2, -.7, 0], foreR: [.9, 1.5, .95, .1, -1.4, 0], foreL: [.9, 1.5, .95, -.1, -1.4, 0], fistR: [.85, 1.2, .85, 0, -1.1, 0], fistL: [.85, 1.2, .85, 0, -1.1, 0], thighR: [.75, 1.45, .85, 0, -1.4, 0], thighL: [.75, 1.45, .85, 0, -1.4, 0], shinR: [.7, 1.4, .85, 0, -1.6, 0], shinL: [.7, 1.4, .85, 0, -1.6, 0], kneeR: [.8, .75, .8, 0, 0, -.2], kneeL: [.8, .75, .8, 0, 0, -.2], footR: [.9, .5, 1.6, 0, -.3, -.3], footL: [.9, .5, 1.6, 0, -.3, -.3] };

/** what makes one guardian different from the others */
export interface Kit { name: string; names: readonly string[]; box: Record<string, [number, number, number, number, number, number]>; arena: { x: number; y: number; z: number; r: number }; roar(): Attack; doom(): Attack; attacks(): Attack[]; /** the chains of moves, and the moves that take long */ chains(): Chain[]; long: Set<string> }
/** p: from which phase on; each phase forgets the chains of the phase before the last one. solo: only in its own phase */ export interface Chain { p: number; solo?: boolean; a: string[] }
const NINE: Kit = { name: 'COLOSSUS NINE', names: PARTS, box: BOX as Kit['box'], arena: ARENA, roar: () => ROAR, doom: () => DOOM, attacks: () => ATTACKS, chains: () => CHAINS, long: new Set(['storm', 'scrap', 'bloom', 'loom', 'nova', 'factory']) };
export class Colossus {
  static ATT: Attack[] = []; name: string; arena: Kit['arena']; foes: { p: V3; r: number; hp: number; hit: number }[] = []; state: 'sleep' | 'wake' | 'fight' | 'stagger' | /** run hot, stands there and steams */ 'hot' | 'dead' | 'gone' = 'sleep'; t = 0; rank = 1; phase = 0; hp = 1; max = 1; knee = { R: 1, L: 1 }; kneeMax = 1; best = 0;
  p = v3(ARENA.x, 0, ARENA.z - 8); yaw = Math.PI; /** how far the chest is open: over .5 the core can be hurt */ pose = { open: 0 }; want = { open: 0 }; beams: Beam[] = []; rings: Ring[] = []; marks: Mark[] = []; dome: { p: V3; R: number; warn: number } | null = null; /** the war factory, as long as it stands */ works: Works | null = null;
  parts = {} as Record<string, { p: V3; q: Q; hit: number }>; bodies = {} as Record<string, { b: RAPIER.RigidBody; c: RAPIER.Collider }>; atk: Attack | null = null; at = 0; protected wait = 1; last = ''; protected cools: Record<string, number> = {};
  walk = v3(); mem: Record<string, any> = {}; hurtT = 0; protected away = 0; stats: Record<string, number> = {}; /** bones, springs and feet; undertow.ts has her own */ body: Heavy; /** 0 = his head keeps to the move, 1 = he watches the player */ gaze = 1; /** both heels plough through the ground */ skid = false; private circle = 1; private loose = false; private come = false; private speed = v3(); /** no slow start and stop for this step: he throws himself forward */ sharp = false; private flap = [0, 0, 0]; private flapV = [0, 0, 0];
  /** what flies on its own; the white bar: empty = he falls and lies open; the final blow */ swarm: Swarm; poise = 1; suns: Sun[] = []; ghosts: Ghost[] = []; final: { t: number; T: number; x: number; z: number; fire: number; gap: number } | null = null; protected next: Attack | null = null; protected recent: [number, number][] = [];
  /** the rhythm of his fight: his moves come in short chains, and after every chain he has run hot and has to let off steam. While free is set nothing of him can hurt:
   *  how long it lasts, how much of it is left and what brought it about */
  free: { t: number; T: number; why: 'hot' | 'bar' | 'wall' | 'parry' | 'knee' | 'kick' } | null = null; chain: string[] = []; protected bag: string[][] = []; protected wish = 0; protected rose = false;
  constructor(public w: World, public me: Player, public kit: Kit = NINE) {
    this.body = new Heavy(this);
    this.name = kit.name; this.arena = kit.arena; for (const n of kit.names) { this.parts[n] = { p: v3(), q: { x: 0, y: 0, z: 0, w: 1 }, hit: 0 }; const s = kit.box[n]; if (!s) continue; const b = w.w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()), c = w.w.createCollider(RAPIER.ColliderDesc.cuboid(s[0], s[1], s[2]).setTranslation(s[3], s[4], s[5]).setCollisionGroups(G_BOSS), b); this.bodies[n] = { b, c }; w.own(c, { boss: this, part: n as PartName }); }
    this.swarm = new Swarm(w, me, this); w.boss = this; this.reset(1);
  }
  get active() { return this.state !== 'sleep' && this.state !== 'gone'; }
  /** asleep, or about to wake but still without a move */ get dozing() { return this.state === 'sleep' || this.state === 'wake' && this.t < 0; }
  get gy() { return surface(this.p.x, this.p.z); }
  /** sin and cos of the facing direction; front is -Z like the player */
  get fwd() { return v3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  reset(rank = this.rank) {
    this.rank = clamp(rank, 1, 5); this.state = 'sleep'; this.t = 0; this.phase = 0; this.max = this.hp = 11500 * (1 + .25 * (this.rank - 1)); this.kneeMax = 1000 * (1 + .25 * (this.rank - 1)); this.knee = { R: this.kneeMax, L: this.kneeMax }; this.p = v3(ARENA.x, 0, ARENA.z - 10); this.yaw = this.meet(); this.beams = []; this.rings = []; this.marks = []; this.dome = null; this.works = null; this.atk = null; this.cools = {}; this.last = ''; this.away = 0; this.poise = 1; this.next = null; this.free = null; this.chain = []; this.bag = []; this.lead = ''; this.rose = false; this.endFinal(); this.swarm?.clear();
    this.pose.open = this.want.open = 0; this.skid = false; this.walk = v3(); this.speed = v3(); this.asleep(); this.solve(); for (const n in this.bodies) { const x = this.bodies[n]; x.c.setEnabled(true); x.b.setTranslation(this.parts[n as PartName].p, true); x.b.setRotation(this.parts[n as PartName].q, true); }
  }
  /** on one knee, one fist on the ground */ private asleep() { this.body.reset(SLEEP, { R: { x: 1.9, z: 2.9, kneel: true }, L: { x: -1.75, z: -1.2 } }, { R: this.fist(3.3, -3.0) }); }
  /** where a wrist is while its fist stands on the ground */ private fist(x: number, z: number) { const q = this.local(v3(x, 0, z)); return v3(q.x, surface(q.x, q.z) + 2.05, q.z); }
  /** point in the boss's own space (x right, y up from the ground, z backwards) to the world */
  local(o: V3) { const r = rot(yq(this.yaw), o); return v3(this.p.x + r.x, this.gy + o.y, this.p.z + r.z); }
  toLocal(o: V3) { const r = rot(yq(-this.yaw), v3(o.x - this.p.x, 0, o.z - this.p.z)); return v3(r.x, o.y - this.gy, r.z); }
  get dist() { return Math.hypot(this.me.p.x - this.p.x, this.me.p.z - this.p.z); }
  get speedUp() { return 1 + this.phase * .13 + (this.rank - 1) * .07; }

  // ---- damage in
  /** returns how strongly the part was hurt: 0 = bounced off the armour, 1 = normal, 2 = weak point */
  hit(part: PartName, dmg: number, at: V3) {
    if (this.state === 'sleep') { this.wake(); return 0; } if (this.state === 'dead' || this.state === 'gone' || this.state === 'wake') return 0;
    let k = .14, level = 0; const kn = part === 'kneeR' ? 'R' : part === 'kneeL' ? 'L' : null;
    if (part === 'core' && this.pose.open > .5) { k = this.free ? 4 : 2.2; level = 2; } else if (part === 'head') { k = .75; level = 1; } else if (kn && this.knee[kn] > 0) { k = 1; level = 2; }
    else if (part === 'torso') { const l = rot({ ...this.parts.torso.q, x: -this.parts.torso.q.x, y: -this.parts.torso.q.y, z: -this.parts.torso.q.z }, sub(at, this.parts.torso.p)); if (l.z > .9 && l.y > 1.2 && l.y < 3.2 && Math.abs(l.x) < 1.2) { k = 1.1; level = 1; } }
    const d = dmg * k; this.parts[part].hit = level ? 1 : .35; if (level) this.hurtT = .12; this.hp -= d;
    this.body.flinch(at, nrm(sub(at, v3(this.me.p.x, this.me.p.y + 1.4, this.me.p.z))), clamp(dmg * (level ? 1 : .55) / 160, level ? .14 : .05, 1), part, this.parts.torso.p);
    if (kn && this.knee[kn] > 0) { this.knee[kn] -= dmg; if (this.knee[kn] <= 0) { this.w.emit({ t: 'bossbreak', p: { ...this.parts[part].p } }); this.stagger(kn, 'knee'); } }
    if (level) this.shake(d / 8200); this.phases(); return level;
  }
  protected phases() {
    const ph = this.hp <= 0 ? 3 : this.hp < this.max * .34 ? 2 : this.hp < this.max * .67 ? 1 : 0; if (this.state === 'dead' || this.state === 'gone') return;
    if (ph === 3) this.die(); else if (ph > this.phase) { this.phase = ph; if (ph === 2) this.next = this.kit.doom(); this.w.emit({ t: 'bossphase', n: ph }); this.chain = []; this.bag = []; if (this.state === 'fight' && !this.final) this.begin(this.kit.roar()); else this.rose = this.state === 'hot' || this.state === 'stagger'; }
  }
  /** his own weapons thrown back at him: always count, wherever they land */
  wound(d: number, at: V3) { if (this.state !== 'fight' && this.state !== 'stagger' && this.state !== 'hot') return; this.hp -= d; this.hurtT = .12; this.w.emit({ t: 'armor', p: { ...at }, level: 1 }); if (this.body) this.body.flinch(at, nrm(sub(this.parts.torso.p, at)), clamp(d / 260, .12, 1), 'torso', this.parts.torso.p); this.shake(d / 900); this.phases(); }
  /** takes from the white bar; when it is empty he falls */
  shake(k: number) { if (this.state !== 'fight' || this.final || this.hp <= 0) return; this.poise -= k; if (this.poise <= 0) { this.poise = 1; this.w.emit({ t: 'bossfall' }); this.stagger(Math.random() < .5 ? 'R' : 'L'); } }
  /** seconds of silence between the moment he notices you and his first move, for the scene that shows him; 0 = none */ hush = 0;
  /** his body is not there yet: he sleeps on, whatever happens */ deaf = false;
  wake() { if (this.state !== 'sleep' || this.deaf) return; this.state = 'wake'; this.t = -this.hush; this.awake = !this.hush; this.w.emit({ t: this.hush ? 'bosshush' : 'bosswake' }); }
  /** the silence before the waking is over */ awake = true;
  /** he turns to where the player will come from, as long as nobody can see it */
  protected meet() { const me = this.me, q = me.dead > 0 ? me.home : me.p, x = q.x - this.p.x, z = q.z - this.p.z; return Math.atan2(-x, -z); }
  protected stagger(s: 'R' | 'L', why: 'bar' | 'wall' | 'parry' | 'knee' | 'kick' = 'bar') { this.state = 'stagger'; this.t = 0; this.mem = { s, quick: why === 'parry', back: why === 'wall' || why === 'kick' ? this.fwd : null }; this.clear(); this.still(); this.free = { t: 0, T: why === 'parry' ? 4.1 : 5.8, why }; }
  /** nothing of his is left in the air or on the ground: the time that begins now belongs to the player */
  /** near enough for kicks to go into the open core */ reach(o: V3) { return Math.hypot(this.p.x - o.x, this.p.z - o.z) < 6.2; }
  protected still() { this.swarm.scatter(); for (const s of this.swarm.saws) if (s.live && !s.home) { s.live = false; this.w.emit({ t: 'pop', p: v3(s.x, s.y + 1, s.z), big: true }); } this.rings = []; this.chain = []; }
  /** his own strength stops him: he ran into a pillar, or his blow met the shield at the last moment */
  /** a kick that lands while his magnet pulls you to him: he hits himself with his own hands; or while his fists are stuck in the floor: the works run dry */ kicked(o: V3) { const works = this.atk?.id === 'factory'; if (this.atk?.id !== 'yank' && !works || this.at < (works ? 1.9 : 1.2) || this.at > (works ? 10 : 4) || this.free || this.pose.open < .5 || !this.reach(o)) return false; this.w.emit({ t: 'boom', p: { ...this.parts.core.p }, r: 2, big: false }); this.hp -= Math.min(this.hp - 1, this.max * .025); this.stun('kick'); this.phases(); return true; }
  stun(why: 'wall' | 'parry' | 'kick', s: Side = Math.random() < .5 ? 'R' : 'L') { if (this.state !== 'fight' || this.final || this.hp <= 0) return; this.w.emit({ t: 'bossfall', why }); this.stagger(s, why); }
  /** what one hears when he lets off steam */ protected breath = 'hot';
  /** the chain is over: he has run hot, opens the doors of his chest and lets off steam */
  protected vent() { this.state = 'hot'; this.t = 0; this.clear(); this.still(); this.free = { t: 0, T: 6.3 - .3 * (this.rank - 1), why: 'hot' }; this.w.emit({ t: 'bossfall', why: 'hot' }); this.w.emit({ t: 'bosscue', id: this.breath, s: 1, p: { ...this.parts.core.p } }); }
  protected clear() { this.atk = null; if (this.works) this.works.jam = true; this.beams = []; this.marks = this.marks.filter(m => m.kind === 'rocket'); this.dome = null; this.skid = false; const B = this.body; B.pins = {}; B.plant = {}; B.frozen = false; B.tremble = 0; }
  protected endFinal() { this.final = null; this.suns = []; this.ghosts = []; }
  protected die() { this.free = null; this.endFinal(); this.swarm.scatter(); this.hp = 0; this.state = 'dead'; this.t = 0; this.clear(); this.marks = []; this.rings = []; this.best = Math.max(this.best, this.rank); this.w.emit({ t: 'bossdead', rank: this.rank }); }

  // ---- damage out
  hurt(d: number, from: V3, why: string) { this.strike(d, from, why); }
  /** everything that hurts the player goes through here. A crowd may take at most 40 in 0.4 s, so nobody dies within a single picture. */
  strike(d: number, from: V3, why: string): '' | 'block' | 'parry' | 'hurt' {
    const now = this.w.time; if (d < 30) { this.recent = this.recent.filter(q => now - q[0] < .4); let s = 0; for (const q of this.recent) s += q[1]; if (s + d > 40) return ''; }
    if (this.me.hurt(d, from)) { if (d < 30) this.recent.push([now, d]); this.stats[why] = (this.stats[why] ?? 0) + 1; this.w.emit({ t: 'hurt', d, why }); return 'hurt'; }
    if (this.me.last === 'parry') { this.swarm.turn(6.5); if (why === 'fist' || why === 'rush' || why === 'foot' || why === 'bite') this.stun('parry'); else this.shake(d < 10 ? .05 : .25); } return this.me.last;
  }
  protected hazards() {
    const me = this.me, a = v3(me.p.x, me.p.y + .22, me.p.z), b = v3(me.p.x, me.p.y + Math.max(.3, me.h - .22), me.p.z), up = me.p.y - surface(me.p.x, me.p.z);
    for (const m of this.beams) if (m.hot && !(m.id !== undefined && this.mem['h' + m.id]) && segDist(a, b, m.a, m.b) < m.r + .24) { if (m.id !== undefined) this.mem['h' + m.id] = 1; this.hurt(m.dmg ?? 10, v3(me.p.x + (this.p.x - me.p.x) * .1, me.p.y, me.p.z + (this.p.z - me.p.z) * .1), 'beam'); }
    for (const r of this.rings) { r.R += r.v * DT; const d = Math.hypot(me.p.x - r.x, me.p.z - r.z); if (!r.hit && Math.abs(d - r.R) < .65 && up < .8 && Math.abs(me.p.y - r.y) < 3) { r.hit = true; this.hurt(r.dmg, v3(r.x, r.y, r.z), 'ring'); } } this.rings = this.rings.filter(r => r.R < r.max);
    for (const m of this.marks) { m.t += DT; if (m.t >= m.T && m.kind !== 'rush') { const d = Math.hypot(me.p.x - m.x, me.p.z - m.z); if (d < m.r && me.p.y - m.y < 3.4) this.hurt(m.dmg, v3(m.x, m.y, m.z), m.kind); this.w.emit(m.kind === 'fist' ? { t: 'crush', p: v3(m.x, m.y, m.z), r: m.r } : { t: 'boom', p: v3(m.x, m.y, m.z), r: m.light ? 1.1 : m.r, big: false }); if (m.kind === 'fist') this.jolt(5); this.w.quake(v3(m.x, m.y, m.z), m.r + 2, 9); } } this.marks = this.marks.filter(m => m.t < m.T);
    // nobody stands inside his legs
    for (const s of SIDES) { const f = this.body.foot[s].p, d = Math.hypot(me.p.x - f.x, me.p.z - f.z); if (d < 1.35 && me.p.y < f.y + 3 && this.state !== 'gone') { const k = (1.35 - d) / (d || 1) * .5; me.shove((me.p.x - f.x) * k, (me.p.z - f.z) * k); } }
  }
  ring(p: V3, v = 15, max = 38, dmg = 25) { this.rings.push({ x: p.x, z: p.z, y: surface(p.x, p.z), R: 1.2, v, max, dmg, hit: false }); }
  /** a beam from a to where it meets the ground or a wall */
  ray(a: V3, d: V3, r: number, hot: boolean, max = 90) { const h = this.w.ray(a, d, max, G_WORLD), b = add(a, d, h ? h.t : max); this.beams.push({ a, b, r, hot }); if (hot && h && ((this.w.time * 60 | 0) % 3) === 0) this.w.emit({ t: 'scorch', p: b }); return b; }
  face(k = 1) { const a = Math.atan2(-(this.me.p.x - this.p.x), -(this.me.p.z - this.p.z)), d = wrap(a - this.yaw); this.yaw = wrap(this.yaw + clamp(d, -1.25 * k * DT * this.speedUp, 1.25 * k * DT * this.speedUp)); return d; }
  begin(a: Attack) { this.clear(); this.atk = a; this.at = 0; this.mem = {}; this.last = a.id; this.cools[a.id] = a.cool; this.w.emit({ t: 'bossatk', id: a.id }); }
  list() { return this.kit.attacks().filter(a => a.rank <= this.rank && a.phase <= this.phase); }

  /** the next chain. Like a pack of cards: none comes twice before all have been there, and it never begins with the move he ended on. A fight begins with a short one, so that the first opening comes soon */
  protected draw() { const A = this.list().map(a => a.id), fit = (c: string[]) => c.every(n => A.includes(n)); if (!this.bag.length) { this.bag = this.kit.chains().filter(c => c.p <= this.phase && c.p >= this.phase - 1 && fit(c.a) && (!c.solo || this.phase === c.p)).map(c => [...c.a]); for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } }
    const i = this.bag.findIndex(c => c[0] !== this.last && !(this.kit.long.has(c[0]) && (!this.lead || c[0] === this.lead))), c = this.bag.splice(Math.max(0, i), 1)[0]; this.lead = c[0]; return c; } protected lead = '';

  // ---- movement
  /** a foot came down */
  landed(_s: Side, f: Foot, sp: number) { if (!this.active) return; this.w.emit({ t: 'thud', p: { ...f.p }, v: .42 + sp * .05 + f.lift * .1 }); const me = this.me; if (!me.dead && this.state === 'fight' && Math.hypot(me.p.x - f.p.x, me.p.z - f.p.z) < 1.7 && me.p.y < f.p.y + 1) this.hurt(35, f.p, 'foot'); }
  /** a pillar straight ahead, not further than this */
  pillar(far: number) { let best: { t: number; p: V3 } | null = null; const f = this.fwd; for (const x of [-1.5, 0, 1.5]) { const o = this.local(v3(x, 1.5, 0)), h = this.w.ray(o, f, far, G_WORLD); if (h && Math.abs(h.n.y) < .5 && (!best || h.t < best.t)) best = { t: h.t, p: add(o, f, h.t) }; } return best; }
  /** in full run against a pillar: that hurts him more than anybody else could */
  crash() { const h = this.pillar(3.4); if (!h) return false; const p = v3(h.p.x, h.p.y + 1.6, h.p.z); this.w.emit({ t: 'boom', p, r: 3, big: true }); this.w.quake(p, 9, 6); this.hp -= Math.min(this.hp - 1, this.max * .025); this.hurtT = .12; this.stun('wall'); this.jolt(5); this.phases(); return true; }
  servo(s: number) { if (this.active) this.w.emit({ t: 'bosscue', id: 'servo', s, p: { ...this.parts.torso.p } }); }
  jolt(v: number, lean = .25) { this.body.jolt(v, lean); }
  /** walks straight or sideways, in his own directions */
  go(ahead: number, right = 0) { const f = this.fwd; this.walk = v3(f.x * ahead - f.z * right, 0, f.z * ahead + f.x * right); }
  /** a broad stance: how far apart, and how far one foot is in front of the other */
  brace(wide: number, step = .6, front: Side = 'L') { const k = front === 'L' ? 1 : -1, P = this.body.pins; P.R = { x: wide, z: step * k }; P.L = { x: -wide, z: -step * k }; }
  /** nothing to do for a moment: he comes closer, circles you or gives himself room for a blow */
  prowl() { const D = this.dist, B = this.body; B.pins = {}; B.stand(); this.gaze = 1; this.loose = true; if (D > 15) this.come = true; else if (D < 9.4 || this.atk) this.come = false; if (this.come) this.go((D > 26 ? 7 : 4.2) * this.speedUp); else this.go(D < 6 ? -2.6 : 0, this.circle * 2.7); return Math.abs(this.face()); }
  step() {
    this.t += DT; this.beams = []; this.hurtT -= DT; const me = this.me, B = this.body; for (const n of PARTS) this.parts[n].hit = Math.max(0, this.parts[n].hit - DT * 5);
    if (this.state === 'sleep') { if (Math.hypot(me.p.x - ARENA.x, me.p.z - ARENA.z) < ARENA.r - 4 && !me.dead) this.wake(); }
    if (this.state === 'gone') return;
    if (this.active && this.state !== 'dead') { this.away = Math.hypot(me.p.x - ARENA.x, me.p.z - ARENA.z) > ARENA.r + 30 || me.dead > 0 ? this.away + DT : 0; if (this.away > (me.dead > 0 ? 1.7 : 5)) { this.w.emit({ t: 'bossreset' }); this.reset(); return; } }
    this.poise = Math.min(1, this.poise + .012 * DT); for (const q of this.suns) q.hit = Math.max(0, q.hit - DT * 5); this.want.open = 0; this.walk = v3(); this.sharp = false; this.gaze = 1; B.stand(); B.rate = 5 * Math.sqrt(this.speedUp); B.tremble = 0; B.hurt += (this.phase * .5 - B.hurt) * Math.min(1, DT); B.lame.R = this.knee.R <= 0; B.lame.L = this.knee.L <= 0; this.loose = false; const near = (x: number, t = this.t) => Math.abs(t - x) < DT / 2 + 1e-6;
    if (this.state === 'sleep' || this.state === 'wake' && this.t < 0) { if (this.state === 'sleep' && this.dist > 95 && Math.abs(wrap(this.meet() - this.yaw)) > .3) { this.yaw = this.meet(); this.asleep(); } B.play(WAKE, 0); B.more('h', Math.sin(this.w.time * .8) * .05); B.more('lean', Math.sin(this.w.time * .8 + .5) * .012); this.gaze = 0; }
    else if (this.state === 'wake') {
      const t = this.t; if (!this.awake) { this.awake = true; this.w.emit({ t: 'bosswake' }); } B.play(WAKE, t); if (t > 1.9) this.face(1.3); this.gaze = span(t, 1.6, 2.0) * (1 - span(t, 2.3, 2.5)) + span(t, 4.1, 4.5); this.want.open = span(t, 2.6, 2.8) * (1 - span(t, 3.8, 4.1)); if (t > .4 && t < .8) { B.rate = 13; B.tremble = .8; } if (t > 1 && t < 1.7) B.rate = 9; if (t > 2.5 && t < 3) B.rate = 12; if (t > 2.72 && t < 3.9) { B.tremble = 1 - (t - 2.7) * .6; B.more('hy', Math.sin(t * 8.5) * .3 * (1 - span(t, 3.4, 3.9))); }
      if (near(.5)) { B.jolt(1.6); this.servo(1); } if (near(1.0) || near(1.45)) this.servo(.7); if (t > 1.7) { B.pins = t < 4.2 ? { R: { x: 2.2, z: .6, T: .55, lift: 1.1 }, L: { x: -2.2, z: -.5 } } : {}; } if (t > 1.9) B.plant = {};
      if (near(2.7)) { this.w.emit({ t: 'roar', big: true, p: { ...this.parts.head.p } }); this.w.quake(this.p, 30, 4); } if (t > 4.5) { this.state = 'fight'; this.t = 0; this.wait = this.hush ? 1.2 : .5; }
    } else if (this.state === 'fight') {
      this.free = null; if (this.rose) { this.rose = false; this.begin(this.kit.roar()); } this.wait -= DT * this.speedUp; for (const k in this.cools) this.cools[k] -= DT;
      if (this.atk) { this.at += DT * this.speedUp; this.atk.run(this, this.at, this.at <= DT * this.speedUp + 1e-6); if (this.atk && this.at > this.atk.dur) { this.clear(); this.endFinal(); this.circle = Math.random() < .5 ? -1 : 1; this.wish = 0; this.wait = .5 - this.phase * .12; if (!this.chain.length && this.last !== 'roar' && this.last !== 'doom' && !this.next) { this.vent(); } else if (this.next) this.wait = 2.4; } }
      else {
        const D = this.dist, d = this.prowl();
        // before the final blow there is a moment of silence: whoever has just emptied his guns into the core needs it
        if (this.next) { if (this.wait <= 0) { const n = this.next; this.next = null; this.begin(n); } }
        else if (this.wait <= 0 && !me.dead) {
          if (!this.chain.length) this.chain = this.draw(); const A = this.list(), fits = (a: Attack) => D >= a.min && D <= a.max; let a = A.find(a => a.id === this.chain[0]); this.wish += DT;
          // the next move needs another distance: he walks there, and after a moment takes one that fits
          if (a && !fits(a)) { if (this.wish < 1.8) { this.go(D > a.max ? 7.5 * this.speedUp : -5.5); this.come = false; } else a = ['slam', 'stomp', 'storm'].map(n => A.find(a => a.id === n)!).find(a => fits(a) && a.id !== this.last) ?? A.find(a => fits(a)); }
          if (a && fits(a) && d < .7) { this.chain.shift(); this.wish = 0; this.begin(a); }
        }
      }
    } else if (this.state === 'hot') {
      // the weight goes out of him: one fist on the ground, the chest heaves with open doors, steam from both shoulders. Then the head comes up, and he pulls himself together
      const t = this.t, T = this.free!.T, k = span(t, .3, .9) * (1 - span(t, T - .9, T - .3)), a = t * 4.1; this.free!.t = t; if (t < .9) this.face(2); B.play(HOT(T), t); this.want.open = span(t, .25, .5) * (1 - span(t, T - .55, T - .25)); this.gaze = .25 * (1 - span(t, .2, .6)) + span(t, T - 1.1, T - .6); B.rate = t < .7 || t > T - .8 ? 9 : 5;
      if (t < T - .9) { B.pins = { R: { x: 2.3, z: 1.5, T: .4, lift: .5 }, L: { x: -2.3, z: -.9, T: .4, lift: .5 } }; if (t > .5) B.plant.R ??= this.fist(2.9, -3.6); } else { B.pins = {}; B.plant = {}; }
      B.more('h', Math.sin(a) * .20 * k); B.more('lean', Math.sin(a + .6) * .05 * k); B.more('hx', Math.sin(a + 1) * .07 * k); B.tremble = .35 * k; if (near(.55)) { B.jolt(2.2); this.w.emit({ t: 'thud', p: { ...this.parts.fistR.p }, v: 1 }); } if (near(T - 1)) this.servo(1);
      if (t > T) { this.state = 'fight'; this.t = 0; this.wait = .25; }
    } else if (this.state === 'stagger') {
      // thrown back by the pillar he turns to the player, so that it does not stand before his core
      if (this.mem.back && this.t < .95) { const b = this.mem.back as V3, v = 8 * (1 - this.t / .95); this.walk = v3(-b.x * v, 0, -b.z * v); this.sharp = true; this.face(4.5 / this.speedUp); } else if (this.t < .5) this.face(1.5);
      if (this.free) this.free.t += DT; if (this.mem.quick && this.t > 1.7 && this.t < 3.4) this.t = 3.45;
      // one leg gives way, he catches himself on his fist, tries to get up and slips back once
      const t = this.t, s = this.mem.s as Side, o: Side = s === 'R' ? 'L' : 'R', k = s === 'R' ? 1 : -1; B.play(FALL, t, s === 'L'); this.want.open = span(t, 0, .7) * (1 - span(t, 5.4, 6.4)); this.gaze = .35 * span(t, 1, 2); B.rate = t < .75 ? 9 : t > 2.5 && t < 3.5 ? 8 : 5;
      if (t < 5.7) { B.pins = { [s]: { x: k * 1.9, z: 2.9, T: .5, lift: .3, kneel: true }, [o]: { x: -k * 1.75, z: -1.3, T: .45, lift: .5 } }; if (t > .44) B.plant[s] ??= this.fist(k * 3.3, -3.2); } else { B.pins = {}; B.plant = {}; }
      B.tremble = Math.max(span(t, 2.5, 2.8) * (1 - span(t, 3.3, 3.4)), span(t, 5.0, 5.4) * (1 - span(t, 5.8, 6.0))) * .9; if (near(.60)) { this.w.emit({ t: 'thud', p: { ...this.parts['knee' + s].p }, v: 1.7 }); B.jolt(3.2); } if (near(3.32)) { this.w.emit({ t: 'thud', p: { ...this.parts['knee' + s].p }, v: 1.0 }); B.jolt(2); } if (near(2.6) || near(5.1)) this.servo(1);
      { const h = span(t, 1, 1.6) * (1 - span(t, 5, 5.4)), a = t * 2.5, q = span(t, 4.1, 4.2) * (1 - span(t, 4.7, 4.9)); B.more('h', Math.sin(a) * .17 * h); B.more('lean', Math.sin(a + .5) * .035 * h); B.more('hy', Math.sin((t - 4.1) * 21) * .34 * q); B.more('hx', .2 * q); }
      if (t > 6.4) { this.state = 'fight'; this.t = 0; this.wait = .2; }
    } else if (this.state === 'dead') {
      // he could still strike, but he kneels, puts his fist on the ground and bows to Nuvok. Then his light goes out and the joints let go.
      const t = this.t; B.play(DEATH, t); this.want.open = 1 - span(t, 9.4, 10.6); this.gaze = span(t, 1.7, 2.3) * (1 - span(t, 3.0, 3.6)); B.rate = t < 1.3 ? 9 : t < 9.4 ? 4 : 6.5; if (t < 2.2) this.face(.7); B.tremble = t < 1.6 ? .9 : t < 3.3 ? .5 * span(t, 2.2, 2.8) : .15 * (1 - span(t, 9.3, 9.5)); if (t > 9.5) B.hurt = Math.max(0, B.hurt - DT * 2);
      if (t > .5) B.pins = { R: { x: 1.9, z: 2.9, T: .48, lift: .3, kneel: true }, L: { x: -1.75, z: -1.25, T: .4, lift: .4 } }; if (t > 3.62) B.plant.R ??= this.fist(1.5, -4.1);
      if (t < 1.6 && Math.random() < .22) { const n = PARTS[Math.random() * PARTS.length | 0], p = this.parts[n].p; this.w.emit({ t: 'boom', p: { ...p }, r: 1.3, big: false }); B.flinch(p, nrm(sub(this.parts.torso.p, p)), .3, n, this.parts.torso.p); }
      if (near(1)) { this.w.emit({ t: 'thud', p: { ...this.parts.kneeR.p }, v: 1.8 }); B.jolt(3); } if (near(3.9)) this.w.emit({ t: 'thud', p: { ...this.parts.fistR.p }, v: 1 }); if (near(2.05)) this.servo(1);
      { const h = span(t, 4.4, 5) * (1 - span(t, 9, 9.4)), a = t * 1.9; B.more('h', Math.sin(a) * .15 * h); B.more('lean', Math.sin(a + .6) * .03 * h); if (near(6.3) || near(7.9)) { B.jolt(1.1); this.servo(.5); } }
      if (near(10.4)) { this.w.emit({ t: 'thud', p: { ...this.p }, v: 3 }); this.w.quake(this.p, 18, 5); B.jolt(3); } if (near(11.5)) this.servo(.4);
      if (t > 20) { this.state = 'gone'; for (const n in this.bodies) this.bodies[n].c.setEnabled(false); this.w.emit({ t: 'bossgone' }); return; }
    }
    // the head: from the chest to the player's face
    { const h = this.parts.head.p, dx = me.p.x - h.x, dz = me.p.z - h.z; B.idle(!this.loose, { yaw: wrap(Math.atan2(-dx, -dz) - B.chest), pitch: Math.atan2(me.p.y + 1.4 - h.y, Math.max(4, Math.hypot(dx, dz))) * .8 }, this.gaze); }
    // many tons do not start or stop at once
    { const V = this.speed, k = this.sharp || this.state === 'sleep' ? 1 : 1 - Math.exp(-5.5 * DT); V.x += (this.walk.x - V.x) * k; V.z += (this.walk.z - V.z) * k; this.walk = v3(V.x, 0, V.z); }
    const lim = ARENA.r - 5, nx = this.p.x + this.walk.x * DT, nz = this.p.z + this.walk.z * DT, e = Math.hypot(nx - ARENA.x, nz - ARENA.z); if (e < lim) { this.p.x = nx; this.p.z = nz; } else { this.p.x = ARENA.x + (nx - ARENA.x) / e * lim; this.p.z = ARENA.z + (nz - ARENA.z) / e * lim; }
    if (this.skid) for (const s of SIDES) { const f = B.foot[s]; if (f.t >= 1) { f.p.x += this.walk.x * DT; f.p.z += this.walk.z * DT; f.p.y = surface(f.p.x, f.p.z) + .72; } }
    this.pose.open += (this.want.open - this.pose.open) * (1 - Math.exp(-9 * DT)); B.step(); this.solve(); if (this.active) { this.hazards(); this.swarm.step(); } /* without his hands in the floor the works sink again */ { const w = this.works; if (w?.jam && (w.up -= DT * .9) <= 0) this.works = null; }
    for (const n in this.bodies) { const q = this.parts[n as PartName], b = this.bodies[n].b; b.setNextKinematicTranslation(q.p); b.setNextKinematicRotation(q.q); }
  }
  protected solve() {
    const S = this.parts, B = this.body; B.solve(S); const T = S.torso, k = this.pose.open;
    // the three doors of the chest swing on springs of their own and rattle with every blow
    for (let i = 0; i < 3; i++) { const a = i * 2 * Math.PI / 3; this.flapV[i] += ((B.rattle * Math.sin(this.w.time * (47 + i * 9)) * .08 - this.flap[i]) * 900 - this.flapV[i] * 12) * DT; this.flap[i] += this.flapV[i] * DT; const o = .95 * k + Math.max(0, this.flap[i]); S[`petal${i}`].p = add(T.p, rot(T.q, v3(Math.cos(a) * o, 2.05 + Math.sin(a) * o, -1.36 - .12 * k))); S[`petal${i}`].q = T.q; }
  }
  /** places worth aiming at, for the aim help */
  targets(): V3[] { const o: V3[] = []; if (this.pose.open > .5) o.push(this.parts.core.p); for (const s of SIDES) if (this.knee[s] > 0) o.push(this.parts['knee' + s].p); o.push(this.parts.head.p); return o; }
  eye() { return add(this.parts.head.p, rot(this.parts.head.q, v3(0, .42, -1.3))); }
}

// ---------------------------------------------------------------- attacks
export const once = (b: Colossus, k: string, t: number, at: number) => { if (t >= at && !b.mem[k]) { b.mem[k] = 1; return true; } return false; };
export const say = (b: Colossus, id: string, s = 1) => b.w.emit({ t: 'bosscue', id, s, p: { ...b.parts[id === 'salvo' ? 'pod' : ['nova', 'bloom', 'magnet'].includes(id) ? 'core' : id === 'throw' ? 'fistR' : 'head'].p } });
/** how strongly he answers right now: normal, or as fast as a blow between a and z */ export const swift = (b: Colossus, t: number, a: number, z: number, r = 12) => { if (t > a && t < z) b.body.rate = r * Math.sqrt(b.speedUp); };
const ROAR: Attack = { id: 'roar', rank: 1, phase: 0, min: 0, max: 0, cool: 0, dur: 3.1, run(b, t) {
  const B = b.body, o = span(t, .66, .76) * (1 - span(t, 2.1, 2.5)); B.play(ROAR_K, t); swift(b, t, .05, .95); b.want.open = span(t, .5, .72) * (1 - span(t, 2.4, 2.9)); b.gaze = span(t, 2.4, 2.9); if (t < 2.7) b.brace(2.35, .7); B.tremble = o; B.more('hy', Math.sin(t * 8.5) * .32 * o); B.more('roll', Math.sin(t * 4.3) * .04 * o);
  if (once(b, 'r', t, .7)) { b.w.emit({ t: 'roar', big: true, p: { ...b.parts.head.p } }); b.ring(b.p, 17, 40, 20); b.w.quake(b.p, 24, 3); } if (once(b, 'd', t, 2.62)) b.jolt(2);
} };
/** FINAL BLOW, The Eight Before Me: the ghosts of Colossus One to Eight rise around the arena and load the same shot with him.
 *  Ways out: stand in the light of Number Four, or shoot out the three golden ghosts so that the circle breaks. Whoever dares can also throw the blast back with a shield raised at the very last moment. */
const DOOM: Attack = { id: 'doom', rank: 1, phase: 2, min: 0, max: 60, cool: 60, dur: 19, run(b, t, first) {
  const T0 = 3.2, T1 = T0 + 9.5, F = b.final, B = b.body; b.at = Math.max(b.at, 0);
  if (first) {
    b.swarm.scatter(); (b as any).endFinal(); say(b, 'doom'); const a0 = Math.atan2(b.me.p.z - ARENA.z, b.me.p.x - ARENA.x), four = 3, gold = [(four + 2) % 8, (four + 4) % 8, (four + 6) % 8]; for (let i = 0; i < 8; i++) { const a = a0 + Math.PI * .75 + (i - four) * Math.PI / 4, x = ARENA.x + Math.cos(a) * 31, z = ARENA.z + Math.sin(a) * 31; b.ghosts.push({ x, z, yaw: Math.atan2(x - ARENA.x, z - ARENA.z), n: i + 1, gold: gold.includes(i), on: 0 }); if (gold.includes(i)) b.suns.push({ p: v3(x - Math.cos(a) * 1.4, surface(x, z) + 8.6, z - Math.sin(a) * 1.4), hp: 150, hit: 0, ghost: i }); }
    b.final = { t: 0, T: T1, x: b.ghosts[four].x, z: b.ghosts[four].z, fire: 0, gap: 0 }; b.w.emit({ t: 'final', step: 'start', way: '' }); b.me.safe = Math.max(b.me.safe, T0 + .4); return;
  } if (!F) return; F.t = t;
  // he walks to the middle, lifts both arms, and a sun of all nine shots grows above them and presses him into the ground
  const dx = ARENA.x - b.p.x, dz = ARENA.z - b.p.z, l = Math.hypot(dx, dz); if (l > .6 && t < 2.6) { const v = Math.min(9, l * 4); b.walk = v3(dx / l * v, 0, dz / l * v); } else if (t < T1) b.face(.4); const k = span(t, 3, T1 - 1); B.play(b.mem.keys ??= DOOM_K(T1), t); if (t > 2.2 && t < T1 + 1.4) b.brace(2.3 + .5 * k, .8); b.gaze = .15; B.tremble = t < T1 ? .15 * span(t, 2.4, 3) + .85 * k : 0; swift(b, t, T1 - .3, T1 + .5, 22); if (k > 0 && t < T1 && Math.random() < DT * (1 + 5 * k)) { B.jolt(.8 + k); if (Math.random() < .4) b.servo(1); }
  b.ghosts.forEach((g, i) => { g.on = clamp(t - .6 - i * .28, 0, 1); if (once(b, 'g' + i, t, .6 + i * .28)) b.w.emit({ t: 'bosscue', id: 'bell', s: i, p: v3(g.x, surface(g.x, g.z) + 9, g.z) }); });
  const left = b.suns.filter(s => s.hp > 0).length; if (!left && !F.gap) { F.gap = t; b.mem.why = 'break'; } if (t < T1 && !F.gap) return;
  if (F.gap && !F.fire) { F.fire = t; b.w.emit({ t: 'final', step: 'safe', way: 'break' }); b.w.emit({ t: 'bosscue', id: 'doomfail', s: 1, p: { ...b.p } }); }
  if (!F.fire) {
    F.fire = t; b.w.emit({ t: 'final', step: 'fire', way: '' }); say(b, 'doomfire'); const me = b.me, c = v3(b.p.x, b.gy + 14, b.p.z); let way = '';
    if (Math.hypot(me.p.x - F.x, me.p.z - F.z) < 3.6) way = 'four'; else { me.safe = 0; const r = b.strike(1000, c, 'doom'); way = r === 'parry' ? 'parry' : r === 'hurt' ? '' : me.dashT > 0 || me.state === 'roll' ? '' : 'shield'; if (!way && r !== 'hurt') { me.dashT = 0; me.state = 'ground'; b.strike(1000, c, 'doom'); } }
    b.mem.why = way; b.w.quake(c, 60, 14); b.w.emit({ t: 'final', step: way ? 'safe' : 'fail', way });
  }
  if (once(b, 'thrown', t, F.fire + .05) && b.mem.why !== 'break') { b.jolt(4); b.w.emit({ t: 'thud', p: { ...b.p }, v: 2 }); }
  // whoever survives finds him with empty hands
  if (t > F.fire + 1.1) { const won = b.mem.why, me = b.me; (b as any).endFinal(); if (won && !me.dead) { if (won === 'parry') b.wound(b.max * .10, b.parts.torso.p); if (b.state === 'fight') { b.w.emit({ t: 'bossfall' }); (b as any).stagger('R'); } } else b.at = b.atk ? b.atk.dur : 0; }
} };
export const ATTACKS: Attack[] = [
  // HUNDRED MINDS: every plate opens and 96 missiles leave in six waves. Each one thinks for itself, each one hurts only a little.
  { id: 'storm', rank: 1, phase: 0, min: 0, max: 60, cool: 21, dur: 9.8, run(b, t, first) {
    const B = b.body; if (first) { say(b, 'charge', 1); b.mem.i = 0; b.mem.sp = b.speedUp; b.mem.f = 0; } b.face(.35); B.play(STORM, t); swift(b, t, .5, 1.1, 13); b.gaze = .9; if (t < 7.6) b.brace(2.7, .5); b.want.open = span(t, 7.8, 8.3) * (1 - span(t, 9.3, 9.8));
    if (t > .72 && t < 7.05) { B.plant.R ??= (b as any).fist(3.4, -2.9); B.plant.L ??= (b as any).fist(-3.4, -2.9); } else B.plant = {}; if (once(b, 'q', t, .88)) { b.w.emit({ t: 'thud', p: { ...b.parts.fistR.p }, v: 1.5 }); B.jolt(2.6); } B.tremble = t > 1 && t < 6.9 ? .35 : 0;
    // he draws himself up before every wave, and every wave throws him back down, first from one shoulder, then from the other
    if (t > .95 && t < 6.7) { const u = (t - 1.15 + 1) % 1, up = span(u, .5, .9) * (1 - span(u, .94, 1)); B.more('h', .55 * up); B.more('lean', .12 * up); B.more('hx', -.12 * up); }
    const W = 6, P = 1.0, N = 16; while (b.mem.i < W * N && t > 1.15 + (b.mem.i / N | 0) * P + (b.mem.i % N) * .035) {
      const i = b.mem.i++, j = i % N, w = i / N | 0; if (!j) { say(b, 'salvo'); B.rattle = 1.6; } if (j % 8 === 0) B.kick({ h: -7.5, z: 6, lean: -.9, roll: j ? 1.5 : -1.5, hx: -2.2, twist: j ? .8 : -.8 }); const s = j % 2 ? 1 : -1, tq = b.parts.torso, o = add(tq.p, rot(tq.q, v3(s * (1.3 + (j >> 1) % 4 * .42), 2.2 + (j >> 3) * .9, .75))), d = rot(yq(B.chest), v3(s * (.55 + Math.random() * .5), 1.1 + Math.random() * .5, .35 + Math.random() * .4));
      const late = b.rank >= 2 && w % 2 === 1, mind: Mind = b.rank >= 4 && w === 5 ? 'cage' : j < 3 ? 'dive' : j < 8 ? 'flank' : late && j > 12 ? 'ghost' : j % 5 === 0 ? 'twist' : 'hunt'; b.swarm.missile(o, d, mind, mind === 'dive' ? 20 : mind === 'flank' ? 15 : 17, mind === 'cage' ? 2 + j * .16 : mind === 'ghost' ? 1.6 + Math.random() * 2 : 0, mind === 'cage' ? j * 6.283 / N : 0);
    }
  } },
  // SCRAP HEART: the magnet in his chest pulls wrecks into a ring above him, then they come one after the other, faster and faster
  { id: 'scrap', rank: 1, phase: 0, min: 0, max: 60, cool: 19, dur: 8.6, run(b, t, first) {
    const N = 16; if (first) { say(b, 'magnet'); b.mem.sp = b.speedUp; } if (once(b, 'g', t, .5)) for (let i = 0; i < N; i++) { const a = i * 6.283 / N, r = 13 + Math.random() * 12, x = b.p.x + Math.cos(a) * r, z = b.p.z + Math.sin(a) * r; b.swarm.scrap(v3(x, surface(x, z) + .4, z), a, 2.6 + (i < 8 ? i * .34 : 2.72 + (i - 8) * .22)); }
    const k = span(t, .1, .8) * (1 - span(t, 7.4, 8)), B = b.body; b.want.open = k; B.play(SCRAP, t); b.gaze = .8; if (t < 7.8) b.brace(2.6, .5); B.tremble = span(t, .5, 1) * (1 - span(t, 2.3, 2.6)) + .25 * k; swift(b, t, 7.2, 7.8, 9);
    // every wreck gets its own throw: one arm draws back while the other one points
    if (t > 2.3 && t < 7.2) for (let i = 0; i < N; i++) { const T = .5 + (2.6 + (i < 8 ? i * .34 : 2.72 + (i - 8) * .22)) * b.mem.sp, u = t - T; if (u < -.32 || u > .30) continue; const s: Side = i % 2 ? 'L' : 'R', q = s === 'R' ? 1 : -1, all = 1 - span(t, 6.95, 7.2), back = span(u, -.32, -.16) * (1 - span(u, -.16, 0)) * all, out = span(u, -.16, .02) * (1 - span(u, .06, .30)) * all; B.shove(s, q * (1.2 * back - 2.8 * out), .6 * back - 3.6 * out, 2.6 * back - 5.2 * out); B.more('twist', q * (-.22 * back + .30 * out)); B.more('lean', -.2 * out); B.rate = Math.max(B.rate, 10); }
    // the pull: stronger the closer you are, and always weaker than your legs
    if (t > .6 && t < 2.6 && !b.me.dead) { const x = b.p.x - b.me.p.x, z = b.p.z - b.me.p.z, l = Math.hypot(x, z) || 1; if (l > 5) b.me.shove(x / l * 4.2 * DT, z / l * 4.2 * DT); }
  } },
  // NINE BLADES: burning saw wheels roll through the arena and bounce off everything
  { id: 'saws', rank: 1, phase: 1, min: 6, max: 60, cool: 17, dur: 4.6, run(b, t, first) {
    const B = b.body; if (first) say(b, 'servo'); if (t > .8 + (2 + (b.rank > 1 ? 1 : 0) + (b.phase > 1 ? 1 : 0)) * .55 + .45) { b.prowl(); return; } b.face(1.2); B.play(SAWS, t); b.brace(2.3, .9); b.gaze = .8; const n = 3 + (b.rank > 1 ? 1 : 0) + (b.phase > 1 ? 1 : 0); for (let i = 0; i < n; i++) { const T = .8 + i * .55, s = i % 2 ? -1 : 1, q: Side = s > 0 ? 'R' : 'L', u = t - T;
      // like a discus: the arm far behind, the hips first, then the whip, and the swing runs out across the body
      if (u > -.55 && u < .4) { const back = span(u, -.55, -.24) * (1 - span(u, -.24, -.06)), out = span(u, -.24, .05) * (1 - span(u, .1, .42)); if (back > 0) B.reach(q, s * 7.4, 8.0, 3.4, back); if (out > 0) B.reach(q, s * -2.2, 7.0, -5.4, out); B.more('twist', s * (-.62 * back + .60 * out)); B.more('x', s * (.7 * back - .7 * out)); B.more('lean', .16 * back - .32 * out); B.more('h', .3 * back - .7 * out); B.more('roll', s * (.10 * back - .10 * out)); if (u > -.26 && u < .2) B.rate = Math.max(B.rate, 17); else B.rate = Math.max(B.rate, 9); }
      if (once(b, 's' + i, t, T)) { const d = b.me.p, x = b.p.x + b.fwd.x * 4 + b.fwd.z * s * -1.5, z = b.p.z + b.fwd.z * 4 + b.fwd.x * s * 1.5, a = Math.atan2(d.z - z, d.x - x) + (i - (n - 1) / 2) * .34; b.swarm.saw(x, z, Math.cos(a), Math.sin(a), 13.5 + b.phase); say(b, 'throw'); } }
  } },
  // PLASMA BLOOM: the core opens like a flower and pours out turning arms of slow plasma. Dangerous, but he has never been more open.
  { id: 'bloom', rank: 1, phase: 1, min: 0, max: 60, cool: 20, dur: 7.4, run(b, t, first) {
    const B = b.body; if (first) { say(b, 'charge', 1.2); b.mem.n = 0; b.mem.d = Math.random() < .5 ? 1 : -1; } const k = span(t, .2, 1) * (1 - span(t, 6.6, 7.2)), o = span(t, 1.1, 1.3) * (1 - span(t, 6.2, 6.5)), arms = b.rank > 2 ? 7 : 6; b.want.open = k; B.play(BLOOM, t); swift(b, t, 1, 1.5); swift(b, t, 6.4, 6.9, 9); b.gaze = .1; if (t < 6.9) b.brace(2.5, .5);
    // he sways with the turning arms, as if the core pulled him along
    { const a = t * 2.1 * b.mem.d; B.tremble = .55 * o; B.more('roll', Math.sin(a) * .13 * o); B.more('twist', Math.cos(a) * .20 * o); B.more('x', Math.sin(a) * .5 * o); B.more('h', Math.sin(t * 5.2) * .16 * o); B.shove('R', 0, Math.sin(a) * 1.7 * o, Math.cos(a) * .9 * o); B.shove('L', 0, -Math.sin(a) * 1.7 * o, -Math.cos(a) * .9 * o); }
    while (t > 1.2 && t < 6.3 && b.mem.n < (t - 1.2) / .14) { const i = b.mem.n++, turn = b.mem.d * (i * .108 + .5 * Math.sin(i * .075)); if (i % 6 === 0) say(b, 'bloom'); for (let a = 0; a < arms; a++) { const q = turn + a * 6.283 / arms, d = v3(Math.cos(q), 0, Math.sin(q)); b.swarm.orb(v3(b.p.x + d.x * 2.2, b.gy + 3.4, b.p.z + d.z * 2.2), v3(d.x * 8.4, 0, d.z * 8.4), 5.4); } }
  } },
  // LASER LOOM: a net of thin lines moves through the arena. Low ones: jump. High ones: slide or lie down.
  { id: 'loom', rank: 1, phase: 1, min: 0, max: 60, cool: 22, dur: 9.6, run(b, t, first) {
    const N = b.rank > 1 ? 9 : 7, V = b.rank > 1 ? 12.4 : 10.4, GAP = b.rank > 1 ? 11 : 10.4, S = ARENA.r + 4; if (first) { say(b, 'charge', 1.2); b.mem.a = Math.random() * 6.283; b.mem.u = Math.max(-S, (b.me.p.x - ARENA.x) * Math.cos(b.mem.a) + (b.me.p.z - ARENA.z) * Math.sin(b.mem.a) - 15); b.mem.k = Array.from({ length: N }, (_, i) => i % 3 === 2 ? Math.random() < .5 : i % 2 === 0); }
    const B = b.body, k = span(t, .9, 1.4) * (1 - span(t, 7.6, 8)); B.play(LOOM, t); swift(b, t, .95, 1.5, 11); swift(b, t, 7.8, 8.4, 9); b.want.open = span(t, 8, 8.3) * (1 - span(t, 8.7, 9)); b.gaze = .7; if (t < 8.8) b.brace(2.5, .5);
    // both hands weave: one goes up while the other one comes down, and the shoulders go with them
    { const a = t * 2.7; B.shove('R', Math.cos(a * .5) * 1.5 * k, Math.sin(a) * 2.0 * k, -Math.abs(Math.cos(a)) * .7 * k); B.shove('L', Math.cos(a * .5) * 1.5 * k, -Math.sin(a) * 2.0 * k, -Math.abs(Math.sin(a)) * .7 * k); B.more('roll', Math.sin(a) * .07 * k); B.more('twist', Math.cos(a * .5) * .16 * k); B.more('x', Math.cos(a * .5) * .35 * k); B.tremble = .2 * k; } if (t < .5) return; if (once(b, 'f', t, 1.3)) { say(b, 'beam', 6); B.jolt(2); }
    const c = Math.cos(b.mem.a), s = Math.sin(b.mem.a); for (let i = 0; i < N; i++) { const u = b.mem.u - i * GAP + Math.max(0, t - 1.3) * V; if (u < b.mem.u - .01 && t > 1.3 || t < 1.3 && i > 1 || u < -S || u > S) continue; const y = ARENA.y + (b.mem.k[i] ? .42 : 1.45), h = Math.sqrt(Math.max(0, S * S - u * u)), x = ARENA.x + c * u, z = ARENA.z + s * u; b.beams.push({ a: v3(x - s * h, y, z + c * h), b: v3(x + s * h, y, z - c * h), r: t > 1.3 ? .10 : .02, hot: t > 1.3, id: i, dmg: 14 }); }
  } },
  // stomp: a wave runs over the ground, jump over it
  { id: 'stomp', rank: 1, phase: 0, min: 0, max: 24, cool: 6, dur: 3.3, run(b, t, first) {
    const B = b.body; if (first) { b.mem.k = Math.random() < .5 ? 'R' : 'L'; b.mem.p = { ...B.foot[b.mem.k as Side].p }; b.mem.n = 0; say(b, 'servo'); }
    const side = b.mem.k as Side, f = B.foot[side], waves = b.rank >= 3 || b.phase > 1 ? 2 : 1, cyc = t > 1.27 && waves > 1 ? t - .95 : t, up = span(cyc, t > 1.27 ? .38 : .16, .84) * (1 - Math.pow(clamp((cyc - .95) / .12, 0, 1), 1.7)); B.play(waves > 1 ? STOMP2 : STOMP, t, side === 'L'); swift(b, t, .88, 1.35, 17); if (waves > 1) swift(b, t, 1.35, 2.3, 13); b.gaze = .55; B.frozen = t < (waves > 1 ? 2.2 : 1.3); if (B.frozen) { f.t = 1; f.p = add(v3(b.mem.p.x, b.mem.p.y + up * 3.3, b.mem.p.z), b.fwd, up * 1.5); f.pitch = up * .34; }
    if (cyc > 1.07 && b.mem.n < (t < 1.45 ? 1 : waves)) { b.mem.n++; b.w.emit({ t: 'thud', p: { ...f.p }, v: 2.2 }); b.jolt(4.2); b.ring(b.mem.p, 15 + b.phase * 2, 40, 28); b.w.quake(f.p, 16, 7); if (Math.hypot(b.me.p.x - f.p.x, b.me.p.z - f.p.z) < 2.6 && b.me.p.y < f.p.y + 1.5) (b as any).hurt(35, f.p, 'foot'); }
  } },
  // both fists on one spot: get out of the red circle, then his arms are stuck and the core lies open
  { id: 'slam', rank: 1, phase: 0, min: 0, max: 13, cool: 7, dur: 4.4, run(b, t, first) {
    const B = b.body; if (first) say(b, 'servo'); if (t < .55) { b.face(1.6); b.mem.g = { ...b.me.p }; } B.play(SLAM, t); swift(b, t, 0, .9, 6.5); swift(b, t, 1.12, 1.6, 27); swift(b, t, 2.3, 2.9, 9); swift(b, t, 3.4, 4, 9); b.gaze = t < 1.1 ? .5 : .2;
    if (once(b, 'm', t, .55)) { const l = b.toLocal(b.mem.g), d = Math.max(4.2, Math.min(7.6, Math.hypot(l.x, l.z))), k = d / (Math.hypot(l.x, l.z) || 1), w = b.local(v3(l.x * k, 0, l.z * k)); b.mem.l = v3(l.x * k, 0, l.z * k); b.mem.w = w; b.mem.d = nrm(v3(w.x - b.p.x, 0, w.z - b.p.z)); b.mem.go = Math.max(0, d - 5.1); b.marks.push({ x: w.x, z: w.z, y: surface(w.x, w.z), r: 4.1, t: 0, T: .75 / b.speedUp, dmg: 35, kind: 'fist' }); }
    const l = (b.mem.l ?? v3(0, 0, -6)) as V3; b.want.open = span(t, 1.5, 1.9) * (1 - span(t, 3.5, 4.3));
    // he throws his whole weight behind it: one long step, both fists at once, and there they stick
    if (t < .8) b.brace(2.0, .4); else if (t < 3.7) { B.pins = { L: { x: -2.1, z: -1.5, T: .34, lift: 1.3 }, R: { x: 2.0, z: 1.7 } }; if (t > .92 && t < 1.27 && b.mem.go) { const v = b.mem.go / .35 * b.speedUp; b.sharp = true; b.walk = v3(b.mem.d.x * v, 0, b.mem.d.z * v); } } else B.pins = {};
    if (t > 1.2 && t < 3.52 && b.mem.w) { const w = b.mem.w as V3, r = b.fwd, at = (k: number) => v3(w.x - r.z * k, surface(w.x, w.z) + 1.95, w.z + r.x * k); B.plant.R ??= at(1.05); B.plant.L ??= at(-1.05); } else B.plant = {}; B.tremble = Math.max(span(t, 2.2, 2.45) * (1 - span(t, 2.6, 2.7)), span(t, 3.1, 3.4) * (1 - span(t, 3.5, 3.6))); if (once(b, 'p1', t, 2.35)) b.servo(1); if (once(b, 'p2', t, 3.5)) { b.servo(1); b.w.quake(b.mem.w ?? b.p, 5, 3); }
    if (once(b, 'w', t, 1.32) && b.phase > 0) b.ring(b.local(l), 15, 30, 25);
  } },
  // runs straight through the arena
  { id: 'rush', rank: 1, phase: 0, min: 10, max: 60, cool: 11, dur: 4.2, run(b, t, first) {
    const B = b.body; if (first) say(b, 'charge', .9); B.play(RUSH, t); b.gaze = t < 1.2 ? .8 : .3; if (t < .8) b.face(3); swift(b, t, 1.3, 3.8, 11); if (once(b, 'm', t, .8)) { const w = b.local(v3(0, 0, -16)); b.marks.push({ x: w.x, z: w.z, y: b.gy, r: 0, t: 0, T: 2.2 / b.speedUp, dmg: 0, kind: 'rush', w: 6, l: 34, yaw: b.yaw, gold: !!b.pillar(27) }); }
    // the right foot scrapes twice, then he runs; at the end both heels plough through the ground
    if (t < 1.4) { const back = t > .22 && t < .52 || t > .82 && t < 1.2; B.pins = { L: { x: -1.7, z: -1.1 }, R: { x: 1.7, z: back ? 2.9 : .9, T: back ? .26 : .22, lift: back ? .12 : .7 } }; } else if (t > 2.95 && t < 3.7) B.pins = { R: { x: 2.2, z: -1.7, T: .24, lift: .5 }, L: { x: -2.2, z: -.5, T: .24, lift: .5 } }; else B.pins = {};
    if (t > 1.45 && t < 3.35) { const s = 25 * span(t, 1.4, 1.62) * (1 - Math.pow(clamp((t - 2.72) / .63, 0, 1), .8)); b.go(s); b.sharp = true; b.skid = t > 2.95; B.tremble = b.skid ? .8 : 0; if (b.crash()) return; const l = b.toLocal(b.me.p); if (s > 5 && Math.abs(l.x) < 3 && Math.abs(l.z) < 3 && l.y < 9) (b as any).hurt(35, b.p, 'rush'); } else b.skid = false; if (once(b, 'e', t, 3.62)) b.jolt(2.6); if (t > 3) b.want.open = 1 - span(t, 3.8, 4.2);
  } },
  // rank 3: the core bursts, only a wall between you and him helps
  { id: 'nova', rank: 3, phase: 1, min: 0, max: 60, cool: 26, dur: 6.4, run(b, t, first) {
    const B = b.body; if (first) say(b, 'charge', 3.1); b.want.open = 1 - span(t, 5.9, 6.3); B.play(NOVA, t); swift(b, t, 3.1, 3.9, 15); swift(b, t, 4.5, 5, 9); b.gaze = .1; if (t < 5.6) b.brace(2.5, .6); B.tremble = t < 3.3 ? span(t, .6, 3.2) : .6 * (1 - span(t, 3.6, 4.4)); if (t < 3.3 && Math.random() < DT * 5 * t) B.jolt(.5 + t * .3); const c = b.parts.core.p; if (t < 3.3) { b.dome = { p: { ...c }, R: 0, warn: t / 3.3 }; return; }
    if (once(b, 'x', t, 3.3)) { say(b, 'nova'); B.rattle = 1.6; } const R = (t - 3.3) * 62; if (R < 80) { b.dome = { p: { ...c }, R, warn: 0 }; const d = sub(add(b.me.p, v3(0, b.me.h * .6, 0)), c), l = len(d); if (!b.mem.h && R > l) { b.mem.h = 1; if (!b.w.ray(c, nrm(d), l - .3, G_WORLD)) (b as any).hurt(60, c, 'nova'); } } else b.dome = null;
  } },
  ...MORE,
  DOOM,
];
Colossus.ATT = ATTACKS;
/** His chains. Every chain has one idea, and the second move always wants something else from the player than the first. */
const CHAINS: Chain[] = [
  { p: 0, a: ['stomp', 'slam'] }, { p: 0, a: ['storm', 'stomp'] }, { p: 0, a: ['rush', 'stomp'] }, { p: 0, a: ['scrap', 'slam'] }, { p: 0, a: ['slam', 'rush'] }, { p: 0, solo: true, a: ['storm'] }, { p: 0, a: ['carpet', 'slam'] }, { p: 0, a: ['yank'] }, { p: 0, a: ['yank', 'rush'] }, { p: 0, a: ['stomp', 'carpet'] },
  { p: 1, a: ['saws', 'rush'] }, { p: 1, a: ['bloom', 'slam'] }, { p: 1, a: ['loom', 'rush'] }, { p: 1, a: ['stomp', 'rush', 'slam'] }, { p: 1, a: ['saws', 'stomp', 'slam'] }, { p: 1, a: ['nova', 'rush'] }, { p: 1, a: ['rope', 'slam'] }, { p: 1, a: ['yank', 'stomp'] }, { p: 1, a: ['carpet', 'rush'] }, { p: 1, a: ['factory'] }, { p: 1, a: ['factory', 'slam'] },
  { p: 2, a: ['bloom', 'rush', 'stomp'] }, { p: 2, a: ['saws', 'loom'] }, { p: 2, a: ['storm', 'rush', 'slam'] }, { p: 2, a: ['slam', 'rush', 'slam'] }, { p: 2, a: ['scrap', 'saws'] }, { p: 2, a: ['stomp', 'nova'] }, { p: 2, a: ['rope', 'rush'] }, { p: 2, a: ['carpet', 'yank'] }, { p: 2, a: ['yank', 'saws'] }, { p: 2, a: ['factory', 'rush'] }, { p: 2, a: ['stomp', 'factory'] },
];
