import type { Player, Intent } from '../../src/sim/player';
import type { World } from '../../src/sim/world';
import type { Guns, Trigger } from '../../src/sim/guns';
import { surface, MIRROR } from '../../src/sim/terrain';
import { BASE } from '../../src/sim/level';
/** what happens in a scene: where he stands, what the player presses, from where we look (view: angle around him, 90 degrees = his right side) */
export interface Scene { setup: (me: Player, w: World) => void; ready?: (me: Player, w: World) => void; drive?: (t: number, i: Intent, me: Player, tr: Trigger, g: Guns) => void; aim?: (t: number, me: Player) => [number, number]; from?: number; to?: number; every?: number; view?: number; dist?: number; up?: number; fixed?: boolean; heading?: number; suit?: boolean; /** boxes that exist only here: centre x z, bottom and height over the ground of the place, width, depth */ boxes?: [number, number, number, number, number, number][] }
const at = (x: number, y: number, z: number, yaw = 0) => (me: Player) => { me.teleport(x, y, z); me.yaw = yaw; };
/** open flat ground in the ruins, facing north (minus z) */ const flat = (me: Player) => { me.teleport(-14, surface(-14, 14) + .05, 14); me.yaw = 0; };
const press = (t: number, a: number) => t >= a && t < a + .0166;
/** a stair to the north, and down again behind it */ const STAIR: Scene['boxes'] = Array.from({ length: 21 }, (_, i) => [-14, 8 - i * .34, -1, 1 + .19 * (i < 10 ? i : 20 - i), 4, .34]);
const sky = (me: Player) => { me.teleport(60, surface(60, 40) + 90, 40); me.yaw = 0; }, sea = (me: Player) => { me.teleport(-20, MIRROR - 1.3, -420); me.yaw = 0; }, high = (h: number) => (me: Player) => { me.teleport(-14, surface(-14, 14) + h, 14); me.yaw = 0; };
const hit = (me: Player, d: number, x: number, z: number) => me.hurt(d, { x: me.p.x + x, y: me.p.y, z: me.p.z + z });
const run = (t: number, i: Intent, s = false) => { i.mz = -1; i.sprint = s; };
/** always this one of the jumps */ const force = (k: number) => (me: Player) => { const m = me as any; m.another = () => { m.style = k; m.swap = !!m.lead && [0, 4, 5].includes(k) && m.jumpKind !== 'double'; m.jumps++; }; };
export const scenes: Record<string, Scene> = {
  idle: { setup: flat, to: 12, every: .5, view: Math.PI * .8 },
  walk: { setup: flat, drive: (t, i) => { i.mz = -.42; }, from: .8, to: 2.0, every: .05 },
  slow: { setup: flat, drive: (t, i) => { i.mz = -.28; }, from: 1, to: 2.15, every: .05 },
  jog: { setup: flat, drive: (t, i) => { i.mz = -.40; }, from: 1, to: 1.8, every: .0333 },
  jog2: { setup: flat, drive: (t, i) => { i.mz = -.62; }, from: 1, to: 1.8, every: .0333 },
  pushing: { setup: flat, drive: (t, i) => { i.mz = -Math.min(1, t * .4); }, from: .3, to: 2.7, every: .1 },
  run: { setup: flat, drive: (t, i) => run(t, i), from: .8, to: 1.55, every: .0333 },
  sprint: { setup: flat, drive: (t, i) => run(t, i, true), from: .8, to: 1.4, every: .0333 },
  start: { setup: flat, drive: (t, i) => { if (t > .1) run(t, i); }, from: .05, to: .85, every: .0333 },
  stop: { setup: flat, drive: (t, i) => { if (t < .9) run(t, i, true); }, from: .8, to: 1.6, every: .0333 },
  pivot: { setup: flat, drive: (t, i) => { i.sprint = true; i.mz = t < .9 ? -1 : 1; }, from: .8, to: 1.6, every: .0333, fixed: true, heading: 0 },
  curve: { setup: flat, drive: (t, i) => { const a = t * 2.4; i.mx = Math.sin(a); i.mz = -Math.cos(a); i.sprint = true; }, from: .8, to: 1.9, every: .05, view: Math.PI },
  jump: { setup: flat, drive: (t, i) => { i.jump = press(t, .1); i.jumpHeld = true; }, from: .05, to: 1.45, every: .05 },
  runjump: { setup: flat, drive: (t, i) => { run(t, i); i.jump = press(t, .7); i.jumpHeld = true; }, from: .65, to: 2.05, every: .05 },
  // every jump from the run, the second ones of a chain and the ones from the spot by themselves
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(k => ['run' + k, { setup: flat, suit: k < 5, ready: force(k), drive: (t: number, i: Intent) => { run(t, i); i.jump = press(t, .7); i.jumpHeld = true; }, from: .66, to: 1.98, every: .11, view: 3.0 }])),
  ...Object.fromEntries([0, 1, 2].map(k => ['two' + k, { setup: flat, ready: force(k), drive: (t: number, i: Intent, me: Player) => { run(t, i); i.jumpHeld = true; if (t > .5 && t < 2 && me.grounded) i.jump = true; }, from: 1.5, to: 3.0, every: .11, view: 3.0 }])),
  ...Object.fromEntries([0, 1, 2].map(k => ['spot' + k, { setup: flat, ready: force(k), drive: (t: number, i: Intent) => { i.jump = press(t, .1); i.jumpHeld = true; }, from: .1, to: 1.42, every: .11, view: 3.0 }])),
  sprintjump: { setup: flat, drive: (t, i) => { run(t, i, true); i.jump = press(t, .7); i.jumpHeld = true; }, from: .65, to: 2.05, every: .05 },
  triple: { setup: flat, drive: (t, i, me) => { run(t, i, true); i.jumpHeld = true; if (t > .5 && me.grounded) i.jump = true; }, from: 1.4, to: 4.2, every: .1 },
  tap: { setup: flat, drive: (t, i) => { run(t, i); i.jump = press(t, .7); i.jumpHeld = t < .75; }, from: .65, to: 1.4, every: .0333 },
  fall: { setup: me => me.teleport(-14, surface(-14, 14) + 22, 14), from: 0, to: 2.4, every: .1 },
  hardland: { setup: me => me.teleport(-14, surface(-14, 14) + 12, 14), from: .7, to: 2.0, every: .05 },
  flip: { setup: flat, drive: (t, i) => { run(t, i); i.flip = press(t, .7); i.jumpHeld = true; }, from: .65, to: 2.0, every: .05 },
  backflip: { setup: flat, drive: (t, i) => { i.crouch = press(t, 0); i.crouchHeld = t < .4; i.jump = press(t, .3); i.jumpHeld = true; }, from: .1, to: 1.9, every: .066 },
  sideflip: { setup: flat, drive: (t, i) => { i.sprint = true; i.mz = t < .9 ? -1 : 1; i.jump = press(t, .95); i.jumpHeld = true; }, from: .85, to: 2.1, every: .05, fixed: true, heading: 0 },
  long: { setup: flat, drive: (t, i) => { run(t, i); i.crouch = press(t, .6); i.crouchHeld = t > .6 && t < 1; i.jump = press(t, .8); i.jumpHeld = true; }, from: .55, to: 2.0, every: .06 },
  dive: { setup: flat, drive: (t, i) => { run(t, i); i.jump = press(t, .5); i.jumpHeld = true; i.dive = press(t, .75); }, from: .5, to: 2.3, every: .075 },
  slide: { setup: flat, drive: (t, i) => { if (t < 1.1) run(t, i, true); i.crouch = press(t, .7); }, from: .65, to: 2.4, every: .075 },
  roll: { setup: flat, drive: (t, i) => { run(t, i); i.roll = press(t, .6); }, from: .55, to: 1.4, every: .0333 },
  crouch: { setup: flat, drive: (t, i) => { i.crouch = press(t, .1); if (t > .7) i.mz = -1; }, from: .05, to: 2.0, every: .08 },
  prone: { setup: flat, drive: (t, i) => { i.prone = press(t, .1); if (t > .9) i.mz = -1; }, from: .05, to: 2.6, every: .1 },
  ledge: { setup: at(-3, BASE + .3, -12.6), drive: (t, i) => { i.mz = t < 1.3 || t > 2.3 ? -1 : 0; i.jump = press(t, .5) || press(t, 2.6); i.jumpHeld = true; }, from: .45, to: 3.3, every: .1 },
  // over a wall and up onto a block without stopping, each way by itself
  ...Object.fromEntries(([[0, 1.0, .35], [1, 1.0, .35], [2, 1.0, .35], [3, .62, .35], [10, 1.05, 6], [11, .65, 6]] as const).map(([k, h, d]) => ['way' + k, { setup: flat, boxes: [[-14, 7.5 - d / 2, -1, 1 + h, 5, d]], ready: (me: Player) => { (me as any).way = () => k; }, drive: (t: number, i: Intent) => run(t, i, true), from: .40, to: 1.30, every: .0333, view: 3.0 }])),
  vault: { setup: at(6, BASE + .3, 31), drive: (t, i) => { run(t, i); i.jump = press(t, .25); i.jumpHeld = t < .3; }, from: .2, to: 1.3, every: .05 },
  wall: { setup: at(9.35, BASE + .3, -21, Math.PI / 2), drive: (t, i, me) => { const s = (globalThis as any).SIDE ??= { v: -1, l: 0 }; if (t < .02) { s.v = -1; s.l = 0; } i.mx = s.v; i.jumpHeld = true; if (me.state === 'ground' && t > .4 && me.p.y < BASE + 2) i.jump = true; if (me.state === 'wall' && t - s.l > .5 && me.t > .3) { i.jump = true; s.l = t; s.v = -s.v; } }, from: .4, to: 3, every: .1 },
  shoot: { setup: flat, drive: (t, i, me, tr) => { tr.fire = t > .2; }, aim: t => [t * .9, .1], from: .1, to: 3, every: .125, fixed: true, view: 2.4 },
  runshoot: { setup: flat, drive: (t, i, me, tr) => { run(t, i); tr.fire = t > .3; }, aim: () => [.9, 0], from: .5, to: 1.5, every: .05 },
  swim: { setup: at(-20, MIRROR - 1.3, -420), drive: (t, i) => { if (t > 1.5) i.mz = -1; }, from: 0, to: 4, every: .18 },
  dead: { setup: flat, drive: (t, i, me) => { if (press(t, .2)) me.hurt(999, { x: me.p.x, y: me.p.y, z: me.p.z - 2 }); }, from: .15, to: 2.1, every: .085 },
  hurt: { setup: flat, drive: (t, i, me) => { if (press(t, .2)) me.hurt(25, { x: me.p.x, y: me.p.y, z: me.p.z - 2 }); }, from: .15, to: 1.4, every: .055 },
  guard: { setup: flat, drive: (t, i) => { i.guard = t > .2 && t < 1.4; }, from: .1, to: 1.9, every: .08 },
  kick: { setup: flat, drive: (t, i) => { i.kick = press(t, .1); if (t < .3) i.mz = -.2 * (t > .09 ? 1 : 0); }, from: .1, to: .7, every: .0333, view: 3.0 },
  combo: { setup: flat, drive: (t, i) => { i.kick = press(t, .1) || press(t, .32); }, from: .1, to: 1.1, every: .0333, view: 3.0 },
  flykick: { setup: flat, drive: (t, i) => { run(t, i); i.kick = press(t, .7); }, from: .68, to: 1.4, every: .0333, view: 3.0 },
  stomp: { setup: flat, drive: (t, i) => { run(t, i); if (t > 1.3) i.mz = 0; i.jump = press(t, .6); i.jumpHeld = true; i.kick = press(t, 1.2); }, from: 1.15, to: 2.1, every: .0333, view: 3.0 },
  human: { setup: flat, suit: false, drive: (t, i) => { if (t > .3 && t < 2) i.mz = -1; i.jump = press(t, 1.3); i.jumpHeld = true; }, from: .1, to: 2.8, every: .12 },
  // ---- more places and states
  longfall: { setup: high(58), from: .4, to: 3.1, every: .11 },
  fallroll: { setup: high(13), drive: (t, i) => { run(t, i); i.crouchHeld = true; }, from: .2, to: 1.8, every: .05 },
  jumpstick: { setup: flat, drive: (t, i) => { if (t > .1) run(t, i); i.jump = press(t, .1); i.jumpHeld = true; }, from: .05, to: 1.6, every: .05 },
  brake: { setup: flat, drive: (t, i) => { if (t < .9) run(t, i); }, from: .8, to: 1.6, every: .0333 },
  back: { setup: flat, drive: (t, i, me, tr) => { run(t, i); tr.fire = t > .3; }, aim: () => [Math.PI, 0], from: .25, to: 1.5, every: .05 },
  turnspot: { setup: flat, drive: (t, i, me, tr) => { tr.fire = t > .2; }, aim: t => [t < .5 ? 0 : 1.9, 0], from: .3, to: 1.9, every: .066 },
  mantle: { setup: flat, boxes: [[-14, 5, -1, 3.9, 4, 4]], drive: (t, i) => { run(t, i); i.jump = press(t, .55); i.jumpHeld = true; }, from: .75, to: 1.9, every: .05 },
  pushwall: { setup: at(-3, BASE + .3, -13.2), drive: (t, i) => { i.mz = -1; }, from: .2, to: 1.8, every: .066 },
  stairs: { setup: flat, boxes: STAIR, drive: (t, i) => { i.mz = t < 2.2 ? -.42 : -1; }, from: 1.6, to: 3.6, every: .066 },
  slope: { setup: me => { me.teleport(-129, surface(-129, 59) + .05, 59); me.yaw = -.62; }, drive: (t, i) => { if (t > .6) { const k = t < 1.5 ? 1 : -1; i.mx = .58 * k; i.mz = -.81 * k; } }, from: .5, to: 2.5, every: .066 },
  slopeidle: { setup: me => { me.teleport(-129, surface(-129, 59) + .05, 59); me.yaw = .95; }, from: 0, to: .9, every: .3, view: 2.8 },
  dash: { setup: flat, drive: (t, i) => { if (t < .6) run(t, i); i.jump = press(t, .5); i.jumpHeld = true; i.roll = press(t, .85); }, from: .8, to: 1.7, every: .0333 },
  glide: { setup: sky, drive: (t, i) => { i.jump = press(t, .5); i.mz = t < 2 ? -1 : 0; i.mx = t < 2 ? 0 : 1; i.crouchHeld = t > 3.4 && t < 4.2; i.jumpHeld = t > 4.2; }, from: .4, to: 5.4, every: .16, dist: 6 },
  board: { setup: sea, drive: (t, i) => { i.kick = press(t, .1); i.mz = Math.cos(t * .9); i.mx = -Math.sin(t * .9); i.sprint = true; }, from: 0, to: 4, every: .13, dist: 6 },
  boardhop: { setup: sea, drive: (t, i, me) => { i.kick = press(t, .1) || press(t, 3.35); i.mz = -1; i.sprint = true; i.crouchHeld = t > 1.6 && t < 2.9; if (t > 1.6 && t < 2.3) i.mx = 1; i.jump = press(t, 2.9); i.jumpHeld = t > 2.9; }, from: 1.5, to: 4.6, every: .1, dist: 6 },
  under: { setup: sea, drive: (t, i, me) => { i.dive = press(t, .2); i.crouchHeld = t > .2 && t < 1; if (t > 1) i.mz = -1; i.sprint = t > 2.6; i.roll = press(t, 3.4); }, from: .1, to: 4.4, every: .14 },
  hurtback: { setup: flat, drive: (t, i, me) => { run(t, i); if (press(t, .7)) hit(me, 25, .3, 2); }, from: .65, to: 1.9, every: .05 },
  small: { setup: flat, drive: (t, i, me) => { for (const a of [.2, .5, .8]) if (press(t, a)) hit(me, 9, a === .5 ? 2 : -1, a === .8 ? 2 : -2); }, from: .15, to: 1.2, every: .04 },
  block: { setup: flat, drive: (t, i, me) => { i.guard = t > .1 && t < 2; if (press(t, .8)) hit(me, 9, 0, -2); if (press(t, 1.2)) hit(me, 30, .2, -2); }, from: .75, to: 1.9, every: .05 },
  parry: { setup: flat, drive: (t, i, me) => { i.guard = t > .3 && t < .8; if (press(t, .4)) hit(me, 30, 0, -2); }, from: .3, to: 1.3, every: .04 },
  broken: { setup: flat, drive: (t, i, me) => { i.guard = t > .1; if (press(t, .2)) me.shield = .1; if (press(t, .6)) hit(me, 40, 0, -2); }, from: .5, to: 1.7, every: .05 },
  respawn: { setup: flat, drive: (t, i, me) => { if (press(t, .1)) { me.dead = .1; } }, from: .1, to: 1.6, every: .066 },
  deadrun: { setup: flat, drive: (t, i, me) => { run(t, i, true); i.jump = press(t, .5); i.jumpHeld = true; if (press(t, .8)) hit(me, 999, 0, -2); }, from: .7, to: 2.6, every: .085 },
  slideout: { setup: flat, drive: (t, i) => { run(t, i, true); i.crouch = press(t, .6) || press(t, 1.3); }, from: 1.2, to: 1.9, every: .0333 },
  proneup: { setup: flat, drive: (t, i) => { i.prone = press(t, 0) || press(t, .7); if (t > 1.1) run(t, i); }, from: .65, to: 1.5, every: .0333 },
  wallslide: { setup: at(-3, BASE + .3, -13.6), drive: (t, i, me) => { i.mz = -1; i.jump = press(t, .1); i.jumpHeld = t < .3; }, from: .1, to: 1.6, every: .05 },
  tired: { setup: flat, drive: (t, i) => { if (t < 5) { const a = t * 1.2; i.mx = Math.sin(a); i.mz = -Math.cos(a); i.sprint = true; } }, from: 5, to: 9.5, every: .19 },
  life: { setup: flat, drive: t => { const k = Math.floor(t / 3.8); if (press(t, k * 3.8 + 1.5 - (k ? 1.4 : 0))) (globalThis as any).hero.body.begin(k); }, from: 1.4, to: 38, every: .45, view: .6, dist: 4 },
  /** the first scene of the game: he wakes up */ dawn: { setup: flat, suit: false, ready: me => me.stand('prone'), drive: (t, _, me) => { (globalThis as any).hero.body.dawn = t < 10 ? t : -1; if (me.stance === 'prone' && t > 5) me.stand('stand'); if (press(t, 7.5)) (globalThis as any).hero.body.gesture('scout', 3); }, from: 1.5, to: 8.5, every: .22, view: 1.2, dist: 5.4 },
  /** gestures he is asked for */ gestures: { setup: flat, drive: t => { const L = ['cheer', 'wave', 'shrug', 'facepalm', 'hero', 'flex', 'cheer2'], k = Math.floor(t / 5.4); if (k < L.length && press(t, k * 5.4 + .5)) (globalThis as any).hero.body.gesture(L[k]); }, from: .4, to: 37, every: .40, view: .5, dist: 4.4 },
  trip: { setup: flat, drive: (t, i, me) => { run(t, i); if (press(t, .8)) hit(me, 9, .2, 2); }, from: .7, to: 1.8, every: .06 },
  fprun: { setup: flat, ready: me => me.setFp(true), drive: (t, i) => { run(t, i, true); i.jump = press(t, .8); }, from: .3, to: 1.7, every: .06 },
};

