import RAPIER from '@dimforge/rapier3d-compat';
import { MOVE as M, KICK } from '../config';
import { World, V3, v3, DT, G_PLAYER, G_WORLD, type KickKind } from './world';
import { waterAt, surface } from './terrain';
import { START, checkpoints } from './level';
import { airAt } from './deep';

/** What the player wants this step. Directions are in world space; edges are true for one step only. */
export interface Intent { mx: number; mz: number; yaw: number; pitch: number; sprint: boolean; jump: boolean; jumpHeld: boolean; crouch: boolean; crouchHeld: boolean; prone: boolean; dive: boolean; flip: boolean; roll: boolean; kick: boolean; guard: boolean }
export const idle = (): Intent => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, sprint: false, jump: false, jumpHeld: false, crouch: false, crouchHeld: false, prone: false, dive: false, flip: false, roll: false, kick: false, guard: false });
export type State = 'ground' | 'air' | 'slide' | 'roll' | 'dive' | 'belly' | 'wall' | 'ledge' | 'climb' | 'swim' | 'glide' | 'board' | 'vault';
const R = .34, TALL = 1.8, LOW = 1.02, FLAT = .72;
const lenH = (v: V3) => Math.hypot(v.x, v.z);
const approach = (a: number, b: number, d: number) => a < b ? Math.min(b, a + d) : Math.max(b, a - d);
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** metres of one full step cycle (left and right) at a speed. The picture uses the same number, so feet and ground agree. */
export const stride = (v: number, stance = 'stand') => stance === 'prone' ? .95 : stance === 'crouch' ? .8 + v * .44 : v < 2 ? .9 + v * .58 : v < 4 ? 2.06 + (v - 2) * .295 : Math.min(5.2, 2.65 + (v - 4) * .24);

