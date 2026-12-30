import { B, Pose, Rig, between, clamp, rot } from './motion';
/** What hangs on a body comes a little later than the body itself. Upper arms, forearms and (in the air) the legs carry a weight on a spring each: the pose says where they should be,
 *  their own swing, the wind of a jump and every start, stop and turn say where they are. So nothing freezes in the middle of a move, and every stop swings out. */
interface Part { bone: number; /** swings per second */ f: number; /** how far it may be away from its pose, radians */ far: number; leg: boolean; /** a hinge: never bends the wrong way */ hinge: boolean }
const PARTS: Part[] = [{ bone: B.armL, f: 4.4, far: .60, leg: false, hinge: false }, { bone: B.foreL, f: 5.6, far: .75, leg: false, hinge: true }, { bone: B.armR, f: 4.4, far: .60, leg: false, hinge: false }, { bone: B.foreR, f: 5.6, far: .75, leg: false, hinge: true },
  { bone: B.thighL, f: 4.6, far: .30, leg: true, hinge: false }, { bone: B.calfL, f: 4.8, far: .60, leg: true, hinge: true }, { bone: B.thighR, f: 4.6, far: .30, leg: true, hinge: false }, { bone: B.calfR, f: 4.8, far: .60, leg: true, hinge: true }];
const q = [0, 0, 0, 1], c = [0, 0, 0], T = [0, 0, 0], Y = [0, 0, 0, 1];
export class Loose {
  private s = PARTS.map(() => ({ x: [0, 0, 0], v: [0, 0, 0], on: false }));
  reset() { for (const s of this.s) s.on = false; }
  /** All directions belong to the model: to his left, up, ahead. push: acceleration he feels, wind: his speed through the air, turn: radians he has turned since the last picture, arms and legs: how loose they are, 0..1 */
  step(rig: Rig, P: Pose, dt: number, push: number[], wind: number[], turn: number, arms: number, legs: number) {
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, p = rig.p; Y[1] = Math.sin(-turn * .35); Y[3] = Math.cos(turn * .35);
    PARTS.forEach((A, k) => {
      const i = A.bone, a = i * 3, s = this.s[k], w = A.leg ? legs : arms; let dx = p[a + 3] - p[a], dy = p[a + 4] - p[a + 1], dz = p[a + 5] - p[a + 2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; const { x, v } = s;
      if (!s.on) { s.on = true; x[0] = dx; x[1] = dy; x[2] = dz; v.fill(0); return; }
      rot(Y, 0, x[0], x[1], x[2], x); rot(Y, 0, v[0], v[1], v[2], v);
      const o = A.f * Math.PI * 2, o2 = o * o, z = 2 * .42 * o; for (let j = 0; j < 3; j++) T[j] = -push[j] * 6.2 - wind[j] * (A.leg ? 9 : wind[j] < 0 ? 8 : 13);
      for (let m = 0; m < n; m++) { v[0] += ((dx - x[0]) * o2 - v[0] * z + T[0]) * h; v[1] += ((dy - x[1]) * o2 - v[1] * z + T[1]) * h; v[2] += ((dz - x[2]) * o2 - v[2] * z + T[2]) * h; for (let j = 0; j < 3; j++) x[j] += v[j] * h; }
      { const ex = x[0] - dx, ey = x[1] - dy, ez = x[2] - dz, e = Math.hypot(ex, ey, ez); if (e > A.far) { const r = A.far / e; x[0] = dx + ex * r; x[1] = dy + ey * r; x[2] = dz + ez * r; const out = (v[0] * ex + v[1] * ey + v[2] * ez) / e; if (out > 0) { v[0] -= ex / e * out; v[1] -= ey / e * out; v[2] -= ez / e * out; } } }
      if (w <= .001) return; let g = w;
      // an elbow or knee that is nearly straight cannot give way to the wrong side
      if (A.hinge) { const b = a - 3; let ux = p[a] - p[b], uy = p[a + 1] - p[b + 1], uz = p[a + 2] - p[b + 2]; const m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m; const now = ux * dx + uy * dy + uz * dz, then = (ux * x[0] + uy * x[1] + uz * x[2]) / (Math.hypot(x[0], x[1], x[2]) || 1); if (then > now) g *= clamp((1 - now) / .12, 0, 1); }
      c[0] = dx + (x[0] - dx) * g; c[1] = dy + (x[1] - dy) * g; c[2] = dz + (x[2] - dz) * g; const m = Math.hypot(c[0], c[1], c[2]) || 1; between(dx, dy, dz, c[0] / m, c[1] / m, c[2] / m, q); rig.turn(P, i, q); rig.fkFrom(P, i);
    });
  }
}
