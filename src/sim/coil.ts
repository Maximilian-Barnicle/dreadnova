/** The body of Undertow: a chest that stands in the lake, a neck of joints that whips, a head that watches like a heron, two long arms whose hands hold on to water and stone.
 *  Key poses say where she wants to be and springs with weight bring her there. Nothing here knows about the fight: undertow.ts plays the moves of towkeys.ts on this body. */
import { V3, v3, DT, rot, qmul, yq } from './world';
import { MIRROR as W } from './terrain';
import { wrap } from './player';
import { Q, Side, SIDES, T3, Way, WAY, add, sub, dot, len, nrm, cross, clamp, ease, basis, limb, ik, arc, qx, qz } from './heavy';

/** joints along her neck; the first five are her chest and stay in line */
export const JOINTS = 14, NECK = 22.4; const SEG = NECK / (JOINTS - 1), CH = 4, LAST = JOINTS - 1, FREE = (LAST - CH) * SEG, TIGHT = 2 * SEG * Math.cos(.46);
/** upper arm and forearm */ const UA = 6.4, FA = 7.4;
/** where her head rests, seen from the place where she stands */ const HOME = v3(0, 13.4, -6.4);

// ---------------------------------------------------------------- key poses
/** how a hand is turned, for the right one, x to the outside: where the fingers point, where the palm looks */
const PALM = {
  flat: [[.2, -.04, -1], [0, -1, .04]], wide: [[.85, -.08, -.5], [0, -1, .1]], push: [[.25, 1, -.15], [0, .15, -1]], lift: [[.55, .25, -.8], [0, 1, .3]], sky: [[.4, 1, -.1], [-.5, .1, -.85]], dip: [[0, -1, -.25], [0, .25, -1]], back: [[1, .15, .25], [.25, -.1, -1]], mow: [[.3, -.4, -1], [-1, -.1, -.3]], over: [[-1, .2, -.45], [-.45, -.3, 1]],
  claw: [[.1, .4, -1], [0, -.85, -.5]], limp: [[.1, -1, -.2], [0, -.15, 1]], heart: [[-1, .2, .15], [0, 0, 1]], give: [[-.15, -.02, -1], [0, 1, 0]], string: [[0, -.85, -.5], [0, -.5, .85]],
} satisfies Record<string, [T3, T3]>;
export type Palm = keyof typeof PALM;
const turn = ([d, n]: [T3, T3]): Q => { const y = nrm(v3(-d[0], -d[1], -d[2])), n1 = v3(n[0], n[1], n[2]), f = nrm(add(n1, y, -dot(n1, y))), z = v3(-f.x, -f.y, -f.z); return basis(cross(y, z), y, z); };
const TURN = Object.fromEntries(Object.entries(PALM).map(([k, p]) => [k, turn(p as [T3, T3])])) as Record<Palm, Q>;
/** One key pose. Places in metres in her own space: x to her right, y up from the water, z behind her. Angles in radians: lean and hx minus = forward and down, roll plus = her right side goes up, twist and hy plus = to her left.
 *  coil: the neck leaves the chest backwards, like a snake before it bites; bend: sideways; line: neck and skull form one spear. H is the head, seen from where it rests. R and L are the wrists; gR, gL = 1: the hand holds on to the water or a stone there. cR, cL: fingers, 1 = a fist, below 0 = bent back. gaze: how much the head follows the player. */
