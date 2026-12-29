import { waterAt, surface, noise } from './terrain';
/** Places on the bed of lakes and sea where air bubbles rise: one in most squares of 64 m, always the same ones. */
export interface Vent { x: number; y: number; z: number; top: number }
const S = 64, seen = new Map<string, Vent | null>();
const rnd = (a: number, b: number, k: number) => { const s = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
function vent(i: number, j: number): Vent | null {
  const k = i + ',' + j; let v = seen.get(k); if (v !== undefined) return v; if (seen.size > 4000) seen.clear(); v = null;
  for (let q = 0; q < 4 && !v; q++) { const x = (i + .15 + .7 * rnd(i, j, q)) * S, z = (j + .15 + .7 * rnd(i, j, q + 9)) * S, y = surface(x, z), top = waterAt(x, z); if (top - y > 5 && noise(x * .004, z * .004) > -.62) v = { x, y, z, top }; }
  seen.set(k, v); return v;
}
/** all vents within r of a place */
export function vents(x: number, z: number, r: number, out: Vent[] = []) { out.length = 0; for (let j = Math.floor((z - r) / S); j <= Math.floor((z + r) / S); j++) for (let i = Math.floor((x - r) / S); i <= Math.floor((x + r) / S); i++) { const v = vent(i, j); if (v && Math.hypot(v.x - x, v.z - z) < r) out.push(v); } return out; }
const near: Vent[] = [];
/** true inside a column of rising air */
export const airAt = (x: number, y: number, z: number) => vents(x, z, 2.4, near).some(v => y > v.y - .5 && y < v.y + 16);
