import { Builder, Key, Vec, key } from './keys';
import { Clip, rephase } from './motion';
import { Gait, gait } from './gait';
/** Everything close to the ground: waiting low, sneaking and the slide. Made for the view from behind: the back is flat, so the head stands out above it, the knees stay under the body, and a sliding body lies across the way,
 *  with one arm on the ground and the other one high. */
const S = (k: Key, b?: Vec) => key(k, b ?? null), TAU = Math.PI * 2;
/** quick and quiet, like a hunter: hips deep and level, long steps on one line, one hand reaches low ahead while the other one swings far back and out, so that both leave the outline of the hips */
export const SNEAK: Gait = { stride: 2.12, duty: .52, y: .560, bob: .010, sway: .045, lean: .50, yaw: .19, roll: .07, back: .40, turn: .45, head: .06, land: .32, swing: [[.60, -12, 84], [.69, 16, 114], [.78, 48, 120], [.87, 72, 102], [.95, 78, 80]], arm: [1.2, .27, 1.45, -.47, 1.15, .44], sh: 1.1, elbow: .45, knee: -.20 };
/** a relaxed run, for the stick that is pushed only half */
export const JOG: Gait = { stride: 2.55, duty: .36, y: .915, bob: .034, sway: .030, lean: .085, yaw: .11, roll: .085, back: .07, turn: .30, head: .04, land: .13, swing: [[.42, -20, 40], [.51, -11, 66], [.61, 9, 84], [.71, 26, 76], [.81, 35, 54], [.91, 31, 32], [.97, 25, 21]], arm: [1.0, .08, .78, -.60, .80, .09], sh: 1, elbow: .28 };

export function low(b: Builder, C: Record<string, Clip>) {
  C.sneak = rephase(b.rig, gait(b, 'sneak', SNEAK)); C.jog = rephase(b.rig, gait(b, 'jog', JOG));
  // on one knee, almost: the left foot ahead, the right one on its ball, one hand near the ground, ready to go
  { const f = (a: number) => { const s = Math.sin(a), c = Math.cos(a + .7); return S({ y: .475 + .008 * s, x: -.015 + .006 * c, z: -.05, hip: [.40 + .012 * s, -.24, .02], back: [.36 + .02 * s, .20 + .012 * c, 0], head: [.02, .02 * c, 0], sl: [.02, .16], sr: [.04, .06], al: [.30, -.76 + .01 * s, .40, .35, .3], ar: [.42, -.55 + .012 * s, .26, .55, .1], ll: [.15, 0, .25, 0, .12, .16], lr: [.14, .005, -.33, .92, .22, .30] }); };
    C.low = b.bake('low', Array.from({ length: 9 }, (_, i) => [i / 8 * 2.6, f(i / 8 * TAU)] as [number, Vec]), { loop: true, dur: 2.6, n: 32 }); }
  // the slide: the left leg shoots ahead, he falls back on the right hip across the way, the right hand catches the ground behind him, the left arm goes up
  const lie = S({ y: .300, x: .03, z: -.12, hip: [-.34, -.80, .20], back: [-.02, .34, .16], head: [.06, -.10, .05], sl: [.28, .10], sr: [-.05, -.10], al: [.66, .46, .34, .35, -.2], ar: [.62, -.72, -.28, .1, .5], ll: [.06, .035, .80, -.42, -.10, .10], lr: [.20, .075, -.02, 1.25, 1.05, 1.0] });
  C.slideIn = b.bake('slideIn', [
    [0, S({ y: .80, z: -.02, hip: [.10, -.12, 0], back: [.16, .10, 0], head: [.06, 0, 0], al: [.55, -.10, .30, .4], ar: [.55, -.20, -.10, .4], ll: [.10, .16, .34, -.10, .05, .05], lr: [.12, .05, -.24, .55, .15, .15] })],
    [.07, S({ y: .60, z: -.08, hip: [-.10, -.42, .10], back: [.06, .24, .08], head: [.04, 0, 0], sl: [.35, .1], al: [.70, .40, .30, .4], ar: [.70, -.20, -.30, .3], ll: [.08, .14, .66, -.42, 0, .08], lr: [.16, .09, -.18, .95, .55, .55] })],
    [.15, S({ y: .275, x: .02, z: -.13, hip: [-.42, -.82, .24], back: [-.10, .36, .20], head: [.10, -.08, .05], sl: [.42, .12], sr: [0, -.12], al: [.62, .68, .26, .35, -.2], ar: [.66, -.70, -.26, .1, .5], ll: [.06, .06, .82, -.50, -.10, .10], lr: [.20, .075, -.02, 1.25, 1.05, 1.0] })],
    [.24, S({ y: .325, x: .03, z: -.11, hip: [-.30, -.78, .18], back: [.02, .33, .14], head: [.05, -.10, .05], sl: [.24, .10], sr: [-.05, -.10], al: [.68, .38, .38, .35, -.2], ar: [.62, -.70, -.28, .1, .5], ll: [.06, .035, .80, -.42, -.10, .10], lr: [.20, .075, -.02, 1.25, 1.05, 1.0] })],
    [.36, lie]], { dur: .36, n: 22 });
  // and up again in one push from the bent leg, straight into the first step
  C.slideOut = b.bake('slideOut', [[0, lie],
    [.08, S({ y: .47, z: .02, hip: [.10, -.62, .10], back: [.22, .36, .06], head: [.08, 0, 0], sl: [.12, .2], sr: [0, -.1], al: [.52, -.10, .52, .4], ar: [.62, -.62, -.36, .1, .4], ll: [.09, .01, .52, -.10, .02, .12], lr: [.16, .03, -.10, .95, .45, .55] })],
    [.17, S({ y: .70, z: .08, hip: [.34, -.30, .02], back: [.26, .22, 0], head: [.10, 0, 0], sl: [.05, .25], sr: [.05, -.1], al: [.30, -.52, .60, .4], ar: [.50, -.52, -.46, .3], ll: [.10, 0, .20, .02, .06, .10], lr: [.13, .16, -.20, .85, .15, .20] })],
    [.28, S({ y: .86, z: .05, hip: [.26, .05, 0], back: [.18, -.12, 0], head: [.09, 0, 0], al: [.26, -.60, -.30, .4], ar: [.28, -.45, .55, .4], ll: [.10, .02, -.14, .30, .08, .06], lr: [.11, .34, .26, .30, .08, .08] })]], { dur: .28, n: 18 });
}