export interface Pose { h?: number; x?: number; z?: number; lean?: number; roll?: number; twist?: number; coil?: number; bend?: number; line?: number; hx?: number; hy?: number; hz?: number; gaze?: number; jaw?: number; flare?: number; cR?: number; cL?: number; gR?: number; gL?: number; H?: T3; R?: T3; L?: T3; r?: Palm; l?: Palm }
export type Row = [time: number, pose: Pose, way?: Way];
const NAMES = ['h', 'x', 'z', 'lean', 'roll', 'twist', 'coil', 'bend', 'line', 'hx', 'hy', 'hz', 'gaze', 'jaw', 'flare', 'cR', 'cL', 'gR', 'gL'] as const; type Name = typeof NAMES[number];
const HX = 19, RX = 22, LX = 25, RQ = 28, LQ = 32, N = 36, I = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Name, number>;
export const STAND: Required<Pose> = { h: 0, x: 0, z: 0, lean: -.10, roll: 0, twist: 0, coil: .75, bend: 0, line: .2, hx: 0, hy: 0, hz: 0, gaze: 1, jaw: .10, flare: .15, cR: .1, cL: .1, gR: 1, gL: 1, H: [0, 0, 0], R: [6.9, 1.4, -5], L: [-6.9, 1.4, -5], r: 'flat', l: 'flat' };
/** the same pose with left and right exchanged */
export function other(k: Pose): Pose { const o: Pose = { ...k }, X = (t?: T3): T3 | undefined => t && [-t[0], t[1], t[2]]; for (const n of ['x', 'roll', 'twist', 'bend', 'hy', 'hz'] as const) if (k[n] !== undefined) o[n] = -k[n]!; for (const [a, b] of [['R', 'L'], ['cR', 'cL'], ['gR', 'gL'], ['r', 'l']] as const) { delete o[a]; delete o[b]; if (k[a] !== undefined) (o as any)[b] = a === 'R' ? X(k.R) : k[a]; if (k[b] !== undefined) (o as any)[a] = a === 'R' ? X(k.L) : k[b]; } if (k.H) o.H = X(k.H); return o; }
function vec(k: Required<Pose>) { const a = new Float64Array(N), r = TURN[k.r], l = TURN[k.l]; NAMES.forEach((n, i) => { a[i] = k[n]; }); a.set(k.H, HX); a.set(k.R, RX); a.set(k.L, LX); a.set([r.x, r.y, r.z, r.w], RQ); a.set([l.x, -l.y, -l.z, l.w], LQ); return a; }
const near = (a: Float64Array, b: Float64Array) => { for (const o of [RQ, LQ]) if (a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0) for (let i = 0; i < 4; i++) b[o + i] *= -1; return b; };
export interface Move { t: number[]; k: Float64Array[]; m: Float64Array[]; way: Way[]; end: number }
/** what a key does not name stays as in the key before */
export function move(rows: Row[], from: Pose = {}): Move { let last: Required<Pose> = { ...STAND, ...from }; const t: number[] = [], k: Float64Array[] = [], m: Float64Array[] = [], way: Way[] = []; for (const [at, key, w] of rows) { last = { ...last, ...key }; t.push(at); const a = vec(last), b = vec({ ...STAND, ...other(last) }), n = k.length; k.push(n ? near(k[n - 1], a) : a); m.push(n ? near(m[n - 1], b) : b); way.push(w ?? 'io'); } return { t, k, m, way, end: t[t.length - 1] }; }
/** how fast each part of a pose answers, times `rate`, and how much it swings on */
const SPEED = new Float64Array(N).fill(1.5), DAMP = new Float64Array(N).fill(.66);
{ const s: Partial<Record<Name, [number, number]>> = { h: [1.35, .6], x: [1.2, .7], z: [1.5, .62], lean: [1.5, .58], roll: [1.4, .55], twist: [1.6, .56], coil: [2.2, .8], bend: [1.7, .6], line: [2.6, .9], hx: [3.4, .8], hy: [3.4, .8], hz: [2.6, .6], gaze: [2, 1], jaw: [3.6, .42], flare: [2.8, .34], cR: [2.6, .6], cL: [2.6, .6] }; for (const n in s) [SPEED[I[n as Name]], DAMP[I[n as Name]]] = s[n as Name]!; for (let i = 0; i < 3; i++) { SPEED[HX + i] = 3; DAMP[HX + i] = .85; SPEED[RX + i] = SPEED[LX + i] = 3; DAMP[RX + i] = DAMP[LX + i] = .85; } for (let i = 0; i < 4; i++) { SPEED[RQ + i] = SPEED[LQ + i] = 2.2; DAMP[RQ + i] = DAMP[LQ + i] = .7; } }
/** where her shoulders are while she stands, so that wrist places in the keys follow the real shoulder */
const SHOULDER = (() => { const s = rot(qx(STAND.lean), v3(1.9, CH * SEG, -.4)); return v3(1.9, s.y - 3.2, s.z); })();

/** a hand that holds on: where, and its way to the next place */
export interface Hold { on: boolean; p: V3; from: V3; to: V3; t: number; T: number; lift: number; yaw: number; stone: boolean; down: number }
export interface Arm { S: V3; E: V3; W: V3; qa: Q; qf: Q; qh: Q; /** fingers: 0 straight, 1 closed */ curl: number; /** drumming fingers */ tap: number }
export interface Host { p: V3; /** a hand came down */ touch(s: Side, p: V3, stone: boolean): void; /** top of a stone close to a place, where a hand could hold on */ stone(x: number, z: number): V3 | null }
const Q1 = (): Q => ({ x: 0, y: 0, z: 0, w: 1 }), list = () => Array.from({ length: JOINTS }, () => v3());
/** cubic curve from a to b that leaves with m and arrives with n */
const herm = (a: V3, m: V3, b: V3, n: V3, u: number) => { const q = u * u, c = q * u, A = 2 * c - 3 * q + 1, B = c - 2 * q + u, C = 3 * q - 2 * c, D = c - q; return v3(A * a.x + B * m.x + C * b.x + D * n.x, A * a.y + B * m.y + C * b.y + D * n.y, A * a.z + B * m.z + C * b.z + D * n.z); };

