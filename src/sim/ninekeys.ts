/** Every move of Colossus Nine as key poses: a wind-up against the blow, a short stop at the top, the blow, what the weight does afterwards.
 *  Times are the times of the attacks in boss.ts; tables for one leg or arm are written for the right side and mirrored for the left. */
import { move, Key, Row } from './heavy';

/** both arms the same way */ const both = (x: number, y: number, z: number): Key => ({ R: [x, y, z], L: [-x, y, z] });
/** he sleeps the way his brothers died: on one knee, one fist on the ground, his head down */
export const SLEEP: Key = { h: 3.55, lean: -.74, roll: -.05, hx: -.62, hy: .1, R: [3.6, 5, -2.6], L: [-3.2, 5.5, -2.9], twist: -.06 };
/** forearms crossed before the chest, everything pulled in */ const CURL: Key = { h: 5.2, lean: -.8, hx: -.35, z: .35, R: [1.2, 7.8, -4.1], L: [-1.0, 7.1, -4.4] };
/** the burst after it: the arms fly up and out ... */ const BURST: Key = { h: 6.95, lean: .36, hx: .72, z: -.2, R: [5.8, 13.8, -.8], L: [-6.4, 12.9, 0] };
/** ... and stay down and back, the open chest in front */ const OPEN: Key = { h: 6.55, lean: .32, R: [6.6, 7.1, 2.0], L: [-7.0, 8.0, 1.3] };

