import type { AnimationClip, Object3D, Bone } from 'three/webgpu';
/** Poses as plain numbers: 22 local rotations (x y z w) and the place of the pelvis. Sampling, mirroring, blending, limbs and soft transitions. No three.js objects at run time. */
export const NAMES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'];
export const B = { pelvis: 0, spine1: 1, spine2: 2, spine3: 3, neck: 4, head: 5, claL: 6, armL: 7, foreL: 8, handL: 9, claR: 10, armR: 11, foreR: 12, handR: 13, thighL: 14, calfL: 15, footL: 16, ballL: 17, thighR: 18, calfR: 19, footR: 20, ballR: 21 };
export const N = 22, PP = N * 4, LEN = PP + 3;
export const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
const SWAP = [0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 6, 7, 8, 9, 18, 19, 20, 21, 14, 15, 16, 17], R0 = [-Math.SQRT1_2, 0, 0, Math.SQRT1_2];
export type Pose = Float32Array; export const pose = (): Pose => { const p = new Float32Array(LEN); for (let i = 0; i < N; i++) p[i * 4 + 3] = 1; return p; };
export type V = [number, number, number]; type A = Float32Array | number[];

export const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, lerp = (a: number, b: number, k: number) => a + (b - a) * k, sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** a value that follows its goal and never jumps; h = seconds until half the way is done */
export const damp = (h: number, dt: number) => 1 - Math.exp(-.6931 * dt / Math.max(1e-4, h));
/** spring with weight: swings a little when d < 1. State is [value, speed] */
export function spring(s: number[], to: number, w: number, d: number, dt: number) { const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { s[1] += ((to - s[0]) * w * w - 2 * d * w * s[1]) * h; s[0] += s[1] * h; } return s[0]; }

/** the same without overshoot: starts and ends softly, h = seconds until half the way is done. State is [value, speed] */
export function ease(s: number[], to: number, h: number, dt: number) { const y = 1.6783 / h, a = s[0] - to, b = s[1] + a * y, e = Math.exp(-y * dt); s[0] = e * (a + b * dt) + to; s[1] = e * (s[1] - b * y * dt); return s[0]; }

export function qmul(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, o: A, k: number) { const x = a[i], y = a[i + 1], z = a[i + 2], w = a[i + 3], X = b[j], Y = b[j + 1], Z = b[j + 2], W = b[j + 3]; o[k] = w * X + x * W + y * Z - z * Y; o[k + 1] = w * Y - x * Z + y * W + z * X; o[k + 2] = w * Z + x * Y - y * X + z * W; o[k + 3] = w * W - x * X - y * Y - z * Z; }
/** inverse(a) * b */ export function qinv(a: A, i: number, b: A, j: number, o: A, k: number) { const x = -a[i], y = -a[i + 1], z = -a[i + 2], w = a[i + 3], X = b[j], Y = b[j + 1], Z = b[j + 2], W = b[j + 3]; o[k] = w * X + x * W + y * Z - z * Y; o[k + 1] = w * Y - x * Z + y * W + z * X; o[k + 2] = w * Z + x * Y - y * X + z * W; o[k + 3] = w * W - x * X - y * Y - z * Z; }
export function rot(q: ArrayLike<number>, i: number, x: number, y: number, z: number, o: A, k = 0) { const a = q[i], b = q[i + 1], c = q[i + 2], w = q[i + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[k] = x + w * tx + b * tz - c * ty; o[k + 1] = y + w * ty + c * tx - a * tz; o[k + 2] = z + w * tz + a * ty - b * tx; }
export const unrot = (q: A, i: number, x: number, y: number, z: number, o: A, k = 0) => { U[0] = -q[i]; U[1] = -q[i + 1]; U[2] = -q[i + 2]; U[3] = q[i + 3]; rot(U, 0, x, y, z, o, k); }; const U = [0, 0, 0, 1];
export const axis = (x: number, y: number, z: number, a: number, o: number[] = [0, 0, 0, 1]) => { const s = Math.sin(a / 2); o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(a / 2); return o; };
/** yaw around y, then pitch around x, then roll around z */ export const euler = (pitch: number, yaw: number, roll: number, o: number[] = [0, 0, 0, 1]) => { axis(0, 1, 0, yaw, e1); axis(1, 0, 0, pitch, e2); qmul(e1, 0, e2, 0, e3, 0); axis(0, 0, 1, roll, e2); qmul(e3, 0, e2, 0, o, 0); return o; }; const e1 = [0, 0, 0, 1], e2 = [0, 0, 0, 1], e3 = [0, 0, 0, 1];
/** the shortest turn that brings direction a to direction b (both of length 1) */
export function between(ax: number, ay: number, az: number, bx: number, by: number, bz: number, o: number[]) { const d = ax * bx + ay * by + az * bz; if (d < -.9999) { let x = 0, y = -az, z = ay, l = Math.hypot(y, z); if (l < .01) { x = az; y = 0; z = -ax; l = Math.hypot(x, z); } o[0] = x / l; o[1] = y / l; o[2] = z / l; o[3] = 0; return; } const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, w = 1 + d, l = 1 / Math.hypot(x, y, z, w); o[0] = x * l; o[1] = y * l; o[2] = z * l; o[3] = w * l; }
/** a turn from its x and y axis */
export function basis(xx: number, xy: number, xz: number, yx: number, yy: number, yz: number, o: A, k = 0) {
  const zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx, t = xx + yy + zz; let x, y, z, w;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (yz - zy) / s; y = (zx - xz) / s; z = (xy - yx) / s; } else if (xx > yy && xx > zz) { const s = Math.sqrt(1 + xx - yy - zz) * 2; w = (yz - zy) / s; x = s / 4; y = (yx + xy) / s; z = (zx + xz) / s; } else if (yy > zz) { const s = Math.sqrt(1 + yy - xx - zz) * 2; w = (zx - xz) / s; x = (yx + xy) / s; y = s / 4; z = (zy + yz) / s; } else { const s = Math.sqrt(1 + zz - xx - yy) * 2; w = (xy - yx) / s; x = (zx + xz) / s; y = (zy + yz) / s; z = s / 4; }
  o[k] = x; o[k + 1] = y; o[k + 2] = z; o[k + 3] = w;
}