export class Coil {
  goal = vec(STAND); now = vec(STAND); private vel = new Float64Array(N); /** 5 is her calm pace, a strike takes 20 and more; `pace` follows it softly */ rate = 5; private pace = 5;
  /** a hand that is to hit a place in the world, for this step only; k: how much it is on its way there */ slap: Partial<Record<Side, { p: V3; k: number }>> = {};
  /** she shakes with effort, 0..1 */ tremble = 0; /** 0 fresh .. 1 badly hurt */ hurt = 0; /** 0 she stands in the lake, 1 she is deep below */ sink = 0; /** how much of her own life shows through a move: breathing, holding her head still in the air, looking around */ free = 1; /** a place in the world that her head must reach, and how strongly */ mark: { p: V3; k: number } | null = null; /** 1: her neck lies on the water */ float = 0; /** what she looks at */ eye = v3();
  yaw = 0; private spin = 0; P = list(); F: Q[] = Array.from({ length: JOINTS }, Q1); private V = list(); private G = list(); head = v3(); hq = Q1(); chest = Q1(); /** yaw, pitch and roll of the head, their speed, and where she looks right now */ private a: T3 = [0, 0, 0]; private av: T3 = [0, 0, 0]; private look = { yaw: 0, pitch: 0 }; private lookT = 0; private twist = 0;
  hold: Record<Side, Hold> = { R: newHold(), L: newHold() }; arm: Record<Side, Arm> = { R: newArm(), L: newArm() }; private hv: Record<Side, V3> = { R: v3(), L: v3() }; private aim: Record<Side, V3> = { R: v3(), L: v3() }; private elbow: Record<Side, V3> = { R: v3(), L: v3() }; private held: Record<Side, number> = { R: 1, L: 1 }; private grip: Record<Side, number> = { R: 0, L: 0 };
  /** a bulge that runs up her throat: place 0..1 and size, for the picture */ gulp = { u: 2, T: 1, k: 0 }; /** chest full of air 0..1 */ breath = 0; time = 0; private at = v3(1e9); /** speed of the place where she stands */ private go = v3(); private perch = v3(1e9); private from = v3(); private move = 1; private perchT = 0; private jit = v3(); private tilt = 0; private side = 0; private sideT = 1; private tapT = 3; private close = 0;
  constructor(private o: Host) {}