export const WAKE = move([
  [0, {}], [.42, {}], [.60, { h: 3.8, lean: -.6, hx: .38, hy: .0 }, 'in'], [.95, { hx: .42 }], [1.12, { hy: .62, hz: .1 }, 'out'], [1.38, { hy: .6 }], [1.56, { hy: -.55, hz: -.12 }, 'out'], [1.72, { h: 3.7, lean: -.72, hy: 0, hz: 0, hx: .1 }],
  [2.28, { h: 6.5, lean: -.42, roll: 0, twist: 0, hx: .1, ...both(4.3, 5.1, -1.6) }, 'io'], [2.52, CURL, 'out'], [2.76, BURST, 'in'], [3.15, OPEN], [3.75, { h: 6.75, lean: .4, R: [7.0, 8.2, 2.2], L: [-7.2, 7.4, 1.8] }], [4.1, { h: 5.4, lean: -.5, hx: .1, z: 0, ...both(4.7, 5.4, -2.4) }, 'in'], [4.6, { h: 6.3, lean: -.22, hx: 0, ...both(4, 5.2, -1.1) }],
], SLEEP);
export const ROAR_K = move([
  [0, {}], [.40, CURL, 'out'], [.71, BURST, 'in'], [1.12, OPEN], [2.2, { h: 6.75, lean: .4, hx: .66, R: [7.1, 8.4, 2.2], L: [-7.2, 7.3, 1.9] }], [2.6, { h: 5.4, lean: -.52, hx: .1, z: .1, ...both(4.7, 5.3, -2.5) }, 'in'], [3.1, { h: 6.2, lean: -.25, hx: 0, z: 0, ...both(4, 5.2, -1.1) }],
]);
/** both fists come down and stay in the ground; he pulls twice before they are free */
export const SLAM = move([
  [0, {}], [.34, { h: 5.4, lean: -.55, hx: .4, z: .4, ...both(4.9, 5.7, 2.4) }, 'out'], [.84, { h: 6.95, lean: .42, hx: .1, z: .1, ...both(1.35, 15.3, .4) }], [1.10, { h: 7.05, lean: .54, z: .3, ...both(1.35, 14.9, 1.9) }, 'out'],
  [1.30, { h: 4.0, lean: -1.06, z: -1.3, hx: .25, fR: 1, fL: 1, ...both(1.0, 5, -5) }, 'in'], [1.40, { h: 3.55, lean: -1.16, z: -1.5 }, 'out'], [1.75, { h: 4.05, lean: -1.02, z: -1.2 }], [2.15, { h: 3.95, lean: -1.05 }], [2.42, { h: 5.0, lean: -.80, z: -.5, hx: -.2 }, 'out'], [2.66, { h: 3.9, lean: -1.04, z: -1.2, hx: .1 }, 'in'],
  [3.15, { h: 4.1, lean: -1.0 }], [3.48, { h: 5.5, lean: -.68, z: -.2, hx: -.3 }], [3.76, { h: 6.8, lean: .2, z: .7, hx: .3, fR: 0, fL: 0, ...both(5.8, 8.2, 1.4) }, 'out'], [4.4, { h: 6.2, lean: -.24, z: 0, hx: 0, ...both(4, 5.2, -1.1) }],
]);
/** right foot: the weight goes to the left leg, the knee comes up, a moment of balance, then everything into the ground */
const RAISE: Row[] = [[.30, { x: -1.15, h: 5.9, lean: -.36, roll: .05, hip: .05, R: [4.6, 5.3, .8], L: [-4.4, 5.2, -2.4] }, 'out'], [.80, { x: -1.4, h: 6.95, lean: .2, roll: .17, hip: .22, hx: -.35, twist: -.18, R: [6.2, 7.4, .9], L: [-6.6, 11.6, -1.6] }, 'out'], [.95, { h: 7.0, lean: .25, roll: .2, R: [6.4, 7.7, 1.2], L: [-6.6, 12.2, -1.3] }]];
const DROP: Row[] = [[1.07, { x: .9, h: 4.7, lean: -.66, roll: -.10, hip: -.05, hx: .2, twist: .12, R: [5.4, 5.2, -2.9], L: [-5.2, 5.2, -2.6] }, 'in'], [1.24, { h: 4.45, lean: -.7 }, 'out']];
export const STOMP = move([[0, {}], ...RAISE, ...DROP, [1.9, { h: 5.5, lean: -.42, x: .3, roll: 0, twist: 0 }], [2.7, { h: 6.2, x: 0, lean: -.24, hip: 0, hx: 0, R: [4, 5.2, -1.1], L: [-4, 5.2, -1.1] }]]);
/** twice in a row */
export const STOMP2 = move([[0, {}], ...RAISE, ...DROP, [1.40, { x: -1.0, h: 5.9, lean: -.3, roll: .04 }], [1.80, RAISE[1][1], 'out'], [1.90, RAISE[2][1]], ...DROP.map(([t, k, w]): Row => [t + .95, k, w]), [2.75, { h: 5.6, lean: -.42, x: .3, roll: 0, twist: 0 }], [3.3, { h: 6.2, x: 0, lean: -.24, hip: 0, hx: 0, R: [4, 5.2, -1.1], L: [-4, 5.2, -1.1] }]]);
/** scrapes like a bull, runs shoulder first, brakes on both heels */
export const RUSH = move([
  [0, {}], [.36, { h: 5.4, lean: -.58, z: .7, twist: .16, hx: .3, R: [4.8, 5.6, 1.4], L: [-4.4, 5.3, -2.6] }, 'out'], [.85, { h: 5.1, lean: -.7, z: 1.0 }], [1.24, { h: 4.5, lean: -.86, z: 1.6, twist: .34, hx: .5, R: [4.8, 6.4, 2.6], L: [-4.0, 6, -3.6] }, 'out'], [1.46, { h: 5.3, lean: -.9, z: -.7, twist: .2 }, 'in'], [2.8, { h: 5.2, lean: -.86, z: -.5 }],
  [3.05, { h: 4.5, lean: .36, z: 1.0, twist: 0, hx: -.3, ...both(7.4, 9.0, -1.8) }], [3.35, { h: 4.7, lean: .22, z: .8, ...both(7.2, 8.4, -1.4) }], [3.66, { h: 4.9, lean: -.66, z: -.3, hx: -.3, ...both(4.7, 5.2, -2.8) }, 'in'], [4.2, { h: 6.0, lean: -.3, z: 0, hx: 0, ...both(4, 5.2, -1.1) }],
]);
/** rears up, drops on both fists and takes the kick of every wave with his whole back */
export const STORM = move([
  [0, {}], [.42, { h: 6.9, lean: .24, hx: .3, ...both(6.6, 9.8, .6) }, 'out'], [.86, { h: 4.2, lean: -.76, hx: .3, z: .1, fR: 1, fL: 1, ...both(3.4, 5, -2.6) }, 'in'], [1.0, { h: 3.9, lean: -.82 }, 'out'], [1.15, { h: 4.3, lean: -.72 }], [6.9, { h: 4.2, lean: -.74 }], [7.5, { h: 5.4, lean: -.6, hx: 0, fR: 0, fL: 0, ...both(4.0, 5.1, -2.2) }], [7.95, { h: 6.7, lean: .04, hx: .15, ...both(4.9, 5.9, -.1) }, 'out'], [8.9, { h: 6.3, lean: -.12, ...both(4.7, 5.6, -.4) }], [9.8, { h: 6.2, lean: -.24, hx: 0, ...both(4, 5.2, -1.1) }],
]);
/** lifts a whole scrapyard as if it hung on ropes */
export const SCRAP = move([
  [0, {}], [.5, { h: 4.7, lean: -.66, hx: .3, ...both(6.0, 6.2, -2.8) }, 'out'], [1.1, { h: 5.0, lean: -.5, ...both(6.6, 7.4, -2.6) }], [2.35, { h: 6.95, lean: .28, hx: .4, ...both(5.2, 14.4, -.8) }], [7.0, { h: 6.6, lean: .16, hx: .3, ...both(5.0, 13.8, -.8) }], [7.5, { h: 4.9, lean: -.66, hx: -.2, ...both(4.5, 5.1, -2.9) }, 'in'], [7.9, { h: 5.2, lean: -.58 }], [8.6, { h: 6.2, lean: -.24, hx: 0, ...both(4, 5.2, -1.1) }],
]);
export const SAWS = move([[0, {}], [.4, { h: 5.6, lean: -.34, hx: .1, ...both(5, 6, -1.4) }, 'out'], [3.9, { h: 5.7, lean: -.34 }], [4.6, { h: 6.2, lean: -.24, hx: 0, ...both(4, 5.2, -1.1) }]]);
export const BLOOM = move([
  [0, {}], [.55, { ...CURL, h: 4.9 }, 'out'], [1.0, { h: 4.7, lean: -.86 }], [1.2, BURST, 'in'], [1.7, { ...OPEN, ...both(7.1, 7.6, 2.2) }], [6.3, { h: 6.75, lean: .38, ...both(7.3, 8.2, 2.4) }], [6.72, { h: 5.0, lean: -.62, hx: -.35, z: .1, ...both(4.5, 5.1, -2.8) }, 'in'], [7.4, { h: 6.1, lean: -.28, hx: 0, z: 0, ...both(4, 5.2, -1.1) }],
]);
export const LOOM = move([
  [0, {}], [.85, { h: 6.7, lean: .16, hx: .2, ...both(6.6, 13.2, -1.6) }], [1.28, { h: 5.0, lean: -.46, hx: .2, ...both(4.4, 10.2, -5.0) }, 'in'], [7.9, { h: 5.2, lean: -.4 }], [8.25, { h: 6.5, lean: .1, hx: .2, ...both(5.6, 7.6, .2) }, 'out'], [8.8, { h: 5.8, lean: -.3 }], [9.6, { h: 6.2, lean: -.24, hx: 0, ...both(4, 5.2, -1.1) }],
]);
export const NOVA = move([
  [0, {}], [.7, { h: 6.8, lean: .2, hx: .3, ...both(8.2, 11, .4) }, 'out'], [2.7, { ...CURL, h: 4.2, lean: -.92, hx: -.55 }], [3.14, { h: 3.9, lean: -.98 }], [3.38, { ...BURST, h: 7.0, lean: .5, R: [6.6, 13.4, 1.6], L: [-7.2, 12.4, 2.2] }, 'in'], [3.8, { ...OPEN, lean: .46 }], [4.3, { h: 6.7, lean: .4, R: [7.0, 7.8, 2.4], L: [-7.2, 7.2, 1.8] }], [4.75, { h: 4.8, lean: -.72, hx: -.5, z: .1, ...both(4.3, 5.1, -2.9) }, 'in'], [5.8, { h: 5.0, lean: -.64 }], [6.4, { h: 6.1, lean: -.26, hx: 0, z: 0, ...both(4, 5.2, -1.1) }],
]);
/** the sun of all nine shots grows on his hands and presses him down; then he throws it */
export const DOOM_K = (T1: number) => move([
  [0, {}], [1.7, { h: 6.0, lean: -.3 }], [2.35, { h: 4.9, lean: -.66, hx: .3, ...both(5.6, 5.8, 1.2) }, 'out'], [3.1, { h: 7.05, lean: .2, hx: .6, ...both(2.6, 15.4, -.4) }], [T1 - 1.4, { h: 5.3, lean: .26, hx: .55, ...both(2.6, 14.9, 0) }, 'lin'], [T1 - .28, { h: 4.7, lean: .5, z: .5, ...both(2.2, 14.6, 2.4) }, 'out'], [T1 + .06, { h: 4.3, lean: -.98, z: -.7, hx: .35, ...both(2.4, 7, -5.8) }, 'in'], [T1 + .3, { h: 4.0, lean: -1.06 }, 'out'], [T1 + 1.0, { h: 4.6, lean: -.8 }], [T1 + 1.8, { h: 6.1, lean: -.28, z: 0, hx: 0, ...both(4, 5.2, -1.1) }],
]);
/** the right leg gives way: he catches himself on his fist, tries to get up, slips, and only then makes it */
export const FALL = move([
  [0, {}], [.15, { h: 6.0, lean: .16, roll: -.08, hx: .35, R: [6.6, 8.0, .9], L: [-6.8, 12.0, -.8] }, 'out'], [.56, { h: 3.75, x: .5, lean: -.6, roll: -.17, twist: -.12, hx: -.3, fR: 1, R: [3.4, 5, -2.8], L: [-7.0, 8.6, -.6] }, 'in'], [.70, { h: 3.35, lean: -.76, roll: -.2 }, 'out'], [1.1, { h: 3.75, lean: -.62, roll: -.14, hx: -.4, L: [-3.4, 5.9, -3.0] }], [2.5, { h: 3.6, lean: -.7, hx: -.55 }],
  [3.05, { h: 4.9, lean: -.5, hx: .15, roll: -.06, L: [-4.2, 5.4, -2.6] }, 'out'], [3.34, { h: 3.4, lean: -.78, hx: -.6, roll: -.18 }, 'in'], [3.8, { h: 3.7, lean: -.66, hx: -.5, roll: -.14 }], [5.1, { h: 3.65, lean: -.68, hx: -.4 }], [5.55, { h: 4.4, lean: -.8, hx: .2, roll: -.05, x: .2 }], [6.0, { h: 6.7, x: 0, lean: .1, hx: .3, roll: 0, twist: 0, fR: 0, ...both(5.6, 7.2, .4) }, 'out'], [6.4, { h: 6.2, lean: -.24, hx: 0, ...both(4, 5.2, -1.1) }],
]);
/** torn by explosions, down on one knee, the fist raised once more against you; then he lays it on the ground and bows. Last the light goes out and the joints let go. */
export const DEATH = move([
  [0, {}], [.22, { h: 6.1, lean: .32, roll: .13, hx: .5, R: [7.0, 10.8, .8], L: [-5.6, 6.6, -2] }, 'out'], [.55, { h: 5.6, lean: -.3, roll: -.12, twist: .28, hx: -.1, R: [5.0, 5.6, -2.6], L: [-7.2, 9.6, .6] }], [.98, { h: 3.7, lean: -.52, roll: -.1, twist: 0, hx: -.3, ...both(4.7, 5.4, -2.2) }, 'in'], [1.12, { h: 3.35, lean: -.66 }, 'out'], [1.6, { h: 3.75, lean: -.45, hx: -.1 }],
  [2.5, { h: 4.15, lean: -.08, hx: .4, twist: -.22, roll: 0, R: [4.6, 14.6, .6], L: [-3.6, 5.8, -2.6] }], [3.1, { h: 4.1, lean: -.02, R: [4.6, 14.4, 1.0] }], [3.9, { h: 3.5, lean: -.86, hx: -.35, twist: .1, fR: 1, R: [1.4, 5, -4], L: [-3.0, 5.6, -3.0] }], [4.7, { lean: -.92, hx: -.62 }], [9.35, { h: 3.45, lean: -.94 }],
  [10.35, { h: 2.55, lean: -1.22, roll: .2, twist: .22, x: -.5, hx: -.9, hz: .2, fR: .5, L: [-4.2, 5, -2.4] }, 'in'], [10.52, { h: 2.3, lean: -1.3 }, 'out'], [10.85, { h: 2.45, lean: -1.25 }], [11.6, { h: 2.4, hx: -1.0, hz: .28 }],
]);

/** run hot: he sinks on one fist and pants, and a second before it is over he stands up again */
export const HOT = (T: number) => HOTS[T] ??= move([
  [0, {}], [.24, { h: 6.7, lean: .12, hx: .45, ...both(5.6, 6.8, .6) }, 'out'], [.62, { h: 4.9, lean: -.5, roll: -.07, twist: -.08, hx: -.35, fR: 1, R: [3.0, 5, -3.2], L: [-5.0, 4.4, -.6] }, 'in'], [.8, { h: 4.7, lean: -.54 }, 'out'], [T - 1.15, { h: 4.95, lean: -.46, hx: -.3 }],
  [T - .85, { h: 4.6, lean: -.56, hx: -.1 }, 'out'], [T - .45, { h: 6.7, lean: .1, roll: 0, twist: 0, hx: .25, fR: 0, ...both(5.4, 6.6, .4) }, 'io'], [T, { h: 6.2, lean: -.24, hx: 0, ...both(4, 5.2, -1.1) }],
]); const HOTS: Record<number, ReturnType<typeof move>> = {};
