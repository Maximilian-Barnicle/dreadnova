import { Clip, Rig, axis, clamp, euler, qmul, rot, B } from './motion';
import { Builder, K, Vec, other } from './keys';
/** The run and the sprint of the hero. The timing of arms, back and hips comes from recordings of real runners (CMU 104_48 and 127_06, both halves of the step averaged),
 *  the size of the swings is drawn larger, because the player sees him small and from behind. The legs are built from the angles of thigh and knee in real sprints.
 *  Phase u: 0 = the left foot comes down, .5 = the right one. All tables belong to the left side; the right side does the same half a cycle later. */
export interface Gait {
  /** metres of a whole cycle (two steps), and the part of it in which a foot stands */ stride: number; duty: number;
  /** hips over the floor in the middle, how far they rise and sink around it, how far they swing over the standing foot */ y: number; bob: number; sway: number;
  /** hips: leaning ahead, turning with the leg, dropping on the free side; back: leaning ahead, turning against the hips */ lean: number; yaw: number; roll: number; back: number; turn: number; head: number;
  /** where the ball of the foot comes down, seen from the hips */ land: number;
  /** thigh ahead (+) and knee bent, in degrees, at parts of the cycle after the foot has left the ground */ swing: [number, number, number][];
  /** swing of the arms: how much larger than recorded, and the middle of it: out, up, ahead */ arm: [number, number, number, number, number, number]; /** shoulders */ sh: number; /** elbows away from the body */ elbow: number; /** knees to the inside (-) or outside */ knee?: number; /** the shoulder that goes back also goes up */ rock?: number;
}
const AHEAD = [-.12, .07, .33, .49, .53, .52, .48, .44, .39, .31, .16, -.01, -.15, -.23, -.25, -.22], UP = [-.67, -.71, -.66, -.52, -.39, -.30, -.29, -.34, -.45, -.60, -.73, -.76, -.73, -.68, -.64, -.64], OUT = [.17, .12, .02, -.05, -.08, -.08, -.08, -.10, -.11, -.10, -.04, .03, .10, .16, .19, .19], ELBOW = [-.38, -.24, -.18, -.16, -.15, -.10, -.04, -.03, -.07, -.17, -.30, -.42, -.52, -.60, -.62, -.53], WRIST = [.15, .14, .15, .18, .20, .21, .22, .21, .17, .13, .11, .12, .15, .17, .19, .18], SHF = [-.16, -.12, -.05, .01, .04, .05, .04, .01, -.02, -.05, -.10, -.13, -.16, -.17, -.17, -.17], SHU = [.04, .02, 0, 0, 0, 0, 0, 0, 0, 0, 0, .02, .04, .06, .07, .06];
const TAU = Math.PI * 2, wave = (u: number, at: number) => Math.cos(TAU * (u - at)), D2R = Math.PI / 180;
/** a table of 16 values as a smooth closed curve */
const tab = (t: number[], u: number) => { const f = (u - Math.floor(u)) * 16, i = Math.floor(f), k = f - i, p = (j: number) => t[(i + j + 16) % 16], a = p(-1), b = p(0), c = p(1), d = p(2); return b + .5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a))); };
const mean = (t: number[]) => t.reduce((a, b) => a + b) / t.length;
/** closed curve through points at uneven places */
function ring(P: number[][], u: number, o: number[]) {
  const m = P.length; u -= Math.floor(u); let i = m - 1; for (let j = 0; j < m; j++) if (P[j][0] <= u) i = j; const at = (j: number): [number, number[]] => { const n = Math.floor(j / m); return [P[j - n * m][0] + n, P[j - n * m]]; }, [a, A] = at(i), [b, C] = at(i + 1), [p, Q] = at(i - 1), [q, R] = at(i + 2), h = b - a, x = (u - a) / h, x2 = x * x, x3 = x2 * x;
  for (let k = 1; k < A.length; k++) { const s = (C[k] - A[k]) / h, s0 = (A[k] - Q[k]) / (a - p), s1 = (R[k] - C[k]) / (q - b), t = (l: number, r: number, hl: number, hr: number) => { const g = (l * hr + r * hl) / (hl + hr); return l * r <= 0 ? g * .35 : clamp(g, -3 * Math.min(Math.abs(l), Math.abs(r)), 3 * Math.min(Math.abs(l), Math.abs(r))); }; o[k - 1] = (2 * x3 - 3 * x2 + 1) * A[k] + (x3 - 2 * x2 + x) * h * t(s0, s, a - p, h) + (3 * x2 - 2 * x3) * C[k] + (x3 - x2) * h * t(s, s1, h, q - b); } return o;
}

