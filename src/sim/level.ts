import { ARENA, surface, grassAt, normalAt, chute, noise, WATER, SIZE } from './terrain';

export interface Block { x: number; y: number; z: number; w: number; h: number; d: number; r: number; kind: 'stone' | 'wood' }
export interface Rock { x: number; y: number; z: number; s: number; r: number; type: 0 | 1 | 2; tilt: number }
export interface Tree { x: number; y: number; z: number; s: number; r: number }

export const START = { x: 6, z: 44, yaw: 0 };
export const BASE = 2.1;
export { ARENA } from './terrain';
/** respawn happens at the nearest one that was reached; nothing is lost */
export const checkpoints: [number, number][] = [[3, 40], [-9, 10], [27, -2], [1, -28.5], [58, 20], [-40, -8], [92, -44], [84, -112], [-84, -52], [30, 60], [-22, 92]];
const blocks: Block[] = [];
/** x, z of the centre, bottom above the meadow, width (x), height, depth (z) */
const B = (x: number, z: number, bottom: number, w: number, h: number, d: number, r = 0, kind: Block['kind'] = 'stone') => blocks.push({ x, z, y: BASE + bottom + h / 2, w, h, d, r, kind });

// 1  low walls to hop or vault
B(6, 27, -1, 7, 1.95, 1.1, .05); B(2, 21, -1, 5, 2.2, 1.1, -.12); B(11.5, 20.5, -1, 4, 2.6, 1.2, .1);
// 2  slide tunnel: 1.45 m of room under a fallen slab
B(-6.2, 15, -1, 1.2, 2.45, 7); B(-2.2, 15, -1, 1.2, 2.45, 7); B(-4.2, 15, 1.45, 5.6, .8, 7.4, .02);
// 3  rising platforms for the triple jump
B(8, 12, -1, 5, 2.4, 5); B(14.5, 9, -1, 4.4, 4.4, 4.4, .2); B(20.5, 5, -1, 4.6, 7, 4.6, -.1);
// 4  long jump: broken bridge, 9.5 m gap
B(20.5, -3.6, 5.2, 3.2, .8, 8); B(20.5, -7.2, -1, 2.6, 6.2, 2); B(20.5, -21, 5.2, 3.2, .8, 8.4); B(20.5, -17.6, -1, 2.6, 6.2, 2); B(20.5, -24, -1, 2.6, 6.2, 2);
// 5  wall jump shaft
B(6.6, -21, -1, 1.5, 14.5, 6.5); B(12.1, -21, -1, 1.5, 12.6, 6.5); B(9.3, -24.9, -1, 7, 13.6, 1.4);
B(16.2, -21.2, 5.2, 6, .8, 3);
// 6  ledges to grab
B(-3, -17, -1, 6, 4.4, 5, .08); B(-7.4, -21, -1, 6, 7.4, 5, -.05); B(-1.2, -23.4, -1, 5.5, 10.6, 4.4, .04);
// 7  tower as the goal of the course
B(9.3, -31, -1, 9, 15.6, 9, .0); B(5.4, -34.9, 14.6, 1.2, 3.4, 1.2); B(13.2, -34.9, 14.6, 1.2, 2.2, 1.2); B(5.4, -27.1, 14.6, 1.2, 1.4, 1.2); B(13.2, -27.1, 14.6, 1.2, 4.2, 1.2);
// balance beams
B(-4.6, 2, 2.4, .5, .4, 12, .5, 'wood'); B(-1.8, 7.0, -1, 1.4, 3.8, 1.4, .3); B(-7.5, -3.2, -1, 1.4, 3.8, 1.4, .1);
// arena of the first boss: broken pillars as cover and as steps to jump from
for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + .5, r = 21 + (i % 3) * 3, h = [6.5, 4.2, 7.5, 5, 3.6, 7, 4.6][i], x = ARENA.x + Math.cos(a) * r, z = ARENA.z + Math.sin(a) * r, y = ARENA.y - BASE; B(x, z, y - 1, 3.0, h + 1, 2.4, -a); if (i % 2) B(x + Math.cos(a + 1.4) * 3.6, z + Math.sin(a + 1.4) * 3.6, y - 1, 2.6, 2.9, 2.2, -a + .3); }
export { blocks };