  /** puts her into a pose at once, without any movement left */
  reset(k: Pose = {}) { this.goal = vec({ ...STAND, ...k }); this.rate = this.pace = 5; this.sting = v3(); this.tremble = this.hurt = this.sink = this.float = this.side = this.tilt = 0; this.free = 1; this.mark = null; this.gulp.k = 0; this.at = v3(1e9); this.step(); }
  /** goal = the pose of a move at time t; flip plays it for the other side */
  play(m: Move, t: number, flip = false) {
    const K = flip ? m.m : m.k, n = m.t.length; t += .5 / this.rate; let i = 0; while (i < n - 1 && t >= m.t[i + 1]) i++; if (i >= n - 1 || t <= m.t[0]) { this.goal.set(K[t <= m.t[0] ? 0 : n - 1]); return; }
    const u = WAY[m.way[i + 1]]((t - m.t[i]) / (m.t[i + 1] - m.t[i])), a = K[i], b = K[i + 1], g = this.goal; for (let j = 0; j < N; j++) g[j] = a[j] + (b[j] - a[j]) * u; for (const n of ['gR', 'gL'] as const) g[I[n]] = u > .5 ? b[I[n]] : a[I[n]]; arc(a, b, u, RX, 1, g, SHOULDER); arc(a, b, u, LX, -1, g, SHOULDER);
    this.slap = {};
  }
  stand() { this.goal.set(REST); }
  /** adds to one part of the goal, or to a place: 'H', 'R', 'L' */
  more(n: Name, d: number) { this.goal[I[n]] += d; }
  shift(n: 'H' | 'R' | 'L', x: number, y: number, z: number) { const o = n === 'H' ? HX : n === 'R' ? RX : LX, g = this.goal; g[o] += x; g[o + 1] += y; g[o + 2] += z; }
  get(n: Name) { return this.now[I[n]]; }
  kick(o: Partial<Record<Name, number>>) { for (const n in o) this.vel[I[n as Name]] += o[n as Name]!; }
  /** a push on the neck around one joint; the wave runs on from there */
  whip(k: number, d: V3, v: number, wide = 1.4) { for (let i = CH + 1; i < JOINTS; i++) { const w = Math.exp(-(((i - k) / wide) ** 2)); this.V[i] = add(this.V[i], d, v * w); } }
  nod(yaw: number, pitch: number, roll: number) { this.av[0] += yaw; this.av[1] += pitch; this.av[2] += roll; }
  swallow(T: number, k = 1) { this.gulp = { u: 0, T, k }; }
  /** pain: her head stays away from where the shots come from until it fades */ private sting = v3();
  /** she is hit at `at` by something that flies along d; k = 1 is a very hard blow */
  flinch(at: V3, d: V3, k: number, part: string) {
    let j = LAST, m = 1e9; for (let i = 0; i < JOINTS; i++) { const l = len(sub(at, this.P[i])); if (l < m) { m = l; j = i; } } if (part === 'head') j = LAST; if (part.startsWith('hand')) { const s = part[4] as Side; this.hv[s] = add(this.hv[s], d, 14 * k); this.vel[I[s === 'R' ? 'cR' : 'cL']] += 9 * k; return; }
    this.whip(Math.max(CH + 1, j), d, 34 * k, 1.8); { const q = add(this.sting, v3(d.x, Math.max(-.1, d.y * .5) + .25, d.z), 5.5 * k), l = len(q); this.sting = l > 5.5 ? add(v3(), q, 5.5 / l) : q; } const r = rot(yq(-this.yaw), d), side = Math.random() - .5; this.nod((side * 5 - r.x * 4) * k, (part === 'head' ? 5 : -3) * k, (side * 9 + r.x * 5) * k); this.kick({ jaw: 5 * k, flare: 7 * k, h: -2.4 * k, z: 3.4 * k, twist: -r.x * 2.6 * k, roll: r.x * 1.4 * k, cR: 7 * k, cL: 7 * k, lean: 1.0 * k });
  }
  /** what she does by herself: breathing, weight from one hand to the other, a tilt of the head, drumming fingers */
  idle(k = 1) {
    const g = this.goal, t = this.time, sp = Math.hypot(this.go.x, this.go.z); this.breath = .5 + .5 * Math.sin(t * 1.25); g[I.h] += (this.breath - .5) * .42 * k; g[I.lean] += Math.sin(t * 1.25 + .5) * .018 * k; if (k < .05) return;
    this.sideT -= DT; if (this.sideT < 0) { this.sideT = 1.7 + Math.random() * 2.4; this.side = (this.side > 0 ? -1 : 1) * (.4 + Math.random() * .6); } const s = this.side * k; g[I.x] += s * .8; g[I.roll] -= s * .06; g[I.twist] += s * .10; g[I.bend] -= s * .35; g[I.hz] += this.tilt * k; g[I.jaw] += Math.max(0, Math.sin(t * .83 + 1) - .82) * 1.4 * k; g[I.flare] += this.close * .5 * k;
    if (sp > .4) { const r = rot(yq(-this.yaw), this.go); g[I.lean] -= clamp(-r.z * .02, -.12, .12) * k; g[I.roll] += clamp(r.x * .022, -.13, .13) * k; g[I.x] += clamp(r.x * .12, -.8, .8) * k; g[I.bend] -= clamp(r.x * .08, -.5, .5) * k; }
    if ((this.tapT -= DT) < -1.5) this.tapT = 3 + Math.random() * 5;
  }
  /** point in her own space (y from the water) to the world */
  own(o: V3) { const r = rot(yq(this.yaw), v3(o.x, 0, o.z)); return v3(this.o.p.x + r.x, W + o.y, this.o.p.z + r.z); }
  /** where a hand comes to rest near a place */
  private place(x: number, z: number) { const s = this.o.stone(x, z); return s ? { p: v3(s.x, s.y + 1.05, s.z), stone: true } : { p: v3(x, W + 1.15, z), stone: false }; }

