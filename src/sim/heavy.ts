/** The body of Colossus Nine. Key poses say where he wants to be, springs with real weight bring him there, and his feet carry him.
 *  Nothing here knows about the fight: boss.ts plays the moves of ninekeys.ts on this body. */
import { V3, v3, DT, rot, qmul, yq } from './world';
import { surface } from './terrain';
import { wrap } from './player';

export type Q = { x: number; y: number; z: number; w: number };
export type Side = 'R' | 'L';
export const SIDES = ['R', 'L'] as const;
export const add = (a: V3, b: V3, k = 1) => v3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k), sub = (a: V3, b: V3) => v3(a.x - b.x, a.y - b.y, a.z - b.z), dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z, len = (a: V3) => Math.hypot(a.x, a.y, a.z), nrm = (a: V3) => { const l = len(a) || 1; return v3(a.x / l, a.y / l, a.z / l); }, cross = (a: V3, b: V3) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)), ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, span = (t: number, a: number, b: number) => ease((t - a) / (b - a));
export const qx = (a: number): Q => ({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) }), qz = (a: number): Q => ({ x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) });
/** rotation whose axes are x, y, z */
export function basis(x: V3, y: V3, z: V3): Q { const t = x.x + y.y + z.z; let q: Q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = { w: s / 4, x: (y.z - z.y) / s, y: (z.x - x.z) / s, z: (x.y - y.x) / s }; } else if (x.x > y.y && x.x > z.z) { const s = Math.sqrt(1 + x.x - y.y - z.z) * 2; q = { w: (y.z - z.y) / s, x: s / 4, y: (y.x + x.y) / s, z: (z.x + x.z) / s }; } else if (y.y > z.z) { const s = Math.sqrt(1 + y.y - x.x - z.z) * 2; q = { w: (z.x - x.z) / s, x: (y.x + x.y) / s, y: s / 4, z: (z.y + y.z) / s }; } else { const s = Math.sqrt(1 + z.z - x.x - y.y) * 2; q = { w: (x.y - y.x) / s, x: (z.x + x.z) / s, y: (z.y + y.z) / s, z: s / 4 }; } return q; }
/** limb parts hang along their own -Y with the front at -Z */
export const limb = (dir: V3, front: V3): Q => { const y = v3(-dir.x, -dir.y, -dir.z), f = nrm(add(front, y, -dot(front, y))), z = v3(-f.x, -f.y, -f.z); return basis(cross(y, z), y, z); };

// ---------------------------------------------------------------- key poses
export type T3 = [number, number, number];
/** One key pose. Heights and places in metres in his own space: x to his right, y up, z behind him. Angles in radians: lean and hx minus = forward and down, roll plus = his right side goes up, twist and hy plus = to his left.
 *  R and L are the wrists as if he stood upright: they hang on the shoulders and move with them. fR, fL: 1 = the fist points at the ground. */
