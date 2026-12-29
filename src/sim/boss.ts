import RAPIER from '@dimforge/rapier3d-compat';
import { World, V3, v3, DT, G_WORLD, G_BOSS, rot, qmul, yq } from './world';
import { surface } from './terrain';
import { ARENA } from './level';
import { wrap } from './player';
import type { Player } from './player';

type Q = { x: number; y: number; z: number; w: number };
export interface Beam { a: V3; b: V3; r: number; hot: boolean }
export interface Ring { x: number; z: number; y: number; R: number; v: number; max: number; dmg: number; hit: boolean }
export interface Mark { x: number; z: number; y: number; r: number; t: number; T: number; dmg: number; kind: 'rocket' | 'fist' | 'rush'; w?: number; l?: number; yaw?: number; from?: V3 }
/** One attack. `run` is called every step with the time since it began; ranks and phases only decide which ones are in the list. */
export interface Attack { id: string; rank: number; phase: number; min: number; max: number; cool: number; dur: number; run(b: Colossus, t: number, first: boolean): void }

const add = (a: V3, b: V3, k = 1) => v3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k), sub = (a: V3, b: V3) => v3(a.x - b.x, a.y - b.y, a.z - b.z), dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z, len = (a: V3) => Math.hypot(a.x, a.y, a.z), nrm = (a: V3) => { const l = len(a) || 1; return v3(a.x / l, a.y / l, a.z / l); }, cross = (a: V3, b: V3) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, span = (t: number, a: number, b: number) => ease((t - a) / (b - a));
const qx = (a: number): Q => ({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) }), qz = (a: number): Q => ({ x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) });
/** rotation whose axes are x, y, z */
function basis(x: V3, y: V3, z: V3): Q { const t = x.x + y.y + z.z; let q: Q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = { w: s / 4, x: (y.z - z.y) / s, y: (z.x - x.z) / s, z: (x.y - y.x) / s }; } else if (x.x > y.y && x.x > z.z) { const s = Math.sqrt(1 + x.x - y.y - z.z) * 2; q = { w: (y.z - z.y) / s, x: s / 4, y: (y.x + x.y) / s, z: (z.x + x.z) / s }; } else if (y.y > z.z) { const s = Math.sqrt(1 + y.y - x.x - z.z) * 2; q = { w: (z.x - x.z) / s, x: (y.x + x.y) / s, y: s / 4, z: (z.y + y.z) / s }; } else { const s = Math.sqrt(1 + z.z - x.x - y.y) * 2; q = { w: (x.y - y.x) / s, x: (z.x + x.z) / s, y: (z.y + y.z) / s, z: s / 4 }; } return q; }
/** limb parts hang along their own -Y with the front at -Z */
const limb = (dir: V3, front: V3): Q => { const y = v3(-dir.x, -dir.y, -dir.z), f = nrm(add(front, y, -dot(front, y))), z = v3(-f.x, -f.y, -f.z); return basis(cross(y, z), y, z); };
function segDist(p1: V3, q1: V3, p2: V3, q2: V3) { const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1) || 1e-6, e = dot(d2, d2) || 1e-6, f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b; let s = den > 1e-6 ? clamp((b * f - c * e) / den, 0, 1) : 0, t = (b * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); } return len(sub(add(p1, d1, s), add(p2, d2, t))); }

export const PARTS = ['pelvis', 'torso', 'head', 'core', 'petal0', 'petal1', 'petal2', 'pod', 'armR', 'armL', 'foreR', 'foreL', 'fistR', 'fistL', 'thighR', 'thighL', 'shinR', 'shinL', 'kneeR', 'kneeL', 'footR', 'footL'] as const;
export type PartName = typeof PARTS[number];
/** half sizes and centre of the box that stops shots */
const BOX: Partial<Record<PartName, [number, number, number, number, number, number]>> = { pelvis: [1.6, .8, 1.0, 0, 0, 0], torso: [2.9, 1.9, 1.05, 0, 1.75, .15], head: [.75, .6, 1.0, 0, .5, -.3], core: [.85, .85, .45, 0, 0, 0], armR: [1.1, 1.6, 1.05, .2, -.7, 0], armL: [1.1, 1.6, 1.05, -.2, -.7, 0], foreR: [.9, 1.5, .95, .1, -1.4, 0], foreL: [.9, 1.5, .95, -.1, -1.4, 0], fistR: [.85, 1.2, .85, 0, -1.1, 0], fistL: [.85, 1.2, .85, 0, -1.1, 0], thighR: [.75, 1.45, .85, 0, -1.4, 0], thighL: [.75, 1.45, .85, 0, -1.4, 0], shinR: [.7, 1.4, .85, 0, -1.6, 0], shinL: [.7, 1.4, .85, 0, -1.6, 0], kneeR: [.8, .75, .8, 0, 0, -.2], kneeL: [.8, .75, .8, 0, 0, -.2], footR: [.9, .5, 1.6, 0, -.3, -.3], footL: [.9, .5, 1.6, 0, -.3, -.3] };
const UA = 2.75, FA = 2.85, TH = 3.1, SH = 3.1;
interface Pose { h: number; lean: number; twist: number; roll: number; hx: number; hy: number; handR: V3; handL: V3; open: number }
const REST = (): Pose => ({ h: 6.35, lean: -.20, twist: 0, roll: 0, hx: 0, hy: 0, handR: v3(3.7, 3.7, -1.7), handL: v3(-3.7, 3.7, -1.7), open: 0 });