/** one recorded or built move */
export interface Clip { name: string; n: number; fps: number; dur: number; loop: boolean; speed: number; stride: number; marks: Record<string, number>; /** how firmly each foot stands, two numbers per frame */ foot: Float32Array; data: Float32Array }

/** a blended towards b */
export function mix(a: Pose, b: Pose, k: number, o: Pose) { if (k <= 0) { if (o !== a) o.set(a); return; } if (k >= 1) { if (o !== b) o.set(b); return; } for (let i = 0; i < PP; i += 4) nl(a, i, b, i, k, o, i); for (let i = PP; i < LEN; i++) o[i] = a[i] + (b[i] - a[i]) * k; }
function nl(a: A, i: number, b: A, j: number, k: number, o: A, m: number) { const s = a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -k : k, r = 1 - k, x = a[i] * r + b[j] * s, y = a[i + 1] * r + b[j + 1] * s, z = a[i + 2] * r + b[j + 2] * s, w = a[i + 3] * r + b[j + 3] * s, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); o[m] = x * l; o[m + 1] = y * l; o[m + 2] = z * l; o[m + 3] = w * l; }
/** the same, but every bone has its own share (mask), the pelvis position belongs to the pelvis */
export function mixMask(a: Pose, b: Pose, k: number, mask: ArrayLike<number>, o: Pose) { for (let i = 0; i < N; i++) nl(a, i * 4, b, i * 4, k * mask[i], o, i * 4); for (let i = PP; i < LEN; i++) o[i] = a[i] + (b[i] - a[i]) * k * mask[0]; }
/** puts the difference between b and ref on top of a */
export function layer(a: Pose, b: Pose, ref: Pose, k: number, o: Pose, mask?: ArrayLike<number>) { for (let i = 0; i < N; i++) { const m = mask ? k * mask[i] : k; if (m <= 0) { if (o !== a) for (let j = 0; j < 4; j++) o[i * 4 + j] = a[i * 4 + j]; continue; } qinv(ref, i * 4, b, i * 4, d1, 0); nl(ID, 0, d1, 0, m, d1, 0); qmul(a, i * 4, d1, 0, o, i * 4); } for (let i = PP; i < LEN; i++) o[i] = a[i] + (b[i] - ref[i]) * k * (mask ? mask[0] : 1); }
const ID = [0, 0, 0, 1], d1 = [0, 0, 0, 1], S1 = pose(), S2 = pose();
/** left becomes right */
export function flip(a: Pose, o: Pose) { const s = a === o ? (S2.set(a), S2) : a; for (let i = 0; i < N; i++) { const j = SWAP[i] * 4, k = i * 4; o[k] = s[j]; o[k + 1] = -s[j + 1]; o[k + 2] = -s[j + 2]; o[k + 3] = s[j + 3]; } o[PP] = -s[PP]; o[PP + 1] = s[PP + 1]; o[PP + 2] = s[PP + 2]; }
/** the pose at a time in seconds */
export function sample(c: Clip, t: number, o: Pose, mirror = false) {
  let f = t * c.fps; if (c.loop) { f %= c.n; if (f < 0) f += c.n; } else f = clamp(f, 0, c.n - 1); const a = Math.floor(f), b = c.loop ? (a + 1) % c.n : Math.min(c.n - 1, a + 1), k = f - a, D = c.data, p = a * LEN, q = b * LEN;
  for (let i = 0; i < PP; i += 4) nl(D, p + i, D, q + i, k, o, i); for (let i = PP; i < LEN; i++) o[i] = D[p + i] + (D[q + i] - D[p + i]) * k; if (mirror) flip(o, o);
}
/** how firmly the feet stand at that time: [left, right] */
export function standing(c: Clip, t: number, o: number[], mirror = false) { let f = t * c.fps; if (c.loop) { f %= c.n; if (f < 0) f += c.n; } else f = clamp(f, 0, c.n - 1); const a = Math.floor(f), b = c.loop ? (a + 1) % c.n : Math.min(c.n - 1, a + 1), k = f - a, F = c.foot, l = lerp(F[a * 2], F[b * 2], k), r = lerp(F[a * 2 + 1], F[b * 2 + 1], k); o[0] = mirror ? r : l; o[1] = mirror ? l : r; }

