import { surface, trodden, X0, Z0 } from './terrain';
import { blocks, patch, PATCH, type Block } from './level';

/** Three camps out of one kit (tools/blender/build_camp.py): where every part stands, and the boxes that somebody can bump into, stand on and climb. The looks are in src/render/camp.ts.
 *  To put a camp into the world: push campBlocks(kind, x, z, turn) into the blocks of level.ts before the world is made, and call buildCamp with the same numbers. */
export type CampKind = 1 | 2 | 3;
const SHOW = { x: -254, z: -125, turn: 2.9 };
/** a part, its place in the camp (x to the right, z to the back, metres), how it is turned, how high it stands over the ground there, its size [across, up] */ export type Spot = [name: string, x: number, z: number, turn?: number, up?: number, size?: number | [number, number]];
const sail = (x: number, z: number, a: number, up = 0): Spot[] => { const c = Math.cos(a), s = Math.sin(a), p = (u: number, v: number): [number, number] => [x + u * c + v * s, z - u * s + v * c]; return [['sail', x, z, a, up], ...([[2.45, -1.86, 1], [-2.45, -1.86, 1], [2.45, 1.86, .77], [-2.45, 1.86, .78]] as const).map(([u, v, h]): Spot => ['mast', ...p(u, v), u * 2 + v, 0, [1, h + up / 2.8]])]; };
const LAYOUT: Record<CampKind, Spot[]> = {
  /* 1: one person, one night, and then a few more */ 1: [...sail(0, 1.2, 0), ['bed', -.75, 1.35, .06], ['strongbox', 1.25, 2.2, .12], ['lantern', 1.05, 2.15, .4, .465], ['crate', 1.85, .75, -.2], ['jugs', 1.75, .72, .5, .61], ['hearth', .1, -2.9], ['seat', -1.55, -2.55, 1.35], ['lantern', -.05, -1.05, 1, 0]],
  /* 2: people who stayed: walls against the wind, a place to repair things */ 2: [...sail(-3.1, 2.4, .10), ['wreck', -3.3, 4.62, .10 + Math.PI], ['wreck', -6.05, 2.35, .10 + Math.PI / 2], ['bed', -4.4, 2.3, .16], ['bed', -2.6, 2.75, .02], ['lantern', -3.5, 3.6, 0], ['strongbox', -1.35, 3.6, -.25], ...sail(4.0, 2.7, -.22), ['bench', 4.2, 3.6, -.22 + Math.PI], ['crate', 6.2, 2.7, .3], ['crate', 6.15, 1.75, -.12], ['crate', 6.25, 2.2, .7, .60], ['barrel', 2.1, 4.35, 1], ['lantern', 3.45, 3.62, .5, .86], ['jugs', 1.3, 4.1, -.6], ['hearth', .2, -2.6, .4], ['seat', -1.75, -3.0, 1.3], ['seat', .55, -4.45, -.08], ['seat', 2.1, -2.2, 1.75], ['flag', -.55, 5.0, -.5], ['board', -6.4, -.9, 1.05], ['line', .45, .45, -.05, .25]],
  /* 3: a small village around one fire */ 3: [['hearth', 0, 0, .2, 0, 1.35], ['seat', -2.5, .3, 1.45], ['seat', 2.45, -.5, 1.7], ['seat', .5, -2.6, .1], ['seat', -.9, 2.5, -.12], ...sail(-7.4, 1.0, 1.35), ['wreck', -9.5, .9, 1.35 + Math.PI], ['wreck', -7.0, 4.0, 2.92], ['bed', -7.9, .1, 1.45], ['bed', -7.6, 1.9, 1.32], ['strongbox', -8.6, 3.0, 1.1], ['lantern', -6.7, 1.0, 0], ...sail(-.4, 8.0, .05), ['wreck', -1.9, 10.2, .05 + Math.PI], ['wreck', 1.1, 10.25, -.03 + Math.PI], ['bed', -1.9, 8.4, .1], ['bed', -.2, 8.5, -.05], ['bed', 1.4, 8.35, .08], ['lantern', -1.05, 9.3, 1], ...sail(7.8, 2.2, -1.25), ['bench', 9.1, 1.5, -1.25 + Math.PI], ['bench', 8.6, 3.55, -1.25 + Math.PI], ['lantern', 9.0, 2.0, .3, .86], ['crate', 6.9, 5.0, .2], ['crate', 7.85, 5.25, -.3], ['crate', 7.3, 5.1, .9, .60], ['crate', 6.6, 6.05, .5], ['strongbox', 8.9, 5.6, -.5], ['barrel', 5.4, 5.9, 0], ['barrel', 4.7, 6.35, 2], ['jugs', 5.2, 4.9, .8], ['wreck', 5.0, -5.6, .55], ['wreck', 2.2, -7.1, .30], ['crate', 3.6, -6.0, .4], ['crate', 4.45, -5.0, -.3, 0], ['crate', 3.7, -5.75, 1.2, .60], ['dish', 1.0, -6.2, 2.6], ['strongbox', -.2, -6.3, .3], ['lantern', .05, -6.25, .2, .465], ['board', -5.2, -3.6, .75], ['flag', -4.3, 6.2, -.4], ['flag', 6.6, -4.6, -.7], ['line', -3.9, 4.6, -.75, .35], ['line', 4.1, 4.5, .62, .35], ['lantern', -3.3, -3.0, 0, .0], ['lantern', 3.2, 3.0, 0, .0]],
};
export const campSpots = (k: CampKind) => LAYOUT[k];
/** what is solid: middle (x, z), foot, width, height, depth; made for the whole hero, so a little simpler than what one sees */
const SOLID: Record<string, number[][]> = { mast: [[0, 0, 0, .13, 2.8, .13]], wreck: [[0, .10, 0, 2.9, 2.0, .16]], crate: [[0, 0, 0, .80, .59, .62]], strongbox: [[0, 0, 0, .95, .465, .59]], barrel: [[0, 0, 0, .58, .91, .58]], bench: [[0, 0, .78, 1.82, .09, .78], [0, .40, .86, 1.76, .52, .05], [-.78, 0, 0, .1, .78, .6], [.78, 0, 0, .1, .78, .6]], hearth: [[0, 0, 0, 1.0, .19, 1.0]], seat: [[0, 0, 0, 1.70, .385, .40]], flag: [[0, 0, 0, .09, 4.2, .09]], board: [[0, 0, 0, 1.06, 1.55, .08]], dish: [[0, 0, 0, .34, 1.9, .34]], jugs: [[-.10, 0, 0, .52, .40, .30]], bed: [[0, 0, 0, .74, .065, 1.9]] };
/** the place of a spot in the world */
export function campPlace(s: Spot, x: number, z: number, turn: number) { const c = Math.cos(turn), n = Math.sin(turn), X = x + s[1] * c + s[2] * n, Z = z - s[1] * n + s[2] * c; return { x: X, z: Z, y: surface(X, Z) + (s[4] ?? 0), turn: turn + (s[3] ?? 0) }; }
export function campBlocks(kind: CampKind, x: number, z: number, turn = 0): (Block & { name: string })[] {
  const L: (Block & { name: string })[] = []; for (const s of LAYOUT[kind]) { const P = campPlace(s, x, z, turn), k = typeof s[5] === 'number' ? s[5] : 1, up = Array.isArray(s[5]) ? s[5][1] : k, c = Math.cos(P.turn), n = Math.sin(P.turn); for (const [a, b, y, w, h, d] of SOLID[s[0]] ?? []) { const down = y || s[4] ? 0 : .35; /* the foot goes into the ground, which is never quite flat */ L.push({ name: s[0], x: P.x + (a * c + b * n) * k, z: P.z + (-a * n + b * c) * k, y: P.y + y * up + (h * up - down) / 2, w: w * k, h: h * up + down, d: d * k, r: P.turn, kind: 'hull' /* the kind that the game does not draw by itself */ }); } } return L;
}
/** how far a camp reaches from its middle */ export const campReach = (k: CampKind) => [5.4, 8.6, 11.5][k - 1];
export interface CampAt { kind: CampKind; x: number; z: number; turn: number }
/** makes room for a camp and puts its boxes into the world: before World.create() and before anything grows. No tree and no rock stands in it, and the grass is worn away */
export function placeCamp({ kind, x, z, turn }: CampAt) {
  const r = campReach(kind); blocks.push(...campBlocks(kind, x, z, turn)); trodden.push({ x, z, r }); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const p = patchAt(x + i * PATCH, z + j * PATCH); p.trees = p.trees.filter(t => Math.hypot(t.x - x, t.z - z) > r + 2.5); p.rocks = p.rocks.filter(o => Math.hypot(o.x - x, o.z - z) > r + 1.5); }
}
const patchAt = (x: number, z: number) => patch(Math.floor((x - X0) / PATCH), Math.floor((z - Z0) / PATCH));
/** The camps of the world. Each lies on flat, dry ground beside a checkpoint, so one meets it on the way, can travel back to it, and sees its smoke from afar. Its open side looks to where people come from */
export const CAMPS: CampAt[] = [
  /* the first people one finds, just behind the crash: a dry place above the lake */ { kind: 1, x: -172, z: -24, turn: -.15 },
  /* the village in the flower meadow, halfway along the lake path, where the deer graze */ { kind: 3, x: 158, z: 45, turn: -.76 },
  /* the last fire before the factory: the arena is in sight, but out of reach */ { kind: 2, x: 370, z: 27, turn: .88 },
  /* on the shore of the northern lake, before the drowned temple */ { kind: 1, x: -35, z: -532, turn: -3.02 },
  /* on the plateau at the top of the climb, with a view over everything */ { kind: 2, x: 209, z: -919, turn: -3.08 },
  /* above the coast, the last dry night before the sea */ { kind: 1, x: -416.6, z: 523.2, turn: -1.62 },
];
/** for looking at them: ?camp=1..3 puts one next to the start of the game */
export const campShown = ((): CampAt | null => { const k = typeof location === 'undefined' ? 0 : +(new URLSearchParams(location.search).get('camp') ?? 0); return k === 1 || k === 2 || k === 3 ? { kind: k, ...SHOW } : null; })();
/** what stands in the world now */ export const camps = campShown ? [campShown] : CAMPS;
/** for tests: its boxes, and the places somebody wants to get to */
export const campFacts = (c: CampAt) => ({ ...c, reach: campReach(c.kind), boxes: campBlocks(c.kind, c.x, c.z, c.turn), use: LAYOUT[c.kind].filter(s => /bed|bench|hearth|strongbox|seat|board/.test(s[0])).map(s => { const P = campPlace(s, c.x, c.z, c.turn); return { name: s[0], x: P.x, z: P.z }; }) });