export function gait(b: Builder, name: string, g: Gait, n = 32): Clip {
  const rig = b.rig, E = [0, 0, 0, 1], v = [0, 0, 0], D = g.duty; rig.fk(rig.rest); const p = rig.p, T = B.thighL * 3, F = T + 6, X = T + 9, hip = [p[T] - p[0], p[T + 1] - p[1], p[T + 2] - p[2]], ball = [0, -p[F + 1], p[X + 2] - p[F + 2] + .02], heel = [0, -p[F + 1], -.065], l1 = Math.hypot(p[T + 3] - p[T], p[T + 4] - p[T + 1], p[T + 5] - p[T + 2]), l2 = Math.hypot(p[F] - p[T + 3], p[F + 1] - p[T + 4], p[F + 2] - p[T + 5]);
  /** hips and back; everything here is the same for both sides, half a cycle apart */
  const trunk = (u: number, k: Vec) => {
    const w = 2 * TAU * (u - .10), r = g.roll * wave(u, .19); k[0] = g.sway * wave(u, .16); k[1] = g.y - g.bob * (Math.cos(w) + .16 * Math.cos(2 * w)); k[2] = -.02 + .012 * Math.cos(w + 1.2);
    k[3] = g.lean + .025 * Math.cos(w - .6); k[4] = g.yaw * wave(u, .40); k[5] = r; k[6] = g.back + .045 * Math.cos(w - .5); k[7] = g.turn * wave(u, -.08); k[8] = -r * .95 - .045 * wave(u, .14) - (g.rock ?? 0) * wave(u, -.08); k[9] = g.head - .03 * Math.cos(w - .3); k[10] = -.03 * wave(u, .4); k[11] = -.02 * wave(u, .2);
  }, joint = (u: number) => { const k = new Float64Array(K); trunk(u, k); euler(k[3], k[4], k[5], E); rot(E, 0, hip[0], hip[1], hip[2], v); return [k[1] + v[1], k[2] + v[2]]; };
  /** the standing foot: its ball stays where it is on the ground, the heel lifts in the second half */
  const toes = (u: number) => { const x = clamp((u / D - .42) / .58, 0, 1); return -.04 * (1 - clamp(u / D / .15, 0, 1)) + .98 * x * x * (1.55 - .55 * x); }, yawF = .10, stand = (u: number) => { const down = toes(u); euler(down, yawF, 0, E); rot(E, 0, ball[0], ball[1], ball[2], v); const bz = v[2], by = v[1]; rot(E, 0, heel[0], heel[1], heel[2], v); return { y: -Math.min(by, v[1]), z: g.land + ball[2] - g.stride * u - bz, down }; };
  // the same foot as angles of thigh and knee, so that the way through the air starts and ends with the right speed
  const angles = (u: number) => { const f = stand(u), h = joint(u), dy = h[0] - f.y, dz = f.z - h[1], l = Math.min(l1 + l2 - .002, Math.hypot(dy, dz)), kn = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - l * l) / (2 * l1 * l2), -1, 1)), a = Math.acos(clamp((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1)), th = Math.atan2(dz, dy) + a; return [u, th, kn, f.down - (kn - th)]; };
  const P: number[][] = []; for (const q of [0, .3, .55, .8, 1]) P.push(angles(D * q)); for (const [u, th, kn] of g.swing) P.push([u, th * D2R, kn * D2R, u < .45 ? .42 : u < .62 ? .30 : u < .8 ? .10 : -.06]);
  const Q = [0, 0, 0], leg = (u: number, k: Vec, at: number, body: number) => {
    u -= Math.floor(u); const air = u > D; let y, z, down; if (!air) ({ y, z, down } = stand(u)); else { ring(P, u, Q); const h = joint(u), th = Q[0], kn = Q[1], sh = th - kn; y = h[0] - l1 * Math.cos(th) - l2 * Math.cos(sh); z = h[1] + l1 * Math.sin(th) + l2 * Math.sin(sh); down = kn - th + Q[2]; }
    const s = air ? Math.sin(Math.PI * (u - D) / (1 - D)) : 0; euler(down, yawF, 0, E); rot(E, 0, ball[0], ball[1], ball[2], v); const by = v[1]; rot(E, 0, heel[0], heel[1], heel[2], v); k[at] = .078 + .035 * s; k[at + 1] = y + Math.min(by, v[1]); k[at + 2] = z; k[at + 3] = down; k[at + 4] = yawF; k[at + 5] = .02 + .05 * s + (g.knee ?? 0); void body;
  };
  const arm = (u: number, k: Vec, at: number, sh: number) => {
    const q = (t: number[], s: number, m: number) => m + (tab(t, u) - mean(t)) * s, a = g.arm; k[at] = q(OUT, a[0], a[1]); k[at + 1] = q(UP, a[2], a[3]); k[at + 2] = q(AHEAD, a[4], a[5]); k[at + 3] = tab(ELBOW, u) + g.elbow; k[at + 4] = tab(WRIST, u); k[at + 5] = .05; k[sh] = tab(SHU, u) * g.sh; k[sh + 1] = -.06 + (tab(SHF, u) + .07) * g.sh;
  };
  const keys: [number, Vec][] = []; for (let i = 0; i <= n; i++) { const u = i / n, k = new Float64Array(K); trunk(u, k); leg(u, k, 28, u); leg(u + .5, k, 34, u); arm(u, k, 16, 12); arm(u + .5, k, 22, 14); keys.push([u, k]); }
  const c = b.bake(name, keys, { loop: true, dur: 1, n }); c.speed = c.stride = g.stride; void axis; void qmul; void other; void (0 as unknown as Rig); return c;
}
export const RUN: Gait = { stride: 3.37, duty: .215, y: .895, bob: .050, sway: .040, lean: .17, yaw: .17, roll: .14, back: .15, turn: .54, head: .08, land: .16, swing: [[.265, -25, 36], [.35, -16, 76], [.46, 12, 112], [.56, 40, 110], [.67, 59, 86], [.78, 59, 50], [.88, 46, 23], [.95, 36, 15]], arm: [1.35, .11, 1.0, -.60, 1.22, .08], sh: 1.8, elbow: .16, rock: .07 };
export const SPRINT: Gait = { stride: 4.23, duty: .19, y: .880, bob: .048, sway: .038, lean: .32, yaw: .20, roll: .14, back: .22, turn: .62, head: .10, land: .18, swing: [[.24, -28, 38], [.32, -20, 82], [.43, 12, 124], [.54, 46, 118], [.66, 70, 92], [.77, 69, 54], [.87, 52, 24], [.94, 38, 14]], arm: [1.4, .13, 1.10, -.58, 1.28, .08], sh: 2.1, elbow: .16, rock: .10 };
