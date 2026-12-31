import * as THREE from 'three/webgpu';
import { World, v3, V3 } from '../sim/world'; import { Player } from '../sim/player'; import { surface, waterAt } from '../sim/terrain'; import { settings } from '../settings';
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); }, RAD = Math.PI / 180;
/** how the picture is made: `lag` seconds the camera needs to take over his speed, `far` metres he can run away from it, `wait` seconds after the last look around, `turn` degrees per second it swings behind him */
export const CAM = { lag: .13, far: .5, back: .5, wait: .6, turn: 64, side: .52, base: 4.15, phone: .68 };
/** what the camera should keep in the picture while nobody steers it */
export interface Goal { x: number; z: number; y: number }
/**
 * The camera behind the hero. It floats after him, so starts, stops, turns and dashes are felt in the picture. When nobody looks around it swings behind
 * the way he runs, and in a fight towards the guardian. On small screens it stays closer. It never goes through walls, and it follows him through the water's surface.
 */
export class Chase {
  /** the hero's place, a little late */ at = v3(); dist = 4.6; /** degrees per second it turns by itself right now */ turning = 0; /** he is this far ahead of the camera, metres */ away = 0;
  /** looks over his head from higher up, so that more of the lake can be seen, 0..1 */ over = 0; /** under water it comes closer: he lies flat, seen from behind that is small */ private dive = 0;
  private side = 1; private sh = CAM.side; private swap = 0; private lx = 0; private lz = 0; private vx = 0; private vz = 0; private last = v3(NaN); private quiet = 9; private spin = 0; private lift = 0; private below = 0; private roll = 0; private slope = 0; private look = new THREE.Vector3(); private back = new THREE.Vector3();
  constructor(private world: World, private mask: number) {}
  /** after a jump in space: no gliding along */ snap(p: V3) { this.at = { ...p }; this.last = { ...p }; this.lx = this.lz = this.vx = this.vz = 0; }
  /** small phones 1, big screens 0 */ get small() { const h = Math.min(innerWidth, innerHeight); return 1 - ease(430, 640, h); }
  /** Swings by itself: returns what to add to yaw and pitch. `looked`: the player moved the view in this picture, and always wins. `aim`: the pistols or the shield need the view where it is. */
  steer(dt: number, looked: boolean, by: string, me: Player, yaw: number, pitch: number, aim: boolean, foe: Goal | null): [number, number] {
    this.quiet = looked || aim ? 0 : this.quiet + dt; const on = settings.follow && by !== 'keys' && !me.fp && !me.hold && me.dead <= 0, v = Math.hypot(me.v.x, me.v.z); let want = 0, up = 0;
    if (on && this.quiet > CAM.wait) {
      const soft = ease(CAM.wait, CAM.wait + .45, this.quiet);
      if (foe) {      // in a fight the thumb has no time to look around: the guardian stays in the picture
        const dx = foe.x - me.p.x, dz = foe.z - me.p.z, d = Math.hypot(dx, dz); if (d > 3) { const a = wrap(Math.atan2(-dx, -dz) - yaw), b = Math.abs(a) / RAD; want = Math.sign(a) * 115 * RAD * ease(16, 70, b) * soft; const p = Math.atan2(foe.y - me.p.y - 1.6, d) * .55 - .04; up = Math.max(-.3, Math.min(.3, Math.max(-.32, Math.min(.34, p)) - pitch)) * .9 * soft; }
      } else if (v > 1.6 && me.state !== 'climb' && me.state !== 'ledge') {
        const a = wrap(Math.atan2(-me.v.x, -me.v.z) - yaw), b = Math.abs(a) / RAD, air = me.state === 'air' ? .3 : me.state === 'swim' ? .6 : 1; want = Math.sign(a) * CAM.turn * RAD * ease(5, 48, b) * (1 - ease(128, 168, b)) * Math.min(1, v / 7) * air * soft;
        // looking far up or down while running: back to a level view, along the slope
        this.slope += ((me.grounded ? me.v.y / Math.max(3, v) : 0) - this.slope) * Math.min(1, 2 * dt); const p = (me.state === 'glide' ? -.20 : -.11) + this.slope * .45, e = p - pitch; if (this.quiet > 1.5 && Math.abs(e) > .14 && !me.under) up = Math.sign(e) * Math.min(.32, (Math.abs(e) - .14) * 1.4) * ease(1.5, 2.4, this.quiet);
      }
    }
    if (looked) this.spin = this.lift = 0; this.spin += (want - this.spin) * Math.min(1, 7 * dt); this.lift += (up - this.lift) * Math.min(1, 5 * dt); if (Math.abs(this.spin) < 1e-4) this.spin = 0; if (Math.abs(this.lift) < 1e-4) this.lift = 0; this.turning = this.spin / RAD; return [this.spin * dt, this.lift * dt];
  }
  /** puts the camera (third person) to `out`. `big`: a guardian is near, `wide`: its last blow, 0..1; `eyeH`: height of his eyes */
  place(dt: number, pos: V3, me: Player, eyeH: number, yaw: number, pitch: number, fwd: THREE.Vector3, big: number, wide: number, out: THREE.Vector3) {
    const s = this.small, d = Math.max(dt, 1e-4); if (!(Math.hypot(pos.x - this.last.x, pos.z - this.last.z) < 4)) this.snap(v3(pos.x, pos.y + 1.05 + eyeH * .28, pos.z));
    // he runs ahead, the camera takes over his speed and closes up again
    { const vx = (pos.x - this.last.x) / d, vz = (pos.z - this.last.z) / d, k = 1 - Math.exp(-dt / CAM.lag), h = Math.exp(-dt / CAM.back); this.lx = (this.lx + (vx - this.vx) * dt) * h; this.lz = (this.lz + (vz - this.vz) * dt) * h; const side = (this.vx * (vz - this.vz) - this.vz * (vx - this.vx)) / Math.max(4, Math.hypot(this.vx, this.vz)); this.vx += (vx - this.vx) * k; this.vz += (vz - this.vz) * k; this.roll += (Math.max(-1, Math.min(1, side / 7)) * (settings.calm ? 0 : .020) * settings.shake - this.roll) * Math.min(1, 5 * dt); this.last = { ...pos }; }
    const L = Math.hypot(this.lx, this.lz), q = L > 1e-4 ? CAM.far * Math.tanh(L / CAM.far) / L : 0, W = this.world; let ax = pos.x - this.lx * q, az = pos.z - this.lz * q; this.away = L * q;
    // when a wall stops him the camera must not fly on into it
    if (this.away > .02) { const l = this.away, X = (ax - pos.x) / l, Z = (az - pos.z) / l, m = W.ball(v3(pos.x, pos.y + 1.05 + eyeH * .28, pos.z), v3(X, 0, Z), l, .22, this.mask, me.body); if (m < l) { ax = pos.x + X * m; az = pos.z + Z * m; } }
    // in height it stays behind on the way up, so jumps look high, and comes along on the way down
    const hy = pos.y + 1.05 + eyeH * .28, ky = me.grounded || me.state === 'swim' || me.state === 'board' && !me.aloft ? 9 : hy < this.at.y ? me.kick === 'stomp' ? 16 : 7 : 3.2; this.at.x = ax; this.at.z = az; this.at.y += (hy - this.at.y) * Math.min(1, ky * dt); this.at.y = Math.max(hy - 1.6, Math.min(hy + 1.2 - .3 * s, this.at.y));
    this.dive += ((me.under ? 1 : 0) - this.dive) * Math.min(1, 2.2 * dt); const v = me.speed, D = (CAM.base - CAM.phone * s) * settings.away * (1 - .30 * this.dive) + big * 3.4 + wide * 3.6 + Math.min(.32, v * .03) + Math.min(1.5, Math.max(0, v - 11.5) * .09) + Math.max(0, pitch) * -1.2, S = (CAM.side - .07 * s) * settings.side * (1 - .25 * ease(8.5, 11, v) * (1 - big));
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), high = this.at.y + big * (.95 + this.over) + wide * .9, bk = v3(-fwd.x, -fwd.y, -fwd.z), chest = v3(pos.x, this.at.y, pos.z);
    const free = (q: number) => {
      const o = v3(ax + rx * q, high, az + rz * q), side = W.ball(chest, v3(rx * Math.sign(q), 0, rz * Math.sign(q)), Math.abs(q), .22, this.mask, me.body); if (side < Math.abs(q) - .05) return Math.max(.6, side * 1.2);
      let a = W.ball(o, bk, D, .3, this.mask, me.body); if (a < .3) a = W.ball(o, bk, D, .14, this.mask, me.body); /* close to a wall a smaller ball finds the way out */ const t = v3(o.x + bk.x * a - chest.x, o.y + bk.y * a - chest.y, o.z + bk.z * a - chest.z), l = Math.hypot(t.x, t.y, t.z) || 1, b = W.ball(chest, v3(t.x / l, t.y / l, t.z / l), l, .12, this.mask, me.body); return b < l - .4 ? a * b / l : a;
    };
    // a pillar in the way: the camera changes to the other shoulder before it gives up distance
    let want = free(S * this.side); this.swap -= dt; if (want < D * .8 && this.swap < 0) { const o = free(-S * this.side); if (o > want + .8) { this.side = -this.side; this.swap = .7; want = o; } } else if (this.side < 0 && this.swap < -1.5 && free(S) > D - .1) { this.side = 1; this.swap = .7; want = D; }
    this.sh += (S * this.side - this.sh) * Math.min(1, 7 * dt); this.dist += (want - this.dist) * Math.min(1, (want < this.dist ? 30 : 5) * dt); const close = Math.max(0, 1.7 - this.dist);     // with a wall in the back it looks over his head
    this.look.set(ax + rx * this.sh, high + close * .32, az + rz * this.sh); const b = this.back.copy(this.look).addScaledVector(fwd, -this.dist); b.y = Math.max(b.y, surface(b.x, b.z) + .25);
    // through the surface of the water together with him, in a fifth of a second
    { const w = waterAt(b.x, b.z), deep = me.under && w - pos.y > 1.7; this.below += Math.max(-dt / .2, Math.min(dt / .2, (me.under ? 1 : 0) - this.below)); const up = Math.max(b.y, w + .22), dn = deep || this.below < 1 ? Math.min(b.y, w - .3) : b.y; b.y = up + (dn - up) * ease(0, 1, this.below); }
    out.copy(b);
  }
  /** leans a little into fast turns */ get lean() { return this.roll; }
}