  step() {
    const o = this.o, A = this.now, V = this.vel, G = this.goal; this.time += DT; let snap = false; { const m = sub(o.p, this.at); if (Math.hypot(m.x, m.z) > 2.5) { snap = true; this.go = v3(); } else this.go = add(this.go, sub(v3(m.x / DT, 0, m.z / DT), this.go), .2); this.at = { ...o.p }; }
    // the chest swings round after the head
    const e = sub(this.eye, o.p), want = Math.atan2(-e.x, -e.z), dy = wrap(want - this.yaw); this.spin += (dy * 10 - this.spin * 4.4) * DT; this.spin = clamp(this.spin, -1.8, 1.8); this.yaw = wrap(this.yaw + this.spin * DT);
    if (snap) { this.yaw = want; this.spin = 0; A.set(G); V.fill(0); this.look = { yaw: want, pitch: 0 }; this.a = [want, 0, 0]; this.av = [0, 0, 0]; this.twist = 0; this.perch = v3(1e9); }
    near(A, G); this.pace += (this.rate - this.pace) * .28; { const n = this.pace > 14 ? 2 : 1, h = DT / n; for (let q = 0; q < n; q++) for (let i = 0; i < N; i++) { const f = this.pace * SPEED[i]; V[i] += ((G[i] - A[i]) * f * f - V[i] * 2 * DAMP[i] * f) * h; A[i] += V[i] * h; } }
    if (this.gulp.k) { this.gulp.u += DT / this.gulp.T; if (this.gulp.u > 1.2) this.gulp.k = 0; }
    const t = this.time, tr = this.tremble, n1 = Math.sin(t * 47) * .6 + Math.sin(t * 71 + 1) * .4, n2 = Math.sin(t * 59 + 2) * .6 + Math.sin(t * 83) * .4, down = this.sink * 18, C = this.chest = qmul(qmul(yq(this.yaw + A[I.twist]), qz(A[I.roll] + n1 * .008 * tr)), qx(A[I.lean] + n2 * .006 * tr)), off = rot(yq(this.yaw), v3(A[I.x], 0, A[I.z])), base = v3(o.p.x + off.x, W - 3.2 - down + A[I.h] + n2 * .05 * tr, o.p.z + off.z), P = this.P, up = rot(C, v3(0, 1, 0)); for (let k = 0; k <= CH; k++) P[k] = add(base, up, k * SEG);
    this.turnHead(snap, n1, n2); this.reachNeck(snap, C, down); this.frames(C); this.arms(snap, n1, n2);
  }
  /** the head looks in quick steps and then holds still, like a bird that hunts */
  private turnHead(snap: boolean, n1: number, n2: number) {
    const A = this.now, H = this.head, e = sub(this.eye, H), yw = Math.atan2(-e.x, -e.z), pt = Math.asin(clamp(e.y / (len(e) || 1), -.98, .98)), L = this.look, f = clamp(this.free, 0, 1); this.lookT -= DT; const err = Math.abs(wrap(yw - L.yaw)) + Math.abs(pt - L.pitch); if (err > .22 * f || this.lookT < 0 && err > .03) { if (err > .05) this.lookT = .25 + Math.random() * .7; L.yaw = yw; L.pitch = pt; }
    const c = this.yaw + A[I.twist], g = A[I.gaze], goal = [c + clamp(wrap(L.yaw - c), -2.1, 2.1) * g + A[I.hy], L.pitch * g + A[I.hx], A[I.hz]], a = this.a, v = this.av, w = Math.max(11, this.pace * 1.25);
    for (let i = 0; i < 3; i++) { if (snap) { a[i] = goal[i]; v[i] = 0; continue; } const d = i ? goal[i] - a[i] : wrap(goal[0] - a[0]); v[i] += (d * w * w - v[i] * 2 * .62 * w) * DT; a[i] += v[i] * DT; } a[0] = wrap(a[0]); a[1] = clamp(a[1], -1.5, 1.45);
    this.hq = qmul(qmul(yq(a[0] + n2 * .014 * this.tremble), qx(a[1] + n1 * .016 * this.tremble)), qz(a[2]));
  }
  /** the curve her neck wants to have, always as long as the neck is, then the joints run after it: the lower ones first, the head last */
  private reachNeck(snap: boolean, C: Q, down: number) {
    const A = this.now, P = this.P, G = this.G, V = this.V, S = P[CH], hq = this.hq, sp = Math.hypot(this.go.x, this.go.z), f = this.free * (1 - clamp(sp / 3.5, 0, 1)); let H = this.own(v3(HOME.x + A[HX], HOME.y + A[HX + 1] - down * 1.3, HOME.z + A[HX + 2]));
    // she holds her head still in the world while the body moves below it, then puts it somewhere else
    { const to = add(H, this.jit), d = len(sub(this.perch, to)); this.perchT -= DT; this.move = Math.min(1, this.move + DT / .55); if (this.perch.x > 1e8) { this.perch = { ...H }; this.jit = v3(); this.move = 1; } if (this.move < 1) { const u = this.move, e = u * u * u * (u * (u * 6 - 15) + 10); this.perch = add(this.from, sub(to, this.from), e); } else if (d > 3.2 || this.perchT < 0) { const r = Math.random; this.close = r() < .22 ? 1 : 0; this.jit = rot(yq(this.yaw), v3((r() - .5) * 5, (r() - .45) * 2.6 - this.close * 4.5, (r() - .5) * 3.4 - this.close * 3)); this.from = { ...this.perch }; this.move = 0; this.perchT = 1.6 + r() * 2 + this.close * .8; this.tilt = r() < .55 ? (r() - .5) * 1.1 : 0; } H = add(H, sub(this.perch, H), f); H.y += Math.sin(this.time * 1.25 - .8) * .16 * this.free; }
    H = add(H, this.sting); { const k = Math.exp(-3 * DT); this.sting = v3(this.sting.x * k, this.sting.y * k, this.sting.z * k); } if (this.mark) H = add(H, sub(this.mark.p, H), this.mark.k);
    let B = add(H, rot(hq, v3(0, -.2, 1.2))); { const d = sub(B, S), l = len(d), m = FREE * .985; if (l > m) B = add(S, d, m / l); }
    // a high head is carried from below, a low head hangs from the neck like a swan's
    const hf = rot(hq, v3(0, 0, -1)), chord = nrm(sub(B, S)), back = rot(C, v3(0, .3, 1)), d1 = nrm(add(hf, v3(0, 1, 0), clamp(((B.y - S.y) / FREE - .5) * 2.3, -.9, .75) * (1 - A[I.line]))); let d0 = nrm(rot(C, v3(A[I.bend], 1, A[I.coil]))); { const q = Math.max(0, dot(d0, chord) - .85); if (q) d0 = nrm(add(d0, back, q * 2.4)); }
    // longer tangents make the curve longer: search the length that fits
    const M = 22, X = list2, m = v3(), n = v3(), len2 = (l: number) => { m.x = d0.x * l; m.y = d0.y * l; m.z = d0.z * l; n.x = d1.x * l; n.y = d1.y * l; n.z = d1.z * l; let s = 0; for (let i = 0; i <= M; i++) { X[i] = herm(S, m, B, n, i / M); if (i) s += len(sub(X[i], X[i - 1])); } return s; }; let a = 0, b = 90; for (let i = 0; i < 12; i++) { const c = (a + b) / 2; if (len2(c) < FREE) a = c; else b = c; } len2((a + b) / 2);
    let j = 0, l = 0, s1 = len(sub(X[1], X[0])); for (let k = CH + 1; k < JOINTS; k++) { const w = (k - CH) * SEG; while (j < M - 1 && l + s1 < w) { l += s1; j++; s1 = len(sub(X[j + 1], X[j])); } const g = add(X[j], sub(X[j + 1], X[j]), clamp((w - l) / (s1 || 1), 0, 1.4)); if (this.float && this.sink < .03) g.y = Math.max(g.y, W + .35 * this.float - (1 - this.float) * 20); if (snap) { P[k] = { ...g }; V[k] = v3(); } this.gv[k] = snap ? v3() : sub(g, G[k]); if (len(this.gv[k]) > 4) this.gv[k] = v3(); G[k] = g; }
    if (!snap) {
      const c2 = 34 * 34, h = DT / 2, old = P.map(p => ({ ...p })); for (let q = 0; q < 2; q++) { const E = P.map((p, k) => k > CH ? sub(p, G[k]) : Z); for (let k = CH + 1; k < JOINTS; k++) { const u = (k - CH - 1) / (LAST - CH - 1), w = this.pace * (1.75 - .75 * u), z = 2 * (.62 + .1 * u) * w, ff = .75 - .35 * u, v = V[k], E0 = E[k - 1], E1 = E[k], E2 = k < LAST ? E[k + 1] : E1, g = this.gv[k], wet = P[k].y < W - .5 ? 1.6 : 0; for (const c of AX) v[c] += (-E1[c] * w * w - (v[c] - g[c] / DT * ff) * z + (E0[c] + E2[c] - 2 * E1[c]) * c2 * .6 - v[c] * wet) * h; } for (let k = CH + 1; k < JOINTS; k++) { P[k] = add(P[k], V[k], h); } }
      // bones do not stretch
      for (let q = 0; q < 5; q++) { for (let k = CH + 1; k < LAST; k++) { /* and no joint bends further than bone allows */ const d = sub(P[k + 1], P[k - 1]), l = len(d) || .01, x = (TIGHT - l) / l; if (x > 0) { const w = k === CH + 1 ? 0 : .5; P[k - 1] = add(P[k - 1], d, -x * w); P[k + 1] = add(P[k + 1], d, x * (1 - w)); } } for (let k = CH + 1; k < JOINTS; k++) { const d = sub(P[k], P[k - 1]), l = len(d) || 1, x = (l - SEG) / l, w = k === CH + 1 ? 0 : .42; P[k - 1] = add(P[k - 1], d, x * w); P[k] = add(P[k], d, -x * (1 - w)); } } for (let k = CH + 1; k < JOINTS; k++) { const d = sub(P[k], P[k - 1]); P[k] = add(P[k - 1], d, SEG / (len(d) || 1)); if (this.float > .5 && this.sink < .03 && P[k].y < W + .25) P[k].y += (W + .25 - P[k].y) * .5; } for (let k = CH + 1; k < JOINTS; k++) { const v = sub(P[k], old[k]); V[k] = v3(v.x / DT, v.y / DT, v.z / DT); }
    }
    this.end = d1; this.head = add(P[LAST], rot(hq, v3(0, .2, -1.2)));
  }
  private gv = list(); private end = v3(0, 1, 0);
  /** every joint gets a turn: carried along from the chest, and the upper neck twists so that throat and jaw fit together */
  private frames(C: Q) {
    const P = this.P, y = P.map((_, k) => k < CH ? rot(C, v3(0, 1, 0)) : nrm(k === LAST ? add(nrm(sub(P[LAST], P[LAST - 1])), this.end, .8) : sub(P[k + 1], P[k - 1]))), f: V3[] = []; let g = rot(C, v3(0, 0, -1)); for (let k = 0; k < JOINTS; k++) { g = nrm(add(g, y[k], -dot(g, y[k]))); f.push(g); }
    const w0 = rot(this.hq, v3(0, -.55, -1)), w1 = nrm(add(w0, y[LAST], -dot(w0, y[LAST]))), c = cross(f[LAST], w1), a = Math.atan2(dot(c, y[LAST]), dot(f[LAST], w1)); this.twist = clamp(this.twist + wrap(a - this.twist), -3.6, 3.6);
    for (let k = 0; k < JOINTS; k++) { const u = clamp((k - CH) / (LAST - CH), 0, 1), an = this.twist * u * u * (3 - 2 * u), q = f[k], r = cross(y[k], q), F = add(v3(q.x * Math.cos(an), q.y * Math.cos(an), q.z * Math.cos(an)), r, Math.sin(an)), z = v3(-F.x, -F.y, -F.z); this.F[k] = basis(cross(y[k], z), y[k], z); }
  }
  /** a point at a height along the neck, moved by o in the turn it has there */
  on(h: number, o: V3) { const u = clamp(h / SEG, 0, LAST - .001), k = u | 0, f = u - k, P = this.P, a = this.F[k], b = this.F[k + 1], q = mix(a, b, f), p = herm(P[k], rot(a, v3(0, SEG, 0)), P[k + 1], rot(b, v3(0, SEG, 0)), f); return { p: add(p, rot(q, o)), q }; }