export class Colossus {
  static ATT: Attack[] = []; name = 'COLOSSUS NINE'; state: 'sleep' | 'wake' | 'fight' | 'stagger' | 'dead' | 'gone' = 'sleep'; t = 0; rank = 1; phase = 0; hp = 1; max = 1; knee = { R: 1, L: 1 }; kneeMax = 1; best = 0;
  p = v3(ARENA.x, 0, ARENA.z - 8); yaw = Math.PI; sway = { h: 0, lean: 0, twist: 0, roll: 0, hx: 0, hy: 0 }; pose = REST(); want = REST(); beams: Beam[] = []; rings: Ring[] = []; marks: Mark[] = []; dome: { p: V3; R: number; warn: number } | null = null;
  parts = {} as Record<PartName, { p: V3; q: Q; hit: number }>; bodies = {} as Record<string, { b: RAPIER.RigidBody; c: RAPIER.Collider }>; atk: Attack | null = null; at = 0; private wait = 1; private last = ''; private cools: Record<string, number> = {};
  foot = { R: { p: v3(), from: v3(), to: v3(), t: 1 }, L: { p: v3(), from: v3(), to: v3(), t: 1 } }; private rate = 6; walk = v3(); aim = v3(); mem: Record<string, any> = {}; hurtT = 0; private away = 0; stats: Record<string, number> = {};
  constructor(public w: World, public me: Player) {
    for (const n of PARTS) { this.parts[n] = { p: v3(), q: { x: 0, y: 0, z: 0, w: 1 }, hit: 0 }; const s = BOX[n]; if (!s) continue; const b = w.w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()), c = w.w.createCollider(RAPIER.ColliderDesc.cuboid(s[0], s[1], s[2]).setTranslation(s[3], s[4], s[5]).setCollisionGroups(G_BOSS), b); this.bodies[n] = { b, c }; w.own(c, { boss: this, part: n }); }
    w.boss = this; this.reset(1);
  }
  get active() { return this.state !== 'sleep' && this.state !== 'gone'; }
  get gy() { return surface(this.p.x, this.p.z); }
  /** sin and cos of the facing direction; front is -Z like the player */
  get fwd() { return v3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  reset(rank = this.rank) {
    this.rank = clamp(rank, 1, 5); this.state = 'sleep'; this.t = 0; this.phase = 0; this.max = this.hp = 5200 * (1 + .32 * (this.rank - 1)); this.kneeMax = 620 * (1 + .25 * (this.rank - 1)); this.knee = { R: this.kneeMax, L: this.kneeMax }; this.p = v3(ARENA.x, 0, ARENA.z - 10); this.yaw = Math.PI; this.beams = []; this.rings = []; this.marks = []; this.dome = null; this.atk = null; this.cools = {}; this.last = ''; this.away = 0;
    this.sway = { h: 0, lean: 0, twist: 0, roll: 0, hx: 0, hy: 0 }; this.pose = REST(); Object.assign(this.pose, { h: 3.4, lean: -.75, hx: -.5 }); this.pose.handR = v3(2.9, 1.7, -3.0); this.pose.handL = v3(-2.9, 1.7, -3.0); this.want = { ...this.pose };
    for (const s of ['R', 'L'] as const) { const f = this.foot[s]; f.p = this.stance(s); f.t = 1; } this.solve(); for (const n in this.bodies) { const x = this.bodies[n]; x.c.setEnabled(true); x.b.setTranslation(this.parts[n as PartName].p, true); x.b.setRotation(this.parts[n as PartName].q, true); }
  }
  private stance(s: 'R' | 'L') { const k = s === 'R' ? 1 : -1, r = rot(yq(this.yaw), v3(k * 1.55, 0, k * .25)), x = this.p.x + r.x, z = this.p.z + r.z; return v3(x, surface(x, z) + .72, z); }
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
    if (part === 'core' && this.pose.open > .5) { k = 2.2; level = 2; } else if (part === 'head') { k = .75; level = 1; } else if (kn && this.knee[kn] > 0) { k = 1; level = 2; }
    else if (part === 'torso') { const l = rot({ ...this.parts.torso.q, x: -this.parts.torso.q.x, y: -this.parts.torso.q.y, z: -this.parts.torso.q.z }, sub(at, this.parts.torso.p)); if (l.z > .9 && l.y > 1.2 && l.y < 3.2 && Math.abs(l.x) < 1.2) { k = 1.1; level = 1; } }
    const d = dmg * k; this.parts[part].hit = level ? 1 : .35; if (level) this.hurtT = .12; this.hp -= d;
    if (kn && this.knee[kn] > 0) { this.knee[kn] -= dmg; if (this.knee[kn] <= 0) { this.w.emit({ t: 'bossbreak', p: { ...this.parts[part].p } }); this.stagger(kn); } }
    const ph = this.hp <= 0 ? 3 : this.hp < this.max * .34 ? 2 : this.hp < this.max * .67 ? 1 : 0;
    if (ph === 3) this.die(); else if (ph > this.phase) { this.phase = ph; this.w.emit({ t: 'bossphase', n: ph }); if (this.state === 'fight') this.begin(ROAR); }
    return level;
  }
  wake() { if (this.state !== 'sleep') return; this.state = 'wake'; this.t = 0; this.w.emit({ t: 'bosswake' }); }
  private stagger(s: 'R' | 'L') { this.state = 'stagger'; this.t = 0; this.mem = { s }; this.clear(); }
  private clear() { this.atk = null; this.beams = []; this.marks = this.marks.filter(m => m.kind === 'rocket'); this.dome = null; }
  private die() { this.hp = 0; this.state = 'dead'; this.t = 0; this.clear(); this.marks = []; this.rings = []; this.best = Math.max(this.best, this.rank); this.w.emit({ t: 'bossdead', rank: this.rank }); }

  // ---- damage out
  private hurt(d: number, from: V3, why: string) { if (this.me.hurt(d, from)) { this.stats[why] = (this.stats[why] ?? 0) + 1; this.w.emit({ t: 'hurt', d, why }); } }
  private hazards() {
    const me = this.me, a = v3(me.p.x, me.p.y + .22, me.p.z), b = v3(me.p.x, me.p.y + Math.max(.3, me.h - .22), me.p.z), up = me.p.y - surface(me.p.x, me.p.z);
    for (const m of this.beams) if (m.hot && segDist(a, b, m.a, m.b) < m.r + .24) this.hurt(90, m.a, 'beam');
    for (const r of this.rings) { r.R += r.v * DT; const d = Math.hypot(me.p.x - r.x, me.p.z - r.z); if (!r.hit && Math.abs(d - r.R) < .65 && up < .8 && Math.abs(me.p.y - r.y) < 3) { r.hit = true; this.hurt(r.dmg, v3(r.x, r.y, r.z), 'ring'); } } this.rings = this.rings.filter(r => r.R < r.max);
    for (const m of this.marks) { m.t += DT; if (m.t >= m.T && m.kind !== 'rush') { const d = Math.hypot(me.p.x - m.x, me.p.z - m.z); if (d < m.r && me.p.y - m.y < 3.4) this.hurt(m.dmg, v3(m.x, m.y, m.z), m.kind); this.w.emit({ t: 'boom', p: v3(m.x, m.y, m.z), r: m.r, big: m.kind === 'fist' }); if (m.kind === 'fist') this.jolt(5); this.w.quake(v3(m.x, m.y, m.z), m.r + 2, 9); } } this.marks = this.marks.filter(m => m.t < m.T);
    // nobody stands inside his legs
    for (const s of ['R', 'L'] as const) { const f = this.foot[s].p, d = Math.hypot(me.p.x - f.x, me.p.z - f.z); if (d < 1.35 && me.p.y < f.y + 3 && this.state !== 'gone') { const k = (1.35 - d) / (d || 1) * .5; me.shove((me.p.x - f.x) * k, (me.p.z - f.z) * k); } }
  }
  ring(p: V3, v = 15, max = 38, dmg = 60) { this.rings.push({ x: p.x, z: p.z, y: surface(p.x, p.z), R: 1.2, v, max, dmg, hit: false }); }
  /** a beam from a to where it meets the ground or a wall */
  ray(a: V3, d: V3, r: number, hot: boolean, max = 90) { const h = this.w.ray(a, d, max, G_WORLD), b = add(a, d, h ? h.t : max); this.beams.push({ a, b, r, hot }); if (hot && h && ((this.w.time * 60 | 0) % 3) === 0) this.w.emit({ t: 'scorch', p: b }); return b; }
  hand(s: 'R' | 'L', o: V3) { this.want[s === 'R' ? 'handR' : 'handL'] = o; }
  face(k = 1) { const a = Math.atan2(-(this.me.p.x - this.p.x), -(this.me.p.z - this.p.z)), d = wrap(a - this.yaw); this.yaw = wrap(this.yaw + clamp(d, -1.25 * k * DT * this.speedUp, 1.25 * k * DT * this.speedUp)); return d; }
  begin(a: Attack) { this.clear(); this.atk = a; this.at = 0; this.mem = {}; this.last = a.id; this.cools[a.id] = a.cool; this.w.emit({ t: 'bossatk', id: a.id }); }
  list() { return ATTACKS.filter(a => a.rank <= this.rank && a.phase <= this.phase); }

  step() {
    this.t += DT; this.beams = []; this.hurtT -= DT; const me = this.me, P = this.want; for (const n of PARTS) this.parts[n].hit = Math.max(0, this.parts[n].hit - DT * 5);
    if (this.state === 'sleep') { if (Math.hypot(me.p.x - ARENA.x, me.p.z - ARENA.z) < ARENA.r - 4 && !me.dead) this.wake(); }
    if (this.state === 'gone') return;
    if (this.active && this.state !== 'dead') { this.away = Math.hypot(me.p.x - ARENA.x, me.p.z - ARENA.z) > ARENA.r + 30 || me.dead > 0 ? this.away + DT : 0; if (this.away > (me.dead > 0 ? 1.7 : 5)) { this.w.emit({ t: 'bossreset' }); this.reset(); return; } }
    Object.assign(P, REST()); this.rate = 5; this.walk = v3();
    if (this.state === 'wake') {
      const t = this.t; P.h = 3.4 + span(t, .5, 2.2) * 2.95; P.lean = -.75 + span(t, .7, 2.3) * .55 + span(t, 2.4, 2.9) * .5 - span(t, 3.9, 4.4) * .5; P.hx = -.5 + span(t, 1.8, 2.6) * .9 - span(t, 3.9, 4.4) * .4; const o = span(t, 2.4, 2.9) * (1 - span(t, 3.9, 4.4)); P.handR = v3(2.9 + 2.6 * o, 1.7 + span(t, .6, 2.2) * 2 + 2.6 * o, -3 + span(t, .6, 2.2) * 1.5); P.handL = v3(-P.handR.x, P.handR.y, P.handR.z);
      if (Math.abs(t - 2.7) < DT / 2 + 1e-6) { this.w.emit({ t: 'roar', big: true, p: { ...this.parts.head.p } }); this.w.quake(this.p, 30, 4); } if (t > 4.5) { this.state = 'fight'; this.t = 0; this.wait = .5; }
    } else if (this.state === 'fight') {
      this.wait -= DT * this.speedUp; for (const k in this.cools) this.cools[k] -= DT;
      if (this.atk) { this.at += DT * this.speedUp; this.atk.run(this, this.at, this.at <= DT * this.speedUp + 1e-6); if (this.atk && this.at > this.atk.dur) { this.clear(); this.wait = .85 - this.phase * .2; } }
      else {
        const d = Math.abs(this.face()), l = this.toLocal(me.p); P.twist = clamp(Math.atan2(-l.x, -l.z), -.5, .5) * .6; P.hy = clamp(Math.atan2(-l.x, -l.z), -.8, .8) * .6; P.hx = -clamp((9 - me.p.y + this.gy) / Math.max(6, this.dist), 0, .6);
        if (this.dist > 15 || this.wait > 0 && this.dist > 10) { const s = (this.dist > 26 ? 7 : 4.2) * this.speedUp; this.walk = v3(this.fwd.x * s, 0, this.fwd.z * s); }
        if (this.wait <= 0 && d < .7 && !me.dead) { const D = this.dist; let L = this.list().filter(a => (this.cools[a.id] ?? 0) <= 0 && D >= a.min && D <= a.max && a.id !== this.last); if (!L.length) L = this.list().filter(a => D >= a.min && D <= a.max && a.id !== this.last); if (L.length) this.begin(L[Math.random() * L.length | 0]); }
      }
    } else if (this.state === 'stagger') {
      const t = this.t, k = span(t, 0, .7) * (1 - span(t, 5.4, 6.4)), s = this.mem.s === 'R' ? 1 : -1; P.h = 6.35 - 2.7 * k; P.lean = -.2 - .28 * k; P.roll = -s * .16 * k; P.hx = -.4 * k; P.open = k; P.handR = v3(3.4, 3.7 - 2.5 * k, -1.7 - 1.9 * k); P.handL = v3(-3.4, 3.7 - 2.5 * k * (s < 0 ? 1 : .4), -1.7 - 1.4 * k); if (Math.abs(t - .62) < DT / 2 + 1e-6) { this.w.emit({ t: 'thud', p: { ...this.p }, v: 1.6 }); } if (t > 6.4) { this.state = 'fight'; this.t = 0; this.wait = .2; }
    } else if (this.state === 'dead') {
      const t = this.t, k = span(t, 0, 1), f = span(t, 3.4, 4.6); P.h = 6.35 - 2.9 * k - 1.7 * f; P.lean = -.2 - .3 * k - .85 * f + Math.sin(t * 30) * .02 * k; P.roll = .22 * f; P.hx = -.6 * k; P.open = 1; P.handR = v3(3.4, 3.7 - 2.6 * k, -2 - 2.2 * f); P.handL = v3(-3.4, 3.7 - 2.6 * k, -2 - 2.6 * f);
      if (t < 4.4 && Math.random() < .14) { const n = PARTS[Math.random() * PARTS.length | 0]; this.w.emit({ t: 'boom', p: { ...this.parts[n].p }, r: 1.3, big: false }); } if (Math.abs(t - 4.5) < DT / 2 + 1e-6) { this.w.emit({ t: 'boom', p: { ...this.parts.core.p }, r: 7, big: true }); this.w.emit({ t: 'thud', p: { ...this.p }, v: 3 }); this.w.quake(this.p, 26, 13); }
      if (t > 14) { this.state = 'gone'; for (const n in this.bodies) this.bodies[n].c.setEnabled(false); this.w.emit({ t: 'bossgone' }); return; }
    }
    // the body follows its goals like something very heavy
    const c = 1 - Math.exp(-this.rate * DT), A = this.pose; for (const k of ['h', 'lean', 'twist', 'roll', 'hx', 'hy'] as const) { const w = this.rate * SWAY[k], V = this.sway; V[k] += ((P[k] - A[k]) * w * w - V[k] * 2 * .62 * w) * DT; A[k] += V[k] * DT; } A.open += (P.open - A.open) * (1 - Math.exp(-9 * DT)); for (const k of ['handR', 'handL'] as const) A[k] = add(A[k], sub(P[k], A[k]), c);
    if (this.state === 'sleep') { A.h = 3.4 + Math.sin(this.w.time * .8) * .03; A.lean = -.75; A.hx = -.5; A.handR = v3(2.9, 1.7, -3); A.handL = v3(-2.9, 1.7, -3); }
    const lim = ARENA.r - 5, nx = this.p.x + this.walk.x * DT, nz = this.p.z + this.walk.z * DT, e = Math.hypot(nx - ARENA.x, nz - ARENA.z); if (e < lim) { this.p.x = nx; this.p.z = nz; } else { this.p.x = ARENA.x + (nx - ARENA.x) / e * lim; this.p.z = ARENA.z + (nz - ARENA.z) / e * lim; }
    this.gait(); this.solve(); if (this.active) this.hazards();
    for (const n in this.bodies) { const q = this.parts[n as PartName], b = this.bodies[n].b; b.setNextKinematicTranslation(q.p); b.setNextKinematicRotation(q.q); }
  }
  /** a hit runs through the whole body */
  jolt(v: number, lean = .25) { this.sway.h -= v; this.sway.lean -= v * lean; this.sway.hx -= v * .3; this.sway.roll += (Math.random() - .5) * v * .3; }
  private gait() {
    const sp = Math.hypot(this.walk.x, this.walk.z), T = clamp(.62 - sp * .02, .26, .6); if (this.mem.hold) return;
    for (const s of ['R', 'L'] as const) {
      const f = this.foot[s], o = this.foot[s === 'R' ? 'L' : 'R'], goal = this.stance(s); goal.x += this.walk.x * T * .8; goal.z += this.walk.z * T * .8;
      if (f.t < 1) { f.t += DT / T; const k = ease(f.t); f.p = add(f.from, sub(f.to, f.from), k); f.p.y += Math.sin(Math.PI * Math.min(1, f.t)) * (.8 + Math.min(1, sp * .1)); if (f.t >= 1) { f.p = { ...f.to }; this.w.emit({ t: 'thud', p: { ...f.p }, v: .5 + sp * .05 }); this.jolt(1.1 + sp * .06); if (!this.me.dead && this.state === 'fight' && Math.hypot(this.me.p.x - f.p.x, this.me.p.z - f.p.z) < 1.7 && this.me.p.y < f.p.y + 1) this.hurt(70, f.p, 'foot'); } }
      else if (o.t >= 1 && Math.hypot(goal.x - f.p.x, goal.z - f.p.z) > 1.15) { goal.y = surface(goal.x, goal.z) + .72; f.from = { ...f.p }; f.to = goal; f.t = 0; }
    }
  }
  private ik(S: V3, T: V3, a: number, b: number, pole: V3) { const d = sub(T, S), l = clamp(len(d), .8, (a + b) * .995), n = nrm(d), ca = clamp((a * a + l * l - b * b) / (2 * a * l), -1, 1), o = nrm(add(pole, n, -dot(pole, n))); return { E: add(add(S, n, a * ca), o, a * Math.sqrt(1 - ca * ca)), W: add(S, n, l) }; }
  private solve() {
    const A = this.pose, Y = yq(this.yaw), S = this.parts, set = (n: PartName, p: V3, q: Q) => { S[n].p = p; S[n].q = q; }, f = this.fwd;
    const mid = v3((this.foot.R.p.x + this.foot.L.p.x) / 2, 0, (this.foot.R.p.z + this.foot.L.p.z) / 2), bob = (this.foot.R.t < 1 ? Math.sin(Math.PI * this.foot.R.t) : 0) - (this.foot.L.t < 1 ? Math.sin(Math.PI * this.foot.L.t) : 0), breathe = Math.sin(this.w.time * 1.3) * .05;
    const pp = v3(this.p.x * .6 + mid.x * .4 - f.x * (A.lean * .9 + .3), this.gy + A.h + Math.abs(bob) * .14 + breathe, this.p.z * .6 + mid.z * .4 - f.z * (A.lean * .9 + .3)), pq = qmul(qmul(Y, qz(A.roll * .6 - bob * .05)), qx(A.lean * .35)); set('pelvis', pp, pq);
    const tq = qmul(qmul(qmul(Y, yq(A.twist)), qz(A.roll + bob * .04)), qx(A.lean)), tp = add(pp, rot(pq, v3(0, .95, 0))); set('torso', tp, tq); const on = (o: V3) => add(tp, rot(tq, o));
    set('head', on(v3(0, 3.95, -.95)), qmul(qmul(tq, yq(A.hy)), qx(A.hx - A.lean * .8))); set('core', on(v3(0, 2.05, -1.08)), tq); set('pod', on(v3(-2.2, 3.75, .6)), tq);
    for (let i = 0; i < 3; i++) { const a = i * 2 * Math.PI / 3, k = A.open; set(`petal${i}` as PartName, on(v3(Math.cos(a) * .95 * k, 2.05 + Math.sin(a) * .95 * k, -1.36 - .12 * k)), tq); }
    for (const s of ['R', 'L'] as const) {
      const k = s === 'R' ? 1 : -1, sh = on(v3(k * 3.1, 3, .05)), tg = this.local(A[s === 'R' ? 'handR' : 'handL']), r = rot(Y, v3(k * .9, -.35, .9)), { E, W } = this.ik(sh, tg, UA, FA, r), u = nrm(sub(E, sh)), l = nrm(sub(W, E)); set(`arm${s}`, sh, limb(u, f)); set(`fore${s}`, E, limb(l, f)); const down = this.mem.palm ? nrm(add(l, v3(0, -1, 0), .8)) : l; set(`fist${s}`, W, limb(down, f));
      const hip = add(pp, rot(pq, v3(k * 1.35, -.3, 0))), ft = this.foot[s].p, L = this.ik(hip, ft, TH, SH, add(f, rot(Y, v3(k * .25, 0, 0)))), hu = nrm(sub(L.E, hip)), hl = nrm(sub(L.W, L.E)); set(`thigh${s}`, hip, limb(hu, f)); set(`shin${s}`, L.E, limb(hl, f)); set(`knee${s}`, L.E, limb(nrm(add(hu, hl)), f)); set(`foot${s}`, L.W, qmul(Y, qx(this.foot[s].t < 1 ? -Math.sin(this.foot[s].t * 6.28) * .3 : 0)));
    }
  }
  eye() { return add(this.parts.head.p, rot(this.parts.head.q, v3(0, .42, -1.3))); }
}

