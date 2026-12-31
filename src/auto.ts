import type * as THREE from 'three/webgpu';
import { LEVELS, graphics, phone, sharp, std, type Id, type QualityName } from './options';
/** The level "Automatic": draws the place where he stands as fast as it can, in two sizes, and works out how long one picture would take on every other level.
 *  Two sizes tell apart what depends on the number of pixels and what depends on the number of things. */

/** triangles and shadow pictures of a level: how much work the things are */ const things = (l: QualityName) => { const g = graphics(l, true); return .35 + g.grass / 42000 * .28 + g.most / 12000 * (g.reach / 850) * .22 + g.cascades * (g.cells / 48) * .1 + (g.detail ? .12 : 0); };
/** what one pixel has to do: finer surfaces, glow, soft shade */ const paint = (l: QualityName) => { const g = graphics(l, true), on = (id: Id, k: number) => std(id, l) ? k : 0; return 1 + (g.detail ? .45 : 0) + (g.bloom ? .4 : 0) + (g.ao ? [.3, .4, .8, 1.8][+std('aoK', l) - 1] : 0) + g.cascades * .06 + on('contact', .35) + on('rays', .2) + on('flare', .1) + on('clouds', .05) + on('blur', .1) + on('dof', .4) + (g.relief ? .25 : 0) + (g.reflect ? .15 : 0) + (g.refract ? .05 : 0); };
/** waits until the graphics chip is really done with everything it was told */
async function done(r: THREE.WebGPURenderer) { const b = r.backend as any; if (b.isWebGPUBackend) await b.device.queue.onSubmittedWorkDone(); else { const g = b.gl as WebGL2RenderingContext, f = g.getParameter(g.READ_FRAMEBUFFER_BINDING); g.bindFramebuffer(g.READ_FRAMEBUFFER, null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); g.bindFramebuffer(g.READ_FRAMEBUFFER, f); } }
/** milliseconds for one picture of every level, from two measurements: `full` with all pixels, `half` with half the width and height */
export function guess(now: QualityName, full: number, half: number) {
  const px = Math.max(0, Math.min(full, (full - half) * 4 / 3)), rest = full - px, size = (l: QualityName) => (sharp(l, true) * std('res', l)) ** 2;
  return Object.fromEntries(LEVELS.map(l => [l, rest * things(l) / things(now) + px * paint(l) * size(l) / (paint(now) * sharp(now) ** 2)])) as Record<QualityName, number>;
}
/** the finest level that leaves some air for the fights; phones never get more than their own level by themselves, because there the memory runs out first */
export const fits = (ms: Record<QualityName, number>, hz = 60): QualityName => { const room = 1000 / Math.min(60, hz) * .62, l: QualityName[] = phone ? ['lite', 'phone'] : ['low', 'medium', 'high', 'ultra']; return l.filter((x, i) => !i || ms[x] < room).pop()!; };
export async function gauge(r: THREE.WebGPURenderer, now: QualityName, draw: () => void, /** 1 = as many pixels as the level wants */ size: (share: number) => void) {
  const time = async (share: number) => { /* the first pictures after a change take longer; a very slow device is not made to wait for more of them than needed */ size(share); const t0 = performance.now(); for (let k = 0; k < 3 && (!k || performance.now() - t0 < 700); k++) { draw(); await done(r); } const t = performance.now(); let n = 0, s = 0; do { draw(); await done(r); n++; s = performance.now() - t; } while (s < 450 && n < 90 || n < 3 && s < 900); return s / n; };
  const full = await time(1), half = await time(.5); return { ms: full, all: guess(now, full, Math.min(full, half)) };
}
