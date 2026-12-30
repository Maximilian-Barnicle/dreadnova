import type { Undertow } from '../../src/sim/undertow'; import type { Player } from '../../src/sim/player';
import { TEMPLE } from '../../src/sim/level'; import { MIRROR } from '../../src/sim/terrain';
import type { BossScene } from './bossscenes';
/** she stands south of the temple (+z) and looks at the player in the middle; `view` 0 = from behind her, half a circle = into her face; `glass` shows her as the game does */
export type TowScene = Omit<BossScene, 'setup' | 'drive'> & { glass?: boolean; setup?(b: Undertow, me: Player): void; drive?(t: number, b: Undertow, me: Player): void };
const at = (me: Player, x: number, z: number, y = 1.4) => { me.p.x = TEMPLE.x + x; me.p.z = TEMPLE.z + z; me.p.y = MIRROR + y; me.v.x = me.v.y = me.v.z = 0; me.state = 'ground'; me.under = false; };
const act = (id: string, x = 0, z = 2, phase = 0, rank = 1): TowScene => ({ setup(b, me) { b.phase = phase; at(me, x, z); const a = [b.kit.roar(), b.kit.doom(), ...b.kit.attacks()].find(q => q.id === id)!; b.begin(a); }, drive(_t, _b, me) { at(me, x, z); }, rank });
const D = { dist: 46, mid: 8, view: 2.2, up: .1 };
export const towScenes: Record<string, TowScene> = {
  idle: { ...D, drive(_t, _b, me) { at(me, 0, 2); }, to: 8, every: .33 },
  /** the player runs around on the altar */ look: { ...D, drive(t, _b, me) { const a = Math.max(0, t) * .9; at(me, Math.sin(a) * 5, Math.cos(a) * 5); }, to: 8, every: .33 },
  /** the player runs over the stepping stones, she follows around the temple */ drift: { ...D, dist: 56, follow: false, view: 3.1, up: .5, drive(t, _b, me) { const a = Math.PI / 2 + Math.max(0, t) * .45; at(me, Math.cos(a) * 13, Math.sin(a) * 13); }, to: 8, every: .25 },
  sleep: { ...D, glass: true, setup(b) { b.reset(1); }, drive(_t, _b, me) { at(me, 0, -40); }, to: 4, every: .5, warm: 1 },
  wake: { ...D, setup(b, me) { at(me, 0, -45); b.reset(1); b.th = Math.PI / 2; for (let i = 0; i < 40; i++) b.step(); at(me, 0, -4); b.wake(); }, drive(_t, _b, me) { at(me, 0, -4); }, to: 6.6, every: .2 },
  roar: { ...D, ...act('roar'), to: 3.6, every: .1 }, rain: { ...D, ...act('rain'), to: 11.4, every: .35 }, shoal: { ...D, ...act('shoal'), to: 9, every: .25 }, blades: { ...D, ...act('blades'), to: 8.8, every: .16 }, bite: { ...D, ...act('bite'), dist: 54, follow: false, to: 10, every: .16 },
  second: { ...D, setup(b, me) { act('second', 0, 2, 1).setup!(b, me); }, drive(t, _b, me) { at(me, Math.sin(t) * 3, 2 + Math.cos(t) * 3); }, to: 12.8, every: .4 }, walls: { ...D, ...act('walls', 0, 2, 1), to: 9.8, every: .25 }, sky: { ...D, ...act('sky', 0, 2, 2), dist: 60, mid: 12, to: 16, every: .4 },
  /** ten shots at the head, a heat blast at a pearl, a wave of her own shots */ hits: { ...D, drive(t, b, me) { at(me, 0, 2); const f = Math.round(t * 60); if (f >= 30 && f <= 84 && f % 6 === 0) b.hit('head', 12, { ...b.parts.head.p }); if (f === 120) b.hit('pearl2', 160, { ...b.parts.pearl2.p }); if (f === 210) b.wound(400, { ...b.parts.head.p }); }, to: 5, every: .12 },
  fall: { ...D, setup(b, me) { at(me, 0, 2); b.hit('pearl1', 5000, { ...b.parts.pearl1.p }); }, drive(_t, _b, me) { at(me, 0, 2); }, to: 8.6, every: .22 },
  dead: { ...D, setup(b, me) { at(me, 0, 0); (b as any).die(); }, drive(_t, _b, me) { at(me, 0, 0); }, to: 15, every: .4 },
  /** as the game shows her */ glass: { ...D, glass: true, drive(_t, _b, me) { at(me, 0, 2); }, to: 3, every: .5 },
};
