import { B, Clip, LEN, N, PARENT, Pose, Rig, axis, basis, clamp, euler, finish, lerp, pose, qmul, rot, sm } from './motion';
/** Moves built by hand from key poses. A key is written the way an animator thinks: where the hips are, how the back bends, where hands and feet go.
 *  Model space: +x is his left, +y up, +z ahead. Metres and radians. */
export interface Key {
  /** hips over the floor (0.935 standing), and their shift */ y?: number; x?: number; z?: number;
  /** hips, back (from hips to chest) and head (against the room, not the chest): [leans ahead, turns left, leans right] */ hip?: number[]; back?: number[]; head?: number[];
  /** shoulders [up, ahead] */ sl?: number[]; sr?: number[];
  /** hand seen from the shoulder in the frame of the chest, 1 = a whole arm away: [out, up, ahead, elbow swings out, wrist bends in, forearm twist] */ al?: number[]; ar?: number[];
  /** foot: [out from the middle, sole over the floor, ahead, toes down, toes out, knee out] */ ll?: number[]; lr?: number[];
}
/** the thick soles of the suit reach under the floor these poses are built on */ export const SOLE = -.036;
export const K = 40; export type Vec = Float64Array;
const STAND: Required<Key> = { y: .935, x: 0, z: 0, hip: [.02, 0, 0], back: [.03, 0, 0], head: [.02, 0, 0], sl: [0, 0], sr: [0, 0], al: [.20, -.93, .05, 0, 0, 0], ar: [.20, -.93, .05, 0, 0, 0], ll: [.11, 0, .03, 0, .14, .05], lr: [.11, 0, -.02, 0, .14, .05] };
export function key(k: Key, base: ArrayLike<number> | null = null): Vec {
  const o = new Float64Array(K); if (base) o.set(base); const s = (at: number, v: number[] | undefined, d: number[]) => { if (v) for (let i = 0; i < d.length; i++) o[at + i] = v[i] ?? (base ? base[at + i] : d[i]); else if (!base) for (let i = 0; i < d.length; i++) o[at + i] = d[i]; };
  s(0, k.x === undefined ? undefined : [k.x], [STAND.x]); s(1, k.y === undefined ? undefined : [k.y], [STAND.y]); s(2, k.z === undefined ? undefined : [k.z], [STAND.z]); s(3, k.hip, STAND.hip); s(6, k.back, STAND.back); s(9, k.head, STAND.head); s(12, k.sl, STAND.sl); s(14, k.sr, STAND.sr); s(16, k.al, STAND.al); s(22, k.ar, STAND.ar); s(28, k.ll, STAND.ll); s(34, k.lr, STAND.lr); return o;
}
/** left becomes right */
export function other(a: ArrayLike<number>, o = new Float64Array(K)): Vec { const s = Float64Array.from(a); o.set(s); o[0] = -s[0]; for (const i of [4, 5, 7, 8, 10, 11]) o[i] = -s[i]; for (let i = 0; i < 2; i++) { o[12 + i] = s[14 + i]; o[14 + i] = s[12 + i]; } for (let i = 0; i < 6; i++) { o[16 + i] = s[22 + i]; o[22 + i] = s[16 + i]; o[28 + i] = s[34 + i]; o[34 + i] = s[28 + i]; } return o; }
export function blend(a: ArrayLike<number>, b: ArrayLike<number>, k: number, o: Vec) { for (let i = 0; i < K; i++) o[i] = a[i] + (b[i] - a[i]) * k; return o; }

