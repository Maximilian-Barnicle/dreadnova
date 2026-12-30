import type { AnimationClip, Object3D } from 'three/webgpu';
import { B, Clip, N, PP, Pose, Rig, Soft, axis, basis, between, bones, clamp, damp, duty, ease, euler, fromGltf, layer, lerp, mix, mixMask, part, pose, qmul, readClips, rephase, rot, sample, sm, spring, standing, unrot } from './motion';
import { Builder, K, SOLE, Vec, blend, key, other } from './keys';
import { POSE, build } from './moves';
import { RUN, SPRINT } from './gait'; import { JOG } from './low'; import { stops } from './stops';
import { RUNNING, SECOND, STANDING } from './jumps';
import { Player, stride, wrap } from '../sim/player';
import { KICK, MOVE } from '../config';
import { G_WORLD, v3 } from '../sim/world';
import { surface, waterAt } from '../sim/terrain';
/** What the body of the hero does. Every picture: pick the move that fits what the player code says, take its pose, make the change soft,
 *  then add what depends on the place and the moment: leaning, springs, feet on the ground, hands on the wall, eyes on the danger. */
export interface View { /** where the camera looks */ yaw: number; pitch: number; /** pistols are pointed at something */ aim: boolean; /** 0 third person .. 1 first person */ fp: number; /** something worth looking at */ at: { x: number; y: number; z: number } | null; /** a fight is going on */ alert: boolean }
type P3 = { x: number; y: number; z: number };
const DOWN = v3(0, -1, 0), THIGH = [B.thighL, B.thighR], FOOT = [B.footL, B.footR], BALL = [B.ballL, B.ballR], UP = [B.armL, B.armR], HAND = [B.handL, B.handR], TAU = Math.PI * 2;
const mask = (f: (i: number) => number) => Float32Array.from({ length: N }, (_, i) => f(i)), ARMS = mask(i => i >= B.claL && i <= B.handR ? 1 : 0), ALL = mask(() => 1), BUST = mask(i => i >= B.spine1 && i <= B.handR ? 1 : 0), UPPER = mask(i => i >= B.spine1 && i <= B.spine3 || i >= B.claL && i <= B.handR ? 1 : 0), LEGR = mask(i => i >= B.thighR ? 1 : 0), ARML = mask(i => i >= B.claL && i <= B.handL ? 1 : 0), ARMR = mask(i => i >= B.claR && i <= B.handR ? 1 : 0);
/** the first scene, in seconds: he lifts his head, begins to rise, stands */ export const WAKE = { head: 2.1, rise: 3.0, up: 6.4 };
/** what is taken from the file with the recordings */ export const RECORDED = ['idle', 'walk', 'getup_front', 'roll', 'stumble', 'tired', 'scout', 'think', 'scratch', 'facepalm', 'stretch', 'stretch2', 'shift', 'look_l', 'look_r', 'scuff', 'shrug', 'wave', 'cheer', 'cheer2', 'hero', 'flex'];
/** gestures in which he moves with his whole body, taken from recordings; the rest is made by hand and leaves his legs alone */ const WHOLE = ['scout', 'think', 'scratch', 'facepalm', 'stretch2', 'shift', 'look_l', 'look_r', 'scuff', 'shrug', 'wave', 'cheer', 'cheer2', 'hero', 'flex'];
const LAUNCH = ['jump', 'double', 'triple', 'long', 'walljump', 'spring', 'leap', 'sideflip', 'frontflip', 'backflip', 'flykick'];
/** clips of a flight, played by the part of it that has gone by */ const AIR = new Set<string>([...RUNNING, ...SECOND, ...STANDING, 'leap', 'wallJump', 'fall']);
/** moves in which the feet belong on the ground, and how firmly they stay in place there */
const GROUND: Record<string, number> = { idle: 1, move: .5, sneak: 1, brake: 1, skid: 0, turn: 0, land: 1, landHard: 1, squat: 1, kick: 1, round: 1, spin: 1, pound: 1, rise: 0, slideOut: 0, dash: 0, getup: 0, weary: 1 };

export class Body {
  rig: Rig; build: Builder; C: Record<string, Clip>; private soft = new Soft(); /** what he wears in the end */ pose = pose(); private A = pose(); private X = pose(); private Y = pose(); private G = pose(); private O = pose(); private k1: Vec = new Float64Array(K); private k2: Vec = new Float64Array(K); private g0 = new Float32Array(N * 4);
  /** from the model's space into the world */ Q = [0, 0, 0, 1]; T = [0, 0, 0]; /** direction of the body, the point it spins around, that spin, and a shift */ yaw = 0; centre = .1; R = [0, 0, 0, 1]; shift = [0, 0, 0]; private rNow = [0, 0, 0, 1]; private sNow = [0, 0, 0]; private rOff = [0, 0, 0, 1]; private sOff = [0, 0, 0]; private rH = .05;
  name = ''; t = 0; private clock = 0; private mir = false; private again = false; /** part of the flight: 0 take-off, .5 top, 1 touch-down */ u = 0; /** seconds until he touches the ground */ tt = 0; high = 0; private fell = 0;
  private st = [0, 0]; private warp = 1; private ph = 0; private footK = 1; private g = [0, 0]; private n = [0, 1, 0, 0, 1, 0]; private hipOff = 0; private stepOff = 0; private lastY = 0; private L = [0, 1].map(() => ({ on: false, /** let go in this step already */ used: false, x: 0, z: 0, yaw: 0, ex: 0, ez: 0, ey: 0, step: 0, x0: 0, z0: 0, y0: 0 }));
  private v1 = [0, 0]; private pace = [0, 0]; private was = 0; /** acceleration he feels: ahead, to his left */ acc = [0, 0]; private lean = [[0, 0], [0, 0]]; private dip = [0, 0]; private rate = 0; private twist = 0; private bend = 0; private gaze = [0, 0, 0]; private shock = [[0, 0], [0, 0], [0, 0]]; private blows = 0; private jolt = [0, 0]; private open = 0; private guardK = 0;
  private landing = 0; private landV = 0; private up = 0; private swing = [[0, 0], [0, 0]]; private side = 1; private thrown = 0; private faceTo: number | null = null; private effort = 0; private wind = 0; private fid: Clip | null = null; private fidT = 6; private lastFid = -1; private alert = 0; private back = false;
  /** hands: 0 relaxed .. 1 fist, spread fingers; true while he needs them for something else than pistols */ fist = 0; spread = 0; busy = false;
  private F = [0, 0, 0, 0, 0, 0]; private FR = [0, 0, 0, 1, 0, 0, 0, 1]; loops: { c: Clip; at: number; /** part of the cycle in which a foot stands: in the clip, and in the game */ duty: number[]; show: number[] }[]; private life: Clip[];

  constructor(model: Object3D, anims: AnimationClip[], /** the file with the recordings */ file: any = null) {
    const rig = this.rig = new Rig(model); rig.fk(rig.rest); this.g0.set(rig.q); this.build = new Builder(rig); const G = (from: string, name: string, loop: boolean, a?: number, b?: number, floor = 0) => fromGltf(rig, anims, from, name, loop, a, b, floor), F = -.081, loop = (from: string, name: string) => { const c = G(from, name, true, 0, 1e9, F); rephase(rig, c); return c; };
    this.C = { ...build(this.build), idle: G('Idle_Loop', 'idle', true, 0, 1e9, F), walk: loop('Walk_Loop', 'walk'), roll: G('Roll', 'roll', false, .16, 1.03, -.05), mantle: G('ClimbUp_1m', 'mantle', false, .08, .60, -.05), dead: G('Death01', 'dead', false, .55, 2.0, -.06), thrown: G('Hit_Knockback', 'thrown', false, 0, 1e9, -.05), rise: G('LayToIdle', 'rise', false, .30, 1.5, F), breast: G('Swim_Fwd_Loop', 'breast', true), tread: G('Swim_Idle_Loop', 'tread', true) };
    // recordings of real people, where they look better than what was made by hand
    { const C = this.C, rec = file ? readClips(rig, { ...file, clips: Object.fromEntries(RECORDED.filter(n => file.clips[n]).map(n => [n, file.clips[n]])) }) : {}; if (rec.idle) C.rest = rec.idle; if (rec.walk) rephase(rig, C.walk = rec.walk); for (const n of WHOLE) if (rec[n]) { C['r_' + n] = rec[n]; rec[n].marks = { ...rec[n].marks, legs: 1 }; } if (rec.stretch) { C.r_stretch = rec.stretch; rec.stretch.marks = { legs: 1 }; } if (rec.tired) C.tired = rec.tired; if (rec.getup_front) C.getup = rec.getup_front; if (rec.roll) C.roll2 = part(rec.roll, 'roll2', .50, 1.62); if (rec.stumble) C.stumble = part(rec.stumble, 'stumble', .20, 1.2); }
    stops(this.build, this.C); this.dropRef = this.mean(this.C.drop); this.loops = ([['walk', 2.2, 0], ['jog', 2.9, JOG.duty], ['run', 7.0, RUN.duty], ['sprint', 10.6, SPRINT.duty]] as const).filter(([n]) => this.C[n]).map(([n, at, D]) => { const d = duty(this.C[n]); return { c: this.C[n], at, duty: d, show: D ? [D, D] : d }; }); this.life = ['glance', 'lifeWrist', 'r_scout', 'lifeRoll', 'r_shift', 'r_scratch', 'lifeShake', 'r_look_l', 'scarf', 'r_stretch2', 'r_look_r', 'hands', 'r_scuff', 'stretchArm', 'scuff', 'r_think', 'lifeLook', 'r_stretch'].map(n => this.C[n]).filter(Boolean); this.soft.reset(rig.rest);
  }
  private dropRef: Pose; /** the average of a loop */ private mean(c: Clip) { const o = pose(); for (let i = 0; i < o.length; i++) { let v = 0; for (let f = 0; f < c.n; f++) v += c.data[f * o.length + i]; o[i] = v / c.n; } for (let i = 0; i < PP; i += 4) { const l = Math.hypot(o[i], o[i + 1], o[i + 2], o[i + 3]) || 1; for (let k = 0; k < 4; k++) o[i + k] /= l; } return o; }
  /** for test pictures and after a jump through space: no memory of what was before */
  reset(me: Player) { this.effort = 0; this.alert = 0; this.asked = ''; this.fid = null; this.yaw = me.yaw; this.yawV = 0; this.pace = [me.speed, 0]; this.was = me.speed; this.tilt = [[0, 0], [0, 0]]; this.snap = [0, 0, 0]; for (const h of this.holds) { h.k = [0, 0]; h.want = 0; } this.v1 = [me.v.x, me.v.z]; this.lastY = me.p.y; for (const l of this.L) { l.on = false; l.ex = l.ez = l.ey = l.step = 0; } this.g = [0, 0]; this.hipOff = this.stepOff = 0; this.dip = [0, 0]; this.gaze = [me.yaw, 0, 0]; this.shock = [[0, 0], [0, 0], [0, 0]]; this.lean = [[0, 0], [0, 0]]; }