function rng(seed: number) { let s = seed; return () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0; let t = s ^ (s >>> 13); t = Math.imul(t, 3266489917); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; }; }

export const barrels: [number, number, number][] = [];
{
  const g: [number, number][] = [[10.5, 35], [11.6, 34.6], [11.0, 34.0], [-1, 32], [-2.1, 31.4], [16, 28], [17.1, 28.3], [16.6, 27.3], [2.5, 4], [3.5, 3.6], [-12, 24], [-13, 24.6], [26, 16], [27, 15.4], [27.2, 16.6]];
  for (const [x, z] of g) barrels.push([x, surface(x, z) + .5, z]);
  barrels.push([11.05, surface(11.05, 34.5) + 1.48, 34.5], [16.6, surface(16.6, 27.9) + 1.48, 27.9], [7, BASE + 1.9, 12], [9, BASE + 1.9, 13], [20.5, BASE + 6.5, 6], [8, BASE + 15.1, -32], [10.4, BASE + 15.1, -33]);
}
export const drones: { x: number; y: number; z: number; ax: number; ay: number; sp: number }[] = [
  { x: -4, y: 6, z: 10, ax: 3, ay: .6, sp: .8 }, { x: 14, y: 8, z: 0, ax: 0, ay: 1.2, sp: 1.1 }, { x: 28, y: 9, z: -12, ax: 5, ay: .8, sp: .7 },
  { x: 3, y: 15, z: -14, ax: 4, ay: 1.4, sp: .9 }, { x: 36, y: 12, z: 6, ax: 6, ay: 2, sp: .5 }, { x: -22, y: 9, z: 6, ax: 5, ay: 1.5, sp: .6 }, { x: 9, y: 22, z: -31, ax: 7, ay: 1, sp: .8 },
];

export const rocks: Rock[] = [], trees: Tree[] = [];
{
  const R = rng(77), clear = (x: number, z: number, r: number) => Math.hypot(x - 8, z + 2) > 34 + r && !(x > -6 && x < 20 && z > 26 && z < 56) && chute(x, z).d > 14 + r && Math.hypot(x - ARENA.x, z - ARENA.z) > ARENA.r + r;
  for (let i = 0; i < 900 && rocks.length < 130; i++) {
    const x = (R() - .5) * (SIZE - 40), z = (R() - .5) * (SIZE - 40), h = surface(x, z), ny = normalAt(x, z)[1];
    if (!clear(x, z, 2) || ny < .72 || h < WATER - 3 || h > 90) continue;
    const big = R() < .28; rocks.push({ x, z, y: h - (big ? .5 : .15), s: big ? .7 + R() * 1.1 : .7 + R() * 1.6, r: R() * 6.28, type: big ? 1 : 0, tilt: (R() - .5) * .3 });
  }
  for (const [x, z, s, r] of [[-24, -14, 1.3, 1], [44, -20, 1.2, 2.2], [-18, 34, 1.0, 4], [30, 30, .9, .4], [40, 12, 1.4, 3]] as const) rocks.push({ x, z, y: surface(x, z) - .4, s, r, type: 1, tilt: 0 });
  for (let i = 0; i < 6000 && trees.length < 520; i++) {
    const x = (R() - .5) * (SIZE - 24), z = (R() - .5) * (SIZE - 24), h = surface(x, z), ny = normalAt(x, z)[1];
    if (!clear(x, z, 1) || ny < .78 || h < WATER + 1.6 || h > 46 || noise(x * .025 + 40, z * .025) + R() * .5 < .12 || grassAt(x, z, h, ny) < .1) continue;
    if (trees.some(t => (t.x - x) ** 2 + (t.z - z) ** 2 < 11)) continue;
    trees.push({ x, z, y: h - .2, s: (.75 + R() * .75) * (1 - .35 * Math.max(0, (h - 25) / 21)), r: R() * 6.28 });
  }
}