// ---------------------------------------------------------------- attacks
const once = (b: Colossus, k: string, t: number, at: number) => { if (t >= at && !b.mem[k]) { b.mem[k] = 1; return true; } return false; };
/** heavy parts follow later: hips first, then chest, then head */ const SWAY = { h: 1.9, twist: 1.75, roll: 1.6, lean: 1.55, hy: 1.35, hx: 1.25 };
const say = (b: Colossus, id: string, s = 1) => b.w.emit({ t: 'bosscue', id, s, p: { ...b.parts[id === 'rocket' ? 'pod' : id === 'nova' ? 'core' : 'head'].p } });
const ROAR: Attack = { id: 'roar', rank: 1, phase: 0, min: 0, max: 0, cool: 0, dur: 3.1, run(b, t) { const o = span(t, .2, .8) * (1 - span(t, 2.4, 3)); b.want.lean = -.2 + .5 * o; b.want.hx = .45 * o; b.want.open = o; b.want.handR = v3(3.7 + 1.9 * o, 3.7 + 2.2 * o, -1.7); b.want.handL = v3(-3.7 - 1.9 * o, 3.7 + 2.2 * o, -1.7); if (once(b, 'r', t, .7)) { b.w.emit({ t: 'roar', big: true, p: { ...b.parts.head.p } }); b.ring(b.p, 17, 40, 55); } } };
export const ATTACKS: Attack[] = [
  // signature: a thin red line shows the path, then a beam cuts through the arena at hip height. Slide under it or jump over it.
  { id: 'cut', rank: 1, phase: 0, min: 7, max: 60, cool: 9, dur: 5.2, run(b, t, first) {
    if (first) { const l = b.toLocal(b.me.p); b.mem.c = Math.atan2(-l.x, -l.z); b.mem.s = Math.random() < .5 ? 1 : -1; b.mem.n = b.phase > 0 ? 2 : 1; say(b, 'charge', 1.3); }
    const n = b.mem.n, T0 = 1.35, W = 1.05, G = .55, i = Math.min(n - 1, Math.floor((t - T0) / (W + G))), a = b.mem.c as number, sweep = (u: number, s: number) => a + s * (1.15 - 2.3 * u), sg = b.mem.s * (i > 0 ? -1 : 1), u = t < T0 ? 0 : clamp((t - T0 - i * (W + G)) / W, 0, 1), hot = t >= T0 && t - T0 - i * (W + G) < W && t < T0 + n * (W + G);
    const y = 1.42, o = b.eye(), at = (an: number) => { const r = rot(yq(b.yaw + an), v3(0, 0, -1)); return r; }; b.want.lean = -.42; b.want.h = 5.4; b.want.hy = clamp(sweep(u, sg), -1, 1) * .8; b.want.twist = clamp(sweep(u, sg), -1, 1) * .35; b.want.hx = -.35;
    // the beam drops from the eye to a point in front of him and runs flat from there, so the height is the same everywhere
    const line = (an: number, r: number, h: boolean) => { const d = at(an), g = v3(b.p.x + d.x * 3.2, b.gy + y, b.p.z + d.z * 3.2); b.beams.push({ a: o, b: g, r, hot: h }); b.ray(g, d, r, h, 60); };
    if (t < T0) { const k = (t * 1.6) % 1; line(sweep(k, b.mem.s), .02, false); line(sweep(0, b.mem.s), .02, false); } else if (hot) { if (!b.mem['f' + i]) { b.mem['f' + i] = 1; say(b, 'beam'); } line(sweep(u, sg), .20, true); } else if (t < T0 + n * (W + G) - .1) line(sweep(0, -sg), .02, false);
    if (t > T0 + n * (W + G)) { b.want.open = 1 - span(t, 4.6, 5.1); b.want.hx = -.5; b.want.lean = -.5; }
  } },
  // stomp: a wave runs over the ground, jump over it
  { id: 'stomp', rank: 1, phase: 0, min: 0, max: 24, cool: 6, dur: 3.3, run(b, t, first) {
    if (first) { b.mem.hold = 1; b.mem.k = Math.random() < .5 ? 'R' : 'L'; b.mem.p = { ...b.foot[b.mem.k as 'R'].p }; b.mem.n = 0; say(b, 'servo'); }
    const f = b.foot[b.mem.k as 'R' | 'L'], waves = b.rank >= 3 || b.phase > 1 ? 2 : 1, cyc = t < 1.45 || waves < 2 ? t : t - .95, up = span(cyc, .1, .8) * (1 - clamp((cyc - .95) / .12, 0, 1)); f.t = 1; f.p = add(b.mem.p, v3(0, up * 3.0, 0)); f.p = add(f.p, b.fwd, up * 1.2); b.want.roll = (b.mem.k === 'R' ? 1 : -1) * .16 * up; b.want.lean = -.2 + .15 * up;
    if (cyc > 1.07 && b.mem.n < (t < 1.45 ? 1 : waves)) { b.mem.n++; b.w.emit({ t: 'thud', p: { ...f.p }, v: 2.2 }); b.jolt(3.4); b.ring(b.mem.p, 15 + b.phase * 2, 40, 60); b.w.quake(f.p, 16, 7); if (Math.hypot(b.me.p.x - f.p.x, b.me.p.z - f.p.z) < 2.6 && b.me.p.y < f.p.y + 1.5) (b as any).hurt(100, f.p, 'foot'); }
  } },
  // both fists on one spot: get out of the red circle, then his arms are stuck and the core lies open
  { id: 'slam', rank: 1, phase: 0, min: 0, max: 13, cool: 7, dur: 4.4, run(b, t, first) {
    if (first) { say(b, 'servo'); b.mem.palm = 1; } if (t < .55) { b.face(1.6); b.mem.g = { ...b.me.p }; }
    if (once(b, 'm', t, .55)) { const l = b.toLocal(b.mem.g), d = Math.max(4.2, Math.min(7.6, Math.hypot(l.x, l.z))), k = d / (Math.hypot(l.x, l.z) || 1), w = b.local(v3(l.x * k, 0, l.z * k)); b.mem.l = v3(l.x * k, 0, l.z * k); b.marks.push({ x: w.x, z: w.z, y: surface(w.x, w.z), r: 4.1, t: 0, T: .75 / b.speedUp, dmg: 100, kind: 'fist' }); }
    const up = span(t, .1, .8), dn = clamp((t - 1.12) / .18, 0, 1), rel = span(t, 3.5, 4.3), l = (b.mem.l ?? v3(0, 0, -6)) as V3; b.want.h = 6.35 - 2.0 * dn * (1 - rel); b.want.lean = -.2 + .35 * up - (.35 + .72) * dn * (1 - rel) - .35 * dn * rel; b.want.open = span(t, 1.5, 1.9) * (1 - rel); if (dn > 0 && dn < 1.01 && t < 1.7) (b as any).rate = 24;
    const top = v3(1.1, 13.4, -1.2), hit = v3(l.x + .9, 1.9, l.z + .7), g = (k: number) => v3((top.x * (1 - dn) + hit.x * dn) * (k < 0 ? 1 : 1) - (k < 0 ? 1.9 : 0), top.y * (1 - dn) + hit.y * dn, top.z * (1 - dn) + hit.z * dn); const R = REST(); for (const [n, k] of [['R', 1], ['L', -1]] as const) { const q = g(k), r0 = n === 'R' ? R.handR : R.handL, m = up * (1 - rel); b.hand(n, v3(r0.x + (q.x - r0.x) * m, r0.y + (q.y - r0.y) * m, r0.z + (q.z - r0.z) * m)); }
    if (once(b, 'w', t, 1.32) && b.phase > 0) b.ring(b.local(l), 15, 30, 55);
  } },
  // rockets from the shoulder: keep moving, every circle is a hit
  { id: 'rain', rank: 1, phase: 1, min: 9, max: 60, cool: 13, dur: 4.6, run(b, t, first) {
    if (first) say(b, 'servo'); b.want.lean = -.05; b.want.roll = -.1; const n = 9 + (b.rank - 1) * 3; b.face(.5); for (let i = 0; i < n; i++) if (once(b, 'r' + i, t, .8 + i * 1.5 / n)) { const g = Math.random() * 6.28, s = i % 3 === 0 ? 0 : 2 + Math.random() * 6, x = b.me.p.x + b.me.v.x * .9 + Math.cos(g) * s, z = b.me.p.z + b.me.v.z * .9 + Math.sin(g) * s; b.marks.push({ x, z, y: surface(x, z), r: 2.5, t: 0, T: 1.55, dmg: 60, kind: 'rocket', from: add(b.parts.pod.p, rot(b.parts.pod.q, v3(((i % 3) - 1) * .46, .5, -.9))) }); say(b, 'rocket'); }
  } },
  // rank 2: runs straight through the arena
  { id: 'rush', rank: 2, phase: 0, min: 12, max: 60, cool: 11, dur: 4.2, run(b, t, first) {
    if (first) say(b, 'charge', .9); if (t < .8) { b.face(3); b.want.lean = -.55; b.want.h = 5.4; } if (once(b, 'm', t, .8)) { const w = b.local(v3(0, 0, -16)); b.marks.push({ x: w.x, z: w.z, y: b.gy, r: 0, t: 0, T: 2.2 / b.speedUp, dmg: 0, kind: 'rush', w: 6, l: 34, yaw: b.yaw }); }
    if (t > 1.45 && t < 3.0) { const s = 24; b.walk = v3(b.fwd.x * s, 0, b.fwd.z * s); b.want.lean = -.7; b.want.h = 5.3; b.want.handR = v3(3.4, 5.4, -3.6); b.want.handL = v3(-3.4, 5.4, -3.6); const l = b.toLocal(b.me.p); if (Math.abs(l.x) < 3 && Math.abs(l.z) < 3 && l.y < 9) (b as any).hurt(100, b.p, 'rush'); } if (t > 3.0) { b.want.lean = -.45; b.want.open = 1 - span(t, 3.8, 4.2); }
  } },
  // rank 3: beams at two heights turn around him, one to slide under and one to jump over
  { id: 'wheel', rank: 3, phase: 0, min: 0, max: 60, cool: 16, dur: 6.6, run(b, t, first) {
    if (first) { say(b, 'charge', 1.3); b.mem.s = Math.random() < .5 ? 1 : -1; b.mem.hold = 1; } const k = span(t, .2, 1) * (1 - span(t, 6, 6.5)); b.want.h = 6.35 - 2.3 * k; b.want.lean = -.2 + .1 * k; b.want.handR = v3(5.4, 3.7 - 2 * k, 0); b.want.handL = v3(-5.4, 3.7 - 2 * k, 0); const hot = t > 1.5 && t < 6, a = b.mem.s * Math.max(0, t - 1.5) * .95; if (t < .4 || t > 6) return; if (once(b, 'f', t, 1.5)) say(b, 'beam', 4.4);
    for (let i = 0; i < 4; i++) { const d = rot(yq(b.yaw + .4 + a + i * Math.PI / 2), v3(0, 0, -1)), y = i % 2 ? 1.45 : .42, o = v3(b.p.x + d.x * 2.4, b.gy + y, b.p.z + d.z * 2.4); b.ray(o, d, hot ? .2 : .02, hot, 60); } if (t > 5.9) b.want.open = 1;
  } },
  // rank 4: the core bursts, only a wall between you and him helps
  { id: 'nova', rank: 4, phase: 1, min: 0, max: 60, cool: 26, dur: 6.4, run(b, t, first) {
    if (first) { say(b, 'charge', 3.1); b.mem.hold = 1; } const k = span(t, .2, 1.2) * (1 - span(t, 4.4, 5)); b.want.open = 1 - span(t, 5.9, 6.3); b.want.lean = -.2 + .42 * k; b.want.handR = v3(3.7 + 2.4 * k, 3.7 + 3 * k, -1.7 + 1.6 * k); b.want.handL = v3(-3.7 - 2.4 * k, 3.7 + 3 * k, -1.7 + 1.6 * k); const c = b.parts.core.p; if (t < 3.3) { b.dome = { p: { ...c }, R: 0, warn: t / 3.3 }; return; }
    if (once(b, 'x', t, 3.3)) say(b, 'nova'); const R = (t - 3.3) * 62; if (R < 80) { b.dome = { p: { ...c }, R, warn: 0 }; const d = sub(add(b.me.p, v3(0, b.me.h * .6, 0)), c), l = len(d); if (!b.mem.h && R > l) { b.mem.h = 1; if (!b.w.ray(c, nrm(d), l - .3, G_WORLD)) (b as any).hurt(120, c, 'nova'); } } else b.dome = null;
  } },
  // rank 5: nine lights, nine beams from the sky that hunt you while waves cross the ground
  { id: 'nine', rank: 5, phase: 0, min: 0, max: 60, cool: 24, dur: 8.2, run(b, t, first) {
    if (first) { say(b, 'charge', 1.4); b.mem.a = Math.random() * 6.28; b.mem.x = b.me.p.x; b.mem.z = b.me.p.z; } b.want.hx = .4; b.want.lean = 0; b.want.handR = v3(4.5, 9, -1.5); b.want.handL = v3(-4.5, 9, -1.5); if (t > 7.4) { b.want.open = 1; return; } if (once(b, 'f', t, 1.9)) say(b, 'beam', 5.2); const k = 1.2 * DT; b.mem.x += (b.me.p.x - b.mem.x) * k; b.mem.z += (b.me.p.z - b.mem.z) * k; b.mem.a += DT * .75; const hot = t > 1.9;
    for (let i = 0; i < 9; i++) { const r = 3.5 + 2.2 * Math.sin(t * 1.1 + i * 2.1), a = b.mem.a + i * 6.283 / 9, x = b.mem.x + Math.cos(a) * r, z = b.mem.z + Math.sin(a) * r, y = surface(x, z); b.beams.push({ a: v3(x + 8, y + 60, z - 5), b: v3(x, y, z), r: hot ? .32 : .02, hot }); } if (once(b, 'r1', t, 3) || once(b, 'r2', t, 5)) b.ring(b.p, 16, 42, 60);
  } },
];
Colossus.ATT = ATTACKS;
