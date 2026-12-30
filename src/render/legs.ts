import * as THREE from 'three/webgpu';
import type { Player } from '../sim/player';
import type { KickKind } from '../sim/world';
import { clamp, sm, spring } from './motion';
const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion();
/** seconds; the hip and the ankle as his eyes see them (outwards, up, behind him) in metres; how far the toes point forward, 0 = straight up */
type Key = [t: number, hx: number, hy: number, hz: number, ax: number, ay: number, az: number, toes: number];
const REST: Key = [0, .10, -.92, .10, .13, -1.72, .10, .5], end = (t: number): Key => [t, ...REST.slice(1)] as Key;
const PATH: Record<string, Key[]> = {
  // the knee comes up into the picture, the sole shoots to the middle, and back over the knee
  snap: [REST, [.045, .12, -.66, -.02, .14, -.78, -.36, .5], [.085, .10, -.74, .06, .030, -.190, -.56, -.12], [.135, .10, -.73, .03, .026, -.170, -.60, -.06], [.185, .10, -.74, .05, .030, -.20, -.58, 0], [.275, .12, -.70, .0, .12, -.76, -.38, .5], end(.46)],
  // the leg swings up high on the outside and the heel comes down like an axe
  axe: [REST, [.05, .16, -.74, .02, .24, -.66, -.44, .6], [.105, .14, -.72, .0, .17, -.12, -.56, .4], [.15, .11, -.70, .0, .070, .07, -.52, .05], [.19, .08, -.72, .0, .012, -.13, -.62, -.30], [.235, .06, -.80, .0, -.01, -.56, -.60, -.15], [.31, .08, -.88, .08, .03, -1.15, -.42, .1], end(.56)],
  // both soles in front of him
  fly: [REST, [.05, .12, -.70, .02, .11, -.66, -.42, .4], [.09, .095, -.76, .06, .070, -.225, -.56, -.05], [9, .095, -.76, .04, .068, -.215, -.59, 0]],
  // both soles straight down
  stomp: [REST, [.07, .12, -.52, .06, .11, -.36, -.44, .4], [.14, .10, -.46, .0, .085, -.12, -.72, .15], [9, .10, -.46, -.02, .085, -.10, -.75, .15]],
};
const at = (K: Key[], t: number, o: number[]) => {   // a soft curve through the keys, fast where they lie far apart
  let i = 1; while (i < K.length - 1 && K[i][0] < t) i++; const p1 = K[i - 1], p2 = K[i], p0 = K[Math.max(0, i - 2)], p3 = K[Math.min(K.length - 1, i + 1)], d = p2[0] - p1[0], u = clamp((t - p1[0]) / d, 0, 1), u2 = u * u, u3 = u2 * u;
  for (let k = 1; k < 8; k++) { const m1 = (p2[k] - p0[k]) / Math.max(1e-3, p2[0] - p0[0]) * d, m2 = (p3[k] - p1[k]) / Math.max(1e-3, p3[0] - p1[0]) * d, lim = Math.abs(p2[k] - p1[k]) * 1.6; o[k] = (2 * u3 - 3 * u2 + 1) * p1[k] + (u3 - 2 * u2 + u) * clamp(m1, -lim, lim) + (3 * u2 - 2 * u3) * p2[k] + (u3 - u2) * clamp(m2, -lim, lim); }
};
const basis = (y: THREE.Vector3, z: THREE.Vector3) => { const Y = y.clone().normalize(), Z = z.clone().addScaledVector(Y, -z.dot(Y)).normalize(); return Qn().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Y.clone().cross(Z), Y, Z)); };
interface Leg { s: 1 | -1; up: THREE.Bone; lo: THREE.Bone; foot: THREE.Bone; a: number; b: number; qu: THREE.Quaternion; ql: THREE.Quaternion; qf: THREE.Quaternion; rest: THREE.Vector3; moved: boolean }