/** The skeleton: lengths of the bones, where every bone is in the model's space, and limbs that reach for a point. */
export class Rig {
  off = new Float32Array(N * 3); rest = pose(); /** rotation and place of every bone in the model's space */ q = new Float32Array(N * 4); p = new Float32Array(N * 3); /** height of the ankle over the sole, and of the pelvis over the floor */ ankle = .09; hip = .949; arm = .495; leg = .888;
  constructor(model: Object3D) { NAMES.forEach((n, i) => { const b = model.getObjectByName(n) as Bone; this.off.set([b.position.x, b.position.y, b.position.z], i * 3); this.rest.set([b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w], i * 4); }); this.rest.set(this.off.subarray(0, 3), PP); this.fk(this.rest); this.ankle = this.p[B.footL * 3 + 1]; const l = (i: number) => Math.hypot(this.off[i * 3], this.off[i * 3 + 1], this.off[i * 3 + 2]); this.arm = l(B.foreL) + l(B.handL); this.leg = l(B.calfL) + l(B.footL); this.hip = this.rest[PP + 2]; this.soles(); }
  fk(a: Pose) {
    const q = this.q, p = this.p, f = this.off; qmul(R0, 0, a, 0, q, 0); rot(R0, 0, a[PP], a[PP + 1], a[PP + 2], p, 0);
    for (let i = 1; i < N; i++) { const j = PARENT[i]; qmul(q, j * 4, a, i * 4, q, i * 4); rot(q, j * 4, f[i * 3], f[i * 3 + 1], f[i * 3 + 2], t3, 0); p[i * 3] = p[j * 3] + t3[0]; p[i * 3 + 1] = p[j * 3 + 1] + t3[1]; p[i * 3 + 2] = p[j * 3 + 2] + t3[2]; }
  }
  /** turns a bone by a rotation given in the model's space (call fk after the last one) */
  turn(a: Pose, i: number, r: A) { qmul(r, 0, this.q, i * 4, t4, 0); this.set(a, i, t4); }
  /** gives a bone this rotation in the model's space */
  set(a: Pose, i: number, w: A) { const j = PARENT[i]; qinv(j < 0 ? R0 : this.q, j < 0 ? 0 : j * 4, w, 0, a, i * 4); for (let k = 0; k < 4; k++) this.q[i * 4 + k] = w[k]; }
  /** Bends a limb (i = thigh or upper arm) so that its end reaches the point. The bend keeps its plane unless a pole is given. Only small turns are added, so the character of the move stays. */
  reach(a: Pose, i: number, x: number, y: number, z: number, k = 1, pole?: ArrayLike<number>, stretch = .998) {
    if (k <= 0) return; const p = this.p, f = this.off, A = i * 3, E = A + 3, W = A + 6, l1 = Math.hypot(f[E], f[E + 1], f[E + 2]), l2 = Math.hypot(f[W], f[W + 1], f[W + 2]);
    x = lerp(p[W], x, k); y = lerp(p[W + 1], y, k); z = lerp(p[W + 2], z, k); let dx = x - p[A], dy = y - p[A + 1], dz = z - p[A + 2], l = Math.hypot(dx, dy, dz) || 1e-4; dx /= l; dy /= l; dz /= l; l = clamp(l, Math.abs(l1 - l2) + .06, (l1 + l2) * stretch);
    let nx, ny, nz; if (pole) { nx = pole[0]; ny = pole[1]; nz = pole[2]; } else { /* the knee stays on its side; when the leg is straight its hinge says where that is; the whole plane turns with the limb */ const cx = p[W] - p[A], cy = p[W + 1] - p[A + 1], cz = p[W + 2] - p[A + 2], cl = Math.hypot(cx, cy, cz) || 1; between(cx / cl, cy / cl, cz / cl, dx, dy, dz, t4); rot(this.q, i * 4, 0, 0, -.15, t3); rot(t4, 0, t3[0] + p[E] - p[A], t3[1] + p[E + 1] - p[A + 1], t3[2] + p[E + 2] - p[A + 2], t3); nx = t3[0]; ny = t3[1]; nz = t3[2]; }
    const d = nx * dx + ny * dy + nz * dz; nx -= dx * d; ny -= dy * d; nz -= dz * d; const m = Math.hypot(nx, ny, nz) || 1; nx /= m; ny /= m; nz /= m;
    const c = clamp((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1), s = Math.sqrt(1 - c * c), ex = dx * c + nx * s, ey = dy * c + ny * s, ez = dz * c + nz * s; // direction of the upper bone
    between((p[E] - p[A]) / l1, (p[E + 1] - p[A + 1]) / l1, (p[E + 2] - p[A + 2]) / l1, ex, ey, ez, t4b); this.turn(a, i, t4b); this.fkFrom(a, i + 1);
    const wx = p[A] + dx * l - p[E], wy = p[A + 1] + dy * l - p[E + 1], wz = p[A + 2] + dz * l - p[E + 2], wl = Math.hypot(wx, wy, wz) || 1, cx = p[W] - p[E], cy = p[W + 1] - p[E + 1], cz = p[W + 2] - p[E + 2], cl = Math.hypot(cx, cy, cz) || 1;
    between(cx / cl, cy / cl, cz / cl, wx / wl, wy / wl, wz / wl, t4b); this.turn(a, i + 1, t4b); this.fkFrom(a, i + 2);
  }
  /** Points of the shoe in the frame of the foot bone: under the heel, under the ball; [left, right] */ heel: number[][] = []; pad: number[][] = []; /** sole under ankle and under the ball joint, in the rest pose */ low = .122;
  soles() { this.fk(this.rest); const p = this.p, SOLE = -.036; for (const i of [B.footL, B.footR]) { const y = SOLE - p[i * 3 + 1], h = [0, 0, 0], b = [0, 0, 0]; unrot(this.q, i * 4, 0, y, -.048, h); unrot(this.q, i * 4, 0, y, p[i * 3 + 5] - p[i * 3 + 2] + .015, b); this.heel.push(h); this.pad.push(b); } this.low = p[B.footL * 3 + 1] - SOLE; }
  /** how high the lowest point of a sole is when the ankle is at this height and the foot is turned like that */
  tread(s: number, y: number, q: ArrayLike<number>, i: number) { const h = this.heel[s], b = this.pad[s]; rot(q, i, h[0], h[1], h[2], t5); const a = t5[1]; rot(q, i, b[0], b[1], b[2], t5); return y + Math.min(a, t5[1]); }
  /** a chain below a bone again: elbow, hand or knee, foot, toes */
  fkFrom(a: Pose, i: number) { const q = this.q, p = this.p, f = this.off, end = i >= B.thighL ? (i >= B.thighR ? B.ballR : B.ballL) : i >= B.claR ? B.handR : i >= B.claL ? B.handL : B.head; for (; i <= end; i++) { const j = PARENT[i]; rot(q, j * 4, f[i * 3], f[i * 3 + 1], f[i * 3 + 2], t3, 0); p[i * 3] = p[j * 3] + t3[0]; p[i * 3 + 1] = p[j * 3 + 1] + t3[1]; p[i * 3 + 2] = p[j * 3 + 2] + t3[2]; qmul(q, j * 4, a, i * 4, q, i * 4); } }
}
const t3 = [0, 0, 0], t4 = [0, 0, 0, 1], t4b = [0, 0, 0, 1], t5 = [0, 0, 0];

/** Soft transitions: when another move takes over, the difference to it dies out like a damped spring instead of mixing two running moves. Limbs keep their speed. */
export class Soft {
  private r = new Float32Array(N * 3 + 3); private v = new Float32Array(N * 3 + 3); private a = pose(); private b = pose(); private dt = 1 / 60; private h = .1; private left = 0; private seen = 0; /** what came out last */ out = pose();
  /** call when the source changes: h = seconds until half the difference is gone */
  cut(h: number) { this.h = h; this.left = -1; }
  reset(p: Pose) { this.out.set(p); this.a.set(p); this.b.set(p); this.r.fill(0); this.v.fill(0); this.left = 0; this.seen = 2; }
  step(now: Pose, dt: number) {
    const o = this.out, r = this.r, v = this.v; if (this.seen < 2) { this.seen++; this.a.set(now); this.b.set(now); o.set(now); return o; }
    if (this.left < 0) { // the last two pictures say where every joint was going
      for (let i = 0; i < N; i++) { qinv(now, i * 4, this.b, i * 4, q1, 0); logq(q1, w1); r[i * 3] = w1[0]; r[i * 3 + 1] = w1[1]; r[i * 3 + 2] = w1[2]; qinv(this.a, i * 4, this.b, i * 4, q1, 0); logq(q1, w1); for (let k = 0; k < 3; k++) v[i * 3 + k] = clamp(w1[k] / this.dt, -9, 9) * .55; }
      for (let k = 0; k < 3; k++) { r[N * 3 + k] = this.b[PP + k] - now[PP + k]; v[N * 3 + k] = clamp((this.b[PP + k] - this.a[PP + k]) / this.dt, -3, 3) * .55; } this.left = this.h * 9;
    }
    if (this.left > 0) {
      const y = 1.6783 / this.h, e = Math.exp(-y * dt); for (let k = 0; k < r.length; k++) { const j = v[k] + r[k] * y; r[k] = e * (r[k] + j * dt); v[k] = e * (v[k] - j * y * dt); } this.left -= dt;
      for (let i = 0; i < N; i++) { w1[0] = r[i * 3]; w1[1] = r[i * 3 + 1]; w1[2] = r[i * 3 + 2]; expq(w1, q1); qmul(now, i * 4, q1, 0, o, i * 4); } for (let k = 0; k < 3; k++) o[PP + k] = now[PP + k] + r[N * 3 + k];
    } else o.set(now);
    this.a.set(this.b); this.b.set(o); this.dt = Math.max(1 / 240, dt); return o;
  }
}
const q1 = [0, 0, 0, 1], w1 = [0, 0, 0];
function logq(q: number[], o: number[]) { let s = Math.hypot(q[0], q[1], q[2]); if (s < 1e-6) { o[0] = o[1] = o[2] = 0; return; } let a = 2 * Math.atan2(s, q[3]); if (a > Math.PI) a -= 2 * Math.PI; s = a / s; o[0] = q[0] * s; o[1] = q[1] * s; o[2] = q[2] * s; }
function expq(w: number[], o: number[]) { const a = Math.hypot(w[0], w[1], w[2]); if (a < 1e-6) { o[0] = o[1] = o[2] = 0; o[3] = 1; return; } const s = Math.sin(a / 2) / a; o[0] = w[0] * s; o[1] = w[1] * s; o[2] = w[2] * s; o[3] = Math.cos(a / 2); }

// ---- where moves come from
/** a hand-made animation out of the model file */
export function fromGltf(rig: Rig, anims: AnimationClip[], from: string, name: string, loop: boolean, a = 0, b = 1e9, floor = 0): Clip {
  const g = anims.find(x => x.name === from); if (!g) throw Error('no clip ' + from); const fps = 30, t1 = Math.min(b, g.duration), n = Math.max(2, Math.round((t1 - a) * fps) + (loop ? 0 : 1)), data = new Float32Array(n * LEN), it = NAMES.map(x => { const t = g.tracks.find(t => t.name === x + '.quaternion'); return t && (t as any).createInterpolant(new Float32Array(4)); }), pt = g.tracks.find(t => t.name === 'pelvis.position'), pi = pt && (pt as any).createInterpolant(new Float32Array(3));
  for (let f = 0; f < n; f++) { const t = Math.min(t1, a + (loop ? f / n * (t1 - a) : f / fps)); data.set(rig.rest, f * LEN); it.forEach((q, i) => { if (q) data.set(q.evaluate(t), f * LEN + i * 4); }); if (pi) data.set(pi.evaluate(t), f * LEN + PP); }
  return finish(rig, { name, n, fps: loop ? n / (t1 - a) : fps, dur: t1 - a, loop, speed: 0, stride: 0, marks: {}, foot: new Float32Array(n * 2), data }, floor);
}
/** the recordings as they come over the net (tools/moves.mjs), back into numbers frame after frame */
export function unpack(p: { list: any; of: (from: number, long: number) => ArrayBuffer }) {
  const { list } = p, lo = new Uint8Array(p.of(0, list.n)), hi = new Uint8Array(p.of(list.n, list.n)), W = 91;
  for (const c of Object.values<any>(list.clips)) { const d = c.data = new Int16Array(c.n * W); for (let k = 0, o = c.at; k < W; k++) for (let f = 0, v = 0; f < c.n; f++, o++) { const z = lo[o] | hi[o] << 8; d[f * W + k] = v = (v + (z & 1 ? -(z + 1 >> 1) : z >> 1)) << 16 >> 16; } }
  return list;
}
/** the file with the recordings of real people */
export function readClips(rig: Rig, j: any): Record<string, Clip> {
  const out: Record<string, Clip> = {}, order = NAMES.map(n => (j.bones as string[]).indexOf(n)); for (const [name, c] of Object.entries<any>(j.clips)) {
    const I = typeof c.data === 'string' ? new Int16Array(Uint8Array.from(atob(c.data), s => s.charCodeAt(0)).buffer) : c.data as Int16Array, data = new Float32Array(c.n * LEN); for (let f = 0; f < c.n; f++) { for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) data[f * LEN + i * 4 + k] = I[f * 91 + order[i] * 4 + k] / 32767; for (let k = 0; k < 3; k++) data[f * LEN + PP + k] = I[f * 91 + 88 + k] / 8192; }
    out[name] = finish(rig, { name, n: c.n, fps: j.fps, dur: (c.loop ? c.n : c.n - 1) / j.fps, loop: !!c.loop, speed: c.speed ?? 0, stride: c.stride ?? 0, marks: c.marks ?? {}, foot: new Float32Array(c.n * 2), data });
  } return out;
}
/** a piece of a clip, times in seconds, played so many times as fast */
export function part(c: Clip, name: string, a: number, b: number, rate = 1): Clip { const f0 = Math.round(a * c.fps), n = Math.min(c.n - f0, Math.round((b - a) * c.fps) + 1), fps = c.fps * rate; return { ...c, name, n, fps, dur: (n - 1) / fps, loop: false, marks: {}, data: c.data.slice(f0 * LEN, (f0 + n) * LEN), foot: c.foot.slice(f0 * 2, (f0 + n) * 2) }; }
/** Same sign for neighbouring rotations, and which foot stands when. floor = where the ground is in this clip; afterwards it is at 0 */
export function finish(rig: Rig, c: Clip, floor = 0) {
  const D = c.data; for (let f = 0; f < c.n; f++) { const o = f * LEN; D[o + PP + 2] -= floor; for (let i = 0; i < PP; i += 4) { const l = Math.hypot(D[o + i], D[o + i + 1], D[o + i + 2], D[o + i + 3]) || 1, s = (f && D[o + i] * D[o + i - LEN] + D[o + i + 1] * D[o + i + 1 - LEN] + D[o + i + 2] * D[o + i + 2 - LEN] + D[o + i + 3] * D[o + i + 3 - LEN] < 0 ? -1 : 1) / l; for (let k = 0; k < 4; k++) D[o + i + k] *= s; } rig.fk(D.subarray(o, o + LEN) as Pose); for (const s of [0, 1]) { const i = s ? B.footR : B.footL; c.foot[f * 2 + s] = 1 - sm(.012, .045, rig.tread(s, rig.p[i * 3 + 1], rig.q, i * 4)); } }
  return c;
}
/** Bends time so that the left foot comes down at phase 0 and the right one at phase 0.5. Returns the speed at which the standing foot does not slide. */
export function rephase(rig: Rig, c: Clip) {
  walks(rig, c); const n = c.n, z = (f: number, b: number) => { rig.fk(c.data.subarray(f * LEN, f * LEN + LEN) as Pose); return rig.p[b * 3 + 2]; }, down = (s: number) => { /* the moment the foot becomes firm, after its longest time in the air */ let best = 0, len = -1; for (let f = 0; f < n; f++) if (c.foot[f * 2 + s] >= .5 && c.foot[((f + n - 1) % n) * 2 + s] < .5) { let k = 1; while (k < n && c.foot[((f - 1 - k + n * 2) % n) * 2 + s] < .5) k++; if (k > len) { len = k; const a = c.foot[((f + n - 1) % n) * 2 + s], b = c.foot[f * 2 + s]; best = f - 1 + (.5 - a) / (b - a); } } return (best + n) % n; }, l = down(0), r = down(1);
  let sum = 0, cnt = 0; for (const [s, b] of [[0, B.ballL], [1, B.ballR]] as const) for (let f = 0; f < n; f++) { const g = (f + 1) % n; if (c.foot[f * 2 + s] > .9 && c.foot[g * 2 + s] > .9) { sum += (z(f, b) - z(g, b)) * c.fps; cnt++; } } c.speed = cnt ? sum / cnt : 0; c.stride = c.speed * c.dur;
  const half = (r - l + n) % n, src = new Float32Array(c.data), old: Clip = { ...c, data: src }, tmp = pose(); for (let f = 0; f < n; f++) { const u = f / n, t = u < .5 ? l + half * u * 2 : l + half + (n - half) * (u - .5) * 2; sample(old, t / c.fps, tmp); c.data.set(tmp, f * LEN); } finish(rig, c); walks(rig, c); return c;
}
/** in a walk or run a foot stands only while it also goes back with the ground, not when it swings ahead close above it */
function walks(rig: Rig, c: Clip) {
  const n = c.n, z = [0, 1].map(() => new Float32Array(n)); for (let f = 0; f < n; f++) { rig.fk(c.data.subarray(f * LEN, f * LEN + LEN) as Pose); z[0][f] = rig.p[B.ballL * 3 + 2]; z[1][f] = rig.p[B.ballR * 3 + 2]; }
  const v = z.map(a => a.map((_, f) => (a[(f + 1) % n] - a[(f + n - 1) % n]) * .5 * c.fps)), back: number[] = []; for (const s of [0, 1]) for (let f = 0; f < n; f++) if (c.foot[f * 2 + s] > .9 && v[s][f] < 0) back.push(-v[s][f]); back.sort((a, b) => a - b); const S = back[Math.floor(back.length * .6)] || 1; for (const s of [0, 1]) for (let f = 0; f < n; f++) c.foot[f * 2 + s] *= sm(.2, .6, -v[s][f] / S);
}
/** how long each foot stands in a cycle that starts with the left one coming down (parts of the cycle) */
export function duty(c: Clip) { return [0, 1].map(s => { const at = s ? c.n >> 1 : 0; let k = 1; while (k < c.n && c.foot[((at + k) % c.n) * 2 + s] >= .5) k++; const a = c.foot[((at + k - 1) % c.n) * 2 + s], b = c.foot[((at + k) % c.n) * 2 + s]; return clamp((k - 1 + (a - .5) / Math.max(.01, a - b)) / c.n, .08, .9); }); }
/** only some bones of a clip */
export function bones(c: Clip, t: number, i0: number, i1: number, o: Pose) { let f = t * c.fps; f %= c.n; if (f < 0) f += c.n; const a = Math.floor(f) % c.n, b = (a + 1) % c.n, k = f - Math.floor(f); for (let i = i0 * 4; i < i1 * 4; i += 4) nl(c.data, a * LEN + i, c.data, b * LEN + i, k, o, i); }
/** the pose goes into the skeleton of the model */
export function wear(p: Pose, bones: Bone[]) { for (let i = 0; i < N; i++) bones[i].quaternion.set(p[i * 4], p[i * 4 + 1], p[i * 4 + 2], p[i * 4 + 3]); bones[0].position.set(p[PP], p[PP + 1], p[PP + 2]); }
