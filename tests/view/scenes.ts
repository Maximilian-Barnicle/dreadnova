import type { Player, Intent } from '../../src/sim/player';
import type { World } from '../../src/sim/world';
import type { Guns, Trigger } from '../../src/sim/guns';
import { surface, MIRROR } from '../../src/sim/terrain';
import { BASE } from '../../src/sim/level';
/** what happens in a scene: where he stands, what the player presses, from where we look (view: angle around him, 90 degrees = his right side) */
export interface Scene { setup: (me: Player, w: World) => void; ready?: (me: Player, w: World) => void; drive?: (t: number, i: Intent, me: Player, tr: Trigger, g: Guns) => void; aim?: (t: number, me: Player) => [number, number]; from?: number; to?: number; every?: number; view?: number; dist?: number; up?: number; fixed?: boolean; heading?: number; suit?: boolean }
const at = (x: number, y: number, z: number, yaw = 0) => (me: Player) => { me.teleport(x, y, z); me.yaw = yaw; };
/** open flat ground in the ruins, facing north (minus z) */ const flat = (me: Player) => { me.teleport(-14, surface(-14, 14) + .05, 14); me.yaw = 0; };
const press = (t: number, a: number) => t >= a && t < a + .0166;
const run = (t: number, i: Intent, s = false) => { i.mz = -1; i.sprint = s; };
export const scenes: Record<string, Scene> = {
  idle: { setup: flat, to: 12, every: .5, view: Math.PI * .8 },
  walk: { setup: flat, drive: (t, i) => { i.mz = -.42; }, from: .8, to: 2.0, every: .05 },
  run: { setup: flat, drive: (t, i) => run(t, i), from: .8, to: 1.55, every: .0333 },
  sprint: { setup: flat, drive: (t, i) => run(t, i, true), from: .8, to: 1.4, every: .0333 },
  start: { setup: flat, drive: (t, i) => { if (t > .1) run(t, i); }, from: .05, to: .85, every: .0333 },
  stop: { setup: flat, drive: (t, i) => { if (t < .9) run(t, i, true); }, from: .8, to: 1.6, every: .0333 },
  pivot: { setup: flat, drive: (t, i) => { i.sprint = true; i.mz = t < .9 ? -1 : 1; }, from: .8, to: 1.6, every: .0333, fixed: true, heading: 0 },
  curve: { setup: flat, drive: (t, i) => { const a = t * 2.4; i.mx = Math.sin(a); i.mz = -Math.cos(a); i.sprint = true; }, from: .8, to: 1.9, every: .05, view: Math.PI },
  jump: { setup: flat, drive: (t, i) => { i.jump = press(t, .1); i.jumpHeld = true; }, from: .05, to: 1.45, every: .05 },
  runjump: { setup: flat, drive: (t, i) => { run(t, i); i.jump = press(t, .7); i.jumpHeld = true; }, from: .65, to: 2.05, every: .05 },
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
  vault: { setup: at(6, BASE + .3, 31), drive: (t, i) => { run(t, i); i.jump = press(t, .25); i.jumpHeld = t < .3; }, from: .2, to: 1.3, every: .05 },
  wall: { setup: at(9.35, BASE + .3, -21, Math.PI / 2), drive: (t, i, me) => { const s = (globalThis as any).SIDE ??= { v: -1, l: 0 }; if (t < .02) { s.v = -1; s.l = 0; } i.mx = s.v; i.jumpHeld = true; if (me.state === 'ground' && t > .4 && me.p.y < BASE + 2) i.jump = true; if (me.state === 'wall' && t - s.l > .5 && me.t > .3) { i.jump = true; s.l = t; s.v = -s.v; } }, from: .4, to: 3, every: .1 },
  shoot: { setup: flat, drive: (t, i, me, tr) => { tr.fire = t > .2; }, aim: t => [t * .9, .1], from: .1, to: 3, every: .125, fixed: true, view: 2.4 },
  runshoot: { setup: flat, drive: (t, i, me, tr) => { run(t, i); tr.fire = t > .3; }, aim: () => [.9, 0], from: .5, to: 1.5, every: .05 },
  swim: { setup: at(-20, MIRROR - 1.3, -420), drive: (t, i) => { if (t > 1.5) i.mz = -1; }, from: 0, to: 4, every: .18 },
  dead: { setup: flat, drive: (t, i, me) => { if (press(t, .2)) me.hurt(999, { x: me.p.x, y: me.p.y, z: me.p.z - 2 }); }, from: .15, to: 2.1, every: .085 },
  hurt: { setup: flat, drive: (t, i, me) => { if (press(t, .2)) me.hurt(25, { x: me.p.x, y: me.p.y, z: me.p.z - 2 }); }, from: .15, to: 1.4, every: .055 },
  guard: { setup: flat, drive: (t, i) => { i.guard = t > .2 && t < 1.4; }, from: .1, to: 1.9, every: .08 },
  kick: { setup: flat, drive: (t, i) => { i.kick = press(t, .1); }, from: .05, to: .75, every: .0333 },
  human: { setup: flat, suit: false, drive: (t, i) => { if (t > .3 && t < 2) i.mz = -1; i.jump = press(t, 1.3); i.jumpHeld = true; }, from: .1, to: 2.8, every: .12 },
};
