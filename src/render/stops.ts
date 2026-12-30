import { Builder, Key, Vec, key } from './keys';
import { Clip } from './motion';
/** How he gets rid of his speed. The feet stand where they stand when he waits, only the hips hang back behind them, so nothing has to slide or step when the speed is gone: the body swings forward over the feet and he is there.
 *  Made for the view from behind: across the way like on a board, one arm to each side. The left foot is ahead; when the right one comes down next, the picture is mirrored and he also waits the other way round. */
const S = (k: Key, b?: Vec) => key(k, b ?? null);
export function stops(b: Builder, C: Record<string, Clip>) {
  /** the end of both is the way he waits */ const wait = b.read(C.idle.data.slice(0, C.idle.data.length / C.idle.n)); wait[1] -= .036; for (const i of [29, 35]) wait[i] = 0; for (const i of [31, 37]) wait[i] = 0;
  const from = S({ y: .86, z: -.08, hip: [.0, -.10, 0], back: [.18, .05, 0], head: [.05, 0, 0], al: [.42, -.40, -.34, .3], ar: [.36, -.24, .58, .3], ll: [.14, .03, .42, -.30, .05, .05], lr: [.13, .13, -.24, .5, .1, .05] });
  // out of a sprint: low and wide, he leans away from where he is going and both arms fly up
  C.skid = b.bake('skid', [[0, from],
    [.07, S({ y: .71, z: -.24, hip: [-.24, -.40, .04], back: [.30, .10, .02], head: [.06, 0, 0], sl: [.2, .05], sr: [.2, -.05], al: [.72, .16, .40, .4], ar: [.80, .04, -.28, .4], ll: [.21, .01, .34, -.16, 0, .12], lr: [.22, .03, -.18, .25, .65, .3] })],
    [.15, S({ y: .585, z: -.31, hip: [-.34, -.62, .08], back: [.36, .24, .06], head: [.10, .05, 0], sl: [.30, .08], sr: [.34, -.10], al: [.74, .46, .36, .4, -.2], ar: [.82, .30, -.26, .4, .2], ll: [.24, 0, .23, -.05, -.05, .18], lr: [.25, 0, -.22, .05, .85, .5] })],
    [.33, S({ y: .62, z: -.29, hip: [-.28, -.58, .06], back: [.38, .22, .04], head: [.12, .05, 0], sl: [.26, .08], sr: [.28, -.10], al: [.78, .30, .38, .4, -.2], ar: [.84, .14, -.22, .4, .2], ll: [.24, 0, .22, 0, -.05, .18], lr: [.24, 0, -.21, .05, .85, .45] })],
    [.46, S({ y: .74, z: -.10, hip: [.12, -.42, .02], back: [.44, .12, 0], head: [.20, 0, 0], sl: [.06, .1], sr: [.06, 0], al: [.60, -.48, .42, .35], ar: [.64, -.50, .14, .35], ll: [.24, 0, .22, 0, -.06, .18], lr: [.21, 0, -.21, .06, .80, .3] })],
    [.62, (() => { const k = Float64Array.from(wait); k[1] = .945; k[2] = .01; k[3] = .0; k[6] = .42; k[17] = -.86; k[23] = -.86; k[30] += .11; k[36] += .11; return k; })()],
    [.84, (() => { const k = Float64Array.from(wait); k[30] += .10; k[36] += .10; k[2] += .05; return k; })()]], { dur: .84, n: 40 });
  // out of a run: the same in one short step
  C.brake = b.bake('brake', [[0, from],
    [.08, S({ y: .78, z: -.21, hip: [-.17, -.28, .02], back: [.28, .08, 0], head: [.05, 0, 0], sl: [.1, .05], sr: [.1, 0], al: [.60, -.20, .42, .4], ar: [.66, -.30, -.18, .4], ll: [.19, .01, .29, -.12, 0, .1], lr: [.18, .02, -.20, .30, .5, .2] })],
    [.19, S({ y: .755, z: -.19, hip: [-.10, -.36, .02], back: [.34, .08, 0], head: [.10, 0, 0], sl: [.08, .05], sr: [.08, 0], al: [.62, -.34, .42, .35], ar: [.66, -.44, .0, .35], ll: [.23, 0, .20, 0, -.05, .14], lr: [.20, 0, -.22, .05, .75, .3] })],
    [.32, S({ y: .87, z: -.02, hip: [.08, -.28, 0], back: [.40, .04, 0], head: [.18, 0, 0], al: [.40, -.74, .30, .2], ar: [.38, -.76, .20, .2], ll: [.24, 0, .20, 0, -.08, .12], lr: [.19, 0, -.23, 0, .76, .15] })],
    [.54, (() => { const k = Float64Array.from(wait); k[30] += .09; k[36] += .09; k[2] += .05; return k; })()]], { dur: .54, n: 28 });
}