export interface Key { h?: number; x?: number; z?: number; lean?: number; twist?: number; roll?: number; hip?: number; hx?: number; hy?: number; hz?: number; fR?: number; fL?: number; R?: T3; L?: T3 }
/** how a pose is reached: io soft, in = slow start and hard end (blows, falls), out = quick start that runs out */
export type Way = 'io' | 'in' | 'out' | 'lin';
export type Row = [time: number, key: Key, way?: Way];
const NAMES = ['h', 'x', 'z', 'lean', 'twist', 'roll', 'hip', 'hx', 'hy', 'hz', 'fR', 'fL'] as const, N = 18, RX = 12, LX = 15;
const I = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<typeof NAMES[number], number>;
export const STAND: Required<Key> = { h: 6.3, x: 0, z: 0, lean: -.22, twist: 0, roll: 0, hip: 0, hx: 0, hy: 0, hz: 0, fR: 0, fL: 0, R: [4.0, 5.2, -1.1], L: [-4.0, 5.2, -1.1] };
const FLIP = ['x', 'twist', 'roll', 'hip', 'hy', 'hz'].map(n => I[n as 'x']);
function vec(k: Required<Key>) { const a = new Float64Array(N); NAMES.forEach((n, i) => { a[i] = k[n]; }); a.set(k.R, RX); a.set(k.L, LX); return a; }
/** the same pose for the other side of the body */
function mirror(a: Float64Array) { const b = a.slice(); for (const i of FLIP) b[i] = -a[i]; b[I.fR] = a[I.fL]; b[I.fL] = a[I.fR]; for (let i = 0; i < 3; i++) { b[RX + i] = a[LX + i] * (i ? 1 : -1); b[LX + i] = a[RX + i] * (i ? 1 : -1); } return b; }
export interface Move { t: number[]; k: Float64Array[]; m: Float64Array[]; way: Way[]; end: number }
/** what a key does not name stays as in the key before */
export function move(rows: Row[], from: Key = {}): Move { let last: Required<Key> = { ...STAND, ...from }; const t: number[] = [], k: Float64Array[] = [], way: Way[] = []; for (const [at, key, w] of rows) { last = { ...last, ...key }; t.push(at); k.push(vec(last)); way.push(w ?? 'io'); } return { t, k, m: k.map(mirror), way, end: t[t.length - 1] }; }
export const WAY: Record<Way, (u: number) => number> = { io: u => u * u * u * (u * (u * 6 - 15) + 10), in: u => Math.pow(u, 2.7), out: u => 1 - Math.pow(1 - u, 2.7), lin: u => u };
/** legs and arms: lengths of thigh, shin, upper arm, forearm */
const UA = 2.75, FA = 2.85, TH = 3.1, SH = 3.1, ANKLE = .72;
/** where the shoulder is while he stands upright, so that wrist places in the keys follow the real shoulder */
const SHOULDER = (() => { const pz = -Math.sin(STAND.lean) * 1.15, tq = qx(STAND.lean), a = rot(qx(STAND.lean * .35), v3(0, .95, 0)), s = rot(tq, v3(3.1, 3, .05)); return v3(3.1, STAND.h + a.y + s.y, pz + a.z + s.z); })();

/** A wrist does not go straight from one place to the other: it swings around its shoulder, past the front and the outside of the body, never through the chest. */
export function arc(a: Float64Array, b: Float64Array, u: number, o: number, side: number, out: Float64Array, sh = SHOULDER) {
  const sx = sh.x * side, ax = a[o] - sx, ay = a[o + 1] - sh.y, az = a[o + 2] - sh.z, bx = b[o] - sx, by = b[o + 1] - sh.y, bz = b[o + 2] - sh.z, la = Math.hypot(ax, ay, az) || 1, lb = Math.hypot(bx, by, bz) || 1, an = Math.acos(clamp((ax * bx + ay * by + az * bz) / la / lb, -1, 1)), s = Math.sin(an);
  if (u <= 0 || u >= 1 || an < .05) { const k = clamp(u, 0, 1); for (let i = 0; i < 3; i++) out[o + i] = a[o + i] + (b[o + i] - a[o + i]) * k; return; }
  const p = s > .02 ? Math.sin((1 - u) * an) / s : 1 - u, q = s > .02 ? Math.sin(u * an) / s : u, w = Math.sin(Math.PI * u) * 1.5 * (an / Math.PI) ** 2; let x = ax / la * p + bx / lb * q + side * .45 * w, y = ay / la * p + by / lb * q, z = az / la * p + bz / lb * q - w; const l = Math.hypot(x, y, z) || 1, r = la + (lb - la) * u; out[o] = sx + x / l * r; out[o + 1] = sh.y + y / l * r; out[o + 2] = sh.z + z / l * r;
}
const TMP = new Float64Array(N);
/** how fast each part of the pose answers, times `rate`: hips first, then chest, the head snaps like a machine */
const SPEED = new Float64Array(N).fill(1.6), DAMP = new Float64Array(N).fill(.62);
{ const s: Partial<Record<typeof NAMES[number], number>> = { h: 1.9, x: 1.5, z: 1.5, lean: 1.6, twist: 1.75, roll: 1.6, hip: 1.8, hx: 2.3, hy: 2.7, hz: 2.2, fR: 2.4, fL: 2.4 }; for (const n in s) SPEED[I[n as 'h']] = s[n as 'h']!; for (const n of ['hx', 'hy', 'hz'] as const) DAMP[I[n]] = .52; }

export interface Foot { p: V3; from: V3; to: V3; /** 0..1 on its way, 1 = it stands */ t: number; T: number; yaw: number; pitch: number; lift: number; /** seconds since it came down */ down: number }
/** a place where a move wants a foot, in his own space; `kneel` lays the shin on the ground */
export interface Pin { x: number; z: number; T?: number; lift?: number; kneel?: boolean; turn?: number }
export interface Owner { p: V3; yaw: number; walk: V3; readonly gy: number; /** a foot came down */ landed(s: Side, f: Foot, speed: number): void; servo(s: number): void }