  /** what happened in the game since the last picture */
  on(e: { t: string; name?: string; v?: number; d?: number; on?: boolean; go?: boolean }, me: Player) {
    if (e.t === 'land') { const v = e.v ?? 0; if (v > 2.5) this.dip[1] -= clamp(v * .40, 0, 7.5); this.landV = v; this.landing = me.state !== 'ground' && me.state !== 'air' ? 0 : v > MOVE.hardLand && !me.fp ? 2 : me.speed < 2.6 && v > 4.5 ? 1 : 0; this.effort += v * .004; this.thrown = 0; if (v > 14.5 && me.speed > 5 && me.state === 'ground') this.trip = 0; }
    else if (e.t === 'move' && LAUNCH.includes(e.name!)) { this.again = true; this.u = 0; this.effort += .05; } else if (e.t === 'respawn') { this.up = 1; this.name = ''; this.reset(me); this.fresh = true; }
    else if (e.t === 'block') { this.jolt[1] += e.d! > 15 ? 13 : 8; this.shock[0][1] -= e.d! > 15 ? 6 : 3.2; this.dip[1] -= e.d! > 15 ? 1.8 : .8; } else if (e.t === 'parry') { this.parry = 0; this.dip[1] -= 1.6; } else if (e.t === 'guardbreak') { this.open = .5; this.shock[0][1] -= 6; } else if (e.t === 'kick' && e.go) this.effort += .04;
  }

  // ---------------------------------------------------------------- every picture
  update(dt: number, me: Player, p: P3, view: View) {
    dt = clamp(dt, 1e-4, .05); this.t += dt; this.clock += dt; this.sense(dt, me, view); this.pick(dt, me, view); this.play(dt, me, view);
    if (this.fresh) { this.fresh = false; this.soft.reset(this.A); this.R = [0, 0, 0, 1]; this.rOff = [0, 0, 0, 1]; this.sOff = [0, 0, 0]; this.kept = false; } this.pose.set(this.soft.step(this.A, dt)); this.place(dt, me, p, view); this.dress(dt, me, p, view);
  }
  /** he does the move the other way round */ get mirrored() { return this.mir; }
  /** the foot that strikes at the moment (0 left, 1 right, 2 both, -1 none), and how strong the trail behind it is */
  get strike(): [number, number] { const T = this.t, m = this.mir ? 1 : 0; switch (this.name) { case 'round': return [1 - m, sm(.0, .035, T) * sm(.27, .16, T)]; case 'spin': return [m, sm(.05, .09, T) * sm(.42, .24, T)]; case 'flykick': return [m, sm(.06, .11, T) * sm(.55, .30, T)]; case 'stomp': return [2, sm(.10, .14, T)]; default: return [-1, 0]; } }
  /** how deep his knees give way at the moment (metres, negative = down) */ get sinks() { return clamp(this.dip[0], -.3, .1); }
  /** says what he is doing, for test pictures */ says() { return `${this.name}${this.mir ? '*' : ''} ${this.tt || this.u ? 'u' + this.u.toFixed(2) + ' ' : ''}`; }