/** His own legs, the way he sees them himself when he kicks. They hang on the camera like the arms do, so the boot is always in the picture. */
export class Legs {
  private legs: Leg[] = []; private kind: KickKind = ''; private t = 9; private over = 9; private n = 0; private g = Qn(); /** how much of a kick is on 0..1, and with which foot (0 left, 1 right, 2 both) */ k = 0; foot = 1;
  /** what the kick does to the view: up, roll, wider */ look = [0, 0, 0]; private sway3 = [[0, 0], [0, 0], [0, 0]]; private hit = false;
  /** how strong the trail of the foot is right now */ get trail() { const t = this.t; return this.k * (this.kind === 'axe' ? sm(.03, .09, t) * sm(.36, .24, t) : this.kind === 'snap' ? sm(.03, .06, t) * sm(.22, .12, t) * .8 : 0); }
  /** both soles burn as long as he flies at something */ get burn() { return this.kind === 'fly' || this.kind === 'stomp' ? this.k * sm(.04, .12, this.t) : 0; }
  constructor(bones: Record<string, THREE.Bone>, model: THREE.Object3D) {
    const P = (o: THREE.Object3D) => o.getWorldPosition(V()), Q = (o: THREE.Object3D) => o.getWorldQuaternion(Qn()), ahead = V().set(0, 0, 1).applyQuaternion(Q(model)), UP = V().set(0, 1, 0);
    for (const s of [1, -1] as const) { const n = s > 0 ? '_l' : '_r', up = bones['thigh' + n], lo = bones['calf' + n], foot = bones['foot' + n], ball = bones['ball' + n], pu = P(up), pl = P(lo), pf = P(foot), toe = P(ball).sub(pf).setY(0), off = (y: THREE.Vector3, z: THREE.Vector3, b: THREE.Bone) => basis(y, z).invert().multiply(Q(b));
      this.legs.push({ s: -s as 1 | -1, up, lo, foot, a: pu.distanceTo(pl), b: pl.distanceTo(pf), qu: off(pu.clone().sub(pl), ahead, up), ql: off(pl.clone().sub(pf), ahead, lo), qf: off(UP, toe, foot), rest: up.position.clone(), moved: false }); }
  }
  /** before the camera is placed: a kick is felt in the whole body */
  sway(dt: number, me: Player) {
    const [p, r, w] = this.sway3; if (me.fp && me.kicks !== this.n) { this.n = me.kicks; this.kind = me.kick; this.t = 0; this.over = 0; this.hit = false; this.foot = me.kick === 'fly' || me.kick === 'stomp' ? 2 : me.kick === 'axe' ? 1 : me.row % 2 ? 0 : 1;
      const s = this.foot === 0 ? -1 : 1; if (me.kick === 'snap') { p[1] += .62; r[1] += s * .95; w[1] += 60; } else if (me.kick === 'axe') { p[1] += 1.25; r[1] += s * .8; w[1] += 50; } else if (me.kick === 'fly') { p[1] += .9; w[1] += 130; r[1] += .5; } else p[1] -= .7; } else if (!me.fp) this.n = me.kicks;
    this.t += dt; if (this.kind === 'axe' && !this.hit && this.t > .165) { this.hit = true; p[1] -= 2.6; w[1] += 40; } else if (this.kind === 'snap' && !this.hit && this.t > .07) { this.hit = true; p[1] -= .85; }
    const holds = this.kind === 'fly' || this.kind === 'stomp'; if (holds && !(me.kick === this.kind && me.state === 'air')) this.over += dt;
    spring(p, 0, 17, .62, dt); spring(r, 0, 14, .6, dt); spring(w, holds && !this.over ? 5 : 0, 15, .7, dt); this.look[0] = p[0]; this.look[1] = r[0]; this.look[2] = w[0];
  }
  update(me: Player, camera: THREE.Camera, yaw: number, pitch: number, fpK: number, setWorld: (b: THREE.Bone, q: THREE.Quaternion, w: number) => void) {
    const K = PATH[this.kind], holds = this.kind === 'fly' || this.kind === 'stomp', last = K && !holds ? K[K.length - 1][0] : 9, w = K && fpK > .5 ? sm(0, .035, this.t) * (holds ? sm(.17, .02, this.over) : sm(last, last - .10, this.t)) : 0; this.k = w;
    const F = this.g.setFromEuler(new THREE.Euler(this.kind === 'stomp' ? Math.min(pitch, -1) - .12 : clamp(pitch, -.42, .8), yaw, 0, 'YXZ')), o: number[] = [], pw = (x: number, y: number, z: number) => V().set(x, y, z).applyQuaternion(F).add(camera.position), dir = (x: number, y: number, z: number) => V().set(x, y, z).applyQuaternion(F);
    for (const [i, L] of this.legs.entries()) {
      if (w < .004 || this.foot !== 2 && this.foot !== i) { if (L.moved) { L.moved = false; L.up.position.copy(L.rest); L.foot.scale.setScalar(1); } continue; } L.moved = true; at(K, this.t, o); const wob = holds ? Math.sin(this.t * 21 + i * 2.2) * .008 : 0;
      const H = pw(L.s * o[1], o[2], o[3]), A = pw(L.s * o[4], o[5] + wob + (holds ? i * .012 : 0), o[6] + (holds ? i * -.02 : 0)), d = A.clone().sub(H), l = clamp(d.length(), .2, (L.a + L.b) * .997); d.normalize();
      // the knee looks up and a little outwards
      const pole = dir(L.s * .22, 1, .25), n = pole.addScaledVector(d, -pole.dot(d)).normalize(), ca = clamp((L.a * L.a + l * l - L.b * L.b) / (2 * L.a * l), -1, 1), E = H.clone().addScaledVector(d, L.a * ca).addScaledVector(n, L.a * Math.sqrt(1 - ca * ca)), T = H.clone().addScaledVector(d, l);
      L.up.position.copy(L.rest).lerp(L.up.parent!.worldToLocal(H.clone()), w); L.up.updateMatrixWorld(true);
      setWorld(L.up, basis(H.clone().sub(E), n).multiply(L.qu), w); const shin = E.clone().sub(T).normalize(), front = n.clone().addScaledVector(d, -.25); setWorld(L.lo, basis(shin, front).multiply(L.ql), w);
      const f = front.addScaledVector(shin, -front.dot(shin)).normalize(), c = Math.cos(o[7]), s = Math.sin(o[7]); L.foot.scale.setScalar(1 + .28 * w); setWorld(L.foot, basis(shin.clone().multiplyScalar(c).addScaledVector(f, s), f.multiplyScalar(c).addScaledVector(shin, -s)).multiply(L.qf), w);
    }
  }
}