export class Heavy {
  goal = vec(STAND); now = vec(STAND); vel = new Float64Array(N); /** 5 is his normal pace, blows take 20 and more; `pace` follows it softly */ rate = 5; private pace = 5;
  /** he shakes with effort, 0..1; loose plates rattle after a blow and calm down */ tremble = 0; rattle = 0; /** 0 upright .. 1 badly hurt */ hurt = 0; lame: Record<Side, boolean> = { R: false, L: false };
  hip = Math.PI; chest = Math.PI; private spin = 0; private pelvis = v3(); foot: Record<Side, Foot> = { R: newFoot(), L: newFoot() }; pins: Partial<Record<Side, Pin>> = {}; /** a fist that rests on the ground, in the world */ plant: Partial<Record<Side, V3>> = {}; private held: Record<Side, number> = { R: 0, L: 0 }; private kneel: Record<Side, number> = { R: 0, L: 0 };
  hand: Record<Side, V3> = { R: v3(), L: v3() }; private hv: Record<Side, V3> = { R: v3(), L: v3() }; private aim: Record<Side, V3> = { R: v3(), L: v3() }; /** side to which the elbow points */ private elbow: Record<Side, V3> = { R: v3(), L: v3() }; private knee: Record<Side, V3> = { R: v3(), L: v3() }; private fist: Record<Side, V3> = { R: v3(0, -1, 0), L: v3(0, -1, 0) }; private fv: Record<Side, V3> = { R: v3(), L: v3() };
  /** feet do not leave the ground */ frozen = false; private side = 0; private lean = 0; private shift = 0; private shiftT = 1; private look = 0; private lookT = 0; private glance = 0; private creak = 0; private time = 0; private push = v3(); private next: Side = 'R';
  constructor(private o: Owner) {}