/** the numbers of a key become a pose */
export class Builder {
  /** every bone in the rest pose, in the model's space */ private g = new Float32Array(N * 4); private D = [0, 0, 0, 1]; private E = [0, 0, 0, 1]; private F = [0, 0, 0, 1]; private C = [0, 0, 0, 1]; private w = [0, 0, 0, 1]; private v = [0, 0, 0]; private n = [0, 0, 0]; private heel: number[]; private ball: number[];
  constructor(public rig: Rig) { rig.fk(rig.rest); this.g.set(rig.q); const p = rig.p, a = B.footL * 3, b = B.ballL * 3; this.heel = [0, -p[a + 1], -.065]; this.ball = [0, -p[a + 1], p[b + 2] - p[a + 2] + .02]; }
  private put(o: Pose, i: number, d: ArrayLike<number>) { qmul(d, 0, this.g, i * 4, this.w, 0); this.rig.set(o, i, this.w); }
  solve(k: ArrayLike<number>, o: Pose) {
    const { rig, D, E, F, C, v, n } = this, p = rig.p, q = rig.q; o.set(rig.rest); euler(k[3], k[4], k[5], D); this.put(o, 0, D); o[N * 4] = k[0]; o[N * 4 + 1] = -k[2]; o[N * 4 + 2] = k[1];
    // back in three equal parts, then neck and head: the head keeps its own direction in the room
    for (let i = 1; i < 4; i++) { euler(k[6] * i / 3, k[7] * i / 3, k[8] * i / 3, E); qmul(D, 0, E, 0, F, 0); this.put(o, i, F); } for (let i = 0; i < 4; i++) C[i] = F[i];
    euler(k[9], k[10], k[11], E); { let d = 0; for (let i = 0; i < 4; i++) d += E[i] * C[i]; const s = d < 0 ? -1 : 1; let l = 0; for (let i = 0; i < 4; i++) { F[i] = E[i] * .45 * s + C[i] * .55; l += F[i] * F[i]; } l = 1 / Math.sqrt(l); for (let i = 0; i < 4; i++) F[i] *= l; } this.put(o, B.neck, F); this.put(o, B.head, E);
    for (const s of [0, 1]) { const S = s ? -1 : 1, up = k[12 + s * 2], fw = k[13 + s * 2]; axis(0, 0, 1, up * S, E); qmul(C, 0, E, 0, F, 0); axis(0, 1, 0, -fw * S, E); qmul(F, 0, E, 0, D, 0); this.put(o, s ? B.claR : B.claL, D); }
    rig.fk(o);
    for (const s of [0, 1]) { // arms
      const S = s ? -1 : 1, a = 16 + s * 6, i = s ? B.armR : B.armL; let x = k[a], y = k[a + 1], z = k[a + 2]; const l = Math.hypot(x, y, z) || 1e-3, m = Math.min(l, .995) / l; x *= m; y *= m; z *= m; rot(C, 0, x * S * rig.arm, y * rig.arm, z * rig.arm, v); rot(C, 0, .45 * S, -.75, -.5, n);
      this.limb(o, i, p[i * 3] + v[0], p[i * 3 + 1] + v[1], p[i * 3 + 2] + v[2], n, k[a + 3] * S); const h = i + 2; axis(0, 1, 0, k[a + 5] * S, E); axis(1, 0, 0, k[a + 4], F); qmul(E, 0, F, 0, D, 0); qmul(rig.rest, h * 4, D, 0, o, h * 4);
    }
    for (const s of [0, 1]) { // legs
      const S = s ? -1 : 1, a = 28 + s * 6, i = s ? B.thighR : B.thighL, yaw = k[a + 4] * S, down = k[a + 3]; euler(down, yaw, 0, E); rot(E, 0, this.heel[0], this.heel[1], this.heel[2], v); const h = v[1]; rot(E, 0, this.ball[0], this.ball[1], this.ball[2], v); const y = k[a + 1] - Math.min(h, v[1]);
      const c = yaw + k[a + 5] * S, hp = k[3] * .85, kz = Math.cos(c); n[0] = Math.sin(c); n[1] = .25 * Math.cos(hp) - kz * Math.sin(hp); n[2] = kz * Math.cos(hp) + .25 * Math.sin(hp); this.limb(o, i, k[a] * S, y, k[a + 2], n, 0); for (let j = 0; j < 4; j++) D[j] = E[j]; this.put(o, i + 2, D); euler(down - clamp(down, 0, .9) * (1 - sm(0, .10, k[a + 1])), yaw, 0, F); this.put(o, i + 3, F);
    } void q; return o;
  }
  /** the other way round: a pose becomes the numbers of a key, so that a recording can be changed the way an animator thinks */
  read(a: Pose, k: Vec = new Float64Array(K)): Vec {
    const { rig, D, E, F, C, v } = this, p = rig.p, q = rig.q, g = this.g, turned = (i: number, o: number[]) => { const r = [-g[i * 4], -g[i * 4 + 1], -g[i * 4 + 2], g[i * 4 + 3]]; qmul(q, i * 4, r, 0, o, 0); }, back = (x: number[], y: number[], o: number[]) => { qmul([-x[0], -x[1], -x[2], x[3]], 0, y, 0, o, 0); };
    const angles = (r: number[], at: number) => { rot(r, 0, 0, 0, 1, v); const yaw = Math.atan2(v[0], v[2]), pitch = -Math.asin(clamp(v[1], -1, 1)); euler(pitch, yaw, 0, E); back(E, r, F); k[at] = pitch; k[at + 1] = yaw; k[at + 2] = 2 * Math.atan2(F[2], F[3]); for (const i of [at, at + 1, at + 2]) k[i] -= Math.round(k[i] / Math.PI / 2) * Math.PI * 2; };
    rig.fk(a); k[0] = a[N * 4]; k[2] = -a[N * 4 + 1]; k[1] = a[N * 4 + 2]; turned(0, D); angles([...D], 3); turned(B.spine3, C); const c = [...C]; { const r = [0, 0, 0, 1]; back(D, c, r); angles(r, 6); } { const r = [0, 0, 0, 1]; turned(B.head, r); angles(r, 9); }
    for (const s of [0, 1]) {
      const S = s ? -1 : 1, r = [0, 0, 0, 1], t = [0, 0, 0, 1]; turned(s ? B.claR : B.claL, r); back(c, r, t); rot(t, 0, 1, 0, 0, v); k[12 + s * 2] = Math.atan2(v[1], v[0]) * S; k[13 + s * 2] = Math.asin(clamp(v[2], -1, 1)) * S;
      const i = s ? B.armR : B.armL, at = 16 + s * 6, A = i * 3, W = A + 6, inv = [-c[0], -c[1], -c[2], c[3]]; rot(inv, 0, p[W] - p[A], p[W + 1] - p[A + 1], p[W + 2] - p[A + 2], v); k[at] = v[0] * S / rig.arm; k[at + 1] = v[1] / rig.arm; k[at + 2] = v[2] / rig.arm;
      // how far the elbow is turned away from where the builder would put it
      { const d = [p[W] - p[A], p[W + 1] - p[A + 1], p[W + 2] - p[A + 2]], l = Math.hypot(d[0], d[1], d[2]) || 1, e = [p[A + 3] - p[A], p[A + 4] - p[A + 1], p[A + 5] - p[A + 2]], n = [0, 0, 0]; for (let j = 0; j < 3; j++) d[j] /= l; rot(c, 0, .45 * S, -.75, -.5, n); const flat = (x: number[]) => { const m = x[0] * d[0] + x[1] * d[1] + x[2] * d[2]; for (let j = 0; j < 3; j++) x[j] -= d[j] * m; const z = Math.hypot(x[0], x[1], x[2]) || 1; for (let j = 0; j < 3; j++) x[j] /= z; }; flat(e); flat(n); const cr = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]]; k[at + 3] = Math.atan2(cr[0] * d[0] + cr[1] * d[1] + cr[2] * d[2], n[0] * e[0] + n[1] * e[1] + n[2] * e[2]) * S; }
      { const h = i + 2, o = [0, 0, 0, 1]; qmul([-rig.rest[h * 4], -rig.rest[h * 4 + 1], -rig.rest[h * 4 + 2], rig.rest[h * 4 + 3]], 0, a, h * 4, o, 0); rot(o, 0, 0, 1, 0, v); k[at + 4] = Math.asin(clamp(v[2], -1, 1)) * (v[1] < 0 ? -1 : 1); axis(1, 0, 0, k[at + 4], E); qmul(o, 0, [-E[0], -E[1], -E[2], E[3]], 0, F, 0); k[at + 5] = 2 * Math.atan2(F[1], F[3]) * S; k[at + 5] -= Math.round(k[at + 5] / Math.PI / 2) * Math.PI * 2; }
    }
    for (const s of [0, 1]) {
      const S = s ? -1 : 1, i = s ? B.thighR : B.thighL, at = 28 + s * 6, W = (i + 2) * 3, r = [0, 0, 0, 1]; turned(i + 2, r); rot(r, 0, 0, 0, 1, v); let yaw = Math.atan2(v[0], v[2]), down = -Math.asin(clamp(v[1], -1, 1)); rot(r, 0, 0, 1, 0, v); if (v[1] < 0) { /* the sole looks up behind him */ down = Math.PI - down; yaw += Math.PI; } yaw -= Math.round(yaw / Math.PI / 2) * Math.PI * 2; euler(down, yaw, 0, E); rot(E, 0, this.heel[0], this.heel[1], this.heel[2], v); const h = v[1]; rot(E, 0, this.ball[0], this.ball[1], this.ball[2], v);
      k[at] = p[W] * S; k[at + 1] = p[W + 1] + Math.min(h, v[1]); k[at + 2] = p[W + 2]; k[at + 3] = down; k[at + 4] = yaw * S;
      // side of the knee: the angle of the pole that would put it where it is
      { const A = i * 3, d = [p[W] - p[A], p[W + 1] - p[A + 1], p[W + 2] - p[A + 2]], l = Math.hypot(d[0], d[1], d[2]) || 1, e = [p[A + 3] - p[A], p[A + 4] - p[A + 1], p[A + 5] - p[A + 2]]; for (let j = 0; j < 3; j++) d[j] /= l; const flat = (x: number[]) => { const m = x[0] * d[0] + x[1] * d[1] + x[2] * d[2]; for (let j = 0; j < 3; j++) x[j] -= d[j] * m; const z = Math.hypot(x[0], x[1], x[2]) || 1; for (let j = 0; j < 3; j++) x[j] /= z; return x; }; flat(e); let best = -2, c0 = 0; const hp = k[3] * .85; for (let u = -1.6; u <= 1.6; u += .04) { const kz = Math.cos(u), n = flat([Math.sin(u), .25 * Math.cos(hp) - kz * Math.sin(hp), kz * Math.cos(hp) + .25 * Math.sin(hp)]), m = n[0] * e[0] + n[1] * e[1] + n[2] * e[2]; if (m > best) { best = m; c0 = u; } } k[at + 5] = (c0 - yaw) * S; }
    }
    return k;
  }
  /** two bones to a point; the bend lies in the plane of the pole, and the hinge is a real hinge */
  private limb(o: Pose, i: number, x: number, y: number, z: number, n: number[], turn: number) {
    const { rig, w } = this, p = rig.p, f = rig.off, A = i * 3, E = A + 3, W = A + 6, l1 = Math.hypot(f[E], f[E + 1], f[E + 2]), l2 = Math.hypot(f[W], f[W + 1], f[W + 2]); let dx = x - p[A], dy = y - p[A + 1], dz = z - p[A + 2], l = Math.hypot(dx, dy, dz) || 1e-4; dx /= l; dy /= l; dz /= l; l = clamp(l, Math.abs(l1 - l2) + .08, (l1 + l2) * .999);
    if (turn) { axis(dx, dy, dz, turn, w); rot(w, 0, n[0], n[1], n[2], n); } let d = n[0] * dx + n[1] * dy + n[2] * dz, a = n[0] - dx * d, b = n[1] - dy * d, c = n[2] - dz * d, m = Math.hypot(a, b, c); if (m < 1e-3) { a = 0; b = -dz; c = dy; m = Math.hypot(b, c) || 1; } a /= m; b /= m; c /= m;
    const k = clamp((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1), s = Math.sqrt(1 - k * k), ux = dx * k + a * s, uy = dy * k + b * s, uz = dz * k + c * s, X = b * dz - c * dy, Y = c * dx - a * dz, Z = a * dy - b * dx;
    basis(X, Y, Z, ux, uy, uz, w); rig.set(o, i, w); const ex = p[A] + ux * l1, ey = p[A + 1] + uy * l1, ez = p[A + 2] + uz * l1; let lx = p[A] + dx * l - ex, ly = p[A + 1] + dy * l - ey, lz = p[A + 2] + dz * l - ez; m = Math.hypot(lx, ly, lz) || 1; lx /= m; ly /= m; lz /= m; basis(X, Y, Z, lx, ly, lz, w); rig.set(o, i + 1, w);
  }
  /** keys at times become a clip; the way between them is a smooth curve through all of them */
  bake(name: string, keys: [number, Vec][], o: { loop?: boolean; dur?: number; n?: number; marks?: Record<string, number>; /** changes the numbers of every picture (t in the time of the keys) */ then?: (v: Vec, t: number) => void } = {}): Clip {
    const T = keys[keys.length - 1][0], n = o.n ?? 48, data = new Float32Array(n * LEN), v = new Float64Array(K), ps = pose(), dur = o.dur ?? T; for (let f = 0; f < n; f++) { curve(keys, f / (o.loop ? n : n - 1) * T, v, !!o.loop); o.then?.(v, f / (o.loop ? n : n - 1) * T); data.set(this.solve(v, ps), f * LEN); }
    return finish(this.rig, { name, n, fps: (o.loop ? n : n - 1) / dur, dur, loop: !!o.loop, speed: 0, stride: 0, marks: o.marks ?? {}, foot: new Float32Array(n * 2), data }, SOLE);
  }
}
/** the value of the curve through the keys at time t (a loop's last key equals its first) */
export function curve(keys: [number, Vec][], t: number, o: Vec, loop = false) {
  const m = keys.length; let i = 0; while (i < m - 2 && t > keys[i + 1][0]) i++; const [a, A] = keys[i], [b, C] = keys[i + 1], h = b - a, u = clamp((t - a) / h, 0, 1), T = keys[m - 1][0], P = i > 0 ? keys[i - 1] : loop ? [keys[m - 2][0] - T, keys[m - 2][1]] as [number, Vec] : null, Q = i < m - 2 ? keys[i + 2] : loop ? [keys[1][0] + T, keys[1][1]] as [number, Vec] : null, u2 = u * u, u3 = u2 * u;
  for (let k = 0; k < K; k++) { const s = (C[k] - A[k]) / h, sp = P ? (A[k] - P[1][k]) / (a - P[0]) : s, sn = Q ? (Q[1][k] - C[k]) / (Q[0] - b) : s, m0 = P ? tangent(sp, s, a - P[0], h) : Q || loop ? s : 0, m1 = Q ? tangent(s, sn, h, Q[0] - b) : s; o[k] = (2 * u3 - 3 * u2 + 1) * A[k] + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * C[k] + (u3 - u2) * h * m1; } return o;
}
/** no overshoot at a turning point, full flow otherwise */
function tangent(a: number, b: number, ha: number, hb: number) { if (a * b <= 0) return 0; const m = (a * hb + b * ha) / (ha + hb), lim = 3 * Math.min(Math.abs(a), Math.abs(b)); return clamp(m, -lim, lim); }
void PARENT; void lerp;
