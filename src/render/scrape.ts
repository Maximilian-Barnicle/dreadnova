import * as THREE from 'three/webgpu';
import { Drops } from './drops';
import type { Fx } from './fx'; import type { Body } from './body'; import { B, clamp } from './motion';
import { grassAt, landAt, snowAt, surface, waterAt } from '../sim/terrain';
import type { Player } from '../sim/player'; import type { V3 } from '../sim/world';
/** What the ground does when he slides, brakes, turns and sprints: crumbs of earth, sand, snow or stone fly up from his hands and feet, dust stays behind, water sprays, and the suit strikes sparks on stone. */
interface Ground { name: 'water' | 'snow' | 'grass' | 'sand' | 'stone'; dust: number[]; bits: number[][]; many: number; size: number; up: number }
const R = Math.random, r = () => R() * 2 - 1;
const ON: Record<Ground['name'], Ground> = {
  water: { name: 'water', dust: [.9, .96, 1, .28], bits: [], many: 9, size: .034, up: 3.4 },
  snow: { name: 'snow', dust: [.92, .95, 1, .62], bits: [[.90, .94, 1], [.80, .87, .98]], many: 7, size: .030, up: 2.4 },
  grass: { name: 'grass', dust: [.52, .45, .33, .46], bits: [[.115, .070, .038], [.075, .047, .028], [.16, .27, .045], [.115, .070, .038]], many: 6, size: .030, up: 3.0 },
  sand: { name: 'sand', dust: [.84, .73, .54, .62], bits: [[.66, .53, .34], [.52, .40, .25], [.74, .62, .43]], many: 9, size: .021, up: 2.8 },
  stone: { name: 'stone', dust: [.60, .57, .52, .42], bits: [[.32, .30, .28], [.20, .19, .18]], many: 2.5, size: .024, up: 2.4 },
};
export class Scrape {
  private bits: Drops; private p = [0, 0, 0];
  constructor(scene: THREE.Scene, private fx: Fx, fine: boolean) { this.bits = new Drops(scene, fine ? 900 : 420, true); }
  /** what lies under this point */ ground(p: V3): Ground {
    const h = surface(p.x, p.z), w = waterAt(p.x, p.z); if (p.y < w + .02) return ON.water; if (p.y > h + .3) return ON.stone; if (snowAt(p.x, p.z) > .4) return ON.snow; if (grassAt(p.x, p.z) > .35) return ON.grass;
    return h < w + 2.6 || landAt(p.x, p.z).sand > .45 ? ON.sand : ON.stone;
  }
  private bit(g: Ground, x: number, y: number, z: number, vx: number, vy: number, vz: number, floor: number) {
    const s = g.size * (.55 + R() * R() * 1.7); if (g.name === 'water') this.fx.beads.add({ x, y, z }, { x: vx, y: vy, z: vz }, s, 1.2, floor); else this.bits.add({ x, y, z }, { x: vx, y: vy, z: vz }, s, .55 + R() * .5, floor, g.bits[Math.floor(R() * g.bits.length)]);
  }
  /** something drags over the ground at p with speed v, k says how hard (0..1) */
  drag(p: V3, v: V3, k: number, dt: number, suit = false, /** how much dust stays in the air, 0..1 */ haze = 1) {
    const g = this.ground(p), sp = Math.hypot(v.x, v.z); if (sp < 1 || k <= 0) return; const X = v.x / sp, Z = v.z / sp, y = g.name === 'water' ? waterAt(p.x, p.z) : p.y, some = (n: number) => { const c = n * dt * 60; return Math.floor(c) + (R() < c % 1 ? 1 : 0); };
    for (let i = some(g.many * k); i > 0; i--) { const s = R() < .5 ? -1 : 1, out = s * (.4 + R() * 2.3) * (.4 + .6 * k), on = sp * (.18 + R() * .42), up = (.25 + R() * .75) * g.up * (.45 + .55 * k); this.bit(g, p.x + r() * .10, y + .03, p.z + r() * .10, X * on - Z * out, up, Z * on + X * out, y - .03); }
    if (g.name !== 'water') for (let i = some(.42 * k * haze); i > 0; i--) { const s = r(); this.fx.dust.add({ x: p.x + r() * .12, y: y + .10, z: p.z + r() * .12 }, { x: X * sp * .22 - Z * s * 1.3, y: .35 + R() * .7, z: Z * sp * .22 + X * s * 1.3 }, (.55 + R() * .5) * (.4 + .6 * haze), .16, (.55 + R() * .5) * (.55 + .45 * haze), g.dust, -.15, 2.6); }
    if (suit && g.name === 'stone' && R() < dt * 26 * k) this.fx.spark({ x: p.x, y: y + .03, z: p.z }, { x: -X * .5, y: .35, z: -Z * .5 }, 2, 4.5, [6, 3.2, 1.2], .20);
  }
  /** a foot pushes off or comes down hard: a handful of ground flies up behind it or all round */
  kick(p: V3, v: V3, k: number, round = false) {
    const g = this.ground(p), sp = Math.hypot(v.x, v.z) || 1, X = v.x / sp, Z = v.z / sp, y = g.name === 'water' ? waterAt(p.x, p.z) : p.y;
    for (let i = Math.round(g.many * k * (round ? 3 : 1)); i > 0; i--) { const a = R() * 6.283, o = (.5 + R() * 1.6) * (round ? 1.3 + k : .5), b = round ? 0 : -(.4 + R() * 1.8) + sp * .16, up = (.35 + R() * .65) * g.up * (.5 + .4 * k); this.bit(g, p.x + r() * .08, y + .02, p.z + r() * .08, X * b + Math.cos(a) * o, up, Z * b + Math.sin(a) * o, y - .03); }
  }
  /** every picture: which parts of him touch the ground too fast */
  update(dt: number, me: Player, body: Body) {
    this.bits.update(dt, this.fx.tint); if (me.fp || dt <= 0) return; const at = (bone: number) => { const P = body.rig.p, q = this.p; body.world(P[bone * 3], P[bone * 3 + 1], P[bone * 3 + 2], q); return { x: q[0], y: 0, z: q[2] }; }, floor = (p: V3) => { p.y = me.p.y; return p; };
    const v = me.speed, n = body.name;
    if (me.grounded && (me.state === 'slide' || me.state === 'belly')) {
      const k = clamp((v - 2.5) / 8, 0, 1); if (me.state === 'slide') { const m = body.mirrored; this.drag(floor(at(m ? B.footR : B.footL)), me.v, k, dt, me.suit); this.drag(floor(at(m ? B.handL : B.handR)), me.v, k * .55, dt, me.suit); this.drag({ ...me.p }, me.v, k * .5, dt); } else { this.drag(floor(at(B.spine3)), me.v, k, dt, me.suit); this.drag({ ...me.p }, me.v, k * .5, dt); }
    } else if (me.grounded && me.state === 'ground' && (n === 'skid' || n === 'brake' || n === 'turn' && !me.turned)) { const k = clamp((v - 1.5) / 7, 0, 1) * (n === 'brake' ? .6 : 1); /* little dust here: he stops in the middle of it, and the feet have to be seen */ this.drag(floor(at(B.ballL)), me.v, k * .8, dt, me.suit, .4); this.drag(floor(at(B.ballR)), me.v, k * .8, dt, me.suit, .4); }
  }
}