  private arms(snap: boolean, n1: number, n2: number) {
    const A = this.now, tr = this.tremble, Y = yq(this.yaw + A[I.twist] * .85), deep = this.sink > .2;
    for (const s of SIDES) {
      const k = s === 'R' ? 1 : -1, j = s === 'R' ? RX : LX, qj = s === 'R' ? RQ : LQ, h = this.hold[s], arm = this.arm[s], sh0 = add(this.P[CH], rot(this.F[CH], v3(k * 1.9, 0, -.4))), key0 = add(sh0, rot(Y, v3(A[j] - k * SHOULDER.x, A[j + 1] - SHOULDER.y, A[j + 2] - SHOULDER.z))), hit = this.slap[s], free = hit ? add(key0, sub(hit.p, key0), hit.k) : key0; if (snap) { arm.W = { ...free }; this.hv[s] = v3(); this.aim[s] = { ...free }; h.on = false; h.t = 1; this.held[s] = 0; this.elbow[s] = v3(); }
      // holding on: the hand stays where it is until she has moved too far, then it reaches for the next place
      const on = this.goal[I[s === 'R' ? 'gR' : 'gL']] > .5 && !deep; h.down += DT; if (on) {
        const w = this.own(v3(this.goal[j], 0, this.goal[j + 2])), other = this.hold[s === 'R' ? 'L' : 'R'], sp = Math.hypot(this.go.x, this.go.z), go = (T: number) => { const lead = Math.min(.6, 3.4 / Math.max(.1, sp)), q = this.place(w.x + this.go.x * (T + lead), w.z + this.go.z * (T + lead)); h.from = { ...arm.W }; h.to = q.p; h.stone = q.stone; h.t = 0; h.T = T; const l = Math.hypot(q.p.x - arm.W.x, q.p.z - arm.W.z); h.lift = clamp(.9 + l * .34, .6, 4.2) * clamp((W + 6 - arm.W.y) / 4, .15, 1); };
        if (!h.on) { h.on = true; const l = Math.hypot(w.x - arm.W.x, w.z - arm.W.z); go(snap ? .01 : clamp(2.6 / this.pace, .12, .5) * clamp(l / 5, .5, 1)); if (snap) { h.p = h.to; h.t = 1; h.yaw = this.yaw; this.held[s] = 1; arm.W = { ...h.p }; this.aim[s] = { ...h.p }; } }
        else if (h.t >= 1) { const d = Math.hypot(w.x - h.p.x, w.z - h.p.z), far = len(sub(h.p, sh0)); if ((d > (sp > 1 ? 3.3 : 2.5) || far > UA + FA - .8 || d > 1.1 && h.down > 3.5) && (other.t >= 1 && other.down > .12 || d > 6 || !other.on)) go(clamp(.78 - sp * .05, .42, .78)); }
        if (h.t < 1) { h.t = Math.min(1, h.t + DT / h.T); const t = h.t, u = t * t * (3 - 2 * t), y = Math.sin(Math.PI * Math.pow(t, .8)); h.p = add(h.from, sub(h.to, h.from), u); h.p.y += y * h.lift; h.yaw = this.yaw; if (h.t >= 1) { h.p = { ...h.to }; h.down = 0; if (!snap) { this.o.touch(s, h.p, h.stone); V3K(this.vel, I.h, -.9); this.vel[I.roll] -= k * .10; } } }
      } else { h.on = false; h.t = 1; }
      this.held[s] = clamp(this.held[s] + (on ? (this.pace > 14 ? 12 : 7) : -6) * DT, 0, 1); const hd = ease(this.held[s]), goal = hd > 0 ? add(free, sub(h.p, free), hd) : free;
      // the wrist is a weight on a spring: it stays behind and swings on
      const P = arm.W, V = this.hv[s], gv = sub(goal, this.aim[s]); this.aim[s] = goal; const wn = Math.max(this.pace * 1.9, 34 * hd), z = .58 + .32 * hd, ff = .8 + .2 * hd, dt = DT / 2; if (len(gv) < 14) for (let i = 0; i < 2; i++) for (const c of AX) { V[c] += ((goal[c] - P[c]) * wn * wn + (gv[c] / DT * ff - V[c]) * 2 * z * wn) * dt; P[c] += V[c] * dt; } else arm.W = { ...goal };
      const raw = add(arm.W, v3(n1 * k, n2, n1 * n2), .13 * tr * (1 - hd * .8)), dir = sub(raw, sh0), l = len(dir), high = clamp((raw.y - sh0.y) / 7, 0, 1), sh = add(add(sh0, dir, clamp((l - 10.5) * .28, 0, .9) / (l || 1)), rot(this.F[CH], v3(0, 1, 0)), high * .7);
      const pole = rot(Y, v3(k * (1 + high * .3), .75 - high * .9, .65 + high * .2)), { E, W: X } = ik(sh, raw, UA, FA, pole, this.elbow[s], .10 + .012 * this.pace), u = nrm(sub(E, sh)), v = nrm(sub(X, E)), mid = add(sh, sub(X, sh), .5), out = sub(mid, E); arm.S = sh; arm.E = E; arm.qa = limb(u, out); arm.qf = limb(v, out);
      // turn of the hand: from the key, or flat on what it holds, fingers hanging while it is on its way
      const key = qmul(Y, unit({ x: A[qj], y: A[qj + 1], z: A[qj + 2], w: A[qj + 3] })), way = h.t < 1 ? Math.sin(Math.PI * Math.pow(h.t, .75)) : 0, fl = TURN[h.stone ? 'claw' : 'flat'], lay = qmul(qmul(yq(h.yaw), k > 0 ? fl : { x: fl.x, y: -fl.y, z: -fl.z, w: fl.w }), qx(way * 1.0 - (h.t < 1 && h.t > .7 ? .35 : 0) + (h.stone ? .25 : 0))), qg = hd > .01 ? mix(key, lay, hd) : key; arm.qh = snap ? qg : mix(arm.qh, qg, 1 - Math.exp(-Math.max(12, this.pace * 2) * DT));
      const c = A[I[s === 'R' ? 'cR' : 'cL']] * (1 - hd * .5) + hd * (h.t < 1 ? .45 * way - .1 : h.stone ? .42 : .02 + .35 * Math.exp(-h.down * 9)); this.grip[s] += (c - this.grip[s]) * (1 - Math.exp(-18 * DT)); arm.curl = this.grip[s] + n1 * .03 * tr; arm.tap += ((hd > .9 && h.t >= 1 && this.tapT < 0 && (s === 'R') === this.side > 0 ? 1 : 0) - arm.tap) * Math.min(1, 6 * DT);
    }
  }
}
const AX = ['x', 'y', 'z'] as const, Z = v3(), list2: V3[] = [], REST = vec(STAND), V3K = (a: Float64Array, i: number, d: number) => { a[i] += d; };
const unit = (q: Q): Q => { const l = Math.hypot(q.x, q.y, q.z, q.w) || 1; return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l }; };
function mix(a: Q, b: Q, u: number): Q { const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1, v = u * s, w = 1 - u; return unit({ x: a.x * w + b.x * v, y: a.y * w + b.y * v, z: a.z * w + b.z * v, w: a.w * w + b.w * v }); }
function newHold(): Hold { return { on: false, p: v3(), from: v3(), to: v3(), t: 1, T: .6, lift: 1, yaw: 0, stone: false, down: 1 }; }
function newArm(): Arm { return { S: v3(), E: v3(), W: v3(), qa: Q1(), qf: Q1(), qh: Q1(), curl: 0, tap: 0 }; }

