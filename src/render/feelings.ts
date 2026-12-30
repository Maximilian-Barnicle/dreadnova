import type { Player } from '../sim/player';
import type { Colossus } from '../sim/boss';
import type { Ev } from '../sim/world';
import { surface, waterAt } from '../sim/terrain';
import type { Hero } from './hero';
import type { Buddy } from './buddy';

type P3 = { x: number; y: number; z: number };
/** how long Nuvok speaks when he makes one of his sounds, in seconds */ const TALK: Record<string, number> = { call: 1.2, far: 1.2, curious: .9, happy: 1.1, think: 1.3, dive: .6, yes: .7, note: .5, deep: 1.2 };
/** What the hero and Nuvok feel about the things that happen: the one place that watches the game and picks fitting answers, so that nobody of them ever just stands there. */
export class Feelings {
  private t = 0; private due: { at: number; f: () => void }[] = []; private calm = 0; private point = 12; private high = 0; private chat = 16; private shiver = 5; private flips: number[] = []; private proud = 0; private how = ''; private topV = 0; private last = ''; private was = '';
  /** what the hero turns his head to */ look: P3 | null = null; /** a fight is on: he stands ready */ alert = false; private talkT = 0;
  /** makes one of Nuvok's sounds */ say: (mood: string) => void = () => {};
  constructor(private hero: Hero, private buddy: Buddy) {}
  private later(s: number, f: () => void) { this.due.push({ at: this.t + s, f }); }
  private do(...list: string[]) { let n = list[Math.floor(Math.random() * list.length)]; if (n === this.last && list.length > 1) n = list[(list.indexOf(n) + 1) % list.length]; this.last = n; this.hero.body.gesture(n, 3); }
  /** Nuvok has just made a sound: his body beats with it, and in the first scene the stranger answers */
  heard(mood: string, story: number) { this.buddy.speak(TALK[mood] ?? .6); if (story < 0) return; if (mood === 'curious') this.do('scratch'); else if (mood === 'happy') { this.buddy.feel('wow', null, .7); this.do('wave'); } else if (mood === 'think') { this.buddy.feel('yes'); this.do('think'); } else if (mood === 'yes') this.do('flex'); }
  on(e: Ev, me: Player, boss: Colossus) {
    const b = this.buddy, head = boss.parts.head.p; switch (e.t) {
      case 'bosshush': case 'bosswake': case 'roar': b.feel('fear', head); break;
      case 'final': if (e.step === 'start') b.feel('fear', head); else if (e.step === 'safe') { b.feel('joy', null, 1); this.say('happy'); } break;
      case 'bossphase': b.feel('wow', head); break; case 'bossbreak': case 'bossfall': b.feel('joy', null, .6); break;
      case 'parry': case 'shake': b.feel('yes'); break; case 'throw': if (e.n > 5) b.feel('joy', null, .5); break; case 'guardbreak': b.feel('no'); break;
      case 'hurt': if (e.d >= 20) b.feel('mad', boss.active ? head : null); break;
      case 'die': this.how = boss.active && boss.state !== 'dead' ? 'boss' : me.under ? 'air' : this.topV > 24 ? 'fall' : 'foe'; b.feel('sad', { x: me.p.x, y: me.p.y, z: me.p.z }); break;
      case 'respawn': { const how = this.how; this.how = ''; if (!how) break; this.later(.7, () => how === 'fall' ? this.do('facepalm') : how === 'boss' ? this.do('scratch', 'think') : this.do('shrug', 'facepalm')); this.later(1.5, () => { b.feel('yes'); this.say('yes'); }); break; }
      case 'checkpoint': b.feel('joy', null, .5); break;
      case 'move': if (/flip|triple|boardspin|bigwave/.test(e.name)) { b.feel('loop'); this.flips.push(this.t); this.flips = this.flips.filter(x => this.t - x < 7); if (this.flips.length > 3 && this.proud < 0) { this.proud = 70; this.do('flex', 'hero', 'cheer'); b.feel('joy', null, .8); } } break;
      case 'foe': if (e.id === 'spot') b.feel('fear', e.p); else if (e.id === 'die') { b.feel('joy', null, .8); this.do('shrug', 'flex'); } break;
      case 'bossdead': this.was = 'won'; break;
    }
  }
  /** goal: where the story goes on, or null. scene: a story scene is running */
  update(dt: number, me: Player, boss: Colossus, goal: P3 | null, scene: boolean, /** a wild one that has seen him */ foe: P3 | null) {
    this.t += dt; for (const d of this.due) if (this.t >= d.at) { d.at = 1e9; d.f(); } this.due = this.due.filter(d => d.at < 1e9); this.topV = me.grounded ? 0 : Math.max(this.topV * (1 - dt * .4), -me.v.y);
    this.point -= dt; this.high -= dt; this.chat -= dt; this.shiver -= dt; this.proud -= dt; const b = this.buddy, fight = boss.active && boss.state !== 'dead' && boss.state !== 'gone';
    // a boss is beaten: first they can hardly believe it, then they go wild
    if (this.was === 'won' && boss.state === 'dead' && !scene && boss.t > 3) { this.was = ''; const big = boss.rank < 2; this.later(big ? .4 : 0, () => { this.do(...(big ? ['cheer2'] : ['hero', 'flex', 'cheer'])); b.feel('joy'); this.say('happy'); }); this.later(3.4, () => b.feel('joy', null, .7)); }
    // his head turns to whom or what it is about: the enemy, or Nuvok when he has something to say, and then to the place Nuvok points at
    this.alert = fight && boss.dist < 75 || !!foe; this.talkT = b.busy && b.root.visible ? .7 : this.talkT - dt; this.look = foe ?? (fight && boss.dist < 90 ? boss.parts.head.p : this.talkT > 0 && !(b.feels === 'look' && this.point < 27.6 && goal) ? b.root.position : b.feels === 'look' && goal ? { x: me.p.x + (goal.x - me.p.x) * .1, y: me.p.y + 1.7, z: me.p.z + (goal.z - me.p.z) * .1 } : null);
    const still = me.grounded && me.speed < .3 && me.state === 'ground' && !me.guard && !me.fp && !me.dead; this.calm = still && !fight && !scene ? this.calm + dt : 0; if (scene || fight || foe || me.dead) return;
    // she or he sleeps close by: Nuvok would rather be somewhere else
    if (boss.state === 'sleep' && this.shiver < 0) { const d = Math.hypot(me.p.x - boss.p.x, me.p.z - boss.p.z); if (d < 55) { this.shiver = 8 + Math.random() * 6; b.feel('fear', boss.parts.head.p); } }
    // a wide view: he shades his eyes, Nuvok stands tall
    if (this.calm > 1.2 && this.high < 0) { let s = 0; for (const [x, z] of [[90, 0], [-90, 0], [0, 90], [0, -90]]) s += Math.max(surface(me.p.x + x, me.p.z + z), waterAt(me.p.x + x, me.p.z + z)); this.high = 4; if (me.p.y - s / 4 > 26) { this.high = 150; this.do('scout'); if (me.suit) { b.feel('wow', { x: me.p.x - Math.sin(me.yaw) * 60, y: me.p.y - 6, z: me.p.z - Math.cos(me.yaw) * 60 }); this.say('curious'); } } }
    if (!me.suit) return;
    // when nobody knows what to do, Nuvok flies ahead and points
    if (goal && this.calm > 6 && this.point < 0) { this.point = 30; b.feel('look', goal); this.say('curious'); this.later(1.3, () => this.do('look_l', 'think')); }
    // small talk
    else if (this.calm > 9 && this.chat < 0) { this.chat = 26 + Math.random() * 20; const n = Math.floor(Math.random() * 4); if (n === 0) { b.feel('joy', null, .6); this.say('happy'); this.later(1.1, () => this.do('wave', 'shrug')); } else if (n === 1) { b.feel('wow', { x: me.p.x, y: me.p.y + 1, z: me.p.z }, .7); this.say('think'); this.later(1.2, () => this.do('think', 'scratch')); } else if (n === 2) { b.feel('no'); this.say('think'); this.later(.8, () => this.do('shrug')); } else { b.feel('yes'); this.say('yes'); this.later(.7, () => this.do('stretch2', 'shift')); } }
  }
}