  /** how he moves: acceleration, step cycle, flight */
  private sense(dt: number, me: Player, view: View) {
    const T = .05, k = 1 - Math.exp(-dt / T), ax = (me.v.x - this.v1[0]) / T, az = (me.v.z - this.v1[1]) / T, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw); this.v1[0] += (me.v.x - this.v1[0]) * k; this.v1[1] += (me.v.z - this.v1[1]) * k; this.acc[0] = ax * fx + az * fz; this.acc[1] = ax * fz - az * fx;
    // running into something: the speed is gone at once, the body is not
    { const lost = this.was - me.speed; if (lost > 3.5 && me.grounded && me.state === 'ground' && me.wish > .3 && !me.kick && !me.brake && me.turnT <= 0 && this.moved[0] ** 2 + this.moved[2] ** 2 < 9) { this.shock[0][1] += Math.min(6, lost * .55); this.dip[1] -= lost * .12; } this.was = me.speed; ease(this.pace, me.speed, me.speed > this.pace[0] ? .012 : .045, dt); }
    // the picture runs between the steps of the game: move the cycle on by itself and pull it softly to the true one
    let d = me.gait - this.ph; d -= Math.round(d); this.ph += (me.grounded && me.onFeet ? me.speed / stride(me.speed, me.stance) * dt : 0); d = me.gait - this.ph; d -= Math.round(d); if (Math.abs(d) > .2) { this.ph += d; if (this.name === 'move' || this.name === 'sneak' || this.name === 'crawl') this.soft.cut(.07); } else this.ph += d * Math.min(1, 14 * dt); this.ph -= Math.floor(this.ph);
    this.effort = clamp(this.effort + dt * ((me.speed > 9 && me.grounded ? .11 : view.alert && this.effort < .5 ? .04 : me.speed < .4 ? -.06 : -.085)), 0, 1); this.wind += dt * (.26 + .42 * this.effort) * TAU; this.alert += ((view.alert || view.aim ? 1 : 0) - this.alert) * damp(.25, dt); this.fell = me.state === 'air' && me.v.y < 0 ? this.fell + dt : 0;
    if (me.blow.n !== this.blows) { this.blows = me.blow.n; const b = me.blow, big = b.d >= 20, f = b.x * fx + b.z * fz, l = b.x * fz - b.z * fx, s = big ? 9 : 4.2 + b.d * .22; if (!big && f > .4 && me.speed > 4 && me.grounded) this.trip = 0; if (!big) { this.flinch = Math.min(1, .6 + b.d * .03); this.dip[1] -= 1.1; } this.shock[0][1] += f * s; this.shock[1][1] -= l * s; this.shock[2][1] += (Math.random() - .5) * s * .8; if (big) { this.thrown = 1; this.again = true; const back = f < .25; this.faceTo = Math.atan2(back ? b.x : -b.x, back ? b.z : -b.z); this.side = back ? 1 : -1; } this.effort += big ? .3 : .04; }
    for (const s of this.shock) spring(s, 0, 17, .42, dt); spring(this.jolt, 0, 20, .5, dt); this.open -= dt;
    { let w = 0; if ((me.state === 'air' || me.prep > 0) && me.wish > .3 && view.fp < .5) { const h = me.w.ray(v3(me.p.x, me.p.y + .9, me.p.z), v3(fx, 0, fz), .85, G_WORLD, me.body); if (h && Math.abs(h.n.y) < .4 && h.n.x * fx + h.n.z * fz < -.6) w = sm(.82, .50, h.t); } ease(this.nearK, w, w > this.nearK[0] ? .035 : .06, dt); }
    // the flight: time until the feet touch, with the ground under the place where he will come down
    if (me.state === 'air' || me.state === 'dive') {
      let px = me.p.x + me.v.x * this.tt * .9, pz = me.p.z + me.v.z * this.tt * .9, h = me.w.ray(v3(px, me.p.y + .6, pz), DOWN, 40, G_WORLD, me.body); if (h && h.t < .03) { /* inside a wall */ px = me.p.x; pz = me.p.z; h = me.w.ray(v3(px, me.p.y + .6, pz), DOWN, 40, G_WORLD, me.body); } const lake = waterAt(px, pz), s = surface(px, pz); let g = h ? me.p.y + .6 - h.t : s; if (lake > s + 1.2) g = Math.max(g, lake - 1.1); this.high = me.p.y - g;
      let y = this.high, v = me.v.y, t = 0, top = 0; const arc = ['jump', 'double', 'triple'].includes(me.jumpKind) && !me.fp; while (y > 0 && t < 2.4) { const a = Math.abs(v), G = arc ? v > 0 ? MOVE.hang + (MOVE.rise - MOVE.hang) * sm(MOVE.hangFrom, MOVE.hangTo, a) : MOVE.hang + (MOVE.drop - MOVE.hang) * sm(MOVE.hangFrom, MOVE.hangTo, a) : MOVE.gravity * (v < 0 ? MOVE.fallMul : 1); v = Math.max(-MOVE.maxFall, v - G * .025); y += v * .025; t += .025; if (v > 0) top = t; } this.tt = t;
      // The phase runs as fast as the way that is left: half of it at the top, all of it at the ground. A long way down waits behind the top until the ground comes near.
      const up = me.v.y > 0 && top > .03 && this.u < .5, left = Math.max(dt, up ? top : t), goal = up ? .5 : t > .52 ? .60 : 1; this.u = Math.min(1, Math.max(this.u, this.u + Math.min((goal - this.u) * dt / (goal > .59 && goal < 1 ? Math.max(.12, t - .52) : left), 5 * dt)));
    } else { this.tt = 0; if (me.grounded) this.u = 0; }
  }

  private go(n: string, h: number, me: Player) {
    if (n === this.name && !this.again) return; this.t = 0; this.soft.cut(h); this.keep(h);
    const old = this.name; this.name = n; this.again = false; this.fid = null; this.fidT = 4 + Math.random() * 4; this.stand = '';
    if (n === 'brake' || n === 'skid' || n === 'idle') this.mir = me.front > 0; else if (n === 'slide') this.mir = me.gait > .25 && me.gait < .75; else if (n === 'slideOut') { /* same side as the slide */ } else if (n === 'turn') this.mir = me.turnS < 0; else if (n === 'round') this.mir = this.leg = !this.leg; else if (n === 'spin') this.mir = this.leg; else if (n === 'flykick') this.mir = me.lead < 0; else if (AIR.has(n) && n !== 'wallJump' || n === 'dash') this.mir = n === 'fall' ? old === 'wall' ? this.mir : me.gait < .5 : me.lead ? me.lead < 0 : me.jumps % 2 > 0; else if (n === 'wall') { this.side = -this.side; this.mir = this.side < 0; } else if (n === 'side') this.mir = me.turnS < 0; else if (n !== 'wallJump') this.mir = false;
    if (n === 'roll') this.rollA = AIR.has(old) || ['tuck', 'side', 'dive', 'thrown', 'dash'].includes(old) ? 1 : 0; if (n === 'roll') this.mir = me.front > 0; if (n === 'hang') { const f = me.wallN; this.swing[0][1] = 5.5; this.swing[1][1] = (this.v1[0] * f.z - this.v1[1] * f.x) * .45; } if (n === 'fall') this.u = Math.max(this.u, .5);
  }
  /** remembers how he was turned in the room, so that a new move does not make him jump there either */
  private keep(h: number) { this.rH = h; this.rOff = [...this.R]; this.sOff = [...this.shift]; this.kept = true; } private kept = false; private fresh = false;

  // ---------------------------------------------------------------- which move
  /** seconds of the first scene, in which he wakes up at the lake, or -1 */ dawn = -1;
  private pick(dt: number, me: Player, view: View) {
    if (this.dawn >= 0 && this.dawn < WAKE.up + 1.3 && this.C.getup) { this.landing = 0; return this.go(this.dawn < WAKE.head ? 'faint' : this.dawn < WAKE.up ? 'getup' : 'weary', /* it is still dark when he lies down */ this.dawn < .4 ? .001 : this.dawn < WAKE.up ? .16 : .12, me); }
    const st = me.state, v = me.speed, go = (n: string, h: number) => this.go(n, h, me), n = this.name; if (this.thrown > 0) { this.thrown -= dt; if (me.state !== 'air' && this.thrown < .92 || me.state !== 'air' && me.state !== 'ground') this.thrown = 0; }
    if (me.dead > 0) return go('dead', .06); const kick = me.kick; if (me.kicks !== this.kicks) { this.kicks = me.kicks; this.again = true; } if (st !== 'ground' && st !== 'air') { this.landing = 0; this.up = 0; }
    switch (st) {
      case 'board': return go('board', .10); case 'glide': return go('glide', .12); case 'slide': return go('slide', .06); case 'roll': return me.onFeet ? go('move', .075) : go('roll', .045); case 'dive': return go('dive', .07); case 'belly': return go('belly', .06); case 'wall': return go('wall', .06); case 'ledge': return go('hang', .055); case 'climb': return go(me.lastMove === 'vault' ? 'mantle' : 'climb', .045); case 'swim': return go('swim', .15);
      case 'air': {
        if (this.thrown > 0) return go('thrown', .05); if (kick === 'stomp') return go('stomp', .03); if (kick === 'fly') return go('flykick', .028); if (this.up > 0 && this.high < .8) return go('rise', .02); if (me.dashT > 0 || n === 'dash' && me.dashT > -.05) return go('dash', .04); if (me.spinRate) return go(me.jumpKind === 'sideflip' ? 'side' : 'tuck', .06); const j = me.jumpKind;
        return go(j === 'jump' ? me.lead ? RUNNING[me.style] : STANDING[me.style] : j === 'double' ? SECOND[view.aim ? 1 : me.style] : j === 'long' ? 'leap' : j === 'walljump' ? 'wallJump' : j === 'fall' || j === 'dash' || j === 'glide' || j === 'geyser' || j === 'flykick' || j === 'stomp' ? 'fall' : 'hop', n === 'tuck' || n === 'side' ? .09 : j === 'fall' ? .11 : .05);
      }
      default: {
        if (kick === 'stomp' && (me.stomped < KICK.stomp.free || v < 2)) { this.landing = 0; return go('pound', .018); } if ((kick === 'round' || kick === 'spin') && (me.kickAt < KICK[kick].free || v < 2)) { this.landing = 0; return go(kick, .020); }
        if (me.prep > 0) return go('squat', .025); if (me.dashT > 0) return go('dash', .04); if (me.stance === 'prone') { this.landing = 0; return go('crawl', n === 'belly' ? .12 : .16); } if (me.turnT > 0) { this.landing = 0; return go('turn', .045); }
        if (this.landing) { const hard = this.landing > 1, D = hard ? this.C.landHard.dur : this.C.land.dur; if (v > 2.6 && me.stun <= 0 || (n === 'land' || n === 'landHard') && this.t > D - .05 || me.stance !== 'stand') this.landing = 0; else return go(hard ? 'landHard' : 'land', hard ? .035 : .04); }
        if (me.stance === 'crouch') return go('sneak', n === 'slide' ? .12 : .11);
        if (kick === 'snap' && v < 3.2) return go('kick', .04); if (this.up > 0) { if (v > .5 || n === 'rise' && this.t > this.C.rise.dur / 1.5) this.up = 0; else return go('rise', .02); }
        if (me.brake) return go(me.brake > 1 ? 'skid' : 'brake', .05); if ((n === 'brake' || n === 'skid') && v < 1.2 && this.t < this.C[n].dur - .04) return;
        if (n === 'slide' && v > 2 || n === 'slideOut' && this.t < .20 && v > 1) return go('slideOut', .05);
        if (v > .35) return go('move', n === 'idle' ? .05 : n === 'turn' ? .06 : n === 'slideOut' ? .07 : .085); return go('idle', n === 'move' ? .13 : .15);
      }
    } void dt; void view;
  }

  // ---------------------------------------------------------------- its pose
  private play(dt: number, me: Player, view: View) {
    const { A, X, Y, C, st, mir, t, k1, k2, clock, rig } = this, v = me.speed, W = this.wind; st[0] = st[1] = 0; this.warp = 1; this.busy = false; let fist = .12, spread = 0;
    const clip = (c: Clip, at: number, o = A, m = mir) => { sample(c, at, o, m); standing(c, at, st, m); }, fly = (n: string) => { sample(C[n], this.u, A, mir); const far = sm(.62, 1.0, this.tt) * sm(.10, .5, this.fell); sample(C.drop, clock * .8, X); if (far < 1) layer(A, X, this.dropRef, (n === 'whirl' || n === 'grab' || n === 'scramble' ? .08 : .22) * Math.pow(Math.sin(Math.PI * clamp(this.u, 0, 1)), .8), A); /* nothing stands still at the top */ if (far > 0) mix(A, X, far, A); spread = .4 + far * .6; fist = (n === 'fist' ? 1 : n === 'stride' || n === 'hurdle' || n === 'whirl' ? .75 : .2) * (1 - far); };
    switch (this.name) {
      case 'idle': {
        // out of breath he leans on his knees; when all is calm he stands like a person who waits; in a fight he is ready
        const tired = this.alert < .3 && !me.guard && !view.aim && this.effort > (this.stand === 'pant' ? .16 : .32) && t > .25, calm = this.alert < .15 && C.rest && (this.stand === 'rest' || t > 1.3), base = tired ? 'pant' : calm ? 'rest' : 'idle'; if (base !== this.stand) { if (this.stand && t > .1) this.soft.cut(base === 'pant' ? .16 : .22); this.stand = base; }
        sample(base === 'pant' && C.tired ? C.tired : C[base], clock, A, mir); if (this.alert > .02 && base !== 'pant') { this.ready(X, me); mix(A, X, clamp(this.alert * .85, 0, 1), A); } st[0] = st[1] = 1;
        // his weight wanders from one leg to the other
        if ((this.swayT -= dt) < 0) { this.swayT = 2.5 + Math.random() * 4; const k = Math.random() * 2 - 1; this.swayTo = [k * .05, (Math.random() - .5) * .16, (Math.random() - .5) * .03]; } const q = base === 'pant' ? .3 : 1 - this.alert * .8, x = ease(this.sway[0], this.swayTo[0] * q, .42, dt), y = ease(this.sway[1], this.swayTo[1] * q, .5, dt), z = ease(this.sway[2], this.swayTo[2] * q, .45, dt); rig.fk(A); euler(0, y, x * .9, a1); rig.turn(A, 0, a1); rig.fk(A); euler(0, -y * .5, -x * 1.3, a1); rig.turn(A, B.spine1, a1); A[PP] += x; A[PP + 1] -= z; A[PP + 2] -= Math.abs(x) * .12;
        if (this.asked && (this.askT -= dt) < 0) this.asked = ''; if (this.asked && t > .15 && !me.guard && !view.aim && (!this.fid || this.fid !== C[this.asked])) { const c = C[this.asked]; this.asked = ''; if (c) { if (this.fid) this.soft.cut(.12); this.fid = c; this.fidT = 0; this.told = true; } }
        if (!this.fid && this.alert < .3 && base !== 'pant' && !me.guard && (this.fidT -= dt) < 0) { this.told = false; let i = Math.floor(Math.random() * this.life.length); if (i === this.lastFid) i = (i + 1 + Math.floor(Math.random() * (this.life.length - 1))) % this.life.length; this.begin(i); }
        if (this.fid) { const c = this.fid, T = this.fidT += dt; if (T > c.dur) { this.fid = null; this.fidT = 5 + Math.random() * 4; } else { if ((this.alert > .3 && !this.told || me.guard || view.aim) && T < c.dur - .2) this.fidT = c.dur - .2; const w = sm(0, .20, T) * sm(c.dur, c.dur - .24, T); sample(c, T, X, mir); mixMask(A, X, w, c.marks.legs ? ALL : BUST, A); if (c.marks.legs) { standing(c, T, this.s0, mir); for (const i of [0, 1]) st[i] = lerp(1, this.s0[i], w); } if (c.marks.busy && T < c.marks.busy) this.busy = true; if (c.marks.fist === 2) fist = sm(.1, .3, T) * sm(1.9, 1.5, T); else if (c.marks.fist) fist = sm(.4, .8, T) * (.5 + .5 * Math.sin(T * 5)) * w; else spread = .1; } }
        break;
      }
      case 'move': if (this.back !== this.turnedBack) { this.turnedBack = this.back; this.soft.cut(.075); } this.loco(this.pace[0], this.back ? .34 - this.ph : this.ph, A); fist = sm(5, 9, v) * .9 + .1; break;
      case 'sneak': { sample(C.low, clock, X); clip(C.sneak, this.ph * C.sneak.dur, Y, false); const k = clamp(ease(this.sneakK, sm(.15, 1.1, v), .06, dt), 0, 1); mix(X, Y, k, A); st[0] = lerp(1, st[0], k); st[1] = lerp(1, st[1], k); this.warp = clamp(stride(v, 'crouch') / Math.max(.3, C.sneak.stride), .5, 1.8) * k + 1 - k; break; }
      case 'squat': clip(C.squat, Math.min(.05, t * .95)); st[0] = st[1] = 1; fist = .5; break;
      case 'brake': case 'skid': clip(C[this.name], t); spread = this.name === 'skid' ? .8 : .3; break;
      case 'turn': { const T = me.turned ? Math.max(t, .22) : Math.min(t, .20); this.turnAt = t < dt * 1.5 ? 0 : Math.min(T, (this.turnAt ?? 0) + dt * 1.6); clip(C.turn, this.turnAt); spread = .7; break; }
      case 'land': { clip(C.land, t); const k = sm(3.5, 11, this.landV); if (k < 1) { sample(C.idle, clock, X); mix(X, A, .35 + .65 * k, A); } st[0] = st[1] = 1; spread = .5; break; }
      case 'landHard': clip(C.landHard, t); spread = .8 - t; break;
      case 'kick': clip(C.kick, KICK.snap.len - me.kickT); fist = .9; break;
      // the picture has its own clock and stays with the one of the game. While he steps up to the target no foot is fixed
      case 'round': case 'spin': case 'stomp': case 'pound': { const T = this.name === 'pound' ? me.stomped : me.kickAt; if (Math.abs(T - t) > .025) this.t = T; clip(C[this.name], Math.min(this.t, C[this.name].dur)); if (this.name !== 'pound' && T < KICK.step) st[0] = st[1] = 0; if (this.name === 'pound') this.busy = true; fist = 1; break; }
      // the long shape stays until the ground comes near, then the legs get ready to run on
      case 'flykick': sample(C.flykick, Math.max(Math.min(t, .32), Math.min(.52, .53 - this.tt)), A, mir); fist = 1; break;
      case 'rise': clip(C.rise, t * 1.5); this.busy = true; break;
      case 'slideOut': clip(C.slideOut, t); break;
      case 'dash': clip(C.dash, Math.min(.2, t)); st[0] = st[1] = 0; fist = .8; break;
      case 'tuck': case 'side': { const turns = me.jumpKind === 'triple' ? 2 : 1, s = clamp(Math.abs(me.spin) / (TAU * turns), 0, 1); sample(C[this.name], turns > 1 ? s < .11 ? s * 2 : s < .89 ? .22 + (s - .11) * .513 : .62 + (s - .89) * 3.45 : s, A, mir); fist = .7; break; }
      case 'thrown': { sample(C[this.side > 0 ? 'thrown' : 'drop'], this.side > 0 ? Math.min(.17, t * .45 + .03) : clock * 1.6, A); if (this.side > 0) { sample(C.drop, clock * 1.3, X); layer(A, X, this.dropRef, .45 * sm(.1, .35, t), A); } spread = 1; break; }
      case 'dead': { const air = !me.grounded && me.state === 'air'; this.deadT = t < dt * 1.5 ? 0 : this.deadT + dt; if (this.deadAir === undefined || t < dt * 1.5) this.deadAir = air; if (this.deadAir) { this.fallT = air ? Math.min(.30, (t < dt * 1.5 ? .03 : this.fallT + dt * .5)) : Math.min(.83, this.fallT + dt * 1.1); sample(C.thrown, this.fallT, A); if (air) { sample(C.drop, clock * .9, X); layer(A, X, this.dropRef, .4 * sm(.1, .5, t), A); } } else sample(C.dead, t * 1.15, A); this.busy = true; spread = .5; break; }
      case 'roll': if (this.rollA && C.roll2) sample(C.roll2, sm(-.10, 1.10, me.t / MOVE.rollTime) * C.roll2.dur, A, mir); else sample(C.roll, sm(-.15, 1.12, me.t / MOVE.rollTime) * C.roll.dur, A); this.busy = true; fist = .4; break;
      case 'slide': { // one hand on the ground, the other arm keeps the balance; when he gets slower he sits up
        const up = sm(6.5, 4.4, v) * sm(.22, .42, t); if (up > 0) sample(C.slideOut, up * .06, A, mir); else sample(C.slideIn, t, A, mir); const a = Math.sin(clock * 7.3), b = Math.sin(clock * 5.1 + 1), r = clamp(this.rate * .14, -.4, .4) * (mir ? -1 : 1);
        this.arm(mir ? 1 : 0, .64 + .10 * b, .44 + .20 * a + r - up * .4, .36 - .16 * b, sm(.16, .34, t) * (1 - up) * .9); spread = .8; break; }
      case 'mantle': sample(C.mantle, me.t / me.climbT * C.mantle.dur, A); this.busy = true; spread = .4; break;
      case 'climb': sample(C.climb, me.t, A); this.busy = true; break;
      case 'hang': this.hang(dt, me, A); this.busy = true; fist = .45; break;
      case 'wall': { blend(POSE.wall, POSE.wall2, .5 + .5 * Math.sin(clock * 9), k1); k1[1] += Math.sin(clock * 23) * .006; this.solve(k1, A, mir); spread = .7; break; }
      case 'glide': { k1.set(POSE.glide); const f = clamp((v - 8) / 24, 0, 1), a = clock * (9 + f * 9), r = clamp(this.rate * .45, -1, 1); for (const [o, s] of [[28, 1], [34, -1]] as const) { k1[o + 1] += Math.sin(a + s) * (.018 + .03 * f) * s + r * s * .10; k1[o + 2] += Math.cos(a) * .01; k1[o] += Math.abs(r) * .04; } k1[17] += -r * .16; k1[23] += r * .16; k1[18] += Math.sin(clock * 7.3) * .02 - f * .05; k1[24] += Math.sin(clock * 6.7 + 1) * .02 - f * .05; k1[7] += r * .22; k1[8] -= r * .12; { const s1 = Math.sin(clock * 1.35), s2 = Math.sin(clock * 1.9 + 1), up = clamp(me.v.y * .03, -.3, .3); k1[5] += s1 * .05; k1[4] += s2 * .04; k1[7] -= s2 * .05; k1[28] += s1 * .03 + r * .10; k1[34] -= s1 * .03 + r * .10; k1[29] += s2 * .035 - up * .3; k1[35] -= s2 * .035 + up * .3; k1[9] -= up * .7; k1[6] -= up * .35; } this.solve(k1, A, false); spread = .9; break; }
      case 'dive': blend(POSE.dive, POSE.dive2, sm(.24, .05, this.tt) * (me.v.y < 0 ? 1 : 0), k1); k1[29] += Math.sin(clock * 11) * .02; k1[35] -= Math.sin(clock * 11) * .02; this.solve(k1, A, false); spread = .5; break;
      case 'belly': { k1.set(POSE.belly); const a = clock * 7, f = Math.min(1, v / 9); k1[1] += Math.sin(clock * 31) * .006 * f; k1[4] = Math.sin(a * .6) * .07 * f + clamp(this.rate * .10, -.25, .25); k1[29] += Math.sin(a) * .05; k1[35] += Math.cos(a) * .06; k1[6] -= (1 - f) * .1; this.solve(k1, A, false); spread = .8; break; }
      case 'faint': k1.set(POSE.faint); k1[1] += Math.sin(clock * 1.9) * .005; this.solve(k1, A, false); spread = .5; break;
      case 'getup': { const T = clamp((this.dawn - WAKE.rise) / (WAKE.up - WAKE.rise), 0, 1); clip(C.getup, (T * .35 + (T * T * (3 - 2 * T)) * .65) * C.getup.dur, A, false); this.busy = true; spread = .4; break; }
      case 'weary': sample(C.tired ?? C.idle, clock, A); st[0] = st[1] = 1; break;
      case 'crawl': this.crawl(v, this.ph, k1, dt); this.solve(k1, A, false); break;
      case 'board': this.ride(dt, me, k1, k2); this.solve(k1, A, false); spread = .5; break;
      case 'swim': this.swim(dt, me, A); spread = .1; fist = 0; break;
      default: if (AIR.has(this.name)) fly(this.name); else sample(C.idle, clock, A);
    }
    // a wall right in front of him: the legs find room and a foot goes against it
    if (this.nearK[0] > .01 && (AIR.has(this.name) || this.name === 'squat')) { this.solve(POSE.near, X, mir); mix(A, X, clamp(this.nearK[0], 0, 1) * (this.name === 'squat' ? .5 : .85), A); }
    // the front kick of the first person while he runs or flies: only the leg
    if (me.kick === 'snap' && this.name !== 'kick' && (this.name === 'move' || AIR.has(this.name))) { const k = sm(0, .06, .42 - me.kickT) * sm(0, .10, me.kickT); sample(C.kick, .42 - me.kickT, X); mixMask(A, X, k, LEGR, A); st[1] *= 1 - k; }
    // tripped: he runs on, but arms and back fight for the balance
    if (this.trip < .9) { this.trip += dt; if (C.stumble && (this.name === 'move' || this.name === 'fall')) { sample(C.stumble, this.trip, X); mixMask(A, X, sm(0, .07, this.trip) * sm(.85, .45, this.trip) * .85, BUST, A); spread = .8; } }
    if (view.aim) fist = 0; this.fist += (fist - this.fist) * damp(.06, dt); this.spread += (spread * (1 - this.fist) - this.spread) * damp(.06, dt); void W;
  }
  /** one arm goes where it should seen from the room, however the chest lies: out, up, ahead */
  private arm(s: number, x: number, y: number, z: number, k: number, bend = .4) { const { rig, A, X } = this, S = s ? -1 : 1; rig.fk(A); qmulInv2(rig.q, B.spine3 * 4, this.g0, B.spine3 * 4, a1); unrot(a1, 0, x * S, y, z, v1); const d = [v1[0] * S, v1[1], v1[2], bend, .1]; this.solve(key(s ? { ar: d } : { al: d }), X, false); mixMask(A, X, k, s ? ARMR : ARML, A); }
  /** asks for a gesture (cheer, wave, shrug, think, scratch, facepalm, scout, hero, flex); he does it as soon as he stands still, or not at all */ gesture(n: string, within = 6) { this.asked = this.C['r_' + n] ? 'r_' + n : n; this.askT = within; } private asked = ''; private askT = 0; private told = false;
  /** starts one of the little things (also for test pictures) */ begin(i: number) { this.lastFid = i; this.fid = this.life[i % this.life.length]; this.fidT = 0; }
  private stand = ''; private s0 = [0, 0]; private swayT = 0; private swayTo = [0, 0, 0]; private sway = [[0, 0], [0, 0], [0, 0]]; private kicks = 0; private leg = true; private trip = 9; private nearK = [0, 0]; private rollA = 0; private sneakK = [0, 0]; private swimK = [0, 0]; private turnAt = 0; private deadT = 0; private deadAir: boolean | undefined; private fallT = 0;
  private solve(k: Vec, o: Pose, mirror: boolean) { this.build.solve(mirror ? other(k) : k, o); }
  /** Walk, jog, run and sprint share one step cycle and are mixed by speed. Each leg has its own clock: a foot that stands in one of the two moves stands in the other one, too, so the mix never lifts it halfway. */
  private loco(v: number, ph: number, o: Pose) {
    const L = this.loops, { X, Y, st, s0 } = this; let i = 0; while (i < L.length - 2 && v > L[i + 1].at) i++; const a = L[i], b = L[i + 1], k = sm(a.at, b.at, v); ph -= Math.floor(ph); st[0] = st[1] = 0;
    for (const [l, P] of [[a, X], [b, Y]] as const) { const w = l === a ? 1 - k : k, T = l.c.dur; sample(l.c, ph * T, P); for (const s of [0, 1]) { const D = lerp(a.show[s], b.show[s], k), d = l.duty[s]; let q = ph - s * .5; q -= Math.floor(q); q = (q < D ? q / D * d : d + (q - D) / (1 - D) * (1 - d)) + s * .5; bones(l.c, q * T, THIGH[s], BALL[s] + 1, P); standing(l.c, q * T, s0); st[s] += s0[s] * w; } }
    const way = (l: typeof a, d: number[]) => l.c.stride * (d[0] + d[1]) / 2; mix(X, Y, k, o); /* the standing foot goes back exactly as far as the ground does in that time */ this.warp = clamp(stride(v) * lerp(a.show[0] + a.show[1], b.show[0] + b.show[1], k) / 2 / lerp(way(a, a.duty), way(b, b.duty), k), .35, 1.4);
  }
  /** ready to fight: low, one foot ahead, arms up a little, weight dancing */
  private ready(o: Pose, me: Player) { const w = this.clock * 3.1, s = Math.sin(w), c = Math.sin(w * .5 + 1); this.solve(key({ y: .875 + s * .008, x: c * .02, z: -.02, hip: [.10, -.42, 0], back: [.10 + s * .01, .22, 0], head: [.04, 0, 0], sl: [.05, .1], sr: [.05, .1], al: [.36, -.52, .52 + s * .02, .3], ar: [.42, -.62, .30 - s * .02, .3], ll: [.13, 0, .20, 0, .05, .1], lr: [.17, 0, -.22, .06, .75, .1] }), o, this.mir); o[PP + 2] -= SOLE; void me; }
  /** On elbows and knees: the forearm that reaches ahead belongs to the knee that is pulled up on the other side. The hands are put on the ground later. */
  private crawl(v: number, ph: number, k: Vec, dt: number) {
    const a = ph * TAU, m = clamp(ease(this.crawlK, sm(.05, .5, v), .07, dt), 0, 1), s = Math.sin(a) * m, c = Math.cos(a) * m, b = Math.sin(this.wind) * .012, L = Math.max(0, -Math.sin(a + .5)) * m, R = Math.max(0, Math.sin(a + .5)) * m;
    key({ y: .20 + .02 * (L + R) + b * .5, x: s * .035, z: -.06, hip: [1.47, s * .20, c * .20], back: [-.46 - b * 2, -s * .26, -c * .16], head: [.36, -s * .06, 0], sl: [.20, .30 + .12 * s], sr: [.20, .30 - .12 * s], al: [.20, .30 + .26 * s, .66 - .10 * s, .35], ar: [.20, .30 - .26 * s, .66 + .10 * s, .35], ll: [.11 + .17 * L, .01, -.95 + .33 * L, 1.45, .30, .10 + .50 * L], lr: [.11 + .17 * R, .01, -.95 + .33 * R, 1.45, .30, .10 + .50 * R] }).forEach((x, i) => { k[i] = x; });
  } private crawlK = [0, 0];
  /** legs hang from the hands like a pendulum */
  private hang(dt: number, me: Player, o: Pose) {
    const [a, b] = this.swing; spring(a, 0, 6.2, .22, dt); spring(b, 0, 5.4, .20, dt); const k = this.k1; k.set(POSE.hang); const f = clamp(a[0], -.35, .5), s = clamp(b[0], -.4, .4), br = Math.sin(this.wind) * .008, tuck = clamp(1 - this.freeBelow(me) / .5, 0, 1);
    k[1] += br - f * .04; k[2] += -f * .10; k[3] += -f * .5; k[5] += -s * .5; k[0] += s * .16; k[30] += f * .55; k[36] += f * .35; k[28] += s * .5; k[34] -= s * .45; k[29] += Math.abs(f) * .12 + tuck * .34; k[30] += tuck * .1; k[32] += 0; k[35] += tuck * .10; this.solve(k, o, false);
  }
  private freeBelow(me: Player) { const h = me.w.ray(v3(me.p.x, me.p.y + .3, me.p.z), DOWN, 1.4, G_WORLD, me.body); return h ? h.t - .3 : 9; }
  /** on the board the knees are the springs and the arms keep the balance */
  private ride(dt: number, me: Player, k: Vec, q: Vec) {
    k.set(POSE.board); const c = me.carve, a = Math.abs(c), fast = Math.min(1, me.speed / 34), air = me.aloft ? 1 : 0; this.airK += (air - this.airK) * damp(.06, dt); const A = this.airK, load = ease(this.loadS, me.load, .045, dt), c9 = this.clock, w = (Math.sin(c9 * 9.7) * .016 + Math.sin(c9 * 6.1) * .014 + Math.sin(c9 * 17.3) * .007) * (.4 + .6 * fast), w2 = Math.sin(c9 * 4.3) * .6 + Math.sin(c9 * 7.1 + 1) * .4, tr = Math.min(1, Math.abs(me.trick) * 3) * (me.trick ? 1 : 0); this.trK += (tr - this.trK) * damp(.06, dt); const R = this.trK;
    k[1] += -.10 * fast - .14 * load - .07 * a + w * (1 - A) + A * .02; k[3] += .10 * fast + .22 * load + .1 * a; k[6] += .14 * load + .06 * a; k[0] += c * -.02; k[5] += c * .10 + w2 * .03; k[4] += w2 * .05; k[7] -= w2 * .10; k[3] += w * 2.2; k[6] -= w * 1.6;
    // cutting to his right (toes) he leans over the front, to the left he hangs back and a hand reaches for the water
    k[17] += .22 * a + A * .45 + Math.sin(c9 * 3.3) * .07 - w * 3; k[23] += -.10 * Math.max(0, c) - .55 * Math.max(0, -c) * a + A * .5 + Math.cos(c9 * 2.9) * .08 - w * 3; k[18] += -.2 * load + .06 * w2; k[24] -= .35 * load; k[16] += .1 * A;
    if (A > .01) { const g = ease(this.tuckS, me.aloft ? clamp(me.v.y * .06 + .55, -.35, 1) : 0, .07, dt); k[3] += .25 * R + .22 * g * A; k[6] += .25 * R + .12 * g * A; k[1] -= .12 * R + .20 * g * A; k[7] += .35 * g * A; k[16] += .06 * g * A; k[18] += .3 * g * A; k[24] -= .2 * g * A; }
    if (R > .01) { blend(k, POSE.board, 0, q); k[16] = lerp(k[16], .40, R); k[17] = lerp(k[17], -.25, R); k[18] = lerp(k[18], .55, R); k[22] = lerp(k[22], .40, R); k[23] = lerp(k[23], -.25, R); k[24] = lerp(k[24], .55, R); }
  } private airK = 0; private trK = 0; private tuckS = [0, 0];
  /** treading water, breaststroke, and stretched like a torpedo in a burst */
  private swim(dt: number, me: Player, o: Pose) {
    const { X, C } = this, v = Math.hypot(me.speed, me.under ? me.v.y : 0), k = clamp(ease(this.swimK, sm(.6, 1.9, v), .11, dt), 0, 1), fast = sm(5.5, 8, v); this.stroke += dt * (.62 + v * .085) * (1 - .55 * (me.dashT > 0 ? 1 : 0)); sample(C.tread, this.clock * 1.5, o); o[PP + 2] += 1.24 + Math.sin(this.clock * 1.9) * .035;
    if (k > 0) { sample(C.breast, this.stroke * C.breast.dur, X); X[PP + 2] += me.under ? 1.10 : 1.16; mix(o, X, k, o); } this.jetK += ((me.dashT > 0 || fast > .5 && (this.stroke % 1) > .28 && (this.stroke % 1) < .52 ? 1 : 0) * k - this.jetK) * damp(me.dashT > 0 ? .04 : .10, dt);
    if (this.jetK > .01) { const q = this.k1; q.set(POSE.dive); q[1] = 1.10; const a = Math.sin(this.clock * (me.dashT > 0 ? 26 : 13)); q[29] = .92 + a * .10; q[35] = .92 + a * .08; q[3] += a * .05; this.solve(q, X, false); mix(o, X, this.jetK, o); }
  } private stroke = 0; private jetK = 0;

  // ---------------------------------------------------------------- where he is
  private place(dt: number, me: Player, p: P3, view: View) {
    const st = me.state, fp = view.fp, name = this.name, ground = name in GROUND;
    // direction. Aiming backwards he does not twist like a screw: he turns round and runs backwards
    { const d = Math.abs(wrap(view.yaw - me.yaw)); this.back = view.aim && fp < .4 && st === 'ground' && me.stance !== 'prone' && this.name === 'move' && me.speed < 9 && d > (this.back ? 1.75 : 2.05); }
    const face = this.faceTo !== null && (this.name === 'thrown' || this.name === 'dead') ? this.faceTo : me.yaw + (this.back ? Math.PI : 0); if (this.name !== 'thrown' && this.name !== 'dead') this.faceTo = null;
    const old = this.yaw, air = st === 'air' || st === 'ground' && this.name === 'move', h0 = fp > .5 ? .010 : this.name === 'turn' ? .010 : this.back !== this.wasBack || this.turning ? .07 : air ? .030 : .034; { const e = [wrap(this.yaw - face), this.yawV]; if (Math.abs(e[0]) > .9) this.turning = true; else if (Math.abs(e[0]) < .08) this.turning = false; ease(e, 0, h0, dt); this.yaw = wrap(face + e[0]); this.yawV = e[1]; this.wasBack = this.back; } if (fp > .98) { this.yaw = me.yaw; this.yawV = 0; } const rate = wrap(this.yaw - old) / dt; this.rate += (rate - this.rate) * damp(.05, dt);
    // the spin of somersaults starts and ends softly; the body follows the way he flies
    let h = .1, rx = 0, rz = 0; const flat = Math.max(6, me.speed);
    if (me.spinRate && st === 'air') { const full = TAU * (me.jumpKind === 'triple' ? 2 : 1), k = clamp(Math.abs(me.spin) / full, 0, 1), e = (k + (k * k * (3 - 2 * k) - k) * .55) * full * Math.sign(me.spinRate); h = .94; if (me.jumpKind === 'sideflip') rz = e * (me.turnS > 0 ? -1 : 1); else rx = e; }
    else if (st === 'dive') { h = .75; rx = -Math.atan2(-me.v.y, flat) * .9; } else if (st === 'glide') { h = 1; rx = -Math.atan2(-me.v.y, Math.max(8, me.speed)) * .8; this.bank += (clamp(this.rate * .52, -.95, .95) - this.bank) * damp(.10, dt); rz = this.bank; } else if (st === 'board') { h = .02; this.bank += (-me.carve * .60 - this.bank) * damp(.07, dt); rz = this.bank; rx = me.aloft ? clamp(me.v.y * .03, -.2, .3) : 0; }
    else if (st === 'swim') { h = 1.1; const v = Math.hypot(me.speed, me.v.y); rx = me.under && v > 1.2 ? -Math.atan2(-me.v.y, Math.max(.6, me.speed)) * .9 : 0; this.bank += (clamp(this.rate * .16, -.5, .5) * Math.min(1, v / 5) - this.bank) * damp(.12, dt); rz = this.bank; } else if ((st === 'slide' || st === 'belly' || this.name === 'crawl' || this.name === 'faint' || this.name === 'getup' && me.stance === 'prone') && me.grounded) { const n = me.normal, s = Math.asin(clamp(-(n.x * -Math.sin(this.yaw) + n.z * -Math.cos(this.yaw)), -.9, .9)), r = Math.asin(clamp(n.x * -Math.cos(this.yaw) + n.z * Math.sin(this.yaw), -.9, .9)); rx = s; rz = r + (st === 'slide' ? clamp(this.rate * .10, -.3, .3) : 0); } else this.bank *= 1 - damp(.08, dt);
    const S = 1 - fp; if (st === 'air') this.tilt = [[rx, 0], [rz, 0]]; else { rx = ease(this.tilt[0], rx, st === 'dive' ? .045 : .06, dt); rz = ease(this.tilt[1], rz, .05, dt); } axis(1, 0, 0, rx * S, a1); axis(0, 0, 1, rz * S, a2); qmul(a1, 0, a2, 0, this.rNow, 0); this.centre = h; rot(this.rNow, 0, 0, h, 0, v1); this.sNow = [-v1[0], h - v1[1], -v1[2]];
    if (this.kept) { this.kept = false; for (let i = 0; i < 4; i++) a1[i] = this.rOff[i]; qmulInv(a1, this.rNow, this.rOff); for (let i = 0; i < 3; i++) this.sOff[i] -= this.sNow[i]; }
    { const k = 1 - damp(this.rH, dt); slerp(ID, this.rOff, k, this.rOff); for (let i = 0; i < 3; i++) this.sOff[i] *= k; qmul(this.rOff, 0, this.rNow, 0, this.R, 0); for (let i = 0; i < 3; i++) this.shift[i] = this.sNow[i] + this.sOff[i]; }
    { const w = this.snap, k = 1 - damp(.045, dt), c = Math.cos(this.yaw), z = Math.sin(this.yaw); w[0] *= k; w[1] *= k; w[2] *= k; this.shift[0] += w[0] * c - w[2] * z; this.shift[1] += w[1]; this.shift[2] += w[0] * z + w[2] * c; } if (fp > 0) this.shift[2] += .13 * sm(.5, 1, fp); { const w = this.whirl, all = TAU * (this.mir ? -1 : 1); if (name === 'whirl' && !view.aim) this.whirl = all * sm(.04, .76, this.u); else if (w) { const e = [w - Math.round(w / TAU) * TAU, 0]; ease(e, 0, .05, dt); this.whirl = Math.abs(e[0]) < .01 ? 0 : e[0]; } } const trick = st === 'board' ? me.trick : this.whirl; this.turnY = this.yaw + trick; axis(0, 1, 0, this.turnY, a1); qmul(a1, 0, this.R, 0, a2, 0); axis(0, 1, 0, Math.PI, a3); qmul(a2, 0, a3, 0, this.Q, 0); rot(a1, 0, this.shift[0], this.shift[1], this.shift[2], v1); this.T[0] = p.x + v1[0]; this.T[1] = p.y + v1[1]; this.T[2] = p.z + v1[2];
    // when the game sets him to an edge at once, the body follows softly
    { const m = this.moved, q = this.lastP, v = this.lastV; m[0] = p.x - q[0]; m[1] = p.y - q[1]; m[2] = p.z - q[2]; const e0 = m[0] - v[0] * dt, e1 = m[1] - v[1] * dt, e2 = m[2] - v[2] * dt, d = Math.hypot(e0, e1, e2); if (d < 1.6 && d > .04 && (st === 'ledge' || st === 'climb' || st === 'wall') && this.wasSt !== st) { this.snap[0] -= e0; this.snap[1] -= e1; this.snap[2] -= e2; } this.wasSt = st; q[0] = p.x; q[1] = p.y; q[2] = p.z; v[0] = me.v.x; v[1] = me.v.y; v[2] = me.v.z; }
    // a stair lifts him in one step of the game; hips go on smoothly while the feet are already up there
    const dy = p.y - this.lastY; if (ground && me.grounded && this.stood && Math.abs(dy) > .05 + me.speed * dt * .95 && Math.abs(dy) < .7) { this.stepOff -= dy; this.g[0] -= dy; this.g[1] -= dy; } this.lastY = p.y; this.stood = me.grounded; this.stepOff *= 1 - damp(.055, dt); if (Math.abs(this.stepOff) > .5) this.stepOff = Math.sign(this.stepOff) * .5;
  } /** turn around himself in the second jump */ private whirl = 0; private yawV = 0; private wasBack = false; private turnedBack = false; private turning = false; private tilt = [[0, 0], [0, 0]]; private loadS = [0, 0]; private openS = [0, 0]; private stood = false; private snap = [0, 0, 0]; private moved = [0, 0, 0]; private lastP = [0, 0, 0]; private lastV = [0, 0, 0]; private wasSt = ''; private bank = 0; /** direction of the whole group */ turnY = 0;
  world(x: number, y: number, z: number, o: number[]) { rot(this.Q, 0, x, y, z, o); o[0] += this.T[0]; o[1] += this.T[1]; o[2] += this.T[2]; return o; }
  local(x: number, y: number, z: number, o: number[]) { unrot(this.Q, 0, x - this.T[0], y - this.T[1], z - this.T[2], o); return o; }

  // ---------------------------------------------------------------- what the place and the moment add
  private dress(dt: number, me: Player, p: P3, view: View) {
    const { rig, pose: P, F, FR, st } = this, S = 1 - view.fp, name = this.name, onFoot = name in GROUND && !(name === 'getup' && me.stance === 'prone'), q = rig.q, r = rig.p; rig.fk(P);
    // where the clip wants the feet, before anything leans or sinks
    for (const s of [0, 1]) { const i = FOOT[s]; for (let k = 0; k < 3; k++) F[s * 3 + k] = r[i * 3 + k]; for (let k = 0; k < 4; k++) FR[s * 4 + k] = q[i * 4 + k]; F[s * 3 + 2] = -.05 + (F[s * 3 + 2] + .05) * this.warp * (name === 'move' && this.back ? 1 : 1); if (this.warp < 1) F[s * 3 + 1] = rig.low + (F[s * 3 + 1] - rig.low) * lerp(1, this.warp, .6); }
    // springs: leaning against the acceleration and into curves, knees that give way
    const own = name === 'brake' || name === 'skid' || name === 'turn' || name === 'dash' ? .25 : name === 'round' || name === 'spin' || name === 'pound' ? .12 : 1, ok = me.grounded && onFoot ? own : AIR.has(name) ? .9 : 0, L0 = (spring(this.lean[0], clamp(this.acc[0] * .0105, -.24, .36) * ok, 21, .72, dt) + ease(this.pushK, this.pushing, .08, dt) * .20) * S, L1 = spring(this.lean[1], clamp(-this.acc[1] * .0095, -.34, .34) * ok, 16, .75, dt) * S;
    spring(this.dip, 0, 21, .52, dt); if (this.dip[0] < -.34) { this.dip[0] = -.34; this.dip[1] = Math.max(0, this.dip[1]); } const dip = this.dip[0] * (['land', 'landHard', 'pound', 'roll', 'slide', 'belly'].includes(name) ? .25 : 1) * S;
    if (Math.abs(L0) + Math.abs(L1) > 1e-3) { euler(L0, 0, L1, a1); for (let k = 0; k < 4; k++) a2[k] = q[k]; qmul(a1, 0, a2, 0, a3, 0); rig.set(P, 0, a3); rot(a1, 0, r[0], r[1] - .30, r[2], v1); P[PP] = v1[0]; P[PP + 1] = -v1[2]; P[PP + 2] = v1[1] + .30; }
    P[PP + 2] += dip + this.stepOff * (onFoot ? 1 : 0);
    // on a slope the flat box of a lying man touches the ground with one edge only: his chest goes down to where the ground really is
    { let to = 0; if (me.grounded && me.stance === 'prone' && name !== 'belly') { const h = me.w.ray(v3(p.x, p.y + .8, p.z), DOWN, 1.4, G_WORLD, me.body); if (h) to = clamp(.8 - h.t, -.35, .2); } this.lay += (to - this.lay) * damp(.06, dt); if (Math.abs(this.lay) > .002) P[PP + 2] += this.lay * S; }
    // back: torso towards the target, breath, hits, the bow of a landing
    { const tw = view.aim && !this.busy ? clamp(wrap(view.yaw - this.yaw - (name === 'board' ? -.75 : 0)), -1.3, 1.3) : 0, bd = view.aim && !this.busy ? -view.pitch * (view.fp > .4 ? .55 : .35) : 0; this.twist += (tw - this.twist) * damp(.045, dt); this.bend += (bd - this.bend) * damp(.045, dt); const br = Math.sin(this.wind) * (.010 + .035 * this.effort), [a, b, c] = this.shock; euler(this.bend - dip * .55 * S + br + clamp(a[0] * 1.05, -.42, .42), this.twist + clamp(c[0] * 1.1, -.5, .5), clamp(b[0] * .95, -.4, .4), a1); slerp(ID, a1, .34, a2); for (const i of [B.spine1, B.spine2, B.spine3]) { rig.fk(P); rig.turn(P, i, a2); } const cl = Math.sin(this.wind - .5) * (.014 + .05 * this.effort); for (const [i, s] of [[B.claL, 1], [B.claR, -1]] as const) { rig.fk(P); axis(0, 0, 1, cl * s, a2); rig.turn(P, i, a2); } }
    if (name === 'slide' || name === 'belly') { const f = clamp(me.speed / 12, 0, 1) * sm(.05, .2, this.t), c = this.clock, a = (Math.sin(c * 41) * .6 + Math.sin(c * 67 + 1) * .4) * f, b = (Math.sin(c * 29 + 2) * .6 + Math.sin(c * 53) * .4) * f, w = Math.sin(c * 4.4), S2 = this.mir ? -1 : 1; P[PP + 2] += .009 * a; const T = (i: number, x: number, y: number, z: number) => { rig.fk(P); euler(x, y, z, a2); rig.turn(P, i, a2); };
      if (name === 'slide') { T(B.spine2, .022 * a + .05 * w, .04 * b, (.035 * b + .03 * Math.sin(c * 3.1)) * S2); T(B.thighL, .022 * b + .02 * w, 0, .02 * a); T(B.thighR, .022 * a - .02 * w, 0, .02 * b); T(B.calfL, .03 * a, 0, 0); T(B.calfR, .03 * b, 0, 0); } else { T(B.spine2, .02 * a, 0, .03 * b); T(B.thighL, .03 * b, 0, 0); T(B.thighR, .03 * a, 0, 0); } }
    this.guard(dt, me); rig.fk(P); this.feet(dt, me, p, onFoot); this.look(dt, me, view); this.touch(dt, me, view);
    void st;
  }
  /** arms of the guard, thrown open when it breaks; the sweep of a parry; the jerk of a hit */
  private guard(dt: number, me: Player) {
    this.guardK = clamp(ease(this.guardS, me.guard ? 1 : 0, me.guard ? .032 : .06, dt), 0, 1); const o = clamp(ease(this.openS, this.open > 0 ? 1 : 0, this.open > 0 ? .022 : .07, dt), 0, 1); this.flinch *= Math.exp(-dt / .11); const fl = clamp(ease(this.flinchS, this.flinch > .02 ? this.flinch : 0, .02, dt), 0, 1), pt = this.parry; if (pt < 1) this.parry += dt; if (this.guardK < .004 && !me.guard && o < .004 && pt > .5 && fl < .004) return; if (!this.haveG) { this.haveG = true; this.build.solve(POSE.guard, this.G); this.build.solve(POSE.open, this.O); this.build.solve(POSE.flinch, this.H); } if (fl > .004) mixMask(this.pose, this.H, fl * .75 * (1 - this.guardK), ARMS, this.pose);
    mixMask(this.pose, this.G, this.guardK * (1 - o), ARMS, this.pose); if (o > 0) mixMask(this.pose, this.O, o, ARMS, this.pose); if (pt < .5) { sample(this.C.parry, pt, this.X); mixMask(this.pose, this.X, sm(0, .03, pt) * sm(.48, .28, pt), UPPER, this.pose); } const j = this.jolt[0]; if (Math.abs(j) > .002) { this.rig.fk(this.pose); axis(1, 0, 0, clamp(j, -.4, .4), a1); for (const i of UP) this.rig.turn(this.pose, i, a1); }
  } private flinch = 0; private flinchS = [0, 0]; private parry = 9; private H = pose(); private haveG = false; private guardS = [0, 0];

  /** Feet on the real ground. The ball of a standing foot keeps its place; when the leg gets too short behind him the heel lifts, the way it does when people push off. Only when that is not enough the hips sink. */
  private feet(dt: number, me: Player, p: P3, onFoot: boolean) {
    const { rig, pose: P, F, FR, L, st, g, n, T3 } = this, on = onFoot && me.grounded && me.onFeet ? 1 : 0; this.footK = clamp(this.footK + (on ? dt / .05 : -dt / .07), 0, 1); const w = this.footK; if (w <= 0) { for (const l of L) { l.on = l.used = false; l.ex = l.ez = l.ey = l.step = 0; } this.hipOff = 0; g[0] = g[1] = 0; return; }
    const slow = this.name === 'skid' || this.name === 'brake', stay = slow ? me.speed < .9 ? 1 : 0 : this.name === 'turn' ? me.turned ? 1 : 0 : GROUND[this.name] ?? 0, run = this.name === 'move', calm = this.name === 'idle' || this.name === 'land' || this.name === 'landHard' || this.name === 'kick' || this.name === 'sneak' && me.speed < .3, y = [0, 0], O = rig.off, toe = Math.abs(O[BALL[0] * 3 + 1]);
    for (const s of [0, 1]) {
      const l = L[s], f = s * 3, b = BALL[s] * 3; /* the ball of the foot, exactly on the floor while it stands and never under it */ rot(FR, s * 4, O[b], O[b + 1], O[b + 2], v2); const low = rig.tread(s, F[f + 1], FR, s * 4), lift = low < 0 ? -low : -low * sm(.4, .95, st[s]); T3[f] = F[f] + v2[0]; T3[f + 1] = F[f + 1] + v2[1] + lift; T3[f + 2] = F[f + 2] + v2[2];
      this.world(T3[f], T3[f + 1], T3[f + 2], v1); const wx = v1[0], wz = v1[2];
      // where it stands: either planted, or on its way to a new place
      if (l.step > 0) { l.step -= dt; const k = clamp(1 - l.step / .2, 0, 1), e = 1 - k * k * (3 - 2 * k); l.ex = l.x0 * e; l.ez = l.z0 * e; l.ey = l.y0 * e; y[s] = Math.sin(Math.PI * k) * clamp(Math.hypot(l.x0, l.z0) * .35 + Math.abs(l.y0) * .06, .025, .09); }
      else {
        if (st[s] < .3) l.used = false; if (stay > 0 && st[s] > .5 && !l.on && !l.used) { l.on = true; l.x = wx + l.ex; l.z = wz + l.ez; l.yaw = this.yaw + l.ey; }
        if (l.on) { const ex = l.x - wx, ez = l.z - wz, ey = wrap(l.yaw - this.yaw), d = Math.hypot(ex, ez), lim = calm ? .9 : run ? .24 : this.name === 'turn' ? .42 : .5; if (st[s] < .3 || stay <= 0 || d > lim) { l.on = false; l.used = d > lim; } else { l.ex = ex; l.ez = ez; l.ey = ey; if (calm && (d > .13 || Math.abs(ey) > .5) && L[1 - s].step <= 0 && (d + Math.abs(ey) * .2 >= Math.hypot(L[1 - s].ex, L[1 - s].ez) + Math.abs(L[1 - s].ey) * .2)) { l.on = false; l.step = .2; l.x0 = ex; l.z0 = ez; l.y0 = ey; } } }
        if (!l.on && l.step <= 0) { const k = 1 - damp(run ? .06 : .04, dt); l.ex *= k; l.ez *= k; l.ey *= k; }
      }
      const h = me.w.ray(v3(wx + l.ex, p.y + .95, wz + l.ez), DOWN, 1.95, G_WORLD, me.body); let to = h ? .95 - h.t : 0; if ((to < -.50 || to > .44) && !(h && h.n.y > .5 && Math.abs(to + (h.n.x * (wx + l.ex - p.x) + h.n.z * (wz + l.ez - p.z)) / h.n.y) < .22)) to = 0; /* a step too high or too deep is no ground for this foot, a steep slope is */ g[s] += (to - g[s]) * damp(.028, dt); const k = damp(.05, dt); for (let i = 0; i < 3; i++) { const c = h && h.n.y > .6 && Math.abs(to) > 0 ? [h.n.x, h.n.y, h.n.z][i] : i === 1 ? 1 : 0; n[f + i] += (c - n[f + i]) * k; }
    }
    // hips go down until both feet can reach the ground
    const low = run ? (Math.min(g[0], 0) + Math.min(g[1], 0)) * .5 + Math.max(0, Math.min(g[0], g[1])) : Math.min(g[0], g[1]); this.hipOff += (low - this.hipOff) * damp(.05, dt); P[PP + 2] += this.hipOff * w; rig.fk(P); let more = 0; const R = rig.leg * .994;
    for (const s of [0, 1]) {
      const f = s * 3, i = THIGH[s] * 3; this.world(T3[f], T3[f + 1], T3[f + 2], v1); this.local(v1[0] + L[s].ex * w, v1[1] + (g[s] + y[s]) * w, v1[2] + L[s].ez * w, v2); T3[f] = v2[0]; T3[f + 1] = v2[1]; T3[f + 2] = v2[2];
      // the foot turns with its place and lies on the slope, around its ball
      axis(0, 1, 0, L[s].ey * w, a1); qmul(a1, 0, FR, s * 4, a2, 0); const k = w * lerp(.35, 1, st[s]); unrot(this.Q, 0, n[f] * k, 1 + (n[f + 1] - 1) * k, n[f + 2] * k, v1); const m = Math.hypot(v1[0], v1[1], v1[2]) || 1; between(0, 1, 0, v1[0] / m, v1[1] / m, v1[2] / m, a1); qmul(a1, 0, a2, 0, FR, s * 4);
      // longest leg: straight, with the heel up behind him, or flat in front of him
      const back = T3[f + 2] < rig.p[i + 2] + .1 ? 1 : 0, len = R + (back ? toe * .72 : toe * .2), dx = T3[f] - rig.p[i], dz = T3[f + 2] - rig.p[i + 2], reach = Math.sqrt(Math.max(.05, len * len - dx * dx - dz * dz)), over = rig.p[i + 1] - T3[f + 1] - reach; if (over > 0) more = Math.max(more, over * Math.max(st[s], .1));
    }
    this.sink += (Math.min(more, .3) - this.sink) * (more > this.sink ? damp(.012, dt) : damp(.05, dt)); if (this.sink > .001) { P[PP + 2] -= this.sink * w; rig.fk(P); }
    for (const s of [0, 1]) {
      const f = s * 3, i = THIGH[s] * 3, b = BALL[s] * 3; for (let k = 0; k < 4; k++) a3[k] = FR[s * 4 + k]; rot(a3, 0, -O[b], -O[b + 1], -O[b + 2], v1); let x = T3[f] + v1[0], Y = T3[f + 1] + v1[1], z = T3[f + 2] + v1[2], up = false;
      const hx = rig.p[i] - T3[f], hy = rig.p[i + 1] - T3[f + 1], hz = rig.p[i + 2] - T3[f + 2], d = Math.hypot(hx, hy, hz), far = Math.hypot(rig.p[i] - x, rig.p[i + 1] - Y, rig.p[i + 2] - z);
      if (far > R && d > .3 && z < rig.p[i + 2] + .1) { // the heel lifts: the ankle turns around the ball until the leg reaches it
        const c = clamp((d * d + toe * toe - R * R) / (2 * d * toe), -1, 1), ux = hx / d, uy = hy / d, uz = hz / d, ax = v1[0] / toe, ay = v1[1] / toe, az = v1[2] / toe, q = ax * ux + ay * uy + az * uz; let nx = ax - ux * q, ny = ay - uy * q, nz = az - uz * q; const m = Math.hypot(nx, ny, nz) || 1, e = Math.sqrt(1 - c * c) / m; nx = ux * c + nx * e; ny = uy * c + ny * e; nz = uz * c + nz * e;
        between(ax, ay, az, nx, ny, nz, a1); qmul(a3, 0, P, BALL[s] * 4, a4, 0); qmul(a1, 0, a3, 0, a2, 0); for (let k = 0; k < 4; k++) a3[k] = a2[k]; x = T3[f] + nx * toe; Y = T3[f + 1] + ny * toe; z = T3[f + 2] + nz * toe; up = true;
      }
      rig.reach(P, THIGH[s], x, Y, z, w); if (w < 1) { for (let k = 0; k < 4; k++) a1[k] = rig.q[FOOT[s] * 4 + k]; slerp(a1, a3, w, a3); } rig.set(P, FOOT[s], a3); if (up && w > .5) rig.set(P, BALL[s], a4); rig.fkFrom(P, BALL[s]);
    }
  } private T3 = [0, 0, 0, 0, 0, 0]; private sink = 0; private lay = 0;

  /** neck and head turn to what matters, but only as far as a neck can */
  private look(dt: number, me: Player, view: View) {
    const { rig, pose: P, name } = this, free: Record<string, number> = { round: .2, spin: 0, flykick: .2, stomp: 0, pound: 0, idle: .85, move: .7, sneak: .92, brake: .4, skid: .3, land: .5, stride: .5, tucked: .25, fist: .25, arch: .3, hurdle: .4, scramble: .5, whirl: 0, grab: .2, hop: .4, reachUp: .25, wallJump: .3, fall: .5, leap: .3, glide: .4, board: .8, hang: .5, crawl: .85, swim: .35, kick: .6, slide: .85, squat: .5, roll: 0, belly: .7 };
    let k = free[name] ?? 0, yaw = view.yaw, pitch = clamp(-view.pitch, -.7, .8); if (this.fid) k *= .15; k *= 1 - .75 * clamp(this.flinchS[0], 0, 1); if (view.at) { this.world(rig.p[B.head * 3], rig.p[B.head * 3 + 1], rig.p[B.head * 3 + 2], v1); const x = view.at.x - v1[0], y = view.at.y - v1[1], z = view.at.z - v1[2]; yaw = Math.atan2(-x, -z); pitch = clamp(-Math.atan2(y, Math.hypot(x, z)), -.8, .8); }
    const z = this.gaze; let d = wrap(yaw - this.turnY); if (!view.at && name === 'move' && !view.aim) { /* running, he looks into the curve before the body gets there */ d = clamp(d, -.9, .9) * .6 + clamp(this.rate * .10, -.5, .5); } k *= 1 - sm(1.9, 2.6, Math.abs(d)); d = clamp(d, -1.25, 1.25); z[0] += (d - z[0]) * damp(.085, dt); z[1] += (pitch - z[1]) * damp(.10, dt); z[2] += (k - z[2]) * damp(.12, dt); if (z[2] < .01) return;
    // the direction of the chest from its left side, so that it also holds when he is bent over; the head stays upright, the neck goes half the way
    const c = B.spine3 * 4, h = B.head * 4, n = B.neck * 4, g = z[2]; qmulInv2(rig.q, c, this.g0, c, a1); rot(a1, 0, 1, 0, 0, v1); const cy = Math.atan2(-v1[2], v1[0]); rot(a1, 0, 0, 0, 1, v2); const cp = -Math.asin(clamp(v2[1], -1, 1)), ty = cy + clamp(wrap(z[0] - cy), -1.15, 1.15), tp = cp + clamp(z[1] - cp, -1.05, .75); euler(tp, ty, 0, a2);
    slerp(a1, a2, .5, a3); qmul(a3, 0, this.g0, n, a3, 0); for (let i = 0; i < 4; i++) a1[i] = rig.q[n + i]; slerp(a1, a3, g, a3); qmul(a2, 0, this.g0, h, a2, 0); for (let i = 0; i < 4; i++) a1[i] = rig.q[h + i]; slerp(a1, a2, g, a2); rig.set(P, B.neck, a3); rig.set(P, B.head, a2); rig.fkFrom(P, B.neck); void me;
  }

  /** Hands and feet that hold on to something real: a place in the world, where fingers and palm point, and how firmly. It swells and fades softly, and a hand that lets go is the last thing to leave. */
  private holds = [0, 1, 2, 3].map(() => ({ k: [0, 0], want: 0, slow: .045, quick: .026, x: 0, y: 0, z: 0, o: [0, 0, 0], f: [0, 0, -1], p: [0, -1, 0] })); private hangK = [0, 0]; private pushK = [0, 0];
  private hold(i: number, want: number, x: number, y: number, z: number, f?: number[], p?: number[], slow = .045, quick = .03) { const h = this.holds[i]; if (h.k[0] > .02 && Math.hypot(x - h.x, y - h.y, z - h.z) > .10 + .3 * Math.hypot(this.moved[0], this.moved[1], this.moved[2])) { h.o[0] += h.x - x; h.o[1] += h.y - y; h.o[2] += h.z - z; } h.want = want; h.x = x; h.y = y; h.z = z; h.slow = slow; h.quick = quick; if (f) h.f = f; if (p) h.p = p; }
  private touch(dt: number, me: Player, view: View) {
    const n = me.wallN, name = this.name, { rig, pose: P, holds } = this; for (const h of holds) h.want = 0;
    // fingers over the edge, palm on top of it
    const edge = (s: number, k: number, out: number, at: P3) => { const S = s ? -1 : 1, d = me.wallD - .015, y = me.ledgeTop.y + .015; this.hold(s, k, at.x - n.x * d + n.z * S * out, y, at.z - n.z * d - n.x * S * out, [-n.x * .8, -.35, -n.z * .8], [0, -1, 0]); };
    const hang = ease(this.hangK, name === 'hang' ? 1 : 0, .035, dt); if (hang > .01) { /* arms almost straight: the hips hang as deep as they allow */ this.local(me.p.x, me.ledgeTop.y, me.p.z, v1); let up = 0; for (const s of [0, 1]) up += v1[1] - rig.p[UP[s] * 3 + 1]; P[PP + 2] += clamp(up / 2 - Math.sqrt((rig.arm * .965) ** 2 - .33 * .33), -.35, .35) * hang; rig.fk(P); }
    if (name === 'hang') { edge(0, 1, .25, me.p); edge(1, 1, .25, me.p); } else if (name === 'climb' && me.t < .25) { edge(0, 1, .25, me.climbFrom); edge(1, 1, .25, me.climbFrom); } else if (name === 'mantle' && me.t < .20) { edge(1, 1, .20, me.climbFrom); if (me.t < .17) edge(0, .9, .20, me.climbFrom); }
    else if (name === 'wall') {
      const s = this.mir ? 1 : 0, S = s ? -1 : 1, d = me.wallD - .02, px = me.p.x - n.x * d, pz = me.p.z - n.z * d, sx = -n.z, sz = n.x; this.hold(s, 1, px + sx * S * -.16 + n.x * .03, me.p.y + 1.62 + Math.sin(this.clock * 27) * .006, pz + sz * S * -.16 + n.z * .03, [sx * S * .25, .95, sz * S * .25], [-n.x, 0, -n.z]);
      for (const f of [0, 1]) { const o = f === s ? .10 : -.24; this.hold(2 + f, 1, px - sx * S * o + n.x * .10, me.p.y + (f === s ? .34 : .06), pz - sz * S * o + n.z * .10); }
    } else if (name === 'slide' && this.t > .10) this.floorHand(me, this.mir ? 0 : 1, 1); else if (name === 'crawl' || name === 'faint' || name === 'getup' && this.dawn < WAKE.rise + 2.0) { this.floorHand(me, 0, .9); this.floorHand(me, 1, .9); }
    // a wall in front of him: on the ground he leans into it with both hands, in a jump his hands run up on it
    { let w = 0; const up = me.state === 'air' && (name.startsWith('jump') || name === 'fall' || name === 'wallJump') && me.airTime > .08, on = name === 'move' && me.speed < 1.6 && me.state === 'ground'; if ((up || on) && me.wish > .3 && !view.aim && !me.guard && view.fp < .1) { const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), h = me.w.ray(v3(me.p.x, me.p.y + (up ? 1.5 : 1.3), me.p.z), v3(fx, 0, fz), up ? .8 : .7, G_WORLD, me.body); if (h && Math.abs(h.n.y) < .4 && h.n.x * fx + h.n.z * fz < -.6) { w = on ? 1 : 0; for (const s of [0, 1]) { const S = s ? -1 : 1, y = up ? 1.62 + clamp(me.v.y * .012, -.1, .12) : 1.34 + Math.sin(this.ph * TAU + s * Math.PI) * .03; this.hold(s, up ? sm(.8, .55, h.t) : 1, me.p.x + fx * (h.t - .035) + fz * S * .24, me.p.y + y, me.p.z + fz * (h.t - .035) - fx * S * .24, [fz * S * .2, 1, -fx * S * .2], [-h.n.x, 0, -h.n.z], .06, up ? .045 : .07); } } } this.pushing = w; }
    for (let i = 0; i < 4; i++) { const h = holds[i], k = clamp(ease(h.k, h.want, h.want > 0 ? h.quick : h.slow, dt), 0, 1); if (k < .01 && !h.want) { h.o.fill(0); continue; } const o = h.o, e = 1 - damp(.04, dt); for (let j = 0; j < 3; j++) o[j] *= e; if (i < 2) this.put(i, h.x + o[0], h.y + o[1], h.z + o[2], k, h.f, h.p); else { this.local(h.x + o[0], h.y + o[1], h.z + o[2], v1); rig.reach(P, THIGH[i - 2], v1[0], v1[1], v1[2], k); } }
  } private pushing = 0;
  /** a hand on the ground below it: at the place where the move brings it, or where it is told to */
  private floorHand(me: Player, s: number, k: number, x?: number, z?: number, f?: number[]) { const { rig } = this, i = HAND[s] * 3; if (x === undefined) { this.world(rig.p[i], rig.p[i + 1], rig.p[i + 2], v1); x = v1[0]; z = v1[2]; } const h = me.w.ray(v3(x, me.p.y + .5, z!), DOWN, 1.2, G_WORLD, me.body); if (!h) return; if (!f) { rot(this.Q, 0, 0, 0, -1, v2); f = [v2[0], v2[1] * .3, v2[2]]; } this.hold(s, k, x, me.p.y + .5 - h.t + .045, z!, f, [-h.n.x, -h.n.y, -h.n.z], .05, .055); }
  /** puts a hand to a place in the world, with the direction of its fingers and of its palm */
  private put(s: number, x: number, y: number, z: number, k: number, fingers: number[], palm: number[]) {
    const { rig, pose: P } = this, S = s ? -1 : 1, h = HAND[s]; if (k <= 0) return; rig.fkFrom(P, UP[s] - 1); /* the elbow goes down and out, as seen from the chest */ qmulInv2(rig.q, B.spine3 * 4, this.g0, B.spine3 * 4, a1); rot(a1, 0, .45 * S, -.75, -.5, v2); const A = UP[s] * 3, r = rig.p; for (let i = 0; i < 3; i++) v2[i] = lerp((r[A + 3 + i] - r[A + i]) * 3, v2[i], Math.min(1, k * 1.5)); this.local(x, y, z, v1); rig.reach(P, UP[s], v1[0], v1[1], v1[2], k, v2); unrot(this.Q, 0, fingers[0], fingers[1], fingers[2], v1); unrot(this.Q, 0, palm[0], palm[1], palm[2], v2); let l = Math.hypot(v1[0], v1[1], v1[2]) || 1; for (let i = 0; i < 3; i++) v1[i] /= l; const d = v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]; for (let i = 0; i < 3; i++) v2[i] -= v1[i] * d; l = Math.hypot(v2[0], v2[1], v2[2]) || 1; for (let i = 0; i < 3; i++) v2[i] /= l;
    basis(v1[0] * S, v1[1] * S, v1[2] * S, -v2[0], -v2[1], -v2[2], a1); qmul(a1, 0, this.g0, h * 4, a2, 0); for (let i = 0; i < 4; i++) a3[i] = rig.q[h * 4 + i]; slerp(a3, a2, k, a3); rig.set(P, h, a3);
  }
}
const ID = [0, 0, 0, 1], a1 = [0, 0, 0, 1], a2 = [0, 0, 0, 1], a3 = [0, 0, 0, 1], a4 = [0, 0, 0, 1], v1 = [0, 0, 0], v2 = [0, 0, 0];
function slerp(a: ArrayLike<number>, b: ArrayLike<number>, k: number, o: number[]) { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } let x = 1 - k, y = k; if (d < .9995) { const t = Math.acos(d), n = 1 / Math.sin(t); x = Math.sin((1 - k) * t) * n; y = Math.sin(k * t) * n; } y *= s; const p = a[0] * x + b[0] * y, q = a[1] * x + b[1] * y, r = a[2] * x + b[2] * y, w = a[3] * x + b[3] * y, l = 1 / Math.hypot(p, q, r, w); o[0] = p * l; o[1] = q * l; o[2] = r * l; o[3] = w * l; }
/** a * inverse(b) */ function qmulInv(a: number[], b: number[], o: number[]) { const c = [-b[0], -b[1], -b[2], b[3]]; qmul(a, 0, c, 0, o, 0); }
function qmulInv2(a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, o: number[]) { const c = [-b[j], -b[j + 1], -b[j + 2], b[j + 3]]; qmul(a, i, c, 0, o, 0); }