  /** puts him somewhere at once, without any movement left */
  reset(k: Key = {}, pins: Heavy['pins'] = {}, plant: Partial<Record<Side, V3>> = {}) {
    this.goal = vec({ ...STAND, ...k }); this.now = this.goal.slice(); this.vel.fill(0); this.hip = this.chest = this.o.yaw; this.spin = this.tremble = this.rattle = this.hurt = this.side = this.lean = this.shift = this.look = this.glance = 0; this.lame = { R: false, L: false }; this.rate = this.pace = 5; this.frozen = false; this.push = v3(); this.pins = pins; this.plant = plant;
    for (const s of SIDES) { const f = this.foot[s], g = this.stance(s); f.p = g; f.from = { ...g }; f.to = { ...g }; f.t = 1; f.yaw = this.o.yaw + (pins[s]?.turn ?? 0); f.pitch = 0; f.down = 1; this.kneel[s] = pins[s]?.kneel ? 1 : 0; this.held[s] = plant[s] ? 1 : 0; this.hv[s] = v3(); this.fv[s] = v3(); this.fist[s] = v3(0, -1, 0); this.elbow[s] = v3(); this.knee[s] = v3(); this.hand[s] = plant[s] ? { ...plant[s]! } : v3(1e9); }
  }
  /** goal = the pose of a move at time t; flip plays it for the other side */
  play(m: Move, t: number, flip = false) {
    const K = flip ? m.m : m.k, n = m.t.length; t += .5 / this.rate; let i = 0; while (i < n - 1 && t >= m.t[i + 1]) i++; if (i >= n - 1 || t <= m.t[0]) { this.goal.set(K[t <= m.t[0] ? 0 : n - 1]); return; }
    const u = WAY[m.way[i + 1]]((t - m.t[i]) / (m.t[i + 1] - m.t[i])), a = K[i], b = K[i + 1], g = this.goal; for (let j = 0; j < RX; j++) g[j] = a[j] + (b[j] - a[j]) * u; arc(a, b, u, RX, 1, g); arc(a, b, u, LX, -1, g);
  }
  stand() { this.goal.set(REST); }
  /** adds to one part of the goal */
  more(n: typeof NAMES[number], d: number) { this.goal[I[n]] += d; }
  reach(s: Side, x: number, y: number, z: number, k = 1) { const o = s === 'R' ? RX : LX; TMP[o] = x; TMP[o + 1] = y; TMP[o + 2] = z; arc(this.goal, TMP, k, o, s === 'R' ? 1 : -1, this.goal); }
  shove(s: Side, x: number, y: number, z: number) { const o = s === 'R' ? RX : LX, g = this.goal; g[o] += x; g[o + 1] += y; g[o + 2] += z; }
  get(n: typeof NAMES[number]) { return this.now[I[n]]; }
  /** a blow runs through the whole body from the ground up */
  jolt(v: number, lean = .25) { const V = this.vel; V[I.h] -= v; V[I.lean] -= v * lean; V[I.hx] -= v * .42; V[I.roll] += (Math.random() - .5) * v * .3; this.rattle = Math.min(1.6, this.rattle + v * .16); for (const s of SIDES) this.hv[s].y -= v * 1.1; }
  /** a sudden push on parts of the pose, in units per second */
  kick(o: Partial<Record<typeof NAMES[number], number>>) { for (const n in o) this.vel[I[n as 'h']] += o[n as 'h']!; }
  /** he is hit at `at` by something that flies along d; k = 1 is a very hard blow */
  flinch(at: V3, d: V3, k: number, part: string, torso: V3) {
    k *= 1 + k * 1.1;
    const c = yq(-this.chest), r = rot(c, sub(at, torso)), e = rot(c, d), V = this.vel, tw = clamp(r.z * e.x - r.x * e.z, -3.4, 3.4), le = clamp(r.y * e.z - r.z * e.y, -1, 4), ro = clamp(r.x * e.y - r.y * e.x, -3, 3);
    V[I.twist] += tw * 2.3 * k; V[I.lean] += le * 1.5 * k; V[I.roll] += (ro + (r.x > 0 ? .5 : -.5)) * .9 * k; V[I.h] -= 3.4 * k; V[I.z] += e.z * 5 * k; V[I.x] += e.x * 3 * k; this.rattle = Math.min(1.6, this.rattle + k * .8);
    if (part === 'head') { V[I.hx] += 8 * k; V[I.hy] -= Math.sign(r.x || Math.random() - .5) * (3 + Math.random() * 4) * k; V[I.hz] += (Math.random() - .5) * 11 * k; } else V[I.hx] -= 2.6 * k;
    const s: Side = r.x > 0 ? 'R' : 'L', o: Side = s === 'R' ? 'L' : 'R'; for (const [q, m] of [[s, 1], [o, .45]] as const) this.hv[q] = add(this.hv[q], d, 21 * k * m); if (part.startsWith('knee') || part.startsWith('shin') || part.startsWith('thigh')) { V[I.h] -= 2.4 * k; V[I.x] += (part.endsWith('R') ? 1 : -1) * 2 * k; }
    if (k > .5) { this.push.x += d.x * 3.4 * k; this.push.z += d.z * 3.4 * k; }
  }
  /** `busy`: he is in the middle of a move, so no weight shifting and no looking around; eye: where the player is seen from his chest, to the side and up */
  idle(busy: boolean, eye: { yaw: number; pitch: number }, limit = 1) {
    const g = this.goal, t = this.time, sp = Math.hypot(this.o.walk.x, this.o.walk.z), breath = Math.sin(t * 1.55); g[I.h] += breath * .07; g[I.lean] += Math.sin(t * 1.55 + .7) * .018; g[RX + 1] += Math.sin(t * 1.55 - .9) * .14; g[LX + 1] += Math.sin(t * 1.55 - 1.1) * .14;
    // the head follows in quick steps and then holds still, like a turret
    this.lookT -= DT; const e = clamp(eye.yaw, -1.15, 1.15) * limit; if (Math.abs(e + this.glance - this.look) > .5 || this.lookT < 0 && Math.abs(e + this.glance - this.look) > .05) { this.look = e + this.glance; this.lookT = .22 + Math.random() * .5; if (!busy && Math.random() < .16) { this.glance = (Math.random() - .5) * .7; } else this.glance *= .2; }
    g[I.hy] += this.look; g[I.hx] += clamp(eye.pitch, -.65, .5) * limit; if (busy) { this.shiftT = Math.min(this.shiftT, .8); this.shift *= .97; return; }
    if (sp < .5) { this.shiftT -= DT; if (this.shiftT < 0) { this.shiftT = 1.6 + Math.random() * 2.2; this.shift = (this.shift > 0 ? -1 : 1) * (.45 + Math.random() * .55); if (Math.random() < .5) this.servo(.35); } } else this.shift *= .96;
    // weight on one leg: that hip comes up, the chest answers the other way
    const s = this.shift; g[I.x] += s * .62; g[I.hip] += s * .07; g[I.roll] -= s * .05; g[I.twist] += s * .07; g[I.h] -= Math.abs(s) * .12; g[RX] += s * .25; g[LX] += s * .25; g[RX + 2] += s * .4; g[LX + 2] -= s * .4;
    if (this.hurt > .3 && Math.random() < DT * .9 * this.hurt) { const k = Math.random(); this.vel[I.twist] += (Math.random() - .5) * 2.6 * this.hurt; this.vel[I.hx] -= 2.2 * k; this.vel[I.hz] += (Math.random() - .5) * 5; this.rattle = Math.min(1.4, this.rattle + .5); }
  }
  private servo(s: number) { if (this.creak < 0) { this.creak = 1.1; this.o.servo(s); } }
  /** point in his own space to the world */
  local(o: { x: number; y: number; z: number }) { const r = rot(yq(this.o.yaw), v3(o.x, o.y, o.z)); return v3(this.o.p.x + r.x, this.o.gy + o.y, this.o.p.z + r.z); }
  private stance(s: Side) {
    const k = s === 'R' ? 1 : -1, pin = this.pins[s], o = pin ? v3(pin.x, 0, pin.z) : v3(k * 1.62, 0, k * .34), r = rot(yq(this.hip + clamp(wrap(this.o.yaw - this.hip), -.8, .8)), o), x = this.o.p.x + r.x, z = this.o.p.z + r.z; return v3(x, surface(x, z) + (pin?.kneel ? 1.3 : ANKLE), z);
  }
  /** where a foot must come down so that he walks over it: half a stride before him when it lands, but never out of reach */
  private ahead(g: V3, left: number, T: number, sp: number) { const w = this.o.walk, k = left + Math.min((T + .1) * .5, 3.1 / Math.max(.1, sp)); g.x += w.x * k; g.z += w.z * k; g.y = surface(g.x, g.z) + ANKLE; }
  step() {
    this.time += DT; this.creak -= DT; this.rattle *= Math.exp(-4.6 * DT); const o = this.o, w = o.walk;
    if (this.push.x || this.push.z) { o.p.x += this.push.x * DT; o.p.z += this.push.z * DT; const k = Math.exp(-5 * DT); this.push.x *= k; this.push.z *= k; if (Math.hypot(this.push.x, this.push.z) < .02) this.push = v3(); }
    // he turns from the top down: the head leads, the chest swings after it and a little past, the hips only follow while a foot is in the air
    const air = this.foot.R.t < 1 || this.foot.L.t < 1, d = wrap(o.yaw - this.hip), e = wrap(o.yaw - this.chest); this.hip = wrap(this.hip + clamp(d * (air ? 5.5 : 1), air ? -2.6 : -.2, air ? 2.6 : .2) * DT); this.spin += (e * 30 - this.spin * 5.6) * DT; this.chest = wrap(this.chest + this.spin * DT); const far = wrap(this.chest - this.hip); if (Math.abs(far) > 1.05) this.hip = wrap(this.hip + (far - Math.sign(far) * 1.05));
    this.gait(Math.hypot(w.x, w.z));
    // springs
    this.pace += (this.rate - this.pace) * .28; const A = this.now, V = this.vel, P = this.goal, steps = this.pace > 14 ? 2 : 1, h = DT / steps; for (let n = 0; n < steps; n++) for (let i = 0; i < N; i++) { const f = this.pace * SPEED[i]; V[i] += ((P[i] - A[i]) * f * f - V[i] * 2 * DAMP[i] * f) * h; A[i] += V[i] * h; }
  }
  private gait(sp: number) {
    const moving = sp > .3, w = this.o.walk, F = this.foot, fast = clamp((sp - 12) / 10, 0, 1);
    for (const s of SIDES) {
      const f = F[s], pin = this.pins[s], k = s === 'R' ? 1 : -1, knee = pin?.kneel ? 1 : 0; this.kneel[s] += clamp(knee - this.kneel[s], -2.6 * DT, 3.4 * DT); f.down += DT;
      if (f.t < 1) {
        const g = this.stance(s); if (!pin) this.ahead(g, (1 - f.t) * f.T, f.T, sp); f.to = add(f.to, sub(g, f.to), Math.min(1, f.t < .85 ? 12 * DT : 0));
        f.t = Math.min(1, f.t + DT / f.T); const t = f.t, u = t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t), up = t < .52 ? ease(t / .52) : 1 - Math.pow((t - .52) / .48, 2.4); f.p = add(f.from, sub(f.to, f.from), u); f.p.y += up * f.lift; f.yaw = wrap(f.yaw + wrap(this.hip + clamp(wrap(this.o.yaw - this.hip), -.8, .8) + (pin?.turn ?? k * -.10) - f.yaw) * Math.min(1, 8 * DT));
        // the heel comes up first and the heel touches down first
        const want = knee ? -1.15 : t < .55 ? -.42 * Math.sin(Math.PI * Math.min(1, t / .55)) * Math.min(1, f.lift) : .26 * Math.sin(Math.PI * clamp((t - .55) / .5, 0, 1)) * Math.min(1, f.lift); f.pitch += (want - f.pitch) * Math.min(1, 16 * DT);
        if (f.t >= 1) { f.p = { ...f.to }; f.down = 0; this.next = s === 'R' ? 'L' : 'R'; const v = .9 + sp * .07 + f.lift * .35; this.jolt(v * (this.lame[s] ? 1.7 : 1), .22); this.vel[I.x] += k * .5; this.o.landed(s, f, sp); }
      } else f.pitch += ((knee ? -1.15 : 0) - f.pitch) * Math.min(1, (knee ? 9 : 20) * DT);
    }
    if (!this.frozen) {
      // the foot with the longer way goes next, but never both at once, except in a full run
      let best: Side | null = null, far = 0; for (const s of SIDES) {
        const f = F[s], o = F[s === 'R' ? 'L' : 'R'], pin = this.pins[s]; const late = moving && !pin && ((f.p.x - this.pelvis.x) * w.x + (f.p.z - this.pelvis.z) * w.z) / sp < -3.0; if (f.t < 1 || !late && (o.t < 1 - fast * .2 || o.down < (moving ? .13 - fast * .13 : .16))) continue; const g = this.stance(s), turn = Math.abs(wrap(this.o.yaw - f.yaw + (pin?.turn ?? (s === 'R' ? -.1 : .1))));
        let e = Math.hypot(g.x - f.p.x, g.z - f.p.z); if (moving && !pin) { e = ((g.x - f.p.x) * w.x + (g.z - f.p.z) * w.z) / sp + .3 * Math.abs((g.x - f.p.x) * w.z - (g.z - f.p.z) * w.x) / sp + (s === this.next ? .35 : 0); if (e < .25) continue; } else if (e + turn * 1.7 < (pin ? .3 : .95)) continue; e += turn; if (e > far) { far = e; best = s; }
      }
      if (best) { const f = F[best], pin = this.pins[best], lame = this.lame[best] ? 1 : 0; f.from = { ...f.p }; f.to = { ...f.p }; f.t = 0; f.T = pin?.T ?? (moving ? clamp(.92 - sp * .042, .30, .86) : .6) * (lame ? 1.22 : 1); f.lift = pin?.lift ?? (moving ? 1.15 + Math.min(1, sp * .06) : .85) * (lame ? .35 : 1); f.to = this.stance(best); if (!pin) this.ahead(f.to, f.T, f.T, sp); if (!moving) this.servo(.6); }
    }
    // the weight moves over the leg that stands
    const R = F.R.t < 1 ? Math.sin(Math.PI * F.R.t) : 0, L = F.L.t < 1 ? Math.sin(Math.PI * F.L.t) : 0, to = (L * F.L.lift - R * F.R.lift) * .5; this.side += (clamp(to, -.75, .75) - this.side) * Math.min(1, 7 * DT); this.lean = Math.max(R * F.R.lift, L * F.L.lift);
  }
  /** writes place and rotation of every part */
  solve(S: Record<string, { p: V3; q: Q }>) {
    const A = this.now, o = this.o, t = this.time, tr = this.tremble, ra = this.rattle, n1 = Math.sin(t * 53) * .6 + Math.sin(t * 71 + 1) * .4, n2 = Math.sin(t * 61 + 2) * .6 + Math.sin(t * 83) * .4, w = o.walk, sp = Math.hypot(w.x, w.z), set = (n: string, p: V3, q: Q) => { S[n].p = p; S[n].q = q; };
    const f = v3(-Math.sin(this.hip), 0, -Math.cos(this.hip)), cf0 = this.chest + A[I.twist], F = this.foot;
    // how far each foot is ahead of him: arms and shoulders swing against the legs, always in time with the real steps
    const ahead = (s: Side) => clamp(((F[s].p.x - o.p.x) * f.x + (F[s].p.z - o.p.z) * f.z) / 2.6, -1, 1), go = clamp((w.x * f.x + w.z * f.z) / 4.5, -1, 1.5), qR = ahead('R') * go, qL = ahead('L') * go;
    const lean = A[I.lean] - this.hurt * .1 - Math.min(.16, Math.abs(go) * .1) + n1 * .006 * tr, side = this.side * (1 + (this.lame.R && F.L.t < 1 || this.lame.L && F.R.t < 1 ? .5 : 0)), Y = yq(this.hip + (qR - qL) * .10), mid = v3((F.R.p.x + F.L.p.x) / 2, 0, (F.R.p.z + F.L.p.z) / 2);
    const off = rot(yq(this.hip), v3(A[I.x] + side, 0, A[I.z] - Math.sin(lean) * 1.15)), kn = Math.max(this.kneel.R, this.kneel.L), m = .4 * (1 - kn);
    const pp = v3(o.p.x * (1 - m) + mid.x * m + off.x, o.gy + A[I.h] + this.lean * .13 - this.hurt * .22 + n2 * (.03 * tr + .025 * ra), o.p.z * (1 - m) + mid.z * m + off.z);
    // both standing feet must stay in reach
    for (const s of SIDES) if (F[s].t >= 1 || F[s].lift < .4) { const h = Math.hypot(F[s].p.x - pp.x, F[s].p.z - pp.z) - 1.2, top = F[s].p.y + Math.sqrt(Math.max(4, 6.16 * 6.16 - Math.max(0, h) ** 2)) + .28; if (pp.y > top) pp.y = top; } this.pelvis = pp;
    const pq = qmul(qmul(Y, qz(A[I.hip] + A[I.roll] * .5 - side * .06)), qx(lean * .35)); set('pelvis', pp, pq);
    const C = yq(this.chest), tq = qmul(qmul(qmul(C, yq(A[I.twist] + (qL - qR) * .13)), qz(A[I.roll] + side * .05 + n1 * .008 * (tr + ra))), qx(lean)), tp = add(pp, rot(pq, v3(0, .95, 0))); set('torso', tp, tq); const on = (v: V3) => add(tp, rot(tq, v));
    set('head', on(v3(0, 3.95, -.95)), qmul(qmul(qmul(tq, yq(A[I.hy] + n2 * .012 * (tr + ra) - A[I.twist] * .5)), qx(A[I.hx] - lean * .8 + n1 * .014 * (tr + ra))), qz(A[I.hz]))); set('core', on(v3(0, 2.05, -1.08)), tq); set('pod', on(v3(-2.2, 3.75 + n1 * .03 * ra, .6)), tq);
    const AY = yq(this.chest + A[I.twist] * .8);
    for (const s of SIDES) {
      const k = s === 'R' ? 1 : -1, j = s === 'R' ? RX : LX, sh = on(v3(k * 3.1, 3, .05)), swing = (s === 'R' ? qL : qR), arm = clamp(Math.abs(go), 0, 1), to = v3(A[j] - k * SHOULDER.x + k * .25 * arm, A[j + 1] - SHOULDER.y + Math.abs(swing) * .9 * arm, A[j + 2] - SHOULDER.z - swing * 2.5); const free = add(sh, rot(AY, to));
      // the wrist is a weight on a spring: it stays behind when he moves and swings on when he stops
      const pl = this.plant[s]; this.held[s] = clamp(this.held[s] + (pl ? (this.pace > 14 ? 11 : 7) : -5) * DT, 0, 1); const h = ease(this.held[s]), goal = pl || h > 0 && this.aim[s].x < 1e8 ? add(free, sub(pl ?? this.hand[s], free), pl ? h : h * .6) : free; if (this.hand[s].x > 1e8) { this.hand[s] = { ...goal }; this.aim[s] = { ...goal }; }
      const gv = sub(goal, this.aim[s]); this.aim[s] = goal; const wn = Math.max(this.pace * 1.9, pl ? 42 * h : 0), z = pl ? .9 : .56, V = this.hv[s], P = this.hand[s], ff = pl ? 1 : .82, sub2 = 2, dt = DT / sub2; if (len(gv) < 14) for (let i = 0; i < sub2; i++) { V.x += ((goal.x - P.x) * wn * wn + (gv.x / DT * ff - V.x) * 2 * z * wn) * dt; V.y += ((goal.y - P.y) * wn * wn + (gv.y / DT * ff - V.y) * 2 * z * wn) * dt; V.z += ((goal.z - P.z) * wn * wn + (gv.z / DT * ff - V.z) * 2 * z * wn) * dt; P.x += V.x * dt; P.y += V.y * dt; P.z += V.z * dt; } else { this.hand[s] = { ...goal }; }
      const tg = add(this.hand[s], v3(n1 * k, n2, n1 * n2), .07 * tr * (pl ? .15 : 1)), low = surface(tg.x, tg.z) + .12 + Math.max(.3, -this.fist[s].y) * (pl ? 1.9 : 2.15); if (tg.y < low) tg.y = low;
      const raised = clamp((tg.y - sh.y + 1) / 4, 0, 1), pole = rot(C, v3(k * (.95 + raised * .5), -.35 + raised * .2, .9 - raised * 1.1)), { E, W } = ik(sh, tg, UA, FA, pole, this.elbow[s], .16 + .012 * this.pace), u = nrm(sub(E, sh)), l = nrm(sub(W, E)), cf = v3(-Math.sin(cf0), 0, -Math.cos(cf0)); set(`arm${s}`, sh, limb(u, cf)); set(`fore${s}`, E, limb(l, cf));
      // the fist drags behind the forearm
      const down = clamp(Math.max(A[s === 'R' ? I.fR : I.fL], pl ? h : 0), 0, 1), d = nrm(add(v3(l.x * (1 - down), l.y * (1 - down), l.z * (1 - down)), v3(0, -1, 0), down)), D = this.fist[s], X = this.fv[s], a = 26, b = 2 * .42 * a; for (const c of ['x', 'y', 'z'] as const) { X[c] += ((d[c] - D[c]) * a * a - X[c] * b) * DT; D[c] += X[c] * DT; } const dl = len(D); if (dl > .2) { D.x /= dl; D.y /= dl; D.z /= dl; } else this.fist[s] = { ...d }; set(`fist${s}`, W, limb(nrm(this.fist[s]), Math.abs(dot(nrm(this.fist[s]), cf)) > .96 ? v3(0, 1, 0) : cf));
      const kneel = this.kneel[s], hip = add(pp, rot(pq, v3(k * 1.35, -.3, 0))), ft = F[s].p, out = rot(Y, v3(k * .28, 0, 0)), K = ik(hip, ft, TH, SH, v3(f.x + out.x, -kneel * 1.1, f.z + out.z), this.knee[s], .3), hu = nrm(sub(K.E, hip)), hl = nrm(sub(K.W, K.E)); set(`thigh${s}`, hip, limb(hu, f)); set(`shin${s}`, K.E, limb(hl, kneel > .5 ? v3(f.x * .3, -1, f.z * .3) : f)); set(`knee${s}`, K.E, limb(nrm(add(hu, hl)), f)); set(`foot${s}`, K.W, qmul(yq(F[s].yaw), qx(F[s].pitch)));
    } void sp;
  }
}
function newFoot(): Foot { return { p: v3(), from: v3(), to: v3(), t: 1, T: .6, yaw: 0, pitch: 0, lift: 1, down: 1 }; }
const REST = vec(STAND);
/** two bones to a point. `last` remembers to which side the joint pointed and only lets it turn by `most` each step, so an elbow never flips over */
export function ik(S: V3, T: V3, a: number, b: number, pole: V3, last?: V3, most = 1) {
  const d = sub(T, S), l = clamp(len(d), .8, (a + b) * .996), n = nrm(d), ca = clamp((a * a + l * l - b * b) / (2 * a * l), -1, 1); let o = nrm(add(pole, n, -dot(pole, n)));
  if (last) { const p = add(last, n, -dot(last, n)), m = len(p); if (m > .05) { const q = v3(p.x / m, p.y / m, p.z / m), c = clamp(dot(q, o), -1, 1), an = Math.acos(c); if (an > most) { let r = add(o, q, -c); if (len(r) < .02) r = cross(n, q); r = nrm(r); o = add(v3(q.x * Math.cos(most), q.y * Math.cos(most), q.z * Math.cos(most)), r, Math.sin(most)); } } last.x = o.x; last.y = o.y; last.z = o.z; }
  return { E: add(add(S, n, a * ca), o, a * Math.sqrt(1 - ca * ca)), W: add(S, n, l) };
}