export class Player {
  p: V3; v = v3(); /** how much he weighs, 1 = as always: when the world turns over he floats */ light = 1; yaw = START.yaw; state: State = 'ground'; stance: 'stand' | 'crouch' | 'prone' = 'stand';
  fp = false; grounded = true; normal: V3 = v3(0, 1, 0); t = 0;
  /** spin of the body around its own centre, radians, for somersaults and rolls */
  spin = 0; spinRate = 0; jumpKind = ''; h = TALL; stun = 0; airTime = 0; lastMove = '';
  private coyote = 0; private buffer = 0; private bufferedFlip = false; private chain = 0; private sinceLand = 9; private cut = false; private lockAir = 0; private slideCool = 0; private noGrab = 0; private diveUsed = false;
  /** the step cycle: 0 = the left foot comes down, 0.5 = the right one */ gait = .18; /** the foot that is ahead when he waits, brakes or comes out of a roll: -1 left, 1 right */ front = -1; private rested = 1;
  /** both feet belong on the ground: always, and in the last part of a roll, where he already runs again */ get onFeet() { return this.state === 'ground' || this.state === 'roll' && this.stance === 'stand'; }
  /** the knee that leads in a jump: 1 left, -1 right; how fast he left the ground; steps until he does */ lead = 1; v0 = 0; prep = 0;
  /** which of the jumps it is (the lists are in render/jumps.ts, three in a row are always different ones), whether his legs change in the air, and how many he made */ style = 0; swap = false; jumps = 0; private styles: number[][] = [[], [], []]; private dice = 7;
  /** after the stick is let go at speed: 1 braking step, 2 skid; seconds since then */ brake = 0; brakeT = 0;
  /** half turn at speed: seconds since it began (0 = none), 1 = over his left shoulder, and which half he is in */ turnT = 0; turnS = 1; turned = false; private yaw0 = 0;
  /** how far the stick is pushed; whether the pistols are pointed at something */ wish = 0; aiming = false; private facing = false;
  /** the kick he is in, seconds since the button and what is left of it, how many he made; seconds since both feet came down from a stomp */ kick: KickKind = ''; kickAt = 9; kickT = 0; kicks = 0; stomped = 9; private kicked = true; private wantKick = 0; private after: KickKind = ''; /** kicks in a row */ row = 0; private lunge = v3();
  /** the last hit: where it pushed him, how hard, and a counter */ blow = { x: 0, z: 0, d: 0, n: 0 };
  /** the wall he holds on to: its direction, how far away it is, the edge, and where a climb began */ wallN = v3(); wallD = .35; ledgeTop = v3(); climbFrom = v3(); /** how long the way over the edge takes */ climbT = .42;
  /** Flying over something low while he runs. kind: 0 a hand on it and the legs beside it, 1 both hands and the legs between them, 2 a whole turn on one hand, 3 without hands; up onto it: 10 both hands, 11 one long step. side: the hand that holds (1 left, -1 right). From a along d for len metres, on the curve c1, c2; top = the height of the thing in the world, near and far = where it begins and ends on that way */
  readonly over = { kind: 0, side: 1, a: v3(), d: v3(), len: 1, c1: 0, c2: 0, top: 0, near: 0, far: 0, time: .4, v: 8, floor: true, hop: false }; vaults = 0; private vaulted: number[] = [];
  body: RAPIER.RigidBody; col: RAPIER.Collider; kcc: RAPIER.KinematicCharacterController;
  /** without the suit he is a normal human: runs, jumps, slides, climbs and swims, nothing more */ suit = true; hold = false;
  constructor(public w: World) {
    this.p = v3(START.x, surface(START.x, START.z) + .05, START.z); w.stream(this.p, true);
    this.body = w.w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(this.p.x, this.p.y, this.p.z));
    this.col = w.w.createCollider(RAPIER.ColliderDesc.capsule(TALL / 2 - R, R).setTranslation(0, TALL / 2, 0).setCollisionGroups(G_PLAYER | (0xffff << 0)), this.body);
    const k = this.kcc = w.w.createCharacterController(.025);
    k.enableAutostep(.48, .2, false); k.enableSnapToGround(.4); k.setMaxSlopeClimbAngle(52 * Math.PI / 180); k.setMinSlopeSlideAngle(56 * Math.PI / 180); k.setApplyImpulsesToDynamicBodies(true); k.setCharacterMass(75);
  }
  get speed() { return lenH(this.v); }
  private fwd() { return v3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  private set(s: State) { if (s !== this.state) { this.state = s; this.t = 0; } }
  private move(name: string) { this.lastMove = name; this.w.emit({ t: 'move', name }); }
  private resize(h: number) { if (h === this.h) return; this.h = h; this.col.setHalfHeight(Math.max(.01, h / 2 - R)); this.col.setTranslationWrtParent(v3(0, h / 2, 0)); /* at once, or he stands in the floor for one step and is thrown up */ this.col.setTranslation(v3(this.p.x, this.p.y + h / 2, this.p.z)); }
  private room(h: number) { for (const [x, z] of [[0, 0], [.22, 0], [-.22, 0], [0, .22], [0, -.22]]) if (this.w.ray(v3(this.p.x + x, this.p.y + .4, this.p.z + z), v3(0, 1, 0), h - .38, G_WORLD, this.body)) return false; return true; }
  stand(s: 'stand' | 'crouch' | 'prone') { const h = s === 'stand' ? TALL : s === 'crouch' ? LOW : FLAT; if (h > this.h && !this.room(h)) return false; this.stance = s; this.resize(h); return true; }
  hp = 100; dead = 0; safe = 0; dashT = 0; canDash = false; private dashUsed = false; private calm = 0;
  /** the shield Nuvok makes: energy 0..1, how long it has been up, and how long it stays broken */
  guard = false; guardT = 9; /** missiles stuck in it; they fly back when it opens */ stuck = 0; shield = 1; broken = 0; private look = 0; last: '' | 'block' | 'parry' = ''; private rest = 0;
  /** true when it hurt. Rolls and dashes pass through attacks. A raised shield stops what comes from the front half; raised at the last moment it throws it back.
   *  Small hits (missiles, sparks) leave only a tiny pause, big ones a long one, so a swarm really adds up. */
  hurt(d: number, from: V3) {
    this.last = ''; if (this.dead > 0 || this.safe > 0 || this.dashT > 0 || this.state === 'roll' && this.t < .38) return false;
    const x = this.p.x - from.x, z = this.p.z - from.z, l = Math.hypot(x, z) || 1, small = d < 20;
    if (this.guard && (l < .8 || d >= 500 || Math.cos(Math.atan2(x, z) - this.look) > -.17)) {
      if (this.guardT < .26) { this.last = 'parry'; this.shield = Math.min(1, this.shield + .10); this.safe = d >= 500 ? 1.2 : .12; this.w.emit({ t: 'parry', p: v3(this.p.x - x / l * .8, this.p.y + 1.1, this.p.z - z / l * .8), n: d }); return false; }
      const full = this.shield > .9; this.shield -= d >= 500 ? 2 : d / (small ? 105 : 75); this.rest = 1.1; this.last = 'block'; if (d < 6) this.stuck = Math.min(40, this.stuck + 1); this.w.emit({ t: 'block', p: v3(this.p.x - x / l * .8, this.p.y + 1.1, this.p.z - z / l * .8), d }); if (!small) this.impulse(v3(x / l * 5, 0, z / l * 5));
      if (this.shield <= 0) { this.shield = 0; this.broken = 2.8; this.guard = false; this.stuck = 0; this.w.emit({ t: 'guardbreak' }); if (d >= 500) { if (!full) return this.wound(d, x / l, z / l, small); this.hp = Math.max(1, Math.min(this.hp, 12)); this.safe = 1.2; } } return false;
    }
    return this.wound(d, x / l, z / l, small);
  }
  private wound(d: number, x: number, z: number, small: boolean) { this.blow = { x, z, d, n: this.blow.n + 1 }; this.hp -= d; if (!small || this.hp <= 0) this.endKick(); this.safe = small ? .045 : .7; this.calm = 5; if (this.hp <= 0) { this.hp = 0; this.dead = 2; this.guard = false; this.w.emit({ t: 'die' }); } if (small) this.impulse(v3(x * 1.1, 0, z * 1.1)); else this.impulse(v3(x * 9, 6.5, z * 9)); return true; }
  private shieldStep(i: Intent) {
    this.look = Math.atan2(Math.sin(i.yaw), Math.cos(i.yaw)); this.broken -= DT; this.guardT += DT; this.rest -= DT; const can = this.suit && this.dead <= 0 && !this.hold && this.broken <= 0 && (this.state === 'ground' || this.state === 'air' || this.state === 'wall' || this.state === 'swim') && this.stance !== 'prone', on = i.guard && can;
    if (on !== this.guard) { this.guard = on; if (on) this.guardT = 0; else if (this.stuck) { this.w.emit({ t: 'throw', n: this.stuck }); this.w.boss?.swarm.release(this.stuck, this.p, this.look); this.stuck = 0; } this.w.emit({ t: 'guard', on }); } if (on) { this.shield -= .035 * DT; if (this.stance === 'crouch') this.stand('stand'); } else if (this.broken <= 0 && this.rest <= 0) this.shield = Math.min(1, this.shield + .30 * DT);
  }
  /** head under water; seconds of air left, and how long one breath lasts (grows with every beaten guardian) */ under = false; air = 180; airMax = 180; private pant = 0; private jet = 0;
  shove(x: number, z: number) { this.push = v3(x, 0, z); } private push = v3();
  dash(i: Intent) {
    if (!this.canDash || this.dashUsed || this.dead > 0) return false; const w = Math.hypot(i.mx, i.mz) > .2, f = w ? v3(i.mx, 0, i.mz) : this.fwd(); if (!this.fp && w) this.yaw = Math.atan2(-f.x, -f.z);
    this.dashUsed = true; this.dashT = .2; this.endKick(); this.v = v3(f.x * 24, 1.2, f.z * 24); this.spin = 0; this.spinRate = 0; if (!this.grounded) { this.set('air'); this.jumpKind = 'dash'; } this.move('dash'); this.w.emit({ t: 'dash' }); return true;
  }
  reached = new Set<number>([0]);
  /** the checkpoint that is nearest now: where he comes back */ get home(): V3 { let b = 0, d = 1e9; for (const k of this.reached) { const e = Math.hypot(checkpoints[k][0] - this.p.x, checkpoints[k][1] - this.p.z); if (e < d) { d = e; b = k; } } const [x, z, y] = checkpoints[b]; return v3(x + 1.4, (y ?? surface(x + 1.4, z + 1.4)) + .1, z + 1.4); }
  respawn() { const q = this.home; this.teleport(q.x, q.y, q.z); this.stand('stand'); this.hp = 100; this.air = this.airMax; this.shield = 1; this.broken = 0; this.stuck = 0; this.dead = 0; this.safe = 1.5; this.w.emit({ t: 'respawn' }); }
  private check() { checkpoints.forEach(([x, z], k) => { if (!this.reached.has(k) && Math.hypot(x - this.p.x, z - this.p.z) < 3.4) { this.reached.add(k); this.w.emit({ t: 'checkpoint', k }); } }); }
  private endKick() { this.kick = ''; this.kickT = 0; }
  teleport(x: number, y: number, z: number) { this.endKick(); this.stomped = this.kickAt = 9; this.p = v3(x, y, z); this.v = v3(); this.w.stream(this.p, true); this.body.setTranslation(this.p, true); this.set('air'); this.spin = 0; this.under = false; }

  /** Nuvok's wings: how far open they are (0..1) and how strongly the wind of a slope lifts them */ wings = 0; lift = 0;
  /** free air below the feet, down to the ground, a stone or the water */
  private below() { const y = Math.max(surface(this.p.x, this.p.z), waterAt(this.p.x, this.p.z)), h = this.w.ray(v3(this.p.x, this.p.y + .2, this.p.z), v3(0, -1, 0), 12, G_WORLD, this.body); return Math.min(this.p.y - y, h ? h.t - .2 : 1e9); }
  private openWings(i: Intent) {
    if (!this.stand('stand')) return; this.buffer = 0; this.bufferedFlip = false; const w = Math.hypot(i.mx, i.mz) > .2; if (w && this.speed < 4) this.yaw = Math.atan2(-i.mx, -i.mz); else if (this.speed > 1) this.yaw = Math.atan2(-this.v.x, -this.v.z);
    const f = this.fwd(), s = Math.max(9, Math.hypot(this.speed, this.v.y * .8)); this.v.x = f.x * s; this.v.z = f.z * s; this.v.y = Math.max(this.v.y, -7); this.spin = 0; this.spinRate = 0; this.dashT = 0; this.jumpKind = 'glide'; this.set('glide'); this.move('glide');
  }
  private closeWings() { this.set('air'); this.jumpKind = 'fall'; this.airTime = 1; this.w.emit({ t: 'move', name: 'fold' }); }
  /** Height becomes speed and speed becomes height. Crouch dives, a held jump button pulls up, the stick steers. */
  private fly(i: Intent, ml: number) {
    const s = Math.max(1, this.speed), a = Math.atan2(this.v.x, this.v.z); let turn = 0; if (ml > .12) turn = wrap(Math.atan2(i.mx, i.mz) - a); const agile = 2.1 / (1 + s / 26), c = a + Math.max(-agile * DT, Math.min(agile * DT, turn * 2.6 * DT));
    // wind that is pushed up by a slope in front of the wings
    const fx = Math.sin(a), fz = Math.cos(a), top = (d: number) => Math.max(surface(this.p.x + fx * d, this.p.z + fz * d), waterAt(this.p.x + fx * d, this.p.z + fz * d)), g0 = top(0), h = this.p.y - g0, up = Math.max(0, top(s * 1.1) - g0) / (s * 1.1), k = Math.max(0, 1 - h / 70); this.lift += (Math.min(9, up * s * .55) * k - this.lift) * Math.min(1, 2.5 * DT);
    const back = ml > .3 && Math.cos(turn) < -.5, pull = i.jumpHeld && this.t > .25 || back, want = i.crouchHeld ? -Math.max(14, s * .72) : pull && s > 9.5 ? Math.min(11, s * .46) : -2.3 - Math.max(0, 11 - s) * 1.3;
    this.v.y += (want + this.lift - this.v.y) * Math.min(1, (i.crouchHeld ? 1.7 : 2.3) * DT);
    const air = this.v.y - this.lift, n = Math.max(5, Math.min(46, s + (-9.8 * air / s * .9 - (back ? .02 : .0050) * s * s) * DT)); this.v.x = Math.sin(c) * n; this.v.z = Math.cos(c) * n; this.yaw = c + Math.PI; this.yaw = wrap(this.yaw);
    if (this.fp || !this.suit || this.dead > 0) this.closeWings();
  }

  /** Nuvok as a board: how hard he cuts into it (-1 left .. 1 right), the strength saved up for a hop, the spin of a trick */ carve = 0; load = 0; trick = 0; aloft = false; private trickR = 0; private hops = 0; heading = 0;
  private mount(lake: number) {
    this.stand('stand'); const s = this.speed, f = s > 1 ? v3(this.v.x / s, 0, this.v.z / s) : this.fwd(), n = Math.max(11, s); this.heading = Math.atan2(f.x, f.z); this.v = v3(f.x * n, 0, f.z * n); this.p.y = Math.max(this.p.y, lake + .1); this.aloft = false; this.carve = this.load = this.trick = this.trickR = 0; this.spin = this.spinRate = 0; this.dashT = 0; this.set('board'); this.move('board'); this.w.emit({ t: 'splash', p: { ...this.p, y: lake }, v: 6 });
  }
  /** Fast over the water. The stick steers, crouch cuts tight curves and saves strength for the hop, jump hops, flip and roll turn in the air, kick lets go. */
  private ride(i: Intent, ml: number, lake: number) {
    const bed = surface(this.p.x, this.p.z), deep = lake - bed; this.stance = 'stand'; let s = Math.max(.01, this.speed); let turn = 0; if (ml > .15) turn = wrap(Math.atan2(i.mx, i.mz) - this.heading); const back = ml > .3 && Math.cos(turn) < -.35 && s > 6;
    const cut = i.crouchHeld && !this.aloft, agile = (this.aloft ? .5 : cut ? 3.3 : 2.1) / (1 + s / 34), d = back && !cut ? 0 : Math.max(-agile, Math.min(agile, turn * (cut ? 5 : 3))); this.heading = wrap(this.heading + d * DT); this.carve += (Math.max(-1, Math.min(1, d / 1.35)) - this.carve) * Math.min(1, 7 * DT);
    const top = i.sprint ? 36 : 25, want = back && !cut ? 0 : ml > .15 ? top * Math.min(1, ml) : 0; if (!this.aloft) s += (want - s) * (want > s ? .95 : back ? 1.9 : ml > .15 ? .55 : .42) * DT; if (cut) s -= Math.abs(d) * 1.1 * DT;
    if (i.roll && this.canDash && this.jet <= 0) { this.jet = 1.6; this.dashT = .3; s = Math.min(46, s + 17); this.move('boost'); this.w.emit({ t: 'dash' }); } this.jet -= DT; this.v.x = Math.sin(this.heading) * s; this.v.z = Math.cos(this.heading) * s; if (!this.fp) this.yaw = wrap(this.heading + Math.PI);
    if (this.stun > .1) { this.set('swim'); this.v.x *= .4; this.v.z *= .4; return; } if (!this.aloft && this.p.y > lake + 1.2) { this.aloft = true; this.airTime = 1; this.hops = 0; }
    if (this.aloft) {
      this.airTime += DT; this.v.y -= (i.jumpHeld && this.v.y > 0 ? 17 : 24) * DT; if ((i.flip || i.roll || i.kick) && !this.trickR && this.airTime > .08) { this.trickR = (turn < 0 ? -1 : 1) * Math.PI * 2 / .62; this.hops++; this.move('boardspin'); } if (this.trickR) { this.trick += this.trickR * DT; if (Math.abs(this.trick) >= Math.PI * 2) { this.trick = 0; this.trickR = 0; } }
      if (i.jump && this.airTime > .15 && !this.fp && this.below() > 4.5) { this.trick = this.trickR = 0; this.openWings(i); return; }
      if (this.p.y <= lake + .26 && this.v.y <= 0 && deep > .7) { const v = -this.v.y; this.aloft = false; this.p.y = lake + .2; this.w.emit({ t: 'splash', p: { ...this.p, y: lake }, v: 3 + v * .7 }); if (this.trickR) { s *= .55; } else if (this.hops) s = Math.min(44, s + 5 * this.hops); this.v.x = Math.sin(this.heading) * s; this.v.z = Math.cos(this.heading) * s; this.trick = this.trickR = this.hops = 0; this.v.y = 0; this.buffer = this.buffer > 0 ? this.buffer : 0; }
    } else {
      this.load = cut ? Math.min(1, this.load + 1.5 * DT) : Math.max(0, this.load - 2.4 * DT); this.v.y = (lake + .26 + Math.sin(this.t * 2.3) * .03 - this.p.y) * 12;
      if (i.dive || i.prone) { this.set('swim'); this.under = true; this.v = v3(this.v.x * .35, -11, this.v.z * .35); this.w.emit({ t: 'under', on: true }); this.move('dive'); this.w.emit({ t: 'splash', p: { ...this.p, y: lake }, v: 7 }); return; }
      if (i.kick && this.t > .3) { this.v.x *= .45; this.v.z *= .45; this.launch(7.5, 'jump'); this.w.emit({ t: 'move', name: 'offboard' }); return; }
      if (this.buffer > 0) { this.buffer = 0; this.v.y = 8.2 + this.load * 6.5; this.p.y += .06; this.aloft = true; this.airTime = 0; this.hops = 0; this.move(this.load > .6 ? 'bigwave' : 'hop'); this.load = 0; this.w.emit({ t: 'splash', p: { ...this.p, y: lake }, v: 5 }); }
    }
    this.kcc.disableSnapToGround(); const m0 = v3(this.v.x * DT + this.push.x, this.v.y * DT, this.v.z * DT + this.push.z); this.push = v3(); this.kcc.computeColliderMovement(this.col, m0, undefined, G_PLAYER); const m = this.kcc.computedMovement(), w = Math.hypot(m0.x, m0.z), g = Math.hypot(m.x, m.z);
    this.p = v3(this.p.x + m.x, this.p.y + m.y, this.p.z + m.z); this.grounded = false; const floor = surface(this.p.x, this.p.z), out = lake - floor < .55 && this.p.y < floor + 1.1;
    if (w > .02 && g < w * .5) { this.v.x = m.x / DT; this.v.z = m.z / DT; if (s > 12) this.w.emit({ t: 'land', v: 10 }); }
    this.body.setNextKinematicTranslation(this.p); if (out) { const k = Math.min(1, 15 / Math.max(1, this.speed)); this.p.y = Math.max(this.p.y, floor + .05); this.v.x *= k; this.v.z *= k; this.launch(7.2, 'leap', this.fp ? 0 : -Math.PI * 2 / .72); this.w.emit({ t: 'move', name: 'offboard' }); }
  }

  private launch(up: number, name: string, spinRate = 0) { this.endKick(); this.v.y = this.v0 = up; this.prep = this.brake = this.turnT = 0; this.lead = this.speed < 2 ? 0 : this.gait > .12 && this.gait < .62 ? -1 : 1; this.another(name); this.grounded = false; this.coyote = 0; this.buffer = 0; this.cut = false; this.airTime = 0; this.jumpKind = name; this.spin = 0; this.spinRate = spinRate; this.set('air'); this.stand('stand') || this.stand('crouch'); this.move(name); }
  private another(name: string) {
    const kind = name === 'double' ? 1 : this.lead ? 0 : 2, list = kind === 1 ? [0, 1, 2] : kind === 2 ? [0, 1, 2] : this.suit ? [0, 1, 2, 3, 4] : [0, 1, 3, 4, 5], old = this.styles[kind]; this.jumps++; this.dice = (this.dice * 73 + 41) % 1009;
    const rest = list.filter(x => !old.includes(x)); this.style = rest[this.dice % rest.length]; old.push(this.style); if (old.length > (list.length > 3 ? 2 : 1)) old.shift(); this.swap = name === 'jump' && kind === 0 && [0, 4, 5].includes(this.style);
  }
  /** pushes the player, e.g. recoil of the heat blast */
  impulse(d: V3) { this.v.x += d.x; this.v.z += d.z; this.v.y = Math.max(this.v.y, 0) + d.y; if (d.y > 2) { this.grounded = false; this.coyote = 0; if (this.state === 'ground' || this.state === 'slide') this.set('air'); } }

  private tryJump(i: Intent) {
    const wants = Math.hypot(i.mx, i.mz) > .2, sp = this.speed;
    if (this.fp) { this.launch(M.fpJump, 'jump'); this.w.emit({ t: 'jump', n: 0 }); return; }
    if (!this.room(LOW + .3)) return;
    // the strength of a stomp goes into the next jump
    if (this.stomped < .34 && this.suit) { this.stomped = 9; if (wants) { this.yaw = Math.atan2(-i.mx, -i.mz); this.v.x = i.mx * 6; this.v.z = i.mz * 6; } this.launch(M.jumps[2], 'triple', -Math.PI * 4 / 1.05); this.w.emit({ t: 'jump', n: 2 }); return; }
    if (this.state === 'belly') { const f = this.fwd(); const s = Math.max(sp, 9); this.v.x = f.x * s; this.v.z = f.z * s; this.launch(9.4, 'spring', -Math.PI * 2 / .62); return; }
    if (this.state === 'slide' || i.crouchHeld && sp > 5.5) { const f = wants ? v3(i.mx, 0, i.mz) : this.fwd(), s = Math.max(M.longSpeed, sp + 1); this.yaw = Math.atan2(-f.x, -f.z); this.v.x = f.x * s; this.v.z = f.z * s; this.launch(M.longUp, 'long'); this.w.emit({ t: 'jump', n: 2 }); return; }
    if (this.stance === 'crouch' && sp < 3.4 || this.bufferedFlip) return this.doFlip(i);
    const turn = wants && (this.turnT > 0 || sp > 5 && (this.v.x * i.mx + this.v.z * i.mz) / sp < -.35);
    if (turn && this.suit) { this.yaw = Math.atan2(-i.mx, -i.mz); this.v.x = i.mx * 4; this.v.z = i.mz * 4; this.launch(12.6, 'sideflip', Math.PI * 2 / .75); this.w.emit({ t: 'jump', n: 2 }); return; }
    this.chain = this.sinceLand < M.chainWindow && sp > 4.5 && this.chain < 2 ? this.chain + 1 : 0;
    if (!this.suit && this.chain > 1) this.chain = 0; const n = this.chain, J = this.suit ? M.jumps : M.human.jumps;
    // from the spot he bends his knees first, and leaves with most of his running speed if the stick is pushed
    if (sp < 2.4 && !n && this.grounded) { this.prep = M.squat; this.buffer = 0; return; } this.launch(J[n], ['jump', 'double', 'triple'][n], n === 2 ? -Math.PI * 4 / 1.05 : 0); this.w.emit({ t: 'jump', n });
  }
  private spring(i: Intent) {
    const l = Math.hypot(i.mx, i.mz); this.v.x *= .7; this.v.z *= .7; if (l > .2) this.yaw += wrap(Math.atan2(-i.mx, -i.mz) - this.yaw) * .5; if (--this.prep > 0) return;
    if (!this.grounded && this.coyote <= 0) return; if (l > .2) { const s = this.top(i) * .8 * Math.min(1, l); this.v.x = i.mx / l * s; this.v.z = i.mz / l * s; this.yaw = Math.atan2(-i.mx, -i.mz); } this.launch((this.suit ? M.jumps : M.human.jumps)[0], 'jump'); this.w.emit({ t: 'jump', n: 0 });
  }
  /** how fast he runs standing upright */ private top(i: Intent) { return this.suit ? i.sprint ? M.sprint : M.run : i.sprint ? M.human.sprint : M.human.run; }
  private doFlip(i: Intent) {
    const wants = Math.hypot(i.mx, i.mz) > .2; this.bufferedFlip = false; this.w.emit({ t: 'jump', n: 2 });
    if (wants && this.speed > 3) { const s = Math.min(15, this.speed + 2); this.v.x = i.mx * s; this.v.z = i.mz * s; this.yaw = Math.atan2(-i.mx, -i.mz); this.launch(M.flipRunUp, 'frontflip', -Math.PI * 2 / .78); }
    else { const f = this.fwd(); this.v.x = -f.x * 3.2; this.v.z = -f.z * 3.2; this.launch(M.flipUp, 'backflip', Math.PI * 2 / .92); }
  }
  private doDive(i: Intent) {
    const wants = Math.hypot(i.mx, i.mz) > .2; if (wants) this.yaw = Math.atan2(-i.mx, -i.mz);
    const f = this.fwd(), h = !this.suit, s = Math.max(h ? M.human.dive : M.diveSpeed, this.speed + (h ? 1 : 2.5)); this.v.x = f.x * s; this.v.z = f.z * s; this.v.y = this.grounded ? h ? 4.8 : 6 : Math.max(h ? M.human.diveUp : M.diveUp, Math.min(this.v.y, h ? 4 : 7));
    this.grounded = false; this.coyote = 0; this.spin = 0; this.spinRate = 0; this.diveUsed = true; this.resize(LOW); this.stance = 'crouch'; this.set('dive'); this.move('dive');
  }
  private doRoll(i: Intent) { if (Math.hypot(i.mx, i.mz) > .2) this.yaw = Math.atan2(-i.mx, -i.mz); const f = this.fwd(), s = Math.max(M.rollSpeed, Math.min(17, this.speed + 1)); this.v.x = f.x * s; this.v.z = f.z * s; this.stand('crouch'); this.front = this.gait > .5 ? 1 : -1; this.spin = 0; this.spinRate = -Math.PI * 2 / M.rollTime; this.set('roll'); this.move('roll'); }

  setFp(on: boolean) {
    if (on && !this.suit) return;
    if (on === this.fp) return; this.fp = on; this.w.emit({ t: 'switch', fp: on });
    if (on && this.state !== 'ground' && this.state !== 'swim' && this.state !== 'board') { this.set(this.grounded ? 'ground' : 'air'); this.spin = 0; this.spinRate = 0; }
    if (on && this.stance === 'prone') this.stand('crouch');
  }

  step(i: Intent) {
    this.w.stream(this.p);
    this.check(); this.safe -= DT; this.dashT -= DT; this.calm -= DT; if (this.calm <= 0 && this.dead <= 0) this.hp = Math.min(100, this.hp + 22 * DT);
    if (this.dead > 0) { this.dead -= DT; i.mx = i.mz = 0; i.jump = i.crouch = i.prone = i.dive = i.flip = i.roll = i.kick = i.crouchHeld = false; if (this.dead <= 0) { this.respawn(); return; } }
    this.t += DT; this.sinceLand += DT; this.slideCool -= DT; this.lockAir -= DT; this.noGrab -= DT; this.stomped += DT; this.stun = Math.max(0, this.stun - DT);
    if (this.hold) { i.mx = i.mz = 0; i.jump = i.crouch = i.prone = i.dive = i.flip = i.roll = i.kick = i.crouchHeld = false; } if (!this.suit) { if (i.flip && this.grounded) i.jump = true; i.flip = false; if (this.state === 'wall') i.jump = false; }
    this.shieldStep(i); this.buffer = i.jump || i.flip ? M.buffer : this.buffer - DT; if (i.flip) this.bufferedFlip = true; else if (i.jump || this.buffer <= 0) this.bufferedFlip = false;
    if (this.stun > 0) { i.mx *= .15; i.mz *= .15; }
    const ml = this.wish = Math.hypot(i.mx, i.mz), wants = ml > .12, lake = waterAt(this.p.x, this.p.z), bed = surface(this.p.x, this.p.z), header = this.state === 'dive', water = this.p.y < lake - (header ? .35 : 1.05) && bed < lake - 1.2;
    if (this.state !== 'swim' && this.under) { this.under = false; this.w.emit({ t: 'under', on: false }); } if (!this.under) this.air = Math.min(this.airMax, this.air + 90 * DT);
    if (this.state === 'glide' && this.suit && !this.fp && lake - surface(this.p.x, this.p.z) > .9 && this.p.y < lake + .35 && this.v.y < 1) this.mount(lake);
    if (water && this.state !== 'swim' && this.state !== 'climb' && this.state !== 'vault' && this.state !== 'board') { this.w.emit({ t: 'splash', p: { ...this.p }, v: Math.abs(this.v.y) }); /* head first he goes down, and the camera with him */ const fast = this.v.y < -9 && lake - bed > 4 || header && lake - bed > 2.6; this.v.y = header && fast ? Math.min(-4.5, this.v.y * .75) : this.v.y * (fast ? .62 : .3); this.set('swim'); this.stand('stand'); this.spin = 0; this.spinRate = 0; if (fast) { this.under = true; this.w.emit({ t: 'under', on: true }); } }
    if (this.fp) this.yaw = i.yaw;
    // standing and aiming at something behind him he turns round on the spot
    else if (this.aiming && this.state === 'ground' && this.stance !== 'prone' && !wants && this.speed < .5 && !this.kick) { const d = wrap(i.yaw - this.yaw); if (Math.abs(d) > .95) this.facing = true; if (this.facing) { this.yaw = wrap(this.yaw + Math.max(-7.5 * DT, Math.min(7.5 * DT, d))); if (Math.abs(d) < .12) this.facing = false; } } else this.facing = false;
    this.kicking(i);

    switch (this.state) {
      case 'swim': return this.swim(i, ml);
      case 'board': return this.ride(i, ml, lake);
      case 'ledge': return this.ledge(i, ml);
      case 'vault': return this.flow(i);
      case 'climb': { const k = Math.min(1, this.t / this.climbT), e = k * k * (3 - 2 * k), a = this.climbFrom, b = this.ledgeTop; this.p = v3(a.x + (b.x - a.x) * Math.max(0, e * 2 - 1), a.y + (b.y - a.y) * Math.min(1, e * 1.6), a.z + (b.z - a.z) * Math.max(0, e * 2 - 1)); this.body.setNextKinematicTranslation(this.p); if (k >= 1) { this.v = v3(); this.grounded = true; this.set('ground'); if (wants) { this.v.x = i.mx * 5; this.v.z = i.mz * 5; } } return; }
    }

    if (this.vaulting(i, ml)) return;
    // ---- wishes that work from several states
    if (this.grounded || this.state === 'wall') this.dashUsed = this.dashUsed && this.dashT > -.25;
    if (i.roll && (this.fp || !this.grounded) && (this.state === 'air' || this.state === 'ground' || this.state === 'dive')) this.dash(i);
    if (this.suit && !this.fp && i.jump && !this.grounded && this.coyote <= 0 && (this.state === 'air' || this.state === 'dive') && this.airTime > .12 && this.v.y < 6 && this.below() > 4.5) this.openWings(i); else if (this.state === 'glide' && i.jump && this.t > .3 && this.speed < 11) { this.closeWings(); this.buffer = 0; } else if (this.state === 'glide' && (i.roll || i.dive)) { this.closeWings(); i.dive = false; }
    this.wings += ((this.state === 'glide' ? 1 : 0) - this.wings) * Math.min(1, 9 * DT);
    if (!this.fp && i.dive && !this.diveUsed && ['ground', 'air', 'wall', 'slide', 'roll'].includes(this.state)) this.doDive(i);
    const can = this.grounded || this.coyote > 0;
    // a finger presses the button first and swipes later: a jump that has just begun still becomes the somersault
    if (i.flip && this.suit && !this.fp && (this.prep > 0 || this.state === 'air' && this.airTime < .3 && !this.spinRate && ['jump', 'double', 'triple'].includes(this.jumpKind))) { const y = this.v.y; this.prep = 0; this.buffer = 0; this.doFlip(i); this.v.y = Math.max(this.v.y - 1.5, Math.min(y + 1.5, this.v.y)); }
    if (this.prep > 0) { if (this.grounded || this.coyote > 0) this.spring(i); else this.prep = 0; }
    else if (this.buffer > 0 && this.state === 'wall') this.wallJump();
    else if (this.buffer > 0 && can && !(this.state === 'dive') && this.stance !== 'prone') this.tryJump(i);
    else if (this.buffer > 0 && can && this.stance === 'prone') { this.buffer = 0; this.stand('stand') || this.stand('crouch'); }

    if (this.grounded && (this.state === 'ground' || this.state === 'slide')) {
      if (i.prone && !this.fp) { if (this.stance === 'prone') this.stand('crouch') && this.stand('stand'); else { this.stand('prone'); this.set('ground'); this.move('prone'); } }
      else if (i.roll && !this.fp) this.doRoll(i);
      else if (i.crouch) {
        if (this.state === 'slide') { this.set('ground'); this.stand('stand') || this.stand('crouch'); }
        else if (!this.fp && this.speed > 4.6) { if (this.slideCool <= 0) { const k = Math.min(M.slideMax, this.speed + M.slideBoost) / this.speed; this.v.x *= k; this.v.z *= k; } this.slideCool = .8; this.stand('crouch'); this.set('slide'); this.move('slide'); }
        else if (this.stance !== 'stand') this.stand('stand'); else { this.stand('crouch'); this.move('crouch'); }
      }
      if (this.stance === 'crouch' && this.state === 'ground' && i.sprint && wants && !this.fp) this.stand('stand');
    }

    // ---- horizontal speed
    const dirx = wants ? i.mx / ml : 0, dirz = wants ? i.mz / ml : 0;
    if (this.state === 'ground') {
      const top = this.fp ? (this.stance === 'stand' ? (i.sprint ? M.fpRun : M.fpRun * .86) : M.fpCrouch) : this.stance === 'prone' ? M.prone : this.stance === 'crouch' ? M.crouch : this.top(i);
      let want = (this.guard ? Math.min(top, 4.6) : top) * Math.min(1, ml); if (!this.fp && this.stance === 'stand' && want > 2.2 && want < 2.9) want = this.speed > 2.55 ? 2.9 : 2.2;   // either he walks or he runs, nothing in between
      const sp = this.speed, along = sp > .1 ? (this.v.x * dirx + this.v.z * dirz) / sp : 1, stand = this.stance === 'stand' && !this.fp;
      const own = this.kick === 'stomp' ? this.stomped < KICK.stomp.free : (this.kick === 'round' || this.kick === 'spin') && this.kickAt < KICK[this.kick].free;
      if (own) { const k = this.kick !== 'stomp' && this.kickAt < KICK.step ? 1 : 0; this.v.x = k ? this.lunge.x : this.v.x * Math.exp(-22 * DT); this.v.z = k ? this.lunge.z : this.v.z * Math.exp(-22 * DT); this.brake = this.turnT = 0; }
      // half turn at speed: he plants a foot, sits into it and pushes off the other way
      else if (this.turnT <= 0 && stand && wants && sp > 5 && along < -.57 && this.prep <= 0) { this.turnT = DT; this.turned = false; this.yaw0 = this.yaw; const d = wrap(Math.atan2(-dirx, -dirz) - this.yaw); this.turnS = Math.abs(d) > 2.9 ? (this.gait < .5 ? 1 : -1) : Math.sign(d); this.move('turn'); }
      if (own) { /* the kick moves him */ } else if (this.turnT > 0) {
        this.turnT += DT; if (!stand || !wants || this.turnT > .75) this.turnT = 0; else if (!this.turned && along < 0 && sp > .8) { const n = Math.max(0, sp - M.stopTurn * DT); this.v.x *= n / sp; this.v.z *= n / sp; this.yaw = wrap(this.yaw0 + this.turnS * 1.35 * Math.min(1, this.turnT / .11)); }
        else { this.turned = true; const to = Math.atan2(-dirx, -dirz); let d = wrap(to - this.yaw); if (d * this.turnS < -1.6) d += this.turnS * Math.PI * 2; this.yaw = wrap(this.yaw + Math.max(-12 * DT, Math.min(12 * DT, d))); const n = Math.min(want, Math.max(0, along) * sp + 50 * DT); this.v.x = dirx * n; this.v.z = dirz * n; if (n > want * .6 && Math.abs(d) < .5) { this.turnT = 0; this.gait = this.turnS > 0 ? .7 : .2; } }
      } else {
        if (wants || sp < .3) this.brake = 0; else if (!this.brake && stand && sp > 4.6) { this.brake = sp > 9 ? 2 : 1; this.brakeT = 0; if (this.brake > 1) this.move('skid'); } this.brakeT += DT;
        const keep = !this.fp && sp > want && wants ? 9 : wants ? (this.fp || along < .9 ? M.steer : M.accel) : this.brake > 1 ? M.skid : M.decel;   // speed from tricks fades slowly
        const tx = dirx * want, tz = dirz * want, dx = tx - this.v.x, dz = tz - this.v.z, d = Math.hypot(dx, dz), s = Math.min(1, keep * DT / (d || 1));
        if (!this.fp && sp > want && wants) { const n = Math.max(want, sp - 9 * DT), a = Math.atan2(this.v.x, this.v.z), b = Math.atan2(dirx, dirz), c = a + Math.max(-9 * DT, Math.min(9 * DT, wrap(b - a))); this.v.x = Math.sin(c) * n; this.v.z = Math.cos(c) * n; }
        else { this.v.x += dx * s; this.v.z += dz * s; }
        if (!this.fp && wants) this.yaw += wrap(Math.atan2(-dirx, -dirz) - this.yaw) * Math.min(1, M.turn * DT);
      }
      this.spin = 0; this.spinRate = 0;
    } else if (this.state === 'slide' || this.state === 'belly') {
      const n = this.normal, g = M.gravity * 1.02, sp = this.speed; this.v.x += n.x * n.y * g * DT; this.v.z += n.z * n.y * g * DT;
      const roof = !this.room(TALL), hill = sp > .1 ? (n.x * this.v.x + n.z * this.v.z) / sp : 0, h = roof ? 1 : Math.max(0, Math.min(1, (hill - .03) / .11)), flat = this.suit ? M.slideFlat : M.human.slideFlat, fr = (this.state === 'belly' ? 7.5 : (flat + (M.slideFriction - flat) * h) * Math.min(1, .35 + this.t / .25)) * DT, s2 = this.speed || 1, deep = lake - this.p.y, wet = deep > .1 ? 34 * Math.min(1, deep / .55) * DT : 0, k = Math.max(0, s2 - fr - wet) / s2 * Math.min(1, M.slideMax / s2); this.v.x *= k; this.v.z *= k;
      if (wants && sp > 1) { const a = Math.atan2(this.v.x, this.v.z), b = Math.atan2(dirx, dirz), l = this.speed, c = a + Math.max(-1.9 * DT, Math.min(1.9 * DT, wrap(b - a))); this.v.x = Math.sin(c) * l; this.v.z = Math.cos(c) * l; }
      if (this.speed > 1) this.yaw += wrap(Math.atan2(-this.v.x, -this.v.z) - this.yaw) * Math.min(1, 12 * DT);
      if (roof) { if (this.speed < 4.5 && !wet) { const f = this.fwd(); this.v.x = f.x * 4.5; this.v.z = f.z * 4.5; } }        // never get stuck under a slab
      else if (this.speed < (wants && this.state === 'slide' && !i.crouchHeld ? this.suit ? M.slideRun : M.human.slideRun : M.slideMin)) { this.set('ground'); if (this.stance !== 'crouch' || !i.crouchHeld) this.stand('stand') || this.stand('crouch'); }
      if (this.state === 'belly' && (i.crouch || i.roll)) this.doRoll(i);
    } else if (this.state === 'roll') {
      const f = this.fwd(); if (wants) this.yaw += wrap(Math.atan2(-dirx, -dirz) - this.yaw) * 5 * DT; const s = Math.max(7, this.speed * (1 - .5 * DT)); this.v.x = f.x * s; this.v.z = f.z * s;
      if (this.t > M.rollTime * M.rollUp && this.stance !== 'stand' && this.grounded && !i.crouchHeld && this.stand('stand')) { this.gait = this.front > 0 ? .52 : .02; this.w.emit({ t: 'step', side: this.front }); }   // the first foot comes down: he runs on out of the roll
      if (this.t > M.rollTime) { this.spin = 0; this.spinRate = 0; if (i.crouchHeld && this.speed > 5) this.set('slide'); else { this.set(this.grounded ? 'ground' : 'air'); this.stand('stand') || this.stand('crouch'); } }
    } else if (this.state === 'glide') this.fly(i, ml);
    else if (this.lockAir <= 0) {                                                                         // air
      const top = this.fp ? M.fpRun : Math.max(this.top(i), Math.min(this.speed, 24)), a = (this.state === 'dive' ? 7 : this.fp ? 18 : M.airAccel) * DT;
      if (wants) { this.v.x += dirx * a * ml; this.v.z += dirz * a * ml; const s = this.speed; if (s > top) { this.v.x *= top / s; this.v.z *= top / s; } }
      else { const s = this.speed, k = s > 0 ? Math.max(0, s - 5 * DT) / s : 0; if (this.state !== 'dive') { this.v.x *= k; this.v.z *= k; } }
      if (!this.fp && wants && this.state === 'air' && !this.spinRate && !this.kick) this.yaw += wrap(Math.atan2(-dirx, -dirz) - this.yaw) * Math.min(1, 7 * DT);
      if (this.state === 'dive' && this.speed > 1) this.yaw += wrap(Math.atan2(-this.v.x, -this.v.z) - this.yaw) * Math.min(1, 10 * DT);
    }

    // ---- vertical speed
    if (this.state === 'glide') this.airTime += DT; else if (this.grounded && this.v.y <= 0) { const n = this.normal; this.v.y = -2 - Math.max(0, n.x * this.v.x + n.z * this.v.z) / Math.max(.4, n.y); } else {   // follow the slope downhill
      this.airTime += DT; if (!i.jumpHeld && this.jumpKind !== 'geyser' && this.v.y > 3 && ['jump', 'double', 'triple'].includes(this.jumpKind) && this.state === 'air') this.cut = true;
      const vy = this.v.y, held = i.jumpHeld && !this.cut, arc = !this.fp && this.state === 'air' && ['jump', 'double', 'triple'].includes(this.jumpKind) && this.airTime < 1.6;
      let g = M.gravity * (vy < 0 ? M.fallMul : this.cut ? M.cutMul : 1) * (held && Math.abs(vy) < 3.4 ? M.float : 1);   // holding the button lets him hang at the top for a moment
      if (arc) { let k = Math.max(0, Math.min(1, (Math.abs(vy) - M.hangFrom) / (M.hangTo - M.hangFrom))); k = k * k * (3 - 2 * k); const slow = held ? M.hang : M.soft; g = vy > 0 && this.cut ? M.cut : slow + ((vy > 0 ? M.rise : M.drop) - slow) * k; }
      this.v.y = Math.max(-M.maxFall * Math.sqrt(this.light), vy - g * this.light * DT); if (this.kick === 'stomp' && this.state === 'air') { if (this.kickAt < KICK.stomp.hit) this.v.y = 2.4 - this.kickAt * 16; else this.v.y = Math.min(this.v.y, -(this.suit ? KICK.down : KICK.human.down)); }
      if (this.state === 'wall') this.v.y = Math.max(this.v.y, -M.wallFall);
    }
    if (this.dashT > 0) this.v.y = Math.max(this.v.y, .4);
    if (this.spinRate) { this.spin += this.spinRate * DT; const turns = this.jumpKind === 'triple' && this.state === 'air' ? 2 : 1; if (Math.abs(this.spin) >= Math.PI * 2 * turns) { this.spin = 0; this.spinRate = 0; } }

    // ---- move through the world
    const up = this.v.y > .5; if (up) this.kcc.disableSnapToGround(); else this.kcc.enableSnapToGround(this.grounded ? .45 : .12);
    const want = v3(this.v.x * DT + this.push.x, this.v.y * DT, this.v.z * DT + this.push.z), pushed = this.push.x || this.push.z; this.push = v3();
    this.kcc.computeColliderMovement(this.col, want, undefined, G_PLAYER);
    let mv = this.kcc.computedMovement(); const was = this.grounded; let g = this.kcc.computedGrounded() && !up;
    // the solver sometimes sticks on perfectly flat ground: nothing steep was touched, so try again slightly lifted
    if (was && !up && Math.hypot(mv.x, mv.z) < Math.hypot(want.x, want.z) * .6 && !this.steep()) { this.kcc.disableSnapToGround(); this.kcc.computeColliderMovement(this.col, v3(want.x, .03, want.z), undefined, G_PLAYER); mv = this.kcc.computedMovement(); g = true; }
    // slow against a step: the solver only climbs it with a run-up, so it gets one
    { const w = Math.hypot(want.x, want.z), d = Math.hypot(mv.x, mv.z); if (was && !up && ml > .3 && this.state === 'ground' && this.stance !== 'prone' && w > .001 && w < .12 && d < w * .6) { const x = want.x / w, z = want.z / w, h = this.w.ray(v3(this.p.x + x * .45, this.p.y + .62, this.p.z + z * .45), v3(0, -1, 0), .60, G_WORLD, this.body); if (h && h.t > .05 && h.n.y > .85) { this.kcc.computeColliderMovement(this.col, v3(x * .12, want.y, z * .12), undefined, G_PLAYER); const m = this.kcc.computedMovement(); if (m.y > .004 && m.y < .5 && Math.hypot(m.x, m.z) > d) { mv = m; g = true; } } } }
    this.p = v3(this.p.x + mv.x, this.p.y + mv.y, this.p.z + mv.z); this.body.setNextKinematicTranslation(this.p);
    const wantH = Math.hypot(want.x, want.z), gotH = Math.hypot(mv.x, mv.z);
    if (wantH > .001 && gotH < wantH * .97 && this.state !== 'wall' && !pushed) { const k = g ? .25 : 1; this.v.x += (mv.x / DT - this.v.x) * (gotH < wantH * .6 ? 1 : k); this.v.z += (mv.z / DT - this.v.z) * (gotH < wantH * .6 ? 1 : k); }
    if (up && mv.y < want.y * .5) this.v.y = Math.min(this.v.y, 0);
    const eye = v3(this.p.x, this.p.y + .35, this.p.z), dn = this.w.ray(eye, v3(0, -1, 0), .95, G_PLAYER, this.body); this.normal = dn && dn.n.y > .3 ? dn.n : v3(0, 1, 0);
    // on the side of a cliff only his hip touches the ground, far above the place where his feet would be: that is no place to stand
    if (g && !dn) { const far = this.w.ray(eye, v3(0, -1, 0), 2.2, G_PLAYER, this.body); if (far && far.n.y < .55 && far.n.y > .05) this.normal = far.n; }
    if (!g && was && !up && dn && dn.t < .35 + .14 && dn.n.y > .62) g = true;                               // tiny gaps are still ground
    if (g && this.normal.y < .55 && this.state !== 'slide') { g = false; this.v.x += this.normal.x * 14 * DT; this.v.z += this.normal.z * 14 * DT; }
    if (this.p.y < surface(this.p.x, this.p.z) - 1.5) { this.p.y = surface(this.p.x, this.p.z) + .1; this.v.y = 0; this.body.setTranslation(this.p, true); }

    if (this.state === 'glide' && (g || wantH > .05 && gotH < wantH * .55)) { this.closeWings(); if (g) { this.v.y = Math.max(this.v.y, -8); this.chain = 0; } }
    if (g && !was) this.land(i); else if (!g && was && !up) { this.coyote = M.coyote; this.airTime = 0; this.jumpKind = 'fall'; if (this.state === 'ground' || this.state === 'slide' && this.normal.y > .98) this.set('air'); }
    this.grounded = g; if (!g) this.brake = this.turnT = 0; this.coyote -= DT; if (g && this.state === 'air') this.set('ground');
    if (!g && this.state === 'ground') { if (this.stance === 'prone' || this.stance === 'crouch') this.stand('stand'); this.set('air'); }
    if (!g && this.state === 'slide' && this.airTime > .35) this.set('air');
    if (!g && !this.fp && this.kick !== 'stomp' && (this.state === 'air' || this.state === 'wall' || this.state === 'dive')) this.walls(i, ml);
    if (g && this.onFeet) this.walk(gotH);
  }

  /** the step cycle runs with the distance; the sound and the print come exactly when a foot comes down */
  private walk(d: number) {
    if (this.speed < .35 || this.brake || this.turnT > 0) { if (!this.rested) this.front = (this.brake ? this.gait < .5 : Math.abs(this.gait - .5) < .25) ? 1 : -1; this.rested += DT; if (this.rested > .12 && this.turnT <= 0) this.gait = this.front > 0 ? .68 : .18; /* the foot behind him makes the first step */ return; } this.rested = 0;
    const a = this.gait, b = a + d / stride(this.speed, this.stance); if (a < .5 && b >= .5) this.w.emit({ t: 'step', side: 1 }); if (b >= 1) this.w.emit({ t: 'step', side: -1 }); this.gait = b % 1;
  }
  private steep() { for (let k = 0; k < this.kcc.numComputedCollisions(); k++) { const c = this.kcc.computedCollision(k); if (c && Math.abs(c.normal1.y) < .7) return true; } return false; }
  private land(i: Intent) {
    const v = -this.v.y; this.w.emit({ t: 'land', v }); this.sinceLand = 0; this.diveUsed = false; this.spin = 0; this.spinRate = 0; if (this.jumpKind === 'triple' || this.jumpKind === 'fall') this.chain = 0;
    if (this.kick === 'stomp' && this.state === 'air') return this.pound(v); if (this.fp) { this.set('ground'); return; } if (this.kick === 'fly') this.chain = 0;
    if (this.state === 'slide' || this.state === 'belly' || this.state === 'roll') return;
    if (this.state === 'dive') { if (i.crouchHeld || !this.suit) this.doRoll(i); else { this.set('belly'); this.stance = 'prone'; this.resize(FLAT); this.move('belly'); } return; }
    if (i.crouchHeld && this.speed > 4) { if (v > 12) this.doRoll(i); else { this.stand('crouch'); this.set('slide'); this.move('slide'); } return; }
    this.set('ground'); this.brake = this.turnT = this.prep = 0; if (this.speed > 2) this.gait = this.lead < 0 !== this.swap ? .52 : .02; else { this.gait = .18; this.front = -1; } if (v > M.hardLand) { this.stun = .45; this.v.x *= .2; this.v.z *= .2; this.move('hardland'); }
  }
  private wallJump() { const n = this.wallN; this.v.x = n.x * M.wallOut; this.v.z = n.z * M.wallOut; this.yaw = Math.atan2(-n.x, -n.z); this.lockAir = .22; this.launch(M.wallUp, 'walljump'); this.diveUsed = false; this.w.emit({ t: 'jump', n: 1 }); }
  private walls(i: Intent, ml: number) {
    const dir = this.state === 'wall' ? v3(-this.wallN.x, 0, -this.wallN.z) : ml > .3 ? v3(i.mx / ml, 0, i.mz / ml) : this.speed > 2 ? v3(this.v.x / this.speed, 0, this.v.z / this.speed) : this.fwd();
    const chest = this.w.ray(v3(this.p.x, this.p.y + 1.15, this.p.z), dir, R + .34, G_WORLD, this.body), knee = this.w.ray(v3(this.p.x, this.p.y + .5, this.p.z), dir, R + .34, G_WORLD, this.body), hit = chest ?? knee;
    // just missed the edge by a few centimetres: he still makes it
    if (!hit && this.state === 'air' && ml > .3 && this.v.y < 4.5 && this.v.y > -6 && !this.w.ray(v3(this.p.x, this.p.y + .1, this.p.z), v3(0, -1, 0), .7, G_WORLD, this.body)) { const h = this.w.ray(v3(this.p.x, this.p.y + .04, this.p.z), dir, R + .34, G_WORLD, this.body); if (h && Math.abs(h.n.y) < .35) { const t = this.w.ray(v3(this.p.x + dir.x * (h.t + .15), this.p.y + .75, this.p.z + dir.z * (h.t + .15)), v3(0, -1, 0), .73, G_WORLD, this.body); if (t && t.t > .05 && t.n.y > .75) this.v.y = Math.max(this.v.y, Math.sqrt(36 * (.80 - t.t))); } }
    if (hit) this.wallD = hit.t; if (!hit || Math.abs(hit.n.y) > .35) { if (this.state === 'wall') { this.set('air'); this.jumpKind = 'fall'; } return; }
    const n = v3(hit.n.x, 0, hit.n.z), l = Math.hypot(n.x, n.z); n.x /= l; n.z /= l;
    // an edge within reach?
    if (this.noGrab <= 0 && this.v.y < 4.5) {
      const ox = this.p.x - n.x * (R + .42), oz = this.p.z - n.z * (R + .42), top = this.w.ray(v3(ox, this.p.y + 2.5, oz), v3(0, -1, 0), 2.1, G_WORLD, this.body);
      if (top && top.t > .05 && top.n.y > .75 && !this.w.ray(v3(this.p.x, this.p.y + 2.45, this.p.z), dir, .8, G_WORLD, this.body)) {
        const y = this.p.y + 2.5 - top.t; if (!this.w.ray(v3(ox, y + .1, oz), v3(0, 1, 0), 1.0, G_WORLD, this.body)) {
          this.ledgeTop = v3(ox - n.x * .12, y + .02, oz - n.z * .12); this.wallN = n; this.v = v3(); this.spin = 0; this.spinRate = 0; this.diveUsed = false; this.yaw = Math.atan2(n.x, n.z);
          if (y - this.p.y < 1.25) { this.climbFrom = { ...this.p }; this.climbT = .20 + .18 * (y - this.p.y); this.stand('stand'); this.set('climb'); this.move('vault'); return; }
          this.p.y = y - 1.72; this.set('ledge'); this.stand('stand'); this.move('ledge'); this.body.setNextKinematicTranslation(this.p); return;
        }
      }
    }
    // a wall is something he can brace himself against with hands and feet, and taller than he can climb over. Rocks at knee height are none, and it takes the suit
    const into = ml > .3 && (i.mx * n.x + i.mz * n.z) / ml < -.25, wall = this.suit && chest && knee && Math.abs(chest.n.y) < .3 && !!this.w.ray(v3(this.p.x, this.p.y + 1.9, this.p.z), dir, R + .7, G_WORLD, this.body);
    if (this.state === 'wall' && !wall) { this.set('air'); this.jumpKind = 'fall'; return; }
    if (this.state !== 'wall') { if (wall && into && this.v.y < 1.5 && this.airTime > .12) { this.wallN = n; this.set('wall'); this.spin = 0; this.spinRate = 0; this.stand('stand'); this.yaw = Math.atan2(n.x, n.z); this.v.x = this.v.z = 0; this.move('wall'); } }
    else { this.wallN = n; if (ml > .3 && !into) { this.set('air'); this.jumpKind = 'fall'; } }
  }
  /** Something low in his way, and he is running: he does not stop at it, he flows over it, or up onto it if it is long. It takes real speed and the stick pushed towards it. */
  private vaulting(i: Intent, ml: number) {
    const sp = this.speed, air = this.state === 'air', { p, over: o } = this; if (this.fp || ml < .6 || sp < (this.suit ? 5.4 : 4.8) || this.noGrab > 0 || this.guard || this.stun > 0 || this.kick || this.prep > 0 || this.spinRate || this.dashT > 0) return false;
    if (air ? this.v.y > 5 || this.airTime < .1 || this.jumpKind === 'geyser' || this.jumpKind === 'walljump' : this.state !== 'ground' || !this.grounded || this.stance !== 'stand' || this.turnT > 0 || this.brake > 0 || this.buffer > 0) return false;
    const x = this.v.x / sp, z = this.v.z / sp; if ((x * i.mx + z * i.mz) / ml < .8) return false;
    const ray = (s: number, y: number, d: V3, l: number) => this.w.ray(v3(p.x + x * s, p.y + y, p.z + z * s), d, l, G_WORLD, this.body), D = v3(x, 0, z), DN = v3(0, -1, 0), UP = v3(0, 1, 0), see = R + .2 + sp * .14, tall = ray(0, air ? .12 : .5, D, see), hit = tall ?? (air ? null : ray(0, .27, D, see)); if (!hit || Math.abs(hit.n.y) > .35 || x * hit.n.x + z * hit.n.z > -.48) return false;
    /** how high whatever lies at that distance is */ const high = (s: number) => { const q = ray(s, 2.3, DN, 4); if (!q) return -9; if (2.3 - q.t > h) { h = 2.3 - q.t; at = s; flat = q.n.y; } return 2.3 - q.t; }, near = hit.t; let h = -9, at = near, flat = 0;
    // its highest place: a wall has it right at the front, a round stone in the middle
    for (let s = near + .14; s < near + 1.1; s += .16) if (high(s) < h - .42) break; if (flat < .7 || h > (this.suit ? 1.35 : 1.15) || h < (air ? -.05 : tall ? .45 : .33)) return false; const gone = Math.max(.12, Math.min(.42, h * .7));
    if (air) { const T = Math.max(0, near - R) / sp; if (this.v.y * T - 15 * T * T > h + .06) return false; /* he gets over it anyway */ } if (ray(at, h + .2, UP, 1.2)) return false;
    let far = 0; { const top = h; for (let s = at + .16; s < near + 1.75; s += .2) { const y = high(s); if (y > top + .3) return false; if (y < top - gone) { far = s; break; } } h = top; }
    let len = near + .62 + sp * .03, y = 0; o.floor = true;
    if (far) { len = far + .45 + sp * .07; if (ray(0, h + .4, D, len + R) || ray(0, h + 1.15, D, len + R)) return false; const g = ray(len, h + .3, DN, h + 3.3); y = g && g.n.y > .6 ? h + .3 - g.t : -9; if (y > h - gone * .8) return false; if (y < h - 1.5 || waterAt(p.x + x * len, p.z + z * len) > p.y + y + .8) { o.floor = false; y = h - 1.1; } }
    else { const top = h; y = high(len); h = top; if (Math.abs(y - h) > .3 || ray(len, y + .1, UP, 1.7) || ray(0, h + .5, D, len + R)) return false; }
    // the curve he flies: over the thing his hips are low, because his legs are beside it or between his hands
    { const k = (far ? (near + far) / 2 : near) / len, m = far ? h - .42 : h - .16; o.c2 = Math.min(-.15, (m - y * k) / (k * k - k)); o.c1 = y - o.c2; }
    const list = far ? h < .5 ? [3] : this.suit ? h < .72 ? [3, 0, 2] : [0, 1, 2] : h < .72 ? [3, 0] : [0, 1] : h < .6 ? [11] : h < .8 ? [11, 10] : [10], way = this.way(list); o.kind = way;
    { const a = x * hit.n.z - z * hit.n.x; o.side = Math.abs(a) > .25 ? Math.sign(a) : this.gait < .5 ? 1 : -1; } o.a = { ...p }; o.d = D; o.len = len; o.top = p.y + h; o.near = near; o.far = far; o.v = Math.max(sp, 6); o.time = Math.max(.36, Math.min(.6, len / sp * 1.12)); o.hop = false; this.vaults++;
    this.yaw = Math.atan2(-x, -z); this.wallN = v3(hit.n.x, 0, hit.n.z); this.spin = 0; this.brake = this.turnT = 0; this.diveUsed = this.dashUsed = false; this.stand('stand'); this.grounded = false; this.set('vault'); this.move('vault'); return true;
  }
  /** one of these ways, but not one of the last ones */
  private way(list: number[]) { const old = this.vaulted; this.dice = (this.dice * 73 + 41) % 1009; const rest = list.filter(k => !old.includes(k)), from = rest.length ? rest : list, k = from[this.dice % from.length]; old.push(k); if (old.length > (this.suit ? 2 : 1)) old.shift(); return k; }
  private flow(i: Intent) {
    const o = this.over, k = Math.min(1, this.t / o.time), s = k + .18 * Math.sin(k * Math.PI * 2) / (Math.PI * 2), was = this.p; if (i.jump) o.hop = true; this.p = v3(o.a.x + o.d.x * o.len * s, o.a.y + (o.c1 + o.c2 * s) * s, o.a.z + o.d.z * o.len * s); this.body.setNextKinematicTranslation(this.p); this.v = v3(o.d.x * o.v, (this.p.y - was.y) / DT, o.d.z * o.v); this.grounded = false; if (k < 1) return;
    this.noGrab = .12; this.normal = v3(0, 1, 0); this.sinceLand = 0; this.chain = 0; if (o.floor) { const v = -this.v.y; this.v.y = 0; this.grounded = true; this.set('ground'); this.gait = o.side > 0 ? .02 : .52; this.w.emit({ t: 'land', v: Math.max(4, Math.min(6.5, v)) }); this.w.emit({ t: 'step', side: o.side > 0 ? -1 : 1 }); if (o.hop) this.buffer = M.buffer; } else { this.v.y = Math.max(-6, this.v.y); this.airTime = .15; this.coyote = M.coyote; if (o.hop) this.buffer = M.buffer; this.jumpKind = 'vault'; this.set('air'); }
  }
  private ledge(i: Intent, ml: number) {
    this.v = v3(); this.body.setNextKinematicTranslation(this.p); const n = this.wallN, d = ml > .3 ? (i.mx * n.x + i.mz * n.z) / ml : 0;
    if (this.buffer > 0 && d > .4) { this.noGrab = .3; this.wallJump(); return; }
    if (this.buffer > 0 || d < -.5 && this.t > .22) { this.buffer = 0; this.climbFrom = { ...this.p }; this.climbT = .42; this.set('climb'); this.move('climb'); return; }
    if (i.crouch || i.dive) { this.noGrab = .45; this.jumpKind = 'fall'; this.set('air'); }
  }
  /** On the surface he floats. Crouch or dive takes him under; there he swims where the camera looks, jump rises, crouch sinks, roll is a jet burst. Fast through the surface = a leap. */
  private swim(i: Intent, ml: number) {
    this.stance = 'stand'; const lake = waterAt(this.p.x, this.p.z), bed = surface(this.p.x, this.p.z), depth = lake - 1.32 - this.p.y; this.jet -= DT;
    if (!this.under && (i.crouchHeld || i.dive || i.crouch) && lake - bed > 2.6) { this.under = true; this.v.y = Math.min(this.v.y, i.dive ? -7 : -4); this.w.emit({ t: 'under', on: true }); if (i.dive) this.move('dive'); }
    if (this.under) {
      const f = this.fwd2(i.yaw), a = i.mx * f.x + i.mz * f.z, P = Math.abs(i.pitch) < .1 && !this.fp ? 0 : i.pitch, c = Math.cos(P), top = M.swim * (this.suit ? 1.2 : .9) * (this.guard ? .6 : i.sprint ? 1.7 : 1);
      let x = i.mx - f.x * a * (1 - c), z = i.mz - f.z * a * (1 - c), y = Math.sin(P) * a + (i.jumpHeld ? .9 : 0) - (i.crouchHeld ? .9 : 0); const l = Math.hypot(x, y, z); if (l > 1) { x /= l; y /= l; z /= l; }
      if (i.roll && this.suit && this.jet <= 0) { this.jet = 1.05; this.dashT = .24; if (l < .2) { x = f.x * c; z = f.z * c; y = Math.sin(P); } this.v = v3(x * 19, y * 19, z * 19); this.move('jet'); this.w.emit({ t: 'dash' }); }
      const k = (l > .1 ? 3.2 : 1.7) * (this.dashT > 0 ? .2 : 1) * DT; this.v.x += (x * top - this.v.x) * k; this.v.z += (z * top - this.v.z) * k; this.v.y += (y * top + (l > .1 ? 0 : .12) - this.v.y) * k;
      if (Math.hypot(x, z) > .15 && !this.fp) this.yaw += wrap(Math.atan2(-x, -z) - this.yaw) * 6 * DT;
      if (airAt(this.p.x, this.p.y + 1, this.p.z)) { const was = this.air; this.air = Math.min(this.airMax, this.air + this.airMax * .45 * DT); if ((this.pant -= DT) < 0 && was < this.airMax - 1) { this.pant = .5; this.w.emit({ t: 'breath' }); } } else { const was = this.air; this.air -= DT; if (was > 30 && this.air <= 30 || was > 10 && this.air <= 10) this.w.emit({ t: 'airlow' }); }
      if (this.air <= 0) { this.air = 0; this.calm = 3; this.hp -= 11 * DT; if (this.hp <= 0) { this.hp = 0; this.dead = 2; this.w.emit({ t: 'die' }); } }
      if (depth < 0 && this.v.y > -2) { const s = Math.hypot(this.v.x, this.v.y, this.v.z); this.under = false; this.w.emit({ t: 'under', on: false }); if (this.v.y > 4.4 && s > 6.5 && this.room(TALL)) { const up = Math.min(13.5, this.v.y * 1.05 + 4.2), h = Math.hypot(this.v.x, this.v.z) || 1, g = Math.min(14, h + 2.5); this.v.x *= g / h; this.v.z *= g / h; this.w.emit({ t: 'splash', p: { ...this.p, y: lake }, v: 9 }); this.launch(up, this.fp ? 'jump' : 'leap', this.fp || !this.suit ? 0 : -Math.PI * 2 / .95); this.p.y += .15; this.dashUsed = false; return; } }
    } else {
      if (i.kick && this.suit && lake - bed > .9 && depth < .6) { this.mount(lake); return; }
      const top = M.swim * (i.sprint ? 1.5 : 1); this.v.x += (i.mx * top - this.v.x) * 3 * DT; this.v.z += (i.mz * top - this.v.z) * 3 * DT; if (ml > .1 && !this.fp) this.yaw += wrap(Math.atan2(-i.mx, -i.mz) - this.yaw) * 6 * DT;
      this.v.y += (depth * 14 - this.v.y * 4.5) * DT; if (this.buffer > 0 && depth < .5) { this.launch(9.2, 'jump'); this.p.y += .1; return; }
    }
    this.kcc.disableSnapToGround(); const m0 = v3(this.v.x * DT + this.push.x, this.v.y * DT, this.v.z * DT + this.push.z); this.push = v3(); this.kcc.computeColliderMovement(this.col, m0, undefined, G_PLAYER); const m = this.kcc.computedMovement();
    this.p = v3(this.p.x + m.x, this.p.y + m.y, this.p.z + m.z); this.body.setNextKinematicTranslation(this.p); this.grounded = false; if (Math.abs(m.y) < Math.abs(m0.y) * .5) this.v.y *= .6;
    const floor = surface(this.p.x, this.p.z); if (this.p.y < floor) { this.p.y = floor + .02; this.v.y = Math.max(0, this.v.y); } if (floor > lake - 1.15 && this.p.y < floor + .4) { this.set('ground'); this.grounded = true; }
  }
  private fwd2(yaw: number) { return v3(-Math.sin(yaw), 0, -Math.cos(yaw)); }
  // ---------------------------------------------------------------- kicks
  /** One button, and the moment decides: on the spot a round kick that steps up to the target, the second tap turns it into a spin, out of the run he flies feet first,
   *  while he still rises, too, and later in the air he comes straight down and bounces off whatever he hits. */
  private kicking(i: Intent) {
    if (this.kick) {
      this.kickAt += DT; const air = this.state === 'air', n = this.kick; if (n === 'stomp') { this.kickT = air ? 9 : KICK.stomp.len - this.stomped; if (!air && this.stomped > 1) this.kickT = 0; } else this.kickT = KICK[n].len - this.kickAt;
      if (this.kickT <= 0 || n === 'fly' && !air || (n === 'round' || n === 'spin') && this.state !== 'ground' || n === 'stomp' && this.state !== 'air' && this.state !== 'ground') this.endKick(); else this.foot(i);
    } else this.kickAt += DT;
    this.wantKick = i.kick ? .28 : this.wantKick - DT; if (this.wantKick <= 0 || ['ledge', 'climb', 'vault', 'swim', 'roll', 'dive', 'belly', 'board'].includes(this.state) || this.stance === 'prone' || this.fp && this.state === 'glide' || (this.kick === 'stomp' ? this.state === 'air' || this.stomped < .22 : this.kick && this.kickAt < KICK[this.kick].next)) return; this.wantKick = 0; this.startKick(i);
  }
  private startKick(i: Intent) {
    const l = Math.hypot(i.mx, i.mz), w = l > .2, d = w ? v3(i.mx / l, 0, i.mz / l) : this.fwd(), at = v3(this.p.x, this.p.y + .9, this.p.z), begin = (n: KickKind) => { this.kick = this.after = n; this.kickAt = 0; this.kickT = n === 'stomp' ? 9 : KICK[n as 'fly'].len; this.kicked = false; this.kicks++; this.prep = this.brake = this.turnT = 0; this.w.emit({ t: 'kick', p: { ...this.p }, hit: false, go: true, kind: n }); };
    if (this.fp) {   // through his own eyes: right, left, and the heel from above; out of the air with both feet, and straight down if he looks down
      const f = this.fwd(), up = !this.grounded && this.coyote <= 0, goal = this.w.near(at, f, up ? 6 : 3.2, up ? .82 : .75);
      if (up && i.pitch < -.62 && this.v.y < 3) { this.v.x *= .3; this.v.z *= .3; this.jumpKind = 'stomp'; begin('stomp'); this.move('stomp'); return; }
      if (up) {   // where he looks, or right at what is there
        const s = Math.max(KICK.speed, Math.min(16, this.speed)), g = goal && goal.d > .1 ? goal : null, x = g ? (g.p.x - at.x) / g.d : f.x, z = g ? (g.p.z - at.z) / g.d : f.z, t = g ? Math.max(.06, (g.d - g.r - .5) / s) : 0;
        this.v.x = x * s; this.v.z = z * s; this.v.y = g ? Math.max(-10, Math.min(9, (g.p.y - at.y) / t + M.gravity / 2 * t)) : i.pitch < -.25 ? Math.sin(i.pitch) * s : Math.max(this.v.y, 2.6); this.dashT = 0; this.jumpKind = 'flykick'; begin('fly'); return;
      }
      this.row = this.kickAt < KICK.chain && this.after === 'snap' ? this.row + 1 : 0; if (goal) { const far = Math.max(0, Math.min(1.7, goal.d - goal.r - .8)) * 6.5; this.v.x += f.x * far; this.v.z += f.z * far; } if (this.stance === 'crouch') this.stand('stand'); begin(this.row >= 2 ? 'axe' : 'snap'); return;
    }
    if (this.state === 'wall') { this.wallJump(); d.x = this.wallN.x; d.z = this.wallN.z; }
    const air = !this.grounded && this.coyote <= 0 || this.state === 'glide', run = this.state === 'slide' || w && this.speed > 3.2, goal = this.w.near(at, d, air || run ? 6 : 2.6, air || run ? .82 : .5);
    if (air && this.v.y < 3 && !(goal && Math.abs(goal.p.y - at.y) < 1.3) || this.state === 'glide') {   // straight down
      if (this.state === 'glide') this.closeWings(); if (!this.stand('stand')) this.stand('crouch'); this.v.x *= .3; this.v.z *= .3; this.spin = this.spinRate = 0; this.dashT = 0; this.jumpKind = 'stomp'; begin('stomp'); this.move('stomp'); return;
    }
    if (goal && goal.d > .1) { d.x = (goal.p.x - at.x) / goal.d; d.z = (goal.p.z - at.z) / goal.d; } this.yaw = Math.atan2(-d.x, -d.z);
    if (air || run) {   // feet first
      const s = Math.max(KICK.speed, Math.min(16, this.speed)), t = goal ? Math.max(.06, (goal.d - goal.r - .5) / s) : 0, up = goal ? Math.max(air ? 1 : 3, Math.min(9, (goal.p.y - at.y) / t + M.gravity / 2 * t)) : air ? Math.max(this.v.y, 2.6) : KICK.hop;
      this.dashT = 0; this.v.x = d.x * s; this.v.z = d.z * s; this.launch(up, 'flykick'); if (!this.lead) this.lead = 1; begin('fly'); return;
    }
    const chain = this.after === 'round' && this.kickAt < KICK.chain, n = chain && this.row > (this.suit ? 0 : 1) ? 'spin' : 'round'; if (this.stance !== 'stand' && !this.stand('stand')) return; this.row = n === 'spin' ? 0 : chain ? this.row + 1 : 1;
    // the step of the standing leg brings him to the target, but never over an edge
    let far = goal ? Math.max(0, Math.min(2.2, goal.d - goal.r - .62)) : w ? .75 : n === 'spin' ? 0 : .3; if (!goal && !this.w.ray(v3(this.p.x + d.x * (far + .35), this.p.y + .5, this.p.z + d.z * (far + .35)), v3(0, -1, 0), 1.3, G_WORLD, this.body)) far = 0;
    this.lunge = v3(d.x * far / KICK.step, 0, d.z * far / KICK.step); begin(n); this.move(n === 'spin' ? 'spinkick' : 'kick');
  }
  /** everything in front of the foot is hit when the leg is long, and for a few steps after that */
  private foot(i: Intent) {
    const n = this.kick as 'fly', K = KICK[n]; if (this.kicked || this.kickAt < K.hit || this.kickAt > K.till) return; const f = this.fp && n === 'fly' && this.speed > 1 ? v3(this.v.x / this.speed, 0, this.v.z / this.speed) : this.fwd(), k = this.suit ? 1 : KICK.human.power, down = this.kick === 'stomp', o = this.kick === 'spin' ? 0 : .3, p = down ? v3(this.p.x, this.p.y + .4, this.p.z) : v3(this.p.x + f.x * o, this.p.y + .7, this.p.z + f.z * o);
    if (!this.w.push(p, down ? v3(0, -1, 0) : v3(f.x, .12, f.z), K.reach, K.wide, K.power * k, K.dmg * k, down ? -1 : K.lift)) return; this.kicked = true; this.w.emit({ t: 'kick', p: down ? { ...this.p } : v3(this.p.x + f.x * 1.1, this.p.y + (this.fp ? 1.18 : .95), this.p.z + f.z * 1.1), hit: true, go: false, kind: n });
    // off an enemy he may jump, dash and dive again
    if (n === 'fly') { this.v.x *= .65; this.v.z *= .65; this.v.y = Math.max(this.v.y, 4.2); this.coyote = .25; this.dashUsed = this.diveUsed = false; }
    else if (down) { const l = Math.hypot(i.mx, i.mz), s = l > .2 ? M.run / l : 0; this.v.x = i.mx * s; this.v.z = i.mz * s; if (s) this.yaw = Math.atan2(-i.mx, -i.mz); this.endKick(); this.safe = Math.max(this.safe, .25); this.dashUsed = this.diveUsed = false; this.launch(this.suit ? KICK.bounce : KICK.human.bounce, 'jump'); this.w.emit({ t: 'jump', n: 1 }); }
  }
  /** both feet on the ground: everything around him jumps */
  private pound(v: number) {
    this.stomped = 0; this.kicked = true; this.kickT = KICK.stomp.len; this.chain = 0; this.v.x = this.v.z = 0; this.set('ground'); this.gait = .18; this.front = -1; this.brake = this.turnT = this.prep = 0; const k = this.suit ? 1 : .4;
    if (this.suit) { this.w.push(v3(this.p.x, this.p.y + .3, this.p.z), v3(0, 1, 0), KICK.ring, -2, 14, 10); this.w.quake(this.p, KICK.ring * 1.7, 4); } this.w.emit({ t: 'stomp', p: { ...this.p }, v: v * k, suit: this.suit });
  }
}
